#!/usr/bin/env python3
"""
Parameter-Golf Round 2: Pushing ValBCE as low as possible under <30 KiB Int8 budget.
Tests U-Net skips, Looped-SwiGLU, Parallel Dual-Lane, DCN-v2 Feature Cross,
Periodic/Fourier Embeddings (NeurIPS 2022 Tabular SOTA), and their combinations.
"""
import math
import time
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

torch.set_num_threads(16)
torch.manual_seed(20261216)
np.random.seed(20261216)

raw = np.fromfile("data/nnue2_train.bin", dtype=np.float32).reshape(-1, 44)
game_ids = raw[:, 0].astype(np.int64)
y = raw[:, 1]
keep = [i for i in range(42) if i not in (14, 16)]
X = raw[:, 2:][:, keep].copy()

val_mask = (game_ids % 10) == 0
X_tr, y_tr = torch.from_numpy(X[~val_mask]), torch.from_numpy(y[~val_mask])
X_va, y_va = torch.from_numpy(X[val_mask]), torch.from_numpy(y[val_mask])
IN_DIM = X.shape[1]
print("Dataset: %d train | %d val | %d clean features\n" % (len(X_tr), len(X_va), IN_DIM))


class RMSNorm(nn.Module):
    def __init__(self, d, eps=1e-5):
        super(RMSNorm, self).__init__()
        self.w = nn.Parameter(torch.ones(d))
        self.eps = eps

    def forward(self, x):
        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.w


class PeriodicEmbed(nn.Module):
    """NeurIPS 2022 Periodic Embeddings for tabular continuous features."""
    def __init__(self, in_dim, k=4, out_dim=64):
        super(PeriodicEmbed, self).__init__()
        self.freq = nn.Parameter(torch.randn(in_dim, k) * 0.5)
        self.proj = nn.Linear(in_dim * (2 * k + 1), out_dim)

    def forward(self, x):
        ang = 2.0 * math.pi * x.unsqueeze(-1) * self.freq.unsqueeze(0)
        pe = torch.cat([x, torch.sin(ang).reshape(x.shape[0], -1), torch.cos(ang).reshape(x.shape[0], -1)], dim=-1)
        return self.proj(pe)


class UNetMLP(nn.Module):
    """Parameter Golf U-Net: 40->96->48 bottleneck (looped 2x) -> skip concat -> 64 -> 1."""
    def __init__(self):
        super(UNetMLP, self).__init__()
        self.enc1 = nn.Linear(IN_DIM, 96)
        self.ln1 = RMSNorm(96)
        self.enc2 = nn.Linear(96, 48)
        self.ln2 = RMSNorm(48)
        self.bot1 = nn.Linear(48, 48)
        self.bot2 = nn.Linear(48, 48)
        self.bscale = nn.Parameter(torch.ones(2) * 0.5)
        self.dec = nn.Linear(48 + 96, 64)
        self.ln3 = RMSNorm(64)
        self.head = nn.Linear(64, 1)

    def forward(self, x):
        e1 = F.relu(self.enc1(x))
        e1 = e1 * e1
        h = F.relu(self.enc2(self.ln1(e1)))
        for k in range(2):
            z = F.relu(self.bot1(self.ln2(h)))
            h = h + self.bscale[k] * self.bot2(z * z)
        d = F.relu(self.dec(torch.cat([h, e1], dim=-1)))
        return self.head(self.ln3(d * d)).squeeze(-1)


class LoopedSwiGLURes(nn.Module):
    """Parameter Golf Depth Recurrence + SwiGLU Gating + RMSNorm, looped 4x."""
    def __init__(self, dim=64, loops=4):
        super(LoopedSwiGLURes, self).__init__()
        self.inp = nn.Linear(IN_DIM, dim)
        self.norm = RMSNorm(dim)
        self.wg = nn.Linear(dim, dim)
        self.wv = nn.Linear(dim, dim)
        self.wo = nn.Linear(dim, dim)
        self.scales = nn.Parameter(torch.ones(loops) * 0.4)
        self.head = nn.Linear(dim, 1)
        self.loops = loops

    def forward(self, x):
        h = F.relu(self.inp(x))
        for k in range(self.loops):
            z = self.norm(h)
            g = self.wg(z)
            h = h + self.scales[k] * self.wo((g * torch.sigmoid(g)) * self.wv(z))
        return self.head(self.norm(h)).squeeze(-1)


