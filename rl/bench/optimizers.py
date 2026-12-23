"""
Optimizers for RicochetBench ablations:
  - AdamW (standard baseline)
  - Muon + AdamW hybrid (orthogonalized 2D matrix updates via Newton-Schulz / Polar Express,
    inspired by OpenAI Parameter Golf & NeonBench neon213-Muon).
"""

from __future__ import annotations

import math
from typing import Iterable, List, Tuple

import torch
import torch.nn as nn


def zeropower_newtonschulz5(G: torch.Tensor, steps: int = 5, polar_express: bool = False) -> torch.Tensor:
    """
    Approximate orthogonal polar factor of 2D matrix G via 5-step Newton-Schulz iteration in bf16.
    """
    assert G.ndim == 2
    X = G.bfloat16()
    transposed = False
    if X.size(0) > X.size(1):
        X = X.T
        transposed = True
    X = X / (X.norm() + 1e-7)

    if polar_express:
        # Polar Express coefficients (Parameter Golf PR #1787) with official 1.01/1.02 safety damping in fp32
        X = G.float()
        if transposed:
            X = X.T
        X = X / (X.norm() * 1.02 + 1e-6)
        raw_coeffs = [
            (8.28721201814563, -23.595886519098837, 17.300387312530933),
            (4.107059111542203, -2.9478499167379106, 0.5448431082926601),
            (3.9486908534822946, -2.908902115962949, 0.5518191394370137),
            (3.3184196573706015, -2.488488024314874, 0.51004894012372),
            (2.300652019954817, -1.6689039845747493, 0.4188073119525673),
        ]
        coeffs = [(a / 1.01, b / (1.01 ** 3), c / (1.01 ** 5)) for a, b, c in raw_coeffs[:-1]] + [raw_coeffs[-1]]
        for a, b, c in coeffs[:steps]:
            A = X @ X.T
            B = b * A + c * (A @ A)
            X = a * X + B @ X
    else:
        # Standard Muon quintic NS5 coefficients
        a, b, c = 3.4445, -4.7750, 2.0315
        for _ in range(steps):
            A = X @ X.T
            B = b * A + c * (A @ A)
            X = a * X + B @ X

    if transposed:
        X = X.T
    return X


class Muon(torch.optim.Optimizer):
    """
    Muon optimizer for 2D hidden weight matrices (attention projections, MLP weights).
    Applies Nesterov momentum -> Newton-Schulz orthogonalization -> aspect-ratio RMS scaling -> decoupled WD.
    """

    def __init__(
        self,
        params: Iterable[nn.Parameter],
        lr: float = 0.02,
        momentum: float = 0.95,
        weight_decay: float = 0.01,
        ns_steps: int = 5,
        polar_express: bool = False,
        nesterov: bool = True,
    ):
        defaults = dict(
            lr=lr,
            momentum=momentum,
            weight_decay=weight_decay,
            ns_steps=ns_steps,
            polar_express=polar_express,
            nesterov=nesterov,
        )
        super().__init__(params, defaults)

    @torch.no_grad()
    def step(self, closure=None):
        loss = None
        if closure is not None:
            with torch.enable_grad():
                loss = closure()

        for group in self.param_groups:
            lr = group["lr"]
            beta = group["momentum"]
            wd = group["weight_decay"]
            ns_steps = group["ns_steps"]
            polar = group["polar_express"]
            nesterov = group["nesterov"]

            for p in group["params"]:
                if p.grad is None:
                    continue
                g = p.grad
                if g.ndim != 2:
                    continue

                state = self.state[p]
                if "momentum_buffer" not in state:
                    state["momentum_buffer"] = torch.zeros_like(g)
                buf = state["momentum_buffer"]
                buf.mul_(beta).add_(g)
                if nesterov:
                    g_eff = g.add(buf, alpha=beta)
                else:
                    g_eff = buf

                orth = zeropower_newtonschulz5(g_eff, steps=ns_steps, polar_express=polar)
                # Match update RMS to AdamW (~0.2 * sqrt(max(m, n)))
                scale = 0.2 * math.sqrt(max(p.shape[0], p.shape[1]))
                if wd > 0:
                    p.mul_(1.0 - lr * wd)
                p.add_(orth.to(p.dtype), alpha=-lr * scale)

        return loss


class HybridOptimizer:
    """Combines Muon for 2D hidden matrices + AdamW for convs, biases, 1D scales, and output heads."""

    def __init__(self, optimizers: List[torch.optim.Optimizer]):
        self.optimizers = optimizers

    def zero_grad(self, set_to_none: bool = True):
        for opt in self.optimizers:
            opt.zero_grad(set_to_none=set_to_none)

    def step(self):
        for opt in self.optimizers:
            opt.step()

    def set_lr_scale(self, scale: float):
        for opt in self.optimizers:
            for g in opt.param_groups:
                if "base_lr" not in g:
                    g["base_lr"] = g["lr"]
                g["lr"] = g["base_lr"] * scale


def build_optimizer(
    model: nn.Module,
    opt_name: str = "adamw",
    lr: float = 8e-4,
    weight_decay: float = 1e-3,
    muon_lr: float = 0.02,
    muon_wd: float = 0.01,
    muon_momentum: float = 0.95,
) -> Tuple[HybridOptimizer, dict]:
    if opt_name == "adamw":
        use_fused = any(p.is_cuda for p in model.parameters())
        opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay, fused=use_fused)
        for g in opt.param_groups:
            g["base_lr"] = g["lr"]
        return HybridOptimizer([opt]), {"muon_params": 0, "adamw_params": sum(p.numel() for p in model.parameters())}

    if opt_name in ("muon", "muon_polar"):
        muon_params = []
        adam_decay = []
        adam_no_decay = []
        head_keys = ("_head.", "ent_in.", "sc_fc1.", "ent_pool_score.")
        for name, p in model.named_parameters():
            if not p.requires_grad:
                continue
            is_head_or_input = any(k in name for k in head_keys)
            if p.ndim == 2 and not is_head_or_input and min(p.shape) >= 32:
                muon_params.append(p)
            elif p.ndim >= 2:
                adam_decay.append(p)
            else:
                adam_no_decay.append(p)

        opt_muon = Muon(
            muon_params,
            lr=muon_lr,
            momentum=muon_momentum,
            weight_decay=muon_wd,
            ns_steps=5,
            polar_express=(opt_name == "muon_polar"),
        )
        use_fused = any(p.is_cuda for p in adam_decay) or any(p.is_cuda for p in adam_no_decay)
        opt_adam = torch.optim.AdamW(
            [
                {"params": adam_decay, "lr": lr, "weight_decay": weight_decay},
                {"params": adam_no_decay, "lr": lr, "weight_decay": 0.0},
            ],
            fused=use_fused,
        )
        for opt in (opt_muon, opt_adam):
            for g in opt.param_groups:
                g["base_lr"] = g["lr"]
        info = {
            "muon_params": sum(p.numel() for p in muon_params),
            "adamw_params": sum(p.numel() for p in adam_decay) + sum(p.numel() for p in adam_no_decay),
        }
        return HybridOptimizer([opt_muon, opt_adam]), info

    raise ValueError(f"Unknown optimizer: {opt_name}")
