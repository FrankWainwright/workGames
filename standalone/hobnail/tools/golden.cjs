// What the browser game's rules answer to a list of questions, for tests/ to compare the C# rules with: node tools/golden.cjs
// The questions are made with dice of its own, so they are the same every time. It writes tests/golden.json.
const fs = require('fs');
const path = require('path');
const { rules, load } = require('../../../dev/tests/hobnail-load.cjs');

let seed = 7; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, pick = (a, b) => a + (b - a) * rnd(), round = (v) => (typeof v === 'number' ? +v.toPrecision(9) : Array.isArray(v) ? v.map(round) : v);

(async () => {
  const H = await rules(), L = H.Land, out = {};
  ['burrow', 'dray', 'cloudwader', 'graveyard', 'bench', 'snug', 'moot', 'works', 'pier'].forEach((id) => load(`models/${id}`));
  const M = globalThis.HobnailModels;

  // the ground: anywhere, and close to the roads, where the towns are
  L.time = 12.5; const spots = []; for (let i = 0; i < 700; i++) spots.push([pick(-7900, 7900), pick(-7900, 7900)]); for (let i = 0; i < 500; i++) { const w = L.ways[i % L.ways.length], p = w.at(pick(0, w.L)); spots.push([p.x + pick(-60, 60), p.z + pick(-60, 60)]); }
  out.land = spots.map(([x, z]) => { const g = H.groundAt(x, z); return round([x, z, L.at(x, z), L.foot(x, z), L.wet(x, z), L.calm(x, z), L.road(x, z), ...L.lie(x, z), H.softAt(x, z), g.grip, g.drag, g.sink]).concat(g.name); });
  out.ways = L.ways.flatMap((w) => [0, 0.21, 0.5, 0.83, 1].map((k) => { const p = w.at(w.L * k); return round([w.L * k, p.x, p.z, p.yaw]); }));

  // joints: every value thrown anew, legs put somewhere near where they stand
  out.rigs = ['burrow', 'dray', 'cloudwader', 'graveyard'].map((id) => {
    const r = H.rigOf(M[id]), sets = [], legs = []; for (const [k, j] of Object.entries(M[id].move)) if (!['ram', 'line', 'ball'].includes(j.kind)) { const lo = j.lo ?? -1, hi = j.hi ?? 1, v = round(pick(lo, hi)); r.set(k, v); sets.push([k, v]); }
    (M[id].legs || []).forEach((l, i) => { const p = round([l.ankle[0] + pick(-40, 40), l.ankle[1] - l.sole + pick(0, 60), l.ankle[2] + pick(-60, 60)]), turn = round(pick(-0.3, 0.3)); legs.push([i, p, turn, round(r.plant(i, p, turn))]); });
    r.pose(); return { id, sets, legs, bones: r.bone.map((b) => round([...b.subarray(0, 3), ...b.subarray(4, 7), ...b.subarray(8, 11), ...b.subarray(12, 15)])), rams: r.rams().map((q) => round(q.now)) };
  });

  // what a machine is to the touch
  { const S = H.makeSolids(), who = []; for (const [id, x, z, yaw] of [['burrow', 0, 0, 0.4], ['bench', 8, 2, 1]]) { const model = M[id], got = await H.unpack(model), a = { model, rig: H.rigOf(model), x, y: 3, z, yaw, R: Math.max(...model.box[1].map((v, i) => Math.max(Math.abs(v), Math.abs(model.box[0][i])))), m: H.math.one() }; const c = Math.cos(yaw), s = Math.sin(yaw); a.m = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, 3, z, 1]; S.add(a, got.r, got.T); who.push(a); }
    S.near([0, 4, 0], 40); out.rays = []; out.pushes = [];
    for (let i = 0; i < 400; i++) { const o = round([pick(-8, 12), pick(2, 9), pick(-10, 8)]), a = pick(0, 6.283), b = pick(-1.2, 0.6), d = round([Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]), h = S.ray(o, d, 30); out.rays.push([o, d, h ? round([h.t, ...h.n]) : null, h ? h.name : '']); const p = round([pick(-3, 9), pick(3, 8), pick(-9, 4)]), q = S.push(p, 0.6); out.pushes.push([p, q ? round([q.deep, ...q.n]) : null]); } }

  // the way the tail goes
  out.paths = Array.from({ length: 24 }, (_, i) => { const s = { steer: pick(-0.5, 0.5), bar: pick(-0.6, 0.6), table: pick(-0.4, 0.4), wag: i % 2 ? pick(-0.7, 0.7) : null, long: 7.5 }, ask = i % 3 ? round(pick(-1, 1)) : null, q = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v === null ? null : round(v)])); return { s: q, ask, wheel: round(H.Tow.wheel(q, ask || 0)), path: H.Tow.path(q, 14, 0.4, ask).filter((_, k) => k % 5 === 0).map(round) }; });

  // whole drives, with the same hands: [seconds, x, y, brake]. Every half second where the truck, the forge and the wagon are
  const DRIVES = [
    { at: [392, -1452, 2.5], wagon: true, weight: 0, help: 'tail', hands: [[4, 0, 1], [3, 0.6, 1], [3, -0.6, 1], [2, 0, 0, 1], [6, 0, -1], [6, 0.7, -1], [6, -0.7, -1], [4, 0, 1]] },
    { at: [392, -1452, 2.5], wagon: true, weight: 28, help: 'hand', hands: [[8, 0, 1], [2, 0, 0, 1], [2, 0.5, -1], [4, 0, -1], [3, -1, -1], [6, 0, -1], [6, 0, 1]] },
    { at: [-3000, -3000, 0.3], wagon: false, weight: 0, help: 'hand', hands: [[10, 0, 1], [5, 1, 1], [5, -1, 1], [4, 0, 0], [6, 0, -1]] },
    { at: [1200, 3500, 1.2], wagon: true, weight: 14, help: 'tail', hands: [[20, 0.1, 1], [6, -0.8, 1], [5, 0, 0, 1], [8, 1, -1]] },
    { at: [1500, -1500, 0.8], wagon: true, weight: 0, help: 'tail', hands: [[20, 0, 1], [10, 0.5, 1]] },
  ];
  out.drives = DRIVES.map((D) => {
    const make = (id, o) => { const rig = H.rigOf(M[id]); for (const [k, v] of Object.entries(M[id].stance || {})) rig.set(k, v); rig.pose(); const A = Object.create(H.Actor.prototype); return Object.assign(A, { model: M[id], rig, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, m: H.math.one(), inv: H.math.one(), ...o }); };
    const [x, z, yaw] = D.at, a = make('burrow', { x, z, yaw, y: L.foot(x, z, 0.85) }), w = make('dray', { x: x - Math.sin(yaw) * 14, z: z - Math.cos(yaw) * 14, yaw }); for (const k of ['hitch', 'trailer', 'front steer left', 'front steer right']) a.rig.set(k, 0); a.rig.pose(); a.place(); w.y = L.foot(w.x, w.z, 0.85); w.place();
    const haul = { a: w, hooked: D.wagon, weight: D.weight, busy: false, pace: 0, settle() {}, halt() {} }, d = H.makeDriver(a, { haul: D.wagon ? haul : null }); L.time = 0; d.help = D.help; d.start(); const at = [], events = []; let t = 0, k = 0;
    for (const [s, hx, hy, brake] of D.hands) for (let i = 0; i < s * 60; i++, k++) { t += 1 / 60; L.time = t; for (const e of d.step(1 / 60, { x: hx, y: hy, brake: !!brake })) events.push([k, e.kind]); if (k % 30 === 29) at.push(round([a.x, a.y, a.z, a.yaw, a.pitch, a.roll, d.speed, d.engine.gear, d.engine.rpm, a.rig.get('hitch'), a.rig.get('trailer'), D.wagon ? w.x : 0, D.wagon ? w.y : 0, D.wagon ? w.z : 0])); }
    return { ...D, at0: D.at, at, events };
  });
  // on foot: over the ground, against walls, up ladders, by jet and by line, and into the truck by its door. [seconds, x, y, yaw, jump, line, the place he aims at]
  { const S = H.makeSolids(), place = (id, x, y, z, yaw) => { const model = M[id], rig = H.rigOf(model); for (const [k, v] of Object.entries(model.stance || {})) rig.set(k, v); rig.pose(); const a = Object.assign(Object.create(H.Actor.prototype), { id, model, rig, x, y, z, yaw, pitch: 0, roll: 0, m: H.math.one(), inv: H.math.one(), R: Math.max(...model.box[1].map((v, i) => Math.max(Math.abs(v), Math.abs(model.box[0][i])))) }); a.place(); return a; };
    const truck = place('burrow', 392, L.foot(392, -1452, 0.85), -1452, 2.5), P = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../assets/world.json'))), moot = P.things.find((t) => t.is === 'moot'), works = P.things.find((t) => t.is === 'works'), who = [truck, ...[moot, works].map((t) => place(t.is, t.x, t.y, t.z, t.yaw || 0))]; for (const a of who) { const got = await H.unpack(a.model); S.add(a, got.r, got.T); }
    const home = H.makeHome(M.snug, truck), door = truck.world([-6, 1, 0.42]), at = (t, x, z) => { const c = Math.cos(t.yaw || 0), s = Math.sin(t.yaw || 0); return [t.x + x * c + z * s, t.z - x * s + z * c]; }, box = (id) => M[id].box;
    const WALKS = [
      { from: [door[0], door[2]], hands: [[4, 0, 1, truck.yaw + Math.PI / 2], [0.6, 0, 0, 0], [1.2, 0, 1, truck.yaw], [1, 0, 1, truck.yaw + Math.PI], [2, 1, 0, truck.yaw], [3, 0, 1, truck.yaw - Math.PI / 2]] },
      { from: at(moot, 0, box('moot')[1][2] + 9), hands: [[4, 0, 1, (moot.yaw || 0) + Math.PI], [2, 0.6, 1, (moot.yaw || 0) + Math.PI, 1], [3, 0, 0, 0], [1.5, 0, 1, 1], [3, 0, 0, 0, 0, 1, [moot.x, moot.y + 9, moot.z]], [2, 0, 1, 2]] },
      { from: at(works, box('works')[1][0] + 7, 3), hands: [[4, 0, 1, (works.yaw || 0) - Math.PI / 2], [3, 1, 0.2, (works.yaw || 0) - Math.PI / 2], [1.4, 0, 1, (works.yaw || 0) - Math.PI / 2, 1], [3, 0, 1, (works.yaw || 0) - Math.PI / 2], [3, 0, 0, 0, 0, 1, [works.x, works.y + 8, works.z]], [3, 0, -1, 0]] },
      { from: [-2600, 900], hands: [[6, 0, 1, 0.4], [3, 1, 0, 0.4, 1], [6, -0.4, 1, 2.4], [3, 0, 0, 0, 0, 1, [-2570, L.at(-2570, 930), 930]], [2, 0, 1, 1]] },
      { from: [1500, -1500], hands: [[8, 0, 1, 1.4], [2, 0, 1, 1.4, 1], [6, 0, 1, 1.4]] },
    ];
    out.walks = WALKS.map((W) => {
      const w = H.makeWalker(S, {}), rows = [], events = []; w.home = home; w.put(...W.from); let k = 0, t = 0; L.time = 0; home.door = home.open = 1;
      for (const h of W.hands) { const [s, x, y, yaw, jump, line, d] = h; for (let i = 0; i < s * 60; i++, k++) { L.time = t += 1 / 60; home.step(1 / 60, { clock: 9, t }); const o = [w.p[0], w.p[1] + 1.1, w.p[2]], q = d && d.map((v, j) => v - o[j]), aim = d && { from: o, way: q.map((v) => v / Math.hypot(...q)) }; for (const e of w.step(1 / 60, { x, y, yaw, jump: !!jump, line: !!line, aim })) events.push([k, e.kind]); if (k % 15 === 14) rows.push([...round([...w.p, w.yaw, ...w.v]), w.mode]); } }
      return { from: round(W.from), hands: W.hands, at: rows, events };
    }); out.stands = who.map((a) => [a.id, ...round([a.x, a.y, a.z, a.yaw])]); }

  fs.writeFileSync(path.resolve(__dirname, '../tests/golden.json'), JSON.stringify(out)); console.log(Object.entries(out).map(([k, v]) => `${v.length} ${k}`).join(', '));
})();
