// Mountain C: Spawn-Cycle & Center Controller — controls 5s item spawns, maximizes 10s buff durations, engages with stacked buffs
function decide(s, m) {
  "use strict";

  // === Tunable Strategy Weights (auto-tunable via dev/tune.js) ===
  const P = /*PARAMS*/{
    "itemPower": 210,
    "itemShield": 220,
    "itemPrism": 195,
    "itemCloak": 85,
    "itemDistScale": 1.05,
    "itemDenyBonus": 95,
    "itemChaseWeight": 2.05,
    "itemPickupBonus": 500,
    "itemDistDecay": 0.30,
    "idealDist": 165,
    "idealDistAdv": 96,
    "idealDistDef": 270,
    "minSafeDist": 72,
    "closeRangePen": 5.5,
    "strafeWeight": 2.9,
    "navWeight": 1.9,
    "losReadyBonus": 52,
    "coverOnCdBonus": 60,
    "dodgeUrgent": 780000,
    "dodgeMid": 125000,
    "dodgeSoft": 26,
    "vHazWeight": 1.35,
    "lavaPen": 3000,
    "stormPenReady": 540,
    "stormPenCd": 150,
    "icePenDanger": 660,
    "icePenSafe": 170,
    "wallMarginPen": 3.1,
    "stuckPen": 38,
    "momentumWeight": 3.1,
    "fireThreshNorm": 162,
    "fireThreshBuff": 98,
    "fireThreshStale": 95,
    "cloakFireThresh": 610,
    "minShotDist": 50,
    "killModeItemScale": 0.20
  }/*END_PARAMS*/;

  const W = s.W || 960;
  const H = s.H || 540;
  const me = s.me;
  const items = s.items || [];
  const zones = s.zones || [];
  const balls = s.balls || [];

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

  // === One-time Map & Navigation Grid Initialization ===
  if (!m.init) {
    m.init = 1;
    const segs = [];
    const paths = s.paths || [];
    for (let i = 0; i < paths.length; i++) {
      const pts = paths[i].points;
      for (let j = 0; j + 1 < pts.length; j++) {
        const a = pts[j], b = pts[j + 1];
        const u = b[0] - a[0], v = b[1] - a[1];
        const len2 = u * u + v * v;
        if (len2 > 1e-6) {
          segs.push({
            ax: a[0], ay: a[1], bx: b[0], by: b[1],
            minX: min(a[0], b[0]), maxX: max(a[0], b[0]),
            minY: min(a[1], b[1]), maxY: max(a[1], b[1]),
            u, v, invLen2: 1 / len2,
            horiz: abs(v) < 1e-3,
            vert: abs(u) < 1e-3,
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

    const px = new Float32Array(GN);
    const py = new Float32Array(GN);
    const ok = new Uint8Array(GN);
    const zType = new Uint8Array(GN);
    const adj = new Uint8Array(GN);

    const segDistMin = (x, y) => {
      let best = 1e9;
      for (let i = 0; i < segs.length; i++) {
        const l = segs[i];
        let t = ((x - l.ax) * l.u + (y - l.ay) * l.v) * l.invLen2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const dx = x - l.ax - t * l.u;
        const dy = y - l.ay - t * l.v;
        const d = sqrt(dx * dx + dy * dy);
        if (d < best) best = d;
      }
      return best;
    };

    const clearTank = (x, y, margin) => {
      if (x < 16 + margin || x > W - 16 - margin || y < 16 + margin || y > H - 16 - margin) return 0;
      return segDistMin(x, y) >= 20 + margin ? 1 : 0;
    };

    const pushTank = (x, y) => {
      for (let it = 0; it < 3; it++) {
        x = clamp(x, 16.5, W - 16.5);
        y = clamp(y, 16.5, H - 16.5);
        for (let i = 0; i < segs.length; i++) {
          const l = segs[i];
          let t = ((x - l.ax) * l.u + (y - l.ay) * l.v) * l.invLen2;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const dx = x - l.ax - t * l.u;
          const dy = y - l.ay - t * l.v;
          const d = sqrt(dx * dx + dy * dy);
          if (d < 20.5) {
            if (d > 1e-5) {
              x += (dx / d) * (20.5 - d);
              y += (dy / d) * (20.5 - d);
            } else {
              x += l.vert ? 21 : 0;
              y += l.horiz ? 21 : 0;
            }
          }
        }
      }
      return [x, y];
    };

    const getZoneCode = (x, y) => {
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
          return z.type === "lava" ? 1 : z.type === "ice" ? 2 : 3;
        }
      }
      return 0;
    };

    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const idx = gy * GW + gx;
        const cx = gx * CS + CS * 0.5;
        const cy = gy * CS + CS * 0.5;
        const p = pushTank(cx, cy);
        px[idx] = p[0];
        py[idx] = p[1];
        ok[idx] = abs(p[0] - cx) < CS * 0.62 && abs(p[1] - cy) < CS * 0.62 && clearTank(p[0], p[1], -0.2) ? 1 : 0;
        zType[idx] = getZoneCode(p[0], p[1]);
      }
    }
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const idx = gy * GW + gx;
        if (!ok[idx]) continue;
        if (gx + 1 < GW && ok[idx + 1] && clearTank((px[idx] + px[idx + 1]) * 0.5, (py[idx] + py[idx + 1]) * 0.5, -0.5)) {
          adj[idx] |= 1; adj[idx + 1] |= 2;
        }
        if (gy + 1 < GH && ok[idx + GW] && clearTank((px[idx] + px[idx + GW]) * 0.5, (py[idx] + py[idx + GW]) * 0.5, -0.5)) {
          adj[idx] |= 4; adj[idx + GW] |= 8;
        }
        // 8-connected diagonals (bits 16=SE, 32=NW, 64=SW, 128=NE) for Euclidean-accurate pathfinding!
        if (gx + 1 < GW && gy + 1 < GH && ok[idx + GW + 1] && ok[idx + 1] && ok[idx + GW] &&
            clearTank((px[idx] + px[idx + GW + 1]) * 0.5, (py[idx] + py[idx + GW + 1]) * 0.5, -0.4)) {
          adj[idx] |= 16; adj[idx + GW + 1] |= 32;
        }
        if (gx > 0 && gy + 1 < GH && ok[idx + GW - 1] && ok[idx - 1] && ok[idx + GW] &&
            clearTank((px[idx] + px[idx + GW - 1]) * 0.5, (py[idx] + py[idx + GW - 1]) * 0.5, -0.4)) {
          adj[idx] |= 64; adj[idx + GW - 1] |= 128;
        }
      }
    }

    m.px = px; m.py = py; m.ok = ok; m.zType = zType; m.adj = adj;
    m.distBuf = new Int32Array(GN);
    m.meDistBuf = new Int32Array(GN);
    m.foeDistBuf = new Int32Array(GN);
    m.lastMeCell = -1; m.lastMeSh = false;
    m.lastFoeCell = -1; m.lastFoeSh = false;
    m.lastItCell = -1; m.lastItSh = false;
    m.tick = 0;
    m.stale = 0;
    m.lastHpSum = 200;
    m.ldx = 0; m.ldy = 0;
    m.side = me.x < W * 0.5 ? 1 : -1;
    m.prevItems = [];
    m.prevPicks = 0;
    m.fvx = 0; m.fvy = 0; m.foeTurn = 0;
    m.shotParity = 0;
    m.ghost = s.foe
      ? { ...s.foe, seenAt: s.t }
      : { x: W - me.x, y: me.y, vx: 0, vy: 0, hp: 100, cd: 0, lock: 0, locked: false, shield: 0, power: 0, prism: 0, cloak: 0, seenAt: 0 };
  }

  m.tick++;
  const segs = m.segs;
  const nSegs = segs.length;
  const GW = m.GW, GH = m.GH, CS = m.CS;
  const dIdx = [1, -1, GW, -GW, GW + 1, -GW - 1, GW - 1, -GW + 1];

  // === Fast Exact Physics Primitives ===
  function zoneAt(x, y) {
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z.type;
    }
    return undefined;
  }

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

  function minClearanceBullet(x, y) {
    let best = min(x - 4, 956 - x, y - 4, 536 - y);
    if (best <= 10.5) return best;
    for (let i = 0; i < nSegs; i++) {
      const l = segs[i];
      const cx = x < l.minX ? l.minX : x > l.maxX ? l.maxX : x;
      const cy = y < l.minY ? l.minY : y > l.maxY ? l.maxY : y;
      const dx = x - cx, dy = y - cy;
      const d = sqrt(dx * dx + dy * dy) - 8;
      if (d < best) {
        best = d;
        if (best <= 2.5) return best;
      }
    }
    return best;
  }

  function simTank(x, y, dx, dy, steps, foeX, foeY) {
    for (let sIdx = 0; sIdx < steps; sIdx++) {
      const k = zoneAt(x, y) === "ice" ? 0.45 : 1.5;
      let nx = x + dx * k;
      let ny = y + dy * k;
      if (nx < 16 || nx > 944) nx = x;
      if (ny < 16 || ny > 524) ny = y;
      const h = contact(nx, ny, 16);
      if (h) {
        if (h.d > 1e-6) {
          const u = h.dx / h.d;
          const v = h.dy / h.d;
          const z = (nx - x) * u + (ny - y) * v;
          nx -= u * z;
          ny -= v * z;
        }
        if (hasContact(nx, ny, 16) || nx < 16 || ny < 16 || nx > 944 || ny > 524) {
          nx = x; ny = y;
        }
      }
      if (foeX !== undefined) {
        const rx = nx - foeX, ry = ny - foeY;
        if (rx * rx + ry * ry < 1024) {
          nx = x; ny = y;
        }
      }
      x = nx; y = ny;
    }
    return [x, y];
  }

  function traceBallExact(x, y, vx, vy, bounces, left, free, maxT) {
    const out = [];
    let t = 0;
    let sx = x, sy = y, svx = vx, svy = vy, st0 = 0;
    const inv400 = 1 / 400;
    let iter = 0;

    while (t < maxT - 1e-6 && iter < 320) {
      iter++;
      const isFree = free > t + 1e-6;
      if (!isFree && (left <= 0 || bounces > 1)) break;

      const clr = minClearanceBullet(x, y);
      if (clr > 4.5) {
        let maxDist = (maxT - t) * 400;
        if (isFree) maxDist = min(maxDist, (free - t) * 400 + 2);
        else maxDist = min(maxDist, left);
        let jump = floor(min(clr - 2.1, maxDist) * 0.5) * 2;
        if (jump >= 2) {
          x += vx * jump * inv400;
          y += vy * jump * inv400;
          left -= jump;
          t += jump * inv400;
          if (!isFree && left <= 0) break;
          continue;
        }
      }

      const len = isFree ? 2 : min(2, left);
      if (!isFree && len <= 0) break;
      let nx = x + vx * len * inv400;
      let ny = y + vy * len * inv400;
      const h = contact(nx, ny, 4);
      const bx = nx < 4 || nx > 956;
      const by = ny < 4 || ny > 536;
      if (h || bx || by) {
        if (t > st0) out.push([sx, sy, svx, svy, st0, t, bounces]);
        if (!isFree && bounces >= 1) return out;
        bounces++;
        left -= 160;
        if (!isFree && left <= 0) return out;
        if (h && h.d > 1e-6) {
          const u = h.dx / h.d, v = h.dy / h.d;
          const dot = 2 * (u * vx + v * vy);
          vx -= u * dot;
          vy -= v * dot;
        }
        if (bx) vx = -vx;
        if (by) vy = -vy;
        nx = x + vx * len * inv400;
        ny = y + vy * len * inv400;
        if (hasContact(nx, ny, 4) || nx < 4 || nx > 956 || ny < 4 || ny > 536) {
          nx = x; ny = y;
        }
        sx = x; sy = y; svx = vx; svy = vy; st0 = t;
      }
      x = nx; y = ny;
      left -= len;
      t += len * inv400;
      if (free <= t + 1e-6 && (left <= 0 || bounces > 1)) break;
    }
    if (t > st0) out.push([sx, sy, svx, svy, st0, t, bounces]);
    return out;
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
    const rx = seg[0] + seg[2] * dtb - (tx + tvx * dtt);
    const ry = seg[1] + seg[3] * dtb - (ty + tvy * dtt);
    const rvx = seg[2] - tvx;
    const rvy = seg[3] - tvy;
    const rv2 = rvx * rvx + rvy * rvy;
    const dur = u1 - u0;
    const tau = rv2 > 1e-6 ? clamp(-(rx * rvx + ry * rvy) / rv2, 0, dur) : 0;
    return [hypot(rx + rvx * tau, ry + rvy * tau), u0 + tau];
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
    const gp = simTank(g.x, g.y, g.vx / 150, g.vy / 150, 10);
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
          if (pi.type === "shield") g.shield = max(g.shield, 4);
          else if (pi.type === "power") g.power = max(g.power, 4);
          else if (pi.type === "prism") g.prism = max(g.prism, 4);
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

  // === Cached Navigation Dijkstra ===
  function nearestCell(x, y) {
    const gx = clamp(floor(x / CS), 0, GW - 1);
    const gy = clamp(floor(y / CS), 0, GH - 1);
    let c = gy * GW + gx;
    if (m.ok[c]) return c;
    let best = -1, bd = 1e9;
    for (let dy = -2; dy <= 2; dy++) {
      const ny = gy + dy;
      if (ny < 0 || ny >= GH) continue;
      for (let dx = -2; dx <= 2; dx++) {
        const nx = gx + dx;
        if (nx < 0 || nx >= GW) continue;
        const u = ny * GW + nx;
        if (m.ok[u]) {
          const d = hypot(x - m.px[u], y - m.py[u]);
          if (d < bd) { bd = d; best = u; }
        }
      }
    }
    return best;
  }

  function runDijkstra(startCell, outDist, ignoreLava) {
    outDist.fill(1e8);
    if (startCell < 0 || !m.ok[startCell]) return;
    outDist[startCell] = 0;
    const heap = [startCell];
    const zType = m.zType;
    const adj = m.adj;
    while (heap.length) {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        let p = 0, n = heap.length;
        heap[0] = last;
        for (;;) {
          let l = p * 2 + 1, r = l + 1, c = p;
          if (l < n && heap[l] < heap[c]) c = l;
          if (r < n && heap[r] < heap[c]) c = r;
          if (c === p) break;
          const tmp = heap[p]; heap[p] = heap[c]; heap[c] = tmp; p = c;
        }
      }
      const u = top & 1023;
      const d = top >>> 10;
      if (d > outDist[u]) continue;
      const a = adj[u];
      for (let k = 0; k < 8; k++) {
        if (a & (1 << k)) {
          const v = u + dIdx[k];
          const z = zType[v];
          const base = k < 4 ? 10 : 14; // 1.0x cardinal, 1.4x diagonal (Euclidean!)
          const mult = z === 1 ? (ignoreLava ? 1 : 26) : z === 2 ? 3 : z === 3 ? 4 : 1;
          const nd = d + base * mult;
          if (nd < outDist[v]) {
            outDist[v] = nd;
            const val = (nd << 10) | v;
            let p = heap.length;
            heap.push(val);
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

  const meSh = me.shield > 0.6;
  const foeSh = foe.shield > 0.6;
  const meCell = nearestCell(me.x, me.y);
  const foeCell = nearestCell(foe.x, foe.y);
  if (meCell !== m.lastMeCell || meSh !== m.lastMeSh) {
    m.lastMeCell = meCell; m.lastMeSh = meSh;
    runDijkstra(meCell, m.meDistBuf, meSh);
  }
  if (foeCell !== m.lastFoeCell || foeSh !== m.lastFoeSh) {
    m.lastFoeCell = foeCell; m.lastFoeSh = foeSh;
    runDijkstra(foeCell, m.foeDistBuf, foeSh);
  }

  // === Item Race & Kill Mode ===
  const dFoe = hypot(me.x - foe.x, me.y - foe.y);
  const losNow = foeVisible && hasLOS(me.x, me.y, foe.x, foe.y);
  const killMode = foeVisible && me.power > 0.6 && me.prism > 0.6 && foe.shield <= 0.1;

  let bestItem = null;
  let bestItemScore = 0;
  let foeAboutToPick = false;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const myD = queryNav(m.meDistBuf, it.x, it.y, me.x, me.y);
    const foeD = queryNav(m.foeDistBuf, it.x, it.y, foe.x, foe.y);
    if (foeVisible && it.type !== "cloak" && foeD < 140 && foeD + 70 < myD) foeAboutToPick = true;

    let val = it.type === "power" ? P.itemPower
      : it.type === "shield" ? P.itemShield
      : it.type === "prism" ? P.itemPrism
      : P.itemCloak;

    if (it.type === "prism" && me.power > 1.2) val *= 1.4;
    if (it.type === "power" && me.prism > 1.2) val *= 1.4;
    if (it.type === "shield" && (foe.power > 0.4 || foe.prism > 0.4 || me.hp <= 40)) val *= 1.42;

    const curBuff = me[it.type] || 0;
    const foeWants = foeD < myD + 170;
    if (curBuff > 4.2 && !foeWants) val *= 0.3;
    else if (curBuff > 2.0 && !foeWants) val *= 0.62;

    const expDist = hypot(it.x - foe.x, it.y - foe.y);
    const durRatio = clamp((expDist - 32) / 788, 0, 1);
    val *= 1 + P.itemDistScale * durRatio;

    if (foeD < 360 && myD <= foeD + 38) val += P.itemDenyBonus;
    if (foeVisible && foeD + 95 < myD && myD > 110) continue;

    // In power+prism kill mode, focus on erasing the foe (only detour for close items or shield)
    if (killMode && it.type !== "shield" && myD > 140) val *= P.killModeItemScale;
    if (foeVisible && foe.hp <= (me.power ? 40 : 20) && dFoe < 240 && me.hp > 40 && myD > 110) {
      val *= 0.38;
    }

    const score = val - myD * P.itemDistDecay;
    if (score > bestItemScore) {
      bestItemScore = score;
      bestItem = it;
    }
  }

  let navTargetX = foe.x, navTargetY = foe.y;
  let chasingItem = false;
  const timeToSpawn = 5 - (s.t % 5);
  const myBuffCount = (me.shield > 0.5 ? 1 : 0) + (me.power > 0.5 ? 1 : 0) + (me.prism > 0.5 ? 1 : 0);
  const foeBuffCount = (foe.shield > 0.5 ? 1 : 0) + (foe.power > 0.5 ? 1 : 0) + (foe.prism > 0.5 ? 1 : 0);
  const stagingCenter = !bestItem && myBuffCount < 2 && (items.length === 0 || timeToSpawn < 1.8);

  if (bestItem && bestItemScore > 8) {
    chasingItem = true;
    navTargetX = bestItem.x;
    navTargetY = bestItem.y;
    const itCell = nearestCell(bestItem.x, bestItem.y);
    if (itCell !== m.lastItCell || meSh !== m.lastItSh) {
      m.lastItCell = itCell; m.lastItSh = meSh;
      runDijkstra(itCell, m.distBuf, meSh);
    }
  } else if (stagingCenter) {
    // Hold central map control on the side away from foe right before 5s spawn wave!
    chasingItem = true;
    navTargetX = foe.x < W * 0.5 ? 560 : 400;
    navTargetY = foe.y < H * 0.5 ? 310 : 230;
    const cCell = nearestCell(navTargetX, navTargetY);
    if (cCell !== m.lastItCell || meSh !== m.lastItSh) {
      m.lastItCell = cCell; m.lastItSh = meSh;
      runDijkstra(cCell, m.distBuf, meSh);
    }
  }
  const targetDistArr = chasingItem ? m.distBuf : m.foeDistBuf;

  // === Trace Active Enemy Bullets ===
  const haz = [];
  let nearSeg1 = null, nearT1 = 1e9;
  let nearSeg2 = null, nearT2 = 1e9;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.mine) continue;
    const maxTrace = b.free > 0 ? 1.35 : min(1.2, b.left / 400 + 0.05);
    const segList = traceBallExact(b.x, b.y, b.vx, b.vy, b.bounces, b.left, b.free, maxTrace);
    for (let j = 0; j < segList.length; j++) {
      const sg = segList[j];
      if (me.shield > sg[5] + 0.05) continue;
      haz.push(sg);
      const sd = segDist(sg, me.x, me.y, 0, 0, sg[4], sg[5]);
      if (sd[0] < 90) {
        if (sd[1] < nearT1) {
          nearT2 = nearT1; nearSeg2 = nearSeg1;
          nearT1 = sd[1]; nearSeg1 = sg;
        } else if (sd[1] < nearT2) {
          nearT2 = sd[1]; nearSeg2 = sg;
        }
      }
    }
  }

  const vHaz = [];
  if (foeVisible && !foe.locked && foe.cd <= 0.18 && dFoe > 55 && dFoe < 490 && losNow && me.shield <= 0.15) {
    const t0 = max(0, foe.cd);
    const a0 = atan2(me.y - foe.y, me.x - foe.x);
    const tEnd = t0 + min(1.2, dFoe / 400 + 0.2);
    vHaz.push([foe.x, foe.y, cos(a0) * 400, sin(a0) * 400, t0, tEnd, 0]);
    if (hypot(me.vx, me.vy) > 18) {
      const lt = dFoe / 400;
      const a1 = atan2(me.y + me.vy * lt - foe.y, me.x + me.vx * lt - foe.x);
      const aH = atan2(me.y + me.vy * lt * 0.5 - foe.y, me.x + me.vx * lt * 0.5 - foe.x);
      vHaz.push([foe.x, foe.y, cos(a1) * 400, sin(a1) * 400, t0, tEnd, 0]);
      vHaz.push([foe.x, foe.y, cos(aH) * 400, sin(aH) * 400, t0, tEnd, 0]);
    }
  }

  // === Movement Rollout (Exact Physics MPC) ===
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

  const weAdv = myBuffCount >= 2 || (myBuffCount > foeBuffCount && foe.shield <= 0.1) || me.shield > 1.0;
  const foeAdv = !foeAboutToPick && (foeBuffCount > myBuffCount || (foe.shield > 0.3 && me.shield <= 0));
  const idealD = foeAboutToPick ? min(150, P.idealDist) : foeAdv ? P.idealDistDef : weAdv ? P.idealDistAdv : P.idealDist;

  const strafeDir = ((floor(s.t / 2.1) + (m.side > 0 ? 0 : 1) + floor(m.stale / 20)) & 1) ? 1 : -1;
  const stx = (-(foe.y - me.y) / (dFoe || 1)) * strafeDir;
  const sty = ((foe.x - me.x) / (dFoe || 1)) * strafeDir;
  const cautious = me.hp <= (foe.power ? 40 : 20) ? 1.48 : 1.0;

  const zonePen = (x, y, cd, hasDanger) => {
    const z = zoneAt(x, y);
    if (!z) return 0;
    if (z === "lava") return me.shield > 0.35 ? 0 : -P.lavaPen;
    if (z === "storm") return -(cd < 0.35 && !chasingItem ? P.stormPenReady : P.stormPenCd);
    if (z === "ice") return -(hasDanger ? P.icePenDanger : P.icePenSafe);
    return 0;
  };

  let bestSc = -1e15;
  let bestDx = 0, bestDy = 0;
  const hasDanger = haz.length > 0 || vHaz.length > 0;
  const foeNextX = foe.x + m.fvx * 0.1;
  const foeNextY = foe.y + m.fvy * 0.1;

  for (let ci = 0; ci < cands.length; ci++) {
    const dx = cands[ci][0], dy = cands[ci][1];
    const p1 = simTank(me.x, me.y, dx, dy, 10, foeVisible ? foe.x : undefined, foeVisible ? foe.y : undefined);
    const v1x = (p1[0] - me.x) * 10, v1y = (p1[1] - me.y) * 10;
    const p2 = simTank(p1[0], p1[1], dx, dy, 10, foeVisible ? foeNextX : undefined, foeVisible ? foeNextY : undefined);
    const v2x = (p2[0] - p1[0]) * 10, v2y = (p2[1] - p1[1]) * 10;
    const p3 = simTank(p2[0], p2[1], dx, dy, 10);
    const v3x = (p3[0] - p2[0]) * 10, v3y = (p3[1] - p2[1]) * 10;
    const p4 = simTank(p3[0], p3[1], dx, dy, 10);
    const v4x = (p4[0] - p3[0]) * 10, v4y = (p4[1] - p3[1]) * 10;

    let sc = 0;

    for (let i = 0; i < haz.length; i++) {
      const sg = haz[i];
      const r1 = segDist(sg, me.x, me.y, v1x, v1y, 0, 0.1);
      if (r1[0] < 21.2 && me.shield <= r1[1] + 0.03) {
        sc -= (P.dodgeUrgent - r1[1] * 50000) * cautious;
      } else if (r1[0] < 33 && me.shield <= r1[1] + 0.05) {
        sc -= (33 - r1[0]) * (33 - r1[0]) * P.dodgeSoft * cautious;
      }

      const r2 = segDist(sg, p1[0], p1[1], v2x, v2y, 0.1, 0.2);
      if (r2[0] < 21.2 && me.shield <= r2[1] + 0.03) {
        sc -= (P.dodgeMid - r2[1] * 8000) * cautious;
      } else if (r2[0] < 34 && me.shield <= r2[1] + 0.05) {
        sc -= (34 - r2[0]) * (34 - r2[0]) * 10 * cautious;
      }

      const r3 = segDist(sg, p2[0], p2[1], v3x, v3y, 0.2, 0.3);
      if (r3[0] < 21.5 && me.shield <= r3[1] + 0.03) {
        sc -= 28000 * cautious;
      } else if (r3[0] < 30 && me.shield <= r3[1] + 0.05) {
        sc -= (30 - r3[0]) * (30 - r3[0]) * 4.5 * cautious;
      }

      // Pure moving 4-step rollout (0..0.4s), zero stationary phantom cone!
      const r4m = segDist(sg, p3[0], p3[1], v4x, v4y, 0.3, 0.4);
      if (r4m[0] < 21.6 && me.shield <= r4m[1] + 0.03) {
        sc -= 14000 * cautious;
      } else if (r4m[0] < 28 && me.shield <= r4m[1] + 0.05) {
        sc -= (28 - r4m[0]) * (28 - r4m[0]) * 2.5 * cautious;
      }
    }

    for (let i = 0; i < vHaz.length; i++) {
      const rv = segDist(vHaz[i], p1[0], p1[1], v2x, v2y, 0.1, 0.45);
      if (rv[0] < 28) sc -= (28 - rv[0]) * (28 - rv[0]) * P.vHazWeight;
    }

    sc += zonePen(p1[0], p1[1], me.cd, hasDanger) + 0.4 * zonePen(p2[0], p2[1], me.cd, hasDanger);

    const clr = min(p1[0] - 16, W - 16 - p1[0], p1[1] - 16, H - 16 - p1[1]);
    if (clr < 26) sc -= (26 - clr) * P.wallMarginPen;

    if (hypot(dx, dy) > 0.5 && hypot(p2[0] - p1[0], p2[1] - p1[1]) < 4.5) {
      sc -= P.stuckPen;
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (hypot(p1[0] - it.x, p1[1] - it.y) <= 29) sc += P.itemPickupBonus;
      else if (hypot(p2[0] - it.x, p2[1] - it.y) <= 29) sc += P.itemPickupBonus * 0.45;
    }

    const d1f = hypot(p1[0] - foe.x, p1[1] - foe.y);
    if (chasingItem) {
      sc -= queryNav(targetDistArr, p1[0], p1[1], navTargetX, navTargetY) * P.itemChaseWeight;
      if (d1f < P.minSafeDist && me.shield <= 0.2) sc -= (P.minSafeDist - d1f) * 2.5;
    } else if (!foeVisible) {
      sc -= queryNav(targetDistArr, p1[0], p1[1], foe.x, foe.y) * 1.4;
    } else {
      const los1 = hasLOS(p1[0], p1[1], foe.x, foe.y);
      if (foeAdv) {
        if (!los1) sc += 75;
        sc += min(d1f, 380) * 0.58;
        sc += ((p1[0] - me.x) * stx + (p1[1] - me.y) * sty) * 2.2;
      } else if (!los1) {
        sc -= queryNav(targetDistArr, p1[0], p1[1], foe.x, foe.y) * P.navWeight;
        if (me.cd <= 0.25 && hasLOS(p2[0], p2[1], foe.x, foe.y)) sc += P.losReadyBonus;
        else if (me.cd > 0.28 && !foe.locked && foe.cd <= 0.2 && me.shield <= 0.2) sc += P.coverOnCdBonus;
      } else {
        sc -= abs(d1f - idealD) * 0.85;
        sc += ((p1[0] - me.x) * stx + (p1[1] - me.y) * sty) * P.strafeWeight;
        if (d1f < P.minSafeDist) sc -= (P.minSafeDist - d1f) * P.closeRangePen;
        if (me.cd <= 0.2) sc += 40;
      }
    }

    sc += P.momentumWeight * (dx * m.ldx + dy * m.ldy);

    if (sc > bestSc) {
      bestSc = sc;
      bestDx = dx;
      bestDy = dy;
    }
  }

  // Emergency 2-step turn search if EVERY straight-line candidate takes a hard hit (e.g. Prism/crossfire trap)
  if (bestSc < -8000 && haz.length > 0) {
    const dirs8 = [
      [1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707],
      [-1, 0], [-0.707, -0.707], [0, -1], [0.707, -0.707], [0, 0]
    ];
    let best2Sc = bestSc;
    for (let i1 = 0; i1 < dirs8.length; i1++) {
      const d1x = dirs8[i1][0], d1y = dirs8[i1][1];
      const q1 = simTank(me.x, me.y, d1x, d1y, 10, foeVisible ? foe.x : undefined, foeVisible ? foe.y : undefined);
      const qv1x = (q1[0] - me.x) * 10, qv1y = (q1[1] - me.y) * 10;
      let sc1 = zonePen(q1[0], q1[1], me.cd, true);
      for (let h = 0; h < haz.length; h++) {
        const sg = haz[h];
        const r1 = segDist(sg, me.x, me.y, qv1x, qv1y, 0, 0.1);
        if (r1[0] < 21.2 && me.shield <= r1[1] + 0.03) sc1 -= (P.dodgeUrgent - r1[1] * 50000) * cautious;
        else if (r1[0] < 33 && me.shield <= r1[1] + 0.05) sc1 -= (33 - r1[0]) * (33 - r1[0]) * P.dodgeSoft * cautious;
      }
      if (sc1 < best2Sc) continue;
      for (let i2 = 0; i2 < dirs8.length; i2++) {
        const d2x = dirs8[i2][0], d2y = dirs8[i2][1];
        const q2 = simTank(q1[0], q1[1], d2x, d2y, 10, foeVisible ? foeNextX : undefined, foeVisible ? foeNextY : undefined);
        const qv2x = (q2[0] - q1[0]) * 10, qv2y = (q2[1] - q1[1]) * 10;
        const q3 = simTank(q2[0], q2[1], d2x, d2y, 10);
        const qv3x = (q3[0] - q2[0]) * 10, qv3y = (q3[1] - q2[1]) * 10;
        let sc2 = sc1 + 0.4 * zonePen(q2[0], q2[1], me.cd, true);
        for (let h = 0; h < haz.length; h++) {
          const sg = haz[h];
          const r2 = segDist(sg, q1[0], q1[1], qv2x, qv2y, 0.1, 0.2);
          if (r2[0] < 21.2 && me.shield <= r2[1] + 0.03) sc2 -= (P.dodgeMid - r2[1] * 8000) * cautious;
          else if (r2[0] < 34 && me.shield <= r2[1] + 0.05) sc2 -= (34 - r2[0]) * (34 - r2[0]) * 10 * cautious;
          const r3 = segDist(sg, q2[0], q2[1], qv3x, qv3y, 0.2, 0.3);
          if (r3[0] < 21.5 && me.shield <= r3[1] + 0.03) sc2 -= 28000 * cautious;
          else if (r3[0] < 30 && me.shield <= r3[1] + 0.05) sc2 -= (30 - r3[0]) * (30 - r3[0]) * 4.5 * cautious;
        }
        if (sc2 > best2Sc) {
          best2Sc = sc2;
          bestDx = d1x;
          bestDy = d1y;
        }
      }
    }
  }
  const ml = hypot(bestDx, bestDy);
  if (ml > 1) { bestDx /= ml; bestDy /= ml; }
  m.ldx = bestDx;
  m.ldy = bestDy;

  // === Aiming & Firing Module ===
  let bestAng = atan2(foe.y - me.y, foe.x - me.x);
  let fire = false;

  if (!me.locked && me.cd <= 0.001 && foeVisible) {
    const myDmg = me.power > 0 ? 40 : 20;
    const isPrism = me.prism > 0;
    const freeTime = isPrism ? me.prism : 0;
    const foeOnIce = zoneAt(foe.x, foe.y) === "ice";

    // Pincer escape-lane detection when rapid-firing (power)
    let pincerPts = null;
    if (me.power > 0) {
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (!b.mine) continue;
        const rx = foe.x - b.x, ry = foe.y - b.y;
        const bd = hypot(rx, ry);
        if (bd > 22 && bd < 240 && (rx * b.vx + ry * b.vy) / (bd * 400) > 0.75) {
          const px = -b.vy / 400, py = b.vx / 400;
          pincerPts = [
            [clamp(foe.x + px * 30, 20, W - 20), clamp(foe.y + py * 30, 20, H - 20)],
            [clamp(foe.x - px * 30, 20, W - 20), clamp(foe.y - py * 30, 20, H - 20)],
          ];
          break;
        }
      }
    }

    const predFoe = (t) => {
      const et = min(t, 0.55) + max(0, t - 0.55) * 0.15;
      const spd = hypot(m.fvx, m.fvy);
      if (spd < 5) return [foe.x, foe.y];
      const steps = max(1, Math.round(et * 100));
      const baseSpd = foeOnIce ? 45 : 150;
      const ux = clamp(m.fvx / baseSpd, -1, 1);
      const uy = clamp(m.fvy / baseSpd, -1, 1);
      return simTank(foe.x, foe.y, ux, uy, min(steps, 60));
    };

    const hitProb = 0.05 + 0.95 * clamp((dFoe - 32) / 32, 0, 1) ** 3;
    let sBest = -1e9;
    let missBest = 1e9;
    let missAng = bestAng;

    const scoreSingleRay = (ang) => {
      const segList = traceBallExact(me.x, me.y, cos(ang) * 400, sin(ang) * 400, 0, 480, freeTime, isPrism ? 1.65 : 1.25);
      let bestRaySc = -1e9;
      let minMiss = 1e9;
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
        if (foe.shield > r1[1] + 0.04) continue;

        const rHalf = segDist(sg, foe.x, foe.y, evx * 0.5, evy * 0.5, sg[4], sg[5]);
        const osc = clamp(m.foeTurn * 1.4, 0, 0.5);
        const wFull = foeOnIce ? 0.36 : (0.56 - osc * 0.35);
        const wHalf = 0.28 + osc * 0.22;
        const wStat = 1.0 - wFull - wHalf;
        const hv = (d, w) => d < 19.6 ? w * (1 - d * 0.015) : d < 27 ? w * 0.30 * (1 - (d - 19.6) / 7.4) : 0;
        const hpBlend = hv(r1[0], wFull) + hv(rHalf[0], wHalf) + hv(r0[0], wStat);
        if (hpBlend > 0.08) {
          let v = hpBlend * 1060 - r1[1] * 255 - sg[6] * 70;
          if (foeOnIce) v += 95;
          if (foe.hp <= myDmg) v += 170;
          v *= hitProb;
          if (v > bestRaySc) bestRaySc = v;
          if (r1[0] < 19.6) break;
        } else if (r1[0] < 32 && r1[1] < 0.95) {
          let v = (280 - r1[0] * 6.5 - r1[1] * 80 - sg[6] * 45) * hitProb;
          if (v > bestRaySc) bestRaySc = v;
        }

        if (pincerPts && r1[1] < 0.8) {
          const p0 = segDist(sg, pincerPts[0][0], pincerPts[0][1], 0, 0, sg[4], sg[5]);
          const p1 = segDist(sg, pincerPts[1][0], pincerPts[1][1], 0, 0, sg[4], sg[5]);
          if (min(p0[0], p1[0]) < 19) {
            const pv = (360 - r1[1] * 120 - sg[6] * 45) * hitProb;
            if (pv > bestRaySc) bestRaySc = pv;
          }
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

    // 1. Direct & led shots
    testShot(bestAng);
    let lt = dFoe / 400;
    for (let k = 0; k < 2; k++) {
      const pf = predFoe(lt);
      lt = hypot(pf[0] - me.x, pf[1] - me.y) / 400;
    }
    const pfL = predFoe(lt);
    const aLead = atan2(pfL[1] - me.y, pfL[0] - me.x);
    testShot(aLead);
    testShot(aLead + 0.035);
    testShot(aLead - 0.035);
    testShot(atan2((pfL[1] + foe.y) * 0.5 - me.y, (pfL[0] + foe.x) * 0.5 - me.x));
    if (pincerPts) {
      testShot(atan2(pincerPts[0][1] - me.y, pincerPts[0][0] - me.x));
      testShot(atan2(pincerPts[1][1] - me.y, pincerPts[1][0] - me.x));
    }

    // 2. Item-intercept aim
    const fSpd = hypot(m.fvx, m.fvy);
    if (fSpd > 30) {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const ix = it.x - foe.x, iy = it.y - foe.y;
        const id = hypot(ix, iy);
        if (id > 25 && id < 200 && (ix * m.fvx + iy * m.fvy) / (id * fSpd) > 0.65) {
          testShot(atan2(it.y - me.y, it.x - me.x));
        }
      }
    }

    // 3. Exact 1-bounce bank shots
    const tryRef = (isX, linePos) => {
      const rx = isX ? 2 * linePos - foe.x : foe.x;
      const ry = isX ? foe.y : 2 * linePos - foe.y;
      const ft = hypot(rx - me.x, ry - me.y) / 400;
      if (!isPrism && ft > 0.82) return;
      const pf = predFoe(ft);
      const tx = isX ? 2 * linePos - pf[0] : pf[0];
      const ty = isX ? pf[1] : 2 * linePos - pf[1];
      testShot(atan2(ty - me.y, tx - me.x));
    };

    tryRef(1, 4);
    tryRef(1, W - 4);
    tryRef(0, 4);
    tryRef(0, H - 4);

    for (let i = 0; i < nSegs; i++) {
      const l = segs[i];
      if (l.vert) {
        if (me.x < l.ax - 8 && foe.x < l.ax - 8) tryRef(1, l.ax - 8);
        if (me.x > l.ax + 8 && foe.x > l.ax + 8) tryRef(1, l.ax + 8);
      } else if (l.horiz) {
        if (me.y < l.ay - 8 && foe.y < l.ay - 8) tryRef(0, l.ay - 8);
        if (me.y > l.ay + 8 && foe.y > l.ay + 8) tryRef(0, l.ay + 8);
      }
    }

    // 4. Full fallback coarse sweep + refinement
    if (sBest < 550) {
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

    // 5. Firing discipline
    let thresh = (me.power > 0 || isPrism) ? P.fireThreshBuff : P.fireThreshNorm;
    if (m.stale > 28) thresh = min(thresh, P.fireThreshStale);
    if (me.cloak > 0.6) {
      thresh = foe.hp <= myDmg ? 440 : P.cloakFireThresh;
    }

    const closeOk = dFoe >= P.minShotDist || isPrism || me.power > 0 || foe.hp <= myDmg;
    // Prism spam v2: only flood when prism has >=2.5s left, foe isn't shielded, AND we have no direct LOS
    // (so we never waste a direct-duel cooldown), aiming at the closest multi-bounce path (missAng)!
    if (isPrism && me.prism >= 2.5 && !losNow && foe.shield <= 0.4 && me.cloak <= 0.2 && missBest < 140) {
      if (sBest <= thresh) bestAng = missAng;
      fire = true;
    } else {
      fire = sBest > thresh && closeOk;
    }
    // Aim Mixup: add slight deterministic shot-parity variation at medium-long range (>130px)
    // so smart dodgers can't predict the exact same shot angle every turn!
    if (fire && dFoe > 130 && !isPrism && sBest > thresh + 40 && foe.hp > myDmg) {
      const slot = m.shotParity % 3;
      if (slot === 1) bestAng += 0.042;
      else if (slot === 2) bestAng -= 0.042;
    }
    if (fire) m.shotParity++;
  }

  return { dx: bestDx, dy: bestDy, angle: bestAng, fire };
}