class ParallelDualLane(nn.Module):
    """Parameter Golf PR #1529: Parallel ReLU^2 + SwiGLU residual lanes, looped 3x."""
    def __init__(self, dim=64, loops=3):
        super(ParallelDualLane, self).__init__()
        self.inp = nn.Linear(IN_DIM, dim)
        self.norm = RMSNorm(dim)
        # Lane A: ReLU^2 MLP
        self.a1 = nn.Linear(dim, dim)
        self.a2 = nn.Linear(dim, dim)
        # Lane B: Gated bilinear
        self.bg = nn.Linear(dim, dim // 2)
        self.bv = nn.Linear(dim, dim // 2)
        self.bo = nn.Linear(dim // 2, dim)
        self.sa = nn.Parameter(torch.ones(loops) * 0.4)
        self.sb = nn.Parameter(torch.ones(loops) * 0.4)
        self.head = nn.Linear(dim, 1)
        self.loops = loops

    def forward(self, x):
        h = F.relu(self.inp(x))
        for k in range(self.loops):
            z = self.norm(h)
            la = F.relu(self.a1(z))
            la = self.a2(la * la)
            g = self.bg(z)
            lb = self.bo((g * torch.sigmoid(g)) * self.bv(z))
            h = h + self.sa[k] * la + self.sb[k] * lb
        return self.head(self.norm(h)).squeeze(-1)


class DCNLoopedRes(nn.Module):
    """Deep & Cross Network v2 (2 explicit feature-cross layers) + LoopedRes 64x3."""
    def __init__(self, dim=64, loops=3):
        super(DCNLoopedRes, self).__init__()
        self.c1 = nn.Linear(IN_DIM, IN_DIM)
        self.c2 = nn.Linear(IN_DIM, IN_DIM)
        self.inp = nn.Linear(IN_DIM, dim)
        self.norm = RMSNorm(dim)
        self.b1 = nn.Linear(dim, dim)
        self.b2 = nn.Linear(dim, dim)
        self.scales = nn.Parameter(torch.ones(loops) * 0.45)
        self.head = nn.Linear(dim, 1)
        self.loops = loops

    def forward(self, x):
        xc = x + x * self.c1(x)
        xc = xc + x * self.c2(xc)
        h = F.relu(self.inp(xc))
        for k in range(self.loops):
            z = F.relu(self.b1(self.norm(h)))
            h = h + self.scales[k] * self.b2(z * z)
        return self.head(self.norm(h)).squeeze(-1)


class FourierLoopedRes(nn.Module):
    """Periodic/Fourier Tabular Embeddings + LoopedRes (ReLU^2) 64x3."""
    def __init__(self, dim=64, loops=3, k_freq=3):
        super(FourierLoopedRes, self).__init__()
        self.emb = PeriodicEmbed(IN_DIM, k=k_freq, out_dim=dim)
        self.norm = RMSNorm(dim)
        self.b1 = nn.Linear(dim, dim)
        self.b2 = nn.Linear(dim, dim)
        self.scales = nn.Parameter(torch.ones(loops) * 0.45)
        self.head = nn.Linear(dim, 1)
        self.loops = loops

    def forward(self, x):
        h = F.relu(self.emb(x))
        for k in range(self.loops):
            z = F.relu(self.b1(self.norm(h)))
            h = h + self.scales[k] * self.b2(z * z)
        return self.head(self.norm(h)).squeeze(-1)


class FourierUNet(nn.Module):
    """Periodic Embeddings + U-Net + SwiGLU bottleneck."""
    def __init__(self):
        super(FourierUNet, self).__init__()
        self.emb = PeriodicEmbed(IN_DIM, k=3, out_dim=96)
        self.ln1 = RMSNorm(96)
        self.enc2 = nn.Linear(96, 48)
        self.ln2 = RMSNorm(48)
        self.bg = nn.Linear(48, 48)
        self.bv = nn.Linear(48, 48)
        self.bo = nn.Linear(48, 48)
        self.bs = nn.Parameter(torch.ones(2) * 0.45)
        self.dec = nn.Linear(48 + 96, 64)
        self.ln3 = RMSNorm(64)
        self.head = nn.Linear(64, 1)

    def forward(self, x):
        e1 = F.relu(self.emb(x))
        h = F.relu(self.enc2(self.ln1(e1)))
        for k in range(2):
            z = self.ln2(h)
            g = self.bg(z)
            h = h + self.bs[k] * self.bo((g * torch.sigmoid(g)) * self.bv(z))
        d = F.relu(self.dec(torch.cat([h, e1], dim=-1)))
        return self.head(self.ln3(d * d)).squeeze(-1)


class FourierDCNLooped(nn.Module):
    """Kitchen-sink Parameter Golf: Periodic Embeddings + DCN cross + LoopedRes 64x3."""
    def __init__(self, dim=64, loops=3):
        super(FourierDCNLooped, self).__init__()
        self.c1 = nn.Linear(IN_DIM, IN_DIM)
        self.emb = PeriodicEmbed(IN_DIM, k=3, out_dim=dim)
        self.norm = RMSNorm(dim)
        self.b1 = nn.Linear(dim, dim)
        self.b2 = nn.Linear(dim, dim)
        self.scales = nn.Parameter(torch.ones(loops) * 0.45)
        self.head = nn.Linear(dim, 1)
        self.loops = loops

    def forward(self, x):
        xc = x + x * self.c1(x)
        h = F.relu(self.emb(xc))
        for k in range(self.loops):
            z = F.relu(self.b1(self.norm(h)))
            h = h + self.scales[k] * self.b2(z * z)
        return self.head(self.norm(h)).squeeze(-1)


def run_exp(name, model, epochs=50, lr=2.5e-3, wd=1e-3):
    torch.manual_seed(20261216)
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=wd)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs)
    loss_fn = nn.BCEWithLogitsLoss()
    n_params = sum(p.numel() for p in model.parameters())
    ema_sd = {k: v.clone() for k, v in model.state_dict().items()}
    best_va = 1e9
    best_acc = 0.0
    t0 = time.time()
    n_tr = len(X_tr)
    batch = 4096

    for ep in range(1, epochs + 1):
        model.train()
        perm = torch.randperm(n_tr)
        for i in range(0, n_tr, batch):
            idx = perm[i:i + batch]
            opt.zero_grad()
            loss = loss_fn(model(X_tr[idx]), y_tr[idx])
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt.step()
            with torch.no_grad():
                for k, v in model.state_dict().items():
                    ema_sd[k].mul_(0.985).add_(v, alpha=0.015)
        sched.step()

        model.eval()
        with torch.no_grad():
            if ep >= 12:
                cur = {k: v.clone() for k, v in model.state_dict().items()}
                model.load_state_dict(ema_sd)
                lg = model(X_va)
                model.load_state_dict(cur)
            else:
                lg = model(X_va)
            vl = float(loss_fn(lg, y_va).item())
            va = float(((lg > 0).float() == (y_va > 0.5).float()).float().mean().item())
            if vl < best_va:
                best_va = vl
                best_acc = va

    kb_i8 = (n_params * 4 / 3) / 1024.0
    print("| %-24s | %6d | %5.2f KiB | %.4f | %5.2f%% | %4.1fs |" % (
        name, n_params, kb_i8, best_va, best_acc * 100.0, time.time() - t0))


print("| Architecture             | Params | Int8 B64  | ValBCE | ValAcc | Time  |")
print("|--------------------------|--------|-----------|--------|--------|-------|")
run_exp("UNet-MLP (96-48x2-64)", UNetMLP())
run_exp("LoopedSwiGLU 64x4", LoopedSwiGLURes(64, 4))
run_exp("ParallelDualLane 64x3", ParallelDualLane(64, 3))
run_exp("DCN-v2 + LoopedRes 64x3", DCNLoopedRes(64, 3))
run_exp("Fourier + LoopedRes 64x3", FourierLoopedRes(64, 3, 3))
run_exp("Fourier + UNet-SwiGLU", FourierUNet())
run_exp("Fourier + DCN + Looped", FourierDCNLooped(64, 3))
