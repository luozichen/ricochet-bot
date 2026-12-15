# Ricochet Bot — Progression & SPRT Ledger

All tests run on Judy's exact unmodified engine (`vendor/ricochet-arena`, commit `17e897e`: corner spawns, 60s no-damage draw rule, 3-ring walls, distance-scaled 3–10s buffs).

## Current Master (`bot.js` — `gen3_prism_flood`)
- **Size**: `34.0 KiB` / `128 KiB` limit
- **Speed**: `~0.8–1.2 ms` avg turn (`< 90 ms` max / `600 ms` limit)
- **Progression Benchmark (100 games each, seeds `6000–6049` × 2 sides)**:

| Opponent | W-L-D | Score | Avg HP Diff | Avg Time | Bot ms (max) |
|---|---|---|---|---|---|
| `neon` (Judy built-in) | 100W-0L-0D | **100.0%** | +99.7 | 18.2s | 1.00ms (59.0ms) |
| `astra` (Judy built-in) | 99W-1L-0D | **99.0%** | +94.7 | 10.2s | 0.99ms (88.7ms) |
| `example` (Judy built-in) | 98W-1L-1D | **98.5%** | +96.6 | 9.4s | 1.23ms (47.4ms) |
| `bots/v1.js` (gen0) | 45W-28L-27D | **58.5%** | +9.5 | 70.1s | 0.85ms (33.4ms) |
| `bots/rusher.js` (gen1) | 38W-44L-18D | 47.0% | -1.3 | 68.4s | 0.84ms (47.9ms) |
| `bots/gen2_controller.js` | 36W-39L-25D | 48.5% | +1.2 | 80.7s | 0.81ms (47.2ms) |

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
