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

// Official Stockfish Fishtest Pentanomial LLR_logistic (exact constrained multinomial MLE via secular root-finding)
// Ported directly from official-stockfish/fishtest/server/fishtest/stats/LLRcalc.py
// Buckets: [LL (0.0), LD (0.25), WL/DD (0.5), WD (0.75), WW (1.0)]
const BUCKET_SCORES = [0.0, 0.25, 0.5, 0.75, 1.0];

function erfcApprox(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(
    -z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
    t * (-0.82215223 + t * 0.17087277)))))))),
  );
  return x >= 0 ? r : 2 - r;
}

// Solve sum_i (p_i * a_i) / (1 + x * a_i) = 0 via bisection (exact equivalent of scipy.optimize.brentq in LLRcalc.py)
function secularSolve(a, p) {
  let v = a[0], w = a[0];
  for (let i = 1; i < a.length; i++) {
    if (a[i] < v) v = a[i];
    if (a[i] > w) w = a[i];
  }
  if (v * w >= 0) return 0;
  const eps = 1e-9;
  let lo = -1 / w + eps;
  let hi = -1 / v - eps;
  const f = (x) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += (p[i] * a[i]) / (1 + x * a[i]);
    return s;
  };
  let flo = f(lo);
  for (let iter = 0; iter < 80; iter++) {
    const mid = 0.5 * (lo + hi);
    const fmid = f(mid);
    if (Math.abs(fmid) < 1e-12 || hi - lo < 1e-12) return mid;
    if ((flo > 0 && fmid > 0) || (flo < 0 && fmid < 0)) {
      lo = mid; flo = fmid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

// Exact constrained multinomial MLE for discrete distribution with expected value s (LLRcalc.py MLE_expected)
function mleExpected(pHat, s) {
  const a = BUCKET_SCORES.map((v) => v - s);
  const x = secularSolve(a, pHat);
  return pHat.map((pi, i) => pi / (1 + x * a[i]));
}

function pentanomialStats(penta, mu0, mu1) {
  const rawN = penta[0] + penta[1] + penta[2] + penta[3] + penta[4];
  if (rawN < 2) return { N: rawN, mu: 0.5, llr: 0, pVal: 1.0, elo: 0 };

  // Official Fishtest regularize(): replace 0 buckets with 1e-3 so support straddles s0/s1
  const reg = penta.map((c) => (c === 0 ? 1e-3 : c));
  const Nreg = reg[0] + reg[1] + reg[2] + reg[3] + reg[4];
  const pHat = reg.map((c) => c / Nreg);

  const p0 = mleExpected(pHat, mu0);
  const p1 = mleExpected(pHat, mu1);
  let llrPerPair = 0;
  for (let i = 0; i < 5; i++) {
    llrPerPair += pHat[i] * (Math.log(p1[i]) - Math.log(p0[i]));
  }
  const llr = Nreg * llrPerPair;

  // Empirical mean, variance, one-sided normal p-value, and logistic Elo
  let sum = 0;
  for (let i = 0; i < 5; i++) sum += penta[i] * BUCKET_SCORES[i];
  const mu = sum / rawN;
  let vSum = 0;
  for (let i = 0; i < 5; i++) {
    const d = BUCKET_SCORES[i] - mu;
    vSum += penta[i] * d * d;
  }
  const varP = Math.max(vSum / rawN, 1e-6);
  const se = Math.sqrt(varP / rawN);
  const z = (mu - mu0) / se;
  const pVal = 0.5 * erfcApprox(z / Math.SQRT2);
  const clampedMu = Math.max(0.01, Math.min(0.99, mu));
  const elo = Math.round(-400 * Math.log10(1 / clampedMu - 1));
  return { N: rawN, mu, llr, pVal, elo };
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
    console.log("Usage: node tools/sprt.js <newBot.js> <baseBot.js> [--p1 0.56] [--alpha 0.10] [--beta 0.10] [--max-pairs 200] [--start 1000] [--workers N] [--strict]");
    process.exit(1);
  }
  const pathA = resolveBotPath(args[0]);
  const pathB = resolveBotPath(args[1]);
  let mu0 = 0.50;
  let mu1 = 0.535; // ~+24.4 Elo target (strict Stockfish-grade: catches real +15-25 Elo gains & eliminates 80g false positives!)
  let alpha = 0.05;
  let beta = 0.05;
  let minPairs = 80; // 160 games minimum before early stopping
  let maxPairs = 600; // 1,200 games max so every patch reaches a decisive LLR
  let startSeed = 1000;
  let numWorkers = Math.min(os.cpus().length, 32);
  let maxSteps = 2400;
  let strictView = false;

  for (let i = 2; i < args.length; i++) {
    if (args[i] === "--p0") mu0 = +args[++i];
    else if (args[i] === "--p1") mu1 = +args[++i];
    else if (args[i] === "--alpha") alpha = +args[++i];
    else if (args[i] === "--beta") beta = +args[++i];
    else if (args[i] === "--min-pairs") minPairs = +args[++i];
    else if (args[i] === "--max-pairs" || args[i] === "--maxPairs") maxPairs = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--max-steps") maxSteps = +args[++i];
    else if (args[i] === "--strict") strictView = true;
  }

  const infoA = loadBot(pathA);
  const infoB = loadBot(pathB);

  const upper = Math.log((1 - beta) / alpha);
  const lower = Math.log(beta / (1 - alpha));

  const logDir = path.resolve(__dirname, "..", "logs");
  fs.mkdirSync(logDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const logFile = path.join(logDir, `sprt_${infoA.name}_vs_${infoB.name}_${stamp}.log`);
  const logStream = fs.createWriteStream(logFile, { flags: "w" });

  const header = `Pentanomial SPRT (Fishtest): ${infoA.name} vs ${infoB.name} | H0:mu=${mu0} H1:mu=${mu1} alpha=${alpha} beta=${beta} bounds=[${lower.toFixed(2)}, ${upper.toFixed(2)}] workers=${numWorkers}`;
  console.log(header);
  console.log(`Log file: ${logFile}`);
  logStream.write(header + "\n");

  const tStart = performance.now();
  let nextSeed = startSeed;
  let pairsDone = 0;
  let wA = 0, wB = 0, draws = 0, stalls = 0;
  // Pentanomial buckets: [LL, LD, WL/DD, WD, WW]
  const penta = [0, 0, 0, 0, 0];
  let totMs = [0, 0], maxMs = [0, 0], sumTurns = 0;
  let stopped = false;

  const workers = [];

  function finish(verdict) {
    if (stopped) return;
    stopped = true;
    for (const w of workers) w.postMessage(null);
    const elapsed = ((performance.now() - tStart) / 1000).toFixed(1);
    const totalGames = pairsDone * 2;
    const st = pentanomialStats(penta, mu0, mu1);
    const summary = [
      `\n=== SPRT RESULT: ${verdict} ===`,
      `Games: ${totalGames} (${pairsDone} pairs) in ${elapsed}s | W-L-D-T: ${wA}-${wB}-${draws}-${stalls} (Score: ${(st.mu * 100).toFixed(1)}%, Elo: ${(st.elo >= 0 ? "+" : "") + st.elo})`,
      `Ptnml(0-2): [${penta.join(", ")}]  (LL, LD, WL/DD, WD, WW)`,
      `LLR: ${st.llr.toFixed(3)} in [${lower.toFixed(2)}, ${upper.toFixed(2)}] | One-sided p-value: ${st.pVal.toFixed(4)} (${((1 - st.pVal) * 100).toFixed(1)}% conf)`,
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
      let pts = 0; // in half-points: 0 (LL), 1 (LD), 2 (WL/DD), 3 (WD), 4 (WW)
      for (const g of [g0, g1]) {
        if (g.winner === 0) { wA++; pts += 2; }
        else if (g.winner === 1) { wB++; }
        else if (g.winner === -1) { draws++; pts += 1; }
        else { stalls++; pts += 1; }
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
      penta[pts]++;

      const st = pentanomialStats(penta, mu0, mu1);
      // Require at least minPairs (default 80 pairs = 160 games) before early stopping
      const canStop = pairsDone >= minPairs;

      if (pairsDone % 20 === 0 || (canStop && (st.llr >= upper || st.llr <= lower)) || pairsDone >= maxPairs) {
        console.log(
          `[Pairs ${String(pairsDone).padStart(3)} | G ${String(pairsDone * 2).padStart(3)}] W-L-D:${wA}-${wB}-${draws + stalls} (${(st.mu * 100).toFixed(1)}%) | Ptnml:[${penta.join(",")}] | LLR:${st.llr.toFixed(2)} [${lower.toFixed(2)},${upper.toFixed(2)}] | p=${st.pVal.toFixed(3)}`,
        );
      }

      if (canStop && st.llr >= upper) finish("ACCEPTED (H1: newBot is stronger)");
      else if (canStop && st.llr <= lower) finish("REJECTED (H0: no improvement)");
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
