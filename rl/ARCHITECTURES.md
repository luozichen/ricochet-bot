# RicochetNet Architecture Reference (`v1` → `v2` → `v3` → `v4`)

A complete technical specification of all four generations of **RicochetNet** — our pure end-to-end neural policy + value network (`decide(s, m) -> { dx, dy, angle, fire, ult, mastery }`) for **Ricochet Arena — Terrain Edition**, documented in [`rl/models/net.py`](models/net.py) and ablated across [`rl/bench/ABLATION_LOG.md`](bench/ABLATION_LOG.md).

---

## 1. Generational Overview

| Feature / Metric | **v1** (`medium`) | **v2** (`large`) | **v3** (`v3_large` / `ric016`) | **v4** (`v4_large` / `v4_b5_06`) |
|---|---|---|---|---|
| **Parameters** | `1.87M` | `9,574,926` (`9.57M`) | `9,604,110` (`9.60M`) | **`9,998,350` (`10.00M`)** |
| **Game Ruleset** | `a4f544d` (v2.1) | `a4f544d` (v2.1) | `a4f544d` (v2.1) | **`7f7d87e` (v2.2.0)** |
| **Input Observation** | `6,624` floats (`64` sc, `10×24×24` grid, `32×24` ent) | `7,248` floats (`96` sc, `10×24×24` grid, `48×28` ent) | `7,248` floats (same v2 codec) | `7,248` floats (v2.2.0 codec, 100% `D2` sym) |
| **Spatial CNN (`cnn_base`)** | `32` (`32→64→128`) | `48` (`48→96+res→192+res → 384`) | `48` + `4×4` pooled spatial tokens | `48` + `4×4` pooled spatial tokens |
| **Transformer Tokens (`T`)** | `32` (entities only) | `48` (entities only) | `65` (`48` ent + `16` sp + `1` sc) | **`51`** (`32` ent + `16` sp + `1` sc + `2` queries) |
| **Transformer Backbone** | `2L`, `d=128`, `4H`, `2×` MLP | `4L` U-Net, `d=256`, `8H`, `ReLU²` `3×`, GatedAttn | `4L` U-Net, `d=256`, `8H`, **SwiGLU**, **Parallel Resid** | `4L` U-Net, `d=256`, `8H`, **SwiGLU**, **Parallel Resid**, **SDPA**, **Scalar FiLM** |
| **Fusion Trunk** | `2L × 384` | `4L × 512` (`ReLU²`, `resid_mix`) | `4L × 512` (**SwiGLU**, `resid_mix`) | `4L × 512` (**SwiGLU**, `resid_mix`) |
| **Head Readout** | Shared `h` | Shared `h` + logit softcap (`15`) | Shared `h` + logit softcap (`15`) | **Zero-Init `[MOVE_Q, AIM_Q]`** + **Detached Value Probe** (BC) |
| **Pretrain Optimizer / Stack** | AdamW | AdamW | **NS5 Muon (`0.02`) + `D2` Sym + EMA `0.998`** | **NS5 Muon (`0.03`, `bs=2048`) + `D2` + EMA `0.998` + `compile`/SDPA/prefetch** |
| **BC Throughput (GPU 1)** | — | `~180s/ep` | `~170s/ep` (`1.72M` frames) | **`43s/ep`** (`1.67M`) / **`64s/ep`** (`2.53M`, **`4.1×` faster**) |
| **BC Val Loss (`gen34`)** | `3.690` | `3.1497` *(4k split)* | `2.5593` *(4k)* / `2.7472` *(recursive)* | **`2.2444`** *(6k 600s)* / **`2.3515`** *(recursive, `sel=2.0817`)* |
| **Zero-RL `vs gen34`** | — | `13.5%`–`25.0%` | `30.0%` (`gen34`) → `37.0%` (recursive) | **`71.5%` (`+160 Elo`, 0 RL steps!)** |
| **Post-RL Peak `vs gen34`** | `32.5%` (`21.4M`) | `47.5%` det / `52.8%` stoch (`11.3M`) | `74.0%` (`+182 Elo`, `6.15M`; `74%` vs `bot2.js`, `67%` vs `EMBER-II`) | **`81.2%` (`+255 Elo` @ `2.47M`)**; `upd 530` (`13.0M`) **`+85–90 Elo`** stronger still (`87%` vs `EMBER-II`!) |

---

