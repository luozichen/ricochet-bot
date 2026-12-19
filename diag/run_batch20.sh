#!/bin/bash
# Batch 20: FFA death autopsy (who kills us in multiplayer) + the two bundle variants.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
{
echo "########## FFA DEATHS vs presets  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/ffa_deaths.js bot.js --opps sniper.js,rush.js,guardian.js --seeds 200 --workers 16
echo "########## FFA DEATHS vs 3x gen24 (self-play)  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/ffa_deaths.js bot.js --opps bot.js,bot.js,bot.js --seeds 250 --workers 16

for b in t_c2_band_ult t_c2_band_bank; do
  echo "########## 1v1: $b vs gen24, seeds 3400000  $(date +%H:%M:%S)"
  nice -n 10 "$N" tools/multiblock.js bots/$b.js bot.js --pairs 900 --blocks 3 --start 3400000 --workers 16
  echo "########## 1v1: $b vs gen24, seeds 3500000  $(date +%H:%M:%S)"
  nice -n 10 "$N" tools/multiblock.js bots/$b.js bot.js --pairs 900 --blocks 3 --start 3500000 --workers 16
done

echo "########## STRICT PRE-REGISTERED SPRT: t_c2_band_ult vs gen24, 600 pairs, seeds 3600000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/sprt.js bots/t_c2_band_ult.js bot.js --workers 16 --p0 0.50 --p1 0.535 --min-pairs 600 --max-pairs 600 --start 3600000 2>&1 | tail -6
echo "########## STRICT PRE-REGISTERED SPRT: t_c2_band_bank vs gen24, 600 pairs, seeds 3700000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/sprt.js bots/t_c2_band_bank.js bot.js --workers 16 --p0 0.50 --p1 0.535 --min-pairs 600 --max-pairs 600 --start 3700000 2>&1 | tail -6
echo "########## BATCH20 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/gen34.log
