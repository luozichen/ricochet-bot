#!/usr/bin/env python3
"""
Train NNUE-3.0 (54 symmetric features -> 64 -> 32 -> [win_logit, dHp3s_aux])
using Parameter-Golf ReLU^2 activation + AdamW + EMA + multi-task 3s delta-HP auxiliary loss!
Exports quantized Int8 Base64 weights for the win_logit head (zero extra JS complexity!).
"""
import argparse
import base64
import json
import time
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F


class MultiTaskReLU2Net(nn.Module):
    def __init__(self, in_dim=54, h1=64, h2=32):
        super(MultiTaskReLU2Net, self).__init__()
        self.fc1 = nn.Linear(in_dim, h1)
        self.fc2 = nn.Linear(h1, h2)
        self.fc3 = nn.Linear(h2, 1)      # win_logit head (exported to JS!)
        self.hp_head = nn.Linear(h2, 1)  # 3s delta-effHP auxiliary head (training regularizer!)

    def forward(self, x):
        h = F.relu(self.fc1(x))
        h = h * h
        h = F.relu(self.fc2(h))
        h = h * h
        return self.fc3(h).squeeze(-1), torch.tanh(self.hp_head(h).squeeze(-1))


def quantize_i8(arr):
    max_abs = float(np.max(np.abs(arr)))
    scale = max_abs / 127.0 if max_abs > 1e-8 else 1.0
    q = np.clip(np.round(arr / scale), -127, 127).astype(np.int8)
    return q, scale


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data/nnue3_train.bin")
    ap.add_argument("--out", default="data/nnue3_weights.json")
    ap.add_argument("--h1", type=int, default=64)
    ap.add_argument("--h2", type=int, default=32)
    ap.add_argument("--epochs", type=int, default=45)
    ap.add_argument("--batch", type=int, default=4096)
    ap.add_argument("--lr", type=float, default=3e-3)
    ap.add_argument("--aux-w", type=float, default=0.35)
    ap.add_argument("--threads", type=int, default=16)
    args = ap.parse_args()

    torch.set_num_threads(args.threads)
    torch.manual_seed(20261216)
    np.random.seed(20261216)

    raw = np.fromfile(args.data, dtype=np.float32).reshape(-1, 57)
    game_ids = raw[:, 0].astype(np.int64)
    y_win = raw[:, 1]
    y_hp = raw[:, 2]
    X = raw[:, 3:]
    in_dim = X.shape[1]
    print("Loaded %d rows (%d feats) from %s (win_rate=%.4f)" % (len(raw), in_dim, args.data, float(np.mean(y_win))))

    val_mask = (game_ids % 10) == 0
    X_tr = torch.from_numpy(X[~val_mask])
    yw_tr = torch.from_numpy(y_win[~val_mask])
    yh_tr = torch.from_numpy(y_hp[~val_mask])
    X_va = torch.from_numpy(X[val_mask])
    yw_va = torch.from_numpy(y_win[val_mask])
    yh_va = torch.from_numpy(y_hp[val_mask])
    print("Train rows: %d | Val rows: %d" % (len(X_tr), len(X_va)))

    model = MultiTaskReLU2Net(in_dim, args.h1, args.h2)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=3e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs)
    bce_fn = nn.BCEWithLogitsLoss()
    hp_fn = nn.SmoothL1Loss()

    ema_sd = {k: v.clone() for k, v in model.state_dict().items()}
    best_val = 1e9
    best_state = None
    t0 = time.time()
    n_tr = len(X_tr)

    for ep in range(1, args.epochs + 1):
        model.train()
        perm = torch.randperm(n_tr)
        for i in range(0, n_tr, args.batch):
            idx = perm[i:i + args.batch]
            opt.zero_grad()
            w_lg, h_pr = model(X_tr[idx])
            loss = bce_fn(w_lg, yw_tr[idx]) + args.aux_w * hp_fn(h_pr, yh_tr[idx])
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt.step()
            with torch.no_grad():
                for k, v in model.state_dict().items():
                    ema_sd[k].mul_(0.985).add_(v, alpha=0.015)
        sched.step()

        model.eval()
        with torch.no_grad():
            if ep >= 10:
                cur = {k: v.clone() for k, v in model.state_dict().items()}
                model.load_state_dict(ema_sd)
                va_lg, va_hp = model(X_va)
                eval_sd = {k: v.clone() for k, v in model.state_dict().items()}
                model.load_state_dict(cur)
            else:
                va_lg, va_hp = model(X_va)
                eval_sd = {k: v.clone() for k, v in model.state_dict().items()}
            va_bce = float(bce_fn(va_lg, yw_va).item())
            va_acc = float(((va_lg > 0).float() == (yw_va > 0.5).float()).float().mean().item())
            va_hp_l = float(hp_fn(va_hp, yh_va).item())
        if va_bce < best_val:
            best_val = va_bce
            best_state = eval_sd
        if ep in (1, 10, 20, 30, args.epochs):
            print("Epoch %2d/%d | va_bce=%.4f | va_acc=%.2f%% | va_hp=%.4f | %.1fs" % (
                ep, args.epochs, va_bce, va_acc * 100.0, va_hp_l, time.time() - t0))

    model.load_state_dict(best_state)
    sd = {k: v.numpy() for k, v in model.state_dict().items()}
    names = ["fc1.weight", "fc1.bias", "fc2.weight", "fc2.bias", "fc3.weight", "fc3.bias", "hp_head.weight", "hp_head.bias"]
    q_bytes = bytearray()
    scales = []
    q_arrs = {}
    for n in names:
        q, sc = quantize_i8(sd[n])
        q_arrs[n] = q.astype(np.float32) * sc
        scales.append(round(sc, 7))
        q_bytes.extend(q.tobytes())

    Xva_np = X[val_mask]
    h1 = np.maximum(0.0, Xva_np.dot(q_arrs["fc1.weight"].T) + q_arrs["fc1.bias"])
    h1 = h1 * h1
    h2 = np.maximum(0.0, h1.dot(q_arrs["fc2.weight"].T) + q_arrs["fc2.bias"])
    h2 = h2 * h2
    q_logits = h2.dot(q_arrs["fc3.weight"].T).reshape(-1) + q_arrs["fc3.bias"][0]
    q_hp = np.tanh(h2.dot(q_arrs["hp_head.weight"].T).reshape(-1) + q_arrs["hp_head.bias"][0])
    q_bce = float(bce_fn(torch.from_numpy(q_logits), yw_va).item())
    q_hp_l = float(hp_fn(torch.from_numpy(q_hp), yh_va).item())
    q_acc = float(np.mean((q_logits > 0) == (y_win[val_mask] > 0.5)))
    b64 = base64.b64encode(bytes(q_bytes)).decode("ascii")
    print("Quantized Dual-Head Int8 ReLU^2 | va_bce=%.4f (fp32=%.4f) | va_acc=%.2f%% | va_hp=%.4f | payload=%d bytes (%.2f KiB)" % (
        q_bce, best_val, q_acc * 100.0, q_hp_l, len(b64), len(b64) / 1024.0))

    out_obj = {
        "arch": [in_dim, args.h1, args.h2, 2],
        "act": "relu2",
        "dual": True,
        "scales": scales,
        "b64": b64,
        "val_bce_fp32": round(best_val, 5),
        "val_bce_int8": round(q_bce, 5),
        "val_acc_int8": round(q_acc, 5),
        "val_hp_int8": round(q_hp_l, 5),
    }
    with open(args.out, "w") as f:
        json.dump(out_obj, f)
    print("Saved quantized NNUE-3.0 weights to", args.out)


if __name__ == "__main__":
    main()
