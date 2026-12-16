"use strict";
// Multi-worker NNUE training data generator for Ricochet Arena (Terrain Edition).
// Extracts the EXACT 32 features used by our NNUE evaluator at 0.4s intervals for both players,
// paired with the final game outcome (1.0 = win, 0.5 = draw, 0.0 = loss).
// Output: binary Float32 file with 34 floats per row: [gameId, outcome, f0..f31]
// Usage: node tools/gen_nnue_data.js --games 6000 --workers 24 --out data/nnue_train.bin
const fs = require("node:fs");
const path = require("node:path");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

const N_FEAT = 32;
const ROW_FLOATS = 34; // [gameId, outcome, f0..f31]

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

function extractFeatures(v, segs) {
  const W = v.W || 960, H = v.H || 540;
  const me = v.me;
  const foe = v.foe || (v.foes && v.foes[0]);
  if (!me || !foe) return null;
  const x = me.x, y = me.y;
  const zones = v.zones || [];
  const items = v.items || [];
  const bls = v.ballLightnings || [];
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

  let minItemD = 400;
  for (let i = 0; i < items.length; i++) {
    const d = Math.hypot(x - items[i].x, y - items[i].y);
    if (d < minItemD) minItemD = d;
  }
  let blProx = 0;
  for (let i = 0; i < bls.length; i++) {
    const bl = bls[i];
    if (bl.mine) continue;
    const d = Math.hypot(x - bl.x, y - bl.y);
    const p = Math.max(0, 1 - d / 160);
    if (p > blProx) blProx = p;
  }
  let openEx = 0;
  const exD = [[36, 0], [-36, 0], [0, 36], [0, -36]];
  for (let k = 0; k < 4; k++) {
    const ex = x + exD[k][0], ey = y + exD[k][1];
    if (ex > 20 && ex < W - 20 && ey > 20 && ey < H - 20 && !hasContact(segs, ex, ey, 16) && ((zoneMask(zones, ex, ey) & ~ownBit) === 0)) openEx++;
  }
  const dCenter = Math.hypot(x - W * 0.5, y - H * 0.5);
  const foeZm = zoneMask(zones, foe.x, foe.y);
  const foeOwnBit = foe.mastery === "lava" ? 1 : foe.mastery === "ice" ? 2 : 4;
  const foeInHostile = ((foeZm & ~foeOwnBit) !== 0) ? 1 : 0;
  const foeInIce = ((foeZm & 2) && foe.mastery !== "ice") ? 1 : 0;

  const myBuffs = (me.shield > 0.5 ? 1 : 0) + (me.power > 0.5 ? 1 : 0) + (me.prism > 0.5 ? 1 : 0) + (me.ultFire > 0.3 ? 2 : 0) + (me.ultStorm > 0.3 ? 1.5 : 0) + (me.haste > 0.5 ? 0.5 : 0);
  const foeBuffs = (foe.shield > 0.5 ? 1 : 0) + (foe.power > 0.5 ? 1 : 0) + (foe.prism > 0.5 ? 1 : 0) + (foe.ultFire > 0.3 ? 2 : 0) + (foe.ultStorm > 0.3 ? 1.5 : 0) + (foe.haste > 0.5 ? 0.5 : 0);

  return [
    // 16 positional features (vary with candidate p2 = (x, y))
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
    foeInHostile,
    foeInIce,
    // 16 context features (constant across all p2 candidates in a turn!)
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
    const buf0 = [], buf1 = [];
    for (let step = 0; step < 2400; step++) {
      const v0 = fastView(g, 0);
      const v1 = fastView(g, 1);
      if (step >= 20 && step % 40 === 0) {
        const f0 = extractFeatures(v0, segs);
        const f1 = extractFeatures(v1, segs);
        if (f0) buf0.push(f0);
        if (f1) buf1.push(f1);
      }
      const a0 = fn0(v0, m0);
      const a1 = fn1(v1, m1);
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
  let totalGames = 6000, numWorkers = 24, startSeed = 8000000;
  let outPath = path.resolve("data/nnue_train.bin");
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--games") totalGames = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--out") outPath = path.resolve(args[++i]);
  }
  const botPaths = {
    gen25: resolveBotPath("bots/gen25_tactical_stack.js"),
    gen24: resolveBotPath("bots/gen24_no_strafe_no_aura.js"),
    gen23: resolveBotPath("bots/gen23_no_center_camp.js"),
    sniper: resolveBotPath("sniper.js"),
    rush: resolveBotPath("rush.js"),
    phantom: resolveBotPath("phantom.js"),
    guardian: resolveBotPath("guardian.js"),
  };
  // Diverse high-quality matchup mix:
  // 50% gen25 vs gen25, 25% gen25 vs gen23/gen24, 25% gen25 vs Judy presets
  const matchups = [
    ["gen25", "gen25"], ["gen25", "gen25"], ["gen25", "gen25"], ["gen25", "gen25"],
    ["gen25", "gen23"], ["gen23", "gen25"], ["gen25", "gen24"], ["gen24", "gen25"],
    ["gen25", "sniper"], ["sniper", "gen25"], ["gen25", "rush"], ["gen25", "phantom"],
  ];
  const chunks = Array.from({ length: numWorkers }, () => []);
  for (let i = 0; i < totalGames; i++) {
    const [p0, p1] = matchups[i % matchups.length];
    chunks[i % numWorkers].push({ gameId: i, seed: startSeed + i, p0, p1 });
  }
  const t0 = Date.now();
  console.log(`Generating NNUE dataset: ${totalGames} games across ${numWorkers} workers -> ${outPath}`);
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
