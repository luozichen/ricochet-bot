# KIN RECOGNITION — friendly-fire avoidance between Zichen tanks

Built on gen34 (`bots/gen34_nnue5.js`). Three builds, one per mode:

| file | channel | mode |
|---|---|---|
| `bots/kin_barrel_auto.js` | barrel angle | **automatic** — suppression active only while a non-Zichen opponent is visible; turns itself off once only kin remain, so our tanks fight each other normally at the end |
| `bots/kin_barrel_on.js` | barrel angle | **always on** — our tanks never deliberately target each other, whatever else is on the map |
| `bots/kin_move_auto.js` | movement | **automatic** (same rule) |
| `bots/kin_move_on.js` | movement | **always on** |
| `bots/kin_off.js` | — | feature disabled; behaviourally plain gen34 |

**Two channels, same protocol.**
- **barrel** (`kin_barrel_*`): wiggles the *barrel angle* (`s.angle`) by ±KIN_AMP on the shared code,
  but only on decisions where the bot is not firing — so our own shots always use the clean angle and
  our aim is never degraded. The engine exposes the barrel to opponents (`o.angle = a.angle`;
  movement and orientation are independent), and bots *hold* their barrel when not aiming, so this is
  the low-noise channel. Panic frames scramble it and are skipped.
- **movement** (`kin_move_*`): modulates the movement magnitude on the same code. Costs nothing
  measurable offline, but rides on a noisier signal.

**For a quick visual check:** load `kin_barrel_on.js` into two slots of a 1v1. They should stop
shooting each other and the match should end in a short no-damage stalemate. For normal play,
`kin_barrel_auto.js` is the sensible one.

**STATUS: VERIFIED (2026-12-19).** Two `kin_*_on` tanks in a 1v1 stop firing entirely
(`hits=[0/0, 0/0]`, games then end by zone attrition or the no-damage stalemate), and two
`kin_*_auto` tanks with no foreign tank on the map fight normally — the conditional rule switches
itself off exactly as intended. Both channels detect successfully: the barrel variant correlates the
frame-to-frame barrel **turn** against the code's first difference (0.837 measured on the live stream
by `tools/probe_kin.js`), the movement variant modulates the movement magnitude.

Two rule details worth knowing:
- "Don't target kin" is (a) re-target to the nearest non-kin when one exists, plus (b) **hold fire
  when only kin are visible**. (b) is what turns a 1v1 between two of our tanks into a standoff.
- Measuring the barrel *angle* against its own slow mean does NOT work — a sweeping aim ramps and
  swamps it (this was the original bug: the deviation sat at −1.4 rad every frame, saturating the
  filter into sign noise). The frame-to-frame *turn* is the correct signal.

## Identification in practice: opening handshake + latching state

In the first `KIN_HELLO` (1.5 s) seconds every Zichen tank sweeps its barrel through **two full
revolutions** (≈0.84 rad per decision, 4π total) on its non-firing frames. That is the primary
identification: a detector merely checks whether a foe's barrel *travel* exceeded `KIN_SPIN_MIN`
(8 rad) inside that window — decisive, and a foreign bot's wandering aim will not do it. The handshake
is keyed to the *shared* game clock, so in an FFA all our tanks announce in the same window and
recognise each other at t≈1.5 s, simultaneously.

After the handshake the coded ±0.06 rad wiggle maintains the identity, and the kin state **latches**:
`st.kin` is set on the first firm evidence (handshake or correlation ≥ `KIN_THRESH`) and cleared only
on firm *negative* evidence (correlation ≤ `-KIN_THRESH`, i.e. the foe's barrel actively
anti-correlated with our code). Firing gaps can no longer break the friendship, and a fluke cannot stick.

**Verified (2026-12-19):** in a mirror duel both tanks go silent — `hits=[0/0, 0/0]` in every game
sampled, with draws at the no-damage stalemate — whereas the pre-handshake build left exactly one
side shooting (`hits=[10/10, 0/0]`).

Known refinement: the hello frames inflate the correlation's denominator (a ramp's turn is constant,
so those frames score `pr≈0` while `ab` sits at the cap), dragging the *ongoing* correlation from
~0.84 toward ~0.3. Harmless because the latch already holds the identity, but worth skipping those
frames in the filter.

## The switch
At the top of the config block, immediately after `}/*END_PARAMS*/;`:

```js
const KIN_ON = true;                            // master switch
const KIN_FORCE = 0;                            // 1 = suppress kin unconditionally (the kin_on build;
                                                //     0 = the kin_auto build, needs a non-kin present)
const KIN_AMP = 0.05;                           // rad: size of the emitted rotation
const KIN_SYM = 2;                              // decisions per code symbol
const KIN_CODE = [1, 1, -1, 1, -1, -1, 1, -1];  // zero-mean code (sum = 0)
const KIN_W = 32;                               // history window per foe, in decisions
const KIN_THRESH = 0.30;                        // matched-filter score treated as "kin"
```

`KIN_ON = false` gives plain gen34 behaviour exactly: no emission, no detection, no target pick.
`KIN_FORCE = 1` makes it unconditional (that is the only difference between `kin_on` and `kin_auto`).

## How it works
- **Channel.** Every tank with the feature rotates its chosen movement vector by `±KIN_AMP` on a
  zero-mean code, keyed to the *game clock* (`s.t`), which all players see identically. So every
  Zichen tank emits the same pattern with no handshake and no drift. The code is zero-mean, so a foe
  that merely turns steadily (or circles) produces no correlation — only the coded wobble does.
- **Detector.** Per foe `id` (`s.foes`, which the engine exposes as visible+alive opponents sorted by
  distance, each with a stable `id`), record the *signed* transverse component of its direction
  change ("sin of its turn"), multiply by the known code symbol for that decision, and accumulate in a
  32-decision sliding window. Normalise by the winsorised magnitude sum, keep a decaying confidence.
- **Rule.** The mode requires (≥1 foe looks like kin) AND — in `kin_auto` only — (≥1 foe does not).
  When active, the working target becomes the nearest **non-kin**, so kin are never deliberately
  targeted. Live bullets are still dodged (the bot prices `s.balls` regardless), so a kin's stray shot
  is avoided, just not predicted.
- **Strays.** Accidental hits always remain possible.

## Caveats worth knowing
- Detection needs a few seconds of observation; ~3-5 s of game time before a kin is recognised.
- The hazard model prices the *chosen* target's next shot, so a kin's *predicted* shot is not priced —
  only its live bullets.
- The wobble is balanced (equal ± over each code word) so net displacement stays ~zero, but it perturbs
  each individual action slightly; the size of that play cost has not been measured yet.
- Retaliation is deliberately absent: a kin that shoots you is still never targeted. Making that
  conditional is a one-line change if wanted.

## Sharing with Judy
A build with `KIN_ON = false` still *shows* the mechanism (the code, the period, the amplitude, the
detector) — from which the signature can be mimicked or trained against. For anything sent outside,
prefer a build that does not contain the block at all: the base master (`bots/gen34_nnue5.js`), or an
obfuscated copy of it (`tools/obfuscate.js`), which behaves identically.
