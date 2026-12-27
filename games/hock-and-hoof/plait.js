// Hock and Hoof: plaiting a mane for a show. No page code, so it also runs in Node. Needs ring.js first (for dice).
//
//   const s = HockAndHoof.plaiting({ seed });
//   s.pull(-1 or 1)       // take the strand on the left or the right, and pull it over the middle one: hold it…
//   s.let()               // …and let go when it is as tight as the last one
//   s.step(dt)            // time passes: the longer it is held, the tighter
//   s.news, s.plaits, s.at, s.side(), s.tight, s.aim(), s.quality(), s.done
//
// Nine plaits, one for each part of the mane, each of six crossings that take turns: right over middle, left over middle.
// How tight does not matter much. That they are all alike does: a plait is as good as its crossings are even. The wrong
// strand undoes the last crossing. Now and then the horse tosses its head, after a warning from its ears, and whatever is
// being pulled just then gets pulled hard.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const MANY = 9;
  const ROWS = 6;
  const OVER = 0.2; // seconds until a strand has crossed; only then does it get tighter
  const FULL = 1.15; // seconds from there until it is as tight as it goes, at the top of a plait
  const LOOSE = 0.12; // less than this and it falls out again
  const FINE = 0.07; // this near to the others is even
  const ROLL = 0.75; // seconds to finish a plait and roll it up

  function plaiting({ seed = 1 } = {}) {
    const rnd = H.dice(seed * 23 + 5);
    const me = {
      plaits: Array.from({ length: MANY }, (_, n) => ({ n, rows: [], done: false, roll: 0, good: 0 })),
      at: 0, held: 0, time: 0, tight: 0, over: 0, rolling: 0, mood: 0.2, warn: 0, toss: 0, tugs: 0, slips: 0, news: [], done: false,
    };
    let wait = lerp(7, 12, rnd());
    Object.defineProperty(me, 'now', { get: () => me.plaits[Math.min(me.at, MANY - 1)] });
    /** Which strand is next: 1 the right one, -1 the left. */
    me.side = () => (me.now.rows.length % 2 ? -1 : 1);
    /** How tight the next one should be to match, or null when anything goes. */
    me.aim = () => {
      const { rows } = me.now;
      if (rows.length) return rows.reduce((a, b) => a + b, 0) / rows.length;
      const last = me.plaits[me.at - 1];
      return last && last.rows.length ? last.rows.reduce((a, b) => a + b, 0) / last.rows.length : null;
    };
    // the hair gets thinner towards the end, and then it takes less time
    const rate = () => lerp(1, 1.45, me.now.rows.length / (ROWS - 1)) / FULL;
    me.pull = (side) => {
      if (me.done || me.rolling || me.held) return false;
      if (side !== me.side()) {
        me.slips++;
        const gone = me.now.rows.pop();
        me.news.push({ kind: 'wrong', undone: gone !== undefined });
        return false;
      }
      me.held = side;
      me.over = me.tight = 0;
      return true;
    };
    const cross = (tight) => {
      const { now } = me;
      const aim = me.aim();
      const off = aim === null ? 0 : tight - aim;
      now.rows.push(tight);
      me.held = 0;
      me.over = 0;
      me.news.push({ kind: 'cross', off, tight, first: now.rows.length === 1, even: Math.abs(off) <= FINE });
      if (now.rows.length >= ROWS) {
        now.good = worth(now);
        now.done = true;
        me.rolling = 0.001;
        me.news.push({ kind: 'plait', good: now.good, n: me.at });
      }
      me.tight = 0;
    };
    me.let = () => {
      if (!me.held) return;
      if (me.over < 1 || me.tight < LOOSE) {
        me.held = me.over = me.tight = 0;
        me.news.push({ kind: 'loose' });
        return;
      }
      cross(me.tight);
    };
    /** How good one plait is, 0 to 1: how alike its crossings are. */
    const worth = (p) => {
      if (!p.rows.length) return 0;
      const mean = p.rows.reduce((a, b) => a + b, 0) / p.rows.length;
      const out = p.rows.reduce((a, b) => a + Math.max(0, Math.abs(b - mean) - FINE * 0.7), 0) / p.rows.length;
      // very loose ones come out, very tight ones pull at the skin
      return clamp(1 - out * 6) * (mean < 0.3 ? lerp(0.6, 1, mean / 0.3) : mean > 0.9 ? 0.85 : 1);
    };
    me.worth = worth;
    me.step = (dt) => {
      me.time += dt;
      me.mood = lerp(me.mood, 0.25, 1 - Math.exp(-dt * 0.35));
      if (me.rolling) {
        me.rolling += dt / ROLL;
        me.now.roll = clamp(me.rolling);
        if (me.rolling >= 1) {
          me.now.roll = 1;
          me.rolling = 0;
          me.at++;
          if (me.at >= MANY) me.done = true;
        }
        return;
      }
      if (me.done) return;
      if (me.toss > 0) me.toss = Math.max(0, me.toss - dt);
      else if (me.warn > 0) {
        me.warn -= dt;
        if (me.warn <= 0) {
          me.warn = 0;
          me.toss = 0.6;
          if (me.held) {
            // a jerk on the strand in hand
            me.tugs++;
            me.mood = Math.max(-1, me.mood - 0.45);
            me.news.push({ kind: 'tug' });
            me.over = 1;
            cross(clamp(me.tight + 0.35));
          } else me.news.push({ kind: 'toss' });
          return;
        }
      } else if ((wait -= dt) < 0) {
        me.warn = 0.9;
        wait = lerp(9, 16, rnd());
        me.news.push({ kind: 'warn' });
      }
      if (me.held) {
        if (me.over < 1) me.over = Math.min(1, me.over + dt / OVER);
        else me.tight += dt * rate();
        if (me.tight >= 1) {
          me.tugs++;
          me.mood = Math.max(-1, me.mood - 0.3);
          me.news.push({ kind: 'hard' });
          cross(1);
        }
      }
    };
    me.count = () => me.plaits.filter((p) => p.done).length;
    /** Up to 1: nine even plaits. Those that were not made count as nothing. */
    me.quality = () => clamp(me.plaits.reduce((a, p) => a + (p.done ? p.good : 0), 0) / MANY - 0.012 * me.tugs);
    return me;
  }
  Object.assign(H, { plaiting, PLAIT: { MANY, ROWS, FINE, LOOSE } });
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
