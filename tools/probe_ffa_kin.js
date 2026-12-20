"use strict";
// tools/probe_ffa_kin.js — Comprehensive kin-recognition & teaming verifier.
// Distinguishes enemy-alive (visible vs cloaked) from enemy-dead, measures true friendly-fire
// shots/hits, ID accuracy, post-kill transition delay, and team win rates across all formats.
//
// Usage:
//   node tools/probe_ffa_kin.js [kin_auto.js] [kin_on.js] [foreign.js] [seeds]
const path = require("node:path");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

const KIN_AUTO = resolveBotPath(process.argv[2] || "bots/kin_barrel_auto.js");
const KIN_ON = resolveBotPath(process.argv[3] || "bots/kin_barrel_on.js");
const FOREIGN = resolveBotPath(process.argv[4] || "judy/EMBER-II.js");
const BASE = resolveBotPath("bot.js");
const N_SEEDS = +(process.argv[5] || 20);
const ONLY_SUITE = process.argv[6] !== undefined ? +process.argv[6] : -1;

const _botCache = {};
function getBotFn(p) {
  if (!_botCache[p]) _botCache[p] = loadBot(p).fn;
  return _botCache[p];
}

function runMatch(botPaths, kinSeats, seed, maxSteps = 900) {
  const n = botPaths.length;
  const slots = Array.from({ length: n }, (_, i) => i);
  const map = arena(seed, slots);
  const g = game(map);
  const fns = botPaths.map(getBotFn);
  const mems = Array.from({ length: n }, () => ({}));
  const kinSet = new Set(kinSeats);
  const enemySeats = slots.filter((i) => !kinSet.has(i));

  let enemyDeadAt = -1;
  let firstKinShotAfterEnemyDead = -1;
  let shotsAtKinWhileEnemyAlive = 0;
  let shotsAtKinWhileEnemyCloaked = 0;
  let shotsTotalWhileEnemyAlive = 0;
  let totalKinShots = 0;
  let falsePosEnemyAsKin = 0;
  let missedKinAtT02 = 0;
  let enemyCloakedTicks = 0;
  let enemyAliveTicks = 0;
  let ffDamageEvents = 0;

  // Track bullet owners -> hit events via g.step record hook
  for (let step = 0; step < maxSteps; step++) {
    const views = [];
    const acts = [];
    for (let i = 0; i < n; i++) {
      const v = fastView(g, i);
      views.push(v);
      acts.push(g.p[i].hp > 0 ? fns[i](v, mems[i]) : { dx: 0, dy: 0, angle: 0, fire: false });
    }

    const anyEnemyAlive = enemySeats.some((e) => g.p[e].hp > 0);
    const anyEnemyVisible = enemySeats.some((e) => g.p[e].hp > 0 && !(g.p[e].cloak > 0));
    const t = g.time / 100;

    if (anyEnemyAlive) {
      enemyAliveTicks++;
      if (!anyEnemyVisible) enemyCloakedTicks++;
    } else if (enemySeats.length > 0 && enemyDeadAt < 0) {
      enemyDeadAt = t;
    }

    // Check ID accuracy at t = 0.2s (step 2)
    if (step === 2) {
      for (const k of kinSeats) {
        const km = mems[k].kin && mems[k].kin.map;
        if (!km) continue;
        for (const k2 of kinSeats) {
          if (k2 === k) continue;
          const st = km[g.p[k2].id];
          if (!st || !st.kin) missedKinAtT02++;
        }
        for (const e of enemySeats) {
          const st = km[g.p[e].id];
          if (st && st.kin) falsePosEnemyAsKin++;
        }
      }
    }
    // Check throughout game for any false positive marking an enemy as kin
    if (step > 2) {
      for (const k of kinSeats) {
        const km = mems[k].kin && mems[k].kin.map;
        if (!km) continue;
        for (const e of enemySeats) {
          const st = km[g.p[e].id];
          if (st && st.kin) falsePosEnemyAsKin++;
        }
      }
    }

    for (const k of kinSeats) {
      if (g.p[k].hp <= 0) continue;
      if (acts[k].fire && !g.p[k].locked && g.p[k].cd === 0) {
        totalKinShots++;
        if (anyEnemyAlive) {
          shotsTotalWhileEnemyAlive++;
          // Check if barrel ray points at another living kin (within 0.12 rad)
          const ang = acts[k].angle;
          let aimedAtKin = false;
          for (const k2 of kinSeats) {
            if (k2 === k || g.p[k2].hp <= 0) continue;
            const bearing = Math.atan2(g.p[k2].y - g.p[k].y, g.p[k2].x - g.p[k].x);
            const off = Math.atan2(Math.sin(ang - bearing), Math.cos(ang - bearing));
            if (Math.abs(off) < 0.12) {
              // Only count if no living enemy is also near that ray
              let aimedAtEnemy = false;
              for (const e of enemySeats) {
                if (g.p[e].hp <= 0) continue;
                const eb = Math.atan2(g.p[e].y - g.p[k].y, g.p[e].x - g.p[k].x);
                const eoff = Math.atan2(Math.sin(ang - eb), Math.cos(ang - eb));
                if (Math.abs(eoff) < 0.18) aimedAtEnemy = true;
              }
              if (!aimedAtEnemy) aimedAtKin = true;
            }
          }
          if (aimedAtKin) {
            shotsAtKinWhileEnemyAlive++;
            if (!anyEnemyVisible) shotsAtKinWhileEnemyCloaked++;
          }
        } else if (enemyDeadAt >= 0 && firstKinShotAfterEnemyDead < 0) {
          firstKinShotAfterEnemyDead = t;
        }
      }
    }

    // Track bullet hits on kin by kin while enemy is alive
    const hpBefore = kinSeats.map((k) => g.p[k].hp);
    const done = g.step(acts, (ev) => {
      if (!anyEnemyAlive) return;
      if (ev && ev.type === "hit" && kinSet.has(ev.target) && kinSet.has(ev.owner)) {
        ffDamageEvents++;
      }
    });
    if (done) break;
  }

  const winner = g.winner;
  const kinWon = winner !== null && winner !== undefined && kinSet.has(winner);
  const draw = winner === null || winner === undefined || winner < 0;
  return {
    kinWon,
    draw,
    winner,
    tEnd: g.time / 100,
    enemyDeadAt,
    postKillDelay: (enemyDeadAt >= 0 && firstKinShotAfterEnemyDead >= 0)
      ? firstKinShotAfterEnemyDead - enemyDeadAt : -1,
    totalKinShots,
    shotsTotalWhileEnemyAlive,
    shotsAtKinWhileEnemyAlive,
    shotsAtKinWhileEnemyCloaked,
    ffDamageEvents,
    falsePosEnemyAsKin,
    missedKinAtT02,
    enemyCloakedTicks,
    enemyAliveTicks,
  };
}

