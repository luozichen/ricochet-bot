"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

const PARAM_RE = /\/\*PARAMS\*\/([\s\S]*?)\/\*END_PARAMS\*\//;

function extractParams(code) {
  const m = code.match(PARAM_RE);
  if (!m) throw new Error("No /*PARAMS*/.../*END_PARAMS*/ block found in bot.js");
  return JSON.parse(m[1]);
}

function injectParams(code, params) {
  const formatted = JSON.stringify(params, null, 4)
    .split("\n")
    .map((l, i) => (i === 0 ? l : "  " + l))
    .join("\n");
  return code.replace(PARAM_RE, `/*PARAMS*/${formatted}/*END_PARAMS*/`);
}

function compileBot(code) {
  return Function(`"use strict";\n${code}\n;return decide;`)();
}

function playMatch(fnA, fnB, seed, flipped, maxSteps) {
  const map = arena(seed);
  if (flipped) map.start.reverse();
  const g = game(map);
  const fns = [fnA, fnB];
  const mem = [{}, {}];
  for (let step = 0; step < maxSteps; step++) {
    const actions = [fns[0](fastView(g, 0), mem[0]), fns[1](fastView(g, 1), mem[1])];
    if (g.step(actions)) {
      const h0 = g.p[0].hp, h1 = g.p[1].hp;
      const win = h0 > 0 && h1 === 0 ? 1 : h1 > 0 && h0 === 0 ? 0 : 0.5;
      return win + 0.0015 * (h0 - h1);
    }
  }
  return 0.5 + 0.001 * (g.p[0].hp - g.p[1].hp);
}

