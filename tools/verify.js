"use strict";
const A = require("node:assert/strict");
const { arena, game, loadBot } = require("./engine-loader");

const bot = loadBot(process.argv[2] || "bot.js");
const opps = ["rush.js", "sniper.js", "phantom.js", "guardian.js"].map(loadBot);

function runStrict(botA, botB, seed, flipped, maxSteps) {
  const map = arena(seed);
  if (flipped) map.start.reverse();
  const g = game(map);
  const fns = [botA.fn, botB.fn];
  const mem = [{}, {}];
  let totMs = 0, maxMs = 0, turns = 0;
  for (let step = 0; step < maxSteps; step++) {
    turns++;
    const actions = [null, null];
    for (let i = 0; i < 2; i++) {
      const t0 = performance.now();
      const a = fns[i](g.view(i), mem[i]);
      const dt = performance.now() - t0;
      if (i === 0) { totMs += dt; if (dt > maxMs) maxMs = dt; }
      if (!a || ![a.dx, a.dy, a.angle].every(Number.isFinite) || ![true, false, 0, 1].includes(a.fire)) {
        throw new Error(`Invalid action on seed ${seed}: ${JSON.stringify(a)}`);
      }
      actions[i] = a;
    }
    if (g.step(actions)) {
      const h0 = g.p[0].hp, h1 = g.p[1].hp;
      return { winner: h0 > 0 && h1 === 0 ? 0 : h1 > 0 && h0 === 0 ? 1 : -1, time: g.time, hp: [h0, h1], totMs, maxMs, turns };
    }
  }
  return { winner: -2, time: g.time, hp: [g.p[0].hp, g.p[1].hp], totMs, maxMs, turns };
}

console.log(`Target: ${bot.name}.js | Size: ${bot.size} bytes (${(bot.size / 1024).toFixed(2)} KiB / 128 KiB limit)`);
A(bot.size < 128 * 1024, "Exceeds 128 KiB limit!");

for (const seed of [1, 42, 777, 9999]) {
  const r1 = runStrict(bot, opps[1], seed, false, 2400);
  const r2 = runStrict(bot, opps[1], seed, false, 2400);
  A.deepEqual({ w: r1.winner, t: r1.time, hp: r1.hp }, { w: r2.winner, t: r2.time, hp: r2.hp });
}
console.log("Determinism check: PASSED (4/4 bit-identical replays)");

for (const opp of opps) {
  let w = 0, l = 0, d = 0, maxMs = 0, totMs = 0, turns = 0;
  for (let s = 200; s < 215; s++) {
    for (const flip of [false, true]) {
      const r = runStrict(bot, opp, s, flip, 2400);
      if (r.winner === 0) w++;
      else if (r.winner === 1) l++;
      else d++;
      if (r.maxMs > maxMs) maxMs = r.maxMs;
      totMs += r.totMs;
      turns += r.turns;
    }
  }
  console.log(`vs ${opp.name.padEnd(7)} (30 games): ${w}W-${l}L-${d}D | avg ${(totMs / turns).toFixed(2)}ms, max ${maxMs.toFixed(1)}ms`);
  A(maxMs < 600, `Turn exceeded 600ms timeout (${maxMs}ms)!`);
}
console.log("All compliance, determinism, and speed checks PASSED!");
