"""
Stage 1 Production Pretrainer for RicochetNet v3 (RicochetBench Winning Stack):
  - Architecture: v3_large (9.60M: 4x4 Spatial + Scalar Cross-Attn + SwiGLU + Parallel Residuals)
  - Optimizer:    NS5 Muon on 2D hidden weights + AdamW on heads/convs/1D
  - Augmentation: Exact 4-Fold D2 Arena Symmetry ({id, flipX, flipY, rot180}) on GPU
  - Averaging:    Cosine EMA (0.998) evaluated & saved to best.pt
  - Recursive:    Mixes balanced gen34 dataset + optional win-only RL dataset while masking
                  value_head MSE to balanced games only (prevents critic bias for Stage 2 PPO!).
"""

from __future__ import annotations

import argparse
import json
import math
import struct
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.bench.optimizers import build_optimizer
from rl.bench.run_ablation import AsyncBatchPrefetcher, D2SymmetryAug, apply_d2_symmetry
from rl.env.vec_env import OBS_FLOATS
from rl.models.net import ModelConfig, RicochetNet


def load_rcbc(bin_path: str):
    with open(bin_path, "rb") as f:
        magic, ver, num_samples, floats_per = struct.unpack("<4sIII", f.read(16))
    assert magic == b"RCBC" and ver == 1 and floats_per == OBS_FLOATS + 9, (
        f"Bad RCBC header in {bin_path}: {magic}, {ver}, {num_samples}, {floats_per}"
    )
    mm = np.memmap(bin_path, dtype=np.float32, mode="r", offset=16, shape=(num_samples, floats_per))
    t0 = time.time()
    arr = np.array(mm, copy=True)
    print(f"[bc_v3] Loaded {bin_path}: {num_samples:,} samples ({arr.nbytes / 1e9:.2f} GB) in {time.time() - t0:.1f}s")
    return arr


def compute_v3_loss(outputs, tgt: torch.Tensor, val_mask: torch.Tensor | None = None, return_metrics: bool = True):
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
    l_bin = F.cross_entropy(bin_l, t_bin)
    pred_delta = delta_m.gather(1, t_bin.unsqueeze(1)).squeeze(1)
    aim_w = torch.where(t_fire == 1, 2.0, 0.5)
    l_delta = (F.smooth_l1_loss(pred_delta, t_delta, reduction="none") * aim_w).mean()
    l_fire = F.cross_entropy(fire_l, t_fire)
    if return_metrics:
        l_ult = F.cross_entropy(ult_l[ult_ready], t_ult[ult_ready]) if ult_ready.any() else torch.zeros((), device=tgt.device)
        l_mast = F.cross_entropy(mast_l[is_first], t_mast[is_first]) if is_first.any() else torch.zeros((), device=tgt.device)
    else:
        ult_f = ult_ready.to(move_l.dtype)
        l_ult = (F.cross_entropy(ult_l, t_ult, reduction="none") * ult_f).sum() / ult_f.sum().clamp(min=1.0)
        first_f = is_first.to(move_l.dtype)
        l_mast = (F.cross_entropy(mast_l, t_mast, reduction="none") * first_f).sum() / first_f.sum().clamp(min=1.0)

    if val_mask is not None:
        vm = val_mask.to(val.dtype)
        l_val = ((val - t_outcome) ** 2 * vm).sum() / vm.sum().clamp(min=1.0)
    else:
        l_val = F.mse_loss(val, t_outcome)

    total = l_move + 1.5 * l_bin + 1.5 * l_delta + 1.0 * l_fire + 0.5 * l_ult + 0.25 * l_mast + 0.5 * l_val

    if not return_metrics:
        return total, None

    with torch.no_grad():
        move_acc = (move_l.argmax(dim=-1) == t_move).float().mean().item()
        bin_acc = (bin_l.argmax(dim=-1) == t_bin).float().mean().item()
        fire_acc = (fire_l.argmax(dim=-1) == t_fire).float().mean().item()
        pred_bin = bin_l.argmax(dim=-1)
        pred_d = delta_m.gather(1, pred_bin.unsqueeze(1)).squeeze(1)
        bin_w = (2.0 * math.pi) / 64.0
        p_ang = (pred_bin.float() + 0.5) * bin_w + pred_d * (bin_w * 0.5)
        t_ang = (t_bin.float() + 0.5) * bin_w + t_delta * (bin_w * 0.5)
        ang_deg = torch.abs(torch.atan2(torch.sin(p_ang - t_ang), torch.cos(p_ang - t_ang))).mean().item() * (180.0 / math.pi)

    tot_v = total.item()
    vmse_v = l_val.item()
    return total, {
        "loss": tot_v,
        "pol_loss": tot_v - 0.5 * vmse_v,
        "move_acc": move_acc,
        "bin_acc": bin_acc,
        "fire_acc": fire_acc,
        "ang_deg": ang_deg,
        "val_mse": vmse_v,
    }


