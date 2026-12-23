# Ricochet Arena Neural + RL Project Timeline

A complete chronological lab notebook of building a pure end-to-end neural network + RL bot for **Ricochet Arena — Terrain Edition** from scratch — tracking every architecture idea, bottleneck discovery, ablation, breakthrough, and pivot.

---

## Phase 0 — Setup & Architecture Vision (2026-12-21)
- **Starting Baseline**: `bot.js` = **`gen34_nnue5`** — 34 generations of classical 2-ply beam search + analytic 1-bounce ricochet solver + small `54→128→32→2` NNUE (`~93%+` vs presets).
- **Goal**: Build an unconstrained, strongest-possible **pure end-to-end neural network** (`decide(s, m) -> {dx, dy, angle, fire, ult, mastery}`) trained via Behavior Cloning (BC) → League Reinforcement Learning (PPO) on GPU, exportable to CPU via ONNX and standalone synchronous JS.
- **Compute**: `gpu-server` server (`2× NVIDIA RTX 6000D` 85.6 GiB Blackwell GPUs, 128 CPU threads, 251 GiB RAM). Installed user-space `uv`, `Node v22.14.0`, and `PyTorch 2.11.0+cu128` + `onnxruntime`.
  - **Shared-server rule**: Pin runs to GPU 1 (`CUDA_VISIBLE_DEVICES=1` enforced on all runs) + `nice -n 10`.
- **Workspace**: Kept `vendor/ricochet-arena` (pinned `a4f544d`) and all classical tools untouched; built the entire neural/RL stack under `rl/`.

---

## Phase 1 — v1 Proof of Concept (`1.87M` params) & Engine Breakthroughs (2026-12-21)
- **Canonical Observation & Action Codec (`rl/features/extract.js`)**:
  - v1 observation: scalars + egocentric `10×24×24` spatial grid + `32×24` entity set + mask.
  - Action head: 17-way movement (stay + 16 compass dirs), 64-bin aim + continuous `aimDelta ∈ [-1, 1]`, `fire`, `ult`, `mastery`, plus critic `value`.
- **Stage 1 v1 BC (`1.87M` params, AdamW)**:
  - Trained on `gen34` games (`va_loss = 3.690`), verified CPU inference locally (`rl/exported/rl_v1_best.js` `9.6 MB`, `~19 ms/turn`, `rl/exported/rl_v1_best.onnx` `7.3 MB`).
- **Bottleneck Discovery #1 — The `bot2.js` Stall**:
  - Initial Node PPO rollouts crawled at `680 SPS`. Profiling showed `engine.js` (`0.246 ms`) + `extract.js` (`0.168 ms`) = `0.414 ms/step`, while `judy/bot2.js` took **`37.7 ms` avg / `193.6 ms` max** per turn (it embeds `arena.js`+`engine.js` and runs tree search!).
  - Removing `bot2.js` from synchronous rollouts immediately jumped Node PPO **5×** (`3,500–4,276 SPS`).
- **Bottleneck Discovery #2 — Multi-Head Entropy Trap**:
  - Joint entropy sums 5 heads (max `~7.7` nats). `--ent-coef 0.005` caused entropy inflation (`2.32 → 3.23`) and 43-second passive stalling (`len = 432`).
  - Dropping to `--ent-coef 0.0005` fixed it instantly (`ent = 1.3–1.6`, crisp `len = 160–210`).
- **Engineering Milestone — Bit-Exact C++17 + OpenMP Engine (`rl/cpp/`)**:
  - Ported the entire `1,285`-line `engine.js` + `arena.js` + `extract.js` to `rl/cpp/{arena,engine,extract}.hpp` + `vec_engine.cpp` (`0` compiler warnings).
  - **Differential parity test** across 25 full v2 games (`4,216` steps): **`mismatches = 0`**, `max_phys_err = 2.33e-12`, **`max_obs_err = 0.00e+00`**!
  - Raw OpenMP throughput on 24 threads: **`299,222 SPS`** (`0.86 ms` per 256-env batch); end-to-end RL throughput up to `14,100 SPS`.
