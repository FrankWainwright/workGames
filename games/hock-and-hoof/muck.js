// Hock and Hoof: mucking out a stall. No page code, so it also runs in Node. Needs ring.js first (for dice).
//
//   const s = HockAndHoof.mucking({ seed: 3, hard: 0.5 });
//   s.lift(i, j, turned)      // a forkful with its corner here: true if the fork fits and there is room in the barrow
//   s.back()                  // the last forkful goes back where it came from
//   s.next()                  // on to the clean straw: s.stage is 'fork', then 'bed', then 'done'
//   s.rake([x, y], [x, y])    // shake out the straw between these two places, in squares
//   s.dirty(), s.even(), s.quality(), s.finished()
//
// The puzzle: a fork lifts six squares, two by three, whether they are dirty or not, and there is only room for one more
// forkful than it takes. Every bed is laid out from forkfuls, so there is always a way to get all of it; the trick is to see
// where they went. What clean straw is left is the bed.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const [NX, NY] = [11, 8];
  const N = NX * NY;
  const CLEAN = 0;
  const DUNG = 1;
  const WET = 2;
  const EMPTY = 3;
  const FORK = [3, 2]; // squares long and wide, as it lies when it is not turned

  /** The squares under a fork with its corner at i, j, or null if it does not fit between the walls and round the bucket. */
  function under(i, j, turned, shut) {
    const [w, t] = turned ? [FORK[1], FORK[0]] : FORK;
    if (i < 0 || j < 0 || i + w > NX || j + t > NY) return null;
    const out = [];
    for (let b = j; b < j + t; b++) for (let a = i; a < i + w; a++) {
      const k = b * NX + a;
      if (shut.has(k)) return null;
      out.push(k);
    }
    return out;
  }
  const places = (shut) => {
    const all = [];
    for (const turned of [false, true]) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const squares = under(i, j, turned, shut);
      if (squares) all.push({ i, j, turned, squares });
    }
    return all;
  };

  /** The fewest forkfuls that take all of the dirt: a list of { i, j, turned }, with as little clean straw as it finds. */
  function solve(cells, shut, most = 12) {
    const all = places(shut);
    const over = Array.from({ length: N }, () => []);
    for (const p of all) for (const k of p.squares) over[k].push(p);
    const dirt = new Uint8Array(N);
    let left = 0;
    cells.forEach((c, k) => (c === DUNG || c === WET) && ((dirt[k] = 1), left++));
    let best = null;
    let tries = 0;
    const gone = new Uint8Array(N);
    const path = [];
    const go = (n, waste, limit) => {
      if (!n) {
        if (!best || path.length < best.path.length || (path.length === best.path.length && waste < best.waste)) best = { path: [...path], waste };
        return;
      }
      if (path.length + Math.ceil(n / 6) > limit || (tries += 1) > 60000) return;
      // the dirty square that the fewest forkfuls reach is the one to decide about
      let k = -1;
      for (let q = 0; q < N; q++) if (dirt[q]) {
        k = q;
        break;
      }
      const ways = over[k].map((p) => [p.squares.reduce((a, q) => a + dirt[q], 0), p]).sort((a, b) => b[0] - a[0]);
      for (const [got, p] of ways) {
        if (best && path.length + 1 + Math.ceil((n - got) / 6) > best.path.length) continue;
        const took = p.squares.filter((q) => dirt[q]);
        const clean = p.squares.filter((q) => !dirt[q] && !gone[q]);
        for (const q of took) dirt[q] = 0;
        for (const q of p.squares) gone[q]++;
        path.push(p);
        go(n - took.length, waste + clean.length, limit);
        path.pop();
        for (const q of p.squares) gone[q]--;
        for (const q of took) dirt[q] = 1;
      }
    };
    for (let limit = Math.ceil(left / 6); limit <= most && !best; limit++) go(left, 0, limit);
    return best;
  }

  /** A stall as it is in the morning. hard: 0 to 1, how much there is to do. */
  function bedOf({ seed = 1, hard = 0.4 } = {}) {
    const rnd = H.dice(seed * 29 + 11);
    // the bucket stands in one corner, and the manger takes up a bit of another
    const shut = new Set();
    const corner = Math.floor(rnd() * 2);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) shut.add(b * NX + (corner ? NX - 1 - a : a));
    const all = places(shut);
    const many = Math.round(lerp(4, 7, clamp(hard)));
    for (let tries = 0; ; tries++) {
      const cells = new Uint8Array(N);
      const used = new Set();
      const laid = [];
      for (let n = 0; n < many; n++) {
        // heaps lie together more often than not
        const near = (p) => p.squares.some((k) => [1, -1, NX, -NX].some((d) => used.has(k + d) && (Math.abs(d) > 1 || Math.floor(k / NX) === Math.floor((k + d) / NX))));
        const free = all.filter((p) => !p.squares.some((k) => used.has(k)));
        const close = free.filter(near);
        const from = n && close.length && rnd() < 0.72 ? close : free;
        if (!from.length) break;
        const p = from[Math.floor(rnd() * from.length)];
        p.squares.forEach((k) => used.add(k));
        laid.push(p);
        // one or two of its corners are still clean
        const [w, t] = p.turned ? [2, 3] : [3, 2];
        const corners = [0, w - 1, (t - 1) * w, t * w - 1];
        const spare = new Set();
        for (let c = rnd() < 0.55 ? 1 : 2; c > 0; c--) spare.add(corners[Math.floor(rnd() * 4)]);
        p.squares.forEach((k, q) => !spare.has(q) && (cells[k] = rnd() < 0.42 ? DUNG : WET));
      }
      const best = solve(cells, shut);
      if (best && best.path.length >= Math.min(many - 1, 4)) return { cells, shut, best, corner };
      if (tries > 30) return { cells, shut, best: best || { path: laid, waste: 0 }, corner };
    }
  }

  const RAKE = 2.6; // squares: how far round it the fork shakes the straw
  function mucking({ seed = 1, hard = 0.4 } = {}) {
    const { cells, shut, best, corner } = bedOf({ seed, hard });
    const first = cells.slice();
    const room = best.path.length + 1;
    const straw = new Float32Array(N).fill(1);
    for (const k of shut) straw[k] = 0;
    const me = { NX, NY, stage: 'fork', cells, straw, shut, corner, room, best, loads: [], news: [], raked: 0, changed: true };
    const start = first.reduce((a, c) => a + (c === DUNG || c === WET ? 1 : 0), 0);
    const isDirt = (k) => cells[k] === DUNG || cells[k] === WET;
    me.dirty = () => cells.reduce((a, c) => a + (c === DUNG || c === WET ? 1 : 0), 0);
    me.under = (i, j, turned) => under(i, j, turned, shut);
    /** The corner of the fork when its middle is held over x, y: kept inside the walls. */
    me.corner_ = (x, y, turned) => {
      const [w, t] = turned ? [FORK[1], FORK[0]] : FORK;
      return [clamp(Math.round(x - w / 2), 0, NX - w), clamp(Math.round(y - t / 2), 0, NY - t)];
    };
    me.lift = (i, j, turned) => {
      if (me.stage !== 'fork') return false;
      const squares = under(i, j, turned, shut);
      if (!squares || squares.every((k) => cells[k] === EMPTY)) return false;
      if (me.loads.length >= room) {
        me.news.push({ kind: 'full' });
        return false;
      }
      const load = { squares, was: squares.map((k) => cells[k]), i, j, turned };
      load.dirt = squares.filter(isDirt).length;
      load.clean = squares.filter((k) => cells[k] === CLEAN).length;
      for (const k of squares) {
        cells[k] = EMPTY;
        straw[k] = 0;
      }
      me.loads.push(load);
      me.changed = true;
      me.news.push({ kind: 'load', load, left: me.dirty() });
      return true;
    };
    me.back = () => {
      if (me.stage !== 'fork' || !me.loads.length) return false;
      const { squares, was } = me.loads.pop();
      squares.forEach((k, q) => {
        cells[k] = was[q];
        straw[k] = was[q] === EMPTY ? 0 : 1;
      });
      me.changed = true;
      return true;
    };
    /** Clean straw that went into the barrow for nothing: more than the best way would have cost. */
    me.waste = () => Math.max(0, me.loads.reduce((a, l) => a + l.clean, 0) - best.waste);

    me.next = () => {
      if (me.stage === 'fork') {
        me.stage = 'bed';
        // a fresh armful from the barn, dropped by the door
        const fresh = 5 + 0.35 * (N - shut.size - straw.reduce((a, b) => a + b, 0));
        const spots = [];
        for (let k = 0; k < N; k++) if (!shut.has(k)) {
          const [x, y] = [k % NX, Math.floor(k / NX)];
          const w = Math.exp(-(((x - (NX - 1) / 2) / 1.9) ** 2 + ((y - NY + 1.6) / 1.3) ** 2));
          spots.push([k, w]);
        }
        const sum = spots.reduce((a, s) => a + s[1], 0);
        for (const [k, w] of spots) straw[k] += (w / sum) * fresh;
        // what is still dirty stays where it is, under the clean
        me.changed = true;
        me.from = me.even();
      } else if (me.stage === 'bed') me.stage = 'done';
      return me.stage;
    };
    /** Straw goes from where it is deep to where there is little, all round the fork. */
    me.rake = (a, b) => {
      if (me.stage !== 'bed') return 0;
      const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.ceil(far / 0.5));
      for (let s = 1; s <= steps; s++) {
        const [x, y] = [lerp(a[0], b[0], s / steps), lerp(a[1], b[1], s / steps)];
        const near = [];
        let [sum, all] = [0, 0];
        for (let j = Math.max(0, Math.floor(y - 3)); j <= Math.min(NY - 1, y + 3); j++) for (let i = Math.max(0, Math.floor(x - 3)); i <= Math.min(NX - 1, x + 3); i++) {
          const k = j * NX + i;
          const d = Math.hypot(i + 0.5 - x, j + 0.5 - y);
          if (d > RAKE || shut.has(k)) continue;
          const w = 1 - (d / RAKE) ** 2;
          near.push([k, w]);
          sum += straw[k] * w;
          all += w;
        }
        const mean = sum / (all || 1);
        const by = clamp((far / steps) * 0.9, 0, 0.6);
        for (const [k, w] of near) straw[k] += (mean - straw[k]) * w * by;
      }
      me.raked += far;
      me.changed = true;
      return far;
    };
    /** 0 to 1: how evenly the straw lies. */
    me.even = () => {
      const open = [];
      for (let k = 0; k < N; k++) if (!shut.has(k)) open.push(straw[k]);
      const mean = open.reduce((a, b) => a + b, 0) / open.length;
      return clamp(1 - open.reduce((a, b) => a + Math.abs(b - mean), 0) / open.length / (mean * 0.8 || 1));
    };
    me.finished = () => me.stage === 'bed' && me.even() > 0.88;
    me.clean = () => 1 - me.dirty() / start;
    me.quality = () => clamp(0.62 * me.clean() ** 1.3 + 0.18 * clamp(1 - me.waste() / 9) + 0.2 * (me.stage === 'fork' ? 0 : clamp(me.even() / 0.86)));
    return me;
  }

  Object.assign(H, { mucking, MUCK: { NX, NY, CLEAN, DUNG, WET, EMPTY, FORK, bedOf, solve } });
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
