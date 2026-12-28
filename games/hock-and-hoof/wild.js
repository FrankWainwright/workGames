// Hock and Hoof: the Chase as it is seen. The ground a piece at a time round the camera and one rough sheet for the rest, the
// brook and the pools, fingerposts, what there is to jump and to find, and the places. Only draws: chase.js has the shape of it.
//
//   const wild = HockAndHoof.Wild(THREE, view, land);   // land: from HockAndHoof.chase()
//   wild.ready(x, z);                                   // all of the ground round here at once, before the first picture
//   view.outside(wild);                                 // it has the same parts as the country of a trail
//   wild.shoes(found);                                  // a Set: which of the lost shoes are gone
//   wild.course(course);                                // flags and fences for a cross-country (cross.js), or null
//
// Trees and undergrowth are in woods.js, logs and animals in props.js, the buildings and stones in landmarks.js.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const NEAR = 128; // metres: ground closer than this is drawn as it is ridden on
  const FAR = 12; // the side of a square of the rough sheet: four to a piece

  H.Wild = function (THREE, view, land) {
    const { paint } = view;
    const camera = view.three;
    const { X, Z, G, TILE, K, TI, TJ, NX, NZ, ground } = land;
    const group = new THREE.Group();
    const tools = window.HorseLand(THREE, { seed: 77 });
    const S = H.Shapes(tools);
    const P = H.PAINT;
    const { heap, box, tube, quad, flat, SHADE } = S;
    const props = H.Props(THREE, { S, land: tools, group, paint, ground, soil: 'wild', facing: (q) => ({ x: q.x + Math.cos(q.h) * 9, z: q.z - Math.sin(q.h) * 9 }) });
    const { make, dark } = props;

    // ================================================================ two maps for the paint
    const free = (() => {
      const sun = new Float32Array(NX * NZ).fill(1);
      const l = Math.hypot(...SHADE);
      const [ux, uz] = [SHADE[0] / l, SHADE[1] / l];
      // the shade of a tree: a long round, from near its foot to where the top of it falls. Shorter than it would be, so that
      // one can see whose it is
      const WIDE = { corsican: 2, scots: 2.7, birch: 2.2, oak: 4.3, alder: 2 };
      for (const list of land.woods) for (const t of list) {
        const [r, long] = [WIDE[t.k] * t.s, land.TREES[t.k].tall * t.s * 0.72];
        const [ax, az] = [t.x + ux * long * 0.22, t.z + uz * long * 0.22];
        const [dx, dz] = [ux * long * 0.78, uz * long * 0.78];
        const at = (v, lim, half) => clamp(Math.floor((v + half) / G), 0, lim - 1);
        for (let i = at(Math.min(ax, ax + dx) - r * 1.3, NX, X); i <= at(Math.max(ax, ax + dx) + r * 1.3, NX, X); i++) for (let j = at(Math.min(az, az + dz) - r * 1.3, NZ, Z); j <= at(Math.max(az, az + dz) + r * 1.3, NZ, Z); j++) {
          const [x, z] = [(i + 0.5) * G - X - ax, (j + 0.5) * G - Z - az];
          const u = clamp((x * dx + z * dz) / (dx * dx + dz * dz));
          const d = Math.hypot(x - dx * u, z - dz * u) / r;
          if (d < 1.3) sun[j * NX + i] *= 0.2 + 0.8 * smooth(0.55, 1.3, d);
        }
      }
      const lanes = new Uint8Array(NX * NZ * 4);
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const o = j * NX + i;
        lanes[o * 4] = clamp((land.lanes[o] + 3) / 12) * 255;
        lanes[o * 4 + 1] = i && j && i < NX - 1 && j < NZ - 1 ? sun[o] * 255 : 255;
      }
      const { data: grows, wide, tall } = land.kinds();
      const kinds = new Uint8Array(wide * tall * 4);
      const SHOW = { heath: [255, 0, 0], scots: [230, 60, 0], pine: [0, 255, 0], oak: [0, 150, 0], birch: [0, 185, 0], common: [0, 0, 0], field: [0, 0, 255] };
      for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) {
        const [x, z] = [(i + 0.5) * G * 2 - X, (j + 0.5) * G * 2 - Z];
        const k = H.CHASE.KINDS[grows[j * wide + i]];
        kinds.set(SHOW[k], (j * wide + i) * 4);
        kinds[(j * wide + i) * 4 + 3] = k === 'field' && land.noise(x / 150 + 3, z / 150) > 0 ? 255 : 0;
      }
      return paint.country({ lanes: { data: lanes, wide: NX, tall: NZ }, kinds: { data: kinds, wide, tall }, X, Z });
    })();

    // ================================================================ the rough sheet
    const Q = TILE / FAR; // squares of it along a piece
    const [FI, FJ] = [TI * Q, TJ * Q];
    const rough = new Float32Array((FI + 1) * (FJ + 1));
    for (let i = 0; i <= FI; i++) for (let j = 0; j <= FJ; j++) rough[i * (FJ + 1) + j] = land.height(i * FAR - X, j * FAR - Z);
    const coarse = (x, z) => {
      const [u, v] = [clamp((x + X) / FAR, 0, FI - 0.001), clamp((z + Z) / FAR, 0, FJ - 0.001)];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const o = i * (FJ + 1) + j;
      return lerp(lerp(rough[o], rough[o + 1], v - j), lerp(rough[o + FJ + 1], rough[o + FJ + 2], v - j), u - i);
    };
    const tiles = new Map(); // the pieces that are drawn: { mesh, i, j }
    const sheet = (() => {
      const h = heap();
      for (let i = 0; i <= FI; i++) for (let j = 0; j <= FJ; j++) {
        const y = (a, b) => rough[clamp(a, 0, FI) * (FJ + 1) + clamp(b, 0, FJ)];
        h.pos.push(i * FAR - X, y(i, j), j * FAR - Z);
        const [gx, gz] = [(y(i - 1, j) - y(i + 1, j)) / (2 * FAR), (y(i, j - 1) - y(i, j + 1)) / (2 * FAR)];
        const l = Math.hypot(gx, 1, gz);
        h.nor.push(gx / l, 1 / l, gz / l);
        h.form.push(1, 0);
      }
      h.idx.push(0, 1, 2);
      const m = make('wild', h, group, false);
      const index = new THREE.BufferAttribute(new Uint16Array(FI * FJ * 6), 1);
      index.setUsage(THREE.DynamicDrawUsage);
      m.geometry.setIndex(index);
      /** Drawn everywhere but where the ground itself is. */
      const lay = () => {
        let n = 0;
        for (let a = 0; a < TI; a++) for (let b = 0; b < TJ; b++) {
          if (tiles.has(a * TJ + b)) continue;
          for (let i = a * Q; i < (a + 1) * Q; i++) for (let j = b * Q; j < (b + 1) * Q; j++) {
            const o = i * (FJ + 1) + j;
            for (const k of [o, o + 1, o + FJ + 2, o, o + FJ + 2, o + FJ + 1]) index.array[n++] = k;
          }
        }
        m.geometry.setDrawRange(0, n);
        index.needsUpdate = true;
      };
      return { lay };
    })();
    {
      // and on beyond the edge of the map, in bigger squares still
      const h = heap();
      const [ci, cj] = [TI + 26, TJ + 26];
      const at = (i, j) => [(i - 13) * TILE - X, (j - 13) * TILE - Z];
      for (let i = 0; i <= ci; i++) for (let j = 0; j <= cj; j++) {
        const [x, z] = at(i, j);
        h.pos.push(x, Math.abs(x) <= X && Math.abs(z) <= Z ? coarse(x, z) : land.wild(x, z), z);
        h.nor.push(0, 1, 0);
        h.form.push(1, 0);
        if (i === ci || j === cj || (i >= 13 && i < 13 + TI && j >= 13 && j < 13 + TJ)) continue;
        const o = i * (cj + 1) + j;
        h.idx.push(o, o + 1, o + cj + 2, o, o + cj + 2, o + cj + 1);
      }
      make('wild', h, group, false);
    }
    // the hills on the skyline go along with the rider, as far things seem to
    const hills = new THREE.Group();
    hills.scale.set(4.6, 3.6, 4.6);
    group.add(hills);
    tools.hills(hills);

    // ================================================================ the ground, piece by piece
    const N = K + 1;
    const cut = [];
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
      const o = a * N + b;
      cut.push(o, o + N + 1, o + N, o, o + 1, o + N + 1); // the same way as chase.js cuts it
    }
    // a hem all round it, hanging down, so that no light shows where it meets the rough sheet
    const rim = [...Array.from({ length: K }, (_, b) => b), ...Array.from({ length: K }, (_, a) => a * N + K), ...Array.from({ length: K }, (_, b) => K * N + K - b), ...Array.from({ length: K }, (_, a) => (K - a) * N)];
    rim.forEach((o, i) => {
      const [p, q, down, next] = [o, rim[(i + 1) % rim.length], N * N + i, N * N + ((i + 1) % rim.length)];
      cut.push(p, down, q, q, down, next);
    });
    const index = new THREE.BufferAttribute(new Uint16Array(cut), 1);
    const old = []; // meshes to use again
    function lay(i, j) {
      const Y = land.tile(i, j);
      const m = old.pop() || (() => {
        const g = new THREE.BufferGeometry();
        for (const [name, n] of [['position', 3], ['normal', 3], ['form', 2]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array((N * N + rim.length) * n), n));
        for (let k = 0; k < g.attributes.form.count; k++) g.attributes.form.setXY(k, 1, 0);
        g.setIndex(index);
        const mesh = new THREE.Mesh(g);
        mesh.part = 'wild';
        tools.meshes.push(mesh);
        paint.scenery([mesh]);
        return mesh;
      })();
      const { position, normal } = m.geometry.attributes;
      // the slope at the edge needs the ground next door: it goes on the way it was going
      const y = (a, b) => (a < 0 ? 2 * Y[b] - Y[N + b] : a > K ? 2 * Y[K * N + b] - Y[(K - 1) * N + b] : b < 0 ? 2 * Y[a * N] - Y[a * N + 1] : b > K ? 2 * Y[a * N + K] - Y[a * N + K - 1] : Y[a * N + b]);
      for (let a = 0; a <= K; a++) for (let b = 0; b <= K; b++) {
        const o = a * N + b;
        position.setXYZ(o, i * TILE + a * G - X, Y[o], j * TILE + b * G - Z);
        const [gx, gz] = [(y(a - 1, b) - y(a + 1, b)) / (2 * G), (y(a, b - 1) - y(a, b + 1)) / (2 * G)];
        const l = Math.hypot(gx, 1, gz);
        normal.setXYZ(o, gx / l, 1 / l, gz / l);
      }
      rim.forEach((o, k) => {
        position.setXYZ(N * N + k, position.getX(o), position.getY(o) - 2.5, position.getZ(o));
        normal.setXYZ(N * N + k, normal.getX(o), normal.getY(o), normal.getZ(o));
      });
      position.needsUpdate = normal.needsUpdate = true;
      m.geometry.computeBoundingSphere();
      group.add(m);
      m.visible = true;
      tiles.set(i * TJ + j, { mesh: m, i, j });
    }
    /** Lay the ground round here, this many pieces at most, the nearest first, and take up what is far behind. */
    function spread(x, z, most) {
      const missing = [];
      const reach = NEAR + TILE * 0.71;
      for (let i = Math.floor((x - reach + X) / TILE); i <= (x + reach + X) / TILE; i++) for (let j = Math.floor((z - reach + Z) / TILE); j <= (z + reach + Z) / TILE; j++) {
        if (i < 0 || j < 0 || i >= TI || j >= TJ || tiles.has(i * TJ + j)) continue;
        const d = Math.hypot((i + 0.5) * TILE - X - x, (j + 0.5) * TILE - Z - z);
        if (d < reach) missing.push([d, i, j]);
      }
      let changed = false;
      for (const [k, t] of tiles) if (Math.hypot((t.i + 0.5) * TILE - X - x, (t.j + 0.5) * TILE - Z - z) > reach + 40) {
        t.mesh.visible = false;
        old.push(t.mesh);
        tiles.delete(k);
        changed = true;
      }
      missing.sort((a, b) => a[0] - b[0]);
      for (const [, i, j] of missing.slice(0, most)) lay(i, j);
      if (changed || missing.length) sheet.lay();
      return missing.length;
    }

    // ================================================================ water
    {
      const h = heap();
      const line = land.brook;
      line.forEach(([x, z], i) => {
        const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const [nx, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
        for (const s of [-3.4, 0, 3.4]) {
          h.pos.push(x + nx * s, 0, z + nz * s);
          h.nor.push(0, 1, 0);
          h.form.push(1, 0);
        }
        if (i < line.length - 1) for (let j = 0; j < 2; j++) {
          const o = i * 3 + j;
          h.idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3);
        }
      });
      for (const [x, z, r] of land.POOLS) flat(h, Array.from({ length: 30 }, (_, i) => [x + Math.cos((i / 30) * 6.283) * (r + 1.4), z + Math.sin((i / 30) * 6.283) * (r + 1.4)]), 0.001, [1, 0]);
      make('water', h, group, false);
    }

    const woods = H.Woods(THREE, land, group, tools, { coarse });

    // ================================================================ fingerposts: one at every meeting of tracks
    const names = document.createElement('canvas');
    names.width = 1024;
    names.height = 1024;
    {
      const pen = names.getContext('2d');
      pen.fillStyle = '#efe6d0';
      pen.fillRect(0, 0, 1024, 1024);
      pen.fillStyle = '#2b2320';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      land.places.forEach((p, i) => {
        let size = 62;
        do pen.font = `900 ${size}px "Hoof Display", Georgia, serif`;
        while (pen.measureText(p.name).width > 470 && (size -= 3) > 20);
        pen.fillText(p.name, (i % 2) * 512 + 256, Math.floor(i / 2) * 102 + 53);
      });
    }
    const written = paint.signs(names);
    const board = view.arena.board.picture;
    paint.sign(board);
    const cell = (i) => [(i % 2) / 2 + 0.01, 1 - (Math.floor(i / 2) * 102 + 100) / 1024, 0.48, 94 / 1024];
    /** A name on a board, read from both sides. at: its middle; h: the way it points; long, high. */
    const lettered = (wood, signs, id, [x, y, z], h, long = 1.15, high = 0.2) => {
      const [c, s] = [Math.cos(h), -Math.sin(h)];
      const i = land.places.findIndex((p) => p.id === id);
      const [u, v, du, dv] = cell(i);
      box(wood, [x, y, z], [long + 0.04, high + 0.03, 0.035], [P.white, 1], h);
      // the end is cut to a point
      const tip = [x + c * (long / 2 + 0.16), y, z + s * (long / 2 + 0.16)];
      for (const side of [-1, 1]) {
        const [nx, nz] = [-s * side, c * side];
        const p = (on, up) => [x + c * on * (long / 2) + nx * 0.021, y + (up * high) / 2, z + s * on * (long / 2) + nz * 0.021];
        // seen from this side, which end of the board is on the left?
        const q = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)];
        const flip = side < 0;
        const uv = [[u, v], [u + du, v], [u + du, v + dv], [u, v + dv]];
        const mirrored = [uv[1], uv[0], uv[3], uv[2]];
        quad(signs, q, [nx, 0, nz], flip ? mirrored : uv);
        const [e0, e1] = [[x + c * (long / 2 + 0.02) + nx * 0.017, y - high / 2 - 0.015, z + s * (long / 2 + 0.02) + nz * 0.017], [x + c * (long / 2 + 0.02) + nx * 0.017, y + high / 2 + 0.015, z + s * (long / 2 + 0.02) + nz * 0.017]];
        const t = [tip[0] + nx * 0.017, tip[1], tip[2] + nz * 0.017];
        quad(wood, [e0, t, t, e1], [nx, 0, nz], [P.white, 1]);
      }
    };
    {
      const wood = heap();
      const signs = heap();
      const shade = heap();
      for (const n of Object.values(land.nodes)) {
        const { x, z } = n.post;
        const y = ground(x, z);
        tube(wood, [x, y - 0.3, z], [x, y + 2.62, z], 0.06, [[P.dark, 1], [P.dark, 1], [P.pale, 1]], 7);
        S.ball(wood, [x, y + 2.66, z], [0.085, 0.085, 0.085], [P.green, 1], 0, 8);
        const arms = [...n.arms].sort((a, b) => a.d - b.d).slice(0, 6);
        arms.forEach((a, i) => lettered(wood, signs, a.to, [x + Math.cos(a.h) * 0.62, y + 2.42 - i * 0.27, z - Math.sin(a.h) * 0.62], a.h));
        dark([x, z], [x + SHADE[0] * 1.3, z + SHADE[1] * 1.3], 0.07, shade);
      }
      make('wood', wood, group, false);
      make('sign', signs, group, false);
      make('wild', shade, group, false);
    }

    // ================================================================ what is made when somebody comes near: jumps, shoes, places
    const later = []; // { x, z, far, build, made }
    const stand = (x, z, far, build) => later.push({ x, z, far, build, made: null });
    let set = null; // the course that is set out, if there is one
    const inSet = (l) => (set && set.fences.find((f) => f.log === l.i)) || l;
    for (const l of land.logs) {
      stand(l.x, l.z, 210, () => {
        const [wood, shade] = [heap(), heap()];
        const f = inSet(l);
        props.jump(f, wood, shade);
        if (f !== l) props.flags(f, wood, shade);
        return [make('wood', wood), make('wild', shade)];
      });
      later[later.length - 1].log = l;
    }
    let gone = new Set();
    const hung = new Map();
    for (const s of land.shoes) stand(s.x, s.z, 130, () => {
      // somebody has hung it on a stake, with a ribbon, for whoever lost it
      const y = ground(s.x, s.z);
      const g = new THREE.Group();
      g.position.set(s.x, y, s.z);
      g.rotation.y = s.turn;
      group.add(g);
      const [wood, gold, shade] = [heap(), heap(), heap()];
      tube(wood, [0, -0.2, 0], [0, 1.24, 0], 0.045, [[P.dark, 1], [P.pale, 1]], 7);
      tube(wood, [0, 1.12, 0], [0.12, 1.15, 0], 0.014, [[P.black, 1]], 5);
      for (let i = 0; i < 12; i++) {
        const at = (k) => [0.085, 1.02 + Math.cos(0.5 + (k / 12) * 5.28) * -0.17, Math.sin(0.5 + (k / 12) * 5.28) * 0.15];
        tube(gold, at(i), at(i + 1), 0.026, [[1, 0.3]], 6);
      }
      for (const q of [[0.24, -0.2], [0.33, 0.16]]) S.quad(wood, [[0.05, 1.2, 0], [0.05, 1.16, 0], [0.07, 1.16 - q[0], q[1] - 0.04], [0.07, 1.16 - q[0], q[1] + 0.04]], [1, 0, 0], [P.red, 1]);
      dark([s.x, s.z], [s.x + SHADE[0] * 1.2, s.z + SHADE[1] * 1.2], 0.08, shade);
      const made = [make('wood', wood, g), make('gold', gold, g), make('wild', shade)];
      hung.set(s.id, made);
      made.forEach((m) => (m.gone = gone.has(s.id)));
      return made;
    });
    H.Landmarks({ THREE, S, tools, props, woods, land, group, stand, lettered });
    let since = 0;
    /** Make what is near enough, a little at a time, and show only that. */
    function stock(x, z, most) {
      let n = 0;
      const fresh = [];
      for (const q of later) {
        const d = Math.hypot(q.x - x, q.z - z);
        if (d < q.far && !q.made && n < most) {
          q.made = q.build().filter(Boolean);
          fresh.push(...q.made);
          n++;
        }
        if (q.made) for (const m of q.made) m.visible = d < q.far + 12 && !m.gone;
      }
      if (fresh.length) paint.scenery(fresh);
    }

    /** Set out a course (cross.js): flags, fences of its own, and the logs it uses as high as it wants them. null: clear it away. */
    function course(next) {
      if (next === set) return;
      const undo = (q) => {
        for (const m of q.made || []) S.drop(m);
        q.made = null;
      };
      const touched = new Set([set, next].flatMap((c) => (c ? c.fences.filter((f) => f.log >= 0).map((f) => f.log) : [])));
      for (let i = later.length - 1; i >= 0; i--) {
        const q = later[i];
        if (q.log && touched.has(q.log.i)) undo(q);
        else if (q.set) undo(q), later.splice(i, 1);
      }
      set = next;
      if (!next) return;
      for (const f of [...next.fences.filter((q) => q.log < 0), { ...next.finish, finish: true }]) {
        stand(f.x, f.z, 260, () => {
          const [wood, shade] = [heap(), heap()];
          if (f.finish) props.finish(f, H.CROSS.FINISH, wood, shade);
          else {
            if (!f.water) props.jump(f, wood, shade);
            props.flags(f, wood, shade);
          }
          return [make('wood', wood), make('wild', shade)];
        });
        later[later.length - 1].set = true;
      }
    }

    // ================================================================
    function ready(x, z) {
      spread(x, z, 99);
      stock(x, z, 99);
      woods.see(camera, true);
      since = 0;
    }
    function step(dt, at) {
      props.step(dt);
      const { x, z } = camera.position;
      hills.position.set(x, -3, z);
      if (++since % 3 === 0) spread(at.x, at.z, 1);
      if (since % 9 === 1) stock(at.x, at.z, 1);
      woods.see(camera);
    }
    paint.scenery(tools.meshes);
    return {
      id: 'chase', group, ground, ready, step, land, woods, tiles, course,
      meshes: tools.meshes, hoof: props.hoof, about: props.about, flee: props.flee,
      /** What out.look() gave, as view.gaze() wants it. */
      frame(q) {
        if (q.kind === 'sight') return props.frameSight(q.sight);
        const at = later.find((l) => l.x === q.x && l.z === q.z);
        return props.frame(q.x, q.z, (at && at.made) || []);
      },
      clear: 1.5, // metres round the horse, towards the camera, in which nothing grows
      /** Which picture the boards show: this one's names, or the ring's letters. */
      shown: (on) => paint.sign(on ? written : board),
      shoes(found) {
        gone = found;
        for (const [id, list] of hung) for (const m of list) {
          m.gone = gone.has(id);
          if (m.gone) m.visible = false;
        }
      },
      dispose() {
        free();
        written.dispose();
        tools.meshes.forEach((m) => m.geometry.dispose());
      },
    };
  };
})();
