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
    const sc = [0.0116545,0.0045054,0.0134984,0.0033435,0.0050116,0.0013674,0.0025374,0.0002282];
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
