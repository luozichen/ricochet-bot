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
    const sc = [0.0051416,0.002731,0.0053262,0.0013601,0.0105646,0.0000964];
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const lut = new Uint8Array(128);
    for (let i = 0; i < 64; i++) lut[abc.charCodeAt(i)] = i;
    const raw = new Int8Array(7873);
    let bi = 0;
    for (let i = 0; i < b64.length; i += 4) {
      const c0 = lut[b64.charCodeAt(i)], c1 = lut[b64.charCodeAt(i + 1)];
      const c2 = b64.charCodeAt(i + 2) === 61 ? -1 : lut[b64.charCodeAt(i + 2)];
      const c3 = b64.charCodeAt(i + 3) === 61 ? -1 : lut[b64.charCodeAt(i + 3)];
      const n = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
      if (bi < 7873) raw[bi++] = (n >> 16) & 255;
      if (c2 >= 0 && bi < 7873) raw[bi++] = (n >> 8) & 255;
      if (c3 >= 0 && bi < 7873) raw[bi++] = n & 255;
    }
    const W1 = new Float32Array(96 * 32), b1 = new Float32Array(96);
    const W2 = new Float32Array(48 * 96), b2 = new Float32Array(48);
    const W3 = new Float32Array(48);
    let o = 0;
    for (let i = 0; i < 3072; i++) W1[i] = raw[o++] * sc[0];
    for (let i = 0; i < 96; i++) b1[i] = raw[o++] * sc[1];
    for (let i = 0; i < 4608; i++) W2[i] = raw[o++] * sc[2];
    for (let i = 0; i < 48; i++) b2[i] = raw[o++] * sc[3];
    for (let i = 0; i < 48; i++) W3[i] = raw[o++] * sc[4];
    const b3 = raw[o++] * sc[5];
    m.nn = { W1, b1, W2, b2, W3, b3, acc: new Float32Array(96), h1: new Float32Array(96) };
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

  // Precompute turn-constant NNUE context accumulator (features 16..31) ONCE per turn
  const nn = m.nn;
  const foeZmNow = foeVisible ? zoneMaskAt(foe.x, foe.y) : 0;
  const foeOwnBitNow = foe.mastery === "lava" ? 1 : foe.mastery === "ice" ? 2 : 4;
  const f14_foeInHostile = ((foeZmNow & ~foeOwnBitNow) !== 0) ? 1 : 0;
  const f15_foeInIce = ((foeZmNow & 2) && foe.mastery !== "ice") ? 1 : 0;
  {
    const ctx = [
      clamp(me.hp / 200, 0, 1),
      clamp(foe.hp / 200, 0, 1),
      clamp((me.hp - foe.hp) / 200, -1, 1),
      clamp(me.cd || 0, 0, 1),
      clamp(foe.cd || 0, 0, 1),
      me.ultFire > 0 ? min(1, me.ultFire / 5) : 0,
      foe.ultFire > 0 ? min(1, foe.ultFire / 5) : 0,
      foe.ultStorm > 0 ? min(1, foe.ultStorm / 5) : 0,
      (me.ultStacks || 0) / 5,
      (foe.ultStacks || 0) / 5,
      min(1.5, myBuffCount / 3),
      min(1.5, foeBuffCount / 3),
      myMastery === "lava" ? 1 : 0,
      foe.mastery === "lava" ? 1 : 0,
      min(1, (me.iceArmorHp || 0) / 60),
      min(1, (foe.iceArmorHp || 0) / 60),
    ];
    const W1 = nn.W1, b1 = nn.b1, acc = nn.acc;
    for (let j = 0; j < 96; j++) {
      const row = j * 32 + 16;
      let s0 = b1[j] + W1[row - 2] * f14_foeInHostile + W1[row - 1] * f15_foeInIce;
      for (let k = 0; k < 16; k++) s0 += W1[row + k] * ctx[k];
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
    let minItD = 400;
    for (let i = 0; i < items.length; i++) {
      const d = hypot(x - items[i].x, y - items[i].y);
      if (d < minItD) minItD = d;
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
    const W1 = nn.W1, acc = nn.acc, h1 = nn.h1, W2 = nn.W2, b2 = nn.b2, W3 = nn.W3;
    for (let j = 0; j < 96; j++) {
      const r = j * 32;
      const v = acc[j] + W1[r]*f0 + W1[r+1]*f1 + W1[r+2]*f2 + W1[r+3]*f3 + W1[r+4]*f4 + W1[r+5]*f5 + W1[r+6]*f6 + W1[r+7]*f7 + W1[r+8]*f8 + W1[r+9]*f9 + W1[r+10]*f10 + W1[r+11]*f11 + W1[r+12]*f12 + W1[r+13]*f13;
      h1[j] = v > 0 ? v : 0;
    }
    let out = nn.b3;
    for (let i = 0; i < 48; i++) {
      const r = i * 96;
      let v = b2[i];
      for (let j = 0; j < 96; j++) v += W2[r + j] * h1[j];
      if (v > 0) out += W3[i] * v;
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
      sc2 += 1400 * nnEvalPos(p2[0], p2[1], l2, b2);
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
    if (foeVisible) sc1 += 450 * nnEvalPos(p1[0], p1[1], los1 ? 1 : 0, bank1 ? 1 : 0);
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
