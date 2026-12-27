// Full Slew: a race. No page code, so it also runs in Node. Load the library's core.js, track.js and car.js first.
//
//   const race = FullSlew.makeRace({ track, laps: 3, rivals: 7, level: 'normal', seed: 1 });
//   race.step(dt, input);           // input for cars[0], the player; the rivals drive themselves
//   race.tell = (name, data, car) => …
//
// With `demo` the first car drives itself too: the show behind the start screen.
//
// Rivals obey the same physics as the player. They differ in how well they drive (SKILL) and a little in their engines.
// `pilot(car, track, mind)` is the driver they share, and the tests drive with it too.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const { SPEC } = FS;
  const DT = 1 / 120;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // power: the engine. eye: how far ahead it reads the road, in seconds. nerve: how much of the grip it dares to use before
  // it slews. thrift: how full the tank is before it boosts. band: how much the field waits for a slow player, or chases.
  const LEVELS = {
    easy: { name: 'Easy', power: [0.74, 0.83], eye: 0.75, nerve: 0.8, thrift: 0.98, band: 0.06 },
    normal: { name: 'Normal', power: [0.82, 0.91], eye: 0.8, nerve: 0.88, thrift: 0.9, band: 0.05 },
    hard: { name: 'Hard', power: [0.89, 0.97], eye: 0.85, nerve: 0.95, thrift: 0.6, band: 0.03 },
  };
  const NAMES = ['Odette Voss', 'Kip Marlowe', 'Zuri Bell', 'Teodor Fink', 'Ines Quill', 'Juno Park', 'Bram Tull'];

  /**
   * What a driver does now. mind: { eye, nerve, thrift, lane }, and it remembers `burning` between calls. `lag` is for
   * drivers with slow hands: they read the road that many seconds further on. `line` (0 to 1) is how close to the inside of a bend it aims.
   */
  function pilot(car, track, mind) {
    const v = Math.max(car.v, 60);
    const s = car.s + v * (mind.lag || 0);
    const near = track.bend(s + v * 0.04, s + v * 0.3);
    const ahead = track.bend(s + v * 0.12, s + v * mind.eye);
    const far = track.bend(s + v * mind.eye, s + v * (mind.eye + 1.2));
    const free = 1 - SPEC.follow;
    // Towards the inside of the bend that is coming, and to its own lane on a straight.
    const room = track.half - 5.5;
    const line = clamp(ahead * 5200, -1, 1) * room * (mind.line || 1);
    const goal = clamp(line + mind.lane * (1 - Math.abs(line) / room), -room, room);
    const aim = Math.atan2(goal - car.x, v * 0.75);
    const off = wrap(aim - car.dir);
    // The turn this takes, in radians a second.
    const turn = v * (near * 0.55 + ahead * 0.45) * free + off * 2.4;
    const most = SPEC.grip / v;
    const out = { steer: 0, drift: false, boost: false, throttle: 1, brake: 0 };
    if (car.air) {
      out.steer = clamp(-wrap(car.nose - car.dir) * 3, -1, 1);
      return out;
    }
    // Slew for the bend that is here, not the one that is coming: too early is a dive into the inside rail.
    const hard = v * track.bend(s + v * 0.05, s + v * 0.4) * free;
    if (car.side) {
      const pull = (turn * car.side * v) / SPEC.slide;
      const slip = Math.asin(clamp(pull, 0, 1)) / 1.4;
      const into = slip > SPEC.mid ? (slip - SPEC.mid) / (SPEC.wide - SPEC.mid) : (slip - SPEC.mid) / (SPEC.mid - SPEC.narrow);
      out.steer = clamp(into, -1, 1) * car.side;
      out.drift = pull > 0.16 && (hard * car.side > most * 0.42 || pull > 0.45);
    } else {
      out.steer = clamp(turn / (most * 1.05), -1, 1);
      if (Math.abs(hard) > most * mind.nerve && hard * turn > 0) {
        out.drift = true;
        out.steer = Math.sign(hard);
      }
    }
    // The tightest stretch in the next second and a half, and the speed at which slewing just holds it.
    let tight = 0;
    for (let t = 0.1; t < 1.5; t += 0.2) tight = Math.max(tight, Math.abs(track.bend(s + v * t, s + v * (t + 0.35))));
    const holds = Math.sqrt((SPEC.slide * mind.nerve * 0.95) / Math.max(1e-6, tight * free));
    if (v > holds + 12) out.brake = 1;
    const open = Math.max(Math.abs(ahead), Math.abs(far)) * v * free < (SPEC.grip / v) * 0.8;
    if (mind.burning) mind.burning = car.energy > 0.02 && v < holds - 8;
    else mind.burning = open && car.energy > mind.thrift && v < holds - 30;
    out.boost = mind.burning;
    return out;
  }

  function makeRace({ track, laps = 3, rivals = 7, level = 'normal', seed = 1, demo = false }) {
    const dice = WorkGames.library.rng(`full-slew ${track.id} ${seed}`);
    const L = LEVELS[level];
    const cars = [];
    const minds = [null];
    // The player starts last. The front of the grid is at the line.
    const count = rivals + 1;
    for (let i = 0; i < count; i++) {
      const place = i === 0 ? count - 1 : i - 1;
      const car = FS.makeCar({ s: -14 - place * 13, x: place % 2 ? 6 : -6 });
      car.id = i;
      car.name = i ? NAMES[(i - 1) % NAMES.length] : 'You';
      if (i) {
        const t = rivals > 1 ? (rivals - i) / (rivals - 1) : 1;
        car.power = L.power[0] + (L.power[1] - L.power[0]) * clamp(t + dice.range(-0.12, 0.12), 0, 1);
        minds.push({ eye: L.eye * dice.range(0.92, 1.08), nerve: L.nerve * dice.range(0.94, 1.04), thrift: L.thrift * dice.range(0.8, 1.05), lane: dice.range(-8, 8), burning: false });
        car.base = car.power;
      }
      car.laps = [];
      car.lapFrom = 0;
      car.done = 0;
      cars.push(car);
    }
    const race = {
      track, laps, level, cars, minds,
      time: -3.2, // the lights go out at 0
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
          car.power = car.base * (1 + L.band * clamp(gap / 420, -1, 1));
        }
        if (i || car.done || demo) ask = pilot(car, track, minds[i] || (minds[i] = { eye: 0.8, nerve: 0.9, thrift: 2, lane: 0 }));
        // Everyone is fired off the line by the same catapult.
        if (race.time < 1.5) car.v += 95 * dt;
        FS.step(car, track, ask, dt, tell);
        const lap = Math.floor(car.s / track.length);
        if (lap > car.laps.length && !car.done) {
          const at = race.time;
          car.laps.push(at - car.lapFrom);
          car.lapFrom = at;
          if (car.laps.length >= laps) {
            car.done = at + i * 1e-6;
            race.tell('finish', race.place(car), car);
            if (!i) race.over = true;
          } else race.tell('lap', car.laps.length, car);
        }
      }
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

    /** Cars push each other. The one that comes in faster from the side wins the push. */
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
          if (intoX / wide < intoS / long) {
            const way = Math.sign(dx) || 1;
            a.x -= (way * intoX) / 2;
            b.x += (way * intoX) / 2;
            const [va, vb] = [a.v * Math.sin(a.dir), b.v * Math.sin(b.dir)];
            const closing = (va - vb) * way;
            if (closing > 0) {
              shove(a, va - way * closing * 0.85);
              shove(b, vb + way * closing * 0.85);
              if (closing > 22) {
                const loser = Math.abs(va) > Math.abs(vb) ? b : a;
                loser.v *= 0.93;
                loser.stun = Math.max(loser.stun, 0.25);
              }
              if (closing > 6) race.tell('bump', closing, a);
              if (closing > 6) race.tell('bump', closing, b);
            }
          } else {
            const [back, front] = ds > 0 ? [a, b] : [b, a];
            const closing = back.v - front.v;
            back.s -= intoS / 2;
            front.s += intoS / 2;
            if (closing > 0) {
              back.v -= closing * 0.7;
              front.v += closing * 0.5;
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

  Object.assign(FS, { LEVELS, NAMES, DT, pilot, makeRace });
})();
