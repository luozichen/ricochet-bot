#!/bin/bash
# Smoke-test each candidate (2 games) then run the strict SPRT batch against frozen gen23.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
BASE=bots/gen23_no_center_camp.js
for c in "$@"; do
  if ! nice -n 10 "$N" tools/autopsy.js "$c" sniper.js --pairs 1 --workers 1 --out diag/smoke.jsonl > /dev/null 2> diag/smoke.err; then
    echo "### SMOKE FAIL $c"
    tail -5 diag/smoke.err
    continue
  fi
  echo "############ SPRT: $c vs $BASE  ($(date +%H:%M:%S))"
  nice -n 10 "$N" tools/sprt.js "$c" "$BASE" --workers 16 --p0 0.50 --p1 0.535 --min-pairs 80 --max-pairs 600 2>&1 | tail -8
done
echo "############ BATCH2 DONE $(date +%H:%M:%S)"
