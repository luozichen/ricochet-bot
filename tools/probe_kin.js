// tools/probe_kin.js - diagnose the kin-recognition channel end to end in a single 1v1.
// Usage: node tools/probe_kin.js [botA.js] [botB.js] [seed]
// Answers: (1) does B see A in s.foes at all, (2) does the angle B sees equal A's commanded angle
// (engine passthrough), (3) does the observed angle series correlate with the shared code's
// first difference at the expected phase.
const path = require("node:path");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

const A = resolveBotPath(process.argv[2] || "bots/kin_barrel_on.js");
const B = resolveBotPath(process.argv[3] || "bot.js");
const seed = +(process.argv[4] || 76000000);
const CODE = [1, 1, -1, 1, -1, -1, 1, -1];
const SYM = 2, AMP = 0.06;

const map = arena(seed, [0, 1]);
const g = game(map);
const fa = loadBot(A).fn, fb = loadBot(B).fn;
const ma = {}, mb = {};
const rows = [];
for (let step = 0; step < 1200; step++) {
  const va = fastView(g, 0), vb = fastView(g, 1);
  const aa = fa(va, ma);
  const ab = fb(vb, mb);
  const seen = vb.foes && vb.foes.length ? vb.foes[0] : null;
  rows.push({
    step,
    t: +(vb.t || 0).toFixed(1),
    cmdA: aa.angle,
    seen: seen ? seen.angle : null,
    id: seen ? seen.id : null,
    spd: seen ? Math.hypot(seen.vx || 0, seen.vy || 0) : null,
    fireA: !!aa.fire,
    moveA: aa.dx !== 0 || aa.dy !== 0,
  });
  const done = g.step([aa, ab]);
  if (done) break;
}

const n = rows.length;
const seenN = rows.filter((r) => r.seen !== null).length;
console.log("steps:", n, "| B saw A (foes non-empty):", seenN, "/", n, "| A fired on", rows.filter((r) => r.fireA).length, "of them");

// (2) engine passthrough: what B sees at decision k should equal A's command at decision k-1
let same = 0, diff = 0, worst = 0;
for (let i = 1; i < n; i++) {
  if (rows[i].seen === null || rows[i - 1].cmdA === null) continue;
  const d = Math.atan2(Math.sin(rows[i].seen - rows[i - 1].cmdA), Math.cos(rows[i].seen - rows[i - 1].cmdA));
  if (Math.abs(d) < 1e-9) same++; else { diff++; worst = Math.max(worst, Math.abs(d)); }
}
console.log("passthrough: seen[k] == cmdA[k-1] for", same, "frames, differs on", diff, "| worst difference (rad):", worst.toFixed(4));

// (3) does the observed angle's *change* correlate with the code's first difference at the expected phase?
let num = 0, den = 0, cnt = 0;
for (let i = 1; i < n; i++) {
  const stp = Math.floor(rows[i].t * 10);
  const ci = (((Math.floor((stp - 1) / SYM) % CODE.length) + CODE.length) % CODE.length);
  const ci2 = (((Math.floor((stp - 2) / SYM) % CODE.length) + CODE.length) % CODE.length);
  const dcd = CODE[ci] - CODE[ci2];
  const prev = rows[i - 1].seen, cur = rows[i].seen;
  if (prev === null || cur === null || rows[i].fireA || rows[i - 1].fireA) continue;
  const turn = Math.atan2(Math.sin(cur - prev), Math.cos(cur - prev));
  num += (turn / AMP) * dcd; den += Math.abs(turn / AMP); cnt++;
}
console.log("correlation of observed barrel turn vs code first-difference:",
  cnt ? (num / (den || 1e-9)).toFixed(3) : "n/a", "over", cnt, "usable frames  (expect ~ +0.5..1.0 if the signal is present)");

console.log("first 20 frames: step t cmdA seen id spd fire move");
for (let i = 0; i < Math.min(20, n); i++) {
  const r = rows[i];
  console.log("%d t=%s cmdA=%s seen=%s id=%s spd=%s fire=%s move=%s",
    r.step, r.t,
    r.cmdA === null ? "-" : r.cmdA.toFixed(3),
    r.seen === null ? "-" : r.seen.toFixed(3),
    r.id === undefined ? "-" : r.id,
    r.spd === null ? "-" : r.spd.toFixed(1),
    r.fireA, r.moveA);
}
