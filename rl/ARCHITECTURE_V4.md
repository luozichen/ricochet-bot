# RicochetNet `v4_001` (`v3_large`) — Visual Architecture Guide

> [!TIP]
> **`v4_001`** (`RicochetNet v3_large`, **`9,604,110` parameters**) is the winning architecture discovered across 22 controlled ablations in `RicochetBench`. It combines a **Multi-Modal Spatial/Entity Encoder**, a **Parameter-Golf + NeonBench Unified U-Net Transformer**, and a **SwiGLU Fusion Trunk**, achieving **`90.9%` 64-bin aim accuracy (`1.54°`)** in pretraining and beating both **`gen34`** and **`judy/bot2.js`** by **`+182 Elo` (`74.0%`)** after RL.

---

## 1. The Big Picture: How the Bot "Sees" and "Thinks"

At every game tick (`0.1s`), the game state is packed into **`7,248` numbers** split across **three complementary "eyes"** — just like a human player glancing at their HUD, minimap, and individual bullets simultaneously:

1. **The Cockpit Dashboard (`scalars`, 96 floats)** — *"How healthy am I, what buffs/ult do I have, where are the walls around me, and where is my best shot?"*
2. **The Egocentric Minimap (`grid`, `10 × 24 × 24`)** — *"What does the terrain look like in a `720×720px` box centered on my tank?"*
3. **The Object Tracker (`entities`, `48 × 28` + `mask [48]`)** — *"Exactly where is every enemy, incoming bullet (including its next wall bounce!), ball lightning, item, and nearby wall segment?"*

```mermaid
flowchart TD
    IN["Raw Game State (7,248 floats / tick)"]

    IN --> SC_IN["Scalars [96] - Cockpit HUD, Lidar, Lead & Bank Shots"]
    IN --> GR_IN["Egocentric Grid [10, 24, 24] - 720x720px Terrain Radar"]
    IN --> EN_IN["Entities [48, 28] + Mask [48] - Foes, Bullets, Walls, Items"]

    subgraph CNN_BOX["1. Spatial 2D CNN (1.32M params - 13.7%)"]
        GR_IN --> C1["Conv1 3x3 s=2 -> [48, 12, 12]"]
        C1 --> C2["Conv2 3x3 s=2 + ResConv2b -> g6 [96, 6, 6]"]
        C2 --> C3["Conv3 3x3 s=2 + ResConv3b -> g3 [192, 3, 3]"]
        C3 --> SFC["Flatten + Linear + RMSNorm -> g_feat [384]"]
        C2 --> POOL4["AvgPool 4x4 + Linear + PosEmb -> 16 Spatial Tokens [16, 256]"]
    end

    subgraph SC_BOX["2. Scalar Encoder (0.16M params - 1.6%)"]
        SC_IN --> S1["Linear 96->256 + RMSNorm + ReLU^2"]
        S1 --> S2["Linear 256->256 + RMSNorm + ReLU -> s_feat [256]"]
        S2 --> SCTOK["Linear 256->256 + RMSNorm -> 1 Self Token [1, 256]"]
    end

    subgraph TX_BOX["3. Unified 65-Token U-Net Transformer (3.39M params - 35.3%)"]
        EN_IN --> E_IN["Linear 28->256 + RMSNorm -> 48 Entity Tokens [48, 256]"]
        E_IN --> CAT["Concat All Tokens -> x0 [65, 256]"]
        POOL4 --> CAT
        SCTOK --> CAT
        CAT --> ENC1["Enc Block 0 (GatedAttn || SwiGLU)"]
        ENC1 --> ENC2["Enc Block 1 (GatedAttn || SwiGLU)"]
        ENC2 --> DEC1["Dec Block 2 (+ Skip from Enc 1)"]
        ENC2 -. "skip_weights[0]" .-> DEC1
        DEC1 --> DEC2["Dec Block 3 (+ Skip from Enc 0)"]
        ENC1 -. "skip_weights[1]" .-> DEC2
        DEC2 --> EPOOL["Masked Mean + 4-Head Attn Pool -> [1280] -> e_feat [384]"]
    end

    subgraph TRUNK_BOX["4. SwiGLU Fusion Trunk (4.66M params - 48.5%)"]
        SFC --> FUSE["Concat [g_feat 384, e_feat 384, s_feat 256] = [1024]"]
        EPOOL --> FUSE
        S2 --> FUSE
        FUSE --> FFC["Linear 1024->512 + RMSNorm -> h0 [512]"]
        FFC --> TB["4x SwiGLU Residual MLP Blocks (with resid_mix to h0)"]
        TB --> HOUT["Final RMSNorm -> h [512]"]
    end

    subgraph HEADS_BOX["5. Softcapped Actor + Critic Heads (0.08M params - 0.8%)"]
        HOUT --> H_MV["Move [17]: Stay + 16 compass dirs"]
        HOUT --> H_AB["Aim Bin [64]: 5.625 deg sectors"]
        HOUT --> H_AD["Aim Delta [64]: Fine offset in [-1, +1]"]
        HOUT --> H_FR["Fire [2] & Ult [2] & Mastery [3]"]
        HOUT --> H_VL["Critic Value V(s) [1]"]
    end
```

