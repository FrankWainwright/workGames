// A scripted pair of hands for plaiting in Hock and Hoof, in Node. For setting the numbers in plait.js.
//   node dev/tests/hock-plaiter.cjs [horses]      // prints quality and time for poor, fair and good hands
const path = require('path');
const base = path.resolve(__dirname, '..', '..', 'games', 'hock-and-hoof');
for (const f of ['ring', 'plait']) require(path.join(base, `${f}.js`));
const H = globalThis.HockAndHoof || window.HockAndHoof;

/** miss: how far out in seconds it lets go. mix: how often it takes the wrong strand. heed: whether it minds the ears. */
function plait({ seed = 1, miss = 0.06, mix = 0, heed = true, slow = 0.25, aim = 0.5 } = {}) {
  const s = H.plaiting({ seed });
  const rnd = H.dice(seed * 91 + 3);
  const bell = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
  const DT = 1 / 60;
  let wait = 0;
  let want = 0;
  while (!s.done && s.time < 400) {
    if ((wait -= DT) <= 0 && !s.held && !s.rolling && !(heed && (s.warn || s.toss))) {
      s.pull(rnd() < mix ? -s.side() : s.side());
      const a = s.aim();
      want = Math.min(0.96, Math.max(0.15, (a === null ? aim : a) + bell() * miss));
      wait = slow;
    }
    if (s.held && (s.tight >= want || (heed && s.warn && s.warn < 0.6))) (s.let(), (wait = slow));
    s.step(DT);
  }
  return s;
}
const HANDS = { poor: { miss: 0.2, mix: 0.12, heed: false, slow: 0.45 }, fair: { miss: 0.1, mix: 0.04, slow: 0.3 }, good: { miss: 0.045, slow: 0.18 } };
module.exports = { plait, HANDS, H };
if (require.main === module) for (const [name, how] of Object.entries(HANDS)) {
  const n = +process.argv[2] || 60;
  const list = Array.from({ length: n }, (_, i) => plait({ seed: i + 1, ...how }));
  const mean = (f) => list.reduce((a, s) => a + f(s), 0) / n;
  console.log(name.padEnd(5), `quality ${mean((s) => s.quality()).toFixed(2)}, ${mean((s) => s.time).toFixed(0)} s, ${mean((s) => s.tugs).toFixed(1)} tugs, ${mean((s) => s.slips).toFixed(1)} wrong strands`);
}
