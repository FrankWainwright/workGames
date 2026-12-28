// Full Slew: how a car drives. No page code, so it also runs in Node. Load track.js first.
//
//   const car = FullSlew.makeCar({ s: 0, x: 4, craft: 'halcyon' });
//   FullSlew.step(car, track, { steer, spin, boost, throttle, brake }, 1 / 120, tell);
//
// A car lives on the road, not in the world: `s` metres along it (never wrapped, so laps are s / length), `x` metres right
// of the middle and `h` metres above it. Its speed is `v`, in the direction `dir`; its nose points at `nose`. Both angles
// are measured from the way the road goes, right is positive. It hangs on lifters, not wheels, so the two need not agree: the
// difference, `slip`, is the whole game.
//
// There is no button for it. Steering asks for a push to one side, and the car gets it by standing at an angle, so that
// the engine shoves it round. A little push takes a little angle: a tap moves the car over and stays tidy. Past `tidy`
// the back lets go, and the harder and longer the turn, the further out it comes. Then the car is slewing (`side`),
// which charges the boost. A key held into a bend asks for what the bend needs and `turn` on top, so holding it follows
// the road and closes in on the inside; letting go lets the car run wide.
// In the air nothing pushes. With `spin` held the nose turns freely, and whole turns charge the boost on landing.
//
// SPEC is the car that all of them are made from. `CARS` says how each one differs, in marks out of ten, and `specOf` turns
// the marks into numbers. Every car gives something up for what it is good at, and they are all about as fast round a lap.
//
// `tell(name, data)` hears what happens: slew, slewEnd, boost, dry, pad, scrape, slam, air, land, fall, back, mach.
// No luck in here: the same keys give the same drive.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const DEG = Math.PI / 180;
  const MACH = 343; // m/s
  const LETS_GO = 20 * DEG; // from this angle on it counts as slewing

  // The numbers to tune. Speeds in m/s, accelerations in m/s².
  const SPEC = {
    top: 262, // where the engine alone runs out: 943 km/h
    thrust: 82,
    boostTop: 385, // 1,386 km/h, Mach 1.12
    boostThrust: 112,
    brake: 120,
    settle: 0.34, // how fast speed above the top fades, per second
    turn: 100, // how hard a held key turns the car
    into: 0.5, // and how much of what the bend needs comes with it, if the key points that way
    most: 262, // the hardest it can turn, at the widest angle
    tidyTurn: 62, // up to here it only turns
    follow: 0.25, // how much of a bend the car takes by itself
    gravity: 24, // on slopes
    magnet: 285, // how hard the road holds the car
    fall: 60, // how fast it comes back when it does not
    lost: -26, // this far below a gap, it is gone
    tidy: 8 * DEG, // the angle that goes with tidyTurn
    wide: 72 * DEG, // and with most
    loose: 0.25, // between the two: 1 is a straight line, less lets the back come out sooner
    out: 5.5, // how fast the back comes out, a second
    hang: 3, // how fast it comes in again while the road still bends
    home: 6.5, // and when it does not
    scrub: 4.5, // speed that standing sideways costs
    mid: 46 * DEG, // charges by `charge` boost a second, at top speed
    charge: 0.3,
    burn: 0.36, // boost used a second
    tank: 1,
    cushion: 4, // the last metres before a rail push back a little
    rail: 80, // speed lost a second along a rail: settles well under half the top speed
    slam: 48, // sideways speed into a rail that counts as a crash; less is a scrape
    halfWide: 2.2,
    halfLong: 2.9,
    weight: 1, // who moves when two cars touch
  };

  // Marks out of ten; 5 is SPEC as it stands. What each mark does is in `specOf`.
  const MARKS = { top: 'Top speed', pull: 'Acceleration', turn: 'Handling', boost: 'Boost', weight: 'Weight' };
  const CARS = {
    razorbill: { top: 5, pull: 6, turn: 7, boost: 5, weight: 4 },
    halcyon: { top: 6, pull: 8, turn: 5, boost: 5, weight: 5 },
    castor: { top: 5, pull: 4, turn: 3, boost: 9, weight: 5 },
    lamprey: { top: 7, pull: 3, turn: 4, boost: 5, weight: 8 },
    mobula: { top: 5, pull: 4, turn: 10, boost: 5, weight: 3 },
    auroch: { top: 5, pull: 9, turn: 4, boost: 6, weight: 10 },
    narwhal: { top: 10, pull: 2, turn: 3, boost: 4, weight: 4 },
    torc: { top: 4, pull: 7, turn: 6, boost: 7, weight: 2 },
  };
  /** The numbers of one car. */
  function specOf(craft) {
    const marks = CARS[craft];
    if (!marks) return SPEC;
    const k = {};
    for (const name of Object.keys(MARKS)) k[name] = (marks[name] - 5) / 5;
    return {
      ...SPEC,
      top: SPEC.top * (1 + 0.045 * k.top),
      boostTop: SPEC.boostTop * (1 + 0.03 * k.top + 0.015 * k.boost),
      thrust: SPEC.thrust * (1 + 0.34 * k.pull),
      brake: SPEC.brake * (1 + 0.2 * k.pull),
      most: SPEC.most * (1 + 0.15 * k.turn),
      turn: SPEC.turn * (1 + 0.15 * k.turn),
      out: SPEC.out * (1 + 0.2 * k.turn),
      home: SPEC.home * (1 + 0.2 * k.turn),
      boostThrust: SPEC.boostThrust * (1 + 0.2 * k.boost),
      burn: SPEC.burn * (1 - 0.16 * k.boost),
      charge: SPEC.charge * (1 + 0.15 * k.boost),
      weight: SPEC.weight * (1 + 0.5 * k.weight),
    };
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  /** How hard the car turns at an angle, and the angle for a turn that hard. */
  function pullAt(slip, S) {
    const a = Math.abs(slip);
    if (a <= S.tidy) return (slip / S.tidy) * S.tidyTurn;
    const u = Math.min(1, (a - S.tidy) / (S.wide - S.tidy));
    return Math.sign(slip) * (S.tidyTurn + (S.most - S.tidyTurn) * u * (S.loose + (1 - S.loose) * u));
  }
  function angleFor(pull, S) {
    const p = Math.abs(pull);
    if (p <= S.tidyTurn) return (pull / S.tidyTurn) * S.tidy;
    const [q, l] = [Math.min(1, (p - S.tidyTurn) / (S.most - S.tidyTurn)), S.loose];
    const u = (2 * q) / (l + Math.sqrt(l * l + 4 * (1 - l) * q));
    return Math.sign(pull) * (S.tidy + (S.wide - S.tidy) * u);
  }

  function makeCar(o = {}) {
    return {
      s: o.s || 0,
      x: o.x || 0,
      h: 0,
      v: o.v || 0,
      vh: 0,
      dir: 0,
      nose: 0,
      steer: 0,
      side: 0, // which way it slews: −1, 0, 1
      slewFor: 0, // seconds
      bite: 1, // 0 to 1: how well the lifters push, just after a landing
      energy: o.energy === undefined ? 0.35 : o.energy,
      boosting: false,
      kick: 0, // seconds left of a boost pad's shove
      onPad: -1,
      air: false,
      airFor: 0,
      spun: 0, // radians turned in the air
      down: 0, // seconds until it is put back on the road
      scraping: false,
      rubbing: 0, // seconds that a rail still holds on
      draft: 0, // 0 to 1: in somebody's wake
      power: o.power || 1, // rivals differ in this
      stun: 0,
      supersonic: false,
      best: 0, // fastest so far
      swing: 0, // how fast its nose turns against the way it goes, radians a second: what a slam lives off
      craft: o.craft || '',
      spec: specOf(o.craft),
    };
  }

  const road = {};

  function step(car, track, input, dt, tell = () => {}) {
    const S = car.spec;
    if (car.down > 0) {
      car.down -= dt;
      if (car.down <= 0) comeBack(car, track, tell);
      return car;
    }
    track.at(car.s, road);
    const want = clamp(input.steer || 0, -1, 1);
    const easing = Math.abs(want) < Math.abs(car.steer) || want * car.steer < 0 ? 10 : 6;
    car.steer += clamp(want - car.steer, -easing * dt, easing * dt);
    const v = Math.max(car.v, 1);
    let slip = wrap(car.nose - car.dir);

    // ------------------------------------------------------------ turning
    if (car.air) {
      car.swing = 0;
      const turn = car.steer * (input.spin ? 9.5 : 2.2);
      car.nose += turn * dt;
      car.spun += turn * dt;
      // Whoever does not spin gets a car that points where it flies.
      if (!input.spin && Math.abs(car.spun) < 0.6) car.nose -= slip * (1 - Math.exp(-2.5 * dt));
    } else {
      // What the bend asks for, and what the keys do.
      const need = v * v * road.kr * (1 - S.follow);
      const ask = car.steer * S.turn + (car.steer * need > 0 ? Math.abs(car.steer) * S.into * need : 0);
      // Slow cars stand less far out for the same turn.
      const pace = clamp(v / 130, 0.3, 1);
      const goal = angleFor(ask, S) * pace * (car.stun > 0 ? 0.4 : 1);
      const opening = goal * slip >= 0 && Math.abs(goal) > Math.abs(slip);
      let rate = S.home;
      if (Math.abs(slip) < S.tidy) rate = 14;
      else if (opening) rate = S.out;
      else if (goal * slip >= 0 && need * slip > 0 && Math.abs(need) > S.tidyTurn * 0.5) rate = S.hang;
      const was = slip;
      slip += (goal - slip) * (1 - Math.exp(-rate * dt));
      car.swing = (slip - was) / dt;
      car.bite = Math.min(1, car.bite + dt * 3.5);
      car.dir += ((pullAt(slip / pace, S) * car.bite) / Math.max(v, 60)) * dt;
      car.nose = car.dir + slip;
    }
    slewing(car, dt, tell);

    // ------------------------------------------------------------ going faster and slower
    slip = wrap(car.nose - car.dir);
    const gas = input.throttle === undefined ? 1 : input.throttle;
    const asked = !!input.boost && !car.air && car.stun <= 0;
    if (asked && !car.boosting && car.energy > 0.12) {
      car.boosting = true;
      tell('boost');
    } else if (car.boosting && (!asked || car.energy <= 0)) {
      if (car.energy <= 0) tell('dry');
      car.boosting = false;
    }
    if (car.boosting) car.energy = Math.max(0, car.energy - S.burn * dt);
    car.kick = Math.max(0, car.kick - dt);
    car.stun = Math.max(0, car.stun - dt);
    const cap = ((car.boosting ? S.boostTop : S.top) + car.draft * 16) * car.power;
    if (!car.air) {
      const shove = (car.boosting ? S.boostThrust : S.thrust) * gas * (car.stun > 0 ? 0.3 : 1);
      if (car.v < cap) car.v += shove * (1 - (car.v / cap) ** 2) * dt;
      else if (car.kick <= 0) car.v -= (car.v - cap) * S.settle * dt;
      if (car.kick > 0) car.v += 46 * dt * clamp((S.boostTop - car.v) / 60, 0, 1);
      car.v -= S.scrub * Math.sin(slip) ** 2 * Math.min(1, car.v / S.top) * dt;
      if (input.brake) car.v -= S.brake * input.brake * dt;
      if (gas < 0.05) car.v -= 10 * dt;
      car.v -= S.gravity * road.f[1] * dt;
      if (car.side) {
        const wide = clamp((Math.abs(slip) - LETS_GO) / (S.mid - LETS_GO), 0, 1.35); // so weaving down a straight earns nothing
        car.energy = Math.min(S.tank, car.energy + S.charge * wide * Math.min(1.2, car.v / S.top) * dt);
      }
      if (car.draft > 0.5) car.energy = Math.min(S.tank, car.energy + 0.06 * dt);
    }
    car.v = Math.max(0, car.v);

    // ------------------------------------------------------------ moving, while the road turns underneath
    const vs = car.v * Math.cos(car.dir);
    const vx = car.v * Math.sin(car.dir);
    const ds = (vs * dt) / Math.max(0.4, 1 - car.x * road.kr);
    const turned = road.kr * ds * (car.air ? 1 : 1 - S.follow);
    car.dir = wrap(car.dir - turned);
    car.nose = wrap(car.nose - turned);
    const before = car.s;
    car.s += ds;
    car.x += vx * dt;

    // ------------------------------------------------------------ off the ground and back
    const lift = -car.v * car.v * road.ku; // what throws the car off a crest
    if (!car.air) {
      if (road.gap || lift > S.magnet) {
        car.air = true;
        car.airFor = 0;
        car.spun = 0;
        car.vh = 0;
        car.boosting = false;
        tell('air');
      }
    }
    if (car.air) {
      car.airFor += dt;
      let pull = lift - S.fall;
      // A little mercy: below the line the car glides, unless it was much too slow.
      if (road.gap && car.h < 0 && car.v > 165) pull = Math.max(pull, -car.vh * 3 - car.h * 6);
      car.vh += pull * dt;
      car.h += car.vh * dt;
      if (car.h <= 0 && !road.gap) {
        if (car.h < -9) fall(car, tell);
        else land(car, tell);
      } else if (car.h < S.lost) fall(car, tell);
    }

    // ------------------------------------------------------------ rails
    const edge = road.half - S.halfWide;
    const close = Math.abs(car.x) - (edge - S.cushion);
    if (close > 0 && !car.air && car.dir * car.x > 0) car.dir -= car.dir * Math.min(1, (close / S.cushion) * 9 * dt);
    const touching = Math.abs(car.x) > edge;
    if (touching) {
      const wall = Math.sign(car.x);
      const hit = Math.max(0, car.v * Math.sin(car.dir) * wall);
      car.x = wall * edge;
      if (car.air) {
        car.dir = 0; // the field at the side of a gap turns it back
      } else {
        if (hit > S.slam) {
          car.v = Math.max(60, car.v - hit * 0.75);
          car.stun = 0.35;
          car.boosting = false;
          car.nose = car.dir + slip * 0.3;
          tell('slam', hit);
        } else if (!car.scraping) tell('scrape', hit);
        if (hit > 0) car.dir = -wall * Math.min(0.09, (hit * 0.25) / Math.max(60, car.v));
        // The nose cannot go through the rail.
        const out = wrap(car.nose) * wall;
        if (out > 0) car.nose -= wall * out * Math.min(1, 14 * dt);
      }
    }
    // A rail holds on for a moment, so bouncing along it costs as much as leaning on it.
    car.rubbing = touching && !car.air ? 0.16 : Math.max(0, car.rubbing - dt);
    if (car.rubbing > 0) car.v = Math.max(Math.min(car.v, 50), car.v - S.rail * dt);
    car.scraping = car.rubbing > 0;

    // ------------------------------------------------------------ boost pads
    if (!car.air) {
      for (let i = 0; i < track.pads.length; i++) {
        const p = track.pads[i];
        const lap = Math.floor((before - p.s) / track.length);
        if (lap === Math.floor((car.s - p.s) / track.length) || Math.abs(car.x - p.x) > p.half + 1.4) continue;
        car.kick = 0.9;
        car.v = Math.min(S.boostTop, car.v + 26);
        car.energy = Math.min(S.tank, car.energy + 0.08);
        tell('pad');
      }
    }

    car.best = Math.max(car.best, car.v);
    const fast = car.v >= (car.supersonic ? MACH - 8 : MACH);
    if (fast !== car.supersonic) {
      car.supersonic = fast;
      tell('mach', fast);
    }
    return car;
  }

  /** Slewing starts and ends with the angle. */
  function slewing(car, dt, tell) {
    const slip = car.air ? 0 : wrap(car.nose - car.dir);
    if (car.side) car.slewFor += dt;
    if (car.side && slip * car.side < 13 * DEG) {
      car.side = 0;
      tell('slewEnd', car.slewFor);
    }
    if (!car.side && Math.abs(slip) > LETS_GO) {
      car.side = Math.sign(slip);
      car.slewFor = 0;
      tell('slew', car.side);
    }
  }

  function land(car, tell) {
    const turns = Math.round(Math.abs(car.spun) / (Math.PI * 2));
    const slip = Math.abs(wrap(car.nose - car.dir));
    const clean = slip < 60 * DEG;
    car.air = false;
    car.h = 0;
    const hard = -car.vh;
    car.vh = 0;
    car.bite = 0;
    if (turns && clean) {
      car.energy = Math.min(SPEC.tank, car.energy + 0.25 * turns);
      car.kick = Math.max(car.kick, 0.5);
    } else if (!clean) {
      car.v *= 0.82;
      car.stun = 0.4;
      car.nose = car.dir;
    }
    tell('land', { hard, turns, clean, airFor: car.airFor });
  }

  function fall(car, tell) {
    car.down = 1.1;
    car.boosting = false;
    car.side = 0;
    tell('fall');
  }

  function comeBack(car, track, tell) {
    car.s = track.afterGap(car.s) + 30;
    Object.assign(car, { x: clamp(car.x, -8, 8), h: 0, vh: 0, v: 130, dir: 0, nose: 0, steer: 0, air: false, down: 0, stun: 0, kick: 0, spun: 0, bite: 1 });
    tell('back');
  }

  Object.assign(FS, { SPEC, MACH, MARKS, CARS, specOf, makeCar, step });
})();
