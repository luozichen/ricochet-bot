#!/bin/bash
# Rename CHALLENGER-II sprint candidates out of the genNN namespace: genNN is reserved for
# patches that passed testing and were promoted. t_c2_* = sprint candidate, tested or not.
cd "$1/bots" || exit 1
for f in gen24_*.js gen24b_*.js gen24c_*.js gen24d_*.js gen24e_*.js gen24f_*.js gen24g_*.js gen24x_*.js gen25_*.js gen26_*.js gen27_*.js gen28_*.js gen29_*.js gen30_*.js; do
  [ -e "$f" ] || continue
  case "$f" in
    gen24_no_strafe_no_aura.js) echo "keep  $f  (promoted master)"; continue ;;
  esac
  slug=$(echo "$f" | sed -E 's/^gen[0-9]+[a-z]?_//')
  if [ -e "t_c2_$slug" ]; then
    echo "skip  $f  (t_c2_$slug already exists)"
    continue
  fi
  mv "$f" "t_c2_$slug"
  echo "renamed $f -> t_c2_$slug"
done
echo "--- remaining gen* files ---"
ls gen*.js 2>/dev/null | head -30
