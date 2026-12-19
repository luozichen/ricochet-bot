#!/bin/bash
# Decisive fixed-budget multi-block comparisons on a fresh seed range.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
M=tools/multiblock.js
echo "########## A: bot.js(gen23) vs gen22_clean_aim  (documented +27 Elo)  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bot.js bots/gen22_clean_aim.js --pairs 1200 --blocks 4 --start 700000 --workers 16
echo "########## B: bot.js(gen23) vs gen20_storm_counter (documented cumulative +48)  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bot.js bots/gen20_storm_counter.js --pairs 1200 --blocks 4 --start 700000 --workers 16
echo "########## C: gen24c_strafe_off vs gen23  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/gen24c_strafe_off.js bots/gen23_no_center_camp.js --pairs 1200 --blocks 4 --start 700000 --workers 16
echo "########## D: gen24f_no_strafe_no_momentum vs gen23  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/gen24f_no_strafe_no_momentum.js bots/gen23_no_center_camp.js --pairs 1200 --blocks 4 --start 700000 --workers 16
echo "########## MULTIBLOCK DONE $(date +%H:%M:%S)"
