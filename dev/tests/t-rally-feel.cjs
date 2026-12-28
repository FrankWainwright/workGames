// The five handling presets of Rally (feel.js) and the country roads, in Node. Do the presets go from arcade to real
// without a step back, is Real still the car as it was built, does the car stay on its wheels, and can everybody get
// round every road? node dev/tests/rally-feels.cjs prints the numbers. About a minute on four cores.
const assert = require('assert');
const os = require('os');
const { execFile } = require('child_process');
const { IDS, measure } = require('./rally-feels.cjs');
const B = require('./rally-bench.cjs');
const { Rally, DEG } = B;
const { SURFACES, SPEC, HANDS, BRAKES, GRIPS, DIALS } = Rally;
const say = (...a) => console.log('[rally-feel]', ...a);
const between = (v, a, b, what) => assert(v >= a && v <= b, `${what}: ${v.toFixed(3)}, wanted ${a} to ${b}`);

// ---------------------------------------------------------------- Real is the car as it was built
{
  const built = JSON.stringify([SURFACES, HANDS]);
  const real = Rally.numbersOf('real');
  assert.deepStrictEqual(real.spec, JSON.parse(JSON.stringify(SPEC)), 'Real has to be SPEC');
  assert.deepStrictEqual(real.hands, { ...HANDS }, 'and the usual hands');
  for (const [id, s] of Object.entries(real.surfaces)) assert.deepStrictEqual(s, { ...SURFACES[id] }, `and the usual ${id}`);
  assert(real.brakes.bite === 1 && real.brakes.power === 1 && real.brakes.front === BRAKES.real.front && real.grip.hold.join() === GRIPS.real.hold.join(), 'with nothing made up');
  for (const id of [...IDS, 'real']) Rally.wear(id, B.setUp('hardpack').car);
  assert.strictEqual(JSON.stringify([SURFACES, HANDS]), built, 'after trying them all, Real is what it was');
  assert.throws(() => Rally.numbersOf('no'), /no such handling/);
}
// A line of the table goes one way. Where one does not, it has to be on this list, with its reason.
const FREE = ['angle', 'front', 'rear']; // Classic wants the car a little more sideways; grip in corners is what gravity leaves to do
for (const [part, rows] of Object.entries(DIALS)) {
  if (!Array.isArray(rows[0])) continue;
  for (const [name, ...v] of rows) {
    assert.strictEqual(v.length, IDS.length, `${part}.${name}: one number for each preset`);
    const ways = new Set(v.slice(1).map((q, i) => Math.sign(q - v[i])).filter(Boolean));
    assert(ways.size <= 1 || FREE.includes(name), `${part}.${name} goes up and down: ${v.join(', ')}`);
  }
}
say('Real is the car as it was built, and every number goes one way');

// ---------------------------------------------------------------- on the bench
{
  const all = IDS.map(measure);
  const step = (name, by, dir = 1) => {
    const v = all.map((m) => m[name]);
    for (let i = 1; i < v.length; i++) assert(dir * (v[i] - v[i - 1] * (1 + dir * by)) >= 0, `${name}: ${Rally.FEELS[IDS[i]].name} should be ${dir > 0 ? 'more' : 'less'} than ${Rally.FEELS[IDS[i - 1]].name} by ${by * 100}%: ${v.map((q) => q.toFixed(2)).join(', ')}`);
  };
  step('0-100 km/h, hard gravel (s)', 0.03);
  for (const id of ['tarmac', 'hard gravel', 'loose gravel', 'ice']) step(`100-0 km/h, ${id} (m)`, 0.1);
  for (const id of ['tarmac', 'hard gravel', 'loose gravel', 'snow', 'ice']) step(`cornering, ${id} (g)`, 0.07, -1);
  const top = all.map((m) => m['top speed, flat hard gravel (km/h)']);
  assert(top[0] > 270 && top[1] < top[0] - 20 && top[2] < top[1] - 15 && top[3] < top[2] - 10 && Math.abs(top[4] - top[3]) < 5, `top speeds: ${top.map((v) => v.toFixed(0)).join(', ')}`);
  // Arcade and real differ in more than speed: on arcade the surface hardly matters.
  const loose = all.map((m) => m['cornering, ice (g)'] / m['cornering, tarmac (g)']);
  for (let i = 1; i < 4; i++) assert(loose[i] < loose[i - 1] * 0.95, `ice against tarmac: ${loose.map((v) => v.toFixed(2)).join(', ')}`);
  // A held key brings the tail out, and not into a spin.
  all.slice(0, 4).forEach((m, i) => between(m['held key at 80: most sideways (deg)'], 11, 34, `${IDS[i]}: sideways with a held key`));
  all.forEach((m, i) => assert(m['handbrake at 70: straight again after (s)'] < 2.2, `${IDS[i]}: straight again after a handbrake turn in ${m['handbrake at 70: straight again after (s)'].toFixed(1)} s`));
  say(`0-100 in ${all.map((m) => m['0-100 km/h, hard gravel (s)'].toFixed(1)).join(', ')} s, top ${top.map((v) => v.toFixed(0)).join(', ')} km/h, 100-0 on hard gravel in ${all.map((m) => m['100-0 km/h, hard gravel (m)'].toFixed(0)).join(', ')} m`);
}

