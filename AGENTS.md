# AGENTS.md — Ricochet Arena Bot Development Guide

This repository develops, tests, and packages a standalone JavaScript AI bot for **Ricochet Arena — Terrain Edition** (`vendor/ricochet-arena`, commit `a4f544d`).

Current master: **`bots/gen24_no_strafe_no_aura.js`** (CHALLENGER-II line; `94.2%` on `verify.js`, `93.0%` combined across 400 games vs Judy's 4 presets: `guardian 93%`, `phantom 98%`, `rush 91%`, `sniper 90%`; +34 Elo (z=4.85) over `gen23` on 1,800 fixed-budget games). Previous master `bots/gen23_no_center_camp.js` was released as **`CHALLENGER-I`**.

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
| `bots/` | `genNN_*.js` = promoted generations, one per patch that **passed** testing (`gen1` … `gen24_no_strafe_no_aura.js`). Everything else is a candidate/experiment (`t_*.js`, `t_c2_*.js`) and must never be named `genNN` — the name is the claim that it earned promotion. |
| `releases/` | Frozen releases: `CHALLENGER-I-RAW.js` (source) & `CHALLENGER-I.js` (heavy obfuscated, 0-diff verified). |
| `PROGRESS.md` | Generation-by-generation SPRT log and progression benchmarks. |
| `vendor/ricochet-arena/` | Pinned game engine (`a4f544d`, read-only). |
| `tools/verify.js` | Gatekeeper: size, syntax, `4/4` determinism, timing, and 120g benchmark vs presets. |
| `tools/sprt.js` | Official Stockfish Fishtest `LLR_logistic` pentanomial SPRT runner (multi-worker). |
| `tools/progression.js` | 600g progression suite vs Judy's 4 presets + older milestones. |
| `tools/find-losses.js` | Loss telemetry inspector (identifies how/why the bot loses specific seeds). |
| `tools/autopsy.js` | Loss autopsy: attributes every HP loss to a cause (straight/bank/firebomb/chain/ball-lightning zap/ice shatter/zone DoT/lingering DoT) via the engine `record` hook, plus a 0.5s time series per game. Diagnostic only. |
| `tools/multiblock.js` | Fixed-budget multi-block paired comparison: N disjoint blocks of maps, per-block scores + pooled CI/z, **no early stopping**. The acceptance test for anything you intend to believe. |
| `tools/deaths.js` | Death-context autopsy: wall distance and wall count at the death position, ice/pool occupancy, wall pinning (commanded vs actual movement over the last second), last damage elements, foe buffs at our death. |
| `tools/ffa.js` | 4-seat FFA harness: seat rotation (our bot in each spawn slot), map-paired statistics, and a fixed 25% null. |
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

### Step 2c: FFA (4-seat) acceptance

The arena seats 2-4 tanks and the format is knowable on the first frame (`s.foes.length >= 2`).
FFA work is measured with `tools/ffa.js`, which plays each map 4 times with our bot walking
through every spawn slot and the opponents permuted, then reports the raw win rate *and* a
map-paired z (under the null "candidate == opponents" the per-map win fraction is 0.25, so the
paired test cancels map-to-map variance).

- Calibration command (must give 25.0% and z ~ 0): `node tools/ffa.js bot.js --opps bot.js,bot.js,bot.js --seeds 250 --workers 16`
- Acceptance: paired z >= 2.5 against 3 copies of the current master, **and** no 1v1 regression
  (`tools/multiblock.js`). A mastery change that helps FFA can cost 90+ Elo in 1v1, so both
  formats are gated on every candidate.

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

### Step 2b: Acceptance standard (added 2026-12-16, after the measurement audit)

- **Seeds are maps, and map-to-map variance is the same order as the effects.** Always quote
  the seed range. A pre-registered comparison must be confirmed on a **second, disjoint**
  range before it is believed.
- **`sprt.js` early stopping can flip a sign.** The documented `gen22 → gen23` promotion reads
  +19 Elo (z=3.55) on seeds `700000+` but negative on seeds `1000+`. When a patch is
  pre-registered for promotion, run `sprt.js` with `--min-pairs 600 --max-pairs 600` (fixed
  budget, no early stop) and additionally replicate with
  `tools/multiblock.js <cand> <base> --pairs 900 --blocks 3 --start <fresh> --workers 16`,
  requiring the sign to hold in every block.
- Effects in this repo are ≈+10-25 Elo, so 1,200-2,400 games is the working sample size;
  verdicts on 160-300 games are screening results only, never promotions.
- **The preset benchmark is a hard gate, not a curiosity.** A four-component bundle measured
  +20 Elo head-to-head against the master while dropping the 400-game preset benchmark from
  93.0% to 90.8%: a self-play gain that does not generalise. If `tools/progression.js` drops,
  reject the patch regardless of the head-to-head number.

## 5. Already Tested & Rejected under Strict SPRT (Do Not Repeat)

Avoid re-testing these unless you have a fundamentally different mechanism:
- **Search width/depth**: Wider 2-ply beam (`Top-9×13`, `Top-12×17`), sorting `ply1List` by `scStraight`, 3-step `r3` escape lookahead.
- **Dodging tweaks**: Tighter soft dodge aura (`8.5/9.5px`), skipping `vHaz` when behind cover, removing `vHaz` half-lead (`-22 Elo`), removing `coverOnCdBonus`, `-450k` or `-35k` hard-avoid Ball Lightning weights, faster (`1.1s`) or slower (`4.5s`) strafe flip.
- **Aiming / firing**: 2-bounce reflection solver, `elemAccBoost` close-range shots, lower `elemAmmo` fire threshold (`115`), higher `wFull = 0.72`, `±0.042 rad` random aim mixup (removing it gained `+21 Elo`).
- **Mastery / Ult / Macro**: `ultFire` precharging, instant Storm Ult firing, Dijkstra Turn-1 mastery pick, `ultStorm` killMode push, `foe.ultReady` fear, `foe` CC punish, `dmgScale` escalation scaling, low-HP execute mode, item hazard penalty, 5s-cycle `stagingCenter` camping (removing it gained `+27 Elo`).

---

- **Terrain-Edition movement policy (all ≤0 within noise, 2026-12-16 gen24 sprint)**: own-terrain
  "shelter" bonus for fighting from your own element (`-59 Elo`), stalemate close-in to 120px
  (`-12`), pressing when ahead on HP race (`-13`), breaking off when behind (`-17`), HP-race
  override of the buff-count retreat (`-20`), LOS press to 130px (`-26`), close-quarter distance
  params 128/86/185 (`-17`), ball-lightning target discrimination (`-22`), hostile-zone cost
  scaled by carried debuff stacks (`-20`), wall-margin penalty removal (`-53`), close-range
  penalty removal (`-17`), Classic cover bonuses removal (`+1`), anti-stuck penalty removal
  (`+6`), Classic power+prism kill mode removal (`-16`), cornered-target aim bonus (`-2`),
  removal of the stale-tick fire relaxation (`-4`), stale term in the strafe flip (`+3`).
- **Do not "engage more" by shrinking the preferred distance.** Measured hit rate is 50-64%
  under 100px but only 6% at 300px, yet every attempt to force close range lost Elo: the
  long-range standoff is an equilibrium in which both sides miss, and the game is decided by
  territory DoT and ult economy instead.

- **Mastery in 1v1 (2026-12-16)**: forced `storm` −92 Elo and forced `ice` −114 Elo against lava
  (1800 games each). Lava's burn stacking and its 4x-rate fire ult dominate. Storm looks strong
  against the preset trio only because the trio's own storm preset then cannot touch us — in a
  head-to-head FFA against 3x the master it is a wash (25.6%).
- **Fire-ult timing**: holding the ult for a closer/better cast cost 16 Elo — uptime beats
  quality. Conversely the ult is up in ~55% of our deaths, i.e. the opponent out-ulted us.
- **FFA behaviour**: survival-first, opportunist, crossfire-avoidance and format-adaptive mastery
  were all neutral against 3x the master. The preset trio is too weak an FFA yardstick; use
  3x the master with the 25% null.
- **Self-play can be gamed**: a four-component stack measured +20 Elo head-to-head and *regressed*
  on the preset benchmark (93.0% → 90.8%). Always run `tools/progression.js`; a preset drop
  rejects the patch regardless of the head-to-head number.
- **Stuck/corner and terrain-trap hypotheses**: anti-pinning (a ply-1 "your commanded move did
  not move you" penalty), storm-lock escape urgency and larger storm penalties were all neutral.
  Only the zone-growth band paid (see the sprint table).

## 6. Promising Directions to Explore Next

1. **More Stockfish-style simplifications**: Audit remaining Classic-era terms in `gen23` (e.g., legacy item weights, stale-round logic, strafe/momentum interactions) and test removing or simplifying them via SPRT.
2. **Loss-driven tactical fixes**: Run `tools/find-losses.js` vs `sniper.js`, `rush.js`, and self-play to uncover concrete blind spots (e.g., how we still lose 16% to `sniper` and 9% to `rush`).
3. **Ult & elemental ammo synergy**: Smarter Storm/Lava Ult placement and timing (e.g., firing Ult when enemy is cornered or in narrow corridors, or conserving/spending elemental ammo around `iceArmorHp` / `shield`).
4. **Terrain-aware aiming & dodging**: Accounting for enemy speed changes in Lava/Ice/Storm zones when computing lead shots, or predicting enemy Ball Lightning / bounce trajectories more accurately.
5. **SPSA parameter tuning (`tools/tune.js`)**: Hold off while structural patches are still gaining `+20–30 Elo` each; once structural gains dry up, SPSA on the `/*PARAMS*/` block against frozen `genXX` anchor(s) can extract another layer of Elo.
