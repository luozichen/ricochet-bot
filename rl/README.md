# Ricochet Arena — Pure End-to-End Neural RL (`rl/`)

Self-contained neural network + reinforcement learning workspace for **Ricochet Arena — Terrain Edition**.
Lives alongside the classical + NNUE codebase without modifying any existing scripts or `vendor/ricochet-arena`.

## Architecture Overview

- **Canonical Feature Extractor (`rl/features/extract.js`)**: Zero-dependency JS encoder used identically by:
  1. BC dataset collection (`rl/train/collect_bc.js`)
  2. Parallel Node RL rollout workers (`rl/env/worker.js`)
  3. ONNX Runtime CPU bot (`rl/eval/onnx_bot.js`)
  4. Standalone JS exported bot (`rl/eval/export_js.py`)
  Guarantees **zero train/eval feature skew**.
- **Observation Tensors**:
  - `scalars`: `[64]` — self state, vitals, buffs, debuffs, ammo, ult, clock, nearest-foe summary.
  - `grid`: `[10, 24, 24]` — egocentric `720x720 px` (`30 px/cell`) local spatial map (OOB, walls, lava/ice/storm, hostile zones, foes, bullets+projection, ball lightning, items).
  - `entities`: `[32, 24]` + `entity_mask`: `[32]` — permutation-invariant entity set (foes, enemy/friendly bullets with exact TTA & miss distance, ball lightnings, items). Supports both **1v1 and 4-player FFA**.
- **Pure End-to-End Action Space**:
  - `move`: Discrete 17 (stay + 16 unit directions)
  - `aim_bin`: Discrete 64 (`5.625 deg` circular bins — handles multimodal direct + ricochet aim with no `+-pi` wrap)
  - `aim_delta`: Continuous fine offset in `[-pi/64, +pi/64]`
  - `fire`: Binary `{0, 1}`
  - `ult`: Binary `{0, 1}` (masked when `!ultReady`)
  - `mastery`: Turn-1 Discrete 3 (`lava`, `storm`, `ice`)
- **Model (`rl/models/net.py`)**: Spatial 2D ResNet + 2-layer Entity Transformer + Residual MLP fusion (~1.5M params default, ~0.4 ms/turn in ONNX Runtime CPU, ~5 ms/turn in pure JS).

## Quickstart (Local WSL or `gpu-server` 2x RTX 6000D)

### 0. Install Python / Node dependencies
```bash
# On GPU server (gpu-server):
pip install torch numpy onnx onnxruntime tqdm tensorboard
# Optional for fast Node ONNX eval:
npm install onnxruntime-node
```

### 1. Stage 1 — Behavior Cloning Warm-Start (from `gen34` / league teachers)
```bash
# Collect 4000 games of teacher trajectories (fast, parallel Node workers):
node rl/train/collect_bc.js --games 4000 --workers 32 --out rl/data/bc_gen34.bin

# Train BC warm-start on GPU:
python3 rl/train/train_bc.py --data rl/data/bc_gen34.bin --out rl/runs/bc_v1 --epochs 20 --batch-size 1024
```

### 2. Stage 2 — League PPO Self-Play on GPU
```bash
# Launch parallel Node actors + PyTorch PPO learner on CUDA:
python3 rl/train/train_ppo.py \
  --init-ckpt rl/runs/bc_v1/best.pt \
  --out rl/runs/ppo_v1 \
  --num-workers 32 \
  --envs-per-worker 4 \
  --total-steps 50000000
```

### 3. Export & Benchmark against Classical Gatekeepers
```bash
# Export to BOTH ONNX (fast Node eval) and Standalone JS (browser + multiblock.js):
python3 rl/eval/export_onnx.py --ckpt rl/runs/ppo_v1/latest.pt --out rl/exported/rl_v1.onnx
python3 rl/eval/export_js.py   --ckpt rl/runs/ppo_v1/latest.pt --out rl/exported/rl_v1.js

# Benchmark with existing acceptance suite:
node tools/multiblock.js rl/exported/rl_v1.js bot.js --pairs 300 --blocks 3 --start 900000 --workers 16
node tools/progression.js rl/exported/rl_v1.js
```
