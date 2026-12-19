"use strict";
// FFA death autopsy: 4 seats, our bot in each spawn slot in turn. At our death we record who
// was around, who was shooting us, and whether the killing blow came from the foe we were
// engaging or from a third party.
//   node tools/ffa_deaths.js bot.js --opps sniper.js,rush.js,guardian.js --seeds 200 --workers 16
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

function playOne(fns, seed, ourIdx, maxSteps) {
  const map = arena(seed, [0, 1, 2, 3]);
  const g = game(map);
  const mem = [{}, {}, {}, {}];
  let death = null;
  let lastCmd = { dx: 0, dy: 0 };
  let prev = null;
  const rec = (snaps, balls, items, time, events, zones, escalation) => {
    const me = snaps[ourIdx];
    if (me.hp <= 0 && !death) {
      // who is shooting: nearest enemy ball, and the nearest living foe (our engaged target)
      let killer = -1, kd = 1e9;
      for (const b of balls) {
        if (b.owner === ourIdx) continue;
        const d = Math.hypot(b.x - me.x, b.y - me.y);
        if (d < kd) { kd = d; killer = b.owner; }
      }
      const foes = [];
      for (let i = 0; i < 4; i++) {
        if (i === ourIdx || snaps[i].hp <= 0) continue;
        foes.push({ seat: i, d: Math.round(Math.hypot(snaps[i].x - me.x, snaps[i].y - me.y)), hp: Math.round(snaps[i].hp), mastery: snaps[i].mastery });
      }
      foes.sort((a, b) => a.d - b.d);
      const evtTypes = events.map((e) => e.type).join("/");
      const lz = events.filter((e) => e.type === "lightning").length;
      death = {
        t: Math.round((time / 100) * 10) / 10,
        foes: foes.length,
        nearest: foes.length ? foes[0].d : -1,
        farthest: foes.length ? foes[foes.length - 1].d : -1,
        killerSeat: killer,
        killerIsNearest: killer >= 0 && foes.length > 0 && foes[0].seat === killer,
        killerDist: Math.round(kd),
        hpOfFoes: foes.map((f) => f.hp).join(","),
        masteries: foes.map((f) => (f.mastery || "?").slice(0, 2)).join(","),
        evt: evtTypes,
        lightning: lz,
        hp: Math.round(me.hp),
        stacks: me.ultStacks,
      };
    }
    prev = me;
  };
  for (let step = 0; step < maxSteps; step++) {
    const acts = [];
    for (let i = 0; i < 4; i++) acts.push(fns[i](fastView(g, i), mem[i]));
    const done = g.step(acts, rec);
    if (done) break;
  }
  return { seed, ourIdx, death, t: Math.round(g.time) / 100 };
}

if (!isMainThread) {
  const { pathA, oppPaths, seeds, maxSteps } = workerData;
  const me = loadBot(pathA);
  const opps = oppPaths.map((p) => loadBot(p));
  const out = [];
  for (const seed of seeds) {
    for (let rotation = 0; rotation < 4; rotation++) {
      const ourIdx = rotation % 4;
      const fns = [];
      let oi = 0;
      for (let k = 0; k < 4; k++) if (k === ourIdx) fns.push(me.fn); else fns.push(opps[(oi++ + rotation) % opps.length].fn);
      out.push(playOne(fns, seed, ourIdx, maxSteps));
    }
  }
  parentPort.postMessage(out);
} else {
  const args = process.argv.slice(2);
  const cand = args[0] || "bot.js";
  let oppStr = "sniper.js,rush.js,guardian.js";
  let seedsN = 200, numWorkers = 16, maxSteps = 6000;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--opps") oppStr = args[++i];
    else if (args[i] === "--seeds") seedsN = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
  }
  const pathA = resolveBotPath(cand);
  const infoA = loadBot(pathA);
  const oppPaths = oppStr.split(",").map((s) => resolveBotPath(s.trim()));
  while (oppPaths.length < 3) oppPaths.push(oppPaths[oppPaths.length - 1]);
  (async () => {
    const seeds = Array.from({ length: seedsN }, (_, i) => 2000000 + i);
    const chunks = Array.from({ length: numWorkers }, () => []);
    seeds.forEach((s, i) => chunks[i % chunks.length].push(s));
    const parts = await Promise.all(chunks.filter((c) => c.length).map((chunk) =>
      new Promise((res, rej) => {
        const w = new Worker(__filename, { workerData: { pathA, oppPaths, seeds: chunk, maxSteps } });
        w.on("message", res); w.on("error", rej);
      })));
    const recs = parts.flat();
    const deaths = recs.filter((r) => r.death).map((r) => r.death);
    const n = recs.length, nD = deaths.length;
    const pct = (x) => ((100 * x) / Math.max(1, nD)).toFixed(1);
    const mean = (f) => (nD ? deaths.reduce((s, d) => s + f(d), 0) / nD : 0);
    console.log(`=== FFA deaths: ${infoA.name} vs [${oppStr}] | ${n} games, ${nD} deaths (${((100 * nD) / n).toFixed(1)}%)`);
    console.log(`  killed by the NEAREST foe        : ${pct(deaths.filter((d) => d.killerIsNearest).length)}%`);
    console.log(`  killed by a third party          : ${pct(deaths.filter((d) => !d.killerIsNearest && d.killerSeat >= 0).length)}%  (no ball identified: ${pct(deaths.filter((d) => d.killerSeat < 0).length)}%)`);
    console.log(`  mean distance to killer          : ${mean((d) => d.killerDist).toFixed(0)}px`);
    console.log(`  mean distance to nearest foe     : ${mean((d) => d.nearest).toFixed(0)}px | farthest ${mean((d) => d.farthest).toFixed(0)}px`);
    console.log(`  foes alive at our death          : ${mean((d) => d.foes).toFixed(2)}`);
    console.log(`  last-event mix                   : ${JSON.stringify(deaths.reduce((a, d) => { a[d.evt || "?"] = (a[d.evt || "?"] || 0) + 1; return a; }, {}))}`);
    console.log(`  lightning involved in final tick : ${pct(deaths.filter((d) => d.lightning > 0).length)}%`);
    console.log(`  mean stacks at death             : ${mean((d) => d.stacks).toFixed(1)}`);
  })();
}