## 2. Canonical Observation & Action Codecs

### 2.1 Observation Space (`v2` / `v2.2.0` — `7,248` Float32s/tick)

Defined in [`rl/features/extract.js`](features/extract.js), mirrored bit-exactly in C++17 [`rl/cpp/extract.hpp`](cpp/extract.hpp) (`max_obs_err = 3.25e-17` across `5,956` steps), and unpacked by [`rl/env/vec_env.py`](env/vec_env.py):

| Slice | Offsets | Shape | Count | Contents |
|---|---|---|---:|---|
| **Scalars** | `[0 : 96]` | `[96]` | `96` | Self pose `(x/960, y/540, vx, vy, cos/sin aim, cos/sin heading)`, HP / Shield / Ice Armor (`0..100`), Ult Ready / Stacks (`0..6`) / Cooldown (`0..20s`), `iceStasis` (negative lock encoding), active buffs & debuffs, **cloaked-foe ghost memory**, **8-ray wall clearance lidar**, **16-ray shortest hostile-zone exit vector**, **analytic direct lead-shot & best 1-bounce bank-shot**, weapon speed/range/bounces, Storm-Link phase. |
| **Egocentric Grid** | `[96 : 5856]` | `[10, 24, 24]` | `5,760` | Centered on self tank (`30px/cell` = `720×720px` window): `0` OOB, `1` wall proximity, `2` Lava, `3` Ice, `4` Storm, `5` Hostile-to-me zone, `6` Foes/Ghosts, `7` Enemy bullet tracks (`t=0, 0.1s, 0.2s` + post-bounce), `8` Ball Lightning danger aura, `9` Items/Medkits. |
| **Entities** | `[5856 : 7200]` | `[48, 28]` | `1,344` | Up to 48 objects (sorted by tactical priority; **v4 prunes to top 32**): Foes & Cloaked Ghosts (type 0, incl. `foe.iceStasis`), Enemy/Own Bullets (types 1–2, exact closest-approach `tta`, `missDist`, and **1-bounce `willBounce`/`bounceTta`/`bounceMissDist`**), Ball Lightnings (type 3), Items (type 4), up to **14 nearest Wall Segments** (type 5). |
| **Entity Mask** | `[7200 : 7248]` | `[48]` | `48` | Binary `1.0` for active slots, `0.0` for padding. |

> **Exact `D2` Arena Symmetry**: Every single feature across all `7,248` floats and all `9` BC targets transforms cleanly under `{identity, flipX, flipY, rot180}` on the `960×540` arena (`0.00e+00` parity verified in `D2SymmetryAug`), giving **4× exact physical training data** on GPU in `<0.15 ms/batch`.

### 2.2 Multi-Head Action Space (Shared Across `v1`–`v4`)

| Head | Output Shape | Semantics |
|---|---|---|
| `move_head` | `[17]` | `0` = stay; `1..16` = 16 compass directions spaced every `22.5°`. |
| `aim_bin_head` | `[64]` | 64 circular aim sectors (`5.625°` wide) — handles multimodal direct vs 1-bounce bank shots cleanly. |
| `aim_delta_head` | `[64]` (`tanh`) | Per-bin fine continuous offset $\delta \in [-1, +1]$: $\theta = (b + 0.5 + 0.5\delta)\frac{2\pi}{64}$. |
| `fire_head` | `[2]` | Binary fire decision. |
| `ult_head` | `[2]` | Binary ult activation (masked to `0` unless `ultReady`). |
| `mastery_head` | `[3]` | Turn-1 mastery choice (`lava / storm / ice`). |
| `value_head` | `[1]` | Critic state value $V(s) \in [-1, +1]$ for PPO GAE. |

From **v2 onward**, all discrete heads apply **Logit Softcapping**: $\tilde{z} = 15 \cdot \tanh(z / 15)$ to prevent extreme logit blowup during PPO.

---

## 3. Detailed Generation-by-Generation Architecture Specs

---

### Generation 1 — `RicochetNet v1` (`1.87M` params, Proof of Concept)

The initial end-to-end neural architecture built to prove BC → PPO feasibility and CPU JS/ONNX export (`rl/exported/rl_v1_best.js` `9.6 MB`, `~19 ms/turn`).

