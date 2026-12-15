"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

function runGame(fnA, fnB, seed, flipped, maxSteps, strictView) {
  const map = arena(seed);
  if (flipped) map.start.reverse();
  const g = game(map);
  const fns = [fnA, fnB];
  const mem = [{}, {}];
  let totMs = [0, 0];
  let maxMs = [0, 0];
  let turns = 0;

  for (let step = 0; step < maxSteps; step++) {
    turns++;
    const actions = [null, null];
    for (let i = 0; i < 2; i++) {
      const view = strictView ? g.view(i) : fastView(g, i);
      const t0 = performance.now();
      const a = fns[i](view, mem[i]);
      const dt = performance.now() - t0;
      totMs[i] += dt;
      if (dt > maxMs[i]) maxMs[i] = dt;
      actions[i] = a;
    }
    if (g.step(actions)) {
      const h0 = g.p[0].hp, h1 = g.p[1].hp;
      const winner = h0 > 0 && h1 === 0 ? 0 : h1 > 0 && h0 === 0 ? 1 : -1;
      return {
        seed, flipped, winner,
        time: g.time / 100,
        hp: [h0, h1],
        picks: [g.p[0].picks, g.p[1].picks],
        hits: [g.p[0].hits, g.p[1].hits],
        shots: [g.p[0].shots, g.p[1].shots],
        turns, totMs, maxMs,
      };
    }
  }
  return {
    seed, flipped, winner: -2,
    time: g.time / 100,
    hp: [g.p[0].hp, g.p[1].hp],
    picks: [g.p[0].picks, g.p[1].picks],
    hits: [g.p[0].hits, g.p[1].hits],
    shots: [g.p[0].shots, g.p[1].shots],
    turns, totMs, maxMs,
  };
}

function binomialPValue(k, n) {
  if (n <= 0 || k <= 0) return 1.0;
  if (k > n) return 0.0;
  const logFact = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) logFact[i] = logFact[i - 1] + Math.log(i);
  const logHalfN = n * Math.log(0.5);
  let p = 0;
  for (let i = k; i <= n; i++) {
    p += Math.exp(logFact[n] - logFact[i] - logFact[n - i] + logHalfN);
  }
  return Math.min(1.0, p);
}

