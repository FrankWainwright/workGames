// Full Slew's rules in Node: the circuits, how a car drives, and races at every level with scripted hands on the keys.
//   node dev/tests/t-full-slew-rules.cjs          about ten seconds
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { FS, race } = require('./full-slew-driver.cjs');
const { SPEC, DT } = FS;
const deg = (a) => (a * 180) / Math.PI;
const tracks = Object.values(FS.CIRCUITS).map(FS.makeTrack);
const check = (name, fn) => {
  const from = Date.now();
  fn();
  console.log(`ok  ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`);
};

check('no luck in the rules', () => {
  for (const f of ['track', 'car', 'race']) {
    const src = fs.readFileSync(path.join(__dirname, `../../games/full-slew/${f}.js`), 'utf8');
    assert(!/Math\.random|\bwindow\b|\bdocument\b/.test(src), `${f}.js uses Math.random or the page`);
  }
});

check('circuits join up, bend smoothly and stay clear of themselves', () => {
  for (const t of tracks) {
    assert(t.length > 7000 && t.length < 14000, `${t.id} is ${t.length.toFixed(0)} m`);
    for (let i = 0; i < t.N; i++) {
      const j = (i + 1) % t.N;
      const v = (A, k) => [A[k * 3], A[k * 3 + 1], A[k * 3 + 2]];
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const [f, u, r] = [v(t.F, i), v(t.U, i), v(t.R, i)];
      assert(Math.abs(dot(f, u)) < 1e-6 && Math.abs(dot(f, r)) < 1e-6 && Math.abs(dot(u, u) - 1) < 1e-6, `${t.id}: the frame at ${i} is skewed`);
      const gap = Math.hypot(...v(t.P, i).map((a, k) => a - v(t.P, j)[k]));
      assert(Math.abs(gap - t.step) < 0.05, `${t.id}: a step of ${gap.toFixed(2)} m at ${i}`);
      assert(dot(f, v(t.F, j)) > 0.9995 && dot(u, v(t.U, j)) > 0.998, `${t.id}: a jerk at ${(i * t.step).toFixed(0)} m`);
      assert(Math.abs(t.kr[i]) < 1 / 230, `${t.id}: a bend of ${(1 / t.kr[i]).toFixed(0)} m at ${(i * t.step).toFixed(0)} m`);
      assert(t.P[i * 3 + 1] > 120, `${t.id}: too near the ground`);
    }
    for (let i = 0; i < t.N; i += 4) {
      for (let j = i + 70; j < t.N; j += 4) {
        if (t.N - j + i < 70) break;
        const d = Math.hypot(t.P[i * 3] - t.P[j * 3], t.P[i * 3 + 1] - t.P[j * 3 + 1], t.P[i * 3 + 2] - t.P[j * 3 + 2]);
        assert(d > 45, `${t.id}: the road comes within ${d.toFixed(0)} m of itself at ${(i * t.step).toFixed(0)} and ${(j * t.step).toFixed(0)} m`);
      }
    }
    for (const p of t.pads) assert(!t.at(p.s).gap && Math.abs(p.x) + p.half < t.half, `${t.id}: a pad off the road`);
  }
});

/** A long made-up road: straight, or one bend for ever. */
const road = (kr = 0) => ({ length: 1e7, half: 1e6, pads: [], at: (s, o = {}) => Object.assign(o, { x: 0, y: 0, z: -s, f: [0, 0, -1], u: [0, 1, 0], r: [1, 0, 0], kr, ku: 0, gap: false, half: 1e6, piece: 0 }), bend: () => kr, afterGap: (s) => s });
const drive = (car, track, seconds, keys, dt = DT, tell) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) FS.step(car, track, typeof keys === 'function' ? keys(car, t) : keys, dt, tell);
  return car;
};

check('the engine alone stays below the speed of sound; the boost breaks it', () => {
  const plain = drive(FS.makeCar(), road(), 20, {});
  assert(plain.v > 240 && plain.v < 275, `flat out: ${(plain.v * 3.6).toFixed(0)} km/h`);
  let mach = 0;
  const fast = drive(FS.makeCar({ v: 250, energy: 1 }), road(), 2.7, { boost: true }, DT, (n, d) => n === 'mach' && d && mach++);
  assert(fast.v > FS.MACH && mach === 1, `with a full tank: ${(fast.v * 3.6).toFixed(0)} km/h`);
  assert(drive(fast, road(), 1, { boost: true }).energy < 0.02, 'the tank runs dry');
  assert(drive(FS.makeCar({ v: 260 }), road(), 2.5, { brake: 1, throttle: 0 }).v < 20, 'the brakes work');
});

