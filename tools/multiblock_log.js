"use strict";
// Fixed-budget multi-block paired comparison that ALSO appends NNUE training rows
// ([gameId, outcome, f0..f31] every 0.2s) to --dump-nnue <file> for free!
const fs = require("node:fs");
const path = require("node:path");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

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
  let minItemD = 400;
  for (let i = 0; i < items.length; i++) { const d = Math.hypot(x - items[i].x, y - items[i].y); if (d < minItemD) minItemD = d; }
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
  const foeZm = zoneMask(zones, foe.x, foe.y);
  const foeOwnBit = foe.mastery === "lava" ? 1 : foe.mastery === "ice" ? 2 : 4;
  const foeInHostile = ((foeZm & ~foeOwnBit) !== 0) ? 1 : 0;
  const foeInIce = ((foeZm & 2) && foe.mastery !== "ice") ? 1 : 0;
  const myBuffs = (me.shield > 0.5 ? 1 : 0) + (me.power > 0.5 ? 1 : 0) + (me.prism > 0.5 ? 1 : 0) + (me.ultFire > 0.3 ? 2 : 0) + (me.ultStorm > 0.3 ? 1.5 : 0) + (me.haste > 0.5 ? 0.5 : 0);
  const foeBuffs = (foe.shield > 0.5 ? 1 : 0) + (foe.power > 0.5 ? 1 : 0) + (foe.prism > 0.5 ? 1 : 0) + (foe.ultFire > 0.3 ? 2 : 0) + (foe.ultStorm > 0.3 ? 1.5 : 0) + (foe.haste > 0.5 ? 0.5 : 0);
  return [
    Math.min(1.5, dFoe / 600), Math.min(1.0, dFoe / 180), los, bank,
    Math.max(0, Math.min(1, clrWall / 120)), inLava, inIce, inStorm, inOwn, inBand,
    minItemD / 400, blProx, openEx / 4, Math.min(1.2, dCenter / 500), foeInHostile, foeInIce,
    Math.max(0, Math.min(1, me.hp / 200)), Math.max(0, Math.min(1, foe.hp / 200)),
    Math.max(-1, Math.min(1, (me.hp - foe.hp) / 200)),
    Math.max(0, Math.min(1, me.cd || 0)), Math.max(0, Math.min(1, foe.cd || 0)),
    me.ultFire > 0 ? Math.min(1, me.ultFire / 5) : 0,
    foe.ultFire > 0 ? Math.min(1, foe.ultFire / 5) : 0,
    foe.ultStorm > 0 ? Math.min(1, foe.ultStorm / 5) : 0,
    (me.ultStacks || 0) / 5, (foe.ultStacks || 0) / 5,
    Math.min(1.5, myBuffs / 3), Math.min(1.5, foeBuffs / 3),
    myM === "lava" ? 1 : 0, foe.mastery === "lava" ? 1 : 0,
    Math.min(1, (me.iceArmorHp || 0) / 60), Math.min(1, (foe.iceArmorHp || 0) / 60),
  ];
}

function runGame(fnA, fnB, seed, flipped, maxSteps, logRows, gameId) {
  const map = arena(seed);
  if (flipped) map.start.reverse();
  const g = game(map);
  const segs = logRows ? buildSegs(map.paths || []) : null;
  const mem = [{}, {}];
  const b0 = logRows ? [] : null, b1 = logRows ? [] : null;
  for (let step = 0; step < maxSteps; step++) {
    const v0 = fastView(g, 0), v1 = fastView(g, 1);
    if (logRows && step >= 20 && step % 20 === 0) {
      const f0 = extractFeatures(v0, segs), f1 = extractFeatures(v1, segs);
      if (f0) b0.push(f0);
      if (f1) b1.push(f1);
    }
    const a0 = fnA(v0, mem[0]);
    const a1 = fnB(v1, mem[1]);
    if (g.step([a0, a1])) {
      const h0 = g.p[0].hp, h1 = g.p[1].hp;
      const w = h0 > 0 && h1 === 0 ? 0 : h1 > 0 && h0 === 0 ? 1 : -1;
      if (logRows) {
        const o0 = w === 0 ? 1.0 : w === 1 ? 0.0 : 0.5;
        for (const f of b0) logRows.push(gameId, o0, ...f);
        for (const f of b1) logRows.push(gameId, 1.0 - o0, ...f);
      }
      return { seed, flipped, winner: w, time: g.time / 100, hp: [h0, h1] };
    }
  }
  if (logRows) {
    for (const f of b0) logRows.push(gameId, 0.5, ...f);
    for (const f of b1) logRows.push(gameId, 0.5, ...f);
  }
  return { seed, flipped, winner: -2, time: g.time / 100, hp: [g.p[0].hp, g.p[1].hp] };
}

const BUCKET = [0.0, 0.25, 0.5, 0.75, 1.0];
const erfc = (x) => {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
    t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
};
function summarise(penta) {
  let sum = 0, cnt = 0;
  for (let i = 0; i < 5; i++) { sum += penta[i] * BUCKET[i]; cnt += penta[i]; }
  const mu = cnt ? sum / cnt : 0.5;
  let v = 0;
  for (let i = 0; i < 5; i++) { const d = BUCKET[i] - mu; v += penta[i] * d * d; }
  const varP = cnt > 1 ? v / (cnt - 1) : 0.25;
  const se = Math.sqrt(varP / Math.max(1, cnt));
  const z = se > 0 ? (mu - 0.5) / se : 0;
  const p = erfc(Math.abs(z) / Math.SQRT2);
  const clamped = Math.max(0.01, Math.min(0.99, mu));
  const elo = -400 * Math.log10(1 / clamped - 1);
  return { nPairs: cnt, mu, se, z, p, elo, penta };
}

