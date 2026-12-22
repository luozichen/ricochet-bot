"use strict";
/**
 * Canonical Feature Extractor v2 & Action Codec for Ricochet Arena RL.
 *
 * Zero external dependencies. Used identically by:
 *   - rl/train/collect_bc.js (Behavior Cloning dataset generation)
 *   - rl/env/worker.js       (Parallel Node RL rollout workers)
 *   - rl/eval/eval_onnx.js   (ONNX Runtime CPU evaluation)
 *   - rl/eval/export_js.py   (Inlined verbatim into standalone JS bot)
 *   - rl/cpp/extract.hpp     (Bit-exact C++17 mirror for 250k+ SPS OpenMP engine)
 *
 * v2 Observation layout (packed sequentially into one Float32Array of length 7248):
 *   scalars     : [96]           offset 0     (64 core + cloak ghost + 8-ray wall lidar + zone exit + lead/bank shot physics + weapon stats)
 *   grid        : [10, 24, 24]   offset 96    (len 5760)
 *   entities    : [48, 28]       offset 5856  (len 1344; foes/ghosts, bullets+1-bounce threat, ball lightnings, items, exact wall segments!)
 *   entity_mask : [48]           offset 7200  (len 48)
 *   total floats: 7248 (28,992 bytes)
 */

const RL_SPEC = Object.freeze({
  SCALAR_DIM: 96,
  GRID_C: 10,
  GRID_S: 24,
  GRID_CELL: 30,
  GRID_LEN: 10 * 24 * 24,
  MAX_ENT: 48,
  ENT_DIM: 28,
  ENT_LEN: 48 * 28,
  MASK_LEN: 48,
  TOTAL_FLOATS: 96 + 10 * 24 * 24 + 48 * 28 + 48,
  NUM_MOVE: 17,
  NUM_AIM_BINS: 64,
  NUM_MASTERY: 3,
  OFF_SCALAR: 0,
  OFF_GRID: 96,
  OFF_ENT: 96 + 10 * 24 * 24,
  OFF_MASK: 96 + 10 * 24 * 24 + 48 * 28,
});

const RL_TWO_PI = Math.PI * 2;
const RL_MOVE_DX = new Float32Array(17);
const RL_MOVE_DY = new Float32Array(17);
for (let k = 0; k < 16; k++) {
  const a = (k * RL_TWO_PI) / 16;
  RL_MOVE_DX[k + 1] = Math.cos(a);
  RL_MOVE_DY[k + 1] = Math.sin(a);
}
const RL_MASTERIES = ["lava", "storm", "ice"];

function _rlClamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function _rlHitChance(d) {
  const u = _rlClamp((d - 32) / 32, 0, 1);
  return 0.05 + 0.95 * u * u * u;
}

function _rlPointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function _rlSegHitsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
  const minX = rx, maxX = rx + rw, minY = ry, maxY = ry + rh;
  const dx = x2 - x1, dy = y2 - y1;
  let t0 = 0, t1 = 1;
  const p0 = -dx, q0 = x1 - minX;
  const p1 = dx, q1 = maxX - x1;
  const p2 = -dy, q2 = y1 - minY;
  const p3 = dy, q3 = maxY - y1;
  const ps = [p0, p1, p2, p3];
  const qs = [q0, q1, q2, q3];
  for (let i = 0; i < 4; i++) {
    const p = ps[i], q = qs[i];
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function _rlHasLOS(x1, y1, x2, y2, walls, skipIdx) {
  for (let i = 0; i < walls.length; i++) {
    if (i === skipIdx) continue;
    const w = walls[i];
    if (_rlSegHitsRect(x1, y1, x2, y2, w.x, w.y, w.w, w.h)) return false;
  }
  return true;
}

/**
 * Raycast from (ox, oy) in unit direction (dx, dy) up to maxDist against arena bounds [4..956]x[4..536]
 * and all wall rects (inflated by pad). Returns { dist, nx, ny, hit }.
 */
function _rlRaycast(ox, oy, dx, dy, maxDist, walls, pad) {
  let bestT = maxDist;
  let nx = 0, ny = 0, hit = false;

  // Arena borders
  if (dx < -1e-8) {
    const t = (4 + pad - ox) / dx;
    if (t >= 0 && t < bestT) { bestT = t; nx = 1; ny = 0; hit = true; }
  } else if (dx > 1e-8) {
    const t = (956 - pad - ox) / dx;
    if (t >= 0 && t < bestT) { bestT = t; nx = -1; ny = 0; hit = true; }
  }
  if (dy < -1e-8) {
    const t = (4 + pad - oy) / dy;
    if (t >= 0 && t < bestT) { bestT = t; nx = 0; ny = 1; hit = true; }
  } else if (dy > 1e-8) {
    const t = (536 - pad - oy) / dy;
    if (t >= 0 && t < bestT) { bestT = t; nx = 0; ny = -1; hit = true; }
  }

  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const minX = w.x - pad, maxX = w.x + w.w + pad;
    const minY = w.y - pad, maxY = w.y + w.h + pad;
    let tmin = -1e9, tmax = 1e9;
    let hnx = 0, hny = 0;

    if (Math.abs(dx) < 1e-8) {
      if (ox < minX || ox > maxX) continue;
    } else {
      const inv = 1 / dx;
      let t1 = (minX - ox) * inv, t2 = (maxX - ox) * inv;
      let sgn = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sgn = 1; }
      if (t1 > tmin) { tmin = t1; hnx = sgn; hny = 0; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    if (Math.abs(dy) < 1e-8) {
      if (oy < minY || oy > maxY) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - oy) * inv, t2 = (maxY - oy) * inv;
      let sgn = -1;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sgn = 1; }
      if (t1 > tmin) { tmin = t1; hnx = 0; hny = sgn; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    if (tmin >= 0 && tmin < bestT) {
      bestT = tmin;
      nx = hnx;
      ny = hny;
      hit = true;
    }
  }
  return { dist: bestT, nx, ny, hit };
}

function _rlPointInHostileZone(wx, wy, zones, mastery) {
  if (wx < 16 || wx > 944 || wy < 16 || wy > 524) return true;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (z.type === mastery) continue;
    if (wx < z.x || wx > z.x + z.w || wy < z.y || wy > z.y + z.h) continue;
    if (!z.poly || _rlPointInPoly(wx, wy, z.poly)) return true;
  }
  return false;
}

