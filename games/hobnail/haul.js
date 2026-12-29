// Hobnail: what the Dray carries, for whom, and the crane that lifts it. No page code, so it also runs in Node (after chain.js;
// makeLife makes one, as life.haul).
//
//   haul.look()                  what the crane could do from where it stands: { load, put }, each { is, n, text } or null
//   haul.load(); haul.put()      start on it. Pressed again: it stops when the piece on the hook is down
//   haul.step(dt)                the crane, the workshops and the Sleeper's crew (life.step does this)
//   haul.busy                    the crane is not folded: the truck has to stand still
//   haul.orders                  who waits for what; haul.job: the one being worked on (haul.follow(i) picks it)
//   haul.goal()                  where to go next for it, and what for, in words
//   haul.save()                  everything, so that nothing is lost between two evenings
//
// The goal: the Sleeper waits for seven PARTS. Each is built in a town that lacks something for it. Bring that to its slip, wait
// until the part is done, take it to the landing at the Sleeper's left boot, and his crew closes one more piece of him.
//
// A thing is in one place only: in a store, on the hook, on the bed, on the ground, on a slip, at the landing, or in the Sleeper.
// Two layers fit on the bed, each of one kind: one stack of boards, or three loads of iron. A part needs the bed for itself.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, atan2, acos, PI, min, max, abs, hypot, sqrt, sign, round, ceil } = Math, clamp = (v, a, b) => min(b, max(a, v)), wrap = (a) => atan2(sin(a), cos(a)), RAD = PI / 180;

  /** What the crane can lift: metres across, up and along, tonnes, and how many fit into a layer. */
  const LOADS = { boards: { w: 2.21, h: 1.42, l: 6.1, t: 7, side: 1 }, pigs: { w: 1.75, h: 0.8, l: 2.01, t: 5, side: 3 } };
  /** The seven parts, in the order of the orders in places.js. h: how high it is; does: what it is for; done: what one sees of it. at: where
   *  the crew takes it, in the Sleeper's own metres. */
  const PARTS = {
    bearing: { name: 'shoulder bearing', h: 1.5, does: 'It carries his left arm', done: 'His left shoulder has its bearing. The plates go onto the arm', at: [118, 150, 10] },
    drum: { name: 'cable drum', h: 1.9, does: 'It winds the ropes of his left hand', done: 'The drum is in. His left hand gets its plates', at: [66, 132, 124] },
    lens: { name: 'eye glass', h: 1.7, does: 'It is ground from ice that never thaws', done: 'The glass is in. His second eye opens', at: [26, 232, 56] },
    ram: { name: 'elbow ram', h: 1.3, does: 'It bends his left arm', done: 'The ram is in. The plates go onto his forearm', at: [118, 96, 66] },
    rib: { name: 'keel rib', h: 1.6, does: 'It holds his back up', done: 'The rib is in. His back closes from below', at: [88, 60, -50] },
    pump: { name: 'heart pump', h: 2.0, does: 'It pushes the oil round', done: 'The pump runs. There is light behind his ribs', at: [84, 112, -36] },
    gyro: { name: 'balance wheel', h: 1.9, does: 'It keeps him upright', done: 'The wheel spins. The last of his back closes', at: [80, 150, -16] },
  };
  for (const id in PARTS) Object.assign(PARTS[id], { part: true, w: 2.1, l: 6.0, t: 12, side: 1 });
  const sizeOf = (is) => LOADS[is] || PARTS[is], MIDDLE = -0.92, GAP = 2.15, UNDER = 0.67, JAW = 0.912, HANGS = 1.5, STAKES = 3.62, MAKE = 45, FIT = 40;
  const words = (n, is) => (PARTS[is] ? `the ${PARTS[is].name}` : is === 'boards' ? (n === 1 ? '1 stack of boards' : `${n} stacks of boards`) : n === 1 ? '1 load of iron' : `${n} loads of iron`), plain = (is) => (PARTS[is] ? PARTS[is].name : is === 'boards' ? 'boards' : 'iron');

  /** One number that goes to another as something heavy does: it gathers speed and brakes in time. */
  class Axis {
    constructor(at, fast, acc) { this.at = at; this.v = 0; this.fast = fast; this.acc = acc; }
    go(to, dt, fast = this.fast) { const e = to - this.at, want = sign(e) * min(fast, sqrt(2 * this.acc * 0.8 * abs(e)), abs(e) / max(dt, 1e-4)); this.v += clamp(want - this.v, -this.acc * 1.6 * dt, this.acc * 1.6 * dt); if (abs(e) < 0.004 && abs(this.v) < 0.12) { this.at = to; this.v = 0; } else this.at += this.v * dt; return this; }
    near(to, d) { return abs(to - this.at) < d; }
  }

  /** The crane of the Dray. Its place is said by three numbers: which way it points (phi, 0 is over the bed), how far out the pin of the
   *  grab is (r) and how high above the pin of the boom (h). */
  class Crane {
    constructor(a) {
      const M = a.model.move, d = (p, q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); this.a = a; this.P = [M.slew.at[0], M.boom.at[1], M.slew.at[2]]; this.A = d(M.boom.at, M.stick.at); this.B = d(M.stick.at, M.hang.at); this.E1 = M['reach 1'].hi; this.E = this.E1 + M['reach 2'].hi; this.lim = [M.boom.lo * RAD, M.boom.hi * RAD, M.stick.lo * RAD]; this.pin = M.hang.at;
      this.far = this.A + this.B + this.E - 0.2; this.phi = new Axis(0, 0.95, 1.3); this.r = new Axis(5.9, 3.2, 4.2); this.h = new Axis(-2, 3, 4.5); this.turn = new Axis(0, 1.6, 2.6); this.jaw = new Axis(0.2, 0.8, 4); this.out = new Axis(0, 1.5, 5); this.plumb = 0; this.dt = 0;
    }
    /** A place of the world, as the crane sees it. */
    see(p) { const q = this.a.local(p), x = q[0] - this.P[0], z = q[2] - this.P[2]; return { phi: atan2(-x, -z), r: hypot(x, z), h: q[1] - this.P[1] }; }
    /** The angles for a place, or null when it cannot get there. */
    solve(r, h) {
      const d = hypot(r, h), e = clamp(d + 0.3 - this.A - this.B, 0, this.E), L = this.B + e; if (d > this.A + L - 0.02) return null; const c = (this.A * this.A + d * d - L * L) / (2 * this.A * d), k = (this.A * this.A + L * L - d * d) / (2 * this.A * L); if (abs(c) > 1 || abs(k) > 1) return null;
      return { boom: atan2(h, r) + acos(c), stick: acos(k) - PI, e };
    }
    ok(r, h) { const s = this.solve(r, h); return !!s && s.boom < this.lim[1] && s.boom > this.lim[0] && s.stick > this.lim[2]; }
    /** Can it hold something at a world place, and get there from above? */
    can(p, clear) { const g = this.see(p); return abs(g.phi) < 2.8 && g.r > 2.1 && g.r < this.far && this.ok(g.r, g.h) && hypot(g.r, max(clear, g.h)) < this.far; }
    /** Puts the joints where the numbers say. */
    pose() {
      const R = this.a.rig, set = (k, v) => R.set(k, v / RAD), r = max(this.r.at, 1.9), s = this.solve(r, this.h.at) || { boom: 0.4, stick: -0.6, e: this.E }; set('slew', this.phi.at); const boom = clamp(s.boom, this.lim[0], this.lim[1]); set('boom', boom); set('stick', s.stick); R.set('reach 1', min(s.e, this.E1)); R.set('reach 2', max(0, s.e - this.E1));
      const m = this.a.inv, u = [m[4], m[5], m[6]], tilt = atan2(u[0] * sin(this.phi.at) + u[2] * cos(this.phi.at), u[1]); set('hang', -(boom + s.stick) + tilt * this.plumb); set('rotor', wrap(this.turn.at - this.phi.at)); R.set('jaw left', this.jaw.at); R.set('jaw right', this.jaw.at);
      for (const [n, x] of [['left', 1], ['right', -1]]) { R.set(`outrigger ${n}`, this.out.at * 0.95); const p = this.a.world([x * 1.42 + x * this.out.at * 0.95, 0, 3.55]), y = this.a.local([p[0], H.Land.foot(p[0], p[2], 0.85), p[2]])[1]; R.set(`jack ${n}`, clamp((this.out.at - 0.55) / 0.45, 0, 1) * clamp(0.5 - y, 0, 1.2)); }
      R.pose();
    }
    /** Where the pin of the grab is in the world. */
    at() { return this.a.world(this.pin, 'hang'); }
    get yaw() { return this.a.yaw + this.turn.at; }
    /** To a place of the world: up first, then over, then down. goal() gives the pin; yaw: how the load lies there; clear: the height it keeps
     *  until it is over the place. */
    *go(goal, yaw, clear) {
      while (true) {
        const dt = this.dt, g = this.see(goal()), off = hypot(wrap(g.phi - this.phi.at) * max(g.r, 1), g.r - this.r.at), over = off < 0.3, top = max(clear, g.h), up = this.h.at > top - 0.4, way = yaw - this.a.yaw, t = this.turn.at + wrap(2 * (way - this.turn.at)) / 2; // a load is the same turned half round
        this.h.go(over ? g.h : top, dt); if (up || over) { this.phi.go(g.phi, dt, min(0.95, 6 / max(3, this.r.at))); this.r.go(g.r, dt); this.turn.go(t, dt); } else { this.phi.go(this.phi.at, dt); this.r.go(this.r.at, dt); }
        if (off < 0.05 && this.h.near(g.h, 0.03) && abs(this.turn.at - t) < 0.02 && abs(this.phi.v) + abs(this.h.v) < 0.25) return; yield;
      }
    }
    *wait(s) { for (let t = 0; t < s; t += this.dt) yield; }
    *jaws(to) { while (!this.jaw.near(to, 0.012)) { this.jaw.go(to, this.dt); yield; } this.jaw.v = 0; }
  }

  H.makeHaul = (life, saved) => {
    const chain = life.chain, a = life.all.find((q) => q.id === 'dray'), truck = life.all.find((q) => q.id === 'burrow'), giant = life.all.find((q) => q.id === 'sleeper'), P = H.PLACES, L = H.Land, FLOOR = a.model.bed.y + 0.01, near = (q, r = 40) => hypot(q.x - a.x, q.z - a.z) < r;
    const crane = new Crane(a), haul = { a, crane, bed: [], loose: [], hooked: true, pace: 0, events: [], things: [], job: 0, landed: null, fit: {}, told: 0, sit: (x, z) => !chain.solid(x, z, L.at(x, z) + 0.5, 1.5) };

    // ------------------------------------------------------------ things: a few of each kind that wait until they are needed
    const pool = {}, thing = (is) => ({ is, x: 0, y: -900, z: 0, yaw: 0, pitch: 0, roll: 0, size: 0, cut: 99, dye: 0, gone: 0, going: 0, seed: 1 }); for (const [is, n] of [['boards', 8], ['pigs', 18]]) pool[is] = Array.from({ length: n }, () => thing(is)); for (const is in PARTS) pool[is] = [thing(is)]; haul.things = Object.values(pool).flat(); chain.things.push(...haul.things);
    const fresh = (is) => { const q = pool[is].find((v) => !v.size); if (q) Object.assign(q, { size: 1, cut: 99, pitch: 0, roll: 0, where: '' }); return q; }, gone = (q) => { q.size = 0; q.y = -900; q.where = ''; };

    // ------------------------------------------------------------ the bed
    const layers = () => { const o = [[], []]; for (const q of haul.bed) o[q.slot[0]].push(q); return o; }, on = (is) => haul.bed.reduce((n, q) => n + (q.is === is ? 1 : 0), 0);
    /** Where the next piece of a kind goes: [layer, place], or null. */
    function room(is) {
      const s = sizeOf(is), [lo, hi] = layers(); if (s.part) return haul.bed.length ? null : [0, 0]; if (lo.length && sizeOf(lo[0].is).part) return null; const free = (l) => { for (let i = 0; i < s.side; i++) if (!l.some((q) => q.slot[1] === i)) return i; return -1; };
      if (!lo.length) return [0, 0]; if (!hi.length && lo[0].is === is && free(lo) >= 0) return [0, free(lo)]; if (lo.length < sizeOf(lo[0].is).side) return null; if (!hi.length) return [1, 0]; return hi[0].is === is && free(hi) >= 0 ? [1, free(hi)] : null;
    }
    const spot = (is, [k, i]) => { const under = k ? layers()[0][0] : null; return [0, FLOOR + (under ? sizeOf(under.is).h : 0), MIDDLE + (sizeOf(is).side === 3 ? GAP * (1 - i) : 0)]; }, high = () => { let y = FLOOR; for (const l of layers()) if (l.length) y += sizeOf(l[0].is).h; return y; };
    /** What it all weighs, in tonnes. */
    Object.defineProperty(haul, 'weight', { configurable: true, get: () => haul.bed.reduce((n, q) => n + sizeOf(q.is).t, 0) });
    const ride = (q) => { const p = a.world(spot(q.is, q.slot)); q.x = p[0]; q.y = p[1]; q.z = p[2]; q.yaw = a.yaw + (q.half || 0); q.pitch = q.half ? -a.pitch : a.pitch; q.roll = q.half ? -a.roll : a.roll; };

    // ------------------------------------------------------------ orders: one for each part. state: 0 it waits for goods, 1 it is being made, 2 it lies ready, 3 it is on its way, 4 it is in him
    haul.orders = P.slips.map((s, i) => { const t = P.town(s.town), act = life.all.find((q) => q.id === 'slip' && q.town === s.town), o = { ...s, i, name: t.name, state: 0, t: 0, a: act, stock: {} }; for (const is in s.eats) (o.stock[is] = chain.stores[`${s.town} slip ${is}`]).order = o; act.order = o; return o; });
    const lies = (o) => o.a.world([-1.5, 0.92, 0]), needs = (o, is) => (o.state || !o.eats[is] ? 0 : o.stock[is].room), wanted = (is) => { const o = haul.orders[haul.job]; return o ? max(0, needs(o, is) - on(is)) : 0; };
    haul.needs = needs; haul.on = on; haul.words = words; haul.plain = plain;
    haul.follow = (i) => { haul.job = clamp(i, 0, haul.orders.length - 1); haul.told = 0; };
    function make(o, dt) { // the bridge goes along the slip and leaves the part behind it, and what it is made of gets less
      if (o.state === 0 && Object.values(o.stock).every((s) => !s.slots.some((q) => q.is !== 1))) { o.state = 1; o.t = 0; o.item = fresh(o.part); o.item.where = 'slip'; haul.events.push({ kind: 'start', o }); }
      if (o.state === 1) { o.t += dt; const k = min(1, o.t / MAKE), all = Object.values(o.stock).reduce((n, s) => n + s.cap, 0); let left = ceil(all * (1 - k / 0.8)); for (const s of Object.values(o.stock)) { const n = clamp(left, 0, s.cap); left -= n; while (s.n > n) s.take(s.hold()); } o.item.cut = -3.4 + 6.8 * k; if (k >= 1) { o.state = 2; o.item.cut = 99; haul.events.push({ kind: 'made', o }); } }
      if (o.item && o.item.where === 'slip') { const p = lies(o); Object.assign(o.item, { x: p[0], y: p[1], z: p[2], yaw: o.a.yaw }); }
    }

    // ------------------------------------------------------------ the landing at his boot, and what happens there
    const late = []; // the lifters work before the wagon does, so what they say waits for its turn
    const LAND = P.landing, deck = () => giant.world(LAND.at), up = (q) => { const p = giant.world(PARTS[q.is].at); return p; }, order = (is) => haul.orders.find((o) => o.part === is);
    /** For the lifters of Clinker: the part that waits on the landing goes up. */
    haul.fetch = (town) => { const q = haul.landed; if (town !== 'clinker' || !q || q.way) return null; q.way = true; const h = sizeOf(q.is).h; return { good: q.is, thing: q, hook: h + 0.5, big: 1.7, a: { at: () => [q.x, q.y, q.z], yaw: q.yaw, done: () => { haul.landed = null; q.where = 'air'; } }, b: { at: () => up(q), yaw: giant.yaw, done: () => { q.way = false; gone(q); const o = order(q.is); o.state = 4; o.t = 0; o.item = null; haul.fit[q.is] = 0; late.push({ kind: 'in', o }); } } }; };
    Object.defineProperty(haul, 'fitted', { get: () => haul.orders.filter((o) => o.state === 4).length }); haul.awake = 0;

    // ------------------------------------------------------------ what can be lifted, and where to
    const top = (p) => a.local(p)[1] - crane.P[1], pinOver = (p, is) => [p[0], p[1] + sizeOf(is).h + UNDER, p[2]], clearOf = (tops, is) => max(STAKES - crane.P[1], ...tops) + max(HANGS, is ? sizeOf(is).h + UNDER : 0) + 0.25;
    const heapTop = (s) => { let y = -1e9, h = 0; for (const q of s.slots) if (q.is) { y = max(y, q.y); h = sizeOf(s.good) ? sizeOf(s.good).h : 1.7; } return y > -1e9 ? top([s.x, y + h, s.z]) : -9; };
    const layer = (s) => H.GOODS[s.good].across ? (s.across || H.GOODS[s.good].across) * (s.along || H.GOODS[s.good].along) : 1;
    const heaps = (slip) => Object.values(chain.stores).filter((s) => LOADS[s.good] && !!s.slip === slip && near(s));
    const can = (at, is, tops) => crane.can(pinOver(at, is), clearOf(tops, is));
    /** Everything within reach of one kind, nearest first: { is, at(), yaw, hold(), done() }. */
    function sources(is) {
      const o = [], S = sizeOf(is); for (const q of haul.loose) if (q.is === is && can([q.x, q.y, q.z], is, [])) o.push({ is, d: 0, at: () => [q.x, q.y, q.z], yaw: q.yaw, tops: [], q, done: () => { haul.loose.splice(haul.loose.indexOf(q), 1); return q; } });
      if (S.part) { const w = order(is); if (w.state === 2 && w.item.where === 'slip' && can(lies(w), is, [top(lies(w)) + 1.4])) o.push({ is, d: 0, at: () => lies(w), yaw: w.a.yaw, tops: [top(lies(w)) + 1.4], q: w.item, done: () => { w.state = 3; return w.item; } }); return o; }
      for (const s of heaps(false)) { if (s.good !== is) continue; const n = layer(s), t = heapTop(s); s.slots.forEach((q, i) => { if (q.is !== 1 || (s.slots[i + n] && s.slots[i + n].is) || !can([q.x, q.y, q.z], is, [t])) return; o.push({ is, d: crane.see([q.x, q.y, q.z]).r - q.y * 3, at: () => [q.x, q.y, q.z], yaw: q.yaw, tops: [t], hold: () => { q.is = 2; }, done: () => { s.take(i); return fresh(is); } }); }); }
      return o.sort((p, q) => p.d - q.d);
    }
    /** Where a piece could go from here. where: 'slip', 'landing', 'heap' or 'ground'. */
    function places(is, where) {
      const o = [], S = sizeOf(is), into = (s, w) => { const n = layer(s), t = heapTop(s); s.slots.forEach((q, i) => { if (q.is || (i >= n && s.slots[i - n].is !== 1) || !can([q.x, q.y, q.z], is, [t])) return; o.push({ is, where: w, s, d: i, at: () => [q.x, q.y, q.z], yaw: q.yaw, tops: [t], hold: () => { q.is = 3; }, done: (v) => { s.fill(i, [v.x, v.y, v.z, v.yaw], 0.2); gone(v); } }); }); };
      if (where === 'slip' && !S.part) for (const w of haul.orders) if (!w.state && w.eats[is] && near(w.a)) into(w.stock[is], 'slip');
      if (where === 'landing' && S.part && !haul.landed && near({ x: deck()[0], z: deck()[2] })) { const p = deck(); if (can(p, is, [top(p) + 1.2])) o.push({ is, where, d: 0, at: deck, yaw: giant.yaw + LAND.yaw, tops: [top(p) + 1.2], done: (v) => { haul.landed = v; v.where = 'landing'; v.half = 0; const w = order(v.is); w.state = 3; haul.events.push({ kind: 'landed', o: w }); } }); }
      if (where === 'heap' && !S.part) for (const s of heaps(false)) if (s.good === is) into(s, 'heap');
      if (where === 'ground') { const g = ground(is); if (g) o.push(g); }
      return o.sort((p, q) => p.d - q.d);
    }
    /** A flat, dry and empty piece of ground beside the wagon, off the road. */
    function ground(is) {
      const S = sizeOf(is); for (const r of [5.4, 7, 8.6]) for (const phi of [1.57, -1.57, 1.1, -1.1, 2.0, -2.0]) {
        const p = a.world([-sin(phi) * r, 0, crane.P[2] - cos(phi) * r]), x = p[0], z = p[2], c = cos(a.yaw), s = sin(a.yaw), at = (u, v) => [x + u * c + v * s, z - u * s + v * c], Y = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]].map(([i, j]) => { const q = at((i * S.w) / 2, (j * S.l) / 2); return L.wet(q[0], q[1]) > 0 ? -99 : L.at(q[0], q[1]); }), lo = min(...Y), hi = max(...Y); if (lo < -50 || hi - lo > 0.9 || L.road(x, z) < 7) continue;
        if (haul.loose.some((q) => hypot(q.x - x, q.z - z) < (sizeOf(q.is).l + S.l) / 2 + 0.4) || [-1, 0, 1].some((k) => { const q = at(0, (k * S.l) / 2.4); return !haul.sit(q[0], q[1]); })) continue; const y = (lo + hi) / 2; if (!can([x, y, z], is, [])) continue;
        return { is, where: 'ground', d: 0, at: () => [x, y, z], yaw: a.yaw, tops: [], done: (v) => { v.where = 'loose'; v.x = x; v.y = y; v.z = z; v.pitch = -atan2((Y[0] + Y[2] - Y[1] - Y[3]) / 2, S.l); v.roll = 0; haul.loose.push(v); } };
      } return null;
    }

    // ------------------------------------------------------------ what to do next
    const TOPS = () => { const [lo, hi] = layers(); return hi.length ? hi : lo; };
    /** The next piece to lift onto the bed. plan: { is, left } once it has begun. */
    function toLoad(plan) {
      if (!plan) { for (const is in PARTS) { const s = sources(is); if (s.length) return room(is) ? { ...s[0], n: 1, left: 1 } : { full: true, is, n: 0 }; } }
      if (plan) { if (plan.left <= 0) return null; const s = room(plan.is) ? sources(plan.is) : []; return s.length ? s[0] : null; }
      let best = null; for (const is in LOADS) { const s = sources(is); if (!s.length) continue; const w = wanted(is), fits = room(is), v = (w ? 0 : 100) + (fits ? 0 : 50) + s[0].d; if (!best || v < best.v) best = { ...s[0], v, n: s.length, left: w || 99, full: !fits }; } return best;
    }
    const WHERE = ['slip', 'landing', 'heap', 'ground'];
    function toPut(plan) { const T = TOPS(); if (!T.length) return null; const q = T[T.length - 1]; for (const w of plan ? [plan.where] : WHERE) { const s = places(q.is, w); if (s.length) return { ...s[0], q }; } return null; }
    /** Which way to move the wagon so that the crane gets to a place, in words. */
    const nearer = (p) => { const q = a.local(p), z = q[2] - crane.P[2]; return abs(q[0]) > 9.5 ? 'closer to it' : abs(q[0]) < 3.4 ? 'a little further away from it' : z > 0 ? 'a little further on' : 'back a little'; };
    /** In words, for the keys. */
    haul.look = () => {
      if (haul.busy || haul.pace > 0.6) return { load: null, put: null, busy: haul.busy, does: haul.does }; const l = toLoad(), p = toPut(), o = {};
      o.load = l && { is: l.is, can: !l.full, text: l.full ? (PARTS[l.is] ? `The ${plain(l.is)} needs an empty bed` : `The bed is full`) : PARTS[l.is] ? `Load ${words(1, l.is)}` : l.left < 99 ? `Load ${words(min(l.left, l.n), l.is)}` : `Load ${plain(l.is)}` };
      if (haul.bed.length) { const q = TOPS()[TOPS().length - 1], S = plain(q.is); o.put = p ? { is: q.is, where: p.where, can: true, text: p.where === 'slip' ? `Give the workshop ${words(min(TOPS().length, needs(p.s.order, q.is)), q.is)}` : p.where === 'landing' ? `Hand over ${words(1, q.is)}` : p.where === 'heap' ? `Put the ${S} on the heap` : `Set the ${S} down here` } : null; const w = haul.orders.find((r) => !r.state && near(r.a, 16) && Object.keys(r.eats).some((is) => needs(r, is) && on(is))); if (w && (!p || p.where !== 'slip')) { const v = Object.keys(w.eats).find((is) => needs(w, is) && TOPS()[0].is === is), e = v && w.stock[v].slots.find((k) => !k.is); o.note = e ? `The crane does not get to the workshop. Move ${nearer([e.x, e.y, e.z])}` : `The ${S} lies on top of what they need`; }
        if (PARTS[q.is] && (!p || p.where !== 'landing') && !haul.landed && near({ x: deck()[0], z: deck()[2] }, 26)) o.note = `The crane does not get to the landing. Move ${nearer(deck())}`; }
      if (!o.load) { const g = haul.goal(), v = haul.orders[haul.job]; if (g && g.is && !g.wait && near(g, 24)) o.note = `The crane does not get to the heap. Move ${nearer([g.x, a.y, g.z])}`; else if (v && v.state === 2 && !haul.bed.length && near(v.a, 24)) o.note = `The crane does not get to the ${PARTS[v.part].name}. Move ${nearer(lies(v))}`; }
      return o;
    };

    // ------------------------------------------------------------ the crane at work
    let run = null, stop = false; haul.does = '';
    const carry = (q) => { const p = crane.at(); q.x = p[0]; q.y = p[1] - UNDER - sizeOf(q.is).h; q.z = p[2]; q.yaw = crane.yaw + (haul.off || 0); q.pitch = q.roll = 0; };
    function* piece(from, to, slot) {
      const S = sizeOf(from.is), wide = max(0.02, S.w / 2 - JAW), tops = [...from.tops, ...to.tops]; if (from.hold) from.hold(); if (to.hold) to.hold(); yield* crane.jaws(min(0.55, wide + 0.18)); yield* crane.go(() => pinOver(from.at(), from.is), from.yaw, clearOf(from.tops)); yield* crane.jaws(wide); const q = from.done(); q.where = 'hook'; q.way = false; haul.hook = q; haul.off = wrap(from.yaw - crane.yaw); haul.events.push({ kind: 'grip', at: [q.x, q.y, q.z] }); yield* crane.wait(0.2);
      yield* crane.go(() => pinOver(to.at(), to.is), to.yaw + (PARTS[q.is] ? 0 : 0), clearOf(tops, q.is)); haul.hook = null; if (slot) { q.where = 'bed'; q.slot = slot; q.half = abs(wrap(q.yaw - a.yaw)) > PI / 2 ? PI : 0; haul.bed.push(q); ride(q); } else { if (abs(wrap(q.yaw - to.yaw)) > PI / 2) q.yaw = to.yaw + PI; else q.yaw = to.yaw; to.done(q); } haul.events.push({ kind: 'set', at: to.at(), hard: S.t / 12 }); yield* crane.jaws(min(0.55, wide + 0.18));
    }
    function* work(kind) {
      stop = false; haul.busy = true; while (!crane.out.near(1, 0.02) || crane.plumb < 1) { crane.out.go(1, crane.dt); crane.plumb = min(1, crane.plumb + crane.dt * 2); yield; } let plan = null, n = 0;
      while (!stop) {
        if (kind === 'load') { const j = toLoad(plan); if (!j || j.full) break; plan = plan || { is: j.is, left: j.left }; const slot = room(j.is); haul.does = `Loading ${plain(j.is)}`; yield* piece(j, { is: j.is, at: () => a.world(spot(j.is, slot)), get yaw() { return a.yaw; }, tops: [] }, slot); plan.left--; } else { const j = toPut(plan); if (!j) break; plan = plan || { where: j.where }; const q = j.q; haul.does = j.where === 'landing' ? 'Handing it over' : `Unloading ${plain(j.is)}`; yield* piece({ is: q.is, at: () => a.world(spot(q.is, q.slot)), get yaw() { return a.yaw + (q.half || 0); }, tops: [], done: () => { haul.bed.splice(haul.bed.indexOf(q), 1); return q; } }, j); if (j.where === 'ground') { if (!haul.bed.length || TOPS()[0].is !== q.is) break; } }
        n++;
      }
      haul.does = 'Folding the crane'; yield* fold(); haul.busy = false; haul.does = ''; haul.events.push({ kind: 'done', n, load: kind === 'load', full: kind === 'load' && plan && !room(plan.is) });
    }
    const rest = () => a.world([0, high() + UNDER + 0.04, crane.P[2] - 5.9]);
    function* fold() { yield* crane.go(rest, a.yaw, clearOf([])); yield* crane.jaws(0.17); while (!crane.out.near(0, 0.02) || crane.plumb > 0) { crane.out.go(0, crane.dt); crane.plumb = max(0, crane.plumb - crane.dt * 2); yield; } }
    const start = (kind) => { if (run) { stop = true; return false; } if (haul.pace > 0.6) return false; const j = kind === 'load' ? toLoad() : toPut(); if (!j || j.full) return false; run = work(kind); haul.busy = true; return true; };
    haul.load = () => start('load'); haul.put = () => start('put'); haul.halt = () => { stop = true; }; Object.defineProperty(haul, 'stopping', { get: () => stop });

    /** What is on the bed and on the hook goes with them. The truck asks for it too, after it has pulled the wagon along. */
    haul.settle = () => { for (const q of haul.bed) ride(q); if (haul.hook) carry(haul.hook); };
    haul.step = (dt) => {
      haul.events.length = 0; haul.events.push(...late.splice(0)); crane.dt = dt; if (run && dt > 0) { if (run.next().done) run = null; crane.pose(); }
      haul.settle(); for (const o of haul.orders) make(o, dt); if (haul.landed && !haul.landed.way) { const p = deck(); Object.assign(haul.landed, { x: p[0], y: p[1], z: p[2] }); }
      let all = 1; for (const o of haul.orders) if (o.state === 4) { o.t += dt; haul.fit[o.part] = min(1, o.t / FIT); all = min(all, haul.fit[o.part]); } else all = 0; if (all >= 1 && haul.awake < 1) { if (!haul.awake) haul.events.push({ kind: 'awake' }); haul.awake = min(1, haul.awake + dt / 12); }
    };

    // ------------------------------------------------------------ the next place to go for the job, and why
    const town = (id) => (id === 'cut' ? { ...P.mine, name: 'the Cut' } : P.town(id));
    /** Where goods of a kind lie that are not promised: the nearest heap to the truck, before all one with enough in it. */
    haul.nearest = (is, enough = 1) => { let b = null, d = 1e9; for (const s of Object.values(chain.stores)) { if (s.slip || s.good !== is || !s.have) continue; const l = hypot(s.x - truck.x, s.z - truck.z) + (s.have < enough ? 1e5 : 0); if (l < d) { d = l; b = s; } } const q = haul.loose.find((v) => v.is === is); if (q && hypot(q.x - truck.x, q.z - truck.z) < d) return { x: q.x, z: q.z, name: 'where you left it' }; return b && { x: b.x, z: b.z, name: town(b.town).name, have: b.have, store: b }; };
    haul.goal = () => {
      if (haul.awake) return null; const o = haul.orders[haul.job]; if (!o || o.state === 4) return null; const part = PARTS[o.part];
      if (o.state === 3) { const q = haul.bed.find((v) => v.is === o.part); if (q || haul.hook) { const p = deck(); return { x: p[0], z: p[2], sea: true, text: `Take the ${part.name} to the Sleeper`, about: 'The landing is at his left boot. The truck swims' }; } const l = haul.loose.find((v) => v.is === o.part); return l ? { x: l.x, z: l.z, text: `Fetch the ${part.name}`, about: 'It lies where you set it down' } : { x: deck()[0], z: deck()[2], text: `His crew takes the ${part.name} up`, about: '', wait: true }; }
      const at = { x: o.a.x, z: o.a.z }; if (o.state === 2) return { ...at, text: `Load the ${part.name}`, about: `It lies ready in ${o.name}` }; if (o.state === 1) return { ...at, text: `${o.name} builds the ${part.name}`, about: `${max(1, round(MAKE - o.t))} seconds to go`, wait: true };
      const lacks = Object.keys(o.eats).filter((is) => wanted(is) > 0), w = lacks.map((is) => ({ is, s: haul.nearest(is, wanted(is)) })).filter((v) => v.s).sort((p, q) => hypot(p.s.x - truck.x, p.s.z - truck.z) - hypot(q.s.x - truck.x, q.s.z - truck.z)), brings = Object.keys(o.eats).some((is) => needs(o, is) && on(is));
      const full = w.length && !room(w[0].is); if (w.length && !full) return { x: w[0].s.x, z: w[0].s.z, text: `Fetch ${words(wanted(w[0].is), w[0].is)}`, about: `The nearest: ${w[0].s.name}`, is: w[0].is }; if (brings) return { ...at, text: `Bring it to ${o.name}`, about: 'Stop beside the workshop' }; if (full) return { x: truck.x, z: truck.z, text: 'Make room on the wagon', about: 'It is full of something else', wait: true };
      return { ...at, text: `${o.name} waits for ${lacks.map(plain).join(' and ')}`, about: 'There is none anywhere right now', wait: true };
    };
    /** What a workshop needs, in words. */
    haul.asks = (o) => (o.state === 4 ? 'It is in him' : o.state === 3 ? 'Built, and on its way to him' : o.state === 2 ? 'Ready to be fetched' : o.state === 1 ? 'They are building it' : `Needs ${Object.keys(o.eats).filter((is) => needs(o, is)).map((is) => words(needs(o, is), is)).join(' and ')}`);

    /** To walk or drive into: what lies on the ground, on a slip or, for somebody on foot, on the bed. */
    haul.solid = (x, z, y, r, bed = true) => {
      for (const q of haul.things) { if (!q.size || q.where === 'hook' || q.where === 'air' || (q.where === 'bed' && !bed)) continue; const dx = x - q.x, dz = z - q.z; if (abs(dx) + abs(dz) > 7) continue; const S = sizeOf(q.is); if (y > q.y + S.h - 0.1 || y < q.y - 1.3) continue; const c = cos(q.yaw), k = sin(q.yaw), u = dx * c - dz * k, v = dx * k + dz * c, w = S.w / 2, l = S.l / 2; if (abs(u) > w + r || abs(v) > l + r) continue; const e = w + r - abs(u), f = l + r - abs(v); if (e < f) { const m = u < 0 ? -1 : 1; return [c * m, -k * m, e]; } const m = v < 0 ? -1 : 1; return [k * m, c * m, f]; } return null;
    };

    // ------------------------------------------------------------ keeping it
    const N = (v, k = 100) => round(v * k) / k;
    haul.save = () => ({ v: 1, truck: [N(truck.x), N(truck.z), N(truck.yaw, 1e4), N(truck.rig.get('hitch')), N(truck.rig.get('trailer'))], dray: [N(a.x), N(a.z), N(a.yaw, 1e4), haul.hooked ? 1 : 0], bed: [...haul.bed.map((q) => [q.is, ...q.slot, q.half ? 1 : 0]), ...(haul.hook ? [[haul.hook.is, ...(room(haul.hook.is) || [0, 0]), 0]] : [])], loose: haul.loose.map((q) => [q.is, N(q.x), N(q.y), N(q.z), N(q.yaw), N(q.pitch)]), orders: haul.orders.map((o) => [o.part, o.state, N(min(o.t, 999))]), landed: haul.landed ? haul.landed.is : (haul.things.find((q) => q.where === 'air') || {}).is || '', job: haul.job, awake: haul.awake });
    /** The Dray right behind the forge. */
    haul.behind = () => { const e = truck.world([0, 1.12, -8.42], 'trailer'), w = truck.yaw + ((truck.rig.get('hitch') || 0) + (truck.rig.get('trailer') || 0)) * RAD, l = a.model.bed.eye[2]; a.x = e[0] - sin(w) * l; a.z = e[2] - cos(w) * l; a.yaw = w; haul.hooked = true; };
    const s = saved && saved.v === 1 ? saved : null; if (s && s.truck) { [truck.x, truck.z, truck.yaw] = s.truck; truck.rig.set('hitch', s.truck[3]).set('trailer', s.truck[4]); } truck.y = L.foot(truck.x, truck.z, 0.85); truck.sit(1); truck.place(); truck.rig.pose(); if (s && s.dray) { [a.x, a.z, a.yaw] = s.dray; haul.hooked = !!s.dray[3]; } else haul.behind();
    H.lieDray(haul, 0, truck);
    if (s) {
      const put = (is) => (pool[is] ? fresh(is) : null); for (const [is, k, i, half] of s.bed || []) { const q = put(is); if (q) { q.where = 'bed'; q.slot = [k, i]; q.half = half ? PI : 0; haul.bed.push(q); } } for (const [is, x, y, z, yaw, pitch] of s.loose || []) { const q = put(is); if (q) { Object.assign(q, { where: 'loose', x, y, z, yaw, pitch }); haul.loose.push(q); } }
      for (const [part, state, t] of s.orders || []) { const o = order(part); if (!o) continue; o.state = state; o.t = t; if (state === 1 || state === 2) { o.item = put(part); o.item.where = 'slip'; } else if (state === 3) o.item = haul.things.find((q) => q.is === part); else if (state === 4) haul.fit[part] = min(1, t / FIT); }
      if (s.landed && pool[s.landed]) { const q = put(s.landed); if (q) { q.where = 'landing'; q.yaw = giant.yaw + LAND.yaw; haul.landed = q; } } haul.job = s.job || 0; haul.awake = s.awake || 0;
    }
    { const y = high() + UNDER + 0.04 - crane.P[1]; crane.h.at = y; crane.r.at = 5.9; crane.jaw.at = 0.17; crane.pose(); }
    haul.step(0); return haul;
  };
  Object.assign(H, { LOADS, PARTS });
})();
