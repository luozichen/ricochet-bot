# KIN RECOGNITION — friendly-fire avoidance between Zichen tanks

Built on gen34 (`bots/gen34_nnue5.js`). Three builds:

| file | what it is | load it for |
|---|---|---|
| `bots/kin_on.js` | the real feature | playing: it only *does* something when another Zichen tank is in the match |
| `bots/kin_forced.js` | demo build: suppresses kin even when no non-kin is present | the fastest visual check — two copies in a 1v1 will visibly ignore each other |
| `bots/kin_off.js` | identical code with `KIN_ON = false` | the A/B control (behaviourally plain gen34) |

## The switch
At the top of the config block, immediately after `}/*END_PARAMS*/;` in each file:

```js
const KIN_ON = true;                            // master switch
const KIN_AMP = 0.05;                           // rad: size of the emitted rotation
const KIN_SYM = 2;                              // decisions per code symbol
const KIN_CODE = [1, 1, -1, 1, -1, -1, 1, -1];  // zero-mean code (sum = 0)
const KIN_W = 32;                               // history window per foe, in decisions
const KIN_THRESH = 0.30;                        // matched-filter score treated as "kin"
const KIN_FORCE = 0;                            // 1 = ignore the non-kin condition (demo only)
```

`KIN_ON = false` gives plain gen34 behaviour exactly: no emission, no detection, no target pick.

## How it works
- **Channel.** Every tank with the feature rotates its chosen movement vector by `±KIN_AMP` on a
  zero-mean code, keyed to the *game clock* (`s.t`), which all players see identically. So every
  Zichen tank emits the same pattern with no handshake and no drift. The code is zero-mean, so a foe
  that merely turns steadily (or circles) produces no correlation — only the coded wobble does.
- **Detector.** Per foe `id` (`s.foes`, which the engine exposes as visible+alive opponents sorted by
  distance, each with a stable `id`), record the *signed* transverse component of its direction
  change ("sin of its turn"), multiply by the known code symbol for that decision, and accumulate in a
  32-decision sliding window. Normalise by the winsorised magnitude sum, keep a decaying confidence.
- **Rule.** `kinMode` is true only while (≥1 foe looks like kin) **and** (≥1 foe does not). When true,
  the working target becomes the nearest **non-kin**, so kin are never deliberately targeted. When only
  kin remain, the mode turns itself off and they fight each other normally — this is automatic, no
  extra flag, and it is what stops two of our tanks standing off in a plain duel.
- **Strays.** Accidental hits still happen. Live bullets are still dodged (the bot prices `s.balls`
  regardless), so a kin's stray shot is avoided, just not predicted.

## Caveats worth knowing
- Detection needs a few seconds of observation; ~3-5 s of game time before a kin is recognised.
- The hazard model prices the *chosen* target's next shot, so a kin's *predicted* shot is not priced —
  only its live bullets.
- The wobble is balanced (equal ± over each code word) so net displacement stays ~zero, but it does
  perturb each individual action slightly; the size of that play cost has not been measured yet.
- Retaliation is deliberately absent: a kin that shoots you is still never targeted. Making that
  conditional is a one-line change if wanted.

## Sharing with Judy
A build with `KIN_ON = false` still *shows* the mechanism (the code, the period, the amplitude, the
detector) — from which the signature can be mimicked or trained against. For anything sent outside,
prefer a build that does not contain the block at all: the base master (`bots/gen34_nnue5.js`), or an
obfuscated copy of it (`tools/obfuscate.js`), which behaves identically.
