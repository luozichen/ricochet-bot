#!/bin/bash
# Batch 14 (queued): FFA head-to-heads, then the self-play death autopsy the user asked for.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
F=tools/ffa.js
{
echo "########## FFA head-to-head: storm mastery vs 3x gen24 (lava)  $(date +%H:%M:%S)"
nice -n 10 "$N" $F bots/gen25_storm.js --opps bot.js,bot.js,bot.js --seeds 250 --workers 16
echo "########## FFA head-to-head: gen28 (storm when 2+ foes) vs 3x gen24  $(date +%H:%M:%S)"
nice -n 10 "$N" $F bots/gen28_mastery_by_format.js --opps bot.js,bot.js,bot.js --seeds 250 --workers 16
echo "########## FFA head-to-head: gen26_ffa_survive vs 3x gen24  $(date +%H:%M:%S)"
nice -n 10 "$N" $F bots/gen26_ffa_survive.js --opps bot.js,bot.js,bot.js --seeds 250 --workers 16
echo "########## 1v1 control: gen28 vs gen24 (should be a dead heat)  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/multiblock.js bots/gen28_mastery_by_format.js bot.js --pairs 300 --blocks 3 --start 2600000 --workers 16

echo "########## SELF-PLAY deaths: gen24 vs gen24  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/deaths.js bot.js bot.js --pairs 400 --start 3000000 --workers 16
echo "########## CONTRAST deaths: gen24 vs sniper  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/deaths.js bot.js sniper.js --pairs 200 --start 3000000 --workers 16
echo "########## CONTRAST deaths: gen24 vs gen23  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/deaths.js bot.js bots/gen23_no_center_camp.js --pairs 300 --start 3500000 --workers 16
echo "########## BATCH14 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/ffa_deaths.log
