"""
GPU-accelerated 100-game replay recorder for RicochetNet (v2 or v3).
Drives rl/eval/record_100_replays.js over binary stdio to record 50 paired seeds (100 games)
with exact action tapes for instant zero-CPU playback on any local machine!
"""

from __future__ import annotations

import argparse
import struct
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import torch

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.env.vec_env import OBS_FLOATS, find_node_binary
from rl.models.net import ModelConfig, RicochetNet


def read_exact(stream, n: int) -> bytes:
    buf = bytearray(n)
    mv = memoryview(buf)
    got = 0
    while got < n:
        chunk = stream.read(n - got)
        if not chunk:
            raise EOFError(f"Pipe closed ({got}/{n})")
        mv[got : got + len(chunk)] = chunk
        got += len(chunk)
    return bytes(buf)


def main():
    p = argparse.ArgumentParser(description="Record 100 paired games of NN vs JS bot")
    p.add_argument("--ckpt", required=True)
    p.add_argument("--opp", default="bot.js")
    p.add_argument("--pairs", type=int, default=50)
    p.add_argument("--seed", type=int, default=950000)
    p.add_argument("--out", default="replays/ppo_v3_vs_gen34_100g.json")
    p.add_argument("--nn-name", default="PPO-V3")
    p.add_argument("--opp-name", default="GEN34")
    args = p.parse_args()

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    use_amp = device.type == "cuda"
    amp_dtype = torch.bfloat16 if (use_amp and torch.cuda.is_bf16_supported()) else torch.float16

    ck = torch.load(args.ckpt, map_location="cpu", weights_only=False)
    net = RicochetNet(ModelConfig(**ck["model_config"])).to(device).eval()
    net.load_state_dict(ck["model_state_dict"])
    print(f"[record_100] Loaded {args.ckpt} (upd={ck.get('update', '?')}, step={ck.get('global_step', 0):,}) on {device}", flush=True)

    node_bin = find_node_binary()
    runner_js = Path(__file__).resolve().parent / "record_100_replays.js"
    cmd = [
        node_bin,
        str(runner_js),
        "--opp", args.opp,
        "--pairs", str(args.pairs),
        "--seed", str(args.seed),
        "--out", args.out,
        "--nn-name", args.nn_name,
        "--opp-name", args.opp_name,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0)
    obs_bytes = OBS_FLOATS * 4
    turns = 0
    t0 = time.time()

    try:
        while True:
            flag = read_exact(proc.stdout, 1)[0]
            if flag == 0:
                break
            meta_raw = read_exact(proc.stdout, 8)
            obs_raw = read_exact(proc.stdout, obs_bytes)
            ult_r, is_f = struct.unpack("<ff", meta_raw)
            obs_np = np.frombuffer(obs_raw, dtype=np.float32).reshape(1, OBS_FLOATS)
            with torch.no_grad(), torch.amp.autocast(device.type, dtype=amp_dtype, enabled=use_amp):
                act_t, _, _, _ = net.get_action_and_value(
                    torch.from_numpy(obs_np.copy()).to(device),
                    ult_ready=torch.tensor([ult_r], device=device),
                    is_first_turn=torch.tensor([is_f], device=device),
                    deterministic=True,
                )
            act_np = act_t[0].float().cpu().numpy().astype(np.float32)
            proc.stdin.write(act_np.tobytes())
            proc.stdin.flush()
            turns += 1
    finally:
        proc.wait()

    print(f"[record_100] Done! {turns:,} NN turns in {time.time() - t0:.1f}s -> {args.out}", flush=True)


if __name__ == "__main__":
    main()
