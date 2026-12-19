"use strict";
// Autopsy v3: as v2, but the "dot" residual is split by element (burn/frost/shock, weighted
// by stacks x dps) AND by whether the victim was standing in hostile terrain at that tick
// ("Zone") or merely carrying the lingering debuff outside it ("Ling").
const fs = require("node:fs");
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

const CAUSES = [
  "straight", "bank", "firebomb", "chain", "blZap", "shatter",
  "dotBurnZone", "dotBurnLing", "dotFrostZone", "dotFrostLing", "dotShockZone", "dotShockLing",
  "dotOther", "unknown",
];

function emptyBuckets() {
  const b = {};
  for (const c of CAUSES) b[c] = 0;
  return b;
}

function runGame(fnA, fnB, seed, flipped, maxSteps) {
  const map = arena(seed);
  if (flipped) map.start.reverse();
  const g = game(map);
  const mem = [{}, {}];

  const st = {
    seed, flip: flipped ? 1 : 0, ticks: 0, distSum: 0, closeTicks: 0, iceTicks: 0,
    hostileTicks: 0, ownZoneTicks: 0, hpMin: 200, myLowTicks: 0, foeLowTicks: 0,
    myUlts: 0, foeUlts: 0, myHeals: 0, foeHeals: 0, escalations: 0,
    myBuffTicks: {}, foeBuffTicks: {},
    foeInvisTicks: 0, myUltFireTicks: 0, foeUltFireTicks: 0, foeUltStormTicks: 0, myUltStormTicks: 0,
    taken: emptyBuckets(), dealt: emptyBuckets(), takenN: emptyBuckets(), dealtN: emptyBuckets(),
    deathCauseMe: null, deathCauseFoe: null, lastCause: [null, null], lastTick: null,
    deathTick: null, foeDeathTick: null, series: [],
  };

  let prev = null;
  let prevBalls = [];
  let prevBLs = [];
  let samples = 0;

  const add = (bucket, cause, amount) => {
    bucket[cause] = (bucket[cause] || 0) + amount;
  };

  function attribute(i, prevSnap, nowSnap, balls, bls, events, bucket, countBucket) {
    const lost = prevSnap.hp - nowSnap.hp;
    if (lost <= 0.01) return null;
    const px = prevSnap.x;
    const py = prevSnap.y;
    let remaining = lost;
    let lastCause = null;

    for (const e of events) {
      if (e.type !== "dmg") continue;
      if (Math.hypot(e.x - px, e.y - py) > 34) continue;
      let nearest = null;
      let nd = 1e9;
      for (const b of balls) {
        if (b.owner === i) continue;
        const d = Math.hypot(b.x - px, b.y - py);
        if (d < nd) { nd = d; nearest = b; }
      }
      let cause;
      if (e.bomb) cause = "firebomb";
      else if (nearest && nd < 70) cause = nearest.bounces > 0 ? "bank" : "straight";
      else cause = "straight";
      add(bucket, cause, e.dmg);
      countBucket[cause] = (countBucket[cause] || 0) + 1;
      remaining -= e.dmg;
      lastCause = cause;
    }

    if (remaining > 0.01) {
      let lz = null;
      for (const e of events) {
        if (e.type !== "lightning") continue;
        if (Math.hypot(e.x2 - px, e.y2 - py) > 34) continue;
        let fromBL = false;
        for (const bl of bls) if (Math.hypot(bl.x - e.x1, bl.y - e.y1) < 26) fromBL = true;
        lz = fromBL ? "blZap" : "chain";
      }
      let sh = false;
      for (const e of events) {
        if (e.type !== "shatter") continue;
        if (e.id === prevSnap.id) continue;
        if (Math.hypot(e.x - px, e.y - py) <= 200) sh = true;
      }
      if (lz) {
        add(bucket, lz, remaining);
        countBucket[lz] = (countBucket[lz] || 0) + 1;
        lastCause = lz;
      } else if (sh) {
        add(bucket, "shatter", remaining);
        countBucket.shatter = (countBucket.shatter || 0) + 1;
        lastCause = "shatter";
      } else {
        // Split the terrain/debuff DoT by element (stacks x per-stack dps) and by exposure.
        const d = nowSnap.debuffs || {};
        const wB = (d.burn ? d.burn.stacks : 0) * 2;
        const wF = (d.frost ? d.frost.stacks : 0) * 1.4;
        const wS = (d.shock ? d.shock.stacks : 0) * 1;
        const tot = wB + wF + wS;
        const zm = nowSnap.mastery;
        const inHost = (nowSnap.zones || []).some((z) => z !== zm);
        const sfx = inHost ? "Zone" : "Ling";
        if (tot <= 0.001) {
          add(bucket, "dotOther", remaining);
          countBucket.dotOther = (countBucket.dotOther || 0) + 1;
          lastCause = "dotOther";
        } else {
          const parts = [["dotBurn" + sfx, wB], ["dotFrost" + sfx, wF], ["dotShock" + sfx, wS]];
          for (const [name, w] of parts) {
            const amt = (remaining * w) / tot;
            if (amt <= 0) continue;
            add(bucket, name, amt);
            countBucket[name] = (countBucket[name] || 0) + 1;
          }
          lastCause = "dotBurn" + sfx;
        }
      }
      remaining = 0;
    }
    if (remaining > 0.01) {
      add(bucket, "unknown", remaining);
      lastCause = "unknown";
    }
    return lastCause;
  }

  const rec = (snaps, balls, items, time, events, zones, escalation, dmgScale, _shadows, bls) => {
    const p0 = snaps[0];
    const p1 = snaps[1];
    if (prev) {
      const c0 = attribute(0, prev[0], p0, prevBalls, prevBLs, events, st.taken, st.takenN);
      if (c0) st.lastCause[0] = c0;
      const c1 = attribute(1, prev[1], p1, prevBalls, prevBLs, events, st.dealt, st.dealtN);
      if (c1) st.lastCause[1] = c1;
      if (p0.hp <= 0 && !st.deathTick && !st.deathCauseMe) {
        st.deathTick = time / 100;
        st.deathCauseMe = st.lastCause[0];
      }
      if (p1.hp <= 0 && !st.foeDeathTick && !st.deathCauseFoe) {
        st.foeDeathTick = time / 100;
        st.deathCauseFoe = st.lastCause[1];
      }
    }

    st.ticks++;
    const d = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    st.distSum += d;
    if (d < 150) st.closeTicks++;
    const zm = p0.mastery;
    const z0 = p0.zones || [];
    if (zm && z0.indexOf("ice") >= 0 && zm !== "ice" && !(p0.iceArmorHp > 0)) st.iceTicks++;
    let hostile = false;
    let own = false;
    for (const z of z0) {
      if (!zm) break;
      if (z === zm) own = true;
      else hostile = true;
    }
    if (hostile) st.hostileTicks++;
    else if (own) st.ownZoneTicks++;
    if (p0.hp < st.hpMin) st.hpMin = p0.hp;
    if (p0.hp <= 60) st.myLowTicks++;
    if (p1.hp <= 60) st.foeLowTicks++;
    if (p1.cloak > 0) st.foeInvisTicks++;
    if (p0.ultFire > 0) st.myUltFireTicks++;
    if (p1.ultFire > 0) st.foeUltFireTicks++;
    if (p1.ultStorm > 0) st.foeUltStormTicks++;
    if (p0.ultStorm > 0) st.myUltStormTicks++;
    // per-buff uptime: which power-ups each side actually holds (prism = triple barrel)
    for (const bk of ["power", "shield", "prism", "haste", "vamp", "ricochet", "cloak"]) {
      if (p0[bk] > 0) st.myBuffTicks[bk] = (st.myBuffTicks[bk] || 0) + 1;
      if (p1[bk] > 0) st.foeBuffTicks[bk] = (st.foeBuffTicks[bk] || 0) + 1;
    }
    for (const e of events) {
      if (e.type === "ult") { if (e.id === p0.id) st.myUlts++; else st.foeUlts++; }
      else if (e.type === "heal") { if (e.id === p0.id) st.myHeals++; else st.foeHeals++; }
      else if (e.type === "escalation") st.escalations++;
    }

    samples++;
    if (samples % 25 === 0) {
      st.series.push([
        Math.round((time / 100) * 10) / 10,
        Math.round(p0.hp),
        Math.round(p1.hp),
        Math.round(d),
        p1.cloak > 0 ? 0 : 1,
        Math.round(p0.cd * 100) / 100,
        p0.ultFire > 0 ? 1 : 0,
        p1.ultFire > 0 ? 1 : 0,
        p0.ultStorm > 0 ? 1 : 0,
        p1.ultStorm > 0 ? 1 : 0,
        Math.round(p0.iceArmorHp),
        hostile ? 1 : 0,
        own ? 1 : 0,
        p0.ultStacks,
        p1.ultStacks,
        escalation,
        p0.hits,
        p1.hits,
        p0.shots,
        p1.shots,
        Math.round(p0.ammo[zm === "lava" ? "fire" : zm === "ice" ? "ice" : "lightning"] * 10) / 10,
        Math.round(p1.ammo[p1.mastery === "lava" ? "fire" : p1.mastery === "ice" ? "ice" : "lightning"] * 10) / 10,
        p0.debuffs.burn.stacks, p0.debuffs.frost.stacks, p0.debuffs.shock.stacks,
        p1.debuffs.burn.stacks, p1.debuffs.frost.stacks, p1.debuffs.shock.stacks,
        Math.round(p0.ultCd * 10) / 10, Math.round(p1.ultCd * 10) / 10,
      ]);
    }

    st.lastTick = {
      t: Math.round((time / 100) * 10) / 10,
      hp: [Math.round(p0.hp), Math.round(p1.hp)],
      esc: escalation,
      dmgScale: Math.round(dmgScale * 1000) / 1000,
      d: Math.round(d),
      zones: z0.slice(),
      foeZones: (p1.zones || []).slice(),
      myCd: Math.round(p0.cd * 100) / 100,
      myStacks: p0.ultStacks,
      foeStacks: p1.ultStacks,
      myUltFire: p0.ultFire > 0 ? 1 : 0,
      foeUltFire: p1.ultFire > 0 ? 1 : 0,
      myArmor: p0.iceArmorHp,
      myDeb: [p0.debuffs.burn.stacks, p0.debuffs.frost.stacks, p0.debuffs.shock.stacks],
      myAmmo: [p0.ammo.fire, p0.ammo.ice, p0.ammo.lightning],
      foeAmmo: [p1.ammo.fire, p1.ammo.ice, p1.ammo.lightning],
      myBuff: [p0.shield > 0 ? 1 : 0, p0.power > 0 ? 1 : 0, p0.prism > 0 ? 1 : 0, p0.cloak > 0 ? 1 : 0, p0.haste > 0 ? 1 : 0, p0.ricochet > 0 ? 1 : 0, p0.vamp > 0 ? 1 : 0],
      foeBuff: [p1.shield > 0 ? 1 : 0, p1.power > 0 ? 1 : 0, p1.prism > 0 ? 1 : 0, p1.cloak > 0 ? 1 : 0, p1.haste > 0 ? 1 : 0, p1.ricochet > 0 ? 1 : 0, p1.vamp > 0 ? 1 : 0],
      hits: [p0.hits, p1.hits],
      shots: [p0.shots, p1.shots],
    };
    prev = snaps.map((s) => ({ x: s.x, y: s.y, hp: s.hp, id: s.id }));
    prevBalls = balls.map((b) => ({ x: b.x, y: b.y, owner: b.owner, bounces: b.bounces, ox: b.ox, oy: b.oy }));
    prevBLs = bls.map((bl) => ({ x: bl.x, y: bl.y, owner: bl.owner }));
  };

  let steps = 0;
  for (; steps < maxSteps; steps++) {
    const a0 = fnA(fastView(g, 0), mem[0]);
    const a1 = fnB(fastView(g, 1), mem[1]);
    if (g.step([a0, a1], rec)) break;
  }
  const p0 = g.p[0];
  const p1 = g.p[1];
  st.turns = steps;
  st.time = Math.round(g.time) / 100;
  st.result = p0.hp > 0 && p1.hp <= 0 ? "W" : p1.hp > 0 && p0.hp <= 0 ? "L" : "D";
  st.hp = [Math.round(p0.hp), Math.round(p1.hp)];
  st.zoneTime = {
    ice: Math.round((st.iceTicks / Math.max(1, st.ticks)) * 1000) / 10,
    hostile: Math.round((st.hostileTicks / Math.max(1, st.ticks)) * 1000) / 10,
    own: Math.round((st.ownZoneTicks / Math.max(1, st.ticks)) * 1000) / 10,
    close: Math.round((st.closeTicks / Math.max(1, st.ticks)) * 1000) / 10,
  };
  st.avgDist = Math.round((st.distSum / Math.max(1, st.ticks)) * 10) / 10;
  st.myMastery = p0.mastery;
  st.foeMastery = p1.mastery;
  st.myStats = { picks: p0.picks, shots: p0.shots, hits: p0.hits, misses: p0.misses };
  st.foeStats = { picks: p1.picks, shots: p1.shots, hits: p1.hits, misses: p1.misses };
  st.takenTotal = Math.round(Object.values(st.taken).reduce((s, v) => s + v, 0) * 10) / 10;
  st.dealtTotal = Math.round(Object.values(st.dealt).reduce((s, v) => s + v, 0) * 10) / 10;
  for (const c of CAUSES) {
    st.taken[c] = Math.round(st.taken[c] * 10) / 10;
    st.dealt[c] = Math.round(st.dealt[c] * 10) / 10;
  }
  st.pct = {
    foeInvis: Math.round((st.foeInvisTicks / Math.max(1, st.ticks)) * 1000) / 10,
    myUltFire: Math.round((st.myUltFireTicks / Math.max(1, st.ticks)) * 1000) / 10,
    foeUltFire: Math.round((st.foeUltFireTicks / Math.max(1, st.ticks)) * 1000) / 10,
    foeUltStorm: Math.round((st.foeUltStormTicks / Math.max(1, st.ticks)) * 1000) / 10,
    myUltStorm: Math.round((st.myUltStormTicks / Math.max(1, st.ticks)) * 1000) / 10,
  };
  st.buffPct = { my: {}, foe: {} };
  for (const bk of ["power", "shield", "prism", "haste", "vamp", "ricochet", "cloak"]) {
    st.buffPct.my[bk] = Math.round(((st.myBuffTicks[bk] || 0) / Math.max(1, st.ticks)) * 1000) / 10;
    st.buffPct.foe[bk] = Math.round(((st.foeBuffTicks[bk] || 0) / Math.max(1, st.ticks)) * 1000) / 10;
  }
  return st;
}

