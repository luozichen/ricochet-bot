# RicochetNet `v4_large` (`v4_b5_06`) — Visual Architecture Guide

> [!TIP]
> **`RicochetNet v4_large`** (`v4_b5_06`, **`9,998,350` parameters**) is the winning architecture discovered across **5 batches (30 controlled ablations)** of `RicochetBench v4` on the `v2.2.0` ruleset (`7f7d87e`). It upgrades `v3_large` with **Active-32 Entity Pruning (`51` toks)**, **Zero-Init Scalar FiLM Conditioning**, **Zero-Init Policy-Only Action Queries (`[MOVE_Q, AIM_Q]`)**, **Detached Value Probe** (in BC), and **SDPA** — dropping `600s` fixed-budget validation loss from **`2.5180 → 2.2444` (`-0.2736`)**, policy loss from **`2.0715 → 1.7673` (`-0.3042`)**, and hitting **`71.5%` (`+160 Elo`) vs `gen34` with 0 RL steps** and **`81.2%` (`+255 Elo`) vs `gen34` / `87.0%` (`+330 Elo`) vs `EMBER-II`** after Stage 2 PPO!
>
> *(For the full `v1 → v2 → v3 → v4` generational comparison and dropped ablations, see [`ARCHITECTURES.md`](ARCHITECTURES.md).)*

---

## 1. The Big Picture: How `v4_large` "Sees" and "Thinks"

At every game tick (`0.1s`), the `v2.2.0` game state is packed into **`7,248` numbers** split across **three complementary "eyes"**:

1. **The Cockpit Dashboard (`scalars`, 96 floats)** — *"How healthy am I, what buffs/stasis/ult do I have, where are the walls around me, and where is my best shot?"*
2. **The Egocentric Minimap (`grid`, `10 × 24 × 24`)** — *"What does the terrain look like in a `720×720px` box centered on my tank?"*
3. **The Active-32 Object Tracker (`entities[:, :32]`, `32 × 28` + `mask [32]`)** — *"Exactly where is every enemy, incoming bullet (including its next wall bounce!), ball lightning, item, and nearby wall segment?"* *(Pruning the 16 mostly-empty padding slots `32..47` gave a **`1.36×` free speedup** and `-0.038` ValLoss!)*

```mermaid
flowchart TD
    IN["Raw v2.2.0 Game State (7,248 floats / tick)"]

    IN --> SC_IN["Scalars [96] - Cockpit HUD, Lidar, Exit Grad, Lead & Bank Shots"]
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
        S2 --> FILM["Zero-Init Scalar FiLM: Linear 256->512 -> (gamma, beta)"]
    end

    subgraph TX_BOX["3. Unified 51-Token SDPA U-Net Transformer (3.39M params - 33.9%)"]
        EN_IN --> E_IN["Linear 28->256 + RMSNorm -> 32 Entity Tokens [32, 256]"]
        AQ_EMB["2 Policy Queries [MOVE_Q, AIM_Q] [2, 256]"] --> CAT
        E_IN --> CAT["Concat All Tokens -> [51, 256]"]
        POOL4 --> CAT
        SCTOK --> CAT
        CAT --> APPLY_FILM["Layer-0 FiLM: e * (1 + gamma) + beta -> x0 [51, 256]"]
        FILM --> APPLY_FILM
        APPLY_FILM --> ENC1["Enc Block 0 (SDPA GatedAttn || SwiGLU)"]
        ENC1 --> ENC2["Enc Block 1 (SDPA GatedAttn || SwiGLU)"]
        ENC2 --> DEC1["Dec Block 2 (+ Skip from Enc 1)"]
        ENC2 -. "skip_weights[0]" .-> DEC1
        DEC1 --> DEC2["Dec Block 3 (+ Skip from Enc 0)"]
        ENC1 -. "skip_weights[1]" .-> DEC2
        DEC2 --> EPOOL["Masked Mean + 4-Head Attn Pool -> [1280] -> e_feat [384]"]
        DEC2 --> AQ_OUT["Slice Last 2 Tokens -> aq_move [256], aq_aim [256]"]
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
        HMV --> H_MV["Move [17] & Ult [2] (softcap 15)"]
        HAM --> H_AB["Aim Bin [64] & Aim Delta [64] & Fire [2] (softcap 15)"]
        TB --> H_MA["Mastery [3] (softcap 15)"]
        TB --> H_VL["BC: h.detach() + Drop(0.25) | PPO: Live h -> Critic V(s) [1]"]
    end
```

---

## 2. The Three "Eyes" (`v2.2.0` — `7,248` Input Floats)

