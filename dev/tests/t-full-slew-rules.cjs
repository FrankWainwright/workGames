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

check('slewing turns far tighter than grip, costs little speed and fills the tank', () => {
  const turned = (keys) => {
    const car = FS.makeCar({ v: 255, energy: 0 });
    let sum = 0;
    let last = 0;
    let most = 0;
    drive(car, road(), 1.5, keys, DT);
    last = car.dir;
    drive(car, road(), 1.5, (c) => {
      const d = Math.atan2(Math.sin(c.dir - last), Math.cos(c.dir - last));
      sum += d;
      last = c.dir;
      most = Math.max(most, Math.abs(Math.atan2(Math.sin(c.nose - c.dir), Math.cos(c.nose - c.dir))));
      return keys;
    });
    return { rate: sum / 1.5, v: car.v, energy: car.energy, slip: deg(most), side: car.side };
  };
  const [grip, slew, soft, other] = [{ steer: 1 }, { steer: 1, drift: true }, null, { steer: -1, drift: true }].map((k) => k && turned(k));
  assert(slew.rate > grip.rate * 2, `grip ${deg(grip.rate).toFixed(0)}, slew ${deg(slew.rate).toFixed(0)} degrees a second`);
  assert(slew.slip > 50 && slew.slip < 75, `the widest angle is ${slew.slip.toFixed(0)} degrees`);
  assert(slew.v > 215, `after 3 seconds sideways: ${(slew.v * 3.6).toFixed(0)} km/h`);
  assert(slew.energy > 0.6, `it filled the tank to ${slew.energy.toFixed(2)}`);
  assert(Math.abs(other.rate + slew.rate) < 1e-6, 'left and right differ');
  // Steering in, not steering and steering out hold three different lines.
  const line = (steer) => {
    const car = drive(FS.makeCar({ v: 255 }), road(), 0.4, { steer: 1, drift: true });
    const a = drive(car, road(), 0.7, { steer, drift: true }).dir;
    return Math.atan2(Math.sin(drive(car, road(), 0.5, { steer, drift: true }).dir - a), Math.cos(car.dir - a)) / 0.5;
  };
  const [wide, mid, out] = [1, 0, -1].map(line);
  assert(wide > mid * 1.25 && mid > out * 2 && out > 0, `lines ${[wide, mid, out].map((v) => deg(v).toFixed(0))}`);
  // Let go, and the car straightens by itself.
  const car = drive(FS.makeCar({ v: 255 }), road(), 1, { steer: 1, drift: true });
  drive(car, road(), 1.2, {});
  assert(Math.abs(deg(Math.atan2(Math.sin(car.nose - car.dir), Math.cos(car.nose - car.dir)))) < 3 && car.side === 0, 'it does not straighten');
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
      const spin = fly(262, { steer: 1, drift: true });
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