- **Input (`6,624` floats)**: `64` scalars, `10×24×24` egocentric grid, `32×24` entities + `32` mask (no wall segment tokens, no 1-bounce bullet prediction, no wall lidar, no hostile-zone exit gradient, no analytic lead/bank shot hints).
- **Spatial CNN (`cnn_base=32`)**: 3 stride-2 `3×3` conv stages (`10→32→64→128`), flattened `3×3` map projected to spatial feature vector.
- **Scalar Encoder**: 2-layer MLP (`64 → 256 → 256`).
- **Entity Encoder**: Shallow `2`-layer Transformer (`d=128`, `4` heads, `mlp_mult=2`) over `32` entity tokens only (no spatial or scalar tokens).
- **Fusion Trunk**: `2`-layer residual MLP (`trunk_dim=384`) feeding all 7 heads directly.
- **Limitations Discovered**:
  - Too small (`1.87M`) and blind to exact walls/bounces; plateaued at **`32.5%` vs `gen34`** after `21.4M` PPO steps.
  - Multi-head joint entropy (`max ~7.7` nats) caused passive stalling under `--ent-coef 0.005`; dropping to `0.0005` fixed it permanently.

---

### Generation 2 — `RicochetNet v2` (`9.57M` params, Parameter-Golf Backbone + v2 Inputs)

Preset: `ModelConfig.preset("large")` (`arch_version=2`, `9,574,926` params). Adopted proven transformer primitives from **OpenAI Parameter Golf (`train_gpt.py`)** and upgraded the observation codec to `7,248` floats.

- **Key Architectural Primitives Introduced**:
  1. **Parameter-free `RMSNorm`**: $x \cdot (\operatorname{mean}(x^2) + 10^{-6})^{-1/2}$ throughout.
  2. **QK-RMSNorm + Learnable `q_gain` (init `2.5`)**: Stabilizes attention logits under RL while allowing sharp focus on lethal bullets.
  3. **Attention Output Gate (`GatedAttn`)**: $y \leftarrow y \odot \sigma(W_g h + b_g)$ (bias init `+1.0`) to filter irrelevant/padded tokens.
  4. **`ReLU²` MLPs**: $\max(0, x)^2$ (`3×` expansion in Transformer, `2×` in trunk).
  5. **Input-Residual Mixing (`resid_mix`)**: Every Transformer and trunk block blends raw `x0` / `h0` back in (`a * x + b * x0`) so exact geometry never washes out with depth.
  6. **U-Net Encoder/Decoder Skip Connections**: `2` encoder layers → `2` decoder layers with learned per-channel `skip_weights` (`Enc 1 → Dec 2`, `Enc 0 → Dec 3`).
  7. **Zero-Init Residual Projections**: `o_proj`, `ff2`, `fc2` initialized to `0` so deep networks start as clean identity maps.
  8. **Logit Softcap (`15.0 * tanh(x / 15.0)`)**.
- **Module Dimensions**:
  - **CNN (`cnn_base=48`)**: `Conv1(10→48, s=2)` → `Conv2(48→96, s=2) + ResConv2b(96→96)` → `Conv3(96→192, s=2) + ResConv3b(192→192)` → `spatial_fc(1728→384)`.
  - **Scalars**: `sc_fc1(96→256, RMSNorm, ReLU²)` → `sc_fc2(256→256, RMSNorm, ReLU)`.
  - **U-Net Entity Transformer**: `ent_in(28→256)` → `4L` `PGTransformerBlock` (`d=256`, `8H`, `48` entity tokens only) → masked mean + 4-head attentive pooling (`1280 → 384`).
  - **Fusion Trunk**: `fuse_fc(384+384+256=1024 → 512)` → `4L` `PGResMLPBlock(512, ReLU²)`.
- **Bottleneck Discovered**: The CNN, Scalar MLP, and Entity Transformer ran **isolated** until post-pooling concatenation — bullets couldn't attend to terrain zones or self cooldowns until after spatial compression. Plateaued at `47.5%` det / `52.8%` stoch vs `gen34` after `11.3M` PPO steps.

---

### Generation 3 — `RicochetNet v3` (`9.60M` params, Unified Cross-Attention + SwiGLU + Parallel Residuals)

Preset: `ModelConfig.preset("v3_large")` (`arch_version=3`, `9,604,110` params; `ric016` in `RicochetBench` Batches 1–3). Dropped pretraining `val_loss` by **`-0.5966` (`-29σ`)** over `v2` (`3.1497 → 2.5531/2.5593`).

