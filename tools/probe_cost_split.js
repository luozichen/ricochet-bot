// Where does the wall-clock in a test game actually go: the bot's own search, or the engine's physics?
// One decision period = 10 physics sub-steps of 0.01s; the bot is called once per period.
//   node tools/probe_cost_split.js
const { arena, game, fastView, loadBot } = require("./engine-loader");

const bot = process.argv[2] || "bot.js";
const N = +process.argv[3] || 40;
const { fn } = loadBot(bot);

let tBot = 0n, tEng = 0n, tView = 0n, turns = 0, games = 0;
for (let s = 0; s < N; s++) {
  const g = game(arena(26000000 + s));
  const mem = [{}, {}];
  for (;;) {
    let t0 = process.hrtime.bigint();
    const v0 = fastView(g, 0), v1 = fastView(g, 1);
    let t1 = process.hrtime.bigint();
    const a0 = fn(v0, mem[0]), a1 = fn(v1, mem[1]);
    let t2 = process.hrtime.bigint();
    tView += t1 - t0;
    tBot += t2 - t1;
    const done = g.step([a0, a1]);
    let t3 = process.hrtime.bigint();
    tEng += t3 - t2;
    turns++;
    if (done) break;
  }
  games++;
}
const ms = (b) => Number(b) / 1e6 / turns;
console.log("bot=%s games=%d turns=%d" % (bot, games, turns));
console.log("  per decision: view %.3f ms | bot decide %.3f ms | engine step %.3f ms | TOTAL %.3f ms",
  ms(tView), ms(tBot), ms(tEng), ms(tView) + ms(tBot) + ms(tEng));
const t = Number(tView + tBot + tEng);
console.log("  shares: view %.1f%% | bot %.1f%% | engine %.1f%%",
  100 * Number(tView) / t, 100 * Number(tBot) / t, 100 * Number(tEng) / t);
