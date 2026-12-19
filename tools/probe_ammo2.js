// Does a hit from an element the victim does NOT master give the VICTIM a stack?
// Scripted experiment: the shooter stands still and fires; we inject its ammo each step, force the
// victim's mastery on frame 1, and read the VICTIM's stacks + ammo afterwards.
//   node tools/probe_ammo2.js
const { arena, game, fastView } = require("./engine-loader");

function run({ masteryOf, ammo, label, steps = 150 }) {
  const g = game(arena(26000000));
  const f0 = (s) => {                          // shooter (p[0]), passive movement
    const me = s.me, foe = s.foes && s.foes[0];
    const r = { dx: 0, dy: 0, angle: me.angle || 0, fire: false };
    if (foe) { r.angle = Math.atan2(foe.y - me.y, foe.x - me.x); r.fire = !me.locked && me.cd <= 0.001; }
    return r;
  };
  const f1 = (s, m) => {                       // victim (p[1]): forced mastery, never fires back
    const r = { dx: 0, dy: 0, angle: s.me.angle || 0, fire: false };
    if (m.first === undefined) { r.mastery = masteryOf; m.first = 1; }
    return r;
  };
  const mem = [{}, {}];
  const snap = () => ({
    hp: g.p[1].hp,
    stacks: [g.p[1].debuffs.burn.stacks, g.p[1].debuffs.frost.stacks, g.p[1].debuffs.shock.stacks],
    timers: [g.p[1].debuffs.burn.timer > 0 ? 1 : 0, g.p[1].debuffs.frost.timer > 0 ? 1 : 0, g.p[1].debuffs.shock.timer > 0 ? 1 : 0],
    slow: g.p[1].debuffs.slow.timer > 0 ? 1 : 0, freeze: g.p[1].debuffs.freeze.timer > 0 ? 1 : 0,
    paralyze: g.p[1].debuffs.paralyze.timer > 0 ? 1 : 0,
    ammo: { ...g.p[1].ammo },
  });
  const b0 = snap();
  for (let i = 0; i < steps; i++) {
    Object.assign(g.p[0].ammo, { fire: ammo.fire || 0, ice: ammo.ice || 0, lightning: ammo.lightning || 0 });
    if (g.step([f0(fastView(g, 0)), f1(fastView(g, 1), mem[1])])) break;
  }
  const b1 = snap();
  console.log("### %s" % label);
  console.log("  victim mastery=%s hp %d->%d", g.p[1].mastery, b0.hp, b1.hp);
  console.log("  victim stacks [burn,frost,shock] %s -> %s   (timers active %s)",
    JSON.stringify(b0.stacks), JSON.stringify(b1.stacks), JSON.stringify(b1.timers));
  console.log("  victim slow=%d freeze=%d paralyze=%d | victim ammo(fire/ice/light)=%s",
    b1.slow, b1.freeze, b1.paralyze, JSON.stringify([Math.round(b1.ammo.fire), Math.round(b1.ammo.ice), Math.round(b1.ammo.lightning)]));
  console.log("  shooter hits/shots %d/%d | victim hits/shots %d/%d", g.p[0].hits, g.p[0].shots, g.p[1].hits, g.p[1].shots);
}

console.log("--- does a hostile hit give the VICTIM stacks of an element it does NOT master? ---");
run({ masteryOf: "ice",   ammo: { fire: 3000 },      label: "fire ammo      -> ICE victim   (not its element)" });
run({ masteryOf: "lava",  ammo: { fire: 3000 },      label: "fire ammo      -> LAVA victim  (immune)" });
run({ masteryOf: "lava",  ammo: { ice: 3000 },       label: "ice ammo       -> LAVA victim  (not its element)" });
run({ masteryOf: "storm", ammo: { lightning: 3000 }, label: "lightning ammo -> STORM victim (immune)" });
run({ masteryOf: "lava",  ammo: { lightning: 3000 }, label: "lightning ammo -> LAVA victim  (not its element)" });
