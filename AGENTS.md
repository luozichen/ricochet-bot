# AGENTS.md — Ricochet Arena Bot Development Guide

This repository develops, tests, and packages a standalone JavaScript AI bot for **Ricochet Arena — Terrain Edition** (`vendor/ricochet-arena`, commit `a4f544d`).

Current master: **`bots/gen23_no_center_camp.js`** (released as **`CHALLENGER-I`**; `94.2%` on `verify.js`, `91.3%` combined across 400 games vs Judy's 4 presets: `guardian 97%`, `phantom 93%`, `rush 91%`, `sniper 84%`).

---

## 1. Hard Constraints (Never Violate)

1. **Single standalone file**: `bot.js` (and any release) must be a single, dependency-free UTF-8 JS file defining a synchronous `function decide(s, m)` returning `{ dx, dy, angle, fire, mastery, ult }`.
2. **100% deterministic**: No `Math.random()`, no `Date.now()`, no `performance.now()` inside decision logic. Must pass `4/4` determinism in `tools/verify.js`.
3. **Size limit**: Strictly `< 128 KiB`. Heavy obfuscation (`tools/obfuscate.js`) roughly doubles size (~48 KiB raw → ~91 KiB obfuscated), so keep raw source `< 60 KiB`.
4. **Runtime budget**: Opponent's Web Worker harness enforces hard timeouts (`1,800 ms` Turn 1, `600 ms` subsequent turns; timeout = instant abort/loss). Target raw `< 2 ms` avg / `< 15 ms` max so heavy obfuscation stays `< 15 ms` avg / `< 120 ms` max.
5. **Never modify the engine**: `vendor/ricochet-arena` is read-only. Never alter game physics, rules, or harness files.
6. **Shared server etiquette**: Use `--workers 24` with `nice -n 10` to be polite on shared multi-core hosts.

---

## 2. Repository Map

| Path | Purpose |
|---|---|
| `bot.js` | Current master bot (identical to latest `bots/genXX_*.js`). |
| `bots/` | Full versioned history (`gen1` … `gen23_no_center_camp.js`). |
| `releases/` | Frozen releases: `CHALLENGER-I-RAW.js` (source) & `CHALLENGER-I.js` (heavy obfuscated, 0-diff verified). |
| `PROGRESS.md` | Generation-by-generation SPRT log and progression benchmarks. |
| `vendor/ricochet-arena/` | Pinned game engine (`a4f544d`, read-only). |
| `tools/verify.js` | Gatekeeper: size, syntax, `4/4` determinism, timing, and 120g benchmark vs presets. |
| `tools/sprt.js` | Official Stockfish Fishtest `LLR_logistic` pentanomial SPRT runner (multi-worker). |
| `tools/progression.js` | 600g progression suite vs Judy's 4 presets + older milestones. |
| `tools/find-losses.js` | Loss telemetry inspector (identifies how/why the bot loses specific seeds). |
| `tools/obfuscate.js` | Heavy anti-AI obfuscator (`terser --mangle-props` + `javascript-obfuscator` CFF/Base64/numbersToExpressions) with automatic 1,504-turn 0-diff verification. |
| `tools/record.js` / `tools/render-mp4.js` | Match recorder & headless-Chrome + ffmpeg MP4 video renderer. |

---

## 3. Current Architecture (`gen23` / `CHALLENGER-I`)

- **Mastery selection (Turn 1)**: Spawn-adaptive `lava` vs `storm` (`dStorm + 90 < dLava ? "storm" : "lava"`, never `ice` — round-robin showed `lava` 77.1% & `storm` 73.3% vastly outperform `ice` 47.5%).
- **Fast geometry & zone cache**: Precomputed wall segments + lazy 3-state 16px exact zone cell cache (`zDefIn` / `zMaybe` / `zTick`) giving ~1.0 ms/turn avg.
- **Movement (2-ply beam search)**:
  - Evaluates 16 directions + stay at ply-1, expands `Top-6` × `9` ply-2 directions.
  - Combines exact bullet/ricochet collision dodging, virtual lead-shot hazard (`vHaz`), Dijkstra wall-aware routing (`distBuf`, `foeDistBuf`, `meDistBuf`), 16-ray shortest-exit hostile zone escape gradient (`gen21`), anti-`ultFire` hard cover & deep kiting (`gen18`), Ball Lightning avoidance (`gen20`), Ice Shatter (`175px`) spacing, Cloak Backstab (`135px`), and item pickup/denial scoring.
- **Aiming & firing**:
  - Analytic direct + 1-bounce ricochet solver with target velocity lead, clean aim (artificial aim noise removed in `gen22`), Panic/Cloak fire gating, and Storm/Lava Ult activation logic.
- **4-player FFA compatibility**: Never assume `s.foes.length === 1` — `CHALLENGER-I` generalizes cleanly to 4-player FFA; preserve null-safety and multi-foe awareness.

---

## 4. Mandatory Development & Testing Workflow

### Step 1: Diagnose before coding
- Use `node tools/find-losses.js` or inspect replays before guessing ideas. Look for concrete failure modes (e.g., `gen21` came from finding 10/16 losses vs `sniper` were trapped in 0.1×-speed Ice).
- **Simplification patches are first-class**: Removing leftover Classic heuristics that hurt in Terrain Edition produced two major wins (`gen22_clean_aim` +21 Elo, `gen23_no_center_camp` +27 Elo).

### Step 2: Strict Fishtest SPRT (`tools/sprt.js`)
Every patch **must** pass official Stockfish Fishtest `LLR_logistic` pentanomial SPRT against the **explicit versioned baseline** (never pass `bot.js` on a remote server in case it's stale):

```bash
# On cpu-server (Node 22 at ~/.local/node-v22.14.0-linux-x64-glibc-217/bin/node):
nice -n 10 ~/.local/node-v22.14.0-linux-x64-glibc-217/bin/node tools/sprt.js \
  bots/candidate.js bots/gen23_no_center_camp.js \
  --workers 24 --elo0 0 --elo1 24.4 --min-pairs 80 --max-pairs 600
```

- **Bounds**: `H0 = 0 Elo (0.50)` vs `H1 = +24.4 Elo (0.535)`, `α = 0.05`, `β = 0.05`, `minPairs = 80` (160g), `maxPairs = 600` (1,200g).
- **No p-hacking / selective peeking**: Never extend a failing or borderline SPRT selectively. Accept **only** `H1 ACCEPTED` (or `H0` non-regression if explicitly testing a clean speedup/simplification).
- **Single-idea patches**: Test one clean hypothesis per SPRT so you know what actually gained Elo.

### Step 3: Gatekeeper & Promotion
Once a patch passes SPRT:
1. Run `node tools/verify.js bots/genXX_<name>.js` — confirm `< 128 KiB`, `4/4` determinism, fast timing, no crashes.
2. Copy to `bot.js` (`cp bots/genXX_<name>.js bot.js`).
3. Log exact SPRT pentanomial results (`WW/WD/WL+DD/LD/LL`, LLR, Elo, games) in `PROGRESS.md`.
4. Commit and push to GitHub.
5. For a public/match release, build both raw and heavy-obfuscated files:
   ```bash
   cp bot.js releases/CHALLENGER-II-RAW.js
   node tools/obfuscate.js releases/CHALLENGER-II-RAW.js releases/CHALLENGER-II.js --banner CHALLENGER-II
   ```

---

## 5. Already Tested & Rejected under Strict SPRT (Do Not Repeat)

Avoid re-testing these unless you have a fundamentally different mechanism:
- **Search width/depth**: Wider 2-ply beam (`Top-9×13`, `Top-12×17`), sorting `ply1List` by `scStraight`, 3-step `r3` escape lookahead.
- **Dodging tweaks**: Tighter soft dodge aura (`8.5/9.5px`), skipping `vHaz` when behind cover, removing `vHaz` half-lead (`-22 Elo`), removing `coverOnCdBonus`, `-450k` or `-35k` hard-avoid Ball Lightning weights, faster (`1.1s`) or slower (`4.5s`) strafe flip.
- **Aiming / firing**: 2-bounce reflection solver, `elemAccBoost` close-range shots, lower `elemAmmo` fire threshold (`115`), higher `wFull = 0.72`, `±0.042 rad` random aim mixup (removing it gained `+21 Elo`).
- **Mastery / Ult / Macro**: `ultFire` precharging, instant Storm Ult firing, Dijkstra Turn-1 mastery pick, `ultStorm` killMode push, `foe.ultReady` fear, `foe` CC punish, `dmgScale` escalation scaling, low-HP execute mode, item hazard penalty, 5s-cycle `stagingCenter` camping (removing it gained `+27 Elo`).

---

## 6. Promising Directions to Explore Next

1. **More Stockfish-style simplifications**: Audit remaining Classic-era terms in `gen23` (e.g., legacy item weights, stale-round logic, strafe/momentum interactions) and test removing or simplifying them via SPRT.
2. **Loss-driven tactical fixes**: Run `tools/find-losses.js` vs `sniper.js`, `rush.js`, and self-play to uncover concrete blind spots (e.g., how we still lose 16% to `sniper` and 9% to `rush`).
3. **Ult & elemental ammo synergy**: Smarter Storm/Lava Ult placement and timing (e.g., firing Ult when enemy is cornered or in narrow corridors, or conserving/spending elemental ammo around `iceArmorHp` / `shield`).
4. **Terrain-aware aiming & dodging**: Accounting for enemy speed changes in Lava/Ice/Storm zones when computing lead shots, or predicting enemy Ball Lightning / bounce trajectories more accurately.
5. **SPSA parameter tuning (`tools/tune.js`)**: Hold off while structural patches are still gaining `+20–30 Elo` each; once structural gains dry up, SPSA on the `/*PARAMS*/` block against frozen `genXX` anchor(s) can extract another layer of Elo.
