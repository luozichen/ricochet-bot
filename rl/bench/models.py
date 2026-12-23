"""
RicochetBench Architecture Registry (NeonBench / Parameter-Golf style).

Every numbered model `ric001`, `ric002`, ... is a clean, controlled variant
(~9.5M params) designed to isolate ONE architectural hypothesis on the exact
same validation split.
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass
from typing import Dict, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F

from rl.env.vec_env import (
    ENT_DIM,
    GRID_C,
    GRID_S,
    MAX_ENT,
    OFF_ENT,
    OFF_GRID,
    OFF_MASK,
    OFF_SCALAR,
    OBS_FLOATS,
    SCALAR_DIM,
)
from rl.models.net import ModelConfig, RicochetNet, relu_sq, rms_norm


class FlexibleTransformerBlock(nn.Module):
    """
    Configurable Parameter-Golf / NeonBench Transformer block supporting:
      - mlp_act: 'relu2' (Parameter Golf) or 'swiglu' (NeonBench neon005+)
      - gated_attn: 'proj' (Parameter Golf / neon016) | 'qkv_calc' (neon046) | 'none'
      - parallel_resid: True (Parameter Golf PR #1529) | False (sequential)
    """

    def __init__(
        self,
        d_model: int,
        num_heads: int,
        mlp_mult: float = 3.0,
        qk_gain_init: float = 2.5,
        mlp_act: str = "relu2",
        gated_attn: str = "proj",
        parallel_resid: bool = False,
        value_resid: bool = False,
        use_sdpa: bool = False,
    ):
        super().__init__()
        assert d_model % num_heads == 0
        self.d_model = d_model
        self.num_heads = num_heads
        self.head_dim = d_model // num_heads
        self.scale = 1.0 / math.sqrt(self.head_dim)
        self.mlp_act = mlp_act
        self.gated_attn = gated_attn
        self.parallel_resid = parallel_resid
        self.value_resid = value_resid
        self.use_sdpa = use_sdpa

        self.q_proj = nn.Linear(d_model, d_model, bias=False)
        self.k_proj = nn.Linear(d_model, d_model, bias=False)
        self.v_proj = nn.Linear(d_model, d_model, bias=False)
        if value_resid:
            # Parameter Golf / modded-nanogpt V-Residual: mix current v with layer-0 v0
            self.v_mix = nn.Parameter(torch.tensor([1.0, 0.0], dtype=torch.float32))
        else:
            self.v_mix = None
        if gated_attn == "proj":
            self.g_proj = nn.Linear(d_model, d_model, bias=True)
        elif gated_attn == "qkv_calc":
            # NeonBench neon046: sigma(W_g(Q+K+V) + b_g)
            self.g_proj = nn.Linear(d_model, d_model, bias=True)
        else:
            self.g_proj = None

        self.o_proj = nn.Linear(d_model, d_model, bias=False)
        self.o_proj._zero_init = True

        self.q_gain = nn.Parameter(torch.full((num_heads,), qk_gain_init, dtype=torch.float32))
        self.attn_scale = nn.Parameter(torch.ones(d_model, dtype=torch.float32))
        self.mlp_scale = nn.Parameter(torch.ones(d_model, dtype=torch.float32))
        self.resid_mix = nn.Parameter(torch.stack([torch.ones(d_model), torch.zeros(d_model)]).float())

        hidden = int(round(d_model * mlp_mult))
        if mlp_act == "swiglu":
            # Parameter-matched SwiGLU (2/3 hidden for w1, w_gate, w2)
            h_sw = max(64, int(round(hidden * 2 / 3 / 32)) * 32)
            self.ff1 = nn.Linear(d_model, h_sw, bias=False)
            self.ff_gate = nn.Linear(d_model, h_sw, bias=False)
            self.ff2 = nn.Linear(h_sw, d_model, bias=False)
        else:
            self.ff1 = nn.Linear(d_model, hidden, bias=False)
            self.ff_gate = None
            self.ff2 = nn.Linear(hidden, d_model, bias=False)
        self.ff2._zero_init = True

    def _mlp(self, h: torch.Tensor) -> torch.Tensor:
        if self.mlp_act == "swiglu":
            return self.ff2(F.silu(self.ff_gate(h)) * self.ff1(h))
        return self.ff2(relu_sq(self.ff1(h)))

    def forward(
        self,
        x: torch.Tensor,
        x0: torch.Tensor,
        mask: torch.Tensor,
        v0: Optional[torch.Tensor] = None,
        geo_bias: Optional[torch.Tensor] = None,
    ):
        b, t, d = x.shape
        x = self.resid_mix[0].view(1, 1, d) * x + self.resid_mix[1].view(1, 1, d) * x0
        h = rms_norm(x)

        q_raw = self.q_proj(h)
        k_raw = self.k_proj(h)
        v_raw = self.v_proj(h)

        q = q_raw.view(b, t, self.num_heads, self.head_dim).transpose(1, 2)
        k = k_raw.view(b, t, self.num_heads, self.head_dim).transpose(1, 2)
        v = v_raw.view(b, t, self.num_heads, self.head_dim).transpose(1, 2)

        v_out_init = v
        if self.v_mix is not None and v0 is not None:
            v = self.v_mix[0] * v + self.v_mix[1] * v0

        if self.use_sdpa:
            q = (rms_norm(q) * self.q_gain.to(q.dtype).view(1, self.num_heads, 1, 1)).to(v.dtype)
            k = rms_norm(k).to(v.dtype)
            if geo_bias is not None:
                key_bias = torch.where(mask > 0.5, 0.0, float("-inf")).to(v.dtype).unsqueeze(1).unsqueeze(2)
                attn_mask = geo_bias.to(v.dtype) + key_bias
            else:
                attn_mask = (mask > 0.5).unsqueeze(1).unsqueeze(2)
            y = F.scaled_dot_product_attention(q, k, v, attn_mask=attn_mask)
            y = y.transpose(1, 2).contiguous().view(b, t, d)
        else:
            q = rms_norm(q) * self.q_gain.view(1, self.num_heads, 1, 1)
            k = rms_norm(k)

            scores = torch.matmul(q, k.transpose(-2, -1)) * self.scale
            if geo_bias is not None:
                scores = scores + geo_bias
            key_mask = mask.unsqueeze(1).unsqueeze(2)
            scores = scores + (1.0 - key_mask) * (-1e9)
            attn = torch.softmax(scores, dim=-1) * key_mask

            y = torch.matmul(attn, v).transpose(1, 2).contiguous().view(b, t, d)
        if self.gated_attn == "proj":
            y = y * torch.sigmoid(self.g_proj(h))
        elif self.gated_attn == "qkv_calc":
            y = y * torch.sigmoid(self.g_proj(q_raw + k_raw + v_raw))

        attn_delta = self.attn_scale.view(1, 1, d) * self.o_proj(y)
        if self.parallel_resid:
            mlp_delta = self.mlp_scale.view(1, 1, d) * self._mlp(h)
            x = x + attn_delta + mlp_delta
        else:
            x = x + attn_delta
            x = x + self.mlp_scale.view(1, 1, d) * self._mlp(rms_norm(x))
        x = x * mask.unsqueeze(-1)
        return (x, v_out_init) if self.value_resid else x


class DualScaleHydraConvBlock(nn.Module):
    """NeonBench neon085/092 inspired 2D Dual-Scale Hydra spatial block: k=3 + dilated k=5 gate."""

    def __init__(self, ch: int):
        super().__init__()
        self.dw3 = nn.Conv2d(ch, ch, kernel_size=3, padding=1, groups=ch)
        self.dw5d = nn.Conv2d(ch, ch, kernel_size=3, padding=2, dilation=2, groups=ch)
        self.pw_val = nn.Conv2d(ch, ch, kernel_size=1)
        self.pw_out = nn.Conv2d(ch, ch, kernel_size=1)
        self.pw_out._zero_init = True

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        gate = torch.sigmoid(self.dw3(x) + self.dw5d(x))
        val = F.silu(self.pw_val(x))
        return x + self.pw_out(val * gate)


class FlexResMLPBlock(nn.Module):
    def __init__(self, dim: int, mlp_mult: float = 2.0, mlp_act: str = "relu2"):
        super().__init__()
        self.mlp_act = mlp_act
        hidden = int(round(dim * mlp_mult))
        if mlp_act == "swiglu":
            h_sw = max(64, int(round(hidden * 2 / 3 / 32)) * 32)
            self.fc1 = nn.Linear(dim, h_sw, bias=False)
            self.fc_gate = nn.Linear(dim, h_sw, bias=False)
            self.fc2 = nn.Linear(h_sw, dim, bias=False)
        else:
            self.fc1 = nn.Linear(dim, hidden, bias=False)
            self.fc_gate = None
            self.fc2 = nn.Linear(hidden, dim, bias=False)
        self.fc2._zero_init = True
        self.scale = nn.Parameter(torch.ones(dim, dtype=torch.float32))
        self.resid_mix = nn.Parameter(torch.stack([torch.ones(dim), torch.zeros(dim)]).float())

    def forward(self, x: torch.Tensor, x0: torch.Tensor) -> torch.Tensor:
        x = self.resid_mix[0].unsqueeze(0) * x + self.resid_mix[1].unsqueeze(0) * x0
        hn = rms_norm(x)
        if self.mlp_act == "swiglu":
            h = F.silu(self.fc_gate(hn)) * self.fc1(hn)
        else:
            h = relu_sq(self.fc1(hn))
        return x + self.scale.unsqueeze(0) * self.fc2(h)


class SparseMoEResMLPBlock(nn.Module):
    """Top-2 Sparse SwiGLU MoE residual block (4 experts) for specialized combat regimes."""

    def __init__(self, dim: int, mlp_mult: float = 2.0, num_experts: int = 4, top_k: int = 2):
        super().__init__()
        self.num_experts = num_experts
        self.top_k = top_k
        hidden = int(round(dim * mlp_mult))
        # Each expert has 0.65x single dense width so Top-2 active compute ~1.3x dense, total params ~2.6x
        h_sw = max(64, int(round(hidden * 0.5 / 32)) * 32)
        self.router = nn.Linear(dim, num_experts, bias=False)
        self.experts_fc1 = nn.ModuleList([nn.Linear(dim, h_sw, bias=False) for _ in range(num_experts)])
        self.experts_gate = nn.ModuleList([nn.Linear(dim, h_sw, bias=False) for _ in range(num_experts)])
        self.experts_fc2 = nn.ModuleList([nn.Linear(h_sw, dim, bias=False) for _ in range(num_experts)])
        for fc2 in self.experts_fc2:
            fc2._zero_init = True
        self.scale = nn.Parameter(torch.ones(dim, dtype=torch.float32))
        self.resid_mix = nn.Parameter(torch.stack([torch.ones(dim), torch.zeros(dim)]).float())

    def forward(self, x: torch.Tensor, x0: torch.Tensor) -> torch.Tensor:
        x = self.resid_mix[0].unsqueeze(0) * x + self.resid_mix[1].unsqueeze(0) * x0
        hn = rms_norm(x)
        logits = self.router(hn)
        top_v, top_i = torch.topk(logits, self.top_k, dim=-1)
        weights = torch.softmax(top_v, dim=-1)  # [B, top_k]
        # Compute all 4 small experts batched cleanly & gather weighted sum (super fast on GPU for E=4)
        exp_outs = torch.stack(
            [self.experts_fc2[e](F.silu(self.experts_gate[e](hn)) * self.experts_fc1[e](hn)) for e in range(self.num_experts)],
            dim=1,
        )  # [B, E, D]
        sel = exp_outs.gather(1, top_i.unsqueeze(-1).expand(-1, -1, hn.shape[-1]))  # [B, K, D]
        out = (sel * weights.unsqueeze(-1)).sum(dim=1)
        return x + self.scale.unsqueeze(0) * out


class CrossAttnPooler(nn.Module):
    """4 learned tactical queries (conditioned on scalar state) cross-attending over all tokens."""

    def __init__(self, d_model: int, scalar_dim: int = 256, num_queries: int = 4, num_heads: int = 8):
        super().__init__()
        self.num_queries = num_queries
        self.num_heads = num_heads
        self.head_dim = d_model // num_heads
        self.scale = 1.0 / math.sqrt(self.head_dim)
        self.base_q = nn.Parameter(torch.randn(1, num_queries, d_model) * 0.02)
        self.sc_to_q = nn.Linear(scalar_dim, num_queries * d_model, bias=False)
        self.k_proj = nn.Linear(d_model, d_model, bias=False)
        self.v_proj = nn.Linear(d_model, d_model, bias=False)
        self.o_proj = nn.Linear(d_model, d_model, bias=False)

    def forward(self, e: torch.Tensor, s_feat: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
        b, t, d = e.shape
        q = self.base_q + self.sc_to_q(s_feat).view(b, self.num_queries, d)
        q = rms_norm(q).view(b, self.num_queries, self.num_heads, self.head_dim).transpose(1, 2)
        k = rms_norm(self.k_proj(e)).view(b, t, self.num_heads, self.head_dim).transpose(1, 2)
        v = self.v_proj(e).view(b, t, self.num_heads, self.head_dim).transpose(1, 2)
        scores = torch.matmul(q, k.transpose(-2, -1)) * self.scale
        scores = scores + (1.0 - mask.unsqueeze(1).unsqueeze(2)) * (-1e9)
        attn = torch.softmax(scores, dim=-1) * mask.unsqueeze(1).unsqueeze(2)
        y = torch.matmul(attn, v).transpose(1, 2).contiguous().view(b, self.num_queries, d)
        return self.o_proj(y).reshape(b, self.num_queries * d)


class RicochetArchV3(nn.Module):
    """
    Unified experimental architecture supporting:
      - spatial_tokens: inject 6x6=36 CNN grid cells as tokens into the U-Net Transformer!
      - hydra_cnn: Dual-Scale 2D Hydra spatial blocks (NeonBench)
      - mlp_act: 'relu2' | 'swiglu'
      - gated_attn: 'proj' | 'qkv_calc' | 'none'
      - parallel_resid: True | False
      - depth_recur: loop middle transformer block(s) N times (Parameter Golf PR #1394!)
      - scalar_token: inject scalar state as token 0 into the Transformer so every entity attends to self state!
    """

    def __init__(
        self,
        cnn_base: int = 48,
        d_model: int = 256,
        num_heads: int = 8,
        num_layers: int = 4,
        mlp_mult: float = 3.0,
        trunk_dim: int = 512,
        trunk_blocks: int = 4,
        trunk_mlp_mult: float = 2.0,
        mlp_act: str = "relu2",
        gated_attn: str = "proj",
        parallel_resid: bool = False,
        spatial_tokens: bool = False,
        spatial_grid: int = 6,
        scalar_token: bool = False,
        hydra_cnn: bool = False,
        depth_recur: int = 1,
        trunk_dropout: float = 0.0,
        val_dropout: float = 0.0,
        joint_heads: bool = False,
        value_resid: bool = False,
        cross_pool: bool = False,
        geo_bias: bool = False,
        geo_bias_v2: bool = False,
        max_ent_tokens: int = MAX_ENT,
        action_queries: bool | str = False,
        act_q_zero_init: bool = False,
        val_detach: bool = False,
        scalar_film: bool = False,
        moe_trunk: bool = False,
        use_sdpa: bool = False,
        qk_gain_init: float = 2.5,
        logit_softcap: float = 15.0,
    ):
        super().__init__()
        self.spatial_tokens = spatial_tokens
        self.spatial_grid = spatial_grid
        self.scalar_token = scalar_token
        self.depth_recur = depth_recur
        self.trunk_dropout = trunk_dropout
        self.val_dropout = val_dropout
        self.val_detach = val_detach
        self.scalar_film = scalar_film
        self.joint_heads = joint_heads
        self.value_resid = value_resid
        self.cross_pool = cross_pool
        self.geo_bias = geo_bias
        self.geo_bias_v2 = geo_bias_v2
        self.max_ent_tokens = max_ent_tokens
        self.action_queries = action_queries
        self.act_q_zero_init = act_q_zero_init
        self.num_act_q = (
            4 if action_queries == "policy4"
            else (3 if action_queries is True else (2 if action_queries == "policy" else 0))
        )
        self.moe_trunk = moe_trunk
        self.use_sdpa = use_sdpa
        self.logit_softcap = logit_softcap
        self.d_model = d_model
        self.num_layers = num_layers
        self.num_heads = num_heads

        # 1. Spatial CNN
        self.conv1 = nn.Conv2d(GRID_C, cnn_base, kernel_size=3, stride=2, padding=1)        # 12x12
        self.conv2 = nn.Conv2d(cnn_base, cnn_base * 2, kernel_size=3, stride=2, padding=1)  # 6x6
        if hydra_cnn:
            self.conv2b = DualScaleHydraConvBlock(cnn_base * 2)
        else:
            self.conv2b = nn.Conv2d(cnn_base * 2, cnn_base * 2, kernel_size=3, stride=1, padding=1)
        self.hydra_cnn = hydra_cnn

        self.conv3 = nn.Conv2d(cnn_base * 2, cnn_base * 4, kernel_size=3, stride=2, padding=1)  # 3x3
        if hydra_cnn:
            self.conv3b = DualScaleHydraConvBlock(cnn_base * 4)
        else:
            self.conv3b = nn.Conv2d(cnn_base * 4, cnn_base * 4, kernel_size=3, stride=1, padding=1)
        self.spatial_fc = nn.Linear(cnn_base * 4 * 9, 384)

        if spatial_tokens:
            # Project each of the SxS spatial cells -> d_model + learned 2D positional embedding
            n_sp = spatial_grid * spatial_grid
            self.sp_tok_proj = nn.Linear(cnn_base * 2, d_model)
            self.sp_pos_emb = nn.Parameter(torch.randn(1, n_sp, d_model) * 0.02)
        else:
            self.sp_tok_proj = None
            self.sp_pos_emb = None

        # 2. Scalar encoder
        self.sc_fc1 = nn.Linear(SCALAR_DIM, 256)
        self.sc_fc2 = nn.Linear(256, 256)
        if scalar_token:
            self.sc_tok_proj = nn.Linear(256, d_model)
        else:
            self.sc_tok_proj = None
        if scalar_film:
            self.sc_film = nn.Linear(256, d_model * 2, bias=True)
            self.sc_film._zero_init = True
        else:
            self.sc_film = None

        # 3. U-Net Gated Transformer
        self.ent_in = nn.Linear(ENT_DIM, d_model)
        self.num_enc = num_layers // 2
        self.num_dec = num_layers - self.num_enc
        self.num_skips = min(self.num_enc, self.num_dec)
        self.skip_weights = nn.Parameter(torch.ones(self.num_skips, d_model, dtype=torch.float32))
        self.blocks = nn.ModuleList(
            [
                FlexibleTransformerBlock(
                    d_model=d_model,
                    num_heads=num_heads,
                    mlp_mult=mlp_mult,
                    qk_gain_init=qk_gain_init,
                    mlp_act=mlp_act,
                    gated_attn=gated_attn,
                    parallel_resid=parallel_resid,
                    value_resid=value_resid,
                    use_sdpa=use_sdpa,
                )
                for _ in range(num_layers)
            ]
        )
        if geo_bias or geo_bias_v2:
            # Exact D2-invariant 2D pairwise geometric attention bias
            # v1: (|dx|, |dy|, dist) shared across layers
            # v2: (|dx|, |dy|, dist, 1/(0.1+dist)) with separate per-layer head projections!
            in_g = 4 if geo_bias_v2 else 3
            out_g = (num_layers * num_heads) if geo_bias_v2 else num_heads
            self.geo_mlp1 = nn.Linear(in_g, 24)
            self.geo_mlp2 = nn.Linear(24, out_g)
            self.geo_mlp2._zero_init = True
            s_g = spatial_grid
            half_px = 360.0
            coords = []
            for gy in range(s_g):
                cy = (-half_px + (gy + 0.5) * (720.0 / s_g)) / 500.0
                for gx in range(s_g):
                    cx = (-half_px + (gx + 0.5) * (720.0 / s_g)) / 500.0
                    coords.append([cx, cy])
            self.register_buffer("sp_coords", torch.tensor(coords, dtype=torch.float32).unsqueeze(0))
        else:
            self.geo_mlp1 = None
            self.geo_mlp2 = None

        if self.num_act_q > 0:
            # Dedicated learnable action query tokens:
            #   True      -> 3 tokens [MOVE_Q, AIM_Q, VAL_Q]
            #   "policy"  -> 2 tokens [MOVE_Q, AIM_Q] (shared regularized value head on trunk h)
            #   "policy4" -> 4 tokens [MOVE_Q, AIM_Q, FIRE_Q, ULT_Q]
            self.act_q_emb = nn.Parameter(torch.randn(1, self.num_act_q, d_model) * 0.02)
            self.act_q_move_proj = nn.Linear(d_model, trunk_dim, bias=False)
            self.act_q_aim_proj = nn.Linear(d_model, trunk_dim, bias=False)
            self.act_q_fire_proj = nn.Linear(d_model, trunk_dim, bias=False) if self.num_act_q == 4 else None
            self.act_q_ult_proj = nn.Linear(d_model, trunk_dim, bias=False) if self.num_act_q == 4 else None
            if act_q_zero_init:
                self.act_q_move_proj._zero_init = True
                self.act_q_aim_proj._zero_init = True
                if self.act_q_fire_proj is not None:
                    self.act_q_fire_proj._zero_init = True
                if self.act_q_ult_proj is not None:
                    self.act_q_ult_proj._zero_init = True
            self.act_q_val_proj = nn.Linear(d_model, trunk_dim, bias=False) if self.num_act_q == 3 else None
        else:
            self.act_q_emb = None
            self.act_q_move_proj = None
            self.act_q_aim_proj = None
            self.act_q_fire_proj = None
            self.act_q_ult_proj = None
            self.act_q_val_proj = None

        if cross_pool:
            self.cross_pooler = CrossAttnPooler(d_model, scalar_dim=256, num_queries=4, num_heads=num_heads)
            self.ent_pool_score = None
        else:
            self.cross_pooler = None
            self.ent_pool_score = nn.Linear(d_model, 4)
        self.ent_out = nn.Linear(d_model * 5, 384)

        # 4. Fusion trunk
        self.fuse_fc = nn.Linear(384 + 384 + 256, trunk_dim)
        if moe_trunk:
            self.trunk_blocks = nn.ModuleList(
                [SparseMoEResMLPBlock(trunk_dim, trunk_mlp_mult, num_experts=4, top_k=2) for _ in range(trunk_blocks)]
            )
        else:
            self.trunk_blocks = nn.ModuleList(
                [FlexResMLPBlock(trunk_dim, trunk_mlp_mult, mlp_act=mlp_act) for _ in range(trunk_blocks)]
            )

        # 5. Heads
        self.move_head = nn.Linear(trunk_dim, 17)
        if joint_heads:
            self.move_to_aim = nn.Linear(17, trunk_dim, bias=False)
            self.move_to_aim._zero_init = True
            self.aim_to_fire = nn.Linear(17 + 64, trunk_dim, bias=False)
            self.aim_to_fire._zero_init = True
        else:
            self.move_to_aim = None
            self.aim_to_fire = None
        self.aim_bin_head = nn.Linear(trunk_dim, 64)
        self.aim_delta_head = nn.Linear(trunk_dim, 64)
        self.fire_head = nn.Linear(trunk_dim, 2)
        self.ult_head = nn.Linear(trunk_dim, 2)
        self.mastery_head = nn.Linear(trunk_dim, 3)
        self.value_head = nn.Linear(trunk_dim, 1)

        self._init_weights()

    def _init_weights(self):
        for m in self.modules():
            if isinstance(m, (nn.Linear, nn.Conv2d)):
                if getattr(m, "_zero_init", False):
                    nn.init.zeros_(m.weight)
                else:
                    nn.init.orthogonal_(m.weight, gain=math.sqrt(2.0))
                if m.bias is not None:
                    nn.init.zeros_(m.bias)
        for blk in self.blocks:
            if blk.g_proj is not None:
                nn.init.constant_(blk.g_proj.bias, 1.0)
        for head in [self.move_head, self.aim_bin_head, self.aim_delta_head, self.fire_head, self.ult_head, self.mastery_head]:
            nn.init.orthogonal_(head.weight, gain=0.01)
            nn.init.zeros_(head.bias)
        nn.init.orthogonal_(self.value_head.weight, gain=1.0)
        nn.init.zeros_(self.value_head.bias)

    def count_params(self) -> int:
        return sum(p.numel() for p in self.parameters())

    def _softcap(self, x: torch.Tensor) -> torch.Tensor:
        return self.logit_softcap * torch.tanh(x / self.logit_softcap)

    def forward(self, obs_flat: torch.Tensor, return_trunk: bool = False):
        return self.forward_flat(obs_flat, return_trunk=return_trunk)

    def forward_flat(self, obs_flat: torch.Tensor, return_trunk: bool = False):
        b = obs_flat.shape[0]
        scalars = obs_flat[:, OFF_SCALAR:OFF_GRID]
        grid = obs_flat[:, OFF_GRID:OFF_ENT].reshape(b, GRID_C, GRID_S, GRID_S)
        entities = obs_flat[:, OFF_ENT:OFF_MASK].reshape(b, MAX_ENT, ENT_DIM)
        entity_mask = obs_flat[:, OFF_MASK:OBS_FLOATS]

        # 1. Spatial CNN
        g = F.relu(self.conv1(grid))
        g6 = F.relu(self.conv2(g))
        g6 = self.conv2b(g6) if self.hydra_cnn else F.relu(g6 + self.conv2b(g6))
        g3 = F.relu(self.conv3(g6))
        g3 = self.conv3b(g3) if self.hydra_cnn else F.relu(g3 + self.conv3b(g3))
        g_feat = F.relu(rms_norm(self.spatial_fc(g3.reshape(b, -1))))

        # 2. Scalars
        s1 = relu_sq(rms_norm(self.sc_fc1(scalars)))
        s_feat = F.relu(rms_norm(self.sc_fc2(s1)))

        # 3. Build unified token sequence for U-Net Transformer
        ent_use = entities[:, : self.max_ent_tokens, :]
        mask_use = entity_mask[:, : self.max_ent_tokens]
        toks = [rms_norm(self.ent_in(ent_use)) * mask_use.unsqueeze(-1)]
        masks = [mask_use]

        if self.spatial_tokens:
            # g6: [B, 2C, 6, 6] -> optional pool to [B, 2C, S, S] -> [B, S*S, d_model]
            g_sp = F.adaptive_avg_pool2d(g6, (self.spatial_grid, self.spatial_grid)) if self.spatial_grid != 6 else g6
            n_sp = self.spatial_grid * self.spatial_grid
            sp_t = g_sp.flatten(2).transpose(1, 2)
            sp_t = rms_norm(self.sp_tok_proj(sp_t) + self.sp_pos_emb)
            toks.append(sp_t)
            masks.append(torch.ones((b, n_sp), device=obs_flat.device, dtype=entity_mask.dtype))

        if self.scalar_token:
            sc_t = rms_norm(self.sc_tok_proj(s_feat)).unsqueeze(1)
            toks.append(sc_t)
            masks.append(torch.ones((b, 1), device=obs_flat.device, dtype=entity_mask.dtype))

        if self.num_act_q > 0:
            aq_t = rms_norm(self.act_q_emb.expand(b, -1, -1))
            toks.append(aq_t)
            masks.append(torch.ones((b, self.num_act_q), device=obs_flat.device, dtype=entity_mask.dtype))

        e = torch.cat(toks, dim=1) if len(toks) > 1 else toks[0]
        full_mask = torch.cat(masks, dim=1) if len(masks) > 1 else masks[0]
        if self.sc_film is not None:
            gamma, beta = self.sc_film(s_feat).chunk(2, dim=-1)
            e = (e * (1.0 + gamma.unsqueeze(1)) + beta.unsqueeze(1)) * full_mask.unsqueeze(-1)
        e0 = e

        geo_b_all = None
        if self.geo_bias or self.geo_bias_v2:
            coord_parts = [ent_use[:, :, 6:8]]
            if self.spatial_tokens:
                coord_parts.append(self.sp_coords.expand(b, -1, -1).to(dtype=entities.dtype))
            if self.scalar_token:
                coord_parts.append(torch.zeros((b, 1, 2), device=obs_flat.device, dtype=entities.dtype))
            if self.num_act_q > 0:
                coord_parts.append(torch.zeros((b, self.num_act_q, 2), device=obs_flat.device, dtype=entities.dtype))
            pos = torch.cat(coord_parts, dim=1)  # [B, T, 2]
            diff = (pos.unsqueeze(2) - pos.unsqueeze(1)).abs()  # [B, T, T, 2] -> 100% D2-invariant!
            dist = torch.sqrt(diff.pow(2).sum(dim=-1, keepdim=True) + 1e-6)
            if self.geo_bias_v2:
                prox = 1.0 / (0.1 + dist)
                geo_in = torch.cat([diff, dist, prox], dim=-1)  # [B, T, T, 4]
                gb = self.geo_mlp2(F.silu(self.geo_mlp1(geo_in)))  # [B, T, T, L*H]
                geo_b_all = gb.view(b, pos.shape[1], pos.shape[1], self.num_layers, self.num_heads).permute(3, 0, 4, 1, 2)
            else:
                geo_in = torch.cat([diff, dist], dim=-1)  # [B, T, T, 3]
                geo_b_all = self.geo_mlp2(F.silu(self.geo_mlp1(geo_in))).permute(0, 3, 1, 2)

        def get_gb(layer_idx: int):
            if geo_b_all is None:
                return None
            return geo_b_all[layer_idx] if self.geo_bias_v2 else geo_b_all

        skips = []
        v0 = None
        for i in range(self.num_enc):
            out_blk = self.blocks[i](e, e0, full_mask, v0=v0, geo_bias=get_gb(i))
            if self.value_resid:
                e, v_cur = out_blk
                if v0 is None:
                    v0 = v_cur
            else:
                e = out_blk
            if self.depth_recur > 1 and i == self.num_enc - 1:
                for _ in range(self.depth_recur - 1):
                    out_r = self.blocks[i](e, e0, full_mask, v0=v0, geo_bias=get_gb(i))
                    e = out_r[0] if self.value_resid else out_r
            skips.append(e)
        for i in range(self.num_dec):
            if skips:
                e = e + self.skip_weights[i].view(1, 1, -1) * skips.pop()
            out_blk = self.blocks[self.num_enc + i](e, e0, full_mask, v0=v0, geo_bias=get_gb(self.num_enc + i))
            e = out_blk[0] if self.value_resid else out_blk

        e = rms_norm(e) * full_mask.unsqueeze(-1)
        aq_out = e[:, -self.num_act_q :, :] if self.num_act_q > 0 else None
        denom = full_mask.sum(dim=1, keepdim=True).clamp(min=1.0)
        e_mean = e.sum(dim=1) / denom

        if self.cross_pool:
            q_pooled = self.cross_pooler(e, s_feat, full_mask)
            e_feat = F.relu(rms_norm(self.ent_out(torch.cat([e_mean, q_pooled], dim=-1))))
        else:
            p_logits = self.ent_pool_score(e) + (1.0 - full_mask.unsqueeze(-1)) * (-1e9)
            p_w = torch.softmax(p_logits, dim=1) * full_mask.unsqueeze(-1)
            pooled = [e_mean] + [torch.sum(e * p_w[:, :, h : h + 1], dim=1) for h in range(4)]
            e_feat = F.relu(rms_norm(self.ent_out(torch.cat(pooled, dim=-1))))

        # 4. Fusion trunk
        h = rms_norm(self.fuse_fc(torch.cat([g_feat, e_feat, s_feat], dim=-1)))
        h0 = h
        for blk in self.trunk_blocks:
            h = blk(h, h0)
            if self.trunk_dropout > 0.0 and self.training:
                h = F.dropout(h, p=self.trunk_dropout, training=True)
        h = rms_norm(h)
        if self.num_act_q > 0 and aq_out is not None:
            h_mv = rms_norm(h + self.act_q_move_proj(aq_out[:, 0, :]))
            h_am = rms_norm(h + self.act_q_aim_proj(aq_out[:, 1, :]))
            h_fr = rms_norm(h + self.act_q_fire_proj(aq_out[:, 2, :])) if self.act_q_fire_proj is not None else h_am
            h_ul = rms_norm(h + self.act_q_ult_proj(aq_out[:, 3, :])) if self.act_q_ult_proj is not None else h_mv
            h_vl = rms_norm(h + self.act_q_val_proj(aq_out[:, 2, :])) if self.act_q_val_proj is not None else h
        else:
            h_mv = h
            h_am = h
            h_fr = h
            h_ul = h
            h_vl = h
        h_val_in = h_vl.detach() if self.val_detach else h_vl
        h_val = F.dropout(h_val_in, p=self.val_dropout, training=self.training) if self.val_dropout > 0.0 else h_val_in

        move_logits = self._softcap(self.move_head(h_mv))
        if self.joint_heads:
            p_move = torch.softmax(move_logits, dim=-1)
            h_aim = rms_norm(h_am + self.move_to_aim(p_move))
            aim_logits = self._softcap(self.aim_bin_head(h_aim))
            aim_delta = torch.tanh(self.aim_delta_head(h_aim))
            p_aim = torch.softmax(aim_logits, dim=-1)
            h_fire = rms_norm(h_am + self.aim_to_fire(torch.cat([p_move, p_aim], dim=-1)))
            fire_logits = self._softcap(self.fire_head(h_fire))
            ult_logits = self._softcap(self.ult_head(h_fire))
        else:
            aim_logits = self._softcap(self.aim_bin_head(h_am))
            aim_delta = torch.tanh(self.aim_delta_head(h_am))
            fire_logits = self._softcap(self.fire_head(h_fr))
            ult_logits = self._softcap(self.ult_head(h_ul))

        outs = (
            move_logits,
            aim_logits,
            aim_delta,
            fire_logits,
            ult_logits,
            self._softcap(self.mastery_head(h)),
            self.value_head(h_val),
        )
        if return_trunk:
            return outs, h
        return outs


def build_bench_model(model_id: str, use_sdpa: bool = False) -> Tuple[nn.Module, str]:
    """Registry of numbered RicochetBench models (~9.5M params each for fair comparison)."""
    if model_id == "ric001":
        return RicochetNet(ModelConfig.preset("large")), "v2 Baseline (9.57M, ReLU2, GatedAttn, AdamW)"
    if model_id == "ric002":
        return RicochetNet(ModelConfig.preset("large")), "ric001 + Muon optimizer (NS5 on 2D hidden weights)"
    if model_id == "ric003":
        return RicochetArchV3(spatial_tokens=True, scalar_token=True), "Spatial-Token (6x6=36) + Scalar-Token Cross-Attention into U-Net Transformer"
    if model_id == "ric004":
        return RicochetArchV3(mlp_act="swiglu"), "SwiGLU MLPs (NeonBench) replacing ReLU2 (param-matched)"
    if model_id == "ric005":
        return RicochetArchV3(hydra_cnn=True, cnn_base=56), "Dual-Scale 2D Hydra CNN (k=3 + dil-k=5 gated, NeonBench neon085/092)"
    if model_id == "ric006":
        return RicochetArchV3(spatial_tokens=True, scalar_token=True, parallel_resid=True), "Spatial+Scalar Tokens + Parallel Attn/MLP Residuals (PG PR #1529)"
    if model_id == "ric007":
        return RicochetArchV3(spatial_tokens=True, scalar_token=True, depth_recur=2), "Spatial+Scalar Tokens + Depth Recurrence x2 on middle layer (PG PR #1394)"
    if model_id == "ric008":
        return RicochetArchV3(spatial_tokens=True, scalar_token=True, gated_attn="qkv_calc"), "Spatial+Scalar Tokens + NeonBench neon046 QKV Calculated Intent Gate"
    if model_id == "ric009":
        return RicochetArchV3(
            cnn_base=56, d_model=320, num_heads=10, num_layers=6, mlp_mult=3.0,
            trunk_dim=640, trunk_blocks=4, spatial_tokens=True, scalar_token=True, mlp_act="swiglu",
        ), "XL Combined (~16M): Spatial+Scalar Tokens + SwiGLU + 6L U-Net d=320"
    if model_id == "ric010":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=6, scalar_token=True, mlp_act="swiglu",
        ), "Batch 1 Winner Stack: Spatial (6x6=36) + Scalar Cross-Attn + SwiGLU"
    if model_id == "ric010_fast":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
        ), "Fast Spatial (4x4=16) + Scalar Cross-Attn + SwiGLU (65 toks, ~1.5x faster)"
    if model_id == "ric010_reg":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            trunk_dropout=0.10, val_dropout=0.25,
        ), "Fast Spatial (4x4) + Scalar + SwiGLU + Trunk/Val Dropout (0.10/0.25)"
    if model_id == "ric013_reg":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            trunk_dropout=0.05, val_dropout=0.25,
        ), "ric010_fast + Light Trunk/Val Dropout (0.05/0.25)"
    if model_id == "ric014":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            depth_recur=2,
        ), "ric010_fast + Depth Recurrence x2 on deepest encoder layer (PG PR #1394)"
    if model_id == "ric015":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            gated_attn="qkv_calc",
        ), "ric010_fast + NeonBench neon046 QKV Calculated Intent Gate"
    if model_id == "ric016":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True,
        ), "ric010_fast + Parallel Attn/MLP Residuals (PG PR #1529)"
    if model_id == "ric017":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            joint_heads=True,
        ), "ric010_fast + Soft-Conditioned Joint Action Heads (move->aim->fire)"
    # === RicochetBench v4: Larger Scaling & Geometric / MoE / V-Residual Suite (v2.2.0 rules) ===
    if model_id == "v4_001":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True,
        ), "v4 Control (v3_large 9.6M): 4x4 Spatial + Scalar + SwiGLU + Parallel Resid"
    if model_id == "v4_002":
        return RicochetArchV3(
            cnn_base=56, d_model=320, num_heads=10, num_layers=6, mlp_mult=3.0,
            trunk_dim=640, trunk_blocks=4, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
        ), "v4 XL (16.6M): d=320 6L U-Net + trunk=640 + 4x4 Spatial + SwiGLU + Parallel"
    if model_id == "v4_003":
        return RicochetArchV3(
            cnn_base=64, d_model=384, num_heads=12, num_layers=6, mlp_mult=3.0,
            trunk_dim=768, trunk_blocks=6, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
        ), "v4 MEGA (~28M): d=384 6L U-Net + trunk=768 x6 + 4x4 Spatial + SwiGLU + Parallel"
    if model_id == "v4_004":
        return RicochetArchV3(
            cnn_base=56, d_model=320, num_heads=10, num_layers=6, mlp_mult=3.0,
            trunk_dim=640, trunk_blocks=4, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
            value_resid=True, cross_pool=True,
        ), "v4 XL + V-Residual (v_mix) + Scalar-Conditioned 4-Query Cross-Attn Pooling"
    if model_id == "v4_005":
        return RicochetArchV3(
            cnn_base=56, d_model=320, num_heads=10, num_layers=6, mlp_mult=3.0,
            trunk_dim=640, trunk_blocks=4, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
            geo_bias=True,
        ), "v4 XL + D2-Invariant 2D Geometric Relative Attention Bias B_geo(|dx|,|dy|,dist)"
    if model_id == "v4_006":
        return RicochetArchV3(
            cnn_base=56, d_model=320, num_heads=10, num_layers=6, mlp_mult=3.0,
            trunk_dim=640, trunk_blocks=4, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
            moe_trunk=True,
        ), "v4 XL + Sparse Top-2 MoE Fusion Trunk (4 SwiGLU Experts)"
    # === RicochetBench v4 Batch 2: Fixed Wall-Clock Time-Optimal Speed & Architecture Suite ===
    if model_id == "v4_b2_02":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, geo_bias_v2=True,
        ), "9.6M v4_001 + Per-Layer GeoBias v2 (|dx|,|dy|,d,1/(0.1+d))"
    if model_id == "v4_b2_03":
        return RicochetArchV3(
            cnn_base=32, d_model=192, num_heads=6, num_layers=4, mlp_mult=3.0,
            trunk_dim=384, trunk_blocks=3, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True, geo_bias_v2=True,
        ), "Turbo Compact (~5.2M): d=192 4L + trunk=384 x3 + cnn=32 + GeoBias v2 (~2x faster/ep)"
    if model_id == "v4_b2_04":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, geo_bias_v2=True, max_ent_tokens=32,
        ), "Active-32 Token Pruned (49 toks vs 65, 9.6M) + GeoBias v2"
    if model_id == "v4_b2_05":
        return RicochetArchV3(
            cnn_base=40, d_model=256, num_heads=8, num_layers=4, mlp_mult=3.0,
            trunk_dim=384, trunk_blocks=2, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True, geo_bias_v2=True,
            max_ent_tokens=32, action_queries=True,
        ), "Action-Query Transformer ([MOVE_Q,AIM_Q,VAL_Q] + sleek 2L 384 trunk + 52 toks + GeoBias v2)"
    if model_id == "v4_b2_06":
        return RicochetArchV3(
            cnn_base=40, d_model=320, num_heads=10, num_layers=2, mlp_mult=3.0,
            trunk_dim=384, trunk_blocks=2, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True, geo_bias_v2=True,
            max_ent_tokens=32,
        ), "Wide-Shallow Turbo (2L d=320 + sleek 2L 384 trunk + 49 toks + GeoBias v2)"
    # === RicochetBench v4 Batch 3: Stack Winners + Policy-Only Queries + Systems Speedup ===
    if model_id == "v4_b3_01":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, max_ent_tokens=32, use_sdpa=use_sdpa,
        ), "Active-32 (49 toks) + clean v4_001 (9.60M, Cosine, no GeoBias)"
    if model_id == "v4_b3_02":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, max_ent_tokens=32, geo_bias=True, use_sdpa=use_sdpa,
        ), "Active-32 (49 toks) + Shared GeoBias v1 (|dx|,|dy|,dist from v4_005)"
    if model_id == "v4_b3_03":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, max_ent_tokens=32, action_queries="policy",
            val_dropout=0.20, use_sdpa=use_sdpa,
        ), "Active-32 (51 toks) + Policy-Only Action Queries [MOVE_Q,AIM_Q] + Regularized Value Head"
    if model_id == "v4_b3_04":
        return RicochetArchV3(
            cnn_base=48, d_model=256, num_heads=8, num_layers=3, mlp_mult=3.0,
            trunk_dim=384, trunk_blocks=2, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
            max_ent_tokens=32, use_sdpa=use_sdpa,
        ), "Active-32 (49 toks) + Wide-Shallow 3L d=256 + sleek 2L 384 trunk (~5.8M Pareto)"
    # === RicochetBench v4 Batch 4: Detached Value Probe, Zero-Init Queries, Depth & 6x6 Spatial ===
    if model_id == "v4_b4_01":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, max_ent_tokens=32, use_sdpa=use_sdpa,
        ), "Clean Active-32 (9.60M, 49 toks, bs=2048, mLR=0.03 control)"
    if model_id == "v4_b4_06":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, max_ent_tokens=32, val_detach=True, val_dropout=0.25,
            use_sdpa=use_sdpa,
        ), "Clean Active-32 (9.60M, 49 toks) + Detached Value Probe (val_detach+drop=0.25)"
    if model_id == "v4_b4_02":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, max_ent_tokens=32, action_queries="policy",
            act_q_zero_init=True, val_detach=True, val_dropout=0.25, use_sdpa=use_sdpa,
        ), "Active-32 (51 toks) + Zero-Init [MOVE_Q,AIM_Q] + Detached Value Probe (9.87M)"
    if model_id == "v4_b4_03":
        return RicochetArchV3(
            cnn_base=48, d_model=256, num_heads=8, num_layers=3, mlp_mult=3.0,
            trunk_dim=384, trunk_blocks=2, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
            max_ent_tokens=32, action_queries="policy", act_q_zero_init=True,
            val_detach=True, val_dropout=0.25, use_sdpa=use_sdpa,
        ), "Wide-Shallow 3L d=256 + 2L 384 trunk (~6.0M) + Zero-Init [MOVE_Q,AIM_Q] + val_detach"
    if model_id == "v4_b4_04":
        return RicochetArchV3(
            cnn_base=48, d_model=256, num_heads=8, num_layers=6, mlp_mult=3.0,
            trunk_dim=384, trunk_blocks=2, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
            max_ent_tokens=32, action_queries="policy", act_q_zero_init=True,
            val_detach=True, val_dropout=0.25, use_sdpa=use_sdpa,
        ), "Deep 6L d=256 U-Net + sleek 2L 384 trunk (~8.7M) + Zero-Init [MOVE_Q,AIM_Q] + val_detach"
    if model_id == "v4_b4_05":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=6, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, max_ent_tokens=32, action_queries="policy",
            act_q_zero_init=True, val_detach=True, val_dropout=0.25, use_sdpa=use_sdpa,
        ), "High-Res 6x6 Spatial (71 toks) + Zero-Init [MOVE_Q,AIM_Q] + Detached Value Probe (9.87M)"
    # === RicochetBench v4 Batch 5: Final Arch & Hparam Polish on v4_b4_02 / v4_b4_03 ===
    if model_id == "v4_b5_01":
        return RicochetArchV3(
            cnn_base=48, d_model=256, num_heads=8, num_layers=4, mlp_mult=3.0,
            trunk_dim=384, trunk_blocks=2, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
            max_ent_tokens=32, action_queries="policy", act_q_zero_init=True,
            val_detach=True, val_dropout=0.25, use_sdpa=use_sdpa,
        ), "Sleek-Trunk 4L d=256 U-Net + 2L 384 trunk (~6.8M) + Zero-Init [MOVE_Q,AIM_Q] + val_detach"
    if model_id == "v4_b5_02":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, max_ent_tokens=32, action_queries="policy4",
            act_q_zero_init=True, val_detach=True, val_dropout=0.25, use_sdpa=use_sdpa,
        ), "4 Policy Queries [MOVE_Q,AIM_Q,FIRE_Q,ULT_Q] (53 toks, zero-init) + val_detach"
    if model_id == "v4_b5_05":
        return RicochetArchV3(
            cnn_base=48, d_model=320, num_heads=10, num_layers=4, mlp_mult=3.0,
            trunk_dim=384, trunk_blocks=2, spatial_tokens=True, spatial_grid=4,
            scalar_token=True, mlp_act="swiglu", parallel_resid=True,
            max_ent_tokens=32, action_queries="policy", act_q_zero_init=True,
            val_detach=True, val_dropout=0.25, use_sdpa=use_sdpa,
        ), "Wide 4L d=320 (10H) U-Net + sleek 2L 384 trunk (~9.5M) + Zero-Init [MOVE_Q,AIM_Q] + val_detach"
    if model_id == "v4_b5_06":
        return RicochetArchV3(
            spatial_tokens=True, spatial_grid=4, scalar_token=True, mlp_act="swiglu",
            parallel_resid=True, max_ent_tokens=32, action_queries="policy",
            act_q_zero_init=True, val_detach=True, val_dropout=0.25, scalar_film=True,
            use_sdpa=use_sdpa,
        ), "v4_b4_02 + Zero-Init Scalar FiLM Conditioning (s_feat -> gamma,beta on 51 toks)"
    raise ValueError(f"Unknown RicochetBench model_id: {model_id}")
