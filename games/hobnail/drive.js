// Hobnail: driving the Burrow, the camper with the forge behind it. No page code, so it also runs in Node (after life.js).
//
//   const w = Hobnail.makeDriver(actor, { S, solid, haul });   actor: the truck in life.all; haul: life.haul, the wagon behind it
//   w.start();  w.step(dt, { x, y, brake, stick });  w.stop();     x: right is +1; y: forward is +1; stick: x is a place, not a key
//   w.couple();                                             hooks the wagon on, or leaves it where it is; says what it did
//
// It is six tonnes with a slow diesel: d.engine has the gear, the revs and the load, d.ground what it stands on (grip.js), d.sunk how far
// it has dug itself in, and d.sway and d.lean how the cab moves. The numbers are at the top; `node dev/tests/hobnail-truck.cjs` prints what
// comes of them. It swims too: the hull floats, and it does about 40 km/h.
//
// The truck goes where its back wheels point and its front wheels steer. The trailer hangs on a bar with a pivot at each end:
// the front end of the bar goes where the truck goes, the back end follows the bar, and the forge follows that. The wagon hangs
// on the tail of the forge and follows it in the same way. While its crane works (haul.busy) nothing drives.
//
// Going back is another craft: tow.js. w.help says who holds the wheel then: 'tail' (x says where the tail should go, and the truck steers for
// it) or 'hand' (x turns the wheel, which stays where it is left; the train can fold up). w.back is true while it goes back, w.bent says
// how far it is folded (1: it goes no further back and has to pull forward), and w.train() is how it stands, for the line on the ground.
// The events 'fold' and 'behind' (a tree or a wall at the tail) come once each time they stop it.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { clamp, RAD } = H.math, { sin, cos, tan, atan2, asin, hypot, exp, max, min, abs, sign } = Math, wrap = (a) => atan2(sin(a), cos(a));
  const FRONT = 2.62, BACK = -1.72, BASE = FRONT - BACK, HITCH = -3.35, BAR = 1.9, TAIL = 1.35, WHEEL = 0.93, SIDE = 1.2, ARM = 0.8, TOP = 25, CREEP = [1.8, 1.2], DRAFT = 0.85, G = 9.8;
  /** How it stands when it is driven: everything folded away. */
  const PACKED = { 'pop-top': 0, 'house door': 0, steps: 0, 'forge roof': 0, counter: 0, awning: 0, 'jack front left': 0, 'jack front right': 0, 'jack back left': 0, 'jack back right': 0, 'crane arm': 0, 'crane elbow': 0 };

  // ------------------------------------------------------------ the engine and the weight
  // A big slow diesel: it always gives the same power, so what it pulls with follows from the speed and the gear, and a load halves it.
  // GEARS: how fast each gear can go (m/s). The first is a crawler for steep banks and soft ground. While it changes gear nothing pulls.
  const POWER = 12.5, GEARS = [2.6, 4.8, 8.2, 12.6, 18, 25.5], PULL = 6.4, IDLE = 600, REDLINE = 2100, SHIFT = 0.42, AIR = 0.0006, STOP = 5.6;
  H.TRUCK = { POWER, GEARS, IDLE, REDLINE };
  /** What a gear pulls with at full throttle, in m/s² for the truck alone. */
  const pullOf = (g, v) => min(g === 0 ? PULL : 3.1, POWER / max(v, GEARS[g] * 0.62)) * clamp((GEARS[g] * 1.04 - v) / (GEARS[g] * 0.06), 0, 1);

  const LIFT = 38, TOW = [0, 1.12, -8.42]; // the hook at the tail of the forge
  const from = (p, w, z, x = 0) => [p[0] + sin(w) * z + cos(w) * x, p[1] + cos(w) * z - sin(w) * x], pull = (p, q, l) => { const x = q[0] - p[0], z = q[1] - p[1], r = hypot(x, z) || 1; return [p[0] + (x / r) * l, p[1] + (z / r) * l]; };
  /** Sets the wagon down on the ground where it is: wheels, bar and lean. truck: what it hangs on, if it does. */
  H.lieDray = (haul, dt, truck) => {
    const w = haul.a, R = w.rig, B = w.model.bed, floor = (z, x) => { const p = from([w.x, w.z], w.yaw, z, x); return H.Land.foot(p[0], p[1], DRAFT); }, k = dt ? 1 - exp(-dt * 9) : 1, [f, b] = B.wheels, F = 2.6, h = [floor(F, B.side), floor(F, -B.side), floor(f, B.side), floor(f, -B.side), floor(b, B.side), floor(b, -B.side)], back = (h[2] + h[3] + h[4] + h[5]) / 4, mid = (f + b) / 2, rise = clamp(((h[0] + h[1]) / 2 - back) / (F - mid), -0.6, 0.6);
    w.pitch += (-atan2(rise, 1) - w.pitch) * k; w.roll += (clamp(atan2((h[2] + h[4] - h[3] - h[5]) / 2, 2 * B.side), -0.4, 0.4) - w.roll) * k; w.y += (back - rise * mid - w.y) * k; w.place();
    // over a sharp edge the bar gets to its end: then the hook lifts the wagon's nose, or holds it down
    if (haul.hooked) { const e = truck.world(TOW, 'trailer')[1], over = e - w.world([0, 1.14, 4.3])[1], most = 1.82 * sin(LIFT * RAD + abs(w.pitch) * 0.5); if (abs(over) > most) { const was = w.pitch, y = w.y - sin(was) * mid; w.pitch = clamp(was - (over - Math.sign(over) * most) / (4.3 - mid), -0.9, 0.9); w.y = y + sin(w.pitch) * mid; w.place(); } }
    const q = haul.bounce || (haul.bounce = [0, 0, 0, 0]); [['front', f, 2], ['back', b, 4]].forEach(([n, z, i], j) => ['left', 'right'].forEach((side, e) => { const p = w.world([B.side * (e ? -1 : 1), 0, z]), v = clamp((h[i + e] - p[1]) / 0.62, -0.2, 0.2); q[j * 2 + e] += (v - q[j * 2 + e]) * (dt ? 1 - exp(-dt * 16) : 1); R.set(`${n} arm ${side}`, asin(q[j * 2 + e]) / RAD); }));
    let bar = 26; if (haul.hooked) { const e = w.local(truck.world(TOW, 'trailer')); bar = -atan2(e[1] - 1.14, e[2] - 4.3) / RAD; } else { const p = w.world([0, 0, B.eye[2]]); bar = asin(clamp((1.14 - 0.12 - w.local([p[0], H.Land.foot(p[0], p[2], DRAFT), p[2]])[1]) / 1.82, -0.4, 0.4)) / RAD; } const was = R.get('drawbar'); R.set('drawbar', haul.hooked ? bar : was + (bar - was) * k); // on the hook it goes where the hook goes
  };

  H.makeDriver = (a, { S = null, solid = null, haul = null } = {}) => {
    const rig = a.rig, d = { a, speed: 0, steer: 0, roll: 0, on: false, bump: 0, events: [], engine: { gear: 1, rpm: IDLE, throttle: 0, load: 0, shift: 0 }, brake: 0, slide: 0, wide: 0, spin: 0, sunk: 0, dial: [0, 0, 0], lever: 0, sway: [0, 0, 0, 0], lean: [0, 0], storm: null, ground: null, help: 'tail', back: false, ask: 0, bent: 0, held: '' }, L = () => H.Land, floor = (x, z) => H.Land.foot(x, z, DRAFT); let R = [0, 0], T = [0, 0], A = [0, 0], Q = [0, 0], fold = 0, y = 0, was = {}, gap = 0;
    const f = () => [sin(a.yaw), cos(a.yaw)], W = haul && haul.a, AX = W && (W.model.bed.wheels[0] + W.model.bed.wheels[1]) / 2;
    /** Read the places of the bar and the forge off the joints. */
    function read() { const o = [a.x, a.z], h = from(o, a.yaw, HITCH), b = a.yaw + (rig.get('hitch') || 0) * RAD, t = b + (rig.get('trailer') || 0) * RAD; R = from(o, a.yaw, BACK); T = from(h, b, -BAR); A = from(T, t, -TAIL); if (W) { Q = from([W.x, W.z], W.yaw, AX); d.tail = t; } }
    /** Where the hook is, seen from above, and how far behind it the wheels of the wagon run: less on a slope. */
    const hook = () => { const p = a.world(TOW, 'trailer'); return [p[0], p[2]]; }, long = () => { const p = W.pitch, up = a.world(TOW, 'trailer')[1] - (W.y + 1.14 * cos(p) - 4.3 * sin(p)); return (4.3 - AX) * cos(p) + 1.14 * sin(p) + Math.sqrt(max(0.8, 1.82 * 1.82 - up * up)); };
    /** The wagon, dragged by the tail of the forge. It gives way to trees and walls, or the truck would pull it through them; going back, they stop it instead (behind). */
    function tow(dt) {
      const e = hook(); gap = max(0, gap - dt * 2.5); const l = long() + gap; Q = pull(e, Q, l); let wag = clamp(wrap(atan2(e[0] - Q[0], e[1] - Q[1]) - d.tail), -1.25, 1.25); Q = from(e, d.tail + wag, -l); let push = [0, 0];
      if (!d.back) for (const z of [2.2, -3.6]) { const p = from(Q, d.tail + wag, z - AX), h = floor(p[0], p[1]), t = solid && solid(p[0], p[1], h, 1.35); if (t) { push[0] += t[0] * t[2]; push[1] += t[1] * t[2]; } if (S) { const q = S.push([p[0], h + 1.7, p[1]], 1.2); if (q && abs(q.n[1]) < 0.8) { push[0] += q.n[0] * q.deep; push[1] += q.n[2] * q.deep; } } }
      if (push[0] || push[1]) { Q = pull(e, [Q[0] + push[0] * 1.6, Q[1] + push[1] * 1.6], l); wag = clamp(wrap(atan2(e[0] - Q[0], e[1] - Q[1]) - d.tail), -1.25, 1.25); Q = from(e, d.tail + wag, -l); d.speed *= exp(-dt * 1.5); }
      W.yaw = wrap(d.tail + wag); [W.x, W.z] = from(Q, W.yaw, -AX); for (const k of ['front wheel left', 'front wheel right', 'back wheel left', 'back wheel right']) W.rig.set(k, (d.roll * WHEEL / 0.7) % 1); H.lieDray(haul, dt, a); W.rig.pose(); haul.settle();
    }
    /** How the train stands, for tow.js. */
    d.train = () => { const Z = haul && haul.hooked && W; return { steer: d.steer * RAD, bar: (rig.get('hitch') || 0) * RAD, table: (rig.get('trailer') || 0) * RAD, wag: Z ? clamp(wrap(W.yaw - (d.tail ?? a.yaw)), -1.25, 1.25) : null, long: Z ? long() + gap : 7.5 }; };
    /** What is behind the truck if the forge stood at P and looked along t: how the wagon stands to it, and how deep any of it is in trees and walls. */
    function behind(P, t) {
      let n = 0, wag = null; const at = (p, r) => { const h = floor(p[0], p[1]), q = solid && solid(p[0], p[1], h, r); if (q) n = max(n, q[2]); if (S) { const k = S.push([p[0], h + 1.7, p[1]], r - 0.1); if (k && abs(k.n[1]) < 0.8) n = max(n, k.deep); } };
      at(from(P, t, -0.55), 1.3); if (haul && haul.hooked && W) { const e = from(P, t, -H.Tow.M2), q = pull(e, Q, long() + gap), w = atan2(e[0] - q[0], e[1] - q[1]); wag = wrap(w - t); at(from(q, w, 2.2 - AX), 1.35); at(from(q, w, -3.6 - AX), 1.35); } return { deep: n, wag };
    }
    /** How far the eye of its bar is from the hook, and how it stands to the forge: can it be hooked on? */
    d.canCouple = () => { if (!W || haul.hooked) return false; const h = a.world(TOW, 'trailer'), e = from([W.x, W.z], W.yaw, W.model.bed.eye[2]); return hypot(h[0] - e[0], h[2] - e[1]) < 3.2 && abs(wrap(W.yaw - (d.tail || a.yaw))) < 1.2; };
    d.couple = () => { if (!W || haul.busy) return ''; if (haul.hooked) { haul.hooked = false; H.lieDray(haul, 0, a); W.rig.pose(); return 'off'; } read(); if (!d.canCouple()) return 'far'; const e = hook(); gap = hypot(e[0] - Q[0], e[1] - Q[1]) - long(); haul.hooked = true; return 'on'; };
    function lie(dt) {
      const o = [a.x, a.z], at = (z, x) => { const p = from(o, a.yaw, z, x); return floor(p[0], p[1]); }, w = [at(FRONT, SIDE), at(FRONT, -SIDE), at(BACK, SIDE), at(BACK, -SIDE)], fr = (w[0] + w[1]) / 2, bk = (w[2] + w[3]) / 2, k = dt ? 1 - exp(-dt * 10) : 1;
      y = bk + ((fr - bk) * -BACK) / BASE; const pitch = -atan2(fr - bk, BASE), roll = clamp(atan2((w[0] + w[2] - w[1] - w[3]) / 2, 2 * SIDE), -0.5, 0.5); a.y += (y - a.y) * k; d.lean[0] += (pitch - d.lean[0]) * k; d.lean[1] += (roll - d.lean[1]) * k; a.pitch = d.lean[0] + d.sway[0]; a.roll = d.lean[1] + d.sway[1]; a.place();
      const lift = (i, z, x) => { const p = a.world([x, 0, z]); return clamp((w[i] - p[1]) / ARM, -0.2, 0.2); }, q = d.bounce || (d.bounce = [0, 0, 0, 0, 0, 0]), go = (i, v) => (q[i] += (v - q[i]) * (dt ? 1 - exp(-dt * 16) : 1));
      rig.set('front arm left', -asin(go(0, lift(0, FRONT, SIDE))) / RAD); rig.set('front arm right', -asin(go(1, lift(1, FRONT, -SIDE))) / RAD); rig.set('back arm left', asin(go(2, lift(2, BACK, SIDE))) / RAD); rig.set('back arm right', asin(go(3, lift(3, BACK, -SIDE))) / RAD);
      const side = [cos(d.tail || a.yaw) * SIDE, -sin(d.tail || a.yaw) * SIDE]; [1, -1].forEach((s, i) => { const x = A[0] + side[0] * s, z = A[1] + side[1] * s, p = a.local([x, floor(x, z), z]); rig.set(i ? 'trailer arm right' : 'trailer arm left', asin(go(4 + i, clamp(p[1] / ARM, -0.2, 0.2))) / RAD); });
    }
    d.start = () => { d.on = true; a.parked = false; a.free = true; d.speed = d.steer = d.slide = d.spin = d.sunk = d.brake = d.wide = d.ask = d.bent = 0; d.back = false; d.held = ''; Object.assign(d.engine, { gear: 1, rpm: IDLE, throttle: 0, load: 0, shift: 0 }); d.sway.fill(0); d.lean = [a.pitch, a.roll]; read(); was = Object.fromEntries(Object.keys(PACKED).map((k) => [k, rig.get(k) || 0])); fold = 0; };
    d.stop = () => { d.on = false; d.speed = d.slide = d.spin = 0; if (haul) haul.pace = 0; };
    d.step = (dt, { x = 0, y: go = 0, brake = false, stick = false } = {}) => {
      d.events.length = 0; if (fold < 1) { fold = min(1, fold + dt / 1.6); for (const k in PACKED) if (!a.home || !H.HOME.OWN.includes(k)) rig.set(k, was[k] + (PACKED[k] - was[k]) * fold); if (fold < 1 && d.speed === 0) go = 0; } if (haul && haul.busy) { if (go) haul.halt(); go = 0; brake = true; }
      const v = d.speed, E = d.engine, way = sign(v), pace = abs(v), g = (d.ground = H.groundAt(a.x, a.z, d.storm)), wet = min(1, H.Land.wet(a.x, a.z) / DRAFT), hooked = haul && haul.hooked, mass = hooked ? 1.2 + haul.weight / 48 : 1; d.wet = wet;
      // the wheel is heavy: it takes most of a second from side to side, and longer the faster it goes
      const most = 34 * (1 - 0.82 * min(1, pace / 17) ** 0.8), turn = (62 - 30 * min(1, pace / TOP)) * dt, to = clamp(-x, -1, 1) * most; d.back = v < -0.03 || (go < 0 && v < 0.3); let s = d.back ? d.train() : null;
      if (!d.back) { d.ask = 0; d.steer += clamp((to - d.steer) * (1 - exp(-dt * 7)), -turn, turn); }
      else if (d.help === 'tail') { d.ask += clamp(clamp(x, -1, 1) - d.ask, -1.4 * dt, 1.4 * dt); d.steer += clamp((H.Tow.wheel(s, d.ask) / RAD - d.steer) * (1 - exp(-dt * 9)), -62 * dt, 62 * dt); } // he says where the tail goes, and the wheel turns by itself
      else if (stick) d.steer += clamp((-clamp(x, -1, 1) * 32 - d.steer) * (1 - exp(-dt * 7)), -62 * dt, 62 * dt); else { const n = d.steer - clamp(x, -1, 1) * 45 * dt; d.steer = d.steer && x && sign(n) !== sign(d.steer) ? 0 : clamp(n, -32, 32); } // by hand it stays where he leaves it
      // the pedal: the engine follows it slowly. While it stands on the brake there is no power
      const stop = brake || (go && pace > 0.3 && sign(go) !== way), ask = stop ? 0 : abs(go), dir = pace > 0.3 ? way : sign(go || 1); E.throttle += clamp(ask - E.throttle, -dt * 3.5, dt * 1.35); d.brake += clamp((stop ? 1 : 0) - d.brake, -dt * 6, dt * 3.4);
      // what holds it back: the ground, the air, the water, the slope
      const sunk = d.sunk, soft = g.drag * (1 + 1.4 * sunk) + g.sink * sunk * 1.5, hold = soft * (1 - wet) + AIR * v * v + wet * 0.0085 * v * v, up = -sin(a.pitch), hill = G * up * (E.throttle > 0.1 || pace > 0.6 ? 0.72 : 0); // up: the nose points uphill
      // gears: up when the engine runs out of breath and the next one can still pull, down when it labours
      if (E.shift > 0) E.shift -= dt; else { const need = hold + hill * dir + 0.05, can = (k) => pullOf(k, pace) / mass; let k = E.gear; if (dir < 0 || wet > 0.6) k = wet > 0.6 ? 3 : 1; else if (k < 5 && pace > GEARS[k] * 0.93 && (can(k + 1) > need * 1.03 || k === 0)) k++; else if (k > 0 && (pace < GEARS[k - 1] * 0.62 || (can(k) < need && pace < GEARS[k - 1] * 0.97 && can(k - 1) > can(k)))) k--; if (k !== E.gear) { E.gear = k; if (pace > 0.8) { E.shift = SHIFT; d.events.push({ kind: 'shift', up: k > E.gear }); } } }
      // the tyres: what they can push with, and whether they spin. Wheels that spin throw the ground out behind them and sink
      const grip = g.grip * G * (hooked ? 1 / (1 + (mass - 1) * 0.45) : 1), want = E.shift > 0 ? 0 : (E.throttle * pullOf(E.gear, pace)) / mass, spin = wet > 0.6 ? 0 : clamp((want - grip) / grip, 0, 1), thrust = min(want, grip * (1 - 0.18 * spin)) * (wet > 0.6 ? 1.15 : 1);
      d.spin += (max(spin, 0) - d.spin) * (1 - exp(-dt * 8)); d.sunk = clamp(sunk + (d.spin * g.sink * 0.42 + (g.sink > 0.5 && pace < 0.4 && E.throttle > 0.3 ? 0.06 : 0) - pace * (0.012 + 0.1 * (1 - min(1, g.sink)))) * dt, 0, 1);
      const bite = min(STOP / (hooked ? 1 + (mass - 1) * 0.35 : 1), grip * 0.94) * d.brake; let acc = thrust * dir - (go || pace > 0.3 ? hill : 0) - way * (hold + (ask ? 0 : 0.22 + 0.012 * pace) + bite);
      if (ask > 0.3 && pace < 1.9 && E.shift <= 0 && abs(up) < 0.42) acc = dir * max(acc * dir, 0.62 - pace * 0.33); // it never gets stuck for good: in the crawler it always digs itself forward, at a walk
      let n = v + acc * dt; if ((stop || !go) && way && sign(n) !== way) n = 0; if (!go && abs(n) < 0.12) n = 0; if (d.back) { const most = d.help === 'tail' ? H.Tow.pace(s, d.ask, d.steer * RAD) : abs(s.table) > 0.06 ? 0.4 : CREEP[hooked ? 1 : 0] * (1 - 0.6 * clamp((d.bent - 0.2) / 0.5, 0, 1)); n = v < -most ? min(n + 4 * dt, v + 4 * dt, 0) : max(n, -most); }
      d.speed = clamp(n, -6, TOP + 9);
      E.rpm += (((E.shift > 0 ? 0.62 : 1) * max(IDLE + 520 * E.throttle * (pace < 2 ? 1 : 0), IDLE + (REDLINE - IDLE) * min(1.08, (pace * (1 + d.spin * 1.6)) / GEARS[E.gear])) + (E.shift > 0 ? 0.3 * IDLE : 0)) - E.rpm) * (1 - exp(-dt * 6)); E.load = (E.throttle * (E.shift > 0 ? 0.1 : 1) * min(1, 0.35 + want / 2.2));
      const o0 = [a.x, a.z], yaw0 = a.yaw, R0 = R, m = d.speed * dt, side = (wet > 0.6 ? 3.4 : g.grip * G * cos(a.roll)) * Math.sqrt(max(0.12, 1 - ((thrust + bite) / (grip + 0.01)) ** 2 * 0.8));
      // a bend needs grip too. When the front wheels run out of it the truck goes straight on, and when all of them do it slides sideways
      let w1 = (d.speed / BASE) * tan(d.steer * RAD); const bend = abs(d.speed * w1), top = side * 1.14; d.wide = bend > top ? 1 - top / bend : 0; if (bend > top) w1 *= top / bend; const dy = w1 * dt; a.yaw = wrap(a.yaw + dy); let w = f(); const r = [cos(a.yaw), -sin(a.yaw)];
      let u = d.slide - d.speed * sin(dy) - G * sin(a.roll) * dt * 0.8; u -= clamp(u, -side * dt, side * dt); if (wet > 0.6) u *= exp(-dt * 2.2); d.slide = clamp(u, -9, 9); const ms = d.slide * dt;
      const next = from([R[0] + w[0] * m + r[0] * ms, R[1] + w[1] * m + r[1] * ms], a.yaw, -BACK);
      // a step in the ground that no wheel gets up
      const nose = from(next, a.yaw, m >= 0 ? FRONT + 0.6 : HITCH), rise = floor(nose[0], nose[1]) - floor(next[0], next[1]); if (rise / (FRONT + 0.6) > 1.05 && m >= 0) { d.hit(abs(d.speed)); d.speed = 0; } else { R = [R[0] + w[0] * m + r[0] * ms, R[1] + w[1] * m + r[1] * ms]; }
      let o = from(R, a.yaw, -BACK), push = [0, 0]; for (const z of [2.6, -1.4]) { const p = from(o, a.yaw, z), h = floor(p[0], p[1]), t = solid && solid(p[0], p[1], h, 1.35); if (t) { push[0] += t[0] * t[2]; push[1] += t[1] * t[2]; } if (S) { const q = S.push([p[0], h + 1.9, p[1]], 1.3); if (q && abs(q.n[1]) < 0.8) { const l = hypot(q.n[0], q.n[2]) || 1; push[0] += (q.n[0] / l) * q.deep; push[1] += (q.n[2] / l) * q.deep; } } }
      if (push[0] || push[1]) { R = [R[0] + push[0], R[1] + push[1]]; o = from(R, a.yaw, -BACK); const into = -(push[0] * w[0] + push[1] * w[1]) * sign(d.speed || 1); if (into > 0) { d.hit(abs(d.speed)); d.speed *= exp(-dt * 40); } d.slide *= exp(-dt * 20); }
      const lim = H.Land.HALF - 300; o[0] = clamp(o[0], -lim, lim); o[1] = clamp(o[1], -lim, lim); a.x = o[0]; a.z = o[1]; R = from(o, a.yaw, BACK);
      // the bar, then the forge. Forward each is dragged by its front end; backwards the rams hold the turntable, so both are one piece whose wheels only roll
      let hx = from(o, a.yaw, HITCH), bar, tail;
      if (!d.back) { d.held = ''; T = pull(hx, T, BAR); bar = clamp(wrap(atan2(hx[0] - T[0], hx[1] - T[1]) - a.yaw), -1.15, 1.15); T = from(hx, a.yaw + bar, -BAR); A = pull(T, A, TAIL); tail = clamp(wrap(atan2(T[0] - A[0], T[1] - A[1]) - a.yaw - bar), -1.2, 1.2); }
      else {
        const was_ = H.Tow.bent(s); H.Tow.rams(s, d.help === 'tail' ? H.Tow.table(s, d.ask) : 0, dt); tail = s.table;
        const h0 = from(o0, yaw0, HITCH), t = yaw0 + s.bar + tail, go_ = (hx[0] - h0[0]) * cos(t) - (hx[1] - h0[1]) * sin(t); bar = s.bar + go_ / (BAR * cos(tail) + TAIL) - wrap(a.yaw - yaw0);
        const put = () => { T = from(hx, a.yaw + bar, -BAR); A = from(T, a.yaw + bar + tail, -TAIL); }; const A0 = A, t0 = d.tail ?? t; put();
        const now = behind(A, a.yaw + bar + tail), bent = H.Tow.bent({ bar, table: tail, wag: now.wag }), folds = bent >= 1 && bent > was_ - 1e-4, hits = !folds && now.deep > 0.02 && now.deep > behind(A0, t0).deep + 1e-4;
        if (folds || hits) { const kind = folds ? 'fold' : 'behind'; if (d.held !== kind) d.events.push({ kind, hard: min(1, abs(d.speed) / 4) }); d.held = kind; d.speed = d.slide = 0; a.yaw = yaw0; R = R0; o = o0; [a.x, a.z] = o; hx = h0; bar = s.bar; put(); } else if (d.speed < -0.3) d.held = '';
      }
      d.tail = a.yaw + bar + tail; A = from(T, d.tail, -TAIL); rig.set('hitch', bar / RAD); rig.set('trailer', tail / RAD);
      const real = hypot(a.x - o0[0], a.z - o0[1]) * sign(d.speed || 1); d.roll += (real * (1 - 0.7 * d.brake * (bite > grip * 0.9 ? 1 : 0)) + d.spin * dir * 5 * dt) / WHEEL / (Math.PI * 2); for (const k of ['front wheel left', 'front wheel right', 'back wheel left', 'back wheel right', 'trailer wheel left', 'trailer wheel right']) rig.set(k, d.roll % 1); rig.set('front steer left', d.steer); rig.set('front steer right', d.steer); rig.set('steering wheel', (d.steer / 34) * 0.8);
      // the instruments: up to 100 km/h, up to 2,400 turns, and how much the ground holds
      d.dial[0] += (abs(d.speed) * (1 + d.spin * 1.2) * 9 - d.dial[0]) * (1 - exp(-dt * 6)); d.dial[1] += (E.rpm / 9.6 - d.dial[1]) * (1 - exp(-dt * 14)); d.dial[2] += (g.grip * 165 - d.dial[2]) * (1 - exp(-dt * 2)); d.lever += ((E.shift > 0 ? 0 : E.gear % 2 ? -13 : 13) - d.lever) * (1 - exp(-dt * 16));
      rig.set('speed needle', clamp(d.dial[0], 0, 250)); rig.set('revs needle', clamp(d.dial[1], 0, 250)); rig.set('grip needle', clamp(d.dial[2], 0, 140)); rig.set('gear lever', d.lever);
      // the body leans on its springs: back when it pulls, forward when it brakes, out of a bend. It swings a little afterwards
      const sw = d.sway, al = dt ? clamp((d.speed - v) / dt, -7, 5) : 0, at = clamp(d.speed * w1, -6, 6), jolt = min(1, pace / 9) * (1 - g.hard) * (0.6 + g.soft * 0.4); for (const [k, to, q, z] of [[0, -al * 0.0115 + (Math.sin(d.roll * 7.3) + Math.sin(d.roll * 11.9 + 1)) * 0.007 * jolt, 46, 4.2], [1, at * 0.0125 + (Math.sin(d.roll * 5.1 + 2) + Math.sin(d.roll * 9.7)) * 0.009 * jolt, 38, 3.6]]) { const h_ = min(dt, 0.05) / 2; for (let i = 0; i < 2; i++) { sw[k + 2] += ((to - sw[k]) * q - sw[k + 2] * z) * h_; sw[k] = clamp(sw[k] + sw[k + 2] * h_, -0.12, 0.12); } }
      lie(dt); rig.pose(); if (haul) { haul.pace = abs(d.speed); if (haul.hooked && W) tow(dt); } d.bent = H.Tow.bent(d.train()); return d.events;
    };
    d.hit = (v) => { if (v > 3) d.events.push({ kind: 'hit', hard: min(1, v / 14) }); };
    /** Where somebody who gets out stands. */
    d.door = () => a.world([3, 0.5, 2.4]);
    return d;
  };
})();
