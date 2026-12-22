"use strict";
/**
 * Fast async ONNX Runtime CPU evaluator for RicochetNet (.onnx).
 *
 * Plays paired seed matches (seat-swapped) against any JS opponent bot
 * (e.g. bot.js, judy/bot2.js, presets) using onnxruntime-node.
 *
 * Requires: npm install onnxruntime-node
 * Usage:
 *   node rl/eval/eval_onnx.js rl/exported/model.onnx bot.js --pairs 100 --start 900000
 */

const path = require("node:path");
const { arena, game, loadBot } = require("../../tools/engine-loader");
const { RL_SPEC, rlExtractObs, rlDecodeAction } = require("../features/extract");

let ort;
try {
  ort = require("onnxruntime-node");
} catch (err) {
  console.error("Missing dependency `onnxruntime-node`. Install with: npm install onnxruntime-node");
  process.exit(1);
}

function argmax(arr) {
  let best = 0, bestV = arr[0];
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > bestV) {
      bestV = arr[i];
      best = i;
    }
  }
  return best;
}

async function decideOnnx(session, s, featMem, obsBuf) {
  rlExtractObs(s, featMem, obsBuf);
  const scalars = obsBuf.subarray(RL_SPEC.OFF_SCALAR, RL_SPEC.OFF_GRID);
  const grid = obsBuf.subarray(RL_SPEC.OFF_GRID, RL_SPEC.OFF_ENT);
  const entities = obsBuf.subarray(RL_SPEC.OFF_ENT, RL_SPEC.OFF_MASK);
  const mask = obsBuf.subarray(RL_SPEC.OFF_MASK, RL_SPEC.TOTAL_FLOATS);

  const feeds = {
    scalars: new ort.Tensor("float32", scalars, [1, RL_SPEC.SCALAR_DIM]),
    grid: new ort.Tensor("float32", grid, [1, RL_SPEC.GRID_C, RL_SPEC.GRID_S, RL_SPEC.GRID_S]),
    entities: new ort.Tensor("float32", entities, [1, RL_SPEC.MAX_ENT, RL_SPEC.ENT_DIM]),
    entity_mask: new ort.Tensor("float32", mask, [1, RL_SPEC.MASK_LEN]),
  };
  const out = await session.run(feeds);

  const moveIdx = argmax(out.move_logits.data);
  const aimBin = argmax(out.aim_bin_logits.data);
  const aimDelta = out.aim_delta_means.data[aimBin];
  const fire = out.fire_logits.data[1] > out.fire_logits.data[0];
  const ult = s.me.ultReady && (out.ult_logits.data[1] > out.ult_logits.data[0]);
  const masteryIdx = argmax(out.mastery_logits.data);
  return rlDecodeAction(moveIdx, aimBin, aimDelta, fire, ult, masteryIdx);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.log("Usage: node rl/eval/eval_onnx.js <model.onnx> <opp.js> [--pairs 100] [--start 900000]");
    process.exit(1);
  }
  const onnxPath = path.resolve(args[0]);
  const oppBot = loadBot(args[1]);
  let pairs = 50;
  let startSeed = 900000;
  let threads = 1;

  for (let i = 2; i < args.length; i++) {
    if (args[i] === "--pairs") pairs = parseInt(args[++i], 10);
    else if (args[i] === "--start") startSeed = parseInt(args[++i], 10);
    else if (args[i] === "--threads") threads = parseInt(args[++i], 10);
  }

  const session = await ort.InferenceSession.create(onnxPath, {
    executionProviders: ["cpu"],
    intraOpNumThreads: threads,
  });

  const obsBuf = new Float32Array(RL_SPEC.TOTAL_FLOATS);
  let wins = 0, draws = 0, losses = 0, totalTurns = 0, infMs = 0;

  for (let p = 0; p < pairs; p++) {
    const seed = startSeed + p;
    for (let seat = 0; seat < 2; seat++) {
      const g = game(arena(seed, [0, 1]));
      const featMem = {}, oppMem = {};
      while (true) {
        const vMe = g.view(seat);
        const vOpp = g.view(1 - seat);
        const t0 = performance.now();
        const aMe = await decideOnnx(session, vMe, featMem, obsBuf);
        infMs += performance.now() - t0;
        totalTurns++;
        const aOpp = oppBot.fn(vOpp, oppMem);
        const pair = seat === 0 ? [aMe, aOpp] : [aOpp, aMe];
        if (g.step(pair)) break;
      }
      const w = g.winner;
      const myId = g.p[seat].id;
      if (w === myId) wins++;
      else if (w === null) draws++;
      else losses++;
    }
    const played = (p + 1) * 2;
    const score = ((wins + 0.5 * draws) / played * 100).toFixed(1);
    process.stdout.write(
      `\r[eval_onnx] ${played}/${pairs * 2}g W/D/L=${wins}/${draws}/${losses} (${score}%) avg=${(infMs / totalTurns).toFixed(2)}ms/turn   `
    );
  }
  console.log("");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
