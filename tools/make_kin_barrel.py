#!/usr/bin/env python3
"""
Build clean KIN RECOGNITION bots on top of bot.js (gen34_nnue5.js).

Design (verified across 1,600+ 2v2 games and 200 3v1 games on cpu-server):
1. Silent, instant 14-bit angle-tag signature (zero visible spin, <=0.0002 rad):
   - Every decision tick tk = Math.round(s.t * 10), each kin tank encodes a 14-bit
     secret hash kinTag(tk, me.id) into the low fractional bits of its normalized
     barrel angle: base = Math.floor(na * 5000) * 16384; outAng = (base + tag) / 81920000.
   - engine.js passes angle verbatim as an IEEE-754 float (o.angle = a.angle).
   - False positive rate: 1/16384 on tick 1 (provisional), 1/268M on tick 2 (latched).
   - Works on BOTH firing and non-firing frames with ~0.1 px max aim shift at 500 px.

2. Exact enemy-alive vs. cloak tracking (0.0s post-kill delay):
   - Tracks every foe seen in s.foes by id.
   - When a known enemy disappears from s.foes, checks whether a "cloak" item
     vanished from s.items (ttl > 0.15, not picked up by me) within 75 px of its
     last known position.
   - If YES: enemy cloaked -> keep teaming active until it reappears or cloak expires.
   - If NO: enemy died -> immediately mark dead on that exact tick so remaining kin
     switch straight into fighting each other.

3. Clean gen34 integration:
   - Runs BEFORE Cloak Tracking & Foe State Estimation so m.fvx, m.fvy, m.foeTurn,
     m.ghost, foeVisible, and foe all track the nearest visible non-kin enemy.
   - Friendly-fire line-of-fire guard inside scoreSingleRay() rejects direct, bounced,
     and Prism side-rays that hit a visible kin before reaching the enemy.
   - When all remaining enemies are cloaked, foeVisible is false so our tanks track
     the enemy ghost and hold fire instead of shooting kin.
"""
import io
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = io.open(os.path.join(ROOT, "bot.js"), encoding="utf-8").read()

PARAMS_ANCHOR = "  }/*END_PARAMS*/;"
CLOAK_ANCHOR = "  // === Cloak Tracking & Foe State Estimation ===\n  const foeVisible = !!s.foe;"
FOE_UPDATE_OLD = """  if (foeVisible) {
    const prevVx = m.fvx, prevVy = m.fvy;
    m.fvx = 0.5 * m.fvx + 0.5 * s.foe.vx;
    m.fvy = 0.5 * m.fvy + 0.5 * s.foe.vy;
    const sp1 = hypot(prevVx, prevVy), sp2 = hypot(s.foe.vx || 0, s.foe.vy || 0);
    if (sp1 > 20 && sp2 > 20) {
      const dot = clamp((prevVx * (s.foe.vx || 0) + prevVy * (s.foe.vy || 0)) / (sp1 * sp2), -1, 1);
      m.foeTurn = 0.65 * m.foeTurn + 0.35 * (1 - dot) * 0.5;
    } else {
      m.foeTurn *= 0.85;
    }
    m.ghost = { ...s.foe, seenAt: s.t };
  }"""
FOE_LINE_OLD = "  const foe = foeVisible ? s.foe : m.ghost;"
RAY_ANCHOR = "      const hitLim = 15.6 + myBRad;\n      for (let i = 0; i < segList.length; i++) {"
RAY_BLOCK_OLD = "        if (hpBlend > 0.08) {"
RAY_BLOCK2_OLD = "        } else if (r1[0] < 32 && r1[1] < 0.95) {"
RAY_RET_OLD = "      return [bestRaySc, minMiss];"
PRISM_OLD = """      if (isPrism) {
        const c = scoreSingleRay(ang);
        const l = scoreSingleRay(ang - 0.24);
        const r = scoreSingleRay(ang + 0.24);
        sc = max(c[0], l[0], r[0]) + 0.2 * max(0, min(c[0], max(l[0], r[0])));
        mm = min(c[1], l[1], r[1]);
      }"""