- **v1 RL Ceiling**: After `21.4M` PPO steps, v1 (`1.87M`) plateaued at **`32.5%` vs `gen34`** (`70%` guardian, `65%` rush, `62.5%` phantom, `45%` sniper on 40g probes).

---

## Phase 2 — RicochetNet v2 (`9.57M`, Parameter-Golf Architecture + v2 Inputs) (2026-12-21)
- **v2 Feature Upgrade (`7,248` floats)**:
  - `[96]` scalars: added cloaked-foe ghost memory, 8-ray wall clearance lidar, 16-ray hostile-zone shortest-exit gradient, exact analytic direct lead-shot & best 1-bounce bank-shot physics, and weapon stats.
  - `[48, 28]` entities: added exact wall segment tokens (up to 14 nearest walls) and 1-bounce enemy bullet threat (`willBounce`, `bounceTta`, `bounceMissDist`).
- **Parameter-Golf Architecture (`rl/models/net.py`, `9,574,926` params)**:
  - Stole proven primitives from `parameter-golf/train_gpt.py`: parameter-free `RMSNorm`, `QK-RMSNorm` + learnable `q_gain=2.5`, Attention Output Gate (`GatedAttn`), `ReLU²` 3× MLP, input-residual mixing (`resid_mix` with `x0`), U-Net encoder/decoder `skip_weights`, zero-init residual projections, and `15.0 * tanh(x/15.0)` logit softcap.
  - Also adopted Parameter-Golf **per-row symmetric `int8`** quantization in `export_js.py` (`12.36 MB`, `max_abs_err = 4.43e-3` vs `0.93` for per-tensor `int8`).
- **Stage 1 v2 BC (`bc_v2_large`, AdamW on `bc_v2_gen34_4k.bin` — `1,163,234` frames / `32.2 GB`)**:
  - Dropped `va_loss` from `3.690 → 3.3386` (Ep 8, `84.6%` 64-bin aim `2.1°`, `43.0%` move).
  - Zero-RL strength jumped `+216 Elo` vs `sniper` (`65.0%`) and `25%` vs `gen34` (40g probe).
- **Stage 2 v2 RL (`ppo_v2_large`, paused at `11.27M` steps / Update 524)**:
  - Climbed to **`47.5%` (`19-21-0`)** deterministic (40g probe at 5.3M steps) and peaked at **`52.8%`** rolling 200g stochastic `gen34_wr` (~7.3M steps), then plateaued in `38%–50%` through `11.3M` steps.

---

## Phase 3 — `RicochetBench`: NeonBench / Parameter-Golf Iterative Ablation Loop (2026-12-22)
Paused `ppo_v2_large` to systematically crush pretraining `val_loss` on the exact same `bc_v2_gen34_4k.bin` split (`1,105,073` train / `58,161` val across `259` disjoint trajectories; paired full-val SE = **`±0.022`**). All runs pinned to **GPU 1 (`CUDA_VISIBLE_DEVICES=1`)**, fixed 6-epoch budget.

### Batch 1 — Core Optimizer & Fusion (`ric001`–`ric005`)
- `ric001` (v2 AdamW control, `9.57M`): `va = 3.1497` (`Move 44.2%`, `Bin 83.6%`, `Ang 2.07°`).
- **`ric002` (+ NS5 Muon)**: **`3.0096` (`-0.1401`!)** — landslide win at identical params.
- **`ric003` (+ `6×6` Spatial & Scalar Cross-Attn)**: **`2.9915` (`-0.0181` vs `ric002`)** — broke `3.00`, `Move 46.9%`.
- **`ric004` (+ SwiGLU MLPs, param-matched)**: **`2.9928` (`-0.0168` vs `ric002`)** — fast & `Ang 1.91°`.
- `ric005` (Dual-Scale 2D Hydra CNN): `3.0336` (`+0.0240`) — **DROPPED**.