for (const feel of IDS) {
  // At rest it stands level and at its height, whatever gravity is.
  const rest = B.setUp('tarmac', { feel });
  B.run(rest, 4, () => ({}));
  between(rest.car.y, 0.49, 0.51, `${feel}: height at rest`);
  between(rest.car.speed, 0, 0.003, `${feel}: speed at rest`);
  // Full lock at any speed does not turn it over, with every kind of help.
  for (const steering of ['full', 'off']) {
    for (const id of ['tarmac', 'hardpack']) {
      for (const kmh of [60, 100, 140]) {
        const rig = B.setUp(id, { feel, kmh, steering });
        let lean = 0;
        B.run(rig, 4, (t) => ({ steer: t < 2 ? 1 : -1, throttle: 1 }), (t, c) => void (lean = Math.max(lean, Math.asin(Math.min(1, Math.abs(c.r[1]))) * DEG)));
        assert(lean < 14, `${feel}, help ${steering}: it leans ${lean.toFixed(0)}° on ${id} at ${kmh} km/h`);
      }
    }
  }
  // A tap is a little, a held key is a lot.
  const turned = (s) => {
    const rig = B.setUp('hardpack', { feel, kmh: 80 });
    let by = 0;
    B.run(rig, 1.5, (t) => ({ throttle: 0.5, steer: t > 0.3 && t < 0.3 + s ? 1 : 0 }), (t, c) => void (by += c.turning * Rally.DT * DEG));
    return by;
  };
  between(turned(0.1), 0.4, 6, `${feel}: degrees turned by a tap`);
  assert(turned(0.8) > turned(0.1) * 5, `${feel}: a held key turns ${turned(0.8).toFixed(0)}°, a tap ${turned(0.1).toFixed(1)}°`);
}
// Thrown into the air crooked, the arcade car lands on its wheels.
for (const w of [[1.5, 0, 0], [-1.5, 0, 0], [0, 0, 1.3], [0, 0, -1.3]]) {
  const rig = B.setUp('hardpack', { feel: 'arcade', kmh: 100 });
  rig.car.y = 5;
  Object.assign(rig.car, { wx: w[0], wy: w[1], wz: w[2] });
  let up = 1;
  B.run(rig, 4, () => ({ throttle: 0.5 }), (t, c) => void (t > 0.6 && (up = Math.min(up, c.u[1]))));
  assert(up > 0.93, `arcade: thrown up turning ${w}, it tips to ${(Math.acos(up) * DEG).toFixed(0)}°`);
}
say('stands, corners and lands on its wheels with every preset, and a tap stays a tap');

// ---------------------------------------------------------------- the shape of the roads
Rally.wear('real', B.setUp('hardpack').car);
{
  const out = { surface: Rally.blankSurface() };
  /** How far up the road goes, in metres, from its middle to so many metres to the right. */
  const side = (stage, s, d) => {
    const p = stage.at(s);
    const at = (q) => {
      const x = p.x + Math.sin(p.heading) * q;
      const z = p.z + Math.cos(p.heading) * q;
      return stage.shapeAt(stage.nearest(x, z), x, z);
    };
    return at(d) - at(0);
  };
  const tight = (stage, n) => Math.round((n.s + n.end) / 2);
  for (const id of ['lane', 'shelf', 'timber']) {
    const stage = Rally.makeStage(Rally.STAGES[id]);
    const bends = stage.notes.filter((n) => n.type === 'corner');
    const lean = bends.map((n) => (side(stage, tight(stage, n), 2 * n.dir) - side(stage, tight(stage, n), -2 * n.dir)) / 4);
    bends.forEach((n, i) => n.lean && assert(n.lean * lean[i] > 0.02, `${id}: the note at ${n.s} m says ${n.lean < 0 ? 'off camber' : 'banked'}, the road leans ${lean[i].toFixed(3)}`));
    assert(bends.some((n) => n.lean < 0) && bends.filter((n) => n.lean > 0).length > 3, `${id}: banked bends and one that is off camber`);
    // The wheels feel it: the ground is as steep as the drawing.
    let flat = 0;
    let most = 0;
    for (let s = 10; s < stage.length - 10; s += 5) {
      const p = stage.at(s);
      stage.ground(p.x + Math.sin(p.heading) * 1.4, p.z + Math.cos(p.heading) * 1.4, out);
      const slope = Math.hypot(out.nx, out.nz) / out.ny;
      flat += slope < 0.03;
      most = Math.max(most, slope);
    }
    assert(flat / (stage.length / 5) < 0.12, `${id}: ${((flat / (stage.length / 5)) * 100).toFixed(0)}% of it is flat`);
    assert(most < 0.4, `${id}: as steep as ${most.toFixed(2)}`);
    // It does not come so near to itself that one part lies on the other.
    for (let i = 0; i < stage.n; i += 4) {
      for (let j = i + 70; j < stage.n; j += 4) {
        const apart = Math.hypot(stage.px[i] - stage.px[j], stage.pz[i] - stage.pz[j]);
        // Nor so near that there is a cliff in between instead of a slope.
        assert(apart > 24 && Math.abs(stage.py[i] - stage.py[j]) < (apart - 8) * 0.5, `${id}: ${i} m and ${j} m are ${apart.toFixed(0)} m apart, one ${Math.abs(stage.py[i] - stage.py[j]).toFixed(0)} m higher`);
      }
    }
    say(`${stage.name}: ${bends.length} bends, leaning ${Math.min(...lean).toFixed(2)} to ${Math.max(...lean).toFixed(2)}, the steepest ground ${most.toFixed(2)}`);
  }
  const lane = Rally.makeStage(Rally.STAGES.lane);
  const farm = lane.styles.findIndex((q) => q.strip) + 60;
  const p = lane.at(farm);
  lane.ground(p.x, p.z, out);
  assert(out.surface.b.id === 'grass' && out.surface.t > 0.5, 'grass grows in the middle of the farm track');
  lane.ground(p.x + Math.sin(p.heading) * 0.85, p.z + Math.cos(p.heading) * 0.85, out);
  assert.notStrictEqual(out.surface.b.id, 'grass', 'and not where the wheels go');
  assert(side(lane, farm, 6) > 0.8 && side(lane, farm, -6) > 0.8, 'between earth banks');
  const shelf = Rally.makeStage(Rally.STAGES.shelf);
  assert(side(shelf, 60, 14) < -2 && side(shelf, 60, -14) > 2, `a drop on one side, a slope up on the other: ${side(shelf, 60, 14).toFixed(1)}, ${side(shelf, 60, -14).toFixed(1)}`);
  // A banked bend carries more speed than a flat one, and one that is off camber less.
  const car = B.setUp('hardpack').car;
  const mu = SURFACES.hardpack.mu;
  const mid = (note) => tight(lane, note);
  for (const n of lane.notes.filter((q) => q.lean)) assert((lane.leaning(mu, mid(n)) - mu) * n.lean > 0, `the warning knows how the bend at ${n.s} m leans`);
  assert(car.holds(mu, 0) === 1);
}

