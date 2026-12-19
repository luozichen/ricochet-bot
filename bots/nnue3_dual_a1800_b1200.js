// Gen16 Terrain Edition — 2-Ply Beam Search + 8-Way Dijkstra + Moving Half-Lead vHaz + Multi-Hyp Aim + Mastery/Ult
function decide(s, m) {
  "use strict";

  const P = /*PARAMS*/{
    "masteryMode": "adaptive_ls",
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
    const sc = [0.0083672,0.0033557,0.0084747,0.00246,0.0033116,0.0012426,0.0019741,0.0000534];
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

    const needRefill = myMastery === "storm" && ((me.ammo && me.ammo.lightning) || 0) < 1.5 && ((me.ammoCd && me.ammoCd.lightning) || 0) < 2.0 && ((me.debuffs && me.debuffs.shock && me.debuffs.shock.stacks) || 0) < 3;
    const needStacks = needRefill || ((me.ultStacks || 0) < 5 && (me.ultCd || 0) <= 4.0 && !(me.ultFire > 0) && !(me.iceArmorHp > 0) && !(me.ultStorm > 0));
    if (needStacks) {
      const alreadyInOwn = (zoneMaskAt(me.x, me.y) & ownBit) !== 0;
      if (!alreadyInOwn) {
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          if (z.type !== myMastery) continue;
          const zx = clamp(z.x + z.w * 0.5, 28, W - 28);
          const zy = clamp(z.y + z.h * 0.5, 28, H - 28);
          const myD = queryNav(m.meDistBuf, zx, zy, me.x, me.y);
          const urgency = (5 - (me.ultStacks || 0)) * 28 + ((me.ultCd || 0) <= 0.5 ? 95 : 0);
          const score = P.ownZoneFarmBonus + urgency - myD * P.itemDistDecay;
          if (score > bestTargetScore) {
            bestTargetScore = score;
            bestTarget = { x: zx, y: zy, isItem: false };
          }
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
    return { chasingItem, navTargetX, navTargetY, targetDistArr, foeAboutToPick, needStacks };
  }

  const macro = selectMacroMode();
  const chasingItem = macro.chasingItem;
  const navTargetX = macro.navTargetX;
  const navTargetY = macro.navTargetY;
  const targetDistArr = macro.targetDistArr;
  const foeAboutToPick = macro.foeAboutToPick;
  const needStacks = macro.needStacks;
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
    if ((zm & ownBit) && needStacks) p += 210;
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

  // NNUE-3.0 (54->128->32->1 ReLU^2 + 3s dHP multi-task): precompute 38 context features ONCE per turn!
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
    const W1 = nn.W1, acc = nn.acc, h1 = nn.h1, W2 = nn.W2, b2 = nn.b2, W3 = nn.W3;
    for (let j = 0; j < 128; j++) {
      const r = j * 54;
      const v = acc[j] + W1[r]*f0 + W1[r+1]*f1 + W1[r+2]*f2 + W1[r+3]*f3 + W1[r+4]*f4 + W1[r+5]*f5 + W1[r+6]*f6 + W1[r+7]*f7 + W1[r+8]*f8 + W1[r+9]*f9 + W1[r+10]*f10 + W1[r+11]*f11 + W1[r+12]*f12 + W1[r+13]*f13 + W1[r+14]*f14 + W1[r+15]*f15;
      h1[j] = v > 0 ? v * v : 0;
    }
    let out = nn.b3, outH = nn.bH;
    const WH = nn.WH;
    for (let i = 0; i < 32; i++) {
      const r = i * 128;
      let v = b2[i];
      for (let j = 0; j < 128; j++) v += W2[r + j] * h1[j];
      if (v > 0) { const vv = v * v; out += W3[i] * vv; outH += WH[i] * vv; }
    }
    return 1800 * out + 1200 * Math.tanh(outH);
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
    if (myMastery === "lava") return true;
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
    const myBSpd = 400 * (hasElemAmmo ? 1.5 : 1.0) * (me.ultFire > 0 ? 1.45 : 1.0);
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
      const maxT = min(1.3, 480 / myBSpd + 0.1);
      const segList = traceBallExact(me.x, me.y, cos(ang) * myBSpd, sin(ang) * myBSpd, 0, 480, myMaxB, myBRad, maxT);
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
