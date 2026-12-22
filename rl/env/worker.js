"use strict";
/**
 * Parallel Node.js rollout worker for Ricochet Arena RL.
 *
 * Executes vendor/ricochet-arena/engine.js directly (zero physics drift) and
 * communicates with Python rl/env/vec_env.py over stdin/stdout binary framing.
 *
 * IMPORTANT: stdout is strictly reserved for binary protocol frames.
 * Any logging MUST go to process.stderr.
 */

const fs = require("node:fs");
const path = require("node:path");
const { arena, game, loadBot } = require("../../tools/engine-loader");
const { RL_SPEC, rlExtractObs, rlDecodeAction } = require("../features/extract");

// Parse CLI args
const args = process.argv.slice(2);
let numEnvs = 4;
let configPath = path.resolve(__dirname, "..", "configs", "default.json");
let workerId = 0;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--envs") numEnvs = parseInt(args[++i], 10);
  else if (args[i] === "--config") configPath = path.resolve(args[++i]);
  else if (args[i] === "--worker-id") workerId = parseInt(args[++i], 10);
}

const repoRoot = path.resolve(__dirname, "..", "..");
const cfg = JSON.parse(fs.readFileSync(configPath, "utf8"));

// Load league JS opponents
const leagueBots = [];
const leagueWeights = [];
let weightSum = 0;
for (const entry of cfg.league.opponents) {
  const fullPath = path.resolve(repoRoot, entry.path);
  if (!fs.existsSync(fullPath)) {
    process.stderr.write(`[worker ${workerId}] Warning: missing opponent ${fullPath}, skipping\n`);
    continue;
  }
  const bot = loadBot(fullPath);
  leagueBots.push({ name: entry.name, fn: bot.fn, path: fullPath });
  const w = Number(entry.weight) > 0 ? Number(entry.weight) : 1;
  leagueWeights.push(w);
  weightSum += w;
}
if (leagueBots.length === 0) {
  throw new Error("No valid league opponent bots found in config");
}

