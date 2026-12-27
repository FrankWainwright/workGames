// Full Slew: what stands beside the road, over it and far off, built with the asset library. The cars are in craft.js.
//
//   const M = FullSlew.models(WorkGames.library);
//   M.portal(theme), M.truss(theme), M.rib(theme)          gates the road goes through: x across, y up, z along
//   M.tower(kind), M.saucer(theme), M.stand(theme), …      the town
//   M.dome(), M.wall(theme), M.cable(theme)                the moon base
//   M.rock(seed), M.wreck(theme)                           round the black hole
//
// Things that are stretched to size (towers) are 1 m high and 1 m across. What a face is made of goes in its UVs: see
// FullSlew.STUFF in paint.js.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  function models(L) {
    const S = L.shapes;
    const { STUFF, wearing } = FS;
    const box = (size, at, colour, stuff = STUFF.metal, rot) => wearing(S.box(size, { colour }), stuff).transform({ at, rot });
    /** A square beam from a to b, w thick. */
    const beam = (a, b, w, colour, stuff = STUFF.metal) => wearing(S.tube([a, b], w * 0.7, { sides: 4, colour }).crease(20), stuff);
    const join = (list) => list.reduce((m, p) => m.add(p), S.mesh());
    /** Points on a ring in the x–y plane. */
    const on = (r, a, z = 0, lift = 0) => [Math.cos(a) * r, Math.sin(a) * r + lift, z];

    // ================================================================ gates
    /** A heavy ring with a band of light inside: 27 m to the middle of it, and centred on y = 6. */
    function portal({ steel, steelB, rail, railB }, R = 27) {
      const m = S.mesh();
      const n = 20;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const big = i % 5 === 0;
        const long = ((2 * Math.PI * (R + 1.5)) / n) * (big ? 1 : 0.9);
        m.add(box([big ? 5.4 : 3, long, big ? 7.5 : 4.6], [0, -long / 2, 0], big ? steel : steelB), { at: on(R + (big ? 2 : 1.4), a, 0, 6), rot: [0, 0, a] });
        if (!big) m.add(box([0.5, long * 0.55, 5.2], [0, -long * 0.275, 0], i % 2 ? rail : railB, STUFF.light), { at: on(R + 3, a, 0, 6), rot: [0, 0, a] });
      }
      for (const z of [-1.7, 1.7]) m.add(wearing(S.torus(R - 0.35, 0.22, { sides: 4, rings: 40, colour: rail }), STUFF.light), { at: [0, 6, z + 0.22], rot: [-Math.PI / 2, 0, 0] });
      return m;
    }

    /** Forty metres of a six-sided cage of girders, lit from inside. */
    function truss({ steel, steelB, rail }, long = 40) {
      const m = S.mesh();
      const corners = Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return [Math.cos(a) * 29, Math.sin(a) * 21 + 7];
      });
      const at = (i, z) => [...corners[(i + 6) % 6], z];
      for (let i = 0; i < 6; i++) {
        m.add(beam(at(i, -long / 2), at(i, long / 2), 1.5, steel));
        // The floor of the cage is the road's own.
        for (const z of [-long / 2, 0]) m.add(beam(at(i, z), at(i + 1, z), z ? 1.9 : 1.1, z ? steel : steelB));
        if (i === 4) continue;
        m.add(beam(at(i, -long / 2), at(i + 1, 0), 0.8, steelB));
        m.add(beam(at(i + 1, 0), at(i, long / 2), 0.8, steelB));
      }
      for (const i of [0, 1, 2, 3]) {
        const [x, y] = corners[i];
        const k = 0.955;
        m.add(beam([x * k, (y - 7) * k + 7, -long * 0.34], [x * k, (y - 7) * k + 7, -long * 0.1], 0.32, rail, STUFF.light));
        m.add(beam([x * k, (y - 7) * k + 7, long * 0.16], [x * k, (y - 7) * k + 7, long * 0.4], 0.32, rail, STUFF.light));
      }
      return m;
    }

    /** What is left of a ring: three blades of an old station's hull, with lamps along their inner edge. */
    function rib({ steel, steelB, lamp, railB }, R = 31) {
      const m = S.mesh();
      const arcs = [[0.12, 1.28, 6.5], [1.5, 2.75, 5], [3.35, 4.1, 4]];
      arcs.forEach(([from, to, wide], k) => {
        const n = 9;
        const stations = Array.from({ length: n }, (_, i) => {
          const t = i / (n - 1);
          const a = from + (to - from) * t;
          const w = wide * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) ** 0.6;
          const lean = (t - 0.5) * 7;
          return { from: on(R, a, w + lean, 6), to: on(R + w * 0.35, a, -w + lean, 6), thick: 1.7 };
        });
        m.add(wearing(S.foil(stations, { colour: k % 2 ? steelB : steel, crease: 12 }), STUFF.metal));
        for (let i = 1; i < 7; i++) {
          const a = from + ((to - from) * i) / 7;
          m.add(box([0.5, 1.7, 0.7], [0, 0, 0], k === 1 ? railB : lamp, STUFF.light), { at: on(R - 1, a, (i / 7 - 0.5) * 7, 6), rot: [0, 0, a] });
        }
      });
      return m;
    }

    // ================================================================ posts along the edge
    /** The foot of a post is on the rail; it leans outwards and hooks back over the road. z is along. */
    function post(kind, { steel, steelB, rail, lamp }) {
      if (kind === 'bay') {
        return join([
          wearing(S.foil([{ from: [0, 0, 0.9], to: [0, 0, -0.9], thick: 0.5 }, { from: [1.6, 4, 0.7], to: [1.6, 4, -0.7], thick: 0.36 }, { from: [0.8, 8, 0.4], to: [0.8, 8, -0.4], thick: 0.25 }, { from: [-0.55, 9.6, 0.25], to: [-0.55, 9.6, -0.25], thick: 0.16 }], { colour: steel }), STUFF.metal),
          beam([-0.5, 9.4, 0], [0.6, 8.1, 0], 0.17, rail, STUFF.light),
        ]);
      }
      if (kind === 'farside') return join([box([0.9, 3.4, 1.8], [0.3, 0, 0], steelB), box([1.3, 0.5, 2.2], [0.3, 3.4, 0], steel), box([0.16, 1.9, 0.5], [-0.2, 0.9, 0], rail, STUFF.light)]);
      return join([
        wearing(S.foil([{ from: [0, 0, 1.4], to: [0, 0, -1.4], thick: 0.7 }, { from: [2.2, 5, 0.2], to: [2.2, 5, -1.9], thick: 0.4 }, { from: [3.4, 10, -1.6], to: [3.4, 10, -2.2], thick: 0.1 }], { colour: steelB }), STUFF.metal),
        beam([0.2, 1.2, 1.2], [1.9, 5, 0.1], 0.15, lamp, STUFF.light),
      ]);
    }

    // ================================================================ the town
    /** A tower 1 × 1 × 1, to be stretched. Its walls are windows; its corners and crown have lines of light. */
    function tower(kind) {
      const W = STUFF.windows;
      const wall = '#ffffff';
      const m = S.mesh();
      const slab = (w, d, y0, y1, x = 0, z = 0) => m.add(box([w, y1 - y0, d], [x, y0, z], wall, W));
      if (kind === 0) {
        slab(1, 1, 0, 0.62);
        slab(0.76, 0.76, 0.62, 0.84);
        slab(0.48, 0.48, 0.84, 0.95);
        slab(0.05, 0.05, 0.95, 1.1);
        for (const [y, w] of [[0.62, 1.02], [0.84, 0.78]]) m.add(box([w, 0.006, w], [0, y, 0], '#58dfff', STUFF.light));
      } else if (kind === 1) {
        // Two slabs of unequal height, a lit seam between.
        slab(0.44, 0.96, 0, 1, -0.27);
        slab(0.44, 0.8, 0, 0.82, 0.27);
        m.add(box([0.05, 0.8, 0.5], [0, 0, 0], '#ff9a3c', STUFF.light));
        for (const y of [0.3, 0.55]) slab(0.3, 0.3, y, y + 0.03);
      } else if (kind === 2) {
        // A needle that swells at two storeys.
        const ring = (r) => Array.from({ length: 8 }, (_, i) => [Math.sin(((i + 0.5) / 8) * Math.PI * 2) * r, Math.cos(((i + 0.5) / 8) * Math.PI * 2) * r]);
        const rows = [[0, 0.5], [0.3, 0.38], [0.55, 0.3], [0.72, 0.24], [0.86, 0.15], [1, 0.03]];
        m.add(wearing(S.loft(rows.map(([y, r]) => ring(r).map(([x, z]) => [x, y, z])), { colour: wall }).crease(20), W));
        for (const [y, r] of [[0.56, 0.46], [0.74, 0.36]]) {
          m.add(wearing(S.lathe([[r * 0.6, y - 0.012], [r, y], [r, y + 0.01], [r * 0.6, y + 0.02]], { sides: 16, colour: '#c8ccd6' }), STUFF.metal));
          m.add(wearing(S.lathe([[r * 1.01, y + 0.001], [r * 1.01, y + 0.009]], { sides: 16, colour: '#58dfff' }), STUFF.light));
        }
      } else {
        slab(0.9, 0.9, 0, 0.9);
        slab(1, 0.3, 0, 0.97);
        slab(0.3, 1, 0, 0.94);
        m.add(box([0.32, 0.9, 1.02], [0, 0.03, 0], '#1a1d26', STUFF.metal));
        m.add(box([0.03, 0.88, 1.06], [0, 0.04, 0], '#7be6ff', STUFF.light));
      }
      return m;
    }
    /** A floating deck, radius 1: a disc with a lit rim, a hub and a town on top. */
    function saucer({ steel, steelB, rail, lamp }) {
      const m = S.mesh();
      const turned = (rows, colour, stuff, y = 0) => m.add(wearing(S.lathe(rows, { sides: 36, colour }).crease(25), stuff), { at: [0, y, 0] });
      turned([[0, -0.34], [0.09, -0.3], [0.13, -0.12], [0.5, -0.07], [0.96, -0.02], [1, 0], [1, 0.03], [0.94, 0.045], [0, 0.05]], steelB, STUFF.metal);
      turned([[1.004, 0.004], [1.004, 0.022]], rail, STUFF.light);
      turned([[0.56, -0.074], [0.54, -0.078]], lamp, STUFF.light);
      turned([[0.62, 0.045], [0.62, 0.1], [0.58, 0.115], [0, 0.12]], steel, STUFF.windows);
      turned([[0.3, 0.12], [0.27, 0.26], [0.15, 0.36], [0.03, 0.5], [0, 0.62]], steel, STUFF.metal);
      return m;
    }
    /** Twenty-four metres of grandstand: x is away from the road, z along it. */
    function stand({ steel, steelB, rail, lamp }) {
      const m = S.mesh();
      const long = 24;
      // The seats, as one slope; the shader puts the people on it.
      const slope = (x0, y0, x1, y1) => {
        const q = S.mesh();
        const run = Math.hypot(x1 - x0, y1 - y0);
        const [nx, ny] = [-(y1 - y0) / run, (x1 - x0) / run];
        const ids = [[x0, y0, -long / 2, 0], [x0, y0, long / 2, 0], [x1, y1, long / 2, run], [x1, y1, -long / 2, run]].map(([x, y, z, v]) => q.vert(x, y, z, nx, ny, 0, STUFF.crowd, v, steel));
        return q.quad(...ids);
      };
      m.add(slope(1, 1.6, 11, 7)).add(slope(12, 9.5, 20, 15.5));
      m.add(box([1, 1.6, long], [0.5, 0, 0], steelB)).add(box([1, 2.6, long], [11.6, 7, 0], steelB));
      m.add(box([0.1, 0.5, long], [-0.06, 0.8, 0], rail, STUFF.light)).add(box([0.1, 0.35, long], [11.04, 8.4, 0], lamp, STUFF.light));
      m.add(box([22, 1.4, long], [11, -1.4, 0], steelB)).add(box([1.2, 25, long], [21, -1.4, 0], steel));
      // A roof that reaches out over them.
      m.add(wearing(S.foil([{ from: [2, 21.5, -long / 2], to: [22, 24, -long / 2], thick: 0.9 }, { from: [2, 21.5, long / 2], to: [22, 24, long / 2], thick: 0.9 }], { colour: steel }), STUFF.metal));
      m.add(box([0.3, 0.3, long], [2.2, 21, 0], lamp, STUFF.light));
      for (const z of [-long / 2 + 0.5]) m.add(beam([20, 0, z], [6, 21.6, z], 0.6, steelB));
      return m;
    }

    // ================================================================ the moon base
    /** Half a ball of radius 1 in triangles. Its UVs are where a point is in its triangle, for the seams. */
    function dome() {
      const ball = S.ico(1, { detail: 3 });
      const m = S.mesh();
      for (let i = 0; i < ball.idx.length; i += 3) {
        const p = [0, 1, 2].map((k) => ball.pos.slice(ball.idx[i + k] * 3, ball.idx[i + k] * 3 + 3).map((v, a) => (a === 1 ? v - 1 : v)));
        if (p[0][1] + p[1][1] + p[2][1] < -0.25) continue;
        const ids = p.map((v, k) => m.vert(...v, ...v, k === 0 ? 1 : 0, k === 1 ? 1 : 0, '#ffffff'));
        m.tri(...ids);
      }
      return m;
    }
    const skirt = ({ steel, steelB, lamp }) => join([wearing(S.lathe([[1.12, -0.4], [1.12, 0.05], [1.06, 0.085], [1, 0.09]], { sides: 30, colour: steelB }).crease(25), STUFF.metal), wearing(S.lathe([[1.123, 0.01], [1.123, 0.022]], { sides: 30, colour: lamp }), STUFF.light), wearing(S.lathe([[1.16, -0.4], [1.16, -0.03], [1.12, -0.02]], { sides: 30, colour: steel }).crease(25), STUFF.metal)]);
    /** Thirty metres of a great wall, its face at x = 0 and its bulk behind it (+x). */
    function wall({ steel, steelB, lampB }) {
      const long = 30;
      const m = S.mesh();
      const face = [[0, -60], [0, 9], [1.4, 11], [1.4, 15], [0.4, 16.4], [0.4, 27], [2, 29], [2, 33], [11, 33], [11, -60]];
      m.add(wearing(S.extrude(face, long - 0.5, { colour: steel }).crease(20), STUFF.metal));
      m.add(box([10, 90, 0.7], [6.8, -60, long / 2 - 0.2], steelB));
      m.add(box([0.12, 0.3, long * 0.5], [1.3, 12.8, 0], lampB, STUFF.light));
      m.add(box([0.6, 3.2, 3], [0.2, 20, -7], steelB)).add(box([0.7, 0.8, 0.8], [0.1, 20.9, -7], lampB, STUFF.light));
      return m;
    }
    /** A string of lamps slung across the road from x = −w to w, its ends at y = 0. */
    function cable({ lamp, steelB }, w = 30, sag = 10) {
      const m = S.mesh();
      const n = 26;
      const point = (t) => [t * w, (t * t - 1) * sag, Math.sin(t * 2) * 2];
      for (let i = 0; i < n; i++) {
        const [a, b] = [point((i / n) * 2 - 1), point(((i + 1) / n) * 2 - 1)];
        const mid = a.map((v, k) => v + (b[k] - v) * 0.82);
        m.add(wearing(S.tube([a, mid], 0.26, { sides: 6, colour: lamp }), STUFF.light));
        m.add(wearing(S.tube([mid, b], 0.46, { sides: 6, colour: steelB }), STUFF.metal));
      }
      return m;
    }
    /** A mast with dishes and a beacon. */
    const mast = ({ steel, steelB, rail }) => join([
      beam([-3, 0, -3], [0, 46, 0], 0.8, steel), beam([3, 0, -3], [0, 46, 0], 0.8, steel), beam([0, 0, 4], [0, 46, 0], 0.8, steel),
      ...[10, 20, 30].map((y) => wearing(S.torus(3.6 * (1 - y / 50), 0.35, { sides: 4, rings: 6, colour: steelB }), STUFF.metal).transform({ at: [0, y, 0] })),
      wearing(S.lathe([[0.4, 0], [4, 1], [6, 2.6], [5.8, 2.8], [3.8, 1.3], [0, 0.4]], { sides: 18, colour: steel }).crease(30), STUFF.metal).transform({ at: [1, 34, 2], rot: [1.2, 0.4, 0] }),
      box([0.9, 1.6, 0.9], [0, 46, 0], rail, STUFF.light),
    ]);

    // ================================================================ round the black hole
    const rock = (seed, detail = 2) => {
      const m = S.rock(1, { seed, rough: 0.75, squash: 0.85, cut: -1, detail, colour: '#5a6070' });
      const b = m.bounds();
      return wearing(m.transform({ at: [0, -(b.min[1] + b.max[1]) / 2, 0] }), STUFF.paint);
    };
    /** A torn-off piece of a station, 1 m long before it is stretched: spires on a broken keel. */
    function wreck({ steel, steelB, railB, lamp }, seed = 1) {
      const dice = L.rng(`wreck ${seed}`);
      const m = S.mesh();
      m.add(wearing(S.foil([{ from: [-0.5, -0.02, 0.12], to: [-0.46, -0.05, -0.1], thick: 0.07 }, { from: [0, 0, 0.2], to: [0, -0.02, -0.2], thick: 0.11 }, { from: [0.56, 0.05, 0.05], to: [0.6, 0.03, -0.13], thick: 0.04 }], { colour: steelB, crease: 12 }), STUFF.metal));
      for (let i = 0; i < 12; i++) {
        const [x, z] = [dice.range(-0.4, 0.42), dice.range(-0.12, 0.12)];
        const tall = dice.range(0.1, 0.52) * (1 - Math.abs(x) * 1.1);
        const w = dice.range(0.022, 0.06);
        m.add(box([w, tall, w * dice.range(0.8, 1.8)], [x, 0, z], dice.pick([steel, steelB]), STUFF.windows, [dice.range(-0.05, 0.05), 0, dice.range(-0.06, 0.06)]));
        if (i % 3 === 0) m.add(box([w * 0.8, dice.range(0.04, 0.12), w * 0.8], [x + 0.03, -0.12, z], steelB));
      }
      m.add(box([0.2, 0.012, 0.012], [0.08, 0.02, 0.215], railB, STUFF.light)).add(box([0.09, 0.05, 0.004], [-0.2, 0.05, 0.19], '#ff2a2a', STUFF.light)).add(box([0.3, 0.008, 0.01], [-0.05, -0.05, 0.17], lamp, STUFF.light));
      return m;
    }

    return { portal, truss, rib, post, tower, saucer, stand, dome, skirt, wall, cable, mast, rock, wreck, beam, box };
  }

  Object.assign(FS, { models });
})();