@torch.no_grad()
def evaluate_split(model, arr: np.ndarray, bs: int, device: torch.device, use_amp: bool, amp_dtype):
    model.eval()
    sums = {}
    batches = 0
    for s in range(0, arr.shape[0], bs):
        batch = arr[s : s + bs]
        obs = torch.from_numpy(batch[:, :OBS_FLOATS]).to(device, non_blocking=True)
        tgt = torch.from_numpy(batch[:, OBS_FLOATS:]).to(device, non_blocking=True)
        with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
            outs = model.forward_flat(obs)
            _, m = compute_v3_loss(outs, tgt, val_mask=None)
        for k, v in m.items():
            sums[k] = sums.get(k, 0.0) + v
        batches += 1
    return {k: v / max(1, batches) for k, v in sums.items()}


def main():
    p = argparse.ArgumentParser(description="Stage 1 Production Pretrainer for RicochetNet v3")
    p.add_argument("--data", required=True, help="Primary balanced BC dataset (gen34)")
    p.add_argument("--extra-wins", default="", help="Optional win-only RL dataset (recursive Expert Iteration)")
    p.add_argument("--out", required=True, help="Output directory")
    p.add_argument("--preset", default="v3_large", choices=["v4_large", "v3_large", "v3_xl", "large"])
    p.add_argument("--epochs", type=int, default=12)
    p.add_argument("--batch-size", type=int, default=1024)
    p.add_argument("--lr", type=float, default=8e-4)
    p.add_argument("--wd", type=float, default=1e-3)
    p.add_argument("--muon-lr", type=float, default=0.02)
    p.add_argument("--muon-wd", type=float, default=0.01)
    p.add_argument("--ema", type=float, default=0.998)
    p.add_argument("--no-d2", action="store_true")
    p.add_argument("--compile", action="store_true", help="Enable torch.compile(model)")
    p.add_argument("--prefetch", action="store_true", help="Enable multi-threaded pinned-memory async prefetcher + zero-sync loop")
    p.add_argument("--prefetch-threads", type=int, default=8)
    p.add_argument("--val-frac", type=float, default=0.05)
    p.add_argument("--seed", type=int, default=42)
    args = p.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    rng = np.random.default_rng(args.seed)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    use_amp = device.type == "cuda"
    amp_dtype = torch.bfloat16 if (use_amp and torch.cuda.is_bf16_supported()) else torch.float16

    # Load primary balanced dataset (keep exact canonical tail val split!)
    base_arr = load_rcbc(args.data)
    n_val = max(1, int(base_arr.shape[0] * args.val_frac))
    n_tr_base = base_arr.shape[0] - n_val
    val_gen34 = base_arr[n_tr_base:]
    train_parts = [base_arr[:n_tr_base]]
    val_masks = [np.ones(n_tr_base, dtype=np.bool_)]

    val_rl = None
    if args.extra_wins:
        extra_arr = load_rcbc(args.extra_wins)
        n_val_rl = max(1, int(extra_arr.shape[0] * args.val_frac))
        n_tr_rl = extra_arr.shape[0] - n_val_rl
        val_rl = extra_arr[n_tr_rl:]
        train_parts.append(extra_arr[:n_tr_rl])
        # Mask value head MSE off win-only RL trajectories so critic stays calibrated!
        val_masks.append(np.zeros(n_tr_rl, dtype=np.bool_))

    train_arr = np.concatenate(train_parts, axis=0) if len(train_parts) > 1 else train_parts[0]
    train_vmask = np.concatenate(val_masks, axis=0) if len(val_masks) > 1 else val_masks[0]
    del train_parts, val_masks

    n_train = train_arr.shape[0]
    print(
        f"[bc_v3] Total train={n_train:,} (balanced_val_mask={int(train_vmask.sum()):,}) | "
        f"val_gen34={val_gen34.shape[0]:,}" + (f" | val_rl={val_rl.shape[0]:,}" if val_rl is not None else "")
    )

    cfg = ModelConfig.preset(args.preset)
    model = RicochetNet(cfg).to(device)
    model_params = list(model.parameters())
    opt, opt_info = build_optimizer(
        model,
        opt_name="muon",
        lr=args.lr,
        weight_decay=args.wd,
        muon_lr=args.muon_lr,
        muon_wd=args.muon_wd,
    )
    if args.compile or args.prefetch or cfg.use_sdpa:
        torch.set_float32_matmul_precision("high")

    bs = args.batch_size
    train_model = model
    if args.compile:
        t_c0 = time.time()
        train_model = torch.compile(model)
        model.train()
        d_obs = torch.zeros((bs, OBS_FLOATS), device=device, dtype=torch.float32)
        d_tgt = torch.zeros((bs, 9), device=device, dtype=torch.float32)
        d_vm = torch.ones((bs,), device=device, dtype=torch.bool)
        opt.zero_grad(set_to_none=True)
        with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
            d_outs = train_model(d_obs)
            d_loss, _ = compute_v3_loss(d_outs, d_tgt, val_mask=d_vm, return_metrics=False)
        d_loss.backward()
        opt.zero_grad(set_to_none=True)
        if device.type == "cuda":
            torch.cuda.synchronize(device)
        print(f"[bc] torch.compile warmup finished in {time.time() - t_c0:.1f}s", flush=True)

    print(
        f"[bc] Model preset={args.preset} (arch_v={cfg.arch_version}) params={model.count_params():,} "
        f"(muon={opt_info['muon_params']:,}, adamw={opt_info['adamw_params']:,}) "
        f"bs={bs} mLR={args.muon_lr} d2={not args.no_d2} ema={args.ema} "
        f"compile={args.compile} prefetch={args.prefetch} sdpa={cfg.use_sdpa}",
        flush=True,
    )

    ema_params = [p.detach().clone().float() for p in model_params] if args.ema > 0 else None
    fast_d2 = D2SymmetryAug(device) if (not args.no_d2 and args.prefetch) else None
    prefetcher = (
        AsyncBatchPrefetcher(train_arr, bs=bs, device=device, n_threads=args.prefetch_threads, queue_depth=3)
        if args.prefetch
        else None
    )

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    steps_per_epoch = n_train // bs
    total_steps = steps_per_epoch * args.epochs

    best_score = float("inf")
    step_idx = 0
    history = []

    try:
        for ep in range(1, args.epochs + 1):
            if device.type == "cuda":
                torch.cuda.synchronize(device)
            t0 = time.time()
            model.train()
            perm = rng.permutation(n_train)
            tr_loss_sum = 0.0
            tr_loss_gpu = torch.zeros((), device=device, dtype=torch.float32) if args.prefetch else None

            if prefetcher is not None:
                def _pref_iter():
                    for b_i, (obs_g, tgt_g) in enumerate(prefetcher.iter_epoch(perm, steps_per_epoch)):
                        s = b_i * bs
                        vm_g = torch.from_numpy(train_vmask[perm[s : s + bs]]).to(device, non_blocking=True)
                        yield obs_g, tgt_g, vm_g
                batch_iter = _pref_iter()
            else:
                def _sync_iter():
                    for s in range(0, steps_per_epoch * bs, bs):
                        idx = perm[s : s + bs]
                        batch = train_arr[idx]
                        yield (
                            torch.from_numpy(batch[:, :OBS_FLOATS]).to(device, non_blocking=True),
                            torch.from_numpy(batch[:, OBS_FLOATS:]).to(device, non_blocking=True),
                            torch.from_numpy(train_vmask[idx]).to(device, non_blocking=True),
                        )
                batch_iter = _sync_iter()

            for obs, tgt, vm in batch_iter:
                step_idx += 1
                warmup = max(1, int(0.03 * total_steps))
                if step_idx <= warmup:
                    lr_scale = step_idx / warmup
                else:
                    prog = (step_idx - warmup) / max(1, total_steps - warmup)
                    lr_scale = 0.05 + 0.95 * 0.5 * (1.0 + math.cos(math.pi * prog))
                opt.set_lr_scale(lr_scale)

                if not args.no_d2:
                    if fast_d2 is not None:
                        obs, tgt = fast_d2(obs, tgt)
                    else:
                        obs, tgt = apply_d2_symmetry(obs, tgt)

                opt.zero_grad(set_to_none=True)
                with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                    outs = train_model(obs) if args.compile else model.forward_flat(obs)
                    loss, _ = compute_v3_loss(outs, tgt, val_mask=vm, return_metrics=(not args.prefetch))
                loss.backward()
                torch.nn.utils.clip_grad_norm_(model_params, 1.0)
                opt.step()

                if ema_params is not None:
                    with torch.no_grad():
                        d_eff = min(args.ema, (1.0 + step_idx) / (10.0 + step_idx))
                        if args.prefetch:
                            torch._foreach_mul_(ema_params, d_eff)
                            torch._foreach_add_(ema_params, [p.detach() for p in model_params], alpha=1.0 - d_eff)
                        else:
                            for ep_t, p in zip(ema_params, model_params):
                                ep_t.mul_(d_eff).add_(p.detach().float(), alpha=1.0 - d_eff)
                if tr_loss_gpu is not None:
                    tr_loss_gpu.add_(loss.detach().float())
                else:
                    tr_loss_sum += loss.item()

            if device.type == "cuda":
                torch.cuda.synchronize(device)
            if tr_loss_gpu is not None:
                tr_loss_sum = tr_loss_gpu.item()
            tr_loss = tr_loss_sum / max(1, steps_per_epoch)

            # Evaluate EMA weights
            backup = None
            if ema_params is not None:
                backup = [p.detach().clone() for p in model_params]
                with torch.no_grad():
                    for p, ep_t in zip(model_params, ema_params):
                        p.copy_(ep_t.to(p.dtype))

            va_g = evaluate_split(model, val_gen34, 1024, device, use_amp, amp_dtype)
            va_r = evaluate_split(model, val_rl, 1024, device, use_amp, amp_dtype) if val_rl is not None else None
            dt = time.time() - t0

            msg = (
                f"[ep {ep:02d}/{args.epochs:02d}] ({dt:4.1f}s) tr={tr_loss:.3f} | "
                f"gen34_va={va_g['loss']:.4f} pol={va_g['pol_loss']:.4f} (mv={va_g['move_acc']*100:4.1f}% bin={va_g['bin_acc']*100:4.1f}% "
                f"ang={va_g['ang_deg']:4.2f}deg fire={va_g['fire_acc']*100:4.1f}% vmse={va_g['val_mse']:.3f})"
            )
            if va_r is not None:
                msg += (
                    f" | rl_va={va_r['loss']:.4f} pol={va_r['pol_loss']:.4f} (mv={va_r['move_acc']*100:4.1f}% "
                    f"bin={va_r['bin_acc']*100:4.1f}% ang={va_r['ang_deg']:4.2f}deg)"
                )
            print(msg, flush=True)

            # Selection metric: weighted average of gen34 + rl val loss if recursive, else gen34 val loss
            sel_loss = (0.6 * va_g["loss"] + 0.4 * va_r["loss"]) if va_r is not None else va_g["loss"]
            ckpt_payload = {
                "stage": f"bc_v{cfg.arch_version}",
                "epoch": ep,
                "model_config": model.export_config_dict(),
                "model_state_dict": {k: v.detach().cpu() for k, v in model.state_dict().items()},
                "val_gen34": va_g,
                "val_rl": va_r,
                "sel_loss": sel_loss,
            }
            torch.save(ckpt_payload, out_dir / "latest.pt")
            if sel_loss < best_score:
                best_score = sel_loss
                torch.save(ckpt_payload, out_dir / "best.pt")

            history.append({"epoch": ep, "tr": tr_loss, "val_gen34": va_g, "val_rl": va_r, "sel_loss": sel_loss})
            (out_dir / "history.json").write_text(json.dumps(history, indent=2))

            if backup is not None:
                with torch.no_grad():
                    for p, bp in zip(model_params, backup):
                        p.copy_(bp)
    finally:
        if prefetcher is not None:
            prefetcher.close()

    print(f"[bc] Finished! Best sel_loss={best_score:.4f} saved to {out_dir / 'best.pt'}", flush=True)


if __name__ == "__main__":
    main()
