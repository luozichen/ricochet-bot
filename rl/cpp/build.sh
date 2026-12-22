#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
g++ -O3 -march=native -std=c++17 -fopenmp -shared -fPIC \
  -Wall -Wextra -Wno-unused-parameter \
  "$DIR/vec_engine.cpp" -o "$DIR/libricochet_vec.so"
ls -lh "$DIR/libricochet_vec.so"
