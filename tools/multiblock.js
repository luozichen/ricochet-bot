"use strict";
// Fixed-budget, multi-block paired comparison (no early stopping).
// Each seed = one map, played twice with the seats swapped, so a pair scores 0 / 0.5 / 1.
// Reports per-block and pooled results with a CI, so a verdict cannot be produced by one
// lucky block of maps the way an early-stopped SPRT can.
//   node tools/multiblock.js <A.js> <B.js> --pairs 1200 --blocks 4 --start 700000 --workers 16
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

function runGame(fnA, fnB, seed, flipped, maxSteps) {
  const map = arena(seed);
  if (flipped) map.start.reverse();
  const g = game(map);
  const mem = [{}, {}];
  for (let step = 0; step < maxSteps; step++) {
    const a0 = fnA(fastView(g, 0), mem[0]);
    const a1 = fnB(fastView(g, 1), mem[1]);
    if (g.step([a0, a1])) {
      const h0 = g.p[0].hp, h1 = g.p[1].hp;
      return { seed, flipped, winner: h0 > 0 && h1 === 0 ? 0 : h1 > 0 && h0 === 0 ? 1 : -1, time: g.time / 100, hp: [h0, h1] };
    }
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

function summarise(penta, nPairs) {
  // penta buckets: 0..4 -> pair score 0, .25, .5, .75, 1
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
  const { pathA, pathB, seeds, maxSteps } = workerData;
  const botA = loadBot(pathA);
  const botB = loadBot(pathB);
  const out = [];
  for (const seed of seeds) {
    const g0 = runGame(botA.fn, botB.fn, seed, false, maxSteps);
    const g1 = runGame(botA.fn, botB.fn, seed, true, maxSteps);
    // half-points: win=2, draw/stall=1, loss=0
    let pts = 0;
    for (const g of [g0, g1]) pts += g.winner === 0 ? 2 : g.winner === 1 ? 0 : 1;
    out.push({ seed, bucket: pts, g0, g1 });
  }
  parentPort.postMessage(out);
} else {
  const args = process.argv.slice(2);
  const a = args[0], b = args[1];
  let pairs = 1200, blocks = 4, startSeed = 700000, numWorkers = 16, maxSteps = 2400;
  for (let i = 2; i < args.length; i++) {
    if (args[i] === "--pairs") pairs = +args[++i];
    else if (args[i] === "--blocks") blocks = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--max-steps") maxSteps = +args[++i];
  }
  const pathA = resolveBotPath(a), pathB = resolveBotPath(b);
  const infoA = loadBot(pathA), infoB = loadBot(pathB);
  const per = Math.floor(pairs / blocks);

  (async () => {
    console.log(`Fixed-budget paired comparison: ${infoA.name} vs ${infoB.name}`);
    console.log(`${pairs} pairs (${pairs * 2} games) in ${blocks} blocks of ${per} maps, seeds ${startSeed}..${startSeed + pairs - 1}, ${numWorkers} workers`);
    console.log("");
    console.log("| block | seeds | pairs | W-L-D (games) | pair score | Elo | z | p |");
    console.log("|---|---|---|---|---|---|---|---|");
    const pooled = [0, 0, 0, 0, 0];
    let totW = 0, totL = 0, totD = 0;
    for (let bl = 0; bl < blocks; bl++) {
      const seeds = [];
      for (let k = 0; k < per; k++) seeds.push(startSeed + bl * per + k);
      const chunks = Array.from({ length: numWorkers }, () => []);
      seeds.forEach((s, i) => chunks[i % chunks.length].push(s));
      const parts = await Promise.all(chunks.filter((c) => c.length).map((chunk) =>
        new Promise((res, rej) => {
          const w = new Worker(__filename, { workerData: { pathA, pathB, seeds: chunk, maxSteps } });
          w.on("message", res); w.on("error", rej);
        })));
      const recs = parts.flat();
      const penta = [0, 0, 0, 0, 0];
      let w0 = 0, l0 = 0, d0 = 0;
      for (const r of recs) {
        penta[r.bucket]++;
        for (const g of [r.g0, r.g1]) {
          if (g.winner === 0) w0++; else if (g.winner === 1) l0++; else d0++;
        }
      }
      for (let i = 0; i < 5; i++) pooled[i] += penta[i];
      totW += w0; totL += l0; totD += d0;
      const s = summarise(penta, per);
      console.log(`| ${bl + 1} | ${startSeed + bl * per}..${startSeed + bl * per + per - 1} | ${s.nPairs} | ${w0}-${l0}-${d0} | ${(s.mu * 100).toFixed(1)}% | ${s.elo >= 0 ? "+" : ""}${s.elo.toFixed(0)} | ${s.z.toFixed(2)} | ${s.p.toFixed(3)} |`);
    }
    const s = summarise(pooled, pairs);
    console.log("");
    console.log(`POOLED: ${pairs} pairs | games ${totW}-${totL}-${totD} | Ptnml [${pooled.join(", ")}] | pair score ${(s.mu * 100).toFixed(2)}% (SE ${(s.se * 100).toFixed(2)}%)`);
    console.log(`Elo ${s.elo >= 0 ? "+" : ""}${s.elo.toFixed(0)} (95% CI ${(-400 * Math.log10(1 / Math.max(0.01, Math.min(0.99, s.mu + 1.96 * s.se)) - 1)).toFixed(0)}..${(-400 * Math.log10(1 / Math.max(0.01, Math.min(0.99, s.mu - 1.96 * s.se)) - 1)).toFixed(0)}) | z=${s.z.toFixed(2)} p=${s.p.toFixed(4)}`);
  })();
}
