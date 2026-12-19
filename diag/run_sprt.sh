#!/bin/bash
# Sequential strict Fishtest SPRT batch: each candidate vs the frozen gen23 baseline.
# Usage: bash diag/run_sprt.sh bots/gen24_a.js bots/gen24_b.js ...
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
BASE=bots/gen23_no_center_camp.js
for c in "$@"; do
  echo "############ SPRT: $c vs $BASE  ($(date +%H:%M:%S))"
  nice -n 10 "$N" tools/sprt.js "$c" "$BASE" --workers 16 --p0 0.50 --p1 0.535 --min-pairs 80 --max-pairs 600 2>&1 | tail -20
done
echo "############ BATCH DONE $(date +%H:%M:%S)"
