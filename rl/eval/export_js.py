"""
Export a trained RicochetNet v2 checkpoint (.pt) to a 100% standalone, synchronous,
zero-dependency JavaScript bot defining `function decide(s, m)`.

Supports:
  --quant fp32  : exact float32 weights (zero quantization error)
  --quant int8  : Parameter-Golf style per-row symmetric int8 (~4x smaller file, very low drift!)
"""

from __future__ import annotations

import argparse
import base64
import json
import sys
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import torch

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rl.models.net import ModelConfig, RicochetNet


def pack_weights(state_dict: Dict[str, torch.Tensor], quant: str) -> Tuple[List[Dict], bytes]:
    manifest = []
    chunks = []
    byte_offset = 0

    for name, tensor in state_dict.items():
        if name == "aim_delta_log_std":
            continue
        arr = tensor.detach().cpu().float().contiguous().numpy()
        numel = int(arr.size)

        # Per-row symmetric int8 for large hidden >=2D matrices; keep small/sensitive layers
        # (convs, input projections, FiLM, output heads) in exact fp32 for ultra-low logit drift!
        is_sensitive = (
            numel < 65536
            or name.startswith(("conv", "ent_in", "sc_fc", "sc_film", "sp_tok", "sc_tok"))
            or "_head." in name
        )
        if quant == "int8" and arr.ndim >= 2 and arr.shape[0] > 1 and not is_sensitive:
            rows = arr.shape[0]
            cols = numel // rows
            mat = arr.reshape(rows, cols)
            max_abs = np.max(np.abs(mat), axis=1)
            scales = np.where(max_abs > 1e-8, max_abs / 127.0, 1.0).astype("<f4")
            q = np.clip(np.round(mat / scales[:, None]), -127, 127).astype(np.int8)

            # Pack scales (fp32) then quantized bytes (i8)
            pad = (4 - (byte_offset % 4)) % 4
            if pad:
                chunks.append(b"\x00" * pad)
                byte_offset += pad
            scale_off = byte_offset
            s_bytes = scales.tobytes()
            chunks.append(s_bytes)
            byte_offset += len(s_bytes)

            q_off = byte_offset
            q_bytes = q.tobytes()
            chunks.append(q_bytes)
            byte_offset += len(q_bytes)

            manifest.append(
                {
                    "name": name,
                    "dtype": "i8row",
                    "offset": q_off,
                    "scale_offset": scale_off,
                    "rows": rows,
                    "cols": cols,
                    "len": numel,
                }
            )
        else:
            pad = (4 - (byte_offset % 4)) % 4
            if pad:
                chunks.append(b"\x00" * pad)
                byte_offset += pad
            raw = arr.reshape(-1).astype("<f4").tobytes()
            manifest.append(
                {
                    "name": name,
                    "dtype": "f32",
                    "offset": byte_offset,
                    "len": numel,
                }
            )
            chunks.append(raw)
            byte_offset += len(raw)

    return manifest, b"".join(chunks)


