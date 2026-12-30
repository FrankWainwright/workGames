// Hobnail: the weather. No page code, so it also runs in Node (after land.js).
//
// Two fronts cross the whole map from west to east, each some 4 km wide, one after the other. A front is one and the same storm
// wherever it goes, but every land makes its own of it: snow over the snow, sand over the Shelves, rain over the woods and the
// moor, ash under the volcano. Everything goes by the clock, so one can see a front come, and people can tell when it will.
//   Hobnail.fronts(t)             [{ x, z, r, k }]     k: 0 to 1, weak at the rim of the map
//   Hobnail.weatherAt(t, x, z)    { k, kind, snow, rain, sand, ash, bloom, wind: [x, z], gust }     how much of each, 0 to 1
//   Hobnail.weatherIn(t, x, z)    seconds until a front is here; 0 while one is; null if none comes within 25 minutes
//   Hobnail.geyser(t, i)          0 to 1, how hard geyser i of `geysers` in places.js blows
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { hypot, min, max, sin, cos, floor, atan2, abs } = Math, soft = (a, b, v) => { const k = min(1, max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const RUN = 23000, PACE = 15, LOTS = [{ x: -6900, z: -3300, r: 2100, sway: 900 }, { x: 4600, z: 2700, r: 2400, sway: 1100 }]; // where they are at the start
  const NAMES = { snow: 'A blizzard', rain: 'Rain', sand: 'A sandstorm', ash: 'Falling ash', bloom: 'A cloud of spores' };
  H.WEATHER = { NAMES, PACE, RUN };
  H.fronts = (t) => LOTS.map((f, i) => { const u = ((((f.x + RUN / 2 + PACE * t) % RUN) + RUN) % RUN) - RUN / 2; return { x: u, z: f.z + f.sway * sin(u / 3900 + i * 2), r: f.r, k: soft(-RUN / 2, -RUN / 2 + 2600, u) * soft(RUN / 2, RUN / 2 - 2600, u) }; });
  /** How much of a front is over a place: its rim is not a circle, and it thins out over half a kilometre. */
  const over = (f, x, z) => { const a = atan2(z - f.z, x - f.x), d = hypot(x - f.x, z - f.z) / (1 + 0.07 * sin(a * 3 + 1) + 0.04 * sin(a * 7)); return f.k * soft(f.r + 120, f.r - 420, d); };
  const mix = [0, 0, 0, 0, 0, 0, 0];
  H.weatherAt = (t, x, z) => {
    let k = 0; for (const f of H.fronts(t)) k = max(k, over(f, x, z)); const w = H.Land.mix(x, z, mix), out = soft(0, -40, H.Land.plain(x, z)) * 0.8, o = { k }, a = 0.42 + 0.3 * sin(t * 0.011) + 0.12 * sin(t * 0.047), gust = 0.62 + 0.38 * sin(t * 0.9 + x * 0.01) * sin(t * 0.37 + 2);
    const sea = w[1] > 0.4 ? 'snow' : 'rain', A = { snow: w[0] + w[1], rain: w[3] + w[4], sand: w[2], ash: w[5], bloom: w[6] }; for (const n in A) o[n] = k * (A[n] * (1 - out) + (n === sea ? out : 0)); // out at sea it snows in the cold and rains elsewhere
    o.kind = Object.keys(A).reduce((p, n) => (o[n] > o[p] ? n : p), 'rain'); o.gust = gust; const v = 4 + 17 * k * (0.75 + 0.25 * gust); o.wind = [cos(a) * v, sin(a) * v]; return o;
  };
  H.weatherIn = (t, x, z) => { for (let s = 0; s < 1530; s += 10) if (H.fronts(t + s).some((f) => over(f, x, z) > 0.3)) return s; return null; };
  H.geyser = (t, i) => { const g = H.PLACES.geysers[i], q = (((t + g.o) % g.every) + g.every) % g.every; return q < 3 ? 0.18 * (q / 3) : q < 24 ? 0.18 + 0.82 * soft(3, 5, q) * soft(24, 15, q) : 0; };
})();
