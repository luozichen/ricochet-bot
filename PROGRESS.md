# Ricochet Bot — Progression & SPRT Ledger

All tests run on Judy's exact unmodified engine (`vendor/ricochet-arena`, commit `17e897e`: corner spawns, 60s no-damage draw rule, 3-ring walls, distance-scaled 3–10s buffs).

## Current Master (`bot.js` — `gen4_hybrid_tempo`)
- **Size**: `34.0 KiB` / `128 KiB` limit
- **Speed**: `~0.8–1.1 ms` avg turn (`< 110 ms` max / `600 ms` limit)
- **Progression Benchmark (100 games each, seeds `6000–6049` × 2 sides)**:

| Opponent | W-L-D | Score | Avg HP Diff | Avg Time | Bot ms (max) |
|---|---|---|---|---|---|
| `neon` (Judy built-in) | 100W-0L-0D | **100.0%** | +99.6 | 17.3s | 0.94ms (71.3ms) |
| `astra` (Judy built-in) | 98W-2L-0D | **98.0%** | +93.9 | 10.5s | 1.01ms (108.1ms) |
| `example` (Judy built-in) | 98W-2L-0D | **98.0%** | +94.6 | 9.4s | 1.11ms (32.0ms) |
| `bots/v1.js` (gen0) | 46W-24L-30D | **61.0%** | +16.9 | 74.8s | 0.78ms (21.6ms) |
| `bots/rusher.js` (gen1) | 43W-38L-19D | **52.5%** | +3.4 | 69.0s | 0.81ms (47.8ms) |
| `bots/gen2_controller.js` | 43W-26L-31D | **58.5%** | +16.2 | 73.9s | 0.83ms (47.2ms) |

### Previous Master (`gen3_prism_flood`) Progression (for comparison)
- `neon` 100.0% | `astra` 99.0% | `example` 98.5% | `v1` 58.5% | `rusher` 47.0% | `gen2_controller` 48.5%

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
