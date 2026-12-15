"use strict";
const { arena, game, loadBot, fastView } = require("./engine-loader");

const bot = loadBot(process.argv[2] || "bot.js");
const oppName = process.argv[3] || "astra.js";
const opp = loadBot(oppName);
const start = +(process.argv[4] || 6000);
const count = +(process.argv[5] || 50);

const losses = [];
const wins = [];
for (let s = start; s < start + count; s++) {
  for (const flip of [false, true]) {
    const map = arena(s);
    if (flip) map.start.reverse();
    const g = game(map), m = [{}, {}];
    for (let t = 0; t < 2400; t++) {
      if (g.step([bot.fn(fastView(g, 0), m[0]), opp.fn(fastView(g, 1), m[1])])) break;
    }
    if (g.p[0].hp === 0 && g.p[1].hp > 0) losses.push({ seed: s, flip, t: g.time / 100, oppHp: g.p[1].hp });
    else if (g.p[0].hp > 0 && g.p[1].hp === 0) wins.push({ seed: s, flip, t: g.time / 100, myHp: g.p[0].hp });
  }
}
console.log(`${bot.name} vs ${opp.name} (${start}..${start + count - 1}): ${wins.length}W - ${losses.length}L`);
console.log("Losses:", losses);
console.log("Sample wins:", wins.slice(0, 3));
