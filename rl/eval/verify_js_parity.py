"""
Verify exact numerical parity between PyTorch RicochetNet and exported standalone JS bot,
plus check determinism and single-turn CPU inference speed in Node.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import torch

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.env.vec_env import OBS_FLOATS, find_node_binary
from rl.models.net import ModelConfig, RicochetNet


def main():
    p = argparse.ArgumentParser(description="Verify PyTorch vs Standalone JS export parity")
    p.add_argument("--ckpt", required=True)
    p.add_argument("--js", required=True)
    p.add_argument("--tol", type=float, default=1e-4, help="Max allowed abs logit error")
    args = p.parse_args()

    ckpt = torch.load(args.ckpt, map_location="cpu", weights_only=False)
    cfg = ModelConfig(**ckpt["model_config"])
    net = RicochetNet(cfg)
    net.load_state_dict(ckpt["model_state_dict"])
    net.eval()

    node_bin = find_node_binary()
    js_path = str(Path(args.js).resolve())
    repo_str = str(REPO_ROOT)

    # Run 5 real turns from seed 12345 in Node, dump packed obs + JS logits + timing + determinism
    probe = f"""
    const fs = require("node:fs");
    const {{ arena, game, loadBot }} = require({json.dumps(repo_str + "/tools/engine-loader")});
    const {{ RL_SPEC, rlExtractObs }} = require({json.dumps(repo_str + "/rl/features/extract")});
    const code = fs.readFileSync({json.dumps(js_path)}, "utf8");
    const mod = Function('"use strict";\\n' + code + '\\n;return {{ decide, _rlForward, _RL_OBS_SCRATCH }};')();
    const opp = loadBot({json.dumps(repo_str + "/bot.js")});

    const g = game(arena(12345, [0, 1]));
    const m0 = {{}}, m1 = {{}}, fm = {{}};
    const samples = [];
    let detOk = true;
    let totalMs = 0, turns = 0;

    for (let step = 0; step < 15; step++) {{
      const s0 = g.view(0);
      const obs = new Float32Array(RL_SPEC.TOTAL_FLOATS);
      rlExtractObs(s0, fm, obs);
      const t0 = performance.now();
      const a0 = mod.decide(s0, m0);
      totalMs += performance.now() - t0;
      turns++;
      const a0Check = mod.decide(s0, {{}});
      if (a0.dx !== a0Check.dx || a0.dy !== a0Check.dy || a0.angle !== a0Check.angle || a0.fire !== a0Check.fire || a0.ult !== a0Check.ult) {{
        detOk = false;
      }}
      if (step % 3 === 0) {{
        const fw = mod._rlForward(obs);
        samples.push({{
          obs: Array.from(obs),
          move: Array.from(fw.moveLogits),
          bin: Array.from(fw.aimBinLogits),
          delta: Array.from(fw.aimDeltaRaw).map(Math.tanh),
          fire: Array.from(fw.fireLogits),
          ult: Array.from(fw.ultLogits),
          mastery: Array.from(fw.masteryLogits),
          value: fw.value,
        }});
      }}
      const a1 = opp.fn(g.view(1), m1);
      if (g.step([a0, a1])) break;
    }}
    process.stdout.write(JSON.stringify({{ detOk, turns, avgMs: totalMs / turns, samples }}));
    """

    res = subprocess.run([node_bin, "-e", probe], capture_output=True, text=True, check=True)
    data = json.loads(res.stdout)

    max_err = 0.0
    for s in data["samples"]:
        obs_t = torch.tensor(s["obs"], dtype=torch.float32).unsqueeze(0)
        with torch.no_grad():
            m, b, d, f, u, ma, v = net.forward_flat(obs_t)
        diffs = [
            float(np.max(np.abs(m[0].numpy() - np.array(s["move"])))),
            float(np.max(np.abs(b[0].numpy() - np.array(s["bin"])))),
            float(np.max(np.abs(d[0].numpy() - np.array(s["delta"])))),
            float(np.max(np.abs(f[0].numpy() - np.array(s["fire"])))),
            float(np.max(np.abs(u[0].numpy() - np.array(s["ult"])))),
            float(np.max(np.abs(ma[0].numpy() - np.array(s["mastery"])))),
            abs(float(v[0, 0].item()) - float(s["value"])),
        ]
        max_err = max(max_err, max(diffs))

    print(
        f"[verify_js_parity] js={Path(args.js).name} samples={len(data['samples'])} "
        f"det={data['detOk']} avg={data['avgMs']:.2f}ms/turn max_abs_err={max_err:.2e}"
    )
    assert data["detOk"], "Standalone JS bot failed determinism check!"
    assert max_err <= args.tol, f"Parity error {max_err:.2e} exceeded tol={args.tol:.2e}"
    print("[verify_js_parity] PASS!")


if __name__ == "__main__":
    main()
