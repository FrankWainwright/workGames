// Hobnail's rules in Node, no page: every joint keeps to its travel, a foot on the ground never slides, a dwarf stays on
// whatever he stands on while it walks, falling is safe, the line gun and the ladders take him up, the tram stays on its
// cable, the truck drives, bends at both pivots and stops at a tree, and in the towns nothing stands on a road, in the water or
// in anybody's way: walkers, trucks, giants and flying boats. The crane of the Dray gets to every heap, workshop and landing, and
// a scripted driver (hobnail-driver.cjs) does all seven jobs of the Sleeper.
//   node dev/tests/t-hobnail-rules.cjs            all of it, on every core (about 50 seconds)
//   node dev/tests/t-hobnail-rules.cjs ride       one part: joints, walk, ride, up, rope, drive, world, towns, wood, chain, haul, jobs,
//                                                 jobs2, boats
const assert = require('assert');
const os = require('os');
const { fork } = require('child_process');
const { rules, load } = require('./hobnail-load.cjs');
const { makeDriver } = require('./hobnail-driver.cjs');

let H = null;
const { hypot, max, min, abs } = Math;
let IDS = [];
const ready = async () => { H = await rules(); IDS = [...new Set(H.WHO().map((w) => w.is))]; };
const say = (...a) => console.log('[hobnail-rules]', ...a);
const far = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const STILL = { x: 0, y: 0, yaw: 0, jump: false, line: false, aim: null };

/** Everybody, with what you bump into, and a dwarf. */
async function planet() {
  IDS.forEach((id) => load(`models/${id}`));
  const life = H.makeLife(globalThis.HobnailModels);
  const solids = H.makeSolids();
  const shape = {};
  for (const a of life.all) {
    shape[a.id] = shape[a.id] || (await H.unpack(a.model));
    solids.add(a, shape[a.id].r, shape[a.id].T);
  }
  const dwarf = H.makeWalker(solids);
  const go = (seconds, input = STILL, see = null) => {
    for (let i = 0; i < seconds * 60; i++) {
      life.step(1 / 60);
      dwarf.step(1 / 60, typeof input === 'function' ? input(i) : input);
      if (see) see(i);
    }
  };
  life.step(0.1);
  return { life, solids, dwarf, go };
}

