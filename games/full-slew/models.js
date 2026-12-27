// Full Slew: the shapes, built with the asset library. Cars face +z and stand on their wheels at y = 0.
//
//   const M = FullSlew.models(WorkGames.library);
//   M.car(FullSlew.LIVERIES[0]), M.ball(), M.hoop(colours), M.fin(…), M.spire(…), M.wheel(…), M.balloon(…)
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  // main, stripe, trim; glow is the colour of the wheels and the ribbons.
  const LIVERIES = [
    { main: '#f4f1e6', stripe: '#e8263d', trim: '#1d2550', glow: '#ff4668' },
    { main: '#ffb81f', stripe: '#2b1a52', trim: '#2b1a52', glow: '#ffd23d' },
    { main: '#12a79d', stripe: '#fff0d0', trim: '#0d3a52', glow: '#3dffe0' },
    { main: '#7b3fd1', stripe: '#ffd23d', trim: '#2c1457', glow: '#b67bff' },
    { main: '#ff6a2b', stripe: '#fff0d0', trim: '#5a1f2e', glow: '#ff8a3d' },
    { main: '#2f6df0', stripe: '#ffffff', trim: '#13205a', glow: '#5aa2ff' },
    { main: '#ff7eb6', stripe: '#5b1746', trim: '#5b1746', glow: '#ff9ad0' },
    { main: '#8fd13a', stripe: '#1e3b22', trim: '#1e3b22', glow: '#c3ff5a' },
  ];
  // Where the four wheels are: [x, z], and how big.
  const WHEELS = [[-1.18, 1.75], [1.18, 1.75], [-1.24, -1.62], [1.24, -1.62]];
  const BALL = 0.62;

  function models(L) {
    const S = L.shapes;
    /** Rings of a body: [z, half width, bottom, top, how square (0.5 round to 0.2 boxy)] */
    const body = (rows, colour, n = 20) =>
      S.loft(
        rows.map(([z, w, lo, hi, e]) =>
          Array.from({ length: n }, (_, i) => {
            const a = (i / n) * Math.PI * 2;
            const p = (v) => Math.sign(v) * Math.abs(v) ** (e * 2);
            return [p(Math.cos(a)) * w, (lo + hi) / 2 + (p(Math.sin(a)) * (hi - lo)) / 2, z];
          }),
        ),
        { colour },
      );

    function car(livery) {
      const { main, stripe, trim } = livery;
      const m = S.mesh();
      // The hull: a long teardrop with a pointed nose.
      const hull = body(
        [[-2.75, 0.42, 0.5, 0.92, 0.42], [-2.45, 0.72, 0.4, 1.06, 0.4], [-1.7, 0.86, 0.3, 1.14, 0.4], [-0.6, 0.84, 0.26, 1.06, 0.4], [0.5, 0.78, 0.26, 0.94, 0.42], [1.5, 0.64, 0.28, 0.8, 0.45], [2.4, 0.42, 0.32, 0.64, 0.5], [3.05, 0.16, 0.38, 0.52, 0.5]],
        main,
      );
      hull.paint((x, y, z, nx, ny, nz, old) => (y < 0.42 ? trim : Math.abs(x) < 0.24 && ny > 0.2 ? stripe : old));
      m.add(hull);
      // Fenders: a pod over each wheel, open at the outside so the ball shows.
      WHEELS.forEach(([x, z], i) => {
        const front = i < 2;
        const k = front ? 0.92 : 1.1;
        const pod = body([[-1.25 * k, 0.1, 0.66, 0.84, 0.5], [-0.7 * k, 0.36, 0.56, 1.24 * k, 0.45], [0, 0.44, 0.7, 1.4 * k, 0.42], [0.62 * k, 0.38, 0.56, 1.18 * k, 0.45], [1.3 * k, 0.08, 0.5, 0.66, 0.5]], main, 14);
        pod.paint((px, py, pz, nx, ny, nz, old) => (pz < -0.6 * k ? stripe : old));
        m.add(pod, { at: [x * 0.98, 0, z] });
        // The arm that holds it.
        m.add(S.box([Math.abs(x) * 0.8, 0.16, 0.7], { colour: trim }), { at: [x * 0.55, 0.52, z] });
      });
      // Canopy, set back.
      const glass = body([[-1.75, 0.12, 0.95, 1.12, 0.5], [-1.2, 0.46, 0.8, 1.46, 0.5], [-0.5, 0.54, 0.78, 1.52, 0.5], [0.25, 0.42, 0.74, 1.24, 0.5], [0.9, 0.1, 0.72, 0.9, 0.5]], '#241a44', 16);
      m.add(glass);
      // Two tail fins, leaning out, and the blade between them.
      for (const side of [-1, 1]) {
        const fin = S.extrude([[0, 0], [1.35, 0], [0.5, 1.05], [-0.15, 1.12]], 0.09, { colour: stripe });
        m.add(fin, { at: [side * 0.98, 1.1, -1.65], rot: [0, Math.PI / 2, side * -0.2] });
      }
      m.add(S.box([2.3, 0.07, 0.52], { colour: main }), { at: [0, 2.02, -2.12], rot: [-0.12, 0, 0] });
      // Nozzle.
      m.add(S.cylinder(0.42, 0.3, 0.5, { colour: trim, sides: 14 }), { at: [0, 0.72, -2.62], rot: [-Math.PI / 2, 0, 0] });
      return m;
    }

    const ball = () => {
      const m = S.sphere(BALL, { segments: 18, rings: 12 });
      return m.transform({ at: [0, -BALL, 0] });
    };

    /** A hoop the road goes through, 25 m in radius, in striped segments. Stands across the road, centred on it. */
    function hoop(colours, R = 25) {
      const m = S.mesh();
      const n = 24;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const long = (2 * Math.PI * R) / n;
        m.add(S.box([1.5, long * 1.02, 3.4], { colour: colours[i % 2 ? 0 : 1] }), { at: [Math.cos(a) * R + (Math.sin(a) * long) / 2, Math.sin(a) * R - (Math.cos(a) * long) / 2, 0], rot: [0, 0, a] });
      }
      return m;
    }

    /** A lamp for the edge of the road: a leaning blade with a lit tip. */
    function fin(colour, tip) {
      const m = S.mesh();
      m.add(S.extrude([[0, 0], [1.5, 0], [2.7, 5.2], [2.1, 5.2]], 0.28, { colour }), { rot: [0, Math.PI / 2, 0] });
      m.add(S.box([0.34, 0.9, 1], { colour: tip }), { at: [0, 5.1, -2.4] });
      return m;
    }

    /** A tower 1 m high and 1 m across, to be stretched: tapering, in rings of two colours. */
    function spire(a, b, sides = 10) {
      const m = S.mesh();
      const steps = [[0.5, 0], [0.46, 0.22], [0.4, 0.24], [0.38, 0.5], [0.31, 0.52], [0.29, 0.76], [0.4, 0.8], [0.4, 0.84], [0.2, 0.87], [0.08, 0.95], [0, 1]];
      m.add(S.lathe(steps, { sides, flat: true, colour: a }));
      m.paint((x, y, z, nx, ny, nz, old) => ((y > 0.215 && y < 0.245) || (y > 0.49 && y < 0.53) || y > 0.75 ? b : old));
      return m;
    }
    /** A block 1 × 1 × 1 to be stretched into a building. */
    const block = (colour) => S.box([1, 1, 1], { colour });

    /** A great pinwheel of radius 1, facing +z: twelve blades and a rim. */
    function wheel(colours) {
      const m = S.mesh();
      const n = 12;
      for (let i = 0; i < n; i++) {
        const blade = S.extrude([[0.1, -0.02], [0.92, -0.2], [0.98, 0.02], [0.5, 0.12]], 0.03, { colour: colours[i % colours.length] });
        m.add(blade, { rot: [0, 0, (i / n) * Math.PI * 2] });
      }
      const ring = S.torus(1, 0.035, { sides: 6, rings: 48, colour: colours[1] });
      m.add(ring, { rot: [Math.PI / 2, 0, 0], at: [0, 0, -0.035] });
      m.add(S.cylinder(0.16, 0.1, 0.12, { colour: colours[0], sides: 20 }), { rot: [Math.PI / 2, 0, 0] });
      return m;
    }

    function balloon(a, b) {
      const m = S.lathe([[0.02, 0], [0.16, 0.02], [0.3, 0.22], [0.52, 0.55], [0.62, 0.9], [0.55, 1.22], [0.34, 1.42], [0, 1.5]], { sides: 16, colour: a });
      m.paint((x, y, z) => (Math.floor(((Math.atan2(z, x) / Math.PI) * 0.5 + 0.5) * 8 + 0.01) % 2 ? a : b));
      return m;
    }

    return { car, ball, hoop, fin, spire, block, wheel, balloon };
  }

  Object.assign(FS, { LIVERIES, WHEELS, BALL, models });
})();
