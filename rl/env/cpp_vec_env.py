"""
Zero-copy Python ctypes wrapper over rl/cpp/libricochet_vec.so (OpenMP C++17 engine).

Drop-in high-speed replacement for RicochetVecEnv for pure self-play / neural-league
rollouts (no pipes, no IPC, no JSON, ~10x-40x faster than Node workers!).
"""

from __future__ import annotations

import ctypes
import os
import subprocess
from pathlib import Path
from typing import Optional, Tuple

import numpy as np

from rl.env.vec_env import INFO_FLOATS, OBS_FLOATS


def _load_cpp_lib() -> ctypes.CDLL:
    cpp_dir = Path(__file__).resolve().parent.parent / "cpp"
    so_path = cpp_dir / "libricochet_vec.so"
    if not so_path.exists():
        subprocess.run(["bash", str(cpp_dir / "build.sh")], check=True)
    lib = ctypes.CDLL(str(so_path))

    c_f32_p = ctypes.POINTER(ctypes.c_float)
    c_u8_p = ctypes.POINTER(ctypes.c_uint8)

    lib.vec_create.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_uint32]
    lib.vec_create.restype = ctypes.c_void_p

    lib.vec_destroy.argtypes = [ctypes.c_void_p]
    lib.vec_destroy.restype = None

    lib.vec_reset.argtypes = [ctypes.c_void_p, ctypes.c_int, c_f32_p, c_f32_p, c_f32_p]
    lib.vec_reset.restype = None

    lib.vec_step.argtypes = [
        ctypes.c_void_p,
        c_f32_p,
        c_f32_p,
        ctypes.c_float,
        c_f32_p,
        c_f32_p,
        c_f32_p,
        c_u8_p,
        c_f32_p,
    ]
    lib.vec_step.restype = None
    return lib


class CppRicochetVecEnv:
    def __init__(
        self,
        num_envs: int = 256,
        num_threads: int = 64,
        seed: int = 42,
    ):
        self.num_envs = num_envs
        self.num_threads = num_threads
        self._lib = _load_cpp_lib()
        self._handle = self._lib.vec_create(num_envs, num_threads, seed)

        # Pre-allocated contiguous NumPy buffers written directly by C++ OpenMP threads
        self._obs_me = np.zeros((num_envs, OBS_FLOATS), dtype=np.float32)
        self._obs_opp = np.zeros((num_envs, OBS_FLOATS), dtype=np.float32)
        self._meta = np.zeros((num_envs, 4), dtype=np.float32)
        self._rewards = np.zeros(num_envs, dtype=np.float32)
        self._dones_u8 = np.zeros(num_envs, dtype=np.uint8)
        self._infos = np.zeros((num_envs, INFO_FLOATS), dtype=np.float32)

    def reset(
        self,
        seed_base: int = 0,
        modes: Optional[np.ndarray] = None,
        opp_indices: Optional[np.ndarray] = None,
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
        self._lib.vec_reset(
            self._handle,
            int(seed_base),
            self._obs_me.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            self._obs_opp.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            self._meta.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
        )
        return self._obs_me, self._obs_opp, self._meta

    def step(
        self,
        act_me: np.ndarray,
        act_opp: np.ndarray,
        shaping_weight: float = 1.0,
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        a_me = np.ascontiguousarray(act_me, dtype=np.float32)
        a_opp = np.ascontiguousarray(act_opp, dtype=np.float32)
        self._lib.vec_step(
            self._handle,
            a_me.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            a_opp.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            ctypes.c_float(shaping_weight),
            self._obs_me.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            self._obs_opp.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            self._rewards.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            self._dones_u8.ctypes.data_as(ctypes.POINTER(ctypes.c_uint8)),
            self._infos.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
        )
        return self._obs_me, self._obs_opp, self._rewards, self._dones_u8.astype(np.bool_), self._infos

    def close(self) -> None:
        if getattr(self, "_handle", None):
            self._lib.vec_destroy(self._handle)
            self._handle = None

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()

    def __del__(self):
        self.close()
