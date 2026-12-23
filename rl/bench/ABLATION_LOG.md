# RicochetBench — Master Ablation Log

Fixed benchmark dataset: `rl/data/bc_v2_gen34_4k.bin` (`1,105,073` train / `58,161` val, contiguous tail split, seed `42`).
Metric: **Canonical Hard Validation Loss** (lower is better) + per-head accuracies (`Move%`, `Bin%`, `Ang°`, `Fire%`, `ValMSE`) + Trunk Participation Ratio (`PR`).

---

## Batch 1 — 6-Epoch Fixed-Budget Ablations (GPU 1, `bfloat16`, `batch=1024`)

| ID | Description | Opt | Params | Best Val Loss | Δ vs `ric001` | Δ vs `ric002` | Move% | Bin% | Ang° | Fire% | ValMSE | Time | Verdict |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `ric001` | v2 Baseline (`ReLU²`, GatedAttn) | `adamw` | 9.57M | `3.1497` (Ep 4) | `0.0000` | `+0.1401` | 44.2% | 83.6% | 2.07° | 96.7% | 1.078 | 406s | Control |
| **`ric002`** | **`ric001` + Muon (NS5 on 2D weights)** | `muon` | 9.57M | **`3.0096`** (Ep 5) | **`-0.1401`** | `0.0000` | 46.3% | **86.8%** | 1.93° | **97.1%** | 1.155 | 456s | **BIG KEEP** |
| **`ric003`** | **Spatial (`6×6=36`) + Scalar Cross-Attn** | `muon` | 9.67M | **`2.9915`** (Ep 5) | **`-0.1582`** | **`-0.0181`** | **46.9%** | 86.2% | 1.92° | 97.0% | 1.144 | 875s | **KEEP (New SOTA)** |
| **`ric004`** | **SwiGLU MLPs (param-matched)** | `muon` | 9.51M | **`2.9928`** (Ep 4) | **`-0.1569`** | **`-0.0168`** | 46.5% | 86.0% | **1.91°** | 97.0% | 1.151 | 501s | **KEEP (Best/FLOP)** |
| `ric005` | Dual-Scale 2D Hydra CNN (`k=3 + dil-k=5`) | `muon` | 9.48M | `3.0336` (Ep 4) | `-0.1161` | `+0.0240` | 45.8% | 85.7% | 1.95° | 97.0% | 1.164 | 472s | **DROP** |

### Batch 1 Key Diagnostics
1. **Muon is a massive win (`-0.1401` val loss)** at identical parameter count (`9.57M`) and only `+12%` wall time (`456s` vs `406s`): Move `+2.1%`, 64-bin Aim `+3.2%`, Angle `2.07° → 1.93°`, Fire `96.7% → 97.1%`.
2. **Spatial+Scalar Cross-Attention (`ric003`, `-0.0181`)** and **SwiGLU (`ric004`, `-0.0168`)** both broke the `3.00` barrier independently — and they are completely orthogonal, so stacking them is Batch 2's #1 priority! Note `ric003` (`86` tokens) nearly doubled compute time (`875s` vs `456s`), so we should also test a faster `4×4=16` spatial token grid (`66` tokens) for CPU latency efficiency.
3. **Hydra CNN (`ric005`, `+0.0240`)** regressed — drop dilated gated convs, keep the standard residual 2D conv encoder.
4. **Generalization / Value-Head Overfitting Bottleneck**: Every model hit a wide train-val gap by Ep 5–6 (`tr=1.7` vs `va=3.0`, and `ValMSE` rose from `0.95 → 1.15–1.20`, worse than predicting `0.0`!). That alone adds `+0.10` to `va_loss`. Next priorities: **stack winners (`ric003+ric004`)**, test **Batch 2 blocks (`ric006/007/008`, `muon_polar`, circular soft aim)**, **regularization (EMA, dropout/wd, value-head dropout)**, **exact `D2` 4-fold arena symmetry augmentation (`id, flipX, flipY, rot180`)**, and **recursive dataset expansion (`ppo_v2_large/best.pt` + `gen34`, 16k+ games)**!

---

## Batch 2 — Stacking Winners, Fast `4×4` Tokens, Exact `D2` Symmetry & Regularization (GPU 1, 6 epochs, `batch=1024`)

