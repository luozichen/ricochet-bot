// Do the seed ranges used for the three-way comparison differ in character?
// If one range's maps more often nudge a bot into storm mastery (nearest storm zone much
// closer than nearest lava), an adaptive-mastery bot is systematically weaker there.
const { arena } = require("./engine-loader");

function stats(start, n) {
  let storm = 0, ice = 0, lava = 0, zonesTotal = 0;
  for (let s = start; s < start + n; s++) {
    const m = arena(s);
    const sx = m.start[0][0], sy = m.start[0][1];
    let dLava = 1e9, dStorm = 1e9, dIce = 1e9;
    for (const z of m.zones || []) {
      const cx = z.x + z.w * 0.5, cy = z.y + z.h * 0.5;
      const d = Math.hypot(cx - sx, cy - sy);
      if (z.type === "lava" && d < dLava) dLava = d;
      else if (z.type === "storm" && d < dStorm) dStorm = d;
      else if (z.type === "ice" && d < dIce) dIce = d;
    }
    zonesTotal += (m.zones || []).length;
    if (dStorm + 90 < dLava) storm++;
    else if (dIce + 90 < dLava) ice++;
    else lava++;
  }
  return { storm, ice, lava, avgZones: (zonesTotal / n).toFixed(1) };
}

const R = [[13800000, "13.8M (gen30 vs released)"], [14000000, "14.0M (master vs released)"],
           [14100000, "14.1M (gen30 vs Ember2)"], [14200000, "14.2M (gen30 vs master)"]];
console.log("range            | storm-leaning | ice-leaning | lava-leaning | avg zones/map");
for (const [s, label] of R) {
  const st = stats(s, 1200);
  console.log(label.padEnd(16) + " | " +
    String(st.storm).padStart(13) + " | " + String(st.ice).padStart(11) + " | " +
    String(st.lava).padStart(12) + " | " + st.avgZones);
}
