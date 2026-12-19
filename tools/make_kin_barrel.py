#!/usr/bin/env python3
# KIN RECOGNITION, BARREL CHANNEL variant - built on the gen34 master.
#
# Channel: instead of perturbing the MOVEMENT, this perturbs the BARREL ANGLE (s.angle), which the
# engine exposes to other players as `angle` on every snapshot (`o.angle = a.angle`; movement and
# orientation are independent per the README) and which no other movement quantity leaks into.
# Emitted ONLY on decisions where fire is false, so our own shots always use the clean bestAng:
# zero aim cost, while ~85% of decisions still carry the signature.
# Detector: per foe id, wrap-aware deviation of its barrel angle from its own slow-moving mean,
# winsorised, correlated against the same shared zero-mean code (template = the code itself, since
# the angle level carries the modulation, not its difference).
import io, os, sys

ROOT = "."
src = io.open(os.path.join(ROOT, "bot.js"), encoding="utf-8").read()

PARAMS_ANCHOR = "  }/*END_PARAMS*/;"
FOE_ANCHOR = "  const foe = foeVisible ? s.foe : m.ghost;"
RET_ANCHOR = "  return {\n    dx: Number.isFinite(bestDx) ? bestDx : 0,"

CONFIG = PARAMS_ANCHOR + """

  // ============== KIN RECOGNITION (Zichen tanks) - BARREL CHANNEL - TOGGLE HERE ==============
  // Our own tanks wiggle their BARREL ANGLE by +/-KIN_AMP on a zero-mean code keyed to the game
  // clock, but ONLY on decisions where they are not firing - so our aim is never degraded. A tank
  // that observes the pattern on a foe's barrel treats it as kin and, while at least one NON-kin
  // foe is visible, never picks it as its target. KIN_ON = false restores plain gen34 behaviour.
  const KIN_ON = true;                            // master switch
  const KIN_AMP = 0.06;                           // radians: size of the barrel wiggle
  const KIN_SYM = 2;                              // decisions per code symbol
  const KIN_CODE = [1, 1, -1, 1, -1, -1, 1, -1];  // zero-mean code (sum = 0)
  const KIN_W = 32;                               // history window per foe, in decisions
  const KIN_THRESH = 0.30;                        // matched-filter score treated as "kin"
  const KIN_HELLO = 1.5;                          // seconds of opening handshake
  const KIN_SPIN_MIN = 8.0;                       // rad of barrel travel in that window => kin
  const KIN_FOE_MEM = 8.0;                        // seconds a sighted foreign tank keeps the mode ON through a cloak
  const KIN_FORCE = 0;                            // 1 = suppress kin unconditionally (kin_on build)"""

LOGIC = """  // ==== kin detection from the foe BARREL ANGLE (per foe id) + mode + non-kin target pick ====
  let kinMode = false, kinAlt = null;
  if (KIN_ON) {
    if (!m.kin) m.kin = {};
    const foesL = (s.foes && s.foes.length) ? s.foes : (s.foe ? [s.foe] : []);
    const stp = Math.floor(s.t * 10);
    const ci = (((Math.floor((stp - 1) / KIN_SYM)) % KIN_CODE.length) + KIN_CODE.length) % KIN_CODE.length;
    const ci2 = (((Math.floor((stp - 2) / KIN_SYM)) % KIN_CODE.length) + KIN_CODE.length) % KIN_CODE.length;
    let anyKin = false, anyNonKin = false;
    for (let fi = 0; fi < foesL.length; fi++) {
      const f = foesL[fi];
      if (!f || f.id === undefined) continue;
      let st = m.kin[f.id];
      if (!st) st = m.kin[f.id] = { prevA: undefined, prods: [], abss: [], sum: 0, abssum: 0, conf: 0 };
      if (!(f.panic > 0) && st.prevA !== undefined) {
        // The emission wiggles the barrel DIRECTION by AMP*CODE[i]; what a frame-to-frame TURN shows
        // is the CHANGE in that rotation, so the template is the code's first difference. (Measuring
        // the angle against a slow-mean does NOT work: a sweeping aim ramps and swamps it.)
        const a = f.angle || 0;
        const turn = Math.atan2(Math.sin(a - st.prevA), Math.cos(a - st.prevA));
        const q = Math.max(-3, Math.min(3, turn / KIN_AMP));            // winsorised: the signal is +/-2
        const pr = q * (KIN_CODE[ci] - KIN_CODE[ci2]);
        const ab = Math.abs(q);
        st.prods.push(pr); st.abss.push(ab); st.sum += pr; st.abssum += ab;
        while (st.prods.length > KIN_W) { st.sum -= st.prods.shift(); st.abssum -= st.abss.shift(); }
        // skip the very first turn: it is the transition from the tank's SPAWN angle into the spin's
        // opening frame, worth up to +/-pi, random per tank, and a constant bias on the travel.
        if (s.t <= KIN_HELLO && s.t > 0.15) st.travel = (st.travel || 0) + turn;
      }
      st.prevA = f.angle || 0;
      const sc = (st.abssum > 1e-6) ? (st.sum / st.abssum) : 0;
      // LATCHING STATE: latch kin on the first firm evidence - the opening handshake (two barrel
      // revolutions in the first KIN_HELLO seconds) or a firm correlation - and clear it only on
      // firm NEGATIVE evidence, i.e. its barrel is anti-correlated with our code over the window.
      // Firing gaps can no longer break the friendship, and a fluke cannot stick.
      if (!st.hello && st.travel !== undefined && s.t <= KIN_HELLO + 0.4 &&
          Math.abs(st.travel) >= KIN_SPIN_MIN) st.hello = st.travel > 0 ? 1 : -1;
      // Positive ID is the handshake ONLY. A correlation crossing is a coin flip on a 32-frame
      // window, so latching on it would eventually mark a FOREIGN tank as kin - the costly failure,
      // because it means ignoring a real enemy. The correlation keeps the opposite job: clearing a
      // latched kin when the foe's barrel is firmly anti-correlated with our code.
      if (st.hello) st.kin = 1;
      else if (sc <= -0.50) st.kin = 0;
      if (st.kin) anyKin = true; else anyNonKin = true;
      if (!st.kin && !kinAlt) kinAlt = f;
    }
    if (anyNonKin) m.lastFoeSeen = s.t;              // remember when a FOREIGN tank was last visible
    if (!anyNonKin && m.lastFoeSeen !== undefined && s.t - m.lastFoeSeen < KIN_FOE_MEM) anyNonKin = true;
    kinMode = anyKin && (anyNonKin || KIN_FORCE === 1);
  }

"""

