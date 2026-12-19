// Are distant seed ranges independent? If arena(seed) derives layout from only part of the
// seed, "fresh" ranges collide and a confirmation is not independent of its screen.
const { arena } = require("./engine-loader");
const crypto = require("node:crypto");
const h = (m) => crypto.createHash("md5").update(JSON.stringify(m)).digest("hex").slice(0, 12);

const A = 13000000, B = 13600000, C = 13500000, D = 13400000;
console.log("map hash per seed offset, for four ranges:");
console.log("off | 13.0M      | 13.6M      | 13.5M      | 13.4M");
for (let k = 0; k < 6; k++) {
  console.log(
    String(k).padStart(3) + " | " +
    h(arena(A + k)) + " | " + h(arena(B + k)) + " | " + h(arena(C + k)) + " | " + h(arena(D + k)),
  );
}
// count collisions across a wider span: does any seed in 13.6M match a 13.0M map?
const byHash = new Map();
for (let k = 0; k < 400; k++) byHash.set(h(arena(A + k)), A + k);
let collide = 0;
for (let k = 0; k < 400; k++) if (byHash.has(h(arena(B + k))) && byHash.get(h(arena(B + k))) !== B + k) collide++;
console.log(`\n13.0M vs 13.6M over 400 seeds each: ${collide} map collisions`);
