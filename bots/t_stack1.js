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

  const foe = foeVisible ? s.foe : m.ghost;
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
    if ((zm & chargeSupply) && needStacks) p += 900;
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
    [1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071],
    [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071], [0, 0]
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
  const ply2List = [];
  for (let bi = 0; bi < kLim; bi++) {
    const node = ply1List[bi];
    if (node.sc1 < bestSc - 50000) break;
    let nodeBest = -1e9, nD2x = 0, nD2y = 0;
    for (let d2i = 0; d2i < dirsP2Base.length; d2i++) {
      const d2x = dirsP2Base[d2i][0], d2y = dirsP2Base[d2i][1];
      const tot = node.sc1 + evalPly2(node.p1, d2x, d2y, node.los1, node.hasIt1, node.bank1);
      if (tot > nodeBest) { nodeBest = tot; nD2x = d2x; nD2y = d2y; }
      if (tot > bestSc) {
        bestSc = tot;
        bestDx = node.dx;
        bestDy = node.dy;
      }
    }
    ply2List.push({ node: node, nodeBest: nodeBest, dx2: nD2x, dy2: nD2y });
  }

  // === PLY 3 === one more step from the best ply-2 outcomes (depth, not width).
  const evalPly3 = (p1, dx2, dy2, dx3, dy3, hasIt1) => {
    const p2 = simTank(p1[0], p1[1], dx2, dy2, 10, foeVisible ? foeNextX : undefined, foeVisible ? foeNextY : undefined);
    const p3 = simTank(p2[0], p2[1], dx3, dy3, 10);
    const v3x = (p3[0] - p2[0]) * 10, v3y = (p3[1] - p2[1]) * 10;
    let sc3 = 0.22 * (zonePen(p3[0], p3[1], me.cd, hasDanger) + blPen(p3[0], p3[1], 0.3));
    if (haz.length > 0) {
      for (let i = 0; i < haz.length; i++) {
        const sg = haz[i];
        const hitR = 17.2 + sg[7];
        const r3 = segDist(sg, p2[0], p2[1], v3x, v3y, 0.28, 0.42);
        if (r3[0] < hitR + 0.3) sc3 -= 9000 * cautious;
        else if (r3[0] < hitR + 6.4) sc3 -= (hitR + 6.4 - r3[0]) * (hitR + 6.4 - r3[0]) * 1.2 * cautious;
      }
    }
    for (let i = 0; i < vHaz.length; i++) {
      const rv = segDist(vHaz[i], p2[0], p2[1], v3x, v3y, 0.28, 0.45);
      const vRad = 24 + vHaz[i][7];
      if (rv[0] < vRad) sc3 -= (vRad - rv[0]) * (vRad - rv[0]) * P.vHazWeight * 0.35;
    }
    if (hypot(dx3, dy3) > 0.5 && hypot(p3[0] - p2[0], p3[1] - p2[1]) < 4.5) sc3 -= P.stuckPen * 0.5;
    if (!hasIt1) {
      for (let i = 0; i < items.length; i++) {
        if (hypot(p3[0] - items[i].x, p3[1] - items[i].y) <= 29) sc3 += P.itemPickupBonus * 0.2;
      }
    }
    return sc3;
  };
  ply2List.sort((a, b) => b.nodeBest - a.nodeBest);
  const kLim3 = min(2, ply2List.length);
  for (let b3 = 0; b3 < kLim3; b3++) {
    const e3 = ply2List[b3];
    if (e3.nodeBest < bestSc - 60000) break;
    for (let d3i = 0; d3i < dirsP2Base.length; d3i++) {
      const dx3 = dirsP2Base[d3i][0], dy3 = dirsP2Base[d3i][1];
      if (dx3 === 0 && dy3 === 0 && e3.dx2 === 0 && e3.dy2 === 0) continue;
      const tot3 = e3.nodeBest + evalPly3(e3.node.p1, e3.dx2, e3.dy2, dx3, dy3, e3.node.hasIt1);
      if (tot3 > bestSc) {
        bestSc = tot3;
        bestDx = e3.node.dx;
        bestDy = e3.node.dy;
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

  return {
    dx: Number.isFinite(bestDx) ? bestDx : 0,
    dy: Number.isFinite(bestDy) ? bestDy : 0,
    angle: Number.isFinite(bestAng) ? bestAng : 0,
    fire: !!fire,
    mastery: myMastery,
    ult: !!ult,
  };
}
