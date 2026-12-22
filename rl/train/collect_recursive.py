"""
Recursive Expert Iteration Collector (Gen 2 Data):
Plays a trained RL checkpoint (e.g. ppo_v2_large/best.pt) on GPU against gen34 + league
via RicochetVecEnv and writes WINNING trajectories (outcome == +1) in canonical RCBC v1 format.
"""

from __future__ import annotations

import argparse
import struct
import sys
import time
from pathlib import Path
from typing import List

import numpy as np
import torch

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.env.vec_env import OBS_FLOATS, RicochetVecEnv
from rl.models.net import ModelConfig, RicochetNet

FLOATS_PER_SAMPLE = OBS_FLOATS + 9


def main():
    p = argparse.ArgumentParser(description="Collect winning RL trajectories in RCBC v1 format")
    p.add_argument("--ckpt", required=True, help="RL checkpoint to collect from (e.g. rl/runs/ppo_v2_large/best.pt)")
    p.add_argument("--config", default=str(REPO_ROOT / "rl" / "configs" / "default.json"))
    p.add_argument("--out", required=True, help="Output .bin path")
    p.add_argument("--target-samples", type=int, default=650_000, help="Target winning frames to collect")
    p.add_argument("--num-workers", type=int, default=16)
    p.add_argument("--envs-per-worker", type=int, default=4)
    p.add_argument("--seed", type=int, default=777001)
    p.add_argument("--only-wins", action="store_true", default=True)
    p.add_argument("--keep-all", action="store_true", help="Record losses too (overrides --only-wins)")
    p.add_argument("--stochastic", action="store_true", help="Sample actions instead of deterministic argmax")
    args = p.parse_args()

    only_wins = not args.keep_all
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    use_amp = device.type == "cuda"
    amp_dtype = torch.bfloat16 if (use_amp and torch.cuda.is_bf16_supported()) else torch.float16

    ckpt = torch.load(args.ckpt, map_location="cpu", weights_only=False)
    cfg = ModelConfig(**ckpt["model_config"])
    net = RicochetNet(cfg).to(device).eval()
    net.load_state_dict(ckpt["model_state_dict"])
    print(f"[collect_recursive] Loaded {args.ckpt} ({net.count_params():,} params, arch_v={cfg.arch_version}) on {device}")

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    f = open(out_path, "wb")
    f.write(struct.pack("<4sIII", b"RCBC", 1, 0, FLOATS_PER_SAMPLE))

    num_envs = args.num_workers * args.envs_per_worker
    ep_bufs: List[List[np.ndarray]] = [[] for _ in range(num_envs)]

    total_games = 0
    total_wins = 0
    total_draws = 0
    total_samples = 0
    t0 = time.time()

    with RicochetVecEnv(
        num_workers=args.num_workers,
        envs_per_worker=args.envs_per_worker,
        config_path=args.config,
    ) as env:
        obs_me, _, meta = env.reset(seed_base=args.seed)
        ult_me = meta[:, 0].copy()
        is_first = meta[:, 2].copy()

        while total_samples < args.target_samples:
            with torch.no_grad(), torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                obs_t = torch.from_numpy(obs_me).to(device, non_blocking=True)
                ult_t = torch.from_numpy(ult_me).to(device, non_blocking=True)
                first_t = torch.from_numpy(is_first).to(device, non_blocking=True)
                act_t, _, _, _ = net.get_action_and_value(
                    obs_t,
                    ult_ready=ult_t,
                    is_first_turn=first_t,
                    deterministic=(not args.stochastic),
                )
            acts = act_t.float().cpu().numpy()  # [N, 6]

            # Record pre-step frames per env
            rows = np.empty((num_envs, FLOATS_PER_SAMPLE), dtype=np.float32)
            rows[:, :OBS_FLOATS] = obs_me
            rows[:, OBS_FLOATS : OBS_FLOATS + 6] = acts
            rows[:, OBS_FLOATS + 6] = ult_me
            rows[:, OBS_FLOATS + 7] = is_first
            rows[:, OBS_FLOATS + 8] = 0.0
            for i in range(num_envs):
                ep_bufs[i].append(rows[i])

            obs_me, _, _, dones, infos = env.step(acts, shaping_weight=0.0)
            ult_me = infos[:, 0].copy()
            is_first = infos[:, 2].copy()

            for i in np.where(dones)[0]:
                total_games += 1
                won = infos[i, 3] > 0.5
                draw = infos[i, 4] > 0.5
                if won:
                    total_wins += 1
                    outcome = 1.0
                elif draw:
                    total_draws += 1
                    outcome = 0.0
                else:
                    outcome = -1.0

                if (not only_wins) or won:
                    ep_arr = np.stack(ep_bufs[i], axis=0)
                    ep_arr[:, OBS_FLOATS + 8] = outcome
                    if total_samples + ep_arr.shape[0] > args.target_samples:
                        ep_arr = ep_arr[: args.target_samples - total_samples]
                    f.write(np.ascontiguousarray(ep_arr, dtype=np.float32).tobytes())
                    total_samples += ep_arr.shape[0]
                ep_bufs[i].clear()

                if total_games % 200 == 0 or total_samples >= args.target_samples:
                    dt = time.time() - t0
                    wr = (total_wins + 0.5 * total_draws) / max(1, total_games) * 100.0
                    fps = total_samples / max(1e-3, dt)
                    print(
                        f"[collect_recursive] games={total_games} wins={total_wins} ({wr:.1f}% WR) "
                        f"saved={total_samples:,}/{args.target_samples:,} ({fps:,.0f} win-frames/s, {dt:.0f}s)"
                    )

    # Patch exact sample count in header
    f.seek(0)
    f.write(struct.pack("<4sIII", b"RCBC", 1, total_samples, FLOATS_PER_SAMPLE))
    f.close()
    gb = out_path.stat().st_size / 1e9
    print(f"[collect_recursive] Done! Wrote {total_samples:,} winning samples ({gb:.2f} GB) to {out_path}")


if __name__ == "__main__":
    main()
