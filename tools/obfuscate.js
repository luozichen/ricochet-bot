"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { arena, game, loadBot, fastView } = require("./engine-loader");

const args = process.argv.slice(2);
if (args.length < 2) {
  console.error("Usage: node tools/obfuscate.js <inputRaw.js> <outputObfuscated.js> [--banner 'CHALLENGER-I']");
  process.exit(1);
}

const inPath = path.resolve(args[0]);
const outPath = path.resolve(args[1]);
let banner = "CHALLENGER-I";
let heavy = true;
for (let i = 2; i < args.length; i++) {
  if (args[i] === "--banner") banner = args[++i];
  else if (args[i] === "--light") heavy = false;
  else if (args[i] === "--heavy") heavy = true;
}

let src = fs.readFileSync(inPath, "utf8");

// === Pass 1: Flatten /*PARAMS*/ object into anonymous array _P[...] ===
const paramRe = /const\s+P\s*=\s*\/\*PARAMS\*\/([\s\S]*?)\/\*END_PARAMS\*\/;/;
const pm = src.match(paramRe);
if (pm) {
  const obj = JSON.parse(pm[1]);
  const keys = Object.keys(obj);
  const vals = keys.map((k) => obj[k]);
  src = src.replace(paramRe, `const _P = ${JSON.stringify(vals)};`);
  // Replace P.<key> with _P[idx] (longest keys first to avoid prefix collisions)
  const sortedKeys = keys.slice().sort((a, b) => b.length - a.length);
  for (const k of sortedKeys) {
    const idx = keys.indexOf(k);
    src = src.replace(new RegExp(`\\bP\\.${k}\\b`, "g"), `_P[${idx}]`);
  }
}

// === Pass 2: Mangle all bot memory properties m.<prop> -> m._0, m._1, ... ===
const memPropRe = /\bm\.([A-Za-z_][A-Za-z0-9_]*)\b/g;
const memProps = new Set();
let mm;
while ((mm = memPropRe.exec(src)) !== null) memProps.add(mm[1]);
const memList = Array.from(memProps).sort((a, b) => b.length - a.length);
const memMap = new Map();
memList.forEach((p, idx) => memMap.set(p, `_${idx.toString(36)}`));
for (const p of memList) {
  src = src.replace(new RegExp(`\\bm\\.${p}\\b`, "g"), `m.${memMap.get(p)}`);
}

// === Pass 3: Encode key strategy string literals (light mode only; heavy mode uses RC4 string array) ===
if (!heavy) {
  const secretStrings = [
    "adaptive_ls", "adaptive", "lava", "storm", "ice",
    "medkit", "power", "shield", "prism", "haste", "ricochet", "vamp", "cloak",
  ];
  const shift = 7;
  const encodedTable = secretStrings.map((str) =>
    Array.from(str).map((ch) => ch.charCodeAt(0) + shift)
  );
  const decoderFn = `const _T=${JSON.stringify(encodedTable)};const _S=(i)=>String.fromCharCode(..._T[i].map((c)=>c-${shift}));`;
  src = src.replace(`"use strict";`, `"use strict";\n  ${decoderFn}`);
  for (let i = 0; i < secretStrings.length; i++) {
    const lit = JSON.stringify(secretStrings[i]);
    src = src.split(lit).join(`_S(${i})`);
  }
}

// === Pass 4: AST minification & identifier mangling via terser ===
const tmpIn = path.join(path.dirname(outPath), ".tmp_obf_in.js");
const tmpMid = path.join(path.dirname(outPath), ".tmp_obf_mid.js");
const tmpOut = path.join(path.dirname(outPath), ".tmp_obf_out.js");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(tmpIn, src, "utf8");