JS_INFERENCE_RUNTIME_V2 = r"""
// ============================================================================
// Pure-JS RicochetNet v2 Inference Runtime (Parameter-Golf architecture)
// Exact match to rl/models/net.py
// ============================================================================
function _rlDecodeBase64(b64) {
  if (typeof Buffer !== "undefined") {
    const b = Buffer.from(b64, "base64");
    const ab = new ArrayBuffer(b.length);
    new Uint8Array(ab).set(b);
    return ab;
  }
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

const _RL_W = (() => {
  const ab = _rlDecodeBase64(_RL_WEIGHTS_B64);
  const map = {};
  for (let i = 0; i < _RL_MANIFEST.length; i++) {
    const m = _RL_MANIFEST[i];
    if (m.dtype === "f32") {
      map[m.name] = new Float32Array(ab, m.offset, m.len);
    } else {
      const scales = new Float32Array(ab, m.scale_offset, m.rows);
      const q = new Int8Array(ab, m.offset, m.len);
      const out = new Float32Array(m.len);
      const rows = m.rows, cols = m.cols;
      for (let r = 0; r < rows; r++) {
        const sc = scales[r];
        const base = r * cols;
        for (let c = 0; c < cols; c++) out[base + c] = q[base + c] * sc;
      }
      map[m.name] = out;
    }
  }
  return map;
})();

function _rlConv2d3x3(inp, cin, hin, win, W, B, cout, stride, pad) {
  const hout = ((hin + 2 * pad - 3) / stride + 1) | 0;
  const wout = ((win + 2 * pad - 3) / stride + 1) | 0;
  const out = new Float32Array(cout * hout * wout);
  const inHW = hin * win;
  const outHW = hout * wout;
  for (let oc = 0; oc < cout; oc++) {
    const bias = B[oc];
    const wOcOff = oc * cin * 9;
    const outOcOff = oc * outHW;
    for (let oy = 0; oy < hout; oy++) {
      const iyBase = oy * stride - pad;
      const outRowOff = outOcOff + oy * wout;
      for (let ox = 0; ox < wout; ox++) {
        const ixBase = ox * stride - pad;
        let acc = bias;
        for (let ic = 0; ic < cin; ic++) {
          const wOff = wOcOff + ic * 9;
          const inChOff = ic * inHW;
          for (let ky = 0; ky < 3; ky++) {
            const iy = iyBase + ky;
            if (iy < 0 || iy >= hin) continue;
            const inRow = inChOff + iy * win;
            const wRow = wOff + ky * 3;
            for (let kx = 0; kx < 3; kx++) {
              const ix = ixBase + kx;
              if (ix < 0 || ix >= win) continue;
              acc += inp[inRow + ix] * W[wRow + kx];
            }
          }
        }
        out[outRowOff + ox] = acc;
      }
    }
  }
  return out;
}

function _rlReluInplace(x) {
  for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0;
  return x;
}

function _rlReluSqInplace(x) {
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    x[i] = v > 0 ? v * v : 0;
  }
  return x;
}

function _rlAddRelu(a, b) {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const v = a[i] + b[i];
    out[i] = v > 0 ? v : 0;
  }
  return out;
}

function _rlLinear(x, inDim, outDim, W, B, xOff) {
  const off = xOff || 0;
  const out = new Float32Array(outDim);
  const n4 = inDim & ~3;
  for (let o = 0; o < outDim; o++) {
    let a0 = B ? B[o] : 0, a1 = 0, a2 = 0, a3 = 0;
    const wOff = o * inDim;
    let i = 0;
    for (; i < n4; i += 4) {
      const xi = off + i, wi = wOff + i;
      a0 += x[xi] * W[wi];
      a1 += x[xi + 1] * W[wi + 1];
      a2 += x[xi + 2] * W[wi + 2];
      a3 += x[xi + 3] * W[wi + 3];
    }
    let acc = a0 + a1 + a2 + a3;
    for (; i < inDim; i++) acc += x[off + i] * W[wOff + i];
    out[o] = acc;
  }
  return out;
}

function _rlRMSNorm(x, dim, xOff) {
  const off = xOff || 0;
  let sq = 0;
  for (let i = 0; i < dim; i++) {
    const v = x[off + i];
    sq += v * v;
  }
  const inv = 1.0 / Math.sqrt(sq / dim + 1e-6);
  const out = new Float32Array(dim);
  for (let i = 0; i < dim; i++) out[i] = x[off + i] * inv;
  return out;
}

function _rlRMSNormInplace(x, dim, xOff) {
  const off = xOff || 0;
  let sq = 0;
  for (let i = 0; i < dim; i++) {
    const v = x[off + i];
    sq += v * v;
  }
  const inv = 1.0 / Math.sqrt(sq / dim + 1e-6);
  for (let i = 0; i < dim; i++) x[off + i] *= inv;
}

function _rlSoftcapInplace(x, cap) {
  const invCap = 1.0 / cap;
  for (let i = 0; i < x.length; i++) x[i] = cap * Math.tanh(x[i] * invCap);
  return x;
}

function _rlAdaptiveAvgPool2d(inp, C, H, W, outH, outW) {
  const out = new Float32Array(C * outH * outW);
  const inHW = H * W;
  const outHW = outH * outW;
  for (let c = 0; c < C; c++) {
    const cIn = c * inHW;
    const cOut = c * outHW;
    for (let oy = 0; oy < outH; oy++) {
      const y0 = Math.floor((oy * H) / outH);
      const y1 = Math.ceil(((oy + 1) * H) / outH);
      for (let ox = 0; ox < outW; ox++) {
        const x0 = Math.floor((ox * W) / outW);
        const x1 = Math.ceil(((ox + 1) * W) / outW);
        let sum = 0, cnt = 0;
        for (let y = y0; y < y1; y++) {
          const row = cIn + y * W;
          for (let x = x0; x < x1; x++) {
            sum += inp[row + x];
            cnt++;
          }
        }
        out[cOut + oy * outW + ox] = cnt > 0 ? sum / cnt : 0;
      }
    }
  }
  return out;
}

function _rlPGTransformerBlock(x, x0, T, D, H, mlpMult, mask, prefix) {
  const Dh = (D / H) | 0;
  const scale = 1.0 / Math.sqrt(Dh);
  const W = _RL_W;
  const isSwiglu = _RL_CFG.mlp_act === "swiglu";
  const isParallel = !!_RL_CFG.parallel_resid;

  const qW = W[prefix + ".q_proj.weight"];
  const kW = W[prefix + ".k_proj.weight"];
  const vW = W[prefix + ".v_proj.weight"];
  const gW = W[prefix + ".g_proj.weight"], gB = W[prefix + ".g_proj.bias"];
  const oW = W[prefix + ".o_proj.weight"];
  const qGain = W[prefix + ".q_gain"];
  const attnScale = W[prefix + ".attn_scale"];
  const mlpScale = W[prefix + ".mlp_scale"];
  const residMix = W[prefix + ".resid_mix"];
  const ff1W = W[prefix + ".ff1.weight"];
  const ffGateW = isSwiglu ? W[prefix + ".ff_gate.weight"] : null;
  const ff2W = W[prefix + ".ff2.weight"];
  const hidden = (ff1W.length / D) | 0;

  const mixed = new Float32Array(T * D);
  const Hbuf = new Float32Array(T * D);
  const Q = new Float32Array(T * D);
  const K = new Float32Array(T * D);
  const V = new Float32Array(T * D);

  for (let t = 0; t < T; t++) {
    if (mask[t] < 0.5) continue;
    const base = t * D;
    for (let j = 0; j < D; j++) {
      mixed[base + j] = residMix[j] * x[base + j] + residMix[D + j] * x0[base + j];
    }
    const h = _rlRMSNorm(mixed, D, base);
    Hbuf.set(h, base);
    const qt = _rlLinear(h, D, D, qW, null, 0);
    const kt = _rlLinear(h, D, D, kW, null, 0);
    const vt = _rlLinear(h, D, D, vW, null, 0);
    // Per-head QK-RMSNorm + q_gain
    for (let hd = 0; hd < H; hd++) {
      const hOff = hd * Dh;
      _rlRMSNormInplace(qt, Dh, hOff);
      const gain = qGain[hd];
      for (let j = 0; j < Dh; j++) qt[hOff + j] *= gain;
      _rlRMSNormInplace(kt, Dh, hOff);
    }
    Q.set(qt, base);
    K.set(kt, base);
    V.set(vt, base);
  }

  const scores = new Float32Array(T);
  const attnOut = new Float32Array(D);
  const nextX = new Float32Array(T * D);

  for (let t = 0; t < T; t++) {
    if (mask[t] < 0.5) continue;
    const base = t * D;
    attnOut.fill(0);
    for (let hd = 0; hd < H; hd++) {
      const hOff = hd * Dh;
      let maxS = -1e30;
      for (let u = 0; u < T; u++) {
        if (mask[u] < 0.5) { scores[u] = -1e9; continue; }
        let dot = 0;
        const qBase = base + hOff;
        const kBase = u * D + hOff;
        for (let j = 0; j < Dh; j++) dot += Q[qBase + j] * K[kBase + j];
        const s = dot * scale;
        scores[u] = s;
        if (s > maxS) maxS = s;
      }
      let sumExp = 0;
      for (let u = 0; u < T; u++) {
        if (mask[u] < 0.5) { scores[u] = 0; }
        else {
          const e = Math.exp(scores[u] - maxS);
          scores[u] = e;
          sumExp += e;
        }
      }
      const invSum = sumExp > 0 ? 1.0 / sumExp : 0;
      for (let u = 0; u < T; u++) {
        const w = scores[u] * invSum;
        if (w === 0) continue;
        const vBase = u * D + hOff;
        for (let j = 0; j < Dh; j++) attnOut[hOff + j] += w * V[vBase + j];
      }
    }
    // Gated attention output
    const gate = _rlLinear(Hbuf, D, D, gW, gB, base);
    for (let j = 0; j < D; j++) attnOut[j] *= 1.0 / (1.0 + Math.exp(-gate[j]));

    const proj = _rlLinear(attnOut, D, D, oW, null, 0);
    for (let j = 0; j < D; j++) nextX[base + j] = mixed[base + j] + attnScale[j] * proj[j];

    let mlpIn, mlpOff;
    if (isParallel) {
      mlpIn = Hbuf;
      mlpOff = base;
    } else {
      mlpIn = _rlRMSNorm(nextX, D, base);
      mlpOff = 0;
    }
    let f1;
    if (isSwiglu) {
      f1 = _rlLinear(mlpIn, D, hidden, ff1W, null, mlpOff);
      const fg = _rlLinear(mlpIn, D, hidden, ffGateW, null, mlpOff);
      for (let j = 0; j < hidden; j++) {
        const gv = fg[j];
        f1[j] *= gv / (1.0 + Math.exp(-gv));
      }
    } else {
      f1 = _rlReluSqInplace(_rlLinear(mlpIn, D, hidden, ff1W, null, mlpOff));
    }
    const f2 = _rlLinear(f1, hidden, D, ff2W, null, 0);
    for (let j = 0; j < D; j++) nextX[base + j] += mlpScale[j] * f2[j];
  }
  return nextX;
}

function _rlForward(obsBuf) {
  const W = _RL_W;
  const C = _RL_CFG.cnn_base;
  const ED = _RL_CFG.entity_d_model;
  const EH = _RL_CFG.entity_heads;
  const EL = _RL_CFG.entity_layers;
  const EM = _RL_CFG.entity_mlp_mult;
  const TD = _RL_CFG.trunk_dim;
  const TB = _RL_CFG.trunk_blocks;
  const CAP = _RL_CFG.logit_softcap;
  const isSwiglu = _RL_CFG.mlp_act === "swiglu";
  const maxEnt = _RL_CFG.max_ent_tokens || RL_SPEC.MAX_ENT;
  const useSp = !!_RL_CFG.spatial_tokens;
  const spG = _RL_CFG.spatial_grid || 4;
  const nSp = useSp ? spG * spG : 0;
  const useSc = !!_RL_CFG.scalar_token;
  const nSc = useSc ? 1 : 0;
  const nAq = _RL_CFG.action_queries === "policy" ? 2 : (_RL_CFG.action_queries === true ? 3 : 0);
  const T = maxEnt + nSp + nSc + nAq;

  const scalars = obsBuf.subarray(RL_SPEC.OFF_SCALAR, RL_SPEC.OFF_GRID);
  const grid = obsBuf.subarray(RL_SPEC.OFF_GRID, RL_SPEC.OFF_ENT);
  const entities = obsBuf.subarray(RL_SPEC.OFF_ENT, RL_SPEC.OFF_MASK);
  const entMask = obsBuf.subarray(RL_SPEC.OFF_MASK, RL_SPEC.TOTAL_FLOATS);

  // 1. Spatial CNN
  let g = _rlReluInplace(_rlConv2d3x3(grid, 10, 24, 24, W["conv1.weight"], W["conv1.bias"], C, 2, 1));
  g = _rlReluInplace(_rlConv2d3x3(g, C, 12, 12, W["conv2.weight"], W["conv2.bias"], C * 2, 2, 1));
  const g2b = _rlConv2d3x3(g, C * 2, 6, 6, W["conv2b.weight"], W["conv2b.bias"], C * 2, 1, 1);
  const g6 = _rlAddRelu(g, g2b);
  let g3 = _rlReluInplace(_rlConv2d3x3(g6, C * 2, 6, 6, W["conv3.weight"], W["conv3.bias"], C * 4, 2, 1));
  const g3b = _rlConv2d3x3(g3, C * 4, 3, 3, W["conv3b.weight"], W["conv3b.bias"], C * 4, 1, 1);
  g3 = _rlAddRelu(g3, g3b);
  const gFeat = _rlReluInplace(_rlRMSNorm(_rlLinear(g3, C * 4 * 9, 384, W["spatial_fc.weight"], W["spatial_fc.bias"], 0), 384, 0));

  // 2. Scalars (needed before Transformer for scalar_token & scalar_film)
  const sc1 = _rlReluSqInplace(_rlRMSNorm(_rlLinear(scalars, RL_SPEC.SCALAR_DIM, 256, W["sc_fc1.weight"], W["sc_fc1.bias"], 0), 256, 0));
  const sFeat = _rlReluInplace(_rlRMSNorm(_rlLinear(sc1, 256, 256, W["sc_fc2.weight"], W["sc_fc2.bias"], 0), 256, 0));

  // 3. Build unified token sequence [Active Entities | Spatial | Scalar | Policy Queries]
  let e = new Float32Array(T * ED);
  const mask = new Float32Array(T);
  let validCount = 0;
  let tokCursor = 0;

  for (let t = 0; t < maxEnt; t++) {
    const m = entMask[t];
    mask[tokCursor] = m;
    if (m >= 0.5) {
      validCount++;
      const lin = _rlLinear(entities, RL_SPEC.ENT_DIM, ED, W["ent_in.weight"], W["ent_in.bias"], t * RL_SPEC.ENT_DIM);
      const rn = _rlRMSNorm(lin, ED, 0);
      e.set(rn, tokCursor * ED);
    }
    tokCursor++;
  }

  if (useSp) {
    const gSp = spG !== 6 ? _rlAdaptiveAvgPool2d(g6, C * 2, 6, 6, spG, spG) : g6;
    const spW = W["sp_tok_proj.weight"], spB = W["sp_tok_proj.bias"], spPos = W["sp_pos_emb"];
    const cellBuf = new Float32Array(C * 2);
    for (let sIdx = 0; sIdx < nSp; sIdx++) {
      for (let ch = 0; ch < C * 2; ch++) cellBuf[ch] = gSp[ch * nSp + sIdx];
      const proj = _rlLinear(cellBuf, C * 2, ED, spW, spB, 0);
      const posOff = sIdx * ED;
      for (let j = 0; j < ED; j++) proj[j] += spPos[posOff + j];
      _rlRMSNormInplace(proj, ED, 0);
      e.set(proj, tokCursor * ED);
      mask[tokCursor] = 1.0;
      validCount++;
      tokCursor++;
    }
  }

  if (useSc) {
    const scTok = _rlRMSNorm(_rlLinear(sFeat, 256, ED, W["sc_tok_proj.weight"], W["sc_tok_proj.bias"], 0), ED, 0);
    e.set(scTok, tokCursor * ED);
    mask[tokCursor] = 1.0;
    validCount++;
    tokCursor++;
  }

  if (nAq > 0) {
    const aqEmb = W["act_q_emb"];
    for (let q = 0; q < nAq; q++) {
      const qTok = _rlRMSNorm(aqEmb, ED, q * ED);
      e.set(qTok, tokCursor * ED);
      mask[tokCursor] = 1.0;
      validCount++;
      tokCursor++;
    }
  }

  // Optional Layer-0 Scalar FiLM Conditioning
  if (_RL_CFG.scalar_film && W["sc_film.weight"]) {
    const film = _rlLinear(sFeat, 256, ED * 2, W["sc_film.weight"], W["sc_film.bias"], 0);
    for (let t = 0; t < T; t++) {
      if (mask[t] < 0.5) continue;
      const base = t * ED;
      for (let j = 0; j < ED; j++) e[base + j] = e[base + j] * (1.0 + film[j]) + film[ED + j];
    }
  }

  const e0 = new Float32Array(e);
  const numEnc = (EL / 2) | 0;
  const numDec = EL - numEnc;
  const skipW = W["skip_weights"];
  const skips = [];

  for (let i = 0; i < numEnc; i++) {
    e = _rlPGTransformerBlock(e, e0, T, ED, EH, EM, mask, "ent_blocks." + i);
    skips.push(e);
  }
  for (let i = 0; i < numDec; i++) {
    if (skips.length > 0) {
      const sk = skips.pop();
      const swOff = i * ED;
      const comb = new Float32Array(T * ED);
      for (let t = 0; t < T; t++) {
        if (mask[t] < 0.5) continue;
        const base = t * ED;
        for (let j = 0; j < ED; j++) comb[base + j] = e[base + j] + skipW[swOff + j] * sk[base + j];
      }
      e = comb;
    }
    e = _rlPGTransformerBlock(e, e0, T, ED, EH, EM, mask, "ent_blocks." + (numEnc + i));
  }

  for (let t = 0; t < T; t++) {
    if (mask[t] < 0.5) continue;
    _rlRMSNormInplace(e, ED, t * ED);
  }

  // Masked mean + 4-head attention pooling
  const eMean = new Float32Array(ED);
  const pScores = [new Float32Array(T), new Float32Array(T), new Float32Array(T), new Float32Array(T)];
  const pMax = [-1e30, -1e30, -1e30, -1e30];
  const psW = W["ent_pool_score.weight"], psB = W["ent_pool_score.bias"];
  const denom = validCount > 0 ? validCount : 1;

  for (let t = 0; t < T; t++) {
    if (mask[t] < 0.5) {
      for (let h = 0; h < 4; h++) pScores[h][t] = -1e9;
      continue;
    }
    const base = t * ED;
    for (let j = 0; j < ED; j++) eMean[j] += e[base + j];
    for (let h = 0; h < 4; h++) {
      let s = psB[h];
      const wOff = h * ED;
      for (let j = 0; j < ED; j++) s += e[base + j] * psW[wOff + j];
      pScores[h][t] = s;
      if (s > pMax[h]) pMax[h] = s;
    }
  }
  for (let j = 0; j < ED; j++) eMean[j] /= denom;

  const eCat = new Float32Array(ED * 5);
  eCat.set(eMean, 0);
  for (let h = 0; h < 4; h++) {
    let sum = 0;
    for (let t = 0; t < T; t++) {
      if (mask[t] < 0.5) pScores[h][t] = 0;
      else { pScores[h][t] = Math.exp(pScores[h][t] - pMax[h]); sum += pScores[h][t]; }
    }
    const inv = sum > 0 ? 1.0 / sum : 0;
    const dstOff = (h + 1) * ED;
    for (let t = 0; t < T; t++) {
      if (mask[t] < 0.5) continue;
      const w = pScores[h][t] * inv;
      const base = t * ED;
      for (let j = 0; j < ED; j++) eCat[dstOff + j] += w * e[base + j];
    }
  }
  const eFeat = _rlReluInplace(_rlRMSNorm(_rlLinear(eCat, ED * 5, 384, W["ent_out.weight"], W["ent_out.bias"], 0), 384, 0));

  // 4. Fusion trunk
  const fused = new Float32Array(1024);
  fused.set(gFeat, 0);
  fused.set(eFeat, 384);
  fused.set(sFeat, 768);
  let h = _rlRMSNorm(_rlLinear(fused, 1024, TD, W["fuse_fc.weight"], W["fuse_fc.bias"], 0), TD, 0);
  const h0 = new Float32Array(h);
  for (let b = 0; b < TB; b++) {
    const pfx = "trunk_blocks." + b;
    const rm = W[pfx + ".resid_mix"];
    const sc = W[pfx + ".scale"];
    const fc1W = W[pfx + ".fc1.weight"];
    const fc2W = W[pfx + ".fc2.weight"];
    const tHidden = (fc1W.length / TD) | 0;
    const mixed = new Float32Array(TD);
    for (let j = 0; j < TD; j++) mixed[j] = rm[j] * h[j] + rm[TD + j] * h0[j];
    const hn = _rlRMSNorm(mixed, TD, 0);
    let f1;
    if (isSwiglu) {
      f1 = _rlLinear(hn, TD, tHidden, fc1W, null, 0);
      const fg = _rlLinear(hn, TD, tHidden, W[pfx + ".fc_gate.weight"], null, 0);
      for (let j = 0; j < tHidden; j++) {
        const gv = fg[j];
        f1[j] *= gv / (1.0 + Math.exp(-gv));
      }
    } else {
      f1 = _rlReluSqInplace(_rlLinear(hn, TD, tHidden, fc1W, null, 0));
    }
    const f2 = _rlLinear(f1, tHidden, TD, fc2W, null, 0);
    for (let j = 0; j < TD; j++) mixed[j] += sc[j] * f2[j];
    h = mixed;
  }
  h = _rlRMSNorm(h, TD, 0);

  let hMv = h, hAm = h, hVl = h;
  if (nAq > 0) {
    const aqBase = (T - nAq) * ED;
    const dMv = _rlLinear(e, ED, TD, W["act_q_move_proj.weight"], null, aqBase);
    const dAm = _rlLinear(e, ED, TD, W["act_q_aim_proj.weight"], null, aqBase + ED);
    hMv = new Float32Array(TD);
    hAm = new Float32Array(TD);
    for (let j = 0; j < TD; j++) { hMv[j] = h[j] + dMv[j]; hAm[j] = h[j] + dAm[j]; }
    _rlRMSNormInplace(hMv, TD, 0);
    _rlRMSNormInplace(hAm, TD, 0);
    if (nAq === 3 && W["act_q_val_proj.weight"]) {
      const dVl = _rlLinear(e, ED, TD, W["act_q_val_proj.weight"], null, aqBase + 2 * ED);
      hVl = new Float32Array(TD);
      for (let j = 0; j < TD; j++) hVl[j] = h[j] + dVl[j];
      _rlRMSNormInplace(hVl, TD, 0);
    }
  }

  // 5. Heads (with logit softcap)
  const moveLogits = _rlSoftcapInplace(_rlLinear(hMv, TD, _RL_CFG.num_move, W["move_head.weight"], W["move_head.bias"], 0), CAP);
  const aimBinLogits = _rlSoftcapInplace(_rlLinear(hAm, TD, _RL_CFG.num_aim_bins, W["aim_bin_head.weight"], W["aim_bin_head.bias"], 0), CAP);
  const aimDeltaRaw = _rlLinear(hAm, TD, _RL_CFG.num_aim_bins, W["aim_delta_head.weight"], W["aim_delta_head.bias"], 0);
  const fireLogits = _rlSoftcapInplace(_rlLinear(hAm, TD, 2, W["fire_head.weight"], W["fire_head.bias"], 0), CAP);
  const ultLogits = _rlSoftcapInplace(_rlLinear(hMv, TD, 2, W["ult_head.weight"], W["ult_head.bias"], 0), CAP);
  const masteryLogits = _rlSoftcapInplace(_rlLinear(h, TD, _RL_CFG.num_mastery, W["mastery_head.weight"], W["mastery_head.bias"], 0), CAP);
  const value = _rlLinear(hVl, TD, 1, W["value_head.weight"], W["value_head.bias"], 0)[0];

  return { moveLogits, aimBinLogits, aimDeltaRaw, fireLogits, ultLogits, masteryLogits, value };
}

function _rlArgmax(arr) {
  let best = 0, bestV = arr[0];
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > bestV) {
      bestV = arr[i];
      best = i;
    }
  }
  return best;
}

const _RL_OBS_SCRATCH = new Float32Array(RL_SPEC.TOTAL_FLOATS);

function decide(s, m) {
  const mem = m || {};
  rlExtractObs(s, mem, _RL_OBS_SCRATCH);
  const out = _rlForward(_RL_OBS_SCRATCH);
  const moveIdx = _rlArgmax(out.moveLogits);
  const aimBin = _rlArgmax(out.aimBinLogits);
  const aimDelta = Math.tanh(out.aimDeltaRaw[aimBin]);
  const fire = out.fireLogits[1] > out.fireLogits[0];
  const ult = Boolean(s.me && s.me.ultReady) && (out.ultLogits[1] > out.ultLogits[0]);
  const masteryIdx = _rlArgmax(out.masteryLogits);
  return rlDecodeAction(moveIdx, aimBin, aimDelta, fire, ult, masteryIdx);
}
"""


