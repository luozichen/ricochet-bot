# Ricochet Bot — Progression & SPRT Ledger

---

## Terrain Edition (`vendor/ricochet-arena`, commit `a4f544d`)
Major engine overhaul by Judy: Elemental Mastery (`lava`/`ice`/`storm`), Elemental Ammo (3 stacks), Elemental Ults (5 stacks), dynamic expanding polygon zones, 200 HP, 65 HP Shield buffer, Ball Lightnings, Backstab (`1.95×` within `135px`), 4 new items (`medkit`/`haste`/`ricochet`/`vamp`), and 4 new official presets (`rush`, `sniper`, `phantom`, `guardian`).

### Current Master (`bot.js` — `gen31_nnue4_dual`)
- **Size**: `74.8 KiB` / `128 KiB` limit (`14.63 KiB` Base64 `Int8` dual-head weights)
- **Upgrade over `gen30_ember_mech`**: **NNUE-4.0 Dual-Head `ReLU²`** (`54 → 128 → 32 → [win_logit, 3s ΔeffHP]`, `1400·win + 800·tanh(dHp3s)`) trained directly on `146,469` pure Lava-Ult-Chaining rows (`50% gen30 vs EMBER-II`, `40% gen30 vs gen30`, `10% gen30 vs EMBER`; `va_bce = 0.6021`, `va_acc = 66.34%`).
- **Fixed-budget `multiblock.js` (`300 pairs = 600g`, seeds `12100000..12100299`)**:
  - **vs `gen30_ember_mech`**: **`321W-277L-2D`** (`53.67%`, **`+26 Elo`**, `z=1.91`, `p=0.056`, **3/3 blocks positive**: `+3, +26, +47`)
  - **vs `judy/EMBER-II.js`**: **`303W-293L-4D`** (`50.83%`, **`+6 Elo`** — new all-time high vs `EMBER-II`, up `+183 Elo` from `CHALLENGER-I`'s `-177 Elo`!)

### Previous Master (`bots/gen30_ember_mech.js`)
- **Size**: `52.62 KiB` / `128 KiB` limit (pure classical base — **no NNUE attached yet!**)
- **Speed**: `2.09 ms` avg / `34.72 ms` max (limit `600 ms`)
- **Upgrade over `gen25`/`gen29`**: Ported all 5 exact Terrain Edition meta mechanics discovered from `judy/EMBER-II.js`:
  1. Pure `lava` mastery always in 1v1
  2. Nearest safe walkable Lava edge cell via Dijkstra (`m.meDistBuf`) instead of zone center
  3. Opening fast-Ult rush (`t < 4.85s`, dipping into closer Storm/Ice edge + Storm 3rd-stack Lightning combo) + continuous `prep` Ult chaining (`ultFire < 2.45s`)
  4. Range-gated Lava Ult (`D < 438` LOS / `265` behind wall, or expiring stacks) + hold-fire discipline while charging or holding Ult-ready
  5. Exact `vamp` (`1.15×` bullet speed) + `ricochet` (`660px` reach) physics
- **Massive `+150+ Elo` Turnaround vs `judy/EMBER-II.js` (600g, seeds `11100000..11100299`)**:
  - `CHALLENGER-I` (`gen23`) vs `EMBER-II`: `159-441-0` (`26.5%`, **`-177 Elo`**)
  - `CHALLENGER-II` (`gen27`) vs `EMBER-II`: `179-418-3` (`30.1%`, **`-147 Elo`**)
  - `gen29_nnue3_i2_p1p2` vs `EMBER-II`: `386-804-10` (`32.6%`, **`-126 Elo`**, 1,200g)
  - **`gen30_ember_mech` vs `EMBER-II`**: **`301W-296L-3D` (`50.42%`, `+3 Elo` — already ahead of `EMBER-II` with ZERO NNUE yet!)**
  - **`gen30_ember_mech` vs `gen29_nnue3_i2_p1p2`**: **`314W-278L-8D` (`53.00%`, `+21 Elo`, 3/3 blocks positive!)**

### Previous Master (`bots/gen29_nnue3_i2_p1p2.js`)
- **Size**: `72.80 KiB` / `128 KiB` limit (`14.63 KiB` Base64 `Int8` dual-head weights)
- **Speed**: `4.09 ms` avg / `73.91 ms` max (limit `600 ms`)
- **Upgrade over `gen28_nnue3_dual`**: **NNUE-3.0 Iteration 2 (`413,479` high-level rows, `va_bce 0.6123 → 0.6089`, `va_hp 0.1968 → 0.1785`)** + **dual-head evaluation on BOTH `p1` (`0.35×`) and `p2` (`1.0×`)** so `Top-6` beam-search pruning uses the neural evaluator!
- **Fixed-budget `multiblock.js` vs `gen28_nnue3_dual` (`900 pairs = 1,800g`, seeds `9900000..9900899`)**:
  - **`846W-772L-182D`** (`52.06%` pair score, **`+14 Elo`**, `95% CI +1..+28 Elo`, **`161 WW` vs `131 LL`**, **`z=2.05`, `p=0.0402`**; blocks `-4, +21, +26`)
  - All 3 Iter-2 candidates beat `gen28`: `i2_a1400_b800 (+7)`, `i2_a1600_b1000 (+11)`, **`i2_p1p2 (+14)`**
  - Cumulative climb above `CHALLENGER-I` (`gen23`): **`~+132 Elo`!**

### Previous Master (`bots/gen28_nnue3_dual.js`)
- **Size**: `72.72 KiB` / `128 KiB` limit (includes `14.63 KiB` Base64 `Int8` dual-head weights)
- **Speed**: `2.80 ms` avg / `30.37 ms` max (limit `600 ms`) via Stockfish-style precomputed 38-feature turn-context accumulator
- **Upgrade over `gen27_nnue_v3_big` (`CHALLENGER-II`)**: **NNUE-3.0 Dual-Head `ReLU²`** (`54 → 128 → 32 → [win_logit, 3s ΔeffHP]`, Parameter-Golf `ReLU²` + `EMA` trained on `199,894` pure high-level `gen27/26/25` rows):
  - **54 symmetric zero-leak features**: adds individual buff timers (`shield/power/prism/haste/cloak/ricochet/vamp`), Panic/Slow/Burn debuffs, elemental ammo, own-zone distance, item-race advantage, and enemy `inOwn`/`openEx` corner-pin symmetry.
  - **Dual-head scoring**: `1400 * win_logit + 800 * tanh(dHp3s)` combines long-term win probability with immediate 3-second HP-trade prediction.
- **Fixed-budget `multiblock.js` vs `gen27_nnue_v3_big` (`900 pairs = 1,800g`, seeds `9700000..9700899`, 3/3 blocks positive)**:
  - **`886W-795L-119D`** (`52.53%` pair score, **`+18 Elo`**, `95% CI +3..+32 Elo`, **`179 WW` vs `145 LL`**, **`z=2.45`, `p=0.0144`**; blocks `+30, +13, +9`)
  - Also confirmed `nnue3_dual_a1800_b0`: `+15 Elo` (`882-806-112`, `z=2.09`, `p=0.0368`, 3/3 blocks positive)
  - Cumulative climb above `CHALLENGER-I` (`gen23`): **`~+118 Elo`!**

### Previous Master (`bots/gen27_nnue_v3_big.js` / **`CHALLENGER-II`**)
- **Releases**:
  - `releases/CHALLENGER-II-RAW.js` (`61.62 KiB / 128 KiB`, `4/4` determinism, `1.41–1.91 ms` avg / `21.2 ms` max)
  - `releases/CHALLENGER-II.js` (**heavy anti-AI obfuscated**, `117.23 KiB / 128 KiB`, **`1,907 turns, 0 diffs`** bit-identical, `13.51 ms` avg / `100.15 ms` max)
- **Upgrade over `gen26_nnue_v2`**: Scaled NNUE brain from `32 → 48 → 24 → 1` (`2,785` params) to **`32 → 64 → 32 → 1` (`4,225` params, `5.50 KiB` Base64 Int8)** trained on **`343,605` positions** (Iterations 1–3).
- **Fixed-budget `multiblock.js` vs `gen26_nnue_v2` (`900 pairs = 1,800g`, seeds `7800000..7800899`, 3/3 blocks positive)**:
  - **`909W-809L-82D`** (`52.78%` pair score, **`+19 Elo`**, `95% CI +6..+33 Elo`, **`174 WW` vs `134 LL`**, **`z=2.78`, `p=0.0055`**; blocks `+15, +16, +27`)
- **Official Head-to-Head Coronation vs `CHALLENGER-I` (`gen23_no_center_camp`, `600 pairs = 1,200g`, seeds `9000000..9000599`, 4/4 blocks `+90..+105 Elo`)**:
  - **`762W-425L-13D`** (**`64.04%`**, **`+100 Elo`**, `95% CI +81..+120 Elo`, **`233 WW` vs `64 LL`**, **`z=10.61`, `p < 10^-25`**!)
- **Progression Benchmark (100 games/opponent, 24 workers)**:
  - **All 4 Judy presets combined (400g)**: **`376.0 / 400 = 94.0%` all-time record** (`phantom 98.0%`, `rush 95.0%`, `guardian 94.5%`, `sniper 88.5%`)
  - **`gen15_beam2_nav08`**: **`98.0%`** (+174.9 HP diff) | **`gen16_lava`**: **`78.0%`** (+88.4 HP diff)
  - **`verify.js` (120g, single-thread)**: **`116W-4L-0D` (`96.7%` all-time record!)** (`rush 30-0`, `phantom 30-0`, `sniper 28-2`, `guardian 28-2`)

### Previous Master (`bots/gen26_nnue_v2.js`)
- **Size**: `59.75 KiB` / `128 KiB` limit (includes `3.63 KiB` Base64 `Int8` neural weights)
- **Determinism**: `4/4` bit-identical replays PASSED
- **Speed**: `1.31–1.55 ms` avg single-threaded (`max 40.7 ms` / `600 ms` limit) via Stockfish-style precomputed turn-context accumulator (`16` constant context features + `16` incremental positional features)
- **Upgrade over `gen25_tactical_stack`**: Embedded **`32 → 48 → 24 → 1` NNUE value net** (`2,785` params, `Int8` quantized, trained on `195,682` self-play/mixed positions across Iterations 1–2) added as a positional residual (`α = 1000`) inside `evalPly2`.
- **Fixed-budget `multiblock.js` vs `gen25_tactical_stack` (`900 pairs = 1,800g`, seeds `7700000..7700899`, 3/3 blocks positive)**:
  - **`995W-780L-25D`** (`55.97%` pair score, **`+42 Elo`**, `95% CI +27..+57 Elo`, **`238 WW` vs `136 LL`**, **`z=5.61`, `p < 10^-7`**; blocks `+64, +19, +42`)
  - Scale progression vs `gen25`: `α=35 (+0)` → `α=150 (+9..+13)` → `α=280 (+17)` → `α=450 (+27..+32)` → `α=700 (+40)` → **`α=1000 (+42)`**
  - Combined vs `CHALLENGER-I` (`gen23`): `gen25` beat `gen23` by **`+56 Elo` (`1,389-1,007-4`, `z=8.65`, 2,400g)** → `gen26_nnue_v2` is ~**`+98 Elo`** above `CHALLENGER-I`!
- **Progression Gatekeeper (`nnue_v1_a450`, 600g, 24 workers)**:
  - **All 4 Judy presets combined**: **`93.6%` all-time record** (`rush 95.0%`, `guardian 95.5%`, `phantom 94.0%`, `sniper 90.0%`)
  - **`gen16_lava`**: **`80.0%` (+99.9 HP diff)** — all-time record!

### Previous Master (`bots/gen25_tactical_stack.js`)
- **Size**: `50.67 KiB` / `128 KiB` limit
- **Determinism**: `4/4` bit-identical replays PASSED
- **Speed**: `0.90–1.25 ms` avg single-threaded (`max 21.7 ms` / `600 ms` limit)
- **Upgrade over `gen24_no_strafe_no_aura`**: Clean 4-way orthogonal tactical stack on top of mode-structured `gen24_modes`:
  1. `28px` expanding-zone growth band (`zMaybe & ~zDefIn` boundary penalty)
  2. Behind-cover **1-bounce ricochet bank-shot lookahead** (`hasBankShot` in `ply1`/`ply2`) + reload-window direct-LOS peek (`foe.cd > 0.22`)
  3. **Ult-stack banking**: hold low-prob long shots (`dFoe > 280`) at `3–4` Ult stacks when `ultCd <= 0.6`
  4. **Fire Ult window burst**: instant Lava Ult cast + `fireThresh 25` + stronger LOS press during `ultFire > 0.25`
- **Two disjoint fixed-budget `multiblock.js` replications (3,600 games total, 6/6 blocks positive, no early stopping)**:
  - Run 1 (`900 pairs = 1,800g`, seeds `6000000..6000899`): **`943W-853L-4D`** (`52.50%`, **`+17 Elo`**, `z=2.62`, `p=0.0089`, blocks `+14, +23, +14`)
  - Run 2 (`900 pairs = 1,800g`, seeds `6100000..6100899`): **`935W-857L-8D`** (`52.17%`, **`+15 Elo`**, `z=2.33`, `p=0.0200`, blocks `+2, +21, +23`)
  - **Pooled (`1,800 pairs = 3,600g`)**: **`1,878W-1,710L-12D` (`52.33%`, `+16 Elo`, `330 WW` vs `248 LL`, `z=3.50`, `p=0.00046`, 99.95% conf!)**
- **Progression Benchmark (100 games/opponent, 24 workers)**:

| Opponent | W-L-D | Score | Avg HP Diff | Avg Time | Bot ms (max) |
|---|---|---|---|---|---|
| `rush` (Judy preset) | 90W-10L-0D | **90.0%** | +153.3 | 13.1s | 5.21ms (129.7ms) |
| `sniper` (Judy #1 preset) | 89W-11L-0D | **89.0%** | +144.3 | 22.4s | 5.00ms (136.0ms) |
| `phantom` (Judy preset) | 94W-6L-0D | **94.0%** | +164.3 | 12.4s | 4.77ms (99.3ms) |
| `guardian` (Judy preset) | 98W-2L-0D | **98.0%** | +173.6 | 13.3s | 5.91ms (190.0ms) |
| `gen15_beam2_nav08` (pre-migration) | 97W-3L-0D | **97.0%** | +174.1 | 12.3s | 4.34ms (118.5ms) |
| `gen16_lava` (Terrain v1) | 75W-25L-0D | **75.0%** | +83.4 | 16.6s | 3.76ms (117.3ms) |
| **All 4 Judy presets combined (400g)** | **371W-29L-0D** | **92.8%** | — | — | — |
| **`verify.js` (120g, single-thread)** | **110W-10L-0D** | **91.7%** | — | — | **0.90–1.25ms (21.7ms)** |

### Previous Master (`bots/gen24_no_strafe_no_aura.js`)
- **Size**: `47.44 KiB` / `128 KiB` limit
- **Determinism**: `4/4` bit-identical replays PASSED
- **Speed**: `1.36 ms` avg turn under 16-worker load (`max 104.3 ms` / `600 ms` limit); `0.87–1.07 ms` avg single-threaded in `verify.js`
- **Upgrade over `gen23_no_center_camp`**: **3rd + 4th Stockfish-style Simplification Gains** — two Classic-era movement heuristics that no longer fit Terrain Edition were deleted: the perpendicular **strafe** term (`strafeWeight 2.9 → 0`, in the LOS *and* disengage branches) and the soft **bullet threat aura** (`dodgeSoft` repulsion around incoming bullets, which made the bot shy away from shots that miss anyway).
- **Fixed-budget paired comparison vs `gen23` (pre-registered, 600 pairs = 1,200 games, seeds `1600000+`, no early stopping)**: **ACCEPTED — `687W-510L-3D` (57.4%, +52 Elo, `LLR +12.547` far past ±2.94, `p<0.0001`)**.
- **Multi-block replication (900 pairs = 1,800 games, seeds `1500000+`, 3 disjoint map blocks)**: `987W-810L-3D` = **54.92% pair score, +34 Elo (95% CI +20..+48, z=4.85)** — all three blocks positive.
- **Component attribution**: soft-aura removal alone **+22 Elo (95% CI +9..+36, z=3.27, p=0.0011)** over 1,800 games (seeds `1200000+`); strafe removal alone **+5..+16 Elo across four seed ranges** (pooled ≈ +8, sub-bar alone); the two together measure higher than either alone.
- **Progression Benchmark (100 games/opponent, 16 workers)**:

| Opponent | W-L-D | Score | Avg HP Diff | Avg Time | Bot ms (max) |
|---|---|---|---|---|---|
| `rush` (Judy preset) | 91W-9L-0D | **91.0%** | +155.4 | 13.1s | 3.24ms (131.2ms) |
| `sniper` (Judy #1 preset) | 90W-10L-0D | **90.0%** | +145.5 | 21.6s | 2.70ms (142.2ms) |
| `phantom` (Judy preset) | 98W-2L-0D | **98.0%** | +172.0 | 12.8s | 2.94ms (107.6ms) |
| `guardian` (Judy preset) | 93W-7L-0D | **93.0%** | +162.6 | 14.2s | 3.13ms (174.8ms) |
| `gen15_beam2_nav08` (pre-migration) | 97W-3L-0D | **97.0%** | +170.1 | 12.3s | 2.84ms (92.9ms) |
| `gen16_lava` (Terrain v1) | 71W-29L-0D | **71.0%** | +72.6 | 17.9s | 2.28ms (112.3ms) |
| **All 4 Judy presets combined (400g)** | **372W-28L-0D** | **93.0%** | — | — | — |
| **`verify.js` (120g, single-thread)** | **113W-7L-0D** | **94.2%** | — | — | **0.87–1.07ms (8.5ms)** |

**Measurement note (added with `gen24`)**: `sprt.js` stops at the first LLR crossing, so a verdict at these effect sizes can be decided by one block of maps — the documented `gen22 → gen23` promotion measures **+19 Elo on seeds `700000+` (z=3.55)** but *negative* on seeds `1000+`. Use `tools/multiblock.js` (fixed budget, disjoint map blocks, CI, no early stopping) for anything you intend to believe, and always quote the seed range.

### Previous Master (`bots/gen23_no_center_camp.js`)
- **Size**: `47.5 KiB` / `128 KiB` limit
- **Determinism**: `4/4` bit-identical replays PASSED
- **Speed**: `~0.81–1.19 ms` avg turn single-threaded (`max 6.9 ms` / `600 ms` limit; `~2.52 ms` under 24-core load)
- **Upgrade over `gen22_clean_aim`**: **2nd Stockfish-style Simplification Gain** — removed Classic `controller`'s 5s-cycle `stagingCenter` camping (in Terrain Edition, center is often hostile expanding zones; direct combat/farming beats center camping!).
- **Official Fishtest `LLR_logistic` `[0, +24.4 Elo]` SPRT vs `gen22_clean_aim`**: **ACCEPTED over 550 games (275 pairs) — `296W-254L-0D` (53.8%, +27 Elo, `48 WW` vs `27 LL`, `LLR +2.959`, `p=0.0071`, 99.3% conf!)**.
- **Pre-migration baseline (`gen15_beam2_nav08` on `a4f544d`)**: `22.9%` vs official presets (`rush` 5-25, `sniper` 9-21, `phantom` 6-24, `guardian` 7-22-1).
- **Progression Benchmark (`gen23_no_center_camp`, 100 games/opponent, 24 workers)**:

| Opponent | W-L-D | Score | Avg HP Diff | Avg Time | Bot ms (max) |
|---|---|---|---|---|---|
| `rush` (Judy preset) | 91W-9L-0D | **91.0%** | +153.9 | 11.8s | 4.03ms (86.8ms) |
| `sniper` (Judy #1 preset) | 84W-16L-0D | **84.0%** | +127.6 | 22.3s | 3.82ms (164.0ms) |
| `phantom` (Judy preset) | 93W-7L-0D | **93.0%** | +161.2 | 14.5s | 3.87ms (178.7ms) |
| `guardian` (Judy preset) | 97W-3L-0D | **97.0%** | +173.3 | 14.5s | 3.67ms (173.1ms) |
| `gen15_beam2_nav08` (pre-migration) | 95W-5L-0D | **95.0%** | +170.9 | 13.0s | 3.37ms (108.8ms) |
| `gen16_lava` (Terrain v1) | 62W-38L-0D | **62.0%** | +31.8 | 21.1s | 3.08ms (126.6ms) |
| **All 4 Judy Presets Combined (400g)** | **365W-35L-0D** | **91.3%** | — | — | — |
| **`verify.js` (120g, single-thread)** | **113W-7L-0D** | **94.2%** | — | — | **1.00ms (6.9ms)** |

### Mastery Meta Round-Robin (1,680 games, 30 pairs = 60g/matchup, seeds 8000–8029)

| Rank | Bot | Overall Score (420g) | Record | vs `gen16_lava` | vs Presets (240g) |
|---|---|---|---|---|---|
| **#1** | **`gen16_lava`** | **77.1%** | **324W-96L-0D** | — | **87.1%** (209W-31L) |
| #2 | `gen16_storm` | 73.3% | 308W-112L-0D | 25W-35L (41.7%) | 84.6% (203W-37L) |
| #3 | `gen16_adaptive` | 63.9% | 268W-151L-1D | 25W-35L (41.7%) | 75.2% (180W-59L-1D) |
| #4 | `sniper` (Judy preset) | 50.0% | 210W-210L-0D | 13W-47L (21.7%) | — |
| #5 | `gen16_ice` | 47.5% | 199W-220L-1D | 15W-45L (25.0%) | 61.5% (147W-92L-1D) |
| #6 | `rush` (Judy preset) | 37.9% | 158W-260L-2D | 7W-53L (11.7%) | — |
| #7 | `phantom` (Judy preset) | 28.6% | 120W-300L-0D | 6W-54L (10.0%) | — |
| #8 | `guardian` (Judy preset) | 21.7% | 91W-329L-0D | 5W-55L (8.3%) | — |

### Terrain Edition SPRT Patch History (Strict 95% Fishtest: `α=0.05, β=0.05`, `minPairs=40`)

| Date | Patch | Base | Games | W-L-D | Score | Ptnml `[LL,LD,DD/WL,WD,WW]` | LLR | Verdict | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-16 | `gen16_lava` | `gen15` | 1680 RR | 324-96-0 | **77.1%** | — | — | **PROMOTED** | First Terrain Edition master; #1 in 8-bot round-robin (`87.1%` vs Judy's 4 presets) |
| 2026-12-16 | `t0_exact_zonegrid` | `gen16` | 1004 turns | 0 diffs | NFC | — | — | **PROMOTED** | Lazy 3-state 16px exact zone cache: `2.59×` speedup (`3.17ms → 1.22ms`), 100% bit-identical |
| 2026-12-16 | `t1_save_stacks` | `gen16` | 248 | 123-125-0 | 49.6% | `[21,0,83,0,20]` | -3.01 | **REJECTED** | Holding fire at 2–4 stacks gave up free damage |
| 2026-12-16 | `t1_ultfire_aggro` | `gen16` | 144 | 68-76-0 | 47.2% | `[13,0,50,0,9]` | -3.15 | **REJECTED** | Dropping `fireThresh` to 45/55 during `ultFire` spammed low-prob shots |
| 2026-12-16 | `t1_adaptive_lava_storm` | `gen16` | 480 | 252-228-0 | 52.5% | `[41,0,146,0,53]` | -0.74 | Positive (+17 Elo, 89.3%) | Spawn-adaptive `lava` vs `storm` (never `ice`); saved for re-test on `gen17` |
| 2026-12-16 | `t1_status_and_buffs` | `gen16` | 472 (2 runs) | **265-206-1** | **56.3%** | `[24,0,158,1,53]` | **+3.14/+2.96** | **ACCEPTED (99.9%+)** | Full Terrain Edition buff weights + Panic execution + Ice Shatter spacing + Cloak Backstab |
| 2026-12-16 | **`t1_combo_status_rush`** | `gen16` | 108 (fresh) | **70-38-0** | **64.8%** | **`[7,0,24,0,23]`** | **+2.99** | **PROMOTED (`gen17`)** | `status_and_buffs` + `lava_ult_rush` synergy (`p=0.0006` vs `gen16`, `251-229` vs `status_and_buffs` alone) |
| 2026-12-16 | `t2_lava_duel_home` | `gen17` | 80 | 35-45-0 | 43.8% | `[8,0,29,0,3]` | -3.00 | **REJECTED** | Edge-blending Lava farm + always-on home bonus hurt combat positioning |
| 2026-12-16 | `t2_medkit_and_vamp_iq` | `gen17` | 110 | 52-58-0 | 47.3% | `[8,0,42,0,5]` | -3.01 | **REJECTED** | Chasing medkits at full HP to deny injured foe cost tempo |
| 2026-12-16 | `t2_firebomb_exact_only` | `gen17` | 480 | 250-230-0 | 52.1% | `[26,0,178,0,36]` | -2.03 | Positive (+14 Elo, 89.9%) | Exact Fire Bomb radius/dodge slightly positive alone, but regressed when combined with `ultfire_kite` (`46-56`) |
| 2026-12-16 | `t2_adaptive_ls_v2` | `gen17` | 480 | 249-231-0 | 51.9% | `[42,0,147,0,51]` | -1.67 | Positive (+13 Elo, 82.6%) | Consistent small gain across `gen16` & `gen17` (`501-459` combined 960g, +15 Elo) |
| 2026-12-16 | **`t2_enemy_ultfire_kite`** | `gen17` | 504 (2 runs) | **280-224-0** | **55.6%** | **`[18,0,188,0,46]`** | **+2.96/+3.02** | **PROMOTED (`gen18`)** | Hard wall cover (`+165`) & deeper kite (`450px`, `0.75×`) vs enemy `ultFire` (99.97% conf!) |
| 2026-12-16 | `t3_ultfire_kite_stronger` | `gen18` | 258 | 132-125-1 | 51.4% | `[9,0,107,1,12]` | -2.97 | **REJECTED** | Stronger cover (`+250`) + skipping items during `foeUltDanger` was +9 Elo, below bar |
| 2026-12-16 | `t4_ultfire_cover_always` | `gen18` | 112 | 53-58-1 | 47.8% | `[7,1,43,0,5]` | -3.01 | **REJECTED** | Adding cover while chasing items hurt item tempo |
| 2026-12-16 | `t4_vhaz_vs_ultfire` | `gen18` | 120 | 58-62-0 | 48.3% | `[7,0,48,0,5]` | -3.14 | **REJECTED** | 1.85× `vHaz` weight vs `ultFire` over-dodged phantom rays |
| 2026-12-16 | `t5_safe_inlet_farm` | `gen18` | 268 | 131-136-1 | 49.1% | `[29,1,77,0,27]` | -2.98 | **REJECTED** | Polygon inlet sampling was neutral/slightly negative vs center nav |
| 2026-12-16 | `t5_firebomb_aim_pure` | `gen18` | 480 | 250-229-1 | 52.2% | `[27,0,175,1,37]` | -1.74 | Positive (+15 Elo, 90.6%) | Pure offensive Fire Bomb `7.02px`/2×/no-mixup; saved for `gen19` re-test |
| 2026-12-16 | **`t5_adaptive_ls_refill`** | `gen18` | 256 (2 runs) | **150-105-1** | **58.8%** | **`[8,1,88,0,31]`** | **+3.03/+2.99** | **PROMOTED (`gen19`)** | Spawn-adaptive `lava`/`storm` mastery + Storm elemental ammo refill (+62 Elo, 99.98% conf!) |
| 2026-12-16 | `t6_adaptive_thresh_30` | `gen19` | 80 | 38-42-0 | 47.5% | `[2,0,38,0,0]` | -6.53 | **REJECTED** | Picking Storm too eagerly (`+30`) lost to `+90` Lava preference |
| 2026-12-16 | `t6_adaptive_thresh_0` | `gen19` | 80 | 37-43-0 | 46.3% | `[3,0,37,0,0]` | -6.07 | **REJECTED** | Pure closest (`+0`) picked Storm too often |
| 2026-12-16 | `t6_firebomb_aim_pure` | `gen19` | 164 | 80-84-0 | 48.8% | `[12,0,60,0,10]` | -2.99 | **REJECTED** | Neutral/negative on `gen19` |
| 2026-12-16 | `t6_storm_ult_timing` | `gen19` | 84 | 38-46-0 | 45.2% | `[7,0,32,0,3]` | -3.03 | **REJECTED** | Holding Storm Ult past 460px delayed pressure |
| 2026-12-16 | **`t6_ultstorm_kite_bl`** | `gen19` | 686 (2 runs) | **371-315-0** | **54.1%** | **`[31,0,253,0,59]`** | **+3.13** | **PROMOTED (`gen20`)** | Enemy `ultStorm` kite + velocity-predicted Ball Lightning avoidance (`59 WW` vs `31 LL`, `p=0.0016`, 99.84% conf!) |
| 2026-12-16 | *Fishtest Upgrade* | — | — | — | — | — | — | **INFRA** | Ported official `fishtest/LLRcalc.py` `LLR_logistic` (constrained multinomial MLE) + tightened bounds to `[0, +24.4 Elo]`, `minPairs=80`, `maxPairs=600` |
| 2026-12-16 | `t8_exact_physics_fixes` | `gen20` | 616 | 308-307-1 | 50.1% | `[37,0,233,1,37]` | -2.96 | **REJECTED** | Exact Fishtest caught earlier 43-pair false positive cleanly |
| 2026-12-16 | `t11_true_bl_velocity` | `gen20` | 1194 | 608-584-2 | 51.0% | `[53,0,479,0,65]` | -3.07 | **REJECTED** | Small +7 Elo, below +24.4 Elo bar |
| 2026-12-16 | `t12_beam_sort_scStraight` | `gen20` | 1152 | 579-573-0 | 50.3% | `[110,0,353,0,113]` | -3.09 | **REJECTED** | Exact Fishtest caught 40-pair 65% spike cleanly |
| 2026-12-16 | `t13_bl_hard_avoid` | `gen20` | 282 | 138-144-0 | 48.9% | `[14,0,116,0,11]` | -2.96 | **REJECTED** | `-450k` BL penalty over-panicked into bullets/walls |
| 2026-12-16 | **`t13_zone_escape_gradient`** | `gen20` | 508 | **273-235-0** | **53.7%** | **`[19,0,197,0,38]`** | **+3.21** | **PROMOTED (`gen21`)** | 16-ray shortest-exit hostile zone escape gradient (fixes 0-gradient Ice trap! `38 WW` vs `19 LL`, `p=0.0054`, 99.5% conf!) |
| 2026-12-16 | **`t16_no_aim_mixup`** | `gen21` | 1142 | **606-536-0** | **53.1%** | **`[83,0,370,0,118]`** | **+3.00** | **PROMOTED (`gen22`)** | Simplification gain: removing Classic `±0.042` aim mixup recovers `+21 Elo` direct hits at `600–870 px/s` speeds (`118 WW` vs `83 LL`, `p=0.0065`) |
| 2026-12-16 | **`t17_no_staging_center`** | `gen22` | 550 | **296-254-0** | **53.8%** | **`[27,0,200,0,48]`** | **+2.96** | **PROMOTED (`gen23`)** | 2nd simplification gain: removing Classic 5s-cycle center camping (+27 Elo, `48 WW` vs `27 LL`, `p=0.0071`) |
| 2026-12-16 | **`gen24_no_strafe_no_aura`** (built as `t_c2_strafe_off_all` + aura removal) | `gen23` | 1200 (fixed 600 pairs) | **687-510-3** | **57.4%** | **`[71,0,368,3,158]`** | **+12.55** | **PROMOTED (`gen24`)** | 3rd+4th simplification gains: Classic perpendicular strafe + soft bullet threat aura removed (`p<0.0001`, seeds `1600000+`; replicated at **+34 Elo**, z=4.85, seeds `1500000+`) |
| 2026-12-16 | `t_c2_no_dodge_soft` | `gen23` | 1800 | 956-841-3 | 53.19% | `[128,0,585,3,184]` | — | Component (positive) | Soft bullet aura removal alone: **+22 Elo (95% CI +9..+36, z=3.27)**, seeds `1200000+` |
| 2026-12-16 | `t_c2_strafe_off` / `t_c2_strafe_off_all` | `gen23` | 2400-3600 | — | +7..+16 Elo | — | — | Component (positive, sub-bar alone) | Classic perpendicular strafe removal: four independent seed ranges, pooled ≈ **+8 Elo** |
| 2026-12-16 | 22 further sprint candidates (`bots/t_c2_*.js`) | `gen23` | 160-1200 each | — | 41.6-52.3% | — | — | **REJECTED / INCONCLUSIVE** | Movement-policy nudges (close-in, own-terrain shelter, HP-race press, disengage-when-behind, LOS press, close-quarter distances, BL target discrimination, zone-cost scaling, wall-margin removal, close-range removal, cover bonuses, kill mode, corner shot) — all ≤0 within noise. Full list in `AGENTS.md` §5. |
| 2026-12-16 | *Measurement audit* | — | — | — | — | — | — | **INFRA** | Added `tools/autopsy.js` (HP-loss attribution + time series) and `tools/multiblock.js` (fixed-budget multi-block paired test). `sprt.js` early stopping shown to flip the sign of the `gen22 → gen23` promotion across seed ranges. |

---

### CHALLENGER-II sprint on the `gen24` base (2026-12-16)

Tools added: `tools/autopsy.js` (HP-loss attribution by cause + 0.5s time series), `tools/multiblock.js` (fixed-budget, disjoint map blocks, paired, **no early stopping**), `tools/deaths.js` (death context: walls, ice/pools, wall pinning, last damage), `tools/ffa.js` + `tools/ffa_deaths.js` (4-seat FFA with seat rotation, map-paired stats and a fixed 25% null).

**Measurement audit — the most important result of the sprint.** `sprt.js` stops at the first LLR crossing, so at these effect sizes one block of maps can decide a verdict: the documented `gen22 → gen23` promotion measures **+19 Elo (`z=3.55`, 1200 pairs, seeds `700000+`)** but *negative* on seeds `1000+`, and `t_c2_strafe_off` read +55 Elo on seeds 1000–1122 (early stop) against +8 over 1200 games on seeds `400000+`. Every number below is fixed-budget with its seed range quoted; a candidate is believed only when a second disjoint range agrees (AGENTS.md §4 Step 2b).

| Patch | Base | Games (seed ranges) | Result | Verdict | Notes |
|---|---|---|---|---|---|
| `gen24_no_strafe_no_aura` | `gen23` | 1200 fixed (1.6M) + 1800 (1.5M) | 57.4%, +52 Elo, LLR +12.547 | **PROMOTED** | Strict SPRT ACCEPTED; replicated +34 Elo, z=4.85 |
| `t_c2_growth_band` (score the 28px zone-expansion band) | `gen24` | 1800 × 4 ranges (2.7M/2.8M/2.9M/3.2M) | **+14/+17/+6/+8 Elo**, pooled ≈ +11, z≈3.9 | **HELD (sub-bar)** | Best-evidenced candidate of the sprint; pre-registered fixed SPRT (600 pairs, 3.1M) **INCONCLUSIVE, +16 Elo, LLR +1.511, p=0.018**; gatekeeper PASS; presets 93.0% → **93.5%**; FFA 26.8% (z=1.65) |
| `t_c2_band_bank` (band + bank the ult charge) | `gen24` | 1800 × 4 ranges (3.4M/3.5M/3.7M/3.8M) | +25/+23/+9/+20, pooled ≈ +19 | HELD (sub-bar) | strict SPRT (3.7M) INCONCLUSIVE, +9 |
| `t_c2_band_ult` (band + ult uptime + always-fire in the window) | `gen24` | 1800 × 2 (3.4M/3.5M) + 1200 SPRT (3.9M) | +8/+15/+12 | HELD (sub-bar) | strict SPRT INCONCLUSIVE |
| `t_c2_stack` (band + bank_ult + momentum removal + lead fix) | `gen24` | 1800 × 2 (4.1M/4.2M) + 1200 SPRT (4.3M) | +12/+20/+11 | **REJECTED** | **the self-play gain did not generalise**: the 400-game preset benchmark fell 93.0% → **90.8%** (`phantom` 98 → 86). The gatekeeper caught what the head-to-head test rewarded |
| `t_c2_ice` / `t_c2_storm` (forced mastery) | `gen24` | 1800 each (2.0M) | 34.1% / 37.1% (**−114 / −92 Elo**) | REJECTED | Lava mastery is worth ~+100 Elo in 1v1: burn stacking plus the 4×-rate fire ult dominate |
| `t_c2_ult_combo` / `t_c2_ult_uptime` / `t_c2_bank_ult` | `gen24` | 1800 each (2.5M/2.5M/2.8M/2.9M) | +11 / +9 / +6 / +7 | HELD (sub-bar) | Ult **uptime** beats ult quality (holding it for a closer cast = −16 Elo); the fire window is only used for 41–54% of the shots the engine allows in it |
| `t_c2_ultfire_cover`, `t_c2_no_pin`, `t_c2_lock_escape`, `t_c2_storm_pen`, `t_c2_strafe_dynamic`, `t_c2_no_stale_spray`, `t_c2_backstab`, `t_c2_ammo_hold`, `t_c2_ult_items`, `t_c2_killmode_off`, `t_c2_corner_shot`, `t_c2_no_stuck`, `t_c2_no_cover_bonus`, `t_c2_ffa_survive`, `t_c2_ffa_opportunist`, `t_c2_ffa_crossfire`, `t_c2_mastery_by_format` | `gen23`/`gen24` | 1200–1800 each | −16 … +6 | REJECTED / no effect | Full list with numbers in AGENTS.md §5 |

**FFA (4-player) findings.** `tools/ffa.js` calibration is exact: a mirror (`gen24` vs 3×`gen24`) returns **25.0% / paired z ≈ 0 / mean placement 2.500**, so the paired test is usable as an acceptance gate (AGENTS.md §4 Step 2c). Against the preset trio: `gen23` 77.3%, `gen24` 78.4%, forced storm **81.0%** — but storm against 3×`gen24` is **25.6% (z=0.92, 1000 games)**, a wash, so the trio gain was preset-specific immunity rather than strength. FFA death autopsy (1000 games, 751 deaths): **43.5%** of our deaths come from the foe we were engaging, **32.6% from a third party**, ball-lightning/chain appears in the final tick of **35.7%**, and mean stacks at death are 3.7. Crossfire avoidance (penalising positions two or more foes can see) measured 25.1% / 25.9% — no gain.

---

## Classic Edition Archive (`vendor/ricochet-arena`, commit `17e897e`)
All tests below ran on Judy's Classic Edition engine (`17e897e`: corner spawns, 60s no-damage draw rule, 3-ring walls, distance-scaled 3–10s buffs).

### Final Classic Master (`bots/gen15_beam2_nav08.js`)
- **Size**: `38.5 KiB` / `128 KiB` limit
- **Speed**: `~1.3–2.0 ms` avg turn (`< 160 ms` max / `600 ms` limit)
- **Upgrade over `gen14`**: Boosted 2-Ply Beam Search lookahead weight from `0.30 → 0.80` (true 2-ply value function peak!) — **+26 Elo (53.7%, 99.4% conf across 800 games, `322W-263L`, `68 WW` vs `40 LL`, `p=0.0063`)**.
- **Progression Benchmark (`gen10` base, 100 games each)**:

| Opponent | W-L-D | Score | Avg HP Diff | Avg Time | Bot ms (max) |
|---|---|---|---|---|---|
| `neon` (Judy built-in) | 100W-0L-0D | **100.0%** | +99.6 | 16.6s | 1.01ms (58.6ms) |
| `astra` (Judy built-in) | 99W-1L-0D | **99.0%** | +95.1 | 10.6s | 0.91ms (48.3ms) |
| `example` (Judy built-in) | 100W-0L-0D | **100.0%** | +98.0 | 9.6s | 1.18ms (58.2ms) |
| `bots/v1.js` (gen0) | 80W-4L-16D | **88.0%** | +67.5 | 66.2s | 0.79ms (58.5ms) |
| `bots/rusher.js` (gen1) | 76W-4L-20D | **86.0%** | **+65.9** | 79.4s | 0.76ms (58.5ms) |
| `bots/gen2_controller.js` | 71W-16L-13D | **77.5%** | +45.4 | 79.5s | 0.76ms (58.2ms) |
| `judy/valkyrie.js` (Judy internal) | 74W-14L-12D | **80.0%** | — (+241 Elo) | — | 0.83ms (59.9ms) |
| `judy/Shadow.js` (Judy internal) | 69W-30L-1D | **69.5%** | — (+143 Elo) | — | 0.90ms (62.2ms) |

### Previous Generations Progression (for comparison)
- **`gen9_aim_mixup`**: `neon` 100.0% | `astra` 98.0% | `example` 100.0% | `v1` 89.5% | `rusher` 79.0% | `gen2_controller` 75.5% | `valkyrie` 80.5% | `Shadow` 71.5%
- **`gen8_buff_deny`**: `neon` 100.0% | `astra` 98.0% | `example` 100.0% | `v1` 83.5% | `rusher` 83.0% | `gen2_controller` 77.5%
- **`gen6_moving_rollout`**: `neon` 100.0% | `astra` 98.0% | `example` 99.0% | `v1` 83.0% | `rusher` 78.5% | `gen2_controller` 77.0%
- **`gen5_tight_dodge`**: `neon` 99.0% | `astra` 97.0% | `example` 98.0% | `v1` 73.5% | `rusher` 69.5% | `gen2_controller` 70.0%
- **`gen4_hybrid_tempo`**: `neon` 100.0% | `astra` 98.0% | `example` 98.0% | `v1` 61.0% | `rusher` 52.5% | `gen2_controller` 58.5%
- **`gen3_prism_flood`**: `neon` 100.0% | `astra` 99.0% | `example` 98.5% | `v1` 58.5% | `rusher` 47.0% | `gen2_controller` 48.5%

---

## Round-Robin Macro Exploration (1,000 games, 50 pairs/matchup)
Tested 5 distinct macro philosophies (`controller`, `v5`, `predator`, `evader`, `sniper`):

| Rank | Archetype | Score (400g) | Rel Elo | Record | Key Idea |
|---|---|---|---|---|---|
| #1 | `controller` | **63.1%** | **+93** | 213W-108L-79D | 5s spawn-cycle center control + 10s distance-scaled buffs + buff-stack discipline |
| #2 | `bot` (v5) | 54.6% | +32 | 185W-148L-67D | High-tempo close-mid aggression + power/prism kill mode |
| #3 | `predator` | 47.1% | -20 | 162W-185L-53D | Corner/hazard herding + close-range cloak assassin |
| #4 | `evader` | 45.1% | -34 | 172W-211L-17D | 2-step branching dodge + cooldown counter-puncher |
| #5 | `sniper` | 40.0% | -70 | 113W-193L-94D | Behind-wall cover play + expanded bank-shot sweeps |

---

## SPRT Patch History (Paired Seeds, `H0: p=0.50` vs `H1: p=0.58`, `α=0.10, β=0.10`)

| Date | Patch | Base | Games | W-L-D | Score | Pairs (`WW/Sp/LL`) | LLR | Verdict | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-15 | `patch_prism_close` v1 | `controller` | 240 | 83-91-64 | 48.3% | 6/103/11 | -1.03 | Inconclusive | Closing to 82px w/o shield traded poorly |
| 2026-12-15 | `patch_cloak_farm` v1 | `controller` | 112 | 33-53-26 | 41.1% | 10/24/22 | -2.35 | **REJECTED** | Holding fire all cloak wasted free surprise hits |
| 2026-12-15 | `patch_prism_spam` v1 | `controller` | 126 | 39-57-30 | 42.9% | 11/30/22 | -2.20 | **REJECTED** | Blind spam wasted direct-LOS 0.6s cooldown |
| 2026-12-15 | `patch_hide_vs_buff` v1 | `controller` | 240 | 86-85-69 | 50.2% | 33/57/30 | -0.33 | Neutral | `controller` already kites when behind on buffs |
| 2026-12-15 | `patch_cloak_v2` | `controller` | 300 | 104-102-94 | 50.3% | 36/74/40 | -1.63 | Neutral | Fixed v1 (+9.2%), break-even overall |
| 2026-12-15 | `patch_prism_close_v2` | `controller` | 156 | 49-59-48 | 46.8% | 13/41/24 | -2.26 | **REJECTED** | Skipping items to rush hurts economy |
| 2026-12-15 | `patch_hide_v2` | `controller` | 214 | 72-81-59 | 47.9% | 26/46/35 | -2.24 | **REJECTED** | Detouring off item path costs pickups |
| 2026-12-15 | `patch_prism_spam_v2` | `controller` | 300 | 114-95-90 | **53.2%** | **40/81/29** | **+0.88** | **PROMOTED** (88.6% conf) | Behind-wall prism flood (`>=2.5s`, `!losNow`, `missAng`) -> `gen3_prism_flood` |
| 2026-12-15 | `exp_2step_dodge` | `gen3` | 98 | 35-57-6 | 38.8% | 10/17/22 | -2.35 | **REJECTED** | Top-6 step-1 pruning dropped good 0.2s dodges & step-2 lacked nav scoring |
| 2026-12-15 | `exp_antidraw_push` | `gen3` | 300 | 108-113-79 | 49.2% | 7/130/13 | -1.23 | Inconclusive | Rarely triggered (`130/150` splits); slightly negative when it did |
| 2026-12-15 | `exp_aim_accel` | `gen3` | 72 | 17-31-24 | 40.3% | 5/14/17 | -2.22 | **REJECTED** | Unsmoothed `foe.vx/vy` overshot zig-zags; `±0.12` prism shift broke center fan |
| 2026-12-15 | `exp_2step_v2` | `gen3` | 300 | 113-108-79 | 50.8% | 36/81/33 | -0.41 | Neutral (+12% vs v1) | Emergency-only 2-step turn fixed v1's regression, slightly positive |
| 2026-12-15 | `exp_hybrid_tempo` | `gen3` | 300 | 116-92-92 | **54.0%** | **52/62/36** | **+1.44** | **ACCEPTED (94.5% conf, p=0.055)** | `gen3` spawn control + prism flood + `rusher` tighter tempo (`idealDist 165`, `fireThreshNorm 162`) -> **`gen4_hybrid_tempo`** |
| 2026-12-15 | `fl_prism_vhaz` | `gen4` | 300 | 112-106-82 | **51.0%** | **45/67/38** | +0.05 | Positive (74.5% conf) | Pre-dodge all 3 Prism rays (`a0 ± 0.24`) when `foe.prism > 0` |
| 2026-12-15 | `fl_item_race_vel` | `gen4` | 300 | 107-104-89 | **50.5%** | **46/64/40** | -0.15 | Positive (70.5% conf) | Velocity-aware item race (`foeD` adjusted by foe heading) |
| 2026-12-15 | `creative_ice_trap` | `gen4` | 300 | 113-114-73 | 49.8% | 21/106/23 | -0.89 | Neutral | Holding unbuffed long-range shots vs fast foes was break-even |
| 2026-12-15 | `fl_wall_dodge_aim` | `gen4` | 300 | 110-118-72 | 48.7% | 29/85/36 | -1.97 | Negative | Biasing aim 14px off-center near walls hurt direct hit rate |
| 2026-12-15 | `creative_spawn_camp` | `gen4` | 300 | 109-117-74 | 48.7% | 20/104/26 | -1.56 | Negative | Skipping far cloak before 5s spawn gave foe free cloaks |
| 2026-12-15 | `exp_anti_prism` | `gen4` | 112 | 33-51-28 | 42.0% | 6/32/18 | -2.25 | **REJECTED** | Retreating to 370px & skipping items near foe handed foe map control & longer buffs |
| 2026-12-15 | `exp_low_hp_def` | `gen4` | 290 | 94-115-81 | 46.4% | 8/117/20 | -2.30 | **REJECTED** | Backing off +75px at ≤40 HP surrendered center & got cornered |
| 2026-12-15 | `exp_combo_3` | `gen4` | 108 | 34-48-26 | 43.5% | 10/22/22 | -2.35 | **REJECTED** | Combined bundle interacted negatively (extra vHaz + 2-step slowed item tempo) |
| 2026-12-15 | `dodge_dmg_weight` | `gen4` | 176 | 60-77-39 | 45.2% | 16/45/27 | -2.33 | **REJECTED** | Scaling soft penalties by 2x-4.8x over-amplified distant bullet noise |
| 2026-12-15 | `dodge_escape_space` | `gen4` | 240 | 75-90-75 | 46.9% | 29/53/38 | -2.32 | **REJECTED** | Cardinal exit bonus pulled bot off wall-hugging item/cover paths |
| 2026-12-15 | `dodge_fine_cands` | `gen4` | 300 | 118-112-70 | 51.0% | 48/56/46 | -0.90 | Neutral | 24 compass angles + 3rd bullet perp slightly positive, +0.15ms |
| 2026-12-15 | **`dodge_tight_horizon`** | `gen4` | 68 | **35-12-21** | **66.9%** | **20/10/4** | **+2.27** | **ACCEPTED (99.9% conf, p=0.0008!)** | Tightened `r4` (`<0.85s`, `*28` cone) + `r3` soft margin -> **`gen5_tight_dodge` (+122 Elo!)** |
| 2026-12-15 | `dodge_soft_tight` | `gen5` | 26 | 9-10-7 | 48.1% | Ptnml `[0,2,10,1,0]` | -2.23 | **REJECTED** | Tightening r1/r2 soft margins (29/30px) hurt |
| 2026-12-15 | `dodge_hit_dmg_only` | `gen5` | 120 | 36-31-53 | 52.1% | Ptnml `[0,2,53,3,2]` | -2.34 | Small +14 Elo (p=0.079) | Rejected vs +42 Elo H1, but 92.1% conf small gain |
| 2026-12-15 | `dodge_moving_p4` | `gen5` | 154 | 54-35-65 | **56.2%** | Ptnml `[2,17,26,24,8]` | **+2.29** | **ACCEPTED (+43 Elo, 98.5% conf)** | Moving p4 (0.3..0.4s) + tight r5 |
| 2026-12-15 | **`dodge_no_r4`** | `gen5` | 66 | **30-15-21** | **61.4%** | Ptnml `[1,4,12,11,5]` | **+2.41** | **ACCEPTED (+80 Elo, 99.6% conf!)** | Pure 4-step moving rollout (`0..0.4s`), **zero** stationary phantom cone -> **`gen6_moving_rollout`** |
| 2026-12-15 | `aim_prism_center` | `gen6` | 144 | 39-41-64 | 49.3% | Ptnml `[6,16,31,12,7]` | -2.23 | **REJECTED** | Center-ray Prism preference was neutral/slightly negative |
| 2026-12-15 | `dodge_5step` | `gen6` | 126 | 32-34-60 | 49.2% | Ptnml `[4,15,28,11,5]` | -2.25 | **REJECTED** | Confirms 4-step moving rollout (`0..0.4s`) is the exact peak |
| 2026-12-15 | `aim_cloak_punish` | `gen6` | 26 | 7-9-10 | 46.2% | Ptnml `[0,3,9,1,0]` | -2.31 | **REJECTED** | Blind-firing at fresh ghost wasted cooldown |
| 2026-12-15 | `econ_item_chain` | `gen6` | 88 | 19-22-47 | 48.3% | Ptnml `[1,7,31,4,1]` | -3.19 | **REJECTED** (retest) | Initial 20-pair accept was low-variance early stop; failed 95% confirmation -> raised `minPairs` to 24 |
| 2026-12-15 | `p1_dodge_3step` | `gen6` | 86 | 24-29-33 | 47.1% | Ptnml `[2,15,16,6,4]` | -2.21 | **REJECTED** | Confirms 4-step (`0..0.4s`) is exact peak (both 3-step & 5-step lose) |
| 2026-12-15 | `p1_vhaz_moving` | `gen6` | 86 | 23-28-35 | 47.1% | Ptnml `[3,12,17,9,2]` | -2.42 | **REJECTED** | Moving `vHaz` over-penalized normal strafing |
| 2026-12-15 | `p1_nav_at_p2` | `gen6` | 178 | 51-51-76 | 50.0% | Ptnml `[8,17,37,21,6]` | -2.36 | **REJECTED** (neutral) | `p2` nav blend was 50.0% exact neutral |
| 2026-12-15 | `p3_storm_shortcut` | `gen6` | 118 | 29-27-62 | 50.8% | Ptnml `[2,7,38,11,1]` | -2.31 | **REJECTED** (+6 Elo) | Slightly positive but below +42 Elo bar |
| 2026-12-15 | **`p3_dijkstra_8way`** | `gen6` | 206 | **71-48-87** | **55.6%** | Ptnml `[7,16,37,33,10]` | **+2.30** | **ACCEPTED (+39 Elo, 98.5% conf!)** | 8-connected Euclidean diagonals (10/14 cost) -> **`gen7_dijkstra_8way`** |
| 2026-12-15 | `p2_aim_no_r0_gate` | `gen7` | 50 | 12-18-20 | 44.0% | Ptnml `[1,9,12,1,2]` | -2.24 | **REJECTED** | Removing r0>180 gate fired low-prob long lead shots |
| 2026-12-15 | `p2_aim_bank_0lead` | `gen7` | 60 | 11-23-26 | 40.0% | Ptnml `[7,6,10,6,1]` | -2.36 | **REJECTED** | 0-lead bank shots outscored better led shots |
| 2026-12-15 | `p2_aim_shield_preaim` | `gen7` | 70 | 22-21-27 | 50.7% | Ptnml `[0,4,27,3,1]` | -2.29 | **REJECTED** (+5 Elo) | Tiny positive, below +42 Elo bar |
| 2026-12-15 | **`p3_buff_deny_close`** | `gen7` | 146 | **52-36-58** | **55.5%** | Ptnml `[2,11,32,25,3]` | **+2.34** | **ACCEPTED (+38 Elo, 98.6% conf!)** | Stay close (`<=150px`) when foe is about to grab uncontested buff to shrink its 3–10s duration -> **`gen8_buff_deny`** |
| 2026-12-15 | **`p4_aim_mixup`** | `gen8` | 80 | **35-20-25** | **59.4%** | Ptnml `[1,6,17,9,7]` | **+2.20** | **ACCEPTED (+66 Elo, 99.0% conf!)** | Deterministic shot-parity `±0.042 rad` aim variation (`dFoe>130`, non-Prism) -> **`gen9_aim_mixup`** |
| 2026-12-15 | `p4_prism_cloak_ambush` | `gen8` | 180 | 56-51-73 | 51.4% | Ptnml `[3,10,62,9,6]` | -2.22 | **REJECTED** (+10 Elo) | Slightly positive but rare (`prism+cloak` combo); below +42 Elo bar |
| 2026-12-15 | `p4_clean_modes` | `gen8` | 192 | 60-56-76 | 51.0% | Ptnml `[3,17,58,9,9]` | -2.29 | **REJECTED** (+7 Elo) | Center-active 4-mode split was slightly positive, below +42 Elo bar |
| 2026-12-15 | `p4_dijkstra_cs20` | `gen8` | 66 | 16-24-26 | 43.9% | Ptnml `[4,10,11,6,2]` | -2.21 | **REJECTED** (-42 Elo) | Finer 20px grid hugged walls too tightly & slowed turn time (+0.21ms) |
| 2026-12-15 | `p4_adaptive_strafe` | `gen8` | 116 | 35-41-40 | 47.4% | Ptnml `[8,12,20,14,4]` | -2.34 | **REJECTED** (-18 Elo) | Flipping strafe on every enemy shot jittered back into incoming fire |
| 2026-12-15 | `p5_prism_mixup` | `gen9` | 94 | 28-35-31 | 46.3% | Ptnml `[6,11,19,6,5]` | -2.23 | **REJECTED** (-26 Elo) | Shifting Prism 3-ray fan (`±0.055 rad`) pulled center ray off target |
| 2026-12-15 | `p5_aim_mixup_lateral` | `gen9` | 66 | 14-20-32 | 45.5% | Ptnml `[3,10,10,10,0]` | -2.30 | **REJECTED** (-32 Elo) | Adding mixup at `100–130px` hurt close-mid accuracy; `gen9`'s `>130px` fixed `±0.042` is better |
| 2026-12-15 | `p5_prism_long_trace` | `gen9` | 82 | 25-31-26 | 46.3% | Ptnml `[4,10,18,6,3]` | -2.31 | **REJECTED** (-25 Elo) | 2.4s Prism trace preferred speculative multi-bounce shots over cleaner direct shots |
| 2026-12-15 | `p6_cd_spacing` | `gen9` | 94 | 28-32-34 | 47.9% | Ptnml `[5,6,26,8,2]` | -2.46 | **REJECTED** (-15 Elo) | Diving -40px when ready ate return fire |
| 2026-12-15 | **`p6_multi_hyp_aim`** | `gen9` | 334 | **127-92-115** | **55.2%** | Ptnml `[11,29,65,38,24]` | **+2.95** | **ACCEPTED (+37 Elo, 99.3% conf!)** | Multi-hypothesis (`full+half+static`) aim scoring with enemy turniness detector (initial 320g: 53.4% + fresh 334g confirm: 55.2%) -> **`gen10_multi_hyp_aim`** |
| 2026-12-15 | `p6_shield_drop_prefire` | `gen9` | 48 | 13-14-21 | 49.0% | Ptnml `[0,5,15,4,0]` | -2.26 | **REJECTED** (-7 Elo) | Too rare / slight early-fire bias |
| 2026-12-15 | `p6_pickup_far_edge` | `gen9` | 178 | 54-53-71 | 50.3% | Ptnml `[8,15,40,20,6]` | -2.22 | **REJECTED** (+2 Elo) | Negligible gain |
| 2026-12-15 | `p6_hit_dmg_only` | `gen9` | 48 | 11-13-24 | 47.9% | Ptnml `[0,3,20,1,0]` | -5.53 | **REJECTED** (-14 Elo) | Scaling hard-hit dodge weights by `b.damage` distorted clean dodge geometry |
| 2026-12-15 | `p7_item_snipe_hyp` | `gen10` | 50 | 14-26-10 | 38.0% | Ptnml `[6,5,10,3,1]` | -2.28 | **REJECTED** (-85 Elo) | Overriding `hpBlend` with 0.94 item-goal ignored jukes |
| 2026-12-15 | `p7_anti_corner` | `gen10` | 208 | 68-66-74 | 50.5% | Ptnml `[8,18,53,14,11]` | -2.37 | **REJECTED** (+3 Elo) | Neutral |
| 2026-12-15 | `p7_peek_cover` | `gen10` | 70 | 22-21-27 | 50.7% | Ptnml `[1,1,30,2,1]` | -2.29 | **REJECTED** (+5 Elo) | Neutral / rare trigger |
| 2026-12-15 | `p7_rollout_24ang` | `gen10` | 292 | 100-97-95 | 50.5% | Ptnml `[19,24,57,27,19]` | -2.46 | **REJECTED** (+4 Elo) | 16 angles + bullet perps + goal angle already saturated |
| 2026-12-15 | `p7_prism_extras` | `gen10` | 78 | 26-31-21 | 46.8% | Ptnml `[3,10,17,7,2]` | -2.31 | **REJECTED** (-22 Elo) | Explicit `±0.12/±0.24` offsets fired off-center Prism rays too eagerly |
| 2026-12-15 | `p8_waypoint_los` | `gen10` | 162 | 50-51-61 | 49.7% | Ptnml `[9,12,36,19,5]` | -2.33 | **REJECTED** (-2 Elo) | Neutral |
| 2026-12-15 | **`p8_2step_emergency`** | `gen10` | 720 | **247-219-254** | **51.9%** | Ptnml `[22,54,191,60,33]` | — | **PROMOTED (+14 Elo, 93.8% conf, p=0.062)** | Emergency 2-step turn (`bestSc < -8000`) across 2 independent runs (320g 52.7% + 400g 51.4%) -> **`gen11_2step_emergency`** |
| 2026-12-15 | `p8_2step_v2` | `gen10` | 48 | 8-16-24 | 41.7% | Ptnml `[1,8,14,0,1]` | -2.77 | **REJECTED** (-58 Elo) | Triggering at `-5000` + mixing nav cost into `sc1` overrode good 1-step dodges |
| 2026-12-15 | `p8_prism_vhaz` | `gen10` | 86 | 27-32-27 | 47.1% | Ptnml `[5,8,19,9,2]` | -2.21 | **REJECTED** (-20 Elo) | Predictive 3-ray `vHaz` over-penalized movement before shots fired |
| 2026-12-15 | `p8_aim_5slot` | `gen10` | 138 | 47-52-39 | 48.2% | Ptnml `[12,7,31,12,7]` | -2.24 | **REJECTED** (-13 Elo) | `gen9`'s 3-slot `±0.042` beats 5-slot `±0.032/±0.064` |
| 2026-12-15 | `p8_foe_ice_punish` | `gen10` | 48 | 18-19-11 | 49.0% | Ptnml `[0,1,23,0,0]` | -12.62 | **REJECTED** (-7 Elo) | Too rare |
| 2026-12-15 | `p9_anti_pointblank_prism` | `gen11` | 118 | 39-41-38 | 49.2% | Ptnml `[5,10,30,10,4]` | -2.21 | **REJECTED** (-6 Elo) | Neutral |
| 2026-12-15 | `p9_cloak_blind_shot` | `gen11` | 100 | 24-33-43 | 45.5% | Ptnml `[5,10,25,9,1]` | -3.06 | **REJECTED** (confirm) | Initial 26-pair 60.6% was α=0.10 early-stop noise; failed 95% fresh-seed confirmation (combined 50.6%) |
| 2026-12-15 | `p9_wall_shield_duel` | `gen11` | 48 | 11-15-22 | 45.8% | Ptnml `[2,2,18,2,0]` | -2.92 | **REJECTED** (-29 Elo) | Hiding behind walls on cd/shield surrendered tempo |
| 2026-12-15 | `p9_wall_bank_prefer` | `gen11` | 92 | 29-32-31 | 48.4% | Ptnml `[3,8,26,7,2]` | -2.54 | **REJECTED** (-11 Elo) | Speculative behind-wall bounces wasted cooldown |
| 2026-12-15 | `p9_high_fire_rate` | `gen11` | 96 | 31-33-32 | 49.0% | Ptnml `[3,7,31,3,4]` | -2.24 | **REJECTED** (-7 Elo) | Lower thresholds fired too many low-prob shots |
| 2026-12-15 | `p10_smart_strafe_dir` | `gen11` | 184 | 56-58-70 | 49.5% | Ptnml `[8,18,39,22,5]` | -3.03 | **REJECTED** (-4 Elo) | Wall-aware strafe flip was neutral |
| 2026-12-15 | `p10_2bounce_prism` | `gen11` | 80 | 21-30-29 | 44.4% | Ptnml `[5,8,20,5,2]` | -2.99 | **REJECTED** (-39 Elo) | Speculative 2-bounce Prism corner shots wasted cooldown |
| 2026-12-15 | `p10_lava_herd` | `gen11` | 92 | 32-34-26 | 48.9% | Ptnml `[3,2,37,2,2]` | -3.02 | **REJECTED** (-8 Elo) | Too rare / slight positioning distortion |
| 2026-12-15 | `p10_substep_dodge` | `gen11` | 392 | 145-131-116 | 51.8% | Ptnml `[10,21,125,25,15]` | -3.00 | **REJECTED** (+12 Elo, 87.7% conf) | Genuine small gain (+12 Elo) below +42 Elo H1 bar; strict 95% SPRT prevented early stop |
| 2026-12-15 | `p10_item_cluster_2nd` | `gen11` | 90 | 28-29-33 | 49.4% | Ptnml `[2,2,38,1,2]` | -3.06 | **REJECTED** (-4 Elo) | Neutral |
| 2026-12-15 | `p11_substep_r1r2` | `gen11` | 276 | 84-83-109 | 50.2% | Ptnml `[12,27,61,24,14]` | -3.26 | **REJECTED** (+1 Elo) | Tightening hit radius to 20.5px negated `substep` safety gain |
| 2026-12-15 | `p11_fast_vel_track` | `gen11` | 98 | 27-33-38 | 46.9% | Ptnml `[2,15,23,5,4]` | -2.96 | **REJECTED** (-21 Elo) | 0.80/0.20 raw vel tracking was too noisy on zig-zags |
| 2026-12-15 | `p11_wall_pin_aim` | `gen11` | 80 | 27-27-26 | 50.0% | Ptnml `[0,0,40,0,0]` | -9.82 | **REJECTED** (+0 Elo) | Exact neutral (`0` difference in pairs) |
| 2026-12-15 | `p11_prism_king` | `gen11` | 246 | 80-82-84 | 49.6% | Ptnml `[13,28,42,28,12]` | -3.11 | **REJECTED** (-3 Elo) | Strict 95% SPRT caught 32-pair 60.2% noise -> converged to 49.6% |
| 2026-12-15 | `p11_shield_prism_shotgun` | `gen11` | 80 | 28-27-25 | 50.6% | Ptnml `[0,3,33,4,0]` | -3.35 | **REJECTED** (+4 Elo) | Too rare / slight neutral |
| 2026-12-15 | `p12_fix_staging` | `gen11` | 80 | 18-35-27 | 39.4% | Ptnml `[8,9,15,8,0]` | -3.88 | **REJECTED** (-75 Elo) | Proves 5s center-staging is worth +75 Elo! |
| 2026-12-15 | `p12_no_vhaz` | `gen11` | 80 | 20-49-11 | 31.9% | Ptnml `[13,9,14,2,2]` | -4.16 | **REJECTED** (-132 Elo) | Proves predictive `vHaz` is a +132 Elo pillar! |
| 2026-12-15 | `p12_irregular_strafe` | `gen11` | 86 | 23-36-27 | 42.4% | Ptnml `[7,11,16,6,3]` | -3.10 | **REJECTED** (-53 Elo) | Fast irregular strafe jittered into incoming shots |
| 2026-12-15 | `p12_chase_strafe_blend` | `gen11` | 342 | 111-105-126 | 50.9% | Ptnml `[17,29,72,37,16]` | -2.97 | **REJECTED** (+6 Elo) | Neutral |
| 2026-12-15 | **`p12_dodge_moving_vhaz_light`** | `gen11` | 368 | **142-104-122** | **55.2%** | Ptnml `[14,30,70,44,26]` | **+2.99** | **ACCEPTED (+36 Elo, 99.4% conf!)** | Tight moving `vHaz` (`0.1..0.45s` using `v2`; combined 768g: 54.4%, `47 WW` vs `26 LL`, 99.95% conf!) -> **`gen12_moving_vhaz`** |
| 2026-12-15 | `p13_vhaz_r1r2_full` | `gen12` | 80 | 24-25-31 | 49.4% | Ptnml `[0,1,39,0,0]` | -9.55 | **REJECTED** (-4 Elo) | Adding `0..0.1s` to `vHaz` barely changed outcomes |
| 2026-12-15 | `p13_vhaz_cd25` | `gen12` | 400 | 124-107-169 | 52.1% | Ptnml `[10,31,108,34,17]` | -1.92 | **Positive (+15 Elo, 90.2% conf)** | Queued to re-test on top of `gen13` |
| 2026-12-15 | **`p13_vhaz_half_lead`** | `gen12` | 800 | **259-223-318** | **52.3%** | Ptnml `[27,58,204,74,37]` | — | **PROMOTED (+16 Elo, 96.7% conf, p=0.033)** | Half-lead predicted ray in moving `vHaz` (Run 1: 400g 53.3% + Run 2: 400g 51.2%) -> **`gen13_vhaz_half_lead`** |
| 2026-12-15 | `p13_vhaz_r1r2r3` | `gen12` | 160 | 48-53-59 | 48.4% | Ptnml `[8,15,38,12,7]` | -3.11 | **REJECTED** (-11 Elo) | 3-segment `vHaz` slightly hurt |
| 2026-12-15 | `p13_vhaz_moving_prism` | `gen12` | 184 | 57-59-68 | 49.5% | Ptnml `[6,21,42,15,8]` | -3.03 | **REJECTED** (-4 Elo) | Neutral |
| 2026-12-15 | `spsa_36p_best80` | `gen13` | 200 | 56-64-80 | 48.0% | Ptnml `[6,21,54,13,6]` | -3.00 | **REJECTED** (-14 Elo) | 36-param SPSA (150 iters, 48g/iter) too noisy across 36 dims; untuned `gen13` won |
| 2026-12-15 | `spsa_36p_final150` | `gen13` | 166 | 44-55-67 | 46.7% | Ptnml `[10,9,48,14,2]` | -3.15 | **REJECTED** (-23 Elo) | Same 36-param SPSA drift; `gen13_vhaz_half_lead` remains master |
| 2026-12-15 | `p14_vhaz_cd25` | `gen13` | 156 | 49-52-55 | 49.0% | Ptnml `[7,12,40,15,4]` | -3.12 | **REJECTED** (-7 Elo) | On top of `gen13` half-lead `vHaz`, `cd <= 0.25` was slightly negative |
| 2026-12-15 | `p14_vhaz_bank_bounce` | `gen13` | 80 | 27-32-21 | 46.9% | Ptnml `[2,1,37,0,0]` | -6.67 | **REJECTED** (-22 Elo) | Pre-dodging speculative behind-wall banks hurt positioning |
| 2026-12-15 | `p14_vhaz_horizon_035` | `gen13` | 392 | 126-117-149 | 51.1% | Ptnml `[16,39,82,38,21]` | -3.00 | **REJECTED** (+8 Elo) | Slight positive, below +42 Elo bar |
| 2026-12-15 | `p14_aim_mixup_058` | `gen13` | 166 | 51-55-60 | 48.8% | Ptnml `[9,13,41,13,7]` | -2.99 | **REJECTED** (-8 Elo) | `±0.042 rad` beats `±0.058 rad` |
| 2026-12-15 | `p14_safe_staging` | `gen13` | 98 | 30-34-34 | 48.0% | Ptnml `[3,7,33,3,3]` | -3.10 | **REJECTED** (-14 Elo) | Neutral/slightly negative |
| 2026-12-15 | `p15_pincer_always` | `gen13` | 102 | 26-34-42 | 46.1% | Ptnml `[4,14,23,6,4]` | -3.12 | **REJECTED** (-27 Elo) | Non-power pincer shots outscored direct high-prob shots |
| 2026-12-15 | `p15_mixup_all_long` | `gen13` | 86 | 25-28-33 | 48.3% | Ptnml `[2,7,27,6,1]` | -2.96 | **REJECTED** (-12 Elo) | Keeping `sBest > thresh+40` and `foe.hp > myDmg` gates is better |
| 2026-12-15 | `p15_cloak_anti_ambush` | `gen13` | 374 | 113-100-161 | 51.7% | Ptnml `[6,32,104,33,12]` | -3.02 | **REJECTED** (+12 Elo, 86.7% conf) | Genuine small gain (`12 WW` vs `6 LL`), below +42 Elo bar |
| 2026-12-15 | `p15_snowball_staging` | `gen13` | 398 | 119-109-170 | 51.3% | Ptnml `[10,47,88,31,23]` | -3.11 | **REJECTED** (+9 Elo) | `23 WW` vs `10 LL`, but staging at `myBuffCount>=2` caused 47 stalls |
| 2026-12-15 | `p15_vhaz_cautious_pow` | `gen13` | 80 | 22-25-33 | 48.1% | Ptnml `[1,7,28,2,2]` | -3.05 | **REJECTED** (-13 Elo) | Over-scaling `vHaz` distorted movement |
| 2026-12-15 | `p16_early_stage_only` | `gen13` | 104 | 25-31-48 | 47.1% | Ptnml `[3,13,26,7,3]` | -3.22 | **REJECTED** (-20 Elo) | `timeToSpawn < 1.8` beats `< 2.4` |
| 2026-12-15 | `p16_draw_breaker_ahead` | `gen13` | 80 | 26-26-28 | 50.0% | Ptnml `[0,0,40,0,0]` | -9.82 | **REJECTED** (+0 Elo) | Exact neutral |
| 2026-12-15 | `p16_enemy_shield_econ` | `gen13` | 140 | 42-44-54 | 49.3% | Ptnml `[5,9,42,11,3]` | -3.15 | **REJECTED** (-5 Elo) | Neutral |
| 2026-12-15 | `p16_cloak_buff_grab` | `gen13` | 148 | 42-41-65 | 50.3% | Ptnml `[3,9,49,10,3]` | -3.01 | **REJECTED** (+2 Elo) | Neutral |
| 2026-12-15 | `p16_vhaz_weight_up` | `gen13` | 220 | 66-65-89 | 50.2% | Ptnml `[7,23,50,22,8]` | -2.98 | **REJECTED** (+2 Elo) | `vHazWeight 1.35` already near optimum |
| 2026-12-15 | `p17_vhaz_exact_lead` | `gen13` | 104 | 23-39-42 | 42.3% | Ptnml `[7,11,27,5,2]` | -3.02 | **REJECTED** (confirm) | Initial 400g 53.4% (`LLR +0.76`) failed fresh-seed confirm (42.3%); combined 51.1% |
| 2026-12-15 | `p17_arc_lead_aim` | `gen13` | 88 | 26-37-25 | 43.8% | Ptnml `[7,9,19,6,3]` | -2.96 | **REJECTED** (-44 Elo) | Circular arc lead over-estimated curvature |
| 2026-12-15 | `p17_foe_next_pos_eval` | `gen13` | 318 | 94-87-137 | 51.1% | Ptnml `[8,36,68,35,12]` | -2.99 | **REJECTED** (+8 Elo) | Neutral / slight positive |
| 2026-12-15 | `p17_vhaz_r1_plus_r2` | `gen13` | 80 | 31-32-17 | 49.4% | Ptnml `[1,0,38,1,0]` | -5.86 | **REJECTED** (-4 Elo) | Neutral |
| 2026-12-15 | `p17_2step_soft_trigger` | `gen13` | 158 | 53-55-50 | 49.4% | Ptnml `[5,14,45,8,7]` | -2.98 | **REJECTED** (-4 Elo) | Keeping `-8000` hard-hit trigger is cleaner |
| 2026-12-15 | `p18_fix_weadv_shield` | `gen13` | 80 | 35-34-11 | 50.6% | Ptnml `[0,1,37,2,0]` | -5.04 | **REJECTED** (+4 Elo) | Rare trigger / neutral |
| 2026-12-15 | `p18_prism_flood_pre_shield` | `gen13` | 80 | 32-32-16 | 50.0% | Ptnml `[0,0,40,0,0]` | -9.82 | **REJECTED** (+0 Elo) | Exact neutral |
| 2026-12-15 | `p18_vhaz_hybrid_close` | `gen13` | 96 | 28-39-29 | 44.3% | Ptnml `[8,9,20,8,3]` | -3.01 | **REJECTED** (-40 Elo) | Pure moving `vHaz` beats stationary even at `<120px` |
| 2026-12-15 | `p18_buff_deny_tighter` | `gen13` | 300 | 89-83-128 | 51.0% | Ptnml `[11,17,88,23,11]` | -3.29 | **REJECTED** (+7 Elo) | Slight positive, below +42 Elo bar |
| 2026-12-15 | `p18_aim_mixup_032` | `gen13` | 114 | 37-43-34 | 47.4% | Ptnml `[4,14,27,8,4]` | -3.07 | **REJECTED** (-18 Elo) | `±0.042 rad` is the exact peak (beats both `0.032` and `0.058`!) |
| 2026-12-16 | `p19_beam2_exact_always` | `gen13` | 400 | 139-127-134 | 51.5% | Ptnml `[18,38,80,42,22]` | -2.38 | Positive (+10 Elo) | Top-6×10 2-ply without `navP2` |
| 2026-12-16 | `p19_beam2_danger_only` | `gen13` | 300 | 97-86-117 | 51.8% | Ptnml `[10,27,70,28,15]` | — | Positive (+12 Elo) | Run 1 59.2% (92g) + Run 2 48.6% (208g); without `navP2` Ply 2 turns away from goal |
| 2026-12-16 | **`p19_beam2_nav_p2`** | `gen13` | **800** | **297-251-252** | **52.9%** | Ptnml `[38,66,159,86,51]` | — | **PROMOTED (+20 Elo, 98.0% conf, p=0.020!)** | True 2-Ply Beam Search (Top-6×10 + `0.30*nav/combat(p2)`); Run 1: 400g 53.1% + Run 2: 400g 52.6% -> **`gen14_beam2_search`** |
| 2026-12-16 | `p20_beam2_top10` | `gen14` | 124 | 39-42-43 | 48.8% | Ptnml `[3,13,34,8,4]` | -2.97 | **REJECTED** (-8 Elo) | Top-6 beam beats Top-10 |
| 2026-12-16 | `p20_beam2_p2_strafe_los` | `gen14` | 348 | 126-120-102 | 50.9% | Ptnml `[18,27,80,29,20]` | -2.95 | **REJECTED** (+6 Elo) | Neutral |
| 2026-12-16 | `p20_beam2_p2_goal_perp` | `gen14` | 276 | 95-94-87 | 50.2% | Ptnml `[12,29,59,22,16]` | -3.10 | **REJECTED** (+1 Elo) | Neutral |
| 2026-12-16 | `p20_beam2_sort_straight` | `gen14` | 162 | 52-56-54 | 48.8% | Ptnml `[7,17,36,15,6]` | -3.06 | **REJECTED** (-9 Elo) | Sorting Ply-1 by `sc1` beats `scStraight` |
| 2026-12-16 | `p20_beam2_navp2_050` | `gen14` | 790 | 300-280-210 | 51.3% | Ptnml `[47,51,177,75,45]` | — | **REJECTED** (+9 Elo) | Run 1 53.3% (400g) + Run 2 49.2% (390g) |
| 2026-12-16 | **`p20_beam2_navp2_080`** | `gen14` | **800** | **322-263-215** | **53.7%** | Ptnml `[40,67,155,70,68]` | — | **PROMOTED (+26 Elo, 99.4% conf, p=0.0063!)** | 2-Ply lookahead peak at `0.80` (Run 1: 400g 53.5% + Run 2: 400g 53.9%; `68 WW` vs `40 LL`!) -> **`gen15_beam2_nav08`** |
| 2026-12-16 | `p20_beam2_navp2_100` | `gen14` | 400 | 162-140-98 | 52.8% | Ptnml `[21,36,74,38,31]` | -0.34 | Positive (+19 Elo) | Slightly below `0.80` peak (`53.9%` on same seeds) |
