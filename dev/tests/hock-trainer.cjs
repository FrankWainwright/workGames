// Somebody who teaches a horse a trick in Hock and Hoof, in Node. For setting the numbers in tricks.js.
//   node dev/tests/hock-trainer.cjs [horses]      // prints lessons, quality and time for poor, fair and good trainers
const path = require('path');
const root = path.resolve(__dirname, '..', '..', 'games');
global.window = global.window || {};
const THREE = require(path.join(root, '_shared', 'vendor', 'three.min.js'));
require(path.join(root, '_shared', 'horse', 'mesh.js'));
require(path.join(root, '_shared', 'horse', 'rig.js'));
const Moves = require(path.join(root, '_shared', 'horse', 'moves.js'));
for (const f of ['ring', 'tricks']) require(path.join(root, 'hock-and-hoof', `${f}.js`));
const H = globalThis.HockAndHoof || window.HockAndHoof;
const DT = 1 / 60;
let rig = null;
const stand = (seed) => Moves.create({ bones: (rig = rig || window.HorseRig(THREE, { age: 4, rider: false, tack: 'collar' })).frame.bones, seed });

/** wrong: how often it rewards something else. off: seconds its yes is out by. picks: whether it waits for a good try. */
function teach({ trick = 'bow', known = 0, others = {}, seed = 1, wrong = 0, off = 0.1, picks = true, each } = {}) {
  const horse = stand(seed);
  const s = H.tricking(horse, { trick, known, others, seed });
  const rnd = H.dice(seed * 77 + 9);
  const bell = () => (rnd() + rnd() + rnd() - 1.5) * 1.2;
  let plan = null; // { after } the top, or a moment in something else
  let of = null;
  let left = 0;
  while (!s.over && s.time < 200) {
    s.step(DT);
    horse.step(DT);
    if (each) each(s, horse);
    const o = s.offer;
    if (o !== of) (of = o), (plan = null);
    if (!o || s.stage !== 'wait') continue;
    if (!plan) plan = o.right ? { go: true, wait: 0.24 + bell() * off } : { go: rnd() < wrong, wait: 0.4 };
    if (!plan.go) continue;
    if (o.part === 'into' && (plan.wait >= 0 || o.ratio < 0.8)) continue;
    if (plan.wait < 0) plan.wait = 0; // a little too soon
    if ((plan.wait -= DT) > 0) continue;
    plan.go = false;
    // past the mark, or time is running short
    left = H.Tricks.TIME - s.time;
    if (o.right && picks && s.depth < s.mark && left > s.treats * 7) continue;
    s.yes();
  }
  return s;
}
const TRAINERS = { poor: { wrong: 0.35, off: 0.75, picks: false }, fair: { wrong: 0.1, off: 0.35, picks: false }, good: { wrong: 0, off: 0.14, picks: true } };
module.exports = { teach, TRAINERS, H, Moves, stand, DT };
if (require.main === module) {
  const n = Number(process.argv[2]) || 12;
  for (const trick of ['bow', 'spin', 'rear']) for (const [name, how] of Object.entries(TRAINERS)) {
    let [q, t, lessons, left, first, tries] = [0, 0, 0, 0, 0, 0];
    for (let i = 1; i <= n; i++) {
      let known = 0;
      for (let k = 0; k < 20 && known < 1; k++) {
        const s = teach({ trick, known, seed: i * 31 + k, ...how });
        if (!k) (q += s.quality()), (t += s.time), (left += s.treats), (first += s.known), (tries += s.tries);
        known = s.known;
        lessons++;
      }
    }
    console.log(trick.padEnd(5), name.padEnd(5), `quality ${(q / n).toFixed(2)}, ${(t / n).toFixed(0)} s, knows ${(first / n).toFixed(2)} after one lesson and all of it after ${(lessons / n).toFixed(1)}; ${(tries / n).toFixed(0)} tries, carrots left ${(left / n).toFixed(1)}`);
  }
}
