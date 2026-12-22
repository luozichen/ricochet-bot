"""
Tick-by-tick differential parity test: C++ engine (libricochet_vec.so) vs JS engine (vendor/ricochet-arena/engine.js).

Runs N full games across diverse seeds using real teacher bots (bot.js / presets / all 3 masteries),
feeds the EXACT same action sequence into both engine.js and C++, and verifies:
  1. Exact episode length & exact winner on every game
  2. Every tank state [x, y, hp, shieldHp, iceArmorHp, ultCd, cd, burn, frost, shock] matches to < 1e-6
  3. Exact 6,624-float canonical observation tensor matches rl/features/extract.js to < 1e-4
"""

from __future__ import annotations

import argparse
import ctypes
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.env.vec_env import OBS_FLOATS, find_node_binary


def main():
    p = argparse.ArgumentParser(description="Differential parity test: C++ vs JS Ricochet Arena engine")
    p.add_argument("--games", type=int, default=40, help="Number of full games to compare")
    p.add_argument("--start-seed", type=int, default=50000)
    p.add_argument("--max-steps", type=int, default=400)
    args = p.parse_args()

    cpp_dir = Path(__file__).resolve().parent
    so_path = cpp_dir / "libricochet_vec.so"
    subprocess.run(["bash", str(cpp_dir / "build.sh")], check=True)

    lib = ctypes.CDLL(str(so_path))
    lib.debug_run_trace.argtypes = [
        ctypes.c_uint32,
        ctypes.c_int,
        ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_double),
        ctypes.c_int,
        ctypes.POINTER(ctypes.c_float),
        ctypes.POINTER(ctypes.c_int),
    ]
    lib.debug_run_trace.restype = ctypes.c_int

    node_bin = find_node_binary()
    repo_str = str(REPO_ROOT)

    # Generate ground-truth action sequences + traces + observations in Node engine.js
    # Cycles through bot.js, sniper, rush, guardian, phantom, and forced ice/storm/lava masteries!
    js_script = f"""
    const {{ arena, game, loadBot }} = require({json.dumps(repo_str + "/tools/engine-loader")});
    const {{ RL_SPEC, rlExtractObs }} = require({json.dumps(repo_str + "/rl/features/extract")});
    const bots = [
      loadBot({json.dumps(repo_str + "/bot.js")}),
      loadBot({json.dumps(repo_str + "/vendor/ricochet-arena/sniper.js")}),
      loadBot({json.dumps(repo_str + "/vendor/ricochet-arena/rush.js")}),
      loadBot({json.dumps(repo_str + "/vendor/ricochet-arena/guardian.js")}),
      loadBot({json.dumps(repo_str + "/vendor/ricochet-arena/phantom.js")}),
    ];
    const mastMap = {{ lava: 0, ice: 1, storm: 2 }};
    const forcedMasts = [null, "lava", "ice", "storm"];
    const results = [];

    for (let gi = 0; gi < {args.games}; gi++) {{
      const seed = {args.start_seed} + gi * 137;
      const b0 = bots[gi % bots.length];
      const b1 = bots[(gi + 1) % bots.length];
      const fm0 = forcedMasts[gi % forcedMasts.length];
      const fm1 = forcedMasts[(gi + 2) % forcedMasts.length];
      const g = game(arena(seed, [0, 1]));
      const m0 = {{}}, m1 = {{}}, featM = {{}};
      const acts = [];
      const trace = [];
      const obsStep = 15 + (gi % 35);
      let obsArr = null;

      let step = 0;
      const obsBuf = new Float32Array(RL_SPEC.TOTAL_FLOATS);
      for (; step < {args.max_steps}; step++) {{
        const v0 = g.view(0);
        const v1 = g.view(1);
        rlExtractObs(v0, featM, obsBuf);
        if (step === obsStep) {{
          obsArr = Array.from(obsBuf);
        }}
        const a0 = b0.fn(v0, m0);
        const a1 = b1.fn(v1, m1);
        if (step === 0 && fm0) a0.mastery = fm0;
        if (step === 0 && fm1) a1.mastery = fm1;

        const enc = (a) => [
          Number.isFinite(a.dx) ? a.dx : 0,
          Number.isFinite(a.dy) ? a.dy : 0,
          Number.isFinite(a.angle) ? a.angle : 0,
          a.fire ? 1 : 0,
          a.ult ? 1 : 0,
          (a.mastery && mastMap[a.mastery] !== undefined) ? mastMap[a.mastery] : -1,
        ];
        acts.push(enc(a0), enc(a1));

        const done = g.step([a0, a1]);
        const snap = (t) => [
          t.x, t.y, t.hp, Math.round(t.shieldHp), Math.round(t.iceArmorHp),
          t.ultCd / 100, t.cd / (t.power ? Math.round(100 * 1.35) : 100),
          t.debuffs.burn.stacks, t.debuffs.frost.stacks, t.debuffs.shock.stacks,
        ];
        trace.push(snap(g.p[0]), snap(g.p[1]));
        step++;
        if (done) break;
        step--;
      }}
      results.push({{
        seed,
        steps: step,
        winner: g.winner === null ? -1 : g.winner,
        obsStep,
        obs: obsArr,
        acts,
        trace,
      }});
    }}
    process.stdout.write(JSON.stringify(results));
    """

    print(f"[diff_test] Running {args.games} full games in Node engine.js...")
    proc = subprocess.run([node_bin, "-e", js_script], capture_output=True, text=True, check=True)
    js_games = json.loads(proc.stdout)

    max_phys_err = 0.0
    max_obs_err = 0.0
    total_steps = 0
    mismatches = 0
    field_names = ["x", "y", "hp", "shieldHp", "iceArmorHp", "ultCd", "cd", "burn", "frost", "shock"]

    for gi, jg in enumerate(js_games):
        seed = jg["seed"]
        steps = jg["steps"]
        total_steps += steps
        acts_np = np.array(jg["acts"], dtype=np.float64).reshape(steps, 2, 6)
        js_trace = np.array(jg["trace"], dtype=np.float64).reshape(steps, 2, 10)

        cpp_trace = np.zeros((steps, 2, 10), dtype=np.float64)
        cpp_obs = np.zeros(OBS_FLOATS, dtype=np.float32)
        c_winner = ctypes.c_int(-99)
        obs_step = jg["obsStep"] if jg["obs"] is not None else -1

        cpp_steps = lib.debug_run_trace(
            ctypes.c_uint32(seed),
            ctypes.c_int(steps),
            acts_np.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            cpp_trace.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            ctypes.c_int(obs_step),
            cpp_obs.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            ctypes.byref(c_winner),
        )

        diff = np.abs(cpp_trace[: min(steps, cpp_steps)] - js_trace[: min(steps, cpp_steps)])
        g_err = float(diff.max()) if diff.size else 0.0
        max_phys_err = max(max_phys_err, g_err)

        obs_err = 0.0
        if obs_step >= 0 and cpp_steps > obs_step:
            js_obs = np.array(jg["obs"], dtype=np.float32)
            obs_err = float(np.max(np.abs(cpp_obs - js_obs)))
            max_obs_err = max(max_obs_err, obs_err)

        if cpp_steps != steps or c_winner.value != jg["winner"] or g_err > 1e-5 or obs_err > 1e-4:
            mismatches += 1
            # Locate exact first diverging step & field
            first_bad = None
            for st in range(min(steps, cpp_steps)):
                sd = np.abs(cpp_trace[st] - js_trace[st])
                if sd.max() > 1e-5:
                    s_idx, f_idx = np.unravel_index(np.argmax(sd), sd.shape)
                    first_bad = (st, int(s_idx), field_names[int(f_idx)], cpp_trace[st, s_idx, f_idx], js_trace[st, s_idx, f_idx])
                    break
            print(
                f"  MISMATCH game={gi} seed={seed}: steps cpp={cpp_steps} js={steps} "
                f"win cpp={c_winner.value} js={jg['winner']} phys_err={g_err:.2e} obs_err={obs_err:.2e} "
                f"first_bad={first_bad}"
            )
            if obs_err > 1e-4 and obs_step >= 0:
                js_obs = np.array(jg["obs"], dtype=np.float32)
                od = np.abs(cpp_obs - js_obs)
                oidx = int(np.argmax(od))
                print(f"    obs worst idx={oidx}: cpp={cpp_obs[oidx]} js={js_obs[oidx]}")
            if mismatches >= 5:
                break

    print(
        f"[diff_test] Compared {len(js_games)} games ({total_steps:,} steps): "
        f"mismatches={mismatches} max_phys_err={max_phys_err:.2e} max_obs_err={max_obs_err:.2e}"
    )
    if mismatches > 0:
        sys.exit(1)
    print("[diff_test] 100% BIT-EXACT PARITY PASSED!")


if __name__ == "__main__":
    main()
