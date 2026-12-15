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

function fastView(g, i) {
  return g.view(i);
}

module.exports = { ENGINE_DIR, arena, game, RULES, resolveBotPath, loadBot, fastView };
