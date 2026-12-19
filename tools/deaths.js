"use strict";
// Death-context autopsy: for every game, capture the state at the moment our tank dies
// (and a 1s pre-death window of our own commands), then aggregate.
//   node tools/deaths.js bot.js bot.js --pairs 300 --start 3000000 --workers 16
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

function segDist(x, y, s) {
  const u = s.bx - s.ax, v = s.by - s.ay;
  const l2 = u * u + v * v;
  let t = l2 > 1e-6 ? ((x - s.ax) * u + (y - s.ay) * v) / l2 : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  return Math.hypot(x - (s.ax + t * u), y - (s.ay + t * v));
}

function runGame(fnA, fnB, map, flipped, maxSteps) {
  const m = { ...map };
  if (flipped) m.start = [...m.start].reverse();
  const g = game(m);
  const mem = [{}, {}];
  const segs = [];
  for (const p of m.paths || []) {
    const pts = p.points || [];
    for (let j = 1; j < pts.length; j++) segs.push({ ax: pts[j - 1][0], ay: pts[j - 1][1], bx: pts[j][0], by: pts[j][1] });
  }
  let lastCmd = { dx: 0, dy: 0 };
  let prevPos = null;
  let speed = 0;
  let death = null;
  const recent = [];   // 1s of (cmd, actual movement) to detect wall pinning
  let lastEvents = [];
  const rec = (snaps, balls, items, time, events, zones, escalation, dmgScale) => {
    const p0 = snaps[0], p1 = snaps[1];
    if (prevPos) {
      const moved = Math.hypot(p0.x - prevPos.x, p0.y - prevPos.y) / 0.02;
      speed = Math.round(moved);
      recent.push({ t: time / 100, cmd: Math.hypot(lastCmd.dx, lastCmd.dy), moved, zones: (p0.zones || []).slice() });
      if (recent.length > 50) recent.shift();
    }
    prevPos = { x: p0.x, y: p0.y };
    if (events.length) lastEvents = events.slice();
    if (p0.hp <= 0 && !death) {
      // wall context at the death position
      let wd = 1e9, near60 = 0, near100 = 0;
      for (const s of segs) {
        const d = segDist(p0.x, p0.y, s);
        if (d < wd) wd = d;
        if (d < 60) near60++;
        if (d < 100) near100++;
      }
      // zones at death (temp zones carry a ttl: those are fire bombs / ice shatters)
      const zt = [], pools = [];
      for (const z of zones) {
        const inside = p0.zones && p0.zones.indexOf(z.type) >= 0 ? false : false;
        if (z.ttl !== undefined) pools.push(z.type);
      }
      for (const t of p0.zones || []) zt.push(t);
      const pinned = recent.filter((r) => r.cmd > 0.4 && r.moved < 20).length;
      death = {
        t: Math.round((time / 100) * 10) / 10,
        x: Math.round(p0.x), y: Math.round(p0.y),
        wallDist: Math.round(wd), walls60: near60, walls100: near100,
        zoneTypes: zt, poolsNear: pools.length,
        ice: (p0.zones || []).indexOf("ice") >= 0 && p0.mastery !== "ice" && !(p0.iceArmorHp > 0),
        deb: [p0.debuffs.burn.stacks, p0.debuffs.frost.stacks, p0.debuffs.shock.stacks],
        stacks: p0.ultStacks, mastery: p0.mastery,
        armor: Math.round(p0.iceArmorHp),
        speedAtDeath: speed,
        pinnedFrac: Math.round((100 * pinned) / Math.max(1, recent.length)),
        dist: Math.round(Math.hypot(p0.x - p1.x, p0.y - p1.y)),
        foeBuffs: [p1.power > 0 ? "pow" : "", p1.prism > 0 ? "pri" : "", p1.ultFire > 0 ? "ultF" : "", p1.ultStorm > 0 ? "ultS" : "", p1.iceArmorHp > 0 ? "arm" : ""].join(""),
        esc: escalation,
        lastDmg: lastEvents.filter((e) => e.type === "dmg").map((e) => e.elem || "plain").join("/"),
        lastEvt: lastEvents.map((e) => e.type).join("/"),
      };
    }
    prevPos = { x: p0.x, y: p0.y };
  };
  let steps = 0;
  for (; steps < maxSteps; steps++) {
    const a0 = fnA(fastView(g, 0), mem[0]);
    const a1 = fnB(fastView(g, 1), mem[1]);
    lastCmd = a0;
    if (g.step([a0, a1], rec)) break;
  }
  const p0 = g.p[0], p1 = g.p[1];
  return {
    seed: m.seed, flip: flipped ? 1 : 0, death,
    result: p0.hp > 0 && p1.hp <= 0 ? "W" : p1.hp > 0 && p0.hp <= 0 ? "L" : "D",
    t: Math.round(g.time) / 100,
    dead: p0.hp <= 0,
    win: p1.hp <= 0 && p0.hp > 0,
  };
}

