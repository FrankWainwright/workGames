// Hobnail: the shape of the planet. No page code, so it also runs in Node (after places.js and land-data.js).
//
// dev/art/hobnail-land.cjs has made the heights, on a grid of 20 m; here they are unpacked and the small things are added that
// lie between two points of that grid: dunes, ledges, roots, tussocks. The map is 16 by 16 km, x to the east and z to the south,
// in metres, and the sea stands at 0. What is where, and why, is in places.js.
//
//   await Land.load()      first of all
//   Land.at(x, z)          how high the ground is, also under water
//   Land.foot(x, z, d)     what somebody stands on who floats when the water is deeper than d
//   Land.wave(x, z, t)     how high the water stands there
//   Land.wet(x, z)         how deep the water is there; Land.time is the time that the waves go by
//   Land.lie(x, z)         which way it faces: [x, y, z]
//   Land.mix(x, z)         how much of each ground is here, together 1; the order is PLACES.KINDS
//   Land.calm(x, z)        0: as nature left it, 1: levelled, by people or by the feet of giants
//   Land.road(x, z)        how far the middle of the nearest road is, up to 80 m; to its left it is negative
//   Land.ways              the roads: { id, L, at(u): x, z, yaw }
//   Land.scatter(kind)     where the trees, rocks and crystals stand: rows of [x, y, z, size, turn, which]
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), PL = H.PLACES, SIZE = PL.SIZE, HALF = SIZE / 2, PIT = PL.hole;
  const { sin, cos, abs, min, max, hypot, floor, sqrt, ceil, atan2, PI } = Math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k;
  const step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

  // ------------------------------------------------------------ noise: one table, whole numbers, the same everywhere
  const T = new Float32Array(65536);
  { let s = 1234567; for (let i = 0; i < 65536; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; T[i] = (s >>> 8) / 16777216; } }
  const cell = (x, z) => T[(Math.imul(x, 73) + Math.imul(z, 19417)) & 65535];
  function noise(x, z) {
    const i = floor(x), j = floor(z); let f = x - i, g = z - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
    const a = cell(i, j), b = cell(i + 1, j), c = cell(i, j + 1), d = cell(i + 1, j + 1);
    return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
  }
  const fbm = (x, z, n = 4) => { let a = 0.5, s = 0, t = 0; for (let i = 0; i < n; i++) { s += noise(x, z) * a; t += a; a *= 0.5; const q = x * 1.62 - z * 1.18; z = x * 1.18 + z * 1.62 + 17.3; x = q; } return s / t; };
  const ridge = (x, z, n = 4) => { let a = 0.5, s = 0, t = 0; for (let i = 0; i < n; i++) { const r = 1 - abs(noise(x, z) * 2 - 1); s += r * r * a; t += a; a *= 0.5; const q = x * 1.62 - z * 1.18; z = x * 1.18 + z * 1.62 + 9.1; x = q; } return s / t; };

  // ------------------------------------------------------------ unpacking
  let N = 0, M = 0, G = 20, HI = null, WE = null, MADE = null, loading = null;
  const load = () => loading || (loading = (async () => {
    const D = H.LAND, bin = atob(D.data), raw = new Uint8Array(bin.length); for (let i = 0; i < raw.length; i++) raw[i] = bin.charCodeAt(i);
    const b = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); N = D.N; M = N / D.COARSE; G = SIZE / N; const n = N * N, q = new Int32Array(n); HI = new Float32Array(n);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, z = b[o] * 256 + b[n + o], e = (z >>> 1) ^ -(z & 1), l = i ? q[o - 1] : 0, u = j ? q[o - N] : 0; q[o] = e + l + u - (i && j ? q[o - N - 1] : 0); HI[o] = q[o] / 10; }
    WE = b.subarray(2 * n, 2 * n + M * M * 7); MADE = b.subarray(2 * n + M * M * 7); D.data = ''; Land.grid = { N, G, high: HI }; lay();
  })());
  /** Smooth between the points of the grid (Catmull and Rom). */
  function plain(x, z) {
    const u = clamp((x + HALF) / G - 0.5, 1, N - 2.001), v = clamp((z + HALF) / G - 0.5, 1, N - 2.001), i = floor(u), j = floor(v), f = u - i, g = v - j;
    const a0 = f * (-0.5 + f * (1 - 0.5 * f)), a1 = 1 + f * f * (-2.5 + 1.5 * f), a2 = f * (0.5 + f * (2 - 1.5 * f)), a3 = f * f * (-0.5 + 0.5 * f), b0 = g * (-0.5 + g * (1 - 0.5 * g)), b1 = 1 + g * g * (-2.5 + 1.5 * g), b2 = g * (0.5 + g * (2 - 1.5 * g)), b3 = g * g * (-0.5 + 0.5 * g);
    let o = (j - 1) * N + i, s = b0 * (a0 * HI[o - 1] + a1 * HI[o] + a2 * HI[o + 1] + a3 * HI[o + 2]); o += N; s += b1 * (a0 * HI[o - 1] + a1 * HI[o] + a2 * HI[o + 1] + a3 * HI[o + 2]); o += N; s += b2 * (a0 * HI[o - 1] + a1 * HI[o] + a2 * HI[o + 1] + a3 * HI[o + 2]); o += N; return s + b3 * (a0 * HI[o - 1] + a1 * HI[o] + a2 * HI[o + 1] + a3 * HI[o + 2]);
  }
  const W_ = [0, 0, 0, 0, 0, 0, 0];
  function weights(x, z, out = [0, 0, 0, 0, 0, 0, 0]) {
    const g = SIZE / M, u = clamp((x + HALF) / g - 0.5, 0, M - 1.001), v = clamp((z + HALF) / g - 0.5, 0, M - 1.001), i = floor(u), j = floor(v), f = u - i, h = v - j, o = j * M + i, a = (1 - f) * (1 - h), b = f * (1 - h), c = (1 - f) * h, d = f * h; let t = 0;
    for (let k = 0, q = o; k < 7; k++, q += M * M) t += out[k] = WE[q] * a + WE[q + 1] * b + WE[q + M] * c + WE[q + M + 1] * d; t = t || 1; for (let k = 0; k < 7; k++) out[k] /= t; return out;
  }
  function calm(x, z) { const u = clamp((x + HALF) / G - 0.5, 0, N - 1.001), v = clamp((z + HALF) / G - 0.5, 0, N - 1.001), i = floor(u), j = floor(v), f = u - i, g = v - j, o = j * N + i; return mix(mix(MADE[o], MADE[o + 1], f), mix(MADE[o + N], MADE[o + N + 1], f), g) / 240; }

  // ------------------------------------------------------------ what lies between the points of the grid
  const FINE = [
    (x, z) => (noise(x / 210 + z / 900, z / 90) - 0.5) * 7 + (noise(x / 37, z / 21) - 0.5) * 0.9, // snow: dunes
    (x, z) => step(0.93, 0.995, ridge(x / 520, z / 520, 2)) * (2 + 4 * noise(x / 9, z / 9)) + (noise(x / 60, z / 60) - 0.5) * 0.3, // ice: where two sheets have met
    (x, z) => (noise(x / 14, z / 14) - 0.5) * 1.6 + (noise(x / 52, z / 52) - 0.5) * 3,
    (x, z) => (noise(x / 46, z / 46) - 0.5) * 6 + (noise(x / 11, z / 11) - 0.5) * 0.9,
    (x, z) => (noise(x / 70, z / 70) - 0.5) * 4 + (noise(x / 9, z / 9) - 0.5) * 0.7 + step(0.62, 0.8, noise(x / 23 + 5, z / 23)) * 1.1, // heath: tussocks and knolls
    (x, z) => (ridge(x / 90, z / 90, 3) - 0.4) * 9 + (noise(x / 8, z / 8) - 0.5) * 0.9, // cinder: lava that has set in folds
    (x, z) => (noise(x / 60, z / 60) - 0.5) * 5 + (noise(x / 12, z / 12) - 0.5) * 0.9,
  ];
  function at(x, z) {
    const h = plain(x, z), k = 1 - calm(x, z); if (k < 0.02) return h; const w = weights(x, z, W_); let s = 0;
    for (let i = 0; i < 7; i++) if (w[i] > 0.01) s += w[i] * FINE[i](x, z); return h + s * k * (h < 6 && h > 0 ? 0.25 + h * 0.125 : 1); // a beach is smooth
  }
  /** How high the water stands here at time t: the same sums as in water.js. */
  const wave = (x, z, t) => sin(x * 0.052 + z * 0.031 + t * 0.77) * 0.22 + sin(x * -0.071 + z * 0.104 + t * 1.1) * 0.11 + sin(x * 0.31 + z * 0.12 + t * 1.8) * 0.035;
  const dryHole = (x, z) => hypot(x - PIT.x, z - PIT.z) < PIT.r + 45;
  const foot = (x, z, deep = 0.92) => { const h = at(x, z); return h > 0 || dryHole(x, z) ? h : max(h, wave(x, z, Land.time) - deep); };
  /** How far the water comes up on what stands here. */
  const wet = (x, z) => { const h = plain(x, z); return h > 1 || dryHole(x, z) ? 0 : max(0, wave(x, z, Land.time) - at(x, z)); };
  /** Which way somebody's floor faces: water is level. */
  const slope = (x, z, e = 0.6) => (at(x, z) < foot(x, z) - 0.001 ? [0, 1, 0] : lie(x, z, e));
  function lie(x, z, e = 1) { const a = at(x + e, z) - at(x - e, z), b = at(x, z + e) - at(x, z - e), l = hypot(a, 2 * e, b); return [-a / l, (2 * e) / l, -b / l]; }

  // ------------------------------------------------------------ roads
  /** An open way through some points: at(u) gives x, z and yaw at u metres along it. */
  function wayOf(knots) {
    const n = knots.length, P = [], K = (i) => (i < 0 ? [2 * knots[0][0] - knots[1][0], 2 * knots[0][1] - knots[1][1]] : i >= n ? [2 * knots[n - 1][0] - knots[n - 2][0], 2 * knots[n - 1][1] - knots[n - 2][1]] : knots[i]);
    for (let i = 0; i < n - 1; i++) { const [a, b, c, d] = [K(i - 1), K(i), K(i + 1), K(i + 2)], S = ceil(hypot(c[0] - b[0], c[1] - b[1]) / 8); for (let k = 0; k < S; k++) { const t = k / S, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); P.push([q(0), q(1), 0]); } } P.push([...knots[n - 1], 0]);
    let L = 0; for (let i = 1; i < P.length; i++) P[i][2] = L += hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const yaw = (i) => { const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)]; return atan2(b[0] - a[0], b[1] - a[1]); };
    return { L, P, at(u) { u = clamp(u, 0, L); let lo = 0, hi = P.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m][2] <= u) lo = m; else hi = m - 1; } const a = P[lo], b = P[lo + 1], k = (u - a[2]) / (b[2] - a[2] || 1), y0 = yaw(lo), d = yaw(lo + 1) - y0; return { x: mix(a[0], b[0], k), z: mix(a[1], b[1], k), yaw: y0 + atan2(sin(d), cos(d)) * k }; } };
  }
  const BUCKET = 100, near = new Map();
  function lay() { Land.ways = PL.roads.map((r) => ({ id: r.id, ...wayOf(r.way) })); for (const w of Land.ways) for (let i = 0; i + 1 < w.P.length; i++) { const a = w.P[i], b = w.P[i + 1], s = [a[0], a[1], b[0] - a[0], b[1] - a[1]]; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const id = (floor(a[0] / BUCKET) + p) * 4096 + floor(a[1] / BUCKET) + q; if (!near.has(id)) near.set(id, []); near.get(id).push(s); } } }
  function road(x, z) {
    const L = near.get(floor(x / BUCKET) * 4096 + floor(z / BUCKET)); let d = 80, side = 1; if (!L) return d;
    for (const [a, b, u, v] of L) { const k = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v), 0, 1), p = x - a - u * k, q = z - b - v * k, l = hypot(p, q); if (l < d) { d = l; side = p * v - q * u < 0 ? -1 : 1; } } return d * side;
  }
  const town = (x, z, more = 0) => PL.towns.find((t) => hypot(x - t.x, z - t.z) < t.r + more) || null;

  // ------------------------------------------------------------ what stands about
  /** Is this in the way of the machines that work in the wood: on a road for logs, under a grafted bough, or by a stage of the ropeway? */
  function worked(x, z, r) {
    for (const w of Land.ways) if (PL.roads.find((q) => q.id === w.id).logs) for (const p of w.P) if (hypot(p[0] - x, p[1] - z) < 24 + r) return true;
    for (const b of PL.wood.boughs) { const s = sin(b.yaw), c = cos(b.yaw), dx = x - b.x, dz = z - b.z, l = clamp(dx * s + dz * c, -68, 68); if (hypot(dx - s * l, dz - c * l) < r + 6) return true; }
    return PL.wood.stages.some((s) => hypot(s.near[0] - x, s.near[1] - z) < 40 + r);
  }
  /** Is this where one of the places to find stands? */
  const found = (x, z) => PL.mile.stops.some((s) => hypot(s.x - x, s.z - z) < 26) || PL.finds.some((f) => { const [a, b] = f.bare.length ? f.bare : [f.bare, f.bare]; return (hypot((x - f.x) / a, (z - f.z) / b)) < 1; });
  function scatter(kind) {
    let s = 0; for (const c of kind === 'stumps' ? 'trees' : kind) s = (s * 31 + c.charCodeAt(0)) >>> 0;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) / 16777216; }, out = [];
    const grid = (gap, x0, z0, x1, z1, fn) => { for (let z = z0; z < z1; z += gap) for (let x = x0; x < x1; x += gap) fn(x + (rnd() - 0.5) * gap * 0.86, z + (rnd() - 0.5) * gap * 0.86, rnd(), rnd(), rnd()); };
    const rails = (x, z, r) => !!H.rail && H.rail().off(x, z) < r, free = (x, z, most = 0.3, dry = 2) => calm(x, z) < most && plain(x, z) > dry && !found(x, z), put = (x, z, size, turn, which, sunk = 0) => out.push([x, at(x, z) - sunk * size, z, size, turn * PI * 2, which]);
    if (kind === 'trees' || kind === 'stumps') grid(150, -7400, -900, 1200, 6300, (x, z, a, b, c) => { const w = weights(x, z)[3]; if (w < 0.5 + c * 0.35 || !free(x, z, 0.4, 4) || abs(road(x, z)) < 24 || lie(x, z, 8)[1] < 0.78) return; if (fbm(x / 420 + 31, z / 420, 2) < 0.37) return; const size = 0.62 + a * a * 0.62, t = PL.towns.some((q) => hypot(x - q.x, z - q.z) < q.r + (q.wood || 260)), cut = (H.rope && H.rope().off(x, z) < 26 + 34 * size) || rails(x, z, 17 + 30 * size) || t || worked(x, z, 34 + 30 * size); if (cut === (kind === 'stumps')) put(x, z, size, b, floor(c * 3), 0.02); }); // the lane of the ropeway is cut, and so is the wood round Rootfast
    if (kind === 'trees' && H.rope) for (const m of H.rope().masts) out.push([m.x, m.y - 0.02 * m.size, m.z, m.size, m.turn, 0]);
    if (kind === 'saplings') { grid(66, -7400, -900, 1200, 6300, (x, z, a, b, c) => { if (weights(x, z)[3] < 0.6 || a < 0.62 || !free(x, z, 0.5) || abs(road(x, z)) < 16 || worked(x, z, 14) || lie(x, z, 3)[1] < 0.82) return; put(x, z, 0.05 + b * 0.09, c, floor(b * 3)); }); grid(150, -2400, 2000, 3200, 6400, (x, z, a, b, c) => { if (weights(x, z)[4] < 0.6 || a < 0.72 || fbm(x / 300, z / 300, 2) < 0.5 || !free(x, z, 0.2, 4) || abs(road(x, z)) < 16) return; for (let i = 0; i < 1 + b * 4; i++) put(x + sin(i * 2.4) * 9 * i, z + cos(i * 2.4) * 9 * i, 0.035 + c * 0.04 * (1 - i * 0.12), b + i * 0.3, i % 3); }); } // on the heath: small thickets
    if (kind === 'spires') grid(420, 900, -900, 6300, 5000, (x, z, a, b, c) => { if (weights(x, z)[2] < 0.7 || a < 0.35 || !free(x, z, 0.05) || abs(road(x, z)) < 60 || rails(x, z, 26 + 34 * b)) return; put(x, z, 0.5 + b * 1.1, c, floor(b * 2), 0.06); });
    if (kind === 'bergs') grid(430, -400, -7600, 4600, -3000, (x, z, a, b, c) => { const h = plain(x, z), w = weights(x, z)[1]; if (w < 0.6 || a < 0.5 || calm(x, z) > 0.05 || h < -60 || (h < 0 && b > 0.6)) return; if ((abs(x - 1700) < 1300 && abs(z + 4700) < 450) || found(x, z)) return; if (rails(x, z, 60)) return; if (h < 0) out.push([x, -6, z, 0.3 + b * 0.8, c * PI * 2, 0]); else put(x, z, 0.35 + b * b * 1.3, c, 0, 0.1); });
    if (kind === 'rocks') grid(100, -7600, -7600, 7600, 7000, (x, z, a, b, c) => { const h = plain(x, z); if (h < -4 || a > 0.62) return; const w = weights(x, z); if (a > 0.2 * w[0] + 0.05 * w[1] + 0.62 * w[2] + 0.34 * w[3] + 0.3 * w[4] + 0.6 * w[5] + 0.3 * w[6] + (h < 3 ? 0.2 : 0)) return; if (calm(x, z) > 0.55 || found(x, z) || abs(road(x, z)) < 14 || town(x, z) || (weights(x, z)[3] > 0.5 && worked(x, z, 16))) return; put(x, z, 0.4 + b * b * b * 6, c, floor(b * 3), 0.25); });
    if (kind === 'stones') grid(520, -1800, 2300, 3000, 6200, (x, z, a, b, c) => { if (weights(x, z)[4] < 0.8 || a < 0.62 || !free(x, z, 0.1, 12) || abs(road(x, z)) < 40) return; const n = 5 + floor(b * 5), r = 7 + c * 9; for (let i = 0; i < n; i++) { const q = (i / n) * PI * 2 + b; if (rnd() < 0.2) continue; put(x + cos(q) * r, z + sin(q) * r, 0.7 + rnd() * 0.7, rnd(), floor(rnd() * 2), 0.12); } }); // rings of stones: somebody was here before
    if (kind === 'crystals') {
      const { x: px, z: pz } = PIT; for (let i = 0; i < 210; i++) { const a = rnd() * PI * 2, r = 30 + sqrt(rnd()) * 430; put(px + cos(a) * r, pz + sin(a) * r, 0.4 + rnd() ** 3 * 5.5, rnd(), floor(rnd() * 2), 0.05); }
      grid(240, -2300, -3000, 2300, 1500, (x, z, a, b, c) => { if (a < 0.62 || weights(x, z)[6] < 0.4 || hypot(x - px, z - pz) < 560 || calm(x, z) > 0.75 || plain(x, z) < -6 || abs(road(x, z)) < 12) return; put(x, z, 0.4 + b * b * 3.6, c, floor(b * 2), 0.05); });
    }
    return out;
  }

  const Land = (H.Land = { SIZE, HALF, PIT, load, time: 0, at, plain, foot, wet, slope, wave, lie, mix: weights, calm, road, town, wayOf, scatter, worked, noise, fbm, ridge, step });
})();
