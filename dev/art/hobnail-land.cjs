// Makes the planet of Hobnail:   node dev/art/hobnail-land.cjs [picture.ppm]      (about 10 seconds)
//
// Perlin noise for the coasts and for how each of the seven grounds lies, then rain that wears it down, then what people and
// machines have done to it: ways trodden by giants, an open mine, level ground for towns, roads. Writes games/hobnail/land-data.js.
// It is worked out here and not in the game because water running downhill multiplies the last digit of every number: two browsers
// would get two planets.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), D = path.join(__dirname, '../../games/hobnail/');
require(D + 'places.js'); require(D + 'rail.js'); const PL = globalThis.Hobnail.PLACES, RING = globalThis.Hobnail.railWay();
const { sin, cos, abs, min, max, hypot, floor, sqrt, PI, atan2, exp, round, ceil } = Math, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const SIZE = PL.SIZE, N = 800, G = SIZE / N, HALF = SIZE / 2, KINDS = PL.KINDS, COARSE = 4;

// ------------------------------------------------------------------ Perlin's gradient noise
function perlin(seed) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const P = new Uint8Array(512), p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  const GX = new Float32Array(16), GZ = new Float32Array(16); for (let i = 0; i < 16; i++) { GX[i] = cos((i / 16) * TAU); GZ[i] = sin((i / 16) * TAU); }
  const n = (x, z) => { const i = floor(x), j = floor(z), f = x - i, g = z - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10), I = i & 255, J = j & 255; const d = (a, b, x, z) => { const k = P[P[(I + a) & 255] + ((J + b) & 255)] & 15; return GX[k] * x + GZ[k] * z; }; return 1.5 * mix(mix(d(0, 0, f, g), d(1, 0, f - 1, g), u), mix(d(0, 1, f, g - 1), d(1, 1, f - 1, g - 1), u), v); };
  const fbm = (x, z, o = 5) => { let a = 1, t = 0, s = 0; for (let i = 0; i < o; i++) { s += n(x, z) * a; t += a; a *= 0.5; const q = x * 1.62 - z * 1.18; z = x * 1.18 + z * 1.62 + 17.3; x = q; } return s / t; };
  const ridge = (x, z, o = 5) => { let a = 1, t = 0, s = 0, w = 1; for (let i = 0; i < o; i++) { let r = 1 - abs(n(x, z)); r *= r; s += r * a * w; t += a; w = clamp(r * 1.4, 0, 1); a *= 0.5; const q = x * 1.62 - z * 1.18; z = x * 1.18 + z * 1.62 + 9.1; x = q; } return s / t; };
  return { n, fbm, ridge, rnd };
}
/** Steps as wind and water leave them in layered rock: flat, then steep. */
const steps = (v, high, sharp) => { const k = v / high, i = floor(k), f = k - i; return (i + step(0.5 - sharp, 0.5 + sharp, f)) * high; };

// ------------------------------------------------------------------ the seven grounds: metres over the sea, k: 0 at the shore, 1 far inland
const ISLES = [
  { kind: 'snow', x: -3300, z: -3700, r: 3000, long: 1.25, turn: 0.2, eat: 0.55 }, { kind: 'ice', x: 1900, z: -4900, r: 2000, long: 1.3, eat: 0.3 }, { kind: 'canyon', x: 3700, z: 1700, r: 2600, long: 1.15, turn: 0.8, eat: 0.42 }, { kind: 'forest', x: -3600, z: 2700, r: 2700, long: 1.15, turn: -0.4, eat: 0.5 },
  { kind: 'pit', x: 100, z: -500, r: 1500, eat: 0.12 }, { kind: 'heath', x: 200, z: 4000, r: 2000, long: 1.3, turn: 0.2, eat: 0.34 }, { kind: 'cinder', x: 5200, z: -2700, r: 1500, eat: 0.16, cone: { r: 1600, high: 660, hole: 270 } }];