if (!isMainThread) {
  const { pathA, pathB, seeds, maxSteps } = workerData;
  const botA = loadBot(pathA);
  const botB = loadBot(pathB);
  const out = [];
  for (const seed of seeds) {
    out.push(runGame(botA.fn, botB.fn, seed, false, maxSteps));
    out.push(runGame(botA.fn, botB.fn, seed, true, maxSteps));
  }
  parentPort.postMessage(out);
} else {
  const args = process.argv.slice(2);
  const target = args[0] || "bot.js";
  const oppArg = args[1] || "sniper.js";
  let pairs = 100;
  let startSeed = 9000;
  let numWorkers = Math.min(os.cpus().length, 16);
  let maxSteps = 2400;
  let outFile = null;
  for (let i = 2; i < args.length; i++) {
    if (args[i] === "--pairs") pairs = +args[++i];
    else if (args[i] === "--start") startSeed = +args[++i];
    else if (args[i] === "--workers") numWorkers = +args[++i];
    else if (args[i] === "--out") outFile = args[++i];
    else if (args[i] === "--max") maxSteps = +args[++i];
  }
  const pathA = resolveBotPath(target);
  const pathB = resolveBotPath(oppArg);
  const infoA = loadBot(pathA);
  const infoB = loadBot(oppArg);
  const seeds = Array.from({ length: pairs }, (_, i) => startSeed + i);

  (async () => {
    console.error(`autopsy: ${infoA.name} vs ${infoB.name} | ${pairs * 2} games | ${numWorkers} workers`);
    const chunks = Array.from({ length: Math.max(1, numWorkers) }, () => []);
    seeds.forEach((s, idx) => chunks[idx % chunks.length].push(s));
    const t0 = Date.now();
    const parts = await Promise.all(
      chunks
        .filter((c) => c.length > 0)
        .map(
          (chunk) =>
            new Promise((resolve, reject) => {
              const w = new Worker(__filename, { workerData: { pathA, pathB, seeds: chunk, maxSteps } });
              w.on("message", resolve);
              w.on("error", reject);
            }),
        ),
    );
    const games = parts.flat();
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    if (outFile) fs.writeFileSync(outFile, games.map((g) => JSON.stringify(g)).join("\n") + "\n");
    const sum = (arr) => arr.reduce((a, b) => a + b, 0);
    const mine = games.filter((g) => g.result === "W").length;
    const opp = games.filter((g) => g.result === "L").length;
    const draw = games.filter((g) => g.result === "D").length;
    console.log(`${infoA.name} vs ${infoB.name}: ${mine}W-${opp}L-${draw}D (${games.length} games, ${secs}s)`);
    const mk = (bot, only) => {
      const acc = emptyBuckets();
      const cnt = emptyBuckets();
      for (const g of games) {
        if (only === "L" && g.result !== "L") continue;
        for (const c of CAUSES) {
          acc[c] += (bot === "me" ? g.taken[c] : g.dealt[c]) || 0;
          cnt[c] += (bot === "me" ? g.takenN[c] : g.dealtN[c]) || 0;
        }
      }
      const tot = sum(Object.values(acc)) || 1;
      return CAUSES.filter((c) => acc[c] > 0)
        .map((c) => `${c}: ${acc[c].toFixed(0)} (${((acc[c] / tot) * 100).toFixed(1)}%)`)
        .join(" | ");
    };
    console.log(`  TAKEN (all): ${mk("me")}`);
    console.log(`  TAKEN (losses only): ${mk("me", "L")}`);
    console.log(`  DEALT (all): ${mk("foe")}`);
  })();
}
