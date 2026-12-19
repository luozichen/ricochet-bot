"use strict";
// Multi-worker NNUE-2.0 (42-feature) training data generator.
// Adds 10 high-signal features over NNUE-1.0:
//   navFoe (wall-aware Dijkstra), itemRaceDelta, closingDot, gameTime,
//   myElemAmmo, foeElemAmmo, myUltStorm, myCloak, foeCloak, incomingHazCount.
// Output: binary Float32 file with 44 floats per row: [gameId, outcome, f0..f41]
const fs = require("node:fs");
const path = require("node:path");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

const ROW_FLOATS = 44; // [gameId, outcome, f0..f41]

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
function touchesZone(x, y, z) {
  if (z.poly) {
    if (x < z.x - 16 || x > z.x + z.w + 16 || y < z.y - 16 || y > z.y + z.h + 16) return false;
    return pointInPoly(x, y, z.poly);
  }
  return x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
}
function buildMapNav(map) {
  const W = map.W || 960, H = map.H || 540;
  const segs = [];
  const paths = map.paths || [];
  for (let i = 0; i < paths.length; i++) {
    const pts = paths[i].points || [];
    for (let j = 1; j < pts.length; j++) {
      const ax = pts[j - 1][0], ay = pts[j - 1][1], bx = pts[j][0], by = pts[j][1];
      const u = bx - ax, v = by - ay, l2 = u * u + v * v;
      if (l2 > 1e-6) {
        segs.push({
          ax, ay, bx, by, u, v, invLen2: 1 / l2,
          minX: Math.min(ax, bx), maxX: Math.max(ax, bx),
          minY: Math.min(ay, by), maxY: Math.max(ay, by),
          vert: Math.abs(u) < 1e-4, horiz: Math.abs(v) < 1e-4,
        });
      }
    }
  }
  const hasC = (x, y, r) => {
    const r2 = (r + 4) * (r + 4);
    for (let i = 0; i < segs.length; i++) {
      const l = segs[i];
      if (x < l.minX - r - 4 || x > l.maxX + r + 4 || y < l.minY - r - 4 || y > l.maxY + r + 4) continue;
      let t = ((x - l.ax) * l.u + (y - l.ay) * l.v) * l.invLen2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const dx = x - (l.ax + t * l.u), dy = y - (l.ay + t * l.v);
      if (dx * dx + dy * dy < r2) return true;
    }
    return false;
  };
  const CS = 30, GW = Math.floor(W / CS), GH = Math.floor(H / CS), GN = GW * GH;
  const ok = new Uint8Array(GN), px = new Float32Array(GN), py = new Float32Array(GN);
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      const idx = gy * GW + gx;
      const cx = (gx + 0.5) * CS, cy = (gy + 0.5) * CS;
      px[idx] = cx; py[idx] = cy;
      ok[idx] = (cx >= 18 && cx <= W - 18 && cy >= 18 && cy <= H - 18 && !hasC(cx, cy, 16)) ? 1 : 0;
    }
  }
  const adj = Array.from({ length: GN }, () => []);
  const dirs = [[1,0,30],[-1,0,30],[0,1,30],[0,-1,30],[1,1,42],[1,-1,42],[-1,1,42],[-1,-1,42]];
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      const u = gy * GW + gx; if (!ok[u]) continue;
      for (let d = 0; d < 8; d++) {
        const nx = gx + dirs[d][0], ny = gy + dirs[d][1];
        if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) continue;
        const v = ny * GW + nx; if (!ok[v]) continue;
        if (d >= 4 && (!ok[gy * GW + nx] || !ok[ny * GW + gx])) continue;
        const mx = (px[u] + px[v]) * 0.5, my = (py[u] + py[v]) * 0.5;
        if (!hasC(mx, my, 15)) adj[u].push(v, dirs[d][2]);
      }
    }
  }
  return { W, H, segs, CS, GW, GH, GN, ok, px, py, adj, dBuf: [new Int32Array(GN), new Int32Array(GN)], heap: new Int32Array(GN * 4), lastC: [-1, -1] };
}
function nearestCell(nav, x, y) {
  let gx = Math.max(0, Math.min(nav.GW - 1, Math.floor(x / nav.CS)));
  let gy = Math.max(0, Math.min(nav.GH - 1, Math.floor(y / nav.CS)));
  const c0 = gy * nav.GW + gx;
  if (nav.ok[c0]) return c0;
  let best = -1, bd = 1e9;
  for (let r = 1; r <= 3 && best < 0; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = gx + dx, ny = gy + dy;
        if (nx < 0 || nx >= nav.GW || ny < 0 || ny >= nav.GH) continue;
        const c = ny * nav.GW + nx;
        if (!nav.ok[c]) continue;
        const d = (nav.px[c] - x) ** 2 + (nav.py[c] - y) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
    }
  }
  return best;
}
function runDijk(nav, startC, out) {
  out.fill(1e8);
  if (startC < 0) return;
  out[startC] = 0;
  const heap = nav.heap;
  let hs = 0;
  heap[hs++] = startC;
  while (hs > 0) {
    const top = heap[0];
    const last = heap[--hs];
    if (hs > 0) {
      let i = 0;
      while (true) {
        let l = (i << 1) + 1, r = l + 1, sm = i;
        if (l < hs && heap[l] < last) sm = l;
        if (r < hs && heap[r] < (sm === i ? last : heap[l])) sm = r;
        if (sm === i) break;
        heap[i] = heap[sm]; i = sm;
      }
      heap[i] = last;
    }
    const d0 = top >> 10, u = top & 1023;
    if (d0 > out[u]) continue;
    const nb = nav.adj[u];
    for (let j = 0; j < nb.length; j += 2) {
      const v = nb[j], nd = d0 + nb[j + 1];
      if (nd < out[v]) {
        out[v] = nd;
        const val = (nd << 10) | v;
        let i = hs++;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (heap[p] <= val) break;
          heap[i] = heap[p]; i = p;
        }
        heap[i] = val;
      }
    }
  }
}
function queryDijk(nav, out, x, y, fx, fy) {
  const c = nearestCell(nav, x, y);
  if (c < 0 || out[c] >= 1e7) return Math.hypot(x - fx, y - fy);
  return out[c] + Math.hypot(x - nav.px[c], y - nav.py[c]) * 0.5;
}
function hasContact(segs, x, y, r) {
  const r2 = (r + 4) * (r + 4);
  for (let i = 0; i < segs.length; i++) {
    const l = segs[i];
    if (x < l.minX - r - 4 || x > l.maxX + r + 4 || y < l.minY - r - 4 || y > l.maxY + r + 4) continue;
    let t = ((x - l.ax) * l.u + (y - l.ay) * l.v) * l.invLen2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const dx = x - (l.ax + t * l.u), dy = y - (l.ay + t * l.v);
    if (dx * dx + dy * dy < r2) return true;
  }
  return false;
}
function hasLOS(segs, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 14));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (hasContact(segs, x1 + dx * t, y1 + dy * t, 4)) return false;
  }
  return true;
}
function hasBankShot(segs, W, H, px, py, fx, fy) {
  const bOff = 4.5, wOff = 8.5, maxD2 = 450 * 450;
  const chkV = (lx, y0, y1) => {
    const rx = 2 * lx - fx, dx = rx - px, dy = fy - py, d2 = dx * dx + dy * dy;
    if (d2 > maxD2 || d2 < 400 || Math.abs(dx) < 1e-4) return false;
    const t = (lx - px) / dx;
    if (t <= 0.02 || t >= 0.98) return false;
    const by = py + dy * t;
    if (by < y0 || by > y1) return false;
    return hasLOS(segs, px, py, lx, by) && hasLOS(segs, lx, by, fx, fy);
  };
  const chkH = (ly, x0, x1) => {
    const ry = 2 * ly - fy, dx = fx - px, dy = ry - py, d2 = dx * dx + dy * dy;
    if (d2 > maxD2 || d2 < 400 || Math.abs(dy) < 1e-4) return false;
    const t = (ly - py) / dy;
    if (t <= 0.02 || t >= 0.98) return false;
    const bx = px + dx * t;
    if (bx < x0 || bx > x1) return false;
    return hasLOS(segs, px, py, bx, ly) && hasLOS(segs, bx, ly, fx, fy);
  };
  if (chkV(bOff, 10, H - 10) || chkV(W - bOff, 10, H - 10) || chkH(bOff, 10, W - 10) || chkH(H - bOff, 10, W - 10)) return true;
  for (let i = 0; i < segs.length; i++) {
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
function zoneMask(zones, x, y) {
  let mask = 0;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (touchesZone(x, y, z)) mask |= (z.type === "lava" ? 1 : z.type === "ice" ? 2 : 4);
  }
  return mask;
}
function nearHostileBand(zones, x, y, ownBit) {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    const bit = z.type === "lava" ? 1 : z.type === "ice" ? 2 : 4;
    if (bit === ownBit) continue;
    if (x >= z.x - 28 && x <= z.x + z.w + 28 && y >= z.y - 28 && y <= z.y + z.h + 28) return 1;
  }
  return 0;
}
function elemAmmoCount(p) {
  if (!p || !p.ammo) return 0;
  return (p.ammo.fire || 0) + (p.ammo.ice || 0) + (p.ammo.lightning || 0);
}

