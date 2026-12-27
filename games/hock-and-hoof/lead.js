// Hock and Hoof: leading a young horse past things that frighten it. She walks beside it with a rope, any way she likes.
// No page code, so it also runs in Node. Needs ring.js, and a HorseMoves for the horse, which must be stepped after this.
//
//   const s = HockAndHoof.leading(horse, { trust, bold, led, seed }, { seed, tall });
//   s.step(dt, { walk, steer, hand });  // walk: on. steer: 1 left, -1 right. hand: a hand on its neck
//   s.things     // [{ id, name, how, x, z, turn, known, done }]: known 0 to 1, how used to it the horse is
//   s.fear, s.minds, s.wind, s.pull     // 0 to 1; the thing it minds most; how hard it blows; how tight the rope is
//   s.you        // where she is: { x, z }
//   s.news       // wind, plants, off, met { thing }, called
//   s.over, s.quality(), s.met
//
// How it works. A young horse wants to be a certain way off a thing it does not know. At the edge of that it looks, and
// what it can look at in peace it gets used to, so the distance shrinks: a few steps, wait, a few steps more. Too close too
// soon and it plants its feet; pull at it then and it jumps away, which costs a little of what was won. A hand on its neck
// steadies it, a stroke at a time, and only while there is something left to steady. When the wind gets up, things flap.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // how: 'touch' is walked up to until it can be sniffed, 'through' is walked over or under. half: half its size, along and
  // across the way through. r: how thick it is. flaps: what the wind does to it. scare: how bad it is.
  const KINDS = {
    sheet: { name: 'the flapping sheet', how: 'touch', half: [0, 1.25], r: 0.12, flaps: 1, scare: 1 },
    umbrella: { name: 'the umbrella', how: 'touch', half: [0, 0], r: 0.6, flaps: 0.6, scare: 0.8 },
    scarecrow: { name: 'the scarecrow', how: 'touch', half: [0, 0], r: 0.3, flaps: 0.45, scare: 0.75 },
    puddle: { name: 'the puddle', how: 'through', half: [1.5, 1.7], r: 0, flaps: 0, scare: 0.7 },
    bridge: { name: 'the wooden bridge', how: 'through', half: [1.4, 0.95], r: 0, flaps: 0, scare: 0.8 },
    flags: { name: 'the flags', how: 'through', half: [0.4, 1.75], r: 0, flaps: 0.9, scare: 0.9 },
  };
  const TIME = 200; // seconds until it is time to go in
  const WALK = 1.35;
  const PLANTS = 0.62; // how worried it is when it will not go nearer,
  const OFF = 0.9; // and when it goes
  const FIELD = { x: 26, z: 11.5 }; // it stays this far from the middle of the ring
  const START = { x: -24.5, z: 1.5, h: 0 };
  /** How many things are put out for a horse that has been led out this much, 0 to 1. */
  const thingsFor = (led = 0) => 3 + Math.round(3 * clamp(led));

  /** A place as the thing sees it: along the way through it, and across. */
  const local = (t, x, z) => {
    const [dx, dz] = [x - t.x, z - t.z];
    const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
    return [dx * c - dz * s, dx * s + dz * c];
  };
  /** How far a place is from a thing: 0 on it. */
  const gapTo = (t, x, z) => {
    const [a, b] = local(t, x, z);
    return Math.max(0, Math.hypot(Math.max(0, Math.abs(a) - t.half[0]), Math.max(0, Math.abs(b) - t.half[1])) - t.r);
  };
  /** What cannot be walked through: places with a thickness. */
  const solids = (t) => {
    const at = (a, b, r) => {
      const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
      return { x: t.x + a * c + b * s, z: t.z - a * s + b * c, r };
    };
    if (t.id === 'sheet') return [-1.25, -0.6, 0, 0.6, 1.25].map((b) => at(0, b, 0.2));
    if (t.id === 'flags') return [at(0, -1.75, 0.08), at(0, 1.75, 0.08)];
    return t.how === 'touch' ? [at(0, 0, t.r)] : [];
  };
  /** The things for today, spread over the ring with room to walk round each. */
  function layOut(count, seed) {
    const rnd = H.dice(seed * 17 + 11);
    const ids = Object.keys(KINDS);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    // some of each sort, whatever was drawn
    const pick = ids.slice(0, count);
    for (const how of ['touch', 'through']) if (!pick.some((id) => KINDS[id].how === how)) pick[count - 1] = ids.find((id) => KINDS[id].how === how);
    const out = [];
    for (let room = 9; out.length < count; room *= 0.995) {
      const [x, z] = [(rnd() * 2 - 1) * 20, (rnd() * 2 - 1) * 7.5];
      if (Math.hypot(x - START.x, z - START.z) < 9 || out.some((t) => Math.hypot(t.x - x, t.z - z) < room)) continue;
      const id = pick[out.length];
      out.push({ id, ...KINDS[id], x, z, turn: (rnd() - 0.5) * 1.3, known: 0, done: false, near: 0 });
    }
    return out;
  }

  H.leading = function (horse, { trust = 0.4, bold = 0.5, led = 0 } = {}, { seed = 1, tall = 1 } = {}) {
    const rnd = H.dice(seed * 23 + 7);
    const things = layOut(thingsFor(led), seed);
    for (const t of things) t.known = 0.3 * led;
    const size = lerp(7, 3.4, clamp(0.5 * trust + 0.5 * bold));
    const BESIDE = [0.34 * tall, -0.86]; // she walks at its shoulder, on its left
    const me = {
      things, fear: 0, minds: null, wind: 0, pull: 0, calm: 0, you: { x: 0, z: 0 }, news: [], time: 0, spooks: 0, plants: 0, worry: 0, met: 0,
      doing: 'stand', sniffs: null, round: false, // round: it is stepping round something by itself
      over: false, speed: 0,
    };
    const place = (along, side) => {
      const { x, z, heading } = horse.at;
      const [c, s] = [Math.cos(heading), Math.sin(heading)];
      return [x + along * c + side * s, z - along * s + side * c];
    };
    let beside = [...BESIDE];
    [me.you.x, me.you.z] = place(...beside);
    let gust = { t: 0, next: 10 + rnd() * 6 };
    let run = 0;
    let way = 0;
    let done = 0;
    let planted = 0;
    const stroke = { t: 0, off: 9 };
    let round = { way: 0, t: 0 };
    const tell = (kind, more) => me.news.push({ kind, ...more });
    const NOSE = 1.22 * tall;
    const inside = (x, z, by = 0) => Math.abs(x) < FIELD.x - by && Math.abs(z) < FIELD.z - by;
    const walls = things.flatMap(solids);
    /** Whether a step on goes into something solid: 0, or 1 if that is on its right and -1 if it is on its left. */
    const blocked = () => {
      for (const o of walls) for (const a of [NOSE * 0.9, 0.55 * tall, -0.5 * tall]) {
        const [px, pz] = place(a, 0);
        const [qx, qz] = place(a + 0.1, 0);
        const d = Math.hypot(px - o.x, pz - o.z);
        if (d > o.r + 0.32 || Math.hypot(qx - o.x, qz - o.z) >= d) continue;
        return H.near(Math.atan2(-(o.z - horse.at.z), o.x - horse.at.x) - horse.at.heading) > 0 ? -1 : 1;
      }
      return 0;
    };
    me.place = place;

    me.step = (dt, { walk = 0, steer = 0, hand = false } = {}) => {
      if (me.over) return;
      me.time += dt;
      if (done) {
        walk = steer = 0;
        if ((done += dt) > 1.7) me.over = true;
      } else if (me.time > TIME) {
        tell('called');
        done = 0.001;
      }
      const { ask } = horse;
      Object.assign(ask, { speed: 0, turn: 0, graze: false, rest: false, look: 0, gait: null });
      const nose = place(NOSE, 0);
      const still = horse.speed < 0.25;

      // ---------------------------------------------------------------- the wind: a second's warning, then a gust
      gust.t += dt;
      const g = gust.t - gust.next;
      if (g > 0 && g - dt <= 0) tell('wind');
      me.wind = g < 0 ? 0 : g < 1.1 ? 0.3 * (g / 1.1) : g < 2.9 ? 1 : clamp(1 - (g - 2.9) / 0.7);
      if (g > 3.6) gust = { t: 0, next: 7 + rnd() * 7 };

      // ---------------------------------------------------------------- what it makes of everything
      // a stroke does it good for a few seconds. Then she has to take her hand away and begin again
      if (hand && still && run <= 0) (stroke.t += dt), (stroke.off = 0);
      else if ((stroke.off += dt) > 0.35) stroke.t = 0;
      me.calm = stroke.off ? Math.max(0, me.calm - dt / 0.5) : clamp(stroke.t / 0.45) * clamp(1 - (stroke.t - 2.6) / 1.2);
      let want = 0;
      me.minds = null;
      let raw = 0;
      let bearing = 0;
      for (const t of things) {
        const d = Math.min(gapTo(t, ...nose), gapTo(t, ...place(0, 0)) + 0.3);
        t.gap = d;
        if (t.done) continue;
        const bubble = size * (0.65 + 0.5 * t.scare) * (1 - t.known);
        const b = H.near(Math.atan2(-(t.z - horse.at.z), t.x - horse.at.x) - horse.at.heading);
        let w = clamp((bubble - d) / 1.7) * 0.92;
        const plain = w;
        if (Math.abs(b) > 1.9 && !still) w *= 0.6; // leaving it behind
        const blow = me.wind > 0.4 ? me.wind : 0;
        w += t.flaps * 0.5 * blow * (1 - 0.75 * t.known) * clamp((bubble + 3 - d) / 3);
        if (w > want) [want, me.minds, raw, bearing] = [w, t, plain, b];
      }
      const t = me.minds;
      // she goes on, and it will not
      const ahead = Math.abs(bearing) < 1.5;
      const wont = !!t && me.fear > PLANTS && ahead && walk > 0 && run <= 0;
      me.pull = clamp(me.pull + (wont ? dt / 0.8 : -dt / 0.4));
      if (wont && !planted) {
        me.plants++;
        tell('plants', { thing: t });
      }
      planted = wont ? 1.2 : Math.max(0, planted - dt);
      want += 0.34 * me.pull * (t ? 1 : 0);
      // steadied in time it comes down; past that it hardly notices
      want *= 1 - 0.5 * me.calm * (me.fear < 0.78 ? 1 : 0.3);
      if (done) want = 0;
      want = clamp(want);
      me.fear += (want - me.fear) * (1 - Math.exp(-dt * (want > me.fear ? 2 : 0.8 + 1.1 * me.calm)));
      if (me.fear > 0.66) me.worry += dt;
      // looked at in peace, a thing gets smaller
      if (t && me.fear < 0.86 && run <= 0 && Math.abs(bearing) < 1.9) t.known = clamp(t.known + dt * (0.1 + 0.05 * bold) * clamp((raw - 0.05) / 0.14) * (1 + me.calm) * (still ? 1 : 0.6), 0, 0.92);

      if (me.fear > OFF && run <= 0) {
        me.spooks++;
        run = 1.35;
        me.fear = 0.6;
        if (t) t.known = Math.max(0, t.known - 0.05);
        const side = bearing > 0 ? -1 : 1;
        way = horse.at.heading + side * (2 + rnd() * 0.5);
        tell('off', { thing: t });
      }

      // ---------------------------------------------------------------- where it goes
      const home = Math.atan2(horse.at.z, -horse.at.x);
      const heads = place(NOSE + 0.7, 0);
      const out = !inside(...heads) && Math.abs(H.near(home - horse.at.heading)) > 0.9;
      if (run > 0) {
        run -= dt;
        me.doing = 'off';
        if (out) way = home;
        ask.speed = run > 0.35 ? 3.1 : 1;
        ask.turn = clamp(H.near(way - horse.at.heading) * 3, -2.2, 2.2);
        if (blocked()) ask.speed = 0;
      } else {
        const slow = lerp(1, 0.5, clamp((me.fear - 0.3) / 0.3));
        me.doing = wont ? 'plants' : walk > 0 ? 'walk' : 'stand';
        ask.speed = walk > 0 && !wont ? WALK * slow : 0;
        ask.turn = steer * (ask.speed ? 0.72 : 0.95);
        if (out && walk > 0) {
          // round by itself before the fence
          const q = H.near(home - horse.at.heading);
          if (!steer) ask.turn = Math.sign(q) * 0.85;
          if (!inside(...heads, -0.8)) ask.speed = 0;
        }
        const wall = ask.speed && blocked();
        if (wall) round = { way: round.t > 0 ? round.way : wall, t: 1.1 }; // one way until it is clear, whatever is on the other side
        if (ask.speed && round.t > 0) {
          // round it: turned away until it is clear, then past it
          if (wall) ask.speed = 0;
          else round.t -= dt;
          ask.turn = round.way * (wall ? 0.95 : 0.1);
        } else round.t = 0;
        me.round = round.t > 0;
        if (t && !walk && ahead) ask.look = clamp(bearing * 57.3, -46, 46) * clamp(me.fear * 3);
      }

      // ---------------------------------------------------------------- met
      me.sniffs = null;
      for (const q of things) {
        if (q.done || run > 0) continue;
        let ok = false;
        if (q.how === 'touch') {
          const b = H.near(Math.atan2(-(q.z - horse.at.z), q.x - horse.at.x) - horse.at.heading);
          if (q.gap < 1.05 && me.fear < 0.5 && still && Math.abs(b) < 0.8 + (q.half[1] ? 0.5 : 0)) {
            q.near += dt;
            me.sniffs = q;
            ask.look = clamp(b * 57.3, -40, 40);
          } else q.near = Math.max(0, q.near - dt);
          ok = q.near > 1.2;
        } else {
          const [a, b] = local(q, horse.at.x, horse.at.z);
          ok = Math.abs(a) < 0.4 && Math.abs(b) < q.half[1] - 0.1;
        }
        if (!ok) continue;
        q.done = true;
        q.known = 1;
        me.met++;
        me.fear *= 0.6;
        tell('met', { thing: q });
        if (me.met === things.length) done = 0.001;
      }

      // ---------------------------------------------------------------- she walks at its shoulder, or on to the end of the rope
      const to = me.pull > 0.05 ? [1.75 * tall, -1] : BESIDE;
      const k = 1 - Math.exp(-dt * (me.pull > 0.05 ? 2 : 3.2));
      beside = beside.map((v, i) => lerp(v, to[i], k));
      const [x, z] = place(...beside);
      // she cannot be thrown about: at most a run
      const [dx, dz] = [x - me.you.x, z - me.you.z];
      const far = Math.hypot(dx, dz);
      const most = 3.6 * dt;
      const by = far > most ? most / far : 1;
      me.speed = lerp(me.speed, (far * by) / dt, 0.2);
      me.you.x += dx * by;
      me.you.z += dz * by;
    };
    /** How well it went: how much it has met, and how calmly. */
    me.quality = () => {
      const upset = 0.09 * me.spooks + 0.025 * Math.max(0, me.plants - 1) + 0.015 * Math.max(0, me.worry - 4);
      return me.met === things.length ? clamp(1.02 - upset, 0.6, 1) : clamp(0.1 + 0.75 * (me.met / things.length) - 0.5 * upset, 0.05, 0.85);
    };
    return me;
  };

  H.Leading = { KINDS, TIME, FIELD, START, PLANTS, OFF, thingsFor, layOut, local, gapTo, solids };
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