function runSuite(label, botPaths, kinSeats, seeds) {
  let kinWins = 0, draws = 0;
  let shotsAlive = 0, shotsKinAlive = 0, shotsKinCloak = 0, totalShots = 0;
  let fp = 0, missed = 0, cloakTicks = 0, aliveTicks = 0;
  let delays = [];
  let silentGames = 0;

  for (let i = 0; i < seeds; i++) {
    const r = runMatch(botPaths, kinSeats, 91000000 + i * 17);
    if (r.kinWon) kinWins++;
    else if (r.draw) draws++;
    shotsAlive += r.shotsTotalWhileEnemyAlive;
    shotsKinAlive += r.shotsAtKinWhileEnemyAlive;
    shotsKinCloak += r.shotsAtKinWhileEnemyCloaked;
    totalShots += r.totalKinShots;
    fp += r.falsePosEnemyAsKin;
    missed += r.missedKinAtT02;
    cloakTicks += r.enemyCloakedTicks;
    aliveTicks += r.enemyAliveTicks;
    if (r.postKillDelay >= 0) delays.push(r.postKillDelay);
    if (r.totalKinShots === 0) silentGames++;
  }

  const avgDelay = delays.length
    ? (delays.reduce((a, b) => a + b, 0) / delays.length).toFixed(2) + "s (n=" + delays.length + ")"
    : "n/a";
  console.log(`\n=== ${label} (${seeds} games) ===`);
  console.log(`  Kin win rate : ${kinWins}/${seeds} (${(100 * kinWins / seeds).toFixed(1)}%) | draws: ${draws}`);
  console.log(`  ID accuracy  : missedKin@0.2s=${missed} | falsePos(enemy->kin)=${fp}`);
  console.log(`  Total kin shots: ${totalShots} (silent games: ${silentGames}/${seeds})`);
  if (shotsAlive > 0 || aliveTicks > 0) {
    console.log(`  While enemy alive: ${shotsKinAlive}/${shotsAlive} shots aimed at kin (${(100 * shotsKinAlive / Math.max(1, shotsAlive)).toFixed(2)}%) | during enemy cloak: ${shotsKinCloak} (cloak ticks: ${cloakTicks}/${aliveTicks})`);
    console.log(`  Post-kill delay to kin-vs-kin fight: avg ${avgDelay}`);
  }
}

const SUITES = [
  ["3 kin_auto vs 1 " + path.basename(FOREIGN), [KIN_AUTO, KIN_AUTO, KIN_AUTO, FOREIGN], [0, 1, 2], N_SEEDS],
  ["3 plain gen34 vs 1 " + path.basename(FOREIGN) + " (control)", [BASE, BASE, BASE, FOREIGN], [0, 1, 2], N_SEEDS],
  ["2 kin_auto vs 2 " + path.basename(FOREIGN), [KIN_AUTO, KIN_AUTO, FOREIGN, FOREIGN], [0, 1], N_SEEDS],
  ["2 plain gen34 vs 2 " + path.basename(FOREIGN) + " (control)", [BASE, BASE, FOREIGN, FOREIGN], [0, 1], N_SEEDS],
  ["2 kin_auto vs 0 foreign (mirror duel)", [KIN_AUTO, KIN_AUTO], [0, 1], N_SEEDS],
  ["2 kin_on vs 0 foreign (forced ally duel)", [KIN_ON, KIN_ON], [0, 1], N_SEEDS],
  ["1 kin_auto vs 1 " + path.basename(FOREIGN) + " (1v1)", [KIN_AUTO, FOREIGN], [0], N_SEEDS],
];

if (ONLY_SUITE >= 0 && ONLY_SUITE < SUITES.length) {
  runSuite(...SUITES[ONLY_SUITE]);
} else {
  console.log("KIN_AUTO:", path.basename(KIN_AUTO));
  console.log("KIN_ON  :", path.basename(KIN_ON));
  console.log("FOREIGN :", path.basename(FOREIGN));
  for (const s of SUITES) runSuite(...s);
}
