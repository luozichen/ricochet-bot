"""
Multi-process Vectorized Environment wrapper over parallel Node.js engine workers.

Spawns N Node worker processes (each running K Ricochet Arena games) and
exchanges flat binary Float32 frames over pipes for zero-drift, high-throughput
RL rollouts.
"""

from __future__ import annotations

import os
import shutil
import struct
import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

# Must match rl/features/extract.js RL_SPEC (v2)
SCALAR_DIM = 96
GRID_C = 10
GRID_S = 24
GRID_LEN = GRID_C * GRID_S * GRID_S  # 5760
MAX_ENT = 48
ENT_DIM = 28
ENT_LEN = MAX_ENT * ENT_DIM          # 1344
MASK_LEN = MAX_ENT                   # 48
OBS_FLOATS = SCALAR_DIM + GRID_LEN + ENT_LEN + MASK_LEN  # 7248
OBS_BYTES = OBS_FLOATS * 4
INFO_FLOATS = 8

OFF_SCALAR = 0
OFF_GRID = SCALAR_DIM
OFF_ENT = OFF_GRID + GRID_LEN
OFF_MASK = OFF_ENT + ENT_LEN

OP_RESET = 1
OP_STEP = 2
OP_SET_OPP = 3
OP_CLOSE = 255


def find_node_binary() -> str:
    env_node = os.environ.get("NODE_BIN")
    if env_node and os.path.isfile(env_node):
        return env_node
    found = shutil.which("node")
    if found:
        return found
    # Fallback common nvm / local paths on Linux servers
    home = Path.home()
    for pat in [
        ".nvm/versions/node/*/bin/node",
        ".local/node*/bin/node",
    ]:
        matches = sorted(home.glob(pat), reverse=True)
        if matches:
            return str(matches[0])
    raise RuntimeError("Could not locate `node` binary. Set NODE_BIN=/path/to/node.")


def unpack_obs_flat(flat: np.ndarray) -> Dict[str, np.ndarray]:
    """Slice [N, 6624] float32 array into structured views (zero-copy!)."""
    n = flat.shape[0]
    return {
        "scalars": flat[:, OFF_SCALAR:OFF_GRID],
        "grid": flat[:, OFF_GRID:OFF_ENT].reshape(n, GRID_C, GRID_S, GRID_S),
        "entities": flat[:, OFF_ENT:OFF_MASK].reshape(n, MAX_ENT, ENT_DIM),
        "entity_mask": flat[:, OFF_MASK:OBS_FLOATS],
    }


def _read_exact(stream, nbytes: int) -> bytes:
    buf = bytearray(nbytes)
    mv = memoryview(buf)
    got = 0
    while got < nbytes:
        chunk = stream.read(nbytes - got)
        if not chunk:
            raise EOFError(f"Worker pipe closed early ({got}/{nbytes} bytes read)")
        mv[got : got + len(chunk)] = chunk
        got += len(chunk)
    return bytes(buf)