// ---------------------------------------------------------------- everybody gets round every road, and Real takes longest
const jobs = [];
const SKILLS = { lane: ['0.4', '0.8'], shelf: ['0.4', '0.8'], timber: ['0.4', '0.8'] };
const skillsOn = (road) => SKILLS[road] || ['0.6'];
for (const road of Object.keys(Rally.STAGES)) for (const feel of IDS) for (const skill of skillsOn(road)) jobs.push([road, feel, skill, 'clear', '']);
for (const feel of IDS) jobs.push(['timber', feel, '0.6', 'rain', ''], ['lane', feel, '0.6', 'clear', 'heed']);
const got = {};
let next = 0;
let left = jobs.length;
function work() {
  const job = jobs[next++];
  if (!job) return;
  const [road, feel, skill, weather, heed] = job;
  execFile(process.execPath, [require.resolve('./rally-driver.cjs'), road, 'built', skill, '', '', '', '', weather, heed, feel], (error, stdout, stderr) => {
    const m = /([\d.]+) s\s+top\s+(\d+)\s+off road\s+([\d.]+) s.*resets (\d+)/.exec(stdout);
    if (error || !m) {
      console.log(`[rally-feel] FAILED: ${job.join(' ')} did not finish: ${stdout || stderr}`);
      process.exitCode = 1;
    } else {
      got[job.join()] = { time: +m[1], top: +m[2], off: +m[3], resets: +m[4] };
      const share = +m[3] / +m[1];
      if (share > (heed ? 0.12 : 0.13) || +m[4] > 1) {
        console.log(`[rally-feel] FAILED: ${job.join(' ')} was off the road for ${m[3]} s of ${m[1]} and needed ${m[4]} resets`);
        process.exitCode = 1;
      }
    }
    if (--left === 0) done();
    work();
  });
}
function done() {
  if (process.exitCode) return;
  for (const road of Object.keys(Rally.STAGES)) {
    const times = IDS.map((feel) => skillsOn(road).reduce((sum, skill) => sum + got[[road, feel, skill, 'clear', '']].time, 0) / skillsOn(road).length);
    for (let i = 1; i < IDS.length; i++) assert(times[i] > times[i - 1] * 1.03, `${road}: ${IDS[i]} should be slower than ${IDS[i - 1]}: ${times.map((t) => t.toFixed(0)).join(', ')} s`);
    say(`${Rally.STAGES[road].name.padEnd(13)} ${IDS.map((id, i) => `${id} ${times[i].toFixed(0)} s`).join('   ')}`);
  }
  const off = Object.values(got).reduce((sum, r) => sum + r.off, 0) / Object.values(got).reduce((sum, r) => sum + r.time, 0);
  say(`all of it driven on keys, ${jobs.length} runs, ${(off * 100).toFixed(1)}% of the time beside the road`);
  assert(off < 0.04, 'the car is too hard to keep on the road');
}
for (let i = 0; i < Math.max(2, os.cpus().length); i++) work();