### Batch 2 — Winner Stacking, `4×4` Tokens & Exact `D2` Arena Symmetry (`ric002p`, `ric010`–`ric012`)
- `ric002p` (Polar Express Muon, PG PR #1787): `3.0385` (`+0.0457` vs NS5; also caught bf16 quintic blowup at `s=1.01 → 8.8e94`) — **DROPPED**.
- `ric010` (`6×6` Spatial + Scalar + SwiGLU): `2.9825` (`-0.0090` vs `ric003`).
- **`ric010_fast` (`4×4=16` Spatial + Scalar + SwiGLU, `65` tokens)**: **`2.9676`** — beat `6×6` AND **1.42× faster**!
- **`ric011` (`ric010_fast` + Exact 4-Fold `D2` Arena Symmetry `{id, flipX, flipY, rot180}`)**: **`2.5753` (`-0.3923` in one shot!! `-18.4σ`, improved on `93.8%` of val trajectories!)** — `Move 50.4%`, `Bin 89.3%`, `Ang 1.62°`, `Fire 97.6%`.
- `ric012` (Dropout + EMA + `softAim=0.6` + `mWD=0.03`): `softAim=0.6` added a `+0.60` hard-CE floor, masking a huge **EMA** win on Ep 1 (`+4.1%` Bin) and Ep 6 Move (`50.9%`).

### Batch 3 — EMA Isolation & Block Innovations (`ric013a`–`ric017`)
- **`ric013a` (`ric011` + Cosine EMA `0.998`)**: **`2.5531` (`-0.5966` total vs `ric001`, `-29σ`!)** — `-0.247` faster on Ep 1 (`2.9906`), `Bin 89.6%`, `Ang 1.60°`.
- **`ric016` (`ric013a` + Parallel Attn/MLP Residuals, PG PR #1529)**: **`2.5593`** (0.3σ tie) — **fastest Ep 1 (`2.9151`, `-0.075`)**, highest `Move 50.9%`, lowest `ValMSE 0.926`, `-6%` wall time.
- **Dropped**: Depth Recurrence ×2 (`ric014`, `2.5841`), Trunk/Val Dropout + mWD (`ric013b`, `2.6040`), NeonBench `neon046` QKV Intent Gate (`ric015`, `2.6314`), Soft-Conditioned Joint Action Heads (`ric017`, `2.6361`).

### Zero-RL Gameplay Verification (2,400 Games, 0 RL Steps!)
| Model | `ValLoss` | `vs gen34` (200g) | `vs sniper` (200g) | Gain vs `ric001` |
|---|---:|---:|---:|---|
| `ric001` (v2 AdamW) | `3.1497` | `13.5%` (`-323 Elo`) | `64.5%` (`+104 Elo`) | — |
| `ric002` (+ Muon) | `3.0096` | `25.5%` (`-186 Elo`) | `73.0%` (`+173 Elo`) | `+137 / +69 Elo` |
| `ric010_fast` (+ `4×4`+SwiGLU) | `2.9676` | `27.5%` (`-168 Elo`) | `79.5%` (`+235 Elo`) | `+154 / +132 Elo` |
| `ric013a` (+ `D2` + EMA) | `2.5531` | `27.8%` (`-166 Elo`) | `80.0%` (`+241 Elo`) | `+157 / +137 Elo` |
| **`ric016` (+ Parallel Resid)** | **`2.5593`** | **`30.0%` (`-147 Elo`)** | **`82.0%` (`+263 Elo`)** | **`+176 / +160 Elo`!** |

---

## Phase 4 — RicochetNet v3 (`v3_large`), Recursive Expert Iteration & Crushing `gen34` (2026-12-22)
- **Promoted `ric016` → `RicochetNet v3_large` (`9,604,110` params)** in `rl/models/net.py`.
- **Recursive Expert Iteration Dataset (`bc_v3_ppo2_wins.bin`)**:
  - Played `7,089` games of `ppo_v2_large/best.pt` vs `gen34` + league (`56.4%` WR, `7m 41s`), keeping **`650,000` winning RL frames** (`18.87 GB`).
  - Mixed with `1,105,073` balanced `gen34` frames (`1,722,573` train frames × 4 `D2` = `6.89M` effective frames), masking `value_head` MSE strictly to balanced games so the critic stayed calibrated.
- **Stage 1 `bc_v3_large` Pretraining (12 ep, NS5 Muon + `D2` + EMA `0.998`)**:
  - **Zero-RL `vs gen34`**: **`37.0%` (`74W-126L`, `-92.5 Elo`)** — **`+230 Elo`** over `ric001` and **`+55 Elo`** over `gen34`-only `ric016`, breaking the single-teacher BC ceiling before RL even started!
- **Stage 2 `ppo_v3_large` RL (GPU 1, C++ OpenMP 256 envs + `gen34` 1-in-3 hybrid league)**:
  - Passed `ppo_v2_large`'s all-time peak (`52.8%`) in just **`1.77M` steps (4× faster!)**.
  - Peaked at **`67.8%`** rolling 200g stochastic `gen34_wr` (`upd 474`, `11.65M` steps).
  - **2,000-Game Deterministic Multi-Block Benchmark (at `6.15M–6.64M` steps)**:
    - **`ppo_v3 BEST` (`upd 250`) vs `gen34`**: Block 1 `74.5%`, Block 2 `74.5%`, Block 3 `73.0%` → **Pooled `74.00% ± 1.79%` (`444W-156L`, `z = +13.40σ`, `+181.7 Elo`, `block_std = 0.9%`)!**
    - **`ppo_v3 LATEST` (`upd 270`) vs `gen34`**: **Pooled `69.67% ± 1.88%` (`415W-179L-6D`, `z = +10.48σ`, `+144.4 Elo`)!**
    - **Unseen Presets (`800g` zero-shot)**: `rush 94.0%`, `phantom 93.0%`, `sniper 89.5%`, `guardian 82.5%` → **`89.75%` combined**.
- **100-Game Zero-CPU Local Replay Pack (`replays/ppo_v3_vs_gen34_100g.html`)**:
  - Recorded 50 paired seeds (100 games) of `ppo_v3 BEST` vs `gen34` (`63W-36L-1D`, `WW=18, WD=1, WL=26, LD=0, LL=5`, `100/100` exact local engine parity) into a `5.04 MB` standalone HTML replay browser.
- **Zero-Shot Benchmark vs Heavy Classical Bots (`judy/bot2.js`, `judy/EMBER-II.js`) & Late-RL Drift Discovery**:
  - **`ppo_v3 BEST` (`upd 250`, `6.15M` steps) vs `judy/bot2.js` (`200g`, NEVER seen in RL!)**: **`148W-52L-0D = 74.0% ± 3.1%` (`z = +7.74σ`, `+181.7 Elo`)!**
  - **`ppo_v3 BEST` (`upd 250`) vs `judy/EMBER-II.js` (`200g`, unseen!)**: **`134W-66L-0D = 67.0% ± 3.3%` (`z = +5.11σ`, `+123.0 Elo`)!**
  - **`ppo_v3 LATEST` (`upd 730–740`, `18.2M` steps)**: `64.5%` (`+104 Elo`) vs `bot2.js`, `61.8%` (`+83 Elo`) vs `gen34` — **key RL lesson**: after `bc_kl` annealed to `0` at Update 366, late self-play drifted ~80–100 Elo below the `upd 250` peak. Keeping a small permanent KL/league anchor in v4 RL will prevent this drift.
  - Paused `ppo_v3_large` cleanly at `~18.2M` steps (`best.pt` & `latest.pt` preserved) to pivot to Judy's official `v2.2.0` rules.

---

## Phase 5 — Pivot to Latest Official Rules (`judy167/ricochet-arena` v2.2.0 `7f7d87e`) & Larger v4 Pretraining Experiments (2026-12-22, Next Up)
- **Huge Upstream Update Pulled (`a4f544d → 7f7d87e`, `v2.2.0`)**:
  - **128 KiB bot size limit REMOVED** (`8ff6bcb`) — full neural nets can now enter the official arena directly!
  - **Major Gameplay Rule Changes**:
    - All 3 Ults now cost **6 stacks** (was 5) with unified **20s cooldown** (was `10/25/30s`).
    - **Ice Ult reworked**: `iceArmorCap = 100` (was 50), regens `10%` max shield every 3s, 60% paralyze resist, and on armor break triggers **3s invulnerable Ice Stasis** (`iceStasis`, replacing shatter).
    - **Storm Ult reworked**: slower orbs (`42` vs `84`), min spawn gap `400px`, independent referee RNG, and **periodic Storm-Link beams every 2s** between active orbs!
    - **Fire Bomb**: `1.75×` dmg (was `2.0×`), larger `100px` blast radius (was `78px`).
    - **Chain Lightning**: `210px` range (`300px` on Storm skin, was `Infinity`).
- **Completed `v2.2.0` Infrastructure Prep**:
  - Updated `vendor/ricochet-arena` to `7f7d87e` and `rl/features/extract.js` for `v2.2.0` (`me.iceStasis`, `foe.iceStasis`, `ultStacks/6`, `ultCd/20`, `iceArmorHp/100`, `stormLinkPhase`; exact 7,248 floats & 100% `D2` symmetry).
  - Ported all `v2.2.0` rules (`iceStasis`, `iceArmorCap=100` + regen, `stormRng` + `linkStorm` beams, `ultCost=6`, `chainRange=210`, zero Turn-1 free stacks) into `rl/cpp/{engine,extract}.hpp` — **first-try bit-exact parity across 25 full games (`5,956` steps): `mismatches=0`, `max_phys_err=1.25e-12`, `max_obs_err=3.25e-17`!** Built & synced to `gpu-server`.
  - Collected fresh **`bc_v220_gen34_6k.bin`** (`6,000` `v2.2.0` games = `1,761,610` frames / `51.14 GB`, `348s`).
  - **Completed `RicochetBench v4` Batch 1 (`v4_001`–`v4_006`, 6 epochs each on `bc_v220_gen34_6k.bin`, GPU 1)**:
    - **`v4_005` (`16.63M`, `v4 XL` + `D2`-Invariant 2D Geometric Attention Bias `B_geo(|Δx|,|Δy|,dist)`)**: **`2.4640` (#1 Overall SOTA!)** — for just `+346` params, beat `v4_002` at every epoch (Ep 2–6), was the **only** model to keep `ValMSE < 1.0` (`0.990` vs `1.039`), and raised trunk `PR` (`32.6 → 35.3`).
    - **`v4_001` (`9.60M`, `v3_large` control)**: **`2.4740`** at **`180s/ep`** (**#1 Pareto speed winner**, `1.65×` faster than `16.6M`, `Move 51.2%`, `Bin 90.9%`, `Ang 1.54°`).
    - **Pure scaling flat**: `v4_002` (`16.6M`, `2.4702`) = noise (`-0.004`); `v4_003` (`27.8M`, `2.4843`) overfit earlier (`1.9×` slower).
    - **Dropped**: `v4_004` (V-Residual + 4-Query Cross-Attn Pool, `2.4971`) and `v4_006` (Sparse Top-2 MoE Trunk `29.7M`, `2.4944`).
  - **Completed `RicochetBench v4` Batch 2 — Strict Fixed-Wall-Clock (`600.0s` / model) Speed & Architecture Suite (`v4_b2_01`–`v4_b2_06`, GPU 1, 2026-12-23)**:
    - Switched primary ranking metric to **lowest `ValLoss` over wall-clock time** (`--max-seconds 600` pure training time, excluding validation) and added Warmup-Stable-Decay (`WSD`) LR schedule support to `rl/bench/run_ablation.py`.
    - **`v4_b2_04` (`9.61M`, Active-32 Token Pruned `49` toks vs `65` + GeoBias v2 + WSD)**: **`2.4964` (#1 Winner at `600s`!)** — cutting the 16 zero-padded entity slots sped up epoch time **`187s → 137s` (`1.36×` faster FOR FREE)**, delivered `7,150` steps (vs `5,431` control), and beat the `v4_b2_01` Cosine control (`2.5180`) by **`-0.0216`** (`-0.0378` vs unpruned `v4_b2_02` `2.5342`) on every single policy metric (`Move 50.4%`, `Bin 90.6%`, `Ang 1.57°`, `Fire 97.8%`).
    - **Cosine beat WSD + GeoBias v2 under `600s`**: `v4_b2_01` (`2.5180`, `PR=38.6`) beat `v4_b2_02` (`2.5342`, `PR=27.9`, `+9s/ep`) — `EMA=0.998` (~500-step lag) couldn't settle during WSD's short 180s tail decay, and per-layer `1/(0.1+d)` GeoBias v2 hurt `PR`. That means `v4_b2_04` won even while handicapped by WSD + GeoBias v2!
    - **Action-Query Transformer (`v4_b2_05`, `6.49M`, `[MOVE_Q, AIM_Q, VAL_Q]`)**: Hit **`#1 Move Accuracy 51.0%`** (`l_move=1.4347`, `Policy Loss 2.0359`, Ep 1 `47.0%` vs `45.4%`), matching 6-epoch 1,080s `v4_001` in just `600s` — only penalized on total `ValLoss` (`2.5441`) because its dedicated `VAL_Q` token overfit `ValMSE` (`1.016`, `PR=13.3`).
    - **Wide-Shallow Turbo (`v4_b2_06`, `5.71M`, `2L d=320`, `49` toks, `mLR=0.03`)**: Ran **`1.85×` faster (`96s/ep`, `10,197` steps in `600s`)**, beating control on every policy metric (`Move 50.6%`, `Bin 90.4%`, `Ang 1.59°`, `Fire 97.8%`, `Policy Loss 2.0361`), held back only by `ValMSE` overfitting (`0.978`) after 6.24 epochs.
    - **Universal `ValMSE` Overfit Discovery**: Across all 6 models, `ValMSE` bottomed at **Ep 1 (`0.790–0.805`)** and rose monotonically (`0.89 → 1.016`) as models memorized the `6,000` distinct game outcomes — penalizing faster architectures on total `ValLoss` even when their policy loss is much lower.
  - **Completed `RicochetBench v4` Batch 3 — Winner Stacking, Policy-Only Queries & Systems Speedup (`v4_b3_01`–`v4_b3_06`, `600.0s` each, GPU 1, 2026-12-23)**:
    - Built zero-sync systems speedup stack (`torch.compile` + `F.scaled_dot_product_attention` + 8-thread pinned-memory async CUDA-stream prefetcher + branchless GPU `D2SymmetryAug` + `torch._foreach` EMA + fused CUDA AdamW; verified `0.00e+00` numerical parity).
    - **`v4_b3_05` (`9.60M`, Active-32 + Cosine + `compile`/SDPA/prefetch, `bs=1024`)**: **`2.4542` (#1 ALL-TIME SOTA!)** — cut epoch time **`135s → 60s` (`2.25×` free speedup, `3.0×` vs `v4_001`)**, ran `16,197` steps (~10 epochs in `600s`), beat 1,789s `16.6M` `v4_005` (`2.4640`), and hit `PolLoss 1.8992` / `Move 52.3%` / `Bin 91.5%` / `Ang 1.50°` / `Fire 98.1%` / `PR 31.5`.
    - **`v4_b3_06` (`9.87M`, Policy-Only `[MOVE_Q,AIM_Q]` + `bs=2048` + `mLR=0.03` + `compile`/SDPA/prefetch)**: **`PolLoss 1.8664` (#1 POLICY SOTA!)** — `43.7s/ep` (`4.1×` faster than `v4_001`), **`Move 53.0%`, `Bin 91.8%`, `Ang 1.44°`, `Fire 98.0%`**; total `ValLoss` (`2.5236`) held back solely by `ValMSE` memorization (`1.300`) & trunk `PR` collapse (`3.2`) because `act_q` bypassed the trunk leaving `h` dedicated to `value_head`.
    - **`v4_b3_04` (`5.78M`, `3L d=256` + sleek `2L 384` trunk, uncompiled)**: **`2.4983`** (`PolLoss 1.9968`, `99s/ep`, `PR 36.9`) — beat uncompiled `9.60M` `v4_b3_01` (`2.5085`) on every metric with 40% fewer params.
    - **Dropped**: `v4_b3_02` (`GeoBias v1`, `2.5285`, `+10s/ep` overhead at `9.6M`).
  - **Completed `RicochetBench v4` Batch 4 — Detached Value Probe, Zero-Init Queries, Depth & `6×6` Spatial (`v4_b4_01`–`v4_b4_06`, `600.0s` each, ALL `compile + SDPA + prefetch`, `bs=2048`, `mLR=0.03`, GPU 1, 2026-12-23)**:
    - **Detached Value Probe (`v4_b4_01 → v4_b4_06`)**: **`2.4829 → 2.3155` (`-0.1674` ValLoss)** AND **`PolLoss 1.8969 → 1.8460` (`-0.0509`)** — stopping `value_head` memorization gradients freed 100% of the trunk for policy (`PR 39.9`, `ValMSE` frozen flat at `0.939`).
    - **`v4_b4_02` (`9.87M`, Active-32 + Zero-Init `[MOVE_Q, AIM_Q]` + `val_detach`)**: **`2.2775` (#1 ALL-TIME SOTA!)**, **`PolLoss 1.8024`**, **`Move 53.5%`, `Bin 92.3%`, `Ang 1.36°`, `PR 35.4`, `42s/ep`** (`-0.2405` ValLoss & `-0.2691` PolLoss vs `600s` Batch 2 control `v4_b2_01`!).
    - **`v4_b4_03` (`5.98M`, `3L d=256` + `2L 384` trunk + Zero-Init `[MOVE_Q, AIM_Q]` + `val_detach`)**: **`2.2863`**, **`PolLoss 1.8089`**, **`28.9s/ep` (`6.2×` faster than `v4_001`)**, **`#1 Bin 92.6%`, `#1 Ang 1.34°`, `Fire 98.2%`** with 40% fewer params.
    - **Dropped**: `v4_b4_05` (`6×6` spatial tokens, `2.3232`, `PR 21.3`); `v4_b4_04` (`6L d=256`, `2.3043`, slower at `56s/ep`).
  - **Completed `RicochetBench v4` Batch 5 — Final Arch & Hparam Polish (`v4_b5_01`–`v4_b5_06`, `600.0s` each, GPU 1, 2026-12-23)**:
    - **`v4_b5_06` (`10.00M`, `v4_b4_02` + Zero-Init Scalar FiLM `s_feat → γ, β` on all 51 toks)**: **`2.2444` (#1 ALL-TIME SOTA — PROMOTED AS `RicochetNet v4_large`!)** — `-0.0331` ValLoss / `-0.0351` PolLoss (`1.7673`) over `v4_b4_02` for just `+131k` params and `+1s/ep` (`43s/ep`), setting all-time records across every head (`Move 53.6%`, `Bin 92.7%`, `Ang 1.35°`, `Fire 98.3%`, `PR 30.3`).
    - Confirmed `bs=2048 + mLR=0.03 + ema=0.998 + mWD=0.01` decisively beats `bs=1024/mLR=0.02` (`2.3280`) and `ema=0.995/mLR=0.04` (`2.3171`), and 2 queries `[MOVE_Q, AIM_Q]` beat 4 queries (`2.3006`).
    - **Promoted `v4_b5_06` → `RicochetNet v4_large` (`10.00M`)** in `rl/models/net.py` and launched Stage 1 `v2.2.0` Recursive Expert Iteration (`bc_v220_ppov3_wins.bin` + `bc_v220_gen34_6k.bin` → `bc_v4_large`) on GPU 1!
  2. Promote the winning v4 architecture into `rl/models/net.py` + `rl/eval/export_js.py`, collect **`~1M` winning `ppo_v3_large/best.pt` frames under `v2.2.0`** (`bc_v220_ppov3_wins.bin`), and pretrain on the full `~2.7M`-frame recursive `v2.2.0` mix.
  3. Launch Stage 2 `v2.2.0` RL (`ppo_v4`) on our verified bit-exact `v2.2.0` C++ OpenMP engine (with small permanent KL + diverse-league anchor to prevent late-RL drift!).
