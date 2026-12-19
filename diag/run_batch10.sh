#!/bin/bash
# Batch 10: 4-player FFA. Is our bot actually good at the format the arena also supports?
# Each map is played 4x with seat rotation, so placement is not a spawn artefact.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
F=tools/ffa.js
{
echo "########## FFA BASELINE: gen24 (bot.js) vs sniper+rush+guardian  $(date +%H:%M:%S)"
nice -n 10 "$N" $F bot.js --opps sniper.js,rush.js,guardian.js --seeds 200 --workers 16
echo "########## FFA: gen23 (previous master)  $(date +%H:%M:%S)"
nice -n 10 "$N" $F bots/gen23_no_center_camp.js --opps sniper.js,rush.js,guardian.js --seeds 200 --workers 16
echo "########## FFA: storm mastery (chain lightning hits every non-storm foe)  $(date +%H:%M:%S)"
nice -n 10 "$N" $F bots/gen25_storm.js --opps sniper.js,rush.js,guardian.js --seeds 200 --workers 16
echo "########## FFA: survival-first (no pressing with 2+ foes)  $(date +%H:%M:%S)"
nice -n 10 "$N" $F bots/gen26_ffa_survive.js --opps sniper.js,rush.js,guardian.js --seeds 200 --workers 16
echo "########## FFA: opportunist (hold back, finish weakened foes)  $(date +%H:%M:%S)"
nice -n 10 "$N" $F bots/gen26_ffa_opportunist.js --opps sniper.js,rush.js,guardian.js --seeds 200 --workers 16
echo "########## FFA: 3x gen24 mirror (baseline sanity)  $(date +%H:%M:%S)"
nice -n 10 "$N" $F bot.js --opps bot.js,bot.js,bot.js --seeds 100 --workers 16
echo "########## BATCH10 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/ffa1.log
