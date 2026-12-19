#!/bin/bash
# Batch 23: (1) FFA crossfire candidate, (2) the four-component stack - each component measured
# positive alone, tested together with a strict pre-registered SPRT as the gen25 attempt.
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
{
echo "########## 1v1 CONTROL: t_c2_ffa_crossfire (FFA-only patch, expect exactly 50.0%)  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/multiblock.js bots/t_c2_ffa_crossfire.js bot.js --pairs 600 --blocks 3 --start 4000000 --workers 16
echo "########## FFA: t_c2_ffa_crossfire vs 3x gen24, band A  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/ffa.js bots/t_c2_ffa_crossfire.js --opps bot.js,bot.js,bot.js --seeds 250 --start 2000000 --workers 16
echo "########## FFA: t_c2_ffa_crossfire vs 3x gen24, band B  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/ffa.js bots/t_c2_ffa_crossfire.js --opps bot.js,bot.js,bot.js --seeds 250 --start 2100000 --workers 16

echo "########## STACK vs gen24, seeds 4100000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/multiblock.js bots/t_c2_stack.js bot.js --pairs 900 --blocks 3 --start 4100000 --workers 16
echo "########## STACK vs gen24, seeds 4200000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/multiblock.js bots/t_c2_stack.js bot.js --pairs 900 --blocks 3 --start 4200000 --workers 16
echo "########## STRICT PRE-REGISTERED SPRT: t_c2_stack vs gen24, 600 pairs, seeds 4300000  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/sprt.js bots/t_c2_stack.js bot.js --workers 16 --p0 0.50 --p1 0.535 --min-pairs 600 --max-pairs 600 --start 4300000 2>&1 | tail -6
echo "########## GATEKEEPER + PRESETS on the stack  $(date +%H:%M:%S)"
nice -n 10 "$N" tools/verify.js bots/t_c2_stack.js | tail -7
nice -n 10 "$N" tools/progression.js bots/t_c2_stack.js --pairs 50 --workers 16 | tail -8
echo "########## BATCH23 DONE $(date +%H:%M:%S)"
} 2>&1 | tee diag/gen37.log
