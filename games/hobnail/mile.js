// Hobnail: how the Long Mile flies. No page code, so it also runs in Node (after finds.js).
//
// She is 1,600 m long, never lands and goes by the clock: where she is at any second is known. Twice on her round she stands still
// in the air and lets a floor down on four ropes. The way and the height above the sea are `mile` in places.js.
//   const q = Hobnail.mileAt(t)     { u, v, push, at: the stop she hangs over or null, left: seconds until she goes on,
//                                     next, in: seconds until she stands there, drop: 0 to 1, how far down the lift is }
//   Hobnail.mile()                  { path, stops: [{ id, name, x, z, y, u }], L, round, high(u) }
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { hypot, min, max, abs, sin, cos, atan2, floor, sqrt, PI } = Math, soft = (k) => { k = min(1, max(0, k)); return k * k * (3 - 2 * k); }, wrap = (a) => atan2(sin(a), cos(a));
  const V = 22, A = 0.14, WAIT = 140, DOWN = [10, 40, 98, 128], HULL = 320, SOON = 190; // SOON: how long after the start she stands at the first stop. DOWN: the lift leaves, is down, leaves again, is up
  let M = null;
  function mile() {
    if (M) return M; const P = H.PLACES.mile, path = H.loopOf(P.knots), L = path.L, L_ = H.Land, n = P.high.length;
    const stops = P.stops.map((s) => { const u = path.near(s.x, s.z), p = path.at(u); let y = -1e9; for (let r = 0; r <= 9; r += 3) for (let a = 0; a < 6.3; a += 0.52) y = max(y, L_.at(p.x + cos(a) * r, p.z + sin(a) * r)); return { ...s, u, x: p.x, z: p.z, yaw: p.yaw, y: y + 0.02 }; }).sort((a, b) => a.u - b.u);
    const base = (u) => { const k = ((((u / L) % 1) + 1) % 1) * n, i = floor(k), f = soft(k - i); return P.high[i % n] + (P.high[(i + 1) % n] - P.high[i % n]) * f; };
    for (const s of stops) s.high = base(s.u);
    /** How high the street is at a place on the way; level round a stop, so that the ropes hang straight. */
    const high = (u) => { let y = base(u); for (const s of stops) { const d = abs((((u - s.u) / L + 1.5) % 1) - 0.5) * L; if (d < 1100) y += (s.high - y) * soft((1100 - d) / 700); } return y; };
    let at = 0; const legs = stops.map((s, i) => { const D = (((stops[(i + 1) % stops.length].u - s.u) % L) + L) % L || L, T = D / V + V / A, leg = { s, D, T, at }; at += WAIT + T; return leg; });
    return (M = { path, L, stops, legs, round: at, high });
  }
  const gone = (D, T, t) => { const r = V / A; return t < r ? (A * t * t) / 2 : t < T - r ? (V * r) / 2 + V * (t - r) : D - (A * (T - t) ** 2) / 2; };
  H.mile = mile;
  H.mileAt = (t) => {
    const m = mile(); let q = (((t - SOON) % m.round) + m.round) % m.round, k = m.legs.length - 1; while (k && m.legs[k].at > q) k--; const g = m.legs[k], s = q - g.at, next = m.legs[(k + 1) % m.legs.length].s, r = V / A;
    if (s < WAIT) return { u: g.s.u, v: 0, push: 0, at: g.s, left: WAIT - s, next, in: WAIT - s + g.T, drop: s < DOWN[1] ? soft((s - DOWN[0]) / (DOWN[1] - DOWN[0])) : 1 - soft((s - DOWN[2]) / (DOWN[3] - DOWN[2])) };
    const e = s - WAIT; return { u: g.s.u + gone(g.D, g.T, e), v: e < r ? A * e : e > g.T - r ? A * (g.T - e) : V, push: e < r ? 1 : e > g.T - r ? -1 : 0, at: null, left: g.T - e, next, in: g.T - e, drop: 0 };
  };
  /** Seconds until she stands over a stop; 0 while she does. */
  H.mileIn = (t, id) => { let q = H.mileAt(t); if (q.at && q.at.id === id) return 0; let s = q.in; for (let i = 0; i < 9; i++) { if (q.next.id === id) return s; q = H.mileAt(t + s + WAIT + 1); s += WAIT + 1 + q.in; } return s; };

  /** Where she is, for the drawing: a ball round each hull (bone, z, y, how wide), and one that hangs with the lift. */
  H.HULLS = [['base', 0, -4, 205], ['fore 1 lift', 320, -4, 205], ['aft 1 lift', -320, -8, 205], ['fore 2 lift', 720, 10, 262], ['aft 2 lift', -690, 20, 262], ['shore lift']];
  H.hulls = (a) => H.HULLS.map(([bone, z, y, r]) => { if (z !== undefined) return [...a.world([0, y, z], a.rig.index[bone]), r]; const drop = -(a.rig.get(bone) || 0); return [...a.world([0, -drop / 2 + 11, 0], a.rig.index.base), drop / 2 + 26]; });

  const swing = (t, T, a, b, rest) => { const q = ((t % T) + T) % T, h = T / 2, k = q < h ? soft((q - rest) / (h - rest)) : 1 - soft((q - h - rest) / (h - rest)); return a + (b - a) * k; };
  /** Bends the five hulls along the way, leans the drums, and moves cranes and lift. In place of `go` of an actor in life.js. */
  H.mileGo = (a, dt) => {
    const m = mile(), t = a.life ? a.life.t : a.t, q = H.mileAt(t), R = a.rig, on = (u) => { const p = m.path.at(u); return [p.x, m.high(u), p.z]; }, T = 180 / PI;
    a.u = q.u; a.pace = q.v; a.now = q; const p = on(q.u), f = on(q.u + HULL / 2), b = on(q.u - HULL / 2);
    a.x = p[0]; a.z = p[2]; a.y = p[1]; a.yaw = atan2(f[0] - b[0], f[2] - b[2]); a.pitch = -atan2(f[1] - b[1], hypot(f[0] - b[0], f[2] - b[2])); a.roll = 0;
    for (const s of [1, -1]) {
      let yaw = a.yaw, pitch = a.pitch, c = cos(pitch), x = a.x + sin(yaw) * c * 160 * s, y = a.y - sin(pitch) * 160 * s, z = a.z + cos(yaw) * c * 160 * s;
      for (const k of [1, 2]) {
        const e = on(q.u + s * (HULL * k + HULL / 2)), dx = (e[0] - x) * s, dy = (e[1] - y) * s, dz = (e[2] - z) * s, w = atan2(dx, dz), v = -atan2(dy, hypot(dx, dz)) + 0.004 * sin(t * 0.19 + k * s * 1.1) * min(1, q.v / 8), n = `${s > 0 ? 'fore' : 'aft'} ${k}`;
        R.set(n, wrap(w - yaw) * T); R.set(`${n} lift`, (v - pitch) * T); yaw = w; pitch = v; c = cos(v); x += sin(w) * c * HULL * s; y -= sin(v) * HULL * s; z += cos(w) * c * HULL * s;
      }
    }
    a.push = (a.push || 0) + ((q.push || 0) - (a.push || 0)) * (dt ? min(1, dt * 0.25) : 1);
    for (let i = 1; i <= 10; i++) R.set(`drum ${i}`, a.push * 15 + 2.4 * sin(t * 0.23 + i * 1.9)); for (const [k, r] of a.spins) R.set(k, (t * r) % 1);
    R.set('gantry 1', swing(t, 210, -90, 30, 16)); R.set('gantry 1 trolley', swing(t + 40, 70, -36, 34, 8)); R.set('gantry 1 hook', swing(t + 20, 35, 4, -26, 5));
    R.set('gantry 2', swing(t + 70, 260, -30, 95, 20)); R.set('gantry 2 trolley', swing(t + 10, 84, -34, 36, 9)); R.set('gantry 2 hook', swing(t, 42, 4, -24, 6));
    const s = q.at || q.next; a.fall = a.y - s.y - 0.12; R.set('shore lift', -a.fall * q.drop); a.place();
  };
})();
