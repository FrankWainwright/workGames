// A scripted rider for the cross-country in Hock and Hoof, in Node. Rides from fence to fence the way a person would: by a way
// over open ground, straightening up in front of each, looking at the clock, and saving the horse's wind. For tuning:
//   node dev/tests/hock-crosser.cjs [courses per cell] [level]
//
// skill 0 comes at fences anyhow and never looks at the clock, 1 sees a stride every time and rides to the second.
const path = require('path');
const { H, Moves, bonesOf, DT } = require('./hock-jumper.cjs');
for (const f of ['trail', 'chase', 'cross']) require(path.join(__dirname, '../../games/hock-and-hoof', `${f}.js`));

function cross({ level = 1, seed = 1, horse: who = H.HORSES[1], skill = 0.6, pace = null, each, most = 700 } = {}) {
  const rnd = H.dice(seed * 19 + 5);
  const land = H.chase();
  const course = H.crossCourse({ level, seed, land });
  const { x, z, h } = course.start;
  const horse = Moves.create({ bones: bonesOf(), x, z, heading: h, seed, ground: land.ground });
  const rider = H.rider(horse, { ...who, ring: { long: 1e4, wide: 1e4 } });
  const run = H.crossing(horse, rider, land, land.day(seed), { ...who, seed }, { course });
  const count = { far: 0, stuck: 0, other: 0, blown: 0, low: 1 };
  let [t, pressed, stride, think, stop] = [0, 0, 0, 0, 0];
  let way = [];
  let wayFor = 0;
  let lastNext = -1;
  let since = 0; // seconds making for the same fence
  while (t < most && !run.done) {
    t += DT;
    const to = run.to;
    const f = course.fences[run.next];
    const [a, c] = H.seen(to, horse.at.x, horse.at.z);
    const turned = Math.abs(H.near(horse.at.heading - to.turn));
    const water = !!(f && f.water);
    since = lastNext === run.next ? since + DT : 0;
    // metres of straight before it: more if it has been round and round
    const run_ = f ? (water ? 9 : 15 + 5 * skill) + (since > 40 ? Math.floor(since / 20) * 5 : 0) : 0;
    const lined = !f || (a < -1.5 && Math.abs(c) < 1.2 + -a * 0.22 && turned < 0.75);
    if ((wayFor -= DT) < 0 || lastNext !== run.next || run.news.some((n) => n.kind === 'stop')) {
      lastNext = run.next;
      wayFor = 1.6;
      const off = { x: to.x - Math.cos(to.turn) * run_, z: to.z + Math.sin(to.turn) * run_ };
      way = lined || !f ? [] : H.CROSS.wayOver(land, horse.at, off).points;
      way.push([to.x, to.z]);
    }
    // the point of the way a little ahead
    let left = 4 + horse.speed * 0.8;
    let [px, pz] = [horse.at.x, horse.at.z];
    let aim = way[way.length - 1];
    let from = 0;
    let least = 1e9;
    way.forEach(([u, v], i) => { const d = Math.hypot(u - px, v - pz); if (d < least) (least = d), (from = i); });
    for (let i = from; i < way.length; i++) {
      const d = Math.hypot(way[i][0] - px, way[i][1] - pz);
      if (d >= left) { aim = way[i]; break; }
      left -= d;
      [px, pz] = way[i];
    }
    if (lined && f) {
      // straight on, over the middle
      const d = Math.min(-a - 0.2, 4 + horse.speed * 0.5);
      aim = [to.x + Math.cos(to.turn) * (a + d), to.z - Math.sin(to.turn) * (a + d)];
    }
    const turn = H.near(Math.atan2(-(aim[1] - horse.at.z), aim[0] - horse.at.x) - horse.at.heading);
    const dead = 0.1 - 0.06 * skill;
    const steer = Math.abs(turn) > dead ? Math.max(-1, Math.min(1, turn * 1.8)) : 0;
    const gap = Math.hypot(to.x - horse.at.x, to.z - horse.at.z);
    // how fast: a canter; a gallop on a long way when late and the horse has wind; a trot to breathe or to wait
    let gait = 3;
    if (Math.abs(turn) > 1.1 && horse.speed > 3) gait = 2;
    else if (pace) gait = gap > 30 ? pace : 3;
    else if (gap > 45 + (1 - skill) * 25) {
      if (run.late > 1 && run.wind > 0.3 && Math.abs(turn) < 0.3) gait = 4;
      if (skill > 0.3 && (run.late < -9 || (run.wind < 0.2 && run.late < 6))) gait = 2;
      if (skill < 0.2 && run.next % 3 === 1) gait = 4;
    }
    if ((pressed -= DT) <= 0 && horse.doing !== 'refuse' && horse.doing !== 'jump' && rider.gait !== gait) {
      if (rider.gait < gait) rider.faster();
      else rider.slower();
      pressed = 0.22;
    }
    if ((think -= DT) <= 0) {
      think = 0.35 - 0.2 * skill;
      const s = run.sight;
      stride = 0;
      if (s && s.d < 5 + 12 * skill && rnd() < 0.1 + 0.9 * skill) stride = s.over > 0.12 ? 1 : s.over < -0.12 ? -1 : 0;
    }
    rider.step(DT, { steer, stride });
    run.before(DT);
    horse.step(DT);
    run.after(DT);
    count.low = Math.min(count.low, run.wind);
    for (const n of run.news) if (count[n.kind] !== undefined) count[n.kind]++;
    stop = horse.speed < 0.4 && t > 2 ? stop + DT : 0;
    count.stuck = Math.max(count.stuck, stop);
    if (each) each({ t, horse, rider, run, course });
  }
  count.far = run.far;
  return { run, course, t, count, score: run.score() };
}
module.exports = { cross, H, Moves, bonesOf, DT };

if (require.main === module) {
  const n = +process.argv[2] || 6;
  const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
  for (const level of process.argv[3] ? [+process.argv[3]] : [1, 2, 3, 4]) {
    console.log(`\n${H.CROSS.LEVELS[level].name}: score, seconds late, stops, rough, lowest wind and metres ridden for ${n} courses; poor, fair and good rider`);
    for (const who of H.HORSES) {
      const row = [0, 0.5, 1].map((skill) => {
        const got = Array.from({ length: n }, (_, i) => cross({ level, seed: i + 1, horse: who, skill }));
        const of = (fn) => mean(got.map(fn));
        const lost = (g, k) => (g.run.lost().find((l) => l.what === k) || { n: 0 }).n;
        return `${of((g) => g.score).toFixed(0).padStart(3)} ${of((g) => g.run.time - g.course.target).toFixed(0).padStart(4)}s ${of((g) => lost(g, 'stops')).toFixed(1)} ${of((g) => lost(g, 'rough')).toFixed(1)} ${of((g) => g.count.low).toFixed(2)} ${of((g) => g.count.far / g.course.length).toFixed(2)}${got.filter((g) => !g.run.done).length ? ` (${got.filter((g) => !g.run.done).length} not home)` : ''}`;
      });
      console.log(who.name.padEnd(9), row.join('   |  '));
    }
  }
}
