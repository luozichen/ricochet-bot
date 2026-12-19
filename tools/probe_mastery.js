// Does the bot's mastery pick in the action actually reach the engine, or is it pre-assigned?
// Prints, per seed: mastery in the first view, what each bot returns, and what the engine holds
// after stepping. Base vs candidate should differ if the pick is live.
const { arena, game, loadBot, fastView } = require("./engine-loader");
const A = loadBot(process.argv[2]);
const B = loadBot(process.argv[3]);
const IDLE = { dx: 0, dy: 0, angle: 0, fire: false };
const start = process.argv[4] ? +process.argv[4] : 13000000;

for (let k = 0; k < 4; k++) {
  const seed = start + k;
  const r = [];
  for (const bot of [A, B]) {
    const g = game(arena(seed));
    const mem = {};
    const seen = [];
    for (let t = 0; t < 3; t++) {
      const v = fastView(g, 0);
      const a = bot.fn(v, mem);
      if (t === 0) seen.push("view=" + JSON.stringify(v.me.mastery) + " ret=" + JSON.stringify(a.mastery));
      g.step([a, IDLE]);
      seen.push("engine=" + g.p[0].mastery);
    }
    r.push(bot.name + ": " + seen.join(" | "));
  }
  console.log("seed " + seed);
  console.log("   " + r[0]);
  console.log("   " + r[1]);
}
