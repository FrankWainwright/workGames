// Hobnail: driving the Burrow, the camper with the forge behind it. No page code, so it also runs in Node (after life.js).
//
//   const w = Hobnail.makeDriver(actor, { S, solid });      actor: the truck in life.all
//   w.start();  w.step(dt, { x, y, brake });  w.stop();     x: right is +1; y: forward is +1
//
// It swims too: the hull floats, the wheels paddle.
//
// The truck goes where its back wheels point and its front wheels steer. The trailer hangs on a bar with a pivot at each end:
// the front end of the bar goes where the truck goes, the back end follows the bar, and the forge follows that.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { clamp, RAD } = H.math, { sin, cos, tan, atan2, asin, hypot, exp, max, min, abs, sign } = Math, wrap = (a) => atan2(sin(a), cos(a));
  const FRONT = 2.62, BACK = -1.72, BASE = FRONT - BACK, HITCH = -3.35, BAR = 1.9, TAIL = 1.35, WHEEL = 0.93, SIDE = 1.2, ARM = 0.8, TOP = 25, DRAFT = 0.85, G = 9.8;
  /** How it stands when it is driven: everything folded away. */
  const PACKED = { 'pop-top': 0, 'house door': 0, steps: 0, 'forge roof': 0, counter: 0, awning: 0, 'jack front left': 0, 'jack front right': 0, 'jack back left': 0, 'jack back right': 0, 'crane arm': 0, 'crane elbow': 0 };

  H.makeDriver = (a, { S = null, solid = null } = {}) => {
    const rig = a.rig, d = { a, speed: 0, steer: 0, roll: 0, on: false, bump: 0, events: [] }, L = () => H.Land, floor = (x, z) => H.Land.foot(x, z, DRAFT); let R = [0, 0], T = [0, 0], A = [0, 0], fold = 0, y = 0, was = {};
    const f = () => [sin(a.yaw), cos(a.yaw)], from = (p, w, z, x = 0) => [p[0] + sin(w) * z + cos(w) * x, p[1] + cos(w) * z - sin(w) * x];
    /** Read the places of the bar and the forge off the joints. */
    function read() { const o = [a.x, a.z], h = from(o, a.yaw, HITCH), b = a.yaw + (rig.get('hitch') || 0) * RAD, t = b + (rig.get('trailer') || 0) * RAD; R = from(o, a.yaw, BACK); T = from(h, b, -BAR); A = from(T, t, -TAIL); }
    function lie(dt) {
      const o = [a.x, a.z], at = (z, x) => { const p = from(o, a.yaw, z, x); return floor(p[0], p[1]); }, w = [at(FRONT, SIDE), at(FRONT, -SIDE), at(BACK, SIDE), at(BACK, -SIDE)], fr = (w[0] + w[1]) / 2, bk = (w[2] + w[3]) / 2, k = dt ? 1 - exp(-dt * 10) : 1;
      y = bk + ((fr - bk) * -BACK) / BASE; const pitch = -atan2(fr - bk, BASE), roll = clamp(atan2((w[0] + w[2] - w[1] - w[3]) / 2, 2 * SIDE), -0.5, 0.5); a.y += (y - a.y) * k; a.pitch += (pitch - a.pitch) * k; a.roll += (roll - a.roll) * k; a.place();
      const lift = (i, z, x) => { const p = a.world([x, 0, z]); return clamp((w[i] - p[1]) / ARM, -0.2, 0.2); }, q = d.bounce || (d.bounce = [0, 0, 0, 0, 0, 0]), go = (i, v) => (q[i] += (v - q[i]) * (dt ? 1 - exp(-dt * 16) : 1));
      rig.set('front arm left', -asin(go(0, lift(0, FRONT, SIDE))) / RAD); rig.set('front arm right', -asin(go(1, lift(1, FRONT, -SIDE))) / RAD); rig.set('back arm left', asin(go(2, lift(2, BACK, SIDE))) / RAD); rig.set('back arm right', asin(go(3, lift(3, BACK, -SIDE))) / RAD);
      const side = [cos(d.tail || a.yaw) * SIDE, -sin(d.tail || a.yaw) * SIDE]; [1, -1].forEach((s, i) => { const x = A[0] + side[0] * s, z = A[1] + side[1] * s, p = a.local([x, floor(x, z), z]); rig.set(i ? 'trailer arm right' : 'trailer arm left', asin(go(4 + i, clamp(p[1] / ARM, -0.2, 0.2))) / RAD); });
    }
    d.start = () => { d.on = true; a.parked = false; a.free = true; d.speed = d.steer = 0; read(); was = Object.fromEntries(Object.keys(PACKED).map((k) => [k, rig.get(k) || 0])); fold = 0; };
    d.stop = () => { d.on = false; d.speed = 0; };
    d.step = (dt, { x = 0, y: go = 0, brake = false } = {}) => {
      d.events.length = 0; if (fold < 1) { fold = min(1, fold + dt / 1.6); for (const k in PACKED) rig.set(k, was[k] + (PACKED[k] - was[k]) * fold); if (fold < 1 && d.speed === 0) go = 0; }
      const v = d.speed, most = 34 * (1 - 0.72 * min(1, abs(v) / TOP)); d.steer += (-x * most - d.steer) * (1 - exp(-dt * 6));
      let acc = 0; if (brake || (go && v && sign(go) !== sign(v))) acc = -sign(v) * 13; else if (go > 0) acc = go * 6.5 * (1 - v / TOP); else if (go < 0) acc = go * 4.5 * (1 + v / 8); acc += G * sin(a.pitch) * (go || abs(v) > 0.6 ? 0.8 : 0); const wet = min(1, H.Land.wet(a.x, a.z) / DRAFT); d.wet = wet; acc -= v * ((go ? 0.02 : 0.35) + wet * 0.55 * min(1, abs(v) / 8)); // it swims, at the pace of a rowing boat
      let n = v + acc * dt; if ((brake || !go) && sign(n) !== sign(v) && v) n = 0; if (!go && abs(n) < 0.25) n = 0; d.speed = clamp(n, -8, TOP + 8);
      const o0 = [a.x, a.z], m = d.speed * dt; a.yaw = wrap(a.yaw + (m / BASE) * tan(d.steer * RAD)); let w = f(); const next = from([R[0] + w[0] * m, R[1] + w[1] * m], a.yaw, -BACK);
      // a step in the ground that no wheel gets up
      const nose = from(next, a.yaw, m >= 0 ? FRONT + 0.6 : HITCH), rise = floor(nose[0], nose[1]) - floor(next[0], next[1]); if (rise / (FRONT + 0.6) > 1.05 && m >= 0) { d.hit(abs(d.speed)); d.speed = 0; } else { R = [R[0] + w[0] * m, R[1] + w[1] * m]; }
      let o = from(R, a.yaw, -BACK), push = [0, 0]; for (const z of [2.6, -1.4]) { const p = from(o, a.yaw, z), h = floor(p[0], p[1]), t = solid && solid(p[0], p[1], h, 1.35); if (t) { push[0] += t[0] * t[2]; push[1] += t[1] * t[2]; } if (S) { const q = S.push([p[0], h + 1.9, p[1]], 1.3); if (q && abs(q.n[1]) < 0.8) { const l = hypot(q.n[0], q.n[2]) || 1; push[0] += (q.n[0] / l) * q.deep; push[1] += (q.n[2] / l) * q.deep; } } }
      if (push[0] || push[1]) { R = [R[0] + push[0], R[1] + push[1]]; o = from(R, a.yaw, -BACK); const into = -(push[0] * w[0] + push[1] * w[1]) * sign(d.speed || 1); if (into > 0) { d.hit(abs(d.speed)); d.speed *= exp(-dt * 40); } }
      const lim = H.Land.HALF - 300; o[0] = clamp(o[0], -lim, lim); o[1] = clamp(o[1], -lim, lim); a.x = o[0]; a.z = o[1]; R = from(o, a.yaw, BACK);
      // the bar, then the forge: each is dragged by its front end
      const hx = from(o, a.yaw, HITCH), pull = (p, q, l) => { const x = q[0] - p[0], z = q[1] - p[1], r = hypot(x, z) || 1; return [p[0] + (x / r) * l, p[1] + (z / r) * l]; }; T = pull(hx, T, BAR); let bar = wrap(atan2(hx[0] - T[0], hx[1] - T[1]) - a.yaw); if (d.speed < 0) bar *= exp(d.speed * dt * 0.9); bar = clamp(bar, -1.15, 1.15); T = from(hx, a.yaw + bar, -BAR);
      A = pull(T, A, TAIL); let tail = wrap(atan2(T[0] - A[0], T[1] - A[1]) - a.yaw - bar); if (d.speed < 0) tail *= exp(d.speed * dt * 0.9); tail = clamp(tail, -1.2, 1.2); d.tail = a.yaw + bar + tail; A = from(T, d.tail, -TAIL); rig.set('hitch', bar / RAD); rig.set('trailer', tail / RAD);
      const real = hypot(a.x - o0[0], a.z - o0[1]) * sign(d.speed || 1); d.roll += real / WHEEL / (Math.PI * 2); for (const k of ['front wheel left', 'front wheel right', 'back wheel left', 'back wheel right', 'trailer wheel left', 'trailer wheel right']) rig.set(k, d.roll % 1); rig.set('front steer left', d.steer); rig.set('front steer right', d.steer); rig.set('steering wheel', (d.steer / 34) * 0.8);
      lie(dt); rig.pose(); return d.events;
    };
    d.hit = (v) => { if (v > 3) d.events.push({ kind: 'hit', hard: min(1, v / 14) }); };
    /** Where somebody who gets out stands. */
    d.door = () => a.world([3, 0.5, 2.4]);
    return d;
  };
})();
