"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, fastView } = require("./engine-loader");

const PARAM_RE = /\/\*PARAMS\*\/([\s\S]*?)\/\*END_PARAMS\*\//;

function extractParams(code) {
  const m = code.match(PARAM_RE);
  if (!m) throw new Error("No /*PARAMS*/.../*END_PARAMS*/ block found");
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
      return win + 0.0008 * (h0 - h1);
    }
  }
  return 0.5 + 0.0005 * (g.p[0].hp - g.p[1].hp);
}

if (!isMainThread) {
  const { codePlus, codeMinus, oppCodes, jobs, maxSteps } = workerData;
  const fnPlus = compileBot(codePlus);
  const fnMinus = codeMinus ? compileBot(codeMinus) : null;
  const oppFns = oppCodes.map(compileBot);
  let sumPlus = 0, countPlus = 0;
  let sumMinus = 0, countMinus = 0;
  for (const job of jobs) {
    if (job.kind === "h2h") {
      // Direct Stockfish-style s+ vs s- head-to-head on paired seeds!
      const s = playMatch(fnPlus, fnMinus, job.seed, job.flipped, maxSteps);
      sumPlus += s;
      sumMinus += 1 - s;
      countPlus++;
      countMinus++;
    } else if (job.kind === "plus") {
      sumPlus += playMatch(fnPlus, oppFns[job.oppIdx], job.seed, job.flipped, maxSteps);
      countPlus++;
    } else {
      sumMinus += playMatch(fnMinus, oppFns[job.oppIdx], job.seed, job.flipped, maxSteps);
      countMinus++;
    }
  }
  parentPort.postMessage({ sumPlus, countPlus, sumMinus, countMinus });
} else {
  const args = process.argv.slice(2);
  let iters = 120;
  let pairsPerIter = 16; // 16 pairs = 32 h2h games + optional gauntlet games
  let oppPairsPerIter = 4; // 4 pairs = 8 games per extra opp for s+ and s-
  let valPairs = 24;
  let numWorkers = Math.min(os.cpus().length, 8);
  let maxSteps = 2000;
  let botPath = path.resolve(__dirname, "..", "bot.js");
  let outPath = path.resolve(__dirname, "..", "bots", "spsa_tuned.js");
  let oppArg = "";
  let onlyArg = "";
  let h2hOnly = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--iters") iters = +args[++i];
    else if (args[i] === "--pairs") pairsPerIter = +args[++i];
    else if (args[i] === "--opp-pairs") oppPairsPerIter = +args[++i];
    else if (args[i] === "--val-pairs") valPairs = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--max-steps") maxSteps = +args[++i];
    else if (args[i] === "--bot") botPath = resolveBotPath(args[++i]);
    else if (args[i] === "--out") outPath = path.resolve(args[++i]);
    else if (args[i] === "--opps") oppArg = args[++i];
    else if (args[i] === "--only") onlyArg = args[++i];
    else if (args[i] === "--h2h-only") h2hOnly = true;
  }

  const oppPaths = oppArg
    ? oppArg.split(",").filter(Boolean).map(resolveBotPath)
    : [];
  const oppCodes = oppPaths.map((p) => fs.readFileSync(p, "utf8"));
  const baseCode = fs.readFileSync(botPath, "utf8");
  const initParams = extractParams(baseCode);
  let curParams = { ...initParams };
  let bestParams = { ...initParams };

  const onlySet = onlyArg ? new Set(onlyArg.split(",").filter(Boolean)) : null;
  const keys = Object.keys(initParams).filter(
    (k) => typeof initParams[k] === "number" && (!onlySet || onlySet.has(k)),
  );
  const scales = {};
  const bounds = {};
  for (const k of keys) {
    const v = initParams[k];
    scales[k] = Math.max(Math.abs(v) * 0.10, 0.04);
    bounds[k] = [v * 0.35, v * 2.2];
  }

  function clampParams(p) {
    const out = { ...initParams };
    for (const k of keys) {
      const [lo, hi] = bounds[k];
      let v = Math.max(lo, Math.min(hi, p[k]));
      out[k] = Math.abs(v) >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 1000) / 1000;
    }
    return out;
  }

  async function runBatch(codePlus, codeMinus, jobs) {
    const chunks = Array.from({ length: Math.max(1, numWorkers) }, () => []);
    jobs.forEach((j, idx) => chunks[idx % chunks.length].push(j));
    const parts = await Promise.all(
      chunks
        .filter((c) => c.length > 0)
        .map(
          (chunk) =>
            new Promise((resolve, reject) => {
              const w = new Worker(__filename, {
                workerData: { codePlus, codeMinus, oppCodes, jobs: chunk, maxSteps },
              });
              w.on("message", resolve);
              w.on("error", reject);
            }),
        ),
    );
    let sumPlus = 0, countPlus = 0, sumMinus = 0, countMinus = 0;
    for (const p of parts) {
      sumPlus += p.sumPlus; countPlus += p.countPlus;
      sumMinus += p.sumMinus; countMinus += p.countMinus;
    }
    return {
      sPlus: countPlus ? sumPlus / countPlus : 0.5,
      sMinus: countMinus ? sumMinus / countMinus : 0.5,
    };
  }

  let rngState = 20261215;
  function rand() {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  }

  (async () => {
    const t0 = performance.now();
    console.log(
      `Stockfish-Style SPSA Tuner: ${keys.length} params | ${iters} iters | ${pairsPerIter} h2h pairs/iter | opps=[${oppPaths.map((p) => path.basename(p)).join(", ")}] | ${numWorkers} workers`,
    );
    console.log(`Base: ${botPath} -> Output: ${outPath}`);

    const valOpps = oppCodes.length > 0 ? oppCodes : [baseCode];
    const evalVal = async (params) => {
      const code = injectParams(baseCode, params);
      const jobs = [];
      for (let s = 0; s < valPairs; s++) {
        const seed = 35000 + s;
        jobs.push({ kind: "h2h", seed, flipped: false });
        jobs.push({ kind: "h2h", seed, flipped: true });
        for (let o = 0; o < oppCodes.length; o++) {
          jobs.push({ kind: "plus", oppIdx: o, seed, flipped: false });
          jobs.push({ kind: "plus", oppIdx: o, seed, flipped: true });
        }
      }
      const res = await runBatch(code, baseCode, jobs);
      return res.sPlus;
    };

    let bestValScore = await evalVal(bestParams);
    console.log(`Initial validation score (vs base + opps): ${(bestValScore * 100).toFixed(2)}%`);

    for (let it = 1; it <= iters; it++) {
      // Standard Spall/Stockfish SPSA step schedules
      const ck = 1.0 / Math.pow(it + 10, 0.101);
      const ak = 0.55 / Math.pow(it + 10, 0.602);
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

      const jobs = [];
      const baseSeed = 40000 + it * 97;
      for (let i = 0; i < pairsPerIter; i++) {
        jobs.push({ kind: "h2h", seed: baseSeed + i, flipped: false });
        jobs.push({ kind: "h2h", seed: baseSeed + i, flipped: true });
      }
      if (!h2hOnly && oppCodes.length > 0) {
        for (let o = 0; o < oppCodes.length; o++) {
          for (let i = 0; i < oppPairsPerIter; i++) {
            const sd = baseSeed + 50 + o * 17 + i;
            jobs.push({ kind: "plus", oppIdx: o, seed: sd, flipped: false });
            jobs.push({ kind: "plus", oppIdx: o, seed: sd, flipped: true });
            jobs.push({ kind: "minus", oppIdx: o, seed: sd, flipped: false });
            jobs.push({ kind: "minus", oppIdx: o, seed: sd, flipped: true });
          }
        }
      }

      const { sPlus, sMinus } = await runBatch(injectParams(baseCode, cPlus), injectParams(baseCode, cMinus), jobs);
      const diff = sPlus - sMinus;
      const next = {};
      for (const k of keys) {
        const step = Math.max(-1.5, Math.min(1.5, (diff / (2 * ck * delta[k])) * 3.0));
        next[k] = curParams[k] + ak * scales[k] * step;
      }
      curParams = clampParams(next);

      if (it % 5 === 0 || it === 1 || it === iters) {
        const el = ((performance.now() - t0) / 1000).toFixed(0);
        console.log(
          `[Iter ${String(it).padStart(3)}/${iters} | ${el}s] s+=${(sPlus * 100).toFixed(2)}% s-=${(sMinus * 100).toFixed(2)}% diff=${(diff * 100).toFixed(2)}%`,
        );
      }

      if (it % 20 === 0 || it === iters) {
        const valCur = await evalVal(curParams);
        fs.writeFileSync(outPath, injectParams(baseCode, curParams), "utf8");
        console.log(`  [Checkpoint @ ${it}] val=${(valCur * 100).toFixed(2)}% (best=${(bestValScore * 100).toFixed(2)}%) -> saved ${path.basename(outPath)}`);
        if (valCur > bestValScore) {
          bestValScore = valCur;
          bestParams = { ...curParams };
          fs.writeFileSync(outPath.replace(/\.js$/, "_best.js"), injectParams(baseCode, bestParams), "utf8");
        }
      }
    }

    // Print top parameter changes
    const changes = keys
      .map((k) => ({ k, old: initParams[k], cur: curParams[k], pct: ((curParams[k] - initParams[k]) / (Math.abs(initParams[k]) || 1)) * 100 }))
      .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))
      .slice(0, 12);
    console.log("\nTop 12 SPSA parameter shifts (final):");
    for (const c of changes) {
      console.log(`  ${c.k.padEnd(20)}: ${String(c.old).padStart(8)} -> ${String(c.cur).padStart(8)} (${c.pct >= 0 ? "+" : ""}${c.pct.toFixed(1)}%)`);
    }
    console.log(`Done! Saved final to ${outPath}`);
  })();
}
