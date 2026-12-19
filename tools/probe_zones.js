// Settle the mastery question: does the VIEW's zone list carry the same shape as the MAP's?
// The bot's adaptive rule reads s.zones and compares z.type === "lava"/"storm"; if the view
// uses a different field (or an empty list), the rule silently always returns lava.
const { arena, game, loadBot, fastView } = require("./engine-loader");
const B = loadBot(process.argv[2]);

let sameType = 0, diffType = 0, n = 200, emptyView = 0;
for (let seed = 13000000; seed < 13000000 + n; seed++) {
  const m = arena(seed), g = game(m), v = fastView(g, 0);
  const mz = m.zones || [], vz = v.zones || [];
  if (vz.length === 0) emptyView++;
  const mt = mz.map((z) => z.type).sort().join("|");
  const vt = vz.map((z) => z.type).sort().join("|");
  if (mt === vt) sameType++; else diffType++;
}
console.log(`${n} seeds: view.zones types match map.zones types in ${sameType}, differ in ${diffType}, view empty in ${emptyView}`);
const m = arena(13000000), g = game(m), v = fastView(g, 0);
console.log("map zone[0] :", JSON.stringify((m.zones || [])[0]));
console.log("view zone[0]:", JSON.stringify((v.zones || [])[0]));
console.log("view me.mastery:", JSON.stringify(v.me.mastery), "| tank pos:", v.me.x.toFixed(1), v.me.y.toFixed(1));
const a = B.fn(v, {});
console.log("bot returned mastery:", JSON.stringify(a.mastery));