if (!isMainThread) {
  const { pathA, pathB, seeds, maxSteps, doLog, gameIdBase } = workerData;
  const botA = loadBot(pathA), botB = loadBot(pathB);
  const out = [];
  const logRows = doLog ? [] : null;
  for (let i = 0; i < seeds.length; i++) {
    const seed = seeds[i];
    const g0 = runGame(botA.fn, botB.fn, seed, false, maxSteps, logRows, gameIdBase + seed * 2);
    const g1 = runGame(botA.fn, botB.fn, seed, true, maxSteps, logRows, gameIdBase + seed * 2 + 1);
    let pts = 0;
    for (const g of [g0, g1]) pts += g.winner === 0 ? 2 : g.winner === 1 ? 0 : 1;
    out.push({ seed, bucket: pts, g0, g1 });
  }
  const f32 = logRows ? new Float32Array(logRows) : null;
  if (f32) parentPort.postMessage({ out, buf: f32.buffer }, [f32.buffer]);
  else parentPort.postMessage({ out, buf: null });
} else {
  const args = process.argv.slice(2);
  const a = args[0], b = args[1];
  let pairs = 900, blocks = 3, startSeed = 7600000, numWorkers = 24, maxSteps = 2400;
  let dumpPath = null, gameIdBase = 100000;
  for (let i = 2; i < args.length; i++) {
    if (args[i] === "--pairs") pairs = +args[++i];
    else if (args[i] === "--blocks") blocks = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--max-steps") maxSteps = +args[++i];
    else if (args[i] === "--dump-nnue") dumpPath = path.resolve(args[++i]);
    else if (args[i] === "--gid-base") gameIdBase = +args[++i];
  }
  const pathA = resolveBotPath(a), pathB = resolveBotPath(b);
  const infoA = loadBot(pathA), infoB = loadBot(pathB);
  const per = Math.floor(pairs / blocks);
  if (dumpPath) fs.mkdirSync(path.dirname(dumpPath), { recursive: true });

  (async () => {
    console.log(`Fixed-budget paired comparison: ${infoA.name} vs ${infoB.name}`);
    console.log(`${pairs} pairs (${pairs * 2} games) in ${blocks} blocks of ${per} maps, seeds ${startSeed}..${startSeed + pairs - 1}, ${numWorkers} workers${dumpPath ? ` | logging -> ${path.basename(dumpPath)}` : ""}`);
    console.log("\n| block | seeds | pairs | W-L-D (games) | pair score | Elo | z | p |");
    console.log("|---|---|---|---|---|---|---|---|");
    const pooled = [0, 0, 0, 0, 0];
    let totW = 0, totL = 0, totD = 0, loggedRows = 0;
    for (let bl = 0; bl < blocks; bl++) {
      const seeds = [];
      for (let k = 0; k < per; k++) seeds.push(startSeed + bl * per + k);
      const chunks = Array.from({ length: numWorkers }, () => []);
      seeds.forEach((s, i) => chunks[i % chunks.length].push(s));
      const parts = await Promise.all(chunks.filter((c) => c.length).map((chunk) =>
        new Promise((res, rej) => {
          const w = new Worker(__filename, { workerData: { pathA, pathB, seeds: chunk, maxSteps, doLog: !!dumpPath, gameIdBase } });
          w.on("message", res); w.on("error", rej);
        })));
      const penta = [0, 0, 0, 0, 0];
      let w0 = 0, l0 = 0, d0 = 0;
      for (const part of parts) {
        if (dumpPath && part.buf && part.buf.byteLength > 0) {
          fs.appendFileSync(dumpPath, Buffer.from(part.buf));
          loggedRows += part.buf.byteLength / (34 * 4);
        }
        for (const r of part.out) {
          penta[r.bucket]++;
          for (const g of [r.g0, r.g1]) { if (g.winner === 0) w0++; else if (g.winner === 1) l0++; else d0++; }
        }
      }
      for (let i = 0; i < 5; i++) pooled[i] += penta[i];
      totW += w0; totL += l0; totD += d0;
      const s = summarise(penta);
      console.log(`| ${bl + 1} | ${startSeed + bl * per}..${startSeed + bl * per + per - 1} | ${s.nPairs} | ${w0}-${l0}-${d0} | ${(s.mu * 100).toFixed(1)}% | ${s.elo >= 0 ? "+" : ""}${s.elo.toFixed(0)} | ${s.z.toFixed(2)} | ${s.p.toFixed(3)} |`);
    }
    const s = summarise(pooled);
    console.log(`\nPOOLED: ${pairs} pairs | games ${totW}-${totL}-${totD} | Ptnml [${pooled.join(", ")}] | pair score ${(s.mu * 100).toFixed(2)}% (SE ${(s.se * 100).toFixed(2)}%)`);
    console.log(`Elo ${s.elo >= 0 ? "+" : ""}${s.elo.toFixed(0)} (95% CI ${(-400 * Math.log10(1 / Math.max(0.01, Math.min(0.99, s.mu + 1.96 * s.se)) - 1)).toFixed(0)}..${(-400 * Math.log10(1 / Math.max(0.01, Math.min(0.99, s.mu - 1.96 * s.se)) - 1)).toFixed(0)}) | z=${s.z.toFixed(2)} p=${s.p.toFixed(4)}`);
    if (dumpPath) console.log(`Appended ${loggedRows.toLocaleString()} NNUE training rows to ${dumpPath}`);
  })();
}
