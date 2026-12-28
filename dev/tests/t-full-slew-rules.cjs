// Full Slew's rules in Node: the circuits both ways round, how a car drives and how the cars differ, races at every level
// with scripted hands on the keys, qualifying, slams, cups and what they open, and the ghost of a lap.
//   node dev/tests/t-full-slew-rules.cjs [word …]     about a minute; with words, only the checks that have one in their
//                                                     name, and of the slow ones only the circuits that are named, if any
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { FS, race, hands } = require('./full-slew-driver.cjs');
const { SPEC, DT } = FS;
const deg = (a) => (a * 180) / Math.PI;
const tracks = Object.values(FS.CIRCUITS).map((c) => FS.makeTrack(c));
const layouts = [...tracks, ...Object.values(FS.CIRCUITS).map((c) => FS.makeTrack(c, true))];
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const named = process.argv.slice(2).filter((w) => FS.CIRCUITS[w]);
const wanted = process.argv.slice(2).filter((w) => !FS.CIRCUITS[w]);
const some = named.length ? tracks.filter((t) => named.includes(t.id)) : tracks;
const check = (name, fn) => {
  if (wanted.length && !wanted.some((w) => name.includes(w))) return;
  const from = Date.now();
  fn();
  console.log(`ok  ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`);
};

check('no luck in the rules', () => {
  for (const f of ['track', 'car', 'rivals', 'race', 'cups', 'keys']) {
    const src = fs.readFileSync(path.join(__dirname, `../../games/full-slew/${f}.js`), 'utf8');
    assert(!/Math\.random|\bwindow\b|\bdocument\b/.test(src), `${f}.js uses Math.random or the page`);
  }
});

