#!/bin/bash
# Batch 4: fresh-seed confirmation of the strafe removal, its variants, round-4 ideas,
# and positive controls (bot.js vs generations documented as real promotions).
cd $HOME/ricochet-bot || exit 1
N=$HOME/.local/node-v22.14.0-linux-x64-glibc-217/bin/node
BASE=bots/gen23_no_center_camp.js

run() {
  local cand="$1"; shift
  if ! nice -n 10 "$N" tools/autopsy.js "$cand" sniper.js --pairs 1 --workers 1 --out diag/smoke.jsonl >/dev/null 2>diag/smoke.err; then
    echo "### SMOKE FAIL $cand"; tail -3 diag/smoke.err; return
  fi
  echo "############ SPRT: $cand   extra=[$*]   ($(date +%H:%M:%S))"
  nice -n 10 "$N" tools/sprt.js "$cand" "$BASE" --workers 16 --p0 0.50 --p1 0.535 --min-pairs 80 --max-pairs 600 "$@" 2>&1 | tail -6
}

run bots/gen24c_strafe_off.js --start 500000 --min-pairs 300
run bots/gen24e_strafe_off_all.js
run bots/gen24e_strafe_dynamic.js
run bots/gen24b_close_quarter.js
run bots/gen24b_los_press.js
run bots/gen24b_full_lead.js
run bots/gen24d_foe_dot_pin.js
run bots/gen24d_corner_shot.js
run bots/gen24d_killmode_off.js

echo "############ CONTROL: gen23 vs gen22_clean_aim (documented +27 Elo)  ($(date +%H:%M:%S))"
nice -n 10 "$N" tools/sprt.js bot.js bots/gen22_clean_aim.js --workers 16 --p0 0.50 --p1 0.535 --min-pairs 80 --max-pairs 600 2>&1 | tail -6
echo "############ CONTROL: gen23 vs gen20_storm_counter (documented +48 Elo)  ($(date +%H:%M:%S))"
nice -n 10 "$N" tools/sprt.js bot.js bots/gen20_storm_counter.js --workers 16 --p0 0.50 --p1 0.535 --min-pairs 80 --max-pairs 600 2>&1 | tail -6
echo "############ BATCH4 DONE $(date +%H:%M:%S)"