---

## 2. The Three "Eyes" (`7,248` Input Floats)

Why give the bot three different input formats instead of just pixels? Because **Ricochet Arena mixes continuous geometry (exact bullet bounce math) with dense 2D fields (organic growing Lava/Ice/Storm zones)**:

| Modality | Shape | Floats | What It Encodes Intuitively |
|---|---|---:|---|
| **Scalars** | `[96]` | `96` | Self `(x, y, vx, vy, aim, heading)`, HP / Shield / Ice Armor (`0..100`), Ult Ready / Stacks (`0..6`) / Cooldown (`0..20s`), **Ice Stasis** (encoded negative in lock slot), active buffs & debuffs, **8-ray wall clearance lidar**, **16-ray shortest hostile-zone exit vector**, **analytic direct lead-shot & best 1-bounce bank-shot direction**, weapon speed/range/bounces. |
| **Spatial Grid** | `[10, 24, 24]` | `5,760` | Always **centered on your tank** (`30px/cell` = `720×720px` window). 10 channels: `0` out-of-bounds, `1` wall proximity, `2` Lava, `3` Ice, `4` Storm, `5` Hostile-to-me zone, `6` Foes/Ghosts, `7` Enemy bullet tracks (`t=0, 0.1s, 0.2s` + post-bounce), `8` Enemy Ball Lightning danger aura, `9` Items/Medkits. |
| **Entity Set** | `[48, 28]` + `[48]` | `1,392` | Up to 48 exact objects (padded with `mask = 0`): **Foes & Cloaked Ghosts** (type 0, incl. `foe.iceStasis`), **Enemy/Own Bullets** (types 1–2, with exact closest-approach `tta`, `missDist`, and **1-bounce reflected `bounceTta`/`bounceMissDist`**), **Ball Lightnings** (type 3, with 2s Storm-Link phase), **Items** (type 4), and up to **14 nearest Wall Segments** (type 5). |

> [!NOTE]
> **Cloaked-Foe Ghost Memory**: Even though the network itself is single-frame (Markovian), `extract.js` maintains a tiny deterministic memory `m._rlFoeMem`. When a foe picks up Cloak and vanishes, their last known position is extrapolated forward as a **"ghost" entity** (`isGhost = 1`, decaying age) so the bot still knows where the invisible assassin is lurking!

---

## 3. Why the Unified 65-Token U-Net Transformer Works So Well

In our earlier **`v2`** bot (`9.57M`), the CNN and Entity Transformer ran **blind to each other** until the very end — the bullets and foes couldn't "talk" to the Lava/Ice/Storm terrain or to your tank's own HP/cooldowns until after everything was compressed into flat vectors.

**`v4_001` fixed this with Spatial + Scalar Cross-Attention (`65` unified tokens):**

