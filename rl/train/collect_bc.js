"use strict";
/**
 * Multi-threaded Behavior Cloning dataset collector.
 *
 * Plays `teacher` (default: bot.js = gen34_nnue5) against a diverse opponent pool
 * using vendor/ricochet-arena/engine.js and writes a memmap-ready binary file:
 *
 *   Header (16 bytes):
 *     bytes 0..3   : ASCII "RCBC"
 *     uint32 LE    : version = 1
 *     uint32 LE    : num_samples
 *     uint32 LE    : floats_per_sample = 6633 (6624 obs + 8 target + 1 outcome)
 *   Body:
 *     float32[num_samples, 6633]
 *       [0..6623]  : packed canonical observation (rlExtractObs)
 *       [6624]     : moveIdx (0..16)
 *       [6625]     : aimBin  (0..63)
 *       [6626]     : aimDelta (-1..1)
 *       [6627]     : fire (0/1)
 *       [6628]     : ult  (0/1)
 *       [6629]     : masteryIdx (0..2)
 *       [6630]     : ultReady (0/1)
 *       [6631]     : isFirstTurn (0/1)
 *       [6632]     : outcome (+1 win, 0 draw, -1 loss)
 */

const fs = require("node:fs");
const path = require("node:path");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");

const { RL_SPEC } = require("../features/extract");
const FLOATS_PER_SAMPLE = RL_SPEC.TOTAL_FLOATS + 9; // 6633
const BYTES_PER_SAMPLE = FLOATS_PER_SAMPLE * 4;