if (!isMainThread) {
  const { botCode, oppCodes, jobs, maxSteps } = workerData;
  const fnA = compileBot(botCode);
  const oppFns = oppCodes.map(compileBot);
  let sum = 0;
  for (const job of jobs) {
    sum += playMatch(fnA, oppFns[job.oppIdx], job.seed, job.flipped, maxSteps);
  }
  parentPort.postMessage({ sum, count: jobs.length });
} else {
  const args = process.argv.slice(2);
  let iters = 50;
  let seedsPerIter = 8;
  let valSeeds = 24;
  let numWorkers = Math.min(os.cpus().length, 32);
  let maxSteps = 2000;
  let botPath = path.resolve(__dirname, "..", "bot.js");

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--iters") iters = +args[++i];
    else if (args[i] === "--seeds") seedsPerIter = +args[++i];
    else if (args[i] === "--val-seeds") valSeeds = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--max-steps") maxSteps = +args[++i];
    else if (args[i] === "--bot") botPath = resolveBotPath(args[++i]);
  }

  const botsDir = path.resolve(__dirname, "..", "bots");
  const oppPaths = fs
    .readdirSync(botsDir)
    .filter((f) => f.endsWith(".js"))
    .map((f) => path.join(botsDir, f));
  const oppCodes = oppPaths.map((p) => fs.readFileSync(p, "utf8"));
  const baseCode = fs.readFileSync(botPath, "utf8");
  let bestParams = extractParams(baseCode);
  let curParams = { ...bestParams };

  const keys = Object.keys(bestParams);
  const scales = {};
  const bounds = {};
  for (const k of keys) {
    const v = bestParams[k];
    scales[k] = Math.max(Math.abs(v) * 0.12, 0.05);
    bounds[k] = [v * 0.25, v * 2.5];
  }

  async function evaluate(params, seedList, extraOppCodes) {
    const code = injectParams(baseCode, params);
    const allOpps = extraOppCodes ? [...oppCodes, ...extraOppCodes] : oppCodes;
    const jobs = [];
    for (let o = 0; o < allOpps.length; o++) {
      for (const seed of seedList) {
        jobs.push({ oppIdx: o, seed, flipped: false });
        jobs.push({ oppIdx: o, seed, flipped: true });
      }
    }
    const chunks = Array.from({ length: Math.max(1, numWorkers) }, () => []);
    jobs.forEach((j, idx) => chunks[idx % chunks.length].push(j));
    const parts = await Promise.all(
      chunks
        .filter((c) => c.length > 0)
        .map(
          (chunk) =>
            new Promise((resolve, reject) => {
              const w = new Worker(__filename, {
                workerData: { botCode: code, oppCodes: allOpps, jobs: chunk, maxSteps },
              });
              w.on("message", resolve);
              w.on("error", reject);
            }),
        ),
    );
    let sum = 0, count = 0;
    for (const p of parts) { sum += p.sum; count += p.count; }
    return sum / count;
  }

  function clampParams(p) {
    const out = {};
    for (const k of keys) {
      const [lo, hi] = bounds[k];
      let v = Math.max(lo, Math.min(hi, p[k]));
      out[k] = Math.abs(v) >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 1000) / 1000;
    }
    return out;
  }

  let rngState = 20261215;
  function rand() {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  }

  (async () => {
    const valSeedList = Array.from({ length: valSeeds }, (_, i) => 5000 + i);
    console.log(`SPSA Tuner: ${keys.length} params, ${oppPaths.length} opponents (${oppPaths.map((p) => path.basename(p)).join(", ")}), ${numWorkers} workers`);
    let bestValScore = await evaluate(bestParams, valSeedList);
    console.log(`Initial validation score: ${(bestValScore * 100).toFixed(2)}%`);

    for (let it = 1; it <= iters; it++) {
      const ck = 1.0 / Math.pow(it + 2, 0.15);
      const ak = 0.85 / Math.pow(it + 3, 0.55);
      const delta = {};
      const pPlus = {};
      const pMinus = {};
      for (const k of keys) {
        const d = rand() < 0.5 ? -1 : 1;
        delta[k] = d;
        pPlus[k] = curParams[k] + ck * scales[k] * d;
        pMinus[k] = curParams[k] - ck * scales[k] * d;
      }
      const cPlus = clampParams(pPlus);
      const cMinus = clampParams(pMinus);

      const batchSeeds = Array.from({ length: seedsPerIter }, (_, i) => 1000 + it * 31 + i);
      const champCode = injectParams(baseCode, bestParams);
      const [sPlus, sMinus] = await Promise.all([
        evaluate(cPlus, batchSeeds, [champCode]),
        evaluate(cMinus, batchSeeds, [champCode]),
      ]);

      const diff = sPlus - sMinus;
      const next = {};
      for (const k of keys) {
        const grad = diff / (2 * ck * delta[k]);
        next[k] = curParams[k] + ak * scales[k] * Math.max(-2, Math.min(2, grad * 4));
      }
      curParams = clampParams(next);

      console.log(`Iter ${it}/${iters}: s+=${(sPlus * 100).toFixed(2)}% s-=${(sMinus * 100).toFixed(2)}% diff=${(diff * 100).toFixed(2)}%`);

      if (it % 5 === 0 || it === iters) {
        const cand = sPlus >= sMinus ? cPlus : cMinus;
        const valCur = await evaluate(curParams, valSeedList);
        const valCand = await evaluate(cand, valSeedList);
        const bestHere = valCur >= valCand ? curParams : cand;
        const scoreHere = Math.max(valCur, valCand);
        console.log(`  [Val] cur=${(valCur * 100).toFixed(2)}% cand=${(valCand * 100).toFixed(2)}% (best=${(bestValScore * 100).toFixed(2)}%)`);
        if (scoreHere > bestValScore + 0.002) {
          bestValScore = scoreHere;
          bestParams = { ...bestHere };
          curParams = { ...bestHere };
          fs.writeFileSync(botPath, injectParams(baseCode, bestParams), "utf8");
          console.log(`  >>> NEW CHAMPION saved to ${path.basename(botPath)}! Val score: ${(bestValScore * 100).toFixed(2)}%`);
        }
      }
    }
    console.log(`Done! Final best validation score: ${(bestValScore * 100).toFixed(2)}%`);
  })();
}
