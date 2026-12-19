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
    const sc = [0.020946,0.0041866,0.0111925,0.0036918,0.0042493,0.0011309,0.0027604,0.0000871];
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
    return 1600 * out + 1000 * Math.tanh(outH);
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
    if (foeVisible) sc1 += 0.35 * nnEvalPos(p1[0], p1[1], los1 ? 1 : 0, bank1 ? 1 : 0);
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
