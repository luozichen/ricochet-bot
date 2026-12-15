"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { arena, game, loadBot, fastView } = require("./engine-loader");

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
        const dmg = Math.round(pr.hp !== undefined ? prevSnap[1 - i].hp - p[1 - i].hp : 20);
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
    p: p.map((o) => ({
      x: r1(o.x), y: r1(o.y), a: r2(o.angle), hp: r1(o.hp),
      cd: r2(o.cd), lk: r2(o.lock), z: o.zone || "",
      sh: r1(o.shield), pw: r1(o.power), pr: r1(o.prism), cl: r1(o.cloak),
      h: o.hits, s: o.shots, m: o.misses, pk: o.picks,
    })),
    b: balls.map((b) => [r1(b.x), r1(b.y), b.owner, b.damage > 20 ? 1 : 0, b.until > time ? 1 : 0]),
    it: items.map((it) => [it.x, it.y, it.type === "prism" ? "r" : it.type[0]]),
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
  done = g.step(actions, (p, balls, items, time) => {
    // Record at 20 FPS (every 0.05s) or on final frame
    if (time % 5 === 0 || p.some((o) => o.hp === 0)) {
      pushFrame(p, balls, items, time);
    }
  });
  if (done) break;
}

const h0 = g.p[0].hp, h1 = g.p[1].hp;
const winner = !done ? "STALL (Max Steps)" : h0 > 0 && h1 === 0 ? `${names[0]} WINS` : h1 > 0 && h0 === 0 ? `${names[1]} WINS` : "DRAW";

