// The Chase of Hock and Hoof, in Node: the land and its tracks are sound, everything on it can be found, and a horse can go
// anywhere on it without being stopped for good, on the tracks or off them.
//   node dev/tests/t-hock-and-hoof-chase.cjs [land | rides | places | looking]      one part only
const assert = require('assert');
const { roam, H } = require('./hock-roamer.cjs');
const say = (...a) => console.log('[hock-chase]', ...a);
const only = process.argv[2];
const L = H.chase();

if (!only || only === 'land') {
  const { edges, nodes, places, points, logs, shoes } = L;
  // ---------------------------------------------------------------- tracks
  assert(L.length > 18000, `${L.length} m of tracks`);
  let steep = 0;
  for (const e of edges) {
    for (let s = 0; s < e.length; s += 2) {
      const [p, q] = [L.pointOn(e, s), L.pointOn(e, s + 2)];
      steep = Math.max(steep, Math.abs(L.ground(q.x, q.z) - L.ground(p.x, p.z)) / 2);
      L.eachTree(p.x, p.z, 6, (t) => assert(Math.hypot(t.x - p.x, t.z - p.z) > e.half + t.r, `a tree on ${e.name} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`));
      L.eachSolid(p.x, p.z, 6, (t) => assert(Math.hypot(t.x - p.x, t.z - p.z) > e.half + t.r - 0.3, `something solid on ${e.name} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`));
      assert(L.lane(p.x, p.z) < 0.5, `the map of the tracks misses ${e.name} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    }
  }
  assert(steep < 0.26, `a slope of ${(steep * 100).toFixed(0)}%`);
  // it hangs together: nearly every meeting of tracks has three ways out or more, and none is a dead end but a place
  const ends = Object.fromEntries(Object.keys(nodes).map((k) => [k, 0]));
  for (const e of edges) for (const k of [e.a, e.b]) ends[k]++;
  const few = Object.keys(ends).filter((k) => ends[k] < 2);
  assert(few.every((k) => places.some((p) => p.at === k)), `dead ends with nothing at them: ${few}`);
  assert(Object.values(ends).filter((n) => n > 2).length > Object.keys(ends).length * 0.75, 'not enough choice at the crossings');
  // ---------------------------------------------------------------- the ground is the same whichever tile is asked, and nothing jumps
  for (let i = 1; i < L.TI; i += 3) for (let j = 1; j < L.TJ; j += 3) {
    const [a, b] = [L.tile(i - 1, j), L.tile(i, j)];
    for (let k = 0; k <= L.K; k++) assert(Math.abs(a[L.K * (L.K + 1) + k] - b[k]) < 1e-5, `a step between tiles at ${i}, ${j}`);
  }
  // ---------------------------------------------------------------- places, posts, jumps, shoes
  for (const p of places) {
    const w = L.way(L.start.x, L.start.z, p.id);
    assert(p.home || (w.length > 20 && w.length < 3200), `${p.name} is ${w.length.toFixed(0)} m from the yard`);
    assert(p.home || Object.values(nodes).some((n) => n.arms.some((a) => a.to === p.id)), `no post shows the way to ${p.name}`);
    assert(p.name.length < 20 && p.line, p.id);
  }
  for (const n of Object.values(nodes)) {
    assert(L.lane(n.post.x, n.post.z) > 0.3, `the post at ${n.post.x.toFixed(0)}, ${n.post.z.toFixed(0)} stands on the track`);
    assert(n.arms.length, 'a post with nothing on it');
  }
  // an arm points along the first part of the way it is for
  for (const [id, n] of Object.entries(nodes)) for (const a of n.arms) {
    const { e } = L.ways[id][a.to];
    const p = L.pointOn(e, e.a === id ? 9 : e.length - 9);
    const at = L.pointOn(e, e.a === id ? 0 : e.length);
    assert(Math.cos(Math.atan2(-(p.z - at.z), p.x - at.x) - a.h) > 0.8, `the arm to ${a.to} at ${id} points the wrong way`);
  }
  assert(logs.length > 60 && shoes.length === H.CHASE.SHOES, `${logs.length} jumps, ${shoes.length} shoes`);
  for (const l of logs) for (let d = -14; d <= 9; d++) {
    const [x, z] = [l.x + Math.cos(l.turn) * d, l.z - Math.sin(l.turn) * d];
    L.eachTree(x, z, 3, (t) => assert(Math.hypot(t.x - x, t.z - z) > t.r + 0.55, `a tree in the way of the jump at ${l.x.toFixed(0)}, ${l.z.toFixed(0)}`));
  }
  for (const s of shoes) {
    L.eachTree(s.x, s.z, 3, (t) => assert(Math.hypot(t.x - s.x, t.z - s.z) > t.r + 0.4, 'a shoe in a tree'));
    assert(L.ground(s.x, s.z) > 0.1, 'a shoe in the water');
  }
  // ---------------------------------------------------------------- what is about: the same for a seed, and not the same every day
  const about = (seed) => L.day(seed).sights.map((q) => `${q.what}${q.x.toFixed(0)}`).join();
  assert(about(3) === about(3) && new Set([1, 2, 3, 4, 5].map(about)).size === 5);
  const kinds = new Set();
  for (let seed = 1; seed < 9; seed++) for (const q of L.day(seed).sights) {
    kinds.add(q.what);
    assert(H.SIGHTS[q.what] && Math.abs(q.x) < L.X && Math.abs(q.z) < L.Z, q.what);
    assert(q.what === 'heron' || L.ground(q.x, q.z) > 0.05, `a ${q.what} in the water`);
  }
  assert(kinds.size > 16, [...kinds].join());
  // woods where the map says so, and open country where it does not
  const thick = {};
  for (let i = 0; i < 4000; i++) {
    const [x, z] = [(((i * 0.6180339) % 1) - 0.5) * 2 * (L.X - 30), (((i * 0.7548777) % 1) - 0.5) * 2 * (L.Z - 30)];
    let n = 0;
    L.eachTree(x, z, 12, (t) => (n += Math.hypot(t.x - x, t.z - z) < 12));
    const k = (thick[L.kindAt(x, z)] = thick[L.kindAt(x, z)] || [0, 0]);
    k[0] += n;
    k[1]++;
  }
  const mean = Object.fromEntries(Object.entries(thick).map(([k, [a, b]]) => [k, +(a / b).toFixed(1)]));
  assert(mean.pine > 7 && mean.birch > 4 && mean.oak > 2 && mean.field < 0.5 && mean.heath < 0.8, JSON.stringify(mean));
  say(`${(L.length / 1000).toFixed(1)} km of tracks, ${Object.keys(nodes).length} crossings, ${L.count} trees (within 12 m: ${JSON.stringify(mean)}), steepest ${(steep * 100).toFixed(0)}%`);
}

if (!only || only === 'rides') {
  // nobody steers: the horse keeps to the tracks
  for (const [pace, most] of [[1, 0.02], [2, 0.04], [3, 0.06], [4, 0.16]]) {
    const r = roam({ pace, secs: 100 });
    assert(r.off < most, `at pace ${pace} it is off the tracks ${(r.off * 100).toFixed(0)}% of the time`);
    assert(!r.inside && r.stuck < 3, JSON.stringify(r.news));
  }
  // straight across country from anywhere, in any direction, whatever is in the way
  const dice = H.dice(5);
  for (const pace of [2, 3, 4]) {
    let [far, worst, n] = [0, 0, 0];
    for (let i = 0; i < 26; i++) {
      const r = roam({ from: { x: (dice() * 2 - 1) * 640, z: (dice() * 2 - 1) * 520, h: dice() * 6.28 }, pace, secs: 30, seed: i + 1, follow: false, who: H.HORSES[i % H.HORSES.length] });
      assert(r.inside < 0.25, `inside something for ${r.inside.toFixed(1)} s`);
      assert(r.stuck < 5, `stopped for ${r.stuck.toFixed(1)} s at ${r.horse.at.x.toFixed(0)}, ${r.horse.at.z.toFixed(0)}`);
      assert(Math.abs(r.horse.at.x) < L.X && Math.abs(r.horse.at.z) < L.Z, 'off the map');
      far += r.far / r.time;
      worst = Math.max(worst, r.stuck);
      n++;
    }
    say(`across country at pace ${pace}: ${(far / n).toFixed(1)} m/s, longest stop ${worst.toFixed(1)} s`);
  }
  // at the edge it turns back by itself
  const edge = roam({ from: { x: L.X - 40, z: 60, h: 0 }, pace: 4, secs: 25, follow: false });
  assert(edge.news.edge && edge.horse.at.x < L.X - 5, JSON.stringify(edge.news));
}

if (!only || only === 'places') {
  // every place can be ridden to by the map, one after another, and is found on getting there
  let [from, time, far] = [null, 0, 0];
  const found = new Set();
  const list = L.places.filter((p) => !p.home);
  while (list.length) {
    const here = from || L.start;
    list.sort((a, b) => L.way(here.x, here.z, a.id).length - L.way(here.x, here.z, b.id).length);
    const p = list.shift();
    if (found.has(p.id)) continue;
    const r = roam({ from, to: p.id, secs: 420, seed: 3, out: { places: [...found] } });
    assert(r.there, `never got to ${p.name}: at ${r.horse.at.x.toFixed(0)}, ${r.horse.at.z.toFixed(0)} after ${r.time.toFixed(0)} s`);
    assert(!r.inside && r.stuck < 6, `${p.name}: inside for ${r.inside.toFixed(1)} s, stopped for ${r.stuck.toFixed(1)} s`);
    for (const id of r.ride.places) found.add(id);
    from = { x: r.horse.at.x, z: r.horse.at.z, h: r.horse.at.heading };
    time += r.time;
    far += r.far;
  }
  assert(found.size === L.places.length - 1);
  say(`all ${found.size} places in ${(time / 60).toFixed(0)} minutes and ${(far / 1000).toFixed(1)} km at a canter`);
  // and every shoe can be ridden up to
  for (const s of L.shoes) {
    const near = L.points.reduce((a, b) => (Math.hypot(b.x - s.x, b.z - s.z) < Math.hypot(a.x - s.x, a.z - s.z) ? b : a));
    const r = roam({ from: { x: near.x, z: near.z, h: Math.atan2(-(s.z - near.z), s.x - near.x) }, at: s, pace: 2, secs: 60, follow: false });
    assert(r.ride.shoes.has(s.id), `the shoe at ${s.x.toFixed(0)}, ${s.z.toFixed(0)} could not be reached`);
  }
}
if (!only || only === 'looking') {
  // looking always finds something, wherever she is and whichever way she faces, and never gives away what is far off
  const { bonesOf, Moves } = require('./hock-rider.cjs');
  const stand = (x, z, h, known = {}) => {
    const horse = Moves.create({ bones: bonesOf(), x, z, heading: h, seed: 1, ground: L.ground });
    const day = L.day(4);
    return { day, ride: H.roaming(horse, H.rider(horse, { ...H.HORSES[1], ring: { long: 1e4, wide: 1e4 } }), L, day, H.HORSES[1], known) };
  };
  for (let i = 0; i < L.points.length; i += 7) {
    const p = L.points[i];
    const { day, ride } = stand(p.x, p.z, i);
    const q = ride.look();
    assert(q && q.d >= 0, `nothing to look at from ${p.x}, ${p.z}`);
    const nearer = L.places.filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < Math.min(70, q.d) - 0.01);
    assert(!nearer.length, `${q.id} at ${q.d.toFixed(0)} m, but ${nearer.map((o) => o.name)} is nearer`);
    if (q.kind === 'shoe') assert(q.d < 55, 'a lost shoe far off');
    if (q.kind === 'sight') assert(q.first && q.sight.seen && day.sights.includes(q.sight), 'a sight is seen by looking at it');
  }
  // at every place: the place itself, unless something is nearer; and looking again moves on, and then comes back
  for (const p of L.places) {
    const { ride } = stand(p.x + 9, p.z, 0);
    const seen = Array.from({ length: 12 }, () => ride.look());
    assert(seen.some((q) => q.id === p.id), `${p.name} is never looked at: ${seen.map((q) => q.id)}`);
    const fresh = seen.filter((q) => q.fresh).map((q) => q.id);
    assert(new Set(fresh).size === fresh.length, `${p.name}: twice before the others: ${fresh}`);
    assert(seen[11].d <= Math.min(...seen.map((q) => q.d)) + 0.01, `${p.name}: at the end the nearest again`);
  }
  const { ride } = stand(L.shoes[4].x + 5, L.shoes[4].z, 0, { shoes: [4] });
  assert(ride.look().id !== 'shoe4', 'a shoe that has been found is not there to look at');
}
say('fine');