def main():
    p = argparse.ArgumentParser(description="Export RicochetNet v2 checkpoint to standalone JS bot")
    p.add_argument("--ckpt", required=True, help="Path to .pt checkpoint")
    p.add_argument("--out", required=True, help="Output standalone .js file path")
    p.add_argument("--quant", default="fp32", choices=["fp32", "int8"], help="Weight encoding (fp32 or per-row int8)")
    args = p.parse_args()

    ckpt = torch.load(args.ckpt, map_location="cpu", weights_only=False)
    cfg = ModelConfig(**ckpt["model_config"])
    net = RicochetNet(cfg)
    net.load_state_dict(ckpt["model_state_dict"])
    net.eval()

    manifest, blob = pack_weights(net.state_dict(), args.quant)
    b64 = base64.b64encode(blob).decode("ascii")

    extract_js = (REPO_ROOT / "rl" / "features" / "extract.js").read_text(encoding="utf-8")
    extract_body = extract_js.replace('"use strict";', "")
    exp_idx = extract_body.find('if (typeof module !== "undefined")')
    if exp_idx != -1:
        extract_body = extract_body[:exp_idx]

    header = (
        f"// Auto-generated standalone Pure End-to-End RL v2 bot for Ricochet Arena\n"
        f"// Source checkpoint: {Path(args.ckpt).name} | quant={args.quant} | params={net.count_params():,}\n"
        f"const _RL_CFG = {json.dumps(net.export_config_dict())};\n"
        f"const _RL_MANIFEST = {json.dumps(manifest)};\n"
        f'const _RL_WEIGHTS_B64 = "{b64}";\n'
    )

    full_js = header + "\n" + extract_body + "\n" + JS_INFERENCE_RUNTIME_V2

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(full_js, encoding="utf-8")
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"[export_js] Exported {out_path} ({size_mb:.2f} MB, quant={args.quant}, params={net.count_params():,})")


if __name__ == "__main__":
    main()
