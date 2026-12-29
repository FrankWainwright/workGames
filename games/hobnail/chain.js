// Hobnail: who needs what, and who brings it. No page code, so it also runs in Node (after rope.js; making a chain also needs work.js).
//
//   const chain = Hobnail.makeChain(life, saved);   life.js makes one; saved: what chain.save() gave
//   chain.step(dt)               stores fill and empty, lifters fly, works work
//   chain.stores.yard            a store: n things in it, cap how many fit; hold, take, book and fill are for whoever carries
//   chain.things                 all that has to be drawn for it, for crowd.js: goods in their places, lifters, and what is on the way
//   chain.tells(actor)           what a machine carries and where to, in words
//   chain.report()               the whole chain in words and numbers, for the page Work
//
// Nothing is made out of nothing, but for three things: the trees grow, the digger digs, and the Sleeper is never finished with
// eating. A log is cut by a Dawdle, carried by Longhorns and the ropeway to Rootfast and sawn into four stacks of boards; ore goes
// from the Cut to Clinker and comes out as iron. Boards and iron go to the mine, to Bellows and into the Sleeper. If one of them
// stops, those after it run dry (tested).
//
// STORES are heaps on the ground. BASES are towns where lifters work: each takes things along its LINKS, from one node to another. A
// node is a store, a boat that has come down here, a works, or somebody who only uses things up. FREIGHT is what the boats take.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, PI, min, max, abs, hypot, floor, ceil, round, sqrt } = Math, soft = (k) => { k = min(1, max(0, k)); return k * k * (3 - 2 * k); }, RAD = PI / 180;

  /** How each kind of thing is stacked: metres across, along and up; how many lie side by side and one behind the other; peak: every
   *  row one less than the one below. */
  const GOODS = {
    log: { one: 'log', many: 'logs', w: 2.08, l: 22.4, h: 1.74, across: 6, along: 1, peak: true },
    boards: { one: 'stack of boards', many: 'stacks of boards', w: 2.7, l: 6.9, h: 1.42, across: 3, along: 2 },
    pigs: { one: 'load of iron', many: 'loads of iron', w: 2.3, l: 2.5, h: 0.8, across: 4, along: 2 },
    ore: { one: 'heap of ore', many: 'heaps of ore', w: 4.6, l: 4.6, h: 1.2, across: 3, along: 2, peak: true },
  };
  const count = (n, good) => `${n || 'no'} ${n === 1 ? GOODS[good].one : GOODS[good].many}`;
  /** Where things lie in a stack, in its own metres (long side along z), and how much ground it takes. */
  function packOf(good, cap, over) {
    const g = { ...GOODS[good], ...over }, P = []; for (let r = 0; P.length < cap && r < 9; r++) { const n = g.across - (g.peak ? r : 0), m = max(1, g.along - (g.peak && g.along > 1 ? r : 0)); if (n < 1) break; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (P.length < cap) P.push([(i - (n - 1) / 2) * g.w, r * g.h, (j - (m - 1) / 2) * g.l]); }
    return { at: P, half: [(g.across * g.w) / 2, (g.along * g.l) / 2] };
  }

  /** A heap of one kind of thing. Every place in it is empty (0), full (1), full but somebody comes for it (2), or empty and promised (3). */
  class Store {
    constructor(o) {
      Object.assign(this, o); const p = packOf(this.good, this.cap, this.across ? { across: this.across, along: this.along } : null), c = cos(this.yaw), s = sin(this.yaw), L = H.Land; this.half = p.half; this.y ??= L.plain(this.x, this.z);
      this.slots = p.at.map(([x, y, z], i) => ({ x: this.x + x * c + z * s, y: this.y + y, z: this.z - x * s + z * c, yaw: this.yaw + (this.good === 'ore' ? i * 1.3 : (i * 0.618) % 1 < 0.5 && this.good !== 'log' ? PI : 0), is: 0 })); this.cap = this.slots.length;
      this.things = this.slots.map((p_, i) => ({ is: this.good, x: p_.x, y: p_.y, z: p_.z, yaw: p_.yaw, size: 0, dye: 0, gone: 0, going: 0, seed: i + 1 })); this.set(this.first || 0);
    }
    set(n) { this.slots.forEach((s, i) => { s.is = i < n ? 1 : 0; s.fly = null; this.things[i].size = s.is; }); }
    get n() { let k = 0; for (const s of this.slots) if (s.is === 1 || s.is === 2) k++; return k; }
    get have() { let k = 0; for (const s of this.slots) if (s.is === 1) k++; return k; }
    get room() { let k = 0; for (const s of this.slots) if (!s.is) k++; return k; }
    /** The one on top, for whoever comes for it; then take() when they have it. */
    hold() { for (let i = this.slots.length - 1; i >= 0; i--) if (this.slots[i].is === 1) { this.slots[i].is = 2; return i; } return -1; }
    take(i) { const s = this.slots[i]; s.is = 0; s.fly = null; this.things[i].size = 0; return s; }
    /** The next empty place, for whoever brings something; then fill() when it lies there. from: [x, y, z, yaw] where it was let go. */
    book() { const i = this.slots.findIndex((s) => !s.is); if (i >= 0) this.slots[i].is = 3; return i; }
    fill(i, from, T = 1.1) { const s = this.slots[i], t = this.things[i]; s.is = 1; t.size = 1; if (from) { const turn = ((from[3] - s.yaw) / PI - round((from[3] - s.yaw) / PI)) * PI; s.fly = { a: [from[0], from[1], from[2], s.yaw + (this.good === 'log' ? turn : 0)], t: 0, T }; this.moves = true; this.lie(t, s, 0); } }
    lie(t, s, k) { const e = soft(k), a = s.fly.a; t.x = a[0] + (s.x - a[0]) * e; t.z = a[2] + (s.z - a[2]) * e; t.y = a[1] + (s.y - a[1]) * e + (s.fly.T > 1.5 ? sin(PI * k) * 0.8 : 0); t.yaw = a[3] + (s.yaw - a[3]) * e; }
    step(dt) { if (!this.moves) return; this.moves = false; this.slots.forEach((s, i) => { if (!s.fly) return; s.fly.t += dt; const k = min(1, s.fly.t / s.fly.T); this.lie(this.things[i], s, k); if (k < 1) this.moves = true; else s.fly = null; }); }
    // as a node for lifters
    has(g) { return g === this.good ? this.have : 0; } takes(g) { return g === this.good ? this.room : 0; }
    from() { const i = this.hold(), s = this.slots[i]; return { at: () => [s.x, s.y, s.z], yaw: s.yaw, done: () => this.take(i) }; }
    to() { const i = this.book(), s = this.slots[i]; return { at: () => [s.x, s.y, s.z], yaw: s.yaw, done: () => this.fill(i) }; }
  }

  /** Something that turns goods into others, or uses them up. eats, gives: { good: how many }, T: seconds for it, at: where lifters let
   *  go, out: where they fetch, in the metres of `who`; keep: how many rounds of food it has in stock at most. */
  class Works {
    constructor(o) { Object.assign(this, { keep: 1, t: 0, on: false, made: 0 }, o); this.in = {}; this.way = {}; this.out = {}; this.held = {}; for (const g in this.eats) this.in[g] = this.way[g] = 0; for (const g in this.gives || {}) this.out[g] = this.held[g] = 0; }
    has(g) { return (this.out[g] || 0) - (this.held[g] || 0); }
    takes(g) { return this.eats[g] ? this.eats[g] * this.keep + (this.keep > 1 ? 0 : 1) - this.in[g] - this.way[g] : 0; }
    spot(p) { return this.who ? this.who.world(p) : p; }
    from(g) { this.held[g]++; return { at: () => this.spot(this.outAt || this.at), yaw: 0, done: () => { this.held[g]--; this.out[g]--; } }; }
    to(g) { this.way[g]++; return { at: () => this.spot(this.at), yaw: 0, done: () => { this.way[g]--; this.in[g]++; } }; }
    step(dt) {
      if (!this.on) { let ok = true; for (const g in this.eats) if (this.in[g] < this.eats[g]) ok = false; for (const g in this.out) if (this.out[g] > 0) ok = false; if (!ok) return; this.on = true; this.t = 0; for (const g in this.eats) this.in[g] -= this.eats[g]; }
      if ((this.t += dt) < this.T) return; this.on = false; this.made++; for (const g in this.gives || {}) this.out[g] += this.gives[g];
    }
  }

  /** What the lines carry: good, from which town to which, and how many at most. */
  const FREIGHT = {
    west: [['boards', 'rootfast', 'coldharbour', 8]], east: [['boards', 'rootfast', 'bellows', 14]], coast: [['boards', 'bellows', 'clinker', 10], ['pigs', 'clinker', 'bellows', 10]],
    sound: [['ore', 'rimside', 'clinker', 10], ['pigs', 'clinker', 'rimside', 4]], hops: [['boards', 'coldharbour', 'cut', 2], ['pigs', 'rimside', 'cut', 2]],
  };
  /** A boat, while it is down in one of its towns. */
  class Boat {
    constructor(a) { this.a = a; this.loads = FREIGHT[a.line]; this.n = {}; this.way = {}; this.held = {}; this.side = 1; for (const [g] of this.loads) this.n[g] = this.way[g] = this.held[g] = 0; }
    get town() { return this.a.wait > 0 && this.a.stop ? this.a.stop.town : null; }
    has(g) { return this.shut ? 0 : this.loads.some((l) => l[0] === g && l[2] === this.town) ? this.n[g] - this.held[g] : 0; }
    takes(g) { const l = this.shut ? 0 : this.loads.find((q) => q[0] === g && q[1] === this.town); return l ? l[3] - this.n[g] - this.way[g] : 0; }
    get busy() { for (const g in this.n) if (this.way[g] || this.held[g]) return true; return false; }
    at() { const B = this.a.model.box[1], s = (this.side = -this.side), k = this.side2 = ((this.side2 || 0) + 1) % 3, big = this.a.tall > 20, p = big ? [8.6 * s, 8.6, -9 + k * 8] : [2.6 * s, 1.9, -3.4]; void B; return () => this.a.world(p); }
    from(g) { this.held[g]++; return { at: this.at(), yaw: 0, done: () => { this.held[g]--; this.n[g]--; } }; }
    to(g) { this.way[g]++; return { at: this.at(), yaw: 0, done: () => { this.way[g]--; this.n[g]++; } }; }
  }

  // ------------------------------------------------------------------ the lifters
  const HOOK = { log: 2.0, boards: 1.3, pigs: 0.8, ore: 1.3 }, FAST = 22;
  class Lifter {
    constructor(base, i, x, z) { this.base = base; this.home = [x, H.Land.plain(x, z), z]; this.p = [...this.home]; this.i = i; this.dt = 0; this.thing = { is: 'lifter', x, y: this.p[1], z, yaw: base.yaw, size: 1, dye: 0, gone: 0, going: 0, seed: i + 1 }; this.packs = {}; for (const g of base.goods) this.packs[g] = { is: g, x, y: 0, z, yaw: 0, size: 0, dye: 0, gone: 0, going: 0, seed: i * 3 + 1 }; this.yaw = this.thing.yaw; this.life = this.work(); this.big = 1; }
    get things() { return [this.thing, ...Object.values(this.packs)]; }
    /** Up, over and down. to: where its hooks go, which may move. */
    *fly(to) {
      const a = [...this.p], b = to(), l = hypot(b[0] - a[0], b[2] - a[2]), T = 2.4 + l / FAST + abs(b[1] - a[1]) / 14, up = min(38, 4 + l * 0.2), yaw = l > 3 ? Math.atan2(b[0] - a[0], b[2] - a[2]) : this.yaw, lane = l > 24 ? (this.i - (this.base.lifters - 1) / 2) * 7.5 : 0; let t = 0; // each has a lane of its own on the way, and a height
     
      while (t < T) { t = min(T, t + this.dt); const k = t / T, s = soft((k - 0.1) / 0.8), q = to(), e2 = soft(k / 0.26) * soft((1 - k) / 0.26), h = (up + (l > 24 ? (this.i % 3) * 3.5 : 0)) * e2; this.p[0] = a[0] + (q[0] - a[0]) * s + cos(yaw) * lane * e2; this.p[2] = a[2] + (q[2] - a[2]) * s - sin(yaw) * lane * e2; this.p[1] = a[1] + (q[1] - a[1]) * soft((k - 0.12) / 0.76) + h; const e = Math.atan2(sin(yaw - this.yaw), cos(yaw - this.yaw)); if (k < 0.8) this.yaw += e * min(1, this.dt * 1.6); yield; }
    }
    *work() {
      while (true) {
        const j = this.base.next(this); if (!j) { if (hypot(this.p[0] - this.home[0], this.p[2] - this.home[2]) > 0.5) { this.big = 1; yield* this.fly(() => this.home); } for (let t = 0; t < 1.2; t += this.dt) yield; continue; }
        const hook = j.hook || HOOK[j.good]; this.big = j.big || (j.good === 'log' ? 2.3 : 1); yield* this.fly(() => { const p = j.a.at(); return [p[0], p[1] + hook, p[2]]; }); if (j.thing) { this.own = j.thing; this.ownYaw = j.a.yaw - this.yaw; this.ownHook = hook; } else { this.packs[j.good].size = 1; this.pack = j.good; } j.a.done(); for (let t = 0; t < 0.7; t += this.dt) yield;
        yield* this.fly(() => { const p = j.b.at(); return [p[0], p[1] + hook, p[2]]; }); if (j.thing) this.own = null; else this.packs[j.good].size = 0; this.pack = null; j.b.done(); this.base.moved++; for (let t = 0; t < 0.5; t += this.dt) yield;
      }
    }
    step(dt) { this.dt = dt; this.life.next(); const t = this.thing; t.x = this.p[0]; t.y = this.p[1]; t.z = this.p[2]; t.yaw = this.yaw; t.size += (this.big - t.size) * min(1, dt * 2); if (this.pack) { const g = this.packs[this.pack]; g.x = this.p[0]; g.y = this.p[1] - HOOK[this.pack]; g.z = this.p[2]; g.yaw = this.yaw; } if (this.own) { const g = this.own; g.x = this.p[0]; g.y = this.p[1] - this.ownHook; g.z = this.p[2]; g.yaw = this.yaw + this.ownYaw; } }
  }

  /** What happens in each town: [good, from, to]. A boat is written as 'boat'. The first that can be done is done first. */
  const BASES = {
    rootfast: { lifters: 6, links: [['boards', 'saw', 'rootfast boards'], ['log', 'yard', 'saw'], ['boards', 'rootfast boards', 'boat']] },
    coldharbour: { lifters: 4, links: [['boards', 'boat', 'coldharbour boards'], ['boards', 'coldharbour boards', 'boat']] },
    rimside: { lifters: 5, links: [['pigs', 'boat', 'rimside pigs'], ['ore', 'rimside ore', 'boat'], ['pigs', 'rimside pigs', 'boat']] },
    cut: { lifters: 3, links: [['boards', 'boat', 'cut boards'], ['pigs', 'boat', 'cut pigs'], ['boards', 'cut boards', 'digger'], ['pigs', 'cut pigs', 'digger']] },
    clinker: { lifters: 9, links: [['ore', 'boat', 'clinker ore'], ['boards', 'boat', 'clinker boards'], ['pigs', 'foundry', 'clinker pigs'], ['ore', 'clinker ore', 'foundry'], ['pigs', 'clinker pigs', 'boat'], ['pigs', 'clinker pigs', 'sleeper'], ['boards', 'clinker boards', 'sleeper']] },
    bellows: { lifters: 6, links: [['boards', 'boat', 'bellows boards'], ['pigs', 'boat', 'bellows pigs'], ['boards', 'bellows boards', 'boat'], ['boards', 'bellows boards', 'city'], ['pigs', 'bellows pigs', 'city']] },
  };
  class Base {
    constructor(id, o, chain) { Object.assign(this, { id, moved: 0, turn: 0 }, o); this.chain = chain; this.goods = [...new Set(o.links.map((l) => l[0]))]; const s = Object.values(chain.stores).find((q) => q.town === id && q.good !== 'log'); this.yaw = s.yaw; const c = cos(s.yaw), k = sin(s.yaw), n = this.lifters, w = s.half[0] + 4.4; this.all = Array.from({ length: n }, (_, i) => { const row = floor(i / 3), a = w + row * 6.4, b = ((i % 3) - 1) * 6.6; return new Lifter(this, i, s.x + a * c + b * k, s.z - a * k + b * c); }); }
    /** The next thing to do, or null. Boats go first, because they wait. */
    next() {
      const one = this.chain.haul && this.chain.haul.fetch(this.id); if (one) return one; // a part for the Sleeper goes before everything else
      const N = this.chain.nodes, boats = this.chain.boats.filter((b) => b.town === this.id), put = (g, a, b) => (a && b && a.has(g) > 0 && b.takes(g) > 0 ? { good: g, a: a.from(g), b: b.to(g) } : null);
      for (const [g, a, b] of this.links) if (a === 'boat' || b === 'boat') for (const q of boats) { const j = put(g, a === 'boat' ? q : N[a], b === 'boat' ? q : N[b]); if (j) return j; }
      const R = this.links.filter((l) => l[1] !== 'boat' && l[2] !== 'boat'); for (let i = 0; i < R.length; i++) { const [g, a, b] = R[(i + this.turn) % R.length], j = put(g, N[a], N[b]); if (j) { this.turn = (this.turn + i + 1) % R.length; return j; } } return null;
    }
  }

  const WHOLE = 900; // rounds of iron and boards that the Sleeper takes
  function makeChain(life, saved) {
    const chain = { life, stores: {}, nodes: {}, boats: [], bases: {}, things: [], t: 0 }, find = (id, town) => life.all.find((a) => a.id === id && (!town || a.town === town)), P = H.PLACES, middle = (id) => (id === 'cut' ? P.mine : P.town(id));
    for (const o of [...P.stores.map((s) => { const t = middle(s.town); return { ...s, x: t.x + s.x, z: t.z + s.z, yaw: s.turn * RAD }; }), ...H.wood().stores]) chain.nodes[o.id] = chain.stores[o.id] = new Store({ ...o });
    const saw = find('logs', 'rootfast'), melt = find('works', 'clinker'), giant = find('sleeper'), digger = find('graveyard'), city = find('moot', 'bellows');
    // where a works takes things in and gives them out, in its own metres
    chain.nodes.saw = new Works({ id: 'saw', eats: { log: 1 }, gives: { boards: 4 }, T: 30, who: saw, at: [-24, 9, 0], outAt: [40, 5.5, 0] }); chain.nodes.foundry = new Works({ id: 'foundry', eats: { ore: 2 }, gives: { pigs: 3 }, T: 40, who: melt, at: [-20, 24, 0], outAt: [26, 6, 14] });
    chain.nodes.sleeper = new Works({ id: 'sleeper', eats: { pigs: 2, boards: 1 }, T: 75, keep: 3, who: giant, at: [0, 120, 0] }); chain.nodes.digger = new Works({ id: 'digger', eats: { boards: 1, pigs: 1 }, T: 110, keep: 2, who: digger, at: [0, 60, -20] }); chain.nodes.city = new Works({ id: 'city', eats: { boards: 2, pigs: 1 }, T: 110, keep: 2, who: city, at: [0, 22, 0] });
    for (const a of life.all) if (a.line && FREIGHT[a.line]) { const b = new Boat(a); a.hold = b; chain.boats.push(b); for (const s of a.stops) { const q = a.path.at(s.u); let n = null, d = 1e9; for (const id of [...P.towns.map((t) => t.id), 'cut']) { const t = middle(id), l = hypot(t.x - q.x, t.z - q.z) - t.r; if (l < d) { d = l; n = id; } } s.town = n; } }
    for (const id in BASES) chain.bases[id] = new Base(id, BASES[id], chain);
    const loose = Array.from({ length: 10 }, (_, i) => ({ is: 'log', x: 0, y: -900, z: 0, yaw: 0, size: 0, dye: 0, gone: 0, going: 0, seed: i + 1 })); chain.loose = loose;
    /** A log that lies in nobody's hands for a moment. Set x, y (its underside), z, yaw; size 0 when it is gone. */
    chain.log = () => { const l = loose.find((q) => !q.size) || loose[0]; l.size = 1; return l; };
    chain.things.push(...Object.values(chain.stores).flatMap((s) => s.things), ...Object.values(chain.bases).flatMap((b) => b.all.flatMap((l) => l.things)), ...loose);
    const N = chain.nodes, S = chain.stores; N.sleeper.made = 312; if (saved && saved.stores) { for (const id in S) if (saved.stores[id] >= 0) S[id].set(min(S[id].cap, saved.stores[id])); if (saved.built) N.sleeper.made = saved.built; }
    chain.save = () => ({ built: N.sleeper.made, stores: Object.fromEntries(Object.entries(S).map(([k, s]) => [k, s.n])) }); Object.defineProperty(chain, 'built', { get: () => min(1, N.sleeper.made / WHOLE) });
    /** The digger digs at half its rate when it has no props and no iron for its teeth. */
    Object.defineProperty(chain, 'digs', { get: () => (N.digger.on ? 1 : 0.45) });
    chain.step = (dt) => {
      chain.t += dt; for (const id in S) S[id].step(dt); for (const id in N) if (N[id] instanceof Works) N[id].step(dt);
      const o = S['cut ore']; chain.dug = (chain.dug || 0) + (dt * chain.digs) / 26; if (chain.dug >= 1) { chain.dug = 0; const i = o.book(); if (i >= 0) o.fill(i, [o.slots[i].x, o.slots[i].y - 1.8, o.slots[i].z, 0], 2); }
      for (const b of chain.boats) { const a = b.a; if (!b.town) { b.down = 0; b.shut = false; continue; } b.down += dt; b.shut = b.down > 80; if (a.wait < 1.5 && (b.busy || (!b.shut && chain.more(b)))) a.wait = 1.5; }
      for (const id in chain.bases) for (const l of chain.bases[id].all) l.step(dt);
    };
    /** Is there anything left to do for a boat that is down? */
    chain.more = (b) => { const B = chain.bases[b.town]; return !!B && B.links.some(([g, x, y]) => (x === 'boat' && b.has(g) > 0 && N[y].takes(g) > 0) || (y === 'boat' && b.takes(g) > 0 && N[x].has(g) > 0)); };
    const name = (id) => (id === 'cut' ? 'the Cut' : P.town(id).name);
    chain.tells = (a) => {
      if (a.hold) { const L = a.hold.loads.filter(([g]) => a.hold.n[g] > 0).map(([g, , to]) => `${count(a.hold.n[g], g)} for ${name(to)}`); return L.length ? `It carries ${L.join(' and ')}` : 'Its hold is empty'; }
      if (a.id === 'hauler') return a.rig.get('load') > 0.5 ? 'It carries ore to Rimside' : 'It goes back to the Cut for ore'; if (a.has !== undefined) return a.has ? `It carries ${count(a.has, 'log')}${a.bound ? ` to ${a.bound}` : ''}` : a.empty || 'It has no logs on it';
      if (a.id === 'graveyard') return N.digger.on ? 'It digs at full speed' : 'It digs at half speed: it needs boards and iron'; const h = chain.haul; if (a.id === 'sleeper') return h && h.awake ? 'He is awake' : `${(chain.built * 100).toFixed(1)}% built${h ? `, and ${h.fitted} of his 7 parts are in` : ''}`; if (h && a.id === 'slip') return h.asks(a.order); if (h && a.id === 'dray') return h.does || (h.bed.length ? `It carries ${[...new Set(h.bed.map((q) => q.is))].map((is) => h.words(h.on(is), is)).join(' and ')}` : 'Its bed is empty'); if (a === saw) return N.saw.on ? 'It is sawing a log' : 'It waits for logs'; if (a === melt) return N.foundry.on ? 'It is melting ore' : 'It waits for ore'; return '';
    };
    /** [place, [[what, how many, how many fit]], a sentence] in the order in which things go. */
    chain.report = () => { const row = (id, what) => [what || GOODS[S[id].good].many, S[id].n, S[id].cap], up = (s) => s[0].toUpperCase() + s.slice(1), ok = (w, a, b) => (w.on ? a : b); return [
      ['Tallwood', [[up('logs under the west boughs'), S['west 1'].n + S['west 2'].n, S['west 1'].cap + S['west 2'].cap], [up('logs waiting for the ropeway'), S.west.n, S.west.cap]], 'Dawdles cut the limbs, a Longhorn takes them to the ropeway'],
      ['Topple', [[up('logs off the ropeway'), S.topple.n, S.topple.cap], [up('logs under the bough'), S['east 1'].n, S['east 1'].cap]], 'Longhorns walk them down the skid road to Rootfast'],
      ['Rootfast', [[up('logs'), S.yard.n, S.yard.cap], [up(row('rootfast boards')[0]), ...row('rootfast boards').slice(1)]], ok(N.saw, 'The saw is running: one log, four stacks', 'The saw waits for logs')],
      ['Coldharbour', [[up(row('coldharbour boards')[0]), ...row('coldharbour boards').slice(1)]], 'Props for the mine, taken there by Skimmers'],
      ['The Cut', [[up('heaps of ore'), S['cut ore'].n, S['cut ore'].cap], [up('stacks of boards'), S['cut boards'].n, S['cut boards'].cap], [up('loads of iron'), S['cut pigs'].n, S['cut pigs'].cap]], ok(N.digger, 'Graveyard Shift digs at full speed', 'Graveyard Shift digs at half speed: it needs boards and iron')],
      ['Rimside', [[up('heaps of ore'), S['rimside ore'].n, S['rimside ore'].cap], [up('loads of iron'), S['rimside pigs'].n, S['rimside pigs'].cap]], 'Haulers bring ore, Gannets take it over the Sound'],
      ['Clinker', [[up('heaps of ore'), S['clinker ore'].n, S['clinker ore'].cap], [up('loads of iron'), S['clinker pigs'].n, S['clinker pigs'].cap], [up('stacks of boards'), S['clinker boards'].n, S['clinker boards'].cap]], ok(N.foundry, 'The furnaces are lit', 'The furnaces wait for ore')],
      ['Bellows', [[up('stacks of boards'), S['bellows boards'].n, S['bellows boards'].cap], [up('loads of iron'), S['bellows pigs'].n, S['bellows pigs'].cap]], 'The city builds with both'],
      ['The Sleeper', [['Percent built', round(chain.built * 1000) / 10, 100]], ok(N.sleeper, 'Iron and boards are going in now', 'The work waits for iron and boards')],
    ]; };
    /** A heap to walk into: its box, as high as it is full. */
    chain.solid = (x, z, y, r) => { for (const id in S) { const s = S[id], dx = x - s.x, dz = z - s.z; if (abs(dx) + abs(dz) > 24) continue; const n = s.n; if (!n) continue; const c = cos(s.yaw), k = sin(s.yaw), a = dx * c - dz * k, b = dx * k + dz * c, g = GOODS[s.good], w = s.half[0] * (g.peak ? 0.94 : 1), l = s.half[1], top = s.slots[min(s.cap, n) - 1].y + g.h - 0.2; if (y > top || abs(a) > w + r || abs(b) > l + r) continue; const p = w + r - abs(a), q = l + r - abs(b); if (p < q) { const m = a < 0 ? -1 : 1; return [c * m, -k * m, p]; } const m = b < 0 ? -1 : 1; return [k * m, c * m, q]; } return null; };
    return chain;
  }
  void ceil; void sqrt;
  Object.assign(H, { makeChain, GOODS, packOf, BASES, FREIGHT });
})();