const payload = {
  names,
  seed,
  flipped,
  winner,
  map: { paths: map.paths, zones: map.zones },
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
  body { margin: 0; background: #0f131a; color: #e6edf3; font-family: system-ui, -apple-system, Segoe UI, sans-serif; display: flex; flex-direction: column; align-items: center; padding: 14px; gap: 10px; }
  .top { width: 1220px; max-width: 98vw; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .card { flex: 1; background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 10px 14px; }
  .card.a { border-left: 4px solid #38bdf8; }
  .card.b { border-left: 4px solid #fb7185; }
  .row { display: flex; justify-content: space-between; align-items: baseline; }
  .name { font-weight: 700; font-size: 16px; }
  .hp-num { font-weight: 700; font-size: 18px; font-variant-numeric: tabular-nums; }
  .bar-bg { height: 8px; background: #21262d; border-radius: 4px; margin: 6px 0; overflow: hidden; }
  .bar { height: 100%; transition: width 0.04s linear; }
  .card.a .bar { background: #38bdf8; }
  .card.b .bar { background: #fb7185; }
  .meta { font-size: 12px; color: #9ca3af; display: flex; justify-content: space-between; }
  .buffs { font-size: 12px; margin-top: 4px; min-height: 16px; display: flex; gap: 6px; flex-wrap: wrap; }
  .tag { padding: 1px 6px; border-radius: 4px; font-weight: 600; font-size: 11px; }
  .tag.sh { background: #1d4ed8; color: #dbeafe; }
  .tag.pw { background: #b91c1c; color: #fee2e2; }
  .tag.pr { background: #7e22ce; color: #f3e8ff; }
  .tag.cl { background: #374151; color: #e5e7eb; }
  .tag.warn { background: #92400e; color: #fef3c7; }
  .mid { text-align: center; min-width: 190px; }
  .clock { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .sub { font-size: 12px; color: #9ca3af; }
  .main { width: 1220px; max-width: 98vw; display: flex; gap: 12px; align-items: flex-start; }
  canvas { background: #0b0f15; border: 1px solid #30363d; border-radius: 8px; width: 960px; height: 540px; flex-shrink: 0; }
  .sidebar { flex: 1; height: 540px; background: #161b22; border: 1px solid #30363d; border-radius: 8px; display: flex; flex-direction: column; overflow: hidden; }
  .sidebar h3 { margin: 0; padding: 10px 12px; font-size: 13px; border-bottom: 1px solid #30363d; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.05em; }
  .log { flex: 1; overflow-y: auto; padding: 8px 10px; font-size: 12px; display: flex; flex-direction: column; gap: 4px; }
  .ev { padding: 4px 6px; border-radius: 4px; cursor: pointer; border-left: 3px solid transparent; }
  .ev:hover { background: #21262d; }
  .ev.a { border-left-color: #38bdf8; }
  .ev.b { border-left-color: #fb7185; }
  .ev.cur { background: #1f2937; }
  .controls { width: 1220px; max-width: 98vw; background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 10px 14px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  button, select { background: #21262d; color: #e6edf3; border: 1px solid #30363d; border-radius: 6px; padding: 5px 10px; cursor: pointer; font-size: 13px; }
  button:hover { background: #30363d; }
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
  <canvas id="cv" width="960" height="540"></canvas>
  <div class="sidebar">
    <h3>Event Log (click to jump)</h3>
    <div class="log" id="log"></div>
  </div>
</div>

<div class="controls">
  <button id="playBtn">Pause</button>
  <button id="prevBtn">&larr; Step</button>
  <button id="nextBtn">Step &rarr;</button>
  <select id="spd">
    <option value="0.25">0.25x</option>
    <option value="0.5">0.5x</option>
    <option value="1" selected>1x</option>
    <option value="2">2x</option>
    <option value="4">4x</option>
  </select>
  <input id="seek" type="range" min="0" value="0" />
  <label><input type="checkbox" id="show64" checked /> Show 64px miss ring</label>
</div>

<script>
const D = ${JSON.stringify(payload).replaceAll("<", "\\u003c")};
const cv = document.getElementById("cv"), ctx = cv.getContext("2d");
const seek = document.getElementById("seek");
seek.max = D.frames.length - 1;
document.getElementById("na").textContent = "A: " + D.names[0];
document.getElementById("nb").textContent = "B: " + D.names[1];
document.getElementById("info").textContent = "Seed " + D.seed + (D.flipped ? " (Flipped)" : "") + " · " + D.winner;

const logEl = document.getElementById("log");
D.events.forEach((ev, idx) => {
  const div = document.createElement("div");
  div.className = "ev " + (ev.i === 0 ? "a" : "b");
  div.dataset.f = ev.f;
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

const zoneStyles = {
  lava: ["rgba(239,68,68,0.22)", "#f87171", "LAVA"],
  ice: ["rgba(56,189,248,0.18)", "#7dd3fc", "ICE"],
  storm: ["rgba(168,85,247,0.20)", "#c084fc", "STORM"],
};
const itemStyles = {
  s: ["#3b82f6", "S"],
  p: ["#ef4444", "P"],
  c: ["#9ca3af", "C"],
  r: ["#a855f7", "3"],
};

function render() {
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
    const accPct = o.s ? ((o.h / o.s) * 100).toFixed(1) : "0.0";
    document.getElementById("s" + k).textContent = "Hits " + o.h + "/" + o.s + " (" + accPct + "%) · Misses " + o.m;
    document.getElementById("p" + k).textContent = "Picks " + o.pk;
    const tags = [];
    if (o.sh > 0) tags.push('<span class="tag sh">SHIELD ' + o.sh.toFixed(1) + 's</span>');
    if (o.pw > 0) tags.push('<span class="tag pw">POWER ' + o.pw.toFixed(1) + 's</span>');
    if (o.pr > 0) tags.push('<span class="tag pr">PRISM ' + o.pr.toFixed(1) + 's</span>');
    if (o.cl > 0) tags.push('<span class="tag cl">CLOAK ' + o.cl.toFixed(1) + 's</span>');
    if (o.lk > 0) tags.push('<span class="tag warn">LOCKED ' + o.lk.toFixed(1) + 's</span>');
    document.getElementById("f" + k).innerHTML = tags.join("");
  });

  // Canvas draw
  ctx.clearRect(0, 0, 960, 540);
  ctx.fillStyle = "#0b0f15";
  ctx.fillRect(0, 0, 960, 540);

  // Subtle grid
  ctx.strokeStyle = "rgba(255,255,255,0.03)";
  ctx.lineWidth = 1;
  for (let x = 60; x < 960; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 540); ctx.stroke(); }
  for (let y = 60; y < 540; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(960, y); ctx.stroke(); }

  // Zones
  for (const z of D.map.zones) {
    const [fill, stroke, label] = zoneStyles[z.type];
    ctx.fillStyle = fill;
    ctx.fillRect(z.x, z.y, z.w, z.h);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.fillStyle = stroke;
    ctx.font = "bold 11px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(label, z.x + z.w / 2, z.y + z.h / 2 + 4);
  }

  // Walls
  ctx.lineCap = "round";
  for (const p of D.map.paths) {
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = p.width || 8;
    ctx.beginPath();
    ctx.moveTo(p.points[0][0], p.points[0][1]);
    for (let i = 1; i < p.points.length; i++) ctx.lineTo(p.points[i][0], p.points[i][1]);
    ctx.stroke();
    // Golden endpoints
    ctx.fillStyle = "#f59e0b";
    for (const pt of [p.points[0], p.points[p.points.length - 1]]) {
      ctx.beginPath(); ctx.arc(pt[0], pt[1], 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Items
  for (const [x, y, code] of f.it) {
    // Distinguish power vs prism ('p' -> power, wait: both start with p! handled below)
    const st = itemStyles[code] || ["#a855f7", "?"];
    ctx.fillStyle = st[0];
    ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "bold 11px system-ui"; ctx.textAlign = "center";
    ctx.fillText(st[1], x, y + 4);
  }

  // Bullets
  for (const [x, y, owner, isPow, isFree] of f.b) {
    ctx.fillStyle = owner === 0 ? "#38bdf8" : "#fb7185";
    ctx.beginPath(); ctx.arc(x, y, isPow ? 5.2 : 4, 0, Math.PI * 2); ctx.fill();
    if (isFree) {
      ctx.strokeStyle = "#e879f9"; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }

  // Tanks
  const show64 = document.getElementById("show64").checked;
  f.p.forEach((o, i) => {
    const col = i === 0 ? "#38bdf8" : "#fb7185";
    ctx.save();
    if (o.cl > 0) ctx.globalAlpha = 0.42;
    if (show64) {
      ctx.strokeStyle = "rgba(251,191,36,0.16)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(o.x, o.y, 64, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (o.sh > 0) {
      ctx.strokeStyle = "#60a5fa"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(o.x, o.y, 21, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(o.x, o.y, 16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2; ctx.stroke();
    // Aim barrel
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + Math.cos(o.a) * 22, o.y + Math.sin(o.a) * 22); ctx.stroke();
    // Label
    ctx.fillStyle = "#0f172a"; ctx.font = "bold 11px system-ui"; ctx.textAlign = "center";
    ctx.fillText(i === 0 ? "A" : "B", o.x, o.y + 4);
    ctx.restore();
  });
}

function loop(ts) {
  if (lastTs && playing) {
    const spd = +document.getElementById("spd").value;
    acc += ((ts - lastTs) / 1000) * spd;
    while (acc >= 0.05) {
      acc -= 0.05;
      if (idxFrame < D.frames.length - 1) idxFrame++;
      else { playing = false; updatePlayBtn(); break; }
    }
    render();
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
console.log(`Recorded ${frames.length} frames (${(g.time / 100).toFixed(1)}s) | ${winner} | Saved: ${outPath}`);
