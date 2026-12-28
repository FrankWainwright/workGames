// Full Slew: who the rivals are, and how each of them drives. No page code, so it also runs in Node. Load it before race.js.
//
//   FullSlew.DRIVERS                      { name, known, craft, way, rank, how, beat, says }: car id 1 is the first of them
//   FullSlew.think(car, race, dt)         what a rival asks of its car now; race.js calls it for every rival, every step
//   FullSlew.SHADOW                       the number of the car that follows you through a cup
//
// Everybody drives with `pilot` (race.js) and under the same physics. A way only bends that: it picks a place on the road
// (`mind.to`, `mind.force`, `mind.quick`), asks a little more or less of the engine (`mind.push`), or takes the keys for a moment.
//
// `mind.mood` is what a rival is up to and `mind.on` the car it is about, for whoever draws or writes about it. A new mood is
// told once: race.tell('mood', mood, car).
//   block: stands in your way   hunt: comes alongside to slam you   swing: does it   chase: sits on your tail
//   attack: wants past, now     show: turns in the air    nervous: feels you behind   crack: and makes a mistake
//
// Whatever they do to you can be seen coming and has an answer (`beat`), and they do it at most every `rest` seconds of their
// level (LEVELS in race.js). `slow` is how long they take to change their mind, `far` from how many metres the Hammer comes.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const { SPEC } = FS;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // rank: how strong, 0 is the best; `form` in race.js adds the day's luck, `steady` drivers have little of it.
  // The order never changes: it is the number of the car, and cups that are being played have it saved.
  const DRIVERS = [
    {
      name: 'Odette Voss', known: 'the Ace', craft: 'halcyon', way: 'ace', rank: 1, steady: true,
      how: 'The shortest line and no bad days. Would rather go round you than through you.',
      beat: 'Pure speed. Fill the boost in every bend and spend all of it.',
      says: { pass: ['Excuse me.', 'Tidy. Not tidy enough.'], passed: ['Good line. Again?', 'Enjoy it while it lasts.'], struck: ['Was that necessary?'], win: ['As planned.'] },
    },
    {
      name: 'Kip Hale', known: 'the Rocket', craft: 'castor', way: 'rocket', rank: 2.2,
      how: 'Flat out from the first metre. Boosts the moment there is anything to burn.',
      beat: 'Wait. The engine runs hot and fades from half distance.',
      says: { start: ['See you at the finish!'], pass: ['Full tank, no plan!'], passed: ['Running a bit hot…', 'I’ll be back. Probably.'], struck: ['Hey! Paint!'], win: ['Told you it would hold!'] },
    },
    {
      name: 'Zuri Tarn', known: 'the Shadow', craft: 'lamprey', way: 'shadow', rank: 1.5,
      how: 'Picks you, in every race of a cup. Sits in your wake, saves the boost, attacks on the last lap.',
      beat: 'Keep a full boost for the last lap, and cover the side where the name comes up.',
      says: { chase: ['Right behind you.', 'Don’t mind me.', 'After you.'], attack: ['My turn now.'], pass: ['Told you.'], passed: ['Good. I like it back here.'], struck: ['So you noticed me.'], win: ['Thanks for the tow.'] },
    },
    {
      name: 'Teodor Fink', known: 'the Showman', craft: 'mobula', way: 'showman', rank: 2.6,
      how: 'Two full turns over every leap, for the crowd and for the boost they fill.',
      beat: 'Do the same: a full turn over a leap fills your boost too.',
      says: { show: ['Count the turns!', 'This one is for you!'], pass: ['Did you see that?'], passed: ['Applause, please.'], struck: ['Not the tail!'], win: ['They came to see me.'] },
    },
    {
      name: 'Ines Quill', known: 'the Wall', craft: 'auroch', way: 'wall', rank: 2.5,
      how: 'Watches the mirror and moves in front of you. The heaviest car there is.',
      beat: 'Boost, and pull out early. On Hard, feint first: out to one side, then back across.',
      says: { block: ['Road closed.', 'Not this way.', 'Nor that way.'], pass: ['Your place is behind me.'], passed: ['Fine. Go.'], struck: ['I barely felt that.'], win: ['Nobody got past.'] },
    },
    {
      name: 'Juno Park', known: 'the Nerves', craft: 'narwhal', way: 'nerves', rank: 0.6,
      how: 'Very fast, as long as nobody is watching.',
      beat: 'Sit right behind for a second or two, and wait for the mistake.',
      says: { nervous: ['Too close, too close!', 'Stop staring at me.'], crack: ['No no no!', 'Where is the road?'], pass: ['Is it clear? It’s clear!'], passed: ['I knew it.'], struck: ['Why me?'], win: ['Wait. I won?'] },
    },
    {
      name: 'Bram Tull', known: 'the Hammer', craft: 'torc', way: 'hammer', rank: 3.2,
      how: 'Draws level, then darts across to put you in the rail. On the inside of a bend, the tail does it.',
      beat: 'Brake or boost the moment you see that car beside you. Or hit first: the Torc weighs next to nothing.',
      says: { hunt: ['Hold still.', 'Coming over.'], hit: ['Got you.', 'Lighter than you look.'], missed: ['Next time.'], pass: ['Move.'], passed: ['I’ll find you.'], struck: ['Ha! Do that again.'], win: ['Who’s left?'] },
    },
  ];

  /** Up to something new? Then say so, once. */
  function feel(c, mood, on = 0) {
    const { mind } = c;
    if (mind.mood === mood && mind.on === on) return;
    mind.mood = mood;
    mind.on = on;
    if (mood) c.race.tell('mood', mood, c.car);
  }
  const calm = (c) => feel(c, '');
  const put = (mind, x, force) => {
    mind.to = x;
    mind.force = force;
  };
  /** Somewhere in the next `t` seconds the road ends for a bit. */
  function leapSoon({ track, car }, t = 1.2) {
    for (let m = 0; m < car.v * t; m += 24) if (track.gap[Math.floor((((car.s + m) % track.length) + track.length) % track.length / track.step) % track.N]) return true;
    return false;
  }

  /** Round whoever is in the way. */
  function round({ car, race, mind, track }) {
    for (const other of race.cars) {
      const gap = other.s - car.s;
      const aside = other.x - car.x;
      if (other === car || other.air !== car.air || Math.abs(aside) > 7) continue;
      if (Math.abs(gap) < 8) put(mind, other.x - (Math.sign(aside) || 1) * 8, 0.8);
      else if (gap > 0 && gap < 60 && car.v > other.v + 1) put(mind, other.x > 0 ? other.x - 7 : other.x + 7, 0.8);
      else continue;
      if (Math.abs(mind.to) > track.half - 4) mind.to = other.x - Math.sign(other.x) * 7;
      return;
    }
  }

  const WAYS = {
    /** Goes round whoever is slower, and makes room for whoever is beside. */
    ace(c) {
      round(c);
      return c.drive();
    },

    /** All of it at once: the engine gives more at first and less from half way (`fade`). */
    rocket(c) {
      const { mind, race, car, track } = c;
      mind.push = fade(car.s / (race.laps * track.length));
      return c.drive();
    },

    /**
     * Yours. Keeps a little behind you, in your wake, whatever you do; in front of you it waits. On the last lap it comes
     * past, with all the boost it saved. `race.chase` is how many points you are ahead in the cup: then it comes sooner.
     */
    shadow(c) {
      const { me, car, mind, race, track } = c;
      if (!c.here || !Number.isFinite(race.laps)) {
        calm(c);
        return c.drive();
      }
      const gap = me.s - car.s;
      const left = race.laps * track.length - me.s;
      const lead = clamp((race.chase || 0) / 8, 0, 1);
      if (left < track.length * (0.45 + 0.35 * lead)) {
        mind.push = 0.994 + 0.014 * lead;
        mind.thrift = 0.3;
        if (gap > 0 && gap < 70) put(mind, me.x > 0 ? me.x - 7 : me.x + 7, 0.85); // out of the wake, on the open side
        if (gap < 150 && gap > -40) feel(c, 'attack');
        else calm(c);
        return c.drive();
      }
      // You boost, it falls back; then it has to come up again, or it would be nobody's shadow.
      mind.push = gap > 0 ? clamp(1 + (gap - 24) * 0.0012, 0.9, 1.08) : clamp(1 + gap * 0.0004, 0.9, 1);
      mind.thrift = gap > 70 ? 0.25 : 2;
      if (gap < 35) mind.burning = false;
      if (gap > 0 && gap < 70) put(mind, me.x, 0.85);
      else round(c);
      if (gap > 4 && gap < 60) feel(c, 'chase');
      else if (gap > 140 || gap < -15) calm(c);
      const out = c.drive();
      if (gap > 0 && gap < 13 && car.v > me.v - 1 && Math.abs(me.x - car.x) < 5) out.throttle = 0;
      return out;
    },

    /** Works out how long it will fly, and turns as often as that allows. */
    showman(c) {
      const { car, mind, track } = c;
      if (!car.air) {
        mind.turns = 0;
        if (mind.mood) calm(c);
        return c.drive();
      }
      if (car.airFor < 0.05 && !mind.turns) {
        const ghost = { ...car };
        for (let t = 0; t < 4 && ghost.air && ghost.down <= 0; t += 1 / 60) FS.step(ghost, track, { steer: 0, throttle: 1 }, 1 / 60);
        const long = ghost.down > 0 ? 0 : ghost.airFor;
        mind.turns = Math.min(2, Math.floor((long - 0.35) / 0.68)) || -1;
        mind.way = car.x > 0 ? -1 : 1;
        if (mind.turns > 0) feel(c, 'show');
      }
      // The key comes up a little early: the turn runs on for a moment.
      if (mind.turns > 0 && Math.abs(car.spun) < mind.turns * Math.PI * 2 - 0.45) return { steer: mind.way, spin: true, boost: false, throttle: 1, brake: 0 };
      return c.drive();
    },

    /** Goes where you are going, but makes up its mind only now and then: whoever turns back in between gets past. */
    wall(c) {
      const { me, car, mind, dt, L } = c;
      const gap = car.s - me.s;
      mind.wait = Math.max(0, (mind.wait || 0) - dt);
      // Not when you are nearly there: that would be a crash and no block.
      if (!c.here || me.air || car.air || gap < 5 || gap > 95 || me.v < car.v - 6 || leapSoon(c)) {
        if (gap < 0 || gap > 120 || !c.here) calm(c);
        mind.mark = null;
        return c.drive();
      }
      const to = clamp(me.x + me.v * Math.sin(me.dir) * 0.7, -11, 11); // not where you are, but where you are going
      if (gap > 12 && mind.wait <= 0 && (mind.mark === null || mind.mark === undefined || Math.abs(to - mind.mark) > 2.5)) {
        mind.mark = to;
        mind.wait = L.slow;
        feel(c, 'block');
      }
      if (mind.mark !== null && mind.mark !== undefined) put(mind, mind.mark, 1);
      mind.quick = 0.5;
      return c.drive();
    },

    /** Someone right behind it for a while, and it goes wrong. You count for more than the others. */
    nerves(c) {
      const { car, me, race, mind, dt, L } = c;
      mind.wait = Math.max(0, (mind.wait || 0) - dt);
      if (mind.oops > 0) {
        mind.oops -= dt;
        if (mind.oops <= 0) {
          mind.wait = L.rest;
          calm(c);
        }
        const out = c.drive();
        out.steer = mind.way;
        out.boost = false;
        out.throttle = 0;
        out.brake = 0.35;
        return out;
      }
      let fear = 0;
      if (!car.air && car.down <= 0 && mind.wait <= 0 && race.time > 5) {
        for (const other of race.cars) {
          const gap = car.s - other.s;
          if (other !== car && gap > 2 && gap < 42 && Math.abs(other.x - car.x) < 8) fear = Math.max(fear, other === me && c.here ? 1 : 0.12);
        }
      }
      mind.fear = clamp((mind.fear || 0) + (fear > 0 ? fear * dt : -dt * 0.3), 0, 3);
      if (fear === 1 && mind.fear > 0.4) feel(c, 'nervous');
      else if (!mind.fear) calm(c);
      if (mind.fear > 1.4 && !leapSoon(c)) {
        mind.fear = 0;
        mind.oops = 0.6;
        // Out of the bend; on a straight, to where there is room.
        const bend = c.track.bend(car.s, car.s + car.v * 0.5);
        mind.way = Math.abs(bend) > 0.0004 ? -Math.sign(bend) : car.x > 0 ? -1 : 1;
        feel(c, 'crack', fear === 1 ? 0 : -1);
      }
      return c.drive();
    },

    /**
     * Picks somebody close and draws level, a few metres to the side. Then, on a straight, it darts across into them; and at
     * a bend, if it is on the inside, it turns in first, so that the tail swings out into them (`tails` in race.js).
     */
    hammer(c) {
      const { car, me, race, mind, dt, L, track } = c;
      const bend = track.bend(car.s + 20, car.s + car.v * 0.6);
      const straight = Math.abs(bend) < 0.0009;
      const clear = !leapSoon(c, 1);
      mind.wait = Math.max(0, (mind.wait || 0) - dt);
      mind.thrift = 0.98; // it has a use for the boost
      if (c.here) mind.push = 1 + clamp((me.s - car.s) / 220, -0.6, 1) * 0.06; // and it does find you
      let h = mind.hunt;
      const drop = (wait) => {
        h = mind.hunt = null;
        mind.wait = wait;
        calm(c);
      };
      if (h && (car.air || car.down > 0 || h.at.air || h.at.down > 0 || h.at.done || h.for > 7 || Math.abs(h.at.s - car.s) > 90)) drop(L.rest * 0.3);
      if (!h && !car.air && car.down <= 0 && race.time > 6 && clear && mind.wait <= 0) {
        let best = null;
        const yours = c.here && Math.abs(me.s - car.s) < 160; // the others have to wait while you are about
        for (const other of race.cars) {
          const gap = other.s - car.s;
          if (yours && other !== me) continue;
          if (other === car || other.air || other.down > 0 || other.done || gap < -36 || gap > (other === me ? 75 : 40) || other.v > car.v + 45) continue;
          if (!best || Math.abs(gap) < best.cost) best = { cost: Math.abs(gap), other };
        }
        if (best) {
          h = mind.hunt = { at: best.other, side: Math.sign(car.x - best.other.x) || 1, for: 0, near: 0, go: 0, hits: car.hits };
          feel(c, 'hunt', best.other.id);
        }
      }
      if (!h) return c.drive();
      const b = h.at;
      h.for += dt;
      if (h.go > 0) {
        h.go -= dt;
        const out = c.drive();
        Object.assign(out, { steer: h.steer, boost: false, throttle: 1, brake: 0 });
        if (h.go <= 0 || car.hits > h.hits) {
          if (b === me && car.hits === h.hits) race.tell('mood', 'missed', car);
          drop(L.rest);
        }
        return out;
      }
      const ahead = b.s + 2 - car.s; // where it wants to be
      const aside = car.x - b.x;
      const reach = Math.abs(aside);
      if (Math.abs(ahead) < 12 && reach > 3) h.side = Math.sign(aside);
      // Into a bend it wants the inside, on a straight whichever side has the room.
      if (!straight && Math.abs(ahead) > 7) h.side = Math.sign(bend);
      if (Math.abs(b.x + h.side * L.far) > track.half - 2.6) h.side = -h.side;
      put(mind, b.x + b.v * Math.sin(b.dir) * 0.3 + h.side * (straight ? L.far : 5), straight ? 1 : 0.7);
      mind.push = 1.05;
      mind.thrift = ahead > 12 ? 0.12 : 2;
      if (ahead < 8) mind.burning = false;
      const out = c.drive();
      const faster = car.v - b.v - clamp(ahead * 1.7, -24, 40);
      if (faster > 0) {
        out.throttle = 0;
        out.boost = mind.burning = false;
      }
      if (faster > 3) out.brake = Math.max(out.brake, clamp(faster / 40, 0, 0.7));
      // Never without a warning: that long it has to have been after you.
      const level = Math.abs(ahead) < 5;
      h.near = level && reach > 3.8 && reach < 11 ? h.near + dt : 0;
      if (!clear || h.for < L.slow * 0.8 || h.near < 0.15) return out;
      if (straight && reach > 5.6 && reach < L.far + 2) Object.assign(h, { go: 0.55, steer: -Math.sign(aside) });
      else if (Math.abs(bend) > 0.0014 && bend * aside > 0 && reach < 6.6 && ahead < 3) Object.assign(h, { go: 0.8, steer: Math.sign(bend) });
      if (h.go > 0) feel(c, 'swing', b.id);
      return out;
    },
  };
  /** What the Rocket's engine gives, by how much of the race is done. */
  const fade = (done) => 1.028 - 0.055 * clamp((done - 0.2) / 0.5, 0, 1);

  function think(car, race, dt) {
    const mind = race.minds[car.id];
    const me = race.cars[0];
    const { track } = race;
    mind.push = 1;
    mind.to = mind.force = mind.quick = 0;
    mind.thrift = mind.saves;
    const c = {
      car, me, race, mind, dt, track, L: FS.LEVELS[race.level],
      here: race.time > 3 && !me.done && me.down <= 0,
      drive: () => FS.pilot(car, track, mind),
    };
    return car.done ? c.drive() : WAYS[DRIVERS[car.id - 1].way](c);
  }

  Object.assign(FS, { DRIVERS, WAYS, think, fade, SPARE: 'razorbill', SHADOW: 1 + DRIVERS.findIndex((d) => d.way === 'shadow') });
})();
