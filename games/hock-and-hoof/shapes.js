// Hock and Hoof: boxes, posts, flat pieces and their shade, joined into as few meshes as possible. Used by everything
// that is built in code: the ring, the fences, the barn and the country.
//
//   const { heap, box, tube, ball, flat, spray, hand, make } = HockAndHoof.Shapes(land);
//   const h = heap(); box(h, middle, size, form); make('wood', h, group);
//
// form is the pair of numbers paint.js reads for each part (see PARTS there).
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  // the colours of painted timber: the order of COLOURS.paint in paint.js
  const PAINT = { white: 0, red: 1, blue: 2, green: 3, yellow: 4, dark: 5, pale: 6, black: 7, brick: 8, stone: 9, straw: 10, slate: 11, teal: 12, orange: 13, plum: 14, gloom: 15, skin: 16 };

  H.PAINT = PAINT;
  H.Shapes = function (land) {
    const S = window.HorsePaint.COLOURS.sun;
    const SHADE = [-S[0] / S[1], -S[2] / S[1]]; // how far a shadow falls for each metre of height
    const heap = () => ({ pos: [], nor: [], idx: [], form: [] });

    /** A box. turn: radians about its middle, as headings are counted (0 is along x). */
    const box = (h, [x, y, z], [a, b, c], form = [1, 0], turn = 0) => {
      const R = [a / 2, b / 2, c / 2];
      const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
      const spin = ([p, q, r]) => [p * cs + r * sn, q, -p * sn + r * cs];
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
        const o = h.pos.length / 3;
        const [u, v] = [(ax + 1) % 3, (ax + 2) % 3];
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const q = [0, 0, 0];
          const n = [0, 0, 0];
          q[ax] = s * R[ax];
          q[u] = i * R[u];
          q[v] = j * R[v];
          n[ax] = s;
          const w = spin(q);
          h.pos.push(x + w[0], y + w[1], z + w[2]);
          h.nor.push(...spin(n));
          h.form.push(...form);
        }
        if (s > 0) h.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
        else h.idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
      }
    };
    /** A round pole from one point to another, in bands: a list of forms, one for each equal length. */
    const tube = (h, a, b, r, bands, sides = 8) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const len = Math.hypot(...d);
      const w = d.map((v) => v / len);
      const side = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
      const unit = (p) => p.map((v) => v / Math.hypot(...p));
      const u = unit(cross(side, w));
      const v = cross(w, u);
      const ring = (t, form, end) => {
        const o = h.pos.length / 3;
        for (let i = 0; i < sides; i++) {
          const g = (i / sides) * Math.PI * 2;
          const n = [0, 1, 2].map((k) => u[k] * Math.cos(g) + v[k] * Math.sin(g));
          h.pos.push(...[0, 1, 2].map((k) => a[k] + d[k] * t + n[k] * r));
          h.nor.push(...(end ? w.map((k) => k * end) : n));
          h.form.push(...form);
        }
        return o;
      };
      bands.forEach((form, i) => {
        const [p, q] = [ring(i / bands.length, form), ring((i + 1) / bands.length, form)];
        for (let k = 0; k < sides; k++) {
          const m = (k + 1) % sides;
          h.idx.push(p + k, p + m, q + k, p + m, q + m, q + k);
        }
      });
      for (const [t, form, end] of [[0, bands[0], -1], [1, bands[bands.length - 1], 1]]) {
        const o = ring(t, form, end);
        for (let k = 2; k < sides; k++) end > 0 ? h.idx.push(o, o + k - 1, o + k) : h.idx.push(o, o + k, o + k - 1);
      }
    };
    /** An egg shape. size: its three half widths. lean: tipped forward by this many radians. */
    const ball = (h, [x, y, z], [a, b, c], form = [1, 0], lean = 0, sides = 10) => {
      const o = h.pos.length / 3;
      const rows = Math.max(4, Math.round(sides * 0.6));
      const [cs, sn] = [Math.cos(lean), Math.sin(lean)];
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= sides; j++) {
        const u = (i / rows) * Math.PI;
        const v = (j / sides) * Math.PI * 2;
        const n = [Math.sin(u) * Math.cos(v), Math.cos(u), Math.sin(u) * Math.sin(v)];
        const [px, py] = [n[0] * a, n[1] * b];
        const [qx, qy] = [n[0] / a, n[1] / b];
        const len = Math.hypot(qx, qy, n[2] / c);
        h.pos.push(x + px * cs + py * sn, y - px * sn + py * cs, z + n[2] * c);
        h.nor.push((qx * cs + qy * sn) / len, (-qx * sn + qy * cs) / len, n[2] / c / len);
        h.form.push(...form);
        if (i < rows && j < sides) {
          const k = o + i * (sides + 1) + j;
          h.idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
        }
      }
    };
    /** A flat piece lying on the ground: a list of [x, z] round its edge. */
    const flat = (h, ring, y, form) => {
      const o = h.pos.length / 3;
      for (const [x, z] of ring) {
        h.pos.push(x, y, z);
        h.nor.push(0, 1, 0);
        h.form.push(...form);
      }
      for (let i = 2; i < ring.length; i++) h.idx.push(o, o + i - 1, o + i);
    };
    /** A flat piece standing or lying anywhere: four corners in turn, with a form for each. */
    const quad = (h, corners, normal, forms) => {
      const o = h.pos.length / 3;
      corners.forEach((c, i) => {
        h.pos.push(...c);
        h.nor.push(...normal);
        h.form.push(...(Array.isArray(forms[0]) ? forms[i] : forms));
      });
      h.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    /** The shade on the ground of a rail or panel from a to b ([x, z]) between two heights; a post if a and b are one place. */
    const shadeRing = (a, b, low, high, thick = 0.05) => {
      const at = (p, y) => [p[0] + SHADE[0] * y, p[1] + SHADE[1] * y];
      const ring = [at(a, low), at(b, low), at(b, high), at(a, high)];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= 0.02) return ring;
      const [nx, nz] = [SHADE[1], -SHADE[0]].map((v) => (v / Math.hypot(...SHADE)) * thick);
      return [[ring[0][0] - nx, ring[0][1] - nz], [ring[0][0] + nx, ring[0][1] + nz], [ring[2][0] + nx, ring[2][1] + nz], [ring[2][0] - nx, ring[2][1] - nz]];
    };
    /** Her right hand and forearm, along x with the wrist at 0 and the palm up: open, or closed round a rope that runs along z. */
    const hand = (heap, closed = false) => {
      const skin = [PAINT.skin, 1];
      // a smooth limb along x: [x, y, z, half height, half width] from one end to the other
      const limb = (rows, sides = 14) => {
        const o = heap.pos.length / 3;
        rows.forEach(([x, y, z, a, b], i) => {
          const [p, q] = [rows[Math.max(0, i - 1)], rows[Math.min(rows.length - 1, i + 1)]];
          const lean = ((p[3] + p[4] - q[3] - q[4]) / 2) / ((q[0] - p[0]) || 1); // how fast it thins
          for (let j = 0; j < sides; j++) {
            const g = (j / sides) * Math.PI * 2;
            const n = [lean, Math.cos(g) / a, Math.sin(g) / b];
            const l = Math.hypot(n[1], n[2]);
            const m = Math.hypot(lean, 1);
            heap.pos.push(x, y + Math.cos(g) * a, z + Math.sin(g) * b);
            heap.nor.push(lean / m, n[1] / l / m, n[2] / l / m);
            heap.form.push(...skin);
            if (!i) continue;
            const [c, d] = [o + (i - 1) * sides + j, o + (i - 1) * sides + ((j + 1) % sides)];
            heap.idx.push(c, d, c + sides, d, d + sides, c + sides);
          }
        });
      };
      // elbow, forearm, wrist, palm and the start of the fingers in one piece
      limb([
        [-0.66, -0.012, 0.03, 0.05, 0.05], [-0.5, -0.008, 0.024, 0.047, 0.048], [-0.38, -0.004, 0.018, 0.043, 0.046], [-0.26, 0, 0.01, 0.034, 0.039], [-0.17, 0, 0.004, 0.026, 0.031],
        [-0.11, 0, 0, 0.021, 0.027], [-0.075, 0, 0, 0.02, 0.028], [-0.045, 0, -0.001, 0.02, 0.036], [-0.01, 0, 0, 0.017, 0.042], [0.03, 0, 0, 0.0135, 0.042], [0.05, 0.001, 0, 0.009, 0.038],
      ]);
      if (closed) {
        ball(heap, [0.008, 0.012, 0], [0.047, 0.031, 0.043], skin, 0, 12);
        for (const [z, r] of [[-0.031, 0.0125], [-0.0105, 0.0135], [0.0105, 0.013], [0.0305, 0.0115]]) {
          // each finger over the rope and back into the palm
          ball(heap, [0.047, 0.014, z], [0.015, 0.024, r], skin, 0, 8);
          ball(heap, [0.024, 0.037, z], [0.022, 0.0125, r], skin, 0, 8);
        }
        tube(heap, [-0.012, 0.022, -0.044], [0.03, 0.045, -0.02], 0.0108, [skin], 8);
        ball(heap, [0.031, 0.0455, -0.0195], [0.0115, 0.0105, 0.0115], skin, 0, 8);
        return;
      }
      [[-0.031, 0.1], [-0.0105, 0.113], [0.0105, 0.108], [0.0305, 0.088]].forEach(([z, l], i) => {
        const r = i === 3 ? 0.0078 : 0.009;
        tube(heap, [0.034, 0, z], [l - 0.022, 0.005, z * 1.03], r, [skin], 8);
        tube(heap, [l - 0.024, 0.005, z * 1.03], [l + 0.004, 0.013, z * 1.03], r * 0.93, [skin], 8);
        ball(heap, [l + 0.004, 0.013, z * 1.03], [r * 0.93, r * 0.93, r * 0.93], skin, 0, 8);
      });
      ball(heap, [-0.026, 0.004, -0.032], [0.04, 0.016, 0.018], skin, 0, 10);
      tube(heap, [-0.005, 0.007, -0.043], [0.036, 0.014, -0.06], 0.0102, [skin], 8);
      ball(heap, [0.036, 0.014, -0.06], [0.0102, 0.0102, 0.0102], skin, 0, 8);
    };
    const make = (part, h, to) => land.mesh(part, h.pos, h.nor, h.idx, h.form, to);
    /** Take a mesh made here away again, and free it. */
    const drop = (m) => {
      m.removeFromParent();
      m.geometry.dispose();
      const i = land.meshes.indexOf(m);
      if (i >= 0) land.meshes.splice(i, 1);
    };
    /** Bits thrown up by hooves: small squares that fly, turn and fall. floor(x, z): where they come down. */
    const spray = (part, count, to, forms) => {
      const h = heap();
      for (let i = 0; i < count; i++) flat(h, [[0, 0], [0, 0], [0, 0], [0, 0]], -50, forms(i));
      const m = make(part, h, to);
      const at = m.geometry.attributes.position;
      at.setUsage(window.THREE.DynamicDrawUsage);
      const flying = Array.from({ length: count }, () => null);
      let next = 0;
      return {
        mesh: m,
        throw: (p, v, size) => {
          flying[next] = { p: [...p], v: [...v], size, t: 0 };
          next = (next + 1) % count;
        },
        step(dt, floor = () => 0) {
          let any = false;
          flying.forEach((f, i) => {
            if (!f) return;
            any = true;
            f.t += dt;
            f.v[1] -= 9.8 * dt;
            for (let k = 0; k < 3; k++) f.p[k] += f.v[k] * dt;
            const gone = f.p[1] < floor(f.p[0], f.p[2]);
            const [x, y, z] = gone ? [0, -50, 0] : f.p;
            const [u, w] = [Math.cos(f.t * 9 + i) * f.size, Math.sin(f.t * 9 + i) * f.size];
            at.setXYZ(i * 4, x - u, y - w, z - w);
            at.setXYZ(i * 4 + 1, x + w, y - u, z + u);
            at.setXYZ(i * 4 + 2, x + u, y + w, z + w);
            at.setXYZ(i * 4 + 3, x - w, y + u, z - u);
            if (gone) flying[i] = null;
          });
          if (any) at.needsUpdate = true;
        },
      };
    };
    /** Four-cornered pieces that are moved and coloured while playing: set(i, corners, colour, light), then done(). */
    const patches = (part, count, to) => {
      const h = heap();
      for (let i = 0; i < count; i++) quad(h, [[0, -9, 0], [0, -9, 0], [0, -9, 0], [0, -9, 0]], [0, 1, 0], [0, 1]);
      const mesh = make(part, h, to);
      mesh.frustumCulled = false;
      const { position, normal, form } = mesh.geometry.attributes;
      for (const a of [position, normal, form]) a.setUsage(window.THREE.DynamicDrawUsage);
      return {
        mesh,
        set(i, q, colour, light = 1) {
          const [a, b, , d] = q;
          const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
          const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
          const l = Math.hypot(...n) || 1;
          for (let k = 0; k < 4; k++) {
            position.setXYZ(i * 4 + k, q[k][0], q[k][1], q[k][2]);
            normal.setXYZ(i * 4 + k, n[0] / l, n[1] / l, n[2] / l);
            form.setXY(i * 4 + k, colour, light);
          }
        },
        done() {
          position.needsUpdate = normal.needsUpdate = form.needsUpdate = true;
        },
      };
    };
    return { heap, box, tube, ball, hand, spray, flat, quad, shadeRing, patches, make, drop, SHADE };
  };
})();
