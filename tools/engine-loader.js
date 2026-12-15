"use strict";
const path = require("node:path");
const fs = require("node:fs");

const ENGINE_DIR = path.resolve(
  process.env.ENGINE_DIR || path.join(__dirname, "..", "vendor", "ricochet-arena"),
);

if (!fs.existsSync(path.join(ENGINE_DIR, "engine.js"))) {
  throw new Error(
    `Engine not found at ${ENGINE_DIR}. Run 'git submodule update --init --recursive' or set ENGINE_DIR.`,
  );
}

const { arena } = require(path.join(ENGINE_DIR, "arena.js"));
const { game, RULES } = require(path.join(ENGINE_DIR, "engine.js"));

function resolveBotPath(p) {
  if (fs.existsSync(p)) return path.resolve(p);
  const inEngine = path.join(ENGINE_DIR, p);
  if (fs.existsSync(inEngine)) return inEngine;
  const inBots = path.join(__dirname, "..", "bots", p);
  if (fs.existsSync(inBots)) return inBots;
  return path.resolve(p);
}

function loadBot(filePath) {
  const full = resolveBotPath(filePath);
  const code = fs.readFileSync(full, "utf8");
  const size = Buffer.byteLength(code, "utf8");
  const fn = Function(`"use strict";\n${code}\n;return decide;`)();
  if (typeof fn !== "function") throw new Error(`${full} did not define function decide(s, m)`);
  return { fn, size, path: full, name: path.basename(full, ".js") };
}

function snapTank(o) {
  return {
    ...o,
    cd: o.cd / (o.power ? 200 : 100),
    lock: o.lock / 100,
    shield: o.shield / 100,
    power: o.power / 100,
    prism: o.prism / 100,
    cloak: o.cloak / 100,
    spans: { ...o.spans },
  };
}

function fastView(g, i) {
  const time = g.time;
  const p = g.p;
  const balls = g.balls;
  const bOut = new Array(balls.length);
  for (let k = 0; k < balls.length; k++) {
    const b = balls[k];
    bOut[k] = {
      id: b.id,
      x: b.x,
      y: b.y,
      vx: b.vx,
      vy: b.vy,
      bounces: b.bounces,
      mine: b.owner === i,
      left: b.left,
      damage: b.damage,
      free: Math.max(0, (b.until - time) / 100),
    };
  }
  const foeSnap = p[1 - i].cloak || p[1 - i].hp <= 0 ? null : snapTank(p[1 - i]);
  return {
    W: 960,
    H: 540,
    t: time / 100,
    me: snapTank(p[i]),
    foe: foeSnap,
    foes: foeSnap ? [foeSnap] : [],
    rules: RULES,
    paths: g.map.paths,
    walls: g.map.walls,
    zones: g.map.zones,
    items: g.items,
    balls: bOut,
  };
}

module.exports = { ENGINE_DIR, arena, game, RULES, resolveBotPath, loadBot, fastView };