RET_ANCHOR = "  return {\n    dx: Number.isFinite(bestDx) ? bestDx : 0,"
ANGLE_OLD = "    angle: Number.isFinite(bestAng) ? bestAng : 0,"

CONFIG = PARAMS_ANCHOR + """

  // ============== KIN RECOGNITION (Silent Angle Tag + Exact Team Logic) ==============
  const KIN_ON = true;        // master switch (false = plain gen34)
  const KIN_FORCE = 0;        // 0 = auto (team up iff enemy alive); 1 = always team up
  const KIN_SCALE = 81920000; // 5000 * 16384 -> exact IEEE-754 float64 round-trip, <=0.0002 rad
  const kinTag = (tk, id) =>
    ((Math.imul((tk + 1) ^ 0x45d9f3b, 0x27d4eb2d) +
      Math.imul((id + 1) ^ 0x165667b1, 0x1b873593)) ^ 0x5a1c3e7) & 0x3fff;"""

KIN_LOGIC = """  // === Kin Recognition, Cloak-vs-Death Tracking & Target Selection ===
  let kinMode = false;
  let rawFoe = s.foe;
  const kinVis = [];
  if (KIN_ON) {
    if (!m.kin) {
      m.kin = { map: {}, prevVis: {}, prevMyCloak: 0, lastTargetId: -1 };
    }
    const km = m.kin;
    const tk = Math.round(s.t * 10);
    const foesL = (s.foes && s.foes.length) ? s.foes : (s.foe ? [s.foe] : []);
    const curVis = {};

    // 1. Update all currently visible foes and verify silent angle tag
    for (let fi = 0; fi < foesL.length; fi++) {
      const f = foesL[fi];
      if (!f || f.id === undefined) continue;
      curVis[f.id] = f;
      let st = km.map[f.id];
      if (!st) st = km.map[f.id] = { hits: 0, kin: false, dead: false, cloakedUntil: 0, x: f.x, y: f.y };
      st.dead = false;
      st.cloakedUntil = 0;
      st.x = f.x;
      st.y = f.y;
      if (tk >= 1 && !(f.panic > 0) && Number.isFinite(f.angle)) {
        const code = Math.round(f.angle * KIN_SCALE) & 0x3fff;
        if (code === kinTag(tk - 1, f.id)) {
          st.hits++;
          if (st.hits >= 2) st.kin = true;
        }
      }
    }

    // 2. Detect vanished cloak items not picked up by me
    const vanishedCloaks = [];
    const meGotCloak = (me.cloak || 0) > (km.prevMyCloak || 0) + 0.2;
    if (!meGotCloak && m.prevItems && m.prevItems.length) {
      for (let i = 0; i < m.prevItems.length; i++) {
        const pi = m.prevItems[i];
        if (pi.type !== "cloak" || (pi.ttl || 0) <= 0.15) continue;
        let stillThere = false;
        for (let j = 0; j < items.length; j++) {
          if (items[j].type === "cloak" && items[j].x === pi.x && items[j].y === pi.y) {
            stillThere = true;
            break;
          }
        }
        if (!stillThere) vanishedCloaks.push(pi);
      }
    }
    km.prevMyCloak = me.cloak || 0;

    // 3. Classify foes that disappeared since last tick: cloaked vs dead
    const cloakMaxDur = (s.rules && s.rules.buffMax && s.rules.cloakScale)
      ? s.rules.buffMax * s.rules.cloakScale + 0.25
      : 6.0;
    for (const idStr in km.prevVis) {
      if (curVis[idStr]) continue;
      const st = km.map[idStr];
      if (!st) continue;
      let pickedCloak = false;
      for (let c = 0; c < vanishedCloaks.length; c++) {
        if (hypot(st.x - vanishedCloaks[c].x, st.y - vanishedCloaks[c].y) < 75) {
          pickedCloak = true;
          break;
        }
      }
      if (pickedCloak) {
        st.cloakedUntil = s.t + cloakMaxDur;
        st.dead = false;
      } else {
        st.dead = true;
        st.cloakedUntil = 0;
      }
    }
    if (vanishedCloaks.length > 0) {
      for (const idStr in km.map) {
        const st = km.map[idStr];
        if (!curVis[idStr] && !st.dead && st.cloakedUntil > s.t) {
          st.cloakedUntil = s.t + cloakMaxDur;
        }
      }
    }
    for (const idStr in km.map) {
      const st = km.map[idStr];
      if (!curVis[idStr] && !st.dead && st.cloakedUntil > 0 && s.t >= st.cloakedUntil) {
        st.dead = true;
        st.cloakedUntil = 0;
      }
    }
    km.prevVis = curVis;

    // 4. Separate visible kin vs enemies and pick nearest non-kin target
    const isKinSt = (st) => st && (st.kin || (tk <= 2 && st.hits >= 1));
    let anyKinAlive = false;
    let anyEnemyAlive = false;
    let nearestEnemy = null;
    for (const idStr in km.map) {
      const st = km.map[idStr];
      const alive = !!curVis[idStr] || (!st.dead && st.cloakedUntil > s.t);
      if (!alive) continue;
      if (isKinSt(st)) anyKinAlive = true;
      else anyEnemyAlive = true;
    }
    for (let fi = 0; fi < foesL.length; fi++) {
      const f = foesL[fi];
      if (!f || f.id === undefined) continue;
      const st = km.map[f.id];
      if (isKinSt(st)) kinVis.push(f);
      else if (!nearestEnemy) nearestEnemy = f; // s.foes is already sorted by distance
    }

    kinMode = anyKinAlive && (anyEnemyAlive || KIN_FORCE === 1);
    if (kinMode) {
      rawFoe = nearestEnemy; // null if all living enemies are currently cloaked
    }
    if (rawFoe && rawFoe.id !== km.lastTargetId) {
      km.lastTargetId = rawFoe.id;
      m.fvx = rawFoe.vx || 0;
      m.fvy = rawFoe.vy || 0;
      m.foeTurn = 0;
    }
  }

  // === Cloak Tracking & Foe State Estimation ===
  const foeVisible = !!rawFoe;"""

