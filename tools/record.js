"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { ENGINE_DIR, arena, game, loadBot, fastView } = require("./engine-loader");

const args = process.argv.slice(2);
if (args.length < 2) {
  console.log("Usage: node tools/record.js <botA.js> <botB.js> [--seed 100] [--flip] [--max-steps 2400] [--out logs/replay.html]");
  process.exit(1);
}

const botA = loadBot(args[0]);
const botB = loadBot(args[1]);
let seed = 100;
let flipped = false;
let maxSteps = 2400;
let outPath = null;

for (let i = 2; i < args.length; i++) {
  if (args[i] === "--seed") seed = +args[++i];
  else if (args[i] === "--flip") flipped = true;
  else if (args[i] === "--max-steps") maxSteps = +args[++i];
  else if (args[i] === "--out") outPath = path.resolve(args[++i]);
}

if (!outPath) {
  const logDir = path.resolve(__dirname, "..", "logs");
  fs.mkdirSync(logDir, { recursive: true });
  outPath = path.join(logDir, `replay_${botA.name}_vs_${botB.name}_s${seed}${flipped ? "_flip" : ""}.html`);
}

const map = arena(seed);
if (flipped) map.start.reverse();
const g = game(map);
const fns = [botA.fn, botB.fn];
const mem = [{}, {}];

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

const frames = [];
const events = [];
const names = [botA.name.toUpperCase(), botB.name.toUpperCase()];
const buffNames = { shield: "SHIELD", power: "POWER", prism: "PRISM", cloak: "CLOAK" };

let prevSnap = null;
function pushFrame(p, balls, items, time) {
  const t = r2(time / 100);
  if (prevSnap) {
    for (let i = 0; i < 2; i++) {
      const o = p[i], pr = prevSnap[i];
      for (const k of Object.keys(buffNames)) {
        if (o[k] > pr[k] + 0.05) {
          events.push({ t, f: frames.length, i, text: `${names[i]} picked up ${buffNames[k]} (${o[k].toFixed(1)}s)` });
        }
      }
      if (pr.cloak > 0 && o.cloak <= 0) {
        events.push({ t, f: frames.length, i, text: `${names[i]} ${o.shots > pr.shots ? "fired (cloak broken)" : "cloak expired"}` });
      }
      if (o.hits > pr.hits) {
        const dmg = Math.round(prevSnap[1 - i].hp - p[1 - i].hp);
        events.push({ t, f: frames.length, i, text: `${names[i]} HIT ${names[1 - i]} (${dmg > 0 ? "-" + dmg + " HP" : "hit"})` });
      }
      if (o.misses > pr.misses) {
        events.push({ t, f: frames.length, i, text: `${names[i]} close-range miss (<64px)` });
      }
    }
  }
  prevSnap = p.map((o) => ({ ...o }));
  frames.push({
    t,
    p: p.map((o, idx) => ({
      id: o.id ?? idx,
      x: r1(o.x), y: r1(o.y), vx: r1(o.vx), vy: r1(o.vy),
      angle: r2(o.angle), hp: r1(o.hp),
      cd: r2(o.cd), lock: r2(o.lock), locked: !!o.locked,
      shield: r1(o.shield), power: r1(o.power), prism: r1(o.prism), cloak: r1(o.cloak),
      spans: o.spans || {},
      hits: o.hits, shots: o.shots, misses: o.misses, picks: o.picks,
    })),
    b: balls.map((b) => ({
      id: b.id, x: r1(b.x), y: r1(b.y), vx: r1(b.vx), vy: r1(b.vy),
      owner: b.owner, bounces: b.bounces,
    })),
    items: items.map((it) => ({ x: it.x, y: it.y, type: it.type })),
  });
}

// Initial frame
pushFrame(
  g.p.map((o) => ({ ...o, cd: 0, lock: 0, shield: 0, power: 0, prism: 0, cloak: 0 })),
  [],
  g.items,
  0,
);