| Modality | Shape | Floats | What It Encodes Intuitively |
|---|---|---:|---|
| **Scalars** | `[96]` | `96` | Self `(x, y, vx, vy, aim, heading)`, HP / Shield / Ice Armor (`0..100`), Ult Ready / Stacks (`0..6`) / Cooldown (`0..20s`), **Ice Stasis** (`me.iceStasis`, negative lock slot), active buffs & debuffs, **8-ray wall clearance lidar**, **16-ray shortest hostile-zone exit vector**, **analytic direct lead-shot & best 1-bounce bank-shot**, weapon stats, **Storm-Link phase**. |
| **Spatial Grid** | `[10, 24, 24]` | `5,760` | Always **centered on your tank** (`30px/cell` = `720×720px` window). 10 channels: `0` OOB, `1` wall proximity, `2` Lava, `3` Ice, `4` Storm, `5` Hostile-to-me zone, `6` Foes/Ghosts, `7` Enemy bullet tracks (`t=0, 0.1s, 0.2s` + post-bounce), `8` Ball Lightning danger aura, `9` Items/Medkits. |
| **Active-32 Entities** | `[32, 28]` + `[32]` *(sliced from 48)* | `1,392` *(in buffer)* | Top-32 priority-sorted objects: **Foes & Cloaked Ghosts** (type 0, incl. `foe.iceStasis`), **Enemy/Own Bullets** (types 1–2, exact closest-approach `tta`, `missDist`, and **1-bounce `bounceTta`/`bounceMissDist`**), **Ball Lightnings** (type 3), **Items** (type 4), and up to **14 nearest Wall Segments** (type 5). |

> [!NOTE]
> **Cloaked-Foe Ghost Memory**: Even though `v4_large` is single-frame (Markovian), `extract.js` / `extract.hpp` maintains a deterministic memory `m._rlFoeMem` extrapolating cloaked foes as a decaying **"ghost" entity** (`isGhost = 1`).

---

## 3. What Makes `v4_large` (`v4_b5_06`) Special Over `v3_large`

### 3.1 Unified `51`-Token Sequence + Layer-0 Zero-Init Scalar FiLM
```mermaid
flowchart LR
    T_ENT["32 Active Entity Tokens"] --> SEQ["51 Tokens x 256d"]
    T_SP["16 Spatial Tokens (4x4)"] --> SEQ
    T_SC["1 Self Token"] --> SEQ
    T_AQ["2 Policy Queries: MOVE_Q, AIM_Q"] --> SEQ
    S_FILM["Zero-Init Scalar FiLM (gamma, beta) from s_feat"] --> MOD["e = (e * (1 + gamma) + beta) * mask"]
    SEQ --> MOD
    MOD --> ATTN["4-Layer SDPA U-Net Cross-Attention (51 x 51)"]
    ATTN --> OUT1["e_feat [384] via 4-Head Attn Pool -> Fusion Trunk"]
    ATTN --> OUT2["aq_move [256] -> Move & Ult Heads"]
    ATTN --> OUT3["aq_aim [256] -> Aim Bin, Aim Delta & Fire Heads"]
```

- **Active-32 Pruning (`65 → 51` tokens)**: Drops 16 mostly-empty padding slots (`1.36×` faster, `-0.0378` ValLoss).
- **Zero-Init Scalar FiLM (`+131k` params, `-0.0331` ValLoss / `-0.0351` PolLoss)**: Conditions *every* entity, spatial, and query token on your exact HP, cooldowns, ammo, and ult status at layer 0 — starting as an exact identity (`gamma=0, beta=0`) for effortless optimization.
- **Zero-Init Policy-Only Action Queries `[MOVE_Q, AIM_Q]` (`+262k` params, `-0.0380` ValLoss / `-0.0436` PolLoss)**:
  - `MOVE_Q` specializes in dodging bullets, wall clearance, and ult activation (`h_mv = rms_norm(h + W_mv * aq_move)`).
  - `AIM_Q` specializes in enemy lead/ricochet geometry and fire timing (`h_am = rms_norm(h + W_am * aq_aim)`).
  - Zero-initializing `W_mv` and `W_am` ensures the shared 4-layer fusion trunk `h` learns the full core representation (`PR = 30.3–35.4`) instead of collapsing!
- **Detached Value Probe in BC (`val_detach=True, val_dropout=0.25`, `-0.1674` ValLoss / `-0.0509` PolLoss)**:
  - During BC pretraining, detaching `value_head` from `h` stops game-outcome memorization gradients from corrupting the shared policy trunk (keeping `ValMSE` flat at `0.95` instead of exploding to `1.30`, AND boosting every policy head!).
  - During Stage 2 PPO (`rl/train/train_ppo.py`), `val_detach=False` and `val_dropout=0.0` are automatically set so the critic trains end-to-end on live rollouts.

---

## 4. Inside One `v4` Transformer Block (`PGTransformerBlock` with SDPA)