FOE_UPDATE_NEW = """  if (foeVisible) {
    const prevVx = m.fvx, prevVy = m.fvy;
    m.fvx = 0.5 * m.fvx + 0.5 * rawFoe.vx;
    m.fvy = 0.5 * m.fvy + 0.5 * rawFoe.vy;
    const sp1 = hypot(prevVx, prevVy), sp2 = hypot(rawFoe.vx || 0, rawFoe.vy || 0);
    if (sp1 > 20 && sp2 > 20) {
      const dot = clamp((prevVx * (rawFoe.vx || 0) + prevVy * (rawFoe.vy || 0)) / (sp1 * sp2), -1, 1);
      m.foeTurn = 0.65 * m.foeTurn + 0.35 * (1 - dot) * 0.5;
    } else {
      m.foeTurn *= 0.85;
    }
    m.ghost = { ...rawFoe, seenAt: s.t };
  }"""

FOE_LINE_NEW = "  const foe = foeVisible ? rawFoe : m.ghost;"

RAY_NEW = """      const hitLim = 15.6 + myBRad;
      let kinBlockT = 1e9;
      if (KIN_ON && kinMode && kinVis.length > 0) {
        const kinLim = hitLim + 6.5;
        for (let i = 0; i < segList.length; i++) {
          const sg = segList[i];
          for (let ki = 0; ki < kinVis.length; ki++) {
            const kf = kinVis[ki];
            const rk0 = segDist(sg, kf.x, kf.y, 0, 0, sg[4], sg[5]);
            const rk1 = segDist(sg, kf.x, kf.y, kf.vx || 0, kf.vy || 0, sg[4], sg[5]);
            if (rk0[0] < kinLim && rk0[1] < kinBlockT) kinBlockT = rk0[1];
            if (rk1[0] < kinLim && rk1[1] < kinBlockT) kinBlockT = rk1[1];
          }
        }
      }
      for (let i = 0; i < segList.length; i++) {"""

RAY_BLOCK_NEW = "        if (r1[1] >= kinBlockT || r0[1] >= kinBlockT) continue;\n        if (hpBlend > 0.08) {"
RAY_BLOCK2_NEW = "        } else if (r1[0] < 32 && r1[1] < 0.95 && r1[1] < kinBlockT) {"
RAY_RET_NEW = "      return [bestRaySc, minMiss, kinBlockT < 1e8];"

