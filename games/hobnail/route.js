// Hobnail: the way for the truck from one place to another. No page code, so it also runs in Node (after land.js).
//
//   Hobnail.route([x, z], [x, z])  ->  { P: [[x, z], ...], L }     along the roads as far as that is quicker, across country else
//   Hobnail.along(route, i, x, z, ahead)                          how far the truck has got, what is left, and a point further on
//
// The map is a net: every point of a road, and a square of 64 m for everything else. A metre across country counts for more than
// one on a road, and a metre of water for more than that, because the truck swims at half its speed. How much more depends on the country,
// and soft ground (grip.js) counts for four times a road, so the way goes round it. A bank too steep for the truck is a wall.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { hypot, max, min, abs, floor, round } = Math, ROUGH = { snow: 1.75, ice: 1.7, canyon: 1.45, forest: 1.6, heath: 1.5, cinder: 1.6, pit: 1.5 }, SOFT = 4.2, WET = 2.3, CELL = 64, FINE = 16;
  let net = null;
  /** The ground at every 16 m, also under water, and what a straight line over it costs in metres of road: looked at every 8 m, or it would miss a narrow ridge. */
  function build() {
    const L = H.Land, F = round(L.SIZE / FINE), Y = new Float32Array(F * F); for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) Y[j * F + i] = L.plain((i + 0.5) * FINE - L.HALF, (j + 0.5) * FINE - L.HALF);
    const y = (x, z) => Y[min(F - 1, max(0, floor((z + L.HALF) / FINE))) * F + min(F - 1, max(0, floor((x + L.HALF) / FINE)))];
    // what a metre across country counts for, a number for every 32 m
    const KINDS = H.PLACES.KINDS, Q = F / 2, W = new Float32Array(Q * Q), mix = [0, 0, 0, 0, 0, 0, 0]; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const x = (i + 0.5) * FINE * 2 - L.HALF, z = (j + 0.5) * FINE * 2 - L.HALF; if (y(x, z) <= -0.9) { W[j * Q + i] = WET; continue; } const w = L.mix(x, z, mix); let r = 0; KINDS.forEach((k, n) => { r += w[n] * ROUGH[k]; }); W[j * Q + i] = r + (SOFT - r) * min(1, H.softAt(x, z) * 1.6); }
    const rough = (x, z) => W[min(Q - 1, max(0, floor((z + L.HALF) / FINE / 2))) * Q + min(Q - 1, max(0, floor((x + L.HALF) / FINE / 2)))];
    const line = (ax, az, bx, bz) => { const l = hypot(bx - ax, bz - az), n = max(1, round(l / 8)), e = l / n; let c = 0, was = L.plain(ax, az); for (let i = 1; i <= n; i++) { const h = L.plain(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n), s = h <= -0.9 && was <= -0.9 ? 0 : abs(h - was) / e; c += e * ((h <= -0.9 ? WET : rough(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) + (s > 0.13 ? (s - 0.13) * 9 : 0) + (s > 0.36 ? 60 : 0)); was = h; } return c; };
    const N = round(L.SIZE / CELL), G = N * N, at = (i) => (i < G ? [((i % N) + 0.5) * CELL - L.HALF, (floor(i / N) + 0.5) * CELL - L.HALF] : R[i - G]), R = [], links = [], cell = (x, z) => min(N - 1, max(0, floor((z + L.HALF) / CELL))) * N + min(N - 1, max(0, floor((x + L.HALF) / CELL)));
    // from a square to the four after it; the others are the same way back
    const STEP = [[1, 0], [1, 1], [0, 1], [-1, 1]], E = new Float32Array(G * 4).fill(1e9); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) STEP.forEach(([p, q], k) => { if (i + p < 0 || i + p >= N || j + q >= N) return; const a = at(j * N + i), b = at((j + q) * N + i + p); E[(j * N + i) * 4 + k] = line(a[0], a[1], b[0], b[1]); });
    const near = new Map(), join = (a, b, c) => { links[a - G].push([b, c]); if (b >= G) links[b - G].push([a, c]); else { if (!near.has(b)) near.set(b, []); near.get(b).push([a, c]); } };
    L.ways.forEach((w, k) => w.P.forEach((p, i) => { const id = G + R.length; R.push([p[0], p[1], k]); links.push([]); if (i) join(id, id - 1, hypot(p[0] - w.P[i - 1][0], p[1] - w.P[i - 1][1])); })); // the roads
    R.forEach((p, i) => { const c = cell(p[0], p[1]), q = at(c); if (i % 3 === 0) join(G + i, c, line(p[0], p[1], q[0], q[1]) + 6); });
    const box = new Map(); R.forEach((p, i) => { const c = cell(p[0], p[1]); if (!box.has(c)) box.set(c, []); box.get(c).push(i); }); for (const [c, own] of box) for (const d of [0, 1, N - 1, N, N + 1]) for (const i of own) for (const j of box.get(c + d) || []) if (R[i][2] !== R[j][2] && hypot(R[i][0] - R[j][0], R[i][1] - R[j][1]) < 14) join(G + i, G + j, 14); // and where they meet
    /** What one can start from at (x, z), and what it costs to get there: the squares round about, and the road if it is close. */
    const doors = (x, z) => { const c = cell(x, z), out = []; for (const d of [0, 1, -1, N, -N, N + 1, N - 1, 1 - N, -N - 1]) { const i = c + d; if (i < 0 || i >= G) continue; const p = at(i); if (hypot(p[0] - x, p[1] - z) < CELL * 1.9) out.push([i, line(x, z, p[0], p[1])]); for (const r of box.get(i) || []) { const l = hypot(R[r][0] - x, R[r][1] - z); if (l < 70) out.push([G + r, line(x, z, R[r][0], R[r][1])]); } } return out; };
    return { N, G, at, E, STEP, near, links, line, doors, size: G + R.length };
  }
  /** Drawing the net takes a moment, so the game does it while it loads. */
  H.routes = () => { net = net || build(); };
  H.route = (from, to) => {
    H.routes(); const { N, G, at, E, STEP, near, links, line, doors, size } = net, cost = new Float64Array(size).fill(1e15), prev = new Int32Array(size).fill(-1), hc = [], hi = [];
    const put = (c, i) => { let k = hc.length; hc.push(c); hi.push(i); while (k > 0) { const p = (k - 1) >> 1; if (hc[p] <= c) break; hc[k] = hc[p]; hi[k] = hi[p]; k = p; } hc[k] = c; hi[k] = i; }, get = () => { const t = hi[0], c = hc.pop(), i = hi.pop(), n = hc.length; if (n) { let k = 0; for (;;) { let q = 2 * k + 1; if (q >= n) break; if (q + 1 < n && hc[q + 1] < hc[q]) q++; if (hc[q] >= c) break; hc[k] = hc[q]; hi[k] = hi[q]; k = q; } hc[k] = c; hi[k] = i; } return t; };
    // from the goal to the start, so that it stops at the start. The guess what is left is never too high
    const first = new Map(doors(from[0], from[1])), left = (i) => { const p = at(i); return hypot(p[0] - from[0], p[1] - from[1]) * 0.98; }, done = new Uint8Array(size), go = (i, j, c) => { if (c < cost[j]) { cost[j] = c; prev[j] = i; put(c + left(j), j); } };
    let a = -1, best = line(from[0], from[1], to[0], to[1]); if (hypot(to[0] - from[0], to[1] - from[1]) > 90) best = 1e14; for (const [i, c] of doors(to[0], to[1])) if (c < cost[i]) { cost[i] = c; put(c + left(i), i); }
    while (hc.length) { if (hc[0] >= best) break; const i = get(); if (done[i]) continue; done[i] = 1; const c = cost[i]; if (first.has(i) && c + first.get(i) < best) { best = c + first.get(i); a = i; } if (i >= G) { for (const [j, l] of links[i - G]) go(i, j, c + l); continue; } const x = i % N, z = floor(i / N); for (let k = 0; k < 4; k++) { const [p, q] = STEP[k]; if (x + p >= 0 && x + p < N && z + q < N) go(i, i + q * N + p, c + E[i * 4 + k]); if (x - p >= 0 && x - p < N && z - q >= 0) go(i, i - q * N - p, c + E[(i - q * N - p) * 4 + k]); } const r = near.get(i); if (r) for (const [j, l] of r) go(i, j, c + l); }
    const I = []; for (let i = a; i >= 0; i = prev[i]) I.push(i); const pts = [{ p: from.slice(0, 2) }, ...I.map((i) => ({ p: at(i).slice(0, 2), road: i >= G })), { p: to.slice(0, 2) }];
    // across country the corners of the net are cut wherever a straight line is no worse
    const P = [pts[0].p]; let k = 0; while (k < pts.length - 1) { let n = k + 1; if (!(pts[k].road && pts[n].road)) { let c = line(...pts[k].p, ...pts[n].p); for (let m = n + 1; m < pts.length && m < k + 26 && !(pts[m].road && pts[m - 1].road); m++) { c += line(...pts[m - 1].p, ...pts[m].p); if (line(...pts[k].p, ...pts[m].p) <= c * 1.01 + 1) n = m; } } P.push(pts[n].p); k = n; }
    let L = 0; for (let i = 1; i < P.length; i++) L += hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return { P, L };
  };
  /** The truck is at (x, z), and was at point `i` of the way: how far it has got, what is left, and the point `ahead` metres on. */
  H.along = (r, i, x, z, ahead = 140) => {
    const P = r.P; let b = i, d = 1e12; for (let k = max(0, i - 3); k < min(P.length - 1, i + 60); k++) { const u = P[k], v = P[k + 1], a = v[0] - u[0], c = v[1] - u[1], q = a * a + c * c || 1, t = min(1, max(0, ((x - u[0]) * a + (z - u[1]) * c) / q)), l = hypot(u[0] + a * t - x, u[1] + c * t - z); if (l < d - 0.01) { d = l; b = k; } }
    let left = 0, mark = null, go = ahead, p = [x, z]; for (let k = b + 1; k < P.length; k++) { const l = hypot(P[k][0] - p[0], P[k][1] - p[1]); if (!mark && l >= go) mark = [p[0] + ((P[k][0] - p[0]) * go) / l, p[1] + ((P[k][1] - p[1]) * go) / l]; go -= l; left += l; p = P[k]; } return { i: b, off: d, left, mark: mark || P[P.length - 1] };
  };
})();
