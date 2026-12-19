#!/usr/bin/env python3
"""
Train a compact 32 -> 48 -> 24 -> 1 NNUE value net for Ricochet Arena (Python 3.6 + PyTorch 1.7 CPU compatible).
Exports Int8-quantized Base64 weights ready to paste directly into bot.js (~3.7 KiB!).
"""
import argparse
import base64
import json
import struct
import time
import numpy as np
import torch
import torch.nn as nn


class ValueNet(nn.Module):
    def __init__(self, in_dim=32, h1=48, h2=24):
        super(ValueNet, self).__init__()
        self.fc1 = nn.Linear(in_dim, h1)
        self.fc2 = nn.Linear(h1, h2)
        self.fc3 = nn.Linear(h2, 1)

    def forward(self, x):
        x = torch.relu(self.fc1(x))
        x = torch.relu(self.fc2(x))
        return self.fc3(x).squeeze(-1)


def quantize_i8(arr):
    max_abs = float(np.max(np.abs(arr)))
    scale = max_abs / 127.0 if max_abs > 1e-8 else 1.0
    q = np.clip(np.round(arr / scale), -127, 127).astype(np.int8)
    return q, scale


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data/nnue_train.bin")
    ap.add_argument("--out", default="data/nnue_weights.json")
    ap.add_argument("--epochs", type=int, default=25)
    ap.add_argument("--batch", type=int, default=4096)
    ap.add_argument("--lr", type=float, default=3e-3)
    ap.add_argument("--threads", type=int, default=16)
    ap.add_argument("--h1", type=int, default=48)
    ap.add_argument("--h2", type=int, default=24)
    ap.add_argument("--dim", type=int, default=32)
    ap.add_argument("--drop", default="")
    args = ap.parse_args()

    torch.set_num_threads(args.threads)
    torch.manual_seed(20261216)
    np.random.seed(20261216)

    raw = np.fromfile(args.data, dtype=np.float32).reshape(-1, args.dim + 2)
    game_ids = raw[:, 0].astype(np.int64)
    y = raw[:, 1]
    X = raw[:, 2:]
    if args.drop:
        drop_set = set(int(s) for s in args.drop.split(",") if s.strip())
        keep = [i for i in range(X.shape[1]) if i not in drop_set]
        X = X[:, keep].copy()
    in_dim = X.shape[1]
    print("Loaded %d rows (%d feats) from %s (win_rate=%.4f)" % (len(raw), in_dim, args.data, float(np.mean(y))))

    # Split by game_id (90% train, 10% val) so zero same-game leakage!
    val_mask = (game_ids % 10) == 0
    X_tr, y_tr = torch.from_numpy(X[~val_mask]), torch.from_numpy(y[~val_mask])
    X_va, y_va = torch.from_numpy(X[val_mask]), torch.from_numpy(y[val_mask])
    print("Train rows: %d | Val rows: %d" % (len(X_tr), len(X_va)))

    model = ValueNet(in_dim, args.h1, args.h2)
    opt = torch.optim.Adam(model.parameters(), lr=args.lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs)
    loss_fn = nn.BCEWithLogitsLoss()

    t0 = time.time()
    best_val = 1e9
    best_state = None
    n_tr = len(X_tr)

    for ep in range(1, args.epochs + 1):
        model.train()
        perm = torch.randperm(n_tr)
        tr_loss = 0.0
        steps = 0
        for i in range(0, n_tr, args.batch):
            idx = perm[i:i + args.batch]
            opt.zero_grad()
            logits = model(X_tr[idx])
            loss = loss_fn(logits, y_tr[idx])
            loss.backward()
            opt.step()
            tr_loss += float(loss.item())
            steps += 1
        sched.step()

        model.eval()
        with torch.no_grad():
            va_logits = model(X_va)
            va_loss = float(loss_fn(va_logits, y_va).item())
            va_acc = float(((va_logits > 0).float() == (y_va > 0.5).float()).float().mean().item())
        if va_loss < best_val:
            best_val = va_loss
            best_state = {k: v.clone() for k, v in model.state_dict().items()}
        if ep in (1, 5, 10, 15, 20, args.epochs):
            print("Epoch %2d/%d | tr_bce=%.4f | va_bce=%.4f | va_acc=%.2f%% | %.1fs" % (
                ep, args.epochs, tr_loss / max(1, steps), va_loss, va_acc * 100.0, time.time() - t0))

    model.load_state_dict(best_state)
    sd = {k: v.numpy() for k, v in model.state_dict().items()}

    # Quantize all 6 tensors to Int8 + verify quantized val BCE/acc
    names = ["fc1.weight", "fc1.bias", "fc2.weight", "fc2.bias", "fc3.weight", "fc3.bias"]
    q_bytes = bytearray()
    scales = []
    q_arrs = {}
    for n in names:
        q, sc = quantize_i8(sd[n])
        q_arrs[n] = q.astype(np.float32) * sc
        scales.append(round(sc, 7))
        q_bytes.extend(q.tobytes())

    # Verify quantized inference accuracy on validation set
    Xva_np = X[val_mask]
    h1 = np.maximum(0.0, Xva_np.dot(q_arrs["fc1.weight"].T) + q_arrs["fc1.bias"])
    h2 = np.maximum(0.0, h1.dot(q_arrs["fc2.weight"].T) + q_arrs["fc2.bias"])
    q_logits = h2.dot(q_arrs["fc3.weight"].T).reshape(-1) + q_arrs["fc3.bias"][0]
    q_bce = float(loss_fn(torch.from_numpy(q_logits), y_va).item())
    q_acc = float(np.mean((q_logits > 0) == (y[val_mask] > 0.5)))
    b64 = base64.b64encode(bytes(q_bytes)).decode("ascii")
    print("Quantized Int8 | va_bce=%.4f (fp32=%.4f) | va_acc=%.2f%% | payload=%d bytes (%.2f KiB)" % (
        q_bce, best_val, q_acc * 100.0, len(b64), len(b64) / 1024.0))

    out_obj = {
        "arch": [in_dim, args.h1, args.h2, 1],
        "scales": scales,
        "b64": b64,
        "val_bce_fp32": round(best_val, 5),
        "val_bce_int8": round(q_bce, 5),
        "val_acc_int8": round(q_acc, 5),
    }
    with open(args.out, "w") as f:
        json.dump(out_obj, f)
    print("Saved quantized weights to", args.out)


if __name__ == "__main__":
    main()
