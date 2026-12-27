// Hock and Hoof: clipping a pattern into a winter coat. No page code, so it also runs in Node. Needs ring.js and groom.js
// first (for dice and for the squares of a coat).
//
//   const s = HockAndHoof.clipping({ seed, reach });        // reach: the squares that can be got at, as in groom.js
//   s.stamp(side, [x, y], 'star'), s.draw(side, a, b), s.lift(side), s.wipe(side)   // chalk: a stencil, or by hand
//   s.next()                                                // the clippers: s.stage is 'chalk', then 'clip', then 'done'
//   s.shave(side, [x, y], [x, y], dt), s.step(dt)           // the clippers moved from here to there; time passes
//   s.done(), s.spill(), s.quality(), s.clip()              // clip(): what to keep on the horse
//   HockAndHoof.wearClip(data, { mask, short })             // put it into the picture of a coat (its alpha). short: Yard.shortOf
//
// The knack: hair lies backwards and down, so clippers take it off cleanly going forwards and up, against it, and leave
// half of it going the other way. Fast is patchy. Now and then the horse shifts its weight. It says so first, with its
// ears; clippers that are on the coat when it moves go where they should not.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const { NX, NY, CELL, X0 } = H.COAT;
  const SHEET = NX * NY;
  const BLADE = 0.043; // metres, half as wide as the clippers
  const NEAR = 2; // squares: this close to the line, the hair outside it is spared
  const FAST = 0.9; // metres a second: faster than this and hair is missed
  const LEAST = 60; // squares: a pattern has to be at least this big

  // Stencils: which side of its edge a place is, with x forwards and y up, about 1 from the middle to the edge
  const STAMPS = {
    star: { name: 'Star', size: 0.255, in: (x, y) => {
      const a = Math.atan2(x, y);
      const k = (((a / (Math.PI * 2)) * 5) % 1 + 1.5) % 1 - 0.5;
      return Math.hypot(x, y) * (0.46 + Math.abs(k) * 1.55) < 0.46 + 0.02;
    } },
    heart: { name: 'Heart', size: 0.215, in: (x, y) => {
      const [u, v] = [x * 1.15, y * 1.15 + 0.12];
      return (u * u + v * v - 0.62) ** 3 - u * u * v * v * v * 1.3 < 0;
    } },
    moon: { name: 'Moon', size: 0.225, in: (x, y) => Math.hypot(x, y) < 0.98 && Math.hypot(x - 0.46, y - 0.16) > 0.76 },
    bolt: { name: 'Lightning', size: 0.25, in: (x, y) => {
      const mid = y > 0.12 ? 0.32 * (y - 0.12) - 0.1 + 0.32 : y < -0.12 ? 0.42 * (y + 0.12) - 0.12 - 0.02 : 0;
      const wide = Math.abs(y) < 0.12 ? 0.52 : y > 0 ? 0.3 : 0.3 * clamp((y + 1) / 0.88);
      return Math.abs(y) < 1 && Math.abs(x - mid) < wide;
    } },
    // what most people really have done: everything below a line from elbow to stifle, and up the front of the neck
    trace: { name: 'Trace clip', whole: true, in: (x, y) => (x > -0.72 && x < 0.62 && y > 0.88 && y < 1.13 + 0.05 * Math.sin((x + 0.5) * 3)) || (x >= 0.4 && x < 1.02 && y > 0.95 && y < 1.2 + (x - 0.4) * 0.95) },
  };

  // ================================================================ keeping it: rows of runs, as text
  const pack = (mask) => {
    const out = [];
    let [at, on] = [0, 0];
    for (let k = 0; k <= mask.length; k++) {
      const v = k < mask.length && mask[k] ? 1 : 0;
      if (v === on && k < mask.length) continue;
      out.push((k - at).toString(36));
      at = k;
      on = v;
    }
    return out.join('.');
  };
  const unpack = (text) => {
    const mask = new Uint8Array(SHEET * 2);
    let [k, on] = [0, 0];
    for (const n of String(text).split('.')) {
      const len = parseInt(n, 36) || 0;
      if (on) mask.fill(1, k, k + len);
      k += len;
      on = 1 - on;
    }
    return mask;
  };
  const kept = new Map(); // unpacking the same one every time a horse is drawn would be a waste
  /** Put a clip into the picture of a coat. Without one, all of the coat is long. */
  function wearClip(data, clip) {
    let mask = null;
    if (clip && clip.short > 0) {
      mask = kept.get(clip.mask);
      if (!mask) {
        if (kept.size > 12) kept.clear();
        kept.set(clip.mask, (mask = unpack(clip.mask)));
      }
    }
    if (mask) soft(mask, (k, v) => (data[k * 4 + 3] = 255 * (1 - v)));
    else for (let k = 0; k < SHEET * 2; k++) data[k * 4 + 3] = 255;
    return data;
  }
  /** Squares look like stairs. Averaged with the ones round about, the edge in the picture is a smooth line. */
  function soft(cut, put) {
    for (let s = 0; s < 2; s++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = s * SHEET + j * NX + i;
      if (i < 1 || j < 1 || i > NX - 2 || j > NY - 2) put(k, cut[k]);
      else put(k, (cut[k] * 4 + (cut[k - 1] + cut[k + 1] + cut[k - NX] + cut[k + NX]) * 2 + cut[k - NX - 1] + cut[k - NX + 1] + cut[k + NX - 1] + cut[k + NX + 1]) / 16);
    }
  }

  // ================================================================ the job
  function clipping({ seed = 1, reach = null } = {}) {
    const rnd = H.dice(seed * 19 + 11);
    const can = new Uint8Array(SHEET * 2); // not its head, and not its legs
    for (let k = 0; k < SHEET * 2; k++) if ((!reach || reach[k]) && X0 + (k % NX) * CELL < 0.96 && Math.floor((k % SHEET) / NX) * CELL > 0.74) can[k] = 1;
    const chalk = new Uint8Array(SHEET * 2); // the line that is drawn by hand
    const want = new Uint8Array(SHEET * 2); // what is inside the lines
    const cut = new Float32Array(SHEET * 2); // how much of the hair is off, 0 to 1
    const edge = new Uint8Array(SHEET * 2); // outside the lines, but so near that nobody would call it a slip
    const me = { stage: 'chalk', can, chalk, want, cut, edge, news: [], changed: true, mood: 0.1, time: 0, warn: 0, shift: 0, slips: 0, buzz: 0, area: [0, 0] };
    const from = [null, null]; // where a line by hand began, on each side
    let wait = lerp(3, 6, rnd()); // seconds until the horse next shifts its weight
    let push = [0, 0];
    const cellOf = (x, y) => [Math.floor((x - X0) / CELL), Math.floor(y / CELL)];
    const spot = (i, j) => [X0 + (i + 0.5) * CELL, (j + 0.5) * CELL];
    const measure = () => {
      me.area = [0, 1].map((side) => {
        let n = 0;
        for (let k = side * SHEET; k < (side + 1) * SHEET; k++) n += want[k];
        return n;
      });
      me.changed = true;
    };
    me.size = () => me.area[0] + me.area[1];
    me.ready = () => me.size() >= LEAST;

    /** Every square within so many of this one. */
    const around = (k, far, fn) => {
      const [i, j, s] = [k % NX, Math.floor((k % SHEET) / NX), Math.floor(k / SHEET) * SHEET];
      for (let b = -far; b <= far; b++) for (let a = -far; a <= far; a++) if (a * a + b * b <= far * far + 0.5 && i + a >= 0 && i + a < NX && j + b >= 0 && j + b < NY) fn(s + (j + b) * NX + i + a);
    };

    // ---------------------------------------------------------------- chalk
    /** A stencil, with its middle here. Leaning towards the tail it is turned round, so that both sides match. */
    me.stamp = (side, [x, y], id) => {
      const S = STAMPS[id];
      if (me.stage !== 'chalk' || !S) return false;
      let n = 0;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const k = side * SHEET + j * NX + i;
        if (!can[k]) continue;
        const [px, py] = spot(i, j);
        if (S.whole ? S.in(px, py) : S.in((px - x) / S.size, (py - y) / S.size)) (want[k] = 1), n++;
      }
      measure();
      return n > 0;
    };
    /** Chalk, from here to there. */
    me.draw = (side, a, b) => {
      if (me.stage !== 'chalk') return;
      if (!from[side]) from[side] = { at: a, last: b, cells: [] };
      const line = from[side];
      const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.ceil(far / (CELL * 0.4)));
      for (let s = 0; s <= steps; s++) {
        const [i, j] = cellOf(lerp(a[0], b[0], s / steps), lerp(a[1], b[1], s / steps));
        if (i < 0 || j < 0 || i >= NX || j >= NY) continue;
        const k = side * SHEET + j * NX + i;
        if (!chalk[k]) line.cells.push(k);
        chalk[k] = 1;
      }
      line.last = b;
      me.changed = true;
    };
    /** The chalk comes off the horse. If the line meets itself, or nearly, what is inside it is to be clipped: true. */
    me.lift = (side) => {
      const line = from[side];
      if (!line) return false;
      if (Math.hypot(line.at[0] - line.last[0], line.at[1] - line.last[1]) < 0.16) me.draw(side, line.last, line.at);
      from[side] = null;
      // the outside is whatever can be reached from the edge without crossing chalk
      const open = new Uint8Array(SHEET);
      const todo = [];
      const visit = (i, j) => {
        const k = j * NX + i;
        if (i < 0 || j < 0 || i >= NX || j >= NY || open[k] || chalk[side * SHEET + k]) return;
        open[k] = 1;
        todo.push([i, j]);
      };
      for (let i = 0; i < NX; i++) (visit(i, 0), visit(i, NY - 1));
      for (let j = 0; j < NY; j++) (visit(0, j), visit(NX - 1, j));
      while (todo.length) {
        const [i, j] = todo.pop();
        visit(i + 1, j);
        visit(i - 1, j);
        visit(i, j + 1);
        visit(i, j - 1);
      }
      let n = 0;
      for (let k = 0; k < SHEET; k++) if (!open[k] && !chalk[side * SHEET + k] && can[side * SHEET + k] && !want[side * SHEET + k]) n++;
      const closed = n >= 12;
      if (closed) for (let k = 0; k < SHEET; k++) if (!open[k] && can[side * SHEET + k]) want[side * SHEET + k] = 1;
      // the line itself is only a guide: it goes, and the edge of the pattern takes its place
      for (const k of line.cells) chalk[k] = 0;
      me.news.push({ kind: closed ? 'shape' : 'gap' });
      measure();
      return closed;
    };
    me.wipe = (side) => {
      if (me.stage !== 'chalk') return;
      for (let k = side * SHEET; k < (side + 1) * SHEET; k++) want[k] = chalk[k] = 0;
      from[side] = null;
      measure();
    };
    me.next = () => {
      if (me.stage === 'chalk') {
        if (!me.ready()) return me.stage;
        me.stage = 'clip';
        edge.fill(0);
        for (let k = 0; k < SHEET * 2; k++) if (want[k]) around(k, NEAR, (q) => want[q] || (edge[q] = 1));
      } else if (me.stage === 'clip') {
        // a last look with the scissors: tufts beside what is off
        const off = Uint8Array.from(cut, (v) => (v > 0.5 ? 1 : 0));
        for (let k = 0; k < SHEET * 2; k++) if (off[k] && want[k]) around(k, 2, (q) => want[q] && (cut[q] = 1));
        me.stage = 'done';
      }
      me.changed = true;
      return me.stage;
    };

    // ---------------------------------------------------------------- the clippers
    /** From here to there. Returns how clean it cuts, 0 to 1. */
    me.shave = (side, a, b, dt) => {
      if (me.stage !== 'clip') return 0;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const far = Math.hypot(dx, dy);
      me.buzz = 0.15;
      if (far < 1e-4) return 0;
      // against the hair, which lies backwards and down
      const against = (dx * 0.82 + dy * 0.57) / far;
      const clean = lerp(0.34, 1, clamp((against + 0.35) / 0.7)) * clamp(1.6 - (0.6 * far) / Math.max(dt, 1e-3) / FAST, 0.25, 1);
      const steps = Math.max(1, Math.ceil(far / (CELL * 0.6)));
      // a horse that shifts its weight takes the line with it
      const [ox, oy] = me.shift > 0 ? push.map((v) => v * Math.sin(clamp(me.shift / 0.7) * Math.PI)) : [0, 0];
      const reachC = Math.ceil(BLADE / CELL) + 1;
      for (let s = 1; s <= steps; s++) {
        const [x, y] = [lerp(a[0], b[0], s / steps) + ox, lerp(a[1], b[1], s / steps) + oy];
        const [ci, cj] = cellOf(x, y);
        for (let j = Math.max(0, cj - reachC); j <= Math.min(NY - 1, cj + reachC); j++) for (let i = Math.max(0, ci - reachC); i <= Math.min(NX - 1, ci + reachC); i++) {
          const k = side * SHEET + j * NX + i;
          if (!can[k] || edge[k]) continue;
          const [px, py] = spot(i, j);
          if (Math.hypot(px - x, py - y) > BLADE) continue;
          // each pass takes its share of what is left
          const share = clean > 0.94 ? 1 : 1 - (1 - clean) ** ((far / steps) / 0.05);
          cut[k] = Math.min(1, cut[k] + (1 - cut[k]) * share);
          if (cut[k] > 0.9) cut[k] = 1;
        }
      }
      if (ox || oy) me.slipped = true;
      me.changed = true;
      return clean;
    };
    /** Time passes: the horse stands, and now and then it does not. */
    me.step = (dt) => {
      me.time += dt;
      me.buzz = Math.max(0, me.buzz - dt);
      me.mood = lerp(me.mood, 0.1, 1 - Math.exp(-dt * 0.3));
      if (me.stage !== 'clip') return;
      if (me.shift > 0) {
        me.shift -= dt;
        if (me.shift <= 0) {
          if (me.slipped) {
            me.slips++;
            me.news.push({ kind: 'slip' });
          }
          me.slipped = false;
        }
      } else if (me.warn > 0) {
        me.warn -= dt;
        if (me.warn <= 0) {
          me.warn = 0;
          me.shift = 0.7;
          const a = rnd() * 6.283;
          push = [Math.cos(a) * 0.075, Math.sin(a) * 0.05];
          me.news.push({ kind: 'shift' });
        }
      } else if (me.buzz > 0 && (wait -= dt) < 0) {
        me.warn = 0.95;
        wait = lerp(6, 11, rnd());
        me.news.push({ kind: 'warn' });
      }
    };

    // ---------------------------------------------------------------- how it went
    /** 0 to 1: how much of what is inside the lines is off. */
    me.done = (side = null) => {
      let [n, all] = [0, 0];
      for (let k = side ? SHEET : 0; k < (side === 0 ? SHEET : SHEET * 2); k++) if (want[k]) {
        all++;
        n += cut[k];
      }
      return all ? n / all : 1;
    };
    /** Squares that were clipped well outside the lines, as a share of the pattern. */
    me.spill = () => {
      let n = 0;
      for (let k = 0; k < SHEET * 2; k++) if (!want[k] && cut[k] > 0.5) n++;
      return n / Math.max(LEAST, me.size());
    };
    me.finished = () => me.stage === 'clip' && me.done() > 0.975;
    me.quality = () => clamp(me.done() ** 1.4 - 1.6 * Math.max(0, me.spill() - 0.03));
    /** What stays on the horse. */
    me.clip = () => pack(Uint8Array.from(cut, (v) => (v > 0.5 ? 1 : 0)));
    return me;
  }

  Object.assign(H, { clipping, wearClip, CLIP: { STAMPS, BLADE, LEAST, pack, unpack, soft } });
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