// Deterministic per-worker PRNG (Mulberry32)
let rngState = ((workerId + 1) * 0x9e3779b9) >>> 0;
function nextRand() {
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function nextSeed() {
  return (Math.floor(nextRand() * 0x7fffffff) + 1) >>> 0;
}
function sampleLeagueIdx() {
  let r = nextRand() * weightSum;
  for (let i = 0; i < leagueWeights.length; i++) {
    r -= leagueWeights[i];
    if (r <= 0) return i;
  }
  return leagueWeights.length - 1;
}

function effHp(p) {
  return p.hp + 0.5 * (p.shieldHp || 0) + 0.5 * (p.iceArmorHp || 0);
}

// Per-env state
const envs = new Array(numEnvs);
for (let e = 0; e < numEnvs; e++) {
  envs[e] = {
    g: null,
    seat: 0,           // 0 or 1: which tank is the RL agent
    mode: 0,           // 0 = vs JS bot, 1 = external (self-play / snapshot)
    nextMode: 0,
    oppIdx: 0,         // index into leagueBots when mode == 0
    nextOppIdx: -1,    // -1 = sample randomly from leagueWeights
    oppMem: {},
    featMemMe: {},
    featMemOpp: {},
    stepCount: 0,
    prevMeEffHp: 200,
    prevFoeEffHp: 200,
    seed: 1,
  };
}

function resetEnv(e, forcedSeed) {
  const env = envs[e];
  env.mode = env.nextMode;
  env.oppIdx =
    env.mode === 0
      ? env.nextOppIdx >= 0 && env.nextOppIdx < leagueBots.length
        ? env.nextOppIdx
        : sampleLeagueIdx()
      : -1;
  env.seat = nextRand() < 0.5 ? 0 : 1;
  env.seed = forcedSeed || nextSeed();
  const map = arena(env.seed, [0, 1]);
  env.g = game(map);
  env.oppMem = {};
  env.featMemMe = {};
  env.featMemOpp = {};
  env.stepCount = 0;
  env.prevMeEffHp = effHp(env.g.p[env.seat]);
  env.prevFoeEffHp = effHp(env.g.p[1 - env.seat]);
}

// Protocol constants
const OP_RESET = 1;
const OP_STEP = 2;
const OP_SET_OPP = 3;
const OP_CLOSE = 255;

const OBS_FLOATS = RL_SPEC.TOTAL_FLOATS;
const OBS_BYTES = OBS_FLOATS * 4;
const INFO_FLOATS = 8;

// Pre-allocated response buffers for zero GC pressure
const resetRespBytes = numEnvs * (OBS_BYTES * 2 + 4 * 4);
const resetRespBuf = Buffer.allocUnsafe(resetRespBytes);

const stepRespBytes =
  numEnvs * OBS_BYTES +      // obs_me
  numEnvs * OBS_BYTES +      // obs_opp
  numEnvs * 4 +              // rewards (f32)
  numEnvs * 1 +              // dones (u8)
  numEnvs * INFO_FLOATS * 4; // infos (f32[K, 8])
const stepRespBuf = Buffer.allocUnsafe(stepRespBytes);

function writeAll(buf) {
  let off = 0;
  while (off < buf.length) {
    try {
      const n = fs.writeSync(1, buf, off, buf.length - off);
      off += n;
    } catch (err) {
      if (err.code === "EAGAIN") continue;
      throw err;
    }
  }
}

function fillObs(env, meBuf, oppBuf) {
  const sMe = env.g.view(env.seat);
  rlExtractObs(sMe, env.featMemMe, meBuf);
  let ultOpp = 0;
  if (env.mode === 1) {
    const sOpp = env.g.view(1 - env.seat);
    rlExtractObs(sOpp, env.featMemOpp, oppBuf);
    ultOpp = sOpp.me.ultReady ? 1 : 0;
  } else {
    oppBuf.fill(0);
  }
  return {
    ultMe: sMe.me.ultReady ? 1 : 0,
    ultOpp,
    isFirst: sMe.t < 0.05 ? 1 : 0,
  };
}

function handleReset(payload) {
  // payload: int32 seedBase, uint8 mode[K], int16 oppIdx[K]
  const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  let off = 0;
  const seedBase = dv.getInt32(off, true); off += 4;
  for (let e = 0; e < numEnvs; e++) {
    envs[e].nextMode = dv.getUint8(off); off += 1;
  }
  for (let e = 0; e < numEnvs; e++) {
    envs[e].nextOppIdx = dv.getInt16(off, true); off += 2;
  }

  let outOff = 0;
  const obsMeAll = new Float32Array(resetRespBuf.buffer, resetRespBuf.byteOffset, numEnvs * OBS_FLOATS);
  outOff += numEnvs * OBS_BYTES;
  const obsOppAll = new Float32Array(resetRespBuf.buffer, resetRespBuf.byteOffset + outOff, numEnvs * OBS_FLOATS);
  outOff += numEnvs * OBS_BYTES;
  const metaAll = new Float32Array(resetRespBuf.buffer, resetRespBuf.byteOffset + outOff, numEnvs * 4);

  for (let e = 0; e < numEnvs; e++) {
    const s = seedBase > 0 ? (seedBase + e * 7919) >>> 0 : 0;
    resetEnv(e, s);
    const meSlice = obsMeAll.subarray(e * OBS_FLOATS, (e + 1) * OBS_FLOATS);
    const oppSlice = obsOppAll.subarray(e * OBS_FLOATS, (e + 1) * OBS_FLOATS);
    const m = fillObs(envs[e], meSlice, oppSlice);
    metaAll[e * 4 + 0] = m.ultMe;
    metaAll[e * 4 + 1] = m.ultOpp;
    metaAll[e * 4 + 2] = m.isFirst;
    metaAll[e * 4 + 3] = envs[e].seat;
  }
  writeAll(resetRespBuf);
}

function handleStep(payload) {
  // payload: f32 shapingWeight, then K * (6 f32 actMe + 6 f32 actOpp)
  const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const shapingWeight = dv.getFloat32(0, true);
  const acts = new Float32Array(numEnvs * 12);
  for (let i = 0; i < acts.length; i++) {
    acts[i] = dv.getFloat32(4 + i * 4, true);
  }

  let outOff = 0;
  const obsMeAll = new Float32Array(stepRespBuf.buffer, stepRespBuf.byteOffset + outOff, numEnvs * OBS_FLOATS);
  outOff += numEnvs * OBS_BYTES;
  const obsOppAll = new Float32Array(stepRespBuf.buffer, stepRespBuf.byteOffset + outOff, numEnvs * OBS_FLOATS);
  outOff += numEnvs * OBS_BYTES;
  const rewards = new Float32Array(stepRespBuf.buffer, stepRespBuf.byteOffset + outOff, numEnvs);
  outOff += numEnvs * 4;
  const infos = new Float32Array(stepRespBuf.buffer, stepRespBuf.byteOffset + outOff, numEnvs * INFO_FLOATS);
  outOff += numEnvs * INFO_FLOATS * 4;
  const dones = new Uint8Array(stepRespBuf.buffer, stepRespBuf.byteOffset + outOff, numEnvs);

  for (let e = 0; e < numEnvs; e++) {
    const env = envs[e];
    const g = env.g;
    const seat = env.seat;
    const oppSeat = 1 - seat;

    const aBase = e * 12;
    const actMe = rlDecodeAction(
      acts[aBase + 0], acts[aBase + 1], acts[aBase + 2],
      acts[aBase + 3] > 0.5, acts[aBase + 4] > 0.5, acts[aBase + 5]
    );

    let actOpp;
    if (env.mode === 1) {
      actOpp = rlDecodeAction(
        acts[aBase + 6], acts[aBase + 7], acts[aBase + 8],
        acts[aBase + 9] > 0.5, acts[aBase + 10] > 0.5, acts[aBase + 11]
      );
    } else {
      const oppView = g.view(oppSeat);
      actOpp = leagueBots[env.oppIdx].fn(oppView, env.oppMem);
    }

    const pair = seat === 0 ? [actMe, actOpp] : [actOpp, actMe];
    const done = g.step(pair);
    env.stepCount++;

    const meP = g.p[seat];
    const foeP = g.p[oppSeat];
    const curMeEff = effHp(meP);
    const curFoeEff = effHp(foeP);

    const dmgDealt = Math.max(0, env.prevFoeEffHp - curFoeEff);
    const dmgTaken = Math.max(0, env.prevMeEffHp - curMeEff);
    env.prevMeEffHp = curMeEff;
    env.prevFoeEffHp = curFoeEff;

    let rew = shapingWeight * ((dmgDealt - dmgTaken) / 200.0) * 0.5;
    let won = 0, draw = 0;
    const epLen = env.stepCount;
    const hpDiff = meP.hp - foeP.hp;
    const usedOppIdx = env.oppIdx;

    if (done) {
      const w = g.winner;
      if (w === meP.id) {
        rew += 1.0;
        won = 1;
      } else if (w === null) {
        draw = 1;
      } else {
        rew -= 1.0;
      }
      resetEnv(e, 0);
    }

    const meSlice = obsMeAll.subarray(e * OBS_FLOATS, (e + 1) * OBS_FLOATS);
    const oppSlice = obsOppAll.subarray(e * OBS_FLOATS, (e + 1) * OBS_FLOATS);
    const m = fillObs(env, meSlice, oppSlice);

    rewards[e] = rew;
    dones[e] = done ? 1 : 0;

    const iBase = e * INFO_FLOATS;
    infos[iBase + 0] = m.ultMe;
    infos[iBase + 1] = m.ultOpp;
    infos[iBase + 2] = m.isFirst;
    infos[iBase + 3] = won;
    infos[iBase + 4] = draw;
    infos[iBase + 5] = epLen;
    infos[iBase + 6] = hpDiff;
    infos[iBase + 7] = usedOppIdx;
  }

  writeAll(stepRespBuf);
}

function handleSetOpp(payload) {
  const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  let off = 0;
  for (let e = 0; e < numEnvs; e++) {
    envs[e].nextMode = dv.getUint8(off); off += 1;
  }
  for (let e = 0; e < numEnvs; e++) {
    envs[e].nextOppIdx = dv.getInt16(off, true); off += 2;
  }
  writeAll(Buffer.from([1]));
}

// Buffered binary stdin reader
let rxBuf = Buffer.alloc(0);
process.stdin.on("data", (chunk) => {
  rxBuf = rxBuf.length === 0 ? Buffer.from(chunk) : Buffer.concat([rxBuf, chunk]);
  while (rxBuf.length >= 5) {
    const hdr = new DataView(rxBuf.buffer, rxBuf.byteOffset, 5);
    const op = hdr.getUint8(0);
    const len = hdr.getUint32(1, true);
    if (rxBuf.length < 5 + len) break;
    const payload = rxBuf.subarray(5, 5 + len);
    rxBuf = rxBuf.subarray(5 + len);

    if (op === OP_RESET) {
      handleReset(payload);
    } else if (op === OP_STEP) {
      handleStep(payload);
    } else if (op === OP_SET_OPP) {
      handleSetOpp(payload);
    } else if (op === OP_CLOSE) {
      process.exit(0);
    } else {
      process.stderr.write(`[worker ${workerId}] Unknown opcode ${op}\n`);
      process.exit(1);
    }
  }
});

process.stdin.on("end", () => process.exit(0));