const PARTS = {
  // every joint can stand at rest, and every ram is long enough wherever the joints go
  async joints() {
    IDS.forEach((id) => load(`models/${id}`));
    let joints = 0;
    for (const id of IDS) {
      const M = globalThis.HobnailModels[id];
      const rig = H.rigOf(M);
      const moving = M.bones.filter((b) => M.move[b] && /hinge|slide/.test(M.move[b].kind));
      joints += moving.length;
      for (const b of moving) {
        const j = M.move[b];
        assert(j.lo <= 0 && j.hi >= 0 && j.hi > j.lo, `${id}: ${b} goes from ${j.lo} to ${j.hi}`);
        rig.set(b, 1e6);
        assert(rig.get(b) <= j.hi + 1e-6, `${id}: ${b} can be pushed past its end`);
        rig.set(b, 0);
      }
      // every joint to both of its ends, one after the other, with the rest where they belong
      for (const which of [M.stance, M.parked].filter(Boolean)) {
        for (const b of ['', ...moving]) {
          for (const end of ['lo', 'hi']) {
            for (const q of moving) rig.set(q, (which && which[q]) || 0);
            if (b) rig.set(b, M.move[b][end]);
            rig.pose();
            for (const r of rig.rams()) assert(r.now > -0.05 && r.now < 1.05, `${id}: ${r.a} is at ${r.now.toFixed(2)} of its travel with ${b} at its ${end}`);
          }
        }
      }
      for (const [b, v] of Object.entries({ ...M.stance, ...M.parked })) assert(M.move[b], `${id}: the pose moves ${b}, which is not there (${v})`);
    }
    say(`joints: ${joints} in ${IDS.length} machines keep to their travel, and every ram reaches`);
  },

  // legs: what is down stays where it is, and every leg is long enough
  async walk() {
    IDS.forEach((id) => load(`models/${id}`));
    const life = H.makeLife(globalThis.HobnailModels);
    const seen = new Map();
    for (let i = 0; i < 160 * 20; i++) {
      life.step(1 / 20);
      for (const a of life.all) {
        if (!a.gait) continue;
        const s = seen.get(a) || seen.set(a, { short: 0, slide: 0, steps: 0, was: [] }).get(a);
        s.short = max(s.short, a.short / a.tall);
        a.rig.legs.forEach((l, k) => {
          const f = a.feet[k];
          const p = a.world(l.ankle, `${l.name} foot`);
          const w = s.was[k];
          if (!f.up && w && !w.up) s.slide = max(s.slide, far(p, w.p) / a.tall);
          if (w && w.up && !f.up) s.steps++;
          s.was[k] = { p, up: f.up };
        });
      }
    }
    for (const [a, s] of seen) {
      assert(s.short < 0.004, `${a.key}: a leg is ${(s.short * a.tall).toFixed(2)} m too short`);
      assert(s.slide < 0.0005, `${a.key}: a foot slid ${(s.slide * a.tall).toFixed(3)} m while it was down`);
      assert(s.steps >= 4, `${a.key} took ${s.steps} steps`);
    }
    say(`walk: ${seen.size} walkers, no foot slides and no leg is too short`);
  },

  // a dwarf who does nothing stays where he is put, on every machine that can be boarded
  async ride() {
    const { life, dwarf, go } = await planet();
    const done = new Set();
    for (const a of life.all) {
      if (done.has(a.id) || !(a.model.seats || []).length || a.tall < 20 || a.town) continue;
      done.add(a.id);
      const s = a.model.seats.find((q) => /back|gallery|roof|spine|deck|old town|street|pod/.test(q.name)) || a.model.seats[0];
      dwarf.aboard(a, s);
      go(0.5);
      assert(dwarf.on && dwarf.on.who === a, `${a.key}: he is not on it after getting on at ${s.name} (${dwarf.mode})`);
      const place = [...dwarf.on.at];
      const world = [...dwarf.p];
      go(12);
      assert(dwarf.on && dwarf.on.who === a, `${a.key}: he fell off from ${s.name}`);
      const moved = far(dwarf.on.at, place);
      assert(moved < 0.6, `${a.key}: he slid ${moved.toFixed(2)} m on it`);
      const carried = far(dwarf.p, world);
      // and he can walk about up there
      go(1.5, (i) => ({ ...STILL, y: 1, yaw: a.yaw + i * 0.05 }));
      say(`ride: ${a.key}, ${s.name}, ${dwarf.high.toFixed(0)} m up, carried ${carried.toFixed(1)} m, slid ${moved.toFixed(3)} m`);
    }
    assert(done.size >= 8, `only ${done.size} machines can be boarded`);
  },

  // ways up and down: a fall, the burners, the line gun, ladders
  async up() {
    const { life, dwarf, go } = await planet();
    const c = life.find('cloudwader');
    dwarf.put(c.x, c.z + 700, 1200);
    let hard = 0;
    let fast = 0;
    go(45, STILL, () => {
      fast = max(fast, -dwarf.v[1]);
      for (const e of dwarf.events) if (e.kind === 'land') hard = e.hard;
    });
    assert.strictEqual(dwarf.mode, 'walk', 'he never landed');
    assert(hard > 3 && hard < 12, `he hit the ground at ${hard.toFixed(1)} m/s`);
    dwarf.put(300, -1530);
    go(1);
    go(2.2, (i) => ({ ...STILL, jump: i > 2 }));
    assert(dwarf.high > 4, `the burners took him ${dwarf.high.toFixed(1)} m up`);
    // the line gun, from the ground next to a giant
    let shots = 0;
    for (const id of ['lamplighter', 'millstone', 'graveyard', 'basker', 'halfmoon', 'ropewalk']) {
      const a = life.find(id);
      const d = min(90, a.R * 0.5 + 8);
      dwarf.put(a.x + 0.64 * d, a.z + 0.76 * d);
      go(0.2);
      let hit = null;
      for (let e = 0; e < 200 && !hit; e++) {
        const from = [dwarf.p[0], dwarf.p[1] + 1.6, dwarf.p[2]];
        const [yaw, up] = [e * 0.31, 0.25 + (e % 7) * 0.18];
        const way = [Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)];
        dwarf.S.near(dwarf.p, 190);
        const q = dwarf.aimed({ from, way });
        if (q && q.who === a) hit = { from, way };
      }
      if (!hit) continue;
      const before = dwarf.p[1];
      let top = 0;
      go(6, { ...STILL, line: true, aim: hit }, () => (top = max(top, dwarf.p[1] - before)));
      if (top > 4) shots++;
      say(`up: the line takes him ${top.toFixed(0)} m up ${a.name}`);
    }
    assert(shots >= 4, `the line gun only worked on ${shots} machines`);
    // a ladder on a giant that walks
    let climbed = 0;
    for (const id of ['basker', 'halfmoon', 'graveyard']) {
      const a = life.find(id);
      const L = a.model.ladders.filter((l) => l.b[1] - l.a[1] > 3 && l.b[1] - l.a[1] < 30);
      for (const l of L.filter((_, i) => i % Math.ceil(L.length / 5) === 0)) {
        const b = a.rig.index[l.bone];
        const face = () => H.math.way(a.m, H.math.way(a.rig.bone[b], l.face));
        const p = a.world(l.a, b);
        const f = face();
        dwarf.put(p[0] + f[0] * 0.6, p[2] + f[2] * 0.6, p[1] + 0.1);
        let on = false;
        let top = false;
        for (let i = 0; i < 60 * 12 && !top; i++) {
          life.step(1 / 60);
          const g = face();
          dwarf.step(1 / 60, { ...STILL, y: 1, yaw: Math.atan2(-g[0], -g[2]) });
          on = on || dwarf.mode === 'climb';
          top = on && dwarf.mode === 'walk';
        }
        if (top) climbed++;
      }
    }
    assert(climbed >= 9, `he got to the top of ${climbed} of 15 ladders`);
    say(`up: fell 1,200 m at up to ${fast.toFixed(0)} m/s and landed at ${hard.toFixed(1)}; ${climbed} of 15 ladders climbed on giants that move`);
  },

  // the ropeway: clear of the ground and of every tree, and all three cars stay on the cable
  async rope() {
    load('models/ropewalk');
    const R = H.rope();
    const trees = H.Land.scatter('trees');
    let low = 1e9;
    let trunk = 1e9;
    for (let u = 0; u < R.L; u += 4) {
      const p = R.at(u);
      low = min(low, p.y - H.Land.at(p.x, p.z));
      for (const t of trees) trunk = min(trunk, hypot(t[0] - p.x, t[2] - p.z) - 0.034 * 175 * t[3]);
    }
    assert(low > 46, `the cable is ${low.toFixed(1)} m over the ground somewhere; the ladder of a tram hangs 40 m down`);
    assert(trunk > 9, `a trunk is ${trunk.toFixed(1)} m from the cable; the tram is 6.6 m to each side`);
    const life = H.makeLife(globalThis.HobnailModels, H.WHO().filter((w) => w.is === 'ropewalk'));
    let off = 0;
    const [a] = life.all;
    let gap = 1e9;
    for (let i = 0; i < 1150 * 4; i++) {
      life.step(1 / 4);
      for (const x of life.all) for (const y of life.all) if (x !== y) gap = min(gap, (((x.u - y.u) % R.L) + R.L) % R.L);
      for (const [bone, z] of [['fore car', 19.2], ['aft car', -19.2]]) {
        const p = a.world([0, 0, z], bone);
        const q = R.at(a.u + z);
        off = max(off, far(p, [q.x, q.y, q.z]));
      }
    }
    assert(off < 0.7, `a car hangs ${off.toFixed(2)} m beside the cable`);
    assert(gap > 55, `two trams are ${gap.toFixed(0)} m apart; each is 52 m long`);
    say(`rope: ${(R.L / 1000).toFixed(1)} km of cable, ${low.toFixed(0)} m up at least, trunks ${trunk.toFixed(0)} m off, cars within ${off.toFixed(2)} m of it`);
  },

  // the wagon and its crane: every heap and every workshop within reach from both sides, nothing jumps, and nothing is lost in a save
  async haul() {
    const { sin, cos, PI } = Math;
    let life;
    let h;
    let t;
    const open = (saved) => { life = H.makeLife(globalThis.HobnailModels, undefined, saved); h = life.haul; t = life.find('burrow'); };
    open(null);
    /** The whole train in a line, with its crane beside a place. */
    const park = (x, z, yaw, side, on = 0) => {
      const f = [sin(yaw), cos(yaw)];
      const at = [x + f[1] * side + f[0] * on, z - f[0] * side + f[1] * on];
      Object.assign(h.a, { yaw, x: at[0] - f[0] * 3.5, z: at[1] - f[1] * 3.5 });
      t.yaw = yaw;
      t.rig.set('hitch', 0).set('trailer', 0);
      t.x = h.a.x + f[0] * 14.54;
      t.z = h.a.z + f[1] * 14.54;
      t.y = H.Land.foot(t.x, t.z, 0.85);
      t.sit(1); t.place(); t.rig.pose();
      h.hooked = true; h.bounce = null;
      H.lieDray(h, 0, t);
      h.a.rig.pose(); h.settle();
    };
    let fast = 0;
    const run = (most = 200, all = false) => {
      const dt = 1 / 30;
      let s = 0;
      while (s < most && (h.busy || all)) {
        const was = h.things.map((q) => [q.x, q.y, q.z, q.size]);
        life.chain.step(dt); h.step(dt); s += dt;
        h.things.forEach((q, i) => { if (q.size && was[i][3]) fast = max(fast, far([q.x, q.y, q.z], was[i]) / dt); });
      }
      assert(s < most || all, `the crane never folds up: ${h.does}`);
      return s;
    };
    const count = () => Object.values(life.chain.stores).reduce((n, s) => { n[s.good] = (n[s.good] || 0) + s.n; return n; }, {});
    // every heap that the crane can take from, from both sides, and back again
    let heaps = 0;
    for (const s of Object.values(life.chain.stores)) {
      if (s.slip || !H.LOADS[s.good]) continue;
      for (const side of [1, -1]) {
        s.set(s.cap);
        h.follow(1 + (s.good === 'boards' ? 3 : 0));
        const n = s.n;
        park(s.x, s.z, s.yaw, side * (s.half[0] + 2.7));
        assert(h.load(), `${s.id}: nothing to load from side ${side}`);
        run();
        const got = h.bed.length;
        assert.strictEqual(got, s.good === 'boards' ? 2 : 6, `${s.id}: ${got} on the bed`);
        assert(n - s.n >= got, `${s.id}: ${n - s.n} gone from the heap and ${got} on the bed`);
        assert(!h.look().load || !h.look().load.can, 'a full bed takes no more');
        s.set(Math.floor(s.cap / 2)); // others fill it too
        assert(h.put(), `${s.id}: no place to put it back`);
        run();
        assert.strictEqual(h.bed.length, 0, `${s.id}: ${h.bed.length} left on the bed`);
        heaps++;
      }
    }
    assert(fast < 14, `something moved at ${fast.toFixed(0)} m/s`);
    const crane = fast;
    // every workshop, from both sides and three metres out either way, for what it eats and for what it makes
    for (const o of h.orders) for (const [turn, side] of [[0, 7.4], [PI, -7.4]]) for (const on of [-2, 0, 2]) {
      park(o.a.x, o.a.z, o.a.yaw + turn, side, on);
      const clear = 3.62 - 4.72 + 1.5 + 0.25;
      for (const [is, s] of Object.entries(o.stock)) for (const q of s.slots) assert(h.crane.can([q.x, q.y + H.LOADS[is].h + 0.67, q.z], clear + H.LOADS[is].h + 0.67), `${o.town}: the crane does not get to all the ${is}, ${on} m on, side ${side}`);
      const p = o.a.world([-1.5, 0.92, 0]);
      assert(h.crane.can([p[0], p[1] + H.PARTS[o.part].h + 0.67, p[2]], 3.2), `${o.town}: the crane does not get to the part`);
    }
    // one job with a save after every step of it: what is written down is what comes back
    const again = () => { const s = JSON.parse(JSON.stringify({ ...life.chain.save(), haul: h.save() })); const n = count(); open(s); assert.deepStrictEqual(JSON.parse(JSON.stringify(h.save())), s.haul, 'the save changes when it is read'); assert.deepStrictEqual(count(), n, 'the heaps change when a save is read'); };
    open(null);
    h.follow(4);
    const o = () => h.orders[4];
    const heap = life.chain.stores['cut boards'];
    heap.set(heap.cap);
    park(heap.x, heap.z, heap.yaw, heap.half[0] + 2.7);
    assert.strictEqual(h.look().load.text, 'Load 2 stacks of boards', 'it says what it will load');
    h.load(); run(9, true); again(); // in the middle of it: the piece on the hook ends up on the bed
    assert(h.bed.length >= 1, 'the piece on the hook is kept');
    while (h.bed.length < 2) { park(heap.x, heap.z, heap.yaw, heap.half[0] + 2.7); assert(h.load(), 'it goes on loading'); run(); }
    again();
    park(o().a.x, o().a.z, o().a.yaw, 7.4);
    assert.strictEqual(h.look().put.where, 'slip', 'it goes to the workshop and not on the ground');
    h.put(); run(); again();
    assert.strictEqual(o().state, 1, 'the workshop starts by itself');
    run(20, true); again(); run(30, true);
    assert.strictEqual(o().state, 2, 'the part is ready');
    assert.strictEqual(o().stock.boards.n, 0, 'what it is made of is used up');
    park(o().a.x, o().a.z, o().a.yaw, 7.4);
    h.load(); run(); again();
    assert.strictEqual(h.bed[0].is, 'rib', 'the part is on the bed');
    assert(!h.look().load, 'nothing else fits on a bed with a part on it');
    const G = life.find('sleeper');
    const land = G.world(H.PLACES.landing.at);
    park(land[0], land[2], G.yaw + PI / 2, -8.6);
    again();
    assert(t.y > -1.2 && abs(h.a.y - t.y) < 1, `saved in the sea, the truck is at ${t.y.toFixed(1)} m the next day and the wagon at ${h.a.y.toFixed(1)}`);
    assert.strictEqual(h.look().put.where, 'landing', 'he hands it over');
    h.put(); run(); again();
    let told = 0;
    for (let i = 0; i < 2100; i++) { life.chain.step(1 / 30); h.step(1 / 30); told += h.events.filter((e) => e.kind === 'in').length; }
    assert.strictEqual(told, 1, 'one hears of it once that it is in');
    again(); run(45, true);
    assert.strictEqual(o().state, 4, 'the part is in him');
    assert.strictEqual(h.fit.rib, 1, 'and his back is closed');
    life.find('sleeper').do(life.find('sleeper'), 1, 0.1);
    assert.strictEqual(life.find('sleeper').rig.get('fit rib'), 1, 'one can see it');
    // seven of them wake him, once
    let woke = 0;
    for (const q of h.orders) { q.state = 4; q.t = 0; }
    for (let i = 0; i < 1800; i++) { h.step(1 / 30); woke += h.events.filter((e) => e.kind === 'awake').length; }
    assert(woke === 1 && h.awake === 1 && !h.goal(), 'he wakes, and there is nothing left to do');
    again();
    assert.strictEqual(h.awake, 1, 'he is still awake the next day');
    say(`haul: the crane takes from ${heaps / 2} heaps and gets to 7 workshops from both sides, nothing faster than ${crane.toFixed(1)} m/s, and a save keeps all of it`);
  },

  // all seven jobs, the way a player does them. In two halves, so that they run side by side
  async jobs() { await jobs(0, 4); },
  async jobs2() { await jobs(4, 7); },

  // the truck
  async drive() {
    IDS.forEach((id) => load(`models/${id}`));
    const life = H.makeLife(globalThis.HobnailModels);
    const a = life.find('burrow');
    const tree = [];
    const truck = H.makeDriver(a, { solid: (x, z, y, r) => { for (const [tx, tz, q] of tree) { const d = hypot(x - tx, z - tz); if (d < q + r) return [(x - tx) / d, (z - tz) / d, q + r - d]; } return null; } });
    const go = (s, i) => { let hits = 0; for (let k = 0; k < s * 60; k++) { life.step(1 / 60); for (const e of truck.step(1 / 60, i)) if (e.hard) hits++; } return hits; };
    { const h = H.PLACES.home.truck; a.x = h[0] - 40; a.z = h[1] + 40; a.yaw = 2.6; a.place(); }
    truck.start();
    go(3, {});
    assert.strictEqual(a.rig.get('awning') || 0, 0, 'it packs up before it drives');
    const from = [a.x, a.z];
    go(8, { y: 1 });
    const top = truck.speed;
    assert(top > 14 && top < 27, `8 s of throttle give ${(top * 3.6).toFixed(0)} km/h`);
    assert(hypot(a.x - from[0], a.z - from[1]) > 60, 'it gets somewhere');
    const yaw = a.yaw;
    let bend = 0;
    let bar = 0;
    for (let i = 0; i < 40; i++) { go(0.1, { y: 0.6, x: 1 }); bar = max(bar, abs(a.rig.get('hitch'))); bend = max(bend, abs(a.rig.get('trailer'))); }
    assert(abs(a.yaw - yaw) > 0.4, 'it steers');
    assert(bar > 3 && bend > 2, `both ends of the bar bend: ${bar.toFixed(0)}° and ${bend.toFixed(0)}°`);
    go(6, { brake: true });
    assert(abs(truck.speed) < 0.2, 'it stops');
    // into a tree
    const f = [Math.sin(a.yaw), Math.cos(a.yaw)];
    tree.push([a.x + f[0] * 40, a.z + f[1] * 40, 4]);
    go(9, { y: 1 });
    const gap = hypot(a.x - tree[0][0], a.z - tree[0][1]);
    assert(gap > 4.5, `it is ${gap.toFixed(1)} m from the middle of a trunk of 4 m`);
    truck.stop();
    say(`drive: ${(top * 3.6).toFixed(0)} km/h after 8 s, bends ${bar.toFixed(0)}° at the truck and ${bend.toFixed(0)}° at the trailer, a tree stops it`);
  },

  // the planet: nobody walks through the Pit, off the map or into somebody else, and the way in and out of the Pit is walkable
  async world() {
    IDS.forEach((id) => load(`models/${id}`));
    const life = H.makeLife(globalThis.HobnailModels);
    const big = life.all.filter((a) => a.tall > 100 && a.id !== 'bough');
    let close = 1e9;
    let pair = '';
    const t0 = process.hrtime.bigint();
    const steps = 4000;
    for (let i = 0; i < steps; i++) {
      life.step(0.5);
      for (const a of big) {
        const r = hypot(a.x, a.z);
        assert(max(abs(a.x), abs(a.z)) < H.Land.SIZE / 2 - 300, `${a.key} walks off the map`);
        if (!a.high) assert(r > 420, `${a.key} is in the Pit`);
        for (const b of big) {
          if (a === b || a.high || b.high) continue;
          // the lower one may go between the legs of the taller one, but not where it treads
          if (a.tall < b.tall) continue;
          const room = [b.model.box[1][0], b.model.box[1][2]];
          const from = (x, z) => { const u = (x - b.x) * Math.cos(b.yaw) - (z - b.z) * Math.sin(b.yaw); const v = (x - b.x) * Math.sin(b.yaw) + (z - b.z) * Math.cos(b.yaw); return hypot(max(0, abs(u) - room[0]), max(0, abs(v) - room[1])); };
          const d = a.feet ? min(...a.feet.map((f) => from(f.x, f.z))) - (a.gait.foot || 5) * 0.5 : from(a.x, a.z) - hypot(a.model.box[1][0], a.model.box[1][2]);
          if (d < close) { close = d; pair = `${a.key} and ${b.key}`; }
        }
      }
    }
    assert(close > 0, `${pair} walk through each other`);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6 / steps;
    assert(ms < 6, `a step of everybody takes ${ms.toFixed(1)} ms`);
    for (const kind of ['trees', 'saplings', 'spires', 'bergs', 'rocks', 'crystals', 'stumps']) assert(H.Land.scatter(kind).length > 5, `no ${kind}`);
    assert.deepStrictEqual(H.Land.scatter('trees').slice(0, 5), H.Land.scatter('trees').slice(0, 5), 'the planet is the same every time');
    say(`world: ${life.all.length} machines for ${(steps * 0.5) / 60 | 0} minutes, never closer than ${close.toFixed(0)} m to each other (${pair}), ${ms.toFixed(2)} ms a step`);
  },

  // the towns: every piece has its ground, and everybody who goes anywhere gets there without going through a house
  async towns() {
    IDS.forEach((id) => load(`models/${id}`));
    const wrong = new Map(); // everything that is wrong, not only the first of it
    const must = (ok, text) => { if (!ok) wrong.set(text, (wrong.get(text) || 0) + 1); };
    const life = H.makeLife(globalThis.HobnailModels);
    const streets = H.makeStreets(life);
    const folk = H.makeFolk(streets);
    const L = H.Land;
    const boxes = H.TOWNS().flatMap((id) => H.townPlan(id).boxes.map((b) => ({ ...b, town: id })));
    const name = (b) => `${b.is} in ${b.town}`;
    // points all over a piece's ground
    const over = (b, step = 3) => { const out = []; const r = b.b.box; for (let u = r[0]; u <= r[2]; u += step) for (let v = r[1]; v <= r[3]; v += step) { const x = b.x + u * b.c + v * b.s; const z = b.z - u * b.s + v * b.c; if (H.inBox(b, x, z)) out.push([x, z]); } return out; };
    let nearest = 1e9;
    for (const b of boxes) {
      for (const [x, z] of over(b)) {
        if (b.is !== 'pier' && b.is !== 'stage') { // a stage stands on legs that go into the slope
          must(L.plain(x, z) > 2, `${name(b)} stands in the water`);
          must(abs(L.plain(x, z) - b.y) < 1.1, `${name(b)}: its ground is ${(L.plain(x, z) - b.y).toFixed(1)} m off`);
          const w = abs(L.road(x, z)) - (b.town === 'rimside' || b.town === 'cut' ? 10 : 7.5);
          nearest = min(nearest, w);
          must(w > 0, `${name(b)} stands on the road or too near it`);
        }
        for (const q of boxes) must(q === b || q.town !== b.town || !H.inBox(q, x, z), `${name(b)} and ${name(q)} stand in each other`);
      }
    }
    for (const o of streets.all) {
      for (const [x, z, r] of o.C) {
        must(L.plain(x, z) > 2, `${o.is} in ${o.town} stands in the water`);
        must(!boxes.some((b) => H.inBox(b, x, z, -0.2)), `${o.is} stands in a house in ${o.town}`);
        must(abs(L.road(x, z)) > r + 5, `${o.is} stands on the road in ${o.town}`);
      }
      if (o.C.length) must(streets.solid(o.C[0][0], o.C[0][1], o.y + 0.3, 0.3), `${o.is} can be walked through`);
    }
    // whoever walks: round the houses, round the things, dry, and up to the piers
    const kinds = new Set();
    let quay = 0;
    for (const w of folk.all) {
      kinds.add(w.id);
      let deck = false;
      for (let u = 0; u < w.way.L; u += 1.5) {
        const p = w.way.at(u);
        const on = (w.decks || []).some((q) => H.onPier(q, p.x, p.z));
        deck = deck || (w.decks || []).some((q) => H.onDeck(q, p.x, p.z));
        if (on) continue;
        must(L.plain(p.x, p.z) > 1.4, `${w.id} in ${w.town} walks into the water`);
        for (const b of boxes) must(b.is === 'pier' || !H.inBox(b, p.x, p.z, -0.3), `${w.id} walks through ${name(b)}`);
        const hit = streets.solid(p.x, p.z, L.at(p.x, p.z) + 0.3, 0.05);
        must(!hit || hit[2] < 0.35, `${w.id} in ${w.town} walks through something`);
      }
      if (deck) quay++;
    }
    must(folk.all.length > 300 && kinds.size === 7, `${folk.all.length} people of ${kinds.size} kinds`);
    must(quay > 12, `only ${quay} people go out on the piers`);
    // ten minutes of everybody: nobody gets lost, and the step is cheap
    const eye = [folk.all[0].x, 2, folk.all[0].z];
    const from = folk.all.map((w) => w.gone);
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < 3000; i++) folk.step(0.2, eye, []);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 3000;
    folk.all.forEach((w, i) => must(w.gone - from[i] > 60, `${w.id} in ${w.town} went ${(w.gone - from[i]).toFixed(0)} m in ten minutes`));
    must(ms < 3, `a step of all the people takes ${ms.toFixed(2)} ms`);
    // somebody in the way stops a walker, and a truck stops him at the kerb
    const w = folk.all.find((q) => q.id === 'folk1');
    w.wait = 0; w.u = 12; w.put(); w.step(0.1, [], true);
    const p = w.way.at(w.u + 1.6);
    for (let i = 0; i < 20; i++) w.step(0.1, [{ x: p.x, z: p.z }], true);
    must(w.going < 0.2, 'he walks through whoever stands in his way');
    assert(!wrong.size, `\n${[...wrong].slice(0, 25).map(([t, n]) => `  ${t} (${n} times)`).join('\n')}`);
    say(`towns: ${boxes.length} pieces and ${streets.all.length} small things on their own ground, ${nearest.toFixed(1)} m from a road at least; ${folk.all.length} people, ${quay} of them out to the piers, ${ms.toFixed(2)} ms a step`);
  },

  // the work in the wood: no hand slides on its bough, no arm or leg is too short, cranes reach their logs, nobody treads on
  // anything, and no log is lost or made on the way from the tree to the saw
  async wood() {
    IDS.forEach((id) => load(`models/${id}`));
    const wrong = new Map();
    const must = (ok, text) => { if (!ok) wrong.set(text, (wrong.get(text) || 0) + 1); };
    const life = H.makeLife(globalThis.HobnailModels);
    const streets = H.makeStreets(life);
    const C = life.chain;
    const who = life.all.filter((a) => /^(dawdle|longhorn|bough|stage|ropewalk)$/.test(a.id));
    const heaps = ['west 1', 'west 2', 'east 1', 'west', 'topple'].map((id) => C.stores[id]);
    const boxes = H.townPlan('topple').boxes.concat(H.townPlan('rootfast').boxes);
    const trees = H.Land.scatter('trees');
    // every log there is, wherever it is; a machine that is letting one go or taking one counts it already
    const logs = () => heaps.reduce((n, s) => n + s.n, 0) + who.reduce((n, a) => n + (a.has || 0) + (a.laid || 0) + (a.id === 'stage' ? a.rig.get('log') : 0) + (a.id === 'longhorn' ? a.rig.get('held') : 0), 0) + C.loose.reduce((n, l) => n + l.size, 0);
    const was = new Map();
    const feats = { cut: 0, lifted: 0, sent: 0 };
    let slide = 0;
    let stray = 0;
    let bark = 0;
    const T0 = logs();
    let out = 0;
    let yard = 0;
    for (let i = 0; i < 900 * 10; i++) {
      const cuts = who.filter((a) => a.id === 'bough').map((a) => a.cut);
      life.t += 0.1;
      life.mind();
      life.events.length = 0;
      for (const a of who) a.step(0.1, life.events);
      const before = C.stores.yard.n;
      C.step(0.1);
      yard += max(0, before - C.stores.yard.n);
      who.filter((a) => a.id === 'bough').forEach((a, k) => { if (a.cut < cuts[k]) feats.cut++; });
      for (const a of who) {
        const w = was.get(a) || {};
        if (a.id === 'dawdle') {
          must(a.short < 0.02, `${a.key}: an arm is ${a.short.toFixed(2)} m too short`);
          a.hands.forEach((h, k) => {
            if (h.up) return;
            if (w.hands && !w.hands[k].up) slide = max(slide, far(h.at, w.hands[k].at));
            // the palm is on the bark, not beside it and not in the wood
            const l = a.rig.legs[k];
            const p = a.world(l.ankle, `${l.name} foot`);
            const B = a.bough;
            const z = (p[0] - B.x) * Math.sin(B.yaw) + (p[2] - B.z) * Math.cos(B.yaw);
            const x = (p[0] - B.x) * Math.cos(B.yaw) - (p[2] - B.z) * Math.sin(B.yaw);
            const [bx, by, r] = B.on(z);
            bark = max(bark, abs(hypot(x - bx, p[1] - B.y - by) - r - 1.75));
          });
          was.set(a, { hands: a.hands });
        }
        if (a.id === 'longhorn') {
          must(a.short < 0.06, `${a.key}: a leg is ${a.short.toFixed(2)} m too short`);
          for (const f of a.feet) {
            if (f.up) continue;
            for (const b of boxes) must(hypot(b.x - f.x, b.z - f.z) > 120 || !H.inBox(b, f.x, f.z, 1), `${a.key} treads on the ${b.is} in ${b.town || 'the wood'}`);
          }
          if (i % 10 === 0) for (const t of trees) must(abs(t[0] - a.x) > 20 || hypot(t[0] - a.x, t[2] - a.z) > 14 + 6 * t[3], `${a.key} walks into a tree at ${t[0].toFixed(0)}, ${t[2].toFixed(0)}`);
          if (i % 10 === 0) for (const o of streets.all) for (const [x, z, r] of o.C) for (const f of a.feet) must(f.up || hypot(f.x - x, f.z - z) > r + 1, `${a.key} treads on the ${o.is} in ${o.town}`);
          for (const b of who) if (b !== a && b.id === 'longhorn') must(hypot(b.x - a.x, b.z - a.z) > 24, `${a.key} and ${b.key} walk into each other`);
          // the log in its grab is where the crane holds it
          if (a.rig.get('held') && !w.held) feats.lifted++;
          was.set(a, { held: a.rig.get('held'), has: a.has });
        }
        if (a.id === 'stage') { if (a.rig.get('log') && !w.log) feats.sent++; was.set(a, { log: a.rig.get('log') }); }
      }
      // a log that changes hands is in two or in none of them for a moment at most
      const off = abs(logs() + (C.brought || 0) - (T0 + feats.cut));
      out = off > 2 ? out + 0.1 : 0;
      stray = max(stray, out);
    }
    const S = C.stores;
    assert(!wrong.size, `\n${[...wrong].slice(0, 25).map(([t, n]) => `  ${t} (${n} times)`).join('\n')}`);
    assert(slide < 0.002, `a hand slid ${slide.toFixed(3)} m on its bough`);
    assert(bark < 0.6, `a palm is ${bark.toFixed(2)} m off the bark`);
    assert(feats.cut >= 9 && feats.lifted >= 24 && feats.sent >= 12, `in 15 minutes ${feats.cut} logs were cut, ${feats.lifted} lifted and ${feats.sent} sent over a stage`);
    say(`wood: ${feats.cut} limbs cut in 15 minutes, ${feats.lifted} logs lifted, ${feats.sent} over the stages, ${yard} into the saw; no hand slides (palms within ${bark.toFixed(2)} m of the bark) and nobody treads on anything; ${S.yard.n} logs in the yard`);
  },

  // who needs what: nothing is lost, every place gets what it needs, and when one of them stops, those after it run dry
  async chain() {
    IDS.forEach((id) => load(`models/${id}`));
    const day = (stop) => {
      const life = H.makeLife(globalThis.HobnailModels);
      const C = life.chain;
      const N = C.nodes;
      const crew = life.all.filter((a) => a.hold || (a.path && a.tall > 45) || /^(dawdle|longhorn|bough|stage|ropewalk|hauler)$/.test(a.id));
      const first = N.sleeper.made;
      const late = {}; // the giants walk too, because boats wait for their legs
      for (let i = 0; i < 1500 * 5; i++) {
        life.t += 0.2;
        life.mind();
        life.events.length = 0;
        for (const a of crew) a.step(0.2, life.events);
        if (stop) stop(C);
        C.step(0.2);
        for (const s of Object.values(C.stores)) for (const q of s.slots) assert(q.is >= 0 && q.is <= 3);
        if (i === 900 * 5) for (const id in N) late[id] = N[id].made;
      }
      for (const b of C.boats) for (const g in b.n) assert(b.n[g] >= 0 && b.way[g] >= 0 && b.held[g] >= 0, `${b.a.key} has ${b.n[g]} ${g}`);
      return { C, N, crew, built: N.sleeper.made - first, late, moved: Object.fromEntries(Object.values(C.bases).map((b) => [b.id, b.moved])) };
    };
    const a = day();
    for (const id of ['saw', 'foundry', 'sleeper', 'digger', 'city']) assert(a.N[id].made - a.late[id] >= 2, `${id} worked ${a.N[id].made - a.late[id]} times in the last ten of 25 minutes`);
    for (const id in a.moved) assert(a.moved[id] > 20, `the lifters of ${id} moved ${a.moved[id]} things`);
    // what is saved comes back
    const kept = JSON.parse(JSON.stringify(a.C.save()));
    const again = H.makeLife(globalThis.HobnailModels, undefined, kept).chain;
    assert.deepStrictEqual(JSON.parse(JSON.stringify(again.save())), kept, 'the stocks are as they were');
    assert(a.C.report().every((r) => r.length === 3 && r[1].every((q) => q[1] >= 0 && q[1] <= q[2])), 'the page Work says how full everything is');
    for (const w of a.crew) assert(!(w.hold || /^(dawdle|longhorn|ropewalk|hauler)$/.test(w.id)) || a.C.tells(w).length > 5, `${w.key} says nothing about its work`);
    // no logs, no boards; no boards, no Sleeper
    const b = day((C) => { for (const s of C.stores.yard.slots) if (s.is === 1) s.is = 0; });
    assert(b.N.saw.made <= 2, `the saw cut ${b.N.saw.made} logs out of an empty yard`);
    assert(b.built < a.built * 0.75, `without logs the Sleeper still got ${b.built} rounds of ${a.built}`);
    say(`chain: in 25 minutes the saw cut ${a.N.saw.made} logs, the foundry ran ${a.N.foundry.made} times, the Sleeper got ${a.built} rounds (${b.built} without logs), and lifters moved ${Object.values(a.moved).reduce((x, y) => x + y)} things`);
  },

  // flying boats, trucks and giants, with the towns in the way
  async boats() {
    IDS.forEach((id) => load(`models/${id}`));
    const wrong = new Map(); // everything that is wrong, not only the first of it
    const must = (ok, text) => { if (!ok) wrong.set(text, (wrong.get(text) || 0) + 1); };
    const life = H.makeLife(globalThis.HobnailModels);
    const boxes = H.TOWNS().flatMap((id) => H.townPlan(id).boxes.map((b) => ({ ...b, town: id, tall: b.bare ? 6 : globalThis.HobnailModels[b.is].tall })));
    const seen = new Map();
    for (let i = 0; i < 1500 * 4; i++) {
      life.step(1 / 4);
      for (const a of life.all) {
        if (a.still || a.id === 'burrow') continue;
        const s = seen.get(a) || seen.set(a, { from: a.u, halt: 0, most: 0, stops: 0, low: 1e9, air: 1e9 }).get(a);
        if (a.boat || a.road) { if (a.pace < 0.2) { s.halt += 0.25; s.most = max(s.most, s.halt); } else { if (s.halt > 5) s.stops++; s.halt = 0; } }
        const half = a.model.box[1][0];
        const long = a.model.box[1][2];
        if (a.boat) {
          s.low = min(s.low, a.y - max(0, H.Land.at(a.x, a.z)));
          for (const b of boxes) if (hypot(a.x - b.x, a.z - b.z) < 130) for (const [u, v] of [[0, 0], [half, 0], [-half, 0], [0, long], [0, -long]]) { const x = a.x + Math.cos(a.yaw) * u + Math.sin(a.yaw) * v; const z = a.z - Math.sin(a.yaw) * u + Math.cos(a.yaw) * v; if (H.inBox(b, x, z)) { const over = a.y + a.model.box[0][1] - (b.y + b.tall); s.air = min(s.air, over); must(over > 0, `${a.key} flies into the ${b.is} in ${b.town}`); } }
        } else if (a.road) {
          for (const v of [0, long]) for (const u of [-half, half]) { const x = a.x + Math.cos(a.yaw) * u + Math.sin(a.yaw) * v; const z = a.z - Math.sin(a.yaw) * u + Math.cos(a.yaw) * v; for (const b of boxes) if (abs(b.x - x) < 60 && H.inBox(b, x, z)) must(false, `${a.key} drives through the ${b.is} in ${b.town}`); }
        } else if (a.feet) {
          for (const f of a.feet) for (const b of boxes) if (!f.up && abs(b.x - f.x) < 110 && H.inBox(b, f.x, f.z, a.tall > 60 ? 4 : 0.3)) must(false, `${a.key} treads on the ${b.is} in ${b.town}`);
        }
      }
    }
    let stops = 0;
    for (const [a, s] of seen) {
      if (!a.boat && !a.road) continue;
      must(a.u - s.from > 1500, `${a.key} got ${(a.u - s.from).toFixed(0)} m in 25 minutes`);
      must(s.most < (a.id === 'longhorn' ? 200 : 130), `${a.key} stood still for ${s.most.toFixed(0)} s`);
      if (a.boat) { must(s.stops >= 1, `${a.key} never came down`); must(s.low > -3 && s.low < 1.5, `${a.key} came down to ${s.low.toFixed(1)} m`); stops += s.stops; }
    }
    const air = min(...[...seen.values()].map((s) => s.air));
    assert(!wrong.size, `\n${[...wrong].slice(0, 25).map(([t, n]) => `  ${t} (${n} times)`).join('\n')}`);
    say(`boats: ${[...seen.keys()].filter((a) => a.boat).length} boats came down ${stops} times in 25 minutes, ${air < 1e8 ? `${air.toFixed(0)} m over the roofs at least` : 'never over a roof'}; trucks and giants keep out of the houses`);
  },
};

