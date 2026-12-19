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
    const sc = [0.0103943,0.0027305,0.0082292,0.0035345,0.0045359,0.0004076];
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const lut = new Uint8Array(128);
    for (let i = 0; i < 64; i++) lut[abc.charCodeAt(i)] = i;
    const raw = new Int8Array(5633);
    let bi = 0;
    for (let i = 0; i < b64.length; i += 4) {
      const c0 = lut[b64.charCodeAt(i)], c1 = lut[b64.charCodeAt(i + 1)];
      const c2 = b64.charCodeAt(i + 2) === 61 ? -1 : lut[b64.charCodeAt(i + 2)];
      const c3 = b64.charCodeAt(i + 3) === 61 ? -1 : lut[b64.charCodeAt(i + 3)];
      const n = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
      if (bi < 5633) raw[bi++] = (n >> 16) & 255;
      if (c2 >= 0 && bi < 5633) raw[bi++] = (n >> 8) & 255;
      if (c3 >= 0 && bi < 5633) raw[bi++] = n & 255;
    }
    const W1 = new Float32Array(3456), b1 = new Float32Array(64);
    const W2 = new Float32Array(2048), b2 = new Float32Array(32);
    const W3 = new Float32Array(32);
    let o = 0;
    for (let i = 0; i < 3456; i++) W1[i] = raw[o++] * sc[0];
    for (let i = 0; i < 64; i++) b1[i] = raw[o++] * sc[1];
    for (let i = 0; i < 2048; i++) W2[i] = raw[o++] * sc[2];
    for (let i = 0; i < 32; i++) b2[i] = raw[o++] * sc[3];
    for (let i = 0; i < 32; i++) W3[i] = raw[o++] * sc[4];
    const b3 = raw[o++] * sc[5];
    m.nn = { W1, b1, W2, b2, W3, b3, acc: new Float32Array(64), h1: new Float32Array(64) };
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

  // NNUE-3.0 (54->64->32->1 ReLU^2 + 3s dHP multi-task): precompute 38 context features ONCE per turn!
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
    for (let j = 0; j < 64; j++) {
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
    for (let j = 0; j < 64; j++) {
      const r = j * 54;
      const v = acc[j] + W1[r]*f0 + W1[r+1]*f1 + W1[r+2]*f2 + W1[r+3]*f3 + W1[r+4]*f4 + W1[r+5]*f5 + W1[r+6]*f6 + W1[r+7]*f7 + W1[r+8]*f8 + W1[r+9]*f9 + W1[r+10]*f10 + W1[r+11]*f11 + W1[r+12]*f12 + W1[r+13]*f13 + W1[r+14]*f14 + W1[r+15]*f15;
      h1[j] = v > 0 ? v * v : 0;
    }
    let out = nn.b3;
    for (let i = 0; i < 32; i++) {
      const r = i * 64;
      let v = b2[i];
      for (let j = 0; j < 64; j++) v += W2[r + j] * h1[j];
      if (v > 0) out += W3[i] * (v * v);
    }
    return out;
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
      sc2 += 1000 * nnEvalPos(p2[0], p2[1], l2, b2);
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
