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

## Batch 4 — Scaling, Temporal Context & Recursive Expert Iteration (Phase 2)

| ID | Idea | Source / Inspiration | Status |
|---|---|---|---|
| `ric009` | **XL Combined Winner (~16M params)** stacking all proven Batch 1–3 wins (12–16 epochs w/ `D2`!) | Scaling law | Implemented |
| `ric018` | **Auxiliary World-Model / Physics Heads** (`dHp3s` 3-second HP delta + next-turn foe `(dx, dy)` prediction) | JEPA / NNUE-4.0 dual head | Backlog |
| `ric019` | **Multi-frame Temporal Context** (4-frame history stack or recurrent GRU carried in `m`) | True cloak tracking & opponent adaptation | Backlog |
| `ric020` | **Recursive Expert Iteration Dataset (Gen 2 Data)**: mix winning games from `ppo_v2_large/best.pt` + winning games from `gen34` (plus `judy/bot2` winners!) → pretrain winning v3 architecture → Stage 2 RL starting >50% vs `gen34`! | AlphaZero / ReST / Expert Iteration | Backlog |
