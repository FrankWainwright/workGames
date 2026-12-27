// Hock and Hoof: knots in a mane and a tail, and combing them out. No page code, so it also runs in Node. Needs ring.js
// first (for dice).
//
//   const c = HockAndHoof.combing({ tangle }, { seed });   // tangle: 0 none, 1 a hedge
//   c.start(lock, t);  c.pull(t, dt);  c.let();            // the comb goes in at t (0 at the roots, 1 at the tips), and down
//   c.step(dt)                                             // time passes
//   c.news, c.locks, c.strain, c.mood, c.finished(), c.quality(), c.left()
//
// How it works on a real horse, and here: a comb that meets a knot stops, and the hand goes on. The more it pulls, the
// faster the knot gives, until it hurts. A knot with others under it hardly gives at all, because the hair has nowhere to
// go. So the way through is from the tips up: the lowest knot first, in short strokes, pulling firmly but not too hard.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // the locks, in the order they grow: eight along the neck from the withers up, one between the ears, five in the tail
  const LOCKS = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `mane${i}`, part: 'mane', n: i })),
    { id: 'forelock', part: 'mane', n: 8 },
    ...Array.from({ length: 5 }, (_, i) => ({ id: `tail${i}`, part: 'tail', n: i })),
  ];
  const WHAT = ['burr', 'hay', 'knot']; // what sits in the middle of it
  const GIVE = 0.2; // how far past a knot the hand may be, as a share of the lock, before it hurts
  const JAM = 1.3; // how much less that is for each knot below
  const FULL = 24; // knots in a hedge
  const TUGS = 0.045; // what each tug costs

  /** The knots of a mane and tail this tangled: a list for each lock, the lowest last. */
  function knotsOf(tangle, seed) {
    const rnd = H.dice(seed * 11 + 5);
    const all = LOCKS.map(() => []);
    const n = Math.round(clamp(tangle) * FULL);
    for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
      const k = Math.floor(rnd() * LOCKS.length);
      const most = LOCKS[k].part === 'tail' ? 4 : LOCKS[k].id === 'forelock' ? 1 : 3;
      const at = lerp(0.26, 0.9, rnd());
      if (all[k].length >= most || all[k].some((q) => Math.abs(q.at - at) < 0.16)) continue;
      all[k].push({ at, size: lerp(0.55, 1, rnd()), what: WHAT[Math.floor(rnd() * WHAT.length)] });
      i++;
    }
    for (const list of all) {
      list.sort((a, b) => a.at - b.at);
      for (const q of list) q.was = q.size;
    }
    return all;
  }

  H.combing = function ({ tangle = 0.5 }, { seed = 1 } = {}) {
    const knots = knotsOf(tangle, seed);
    const me = {
      locks: LOCKS.map((l, i) => ({ ...l, i, knots: knots[i], smooth: 0 })),
      time: 0, mood: 0.1, strain: 0, tugs: 0, away: 0, news: [],
      hold: null, // the lock in hand: { lock, at: where the comb is, from: where it went in, hand, knot: what stops it }
    };
    const total = knots.flat().length;
    const free = () => me.locks.flatMap((l) => l.knots).filter((q) => q.size <= 0).length;
    me.total = total;
    me.freed = free;
    me.done = (l) => l.smooth >= 1 && l.knots.every((q) => q.size <= 0);
    me.finished = () => me.locks.every(me.done);
    /** The knot to go for in a lock: the lowest there is. */
    me.lowest = (l) => [...l.knots].reverse().find((q) => q.size > 0) || null;

    me.start = (lock, t) => {
      if (me.away) return false;
      me.hold = { lock, at: clamp(t), from: clamp(t), hand: clamp(t), knot: null };
      me.strain = 0;
      return true;
    };
    me.let = () => {
      me.hold = null;
      me.strain = 0;
    };
    /** The hand is at t now. It combs on the way down; on the way up it only lifts the comb. */
    me.pull = (t, dt) => {
      const h = me.hold;
      if (!h) return;
      const to = clamp(t, 0, 1.6);
      if (to < h.at) {
        h.at = h.from = h.hand = clamp(to);
        h.knot = null;
        me.strain = 0;
        return;
      }
      h.hand = to;
      const { lock } = h;
      const next = lock.knots.find((q) => q.size > 0 && q.at >= h.at - 0.004);
      if (next && to >= next.at) {
        // stopped: how hard it pulls, and what that does
        h.at = next.at;
        h.knot = next;
        const under = lock.knots.filter((q) => q.size > 0 && q.at > next.at).length;
        const load = 1 + 0.5 * clamp((next.at - h.from) / 0.6); // hair combed into it on the way down
        me.strain = ((to - next.at) / GIVE) * (1 + JAM * under) * load;
        if (me.strain >= 1) return ouch(next);
        next.size -= (dt * me.strain * 1.25) / (1 + under * 2.6);
        if (next.size <= 0) {
          next.size = 0;
          h.knot = null;
          me.mood = clamp(me.mood + 0.05, -1, 1);
          me.news.push({ kind: 'free', lock, knot: next });
          // the hand is ahead of the comb: it goes on from here and not with a jerk
          h.hand = h.at;
          h.slack = (h.slack || 0) + (to - h.at);
        }
        return;
      }
      h.knot = null;
      me.strain = 0;
      const went = Math.min(1, to) - h.at;
      h.at = Math.min(1, to);
      if (lock.smooth < 1 && lock.knots.every((q) => q.size <= 0)) {
        lock.smooth = Math.min(1, lock.smooth + went * 0.8);
        if (lock.smooth >= 1) {
          me.mood = clamp(me.mood + 0.09, -1, 1);
          me.news.push({ kind: 'smooth', lock });
        }
      }
    };
    /** How far the hand had run ahead when a knot gave: the page takes it off, so that nothing jumps. */
    me.slack = () => {
      const s = (me.hold && me.hold.slack) || 0;
      if (me.hold) me.hold.slack = 0;
      return s;
    };
    function ouch(knot) {
      const { lock } = me.hold;
      me.tugs++;
      me.mood = clamp(me.mood - 0.32, -1, 1);
      const under = lock.knots.some((q) => q.size > 0 && q.at > knot.at);
      me.news.push({ kind: 'tug', lock, knot, under });
      me.let();
      if (me.mood < -0.62) {
        // that is enough for a moment
        me.away = 2.2;
        me.news.push({ kind: 'away' });
      }
    }
    me.step = (dt) => {
      me.time += dt;
      if (me.away && (me.away -= dt) <= 0) {
        me.away = 0;
        me.mood = Math.max(me.mood, -0.2);
      }
      me.mood += (0.1 - me.mood) * (1 - Math.exp(-dt * 0.06));
    };
    /** How tangled it is now, 0 to 1. */
    me.left = () => clamp(me.locks.flatMap((l) => l.knots).reduce((a, q) => a + Math.max(0, q.size) / q.was, 0) / FULL);
    me.quality = () => clamp(0.55 * (me.locks.filter(me.done).length / me.locks.length) + 0.45 * (total ? free() / total : 1) - Math.min(0.35, me.tugs * TUGS));
    return me;
  };
  Object.assign(H.combing, { LOCKS, FULL });
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