try {
  const nodeBinDir = path.dirname(process.execPath);
  const npxBin = path.join(nodeBinDir, "npx");
  const env = { ...process.env, PATH: `${nodeBinDir}:/usr/bin:/bin` };
  execFileSync(
    npxBin,
    [
      "-y", "terser", tmpIn,
      "-o", tmpMid,
      "--compress", "passes=2,dead_code=true,drop_console=true",
      "--mangle", "toplevel=false",
      "--mangle-props", "regex=/^(invLen2|minX|maxX|minY|maxY|vert|horiz|sc1|p1|los1|hasIt1|fvx|fvy|ldx|ldy|foeTurn|lastHpSum|lastZoneRefresh|lastFoeCell|lastMeCell|lastItCell|distBuf|foeDistBuf|meDistBuf|zDefIn|zMaybe|zTick|zCost|prevItems|prevPicks|shotParity|seenAt|ZG_W|ZG_H|segs|heap)$/",
    ],
    { stdio: "inherit", env },
  );
  src = fs.readFileSync(tmpMid, "utf8");

  if (heavy) {
    // === Pass 4b: Convert semantic/engine API property accesses to bracket strings ===
    // so javascript-obfuscator encrypts every single one into its rotated base64 string array.
    const apiProps = [
      "ballLightnings", "iceArmorHp", "maxBounces", "ultStacks", "ultReady",
      "ultStorm", "ultFire", "ultCd", "lightning", "ricochet", "debuffs",
      "mastery", "bounces", "shield", "radius", "ammoCd", "cloak", "prism",
      "power", "haste", "items", "zones", "balls", "paths", "points",
      "timer", "stacks", "owner", "panic", "picks", "shock", "vamp",
      "ammo", "slow", "mine", "fire", "type", "tick", "poly", "left",
      "foe", "ice", "hp", "cd", "me",
    ];
    for (const p of apiProps) {
      src = src.replace(new RegExp(`\\.${p}\\b`, "g"), `[${JSON.stringify(p)}]`);
    }
    fs.writeFileSync(tmpMid, src, "utf8");

    // === Pass 5: Heavy obfuscation via javascript-obfuscator ===
    execFileSync(
      npxBin,
      [
        "-y", "javascript-obfuscator", tmpMid,
        "--output", tmpOut,
        "--compact", "true",
        "--control-flow-flattening", "true",
        "--control-flow-flattening-threshold", "0.45",
        "--dead-code-injection", "false",
        "--numbers-to-expressions", "true",
        "--identifier-names-generator", "mangled",
        "--string-array", "true",
        "--string-array-encoding", "base64",
        "--string-array-rotate", "true",
        "--string-array-shuffle", "true",
        "--string-array-threshold", "1",
        "--string-array-wrappers-count", "1",
        "--string-array-wrappers-chained-calls", "false",
        "--transform-object-keys", "true",
        "--rename-globals", "false",
        "--reserved-names", "^decide$",
        "--seed", "20261216",
      ],
      { stdio: "inherit", env },
    );
    src = fs.readFileSync(tmpOut, "utf8");
  }
} finally {
  for (const f of [tmpIn, tmpMid, tmpOut]) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
}

const finalCode = `// ${banner}\n${src.trim()}\n`;
fs.writeFileSync(outPath, finalCode, "utf8");
const kb = finalCode.length / 1024;
console.log(`Obfuscated ${path.basename(inPath)} -> ${path.basename(outPath)} (${kb.toFixed(2)} KiB / 128 KiB, mode=${heavy ? "heavy" : "light"})`);
if (kb >= 128) {
  console.error(`FAILED: size ${kb.toFixed(2)} KiB exceeds 128 KiB limit!`);
  process.exit(1);
}

// === Pass 6: 100% Bit-Identity & Speed Verification vs Raw ===
const fnRaw = loadBot(inPath).fn;
const fnObf = loadBot(outPath).fn;
let turns = 0, diffs = 0;
let sumRaw = 0, sumObf = 0, maxObf = 0;
for (let sd = 6100; sd < 6106; sd++) {
  const g = game(arena(sd));
  const mR = {}, mO = {}, mOpp = {};
  for (let st = 0; st < 600; st++) {
    const v0 = fastView(g, 0);
    const t0 = performance.now();
    const rR = fnRaw(v0, mR);
    sumRaw += performance.now() - t0;
    const t1 = performance.now();
    const rO = fnObf(v0, mO);
    const dtO = performance.now() - t1;
    sumObf += dtO;
    if (dtO > maxObf) maxObf = dtO;
    turns++;
    if (
      rR.dx !== rO.dx || rR.dy !== rO.dy ||
      rR.angle !== rO.angle || rR.fire !== rO.fire ||
      rR.mastery !== rO.mastery || rR.ult !== rO.ult
    ) {
      diffs++;
      if (diffs <= 3) console.error("DIFF at seed", sd, "step", st, rR, rO);
    }
    const r1 = fnRaw(fastView(g, 1), mOpp);
    if (g.step([rR, r1])) break;
  }
}
console.log(`Bit-identity verification: ${turns} turns, ${diffs} diffs`);
console.log(`Timing: raw avg ${(sumRaw / turns).toFixed(2)}ms | obf avg ${(sumObf / turns).toFixed(2)}ms, max ${maxObf.toFixed(2)}ms (limit 600ms)`);
if (diffs > 0) {
  console.error("FAILED bit-identity check!");
  process.exit(1);
}
console.log("PASSED 100% bit-identical obfuscation!");