function extractFeatures42(v, nav, slot, prevPos) {
  const W = nav.W, H = nav.H, segs = nav.segs;
  const me = v.me, foe = v.foe || (v.foes && v.foes[0]);
  if (!me || !foe) return null;
  const x = me.x, y = me.y;
  const zones = v.zones || [], items = v.items || [], bls = v.ballLightnings || [], balls = v.balls || [];
  const myM = me.mastery || "lava";
  const ownBit = myM === "lava" ? 1 : myM === "ice" ? 2 : 4;
  const dFoe = Math.hypot(x - foe.x, y - foe.y);
  const los = hasLOS(segs, x, y, foe.x, foe.y) ? 1 : 0;
  const bank = (!los && hasBankShot(segs, W, H, x, y, foe.x, foe.y)) ? 1 : 0;
  const clrWall = Math.min(x - 16, W - 16 - x, y - 16, H - 16 - y);
  const zm = zoneMask(zones, x, y);
  const inLava = ((zm & 1) && myM !== "lava") ? 1 : 0;
  const inIce = ((zm & 2) && myM !== "ice") ? 1 : 0;
  const inStorm = ((zm & 4) && myM !== "storm") ? 1 : 0;
  const inOwn = (zm & ownBit) ? 1 : 0;
  const inBand = (zm === 0) ? nearHostileBand(zones, x, y, ownBit) : 0;

  // Wall-aware Dijkstra distance to foe
  const foeC = nearestCell(nav, foe.x, foe.y);
  if (foeC !== nav.lastC[slot]) { nav.lastC[slot] = foeC; runDijk(nav, foeC, nav.dBuf[slot]); }
  const navFoe = queryDijk(nav, nav.dBuf[slot], x, y, foe.x, foe.y);

  // Best item distance & item-race delta (myD - foeD)
  let minItemD = 400, itemRace = 0;
  for (let i = 0; i < items.length; i++) {
    const myD = Math.hypot(x - items[i].x, y - items[i].y);
    if (myD < minItemD) {
      minItemD = myD;
      const foeD = Math.hypot(foe.x - items[i].x, foe.y - items[i].y);
      itemRace = Math.max(-1, Math.min(1, (myD - foeD) / 300));
    }
  }
  let blProx = 0;
  for (let i = 0; i < bls.length; i++) {
    const bl = bls[i]; if (bl.mine) continue;
    const p = Math.max(0, 1 - Math.hypot(x - bl.x, y - bl.y) / 160);
    if (p > blProx) blProx = p;
  }
  let openEx = 0;
  const exD = [[36, 0], [-36, 0], [0, 36], [0, -36]];
  for (let k = 0; k < 4; k++) {
    const ex = x + exD[k][0], ey = y + exD[k][1];
    if (ex > 20 && ex < W - 20 && ey > 20 && ey < H - 20 && !hasContact(segs, ex, ey, 16) && ((zoneMask(zones, ex, ey) & ~ownBit) === 0)) openEx++;
  }
  const dCenter = Math.hypot(x - W * 0.5, y - H * 0.5);
  let closingDot = 0;
  if (prevPos && dFoe > 1) {
    const mvx = x - prevPos[0], mvy = y - prevPos[1], ml = Math.hypot(mvx, mvy);
    if (ml > 1) closingDot = ((mvx / ml) * (foe.x - x) + (mvy / ml) * (foe.y - y)) / dFoe;
  }

  const foeZm = zoneMask(zones, foe.x, foe.y);
  const foeOwnBit = foe.mastery === "lava" ? 1 : foe.mastery === "ice" ? 2 : 4;
  const foeInHostile = ((foeZm & ~foeOwnBit) !== 0) ? 1 : 0;
  const foeInIce = ((foeZm & 2) && foe.mastery !== "ice") ? 1 : 0;
  const myBuffs = (me.shield > 0.5 ? 1 : 0) + (me.power > 0.5 ? 1 : 0) + (me.prism > 0.5 ? 1 : 0) + (me.ultFire > 0.3 ? 2 : 0) + (me.ultStorm > 0.3 ? 1.5 : 0) + (me.haste > 0.5 ? 0.5 : 0);
  const foeBuffs = (foe.shield > 0.5 ? 1 : 0) + (foe.power > 0.5 ? 1 : 0) + (foe.prism > 0.5 ? 1 : 0) + (foe.ultFire > 0.3 ? 2 : 0) + (foe.ultStorm > 0.3 ? 1.5 : 0) + (foe.haste > 0.5 ? 0.5 : 0);
  let hazCnt = 0;
  for (let i = 0; i < balls.length; i++) if (!balls[i].mine) hazCnt++;

  return [
    // 18 positional features (indices 0..17, vary per candidate p2)
    Math.min(1.5, dFoe / 600),
    Math.min(1.0, dFoe / 180),
    los,
    bank,
    Math.max(0, Math.min(1, clrWall / 120)),
    inLava,
    inIce,
    inStorm,
    inOwn,
    inBand,
    minItemD / 400,
    blProx,
    openEx / 4,
    Math.min(1.2, dCenter / 500),
    Math.min(1.5, navFoe / 600),
    itemRace,
    closingDot,
    Math.min(1.0, (v.t || 0) / 30),
    // 24 turn-constant context features (indices 18..41, precomputed ONCE per turn!)
    foeInHostile,
    foeInIce,
    Math.max(0, Math.min(1, me.hp / 200)),
    Math.max(0, Math.min(1, foe.hp / 200)),
    Math.max(-1, Math.min(1, (me.hp - foe.hp) / 200)),
    Math.max(0, Math.min(1, me.cd || 0)),
    Math.max(0, Math.min(1, foe.cd || 0)),
    me.ultFire > 0 ? Math.min(1, me.ultFire / 5) : 0,
    foe.ultFire > 0 ? Math.min(1, foe.ultFire / 5) : 0,
    foe.ultStorm > 0 ? Math.min(1, foe.ultStorm / 5) : 0,
    (me.ultStacks || 0) / 5,
    (foe.ultStacks || 0) / 5,
    Math.min(1.5, myBuffs / 3),
    Math.min(1.5, foeBuffs / 3),
    myM === "lava" ? 1 : 0,
    foe.mastery === "lava" ? 1 : 0,
    Math.min(1, (me.iceArmorHp || 0) / 60),
    Math.min(1, (foe.iceArmorHp || 0) / 60),
    Math.min(1, elemAmmoCount(me) / 3),
    Math.min(1, elemAmmoCount(foe) / 3),
    me.ultStorm > 0 ? Math.min(1, me.ultStorm / 5) : 0,
    me.cloak > 0 ? 1 : 0,
    foe.cloak > 0 ? 1 : 0,
    Math.min(1, hazCnt / 5),
  ];
}

