// Hobnail's rules in Node, no page: every joint keeps to its travel, a foot on the ground never slides, a dwarf stays on
// whatever he stands on while it walks, falling is safe, the line gun and the ladders take him up, the tram stays on its
// cable, the truck drives, bends at both pivots, goes back with one trailer or two and stops at a tree, and in the towns nothing stands on a road, in the water or
// in anybody's way: walkers, trucks, giants and flying boats. The crane of the Dray gets to every heap, workshop and landing, and
// a scripted driver (hobnail-driver.cjs) does all seven jobs of the Sleeper.
//   node dev/tests/t-hobnail-rules.cjs            all of it, on every core (about 50 seconds)
//   node dev/tests/t-hobnail-rules.cjs ride       one part: joints, walk, ride, up, rope, drive, world, rail, back, aboard, ferry, towns, wood, chain, haul, jobs, simple, picture, grip, touch,
//                                                 ride2, jobs2, boats, home (the inside of the truck)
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
  // bumping into things never sends him nowhere: the models are full of triangles without a size, and one of those
  // once turned his place into no number at all, which stopped the game while he waited in a train
  async walls() {
    const { life, solids, dwarf, go } = await planet();
    const dice = H.lib ? H.lib.rng('walls') : (() => { let q = 7; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
    const ok = (o) => !o || [...o.n, o.deep || 0, o.t || 0].every(Number.isFinite);
    const seen = new Set();
    let n = 0;
    let flat = 0;
    for (const a of life.all) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      const { r, T } = await H.unpack(a.model);
      const P = r.pos;
      const long = (p, q) => hypot(P[p * 3] - P[q * 3], P[p * 3 + 1] - P[q * 3 + 1], P[p * 3 + 2] - P[q * 3 + 2]);
      const bad = [];
      const all = [];
      for (const [, , , , t0, nt, bone] of a.model.parts) for (let i = t0; i < t0 + nt; i++) { const [x, y, z] = [T[i * 3], T[i * 3 + 1], T[i * 3 + 2]]; (min(long(x, y), long(y, z), long(z, x)) < 1e-6 ? bad : all).push([x, bone]); }
      flat += bad.length;
      for (const [list, many] of [[bad, 60], [all, 20]]) {
        for (let k = 0; k < min(many, list.length); k++) {
          const [c, bone] = list[Math.floor(dice() * list.length)];
          const w = a.world([P[c * 3], P[c * 3 + 1], P[c * 3 + 2]], bone);
          solids.near(w, 4);
          for (let j = 0; j < 6; j++) {
            const p = w.map((v) => v + (dice() - 0.5) * 0.7);
            const d = [dice() - 0.5, dice() - 0.5, dice() - 0.5];
            const l = hypot(...d);
            assert(ok(solids.push(p, 0.34)), `${a.id}: a push that is no number at ${p}`);
            assert(ok(solids.ray(p, d.map((v) => v / l), 3)), `${a.id}: a ray that is no number at ${p}`);
            n++;
          }
        }
      }
    }
    // about in every carriage while the train pulls out
    let steps = 0;
    for (const S of life.trains.sets.slice(0, 2)) {
      const stop = S.line.stops[0];
      S.t += S.line.when(stop.id, S.t) + 5;
      S.now = S.line.time(S.t);
      S.t += S.now.wait - 3;
      life.step(0.001);
      for (const car of S.cars) {
        dwarf.aboard(car, car.model.seats[0]);
        go(1.6, (i) => { steps++; assert([...dwarf.p, ...dwarf.v].every(Number.isFinite), `nowhere in a ${car.id}`); return { ...STILL, y: 1, x: Math.sin(i / 9), yaw: car.yaw + i * 0.11 }; });
      }
    }
    assert(!dwarf.lost, `he had to be put back ${dwarf.lost} times`);
    // and if it ever happens again he is put back where he stood
    const h = life.find('halt');
    dwarf.aboard(h, h.model.seats[0]);
    go(1);
    const was = [...dwarf.p];
    dwarf.v = [NaN, 0, NaN];
    go(1);
    assert(dwarf.lost >= 1 && far(dwarf.p, was) < 1, `put back ${dwarf.lost} times, to ${dwarf.p}, not ${was}`);
    say(`walls: ${n} pushes and rays at ${seen.size} machines (${flat} of their triangles have no size), ${steps} steps in trains`);
  },
  // cranes swing slowly and clear of what they stand on, and nothing else spins like a top. (They were once told degrees where
  // they count in whole turns, and went round fourteen times a second.)
  async turns() {
    const { life, solids } = await planet();
    const FAST = /wheel|fan|blade|drill|bit|drum|winch|thruster|sheave|rotor|gyro|motor|hook turn/;
    const was = new Map();
    const most = new Map();
    const dt = 1 / 20;
    const hoists = life.all.filter((a) => a.model.bones.some((b) => /crane hook$/.test(b)));
    let hits = 0;
    let looks = 0;
    for (let i = 0; i < 20 * 150; i++) {
      life.step(dt);
      if (i < 40) continue;
      for (const a of life.all) {
        const R = a.rig;
        const w = was.get(a) || was.set(a, []).get(a);
        for (const n of R.order) {
          const j = R.j[n];
          const name = a.model.bones[n];
          if (j.kind !== 'spin' || FAST.test(name)) continue;
          const v = R.v[n];
          if (w[n] !== undefined) {
            const d = abs((((v - w[n] + 0.5) % 1) + 1) % 1 - 0.5) * 360 / dt;
            const k = `${a.id} ${name}`;
            if (d > (most.get(k) || 0)) most.set(k, d);
          }
          w[n] = v;
        }
      }
      if (i % 30) continue;
      for (const a of hoists) {
        for (const b of a.model.bones.filter((q) => / hook$/.test(q) && /crane/.test(q))) {
          const name = b.slice(0, -5);
          const jib = `${name} jib`;
          if (!a.model.move[jib] || !a.model.move[name]) continue;
          const foot = a.world(a.model.move[jib].at, jib);
          const tip = a.world(a.model.move[b].at, jib);
          const long = far(foot, tip);
          const d = tip.map((v, c) => (v - foot[c]) / long);
          const near = solids.near(tip.map((v, c) => (v + foot[c]) / 2), long);
          const own = new Set([name, jib, b]);
          for (let q = near.length - 1; q >= 0; q--) if (near[q].a.actor !== a || own.has(a.model.bones[near[q].i])) near.splice(q, 1);
          const from = foot.map((v, c) => v + d[c] * long * 0.2);
          looks++;
          const hit = solids.ray(from, d, long * 0.8);
          if (hit) { hits++; say(`turns: the ${name} of ${a.key} is in its own ${hit.name}, ${(hit.t + long * 0.2).toFixed(1)} of ${long.toFixed(1)} m along`); }
        }
      }
    }
    const quick = [...most].filter(([k, v]) => v > (/crane/.test(k) ? 12 : 190));
    assert(!quick.length, `too fast: ${quick.map(([k, v]) => `${k} ${v.toFixed(0)} degrees a second`).join(', ')}`);
    assert(looks > 900 && hits === 0, `${hits} of ${looks} times a jib was in its own machine`);
    const cranes = [...most].filter(([k]) => /crane/.test(k)).map(([, v]) => v);
    say(`turns: ${cranes.length} cranes, ${min(...cranes).toFixed(0)} to ${max(...cranes).toFixed(0)} degrees a second, clear of their machines ${looks} times out of ${looks}`);
  },
  async ride() { await ride(1); },
  async ride2() { await ride(0); }, // the other half of the machines, on another core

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

  // six tonnes and a diesel: slow to pull away, slower with a load, and what the ground is made of matters. Roads are worth it
  async grip() {
    IDS.forEach((id) => load(`models/${id}`));
    const life = H.makeLife(globalThis.HobnailModels);
    const truck = life.find('burrow');
    const { bench, measure, until } = require('./hobnail-truck.cjs');
    const L = H.Land;
    const ROAD = { grip: 0.82, drag: 0.1, sink: 0 };
    const road = measure(H, truck, ROAD);
    const full = measure(H, truck, ROAD, { wagon: true, weight: 28 });
    assert(road.t50 > 9 && road.t50 < 16, `0 to 50 on a road takes ${road.t50} s`);
    assert(full.t50 > road.t50 * 1.6, `with 28 t it takes ${full.t50} s`);
    assert(road.stop > 14 && road.stop < 26 && full.stop > road.stop, `it stops in ${road.stop.toFixed(0)} m, and with a load in ${full.stop.toFixed(0)}`);
    let worst = 0;
    for (const [land, [firm, soft]] of Object.entries(H.GROUND)) {
      const a = measure(H, truck, firm);
      const b = measure(H, truck, soft);
      assert(a.top < road.top * 0.86 || land === 'ice', `${land}: no faster across country than on a road (${a.top.toFixed(0)} and ${road.top.toFixed(0)})`);
      assert(a.stop >= road.stop - 1, `${land}: it brakes no better than on a road`);
      assert(b.top < a.top * 0.85, `${land}: soft ground is slower`);
      assert(b.top > 4, `${land}: it always gets out of it, at a walk (${b.top.toFixed(1)} km/h)`);
      worst = max(worst, a.stop);
    }
    assert(worst > road.stop * 2.2, 'on ice it goes on and on');
    { // a run-up carries it through what it cannot start in
      const go = (v) => { const b = bench(H, truck); b.on.put(H.GROUND.heath[1]); b.d.speed = v; b.d.engine.gear = v ? 4 : 1; b.d.engine.throttle = v ? 1 : 0; const z = truck.z; until(b, { y: 1 }, () => false, 12); const far_ = truck.z - z; b.end(); return far_; };
      assert(go(12.5) > go(0) * 3, 'a run-up helps in a bog');
    }
    // where soft ground lies: never on a road, in a town, at a heap or in the mine; in every land, and close enough to a road to be seen from it
    let roads = 0; let beside = 0; let there = 0; const lands = {};
    for (const w of L.ways) for (let i = 1; i < w.P.length - 1; i++) {
      const [x, z] = w.P[i];
      assert.strictEqual(H.softAt(x, z), 0, `soft ground on the road ${w.id}`);
      const g = H.groundAt(x, z);
      if (L.plain(x, z) > 0.5) { assert(g.grip >= 0.55 && g.drag < 0.2, `${w.id} at ${x.toFixed(0)}, ${z.toFixed(0)} is no road: ${JSON.stringify(g)}`); roads++; }
      const [a, b] = w.P[i + 1]; const l = hypot(a - x, b - z) || 1;
      for (const s of [30, -30]) { const p = [x + ((b - z) / l) * s, z - ((a - x) / l) * s]; if (L.plain(...p) > 2) { beside++; there += H.softAt(...p) > 0.45; } }
    }
    assert(there / beside > 0.06 && there / beside < 0.35, `${((there / beside) * 100).toFixed(0)} % of the verge is soft`);
    for (const s of H.PLACES.stores) assert(H.softAt(s.x, s.z) === 0, `soft ground at the heap ${s.id}`);
    for (const t of H.PLACES.towns) assert(H.softAt(t.x + 20, t.z + 20) === 0, `soft ground in ${t.id}`);
    for (let i = 0; i < 40000; i++) { const x = ((i * 0.754877) % 1 - 0.5) * 15000; const z = ((i * 0.569840) % 1 - 0.5) * 15000; if (L.plain(x, z) < 2) continue; const m = L.mix(x, z, [0, 0, 0, 0, 0, 0, 0]); const k = [...m].findIndex((v) => v > 0.8); if (k < 0) continue; const o = lands[k] || (lands[k] = [0, 0]); o[0]++; o[1] += H.softAt(x, z) > 0.45; }
    for (const [k, [n, s]] of Object.entries(lands)) assert(s / n > 0.02 && s / n < 0.35, `${H.PLACES.KINDS[k]}: ${((s / n) * 100).toFixed(0)} % is soft`);
    // a storm makes it worse, everywhere
    const wet = H.groundAt(1500, 3600, { k: 1, rain: 1 }); const dry = H.groundAt(1500, 3600);
    assert(wet.grip < dry.grip && wet.drag > dry.drag, 'rain makes the heath slippery');
    say(`grip: 0 to 50 km/h in ${road.t50.toFixed(0)} s, with 28 t in ${full.t50.toFixed(0)}; ${road.top.toFixed(0)} km/h on a road; stops in ${road.stop.toFixed(0)} m, on ice in ${worst.toFixed(0)}; ${roads} points of road all hard, ${((there / beside) * 100).toFixed(0)} % of the verge soft`);
  },

  // tracks and wheels: what touches the ground stands still while the machine goes over it. Railings stop him, stairs and tracks carry him
  async touch() {
    const { life, solids, dwarf, go } = await planet();
    const dt = 1 / 30;
    let belts = 0; let wheels = 0; const bad = new Set();
    const was = new Map();
    for (let i = 0; i < 30 * 40; i++) {
      life.step(dt);
      for (const a of life.all) {
        const w = was.get(a); const f = [Math.sin(a.yaw), Math.cos(a.yaw)];
        const now = { p: [a.x, a.z], v: {} };
        for (const b of a.model.belts || []) now.v[b.bone] = a.rig.get(b.bone);
        for (const n of a.model.bones) { const j = a.model.move[n]; if (j && j.kind === 'spin' && /wheel/.test(n) && !/steering|saw|bucket|mill|spare|prayer|gantry|hand|gear/.test(n) && abs(j.axis[0]) > 0.95) now.v[n] = a.rig.get(n) * Math.sign(j.axis[0]); }
        if (w) {
          const gone = (a.x - w.p[0]) * f[0] + (a.z - w.p[1]) * f[1];
          if (abs(gone) > 0.004 && abs(gone) < 2 && !a.boat) {
            for (const b of a.model.belts || []) { belts++; if (abs(now.v[b.bone] - w.v[b.bone] + gone) > abs(gone) * 0.3) bad.add(`${a.id}: the links of ${b.bone} slide over the ground (${gone.toFixed(3)} m on, ${(now.v[b.bone] - w.v[b.bone]).toFixed(3)} m of track)`); }
            for (const n of Object.keys(now.v)) if (/wheel/.test(n)) { const d = (((now.v[n] - w.v[n] + 0.5) % 1) + 1) % 1 - 0.5; if (abs(d) > 1e-4 && abs(d) < 0.3) { wheels++; if (d * gone < 0) bad.add(`${a.id}: ${n} turns backwards`); } }
          }
        }
        was.set(a, now);
      }
    }
    assert(!bad.size, [...bad].join('\n'));
    assert(belts > 2000 && wheels > 2000, `${belts} looks at tracks, ${wheels} at wheels`);
    // a ball of his size in the middle of every railing is pushed out sideways, and every flight of stairs is there to stand on
    let rails = 0; let flights = 0; const seen = new Set();
    for (const a of life.all) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      const B = a.model.bones;
      const there = (b) => !(a.model.move[B[b]] && a.model.move[B[b]].kind === 'load'); // a part the Sleeper does not have yet
      for (const [x0, y0, z0, x1, y1, z1, h, bone] of a.model.fences || []) {
        if (!there(bone)) continue;
        const l = hypot(x1 - x0, z1 - z0) || 1; const p = a.world([(x0 + x1) / 2 + ((z1 - z0) / l) * 0.1, (y0 + y1) / 2 + min(0.7, h * 0.6), (z0 + z1) / 2 - ((x1 - x0) / l) * 0.1], B[bone]);
        solids.near(p, 3);
        assert(solids.push(p, 0.34), `${a.id}: he can walk through the railing at ${[x0, y0, z0]}`);
        rails++;
      }
      for (const [x0, y0, z0, x1, y1, z1, , bone] of a.model.ramps || []) {
        if (!there(bone)) continue;
        for (const k of [0.15, 0.5, 0.85]) {
          const p = a.world([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + 0.6, z0 + (z1 - z0) * k], B[bone]);
          solids.near(p, 4);
          const t = solids.ray(p, [0, -1, 0], 2.5);
          assert(t && t.t < 1.2 && t.n[1] > 0.46, `${a.id}: the stairs at ${[x0, y0, z0]} are not there to walk on (${t ? `${t.t.toFixed(2)} m down, ${t.n[1].toFixed(2)}` : 'nothing'})`);
        }
        flights++;
      }
    }
    assert(rails > 3000 && flights > 60, `${rails} railings, ${flights} flights`);
    // on the track of the digger: it takes him along, faster than the digger goes, and does not throw him off
    const dig = life.find('graveyard'); const b = dig.model.belts[0];
    solids.near(dig.world([b.x, b.y + b.r, (b.z0 + b.z1) / 2], b.bone), 6);
    dwarf.p = dig.world([b.x, b.y + b.r + 0.9, b.z0 + 4], b.bone); dwarf.v = [0, 0, 0]; dwarf.mode = 'fall'; dwarf.on = null;
    go(3);
    assert(dwarf.on && dwarf.on.who === dig, 'he stands on the track');
    const u0 = dig.u; const z = dig.local(dwarf.p)[2]; go(6);
    assert(dwarf.on && dwarf.on.who === dig, 'and stays on it');
    const along = dig.local(dwarf.p)[2] - z; assert(abs(along - (dig.u - u0)) < 0.8, `the track takes him ${along.toFixed(1)} m on while it goes ${(dig.u - u0).toFixed(1)} m`);
    // the dust on a machine belongs to the machine: a pattern made from places in the world would slide over it as it goes
    const look = require('fs').readFileSync(require('path').join(__dirname, '../../games/hobnail/look.js'), 'utf8'); const made = look.slice(look.indexOf('const MADE'), look.indexOf('const DEPTH'));
    assert(made.length > 2000 && !/noise\(vPos/.test(made), 'a pattern on a machine that is made from places in the world');
    say(`touch: ${belts} looks at tracks and ${wheels} at wheels, none slides; ${rails} railings stop him, ${flights} flights of stairs carry him, and a track took him ${along.toFixed(1)} m along`);
  },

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
    assert(top > 8 && top < 14, `8 s of throttle give ${(top * 3.6).toFixed(0)} km/h`); // six tonnes and a diesel: 50 km/h take twelve seconds
    assert(hypot(a.x - from[0], a.z - from[1]) > 35, 'it gets somewhere');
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

  // going back with one trailer and with two, on flat ground: with the help it goes where he says and never folds up, by hand it obeys the wheel
  // as real ones do (the other way round, it folds, and pulling forward cures it), and what stands behind stops it
  async back() {
    IDS.forEach((id) => load(`models/${id}`));
    const life = H.makeLife(globalThis.HobnailModels);
    const a = life.find('burrow');
    const { haul } = life;
    const { sin, cos, PI, sign } = Math;
    const D = 180 / PI;
    const wrap = (w) => Math.atan2(sin(w), cos(w));
    const real = [H.Land.foot, H.Land.wet, H.groundAt]; // put back at the end, for the parts that come after
    H.Land.foot = () => 50;
    H.Land.wet = () => 0;
    const firm = { ...H.GROUND.heath[0], soft: 0, hard: 1 };
    H.groundAt = () => firm;
    let tree = null;
    const solid = (x, z, y, r) => { if (!tree) return null; const d = hypot(x - tree[0], z - tree[1]); return d < 1 + r ? [(x - tree[0]) / d, (z - tree[1]) / d, 1 + r - d] : null; };
    const fresh = (wagon, help, bar = 0) => {
      Object.assign(a, { x: 0, z: 0, y: 50, yaw: 0, pitch: 0, roll: 0 });
      a.rig.set('hitch', bar).set('trailer', 0);
      haul.hooked = wagon;
      a.place(); a.rig.pose();
      if (wagon) haul.behind();
      const d = H.makeDriver(a, { haul, solid });
      d.help = help;
      d.start();
      for (let i = 0; i < 100; i++) d.step(1 / 60, {}); // everything folded away
      return d;
    };
    /** Where the last wheels are, and which way they point. */
    const last = () => { const w = haul.hooked ? haul.a : a; const wheels = haul.hooked ? w.world([0, 0, (w.model.bed.wheels[0] + w.model.bed.wheels[1]) / 2]) : w.world([0, 0, -6.6], 'trailer'); return [wheels[0], wheels[2], haul.hooked ? w.yaw : a.yaw + (a.rig.get('hitch') + a.rig.get('trailer')) / D]; };
    const go = (d, s, input, dt = 1 / 60) => {
      const r = { fold: 0, behind: 0, side: 0, apart: 0, bent: 0 };
      let p = last();
      for (let t = 0; t < s; t += dt) {
        d.step(dt, typeof input === 'function' ? input(t) : input);
        for (const e of d.events) if (e.kind in r) r[e.kind]++;
        const q = last();
        assert(Number.isFinite(q[0] + q[1] + q[2]), 'the train is nowhere');
        r.side = max(r.side, abs((q[0] - p[0]) * cos(q[2]) - (q[1] - p[1]) * sin(q[2])) / dt);
        r.bent = max(r.bent, d.bent);
        if (haul.hooked) { const h = a.world([0, 1.12, -8.42], 'trailer'); r.apart = max(r.apart, abs(far(h, haul.a.world([0, 1.14, 4.3])) - 1.82)); }
        p = q;
      }
      return r;
    };
    const told = [];
    for (const wagon of [false, true]) {
      const what = wagon ? 'two trailers' : 'one trailer';
      // the help: straight, to either side, and to a place at right angles
      let d = fresh(wagon, 'tail');
      go(d, 12, { y: -1 });
      assert(a.z < -25 && abs(last()[0]) < 0.05, `${what}: straight back goes to ${last().map((v) => v.toFixed(2))}`);
      for (const x of [1, -1]) {
        d = fresh(wagon, 'tail');
        const r = go(d, 12, { y: -1, x });
        assert(last()[0] * x < -3 && r.fold === 0, `${what}: asked to ${x > 0 ? 'the right' : 'the left'} the tail is at ${last().map((v) => v.toFixed(1))}`); // looking along +z, right is -x
        assert(r.apart < 0.02, `${what}: ${r.apart.toFixed(2)} m from its hook`);
      }
      d = fresh(wagon, 'tail');
      go(d, 45, () => ({ y: -1, x: max(-1, min(1, wrap(PI / 2 - last()[2]) * 2.5)) }));
      assert(abs(wrap(PI / 2 - last()[2])) < 0.02 && d.bent < 0.03, `${what}: round a corner it ends at ${(last()[2] * D).toFixed(1)}°`);
      // somebody who cannot make up his mind, at any rate of pictures
      let worst = 0;
      let side = 0;
      for (const [dt, beat] of [[1 / 60, 3.5], [1 / 60, 1.7], [1 / 30, 5], [1 / 20, 2.6]]) { d = fresh(wagon, 'tail'); const r = go(d, 40, (t) => ({ y: -1, x: t % (2 * beat) < beat ? 1 : -1 }), dt); assert.strictEqual(r.fold, 0, `${what}: it folds with the help on (${beat} s)`); worst = max(worst, r.bent); side = max(side, r.side); }
      assert(side < 1.6, `${what}: its wheels go ${side.toFixed(1)} m/s sideways`);
      // whatever bend he comes out of, let go of the wheel and it comes straight
      for (const s of [3, 6, 10, 14]) for (const x of [1, -1]) { d = fresh(wagon, 'tail'); go(d, s, { y: 1, x }); go(d, 4, { brake: true }); const from = d.bent; const r = go(d, 22, { y: -1 }); assert(r.fold === 0 && d.bent < 0.06, `${what}: after ${s} s of bend (${from.toFixed(2)} folded) it is ${d.bent.toFixed(2)} folded, stopped ${r.fold} times`); }
      // the line on the ground is where it then goes
      for (const x of [0, 1, -0.6]) {
        d = fresh(wagon, 'tail');
        go(d, 4, { y: -1, x });
        const from = [...last()];
        const to = H.Tow.path(d.train(), 10, 0.4, d.ask).map(([px, pz]) => [a.x - sin(a.yaw) * 1.72 + sin(a.yaw) * pz + cos(a.yaw) * px, a.z - cos(a.yaw) * 1.72 + cos(a.yaw) * pz - sin(a.yaw) * px]);
        assert(hypot(to[0][0] - from[0], to[0][1] - from[1]) < 0.12, `${what}: the line starts ${hypot(to[0][0] - from[0], to[0][1] - from[1]).toFixed(2)} m from the wheels`);
        let off = 0;
        for (let i = 0; i < 180; i++) { d.step(1 / 60, { y: -1, x }); const q = last(); off = max(off, min(...to.map((p) => hypot(p[0] - q[0], p[1] - q[1])))); }
        assert(off < 0.45, `${what}: it goes ${off.toFixed(2)} m beside the line`);
      }

      // by hand: the wheel to the right sends the trailer behind the truck to the left, and both fold up in the end
      d = fresh(wagon, 'hand');
      go(d, 0.7, { y: -1, x: 1 });
      const r = go(d, 20, { y: -1 });
      assert(sign(a.rig.get('hitch')) === -1, 'the wheel to the right and the trailer goes the other way');
      assert(r.fold === 1 && d.bent > 0.95 && d.speed === 0, `${what}: by hand it folds up and stops: ${JSON.stringify(r)}, ${d.speed}`);
      const at = [a.x, a.z];
      go(d, 3, { y: -1 });
      assert(hypot(a.x - at[0], a.z - at[1]) < 0.1, 'folded up it goes no further back');
      go(d, 8, { y: 1 });
      assert(d.bent < 0.12, `${what}: pulling forward leaves it ${d.bent.toFixed(2)} folded`);
      // hard, but it can be done: somebody who sees everything 0.3 s late and has only two keys, straight on and round a bend
      for (const bar of [-6, 8]) for (const ask of [() => 0, (t) => (t > 5 && t < 12 ? 0.6 : 0)]) {
        d = fresh(wagon, 'hand', bar);
        const seen = [];
        let x = 0;
        let n = 0;
        const q = go(d, 30, (t) => { seen.push(d.train()); if (n++ % 8 === 0) { const e = H.Tow.wheel(seen[max(0, seen.length - 19)], ask(t)) * D - d.steer; x = abs(e) < 4 ? 0 : -sign(e); } return { y: -1, x }; });
        assert.strictEqual(q.fold, 0, `${what}: by hand nobody can do it`);
      }
      // a tree behind
      for (const help of ['tail', 'hand']) {
        tree = [0.3, wagon ? -33 : -21];
        d = fresh(wagon, help);
        const q = go(d, 25, { y: -1 });
        assert(q.behind > 0 && d.speed > -0.6, `${what}: the tree does not stop it`);
        const p = wagon ? haul.a.world([0, 0, -4.6]) : a.world([0, 0, -8], 'trailer');
        assert(hypot(p[0] - tree[0], p[2] - tree[1]) > 1.2, `${what}: it stands in the tree`);
        const z = a.z;
        go(d, 5, { y: 1 });
        assert(a.z > z + 8, 'and it gets away from it again');
        tree = null;
      }
      told.push(`${what} ${(worst * 100).toFixed(0)} % folded at worst`);
    }
    [H.Land.foot, H.Land.wet, H.groundAt] = real;
    say(`back: with the help ${told.join(', ')}; by hand it folds, and comes straight again`);
  },

  // the inside of the truck: in by the steps, everything within reach and where the picture has it, every seat with a way out of it, a kettle that
  // boils, doors that shut before it drives, and nothing that swings itself loose
  async home() {
    load('models/snug');
    const { life, solids, dwarf } = await planet();
    const a = life.find('burrow');
    const drive = H.makeDriver(a, { solid: () => null });
    const home = H.makeHome(globalThis.HobnailModels.snug, a, null);
    dwarf.home = home;
    const { SPOTS, PERCH, F, WIDE, EYE, DOOR, OUT } = H.HOME;
    const run = (s, input = STILL, o = {}) => { for (let i = 0; i < s * 60; i++) { life.step(1 / 60); if (o.drive) drive.step(1 / 60, o.drive); home.step(1 / 60, o); dwarf.step(1 / 60, input); } };
    run(1);
    assert(home.open === 1 && a.rig.get('house door') > 100, 'the door stands open for him');

    // in by the steps from several places, and only by the steps
    const come = (x, z, s, more = {}) => { const p = a.world([x, 0, z]); dwarf.put(p[0], p[2]); run(0.6); run(s, { ...STILL, y: 1, yaw: a.yaw + Math.PI / 2, ...more }); };
    for (const z of [DOOR - 0.3, DOOR, DOOR + 0.3]) { come(-6, z, 3); assert(dwarf.room && dwarf.q[0] > -1 && abs(dwarf.q[1] - F) < 0.02, `he gets in from ${z.toFixed(1)}: ${dwarf.q}`); }
    come(-6, DOOR, 3, { fast: true }); assert(dwarf.room, 'and at a run');
    for (const z of [-1.7, 2.6]) { come(-6, z, 2.5); assert(!dwarf.room, `there is no way in at ${z}`); }

    // where he can stand, from the door: everything has to be joined up
    const D = 0.05;
    const seen = new Map();
    const key = (x, z) => `${Math.round(x / D)},${Math.round(z / D)}`;
    const free = (x, z) => { const q = [x, 0, z]; home.clear(q); return hypot(q[0] - x, q[2] - z) < 0.012; };
    const queue = [[-0.5, DOOR]];
    seen.set(key(-0.5, DOOR), queue[0]);
    while (queue.length) for (const [x, z] of [queue.shift()]) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [x + i * D, z + j * D]; if (!seen.has(key(...n)) && abs(n[0]) < 3 && abs(n[1]) < 4 && n[0] > OUT && free(...n)) { seen.set(key(...n), n); queue.push(n); } }
    const floor = [...seen.values()];
    const spans = [0, 1].map((k) => [min(...floor.map((p) => p[k])), max(...floor.map((p) => p[k]))]);
    assert(floor.length > 400 && spans[1][1] > 1.8 && spans[1][1] < 2.2 && spans[0][0] < -2.4, `the floor: ${JSON.stringify(spans)}, ${floor.length} places`);
    const near = (x, z) => floor.some((p) => hypot(p[0] - x, p[1] - z) < D);
    for (const [n, P] of Object.entries(PERCH)) assert(near(...P.out), `${n}: he cannot stand where he gets up (${P.out})`);

    // everything he can use: from somewhere he can stand, or from a seat, looking straight at it
    for (const id of Object.keys(H.HOME.AT)) home.have = () => true;
    let least = 1e9;
    for (const s of SPOTS) {
      if (!s.reach) continue;
      const eyes = [...floor.filter((p) => p[0] > -1.3).map((p) => [[p[0], home.floor(dwarf, ...p) + EYE, p[1]], null]), ...Object.entries(PERCH).map(([n, P]) => [P.eye, n])];
      let n = 0;
      for (const [e, perch] of eyes) { const d = s.at.map((v, i) => v - e[i]); const l = hypot(...d); if (l > s.reach + 1) continue; const f = home.look(e, d.map((v) => v / l), { perch }); if (f && f.id === s.id) n++; }
      if (n < least) least = n;
      assert(n > 12, `${s.id}: he gets hold of it from ${n} places`);
      assert(typeof s.text(home) === 'string' && s.text(home).length > 3 && !/undefined|NaN/.test(s.text(home)), s.id);
    }

    // what the words are about is where the picture has it
    const m = globalThis.HobnailModels.snug;
    const u = await H.unpack(m);
    const T = u.T;
    const P = u.r.pos;
    for (const s of SPOTS) {
      if (['door', 'step', 'cab', 'wheel', 'steering', 'mate', 'loft', 'hearth'].includes(s.id)) continue;
      let d = 1e9;
      for (let i = 0; i < m.tris * 3; i++) { const k = T[i] * 3; const l = hypot(P[k] - s.at[0], P[k + 1] - s.at[1], P[k + 2] - s.at[2]); if (l < d) d = l; }
      assert(d < s.r + 0.06, `${s.id}: nothing there, the nearest is ${d.toFixed(2)} m off`);
    }

    // seats: down, and up again by walking
    const use = (id) => { const s = SPOTS.find((q) => q.id === id); return home.use({ spot: s }, dwarf); };
    for (const [n, q] of Object.entries(PERCH)) { home.put(dwarf, 0, 0.3); home.sit(dwarf, n); run(0.2); assert.strictEqual(dwarf.perch, n); const e = a.local(home.eyes(dwarf)); assert(far(e, q.eye) < 0.02, n); run(0.5, { ...STILL, y: 1 }); assert(!dwarf.perch && dwarf.room, `${n}: he gets up`); }
    assert.strictEqual(use('wheel').go, 'drive');

    // tea: water on, a fire, a wait, a mug, and it does not last for ever
    home.fuel = 1;
    use('kettle');
    let wait = 0;
    while (home.kettle.heat < 1 && wait < 120) { run(1); wait++; }
    assert(wait > 15 && wait < 60, `the kettle takes ${wait} s`);
    use('kettle');
    assert(home.tea.left > 0 && !home.kettle.on, 'and there is tea');
    let sips = 0;
    while (home.tea.left > 0 && sips < 20) { use('tea'); run(3); sips++; }
    assert(sips > 2 && sips < 9, `${sips} sips`);
    home.fuel = 0.3;
    use('stove door');
    run(4);
    assert(home.fuel > 0.6 && !home.to['stove door'], 'a log goes on and the stove shuts again');

    // it is under way: everything shuts, nobody falls out, and what hangs swings but not without end
    const swing = [];
    home.put(dwarf, -0.5, DOOR, -Math.PI / 2);
    drive.start();
    const o = { packed: true, drive: { y: 1, x: 0 } };
    let calm = 0;
    for (let i = 0; i < 240; i++) { o.drive = { y: 1, x: Math.sin(i / 14) }; run(0.1, { ...STILL, y: 1, yaw: a.yaw - Math.PI / 2 }, o); swing.push(abs(home.rig.get('lantern x') || 0) + abs(home.rig.get('lantern z') || 0)); assert(i < 20 || dwarf.room, 'he stays in'); if (!dwarf.room) break; }
    assert(home.open === 0 && home.up === 0 && (a.rig.get('steps') || 0) === 0, 'door, roof and steps are in');
    assert(max(...swing) > 3 && max(...swing) < 75, `the lantern swings ${max(...swing).toFixed(0)}°`);
    assert.strictEqual(use('door').say, 'Not while it is under way');
    run(25, STILL, { packed: true, drive: { brake: true } });
    calm = abs(home.rig.get('lantern x') || 0) + abs(home.rig.get('lantern z') || 0);
    assert(calm < 4, `and hangs still again: ${calm.toFixed(1)}°`);

    // out by the door, onto the ground
    drive.stop();
    use('door');
    home.door = 1;
    run(2);
    home.put(dwarf, -0.6, DOOR, -Math.PI / 2);
    run(2.2, { ...STILL, y: 1, yaw: a.yaw - Math.PI / 2 });
    assert(!dwarf.room && dwarf.mode === 'walk' && a.local(dwarf.p)[0] < OUT, `he is outside: ${dwarf.mode} ${a.local(dwarf.p).map((v) => v.toFixed(1))}`);
    // nor is there another way through the walls, wherever he pushes
    let out = 0;
    home.door = 0; run(2);
    for (let k = 0; k < 48; k++) { const p = floor.filter((f) => f[0] > -1.1)[(k * 97) % 300]; home.put(dwarf, p[0], p[1], 0); run(1.5, { ...STILL, y: 1, fast: true, yaw: a.yaw + (k * Math.PI) / 24 }); if (!dwarf.room || dwarf.q[0] < -1.3 || dwarf.q[2] > 2.2 || dwarf.q[2] < -2.1) out++; }
    assert.strictEqual(out, 0, 'no wall lets him through');

    // and it is all as he left it the next time
    home.lit.fairy = false; use('curtain');
    const again = H.makeHome(m, a, JSON.parse(JSON.stringify(home.save())));
    assert.deepStrictEqual(again.save(), home.save(), 'what is saved comes back');
    assert.strictEqual(again.lit.fairy, false);
    say(`home: ${SPOTS.length} things within reach (at least ${least} places for each), ${Object.keys(PERCH).length} places to sit, the kettle takes ${wait} s, the lantern swings ${max(...swing).toFixed(0)}°`);
  },

  // the planet: nobody walks through the Pit, off the map or into somebody else, and the way in and out of the Pit is walkable
  async world() {
    IDS.forEach((id) => load(`models/${id}`));
    const life = H.makeLife(globalThis.HobnailModels);
    const big = life.all.filter((a) => a.tall > 100 && a.id !== 'bough' && !['mile', 'upstop', 'climber'].includes(a.id)); // these are far above everybody: see `mile` and `finds`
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

  // the Hoop: posts stand on the ground, roads, towns and giants pass under, over or beside it, nothing flies through it, and the
  // trains keep to their timetable without ever meeting
  async rail() {
    IDS.forEach((id) => load(`models/${id}`));
    const R = H.rail();
    const life = H.makeLife(globalThis.HobnailModels);
    const T = life.trains;
    assert.strictEqual(R.halts.length, 7);
    const grid = new Map(); // points of the line, every few metres
    for (let u = 0; u < R.L; u += 6) { const q = R.mid(u); const k = `${Math.floor(q.x / 200)},${Math.floor(q.z / 200)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(q); }
    const line = (x, z) => { let best = null; let d = 1e9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of grid.get(`${Math.floor(x / 200) + i},${Math.floor(z / 200) + j}`) || []) { const e = hypot(q.x - x, q.z - z); if (e < d) { d = e; best = q; } } return { d, q: best }; };
    let low = 1e9;
    let steep = 0;
    let bend = 0;
    for (let u = 0; u < R.L; u += 10) {
      const q = R.mid(u);
      const n = R.mid(u + 10);
      low = min(low, q.y - max(0, H.Land.plain(q.x, q.z)));
      steep = max(steep, abs(n.y - q.y) / hypot(n.x - q.x, n.z - q.z));
      bend = max(bend, abs(Math.atan2(Math.sin(n.yaw - q.yaw), Math.cos(n.yaw - q.yaw))) / 10);
    }
    assert(low > 6, `the beam is only ${low.toFixed(1)} m over the ground`);
    assert(steep < 0.08 && 1 / bend > 180, `it climbs ${(steep * 100).toFixed(1)}% and bends at ${(1 / bend).toFixed(0)} m`);
    let posts = 1e9;
    for (const p of R.posts) { assert(p.y - p.ground > 5, 'a post without a height'); posts = min(posts, abs(H.Land.road(p.x, p.z))); }
    assert(posts > 7, `a post stands ${posts.toFixed(1)} m from the middle of a road`);
    for (const h of R.halts) for (let z = -40; z <= 40; z += 10) for (const x of [-15, 15]) { const g = H.Land.at(h.x + Math.cos(h.yaw) * x + Math.sin(h.yaw) * z, h.z - Math.sin(h.yaw) * x + Math.cos(h.yaw) * z); assert(abs(g - h.ground) < 0.2, `${h.name}: the yard is not level (${(g - h.ground).toFixed(2)} m)`); }
    // half an hour: who comes near it, and do the trains keep apart
    const walkers = life.all.filter((a) => a.feet && a.tall > 12);
    const others = life.all.filter((a) => !a.feet && !a.set && a.id !== 'halt'); // boats, trucks, wheels, and whatever stands still
    const still = new Set(others.filter((a) => a.still));
    let foot = 1e9;
    let air = 1e9;
    let apart = 1e9;
    let stops = 0;
    let fast = 0;
    const at = new Map();
    for (let i = 0; i < 4500; i++) {
      life.step(0.4);
      for (const e of T.events) {
        if (e.kind !== 'stands') continue;
        stops++;
        const h = T.halts.get(e.halt.id);
        const q = h.local([e.set.ferry.x, e.set.ferry.y, e.set.ferry.z]);
        assert(abs(abs(q[0]) - 10) < 0.3 && abs(q[2]) < 0.4, `${e.set.id} stops ${q[2].toFixed(2)} m from the tray of ${e.halt.name}`);
        assert(e.set.line.id === 'out' ? q[0] > 0 : q[0] < 0, 'on its own side of the platform');
        const told = at.get(e.set.id + e.halt.id);
        if (told) assert(abs(told - life.t) < 1.5, `the board of ${e.halt.name} was wrong by ${abs(told - life.t).toFixed(1)} s`);
      }
      if (i % 50 === 0) for (const h of R.halts) for (const b of T.board(h.id)) if (b.in > 0) at.set(b.set.id + h.id, life.t + b.in);
      for (const S of T.sets) {
        fast = max(fast, S.now.v);
        for (const P of T.sets) if (P !== S && P.line === S.line) { const d = (((P.now.u - S.now.u) % R.L) + R.L) % R.L; apart = min(apart, d, R.L - d); }
      }
      for (const a of walkers) for (const f of a.feet) { const w = line(f.x, f.z); if (!w.q || w.d > 60) continue; const r = (a.gait.foot || 5) * 0.5 + 5; if (f.y < w.q.y + 7 && w.d - r < foot) { foot = w.d - r; assert(foot > 0, `${a.key} treads on the line`); } }
      for (const a of others) { if (still.has(a) && i) continue; const w = line(a.x, a.z); const b = a.model.box; if (!w.q || w.d > 60 + max(b[1][0], b[1][2])) continue; const lx = (w.q.x - a.x) * Math.cos(a.yaw) - (w.q.z - a.z) * Math.sin(a.yaw); const lz = (w.q.x - a.x) * Math.sin(a.yaw) + (w.q.z - a.z) * Math.cos(a.yaw); if (hypot(max(0, b[0][0] - lx, lx - b[1][0]), max(0, b[0][2] - lz, lz - b[1][2])) > 14) continue; const under = a.y + b[0][1]; const over = a.y + b[1][1]; const gap = max(under - (w.q.y + 6), w.q.y - 3 - over); if (gap < air) { air = gap; assert(gap > 0, `${a.name} (${a.id}) goes through the line at ${a.x.toFixed(0)}, ${a.z.toFixed(0)}: ${gap.toFixed(1)} m`); } }
    }
    assert(apart > 1000, `two trains come within ${apart.toFixed(0)} m of each other`);
    assert(stops > 200 && fast < 126, `${stops} stops, ${fast.toFixed(0)} m/s`);
    say(`rail: ${(R.L / 1000).toFixed(1)} km on ${R.posts.length} posts, ${low.toFixed(0)} m up at least, up to ${(fast * 3.6).toFixed(0)} km/h; ${stops} stops in 30 minutes, ${apart.toFixed(0)} m apart; giants tread ${foot === 1e9 ? 'nowhere near it' : `${foot.toFixed(0)} m from it`}, everything else passes it by ${air === 1e9 ? 'far' : `${air.toFixed(0)} m`}`);
  },

  // on foot: wait on a platform, board, jump at 100 m/s and land where he jumped, get off at the next halt, and never stand in front of one
  async aboard() {
    const { life, solids, dwarf: d } = await planet();
    const T = life.trains;
    for (const q of H.railSolids()) solids.add(q.actor, q.rows, q.index);
    d.trains = T;
    const step = (n, i = {}) => { for (let k = 0; k < n; k++) { life.step(1 / 30); d.step(1 / 30, { x: 0, y: 0, yaw: d.yaw, aim: null, ...i }); } };
    const go = (p, n = 400) => { for (let k = 0; k < n; k++) { const q = p(); const dx = q[0] - d.p[0]; const dz = q[2] - d.p[2]; if (hypot(dx, dz) < 0.3) return true; step(1, { y: 1, yaw: Math.atan2(dx, dz) }); } return false; };
    const h = T.halts.get('thaw');
    d.aboard(h, h.model.seats[0]);
    step(5);
    assert.strictEqual(d.on.who, h, 'he stands on the platform');
    let b = null;
    for (let i = 0; i < 12000; i++) { step(1); b = T.board('thaw')[0]; if (b.set.kind === 'swift' && b.in === 0 && b.set.door === 1) break; }
    const c = b.set.cars[2];
    const door = c.model.move['door 1'].at;
    go(() => c.world([-4, 1.3, door[2] - 0.86]));
    go(() => c.world([-4, 1.3, door[2]]));
    assert(go(() => c.world([0, 1.3, door[2]]), 120), 'he gets through the door');
    assert.strictEqual(d.on.who, c, 'and stands in the coach');
    while (b.set.now.v < 100) step(1);
    const was = c.local(d.p);
    step(1, { jump: true });
    assert.notStrictEqual(d.mode, 'walk', 'he jumps');
    for (let k = 0; k < 90 && d.mode !== 'walk'; k++) step(1);
    const now = c.local(d.p);
    assert(d.on && d.on.who === c && far(was, now) < 0.5, `at ${b.set.now.v.toFixed(0)} m/s he lands ${far(was, now).toFixed(2)} m from where he jumped`);
    go(() => c.world([0, 1.3, -20]), 300);
    assert.strictEqual(d.on.who, b.set.cars[3], 'he walks through to the ferry wagon');
    while (!b.set.now.halt) step(1);
    step(75);
    assert.strictEqual(d.on.who, b.set.cars[3], 'and is still on it at the next halt');
    // on the beam, with a train on its way
    const S = T.sets.find((q) => q.kind === 'swift' && q.now.v > 0) || T.sets[0];
    while (S.now.v < 80) step(1);
    const p = S.line.at(S.now.u + S.nose + 260);
    d.put(p.x, p.z, p.y + 0.3);
    let hit = false;
    for (let k = 0; k < 120 && !hit; k++) { step(1); hit = d.mode !== 'walk' && hypot(d.p[0] - p.x, d.p[2] - p.z) > 1; }
    assert(hit, 'a train that comes throws him off the beam');
    for (let k = 0; k < 900 && d.mode === 'air'; k++) step(1);
    assert(d.p.every(Number.isFinite), 'and he is still somewhere');
    say(`aboard: boards at Thaw, jumps at 100 m/s and lands ${far(was, now).toFixed(2)} m off, walks through to the next car, and a train throws him off the beam`);
  },

  // the truck and its wagon by train: onto the tray, up, over, along, down, and it stands there ready to drive
  async ferry() {
    IDS.forEach((id) => load(`models/${id}`));
    const life = H.makeLife(globalThis.HobnailModels);
    const T = life.trains;
    const { haul } = life;
    const truck = life.find('burrow');
    const d = H.makeDriver(truck, { haul });
    const out = [];
    for (const [from, to, side, hooked] of [['rimside', 'thaw', 1, true], ['bellows', 'ledge', -1, true], ['coldharbour', 'rimside', 1, false]]) {
      const h = T.halts.get(from);
      const p = h.world([(T.halts.size ? 17 : 0) * side, 0, hooked ? 9 : 2]);
      Object.assign(truck, { x: p[0], z: p[2], yaw: h.yaw + 0.3 });
      truck.y = H.Land.at(p[0], p[2]);
      truck.place();
      haul.hooked = hooked;
      if (hooked) haul.behind();
      d.start();
      d.step(1 / 30, {});
      const o = T.offer();
      assert(o && o.halt === from, `${from}: nobody offers a tray`);
      assert(T.take(o, to), 'and off it goes');
      assert(!T.offer(), 'one trip at a time');
      let t = 0;
      let bar = 0;
      let jump = 0;
      let last = null;
      while (T.trip && t < 1500) {
        life.step(1 / 30);
        t += 1 / 30;
        const now = [truck.x, truck.y, truck.z];
        if (last) jump = max(jump, far(now, last) * 30);
        last = now;
        if (hooked && T.trip && T.trip.state !== 'line') { const a = truck.world([0, 1.12, -8.42], 'trailer'); const b = haul.a.world([0, 1.14, 4.3]); bar = max(bar, abs(far(a, b) - 1.82)); }
      }
      const L = T.halts.get(to);
      const q = L.local([truck.x, truck.y, truck.z]);
      assert(!T.trip, `${from} to ${to} never ends`);
      assert(abs(abs(q[0]) - 15) < 0.5 && abs(q[2]) < 20 && abs(truck.y - H.Land.foot(truck.x, truck.z)) < 0.4, `it stands at ${q.map((v) => v.toFixed(1))} of ${L.name}, ${(truck.y - H.Land.foot(truck.x, truck.z)).toFixed(2)} m over the ground`);
      assert(jump < 127, `the truck jumps (${jump.toFixed(0)} m/s)`);
      assert(bar < 0.05, `the bar of the wagon stretches by ${bar.toFixed(2)} m`);
      d.start();
      for (let i = 0; i < 90; i++) d.step(1 / 30, { x: 0, y: 1 });
      assert(d.speed > 2, 'and it drives on');
      out.push(`${from} to ${to} ${(t / 60).toFixed(1)} min`);
    }
    say(`ferry: ${out.join(', ')}`);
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

  // ---------------------------------------------------------------- places to find: clear of all ways, the car, the lift, the logbook
  async finds() {
    const { life, dwarf, go } = await planet();
    const L = H.Land;
    const F = H.PLACES.finds;
    const UP = H.UPLINE;
    // nothing of it stands on a road, on the rails, or in the way of a giant
    for (const a of life.all.filter((q) => q.finds)) {
      const B = a.model.box;
      const R = [B[0][0], B[0][2], B[1][0], B[1][2]].map((v) => v * 0.9);
      if (a.id === 'climber' || a.id === 'upstop') continue;
      for (let u = R[0]; u <= R[2]; u += 12) {
        for (let v = R[1]; v <= R[3]; v += 12) {
          const [x, , z] = a.world([u, 0, v]);
          assert(abs(L.road(x, z)) > 5, `${a.key} stands on a road`);
          assert(H.rail().off(x, z) > 12, `${a.key} stands on the rails`);
        }
      }
      for (const g of life.all) {
        if (!g.feet || g.tall < 80 || !g.path) continue;
        const near = g.path.near(a.x, a.z);
        const p = g.path.at(near);
        const wide = max(...g.rig.legs.map((l) => abs(l.ankle[0]))) + 12;
        const half = max(abs(R[0]), abs(R[2]), abs(R[1]), abs(R[3]));
        assert(hypot(p.x - a.x, p.z - a.z) > wide + half * 0.7 || a.id === 'upfoot', `${g.name} walks through ${a.key}`);
      }
    }
    // the clock of the car: no jumps, and the sign tells the truth
    let was = H.upline(0).y;
    let fast = 0;
    for (let t = 0; t < UP.round * 2; t += 0.1) {
      const q = H.upline(t);
      fast = max(fast, abs(q.y - was) * 10);
      was = q.y;
      if (abs((t % 30) - 15) < 0.05) assert.strictEqual(H.upline(t + q.until('top') + 1).at, 'top', 'the car is where its sign said');
    }
    assert(fast < UP.v + 0.5, `the car makes ${fast.toFixed(0)} m/s`);
    // he stands in the car, and it takes him to the top
    const car = life.find('climber');
    const seat = car.model.seats[0];
    while (H.upline(life.t).at !== 'deck') life.t += 1;
    go(0.2);
    dwarf.aboard(car, seat);
    go(0.5);
    assert(dwarf.on && dwarf.on.who === car, 'he stands in the car');
    let shook = 0;
    let last = dwarf.p[1];
    let v = 0;
    go(UP.wait + UP.ride + 3, STILL, () => { const w = (dwarf.p[1] - last) * 60; shook = max(shook, abs(w - v)); v = w; last = dwarf.p[1]; });
    assert(dwarf.on && dwarf.on.who === car && dwarf.p[1] > UP.top - 5, `the car took him ${dwarf.p[1].toFixed(0)} m up`);
    for (const f of F) if (f.stand !== 'pontoon') assert(hypot(...f.stand) < f.near, `${f.name}: whoever stands where the map puts him has not found it`);
    // the logbook: only on foot or in the truck, each thing once, and all of it can be found
    const log = H.makeLog(life, null);
    const note = (p, how) => { log.step(1, p, how); return log.events.map((e) => e.id); };
    assert.deepStrictEqual(note([F[1].x, 60, F[1].z], 'fly'), [], 'nothing is found from the air');
    assert(note([F[1].x, L.at(F[1].x, F[1].z), F[1].z], 'walk').includes(F[1].id), 'found on foot');
    assert(!note([F[1].x, L.at(F[1].x, F[1].z), F[1].z], 'walk').includes(F[1].id), 'only once');
    const pages = log.pages();
    assert(pages.length >= 30 && pages.filter((q) => q.found).length >= 1);
    for (const g of pages) {
      if (g.kind === 'machine') continue;
      const y = g.over ? g.over + 45 : max(0, L.at(g.x, g.z));
      log.step(1, [g.x, y, g.z], 'walk');
      assert(log.has(g.id), `${g.name} cannot be found where it is`);
    }
    say(`finds: ${F.length} places clear of roads, rails and giants; the car goes ${(UP.way / 1000).toFixed(1)} km up at ${fast.toFixed(0)} m/s with him in it; ${pages.length} pages in the logbook`);
  },

  // ---------------------------------------------------------------- the Long Mile: her clock, her bends, what she flies over, and her lift
  async mile() {
    const { life, dwarf, go } = await planet();
    const L = H.Land;
    const M = H.mile();
    const ship = life.find('mile');
    // what stands below her, in squares of 40 m
    const C = 40;
    const top = new Map();
    const put = (x, z, y, r, who) => { for (let i = Math.floor((x - r) / C); i <= (x + r) / C; i++) for (let j = Math.floor((z - r) / C); j <= (z + r) / C; j++) { const k = `${i} ${j}`; const o = top.get(k); if (!o || o[0] < y) top.set(k, [y, who]); } };
    for (const a of life.all) {
      const B = a.model.box;
      if (a === ship || a.set) continue;
      if (a.id === 'climber' || a.id === 'upstop') { put(a.x, a.z, 3000, 150, a.key); continue; }
      if (!a.path || a.id === 'ropewalk') { put(a.x, a.z, a.y + B[1][1], max(B[1][0], B[1][2]), a.key); continue; }
      const n = Math.ceil(a.path.L / 50);
      for (let i = 0; i < n; i++) {
        const p = a.path.at((i / n) * a.path.L);
        const y = a.high ? a.level(p.x, p.z) + 6 : p.y === undefined ? L.at(p.x, p.z) : p.y;
        put(p.x, p.z, y + B[1][1], max(10, a.id === 'cloudwader' ? 420 : min(B[1][0], B[1][2])), a.key);
      }
    }
    for (const q of L.scatter('trees')) put(q[0], q[2], q[1] + q[3] * 180, 20, 'a tree');
    const lifts = Object.keys(ship.model.move);
    const R = ship.rig;
    let room = 1e9;
    let under = '';
    let bend = 0;
    let jump = 0;
    let was = null;
    const t0 = life.t;
    for (let t = 0; t < M.round; t += 2) {
      ship.life = null;
      ship.t = t;
      H.mileGo(ship, 2);
      for (const b of lifts) {
        const m = ship.model.move[b];
        if (m.kind === 'hinge' && !/fan/.test(b)) { const v = R.get(b); assert(v >= m.lo - 1e-6 && v <= m.hi + 1e-6, `${b} is bent to ${v}`); if (/^(fore|aft) \d$/.test(b)) bend = max(bend, abs(v) / max(abs(m.lo), abs(m.hi))); }
      }
      if (was) jump = max(jump, hypot(ship.x - was[0], ship.y - was[1], ship.z - was[2]));
      was = [ship.x, ship.y, ship.z];
      const q = H.mileAt(t);
      for (let s = -760; s <= 760; s += 95) {
        const p = M.path.at(q.u + s);
        const keel = M.high(q.u + s) - 78;
        for (const w of [-95, 0, 95]) {
          const x = p.x + Math.cos(p.yaw) * w;
          const z = p.z - Math.sin(p.yaw) * w;
          const o = top.get(`${Math.floor(x / C)} ${Math.floor(z / C)}`) || [L.plain(x, z), 'the land'];
          const h = keel - max(o[0], L.plain(x, z));
          if (h < room) { room = h; under = o[1]; }
        }
      }
    }
    assert(room > 5, `she comes within ${room.toFixed(0)} m of ${under}`);
    assert(bend < 0.95, `her hinges go to ${(bend * 100).toFixed(0)}% of what they can`);
    assert(jump < 50, `she jumps ${jump.toFixed(0)} m in two seconds`);
    // the balls that tell the drawing where she is hold all of her: under way, in her sharpest bend and with the lift down
    const { r: rows } = await H.unpack(ship.model);
    for (const t of [0, 210, 240, 400, 700, 1000, 1300]) {
      ship.t = t;
      H.mileGo(ship, 2);
      const B = H.hulls(ship);
      const m = R.m;
      const w = ship.m;
      let out = -1e9;
      for (let i = 0; i < rows.pos.length / 3; i += 5) {
        const o = rows.more[i * 4 + 2] * 16;
        const [x, y, z] = rows.pos.subarray(i * 3, i * 3 + 3);
        const p = [0, 1, 2].map((k) => m[o + k] * x + m[o + 4 + k] * y + m[o + 8 + k] * z + m[o + 12 + k]);
        const q = [0, 1, 2].map((k) => w[k] * p[0] + w[4 + k] * p[1] + w[8 + k] * p[2] + w[12 + k]);
        out = max(out, Math.min(...B.map((b) => hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]) - b[3])));
      }
      assert(out < 0, `at ${t} s a piece of her sticks ${out.toFixed(0)} m out of her balls and would not be drawn`);
    }
    ship.life = life;
    life.t = t0;
    // the clock: the sign says when she comes
    for (const s of M.stops) {
      assert(L.plain(s.x, s.z) > 1 && L.slope(s.x, s.z)[1] > 0.99, `${s.name} is no place for a lift`);
      assert(abs(L.road(s.x, s.z)) > 18 && H.rail().off(s.x, s.z) > 60, `${s.name} is on a road or the rails`);
      const i = H.mileIn(500, s.id);
      const q = H.mileAt(500 + i + 1);
      assert(q.at && q.at.id === s.id, `she is not over ${s.name} when the sign says so`);
    }
    // he walks onto the lift from the ground, and it takes him to her street
    const s = M.stops[0];
    life.t += H.mileIn(life.t, s.id) + 41;
    dwarf.put(s.x + Math.sin(s.yaw) * 24, s.z + Math.cos(s.yaw) * 24);
    go(1.5);
    assert(!dwarf.on || dwarf.on.who !== ship, 'he starts beside the lift');
    const left = H.mileAt(life.t);
    assert(left.drop > 0.999, 'the lift is down');
    go(12, () => { const d = hypot(s.x - dwarf.p[0], s.z - dwarf.p[2]); return { ...STILL, y: d > 2 ? 1 : 0, yaw: Math.atan2(s.x - dwarf.p[0], s.z - dwarf.p[2]) }; });
    assert(dwarf.on && dwarf.on.who === ship, `he is not on the lift: ${dwarf.mode}, ${hypot(s.x - dwarf.p[0], s.z - dwarf.p[2]).toFixed(1)} m from its middle, ${(dwarf.p[1] - s.y).toFixed(2)} m up`);
    go(80);
    assert(dwarf.on && dwarf.on.who === ship && dwarf.p[1] > s.high - 60, `the lift took him to ${dwarf.p[1].toFixed(0)} m; her street is at ${s.high.toFixed(0)}`);
    say(`mile: round in ${(M.round / 60).toFixed(0)} minutes, ${room.toFixed(0)} m over ${under} at the closest, hinges at ${(bend * 100).toFixed(0)}%, and the lift took him ${(dwarf.p[1] - s.y).toFixed(0)} m up`);
  },

  // ---------------------------------------------------------------- the simple versions for far away (dev/models/hobnail/lods.cjs)
  async simple() {
    const files = require('fs').readdirSync(require('path').join(__dirname, '../../games/hobnail/models')).map((f) => f.slice(0, -3));
    const sum = H.OFF.map(() => 0);
    let full = 0;
    let bits = 0;
    let n = 0;
    let worst = [0, ''];
    for (const id of files) {
      load(`models/${id}`);
      const m = globalThis.HobnailModels[id];
      if (!m) continue; // the player's own dwarves come from another builder and are never far away
      n++;
      const { r, T, glass, far } = await H.unpack(m);
      // the first version is the machine itself: every triangle but the glass, once
      const key = (list, t) => { const q = [list[t], list[t + 1], list[t + 2]]; const k = q.indexOf(min(...q)); return `${q[k]},${q[(k + 1) % 3]},${q[(k + 2) % 3]}`; };
      const want = new Map();
      for (let t = 0; t < glass * 3; t += 3) { const k = key(T, t); want.set(k, (want.get(k) || 0) + 1); }
      for (const b of far.bits) for (let t = b.v[0][0]; t < b.v[0][0] + b.v[0][1]; t += 3) { const k = key(far.index, t); assert(want.get(k) > 0, `${id}: a triangle that is not in the model, or twice`); want.set(k, want.get(k) - 1); }
      assert([...want.values()].every((n) => n === 0), `${id}: triangles are missing`);
      full += glass;
      bits += far.bits.length;
      const paint = (at) => { const c = [0, 0, 0, 0]; for (const b of far.bits) { const [s, n] = b.v[min(at, b.v.length - 1)]; for (let t = s; t < s + n; t += 3) { const [p, q, o] = [0, 1, 2].map((k) => far.index[t + k] * 3); const u = [0, 1, 2].map((k) => r.pos[q + k] - r.pos[p + k]); const v = [0, 1, 2].map((k) => r.pos[o + k] - r.pos[p + k]); const area = hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); for (let k = 0; k < 3; k++) for (const w of [p, q, o]) c[k] += (area * r.col[(w / 3) * 4 + k]) / 765; c[3] += area; } } return c.slice(0, 3).map((x) => x / (c[3] || 1)); };
      const own = paint(0);
      for (const b of far.bits) {
        let last = 1e9;
        b.v.forEach(([s, n], l) => {
          assert(n <= last, `${id}: version ${l} has more triangles than the one before`);
          last = n;
          if (l) sum[l - 1] += n / 3;
          if (b.bone < 0 && m.bones.length > 1) return; // this ball is only right while nothing moves; the game takes the one round the whole machine
          for (let t = s; t < s + n; t++) { const v = far.index[t]; assert(hypot(r.pos[v * 3] - b.at[0], r.pos[v * 3 + 1] - b.at[1], r.pos[v * 3 + 2] - b.at[2]) < b.r + 0.02, `${id}: a corner of version ${l} is outside of its ball`); }
        });
      }
      // and it keeps its paint, as long as one can see any of it
      H.OFF.forEach((off, l) => { if (glass < 3000 || off > m.tall * 0.03 || far.bits.every((b) => b.v.length < l + 2)) return; const d = hypot(...paint(l + 1).map((x, k) => x - own[k])); if (d > worst[0]) worst = [d, `${id} at ${off} m`]; });
    }
    assert(worst[0] < 0.2, `the paint of ${worst[1]} is off by ${worst[0].toFixed(2)}`);
    say(`simple: ${n} models in ${bits} bits, ${(full / 1000).toFixed(0)}k triangles; versions ${sum.map((n) => (n / 1000).toFixed(0) + 'k').join(', ')}; paint off by ${worst[0].toFixed(2)} at most (${worst[1]})`);
  },

  // ---------------------------------------------------------------- the settings of the picture (picture.js): no preset with a gap in it, old saves are read
  async picture() {
    load('picture');
    const { FIELDS, PRESETS, STEPS, TASTE } = H.PICTURE;
    const ids = FIELDS.map((f) => f[0]);
    for (const [name, p] of Object.entries(PRESETS)) {
      assert.deepStrictEqual(Object.keys(p).sort(), [...ids].sort(), `${name} has every field and nothing else`);
      for (const [id, , choices] of FIELDS) assert(choices.some((c) => c[0] === p[id]), `${name}: ${id} is one of its choices`);
    }
    // what was saved, by this version, by an older one, and by nobody
    const plain = H.pictureOf({});
    assert(plain.preset === 'auto' && plain.sharp === 'auto' && plain.storms === true);
    assert.strictEqual(H.pictureOf({ graphics: 'low', weather: 'off' }).preset, 'low');
    assert.strictEqual(H.pictureOf({ graphics: 'low', weather: 'off' }).storms, false);
    const own = H.pictureWith(H.pictureWith(plain, 'glow', false), 'limit', 30);
    assert.deepStrictEqual(H.pictureOf({ pic: JSON.parse(JSON.stringify(own)) }), own, 'saved and read again');
    assert.strictEqual(H.pictureOf({ pic: { ...own, glow: 'perhaps', shadows: 3 } }).glow, true, 'nonsense is not read');
    assert.strictEqual(own.preset, 'own');
    const back = H.pictureWith(own, 'preset', 'high');
    assert(back.glow && back.limit === 30 && back.preset === 'high', 'a quality leaves alone what is a matter of taste');
    for (const id of TASTE) assert(ids.includes(id), id);
    // Auto gives way step by step, and never takes back on the way down
    const cost = (p) => [p.scale, -p.ease, p.shadows, p.trees, p.folk];
    for (let i = 1; i < STEPS.length; i++) {
      const [a, b] = [cost(H.picture(plain, i - 1)), cost(H.picture(plain, i))];
      assert(b.every((v, k) => v <= a[k]) && b.some((v, k) => v < a[k]), `step ${i} is lighter than the one before`);
    }
    for (const q of ['high', 'medium', 'low']) assert.deepStrictEqual(H.picture(H.pictureWith(plain, 'preset', q), 6).scale, PRESETS[q].sharp, `${q} stays as sharp as it is`);
    const mine = H.picture(H.pictureWith(plain, 'glow', false), 6);
    assert(mine.scale === STEPS[6][0] && mine.shadows === 4 && mine.trees === 1, 'in his own settings only the sharpness gives way');
    say(`picture: ${FIELDS.length} settings, ${Object.keys(PRESETS).length} qualities, ${STEPS.length} steps down`);
  },

  // ---------------------------------------------------------------- the weather goes by the clock, and what people say about it is true
  async weather() {
    const life = (IDS.forEach((id) => load(`models/${id}`)), H.makeLife(globalThis.HobnailModels));
    const folk = H.makeFolk(H.makeStreets(life));
    const L = H.Land;
    const spots = H.PLACES.towns.map((t) => [t.x, t.z, t.id]);
    const seen = new Map();
    const kinds = new Set();
    let step = 0;
    for (const [x, z, id] of spots) {
      let k = null;
      let on = 0;
      for (let t = 0; t < 3200; t += 4) {
        const q = H.weatherAt(t, x, z);
        for (const n of ['snow', 'rain', 'sand', 'ash', 'bloom']) assert(q[n] >= 0 && q[n] <= 1.0001, `${n} is ${q[n]}`);
        if (k !== null) step = max(step, abs(q.k - k));
        k = q.k;
        if (k > 0.5) { on++; kinds.add(q.kind); }
      }
      seen.set(id, on / 800);
    }
    assert(step < 0.12, `a storm is there at once: ${step.toFixed(2)} in 4 seconds`);
    assert([...seen.values()].some((v) => v > 0) && [...seen.values()].every((v) => v < 0.45), 'it storms all the time somewhere');
    assert(kinds.size >= 3, `towns only see ${[...kinds]}`);
    // whoever says that it comes is right
    for (const [x, z, id] of spots) { const i = H.weatherIn(100, x, z); if (i !== null) assert(H.weatherAt(100 + i, x, z).k > 0.29, `nothing comes to ${id} when they said`); }
    for (let i = 0; i < H.PLACES.geysers.length; i++) { const g = H.PLACES.geysers[i]; let up = 0; for (let t = 0; t < g.every; t++) up += H.geyser(t, i) > 0.5 ? 1 : 0; assert(up > 5 && up < 30, `geyser ${i} blows for ${up} s`); assert(L.plain(g.x, g.z) > 1 && L.slope(g.x, g.z)[1] > 0.9 && abs(L.road(g.x, g.z)) > 40 && H.rail().off(g.x, g.z) > 80, `geyser ${i} is on a slope, a road, the rails or in the sea`); for (const a of life.all) { if (a.high || a.id === 'mile') continue; let d = hypot(a.x - g.x, a.z - g.z); if (a.path) for (let u = 0; u < a.path.L; u += 30) { const p = a.path.at(u); d = min(d, hypot(p.x - g.x, p.z - g.z)); } assert(d > 80, `geyser ${i} blows under ${a.key}, ${d.toFixed(0)} m off`); } }
    // talk: everybody in every town has something to say, nobody says the same thing twice in a row, and the words fit a bubble
    const log = new Set();
    const talk = H.makeTalk(life, folk, life.haul, { knows: (id) => log.has(id) });
    for (const t of H.PLACES.towns) {
      const w = folk.all.find((q) => q.town === t.id);
      if (!w) continue;
      assert((talk.TOWN[t.id] || []).length >= 3, `${t.name} has nothing to say of its own`);
      const said = talk.lines(w, { x: w.x, z: w.z, t: 100, dusk: 1 });
      for (const l of said) assert(l.text.length < 120 && /^[ -~]+$/.test(l.text), `too long or strange: ${l.text}`);
    }
    const w = folk.all.find((q) => q.town === 'bellows');
    const lines = [];
    for (let t = 0; t < 900; t += 0.5) {
      for (const q of folk.all) q.far = hypot(q.x - w.x, q.z - w.z);
      const n = talk.step(0.5, { x: w.x + 1, z: w.z, t, dusk: 0 });
      if (n && n.text !== lines[lines.length - 1]) lines.push(n.text);
    }
    assert(new Set(lines).size >= 8, `in 15 minutes they only said: ${[...new Set(lines)].join(' / ')}`);
    say(`weather: ${[...kinds].join(', ')} in the towns, ${Math.round((max(...seen.values())) * 100)}% of the time at most; ${new Set(lines).size} different lines in 15 minutes`);
  },
};

async function jobs(from, to) {
  const life = H.makeLife(globalThis.HobnailModels);
  const me = makeDriver(H, { life });
  const long = [];
  for (let n = from; n < to; n++) long.push(me.job(n));
  const gap = me.gap;
  assert(me.gap < 1, `the wagon is ${me.gap.toFixed(2)} m from its hook ${me.where}`);
  assert(max(...long) < 45, `one job takes ${max(...long).toFixed(0)} minutes`);
  assert.strictEqual(life.haul.fitted, to - from, 'every part is in him');
  assert(me.stuck < 14, // he backs off and turns when he stands in front of a heap, which with six tonnes takes a while
     `he got stuck ${me.stuck} times`);
  // the wagon stays where it is unhooked, and can be hooked on again
  const { d, step } = me;
  const w = life.haul.a;
  const at = [w.x, w.z];
  step({ x: 0, y: 0, brake: true });
  assert.strictEqual(d.couple(), 'off');
  for (let i = 0; i < 130; i++) step({ x: 0, y: 1 });
  assert(hypot(w.x - at[0], w.z - at[1]) < 0.6, 'the wagon stays behind');
  assert.strictEqual(d.couple(), 'far', 'it cannot be hooked on from far off');
  for (let i = 0; i < 90; i++) step({ x: 0, y: 0, brake: true });
  for (let i = 0; i < 900 && !d.canCouple(); i++) step({ x: 0, y: -0.4 });
  assert.strictEqual(d.couple(), 'on', 'backwards, and on it goes');
  for (let i = 0; i < 60; i++) step({ x: 0, y: 0, brake: true });
  assert(me.hook() < 0.05, 'and it hangs on the hook');
  say(`jobs ${from + 1} to ${to}: ${long.map((m) => m.toFixed(0)).join(', ')} minutes each, stuck ${me.stuck} times, the wagon within ${gap.toFixed(2)} m of its hook`);
}

/** On everything that is big enough to stand on: he gets on, stays where he is while it goes, and can walk about. */
async function ride(half) {
  const { life, dwarf, go } = await planet();
  const done = new Set();
  for (const a of life.all) {
    if (done.has(a.id) || !(a.model.seats || []).length || a.tall < 20 || a.town) continue;
    done.add(a.id);
    if (done.size % 2 !== half) continue;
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