/**
 * Build static 96x54 (10px/cell) wall occupancy/proximity raster once per map.
 */
function _rlBuildWallMap(walls) {
  const W = 96, H = 54;
  const buf = new Float32Array(W * H);
  for (let gy = 0; gy < H; gy++) {
    const wy = gy * 10 + 5;
    for (let gx = 0; gx < W; gx++) {
      const wx = gx * 10 + 5;
      let minD = 999;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const cx = wx < w.x ? w.x : wx > w.x + w.w ? w.x + w.w : wx;
        const cy = wy < w.y ? w.y : wy > w.y + w.h ? w.y + w.h : wy;
        const d = Math.hypot(wx - cx, wy - cy);
        if (d < minD) minD = d;
      }
      if (minD <= 16) buf[gy * W + gx] = 1.0;
      else if (minD < 36) buf[gy * W + gx] = (36 - minD) / 20.0;
    }
  }
  return buf;
}

/**
 * Extract canonical v2 Float32Array observation of length RL_SPEC.TOTAL_FLOATS (7248).
 */
function rlExtractObs(s, m, out) {
  const buf = out || new Float32Array(RL_SPEC.TOTAL_FLOATS);
  buf.fill(0);

  const me = s.me;
  const walls = s.walls || [];
  const zones = s.zones || [];
  const foes = s.foes || [];
  const balls = s.balls || [];
  const items = s.items || [];
  const bls = s.ballLightnings || [];
  const curT = s.t || 0;

  // Cache static wall raster & reset ghost memory on new match
  const wSig = walls.length > 0 ? walls.length * 1000003 + walls[0].x * 997 + walls[0].y : 0;
  if (!m || m._rlWallSig !== wSig || !m._rlWallMap || (m._rlLastT !== undefined && curT < m._rlLastT)) {
    const wm = _rlBuildWallMap(walls);
    if (m) {
      m._rlWallSig = wSig;
      m._rlWallMap = wm;
      m._rlFoeMem = {};
    }
  }
  if (m) m._rlLastT = curT;
  const wallMap = m ? m._rlWallMap : _rlBuildWallMap(walls);
  const foeMem = m ? (m._rlFoeMem || (m._rlFoeMem = {})) : {};

  // Update cloaked-foe ghost memory
  const seenIds = {};
  for (let i = 0; i < foes.length; i++) {
    const f = foes[i];
    seenIds[f.id] = true;
    foeMem[f.id] = {
      id: f.id,
      x: f.x,
      y: f.y,
      vx: f.vx || 0,
      vy: f.vy || 0,
      hp: f.hp,
      angle: f.angle || 0,
      t: curT,
    };
  }
  // Build augmented foe list: visible foes + recently vanished (cloaked) ghost foes
  const allFoes = [];
  for (let i = 0; i < foes.length; i++) {
    allFoes.push({ f: foes[i], isGhost: false, age: 0 });
  }
  const memKeys = Object.keys(foeMem);
  for (let i = 0; i < memKeys.length; i++) {
    const rec = foeMem[memKeys[i]];
    if (seenIds[rec.id]) continue;
    const age = curT - rec.t;
    // Cloak lasts at most ~6s (8s * 0.72); only treat as ghost if vanished recently with hp > 0
    if (age > 0 && age <= 6.5 && rec.hp > 0) {
      const ex = _rlClamp(rec.x + rec.vx * Math.min(age, 1.5) * 0.5, 24, 936);
      const ey = _rlClamp(rec.y + rec.vy * Math.min(age, 1.5) * 0.5, 24, 516);
      allFoes.push({
        f: {
          id: rec.id, x: ex, y: ey, vx: rec.vx, vy: rec.vy, hp: rec.hp,
          angle: rec.angle, shieldHp: 0, iceArmorHp: 0, ultReady: false,
          ultFire: 0, ultStorm: 0, cd: 0, debuffs: {},
          shield: 0, power: 0, prism: 0, haste: 0, ricochet: 0, vamp: 0,
        },
        isGhost: true,
        age,
      });
    }
  }
  const mx = me.x, my = me.y;
  allFoes.sort((a, b) => {
    if (a.isGhost !== b.isGhost) return a.isGhost ? 1 : -1;
    const da = Math.hypot(a.f.x - mx, a.f.y - my);
    const db = Math.hypot(b.f.x - mx, b.f.y - my);
    return da !== db ? da - db : a.f.id - b.f.id;
  });

  const mastery = me.mastery || "lava";
  const ammo = me.ammo || {};
  const ammoCd = me.ammoCd || {};
  const hasElem = (ammo.fire > 0) || (ammo.ice > 0) || (ammo.lightning > 0);
  const myBulletSpeed =
    400 * (me.vamp > 0 ? 1.15 : 1) * (hasElem ? 1.5 : 1) * (me.ultFire > 0 ? 1.45 : 1);
  const myMaxRange = 480 + (me.ricochet > 0 ? 180 : 0);
  const myMaxBounces = 1 + (me.prism > 0 ? 1 : 0) + (me.ricochet > 0 ? 2 : 0);
  const myBounceLoss = me.ricochet > 0 ? 150 * 0.55 : 150;
  const myEffDamage = 20 * (me.power > 0 ? 1.45 : 1) * (hasElem ? 1.35 : 1) * (s.dmgScale || 1);

  // =========================================================================
  // 1. SCALARS [96]
  // =========================================================================
  let idx = RL_SPEC.OFF_SCALAR;
  // Self kinematics (8)
  buf[idx++] = mx / 960;
  buf[idx++] = my / 540;
  buf[idx++] = _rlClamp((me.vx || 0) / 150, -2, 2);
  buf[idx++] = _rlClamp((me.vy || 0) / 150, -2, 2);
  buf[idx++] = Math.cos(me.angle || 0);
  buf[idx++] = Math.sin(me.angle || 0);
  buf[idx++] = Math.cos(me.heading || 0);
  buf[idx++] = Math.sin(me.heading || 0);

  // Self vitals & combat (11) [v2.2.0 calibrated: iceArmorCap=100, ultCost=6, ultCd=20, iceStasis encoded negative in lock slot]
  buf[idx++] = _rlClamp(me.hp / 200, 0, 1.5);
  buf[idx++] = _rlClamp((me.shieldHp || 0) / 65, 0, 1.5);
  buf[idx++] = _rlClamp((me.iceArmorHp || 0) / 100, 0, 1.5);
  buf[idx++] = _rlClamp((me.cd || 0) / 0.6, 0, 2);
  buf[idx++] = me.ultReady ? 1 : 0;
  buf[idx++] = _rlClamp((me.ultStacks || 0) / 6, 0, 2);
  buf[idx++] = _rlClamp((me.ultCd || 0) / 20, 0, 1.5);
  buf[idx++] = _rlClamp((me.ultFire || 0) / 10, 0, 1.5);
  buf[idx++] = _rlClamp((me.ultStorm || 0) / 10, 0, 1.5);
  buf[idx++] = me.locked ? 1 : 0;
  buf[idx++] = (me.iceStasis || 0) > 0
    ? -_rlClamp(me.iceStasis / 3.0, 0, 1.5)
    : _rlClamp((me.lock || 0) / 2, 0, 1.5);

  // Self mastery one-hot (3)
  buf[idx++] = mastery === "lava" ? 1 : 0;
  buf[idx++] = mastery === "ice" ? 1 : 0;
  buf[idx++] = mastery === "storm" ? 1 : 0;

  // Self zones on-foot (3)
  const myZones = me.zones || [];
  buf[idx++] = myZones.includes("lava") ? 1 : 0;
  buf[idx++] = myZones.includes("ice") ? 1 : 0;
  buf[idx++] = myZones.includes("storm") ? 1 : 0;

  // Self buffs (7)
  buf[idx++] = _rlClamp((me.shield || 0) / 8, 0, 1.5);
  buf[idx++] = _rlClamp((me.power || 0) / 8, 0, 1.5);
  buf[idx++] = _rlClamp((me.prism || 0) / 8, 0, 1.5);
  buf[idx++] = _rlClamp((me.cloak || 0) / 8, 0, 1.5);
  buf[idx++] = _rlClamp((me.haste || 0) / 8, 0, 1.5);
  buf[idx++] = _rlClamp((me.ricochet || 0) / 8, 0, 1.5);
  buf[idx++] = _rlClamp((me.vamp || 0) / 8, 0, 1.5);

  // Self ammo & ammoCd (6)
  buf[idx++] = _rlClamp((ammo.fire || 0) / 10, 0, 1.5);
  buf[idx++] = _rlClamp((ammo.ice || 0) / 10, 0, 1.5);
  buf[idx++] = _rlClamp((ammo.lightning || 0) / 10, 0, 1.5);
  buf[idx++] = _rlClamp((ammoCd.fire || 0) / 20, 0, 1.5);
  buf[idx++] = _rlClamp((ammoCd.ice || 0) / 20, 0, 1.5);
  buf[idx++] = _rlClamp((ammoCd.lightning || 0) / 20, 0, 1.5);

  // Self debuffs (10)
  const db = me.debuffs || {};
  buf[idx++] = _rlClamp((db.burn ? db.burn.stacks : 0) / 5, 0, 2);
  buf[idx++] = _rlClamp((db.burn ? db.burn.timer : 0) / 500, 0, 1.5);
  buf[idx++] = _rlClamp((db.frost ? db.frost.stacks : 0) / 5, 0, 2);
  buf[idx++] = _rlClamp((db.frost ? db.frost.timer : 0) / 500, 0, 1.5);
  buf[idx++] = _rlClamp((db.shock ? db.shock.stacks : 0) / 5, 0, 2);
  buf[idx++] = _rlClamp((db.shock ? db.shock.timer : 0) / 500, 0, 1.5);
  buf[idx++] = _rlClamp((db.slow ? db.slow.timer : 0) / 200, 0, 1.5);
  buf[idx++] = _rlClamp((db.freeze ? db.freeze.timer : 0) / 200, 0, 1.5);
  buf[idx++] = _rlClamp((db.paralyze ? db.paralyze.timer : 0) / 200, 0, 1.5);
  buf[idx++] = _rlClamp((me.panic || 0) / 3, 0, 1.5);

  // Global arena / meta (8)
  buf[idx++] = _rlClamp(curT / 120, 0, 2);
  buf[idx++] = _rlClamp((s.escalation || 0) / 5, 0, 2);
  buf[idx++] = _rlClamp((s.dmgScale || 1) - 1, 0, 3);
  buf[idx++] = _rlClamp(foes.length / 3, 0, 1);
  buf[idx++] = _rlClamp(balls.length / 20, 0, 1.5);
  buf[idx++] = _rlClamp(items.length / 6, 0, 1.5);
  buf[idx++] = _rlClamp(bls.length / 6, 0, 1.5);
  buf[idx++] = curT < 0.05 ? 1 : 0;

  // Primary foe summary (8) [56..63] + ghost status (4) [64..67]
  const primary = allFoes.length > 0 ? allFoes[0] : null;
  let primaryLOS = false;
  if (primary) {
    const f = primary.f;
    const fdx = f.x - mx, fdy = f.y - my;
    const fd = Math.hypot(fdx, fdy);
    const invD = fd > 1e-4 ? 1 / fd : 0;
    primaryLOS = _rlHasLOS(mx, my, f.x, f.y, walls, -1);
    buf[idx++] = 1;
    buf[idx++] = _rlClamp(fdx / 960, -1, 1);
    buf[idx++] = _rlClamp(fdy / 540, -1, 1);
    buf[idx++] = _rlClamp(fd / 1100, 0, 1.5);
    buf[idx++] = fdx * invD;
    buf[idx++] = fdy * invD;
    buf[idx++] = _rlClamp(f.hp / 200, 0, 1.5);
    buf[idx++] = primaryLOS ? 1 : 0;
    // Ghost status [64..67]
    buf[idx++] = primary.isGhost ? 1 : 0;
    buf[idx++] = _rlClamp(primary.age / 8.0, 0, 1.5);
    buf[idx++] = f.x / 960;
    buf[idx++] = f.y / 540;
  } else {
    idx += 12;
  }

  // 8-ray wall clearance lidar [68..75] (padded by tank radius 16)
  for (let k = 0; k < 8; k++) {
    const a = (k * RL_TWO_PI) / 8;
    const rc = _rlRaycast(mx, my, Math.cos(a), Math.sin(a), 250, walls, 16);
    buf[idx++] = _rlClamp(rc.dist / 250, 0, 1);
  }

  // Hostile-zone shortest-exit gradient [76..79]
  const inHostile = _rlPointInHostileZone(mx, my, zones, mastery);
  if (inHostile) {
    let bestExitD = 220;
    let bestAng = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k * RL_TWO_PI) / 16;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (let step = 20; step <= 200; step += 20) {
        if (step >= bestExitD) break;
        const tx = mx + ca * step, ty = my + sa * step;
        if (tx < 20 || tx > 940 || ty < 20 || ty > 520) break;
        if (!_rlHasLOS(mx, my, tx, ty, walls, -1)) break;
        if (!_rlPointInHostileZone(tx, ty, zones, mastery)) {
          bestExitD = step;
          bestAng = a;
          break;
        }
      }
    }
    buf[idx++] = 1;
    buf[idx++] = Math.cos(bestAng);
    buf[idx++] = Math.sin(bestAng);
    buf[idx++] = _rlClamp(bestExitD / 200, 0, 1.2);
  } else {
    idx += 4;
  }

  // Direct lead-shot [80..85] & Best 1-bounce bank-shot [86..91]
  if (primary) {
    const f = primary.f;
    const fdx = f.x - mx, fdy = f.y - my;
    const fd = Math.hypot(fdx, fdy);
    const leadT = _rlClamp(fd / myBulletSpeed, 0, 1.2);
    const lx = _rlClamp(f.x + (f.vx || 0) * leadT * 0.85, 20, 940);
    const ly = _rlClamp(f.y + (f.vy || 0) * leadT * 0.85, 20, 520);
    const ldx = lx - mx, ldy = ly - my;
    const ld = Math.hypot(ldx, ldy);
    const invLd = ld > 1e-4 ? 1 / ld : 0;
    const leadLOS = _rlHasLOS(mx, my, lx, ly, walls, -1) && ld <= myMaxRange;
    const baseHc = _rlHitChance(fd);
    const hc = hasElem ? Math.min(1, baseHc + (1 - baseHc) * 0.65) : baseHc;

    buf[idx++] = 1;
    buf[idx++] = leadLOS ? 1 : 0;
    buf[idx++] = ldx * invLd;
    buf[idx++] = ldy * invLd;
    buf[idx++] = hc;
    buf[idx++] = _rlClamp(leadT / 1.2, 0, 1.2);

    // 1-bounce bank-shot search across 4 arena borders + internal wall faces
    let bestBankD = myMaxRange - myBounceLoss;
    let hasBank = 0, bankCos = 0, bankSin = 0, bankWall = 0;

    const tryMirror = (rx, ry, isVert, planePos, segMin, segMax, skipW, isWall) => {
      // Reflect lead point (lx, ly) across plane
      const mxT = isVert ? 2 * planePos - rx : rx;
      const myT = isVert ? ry : 2 * planePos - ry;
      const vx = mxT - mx, vy = myT - my;
      const totD = Math.hypot(vx, vy);
      if (totD < 20 || totD >= bestBankD) return;
      const denom = isVert ? vx : vy;
      if (Math.abs(denom) < 1e-6) return;
      const t = (planePos - (isVert ? mx : my)) / denom;
      if (t <= 0.02 || t >= 0.98) return;
      const bx = mx + vx * t, by = my + vy * t;
      const coord = isVert ? by : bx;
      if (coord < segMin || coord > segMax) return;
      if (!_rlHasLOS(mx, my, bx, by, walls, skipW)) return;
      if (!_rlHasLOS(bx, by, rx, ry, walls, skipW)) return;
      bestBankD = totD;
      hasBank = 1;
      bankCos = vx / totD;
      bankSin = vy / totD;
      bankWall = isWall ? 1 : 0;
    };

    // 4 arena borders (offset 4px)
    tryMirror(lx, ly, true, 4, 8, 532, -1, false);
    tryMirror(lx, ly, true, 956, 8, 532, -1, false);
    tryMirror(lx, ly, false, 4, 8, 952, -1, false);
    tryMirror(lx, ly, false, 536, 8, 952, -1, false);

    // Internal wall faces
    for (let wi = 0; wi < walls.length; wi++) {
      const w = walls[wi];
      if (w.w >= w.h) {
        // Horizontal bar: top and bottom faces
        if (my < w.y && ly < w.y) tryMirror(lx, ly, false, w.y - 4, w.x, w.x + w.w, wi, true);
        if (my > w.y + w.h && ly > w.y + w.h) tryMirror(lx, ly, false, w.y + w.h + 4, w.x, w.x + w.w, wi, true);
      } else {
        // Vertical bar: left and right faces
        if (mx < w.x && lx < w.x) tryMirror(lx, ly, true, w.x - 4, w.y, w.y + w.h, wi, true);
        if (mx > w.x + w.w && lx > w.x + w.w) tryMirror(lx, ly, true, w.x + w.w + 4, w.y, w.y + w.h, wi, true);
      }
    }

    buf[idx++] = hasBank;
    buf[idx++] = bankCos;
    buf[idx++] = bankSin;
    buf[idx++] = hasBank ? _rlClamp(bestBankD / 600, 0, 1.5) : 0;
    buf[idx++] = hasBank ? hc : 0;
    buf[idx++] = bankWall;
  } else {
    idx += 12;
  }

  // My weapon stats [92..95]
  buf[idx++] = _rlClamp(myBulletSpeed / 900, 0, 1.5);
  buf[idx++] = _rlClamp(myMaxRange / 660, 0, 1.5);
  buf[idx++] = _rlClamp(myMaxBounces / 4, 0, 1.5);
  buf[idx++] = _rlClamp(myEffDamage / 60, 0, 3.0);

  // =========================================================================
  // 2. EGOCENTRIC SPATIAL GRID [10, 24, 24]
  // =========================================================================
  const GS = RL_SPEC.GRID_S;
  const CELL = RL_SPEC.GRID_CELL;
  const HALF = (GS * CELL) * 0.5;
  const PLANE = GS * GS;
  const G0 = RL_SPEC.OFF_GRID;
  const x0 = mx - HALF + CELL * 0.5;
  const y0 = my - HALF + CELL * 0.5;

  const nZones = zones.length;
  for (let gy = 0; gy < GS; gy++) {
    const wy = y0 + gy * CELL;
    const oobY = wy < 0 || wy > 540;
    const wyClamped = wy < 0 ? 0 : wy > 539 ? 539 : wy;
    const wyi = (wyClamped / 10) | 0;
    const rowOff = gy * GS;

    for (let gx = 0; gx < GS; gx++) {
      const wx = x0 + gx * CELL;
      const cellIdx = rowOff + gx;

      if (oobY || wx < 0 || wx > 960) {
        buf[G0 + cellIdx] = 1.0;
        continue;
      }

      const wxi = wx >= 960 ? 95 : (wx / 10) | 0;
      const wv = wallMap[wyi * 96 + wxi];
      if (wv > 0) buf[G0 + PLANE + cellIdx] = wv;

      let hasLava = 0, hasIce = 0, hasStorm = 0, hasHostile = 0;
      for (let zi = 0; zi < nZones; zi++) {
        const z = zones[zi];
        if (wx < z.x || wx > z.x + z.w || wy < z.y || wy > z.y + z.h) continue;
        if (z.poly && !_rlPointInPoly(wx, wy, z.poly)) continue;
        if (z.type === "lava") {
          hasLava = 1;
          if (mastery !== "lava") hasHostile = 1;
        } else if (z.type === "ice") {
          hasIce = 1;
          if (mastery !== "ice") hasHostile = 1;
        } else if (z.type === "storm") {
          hasStorm = 1;
          if (mastery !== "storm") hasHostile = 1;
        }
      }
      if (hasLava) buf[G0 + 2 * PLANE + cellIdx] = 1;
      if (hasIce) buf[G0 + 3 * PLANE + cellIdx] = 1;
      if (hasStorm) buf[G0 + 4 * PLANE + cellIdx] = 1;
      if (hasHostile) buf[G0 + 5 * PLANE + cellIdx] = 1;
    }
  }

  const splat = (ch, wx, wy, val, radCells) => {
    const fx = (wx - (mx - HALF)) / CELL;
    const fy = (wy - (my - HALF)) / CELL;
    const cx = Math.floor(fx), cy = Math.floor(fy);
    const chOff = G0 + ch * PLANE;
    if (radCells <= 0) {
      if (cx >= 0 && cx < GS && cy >= 0 && cy < GS) {
        const p = chOff + cy * GS + cx;
        if (val > buf[p]) buf[p] = val;
      }
      return;
    }
    const r = Math.ceil(radCells);
    const r2 = radCells * radCells;
    for (let dy = -r; dy <= r; dy++) {
      const yy = cy + dy;
      if (yy < 0 || yy >= GS) continue;
      for (let dx = -r; dx <= r; dx++) {
        const xx = cx + dx;
        if (xx < 0 || xx >= GS) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) {
          const w = val * (1 - Math.sqrt(d2) / (radCells + 0.5));
          const p = chOff + yy * GS + xx;
          if (w > buf[p]) buf[p] = w;
        }
      }
    }
  };

  for (let i = 0; i < allFoes.length; i++) {
    splat(6, allFoes[i].f.x, allFoes[i].f.y, allFoes[i].isGhost ? 0.6 : 1.0, 1);
  }
  for (let i = 0; i < bls.length; i++) {
    if (bls[i].owner === me.id) continue;
    splat(8, bls[i].x, bls[i].y, 1.0, 3.6);
  }
  for (let i = 0; i < items.length; i++) {
    splat(9, items[i].x, items[i].y, items[i].type === "medkit" ? 1.0 : 0.7, 0);
  }

  // =========================================================================
  // 3. ENTITIES [48, 28] + MASK [48]
  // =========================================================================
  let entCount = 0;
  const pushEnt = (
    typeIdx, rx, ry, vx, vy, closing, tta, missDist, los, radNorm,
    a0, a1, a2, a3, a4, a5, a6, a7, a8, a9
  ) => {
    if (entCount >= RL_SPEC.MAX_ENT) return;
    const base = RL_SPEC.OFF_ENT + entCount * RL_SPEC.ENT_DIM;
    buf[RL_SPEC.OFF_MASK + entCount] = 1.0;
    entCount++;

    buf[base + typeIdx] = 1.0; // 0..5 one-hot type
    const d = Math.hypot(rx, ry);
    const invD = d > 1e-4 ? 1 / d : 0;
    buf[base + 6] = _rlClamp(rx / 500, -2, 2);
    buf[base + 7] = _rlClamp(ry / 500, -2, 2);
    buf[base + 8] = _rlClamp(d / 600, 0, 2);
    buf[base + 9] = rx * invD;
    buf[base + 10] = ry * invD;
    buf[base + 11] = _rlClamp(vx / 400, -2, 2);
    buf[base + 12] = _rlClamp(vy / 400, -2, 2);
    buf[base + 13] = _rlClamp(closing / 400, -2, 2);
    buf[base + 14] = _rlClamp(tta / 2.0, 0, 1.5);
    buf[base + 15] = _rlClamp(missDist / 100, 0, 3);
    buf[base + 16] = los ? 1 : 0;
    buf[base + 17] = radNorm;

    buf[base + 18] = a0;
    buf[base + 19] = a1;
    buf[base + 20] = a2;
    buf[base + 21] = a3;
    buf[base + 22] = a4;
    buf[base + 23] = a5;
    buf[base + 24] = a6;
    buf[base + 25] = a7;
    buf[base + 26] = a8;
    buf[base + 27] = a9;
  };

  // 3a. Foes & Cloaked Ghosts (type 0, up to 3)
  for (let i = 0; i < allFoes.length && i < 3; i++) {
    const entry = allFoes[i];
    const f = entry.f;
    const rx = f.x - mx, ry = f.y - my;
    const d = Math.hypot(rx, ry);
    const fvx = f.vx || 0, fvy = f.vy || 0;
    const closing = d > 1e-4 ? -((rx * fvx + ry * fvy) / d) : 0;
    const fdb = f.debuffs || {};
    const dbTot =
      (fdb.burn ? fdb.burn.stacks : 0) +
      (fdb.frost ? fdb.frost.stacks : 0) +
      (fdb.shock ? fdb.shock.stacks : 0);
    const bCnt =
      (f.shield > 0 ? 1 : 0) + (f.power > 0 ? 1 : 0) + (f.prism > 0 ? 1 : 0) +
      (f.haste > 0 ? 1 : 0) + (f.ricochet > 0 ? 1 : 0) + (f.vamp > 0 ? 1 : 0);
    pushEnt(
      0, rx, ry, fvx, fvy, closing, 0, 0, _rlHasLOS(mx, my, f.x, f.y, walls, -1),
      _rlClamp((f.iceStasis || 0) / 3.0, 0, 1.5),
      _rlClamp(f.hp / 200, 0, 1.5),
      _rlClamp(((f.shieldHp || 0) + (f.iceArmorHp || 0)) / 165, 0, 1.5),
      f.ultReady ? 1 : 0,
      (f.ultFire > 0 || f.ultStorm > 0) ? 1 : 0,
      _rlClamp((f.cd || 0) / 0.6, 0, 2),
      _rlClamp(dbTot / 10, 0, 1.5),
      _rlClamp(bCnt / 5, 0, 1.5),
      entry.isGhost ? 1 : 0,
      _rlClamp(entry.age / 8.0, 0, 1.5),
      Math.cos(f.angle || 0)
    );
  }

  // 3b. Ball lightnings (type 3, up to 6)
  const blSorted = bls.slice().sort((a, b) => {
    const ah = a.owner !== me.id ? 0 : 1, bh = b.owner !== me.id ? 0 : 1;
    if (ah !== bh) return ah - bh;
    return Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my);
  });
  for (let i = 0; i < blSorted.length && i < 6; i++) {
    const bl = blSorted[i];
    const rx = bl.x - mx, ry = bl.y - my;
    const d = Math.hypot(rx, ry);
    const linkPhase = ((((10 - (bl.ttl || 0)) % 2) + 2) % 2) * 0.5;
    pushEnt(
      3, rx, ry, 0, 0, 0, 0, _rlClamp(d - 108, 0, 300), 1, 1.08,
      bl.owner !== me.id ? 1 : 0, _rlClamp((bl.ttl || 0) / 10, 0, 1.5), d <= 108 ? 1 : 0,
      linkPhase, 0, 0, 0, 0, 0, 0
    );
  }

  // 3c. Bullets (type 1 = enemy, type 2 = mine) with exact 1-bounce threat prediction!
  const scoredBalls = [];
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    const rx = b.x - mx, ry = b.y - my;
    const bvx = b.vx || 0, bvy = b.vy || 0;
    const spd = Math.hypot(bvx, bvy);
    const d = Math.hypot(rx, ry);
    let tta = 2.0, miss = d, closing = 0;
    let willBounce = 0, bTta = 2.0, bMiss = 300;

    if (spd > 1e-3) {
      const v2 = spd * spd;
      const tStar = -(rx * bvx + ry * bvy) / v2;
      tta = _rlClamp(tStar, 0, 2.0);
      miss = Math.hypot(rx + bvx * tta, ry + bvy * tta);
      closing = d > 1e-4 ? -((rx * bvx + ry * bvy) / d) : 0;

      // Project enemy bullets onto Grid Ch 7 + compute 1-bounce threat!
      if (!b.mine) {
        splat(7, b.x, b.y, 1.0, 0);
        splat(7, b.x + bvx * 0.1, b.y + bvy * 0.1, 0.75, 0);
        splat(7, b.x + bvx * 0.2, b.y + bvy * 0.2, 0.5, 0);

        if (b.bounces < b.maxBounces && b.left > 150) {
          const udx = bvx / spd, udy = bvy / spd;
          const rc = _rlRaycast(b.x, b.y, udx, udy, Math.min(b.left, 480), walls, 4);
          if (rc.hit && rc.dist < b.left - 150) {
            willBounce = 1;
            const tHit = rc.dist / spd;
            const hx = b.x + udx * rc.dist, hy = b.y + udy * rc.dist;
            const k = 2 * (rc.nx * bvx + rc.ny * bvy);
            const rvx = bvx - rc.nx * k, rvy = bvy - rc.ny * k;
            const brx = hx - mx, bry = hy - my;
            const maxT2 = Math.max(0, (b.left - rc.dist - 150) / spd);
            const t2 = _rlClamp(-(brx * rvx + bry * rvy) / v2, 0, Math.min(2.0, maxT2));
            bTta = _rlClamp(tHit + t2, 0, 2.0);
            bMiss = Math.hypot(brx + rvx * t2, bry + rvy * t2);
            if (bTta < 0.8) {
              splat(7, hx + rvx * Math.min(0.15, maxT2), hy + rvy * Math.min(0.15, maxT2), 0.65, 0);
            }
          }
        }
      }
    }
    const effMiss = willBounce ? Math.min(miss, bMiss) : miss;
    const effTta = (willBounce && bMiss < miss) ? bTta : tta;
    const urgency = (b.mine ? 2000 : 0) + effMiss + effTta * 120;
    scoredBalls.push({ b, rx, ry, bvx, bvy, closing, tta, miss, willBounce, bTta, bMiss, urgency });
  }
  scoredBalls.sort((a, b) => a.urgency - b.urgency);

  // Reserve slots: up to 5 items + up to 14 exact wall segments
  const reserveItems = Math.min(items.length, 5);
  const reserveWalls = Math.min(walls.length, 14);
  const maxBullets = Math.min(scoredBalls.length, Math.max(0, RL_SPEC.MAX_ENT - entCount - reserveItems - reserveWalls));
  for (let i = 0; i < maxBullets; i++) {
    const sb = scoredBalls[i];
    const b = sb.b;
    const elems = b.elements || [];
    pushEnt(
      b.mine ? 2 : 1,
      sb.rx, sb.ry, sb.bvx, sb.bvy, sb.closing, sb.tta, sb.miss,
      _rlHasLOS(mx, my, b.x, b.y, walls, -1),
      _rlClamp((b.radius || 4) / 16, 0, 1.5),
      _rlClamp((b.damage || 20) / 40, 0, 2),
      _rlClamp((b.bounces || 0) / 3, 0, 1.5),
      _rlClamp((b.left || 0) / 480, 0, 1.5),
      elems.includes("fire") ? 1 : 0,
      elems.includes("ice") ? 1 : 0,
      elems.includes("lightning") ? 1 : 0,
      sb.willBounce,
      _rlClamp(sb.bTta / 2.0, 0, 1.5),
      _rlClamp(sb.bMiss / 100, 0, 3),
      (b.damage || 20) >= 35 ? 1 : 0
    );
  }

  // 3d. Items (type 4, sorted nearest-first)
  const itemSorted = items.slice().sort(
    (a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my)
  );
  const maxItems = Math.min(itemSorted.length, Math.max(0, RL_SPEC.MAX_ENT - entCount - reserveWalls));
  for (let i = 0; i < maxItems; i++) {
    const it = itemSorted[i];
    const rx = it.x - mx, ry = it.y - my;
    const isMed = it.type === "medkit" ? 1 : 0;
    const isHigh = (it.type === "shield" || it.type === "power" || it.type === "prism") ? 1 : 0;
    const isUtil = (!isMed && !isHigh) ? 1 : 0;
    pushEnt(
      4, rx, ry, 0, 0, 0, 0, 0, _rlHasLOS(mx, my, it.x, it.y, walls, -1), 0.5,
      isMed, isHigh, isUtil, _rlClamp((it.ttl || 0) / 18, 0, 1.5), it.dropped ? 1 : 0,
      0, 0, 0, 0, 0
    );
  }

  // 3e. Exact Wall Segments (type 5, sorted nearest to me, up to remaining slots!)
  const wallScored = [];
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const cx = w.x + w.w * 0.5, cy = w.y + w.h * 0.5;
    const clx = mx < w.x ? w.x : mx > w.x + w.w ? w.x + w.w : mx;
    const cly = my < w.y ? w.y : my > w.y + w.h ? w.y + w.h : my;
    const d = Math.hypot(mx - clx, my - cly);
    wallScored.push({ i, w, cx, cy, d });
  }
  wallScored.sort((a, b) => a.d - b.d);
  for (let k = 0; k < wallScored.length && entCount < RL_SPEC.MAX_ENT; k++) {
    const ws = wallScored[k];
    const w = ws.w;
    const blocksFoe = primary ? (_rlSegHitsRect(mx, my, primary.f.x, primary.f.y, w.x, w.y, w.w, w.h) ? 1 : 0) : 0;
    const dFoe = primary ? Math.hypot(ws.cx - primary.f.x, ws.cy - primary.f.y) : 600;
    pushEnt(
      5, ws.cx - mx, ws.cy - my, 0, 0, 0, 0, ws.d, 1, _rlClamp(Math.max(w.w, w.h) / 160, 0, 1.5),
      _rlClamp((w.w * 0.5) / 120, 0, 1.5),
      _rlClamp((w.h * 0.5) / 120, 0, 1.5),
      blocksFoe,
      _rlClamp(dFoe / 600, 0, 2),
      w.w >= w.h ? 1 : 0,
      0, 0, 0, 0, 0
    );
  }

  return buf;
}

