// The cross-country of Hock and Hoof, in Node: courses that can be ridden, a time that can be kept, wind, and marks that go
// to the better rider. Parts: node dev/tests/t-hock-and-hoof-cross-rules.cjs [courses|riders|wind]
const assert = require('assert');
const { cross, H, Moves, bonesOf, DT } = require('./hock-crosser.cjs');
const part = process.argv[2];
const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
const land = H.chase();

if (!part || part === 'courses') {
  let water = 0;
  for (const level of [1, 2, 3, 4]) {
    const L = H.CROSS.LEVELS[level];
    for (let seed = 1; seed <= 25; seed++) {
      const c = H.crossCourse({ level, seed });
      assert.strictEqual(c.fences.length, L.fences);
      assert.deepStrictEqual(c.fences.map((f) => [f.x, f.h]), H.crossCourse({ level, seed }).fences.map((f) => [f.x, f.h]), 'the same seed is the same course');
      water += c.fences.some((f) => f.water) ? 1 : 0;
      c.fences.forEach((f, i) => {
        const where = `level ${level} seed ${seed} fence ${i + 1} (${f.look})`;
        assert(f.water || (f.h >= L.from - 0.01 && f.h <= L.to + 0.01), where);
        assert(f.water || c.all[f.i] === f, `${where} is one of those there are to jump`);
        assert(c.fences.every((q) => q === f || Math.hypot(q.x - f.x, q.z - f.z) > 40), `${where} has room`);
        // nothing solid in the last strides before it, or the first after it
        for (const d of [-12, -9, -6, -3, 3, 6, 9]) {
          const [x, z] = [f.x + Math.cos(f.turn) * d, f.z - Math.sin(f.turn) * d];
          land.eachTree(x, z, 1.4, (t) => assert(Math.hypot(t.x - x, t.z - z) > t.r + 0.5, `${where}: a tree ${d} m on`));
          land.eachSolid(x, z, 1.4, (t) => assert(Math.hypot(t.x - x, t.z - z) > t.r + 0.5, `${where}: something solid ${d} m on`));
        }
      });
      const v = c.length / c.target;
      assert(v > 4.8 && v < 7.6, `level ${level} seed ${seed}: ${v.toFixed(1)} m/s`);
      assert(c.target > 90 && c.target < 330, `level ${level} seed ${seed}: ${c.target} s`);
      assert(c.fences.every((f, i) => f.by > (i ? c.fences[i - 1].by : 0) && f.by < c.target));
    }
  }
  assert(water > 60, `most courses go through the brook: ${water} of 100`);
  // the logs of the Chase itself are not touched
  assert(land.logs.every((l) => l.h <= 0.68) && land.logs.length === 79);
}

if (!part || part === 'riders') {
  const got = [0, 0.5, 1].map((skill) => [1, 3].flatMap((level) => [1, 2, 3].map((seed) => cross({ level, seed, skill, most: 420 }))));
  const [poor, fair, good] = got.map((list) => mean(list.map((g) => g.score)));
  assert(good > 94 && good > fair && fair > poor && poor < 93, `poor ${poor}, fair ${fair}, good ${good}`);
  assert(got[2].every((g) => g.run.done && Math.abs(g.run.time - g.course.target) < 30), 'a good rider gets round close to the time');
  assert(got[2].every((g) => g.count.other === 0 && g.count.blown === 0));
  // tearing round at a gallop is not the way
  const mad = [1, 2].map((seed) => cross({ level: 3, seed, skill: 0.5, pace: 4, most: 420 }));
  assert(mad.every((g) => g.count.low < 0.35), mad.map((g) => g.count.low).join());
}

if (!part || part === 'wind') {
  const T = H.CROSS.timeMarks;
  assert(T(0) === 0 && T(4) === 0 && T(-8) === 0 && T(30) > T(-30) && T(-30) > 0 && T(9999) <= 25);
  const wind = (gait, secs, fitness = 0.5, from = 1) => {
    const course = H.crossCourse({ level: 1, seed: 1 });
    const { x, z, h } = course.start;
    const horse = Moves.create({ bones: bonesOf(), x, z, heading: h, seed: 1, ground: land.ground });
    const rider = H.rider(horse, { ...H.HORSES[1], ring: { long: 1e4, wide: 1e4 } });
    const run = H.crossing(horse, rider, land, land.day(1), { ...H.HORSES[1], fitness, seed: 1 }, { course });
    run.wind = from;
    rider.ask(gait);
    for (let t = 0; t < secs; t += DT) {
      rider.step(DT, {});
      run.before(DT);
      horse.step(DT);
      run.after(DT);
    }
    return [run.wind, rider.gait, run.time];
  };
  assert(wind(4, 25)[0] < 0.75 && wind(4, 25, 1)[0] > wind(4, 25, 0)[0] + 0.1, 'a gallop uses wind, less of it when fit');
  assert(wind(2, 20, 0.5, 0.3)[0] > 0.42 && wind(3, 20, 0.5, 0.3)[0] > 0.29, 'a trot gives it back, a canter keeps it');
  assert.strictEqual(wind(4, 14, 0.5, 0.1)[1], 3, 'out of breath it comes back to a canter');
  assert.strictEqual(wind(0, 5)[2], 0, 'the clock waits until she moves');
}
console.log('ok');
