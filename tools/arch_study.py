#!/usr/bin/env python3
"""
Parameter-Golf style architecture study for Ricochet Arena NNUE (40 clean features).
Compares 8 compact architectures on exact game-ID-split val_bce, val_acc, params, and Int8 KiB.
"""
import copy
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

# Standardize continuous features? Keep raw [0,1] inputs so JS inference stays 0-overhead!
val_mask = (game_ids % 10) == 0
X_tr, y_tr = torch.from_numpy(X[~val_mask]), torch.from_numpy(y[~val_mask])
X_va, y_va = torch.from_numpy(X[val_mask]), torch.from_numpy(y[val_mask])
IN_DIM = X.shape[1]
print("Dataset: %d train | %d val | %d clean features\n" % (len(X_tr), len(X_va), IN_DIM))


class MLP(nn.Module):
    def __init__(self, h1, h2, act="relu"):
        super(MLP, self).__init__()
        self.fc1 = nn.Linear(IN_DIM, h1)
        self.fc2 = nn.Linear(h1, h2)
        self.fc3 = nn.Linear(h2, 1)
        self.act = act

    def _a(self, x):
        if self.act == "relu":
            return F.relu(x)
        if self.act == "screlu":
            c = torch.clamp(x, 0.0, 1.0)
            return c * c
        if self.act == "relu2":
            r = F.relu(x)
            return r * r
        if self.act == "lrelu2":
            r = F.leaky_relu(x, 0.25)
            return r * torch.abs(r)
        if self.act == "silu":
            return x * torch.sigmoid(x)
        return F.relu(x)

    def forward(self, x):
        x = self._a(self.fc1(x))
        x = self._a(self.fc2(x))
        return self.fc3(x).squeeze(-1)


class LoopedResMLP(nn.Module):
    """Parameter Golf Depth Recurrence: 1 shared 64x64 residual block looped 3x with step scales."""
    def __init__(self, dim=64, loops=3):
        super(LoopedResMLP, self).__init__()
        self.inp = nn.Linear(IN_DIM, dim)
        self.block1 = nn.Linear(dim, dim)
        self.block2 = nn.Linear(dim, dim)
        self.ln = nn.LayerNorm(dim)
        self.scales = nn.Parameter(torch.ones(loops) * 0.5)
        self.head = nn.Linear(dim, 1)
        self.loops = loops

    def forward(self, x):
        h = F.relu(self.inp(x))
        for k in range(self.loops):
            z = self.ln(h)
            c = torch.clamp(self.block1(z), 0.0, 1.0)
            h = h + self.scales[k] * self.block2(c * c)
        return self.head(F.relu(h)).squeeze(-1)


class SwiGLUNet(nn.Module):
    """Parameter Golf SwiGLU gating: native multiplicative feature interactions."""
    def __init__(self, h1=64, h2=48):
        super(SwiGLUNet, self).__init__()
        self.fc_g = nn.Linear(IN_DIM, h1)
        self.fc_v = nn.Linear(IN_DIM, h1)
        self.fc2 = nn.Linear(h1, h2)
        self.fc3 = nn.Linear(h2, 1)

    def forward(self, x):
        g = self.fc_g(x)
        h = (g * torch.sigmoid(g)) * self.fc_v(x)
        h = F.relu(self.fc2(h))
        return self.fc3(h).squeeze(-1)


class ResMLP2(nn.Module):
    """2 residual SCReLU blocks with LayerNorm."""
    def __init__(self, dim=64):
        super(ResMLP2, self).__init__()
        self.inp = nn.Linear(IN_DIM, dim)
        self.ln1 = nn.LayerNorm(dim)
        self.b1a = nn.Linear(dim, dim)
        self.b1b = nn.Linear(dim, dim)
        self.ln2 = nn.LayerNorm(dim)
        self.b2a = nn.Linear(dim, dim)
        self.b2b = nn.Linear(dim, dim)
        self.head = nn.Linear(dim, 1)

    def forward(self, x):
        h = F.relu(self.inp(x))
        c1 = torch.clamp(self.b1a(self.ln1(h)), 0.0, 1.0)
        h = h + 0.5 * self.b1b(c1 * c1)
        c2 = torch.clamp(self.b2a(self.ln2(h)), 0.0, 1.0)
        h = h + 0.5 * self.b2b(c2 * c2)
        return self.head(F.relu(h)).squeeze(-1)


def run_exp(name, model, epochs=45, lr=3e-3, wd=2e-4, use_ema=True):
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
            opt.step()
            if use_ema:
                with torch.no_grad():
                    for k, v in model.state_dict().items():
                        ema_sd[k].mul_(0.985).add_(v, alpha=0.015)
        sched.step()

        model.eval()
        with torch.no_grad():
            if use_ema and ep >= 10:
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
run_exp("Baseline ReLU 64-32", MLP(64, 32, "relu"), use_ema=False)
run_exp("ReLU 64-32 + EMA", MLP(64, 32, "relu"), use_ema=True)
run_exp("SCReLU 64-32 + EMA", MLP(64, 32, "screlu"), use_ema=True)
run_exp("ReLU^2 64-32 + EMA", MLP(64, 32, "relu2"), use_ema=True)
run_exp("SiLU 64-32 + EMA", MLP(64, 32, "silu"), use_ema=True)
run_exp("Wide SCReLU 128-32 + EMA", MLP(128, 32, "screlu"), use_ema=True)
run_exp("SwiGLU 64-48 + EMA", SwiGLUNet(64, 48), use_ema=True)
run_exp("LoopedRes 64x3 + EMA", LoopedResMLP(64, 3), use_ema=True)
run_exp("ResMLP2 64 + EMA", ResMLP2(64), use_ema=True)
