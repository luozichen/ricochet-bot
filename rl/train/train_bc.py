"""
Stage 1: Behavior Cloning + Value Pretraining from teacher trajectories (.bin).

Warm-starts BOTH the actor heads (move, aim_bin, aim_delta, fire, ult, mastery)
AND the critic value head V(s) from real game outcomes so Stage 2 PPO starts
with a calibrated policy and critic.

Supports single-GPU, multi-GPU (DataParallel on 2x RTX 6000D), and CPU smoke tests.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import struct
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, Dataset, Subset

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.env.vec_env import OBS_FLOATS
from rl.models.net import ModelConfig, RicochetNet


class MemmapBCDataset(Dataset):
    def __init__(self, bin_path: str):
        with open(bin_path, "rb") as f:
            header = f.read(16)
        magic, ver, num_samples, floats_per = struct.unpack("<4sIII", header)
        if magic != b"RCBC" or ver != 1:
            raise ValueError(f"Invalid BC file header: {magic!r}, v={ver}")
        if floats_per != OBS_FLOATS + 9:
            raise ValueError(f"Expected {OBS_FLOATS + 9} floats/sample, got {floats_per}")
        self.num_samples = num_samples
        self.floats_per = floats_per
        self.mm = np.memmap(
            bin_path,
            dtype=np.float32,
            mode="r",
            offset=16,
            shape=(num_samples, floats_per),
        )

    def __len__(self) -> int:
        return self.num_samples

    def __getitem__(self, idx: int):
        row = np.array(self.mm[idx], copy=True)
        obs = row[:OBS_FLOATS]
        tgt = row[OBS_FLOATS:]
        return obs, tgt


def compute_bc_loss(outputs, tgt: torch.Tensor):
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

    # Supervise per-bin fine offset at the ground-truth bin
    pred_delta = delta_m.gather(1, t_bin.unsqueeze(1)).squeeze(1)
    # Weight aim_delta slightly higher when firing
    aim_w = torch.where(t_fire == 1, 2.0, 0.5)
    l_delta = (F.smooth_l1_loss(pred_delta, t_delta, reduction="none") * aim_w).mean()

    l_fire = F.cross_entropy(fire_l, t_fire)

    if ult_ready.any():
        l_ult = F.cross_entropy(ult_l[ult_ready], t_ult[ult_ready])
    else:
        l_ult = torch.zeros((), device=tgt.device)

    if is_first.any():
        l_mast = F.cross_entropy(mast_l[is_first], t_mast[is_first])
    else:
        l_mast = torch.zeros((), device=tgt.device)

    l_val = F.mse_loss(val, t_outcome)

    total = l_move + 1.5 * l_bin + 1.5 * l_delta + 1.0 * l_fire + 0.5 * l_ult + 0.25 * l_mast + 0.5 * l_val

    with torch.no_grad():
        move_acc = (move_l.argmax(dim=-1) == t_move).float().mean().item()
        bin_acc = (bin_l.argmax(dim=-1) == t_bin).float().mean().item()
        fire_acc = (fire_l.argmax(dim=-1) == t_fire).float().mean().item()
        # Circular angular error in degrees
        pred_bin = bin_l.argmax(dim=-1)
        pred_d = delta_m.gather(1, pred_bin.unsqueeze(1)).squeeze(1)
        bin_w = (2.0 * math.pi) / 64.0
        p_ang = (pred_bin.float() + 0.5) * bin_w + pred_d * (bin_w * 0.5)
        t_ang = (t_bin.float() + 0.5) * bin_w + t_delta * (bin_w * 0.5)
        ang_err_deg = torch.abs(torch.atan2(torch.sin(p_ang - t_ang), torch.cos(p_ang - t_ang))).mean().item() * (180.0 / math.pi)

    metrics = {
        "loss": total.item(),
        "l_move": l_move.item(),
        "l_bin": l_bin.item(),
        "l_delta": l_delta.item(),
        "l_fire": l_fire.item(),
        "l_val": l_val.item(),
        "move_acc": move_acc,
        "bin_acc": bin_acc,
        "fire_acc": fire_acc,
        "ang_deg": ang_err_deg,
    }
    return total, metrics


def main():
    p = argparse.ArgumentParser(description="Stage 1 Behavior Cloning trainer for RicochetNet")
    p.add_argument("--data", required=True, help="Path to .bin file produced by collect_bc.js")
    p.add_argument("--out", required=True, help="Output run directory")
    p.add_argument("--preset", default="large", choices=["tiny", "small", "medium", "large", "xl"])
    p.add_argument("--epochs", type=int, default=20)
    p.add_argument("--batch-size", type=int, default=512)
    p.add_argument("--lr", type=float, default=1e-3)
    p.add_argument("--weight-decay", type=float, default=1e-4)
    p.add_argument("--val-frac", type=float, default=0.05)
    p.add_argument("--num-workers", type=int, default=4)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--device", default="auto", help="auto|cuda|cpu")
    p.add_argument("--no-amp", action="store_true")
    p.add_argument("--resume", default="", help="Optional checkpoint to resume from")
    args = p.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)

    if args.device == "auto":
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    else:
        device = torch.device(args.device)

    use_amp = (device.type == "cuda") and (not args.no_amp)
    amp_dtype = torch.bfloat16 if (use_amp and torch.cuda.is_bf16_supported()) else torch.float16

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    ds = MemmapBCDataset(args.data)
    n_total = len(ds)
    n_val = max(1, int(n_total * args.val_frac))
    n_train = n_total - n_val
    # Contiguous tail split avoids leaking adjacent frames of the same game into val!
    train_ds = Subset(ds, range(0, n_train))
    val_ds = Subset(ds, range(n_train, n_total))

    train_loader = DataLoader(
        train_ds,
        batch_size=args.batch_size,
        shuffle=True,
        num_workers=args.num_workers,
        pin_memory=(device.type == "cuda"),
        drop_last=(n_train >= args.batch_size),
    )
    val_loader = DataLoader(
        val_ds,
        batch_size=args.batch_size,
        shuffle=False,
        num_workers=min(2, args.num_workers),
        pin_memory=(device.type == "cuda"),
    )

    cfg = ModelConfig.preset(args.preset)
    net = RicochetNet(cfg).to(device)
    if args.resume:
        ckpt = torch.load(args.resume, map_location=device, weights_only=False)
        net.load_state_dict(ckpt["model_state_dict"])
        print(f"[train_bc] Resumed weights from {args.resume}")

    n_gpus = torch.cuda.device_count() if device.type == "cuda" else 0
    model = nn.DataParallel(net) if n_gpus > 1 else net

    print(
        f"[train_bc] device={device} gpus={n_gpus} amp={use_amp}({amp_dtype if use_amp else 'fp32'}) "
        f"preset={args.preset} params={net.count_params():,} train={n_train:,} val={n_val:,}"
    )

    optimizer = torch.optim.AdamW(net.parameters(), lr=args.lr, weight_decay=args.weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(1, args.epochs))
    scaler = torch.amp.GradScaler("cuda", enabled=(use_amp and amp_dtype == torch.float16))

    best_val_loss = float("inf")
    history = []

    for epoch in range(1, args.epochs + 1):
        t0 = time.time()
        model.train()
        tr_acc = {}
        tr_steps = 0

        for obs, tgt in train_loader:
            obs = obs.to(device, non_blocking=True)
            tgt = tgt.to(device, non_blocking=True)
            optimizer.zero_grad(set_to_none=True)

            with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                outputs = model.forward_flat(obs) if not isinstance(model, nn.DataParallel) else model(obs)
                loss, m = compute_bc_loss(outputs, tgt)

            scaler.scale(loss).backward()
            scaler.unscale_(optimizer)
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            scaler.step(optimizer)
            scaler.update()

            for k, v in m.items():
                tr_acc[k] = tr_acc.get(k, 0.0) + v
            tr_steps += 1

        scheduler.step()
        tr_avg = {k: v / max(1, tr_steps) for k, v in tr_acc.items()}

        # Validation
        model.eval()
        va_acc = {}
        va_steps = 0
        with torch.no_grad():
            for obs, tgt in val_loader:
                obs = obs.to(device, non_blocking=True)
                tgt = tgt.to(device, non_blocking=True)
                with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                    outputs = net.forward_flat(obs)
                    _, m = compute_bc_loss(outputs, tgt)
                for k, v in m.items():
                    va_acc[k] = va_acc.get(k, 0.0) + v
                va_steps += 1
        va_avg = {k: v / max(1, va_steps) for k, v in va_acc.items()}

        dt = time.time() - t0
        print(
            f"[ep {epoch:02d}/{args.epochs:02d}] ({dt:5.1f}s) "
            f"tr_loss={tr_avg['loss']:.3f} va_loss={va_avg['loss']:.3f} | "
            f"move={va_avg['move_acc']*100:4.1f}% bin={va_avg['bin_acc']*100:4.1f}% "
            f"ang={va_avg['ang_deg']:4.1f}deg fire={va_avg['fire_acc']*100:4.1f}% "
            f"val_mse={va_avg['l_val']:.3f}"
        )

        rec = {"epoch": epoch, "train": tr_avg, "val": va_avg, "lr": scheduler.get_last_lr()[0]}
        history.append(rec)

        ckpt = {
            "model_config": net.export_config_dict(),
            "model_state_dict": net.state_dict(),
            "epoch": epoch,
            "val_loss": va_avg["loss"],
            "stage": "bc",
        }
        torch.save(ckpt, out_dir / "latest.pt")
        if va_avg["loss"] < best_val_loss:
            best_val_loss = va_avg["loss"]
            torch.save(ckpt, out_dir / "best.pt")

    (out_dir / "bc_history.json").write_text(json.dumps(history, indent=2))
    print(f"[train_bc] Finished. Best val_loss={best_val_loss:.4f} saved to {out_dir / 'best.pt'}")


if __name__ == "__main__":
    main()