if (!isMainThread) {
  const { tasks, botPaths } = workerData;
  const fns = {};
  for (const [k, p] of Object.entries(botPaths)) fns[k] = loadBot(p).fn;
  const rows = [];
  for (const task of tasks) {
    const { gameId, seed, p0, p1 } = task;
    const map = arena(seed);
    const g = game(map);
    const nav = buildMapNav(map);
    const fn0 = fns[p0], fn1 = fns[p1];
    const m0 = {}, m1 = {};
    const buf0 = [], buf1 = [];
    let prev0 = null, prev1 = null;
    for (let step = 0; step < 2400; step++) {
      const v0 = fastView(g, 0), v1 = fastView(g, 1);
      if (step >= 20 && step % 25 === 0) {
        const f0 = extractFeatures42(v0, nav, 0, prev0);
        const f1 = extractFeatures42(v1, nav, 1, prev1);
        if (f0) buf0.push(f0);
        if (f1) buf1.push(f1);
      }
      if (step % 10 === 0) {
        prev0 = [v0.me.x, v0.me.y];
        prev1 = [v1.me.x, v1.me.y];
      }
      const a0 = fn0(v0, m0), a1 = fn1(v1, m1);
      if (g.step([a0, a1])) break;
    }
    const h0 = g.p[0].hp, h1 = g.p[1].hp;
    const out0 = h0 > 0 && h1 === 0 ? 1.0 : (h1 > 0 && h0 === 0 ? 0.0 : 0.5);
    const out1 = 1.0 - out0;
    for (const f of buf0) rows.push(gameId, out0, ...f);
    for (const f of buf1) rows.push(gameId, out1, ...f);
  }
  const f32 = new Float32Array(rows);
  parentPort.postMessage(f32.buffer, [f32.buffer]);
} else {
  const args = process.argv.slice(2);
  let totalGames = 8000, numWorkers = 24, startSeed = 9100000;
  let outPath = path.resolve("data/nnue2_train.bin");
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--games") totalGames = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--out") outPath = path.resolve(args[++i]);
  }
  const botPaths = {
    gen27: resolveBotPath("bots/gen27_nnue_v3_big.js"),
    gen26: resolveBotPath("bots/gen26_nnue_v2.js"),
    gen25: resolveBotPath("bots/gen25_tactical_stack.js"),
    sniper: resolveBotPath("sniper.js"),
    rush: resolveBotPath("rush.js"),
    phantom: resolveBotPath("phantom.js"),
  };
  // High-level mix: 50% gen27 vs gen27, 25% gen27 vs gen26/gen25, 25% gen27 vs presets
  const matchups = [
    ["gen27", "gen27"], ["gen27", "gen27"], ["gen27", "gen27"], ["gen27", "gen27"],
    ["gen27", "gen26"], ["gen26", "gen27"], ["gen27", "gen25"], ["gen25", "gen27"],
    ["gen27", "sniper"], ["sniper", "gen27"], ["gen27", "rush"], ["gen27", "phantom"],
  ];
  const chunks = Array.from({ length: numWorkers }, () => []);
  for (let i = 0; i < totalGames; i++) {
    const [p0, p1] = matchups[i % matchups.length];
    chunks[i % numWorkers].push({ gameId: i, seed: startSeed + i, p0, p1 });
  }
  const t0 = Date.now();
  console.log(`Generating NNUE-2.0 (42-feat) dataset: ${totalGames} games across ${numWorkers} workers -> ${outPath}`);
  Promise.all(chunks.filter((c) => c.length).map((tasks) =>
    new Promise((res, rej) => {
      const w = new Worker(__filename, { workerData: { tasks, botPaths } });
      w.on("message", (buf) => res(new Float32Array(buf)));
      w.on("error", rej);
    })
  )).then((parts) => {
    let totalFloats = 0;
    for (const p of parts) totalFloats += p.length;
    const nRows = totalFloats / ROW_FLOATS;
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const fd = fs.openSync(outPath, "w");
    for (const p of parts) fs.writeSync(fd, Buffer.from(p.buffer, p.byteOffset, p.byteLength));
    fs.closeSync(fd);
    const dt = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`Done in ${dt}s! Rows: ${nRows.toLocaleString()} (${(totalFloats * 4 / 1024 / 1024).toFixed(1)} MB)`);
  });
}
