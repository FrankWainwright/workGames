// Hock and Hoof: the places on the Chase, as models: the yard, the great oak, the boulder, the tower and the rest. Each is made
// when somebody first comes near enough to see it. Only draws. Where they stand is in PLACES in chase.js.
//
//   HockAndHoof.Landmarks({ THREE, S, tools, props, woods, land, group, stand, lettered });   // called by wild.js
//
// In a model x is forward (the side that faces the tracks), y up from the ground at its middle, and z to the right.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});

  H.Landmarks = function ({ THREE, S, tools, props, woods, land, group, stand, lettered }) {
    const P = H.PAINT;
    const { box, tube, ball, quad, flat, heap, SHADE } = S;
    const { rnd, span } = tools;
    const { C, lump, trunk, crown } = woods;
    const { make, dark } = props;

    const MODELS = {
      yard: [420, ({ wood, y, shade, name }) => {
        // the back of the stables: brick, slate, an arch to ride in by, and a clock over it
        const [D, W, E, R] = [3, 7.2, 2.9, 5.1];
        for (const s of [-1, 1]) {
          box(wood, [0, 0.3, s * (W / 2 + 0.9)], [D * 2, 2.6, W - 1.8], [P.brick, 1]);
          box(wood, [0, 2.2, s * (W / 2 + 0.9)], [D * 2 - 0.05, 1.4, W - 1.85], [P.white, 1]);
          for (const z of [3.2, 5.6]) {
            box(wood, [D + 0.02, 1.75, s * z], [0.08, 0.95, 0.85], [P.green, 1]);
            box(wood, [D + 0.04, 1.75, s * z], [0.08, 0.75, 0.65], [P.gloom, 1]);
            box(wood, [D + 0.06, 1.75, s * z], [0.08, 0.06, 0.65], [P.white, 1]);
          }
          box(wood, [D - 0.06, 1.2, s * 1.72], [0.4, 3.4, 0.3], [P.stone, 1]);
        }
        box(wood, [0, 3.05, 0], [D * 2 + 0.1, 0.9, 3.8], [P.brick, 1]);
        box(wood, [0.2, 1.2, 0], [0.4, 2.8, 3.2], [P.gloom, 1]);
        for (const s of [-1, 1]) {
          const n = [s * (R - E), D + 0.5, 0];
          const l = Math.hypot(...n);
          quad(wood, s > 0 ? [[D + 0.5, E - 0.35, W + 0.4], [D + 0.5, E - 0.35, -W - 0.4], [0, R, -W - 0.4], [0, R, W + 0.4]] : [[-D - 0.5, E - 0.35, -W - 0.4], [-D - 0.5, E - 0.35, W + 0.4], [0, R, W + 0.4], [0, R, -W - 0.4]], n.map((v) => v / l), [P.slate, 1]);
          const e = s * W;
          quad(wood, [[-D, E - 0.02, e], [D, E - 0.02, e], [0, R - 0.1, e], [0, R - 0.1, e]], [0, 0, s], [P.white, 1]);
        }
        box(wood, [0.6, 4.9, 0], [1.5, 2.2, 1.5], [P.white, 1]);
        for (let i = 0; i < 3; i++) box(wood, [0.6, 6.1 + i * 0.3, 0], [1.8 - i * 0.5, 0.3, 1.8 - i * 0.5], [P.slate, 1]);
        tube(wood, [1.34, 5.1, 0], [1.4, 5.1, 0], 0.5, [[P.yellow, 1]], 16);
        tube(wood, [1.38, 5.1, 0], [1.43, 5.1, 0], 0.42, [[P.white, 1]], 16);
        box(wood, [1.45, 5.22, 0], [0.03, 0.28, 0.05], [P.black, 1]);
        box(wood, [1.45, 5.1, 0.1], [0.03, 0.05, 0.24], [P.black, 1]);
        name([D + 0.1, 3.05, 0], 2.6, 0.45);
        // white rails to both sides, bales, a trough and a mounting block
        for (const s of [-1, 1]) rails(wood, y, [[D - 0.5, s * (W + 0.5)], [D + 3, s * (W + 6)], [D + 8, s * (W + 12)]], P.white, shade);
        for (const [x, z, up, t] of [[4, 5.4, 0, 0.1], [4.1, 6.4, 0, -0.1], [4.05, 5.9, 0.44, 0.2]]) box(wood, [x, y(x, z) + 0.2 + up, z], [0.95, 0.44, 0.5], [P.straw, 1], t + 1.57);
        box(wood, [4.3, y(4.3, -4.6) + 0.3, -4.6], [0.8, 0.7, 2.2], [P.stone, 1]);
        box(wood, [4.3, y(4.3, -4.6) + 0.66, -4.6], [0.6, 0.02, 2], [P.blue, 1]);
        for (let i = 0; i < 3; i++) box(wood, [6, y(6, 3) + 0.12 + i * 0.22, 3 + i * 0.3], [0.7, 0.24 + i * 0.02, 0.9 - i * 0.28], [P.stone, 1]);
        shade([0, 0], 3.4, 6.5);
      }],
      coppice: [260, ({ grown, wood, shade }) => {
        // the oldest of them: hollow, propped, and wider than it is high
        trunk(grown, [[0, -0.6, 0, 2.3], [0, 0.5, 0, 1.55], [0.1, 1.8, 0, 1.25], [0, 3.4, 0, 1.4]], C.oakBark, 13);
        for (let i = 0; i < 9; i++) {
          const a = i * 0.7;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          trunk(grown, [[c * 0.5, 2.9, s * 0.5, 0.62], [c * 2.6, 4 + (i % 3) * 0.7, s * 2.6, 0.42], [c * 5.3, 4.6 + (i % 2) * 1.6, s * 5.3, 0.16]], C.oakBark, 7);
          if (i < 7) trunk(grown, [[c * 1.1, 0.35, s * 1.1, 0.5], [c * 2.5, 0.02, s * 2.5, 0.2]], C.oakBark, 6);
        }
        crown(grown, 26, [0, 7.4, 0], [5.6, 3.1], 2.3, C.oak);
        ball(wood, [1.16, 1.1, 0.3], [0.35, 0.85, 0.42], [P.gloom, 0.4], 0, 12);
        tube(wood, [3.9, -0.3, 2.4], [3.3, 4.3, 2], 0.09, [[P.pale, 1]], 6);
        shade([0, 0], 5.5, 6);
      }],
      freda: [150, ({ wood, grown, y, shade }) => {
        box(wood, [0, 0.08, 0], [1.9, 0.3, 1.1], [P.stone, 1]);
        box(wood, [0, 0.24, 0], [1.6, 0.06, 0.8], [P.white, 1]);
        tube(wood, [-0.8, 0.2, 0], [-0.86, 1.0, 0], 0.32, [[P.white, 1]], 4);
        box(wood, [-0.83, 0.75, 0], [0.14, 1, 0.75], [P.white, 1]);
        ball(wood, [-0.83, 1.25, 0], [0.07, 0.2, 0.375], [P.white, 1], 0, 14);
        // a great hound, sitting
        ball(wood, [-0.74, 0.95, 0.02], [0.02, 0.16, 0.1], [P.slate, 1]);
        ball(wood, [-0.73, 1.15, -0.05], [0.02, 0.06, 0.09], [P.slate, 1]);
        rails(wood, y, [[1.5, -1.3], [1.5, 1.3], [-1.6, 1.3], [-1.6, -1.3], [1.5, -1.3]], P.white, shade, 0.62);
        for (let i = 0; i < 9; i++) lump(grown, [span(-0.5, 0.8), 0.34, span(-0.4, 0.4)], [0.12, 0.1, 0.12], i % 2 ? C.heather : C.gorse, [0, 0.2, 0, 0.6], 0);
        shade([0, 0], 1.1, 0.8);
      }],
      boulder: [220, ({ wood, shade }) => {
        // on the footing somebody made for it
        for (let i = 0; i < 2; i++) box(wood, [0, -0.05 + i * 0.35, 0], [3.8 - i * 0.6, 0.6, 3.4 - i * 0.6], [i ? P.stone : P.slate, 1], 0.2);
        const o = wood.pos.length / 3;
        ball(wood, [0, 1.75, 0], [1.75, 1.35, 1.5], [P.slate, 1], 0.12, 16);
        for (let i = o * 3; i < wood.pos.length; i += 3) {
          // knocked about by the ice
          const k = 1 + 0.09 * Math.sin(wood.pos[i] * 3.1 + wood.pos[i + 1] * 2.2) * Math.cos(wood.pos[i + 2] * 2.7);
          for (const q of [0, 2]) wood.pos[i + q] *= k;
          wood.pos[i + 1] = Math.min(2.95, wood.pos[i + 1] * k);
        }
        ball(wood, [0.9, 2.5, 0.4], [0.5, 0.12, 0.4], [P.green, 0.8], 0.5, 9);
        shade([0, 0], 1.7, 2);
      }],
      trig: [240, ({ wood, y, shade }) => {
        box(wood, [0, -0.1, 0], [1.2, 0.5, 1.2], [P.stone, 1]);
        for (let i = 0; i < 6; i++) box(wood, [0, 0.25 + i * 0.2, 0], [0.62 - i * 0.05, 0.21, 0.62 - i * 0.05], [P.white, 1]);
        tube(wood, [0, 1.35, 0], [0, 1.4, 0], 0.13, [[P.dark, 1]], 10);
        box(wood, [-3.4, y(-3.4, 2) + 0.45, 2], [0.4, 0.08, 1.8], [P.pale, 1], 0.4);
        for (const z of [1.3, 2.7]) box(wood, [-3.4, y(-3.4, z) + 0.2, z], [0.3, 0.5, 0.1], [P.dark, 1], 0.4);
        shade([0, 0], 0.4, 1.4);
      }],
      springs: [170, ({ wood, water, grown, y, shade }) => {
        // stones round a basin, and more little runs of water than anybody can agree on
        for (let i = 0; i < 13; i++) {
          const a = (i / 13) * 6.283;
          ball(wood, [Math.cos(a) * 1.25, 0.12, Math.sin(a) * 1.25], [0.34, 0.26, 0.3], [i % 3 ? P.stone : P.slate, 1], span(-0.2, 0.2), 8);
        }
        flat(water, Array.from({ length: 14 }, (_, i) => [Math.cos(i * 0.449) * 1.15, Math.sin(i * 0.449) * 1.15]), 0.2, [1, 0]);
        for (let i = 0; i < 6; i++) {
          const a = -1.9 + i * 0.75;
          let [x, z] = [Math.cos(a) * 1.3, Math.sin(a) * 1.3];
          for (let k = 0; k < 9; k++) {
            const [nx, nz] = [x + Math.cos(a + Math.sin(k * 1.1 + i) * 0.5) * 0.7, z + Math.sin(a + Math.sin(k * 1.1 + i) * 0.5) * 0.7];
            const w = 0.15 * (1 - k / 13);
            quad(water, [[x - (nz - z) * w, y(x, z) + 0.05, z + (nx - x) * w], [x + (nz - z) * w, y(x, z) + 0.05, z - (nx - x) * w], [nx + (nz - z) * w, y(nx, nz) + 0.05, nz - (nx - x) * w], [nx - (nz - z) * w, y(nx, nz) + 0.05, nz + (nx - x) * w]], [0, 1, 0], [1, 0]);
            [x, z] = [nx, nz];
          }
          lump(grown, [x + 0.2, y(x, z) + 0.12, z], [0.4, 0.22, 0.34], C.bilberry, [x, 0, z, 0.6], 0);
        }
        shade([0, 0], 1.2, 0.5);
      }],
      farm: [360, ({ wood, y, shade }) => {
        // a barn the colour of rust, open in front, full of straw
        const [D, W, E, R] = [3.6, 4.8, 3.6, 5.8];
        for (const s of [-1, 1]) box(wood, [0, E / 2 - 0.3, s * W], [D * 2, E + 0.6, 0.2], [P.brick, 1]);
        box(wood, [-D, E / 2 - 0.3, 0], [0.2, E + 0.6, W * 2], [P.brick, 1]);
        for (const z of [-W, 0, W]) box(wood, [D, E / 2 - 0.3, z], [0.3, E + 0.6, 0.3], [P.dark, 1]);
        box(wood, [D, E - 0.15, 0], [0.32, 0.3, W * 2], [P.dark, 1]);
        for (const s of [-1, 1]) {
          const n = [s * (R - E), D + 0.6, 0];
          const l = Math.hypot(...n);
          quad(wood, s > 0 ? [[D + 0.6, E - 0.3, W + 0.5], [D + 0.6, E - 0.3, -W - 0.5], [0, R, -W - 0.5], [0, R, W + 0.5]] : [[-D - 0.6, E - 0.3, -W - 0.5], [-D - 0.6, E - 0.3, W + 0.5], [0, R, W + 0.5], [0, R, -W - 0.5]], n.map((v) => v / l), [P.red, 1]);
          quad(wood, [[-D, E, s * W], [D, E, s * W], [0, R - 0.1, s * W], [0, R - 0.1, s * W]], [0, 0, s], [P.brick, 1]);
        }
        for (let i = 0; i < 5; i++) for (let k = 0; k < 4 - (i > 2 ? 2 : 0); k++) for (let j = 0; j < 2; j++) box(wood, [-D + 0.8 + j * 1.05, 0.2 + k * 0.5, -W + 1.2 + i * 1.75], [1, 0.48, 1.65], [P.straw, 0.75], span(-0.03, 0.03));
        rails(wood, y, [[D + 0.5, W + 0.6], [D + 6, W + 5], [D + 7, W + 13]], P.pale, shade);
        rails(wood, y, [[D + 0.5, -W - 0.6], [D + 6, -W - 5], [D + 7, -W - 13]], P.pale, shade);
        // a cart with nobody in a hurry to use it
        box(wood, [5.6, y(5.6, -3) + 0.85, -3], [2.6, 0.5, 1.3], [P.blue, 1], 0.3);
        for (const [x, z] of [[5, -3.75], [5.4, -2.2]]) {
          tube(wood, [x, y(x, z) + 0.55, z], [x + 0.03, y(x, z) + 0.55, z + 0.1], 0.55, [[P.red, 1]], 14);
          tube(wood, [x, y(x, z) + 0.55, z - 0.01], [x + 0.03, y(x, z) + 0.55, z + 0.11], 0.42, [[P.straw, 1]], 14);
        }
        shade([0, 0], 4.2, 5);
      }],
      range: [260, ({ wood, grown, y, shade }) => {
        // the stop butts: a long wall with turf up its back, and the numbers still on it
        for (let i = 0; i < 9; i++) {
          const z = (i - 4) * 2.4;
          const at = y(0, z);
          box(wood, [0, at + 1.1, z], [0.5, 3.2, 2.4], [P.brick, 1]);
          box(wood, [0, at + 2.76, z], [0.7, 0.14, 2.4], [P.stone, 1]);
          if (i % 2 === 0) {
            box(wood, [0.27, at + 1.6, z], [0.06, 1, 1], [P.white, 1]);
            for (let k = 0; k <= i / 2; k++) box(wood, [0.31, at + 1.6, z + (k - i / 4) * 0.16], [0.03, 0.62, 0.07], [P.black, 1]);
          }
        }
        const [a, b] = [-10.8, 10.8];
        const top = [y(0, a) + 2.7, y(0, b) + 2.7];
        quad(grown, [[-0.25, top[0], a], [-0.25, top[1], b], [-4.6, y(-4.6, b) - 0.1, b + 1], [-4.6, y(-4.6, a) - 0.1, a - 1]], [-0.52, 0.85, 0], [C.grass, 0.75]);
        for (const [z, t, s] of [[a, top[0], -1], [b, top[1], 1]]) quad(grown, [[-0.25, t, z], [-0.25, y(0, z) - 0.3, z], [-4.6, y(-4.6, z) - 0.2, z + s], [-4.6, y(-4.6, z) - 0.1, z + s]], [0, 0.6, s * 0.8], [C.grass, 0.6]);
        for (const z of [-9, -4.5, 4.5, 9]) shade([0, z], 1.6, 2.2);
      }],
      tea: [320, ({ wood, y, shade, name }) => {
        const [D, W, E, R] = [2.4, 3.6, 2.5, 4];
        for (let i = 0; i < 7; i++) box(wood, [0, -0.2 + i * 0.42, 0], [D * 2 + (i % 2) * 0.05, 0.42, W * 2 + (i % 2) * 0.05], [i % 2 ? P.pale : P.dark, 1]);
        for (const s of [-1, 1]) {
          const n = [s * (R - E), D + 1.2, 0];
          const l = Math.hypot(...n);
          quad(wood, s > 0 ? [[D + 1.6, E - 0.35, W + 0.5], [D + 1.6, E - 0.35, -W - 0.5], [0, R, -W - 0.5], [0, R, W + 0.5]] : [[-D - 0.6, E - 0.35, -W - 0.5], [-D - 0.6, E - 0.35, W + 0.5], [0, R, W + 0.5], [0, R, -W - 0.5]], n.map((v) => v / l), [P.green, 1]);
          quad(wood, [[-D, E, s * W], [D, E, s * W], [0, R - 0.1, s * W], [0, R - 0.1, s * W]], [0, 0, s], [P.pale, 1]);
          tube(wood, [D + 1.4, -0.3, s * W], [D + 1.4, E - 0.3, s * W], 0.09, [[P.white, 1]], 7);
        }
        box(wood, [D + 0.05, 1.1, 1.7], [0.08, 2.1, 0.95], [P.red, 1]);
        box(wood, [D + 0.05, 1.45, -1.1], [0.08, 1.1, 2.7], [P.white, 1]);
        box(wood, [D + 0.08, 1.45, -1.1], [0.08, 0.92, 2.5], [P.gloom, 1]);
        box(wood, [D + 0.35, 0.92, -1.1], [0.7, 0.08, 2.9], [P.pale, 1]);
        name([D + 1.62, E - 0.02, 0], 2.8, 0.42);
        // tables, a parasol, and the rail for horses
        for (const [x, z, c] of [[6.4, -3.6, P.red], [7.2, 1.2, P.yellow]]) {
          const g = y(x, z);
          box(wood, [x, g + 0.74, z], [0.85, 0.07, 1.7], [P.pale, 1]);
          for (const s of [-1, 1]) box(wood, [x + s * 0.72, g + 0.42, z], [0.28, 0.06, 1.7], [P.pale, 1]);
          for (const s of [-0.6, 0.6]) box(wood, [x, g + 0.36, z + s], [1.4, 0.72, 0.07], [P.dark, 1]);
          tube(wood, [x, g, z], [x, g + 2.35, z], 0.03, [[P.white, 1]], 6);
          for (let i = 0; i < 8; i++) {
            const [a, b] = [(i / 8) * 6.283, ((i + 1) / 8) * 6.283];
            quad(wood, [[x, g + 2.4, z], [x + Math.cos(b) * 1.3, g + 1.95, z + Math.sin(b) * 1.3], [x + Math.cos(a) * 1.3, g + 1.95, z + Math.sin(a) * 1.3], [x, g + 2.4, z]], [Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4], [i % 2 ? P.white : c, 1]);
          }
          shade([x, z], 1.2, 1.4);
        }
        rails(wood, y, [[8.5, -7.6], [8.5, -11.5]], P.dark, shade, 1.15);
        rails(wood, y, [[8.5, 5.6], [8.5, 9.5]], P.dark, shade, 1.15);
        shade([0, 0], 3.4, 3.6);
      }],
      heath: [150, ({ wood, y, shade }) => {
        // what is left of a village: the steps to a door, and the feet of some walls
        for (let i = 0; i < 4; i++) box(wood, [0.9 - i * 0.42, 0.02 + i * 0.17, 0], [0.5, 0.36 + i * 0.02, 1.9], [P.stone, 1]);
        for (const [x, z, long, t] of [[-2.6, 0, 5.4, 1.57], [-5, 2.8, 4.8, 0], [-5, -2.8, 3.2, 0]]) for (let i = 0; i < long / 0.5; i++) {
          const on = (i + 0.5) * 0.5 - long / 2;
          const [a, b] = [x + (t ? 0 : on), z + (t ? on : 0)];
          for (let k = 0; k < 1 + ((i * 7) % 3); k++) box(wood, [a, y(a, b) + 0.08 + k * 0.19, b], t ? [0.36, 0.2, 0.48] : [0.48, 0.2, 0.36], [k % 2 ? P.stone : P.brick, 1], span(-0.05, 0.05));
        }
        shade([0, 0], 1.1, 0.7);
      }],
      tower: [2000, ({ wood, shade }) => {
        // concrete, eight sides, and dishes near the top that point at places nobody can see from here
        const ring = (y0, y1, r0, r1, colour, sky = 1) => {
          for (let i = 0; i < 8; i++) {
            const [a, b] = [(i / 8) * 6.283 + 0.39, ((i + 1) / 8) * 6.283 + 0.39];
            const m = (a + b) / 2;
            const p = (q, r, y) => [Math.cos(q) * r, y, Math.sin(q) * r];
            quad(wood, [p(a, r0, y0), p(a, r1, y1), p(b, r1, y1), p(b, r0, y0)], [Math.cos(m), 0.05, Math.sin(m)], [colour, sky]);
          }
        };
        ring(-1, 3.4, 4.8, 4.7, P.stone);
        ring(3.4, 4, 5.1, 5.1, P.slate);
        for (let i = 0; i < 6; i++) ring(4 + i * 8.5, 4 + (i + 1) * 8.5, 3.6 - i * 0.12, 3.6 - (i + 1) * 0.12, i % 2 ? P.stone : P.white, 0.95);
        for (let k = 0; k < 3; k++) {
          const at = 55 + k * 4.4;
          ring(at, at + 0.5, 5.4, 5.4, P.slate);
          ring(at + 0.5, at + 1.5, 5.4, 5.4, P.white, 0.9);
          ring(at + 1.5, at + 4.4, 2.8, 2.8, P.stone, 0.85);
          for (let i = 0; i < 5; i++) {
            const a = i * 1.256 + k * 0.7;
            const [c, s] = [Math.cos(a), Math.sin(a)];
            tube(wood, [c * 3.4, at + 2.7, s * 3.4], [c * 4.6, at + 2.7, s * 4.6], 1.15, [[P.white, 1]], 12);
          }
        }
        ring(68.2, 70, 2.8, 2.8, P.stone);
        tube(wood, [0, 70, 0], [0, 78, 0], 0.22, [[P.red, 1], [P.white, 1], [P.red, 1], [P.white, 1]], 8);
        shade([0, 0], 4.8, 14);
      }],
      ring: [220, ({ wood, y, shade }) => {
        // the middle of the fort: the footings of a hunting lodge, a board to read, and somewhere to sit
        for (const [x, z, long, t] of [[-3, 0, 7, 1.57], [3, 0.5, 5.4, 1.57], [0, 3.4, 6, 0], [0, -3.4, 4.4, 0]]) for (let i = 0; i < long / 0.55; i++) {
          const on = (i + 0.5) * 0.55 - long / 2;
          const [a, b] = [x + (t ? 0 : on), z + (t ? on : 0)];
          ball(wood, [a, y(a, b) + 0.12, b], [0.32, 0.2, 0.3], [i % 3 ? P.stone : P.slate, 1], span(-0.2, 0.2), 7);
        }
        const g = y(9, -6);
        for (const s of [-0.8, 0.8]) tube(wood, [9, g - 0.2, -6 + s], [9, g + 1.1, -6 + s], 0.05, [[P.dark, 1]], 6);
        quad(wood, [[9.2, g + 0.95, -5.1], [9.2, g + 0.95, -6.9], [8.75, g + 1.35, -6.9], [8.75, g + 1.35, -5.1]], [0.65, 0.75, 0], [P.straw, 1]);
        const b = y(-8, 7);
        box(wood, [-8, b + 0.45, 7], [0.45, 0.08, 1.9], [P.pale, 1], 0.6);
        for (const s of [-0.7, 0.7]) box(wood, [-8 + s * 0.56, b + 0.2, 7 + s * 0.8], [0.3, 0.5, 0.1], [P.dark, 1], 0.6);
        shade([9, -6], 0.7, 1);
      }],
      pools: [200, ({ wood, y, shade }) => {
        // a bench, and a jetty for looking at the water from
        box(wood, [0, 0.46, 0], [0.45, 0.08, 2], [P.pale, 1]);
        box(wood, [0.26, 0.8, 0], [0.07, 0.4, 2], [P.pale, 1]);
        for (const z of [-0.8, 0.8]) box(wood, [0, 0.2, z], [0.42, 0.55, 0.1], [P.dark, 1]);
        shade([0, 0], 0.8, 0.8);
        const pool = land.POOLS[0];
        const p = land.places.find((q) => q.id === 'pools');
        const h = Math.atan2(-(pool[1] - p.z), pool[0] - p.x) - p.h;
        const [c, s] = [Math.cos(h), -Math.sin(h)];
        for (let i = 0; i < 16; i++) {
          const d = 3.4 + i * 0.36;
          const at = Math.max(y(c * d, s * d) + 0.12, 0.42 - (land.ground(p.x, p.z)));
          box(wood, [c * d, at, s * d], [0.32, 0.07, 1.5], [i % 3 ? P.pale : P.dark, 1], h);
        }
      }],
      cop: [240, ({ wood, y, shade }) => {
        box(wood, [0, 0.46, 0], [0.45, 0.08, 2.2], [P.pale, 1]);
        box(wood, [-0.26, 0.85, 0], [0.07, 0.5, 2.2], [P.pale, 1]);
        for (const z of [-0.85, 0.85]) box(wood, [-0.05, 0.3, z], [0.5, 0.75, 0.1], [P.dark, 1]);
        // a table of brass that says what is where
        const g = y(3, 2.6);
        tube(wood, [3, g - 0.2, 2.6], [3, g + 1, 2.6], 0.34, [[P.stone, 1]], 9);
        tube(wood, [3, g + 1, 2.6], [3, g + 1.08, 2.6], 0.5, [[P.yellow, 1]], 16);
        rails(wood, y, [[7, -7], [9, 0], [7, 7]], P.pale, shade, 1);
        shade([0, 0], 0.9, 0.9);
        shade([3, 2.6], 0.5, 1);
      }],
      gorse: [170, ({ grown, wood, y, shade }) => {
        for (let i = 0; i < 9; i++) {
          const [a, r] = [i * 0.7, 2.6 + (i % 3) * 1.4];
          const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
          if (i === 0) continue;
          for (let k = 0; k < 6; k++) lump(grown, [x + Math.cos(k * 1.1) * 0.62, y(x, z) + 0.6 + (k % 3) * 0.4, z + Math.sin(k * 1.1) * 0.62], [0.78, 0.66, 0.78], C.gorse, [x, y(x, z) + 0.6, z, 1.2], 1);
          shade([x, z], 1.2, 1.2);
        }
        tube(wood, [0.3, 0.25, -1], [-0.2, 0.25, 1], 0.26, [[P.dark, 1]], 9);
      }],
      park: [260, ({ wood, y, shade }) => {
        for (const s of [-1, 1]) {
          const g = y(0, s * 2.6);
          box(wood, [0, g + 1.5, s * 2.6], [0.95, 3.6, 0.95], [P.brick, 1]);
          for (const u of [0.2, 3.3]) box(wood, [0, g + u, s * 2.6], [1.15, 0.22, 1.15], [P.stone, 1]);
          ball(wood, [0, g + 3.8, s * 2.6], [0.42, 0.42, 0.42], [P.stone, 1], 0, 12);
          // half of a gate each side, open since it was last wanted
          for (let i = 0; i < 7; i++) tube(wood, [-0.5 - i * 0.3, g + 0.1, s * (2.1 + i * 0.05)], [-0.5 - i * 0.3, g + 1.9 + Math.sin((i / 6) * 3.14) * 0.3, s * (2.1 + i * 0.05)], 0.025, [[P.black, 1]], 5);
          for (const u of [0.4, 1.6]) tube(wood, [-0.4, g + u, s * 2.09], [-2.4, g + u, s * 2.42], 0.03, [[P.black, 1]], 5);
          for (let i = 0; i < 5; i++) box(wood, [0, y(0, s * (4 + i * 1.6)) + 0.5 - i * 0.09, s * (4 + i * 1.6)], [0.4, 1.3 - i * 0.2, 1.6], [P.brick, 1]);
          shade([0, s * 2.6], 0.7, 3.4);
        }
      }],
    };
    /** Posts and two rails through these places, following the ground. */
    function rails(wood, y, line, colour, shade, high = 1.25) {
      let last = null;
      line.forEach(([x, z], i) => {
        const [a, b] = i ? line[i - 1] : [x, z];
        const n = i ? Math.max(1, Math.round(Math.hypot(x - a, z - b) / 2.6)) : 1;
        for (let k = i ? 1 : 0; k <= (i ? n : 0); k++) {
          const [px, pz] = [a + ((x - a) * k) / n, b + ((z - b) * k) / n];
          const g = y(px, pz);
          tube(wood, [px, g - 0.2, pz], [px, g + high, pz], 0.055, [[colour, 1]], 6);
          if (last) for (const up of high > 0.8 ? [0.45, 0.72, 0.93] : [0.9]) tube(wood, [last[0], last[1] + up * high, last[2]], [px, g + up * high, pz], 0.034, [[colour, 1]], 5);
          last = [px, g, pz];
        }
      });
    }

    for (const p of land.places) {
      if (!MODELS[p.id]) continue;
      const [far, build] = MODELS[p.id];
      stand(p.x, p.z, far, () => {
        const base = land.ground(p.x, p.z);
        const [c, s] = [Math.cos(p.h), Math.sin(p.h)];
        const world = (x, z) => [p.x + x * c + z * s, p.z - x * s + z * c];
        const g = new THREE.Group();
        g.position.set(p.x, base, p.z);
        g.rotation.y = p.h;
        group.add(g);
        const [wood, grown, water, shades, signs] = [heap(), heap(), heap(), heap(), heap()];
        const [sx, sz] = SHADE;
        build({
          wood, grown, water,
          y: (x, z) => land.ground(...world(x, z)) - base,
          /** The shade of something this wide and high that stands here. */
          shade: ([x, z], wide, high) => {
            const [a, b] = world(x, z);
            dark([a, b], [a + sx * high * 0.8, b + sz * high * 0.8], wide, shades);
          },
          /** The name of the place on a board across the front of something. */
          name: ([x, y, z], long, high) => {
            box(wood, [x, y, z], [0.06, high + 0.12, long + 0.12], [P.dark, 1]);
            const i = land.places.indexOf(p);
            const [u, v] = [(i % 2) / 2 + 0.01, 1 - (Math.floor(i / 2) * 102 + 100) / 1024];
            quad(signs, [[x + 0.04, y - high / 2, z + long / 2], [x + 0.04, y - high / 2, z - long / 2], [x + 0.04, y + high / 2, z - long / 2], [x + 0.04, y + high / 2, z + long / 2]], [1, 0, 0], [[u, v], [u + 0.48, v], [u + 0.48, v + 94 / 1024], [u, v + 94 / 1024]]);
          },
        });
        return [wood.idx.length && make('wood', wood, g), grown.idx.length && make('grown', grown, g), water.idx.length && make('water', water, g), signs.idx.length && make('sign', signs, g), shades.idx.length && make('wild', shades)];
      });
    }
    // seven stones across the brook, beside where the horses go through
    const at = land.places.find((p) => p.id === 'stones');
    if (at) stand(at.x, at.z, 170, () => {
      const line = land.brook;
      let best = 0;
      line.forEach(([x, z], i) => Math.hypot(x - at.x, z - at.z) < Math.hypot(line[best][0] - at.x, line[best][1] - at.z) && (best = i));
      const [a, b] = [line[Math.max(0, best - 1)], line[Math.min(line.length - 1, best + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const [mx, mz] = [line[best][0] + ux * 0, line[best][1] + uz * 0];
      const wood = heap();
      for (let i = -3; i <= 3; i++) {
        const [x, z] = [mx - uz * i * 0.78 + span(-0.06, 0.06), mz + ux * i * 0.78];
        ball(wood, [x, Math.max(0.02, land.ground(x, z) + 0.04), z], [0.36 + rnd() * 0.05, 0.2, 0.33], [i % 2 ? P.stone : P.slate, 1], 0, 10);
      }
      return [make('wood', wood)];
    });
    return { MODELS, lettered };
  };
})();
