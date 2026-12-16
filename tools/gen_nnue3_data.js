"use strict";
// Multi-worker NNUE-3.0 (54 symmetric zero-leak features + 3s ΔeffHP auxiliary target) generator.
// Pure high-level mix: 70% gen27 vs gen27, 30% gen27 vs gen26/gen25 (zero weak-preset bias!).
// Output: binary Float32 file with 57 floats per row: [gameId, outcome, deltaHp3s, f0..f53]
const fs = require("node:fs");
const path = require("node:path");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

const ROW_FLOATS = 57; // [gameId, outcome, deltaHp3s, f0..f53]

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
function buildSegs(paths) {
  const segs = [];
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
  return segs;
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
function countOpenExits(segs, zones, W, H, x, y, ownBit) {
  let n = 0;
  if (x + 36 < W - 20 && !hasContact(segs, x + 36, y, 16) && ((zoneMask(zones, x + 36, y) & ~ownBit) === 0)) n++;
  if (x - 36 > 20 && !hasContact(segs, x - 36, y, 16) && ((zoneMask(zones, x - 36, y) & ~ownBit) === 0)) n++;
  if (y + 36 < H - 20 && !hasContact(segs, x, y + 36, 16) && ((zoneMask(zones, x, y + 36) & ~ownBit) === 0)) n++;
  if (y - 36 > 20 && !hasContact(segs, x, y - 36, 16) && ((zoneMask(zones, x, y - 36) & ~ownBit) === 0)) n++;
  return n;
}
function elemAmmoCount(p) {
  if (!p || !p.ammo) return 0;
  return (p.ammo.fire || 0) + (p.ammo.ice || 0) + (p.ammo.lightning || 0);
}
function hasSlowOrBurn(p) {
  if (!p) return 0;
  if ((p.slow || 0) > 0 || (p.burn || 0) > 0) return 1;
  if (p.debuffs && ((p.debuffs.slow || 0) > 0 || (p.debuffs.burn || 0) > 0 || (p.debuffs.shock || 0) > 0)) return 1;
  return 0;
}
function effHp(p) {
  if (!p) return 0;
  return Math.max(0, p.hp || 0) + ((p.shield || 0) > 0 ? 65 : 0) + (p.iceArmorHp || 0);
}

function extractFeatures54(v, segs) {
  const W = v.W || 960, H = v.H || 540;
  const me = v.me, foe = v.foe || (v.foes && v.foes[0]);
  if (!me || !foe) return null;
  const x = me.x, y = me.y;
  const zones = v.zones || [], items = v.items || [], bls = v.ballLightnings || [];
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

  let dOwnZ = 500;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (z.type !== myM) continue;
    const cx = z.cx !== undefined ? z.cx : z.x + z.w * 0.5;
    const cy = z.cy !== undefined ? z.cy : z.y + z.h * 0.5;
    const d = Math.hypot(x - cx, y - cy);
    if (d < dOwnZ) dOwnZ = d;
  }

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
  const openEx = countOpenExits(segs, zones, W, H, x, y, ownBit);
  const dCenter = Math.hypot(x - W * 0.5, y - H * 0.5);

  const foeM = foe.mastery || "lava";
  const foeOwnBit = foeM === "lava" ? 1 : foeM === "ice" ? 2 : 4;
  const foeZm = zoneMask(zones, foe.x, foe.y);
  const foeInHostile = ((foeZm & ~foeOwnBit) !== 0) ? 1 : 0;
  const foeInIce = ((foeZm & 2) && foeM !== "ice") ? 1 : 0;
  const foeInOwn = (foeZm & foeOwnBit) ? 1 : 0;
  const foeOpenEx = countOpenExits(segs, zones, W, H, foe.x, foe.y, foeOwnBit);

  const cl = (v0, hi) => Math.max(0, Math.min(1, (v0 || 0) / hi));
  return [
    // 16 positional features (indices 0..15, vary per candidate p2)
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
    openEx * 0.25,
    Math.min(1.2, dCenter / 500),
    Math.min(1.5, dOwnZ / 500),
    itemRace,
    // 38 turn-constant context features (indices 16..53, precomputed ONCE per turn!)
    cl(me.hp, 200),
    cl(foe.hp, 200),
    Math.max(-1, Math.min(1, ((me.hp || 0) - (foe.hp || 0)) / 200)),
    cl(me.cd, 1),
    cl(foe.cd, 1),
    cl(v.t, 30),
    cl(me.iceArmorHp, 60),
    cl(foe.iceArmorHp, 60),
    cl(me.shield, 8),
    cl(foe.shield, 8),
    cl(me.power, 8),
    cl(foe.power, 8),
    cl(me.prism, 8),
    cl(foe.prism, 8),
    cl(me.haste, 8),
    cl(foe.haste, 8),
    cl(me.cloak, 8),
    cl(foe.cloak, 8),
    cl(me.ricochet, 8),
    cl(foe.ricochet, 8),
    cl(me.vamp, 8),
    cl(foe.vamp, 8),
    cl(me.ultFire, 5),
    cl(foe.ultFire, 5),
    cl(me.ultStorm, 5),
    cl(foe.ultStorm, 5),
    cl(me.ultStacks, 5),
    cl(foe.ultStacks, 5),
    cl(elemAmmoCount(me), 3),
    cl(elemAmmoCount(foe), 3),
    (me.panic || 0) > 0 ? 1 : 0,
    (foe.panic || 0) > 0 ? 1 : 0,
    hasSlowOrBurn(me),
    hasSlowOrBurn(foe),
    foeInHostile,
    foeInIce,
    foeInOwn,
    foeOpenEx * 0.25,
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
    const segs = buildSegs(map.paths || []);
    const fn0 = fns[p0], fn1 = fns[p1];
    const m0 = {}, m1 = {};
    const samples0 = [], samples1 = [];
    const hpHist = []; // effHp(p0) - effHp(p1) at every step
    for (let step = 0; step < 2400; step++) {
      const v0 = fastView(g, 0), v1 = fastView(g, 1);
      const diffNow = effHp(v0.me) - effHp(v1.me);
      hpHist.push(diffNow);
      if (step >= 20 && step % 25 === 0) {
        const f0 = extractFeatures54(v0, segs);
        const f1 = extractFeatures54(v1, segs);
        if (f0) samples0.push({ step, diffNow, f: f0 });
        if (f1) samples1.push({ step, diffNow: -diffNow, f: f1 });
      }
      const a0 = fn0(v0, m0), a1 = fn1(v1, m1);
      if (g.step([a0, a1])) break;
    }
    const h0 = g.p[0].hp, h1 = g.p[1].hp;
    const finalDiff = effHp(g.p[0]) - effHp(g.p[1]);
    const out0 = h0 > 0 && h1 === 0 ? 1.0 : (h1 > 0 && h0 === 0 ? 0.0 : 0.5);
    const out1 = 1.0 - out0;
    for (const s of samples0) {
      const fut = s.step + 300 < hpHist.length ? hpHist[s.step + 300] : finalDiff;
      const dHp3s = Math.max(-1, Math.min(1, (fut - s.diffNow) / 150));
      rows.push(gameId, out0, dHp3s, ...s.f);
    }
    for (const s of samples1) {
      const fut = s.step + 300 < hpHist.length ? -hpHist[s.step + 300] : -finalDiff;
      const dHp3s = Math.max(-1, Math.min(1, (fut - s.diffNow) / 150));
      rows.push(gameId, out1, dHp3s, ...s.f);
    }
  }
  const f32 = new Float32Array(rows);
  parentPort.postMessage(f32.buffer, [f32.buffer]);
} else {
  const args = process.argv.slice(2);
  let totalGames = 8000, numWorkers = 24, startSeed = 9500000;
  let outPath = path.resolve("data/nnue3_train.bin");
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--games") totalGames = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--out") outPath = path.resolve(args[++i]);
  }
  const botPaths = {
    gen28: resolveBotPath("bots/gen28_nnue3_dual.js"),
    gen27: resolveBotPath("bots/gen27_nnue_v3_big.js"),
    gen26: resolveBotPath("bots/gen26_nnue_v2.js"),
  };
  // Pure top-tier Iteration 2 self-play mix: 60% gen28 vs gen28, 20% gen28 vs gen27, 20% gen28 vs gen26
  const matchups = [
    ["gen28", "gen28"], ["gen28", "gen28"], ["gen28", "gen28"],
    ["gen28", "gen28"], ["gen28", "gen28"], ["gen28", "gen28"],
    ["gen28", "gen27"], ["gen27", "gen28"],
    ["gen28", "gen26"], ["gen26", "gen28"],
  ];
  const chunks = Array.from({ length: numWorkers }, () => []);
  for (let i = 0; i < totalGames; i++) {
    const [p0, p1] = matchups[i % matchups.length];
    chunks[i % numWorkers].push({ gameId: i, seed: startSeed + i, p0, p1 });
  }
  const t0 = Date.now();
  console.log(`Generating NNUE-3.0 (54-feat + 3s dHP) dataset: ${totalGames} games across ${numWorkers} workers -> ${outPath}`);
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
