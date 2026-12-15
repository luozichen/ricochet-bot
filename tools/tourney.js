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
  let totMs = [0, 0], maxMs = [0, 0], turns = 0;
  for (let step = 0; step < maxSteps; step++) {
    turns++;
    const actions = [null, null];
    for (let i = 0; i < 2; i++) {
      const t0 = performance.now();
      const a = fns[i](fastView(g, i), mem[i]);
      const dt = performance.now() - t0;
      totMs[i] += dt;
      if (dt > maxMs[i]) maxMs[i] = dt;
      actions[i] = a;
    }
    if (g.step(actions)) {
      const h0 = g.p[0].hp, h1 = g.p[1].hp;
      const winner = h0 > 0 && h1 === 0 ? 0 : h1 > 0 && h0 === 0 ? 1 : -1;
      return { seed, flipped, winner, time: g.time / 100, hp: [h0, h1], turns, totMs, maxMs };
    }
  }
  return { seed, flipped, winner: -2, time: g.time / 100, hp: [g.p[0].hp, g.p[1].hp], turns, totMs, maxMs };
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
  const { botPaths, jobs, maxSteps } = workerData;
  const bots = botPaths.map(loadBot);
  const results = [];
  for (const { a, b, seed } of jobs) {
    const g0 = runGame(bots[a].fn, bots[b].fn, seed, false, maxSteps);
    const g1 = runGame(bots[a].fn, bots[b].fn, seed, true, maxSteps);
    results.push({ a, b, seed, g0, g1 });
  }
  parentPort.postMessage(results);
} else {
  const args = process.argv.slice(2);
  let pairs = 50; // 100 games per matchup
  let startSeed = 2000;
  let numWorkers = Math.min(os.cpus().length, 8);
  let maxSteps = 2400;
  const rawPaths = [];

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--pairs") pairs = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--max-steps") maxSteps = +args[++i];
    else rawPaths.push(args[i]);
  }

  if (rawPaths.length < 2) {
    console.log("Usage: node tools/tourney.js <bot1.js> <bot2.js> [bot3.js ...] [--pairs 50] [--start 2000] [--workers 8]");
    process.exit(1);
  }

  const botPaths = rawPaths.map(resolveBotPath);
  const bots = botPaths.map(loadBot);
  const N = bots.length;

  const jobs = [];
  for (let a = 0; a < N; a++) {
    for (let b = a + 1; b < N; b++) {
      for (let s = 0; s < pairs; s++) {
        jobs.push({ a, b, seed: startSeed + s });
      }
    }
  }

  const totalMatchups = (N * (N - 1)) / 2;
  const totalGames = jobs.length * 2;
  console.log(`Round-Robin Tournament: ${N} bots (${bots.map((b) => b.name).join(", ")})`);
  console.log(`${totalMatchups} matchups x ${pairs} pairs (${pairs * 2} games/matchup) = ${totalGames} total games on ${numWorkers} workers\n`);

  const tStart = performance.now();
  const chunks = Array.from({ length: Math.max(1, numWorkers) }, () => []);
  jobs.forEach((job, idx) => chunks[idx % chunks.length].push(job));

  Promise.all(
    chunks
      .filter((c) => c.length > 0)
      .map(
        (chunk) =>
          new Promise((resolve, reject) => {
            const w = new Worker(__filename, { workerData: { botPaths, jobs: chunk, maxSteps } });
            w.on("message", resolve);
            w.on("error", reject);
          }),
      ),
  ).then((parts) => {
    const all = parts.flat();
    const mat = Array.from({ length: N }, () =>
      Array.from({ length: N }, () => ({ w: 0, l: 0, d: 0, ww: 0, sp: 0, ll: 0 })),
    );
    const stats = bots.map((b) => ({ name: b.name, w: 0, l: 0, d: 0, totMs: 0, maxMs: 0, turns: 0 }));

    for (const { a, b, g0, g1 } of all) {
      let pairScore = 0;
      for (const g of [g0, g1]) {
        if (g.winner === 0) {
          mat[a][b].w++; mat[b][a].l++;
          stats[a].w++; stats[b].l++;
          pairScore++;
        } else if (g.winner === 1) {
          mat[a][b].l++; mat[b][a].w++;
          stats[a].l++; stats[b].w++;
          pairScore--;
        } else {
          mat[a][b].d++; mat[b][a].d++;
          stats[a].d++; stats[b].d++;
        }
        stats[a].totMs += g.totMs[0]; stats[a].turns += g.turns;
        if (g.maxMs[0] > stats[a].maxMs) stats[a].maxMs = g.maxMs[0];
        stats[b].totMs += g.totMs[1]; stats[b].turns += g.turns;
        if (g.maxMs[1] > stats[b].maxMs) stats[b].maxMs = g.maxMs[1];
      }
      if (pairScore > 0) { mat[a][b].ww++; mat[b][a].ll++; }
      else if (pairScore < 0) { mat[a][b].ll++; mat[b][a].ww++; }
      else { mat[a][b].sp++; mat[b][a].sp++; }
    }

    const lines = [];
    const elapsed = ((performance.now() - tStart) / 1000).toFixed(1);
    lines.push(`Completed ${totalGames} games in ${elapsed}s\n`);

    lines.push("=== HEAD-TO-HEAD (Trinomial Pairs: WW/Split/LL) ===");
    for (let a = 0; a < N; a++) {
      for (let b = a + 1; b < N; b++) {
        const m = mat[a][b];
        const gTot = m.w + m.l + m.d;
        const pct = (((m.w + 0.5 * m.d) / gTot) * 100).toFixed(1);
        const hi = Math.max(m.ww, m.ll);
        const pVal = binomialPValue(hi, m.ww + m.ll);
        const sig = pVal < 0.05 ? "**" : pVal < 0.10 ? "*" : "";
        lines.push(
          `${bots[a].name.padEnd(11)} vs ${bots[b].name.padEnd(11)}: ${String(m.w).padStart(3)}W-${String(m.l).padStart(3)}L-${String(m.d).padStart(2)}D (${pct.padStart(5)}%) | Pairs ${m.ww}/${m.sp}/${m.ll} | p=${pVal.toFixed(3)} ${sig}`,
        );
      }
    }

    lines.push("\n=== LEADERBOARD ===");
    const ranked = stats
      .map((s) => {
        const gTot = s.w + s.l + s.d;
        const score = (s.w + 0.5 * s.d) / gTot;
        const elo = Math.round(-400 * Math.log10(1 / Math.max(0.01, Math.min(0.99, score)) - 1));
        return { ...s, gTot, score, elo, avgMs: s.totMs / Math.max(1, s.turns) };
      })
      .sort((a, b) => b.score - a.score);

    ranked.forEach((r, idx) => {
      lines.push(
        `#${idx + 1} ${r.name.padEnd(12)} | ${(r.score * 100).toFixed(1).padStart(5)}% (${r.w}W-${r.l}L-${r.d}D) | RelElo ${(r.elo >= 0 ? "+" : "") + r.elo} | avg ${r.avgMs.toFixed(2)}ms (max ${r.maxMs.toFixed(1)}ms)`,
      );
    });

    const out = lines.join("\n");
    console.log(out);

    const logDir = path.resolve(__dirname, "..", "logs");
    fs.mkdirSync(logDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const logFile = path.join(logDir, `tourney_${stamp}.log`);
    fs.writeFileSync(logFile, out + "\n", "utf8");
    console.log(`\nLog saved: ${logFile}`);
  });
}
