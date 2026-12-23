# RicochetBench — Architecture & Pretraining Idea Backlog

Structured backlog (NeonBench + Parameter Golf style) for systematically dropping pretraining validation loss (`va_loss`) before running recursive Expert Iteration + RL.

**Golden Rule:** Every ablation runs on the **exact same dataset split** (`bc_v2_gen34_4k.bin`: `1,105,073` train / `58,161` val), **exact same seed (42)**, and **exact same canonical hard validation loss** so every delta is strictly apples-to-apples.

---

## Batch 1 — Core Optimizer & Fusion Architecture (COMPLETED ✅)

| ID | Idea | Source / Inspiration | Status |
|---|---|---|---|
| `ric001` | Baseline `v2_large` (9.57M, `ReLU²`, GatedAttn, AdamW) | Our v2 (`47.5%` det / `52.8%` stoch vs `gen34`) | **Done (`3.1497`, Control)** |
| `ric002` | **Muon Optimizer** (NS5 orthogonalization on 2D hidden matrices + AdamW on heads/1D) | `NeonBench` (`neon213-Muon`) + Parameter Golf | **KEPT (`3.0096`, `-0.1401`!)** |
| `ric003` | **Spatial-Token + Scalar-Token Cross-Attention** (`6×6 = 36` CNN tiles + 2 scalar tokens → `86` tokens) | Perceiver / ViT-Entity Fusion | **KEPT (`2.9915`, `-0.0181` vs `ric002`, New SOTA)** |
| `ric004` | **SwiGLU MLPs** replacing `ReLU²` (parameter-matched) | `NeonBench` (`neon005+`) | **KEPT (`2.9928`, `-0.0168` vs `ric002`, fast!)** |
| `ric005` | **Dual-Scale 2D Hydra CNN** (`k=3` + `dilated k=5` gated spatial convs) | `NeonBench` (`neon085`/`neon092`) | **DROPPED (`3.0336`, `+0.0240` vs `ric002`)** |

## Batch 2 — Stack Winners, `4×4` Tokens, Exact `D2` Symmetry & Regularization (COMPLETED ✅)

