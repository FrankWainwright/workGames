// A scripted groom who combs manes and tails in Hock and Hoof, in Node. For setting the numbers in comb.js.
//   node dev/tests/hock-comber.cjs [tangle]
const path = require('path');
const base = path.resolve(__dirname, '..', '..', 'games', 'hock-and-hoof');
for (const f of ['ring', 'comb']) require(path.join(base, `${f}.js`));
const H = (globalThis.window || globalThis).HockAndHoof;
const DT = 1 / 60;

/**
 * Comb one horse. firm: how hard it pulls (1 is where it hurts). tips: whether it starts with the lowest knot. rush: metres
 * of lock a second. slip: how unsteady the hand is.
 */
function comb({ tangle = 0.5, seed = 1, firm = 0.8, tips = true, rush = 1.1, slip = 0.05, secs = 240 } = {}) {
  const c = H.combing({ tangle }, { seed });
  const rnd = H.dice(seed * 3 + 1);
  const wait = (s) => {
    for (let t = 0; t < s; t += DT) c.step(DT);
  };
  for (const lock of c.locks) {
    for (let tries = 0; tries < 60 && !c.done(lock) && c.time < secs; tries++) {
      wait(c.away ? c.away + 0.1 : 0.28); // finding the place
      const low = c.lowest(lock);
      const from = low && tips ? Math.max(0, low.at - 0.1) : 0.02;
      if (!c.start(lock, from)) continue;
      let hand = from;
      while (c.hold && hand < 1 && c.time < secs) {
        const want = firm * (1 + (rnd() - 0.5) * slip * 4);
        // the hand follows what it feels
        hand += DT * (c.hold.knot ? (c.strain < want ? 0.24 : -0.05) : rush);
        if (c.hold.knot) hand = Math.max(hand, c.hold.at + 0.001);
        c.pull(hand, DT);
        hand -= c.slack();
        c.step(DT);
      }
      c.let();
    }
  }
  return c;
}
module.exports = { H, comb };

if (require.main === module) {
  const tangle = Number(process.argv[2]) || 0.5;
  const kinds = { careful: {}, 'tips, too hard': { firm: 1.05 }, 'tips, timid': { firm: 0.35 }, 'roots first': { tips: false, firm: 0.7 }, hasty: { tips: false, firm: 1.2, rush: 2 } };
  for (const [name, how] of Object.entries(kinds)) {
    const all = Array.from({ length: 12 }, (_, i) => comb({ tangle, seed: i + 1, ...how }));
    const mean = (f) => all.reduce((a, c) => a + f(c), 0) / all.length;
    console.log(name.padEnd(16), `${mean((c) => c.time).toFixed(0)} s, quality ${mean((c) => c.quality()).toFixed(2)}, tugs ${mean((c) => c.tugs).toFixed(1)}, left ${mean((c) => c.left()).toFixed(2)}, mood ${mean((c) => c.mood).toFixed(2)}`);
  }
}
