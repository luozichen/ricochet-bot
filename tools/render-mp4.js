"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { arena, game, resolveBotPath, loadBot, fastView } = require("./engine-loader");
const VENDOR_DIR = path.join(__dirname, "..", "vendor", "ricochet-arena");

const args = process.argv.slice(2);
if (args.length < 2) {
  console.error("Usage: node tools/render-mp4.js <botA> <botB> [--seed 31000] [--out videos/match.mp4] [--nameA ...] [--nameB ...] [--fps 50] [--flip]");
  process.exit(1);
}

const pathA = resolveBotPath(args[0]);
const pathB = resolveBotPath(args[1]);
let seed = 31000;
let outFile = null;
let nameA = null;
let nameB = null;
let fps = 50;
let flipped = false;

for (let i = 2; i < args.length; i++) {
  if (args[i] === "--seed") seed = +args[++i];
  else if (args[i] === "--out") outFile = args[++i];
  else if (args[i] === "--nameA") nameA = args[++i];
  else if (args[i] === "--nameB") nameB = args[++i];
  else if (args[i] === "--fps") fps = +args[++i];
  else if (args[i] === "--flip") flipped = true;
}

const botA = loadBot(pathA);
const botB = loadBot(pathB);
nameA = nameA || botA.name;
nameB = nameB || botB.name;
outFile = path.resolve(outFile || path.join(__dirname, "..", "videos", `${nameA}_vs_${nameB}_s${seed}.mp4`));
fs.mkdirSync(path.dirname(outFile), { recursive: true });

// 1. Simulate the exact Terrain Edition match and capture frames + events
const map = arena(seed);
if (flipped) map.start.reverse();
const g = game(map);
const fns = [botA.fn, botB.fn];
const mem = [{}, {}];

const stride = Math.max(1, Math.round(50 / fps)); // engine emits ~50 frames/sec (every 2 physics ticks)
const frames = [];
let pendingEv = [];
let tickIdx = 0;

function pushFrame(p, balls, items, time, events, zones, escalation, dmgScale, zoneShadows, ballLightnings) {
  if (events && events.length) {
    for (let i = 0; i < events.length; i++) pendingEv.push(events[i]);
  }
  tickIdx++;
  if (tickIdx % stride === 0 || tickIdx === 1) {
    frames.push({
      p: p.map((o) => ({
        ...o,
        debuffs: o.debuffs ? JSON.parse(JSON.stringify(o.debuffs)) : undefined,
        ammo: o.ammo ? { ...o.ammo } : undefined,
      })),
      b: balls.map((b) => ({ ...b, elements: [...(b.elements || [])] })),
      items: items.map((it) => ({ ...it })),
      zones: (zones || g.zones || []).map((z) => ({ ...z })),
      ballLightnings: (ballLightnings || []).map((bl) => ({ ...bl })),
      escalation: escalation ?? 0,
      dmgScale: dmgScale ?? 1,
      time,
      events: pendingEv,
    });
    pendingEv = [];
  }
}

for (let step = 0; step < 2400; step++) {
  const actions = [
    g.p[0].hp > 0 ? fns[0](fastView(g, 0), mem[0]) : null,
    g.p[1].hp > 0 ? fns[1](fastView(g, 1), mem[1]) : null,
  ];
  const done = g.step(actions, pushFrame);
  if (done) break;
}
// Flush any trailing events on final frame
if (pendingEv.length && frames.length) {
  frames[frames.length - 1].events.push(...pendingEv);
}
// Hold final frame for 1.6s so viewer sees the KO clearly
const holdCount = Math.round(fps * 1.6);
const lastF = frames[frames.length - 1];
for (let k = 0; k < holdCount; k++) {
  frames.push({ ...lastF, events: [], hold: true });
}

const realFps = frames.length > holdCount && g.time > 0 ? Math.round(((frames.length - holdCount) / (g.time / 100))) : fps;
const encFps = Math.max(15, Math.min(60, realFps || fps));
const h0 = Math.round(g.p[0].hp), h1 = Math.round(g.p[1].hp);
const winnerText = h0 > 0 && h1 <= 0 ? `${nameA} WINS!` : h1 > 0 && h0 <= 0 ? `${nameB} WINS!` : "DRAW";
console.log(`Simulated ${nameA} vs ${nameB} (seed ${seed}): ${winnerText} (${h0} vs ${h1} HP, ${(g.time / 100).toFixed(1)}s, ${frames.length} frames @ ${encFps}fps)`);

