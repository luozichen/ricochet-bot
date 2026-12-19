#!/bin/bash
# Batch 8: confirm the soft-aura removal on a second map range, measure the bundle
# (strafe + aura removal), and put the bundle through the EXISTING strict rule on a fresh
# range with a pre-registered fixed 600-pair budget.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
M=tools/multiblock.js
{
echo "########## E1 CONFIRM: gen24x_no_dodge_soft vs gen23, seeds 1500000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/gen24x_no_dodge_soft.js bots/gen23_no_center_camp.js --pairs 900 --blocks 3 --start 1500000 --workers 16

echo "########## E2 BUNDLE: gen24y_no_strafe_no_aura vs gen23, seeds 1500000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/gen24y_no_strafe_no_aura.js bots/gen23_no_center_camp.js --pairs 900 --blocks 3 --start 1500000 --workers 16

echo "########## E3 PRE-REGISTERED STRICT SPRT: gen24y vs gen23, 600 pairs fixed, seeds 1600000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/sprt.js bots/gen24y_no_strafe_no_aura.js bots/gen23_no_center_camp.js --workers 16 --p0 0.50 --p1 0.535 --min-pairs 600 --max-pairs 600 --start 1600000 2>&1 | tail -7

echo "########## VERIFY gen24y  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/verify.js bots/gen24y_no_strafe_no_aura.js
echo "########## PROGRESSION gen24y  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/progression.js bots/gen24y_no_strafe_no_aura.js --pairs 50 --workers 16
echo "########## BATCH8 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/mb5.log
