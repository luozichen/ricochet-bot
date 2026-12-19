#!/bin/bash
# Batch 16: FFA pipeline with null calibration + four candidates the death autopsy motivated.
# Names: t_c2_* are sprint candidates; genNN is only for promoted patches.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
{
echo "########## FFA NULL CALIBRATION: gen24 vs 3x gen24 (expect 25%, z~0)  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/ffa.js bot.js --opps bot.js,bot.js,bot.js --seeds 250 --workers 16
echo "########## FFA PAIRED: t_c2_ult_combo vs 3x gen24  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/ffa.js bots/t_c2_ult_combo.js --opps bot.js,bot.js,bot.js --seeds 250 --workers 16

for x in t_c2_no_pin t_c2_growth_band t_c2_lock_escape t_c2_storm_pen; do
  if ! nice -n 10 "$N" tools/autopsy.js bots/$x.js sniper.js --pairs 1 --workers 1 --out diag/smoke.jsonl > /dev/null 2> diag/smoke.err; then
    echo "### SMOKE FAIL $x"; tail -4 diag/smoke.err; continue
  fi
  echo "########## 1v1 MULTIBLOCK: $x vs gen24, seeds 2700000  $(date +%H:%M:%S)"
  nice -n 10 "$N" tools/multiblock.js bots/$x.js bot.js --pairs 900 --blocks 3 --start 2700000 --workers 16
done

echo "########## FFA: t_c2_lock_escape vs 3x gen24  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/ffa.js bots/t_c2_lock_escape.js --opps bot.js,bot.js,bot.js --seeds 200 --workers 16
echo "########## BATCH16 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/gen30.log