const SEED = 66, SOFT = 7, WOB = 0.75, WARP = 1650;
const relief = (P) => ({
  snow: (x, z, k) => 8 + 120 * step(0, 0.9, k) + P.fbm(x / 1700, z / 1700, 4) * 90 * k + 260 * step(0.45, 1, k) * max(0, P.ridge(x / 1500 + 3, z / 1500, 5) - 0.55) * 2,
  ice: (x, z) => 1.5 + 5 * step(0.86, 0.97, P.ridge(x / 700, z / 700, 2)) + P.n(x / 300, z / 300) * 0.8,
  canyon: (x, z, k) => { const cut = P.ridge(x / 1500 + 5, z / 1500 + P.n(x / 700, z / 700) * 0.4, 3), raw = 300 * step(0.02, 0.22, k) * (1 - 0.92 * step(0.78, 0.93, cut)) + P.fbm(x / 1300, z / 1300, 4) * 90 * step(0, 0.4, k); return max(4, mix(raw, steps(raw + P.n(x / 160, z / 160) * 9, 46, 0.18), 0.85)) + 5; },
  forest: (x, z, k) => 6 + 90 * step(0, 0.7, k) + P.fbm(x / 1100, z / 1100, 5) * 170 * step(0, 0.5, k) + 60 * k,
  heath: (x, z, k) => 5 + 46 * step(0, 0.6, k) + P.fbm(x / 1200, z / 1200, 4) * 62 * step(0, 0.5, k),
  cinder: (x, z, k) => 6 + 110 * k + 250 * max(0, P.ridge(x / 900, z / 900, 5) - 0.45) * step(0.05, 0.6, k),
  pit: (x, z, k) => 8 + 80 * step(0, 0.6, k) + P.fbm(x / 700, z / 700, 4) * 40,
});
function raise() {
  const P = perlin(SEED), R = relief(P), h = new Float32Array(N * N), W = KINDS.map(() => new Float32Array(N * N)), hole = PL.hole;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * G - HALF, z = (j + 0.5) * G - HALF, o = j * N + i, qx = x + P.fbm(x / 2600 + 7, z / 2600, 4) * WARP, qz = z + P.fbm(x / 2600 - 19, z / 2600 + 3, 4) * WARP;
    let best = -9, id = 0; const got = ISLES.map((s, n) => { const c = cos(s.turn || 0), t = sin(s.turn || 0), a = (qx - s.x) * c + (qz - s.z) * t, b = -(qx - s.x) * t + (qz - s.z) * c, v = 1 - hypot(a / (s.r * (s.long || 1)), b / s.r) + P.fbm(x / 1500 + n * 31, z / 1500, 5) * WOB; if (v > best) { best = v; id = n; } return v; });
    // fjords and inlets eat into the coast, and skerries stand off it
    const before = best; best -= ISLES[id].eat * step(0.74, 0.96, P.ridge(x / 1750 + 13, z / 1750 - 4, 2)) * step(0.62, 0.12, best); const sk = (P.fbm(x / 430 + 60, z / 430, 3) - 0.27) * 0.8 * step(-0.34, -0.08, before); if (ISLES[id].kind !== 'ice' && before < 0.02 && sk > 0.004) best = max(best, sk);
    // two grounds run into each other softly
    const w = {}; let t = 0, hh = 0; ISLES.forEach((s, n) => { const g = exp(-(best - got[n]) * SOFT); if (g < 0.02) return; w[s.kind] = (w[s.kind] || 0) + g; t += g; });
    const k = clamp(best * 1.5, 0, 1); for (const q in w) { W[KINDS.indexOf(q)][o] = w[q] / t; if (best > 0) hh += (w[q] / t) * R[q](x, z, k); }
    h[o] = best > 0 ? mix(-3, hh, step(0, 0.05, best)) : -3 - 150 * step(0, 0.55, -best) + P.fbm(x / 600, z / 600, 3) * 14;
    for (const s of ISLES) if (s.cone) { const d = hypot(x - s.x, z - s.z) + P.fbm(x / 500, z / 500, 3) * 120, c = s.cone; if (d < c.r) { const u = d / c.r; h[o] += c.high * (1 - u) ** 1.7 * (1 + 0.16 * (P.ridge(atan2(z - s.z, x - s.x) * 4, u * 1.3, 3) - 0.6)); if (d < c.hole) h[o] -= (c.high * 0.55 + 60) * step(c.hole, c.hole * 0.45, d); } }
    { const d = hypot(x - hole.x, z - hole.z) + P.fbm(x / 260, z / 260, 3) * 60; h[o] += 70 * exp(-(((d - 560) / 190) ** 2)); if (d < hole.r) h[o] = mix(h[o], -230 + P.fbm(x / 160, z / 160, 3) * 40, step(hole.r, 250, d)); }
  }
  return { P, h, W };
}
/** Drops that run downhill, carry what they loosen and leave it where they slow down. */
function rain(h, P, W, drops = 90000) {
  const hard = new Float32Array(N * N), K = [0.8, 0, 0.55, 1, 0.9, 1.1, 0.3]; for (let o = 0; o < N * N; o++) for (let k = 0; k < 7; k++) hard[o] += K[k] * W[k][o];
  for (let n = 0; n < drops; n++) {
    let x = P.rnd() * (N - 3) + 1, z = P.rnd() * (N - 3) + 1, dx = 0, dz = 0, v = 1, w = 1, s = 0; if (h[(z | 0) * N + (x | 0)] < 2) continue;
    for (let q = 0; q < 46; q++) {
      const i = x | 0, j = z | 0, f = x - i, g = z - j, o = j * N + i, a = h[o], b = h[o + 1], c = h[o + N], d = h[o + N + 1], gx = (b - a) * (1 - g) + (d - c) * g, gz = (c - a) * (1 - f) + (d - b) * f, H = a * (1 - f) * (1 - g) + b * f * (1 - g) + c * (1 - f) * g + d * f * g;
      dx = dx * 0.35 - gx * 0.65; dz = dz * 0.35 - gz * 0.65; const L = hypot(dx, dz); if (L < 1e-4) break; dx /= L; dz /= L; x += dx; z += dz; if (x < 1 || z < 1 || x > N - 3 || z > N - 3) break;
      const i2 = x | 0, j2 = z | 0, f2 = x - i2, g2 = z - j2, o2 = j2 * N + i2, H2 = h[o2] * (1 - f2) * (1 - g2) + h[o2 + 1] * f2 * (1 - g2) + h[o2 + N] * (1 - f2) * g2 + h[o2 + N + 1] * f2 * g2, fall = H - H2, can = max(fall, 0.15) * v * w * 0.9;
      let m; if (fall < 0) m = min(-fall, s); else if (s > can) m = (s - can) * 0.25; else m = -min((can - s) * 0.28 * hard[o], fall * 0.7, 3);
      s -= m; h[o] += m * (1 - f) * (1 - g); h[o + 1] += m * f * (1 - g); h[o + N] += m * (1 - f) * g; h[o + N + 1] += m * f * g;
      v = sqrt(max(0.1, v * v + fall * 0.12)); w *= 0.975; if (H2 < -2) break;
    }
  }
}