class RicochetVecEnv:
    def __init__(
        self,
        num_workers: int = 8,
        envs_per_worker: int = 4,
        config_path: Optional[str] = None,
        node_bin: Optional[str] = None,
    ):
        self.num_workers = num_workers
        self.envs_per_worker = envs_per_worker
        self.num_envs = num_workers * envs_per_worker
        self.node_bin = node_bin or find_node_binary()

        worker_js = Path(__file__).resolve().parent / "worker.js"
        if config_path is None:
            config_path = str(Path(__file__).resolve().parent.parent / "configs" / "default.json")
        self.config_path = config_path

        self.procs: List[subprocess.Popen] = []
        for wid in range(num_workers):
            cmd = [
                self.node_bin,
                str(worker_js),
                "--envs",
                str(envs_per_worker),
                "--config",
                self.config_path,
                "--worker-id",
                str(wid),
            ]
            p = subprocess.Popen(
                cmd,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=None,  # inherit stderr so worker warnings show up
                bufsize=0,
            )
            self.procs.append(p)

        k = self.envs_per_worker
        self._reset_resp_bytes = k * (OBS_BYTES * 2 + 4 * 4)
        self._step_resp_bytes = k * (OBS_BYTES * 2 + 4 + 1 + INFO_FLOATS * 4)

    def _send_cmd(self, proc: subprocess.Popen, opcode: int, payload: bytes) -> None:
        header = struct.pack("<BI", opcode, len(payload))
        proc.stdin.write(header)
        if payload:
            proc.stdin.write(payload)
        proc.stdin.flush()

    def reset(
        self,
        seed_base: int = 0,
        modes: Optional[np.ndarray] = None,
        opp_indices: Optional[np.ndarray] = None,
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
        """
        Reset all environments.
        Returns:
            obs_me:  float32 [num_envs, 6624]
            obs_opp: float32 [num_envs, 6624]
            meta:    float32 [num_envs, 4]  ([ultReady_me, ultReady_opp, isFirstTurn, seat])
        """
        k = self.envs_per_worker
        if modes is None:
            modes = np.zeros(self.num_envs, dtype=np.uint8)
        else:
            modes = np.asarray(modes, dtype=np.uint8)
        if opp_indices is None:
            opp_indices = np.full(self.num_envs, -1, dtype=np.int16)
        else:
            opp_indices = np.asarray(opp_indices, dtype=np.int16)

        for wid, p in enumerate(self.procs):
            s0 = wid * k
            s1 = s0 + k
            w_seed = (seed_base + wid * 100003) if seed_base > 0 else 0
            payload = (
                struct.pack("<i", w_seed)
                + modes[s0:s1].tobytes()
                + opp_indices[s0:s1].tobytes()
            )
            self._send_cmd(p, OP_RESET, payload)

        obs_me = np.empty((self.num_envs, OBS_FLOATS), dtype=np.float32)
        obs_opp = np.empty((self.num_envs, OBS_FLOATS), dtype=np.float32)
        meta = np.empty((self.num_envs, 4), dtype=np.float32)

        for wid, p in enumerate(self.procs):
            raw = _read_exact(p.stdout, self._reset_resp_bytes)
            s0 = wid * k
            s1 = s0 + k
            off = 0
            obs_me[s0:s1] = np.frombuffer(raw, dtype=np.float32, count=k * OBS_FLOATS, offset=off).reshape(k, OBS_FLOATS)
            off += k * OBS_BYTES
            obs_opp[s0:s1] = np.frombuffer(raw, dtype=np.float32, count=k * OBS_FLOATS, offset=off).reshape(k, OBS_FLOATS)
            off += k * OBS_BYTES
            meta[s0:s1] = np.frombuffer(raw, dtype=np.float32, count=k * 4, offset=off).reshape(k, 4)

        return obs_me, obs_opp, meta

    def step(
        self,
        act_me: np.ndarray,
        act_opp: Optional[np.ndarray] = None,
        shaping_weight: float = 1.0,
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """
        Step all environments synchronously.
        Args:
            act_me:  float32 [num_envs, 6] -> [moveIdx, aimBin, aimDelta, fire, ult, masteryIdx]
            act_opp: float32 [num_envs, 6] (optional, used when env mode == 1)
            shaping_weight: float multiplier on dense HP-delta reward
        Returns:
            obs_me:  float32 [num_envs, 6624]
            obs_opp: float32 [num_envs, 6624]
            rewards: float32 [num_envs]
            dones:   bool    [num_envs]
            infos:   float32 [num_envs, 8]
                     ([ultMe, ultOpp, isFirst, won, draw, epLen, hpDiff, oppIdx])
        """
        k = self.envs_per_worker
        act_me = np.asarray(act_me, dtype=np.float32)
        if act_opp is None:
            act_opp = np.zeros_like(act_me)
        else:
            act_opp = np.asarray(act_opp, dtype=np.float32)

        packed_acts = np.concatenate([act_me, act_opp], axis=1)  # [num_envs, 12]
        shaping_bytes = struct.pack("<f", float(shaping_weight))

        for wid, p in enumerate(self.procs):
            s0 = wid * k
            s1 = s0 + k
            payload = shaping_bytes + np.ascontiguousarray(packed_acts[s0:s1]).tobytes()
            self._send_cmd(p, OP_STEP, payload)

        obs_me = np.empty((self.num_envs, OBS_FLOATS), dtype=np.float32)
        obs_opp = np.empty((self.num_envs, OBS_FLOATS), dtype=np.float32)
        rewards = np.empty(self.num_envs, dtype=np.float32)
        dones = np.empty(self.num_envs, dtype=np.bool_)
        infos = np.empty((self.num_envs, INFO_FLOATS), dtype=np.float32)

        for wid, p in enumerate(self.procs):
            raw = _read_exact(p.stdout, self._step_resp_bytes)
            s0 = wid * k
            s1 = s0 + k
            off = 0
            obs_me[s0:s1] = np.frombuffer(raw, dtype=np.float32, count=k * OBS_FLOATS, offset=off).reshape(k, OBS_FLOATS)
            off += k * OBS_BYTES
            obs_opp[s0:s1] = np.frombuffer(raw, dtype=np.float32, count=k * OBS_FLOATS, offset=off).reshape(k, OBS_FLOATS)
            off += k * OBS_BYTES
            rewards[s0:s1] = np.frombuffer(raw, dtype=np.float32, count=k, offset=off)
            off += k * 4
            infos[s0:s1] = np.frombuffer(raw, dtype=np.float32, count=k * INFO_FLOATS, offset=off).reshape(k, INFO_FLOATS)
            off += k * INFO_FLOATS * 4
            dones[s0:s1] = np.frombuffer(raw, dtype=np.uint8, count=k, offset=off).astype(np.bool_)

        return obs_me, obs_opp, rewards, dones, infos

    def set_opponents(self, modes: np.ndarray, opp_indices: np.ndarray) -> None:
        """Update mode & opponent index used on the next episode reset of each env."""
        k = self.envs_per_worker
        modes = np.asarray(modes, dtype=np.uint8)
        opp_indices = np.asarray(opp_indices, dtype=np.int16)
        for wid, p in enumerate(self.procs):
            s0 = wid * k
            s1 = s0 + k
            payload = modes[s0:s1].tobytes() + opp_indices[s0:s1].tobytes()
            self._send_cmd(p, OP_SET_OPP, payload)
        for p in self.procs:
            _read_exact(p.stdout, 1)

    def close(self) -> None:
        for p in self.procs:
            if p.poll() is None:
                try:
                    self._send_cmd(p, OP_CLOSE, b"")
                except Exception:
                    pass
                try:
                    p.wait(timeout=2)
                except Exception:
                    p.kill()
        self.procs.clear()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
