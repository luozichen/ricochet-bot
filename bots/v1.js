// Ricochet Arena Bot — Exact-Physics Tactical Engine
// Standalone, deterministic, zero external dependencies.
function decide(s, m) {
  "use strict";

  // === Tunable Strategy Weights (for SPSA / Evolutionary Tuning) ===
  const P = {
    // Item base priorities
    itemPower: 145,
    itemShield: 140,
    itemPrism: 130,
    itemCloak: 95,
    itemDistScale: 0.55,      // bonus for longer buff duration when far from foe
    itemDenyBonus: 55,        // bonus for denying a buff foe is racing for
    itemChaseWeight: 2.35,    // nav distance weight when chasing an item
    itemPickupBonus: 420,     // immediate pickup reward in rollout
    // Combat positioning
    idealDist: 195,
    idealDistAdv: 155,        // when we have power/shield/hp advantage
    idealDistDef: 270,        // when foe has shield/power/prism and we don't
    minSafeDist: 72,          // stay outside 64px close-range miss penalty
    closeRangePen: 4.5,
    strafeWeight: 2.8,
    navWeight: 1.85,
    losReadyBonus: 48,
    coverOnCdBonus: 44,
    // Dodging
    dodgeUrgent: 700000,
    dodgeMid: 110000,
    dodgeSoft: 24,
    vHazWeight: 1.15,
    // Terrain
    lavaPen: 2800,
    stormPenReady: 520,
    stormPenCd: 150,
    icePenDanger: 620,
    icePenSafe: 170,
    wallMarginPen: 2.8,
    stuckPen: 35,
    momentumWeight: 3.5,
    // Firing
    fireThreshNorm: 240,
    fireThreshBuff: 150,
    fireThreshStale: 120,
    cloakFireThresh: 680,
    minShotDist: 50,
  };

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
    // Extract exact wall segments from s.paths (matches engine.js 100%)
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
            u, v, invLen2: 1 / len2,
            horiz: abs(v) < 1e-3,
            vert: abs(u) < 1e-3,
          });
        }
      }
    }
    m.segs = segs;

    // Build 32x18 navigation grid (cell size 30px)
    const CS = 30;
    const GW = Math.ceil(W / CS);
    const GH = Math.ceil(H / CS);
    const GN = GW * GH;
    m.CS = CS; m.GW = GW; m.GH = GH; m.GN = GN;

    const px = new Float32Array(GN);
    const py = new Float32Array(GN);
    const ok = new Uint8Array(GN);
    const zType = new Uint8Array(GN); // 0=none, 1=lava, 2=ice, 3=storm
    const adj = new Uint8Array(GN);   // bitmask: 1=E, 2=W, 4=S, 8=N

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
      }
    }

    m.px = px; m.py = py; m.ok = ok; m.zType = zType; m.adj = adj;
    m.distBuf = new Int32Array(GN);
    m.meDistBuf = new Int32Array(GN);
    m.foeDistBuf = new Int32Array(GN);
    m.tick = 0;
    m.stale = 0;
    m.lastHpSum = 200;
    m.ldx = 0; m.ldy = 0;
    m.side = me.x < W * 0.5 ? 1 : -1;
    m.prevItems = [];
    m.prevPicks = 0;
    m.fvx = 0; m.fvy = 0;
    m.ghost = s.foe ? { ...s.foe, seenAt: s.t } : { x: W - me.x, y: me.y, vx: 0, vy: 0, hp: 100, cd: 0, lock: 0, locked: false, shield: 0, power: 0, prism: 0, cloak: 0, seenAt: 0 };
  }

  m.tick++;
  const segs = m.segs;
  const GW = m.GW, GH = m.GH, GN = m.GN, CS = m.CS;
  const dIdx = [1, -1, GW, -GW];

  // === Exact Engine Physics Primitives ===
  function zoneAt(x, y) {
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z.type;
    }
    return undefined;
  }

  function contact(x, y, r) {
    let bestD = r + 4;
    let bestDx = 0, bestDy = 0, hit = false;
    for (let i = 0; i < segs.length; i++) {
      const l = segs[i];
      let t = ((x - l.ax) * l.u + (y - l.ay) * l.v) * l.invLen2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const dx = x - l.ax - t * l.u;
      const dy = y - l.ay - t * l.v;
      const d = sqrt(dx * dx + dy * dy);
      if (d < bestD) {
        bestD = d; bestDx = dx; bestDy = dy; hit = true;
      }
    }
    return hit ? { dx: bestDx, dy: bestDy, d: bestD } : null;
  }

  function hasContact(x, y, r) {
    const lim2 = (r + 4) * (r + 4);
    for (let i = 0; i < segs.length; i++) {
      const l = segs[i];
      let t = ((x - l.ax) * l.u + (y - l.ay) * l.v) * l.invLen2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const dx = x - l.ax - t * l.u;
      const dy = y - l.ay - t * l.v;
      if (dx * dx + dy * dy < lim2) return true;
    }
    return false;
  }

  // Exact substep tank movement (matches engine.js move() 100%)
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

  // Exact bullet ray-march / segment trace (matches engine.js fly())
  // Returns array of straight segments: [x0, y0, vx, vy, t0, t1, bounces]
  function traceBallExact(x, y, vx, vy, bounces, left, free, maxT) {
    const out = [];
    let t = 0;
    let sx = x, sy = y, svx = vx, svy = vy, st0 = 0;
    const maxSteps = floor(maxT * 100);
    for (let step = 0; step < maxSteps; step++) {
      const isFree = free > t + 1e-6;
      for (let sub = 0; sub < 2; sub++) {
        const len = isFree ? 2 : min(2, left);
        if (!isFree && len <= 0) {
          if (t > st0) out.push([sx, sy, svx, svy, st0, t, bounces]);
          return out;
        }
        let nx = x + (vx * len) / 400;
        let ny = y + (vy * len) / 400;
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
          nx = x + (vx * len) / 400;
          ny = y + (vy * len) / 400;
          if (hasContact(nx, ny, 4) || nx < 4 || nx > 956 || ny < 4 || ny > 536) {
            nx = x; ny = y;
          }
          sx = x; sy = y; svx = vx; svy = vy; st0 = t;
        }
        x = nx; y = ny;
        left -= len;
        t += len / 400;
        if (!isFree && left <= 0) {
          out.push([sx, sy, svx, svy, st0, t, bounces]);
          return out;
        }
      }
      // Check post-substep prism expiry (matches engine.js line 279)
      if (free <= t + 1e-6 && (left <= 0 || bounces > 1)) {
        out.push([sx, sy, svx, svy, st0, t, bounces]);
        return out;
      }
    }
    if (t > st0) out.push([sx, sy, svx, svy, st0, t, bounces]);
    return out;
  }

  // Fast LOS check for bullets (radius 4 -> wall clearance 8)
  function hasLOS(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const dist = hypot(dx, dy);
    if (dist < 1) return true;
    const steps = Math.ceil(dist / 8);
    const ix = dx / steps, iy = dy / steps;
    for (let i = 1; i < steps; i++) {
      if (hasContact(x1 + ix * i, y1 + iy * i, 4)) return false;
    }
    return true;
  }

  // Continuous closest approach between a bullet segment and a moving tank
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
    m.fvx = 0.55 * m.fvx + 0.45 * s.foe.vx;
    m.fvy = 0.55 * m.fvy + 0.45 * s.foe.vy;
    m.ghost = { ...s.foe, seenAt: s.t };
  } else {
    // Propagate ghost forward
    const g = m.ghost;
    g.vx *= 0.9;
    g.vy *= 0.9;
    const gp = simTank(g.x, g.y, g.vx / 150, g.vy / 150, 10);
    g.x = gp[0]; g.y = gp[1];
    g.cd = max(0, g.cd - 0.1);
    g.shield = max(0, g.shield - 0.1);
    g.power = max(0, g.power - 0.1);
    g.prism = max(0, g.prism - 0.1);
    g.cloak = max(0, g.cloak - 0.1);

    // Check if an item disappeared and I didn't pick it up -> cloaked foe grabbed it!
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

  // === Navigation Dijkstra Helper ===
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
      for (let k = 0; k < 4; k++) {
        if (a & (1 << k)) {
          const v = u + dIdx[k];
          const z = zType[v];
          const cost = z === 1 ? (ignoreLava ? 1 : 26) : z === 2 ? 3 : z === 3 ? 4 : 1;
          const nd = d + cost;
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
      best = distArr[c] * CS + hypot(x - m.px[c], y - m.py[c]);
      const a = m.adj[c];
      for (let k = 0; k < 4; k++) {
        if (a & (1 << k)) {
          const u = c + dIdx[k];
          if (distArr[u] < 1e7) {
            const d = distArr[u] * CS + hypot(x - m.px[u], y - m.py[u]);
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
            const d = distArr[u] * CS + hypot(x - m.px[u], y - m.py[u]);
            if (d < best) best = d;
          }
        }
      }
    }
    return best < 1e7 ? best : hypot(x - fallbackX, y - fallbackY);
  }

  // Compute Dijkstra from me and from foe (for accurate item race evaluation!)
  const meCell = nearestCell(me.x, me.y);
  const foeCell = nearestCell(foe.x, foe.y);
  runDijkstra(meCell, m.meDistBuf, me.shield > 0.6);
  runDijkstra(foeCell, m.foeDistBuf, foe.shield > 0.6);

  // === Item Race & Target Selection ===
  const dFoe = hypot(me.x - foe.x, me.y - foe.y);
  const losNow = foeVisible && hasLOS(me.x, me.y, foe.x, foe.y);

  let bestItem = null;
  let bestItemScore = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const myD = queryNav(m.meDistBuf, it.x, it.y, me.x, me.y);
    const foeD = queryNav(m.foeDistBuf, it.x, it.y, foe.x, foe.y);

    // Base value per buff type
    let val = it.type === "power" ? P.itemPower
      : it.type === "shield" ? P.itemShield
      : it.type === "prism" ? P.itemPrism
      : P.itemCloak;

    // Combo synergy: power + prism or shield + power is game-winning
    if (it.type === "prism" && me.power > 1.5) val *= 1.35;
    if (it.type === "power" && me.prism > 1.5) val *= 1.35;
    if (it.type === "shield" && (foe.power > 0.5 || foe.prism > 0.5 || me.hp <= 40)) val *= 1.35;

    // Diminishing return if we already have plenty of this buff (unless denying foe!)
    const curBuff = me[it.type] || 0;
    const foeWants = foeD < myD + 160;
    if (curBuff > 4.0 && !foeWants) val *= 0.35;
    else if (curBuff > 2.0 && !foeWants) val *= 0.65;

    // Distance-scaled buff duration bonus (3s near -> 10s far)
    const expDist = hypot(it.x - foe.x, it.y - foe.y);
    const durRatio = clamp((expDist - 32) / 788, 0, 1);
    val *= 1 + P.itemDistScale * durRatio;

    // Denial bonus if foe is reasonably close and we can beat them there
    if (foeD < 340 && myD <= foeD + 35) val += P.itemDenyBonus;

    // Don't chase an item foe is guaranteed to reach way before us
    if (foeVisible && foeD + 95 < myD && myD > 110) continue;

    // Don't chase far items if foe is 1-shot and right in front of us (unless we're low HP)
    if (foeVisible && foe.hp <= (me.power ? 40 : 20) && dFoe < 240 && me.hp > 40 && myD > 110) {
      val *= 0.4;
    }

    const score = val - myD * 0.36;
    if (score > bestItemScore) {
      bestItemScore = score;
      bestItem = it;
    }
  }

  // Decide primary navigation goal: bestItem or foe
  let navTargetX = foe.x, navTargetY = foe.y;
  let chasingItem = false;
  if (bestItem && bestItemScore > 12) {
    chasingItem = true;
    navTargetX = bestItem.x;
    navTargetY = bestItem.y;
    const itCell = nearestCell(bestItem.x, bestItem.y);
    runDijkstra(itCell, m.distBuf, me.shield > 0.6);
  }
  const targetDistArr = chasingItem ? m.distBuf : m.foeDistBuf;

  // === Trace Active Enemy Bullets (Own bullets NEVER self-damage!) ===
  const haz = [];
  let nearSeg = null, nearT = 1e9;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.mine) continue;
    // Only trace up to 1.4s ahead (or less if normal bullet is nearly dead)
    const segList = traceBallExact(b.x, b.y, b.vx, b.vy, b.bounces, b.left, b.free, 1.4);
    for (let j = 0; j < segList.length; j++) {
      const sg = segList[j];
      // Skip bullet segments that arrive while we are safely shielded
      if (me.shield > sg[5] + 0.05) continue;
      haz.push(sg);
      const sd = segDist(sg, me.x, me.y, 0, 0, sg[4], sg[5]);
      if (sd[0] < 85 && sd[1] < nearT) {
        nearT = sd[1];
        nearSeg = sg;
      }
    }
  }

  // Virtual threat rays: if enemy is visible, not locked, about to fire, and has LOS
  const vHaz = [];
  if (foeVisible && !foe.locked && foe.cd <= 0.18 && dFoe > 55 && dFoe < 490 && losNow && me.shield <= 0.15) {
    const t0 = max(0, foe.cd);
    const a0 = atan2(me.y - foe.y, me.x - foe.x);
    vHaz.push([foe.x, foe.y, cos(a0) * 400, sin(a0) * 400, t0, t0 + min(1.2, dFoe / 400 + 0.2), 0]);
    if (hypot(me.vx, me.vy) > 18) {
      const lt = dFoe / 400;
      const a1 = atan2(me.y + me.vy * lt - foe.y, me.x + me.vx * lt - foe.x);
      vHaz.push([foe.x, foe.y, cos(a1) * 400, sin(a1) * 400, t0, t0 + min(1.2, dFoe / 400 + 0.2), 0]);
    }
  }

  // === Movement Rollout (Exact Physics MPC) ===
  const cands = [[0, 0]];
  for (let k = 0; k < 16; k++) {
    const a = (k * TAU) / 16;
    cands.push([cos(a), sin(a)]);
  }
  if (nearSeg) {
    const sl = hypot(nearSeg[2], nearSeg[3]) || 1;
    const nx = -nearSeg[3] / sl, ny = nearSeg[2] / sl;
    cands.push([nx, ny], [-nx, -ny]);
  }
  // Also add direct vector to navTarget
  const toGoalAng = atan2(navTargetY - me.y, navTargetX - me.x);
  cands.push([cos(toGoalAng), sin(toGoalAng)]);

  // Combat stance
  const weAdv = me.shield > 0.6 || (me.power > 0.4 && foe.power <= 0) || (me.prism > 0.4 && foe.prism <= 0 && foe.shield <= 0);
  const foeAdv = (foe.shield > 0.4 && me.shield <= 0) || ((foe.power > 0.4 || foe.prism > 0.4) && me.shield <= 0 && me.power <= 0 && me.prism <= 0);
  const idealD = foeAdv ? P.idealDistDef : weAdv ? P.idealDistAdv : P.idealDist;

  const strafeDir = ((floor(s.t / 2.2) + (m.side > 0 ? 0 : 1) + floor(m.stale / 22)) & 1) ? 1 : -1;
  const stx = (-(foe.y - me.y) / (dFoe || 1)) * strafeDir;
  const sty = ((foe.x - me.x) / (dFoe || 1)) * strafeDir;
  const cautious = me.hp <= (foe.power ? 40 : 20) ? 1.45 : 1.0;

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
    // Simulate 3 exact 0.1s steps (0..0.1, 0.1..0.2, 0.2..0.3)
    const p1 = simTank(me.x, me.y, dx, dy, 10, foeVisible ? foe.x : undefined, foeVisible ? foe.y : undefined);
    const v1x = (p1[0] - me.x) * 10, v1y = (p1[1] - me.y) * 10;
    const p2 = simTank(p1[0], p1[1], dx, dy, 10, foeVisible ? foeNextX : undefined, foeVisible ? foeNextY : undefined);
    const v2x = (p2[0] - p1[0]) * 10, v2y = (p2[1] - p1[1]) * 10;
    const p3 = simTank(p2[0], p2[1], dx, dy, 10);
    const v3x = (p3[0] - p2[0]) * 10, v3y = (p3[1] - p2[1]) * 10;

    let sc = 0;

    // 1. Bullet dodging (exact continuous collision check)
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
        sc -= 26000 * cautious;
      }

      const r4 = segDist(sg, p3[0], p3[1], 0, 0, 0.3, 1.35);
      if (r4[0] < 23 && r4[1] < 0.75 && me.shield <= r4[1] + 0.05) {
        sc -= (5000 / (r4[1] + 0.1)) * cautious;
      } else {
        const sf = 24 + max(0, r4[1] - 0.3) * 55;
        if (r4[0] < sf && me.shield <= r4[1] + 0.05) {
          sc -= (((sf - r4[0]) * (sf - r4[0]) * 1.3) / (r4[1] + 0.18)) * cautious;
        }
      }
    }

    // 2. Virtual enemy shot dodging
    for (let i = 0; i < vHaz.length; i++) {
      const rv = segDist(vHaz[i], p2[0], p2[1], 0, 0, 0, 1.2);
      if (rv[0] < 30) sc -= (30 - rv[0]) * (30 - rv[0]) * P.vHazWeight;
    }

    // 3. Terrain hazards
    sc += zonePen(p1[0], p1[1], me.cd, hasDanger) + 0.4 * zonePen(p2[0], p2[1], me.cd, hasDanger);

    // 4. Arena border clearance (avoid getting cornered)
    const clr = min(p1[0] - 16, W - 16 - p1[0], p1[1] - 16, H - 16 - p1[1]);
    if (clr < 26) sc -= (26 - clr) * P.wallMarginPen;

    // 5. Anti-stuck penalty
    if (hypot(dx, dy) > 0.5 && hypot(p2[0] - p1[0], p2[1] - p1[1]) < 4.5) {
      sc -= P.stuckPen;
    }

    // 6. Immediate item pickup bonus (any item on map!)
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (hypot(p1[0] - it.x, p1[1] - it.y) <= 29) sc += P.itemPickupBonus;
      else if (hypot(p2[0] - it.x, p2[1] - it.y) <= 29) sc += P.itemPickupBonus * 0.45;
    }

    // 7. Navigation / Combat Positioning
    const d1f = hypot(p1[0] - foe.x, p1[1] - foe.y);
    if (chasingItem) {
      sc -= queryNav(targetDistArr, p1[0], p1[1], navTargetX, navTargetY) * P.itemChaseWeight;
      if (d1f < P.minSafeDist && me.shield <= 0.2) sc -= (P.minSafeDist - d1f) * 2.5;
    } else if (!foeVisible) {
      // Hunt ghost / patrol center
      sc -= queryNav(targetDistArr, p1[0], p1[1], foe.x, foe.y) * 1.4;
    } else {
      const los1 = hasLOS(p1[0], p1[1], foe.x, foe.y);
      if (foeAdv) {
        // Kite and break LOS while foe's shield/power is active
        if (!los1) sc += 70;
        sc += min(d1f, 380) * 0.55;
        sc += ((p1[0] - me.x) * stx + (p1[1] - me.y) * sty) * 2.2;
      } else if (!los1) {
        sc -= queryNav(targetDistArr, p1[0], p1[1], foe.x, foe.y) * P.navWeight;
        if (me.cd <= 0.25 && hasLOS(p2[0], p2[1], foe.x, foe.y)) sc += P.losReadyBonus;
        else if (me.cd > 0.28 && !foe.locked && foe.cd <= 0.2) sc += P.coverOnCdBonus;
      } else {
        sc -= abs(d1f - idealD) * 0.85;
        sc += ((p1[0] - me.x) * stx + (p1[1] - me.y) * sty) * P.strafeWeight;
        if (d1f < P.minSafeDist) sc -= (P.minSafeDist - d1f) * P.closeRangePen;
        if (me.cd <= 0.2) sc += 38;
      }
    }

    // Smoothness / momentum
    sc += P.momentumWeight * (dx * m.ldx + dy * m.ldy);

    if (sc > bestSc) {
      bestSc = sc;
      bestDx = dx;
      bestDy = dy;
    }
  }

  const ml = hypot(bestDx, bestDy);
  if (ml > 1) { bestDx /= ml; bestDy /= ml; }
  m.ldx = bestDx;
  m.ldy = bestDy;

  // === Aiming & Firing Module (Exact Ballistics + Bank Shots + Prism) ===
  let bestAng = atan2(foe.y - me.y, foe.x - me.x);
  let fire = false;

  if (!me.locked && me.cd <= 0.001 && foeVisible) {
    const myDmg = me.power > 0 ? 40 : 20;
    const isPrism = me.prism > 0;
    const freeTime = isPrism ? me.prism : 0;
    const foeOnIce = zoneAt(foe.x, foe.y) === "ice";

    // Predict foe position at time t using exact tank physics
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

    // Close-range accuracy factor (matches engine.js chance())
    const hitProb = 0.05 + 0.95 * clamp((dFoe - 32) / 32, 0, 1) ** 3;

    let sBest = -1e9;
    let missBest = 1e9;
    let missAng = bestAng;

    const scoreSingleRay = (ang) => {
      const segList = traceBallExact(me.x, me.y, cos(ang) * 400, sin(ang) * 400, 0, 480, freeTime, isPrism ? 1.8 : 1.25);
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

        // Shield check: if bullet arrives while foe is shielded, 0 damage!
        if (foe.shield > r1[1] + 0.04) continue;

        if (r1[0] < 19.6) {
          let v = 1000 - r1[1] * 260 - sg[6] * 70 - r1[0] * 11;
          if (r0[0] < 22) v += 95; // hits even if foe stops!
          if (foeOnIce) v += 90;
          if (foe.hp <= myDmg) v += 160; // lethal!
          v *= hitProb;
          if (v > bestRaySc) bestRaySc = v;
          break;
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
        // Evaluate all 3 prism rays; take best + partial bonus for spread coverage
        const c = scoreSingleRay(ang);
        const l = scoreSingleRay(ang - 0.24);
        const r = scoreSingleRay(ang + 0.24);
        sc = max(c[0], l[0], r[0]) + 0.18 * max(0, min(c[0], max(l[0], r[0])));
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
    // Half-lead (catches juking opponents!)
    testShot(atan2((pfL[1] + foe.y) * 0.5 - me.y, (pfL[0] + foe.x) * 0.5 - me.x));

    // 2. Exact 1-bounce bank shots off arena borders and wall segments
    const tryRef = (isX, linePos) => {
      const rx = isX ? 2 * linePos - foe.x : foe.x;
      const ry = isX ? foe.y : 2 * linePos - foe.y;
      const ft = hypot(rx - me.x, ry - me.y) / 400;
      if (!isPrism && ft > 0.82) return; // 480 - 160 = 320px budget -> 0.8s
      const pf = predFoe(ft);
      const tx = isX ? 2 * linePos - pf[0] : pf[0];
      const ty = isX ? pf[1] : 2 * linePos - pf[1];
      testShot(atan2(ty - me.y, tx - me.x));
    };

    tryRef(1, 4);
    tryRef(1, W - 4);
    tryRef(0, 4);
    tryRef(0, H - 4);

    for (let i = 0; i < segs.length; i++) {
      const l = segs[i];
      if (l.vert) {
        if (me.x < l.ax - 8 && foe.x < l.ax - 8) tryRef(1, l.ax - 8);
        if (me.x > l.ax + 8 && foe.x > l.ax + 8) tryRef(1, l.ax + 8);
      } else if (l.horiz) {
        if (me.y < l.ay - 8 && foe.y < l.ay - 8) tryRef(0, l.ay - 8);
        if (me.y > l.ay + 8 && foe.y > l.ay + 8) tryRef(0, l.ay + 8);
      }
    }

    // 3. Fallback coarse sweep + local refinement if no strong shot yet
    if (sBest < 550) {
      const off = (m.tick % 3) * 0.33;
      const N = isPrism ? 18 : 24;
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

    // 4. Firing discipline (cloak, close-range, buffs)
    let thresh = (me.power > 0 || isPrism) ? P.fireThreshBuff : P.fireThreshNorm;
    if (m.stale > 28) thresh = min(thresh, P.fireThreshStale);
    if (me.cloak > 0.6) {
      // Only break cloak for lethal or super clean shot!
      thresh = foe.hp <= myDmg ? 450 : P.cloakFireThresh;
    }

    const closeOk = dFoe >= P.minShotDist || isPrism || me.power > 0 || foe.hp <= myDmg;
    fire = sBest > thresh && closeOk;
  }

  return { dx: bestDx, dy: bestDy, angle: bestAng, fire };
}
