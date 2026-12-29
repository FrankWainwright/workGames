// Hobnail's rules in Node, no page: every joint keeps to its travel, a foot on the ground never slides, a dwarf stays on
// whatever he stands on while it walks, falling is safe, the line gun and the ladders take him up, the tram stays on its
// cable, the truck drives, bends at both pivots and stops at a tree, and in the towns nothing stands on a road, in the water or
// in anybody's way: walkers, trucks, giants and flying boats.
//   node dev/tests/t-hobnail-rules.cjs            all of it, on every core (about half a minute)
//   node dev/tests/t-hobnail-rules.cjs ride       one part: joints, walk, ride, up, rope, drive, world, towns, boats
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { fork } = require('child_process');

const AT = path.resolve(__dirname, '../../games/hobnail');
const load = (name) => vm.runInThisContext(fs.readFileSync(path.join(AT, `${name}.js`), 'utf8'), { filename: `${name}.js` });
globalThis.window = globalThis;
['joints', 'models', 'places', 'land-data', 'land', 'rope', 'life', 'towns', 'solid', 'walk', 'drive'].forEach(load);
const H = globalThis.Hobnail;
const { hypot, max, min, abs } = Math;
let IDS = [];
const ready = async () => { await H.Land.load(); IDS = [...new Set(H.WHO().map((w) => w.is))]; };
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
    assert(low > 46, `the cable is ${low.toFixed(1)} m over the ground somewhere; the ladder needs 44`);
    assert(trunk > 9, `a trunk is ${trunk.toFixed(1)} m from the cable; the tram is 6.6 m to each side`);
    const life = H.makeLife(globalThis.HobnailModels, H.WHO().filter((w) => w.is === 'ropewalk'));
    let off = 0;
    const [a] = life.all;
    for (let i = 0; i < 1150 * 4; i++) {
      life.step(1 / 4);
      for (const [bone, z] of [['fore car', 19.2], ['aft car', -19.2]]) {
        const p = a.world([0, 0, z], bone);
        const q = R.at(a.u + z);
        off = max(off, far(p, [q.x, q.y, q.z]));
      }
    }
    assert(off < 0.7, `a car hangs ${off.toFixed(2)} m beside the cable`);
    const [x, y] = life.all;
    assert(abs(((y.u - x.u) % R.L) - 2380) < 1, 'the two trams keep apart');
    say(`rope: ${(R.L / 1000).toFixed(1)} km of cable, ${low.toFixed(0)} m up at least, trunks ${trunk.toFixed(0)} m off, cars within ${off.toFixed(2)} m of it`);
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
    const big = life.all.filter((a) => a.tall > 100);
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
        if (b.is !== 'pier') {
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

  // flying boats, trucks and giants, with the towns in the way
  async boats() {
    IDS.forEach((id) => load(`models/${id}`));
    const wrong = new Map(); // everything that is wrong, not only the first of it
    const must = (ok, text) => { if (!ok) wrong.set(text, (wrong.get(text) || 0) + 1); };
    const life = H.makeLife(globalThis.HobnailModels);
    const boxes = H.TOWNS().flatMap((id) => H.townPlan(id).boxes.map((b) => ({ ...b, town: id, tall: globalThis.HobnailModels[b.is].tall })));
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
      must(s.most < 60, `${a.key} stood still for ${s.most.toFixed(0)} s`);
      if (a.boat) { must(s.stops >= 1, `${a.key} never came down`); must(s.low > -3 && s.low < 1.5, `${a.key} came down to ${s.low.toFixed(1)} m`); stops += s.stops; }
    }
    const air = min(...[...seen.values()].map((s) => s.air));
    assert(!wrong.size, `\n${[...wrong].slice(0, 25).map(([t, n]) => `  ${t} (${n} times)`).join('\n')}`);
    say(`boats: ${[...seen.keys()].filter((a) => a.boat).length} boats came down ${stops} times in 25 minutes, ${air < 1e8 ? `${air.toFixed(0)} m over the roofs at least` : 'never over a roof'}; trucks and giants keep out of the houses`);
  },
};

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