if (isMainThread) {
  const args = process.argv.slice(2);
  let numGames = 400;
  let numWorkers = 8;
  let startSeed = 100000;
  let teacherPath = "bot.js";
  let configPath = path.resolve(__dirname, "..", "configs", "default.json");
  let outPath = path.resolve(__dirname, "..", "data", "bc_gen34.bin");
  let maxSamples = 0; // 0 = unlimited
  let subsample = 1;  // keep every N-th turn (always keeps Turn 1, fire, and ult turns)
  let onlyWins = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--games") numGames = parseInt(args[++i], 10);
    else if (args[i] === "--workers") numWorkers = parseInt(args[++i], 10);
    else if (args[i] === "--seed") startSeed = parseInt(args[++i], 10);
    else if (args[i] === "--teacher") teacherPath = args[++i];
    else if (args[i] === "--config") configPath = path.resolve(args[++i]);
    else if (args[i] === "--out") outPath = path.resolve(args[++i]);
    else if (args[i] === "--max-samples") maxSamples = parseInt(args[++i], 10);
    else if (args[i] === "--subsample") subsample = Math.max(1, parseInt(args[++i], 10));
    else if (args[i] === "--only-wins") onlyWins = true;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const fd = fs.openSync(outPath, "w");
  const header = Buffer.alloc(16);
  header.write("RCBC", 0, 4, "ascii");
  header.writeUInt32LE(1, 4);
  header.writeUInt32LE(0, 8);
  header.writeUInt32LE(FLOATS_PER_SAMPLE, 12);
  fs.writeSync(fd, header, 0, 16, 0);

  const actualWorkers = Math.min(numWorkers, numGames);
  const perWorker = Math.ceil(numGames / actualWorkers);
  let totalGames = 0;
  let totalSamples = 0;
  let totalWins = 0;
  let totalDraws = 0;
  let doneWorkers = 0;
  let writePos = 16;
  const t0 = Date.now();

  console.log(
    `[collect_bc] teacher=${teacherPath} games=${numGames} workers=${actualWorkers} subsample=${subsample} out=${outPath}`
  );

  for (let w = 0; w < actualWorkers; w++) {
    const gStart = w * perWorker;
    const gEnd = Math.min(numGames, gStart + perWorker);
    if (gStart >= gEnd) {
      doneWorkers++;
      continue;
    }
    const worker = new Worker(__filename, {
      workerData: {
        workerId: w,
        gStart,
        gEnd,
        startSeed,
        teacherPath,
        configPath,
        subsample,
        onlyWins,
      },
    });
    worker.on("message", (msg) => {
      if (msg.type === "chunk") {
        if (maxSamples > 0 && totalSamples >= maxSamples) return;
        let samples = msg.samples;
        let buf = Buffer.from(msg.buffer);
        if (maxSamples > 0 && totalSamples + samples > maxSamples) {
          samples = maxSamples - totalSamples;
          buf = buf.subarray(0, samples * BYTES_PER_SAMPLE);
        }
        fs.writeSync(fd, buf, 0, buf.length, writePos);
        writePos += buf.length;
        totalSamples += samples;
        totalGames += msg.games;
        totalWins += msg.wins;
        totalDraws += msg.draws;
        const sec = ((Date.now() - t0) / 1000).toFixed(1);
        const wr = totalGames > 0 ? ((totalWins + 0.5 * totalDraws) / totalGames * 100).toFixed(1) : "0.0";
        process.stdout.write(
          `\r[collect_bc] games=${totalGames}/${numGames} samples=${totalSamples} wr=${wr}% (${sec}s)   `
        );
      } else if (msg.type === "done") {
        doneWorkers++;
        if (doneWorkers === actualWorkers) {
          header.writeUInt32LE(totalSamples, 8);
          fs.writeSync(fd, header, 0, 16, 0);
          fs.closeSync(fd);
          const mb = ((16 + totalSamples * BYTES_PER_SAMPLE) / (1024 * 1024)).toFixed(1);
          console.log(`\n[collect_bc] Done! ${totalSamples} samples written (${mb} MB) to ${outPath}`);
        }
      }
    });
    worker.on("error", (err) => {
      console.error(`[collect_bc] Worker ${w} error:`, err);
      process.exit(1);
    });
  }
} else {
  const { arena, game, loadBot } = require("../../tools/engine-loader");
  const { rlExtractObs, rlEncodeAction } = require("../features/extract");
  const { workerId, gStart, gEnd, startSeed, teacherPath, configPath, subsample, onlyWins } = workerData;

  const repoRoot = path.resolve(__dirname, "..", "..");
  const cfg = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const teacher = loadBot(path.resolve(repoRoot, teacherPath));

  const opps = [];
  const weights = [];
  let wSum = 0;
  for (const e of cfg.league.opponents) {
    const p = path.resolve(repoRoot, e.path);
    if (!fs.existsSync(p)) continue;
    opps.push({ name: e.name, fn: loadBot(p).fn, path: p });
    const w = Number(e.weight) > 0 ? Number(e.weight) : 1;
    weights.push(w);
    wSum += w;
  }

  let rngState = ((workerId + 7) * 0x9e3779b9 + startSeed) >>> 0;
  function rand() {
    rngState = (rngState + 0x6d2b79f5) >>> 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function pickOpp() {
    let r = rand() * wSum;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) return opps[i];
    }
    return opps[opps.length - 1];
  }

  const FLUSH_GAMES = 8;
  const obsScratch = new Float32Array(RL_SPEC.TOTAL_FLOATS);
  let batchFrames = [];
  let batchGames = 0;
  let batchWins = 0;
  let batchDraws = 0;

  function flush() {
    if (batchFrames.length === 0 && batchGames === 0) return;
    const out = new Float32Array(batchFrames.length * FLOATS_PER_SAMPLE);
    for (let i = 0; i < batchFrames.length; i++) {
      out.set(batchFrames[i], i * FLOATS_PER_SAMPLE);
    }
    parentPort.postMessage(
      {
        type: "chunk",
        buffer: out.buffer,
        samples: batchFrames.length,
        games: batchGames,
        wins: batchWins,
        draws: batchDraws,
      },
      [out.buffer]
    );
    batchFrames = [];
    batchGames = 0;
    batchWins = 0;
    batchDraws = 0;
  }

  for (let gi = gStart; gi < gEnd; gi++) {
    const seed = (startSeed + gi * 997 + 1) >>> 0;
    const opp = pickOpp();
    const isMirror = path.resolve(opp.path) === path.resolve(teacher.path);
    const teacherSeat = gi & 1;

    const map = arena(seed, [0, 1]);
    const g = game(map);
    const mem0 = {}, mem1 = {};
    const fMem0 = {}, fMem1 = {};
    const recSeats = isMirror ? [0, 1] : [teacherSeat];
    const epFrames = { 0: [], 1: [] };

    let step = 0;
    while (true) {
      const v0 = g.view(0);
      const v1 = g.view(1);
      const a0 = (teacherSeat === 0 || isMirror) ? teacher.fn(v0, mem0) : opp.fn(v0, mem0);
      const a1 = (teacherSeat === 1 || isMirror) ? teacher.fn(v1, mem1) : opp.fn(v1, mem1);

      for (const seat of recSeats) {
        const s = seat === 0 ? v0 : v1;
        const a = seat === 0 ? a0 : a1;
        const keep = step === 0 || a.fire || a.ult || (step % subsample === 0);
        if (keep) {
          rlExtractObs(s, seat === 0 ? fMem0 : fMem1, obsScratch);
          const enc = rlEncodeAction(a);
          const row = new Float32Array(FLOATS_PER_SAMPLE);
          row.set(obsScratch, 0);
          const off = RL_SPEC.TOTAL_FLOATS;
          row[off + 0] = enc.moveIdx;
          row[off + 1] = enc.aimBin;
          row[off + 2] = enc.aimDelta;
          row[off + 3] = enc.fire;
          row[off + 4] = enc.ult;
          row[off + 5] = enc.masteryIdx;
          row[off + 6] = s.me.ultReady ? 1 : 0;
          row[off + 7] = s.t < 0.05 ? 1 : 0;
          row[off + 8] = 0; // outcome filled at end of episode
          epFrames[seat].push(row);
        }
      }

      step++;
      if (g.step([a0, a1])) break;
    }

    const winnerId = g.winner;
    const tId = g.p[teacherSeat].id;
    batchGames++;
    if (winnerId === tId) batchWins++;
    else if (winnerId === null) batchDraws++;

    for (const seat of recSeats) {
      const myId = g.p[seat].id;
      const outcome = winnerId === myId ? 1.0 : winnerId === null ? 0.0 : -1.0;
      if (onlyWins && outcome <= 0) continue;
      for (const row of epFrames[seat]) {
        row[RL_SPEC.TOTAL_FLOATS + 8] = outcome;
        batchFrames.push(row);
      }
    }

    if (batchGames >= FLUSH_GAMES) flush();
  }
  flush();
  parentPort.postMessage({ type: "done" });
}
