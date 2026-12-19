// How often does gen30_ember_mech's mastery rule pick storm (>90px closer storm zone)
// and therefore become a legal target for fire-bomb splash (engine skips lava mastery only)?
// Also: how much of the game is spent inside a fire-ult window where 4x rate + bombs apply.
const { arena, game, RULES } = require("./engine-loader");

let storm = 0, lava = 0, n = 4000;
for (let seed = 13000000; seed < 13000000 + n; seed++) {
  const m = arena(seed);
  const me = { x: m.start[0][0], y: m.start[0][1] };
  let dLava = 1e9, dStorm = 1e9;
  for (const z of m.zones) {
    const cx = z.x + z.w * 0.5, cy = z.y + z.h * 0.5;
    const d = Math.hypot(cx - me.x, cy - me.y);
    if (z.type === "lava" && d < dLava) dLava = d;
    else if (z.type === "storm" && d < dStorm) dStorm = d;
  }
  if (dStorm + 90 < dLava) storm++; else lava++;
}
console.log(`mastery pick at spawn, ${n} seeds: lava ${(lava / n * 100).toFixed(1)}% | storm ${(storm / n * 100).toFixed(1)}%`);
console.log(`(RULES: fireBombMult ${RULES.fireBombMult}, fireBombRadius ${RULES.fireBombRadius}, ultFireDuration ${RULES.ultFireDuration}s, ultFireRateMult ${RULES.ultFireRateMult}x)`);
