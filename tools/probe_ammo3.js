// Does a hit from an element the victim does NOT master give the VICTIM a stack?
// Self-validating: the victim is placed 170px from the shooter at the first angle where the
// shooter actually lands hits (walls block LOS on some spawn pairs). Ammo is injected each step;
// the victim's mastery is forced on frame 1 and it never fires back.
//   node tools/probe_ammo3.js
const { arena, game, fastView } = require("./engine-loader");

function attemptRun({ masteryOf, ammo, steps = 120 }) {
  for (let k = 0; k < 8; k++) {
    const g = game(arena(26000000));
    const me = g.p[0], vic = g.p[1];
    const ang = (k * Math.PI) / 4;
    vic.x = Math.max(40, Math.min(920, me.x + Math.cos(ang) * 170));
    vic.y = Math.max(40, Math.min(500, me.y + Math.sin(ang) * 170));

    const f0 = (s) => {
      const foe = s.foes && s.foes[0];
      const r = { dx: 0, dy: 0, angle: s.me.angle || 0, fire: false };
      if (foe) { r.angle = Math.atan2(foe.y - s.me.y, foe.x - s.me.x); r.fire = !s.me.locked && s.me.cd <= 0.001; }
      return r;
    };
    const mem1 = { first: undefined };
    const f1 = (s) => {
      const r = { dx: 0, dy: 0, angle: s.me.angle || 0, fire: false };
      if (mem1.first === undefined) { r.mastery = masteryOf; mem1.first = 1; }
      return r;
    };
    const snap = () => ({
      hp: g.p[1].hp,
      stacks: [g.p[1].debuffs.burn.stacks, g.p[1].debuffs.frost.stacks, g.p[1].debuffs.shock.stacks],
      slow: g.p[1].debuffs.slow.timer > 0 ? 1 : 0,
      freeze: g.p[1].debuffs.freeze.timer > 0 ? 1 : 0,
      paralyze: g.p[1].debuffs.paralyze.timer > 0 ? 1 : 0,
      ammo: g.p[1].ammo,
    });
    for (let i = 0; i < steps; i++) {
      Object.assign(g.p[0].ammo, { fire: ammo.fire || 0, ice: ammo.ice || 0, lightning: ammo.lightning || 0 });
      if (g.step([f0(fastView(g, 0)), f1(fastView(g, 1))])) break;
    }
    if (g.p[0].hits > 2) return { g, snap: snap(), angle: ang };   // verified clear line
  }
  return null;
}

const CASES = [
  { masteryOf: "ice",   ammo: { fire: 3000 },      label: "fire ammo      -> ICE victim (not its element)" },
  { masteryOf: "lava",  ammo: { fire: 3000 },      label: "fire ammo      -> LAVA victim (IMMUNE)" },
  { masteryOf: "lava",  ammo: { ice: 3000 },       label: "ice ammo       -> LAVA victim (not its element)" },
  { masteryOf: "storm", ammo: { lightning: 3000 }, label: "lightning ammo -> STORM victim (IMMUNE)" },
  { masteryOf: "lava",  ammo: { lightning: 3000 }, label: "lightning ammo -> LAVA victim (not its element)" },
];

console.log("--- does a hostile hit hand the VICTIM stacks of an element it does not master? ---");
for (const c of CASES) {
  const r = attemptRun(c);
  if (!r) { console.log("### " + c.label + " : no clear line of fire found"); continue; }
  const { g, snap } = r;
  console.log("### " + c.label);
  console.log("  victim mastery=" + g.p[1].mastery + " hp=" + snap.hp +
    " stacks[burn,frost,shock]=" + JSON.stringify(snap.stacks) +
    " slow=" + snap.slow + " freeze=" + snap.freeze + " paralyze=" + snap.paralyze);
  console.log("  shooter hits/shots=" + g.p[0].hits + "/" + g.p[0].shots +
    "  victim ammo(fire/ice/light)=" + JSON.stringify([Math.round(snap.ammo.fire), Math.round(snap.ammo.ice), Math.round(snap.ammo.lightning)]));
}
