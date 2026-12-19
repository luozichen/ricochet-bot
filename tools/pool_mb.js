#!/usr/bin/env node
"use strict";
// Pool several fixed-budget multiblock runs (disjoint seed ranges) into ONE estimate.
// Why: quoting a single fresh range as the verdict is selection bias -- both ranges are samples
// of the same treatment, so the correct statistic is the pool.
//   node tools/pool_mb.js diag/mb_A.txt diag/mb_B.txt [...]
const fs = require("node:fs");

const S = [0, 0.25, 0.5, 0.75, 1];
const erfc = (x) => {                       // one-sided tail (verbatim from tools/sprt.js)
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(
    -z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
    t * (-0.82215223 + t * 0.17087277)))))))),
  );
  return x >= 0 ? r : 2 - r;
};

const files = process.argv.slice(2);
if (!files.length) { console.log("usage: node tools/pool_mb.js <mb_run.txt> ..."); process.exit(1); }

let buckets = [0, 0, 0, 0, 0], pairs = 0, games = [0, 0, 0];
const blockMeans = [];
for (const f of files) {
  const txt = fs.readFileSync(f, "utf8");
  let got = false;
  for (const line of txt.split("\n")) {
    const m = line.match(/Ptnml \[([^\]]+)\]/);
    if (m) {
      const b = m[1].split(",").map((x) => parseInt(x.trim(), 10));
      if (b.length === 5 && b.every((x) => Number.isFinite(x))) { for (let i = 0; i < 5; i++) buckets[i] += b[i]; got = true; }
      const pp = line.match(/(\d+)\s+pairs/); if (pp) pairs += parseInt(pp[1], 10);
      const g = line.match(/games (\d+)-(\d+)-(\d+)/);
      if (g) { games[0] += +g[1]; games[1] += +g[2]; games[2] += +g[3]; }
    }
    const bl = line.match(/\|\s*\d+\s*\|[^|]*\|[^|]*\|\s*(\d+)-(\d+)-(\d+)\s*\|/);
    if (bl) {
      const w = +bl[1], l = +bl[2], d = +bl[3];
      if (w + l + d > 0) blockMeans.push((w + 0.5 * d) / (w + l + d));
    }
  }
  if (!got) console.log("  (no pentanomial found in " + f + ")");
}

const N = buckets.reduce((a, b) => a + b, 0);
const m = S.reduce((a, s, i) => a + s * buckets[i], 0) / N;
const m2 = S.reduce((a, s, i) => a + s * s * buckets[i], 0) / N;
const se = Math.sqrt(Math.max(1e-12, m2 - m * m) / N);
const z = (m - 0.5) / se;
const elo = -400 * Math.log10(1 / Math.min(0.999, Math.max(0.001, m)) - 1);

console.log("=== pooled over " + files.length + " file(s) ===");
files.forEach((f) => console.log("  " + f));
console.log("pairs " + (pairs || N) + " | games " + games[0] + "-" + games[1] + "-" + games[2]);
console.log("Ptnml [" + buckets.join(", ") + "]  (LL, LD, WL/DD, WD, WW)");
const lossish = buckets[0] + buckets[1], split = buckets[2], winish = buckets[3] + buckets[4];
console.log("trinomial: loss-ish " + lossish + " (" + (100 * lossish / N).toFixed(1) + "%) | split " +
  split + " (" + (100 * split / N).toFixed(1) + "%) | win-ish " + winish + " (" + (100 * winish / N).toFixed(1) + "%)");
console.log("decisive pairs: LL " + buckets[0] + " vs WW " + buckets[4] + " -> our share " +
  (100 * buckets[4] / Math.max(1, buckets[0] + buckets[4])).toFixed(2) + "% of " +
  (buckets[0] + buckets[4]) + " resolved");
console.log("pair score " + (m * 100).toFixed(3) + "% (SE " + (se * 100).toFixed(3) + "%) | z=" + z.toFixed(2) +
  " | one-sided p=" + (0.5 * erfc(z / Math.SQRT2)).toFixed(4) + " | Elo " + (elo >= 0 ? "+" : "") + elo.toFixed(1));
if (blockMeans.length) {
  const mean = blockMeans.reduce((a, b) => a + b, 0) / blockMeans.length;
  const sd = Math.sqrt(blockMeans.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, blockMeans.length - 1));
  const seB = sd / Math.sqrt(blockMeans.length);
  console.log("block-level cross-check over " + blockMeans.length + " blocks: mean " + (mean * 100).toFixed(3) +
    "% (SE " + (seB * 100).toFixed(3) + "%) | z=" + ((mean - 0.5) / seB).toFixed(2) +
    "   <- admits map-to-map variance; the conservative read");
}
