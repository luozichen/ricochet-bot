// Are two seed ranges independent in map space?
//   cp to tools/ then: node tools/probe_map_ranges.js [startA] [startB] [span]
//   e.g. node tools/probe_map_ranges.js 13000000 13600000 400
// Run it from the repo root, not the scratch dir (it needs tools/engine-loader.js).
//
// Why: at +10..20 Elo a "confirmed on a fresh range" claim is only independent if the two
// ranges generate DIFFERENT maps -- arena(seed) may derive the layout from only part of the
// seed, so two ranges 600k apart can collide. Require 0 collisions before calling a
// confirmation independent.
const { arena } = require("./engine-loader");
const crypto = require("node:crypto");
const h = (m) => crypto.createHash("md5").update(JSON.stringify(m)).digest("hex").slice(0, 12);

const A = process.argv[2] ? +process.argv[2] : 13000000;
const B = process.argv[3] ? +process.argv[3] : 13600000;
const SPAN = process.argv[4] ? +process.argv[4] : 400;

console.log(`map hashes: ${A} vs ${B}`);
for (let k = 0; k < 4; k++) console.log(`  off ${k}: ${h(arena(A + k))}  ${h(arena(B + k))}`);

const byHash = new Map();
for (let k = 0; k < SPAN; k++) byHash.set(h(arena(A + k)), A + k);
let collide = 0;
for (let k = 0; k < SPAN; k++) {
  const key = h(arena(B + k));
  if (byHash.has(key) && byHash.get(key) !== B + k) collide++;
}
console.log(`${A} vs ${B} over ${SPAN} seeds each: ${collide} map collisions (0 = independent)`);