| ID | Description | Opt | Params | Best Val Loss | Δ vs `ric001` | Δ vs prev best | Move% | Bin% | Ang° | Fire% | ValMSE | Time | Verdict |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `ric002p` | `ric004` (SwiGLU) + Polar Express Muon | `muon_polar` | 9.51M | `3.0385` (Ep 4) | `-0.1112` | `+0.0457` vs `ric004` | 46.5% | 85.6% | 1.95° | 97.0% | 1.214 | 530s | **DROP** (overfits harder than NS5) |
| **`ric010`** | **Batch 1 Stack: Spatial (`6×6`) + Scalar + SwiGLU** | `muon` | 9.61M | **`2.9825`** (Ep 5) | `-0.1672` | `-0.0090` vs `ric003` | 47.3% | 86.5% | 1.87° | 97.1% | 1.160 | 920s | **KEEP** (stacks cleanly!) |
| **`ric010_fast`** | **Fast Spatial (`4×4=16`) + Scalar + SwiGLU** (`65` toks) | `muon` | 9.60M | **`2.9676`** (Ep 5) | `-0.1821` | **`-0.0149`** vs `ric010` | 47.5% | 86.4% | 1.94° | 97.2% | 1.161 | 646s | **BIG KEEP** (better & **1.42× faster**!) |
| **`ric011`** | **`ric010_fast` + Exact `D2` 4-Fold Arena Symmetry** | `muon` | 9.60M | **`2.5753`** (Ep 6*) | **`-0.5744`** | **`-0.3923`** vs `ric010_fast` | **50.4%** | **89.3%** | **1.62°** | **97.6%** | **0.975** | 672s | **MASSIVE SOTA** (*still falling at Ep 6!) |
| `ric012` | `ric011` + Dropout (`0.10/0.25`) + EMA `0.998` + `softAim=0.6` + `mWD=0.03` | `muon` | 9.60M | `3.1437` (Ep 6) | `-0.0060` | `+0.5684` (softAim CE floor!) | **50.9%** | 88.3% | 1.67° | 97.5% | 1.018 | 693s | **SPLIT!** (Drop `softAim`; keep **EMA** — Ep 1 jumped `+1.4%` Move / `+4.1%` Bin & Ep 6 hit **50.9%** Move!) |

### Batch 2 Key Diagnostics
1. **Exact `D2` 4-Fold Arena Symmetry (`ric011`) is a NUCLEAR BREAKTHROUGH (`-0.3923` val loss in 6 epochs, `-0.5744` total vs `ric001`!)**:
   - Move accuracy shattered 50% (`44.2% → 50.4%`), 64-bin aim hit **`89.3%`** (`1.62°`!), fire hit **`97.6%`**, and `ValMSE` dropped from `1.16 → 0.717` (Ep 1) / `0.975` (Ep 6).
   - Zero overhead (`672s` vs `646s`), zero extra disk space, and still dropping sharply at Epoch 6!
2. **Fast `4×4` Spatial Tokens (`ric010_fast`) strictly dominates `6×6` (`ric010`)**: `-0.0149` better val loss (`2.9676` vs `2.9825`), better Move (`47.5%`), AND **1.42× faster** (`646s` vs `920s`, much better for CPU inference too!).
3. **Polar Express Muon (`ric002p`) dropped (`+0.0457`)**: Standard NS5 Muon generalizes cleanly better and is faster.
4. **EMA hidden gem inside `ric012`**: `softAim=0.6` added a `+0.60` entropy floor on hard-CE evaluation, masking the fact that `ric012` crushed `ric011` on **Ep 1 (`Move 43.4% vs 42.0%`, `Bin 83.4% vs 79.3%`, `Ang 2.06° vs 2.39°`)** AND beat `ric011` on **Ep 6 Move (`50.9%` vs `50.4%`)**! Batch 3 must immediately isolate **EMA (`0.998`)** and **Dropout/WD** with **hard CE (`sigma=0`)**, plus test Batch 3 architecture blocks (`Depth Recurrence ×2`, `neon046 QKV Intent Gate`, `Parallel Residuals`) and **12-epoch scaling** on the `ric011` (`4×4 Spatial + Scalar + SwiGLU + Muon + D2`) base!

---

## Batch 3 — EMA Isolation, Regularization & Block Innovations on `ric011` (`4×4+SwiGLU+D2`) Base (GPU 1, 6 epochs, `batch=1024`)

*Paired full-val SE = `±0.022` (259 disjoint trajectories).*