```mermaid
flowchart LR
    T_ENT["48 Entity Tokens (Foes, Bullets, Walls, Items)"] --> SEQ["Unified Sequence: 65 Tokens x 256d"]
    T_SP["16 Spatial Tokens (4x4 Pooled Terrain Tiles + 2D PosEmb)"] --> SEQ
    T_SC["1 Self Token (HP, Buffs, Cooldowns, Ult, Lidar)"] --> SEQ

    SEQ --> ATTN["Full 65x65 Cross-Attention across 4 U-Net Layers"]

    ATTN --> EX1["Bullet token attends to Wall token -> Predicts exact bounce"]
    ATTN --> EX2["Foe token attends to 4x4 Ice/Lava tile -> Sees enemy trapped"]
    ATTN --> EX3["Self token attends to Medkit & Foe -> Decides fight vs heal"]
```

- **Why `4×4 = 16` spatial tokens instead of `6×6 = 36`?**
  In `RicochetBench` Batch 2, pooling the `6×6` CNN map down to `4×4` (`65` total tokens vs `85`) was both **slightly more accurate (`2.9676` vs `2.9825`)** AND **`1.42×` faster** (because self-attention is $O(T^2)$: $65^2 = 4,225$ pairs vs $85^2 = 7,225$ pairs!).
- **Why U-Net Skip Connections (`Enc 0 → Dec 3`, `Enc 1 → Dec 2`)?**
  Layers 0–1 act as an **encoder** (gathering local bullet-wall & foe-zone interactions) while Layers 2–3 act as a **decoder** (making global tactical decisions). Learned per-channel `skip_weights` let deep layers pull crisp raw geometry directly from early layers without dilution.
- **Why 4-Head Attention Pooling at the end?**
  Instead of averaging all 65 tokens into mush, the network learns **4 specialized "readout spotlights"** (plus masked mean = `5 × 256 = 1,280 → 384`) — e.g., one spotlight can focus on the #1 lethal bullet, one on the primary foe, one on escape terrain, and one on the highest-value item!

---

## 4. Inside One Transformer Block (`PGTransformerBlock`)

Every one of the 4 U-Net layers packs the best tricks we stole and ablated from **OpenAI Parameter Golf** and **NeonBench**:

```mermaid
flowchart TD
    X_IN["Layer Input x [B, 65, 256]"] --> MIX["Input-Residual Mix: a*x + b*x0"]
    X0_IN["Raw Token Embeddings x0"] -. "prevents geometry amnesia" .-> MIX
    MIX --> NORM["Parameter-Free RMSNorm -> h"]

    NORM --> QKV["Linear Q, K, V [8 heads x 32d]"]
    NORM --> GATE["Output Gate: sigmoid(W_g * h + b_g)"]
    NORM --> MLP_G["Parallel SwiGLU MLP: W2(SiLU(W_gate * h) * (W1 * h))"]

    QKV --> QKN["QK-RMSNorm + Learnable q_gain (init 2.5)"]
    QKN --> SCORE["Attention Scores: QK^T / sqrt(32) + Mask"]
    SCORE --> AV["Softmax(Scores) @ V"]
    AV --> GATED["Elementwise Multiply by Output Gate"]
    GATE --> GATED
    GATED --> OPROJ["Zero-Init Output Proj o_proj * attn_scale"]

    OPROJ --> ADD["Parallel Residual Sum: x + attn_delta + mlp_delta"]
    MLP_G --> MSCALE["Zero-Init ff2 * mlp_scale"]
    MSCALE --> ADD
    MIX --> ADD
    ADD --> MASKOUT["Apply Token Mask -> Layer Output"]
```

### Intuitive Role of Each Mechanism (Why Each Survived Ablation!)

