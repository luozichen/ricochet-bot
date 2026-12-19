#!/bin/bash
# Batch 11: saturate the fire-ult window, plus the FFA follow-ups from batch 10's numbers.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
M=tools/multiblock.js
{
for x in ult_always_fire ult_uptime ult_combo; do
  if ! nice -n 10 "$N" tools/autopsy.js bots/gen27_$x.js sniper.js --pairs 1 --workers 1 --out diag/smoke.jsonl > /dev/null 2> diag/smoke.err; then
    echo "### SMOKE FAIL gen27_$x"; tail -4 diag/smoke.err; continue
  fi
  echo "########## MULTIBLOCK 1v1: gen27_$x vs gen24, seeds 2500000  $(date +%H:%M:%S)"
  nice -n 10 "$N" $M bots/gen27_$x.js bot.js --pairs 900 --blocks 3 --start 2500000 --workers 16
  echo "########## FFA: gen27_$x vs sniper+rush+guardian  $(date +%H:%M:%S)"
  nice -n 10 "$N" tools/ffa.js bots/gen27_$x.js --opps sniper.js,rush.js,guardian.js --seeds 120 --workers 16
done
echo "########## BATCH11 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/mb7.log
