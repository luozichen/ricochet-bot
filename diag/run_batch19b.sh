#!/bin/bash
# Batch 19 (promotion): growth band cleared three independent ranges (+14/+17/+6, pooled z~3.5).
# Pre-registered fixed-budget SPRT for the ledger, a fourth range, gatekeeper, presets, FFA.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
{
echo "########## PRE-REGISTERED FIXED SPRT: t_c2_growth_band vs gen24, 600 pairs, seeds 3100000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/sprt.js bots/t_c2_growth_band.js bot.js --workers 16 --p0 0.50 --p1 0.535 --min-pairs 600 --max-pairs 600 --start 3100000 2>&1 | tail -6
echo "########## 4th RANGE: t_c2_growth_band vs gen24, seeds 3200000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/multiblock.js bots/t_c2_growth_band.js bot.js --pairs 900 --blocks 3 --start 3200000 --workers 16
echo "########## GATEKEEPER + PRESET BENCHMARK  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/verify.js bots/t_c2_growth_band.js | tail -7
nice -n 10 "$N" tools/progression.js bots/t_c2_growth_band.js --pairs 50 --workers 16 | tail -8
echo "########## FFA: t_c2_growth_band vs 3x gen24  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/ffa.js bots/t_c2_growth_band.js --opps bot.js,bot.js,bot.js --seeds 250 --workers 16
echo "########## BATCH19 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/gen33.log
