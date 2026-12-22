"use strict";
/**
 * Exact 1-game-at-a-time replay recorder bridge between engine.js (gen34) and Python (GPU NN).
 * Plays paired seeds (each seed twice: NN as Seat 0 and NN as Seat 1) and records exact action tapes!
 */
const fs = require("node:fs");
const path = require("node:path");
const { arena, game, loadBot } = require("../../tools/engine-loader");
const { RL_SPEC, rlExtractObs, rlDecodeAction } = require("../features/extract");

const args = process.argv.slice(2);
let oppPath = "bot.js";
let numPairs = 50;
let startSeed = 950000;
let outPath = "replays/ppo_v3_vs_gen34_100g.json";
let nnName = "PPO-V3";
let oppName = "GEN34";

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--opp") oppPath = args[++i];
  else if (args[i] === "--pairs") numPairs = parseInt(args[++i], 10);
  else if (args[i] === "--seed") startSeed = parseInt(args[++i], 10);
  else if (args[i] === "--out") outPath = args[++i];
  else if (args[i] === "--nn-name") nnName = args[++i];
  else if (args[i] === "--opp-name") oppName = args[++i];
}

const repoRoot = path.resolve(__dirname, "..", "..");
const oppBot = loadBot(path.resolve(repoRoot, oppPath));

// Synchronous binary read from fd 0 (stdin) and write to fd 1 (stdout)
function readExactSync(n) {
  const buf = Buffer.allocUnsafe(n);
  let off = 0;
  while (off < n) {
    const r = fs.readSync(0, buf, off, n - off, null);
    if (r === 0) throw new Error("EOF on stdin");
    off += r;
  }
  return buf;
}

const obsBuf = new Float32Array(RL_SPEC.TOTAL_FLOATS);
const obsRaw = Buffer.from(obsBuf.buffer);
const metaBuf = new Float32Array(2); // [ultReady, isFirstTurn]
const metaRaw = Buffer.from(metaBuf.buffer);
const doneFlag = Buffer.alloc(1);

const num = (v) => (Number.isFinite(v) ? v : 0);
const mastMap = { lava: 0, storm: 1, ice: 2 };
function packAct(a) {
  return [
    num(a.dx || 0),
    num(a.dy || 0),
    num(a.angle || 0),
    a.fire ? 1 : 0,
    a.ult ? 1 : 0,
    mastMap[a.mastery] ?? 0,
  ];
}

const games = [];
let nnWins = 0, oppWins = 0, draws = 0;

for (let pi = 0; pi < numPairs; pi++) {
  const seed = (startSeed + pi * 997 + 1) >>> 0;
  for (let nnSeat = 0; nnSeat < 2; nnSeat++) {
    const map = arena(seed, [0, 1]);
    const g = game(map);
    const oppMem = {};
    const fMem = {};
    const actions = [];
    let step = 0;

    while (true) {
      const v0 = g.view(0);
      const v1 = g.view(1);
      const vNN = nnSeat === 0 ? v0 : v1;
      const vOpp = nnSeat === 0 ? v1 : v0;

      // Send [1 byte continue=1] + [2 float32 meta] + [7248 float32 obs] to Python
      rlExtractObs(vNN, fMem, obsBuf);
      metaBuf[0] = vNN.me.ultReady ? 1 : 0;
      metaBuf[1] = vNN.t < 0.05 ? 1 : 0;
      doneFlag[0] = 1;
      fs.writeSync(1, doneFlag);
      fs.writeSync(1, metaRaw);
      fs.writeSync(1, obsRaw);

      // Receive 6 float32s from Python: [moveIdx, aimBin, aimDelta, fire, ult, masteryIdx]
      const actBytes = readExactSync(24);
      const dv = new DataView(actBytes.buffer, actBytes.byteOffset, 24);
      const aNN = rlDecodeAction(
        dv.getFloat32(0, true),
        dv.getFloat32(4, true),
        dv.getFloat32(8, true),
        dv.getFloat32(12, true) > 0.5,
        dv.getFloat32(16, true) > 0.5,
        dv.getFloat32(20, true)
      );
      const aOpp = oppBot.fn(vOpp, oppMem);

      const a0 = nnSeat === 0 ? aNN : aOpp;
      const a1 = nnSeat === 0 ? aOpp : aNN;
      actions.push([packAct(a0), packAct(a1)]);

      step++;
      if (g.step([a0, a1])) break;
    }

    const winnerId = g.winner;
    const nnId = g.p[nnSeat].id;
    let outcome = "draw";
    if (winnerId === nnId) { outcome = "nn"; nnWins++; }
    else if (winnerId !== null) { outcome = "opp"; oppWins++; }
    else { draws++; }

    games.push({
      id: games.length + 1,
      seed,
      nnSeat,
      names: nnSeat === 0 ? [nnName, oppName] : [oppName, nnName],
      outcome,
      winnerName: outcome === "nn" ? nnName : outcome === "opp" ? oppName : "DRAW",
      steps: step,
      duration: Math.round(g.time) / 100,
      finalHp: [Math.round(g.p[0].hp), Math.round(g.p[1].hp)],
      masteries: [g.p[0].mastery || "lava", g.p[1].mastery || "lava"],
      actions,
    });

    if (games.length % 10 === 0) {
      process.stderr.write(`[replay_runner] ${games.length}/${numPairs * 2} games | ${nnName} ${nnWins}W-${oppWins}L-${draws}D\n`);
    }
  }
}

// Signal Python we are done
doneFlag[0] = 0;
fs.writeSync(1, doneFlag);

const outAbs = path.resolve(repoRoot, outPath);
fs.mkdirSync(path.dirname(outAbs), { recursive: true });
const payload = {
  nnName,
  oppName,
  numGames: games.length,
  summary: { nnWins, oppWins, draws },
  games,
};
fs.writeFileSync(outAbs, JSON.stringify(payload));
process.stderr.write(`[replay_runner] Saved ${games.length} games (${(fs.statSync(outAbs).size / 1024).toFixed(1)} KB) to ${outAbs}\n`);