```mermaid
flowchart TD
    X_IN["Layer Input x [B, 51, 256]"] --> MIX["Input-Residual Mix: a*x + b*x0"]
    X0_IN["FiLM-Modulated x0"] -. "prevents geometry amnesia" .-> MIX
    MIX --> NORM["Parameter-Free RMSNorm -> h"]

    NORM --> QKV["Linear Q, K, V [8 heads x 32d]"]
    NORM --> GATE["Output Gate: sigmoid(W_g * h + b_g)"]
    NORM --> MLP_G["Parallel SwiGLU MLP: W2(SiLU(W_gate * h) * (W1 * h))"]

    QKV --> QKN["QK-RMSNorm + Learnable q_gain (init 2.5) -> cast to v.dtype"]
    QKN --> SDPA["F.scaled_dot_product_attention(Q, K, V, mask)"]
    SDPA --> GATED["Elementwise Multiply by Output Gate"]
    GATE --> GATED
    GATED --> OPROJ["Zero-Init Output Proj o_proj * attn_scale"]

    OPROJ --> ADD["Parallel Residual Sum: x + attn_delta + mlp_delta"]
    MLP_G --> MSCALE["Zero-Init ff2 * mlp_scale"]
    MSCALE --> ADD
    MIX --> ADD
    ADD --> MASKOUT["Apply Token Mask -> Layer Output"]
```

---

## 5. Parameter Budget (`9,998,350` params)

| Stage | Submodules | Parameters | Share | Optimizer (BC) |
|---|---|---:|---:|---|
| **1. Spatial 2D CNN** | `conv1..conv3b`, `spatial_fc`, `sp_tok_proj`, `sp_pos_emb` | `1,319,888` | **13.2%** | AdamW (convs) + Muon (`spatial_fc`, `sp_tok_proj`) |
| **2. Scalar + FiLM** | `sc_fc1`, `sc_fc2`, `sc_tok_proj`, `sc_film` | `287,999` | **2.9%** | AdamW (`sc_fc1`, biases) + Muon (`sc_fc2`, `sc_tok_proj`, `sc_film`) |
| **3. 51-Tok U-Net Transformer** | `ent_in`, 4× `PGTransformerBlock` (SDPA), `skip_weights`, `ent_pool_score`, `ent_out`, `act_q_emb` | `3,390,116` | **33.9%** | **NS5 Muon** (2D projections) + AdamW (1D scales/embs) |
| **4. SwiGLU Fusion Trunk** | `fuse_fc`, 4× `PGResMLPBlock` (`512 → 672` SwiGLU) | `4,659,712` | **46.6%** | **NS5 Muon** (2D matrices) + AdamW (1D scales) |
| **5. Policy Queries & Heads** | `act_q_move_proj`, `act_q_aim_proj`, 7 actor-critic heads + `aim_delta_log_std` | `340,635` | **3.4%** | Muon (`act_q_*_proj`) + AdamW (output heads) |
| **Total** | **`RicochetNet(v4_large)`** | **`9,998,350`** | **100.0%** | **`9.24M` Muon / `0.76M` AdamW** |

```mermaid
xychart-beta
    title "Parameter Distribution Across v4_large (Total: 10.00M)"
    x-axis ["Spatial CNN", "Scalar+FiLM", "51-Tok U-Net", "SwiGLU Trunk", "Queries+Heads"]
    y-axis "Parameters (Millions)" 0 --> 5.0
    bar [1.32, 0.29, 3.39, 4.66, 0.34]
```

---

## 6. `RicochetBench v4` `600s` Fixed-Budget Progression (`v2.2.0`)

```mermaid
xychart-beta
    title "RicochetBench v4 Fixed-600s ValLoss Progression (Lower is Better)"
    x-axis ["b2_01 Ctrl", "b2_04 Act32", "b3_05 Comp+SDPA", "b4_06 +ValDet", "b4_02 +Queries", "b5_06 +FiLM (v4)"]
    y-axis "Validation Loss (600s budget)" 2.20 --> 2.55
    line [2.5180, 2.4964, 2.4542, 2.3155, 2.2775, 2.2444]
```

1. **Active-32 Token Pruning (`b2_04`)**: `2.5180 → 2.4964` (`1.36×` faster).
2. **Zero-Sync Systems Stack (`b3_05`)**: `torch.compile` + SDPA + 8-thread pinned-memory async prefetcher + branchless GPU `D2` + `torch._foreach` EMA + fused AdamW → `2.4964 → 2.4542` (`178s → 43s/ep` at `bs=2048, mLR=0.03`).
3. **Detached Value Probe (`b4_06`)**: `2.4829 → 2.3155` (`-0.1674` ValLoss, `-0.0509` PolLoss).
4. **Zero-Init `[MOVE_Q, AIM_Q]` (`b4_02`)**: `2.3155 → 2.2775` (`-0.0380` ValLoss, `-0.0436` PolLoss).
5. **Zero-Init Scalar FiLM (`b5_06` = `v4_large`)**: **`2.2775 → 2.2444`** (`PolLoss 1.7673`, `Move 53.6%`, `Bin 92.7%`, `Ang 1.35°`, `Fire 98.3%`, `PR 30.3`).