| Mechanism | Source | Why It Matters in Ricochet Arena |
|---|---|---|
| **Input-Residual Mix (`resid_mix`)** | Parameter Golf | Blends `x0` back into every layer so exact bullet coordinates never wash out across depth. |
| **QK-RMSNorm + `q_gain`** | Parameter Golf | Stops attention logits from exploding during unstable RL updates; `q_gain` lets heads sharpen focus onto a single deadly bullet. |
| **Attention Output Gate (`σ(W_g h)`)** | PG PR #1667 / NeonBench | Acts as a per-channel noise valve — lets a token ignore irrelevant distant walls or empty slots completely. |
| **SwiGLU MLP (`SiLU(W_g h) ⊙ W_1 h`)** | NeonBench (`ric004`: `-0.017`) | Gated multiplicative reasoning beats `ReLU²` on conditional tactics (*"IF enemy is cloaked AND I have Fire Ult..."*). |
| **Parallel Attn + MLP Residuals** | PG PR #1529 (`ric016`) | Computes Attention and SwiGLU from the **same** `RMSNorm(x)` in parallel: **-6% wall time**, **fastest Ep 1 convergence (`-0.075`)**, highest Move% (`50.9%`), and **#1 zero-RL Elo**! |
| **Zero-Init Residual Outputs** | Parameter Golf | At initialization, every block starts as a clean identity pass (`o_proj = 0`, `ff2 = 0`), making deep Muon & PPO optimization effortless. |

> [!TIP]
> **How `v4_005`'s `2D Geometric Attention Bias` (+346 params) plugs straight in**: Right at the `Attention Scores` node, we add a tiny learned bias $B_{\text{geo}}(|x_i - x_j|, |y_i - y_j|, d_{ij})$ computed from the exact relative egocentric coordinates of all 48 entities + 16 spatial tiles! Because it uses $|x_i - x_j|$, $|y_i - y_j|$, and Euclidean distance $d_{ij}$, it is **100% invariant under `D2` flips/rotations** — and beat `v4_002` at every single epoch while keeping `ValMSE < 1.0`.

---

## 5. The SwiGLU Fusion Trunk & 7 Actor-Critic Heads

After the three encoders finish, their summaries are concatenated into a single **`1,024`-dim tactical state**:
- `g_feat` `[384]` (global `3×3` terrain layout from CNN)
- `e_feat` `[384]` (4-spotlight tactical entity/spatial readout from U-Net Transformer)
- `s_feat` `[256]` (cockpit self-state, lidar, lead/bank angles)

This `[1024]` vector projects to `[512]` (`h0`) and passes through **4 SwiGLU Residual MLP blocks** (each also mixing back `h0` via `resid_mix`), holding **48.5% of the model's parameters (`4.66M`)** — this is the bot's "decision cortex" that integrates dodging, positioning, aiming, and ult economy into one unified `h [512]` vector.

### How the 7 Output Heads Produce Exact Actions
Every discrete logit head passes through **Logit Softcapping**:
$$\tilde{z} = 15 \cdot \tanh\!\left(\frac{z}{15}\right)$$
This prevents extreme overconfident logits (`±50`) that cause PPO gradient explosions.

1. **Movement (`move_head`, 17 logits)**: `0` = stay still; `1..16` = 16 compass directions spaced every `22.5°`.
2. **Coarse-to-Fine Aiming (`aim_bin_head [64]` + `aim_delta_head [64]`)**:
   - First chooses which of **64 circular sectors** (`5.625°` wide) to aim into (`90.9%` accuracy!).
   - Then reads that chosen bin's continuous fine offset $\delta \in [-1, +1]$ (`tanh`) to pin the exact angle inside the sector:
     $$\theta = (b + 0.5 + 0.5\,\delta) \cdot \frac{2\pi}{64}$$
   - **Why factorized instead of direct `(cos, sin)` regression?** Because aiming in Ricochet Arena is **multi-modal** (e.g., direct shot at `30°` OR 1-bounce bank shot at `145°`!). Regressing `(cos, sin)` averages the two into a useless shot straight into a wall at `87°`, whereas 64-bin classification cleanly represents sharp multimodal spikes AND reaches **`1.54°` mean error**!
3. **Fire (`[2]`)**, **Ult (`[2]`, masked to `0` unless `ultReady`)**, **Mastery (`[3]`, active on Turn 1: `lava / storm / ice`)**.
4. **Critic Value (`value_head`, `[1]`)**: Predicts expected game outcome $V(s) \in [-1, +1]$ used by PPO's GAE advantage estimator.

