"""
RicochetNet v2: Parameter-Golf-Inspired Spatial CNN + U-Net Gated Entity Transformer.

Steals proven high-efficiency architecture primitives from OpenAI Parameter Golf:
  - Parameter-free RMSNorm (faster & cleaner than LayerNorm)
  - QK-RMSNorm + learnable per-head q_gain (prevents attention collapse)
  - Attention Output Gate (GatedAttn, PR #1667/#1736) to filter irrelevant tokens
  - ReLU^2 MLPs (sharper, sparser activations)
  - Input-residual mixing (resid_mix with x0) preserving exact raw geometry across depth
  - U-Net encoder/decoder skip connections across Entity Transformer layers
  - Zero-initialized residual projections (_zero_init) for effortless deep optimization
  - Logit softcapping (15.0 * tanh(logits / 15.0)) for stable PPO updates
  - 100% explicit Linear/Conv2d ops for bit-exact ONNX and standalone JS export!
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass
from typing import Dict, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.distributions import Categorical, Normal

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


def rms_norm(x: torch.Tensor, eps: float = 1e-6) -> torch.Tensor:
    return x * torch.rsqrt(x.pow(2).mean(dim=-1, keepdim=True) + eps)


def relu_sq(x: torch.Tensor) -> torch.Tensor:
    r = F.relu(x)
    return r * r


@dataclass
class ModelConfig:
    cnn_base: int = 48
    entity_d_model: int = 256
    entity_heads: int = 8
    entity_layers: int = 4
    entity_mlp_mult: int = 3
    trunk_dim: int = 512
    trunk_blocks: int = 4
    trunk_mlp_mult: int = 2
    qk_gain_init: float = 2.5
    logit_softcap: float = 15.0
    num_move: int = 17
    num_aim_bins: int = 64
    num_mastery: int = 3
    arch_version: int = 2
    mlp_act: str = "relu2"
    parallel_resid: bool = False
    spatial_tokens: bool = False
    spatial_grid: int = 4
    scalar_token: bool = False
    max_ent_tokens: int = MAX_ENT
    action_queries: bool | str = False
    act_q_zero_init: bool = False
    scalar_film: bool = False
    val_detach: bool = False
    val_dropout: float = 0.0
    use_sdpa: bool = False

    @classmethod
    def preset(cls, name: str) -> "ModelConfig":
        if name == "tiny":
            return cls(cnn_base=16, entity_d_model=64, entity_heads=4, entity_layers=2, entity_mlp_mult=2, trunk_dim=128, trunk_blocks=2, trunk_mlp_mult=2)
        if name == "small":
            return cls(cnn_base=24, entity_d_model=128, entity_heads=4, entity_layers=2, entity_mlp_mult=2, trunk_dim=256, trunk_blocks=2, trunk_mlp_mult=2)
        if name == "medium":
            return cls(cnn_base=32, entity_d_model=192, entity_heads=6, entity_layers=4, entity_mlp_mult=3, trunk_dim=384, trunk_blocks=3, trunk_mlp_mult=2)
        if name == "large":
            return cls(cnn_base=48, entity_d_model=256, entity_heads=8, entity_layers=4, entity_mlp_mult=3, trunk_dim=512, trunk_blocks=4, trunk_mlp_mult=2)
        if name == "xl":
            return cls(cnn_base=64, entity_d_model=320, entity_heads=8, entity_layers=6, entity_mlp_mult=3, trunk_dim=640, trunk_blocks=4, trunk_mlp_mult=2)
        if name == "v3_large":
            return cls(
                cnn_base=48, entity_d_model=256, entity_heads=8, entity_layers=4, entity_mlp_mult=3,
                trunk_dim=512, trunk_blocks=4, trunk_mlp_mult=2, arch_version=3,
                mlp_act="swiglu", parallel_resid=True, spatial_tokens=True, spatial_grid=4, scalar_token=True,
            )
        if name == "v3_xl":
            return cls(
                cnn_base=56, entity_d_model=320, entity_heads=10, entity_layers=6, entity_mlp_mult=3,
                trunk_dim=640, trunk_blocks=4, trunk_mlp_mult=2, arch_version=3,
                mlp_act="swiglu", parallel_resid=True, spatial_tokens=True, spatial_grid=4, scalar_token=True,
            )
        if name == "v4_large":
            return cls(
                cnn_base=48, entity_d_model=256, entity_heads=8, entity_layers=4, entity_mlp_mult=3,
                trunk_dim=512, trunk_blocks=4, trunk_mlp_mult=2, arch_version=4,
                mlp_act="swiglu", parallel_resid=True, spatial_tokens=True, spatial_grid=4,
                scalar_token=True, max_ent_tokens=32, action_queries="policy",
                act_q_zero_init=True, scalar_film=True, val_detach=True, val_dropout=0.25,
                use_sdpa=True,
            )
        raise ValueError(f"Unknown model preset: {name}")


class PGTransformerBlock(nn.Module):
    """Parameter-Golf / RicochetNet v3 Block: resid_mix + QK-RMSNorm + q_gain + GatedAttn + SwiGLU/ReLU^2 + optional Parallel Resid."""

    def __init__(
        self,
        d_model: int,
        num_heads: int,
        mlp_mult: int = 3,
        qk_gain_init: float = 2.5,
        mlp_act: str = "relu2",
        parallel_resid: bool = False,
        use_sdpa: bool = False,
    ):
        super().__init__()
        assert d_model % num_heads == 0
        self.d_model = d_model
        self.num_heads = num_heads
        self.head_dim = d_model // num_heads
        self.scale = 1.0 / math.sqrt(self.head_dim)
        self.mlp_act = mlp_act
        self.parallel_resid = parallel_resid
        self.use_sdpa = use_sdpa

        self.q_proj = nn.Linear(d_model, d_model, bias=False)
        self.k_proj = nn.Linear(d_model, d_model, bias=False)
        self.v_proj = nn.Linear(d_model, d_model, bias=False)
        self.g_proj = nn.Linear(d_model, d_model, bias=True)  # Attention output gate
        self.o_proj = nn.Linear(d_model, d_model, bias=False)
        self.o_proj._zero_init = True

        self.q_gain = nn.Parameter(torch.full((num_heads,), qk_gain_init, dtype=torch.float32))
        self.attn_scale = nn.Parameter(torch.ones(d_model, dtype=torch.float32))
        self.mlp_scale = nn.Parameter(torch.ones(d_model, dtype=torch.float32))
        self.resid_mix = nn.Parameter(torch.stack([torch.ones(d_model), torch.zeros(d_model)]).float())

        hidden = d_model * mlp_mult
        if mlp_act == "swiglu":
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

    def forward(self, x: torch.Tensor, x0: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
        b, t, d = x.shape
        x = self.resid_mix[0].view(1, 1, d) * x + self.resid_mix[1].view(1, 1, d) * x0

        h = rms_norm(x)
        q = self.q_proj(h).view(b, t, self.num_heads, self.head_dim).transpose(1, 2)
        k = self.k_proj(h).view(b, t, self.num_heads, self.head_dim).transpose(1, 2)
        v = self.v_proj(h).view(b, t, self.num_heads, self.head_dim).transpose(1, 2)

        # QK-RMSNorm + learnable per-head gain
        if self.use_sdpa:
            q = (rms_norm(q) * self.q_gain.to(q.dtype).view(1, self.num_heads, 1, 1)).to(v.dtype)
            k = rms_norm(k).to(v.dtype)
            attn_mask = (mask > 0.5).unsqueeze(1).unsqueeze(2)
            y = F.scaled_dot_product_attention(q, k, v, attn_mask=attn_mask)
            y = y.transpose(1, 2).contiguous().view(b, t, d)
        else:
            q = rms_norm(q) * self.q_gain.view(1, self.num_heads, 1, 1)
            k = rms_norm(k)

            scores = torch.matmul(q, k.transpose(-2, -1)) * self.scale
            key_mask = mask.unsqueeze(1).unsqueeze(2)
            scores = scores + (1.0 - key_mask) * (-1e9)
            attn = torch.softmax(scores, dim=-1) * key_mask

            y = torch.matmul(attn, v).transpose(1, 2).contiguous().view(b, t, d)
        # Attention output gate
        y = y * torch.sigmoid(self.g_proj(h))
        attn_delta = self.attn_scale.view(1, 1, d) * self.o_proj(y)
        if self.parallel_resid:
            x = x + attn_delta + self.mlp_scale.view(1, 1, d) * self._mlp(h)
        else:
            x = x + attn_delta
            x = x + self.mlp_scale.view(1, 1, d) * self._mlp(rms_norm(x))
        return x * mask.unsqueeze(-1)


class PGResMLPBlock(nn.Module):
    """Parameter-Golf / v3 Residual MLP block: resid_mix + RMSNorm + SwiGLU/ReLU^2 + zero-init proj."""

    def __init__(self, dim: int, mlp_mult: int = 2, mlp_act: str = "relu2"):
        super().__init__()
        self.mlp_act = mlp_act
        hidden = dim * mlp_mult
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


class RicochetNet(nn.Module):
    def __init__(self, cfg: Optional[ModelConfig] = None):
        super().__init__()
        self.cfg = cfg or ModelConfig()
        c = self.cfg.cnn_base
        ed = self.cfg.entity_d_model
        td = self.cfg.trunk_dim

        # 1. Spatial 2D CNN encoder on [B, 10, 24, 24]
        self.conv1 = nn.Conv2d(GRID_C, c, kernel_size=3, stride=2, padding=1)        # -> [B, c, 12, 12]
        self.conv2 = nn.Conv2d(c, c * 2, kernel_size=3, stride=2, padding=1)         # -> [B, 2c, 6, 6]
        self.conv2b = nn.Conv2d(c * 2, c * 2, kernel_size=3, stride=1, padding=1)    # -> [B, 2c, 6, 6]
        self.conv3 = nn.Conv2d(c * 2, c * 4, kernel_size=3, stride=2, padding=1)     # -> [B, 4c, 3, 3]
        self.conv3b = nn.Conv2d(c * 4, c * 4, kernel_size=3, stride=1, padding=1)    # -> [B, 4c, 3, 3]
        self.spatial_fc = nn.Linear(c * 4 * 9, 384)
        if self.cfg.spatial_tokens:
            n_sp = self.cfg.spatial_grid * self.cfg.spatial_grid
            self.sp_tok_proj = nn.Linear(c * 2, ed)
            self.sp_pos_emb = nn.Parameter(torch.randn(1, n_sp, ed) * 0.02)
        else:
            self.sp_tok_proj = None
            self.sp_pos_emb = None

        # 2. U-Net Gated Entity (+ optional Spatial & Scalar) Transformer
        self.ent_in = nn.Linear(ENT_DIM, ed)
        self.num_enc = self.cfg.entity_layers // 2
        self.num_dec = self.cfg.entity_layers - self.num_enc
        self.num_skips = min(self.num_enc, self.num_dec)
        self.skip_weights = nn.Parameter(torch.ones(self.num_skips, ed, dtype=torch.float32))
        self.ent_blocks = nn.ModuleList(
            [
                PGTransformerBlock(
                    ed,
                    self.cfg.entity_heads,
                    self.cfg.entity_mlp_mult,
                    self.cfg.qk_gain_init,
                    mlp_act=self.cfg.mlp_act,
                    parallel_resid=self.cfg.parallel_resid,
                    use_sdpa=self.cfg.use_sdpa,
                )
                for _ in range(self.cfg.entity_layers)
            ]
        )
        # 4-head learned attention pooling + masked mean -> 384
        self.ent_pool_score = nn.Linear(ed, 4)
        self.ent_out = nn.Linear(ed * 5, 384)

        # 3. Scalar encoder on [B, 96]
        self.sc_fc1 = nn.Linear(SCALAR_DIM, 256)
        self.sc_fc2 = nn.Linear(256, 256)
        if self.cfg.scalar_token:
            self.sc_tok_proj = nn.Linear(256, ed)
        else:
            self.sc_tok_proj = None
        if self.cfg.scalar_film:
            self.sc_film = nn.Linear(256, ed * 2, bias=True)
            self.sc_film._zero_init = True
        else:
            self.sc_film = None

        self.num_act_q = 2 if self.cfg.action_queries == "policy" else (3 if self.cfg.action_queries is True else 0)
        if self.num_act_q > 0:
            self.act_q_emb = nn.Parameter(torch.randn(1, self.num_act_q, ed) * 0.02)
            self.act_q_move_proj = nn.Linear(ed, td, bias=False)
            self.act_q_aim_proj = nn.Linear(ed, td, bias=False)
            if self.cfg.act_q_zero_init:
                self.act_q_move_proj._zero_init = True
                self.act_q_aim_proj._zero_init = True
            self.act_q_val_proj = nn.Linear(ed, td, bias=False) if self.num_act_q == 3 else None
        else:
            self.act_q_emb = None
            self.act_q_move_proj = None
            self.act_q_aim_proj = None
            self.act_q_val_proj = None

        # 4. Fusion trunk (384 + 384 + 256 = 1024 -> td)
        self.fuse_fc = nn.Linear(384 + 384 + 256, td)
        self.trunk_blocks = nn.ModuleList(
            [PGResMLPBlock(td, self.cfg.trunk_mlp_mult, mlp_act=self.cfg.mlp_act) for _ in range(self.cfg.trunk_blocks)]
        )

        # 5. Softcapped Actor + Critic heads
        self.move_head = nn.Linear(td, self.cfg.num_move)
        self.aim_bin_head = nn.Linear(td, self.cfg.num_aim_bins)
        self.aim_delta_head = nn.Linear(td, self.cfg.num_aim_bins)
        self.aim_delta_log_std = nn.Parameter(torch.tensor([-1.5], dtype=torch.float32))
        self.fire_head = nn.Linear(td, 2)
        self.ult_head = nn.Linear(td, 2)
        self.mastery_head = nn.Linear(td, self.cfg.num_mastery)
        self.value_head = nn.Linear(td, 1)

        self._init_weights()

    def _init_weights(self) -> None:
        for m in self.modules():
            if isinstance(m, (nn.Linear, nn.Conv2d)):
                if getattr(m, "_zero_init", False):
                    nn.init.zeros_(m.weight)
                else:
                    nn.init.orthogonal_(m.weight, gain=math.sqrt(2.0))
                if m.bias is not None:
                    nn.init.zeros_(m.bias)
        # Open attention output gates moderately at start (bias = +1.0 -> sigmoid ≈ 0.73)
        for blk in self.ent_blocks:
            nn.init.constant_(blk.g_proj.bias, 1.0)
        for head in [self.move_head, self.aim_bin_head, self.aim_delta_head, self.fire_head, self.ult_head, self.mastery_head]:
            nn.init.orthogonal_(head.weight, gain=0.01)
            nn.init.zeros_(head.bias)
        nn.init.orthogonal_(self.value_head.weight, gain=1.0)
        nn.init.zeros_(self.value_head.bias)

    def count_params(self) -> int:
        return sum(p.numel() for p in self.parameters())

    def _softcap(self, x: torch.Tensor) -> torch.Tensor:
        cap = self.cfg.logit_softcap
        return cap * torch.tanh(x / cap)

    def forward_tensors(
        self,
        scalars: torch.Tensor,
        grid: torch.Tensor,
        entities: torch.Tensor,
        entity_mask: torch.Tensor,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        # 1. Spatial CNN
        g = F.relu(self.conv1(grid))
        g6 = F.relu(self.conv2(g))
        g6 = F.relu(g6 + self.conv2b(g6))
        g3 = F.relu(self.conv3(g6))
        g3 = F.relu(g3 + self.conv3b(g3))
        g_feat = F.relu(rms_norm(self.spatial_fc(g3.reshape(g3.shape[0], -1))))

        # 2. Scalars (computed before Transformer so optional scalar_token can cross-attend)
        s = relu_sq(rms_norm(self.sc_fc1(scalars)))
        s_feat = F.relu(rms_norm(self.sc_fc2(s)))

        # 3. U-Net Gated Transformer over Entities (+ optional 4x4 Spatial, Scalar & Policy Query tokens)
        b = entities.shape[0]
        ent_use = entities[:, : self.cfg.max_ent_tokens, :]
        mask_use = entity_mask[:, : self.cfg.max_ent_tokens]
        toks = [rms_norm(self.ent_in(ent_use)) * mask_use.unsqueeze(-1)]
        masks = [mask_use]
        if self.cfg.spatial_tokens:
            g_sp = F.adaptive_avg_pool2d(g6, (self.cfg.spatial_grid, self.cfg.spatial_grid)) if self.cfg.spatial_grid != 6 else g6
            n_sp = self.cfg.spatial_grid * self.cfg.spatial_grid
            sp_t = rms_norm(self.sp_tok_proj(g_sp.flatten(2).transpose(1, 2)) + self.sp_pos_emb)
            toks.append(sp_t)
            masks.append(torch.ones((b, n_sp), device=entities.device, dtype=entity_mask.dtype))
        if self.cfg.scalar_token:
            sc_t = rms_norm(self.sc_tok_proj(s_feat)).unsqueeze(1)
            toks.append(sc_t)
            masks.append(torch.ones((b, 1), device=entities.device, dtype=entity_mask.dtype))
        if self.num_act_q > 0:
            aq_t = rms_norm(self.act_q_emb.expand(b, -1, -1))
            toks.append(aq_t)
            masks.append(torch.ones((b, self.num_act_q), device=entities.device, dtype=entity_mask.dtype))

        e = torch.cat(toks, dim=1) if len(toks) > 1 else toks[0]
        full_mask = torch.cat(masks, dim=1) if len(masks) > 1 else masks[0]
        if self.sc_film is not None:
            gamma, beta = self.sc_film(s_feat).chunk(2, dim=-1)
            e = (e * (1.0 + gamma.unsqueeze(1)) + beta.unsqueeze(1)) * full_mask.unsqueeze(-1)
        e0 = e
        skips = []
        for i in range(self.num_enc):
            e = self.ent_blocks[i](e, e0, full_mask)
            skips.append(e)
        for i in range(self.num_dec):
            if skips:
                e = e + self.skip_weights[i].view(1, 1, -1) * skips.pop()
            e = self.ent_blocks[self.num_enc + i](e, e0, full_mask)

        e = rms_norm(e) * full_mask.unsqueeze(-1)
        aq_out = e[:, -self.num_act_q :, :] if self.num_act_q > 0 else None
        denom = full_mask.sum(dim=1, keepdim=True).clamp(min=1.0)
        e_mean = e.sum(dim=1) / denom

        p_logits = self.ent_pool_score(e)  # [B, T, 4]
        p_logits = p_logits + (1.0 - full_mask.unsqueeze(-1)) * (-1e9)
        p_w = torch.softmax(p_logits, dim=1) * full_mask.unsqueeze(-1)  # [B, T, 4]
        e_att0 = torch.sum(e * p_w[:, :, 0:1], dim=1)
        e_att1 = torch.sum(e * p_w[:, :, 1:2], dim=1)
        e_att2 = torch.sum(e * p_w[:, :, 2:3], dim=1)
        e_att3 = torch.sum(e * p_w[:, :, 3:4], dim=1)
        e_feat = F.relu(rms_norm(self.ent_out(torch.cat([e_mean, e_att0, e_att1, e_att2, e_att3], dim=-1))))

        # 4. Fusion trunk
        h = rms_norm(self.fuse_fc(torch.cat([g_feat, e_feat, s_feat], dim=-1)))
        h0 = h
        for blk in self.trunk_blocks:
            h = blk(h, h0)
        h = rms_norm(h)
        if self.num_act_q > 0 and aq_out is not None:
            h_mv = rms_norm(h + self.act_q_move_proj(aq_out[:, 0, :]))
            h_am = rms_norm(h + self.act_q_aim_proj(aq_out[:, 1, :]))
            h_vl = rms_norm(h + self.act_q_val_proj(aq_out[:, 2, :])) if self.act_q_val_proj is not None else h
        else:
            h_mv = h
            h_am = h
            h_vl = h
        h_val_in = h_vl.detach() if self.cfg.val_detach else h_vl
        h_val = F.dropout(h_val_in, p=self.cfg.val_dropout, training=self.training) if self.cfg.val_dropout > 0.0 else h_val_in

        # 5. Softcapped Actor + Critic heads
        move_logits = self._softcap(self.move_head(h_mv))
        aim_bin_logits = self._softcap(self.aim_bin_head(h_am))
        aim_delta_means = torch.tanh(self.aim_delta_head(h_am))
        fire_logits = self._softcap(self.fire_head(h_am))
        ult_logits = self._softcap(self.ult_head(h_mv))
        mastery_logits = self._softcap(self.mastery_head(h))
        value = self.value_head(h_val)
        return move_logits, aim_bin_logits, aim_delta_means, fire_logits, ult_logits, mastery_logits, value

    def forward_flat(self, obs_flat: torch.Tensor):
        b = obs_flat.shape[0]
        scalars = obs_flat[:, OFF_SCALAR:OFF_GRID]
        grid = obs_flat[:, OFF_GRID:OFF_ENT].reshape(b, GRID_C, GRID_S, GRID_S)
        entities = obs_flat[:, OFF_ENT:OFF_MASK].reshape(b, MAX_ENT, ENT_DIM)
        entity_mask = obs_flat[:, OFF_MASK:OBS_FLOATS]
        return self.forward_tensors(scalars, grid, entities, entity_mask)

    def forward(self, obs_flat: torch.Tensor):
        return self.forward_flat(obs_flat)

    def get_action_and_value(
        self,
        obs_flat: torch.Tensor,
        ult_ready: Optional[torch.Tensor] = None,
        is_first_turn: Optional[torch.Tensor] = None,
        actions: Optional[torch.Tensor] = None,
        deterministic: bool = False,
        fwd_outs: Optional[Tuple[torch.Tensor, ...]] = None,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        move_l, bin_l, delta_m, fire_l, ult_l, mast_l, val = (
            fwd_outs if fwd_outs is not None else self.forward_flat(obs_flat)
        )

        if ult_ready is None:
            ult_ready = obs_flat[:, 12] > 0.5
        else:
            ult_ready = ult_ready > 0.5
        if is_first_turn is None:
            is_first_turn = obs_flat[:, 55] > 0.5
        else:
            is_first_turn = is_first_turn > 0.5

        ult_l_masked = ult_l.clone()
        ult_l_masked[~ult_ready, 1] = -1e9

        d_move = Categorical(logits=move_l)
        d_bin = Categorical(logits=bin_l)
        d_fire = Categorical(logits=fire_l)
        d_ult = Categorical(logits=ult_l_masked)
        d_mast = Categorical(logits=mast_l)

        log_std = self.aim_delta_log_std.clamp(-3.5, 0.0)
        std = torch.exp(log_std)

        if actions is None:
            if deterministic:
                a_move = move_l.argmax(dim=-1)
                a_bin = bin_l.argmax(dim=-1)
                a_fire = fire_l.argmax(dim=-1)
                a_ult = ult_l_masked.argmax(dim=-1)
                a_mast = mast_l.argmax(dim=-1)
            else:
                a_move = d_move.sample()
                a_bin = d_bin.sample()
                a_fire = d_fire.sample()
                a_ult = d_ult.sample()
                a_mast = d_mast.sample()

            chosen_delta_mean = delta_m.gather(1, a_bin.unsqueeze(1)).squeeze(1)
            d_delta = Normal(chosen_delta_mean, std.expand_as(chosen_delta_mean))
            if deterministic:
                a_delta = chosen_delta_mean
            else:
                a_delta = d_delta.sample().clamp(-1.0, 1.0)

            actions = torch.stack(
                [
                    a_move.float(),
                    a_bin.float(),
                    a_delta.float(),
                    a_fire.float(),
                    a_ult.float(),
                    a_mast.float(),
                ],
                dim=-1,
            )
        else:
            a_move = actions[:, 0].long()
            a_bin = actions[:, 1].long()
            a_delta = actions[:, 2].clamp(-1.0, 1.0)
            a_fire = actions[:, 3].long()
            a_ult = actions[:, 4].long()
            a_mast = actions[:, 5].long()
            chosen_delta_mean = delta_m.gather(1, a_bin.unsqueeze(1)).squeeze(1)
            d_delta = Normal(chosen_delta_mean, std.expand_as(chosen_delta_mean))

        ult_f = ult_ready.float()
        first_f = is_first_turn.float()

        log_prob = (
            d_move.log_prob(a_move)
            + d_bin.log_prob(a_bin)
            + d_delta.log_prob(a_delta)
            + d_fire.log_prob(a_fire)
            + d_ult.log_prob(a_ult) * ult_f
            + d_mast.log_prob(a_mast) * first_f
        )
        entropy = (
            d_move.entropy()
            + d_bin.entropy()
            + 0.25 * d_delta.entropy()
            + d_fire.entropy()
            + d_ult.entropy() * ult_f
            + d_mast.entropy() * first_f
        )
        return actions, log_prob, entropy, val.squeeze(-1)

    def export_config_dict(self) -> Dict:
        return asdict(self.cfg)