// 2. Spawn ffmpeg reading raw PNG stream from stdin -> H.264 MP4 (yuv420p for universal WeChat/Discord/iOS playback)
const ff = spawn("ffmpeg", [
  "-y",
  "-f", "image2pipe",
  "-vcodec", "mjpeg",
  "-framerate", String(encFps),
  "-i", "-",
  "-c:v", "libx264",
  "-preset", "fast",
  "-crf", "18",
  "-pix_fmt", "yuv420p",
  "-movflags", "+faststart",
  outFile,
], { stdio: ["pipe", "inherit", "pipe"] });

let ffErr = "";
ff.stderr.on("data", (d) => { ffErr += d.toString(); });

// 3. Serve Judy's exact draw.js renderer + HUD compositor over ephemeral localhost HTTP
const payload = JSON.stringify({
  map: g.map,
  frames,
  nameA,
  nameB,
  seed,
  winnerText,
  fps,
});

const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Render</title></head>
<body style="margin:0;background:#0a1218;overflow:hidden">
<canvas id="field" width="1920" height="1080" style="display:none"></canvas>
<canvas id="out" width="960" height="604"></canvas>
<script src="/vendor/icons.js"></script>
<script src="/vendor/surfaces.js"></script>
<script src="/vendor/arena.js"></script>
<script src="/vendor/engine.js"></script>
<script src="/vendor/draw.js"></script>
<script>
window.onerror = (msg, src, line) => fetch("/err", { method: "POST", body: msg + " @" + src + ":" + line });
(async () => {
  try {
  const data = await (await fetch("/data.json")).json();
  const field = document.getElementById("field");
  const out = document.getElementById("out");
  const ctx = out.getContext("2d", { alpha: false });
  const HUD_H = 64;
  const W = 960;

  const MAST_LABEL = { lava: "FIRE", ice: "ICE", storm: "STORM" };
  const MAST_COL = { lava: "#ff7a3c", ice: "#6be7ff", storm: "#ffe166" };

  function drawHud(f) {
    ctx.fillStyle = "#0b141c";
    ctx.fillRect(0, 0, W, HUD_H);
    ctx.strokeStyle = "#22384a";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, HUD_H - 0.5); ctx.lineTo(W, HUD_H - 0.5); ctx.stroke();

    const p0 = f.p[0], p1 = f.p[1];
    // Left player (Green / Team 0)
    drawPlayerHud(p0, data.nameA, "#51e6ba", 16, false);
    // Right player (Coral / Team 1)
    drawPlayerHud(p1, data.nameB, "#ff7968", W - 16, true);

    // Center clock & seed
    ctx.textAlign = "center";
    ctx.fillStyle = "#e8f4fc";
    ctx.font = "bold 20px system-ui, sans-serif";
    const sec = (f.time / 100).toFixed(1) + "s";
    ctx.fillText(sec, W / 2, 28);
    ctx.fillStyle = "#7a9bb0";
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText("Ricochet Arena · Seed " + data.seed, W / 2, 48);
  }

  function drawPlayerHud(p, name, color, edgeX, right) {
    const barW = 300, barH = 14;
    const bx = right ? edgeX - barW : edgeX;
    ctx.textAlign = right ? "right" : "left";

    // Name + Mastery tag
    ctx.fillStyle = color;
    ctx.font = "bold 15px system-ui, sans-serif";
    const mTag = p.mastery ? " [" + (MAST_LABEL[p.mastery] || p.mastery.toUpperCase()) + "]" : "";
    ctx.fillText(name + mTag, edgeX, 20);

    // HP text
    const hp = Math.max(0, Math.round(p.hp));
    const sh = Math.round(p.shieldHp || 0);
    const ia = Math.round(p.iceArmorHp || 0);
    let hpStr = hp + " HP";
    if (sh > 0) hpStr += " +" + sh + " SH";
    if (ia > 0) hpStr += " +" + ia + " ICE";
    if (p.ultFire > 0) hpStr += "  ULT FIRE!";
    else if (p.ultStorm > 0) hpStr += "  ULT STORM!";
    else if (p.ultReady) hpStr += "  ULT READY";

    ctx.fillStyle = "#d8ebf7";
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText(hpStr, edgeX, 55);

    // HP Bar background
    ctx.fillStyle = "#182834";
    ctx.fillRect(bx, 27, barW, barH);
    const frac = Math.max(0, Math.min(1, p.hp / 200));
    ctx.fillStyle = color;
    if (right) ctx.fillRect(bx + barW * (1 - frac), 27, barW * frac, barH);
    else ctx.fillRect(bx, 27, barW * frac, barH);

    // Shield / IceArmor overlay strip
    if (sh > 0) {
      const sf = Math.min(1, sh / 65) * 0.35;
      ctx.fillStyle = "#58f0c6";
      if (right) ctx.fillRect(bx + barW * (1 - sf), 27, barW * sf, 4);
      else ctx.fillRect(bx, 27, barW * sf, 4);
    }
    if (ia > 0) {
      const af = Math.min(1, ia / 50) * 0.35;
      ctx.fillStyle = "#6be7ff";
      if (right) ctx.fillRect(bx + barW * (1 - af), 37, barW * af, 4);
      else ctx.fillRect(bx, 37, barW * af, 4);
    }
  }

  for (let i = 0; i < data.frames.length; i++) {
    const f = data.frames[i];
    const simNow = (i * 1000) / data.fps;
    draw(data.map, f, simNow);
    drawHud(f);
    ctx.drawImage(field, 0, 0, 1920, 1080, 0, HUD_H, 960, 540);

    if (f.hold) {
      ctx.fillStyle = "rgba(8, 16, 24, 0.55)";
      ctx.fillRect(W / 2 - 210, HUD_H + 220, 420, 86);
      ctx.strokeStyle = "#51e6ba";
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 210, HUD_H + 220, 420, 86);
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 32px system-ui, sans-serif";
      ctx.fillText(data.winnerText, W / 2, HUD_H + 274);
    }

    const blob = await new Promise((r) => out.toBlob(r, "image/jpeg", 0.93));
    await fetch("/frame", { method: "POST", body: blob });
  }
  await fetch("/done", { method: "POST" });
  } catch (e) {
    await fetch("/err", { method: "POST", body: String(e && e.stack || e) });
  }
})();
</script>
</body>
</html>`;

let received = 0;
let chromeProc = null;

const server = http.createServer((req, res) => {
  if (req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(html);
  }
  if (req.url === "/data.json") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(payload);
  }
  if (req.url.startsWith("/vendor/")) {
    const fname = path.basename(req.url);
    const fp = path.join(VENDOR_DIR, fname);
    if (fs.existsSync(fp)) {
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
      return res.end(fs.readFileSync(fp));
    }
  }
  if (req.url === "/err" && req.method === "POST") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      console.error("BROWSER ERROR:", Buffer.concat(chunks).toString());
      res.writeHead(200); res.end("ok");
      if (chromeProc) chromeProc.kill();
      ff.kill();
      server.close();
      process.exit(1);
    });
    return;
  }
  if (req.url === "/frame" && req.method === "POST") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      const ok = ff.stdin.write(buf);
      received++;
      if (received % 250 === 0) process.stdout.write(`  rendered ${received}/${frames.length} frames\n`);
      if (ok) {
        res.writeHead(200);
        res.end("ok");
      } else {
        ff.stdin.once("drain", () => {
          res.writeHead(200);
          res.end("ok");
        });
      }
    });
    return;
  }
  if (req.url === "/done" && req.method === "POST") {
    res.writeHead(200);
    res.end("bye");
    ff.stdin.end();
    return;
  }
  res.writeHead(404);
  res.end("not found");
});

ff.on("close", (code) => {
  if (chromeProc) chromeProc.kill();
  server.close();
  if (code === 0) {
    const sz = (fs.statSync(outFile).size / (1024 * 1024)).toFixed(2);
    console.log(`Saved MP4: ${outFile} (${sz} MB, ${received} frames)`);
    process.exit(0);
  } else {
    console.error("ffmpeg failed:", code, ffErr.slice(-500));
    process.exit(1);
  }
});

server.listen(0, "127.0.0.1", () => {
  const port = server.address().port;
  const chromePath = "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe";
  chromeProc = spawn(chromePath, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--autoplay-policy=no-user-gesture-required",
    `http://127.0.0.1:${port}/`,
  ], { stdio: "ignore" });
  chromeProc.on("error", (e) => {
    console.error("Failed to launch Chrome:", e.message);
    process.exit(1);
  });
});