check('circuits join up, bend smoothly and stay clear of themselves', () => {
  assert(tracks.length === 8 && new Set(layouts.map((t) => t.key)).size === 16, 'eight circuits, both ways round');
  for (const t of layouts) {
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
  for (const t of layouts) {
    const gaps = [];
    for (let i = 0; i < t.N; i++) if (t.gap[i] && !t.gap[(i + t.N - 1) % t.N]) gaps.push(i * t.step);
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
  for (const t of some) {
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
  const [fairs, goods, gains] = [[], [], []];
  for (const t of some) {
    const run = (skill, level, n = 4) => {
      const all = Array.from({ length: n }, (_, i) => race({ circuit: t.id, skill, level, seed: i + 1 }));
      for (const a of all) assert(a.r.over && a.time < 200, `${t.id}: ${skill} did not get home`);
      return { place: mean(all.map((a) => a.place)), lap: mean(all.flatMap((a) => a.laps)), slewing: mean(all.map((a) => a.slewing)) };
    };
    const poor = run('poor', 'easy');
    const fair = run('fair', 'normal', 8);
    const good = run('good', 'normal', 8);
    const hard = run('good', 'hard');
    console.log(`    ${t.id}: laps ${[poor, fair, good].map((x) => x.lap.toFixed(1)).join(' / ')} s, places poor on Easy ${poor.place}, fair on Normal ${fair.place}, good on Normal ${good.place}, good on Hard ${hard.place}`);
    // Over 24 races good hands are 0.2 to 1.1 s a lap faster than fair ones on every circuit, 0.6 s on average. Eight races
    // are not that sure (give or take 0.25 s), so here a circuit may be off by that much, but not all of them together.
    assert(poor.lap > fair.lap + 0.6 && fair.lap > good.lap - 0.3, `${t.id}: skill does not pay`);
    gains.push(fair.lap - good.lap);
    assert(good.slewing > 0.2, `${t.id}: a good driver slews only ${(good.slewing * 100).toFixed(0)}% of the time`);
    assert(poor.place <= 3.5, `${t.id}: a poor driver finishes ${poor.place} on Easy`);
    assert(fair.place > 1.2 && fair.place < 6.5, `${t.id}: a fair driver finishes ${fair.place} on Normal`);
    assert(good.place <= fair.place + 0.5 && hard.place > good.place + 1, `${t.id}: the levels are out of order`);
    fairs.push(fair.place);
    goods.push(good.place);
  }
  if (some.length < tracks.length) return;
  assert(mean(gains) > 0.2, `good hands are only ${mean(gains).toFixed(2)} s a lap faster than fair ones`);
  assert(mean(goods) < mean(fairs) - 0.3, `on average fair hands come ${mean(fairs).toFixed(1)}, good ones ${mean(goods).toFixed(1)}`);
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

/** Laps of scripted hands alone on a circuit: seconds each. */
const laps = (track, craft, skill, seed, n = 2) => {
  const car = FS.makeCar({ v: 200, craft });
  const h = hands(skill, seed);
  let time = 0;
  while (car.s < track.length * n && time < 300) {
    FS.step(car, track, h(car, track), DT);
    time += DT;
  }
  return time / n;
};

check('cars: each gives something up, all are about as fast, and they feel different', () => {
  const ids = Object.keys(FS.CARS);
  assert.strictEqual(ids.length, 8);
  for (const a of ids) {
    for (const m of Object.keys(FS.MARKS)) assert(FS.CARS[a][m] >= 1 && FS.CARS[a][m] <= 10, `${a}: ${m}`);
    for (const b of ids) if (a !== b) assert(Object.keys(FS.MARKS).some((m) => FS.CARS[a][m] > FS.CARS[b][m]), `${b} is better than ${a} at everything`);
  }
  const all = ids.map((id) => [id, mean(tracks.flatMap((t) => [1, 2, 3].map((seed) => laps(t, id, 'fair', seed))))]);
  const middle = mean(all.map((a) => a[1]));
  console.log(`    ${all.map(([id, t]) => `${id} ${t.toFixed(2)}`).join(', ')} s a lap`);
  for (const [id, t] of all) assert(Math.abs(t / middle - 1) < 0.014, `${id}: ${((t / middle - 1) * 100).toFixed(1)}% from the middle`);
  // What the marks promise can be measured.
  const flat = (craft) => drive(FS.makeCar({ craft }), road(), 25, {}).v;
  const away = (craft) => drive(FS.makeCar({ craft }), road(), 2, {}).v;
  const held = (craft) => drive(FS.makeCar({ craft, v: 255 }), road(), 1, { steer: 1 }).dir;
  assert(flat('narwhal') > flat('mobula') * 1.04, 'top speed');
  assert(away('auroch') > away('narwhal') * 1.25, 'acceleration');
  assert(held('mobula') > held('narwhal') * 1.15, 'handling');
});

check('the flying lap: every rival drives one, the same every time, and it decides the grid', () => {
  for (const t of layouts) {
    const [a, b] = [1, 1].map((seed) => FS.qualify({ track: t, level: 'normal', seed, craft: 'castor' }));
    assert.deepStrictEqual(a, b, 'the same seed, another result');
    assert(a.length === 7 && a.every((q, i) => q.time > 25 && q.time < 60 && (!i || q.time >= a[i - 1].time)), `${t.key}: ${JSON.stringify(a)}`);
  }
  // The player's: a car that is already flying, the wheel shortly before the line, one lap, and done.
  const t = tracks[3];
  const seen = [];
  const r = FS.makeRace({ track: t, laps: 1, rivals: 0, flying: true, level: 'normal', seed: 1, craft: 'torc' });
  r.tell = (name, data, car) => ['light', 'go', 'yours', 'line', 'lap', 'finish'].includes(name) && seen.push([name, Math.round(car.s), Math.round(car.v)]);
  const h = hands('good', 1);
  while (!r.over && r.time < 90) r.step(1 / 60, h(r.cars[0], t));
  assert.deepStrictEqual(seen.map((s) => s[0]), ['yours', 'line', 'finish'], JSON.stringify(seen));
  assert(seen[0][1] < -250 && seen[1][2] > 200, `the wheel at ${seen[0][1]} m, over the line at ${seen[1][2]} m/s`);
  assert(r.cars[0].laps.length === 1 && Math.abs(r.cars[0].laps[0] - laps(t, 'torc', 'good', 1, 1)) < 4, `a lap of ${r.cars[0].laps[0]}`);
  // The grid is what it says, and without one you are last.
  const grid = [3, 0, 7, 1, 2, 4, 5, 6];
  const start = FS.makeRace({ track: t, seed: 1, grid });
  assert.deepStrictEqual(start.order().map((c) => c.id), grid);
  const last = FS.makeRace({ track: t, seed: 1 }).order();
  assert(last[7].id === 0 && last.length === 8, 'without qualifying you start last');
  // Pole is worth something.
  const from = (g) => mean([1, 2, 3, 4, 5, 6].map((seed) => race({ circuit: 'rime', skill: 'fair', level: 'normal', seed, grid: g }).place));
  const [front, back] = [from([0, 1, 2, 3, 4, 5, 6, 7]), from([1, 2, 3, 4, 5, 6, 7, 0])];
  console.log(`    a fair driver on Rime: ${front.toFixed(1)} from pole, ${back.toFixed(1)} from the back`);
  assert(front <= back + 0.2, 'starting in front is worse');
});

check('nobody drives the same car as you', () => {
  for (const craft of Object.keys(FS.CARS)) {
    const cars = FS.makeRace({ track: tracks[0], seed: 1, craft }).cars;
    assert(cars[0].craft === craft && new Set(cars.map((c) => c.craft)).size === 8, `${craft}: ${cars.map((c) => c.craft)}`);
  }
});

check('a slam: a tail that swings into a car throws it aside, a heavy one less, and it does not work from afar', () => {
  const t = road(1 / 340);
  /** You beside a rival, swinging your tail his way. gap: metres between the two middles. */
  const swing = (craft, other, gap) => {
    const r = FS.makeRace({ track: { ...t, key: 'made up' }, rivals: 1, seed: 1, craft });
    r.time = 5;
    const [me, him] = r.cars;
    him.spec = FS.specOf(other);
    Object.assign(me, { s: 1000, x: 0, v: 255 });
    Object.assign(him, { s: 997, x: -gap, v: 255 });
    const seen = [];
    let far = 0;
    r.tell = (name, data, car) => (name === 'hit' || name === 'struck') && seen.push(`${name} ${car.id}`);
    for (let i = 0; i < 50; i++) {
      r.step(DT * 2, { steer: 1 });
      far = Math.max(far, me.x - him.x - gap);
    }
    return { seen, away: far, him };
  };
  const hit = swing('razorbill', 'razorbill', 5.2);
  assert.deepStrictEqual(hit.seen.slice(0, 2), ['hit 0', 'struck 1'], JSON.stringify(hit.seen));
  const heavy = swing('torc', 'auroch', 5.2);
  assert(hit.away > heavy.away + 0.5, `thrown ${hit.away.toFixed(1)} m, a heavy car ${heavy.away.toFixed(1)}`);
  assert(!swing('razorbill', 'razorbill', 11).seen.length, 'it hits from 11 m away');
  // In races it happens, but not all the time.
  const hits = mean([1, 2, 3, 4, 5, 6].map((seed) => race({ circuit: 'carousel', skill: 'fair', seed }).me.hits));
  console.log(`    a fair driver lands ${hits.toFixed(1)} slams a race without trying`);
  assert(hits < 12, 'too many slams');
});

// A straight road with no end, for scenes with two cars.
const flat = { ...road(), key: 'made up', half: 16, length: 40000, step: 2, N: 20000, gap: new Uint8Array(20000), spot: () => [0, 0, 0] };
flat.at = (s, o = {}) => Object.assign(road().at(s, o), { half: 16 });
/** You and one rival on it; the others are parked far behind. you(me, foe, t, log) gives your keys; log: [t, car, name, data]. */
const scene = (id, level, foe, you, seconds, more = {}) => {
  const r = FS.makeRace({ track: flat, level, seed: 1, craft: 'razorbill', ...more });
  r.time = 20;
  const me = r.cars[0];
  r.cars.forEach((c, i) => i && i !== id && Object.assign(c, { s: -3000 - i * 40, base: 0 }));
  Object.assign(me, { s: 2000, x: 0, v: 255, energy: 0.5 });
  Object.assign(r.cars[id], { s: 2000, x: 0, v: 255, energy: 0.5, ...foe });
  const log = [];
  r.tell = (name, data, car) => (car.id === id || !car.id) && log.push([r.time - 20, car.id, name, data]);
  for (let t = 0; t < seconds; t += DT) r.step(DT, you(me, r.cars[id], t, log));
  return { me, foe: r.cars[id], log, at: (name, data, car = id) => (log.find((l) => l[1] === car && l[2] === name && (data === undefined || l[3] === data)) || [NaN])[0] };
};
/** The keys that keep a car at x metres from the middle. */
const lane = (me, x) => ({ steer: Math.max(-1, Math.min(1, ((Math.atan2(x - me.x, me.v * 0.75) - me.dir) * me.v * 2.4) / 100)) });
const LEVELS = Object.keys(FS.LEVELS);

check('rivals, the Hammer: it says so, comes across and hits; whoever brakes when it is level is missed', () => {
  for (const level of LEVELS) {
    const still = scene(7, level, { s: 1980, x: 6 }, (me) => lane(me, 0), 4);
    const [hunt, swing, hit] = [still.at('mood', 'hunt'), still.at('mood', 'swing'), still.at('hit')];
    assert(hit > swing && swing > hunt + FS.LEVELS[level].slow * 0.7, `${level}: hunts at ${hunt}, swings at ${swing}, hits at ${hit}`);
    assert(still.at('struck', undefined, 0) === hit, `${level}: you are not told`);
    let level2 = null; // when it was first beside you
    const brakes = scene(7, level, { s: 1980, x: 6 }, (me, foe, t) => {
      if (level2 === null && Math.abs(foe.s - me.s) < 6) level2 = t;
      return { ...lane(me, 0), brake: level2 !== null && t > level2 + 0.35 && t < level2 + 1 ? 1 : 0 };
    }, 4);
    assert(Number.isNaN(brakes.at('hit')) && brakes.at('mood', 'missed') > 0, `${level}: braking does not help`);
  }
});

check('rivals, the Wall: nobody gets straight through, one move is enough on Easy, and on Hard it takes a feint', () => {
  /** Behind the Wall for a second and a half, then boost. How many of 15 get past, and how many of them without a bump. */
  const past = (level, plan) => {
    const out = { past: 0, clean: 0 };
    for (const x of [-5, -2, 0.1, 2, 5]) for (const gap of [35, 50, 65]) {
      let done = null;
      const { at } = scene(5, level, { s: 2000 + gap, x }, (me, foe, t) => {
        if (t <= 1.5) Object.assign(me, { v: (foe.v = 250), s: foe.s - gap, energy: 1, boosting: false });
        if (done === null && me.s > foe.s + 3) done = t;
        return { ...lane(me, t > 1.5 ? plan(t - 1.5, x, -Math.sign(x)) : x), boost: t > 1.5 };
      }, 4.7);
      if (done === null) continue;
      out.past++;
      if (!(at('bump', undefined, 0) < done)) out.clean++;
    }
    return out;
  };
  const move = (t, x, way) => x + way * 9;
  const feint = (t, x, way) => (t < 0.4 ? x + way * 9 : x - way * 7);
  const got = Object.fromEntries(LEVELS.map((level) => [level, { still: past(level, (t, x) => x), move: past(level, move), feint: past(level, feint) }]));
  console.log(`    past the Wall, of 15 (without a bump): ${LEVELS.map((l) => `${l} ${Object.entries(got[l]).map(([k, v]) => `${k} ${v.past} (${v.clean})`).join(', ')}`).join('; ')}`);
  for (const level of LEVELS) {
    assert(got[level].still.clean === 0 && got[level].still.past < 8, `${level}: it does not block`);
    assert(got[level].feint.past === 15, `${level}: a feint does not work`);
  }
  assert(got.easy.move.past === 15 && got.easy.move.clean > got.hard.move.clean + 4 && got.hard.move.past < 15, 'one move works as well on Hard as on Easy');
});

check('rivals, the Nerves: they crack when you sit behind, and not when you leave them alone', () => {
  const close = scene(6, 'normal', { s: 2018 }, (me, foe, t, log) => {
    if (log.some((l) => l[3] === 'crack')) return lane(me, foe.x > 0 ? -8 : 8); // now past
    return { ...lane(me, foe.x), throttle: foe.s - me.s < 14 ? 0 : 1, brake: foe.s - me.s < 10 ? 0.3 : 0 };
  }, 4);
  assert(close.at('mood', 'nervous') < close.at('mood', 'crack') && close.at('mood', 'crack') < 3, 'you behind and no mistake');
  assert(close.foe.s < close.me.s, 'the mistake does not let you past');
  assert(Number.isNaN(scene(6, 'normal', { s: 2090 }, () => ({ throttle: 0 }), 5).at('mood', 'crack')), 'a mistake with nobody near');
});

check('rivals, the Rocket fades, and the Showman turns over every leap and lands it', () => {
  const lapsOf = [[], []];
  const shows = { turns: 0, bad: 0, leaps: 0 };
  for (const t of some) {
    const r = FS.makeRace({ track: t, level: 'normal', seed: 2, demo: true });
    r.tell = (name, data, car) => {
      if (name !== 'land' || car.id !== 4) return;
      shows.leaps++;
      shows.turns += data.turns;
      if (!data.clean) shows.bad++;
    };
    while (r.cars.some((c) => !c.done) && r.time < 200) r.step(DT, {});
    // Against everybody else's, since a first lap has a start in it.
    for (const i of [0, 2]) lapsOf[i / 2].push(r.cars[2].laps[i] / mean(r.cars.filter((c) => c.id && c.id !== 2 && c.laps[i]).map((c) => c.laps[i])));
  }
  assert(mean(lapsOf[1]) > mean(lapsOf[0]) + 0.01, `the first lap ${mean(lapsOf[0]).toFixed(3)} of the others', the last ${mean(lapsOf[1]).toFixed(3)}`);
  assert(shows.leaps > some.length * 2 && shows.turns > shows.leaps * 1.4 && shows.bad <= shows.leaps * 0.05, JSON.stringify(shows));
});

check('rivals in a race: each finds you, and the Shadow stays with you and comes sooner when you lead the cup', () => {
  const seen = {};
  let races = 0;
  let near = 0;
  const attacks = { 0: [], 8: [] };
  for (const t of some) for (const chase of [0, 8]) {
    races++;
    const r = FS.makeRace({ track: t, level: 'normal', seed: races, craft: 'razorbill', chase });
    const press = hands('fair', races);
    const me = r.cars[0];
    let attack = null;
    r.tell = (name, data, car) => {
      if (name !== 'mood' || r.minds[car.id].on) return;
      seen[data] = (seen[data] || 0) + 1;
      if (data === 'attack' && attack === null) attack = me.s / t.length;
    };
    while (!r.over && r.time < 200) {
      r.step(DT, press(me, t));
      const gap = me.s - r.cars[FS.SHADOW].s;
      if (gap > 0 && gap < 100) near += DT / 100;
    }
    if (attack !== null) attacks[chase].push(attack);
  }
  console.log(`    a race, against you: ${Object.entries(seen).map(([k, n]) => `${k} ${(n / races).toFixed(1)}`).join(', ')}; the Shadow is within 100 m behind you for ${((near / races) * 100).toFixed(0)} s, and attacks after ${mean(attacks[0]).toFixed(2)} laps, or ${mean(attacks[8]).toFixed(2)}`);
  if (some.length < tracks.length) return;
  for (const [mood, least] of Object.entries({ block: 0.6, hunt: 1, swing: 0.3, nervous: 0.4, crack: 0.15, chase: 2, attack: 0.4 })) assert(seen[mood] / races >= least, `${mood}: ${((seen[mood] || 0) / races).toFixed(2)} a race`);
  assert(near / races > 0.2, 'the Shadow loses you');
  assert(mean(attacks[8]) < mean(attacks[0]) - 0.2 && mean(attacks[0]) > 2.4, 'it does not come sooner');
});

check('rivals: everybody has something to say, and it is short enough to read at that speed', () => {
  for (const d of FS.DRIVERS) {
    assert(FS.WAYS[d.way] && FS.CARS[d.craft] && d.known && d.how && d.beat, d.name);
    for (const key of ['pass', 'passed', 'struck', 'win']) assert(d.says[key], `${d.name}: ${key}`);
    for (const line of Object.values(d.says).flat()) assert(line.length <= 28, `${d.name}: ${line}`);
  }
  assert.strictEqual(new Set(FS.DRIVERS.map((d) => d.way)).size, 7);
});

check('cups: three races each, every circuit in three of them, points, and what they open', () => {
  assert.strictEqual(FS.CUPS.length, 8);
  const used = {};
  for (const cup of FS.CUPS) {
    assert(cup.races.length === 3 && new Set(cup.races.map((r) => r[0])).size === 3, cup.id);
    for (const [id] of cup.races) used[id] = (used[id] || 0) + 1;
  }
  assert.deepStrictEqual(Object.keys(FS.CIRCUITS).map((id) => used[id]), Array(8).fill(3), JSON.stringify(used));
  assert.strictEqual(new Set(FS.CUPS.map((c) => c.races.map((r) => r[0]).sort().join())).size, 8, 'two cups have the same tracks');
  assert.strictEqual(new Set(FS.CUPS.flatMap((c) => c.races.map(([id, back]) => id + !!back))).size, 16, 'a layout is in no cup');

  let cup = FS.makeCup('lantern', 'normal');
  FS.score(cup, [1, 0, 2, 3, 4, 5, 6, 7]);
  cup = JSON.parse(JSON.stringify(cup)); // as it is kept between two races
  FS.score(cup, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepStrictEqual([cup.points[0], cup.points[1], cup.points[7]], [18, 18, 2]);
  assert.strictEqual(FS.standings(cup)[0], 0, 'level on points: the last race decides');
  FS.score(cup, [2, 3, 0, 1, 4, 5, 6, 7]);
  assert.strictEqual(cup.race, 3);
  assert.deepStrictEqual(FS.standings(cup).slice(0, 3), [0, 1, 2]);

  // From nothing: two cups and four cars; podiums open cups, wins open cars, and nothing is given twice.
  const done = {};
  assert.deepStrictEqual(FS.opened(done), { wins: 0, cups: ['lantern', 'deepwater'], cars: ['razorbill', 'halcyon', 'castor', 'lamprey'] });
  const finish = (id, place, level = 'easy') => {
    const c = FS.makeCup(id, level);
    const order = [1, 2, 3, 4, 5, 6, 7];
    order.splice(place - 1, 0, 0);
    for (let i = 0; i < 3; i++) FS.score(c, order);
    return FS.crown(done, c);
  };
  assert.deepStrictEqual(finish('lantern', 5), { place: 5, cups: [], cars: [] });
  assert.deepStrictEqual(done, {}, 'fifth is not written down');
  assert.deepStrictEqual(finish('lantern', 3), { place: 3, cups: ['ember'], cars: [] });
  assert.deepStrictEqual(finish('lantern', 1), { place: 1, cups: [], cars: ['mobula'] });
  assert.deepStrictEqual(finish('lantern', 2, 'hard'), { place: 2, cups: [], cars: [] });
  assert.deepStrictEqual(done, { lantern: { easy: 1, hard: 2 } });
  const cars = [];
  for (const { id } of FS.CUPS.slice(1)) {
    assert(FS.opened(done).cups.includes(id), `${id} is still shut when its turn comes`);
    cars.push(...finish(id, 1).cars);
  }
  assert.deepStrictEqual(cars, ['auroch', 'narwhal', 'torc']);
  assert(FS.opened(done).cups.length === 8 && FS.opened(done).cars.length === 8);
});

check('the ghost drives the lap it was made from', () => {
  for (const [hz, track] of [[60, tracks[0]], [37, tracks[1]], [144, layouts[13]]]) {
    const r = FS.makeRace({ track, laps: 1, rivals: 0, flying: true, seed: 1, craft: 'mobula' });
    const h = hands('fair', 2);
    const kept = [];
    let tape = null;
    r.tell = (name) => name === 'line' && (tape = FS.recorder(0));
    while (!r.over && r.time < 90) {
      r.step(1 / hz, h(r.cars[0], track));
      const { s, x, h: up, nose, dir, lapFrom } = r.cars[0];
      if (!tape || r.over) continue;
      tape.add(r.cars[0], r.time - lapFrom);
      kept.push({ t: r.time - lapFrom, s, x, h: up, nose, dir });
    }
    const text = JSON.parse(JSON.stringify(tape.text()));
    assert(/^[#-~]+$/.test(text) && !/["\\]/.test(text) && text.length < 6500, `${text.length} characters`);
    const ghost = FS.player(text);
    let along = 0;
    let across = 0;
    let late = 0;
    for (const k of kept) {
      if (k.t > ghost.long) continue;
      const g = ghost.at(k.t);
      along = Math.max(along, Math.abs(g.s - k.s));
      across = Math.max(across, Math.abs(g.x - k.x)); // most when the car slams into a rail between two points
      if (k.s > 30) late = Math.max(late, Math.abs(ghost.when(k.s) - k.t));
    }
    assert(Math.abs(ghost.long - r.cars[0].laps[0]) < 0.12, `${hz} Hz: ${ghost.long} s long, the lap took ${r.cars[0].laps[0].toFixed(2)}`);
    assert(along < 1 && across < 2.5 && late < 0.02, `${hz} Hz: up to ${along.toFixed(2)} m along, ${across.toFixed(2)} m across and ${late.toFixed(3)} s off`);
  }
});
check('changing keys: no key does two things, except boost and spin, and nobody is robbed without being told', () => {
  const plain = FS.readKeys();
  assert.deepStrictEqual([plain.boost, plain.spin, plain.pause], [['KeyX', 'KeyJ'], ['Space', null], ['KeyP']]);
  const all = (keys) => Object.entries(keys).flatMap(([a, codes]) => codes.filter(Boolean).map((c) => [a, c]));
  const sound = (keys, label) => {
    for (const [a, c] of all(keys)) for (const [b, d] of all(keys)) {
      if (a !== b && c === d) assert.deepStrictEqual([a, b].sort(), ['boost', 'spin'], `${label}: ${c} does ${a} and ${b}`);
    }
    for (const [a, codes] of Object.entries(keys)) {
      assert.strictEqual(codes.length, plain[a].length);
      const used = codes.filter(Boolean);
      assert.strictEqual(new Set(used).size, used.length, `${label}: ${a} has the same key twice`);
    }
  };
  // Anything a player may do, in any order.
  const dice = WorkGames.library.rng('full-slew keys');
  const codes = ['KeyX', 'KeyJ', 'KeyA', 'KeyD', 'KeyC', 'KeyP', 'Space', 'ShiftLeft', 'ArrowUp', 'ArrowDown', 'Enter', 'KeyQ', null];
  const actions = Object.keys(FS.ACTIONS);
  let keys = FS.readKeys();
  for (let i = 0; i < 20000; i++) {
    const [action, code] = [dice.pick(actions), dice.pick(codes)];
    const slot = dice.int(0, keys[action].length - 1);
    const before = JSON.parse(JSON.stringify(keys));
    const told = FS.setKey(keys, action, slot, code);
    const label = `${action} ${slot} to ${code}, from ${JSON.stringify(before)}`;
    assert.strictEqual(keys[action][slot], code, label);
    sound(keys, label);
    for (const other of actions) if (other !== action) {
      assert.strictEqual(JSON.stringify(before[other]) !== JSON.stringify(keys[other]), told.some((t) => t.action === other), `${label}: ${other}`);
    }
    assert.deepStrictEqual(FS.readKeys(JSON.parse(JSON.stringify(keys))), keys, `${label}: saved and read again`);
    if (i % 50 === 49) keys = FS.readKeys();
  }
  // Two keys change places.
  keys = FS.readKeys();
  assert.deepStrictEqual(FS.setKey(keys, 'boost', 0, 'KeyC'), [{ action: 'camera', code: 'KeyX' }]);
  // A broken save, and one from before an action existed.
  sound(FS.readKeys({ left: 'x', right: [7, 'F5'], boost: ['KeyC', 'KeyC'], brake: ['KeyC'] }), 'a broken save');
  assert.deepStrictEqual(FS.readKeys({ boost: ['KeyP', null] }).pause, [null], 'a new action does not take a key the player gave away');
  for (const code of ['ControlLeft', 'AltRight', 'MetaLeft', 'F5', 'CapsLock', 'Escape', 'Delete', '']) assert(FS.refuseKey(code), `${code} should be refused`);
  for (const code of ['ShiftLeft', 'ShiftRight', 'Space', 'Enter', 'Numpad4', 'Slash', 'KeyB']) assert(!FS.refuseKey(code) && FS.keyName(code), code);

  // One key for both: boost on the road; in the air only a new press spins.
  keys = FS.readKeys();
  FS.setKey(keys, 'boost', 0, 'Space');
  const at = (held, fresh) => {
    const { boost, spin } = FS.asked(keys, new Set(held), new Set(fresh));
    return [boost, spin];
  };
  assert.deepStrictEqual([at(['Space'], []), at(['Space'], ['Space'])], [[true, false], [false, true]]);
  assert.deepStrictEqual(at(['KeyJ', 'Space'], ['Space']), [true, true], 'the other boost key stays a boost key');
  keys = FS.readKeys();
  assert.deepStrictEqual([at(['Space'], []), at(['KeyX'], ['KeyX'])], [[false, true], [true, false]], 'with a key each it does not matter when they went down');
});
console.log('Full Slew: all rules hold');
