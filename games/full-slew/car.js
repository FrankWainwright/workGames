// Full Slew: how a car drives. No page code, so it also runs in Node. Load track.js first.
//
//   const car = FullSlew.makeCar({ s: 0, x: 4 });
//   FullSlew.step(car, track, { steer, drift, boost, throttle, brake }, 1 / 120, tell);
//
// A car lives on the road, not in the world: `s` metres along it (never wrapped, so laps are s / length), `x` metres right
// of the middle and `h` metres above it. Its speed is `v`, in the direction `dir`; its nose points at `nose`. Both angles
// are measured from the way the road goes, right is positive. It hangs on lifters, not wheels, so the two need not agree: the
// difference, `slip`, is the whole game.
//
//   Gripping   the nose turns with the keys and the car follows it, as tightly as SPEC.grip allows.
//   Slewing    (drift held, and a direction) the car hangs at an angle that the keys choose, and the engine pushes it
//              round the bend. It turns far tighter than grip, loses little speed and charges the boost.
//   Flying     nothing pushes. The nose turns freely: whole turns charge the boost on landing.
//
// `tell(name, data)` hears what happens: slew, slewEnd, boost, dry, pad, scrape, slam, air, land, fall, back, mach.
// No luck in here: the same keys give the same drive.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const DEG = Math.PI / 180;
  const MACH = 343; // m/s

  // The numbers to tune. Speeds in m/s, accelerations in m/s².
  const SPEC = {
    top: 262, // where the engine alone runs out: 943 km/h
    thrust: 82,
    boostTop: 385, // 1,386 km/h, Mach 1.12
    boostThrust: 112,
    brake: 120,
    settle: 0.34, // how fast speed above the top fades, per second
    grip: 98, // hardest turn without slewing
    slide: 262, // hardest turn while slewing
    follow: 0.25, // how much of a bend the car takes by itself
    gravity: 24, // on slopes
    magnet: 285, // how hard the road holds the car
    fall: 60, // how fast it comes back when it does not
    lost: -26, // this far below a gap, it is gone
    wide: 62 * DEG, // slew angle: steering in, no steering, steering out
    mid: 28 * DEG,
    narrow: 5 * DEG,
    charge: 0.3, // boost a second, at mid angle and top speed
    burn: 0.36, // boost used a second
    tank: 1,
    cushion: 4, // the last metres before a rail push back a little
    rail: 64, // speed lost a second along a rail: settles at about half the top speed
    slam: 48, // sideways speed into a rail that counts as a crash; less is a scrape
    halfWide: 2.2,
    halfLong: 2.9,
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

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
      settleFor: 0, // seconds since a slew, while the tyres bite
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
    };
  }

  const road = {};

  function step(car, track, input, dt, tell = () => {}) {
    const S = SPEC;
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
      const spin = car.steer * (input.drift ? 9.5 : 2.2);
      car.nose += spin * dt;
      car.spun += spin * dt;
      if (car.side) endSlew(car, tell);
    } else {
      if (!car.side && input.drift && Math.abs(car.steer) > 0.25 && car.v > 70 && car.stun <= 0) {
        car.side = Math.sign(car.steer);
        car.slewFor = 0;
        tell('slew', car.side);
      } else if (car.side && (!input.drift || car.v < 55)) endSlew(car, tell);

      if (car.side) {
        car.slewFor += dt;
        const into = car.steer * car.side;
        const angle = car.side * (S.mid + into * (into > 0 ? S.wide - S.mid : S.mid - S.narrow));
        slip += wrap(angle - slip) * (1 - Math.exp(-6 * dt));
        // The engine points into the bend: the wider the angle, the harder it pulls round.
        const pull = S.slide * Math.sin(clamp(slip * 1.4, -Math.PI / 2, Math.PI / 2));
        car.dir += (pull / v) * dt;
        car.nose = car.dir + slip;
      } else {
        const most = S.grip / Math.max(v, 60);
        car.settleFor = Math.max(0, car.settleFor - dt);
        car.nose += car.steer * most * 1.08 * dt;
        slip = wrap(car.nose - car.dir);
        const bite = most * (car.settleFor > 0 ? 1.9 : 1);
        car.dir += clamp(slip * 9, -bite, bite) * dt;
        // Left alone, the nose falls in line with where the car is going. After a slew they meet halfway.
        slip = wrap(car.nose - car.dir);
        const line = Math.abs(car.steer) < 0.1 || Math.abs(slip) > 0.3 ? 3.2 : 0.6;
        car.nose -= slip * (1 - Math.exp(-line * dt));
      }
    }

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
      car.v -= 15 * Math.sin(slip) ** 2 * Math.min(1, car.v / S.top) * dt;
      if (input.brake) car.v -= S.brake * input.brake * dt;
      if (gas < 0.05) car.v -= 10 * dt;
      car.v -= S.gravity * road.f[1] * dt;
      if (car.side) {
        const wide = Math.min(1.35, Math.abs(slip) / S.mid);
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
          if (car.side) endSlew(car, tell);
          tell('slam', hit);
        } else if (!car.scraping) tell('scrape', hit);
        if (hit > 0) car.dir = -wall * Math.min(0.09, (hit * 0.25) / Math.max(60, car.v));
        const out = wrap(car.nose) * wall;
        if (!car.side && out > -0.02) car.nose = -wall * 0.02;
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

  function endSlew(car, tell) {
    const long = car.slewFor;
    car.side = 0;
    car.settleFor = 0.45;
    tell('slewEnd', long);
  }

  function land(car, tell) {
    const turns = Math.round(Math.abs(car.spun) / (Math.PI * 2));
    const slip = Math.abs(wrap(car.nose - car.dir));
    const clean = slip < 60 * DEG;
    car.air = false;
    car.h = 0;
    const hard = -car.vh;
    car.vh = 0;
    car.settleFor = 0.45;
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
    Object.assign(car, { x: clamp(car.x, -8, 8), h: 0, vh: 0, v: 130, dir: 0, nose: 0, steer: 0, air: false, down: 0, stun: 0, kick: 0, spun: 0 });
    tell('back');
  }

  Object.assign(FS, { SPEC, MACH, makeCar, step });
})();
