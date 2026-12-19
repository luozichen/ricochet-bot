// tools/nfc.js — no-functional-change check.
// Runs the same maps through two bots with a fixed idle opponent and reports whether
// they EVER make a different decision. A candidate that never diverges cannot win an
// SPRT, so this tells an inert patch apart from a losing one.
// usage: node tools/nfc.js <cand.js> <base.js> [--games 20] [--start 13000000] [--max-steps 6000]
const { arena, game, loadBot, fastView } = require("./engine-loader");

function arg(name, dflt) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? +process.argv[i + 1] : dflt;
}

const A = loadBot(process.argv[2]);
const B = loadBot(process.argv[3]);
const games = arg("--games", 20);
const start = arg("--start", 13000000);
const maxSteps = arg("--max-steps", 6000);
const IDLE = { dx: 0, dy: 0, angle: 0, fire: false };

let identical = 0, diverged = 0, diffTurns = 0, first = null, turnsTotal = 0;
for (let k = 0; k < games; k++) {
  const seed = start + k;
  const g1 = game(arena(seed)), g2 = game(arena(seed));
  const mem1 = {}, mem2 = {};
  let done1 = false, done2 = false, seen = false;
  for (let step = 0; step < maxSteps; step++) {
    if (done1 && done2) break;
    const a1 = done1 ? IDLE : A.fn(fastView(g1, 0), mem1);
    const a2 = done2 ? IDLE : B.fn(fastView(g2, 0), mem2);
    if (!done1 && !done2) {
      turnsTotal++;
      if (JSON.stringify(a1) !== JSON.stringify(a2)) {
        diffTurns++;
        if (!seen) { seen = true; if (!first) first = { seed, step, a1, a2 }; }
      }
    }
    if (!done1) done1 = g1.step([a1, IDLE]);
    if (!done2) done2 = g2.step([a2, IDLE]);
  }
  seen ? diverged++ : identical++;
}

console.log(`${A.name} vs ${B.name}: ${identical}/${games} games with ZERO decision divergence` +
  ` (${diverged} games diverged, ${diffTurns}/${turnsTotal} turns differed)`);
if (first) console.log(`first divergence: seed ${first.seed} turn ${first.step} :: ${JSON.stringify(first.a1)} vs ${JSON.stringify(first.a2)}`);
