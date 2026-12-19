"use strict";
// 4-player FFA harness with map-paired statistics.
//   node tools/ffa.js <candidate.js> --opps a.js,b.js,c.js --seeds 250 --workers 16
// Each map is played 4 times: our bot occupies each spawn slot once, opponents permute across
// the rest. Under the null (candidate == opponents) the expected per-map win fraction is
// exactly 0.25, so per-map means give a PAIRED z that removes map-to-map variance, the way the
// pentanomial does for 1v1.
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

function playOne(fns, seed, ourIdx, maxSteps) {
  const map = arena(seed, [0, 1, 2, 3]);
  const g = game(map);
  const mem = [{}, {}, {}, {}];
  const deathT = [null, null, null, null];
  for (let step = 0; step < maxSteps; step++) {
    const acts = [];
    for (let i = 0; i < 4; i++) acts.push(fns[i](fastView(g, i), mem[i]));
    const done = g.step(acts);
    for (let i = 0; i < 4; i++) if (deathT[i] === null && g.p[i].hp <= 0) deathT[i] = g.time / 100;
    if (done) break;
  }
  const endT = g.time / 100;
  for (let i = 0; i < 4; i++) if (deathT[i] === null) deathT[i] = Infinity;
  const ourDeath = deathT[ourIdx];
  // ties count as half a place: simultaneous deaths would otherwise flatter our rank
  let rank = 1;
  for (let i = 0; i < 4; i++) {
    if (i === ourIdx) continue;
    const t = deathT[i];
    if (t > ourDeath) rank += 1;
    else if (t === ourDeath) rank += 0.5;
  }
  const surviving = deathT.filter((t) => t === Infinity).length;
  return { seed, ourIdx, rank, win: ourDeath === Infinity && surviving === 1 ? 1 : 0, endT };
}

if (!isMainThread) {
  const { pathA, oppPaths, seeds, maxSteps } = workerData;
  const me = loadBot(pathA);
  const opps = oppPaths.map((p) => loadBot(p));
  const out = [];
  for (const seed of seeds) {
    for (let rotation = 0; rotation < 4; rotation++) {
      const ourIdx = rotation % 4;          // our bot walks through all four spawn slots
      const fns = [];
      let oi = 0;
      for (let k = 0; k < 4; k++) {
        if (k === ourIdx) fns.push(me.fn);
        else fns.push(opps[(oi++ + rotation) % opps.length].fn);
      }
      out.push(playOne(fns, seed, ourIdx, maxSteps));
    }
  }
  parentPort.postMessage(out);
} else {
  const args = process.argv.slice(2);
  const cand = args[0] || "bot.js";
  let oppStr = "sniper.js,rush.js,guardian.js";
  let seedsN = 250, numWorkers = 16, maxSteps = 6000, startSeed = 2000000;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--opps") oppStr = args[++i];
    else if (args[i] === "--seeds") seedsN = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--max-steps") maxSteps = +args[++i];
  }
  const pathA = resolveBotPath(cand);
  const infoA = loadBot(pathA);
  const oppPaths = oppStr.split(",").map((s) => resolveBotPath(s.trim()));
  while (oppPaths.length < 3) oppPaths.push(oppPaths[oppPaths.length - 1]);

  (async () => {
    console.log(`FFA (4 seats, map-paired): ${infoA.name} vs 3 seats of [${oppStr}]`);
    const seeds = Array.from({ length: seedsN }, (_, i) => startSeed + i);
    const chunks = Array.from({ length: numWorkers }, () => []);
    seeds.forEach((s, i) => chunks[i % chunks.length].push(s));
    const t0 = Date.now();
    const parts = await Promise.all(chunks.filter((c) => c.length).map((chunk) =>
      new Promise((res, rej) => {
        const w = new Worker(__filename, { workerData: { pathA, oppPaths, seeds: chunk, maxSteps } });
        w.on("message", res); w.on("error", rej);
      })));
    const recs = parts.flat();
    const n = recs.length;
    const wins = recs.filter((r) => r.win).length;
    const rankCount = [0, 0, 0, 0];
    for (const r of recs) rankCount[r.rank - 1]++;
    const meanRank = recs.reduce((a, r) => a + r.rank, 0) / n;
    const bySeed = new Map();
    for (const r of recs) {
      if (!bySeed.has(r.seed)) bySeed.set(r.seed, { w: [], rk: [], seats: new Set() });
      const e = bySeed.get(r.seed);
      e.w.push(r.win);
      e.rk.push(r.rank);
      e.seats.add(r.ourIdx);
    }
    const scores = [], ranks = [];
    let sweeps = { up: 0, down: 0 }, seatCoverage = true;
    for (const [, e] of bySeed) {
      const s = e.w.reduce((a, b) => a + b, 0) / e.w.length;
      scores.push(s);
      ranks.push(e.rk.reduce((a, b) => a + b, 0) / e.rk.length);
      if (s === 1) sweeps.up++;
      if (s === 0) sweeps.down++;
      if (e.seats.size !== 4) seatCoverage = false;
    }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const sd = (a, mu) => Math.sqrt(a.reduce((s, x) => s + (x - mu) * (x - mu), 0) / Math.max(1, a.length - 1));
    const mS = mean(scores), sS = sd(scores, mS) / Math.sqrt(scores.length);
    const mR = mean(ranks), sR = sd(ranks, mR) / Math.sqrt(ranks.length);
    console.log(`${n} games (${bySeed.size} maps x 4 seat rotations) in ${((Date.now() - t0) / 1000).toFixed(0)}s | all 4 spawn slots used per map: ${seatCoverage ? "yes" : "NO - BUG"}`);
    console.log(`win rate ${((100 * wins) / n).toFixed(1)}%  (unpaired; null = 25%)`);
    console.log(`per-map win fraction ${(100 * mS).toFixed(2)}% +- ${(100 * sS).toFixed(2)} (paired SE over ${scores.length} maps) -> z = ${((mS - 0.25) / sS).toFixed(2)}`);
    console.log(`mean placement ${mR.toFixed(3)} +- ${sR.toFixed(3)} (null 2.5) -> z = ${((2.5 - mR) / sR).toFixed(2)}`);
    console.log(`maps swept 4/4: ${sweeps.up} | maps lost 0/4: ${sweeps.down} | placement histogram ${rankCount.join("/")}`);
  })();
}