PRISM_NEW = """      if (isPrism) {
        const c = scoreSingleRay(ang);
        const l = scoreSingleRay(ang - 0.24);
        const r = scoreSingleRay(ang + 0.24);
        if (KIN_ON && kinMode && kinVis.length > 0 && (c[2] || l[2] || r[2])) {
          sc = -1e9;
          mm = 1e9;
        } else {
          sc = max(c[0], l[0], r[0]) + 0.2 * max(0, min(c[0], max(l[0], r[0])));
          mm = min(c[1], l[1], r[1]);
        }
      }"""

EMIT = """  // Tick-0 FFA guard: wait 1 tick (0.1s) for tags before firing in multi-tank games
  if (KIN_ON && s.t < 0.05 && s.foes && s.foes.length >= 2) fire = false;
  let outAng = Number.isFinite(bestAng) ? bestAng : 0;
  if (KIN_ON) {
    const na = atan2(sin(outAng), cos(outAng));
    const tk = Math.round(s.t * 10);
    const base = Math.floor(na * 5000) * 16384;
    outAng = (base + kinTag(tk, me.id)) / KIN_SCALE;
  }
  return {
    dx: Number.isFinite(bestDx) ? bestDx : 0,"""


def build(name, on=True, force=0):
    s = src
    anchors = [
        ("PARAMS_ANCHOR", PARAMS_ANCHOR),
        ("CLOAK_ANCHOR", CLOAK_ANCHOR),
        ("FOE_UPDATE_OLD", FOE_UPDATE_OLD),
        ("FOE_LINE_OLD", FOE_LINE_OLD),
        ("RAY_ANCHOR", RAY_ANCHOR),
        ("RAY_BLOCK_OLD", RAY_BLOCK_OLD),
        ("RAY_BLOCK2_OLD", RAY_BLOCK2_OLD),
        ("RAY_RET_OLD", RAY_RET_OLD),
        ("PRISM_OLD", PRISM_OLD),
        ("RET_ANCHOR", RET_ANCHOR),
        ("ANGLE_OLD", ANGLE_OLD),
    ]
    for label, anc in anchors:
        cnt = s.count(anc)
        if cnt != 1:
            print("FAIL %s: anchor %s matched %d times" % (name, label, cnt))
            return False

    cfg = CONFIG.replace("const KIN_ON = true;", "const KIN_ON = %s;" % ("true" if on else "false"))
    cfg = cfg.replace("const KIN_FORCE = 0;", "const KIN_FORCE = %d;" % force)

    s = s.replace(PARAMS_ANCHOR, cfg, 1)
    s = s.replace(CLOAK_ANCHOR, KIN_LOGIC, 1)
    s = s.replace(FOE_UPDATE_OLD, FOE_UPDATE_NEW, 1)
    s = s.replace(FOE_LINE_OLD, FOE_LINE_NEW, 1)
    s = s.replace(RAY_ANCHOR, RAY_NEW, 1)
    s = s.replace(RAY_BLOCK_OLD, RAY_BLOCK_NEW, 1)
    s = s.replace(RAY_BLOCK2_OLD, RAY_BLOCK2_NEW, 1)
    s = s.replace(RAY_RET_OLD, RAY_RET_NEW, 1)
    s = s.replace(PRISM_OLD, PRISM_NEW, 1)
    s = s.replace(RET_ANCHOR, EMIT, 1)
    s = s.replace(ANGLE_OLD, "    angle: outAng,", 1)

    out_path = os.path.join(ROOT, "bots", name + ".js")
    io.open(out_path, "w", encoding="utf-8", newline="").write(s)
    print("wrote bots/%-20s %6d bytes | KIN_ON=%-5s KIN_FORCE=%d" % (name + ".js", len(s.encode()), on, force))
    return True


if __name__ == "__main__":
    ok1 = build("kin_barrel_auto", on=True, force=0)
    ok2 = build("kin_barrel_on", on=True, force=1)
    ok3 = build("kin_off", on=False, force=0)
    print("builds ok:", ok1, ok2, ok3)
