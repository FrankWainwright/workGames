// A driver for Hobnail who does the jobs of the Sleeper from the first load of iron to the landing at his boot, through the same
// keys as a player: wheel, throttle, brake, load, unload. t-hobnail-rules.cjs uses it, and it also prints how long a job takes:
//   node dev/tests/hobnail-driver.cjs          all seven, one after the other (a minute)
//   node dev/tests/hobnail-driver.cjs 2 4      from the third to the fourth
// Only the truck, the crane, the workshops and the lifters move here. No boats come by, so the heaps are filled up for him.
const { sin, cos, hypot, PI, max, min, abs, atan2 } = Math;
const wrap = (a) => atan2(sin(a), cos(a));

/** H: the rules, all loaded. Returns { jobs(from, to), park, wait, state } */
function makeDriver(H, { life, dt = 1 / 30, tell = () => {} } = {}) {
  const haul = life.haul;
  const truck = life.find('burrow');
  const giant = life.find('sleeper');
  const L = H.Land;
  const streets = H.makeStreets(life);
  const solid = (x, z, y, r) => streets.solid(x, z, y, r) || life.chain.solid(x, z, y, r) || haul.solid(x, z, y, r, false);
  const d = H.makeDriver(truck, { solid, haul });
  const me = { t: 0, gap: 0, stuck: 0, d, solid };
  haul.sit = (x, z) => !solid(x, z, L.at(x, z) + 0.5, 1.5);
  d.start();

  const hook = () => {
    const a = truck.world([0, 1.12, -8.42], 'trailer');
    const b = haul.a.world([0, 1.12, 6.12], 'drawbar');
    return hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  };
  function step(input) {
    d.step(dt, input);
    life.chain.step(dt);
    haul.step(dt);
    me.t += dt;
    if (haul.hooked && me.t > 2) { const g = hook(); if (g > me.gap) { me.gap = g; me.where = `at ${truck.x.toFixed(0)}, ${truck.z.toFixed(0)}, ${(d.speed * 3.6).toFixed(0)} km/h, ${d.ground.name}, ${(-Math.tan(truck.pitch) * 100).toFixed(0)} % up, the wagon ${(-Math.tan(haul.a.pitch) * 100).toFixed(0)} %`; } }
    for (const v of [truck.x, truck.z, haul.a.x, haul.a.z, haul.a.y]) if (!Number.isFinite(v)) throw new Error('the truck is nowhere');
  }
  const steer = (way, most, k = 2.2) => step({ x: max(-1, min(1, -wrap(way - truck.yaw) * k)), y: d.speed < most ? 1 : 0, brake: d.speed > most + 2 });
  const wait = (f, long = 400) => { const t0 = me.t; while (f() && me.t - t0 < long) step({ x: 0, y: 0, brake: true }); return me.t - t0; };

  /** Along the way that the marker shows, round what stands in it. Returns the minutes, or null when he does not get there. */
  function drive(to, end) {
    let way = H.route([truck.x, truck.z], to);
    let i = 0;
    let best = 1e9;
    let bestAt = me.t;
    let stuck = 0;
    const t0 = me.t;
    while (me.t - t0 < 1500) {
      const on = H.along(way, i, truck.x, truck.z, 12 + abs(d.speed) * 0.9);
      const left = hypot(to[0] - truck.x, to[1] - truck.z);
      i = on.i;
      if (left < end) return (me.t - t0) / 60;
      if (on.left + on.off < best - 3) { best = on.left + on.off; bestAt = me.t; }
      if (me.t - bestAt > 18) { // back a little, and another way round
        if (++stuck > 8) { tell(`stuck at ${truck.x.toFixed(0)}, ${truck.z.toFixed(0)}`); return null; }
        me.stuck++;
        tell(`  (caught at ${truck.x.toFixed(0)}, ${truck.z.toFixed(0)}: ${d.ground.name}, ${(-Math.tan(truck.pitch) * 100).toFixed(0)} % up, dug in ${d.sunk.toFixed(1)}, ${on.left.toFixed(0)} m to go)`);
        for (let k = 0; k < 90; k++) step({ x: stuck % 2 ? 0.7 : -0.7, y: -1 });
        for (let k = 0; k < 60; k++) step({ x: stuck % 2 ? -0.8 : 0.8, y: 1 });
        way = H.route([truck.x, truck.z], to);
        i = 0;
        best = 1e9;
        bestAt = me.t;
        continue;
      }
      const free = (w) => { for (let k = 4; k < 9 + abs(d.speed) * 0.8; k += 1.5) { const x = truck.x + sin(w) * k; const z = truck.z + cos(w) * k; if (solid(x, z, L.foot(x, z, 0.85) + 0.5, 1.9)) return false; } return true; };
      const want = atan2(on.mark[0] - truck.x, on.mark[1] - truck.z);
      const round = left > 16 ? [0, 0.2, -0.2, 0.4, -0.4, 0.65, -0.65, 0.95, -0.95, 1.3, -1.3].find((q) => free(want + q)) || 0 : 0;
      const bend = H.along(way, i, truck.x, truck.z, 45).mark;
      steer(want + round, max(4, min(24 - abs(wrap(atan2(bend[0] - truck.x, bend[1] - truck.z) - truck.yaw)) * 26 * min(1.7, 0.7 / ((d.ground && d.ground.grip) || 0.7)), 2 + Math.sqrt(4 * left))));
    }
    return null;
  }

  /** Stops with the crane `off` metres to the side of a place, facing `yaw`. Returns how far it is out. */
  function park(x, z, yaw, off) {
    const f = [sin(yaw), cos(yaw)];
    const at = [x + f[1] * off, z - f[0] * off]; // the crane; the truck stands 11 m further on
    const goal = [at[0] + f[0] * 11.04, at[1] + f[1] * 11.04];
    const back = L.wet(goal[0], goal[1]) > 0.5 ? 70 : 55; // afloat it drifts out of a bend, and needs longer to come straight
    const start = [goal[0] - f[0] * back, goal[1] - f[1] * back];
    drive(start, 8);
    const t0 = me.t;
    while (me.t - t0 < 60) {
      const along = (truck.x - goal[0]) * f[0] + (truck.z - goal[1]) * f[1];
      const beside = (truck.x - goal[0]) * f[1] - (truck.z - goal[1]) * f[0];
      if (along > -0.3) break;
      const most = min(8, max(0.8, Math.sqrt(2.6 * max(0, -along)) - 0.4)); // it is heavy and needs room to stop
      step({ x: max(-1, min(1, -wrap(yaw - Math.atan(beside / 9) - truck.yaw) * 2.6)), y: d.speed < most ? 0.7 : 0, brake: d.speed > most + 0.8 });
    }
    for (let k = 0; k < 30; k++) step({ x: 0, y: 0, brake: true });
    const p = haul.a.world([0, 0, 3.5]);
    return hypot(p[0] - at[0], p[2] - at[1]);
  }

  /** One job, as the words at the top of the screen say it. Returns the minutes, or throws. */
  function job(n) {
    haul.follow(n);
    const o = haul.orders[n];
    const t0 = me.t;
    const no = (why) => { throw new Error(`${o.name}, ${why}: ${JSON.stringify([haul.goal(), haul.look()])}`); };
    for (let k = 0; k < 16 && o.state < 4; k++) {
      const g = haul.goal();
      if (!g) no('nothing to do');
      if (g.wait) { if (wait(() => haul.goal() && haul.goal().text === g.text) > 399) no(`waits for ever: ${g.text}`); continue; }
      const start = me.t;
      if (/^Fetch \d/.test(g.text)) {
        const from = haul.nearest(g.is);
        if (drive([g.x, g.z], 35) === null) no('does not get to the heap');
        if (from.store && from.store.have < from.store.cap / 2) from.store.set(from.store.cap);
        const s = from.store;
        const ok = [[1, 0], [-1, 0], [1, PI], [-1, PI]].some(([side, turn]) => { park(from.x, from.z, (s ? s.yaw : 0) + turn, side * ((s ? s.half[0] : 1.2) + 2.7)); return haul.load(); });
        if (!ok) no('the crane does not reach the heap');
      } else if (/^Bring|^Load/.test(g.text)) {
        if (drive([g.x, g.z], 35) === null) no('does not get to the workshop');
        const ok = [0, PI].some((turn) => { park(o.a.x, o.a.z, o.a.yaw + turn, turn ? -7.4 : 7.4); const l = haul.look(); return o.state === 2 ? haul.load() : !!l.put && l.put.where === 'slip' && haul.put(); });
        if (!ok) no('the crane does not reach the workshop');
      } else if (/^Take/.test(g.text)) {
        const wide = giant.world([20, 0, 260]);
        const p = giant.world(H.PLACES.landing.at);
        if (drive([wide[0], wide[2]], 20) === null) no('does not get to the Sleeper');
        park(p[0], p[2], giant.yaw + PI / 2, -8.6);
        if (!haul.put()) no('the crane does not reach the landing');
      } else no('does not know what to do');
      wait(() => haul.busy);
      tell(`  ${g.text}: ${((me.t - start) / 60).toFixed(1)} min`);
    }
    if (o.state !== 4) no('is not done');
    return (me.t - t0) / 60;
  }
  return Object.assign(me, { step, drive, park, wait, job, hook });
}
module.exports = { makeDriver };

if (require.main === module) {
  const { rules } = require('./hobnail-load.cjs');
  rules().then((H) => {
    const life = H.makeLife(globalThis.HobnailModels);
    const me = makeDriver(H, { life, tell: (t) => console.log(t) });
    const [from = 1, to = 7] = process.argv.slice(2).map(Number);
    for (let n = from - 1; n < to; n++) { const o = life.haul.orders[n]; console.log(`${o.name}, ${H.PARTS[o.part].name}`); console.log(`  all of it: ${me.job(n).toFixed(1)} min`); }
    console.log(`${(me.t / 60).toFixed(0)} minutes in all, ${life.haul.fitted} parts in him, awake ${life.haul.awake.toFixed(1)}`);
  }).catch((e) => { console.error(e); process.exit(1); });
}
