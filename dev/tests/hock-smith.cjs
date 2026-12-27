// A scripted farrier for Hock and Hoof, in Node. For setting the numbers in farrier.js.
//   node dev/tests/hock-smith.cjs
const path = require('path');
const base = path.resolve(__dirname, '..', '..', 'games', 'hock-and-hoof');
for (const f of ['ring', 'farrier']) require(path.join(base, `${f}.js`));
const H = (globalThis.window || globalThis).HockAndHoof;
const { HEEL, BENDS, RIM, MM, SHOE, STRAIGHT } = H.shoeing;
const DT = 1 / 60;

/** Shoe one foot. skill: 0 to 1. order: whether the shoe is worked from the toe back. */
function shoe({ foot = 'fore', seed = 1, skill = 0.6, order = true, secs = 300 } = {}) {
  const s = H.shoeing({ foot }, { seed });
  const rnd = H.dice(seed * 5 + 1);
  const miss = (by) => (rnd() - 0.5) * 2 * by * (1 - skill);
  const wait = (t) => {
    for (let a = 0; a < t - 1e-9; a += DT) s.step(DT);
  };
  const times = {};
  let from = 0;
  const mark = (id) => ((times[id] = s.time - from), (from = s.time));
  const go = (a, b, speed, f) => {
    const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(far / speed / DT));
    for (let i = 1; i <= n; i++) {
      const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      f(at((i - 1) / n), at(i / n));
      s.step(DT);
    }
  };
  for (let t = 0; t < 90 && !s.ready(); t++) {
    const c = s.clods.find((q) => q.left > 0);
    wait(0.3 + s.away);
    const x = c.x + miss(0.15);
    const [a, b] = [[x, c.y - 0.2], [x, c.y + 0.2]];
    if (rnd() > 0.35 + skill) go(b, a, 1.6, (p, q) => s.pick(p, q, DT));
    else go(a, b, 1.6, (p, q) => s.pick(p, q, DT));
  }
  mark('pick');
  s.next();
  const last = 0.86 + skill * 0.14; // when it looks level enough
  for (let t = 0; t < 120 && s.level() < last; t++) {
    const top = s.rim.indexOf(Math.max(...s.rim));
    const u = (top / (RIM - 1)) * 2 - 1 + miss(0.16);
    wait(0.12 + s.away);
    const at = (v) => s.outline(Math.max(-1, Math.min(1, v))).map((q) => q * 0.95);
    for (let k = 0; k < 2; k++) for (const [a, b] of [[-0.05, 0.05], [0.05, -0.05]]) go(at(u + a), at(u + b), 2.2, s.rasp);
  }
  mark('trim');
  s.next();
  for (let t = 0; t < 80 && s.fits() < 1; t++) {
    if (s.heat < 0.3) s.reheat();
    wait(0.55 + s.fire);
    let a = s.advice();
    if (!order) {
      // goes for the worst place first, wherever it is
      const j = s.shoe.reduce((m, d, i) => (Math.abs(d) > Math.abs(s.shoe[m]) ? i : m), 0);
      a = { j, u: (j / (BENDS - 1)) * 2 - 1, from: s.shoe[j] > 0 ? 'outside' : 'inside' };
    }
    if (!a) break;
    const r = Math.hypot(...s.outline(a.u)) + s.bend(a.u) / MM - SHOE / 2 + (a.from === 'outside' ? 0.13 : -0.13);
    const g = (a.u + miss(0.2)) * HEEL;
    s.strike([Math.sin(g) * r, Math.cos(g) * r]);
  }
  mark('fit');
  s.next();
  for (let t = 0; t < 4000 && !s.ready() && s.time < secs; t++) {
    s.step(DT);
    // a hand is late by a little, and by how much is luck
    if (Math.abs(s.lean()) < STRAIGHT * 0.5 && !s.away) {
      wait((0.02 + rnd() * 0.17) * (1 - skill * 0.7));
      s.tap();
      wait(0.3);
    }
  }
  mark('nail');
  s.next();
  return { s, times };
}
module.exports = { H, shoe };

if (require.main === module) {
  for (const [name, how] of Object.entries({ poor: { skill: 0.15 }, fair: { skill: 0.55 }, good: { skill: 0.95 }, 'fair, any order': { skill: 0.55, order: false }, 'fair, hind': { skill: 0.55, foot: 'hind' } })) {
    const all = Array.from({ length: 16 }, (_, i) => shoe({ seed: i + 1, ...how }));
    const mean = (f) => all.reduce((a, r) => a + f(r), 0) / all.length;
    console.log(name.padEnd(16), `quality ${mean((r) => r.s.quality()).toFixed(2)}`, ['pick', 'trim', 'fit', 'nail'].map((k) => `${k} ${mean((r) => r.times[k]).toFixed(0)} s ${mean((r) => r.s.marks()[k]).toFixed(2)}`).join(', '), `blows ${mean((r) => r.s.struck).toFixed(1)}, heats ${mean((r) => r.s.heats).toFixed(1)}, bent ${mean((r) => r.s.bent).toFixed(1)}, sore ${mean((r) => r.s.sore).toFixed(1)}`);
  }
}
