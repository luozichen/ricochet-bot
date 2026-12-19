#!/usr/bin/env python3
# KIN RECOGNITION (Zichen-tank friendly-fire avoidance) - built on the gen34 master.
#
# Channel: our tanks rotate the chosen movement vector by +/-KIN_AMP on a zero-mean shared code,
# keyed on the GAME CLOCK (s.t), which every player sees identically - so all our tanks emit the same
# pattern with no handshake and no drift.
# Detector: per foe id, record the signed transverse component of its direction change ("sin of its
# turn"), accumulate the matched filter against the known code+phase in a sliding window, normalise by
# the winsorised magnitude sum, and keep a decaying confidence.
# Rule: if >=1 foe is kin AND >=1 foe is not, the working target becomes the nearest NON-kin (foes are
# distance-sorted), so kin are never deliberately targeted. With only kin left the mode switches off
# by itself and they fight normally. Stray/accidental hits remain possible; live bullets are still
# dodged because the bot prices s.balls regardless.
# Toggle: KIN_ON at the top of the config block (after /*END_PARAMS*/;). false => plain gen34.
#
# Two builds: kin_on (the real thing) and kin_forced (mode = anyKin only, ignoring the non-kin
# condition) - the latter makes the duel test a binary observable: two forced-kin tanks recognise
# each other, stop shooting, and the game ends at the 6-second no-damage stalemate with zero deaths.
import io, os, sys

ROOT = "."
src = io.open(os.path.join(ROOT, "bot.js"), encoding="utf-8").read()

PARAMS_ANCHOR = "  }/*END_PARAMS*/;"
FOE_ANCHOR = "  const foe = foeVisible ? s.foe : m.ghost;"
RET_ANCHOR = "  return {\n    dx: Number.isFinite(bestDx) ? bestDx : 0,"

CONFIG = PARAMS_ANCHOR + """

  // ============== KIN RECOGNITION (Zichen tanks) - TOGGLE HERE ==============
  // Our own tanks emit a covert, clock-synchronised movement signature: the chosen movement vector
  // is rotated by +/- KIN_AMP on a zero-mean code keyed to the game clock, so every Zichen tank
  // emits the identical pattern with no handshake. A tank that observes the pattern on a foe treats
  // it as kin and - while at least one NON-kin foe is present - never picks it as the target.
  // Once only kin remain the mode switches itself off and they fight each other normally.
  // KIN_ON = false restores plain gen34 behaviour exactly (no emission, no detection, no target pick).
  const KIN_ON = true;                            // master switch
  const KIN_AMP = 0.05;                           // rad: size of the emitted rotation
  const KIN_SYM = 2;                              // decisions per code symbol
  const KIN_CODE = [1, 1, -1, 1, -1, -1, 1, -1];  // zero-mean code (sum = 0)
  const KIN_W = 32;                               // history window per foe, in decisions
  const KIN_THRESH = 0.30;                        // matched-filter score treated as "kin"
  const KIN_FORCE = 0;                            // 1 = suppress kin UNCONDITIONALLY (the kin_on build; 0 = the kin_auto build, which needs a non-kin present)"""

