// Hock and Hoof: shoeing a foot. No page code, so it also runs in Node. Needs ring.js first (for dice).
//
//   const s = HockAndHoof.shoeing({ foot: 'fore' }, { seed });
//   s.stage                        // 'pick', 'trim', 'fit', 'nail', then 'done'
//   s.pick([x, y], [x, y], dt)     // the hoof pick moved from here to there
//   s.rasp([x, y], [x, y])         // the rasp did
//   s.strike([x, y])               // the hammer came down on the hot shoe, there
//   s.reheat()                     // back in the fire
//   s.tap()                        // the hammer came down on the nail
//   s.step(dt); s.next(); s.news; s.quality(); s.marks()
//
// Places are on the sole as it is seen when the foot is held up: x to the right, y towards the toe, and 1 is half the
// width of an ordinary hoof (about 6.5 cm). u runs along the edge: -1 at the left heel, 0 at the toe, 1 at the right heel.
//
// Four jobs, each with its own knack. Picking: from the heel towards the toe, and not on the frog, which is soft.
// Rasping: the high places only, until the edge is level. Fitting: a blow moves the shoe from there to its heel, so work
// from the toe backwards, while it is hot. Nailing: hit when the nail stands straight.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const STAGES = ['pick', 'trim', 'fit', 'nail'];
  const RIM = 29; // pieces the edge is cut into
  const BENDS = 9; // places along a shoe
  const HEEL = 2.52; // radians from the toe to a heel
  const SHOE = 0.17; // how wide the iron is
  const LEVEL = 0.8; // mm: this much is level
  const FITS = 1.3; // mm: this near the edge fits
  const BLOW = 3; // mm that a blow moves hot iron
  const COOL = 8; // seconds until it is hardly soft any more
  const NAILS = [-0.3, 0.3, -0.5, 0.5, -0.7, 0.7];
  const TAPS = 3;
  const STRAIGHT = 0.16; // radians: a nail this near upright goes in
  const MM = 65; // mm for each 1 of the sole's measure

  /** Shapes of foot: fore feet are round, hind feet are narrower with a more pointed toe. */
  function outlineOf(foot, seed) {
    const rnd = H.dice(seed * 3 + 11);
    const flare = [rnd() - 0.5, rnd() - 0.5].map((v) => v * 0.09);
    const [wide, tall, point] = foot === 'hind' ? [0.91, 1.05, 0.1] : [1, 1, 0.02];
    return (u) => {
      const a = u * HEEL;
      const r = 1 + point * Math.max(0, Math.cos(a)) ** 6 + flare[u < 0 ? 0 : 1] * Math.sin(Math.min(1, Math.abs(u) * 1.15) * Math.PI) - 0.05 * Math.max(0, Math.abs(u) - 0.8) / 0.2;
      return [Math.sin(a) * r * wide, Math.cos(a) * r * tall];
    };
  }
  const uOf = ([x, y]) => clamp(Math.atan2(x, y) / HEEL, -1, 1);

  H.shoeing = function ({ foot = 'fore', trust = 0.5 } = {}, { seed = 1 } = {}) {
    const rnd = H.dice(seed * 17 + 3);
    const outline = outlineOf(foot, seed);
    const me = { foot, stage: 'pick', time: 0, mood: 0.15, away: 0, news: [], outline, bent: 0, sore: 0, struck: 0, heats: 1 };
    const feels = (by) => (me.mood = clamp(me.mood + by * lerp(1.2, 0.8, trust), -1, 1));
    const hurt = (why, by = 0.35) => {
      me.sore++;
      feels(-by);
      me.news.push({ kind: 'sore', why });
      if (me.mood < -0.6) {
        me.away = 2;
        me.news.push({ kind: 'away' });
      }
    };

    // ---------------------------------------------------------------- mud
    // packed down both sides of the frog, in its cleft, and under the toe; one of them has a stone in it
    const stone = Math.floor(rnd() * 6);
    me.clods = [[-0.36, -0.62], [-0.28, -0.12], [0.36, -0.62], [0.28, -0.12], [-0.3, 0.42], [0.26, 0.46], [0, -0.66]].map(([x, y], i) => ({
      x: x + (rnd() - 0.5) * 0.08, y: y + (rnd() - 0.5) * 0.1, r: lerp(0.15, 0.21, rnd()), left: 1, stone: i === stone, i,
    }));
    /** Is this the frog: the soft wedge from the heels to the middle? */
    me.frog = ([x, y]) => y < 0.2 && y > -0.95 && Math.abs(x) < 0.26 * ((0.2 - y) / 1.15) ** 0.8;
    let press = 0;
    me.pick = (from, to, dt) => {
      if (me.stage !== 'pick' || me.away) return;
      const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
      const far = Math.hypot(dx, dy);
      if (far < 1e-4) return;
      const good = 0.35 + 0.65 * clamp(dy / far * 1.4); // from the heel to the toe
      let any = false;
      for (const c of me.clods) {
        if (c.left <= 0) continue;
        const d = Math.hypot(to[0] - c.x, to[1] - c.y);
        if (d > c.r + 0.09) continue;
        any = true;
        c.left -= Math.min(far, 0.14) * good * (c.stone ? 0.85 : 1.6);
        if (c.left <= 0) {
          me.news.push({ kind: 'out', clod: c });
          feels(0.05);
        }
      }
      if (!any && me.frog(to)) {
        if ((press += far) > 0.75) {
          press = 0;
          hurt('frog', 0.25);
        }
      } else press = Math.max(0, press - dt * 0.3);
    };

    // ---------------------------------------------------------------- the edge
    // how much too high it is, in mm, piece by piece from heel to heel
    const waves = [rnd() * 6, rnd() * 6, rnd() * 6];
    me.rim = Array.from({ length: RIM }, (_, i) => {
      const u = (i / (RIM - 1)) * 2 - 1;
      return clamp(3.2 + 1.9 * Math.sin(u * 3.1 + waves[0]) + 1.3 * Math.sin(u * 6.7 + waves[1]) + 0.6 * Math.sin(u * 13 + waves[2]), 0.3, 7);
    });
    me.rasp = (from, to) => {
      if (me.stage !== 'trim' || me.away) return;
      const far = Math.min(0.3, Math.hypot(to[0] - from[0], to[1] - from[1]));
      const on = Math.hypot(to[0], to[1]);
      const u = uOf(to);
      const [ex, ey] = outline(u);
      if (Math.abs(on - Math.hypot(ex, ey) + 0.05) > 0.24) return;
      const at = ((u + 1) / 2) * (RIM - 1);
      // a rasp is stiff: it lies on the highest places under it
      const under = me.rim.map((h, i) => [i, h]).filter(([i]) => Math.abs(i - at) < 3.2);
      const top = Math.max(...under.map(([, h]) => h));
      const was = me.level();
      for (const [i, h] of under) {
        const bite = clamp(1 - (top - h) / 1.6) * (1 - Math.abs(i - at) / 4.2);
        me.rim[i] = h - far * 2.6 * bite;
        if (me.rim[i] < -1.6) {
          me.rim[i] = -1.6;
          if (h > -1.6) hurt('short', 0.3);
        }
      }
      if (was < 1 && me.level() >= 1) me.news.push({ kind: 'level' });
    };
    /** How much of the edge is level, 0 to 1. */
    me.level = () => me.rim.filter((h) => h <= LEVEL).length / RIM;

    // ---------------------------------------------------------------- the shoe
    // how far its outer edge is outside the hoof, in mm, from the left heel round to the right one
    const mid = (BENDS - 1) / 2;
    const lean = [0, 0].map(() => (rnd() < 0.5 ? -1 : 1) * lerp(3, 7.5, rnd()));
    const wave = [0, 0].map(() => (rnd() < 0.5 ? -1 : 1) * lerp(3.5, 7, rnd()));
    me.shoe = Array.from({ length: BENDS }, (_, j) => {
      const s = j < mid ? 0 : 1;
      const f = Math.abs(j - mid) / mid;
      return f ? lean[s] * f + wave[s] * Math.sin(f * Math.PI) : 0;
    });
    me.heat = 1;
    me.fire = 0; // seconds more in the fire
    /** How far out the shoe is at u, in mm. */
    me.bend = (u) => {
      const f = clamp((u + 1) / 2) * (BENDS - 1);
      const j = Math.min(BENDS - 2, f | 0);
      const t = f - j;
      return lerp(me.shoe[j], me.shoe[j + 1], t * t * (3 - 2 * t));
    };
    me.reheat = () => {
      if (me.stage !== 'fit' || me.fire) return;
      me.fire = 1.6;
      me.heats++;
      me.news.push({ kind: 'fire' });
    };
    /** Where a blow lands: { j, from: 'outside' or 'inside' }, or null if it misses the iron. */
    me.aim = (p) => {
      const u = uOf(p);
      const [ex, ey] = outline(u);
      const edge = Math.hypot(ex, ey) + me.bend(u) / MM; // the outer edge of the iron
      const off = Math.hypot(p[0], p[1]) - (edge - SHOE / 2);
      if (Math.abs(off) > 0.42 || (Math.abs(u) >= 0.999 && p[1] < Math.cos(HEEL) - 0.3)) return null;
      const j = Math.round(((u + 1) / 2) * (BENDS - 1));
      return { j, u, from: off > 0 ? 'outside' : 'inside' };
    };
    me.strike = (p) => {
      if (me.stage !== 'fit' || me.fire) return null;
      const a = me.aim(p);
      if (!a) {
        me.news.push({ kind: 'miss' });
        return null;
      }
      me.struck++;
      const f = a.j - mid;
      const soft = lerp(0.16, 1, me.heat);
      const by = BLOW * soft * (a.from === 'outside' ? -1 : 1);
      if (Math.abs(f) < 0.5) {
        // on the toe: the iron there hardly gives, but both branches open or close a little
        for (let k = 0; k < BENDS; k++) me.shoe[k] += by * 0.16 * Math.abs(k - mid) / mid;
      } else for (let k = 0; k < BENDS; k++) {
        const g = (k - mid) * Math.sign(f);
        if (g <= 0) continue;
        me.shoe[k] = clamp(me.shoe[k] + by * Math.min(1, g / Math.abs(f)), -16, 16);
      }
      me.news.push({ kind: 'struck', ...a, soft });
      if (me.fits() >= 1) me.news.push({ kind: 'fits' });
      return a;
    };
    /** How much of the shoe is where it should be, 0 to 1. */
    me.fits = () => me.shoe.filter((d) => Math.abs(d) <= FITS).length / BENDS;
    /** The next blow that would help: the place nearest the toe that is wrong, and from which side. */
    me.advice = () => {
      let best = null;
      for (let j = 0; j < BENDS; j++) {
        const f = Math.abs(j - mid);
        if (Math.abs(me.shoe[j]) > FITS && f > 0 && (!best || f < best.f)) best = { j, f, from: me.shoe[j] > 0 ? 'outside' : 'inside', u: (j / (BENDS - 1)) * 2 - 1 };
      }
      return best;
    };

    // ---------------------------------------------------------------- the nails
    me.nails = NAILS.map((u) => ({ u, in: 0, bent: 0 }));
    me.at = 0; // the nail being driven
    let swing = 0;
    /** How far the nail leans, in radians: 0 is straight. */
    me.lean = () => 0.52 * Math.sin(swing);
    me.tap = () => {
      const n = me.nails[me.at];
      if (me.stage !== 'nail' || !n || me.away) return null;
      const good = Math.abs(me.lean()) < STRAIGHT;
      if (good) {
        n.in++;
        me.news.push({ kind: 'tap', nail: n, deep: n.in / TAPS });
        if (n.in >= TAPS) {
          me.at++;
          swing = rnd() * 6;
          feels(0.03);
          me.news.push({ kind: 'nailed', nail: n });
        }
      } else {
        n.bent++;
        me.bent++;
        n.in = 0;
        feels(-0.1);
        me.news.push({ kind: 'bent', nail: n });
      }
      return good;
    };

    // ---------------------------------------------------------------- time, and going on
    me.step = (dt) => {
      me.time += dt;
      if (me.away && (me.away -= dt) <= 0) {
        me.away = 0;
        me.mood = Math.max(me.mood, -0.2);
      }
      me.mood += (0.15 - me.mood) * (1 - Math.exp(-dt * 0.05));
      if (me.stage === 'fit') {
        if (me.fire) {
          if ((me.fire -= dt) <= 0) {
            me.fire = 0;
            me.heat = 1;
          }
        } else me.heat = Math.max(0, me.heat - dt / COOL);
      }
      if (me.stage === 'nail' && !me.away) {
        const n = me.nails[me.at];
        swing += dt * (n ? 2.3 + 0.35 * n.in + 0.16 * me.at : 0);
      }
    };
    /** Is the job in hand as good as it gets? */
    me.ready = () => ({ pick: me.clods.every((c) => c.left <= 0), trim: me.level() >= 1, fit: me.fits() >= 1, nail: me.at >= NAILS.length, done: true })[me.stage];
    me.next = () => {
      const i = STAGES.indexOf(me.stage);
      if (i < 0) return;
      me.stage = STAGES[i + 1] || 'done';
      me.news.push({ kind: 'stage', stage: me.stage });
    };
    /** How well each job was done, 0 to 1. */
    me.marks = () => {
      const past = (s) => me.stage === 'done' || STAGES.indexOf(me.stage) >= STAGES.indexOf(s);
      const rough = me.rim.reduce((a, h) => a + Math.max(0, Math.abs(h) - LEVEL), 0) / RIM;
      const off = me.shoe.reduce((a, d) => a + Math.max(0, Math.abs(d) - FITS), 0) / BENDS;
      return {
        pick: me.clods.filter((c) => c.left <= 0).length / me.clods.length,
        trim: past('trim') ? clamp(1 - rough / 2.4) : 0,
        fit: past('fit') ? clamp(1 - off / 3.6) : 0,
        nail: clamp(me.at / NAILS.length - me.bent * 0.07),
      };
    };
    me.quality = () => {
      const m = me.marks();
      return clamp(0.15 * m.pick + 0.25 * m.trim + 0.35 * m.fit + 0.25 * m.nail - Math.min(0.2, me.sore * 0.05));
    };
    return me;
  };
  Object.assign(H.shoeing, { STAGES, RIM, BENDS, HEEL, SHOE, LEVEL, FITS, NAILS, TAPS, STRAIGHT, MM, uOf });
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
