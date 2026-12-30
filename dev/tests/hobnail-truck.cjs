// How the Burrow of Hobnail drives, on flat ground of every kind: pulling away, top speed, brakes, bends and soft ground. It also
// climbs. Run it after changing a number in drive.js or grip.js:
//   node dev/tests/hobnail-truck.cjs            the truck alone
//   node dev/tests/hobnail-truck.cjs 28         with the wagon behind it, and so many tonnes on the bed
const { rules } = require('./hobnail-load.cjs');
const { hypot, abs, max } = Math;

/** A truck on a plane of one kind of ground. slope: metres up for every metre it goes north. */
function bench(H, truck, { slope = 0, weight = 0, wagon = false } = {}) {
  const L = H.Land;
  const was = { foot: L.foot, wet: L.wet, ground: H.groundAt };
  const on = { put(g) { on.ground = { soft: 0, hard: g.sink ? 0 : 1, ...g }; } };
  on.put(H.GROUND.heath[0]);
  L.foot = (x, z) => 50 + z * slope;
  L.wet = () => 0;
  H.groundAt = () => on.ground;
  Object.assign(truck, { x: 0, z: 0, y: 50, yaw: 0, pitch: -Math.atan(slope), roll: 0 });
  // the wagon counts with its weight only: where it hangs is tested in t-hobnail-rules.cjs
  const d = H.makeDriver(truck, { haul: wagon ? { hooked: true, weight, busy: false } : null });
  d.start();
  for (let i = 0; i < 60; i++) d.step(1 / 30, {});
  const go = (input) => d.step(1 / 30, input);
  return { d, on, go, end() { L.foot = was.foot; L.wet = was.wet; H.groundAt = was.ground; } };
}
const until = (b, input, done, most = 90) => { let t = 0; while (t < most && !done()) { b.go(input); t += 1 / 30; } return t < most ? t : null; };

/** ground: a row of H.GROUND, or the road. Returns the numbers of the table. */
function measure(H, truck, ground, o = {}) {
  const b = bench(H, truck, o);
  b.on.put(ground);
  const { d } = b;
  const kmh = (v) => () => d.speed * 3.6 >= v;
  const t30 = until(b, { y: 1 }, kmh(30));
  const t50 = t30 === null ? null : until(b, { y: 1 }, kmh(50), 90);
  until(b, { y: 1 }, () => false, 60);
  const top = d.speed * 3.6;
  const sunk = d.sunk;
  // brakes from 50 km/h, or from what it does
  d.speed = Math.min(50 / 3.6, d.speed);
  const v0 = d.speed * 3.6;
  const z0 = truck.z;
  until(b, { brake: true }, () => d.speed === 0, 60);
  const stop = hypot(truck.z - z0);
  // a bend at 40 km/h with the wheel hard over: how much of it comes out
  d.speed = 40 / 3.6; d.slide = 0; d.steer = 0;
  let slide = 0; let w = 0;
  for (let i = 0; i < 60; i++) { const y = truck.yaw; d.speed = 40 / 3.6; b.go({ x: 1, y: 0.3 }); slide = max(slide, abs(d.slide)); w = abs(truck.yaw - y) * 30; }
  b.end();
  return { t30, t50: t50 === null ? null : t30 + t50, top, sunk, stop, v0, radius: 40 / 3.6 / w, slide };
}
module.exports = { bench, measure, until };

if (require.main === module) (async () => {
  const H = await rules();
  const life = H.makeLife(globalThis.HobnailModels);
  const truck = life.find('burrow');
  const t = process.argv[2] === undefined ? null : +process.argv[2];
  const o = t === null ? {} : { wagon: true, weight: t };
  const f = (v, n = 1) => (v === null ? '-' : v.toFixed(n)).padStart(7);
  console.log('ground            0-30    0-50     top    sunk    stop  from    bend  slides');
  const rows = [['road', { grip: 0.82, drag: 0.1, sink: 0 }], ['snowy road', { grip: 0.56, drag: 0.14, sink: 0 }]];
  for (const pair of Object.values(H.GROUND)) for (const g of pair) rows.push([g.name, g]);
  for (const [name, g] of rows) { const m = measure(H, truck, g, o); console.log(name.padEnd(15), f(m.t30), f(m.t50), f(m.top, 0), f(m.sunk, 2), f(m.stop, 0), f(m.v0, 0), f(m.radius, 0), f(m.slide)); }
  // soft ground: at full throttle from a stand, with a light foot, and with a run-up of 45 km/h. Metres in 20 seconds
  for (const g of [H.GROUND.heath[1], H.GROUND.snow[1], H.GROUND.canyon[1]]) { const far = [[0, 1], [0, 0.4], [12.5, 1]].map(([v, y]) => { const b = bench(H, truck, o); b.on.put(g); b.d.speed = v; b.d.engine.gear = v ? 4 : 1; b.d.engine.throttle = v ? 1 : 0; const z = truck.z; until(b, { y }, () => false, 20); b.end(); return truck.z - z; }); console.log(g.name.padEnd(15), `floored ${f(far[0], 0)}   gently ${f(far[1], 0)}   with a run-up ${f(far[2], 0)}`); }
  for (const slope of [0.06, 0.12, 0.2, 0.3, 0.42]) { const row = [['road', rows[0][1]], ['Heath', H.GROUND.heath[0]], ['Snow', H.GROUND.snow[0]]].map(([n, g]) => { const b = bench(H, truck, { ...o, slope }); b.on.put(g); until(b, { y: 1 }, () => false, 30); b.end(); return `${n} ${f(b.d.speed * 3.6, 0)}`; }); console.log(`up ${(slope * 100).toFixed(0).padStart(2)} %`.padEnd(15), row.join('   ')); }
})();