/**
 * Decode neural network action outputs into engine.js action object.
 */
function rlDecodeAction(moveIdx, aimBin, aimDelta, fire, ult, masteryIdx) {
  const mIdx = moveIdx >= 0 && moveIdx < 17 ? moveIdx : 0;
  const bIdx = ((aimBin | 0) % 64 + 64) % 64;
  const binW = RL_TWO_PI / 64;
  const delta = _rlClamp(aimDelta, -1, 1);
  let angle = (bIdx + 0.5) * binW + delta * (binW * 0.5);
  if (angle > Math.PI) angle -= RL_TWO_PI;
  const mast = RL_MASTERIES[(masteryIdx >= 0 && masteryIdx < 3) ? masteryIdx : 0];
  return {
    dx: RL_MOVE_DX[mIdx],
    dy: RL_MOVE_DY[mIdx],
    angle,
    fire: !!fire,
    ult: !!ult,
    mastery: mast,
  };
}

/**
 * Encode a teacher bot's {dx, dy, angle, fire, ult, mastery} into exact NN training targets.
 */
function rlEncodeAction(act) {
  const dx = Number.isFinite(act.dx) ? act.dx : 0;
  const dy = Number.isFinite(act.dy) ? act.dy : 0;
  const mag = Math.hypot(dx, dy);
  let moveIdx = 0;
  if (mag >= 0.25) {
    const a = ((Math.atan2(dy, dx) % RL_TWO_PI) + RL_TWO_PI) % RL_TWO_PI;
    moveIdx = 1 + (Math.round(a / (RL_TWO_PI / 16)) & 15);
  }

  const rawAng = Number.isFinite(act.angle) ? act.angle : 0;
  const normAng = ((rawAng % RL_TWO_PI) + RL_TWO_PI) % RL_TWO_PI;
  const binW = RL_TWO_PI / 64;
  const aimBin = Math.floor(normAng / binW) & 63;
  const center = (aimBin + 0.5) * binW;
  const aimDelta = _rlClamp((normAng - center) / (binW * 0.5), -1, 1);

  const fire = act.fire ? 1 : 0;
  const ult = act.ult ? 1 : 0;
  let masteryIdx = 0;
  if (act.mastery === "storm" || act.mastery === "lightning") masteryIdx = 1;
  else if (act.mastery === "ice" || act.mastery === "frost") masteryIdx = 2;

  return { moveIdx, aimBin, aimDelta, fire, ult, masteryIdx };
}

if (typeof module !== "undefined") {
  module.exports = {
    RL_SPEC,
    RL_MOVE_DX,
    RL_MOVE_DY,
    RL_MASTERIES,
    rlExtractObs,
    rlDecodeAction,
    rlEncodeAction,
  };
}
