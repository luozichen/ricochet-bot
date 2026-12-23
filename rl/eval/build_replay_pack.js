"use strict";
/**
 * Compiles a recorded 100-game action-tape JSON into a SINGLE self-contained,
 * zero-dependency Terrain Edition HTML Replay Viewer that runs smoothly on any potato PC!
 * Also verifies 100% deterministic engine parity on all 100 games before writing HTML.
 */
const fs = require("node:fs");
const path = require("node:path");
const { ENGINE_DIR, arena, game } = require("../../tools/engine-loader");

const args = process.argv.slice(2);
const inJson = path.resolve(args[0] || "replays/ppo_v3_vs_gen34_100g.json");
const outHtml = path.resolve(args[1] || inJson.replace(/\.json$/i, ".html"));

const pack = JSON.parse(fs.readFileSync(inJson, "utf8"));
const MAST = ["lava", "storm", "ice"];
function unpackAct(arr) {
  return { dx: arr[0], dy: arr[1], angle: arr[2], fire: !!arr[3], ult: !!arr[4], mastery: MAST[arr[5]] || "lava" };
}

// Verify 100% deterministic replay parity locally!
let parityOk = 0;
for (const gm of pack.games) {
  const map = arena(gm.seed, [0, 1]);
  const g = game(map);
  for (let s = 0; s < gm.actions.length; s++) {
    const pair = gm.actions[s];
    if (g.step([unpackAct(pair[0]), unpackAct(pair[1])])) break;
  }
  const h0 = Math.round(g.p[0].hp), h1 = Math.round(g.p[1].hp);
  if (h0 === gm.finalHp[0] && h1 === gm.finalHp[1]) parityOk++;
  else {
    console.error(`[build_replay_pack] Parity mismatch on game #${gm.id} seed=${gm.seed}: got [${h0},${h1}] vs [${gm.finalHp}]`);
  }
}
console.log(`[build_replay_pack] Local engine replay parity: ${parityOk}/${pack.games.length} EXACT!`);
if (parityOk !== pack.games.length) {
  throw new Error("Replay parity check failed!");
}

const readEng = (f) => fs.readFileSync(path.join(ENGINE_DIR, f), "utf8");
const materialData = Object.fromEntries(
  ["rock", "lava", "ice", "storm"].map((k) => [
    k,
    "data:image/webp;base64," + fs.readFileSync(path.join(ENGINE_DIR, "materials", k + ".webp")).toString("base64"),
  ])
);

const engBundle =
  "const materialData=" + JSON.stringify(materialData) + ";\n" +
  "const sound = { play() {} };\n" +
  ["i18n.js", "arena.js", "engine.js", "icons.js", "surfaces.js", "draw.js"].map(readEng).join("\n") +
  "\nif (typeof lang !== 'undefined') lang = 'en';\n";

