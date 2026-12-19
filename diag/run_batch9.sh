#!/bin/bash
# Batch 9: gen25 bold levers, measured with the fixed-budget multi-block harness against the
# NEW master (bot.js = gen24). 900 pairs / 3 blocks per candidate, fresh seed range.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
M=tools/multiblock.js
{
for x in ice storm ult_close backstab ammo_hold ult_items; do
  # smoke test first: a broken candidate would silently poison a 12-minute batch
  if ! nice -n 10 "$N" tools/autopsy.js bots/gen25_$x.js sniper.js --pairs 1 --workers 1 --out diag/smoke.jsonl > /dev/null 2> diag/smoke.err; then
    echo "### SMOKE FAIL gen25_$x"; tail -4 diag/smoke.err; continue
  fi
  echo "########## gen25_$x vs gen24 (bot.js), seeds 2000000  $(date +%H:%M:%S)"
  nice -n 10 "$N" $M bots/gen25_$x.js bot.js --pairs 900 --blocks 3 --start 2000000 --workers 16
done
echo "########## BATCH9 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/mb6.log
