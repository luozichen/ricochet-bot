#!/bin/bash
# Batch 21: map the bundle spread. band_bank has two strong ranges (+25/+23) and one weak (+9),
# so widen the sample before believing any single number; band_ult was never actually built.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
M=tools/multiblock.js
{
echo "### preflight: candidate files present?"
for f in bots/t_c2_band_bank.js bots/t_c2_band_ult.js bot.js; do
  if [ -f "$f" ]; then echo "ok   $f"; else echo "MISSING $f"; fi
done

echo "########## band_bank vs gen24, seeds 3700000 (same range as its SPRT)  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/t_c2_band_bank.js bot.js --pairs 900 --blocks 3 --start 3700000 --workers 16
echo "########## band_bank vs gen24, seeds 3800000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/t_c2_band_bank.js bot.js --pairs 900 --blocks 3 --start 3800000 --workers 16
echo "########## band_ult vs gen24, seeds 3400000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/t_c2_band_ult.js bot.js --pairs 900 --blocks 3 --start 3400000 --workers 16
echo "########## band_ult vs gen24, seeds 3500000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/t_c2_band_ult.js bot.js --pairs 900 --blocks 3 --start 3500000 --workers 16
echo "########## STRICT SPRT: band_ult vs gen24, 600 pairs, seeds 3900000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/sprt.js bots/t_c2_band_ult.js bot.js --workers 16 --p0 0.50 --p1 0.535 --min-pairs 600 --max-pairs 600 --start 3900000 2>&1 | tail -6
echo "########## BATCH21 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/gen35.log
