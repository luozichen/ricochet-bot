// Why does the bot never pick storm even where the map's nearest storm zone is much closer?
// Prints, at frame 0: how many zones the VIEW carries, the distances the bot's rule would see,
// and what it actually returns. Also confines the probe to seed where the MAP rule says storm.
const { arena, game, loadBot, fastView } = require("./engine-loader");
const B = loadBot(process.argv[2]);
const IDLE = { dx: 0, dy: 0, angle: 0, fire: false };

let mapStorm = 0, chosenStorm = 0, tested = 0;
for (let seed = 13000000; seed < 13001000; seed++) {
  const m = arena(seed);
  const sx = m.start[0][0], sy = m.start[0][1];
  let dLava = 1e9, dStorm = 1e9;
  for (const z of m.zones || []) {
    const cx = z.x + z.w * 0.5, cy = z.y + z.h * 0.5;
    const d = Math.hypot(cx - sx, cy - sy);
    if (z.type === "lava" && d < dLava) dLava = d;
    else if (z.type === "storm" && d < dStorm) dStorm = d;
  }
  const mapSaysStorm = dStorm + 90 < dLava;
  if (mapSaysStorm) mapStorm++;

  const g = game(m);
  const mem = {};
  const v = fastView(g, 0);
  const a = B.fn(v, mem);
  const vz = (v.zones || []).length, mz = (m.zones || []).length;
  if (vz !== mz && tested < 3) {
    console.log(`seed ${seed}: map.zones=${mz} view.zones=${vz} mapRule=${mapSaysStorm ? "storm" : "lava"} -> bot chose ${JSON.stringify(a.mastery)}`);
    tested++;
  }
  if (a.mastery === "storm") chosenStorm++;
}
console.log(`\nover 1000 seeds: map-zone rule says storm in ${mapStorm} cases; the bot actually chose storm ${chosenStorm} times`);
