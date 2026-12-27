// Hock and Hoof: cross-country over the Chase. Fences between flags, to be jumped in order by whatever way she likes, home in
// as near as possible to the time set. No page code, so it also runs in Node. Needs ring, ride, course, trail and chase first.
//
//   const course = HockAndHoof.crossCourse({ level: 2, seed: 7 });   // course.fences, course.target (seconds), course.line
//   const run = HockAndHoof.crossing(horse, rider, land, day, who, { course });
//   run.before(dt); horse.step(dt); run.after(dt);                   // as for roaming, and it is roaming underneath
//   run.next, run.time, run.late, run.wind, run.score()
//
// The clock is not a race: too fast costs marks as well, only fewer. A horse has just so much wind. A gallop uses it up, a
// steady canter keeps it, and a trot gives it back; without it, fences are met tired.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const near = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // around: metres round, as the crow flies. quick: how fast the time set is, 1 being a steady canter all the way
  const LEVELS = {
    1: { name: 'Novice', fences: 6, from: 0.5, to: 0.65, around: 760, quick: 0.94 },
    2: { name: 'Open', fences: 8, from: 0.7, to: 0.85, around: 1050, quick: 1.02 },
    3: { name: 'County', fences: 10, from: 0.88, to: 1.02, around: 1350, quick: 1.1 },
    4: { name: 'Champion', fences: 12, from: 1.02, to: 1.16, around: 1650, quick: 1.17 },
  };
  const LOOKS = {
    log: { name: 'Fallen logs', line: 'Solid. It will not fall down if you hit it' }, wall: { name: 'Stone wall' }, bales: { name: 'Straw bales' }, brush: { name: 'Brush fence' }, table: { name: 'Table' }, rails: { name: 'Timber rails' }, water: { name: 'Through the brook' },
  };
  const ROOM = 2.6; // metres to each side of the middle, between the flags
  const FINISH = 5;

  // ================================================================ the ground, for finding a way over it
  const C = 8; // metres along a square
  let kept = null;
  /** How fast a horse can go in each square, what else could hold a fence, and where the brook can be crossed. Made once. */
  function survey(land) {
    if (kept && kept.land === land) return kept;
    const { X, Z } = land;
    const [NI, NJ] = [(X * 2) / C, (Z * 2) / C];
    const speed = new Float32Array(NI * NJ);
    const PACE = { pine: 4.5, birch: 4.8, oak: 5.7, scots: 6, heath: 6.3, common: 6.6, field: 6.7 };
    for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) {
      const [x, z] = [(i + 0.5) * C - X, (j + 0.5) * C - Z];
      let v = PACE[land.kindAt(x, z)];
      const lane = land.lane(x, z);
      if (lane < 2.5) v = Math.max(v, 6.8);
      if (land.wet(x, z) < 3) v = 3;
      if (Math.max(Math.abs(x) - X, Math.abs(z) - Z) > -26) v = 1;
      let shut = false;
      land.eachSolid(x, z, 6, (o) => (shut = shut || (o.r > 0.4 && Math.hypot(o.x - x, o.z - z) < o.r + 3)));
      speed[i * NJ + j] = shut ? 0.8 : v;
    }
    const at = (x, z) => clamp(Math.floor((x + X) / C), 0, NI - 1) * NJ + clamp(Math.floor((z + Z) / C), 0, NJ - 1);

    // a lane of open, even ground on both sides of a place
    const flat = (x, z, h, steep) => [-15, -10, -5, 5, 10, 15].every((d) => Math.abs(land.height(x + Math.cos(h) * d, z - Math.sin(h) * d) - land.height(x, z)) < steep * Math.abs(d));
    const open = (x, z, h) => {
      const f = { x, z, turn: h };
      let shut = false;
      const see = (o) => {
        const [a, c] = H.seen(f, o.x, o.z);
        if (Math.abs(a) < 18 && Math.abs(c) < 2.7 + o.r) shut = true;
      };
      for (const d of [-13, 0, 13]) {
        land.eachTree(x + Math.cos(h) * d, z - Math.sin(h) * d, 10, see);
        land.eachSolid(x + Math.cos(h) * d, z - Math.sin(h) * d, 10, see);
      }
      return !shut;
    };
    const clearOf = (x, z, r) => land.places.every((p) => Math.hypot(p.x - x, p.z - z) > Math.min(p.clear, 30) + r) && land.logs.every((l) => Math.hypot(l.x - x, l.z - z) > 30);
    const rnd = H.dice(2027);
    const spots = land.logs.map((l) => ({ x: l.x, z: l.z, turn: l.turn, look: l.look, log: l.i }));
    const SUITS = { field: ['brush', 'table', 'rails', 'wall'], common: ['brush', 'table', 'rails'], heath: ['log', 'rails', 'brush'], oak: ['log', 'rails', 'table'], birch: ['log', 'rails'], scots: ['log', 'rails', 'brush'] };
    for (let i = 0; i < 46; i++) for (let j = 0; j < 38; j++) {
      const [x, z] = [-X + 45 + ((i + rnd() * 0.8) / 46) * (X * 2 - 90), -Z + 45 + ((j + rnd() * 0.8) / 38) * (Z * 2 - 90)];
      const first = rnd() * Math.PI;
      const suits = SUITS[land.kindAt(x, z)];
      const pick = rnd();
      if (!suits || land.lane(x, z) < 5 || land.wet(x, z) < 20 || !clearOf(x, z, 12) || land.shoes.some((s) => Math.hypot(s.x - x, s.z - z) < 20)) continue;
      for (let k = 0; k < 5; k++) {
        const h = near(first + (k * Math.PI) / 5);
        if (!flat(x, z, h, 0.11) || !open(x, z, h)) continue;
        spots.push({ x, z, turn: h, look: suits[Math.floor(pick * suits.length)], log: -1 });
        break;
      }
    }
    // the brook: square across it, wherever the banks are easy
    const fords = [];
    const line = land.brook;
    for (let i = 3; i < line.length - 3; i++) {
      const [a, b] = [line[i - 2], line[i + 2]];
      const h = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) + Math.PI / 2;
      const [x, z] = line[i];
      if (Math.max(Math.abs(x) - X, Math.abs(z) - Z) > -40 || fords.some((f) => Math.hypot(f.x - x, f.z - z) < 40)) continue;
      if (land.ground(x, z) > -0.12 || !flat(x, z, h, 0.2) || !open(x, z, h)) continue;
      fords.push({ x, z, turn: near(h), look: 'water', log: -1 });
    }
    return (kept = { land, speed, NI, NJ, at, spots, fords });
  }

  /** The quickest way over open ground from one place to another: { points, seconds, length }. */
  function wayOver(land, from, to) {
    const { speed, NI, NJ, at } = survey(land);
    const { X, Z } = land;
    const [a, b] = [at(from.x, from.z), at(to.x, to.z)];
    const [bi, bj] = [Math.floor(b / NJ), b % NJ];
    const cost = new Float32Array(NI * NJ).fill(Infinity);
    const back = new Int32Array(NI * NJ).fill(-1);
    // a heap of [guess, square]
    const heap = [];
    const push = (k, n) => {
      let i = heap.push([k, n]) - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let m = i;
          for (const c of [i * 2 + 1, i * 2 + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    cost[a] = 0;
    push(0, a);
    while (heap.length) {
      const [, n] = pop();
      if (n === b) break;
      const [i, j] = [Math.floor(n / NJ), n % NJ];
      for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) {
        const [u, v] = [i + p, j + q];
        if ((!p && !q) || u < 0 || v < 0 || u >= NI || v >= NJ) continue;
        const m = u * NJ + v;
        const c = cost[n] + (Math.hypot(p, q) * C * 2) / (speed[n] + speed[m]);
        if (c >= cost[m]) continue;
        cost[m] = c;
        back[m] = n;
        push(c + (Math.hypot(u - bi, v - bj) * C) / 6.8, m);
      }
    }
    const cells = [];
    for (let n = b; n >= 0; n = back[n]) cells.unshift([(Math.floor(n / NJ) + 0.5) * C - X, ((n % NJ) + 0.5) * C - Z]);
    // from square to square is a staircase: straighten it
    let pts = [[from.x, from.z], ...cells.slice(1, -1), [to.x, to.z]];
    for (let k = 0; k < 3; k++) pts = pts.map((p, i) => (i && i < pts.length - 1 ? [(pts[i - 1][0] + p[0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + p[1] * 2 + pts[i + 1][1]) / 4] : p));
    let [length, seconds] = [0, 0];
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      length += d;
      seconds += d / speed[at((pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2)];
    }
    return { points: pts, seconds, length };
  }

  // ================================================================ laying out a course
  /** A course for a level: the same one for the same seed. */
  function crossCourse({ level = 1, seed = 1, land = H.chase() } = {}) {
    const L = LEVELS[level];
    const { spots, fords } = survey(land);
    const { start } = land;
    const rnd = H.dice(seed * 41 + level * 7);
    const [far, near2] = [(a, b) => Math.hypot(a.x - b.x, a.z - b.z), 46];
    const home = { x: start.x + Math.cos(start.h) * 6, z: start.z - Math.sin(start.h) * 6 };
    let best = null;
    for (let tries = 0; tries < 70; tries++) {
      // a round that begins and ends at the yard, with something to jump every so often along it
      const R = (L.around / (Math.PI * 2)) * (0.85 + 0.3 * rnd());
      const out = rnd() * Math.PI * 2;
      const squash = 0.65 + 0.35 * rnd();
      const sense = rnd() < 0.5 ? 1 : -1;
      const middle = { x: home.x + Math.cos(out) * R, z: home.z - Math.sin(out) * R };
      if (Math.abs(middle.x) + R * 0.8 > land.X - 40 || Math.abs(middle.z) + R * 0.8 > land.Z - 40) continue;
      const list = [];
      let miss = 0;
      for (let n = 1; n <= L.fences; n++) {
        const a = Math.PI + (sense * Math.PI * 2 * (n - 0.35)) / (L.fences + 0.6);
        const [u, v] = [Math.cos(a) * R, Math.sin(a) * R * squash];
        const want = { x: middle.x + Math.cos(out) * u + Math.sin(out) * v, z: middle.z - Math.sin(out) * u + Math.cos(out) * v };
        const wet = !list.some((f) => f.look === 'water') && n > 1 && fords.map((f) => [far(f, want), f]).sort((p, q) => p[0] - q[0])[0];
        const last = list[list.length - 1];
        const ok = (s) => !list.some((f) => far(f, s) < near2) && far(s, home) > 40;
        let pick = wet && wet[0] < 34 && ok(wet[1]) ? wet : null;
        if (!pick) {
          for (const s of spots) {
            const d = far(s, want) + (last && last.look === s.look ? 14 : 0) + (s.log >= 0 ? 0 : 8);
            if ((!pick || d < pick[0]) && ok(s)) pick = [d, s];
          }
        }
        if (!pick) break;
        miss += pick[0];
        list.push(pick[1]);
      }
      if (list.length < L.fences) continue;
      const cost = miss / L.fences - (list.some((f) => f.look === 'water') ? 14 : 0) - new Set(list.map((f) => f.look)).size * 3;
      if (!best || cost < best.cost) best = { list, cost };
    }
    // which way to jump each: whatever makes the smoothest ride
    const { list } = best;
    const finish = { x: home.x, z: home.z, turn: near(start.h + Math.PI) };
    const facing = (f, w) => near(f.turn + (w ? Math.PI : 0));
    const off = (p, h, d) => ({ x: p.x + Math.cos(h) * d, z: p.z - Math.sin(h) * d });
    const bend = (p, h, q, k) => {
      const [a, b] = [off(p, h, 12), off(q, k, -15)];
      const way = Math.atan2(-(b.z - a.z), b.x - a.x);
      return Math.abs(near(way - h)) + Math.abs(near(k - way)) + far(a, b) / 90;
    };
    let row = [0, 1].map((w) => ({ cost: bend(start, start.h, list[0], facing(list[0], w)), ways: [w] }));
    for (let n = 1; n < list.length; n++) row = [0, 1].map((w) => {
      const from = row.map((r, v) => r.cost + bend(list[n - 1], facing(list[n - 1], v), list[n], facing(list[n], w)));
      const v = from[0] <= from[1] ? 0 : 1;
      return { cost: from[v], ways: [...row[v].ways, w] };
    });
    const { ways } = row[row.map((r, v) => r.cost + bend(list[list.length - 1], facing(list[list.length - 1], v), finish, finish.turn)).reduce((m, c, i, all) => (c < all[m] ? i : m), 0)];
    const fences = list.map((s, n) => {
      const water = s.look === 'water';
      return { ...s, n, type: 'log', turn: facing(s, ways[n]), water, h: water ? 0 : +lerp(L.from, L.to, clamp(0.55 * rnd() + (0.45 * n) / (list.length - 1))).toFixed(2) };
    });
    // the way round that a good rider might take, and the time that takes
    const line = [];
    let [seconds, length] = [2, 0];
    let [at, h] = [start, start.h];
    const stops = [...fences, { ...finish, finish: true }].map((f) => {
      const from = line.length ? off(at, h, 9) : at;
      const w = wayOver(land, from, off(f, f.turn, f.finish ? 0 : -13));
      if (line.length) line.push([at.x, at.z]);
      line.push(...w.points);
      const turn = f.finish ? 0 : 22;
      length += w.length + turn;
      seconds += w.seconds / L.quick + (turn / 5.6) * (f.water ? 1.5 : 1);
      [at, h] = [f, f.turn];
      return { by: seconds, on: length };
    });
    fences.forEach((f, i) => Object.assign(f, stops[i]));
    // everything there is to jump out there today: those of the course as high as they should be, and the rest as they always are
    const all = land.logs.map((l) => {
      const f = fences.find((q) => q.log === l.i);
      if (!f) return l;
      f.i = l.i;
      return Object.assign(f, { type: 'log' });
    });
    for (const f of fences) if (f.log < 0 && !f.water) (f.i = all.length), all.push(f);
    const target = Math.round(stops[stops.length - 1].by);
    return { level, seed, name: `${L.name} cross-country`, fences, all, line, length: Math.round(length), target, finish: { ...finish, by: target, on: length }, start };
  }

  // ================================================================ riding it
  const GRACE = 4; // seconds either side of the time set that cost nothing
  /** Marks lost for time. late: seconds over it, below 0 under it. */
  const timeMarks = (late) => (late > GRACE ? Math.min(25, (late - GRACE) * 0.4) : late < -GRACE * 2 ? Math.min(12, (-late - GRACE * 2) * 0.25) : 0);

  function crossing(horse, rider, land, day, who = {}, { course, follow = true } = {}) {
    const { fences, finish } = course;
    const fit = who.fitness === undefined ? 0.5 : who.fitness;
    let tired = 0;
    const out = H.roaming(horse, rider, land, day, who, { follow, logs: course.all, tiring: () => tired });
    const me = {
      out, course, next: 0, time: 0, running: false, done: false, news: [], marks: [], wind: 1, trail: [],
      get sight() { return out.sight; },
      get locked() { return out.locked; },
      get far() { return out.far; },
      /** Where to go now: a fence, or the finish. */
      get to() { return fences[me.next] || finish; },
      get tired() { return tired; },
    };
    let stops = 0;
    let was = null; // where it was, to see when it goes between two flags
    let since = 0;
    let gap = 1; // metres to what comes next, when it became next
    const reach = () => Math.hypot(me.to.x - horse.at.x, me.to.z - horse.at.z);
    gap = reach();
    /** Seconds behind the time set, or ahead of it if below 0: from the last flags, and how far it is to the next. */
    const lateness = () => {
      const [a, b] = [me.next ? fences[me.next - 1].by : 0, me.to.by];
      return me.time - lerp(b, a, clamp(reach() / gap));
    };
    me.late = 0;
    const said = (n) => me.news.push(n);
    function through(kind, more = {}) {
      const f = fences[me.next];
      me.marks.push({ fence: me.next, look: f.look, kind, stops, late: me.time - f.by, ...more });
      said({ kind: 'fence', fence: me.next, look: f.look, how: kind, late: me.time - f.by, ...more });
      me.next++;
      stops = 0;
      gap = Math.max(1, reach());
    }
    /** Whether the last step went between the flags of this one. way: only in the direction they face. */
    function between(f, room, way) {
      if (!was) return false;
      const [a0] = H.seen(f, was.x, was.z);
      const [a1, c1] = H.seen(f, horse.at.x, horse.at.z);
      return Math.abs(c1) < room && Math.abs(a1) < 3 && a0 * a1 <= 0 && a0 !== a1 && (!way || a1 > a0);
    }

    me.before = (dt) => {
      me.news = [];
      if (me.wind < 0.08 && rider.gait > 3) {
        // out of breath: it comes back to a canter by itself
        rider.ask(3);
        said({ kind: 'blown' });
      }
      out.before(dt);
    };
    me.after = (dt) => {
      out.after(dt);
      const v = horse.speed;
      if (!me.running && v > 0.5) me.running = true;
      if (me.running && !me.done) me.time += dt;
      const strong = 0.55 + 0.9 * fit;
      const use = v > 5.9 ? 0.019 * ((v - 5.9) / 3.5) ** 1.25 : v > 4.6 ? -0.0035 : v > 2.6 ? -0.013 : -0.03;
      me.wind = clamp(me.wind - (use > 0 ? use / strong : use * strong) * dt);
      tired = clamp((0.42 - me.wind) / 0.42);
      if ((since += dt) > 0.25) {
        since = 0;
        me.trail.push([horse.at.x, horse.at.z, horse.gait]);
      }
      if (me.done) return;
      const f = fences[me.next];
      for (const n of out.news) {
        if (!n.log) {
          said(n);
          continue;
        }
        const mine = f && !f.water && n.fence === f.i;
        if (n.kind === 'refuse') {
          if (!mine) said({ kind: 'other', stop: true });
          else if (++stops >= 3) through('waved', { note: 'Waved on after three stops' });
          else said({ kind: 'stop', fence: me.next, look: f.look, note: n.note });
        } else if (mine) through(n.trouble > 0.42 ? 'rough' : n.neat ? 'neat' : 'clear', { note: n.note });
        else said({ kind: 'other' });
      }
      if (f && f.water && between(f, ROOM + 0.4)) through('neat', { note: '' });
      if (me.next >= fences.length && between(finish, FINISH)) {
        me.done = true;
        said({ kind: 'done' });
      }
      was = { x: horse.at.x, z: horse.at.z };
      me.late = me.done ? me.time - course.target : lateness();
    };
    /** What it all cost: [{ what, marks }]. A fence she never got to counts as much as three stops. */
    me.lost = () => {
      const n = (k) => me.marks.filter((m) => m.kind === k).length;
      const stopped = me.marks.reduce((a, m) => a + (m.kind === 'waved' ? 0 : m.stops), 0) + (me.done ? 0 : stops);
      return [
        { what: 'stops', n: stopped, marks: stopped * 7 },
        { what: 'waved', n: n('waved'), marks: n('waved') * 15 },
        { what: 'rough', n: n('rough'), marks: n('rough') * 2 },
        { what: 'missed', n: fences.length - me.next, marks: (fences.length - me.next) * 12 },
        { what: 'time', n: Math.round(me.time - course.target), marks: timeMarks(me.done ? me.time - course.target : Math.max(0, me.time - course.target)) },
      ].filter((l) => l.marks > 0);
    };
    me.score = () => Math.max(10, Math.round(100 - me.lost().reduce((a, l) => a + l.marks, 0)));
    return me;
  }
  /** How out of breath it is, in words. */
  const windOf = (w) => (w > 0.72 ? 'Fresh' : w > 0.42 ? 'Going well' : w > 0.2 ? 'Puffing' : 'Out of breath');

  Object.assign(H, { crossCourse, crossing, CROSS: { LEVELS, LOOKS, ROOM, FINISH, GRACE, timeMarks, windOf, survey, wayOver } });
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
