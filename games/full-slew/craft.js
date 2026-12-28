// Full Slew: the cars. They have no wheels: they hang a hand's breadth over the road on four lifters. Eight bodies with
// two coats of paint each. Four are here and four in craft-more.js, which has to be loaded first. How each of them drives
// is in car.js (`CARS`), not here.
//
//   const C = FullSlew.crafts(WorkGames.library);
//   const { mesh, jets, lifts } = C.car(FullSlew.coatsOf('castor')[0]);    // jets: [x, y, z, radius]; lifts: [x, y, z, size]
//   const canvas = C.decals(FullSlew.coatsOf('castor')[0]);       // stripes, numbers and panel lines, laid over the paint
//   FullSlew.grid('castor', 1)                                    // who wears what in a race, by car: yours first
//
// Cars face +z, x is to their left, and they are drawn as they hang: nothing is lower than y = 0.2. They are built from
// `hull` (outlines at places along z, smoothly joined), `sweep` (a tube that follows a path) and the library's foil.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  // main, second and accent are paint; dark is bare carbon; glow is the colour of its lights, lifters and flames.
  // tag is its colour on the map and in the results, where a black car would not show.
  const LIVERIES = [
    { craft: 'razorbill', main: '#c9cdd6', second: '#1b1d2b', accent: '#7fd4ff', dark: '#15161d', glow: '#5cc8ff', number: '07', word: 'SLEW' },
    { craft: 'razorbill', main: '#16171e', second: '#ff7a14', accent: '#ff9a3a', dark: '#101116', glow: '#ff7a1f', number: '07', word: 'SLEW', tag: '#ffb02e' },
    { craft: 'halcyon', main: '#2358b8', second: '#0d1c4a', accent: '#ffd83a', dark: '#14161f', glow: '#ffc53a', number: '3', word: 'VOSS' },
    { craft: 'halcyon', main: '#e9e4d2', second: '#0f5c46', accent: '#18b98a', dark: '#14161a', glow: '#3affb4', number: '3', word: 'VOSS' },
    { craft: 'castor', main: '#d3121c', second: '#f3efe8', accent: '#14151c', dark: '#17151a', glow: '#2ff0ff', number: '22', word: 'HALE' },
    { craft: 'castor', main: '#1a1b22', second: '#c79a3a', accent: '#c79a3a', dark: '#121318', glow: '#b06bff', number: '22', word: 'HALE', tag: '#b06bff' },
    { craft: 'lamprey', main: '#ff5a14', second: '#3a1410', accent: '#ffd23a', dark: '#1a1618', glow: '#7dff3a', number: '221', word: 'TARN' },
    { craft: 'lamprey', main: '#dfe6ee', second: '#0e6f86', accent: '#ff2f7d', dark: '#15181f', glow: '#ff4f9a', number: '221', word: 'TARN' },
  ];
  const CRAFTS = {
    razorbill: { name: 'Razorbill', about: 'All blades: a formula nose, a halo and a wing on tall plates.' },
    halcyon: { name: 'Halcyon', about: 'An old grand prix car that lost its wheels, with its engine out in the air.' },
    castor: { name: 'Castor', about: 'A needle between two jet barrels.' },
    lamprey: { name: 'Lamprey', about: 'One long shell with a glass back, gills and armour at the tail.' },
  };
  for (const [craft, { name, about, coats }] of Object.entries(FS.MORE)) {
    CRAFTS[craft] = { name, about };
    for (const coat of coats) LIVERIES.push({ craft, ...coat });
  }
  /** The two coats of paint of a car. */
  const coatsOf = (craft) => LIVERIES.filter((l) => l.craft === craft);

  // The decal picture is 8 × 8 m at 128 pixels a metre: from above, then the left side (upside down), then the right one.
  const PX = 128;
  const BACK = 3.7; // metres behind the middle where it starts
  const DECALS = {
    TOP: 'vec2((vO.z + 3.7) * 0.125, (1.9 - vO.x) * 0.125)',
    LEFT: 'vec2((vO.z + 3.7) * 0.125, 0.4785 + vO.y * 0.124)',
    RIGHT: 'vec2((vO.z + 3.7) * 0.125, 0.998 - vO.y * 0.124)',
  };

  function crafts(L) {
    const S = L.shapes;
    const { STUFF, wearing } = FS;

    /** A smooth line through points: [a, b, c, d] and t from 0 (at b) to 1 (at c). */
    const glide = (a, b, c, d, t) => {
      const [t2, t3] = [t * t, t * t * t];
      return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
    };
    /** Rows of numbers, all of one length, with `steps` − 1 more rows between each two. */
    function between(rows, steps) {
      const out = [];
      for (let i = 0; i < rows.length - 1; i++) {
        const [a, b, c, d] = [rows[Math.max(0, i - 1)], rows[i], rows[i + 1], rows[Math.min(rows.length - 1, i + 2)]];
        for (let k = 0; k < steps; k++) out.push(b.map((_, j) => glide(a[j], b[j], c[j], d[j], k / steps)));
      }
      out.push(rows[rows.length - 1].slice());
      return out;
    }
    const solid = (m, stuff, crease = 32) => wearing(m.crease(crease), stuff);

    /**
     * A body: keys is [[z, x, y, x, y, …], …], from the tail to the nose or the other way: the right half of the outline
     * there, from the middle of the belly round to the middle of the back. o: { steps, stuff, crease, at: x of its middle }.
     */
    function hull(keys, colour, o = {}) {
      const rows = between(keys[0][0] < keys[keys.length - 1][0] ? keys : keys.slice().reverse(), o.steps || 5);
      const rings = rows.map(([z, ...p]) => {
        const half = [];
        for (let i = 0; i < p.length; i += 2) half.push([Math.max(0, p[i]), p[i + 1]]);
        const back = half.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
        return [...half, ...back].map(([x, y]) => [x + (o.at || 0), y, z]);
      });
      return solid(S.loft(rings, { colour }), o.stuff || STUFF.paint, o.crease || 30);
    }
    /** A bar with cut corners that follows a path: rows of [x, y, z, width, height]. */
    function sweep(rows, colour, o = {}) {
      const all = between(rows, o.steps || 5);
      const cut = o.cut || 0.32;
      const rings = all.map(([x, y, z, w, h], i) => {
        const [a, b] = [all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]];
        const f = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const fl = Math.hypot(...f) || 1;
        // Level across, then up from there.
        let r = [f[2], 0, -f[0]];
        const rl = Math.hypot(...r) || 1;
        r = r.map((v) => v / rl);
        const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]].map((v) => v / fl);
        const [p, q] = [w / 2, h / 2];
        const [pc, qc] = [p * (1 - cut), q * (1 - cut)];
        return [[p, -qc], [p, qc], [pc, q], [-pc, q], [-p, qc], [-p, -qc], [-pc, -q], [pc, -q]].map(([k, l]) => [x + r[0] * k + u[0] * l, y + r[1] * k + u[1] * l, z + r[2] * k + u[2] * l]);
      });
      const m = S.loft(rings, { colour });
      let volume = 0;
      for (let i = 0; i < m.idx.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => m.pos.slice(m.idx[i + k] * 3, m.idx[i + k] * 3 + 3));
        volume += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
      }
      return solid(volume < 0 ? S.loft(rings.map((r) => r.slice().reverse()), { colour }) : m, o.stuff || STUFF.paint, o.crease || 36);
    }
    /** A blade: stations of [front x, y, z, back x, y, z, thickness]. */
    const blade = (rows, colour, stuff = STUFF.carbon, steps = 1) =>
      wearing(S.foil((steps > 1 ? between(rows, steps) : rows).map((r) => ({ from: r.slice(0, 3), to: r.slice(3, 6), thick: r[6] })), { colour }), stuff);
    /** The same blade from the left tip to the right one: give the left half, from the middle out. */
    const span = (rows, colour, stuff, steps) => blade([...rows.slice(rows[0][0] === 0 ? 1 : 0).reverse(), ...rows.map((r) => [-r[0], r[1], r[2], -r[3], r[4], r[5], r[6]])], colour, stuff, steps);
    /** A flat plate, its outline seen from above: [[x, z], …]. */
    const plate = (points, y, thick, colour, stuff = STUFF.carbon) => wearing(S.extrude(points.map(([x, z]) => [x, -z]), thick, { colour }), stuff).transform({ at: [0, y, 0], rot: [-Math.PI / 2, 0, 0] });
    const mirrored = (points) => [...points, ...points.slice().reverse().map(([x, z]) => [-x, z])];
    const rod = (path, r, colour, stuff = STUFF.metal, sides = 7) => wearing(S.tube(path, r, { colour, sides }), stuff);
    const bar = (size, at, colour, stuff, rot) => wearing(S.box(size, { colour }), stuff).transform({ at, rot });
    const both = (m, part) => m.add(part).add(part, { scale: [-1, 1, 1] });
    const BACKWARDS = [-Math.PI / 2, 0, 0]; // turns a lathe's up into "behind"

    /** A nozzle of radius r that ends at z, with its fire inside. */
    function nozzle(m, x, y, z, r, colour, dark, stuff = STUFF.metal) {
      const at = { at: [x, y, z + r * 1.5], rot: BACKWARDS };
      m.add(solid(S.lathe([[r * 0.98, 0], [r * 1.16, r * 0.25], [r * 1.18, r * 0.75], [r * 1.04, r * 1.2], [r * 1.02, r * 1.5], [r * 0.9, r * 1.5], [r * 0.84, r * 0.7]], { sides: 18, colour }), stuff, 25), at);
      m.add(wearing(S.cylinder(r * 0.86, r * 0.86, 0.02, { sides: 16, colour: '#ffffff' }), STUFF.flame), { at: [x, y, z + r * 0.85], rot: BACKWARDS });
      m.add(solid(S.lathe([[r * 0.3, 0], [r * 0.24, r * 0.35], [0, r * 0.8]], { sides: 10, colour: dark }), STUFF.metal), { at: [x, y, z + r * 0.82], rot: BACKWARDS });
    }

    // ================================================================ the bodies
    const bodies = {
      razorbill(m, { main, second, accent, dark, glow }) {
        const steel = '#aeb4c2';
        m.add(hull([
          [3.62, 0, 0.4, 0.12, 0.4, 0.16, 0.45, 0.12, 0.505, 0.06, 0.52, 0, 0.52],
          [2.7, 0, 0.38, 0.19, 0.38, 0.26, 0.48, 0.19, 0.62, 0.09, 0.66, 0, 0.66],
          [1.7, 0, 0.35, 0.29, 0.35, 0.4, 0.52, 0.29, 0.79, 0.13, 0.85, 0, 0.85],
          [0.9, 0, 0.32, 0.39, 0.32, 0.52, 0.56, 0.4, 0.93, 0.19, 1.0, 0, 1.0],
          [0, 0, 0.3, 0.45, 0.3, 0.6, 0.6, 0.47, 0.98, 0.25, 1.06, 0, 1.06],
          [-0.8, 0, 0.3, 0.45, 0.3, 0.6, 0.62, 0.42, 1.08, 0.2, 1.32, 0, 1.34],
          [-1.6, 0, 0.32, 0.38, 0.32, 0.5, 0.6, 0.28, 1.08, 0.1, 1.36, 0, 1.38],
          [-2.5, 0, 0.42, 0.26, 0.42, 0.34, 0.64, 0.16, 0.98, 0.05, 1.18, 0, 1.18],
          [-2.9, 0, 0.5, 0.2, 0.5, 0.27, 0.66, 0.12, 0.88, 0.03, 0.98, 0, 0.98],
        ], main));
        // Glass, and the halo over it.
        m.add(hull([
          [1.12, 0, 0.9, 0.05, 0.9, 0.06, 0.92, 0.04, 0.95, 0.02, 0.96, 0, 0.96],
          [0.7, 0, 0.9, 0.26, 0.92, 0.3, 0.99, 0.21, 1.12, 0.1, 1.17, 0, 1.18],
          [0.1, 0, 0.9, 0.34, 0.94, 0.38, 1.03, 0.27, 1.24, 0.13, 1.31, 0, 1.32],
          [-0.45, 0, 0.9, 0.33, 0.96, 0.36, 1.06, 0.26, 1.28, 0.13, 1.37, 0, 1.38],
          [-0.85, 0, 1.0, 0.2, 1.02, 0.22, 1.08, 0.16, 1.22, 0.08, 1.28, 0, 1.28],
        ], '#1a2233', { stuff: STUFF.glass, crease: 24 }));
        m.add(rod([[0, 0.98, 1.12], [0, 1.2, 0.98], [0, 1.4, 0.82]], 0.035, steel));
        const ring = between([[0.4, 1.2, -0.75], [0.44, 1.33, -0.42], [0.42, 1.42, 0], [0.33, 1.45, 0.45], [0.16, 1.44, 0.76], [0, 1.43, 0.84]], 4);
        m.add(rod([...ring, ...ring.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])], 0.052, steel, STUFF.metal, 8));
        // The airbox behind it, and its spine.
        m.add(hull([[-0.72, 0, 1.3, 0.13, 1.31, 0.17, 1.4, 0.13, 1.5, 0.06, 1.53, 0, 1.53], [-1.3, 0, 1.2, 0.12, 1.24, 0.15, 1.38, 0.1, 1.5, 0.05, 1.54, 0, 1.54], [-2.6, 0, 1.0, 0.03, 1.02, 0.035, 1.1, 0.03, 1.2, 0.015, 1.24, 0, 1.24]], second));
        m.add(bar([0.24, 0.15, 0.03], [0, 1.335, -0.72], '#050608', STUFF.carbon));
        // Side pods, their mouths, and the floor with its lights.
        both(m, hull([
          [0.72, 0, 0.42, 0.2, 0.42, 0.28, 0.58, 0.25, 0.82, 0.1, 0.87, 0, 0.87],
          [0.1, 0, 0.36, 0.3, 0.36, 0.42, 0.58, 0.33, 0.86, 0.14, 0.93, 0, 0.93],
          [-1, 0, 0.34, 0.27, 0.34, 0.37, 0.52, 0.22, 0.74, 0.08, 0.8, 0, 0.8],
          [-2.25, 0, 0.34, 0.08, 0.34, 0.11, 0.4, 0.06, 0.48, 0.03, 0.5, 0, 0.5],
        ], main, { at: 0.88 }));
        both(m, bar([0.42, 0.32, 0.04], [0.88, 0.48, 0.715], '#050608', STUFF.carbon));
        both(m, blade([[0.62, 0.92, 0.95, 0.62, 0.92, 0.45, 0.03], [1.1, 0.95, 0.85, 1.12, 0.95, 0.35, 0.03], [1.3, 0.72, 0.7, 1.32, 0.72, 0.2, 0.03], [1.32, 0.34, 0.6, 1.34, 0.34, 0.05, 0.03]], dark, STUFF.carbon, 3));
        m.add(plate(mirrored([[0.3, 1.15], [0.95, 0.95], [1.28, 0.3], [1.28, -2.1], [0.85, -2.75]]), 0.3, 0.05, dark));
        both(m, bar([0.03, 0.045, 1.9], [1.29, 0.28, -0.85], glow, STUFF.light));
        // The front wing: a swept plane, two flaps, and end plates that curl up and back.
        m.add(span([[0, 0.34, 3.92, 0, 0.36, 3.42, 0.05], [0.7, 0.33, 3.84, 0.7, 0.35, 3.34, 0.05], [1.35, 0.3, 3.6, 1.35, 0.33, 3.12, 0.04], [1.66, 0.3, 3.4, 1.66, 0.33, 2.98, 0.03]], dark));
        for (const [y, z, x] of [[0.43, 3.4, 0.26], [0.53, 3.18, 0.34]]) both(m, blade([[x, y, z, x, y + 0.05, z - 0.24, 0.03], [1.0, y, z - 0.1, 1.0, y + 0.07, z - 0.34, 0.03], [1.62, y + 0.05, z - 0.32, 1.62, y + 0.14, z - 0.56, 0.025]], y < 0.5 ? main : accent, y < 0.5 ? STUFF.metal : STUFF.carbon));
        both(m, blade([[1.55, 0.25, 3.62, 1.55, 0.25, 2.82, 0.04], [1.7, 0.42, 3.55, 1.7, 0.44, 2.66, 0.04], [1.74, 0.7, 3.3, 1.73, 0.74, 2.5, 0.035], [1.66, 1.0, 2.86, 1.64, 1.02, 2.4, 0.025]], second, STUFF.carbon, 3));
        // Where front wheels would be: narrow floats on wishbones, each with a tall blade.
        both(m, hull([[2.75, 0, 0.36, 0.02, 0.36, 0.03, 0.4, 0.02, 0.43, 0.01, 0.44, 0, 0.44], [2.2, 0, 0.3, 0.1, 0.3, 0.15, 0.44, 0.1, 0.6, 0.04, 0.64, 0, 0.64], [1.6, 0, 0.3, 0.1, 0.3, 0.15, 0.46, 0.1, 0.64, 0.04, 0.68, 0, 0.68], [0.95, 0, 0.36, 0.02, 0.36, 0.03, 0.44, 0.02, 0.52, 0.01, 0.54, 0, 0.54]], second, { at: 1.36 }));
        both(m, blade([[1.36, 0.58, 2.3, 1.36, 0.6, 1.3, 0.05], [1.42, 0.95, 2.02, 1.42, 1.0, 1.18, 0.04], [1.5, 1.4, 1.62, 1.5, 1.42, 1.1, 0.02]], main, STUFF.metal, 3));
        for (const [a, b] of [[[0.3, 0.68, 2.3], [1.28, 0.52, 2.05]], [[0.36, 0.72, 1.62], [1.28, 0.54, 1.85]], [[0.3, 0.42, 2.2], [1.28, 0.38, 2.0]], [[0.36, 0.4, 1.55], [1.28, 0.38, 1.8]]]) both(m, rod([a, b], 0.026, steel));
        // The rear floats, their plates, and the wing between.
        both(m, hull([[-1.15, 0, 0.34, 0.05, 0.34, 0.08, 0.42, 0.05, 0.5, 0.02, 0.52, 0, 0.52], [-1.7, 0, 0.28, 0.16, 0.28, 0.24, 0.5, 0.17, 0.76, 0.07, 0.82, 0, 0.82], [-2.5, 0, 0.28, 0.17, 0.28, 0.25, 0.52, 0.18, 0.82, 0.08, 0.88, 0, 0.88], [-3.1, 0, 0.36, 0.1, 0.36, 0.15, 0.54, 0.1, 0.76, 0.04, 0.8, 0, 0.8]], second, { at: 1.44 }));
        both(m, blade([[1.44, 0.78, -1.7, 1.44, 0.8, -3.0, 0.07], [1.5, 1.2, -2.05, 1.5, 1.24, -3.14, 0.055], [1.58, 1.72, -2.5, 1.58, 1.76, -3.3, 0.03]], main, STUFF.metal, 3));
        both(m, blade([[1.2, 0.74, -2.0, 1.2, 0.76, -2.9, 0.05], [1.12, 1.12, -2.35, 1.12, 1.16, -3.05, 0.03]], dark));
        for (const [a, b] of [[[0.36, 0.86, -1.9], [1.3, 0.66, -2.1]], [[0.28, 0.82, -2.6], [1.3, 0.66, -2.5]], [[0.36, 0.46, -1.9], [1.3, 0.42, -2.1]], [[0.26, 0.5, -2.6], [1.3, 0.42, -2.5]]]) both(m, rod([a, b], 0.032, steel));
        m.add(span([[0, 1.4, -2.72, 0, 1.48, -3.12, 0.05], [0.8, 1.4, -2.7, 0.8, 1.48, -3.1, 0.05], [1.53, 1.46, -2.7, 1.53, 1.54, -3.1, 0.04]], dark));
        m.add(span([[0, 1.55, -3.02, 0, 1.68, -3.24, 0.035], [1.55, 1.6, -3.0, 1.55, 1.73, -3.22, 0.03]], accent));
        m.add(bar([2.7, 0.035, 0.03], [0, 1.5, -3.13], glow, STUFF.light));
        both(m, rod([[0.1, 1.05, -2.7], [0.16, 1.42, -2.9]], 0.03, steel));
        both(m, bar([0.05, 0.3, 0.03], [1.44, 0.44, -3.1], '#ff2a1e', STUFF.light));
        nozzle(m, 0, 0.72, -3.1, 0.25, steel, dark);
        both(m, (() => { const n = S.mesh(); nozzle(n, 0.62, 0.52, -2.5, 0.15, steel, dark); return n; })());
        return { jets: [[0, 0.72, -3.1, 0.25], [0.62, 0.52, -2.5, 0.14], [-0.62, 0.52, -2.5, 0.14]], lifts: [[1.36, 0.28, 1.85, 0.8], [1.44, 0.25, -2.2, 1.15]] };
      },

      halcyon(m, { main, second, accent, dark, glow }) {
        const steel = '#c3c8d2';
        m.add(hull([
          [3.86, 0, 0.4, 0.4, 0.4, 0.46, 0.435, 0.41, 0.475, 0.2, 0.49, 0, 0.49],
          [3.45, 0, 0.35, 0.4, 0.35, 0.47, 0.44, 0.4, 0.545, 0.2, 0.57, 0, 0.575],
          [2.4, 0, 0.33, 0.42, 0.33, 0.51, 0.47, 0.42, 0.65, 0.2, 0.69, 0, 0.7],
          [1.55, 0, 0.32, 0.58, 0.32, 0.71, 0.5, 0.56, 0.74, 0.25, 0.8, 0, 0.81],
          [0.95, 0, 0.32, 0.6, 0.32, 0.72, 0.52, 0.55, 0.83, 0.27, 0.9, 0, 0.91],
          [0.2, 0, 0.32, 0.48, 0.32, 0.58, 0.54, 0.51, 0.9, 0.3, 0.98, 0, 0.99],
          [-0.8, 0, 0.32, 0.45, 0.32, 0.55, 0.56, 0.49, 0.97, 0.28, 1.04, 0, 1.05],
          [-1.35, 0, 0.34, 0.42, 0.34, 0.5, 0.56, 0.42, 0.8, 0.2, 0.86, 0, 0.86],
          [-2.65, 0, 0.42, 0.28, 0.42, 0.34, 0.55, 0.26, 0.68, 0.12, 0.72, 0, 0.72],
        ], main, { crease: 26 }));
        // The mouth in the nose.
        m.add(bar([0.7, 0.035, 0.03], [0, 0.418, 3.85], '#050608', STUFF.carbon));
        // The cockpit: a padded rim, and somebody in it.
        const rim = Array.from({ length: 25 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2;
          const z = -0.2 + Math.cos(a) * 0.66;
          return [Math.sin(a) * 0.33, 1.0 - z * 0.045 + 0.012, z];
        });
        m.add(rod(rim, 0.045, dark, STUFF.carbon));
        m.add(hull([[-0.75, 0, 0.9, 0.18, 0.9, 0.24, 1.0, 0.17, 1.12, 0.08, 1.14, 0, 1.14], [-0.5, 0, 0.9, 0.24, 0.9, 0.31, 1.02, 0.24, 1.2, 0.1, 1.24, 0, 1.24], [-0.22, 0, 0.9, 0.2, 0.9, 0.26, 0.98, 0.18, 1.08, 0.08, 1.1, 0, 1.1]], '#e6e1d4'));
        both(m, rod([[0.27, 1.1, -0.45], [0.3, 1.04, -0.1], [0.12, 1.06, 0.14]], 0.055, '#e6e1d4', STUFF.paint));
        m.add(rod([[-0.13, 1.08, 0.17], [0, 1.11, 0.19], [0.13, 1.08, 0.17]], 0.022, dark, STUFF.carbon));
        const helmet = S.sphere(0.165, { segments: 14, rings: 10, colour: second });
        helmet.paint((x, y, z) => (y > 0.16 && y < 0.24 && z > 0.04 ? '#0a0b10' : y > 0.24 ? main : '#e6e1d4'));
        m.add(wearing(helmet, STUFF.metal), { at: [0, 1.22, -0.45] });
        m.add(wearing(S.foil([-0.34, -0.22, 0, 0.22, 0.34].map((x) => { const z = 0.5 - x * x * 2.4; return { from: [x, 0.96, z], to: [x * 0.86, 1.17 - x * x * 0.7, z - 0.13], thick: 0.014 }; }), { colour: '#33415a' }), STUFF.glass));
        both(m, rod([[0.42, 1.0, 0.36], [0.6, 1.12, 0.33]], 0.014, steel));
        both(m, wearing(S.lathe([[0.02, 0], [0.075, 0.08], [0.08, 0.14], [0, 0.15]], { sides: 10, colour: steel }), STUFF.metal).transform({ at: [0.61, 1.12, 0.38], rot: BACKWARDS }));
        // The engine, out in the air: two banks of trumpets and two long pipes.
        m.add(bar([0.46, 0.3, 1.05], [0, 0.76, -1.78], '#3a3f4a', STUFF.metal));
        both(m, bar([0.17, 0.24, 1.0], [0.2, 0.98, -1.78], '#7c828e', STUFF.metal, [0, 0, -0.42]));
        for (let i = 0; i < 4; i++) {
          both(m, wearing(S.lathe([[0.042, 0], [0.04, 0.1], [0.05, 0.17], [0.078, 0.21], [0.06, 0.21], [0.03, 0.1]], { sides: 10, colour: steel }), STUFF.metal).transform({ at: [0.11, 1.13, -1.42 - i * 0.24], rot: [0, 0, -0.2] }));
          both(m, rod([[0.3, 0.98, -1.42 - i * 0.24], [0.42, 0.9, -1.5 - i * 0.22], [0.42, 0.86, -1.72 - i * 0.2]], 0.032, '#8a6f58', STUFF.metal, 6));
        }
        both(m, rod([[0.42, 0.86, -1.6], [0.42, 0.88, -2.3], [0.38, 0.98, -2.9], [0.36, 1.03, -3.15]], (t) => 0.05 + t * 0.055, steel, STUFF.metal, 12));
        m.add(rod([[-0.3, 1.02, -1.18], [-0.24, 1.42, -1.2], [0, 1.52, -1.2], [0.24, 1.42, -1.2], [0.3, 1.02, -1.18]], 0.028, steel));
        // Four floats, hooked like a claw, on white wings and thin rods.
        const claw = (rows, lip) => {
          both(m, sweep(rows, main));
          both(m, sweep([[...rows[0].slice(0, 2), rows[0][2] + 0.05, rows[0][3] * 1.03, rows[0][4] * 1.06], [...rows[0].slice(0, 2), rows[0][2] - 0.09, rows[0][3] * 1.05, rows[0][4] * 1.12]], accent, { steps: 1 }));
          both(m, bar([rows[0][3] * 0.78, rows[0][4] * 0.5, 0.03], [rows[0][0], rows[0][1] - rows[0][4] * 0.25, rows[0][2] + 0.045], '#050608', STUFF.carbon));
          both(m, blade(lip, dark));
        };
        claw([[1.0, 0.42, 2.62, 0.34, 0.16], [1.14, 0.43, 2.28, 0.36, 0.22], [1.3, 0.47, 1.8, 0.3, 0.27], [1.34, 0.56, 1.36, 0.22, 0.26], [1.24, 0.74, 1.02, 0.12, 0.2]], [[1.24, 0.7, 1.24, 1.24, 0.74, 0.98, 0.04], [1.17, 1.12, 0.98, 1.17, 1.16, 0.72, 0.02]]);
        claw([[1.0, 0.44, -0.55, 0.6, 0.2], [1.17, 0.46, -1.0, 0.58, 0.28], [1.38, 0.52, -1.65, 0.46, 0.36], [1.42, 0.66, -2.25, 0.32, 0.34], [1.28, 0.9, -2.75, 0.18, 0.26]], [[1.3, 0.84, -2.4, 1.3, 0.92, -2.88, 0.05], [1.14, 1.4, -2.78, 1.14, 1.46, -3.12, 0.025]]);
        both(m, blade([[0.5, 0.56, 2.1, 0.5, 0.56, 1.7, 0.09], [1.16, 0.48, 2.0, 1.16, 0.48, 1.72, 0.06]], '#e4e6ea', STUFF.metal));
        both(m, blade([[0.4, 0.6, -1.55, 0.4, 0.6, -2.0, 0.1], [1.22, 0.52, -1.5, 1.22, 0.52, -1.9, 0.07]], '#e4e6ea', STUFF.metal));
        for (const [a, b] of [[[0.5, 0.42, 2.35], [1.14, 0.38, 1.95]], [[0.6, 0.42, 1.5], [1.18, 0.38, 1.75]], [[0.3, 0.68, -2.5], [1.28, 0.7, -2.2]], [[0.3, 0.46, -2.5], [1.24, 0.42, -1.85]], [[0.46, 0.44, -1.2], [1.1, 0.4, -1.6]]]) both(m, rod([a, b], 0.024, steel));
        both(m, rod([[1.46, 0.41, -1.05], [1.61, 0.46, -1.65], [1.592, 0.55, -2.15]], 0.018, glow, STUFF.light, 6));
        m.add(bar([0.34, 0.05, 0.03], [0, 0.6, -2.67], '#ff2a1e', STUFF.light));
        nozzle(m, 0, 0.5, -2.86, 0.17, steel, dark);
        both(m, wearing(S.cylinder(0.088, 0.088, 0.01, { sides: 10, colour: '#ffffff' }), STUFF.flame).transform({ at: [0.36, 1.028, -3.13], rot: BACKWARDS }));
        return { jets: [[0, 0.5, -2.86, 0.2], [0.36, 1.03, -3.14, 0.12], [-0.36, 1.03, -3.14, 0.12]], lifts: [[1.24, 0.26, 1.85, 0.85], [1.32, 0.26, -1.75, 1.2]] };
      },

      castor(m, { main, second, accent, dark, glow }) {
        const steel = '#cfd4de';
        m.add(hull([
          [4.05, 0, 0.52, 0.09, 0.52, 0.12, 0.56, 0.09, 0.605, 0.04, 0.615, 0, 0.615],
          [3.2, 0, 0.51, 0.14, 0.51, 0.19, 0.6, 0.14, 0.72, 0.06, 0.75, 0, 0.75],
          [2.2, 0, 0.5, 0.2, 0.5, 0.27, 0.66, 0.2, 0.87, 0.09, 0.92, 0, 0.92],
          [1.2, 0, 0.45, 0.27, 0.45, 0.37, 0.68, 0.29, 0.98, 0.13, 1.05, 0, 1.05],
          [0.2, 0, 0.4, 0.33, 0.4, 0.45, 0.66, 0.38, 1.03, 0.2, 1.16, 0, 1.18],
          [-0.9, 0, 0.4, 0.33, 0.4, 0.44, 0.7, 0.32, 1.13, 0.12, 1.36, 0, 1.38],
          [-2, 0, 0.5, 0.24, 0.5, 0.3, 0.74, 0.18, 1.1, 0.06, 1.3, 0, 1.31],
          [-3.35, 0, 0.74, 0.06, 0.74, 0.08, 0.84, 0.05, 0.98, 0.02, 1.08, 0, 1.08],
        ], main));
        m.add(hull([
          [1.25, 0, 0.96, 0.05, 0.96, 0.06, 0.98, 0.04, 1.01, 0.02, 1.02, 0, 1.02],
          [0.8, 0, 0.95, 0.2, 0.97, 0.24, 1.04, 0.16, 1.17, 0.07, 1.22, 0, 1.22],
          [0.1, 0, 0.98, 0.28, 1.0, 0.32, 1.1, 0.22, 1.32, 0.1, 1.4, 0, 1.41],
          [-0.6, 0, 1.1, 0.24, 1.12, 0.27, 1.19, 0.19, 1.37, 0.09, 1.44, 0, 1.45],
          [-1.35, 0, 1.2, 0.05, 1.22, 0.06, 1.26, 0.04, 1.32, 0.02, 1.35, 0, 1.35],
        ], '#141b2a', { stuff: STUFF.glass, crease: 24 }));
        both(m, rod([[0.05, 1.03, 1.2], [0.24, 1.06, 0.78], [0.32, 1.12, 0.1], [0.27, 1.21, -0.6], [0.06, 1.28, -1.3]], 0.02, steel));
        // The nose wing hangs below on two pylons.
        both(m, blade([[0.12, 0.56, 3.7, 0.12, 0.56, 3.1, 0.05], [0.2, 0.32, 3.72, 0.2, 0.32, 3.22, 0.05]], main, STUFF.paint));
        m.add(span([[0, 0.3, 4.02, 0, 0.32, 3.56, 0.05], [0.6, 0.3, 3.98, 0.6, 0.32, 3.5, 0.05], [1.3, 0.32, 3.62, 1.3, 0.35, 3.2, 0.04], [1.62, 0.36, 3.36, 1.62, 0.4, 3.02, 0.03]], second, STUFF.metal));
        for (const [y, z] of [[0.41, 3.52], [0.51, 3.32]]) both(m, blade([[0.3, y, z, 0.3, y + 0.05, z - 0.22, 0.028], [1.0, y + 0.01, z - 0.14, 1.0, y + 0.08, z - 0.38, 0.028], [1.6, y + 0.06, z - 0.4, 1.6, y + 0.14, z - 0.62, 0.022]], main, STUFF.paint));
        both(m, blade([[1.6, 0.26, 3.56, 1.6, 0.28, 2.8, 0.035], [1.68, 0.5, 3.4, 1.68, 0.54, 2.66, 0.035], [1.64, 0.82, 3.02, 1.64, 0.86, 2.56, 0.02]], main, STUFF.paint, 3));
        // The barrels: a chrome mouth, red skin with ribs, and a ring of fire behind a chrome collar.
        const barrel = S.mesh();
        const at = { at: [1.1, 0.8, 0.95], rot: BACKWARDS };
        const turned = (profile, colour, stuff, crease = 24) => barrel.add(solid(S.lathe(profile, { sides: 26, colour }), stuff, crease), at);
        turned([[0.27, 0.35], [0.33, 0.02], [0.37, -0.03], [0.42, 0.02], [0.45, 0.16]], steel, STUFF.metal);
        turned([[0.45, 0.16], [0.51, 0.55], [0.53, 1.1], [0.53, 1.9], [0.5, 2.4], [0.46, 2.7]], main, STUFF.paint);
        turned([[0.46, 2.7], [0.5, 2.71], [0.51, 2.8], [0.47, 2.84]], steel, STUFF.metal);
        turned([[0.45, 2.84], [0.45, 2.98]], '#ffffff', STUFF.flame);
        turned([[0.47, 2.98], [0.505, 3.0], [0.5, 3.12], [0.45, 3.2]], steel, STUFF.metal);
        turned([[0.44, 3.2], [0.4, 3.56], [0.36, 3.58], [0.34, 3.2]], '#5a6070', STUFF.metal);
        barrel.add(wearing(S.cylinder(0.345, 0.345, 0.02, { sides: 20, colour: '#ffffff' }), STUFF.flame), { at: [1.1, 0.8, -2.28], rot: BACKWARDS });
        barrel.add(solid(S.lathe([[0.15, 0], [0.12, 0.25], [0, 0.5]], { sides: 12, colour: dark }), STUFF.metal), { at: [1.1, 0.8, -2.28], rot: BACKWARDS });
        // Inside the mouth: blades of a fan.
        barrel.add(wearing(S.cylinder(0.29, 0.29, 0.02, { sides: 20, colour: '#08090d' }), STUFF.carbon), { at: [1.1, 0.8, 0.62], rot: [Math.PI / 2, 0, 0] });
        for (let i = 0; i < 9; i++) barrel.add(bar([0.05, 0.24, 0.02], [0, 0.04, 0], steel, STUFF.metal, [0, 0.6, 0]), { at: [1.1, 0.8, 0.66], rot: [0, 0, (i / 9) * Math.PI * 2] });
        barrel.add(solid(S.lathe([[0.09, 0], [0.06, 0.1], [0, 0.17]], { sides: 10, colour: steel }), STUFF.metal), { at: [1.1, 0.8, 0.64], rot: [Math.PI / 2, 0, 0] });
        for (const d of [0.75, 1.3, 1.9]) barrel.add(wearing(S.torus(0.525, 0.022, { sides: 6, rings: 28, colour: accent }), STUFF.metal), { at: [1.1, 0.8, 0.95 - d], rot: BACKWARDS });
        for (let i = 0; i < 5; i++) barrel.add(blade([[1.1 + Math.cos(0.5 + i * 0.28) * 0.51, 0.8 + Math.sin(0.5 + i * 0.28) * 0.51, -0.6, 1.1 + Math.cos(0.5 + i * 0.28) * 0.51, 0.8 + Math.sin(0.5 + i * 0.28) * 0.51, -1.35, 0.03], [1.1 + Math.cos(0.62 + i * 0.28) * 0.58, 0.8 + Math.sin(0.62 + i * 0.28) * 0.58, -0.75, 1.1 + Math.cos(0.62 + i * 0.28) * 0.58, 0.8 + Math.sin(0.62 + i * 0.28) * 0.58, -1.3, 0.012]], accent));
        barrel.add(blade([[1.1, 0.34, -0.2, 1.1, 0.34, -2.1, 0.12], [1.1, 0.24, -0.4, 1.1, 0.24, -1.9, 0.08]], dark));
        both(m, barrel);
        both(m, blade([[0.36, 0.86, 0.25, 0.36, 0.88, -0.75, 0.12], [0.64, 0.86, 0.1, 0.64, 0.88, -0.7, 0.09]], second, STUFF.metal));
        both(m, blade([[0.3, 0.8, -1.35, 0.3, 0.82, -2.1, 0.1], [0.62, 0.8, -1.4, 0.62, 0.82, -2.05, 0.08]], second, STUFF.metal));
        both(m, rod([[0.4, 0.55, 0.0], [0.66, 0.6, -0.2]], 0.03, steel));
        // A tail like a bird's: one fin and a plane on top of it.
        m.add(blade([[0, 1.18, -1.9, 0, 1.0, -3.3, 0.07], [0, 1.6, -2.7, 0, 1.6, -3.45, 0.05], [0, 1.84, -3.0, 0, 1.86, -3.56, 0.03]], main, STUFF.paint));
        m.add(span([[0, 1.84, -2.86, 0, 1.87, -3.5, 0.045], [0.45, 1.86, -3.06, 0.45, 1.89, -3.5, 0.035], [0.86, 1.8, -3.3, 0.86, 1.82, -3.56, 0.02]], second, STUFF.metal));
        both(m, blade([[0.08, 0.86, -2.6, 0.08, 0.84, -3.35, 0.04], [0.42, 0.52, -2.95, 0.42, 0.5, -3.5, 0.02]], main, STUFF.paint));
        m.add(bar([1.5, 0.025, 0.025], [0, 1.865, -3.52], glow, STUFF.light));
        m.add(bar([0.05, 0.2, 0.03], [0, 0.86, -3.36], '#ff2a1e', STUFF.light));
        return { jets: [[1.1, 0.8, -2.62, 0.36], [-1.1, 0.8, -2.62, 0.36]], lifts: [[1.5, 0.25, 3.1, 0.6], [1.1, 0.22, -1.2, 1.35]] };
      },

      lamprey(m, { main, second, accent, dark, glow }) {
        const steel = '#8b93a3';
        m.add(hull([
          [3.72, 0, 0.5, 0.2, 0.5, 0.3, 0.6, 0.25, 0.71, 0.12, 0.75, 0, 0.75],
          [3.35, 0, 0.38, 0.38, 0.38, 0.52, 0.57, 0.42, 0.79, 0.2, 0.86, 0, 0.86],
          [2.2, 0, 0.33, 0.48, 0.33, 0.68, 0.61, 0.54, 0.92, 0.26, 1.01, 0, 1.02],
          [1, 0, 0.32, 0.5, 0.32, 0.74, 0.66, 0.58, 1.01, 0.28, 1.12, 0, 1.13],
          [-0.3, 0, 0.32, 0.52, 0.32, 0.8, 0.7, 0.63, 1.07, 0.32, 1.2, 0, 1.21],
          [-1.5, 0, 0.34, 0.54, 0.34, 0.82, 0.73, 0.62, 1.12, 0.31, 1.27, 0, 1.28],
          [-2.5, 0, 0.4, 0.48, 0.4, 0.7, 0.75, 0.5, 1.07, 0.25, 1.19, 0, 1.2],
          [-3, 0, 0.5, 0.38, 0.5, 0.52, 0.75, 0.36, 0.97, 0.17, 1.05, 0, 1.05],
        ], main, { crease: 27, steps: 6 }));
        // The mouth: a dark mask under the nose with ribs in it.
        m.add(hull([[3.74, 0, 0.44, 0.24, 0.44, 0.36, 0.53, 0.29, 0.6, 0.14, 0.61, 0, 0.61], [3.45, 0, 0.32, 0.42, 0.32, 0.55, 0.5, 0.47, 0.61, 0.22, 0.62, 0, 0.62], [2.5, 0, 0.29, 0.5, 0.29, 0.66, 0.47, 0.56, 0.58, 0.26, 0.59, 0, 0.59]], dark, { stuff: STUFF.carbon }));
        both(m, blade([[0.02, 0.44, 3.79, 0.02, 0.46, 3.6, 0.015], [0.3, 0.46, 3.72, 0.3, 0.48, 3.5, 0.015], [0.5, 0.5, 3.5, 0.5, 0.52, 3.3, 0.012]], glow, STUFF.light));
        m.add(span([[0, 0.29, 3.95, 0, 0.3, 3.45, 0.04], [0.6, 0.29, 3.76, 0.6, 0.3, 3.2, 0.04], [0.96, 0.33, 3.3, 0.96, 0.36, 2.85, 0.02]], second));
        // Glass, all the way down the back.
        m.add(hull([
          [0.75, 0, 1.05, 0.05, 1.06, 0.06, 1.08, 0.04, 1.11, 0.02, 1.12, 0, 1.12],
          [0.2, 0, 1.06, 0.27, 1.08, 0.31, 1.15, 0.21, 1.29, 0.1, 1.34, 0, 1.35],
          [-0.7, 0, 1.1, 0.37, 1.14, 0.41, 1.24, 0.28, 1.47, 0.13, 1.55, 0, 1.56],
          [-1.5, 0, 1.15, 0.35, 1.18, 0.39, 1.28, 0.27, 1.5, 0.13, 1.58, 0, 1.59],
          [-2.35, 0, 1.1, 0.2, 1.12, 0.23, 1.2, 0.16, 1.36, 0.08, 1.42, 0, 1.42],
        ], '#20263a', { stuff: STUFF.glass, crease: 22 }));
        both(m, rod(between([[0.06, 1.12, 0.72], [0.31, 1.15, 0.2], [0.41, 1.25, -0.7], [0.39, 1.29, -1.5], [0.24, 1.22, -2.3]], 4), 0.02, glow, STUFF.light));
        // Its eyes: a disc of light in each flank, and a line that runs back from it to the gills.
        const disc = S.mesh();
        for (const [r, k, c, stuff] of [[0.23, 0.05, dark, STUFF.carbon], [0.19, 0.065, glow, STUFF.light], [0.15, 0.075, dark, STUFF.carbon], [0.105, 0.085, glow, STUFF.light], [0.06, 0.095, dark, STUFF.carbon]]) disc.add(wearing(S.cylinder(r, r, k, { sides: 20, colour: c }), stuff));
        both(m, disc.transform({ at: [0.7, 0.64, 1.25], rot: [0, 0, -Math.PI / 2 + 0.06] }));
        both(m, rod([[0.79, 0.7, 0.9], [0.82, 0.72, 0.2], [0.85, 0.75, -0.5]], 0.016, glow, STUFF.light));
        for (let i = 0; i < 5; i++) {
          const z = -0.35 - i * 0.24;
          both(m, blade([[0.6, 1.03, z - 0.14, 0.66, 1.04, z - 0.36, 0.04], [0.86, 0.76, z, 0.93, 0.77, z - 0.24, 0.05], [0.72, 0.46, z + 0.08, 0.78, 0.46, z - 0.14, 0.03]], dark, STUFF.carbon, 2));
        }
        // Skids along both sides, on webs.
        both(m, hull([[2.15, 0, 0.36, 0.02, 0.36, 0.03, 0.39, 0.02, 0.42, 0.01, 0.43, 0, 0.43], [1.3, 0, 0.29, 0.1, 0.29, 0.16, 0.4, 0.1, 0.52, 0.04, 0.55, 0, 0.55], [-0.8, 0, 0.28, 0.13, 0.28, 0.2, 0.42, 0.13, 0.58, 0.05, 0.61, 0, 0.61], [-2.3, 0, 0.3, 0.13, 0.3, 0.2, 0.44, 0.13, 0.6, 0.05, 0.63, 0, 0.63], [-3, 0, 0.4, 0.05, 0.4, 0.07, 0.46, 0.05, 0.53, 0.02, 0.55, 0, 0.55]], second, { at: 1.26 }));
        both(m, blade([[0.6, 0.5, 1.3, 0.6, 0.52, 0.2, 0.08], [1.2, 0.42, 1.0, 1.2, 0.44, 0.1, 0.06]], dark));
        both(m, blade([[0.66, 0.56, -1.3, 0.66, 0.58, -2.4, 0.09], [1.2, 0.46, -1.35, 1.2, 0.48, -2.3, 0.07]], dark));
        both(m, blade([[1.28, 0.56, -1.5, 1.28, 0.58, -2.8, 0.05], [1.46, 0.86, -2.0, 1.46, 0.9, -3.05, 0.04], [1.5, 1.24, -2.6, 1.5, 1.26, -3.25, 0.02]], main, STUFF.paint, 3));
        // Armour round the tail, cut like slate.
        const slab = (a, b, c, d, thick) => solid(S.foil([{ from: a, to: b, thick }, { from: c, to: d, thick: thick * 0.45 }], { colour: steel, crease: 8 }), STUFF.metal, 8);
        both(m, slab([0.12, 1.24, -2.1], [0.1, 1.2, -3.2], [0.34, 1.62, -2.75], [0.3, 1.66, -3.5], 0.16));
        both(m, slab([0.44, 1.1, -2.0], [0.4, 1.06, -3.25], [0.86, 1.32, -2.7], [0.8, 1.3, -3.5], 0.16));
        both(m, slab([0.68, 0.84, -2.05], [0.56, 0.8, -3.2], [1.04, 0.84, -2.8], [0.96, 0.8, -3.45], 0.14));
        both(m, slab([0.52, 0.48, -2.2], [0.44, 0.52, -3.15], [0.8, 0.36, -2.8], [0.74, 0.36, -3.35], 0.1));
        both(m, bar([0.3, 0.035, 0.03], [0.56, 0.98, -3.04], '#ff2a1e', STUFF.light, [0, 0, 0.3]));
        nozzle(m, 0, 0.76, -3.36, 0.27, steel, dark);
        return { jets: [[0, 0.76, -3.36, 0.3]], lifts: [[1.26, 0.25, 0.9, 0.95], [1.26, 0.24, -1.9, 1.15]] };
      },
    };

    const tools = { S, STUFF, wearing, between, solid, hull, sweep, blade, span, plate, mirrored, rod, bar, both, nozzle, BACKWARDS };

    /** A whole car: its mesh, where the flames come out, and where the four lifters hang. */
    function car(livery) {
      const mesh = S.mesh();
      const { jets, lifts } = (bodies[livery.craft] || FS.MORE[livery.craft].body)(mesh, livery, tools);
      return { mesh, jets, lifts: lifts.flatMap(([x, y, z, size]) => [[x, y, z, size], [-x, y, z, size]]) };
    }

    /** One lifter, 1.3 m long before it is scaled, hanging from y = 0. */
    const lift = () => hull([[0.66, 0, -0.1, 0.02, -0.1, 0.03, -0.08, 0.02, -0.05, 0.01, -0.04, 0, -0.04], [0.4, 0, -0.17, 0.09, -0.16, 0.13, -0.1, 0.1, -0.01, 0.05, 0, 0, 0], [-0.4, 0, -0.17, 0.1, -0.16, 0.15, -0.1, 0.11, -0.01, 0.05, 0, 0, 0], [-0.66, 0, -0.12, 0.06, -0.12, 0.08, -0.08, 0.06, -0.03, 0.03, -0.02, 0, -0.02]], '#ffffff', { steps: 3 });

    // ================================================================ the decals
    /** A pen that draws in metres on the decal picture, on the top or on both sides. */
    function pens(g) {
      const top = (z, x) => [(z + BACK) * PX, (1.9 - x) * PX];
      const left = (z, y) => [(z + BACK) * PX, (0.4785 * 8 + y * 0.992) * PX];
      const right = (z, y) => [(z + BACK) * PX, (0.998 * 8 - y * 0.992) * PX];
      const trace = (to, points) => {
        g.beginPath();
        points.forEach(([a, b], i) => (i ? g.lineTo(...to(a, b)) : g.moveTo(...to(a, b))));
      };
      const kit = (places, turns, flip) => ({
        /** A filled shape: [[z, x or y], …]. */
        fill(colour, points) {
          g.fillStyle = colour;
          for (const to of places) {
            trace(to, points);
            g.closePath();
            g.fill();
          }
        },
        line(colour, width, points) {
          g.strokeStyle = colour;
          g.lineWidth = width * PX;
          for (const to of places) {
            trace(to, points);
            g.stroke();
          }
        },
        text(colour, words, z, at, size, font = "'Bebas Neue', Impact, sans-serif") {
          g.fillStyle = colour;
          g.font = `400 ${size * PX * 1.35}px ${font}`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          places.forEach((to, i) => {
            g.save();
            g.translate(...to(z, at));
            g.rotate(turns[i]);
            g.fillText(words, 0, size * PX * 0.09);
            g.restore();
          });
        },
        flip,
      });
      return { top: kit([top], [Math.PI / 2]), sides: kit([left, right], [Math.PI, 0]) };
    }
    const twice = (pen, colour, points) => {
      pen.fill(colour, points);
      pen.fill(colour, points.map(([z, x]) => [z, -x]));
    };
    const LINE = 'rgba(6, 8, 14, 0.62)';

    const coats = {
      razorbill({ top, sides }, { main, second, accent, number, word }) {
        // A dark arrow down the nose, broad at the glass, and the number on it.
        top.fill(second, [[3.0, 0], [2.3, 0.16], [1.5, 0.34], [0.6, 0.6], [-0.9, 0.62], [-1.5, 0.2], [-2.9, 0.05], [-2.9, -0.05], [-1.5, -0.2], [-0.9, -0.62], [0.6, -0.6], [1.5, -0.34], [2.3, -0.16]]);
        top.line(accent, 0.022, [[3.06, 0], [2.32, 0.2], [1.5, 0.38], [0.62, 0.64]]);
        top.line(accent, 0.022, [[3.06, 0], [2.32, -0.2], [1.5, -0.38], [0.62, -0.64]]);
        top.text(second, number, 3.22, 0, 0.17);
        top.text(accent, word, 1.42, 0, 0.17);
        top.text(main, number, -1.1, 0, 0.2);
        for (const x of [0.88, -0.88]) {
          top.fill(second, [[0.72, x + 0.42], [0.3, x + 0.42], [-0.5, x - 0.42], [-0.05, x - 0.42]]);
          top.fill(accent, [[0.22, x + 0.42], [0.12, x + 0.42], [-0.68, x - 0.42], [-0.58, x - 0.42]]);
          top.text(second, number, -0.95, x, 0.26);
          for (let i = 0; i < 6; i++) top.line(LINE, 0.022, [[-1.35 - i * 0.1, x + 0.14], [-1.42 - i * 0.1, x - 0.14]]);
        }
        for (const z of [2.45, 0.95, -1.75]) top.line(LINE, 0.012, [[z, -0.7], [z, 0.7]]);
        sides.fill(second, [[1.2, 0.3], [0.2, 0.3], [-0.4, 0.62], [-2.9, 0.62], [-2.9, 0.3]]);
        sides.fill(accent, [[0.2, 0.62], [-0.3, 0.62], [-1.2, 0.98], [-0.7, 0.98]]);
        sides.text(second, word, 1.55, 0.6, 0.13);
      },
      halcyon({ top, sides }, { main, second, accent, number, word }) {
        // One broad stripe from lip to cockpit, and the number in a square.
        top.fill(accent, [[3.9, 0.5], [3.5, 0.5], [3.1, 0.2], [0.42, 0.24], [0.42, -0.24], [3.1, -0.2], [3.5, -0.5], [3.9, -0.5]]);
        top.fill('#f4f2ea', [[2.85, 0.4], [1.98, 0.42], [1.98, -0.42], [2.85, -0.4]]);
        top.line(second, 0.03, [[2.8, 0.36], [2.03, 0.38], [2.03, -0.38], [2.8, -0.36], [2.8, 0.36]]);
        top.text(second, number, 2.4, 0, 0.6);
        top.text(second, word, 3.3, 0, 0.13);
        // The hole somebody sits in.
        top.fill('#07080c', Array.from({ length: 28 }, (_, i) => [-0.2 + Math.cos((i / 28) * 6.2832) * 0.66, Math.sin((i / 28) * 6.2832) * 0.33]));
        twice(top, second, [[1.6, 0.74], [1.2, 0.6], [0.2, 0.42], [-1.35, 0.4], [-1.35, 0.6], [0.2, 0.62], [1.0, 0.8]]);
        for (const z of [3.05, 1.62, 0.74]) top.line(LINE, 0.012, [[z, -0.8], [z, 0.8]]);
        for (const x of [0.33, -0.33]) for (let i = 0; i < 9; i++) top.fill('rgba(6, 8, 14, 0.6)', [[1.5 - i * 0.08, x + 0.012], [1.48 - i * 0.08, x + 0.012], [1.48 - i * 0.08, x - 0.012], [1.5 - i * 0.08, x - 0.012]]);
        for (const s of [1, -1]) top.line(accent, 0.05, [[-0.7, s * 1.18], [-1.3, s * 1.38], [-2.0, s * 1.5]]);
        sides.line(accent, 0.035, [[2.0, 0.6], [0.8, 0.66], [-1.3, 0.72]]);
        sides.text(accent, word, -0.35, 0.6, 0.13);
        sides.text('#f4f2ea', number, 0.55, 0.62, 0.22);
      },
      castor({ top, sides }, { main, second, accent, number, word }) {
        top.fill(second, [[2.7, 0.0], [1.5, 0.12], [1.25, 0.4], [1.0, 0.4], [1.2, 0.0], [1.0, -0.4], [1.25, -0.4], [1.5, -0.12]]);
        top.text(second, number, 2.05, 0, 0.2);
        top.fill(second, [[-1.45, 0.06], [-3.3, 0.02], [-3.3, -0.02], [-1.45, -0.06]]);
        // A white band with a black bar slung over each barrel.
        for (const s of [1, -1]) {
          top.fill(second, [[0.55, s * 1.75], [-0.35, s * 1.75], [0.05, s * 0.5], [0.8, s * 0.5]]);
          top.fill(accent, [[0.36, s * 1.75], [0.12, s * 1.75], [0.46, s * 0.5], [0.66, s * 0.5]]);
          top.text(second, number, -1.35, s * 1.12, 0.3);
          for (const z of [0.2, -0.35, -0.95, -1.5]) top.line(LINE, 0.014, [[z, s * 0.4], [z, s * 1.8]]);
        }
        sides.fill(second, [[0.55, 1.4], [-0.35, 1.4], [-0.6, 0.2], [0.3, 0.2]]);
        sides.fill(accent, [[0.36, 1.4], [0.12, 1.4], [-0.13, 0.2], [0.1, 0.2]]);
        sides.text(second, word, -1.15, 0.8, 0.26);
        sides.line(second, 0.03, [[3.5, 0.6], [1.6, 0.66]]);
        sides.fill(second, [[-2.9, 1.86], [-3.6, 1.86], [-3.4, 1.4], [-2.75, 1.4]]);
      },
      lamprey({ top, sides }, { main, second, accent, number, word }) {
        top.fill(second, [[3.8, 0.1], [2.6, 0.12], [1.0, 0.3], [0.7, 0.3], [0.7, -0.3], [1.0, -0.3], [2.6, -0.12], [3.8, -0.1]]);
        for (const s of [1, -1]) {
          top.fill(accent, [[2.0, s * 0.3], [1.72, s * 0.3], [1.5, s * 0.75], [1.78, s * 0.75]]);
          top.fill(accent, [[1.6, s * 0.3], [1.46, s * 0.3], [1.24, s * 0.75], [1.38, s * 0.75]]);
          top.line(accent, 0.02, [[3.3, s * 0.3], [2.1, s * 0.4]]);
          top.line(LINE, 0.014, [[3.3, s * 0.34], [2.0, s * 0.5], [0.6, s * 0.42], [-0.6, s * 0.52], [-2.6, s * 0.4]]);
        }
        top.text(accent, number, 2.15, 0, 0.17);
        top.text(accent, word, 1.05, 0, 0.13);
        for (const z of [2.75, 0.55, -2.45]) top.line(LINE, 0.014, [[z, -0.9], [z, 0.9]]);
        sides.fill(second, [[3.6, 0.3], [-3.2, 0.3], [-3.2, 0.62], [-0.2, 0.62], [0.6, 0.46], [2.4, 0.46]]);
        sides.text(second, number, 2.25, 0.72, 0.2);
        sides.fill(accent, [[0.5, 0.86], [0.1, 0.86], [-0.05, 1.0], [0.35, 1.0]]);
        sides.line(accent, 0.02, [[3.1, 0.62], [1.7, 0.62]]);
      },
    };

    /** The decal picture of a livery, as a canvas. */
    function decals(livery) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 8 * PX;
      const g = canvas.getContext('2d');
      g.lineJoin = 'round';
      (coats[livery.craft] || FS.MORE[livery.craft].coat)(pens(g), livery, { twice, LINE });
      return canvas;
    }

    return { car, lift, decals };
  }

  /** Who wears what in a race, by car: yours in the paint you picked, then every driver of race.js in their own car. */
  const grids = {};
  function grid(craft, coat = 0) {
    const key = `${craft} ${coat}`;
    if (grids[key]) return grids[key];
    const [me] = LIVERIES;
    // Numbers and names stay with the driver, also when they have to drive another car because you took theirs.
    const rivals = FS.DRIVERS.map((d) => {
      const own = coatsOf(d.craft)[0];
      return d.craft === craft ? { ...coatsOf(FS.SPARE)[0], number: own.number, word: own.word } : own;
    });
    return (grids[key] = [{ ...coatsOf(craft)[coat % 2], number: me.number, word: me.word }, ...rivals]);
  }

  Object.assign(FS, { LIVERIES, CRAFTS, DECALS, coatsOf, crafts, grid });
})();
