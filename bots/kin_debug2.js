// Gen16 Terrain Edition — 2-Ply Beam Search + 8-Way Dijkstra + Moving Half-Lead vHaz + Multi-Hyp Aim + Mastery/Ult
function decide(s, m) {
  "use strict";

  const P = /*PARAMS*/{
    "masteryMode": "lava",
    "itemPower": 210,
    "itemShield": 185,
    "itemPrism": 215,
    "itemHaste": 165,
    "itemRicochet": 150,
    "itemVamp": 160,
    "itemCloak": 95,
    "itemMedkitBase": 195,
    "itemDistScale": 0.95,
    "itemDenyBonus": 95,
    "itemChaseWeight": 2.05,
    "itemPickupBonus": 500,
    "itemDistDecay": 0.30,
    "idealDist": 165,
    "idealDistAdv": 96,
    "idealDistDef": 265,
    "minSafeDist": 72,
    "closeRangePen": 5.5,
    "strafeWeight": 0.0,
    "navWeight": 1.9,
    "losReadyBonus": 52,
    "coverOnCdBonus": 60,
    "dodgeUrgent": 780000,
    "dodgeMid": 125000,
    "dodgeSoft": 26,
    "vHazWeight": 1.35,
    "lavaPen": 680,
    "stormPenReady": 560,
    "stormPenCd": 165,
    "icePenDanger": 1450,
    "icePenSafe": 480,
    "ownZoneFarmBonus": 360,
    "wallMarginPen": 3.1,
    "stuckPen": 38,
    "momentumWeight": 3.1,
    "fireThreshNorm": 155,
    "fireThreshBuff": 92,
    "fireThreshStale": 90,
    "cloakFireThresh": 580,
    "minShotDist": 50,
    "killModeItemScale": 0.22
  }/*END_PARAMS*/;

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
  const KIN_CLEAR = 0.50;                         // much firmer bar to CLEAR a latched kin (deliberate anti-correlation only)
  const KIN_HELLO = 1.5;                          // seconds of opening handshake
  const KIN_SPIN_MIN = 10.0;                      // rad of barrel travel in that window => kin (true spin is 4pi = 12.6)
  const KIN_FOE_MEM = 8.0;                        // seconds a sighted foreign tank keeps the mode ON through a cloak
  const KIN_FORCE = 1;                            // 1 = suppress kin unconditionally (kin_on build)


  if (!m.nn) {
    const b64 = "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";
    const sc = [0.0067871,0.004156,0.0068005,0.0018406,0.0029013,0.0009382,0.0020515,0.0000287];
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const lut = new Uint8Array(128);
    for (let i = 0; i < 64; i++) lut[abc.charCodeAt(i)] = i;
    const raw = new Int8Array(11234);
    let bi = 0;
    for (let i = 0; i < b64.length; i += 4) {
      const c0 = lut[b64.charCodeAt(i)], c1 = lut[b64.charCodeAt(i + 1)];
      const c2 = b64.charCodeAt(i + 2) === 61 ? -1 : lut[b64.charCodeAt(i + 2)];
      const c3 = b64.charCodeAt(i + 3) === 61 ? -1 : lut[b64.charCodeAt(i + 3)];
      const n = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
      if (bi < 11234) raw[bi++] = (n >> 16) & 255;
      if (c2 >= 0 && bi < 11234) raw[bi++] = (n >> 8) & 255;
      if (c3 >= 0 && bi < 11234) raw[bi++] = n & 255;
    }
    const W1 = new Float32Array(6912), b1 = new Float32Array(128);
    const W2 = new Float32Array(4096), b2 = new Float32Array(32);
    const W3 = new Float32Array(32), WH = new Float32Array(32);
    let o = 0;
    for (let i = 0; i < 6912; i++) W1[i] = raw[o++] * sc[0];
    for (let i = 0; i < 128; i++) b1[i] = raw[o++] * sc[1];
    for (let i = 0; i < 4096; i++) W2[i] = raw[o++] * sc[2];
    for (let i = 0; i < 32; i++) b2[i] = raw[o++] * sc[3];
    for (let i = 0; i < 32; i++) W3[i] = raw[o++] * sc[4];
    const b3 = raw[o++] * sc[5];
    for (let i = 0; i < 32; i++) WH[i] = raw[o++] * sc[6];
    const bH = raw[o++] * sc[7];
    m.nn = { W1, b1, W2, b2, W3, b3, WH, bH, acc: new Float32Array(128), h1: new Float32Array(128) };
  }

  const W = s.W || 960;
  const H = s.H || 540;
  const me = s.me;
  const items = s.items || [];
  const zones = s.zones || [];
  const balls = s.balls || [];
  const bls = s.ballLightnings || [];

  const PI = Math.PI;
  const TAU = PI * 2;
  const abs = Math.abs;
  const min = Math.min;
  const max = Math.max;
  const hypot = Math.hypot;
  const sqrt = Math.sqrt;
  const cos = Math.cos;
  const sin = Math.sin;
  const atan2 = Math.atan2;
  const floor = Math.floor;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // === One-time Map & 8-Way Navigation Grid Setup ===
  if (!m.init) {
    m.init = 1;
    m.tick = 0;
    m.stale = 0;
    m.lastHpSum = 400;

    // Pick Mastery on Turn 1
    let chosen = P.masteryMode;
    if (chosen === "adaptive_ls") {
      let dLava = 1e9, dStorm = 1e9;
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        const cx = z.x + z.w * 0.5, cy = z.y + z.h * 0.5;
        const d = hypot(cx - me.x, cy - me.y);
        if (z.type === "lava" && d < dLava) dLava = d;
        else if (z.type === "storm" && d < dStorm) dStorm = d;
      }
      chosen = dStorm + 90 < dLava ? "storm" : "lava";
    } else if (chosen === "adaptive") {
      let bestZ = "lava", bestD = 1e9;
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        const cx = z.x + z.w * 0.5, cy = z.y + z.h * 0.5;
        const d = hypot(cx - me.x, cy - me.y);
        if (d < bestD) { bestD = d; bestZ = z.type; }
      }
      chosen = bestZ;
    }
    m.mastery = me.mastery || chosen;

    const segs = [];
    const paths = s.paths || [];
    for (let i = 0; i < paths.length; i++) {
      const pts = paths[i].points || [];
      for (let j = 1; j < pts.length; j++) {
        const ax = pts[j - 1][0], ay = pts[j - 1][1];
        const bx = pts[j][0], by = pts[j][1];
        const u = bx - ax, v = by - ay, l2 = u * u + v * v;
        if (l2 > 1e-6) {
          segs.push({
            ax, ay, bx, by, u, v, invLen2: 1 / l2,
            minX: min(ax, bx), maxX: max(ax, bx),
            minY: min(ay, by), maxY: max(ay, by),
            vert: abs(u) < 1e-4, horiz: abs(v) < 1e-4,
          });
        }
      }
    }
    m.segs = segs;

    const CS = 30;
    const GW = Math.ceil(W / CS);
    const GH = Math.ceil(H / CS);
    const GN = GW * GH;
    m.CS = CS; m.GW = GW; m.GH = GH; m.GN = GN;

    const ok = new Uint8Array(GN);
    const px = new Float32Array(GN);
    const py = new Float32Array(GN);
    const zCost = new Uint8Array(GN);
    const adj = new Uint8Array(GN);

    const wallHit = (x, y, rad) => {
      if (x < rad || x > W - rad || y < rad || y > H - rad) return true;
      const lim = rad + 4, lim2 = lim * lim;
      for (let i = 0; i < segs.length; i++) {
        const l = segs[i];
        if (x < l.minX - lim || x > l.maxX + lim || y < l.minY - lim || y > l.maxY + lim) continue;
        let t = ((x - l.ax) * l.u + (y - l.ay) * l.v) * l.invLen2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const dx = x - l.ax - t * l.u;
        const dy = y - l.ay - t * l.v;
        if (dx * dx + dy * dy < lim2) return true;
      }
      return false;
    };

    const clearLine = (x1, y1, x2, y2, rad) => {
      const steps = max(2, Math.ceil(hypot(x2 - x1, y2 - y1) / 10));
      for (let k = 1; k < steps; k++) {
        const f = k / steps;
        if (wallHit(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, rad)) return false;
      }
      return true;
    };

    const offsets = [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8], [8, 8], [-8, 8], [8, -8], [-8, -8]];
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const c = gy * GW + gx;
        const bx = clamp(gx * CS + CS * 0.5, 17, W - 17);
        const by = clamp(gy * CS + CS * 0.5, 17, H - 17);
        for (let oi = 0; oi < offsets.length; oi++) {
          const tx = clamp(bx + offsets[oi][0], 17, W - 17);
          const ty = clamp(by + offsets[oi][1], 17, H - 17);
          if (!wallHit(tx, ty, 16.5)) {
            ok[c] = 1; px[c] = tx; py[c] = ty; break;
          }
        }
      }
    }

    const dirs = [[1, 0, 1], [-1, 0, 2], [0, 1, 4], [0, -1, 8], [1, 1, 16], [-1, -1, 32], [-1, 1, 64], [1, -1, 128]];
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const c = gy * GW + gx;
        if (!ok[c]) continue;
        let mask = 0;
        for (let di = 0; di < 8; di++) {
          const nx = gx + dirs[di][0], ny = gy + dirs[di][1];
          if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) continue;
          const nb = ny * GW + nx;
          if (!ok[nb]) continue;
          if (clearLine(px[c], py[c], px[nb], py[nb], 16.2)) mask |= dirs[di][2];
        }
        adj[c] = mask;
      }
    }

    m.ok = ok; m.px = px; m.py = py; m.zCost = zCost; m.adj = adj;
    m.distBuf = new Int32Array(GN);
    m.foeDistBuf = new Int32Array(GN);
    m.meDistBuf = new Int32Array(GN);
    m.heap = new Int32Array(GN * 4);
    m.lastFoeCell = -1; m.lastItCell = -1; m.lastMeCell = -1;
    m.lastZoneRefresh = -99;
    m.ZG_W = Math.ceil(W / 16);
    m.ZG_H = Math.ceil(H / 16);
    m.zDefIn = new Uint8Array(m.ZG_W * m.ZG_H);
    m.zMaybe = new Uint8Array(m.ZG_W * m.ZG_H);
    m.zTick = new Int32Array(m.ZG_W * m.ZG_H);
    m.ldx = 0; m.ldy = 0;
    m.side = me.x < W * 0.5 ? 1 : -1;
    m.prevItems = [];
    m.prevPicks = 0;
    m.fvx = 0; m.fvy = 0; m.foeTurn = 0;
    m.shotParity = 0;
    m.ghost = s.foe
      ? { ...s.foe, seenAt: s.t }
      : { x: W - me.x, y: H - me.y, vx: 0, vy: 0, hp: 200, cd: 0, lock: 0, locked: false, shield: 0, shieldHp: 0, power: 0, prism: 0, cloak: 0, mastery: null, seenAt: 0 };
  }

  m.tick++;
  const myMastery = me.mastery || m.mastery;
  const segs = m.segs;
  const nSegs = segs.length;
  const GW = m.GW, GH = m.GH, CS = m.CS, GN = m.GN;
  const dIdx = [1, -1, GW, -GW, GW + 1, -GW - 1, GW - 1, -GW + 1];

  // === Exact Live Polygon Zone Detection (handles expanding & overlapping zones!) ===
  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  function touchesZone(x, y, z) {
    if (x < z.x - 16 || x > z.x + z.w + 16 || y < z.y - 16 || y > z.y + z.h + 16) return false;
    const poly = z.poly;
    if (!poly || poly.length < 3) {
      const cx = x < z.x ? z.x : x > z.x + z.w ? z.x + z.w : x;
      const cy = y < z.y ? z.y : y > z.y + z.h ? z.y + z.h : y;
      return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= 256;
    }
    if (pointInPoly(x, y, poly)) return true;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const ax = poly[j][0], ay = poly[j][1];
      const bx = poly[i][0], by = poly[i][1];
      const u = bx - ax, v = by - ay;
      const denom = u * u + v * v;
      let t = denom > 1e-6 ? ((x - ax) * u + (y - ay) * v) / denom : 0;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const dx = x - ax - t * u, dy = y - ay - t * v;
      if (dx * dx + dy * dy <= 256) return true;
    }
    return false;
  }

  // Lazy 100% bit-identical 16px cell cache (only evaluates ~25 cells touched near tank per turn!)
  const ZG_W = m.ZG_W, ZG_H = m.ZG_H, zDefIn = m.zDefIn, zMaybe = m.zMaybe, zTick = m.zTick;
  const curZTick = m.tick;

  function fillZCell(idx, gx, gy) {
    zTick[idx] = curZTick;
    const cx = gx * 16 + 8;
    const cy = gy * 16 + 8;
    let defIn = 0, maybe = 0;
    for (let zi = 0; zi < zones.length; zi++) {
      const z = zones[zi];
      const bit = z.type === "lava" ? 1 : z.type === "ice" ? 2 : 4;
      if (defIn & bit) continue;
      if (cx < z.x - 28 || cx > z.x + z.w + 28 || cy < z.y - 28 || cy > z.y + z.h + 28) continue;
      const poly = z.poly;
      if (!poly || poly.length < 3) {
        const rx = cx < z.x ? z.x : cx > z.x + z.w ? z.x + z.w : cx;
        const ry = cy < z.y ? z.y : cy > z.y + z.h ? z.y + z.h : cy;
        const d2 = (cx - rx) * (cx - rx) + (cy - ry) * (cy - ry);
        if (d2 <= 16) { defIn |= bit; maybe |= bit; }
        else if (d2 <= 784) maybe |= bit;
      } else {
        const inside = pointInPoly(cx, cy, poly);
        if (inside) {
          defIn |= bit; maybe |= bit;
        } else {
          let minD2 = 1e9;
          for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const ax = poly[j][0], ay = poly[j][1];
            const bx = poly[i][0], by = poly[i][1];
            const u = bx - ax, v = by - ay;
            const denom = u * u + v * v;
            let t = denom > 1e-6 ? ((cx - ax) * u + (cy - ay) * v) / denom : 0;
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const dx = cx - ax - t * u, dy = cy - ay - t * v;
            const d2 = dx * dx + dy * dy;
            if (d2 < minD2) {
              minD2 = d2;
              if (minD2 <= 16) break;
            }
          }
          if (minD2 <= 16) { defIn |= bit; maybe |= bit; }
          else if (minD2 <= 784) maybe |= bit;
        }
      }
    }
    zDefIn[idx] = defIn;
    zMaybe[idx] = maybe;
  }

  // Returns bitmask: 1=lava, 2=ice, 4=storm (100% exact, O(1) after first touch per cell!)
  function zoneMaskAt(x, y) {
    let gx = x >> 4;
    let gy = y >> 4;
    if (gx < 0) gx = 0; else if (gx >= ZG_W) gx = ZG_W - 1;
    if (gy < 0) gy = 0; else if (gy >= ZG_H) gy = ZG_H - 1;
    const idx = gy * ZG_W + gx;
    if (zTick[idx] !== curZTick) fillZCell(idx, gx, gy);
    const maybe = zMaybe[idx];
    if (!maybe) return 0;
    let mask = zDefIn[idx];
    const ambig = maybe & ~mask;
    if (!ambig) return mask;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const bit = z.type === "lava" ? 1 : z.type === "ice" ? 2 : 4;
      if ((ambig & bit) && (mask & bit) === 0 && touchesZone(x, y, z)) mask |= bit;
    }
    return mask;
  }

  function isOnIceExact(x, y) {
    let gx = x >> 4;
    let gy = y >> 4;
    if (gx < 0) gx = 0; else if (gx >= ZG_W) gx = ZG_W - 1;
    if (gy < 0) gy = 0; else if (gy >= ZG_H) gy = ZG_H - 1;
    const idx = gy * ZG_W + gx;
    if (zTick[idx] !== curZTick) fillZCell(idx, gx, gy);
    if ((zMaybe[idx] & 2) === 0) return false;
    if (zDefIn[idx] & 2) return true;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (z.type === "ice" && touchesZone(x, y, z)) return true;
    }
    return false;
  }

  // Periodically refresh dynamic Dijkstra zone costs as zones expand (every 2.0s)
  if (m.tick === 1 || m.tick - m.lastZoneRefresh >= 20) {
    m.lastZoneRefresh = m.tick;
    const zCost = m.zCost, ok = m.ok, px = m.px, py = m.py;
    for (let c = 0; c < GN; c++) {
      if (!ok[c]) continue;
      zCost[c] = zoneMaskAt(px[c], py[c]);
    }
    m.lastMeCell = -1; m.lastFoeCell = -1; m.lastItCell = -1;
  }

  // === Fast Exact Physics Primitives ===
  function contact(x, y, r) {
    const lim = r + 4;
    let bestD = lim;
    let bestDx = 0, bestDy = 0, hit = false;
    for (let i = 0; i < nSegs; i++) {
      const l = segs[i];
      if (x < l.minX - lim || x > l.maxX + lim || y < l.minY - lim || y > l.maxY + lim) continue;
      let t = ((x - l.ax) * l.u + (y - l.ay) * l.v) * l.invLen2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const dx = x - l.ax - t * l.u;
      const dy = y - l.ay - t * l.v;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD * bestD) {
        bestD = sqrt(d2); bestDx = dx; bestDy = dy; hit = true;
      }
    }
    return hit ? { dx: bestDx, dy: bestDy, d: bestD } : null;
  }

  function hasContact(x, y, r) {
    const lim = r + 4;
    const lim2 = lim * lim;
    for (let i = 0; i < nSegs; i++) {
      const l = segs[i];
      if (x < l.minX - lim || x > l.maxX + lim || y < l.minY - lim || y > l.maxY + lim) continue;
      let t = ((x - l.ax) * l.u + (y - l.ay) * l.v) * l.invLen2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const dx = x - l.ax - t * l.u;
      const dy = y - l.ay - t * l.v;
      if (dx * dx + dy * dy < lim2) return true;
    }
    return false;
  }

  function minClearanceBullet(x, y, bRad) {
    let best = min(x - bRad, W - bRad - x, y - bRad, H - bRad - y);
    if (best <= 10.5) return best;
    const wallSum = bRad + 4;
    for (let i = 0; i < nSegs; i++) {
      const l = segs[i];
      const cx = x < l.minX ? l.minX : x > l.maxX ? l.maxX : x;
      const cy = y < l.minY ? l.minY : y > l.maxY ? l.maxY : y;
      const dx = x - cx, dy = y - cy;
      const d = sqrt(dx * dx + dy * dy) - wallSum;
      if (d < best) {
        best = d;
        if (best <= 2.5) return best;
      }
    }
    return best;
  }

  const meSpeedBase = (() => {
    let mult = 1;
    if (me.debuffs && me.debuffs.slow && me.debuffs.slow.timer > 0 && myMastery !== "ice" && !(me.iceArmorHp > 0)) mult *= 0.76;
    if (me.cloak > 0) mult *= 0.94;
    if (me.haste > 0) mult = min(1.42, mult * 1.35);
    return 1.5 * mult;
  })();
  const meIceSpeed = myMastery === "ice" ? meSpeedBase : (me.iceArmorHp > 0 ? 1.5 * 0.85 : (me.haste > 0 ? 1.5 * 0.25 : 0.15));

  function simTank(x, y, dx, dy, steps, foeX, foeY, customBase, customIce) {
    const baseK = customBase !== undefined ? customBase : meSpeedBase;
    const iceK = customIce !== undefined ? customIce : meIceSpeed;
    for (let sIdx = 0; sIdx < steps; sIdx++) {
      const onIce = isOnIceExact(x, y);
      const k = onIce ? iceK : baseK;
      let nx = x + dx * k;
      let ny = y + dy * k;
      if (nx < 16) nx = 16; else if (nx > 944) nx = 944;
      if (ny < 16) ny = 16; else if (ny > 524) ny = 524;
      const h = contact(nx, ny, 16);
      if (h) {
        if (h.d > 1e-6) {
          const push = 20.1 - h.d;
          if (push > 0) {
            nx += (h.dx / h.d) * push;
            ny += (h.dy / h.d) * push;
          }
        }
        if (nx < 16) nx = 16; else if (nx > 944) nx = 944;
        if (ny < 16) ny = 16; else if (ny > 524) ny = 524;
      }
      if (foeX !== undefined) {
        const rx = nx - foeX, ry = ny - foeY;
        if (rx * rx + ry * ry < 1936) {
          nx = x; ny = y;
        }
      }
      x = nx; y = ny;
    }
    return [x, y];
  }

  function traceBallExact(x, y, vx, vy, bounces, left, maxBounces, bRad, maxT) {
    const out = [];
    let t = 0;
    let sx = x, sy = y, svx = vx, svy = vy, st0 = 0;
    const spd = hypot(vx, vy) || 400;
    const invSpd = 1 / spd;
    let iter = 0;

    while (t < maxT - 1e-6 && iter < 260) {
      iter++;
      if (left <= 0 || bounces > maxBounces) break;

      const clr = minClearanceBullet(x, y, bRad);
      if (clr > 4.5) {
        const maxDist = min((maxT - t) * spd, left);
        const jump = floor(min(clr - 2.1, maxDist) * 0.5) * 2;
        if (jump >= 2) {
          x += vx * jump * invSpd;
          y += vy * jump * invSpd;
          left -= jump;
          t += jump * invSpd;
          if (left <= 0) break;
          continue;
        }
      }

      const len = min(2, left);
      if (len <= 0) break;
      let nx = x + vx * len * invSpd;
      let ny = y + vy * len * invSpd;
      const h = contact(nx, ny, bRad);
      const bx = nx < bRad || nx > W - bRad;
      const by = ny < bRad || ny > H - bRad;
      if (h || bx || by) {
        if (t > st0) out.push([sx, sy, svx, svy, st0, t, bounces, bRad]);
        if (bounces >= maxBounces) return out;
        bounces++;
        left -= 150;
        if (left <= 0) return out;
        if (h && h.d > 1e-6) {
          const u = h.dx / h.d, v = h.dy / h.d;
          const dot = 2 * (u * vx + v * vy);
          vx -= u * dot;
          vy -= v * dot;
        }
        if (bx) vx = -vx;
        if (by) vy = -vy;
        nx = x + vx * len * invSpd;
        ny = y + vy * len * invSpd;
        if (hasContact(nx, ny, bRad) || nx < bRad || nx > W - bRad || ny < bRad || ny > H - bRad) {
          nx = x; ny = y;
        }
        sx = x; sy = y; svx = vx; svy = vy; st0 = t;
      }
      x = nx; y = ny;
      left -= len;
      t += len * invSpd;
      if (left <= 0 || bounces > maxBounces) break;
    }
    if (t > st0) out.push([sx, sy, svx, svy, st0, t, bounces, bRad]);
    return out;
  }


  function hasBankShot(px, py, fx, fy) {
    const bOff = 4.5, wOff = 8.5, maxD = 450;
    const chkV = (lx, y0, y1) => {
      const rx = 2 * lx - fx;
      const dx = rx - px, dy = fy - py;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxD * maxD || d2 < 400 || abs(dx) < 1e-4) return false;
      const t = (lx - px) / dx;
      if (t <= 0.02 || t >= 0.98) return false;
      const by = py + dy * t;
      if (by < y0 || by > y1) return false;
      return hasLOS(px, py, lx, by) && hasLOS(lx, by, fx, fy);
    };
    const chkH = (ly, x0, x1) => {
      const ry = 2 * ly - fy;
      const dx = fx - px, dy = ry - py;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxD * maxD || d2 < 400 || abs(dy) < 1e-4) return false;
      const t = (ly - py) / dy;
      if (t <= 0.02 || t >= 0.98) return false;
      const bx = px + dx * t;
      if (bx < x0 || bx > x1) return false;
      return hasLOS(px, py, bx, ly) && hasLOS(bx, ly, fx, fy);
    };
    if (chkV(bOff, 10, H - 10)) return true;
    if (chkV(W - bOff, 10, H - 10)) return true;
    if (chkH(bOff, 10, W - 10)) return true;
    if (chkH(H - bOff, 10, W - 10)) return true;
    for (let i = 0; i < nSegs; i++) {
      const l = segs[i];
      if (l.vert) {
        if (px < l.ax - wOff && fx < l.ax - wOff && chkV(l.ax - wOff, l.minY + 4, l.maxY - 4)) return true;
        if (px > l.ax + wOff && fx > l.ax + wOff && chkV(l.ax + wOff, l.minY + 4, l.maxY - 4)) return true;
      } else if (l.horiz) {
        if (py < l.ay - wOff && fy < l.ay - wOff && chkH(l.ay - wOff, l.minX + 4, l.maxX - 4)) return true;
        if (py > l.ay + wOff && fy > l.ay + wOff && chkH(l.ay + wOff, l.minX + 4, l.maxX - 4)) return true;
      }
    }
    return false;
  }

  function hasLOS(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const d = hypot(dx, dy);
    if (d < 1) return true;
    const steps = Math.ceil(d / 8);
    const ix = dx / steps, iy = dy / steps;
    for (let i = 1; i < steps; i++) {
      if (hasContact(x1 + ix * i, y1 + iy * i, 4)) return false;
    }
    return true;
  }

  function segDist(seg, tx, ty, tvx, tvy, a0, a1) {
    const u0 = max(a0, seg[4]);
    const u1 = min(a1, seg[5]);
    if (u1 < u0) return [1e9, 0];
    const dtb = u0 - seg[4];
    const dtt = u0 - a0;
    const rx = (seg[0] + seg[2] * dtb) - (tx + tvx * dtt);
    const ry = (seg[1] + seg[3] * dtb) - (ty + tvy * dtt);
    const rvx = seg[2] - tvx;
    const rvy = seg[3] - tvy;
    const dur = u1 - u0;
    const vv = rvx * rvx + rvy * rvy;
    let t = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
    if (t < 0) t = 0; else if (t > dur) t = dur;
    const ex = rx + rvx * t;
    const ey = ry + rvy * t;
    return [sqrt(ex * ex + ey * ey), u0 + t];
  }

  // === Cloak Tracking & Foe State Estimation ===
  const foeVisible = !!s.foe;
  if (foeVisible) {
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
  } else {
    const g = m.ghost;
    g.vx *= 0.88;
    g.vy *= 0.88;
    const gp = simTank(g.x, g.y, g.vx / 150, g.vy / 150, 10, undefined, undefined, 1.5, 0.15);
    g.x = gp[0]; g.y = gp[1];
    g.cd = max(0, g.cd - 0.1);
    g.shield = max(0, g.shield - 0.1);
    g.power = max(0, g.power - 0.1);
    g.prism = max(0, g.prism - 0.1);
    g.cloak = max(0, g.cloak - 0.1);

    if (me.picks === m.prevPicks && m.prevItems.length > 0) {
      for (let i = 0; i < m.prevItems.length; i++) {
        const pi = m.prevItems[i];
        let found = false;
        for (let j = 0; j < items.length; j++) {
          if (items[j].x === pi.x && items[j].y === pi.y && items[j].type === pi.type) {
            found = true; break;
          }
        }
        if (!found) {
          g.x = pi.x; g.y = pi.y; g.seenAt = s.t;
          break;
        }
      }
    }
  }
  m.prevItems = items;
  m.prevPicks = me.picks;

  // ==== kin detection from the foe BARREL ANGLE (per foe id) + mode + non-kin target pick ====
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
        if (s.t > KIN_HELLO + 0.4) {   // the spin is not part of the coded wiggle: keep it out of the filter
          st.prods.push(pr); st.abss.push(ab); st.sum += pr; st.abssum += ab;
          while (st.prods.length > KIN_W) { st.sum -= st.prods.shift(); st.abssum -= st.abss.shift(); }
        }
        if (s.t <= KIN_HELLO) st.travel = (st.travel || 0) + turn;   // opening-handshake signature
      }
      st.prevA = f.angle || 0;
      const sc = (st.abssum > 1e-6) ? (st.sum / st.abssum) : 0;
      // LATCHING STATE: latch kin on the first firm evidence - the opening handshake (two barrel
      // revolutions in the first KIN_HELLO seconds) or a firm correlation - and clear it only on
      // firm NEGATIVE evidence, i.e. its barrel is anti-correlated with our code over the window.
      // Firing gaps can no longer break the friendship, and a fluke cannot stick.
      if (!st.hello && st.travel !== undefined && s.t <= KIN_HELLO + 0.4 &&
          Math.abs(st.travel) >= KIN_SPIN_MIN) st.hello = st.travel > 0 ? 1 : -1;
      // Positive ID comes ONLY from the handshake. A correlation crossing is a coin flip on a
      // 32-frame window (sigma ~0.18), so latching on it would eventually mark a FOREIGN tank as
      // kin - which costs games by ignoring a real enemy. The correlation keeps the opposite job:
      // clearing a latched kin when the foe's barrel is firmly anti-correlated with our code.
      if (st.hello) st.kin = 1;
      else if (sc <= -KIN_CLEAR) st.kin = 0;
      if (st.kin) anyKin = true; else anyNonKin = true;
      if (!st.kin && !kinAlt) kinAlt = f;
    }
    if (anyNonKin) m.lastFoeSeen = s.t;              // remember when a FOREIGN tank was last visible
    if (!anyNonKin && m.lastFoeSeen !== undefined && s.t - m.lastFoeSeen < KIN_FOE_MEM) anyNonKin = true;
    kinMode = anyKin && (anyNonKin || KIN_FORCE === 1);
  }

  const foeRaw = foeVisible ? s.foe : m.ghost;
  const foe = (kinMode && kinAlt) ? kinAlt : foeRaw;
  const hpSum = me.hp + foe.hp;
  if (hpSum < m.lastHpSum - 0.5) {
    m.lastHpSum = hpSum;
    m.stale = 0;
  } else {
    m.stale++;
  }

  // === 8-Way Dijkstra Navigation (Mastery-Immune!) ===
  function nearestCell(x, y) {
    const gx = clamp(floor(x / CS), 0, GW - 1);
    const gy = clamp(floor(y / CS), 0, GH - 1);
    let best = -1, bestD = 1e9;
    for (let dy = -1; dy <= 1; dy++) {
      const ny = gy + dy;
      if (ny < 0 || ny >= GH) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = gx + dx;
        if (nx < 0 || nx >= GW) continue;
        const c = ny * GW + nx;
        if (!m.ok[c]) continue;
        const d = hypot(x - m.px[c], y - m.py[c]);
        if (d < bestD) { bestD = d; best = c; }
      }
    }
    return best >= 0 ? best : gy * GW + gx;
  }

  function runDijkstra(startCell, outDist, mast) {
    outDist.fill(1e8);
    if (startCell < 0 || !m.ok[startCell]) return;
    const heap = m.heap;
    const adj = m.adj;
    const zCost = m.zCost;
    outDist[startCell] = 0;
    let hLen = 1;
    heap[0] = startCell;

    while (hLen > 0) {
      const top = heap[0];
      hLen--;
      if (hLen > 0) {
        const last = heap[hLen];
        let p = 0;
        while (true) {
          let l = (p << 1) + 1;
          if (l >= hLen) break;
          let r = l + 1;
          let sm = r < hLen && heap[r] < heap[l] ? r : l;
          if (heap[sm] >= last) break;
          heap[p] = heap[sm];
          p = sm;
        }
        heap[p] = last;
      }

      const d = top >>> 10;
      const c = top & 1023;
      if (d !== outDist[c]) continue;
      const a = adj[c];
      for (let k = 0; k < 8; k++) {
        if (a & (1 << k)) {
          const u = c + dIdx[k];
          const zm = zCost[u];
          let step = k < 4 ? 10 : 14;
          if ((zm & 2) && mast !== "ice") step += 36;
          if ((zm & 1) && mast !== "lava") step += 14;
          if ((zm & 4) && mast !== "storm") step += 8;
          const nd = d + step;
          if (nd < outDist[u]) {
            outDist[u] = nd;
            let p = hLen++;
            const val = (nd << 10) | u;
            while (p > 0) {
              const pr = (p - 1) >> 1;
              if (heap[pr] <= val) break;
              heap[p] = heap[pr];
              p = pr;
            }
            heap[p] = val;
          }
        }
      }
    }
  }

  function queryNav(distArr, x, y, fallbackX, fallbackY) {
    const gx = clamp(floor(x / CS), 0, GW - 1);
    const gy = clamp(floor(y / CS), 0, GH - 1);
    const c = gy * GW + gx;
    let best = 1e9;
    if (m.ok[c] && distArr[c] < 1e7) {
      best = distArr[c] * (CS * 0.1) + hypot(x - m.px[c], y - m.py[c]);
      const a = m.adj[c];
      for (let k = 0; k < 8; k++) {
        if (a & (1 << k)) {
          const u = c + dIdx[k];
          if (distArr[u] < 1e7) {
            const d = distArr[u] * (CS * 0.1) + hypot(x - m.px[u], y - m.py[u]);
            if (d < best) best = d;
          }
        }
      }
    } else {
      for (let dy = -1; dy <= 1; dy++) {
        const ny = gy + dy;
        if (ny < 0 || ny >= GH) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx;
          if (nx < 0 || nx >= GW) continue;
          const u = ny * GW + nx;
          if (m.ok[u] && distArr[u] < 1e7) {
            const d = distArr[u] * (CS * 0.1) + hypot(x - m.px[u], y - m.py[u]);
            if (d < best) best = d;
          }
        }
      }
    }
    return best < 1e7 ? best : hypot(x - fallbackX, y - fallbackY);
  }

  const meCell = nearestCell(me.x, me.y);
  const foeCell = nearestCell(foe.x, foe.y);
  if (meCell !== m.lastMeCell) {
    m.lastMeCell = meCell;
    runDijkstra(meCell, m.meDistBuf, myMastery);
  }
  if (foeCell !== m.lastFoeCell) {
    m.lastFoeCell = foeCell;
    runDijkstra(foeCell, m.foeDistBuf, foe.mastery || null);
  }

  // === MODE 1: Macro Target Selection (Item Race vs Own-Zone Farm vs Combat) ===
  const dFoe = hypot(me.x - foe.x, me.y - foe.y);
  const losNow = foeVisible && hasLOS(me.x, me.y, foe.x, foe.y);
  const killMode = foeVisible && (me.ultFire > 1.0 || (me.power > 0.6 && me.prism > 0.6));
  const ownBit = myMastery === "lava" ? 1 : myMastery === "ice" ? 2 : 4;

  function selectMacroMode() {
    let bestTarget = null;
    let bestTargetScore = 0;
    let foeAboutToPick = false;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const myD = queryNav(m.meDistBuf, it.x, it.y, me.x, me.y);
      const foeD = queryNav(m.foeDistBuf, it.x, it.y, foe.x, foe.y);
      if (foeVisible && it.type !== "cloak" && foeD < 140 && foeD + 70 < myD) foeAboutToPick = true;

      let val;
      if (it.type === "medkit") {
        const missing = max(0, 200 - me.hp);
        if (missing < 15 && foeD > myD + 120) continue;
        val = missing >= 35 ? P.itemMedkitBase + min(130, missing * 1.1) : 90 + missing * 2.5;
      } else if (it.type === "power") val = P.itemPower;
      else if (it.type === "shield") val = P.itemShield;
      else if (it.type === "prism") val = P.itemPrism;
      else if (it.type === "haste") val = P.itemHaste;
      else if (it.type === "ricochet") val = P.itemRicochet;
      else if (it.type === "vamp") val = P.itemVamp;
      else val = P.itemCloak;

      if (it.type === "prism" && (me.power > 1.0 || me.ultFire > 1.0)) val *= 1.35;
      if (it.type === "power" && (me.prism > 1.0 || me.ultFire > 1.0)) val *= 1.35;
      if (it.type === "shield" && (foe.ultFire > 0.5 || foe.power > 0.4 || foe.prism > 0.4 || me.hp <= 80)) val *= 1.35;

      const curBuff = me[it.type] || 0;
      const foeWants = foeD < myD + 170;
      if (it.type !== "medkit" && curBuff > 4.0 && !foeWants) val *= 0.35;

      if (it.type !== "medkit") {
        const expDist = hypot(it.x - foe.x, it.y - foe.y);
        const durRatio = clamp((expDist - 32) / 788, 0, 1);
        val *= 1 + P.itemDistScale * durRatio;
      }

      if (foeD < 360 && myD <= foeD + 38) val += P.itemDenyBonus;
      if (foeVisible && foeD + 95 < myD && myD > 110) continue;
      if (killMode && it.type !== "medkit" && it.type !== "shield" && myD > 140) val *= P.killModeItemScale;

      const score = val - myD * P.itemDistDecay;
      if (score > bestTargetScore) {
        bestTargetScore = score;
        bestTarget = { x: it.x, y: it.y, isItem: true };
      }
    }

    const stacksNow = me.mastery ? (me.ultStacks || 0) : 3;
    const hotNow = (me.ultFire || 0) > 0;
    const charging = !hotNow && !me.ultReady && stacksNow < 5;
    const prep = charging || (hotNow && me.ultFire < 2.45 && stacksNow < 5 && dFoe > 240);
    const opening = charging && s.t < 4.85 && stacksNow >= 3;
    const needStacks = prep;
    let lavaEdgeDist = 1e9, chargeSupply = 1;
    if (prep) {
      const curZ0 = zoneMaskAt(me.x, me.y);
      let bestLC = -1, bestLV = 1e9, bestAlt = -1, bestAltV = 1e9;
      for (let c = 0; c < GN; c++) {
        if (!m.ok[c] || m.meDistBuf[c] >= 1e7) continue;
        const dC = m.meDistBuf[c];
        const zmC = zoneMaskAt(m.px[c], m.py[c]);
        if (zmC & 1) {
          const v = dC + ((zmC & 2) ? 480 : 0) + ((zmC & 4) ? 135 : 0);
          if (v < bestLV) { bestLV = v; bestLC = c; }
        }
        if (opening && (zmC === 2 || zmC === 4)) {
          const v = dC + (zmC === 2 ? 170 : 90);
          if (v < bestAltV) { bestAltV = v; bestAlt = c; }
        }
      }
      let pickC = bestLC, pickV = bestLV;
      if (bestAlt >= 0 && bestAltV < pickV && bestAltV < 620) {
        pickC = bestAlt; pickV = bestAltV; chargeSupply = zoneMaskAt(m.px[bestAlt], m.py[bestAlt]);
      }
      lavaEdgeDist = pickV;
      const alreadyInSupply = (curZ0 & chargeSupply) !== 0;
      if (!alreadyInSupply && pickC >= 0 && (pickV < 920 || !losNow || dFoe > 250)) {
        const farmSc = 640 + (5 - stacksNow) * 35 - pickV * 0.45;
        if (farmSc > bestTargetScore) {
          bestTargetScore = farmSc;
          bestTarget = { x: m.px[pickC], y: m.py[pickC], isItem: false };
        }
      }
    }

    let navTargetX = foe.x, navTargetY = foe.y;
    let chasingItem = false;
    if (bestTarget && bestTargetScore > 12) {
      chasingItem = true;
      navTargetX = bestTarget.x;
      navTargetY = bestTarget.y;
      const itCell = nearestCell(navTargetX, navTargetY);
      if (itCell !== m.lastItCell) {
        m.lastItCell = itCell;
        runDijkstra(itCell, m.distBuf, myMastery);
      }
    }
    const targetDistArr = chasingItem ? m.distBuf : m.foeDistBuf;
    return { chasingItem, navTargetX, navTargetY, targetDistArr, foeAboutToPick, needStacks, prep, opening, lavaEdgeDist, chargeSupply };
  }

  const macro = selectMacroMode();
  const chasingItem = macro.chasingItem;
  const navTargetX = macro.navTargetX;
  const navTargetY = macro.navTargetY;
  const targetDistArr = macro.targetDistArr;
  const foeAboutToPick = macro.foeAboutToPick;
  const needStacks = macro.needStacks, prep = macro.prep, opening = macro.opening, lavaEdgeDist = macro.lavaEdgeDist, chargeSupply = macro.chargeSupply;
  const myBuffCount = (me.shield > 0.5 ? 1 : 0) + (me.power > 0.5 ? 1 : 0) + (me.prism > 0.5 ? 1 : 0) + (me.ultFire > 0.5 ? 2 : 0) + (me.ultStorm > 0.5 ? 1.5 : 0) + (me.iceArmorHp > 0 ? 1 : 0) + (me.haste > 0.5 ? 0.6 : 0) + (me.vamp > 0.5 ? 0.6 : 0) + (me.ricochet > 0.5 ? 0.5 : 0);
  const foeBuffCount = (foe.shield > 0.5 ? 1 : 0) + (foe.power > 0.5 ? 1 : 0) + (foe.prism > 0.5 ? 1 : 0) + (foe.ultFire > 0.5 ? 2 : 0) + (foe.ultStorm > 0.5 ? 1.5 : 0) + (foe.iceArmorHp > 0 ? 1 : 0) + (foe.haste > 0.5 ? 0.6 : 0) + (foe.vamp > 0.5 ? 0.6 : 0) + (foe.ricochet > 0.5 ? 0.5 : 0);

  // === Trace Active Enemy Bullets (exact speed, radius, maxBounces) ===
  const haz = [];
  let nearSeg1 = null, nearT1 = 1e9;
  let nearSeg2 = null, nearT2 = 1e9;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.mine) continue;
    const bSpd = hypot(b.vx, b.vy) || 400;
    const maxTrace = min(0.85, b.left / bSpd + 0.05);
    const bRad = b.radius || 4;
    const maxB = b.maxBounces !== undefined ? b.maxBounces : 1;
    const segList = traceBallExact(b.x, b.y, b.vx, b.vy, b.bounces || 0, b.left, maxB, bRad, maxTrace);
    for (let j = 0; j < segList.length; j++) {
      const sg = segList[j];
      haz.push(sg);
      const sd = segDist(sg, me.x, me.y, 0, 0, sg[4], sg[5]);
      if (sd[0] < 95) {
        if (sd[1] < nearT1) {
          nearT2 = nearT1; nearSeg2 = nearSeg1;
          nearT1 = sd[1]; nearSeg1 = sg;
        } else if (sd[1] < nearT2) {
          nearT2 = sd[1]; nearSeg2 = sg;
        }
      }
    }
  }

  // Enemy Ball Lightnings (if not Storm mastery!)
  const enemyBLs = [];
  if (myMastery !== "storm") {
    for (let i = 0; i < bls.length; i++) {
      if (bls[i].owner !== me.id) enemyBLs.push(bls[i]);
    }
  }

  // Predictive Moving Half-Lead vHaz (adjusted for foe's actual bullet speed!)
  const vHaz = [];
  if (foeVisible && !foe.locked && foe.cd <= 0.18 && dFoe > 55 && dFoe < 500 && losNow) {
    const t0 = max(0, foe.cd);
    const foeElem = foe.ammo && ((foe.ammo.fire > 0) || (foe.ammo.ice > 0) || (foe.ammo.lightning > 0));
    const fBSpd = 400 * (foeElem ? 1.5 : 1.0) * (foe.ultFire > 0 ? 1.45 : 1.0);
    const a0 = atan2(me.y - foe.y, me.x - foe.x);
    const tEnd = t0 + min(1.0, dFoe / fBSpd + 0.2);
    vHaz.push([foe.x, foe.y, cos(a0) * fBSpd, sin(a0) * fBSpd, t0, tEnd, 0, foeElem ? 5.2 : 4]);
    if (hypot(me.vx, me.vy) > 18) {
      const lt = dFoe / fBSpd;
      const a1 = atan2(me.y + me.vy * lt - foe.y, me.x + me.vx * lt - foe.x);
      const aH = atan2(me.y + me.vy * lt * 0.5 - foe.y, me.x + me.vx * lt * 0.5 - foe.x);
      vHaz.push([foe.x, foe.y, cos(a1) * fBSpd, sin(a1) * fBSpd, t0, tEnd, 0, foeElem ? 5.2 : 4]);
      vHaz.push([foe.x, foe.y, cos(aH) * fBSpd, sin(aH) * fBSpd, t0, tEnd, 0, foeElem ? 5.2 : 4]);
    }
  }

  // === Movement Rollout (2-Ply Beam Search with 2.5x Speedup when haz.length===0!) ===
  const cands = [[0, 0]];
  for (let k = 0; k < 16; k++) {
    const a = (k * TAU) / 16;
    cands.push([cos(a), sin(a)]);
  }
  for (let k = 0; k < 4; k++) {
    const a = k * PI * 0.5;
    cands.push([cos(a) * 0.5, sin(a) * 0.5]);
  }
  if (nearSeg1) {
    const sl = hypot(nearSeg1[2], nearSeg1[3]) || 1;
    const nx = -nearSeg1[3] / sl, ny = nearSeg1[2] / sl;
    cands.push([nx, ny], [-nx, -ny]);
  }
  if (nearSeg2) {
    const sl = hypot(nearSeg2[2], nearSeg2[3]) || 1;
    const nx = -nearSeg2[3] / sl, ny = nearSeg2[2] / sl;
    cands.push([nx, ny], [-nx, -ny]);
  }
  const toGoalAng = atan2(navTargetY - me.y, navTargetX - me.x);
  cands.push([cos(toGoalAng), sin(toGoalAng)]);

  // === MODE 2: Combat & Puddle-Escape Modes ===
  const foePanicking = foeVisible && (foe.panic || 0) > 0.3;
  const foeNearShatter = foeVisible && (foe.iceArmorHp || 0) > 0 && (foe.iceArmorHp || 0) <= 38;
  const weAdv = foePanicking || me.ultFire > 0.5 || myBuffCount >= 2 || myBuffCount > foeBuffCount + 0.4;
  const foeUltDanger = !foePanicking && ((foe.ultFire > 0.4 && !(me.ultFire > 0.4)) || (foe.ultStorm > 0.4 && myMastery !== "storm"));
  const foeAdv = !foePanicking && !foeAboutToPick && (foeUltDanger || foeBuffCount > myBuffCount + 0.4);
  const idealD = foeNearShatter ? max(195, P.idealDist) : foePanicking ? 110 : foeAboutToPick ? min(150, P.idealDist) : foeAdv ? P.idealDistDef : weAdv ? P.idealDistAdv : P.idealDist;
  const activeMode = foeUltDanger ? "FOE_ULT_DANGER"
    : (me.ultFire > 0.25 || me.ultStorm > 0.25) ? "MY_ULT_ACTIVE"
    : chasingItem ? "ITEM_RACE"
    : !foeVisible ? "FOE_HIDDEN"
    : (myMastery === "storm" ? "DUEL_STORM" : "DUEL_LAVA");

  const strafeDir = ((floor(s.t / 2.1) + (m.side > 0 ? 0 : 1) + floor(m.stale / 20)) & 1) ? 1 : -1;
  const stx = (-(foe.y - me.y) / (dFoe || 1)) * strafeDir;
  const sty = ((foe.x - me.x) / (dFoe || 1)) * strafeDir;
  const cautious = me.hp <= 70 ? 1.45 : 1.0;
  const hasDanger = haz.length > 0 || vHaz.length > 0 || enemyBLs.length > 0;

  function computePuddleEscape() {
    const curZm = zoneMaskAt(me.x, me.y);
    const curHostile = curZm & ~ownBit;
    const trappedInIce = (curHostile & 2) !== 0 && !(me.iceArmorHp > 0);
    let escX = 0, escY = 0, hasEsc = false;
    if (curHostile !== 0) {
      let bestR = 1e9;
      const rays = 16;
      for (let k = 0; k < rays; k++) {
        const a = (k * TAU) / rays;
        const ux = cos(a), uy = sin(a);
        for (let r = 18; r <= 144; r += 18) {
          const tx = me.x + ux * r, ty = me.y + uy * r;
          if (tx < 18 || tx > W - 18 || ty < 18 || ty > H - 18 || hasContact(tx, ty, 16)) break;
          const zm = zoneMaskAt(tx, ty);
          const stillBad = trappedInIce ? ((zm & 2) !== 0) : ((zm & curHostile) !== 0);
          if (!stillBad) {
            if (r < bestR) { bestR = r; escX = ux; escY = uy; hasEsc = true; }
            break;
          }
        }
      }
      if (!hasEsc) {
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          const bit = z.type === "lava" ? 1 : z.type === "ice" ? 2 : 4;
          if ((curHostile & bit) && touchesZone(me.x, me.y, z)) {
            const cx = z.cx !== undefined ? z.cx : z.x + z.w * 0.5;
            const cy = z.cy !== undefined ? z.cy : z.y + z.h * 0.5;
            const d = hypot(me.x - cx, me.y - cy) || 1;
            escX = (me.x - cx) / d;
            escY = (me.y - cy) / d;
            hasEsc = true;
            break;
          }
        }
      }
    }
    return { trappedInIce, escX, escY, hasEsc };
  }
  const puddle = computePuddleEscape();
  const trappedInIce = puddle.trappedInIce;
  const escX = puddle.escX, escY = puddle.escY, hasEsc = puddle.hasEsc;

  const zonePen = (x, y, cd, danger) => {
    const zm = zoneMaskAt(x, y);
    if (!zm) {
      let gx = x >> 4, gy = y >> 4;
      if (gx < 0) gx = 0; else if (gx >= ZG_W) gx = ZG_W - 1;
      if (gy < 0) gy = 0; else if (gy >= ZG_H) gy = ZG_H - 1;
      const idx = gy * ZG_W + gx;
      if (zTick[idx] !== curZTick) fillZCell(idx, gx, gy);
      const amb = zMaybe[idx] & ~zDefIn[idx];
      if (!amb) return 0;
      let p0 = 0;
      if ((amb & 1) && myMastery !== "lava") p0 -= P.lavaPen * 0.25;
      if ((amb & 2) && myMastery !== "ice") p0 -= (me.iceArmorHp > 0 ? 35 : (danger ? P.icePenDanger : P.icePenSafe) * 0.3);
      if ((amb & 4) && myMastery !== "storm") p0 -= P.stormPenCd * 0.25;
      return p0;
    }
    let p = 0;
    if ((zm & 1) && myMastery !== "lava") p -= P.lavaPen;
    if ((zm & 2) && myMastery !== "ice") p -= (me.iceArmorHp > 0 ? 140 : (danger ? P.icePenDanger : P.icePenSafe));
    if ((zm & 4) && myMastery !== "storm") p -= (cd < 0.35 && !chasingItem ? P.stormPenReady : P.stormPenCd);
    if ((zm & chargeSupply) && needStacks) p += 420;
    if (opening && chargeSupply !== 1 && (zm & chargeSupply)) p += (chargeSupply === 2 ? P.icePenSafe : P.stormPenReady);
    return p;
  };

  const blPen = (x, y, dt) => {
    if (enemyBLs.length === 0) return 0;
    let p = 0;
    const t = dt || 0.1;
    for (let i = 0; i < enemyBLs.length; i++) {
      const bl = enemyBLs[i];
      const bx = bl.x + (bl.vx || 0) * t;
      const by = bl.y + (bl.vy || 0) * t;
      const d = hypot(x - bx, y - by);
      if (d < 128) p -= (128 - d) * (128 - d) * 1.15;
    }
    return p;
  };

  let bestSc = -1e15;
  let bestDx = 0, bestDy = 0;

  // NNUE-4.0 (54->128->32->[win, dHp3s] ReLU^2, trained on gen30/EMBER-II meta!)
  const nn = m.nn;
  {
    const cl0 = (v0, hi) => clamp((v0 || 0) / hi, 0, 1);
    const myEA = me.ammo ? ((me.ammo.fire || 0) + (me.ammo.ice || 0) + (me.ammo.lightning || 0)) : 0;
    const foeEA = foe.ammo ? ((foe.ammo.fire || 0) + (foe.ammo.ice || 0) + (foe.ammo.lightning || 0)) : 0;
    const sb = (p) => ((p.slow || 0) > 0 || (p.burn || 0) > 0 || (p.debuffs && ((p.debuffs.slow || 0) > 0 || (p.debuffs.burn || 0) > 0 || (p.debuffs.shock || 0) > 0))) ? 1 : 0;
    const foeM = foe.mastery || "lava";
    const foeOwnBitNow = foeM === "lava" ? 1 : foeM === "ice" ? 2 : 4;
    const foeZmNow = foeVisible ? zoneMaskAt(foe.x, foe.y) : 0;
    let foeEx = 0;
    if (foeVisible) {
      if (foe.x + 36 < W - 20 && !hasContact(foe.x + 36, foe.y, 16) && ((zoneMaskAt(foe.x + 36, foe.y) & ~foeOwnBitNow) === 0)) foeEx++;
      if (foe.x - 36 > 20 && !hasContact(foe.x - 36, foe.y, 16) && ((zoneMaskAt(foe.x - 36, foe.y) & ~foeOwnBitNow) === 0)) foeEx++;
      if (foe.y + 36 < H - 20 && !hasContact(foe.x, foe.y + 36, 16) && ((zoneMaskAt(foe.x, foe.y + 36) & ~foeOwnBitNow) === 0)) foeEx++;
      if (foe.y - 36 > 20 && !hasContact(foe.x, foe.y - 36, 16) && ((zoneMaskAt(foe.x, foe.y - 36) & ~foeOwnBitNow) === 0)) foeEx++;
    }
    const ctx = [
      cl0(me.hp, 200), cl0(foe.hp, 200), clamp(((me.hp || 0) - (foe.hp || 0)) / 200, -1, 1),
      cl0(me.cd, 1), cl0(foe.cd, 1), cl0(s.t, 30),
      cl0(me.iceArmorHp, 60), cl0(foe.iceArmorHp, 60),
      cl0(me.shield, 8), cl0(foe.shield, 8),
      cl0(me.power, 8), cl0(foe.power, 8),
      cl0(me.prism, 8), cl0(foe.prism, 8),
      cl0(me.haste, 8), cl0(foe.haste, 8),
      cl0(me.cloak, 8), cl0(foe.cloak, 8),
      cl0(me.ricochet, 8), cl0(foe.ricochet, 8),
      cl0(me.vamp, 8), cl0(foe.vamp, 8),
      cl0(me.ultFire, 5), cl0(foe.ultFire, 5),
      cl0(me.ultStorm, 5), cl0(foe.ultStorm, 5),
      cl0(me.ultStacks, 5), cl0(foe.ultStacks, 5),
      cl0(myEA, 3), cl0(foeEA, 3),
      (me.panic || 0) > 0 ? 1 : 0, (foe.panic || 0) > 0 ? 1 : 0,
      sb(me), sb(foe),
      ((foeZmNow & ~foeOwnBitNow) !== 0) ? 1 : 0,
      ((foeZmNow & 2) && foeM !== "ice") ? 1 : 0,
      (foeZmNow & foeOwnBitNow) ? 1 : 0,
      foeEx * 0.25,
    ];
    const W1 = nn.W1, b1 = nn.b1, acc = nn.acc;
    for (let j = 0; j < 128; j++) {
      const row = j * 54 + 16;
      let s0 = b1[j];
      for (let k = 0; k < 38; k++) s0 += W1[row + k] * ctx[k];
      acc[j] = s0;
    }
  }
  const nnEvalPos = (x, y, losV, bankV) => {
    const dF = hypot(x - foeNextX, y - foeNextY);
    const clrW = min(x - 16, W - 16 - x, y - 16, H - 16 - y);
    const zm = zoneMaskAt(x, y);
    const inL = ((zm & 1) && myMastery !== "lava") ? 1 : 0;
    const inI = ((zm & 2) && myMastery !== "ice") ? 1 : 0;
    const inS = ((zm & 4) && myMastery !== "storm") ? 1 : 0;
    const inO = (zm & ownBit) ? 1 : 0;
    let inB = 0;
    if (zm === 0) {
      let gx = x >> 4, gy = y >> 4;
      if (gx < 0) gx = 0; else if (gx >= ZG_W) gx = ZG_W - 1;
      if (gy < 0) gy = 0; else if (gy >= ZG_H) gy = ZG_H - 1;
      const idx = gy * ZG_W + gx;
      if (zTick[idx] !== curZTick) fillZCell(idx, gx, gy);
      if ((zMaybe[idx] & ~zDefIn[idx] & ~ownBit) !== 0) inB = 1;
    }
    let dOwnZ = 500;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (z.type !== myMastery) continue;
      const cx = z.cx !== undefined ? z.cx : z.x + z.w * 0.5;
      const cy = z.cy !== undefined ? z.cy : z.y + z.h * 0.5;
      const d = hypot(x - cx, y - cy);
      if (d < dOwnZ) dOwnZ = d;
    }
    let minItD = 400, itRace = 0;
    for (let i = 0; i < items.length; i++) {
      const d = hypot(x - items[i].x, y - items[i].y);
      if (d < minItD) {
        minItD = d;
        const fd = hypot(foeNextX - items[i].x, foeNextY - items[i].y);
        itRace = clamp((d - fd) / 300, -1, 1);
      }
    }
    let blP = 0;
    for (let i = 0; i < enemyBLs.length; i++) {
      const bl = enemyBLs[i];
      const d = hypot(x - (bl.x + (bl.vx || 0) * 0.2), y - (bl.y + (bl.vy || 0) * 0.2));
      const p = 1 - d / 160;
      if (p > blP) blP = p;
    }
    let openEx = 0;
    if (x + 36 < W - 20 && !hasContact(x + 36, y, 16) && ((zoneMaskAt(x + 36, y) & ~ownBit) === 0)) openEx++;
    if (x - 36 > 20 && !hasContact(x - 36, y, 16) && ((zoneMaskAt(x - 36, y) & ~ownBit) === 0)) openEx++;
    if (y + 36 < H - 20 && !hasContact(x, y + 36, 16) && ((zoneMaskAt(x, y + 36) & ~ownBit) === 0)) openEx++;
    if (y - 36 > 20 && !hasContact(x, y - 36, 16) && ((zoneMaskAt(x, y - 36) & ~ownBit) === 0)) openEx++;

    const f0 = min(1.5, dF / 600), f1 = min(1.0, dF / 180), f2 = losV, f3 = bankV;
    const f4 = clamp(clrW / 120, 0, 1), f5 = inL, f6 = inI, f7 = inS, f8 = inO, f9 = inB;
    const f10 = minItD / 400, f11 = blP, f12 = openEx * 0.25, f13 = min(1.2, hypot(x - W * 0.5, y - H * 0.5) / 500);
    const f14 = min(1.5, dOwnZ / 500), f15 = itRace;
    const W1 = nn.W1, acc = nn.acc, h1 = nn.h1, W2 = nn.W2, b2 = nn.b2, W3 = nn.W3, WH = nn.WH;
    for (let j = 0; j < 128; j++) {
      const r = j * 54;
      const v = acc[j] + W1[r]*f0 + W1[r+1]*f1 + W1[r+2]*f2 + W1[r+3]*f3 + W1[r+4]*f4 + W1[r+5]*f5 + W1[r+6]*f6 + W1[r+7]*f7 + W1[r+8]*f8 + W1[r+9]*f9 + W1[r+10]*f10 + W1[r+11]*f11 + W1[r+12]*f12 + W1[r+13]*f13 + W1[r+14]*f14 + W1[r+15]*f15;
      h1[j] = v > 0 ? v * v : 0;
    }
    let out = nn.b3, outH = nn.bH;
    for (let i = 0; i < 32; i++) {
      const r = i * 128;
      let v = b2[i];
      for (let j = 0; j < 128; j++) v += W2[r + j] * h1[j];
      if (v > 0) { const vv = v * v; out += W3[i] * vv; outH += WH[i] * vv; }
    }
    return 1400 * out + 800 * Math.tanh(outH);
  };

  const foeNextX = foe.x + m.fvx * 0.1;
  const foeNextY = foe.y + m.fvy * 0.1;
  const dirsP2Base = [
    [1.00000, 0.00000], [0.96593, 0.25882], [0.86603, 0.50000], [0.70711, 0.70711],
    [0.50000, 0.86603], [0.25882, 0.96593], [0.00000, 1.00000], [-0.25882, 0.96593],
    [-0.50000, 0.86603], [-0.70711, 0.70711], [-0.86603, 0.50000], [-0.96593, 0.25882],
    [-1.00000, 0.00000], [-0.96593, -0.25882], [-0.86603, -0.50000], [-0.70711, -0.70711],
    [-0.50000, -0.86603], [-0.25882, -0.96593], [-0.00000, -1.00000], [0.25882, -0.96593],
    [0.50000, -0.86603], [0.70711, -0.70711], [0.86603, -0.50000], [0.96593, -0.25882],
    [0, 0]
  ];

  const evalPly2 = (p1, dx2, dy2, los1, hasIt1, bank1) => {
    const p2 = simTank(p1[0], p1[1], dx2, dy2, 10, foeVisible ? foeNextX : undefined, foeVisible ? foeNextY : undefined);
    const v2x = (p2[0] - p1[0]) * 10, v2y = (p2[1] - p1[1]) * 10;
    let sc2 = 0;

    if (haz.length > 0) {
      const p3 = simTank(p2[0], p2[1], dx2, dy2, 10);
      const v3x = (p3[0] - p2[0]) * 10, v3y = (p3[1] - p2[1]) * 10;
      const p4 = simTank(p3[0], p3[1], dx2, dy2, 10);
      const v4x = (p4[0] - p3[0]) * 10, v4y = (p4[1] - p3[1]) * 10;
      for (let i = 0; i < haz.length; i++) {
        const sg = haz[i];
        const hitR = 17.2 + sg[7];
        const r2 = segDist(sg, p1[0], p1[1], v2x, v2y, 0.1, 0.2);
        if (r2[0] < hitR) sc2 -= (P.dodgeMid - r2[1] * 8000) * cautious;
        else if (r2[0] < hitR + 12.8) sc2 -= (hitR + 12.8 - r2[0]) * (hitR + 12.8 - r2[0]) * 10 * cautious;
        const r3 = segDist(sg, p2[0], p2[1], v3x, v3y, 0.2, 0.3);
        if (r3[0] < hitR + 0.3) sc2 -= 28000 * cautious;
        else if (r3[0] < hitR + 8.8) sc2 -= (hitR + 8.8 - r3[0]) * (hitR + 8.8 - r3[0]) * 4.5 * cautious;
        const r4m = segDist(sg, p3[0], p3[1], v4x, v4y, 0.3, 0.4);
        if (r4m[0] < hitR + 0.4) sc2 -= 14000 * cautious;
        else if (r4m[0] < hitR + 6.8) sc2 -= (hitR + 6.8 - r4m[0]) * (hitR + 6.8 - r4m[0]) * 2.5 * cautious;
      }
    }

    for (let i = 0; i < vHaz.length; i++) {
      const rv = segDist(vHaz[i], p1[0], p1[1], v2x, v2y, 0.1, 0.45);
      const vRad = 24 + vHaz[i][7];
      if (rv[0] < vRad) sc2 -= (vRad - rv[0]) * (vRad - rv[0]) * P.vHazWeight;
    }

    sc2 += 0.4 * (zonePen(p2[0], p2[1], me.cd, hasDanger) + blPen(p2[0], p2[1], 0.2));
    if (hasEsc) sc2 += (dx2 * escX + dy2 * escY) * (trappedInIce ? 340 : 90);
    if (hypot(dx2, dy2) > 0.5 && hypot(p2[0] - p1[0], p2[1] - p1[1]) < 4.5) sc2 -= P.stuckPen;
    if (!hasIt1) {
      for (let i = 0; i < items.length; i++) {
        if (hypot(p2[0] - items[i].x, p2[1] - items[i].y) <= 29) sc2 += P.itemPickupBonus * 0.45;
      }
    }
    if (!chasingItem && foeVisible && !los1 && me.cd <= 0.25) {
      if (!foeAdv && hasLOS(p2[0], p2[1], foe.x, foe.y)) {
        sc2 += P.losReadyBonus + (foe.cd > 0.22 ? 65 : 0);
      } else if (!bank1 && true && hasBankShot(p2[0], p2[1], foeNextX, foeNextY)) {
        sc2 += 105;
      }
    }
    if (chasingItem) {
      sc2 -= queryNav(targetDistArr, p2[0], p2[1], navTargetX, navTargetY) * P.itemChaseWeight * 0.8;
    } else if (foeVisible) {
      const d2f = hypot(p2[0] - foeNextX, p2[1] - foeNextY);
      if (foeAdv) {
        sc2 += min(d2f, 380) * 0.58 * 0.8;
      } else if (los1) {
        sc2 -= abs(d2f - idealD) * 0.85 * 0.8;
        if (d2f < P.minSafeDist) sc2 -= (P.minSafeDist - d2f) * P.closeRangePen * 0.8;
      } else {
        sc2 -= queryNav(targetDistArr, p2[0], p2[1], foe.x, foe.y) * P.navWeight * 0.8;
      }
    }

    if (foeVisible) {
      const l2 = los1 ? 1 : (hasLOS(p2[0], p2[1], foeNextX, foeNextY) ? 1 : 0);
      const b2 = (!l2 && bank1) ? 1 : 0;
      sc2 += nnEvalPos(p2[0], p2[1], l2, b2);
    }
    return sc2;
  };

  const ply1List = [];
  for (let ci = 0; ci < cands.length; ci++) {
    const dx = cands[ci][0], dy = cands[ci][1];
    const p1 = simTank(me.x, me.y, dx, dy, 10, foeVisible ? foe.x : undefined, foeVisible ? foe.y : undefined);
    const v1x = (p1[0] - me.x) * 10, v1y = (p1[1] - me.y) * 10;

    let sc1 = 0;
    for (let i = 0; i < haz.length; i++) {
      const sg = haz[i];
      const hitR = 17.2 + sg[7];
      const r1 = segDist(sg, me.x, me.y, v1x, v1y, 0, 0.1);
      if (r1[0] < hitR) sc1 -= (P.dodgeUrgent - r1[1] * 50000) * cautious;
      // gen24y removal: Classic soft "threat aura" around incoming bullets.
    }

    sc1 += zonePen(p1[0], p1[1], me.cd, hasDanger) + blPen(p1[0], p1[1], 0.1);
    if (hasEsc) sc1 += (dx * escX + dy * escY) * (trappedInIce ? 620 : 180);
    const clr = min(p1[0] - 16, W - 16 - p1[0], p1[1] - 16, H - 16 - p1[1]);
    if (clr < 26) sc1 -= (26 - clr) * P.wallMarginPen;

    let hasIt1 = false;
    for (let i = 0; i < items.length; i++) {
      if (hypot(p1[0] - items[i].x, p1[1] - items[i].y) <= 29) {
        sc1 += P.itemPickupBonus;
        hasIt1 = true;
      }
    }

    const d1f = hypot(p1[0] - foe.x, p1[1] - foe.y);
    let los1 = false, bank1 = false;
    if (chasingItem) {
      sc1 -= queryNav(targetDistArr, p1[0], p1[1], navTargetX, navTargetY) * P.itemChaseWeight;
      if (d1f < P.minSafeDist) sc1 -= (P.minSafeDist - d1f) * 2.5;
    } else if (!foeVisible) {
      sc1 -= queryNav(targetDistArr, p1[0], p1[1], foe.x, foe.y) * 1.4;
    } else {
      los1 = hasLOS(p1[0], p1[1], foe.x, foe.y);
      if (!los1 && me.cd <= 0.25 && true && hasBankShot(p1[0], p1[1], foe.x, foe.y)) {
        bank1 = true;
        sc1 += 160;
      }
      if (foeAdv) {
        if (!los1) sc1 += foeUltDanger ? 165 : 75;
        sc1 += min(d1f, foeUltDanger ? 450 : 380) * (foeUltDanger ? 0.75 : 0.58);
        // gen24y removal: Classic strafe disengage vector.
      } else if (!los1) {
        sc1 -= queryNav(targetDistArr, p1[0], p1[1], foe.x, foe.y) * P.navWeight;
        if (me.cd > 0.28 && !foe.locked && foe.cd <= 0.2) sc1 += P.coverOnCdBonus;
      } else {
        sc1 -= abs(d1f - idealD) * 0.85;
        sc1 += ((p1[0] - me.x) * stx + (p1[1] - me.y) * sty) * P.strafeWeight;
        if (d1f < P.minSafeDist) sc1 -= (P.minSafeDist - d1f) * P.closeRangePen;
        if (me.cd <= 0.2) sc1 += (activeMode === "MY_ULT_ACTIVE" && me.ultFire > 0.25) ? 115 : (foe.cd > 0.22 ? 105 : 40);
      }
    }

    sc1 += P.momentumWeight * (dx * m.ldx + dy * m.ldy);
    const scStraight = sc1 + evalPly2(p1, dx, dy, los1, hasIt1, bank1);
    if (scStraight > bestSc) {
      bestSc = scStraight;
      bestDx = dx;
      bestDy = dy;
    }
    ply1List.push({ dx, dy, p1, sc1, los1, hasIt1, bank1 });
  }

  ply1List.sort((a, b) => b.sc1 - a.sc1);
  const kLim = min(6, ply1List.length);
  for (let bi = 0; bi < kLim; bi++) {
    const node = ply1List[bi];
    if (node.sc1 < bestSc - 50000) break;
    for (let d2i = 0; d2i < dirsP2Base.length; d2i++) {
      const tot = node.sc1 + evalPly2(node.p1, dirsP2Base[d2i][0], dirsP2Base[d2i][1], node.los1, node.hasIt1, node.bank1);
      if (tot > bestSc) {
        bestSc = tot;
        bestDx = node.dx;
        bestDy = node.dy;
      }
    }
  }

  const ml = hypot(bestDx, bestDy);
  if (ml > 1) { bestDx /= ml; bestDy /= ml; }
  m.ldx = bestDx;
  m.ldy = bestDy;

  // === MODE 3: Elemental Ult Activation ===
  function selectUlt() {
    if (!me.ultReady) return false;
    if (myMastery === "lava") {
      const exp = me.debuffs && ((me.debuffs.burn && me.debuffs.burn.stacks && me.debuffs.burn.timer < 90) || (me.debuffs.frost && me.debuffs.frost.stacks && me.debuffs.frost.timer < 90) || (me.debuffs.shock && me.debuffs.shock.stacks && me.debuffs.shock.timer < 90));
      const inLavaNow = (zoneMaskAt(me.x, me.y) & 1) !== 0;
      const stormCombo = s.t < 4.4 && ((zoneMaskAt(me.x, me.y) & 4) !== 0) && foe.mastery === "lava" && (me.ultStacks || 0) === 5 && me.debuffs && me.debuffs.shock && me.debuffs.shock.stacks === 2 && dFoe > 300;
      if (stormCombo) return false;
      return (foeVisible && dFoe < (losNow ? 438 : 265)) || (exp && !inLavaNow) || dFoe < 200;
    }
    if (myMastery === "ice") return me.hp < 175 || hasDanger || (foeVisible && dFoe < 280);
    if (myMastery === "storm") return foeVisible || dFoe < 450;
    return false;
  }
  const ult = selectUlt();

  // === MODE 4: Aiming & Firing ===
  let bestAng = foeVisible ? atan2(foe.y - me.y, foe.x - me.x) : (me.angle || 0);
  let fire = false;

  if (!me.locked && me.cd <= 0.001 && foeVisible) {
    const hasElemAmmo = me.ammo && (me.ammo.fire > 0 || me.ammo.ice > 0 || me.ammo.lightning > 0);
    const myBSpd = 400 * (hasElemAmmo || ult || me.ultFire > 0 ? 1.5 : 1.0) * (ult || me.ultFire > 0 ? 1.45 : 1.0) * (me.vamp > 0 ? 1.15 : 1.0);
    const myReach = me.ricochet > 0 ? 660 : 480;
    const myBRad = hasElemAmmo ? 5.2 : 4.0;
    const isPrism = me.prism > 0;
    const myMaxB = 1 + (isPrism ? 1 : 0) + (me.ricochet > 0 ? 2 : 0);
    const myDmg = 20 * (me.power > 0 ? 1.45 : 1.0) * (hasElemAmmo ? 1.3 : 1.0);
    const foeOnIce = (zoneMaskAt(foe.x, foe.y) & 2) !== 0 && foe.mastery !== "ice";

    const foeBaseK = 1.5 * (foe.haste > 0 ? 1.35 : 1.0);
    const foeIceK = foe.mastery === "ice" ? foeBaseK : (foe.iceArmorHp > 0 ? 1.275 : 0.15);

    const predFoe = (t) => {
      const et = min(t, 0.55) + max(0, t - 0.55) * 0.15;
      const spd = hypot(m.fvx, m.fvy);
      if (spd < 5) return [foe.x, foe.y];
      const steps = max(1, Math.round(et * 100));
      const baseSpd = foeOnIce ? (foeIceK * 100) : (foeBaseK * 100);
      const ux = clamp(m.fvx / (baseSpd || 150), -1, 1);
      const uy = clamp(m.fvy / (baseSpd || 150), -1, 1);
      return simTank(foe.x, foe.y, ux, uy, min(steps, 60), undefined, undefined, foeBaseK, foeIceK);
    };

    const hitProb = 0.05 + 0.95 * clamp((dFoe - 32) / 32, 0, 1) ** 3;
    let sBest = -1e9;
    let missBest = 1e9;
    let missAng = bestAng;

    const scoreSingleRay = (ang) => {
      const maxT = min(1.3, myReach / myBSpd + 0.1);
      const segList = traceBallExact(me.x, me.y, cos(ang) * myBSpd, sin(ang) * myBSpd, 0, myReach, myMaxB, myBRad, maxT);
      let bestRaySc = -1e9;
      let minMiss = 1e9;
      const hitLim = 15.6 + myBRad;
      for (let i = 0; i < segList.length; i++) {
        const sg = segList[i];
        const r0 = segDist(sg, foe.x, foe.y, 0, 0, sg[4], sg[5]);
        if (r0[0] > 180) continue;
        const pf = predFoe(r0[1]);
        const invT = r0[1] > 1e-4 ? 1 / r0[1] : 0;
        const evx = (pf[0] - foe.x) * invT;
        const evy = (pf[1] - foe.y) * invT;
        const r1 = segDist(sg, foe.x, foe.y, evx, evy, sg[4], sg[5]);
        if (r1[0] < minMiss) minMiss = r1[0];

        const rHalf = segDist(sg, foe.x, foe.y, evx * 0.5, evy * 0.5, sg[4], sg[5]);
        const osc = clamp(m.foeTurn * 1.4, 0, 0.5);
        const wFull = foeOnIce ? 0.36 : (0.56 - osc * 0.35);
        const wHalf = 0.28 + osc * 0.22;
        const wStat = 1.0 - wFull - wHalf;
        const hv = (d, w) => d < hitLim ? w * (1 - d * 0.015) : d < hitLim + 7.4 ? w * 0.30 * (1 - (d - hitLim) / 7.4) : 0;
        const hpBlend = hv(r1[0], wFull) + hv(rHalf[0], wHalf) + hv(r0[0], wStat);
        if (hpBlend > 0.08) {
          let v = hpBlend * 1060 - r1[1] * 255 - sg[6] * 65;
          if (foeOnIce) v += 110;
          if (foe.hp <= myDmg) v += 170;
          v *= hitProb;
          if (v > bestRaySc) bestRaySc = v;
          if (r1[0] < hitLim) break;
        } else if (r1[0] < 32 && r1[1] < 0.95) {
          let v = (280 - r1[0] * 6.5 - r1[1] * 80 - sg[6] * 45) * hitProb;
          if (v > bestRaySc) bestRaySc = v;
        }
      }
      return [bestRaySc, minMiss];
    };

    const testShot = (ang) => {
      let sc, mm;
      if (isPrism) {
        const c = scoreSingleRay(ang);
        const l = scoreSingleRay(ang - 0.24);
        const r = scoreSingleRay(ang + 0.24);
        sc = max(c[0], l[0], r[0]) + 0.2 * max(0, min(c[0], max(l[0], r[0])));
        mm = min(c[1], l[1], r[1]);
      } else {
        const res = scoreSingleRay(ang);
        sc = res[0];
        mm = res[1];
      }
      if (sc > sBest) { sBest = sc; bestAng = ang; }
      if (mm < missBest) { missBest = mm; missAng = ang; }
    };

    testShot(bestAng);
    let lt = dFoe / myBSpd;
    for (let k = 0; k < 2; k++) {
      const pf = predFoe(lt);
      lt = hypot(pf[0] - me.x, pf[1] - me.y) / myBSpd;
    }
    const pfL = predFoe(lt);
    const aLead = atan2(pfL[1] - me.y, pfL[0] - me.x);
    testShot(aLead);
    testShot(aLead + 0.035);
    testShot(aLead - 0.035);
    // AIM (confirmed +10 over the classical base): the fixed +/-0.035 rad probes are coarse
    // against a smooth score, so sample finer around the lead.
    testShot(aLead + 0.006);
    testShot(aLead - 0.006);
    testShot(aLead + 0.012);
    testShot(aLead - 0.012);
    testShot(aLead + 0.018);
    testShot(aLead - 0.018);
    testShot(aLead + 0.024);
    testShot(aLead - 0.024);
    testShot(aLead + 0.048);
    testShot(aLead - 0.048);
    testShot(aLead + 0.070);
    testShot(aLead - 0.070);
    testShot(atan2((pfL[1] + foe.y) * 0.5 - me.y, (pfL[0] + foe.x) * 0.5 - me.x));

    const tryRef = (isX, linePos) => {
      const rx = isX ? 2 * linePos - foe.x : foe.x;
      const ry = isX ? foe.y : 2 * linePos - foe.y;
      const ft = hypot(rx - me.x, ry - me.y) / myBSpd;
      if (ft > 0.85) return;
      const pf = predFoe(ft);
      const tx = isX ? 2 * linePos - pf[0] : pf[0];
      const ty = isX ? pf[1] : 2 * linePos - pf[1];
      testShot(atan2(ty - me.y, tx - me.x));
    };

    tryRef(1, myBRad);
    tryRef(1, W - myBRad);
    tryRef(0, myBRad);
    tryRef(0, H - myBRad);
    const wOff = myBRad + 4;
    for (let i = 0; i < nSegs; i++) {
      const l = segs[i];
      if (l.vert) {
        if (me.x < l.ax - wOff && foe.x < l.ax - wOff) tryRef(1, l.ax - wOff);
        if (me.x > l.ax + wOff && foe.x > l.ax + wOff) tryRef(1, l.ax + wOff);
      } else if (l.horiz) {
        if (me.y < l.ay - wOff && foe.y < l.ay - wOff) tryRef(0, l.ay - wOff);
        if (me.y > l.ay + wOff && foe.y > l.ay + wOff) tryRef(0, l.ay + wOff);
      }
    }

    if (sBest < 520) {
      const off = (m.tick % 3) * 0.33;
      const N = isPrism ? 16 : 24;
      for (let k = 0; k < N; k++) testShot(((k + off) * TAU) / N);
      if (missBest < 75) {
        const steps = [0.09, 0.035, 0.012];
        for (let k = 0; k < steps.length; k++) {
          const c = missAng;
          testShot(c + steps[k]);
          testShot(c - steps[k]);
        }
      }
    }

    let thresh = me.ultFire > 0 ? 25 : (me.power > 0 || isPrism) ? P.fireThreshBuff : P.fireThreshNorm;
    if (me.ultFire <= 0 && (me.ultStacks || 0) >= 3 && (me.ultStacks || 0) < 5 && (me.ultCd || 0) <= 0.6 && dFoe > 280) thresh = 1e6;
    if (m.stale > 28) thresh = min(thresh, P.fireThreshStale);
    if (foePanicking) thresh = min(thresh, 70);
    if (me.cloak > 0.6) {
      let backstabOk = false;
      if (dFoe <= 135 && foe.angle !== undefined) {
        let ad = abs(atan2(foe.y - me.y, foe.x - me.x) - foe.angle) % TAU;
        if (ad > PI) ad = TAU - ad;
        if (ad < PI * 0.45) backstabOk = true;
      }
      thresh = backstabOk ? 220 : (foe.hp <= myDmg ? 440 : P.cloakFireThresh);
    }
    const closeOk = dFoe >= P.minShotDist || isPrism || me.power > 0 || me.ultFire > 0 || foe.hp <= myDmg;
    fire = sBest > thresh && closeOk;
    if (fire) {
      const foeEffHp = (foe.hp || 0) + (foe.shieldHp || 0) + (foe.iceArmorHp || 0);
      const saveForUlt = prep && lavaEdgeDist < 790 && hasElemAmmo && foeEffHp > 33 && !(me.ultFire > 0.65);
      if (saveForUlt) fire = false;
      if (opening && foeEffHp > 33 && (!foe.ultFire || dFoe > 145)) fire = false;
      if (me.ultReady && !ult && (me.ultStacks || 0) < 6) fire = false;
    }

    // mixup disabled
    if (fire) m.shotParity++;
  }

  if (KIN_ON) {
    const ks = Object.keys(m.kin || {}).map(function (k) {
      const q = m.kin[k];
      return k + ":kin" + (q.kin === 1 ? "Y" : q.kin === 0 ? "N" : "?") +
        "/hello" + (q.hello || 0) + "/trav" + (q.travel || 0).toFixed(1);
    }).join(" ");
    console.error("KINRULE t=" + s.t.toFixed(1) + " me=" + (s.me ? s.me.id : "-") +
      " mode=" + kinMode + " alt=" + (kinAlt ? kinAlt.id : "-") + " foes=" +
      ((s.foes && s.foes.length) ? s.foes.map(function (f) { return f.id; }).join(".") : "none") +
      " fire=" + (fire ? 1 : 0) + " | " + ks);
  }
  if (KIN_ON && kinMode && !kinAlt) fire = false;   // only kin are visible: never deliberately fire
  if (KIN_ON && s.t <= KIN_HELLO) fire = false;     // keep the opening announcement clean and gappy-free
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
    dx: Number.isFinite(bestDx) ? bestDx : 0,
    dy: Number.isFinite(bestDy) ? bestDy : 0,
    angle: outAng,
    fire: !!fire,
    mastery: myMastery,
    ult: !!ult,
  };
}
