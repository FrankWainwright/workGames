// Hobnail: the Hoop, a railway that floats on magnets and goes round the planet's deep sound. No page code, so it also runs in Node
// (after joints.js, places.js and land.js). places.js says where it goes (`rail`); here that becomes a line, heights and a timetable.
//
//   const R = Hobnail.rail();          made once, the same every time
//   R.L, R.mid(u)                      the middle between the two beams, u metres along it: { x, y, z, yaw, pitch }; y is the top of the beams
//   R.halts                            the stations: { id, name, u, x, y, z, yaw, ground }, in the order of the line
//   R.posts                            what it stands on: { u, x, y, z, yaw, ground, wide }
//   R.off(x, z), R.top(x, z)           how far the middle of the line is from a place, up to 200 m; how high it lies there
//   R.lines                            the two beams: { id, sign, at(u), time(t), when(halt, t), takes(a, b) }; 'out' goes the way the
//                                      towns are listed, 'back' the other way
//   line.time(t)                       where a train is that has been under way for t seconds: { u, v, halt, wait }, always the same for the same t
//
// Every train of a line keeps to one timetable, each a fixed time behind the one before it. So none of them can ever run into
// another, and a sign can say to the second when the next one comes.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, hypot, max, min, abs, atan2, sqrt, floor, ceil, round, PI } = Math, wrap = (a) => atan2(sin(a), cos(a)), RAD = PI / 180;
  /** Metres and seconds. HIGH: of a halt's beams over the ground of its town; CLEAR: at least so much under the line; APART:
   *  from the middle to a beam, out on the line and at a halt; TOP: metres a second; GO, STOP: how hard it pulls away and brakes, LEAN: how
   *  hard it may press people sideways; WAIT: at a halt; SPAN: from post to post. */
  const RAIL = { HIGH: 24, CLEAR: 14, APART: [6, 10], TOP: 125, GO: 4, STOP: 4, LEAN: 12, WAIT: 34, SPAN: 50, FLAT: 110 };
  const D = 10; // metres between two points of the line
  let made = null, plan = null;

  /** The line by itself, from nothing but places.js: { N, step, X, Z, Y, halts }. The land is made to fit it. */
  function railWay() {
    if (plan) return plan; const P = H.PLACES.rail, K = [];
    // a halt is a straight and level piece: five points in a row, which a curve of this kind goes through as a straight line
    for (const k of P.way) { if (Array.isArray(k)) { K.push(k); continue; } const a = k.turn * RAD; for (let i = -2; i <= 2; i++) K.push([k.at[0] + sin(a) * i * 95, k.at[1] + cos(a) * i * 95, k.y + RAIL.HIGH]); }
    const n = K.length, fine = [];
    for (let i = 0; i < n; i++) { const [a, b, c, d] = [0, 1, 2, 3].map((j) => K[(i + j) % n]); for (let k = 0; k < 40; k++) { const t = k / 40, t2 = t * t, t3 = t2 * t, w = [(1 - 3 * t + 3 * t2 - t3) / 6, (4 - 6 * t2 + 3 * t3) / 6, (1 + 3 * t + 3 * t2 - 3 * t3) / 6, t3 / 6]; fine.push([0, 1, 2].map((j) => a[j] * w[0] + b[j] * w[1] + c[j] * w[2] + d[j] * w[3])); } }
    // even steps along it
    const run = [0]; for (let i = 1; i <= fine.length; i++) { const a = fine[i - 1], b = fine[i % fine.length]; run.push(run[i - 1] + hypot(b[0] - a[0], b[1] - a[1])); }
    const all = run[fine.length], N = round(all / D), step = all / N, X = new Float64Array(N), Z = new Float64Array(N), Y = new Float64Array(N); let q = 0;
    for (let i = 0; i < N; i++) { const s = i * step; while (run[q + 1] < s) q++; const a = fine[q], b = fine[(q + 1) % fine.length], k = (s - run[q]) / (run[q + 1] - run[q] || 1); X[i] = a[0] + (b[0] - a[0]) * k; Z[i] = a[1] + (b[1] - a[1]) * k; Y[i] = a[2] + (b[2] - a[2]) * k; }
    const halts = P.way.filter((k) => !Array.isArray(k)).map((k) => { let i = 0, d = 1e18; for (let j = 0; j < N; j++) { const l = (X[j] - k.at[0]) ** 2 + (Z[j] - k.at[1]) ** 2; if (l < d) { d = l; i = j; } } return { id: k.halt, i, u: i * step, ground: k.y, y: k.y + RAIL.HIGH }; });
    return (plan = { N, step, all, X, Z, Y, halts });
  }

  function make() {
    const L = H.Land, P = H.PLACES.rail, T = RAIL, { N, step, all, X, Z, Y } = railWay(), I = (i) => ((i % N) + N) % N, halts = railWay().halts.map((t) => ({ ...t, name: H.PLACES.town(t.id).name }));
    const wide = new Float64Array(N); for (let i = 0; i < N; i++) { let d = 1e9; for (const t of halts) { const e = abs(i - t.i); d = min(d, min(e, N - e) * step); } wide[i] = T.APART[1] + (T.APART[0] - T.APART[1]) * L.step(T.FLAT, 420, d); }
    const yaw = (i) => atan2(X[I(i + 1)] - X[I(i - 1)], Z[I(i + 1)] - Z[I(i - 1)]), bend = new Float64Array(N); for (let i = 0; i < N; i++) bend[i] = wrap(yaw(i + 2) - yaw(i - 2)) / (4 * step); // to the left is positive
    const spot = (u) => { const f = ((u % all) + all) % all / step, i = floor(f) % N, k = f - floor(f); return [i, k]; }, mix = (A, i, k) => { // smooth between the points
      const a = A[I(i - 1)], b = A[i], c = A[I(i + 1)], d = A[I(i + 2)]; return 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k * k * k); };
    const mid = (u) => { const [i, k] = spot(u), y0 = yaw(i), e = 3, a = spot(u - e), b = spot(u + e); return { x: mix(X, i, k), y: mix(Y, i, k), z: mix(Z, i, k), yaw: y0 + wrap(yaw(i + 1) - y0) * k, pitch: -atan2(mix(Y, ...b) - mix(Y, ...a), 2 * e), wide: mix(wide, i, k), bend: mix(bend, i, k) }; };
    for (const t of halts) { const p = mid(t.u); Object.assign(t, { x: p.x, z: p.z, yaw: p.yaw }); }

    // what it stands on: a post every 50 m, moved along a little where one would stand on a road or in a street
    const posts = [], m = round(all / T.SPAN), bad = (p, r) => abs(L.road(p.x, p.z)) < r || (P.gaps || []).some((g) => hypot(p.x - g[0], p.z - g[1]) < g[2]);
    for (let i = 0; i < m; i++) { let u = (i * all) / m; if (halts.some((t) => { const e = abs(u - t.u); return min(e, all - e) < 88; })) continue; let p = mid(u); for (const o of [0, 6, -6, 12, -12, 18, -18, 23, -23]) { const c = mid(u + o); if (!bad(c, 13)) { u += o; p = c; break; } } if (bad(p, 13)) continue; posts.push({ u, x: p.x, y: p.y, z: p.z, yaw: p.yaw, wide: p.wide, ground: L.plain(p.x, p.z) }); }
    const cells = new Map(); for (let i = 0; i < N; i++) { const id = floor(X[i] / 100) * 4096 + floor(Z[i] / 100); if (!cells.has(id)) cells.set(id, []); cells.get(id).push(i); }
    const top = (x, z) => { let d = 1e18, y = 0; for (let k = 0; k < N; k++) { const l = (X[k] - x) ** 2 + (Z[k] - z) ** 2; if (l < d) { d = l; y = Y[k]; } } return y; }; // how high it lies where it is nearest
    const off = (x, z) => { let d = 200; const a = floor(x / 100), b = floor(z / 100); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const k of cells.get((a + i) * 4096 + b + j) || []) d = min(d, hypot(X[k] - x, Z[k] - z)); return d; };

    // ---------------------------------------------------------------- the two beams, and one timetable for each
    const lines = ['out', 'back'].map((id) => {
      const sign = id === 'out' ? 1 : -1, along = (u) => (sign > 0 ? u : all - u), stops = halts.map((t) => ({ ...t, u: along(t.u) % all })).sort((a, b) => a.u - b.u);
      /** The top of this beam, and which way a train on it looks. It leans into a bend. People keep left, so that both open their doors to the middle. */
      const at = (u) => { const p = mid(along(u)), c = cos(p.yaw), s = sin(p.yaw), o = p.wide * sign, v = fast(u); return { x: p.x + c * o, y: p.y, z: p.z - s * o, yaw: p.yaw + (sign < 0 ? PI : 0), pitch: p.pitch * sign, roll: max(-0.4, min(0.4, atan2(v * v * p.bend * sign, 9.8) * -0.62)) }; };
      // how fast it may go: at every point as much as the bend allows, and as much as it can pull and brake
      const V = new Float64Array(N); for (let i = 0; i < N; i++) { const j = I(sign > 0 ? i : -i); V[i] = min(T.TOP, sqrt(T.LEAN / max(1e-6, abs(bend[j])))); }
      for (const t of stops) { V[round(t.u / step) % N] = 0; t.i = round(t.u / step) % N; t.u = t.i * step; }
      for (let i = 1; i < 2 * N; i++) V[I(i)] = min(V[I(i)], sqrt(V[I(i - 1)] ** 2 + 2 * T.GO * step)); for (let i = 2 * N; i > 0; i--) V[I(i - 1)] = min(V[I(i - 1)], sqrt(V[I(i)] ** 2 + 2 * T.STOP * step));
      const fast = (u) => { const [i, k] = spot(u); return sqrt(max(0, V[i] ** 2 + (V[I(i + 1)] ** 2 - V[i] ** 2) * k)); };
      // when it is where: seconds at every point, with the halts in between; it begins as it leaves the first one
      const first = stops[0].i, W = new Float64Array(N + 1); let t = 0; const calls = [{ halt: stops[0], from: 0, to: 0 }];
      for (let k = 0; k < N; k++) { const i = I(first + k); W[k] = t; t += (2 * step) / (V[i] + V[I(i + 1)] || 1e-6); const s = stops.find((g) => g.i === I(i + 1)); if (s) { calls.push({ halt: s, from: t, to: t + T.WAIT }); W[k + 1] = t; if (k + 1 < N) { t += T.WAIT; } } }
      const lap = t + T.WAIT; W[N] = t; calls[0].from = lap - T.WAIT; calls[0].to = lap; calls.pop();
      const time = (when) => {
        const w = ((when % lap) + lap) % lap; for (const c of calls) if (w >= c.from && w < c.to) return { u: c.halt.u, v: 0, halt: c.halt, wait: c.to - w, stood: w - c.from };
        let lo = 0, hi = N - 1; const start = (k) => { const c = calls.find((g) => g.halt.i === I(first + k)); return c && k ? c.to : W[k]; }; while (lo < hi) { const c = (lo + hi + 1) >> 1; if (start(c) <= w) lo = c; else hi = c - 1; }
        const i = I(first + lo), v0 = V[i], v1 = V[I(i + 1)], a = (v1 * v1 - v0 * v0) / (2 * step), s = w - start(lo), d = min(step, v0 * s + 0.5 * a * s * s), u = (i * step + d) % all, next = calls.map((c) => ({ c, in: (((c.from - w) % lap) + lap) % lap })).sort((x, y) => x.in - y.in)[0]; return { u, v: max(0, v0 + a * s), halt: null, next: next.c.halt, in: next.in };
      };
      /** Seconds until a train that has been under way for t seconds stands at this halt: 0 while it does. */
      const when = (halt, t0) => { const c = calls.find((g) => g.halt.id === halt), w = ((t0 % lap) + lap) % lap; return w >= c.from && w < c.to ? 0 : (((c.from - w) % lap) + lap) % lap; };
      /** Seconds from leaving one halt to standing at another. */
      const takes = (a, b) => { const A = calls.find((g) => g.halt.id === a), B = calls.find((g) => g.halt.id === b); return ((((B.from - A.to) % lap) + lap) % lap) || lap; };
      return { id, sign, L: all, lap, stops, at, fast, time, when, takes, along };
    });
    return { L: all, step, mid, halts, posts, off, top, lines, RAIL: T, points: { X, Y, Z, bend, wide, N } };
  }
  H.rail = () => made || (made = make());
  H.RAIL = RAIL; H.railWay = railWay;
})();
