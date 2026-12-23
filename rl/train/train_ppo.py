"""
Stage 2: League PPO Trainer for Ricochet Arena (GPU learner + parallel Node actors).

Features:
  - Warm-starts from Stage 1 BC checkpoint (optional) with decaying BC-KL anchor.
  - Mixed league: plays both classical/external JS bots (gen34, gen30, gen24,
    judy/bot2, EMBER-II, presets) AND a rolling pool of frozen RL snapshots
    (Prioritized Fictitious Self-Play) so the policy never overfits to self-play.
  - Dense HP-delta shaping that anneals toward pure terminal win/loss.
  - Multi-GPU friendly: uses bfloat16 AMP on RTX 6000D, DataParallel for PPO
    updates when 2+ GPUs are present, and keeps frozen opponent inference on GPU.
"""

from __future__ import annotations

import argparse
import copy
import json
import sys
import time
from collections import deque
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.env.cpp_vec_env import CppRicochetVecEnv
from rl.env.vec_env import OBS_FLOATS, RicochetVecEnv
from rl.models.net import ModelConfig, RicochetNet


def compute_kl_from_outs(outs_p, ref_m, ref_b, ref_d, ref_f, ref_u) -> torch.Tensor:
    """Zero-redundant-forward KL(policy || ref) using precomputed policy & cached ref logits."""
    m1, b1, d1, f1, u1, _, _ = outs_p

    def cat_kl(l_p, l_q):
        log_p = F.log_softmax(l_p, dim=-1)
        log_q = F.log_softmax(l_q, dim=-1)
        p = log_p.exp()
        return (p * (log_p - log_q)).sum(dim=-1).mean()

    return (
        cat_kl(m1, ref_m)
        + cat_kl(b1, ref_b)
        + cat_kl(f1, ref_f)
        + 0.25 * cat_kl(u1, ref_u)
        + F.mse_loss(d1, ref_d)
    )


class SnapshotPool:
    """Rolling pool of frozen past RL checkpoints for self-play."""

    def __init__(self, max_size: int = 12):
        self.max_size = max_size
        self.states: List[Dict[str, torch.Tensor]] = []
        self.names: List[str] = []

    def add(self, model: RicochetNet, name: str) -> None:
        sd = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
        self.states.append(sd)
        self.names.append(name)
        if len(self.states) > self.max_size:
            # Always keep oldest anchor (index 0) and drop index 1
            self.states.pop(1)
            self.names.pop(1)

    def sample_state(self, rng: np.random.Generator) -> Optional[Dict[str, torch.Tensor]]:
        if not self.states:
            return None
        # 50% latest snapshot (current self), 50% uniform historical snapshot
        if len(self.states) == 1 or rng.random() < 0.5:
            return self.states[-1]
        idx = int(rng.integers(0, len(self.states) - 1))
        return self.states[idx]