// ------------------------------------------------------------------ what has been done to it
const at = (h, x, z) => { const u = clamp((x + HALF) / G - 0.5, 0, N - 1.001), v = clamp((z + HALF) / G - 0.5, 0, N - 1.001), i = floor(u), j = floor(v), f = u - i, g = v - j, o = j * N + i; return mix(mix(h[o], h[o + 1], f), mix(h[o + N], h[o + N + 1], f), g); };
/** Points every 10 m along a smooth way through the knots. */
function along(knots, closed) {
  const n = knots.length, out = [], K = (i) => (closed ? knots[(i + n) % n] : i < 0 ? [2 * knots[0][0] - knots[1][0], 2 * knots[0][1] - knots[1][1]] : i >= n ? [2 * knots[n - 1][0] - knots[n - 2][0], 2 * knots[n - 1][1] - knots[n - 2][1]] : knots[i]);
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [K(i - 1), K(i), K(i + 1), K(i + 2)], S = ceil(hypot(c[0] - b[0], c[1] - b[1]) / 10); for (let k = 0; k < S; k++) { const t = k / S, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([q(0), q(1)]); } }
  if (!closed) out.push(knots[n - 1]); return out;
}
const blur = (v, r, closed) => v.map((_, i) => { let s = 0, t = 0; for (let k = -r; k <= r; k++) { const q = closed ? (i + k + v.length * 9) % v.length : i + k; if (q < 0 || q >= v.length) continue; const w = r + 1 - abs(k); s += v[q] * w; t += w; } return s / t; });
/** Near which point of a way every square lies, and how far off. */
function nearest(way, reach) {
  const far = new Float32Array(N * N).fill(1e9), who = new Int32Array(N * N).fill(-1), q = ceil(reach / G) + 1;
  way.forEach(([x, z], n) => { const ci = floor((x + HALF) / G), cj = floor((z + HALF) / G); for (let j = max(0, cj - q); j <= min(N - 1, cj + q); j++) for (let i = max(0, ci - q); i <= min(N - 1, ci + q); i++) { const d = hypot((i + 0.5) * G - HALF - x, (j + 0.5) * G - HALF - z), o = j * N + i; if (d < far[o]) { far[o] = d; who[o] = n; } } });
  return { far, who };
}
function work(h, P) {
  const made = new Float32Array(N * N), wall = (x, z) => P.fbm(x / 170, z / 170, 3) * 95;
  /** Even ground along a way. high(n): how high it lies at point n. */
  const grade = (way, y, { wide, soft, keep = 0, cut = false }) => {
    const { far, who } = nearest(way, wide + soft + 90);
    for (let o = 0; o < N * N; o++) {
      if (who[o] < 0) continue; const x = ((o % N) + 0.5) * G - HALF, z = (floor(o / N) + 0.5) * G - HALF, d = far[o] + (far[o] > wide ? wall(x, z) * (cut ? 1 : min(1, soft / 150)) * step(wide, wide + soft * 0.5, far[o]) : 0), k = 1 - step(wide, wide + soft, d); if (k <= 0) continue;
      let v = mix(h[o], y[who[o]] + (h[o] - y[who[o]]) * keep, k); if (cut && far[o] > wide + 8 && v > y[who[o]] + 6) v = max(y[who[o]], mix(v, steps(v + P.n(x / 90, z / 90) * 14, 46, 0.18), 0.85)); h[o] = v; made[o] = max(made[o], k * (1 - keep));
    }
  };
  for (const t of Object.values(PL.trods)) { const w = along(t.knots, true); let y = blur(w.map(([x, z]) => clamp(at(h, x, z), t.low, t.high)), 45, true); grade(w, y, t); }
  { // the open mine: a floor, three benches, and what was dug out in a heap in the middle
    const m = PL.mine; for (let o = 0; o < N * N; o++) { const x = ((o % N) + 0.5) * G - HALF, z = (floor(o / N) + 0.5) * G - HALF, r = hypot(x - m.x, z - m.z), q = r + P.fbm(x / 150, z / 150, 3) * 36; if (q > m.out + 60) continue; const k = clamp((q - m.r) / (m.out - m.r), 0, 1), rise = steps(k * 3.4, 1, 0.13) / 3.4, up = mix(m.y, max(h[o], m.y), clamp(rise * 1.18, 0, 1)); h[o] = mix(up, h[o], step(m.out, m.out + 60, q)) + (r < m.heap ? 26 * step(m.heap, 20, r) : 0); made[o] = max(made[o], 0.7 * step(m.out + 60, m.out, q)); }
  }
  { // the hole: a road goes round its wall three times on the way down
    const { x: cx, z: cz, r: R, deep } = PL.hole; for (let o = 0; o < N * N; o++) { const x = ((o % N) + 0.5) * G - HALF, z = (floor(o / N) + 0.5) * G - HALF, r = hypot(x - cx, z - cz); if (r > R + 40) continue; const turn = (atan2(z - cz, x - cx) / TAU + 1) % 1, down = clamp((R - r) / 270, 0, 1), k = down * 3 - turn, i = floor(k), f = k - i, shelf = clamp((i + turn + step(0.42, 1, f)) / 3, 0, 1), top = at(h, cx + ((x - cx) / (r || 1)) * (R + 60), cz + ((z - cz) / (r || 1)) * (R + 60)), e = step(R + 40, R - 10, r); h[o] = mix(h[o], mix(top, -deep, shelf) + (r < 190 ? P.fbm(x / 60, z / 60, 3) * 22 * step(200, 120, r) : 0), e); }
  }
  for (const [x, z, r, soft, low, high] of PL.beds) grade([[x, z]], [clamp(at(h, x, z), low, high)], { wide: r, soft });
  // the sea in front of the quays is deep enough for boats
  for (const t of PL.towns) if (t.port) { const { far } = nearest([[t.port.x, t.port.z]], t.port.r + 120); for (let o = 0; o < N * N; o++) if (far[o] < t.port.r + 90) h[o] = mix(h[o], min(h[o], -9), 1 - step(t.port.r - 20, t.port.r + 90, far[o])); }
  for (const t of PL.towns) grade([[t.x, t.z]], [t.y], { wide: t.r, soft: t.soft, cut: t.cut });
  { // the railway: a level yard under every halt, and a gorge wherever the ground is higher than the line
    const way = Array.from({ length: RING.N }, (_, i) => [RING.X[i], RING.Z[i]]), { far, who } = nearest(way, 170), SLOT = 22, WIDE = 26;
    for (let o = 0; o < N * N; o++) { if (who[o] < 0) continue; const low = RING.Y[who[o]] - SLOT; if (h[o] <= low) continue; const x = ((o % N) + 0.5) * G - HALF, z = (floor(o / N) + 0.5) * G - HALF, d = max(0, far[o] - WIDE) * (1 + P.fbm(x / 120, z / 120, 3) * 0.5), top = low + d * 1.5 + max(0, d - 40) * 2.5; if (h[o] > top) { h[o] = max(low, min(h[o], mix(top, steps(top + P.n(x / 90, z / 90) * 12, 34, 0.2), 0.8 * step(8, 40, d)))); made[o] = max(made[o], 0.6 * step(60, 10, far[o])); } }
    for (const t of RING.halts) { const s = [-12, -9, -6, -3, 0, 3, 6, 9, 12].map((j) => way[(t.i + j + RING.N) % RING.N]); grade(s, s.map(() => t.ground), { wide: 44, soft: 90 }); }
  }
  for (const r of PL.roads) {
    const w = along(r.way, false), n = w.length; let y = w.map(([x, z]) => at(h, x, z)); const hard = w.map(([x, z]) => { for (const t of PL.towns) if (hypot(x - t.x, z - t.z) < t.r) return t.y; if (r.id === 'haul' && hypot(x - PL.mine.x, z - PL.mine.z) < PL.mine.r - 20) return PL.mine.y; for (const t of RING.halts) if (hypot(x - RING.X[t.i], z - RING.Z[t.i]) < 100) return t.ground; return null; }); if (r.ends) for (let i = 0; i < 5; i++) { hard[i] = r.ends[0]; hard[n - 1 - i] = r.ends[1]; }
    if (r.cut) y = y.map((v) => min(v, 24)); y = blur(y.map((v) => max(v, 4)), 14); y = y.map((v, i) => hard[i] ?? v); 
    w.forEach(([x, z], i) => { if (hard[i] !== null || r.ends) return; let d = 1e9, low = 0; for (let k = 0; k < RING.N; k++) { const q = hypot(RING.X[k] - x, RING.Z[k] - z); if (q < d) { d = q; low = RING.Y[k]; } } if (d < 42 && y[i] > low - 15) y[i] = hard[i] = max(4, low - 15); }); // it goes under the railway, with room for a truck
    for (let turn = 0; turn < 4000; turn++) { let moved = false; for (let i = 0; i + 1 < n; i++) { const d = y[i + 1] - y[i], most = (r.steep || 0.1) * 10; if (abs(d) > most + 1e-3) { const e = (abs(d) - most) * Math.sign(d), a = hard[i] === null, b = hard[i + 1] === null; if (a && b) { y[i] += e / 2; y[i + 1] -= e / 2; } else if (a) y[i] += e; else if (b) y[i + 1] -= e; if (a || b) moved = true; } } if (!moved) break; }
    y = blur(y, 4).map((v, i) => hard[i] ?? v); grade(w, y, { wide: r.half, soft: r.cut ? 150 : 80, cut: r.cut }); r.y = y; r.w = w;
  }
  for (const t of RING.halts) { const s = [-3, 0, 3].map((j) => [RING.X[(t.i + j + RING.N) % RING.N], RING.Z[(t.i + j + RING.N) % RING.N]]); grade(s, s.map(() => t.ground), { wide: 48, soft: 26 }); } // a road that comes by must not lift the yard again
  // no pools a hand deep behind a beach, and nothing higher than the sea out at the edge of the map
  for (let o = 0; o < N * N; o++) { const x = abs(((o % N) + 0.5) * G - HALF), z = abs((floor(o / N) + 0.5) * G - HALF); h[o] = mix(h[o], min(h[o], -60), step(HALF - 500, HALF - 150, max(x, z))); }
  return made;
}

