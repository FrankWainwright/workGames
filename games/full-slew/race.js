// Full Slew: a race. No page code, so it also runs in Node. Load the library's core.js, track.js,
// car.js and rivals.js first.
//
//   const race = FullSlew.makeRace({ track, laps: 3, rivals: 7, level: 'normal', seed: 1, craft: 'halcyon' });
//   race.step(dt, input);           // input for cars[0], the player; the rivals drive themselves
//   race.tell = (name, data, car) => …
//   FullSlew.qualify({ track, level, seed, craft })     // the rivals' flying laps: [{ id, time }], the fastest first
//
// grid: who starts where, as car ids from the front; without it the player starts last. The same seed gives the rivals the
// same form in qualifying and in the race after it.
// flying: no lights. The car is on its way already and drives itself up to the line, where the player takes over (`yours`)
// and the clock starts (`line`). For qualifying, and with `laps: Infinity` for practice.
// demo: the first car drives itself too: the show behind the menus.
//
// chase: how many points the player is ahead of the Shadow in a cup (rivals.js).
//
// Rivals obey the same physics as the player and drive the other cars of CARS. They differ in how well they drive (their
// minds), a little in their engines, and in character, which is all in rivals.js. `pilot(car, track, mind)` is the driver
// they share, and the tests drive with it too.
//
// A slewing car hits with its tail (`tails`): whoever stands where it swings is thrown sideways, into the rail if it is near.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const { SPEC, DRIVERS, SPARE } = FS;
  const DT = 1 / 120;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // power: the engine. eye: how far ahead it reads the road, in seconds. nerve: how much of the hardest turn there is it
  // counts on before it brakes. thrift: how full the tank is before it boosts. band: how much the field waits for a slow player, or chases.
  // temper: how hard their tails hit the player. slow: how long they take to change their mind, and rest: before they try
  // something again, both in seconds; far: metres from which the Hammer comes. See rivals.js.
  const LEVELS = {
    easy: { name: 'Easy', power: [0.81, 0.9], eye: 0.75, nerve: 0.8, thrift: 0.98, band: 0.06, temper: 0.3, slow: 1.5, rest: 14, far: 6.4 },
    normal: { name: 'Normal', power: [0.885, 0.982], eye: 0.8, nerve: 0.88, thrift: 0.9, band: 0.05, temper: 0.55, slow: 1.05, rest: 9, far: 7.6 },
    hard: { name: 'Hard', power: [0.93, 1.011], eye: 0.85, nerve: 0.95, thrift: 0.6, band: 0.03, temper: 0.8, slow: 0.7, rest: 6, far: 9 },
  };
  const RUN_UP = 1300; // metres before the line where a flying lap begins
  const YOURS = 330; // and where the player takes over

  /**
   * What a driver does now. mind: { eye, nerve, thrift, lane }, and it remembers `burning` between calls. `lag` is for
   * drivers with slow hands: they read the road that many seconds further on. `line` (0 to 1) is how close to the inside of
   * a bend it aims. `to` is where on the road it would rather be and `force` (0 to 1) how much; `quick` is how
   * many seconds it takes to get there, 0.75 without.
   */
  function pilot(car, track, mind) {
    const S = car.spec;
    const v = Math.max(car.v, 60);
    const s = car.s + v * (mind.lag || 0);
    const near = track.bend(s + v * 0.04, s + v * 0.3);
    const ahead = track.bend(s + v * 0.12, s + v * mind.eye);
    const far = track.bend(s + v * mind.eye, s + v * (mind.eye + 1.2));
    const free = 1 - S.follow;
    // Towards the inside of the bend that is coming, and to its own lane on a straight.
    const room = track.half - 5.5;
    const line = clamp(ahead * 5200, -1, 1) * room * (mind.line || 1);
    let goal = line + mind.lane * (1 - Math.abs(line) / room);
    if (mind.force) goal += (mind.to - goal) * mind.force;
    const aim = Math.atan2(clamp(goal, -room, room) - car.x, v * (mind.quick || 0.75));
    const off = wrap(aim - car.dir);
    const out = { steer: 0, spin: false, boost: false, throttle: 1, brake: 0 };
    if (car.air) {
      out.steer = clamp(-wrap(car.nose - car.dir) * 3, -1, 1);
      return out;
    }
    // How hard this has to turn, and how much of the key that takes: into a bend the key does more.
    const pull = v * (v * (near * 0.55 + ahead * 0.45) * free + off * 2.4);
    const helped = v * v * track.bend(car.s, car.s + v * 0.05) * free * S.into;
    out.steer = clamp(pull / (S.turn + Math.max(0, helped * Math.sign(pull))), -1, 1);
    // The tightest stretch in the next second and a half, and the speed at which slewing just holds it.
    let tight = 0;
    for (let t = 0.1; t < 1.5; t += 0.2) tight = Math.max(tight, Math.abs(track.bend(s + v * t, s + v * (t + 0.35))));
    const holds = Math.sqrt((S.most * mind.nerve * 0.95) / Math.max(1e-6, tight * free));
    if (v > holds + 12) out.brake = 1;
    const open = Math.max(Math.abs(ahead), Math.abs(far)) * v * free < (S.turn / v) * 0.8;
    if (mind.burning) mind.burning = car.energy > 0.02 && v < holds - 8;
    else mind.burning = open && car.energy > mind.thrift && v < holds - 30;
    out.boost = mind.burning;
    return out;
  }

  /** The cars and drivers of a race, the player's first. How strong each rival is today depends on the seed alone. */
  function lineUp({ track, rivals, level, seed, craft }) {
    const dice = WorkGames.library.rng(`full-slew ${track.key} ${seed}`);
    const L = LEVELS[level];
    const cars = [FS.makeCar({ craft })];
    const minds = [null];
    // Good drivers have bad days: the order changes a little from race to race.
    const form = Array.from({ length: rivals }, (_, i) => ({ i: i + 1, k: DRIVERS[i % 7].rank + dice.range(-1, 1) * (DRIVERS[i % 7].steady ? 0.4 : 1.7) })).sort((a, b) => a.k - b.k);
    for (let i = 1; i <= rivals; i++) {
      const driver = DRIVERS[(i - 1) % DRIVERS.length];
      const car = FS.makeCar({ craft: driver.craft === craft ? SPARE : driver.craft });
      // Whoever drives in a race against you alone is at their best. The Shadow always is: it slows down to your pace.
      const t = driver.way === 'shadow' ? 1 : rivals > 1 ? 1 - form.findIndex((f) => f.i === i) / (rivals - 1) : 1;
      car.power = car.base = L.power[0] + (L.power[1] - L.power[0]) * clamp(t + dice.range(-0.07, 0.07), 0, 1);
      minds.push({ eye: L.eye * dice.range(0.92, 1.08), nerve: L.nerve * dice.range(0.94, 1.04), saves: driver.way === 'rocket' ? 0.2 : L.thrift * dice.range(0.8, 1.05), lane: dice.range(-8, 8), burning: false, push: 1, mood: '', on: 0 });
      minds[i].thrift = minds[i].saves;
      if (driver.way === 'ace') Object.assign(minds[i], { eye: L.eye * 1.05, nerve: L.nerve * 1.03, lane: 0 });
      cars.push(car);
    }
    cars.forEach((car, i) => Object.assign(car, { id: i, name: i ? DRIVERS[(i - 1) % DRIVERS.length].name : 'You', laps: [], lapFrom: 0, done: 0, hitFor: 0, hits: 0 }));
    return { cars, minds, form: form.map((f) => f.i) };
  }
  /** A car on its way to the line, at the speed it can hold. */
  function fly(car) {
    return Object.assign(car, { s: -RUN_UP, v: car.spec.top * car.power, energy: 0.6, lapFrom: NaN });
  }

  /** The rivals' flying laps, driven as the player's is: alone, one try. The fastest first. */
  function qualify({ track, level = 'normal', seed = 1, craft = '', rivals = 7 }) {
    const { cars, minds } = lineUp({ track, rivals, level, seed, craft });
    return cars.slice(1).map((car) => {
      fly(car);
      if (DRIVERS[car.id - 1].way === 'rocket') car.power *= FS.fade(0);
      let from = 0;
      let t = 0;
      while (car.s < track.length && t < 200) {
        const was = car.s;
        FS.step(car, track, pilot(car, track, minds[car.id]), DT);
        t += DT;
        const past = (at) => was < at && car.s >= at;
        if (past(0)) from = t - ((car.s - 0) / (car.s - was)) * DT;
        if (past(track.length)) t -= ((car.s - track.length) / (car.s - was)) * DT;
      }
      return { id: car.id, time: t - from };
    }).sort((a, b) => a.time - b.time);
  }

  function makeRace({ track, laps = 3, rivals = 7, level = 'normal', seed = 1, demo = false, craft = '', grid = null, flying = false, chase = 0 }) {
    const L = LEVELS[level];
    const { cars, minds, form } = lineUp({ track, rivals, level, seed, craft });
    // The front of the grid is at the line.
    const order = grid || [...form, 0];
    order.forEach((id, place) => Object.assign(cars[id], { s: -14 - place * 13, x: place % 2 ? 6 : -6 }));
    if (flying) fly(cars[0]);
    const race = {
      track, laps, level, cars, minds, flying, chase, grid: order,
      time: flying ? 0 : -3.2, // the lights go out at 0
      yours: !flying, // whether the player has the wheel
      over: false,
      tell: () => {},
      step: advance,
      order: () => [...cars].sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.s - a.s)),
      place: (car) => race.order().indexOf(car) + 1,
    };

    /** Any dt: a frame is cut into equal steps no longer than DT, so nothing is left over to make the picture judder. */
    function advance(dt, input) {
      const n = Math.max(1, Math.ceil(dt / DT - 1e-6));
      for (let i = 0; i < n; i++) tick(input, dt / n);
    }

    function tick(input, dt) {
      const was = race.time;
      race.time += dt;
      if (was < 0) {
        for (const n of [3, 2, 1]) if (was < -n && race.time >= -n) race.tell('light', n, cars[0]);
        if (race.time >= 0) race.tell('go', 0, cars[0]);
        else return;
      }
      wakes(dt);
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        const tell = (name, data) => race.tell(name, data, car);
        let ask = input;
        if (i) {
          const gap = cars[0].s - car.s;
          ask = FS.think(car, race, dt);
          // The Shadow keeps to you by itself.
          car.power = car.base * (DRIVERS[i - 1].way === 'shadow' && !cars[0].done ? 1 : 1 + L.band * clamp(gap / 420, -1, 1)) * minds[i].push;
        }
        if (!i && !race.yours && car.s > -YOURS) {
          race.yours = true;
          race.tell('yours', 0, car);
        }
        if (!i && (car.done || demo || !race.yours)) ask = pilot(car, track, minds[0] || (minds[0] = { eye: 0.8, nerve: 0.9, thrift: 2, lane: 0 }));
        // Everyone is fired off the line by the same catapult.
        if (race.time < 1.5 && !flying) car.v += 95 * dt;
        const before = car.s;
        FS.step(car, track, ask, dt, tell);
        const lap = Math.floor(car.s / track.length);
        // When it was over the line, to the thousandth.
        const at = race.time - ((car.s - lap * track.length) / Math.max(1e-6, car.s - before)) * dt;
        if (flying && Number.isNaN(car.lapFrom) && lap >= 0) {
          car.lapFrom = at;
          race.tell('line', 0, car);
        }
        if (lap > car.laps.length && !car.done) {
          car.laps.push(at - car.lapFrom);
          car.lapFrom = at;
          if (car.laps.length >= laps) {
            car.done = at + i * 1e-6;
            race.tell('finish', race.place(car), car);
            if (!i) race.over = true;
          } else race.tell('lap', car.laps.length, car);
        }
      }
      tails(dt);
      touch();
    }

    /** How deep each car is in the wake of another. */
    function wakes(dt) {
      for (const car of cars) {
        let deep = 0;
        for (const other of cars) {
          const gap = other.s - car.s;
          if (other === car || gap < 5 || gap > 70 || other.air !== car.air) continue;
          deep = Math.max(deep, clamp(1.35 - gap / 70, 0, 1) * clamp(1.6 - Math.abs(other.x - car.x) / 3.2, 0, 1));
        }
        car.draft += (deep - car.draft) * Math.min(1, dt * 4);
      }
    }

    /** Whether this one is after that one: the Hammer in the middle of a slam. */
    const meant = (a, b) => !!a.id && minds[a.id].mood === 'swing' && minds[a.id].on === b.id;

    /**
     * The tail of a slewing car is a club. Where it stands follows from its angle (as in look.js), how fast it goes
     * sideways from how fast that angle grows. Whoever it hits is thrown the same way.
     */
    function tails(dt) {
      for (const a of cars) {
        a.hitFor = Math.max(0, a.hitFor - dt);
        if (!a.side || a.air || a.down > 0 || a.hitFor > 0) continue;
        const [sn, cn] = [Math.sin(a.nose), Math.cos(a.nose)];
        const ts = a.s + (Math.cos(a.dir) - cn) * 2.2 - cn * 3.4;
        const tx = a.x + (Math.sin(a.dir) - sn) * 2.2 - sn * 3.4;
        for (const b of cars) {
          if (b === a || b.air || b.down > 0 || Math.abs(ts - b.s) > SPEC.halfLong + 1.2 || Math.abs(tx - b.x) > SPEC.halfWide + 0.9) continue;
          const way = Math.sign(tx - a.x);
          if ((b.x - a.x) * way < 0) continue;
          const closing = (a.v * Math.sin(a.dir) - a.swing * 5.6 * cn - b.v * Math.sin(b.dir)) * way;
          if (closing < 8) continue;
          const power = clamp(18 + closing * 0.9, 24, 62) * Math.sqrt(a.spec.weight / b.spec.weight) * (a.id && !b.id ? (meant(a, b) ? Math.sqrt(L.temper) : L.temper) : 1);
          shove(b, Math.max(b.v * Math.sin(b.dir) * way, power) * way);
          b.stun = Math.max(b.stun, 0.45 * Math.min(1, power / 40));
          b.boosting = false;
          a.hitFor = 0.8;
          a.hits++;
          a.energy = Math.min(SPEC.tank, a.energy + 0.12);
          race.tell('hit', power, a);
          race.tell('struck', power, b);
          break;
        }
      }
    }

    /** Cars push each other, the light one more. The one that comes in faster from the side wins the push. */
    function touch() {
      const long = SPEC.halfLong * 2;
      const wide = SPEC.halfWide * 2 - 0.6;
      for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) {
          const [a, b] = [cars[i], cars[j]];
          const ds = b.s - a.s;
          const dx = b.x - a.x;
          if (Math.abs(ds) > long || Math.abs(dx) > wide || Math.abs(a.h - b.h) > 2.4 || a.down > 0 || b.down > 0) continue;
          const intoS = long - Math.abs(ds);
          const intoX = wide - Math.abs(dx);
          // How much of it each of them takes: 1 and 1 for cars that weigh the same.
          const wa = (2 * b.spec.weight) / (a.spec.weight + b.spec.weight);
          const wb = 2 - wa;
          if (intoX / wide < intoS / long) {
            const way = Math.sign(dx) || 1;
            a.x -= (way * intoX * wa) / 2;
            b.x += (way * intoX * wb) / 2;
            const [va, vb] = [a.v * Math.sin(a.dir), b.v * Math.sin(b.dir)];
            const closing = (va - vb) * way;
            if (closing > 0) {
              shove(a, va - way * closing * 0.85 * wa);
              shove(b, vb + way * closing * 0.85 * wb);
              if (closing > 22) {
                const loser = Math.abs(va) > Math.abs(vb) ? b : a;
                loser.v *= 0.93;
                loser.stun = Math.max(loser.stun, 0.25);
              }
              const ram = closing > 12 && (meant(a, b) ? [a, b] : meant(b, a) ? [b, a] : null);
              if (ram) {
                ram[0].hits++;
                race.tell('hit', closing, ram[0]);
                race.tell('struck', closing, ram[1]);
              } else if (closing > 6) {
                race.tell('bump', closing, a);
                race.tell('bump', closing, b);
              }
            }
          } else {
            const [back, front, kb, kf] = ds > 0 ? [a, b, wa, wb] : [b, a, wb, wa];
            const closing = back.v - front.v;
            back.s -= (intoS * kb) / 2;
            front.s += (intoS * kf) / 2;
            if (closing > 0) {
              back.v -= closing * 0.7 * Math.min(1.2, kb);
              front.v += closing * 0.5 * Math.min(1.2, kf);
              if (closing > 8) race.tell('bump', closing, back);
              if (closing > 8) race.tell('bump', closing, front);
            }
          }
        }
      }
    }
    function shove(car, vx) {
      const was = car.dir;
      car.dir = Math.asin(clamp(vx / Math.max(car.v, 60), -0.6, 0.6));
      car.nose = wrap(car.nose + (car.dir - was));
    }
    return race;
  }

  Object.assign(FS, { LEVELS, DT, pilot, qualify, makeRace });
})();
