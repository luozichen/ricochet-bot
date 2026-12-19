// tools/probe_ffa_kin.js - watch a mixed FFA (3 of ours vs 1 foreign) and log what OUR tanks
// actually do, which distinguishes the causes of friendly fire:
//   (a) the foreign tank went INVISIBLE (cloaked / dead) -> the conditional rule switches off
//   (b) the foreign tank was mis-latched as kin -> same
//   (c) genuine accidental shots
// Usage: node tools/probe_ffa_kin.js [ours.js] [foreign.js] [seed] [seconds]
const path = require("node:path");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");

const OURS = resolveBotPath(process.argv[2] || "bots/kin_barrel_auto.js");
const FOE = resolveBotPath(process.argv[3] || "judy/EMBER-II.js");
const seed = +(process.argv[4] || 91000000);
const secs = +(process.argv[5] || 30);

const map = arena(seed, [0, 1, 2, 3]);
const g = game(map);
console.error("GKEYS " + Object.keys(g).join(","));
const fns = [OURS, OURS, OURS, FOE].map((p) => loadBot(p).fn);
const mems = [{}, {}, {}, {}];

const seenByMe = {};          // id -> how many decisions at least one of our tanks could see it
let steps = 0, fireEvents = 0, fireAtKin = 0, fireWithFoeHidden = 0;
const rows = [];
const lastHp = {};

for (let step = 0; step < secs * 10; step++) {
  const views = [], acts = [];
  for (let i = 0; i < 4; i++) { views.push(fastView(g, i)); acts.push(fns[i](views[i], mems[i])); }

  // visibility of every tank, as seen by our tanks 0..2 (foes excludes cloaked tanks)
  const visible = {};                                  // id -> true if seen by any of ours
  for (let i = 0; i < 3; i++) {
    const v = views[i];
    visible[v.me.id] = true;
    for (const f of (v.foes || [])) visible[f.id] = true;
  }
  for (const id of [0, 1, 2, 3]) if (visible[id]) seenByMe[id] = (seenByMe[id] || 0) + 1;
  steps++;

  for (let i = 0; i < 3; i++) {                        // only OUR tanks
    const v = views[i];
    if (acts[i].fire) {
      fireEvents++;
      const ang = acts[i].angle;
      let near = "-", nearD = 1e9;
      // which tank lies along this barrel ray, and how far off the ray is it?
      for (const f of (v.foes || [])) {
        const bearing = Math.atan2(f.y - v.me.y, f.x - v.me.x);
        let off = Math.atan2(Math.sin(ang - bearing), Math.cos(ang - bearing));
        const d = Math.hypot(f.x - v.me.x, f.y - v.me.y);
        if (Math.abs(off) < 0.12 && d < nearD) { nearD = d; near = f.id; }
      }
      const foeSeen = !!(v.foes || []).some((f) => f.id === 3);
      const kinNear = (near === 0 || near === 1 || near === 2);
      if (kinNear) fireAtKin++;
      if (kinNear && !foeSeen) fireWithFoeHidden++;
      rows.push("t=" + v.t.toFixed(1) + " tank" + i + " FIRED at=" + near + " (off-ray " +
        (nearD === 1e9 ? "-" : nearD.toFixed(0)) + "px) foreignVisible=" + (foeSeen ? "y" : "N") +
        " hp=[" + [0, 1, 2, 3].map((k) => (visible[k] ? "?" : "")).join("") + "]");
    }
  }
  for (let i = 0; i < 4; i++) lastHp[i] = views[0].foes && views[0].me ? lastHp[i] : lastHp[i];
  if (g.step(acts)) break;
}

const foeless = steps - 0;
console.log("=== FFA PROBE  ours=%s  foreign=%s  seed=%d ===",
  path.basename(OURS), path.basename(FOE), seed);
console.log("decisions:", steps, "| our fire events:", fireEvents);
console.log("our shots whose barrel ray pointed AT another of ours (within 0.12 rad):", fireAtKin);
console.log("... of those, fired while the FOREIGN tank was invisible:", fireWithFoeHidden);
let vseen = [];
for (const id of [0, 1, 2, 3]) vseen.push("id" + id + " seen " + (seenByMe[id] || 0) + "/" + steps);
console.log("visibility (seen by at least one of ours):", vseen.join(" | "));
console.log("first 30 of our fire events:");
for (const r of rows.slice(0, 30)) console.log("  " + r);
