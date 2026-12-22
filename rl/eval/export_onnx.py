"""
Export a trained RicochetNet checkpoint (.pt) to ONNX (.onnx) for fast CPU inference
via onnxruntime-node or Python onnxruntime.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.env.vec_env import ENT_DIM, GRID_C, GRID_S, MAX_ENT, SCALAR_DIM
from rl.models.net import ModelConfig, RicochetNet


class OnnxExportWrapper(nn.Module):
    def __init__(self, net: RicochetNet):
        super().__init__()
        self.net = net

    def forward(
        self,
        scalars: torch.Tensor,
        grid: torch.Tensor,
        entities: torch.Tensor,
        entity_mask: torch.Tensor,
    ):
        return self.net.forward_tensors(scalars, grid, entities, entity_mask)


def main():
    p = argparse.ArgumentParser(description="Export RicochetNet checkpoint to ONNX")
    p.add_argument("--ckpt", required=True, help="Path to .pt checkpoint")
    p.add_argument("--out", required=True, help="Output .onnx path")
    p.add_argument("--opset", type=int, default=17)
    args = p.parse_args()

    ckpt = torch.load(args.ckpt, map_location="cpu", weights_only=False)
    cfg = ModelConfig(**ckpt["model_config"])
    net = RicochetNet(cfg)
    net.load_state_dict(ckpt["model_state_dict"])
    net.eval()

    wrapper = OnnxExportWrapper(net)
    wrapper.eval()
    dummy_s = torch.randn(1, SCALAR_DIM, dtype=torch.float32)
    dummy_g = torch.randn(1, GRID_C, GRID_S, GRID_S, dtype=torch.float32)
    dummy_e = torch.randn(1, MAX_ENT, ENT_DIM, dtype=torch.float32)
    dummy_m = torch.ones(1, MAX_ENT, dtype=torch.float32)
    dummy_m[:, 12:] = 0.0

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    export_kwargs = dict(
        export_params=True,
        opset_version=args.opset,
        do_constant_folding=True,
        input_names=["scalars", "grid", "entities", "entity_mask"],
        output_names=[
            "move_logits",
            "aim_bin_logits",
            "aim_delta_means",
            "fire_logits",
            "ult_logits",
            "mastery_logits",
            "value",
        ],
        dynamic_axes={
            "scalars": {0: "batch"},
            "grid": {0: "batch"},
            "entities": {0: "batch"},
            "entity_mask": {0: "batch"},
            "move_logits": {0: "batch"},
            "aim_bin_logits": {0: "batch"},
            "aim_delta_means": {0: "batch"},
            "fire_logits": {0: "batch"},
            "ult_logits": {0: "batch"},
            "mastery_logits": {0: "batch"},
            "value": {0: "batch"},
        },
    )
    try:
        torch.onnx.export(wrapper, (dummy_s, dummy_g, dummy_e, dummy_m), str(out_path), external_data=False, **export_kwargs)
    except TypeError:
        torch.onnx.export(wrapper, (dummy_s, dummy_g, dummy_e, dummy_m), str(out_path), **export_kwargs)

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"[export_onnx] Exported {out_path} ({size_mb:.2f} MB, {net.count_params():,} params)")

    # Verify numerical parity if onnxruntime is installed
    try:
        import onnxruntime as ort

        sess = ort.InferenceSession(str(out_path), providers=["CPUExecutionProvider"])
        with torch.no_grad():
            pt_outs = wrapper(dummy_s, dummy_g, dummy_e, dummy_m)
        ort_outs = sess.run(
            None,
            {
                "scalars": dummy_s.numpy(),
                "grid": dummy_g.numpy(),
                "entities": dummy_e.numpy(),
                "entity_mask": dummy_m.numpy(),
            },
        )
        max_diff = max(float(np.max(np.abs(a.numpy() - b))) for a, b in zip(pt_outs, ort_outs))
        print(f"[export_onnx] ONNXRuntime parity verified: max_abs_diff = {max_diff:.2e}")
    except ImportError:
        print("[export_onnx] onnxruntime not installed locally; skipped parity check.")


if __name__ == "__main__":
    main()
