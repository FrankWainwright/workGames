// Hobnail: the shape of the planet. No page code, so it also runs in Node.
//
// The map is 14 km by 14 km, x to the east and z to the south, in metres. Four countries meet round a hole in the ground:
//   snow (north-west)     a white plain under a deck of clouds, for the Cloudwader and the Basker
//   sea (north-east)      ice as flat as a table, for the Lamplighters, the Halfmoon and the Plumb Line
//   canyon (south-east)   red rock 300 m high, cut by the rut of the Millstone
//   forest (south-west)   trees of 200 m
//   the Pit               in the middle: 700 m across, 300 m deep, magenta all the way down; the camp stands on its rim
// Mountains close it off all round.
//
//   Land.at(x, z)          how high the ground is
//   Land.lie(x, z)         which way it faces: [x, y, z]
//   Land.mix(x, z)         how much of each country is here: [snow, sea, canyon, forest], together 1
//   Land.rut(u)            where the Millstone's road is: { x, z, yaw } at u metres along it; Land.RUT is how long it is
//   Land.scatter(kind)     where the trees, rocks and crystals stand: rows of [x, y, z, size, turn, which]
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {});
  const SIZE = 14000, HALF = SIZE / 2, PIT = { x: 0, z: 0, r: 350, deep: 300 };
  const { sin, cos, abs, min, max, hypot, floor, sqrt, PI } = Math;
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

  // ------------------------------------------------------------ the countries
  function weights(x, z) {
    const wx = x + (fbm(x / 900, z / 900, 3) - 0.5) * 900, wz = z + (fbm(x / 900 + 40, z / 900 - 11, 3) - 0.5) * 900;
    const e = step(-260, 260, wx), s = step(-260, 260, wz);
    return [(1 - e) * (1 - s), e * (1 - s), e * s, (1 - e) * s];
  }

  // ------------------------------------------------------------ the Millstone's rut: a smooth loop of road through the canyon country
  const KNOTS = [[1500, 1650], [2500, 1350], [3700, 1500], [4700, 2150], [5250, 3200], [4900, 4400], [3950, 5150], [2850, 4950], [2350, 4050], [2700, 3150], [2250, 2500], [1550, 2450]];
  const ROAD = []; let RUT = 0;
  {
    const n = KNOTS.length, S = 40;
    for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) {
      const [a, b, c, d] = [KNOTS[(i + n - 1) % n], KNOTS[i], KNOTS[(i + 1) % n], KNOTS[(i + 2) % n]], t = k / S, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      ROAD.push([q(0), q(1), 0]);
    }
    for (let i = 0; i < ROAD.length; i++) { const a = ROAD[i], b = ROAD[(i + 1) % ROAD.length]; a[2] = RUT; RUT += hypot(b[0] - a[0], b[1] - a[1]); }
  }
  function rut(u) {
    u = ((u % RUT) + RUT) % RUT; let lo = 0, hi = ROAD.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ROAD[m][2] <= u) lo = m; else hi = m - 1; }
    const a = ROAD[lo], b = ROAD[(lo + 1) % ROAD.length], L = (lo + 1 < ROAD.length ? b[2] : RUT) - a[2], k = (u - a[2]) / L, c = ROAD[(lo + 2) % ROAD.length], yaw0 = Math.atan2(b[0] - a[0], b[1] - a[1]); let turn = Math.atan2(c[0] - b[0], c[1] - b[1]) - yaw0; turn = Math.atan2(sin(turn), cos(turn));
    return { x: mix(a[0], b[0], k), z: mix(a[1], b[1], k), yaw: yaw0 + turn * k };
  }
  // how far a place is from the road, from a table of 50 m squares so that asking is cheap
  const G = 50, GN = SIZE / G + 1, NEAR = new Float32Array(GN * GN).fill(1e4);
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = i * G - HALF, z = j * G - HALF; if (x < 300 || z < 200) continue;
    let d = 1e9; for (let k = 0; k < ROAD.length; k += 2) { const a = ROAD[k], q = (a[0] - x) ** 2 + (a[1] - z) ** 2; if (q < d) d = q; }
    NEAR[j * GN + i] = sqrt(d);
  }
  function road(x, z) {
    const u = clamp((x + HALF) / G, 0, GN - 1.001), v = clamp((z + HALF) / G, 0, GN - 1.001), i = floor(u), j = floor(v), f = u - i, g = v - j, o = j * GN + i;
    return mix(mix(NEAR[o], NEAR[o + 1], f), mix(NEAR[o + GN], NEAR[o + GN + 1], f), g);
  }

  // ------------------------------------------------------------ how high it is
  const snow = (x, z) => 34 + (fbm(x / 1500, z / 1500, 3) - 0.5) * 70 + (noise(x / 210 + z / 900, z / 90) - 0.5) * 7 + (noise(x / 37, z / 21) - 0.5) * 0.9;
  const sea = (x, z) => { const r = ridge(x / 520, z / 520, 2); return step(0.93, 0.995, r) * (2 + 4 * noise(x / 9, z / 9)) + (noise(x / 60, z / 60) - 0.5) * 0.3; };
  const forest = (x, z) => 46 + (fbm(x / 800, z / 800, 4) - 0.5) * 130 + (noise(x / 46, z / 46) - 0.5) * 5 + (noise(x / 11, z / 11) - 0.5) * 0.8;
  /** Steps as wind and water leave them: flat, then steep. */
  const steps = (v, high, sharp) => { const k = v / high, i = floor(k), f = k - i; return (i + step(0.5 - sharp, 0.5 + sharp, f)) * high; };
  function canyon(x, z) {
    const d = road(x, z) + (fbm(x / 170, z / 170, 3) - 0.5) * 150, side = ridge(x / 760 + 5, z / 760, 3);
    let up = step(118, 330, d); // the walls of the rut
    up *= 1 - 0.86 * step(0.76, 0.93, side) * step(150, 420, d); // side valleys
    const raw = 14 + up * (250 + (fbm(x / 1200 + 3, z / 1200, 3) - 0.5) * 120) + step(0.6, 0.72, fbm(x / 330 + 9, z / 330, 3)) * 74 * step(420, 700, d);
    return mix(raw, steps(raw + (noise(x / 90, z / 90) - 0.5) * 16, 44, 0.2), 0.86) + (noise(x / 14, z / 14) - 0.5) * 1.6;
  }
  function edge(x, z) { // mountains
    const d = max(abs(x), abs(z)), k = step(HALF - 1500, HALF + 200, d + (fbm(x / 1100, z / 1100, 2) - 0.5) * 900); if (k <= 0) return 0;
    return k * k * (300 + 1050 * ridge(x / 1500 + 2, z / 1500, 5)) + k * 60 * ridge(x / 260, z / 260, 3);
  }
  function at(x, z) {
    const w = weights(x, z); let h = 0;
    if (w[0] > 0.001) h += w[0] * snow(x, z); if (w[1] > 0.001) h += w[1] * sea(x, z); if (w[2] > 0.001) h += w[2] * canyon(x, z); if (w[3] > 0.001) h += w[3] * forest(x, z);
    h += edge(x, z);
    const r = hypot(x - PIT.x, z - PIT.z);
    if (r < 1100) {
      h = mix(38 + (noise(x / 80, z / 80) - 0.5) * 4, h, step(560, 1100, r)); // a level rim to camp on
      const a = Math.atan2(z, x), q = r + (fbm(x / 120 + 7, z / 120, 3) - 0.5) * 90;
      if (q < PIT.r + 60) {
        // a road winds down the wall three times
        const turn = (a / (2 * PI) + 1) % 1, down = clamp((PIT.r - q) / 200, 0, 1), k = down * 3 - turn, i = floor(k), f = k - i;
        const shelf = clamp((i + turn + step(0.45, 1.0, f)) / 3, 0, 1);
        h -= PIT.deep * mix(step(0, 1, down), shelf, step(-10, 30, PIT.r - q)) * step(PIT.r + 20, PIT.r, q);
        if (r < 170) h += (fbm(x / 60, z / 60, 3) - 0.5) * 26;
      }
    }
    return h;
  }
  function lie(x, z, e = 1) { const a = at(x + e, z) - at(x - e, z), b = at(x, z + e) - at(x, z - e), l = hypot(a, 2 * e, b); return [-a / l, (2 * e) / l, -b / l]; }

  // ------------------------------------------------------------ what stands about
  function scatter(kind) {
    let s = 0; for (const c of kind === 'stumps' ? 'trees' : kind) s = (s * 31 + c.charCodeAt(0)) >>> 0;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) / 16777216; }, out = [];
    const grid = (gap, x0, z0, x1, z1, fn) => { for (let z = z0; z < z1; z += gap) for (let x = x0; x < x1; x += gap) fn(x + (rnd() - 0.5) * gap * 0.86, z + (rnd() - 0.5) * gap * 0.86, rnd(), rnd(), rnd()); };
    const put = (x, z, size, turn, which, sunk = 0) => out.push([x, at(x, z) - sunk * size, z, size, turn * PI * 2, which]);
    if (kind === 'trees' || kind === 'stumps') grid(150, -6300, 200, 400, 6300, (x, z, a, b, c) => { const w = weights(x, z)[3], r = hypot(x, z); if (w < 0.55 + c * 0.35 || r < 620 || lie(x, z, 8)[1] < 0.8) return; if (fbm(x / 420 + 31, z / 420, 2) < 0.37) return; const size = 0.62 + a * a * 0.62, cut = H.rope && H.rope().off(x, z) < 26 + 34 * size; if (cut === (kind === 'stumps')) put(x, z, size, b, floor(c * 3), 0.02); }); // the lane of the ropeway is cut
    if (kind === 'trees' && H.rope) for (const m of H.rope().masts) out.push([m.x, m.y - 0.02 * m.size, m.z, m.size, m.turn, 0]);
    if (kind === 'saplings') grid(64, -6000, 200, 300, 6000, (x, z, a, b, c) => { if (weights(x, z)[3] < 0.6 || a < 0.62 || lie(x, z, 3)[1] < 0.84) return; put(x, z, 0.05 + b * 0.09, c, floor(b * 3)); });
    if (kind === 'spires') grid(420, 700, 700, 6200, 6200, (x, z, a, b, c) => { const d = road(x, z); if (weights(x, z)[2] < 0.8 || d < 230 || a < 0.35) return; put(x, z, 0.5 + b * 1.1, c, floor(b * 2), 0.06); });
    if (kind === 'bergs') grid(520, 500, -6200, 6200, -500, (x, z, a, b, c) => { if (weights(x, z)[1] < 0.9 || a < 0.5) return; if (hypot(x - 3000, z + 3000) < 700) return; put(x, z, 0.35 + b * b * 1.3, c, 0, 0.1); });
    if (kind === 'rocks') grid(90, -6400, -6400, 6400, 6400, (x, z, a, b, c) => { const w = weights(x, z), r = hypot(x, z); if (a > 0.2 * w[0] + 0.05 * w[1] + 0.62 * w[2] + 0.4 * w[3] || r < 520) return; if (w[2] > 0.5 && road(x, z) < 70) return; put(x, z, 0.4 + b * b * b * 6, c, floor(b * 3), 0.25); });
    if (kind === 'crystals') {
      for (let i = 0; i < 190; i++) { const a = rnd() * PI * 2, r = 30 + sqrt(rnd()) * 330; put(cos(a) * r, sin(a) * r, 0.4 + rnd() ** 3 * 5.5, rnd(), floor(rnd() * 2), 0.05); }
      grid(300, -2300, -2300, 2300, 2300, (x, z, a, b, c) => { if (a < 0.72 || hypot(x, z) < 560) return; if (weights(x, z)[2] > 0.3 && road(x, z) < 200) return; put(x, z, 0.4 + b * 2.4, c, floor(b * 2), 0.05); });
    }
    return out;
  }

  H.Land = { SIZE, HALF, PIT, RUT, ROAD, at, lie, mix: weights, road, rut, scatter, noise, fbm, ridge, step };
})();