check('a tap stays tidy, a held turn brings the back out by itself, and that fills the tank', () => {
  const angle = (c) => deg(Math.atan2(Math.sin(c.nose - c.dir), Math.cos(c.nose - c.dir)));
  /** A key held for so long, and what the car did in the two seconds from then on. */
  const press = (seconds, kr = 0, steer = 1) => {
    const car = FS.makeCar({ v: 255, energy: 0 });
    let widest = 0;
    let slewed = 0;
    const tell = (n) => n === 'slew' && slewed++;
    drive(car, road(kr), 2, (c, t) => {
      widest = Math.max(widest, Math.abs(angle(c)));
      return { steer: t < seconds ? steer : 0 };
    }, DT, tell);
    return { car, widest, slewed };
  };
  const tap = press(0.12);
  assert(tap.widest < 14 && !tap.slewed && tap.car.x > 5, `a tap: ${tap.widest.toFixed(0)} degrees, ${tap.car.x.toFixed(1)} m over`);
  // In a bend, the longer it is held the further out the back is; and it is out for as long as the bend lasts.
  const bend = 1 / 340;
  const [short, long, whole] = [0.2, 0.45, 2].map((s) => press(s, bend));
  assert(short.widest + 8 < long.widest && long.widest + 5 < whole.widest, `held for 0.2, 0.45 and 2 s: ${[short, long, whole].map((p) => p.widest.toFixed(0))} degrees`);
  assert(whole.widest > 45 && whole.widest < 66, `an ordinary bend is taken at ${whole.widest.toFixed(0)} degrees`);
  assert(whole.slewed === 1 && whole.car.side === 1 && whole.car.v > 235, `after 2 seconds sideways: ${(whole.car.v * 3.6).toFixed(0)} km/h`);
  assert(whole.car.energy > 0.45, `it filled the tank to ${whole.car.energy.toFixed(2)}`);
  // Harder bends, wider angles; on a straight it hardly slews.
  const [straight, gentle, tight] = [0, 1 / 700, 1 / 260].map((kr) => press(2, kr).widest);
  assert(straight < gentle && gentle + 6 < whole.widest && whole.widest + 3 < tight && tight < 73, `straight, gentle, ordinary, tight: ${[straight, gentle, whole.widest, tight].map((a) => a.toFixed(0))} degrees`);
  // A held key keeps up with the bend; no key does not.
  assert(whole.car.dir > -0.1 && press(0, bend).car.dir < -0.5, `the road turns away: held ${deg(whole.car.dir).toFixed(0)}, not held ${deg(press(0, bend).car.dir).toFixed(0)} degrees`);
  const left = press(2, -bend, -1);
  assert(Math.abs(left.widest - whole.widest) < 1e-6 && Math.abs(left.car.x + whole.car.x) < 1e-6, 'left and right differ');
  // Let go, and the car straightens by itself; the other key throws it over to the other side.
  const car = drive(FS.makeCar({ v: 255 }), road(bend), 1, { steer: 1 });
  const before = angle(car);
  assert(angle(drive({ ...car }, road(), 0.9, {})) < 4, 'it does not straighten');
  const over = drive({ ...car }, road(-bend), 0.7, { steer: -1 });
  assert(before > 35 && angle(over) < -30, `from ${before.toFixed(0)} to ${angle(over).toFixed(0)} degrees in 0.7 s`);
});

check('a leap: fast cars clear it, slow ones fall and are put back, whole turns pay', () => {
  for (const t of tracks) {
    const gaps = [];
    for (let i = 0; i < t.N; i++) if (t.gap[i] && !t.gap[(i + t.N - 1) % t.N]) gaps.push(i * t.step);
    assert(gaps.length >= 1, `${t.id} has no leap`);
    for (const s of gaps) {
      const fly = (v, keys = {}) => {
        const seen = {};
        const car = FS.makeCar({ s: s - 12, v, energy: 0.2 });
        for (let q = 0; q < 6 && !(seen.land || seen.back); q += DT) FS.step(car, t, keys, DT, (n, d) => (seen[n] = d || true));
        return { car, seen };
      };
      for (const v of [185, 262, 330, 380]) assert(fly(v).seen.land && !fly(v).seen.fall, `${t.id}: at ${v} m/s it falls at ${s.toFixed(0)}`);
      const { car, seen } = fly(90);
      assert(seen.fall && seen.back && !t.at(car.s).gap && car.s < s + 700, `${t.id}: too slow, and ${JSON.stringify(seen)}`);
      let turned = 0;
      const spin = fly(262, { steer: 1, spin: true });
      if (spin.seen.land) turned = spin.seen.land.turns;
      assert(turned >= 1, `${t.id}: only ${turned} turns in the air`);
    }
  }
});

check('the same drive at 60 and at 144 frames a second', () => {
  const lap = (hz) => {
    const track = tracks[0];
    const r = FS.makeRace({ track, laps: 1, rivals: 0, level: 'normal', seed: 1, demo: true });
    while (!r.cars[0].done && r.time < 90) r.step(1 / hz, {});
    return r.cars[0].done;
  };
  const [a, b, c] = [60, 144, 60].map(lap);
  assert.strictEqual(a, c, 'the same race twice');
  assert(Math.abs(a - b) < 1.2, `a lap takes ${a.toFixed(2)} s at 60 Hz and ${b.toFixed(2)} s at 144`);
});

