# NNUE threat features (bullet visibility) — design + implementation plan

Status: DESIGNED, not yet built. Queued after the data-only retrain (`diag/nnue4.log`).
Motivation: the net's job in the movement search is "is this position good?", but its 54 inputs
cannot see a bullet. It knows *when* danger is coming (the foe's ammo/power/prism/cooldown are
inputs) but not *where the bullet is*. Incoming bullets are the most consequential short-term fact
about a position (480 px/s, 26-42 damage inside a second). The eval is the largest measured
component we have (+29 Elo by ablation), so a blind spot inside it is expensive.

## Why velocity is encoded indirectly
Feed (miss distance, time-to-arrival) per bullet, NOT raw vx/vy:
- the net must learn combinations, so raw motion vectors dilute the signal and add parameters;
- (miss, tHit) already carries direction and speed: a receding bullet = large/negative tHit, an
  approaching fast one = small tHit at ~0 miss;
- it is the same quantity the hand-coded hazard already computes (`segDist` over the traced path);
- it MUST be the TRACED path (bullets bounce off walls; straight-line misses are wrong) — reuse the
  existing trace machinery. Compute each live ball's segment list ONCE per decision, then evaluate
  every candidate position against it.

## Scope
- LIVE enemy balls only. NOT the predicted next shot: the net could learn a stronger dodge than the
  hand terms, and the recorded hazard-weight sweeps (110->240 all at -24/-39) say more hazard is bad.
  A bullet in flight is a certain signal; a predicted shot is a guess the hand terms already price.
- NO hand-crafted interaction terms (miss x ammo etc.) — that is the point of the net.

## Features (per candidate position; NF = 54 + k)
| feature | meaning |
| enemyBallMiss       | smallest perpendicular distance from the candidate to any enemy ball's traced path |
| enemyBallTHit       | time until that ball reaches closest approach ("about to be hit" vs "just passed") |
| enemyBallCoverCount | how many enemy ball paths pass within ~20 px — the boxed-in signal no additive term can express |
| ownBallMiss/THit    | same for our own balls in flight ("he is about to be hit") |

## Coordinated edits (5 places, must agree exactly or the net is fed garbage)
1. `tools/gen_nnue4_data.js` (or a v5 variant): emit the new row format; `ROW_FLOATS` 57 -> 57+k.
2. `bot.js` runtime: precompute the per-decision ball segment lists; extend `nnEvalPos` to compute
   the k new position features; decode stride `row = j * NF + 16`; position loop bound 38 -> NF-16.
3. `tools/train_nnue3.py`: derive `in_dim` from the data width (`(raw.shape[1] - 3)`) instead of 54.
4. The exporter JSON already carries `arch`, so the blob stays a drop-in swap.
5. Verification: unit-test the new feature function on BOTH sides with hand-computed cases (a ball at
   a known position => known miss/tHit), then rely on the standard gates.

## Isolation plan
- Candidate 1: data-only retrain (same 54 features) -> tests "fresher field data" alone. (IN FLIGHT)
- Candidate 2: data + threat features -> tests the features alone, measured against BOTH gen32 and
  candidate 1. Two single-mechanism steps in sequence, never bundled.