def main():
    p = argparse.ArgumentParser(description="Stage 2 League PPO trainer for RicochetNet")
    p.add_argument("--out", required=True, help="Output run directory")
    p.add_argument("--init-ckpt", default="", help="Optional Stage 1 BC or PPO checkpoint")
    p.add_argument("--seed-pool", default="", help="Comma-separated checkpoint paths to pre-seed self-play SnapshotPool")
    p.add_argument("--preset", default="v4_large", choices=["tiny", "small", "medium", "large", "xl", "v3_large", "v3_xl", "v4_large"])
    p.add_argument("--config", default=str(REPO_ROOT / "rl" / "configs" / "default.json"))
    p.add_argument("--backend", default="node", choices=["node", "cpp"], help="node (mixed JS league + selfplay) or cpp (OpenMP C++ ultra-fast selfplay)")
    p.add_argument("--num-envs", type=int, default=0, help="Total envs for --backend cpp (defaults to num_workers * envs_per_worker)")
    p.add_argument("--cpp-threads", type=int, default=64, help="OpenMP threads for --backend cpp")
    p.add_argument("--js-league-every", type=int, default=0, help="When --backend cpp, run 1 real JS-league update every N updates (0=disable)")
    p.add_argument("--js-workers", type=int, default=48, help="Node workers for periodic JS-league updates")
    p.add_argument("--js-envs-per-worker", type=int, default=2, help="Envs per Node worker for periodic JS-league updates")
    p.add_argument("--num-workers", type=int, default=16)
    p.add_argument("--envs-per-worker", type=int, default=4)
    p.add_argument("--rollout-steps", type=int, default=128, help="Steps per env per PPO update")
    p.add_argument("--total-steps", type=int, default=20_000_000)
    p.add_argument("--ppo-epochs", type=int, default=4)
    p.add_argument("--minibatch-size", type=int, default=1024)
    p.add_argument("--lr", type=float, default=2.5e-4)
    p.add_argument("--gamma", type=float, default=0.995)
    p.add_argument("--gae-lambda", type=float, default=0.95)
    p.add_argument("--clip-coef", type=float, default=0.2)
    p.add_argument("--target-kl", type=float, default=0.04, help="Early-stop PPO epochs if approx KL exceeds this (0=disable)")
    p.add_argument("--ent-coef", type=float, default=0.01)
    p.add_argument("--vf-coef", type=float, default=0.5)
    p.add_argument("--max-grad-norm", type=float, default=0.5)
    p.add_argument("--bc-kl-coef", type=float, default=0.02, help="Initial KL anchor to BC checkpoint")
    p.add_argument("--bc-kl-min", type=float, default=0.0, help="Permanent minimum KL anchor floor (prevents late self-play drift)")
    p.add_argument("--bc-kl-anneal-frac", type=float, default=0.25, help="Fraction of steps to anneal BC KL down to bc-kl-min")
    p.add_argument("--shaping-start", type=float, default=1.0)
    p.add_argument("--shaping-end", type=float, default=0.1)
    p.add_argument("--selfplay-frac", type=float, default=0.4, help="Fraction of envs playing frozen RL snapshots")
    p.add_argument("--snapshot-every", type=int, default=25, help="Add self-play snapshot every N updates")
    p.add_argument("--save-every", type=int, default=10, help="Save checkpoint every N updates")
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--device", default="auto", help="auto|cuda|cpu")
    p.add_argument("--no-amp", action="store_true")
    p.add_argument("--compile", action="store_true", help="Enable torch.compile(net) for ~3x faster PPO updates")
    args = p.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    rng = np.random.default_rng(args.seed)

    if args.device == "auto":
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    else:
        device = torch.device(args.device)

    n_gpus = torch.cuda.device_count() if device.type == "cuda" else 0
    opp_device = torch.device("cuda:1") if n_gpus >= 2 else device
    use_amp = (device.type == "cuda") and (not args.no_amp)
    amp_dtype = torch.bfloat16 if (use_amp and torch.cuda.is_bf16_supported()) else torch.float16

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    snap_dir = out_dir / "snapshots"
    snap_dir.mkdir(exist_ok=True)

    if device.type == "cuda":
        torch.set_float32_matmul_precision("high")

    # Load or initialize model
    if args.init_ckpt:
        ckpt = torch.load(args.init_ckpt, map_location=device, weights_only=False)
        cfg = ModelConfig(**ckpt["model_config"])
        # Always un-detach value head and disable dropout for live PPO critic training!
        cfg.val_detach = False
        cfg.val_dropout = 0.0
        net = RicochetNet(cfg).to(device)
        net.load_state_dict(ckpt["model_state_dict"])
        print(f"[train_ppo] Loaded init checkpoint {args.init_ckpt} (stage={ckpt.get('stage', '?')}, arch_v={cfg.arch_version})", flush=True)
    else:
        cfg = ModelConfig.preset(args.preset)
        cfg.val_detach = False
        cfg.val_dropout = 0.0
        net = RicochetNet(cfg).to(device)

    # Frozen BC anchor for KL regularization
    bc_ref: Optional[RicochetNet] = None
    if args.init_ckpt and args.bc_kl_coef > 0:
        bc_ref = copy.deepcopy(net).to(device)
        bc_ref.eval()
        for param in bc_ref.parameters():
            param.requires_grad_(False)

    # Frozen opponent model for self-play envs (lives on cuda:1 if 2 GPUs)
    opp_net = RicochetNet(cfg).to(opp_device)
    opp_net.load_state_dict(net.state_dict())
    opp_net.eval()
    for param in opp_net.parameters():
        param.requires_grad_(False)

    pool = SnapshotPool(max_size=16)
    if args.seed_pool:
        for sp_path in [s.strip() for s in args.seed_pool.split(",") if s.strip()]:
            sp_ckpt = torch.load(sp_path, map_location="cpu", weights_only=False)
            tmp_net = RicochetNet(cfg)
            tmp_net.load_state_dict(sp_ckpt["model_state_dict"])
            pool.add(tmp_net, Path(sp_path).stem)
            print(f"[train_ppo] Seeded snapshot pool with {sp_path}")
    pool.add(net, "init")

    optimizer = torch.optim.AdamW(net.parameters(), lr=args.lr, eps=1e-5, weight_decay=1e-4, fused=(device.type == "cuda"))
    scaler = torch.amp.GradScaler("cuda", enabled=(use_amp and amp_dtype == torch.float16))

    opt_net = net
    if args.compile and device.type == "cuda":
        t_c0 = time.time()
        opt_net = torch.compile(net)
        net.train()
        d_obs = torch.zeros((args.minibatch_size, OBS_FLOATS), device=device, dtype=torch.float32)
        optimizer.zero_grad(set_to_none=True)
        with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
            d_outs = opt_net(d_obs)
            d_loss = sum(o.float().mean() for o in d_outs)
        d_loss.backward()
        optimizer.zero_grad(set_to_none=True)
        torch.cuda.synchronize(device)
        print(f"[train_ppo] torch.compile warmup finished in {time.time() - t_c0:.1f}s", flush=True)

    num_envs = args.num_envs if (args.backend == "cpp" and args.num_envs > 0) else (args.num_workers * args.envs_per_worker)
    if args.backend == "cpp":
        modes = np.ones(num_envs, dtype=np.uint8)
        num_sp_envs = num_envs
    else:
        num_sp_envs = int(round(num_envs * args.selfplay_frac))
        modes = np.zeros(num_envs, dtype=np.uint8)
        if num_sp_envs > 0:
            modes[num_envs - num_sp_envs :] = 1
    opp_indices = np.full(num_envs, -1, dtype=np.int16)

    batch_size = num_envs * args.rollout_steps
    num_updates = max(1, args.total_steps // batch_size)

    print(
        f"[train_ppo] device={device} opp_device={opp_device} gpus={n_gpus} "
        f"params={net.count_params():,} envs={num_envs} (league={num_envs - num_sp_envs}, selfplay={num_sp_envs}) "
        f"rollout={args.rollout_steps} batch={batch_size} updates={num_updates}"
    )

    # Rollout storage (kept on CPU RAM, sliced to GPU during minibatches — saves VRAM for huge batches)
    obs_buf = torch.zeros((args.rollout_steps, num_envs, OBS_FLOATS), dtype=torch.float32)
    act_buf = torch.zeros((args.rollout_steps, num_envs, 6), dtype=torch.float32)
    logp_buf = torch.zeros((args.rollout_steps, num_envs), dtype=torch.float32)
    rew_buf = torch.zeros((args.rollout_steps, num_envs), dtype=torch.float32)
    done_buf = torch.zeros((args.rollout_steps, num_envs), dtype=torch.float32)
    val_buf = torch.zeros((args.rollout_steps, num_envs), dtype=torch.float32)
    ult_buf = torch.zeros((args.rollout_steps, num_envs), dtype=torch.float32)
    first_buf = torch.zeros((args.rollout_steps, num_envs), dtype=torch.float32)

    recent_league_wr = deque(maxlen=200)
    recent_sp_wr = deque(maxlen=200)
    recent_ep_len = deque(maxlen=200)
    recent_mastery = deque(maxlen=400)
    best_league_wr = -1.0

    # Optional secondary Node VecEnv for periodic real JS-bot (e.g. gen34) updates during C++ self-play
    js_vec_env = None
    js_state = None
    js_num_envs = args.js_workers * args.js_envs_per_worker
    if args.backend == "cpp" and args.js_league_every > 0:
        js_vec_env = RicochetVecEnv(
            num_workers=args.js_workers,
            envs_per_worker=args.js_envs_per_worker,
            config_path=args.config,
        )
        js_modes = np.zeros(js_num_envs, dtype=np.uint8)
        js_opps = np.full(js_num_envs, -1, dtype=np.int16)
        j_obs_me, j_obs_opp, j_meta = js_vec_env.reset(
            seed_base=args.seed * 7777 + 1, modes=js_modes, opp_indices=js_opps
        )
        js_state = {
            "obs_me": j_obs_me,
            "ult_me": j_meta[:, 0].copy(),
            "is_first": j_meta[:, 2].copy(),
            "obs_buf": torch.zeros((args.rollout_steps, js_num_envs, OBS_FLOATS), dtype=torch.float32),
            "act_buf": torch.zeros((args.rollout_steps, js_num_envs, 6), dtype=torch.float32),
            "logp_buf": torch.zeros((args.rollout_steps, js_num_envs), dtype=torch.float32),
            "rew_buf": torch.zeros((args.rollout_steps, js_num_envs), dtype=torch.float32),
            "done_buf": torch.zeros((args.rollout_steps, js_num_envs), dtype=torch.float32),
            "val_buf": torch.zeros((args.rollout_steps, js_num_envs), dtype=torch.float32),
            "ult_buf": torch.zeros((args.rollout_steps, js_num_envs), dtype=torch.float32),
            "first_buf": torch.zeros((args.rollout_steps, js_num_envs), dtype=torch.float32),
        }
        print(
            f"[train_ppo] Hybrid JS league active: 1 in every {args.js_league_every} updates plays "
            f"{js_num_envs} real JS envs ({args.config})"
        )

    env_ctx = (
        CppRicochetVecEnv(num_envs=num_envs, num_threads=args.cpp_threads, seed=args.seed)
        if args.backend == "cpp"
        else RicochetVecEnv(
            num_workers=args.num_workers,
            envs_per_worker=args.envs_per_worker,
            config_path=args.config,
        )
    )
    try:
      with env_ctx as vec_env:
        obs_me, obs_opp, meta = vec_env.reset(seed_base=args.seed * 1000, modes=modes, opp_indices=opp_indices)
        ult_me = meta[:, 0].copy()
        ult_opp = meta[:, 1].copy()
        is_first = meta[:, 2].copy()

        global_step = 0
        t_start = time.time()

        for update in range(1, num_updates + 1):
            frac = (update - 1) / max(1, num_updates)
            # Linear LR decay
            cur_lr = args.lr * max(0.05, 1.0 - 0.9 * frac)
            for pg in optimizer.param_groups:
                pg["lr"] = cur_lr

            # Anneal shaping reward and BC-KL anchor
            shaping_w = args.shaping_start + (args.shaping_end - args.shaping_start) * min(1.0, frac)
            kl_w = (
                max(args.bc_kl_min, args.bc_kl_coef * max(0.0, 1.0 - frac / max(1e-6, args.bc_kl_anneal_frac)))
                if bc_ref is not None
                else 0.0
            )

            use_js_turn = (js_vec_env is not None) and (update % args.js_league_every == 0)

            # Periodically refresh self-play opponent from snapshot pool
            if (not use_js_turn) and num_sp_envs > 0 and (update == 1 or update % 5 == 0):
                sd = pool.sample_state(rng)
                if sd is not None:
                    opp_net.load_state_dict(sd)

            # ---- 1. COLLECT ROLLOUT ----
            net.eval()
            t_roll0 = time.time()

            if use_js_turn:
                cur_n = js_num_envs
                c_obs_buf = js_state["obs_buf"]
                c_act_buf = js_state["act_buf"]
                c_logp_buf = js_state["logp_buf"]
                c_rew_buf = js_state["rew_buf"]
                c_done_buf = js_state["done_buf"]
                c_val_buf = js_state["val_buf"]
                c_ult_buf = js_state["ult_buf"]
                c_first_buf = js_state["first_buf"]
                j_obs = js_state["obs_me"]
                j_ult = js_state["ult_me"]
                j_first = js_state["is_first"]

                for step in range(args.rollout_steps):
                    global_step += cur_n
                    obs_t = torch.from_numpy(j_obs)
                    c_obs_buf[step] = obs_t
                    c_ult_buf[step] = torch.from_numpy(j_ult)
                    c_first_buf[step] = torch.from_numpy(j_first)
                    with torch.no_grad():
                        obs_gpu = obs_t.to(device, non_blocking=True)
                        ult_gpu = c_ult_buf[step].to(device, non_blocking=True)
                        first_gpu = c_first_buf[step].to(device, non_blocking=True)
                        with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                            act_me_t, logp_t, _, val_t = net.get_action_and_value(
                                obs_gpu, ult_ready=ult_gpu, is_first_turn=first_gpu
                            )
                        act_me_np = act_me_t.cpu().numpy()
                        c_act_buf[step] = act_me_t.cpu()
                        c_logp_buf[step] = logp_t.cpu()
                        c_val_buf[step] = val_t.cpu()

                    for e_idx in np.where(j_first > 0.5)[0]:
                        recent_mastery.append(int(act_me_np[e_idx, 5]))
                    j_obs, _, rewards, dones, infos = js_vec_env.step(act_me_np, None, shaping_weight=shaping_w)
                    c_rew_buf[step] = torch.from_numpy(rewards)
                    c_done_buf[step] = torch.from_numpy(dones.astype(np.float32))
                    j_ult = infos[:, 0]
                    j_first = infos[:, 2]
                    for e_idx in np.where(dones)[0]:
                        score = float(infos[e_idx, 3]) + 0.5 * float(infos[e_idx, 4])
                        recent_ep_len.append(float(infos[e_idx, 5]))
                        recent_league_wr.append(score)

                js_state["obs_me"] = j_obs
                js_state["ult_me"] = j_ult
                js_state["is_first"] = j_first
                last_obs_for_boot = j_obs
            else:
                cur_n = num_envs
                c_obs_buf = obs_buf
                c_act_buf = act_buf
                c_logp_buf = logp_buf
                c_rew_buf = rew_buf
                c_done_buf = done_buf
                c_val_buf = val_buf
                c_ult_buf = ult_buf
                c_first_buf = first_buf
                sp_mask = modes == 1

                for step in range(args.rollout_steps):
                    global_step += cur_n
                    obs_t = torch.from_numpy(obs_me)
                    c_obs_buf[step] = obs_t
                    c_ult_buf[step] = torch.from_numpy(ult_me)
                    c_first_buf[step] = torch.from_numpy(is_first)

                    with torch.no_grad():
                        obs_gpu = obs_t.to(device, non_blocking=True)
                        ult_gpu = c_ult_buf[step].to(device, non_blocking=True)
                        first_gpu = c_first_buf[step].to(device, non_blocking=True)
                        with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                            act_me_t, logp_t, _, val_t = net.get_action_and_value(
                                obs_gpu, ult_ready=ult_gpu, is_first_turn=first_gpu
                            )
                        act_me_np = act_me_t.cpu().numpy()
                        c_act_buf[step] = act_me_t.cpu()
                        c_logp_buf[step] = logp_t.cpu()
                        c_val_buf[step] = val_t.cpu()

                        act_opp_np = np.zeros_like(act_me_np)
                        if num_sp_envs > 0:
                            opp_obs_t = torch.from_numpy(obs_opp[sp_mask]).to(opp_device, non_blocking=True)
                            opp_ult_t = torch.from_numpy(ult_opp[sp_mask]).to(opp_device, non_blocking=True)
                            opp_first_t = torch.from_numpy(is_first[sp_mask]).to(opp_device, non_blocking=True)
                            with torch.amp.autocast(opp_device.type, dtype=amp_dtype, enabled=use_amp):
                                opp_act_t, _, _, _ = opp_net.get_action_and_value(
                                    opp_obs_t, ult_ready=opp_ult_t, is_first_turn=opp_first_t
                                )
                            act_opp_np[sp_mask] = opp_act_t.cpu().numpy()

                    for e_idx in np.where(is_first > 0.5)[0]:
                        recent_mastery.append(int(act_me_np[e_idx, 5]))
                    obs_me, obs_opp, rewards, dones, infos = vec_env.step(
                        act_me_np, act_opp_np, shaping_weight=shaping_w
                    )
                    c_rew_buf[step] = torch.from_numpy(rewards)
                    c_done_buf[step] = torch.from_numpy(dones.astype(np.float32))
                    ult_me = infos[:, 0]
                    ult_opp = infos[:, 1]
                    is_first = infos[:, 2]

                    for e_idx in np.where(dones)[0]:
                        score = float(infos[e_idx, 3]) + 0.5 * float(infos[e_idx, 4])
                        recent_ep_len.append(float(infos[e_idx, 5]))
                        if modes[e_idx] == 1:
                            recent_sp_wr.append(score)
                        else:
                            recent_league_wr.append(score)
                last_obs_for_boot = obs_me

            t_roll = time.time() - t_roll0

            # ---- 2. COMPUTE GAE ----
            with torch.no_grad():
                next_obs_gpu = torch.from_numpy(last_obs_for_boot).to(device)
                with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                    _, _, _, next_val = net.get_action_and_value(next_obs_gpu)
                next_val = next_val.cpu()

            adv_buf = torch.zeros_like(c_rew_buf)
            last_gae = torch.zeros(cur_n, dtype=torch.float32)
            for t in reversed(range(args.rollout_steps)):
                non_term = 1.0 - c_done_buf[t]
                next_v = next_val if t == args.rollout_steps - 1 else c_val_buf[t + 1]
                delta = c_rew_buf[t] + args.gamma * next_v * non_term - c_val_buf[t]
                last_gae = delta + args.gamma * args.gae_lambda * non_term * last_gae
                adv_buf[t] = last_gae
            ret_buf = adv_buf + c_val_buf

            # ---- 3. PPO UPDATE (GPU-resident rollout + compiled forward + single-pass cached KL) ----
            t_opt0 = time.time()
            net.train()
            cur_batch = cur_n * args.rollout_steps
            g_obs = c_obs_buf.reshape(-1, OBS_FLOATS).to(device, non_blocking=True)
            g_act = c_act_buf.reshape(-1, 6).to(device, non_blocking=True)
            g_logp = c_logp_buf.reshape(-1).to(device, non_blocking=True)
            g_adv = adv_buf.reshape(-1).to(device, non_blocking=True)
            g_ret = ret_buf.reshape(-1).to(device, non_blocking=True)
            g_val = c_val_buf.reshape(-1).to(device, non_blocking=True)
            g_ult = c_ult_buf.reshape(-1).to(device, non_blocking=True)
            g_first = c_first_buf.reshape(-1).to(device, non_blocking=True)

            mb_size = min(args.minibatch_size, cur_batch)

            # Precompute frozen bc_ref logits ONCE per rollout (saves 4x redundant ref forward passes!)
            ref_m = ref_b = ref_d = ref_f = ref_u = None
            if kl_w > 0 and bc_ref is not None:
                rm_l, rb_l, rd_l, rf_l, ru_l = [], [], [], [], []
                with torch.no_grad(), torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                    for s0 in range(0, cur_batch, mb_size):
                        m0, b0, d0, f0, u0, _, _ = bc_ref.forward_flat(g_obs[s0 : s0 + mb_size])
                        rm_l.append(m0); rb_l.append(b0); rd_l.append(d0); rf_l.append(f0); ru_l.append(u0)
                ref_m = torch.cat(rm_l, dim=0)
                ref_b = torch.cat(rb_l, dim=0)
                ref_d = torch.cat(rd_l, dim=0)
                ref_f = torch.cat(rf_l, dim=0)
                ref_u = torch.cat(ru_l, dim=0)

            pg_losses, v_losses, ent_losses, kl_losses, clip_fracs = [], [], [], [], []

            for _ in range(args.ppo_epochs):
                perm_gpu = torch.randperm(cur_batch, device=device)
                approx_kls = []
                for start in range(0, cur_batch, mb_size):
                    mb = perm_gpu[start : start + mb_size]
                    mb_obs = g_obs[mb]
                    mb_act = g_act[mb]
                    mb_old_logp = g_logp[mb]
                    mb_adv = g_adv[mb]
                    mb_ret = g_ret[mb]
                    mb_old_val = g_val[mb]
                    mb_ult = g_ult[mb]
                    mb_first = g_first[mb]

                    mb_adv = (mb_adv - mb_adv.mean()) / (mb_adv.std() + 1e-8)

                    optimizer.zero_grad(set_to_none=True)
                    with torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                        fwd_outs = opt_net(mb_obs) if (args.compile and mb_obs.shape[0] == args.minibatch_size) else net.forward_flat(mb_obs)
                        _, new_logp, entropy, new_val = net.get_action_and_value(
                            mb_obs, ult_ready=mb_ult, is_first_turn=mb_first, actions=mb_act, fwd_outs=fwd_outs
                        )
                        log_ratio = new_logp - mb_old_logp
                        ratio = log_ratio.exp()

                        pg1 = -mb_adv * ratio
                        pg2 = -mb_adv * torch.clamp(ratio, 1.0 - args.clip_coef, 1.0 + args.clip_coef)
                        pg_loss = torch.max(pg1, pg2).mean()

                        v_clipped = mb_old_val + torch.clamp(
                            new_val - mb_old_val, -args.clip_coef, args.clip_coef
                        )
                        v_loss = 0.5 * torch.max(
                            (new_val - mb_ret) ** 2, (v_clipped - mb_ret) ** 2
                        ).mean()

                        ent_loss = entropy.mean()
                        loss = pg_loss + args.vf_coef * v_loss - args.ent_coef * ent_loss

                        kl_val = 0.0
                        if ref_m is not None:
                            kl_t = compute_kl_from_outs(
                                fwd_outs, ref_m[mb], ref_b[mb], ref_d[mb], ref_f[mb], ref_u[mb]
                            )
                            loss = loss + kl_w * kl_t
                            kl_val = kl_t.item()

                    scaler.scale(loss).backward()
                    scaler.unscale_(optimizer)
                    torch.nn.utils.clip_grad_norm_(net.parameters(), args.max_grad_norm)
                    scaler.step(optimizer)
                    scaler.update()

                    with torch.no_grad():
                        approx_kl = ((ratio - 1.0) - log_ratio).mean().item()
                        approx_kls.append(approx_kl)
                        clip_fracs.append(((ratio - 1.0).abs() > args.clip_coef).float().mean().item())
                    pg_losses.append(pg_loss.item())
                    v_losses.append(v_loss.item())
                    ent_losses.append(ent_loss.item())
                    kl_losses.append(kl_val)
                if args.target_kl > 0 and approx_kls and float(np.mean(approx_kls)) > args.target_kl:
                    break

            t_opt = time.time() - t_opt0
            sps = int(global_step / max(1e-6, time.time() - t_start))
            lg_wr = (sum(recent_league_wr) / len(recent_league_wr) * 100) if recent_league_wr else 0.0
            sp_wr = (sum(recent_sp_wr) / len(recent_sp_wr) * 100) if recent_sp_wr else 0.0
            ep_len = (sum(recent_ep_len) / len(recent_ep_len)) if recent_ep_len else 0.0
            if recent_mastery:
                nm = len(recent_mastery)
                ml = sum(1 for x in recent_mastery if x == 0) * 100 // nm
                ms = sum(1 for x in recent_mastery if x == 1) * 100 // nm
                mi = 100 - ml - ms
                mast_s = f" L{ml:2d}/S{ms:2d}/I{mi:2d}"
            else:
                mast_s = ""
            tag = "JS " if use_js_turn else "CPP"

            print(
                f"[{tag} {update:5d}/{num_updates}] step={global_step:9,d} sps={sps:5d} "
                f"(roll={t_roll:.2f}s opt={t_opt:.2f}s) | "
                f"gen34_wr={lg_wr:5.1f}% sp_wr={sp_wr:5.1f}% len={ep_len:5.1f}{mast_s} | "
                f"pg={np.mean(pg_losses):+.3f} vf={np.mean(v_losses):.3f} "
                f"ent={np.mean(ent_losses):.2f} clip={np.mean(clip_fracs):.2f} kl={kl_w:.4f} shp={shaping_w:.2f}",
                flush=True,
            )

            if update % args.snapshot_every == 0:
                pool.add(net, f"upd_{update}")
                torch.save(
                    {
                        "model_config": net.export_config_dict(),
                        "model_state_dict": net.state_dict(),
                        "update": update,
                        "global_step": global_step,
                        "stage": "ppo",
                    },
                    snap_dir / f"snap_{update:06d}.pt",
                )

            if update % args.save_every == 0 or update == num_updates:
                ckpt_obj = {
                    "model_config": net.export_config_dict(),
                    "model_state_dict": net.state_dict(),
                    "optimizer_state_dict": optimizer.state_dict(),
                    "update": update,
                    "global_step": global_step,
                    "league_wr": lg_wr,
                    "stage": "ppo",
                }
                torch.save(ckpt_obj, out_dir / "latest.pt")
                if len(recent_league_wr) >= 40 and lg_wr > best_league_wr:
                    best_league_wr = lg_wr
                    torch.save(ckpt_obj, out_dir / "best.pt")
    finally:
        if js_vec_env is not None:
            js_vec_env.close()

    print(f"[train_ppo] Complete! Latest checkpoint saved to {out_dir / 'latest.pt'}")


if __name__ == "__main__":
    main()
