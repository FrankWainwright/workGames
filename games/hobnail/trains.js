// Hobnail: the trains of the Hoop, its halts, and how a truck gets onto a train and off again. No page code, so it also runs in
// Node (after rail.js, haul.js and life.js).
//
//   Hobnail.railFolk()                 rows for life.js: the halts, and every car of every train
//   const T = Hobnail.makeTrains(life) once everything is there (life.trains); T.step(dt) after everything has moved
//   T.sets                             the trains: { line, kind, name, now: { u, v, halt, wait, stood, next, in }, cars, door, flap }
//   T.board(halt)                      what the signs of a halt say: [{ line, set, in, to }], one for each line
//   T.next(set, n)                     the next halts of a train, with the seconds until it stands there
//   T.offer(truck)                     is the truck in front of a tray? { halt, line, side } or null
//   T.take(offer, to), T.trip          it goes onto the tray, up, over into the ferry wagon, and comes down at `to`. T.trip says how far
//                                      that is: 'line' (being lined up), 'up', 'wait', 'over', 'ride', 'off', 'down'
//   T.inside(p)                        the car this place is in or on top of; T.hit(p): is a train about to go through it?
//   Hobnail.railSolids()               the beams and the posts for solid.js
//   T.events                           since the last step: { kind: 'doors' | 'leaves' | 'stands' | 'hooks' | 'tray' | 'down', ... }
//
// A train is not one thing but seven, one after another on the same line, each a machine of its own. So each is straight and the train
// bends. Where they are follows from the time alone (rail.js), so nothing about a train is ever saved.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, min, max, abs, floor, hypot, PI } = Math, clamp = (v, a, b) => min(b, max(a, v)), wrap = (a) => Math.atan2(sin(a), cos(a)), ease = (k) => ((k = clamp(k, 0, 1)), k * k * (3 - 2 * k)), RAD = PI / 180;
  /** From nose to tail; -1 looks backwards. The ferry wagon is always the middle one, because that is the one that stands at the trays. */
  const KINDS = { swift: { name: 'Whipsaw', cars: [['whipsaw', 1], ['coach', 1], ['coach', 1], ['ferry', 1], ['coach', 1], ['coach', 1], ['whipsaw', -1]] }, goods: { name: 'Drover', cars: [['drover', 1], ['boxwagon', 1], ['flaskwagon', 1], ['ferry', 1], ['flaskwagon', -1], ['boxwagon', -1], ['drover', -1]] } };
  /** Metres from the middle of a car to its coupling, forward and backward. */
  const ENDS = { whipsaw: [18, 15.1], drover: [18, 15.1], coach: [14.2, 14.2], ferry: [14.2, 14.2], boxwagon: [13.2, 13.2], flaskwagon: [13.2, 13.2] };
  /** How many trains a line has, and which of them carry goods. */
  const MANY = 6, GOODS = [2, 5];
  /** Seconds: what the doors, the hooks and the trays take. FLOOR: of a wagon, over the beam; UP, LOW: the tray's rollers. */
  const T_ = { DOOR: 1.4, SHUT: 4, LINE: 3, UP: 9, OVER: 4.5, FLOOR: 1.3, UP_AT: 25.28, LOW: 0.08, X: 15, BEAM: 10 };

  function railFolk() {
    const R = H.rail(), rows = R.halts.map((h, i) => ({ is: 'halt', halt: h.id, name: `${h.name} Halt`, at: [h.x, h.z], y: h.ground, yaw: h.yaw, still: true, t: i * 11.3 }));
    for (const line of R.lines) for (let k = 0; k < MANY; k++) {
      const kind = GOODS.includes(k) ? 'goods' : 'swift', K = KINDS[kind], late = ((k + (line.id === 'back' ? 0.5 : 0)) * line.lap) / MANY, set = { id: `${line.id} ${k + 1}`, line, kind, name: K.name, t: late, now: line.time(late), cars: [], door: 0, flap: 0, load: 0 }, mid = K.cars.findIndex((c) => c[0] === 'ferry');
      const off = K.cars.map(() => 0), gap = (a, b) => ENDS[a[0]][a[1] > 0 ? 1 : 0] + ENDS[b[0]][b[1] > 0 ? 0 : 1]; for (let i = mid - 1; i >= 0; i--) off[i] = off[i + 1] + gap(K.cars[i], K.cars[i + 1]); for (let i = mid + 1; i < off.length; i++) off[i] = off[i - 1] - gap(K.cars[i - 1], K.cars[i]);
      set.nose = off[0] + 17.7; set.tail = off[off.length - 1] - 17.7; K.cars.forEach(([is, way], i) => rows.push({ is, set, off: off[i], turn: way < 0 ? PI : 0, lead: i === 0, name: K.name, at: [0, 0], y: 0, t: k * 5 + i }));
    }
    return rows;
  }

  /** One step of a car: where the timetable says. */
  function ride(a, dt) {
    const S = a.set, p = S.line.at(S.now.u + a.off), k = a.turn ? -1 : 1; a.x = p.x; a.y = p.y + 0.012 * sin(a.t * 3.1 + a.off); a.z = p.z; a.yaw = wrap(p.yaw + a.turn); a.pitch = p.pitch * k; a.roll = p.roll * k; a.pace = S.now.v; a.t += dt; a.place();
  }
  const DO = {
    coach(a) { const d = 1.72 * ease(a.set.door); a.rig.set('door 1', d).set('door 2', d); },
    ferry(a) { const d = 84 * ease(a.set.load); for (let i = 1; i <= 4; i++) a.rig.set(`hook left ${i}`, d).set(`hook right ${i}`, d); },
    nose(a) { for (let i = 1; i <= 2; i++) a.rig.set(`flap left ${i}`, -64 * a.set.flap).set(`flap right ${i}`, -64 * a.set.flap); },
    halt(a, t) { // two lifts, one up while the other is down; the trays go where they are wanted
      const L = 25.22, q = (o) => { const w = (((t / 30 + o) % 1) + 1) % 1; return L * (w < 0.5 ? ease((w - 0.16) / 0.3) : 1 - ease((w - 0.66) / 0.3)); }; const W = a.tray || (a.tray = { left: 0, right: 0 }); a.rig.set('lift 1', q(0)).set('lift 2', q(0.5)).set('tray left', 25.2 * ease(W.left)).set('tray right', 25.2 * ease(W.right)).set('dish', (t * 0.04) % 1);
    },
  };
  DO.whipsaw = DO.drover = DO.nose;

  function makeTrains(life) {
    const R = H.rail(), sets = [...new Set(life.all.filter((a) => a.set).map((a) => a.set))], halts = new Map(life.all.filter((a) => a.id === 'halt').map((a) => [a.halt, a])), truck = life.find('burrow'), haul = () => life.haul, T = { R, sets, halts, events: [], trip: null };
    for (const S of sets) { S.cars = life.all.filter((a) => a.set === S); S.ferry = S.cars.find((a) => a.id === 'ferry'); S.lead = S.cars[0]; }
    const calls = (S, id) => S.line.when(id, S.t), trayOf = (line) => (line.id === 'out' ? 'left' : 'right'), sideOf = (line) => (line.id === 'out' ? 1 : -1);
    T.next = (S, n = 3) => S.line.stops.map((h) => ({ halt: h, in: calls(S, h.id) })).filter((q) => q.in > 0).sort((a, b) => a.in - b.in).slice(0, n);
    T.board = (id) => R.lines.map((line) => { let b = null; for (const S of sets) { if (S.line !== line) continue; const w = calls(S, id); if (!b || w < b.in) b = { line, set: S, in: w }; } b.wait = b.in ? 0 : b.set.now.wait; const L = line.stops; b.to = L[(L.findIndex((h) => h.id === id) + 1) % L.length]; return b; });
    /** Seconds from the doors closing at one halt until they open at another. */
    T.takes = (line, a, b) => line.takes(a, b);

    // ---------------------------------------------------------------- a truck on a tray
    /** How long the truck is with what it pulls: its middle, seen from the truck. */
    const mid = () => (haul() && haul().hooked ? -7 : -2.6), dray = () => (haul() && haul().hooked ? haul().a : null);
    T.offer = (reach = 1) => {
      if (T.trip || !truck || (haul() && haul().busy)) return null; const m = truck.world([0, 0, mid()]);
      for (const [id, a] of halts) { if (hypot(m[0] - a.x, m[2] - a.z) > 60) continue; const q = a.local(m), s = q[0] > 0 ? 1 : -1; if (abs(q[0] - T_.X * s) < 9 * reach && abs(q[2]) < 26 * reach && abs(q[1]) < 5) return { halt: id, name: a.name, line: R.lines.find((l) => sideOf(l) === s), side: s }; } return null;
    };
    /** Stands the truck and its wagon on something that carries them: x, y and the middle in the metres of the carrier. */
    function stand(c, x, y, turn) {
      const s = cos(turn) < 0 ? -1 : 1, z = -mid() * s, put = (a, z_) => { const p = c.world([x, y, z_]); a.x = p[0]; a.y = p[1]; a.z = p[2]; a.yaw = wrap(c.yaw + turn); a.pitch = c.pitch * s; a.roll = c.roll * s; a.place(); };
      put(truck, z); const W = dray(); if (W) { put(W, z - 14.54 * s); haul().settle(); }
    }
    const STILL = ['hitch', 'trailer', 'front steer left', 'front steer right', 'steering wheel', 'front arm left', 'front arm right', 'back arm left', 'back arm right', 'trailer arm left', 'trailer arm right'];
    T.take = (o, to) => {
      if (T.trip || !o) return false; const a = halts.get(o.halt), W = dray(), at = (b) => { const q = a.local([b.x, b.y, b.z]); return { q, yaw: wrap(b.yaw - a.yaw), pitch: b.pitch, roll: b.roll }; }; const from = at(truck), turn = cos(from.yaw) < 0 ? PI : 0;
      T.trip = { state: 'line', k: 0, halt: o.halt, line: o.line, side: o.side, to, turn, from, was: Object.fromEntries(STILL.map((j) => [j, truck.rig.get(j) || 0])), dray: W ? at(W) : null, bar: W ? W.rig.get('drawbar') : 0, set: null }; return true;
    };
    /** Changes where it gets off, or takes it down again while it still waits. */
    T.change = (to) => { const q = T.trip; if (q && to !== q.halt) q.to = to; }; T.cancel = () => { const q = T.trip; if (q && (q.state === 'up' || q.state === 'wait')) { q.state = 'down'; q.at = q.halt; q.k = 0; return true; } return false; };
    /** Where the truck would stand if it came down now: what is saved while it is on its way. */
    T.landed = () => { const q = T.trip; if (!q) return null; const a = halts.get(q.state === 'line' || q.state === 'up' || q.state === 'wait' ? q.halt : q.to), s = cos(q.turn) < 0 ? -1 : 1, z = -mid() * s, p = a.world([T_.X * q.side, 0, z]), d = a.world([T_.X * q.side, 0, z - 14.54 * s]), yaw = wrap(a.yaw + q.turn); return { truck: [p[0], p[2], yaw, 0, 0], dray: dray() ? [d[0], d[2], yaw, 1] : null }; };
    /** What the driver reads while he waits or rides. */
    T.tells = () => { const q = T.trip; if (!q) return null; const to = R.halts.find((h) => h.id === q.to).name; if (q.state === 'line') return { text: 'The tray pulls the truck straight', about: '' }; if (q.state === 'up') return { text: `Up to the platform, for ${to}`, about: '' }; if (q.state === 'wait') { const b = T.board(q.halt).find((v) => v.line === q.line); return { text: b.in ? 'The train comes in' : 'The train is here', in: b.in, about: `To ${to}` }; } if (q.state === 'over') return { text: 'Onto the ferry wagon', about: `To ${to}` }; if (q.state === 'ride') return { text: `${to} in`, in: calls(q.set, q.to), about: '' }; return { text: q.state === 'off' ? 'Off the train' : 'Down to the ground', about: to }; };

    function trip(dt) {
      const q = T.trip; if (!q) return; const a = halts.get(q.at || (q.state === 'off' || q.state === 'down' ? q.to : q.halt)), side = trayOf(q.line), W = dray(), X = T_.X * q.side, tray = (h) => 0.08 + (h.rig.get(`tray ${side}`) || 0), say = (kind, more) => T.events.push({ kind, trip: q, at: [truck.x, truck.y, truck.z], ...more });
      if (q.state === 'line') { // pulled straight by the magnets under the tray, a hand's breadth over the ground
        q.k = min(1, q.k + dt / T_.LINE); const k = ease(q.k), m = (u, v) => u + (v - u) * k, s = cos(q.turn) < 0 ? -1 : 1, z = -mid() * s, lift = 0.35 * sin(PI * q.k);
        const slide = (b, f, zz) => { const p = a.world([m(f.q[0], X), 0, m(f.q[2], zz)]); b.x = p[0]; b.z = p[2]; b.y = m(a.y + f.q[1], a.y + T_.LOW) + lift; b.yaw = wrap(a.yaw + f.yaw + wrap(q.turn - f.yaw) * k); b.pitch = m(f.pitch, 0); b.roll = m(f.roll, 0); b.place(); };
        slide(truck, q.from, z); for (const j of STILL) truck.rig.set(j, q.was[j] * (1 - k)); truck.rig.pose(); if (W && q.dray) { slide(W, q.dray, z - 14.54 * s); W.rig.set('drawbar', q.bar * (1 - k)); for (const j of ['front arm left', 'front arm right', 'back arm left', 'back arm right']) W.rig.set(j, (W.rig.get(j) || 0) * (1 - k)); W.rig.pose(); haul().settle(); }
        if (q.k >= 1) { q.state = 'up'; q.k = 0; say('tray', { up: true }); }
      } else if (q.state === 'up') { a.want[side] = 1; stand(a, X, tray(a), q.turn); if (a.tray[side] >= 1) { q.state = 'wait'; q.k = 0; say('stands', {}); } }
      else if (q.state === 'wait') { a.want[side] = 1; stand(a, X, tray(a), q.turn); const S = sets.find((s) => s.line === q.line && s.now.halt && s.now.halt.id === q.halt && s.now.stood > 1 && s.now.wait > T_.OVER + 4); if (S) { q.set = S; q.state = 'over'; q.k = 0; } }
      else if (q.state === 'over') { a.want[side] = 1; q.k = min(1, q.k + dt / T_.OVER); const k = ease(q.k); stand(a, X + (T_.BEAM - T_.X) * q.side * k, tray(a) + (24 + T_.FLOOR - 0.08 - 25.2) * k, q.turn); if (q.k >= 1) { q.state = 'ride'; q.k = 0; q.on = wrap(truck.yaw - q.set.ferry.yaw); q.on = cos(q.on) < 0 ? PI : 0; say('hooks', { on: true }); } }
      else if (q.state === 'ride') { const S = q.set, to = halts.get(q.to); S.load = min(1, S.load + dt / 1.2); stand(S.ferry, 0, T_.FLOOR, q.on); if (calls(S, q.to) < 26) to.want[side] = 1; if (S.now.halt && S.now.halt.id === q.to && S.now.stood > 1 && to.tray[side] >= 1) { q.state = 'off'; q.k = 0; q.turn = cos(truck.yaw - to.yaw) < 0 ? PI : 0; say('hooks', { on: false }); } }
      else if (q.state === 'off') { a.want[side] = 1; q.set.load = max(0, q.set.load - dt / 1.2); q.k = min(1, q.k + dt / T_.OVER); const k = 1 - ease(q.k); stand(a, X + (T_.BEAM - T_.X) * q.side * k, tray(a) + (24 + T_.FLOOR - 0.08 - 25.2) * k, q.turn); if (q.k >= 1) { q.set.load = 0; q.state = 'down'; q.k = 0; say('tray', { up: false }); } }
      else if (q.state === 'down') { a.want[side] = 0; stand(a, X, tray(a), q.turn); if (a.tray[side] <= 0) { T.trip = null; say('down', { halt: q.at || q.to }); } }
    }

    for (const a of halts.values()) { a.want = { left: 0, right: 0 }; a.tray = a.tray || { left: 0, right: 0 }; }
    /** Before anything moves: the clock of every train. */
    T.tick = (dt) => {
      T.events.length = 0; for (const a of halts.values()) for (const s of ['left', 'right']) { a.tray[s] += clamp(a.want[s] - a.tray[s], -dt / T_.UP, dt / T_.UP); a.want[s] = 0; }
      for (const S of sets) { const was = S.now; S.t += dt; const n = (S.now = S.line.time(S.t)), hard = dt ? (was.v - n.v) / dt : 0; S.door = n.halt ? min(clamp((n.stood - 0.6) / T_.DOOR, 0, 1), clamp((n.wait - T_.SHUT + T_.DOOR) / T_.DOOR, 0, 1)) : 0; S.flap += clamp((!n.halt && hard > 1 && n.v > 25 ? 1 : 0) - S.flap, -dt * 0.8, dt * 1.6); if (n.halt && !was.halt) T.events.push({ kind: 'stands', set: S, halt: n.halt }); if (!n.halt && was.halt) T.events.push({ kind: 'leaves', set: S, halt: was.halt }); }
    };
    T.step = (dt) => trip(dt);

    // ---------------------------------------------------------------- somebody on foot
    const box = (a, p, grow, up) => { const q = a.local(p), [lo, hi] = a.model.box; return abs(q[0]) < hi[0] + grow && q[1] > 0.6 && q[1] < hi[1] + up && q[2] > lo[2] - grow && q[2] < hi[2] + grow; };
    const close = (p, f) => { for (const S of sets) { const c = S.ferry; if (hypot(p[0] - c.x, p[2] - c.z) > 260 || abs(p[1] - c.y) > 60) continue; for (const a of S.cars) if (f(a)) return a; } return null; };
    T.inside = (p) => close(p, (a) => box(a, p, 0.9, 4));
    T.hit = (p) => close(p, (a) => a.pace > 4 && box(a, [p[0], p[1] + 0.8, p[2]], 0.15 + a.pace * 0.02, 0.2));
    /** The wind of a train that goes by, metres a second, and which way. */
    T.wind = (p) => { let w = [0, 0, 0]; close(p, (a) => { if (a.pace < 12) return false; const q = a.local(p), l = abs(q[0]), z = q[2]; if (l < 14 && abs(z) < 24 && q[1] > -8 && q[1] < 12) { const k = a.pace * 0.09 * (1 - l / 14), f = a.turn ? -1 : 1; w = [w[0] + sin(a.yaw) * f * k, 0, w[2] + cos(a.yaw) * f * k]; } return false; }); return w; };
    return T;
  }
  /** The line as something to stand on, to hook a line gun to and to bump into: pieces of half a kilometre that solid.js takes for
   *  machines that never move. Gives [{ actor, rows, index }]. */
  function railSolids() {
    const R = H.rail(), out = [], N = Math.round(R.L / 500), per = Math.round(R.L / N / 12.5), l = R.L / N / per;
    for (let c = 0; c < N; c++) {
      const u0 = (c * R.L) / N, o = R.mid(u0 + R.L / N / 2), pos = [], index = [], v = (p) => (pos.push(p[0] - o.x, p[1] - o.y, p[2] - o.z), pos.length / 3 - 1), tube = (A, B, caps) => { const a = A.map(v), b = B.map(v), n = a.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; index.push(a[i], a[j], b[j], a[i], b[j], b[i]); } if (caps) for (let i = 1; i + 1 < n; i++) index.push(a[0], a[i], a[i + 1], b[0], b[i + 1], b[i]); };
      const ring = (p, w, y0, y1) => { const a = cos(p.yaw), b = sin(p.yaw), r = p.roll || 0, e = cos(r), f = sin(r); return [[-w, y0], [w, y0], [w, y1], [-w, y1]].map(([x, y]) => { const X = x * e - y * f, Y = x * f + y * e; return [p.x + X * a, p.y + Y, p.z - X * b]; }); };
      for (const L of R.lines) for (let i = 0; i < per; i++) { const s = L.sign, a = L.at(s > 0 ? u0 + i * l : R.L - u0 - i * l), b = L.at(s > 0 ? u0 + (i + 1) * l : R.L - u0 - (i + 1) * l); if (s < 0) for (const q of [a, b]) { q.yaw += PI; q.roll = -q.roll; } tube(ring(a, 1.5, -0.5, 0), ring(b, 1.5, -0.5, 0)); tube(ring(a, 0.55, -2.3, -0.5), ring(b, 0.55, -2.3, -0.5)); }
      for (const p of R.posts) { if (p.u < u0 || p.u >= u0 + R.L / N) continue; const a = cos(p.yaw), b = sin(p.yaw), h = p.y - p.ground, F = H.TRAIN.fat(h), at = (x, y, z) => [p.x + x * a + z * b, p.y + y, p.z - x * b + z * a], sq = (w, d, y) => [at(-w, y, -d), at(w, y, -d), at(w, y, d), at(-w, y, d)]; tube(sq(2.5 * F, 1.5 * F, -h - 3), sq(1.5 * F, 1.05 * F, -4), true); tube(sq(p.wide + 1.9, 1.0, -3.6), sq(p.wide + 1.9, 1.0, -2.35), true); }
      let r = 0; for (let i = 0; i < pos.length; i += 3) r = max(r, hypot(pos[i], pos[i + 1], pos[i + 2]));
      const one = H.math.one(), m = H.math.one(); m[12] = o.x; m[13] = o.y; m[14] = o.z; const inv = H.math.one(); H.math.back(m, inv); const model = { id: 'hoop ' + c, title: 'The Hoop', bones: ['root'], move: {}, ladders: [], tall: 2, box: [[-r, -r, -r], [r, r, r]], parts: [['beams', 'metal', 0, 0, 0, index.length / 3, 0]] };
      out.push({ actor: { id: 'hoop', name: 'The Hoop', model, rig: { bone: [one], index: { root: 0 } }, x: o.x, y: o.y, z: o.z, yaw: 0, R: r, tall: 2, m, inv, world: (p) => H.math.point(m, p), local: (p) => H.math.point(inv, p) }, rows: { pos: Float32Array.from(pos) }, index: Uint32Array.from(index) });
    }
    return out;
  }
  /** How much stouter a tall post is. */
  const fat = (h) => 0.85 + min(h, 130) / 95;
  Object.assign(H, { railSolids, railFolk, makeTrains, TRAIN: { fat, ride, DO, KINDS, T: T_, MANY } });
})();
