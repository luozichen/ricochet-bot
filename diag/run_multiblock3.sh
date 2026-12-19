#!/bin/bash
# Batch 6: recover the truncated control, plus fixed-budget reproduction of the promotion
# candidate on a second and third independent map set, plus gatekeeper/benchmark on it.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
M=tools/multiblock.js
{
echo "########## A: bot.js(gen23) vs gen22_clean_aim (documented +27 Elo) seeds 700000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bot.js bots/gen22_clean_aim.js --pairs 1200 --blocks 4 --start 700000 --workers 16
echo "########## A2: bot.js(gen23) vs gen21_zone_escape seeds 700000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bot.js bots/gen21_zone_escape.js --pairs 1200 --blocks 4 --start 700000 --workers 16
echo "########## H: gen24c_strafe_off vs gen23 seeds 900000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/gen24c_strafe_off.js bots/gen23_no_center_camp.js --pairs 1200 --blocks 4 --start 900000 --workers 16
echo "########## E: gen24e_strafe_off_all vs gen23 seeds 900000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/gen24e_strafe_off_all.js bots/gen23_no_center_camp.js --pairs 1200 --blocks 4 --start 900000 --workers 16
echo "########## G: gen24g_corner_shot vs gen23 seeds 900000  $(date +%H:%M:%S)"
nice -n 10 "$N" $M bots/gen24g_corner_shot.js bots/gen23_no_center_camp.js --pairs 1200 --blocks 4 --start 900000 --workers 16
echo "########## VERIFY gen24c_strafe_off  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/verify.js bots/gen24c_strafe_off.js
echo "########## PROGRESSION gen24c_strafe_off  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/progression.js bots/gen24c_strafe_off.js --pairs 50 --workers 16
} 2>&1 | tee diag/mb3.log
echo "########## MULTIBLOCK3 DONE $(date +%H:%M:%S)"
