// The handling presets of Rally side by side: what the car does with each, on the bench and from the seat.
//   node dev/tests/rally-feels.cjs            the bench: a line for every measurement, a column for every preset
//   node dev/tests/rally-feels.cjs laps [road ...]   the scripted driver, poor, fair and good, on every road (minutes)
// t-rally-feel.cjs checks that they go from one end to the other without a step back.
const { execFile } = require('child_process');
const os = require('os');
const B = require('./rally-bench.cjs');
const { Rally, KMH, DEG } = B;
const IDS = Object.keys(Rally.FEELS);

/** Everything the bench can say about a preset. g is always the real one, 9.81. */
function measure(feel) {
  const out = {};
  const o = { feel };
  out['0-100 km/h, hard gravel (s)'] = B.sprint('hardpack', 100, o).t;
  {
    const rig = B.setUp('hardpack', o);
    B.run(rig, 45, () => ({ throttle: 1 }));
    out['top speed, flat hard gravel (km/h)'] = rig.car.speed * KMH;
  }
  for (const [id, name] of [['tarmac', 'tarmac'], ['hardpack', 'hard gravel'], ['gravel', 'loose gravel'], ['ice', 'ice']]) out[`100-0 km/h, ${name} (m)`] = B.stop(id, 100, o).d;
  for (const [id, name] of [['tarmac', 'tarmac'], ['hardpack', 'hard gravel'], ['gravel', 'loose gravel'], ['snow', 'snow'], ['ice', 'ice']]) out[`cornering, ${name} (g)`] = B.corner(id, id === 'ice' ? 45 : 70, o).g;
  // A held key at 80 km/h: how soon the car really turns, and how far round it stands after two seconds.
  {
    const rig = B.setUp('hardpack', { ...o, kmh: 80 });
    B.run(rig, 0.4, () => ({ throttle: 0.4 }));
    const turn = [];
    let slide = 0;
    B.run(rig, 2, () => ({ steer: 1, throttle: 1 }), (t, c) => {
      turn.push(c.turning);
      slide = Math.max(slide, Math.abs(c.slide));
    });
    const most = Math.max(...turn);
    out['held key at 80: time to turn (s)'] = turn.findIndex((v) => v > most * 0.8) / 1000;
    out['held key at 80: most sideways (deg)'] = slide * DEG;
  }
  // The same, and off the gas after half a second.
  {
    const rig = B.setUp('hardpack', { ...o, kmh: 80 });
    B.run(rig, 0.4, () => ({ throttle: 0.4 }));
    let slide = 0;
    B.run(rig, 1.8, (t) => ({ steer: 1, throttle: t < 0.5 ? 1 : 0 }), (t, c) => void (slide = Math.max(slide, Math.abs(c.slide))));
    out['lifting in a corner: most sideways (deg)'] = slide * DEG;
  }
  // Handbrake for 0.4 s with the key held, then gas and the other key: how far round, how long to be straight, how much speed is left.
  {
    const rig = B.setUp('hardpack', { ...o, kmh: 70 });
    B.run(rig, 0.4, () => ({ throttle: 0.4 }));
    let slide = 0;
    let straight = 0;
    B.run(rig, 5, (t, c) => (t < 0.5 ? { steer: 1, handbrake: t > 0.1 ? 1 : 0 } : { throttle: 1, steer: Math.abs(c.slide) > 0.12 ? -Math.sign(c.slide) : 0 }), (t, c) => {
      slide = Math.max(slide, Math.abs(c.slide));
      if (Math.abs(c.slide) > 0.12) straight = t;
    });
    out['handbrake at 70: most sideways (deg)'] = slide * DEG;
    out['handbrake at 70: straight again after (s)'] = straight;
  }
  // Off a ramp 1 m high.
  {
    const ground = B.flat('hardpack');
    const ramp = (x, z, out) => {
      ground(x, z, out);
      if (x > 60 && x < 72) {
        const l = Math.hypot(1, 1 / 12);
        Object.assign(out, { h: (x - 60) / 12, nx: -1 / 12 / l, ny: 1 / l });
      }
      return out;
    };
    const rig = B.setUp('hardpack', { ...o, kmh: 100, ground: ramp });
    let air = 0;
    B.run(rig, 6, () => ({ throttle: 0.5 }), (t, c) => void (air = Math.max(air, c.air)));
    out['1 m ramp at 100 km/h: in the air (s)'] = air;
  }
  return out;
}

if (require.main === module) {
  const [what, ...roads] = process.argv.slice(2);
  if (what === 'laps') {
    const jobs = [];
    for (const road of roads.length ? roads : Object.keys(Rally.STAGES)) for (const feel of IDS) for (const skill of ['0.4', '0.65', '0.9']) jobs.push([road, feel, skill]);
    const got = new Map();
    let next = 0;
    let left = jobs.length;
    const work = () => {
      const job = jobs[next++];
      if (!job) return;
      execFile(process.execPath, [require.resolve('./rally-driver.cjs'), job[0], 'built', job[2], '', '', '', '', 'clear', '', job[1]], (error, stdout, stderr) => {
        got.set(job.join(), (stdout || stderr).trim());
        if (--left === 0) for (const j of jobs) console.log(got.get(j.join()));
        work();
      });
    };
    for (let i = 0; i < os.cpus().length; i++) work();
  } else {
    const all = IDS.map(measure);
    console.log(' '.repeat(44) + IDS.map((id) => Rally.FEELS[id].name.padStart(9)).join(''));
    for (const name of Object.keys(all[0])) console.log(name.padEnd(44) + all.map((m) => m[name].toFixed(Math.abs(m[name]) < 10 ? 2 : 0).padStart(9)).join(''));
  }
}
module.exports = { IDS, measure };
