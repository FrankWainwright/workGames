// A scripted hand with chalk and clippers for Hock and Hoof, in Node. For setting the numbers in clip.js.
//   node dev/tests/hock-clipper.cjs [horses]      // prints quality and time for poor, fair and good hands
const path = require('path');
const base = path.resolve(__dirname, '..', '..', 'games', 'hock-and-hoof');
for (const f of ['ring', 'groom', 'clip']) require(path.join(base, `${f}.js`));
const H = globalThis.HockAndHoof || window.HockAndHoof;
const { NX, NY, CELL, X0 } = H.COAT;
const SHEET = NX * NY;

/** shake: how far off the line in metres. speed: metres a second. heed: whether it minds the ears. with: rows done the wrong way. */
function clip({ seed = 1, id = 'star', at = [-0.1, 1.2], shake = 0.01, speed = 0.45, heed = true, with: wrong = 0, sides = [0] } = {}) {
  const s = H.clipping({ seed });
  const rnd = H.dice(seed * 41 + 9);
  const DT = 1 / 60;
  for (const side of sides) s.stamp(side, at, id);
  s.next();
  const wait = () => { while (heed && (s.warn > 0 || s.shift > 0)) s.step(DT); };
  for (const side of sides) for (let pass = 0; pass < 3; pass++) for (let j = 0; j < NY; j += 3) {
    const row = [];
    for (let i = 0; i < NX; i++) if (s.want[side * SHEET + j * NX + i] && s.cut[side * SHEET + j * NX + i] < 0.9) row.push(i);
    if (!row.length) continue;
    let [a, b] = [X0 + row[0] * CELL, X0 + (row[row.length - 1] + 1) * CELL];
    if (rnd() < wrong) [a, b] = [b, a];
    const y = (j + 0.5) * CELL;
    let x = a;
    let wob = 0;
    while (Math.abs(b - x) > 1e-3) {
      wait();
      const to = x + Math.sign(b - x) * Math.min(Math.abs(b - x), speed * DT);
      const next = wob * 0.93 + (rnd() - 0.5) * shake * 1.5;
      // hair over a gap in the pattern is left alone
      const c = Math.floor(((x + to) / 2 - X0) / CELL);
      if (row.some((i) => Math.abs(i - c) < 2)) s.shave(side, [x, y + wob], [to, y + next], DT);
      wob = next;
      x = to;
      s.step(DT);
    }
    for (let k = 0; k < 20; k++) s.step(DT); // on to the next row
    if (s.finished()) break;
  }
  s.next();
  return s;
}
const HANDS = { poor: { shake: 0.045, speed: 1.3, heed: false, with: 0.5 }, fair: { shake: 0.022, speed: 0.75, with: 0.2 }, good: { shake: 0.008, speed: 0.5 } };
module.exports = { clip, HANDS, H };
if (require.main === module) for (const [name, how] of Object.entries(HANDS)) {
  const n = +process.argv[2] || 24;
  const ids = ['star', 'heart', 'moon', 'bolt'];
  const list = Array.from({ length: n }, (_, i) => clip({ seed: i + 1, id: ids[i % 4], ...how }));
  const mean = (f) => list.reduce((a, s) => a + f(s), 0) / n;
  console.log(name.padEnd(5), `quality ${mean((s) => s.quality()).toFixed(2)}, done ${mean((s) => s.done()).toFixed(2)}, outside ${mean((s) => s.spill()).toFixed(2)}, ${mean((s) => s.time).toFixed(0)} s, ${mean((s) => s.slips).toFixed(1)} slips`);
}
