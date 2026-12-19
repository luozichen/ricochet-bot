#!/bin/bash
# Batch 18: confirm the growth-band candidate on two more independent map ranges, plus the two
# remaining death-driven candidates, plus an FFA calibration re-run with the tie-fixed placement.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
{
echo "########## FFA NULL CALIBRATION (tie-fixed placement, expect 25%, z~0)  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/ffa.js bot.js --opps bot.js,bot.js,bot.js --seeds 250 --workers 16

echo "########## t_c2_growth_band vs gen24, seeds 2800000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/multiblock.js bots/t_c2_growth_band.js bot.js --pairs 900 --blocks 3 --start 2800000 --workers 16
echo "########## t_c2_growth_band vs gen24, seeds 2900000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/multiblock.js bots/t_c2_growth_band.js bot.js --pairs 900 --blocks 3 --start 2900000 --workers 16

for x in t_c2_ultfire_cover t_c2_bank_ult; do
  if ! nice -n 10 "$N" tools/autopsy.js bots/$x.js sniper.js --pairs 1 --workers 1 --out diag/smoke.jsonl > /dev/null 2> diag/smoke.err; then
    echo "### SMOKE FAIL $x"; tail -4 diag/smoke.err; continue
  fi
  echo "########## 1v1: $x vs gen24, seeds 2800000  $(date +%H:%M:%S)"
  nice -n 10 "$N" tools/multiblock.js bots/$x.js bot.js --pairs 900 --blocks 3 --start 2800000 --workers 16
  echo "########## 1v1: $x vs gen24, seeds 2900000  $(date +%H:%M:%S)"
  nice -n 10 "$N" tools/multiblock.js bots/$x.js bot.js --pairs 900 --blocks 3 --start 2900000 --workers 16
done
echo "########## BATCH18 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/gen31.log