LOGIC = """  // ==== kin detection (per foe id) + the conditional mode + the non-kin target pick ====
  let kinMode = false, kinAlt = null;
  if (KIN_ON) {
    if (!m.kin) m.kin = {};
    const foesL = (s.foes && s.foes.length) ? s.foes : (s.foe ? [s.foe] : []);
    const stp = Math.floor(s.t * 10);
    const ci = (((Math.floor((stp - 1) / KIN_SYM)) % KIN_CODE.length) + KIN_CODE.length) % KIN_CODE.length;
    let anyKin = false, anyNonKin = false;
    for (let fi = 0; fi < foesL.length; fi++) {
      const f = foesL[fi];
      if (!f || f.id === undefined) continue;
      let st = m.kin[f.id];
      if (!st) st = m.kin[f.id] = { vx: 0, vy: 0, prods: [], abss: [], sum: 0, abssum: 0, conf: 0 };
      const sp1 = Math.hypot(st.vx, st.vy), sp2 = Math.hypot(f.vx || 0, f.vy || 0);
      if (sp2 > 20) {
        // signal: the foe's SPEED deviation from its own slow-moving mean (the mean absorbs both the
        // foe's own throttle level and our small mean shift). Template = the code itself.
        const ema = (st.ema === undefined) ? sp2 : st.ema;
        const dev = (sp2 - ema) / (0.5 * KIN_AMP * 150);
        const pr = Math.max(-1.5, Math.min(1.5, dev)) * KIN_CODE[ci];
        const ab = Math.min(Math.abs(dev), 1.5);                                     // winsorised
        st.prods.push(pr); st.abss.push(ab); st.sum += pr; st.abssum += ab;
        while (st.prods.length > KIN_W) { st.sum -= st.prods.shift(); st.abssum -= st.abss.shift(); }
        st.ema = st.ema === undefined ? sp2 : st.ema * 0.98 + 0.02 * sp2;            // ~50-decision TC
      }
      st.vx = f.vx || 0; st.vy = f.vy || 0;
      const sc = (st.abssum > 1e-6) ? (st.sum / st.abssum) : 0;
      st.conf = Math.max(sc, st.conf * 0.90);
      if (st.conf >= KIN_THRESH) anyKin = true; else anyNonKin = true;
      if (st.conf < KIN_THRESH && !kinAlt) kinAlt = f;   // distance-sorted: nearest non-kin wins
    }
    kinMode = anyKin && (anyNonKin || KIN_FORCE === 1);
  }

"""

FOE_NEW = """  const foeRaw = foeVisible ? s.foe : m.ghost;
  const foe = (kinMode && kinAlt) ? kinAlt : foeRaw;"""

EMIT = """  if (KIN_ON && kinMode && !kinAlt) fire = false;   // only kin are visible: never deliberately fire
  if (KIN_ON && Math.hypot(bestDx, bestDy) > 0.01) {
    // emit the kin signature on the SPEED channel (the direction channel is far too noisy: a foe's
    // own steering dwarfs a small rotation). The engine clamps |v| <= 1 so only an downward swing is
    // available; the code is zero-mean so the mean speed shift is KIN_AMP/2, and displacement stays
    // balanced. KIN_AMP is the fractional speed swing (0.05 = 5%).
    const estp = Math.floor(s.t * 10);
    const eidx = (((Math.floor(estp / KIN_SYM)) % KIN_CODE.length) + KIN_CODE.length) % KIN_CODE.length;
    const eScale = 1 - (KIN_AMP / 2) * (1 - KIN_CODE[eidx]);
    bestDx *= eScale; bestDy *= eScale;
  }
"""


def build(name, force):
    s = src
    for old, cnt in ((PARAMS_ANCHOR, 1), (FOE_ANCHOR, 1), (RET_ANCHOR, 1)):
        if s.count(old) != cnt:
            print("FAIL %s: anchor %r count %d (want %d)" % (name, old[:40], s.count(old), cnt))
            return False
    s = s.replace(PARAMS_ANCHOR, CONFIG.replace("const KIN_FORCE = 0;", "const KIN_FORCE = %d;" % force), 1)
    s = s.replace(FOE_ANCHOR, LOGIC + FOE_NEW, 1)
    s = s.replace(RET_ANCHOR, EMIT + RET_ANCHOR, 1)
    io.open(os.path.join(ROOT, "bots", name + ".js"), "w", encoding="utf-8", newline="").write(s)
    print("wrote bots/%-16s %6d bytes | KIN_ON=%s KIN_FORCE=%d | foes used: %d times"
          % (name + ".js", len(s.encode()), "true", force, s.count("s.foes")))
    return True


ok = build("kin_move_auto", 0)  # MOVEMENT channel, AUTOMATIC mode (needs a non-kin present)
ok2 = build("kin_move_on", 1)   # MOVEMENT channel, unconditional suppression
p = os.path.join(ROOT, "bots/kin_move_auto.js")
if os.path.exists(p):
    s2 = io.open(p, encoding="utf-8").read()
    assert s2.count("const KIN_ON = true;") == 1
    io.open(os.path.join(ROOT, "bots/kin_off.js"), "w", encoding="utf-8", newline="").write(
        s2.replace("const KIN_ON = true;", "const KIN_ON = false;"))
    print("wrote bots/kin_off.js          (KIN_ON=false, derived from kin_move_auto)")
print("builds ok:", ok, ok2)
