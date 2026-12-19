#!/bin/bash
# Batch 7: (1) gen24 under the EXISTING acceptance rule - one pre-registered strict SPRT,
# 600 pairs, fresh seed range, fixed budget (no early stop); (2) three more Classic-term
# removals measured with the fixed-budget multi-block harness vs frozen gen23.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
M=tools/multiblock.js
{
echo "########## PRE-REGISTERED STRICT SPRT: gen24_no_strafe vs gen23, 600 pairs, seeds 1100000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/sprt.js bots/gen24_no_strafe.js bots/gen23_no_center_camp.js --workers 16 --p0 0.50 --p1 0.535 --min-pairs 600 --max-pairs 600 --start 1100000 2>&1 | tail -7

for x in no_dodge_soft no_stuck no_cover_bonus; do
  echo "########## MULTIBLOCK: gen24x_$x vs gen23, seeds 1200000  $(date +%H:%M:%S)"
  nice -n 10 "$N" $M bots/gen24x_$x.js bots/gen23_no_center_camp.js --pairs 900 --blocks 3 --start 1200000 --workers 16
done
echo "########## BATCH7 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/mb4.log
