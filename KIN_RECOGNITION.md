# KIN RECOGNITION — Friendly-Fire Avoidance & Teaming

Built on top of `bot.js` (`gen34_nnue5.js`) via [tools/make_kin_barrel.py](tools/make_kin_barrel.py).

| Build | Mode | Behaviour |
|---|---|---|
| `bots/kin_barrel_auto.js` | **auto** (`KIN_FORCE = 0`) | Teams up with kin while any non-kin enemy is alive (including through enemy cloaks); switches off the exact tick the last enemy dies so surviving kin fight each other normally. |
| `bots/kin_barrel_on.js` | **always on** (`KIN_FORCE = 1`) | Never targets or shoots through kin, even when no foreign enemy is present. |
| `bots/kin_off.js` | **off** (`KIN_ON = false`) | Feature disabled; plain `gen34_nnue5.js` behaviour. |

## How It Works

1. **Silent, instant 14-bit angle-tag signature (zero visible spin, zero aim cost)**
   - `engine.js` copies `a.angle` verbatim as an IEEE-754 double (`o.angle = a.angle`) on every non-frozen, non-panicking tick.
   - On each tick `tk = Math.round(s.t * 10)`, every kin tank encodes a 14-bit secret hash `kinTag(tk, me.id)` into the low fractional bits of its normalized barrel angle:
     `base = Math.floor(na * 5000) * 16384; outAng = (base + tag) / 81920000`.
   - Maximum angle perturbation is `<= 0.0002 rad` (`~0.1 px` at 500 px range) — visually invisible and works on both firing and non-firing frames.
   - False-positive probability is `1 / 16,384` on tick 1 (`t = 0.1s`, provisional) and `1 / 268M` on tick 2 (`t = 0.2s`, permanently latched).

2. **Exact enemy-alive vs. cloak tracking (0.0s post-kill delay)**
   - Every tank seen in `s.foes` is tracked by `id`.
   - When a known enemy disappears from `s.foes`, we check whether a `"cloak"` item vanished from `s.items` (`ttl > 0.15`, not picked up by `me`) within `75 px` of that enemy's last known position.
   - If **yes**, the enemy cloaked: teaming stays active until it reappears or `s.t >= cloakedUntil` (`buffMax * cloakScale + 0.25s`).
   - If **no**, the enemy died: it is marked dead immediately on that tick, so remaining kin switch straight into fighting each other without any blind timer delay.

3. **Clean `gen34` integration**
   - Target selection runs **before** `m.fvx` / `m.fvy` / `m.foeTurn` / `m.ghost` estimation so velocity lead and cloak-ghost tracking always follow the actual nearest non-kin enemy.
   - `scoreSingleRay()` checks every direct and bounced bullet segment against all visible kin tanks, rejecting any shot (and any Prism side-ray) that would hit a kin before reaching the enemy.
   - When all remaining enemies are cloaked (`kinMode && !rawFoe`), `foeVisible` is `false` so our tanks track `m.ghost` and hold fire instead of shooting kin.

## Verified Results (`cpu-server` & `tools/probe_ffa_kin.js`)

In all benchmarks, the hostile side is plain `bot.js` (`gen34_nnue5.js`, no kin code / no handshake).

### Large-Sample `cpu-server` Benchmarks (vs plain `gen34`)

| Format | Seed Range | Games | Kin Win Rate | Friendly-Fire Aimed Shots |
|---|---|---:|---:|---:|
| **3 `kin_auto` vs 1 `gen34`** | `98000000+` | 200 | **96.25%** (`B1: 96.0%`, `B2: 96.5%`) | **0.40%** |
| **2 `kin_auto` vs 2 `gen34`** | `92000000+` | 400 | **72.4%** (`[0,1]: 71.0%`, `[0,3]: 73.8%`) | 0.20% |
| **2 `kin_auto` vs 2 `gen34`** | `93000000+` | 300 | **71.2%** (`[0,1]: 71.3%`, `[0,3]: 71.0%`) | 0.21% |
| **2 `kin_auto` vs 2 `gen34`** | `96000000+` | 300 | **65.7%** (`[0,1]: 63.7%`, `[0,3]: 67.7%`) | 0.14% |
| **2 `kin_auto` vs 2 `gen34`** | `97000000+` | 600 | **69.2%** (`B1: 70.0%`, `B2: 73.0%`, `B3: 64.5%`) | 0.23% |
| **2 `kin_auto` vs 2 `gen34` (POOLED)** | all 4 ranges | **1,600** | **69.8%** (~+145 Elo vs 50%) | **0.20%** |

### Functional Verification (`tools/probe_ffa_kin.js`, 20 seeds per format)

- **ID accuracy**: `0` missed kin at `t = 0.2s`, `0` false positives (`enemy -> kin`) across all games.
- **Cloak hold**: `0` shots aimed at kin across `150` enemy-cloak ticks.
- **Post-kill transition**: `0.04s–0.26s` average delay to kin-vs-kin fight after last enemy dies.
- **Mirror duel (`2 kin_auto vs 0 foreign`)**: `2,442` shots, `0/20` silent games (fight normally).
- **Forced ally (`2 kin_on vs 0 foreign`)**: `0` total shots, `20/20` silent games.
- **Gatekeeper (`node tools/verify.js bots/kin_barrel_auto.js`)**: `81.37 KiB / 128 KiB`, `4/4` bit-identical determinism, `111W-9L-0D (92.5%)` vs Judy's 4 presets (`rush 28-2`, `sniper 26-4`, `phantom 28-2`, `guardian 29-1`), avg `~3.6 ms`, max `~29.0 ms`.

## Tested & Rejected Teamfight Ideas on `cpu-server` (Do Not Repeat)

- **Masking / hard-locking a single enemy in 2v2** (`400g` each): enemy-hash lock **56.1%** (`-16.3%`), centroid+HP lock **59.3%** (`-13.1%`), soft-focus +150px **67.0%** (`-5.4%`) vs nearest **72.4%**. Ignoring a closer enemy turns off `vHaz` dodging, cover, and counter-fire against them.
- **Anti-clump kin spacing (`+sprd`)** (`300g`): **-2.8%** (`z=-1.43`).
- **Medkit yield / buff-skip etiquette (`+item`)** (`300g`): **-1.2%** (`z=-0.61`).
- **Relaxing Lava Ult `opening`/`saveForUlt` fire-hold (`+burst`)** (`300g`): **-0.5%** vs `vtm`, higher FF.
- **Multi-enemy `vHaz` + multi-aim + smart-target + crossfire-safe + wounded-kite (`vtsk`)**: read `+3.8%` on `300g` screening (`96000000+`), but failed disjoint `600g` 3-block confirmation (`97000000+`: `-0.58%`, `+93/-95`, `z=-0.27`) and was `0.0%` in 3v1 (`200g`), so rejected per `AGENTS.md` Step 2b.