let done = false;
for (let step = 0; step < maxSteps; step++) {
  const actions = [fns[0](fastView(g, 0), mem[0]), fns[1](fastView(g, 1), mem[1])];
  // Exact 50 FPS recording (every 0.02s, matching Judy's app.js!)
  done = g.step(actions, (p, balls, items, time) => {
    pushFrame(p, balls, items, time);
  });
  if (done) break;
}

const h0 = g.p[0].hp, h1 = g.p[1].hp;
const winner = !done
  ? "STALL (Max Steps)"
  : h0 > 0 && h1 === 0
    ? `${names[0]} WINS`
    : h1 > 0 && h0 === 0
      ? `${names[1]} WINS`
      : "DRAW (60s no-damage or simultaneous KO)";

const iconsJs = fs.readFileSync(path.join(ENGINE_DIR, "icons.js"), "utf8");
const drawJs = fs.readFileSync(path.join(ENGINE_DIR, "draw.js"), "utf8");

const payload = {
  names,
  seed,
  flipped,
  winner,
  map: { seed: map.seed, seats: map.seats, paths: map.paths, walls: map.walls, zones: map.zones },
  frames,
  events,
};

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Ricochet Replay: ${names[0]} vs ${names[1]} (Seed ${seed})</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #141a20; color: #e6edf3; font-family: system-ui, -apple-system, Segoe UI, sans-serif; display: flex; flex-direction: column; align-items: center; padding: 14px; gap: 10px; }
  .top { width: 1220px; max-width: 98vw; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .card { flex: 1; background: #1c242c; border: 1px solid #323c46; border-radius: 8px; padding: 10px 14px; }
  .card.a { border-left: 4px solid #51e6ba; }
  .card.b { border-left: 4px solid #ff7968; }
  .row { display: flex; justify-content: space-between; align-items: baseline; }
  .name { font-weight: 700; font-size: 16px; }
  .hp-num { font-weight: 700; font-size: 18px; font-variant-numeric: tabular-nums; }
  .bar-bg { height: 8px; background: #10161c; border-radius: 4px; margin: 6px 0; overflow: hidden; }
  .bar { height: 100%; transition: width 0.03s linear; }
  .card.a .bar { background: #51e6ba; }
  .card.b .bar { background: #ff7968; }
  .meta { font-size: 12px; color: #9ca3af; display: flex; justify-content: space-between; }
  .buffs { font-size: 12px; margin-top: 4px; min-height: 16px; display: flex; gap: 6px; flex-wrap: wrap; }
  .tag { padding: 1px 6px; border-radius: 4px; font-weight: 600; font-size: 11px; }
  .tag.sh { background: #0f766e; color: #ccfbf1; }
  .tag.pw { background: #b45309; color: #fef3c7; }
  .tag.pr { background: #7e22ce; color: #f3e8ff; }
  .tag.cl { background: #1e40af; color: #dbeafe; }
  .tag.warn { background: #92400e; color: #fef3c7; }
  .mid { text-align: center; min-width: 220px; }
  .clock { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .sub { font-size: 12px; color: #9ca3af; }
  .main { width: 1220px; max-width: 98vw; display: flex; gap: 12px; align-items: flex-start; }
  #field { background: #1d252d; border: 1px solid #465058; border-radius: 10px; width: 960px; height: 540px; flex-shrink: 0; }
  .sidebar { flex: 1; height: 540px; background: #1c242c; border: 1px solid #323c46; border-radius: 8px; display: flex; flex-direction: column; overflow: hidden; }
  .sidebar h3 { margin: 0; padding: 10px 12px; font-size: 13px; border-bottom: 1px solid #323c46; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.05em; }
  .log { flex: 1; overflow-y: auto; padding: 8px 10px; font-size: 12px; display: flex; flex-direction: column; gap: 4px; }
  .ev { padding: 4px 6px; border-radius: 4px; cursor: pointer; border-left: 3px solid transparent; }
  .ev:hover { background: #28333e; }
  .ev.a { border-left-color: #51e6ba; }
  .ev.b { border-left-color: #ff7968; }
  .controls { width: 1220px; max-width: 98vw; background: #1c242c; border: 1px solid #323c46; border-radius: 8px; padding: 10px 14px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  button, select { background: #26313c; color: #e6edf3; border: 1px solid #3b4856; border-radius: 6px; padding: 5px 10px; cursor: pointer; font-size: 13px; }
  button:hover { background: #344352; }
  input[type=range] { flex: 1; min-width: 220px; }
  label { font-size: 12px; color: #9ca3af; display: flex; align-items: center; gap: 4px; cursor: pointer; }
</style>
</head>
<body>
<div class="top">
  <div class="card a">
    <div class="row"><span class="name" id="na"></span><span class="hp-num" id="ha">100</span></div>
    <div class="bar-bg"><div class="bar" id="ba" style="width:100%"></div></div>
    <div class="meta"><span id="sa"></span><span id="pa"></span></div>
    <div class="buffs" id="fa"></div>
  </div>
  <div class="mid">
    <div class="clock" id="clock">00:00.0</div>
    <div class="sub" id="info"></div>
    <div class="sub" id="distInfo" style="margin-top:2px;"></div>
  </div>
  <div class="card b">
    <div class="row"><span class="name" id="nb"></span><span class="hp-num" id="hb">100</span></div>
    <div class="bar-bg"><div class="bar" id="bb" style="width:100%"></div></div>
    <div class="meta"><span id="sb"></span><span id="pb"></span></div>
    <div class="buffs" id="fb"></div>
  </div>
</div>

<div class="main">
  <canvas id="field" width="1920" height="1080"></canvas>
  <div class="sidebar">
    <h3>Event Log (click to jump)</h3>
    <div class="log" id="log"></div>
  </div>
</div>

<div class="controls">
  <button id="playBtn">Pause</button>
  <button id="prevBtn">&larr; Step (0.02s)</button>
  <button id="nextBtn">Step &rarr;</button>
  <select id="spd">
    <option value="0.25">0.25x</option>
    <option value="0.5">0.5x</option>
    <option value="1" selected>1x</option>
    <option value="2">2x</option>
    <option value="4">4x</option>
  </select>
  <input id="seek" type="range" min="0" value="0" />
  <label><input type="checkbox" id="show64" /> 64px miss ring</label>
</div>

<script>
const sound = { play() {} };
function randomStream(seed) {
  let a = Math.imul(seed ^ (seed >>> 16), 0x9e3779b1) >>> 0;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
}
${iconsJs}
${drawJs}

const D = ${JSON.stringify(payload).replaceAll("<", "\\u003c")};
const seek = document.getElementById("seek");
seek.max = D.frames.length - 1;
document.getElementById("na").textContent = "A: " + D.names[0];
document.getElementById("nb").textContent = "B: " + D.names[1];
document.getElementById("info").textContent = "Seed " + D.seed + (D.flipped ? " (Flipped)" : "") + " · " + D.winner;

const logEl = document.getElementById("log");
D.events.forEach((ev) => {
  const div = document.createElement("div");
  div.className = "ev " + (ev.i === 0 ? "a" : "b");
  div.textContent = ev.t.toFixed(1).padStart(5, " ") + "s  " + ev.text;
  div.onclick = () => { playing = false; updatePlayBtn(); idxFrame = ev.f; render(); };
  logEl.appendChild(div);
});

let idxFrame = 0, playing = true, lastTs = 0, acc = 0;
function updatePlayBtn() { document.getElementById("playBtn").textContent = playing ? "Pause" : "Play"; }
document.getElementById("playBtn").onclick = () => { playing = !playing; updatePlayBtn(); };
document.getElementById("prevBtn").onclick = () => { playing = false; updatePlayBtn(); idxFrame = Math.max(0, idxFrame - 1); render(); };
document.getElementById("nextBtn").onclick = () => { playing = false; updatePlayBtn(); idxFrame = Math.min(D.frames.length - 1, idxFrame + 1); render(); };
seek.oninput = () => { idxFrame = +seek.value; render(); };
window.addEventListener("keydown", (e) => {
  if (e.code === "Space") { e.preventDefault(); playing = !playing; updatePlayBtn(); }
  else if (e.code === "ArrowLeft") { playing = false; updatePlayBtn(); idxFrame = Math.max(0, idxFrame - 1); render(); }
  else if (e.code === "ArrowRight") { playing = false; updatePlayBtn(); idxFrame = Math.min(D.frames.length - 1, idxFrame + 1); render(); }
});

function fmtTime(t) {
  const m = Math.floor(t / 60), s = (t % 60).toFixed(1).padStart(4, "0");
  return String(m).padStart(2, "0") + ":" + s;
}

function render(now = performance.now()) {
  const f = D.frames[idxFrame];
  seek.value = idxFrame;
  document.getElementById("clock").textContent = fmtTime(f.t);
  const d = Math.hypot(f.p[0].x - f.p[1].x, f.p[0].y - f.p[1].y);
  const distEl = document.getElementById("distInfo");
  distEl.textContent = "Dist: " + d.toFixed(0) + "px" + (d < 64 ? " (CLOSE MISS ZONE!)" : "");
  distEl.style.color = d < 64 ? "#fbbf24" : "#9ca3af";

  ["a", "b"].forEach((k, i) => {
    const o = f.p[i];
    document.getElementById("h" + k).textContent = Math.ceil(o.hp);
    document.getElementById("b" + k).style.width = Math.max(0, o.hp) + "%";
    const accPct = o.shots ? ((o.hits / o.shots) * 100).toFixed(1) : "0.0";
    document.getElementById("s" + k).textContent = "Hits " + o.hits + "/" + o.shots + " (" + accPct + "%) · Misses " + o.misses;
    document.getElementById("p" + k).textContent = "Picks " + o.picks;
    const tags = [];
    if (o.shield > 0) tags.push('<span class="tag sh">SHIELD ' + o.shield.toFixed(1) + 's</span>');
    if (o.power > 0) tags.push('<span class="tag pw">POWER ' + o.power.toFixed(1) + 's</span>');
    if (o.prism > 0) tags.push('<span class="tag pr">PRISM ' + o.prism.toFixed(1) + 's</span>');
    if (o.cloak > 0) tags.push('<span class="tag cl">CLOAK ' + o.cloak.toFixed(1) + 's</span>');
    if (o.lock > 0) tags.push('<span class="tag warn">LOCKED ' + o.lock.toFixed(1) + 's</span>');
    document.getElementById("f" + k).innerHTML = tags.join("");
  });

  draw(D.map, f, now);

  if (document.getElementById("show64").checked) {
    ink.save();
    ink.strokeStyle = "rgba(255,208,96,0.22)";
    ink.lineWidth = 1.2;
    ink.setLineDash([4, 4]);
    for (const o of f.p) {
      if (o.hp > 0) { ink.beginPath(); ink.arc(o.x, o.y, 64, 0, tau); ink.stroke(); }
    }
    ink.restore();
  }
}

function loop(ts) {
  if (lastTs && playing) {
    const spd = +document.getElementById("spd").value;
    acc += ((ts - lastTs) / 1000) * spd;
    while (acc >= 0.02) {
      acc -= 0.02;
      if (idxFrame < D.frames.length - 1) {
        const prev = D.frames[idxFrame];
        idxFrame++;
        effects(prev, D.frames[idxFrame]);
      } else {
        playing = false;
        updatePlayBtn();
        break;
      }
    }
    render(ts);
  }
  lastTs = ts;
  requestAnimationFrame(loop);
}
render();
requestAnimationFrame(loop);
</script>
</body>
</html>`;

fs.writeFileSync(outPath, html, "utf8");
console.log(`Recorded ${frames.length} frames @ 50fps (${(g.time / 100).toFixed(1)}s) | ${winner} | Saved: ${outPath}`);