---

## 6. Parameter Budget & Where Every Parameter Lives

Exact breakdown of **`v4_001` (`9,604,110` params)**:

| Stage | Submodules | Parameters | Share | Optimizer |
|---|---|---:|---:|---|
| **1. Spatial 2D CNN** | `conv1..conv3b`, `spatial_fc`, `sp_tok_proj`, `sp_pos_emb` | `1,319,888` | **13.7%** | AdamW (convs) + Muon (`spatial_fc`, `sp_tok_proj`) |
| **2. Scalar Encoder** | `sc_fc1`, `sc_fc2`, `sc_tok_proj` | `156,416` | **1.6%** | AdamW (`sc_fc1`) + Muon (`sc_fc2`, `sc_tok_proj`) |
| **3. U-Net Transformer** | `ent_in`, 4× `PGTransformerBlock`, `skip_weights`, `ent_pool_score`, `ent_out` | `3,389,604` | **35.3%** | **NS5 Muon** (2D projections) + AdamW (scales/gates) |
| **4. SwiGLU Fusion Trunk** | `fuse_fc`, 4× `PGResMLPBlock` (`512 → 672` SwiGLU) | `4,659,712` | **48.5%** | **NS5 Muon** (2D matrices) + AdamW (1D scales) |
| **5. Actor + Critic Heads** | `move`, `aim_bin`, `aim_delta`, `fire`, `ult`, `mastery`, `value` | `78,490` | **0.8%** | AdamW |
| **Total** | **`RicochetNet(v3_large)`** | **`9,604,110`** | **100.0%** | **`8.85M` Muon / `0.76M` AdamW** |

```mermaid
xychart-beta
    title "Parameter Distribution Across v4_001 Stages (Total: 9.60M)"
    x-axis ["Spatial CNN", "Scalar Enc", "U-Net Transformer", "SwiGLU Trunk", "Heads"]
    y-axis "Parameters (Millions)" 0 --> 5.0
    bar [1.32, 0.16, 3.39, 4.66, 0.08]
```

---

## 7. Why This Exact Stack Won (The Ablation Progression)

The architecture alone is only half the story — **how we train it** drove the biggest gains in `RicochetBench` (canonical validation loss on fixed 4k `gen34` split, then 6k `v2.2.0` split):

```mermaid
xychart-beta
    title "RicochetBench Validation Loss Progression (Lower is Better)"
    x-axis ["ric001 v2", "ric002 Muon", "ric010 4x4+SwiGLU", "ric011 +D2 Sym", "ric016 +EMA+Par", "v4_001 6k", "v4_005 +GeoBias"]
    y-axis "Validation Loss" 2.3 --> 3.2
    line [3.15, 3.01, 2.97, 2.58, 2.56, 2.47, 2.46]
```

1. **NS5 Muon Optimizer (`-0.140` val loss)**: Orthogonalizes 2D gradient updates via 5 Newton-Schulz steps on all `8.85M` hidden matrices — converged ~2× faster than AdamW and jumped zero-RL strength by `+137 Elo`.
2. **Exact 4-Fold `D2` Arena Symmetry (`-0.392` val loss, `-18.4σ`!)**: Every GPU batch randomly applies `{identity, flipX, flipY, rot180}` across all 7,248 features & 9 targets in `<0.2 ms` — **4× free physically exact training games** with zero disk cost.
3. **Cosine EMA `0.998` (`-0.247` at Ep 1, `-0.022` at Ep 6)**: Smooths out Muon step noise for zero inference cost.
4. **Why `9.60M` (`v4_001`) beat `16.6M` (`v4_002`) & `27.8M` (`v4_003`) on the Pareto frontier**: Scaling width/depth 3× gave `< 0.004` loss gain while running `1.65×–1.9×` slower — making **`9.60M` + `v4_005`'s 346-param 2D Geometric Attention Bias** our ideal fast, generalizable backbone for `v2.2.0` Recursive Pretraining and Stage 2 RL!