check('nothing beats driving: not weaving down the straights for boost, not holding on to the rail', () => {
  const { hands } = require('./full-slew-driver.cjs');
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  for (const t of tracks) {
    // One lap is partly luck, a second either way: eight drivers each. Everybody boosts alike, or this would compare that.
    const laps = (make) => mean([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
      const car = FS.makeCar({ v: 200 });
      const keys = make(seed);
      let time = 0;
      while (car.s < t.length * 2 && time < 220) {
        FS.step(car, t, { ...keys(car, time), boost: car.energy > 0.4 || (car.boosting && car.energy > 0.02) }, DT);
        time += DT;
      }
      return time / 2;
    }));
    const good = laps((seed) => {
      const h = hands('good', seed);
      return (c) => h(c, t);
    });
    const weave = laps((seed) => {
      const h = hands('good', seed);
      return (c, time) => {
        const k = h(c, t);
        return Math.abs(t.bend(c.s, c.s + 300)) < 8e-4 && !k.steer ? { ...k, steer: Math.sin(time * 7 + seed) > 0 ? 1 : -1 } : k;
      };
    });
    const lean = laps((seed) => (c) => {
      const b = t.bend(c.s, c.s + 50 + seed * 5);
      return { steer: Math.abs(b) > 5e-4 ? Math.sign(b) : 0 };
    });
    console.log(`    ${t.id}: driven ${good.toFixed(1)}, weaving ${weave.toFixed(1)}, on the rail ${lean.toFixed(1)} s a lap`);
    assert(weave > good - 0.6 && lean > good + 1, `${t.id}: a trick is faster than driving`);
  }
  const [still, weaving] = [0, 7].map((hz) => drive(FS.makeCar({ v: 262, energy: 0 }), road(), 6, (c, time) => ({ steer: hz ? Math.sign(Math.sin(time * hz)) : 0 })));
  assert(weaving.s < still.s && weaving.energy < 0.12, `weaving for 6 s: ${(still.s - weaving.s).toFixed(0)} m lost, ${weaving.energy.toFixed(2)} earned`);
});

check('races: better hands are faster, leaning on the rails is not, and the levels are in order', () => {
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  for (const t of tracks) {
    const run = (skill, level) => {
      const all = [1, 2, 3, 4].map((seed) => race({ circuit: t.id, skill, level, seed }));
      for (const a of all) assert(a.r.over && a.time < 200, `${t.id}: ${skill} did not get home`);
      return { place: mean(all.map((a) => a.place)), lap: mean(all.flatMap((a) => a.laps)), slewing: mean(all.map((a) => a.slewing)) };
    };
    const poor = run('poor', 'easy');
    const fair = run('fair', 'normal');
    const good = run('good', 'normal');
    const hard = run('good', 'hard');
    console.log(`    ${t.id}: laps ${[poor, fair, good].map((x) => x.lap.toFixed(1)).join(' / ')} s, places poor on Easy ${poor.place}, fair on Normal ${fair.place}, good on Normal ${good.place}, good on Hard ${hard.place}`);
    assert(poor.lap > fair.lap + 0.8 && fair.lap > good.lap + 0.2, `${t.id}: skill does not pay`);
    assert(good.slewing > 0.2, `${t.id}: a good driver slews only ${(good.slewing * 100).toFixed(0)}% of the time`);
    assert(poor.place <= 3.5, `${t.id}: a poor driver finishes ${poor.place} on Easy`);
    assert(fair.place > 1.2 && fair.place < 6.5, `${t.id}: a fair driver finishes ${fair.place} on Normal`);
    assert(good.place < fair.place && hard.place > good.place + 1, `${t.id}: the levels are out of order`);
  }
});

check('rivals bump, tow and finish', () => {
  const t = tracks[0];
  const r = FS.makeRace({ track: t, laps: 2, rivals: 7, level: 'hard', seed: 5, demo: true });
  let bumps = 0;
  let tow = 0;
  r.tell = (n) => n === 'bump' && bumps++;
  while (r.cars.some((c) => !c.done) && r.time < 150) {
    r.step(1 / 60, {});
    for (const c of r.cars) {
      tow = Math.max(tow, c.draft);
      assert(Number.isFinite(c.s + c.x + c.v + c.dir + c.nose + c.h), 'a number went wrong');
      assert(Math.abs(c.x) <= t.half - SPEC.halfWide + 1.5, 'a car left the road');
    }
  }
  assert(r.cars.every((c) => c.done && c.laps.length === 2), 'somebody never finished');
  assert(bumps > 0 && tow > 0.5, `bumps ${bumps}, deepest wake ${tow.toFixed(2)}`);
  assert.deepStrictEqual(r.order().map((c) => c.done), r.cars.map((c) => c.done).sort((a, b) => a - b), 'the order is not by time');
});
console.log('Full Slew: all rules hold');