| ID | Idea | Source / Inspiration | Status |
|---|---|---|---|
| `ric002p` | **Polar Express Muon** (PR #1787 optimized NS coefficients) on `ric004` | Parameter Golf PR #1787 | **DROPPED (`3.0385`, `+0.0457` vs NS5)** |
| `ric010` | **Stack Batch 1 Winners**: Spatial (`6×6`) + Scalar Cross-Attn + **SwiGLU** + Muon | Batch 1 synergy | **KEPT (`2.9825`, `-0.0090` vs `ric003`)** |
| `ric010_fast` | **Fast Spatial (`4×4=16`) + Scalar + SwiGLU** (`65` tokens, **1.42× faster**) | Compute/CPU latency efficiency | **BIG KEEP (`2.9676`, `-0.0149` vs `ric010`!)** |
| `ric011` | **Exact `D2` 4-Fold Arena Symmetry Augmentation** (`id, flipX, flipY, rot180` on `960×540`) | Exact physical symmetry | **MASSIVE SOTA (`2.5753`, `-0.3923`!! Move `50.4%`, Bin `89.3%`, Ang `1.62°`)** |
| `ric012` | Bundle: `D2` + Dropout (`0.10/0.25`) + EMA `0.998` + `softAim=0.6` + `mWD=0.03` | Anti-overfitting bundle | **SPLIT**: Drop `softAim=0.6` (hurts hard CE); isolate **EMA** & **Dropout/mWD** (hit **50.9%** Move & Ep 1 `+4.1%` Bin!) |

## Batch 3 — Isolate EMA/Reg + Block Innovations on `ric011` (`4×4+SwiGLU+D2`) Base (COMPLETED ✅)

| ID | Idea | Source / Inspiration | Status |
|---|---|---|---|
| `ric013a` | **`ric011` + Cosine EMA (`0.998`) only** (hard CE) | Parameter Golf PR #287 / #374 | **NEW SOTA (`2.5531`, `-0.5966` vs `ric001`, Bin `89.6%`, Ang `1.60°`)** |
| `ric013b` | `ric011` + EMA (`0.998`) + Trunk/Val Dropout (`0.05/0.25`) + Muon `wd=0.03` | Batch 2 `ric012` split | **DROPPED (`2.6040`, `+0.0509`)** |
| `ric014` | `ric011` + Depth Recurrence (looped middle Transformer layer ×2) + EMA | Parameter Golf PR #1394 | **DROPPED (`2.5841`, `+0.0310`, slower)** |
| `ric015` | `ric011` + Calculated QKV Intent Gate (`σ(W_g(Q+K+V)+b_g)`) + EMA | `NeonBench` (`neon046`) | **DROPPED (`2.6314`, `+0.0783`)** |
| `ric016` | **`ric011` + Parallel Attention + MLP Residuals** + EMA | Parameter Golf PR #1529 | **KEEP/TIE (`2.5593`, fastest Ep 1 `2.915`, Move `50.9%`, ValMSE `0.926`, `-6%` time)** |
| `ric017` | `ric011` + Soft-Conditioned Joint Action Heads (`move→aim→fire`) + EMA | Joint action coupling | **DROPPED (`2.6361`, `+0.0830`)** |

## Batch 4 (`RicochetBench v4` on `v2.2.0` `bc_v220_gen34_6k.bin`, `1.76M` frames)

### v4 Batch 1 — Scaling, Geometric Bias & MoE (6 epochs each, COMPLETED ✅)
| ID | Idea | Status |
|---|---|---|
| `v4_001` | Control (`v3_large`, `9.60M`, `180s/ep`) | **PARETO SPEED BASELINE (`2.4740`)** |
| `v4_002` | `v4 XL` (`16.63M`, `d=320`, 6L U-Net, `trunk=640`) | Neutral (`2.4702`, `1.6×` slower) |
| `v4_003` | `v4 MEGA` (`27.81M`, `d=384`, 6L U-Net, `trunk=768×6`) | **DROPPED (`2.4843`, overfits earlier)** |
| `v4_004` | `v4 XL` + V-Residual (`v_mix`) + 4-Query Cross-Attn Pool | **DROPPED (`2.4971`)** |
| `v4_005` | `v4 XL` + Shared `D2`-Invariant 2D Geometric Attention Bias `B_geo(\|Δx\|,\|Δy\|,d)` | **KEPT (`2.4640`, #1 6-ep SOTA, `ValMSE 0.990`, `+2.7 PR`)** |
| `v4_006` | `v4 XL` + Sparse Top-2 MoE Trunk (`29.67M`) | **DROPPED (`2.4944`)** |

### v4 Batch 2 — Strict Fixed-Wall-Clock (`600.0s` / model) Speed & Architecture Suite (COMPLETED ✅)
| ID | Idea | Status |
|---|---|---|
| `v4_b2_01` | `v4_001` Control (`9.60M`, `65` toks, Cosine, `178s/ep`) | **Control (`2.5180`, Policy `2.0715`)** |
| `v4_b2_02` | `9.61M` + Per-Layer `GeoBias v2` (`1/(0.1+d)`) + `WSD` (`187s/ep`) | **DROPPED (`2.5342`, WSD + `GeoBias v2` hurt vs Cosine)** |
| `v4_b2_03` | Turbo Compact (`5.11M`, `d=192 4L`, `trunk=384×3`, `65` toks, `144s/ep`) | Neutral (`2.5298`) |
| `v4_b2_04` | **Active-32 Token Pruned (`49` toks vs `65`, `9.61M`, `137s/ep`)** + GeoBias v2 + WSD | **BIG KEEP (`2.4964`, Policy `2.0278`, `1.36×` free speedup!)** |
| `v4_b2_05` | **Action-Query Transformer** (`[MOVE_Q,AIM_Q,VAL_Q]`, `6.49M`, `141s/ep`) | **SPLIT**: **KEEP `[MOVE_Q, AIM_Q]` (`#1 Move 51.0%`, `l_move=1.4347`)**, **DROP `VAL_Q`** (`ValMSE` overfit `1.016`) |
| `v4_b2_06` | **Wide-Shallow Turbo** (`5.71M`, `2L d=320`, `49` toks, `mLR=0.03`, **`96s/ep`**) | **PROMISING (`1.85×` faster, `10,197` steps, Policy `2.0361`, Move `50.6%`)** |

### v4 Batch 3 — Winner Stacking, Policy-Only Queries & Systems Speedup (`600s` each, COMPLETED ✅)
| ID | Idea | Status |
|---|---|---|
| `v4_b3_01` | `Active-32` (`49` toks) + **Cosine** + clean `v4_001` (`135s/ep`) | Control (`2.5085`, Pol `2.0373`) |
| `v4_b3_02` | `Active-32` + **Cosine** + shared `GeoBias v1` (`145s/ep`) | **DROPPED (`2.5285`, slower & worse at `9.6M`)** |
| `v4_b3_03` | `Active-32` + Policy-Only `[MOVE_Q, AIM_Q]` + `val_dropout=0.20` (`142s/ep`) | **KEEP QUERIES (`Pol 1.9974`, `-0.040`); fix trunk `PR` collapse** |
| `v4_b3_04` | `Active-32` + Wide-Shallow `3L d=256` + `2L 384` trunk (`5.78M`, `99s/ep`) | **PARETO GEM (`2.4983`, Pol `1.9968`, 40% fewer params)** |
| `v4_b3_05` | **`torch.compile` + SDPA + async prefetch** on `v4_b3_01` (`60s/ep`) | **NEW ALL-TIME SOTA (`2.4542`, Pol `1.8992`, `2.25×` free speedup!)** |
| `v4_b3_06` | `bs=2048` + `mLR=0.03` + `compile`/SDPA/prefetch on `v4_b3_03` (`44s/ep`) | **#1 POLICY SOTA (`Pol 1.8664`, Move `53.0%`, Bin `91.8%`, Ang `1.44°`!)** |

### v4 Batch 4 — Detached Value Probe, Zero-Init Queries, Depth & `6×6` Spatial (`600s` each, COMPLETED ✅)
| ID | Idea | Status |
|---|---|---|
| `v4_b4_01` | Clean `9.60M` (`v4_b3_05`) at `bs=2048 + mLR=0.03` (`41s/ep`) | Control (`2.4829`, Pol `1.8969`) |
| `v4_b4_06` | `v4_b4_01` + **Detached Value Probe (`val_detach=True`)** (`40s/ep`) | **HUGE KEEP (`2.3155`, `-0.1674` ValLoss, `-0.0509` PolLoss, `PR 39.9`!)** |
| `v4_b4_02` | `v4_b4_06` + **Zero-Init `[MOVE_Q, AIM_Q]`** (`42s/ep`, `9.87M`) | **NEW ALL-TIME SOTA (`2.2775`, Pol `1.8024`, Move `53.5%`, Ang `1.36°`, `PR 35.4`!)** |
| `v4_b4_03` | Compiled `5.98M` Wide-Shallow (`3L d=256`, `2L 384` trunk) + Zero-Init `[MOVE_Q, AIM_Q]` + `val_detach` (`29s/ep`) | **PARETO GEM (`2.2863`, Pol `1.8089`, #1 Bin `92.6%`, #1 Ang `1.34°`, `6.2×` faster!)** |
| `v4_b4_04` | Deeper `6L d=256` U-Net + `2L 384` trunk (`8.14M`, `56s/ep`) | Strong (`2.3043`, Move `53.5%`, slower than `4L`) |
| `v4_b4_05` | `v4_b4_02` + High-Res `6×6` Spatial Tokens (`71` toks, `54s/ep`) | **DROPPED (`2.3232`, `PR 21.3`)** |

### v4 Batch 5 — Final Architecture & Hparam Polish (`600s` each, COMPLETED ✅)
| ID | Idea | Status |
|---|---|---|
| `v4_b5_01` | Sleek-Trunk `4L d=256` U-Net + `2L 384` trunk (`6.70M`, `39s/ep`) | `#1 Move 53.8%` (`2.2909`, slightly behind `4L 512`) |
| `v4_b5_02` | 4 Policy Queries `[MOVE_Q, AIM_Q, FIRE_Q, ULT_Q]` (`53` toks, `44s/ep`) | **DROPPED (`2.3006`)** |
| `v4_b5_03` | `bs=1024 + mLR=0.02` on `v4_b4_02` (`68s/ep`) | **DROPPED (`2.3280`; `bs=2048 + mLR=0.03` dominates)** |
| `v4_b5_04` | Faster EMA (`0.995`) + `mLR=0.04` + `mWD=0.003` on `v4_b4_02` (`42s/ep`) | **DROPPED (`2.3171`)** |
| `v4_b5_05` | Wide `4L d=320` (`10H`) U-Net + sleek `2L 384` trunk (`8.52M`, `48s/ep`) | Slightly behind `b4_02` (`2.2869`) |
| **`v4_b5_06`** | **`v4_b4_02` + Zero-Init Scalar FiLM (`s_feat → γ, β` on 51 toks, `10.00M`, `43s/ep`)** | **PROMOTED AS `RicochetNet v4_large` (`2.2444`, Pol `1.7673`, Move `53.6%`, Bin `92.7%`, Ang `1.35°`, Fire `98.3%`!)** |

### Phase 2 Backlog (After v4 Arch Freeze)
| ID | Idea | Source / Inspiration | Status |
|---|---|---|---|
| `ric018` | **Auxiliary World-Model / Physics Heads** (`dHp3s` 3-second HP delta + next-turn foe `(dx, dy)` prediction) | JEPA / NNUE-4.0 dual head | Backlog |
| `ric019` | **Multi-frame Temporal Context** (4-frame history stack or recurrent GRU carried in `m`) | True cloak tracking & opponent adaptation | Backlog |
| `ric020` | **Recursive Expert Iteration (`v2.2.0` Gen 2 Data)**: collect `~1M` winning `ppo_v3_large/best.pt` frames under `v2.2.0` + `bc_v220_gen34_6k.bin` → pretrain winning v4 arch → Stage 2 `ppo_v4` (with permanent KL/league anchor!) | AlphaZero / ReST / Expert Iteration | Ready after Batch 3 |