const safeJson = JSON.stringify(pack).replaceAll("<", "\\u003c");
const { nnWins, oppWins, draws } = pack.summary;
const wr = (((nnWins + 0.5 * draws) / pack.numGames) * 100).toFixed(1);

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Ricochet Arena 100-Game Replay Pack: ${pack.nnName} vs ${pack.oppName} (${wr}%)</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #10161c; color: #e6edf3; font-family: system-ui, -apple-system, Segoe UI, sans-serif; display: flex; flex-direction: column; align-items: center; padding: 12px; gap: 10px; }
  .header { width: 1280px; max-width: 98vw; display: flex; justify-content: space-between; align-items: center; background: #182028; border: 1px solid #2d3743; border-radius: 10px; padding: 10px 16px; flex-wrap: wrap; gap: 10px; }
  .title { font-size: 17px; font-weight: 700; }
  .score-pill { background: #102a24; border: 1px solid #2ea083; color: #6ee7b7; padding: 4px 12px; border-radius: 999px; font-weight: 700; font-size: 14px; }
  .top { width: 1280px; max-width: 98vw; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .card { flex: 1; background: #182028; border: 1px solid #2d3743; border-radius: 8px; padding: 10px 14px; }
  .card.a { border-left: 4px solid #51e6ba; }
  .card.b { border-left: 4px solid #ff7968; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .name { font-weight: 700; font-size: 16px; }
  .hp-num { font-weight: 700; font-size: 18px; font-variant-numeric: tabular-nums; }
  .bar-bg { height: 8px; background: #0d1218; border-radius: 4px; margin: 6px 0; overflow: hidden; }
  .bar { height: 100%; transition: width 0.04s linear; }
  .card.a .bar { background: #51e6ba; }
  .card.b .bar { background: #ff7968; }
  .meta { font-size: 12px; color: #9ca3af; display: flex; justify-content: space-between; }
  .tags { font-size: 11px; margin-top: 4px; min-height: 18px; display: flex; gap: 5px; flex-wrap: wrap; }
  .tag { padding: 1px 6px; border-radius: 4px; font-weight: 600; }
  .tag.lava { background: #7c2d12; color: #fdba74; }
  .tag.storm { background: #4c1d95; color: #ddd6fe; }
  .tag.ice { background: #164e63; color: #a5f3fc; }
  .tag.buff { background: #1f2937; color: #e5e7eb; border: 1px solid #4b5563; }
  .tag.ult { background: #991b1b; color: #fecaca; }
  .mid { text-align: center; min-width: 240px; }
  .clock { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .sub { font-size: 12px; color: #9ca3af; margin-top: 2px; }
  .main { width: 1280px; max-width: 98vw; display: flex; gap: 12px; align-items: flex-start; }
  #field { background: #101e27; border: 1px solid #3c4856; border-radius: 10px; width: 960px; height: 540px; flex-shrink: 0; }
  .sidebar { flex: 1; height: 540px; background: #182028; border: 1px solid #2d3743; border-radius: 8px; display: flex; flex-direction: column; overflow: hidden; min-width: 260px; }
  .side-head { padding: 8px 10px; border-bottom: 1px solid #2d3743; display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .filt { padding: 3px 8px; font-size: 12px; border-radius: 6px; background: #222d38; border: 1px solid #374352; color: #cbd5e1; cursor: pointer; }
  .filt.active { background: #2ea083; border-color: #34d399; color: #052e16; font-weight: 700; }
  .glist { flex: 1; overflow-y: auto; padding: 6px; display: flex; flex-direction: column; gap: 4px; }
  .gitem { padding: 6px 8px; border-radius: 6px; cursor: pointer; font-size: 12px; display: flex; justify-content: space-between; align-items: center; background: #1d2630; border: 1px solid transparent; }
  .gitem:hover { background: #26323f; }
  .gitem.active { border-color: #60a5fa; background: #1e324a; }
  .badge { padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 11px; }
  .badge.nn { background: #064e3b; color: #6ee7b7; }
  .badge.opp { background: #7f1d1d; color: #fca5a5; }
  .badge.draw { background: #374151; color: #d1d5db; }
  .controls { width: 1280px; max-width: 98vw; background: #182028; border: 1px solid #2d3743; border-radius: 8px; padding: 10px 14px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  button, select { background: #24303c; color: #e6edf3; border: 1px solid #3b4856; border-radius: 6px; padding: 5px 10px; cursor: pointer; font-size: 13px; }
  button:hover { background: #324252; }
  input[type=range] { flex: 1; min-width: 200px; }
  label { font-size: 12px; color: #9ca3af; display: flex; align-items: center; gap: 4px; cursor: pointer; }
</style>
</head>
<body>
<div class="header">
  <div class="title">Ricochet Arena 100-Game Replay Pack — ${pack.nnName} vs ${pack.oppName} (Zero-CPU Playback)</div>
  <div class="score-pill">${pack.nnName}: ${nnWins}W - ${oppWins}L - ${draws}D (${wr}%)</div>
</div>

<div class="top">
  <div class="card a">
    <div class="row"><span class="name" id="na"></span><span class="hp-num" id="ha">200</span></div>
    <div class="bar-bg"><div class="bar" id="ba" style="width:100%"></div></div>
    <div class="meta"><span id="sa"></span><span id="pa"></span></div>
    <div class="tags" id="fa"></div>
  </div>
  <div class="mid">
    <div class="clock" id="clock">00:00.0</div>
    <div class="sub" id="info"></div>
    <div class="sub" id="subinfo"></div>
  </div>
  <div class="card b">
    <div class="row"><span class="name" id="nb"></span><span class="hp-num" id="hb">200</span></div>
    <div class="bar-bg"><div class="bar" id="bb" style="width:100%"></div></div>
    <div class="meta"><span id="sb"></span><span id="pb"></span></div>
    <div class="tags" id="fb"></div>
  </div>
</div>

<div class="main">
  <canvas id="field" width="1920" height="1080"></canvas>
  <div class="sidebar">
    <div class="side-head">
      <button class="filt active" data-f="all">All (${pack.numGames})</button>
      <button class="filt" data-f="nn">${pack.nnName} Wins (${nnWins})</button>
      <button class="filt" data-f="opp">${pack.oppName} Wins (${oppWins})</button>
    </div>
    <div class="glist" id="glist"></div>
  </div>
</div>

<div class="controls">
  <button id="prevGameBtn">&laquo; Prev Game</button>
  <button id="playBtn">Pause</button>
  <button id="nextGameBtn">Next Game &raquo;</button>
  <button id="prevBtn">&larr; 0.02s</button>
  <button id="nextBtn">0.02s &rarr;</button>
  <select id="spd">
    <option value="0.5">0.5x</option>
    <option value="1" selected>1x</option>
    <option value="1.5">1.5x</option>
    <option value="2">2x</option>
    <option value="4">4x</option>
  </select>
  <input id="seek" type="range" min="0" value="0" />
  <label><input type="checkbox" id="autoNext" checked /> Auto-next game</label>
</div>

<script>
${engBundle}

const PACK = ${safeJson};
const MAST = ["lava", "storm", "ice"];
function unpackAct(arr) {
  return { dx: arr[0], dy: arr[1], angle: arr[2], fire: !!arr[3], ult: !!arr[4], mastery: MAST[arr[5]] || "lava" };
}

let curFilter = "all";
let curGameIdx = 0;
let curMap = null;
let frames = [];
let idxFrame = 0;
let playing = true;
let lastTs = 0;
let acc = 0;
let endHold = 0;

const seek = document.getElementById("seek");
const glist = document.getElementById("glist");

function filteredIndices() {
  const out = [];
  for (let i = 0; i < PACK.games.length; i++) {
    const g = PACK.games[i];
    if (curFilter === "all" || g.outcome === curFilter) out.push(i);
  }
  return out;
}

function renderList() {
  glist.innerHTML = "";
  const idxs = filteredIndices();
  for (const i of idxs) {
    const gm = PACK.games[i];
    const div = document.createElement("div");
    div.className = "gitem" + (i === curGameIdx ? " active" : "");
    const seatStr = gm.nnSeat === 0 ? "Spawn A" : "Spawn B";
    const hpStr = gm.finalHp[gm.nnSeat] + "-" + gm.finalHp[1 - gm.nnSeat];
    div.innerHTML =
      "<span>#" + String(gm.id).padStart(3, "0") + " · s" + gm.seed + " (" + seatStr + ") · " + gm.duration.toFixed(1) + "s</span>" +
      '<span class="badge ' + gm.outcome + '">' + gm.winnerName + " (" + hpStr + ")</span>";
    div.onclick = () => loadGame(i, true);
    glist.appendChild(div);
  }
}

function loadGame(index, autoPlay = true) {
  curGameIdx = ((index % PACK.games.length) + PACK.games.length) % PACK.games.length;
  const gm = PACK.games[curGameIdx];
  curMap = arena(gm.seed, [0, 1]);
  const w = game(curMap);
  frames = [];
  if (typeof clearEffects === "function") clearEffects();

  // Initial snapshot
  frames.push({
    p: w.p.map((o) => ({ ...o, ammo: { ...(o.ammo || {}) }, debuffs: { ...(o.debuffs || {}) } })),
    b: [],
    items: w.items.map((it) => ({ ...it })),
    zones: w.zones.map((z) => ({ ...z })),
    ballLightnings: [],
    escalation: 0,
    dmgScale: 1,
    time: 0,
    events: [],
  });

  for (let s = 0; s < gm.actions.length; s++) {
    const pair = gm.actions[s];
    const done = w.step(
      [unpackAct(pair[0]), unpackAct(pair[1])],
      (p, balls, items, time, events, zones, escalation, dmgScale, zoneShadows, ballLightnings) => {
        frames.push({
          p: p.map((o) => ({ ...o, ammo: { ...(o.ammo || {}) }, debuffs: { ...(o.debuffs || {}) } })),
          b: balls.map((b) => ({ ...b, elements: [...(b.elements || [])] })),
          items: items.map((it) => ({ ...it })),
          zones: zones ? zones.map((z) => ({ ...z })) : w.zones.map((z) => ({ ...z })),
          ballLightnings: ballLightnings ? ballLightnings.map((bl) => ({ ...bl })) : [],
          escalation: escalation ?? 0,
          dmgScale: dmgScale ?? 1,
          time,
          events: events ? events.slice() : [],
        });
      }
    );
    if (done) break;
  }

  // Keep NN always Cyan (#51e6ba) and Opp always Coral (#ff7968) regardless of spawn seat!
  if (typeof teams !== "undefined") {
    teams[0] = gm.nnSeat === 0 ? "#51e6ba" : "#ff7968";
    teams[1] = gm.nnSeat === 0 ? "#ff7968" : "#51e6ba";
  }

  idxFrame = 0;
  acc = 0;
  endHold = 0;
  playing = autoPlay;
  updatePlayBtn();
  seek.max = Math.max(0, frames.length - 1);
  document.getElementById("na").textContent = "Cyan: " + PACK.nnName + " (" + (gm.nnSeat === 0 ? "Spawn A" : "Spawn B") + ")";
  document.getElementById("nb").textContent = "Coral: " + PACK.oppName + " (" + (gm.nnSeat === 0 ? "Spawn B" : "Spawn A") + ")";
  document.getElementById("info").textContent = "Game #" + gm.id + " · Seed " + gm.seed + " · " + gm.winnerName + " WINS";
  renderList();
  renderFrame();
}

function updatePlayBtn() { document.getElementById("playBtn").textContent = playing ? "Pause" : "Play"; }
document.getElementById("playBtn").onclick = () => { playing = !playing; updatePlayBtn(); };
document.getElementById("prevBtn").onclick = () => { playing = false; updatePlayBtn(); idxFrame = Math.max(0, idxFrame - 1); renderFrame(); };
document.getElementById("nextBtn").onclick = () => { playing = false; updatePlayBtn(); idxFrame = Math.min(frames.length - 1, idxFrame + 1); renderFrame(); };
document.getElementById("prevGameBtn").onclick = () => stepGame(-1);
document.getElementById("nextGameBtn").onclick = () => stepGame(1);
seek.oninput = () => { idxFrame = +seek.value; renderFrame(); };

function stepGame(dir) {
  const idxs = filteredIndices();
  if (!idxs.length) return;
  const pos = idxs.indexOf(curGameIdx);
  const next = pos < 0 ? idxs[0] : idxs[(pos + dir + idxs.length) % idxs.length];
  loadGame(next, true);
}

document.querySelectorAll(".filt").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll(".filt").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    curFilter = btn.dataset.f;
    const idxs = filteredIndices();
    if (idxs.length && !idxs.includes(curGameIdx)) loadGame(idxs[0], true);
    else renderList();
  };
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") { e.preventDefault(); playing = !playing; updatePlayBtn(); }
  else if (e.code === "ArrowLeft") { playing = false; updatePlayBtn(); idxFrame = Math.max(0, idxFrame - 1); renderFrame(); }
  else if (e.code === "ArrowRight") { playing = false; updatePlayBtn(); idxFrame = Math.min(frames.length - 1, idxFrame + 1); renderFrame(); }
  else if (e.key === "n" || e.key === "N") stepGame(1);
  else if (e.key === "p" || e.key === "P") stepGame(-1);
});

function fmtTime(t) {
  const m = Math.floor(t / 60), s = (t % 60).toFixed(1).padStart(4, "0");
  return String(m).padStart(2, "0") + ":" + s;
}

function renderFrame(now = performance.now()) {
  if (!frames.length) return;
  const f = frames[idxFrame];
  seek.value = idxFrame;
  document.getElementById("clock").textContent = fmtTime((f.time || 0) / 100);
  const esc = f.escalation || 0;
  document.getElementById("subinfo").textContent =
    (esc > 0 ? "Escalation x" + (f.dmgScale || 1).toFixed(2) + " · " : "") +
    "Frame " + idxFrame + "/" + (frames.length - 1);

  const gm = PACK.games[curGameIdx];
  const cardSeats = [gm.nnSeat, 1 - gm.nnSeat];
  ["a", "b"].forEach((k, ci) => {
    const o = f.p[cardSeats[ci]];
    const maxHp = (typeof RULES !== "undefined" && RULES.hp) ? RULES.hp : 200;
    document.getElementById("h" + k).textContent = Math.ceil(o.hp) + (o.shieldHp > 0 ? " +" + Math.ceil(o.shieldHp) : "");
    document.getElementById("b" + k).style.width = Math.max(0, Math.min(100, (o.hp / maxHp) * 100)) + "%";
    const accPct = o.shots ? ((o.hits / o.shots) * 100).toFixed(0) : "0";
    document.getElementById("s" + k).textContent = "Hits " + o.hits + "/" + o.shots + " (" + accPct + "%)";
    document.getElementById("p" + k).textContent = "Picks " + (o.picks || 0);
    const tags = [];
    if (o.mastery) tags.push('<span class="tag ' + o.mastery + '">' + o.mastery.toUpperCase() + "</span>");
    if (o.ultFire > 0) tags.push('<span class="tag ult">FIRE ULT ' + o.ultFire.toFixed(1) + "s</span>");
    if (o.ultStorm > 0) tags.push('<span class="tag ult">STORM ULT ' + o.ultStorm.toFixed(1) + "s</span>");
    if (o.ultReady) tags.push('<span class="tag ult">ULT READY</span>');
    if (o.ammo?.fire > 0) tags.push('<span class="tag lava">FireAmmo ' + o.ammo.fire + "</span>");
    if (o.ammo?.ice > 0) tags.push('<span class="tag ice">IceAmmo ' + o.ammo.ice + "</span>");
    if (o.ammo?.lightning > 0) tags.push('<span class="tag storm">BoltAmmo ' + o.ammo.lightning + "</span>");
    for (const bk of ["shield", "power", "prism", "cloak", "haste", "ricochet", "vamp"]) {
      if (o[bk] > 0) tags.push('<span class="tag buff">' + bk.toUpperCase() + " " + o[bk].toFixed(1) + "s</span>");
    }
    document.getElementById("f" + k).innerHTML = tags.join("");
  });

  draw(curMap, f, now);
}

function loop(ts) {
  if (lastTs && playing && frames.length) {
    const spd = +document.getElementById("spd").value;
    if (idxFrame < frames.length - 1) {
      acc += ((ts - lastTs) / 1000) * spd;
      while (acc >= 0.02 && idxFrame < frames.length - 1) {
        acc -= 0.02;
        const prev = frames[idxFrame];
        idxFrame++;
        if (typeof effects === "function") effects(prev, frames[idxFrame]);
      }
      renderFrame(ts);
    } else {
      endHold += (ts - lastTs) / 1000;
      renderFrame(ts);
      if (endHold >= 1.2) {
        if (document.getElementById("autoNext").checked) stepGame(1);
        else { playing = false; updatePlayBtn(); }
      }
    }
  }
  lastTs = ts;
  requestAnimationFrame(loop);
}

loadGame(0, true);
requestAnimationFrame(loop);
</script>
</body>
</html>`;

fs.mkdirSync(path.dirname(outHtml), { recursive: true });
fs.writeFileSync(outHtml, html, "utf8");
console.log(`[build_replay_pack] Built self-contained 100-game viewer (${(fs.statSync(outHtml).size / (1024 * 1024)).toFixed(2)} MB): ${outHtml}`);
