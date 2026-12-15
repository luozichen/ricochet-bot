"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

function runGame(fnA, fnB, seed, flipped, maxSteps) {
  const map = arena(seed);
  if (flipped) map.start.reverse();
  const g = game(map);
  const fns = [fnA, fnB];
  const mem = [{}, {}];
  let totMs = 0, maxMs = 0, turns = 0;
  for (let step = 0; step < maxSteps; step++) {
    turns++;
    const actions = [null, null];
    for (let i = 0; i < 2; i++) {
      const t0 = performance.now();
      const a = fns[i](fastView(g, i), mem[i]);
      const dt = performance.now() - t0;
      if (i === 0) { totMs += dt; if (dt > maxMs) maxMs = dt; }
      actions[i] = a;
    }
    if (g.step(actions)) {
      const h0 = g.p[0].hp, h1 = g.p[1].hp;
      const winner = h0 > 0 && h1 === 0 ? 0 : h1 > 0 && h0 === 0 ? 1 : -1;
      return { winner, hpDiff: h0 - h1, time: g.time / 100, turns, totMs, maxMs };
    }
  }
  return { winner: -2, hpDiff: g.p[0].hp - g.p[1].hp, time: g.time / 100, turns, totMs, maxMs };
}

if (!isMainThread) {
  const { pathA, pathB, seeds, maxSteps } = workerData;
  const botA = loadBot(pathA);
  const botB = loadBot(pathB);
  const out = [];
  for (const seed of seeds) {
    out.push(runGame(botA.fn, botB.fn, seed, false, maxSteps));
    out.push(runGame(botA.fn, botB.fn, seed, true, maxSteps));
  }
  parentPort.postMessage(out);
} else {
  const args = process.argv.slice(2);
  const target = args[0] || "bot.js";
  let pairs = 50;
  let startSeed = 6000;
  let numWorkers = Math.min(os.cpus().length, 8);
  let maxSteps = 2400;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--pairs") pairs = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
  }

  const pathA = resolveBotPath(target);
  const infoA = loadBot(pathA);
  const opponents = [
    "rush.js",
    "sniper.js",
    "phantom.js",
    "guardian.js",
    "bots/gen15_beam2_nav08.js",
    "bots/gen16_lava.js",
  ].map(resolveBotPath).filter((p) => fs.existsSync(p));

  const seeds = Array.from({ length: pairs }, (_, i) => startSeed + i);

  (async () => {
    console.log(`Progression Benchmark: ${infoA.name} (${(infoA.size / 1024).toFixed(1)} KiB) | ${pairs * 2} games/opponent | ${numWorkers} workers\n`);
    console.log("| Opponent | W-L-D | Score | Avg HP Diff | Avg Time | Bot ms (max) |");
    console.log("|---|---|---|---|---|---|");

    for (const oppPath of opponents) {
      const oppInfo = loadBot(oppPath);
      const chunks = Array.from({ length: Math.max(1, numWorkers) }, () => []);
      seeds.forEach((s, idx) => chunks[idx % chunks.length].push(s));
      const parts = await Promise.all(
        chunks.filter((c) => c.length > 0).map(
          (chunk) =>
            new Promise((resolve, reject) => {
              const w = new Worker(__filename, { workerData: { pathA, pathB: oppPath, seeds: chunk, maxSteps } });
              w.on("message", resolve);
              w.on("error", reject);
            }),
        ),
      );
      const res = parts.flat();
      let w = 0, l = 0, d = 0, sumHp = 0, sumT = 0, totMs = 0, maxMs = 0, turns = 0;
      for (const r of res) {
        if (r.winner === 0) w++;
        else if (r.winner === 1) l++;
        else d++;
        sumHp += r.hpDiff;
        sumT += r.time;
        totMs += r.totMs;
        turns += r.turns;
        if (r.maxMs > maxMs) maxMs = r.maxMs;
      }
      const n = res.length;
      const pct = (((w + 0.5 * d) / n) * 100).toFixed(1);
      console.log(
        `| ${oppInfo.name} | ${w}W-${l}L-${d}D | **${pct}%** | ${(sumHp / n >= 0 ? "+" : "") + (sumHp / n).toFixed(1)} | ${(sumT / n).toFixed(1)}s | ${(totMs / turns).toFixed(2)}ms (${maxMs.toFixed(1)}ms) |`,
      );
    }
  })();
}