if (!isMainThread) {
  const { pathA, pathB, seeds, maxSteps } = workerData;
  const botA = loadBot(pathA), botB = loadBot(pathB);
  const out = [];
  for (const seed of seeds) {
    const map = arena(seed);
    out.push(runGame(botA.fn, botB.fn, map, false, maxSteps));
    out.push(runGame(botA.fn, botB.fn, map, true, maxSteps));
  }
  parentPort.postMessage(out);
} else {
  const args = process.argv.slice(2);
  const a = args[0] || "bot.js", b = args[1] || "bot.js";
  let pairs = 300, startSeed = 3000000, numWorkers = 16, maxSteps = 2400;
  for (let i = 2; i < args.length; i++) {
    if (args[i] === "--pairs") pairs = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
  }
  const pathA = resolveBotPath(a), pathB = resolveBotPath(b);
  const infoA = loadBot(pathA), infoB = loadBot(pathB);
  (async () => {
    const seeds = Array.from({ length: pairs }, (_, i) => startSeed + i);
    const chunks = Array.from({ length: numWorkers }, () => []);
    seeds.forEach((s, i) => chunks[i % chunks.length].push(s));
    const parts = await Promise.all(chunks.filter((c) => c.length).map((chunk) =>
      new Promise((res, rej) => {
        const w = new Worker(__filename, { workerData: { pathA, pathB, seeds: chunk, maxSteps } });
        w.on("message", res); w.on("error", rej);
      })));
    const games = parts.flat();
    const deaths = games.filter((g) => g.death).map((g) => g.death);
    const n = games.length;
    const nD = deaths.length;
    const pct = (x) => ((100 * x) / Math.max(1, nD)).toFixed(1);
    const mean = (f) => (nD ? (deaths.reduce((s, d) => s + f(d), 0) / nD) : 0);
    console.log(`=== ${infoA.name} vs ${infoB.name}: ${n} games, ${games.filter((g) => g.win).length}W-${n - games.filter((g) => g.win).length - games.filter((g) => g.result === "D").length}L`);
    console.log(`our deaths: ${nD} (${((100 * nD) / n).toFixed(1)}% of games)`);
    console.log(`  in ice (no armor)      : ${pct(deaths.filter((d) => d.ice).length)}%`);
    console.log(`  inside a terrain zone  : ${pct(deaths.filter((d) => d.zoneTypes.length > 0).length)}%  [type mix: ${JSON.stringify(deaths.reduce((a, d) => { for (const z of d.zoneTypes) a[z] = (a[z] || 0) + 1; return a; }, {}))}]`);
    console.log(`  within 60px of a wall  : ${pct(deaths.filter((d) => d.walls60 >= 1).length)}%   (2+ walls nearby: ${pct(deaths.filter((d) => d.walls60 >= 2).length)}%)`);
    console.log(`  mean wall distance     : ${mean((d) => d.wallDist).toFixed(1)}px`);
    console.log(`  pinned (commanded but <20px/s): ${mean((d) => d.pinnedFrac).toFixed(0)}% of the last 1s on average`);
    console.log(`  speed at death         : ${mean((d) => d.speedAtDeath).toFixed(0)}px/s`);
    console.log(`  distance to foe        : ${mean((d) => d.dist).toFixed(0)}px | escalation: ${mean((d) => d.esc).toFixed(1)}`);
    console.log(`  stacks/armor at death  : ${mean((d) => d.stacks).toFixed(1)} / ${mean((d) => d.armor).toFixed(1)}`);
    console.log(`  last damage elements   : ${JSON.stringify(deaths.reduce((a, d) => { a[d.lastDmg || "?"] = (a[d.lastDmg || "?"] || 0) + 1; return a; }, {}))}`);
    console.log(`  last event mix         : ${JSON.stringify(deaths.reduce((a, d) => { a[d.lastEvt || "?"] = (a[d.lastEvt || "?"] || 0) + 1; return a; }, {}))}`);
    console.log(`  foe buffs at our death : ${JSON.stringify(deaths.reduce((a, d) => { a[d.foeBuffs || "-"] = (a[d.foeBuffs || "-"] || 0) + 1; return a; }, {}))}`);
  })();
}