| ID | Description | Opt | Params | Ep 1 Val | Best Val Loss | Δ vs `ric013a` | Move% | Bin% | Ang° | Fire% | ValMSE | Time | Verdict |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`ric013a`** | **`ric011` + Cosine EMA (`0.998`) only** | `muon` | 9.60M | `2.9906` | **`2.5531`** (Ep 6) | `0.0000` | 50.7% | **89.6%** | **1.60°** | **97.6%** | 0.951 | 722s | **NEW SOTA (KEEP)** (`-0.5966` vs `ric001`!) |
| **`ric016`** | **`ric013a` + Parallel Attn/MLP Residuals (PG PR #1529)** | `muon` | 9.60M | **`2.9151`** | **`2.5593`** (Ep 6) | `+0.0062` (tie, 0.3σ) | **50.9%** | 89.4% | 1.63° | 97.4% | **0.926** | **678s** | **KEEP/TIE** (fastest Ep 1–5, best Move & ValMSE, `-6%` wall time!) |
| `ric014` | `ric013a` + Depth Recurrence ×2 (PG PR #1394) | `muon` | 9.60M | `2.9968` | `2.5841` (Ep 6) | `+0.0310` | **50.9%** | 89.1% | 1.66° | 97.4% | 0.962 | 799s | **DROP** (slower & `+1.4σ` worse) |
| `ric013b` | `ric013a` + Trunk/Val Dropout (`0.05/0.25`) + `mWD=0.03` | `muon` | 9.60M | `3.0368` | `2.6040` (Ep 6) | `+0.0509` | 50.0% | 89.1% | 1.66° | 97.4% | 0.930 | 699s | **DROP** (hurts policy heads) |
| `ric015` | `ric013a` + NeonBench `neon046` QKV Intent Gate | `muon` | 9.60M | `3.0601` | `2.6314` (Ep 6) | `+0.0783` | 49.7% | 88.9% | 1.67° | 97.2% | 0.947 | 703s | **DROP** (standard `proj` gate clearly better) |
| `ric017` | `ric013a` + Soft-Conditioned Joint Action Heads | `muon` | 9.65M | `2.9921` | `2.6361` (Ep 6) | `+0.0830` | 50.2% | 89.0% | 1.69° | 97.4% | 0.995 | 706s | **DROP** (overfits `ValMSE=0.995`) |

### Summary of Proven v3 Architecture Stack (`3.1497 → 2.5531`, **`-0.5966`**, `-29σ`)
- **Keep**: NS5 Muon (`-0.140`) + Fast `4×4=16` Spatial & Scalar Cross-Attention (`-0.024`, `1.42×` faster) + SwiGLU MLPs (`-0.017`) + Exact 4-Fold `D2` Arena Symmetry (`-0.392`) + Cosine EMA `0.998` (`-0.022`, `-0.247` at Ep 1) + **Parallel Attn/MLP Residuals (`ric016`)** (fastest Ep 1–5, best Move `50.9%`, best `ValMSE` `0.926`, `-6%` wall time, and #1 in live zero-RL gameplay!).
- **Drop**: Hydra CNN, Polar Express Muon, Circular Soft Aim, Depth Recurrence ×2, Trunk Dropout, QKV Intent Gate, Joint Action Heads.

### Zero-RL Gameplay Verification (2,400 games on GPU 1, 200g vs `gen34` + 200g vs `sniper` each, 0 RL steps!)

| ID | `ValLoss` | `vs gen34` (200g) | Elo vs `gen34` | `vs sniper` (200g) | Elo vs `sniper` | Gain vs `ric001` |
|---|---:|---:|---:|---:|---:|---|
| `ric001` (v2 AdamW) | `3.1497` | `13.5%` (±2.4%) | `-323` | `64.5%` (±3.4%) | `+104` | — |
| `ric002` (+ Muon NS5) | `3.0096` | `25.5%` (±3.1%) | `-186` | `73.0%` (±3.1%) | `+173` | `+137` / `+69` Elo |
| `ric010_fast` (+ `4×4` Spatial + Scalar + SwiGLU) | `2.9676` | `27.5%` (±3.2%) | `-168` | `79.5%` (±2.9%) | `+235` | `+154` / `+132` Elo |
| `ric011` (+ Exact `D2` Symmetry) | `2.5753` | `25.2%` (±3.1%) | `-189` | `80.5%` (±2.8%) | `+246` | `+134` / `+143` Elo |
| `ric013a` (+ Cosine EMA `0.998`) | `2.5531` | `27.8%` (±3.2%) | `-166` | `80.0%` (±2.8%) | `+241` | `+157` / `+137` Elo |
| **`ric016` (+ Parallel Residuals, PG PR #1529)** | **`2.5593`** | **`30.0%`** (±3.2%) | **`-147`** | **`82.0%`** (±2.7%) | **`+263`** | **`+176` vs gen34 / `+160` vs sniper!** |

---

## Stage 1 Production Pretraining — `bc_v3_large` (Recursive Expert Iteration, GPU 1)

- **Architecture**: `RicochetNet v3_large` (`9,604,110` params: `4×4` Spatial + Scalar Cross-Attn + SwiGLU + Parallel Attn/MLP Residuals).
- **Recursive Dataset**: `1,105,073` balanced `gen34` train frames (`bc_v2_gen34_4k.bin`) + `617,500` winning RL frames from `ppo_v2_large/best.pt` (`bc_v3_ppo2_wins.bin`, `3,978` wins / `7,089` games = `56.4%` league WR) = **`1,722,573` train frames** (`×4 D2` = `6.89M` effective frames). Value head MSE masked strictly to balanced games (`val_mse = 0.702` at Ep 1, `0.935` at Ep 6).
- **Training**: 12 epochs, NS5 Muon (`0.02`) + AdamW (`8e-4`) + Exact `D2` Symmetry + Cosine EMA (`0.998`); best checkpoint at Ep 6 (`sel_loss=2.6957`, `gen34_va=2.7472`, `rl_va=2.6184`, `rl_move=65.3%`).
- **Zero-RL Gameplay Verification (400 games, 0 RL steps)**:
  - **`vs gen34` (`bot.js`)**: **`74W-126L-0D = 37.0%` (`±3.4%`, `-92.5 Elo`)** — **`+230 Elo` over `ric001` (`13.5%`)** and **`+55 Elo` over `gen34`-only `ric016` (`30.0%`)**, breaking the single-teacher BC ceiling before RL even starts!
  - **`vs sniper`**: **`142W-58L-0D = 71.0%` (`±3.2%`, `+155.5 Elo`)**.
- **Stage 2 RL (`ppo_v3_large`)**: Launched on GPU 1 (`CUDA_VISIBLE_DEVICES=1`, C++ OpenMP 256 envs + `gen34` hybrid league 1-in-3 updates, 40M steps).
  - **2,000-Game Deterministic Multi-Block Evaluation (at `6.15M–6.64M` steps, 3 disjoint 200g blocks each)**:
    - **`ppo_v3 BEST` (`upd 250`, `6.15M` steps) vs `gen34` (`bot.js`)**: Block 1 `74.5%`, Block 2 `74.5%`, Block 3 `73.0%` → **POOLED `444W-156L-0D = 74.00% ± 1.79%`** (`95% CI [70.5%, 77.5%]`, **`z = +13.40σ`**, **`+181.7 Elo`**, `block_std = 0.9%`).
    - **`ppo_v3 LATEST` (`upd 270`, `6.64M` steps) vs `gen34` (`bot.js`)**: Block 1 `73.5%`, Block 2 `70.5%`, Block 3 `65.0%` → **POOLED `415W-179L-6D = 69.67% ± 1.88%`** (`95% CI [66.0%, 73.3%]`, **`z = +10.48σ`**, **`+144.4 Elo`**, `block_std = 4.3%`).
    - **Preset Generalization Gate (`ppo_v3 BEST`, 800g, zero RL exposure to presets)**: `guardian 82.5%`, `phantom 93.0%`, `rush 94.0%`, `sniper 89.5%` → **`89.75%` combined** (`718W-82L-0D`).
    - **Unseen Heavy Classicals (`200g` each)**: **`judy/bot2.js` `74.0%` (`+181.7 Elo`, `z=+7.74σ`)**, **`judy/EMBER-II.js` `67.0%` (`+123.0 Elo`, `z=+5.11σ`)**.

---

## RicochetBench v4 — Scaling & Geometric/MoE Ablations on `v2.2.0` (`7f7d87e`, 6,000 games = `1,761,610` frames, GPU 1, NS5 Muon + `D2` + EMA `0.998`)

| ID | Description | Params | Sec/Ep | Total Time | Best Val Loss | Val @ ~1080s | Move% | Bin% | Ang° | Fire% | ValMSE | Verdict |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`v4_005`** | **`v4 XL` + `D2`-Invariant 2D Geometric Attention Bias `B_geo(\|Δx\|, \|Δy\|, dist)`** | **`16.63M`** (+346p) | `298s` | `1789s` | **`2.4640`** (Ep 6) | `2.5033` (Ep 4) | 51.3% | 90.7% | 1.55° | 97.8% | **`0.990`** | **#1 OVERALL SOTA (KEEP `geo_bias`, port to 9.6M!)** |
| `v4_002` | `v4 XL` (`d=320`, 6L U-Net, `trunk=640`) | 16.63M | `290s` | `1740s` | `2.4702` (Ep 6) | `2.5138` (Ep 4) | 51.4% | **91.1%** | **1.54°** | **97.9%** | 1.039 | Control XL (pure scale = noise `-0.004`, 1.6× slower) |
| **`v4_001`** | **Control (`v3_large`: `4×4` + Scalar + SwiGLU + Parallel)** | **9.60M** | **`180s`** | **`1083s`** | **`2.4740`** (Ep 6) | **`2.4740`** | 51.2% | 90.9% | **1.54°** | **97.9%** | 1.017 | **PARETO SPEED WINNER (`1.65×` faster)** |
| `v4_003` | `v4 MEGA` (`d=384`, 6L U-Net, `trunk=768 × 6`) | 27.81M | `339s` | `2032s` | `2.4843` (Ep 5) | `2.5537` (Ep 3) | 51.4% | 90.9% | 1.55° | 97.8% | 1.039 | **DROP** (overfits earlier & 1.9× slower) |
| `v4_006` | `v4 XL` + Sparse Top-2 MoE Trunk (4 SwiGLU Experts) | 29.67M | `323s` | `1937s` | `2.4944` (Ep 6) | `2.5324` (Ep 4) | **51.5%** | 90.6% | 1.58° | 97.8% | 1.038 | **DROP** (`+0.024` worse than `v4_002`) |
| `v4_004` | `v4 XL` + V-Residual (`v_mix`) + 4-Query Cross-Attn Pool | 17.27M | `305s` | `1828s` | `2.4971` (Ep 6) | `2.5313` (Ep 4) | 51.4% | 90.6% | 1.56° | **97.9%** | 1.032 | **DROP** (`+0.027` worse than `v4_002`) |

### RicochetBench v4 Batch 1 Key Diagnostics
1. **Pure scaling (`9.6M → 16.6M → 27.8M`) saturates at `9.6M`**: `v4_002` (`-0.004`, 1.6× slower) and `v4_003` (`+0.010`, 1.9× slower) show `9.6M` is compute-optimal on 6k games.
2. **`D2`-Invariant 2D Geometric Attention Bias (`v4_005`) is a clean architectural win**: For just **+346 params** and `+2.7%` runtime, it beat `v4_002` at **every epoch (Ep 2–6)**, set the #1 `ValLoss` (`2.4640`), was the **only** model to keep `ValMSE < 1.0` (`0.990` vs `1.039`), and raised trunk `PR` (`32.6 → 35.3`).
3. **V-Residual + Cross-Attn Pool (`v4_004`) & Sparse Top-2 MoE (`v4_006`) dropped**: Both regressed `+0.024–0.027` vs `v4_002`.
4. **Clear Next Move**: Switch to strict fixed-wall-clock benchmarking (`600s` pure training time per model) to maximize ValLoss drop over time.

---

## RicochetBench v4 Batch 2 — Fixed Wall-Clock Time (`600.0s` / model) Speed & Architecture Suite (`v2.2.0`, `bc_v220_gen34_6k.bin`, GPU 1, NS5 Muon + `D2` + EMA `0.998`)

All 6 runs stopped at **exact `600.0s` pure training time** (excluding validation overhead), so faster architectures automatically took more steps and epochs. `Policy Loss = ValLoss − 0.5 × ValMSE` isolates action imitation from game-outcome memorization.

| ID | Description | Params | Tokens | Sched | Sec/Ep | Steps @ 600s | **ValLoss** | **Policy Loss** | Move% | Bin% | Ang° | Fire% | ValMSE | PR | Verdict |
|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`v4_b2_04`** 🏆 | **Active-32 Token Pruned (`9.61M`) + GeoBias v2** | `9.61M` | **49** | WSD | **`137s`** | `7,150` | **`2.4964`** | **`2.0278`** | `50.4%` | **`90.6%`** | **`1.57°`** | **`97.8%`** | `0.937` | `27.9` | **#1 WINNER (`-0.0216` vs ctrl, `-0.0378` vs `b2_02`, `1.36×` faster FOR FREE!)** |
| `v4_b2_01` | Control (`v4_001`: `4×4` + Scalar + SwiGLU + Parallel) | `9.60M` | 65 | Cosine | `178s` | `5,431` | `2.5180` | `2.0715` | `50.0%` | `90.2%` | `1.61°` | `97.7%` | `0.893` | `38.6` | Control (`600s` baseline) |
| `v4_b2_06` | **Wide-Shallow Turbo** (`2L d=320`, `2L 384` trunk, `mLR=0.03`) | **`5.71M`** | **49** | WSD | **`96s`** | **`10,197`** | `2.5249` | `2.0361` | `50.6%` | `90.4%` | `1.59°` | **`97.8%`** | `0.978` | `28.0` | **SPEED GEM (`1.85×` faster, beats ctrl on all policy heads; hurt only by `ValMSE` overfit)** |
| `v4_b2_03` | Turbo Compact (`d=192 4L`, `trunk=384×3`, `cnn=32`) + GeoBias v2 | **`5.11M`** | 65 | WSD | `144s` | `6,816` | `2.5298` | `2.0685` | `50.2%` | `90.2%` | `1.62°` | `97.7%` | `0.923` | `30.9` | Neutral (`Active-32` beats width shrinking at same speed) |
| `v4_b2_02` | `9.61M` `v4_001` + Per-Layer GeoBias v2 (`\|Δx\|,\|Δy\|,d,1/(0.1+d)`) | `9.61M` | 65 | WSD | `187s` | `5,258` | `2.5342` | `2.0888` | `49.8%` | `90.2%` | `1.62°` | `97.7%` | **`0.891`** | `27.9` | **DROP WSD & GeoBias v2** (`+0.0162` worse than Cosine ctrl, `-10.7` PR, `+9s/ep`) |
| `v4_b2_05` | **Action-Query Transformer** (`[MOVE_Q,AIM_Q,VAL_Q]`, `2L 384` trunk) | `6.49M` | **52** | WSD | `141s` | `6,968` | `2.5441` | `2.0359` | **`51.0%`** | `90.4%` | `1.58°` | `97.7%` | `1.016` | `13.3` | **KEEP POLICY QUERIES (`#1 Move 51.0%`, `l_move=1.4347`), DROP `VAL_Q`!** |

### RicochetBench v4 Batch 2 Key Diagnostics
1. **Active-32 Token Pruning (`65 → 49` tokens) is an unconditional free win**: Comparing `v4_b2_04` vs `v4_b2_02` (identical `9.61M` params, identical WSD + GeoBias v2), dropping the 16 mostly-empty entity slots cut epoch time **`187s → 137s` (`1.36×` faster)**, added `+36%` steps, and dropped `ValLoss` by **`-0.0378`** (`2.5342 → 2.4964`).
2. **Cosine beats WSD + Per-Layer GeoBias v2 at `600s`**: `v4_b2_01` (Cosine, no GeoBias v2) beat `v4_b2_02` by **`-0.0162`** with much higher trunk rank (`PR 38.6` vs `27.9`). Holding peak LR until `t=420s` prevented `EMA=0.998` (~500-step lag) from settling during the 180s tail decay, while `1/(0.1+d)` + per-layer projections added `9s/ep`. Thus **`v4_b2_04` won even while handicapped by WSD + GeoBias v2**.
3. **Action Queries (`v4_b2_05`) unlocked the best `Move%` (`51.0%`, `l_move=1.4347`) in `600s`** (Ep 1 alone hit `47.0%` vs `45.4%` control!), at `6.49M` params — but its dedicated `VAL_Q` token collapsed `PR` (`13.3`) and overfit `ValMSE` (`1.016`, adding `+0.062` to total `ValLoss`). Dropping `VAL_Q` (keeping `[MOVE_Q, AIM_Q]` only) isolates the clean policy gain.
4. **Universal `ValMSE` memorization**: Across all 6 models, `ValMSE` bottomed at Ep 1 (`0.790–0.805`) and monotonically climbed (`0.89–1.016`) as faster models did more epochs over the same `6,000` game outcomes. Always track **Policy Loss** alongside total `ValLoss` when ranking fast pretrainers!

---

## RicochetBench v4 Batch 3 — Winner Stacking, Policy-Only Queries & Systems Speedup (`600.0s` / model, `v2.2.0`, GPU 1, Cosine + NS5 Muon + `D2` + EMA `0.998`)

All 6 runs stopped at **exact `600.0s` pure training time** (compile warmup & validation excluded and logged separately).

| ID | Description | Params | Toks | Sec/Ep | Steps @ 600s | **ValLoss** | **PolLoss** | Move% | Bin% | Ang° | Fire% | ValMSE | PR | Verdict |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`v4_b3_05`** 🏆 | **`v4_b3_01` + `torch.compile` + SDPA + async prefetch** (`bs=1024`) | `9.60M` | `49` | **`60s`** | **`16,197`** | **`2.4542`** | `1.9032` (`1.8992` Ep 10) | `52.1%` (`52.3%`) | `91.5%` | `1.51°` (`1.50°`) | **`98.1%`** | `1.102` | `31.5` | **NEW ALL-TIME SOTA** (`2.25×` free speedup vs `b3_01`, beats 1,789s `16.6M` `v4_005` in `600s`!) |
| **`v4_b3_06`** 🔥 | **`v4_b3_03` (`[MOVE_Q,AIM_Q]`) + `bs=2048` + `mLR=0.03` + `compile`/SDPA/prefetch** | `9.87M` | `51` | **`44s`** | `11,200` | `2.5236` | **`1.8734`** (`1.8664` Ep 14) | **`52.9%` (`53.0%`)** | **`91.7%` (`91.8%`)** | **`1.44°`** | `98.0%` | `1.300` | `3.2` | **#1 POLICY SOTA** (`4.1×` faster than `v4_001`; total hurt only by `ValMSE` trunk collapse!) |
| **`v4_b3_04`** ⚡ | **Wide-Shallow `3L d=256` + sleek `2L 384` trunk** (uncompiled) | **`5.78M`** | `49` | `99s` | `9,877` | **`2.4983`** | `1.9968` | `50.9%` | `90.7%` | `1.57°` | `97.9%` | `1.003` | `36.9` | **PARETO GEM** (beats uncompiled `9.60M` `b3_01` on every metric w/ 40% fewer params) |
| `v4_b3_01` | Clean Active-32 (`49` toks) + Cosine (uncompiled) | `9.60M` | `49` | `135s` | `7,268` | `2.5085` | `2.0373` | `50.6%` | `90.4%` | `1.60°` | `97.7%` | `0.942` | `34.1` | Control (`600s` uncompiled) |
| `v4_b3_02` | `v4_b3_01` + Shared `GeoBias v1` (from `v4_005`) | `9.60M` | `49` | `145s` | `6,886` | `2.5285` | `2.0611` | `50.3%` | `90.2%` | `1.60°` | `97.7%` | **`0.935`** | **`37.6`** | **DROP** (slower & worse than clean Active-32 at `9.6M`) |
| `v4_b3_03` | `v4_b3_01` + Policy-Only `[MOVE_Q,AIM_Q]` + `val_dropout=0.20` (uncompiled) | `9.87M` | `51` | `142s` | `6,851` | `2.5424` | `2.0024` (`1.9974` Ep 5) | `50.9%` (`51.0%`) | `90.7%` | `1.55°` (`1.54°`) | `97.8%` | `1.080` | `8.9` | **KEEP POLICY QUERIES** (`-0.040` PolLoss vs `b3_01`; fix trunk collapse in Batch 4!) |

### RicochetBench v4 Batch 3 Key Diagnostics
1. **Systems Speedup (`compile + SDPA + async pinned-memory prefetch + branchless D2 + zero-sync loss + foreach EMA`) is a `2.25×` free win (`3.0×` vs `v4_001`)**: `v4_b3_05` ran `60s/ep` (`compile_s=4.3s`) vs `135s/ep` for identical `v4_b3_01`, dropping `ValLoss` by **`-0.0543`** (`2.5085 → 2.4542`, **new all-time SOTA**) and `PolLoss` by **`-0.1341`** (`2.0373 → 1.9032`). At `bs=2048` (`v4_b3_06`), epochs hit **`43.7s`** (`4.1×` faster than `v4_001`).
2. **Policy-Only Action Queries (`[MOVE_Q, AIM_Q]`) unlocked massive policy gains (`-0.037` to `-0.040` PolLoss)**: `v4_b3_06` hit **`PolLoss 1.8664`, `Move 53.0%`, `Bin 91.8%`, `Ang 1.44°`!**
3. **Root Cause of `PR` Collapse & `ValMSE` Explosion (`1.300`)**: Because `move_head` and `aim_head` get direct gradients through `aq_out[:, 0/1]` bypassing the 4L trunk `h`, the 3.1M-param trunk `h` becomes dedicated to `value_head` and memorizes the 6k game outcomes (`PR → 1.3–8.9`, `ValMSE → 1.30`). **Fix for Batch 4**: **Detached Value Probe (`val_detach=True`) + zero-init `act_q_*_proj`** — `value_head` reads `dropout(h.detach(), 0.25)` so it physically cannot corrupt `h` or memorize 6k games, keeping `PR > 30` and `ValMSE ~0.82` while preserving the full `-0.040` policy win!
4. **Drop `GeoBias` (`v4_b3_02`)**: Adds `+10s/ep` and loses `-0.020` `ValLoss` / `-0.024` `PolLoss` at `9.6M`.

---

## RicochetBench v4 Batch 4 — Detached Value Probe, Zero-Init Queries, Depth & `6×6` Spatial (`600.0s` / model, `bs=2048`, `mLR=0.03`, ALL `compile + SDPA + prefetch`, GPU 1)

| ID | Description | Params | Toks | Sec/Ep | Steps @ 600s | **ValLoss** | **PolLoss** | Move% | Bin% | Ang° | Fire% | ValMSE | PR | Verdict |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`v4_b4_02`** 🏆 | **Active-32 + Zero-Init `[MOVE_Q,AIM_Q]` + `val_detach`** | `9.87M` | `51` | `42s` | `11,671` | **`2.2775`** | **`1.8024`** | **`53.5%`** | `92.3%` | `1.36°` | `98.1%` | `0.950` | `35.4` | **NEW ALL-TIME SOTA (`-0.1767` ValLoss / `-0.097` PolLoss vs `b3_05`!)** |
| **`v4_b4_03`** ⚡ | **Wide-Shallow `3L d=256` + `2L 384` trunk + Zero-Init `[MOVE_Q,AIM_Q]` + `val_detach`** | **`5.98M`** | `51` | **`29s`** | **`16,865`** | **`2.2863`** | **`1.8089`** | `53.2%` | **`92.6%`** | **`1.34°`** | **`98.2%`** | `0.955` | `33.6` | **INSANE PARETO GEM** (`6.2×` faster than `v4_001`, 40% fewer params, #1 Bin & Ang!) |
| `v4_b4_04` | Deep `6L d=256` U-Net + `2L 384` trunk + Zero-Init `[MOVE_Q,AIM_Q]` + `val_detach` | `8.14M` | `51` | `56s` | `8,703` | `2.3043` | `1.8276` | **`53.5%`** | `92.1%` | `1.41°` | `98.1%` | `0.953` | `30.7` | Strong (still dropping at Ep 11, slower than `4L` in `600s`) |
| `v4_b4_06` | Clean `9.60M` (`v4_b4_01`) + **`val_detach` only** | `9.60M` | `49` | `40s` | `12,113` | `2.3155` | `1.8460` | `53.0%` | `91.9%` | `1.43°` | **`98.2%`** | `0.939` | **`39.9`** | **HUGE KEEP** (`val_detach` alone gave `-0.1674` ValLoss & `-0.0509` PolLoss!) |
| `v4_b4_05` | `v4_b4_02` + High-Res `6×6` Spatial Tokens | `9.87M` | `71` | `54s` | `9,064` | `2.3232` | `1.8645` | `52.9%` | `91.6%` | `1.48°` | `98.0%` | **`0.917`** | `21.3` | **DROP `6×6`** (`4×4` strictly dominates on speed & accuracy) |
| `v4_b4_01` | Clean `9.60M` (`v4_b3_05`) at `bs=2048, mLR=0.03` (no `val_detach`) | `9.60M` | `49` | `41s` | `11,980` | `2.4829` | `1.8969` | `52.3%` | `91.4%` | `1.49°` | `98.1%` | `1.172` | `38.9` | Control (large-batch matches `bs=1024` PolLoss at `1.45×` speed) |

### RicochetBench v4 Batch 4 Key Diagnostics
1. **Detached Value Probe (`v4_b4_01 → v4_b4_06`) is a massive dual win (`-0.1674` ValLoss, `-0.0509` PolLoss)**: Value-head memorization gradients were actively corrupting the shared policy trunk; detaching `value_head` during BC froze `ValMSE` flat at `0.939` through Ep 15 and boosted every policy head (`Move +0.7%`, `Bin +0.5%`, `Ang -0.06°`, `PR 39.9`).
2. **Zero-Init `[MOVE_Q, AIM_Q]` (`v4_b4_06 → v4_b4_02`) adds another `-0.0380` ValLoss / `-0.0436` PolLoss**: Completely cured Batch 3's trunk `PR` collapse (`3.2 → 35.4`) and `ValMSE` explosion (`1.300 → 0.950`), setting **all-time SOTA `ValLoss 2.2775` / `PolLoss 1.8024` / `Move 53.5%` / `Ang 1.36°`**.
3. **Wide-Shallow `5.98M` (`v4_b4_03`) hits `28.9s/ep` (`6.2×` faster than `v4_001`)**: Within `0.0088` of `9.87M` `v4_b4_02` while hitting `#1 Bin 92.6%` and `#1 Ang 1.34°` with 40% fewer params.
4. **Drop `6×6` spatial tokens (`v4_b4_05`)**: `4×4` strictly dominates `6×6` even under SDPA + `torch.compile`.

---

## RicochetBench v4 Batch 5 — Final Architecture & Hparam Polish (`600.0s` / model, ALL `compile + SDPA + prefetch`, GPU 1)

| ID | Description | Params | Toks | Sec/Ep | Steps @ 600s | **ValLoss** | **PolLoss** | Move% | Bin% | Ang° | Fire% | ValMSE | PR | Verdict |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`v4_b5_06`** 🏆 | **`v4_b4_02` + Zero-Init Scalar FiLM (`s_feat → γ, β` on 51 toks)** | `10.00M` | `51` | `43s` | `11,340` | **`2.2444`** | **`1.7673`** | `53.6%` | **`92.7%`** | **`1.35°`** | **`98.3%`** | `0.954` | `30.3` | **PROMOTED AS `RicochetNet v4_large` (`-0.0331` ValLoss / `-0.0351` PolLoss vs `b4_02`!)** |
| `v4_b5_05` | Wide `4L d=320` (`10H`) U-Net + sleek `2L 384` trunk | `8.52M` | `51` | `48s` | `10,211` | `2.2869` | `1.8092` | `53.6%` | `92.3%` | `1.40°` | `98.1%` | `0.955` | `32.5` | Slightly behind `b4_02` |
| `v4_b5_01` | Sleek-Trunk `4L d=256` U-Net + `2L 384` trunk | **`6.70M`** | `51` | **`39s`** | `12,601` | `2.2909` | `1.8137` | **`53.8%`** | `92.2%` | `1.41°` | `98.1%` | `0.955` | `30.7` | #1 Move (`53.8%`), slightly worse overall than `4L 512` |
| `v4_b5_02` | 4 Policy Queries `[MOVE_Q,AIM_Q,FIRE_Q,ULT_Q]` | `10.13M` | `53` | `44s` | `11,261` | `2.3006` | `1.8255` | `53.3%` | `92.3%` | `1.39°` | `98.1%` | `0.950` | **`34.7`** | **DROP `policy4`** (`[MOVE_Q,AIM_Q]` strictly better) |
| `v4_b5_04` | `v4_b4_02` + `ema=0.995`, `mLR=0.04`, `mWD=0.003` | `9.87M` | `51` | `42s` | `11,554` | `2.3171` | `1.8420` | `53.1%` | `92.1%` | `1.43°` | `98.1%` | `0.950` | `33.4` | **DROP** (keep `ema=0.998, mLR=0.03, mWD=0.01`) |
| `v4_b5_03` | `v4_b4_02` at `bs=1024, mLR=0.02` | `9.87M` | `51` | `68s` | `14,383` | `2.3280` | `1.8501` | `53.0%` | `91.9%` | `1.46°` | `98.0%` | `0.956` | `32.2` | **DROP** (`bs=2048 + mLR=0.03` dominates by `-0.0505`) |

### Final Promoted `RicochetNet v4_large` Architecture (`v4_b5_06`, `10.00M` params)
- **Total `600s` gain on `v2.2.0`**: `ValLoss 2.5180 → 2.2444` (**`-0.2736`**), `PolLoss 2.0715 → 1.7673` (**`-0.3042`**), `Move 50.0% → 53.6%`, `Bin 90.2% → 92.7%`, `Ang 1.61° → 1.35°`, `Fire 97.7% → 98.3%`, and **`4.1×` faster** (`178s → 43s/ep`).
- **Frozen stack**: `Active-32` (`51` toks) + `4×4` Spatial + Scalar Cross-Attn + **Zero-Init Scalar FiLM (`s_feat → γ, β`)** + `4L d=256` SwiGLU Parallel-Resid U-Net Transformer (SDPA) + `4L 512` SwiGLU trunk + **Zero-Init Policy-Only Action Queries `[MOVE_Q, AIM_Q]`** + **Detached Value Probe** (`val_detach=True, val_dropout=0.25` in BC; un-detached in PPO).