async function jobs(from, to) {
  const life = H.makeLife(globalThis.HobnailModels);
  const me = makeDriver(H, { life });
  const long = [];
  for (let n = from; n < to; n++) long.push(me.job(n));
  const gap = me.gap;
  assert(me.gap < 1, `the wagon is ${me.gap.toFixed(2)} m from its hook somewhere`);
  assert(max(...long) < 45, `one job takes ${max(...long).toFixed(0)} minutes`);
  assert.strictEqual(life.haul.fitted, to - from, 'every part is in him');
  assert(me.stuck < 8, `he got stuck ${me.stuck} times`);
  // the wagon stays where it is unhooked, and can be hooked on again
  const { d, step } = me;
  const w = life.haul.a;
  const at = [w.x, w.z];
  step({ x: 0, y: 0, brake: true });
  assert.strictEqual(d.couple(), 'off');
  for (let i = 0; i < 60; i++) step({ x: 0, y: 1 });
  assert(hypot(w.x - at[0], w.z - at[1]) < 0.6, 'the wagon stays behind');
  assert.strictEqual(d.couple(), 'far', 'it cannot be hooked on from far off');
  for (let i = 0; i < 90; i++) step({ x: 0, y: 0, brake: true });
  for (let i = 0; i < 900 && !d.canCouple(); i++) step({ x: 0, y: -0.4 });
  assert.strictEqual(d.couple(), 'on', 'backwards, and on it goes');
  for (let i = 0; i < 60; i++) step({ x: 0, y: 0, brake: true });
  assert(me.hook() < 0.05, 'and it hangs on the hook');
  say(`jobs ${from + 1} to ${to}: ${long.map((m) => m.toFixed(0)).join(', ')} minutes each, stuck ${me.stuck} times, the wagon within ${gap.toFixed(2)} m of its hook`);
}

const names = Object.keys(PARTS);
const asked = process.argv.slice(2).filter((a) => names.includes(a));
if (asked.length) {
  (async () => { await ready(); for (const n of asked) await PARTS[n](); })().catch((e) => { console.error(`[hobnail-rules] FAILED: ${e.message}\n${e.stack}`); process.exit(1); });
} else {
  const queue = [...names];
  let left = queue.length;
  let bad = 0;
  const next = () => {
    const n = queue.shift();
    if (!n) return;
    fork(__filename, [n]).on('exit', (code) => {
      if (code) bad++;
      if (--left === 0) { say(bad ? `${bad} parts FAILED` : 'all good'); process.exit(bad ? 1 : 0); }
      next();
    });
  };
  for (let i = 0; i < Math.min(4, os.cpus().length); i++) next();
}