// ------------------------------------------------------------------ packing: what the neighbours lead one to expect is left out
function pack(h, W, made) {
  const q = new Int32Array(N * N); for (let o = 0; o < N * N; o++) q[o] = round(h[o] * 10); const lo = Buffer.alloc(N * N), hi = Buffer.alloc(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, l = i ? q[o - 1] : 0, u = j ? q[o - N] : 0, lu = i && j ? q[o - N - 1] : 0, e = q[o] - (i && j ? l + u - lu : l + u), z = (e << 1) ^ (e >> 31); if (z > 65535) throw new Error('too steep to pack'); lo[o] = z & 255; hi[o] = z >> 8; }
  const M = N / COARSE, w = Buffer.alloc(M * M * 7), m = Buffer.alloc(N * N);
  for (let k = 0; k < 7; k++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { let s = 0; for (let b = 0; b < COARSE; b++) for (let a = 0; a < COARSE; a++) s += W[k][(j * COARSE + b) * N + i * COARSE + a]; w[k * M * M + j * M + i] = round((s / COARSE / COARSE) * 31) * 8; }
  for (let o = 0; o < N * N; o++) m[o] = round(made[o] * 15) * 16; return zlib.deflateRawSync(Buffer.concat([hi, lo, w, m]), { level: 9 });
}
if (require.main === module) {
  const t = Date.now(), { P, h, W } = raise(); rain(h, P, W); const made = work(h, P), z = pack(h, W, made);
  fs.writeFileSync(D + 'land-data.js', `// Made by dev/art/hobnail-land.cjs: the heights of the planet on a grid, what the ground is, and where it has been levelled.\n(globalThis.Hobnail = globalThis.Hobnail || {}).LAND = { N: ${N}, COARSE: ${COARSE}, data: '${z.toString('base64')}' };\n`);
  let land = 0, top = 0; for (const v of h) { if (v > 0) land++; top = max(top, v); } console.log(`land ${((land / N / N) * 100).toFixed(0)} %, highest ${top.toFixed(0)} m, ${(z.length / 1024).toFixed(0)} KB, ${Date.now() - t} ms`);
  for (const r of PL.roads) { let s = 0; for (let i = 1; i < r.y.length; i++) s = max(s, abs(r.y[i] - r.y[i - 1]) / 10); console.log('road', r.id, (r.w.length * 10 / 1000).toFixed(1), 'km, steepest', (s * 100).toFixed(0), '%'); }
  if (process.argv[2]) { fs.writeFileSync(process.argv[2] + '.h', Buffer.from(h.buffer)); fs.writeFileSync(process.argv[2] + '.w', Buffer.concat(W.map((w) => Buffer.from(w.buffer)))); }
}