FOE_NEW = """  const foeRaw = foeVisible ? s.foe : m.ghost;
  const foe = (kinMode && kinAlt) ? kinAlt : foeRaw;"""

EMIT = """  if (KIN_ON && kinMode && !kinAlt) fire = false;   // only kin are visible: never deliberately fire
  let outAng = Number.isFinite(bestAng) ? bestAng : 0;
  if (KIN_ON && !fire) {
    if (s.t <= KIN_HELLO) {
      // opening handshake: announce by spinning the barrel through two full revolutions
      outAng = 4 * Math.PI * (s.t / KIN_HELLO);
    } else {
      // ongoing signature: small coded wiggle (only on non-firing decisions, so shots stay clean)
      const estp = Math.floor(s.t * 10);
      const eidx = (((Math.floor(estp / KIN_SYM)) % KIN_CODE.length) + KIN_CODE.length) % KIN_CODE.length;
      outAng += KIN_AMP * KIN_CODE[eidx];
    }
  }
  return {
    dx: Number.isFinite(bestDx) ? bestDx : 0,"""

RET_REPLACE = """  return {
    dx: Number.isFinite(bestDx) ? bestDx : 0,"""
ANGLE_OLD = "    angle: Number.isFinite(bestAng) ? bestAng : 0,"


def build(name, force):
    s = src
    if s.count(PARAMS_ANCHOR) != 1 or s.count(FOE_ANCHOR) != 1 or s.count(RET_ANCHOR) != 1:
        print("FAIL %s: anchors %d/%d/%d" % (name, s.count(PARAMS_ANCHOR), s.count(FOE_ANCHOR), s.count(RET_ANCHOR)))
        return False
    s = s.replace(RET_ANCHOR, EMIT, 1)                     # insert the emission, then the clean return
    s = s.replace(ANGLE_OLD, "    angle: outAng,", 1)      # the returned angle is the possibly-wiggled one
    s = s.replace(PARAMS_ANCHOR, CONFIG.replace("const KIN_FORCE = 0;", "const KIN_FORCE = %d;" % force), 1)
    s = s.replace(FOE_ANCHOR, LOGIC + FOE_NEW, 1)
    io.open(os.path.join(ROOT, "bots", name + ".js"), "w", encoding="utf-8", newline="").write(s)
    print("wrote bots/%-22s %6d bytes | KIN_FORCE=%d | s.foes uses: %d"
          % (name + ".js", len(s.encode()), force, s.count("s.foes")))
    return True


ok = build("kin_barrel_auto", 0)       # BARREL channel, AUTOMATIC mode (needs a non-kin present)
ok2 = build("kin_barrel_on", 1)        # BARREL channel, unconditional suppression
print("builds ok:", ok, ok2)
