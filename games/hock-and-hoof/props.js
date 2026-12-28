// Hock and Hoof: things that stand in the open, wherever that is: logs and walls to jump, animals and sights, the shade
// they throw, and what hooves throw up. Shared by the trails (country.js) and the Chase (wild.js). Only draws.
//
//   const props = HockAndHoof.Props(THREE, { S, land, group, paint, ground, soil: 'field', sandy, facing });
//   props.jump(log, wood, shade)          // adds one to these two heaps (shapes.js)
//   props.flags(fence, wood, shade), props.finish(place, half its width, wood, shade)   // for a cross-country
//   props.dark([x, z], [x, z], wide, h)   // a strip of shade that follows the ground
//   props.about(sights), props.flee(sight, from), props.frame(x, z, meshes)
//   props.hoof(event, heading, speed), props.step(dt)
//
// soil: the part that ground is drawn with. facing(q): the place a sight turns its front to.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  H.Props = function (THREE, { S, land, group, paint, ground, soil = 'field', sandy = () => false, facing }) {
    const P = H.PAINT;
    const { rnd, span } = land;
    const { heap, box, tube, ball, SHADE } = S;
    const make = (part, h, to = group, cull = true) => {
      const m = S.make(part, h, to);
      if (cull) {
        m.geometry.computeBoundingSphere();
        m.frustumCulled = true;
      }
      return m;
    };
    const lobe = new THREE.IcosahedronGeometry(1, 1).attributes.position;
    /** A lump of leaves, one of several round a middle: [x, y, z, size]. */
    const clump = (h, cx, cy, cz, q, mid, k) => {
      const o = h.pos.length / 3;
      for (let i = 0; i < lobe.count; i++) {
        const [u, v, w] = [lobe.getX(i), lobe.getY(i), lobe.getZ(i)];
        const r = q * (1 + 0.16 * Math.sin(u * 5 + k) * Math.sin(v * 6 + cx) + 0.1 * Math.sin(w * 9 + u * 7 + k));
        h.pos.push(cx + u * r, cy + v * r * 0.88, cz + w * r);
        h.nor.push(u * 0.6 + (cx - mid[0]) / mid[3] * 0.5, v * 0.6 + (cy - mid[1]) / mid[3] * 0.4, w * 0.6 + (cz - mid[2]) / mid[3] * 0.5);
        h.form.push(0.55 + 0.25 * v + clamp((cy - mid[1]) / mid[3], -1, 1) * 0.2, 0.5);
        h.idx.push(o + i);
      }
    };

    /** Shade on the ground, following it: a strip from a to b, this wide. */
    const dark = (a, b, wide, to) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.ceil(len / 0.5));
      const [nx, nz] = len > 0.01 ? [(-(b[1] - a[1]) / len) * wide, ((b[0] - a[0]) / len) * wide] : [wide, 0];
      const o = to.pos.length / 3;
      const across = wide > 0.45 ? [-1, -0.5, 0, 0.5, 1] : [-1, 1]; // a wide one has to follow the ground across as well
      const m = across.length;
      for (let i = 0; i <= n; i++) for (const s of across) {
        const t = i / n;
        const thin = Math.sqrt(Math.max(0.02, 1 - (2 * t - 1) ** 4));
        const [x, z] = [a[0] + (b[0] - a[0]) * t + nx * s * thin, a[1] + (b[1] - a[1]) * t + nz * s * thin];
        to.pos.push(x, ground(x, z) + (m > 2 ? 0.045 : 0.03), z);
        to.nor.push(0, 1, 0);
        to.form.push(0, sandy(x, z) ? 2 : 0); // shade on sand, or on grass
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) {
        const k = o + i * m + j;
        to.idx.push(k, k + 1, k + m, k + 1, k + m + 1, k + m);
      }
    };

    /** Something to jump, from its place, height and look. */
    function jump(l, wood, shade) {
      const walls = {
        /** A wall of loose stones, with an upright row along the top. */
        wall(l, y, end, half) {
          const rows = Math.max(2, Math.round((l.h - 0.13) / 0.13));
          const high = (l.h - 0.13) / rows;
          for (let r = 0; r < rows; r++) for (let at = -half - 0.5 + (r % 2) * 0.17; at < half + 0.5; at += 0.34) {
            const [x, z] = end(at + span(-0.03, 0.03));
            ball(wood, [x, y + high * (r + 0.5), z], [0.2 - r * 0.012, high * 0.62, 0.2], [rnd() < 0.3 ? P.slate : P.stone, 0.9], span(-0.12, 0.12), 7);
          }
          for (let at = -half - 0.4; at < half + 0.4; at += 0.2) {
            const [x, z] = end(at);
            ball(wood, [x, y + l.h - 0.07, z], [0.15, 0.085, 0.09], [rnd() < 0.3 ? P.slate : P.stone, 1], span(-0.25, 0.25), 7);
          }
        },
        /** Straw bales end to end, and a second row if it has to be higher. */
        bales(l, y, end, half) {
          const rows = l.h > 0.5 ? 2 : 1;
          const high = l.h / rows;
          for (let r = 0; r < rows; r++) for (let i = 0; i < 4 - r; i++) {
            const long = (half * 2) / 4;
            const m = end(-half + long * (i + 0.5 + r * 0.5), span(-0.03, 0.03));
            box(wood, [m[0], y + high * (r + 0.5) - 0.01, m[1]], [0.5 - r * 0.06, high - 0.02, long - 0.05], [P.straw, 1 - r * 0.02], l.turn + span(-0.04, 0.04));
            for (const s of [-0.28, 0.28]) {
              const t = end(-half + long * (i + 0.5 + r * 0.5) + s * long);
              box(wood, [t[0], y + high * (r + 0.5) - 0.01, t[1]], [0.52 - r * 0.06, high, 0.025], [P.brick, 0.9], l.turn);
            }
          }
        },
      };
      Object.assign(walls, {
        /** Birch twigs packed upright in a box of rails, loose enough at the top to brush through. */
        brush(l, y, end, half) {
          const [low, deep] = [l.h * 0.62, 0.3];
          for (const on of [-deep, deep]) for (const up of [0.12, low * 0.55, low]) {
            const [a, b] = [end(-half - 0.1, on), end(half + 0.1, on)];
            tube(wood, [a[0], y + up, a[1]], [b[0], y + up, b[1]], 0.055, [[P.pale, 1], [P.straw, 0.95], [P.pale, 1]], 7);
          }
          for (const side of [-half, -half / 3, half / 3, half]) for (const on of [-deep, deep]) {
            const [px, pz] = end(side, on * 1.12);
            tube(wood, [px, y - 0.1, pz], [px, y + low + 0.1, pz], 0.06, [[P.dark, 1]], 6);
          }
          for (let at = -half; at <= half; at += 0.17) for (const on of [-0.18, 0, 0.18]) {
            const [px, pz] = end(at + span(-0.05, 0.05), on);
            const top = end(at + span(-0.12, 0.12), on * 1.25 + span(-0.05, 0.05));
            tube(wood, [px, y + 0.05, pz], [top[0], y + l.h * span(0.95, 1.06), top[1]], span(0.045, 0.075), [[P.dark, 0.6], [P.dark, 0.85], [P.green, 0.85], [P.green, 1]], 5);
          }
        },
        /** A table: planks on top, sloping boards in front and behind. */
        table(l, y, end, half) {
          const wide = l.h * 0.62;
          const g = -Math.sin(l.turn);
          for (let i = 0; i < 4; i++) {
            const [px, pz] = end(0, (-0.375 + i * 0.25) * wide);
            box(wood, [px, y + l.h - 0.035, pz], [wide * 0.235, 0.07, half * 2 + 0.2], [i % 2 ? P.pale : P.straw, 1], l.turn);
          }
          for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
            const [lo, hi] = [i / 4, (i + 0.9) / 4].map((t) => 0.02 + t * (l.h - 0.1));
            const on = (v) => s * wide * (0.62 - 0.15 * (v / l.h));
            const [a, b, c, d] = [end(-half, on(lo)), end(half, on(lo)), end(half, on(hi)), end(-half, on(hi))];
            const n = [Math.cos(l.turn) * s, 0.2, g * s];
            const face = [[a[0], y + lo, a[1]], [b[0], y + lo, b[1]], [c[0], y + hi, c[1]], [d[0], y + hi, d[1]]];
            S.quad(wood, s > 0 ? face : [face[1], face[0], face[3], face[2]], n, [i % 2 ? P.pale : P.dark, 0.95]);
          }
          for (const side of [-half, half]) {
            const [px, pz] = end(side * 0.98, 0);
            box(wood, [px, y + l.h * 0.46, pz], [wide * 0.98, l.h * 0.92, 0.1], [P.dark, 0.9], l.turn);
          }
        },
        /** Three round rails between stout posts. They do not come down. */
        rails(l, y, end, half) {
          for (const side of [-half, 0, half]) {
            const [px, pz] = end(side, 0.16);
            tube(wood, [px, y - 0.2, pz], [px, y + l.h + 0.12, pz], 0.095, [[P.dark, 1], [P.dark, 1], [P.pale, 1]], 9);
          }
          [0.34, 0.66, 1].forEach((t, i) => {
            const [a, b] = [end(-half - 0.25, -0.02), end(half + 0.25, -0.02)];
            const up = l.h * t - 0.09;
            tube(wood, [a[0], y + up + span(-0.02, 0.02), a[1]], [b[0], y + up, b[1]], 0.09, [[P.pale, 1], [P.straw, 0.96], [P.pale, 1], [P.straw, 0.97]], 10);
            if (i === 2) for (const e of [[a, -1], [b, 1]]) tube(wood, [e[0][0], y + up, e[0][1]], [e[0][0] - Math.sin(l.turn) * 0.02 * e[1], y + up, e[0][1] - Math.cos(l.turn) * 0.02 * e[1]], 0.075, [[P.straw, 1]], 10);
          });
        },
      });
      walls.drift = null; // driftwood is logs, only paler
      // one trunk across the path, or two with one laid on top, so that its top is at the right height
      const y = ground(l.x, l.z);
      const end = (side, on = 0) => [l.x - Math.sin(l.turn) * side + Math.cos(l.turn) * on, l.z - Math.cos(l.turn) * side - Math.sin(l.turn) * on];
      const half = H.HALF_FENCE + 0.25;
      const bark = l.look === 'drift' ? P.stone : P.dark;
      const lay = (r, up, on, skew, long) => {
        const [a, b] = [end(-long, on - skew), end(long, on + skew)];
        tube(wood, [a[0], y + up, a[1]], [b[0], y + up, b[1]], r, [[bark, 1], [bark, 0.9], [bark, 1]], 12);
        for (const [p, q] of [[a, -1], [b, 1]]) {
          const e = end(long * q + 0.012 * q, on + skew * q);
          tube(wood, [p[0], y + up, p[1]], [e[0], y + up, e[1]], r * 0.86, [[P.straw, 1]], 12);
          const f = end(long * q + 0.02 * q, on + skew * q);
          tube(wood, [e[0], y + up, e[1]], [f[0], y + up, f[1]], r * 0.45, [[P.pale, 1]], 10);
        }
      };
      if (walls[l.look]) walls[l.look](l, y, end, half);
      else if (l.h < 0.52) lay(l.h / 2, l.h / 2 - 0.02, 0, 0.05, half);
      else {
        const r = l.h * 0.27;
        lay(r, r, -r * 0.98, 0.04, half);
        lay(r, r, r * 0.98, -0.05, half - 0.2);
        lay(r * 0.98, r * 2.68, 0, 0.09, half + 0.15);
      }
      if (!walls[l.look]) {
        // moss, or weed, and a broken branch
        const m = end(half * 0.45, 0);
        ball(wood, [m[0], y + l.h - 0.03, m[1]], [0.3, 0.05, 0.16], [P.green, 1], 0, 8);
        const [p, q] = [end(-half * 0.6), end(-half * 0.6 - 0.25, 0.3)];
        tube(wood, [p[0], y + l.h * 0.9, p[1]], [q[0], y + l.h + 0.28, q[1]], 0.035, [[bark, 1]], 6);
      }
      const [sx, sz] = [SHADE[0] * l.h * 0.55, SHADE[1] * l.h * 0.55];
      const [a, b] = [end(-half), end(half)];
      dark([a[0] + sx, a[1] + sz], [b[0] + sx, b[1] + sz], 0.18 + l.h * 0.62, shade);
    }

    /** A post with a flag, its cloth flying the way the wind blows. */
    function flagged([x, z], high, cloth, wood, shade, size = 0.42) {
      const y = ground(x, z);
      tube(wood, [x, y - 0.1, z], [x, y + high, z], 0.035, [[P.white, 1]], 7);
      const wave = (t) => [x + t * size * 0.92, y + high - 0.03 - t * 0.06, z + t * size * 0.35 + Math.sin(t * 5) * 0.035];
      for (let i = 0; i < 4; i++) {
        const [a, b] = [wave(i / 4), wave((i + 1) / 4)];
        const deep = size * 0.72;
        const form = [cloth, 0.92 + 0.08 * (i % 2)];
        S.quad(wood, [[a[0], a[1] - deep, a[2]], [b[0], b[1] - deep, b[2]], b, a], [-0.35, 0.2, 0.92], form);
        S.quad(wood, [a, b, [b[0], b[1] - deep, b[2]], [a[0], a[1] - deep, a[2]]], [0.35, 0.2, -0.92], form);
      }
      dark([x, z], [x + SHADE[0] * high, z + SHADE[1] * high], 0.05, shade);
    }
    /** Flags either side of a fence: red on her right, white on her left. */
    function flags(f, wood, shade) {
      const at = (side, on) => [f.x - Math.sin(f.turn) * side + Math.cos(f.turn) * on, f.z - Math.cos(f.turn) * side - Math.sin(f.turn) * on];
      const wide = f.water ? H.CROSS.ROOM + 0.5 : H.HALF_FENCE + 0.75;
      flagged(at(-wide, f.water ? -2.4 : 0), f.h + 1.35, P.red, wood, shade);
      flagged(at(wide, f.water ? -2.4 : 0), f.h + 1.35, P.white, wood, shade);
    }
    /** Two tall posts with a string of little flags between them, to come home through. */
    function finish(f, half, wood, shade) {
      const at = (side) => [f.x - Math.sin(f.turn) * side, f.z - Math.cos(f.turn) * side];
      const [a, b] = [at(-half), at(half)];
      const high = 3.5;
      for (const [q, cloth] of [[a, P.red], [b, P.white]]) flagged(q, high + 0.6, cloth, wood, shade, 0.7);
      const [ya, yb] = [ground(...a), ground(...b)];
      const on = (t) => [a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t + high - Math.sin(t * Math.PI) * 0.5, a[1] + (b[1] - a[1]) * t];
      const colours = [P.red, P.yellow, P.teal, P.white, P.blue, P.orange];
      const n = [Math.cos(f.turn), 0, -Math.sin(f.turn)];
      const many = 22;
      for (let i = 0; i < many; i++) {
        const [p, q] = [on(i / many), on((i + 1) / many)];
        tube(wood, p, q, 0.012, [[P.dark, 1]], 4);
        const tip = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.3, (p[2] + q[2]) / 2];
        const form = [colours[i % colours.length], 1];
        S.quad(wood, [p, tip, tip, q], n, form);
        S.quad(wood, [q, tip, tip, p], n.map((v) => -v), form);
      }
    }

    // ================================================================ things to see. x is forward, y up, z to the right
    /** Add one made on its own to a group of them, there and turned so. */
    const put = (h, q, x, z, turn = 0) => {
      const [c, n] = [Math.cos(turn), Math.sin(turn)];
      const o = h.pos.length / 3;
      for (let i = 0; i < q.pos.length; i += 3) {
        h.pos.push(x + q.pos[i] * c + q.pos[i + 2] * n, q.pos[i + 1], z - q.pos[i] * n + q.pos[i + 2] * c);
        h.nor.push(q.nor[i] * c + q.nor[i + 2] * n, q.nor[i + 1], -q.nor[i] * n + q.nor[i + 2] * c);
      }
      h.form.push(...q.form);
      h.idx.push(...q.idx.map((k) => k + o));
    };
    const leg = (h, x, z, top, r, c) => tube(h, [x, top, z], [x, 0, z], r, [[c, 1]], 5);
    const MODELS = {
      heron(h) {
        ball(h, [0, 0.66, 0], [0.3, 0.12, 0.11], [P.slate, 1], 0.25);
        ball(h, [-0.28, 0.62, 0], [0.16, 0.05, 0.05], [P.black, 1], 0.2);
        const N = [[0.22, 0.74], [0.36, 0.9], [0.28, 1.06], [0.36, 1.22]];
        for (let i = 1; i < 4; i++) tube(h, [N[i - 1][0], N[i - 1][1], 0], [N[i][0], N[i][1], 0], 0.036, [[P.white, 1]], 7);
        ball(h, [0.4, 1.25, 0], [0.085, 0.045, 0.045], [P.white, 1]);
        tube(h, [0.4, 1.28, 0], [0.2, 1.3, 0], 0.013, [[P.black, 1]], 5);
        tube(h, [0.46, 1.24, 0], [0.7, 1.19, 0], 0.016, [[P.orange, 1]], 5);
        leg(h, 0.02, 0.02, 0.58, 0.014, P.orange);
        tube(h, [0.06, 0.58, -0.04], [0.2, 0.42, -0.04], 0.013, [[P.orange, 1]], 5);
      },
      deer(h) {
        const one = (x, z, down) => {
          const q = heap();
          ball(q, [0, 0.84, 0], [0.44, 0.2, 0.155], [P.brick, 1], -0.05, 12);
          ball(q, [-0.41, 0.88, 0], [0.06, 0.13, 0.11], [P.white, 1]);
          ball(q, [0.3, 0.86, 0], [0.18, 0.2, 0.13], [P.brick, 1]);
          const head = down ? [0.72, 0.42] : [0.6, 1.33];
          tube(q, [0.33, 0.92, 0], [head[0] - 0.08, head[1] - 0.05, 0], 0.075, [[P.brick, 1]], 8);
          ball(q, [head[0], head[1], 0], [0.14, 0.07, 0.062], [P.brick, 1], down ? 0.9 : 0.25);
          ball(q, [head[0] + (down ? 0.09 : 0.13), head[1] - (down ? 0.1 : 0.035), 0], [0.035, 0.03, 0.032], [P.black, 1]);
          for (const s of [-1, 1]) {
            ball(q, [head[0] - 0.09, head[1] + 0.1, s * 0.095], [0.03, 0.095, 0.028], [P.pale, 1], -0.2, 7);
            if (!down) tube(q, [head[0] - 0.04, head[1] + 0.05, s * 0.03], [head[0] - 0.02, head[1] + 0.26, s * 0.07], 0.012, [[P.dark, 1]], 5);
            leg(q, 0.3, s * 0.08, 0.75, 0.026, P.dark);
            leg(q, -0.3, s * 0.08, 0.75, 0.028, P.dark);
          }
          put(h, q, x, z);
        };
        one(0, 0, false);
        one(-1.1, 1.3, true);
      },
      hare(h) {
        ball(h, [-0.04, 0.17, 0], [0.17, 0.16, 0.11], [P.pale, 1], -0.4);
        ball(h, [-0.1, 0.11, 0.08], [0.11, 0.09, 0.05], [P.pale, 1]);
        ball(h, [-0.1, 0.11, -0.08], [0.11, 0.09, 0.05], [P.pale, 1]);
        ball(h, [0.12, 0.36, 0], [0.085, 0.07, 0.06], [P.pale, 1]);
        ball(h, [0.2, 0.34, 0], [0.02, 0.018, 0.02], [P.black, 1], 0, 6);
        for (const s of [-1, 1]) {
          ball(h, [0.06, 0.52, s * 0.035], [0.024, 0.13, 0.026], [P.pale, 1], -0.15, 7);
          ball(h, [0.055, 0.63, s * 0.036], [0.018, 0.035, 0.02], [P.black, 1], -0.15, 6);
          ball(h, [0.15, 0.39, s * 0.05], [0.014, 0.016, 0.01], [P.black, 1], 0, 6);
          leg(h, 0.1, s * 0.05, 0.26, 0.022, P.pale);
        }
        ball(h, [-0.21, 0.12, 0], [0.05, 0.05, 0.04], [P.white, 1], 0, 7);
      },
      fox(h) {
        ball(h, [0, 0.38, 0], [0.32, 0.115, 0.095], [P.orange, 1], 0, 12);
        ball(h, [0.27, 0.36, 0], [0.09, 0.1, 0.075], [P.white, 1]);
        ball(h, [0.38, 0.5, 0], [0.1, 0.085, 0.085], [P.orange, 1]);
        tube(h, [0.43, 0.475, 0], [0.56, 0.45, 0], 0.034, [[P.white, 1]], 7);
        ball(h, [0.57, 0.455, 0], [0.02, 0.018, 0.02], [P.black, 1], 0, 6);
        for (const s of [-1, 1]) {
          ball(h, [0.35, 0.61, s * 0.055], [0.022, 0.06, 0.03], [P.black, 1], -0.1, 6);
          ball(h, [0.46, 0.525, s * 0.05], [0.014, 0.014, 0.01], [P.black, 1], 0, 6);
          leg(h, 0.23, s * 0.055, 0.32, 0.024, P.black);
          leg(h, -0.24, s * 0.055, 0.32, 0.026, P.black);
        }
        ball(h, [-0.47, 0.34, 0], [0.24, 0.075, 0.07], [P.orange, 1], -0.25);
        ball(h, [-0.68, 0.29, 0], [0.09, 0.055, 0.05], [P.white, 1], -0.25);
      },
      sheep(h) {
        const one = (x, z, turn, eats) => {
          const q = heap();
          ball(q, [0, 0.64, 0], [0.44, 0.3, 0.27], [P.white, 1], 0, 12);
          for (const [a, b, c] of [[0.2, 0.86, 0.06], [-0.18, 0.88, -0.05], [-0.36, 0.76, 0.05], [0, 0.9, 0.02]]) ball(q, [a, b, c], [0.17, 0.1, 0.17], [P.white, 1], 0, 8);
          const [hx, hy] = eats ? [0.56, 0.24] : [0.55, 0.78];
          ball(q, [hx, hy, 0], [0.15, 0.09, 0.08], [P.black, 1], eats ? 0.9 : 0.35);
          for (const s of [-1, 1]) {
            ball(q, [hx - 0.09, hy + 0.05, s * 0.11], [0.03, 0.025, 0.07], [P.black, 1], 0, 6);
            leg(q, 0.24, s * 0.12, 0.42, 0.032, P.black);
            leg(q, -0.24, s * 0.12, 0.42, 0.032, P.black);
          }
          put(h, q, x, z, turn);
        };
        one(0, 0, 0.3, false);
        one(-1.7, 1.1, 2.2, true);
        one(0.9, 2.2, -1.1, true);
        one(-2.4, -1.4, 0.9, true);
      },
      scarecrow(h) {
        tube(h, [0, -0.1, 0], [0, 1.75, 0], 0.045, [[P.dark, 1]], 7);
        tube(h, [0, 1.38, -0.75], [0, 1.44, 0.75], 0.04, [[P.dark, 1]], 7);
        ball(h, [0, 1.12, 0], [0.17, 0.36, 0.24], [P.blue, 1]);
        for (const s of [-1, 1]) {
          tube(h, [0, 1.36, s * 0.12], [0, 1.4 + s * 0.02, s * 0.6], 0.085, [[P.blue, 1]], 8);
          for (let i = -1; i < 2; i++) tube(h, [0, 1.42, s * 0.62], [i * 0.07, 1.36, s * 0.8], 0.012, [[P.straw, 1]], 4);
        }
        ball(h, [0, 0.78, 0], [0.19, 0.12, 0.25], [P.red, 1]);
        ball(h, [0, 1.68, 0], [0.13, 0.16, 0.13], [P.straw, 1]);
        for (const s of [-1, 1]) ball(h, [0.115, 1.71, s * 0.05], [0.02, 0.022, 0.018], [P.black, 1], 0, 6);
        tube(h, [0, 1.79, 0], [0, 1.815, 0], 0.27, [[P.plum, 1]], 14);
        tube(h, [0, 1.81, 0], [0, 2.0, 0], 0.14, [[P.yellow, 1], [P.plum, 1], [P.plum, 1]], 12);
      },
      hives(h) {
        [[0, -1, P.white], [0.15, 0, P.yellow], [-0.05, 1.05, P.teal]].forEach(([x, z, c], i) => {
          for (const s of [-1, 1]) box(h, [x, 0.14, z + s * 0.2], [0.42, 0.28, 0.06], [P.dark, 0.8]);
          for (let k = 0; k < 2 + (i % 2); k++) box(h, [x, 0.42 + k * 0.27, z], [0.5, 0.25, 0.5], [c, 1]);
          const top = 0.42 + (1 + (i % 2)) * 0.27 + 0.13;
          box(h, [x, top + 0.05, z], [0.6, 0.1, 0.6], [P.slate, 1]);
          box(h, [x + 0.26, 0.33, z], [0.04, 0.03, 0.24], [P.black, 0.7]);
        });
      },
      stone(h) {
        ball(h, [0, 0.95, 0], [0.34, 1.35, 0.62], [P.stone, 1], 0.06, 12);
        ball(h, [0.1, 0.15, 0.7], [0.3, 0.25, 0.35], [P.stone, 1]);
        // a horse in a few white strokes, on the side that faces the path
        const at = (y, z) => [0.02 + 0.36 * Math.sqrt(Math.max(0, 1 - ((y - 0.95) / 1.35) ** 2 - (z / 0.62) ** 2)) + (y - 0.95) * 0.06, y, z];
        for (const l of [[[1.3, 0.3], [1.36, 0.05], [1.3, -0.18], [1.52, -0.32], [1.46, -0.42]], [[1.3, 0.28], [1.02, 0.34]], [[1.33, 0.18], [1.05, 0.16]], [[1.31, -0.1], [1.04, -0.08]], [[1.3, -0.18], [1.08, -0.26]], [[1.33, 0.3], [1.22, 0.42]]]) for (let i = 1; i < l.length; i++) tube(h, at(...l[i - 1]), at(...l[i]), 0.026, [[P.white, 1]], 5);
      },
      swing(h, leaves) {
        tube(h, [0, 0, -1.9], [0, 3.6, -1.7], 0.2, [[P.dark, 1]], 9);
        tube(h, [0, 3.05, -1.75], [0, 3.3, 1.2], 0.1, [[P.dark, 1]], 8);
        for (const [x, y, z, r] of [[0, 4.4, -1.9, 1.3], [0.6, 4.1, -0.8, 1], [-0.7, 4, -1, 1.05], [0.1, 4.2, 0.4, 0.95], [0, 5.2, -1.4, 1]]) clump(leaves, x, y, z, r, [0, 4.4, z * 0.4, 1.7], r * 9);
        for (const s of [-1, 1]) tube(h, [0, 3.2, 0.35 + s * 0.24], [0.25, 0.62, 0.35 + s * 0.2], 0.014, [[P.straw, 1]], 5);
        box(h, [0.25, 0.6, 0.35], [0.2, 0.04, 0.6], [P.red, 1]);
      },
      owl(h) {
        tube(h, [0, -0.1, 0], [0, 1.3, 0], 0.07, [[P.dark, 1]], 7);
        ball(h, [0, 1.5, 0], [0.11, 0.2, 0.12], [P.straw, 1]);
        ball(h, [0.05, 1.48, 0], [0.09, 0.17, 0.09], [P.white, 1]);
        ball(h, [0.04, 1.71, 0], [0.1, 0.1, 0.12], [P.straw, 1]);
        for (const s of [-1, 1]) {
          ball(h, [0.1, 1.715, s * 0.045], [0.045, 0.075, 0.055], [P.white, 1], 0, 8);
          ball(h, [0.142, 1.725, s * 0.04], [0.012, 0.016, 0.016], [P.black, 1], 0, 6);
        }
        tube(h, [0.14, 1.7, 0], [0.16, 1.66, 0], 0.012, [[P.orange, 1]], 5);
      },
      boat(h) {
        ball(h, [0, 0.12, 0], [1.6, 0.52, 0.62], [P.blue, 1], 0, 16);
        tube(h, [-1.4, 0.42, 0], [1.4, 0.42, 0], 0.05, [[P.white, 1]], 6);
        ball(h, [0, 0.1, 0], [1.64, 0.07, 0.66], [P.white, 1], 0, 16);
        tube(h, [-0.6, 0.02, 0.95], [1.5, 0.06, 1.15], 0.025, [[P.pale, 1]], 6);
        box(h, [1.6, 0.07, 1.16], [0.5, 0.02, 0.16], [P.pale, 1], -0.09);
      },
      mill(h) {
        for (let i = 0; i < 6; i++) tube(h, [0, i * 1.6 - 0.4, 0], [0, i * 1.6 + 1.22, 0], 2.5 - i * 0.2, [[P.white, 1]], 16);
        ball(h, [0, 9.3, 0], [1.6, 1.5, 1.6], [P.slate, 1], 0, 14);
        tube(h, [1.2, 9.6, 0], [2.3, 9.7, 0], 0.16, [[P.dark, 1]], 7);
        tube(h, [2.15, 9.7, 0], [2.2, 11.8, 0.5], 0.09, [[P.dark, 1]], 5);
        tube(h, [2.15, 9.7, 0], [2.2, 8.9, -1.5], 0.09, [[P.dark, 1]], 5);
        for (const [y, z] of [[1.1, 0], [4.4, 0.4], [6.9, -0.2]]) box(h, [2.42 - y * 0.125, y, z], [0.2, y < 2 ? 2 : 0.9, y < 2 ? 1 : 0.65], [y < 2 ? P.green : P.gloom, 1]);
      },
      cairn(h) {
        const R = [[0, 0.16, 0, 0.5], [0.42, 0.14, 0.2, 0.36], [-0.35, 0.14, 0.32, 0.38], [0.1, 0.14, -0.45, 0.4], [0.1, 0.46, 0.08, 0.38], [-0.2, 0.44, -0.1, 0.32], [0.05, 0.72, 0, 0.28], [0, 0.94, 0.03, 0.2], [0.02, 1.1, 0, 0.13]];
        R.forEach(([x, y, z, r], i) => ball(h, [x, y, z], [r, r * 0.52, r * 0.85], [i % 3 === 1 ? P.slate : P.stone, 1], (i % 3) * 0.12 - 0.1, 9));
      },
      kite(h, leaves) {
        tube(h, [0, 0, 0], [0, 3.8, 0], 0.18, [[P.dark, 1]], 8);
        for (const [x, y, z, r] of [[0, 4.6, 0, 1.4], [0.7, 4, 0.8, 1], [-0.7, 4.1, -0.7, 1.1], [0.2, 4.2, -1, 1], [0, 5.5, 0.2, 1]]) clump(leaves, x, y, z, r, [0, 4.4, z * 0.4, 1.7], r * 9);
        const c = [1.45, 4.3, 0.1];
        S.quad(h, [[c[0], c[1] + 0.62, c[2]], [c[0] + 0.05, c[1] + 0.12, c[2] + 0.42], [c[0], c[1] - 0.6, c[2]], [c[0] + 0.05, c[1] + 0.12, c[2] - 0.42]], [1, 0.1, 0], [P.red, 1]);
        tube(h, [c[0] + 0.03, c[1] + 0.62, c[2]], [c[0] + 0.03, c[1] - 0.6, c[2]], 0.02, [[P.white, 1]], 5);
        for (let i = 0; i < 5; i++) ball(h, [c[0] + 0.05, c[1] - 0.8 - i * 0.24, c[2] + Math.sin(i * 1.4) * 0.12], [0.03, 0.05, 0.09], [i % 2 ? P.yellow : P.white, 1], 0, 6);
      },
    };
    Object.assign(MODELS, {
      buzzard(h) {
        tube(h, [0, -0.1, 0], [0, 1.25, 0], 0.06, [[P.pale, 1]], 6);
        ball(h, [0, 1.47, 0], [0.13, 0.25, 0.14], [P.dark, 1], -0.15, 10);
        ball(h, [0.07, 1.47, 0], [0.09, 0.19, 0.1], [P.straw, 1], -0.15);
        ball(h, [0.05, 1.75, 0], [0.095, 0.09, 0.085], [P.dark, 1]);
        tube(h, [0.12, 1.75, 0], [0.18, 1.7, 0], 0.018, [[P.yellow, 1]], 5);
        for (const s of [-1, 1]) {
          ball(h, [0.12, 1.78, s * 0.05], [0.014, 0.014, 0.012], [P.black, 1], 0, 6);
          ball(h, [-0.04, 1.42, s * 0.12], [0.1, 0.23, 0.05], [P.brick, 1], -0.2, 8);
          leg(h, 0.05, s * 0.05, 1.27, 0.02, P.yellow);
        }
        ball(h, [-0.11, 1.17, 0], [0.05, 0.14, 0.09], [P.dark, 1], -0.2, 8);
      },
      balloon(h) {
        const y = 26;
        const R = [[0.35, -4.4], [1.5, -3.2], [2.7, -1.6], [3.4, 0.2], [3.3, 1.8], [2.4, 3.1], [1.1, 3.8], [0.05, 4]];
        const n = 16;
        // in gores, each of one colour
        for (let i = 0; i < n; i++) for (let j = 1; j < R.length; j++) {
          const at = (k, a) => [Math.cos((a / n) * 6.283) * R[k][0], y + R[k][1], Math.sin((a / n) * 6.283) * R[k][0]];
          const m = ((i + 0.5) / n) * 6.283;
          const up = (R[j - 1][0] - R[j][0]) / Math.hypot(R[j][0] - R[j - 1][0], R[j][1] - R[j - 1][1]);
          S.quad(h, [at(j - 1, i), at(j, i), at(j, i + 1), at(j - 1, i + 1)], [Math.cos(m) * Math.sqrt(1 - up * up), up, Math.sin(m) * Math.sqrt(1 - up * up)], [[P.red, P.white, P.yellow, P.white][(i + (j > 3 && j < 6 ? 1 : 0)) % 4], 1]);
        }
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tube(h, [a * 0.3, y - 4.4, b * 0.3], [a * 0.42, y - 6, b * 0.42], 0.025, [[P.dark, 1]], 4);
        box(h, [0, y - 6.4, 0], [1, 0.85, 1], [P.straw, 1]);
        box(h, [0, y - 5.95, 0], [1.1, 0.1, 1.1], [P.dark, 1]);
        for (const [z, c] of [[-0.2, P.blue], [0.24, P.red]]) {
          ball(h, [0.1, y - 5.75, z], [0.15, 0.3, 0.17], [c, 1], 0, 8);
          ball(h, [0.1, y - 5.36, z], [0.1, 0.12, 0.1], [P.skin, 1], 0, 8);
        }
        tube(h, [0.1, y - 5.65, 0.35], [0.2, y - 5.1, 0.62], 0.05, [[P.red, 1]], 6);
      },
      hut(h) {
        box(h, [0, 1.55, 0], [2, 1.6, 3.6], [P.green, 1]);
        for (const z of [-1.4, 0, 1.4]) box(h, [1.01, 1.55, z], [0.04, 1.6, 0.05], [P.white, 0.95]);
        // a tin roof, bent over it
        for (let i = 0; i < 6; i++) {
          const at = (k) => [Math.cos(Math.PI * (k / 6)) * 1.14, 2.32 + Math.sin(Math.PI * (k / 6)) * 0.52];
          const [p, q] = [at(i), at(i + 1)];
          const m = Math.PI * ((i + 0.5) / 6);
          S.quad(h, [[p[0], p[1], -1.95], [p[0], p[1], 1.95], [q[0], q[1], 1.95], [q[0], q[1], -1.95]], [Math.cos(m), Math.sin(m), 0], [P.slate, 1]);
        }
        for (const s of [-1, 1]) {
          ball(h, [0, 2.33, s * 1.84], [1, 0.46, 0.03], [P.green, 0.95], 0, 14);
          for (const x of [-0.95, 0.95]) {
            const o = x + 0.12 * Math.sign(x);
            tube(h, [x, 0.42, s * 1.15], [o, 0.42, s * 1.15], 0.42, [[P.dark, 1]], 14);
            tube(h, [o, 0.42, s * 1.15], [o + 0.02 * Math.sign(x), 0.42, s * 1.15], 0.31, [[P.red, 1]], 12);
          }
        }
        box(h, [1.02, 1.45, -0.7], [0.06, 1.35, 0.75], [P.red, 1]);
        box(h, [1.02, 1.75, 0.75], [0.06, 0.6, 0.7], [P.white, 1]);
        box(h, [1.05, 1.75, 0.75], [0.04, 0.48, 0.58], [P.gloom, 1]);
        for (let i = 0; i < 3; i++) box(h, [1.25 + i * 0.22, 0.6 - i * 0.2, -0.7], [0.26, 0.06, 0.7], [P.pale, 1]);
        tube(h, [-0.3, 2.6, 1.2], [-0.3, 3.35, 1.2], 0.07, [[P.black, 1]], 7);
        tube(h, [-0.3, 3.35, 1.2], [-0.3, 3.42, 1.2], 0.12, [[P.black, 1]], 8);
      },
      beacon(h) {
        for (const a of [0.5, 2.6, 4.7]) tube(h, [Math.cos(a) * 0.75, -0.1, Math.sin(a) * 0.75], [0, 2.3, 0], 0.05, [[P.dark, 1]], 6);
        tube(h, [0, 0, 0], [0, 3.4, 0], 0.075, [[P.dark, 1]], 8);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.283;
          tube(h, [Math.cos(a) * 0.16, 3.35, Math.sin(a) * 0.16], [Math.cos(a) * 0.42, 4, Math.sin(a) * 0.42], 0.022, [[P.black, 1]], 5);
          const b = a + 6.283 / 8;
          for (const [r, y] of [[0.42, 4], [0.29, 3.68]]) tube(h, [Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y, Math.sin(b) * r], 0.02, [[P.black, 1]], 5);
          tube(h, [Math.cos(a * 3) * 0.2, 3.5, Math.sin(a * 3) * 0.2], [-Math.cos(a * 3 + 0.4) * 0.24, 4.2 + (i % 3) * 0.1, -Math.sin(a * 3 + 0.4) * 0.24], 0.04, [[P.straw, 1]], 5);
        }
      },
      picnic(h) {
        for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) box(h, [-0.75 + i * 0.3, 0.03, -0.75 + j * 0.3], [0.3, 0.03, 0.3], [(i + j) % 2 ? P.red : P.white, 1]);
        box(h, [-0.35, 0.21, 0.35], [0.34, 0.32, 0.55], [P.straw, 1], 0.3);
        box(h, [-0.52, 0.46, 0.3], [0.05, 0.3, 0.55], [P.straw, 0.95], 0.3);
        tube(h, [0.15, 0.04, 0.5], [0.15, 0.3, 0.5], 0.045, [[P.green, 1]], 8);
        tube(h, [0.15, 0.3, 0.5], [0.15, 0.4, 0.5], 0.018, [[P.green, 1]], 6);
        tube(h, [0.3, 0.05, -0.2], [0.3, 0.13, -0.2], 0.19, [[P.pale, 1]], 14);
        ball(h, [0.3, 0.15, -0.2], [0.15, 0.09, 0.15], [P.brick, 1], 0, 10);
        for (const z of [-0.6, 0.05]) tube(h, [0.62, 0.05, z], [0.62, 0.065, z], 0.12, [[P.white, 1]], 12);
        ball(h, [-0.1, 0.09, -0.5], [0.05, 0.05, 0.05], [P.red, 1], 0, 7);
        ball(h, [0.03, 0.09, -0.58], [0.05, 0.05, 0.05], [P.red, 1], 0, 7);
      },
      waders(h) {
        [[0, 0, 0.2], [-0.8, 0.7, 1.2], [0.4, 1.3, -0.5], [-1.3, -0.6, 0.4], [-0.3, -1.4, 2.4], [0.9, -0.8, 0]].forEach(([x, z, turn], i) => {
          const q = heap();
          ball(q, [0, 0.32, 0], [0.19, 0.1, 0.09], [P.white, 1], 0.05);
          ball(q, [-0.02, 0.365, 0], [0.2, 0.08, 0.085], [P.black, 1], 0.05);
          const low = i % 3 === 2;
          const [hx, hy] = low ? [0.24, 0.27] : [0.17, 0.5];
          tube(q, [0.12, 0.38, 0], [hx, hy, 0], 0.05, [[P.black, 1]], 7);
          ball(q, [hx, hy, 0], [0.065, 0.055, 0.05], [P.black, 1], 0, 8);
          tube(q, [hx + 0.05, hy, 0], [hx + 0.22, hy - (low ? 0.14 : 0.03), 0], 0.015, [[P.orange, 1]], 5);
          leg(q, 0.01, 0.03, 0.26, 0.012, P.orange);
          leg(q, -0.02, -0.03, 0.26, 0.012, P.orange);
          put(h, q, x, z, turn);
        });
      },
      seal(h) {
        // on a rock of its own
        ball(h, [0, 0.05, 0], [1.1, 0.62, 0.8], [P.slate, 1], 0.05, 12);
        ball(h, [-0.9, -0.1, 0.5], [0.7, 0.5, 0.6], [P.slate, 0.95], 0, 10);
        ball(h, [-0.1, 0.78, 0], [0.62, 0.23, 0.26], [P.stone, 1], 0.12, 12);
        ball(h, [0.36, 0.98, 0], [0.26, 0.26, 0.2], [P.stone, 1], 0.5, 10);
        ball(h, [0.54, 1.2, 0], [0.17, 0.14, 0.14], [P.stone, 1], 0, 10);
        ball(h, [0.69, 1.16, 0], [0.07, 0.06, 0.08], [P.white, 1], 0, 8);
        ball(h, [0.75, 1.185, 0], [0.022, 0.02, 0.03], [P.black, 1], 0, 6);
        for (const s of [-1, 1]) {
          ball(h, [0.64, 1.245, s * 0.07], [0.022, 0.026, 0.02], [P.black, 1], 0, 6);
          ball(h, [0.32, 0.72, s * 0.24], [0.16, 0.035, 0.09], [P.slate, 1], -0.2, 8);
          ball(h, [-0.72, 0.72, s * 0.09], [0.15, 0.03, 0.08], [P.slate, 1], -0.2, 8);
        }
      },
      castle(h) {
        const C = P.straw;
        ball(h, [0, 0, 0], [0.75, 0.16, 0.75], [C, 0.95], 0, 14);
        for (const [x, z] of [[-0.36, -0.36], [0.36, -0.36], [0.36, 0.36], [-0.36, 0.36]]) {
          tube(h, [x, 0.05, z], [x, 0.42, z], 0.13, [[C, 1]], 10);
          for (let i = 0; i < 4; i++) box(h, [x + Math.cos(i * 1.57) * 0.09, 0.45, z + Math.sin(i * 1.57) * 0.09], [0.06, 0.07, 0.06], [C, 1]);
        }
        for (const s of [-1, 1]) {
          box(h, [0, 0.2, s * 0.36], [0.6, 0.26, 0.09], [C, 1]);
          box(h, [s * 0.36, 0.2, 0], [0.09, 0.26, 0.6], [C, 1]);
        }
        tube(h, [0, 0.05, 0], [0, 0.66, 0], 0.19, [[C, 1]], 12);
        box(h, [0.41, 0.16, 0], [0.02, 0.17, 0.13], [P.dark, 1]);
        tube(h, [0, 0.66, 0], [0, 1.02, 0], 0.012, [[P.dark, 1]], 5);
        S.quad(h, [[0, 1.02, 0], [0, 0.84, 0], [0, 0.87, 0.24], [0, 0.97, 0.24]], [1, 0, 0], [P.red, 1]);
        S.quad(h, [[0, 1.02, 0], [0, 0.97, 0.24], [0, 0.87, 0.24], [0, 0.84, 0]], [-1, 0, 0], [P.red, 1]);
        // the crab, and a bucket
        ball(h, [0.95, 0.06, 0.3], [0.08, 0.045, 0.11], [P.orange, 1], 0, 8);
        for (const s of [-1, 1]) ball(h, [1.04, 0.07, 0.3 + s * 0.11], [0.045, 0.03, 0.03], [P.orange, 1], 0, 6);
        tube(h, [0.7, 0, -0.7], [0.7, 0.24, -0.7], 0.12, [[P.blue, 1]], 10);
      },
      huts(h) {
        [[P.red, -4.6], [P.white, -2.3], [P.teal, 0], [P.yellow, 2.3], [P.blue, 4.6]].forEach(([c, z], i) => {
          box(h, [0, 0.1, z], [2.5, 0.35, 1.9], [P.pale, 0.9]);
          box(h, [0, 1.2, z], [2.1, 1.9, 1.7], [c, 1]);
          // white stripes on every other one, a door, and a roof with a point
          if (i % 2 === 0) for (const s of [-0.62, -0.3, 0.3, 0.62]) box(h, [1.06, 1.2, z + s], [0.02, 1.9, 0.12], [P.white, 1]);
          box(h, [1.08, 1, z], [0.05, 1.45, 0.62], [i === 1 ? P.blue : P.white, 1]);
          box(h, [1.11, 1, z], [0.03, 1.3, 0.05], [P.dark, 0.8]);
          const top = 2.95;
          for (const x of [1.05, -1.05]) S.quad(h, x > 0 ? [[x, 2.1, z - 0.85], [x, top - 0.1, z], [x, top - 0.1, z], [x, 2.1, z + 0.85]] : [[x, 2.1, z + 0.85], [x, top - 0.1, z], [x, top - 0.1, z], [x, 2.1, z - 0.85]], [Math.sign(x), 0, 0], [c, 1]);
          for (const s of [-1, 1]) {
            const [e, f] = [[2.02, z + s * 1], [top, z]];
            const up = [0, 1 / 1.37, (s * 0.93) / 1.37];
            const q = [[1.3, e[0], e[1]], [1.3, f[0], f[1]], [-1.2, f[0], f[1]], [-1.2, e[0], e[1]]];
            S.quad(h, s > 0 ? q : q.reverse(), up, [P.slate, 1]);
            tube(h, [1.3, e[0], e[1]], [1.3, f[0], f[1]], 0.06, [[P.white, 1]], 5);
          }
        });
      },
      pots(h) {
        const pot = (x, y, z, turn) => {
          const q = heap();
          box(q, [0, 0.03, 0], [0.8, 0.05, 0.5], [P.dark, 1]);
          for (const a of [-0.36, 0, 0.36]) for (let i = 0; i < 5; i++) {
            const at = (k) => [a, 0.05 + Math.sin(Math.PI * (k / 5)) * 0.36, Math.cos(Math.PI * (k / 5)) * 0.24];
            tube(q, at(i), at(i + 1), 0.022, [[P.straw, 1]], 5);
          }
          for (let i = 0; i <= 5; i++) {
            const a = Math.PI * (i / 5);
            tube(q, [-0.38, 0.05 + Math.sin(a) * 0.36, Math.cos(a) * 0.24], [0.38, 0.05 + Math.sin(a) * 0.36, Math.cos(a) * 0.24], 0.014, [[P.teal, 1]], 4);
          }
          for (let i = 1; i < q.pos.length; i += 3) q.pos[i] += y;
          put(h, q, x, z, turn);
        };
        pot(0, 0, -0.35, 1.5);
        pot(0.05, 0, 0.35, 1.6);
        pot(0, 0, 1.05, 1.45);
        pot(0, 0.42, 0, 1.55);
        pot(0.02, 0.42, 0.7, 1.4);
        pot(0, 0.84, 0.35, 1.7);
        for (const [x, z, c] of [[0.5, -0.2, P.orange], [0.62, 0.15, P.orange], [0.45, 0.9, P.white]]) ball(h, [x, 0.13, z], [0.14, 0.14, 0.14], [c, 1], 0, 9);
        for (let i = 0; i < 12; i++) tube(h, [0.5 + Math.cos(i * 0.9) * 0.2, 0.03 + i * 0.006, 0.5 + Math.sin(i * 0.9) * 0.2], [0.5 + Math.cos(i * 0.9 + 0.9) * 0.2, 0.036 + i * 0.006, 0.5 + Math.sin(i * 0.9 + 0.9) * 0.2], 0.02, [[P.pale, 1]], 5);
      },
      wreck(h) {
        // a keel half sunk in the sand, with what is left of its ribs
        tube(h, [0.3, 0.1, -3.4], [0.1, 0.25, 3.3], 0.16, [[P.dark, 1]], 8);
        tube(h, [0.1, 0.2, 3.2], [0, 2.3, 4.2], 0.13, [[P.dark, 1]], 8);
        [[-2.9, 0.9, 0.4], [-2, 1.5, 0.9], [-1.1, 1.9, 1.7], [-0.2, 1.2, 2.1], [0.7, 2.1, 1.9], [1.6, 2, 1.4], [2.5, 1.7, 1.6]].forEach(([z, a, b]) => {
          for (const [s, high] of [[1, a], [-1, b]]) {
            const P0 = [0.2, 0.15, z];
            const P1 = [0.2 + s * 0.85, 0.35, z];
            const P2 = [0.2 + s * 1.15, 0.35 + high * 0.55, z + 0.03];
            const P3 = [0.2 + s * 1.05, 0.35 + high, z + 0.08];
            tube(h, P0, P1, 0.085, [[P.dark, 1]], 6);
            tube(h, P1, P2, 0.08, [[P.dark, 1]], 6);
            tube(h, P2, P3, 0.07, [[P.dark, 1]], 6);
          }
        });
        for (const y of [0.75, 1.1]) tube(h, [1.3, y, -0.3], [1.28, y + 0.05, 2.6], 0.05, [[P.pale, 1]], 5);
      },
      sail(h) {
        ball(h, [0, 0.25, 0], [3, 0.75, 0.95], [P.dark, 1], 0, 16);
        tube(h, [-2.7, 0.85, 0], [2.8, 0.95, 0], 0.09, [[P.white, 1]], 6);
        tube(h, [0.5, 0.5, 0], [0.5, 7.4, 0], 0.08, [[P.pale, 1]], 7);
        for (const s of [1, -1]) {
          const turn = (q) => (s > 0 ? q : q.reverse());
          S.quad(h, turn([[0.4, 1.4, s * 0.03], [-2.9, 1.7, s * 0.03], [-1.9, 6.4, s * 0.03], [0.4, 5.6, s * 0.03]]), [0, 0, s], [P.red, 1]);
          S.quad(h, turn([[0.62, 6.4, s * 0.03], [0.62, 1.6, s * 0.03], [3.3, 1.2, s * 0.03], [3.3, 1.2, s * 0.03]]), [0, 0, s], [P.brick, 1]);
        }
        tube(h, [0.5, 5.4, 0], [-1.95, 6.5, 0], 0.06, [[P.pale, 1]], 6);
        ball(h, [-1.7, 1.15, 0], [0.22, 0.4, 0.24], [P.yellow, 1], 0, 8);
        ball(h, [-1.7, 1.62, 0], [0.15, 0.17, 0.15], [P.skin, 1], 0, 8);
      },
      lighthouse(h) {
        ball(h, [0, 0, 0], [4.4, 1.1, 4.2], [P.stone, 1], 0, 14);
        for (let i = 0; i < 7; i++) tube(h, [0, 0.4 + i * 1.75, 0], [0, 2.15 + i * 1.75, 0], 1.9 - i * 0.13, [[i % 2 ? P.red : P.white, 1]], 18);
        const y = 12.65;
        tube(h, [0, y, 0], [0, y + 0.22, 0], 1.6, [[P.black, 1]], 18);
        for (let i = 0; i < 10; i++) {
          const [a, b] = [(i / 10) * 6.283, ((i + 1) / 10) * 6.283];
          tube(h, [Math.cos(a) * 1.5, y + 0.2, Math.sin(a) * 1.5], [Math.cos(a) * 1.5, y + 0.95, Math.sin(a) * 1.5], 0.04, [[P.black, 1]], 5);
          tube(h, [Math.cos(a) * 1.5, y + 0.95, Math.sin(a) * 1.5], [Math.cos(b) * 1.5, y + 0.95, Math.sin(b) * 1.5], 0.04, [[P.black, 1]], 5);
        }
        tube(h, [0, y + 0.2, 0], [0, y + 1.9, 0], 0.85, [[P.yellow, 1]], 14);
        for (let i = 0; i < 8; i++) tube(h, [Math.cos(i * 0.785) * 0.87, y + 0.2, Math.sin(i * 0.785) * 0.87], [Math.cos(i * 0.785) * 0.87, y + 1.9, Math.sin(i * 0.785) * 0.87], 0.05, [[P.black, 1]], 5);
        ball(h, [0, y + 1.9, 0], [1.05, 0.75, 1.05], [P.red, 1], 0, 14);
        tube(h, [0, y + 2.5, 0], [0, y + 3.4, 0], 0.05, [[P.black, 1]], 5);
        box(h, [1.88, 1.5, 0], [0.2, 2, 1], [P.green, 1]);
        for (const u of [4.6, 8.1]) box(h, [1.75 - u * 0.07, u, 0.3], [0.2, 0.8, 0.55], [P.gloom, 1]);
        // the keeper's house
        box(h, [-1, 1.5, 4.4], [3, 2.4, 3.4], [P.white, 1]);
        for (const s of [-1, 1]) {
          const q = [[-1 + s * 1.75, 2.6, 6.3], [-1 + s * 1.75, 2.6, 2.5], [-1, 3.9, 2.5], [-1, 3.9, 6.3]];
          S.quad(h, s > 0 ? q : q.reverse(), [s * 0.6, 0.8, 0], [P.slate, 1]);
        }
        for (const z of [3.7, 5.2]) box(h, [0.52, 1.6, z], [0.06, 0.8, 0.6], [P.gloom, 1]);
      },
    });
    // the Chase
    Object.assign(MODELS, {
      fallow(h) {
        // four of the herd: spots, a black line down the tail, and one with palms for antlers
        const one = (x, z, turn, down, buck) => {
          const q = heap();
          const coat = P.brick;
          ball(q, [0, 0.9, 0], [0.5, 0.215, 0.17], [coat, 1], -0.04, 12);
          ball(q, [0.32, 0.93, 0], [0.2, 0.23, 0.145], [coat, 1]);
          ball(q, [-0.05, 0.79, 0], [0.36, 0.12, 0.13], [P.white, 0.9]);
          ball(q, [-0.47, 0.93, 0], [0.06, 0.14, 0.12], [P.white, 1]);
          tube(q, [-0.5, 1.04, 0], [-0.56, 0.78, 0], 0.028, [[P.black, 1]], 5);
          for (let i = 0; i < 9; i++) for (const s of [-1, 1]) ball(q, [-0.34 + (i % 5) * 0.16, 0.95 + (i > 4 ? 0.075 : 0), s * (i > 4 ? 0.118 : 0.158)], [0.024, 0.02, 0.014], [P.white, 1], 0, 5);
          const head = down ? [0.8, 0.38] : [0.64, 1.4];
          tube(q, [0.36, 1, 0], [head[0] - 0.08, head[1] - 0.05, 0], 0.085, [[coat, 1]], 8);
          ball(q, [head[0], head[1], 0], [0.15, 0.075, 0.066], [coat, 1], down ? 0.9 : 0.25);
          ball(q, [head[0] + (down ? 0.09 : 0.14), head[1] - (down ? 0.11 : 0.04), 0], [0.036, 0.032, 0.034], [P.black, 1]);
          for (const s of [-1, 1]) {
            ball(q, [head[0] - 0.1, head[1] + 0.09, s * 0.11], [0.032, 0.09, 0.03], [P.pale, 1], -0.2, 7);
            if (buck) {
              tube(q, [head[0] - 0.05, head[1] + 0.06, s * 0.04], [head[0] - 0.24, head[1] + 0.34, s * 0.2], 0.018, [[P.pale, 1]], 6);
              tube(q, [head[0] - 0.09, head[1] + 0.12, s * 0.07], [head[0] + 0.08, head[1] + 0.24, s * 0.12], 0.013, [[P.pale, 1]], 5);
              ball(q, [head[0] - 0.24, head[1] + 0.49, s * 0.25], [0.12, 0.2, 0.022], [P.pale, 1], 0.4, 9);
              for (let i = 0; i < 4; i++) tube(q, [head[0] - 0.33 + i * 0.02, head[1] + 0.4 + i * 0.09, s * 0.25], [head[0] - 0.46 + i * 0.04, head[1] + 0.46 + i * 0.1, s * 0.26], 0.012, [[P.pale, 1]], 4);
            }
            leg(q, 0.33, s * 0.09, 0.8, 0.028, P.pale);
            leg(q, -0.34, s * 0.09, 0.8, 0.031, P.pale);
          }
          put(h, q, x, z, turn);
        };
        one(0, 0, 0, false, true);
        one(-1.7, 1.3, 0.5, true, false);
        one(-0.8, -1.9, -0.4, true, false);
        one(-3, -0.6, 2.6, false, false);
      },
      adder(h) {
        // a coil in the sun, with the zigzag down its back
        const at = (k) => {
          const a = k * 0.42;
          const r = 0.33 - k * 0.0062;
          return [Math.cos(a) * r, 0.05 + (k > 24 ? (k - 24) * 0.011 : 0), Math.sin(a) * r * 0.86];
        };
        for (let k = 0; k < 34; k++) {
          tube(h, at(k), at(k + 1), 0.042 - (k < 7 ? (7 - k) * 0.0045 : 0), [[P.straw, 1]], 7);
          const [a, b] = [at(k), at(k + 1)];
          tube(h, [a[0] * (k % 2 ? 0.97 : 1.04), a[1] + 0.036, a[2] * (k % 2 ? 0.97 : 1.04)], [b[0] * (k % 2 ? 1.04 : 0.97), b[1] + 0.036, b[2] * (k % 2 ? 1.04 : 0.97)], 0.014, [[P.black, 1]], 4);
        }
        const e = at(34);
        ball(h, [e[0] + 0.05, e[1] + 0.02, e[2] + 0.02], [0.062, 0.03, 0.042], [P.straw, 1], 0.1, 8);
        ball(h, [0.05, 0, 0.1], [0.55, 0.035, 0.5], [P.stone, 1], 0, 10);
      },
      woodpecker(h) {
        // on an old ant hill, which is where they eat
        ball(h, [0, 0.02, 0], [0.5, 0.28, 0.46], [P.green, 0.8], 0, 9);
        ball(h, [0, 0.44, 0], [0.15, 0.085, 0.075], [P.green, 1], 0.55);
        ball(h, [-0.13, 0.34, 0], [0.1, 0.03, 0.05], [P.black, 1], 0.7, 7);
        ball(h, [-0.05, 0.42, 0], [0.09, 0.05, 0.08], [P.yellow, 1], 0.6, 7);
        ball(h, [0.12, 0.57, 0], [0.062, 0.055, 0.052], [P.green, 1]);
        ball(h, [0.1, 0.61, 0], [0.06, 0.03, 0.04], [P.red, 1], 0.1, 7);
        tube(h, [0.16, 0.57, 0], [0.28, 0.55, 0], 0.014, [[P.slate, 1]], 5);
        for (const s of [-1, 1]) {
          ball(h, [0.15, 0.575, s * 0.04], [0.02, 0.02, 0.014], [P.black, 1], 0, 6);
          tube(h, [0.02, 0.4, s * 0.04], [0.05, 0.26, s * 0.05], 0.01, [[P.slate, 1]], 4);
        }
      },
      nightjar(h) {
        // along a fallen branch, being bark
        tube(h, [-0.75, 0.14, 0.03], [0.75, 0.2, -0.05], 0.085, [[P.dark, 1]], 8);
        tube(h, [0.3, 0.2, 0], [0.55, 0.48, 0.2], 0.03, [[P.dark, 1]], 5);
        ball(h, [-0.05, 0.3, 0], [0.19, 0.065, 0.07], [P.pale, 1], 0.06);
        ball(h, [-0.2, 0.28, 0], [0.16, 0.025, 0.04], [P.dark, 1], 0.08, 7);
        ball(h, [0.13, 0.33, 0], [0.06, 0.05, 0.055], [P.pale, 1], 0, 8);
        for (const s of [-1, 1]) {
          ball(h, [0.15, 0.34, s * 0.042], [0.016, 0.008, 0.012], [P.black, 1], 0, 5);
          for (let i = 0; i < 3; i++) ball(h, [-0.12 + i * 0.08, 0.335, s * 0.045], [0.02, 0.014, 0.014], [i % 2 ? P.white : P.dark, 1], 0, 5);
        }
        tube(h, [0.18, 0.32, 0], [0.205, 0.315, 0], 0.008, [[P.black, 1]], 4);
      },
      cattle(h) {
        // small shaggy ones, red and black, with wide horns
        const one = (x, z, turn, eats, coat) => {
          const q = heap();
          ball(q, [0, 0.92, 0], [0.78, 0.37, 0.33], [coat, 1], 0, 14);
          ball(q, [0.52, 0.98, 0], [0.34, 0.37, 0.27], [coat, 1]);
          ball(q, [-0.58, 0.96, 0], [0.3, 0.32, 0.29], [coat, 1]);
          for (let i = 0; i < 6; i++) ball(q, [-0.55 + i * 0.24, 0.62, 0], [0.18, 0.13, 0.26], [coat, 0.7], 0, 7);
          const [hx, hy] = eats ? [1.08, 0.42] : [1.1, 1.18];
          tube(q, [0.66, 1.05, 0], [hx - 0.1, hy + 0.05, 0], 0.19, [[coat, 1]], 9);
          ball(q, [hx, hy, 0], [0.24, 0.14, 0.14], [coat, 1], eats ? 1 : 0.4);
          ball(q, [hx + (eats ? 0.1 : 0.19), hy - (eats ? 0.18 : 0.09), 0], [0.08, 0.07, 0.1], [P.skin, 1]);
          ball(q, [hx - 0.04, hy + 0.12, 0], [0.12, 0.09, 0.15], [coat, 1], 0, 7);
          for (const s of [-1, 1]) {
            tube(q, [hx - 0.1, hy + 0.13, s * 0.1], [hx - 0.06, hy + 0.17, s * 0.38], 0.032, [[P.straw, 1]], 6);
            tube(q, [hx - 0.06, hy + 0.17, s * 0.38], [hx + 0.02, hy + 0.34, s * 0.5], 0.022, [[P.straw, 1]], 6);
            ball(q, [hx - 0.13, hy + 0.05, s * 0.21], [0.04, 0.05, 0.1], [coat, 1], 0, 6);
            leg(q, 0.48, s * 0.17, 0.7, 0.07, coat);
            leg(q, -0.56, s * 0.17, 0.7, 0.075, coat);
          }
          tube(q, [-0.85, 1.1, 0], [-0.9, 0.42, 0.04], 0.03, [[coat, 1]], 5);
          ball(q, [-0.9, 0.38, 0.04], [0.05, 0.11, 0.05], [P.black, 1], 0, 6);
          put(h, q, x, z, turn);
        };
        one(0, 0, 0.4, false, P.brick);
        one(-2.9, 1.8, 2.3, true, P.black);
        one(1.4, 3.3, -0.9, true, P.brick);
      },
      squirrel(h) {
        tube(h, [0, -0.1, 0], [0, 0.34, 0], 0.24, [[P.dark, 1]], 10);
        tube(h, [0, 0.33, 0], [0, 0.35, 0], 0.2, [[P.straw, 1]], 10);
        ball(h, [0, 0.46, 0], [0.075, 0.11, 0.065], [P.slate, 1], 0.2);
        ball(h, [0.045, 0.45, 0], [0.045, 0.08, 0.05], [P.white, 1], 0.2, 7);
        ball(h, [0.06, 0.61, 0], [0.062, 0.05, 0.046], [P.slate, 1]);
        const T = [[-0.08, 0.38], [-0.17, 0.46], [-0.17, 0.6], [-0.11, 0.7], [-0.18, 0.77]];
        for (let i = 1; i < T.length; i++) ball(h, [(T[i][0] + T[i - 1][0]) / 2, (T[i][1] + T[i - 1][1]) / 2, 0], [0.06, 0.085, 0.055], [P.slate, 1], 0, 7);
        for (const s of [-1, 1]) {
          ball(h, [0.045, 0.665, s * 0.028], [0.012, 0.026, 0.014], [P.slate, 1], 0, 5);
          ball(h, [0.09, 0.62, s * 0.034], [0.012, 0.012, 0.009], [P.black, 1], 0, 5);
          tube(h, [0.05, 0.52, s * 0.04], [0.11, 0.53, s * 0.015], 0.014, [[P.slate, 1]], 5);
          ball(h, [0.03, 0.37, s * 0.05], [0.07, 0.025, 0.028], [P.slate, 1], 0, 6);
        }
        ball(h, [0.12, 0.535, 0], [0.022, 0.024, 0.022], [P.brick, 1], 0, 6);
      },
    });
    // stood in the water: at its height, whatever the ground does
    const AFLOAT = new Set(['seal', 'sail']);
    const BIRDS = new Set(['heron', 'buzzard', 'waders', 'woodpecker']);
    const SHADOW = { buzzard: 0.14, balloon: 0, hut: 1.3, beacon: 0.25, picnic: 0.6, waders: 0.35, seal: 0, castle: 0.55, huts: 1.6, pots: 0.7, wreck: 0.9, sail: 0, lighthouse: 1.7, heron: 0.3, deer: 0.5, hare: 0.2, fox: 0.32, sheep: 0.5, scarecrow: 0.35, hives: 0.7, stone: 0.6, swing: 1.8, owl: 0.12, boat: 1.1, mill: 2.4, cairn: 0.6, kite: 1.8, fallow: 0.9, adder: 0, woodpecker: 0.3, nightjar: 0.2, cattle: 1.1, squirrel: 0.2 };
    let shown = [];
    /** What is about today. */
    function about(sights) {
      for (const s of shown) {
        for (const m of [s.green, s.mesh, s.under]) if (m) S.drop(m);
      }
      shown = sights.map((q) => {
        const h = heap();
        const leaves = heap();
        MODELS[q.what](h, leaves);
        const mesh = make('wood', h);
        const green = leaves.idx.length ? make('leaf', leaves, mesh) : null;
        // most things face the path, animals stand side on to it
        const p = facing(q);
        const to = Math.atan2(-(p.z - q.z), p.x - q.x);
        mesh.rotation.y = to + ({ deer: 1.1, fox: 1.4, heron: 1.2, hare: 0.5, boat: 1.2, sail: 1.7, seal: 0.4, waders: 0.9, wreck: 0.5, fallow: 1, cattle: 0.8, nightjar: 1.4, woodpecker: 1, squirrel: 0.4 }[q.what] || 0);
        mesh.position.set(q.x, AFLOAT.has(q.what) ? 0 : ground(q.x, q.z) - (q.what === 'heron' ? 0.05 : 0.02), q.z);
        const d = heap();
        const r = SHADOW[q.what];
        const up = { swing: 4, kite: 4.4, mill: 5, scarecrow: 1.2, owl: 0.9, buzzard: 1.2, beacon: 2.6, hut: 2, huts: 1.8, wreck: 1, lighthouse: 5 }[q.what] || r;
        if (r) dark([q.x, q.z], [q.x + SHADE[0] * up * 1.4, q.z + SHADE[1] * up * 1.4], r, d);
        const under = r ? make(soil, d) : null;
        return { q, mesh, under, green, run: 0 };
      });
      paint.scenery(shown.flatMap((s) => [s.mesh, s.under, s.green].filter(Boolean)));
    }
    /** It has heard the horse: off it goes, away from there. */
    function flee(q, from) {
      const s = shown.find((x) => x.q === q);
      if (!s) return;
      const a = Math.atan2(-(q.z - from.z), q.x - from.x);
      Object.assign(s, { run: 0.001, a });
      if (s.under) s.under.visible = false;
      s.mesh.rotation.y = a;
    }

    // ================================================================ hooves: dust on the path, splashes in the water
    const dust = S.spray('clod', 90, group, (i) => [1, (i % 5) / 5]);
    const drops = S.spray('wood', 120, group, (i) => [i % 3 ? P.white : P.blue, 1]);
    function hoof({ x, y, z, leg }, heading, speed) {
      const [c, s] = [Math.cos(heading), Math.sin(heading)];
      const wet = ground(x, z) < -0.02;
      const n = wet ? 5 + Math.round(speed * 2.2) : speed > 7 ? 4 : speed > 4 ? 2 : 0;
      for (let i = 0; i < n; i++) {
        const back = wet ? speed * span(-0.35, 0.3) : speed * span(0.05, 0.4);
        const wide = span(-1, 1) * (wet ? 1 + speed * 0.25 : 0.5);
        (wet ? drops : dust).throw([x, wet ? 0.02 : y + 0.03, z], [-c * back + s * wide, wet ? span(1, 2 + speed * 0.4) : span(0.8, 1.6 + speed * 0.1), s * back + c * wide], wet ? span(0.01, 0.026) : span(0.008, 0.02) * (leg[0] === 'H' ? 1.2 : 1));
      }
    }
    const floor = (x, z) => Math.max(0, ground(x, z));
    function step(dt) {
      dust.step(dt, ground);
      drops.step(dt, floor);
      for (const s of shown) {
        if (!s.run) continue;
        s.run += dt;
        const bird = BIRDS.has(s.q.what);
        const v = s.q.what === 'waders' ? 8 : bird ? 5 : 8.5;
        const { mesh } = s;
        mesh.position.x += Math.cos(s.a) * v * dt;
        mesh.position.z -= Math.sin(s.a) * v * dt;
        mesh.position.y = bird ? mesh.position.y + dt * (1.2 + s.run * 1.4) : ground(mesh.position.x, mesh.position.z) + Math.abs(Math.sin(s.run * 7)) * 0.34;
        mesh.visible = s.run < (bird ? 5 : 3.2);
        if (!mesh.visible) s.run = 0;
      }
    }

    const box3 = new THREE.Box3();
    /** Something that stands at x, z, as view.gaze() wants it: how high it is comes from its meshes. */
    function frame(x, z, meshes = []) {
      const y = floor(x, z);
      let [low, high] = [1e9, 0.6];
      for (const m of meshes) {
        if (!m) continue;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        m.updateWorldMatrix(true, false);
        box3.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
        low = Math.min(low, box3.min.y - y);
        high = Math.max(high, box3.max.y - y);
      }
      return { x, y, z, low: low < 1e8 && low > 1.5 ? low : 0, high };
    }
    /** The same for one of the sights. */
    const frameSight = (q) => {
      const s = shown.find((o) => o.q === q);
      return frame(q.x, q.z, s ? [s.mesh, s.green] : []);
    };
    return { make, clump, dark, jump, flags, finish, put, about, flee, hoof, step, frame, frameSight, MODELS };
  };
})();
