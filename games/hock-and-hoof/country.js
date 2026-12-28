// Hock and Hoof: the country a trail runs through, as it is seen. Ground, trees, water, logs, fences, and the things there
// are to spot. Only draws: trail.js has the shape of it all.
//
//   const country = HockAndHoof.Country(THREE, paint, trail);
//   view.outside(country);
//   country.about(trail.sights);     // what is about today
//   country.flee(sight, from)        // it runs, away from this place
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  H.Country = function (THREE, paint, trail) {
    const group = new THREE.Group();
    const land = window.HorseLand(THREE, { seed: 31 });
    const { rnd, span } = land;
    const S = H.Shapes(land);
    const P = H.PAINT;
    const { heap, box, tube, ball, SHADE } = S;
    const { ground, path, grid, trees, along } = trail;
    const { make, clump, dark: darken, jump, about, flee, hoof, step: live, frame, frameSight } = H.Props(THREE, {
      S, land, group, paint, ground, sandy: (x, z) => trail.shore(x, z) < trail.DUNES + 3, facing: (q) => path.at(q.s),
    });
    /** Set a mesh that was made on flat ground down on this one. */
    const drape = (m, taller = 1) => {
      const at = m.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * taller + ground(at.getX(i), at.getZ(i)));
      m.geometry.computeBoundingSphere();
      m.frustumCulled = true;
      return m;
    };

    // ================================================================ the ground
    {
      const { x0, z0, nx, nz, CELL, Y, EDGE, beyond } = grid;
      const y = (i, j) => Y[clamp(i, 0, nx) * (nz + 1) + clamp(j, 0, nz)];
      // the shade of each tree, as rounds on the ground that the sun has pushed aside
      const rounds = trees.map((t) => {
        const up = (t.tall ? 2.9 : 2.4) * t.s;
        return [t.x + SHADE[0] * up, t.z + SHADE[1] * up, (t.tall ? 0.85 : 1.3) * t.s];
      });
      const [ux, uz] = [SHADE[0] / Math.hypot(...SHADE), SHADE[1] / Math.hypot(...SHADE)];
      const lit = (x, z) => {
        let out = 9;
        for (const [a, b, r] of rounds) {
          const [dx, dz] = [x - a, z - b];
          if (Math.abs(dx) > 7 || Math.abs(dz) > 7) continue;
          const [p, q] = [dx * ux + dz * uz, -dx * uz + dz * ux];
          out = Math.min(out, Math.hypot(p / 1.5, q) / r);
        }
        return clamp(0.5 + (out - 1) * 1.6);
      };
      const worn = (x, z) => {
        let best = 1e9;
        for (let i = 0; i < along.length; i++) {
          const d = (along[i].x - x) ** 2 + (along[i].z - z) ** 2;
          if (d < best) best = d;
        }
        // a beach is sand all over, with a ragged edge where the grass of the dunes begins
        const sand = clamp((trail.DUNES + 9 + 5 * Math.sin(x * 0.21) - trail.shore(x, z)) / 9);
        if (best > 80 || sand > 0.4) return sand * 2;
        // finer, near it
        best = 1e9;
        for (const p of along) if ((p.x - x) ** 2 + (p.z - z) ** 2 < 100) for (let s = p.s - 3; s <= p.s + 3; s += 0.5) {
          const q = path.at((s + path.length) % path.length);
          best = Math.min(best, (q.x - x) ** 2 + (q.z - z) ** 2);
        }
        return Math.max(sand * 2, clamp(1 - Math.sqrt(best) / 4.2));
      };
      const SIZE = 24;
      for (let a = 0; a < nx; a += SIZE) for (let b = 0; b < nz; b += SIZE) {
        const h = heap();
        const [n, m] = [Math.min(SIZE, nx - a), Math.min(SIZE, nz - b)];
        for (let i = a; i <= a + n; i++) for (let j = b; j <= b + m; j++) {
          const [x, z] = [x0 + i * CELL, z0 + j * CELL];
          h.pos.push(x, y(i, j), z);
          const [gx, gz] = [(y(i - 1, j) - y(i + 1, j)) / (2 * CELL), (y(i, j - 1) - y(i, j + 1)) / (2 * CELL)];
          const l = Math.hypot(gx, 1, gz);
          h.nor.push(gx / l, 1 / l, gz / l);
          h.form.push(lit(x, z), worn(x, z));
          if (i < a + n && j < b + m) {
            const o = (i - a) * (m + 1) + (j - b);
            // cut the same way as trail.js cuts it
            h.idx.push(o, o + m + 2, o + m + 1, o, o + 1, o + m + 2);
          }
        }
        make('field', h);
      }
      // and on to the hills
      const far = heap();
      const [x1, z1] = [x0 + nx * CELL, z0 + nz * CELL];
      const R = 520;
      const flat = (a, b, c, d, up = EDGE, to = EDGE, worn = 0) => S.quad(far, [[a, up, b], [a, to, d], [c, to, d], [c, up, b]], [0, 1, 0], [1, worn]);
      flat(x0 - R, z0 - R, x1 + R, z0);
      if (!trail.sea) {
        flat(x0 - R, z1, x1 + R, z1 + R);
        flat(x0 - R, z0, x0, z1);
        flat(x1, z0, x1 + R, z1);
      } else for (const [a, c] of [[x0 - R, x0], [x1, x1 + R]]) {
        // the coast goes on to both sides
        const sand = trail.sea.z - 20;
        flat(a, z0, c, sand);
        for (let z = sand; z < z1; z += 4) flat(a, z, c, z + 4, beyond(z), beyond(z + 4), 2);
      }
      make('field', far, group, false);
      const hills = new THREE.Group();
      hills.position.set((x0 + x1) / 2, EDGE, (z0 + z1) / 2);
      hills.scale.set(2.9, 2.7, 2.9);
      group.add(hills);
      land.hills(hills);
      // and none of them stand in the sea: they come down to the coast as headlands
      if (trail.sea) for (const { geometry } of hills.children) {
        const at = geometry.attributes.position;
        for (let i = 0; i < at.count; i++) {
          const k = clamp(0.5 - at.getZ(i) / 34);
          at.setY(i, at.getY(i) * k - (1 - k) * 8);
        }
      }
    }

    // ================================================================ trees, in clumps that can be left out when behind
    {
      const cells = new Map();
      const cell = (x, z) => {
        const k = `${Math.floor(x / 34)},${Math.floor(z / 34)}`;
        if (!cells.has(k)) cells.set(k, { leaf: heap(), trunk: heap() });
        return cells.get(k);
      };
      for (const t of trees) {
        const { leaf, trunk } = cell(t.x, t.z);
        const y = ground(t.x, t.z);
        const n = t.tall ? 9 : 11;
        const mid = [t.x, y + t.s * (t.tall ? 3 : 2.45), t.z, t.s];
        for (let b = 0; b < n; b++) {
          const up = 1 - (2 * (b + 0.5)) / n;
          const a = b * 2.4 + t.x;
          const ring = Math.sqrt(1 - up * up) * span(0.7, 1.05) * (t.tall ? 0.5 : 1.1);
          clump(leaf, t.x + Math.cos(a) * ring * t.s, mid[1] + up * t.s * (t.tall ? 1.95 : 1), t.z + Math.sin(a) * ring * t.s, t.s * span(0.55, 0.8) * (t.tall ? 0.85 : 1), mid, b);
        }
        tube(trunk, [t.x, y - 0.2, t.z], [t.x, y + t.s * 2.1, t.z], 0.11 * t.s, [[0.8, 0.5]], 6);
      }
      // bushes along the edges of the woods and here and there by the path
      for (let i = 0; i < 90; i++) {
        const near = trees[Math.floor(rnd() * trees.length)];
        const [a, d] = [rnd() * 6.28, span(1.5, 5)];
        const [x, z] = [near.x + Math.cos(a) * d, near.z + Math.sin(a) * d];
        if (along.some((p) => Math.hypot(p.x - x, p.z - z) < 4.6) || trail.wet(x, z) < 3.5 || trail.shore(x, z) < 34 || trail.places.some((q) => Math.hypot(q.x - x, q.z - z) < 3.5)) continue;
        const y = ground(x, z);
        const { leaf } = cell(x, z);
        const s = span(0.45, 0.95);
        for (let b = 0; b < 3; b++) clump(leaf, x + span(-0.6, 0.6) * s, y + s * span(0.35, 0.7), z + span(-0.6, 0.6) * s, s * span(0.55, 0.85), [x, y + s * 0.4, z, s], b + i);
      }
      for (const { leaf, trunk } of cells.values()) {
        make('leaf', leaf);
        if (trunk.idx.length) make('trunk', trunk);
      }
    }

    // ================================================================ grass and flowers beside the path, reeds by the water
    for (let from = 0; from < path.length; from += 42) {
      const dry = (s) => trail.shore(path.at(s).x, path.at(s).z) > trail.DUNES - 4;
      if (!dry(from) && !dry(from + 42)) continue;
      const some = land.grass(330, () => {
        for (let tries = 0; ; tries++) {
          const p = path.at(from + rnd() * 42);
          const side = (1.7 + 9 * rnd() ** 1.8) * (rnd() < 0.5 ? -1 : 1);
          const [x, z] = [p.x - Math.sin(p.h) * side, p.z - Math.cos(p.h) * side];
          if ((trail.wet(x, z) > 2.7 && trail.shore(x, z) > trail.DUNES) || tries > 60) return [x, z];
        }
      }, group);
      some.forEach((m) => drape(m));
    }
    if (trail.sea) {
      // long grass on the dunes, thickest along their tops
      const { x0, nx, CELL } = grid;
      for (let a = 0; a < 4; a++) {
        const wide = (nx * CELL) / 4;
        land.grass(330, () => {
          for (;;) {
            const [x, z] = [x0 + (a + rnd()) * wide, trail.sea.z - trail.DUNES - 4 - 30 * rnd()];
            if (rnd() < 0.25 + ground(x, z) * 0.22 && along.every((p) => Math.hypot(p.x - x, p.z - z) > 3)) return [x, z];
          }
        }, group).forEach((m) => drape(m, 3.4));
      }
    }
    {
      const banks = [];
      for (let i = 0; i < trail.stream.length; i++) banks.push([...trail.stream[i], 2.5]);
      if (trail.pond) for (let a = 0; a < 6.28; a += 0.22) banks.push([trail.pond[0] + Math.cos(a) * trail.pond[2], trail.pond[1] + Math.sin(a) * trail.pond[2], 0.6]);
      const spots = [];
      for (let i = 0; banks.length && i < 1500 && spots.length < 420; i++) {
        const [x, z, r] = banks[Math.floor(rnd() * banks.length)];
        const [a, b] = [x + span(-1, 1) * (r + 0.6), z + span(-1, 1) * (r + 0.6)];
        const d = trail.wet(a, b);
        if (d > 1.7 && d < 3.4 && trail.shore(a, b) > trail.DUNES && along.every((p) => Math.hypot(p.x - a, p.z - b) > 4)) spots.push([a, b]);
      }
      if (spots.length) land.grass(spots.length, (i) => spots[i], group).forEach((m) => drape(m, 4.2));
    }

    // ================================================================ water
    {
      const h = heap();
      const line = trail.stream;
      line.forEach(([x, z], i) => {
        const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const [nx, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
        for (const s of [-3.1, 0, 3.1]) {
          h.pos.push(x + nx * s, 0, z + nz * s);
          h.nor.push(0, 1, 0);
          h.form.push(1, 0);
        }
        if (i < line.length - 1) for (let j = 0; j < 2; j++) {
          const o = i * 3 + j;
          h.idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3);
        }
      });
      if (trail.pond) {
        const [x, z, r] = trail.pond;
        S.flat(h, Array.from({ length: 28 }, (_, i) => [x + Math.cos((i / 28) * 6.283) * (r + 0.7), z + Math.sin((i / 28) * 6.283) * (r + 0.7)]), 0.001, [1, 0]);
      }
      if (h.idx.length) make('water', h);
    }
    let sea = null;
    if (trail.sea) {
      sea = new THREE.Group();
      group.add(sea);
      const { x0, z0, nx, nz, CELL } = grid;
      const [a, b, c, d] = [x0 - 520, trail.sea.z - 14, x0 + nx * CELL + 520, z0 + nz * CELL + 520];
      const h = heap();
      S.quad(h, [[a, 0, b], [a, 0, d], [c, 0, d], [c, 0, b]], [0, 1, 0], [1, 0]);
      make('water', h, sea, false);
      // white edges to the waves: one where the water ends, and two on their way in, broken here and there
      const foam = heap();
      const strip = (out, wide, gaps, k) => {
        for (let x = x0 + 26; x < x0 + nx * CELL - 26; x += 1.5) {
          const w = (u) => wide * clamp(0.55 + 0.6 * Math.sin(u * 0.19 + k) + 0.4 * Math.sin(u * 0.53 + k * 2) - gaps, 0, 1);
          const [p, q] = [w(x), w(x + 1.5)];
          if (p + q < 0.02) continue;
          const z = (u) => trail.sea.z + trail.sea.bay * Math.sin(u / 34) + out + 0.5 * Math.sin(u * 0.37 + k) + 0.25 * Math.sin(u * 0.9 + k);
          S.quad(foam, [[x, 0.012, z(x) - p / 2], [x, 0.012, z(x) + p / 2], [x + 1.5, 0.012, z(x + 1.5) + q / 2], [x + 1.5, 0.012, z(x + 1.5) - q / 2]], [0, 1, 0], [1, 0]);
        }
      };
      strip(0.4, 0.5, -0.3, 0);
      strip(5, 0.42, 0.15, 2.1);
      strip(10.5, 0.36, 0.35, 4.4);
      strip(18, 0.4, 0.45, 1.2);
      make('guide', foam, sea); // white, and without lines round it
    }

    // ================================================================ logs, the gate and its fences
    const shade = heap();
    const dark = (a, b, wide, to = shade) => darken(a, b, wide, to);
    const wood = heap();

    for (const l of trail.logs) jump(l, wood, shade);
    {
      // post and rail along the start and the end of the way, and a gate that stands open
      const post = (x, z, h = 1.25) => {
        const y = ground(x, z);
        tube(wood, [x, y - 0.1, z], [x, y + h, z], 0.06, [[P.pale, 1]], 6);
        dark([x, z], [x + SHADE[0] * h, z + SHADE[1] * h], 0.06);
        return y;
      };
      const rails = (from, to, side) => {
        let last = null;
        for (let s = from; s <= to + 0.01; s += 2.8) {
          const p = path.at((s + path.length) % path.length);
          const at = [p.x - Math.sin(p.h) * side, p.z - Math.cos(p.h) * side];
          const y = post(...at);
          if (last) for (const up of [0.5, 0.85, 1.14]) {
            tube(wood, [last[0], last[2] + up, last[1]], [at[0], y + up, at[1]], 0.036, [[P.pale, 1]], 5);
            dark([last[0] + SHADE[0] * up, last[1] + SHADE[1] * up], [at[0] + SHADE[0] * up, at[1] + SHADE[1] * up], 0.045);
          }
          last = [...at, y];
        }
      };
      rails(-23, 26, 3.6);
      rails(-23, 26, -3.6);
      const p = path.at(27);
      const at = (side, on) => [p.x - Math.sin(p.h) * side + Math.cos(p.h) * on, p.z - Math.cos(p.h) * side - Math.sin(p.h) * on];
      for (const side of [2.5, -2.5]) {
        const [x, z] = at(side, 0);
        const y = ground(x, z);
        box(wood, [x, y + 0.8, z], [0.22, 1.7, 0.22], [P.white, 1], p.h);
        box(wood, [x, y + 1.69, z], [0.3, 0.1, 0.3], [P.green, 1], p.h);
        dark([x, z], [x + SHADE[0] * 1.7, z + SHADE[1] * 1.7], 0.1);
      }
      // the gate itself, swung right back along the fence
      const [hx, hz] = at(2.6, -0.1);
      const [ex, ez] = at(3.2, -2.5);
      const y = ground(hx, hz);
      for (const up of [0.28, 0.6, 0.92, 1.24]) tube(wood, [hx, y + up, hz], [ex, y + up, ez], 0.035, [[P.white, 1]], 5);
      tube(wood, [hx, y + 0.28, hz], [ex, y + 1.24, ez], 0.03, [[P.white, 1]], 5);
      tube(wood, [ex, y + 0.2, ez], [ex, y + 1.3, ez], 0.045, [[P.white, 1]], 6);
    }
    make('wood', wood, group, false);
    make('field', shade, group, false);

    let tide = 0;
    function step(dt) {
      if (sea) {
        // the waves come up the beach and go again
        tide += dt;
        sea.position.y = 0.028 * Math.sin(tide * 0.8) + 0.012 * Math.sin(tide * 1.9);
        sea.position.z = -0.35 * Math.sin(tide * 0.8);
      }
      live(dt);
    }

    about(trail.sights);
    paint.scenery(land.meshes);
    return {
      group, meshes: land.meshes, ground, hoof, step, about, flee, id: trail.id,
      /** What out.look() gave, as view.gaze() wants it. */
      frame: (q) => (q.kind === 'sight' ? frameSight(q.sight) : frame(q.x, q.z)),
      dispose: () => land.meshes.forEach((m) => m.geometry.dispose()),
    };
  };
})();