- **Three Architectural Upgrades Over `v2`**:
  1. **Unified `65`-Token Spatial + Scalar Cross-Attention (`ric003` + `ric010_fast`)**:
     - Pools `g6 [96, 6, 6]` via `AvgPool2d(4, 4)` → `16` spatial tokens projected to `d=256` + learned `sp_pos_emb [1, 16, 256]`.
     - Projects `s_feat [256]` → `1` scalar self-token `[1, 256]`.
     - Concatenates `[48 entities | 16 spatial | 1 scalar] = 65 tokens` so every bullet, foe, wall, and terrain tile cross-attends directly across all 4 U-Net layers (`4×4` beat `6×6` by `-0.015` AND ran `1.42×` faster).
  2. **SwiGLU MLPs (`ric004`, `-0.017`)**: Replaces `ReLU²` with param-matched `W2(SiLU(W_gate h) ⊙ W1 h)` (`256→512` in Transformer, `512→672` in trunk).
  3. **Parallel Attention + MLP Residuals (`ric016`, PG PR #1529)**: Attention and SwiGLU read the *same* `RMSNorm(x)` in parallel (`x = x + attn_delta + mlp_delta`): `-6%` wall time, fastest Ep 1 convergence (`-0.075`), `#1` zero-RL Elo (`+176 Elo` vs `ric001`).
- **Training Stack Upgrades**:
  - **NS5 Muon** (`mLR=0.02`, 5 Newton-Schulz steps in `bf16` on `8.85M` 2D hidden matrices) + AdamW (`8e-4`, `0.76M` heads/convs/1D) → **`-0.140` val loss**!
  - **Exact 4-Fold `D2` Arena Symmetry** → **`-0.392` val loss**!
  - **Cosine EMA (`0.998`)** → **`-0.022` val loss**.
  - **Recursive Expert Iteration**: Mixed `1.11M` balanced `gen34` frames + `618k` winning `ppo_v2` frames (value MSE masked to balanced games).
- **Gameplay Breakthrough**:
  - `ppo_v3_large` (`upd 250`, `6.15M` steps): **`74.0%` (`+182 Elo`) vs `gen34`** (600g 3-block), **`74.0%` (`+182 Elo`) vs unseen `judy/bot2.js`**, **`67.0%` (`+123 Elo`) vs unseen `judy/EMBER-II.js`**, and **`89.75%`** across 800g zero-shot presets.
- **Bottlenecks Discovered**:
  - Late-RL drift (`-80–100 Elo` by `upd 730`) after `bc_kl` annealed to `0.0`.
  - Value-head memorization during BC (`ValMSE` rose `0.70 → 1.10`), actively corrupting policy trunk features.
  - 16 mostly-empty entity padding slots wasted 36% of Transformer FLOPs.

---

### Generation 4 — `RicochetNet v4` (`10.00M` params, Active-32 + Scalar FiLM + Zero-Init Policy Queries + Detached Value Probe)

Preset: `ModelConfig.preset("v4_large")` (`arch_version=4`, `9,998,350` params; **`v4_b5_06`** across `RicochetBench v4` Batches 1–5 on `v2.2.0` rules). Cut `600s` fixed-budget `ValLoss` from `2.5180 → 2.2444` (**`-0.2736`**), `PolLoss` from `2.0715 → 1.7673` (**`-0.3042`**), and boosted training throughput **`4.1×` (`178s → 43s/ep`)**.

```mermaid
flowchart TD
    IN["Raw v2.2.0 Game State (7,248 floats / tick)"]

    IN --> SC_IN["Scalars [96] - HUD, Lidar, Exit Grad, Lead/Bank Shots"]
    IN --> GR_IN["Egocentric Grid [10, 24, 24] - 720x720px Terrain Radar"]
    IN --> EN_IN["Top-32 Active Entities [32, 28] + Mask [32] (Active-32 Pruned)"]

    subgraph CNN_BOX["1. Spatial 2D CNN (1.32M params - 13.2%)"]
        GR_IN --> C1["Conv1 3x3 s=2 -> [48, 12, 12]"]
        C1 --> C2["Conv2 3x3 s=2 + ResConv2b -> g6 [96, 6, 6]"]
        C2 --> C3["Conv3 3x3 s=2 + ResConv3b -> g3 [192, 3, 3]"]
        C3 --> SFC["Flatten + Linear + RMSNorm -> g_feat [384]"]
        C2 --> POOL4["AvgPool 4x4 + Linear + PosEmb -> 16 Spatial Tokens [16, 256]"]
    end

    subgraph SC_BOX["2. Scalar Encoder + Zero-Init FiLM (0.29M params - 2.9%)"]
        SC_IN --> S1["Linear 96->256 + RMSNorm + ReLU^2"]
        S1 --> S2["Linear 256->256 + RMSNorm + ReLU -> s_feat [256]"]
        S2 --> SCTOK["Linear 256->256 + RMSNorm -> 1 Self Token [1, 256]"]
        S2 --> FILM["Zero-Init FiLM: Linear 256->512 -> (gamma, beta)"]
    end

    subgraph TX_BOX["3. 51-Token SDPA U-Net Transformer (3.39M params - 33.9%)"]
        EN_IN --> E_IN["Linear 28->256 + RMSNorm -> 32 Entity Tokens [32, 256]"]
        AQ_EMB["2 Policy Queries [MOVE_Q, AIM_Q] [2, 256]"] --> CAT
        E_IN --> CAT["Concat -> [51, 256]"]
        POOL4 --> CAT
        SCTOK --> CAT
        CAT --> APPLY_FILM["Layer-0 Scalar FiLM: e * (1 + gamma) + beta -> x0"]
        FILM --> APPLY_FILM
        APPLY_FILM --> ENC["2x Enc Blocks (SDPA GatedAttn || SwiGLU)"]
        ENC --> DEC["2x Dec Blocks (+ U-Net skip_weights)"]
        DEC --> EPOOL["Masked Mean + 4-Head Attn Pool -> e_feat [384]"]
        DEC --> AQ_OUT["Slice Last 2 Tokens -> aq_move [256], aq_aim [256]"]
    end

    subgraph TRUNK_BOX["4. SwiGLU Fusion Trunk (4.66M params - 46.6%)"]
        SFC --> FUSE["Concat [g_feat 384, e_feat 384, s_feat 256] = [1024]"]
        EPOOL --> FUSE
        S2 --> FUSE
        FUSE --> FFC["Linear 1024->512 + RMSNorm -> h0 [512]"]
        FFC --> TB["4x SwiGLU Residual MLP Blocks (resid_mix to h0) -> h [512]"]
    end

    subgraph HEADS_BOX["5. Specialized Query Readouts & Detached Value Probe (0.34M params - 3.4%)"]
        TB --> HMV["h_mv = RMSNorm(h + ZeroInitProj(aq_move))"]
        AQ_OUT --> HMV
        TB --> HAM["h_am = RMSNorm(h + ZeroInitProj(aq_aim))"]
        AQ_OUT --> HAM
        HMV --> OUT_MV["Move [17] & Ult [2] (softcap 15)"]
        HAM --> OUT_AM["Aim Bin [64], Aim Delta [64], Fire [2] (softcap 15)"]
        TB --> OUT_MA["Mastery [3] (softcap 15)"]
        TB --> HVAL["BC: h.detach() + Drop(0.25) | PPO: Live h -> Value [1]"]
    end
```

#### Five Verified Upgrades Over `v3` (Every Gain Isolated by 1-Variable Ablation)

1. **Active-32 Entity Token Pruning (`48 → 32` entities, `v4_b2_04`)**:
   - Entity slots `32..47` are almost always zero-padded. Slicing `entities[:, :32, :]` cuts self-attention sequence length `65 → 51` (with 2 queries), giving a **`1.36×` free speedup** and **`-0.0378` ValLoss** at identical parameter count.
2. **Detached Value Probe in BC (`val_detach=True, val_dropout=0.25`, `v4_b4_06`)**:
   - **Largest single BC discovery of v4**: Detaching `value_head` gradients from the shared trunk `h` during BC pretraining (`h_val = dropout(h.detach(), 0.25)`) didn't just freeze `ValMSE` flat (`1.172 → 0.939`, **`-0.1674` total ValLoss**) — it **also dropped `PolLoss` by `-0.0509`** (`1.8969 → 1.8460`, `Move +0.7%`, `Bin +0.5%`, `Ang -0.06°`, `PR 39.9`) because game-outcome memorization gradients were actively corrupting the shared policy representation!
   - In Stage 2 PPO (`rl/train/train_ppo.py`), `cfg.val_detach = False` and `cfg.val_dropout = 0.0` are automatically restored so the critic trains freely on live rollouts.
3. **Zero-Init Policy-Only Action Queries (`[MOVE_Q, AIM_Q]`, `v4_b4_02`, `+262k` params)**:
   - Appends 2 learnable query tokens (`MOVE_Q` for dodging/positioning/ult, `AIM_Q` for aim bin/delta/fire) that cross-attend over all 51 tokens across all 4 U-Net layers and add zero-initialized residual deltas onto `h`:
     $$h_{\text{mv}} = \operatorname{RMSNorm}(h + W_{\text{mv}} q_{\text{move}}), \qquad h_{\text{am}} = \operatorname{RMSNorm}(h + W_{\text{am}} q_{\text{aim}})$$
   - Isolated gain on top of `val_detach`: **`-0.0380` ValLoss / `-0.0436` PolLoss** (`Move 53.5%`, `Bin 92.3%`, `Ang 1.36°`), while zero-init + `val_detach` completely cured Batch 3's trunk `PR` collapse (`3.2 → 35.4`).
   - *(Ablation note: dropping `VAL_Q` from Batch 2 and dropping 4-query `[FIRE_Q, ULT_Q]` from Batch 5 confirmed 2 queries `[MOVE_Q, AIM_Q]` is the strict optimum.)*
4. **Zero-Init Scalar FiLM Conditioning (`sc_film`, `v4_b5_06`, `+131k` params)**:
   - Projects `s_feat [256] → (γ, β) [2 × 256]` (zero-initialized so layer 0 starts as exact identity) and modulates every entity, spatial, and query token before entering the Transformer:
     $$e \leftarrow \big(e \odot (1 + \gamma) + \beta\big) \odot \text{mask}$$
   - Every bullet, foe, and terrain tile immediately "knows" your HP, cooldowns, mastery, and ult state on layer 0 — adding another **`-0.0331` ValLoss / `-0.0351` PolLoss** (`2.2775 → 2.2444`, `PolLoss 1.7673`, `Move 53.6%`, `Bin 92.7%`, `Ang 1.35°`, `Fire 98.3%`) for `+1s/ep`.
5. **Zero-Sync Systems & SDPA Stack (`v4_b3_05` → `v4_b5_06`)**:
   - `F.scaled_dot_product_attention` (explicit `bf16` `q/k/v` alignment; `0.00e+00` fp32 parity with manual attention) + `torch.compile` + 8-thread pinned-memory `AsyncBatchPrefetcher` + branchless GPU `D2SymmetryAug` + `torch._foreach` EMA + fused CUDA AdamW + `bs=2048, mLR=0.03, mWD=0.01`.
   - Cut BC epoch time **`178s → 43s`** (**`4.1×` faster**) and cut PPO `opt` time roughly in half.

#### Exact `v4_large` Parameter Budget (`9,998,350` params)

| Stage | Submodules | Parameters | Share | Optimizer (BC) |
|---|---|---:|---:|---|
| **1. Spatial 2D CNN** | `conv1..conv3b`, `spatial_fc`, `sp_tok_proj`, `sp_pos_emb` | `1,319,888` | **13.2%** | AdamW (convs) + Muon (`spatial_fc`, `sp_tok_proj`) |
| **2. Scalar + FiLM** | `sc_fc1`, `sc_fc2`, `sc_tok_proj`, `sc_film` | `287,999` | **2.9%** | AdamW (`sc_fc1`, biases) + Muon (`sc_fc2`, `sc_tok_proj`, `sc_film`) |
| **3. 51-Tok U-Net Transformer** | `ent_in`, 4× `PGTransformerBlock` (SDPA), `skip_weights`, `ent_pool_score`, `ent_out`, `act_q_emb` | `3,390,116` | **33.9%** | **NS5 Muon** (2D projections) + AdamW (1D scales/embs) |
| **4. SwiGLU Fusion Trunk** | `fuse_fc`, 4× `PGResMLPBlock` (`512 → 672` SwiGLU) | `4,659,712` | **46.6%** | **NS5 Muon** (2D matrices) + AdamW (1D scales) |
| **5. Policy Queries & Heads** | `act_q_move_proj`, `act_q_aim_proj`, 7 actor-critic heads + `aim_delta_log_std` | `340,635` | **3.4%** | Muon (`act_q_*_proj`) + AdamW (output heads) |
| **Total** | **`RicochetNet(v4_large)`** | **`9,998,350`** | **100.0%** | **`9.24M` Muon / `0.76M` AdamW** |

---

## 4. What We Tested and Dropped (Do Not Repeat)

| Tested Idea | Batch | Result vs Control | Why Dropped |
|---|---|---|---|
| Dual-Scale 2D Hydra CNN (`k=3 + dil-k=5`) | v3 B1 (`ric005`) | `+0.0240` | Standard residual 2D convs beat gated dilated convs. |
| Polar Express Muon (PG PR #1787) | v3 B2 (`ric002p`) | `+0.0457` | Overfit harder than standard NS5 Muon. |
| Circular Soft Aim CE (`sigma=0.6`) | v3 B2 (`ric012`) | `+0.5684` | Adds hard-CE entropy floor; sharp 64-bin hard CE is better. |
| Depth Recurrence ×2 (PG PR #1394) | v3 B3 (`ric014`) | `+0.0310` | Slower and worse than distinct U-Net layers. |
| Trunk Dropout (`0.05`) + `mWD=0.03` | v3 B3 (`ric013b`) | `+0.0509` | Hurts policy heads (unlike `val_dropout` on detached value probe). |
| NeonBench `neon046` QKV Intent Gate | v3 B3 (`ric015`) | `+0.0783` | Standard `g_proj(h)` attention output gate clearly wins. |
| Soft-Conditioned Joint Action Heads | v3 B3 (`ric017`) | `+0.0830` | Overfit `ValMSE`; parallel `[MOVE_Q, AIM_Q]` queries beat sequential heads. |
| Pure Parameter Scaling (`16.6M` / `27.8M`) | v4 B1 (`v4_002/003`) | `-0.004` / `+0.010` | Saturates at `~10M` and runs `1.65×–1.9×` slower. |
| V-Residual (`v_mix`) + 4-Query Cross-Pool | v4 B1 (`v4_004`) | `+0.027` | Regressed vs standard 4-head attentive pooling. |
| Sparse Top-2 MoE Trunk (`29.7M`, 4 Experts) | v4 B1 (`v4_006`) | `+0.024` | Overfits and triples params with no policy gain. |
| WSD LR Schedule (under `600s` + EMA `0.998`) | v4 B2 (`v4_b2_02`) | `+0.0162` | Short tail decay prevents `EMA=0.998` from settling; Cosine wins. |
| 2D Geometric Attention Bias (`v1` & `v2`) | v4 B2/B3 (`b2_02`, `b3_02`) | `+0.020` at `9.6M` | Helped at `16.6M` (`v4_005`), but `+10s/ep` overhead loses under `600s` at `9.6M`. |
| `VAL_Q` Action Query Token | v4 B2 (`v4_b2_05`) | `ValMSE 1.016`, `PR 13.3` | Dedicated value query memorized 6k game outcomes; keep policy queries only. |
| High-Res `6×6` Spatial Tokens (`71` toks) | v4 B4 (`v4_b4_05`) | `+0.0457` vs `b4_02` | `4×4` strictly dominates `6×6` even under SDPA + `torch.compile`. |
| 4 Policy Queries `[MOVE,AIM,FIRE,ULT]` | v4 B5 (`v4_b5_02`) | `+0.0231` vs `b4_02` | 2 queries `[MOVE_Q, AIM_Q]` strictly better. |

---

## 5. Future Direction (`v5` Candidates)

With `v4_large` (`ppo_v4_large`) already **`+255 Elo` over `gen34`** (`81.2%`) and **`+330 Elo` over `EMBER-II`** (`87.0%`) and still climbing past `upd 530`, the next qualitative leaps are orthogonal to 1-frame layer tweaks:

1. **Temporal Memory (`v5` Recurrent GRU / 4-Frame Context)**: Carry a compact hidden state `h_gru [256]` in `m` across ticks so the bot can track cloaked opponents, read strafe rhythms, and adapt mid-round.
2. **3× Faster PPO (`train_ppo.py`)**: GPU-resident `obs_buf` (`0.95 GB` of `85.6 GB` VRAM) + `torch.compile(net)` + single-pass cached `bc_ref` log-probs (`1,720 → ~5,000+ SPS`).
3. **Prioritized Fictitious Self-Play (PFSP)**: Sample the hardest past neural snapshots (`sp_wr < 50%`) instead of uniform random snapshots once classical leagues are solved.
