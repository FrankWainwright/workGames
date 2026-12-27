// Full Slew without the page: loads the rules, and drives them with keys the way a person would.
//
//   node dev/tests/full-slew-driver.cjs [races] [circuit] [skill]     prints laps, walls hit and finishing places by skill and level
//
// The driver sees the road through `pilot` in race.js, but only `delay` seconds later, and can only press or not press.
// `foresight` is how much of that delay it makes up for by reading the road ahead. A
// key goes down when the pilot steers more than `dead`, and small corrections come as taps.
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
require(path.join(ROOT, 'games/_shared/library/core.js'));
for (const f of ['track', 'car', 'race']) require(path.join(ROOT, `games/full-slew/${f}.js`));
const FS = globalThis.FullSlew;

const SKILLS = {
  poor: { delay: 0.26, foresight: 0.4, dead: 0.45, drifts: 0.35, eye: 0.6, nerve: 1.05, thrift: 0.98 },
  fair: { delay: 0.19, foresight: 0.7, dead: 0.35, drifts: 0.8, eye: 0.72, nerve: 0.95, thrift: 0.7 },
  good: { delay: 0.13, foresight: 1, dead: 0.25, drifts: 1, eye: 0.82, nerve: 0.95, thrift: 0.45 },
};

/** A pair of hands: call it every step with the car, get the keys that are down. */
function hands(skill, seed = 1) {
  const S = SKILLS[skill];
  const dice = globalThis.WorkGames.library.rng(`hands ${skill} ${seed}`);
  const mind = { eye: S.eye, nerve: S.nerve, thrift: S.thrift, lag: S.delay * S.foresight, line: 0.5, lane: dice.range(-5, 5), burning: false };
  const seen = [];
  let duty = 0;
  let bold = true; // whether it remembers to drift in this bend
  let was = false;
  return (car, track) => {
    seen.push(FS.pilot(car, track, mind));
    if (seen.length < S.delay / FS.DT) return { steer: 0, drift: false, boost: false };
    const a = seen.shift();
    // Between "not at all" and "hard" a key can only be tapped: this many tenths of the time, twelve times a second.
    duty += a.steer * FS.DT * 12;
    let steer = 0;
    if (Math.abs(a.steer) > 0.85) steer = Math.sign(a.steer);
    else if (Math.abs(a.steer) > S.dead * 0.5) steer = Math.abs(duty) % 1 < Math.abs(a.steer) ? Math.sign(a.steer) : 0;
    if (a.drift && !was) bold = dice() < S.drifts;
    was = a.drift;
    return { steer, drift: a.drift && bold, boost: a.boost, brake: a.brake };
  };
}

/** One race by scripted hands. Returns what happened to the player. */
function race({ circuit = 'carousel', skill = 'fair', level = 'normal', seed = 1, laps = 3, rivals = 7 } = {}) {
  const track = FS.makeTrack(FS.CIRCUITS[circuit]);
  const r = FS.makeRace({ track, laps, rivals, level, seed });
  const me = r.cars[0];
  const press = hands(skill, seed);
  const seen = {};
  const at = [];
  r.tell = (name, data, car) => {
    if (car !== me) return;
    seen[name] = (seen[name] || 0) + 1;
    if (name === 'slam' || name === 'fall') at.push(`${name} ${Math.round(((me.s % track.length) + track.length) % track.length)}`);
  };
  let slewing = 0;
  let steps = 0;
  while (!r.over && r.time < 400) {
    r.step(FS.DT, press(me, track));
    if (r.time > 0) steps++;
    if (me.side) slewing++;
  }
  return { r, me, place: r.place(me), laps: me.laps, seen, at, slewing: slewing / steps, time: r.time };
}

module.exports = { FS, SKILLS, hands, race };

if (require.main === module) {
  const races = +process.argv[2] || 6;
  const [, , , only, hand] = process.argv;
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  for (const circuit of Object.keys(FS.CIRCUITS)) {
    if (only && only !== circuit) continue;
    for (const skill of Object.keys(SKILLS)) {
      if (hand && hand !== skill) continue;
      for (const level of Object.keys(FS.LEVELS)) {
        const all = Array.from({ length: races }, (_, i) => race({ circuit, skill, level, seed: i + 1 }));
        console.log(
          `${circuit.padEnd(11)}${skill.padEnd(5)} v ${level.padEnd(7)} lap ${mean(all.flatMap((a) => a.laps)).toFixed(1)} s, place ${all.map((a) => a.place).join(' ')} (mean ${mean(all.map((a) => a.place)).toFixed(1)}), ` +
            `slewing ${(mean(all.map((a) => a.slewing)) * 100).toFixed(0)}%, slams ${mean(all.map((a) => a.seen.slam || 0)).toFixed(1)}, scrapes ${mean(all.map((a) => a.seen.scrape || 0)).toFixed(1)}, falls ${mean(all.map((a) => a.seen.fall || 0)).toFixed(1)}, bumps ${mean(all.map((a) => a.seen.bump || 0)).toFixed(1)}, top ${(Math.max(...all.map((a) => a.me.best)) * 3.6).toFixed(0)} km/h`,
        );
      }
    }
  }
}
