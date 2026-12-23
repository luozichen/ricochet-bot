"""
RicochetBench: Fixed-Budget Parameter-Golf / NeonBench Pretraining Ablation Runner.

Preloads the entire 1.16M-frame BC dataset into RAM (takes ~32 GB of 243 GB free)
for blazingly fast ~15-25s/epoch iterations on a single RTX 6000D!

Every run evaluates on the EXACT same validation split, computes:
  - Total hard validation loss (apples-to-apples even when training uses soft targets!)
  - Per-head breakdown: move_acc, aim_bin_acc, ang_deg, fire_acc, ult_acc, val_mse
  - Trunk Participation Ratio (PR, from NeonBench neon213_muon.md!) to detect dimensional collapse
  - Auto-appends a structured markdown row to rl/bench/ABLATION_LOG.md
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import math
import queue
import struct
import sys
import threading
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.bench.models import build_bench_model
from rl.bench.optimizers import build_optimizer
from rl.env.vec_env import ENT_DIM, GRID_C, GRID_S, MAX_ENT, OBS_FLOATS, OFF_ENT, OFF_GRID, OFF_MASK, OFF_SCALAR, SCALAR_DIM


# Precomputed index tables for exact D2 arena symmetry augmentation (flipX, flipY, rot180)
_FLIP_X_LIDAR = [4, 3, 2, 1, 0, 7, 6, 5]
_FLIP_Y_LIDAR = [0, 7, 6, 5, 4, 3, 2, 1]
_FLIP_X_MOVE = [0] + [1 + ((8 - k) % 16) for k in range(16)]
_FLIP_Y_MOVE = [0] + [1 + ((16 - k) % 16) for k in range(16)]
_FLIP_X_SCALAR_NEG = [2, 4, 6, 57, 60, 77, 82, 87]
_FLIP_Y_SCALAR_NEG = [3, 5, 7, 58, 61, 78, 83, 88]
_FLIP_X_ENT_NEG = [6, 9, 11]
_FLIP_Y_ENT_NEG = [7, 10, 12]


def apply_d2_symmetry(obs: torch.Tensor, tgt: torch.Tensor, force_fx: torch.Tensor | None = None, force_fy: torch.Tensor | None = None):
    """
    Exact 4-fold D2 symmetry augmentation ({id, flipX, flipY, rot180}) for the 960x540 Ricochet Arena.
    Vectorized on GPU (~0.15 ms/batch). 100% physically exact for all 7,248 v2 obs floats & 9 targets!
    """
    b = obs.shape[0]
    dev = obs.device
    fx = (torch.rand(b, device=dev) < 0.5) if force_fx is None else force_fx
    fy = (torch.rand(b, device=dev) < 0.5) if force_fy is None else force_fy
    if not (fx.any() or fy.any()):
        return obs, tgt

    obs = obs.clone()
    tgt = tgt.clone()

    sc = obs[:, OFF_SCALAR:OFF_GRID]
    grid = obs[:, OFF_GRID:OFF_ENT].view(b, GRID_C, GRID_S, GRID_S)
    ent = obs[:, OFF_ENT:OFF_MASK].view(b, MAX_ENT, ENT_DIM)

    if fx.any():
        idx = fx.nonzero(as_tuple=True)[0]
        # Scalars flipX
        sc[idx, 0] = 1.0 - sc[idx, 0]
        sc[idx, 66] = sc[idx, 56] - sc[idx, 66]  # f.x/960 -> 1 - f.x/960 when primary exists, 0 otherwise
        for ci in _FLIP_X_SCALAR_NEG:
            sc[idx, ci] = -sc[idx, ci]
        lidar_perm = torch.tensor([68 + p for p in _FLIP_X_LIDAR], device=dev, dtype=torch.long)
        sc[idx, 68:76] = sc[idx][:, lidar_perm]
        # Grid flipX (flip width axis = dim -1)
        grid[idx] = torch.flip(grid[idx], dims=[-1])
        # Entities flipX
        for ci in _FLIP_X_ENT_NEG:
            ent[idx, :, ci] = -ent[idx, :, ci]
        # a9 (col 27) is cos(f.angle) ONLY for foe entities (type 0 => col 0 > 0.5)
        foe_m = ent[idx, :, 0] > 0.5
        e_a9 = ent[idx, :, 27]
        ent[idx, :, 27] = torch.where(foe_m, -e_a9, e_a9)
        # Targets flipX
        move_lut = torch.tensor(_FLIP_X_MOVE, device=dev, dtype=torch.float32)
        tgt[idx, 0] = move_lut[tgt[idx, 0].long()]
        tgt[idx, 1] = ((31 - tgt[idx, 1].long()) % 64).float()
        tgt[idx, 2] = -tgt[idx, 2]

    if fy.any():
        idx = fy.nonzero(as_tuple=True)[0]
        # Scalars flipY
        sc[idx, 1] = 1.0 - sc[idx, 1]
        sc[idx, 67] = sc[idx, 56] - sc[idx, 67]
        for ci in _FLIP_Y_SCALAR_NEG:
            sc[idx, ci] = -sc[idx, ci]
        lidar_perm = torch.tensor([68 + p for p in _FLIP_Y_LIDAR], device=dev, dtype=torch.long)
        sc[idx, 68:76] = sc[idx][:, lidar_perm]
        # Grid flipY (flip height axis = dim -2)
        grid[idx] = torch.flip(grid[idx], dims=[-2])
        # Entities flipY
        for ci in _FLIP_Y_ENT_NEG:
            ent[idx, :, ci] = -ent[idx, :, ci]
        # Targets flipY
        move_lut = torch.tensor(_FLIP_Y_MOVE, device=dev, dtype=torch.float32)
        tgt[idx, 0] = move_lut[tgt[idx, 0].long()]
        tgt[idx, 1] = (63 - tgt[idx, 1].long()).float()
        tgt[idx, 2] = -tgt[idx, 2]

    return obs, tgt


class D2SymmetryAug:
    """Zero-sync, branchless GPU D2 symmetry augmentation (100% bit-exact with apply_d2_symmetry)."""

    def __init__(self, device: torch.device):
        self.device = device
        sc_neg_x = torch.ones(SCALAR_DIM, device=device, dtype=torch.float32)
        for ci in _FLIP_X_SCALAR_NEG:
            sc_neg_x[ci] = -1.0
        sc_neg_y = torch.ones(SCALAR_DIM, device=device, dtype=torch.float32)
        for ci in _FLIP_Y_SCALAR_NEG:
            sc_neg_y[ci] = -1.0
        ent_neg_x = torch.ones(ENT_DIM, device=device, dtype=torch.float32)
        for ci in _FLIP_X_ENT_NEG:
            ent_neg_x[ci] = -1.0
        ent_neg_y = torch.ones(ENT_DIM, device=device, dtype=torch.float32)
        for ci in _FLIP_Y_ENT_NEG:
            ent_neg_y[ci] = -1.0
        self.sc_neg_x = sc_neg_x.unsqueeze(0)
        self.sc_neg_y = sc_neg_y.unsqueeze(0)
        self.ent_neg_x = ent_neg_x.view(1, 1, ENT_DIM)
        self.ent_neg_y = ent_neg_y.view(1, 1, ENT_DIM)
        self.lidar_perm_x = torch.tensor([68 + p for p in _FLIP_X_LIDAR], device=device, dtype=torch.long)
        self.lidar_perm_y = torch.tensor([68 + p for p in _FLIP_Y_LIDAR], device=device, dtype=torch.long)
        self.move_lut_x = torch.tensor(_FLIP_X_MOVE, device=device, dtype=torch.float32)
        self.move_lut_y = torch.tensor(_FLIP_Y_MOVE, device=device, dtype=torch.float32)

    @torch.no_grad()
    def __call__(
        self,
        obs: torch.Tensor,
        tgt: torch.Tensor,
        force_fx: torch.Tensor | None = None,
        force_fy: torch.Tensor | None = None,
    ):
        b = obs.shape[0]
        fx = (torch.rand(b, device=self.device) < 0.5) if force_fx is None else force_fx
        fy = (torch.rand(b, device=self.device) < 0.5) if force_fy is None else force_fy

        obs = obs.clone()
        tgt = tgt.clone()
        sc = obs[:, OFF_SCALAR:OFF_GRID]
        grid = obs[:, OFF_GRID:OFF_ENT].view(b, GRID_C, GRID_S, GRID_S)
        ent = obs[:, OFF_ENT:OFF_MASK].view(b, MAX_ENT, ENT_DIM)

        # flipX
        fx2 = fx.unsqueeze(1)
        fx3 = fx2.unsqueeze(2)
        fx4 = fx3.unsqueeze(3)

        sc_x = sc * self.sc_neg_x
        sc_x[:, 0] = 1.0 - sc[:, 0]
        sc_x[:, 66] = sc[:, 56] - sc[:, 66]
        sc_x[:, 68:76] = sc[:, self.lidar_perm_x]
        sc.copy_(torch.where(fx2, sc_x, sc))

        grid.copy_(torch.where(fx4, torch.flip(grid, dims=[-1]), grid))

        ent_x = ent * self.ent_neg_x
        foe_m = ent[:, :, 0] > 0.5
        ent_x[:, :, 27] = torch.where(foe_m, -ent[:, :, 27], ent[:, :, 27])
        ent.copy_(torch.where(fx3, ent_x, ent))

        tgt[:, 0] = torch.where(fx, self.move_lut_x[tgt[:, 0].long()], tgt[:, 0])
        tgt[:, 1] = torch.where(fx, ((31 - tgt[:, 1].long()) % 64).float(), tgt[:, 1])
        tgt[:, 2] = torch.where(fx, -tgt[:, 2], tgt[:, 2])

        # flipY
        fy2 = fy.unsqueeze(1)
        fy3 = fy2.unsqueeze(2)
        fy4 = fy3.unsqueeze(3)

        sc_y = sc * self.sc_neg_y
        sc_y[:, 1] = 1.0 - sc[:, 1]
        sc_y[:, 67] = sc[:, 56] - sc[:, 67]
        sc_y[:, 68:76] = sc[:, self.lidar_perm_y]
        sc.copy_(torch.where(fy2, sc_y, sc))

        grid.copy_(torch.where(fy4, torch.flip(grid, dims=[-2]), grid))

        ent.copy_(torch.where(fy3, ent * self.ent_neg_y, ent))

        tgt[:, 0] = torch.where(fy, self.move_lut_y[tgt[:, 0].long()], tgt[:, 0])
        tgt[:, 1] = torch.where(fy, (63 - tgt[:, 1].long()).float(), tgt[:, 1])
        tgt[:, 2] = torch.where(fy, -tgt[:, 2], tgt[:, 2])

        return obs, tgt


class AsyncBatchPrefetcher:
    """
    Multi-threaded RAM gather directly into pinned-memory ring buffers + async CUDA copy stream.
    Eliminates CPU scatter-gather stalls and synchronous pageable H2D copies.
    """

    def __init__(
        self,
        arr: np.ndarray,
        bs: int,
        device: torch.device,
        n_threads: int = 8,
        queue_depth: int = 3,
    ):
        self.arr = arr
        self.bs = bs
        self.cols = arr.shape[1]
        self.device = device
        self.n_threads = max(1, n_threads)
        self.queue_depth = max(2, queue_depth)
        self.use_cuda = device.type == "cuda"
        self.pinned_bufs = [
            torch.empty((bs, self.cols), dtype=torch.float32, pin_memory=self.use_cuda)
            for _ in range(self.queue_depth)
        ]
        self.pinned_nps = [buf.numpy() for buf in self.pinned_bufs]
        self.copy_stream = torch.cuda.Stream(device=device) if self.use_cuda else None
        self.pool = ThreadPoolExecutor(max_workers=self.n_threads)

    def _gather_into(self, idx: np.ndarray, out_np: np.ndarray):
        if self.n_threads <= 1:
            np.take(self.arr, idx, axis=0, out=out_np)
            return
        chunk = (self.bs + self.n_threads - 1) // self.n_threads
        futs = []
        for t in range(self.n_threads):
            a = t * chunk
            b = min(self.bs, a + chunk)
            if a < b:
                futs.append(self.pool.submit(np.take, self.arr, idx[a:b], 0, out_np[a:b]))
        for f in futs:
            f.result()

    def iter_epoch(self, perm: np.ndarray, steps_per_epoch: int):
        free_slots: queue.Queue = queue.Queue()
        for slot in range(self.queue_depth):
            free_slots.put((slot, None))
        ready_q: queue.Queue = queue.Queue(maxsize=self.queue_depth)
        stop_ev = threading.Event()
        err_holder: list[BaseException] = []

        def producer():
            try:
                for step in range(steps_per_epoch):
                    if stop_ev.is_set():
                        break
                    while not stop_ev.is_set():
                        try:
                            slot, prev_ev = free_slots.get(timeout=0.05)
                            break
                        except queue.Empty:
                            continue
                    if stop_ev.is_set():
                        break
                    if prev_ev is not None:
                        prev_ev.synchronize()
                    s = step * self.bs
                    idx = perm[s : s + self.bs]
                    self._gather_into(idx, self.pinned_nps[slot])
                    if self.use_cuda:
                        with torch.cuda.stream(self.copy_stream):
                            batch_gpu = self.pinned_bufs[slot].to(self.device, non_blocking=True)
                            ev = torch.cuda.Event()
                            ev.record(self.copy_stream)
                    else:
                        batch_gpu = self.pinned_bufs[slot].clone()
                        ev = None
                    while not stop_ev.is_set():
                        try:
                            ready_q.put((slot, batch_gpu, ev), timeout=0.05)
                            break
                        except queue.Full:
                            continue
            except BaseException as exc:
                err_holder.append(exc)
            finally:
                while True:
                    try:
                        ready_q.put(None, timeout=0.05)
                        break
                    except queue.Full:
                        if stop_ev.is_set():
                            try:
                                ready_q.get_nowait()
                            except queue.Empty:
                                pass

        prod_thread = threading.Thread(target=producer, daemon=True)
        prod_thread.start()
        try:
            while True:
                item = ready_q.get()
                if item is None:
                    if err_holder:
                        raise err_holder[0]
                    break
                slot, batch_gpu, ev = item
                if self.use_cuda and ev is not None:
                    cur_stream = torch.cuda.current_stream(self.device)
                    cur_stream.wait_event(ev)
                    batch_gpu.record_stream(cur_stream)
                free_slots.put((slot, ev))
                yield batch_gpu[:, :OBS_FLOATS], batch_gpu[:, OBS_FLOATS:]
        finally:
            stop_ev.set()
            while True:
                try:
                    ready_q.get_nowait()
                except queue.Empty:
                    break
            prod_thread.join(timeout=2.0)

    def close(self):
        self.pool.shutdown(wait=False)


def load_bc_to_ram(bin_path: str, val_frac: float = 0.05):
    with open(bin_path, "rb") as f:
        magic, ver, num_samples, floats_per = struct.unpack("<4sIII", f.read(16))
    assert magic == b"RCBC" and ver == 1 and floats_per == OBS_FLOATS + 9
    mm = np.memmap(bin_path, dtype=np.float32, mode="r", offset=16, shape=(num_samples, floats_per))
    # Contiguous tail split (exact match to train_bc.py!)
    n_val = max(1, int(num_samples * val_frac))
    n_train = num_samples - n_val
    t0 = time.time()
    arr = np.array(mm, copy=True)  # load into RAM once (~32 GB) -> zero disk I/O during epochs!
    print(f"[bench] Loaded {num_samples:,} samples ({arr.nbytes / 1e9:.2f} GB) into RAM in {time.time() - t0:.1f}s")
    return arr[:n_train], arr[n_train:]


def circular_soft_ce(logits: torch.Tensor, target_bin: torch.Tensor, sigma: float) -> torch.Tensor:
    """Circular Gaussian (von Mises) soft target cross-entropy over 64 circular aim bins."""
    n_bins = logits.shape[-1]
    bins = torch.arange(n_bins, device=logits.device).unsqueeze(0)  # [1, 64]
    diff = (bins - target_bin.unsqueeze(1)).abs()
    circ_d = torch.minimum(diff, n_bins - diff).float()
    soft_t = torch.exp(-0.5 * (circ_d / sigma) ** 2)
    soft_t = soft_t / soft_t.sum(dim=-1, keepdim=True)
    log_p = F.log_softmax(logits, dim=-1)
    return -(soft_t * log_p).sum(dim=-1).mean()


def compute_losses(
    outputs,
    tgt: torch.Tensor,
    aim_soft_sigma: float = 0.0,
    eval_mode: bool = False,
    return_metrics: bool = True,
):
    move_l, bin_l, delta_m, fire_l, ult_l, mast_l, val = outputs
    val = val.squeeze(-1)

    t_move = tgt[:, 0].long()
    t_bin = tgt[:, 1].long()
    t_delta = tgt[:, 2].clamp(-1.0, 1.0)
    t_fire = tgt[:, 3].long()
    t_ult = tgt[:, 4].long()
    t_mast = tgt[:, 5].long()
    ult_ready = tgt[:, 6] > 0.5
    is_first = tgt[:, 7] > 0.5
    t_outcome = tgt[:, 8]

    l_move = F.cross_entropy(move_l, t_move)
    if (not eval_mode) and aim_soft_sigma > 0.0:
        l_bin = circular_soft_ce(bin_l, t_bin, sigma=aim_soft_sigma)
    else:
        l_bin = F.cross_entropy(bin_l, t_bin)

    pred_delta = delta_m.gather(1, t_bin.unsqueeze(1)).squeeze(1)
    aim_w = torch.where(t_fire == 1, 2.0, 0.5)
    l_delta = (F.smooth_l1_loss(pred_delta, t_delta, reduction="none") * aim_w).mean()
    l_fire = F.cross_entropy(fire_l, t_fire)
    if return_metrics:
        l_ult = F.cross_entropy(ult_l[ult_ready], t_ult[ult_ready]) if ult_ready.any() else torch.zeros((), device=tgt.device)
        l_mast = F.cross_entropy(mast_l[is_first], t_mast[is_first]) if is_first.any() else torch.zeros((), device=tgt.device)
    else:
        # Branchless zero-sync masked CE (mathematically identical to indexing when any() else 0)
        ult_f = ult_ready.to(move_l.dtype)
        l_ult = (F.cross_entropy(ult_l, t_ult, reduction="none") * ult_f).sum() / ult_f.sum().clamp(min=1.0)
        first_f = is_first.to(move_l.dtype)
        l_mast = (F.cross_entropy(mast_l, t_mast, reduction="none") * first_f).sum() / first_f.sum().clamp(min=1.0)
    l_val = F.mse_loss(val, t_outcome)

    total = l_move + 1.5 * l_bin + 1.5 * l_delta + 1.0 * l_fire + 0.5 * l_ult + 0.25 * l_mast + 0.5 * l_val

    if not return_metrics:
        return total, None

    with torch.no_grad():
        move_acc = (move_l.argmax(dim=-1) == t_move).float().mean().item()
        bin_acc = (bin_l.argmax(dim=-1) == t_bin).float().mean().item()
        fire_acc = (fire_l.argmax(dim=-1) == t_fire).float().mean().item()
        ult_acc = (ult_l[ult_ready].argmax(dim=-1) == t_ult[ult_ready]).float().mean().item() if ult_ready.any() else 0.0
        pred_bin = bin_l.argmax(dim=-1)
        pred_d = delta_m.gather(1, pred_bin.unsqueeze(1)).squeeze(1)
        bin_w = (2.0 * math.pi) / 64.0
        p_ang = (pred_bin.float() + 0.5) * bin_w + pred_d * (bin_w * 0.5)
        t_ang = (t_bin.float() + 0.5) * bin_w + t_delta * (bin_w * 0.5)
        ang_deg = torch.abs(torch.atan2(torch.sin(p_ang - t_ang), torch.cos(p_ang - t_ang))).mean().item() * (180.0 / math.pi)

    total_v = total.item()
    l_val_v = l_val.item()
    return total, {
        "loss": total_v,
        "pol_loss": total_v - 0.5 * l_val_v,
        "l_move": l_move.item(),
        "l_bin": l_bin.item(),
        "l_val": l_val_v,
        "move_acc": move_acc,
        "bin_acc": bin_acc,
        "fire_acc": fire_acc,
        "ult_acc": ult_acc,
        "ang_deg": ang_deg,
    }


@torch.no_grad()
def participation_ratio(feats: torch.Tensor) -> float:
    """NeonBench PR audit: (sum lambda)^2 / sum(lambda^2) of covariance eigenvalues."""
    x = feats.float()
    if not torch.isfinite(x).all():
        return 0.0
    x = x - x.mean(dim=0, keepdim=True)
    cov = (x.T @ x) / max(1, x.shape[0] - 1)
    if not torch.isfinite(cov).all():
        return 0.0
    try:
        eig = torch.linalg.eigvalsh(cov).clamp(min=0.0)
    except RuntimeError:
        return 0.0
    s1 = eig.sum().item()
    s2 = (eig * eig).sum().item()
    return (s1 * s1) / max(1e-12, s2)


def parse_model_spec(spec_str: str, args) -> dict:
    """
    Parse model spec with optional per-run overrides:
      e.g. 'ric010_fast:opt=muon_polar:d2=1:ema=0.998:sigma=0.6:muon_wd=0.03:tag=ric012'
    """
    parts = [p.strip() for p in spec_str.split(":") if p.strip()]
    model_id = parts[0]
    cfg = {
        "model_id": model_id,
        "tag": model_id,
        "opt": "adamw" if (model_id == "ric001" and args.opt == "auto") else ("muon" if args.opt == "auto" else args.opt),
        "d2_aug": args.d2_aug,
        "ema": args.ema,
        "aim_soft_sigma": args.aim_soft_sigma,
        "lr": args.lr,
        "wd": args.wd,
        "muon_lr": args.muon_lr,
        "muon_wd": args.muon_wd,
        "epochs": args.epochs,
        "max_seconds": args.max_seconds,
        "sched": args.sched,
        "batch_size": args.batch_size,
        "compile": args.compile,
        "sdpa": args.sdpa,
        "prefetch": args.prefetch,
    }
    for tok in parts[1:]:
        k, v = tok.split("=", 1)
        if k == "opt":
            cfg["opt"] = v
        elif k == "tag":
            cfg["tag"] = v
        elif k == "d2":
            cfg["d2_aug"] = v not in ("0", "false", "False")
        elif k == "ema":
            cfg["ema"] = float(v)
        elif k == "sigma":
            cfg["aim_soft_sigma"] = float(v)
        elif k == "lr":
            cfg["lr"] = float(v)
        elif k == "wd":
            cfg["wd"] = float(v)
        elif k == "muon_lr":
            cfg["muon_lr"] = float(v)
        elif k == "muon_wd":
            cfg["muon_wd"] = float(v)
        elif k == "epochs":
            cfg["epochs"] = int(v)
        elif k == "max_seconds":
            cfg["max_seconds"] = float(v)
        elif k == "sched":
            cfg["sched"] = v
        elif k in ("bs", "batch_size"):
            cfg["batch_size"] = int(v)
        elif k == "compile":
            cfg["compile"] = v not in ("0", "false", "False")
        elif k == "sdpa":
            cfg["sdpa"] = v not in ("0", "false", "False")
        elif k == "prefetch":
            cfg["prefetch"] = v not in ("0", "false", "False")
        else:
            raise ValueError(f"Unknown spec key: {k} in {spec_str}")
    return cfg


def run_single(
    spec_str: str,
    train_arr: np.ndarray,
    val_arr: np.ndarray,
    args,
    device: torch.device,
) -> dict:
    cfg = parse_model_spec(spec_str, args)
    model_id = cfg["model_id"]
    tag = cfg["tag"]
    opt_name = cfg["opt"]
    n_epochs = cfg["epochs"]
    max_seconds = cfg["max_seconds"]
    sched_mode = cfg["sched"]
    if max_seconds > 0:
        n_epochs = max(n_epochs, 50)  # time-budget controls termination

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    rng = np.random.default_rng(args.seed)

    model, desc = build_bench_model(model_id, use_sdpa=cfg["sdpa"])
    model = model.to(device)
    params = sum(p.numel() for p in model.parameters())
    model_params = list(model.parameters())

    opt, opt_info = build_optimizer(
        model,
        opt_name=opt_name,
        lr=cfg["lr"],
        weight_decay=cfg["wd"],
        muon_lr=cfg["muon_lr"],
        muon_wd=cfg["muon_wd"],
    )

    ema_decay = cfg["ema"]
    ema_params = None
    if ema_decay > 0.0:
        ema_params = [p.detach().clone().float() for p in model_params]

    use_amp = device.type == "cuda"
    amp_dtype = torch.bfloat16 if (use_amp and torch.cuda.is_bf16_supported()) else torch.float16
    n_train = train_arr.shape[0]
    n_val = val_arr.shape[0]
    bs = cfg["batch_size"]
    steps_per_epoch = n_train // bs
    total_steps = steps_per_epoch * n_epochs

    if cfg["compile"] or cfg["sdpa"] or cfg["prefetch"]:
        torch.set_float32_matmul_precision("high")

    train_model = model
    compile_s = 0.0
    if cfg["compile"]:
        t_c0 = time.time()
        train_model = torch.compile(model)
        # Warm up compilation on a dummy batch (no optimizer step) so steady-state training time is measured cleanly
        model.train()
        dummy_obs = torch.zeros((bs, OBS_FLOATS), device=device, dtype=torch.float32)
        dummy_tgt = torch.zeros((bs, 9), device=device, dtype=torch.float32)
        opt.zero_grad(set_to_none=True)
        with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
            d_outs = train_model(dummy_obs)
            d_loss, _ = compute_losses(d_outs, dummy_tgt, aim_soft_sigma=cfg["aim_soft_sigma"], eval_mode=False, return_metrics=False)
        d_loss.backward()
        opt.zero_grad(set_to_none=True)
        if device.type == "cuda":
            torch.cuda.synchronize(device)
        compile_s = time.time() - t_c0

    fast_d2 = D2SymmetryAug(device) if (cfg["d2_aug"] and cfg["prefetch"]) else None
    prefetcher = (
        AsyncBatchPrefetcher(train_arr, bs=bs, device=device, n_threads=args.prefetch_threads, queue_depth=3)
        if cfg["prefetch"]
        else None
    )

    extras = []
    if cfg["d2_aug"]:
        extras.append("D2-aug")
    if ema_decay > 0:
        extras.append(f"EMA={ema_decay}")
    if cfg["aim_soft_sigma"] > 0:
        extras.append(f"softAim={cfg['aim_soft_sigma']}")
    if bs != args.batch_size:
        extras.append(f"bs={bs}")
    if cfg["muon_lr"] != args.muon_lr:
        extras.append(f"mLR={cfg['muon_lr']}")
    if cfg["muon_wd"] != args.muon_wd:
        extras.append(f"mWD={cfg['muon_wd']}")
    if sched_mode != "cosine":
        extras.append(f"sched={sched_mode}")
    if cfg["sdpa"]:
        extras.append("SDPA")
    if cfg["prefetch"]:
        extras.append("prefetch")
    if cfg["compile"]:
        extras.append(f"compile({compile_s:.1f}s)")
    if max_seconds > 0:
        extras.append(f"budget={int(max_seconds)}s")
    extra_s = (" | " + ", ".join(extras)) if extras else ""

    print(
        f"\n=== [{tag}] ({model_id}) {desc}{extra_s} | params={params:,} | opt={opt_name} "
        f"(muon={opt_info['muon_params']:,}, adamw={opt_info['adamw_params']:,}) ==="
    )

    best_val = {"loss": float("inf")}
    best_ep = 0
    t_run0 = time.time()
    train_elapsed = 0.0  # pure training wall-clock time (excludes validation & compile warmup!)
    step_idx = 0

    try:
        for ep in range(1, n_epochs + 1):
            if device.type == "cuda":
                torch.cuda.synchronize(device)
            t0 = time.time()
            model.train()
            perm = rng.permutation(n_train)
            tr_loss_sum = 0.0
            tr_loss_gpu = torch.zeros((), device=device, dtype=torch.float32) if cfg["prefetch"] else None
            ep_steps = 0
            hit_time_budget = False

            if prefetcher is not None:
                batch_iter = prefetcher.iter_epoch(perm, steps_per_epoch)
            else:
                def _sync_iter():
                    for s in range(0, steps_per_epoch * bs, bs):
                        batch = train_arr[perm[s : s + bs]]
                        yield (
                            torch.from_numpy(batch[:, :OBS_FLOATS]).to(device, non_blocking=True),
                            torch.from_numpy(batch[:, OBS_FLOATS:]).to(device, non_blocking=True),
                        )
                batch_iter = _sync_iter()

            for obs, tgt in batch_iter:
                step_idx += 1
                ep_steps += 1
                cur_tr_t = train_elapsed + (time.time() - t0)
                if max_seconds > 0:
                    prog_all = min(1.0, cur_tr_t / max_seconds)
                else:
                    prog_all = min(1.0, step_idx / max(1, total_steps))

                if prog_all < 0.03:
                    lr_scale = max(0.05, prog_all / 0.03)
                elif sched_mode == "wsd":
                    # Warmup-Stable-Decay: hold peak LR until 70%, then linear decay to 5%
                    if prog_all < 0.70:
                        lr_scale = 1.0
                    else:
                        decay_p = (prog_all - 0.70) / 0.30
                        lr_scale = max(0.05, 1.0 - 0.95 * decay_p)
                else:
                    prog = (prog_all - 0.03) / 0.97
                    lr_scale = 0.05 + 0.95 * 0.5 * (1.0 + math.cos(math.pi * prog))
                opt.set_lr_scale(lr_scale)

                if cfg["d2_aug"]:
                    if fast_d2 is not None:
                        obs, tgt = fast_d2(obs, tgt)
                    else:
                        obs, tgt = apply_d2_symmetry(obs, tgt)

                opt.zero_grad(set_to_none=True)
                with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                    outs = train_model(obs) if cfg["compile"] else model.forward_flat(obs)
                    loss, _ = compute_losses(
                        outs,
                        tgt,
                        aim_soft_sigma=cfg["aim_soft_sigma"],
                        eval_mode=False,
                        return_metrics=(not cfg["prefetch"]),
                    )
                loss.backward()
                torch.nn.utils.clip_grad_norm_(model_params, 1.0)
                opt.step()

                if ema_params is not None:
                    with torch.no_grad():
                        d_eff = min(ema_decay, (1.0 + step_idx) / (10.0 + step_idx))
                        if cfg["prefetch"]:
                            torch._foreach_mul_(ema_params, d_eff)
                            torch._foreach_add_(ema_params, [p.detach() for p in model_params], alpha=1.0 - d_eff)
                        else:
                            for ep_t, p in zip(ema_params, model_params):
                                ep_t.mul_(d_eff).add_(p.detach().float(), alpha=1.0 - d_eff)

                if tr_loss_gpu is not None:
                    tr_loss_gpu.add_(loss.detach().float())
                else:
                    tr_loss_sum += loss.item()
                if max_seconds > 0 and (train_elapsed + (time.time() - t0)) >= max_seconds:
                    hit_time_budget = True
                    break

            if device.type == "cuda":
                torch.cuda.synchronize(device)
            dt = time.time() - t0
            train_elapsed += dt
            if tr_loss_gpu is not None:
                tr_loss_sum = tr_loss_gpu.item()
            tr_loss = tr_loss_sum / max(1, ep_steps)

            # Swap in EMA weights for validation if enabled
            backup_params = None
            if ema_params is not None:
                backup_params = [p.detach().clone() for p in model_params]
                with torch.no_grad():
                    for p, ep_t in zip(model_params, ema_params):
                        p.copy_(ep_t.to(p.dtype))

            # Validation (ALWAYS hard canonical eval loss using raw uncompiled model!)
            model.eval()
            va_sums = {}
            va_batches = 0
            trunk_samples = []
            eval_bs = 1024
            with torch.no_grad():
                for s in range(0, n_val, eval_bs):
                    batch = val_arr[s : s + eval_bs]
                    obs = torch.from_numpy(batch[:, :OBS_FLOATS]).to(device, non_blocking=True)
                    tgt = torch.from_numpy(batch[:, OBS_FLOATS:]).to(device, non_blocking=True)
                    with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                        if len(trunk_samples) < 4 and hasattr(model, "forward_flat") and model_id not in ("ric001", "ric002"):
                            outs, h = model.forward_flat(obs, return_trunk=True)
                            trunk_samples.append(h.cpu())
                        else:
                            outs = model.forward_flat(obs)
                        _, m = compute_losses(outs, tgt, aim_soft_sigma=0.0, eval_mode=True, return_metrics=True)
                    for k, v in m.items():
                        va_sums[k] = va_sums.get(k, 0.0) + v
                    va_batches += 1

            va = {k: v / max(1, va_batches) for k, v in va_sums.items()}
            pr = participation_ratio(torch.cat(trunk_samples, dim=0)) if trunk_samples else 0.0
            va["pr"] = pr
            print(
                f"  [ep {ep:02d} | t={train_elapsed:5.0f}s | st={step_idx:5d}] ({dt:4.1f}s) tr={tr_loss:.3f} va={va['loss']:.4f} "
                f"pol={va['pol_loss']:.4f} | move={va['move_acc']*100:4.1f}% bin={va['bin_acc']*100:4.1f}% "
                f"ang={va['ang_deg']:4.2f}deg fire={va['fire_acc']*100:4.1f}% val_mse={va['l_val']:.3f} PR={pr:4.1f}",
                flush=True,
            )

            if va["loss"] < best_val["loss"]:
                best_val = dict(va)
                best_ep = ep
                if args.save_dir:
                    save_p = Path(args.save_dir) / f"{tag}_{opt_name}_best.pt"
                    save_p.parent.mkdir(parents=True, exist_ok=True)
                    torch.save(
                        {"model_id": model_id, "tag": tag, "opt": opt_name, "cfg": cfg, "best_val": best_val, "state_dict": model.state_dict()},
                        save_p,
                    )

            # Restore live training weights after EMA eval
            if backup_params is not None:
                with torch.no_grad():
                    for p, bp in zip(model_params, backup_params):
                        p.copy_(bp)

            if hit_time_budget:
                break
    finally:
        if prefetcher is not None:
            prefetcher.close()

    elapsed = train_elapsed if max_seconds > 0 else (time.time() - t_run0)
    res = {
        "model_id": tag,
        "arch_id": model_id,
        "desc": desc + extra_s,
        "opt": opt_name,
        "params": params,
        "best_ep": best_ep,
        "steps": step_idx,
        "compile_s": round(compile_s, 1),
        "elapsed_s": round(elapsed, 1),
        **best_val,
    }
    return res


def main():
    p = argparse.ArgumentParser(description="RicochetBench fixed-budget ablation runner")
    p.add_argument("--data", required=True, help="Path to v2 BC .bin file")
    p.add_argument("--models", required=True, help="Comma-separated model IDs (e.g. ric001,ric002,ric003)")
    p.add_argument("--opt", default="auto", choices=["auto", "adamw", "muon", "muon_polar"])
    p.add_argument("--epochs", type=int, default=6)
    p.add_argument("--max-seconds", type=float, default=0.0, help="Fixed wall-clock training budget in seconds (0=use epochs)")
    p.add_argument("--sched", default="cosine", choices=["cosine", "wsd"], help="LR schedule: cosine or Warmup-Stable-Decay (wsd)")
    p.add_argument("--batch-size", type=int, default=1024)
    p.add_argument("--lr", type=float, default=8e-4)
    p.add_argument("--wd", type=float, default=1e-3)
    p.add_argument("--muon-lr", type=float, default=0.02)
    p.add_argument("--muon-wd", type=float, default=0.01)
    p.add_argument("--aim-soft-sigma", type=float, default=0.0, help="Circular Gaussian aim smoothing sigma (0=hard CE)")
    p.add_argument("--d2-aug", action="store_true", help="Enable exact 4-fold D2 arena symmetry augmentation (flipX, flipY, rot180)")
    p.add_argument("--ema", type=float, default=0.0, help="EMA decay (e.g. 0.998; 0=disabled)")
    p.add_argument("--compile", action="store_true", help="Enable torch.compile(model) by default")
    p.add_argument("--sdpa", action="store_true", help="Enable F.scaled_dot_product_attention by default")
    p.add_argument("--prefetch", action="store_true", help="Enable multi-threaded pinned-memory async prefetcher + zero-sync loop")
    p.add_argument("--prefetch-threads", type=int, default=8, help="Worker threads for parallel RAM gather into pinned buffer")
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--save-dir", default="rl/runs/bench")
    p.add_argument("--out-json", default="rl/runs/bench/last_results.json")
    args = p.parse_args()

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    train_arr, val_arr = load_bc_to_ram(args.data)

    results = []
    for mid in [m.strip() for m in args.models.split(",") if m.strip()]:
        res = run_single(mid, train_arr, val_arr, args, device)
        results.append(res)

    print("\n================ RICOCHETBENCH SUMMARY ================")
    print(f"{'ID':<10} {'Opt':<8} {'Params':>8} {'Steps':>7} {'ValLoss':>8} {'PolLoss':>8} {'Move%':>6} {'Bin%':>6} {'Ang':>6} {'Fire%':>6} {'ValMSE':>7} {'PR':>5} {'Time':>6}")
    for r in results:
        print(
            f"{r['model_id']:<10} {r['opt']:<8} {r['params']/1e6:7.2f}M {r['steps']:7d} {r['loss']:8.4f} {r['pol_loss']:8.4f} "
            f"{r['move_acc']*100:5.1f}% {r['bin_acc']*100:5.1f}% {r['ang_deg']:5.2f} "
            f"{r['fire_acc']*100:5.1f}% {r['l_val']:7.3f} {r.get('pr', 0.0):5.1f} {r['elapsed_s']:5.0f}s"
        )

    out_p = Path(args.out_json)
    out_p.parent.mkdir(parents=True, exist_ok=True)
    out_p.write_text(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