if (!isMainThread) {
  const { pathA, pathB, maxSteps, strictView } = workerData;
  const botA = loadBot(pathA);
  const botB = loadBot(pathB);
  parentPort.on("message", (seed) => {
    if (seed === null) process.exit(0);
    const g0 = runGame(botA.fn, botB.fn, seed, false, maxSteps, strictView);
    const g1 = runGame(botA.fn, botB.fn, seed, true, maxSteps, strictView);
    parentPort.postMessage({ seed, g0, g1 });
  });
} else {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.log("Usage: node tools/sprt.js <newBot.js> <baseBot.js> [--p1 0.58] [--alpha 0.10] [--beta 0.10] [--max-pairs 200] [--start 1000] [--workers N] [--mode pairs|games] [--strict]");
    process.exit(1);
  }
  const pathA = resolveBotPath(args[0]);
  const pathB = resolveBotPath(args[1]);
  let p0 = 0.50;
  let p1 = 0.58;
  let alpha = 0.10;
  let beta = 0.10;
  let maxPairs = 200;
  let startSeed = 1000;
  let numWorkers = Math.min(os.cpus().length, 32);
  let maxSteps = 2400;
  let mode = "pairs";
  let strictView = false;

  for (let i = 2; i < args.length; i++) {
    if (args[i] === "--p0") p0 = +args[++i];
    else if (args[i] === "--p1") p1 = +args[++i];
    else if (args[i] === "--alpha") alpha = +args[++i];
    else if (args[i] === "--beta") beta = +args[++i];
    else if (args[i] === "--max-pairs") maxPairs = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--max-steps") maxSteps = +args[++i];
    else if (args[i] === "--mode") mode = args[++i];
    else if (args[i] === "--strict") strictView = true;
  }

  const infoA = loadBot(pathA);
  const infoB = loadBot(pathB);

  const upper = Math.log((1 - beta) / alpha);
  const lower = Math.log(beta / (1 - alpha));
  const llrWin = Math.log(p1 / p0);
  const llrLoss = Math.log((1 - p1) / (1 - p0));

  const logDir = path.resolve(__dirname, "..", "logs");
  fs.mkdirSync(logDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const logFile = path.join(logDir, `sprt_${infoA.name}_vs_${infoB.name}_${stamp}.log`);
  const logStream = fs.createWriteStream(logFile, { flags: "w" });

  const header = `SPRT: ${infoA.name} vs ${infoB.name} | mode=${mode} H0:p=${p0} H1:p=${p1} alpha=${alpha} beta=${beta} bounds=[${lower.toFixed(2)}, ${upper.toFixed(2)}] workers=${numWorkers}`;
  console.log(header);
  console.log(`Log file: ${logFile}`);
  logStream.write(header + "\n");

  const tStart = performance.now();
  let nextSeed = startSeed;
  let pairsDone = 0;
  let wA = 0, wB = 0, draws = 0, stalls = 0;
  let pairWW = 0, pairSplit = 0, pairLL = 0;
  let llr = 0;
  let totMs = [0, 0], maxMs = [0, 0], sumTurns = 0;
  let stopped = false;

  const workers = [];

  function finish(verdict) {
    if (stopped) return;
    stopped = true;
    for (const w of workers) w.postMessage(null);
    const elapsed = ((performance.now() - tStart) / 1000).toFixed(1);
    const totalGames = pairsDone * 2;
    const score = ((wA + 0.5 * (draws + stalls)) / Math.max(1, totalGames)) * 100;
    const decTrials = mode === "pairs" ? pairWW + pairLL : wA + wB;
    const decWins = mode === "pairs" ? pairWW : wA;
    const pVal = binomialPValue(decWins, decTrials);
    const summary = [
      `\n=== SPRT RESULT: ${verdict} ===`,
      `Games: ${totalGames} (${pairsDone} pairs) in ${elapsed}s | W-L-D-T: ${wA}-${wB}-${draws}-${stalls} (Score: ${score.toFixed(1)}%)`,
      `Pairs: ${pairWW} WW, ${pairSplit} Split, ${pairLL} LL`,
      `LLR: ${llr.toFixed(3)} in [${lower.toFixed(2)}, ${upper.toFixed(2)}] | One-sided p-value: ${pVal.toFixed(4)} (${((1 - pVal) * 100).toFixed(1)}% conf)`,
      `Speed: ${infoA.name} avg ${(totMs[0] / Math.max(1, sumTurns)).toFixed(2)}ms (max ${maxMs[0].toFixed(1)}ms) | ${infoB.name} avg ${(totMs[1] / Math.max(1, sumTurns)).toFixed(2)}ms (max ${maxMs[1].toFixed(1)}ms)`,
      `Log saved: ${logFile}`,
    ].join("\n");
    console.log(summary);
    logStream.write(summary + "\n");
    logStream.end();
  }

  function dispatch(w) {
    if (stopped || nextSeed >= startSeed + maxPairs) return;
    w.postMessage(nextSeed++);
  }

  for (let i = 0; i < numWorkers; i++) {
    const w = new Worker(__filename, {
      workerData: { pathA, pathB, maxSteps, strictView },
    });
    workers.push(w);
    w.on("message", ({ g0, g1 }) => {
      if (stopped) return;
      pairsDone++;
      const gs = [g0, g1];
      let pairScore = 0;
      for (const g of gs) {
        if (g.winner === 0) { wA++; pairScore += 1; }
        else if (g.winner === 1) { wB++; pairScore -= 1; }
        else if (g.winner === -1) draws++;
        else stalls++;
        sumTurns += g.turns;
        for (let k = 0; k < 2; k++) {
          totMs[k] += g.totMs[k];
          if (g.maxMs[k] > maxMs[k]) maxMs[k] = g.maxMs[k];
        }
        const tag = g.winner === 0 ? infoA.name : g.winner === 1 ? infoB.name : g.winner === -1 ? "DRAW" : "STALL";
        logStream.write(
          `seed=${g.seed} flip=${g.flipped ? 1 : 0} win=${tag} t=${g.time.toFixed(1)}s hp=[${g.hp[0].toFixed(0)},${g.hp[1].toFixed(0)}] picks=[${g.picks}] hits=[${g.hits[0]}/${g.shots[0]},${g.hits[1]}/${g.shots[1]}]\n`,
        );
      }

      if (pairScore > 0) pairWW++;
      else if (pairScore < 0) pairLL++;
      else pairSplit++;

      if (mode === "pairs") {
        if (pairScore > 0) llr += llrWin;
        else if (pairScore < 0) llr += llrLoss;
      } else {
        for (const g of gs) {
          if (g.winner === 0) llr += llrWin;
          else if (g.winner === 1) llr += llrLoss;
        }
      }

      const decTrials = mode === "pairs" ? pairWW + pairLL : wA + wB;
      const decWins = mode === "pairs" ? pairWW : wA;
      const pVal = binomialPValue(decWins, decTrials);

      if (pairsDone % 4 === 0 || llr >= upper || llr <= lower || pairsDone >= maxPairs) {
        const scorePct = (((wA + 0.5 * (draws + stalls)) / (pairsDone * 2)) * 100).toFixed(1);
        console.log(
          `[Pairs ${String(pairsDone).padStart(3)} | Games ${String(pairsDone * 2).padStart(3)}] W-L-D:${wA}-${wB}-${draws + stalls} (${scorePct}%) | Pairs:${pairWW}/${pairSplit}/${pairLL} | LLR:${llr.toFixed(2)} [${lower.toFixed(2)},${upper.toFixed(2)}] | p=${pVal.toFixed(3)}`,
        );
      }

      if (llr >= upper) finish("ACCEPTED (H1: newBot is stronger)");
      else if (llr <= lower) finish("REJECTED (H0: no improvement)");
      else if (pairsDone >= maxPairs) finish("INCONCLUSIVE (reached max-pairs)");
      else dispatch(w);
    });
    w.on("error", (err) => {
      console.error("Worker error:", err);
      finish("ERROR");
    });
    dispatch(w);
  }
}
