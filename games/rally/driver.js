// Rally: the driver's hands and feet. Turns keys (or a gamepad) into what a driver would do with a wheel and pedals.
// No page code, so it also runs in Node. The car itself never changes with these settings, only how it is asked.
//
//   const driver = Rally.makeDriver(car);
//   const controls = driver.step({ steer, throttle, brake, handbrake, analog });   // steer: 1 is left. Then car.step(controls)
//
// A key is either down or up, and a rally car driven like that spins at the first corner. So:
//
//   Steering  The wheel has a place of its own. While a key is down it turns that way, at the speed of a pair of hands, and
//             when the key is up it comes back by itself: quickly from full lock, slowly near the middle. A tap is a little
//             steering, a long press is a lot, and tapping holds it somewhere in between. Help makes three things of that:
//             a held key stops where the front tyres hold best, instead of going on to full lock; the wheel comes back to
//             where the car is going (caster, which is how a slide is caught) instead of to the middle; and it helps to
//             wind the wheel against a slide. It moves the wheel at the speed of hands too, never at once.
//             A gamepad's stick is a place already, so there the wheel simply goes where the stick points.
//             Full: with no key the wheels follow a slide, a small one by half, so it straightens itself.
//             Some: with no key they stay nearly straight, so the car goes on turning until the other key is pressed.
//             From then on the hands catch the slide, and see it through. A very wide slide they hold, so that it does
//             not become a spin.
//             Off: they never help, and a key held long enough goes to full lock at any speed.
//   Feet      With help on, the right foot eases off when the wheels spin far past their best, and the left foot when
//             they lock. Full keeps both near their best, Some lets them go a long way past it, Off is off. On loose
//             ground locked wheels stop the car sooner, so there the left foot lets them lock as long as it goes straight.
//   Gears     Automatic, or Q and E.
(() => {
  const Rally = (globalThis.Rally = globalThis.Rally || {});
  const { DT } = Rally;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  // spin, lock: how far past its best slip a wheel may go before the foot eases off.
  // The rest is steering. How much the front wheels turn to where the car is going, where 1 catches any slide: with no key
  // (caster; null is HANDS.follow), in a very wide slide (holds), and once the key against the slide is pressed (catches).
  // sense: how much the hands refuse to wind the wheel further into a slide. guide: how much faster the wheel gets there.
  // keys: what is different on the keys. Full leaves small slides and a part of a big one to the player there, or the car
  // runs on rails. edge: where a slide starts to count as wide, and is one, in best slip angles.
  const HELP = {
    full: { spin: 1.5, lock: 1.15, guide: 1, caster: 1, holds: 1, catches: 1, sense: 1, name: 'Full', keys: { caster: 0.5, edge: [0.6, 1.4], holds: 0.8 } },
    some: { spin: 3.5, lock: 2.2, guide: 0.5, caster: null, holds: 0.9, catches: 1, sense: 0.4, name: 'Some' },
    off: { spin: Infinity, lock: Infinity, guide: 0, caster: 0, holds: 0, catches: 0, sense: 0, name: 'Off' },
  };
  const HANDS = {
    reach: 1.15, // how far a held key turns the front tyres, where 1 is their best slip angle
    most: 1.3, // they never drag the front tyres further past their best than this many times it. Loose ground forgives more
    fast: 0.8, // the same at 130 km/h: nearly as much grip, and far less to undo afterwards
    turn: 0.9, // radians a second that a held key turns the front wheels, at town speed. Full lock is 0.6
    fine: 0.5, // the same at 130 km/h
    home: 0.4, // how fast they come back near the middle when the key is let go
    spring: 2.5, // and how much faster for every radian they are away from it, as the wheel of a moving car does
    over: 1.6, // through the middle to the other side, this many times as fast: that is pulling, not feeling
    guide: 1.5, // radians a second that steering help on Full adds, to get to where the tyres hold best
    slip: 1.6, // and this much more once a slide is caught: the wheel runs through the hands, or the car swings past
    lean: 0.5, // seconds a key is held until the tail is asked all the way out, in the presets that have a SPEC.tail
    rate: 2.6, // the fastest hands, with a gamepad
    swing: [1.8, 4.2], // turning this many times faster than the grip can hold, the hands stop adding to it
    jump: 0.3, // share of a small slide that they correct while the front is in the air
    settle: 0.35, // seconds after a landing until the hands are back at work
    follow: 0.12, // help on Some: how much the wheels turn into a slide by themselves. 0 never, 1 is the same as Full
    through: 0.9, // seconds that they go on catching a slide after the key against it is let go
    edge: [1.9, 3.4], // a slide this many times the best slip angle is wide: from here to here they start to hold it
    dig: 3, // braking straight on loose ground, a wheel may go this many times past its best slip: nearly locked, at 4 to 6
    true: [0.05, 0.1], // straight on: less than this sideways (radians), and turning slower than this (radians a second)
    wait: 0.3, // seconds of that before the foot lets them lock
    foresee: 0.2, // seconds ahead: the wheel is unwound before the tail has come back, or it swings past
  };

  // How fast the wheel turns on the keys (J in the game). The car and its times are the same with all of them. The
  // scripted driver is a little cleaner on Fast, but it never holds a key too long; for a person that may differ.
  const WHEELS = {
    slow: { name: 'Slow', about: 'finer taps, but turn in early', by: 0.7 },
    normal: { name: 'Normal', about: 'about half a second to the most the tyres can use', by: 1 },
    fast: { name: 'Fast', about: 'quicker into a corner, and easier to overdo', by: 1.5 },
  };

  function makeDriver(car, options = {}) {
    const me = { steering: 'full', feet: 'full', gears: 'auto', speed: 1, ...options, hand: 0, lean: 0, wheel: 0, travel: 0, gas: 0, stop: 0, easeGas: 0, easeStop: 0, wait: 0, reverse: false, still: 0, calm: 1, catching: 0, straight: 0 };
    const out = { steer: 0, throttle: 0, brake: 0, handbrake: 0, lean: 0 };
    const W = car.wheels;

    function reset() {
      Object.assign(me, { hand: 0, lean: 0, wheel: 0, travel: 0, gas: 0, stop: 0, easeGas: 0, easeStop: 0, wait: 0, reverse: false, still: 0, calm: 1, catching: 0, straight: 0 });
    }

    function step(raw, dt = DT) {
      const v = Math.abs(car.forward);
      const pace = Math.max(v, car.speed);
      // ---------------------------------------------------------------- steering
      const want = clamp(raw.steer || 0, -1, 1);
      // What the driver is asking for, not where the wheel is: that follows below.
      me.hand += raw.analog ? (want - me.hand) * Math.min(1, dt * 18) : clamp(want - me.hand, -6 * dt, 6 * dt);
      // Where the front wheels are being carried, seen from the car: positive is to the left.
      const across = -(car.vx * car.r[0] + car.vy * car.r[1] + car.vz * car.r[2]) + car.turning * car.spec.front;
      // How fast the nose swings away from the way the car is going.
      const flying = car.air > 0.04; // then only point the wheels where the car will land
      // A landing presses the tyres down many times harder than usual, and every turn of the wheel counts for as much more.
      // So the hands go quiet when the front leaves the ground, and come back once it has settled.
      me.calm = clamp(me.calm + (W[0].down || W[1].down ? dt / HANDS.settle : -dt / 0.06));
      const swing = flying ? 0 : (car.turning + (car.gLat * car.spec.gravity) / Math.max(pace, 5)) * me.calm;
      const help = HELP[me.steering];
      const best = Math.max(0.05, Math.atan((W[0].g.surface.ky + W[1].g.surface.ky) / 2)); // no surface is known before the first step
      // Steering against the slide: from there on the hands help to catch it, whatever they do when the keys are let go.
      // They see it through when the key is let go again, or the car would swing past to the other side. Steering into the
      // slide ends that at once.
      const away = -me.hand * Math.sign(car.slide);
      const against = smooth(0.03, 0.12, Math.abs(car.slide)) * clamp(away * 1.6);
      me.catching = Math.max(against, me.catching - (dt / HANDS.through) * (want && away < -0.2 ? 6 : 1));
      const loose = (!raw.analog && help.keys) || help;
      const edge = loose.edge || HANDS.edge;
      const free = loose.caster ?? HANDS.follow;
      const wide = lerp(free, Math.max(free, loose.holds), smooth(edge[0] * best, edge[1] * best, Math.abs(car.slide)));
      const follow = lerp(wide, Math.max(wide, help.catches), clamp(me.catching));
      const going = car.forward > 0.5 ? Math.atan2(across, car.forward) - HANDS.foresee * follow * swing : 0;
      me.travel += (going - me.travel) * Math.min(1, dt * 22);
      // Front wheels that already point where the car goes push nothing sideways as they land, and then the rear lands and
      // snaps the car round by itself. So over a jump the wheel is held nearly straight, unless the car is well sideways.
      // Without this, one run in ten over a row of jumps ended more than 25 degrees sideways; with it none did.
      const firm = lerp(lerp(HANDS.jump, 1, smooth(0.14, 0.35, Math.abs(me.travel))), 1, me.calm);
      const caster = follow * firm * smooth(2, 7, car.forward) * (1 - smooth(1.2, 1.7, Math.abs(me.travel)));
      const lock = car.spec.lock;
      const grip = Math.max(0.085, best * lerp(HANDS.reach, HANDS.fast, smooth(14, 36, pace)));
      let span;
      if (help.catches) span = lerp(lock, grip, smooth(3, 13, pace));
      else if (raw.analog) span = lerp(lock, Math.max(0.12, grip * 1.6), smooth(4, 26, pace)); // no help: only the lock shrinks with speed
      else span = lock; // and on the keys nothing does: how long the key is held is all there is
      // Where a stick points, or where a held key would end up: the angle at which the tyres hold best that way.
      let ask = (raw.analog ? me.hand : want) * span;
      const way = Math.sign(ask);
      // Nobody goes on winding the wheel into a slide that is already as big as it should get.
      if (help.sense) ask *= 1 - help.sense * 0.9 * smooth(0.35, 0.75, car.slide * way) * smooth(5, 9, pace);
      // Nor into one that already swings that way by itself: that is how a car starts to weave down a straight.
      const { mu } = W[0].g.surface;
      const hold = (mu * car.holds(mu, 0) * car.spec.gravity) / Math.max(pace, 5);
      if (help.sense) ask *= 1 - help.sense * 0.75 * smooth(HANDS.swing[0], HANDS.swing[1], (car.turning * way) / Math.max(hold, 0.1)) * smooth(7, 12, pace);
      if (help.catches) ask *= lerp(0.25, 1, flying ? 0 : me.calm);
      let target = me.travel * caster + ask;
      // At town speed there is lock to spare, and a held key would wind the front tyres on until they only scrape along:
      // on tarmac at 30 km/h they stood 21 degrees across the road, where 7 is their best.
      if (help.catches && ask && car.forward > 2) {
        const most = Math.atan2(across, car.forward) * way + best * lerp(HANDS.most, 2.2, smooth(0.88, 0.95, W[0].g.surface.slide));
        target = way * Math.min(way * target, Math.max(most, grip));
      }
      target = clamp(target, -lock, lock);
      // A stick is a place, so the wheel goes there. A key is a direction: while it is down the wheel turns, at the speed
      // of a pair of hands, and when it is up the wheel comes back by itself, slower. Help adds a little speed towards the
      // target, and stops the wheel there; it never puts it there at once, or the car would run on rails.
      let speed = HANDS.rate;
      if (!raw.analog) {
        const on = want * (target - me.wheel) > 0;
        const turn = lerp(HANDS.turn, HANDS.fine, smooth(8, 36, pace)) * (want * me.wheel < 0 ? HANDS.over : 1);
        const back = HANDS.home + HANDS.spring * Math.abs(target - me.wheel);
        // Winding on is left to the driver, but help joins in when they steer against a slide, and more when that is done.
        const run = help.catches ? HANDS.slip * clamp(me.catching) : 0;
        speed = (on ? turn : back) * me.speed + (on ? HANDS.guide * help.guide * against : HANDS.guide * help.guide + run);
      }
      me.wheel += clamp(target - me.wheel, -speed * dt, speed * dt);
      out.steer = me.wheel;
      // How far over the car should stand, for the presets that help with that: a tap asks for nothing, a held key for all.
      me.lean += clamp(want - me.lean, -dt / HANDS.lean, dt / HANDS.lean);
      out.lean = me.lean * Math.abs(me.lean);

      // ---------------------------------------------------------------- feet
      let gas = clamp(raw.throttle || 0);
      let stop = clamp(raw.brake || 0);
      if (me.gears === 'auto') {
        // Brake held at a standstill means reverse, and the pedals swap until the car goes forward again.
        me.still = car.speed < 0.7 ? me.still + dt : 0;
        if (!me.reverse && stop > 0.5 && gas < 0.1 && me.still > 0.25 && !car.hold) me.reverse = true;
        else if (me.reverse && gas > 0.5 && stop < 0.1 && car.forward > -1.2) me.reverse = false;
        if (me.reverse) [gas, stop] = [stop, gas];
      } else me.reverse = car.gear < 0;
      const feet = HELP[me.feet];
      if (feet.spin < Infinity) {
        let spin = 0;
        let lockUp = 0;
        for (let a = 0; a < 2; a++) {
          const L = W[a * 2];
          const R = W[a * 2 + 1];
          const dir = me.reverse ? -1 : 1;
          // In the air the feet go by the sound of it: wheels that stand still or race are no use for the landing.
          const slip = L.down || R.down ? (L.rhoX + R.rhoX) / 2 : v > 5 ? (((L.spin + R.spin) / 2) * car.spec.wheel - car.forward) / v / Math.max(L.g.surface.kx, 0.05) : 0;
          spin = Math.max(spin, dir * slip);
          if (!a || !car.brakes.tail) lockUp = Math.max(lockUp, -dir * slip); // rear wheels that are meant to drag may
        }
        // Slow wheels slip a great deal without it meaning anything.
        const slow = smooth(1, 5, pace);
        // Where a slide costs a lot of grip (ice, tarmac) a good foot is stricter.
        const turnIn = Math.sqrt(1 - 0.62 * me.hand * me.hand); // and grip used for turning is not there for driving
        const loose = smooth(0.74, 0.94, W[0].g.surface.slide);
        // Pulling away, a wheel has to turn a little faster than the road whatever the share comes to.
        const start = lerp(0.6, 2.4, loose) / Math.max(W[0].g.surface.kx, 0.05) / Math.max(v, 0.4);
        const most = Math.max(0.8, feet.spin * lerp(0.75, 1.1, loose) * turnIn, me.reverse ? 0 : start * turnIn);
        const tooFast = clamp((spin - most) / (most * 0.8)) * lerp(0.5, 1, slow);
        // A car that is already sideways needs its front tyres to come back, and sliding slows it down anyway.
        const sideways = help.sense * smooth(0.2, 0.6, Math.abs(car.slide)) * smooth(2, 5, pace);
        const { brakes } = car;
        // On loose ground a locked wheel pushes up a wedge and stops the car sooner than one that rolls. So there the foot
        // stays down, but only once the car has gone straight on for a moment: locked wheels neither steer nor bring back
        // the tail, and they need time to turn again. Any steering, or a corner, and they roll.
        const bend = Math.max(Math.abs(me.hand) / 0.15, Math.abs(car.slide) / HANDS.true[0], Math.abs(car.turning) / HANDS.true[1]);
        me.straight = bend > 1 ? 0 : Math.min(1, me.straight + dt / HANDS.wait);
        const digs = me.straight < 1 ? 0 : smooth(0.07, 0.09, W[0].g.surface.plough);
        const spare = lerp(feet.lock, Math.max(feet.lock, HANDS.dig), digs) * Math.sqrt(1 - brakes.turn * me.hand * me.hand) * (1 - brakes.slide * sideways);
        const tooSlow = brakes.locks ? 0 : clamp((lockUp - spare) / (spare * 0.7)) * smooth(1.5, 4, pace);
        me.easeGas += (tooFast - me.easeGas) * Math.min(1, dt * (tooFast > me.easeGas ? 16 : 7));
        me.easeStop += (tooSlow - me.easeStop) * Math.min(1, dt * (tooSlow > me.easeStop ? 26 : 12));
      } else me.easeGas = me.easeStop = 0;
      const up = raw.analog ? 20 : 7;
      me.gas += clamp(gas - me.gas, -11 * dt, up * dt);
      me.stop += clamp(stop - me.stop, -14 * dt, (raw.analog ? 20 : 8) * car.brakes.pedal * dt);
      out.throttle = me.gas * (1 - 0.9 * me.easeGas);
      out.brake = me.stop * (1 - 0.92 * me.easeStop);
      out.handbrake = clamp(raw.handbrake || 0);

      // ---------------------------------------------------------------- gears
      me.wait = Math.max(0, me.wait - dt);
      if (me.gears === 'auto' && !car.shifting && me.wait <= 0 && !car.hold && car.air < 0.05) auto();
      return out;
    }

    function auto() {
      const g = car.gearTo;
      if (me.reverse) {
        if (g !== -1) car.shift(-1);
        return;
      }
      if (g < 1) {
        car.shift(1);
        return;
      }
      const road = car.rpmIn(g); // what the engine would turn at without wheelspin
      const top = car.spec.gears.length - 2;
      if (g < top && car.rpm > 6500 && me.gas > 0.2 && (road > 5000 || (car.rpm > 7000 && road > 3600))) {
        car.shift(g + 1);
        me.wait = 0.3;
      } else if (g > 1) {
        // Down when the lower gear would pull harder, sooner when braking so that it is ready for the corner.
        // By how fast the car goes, not only its nose: nobody takes first in the middle of a slide.
        const low = car.rpmIn(g - 1) * Math.max(1, car.speed / Math.max(1, Math.abs(car.forward)));
        const at = me.stop > 0.2 ? 5900 : me.gas > 0.5 ? 5200 : 4300;
        if (low < at && car.rpm < 6000) {
          car.shift(g - 1);
          me.wait = me.stop > 0.2 ? 0.12 : 0.35;
        }
      }
    }

    return Object.assign(me, { step, reset, out });
  }

  Object.assign(Rally, { makeDriver, HELP, HANDS, WHEELS });
})();
