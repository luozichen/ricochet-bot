#!/usr/bin/env bash
set -euo pipefail

# Locate Node (supports nvm or PATH)
if ! command -v node >/dev/null 2>&1; then
  for cand in "$HOME"/.nvm/versions/node/*/bin "$HOME"/.local/node*/bin; do
    if [ -x "$cand/node" ]; then
      export PATH="$cand:$PATH"
      break
    fi
  done
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

echo "=== 1. Collect tiny BC dataset (8 games) ==="
node rl/train/collect_bc.js --games 8 --workers 4 --out rl/data/smoke_bc.bin

echo "=== 2. Stage 1 BC warm-start (tiny preset, 2 epochs) ==="
python3 rl/train/train_bc.py \
  --data rl/data/smoke_bc.bin \
  --out rl/runs/smoke_bc \
  --preset tiny \
  --epochs 2 \
  --batch-size 128 \
  --num-workers 0 \
  --device cpu

echo "=== 3. Stage 2 League PPO (2 workers x 2 envs, 50% league / 50% self-play) ==="
python3 rl/train/train_ppo.py \
  --init-ckpt rl/runs/smoke_bc/best.pt \
  --out rl/runs/smoke_ppo \
  --num-workers 2 \
  --envs-per-worker 2 \
  --rollout-steps 32 \
  --total-steps 256 \
  --minibatch-size 64 \
  --ppo-epochs 2 \
  --selfplay-frac 0.5 \
  --save-every 1 \
  --device cpu

echo "=== 4. Export Standalone JS (fp32 & int8) and verify exact PyTorch parity ==="
python3 rl/eval/export_js.py --ckpt rl/runs/smoke_ppo/latest.pt --out rl/exported/smoke_fp32.js --quant fp32
python3 rl/eval/export_js.py --ckpt rl/runs/smoke_ppo/latest.pt --out rl/exported/smoke_int8.js --quant int8
python3 rl/eval/verify_js_parity.py --ckpt rl/runs/smoke_ppo/latest.pt --js rl/exported/smoke_fp32.js --tol 1e-4
python3 rl/eval/verify_js_parity.py --ckpt rl/runs/smoke_ppo/latest.pt --js rl/exported/smoke_int8.js --tol 2e-1

echo "=== 5. Verify ONNX export (if onnx is installed) ==="
if python3 -c "import onnx" 2>/dev/null; then
  python3 rl/eval/export_onnx.py --ckpt rl/runs/smoke_ppo/latest.pt --out rl/exported/smoke.onnx
else
  echo "[smoke_test] Skipping ONNX export (pip install onnx onnxruntime on GPU server)"
fi

echo "=== ALL SMOKE TESTS PASSED! ==="
