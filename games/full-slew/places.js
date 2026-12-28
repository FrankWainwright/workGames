// Full Slew: the places. Builds the road and everything round it, once, when a circuit is opened.
//
//   const place = FullSlew.makePlace({ THREE, L, paint, M, track, theme });
//   scene.add(place.group);
//   place.step(dt, camera);        // what moves by itself
//   place.dispose();
//
// Nothing here may reach into the road (tested): `room` and `clear` say how much there is. What you are meant to drive
// through has `userData.open`. The dice are its own (L.rng), so a place is the same every time.
//
// Meridian Bay, Farside and Infall are at the end of this file. Every other place has a file of its own, place-<id>.js,
// that puts itself in FullSlew.PLACES:
//   { theme,                      its colours, like those in paint.js
//     sky,                        GLSL, like those in sky.js
//     post(theme, M), gate(theme, M),        what stands along the rails, and what the road goes through (meshes)
//     build(tools) }              the scenery; `tools` is everything under "tools" below
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const ease = (t) => t * t * (3 - 2 * t);

  FS.PLACES = FS.PLACES || {};

  function makePlace({ THREE, L, paint, M, track, theme }) {
    const home = FS.PLACES[theme.kind];
    const S = L.shapes;
    const { STUFF, wearing } = FS;
    const group = new THREE.Group();
    const steps = [];
    const own = []; // materials
    const here = {};
    const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    const geo = (mesh) => L.three.geometry(THREE, mesh);
    const keep = (material) => (own.push(material), material);
    const roll = L.rng(`place ${track.id}`);

    // ================================================================ tools
    /** A matrix that stands a thing on the road at s, x metres right and h up, its z looking back down the road. */
    function onRoad(s, x = 0, h = 0, scale = 1, turn = 0) {
      const p = track.at(s, here);
      const m = new THREE.Matrix4().makeBasis(vec(p.r), vec(p.u), vec(p.f).negate());
      m.setPosition(p.x + p.r[0] * x + p.u[0] * h, p.y + p.r[1] * x + p.u[1] * h, p.z + p.r[2] * x + p.u[2] * h);
      if (turn) m.multiply(new THREE.Matrix4().makeRotationY(turn));
      return m.scale(typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : vec(scale));
    }
    /** A matrix from a place, a size and turns about x, y and z. */
    const stand = (at, scale = 1, rot = [0, 0, 0]) => {
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
      m.setPosition(...at);
      return m.scale(typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : vec(scale));
    };
    function many(mesh, mats, material, colours) {
      const inst = new THREE.InstancedMesh(geo(mesh), material, Math.max(1, mats.length));
      inst.count = mats.length;
      mats.forEach((m, i) => inst.setMatrixAt(i, m));
      // Always with colours: three.js does not notice when one material draws some things with them and some without.
      const white = new THREE.Color('#ffffff');
      mats.forEach((m, i) => inst.setColorAt(i, colours ? new THREE.Color(colours[i]) : white));
      inst.frustumCulled = false;
      group.add(inst);
      return inst;
    }
    /** A mesh for paint.light: every corner has a `fade`. */
    function lit(mesh, material) {
      const g = geo(mesh);
      g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(mesh.vertices).fill(1), 1));
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false;
      group.add(m);
      return m;
    }
    /** An upright sheet w × h round `at`, turned about y; its UVs go from 0 to 1. */
    function sheet(mesh, at, w, h, turn, colour) {
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => mesh.vert(at[0] + (a * w * c) / 2, at[1] + (b * h) / 2, at[2] - (a * w * s) / 2, s, 0, c, a * 0.5 + 0.5, b * 0.5 + 0.5, colour));
      mesh.quad(...ids);
    }

    const samples = [];
    let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < track.N; i += 8) {
      const [x, y, z] = [track.P[i * 3], track.P[i * 3 + 1], track.P[i * 3 + 2]];
      samples.push([x, y, z]);
      [x0, x1, z0, z1] = [Math.min(x0, x), Math.max(x1, x), Math.min(z0, z), Math.max(z1, z)];
    }
    /** How far a thing of height h that stands at x, z is from the road. */
    const room = (x, z, h) => samples.reduce((m, p) => (p[1] < h + 45 ? Math.min(m, Math.hypot(p[0] - x, p[2] - z)) : m), 1e9);
    /** How far a point in the air is from the road. */
    const clear = (x, y, z) => samples.reduce((m, p) => Math.min(m, Math.hypot(p[0] - x, p[1] - y, p[2] - z)), 1e9);

    // ================================================================ the road
    /** One mesh, a ring of corners every 6 m, nothing where there is a gap. */
    function roadMesh() {
      const H = track.half;
      // [x, h, part, what goes in info.x]; pairs make the flat strips. A rail's info.x is ±(100 + metres up it).
      // The deck is eight strips wide: a corkscrew twists it, and one flat strip would put a kink in every line.
      const deck = Array.from({ length: 8 }, (_, i) => [-H + (i * H) / 4, -H + ((i + 1) * H) / 4]).map(([a, b]) => [[a, 0, 0, a], [b, 0, 0, b], [0, 1]]);
      const edge = (q) => [
        [[q * H, 0, 1, q * 100], [q * (H + 0.35), 2, 1, q * 102], [-q * 0.98, 0.17]],
        [[q * (H + 0.35), 2, 2, q], [q * (H + 1.5), 2, 2, q], [0, 1]],
        [[q * (H + 1.5), 2, 4, q], [q * (H + 1.1), -1.8, 4, q], [q, 0]],
        [[q * (H + 1.1), -1.8, 3, q], [q * H * 0.42, -4.6, 3, q], [q * 0.29, -0.96]],
      ];
      const strips = [...deck, ...edge(1), [[H * 0.42, -4.6, 3, 1], [-H * 0.42, -4.6, 3, 1], [0, -1]], ...edge(-1)];
      const every = 3;
      const rings = Math.floor(track.N / every);
      const per = strips.length * 2;
      const pos = new Float32Array((rings + 1) * per * 3);
      const nor = new Float32Array((rings + 1) * per * 3);
      const info = new Float32Array((rings + 1) * per * 4);
      const idx = [];
      let v = 0;
      for (let j = 0; j <= rings; j++) {
        const s = j === rings ? track.length : j * every * track.step;
        const p = track.at(s, here);
        // Bends are shown a little early, so that the arrows warn you.
        const bend = track.bend(s + 20, s + 130);
        for (const [a, b, n] of strips) {
          for (const c of [a, b]) {
            for (let k = 0; k < 3; k++) {
              pos[v * 3 + k] = [p.x, p.y, p.z][k] + p.r[k] * c[0] + p.u[k] * c[1];
              nor[v * 3 + k] = p.r[k] * n[0] + p.u[k] * n[1];
            }
            info.set([c[3], s, c[2], bend], v * 4);
            v++;
          }
        }
        if (j === rings) break;
        const i = j * every;
        if (track.gap[i] || track.gap[(i + every) % track.N]) continue;
        for (let k = 0; k < strips.length; k++) {
          const a = j * per + k * 2;
          idx.push(a, a + 1, a + per + 1, a, a + per + 1, a + per);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('info', new THREE.BufferAttribute(info, 4));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
      const mesh = new THREE.Mesh(g, paint.road);
      mesh.userData.open = true;
      mesh.renderOrder = -2;
      mesh.frustumCulled = false;
      group.add(mesh);
    }

    const solid = keep(paint.solid());
    const kinds = track.circuit.pieces;
    /** Is the road from a to b flat, unbroken and nearly straight? Then something may stand close beside it. */
    function quiet(a, b, most = 0.0012) {
      for (let s = a; s <= b; s += 20) {
        const p = track.at(s, here);
        if (p.gap || p.u[1] < 0.93 || kinds[p.piece].loop || kinds[p.piece].roll || Math.abs(p.f[1]) > 0.35) return false;
      }
      return Math.abs(track.bend(a, b)) < most;
    }

    /** Is another part of the road near s? */
    const busy = (s, far = 85) => samples.some((q, i) => {
      const p = track.at(s, here);
      return Math.abs(((i * 8 * track.step - s + track.length * 1.5) % track.length) - track.length / 2) > 260 && Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z) < far;
    });
    /** Quiet stretches for a tunnel or a wall: a list of [start, metres], in whole units and at least three of them. */
    function runs({ unit = 30, most = 330, bend = 0.0028, rest = [180, 420] } = {}) {
      const out = [];
      for (let s = 230; s < track.length - 200; ) {
        let long = 0;
        while (long < most && quiet(s + long, s + long + unit, bend) && !busy(s + long)) long += unit;
        if (long < unit * 3) {
          s += 40;
          continue;
        }
        out.push([s, long]);
        s += long + roll.range(...rest);
      }
      return out;
    }

    // ================================================================ what every place has, in its own shape
    function furniture() {
      const gates = [];
      const posts = [[], []];
      let next = 150;
      for (let s = 0; s < track.length - 60; s += 10) {
        const p = track.at(s, here);
        const piece = kinds[p.piece];
        const { gap } = p;
        // Gates: close together over gaps and corkscrews, far apart elsewhere, none on bends, where they hide the road.
        if (s >= next && Math.abs(track.bend(s, s + 120)) < 0.0012) {
          gates.push(onRoad(s, 0, 0));
          next = s + (gap ? 60 : piece.roll ? 78 : piece.loop ? 150 : 340);
        }
        if (s % 60 === 0 && !gap && !piece.roll && !track.at(s + 12, here).gap) { // a corkscrew would twist them over the road
          posts[0].push(onRoad(s, track.half + 1, 2));
          posts[1].push(onRoad(s, -track.half - 1, 2, [-1, 1, 1]));
        }
      }
      const post = home ? home.post(theme, M) : M.post(theme.kind, theme);
      many(post, posts[0], solid);
      many(post, posts[1], solid);
      const gate = home ? home.gate(theme, M) : { bay: M.portal, farside: M.truss, infall: M.rib }[theme.kind](theme);
      many(gate, gates, solid);
      if (theme.kind === 'bay') {
        const film = keep(paint.light('film', theme.rail));
        const disc = S.mesh();
        disc.quad(...[[-27, -27, 0, 0], [27, -27, 1, 0], [27, 27, 1, 1], [-27, 27, 0, 1]].map(([x, y, u, v]) => disc.vert(x, y + 6, 0, 0, 0, 1, u, v)));
        const mesh = geo(disc);
        mesh.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(4).fill(1), 1));
        const inst = new THREE.InstancedMesh(mesh, film, gates.length);
        gates.forEach((m, i) => inst.setMatrixAt(i, m));
        inst.frustumCulled = false;
        inst.userData.open = true;
        group.add(inst);
      }

      // Boost pads.
      const pad = keep(paint.light('pad', theme.pad, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      flat.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(4).fill(1), 1));
      for (const q of track.pads) {
        const mesh = new THREE.Mesh(flat, pad);
        mesh.userData.open = true;
        mesh.matrixAutoUpdate = false;
        mesh.matrix = onRoad(q.s + q.long / 2, q.x, 0.08, [q.half * 2, 1, q.long * 1.6]);
        mesh.frustumCulled = false;
        group.add(mesh);
      }
    }

    /** Traffic, far off: lanes of moving beads. */
    function traffic(lanes, colour) {
      const m = S.mesh();
      for (const { at, long, turn, tight, red } of lanes) {
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        for (const [dx, dy] of [[1.1, 0], [0, 1.1]]) {
          const ids = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => m.vert(at[0] + c * dx * a + s * long * (b - 0.5), at[1] + dy * a, at[2] - s * dx * a + c * long * (b - 0.5), 0, 1, 0, a * 0.5 + 0.5, b, [tight, red, 0]));
          m.quad(...ids);
        }
      }
      lit(m, keep(paint.light('lane', colour, { vertexColors: true }))).userData.open = true;
    }

    // ================================================================ Meridian Bay
    function bay() {
      const kindsOf = [[], [], [], []];
      const tints = [[], [], [], []];
      const spots = [];
      for (let i = 0; i < 2600 && spots.length < 330; i++) {
        const x = roll.range(x0 - 1300, x1 + 1300);
        const z = roll.range(z0 - 1300, z1 + 1300);
        const near = room(x, z, 0);
        const k = roll.int(0, 3);
        const w = roll.range(34, 72) * (k === 2 ? 1.25 : 1);
        const h = roll.range(130, 330) * (roll.chance(0.16) ? 1.75 : 1);
        if (near > 1100 && !roll.chance(0.4)) continue;
        if (room(x, z, h) < 48 + w * 0.75 || spots.some(([a, b, c]) => Math.hypot(a - x, b - z) < (c + w) * 0.8)) continue;
        spots.push([x, z, w]);
        kindsOf[k].push(stand([x, -2, z], [w, h, w * roll.range(0.75, 1.2)], [0, roll.pick([0, 0, 0.4, 0.8]), 0]));
        tints[k].push(roll.pick(['#2a2e3c', '#232838', '#30303a', '#1f2430']));
      }
      const mirror = new THREE.Group();
      mirror.scale.y = -1;
      const sunk = keep(paint.solid({ dim: 0.8 }));
      kindsOf.forEach((mats, k) => {
        const inst = many(M.tower(k), mats, solid, tints[k]);
        // The same towers upside down below the water.
        const twin = new THREE.InstancedMesh(inst.geometry, sunk, mats.length);
        twin.instanceMatrix = inst.instanceMatrix;
        twin.instanceColor = inst.instanceColor;
        twin.frustumCulled = false;
        mirror.add(twin);
      });
      group.add(mirror);

      // Decks in the air, and great rings standing in the water.
      const decks = [];
      for (let i = 0; i < 900 && decks.length < 16; i++) {
        const R = roll.range(60, 150);
        const at = [roll.range(x0 - 700, x1 + 700), roll.range(170, 520), roll.range(z0 - 700, z1 + 700)];
        if (clear(...at) < R + 60 || spots.some(([a, b, c]) => Math.hypot(a - at[0], b - at[2]) < (c + R) * 0.75)) continue;
        spots.push([at[0], at[2], R]);
        decks.push(stand(at, R, [0, roll.range(0, 6), 0]));
      }
      many(M.saucer(theme), decks, solid);
      const rings = [];
      for (let i = 0; i < 600 && rings.length < 5; i++) {
        const k = roll.range(4, 7);
        const at = [roll.range(x0 - 500, x1 + 500), k * 12, roll.range(z0 - 500, z1 + 500)];
        if (room(at[0], at[2], k * 40) < k * 33 + 50 || spots.some(([a, b, c]) => Math.hypot(a - at[0], b - at[2]) < c + k * 26)) continue;
        spots.push([at[0], at[2], k * 30]);
        rings.push(stand(at, k, [0, roll.range(0, 3), 0]));
      }
      many(M.portal(theme), rings, solid);

      // Grandstands along quiet stretches, and on the outside of wide bends.
      const seats = [[], []];
      for (let s = 40; s < track.length - 300; s += 24) {
        const bend = track.bend(s, s + 24);
        const block = Math.floor(s / 430);
        if (!quiet(s - 24, s + 48, 0.0042) || L.hash(block, 5, 1) % 5 > 2 || s % 430 > 330) continue;
        const side = Math.abs(bend) > 0.0008 ? -Math.sign(bend) : L.hash(block, 9, 2) % 2 ? 1 : -1;
        const p = track.spot(s + 12, side * (track.half + 14), 10);
        if (samples.some((q, i) => Math.abs(((i * 8 * track.step - s + track.length * 1.5) % track.length) - track.length / 2) > 200 && Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 60)) continue;
        seats[side > 0 ? 0 : 1].push(onRoad(s + 12, side * (track.half + 3), 0.4, [side, 1, 1]));
      }
      const stands = M.stand(theme);
      seats.forEach((mats) => many(stands, mats, solid));

      // Screens.
      const screens = S.mesh();
      for (let i = 0, n = 0; i < 500 && n < 34; i++) {
        const s = roll.range(0, track.length);
        const side = roll.sign();
        const p = track.at(s, here);
        const at = track.spot(s, side * roll.range(44, 95), 0);
        at[1] = p.y + roll.range(14, 60);
        const h = roll.range(18, 40);
        if (clear(...at) < 34 + h * 0.4) continue;
        // Turned to whoever is coming.
        sheet(screens, at, h * 0.62, h, Math.atan2(-p.f[0], -p.f[2]) + side * 0.35, [roll.pick([0.15, 0.95, 0.3]), roll.pick([0.5, 0.85]), roll.pick([1, 0.35])]);
        n++;
      }
      lit(screens, keep(paint.light('screen', '#ffffff', { vertexColors: true })));
      traffic(Array.from({ length: 16 }, () => ({ at: [roll.range(x0, x1), roll.range(120, 420), roll.range(z0, z1)], long: roll.range(2500, 5000), turn: roll.pick([0, 1.57]) + roll.range(-0.2, 0.2), tight: roll.range(0.5, 1), red: roll.chance(0.5) ? 0.9 : 0 })), '#ffe2b0');

      const water = new THREE.Mesh(new THREE.CircleGeometry(14000, 64).rotateX(-Math.PI / 2), paint.water);
      water.frustumCulled = false;
      water.userData.open = true;
      water.renderOrder = -1; // before every other thing that is see-through
      group.add(water);
      steps.push((dt, camera) => {
        water.position.set(camera.position.x, 0, camera.position.z);
      });
    }

    /**
     * Ground that follows the road, some way below it, and rises into hills away from it. o: { colour, pad: how far it
     * goes on, deep: how far below the road, clear: and how far at least, rise: how high the hills are, more(x, z, h, far):
     * anything on top of that }. Returns { height(x, z), mesh (for paint.solid({ rock })), at: where it goes, lowest, plain }.
     */
    function land({ colour = '#6f6b6a', pad = 1700, deep = 46, clear: least = 24, rise = 250, sink = 120, more } = {}) {
      const noise = L.noise(track.id);
      const [w, d] = [x1 - x0 + pad * 2, z1 - z0 + pad * 2];
      const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      const n = 128;
      const H = new Float32Array((n + 1) * (n + 1));
      const top = new Float32Array((n + 1) * (n + 1));
      const far = new Float32Array((n + 1) * (n + 1));
      const lowest = samples.reduce((m, p) => Math.min(m, p[1]), 1e9);
      for (let j = 0, i = 0; j <= n; j++) {
        for (let k = 0; k <= n; k++, i++) {
          const [x, z] = [cx + (k / n - 0.5) * w, cz + (j / n - 0.5) * d];
          let near = 1e9;
          let low = 1e9; // the lowest road close by
          let sum = 0;
          let all = 0;
          for (const p of samples) {
            const q = Math.hypot(p[0] - x, p[2] - z);
            near = Math.min(near, q);
            if (q < 105) low = Math.min(low, p[1]);
            const v = 1 / (q * q * q + 3e5);
            sum += v * Math.min(p[1], lowest + 210);
            all += v;
          }
          far[i] = near;
          top[i] = low - least;
          H[i] = sum / all - deep;
        }
      }
      // Smooth the lie of the land, then put the rocks on it.
      for (let round = 0; round < 3; round++) for (let i = n + 2; i < H.length - n - 2; i++) H[i] = (H[i] * 2 + H[i - 1] + H[i + 1] + H[i - n - 1] + H[i + n + 1]) / 6;
      for (let j = 0, i = 0; j <= n; j++) {
        for (let k = 0; k <= n; k++, i++) {
          const [u, v] = [(k / n) * (w / 420), (j / n) * (d / 420)];
          const away = ease(clamp((far[i] - 40) / 420));
          const crest = noise.ridge(u, v, { octaves: 4 });
          H[i] += (crest - 0.42) * (34 + rise * away) + (noise.fbm(u * 5, v * 5, { octaves: 3 }) - 0.5) * 34 + away * 40;
          if (more) H[i] = more(cx + (k / n - 0.5) * w, cz + (j / n - 0.5) * d, H[i], far[i], noise);
          H[i] = Math.min(H[i], top[i]);
          // Down to the plain at the rim of the map.
          const rim = Math.min(k, n - k, j, n - j) / 12;
          H[i] = H[i] * ease(clamp(rim)) + (lowest - sink) * (1 - ease(clamp(rim)));
        }
      }
      const ground = (x, z) => {
        const [a, b] = [clamp(((x - cx) / w + 0.5) * n, 0, n - 0.001), clamp(((z - cz) / d + 0.5) * n, 0, n - 0.001)];
        const [k, j] = [Math.floor(a), Math.floor(b)];
        const [s, t] = [a - k, b - j];
        const at = (q, r) => H[r * (n + 1) + q];
        return (at(k, j) * (1 - s) + at(k + 1, j) * s) * (1 - t) + (at(k, j + 1) * (1 - s) + at(k + 1, j + 1) * s) * t;
      };
      const mesh = wearing(S.plane(w, d, { segments: n, height: (x, z) => ground(x + cx, z + cz), colour }).crease(38), STUFF.paint);
      return { height: ground, mesh, at: [cx, 0, cz], lowest, wide: [w, d] };
    }

    // ================================================================ Farside
    function farside() {
      const { height: ground, mesh, at: [cx, , cz], lowest } = land();
      const rocky = keep(paint.solid({ rock: 1 }));
      const soil = new THREE.Mesh(geo(mesh), rocky);
      soil.position.set(cx, 0, cz);
      soil.frustumCulled = false;
      group.add(soil);
      const plain = new THREE.Mesh(geo(wearing(S.plane(26000, 26000, { segments: 2, colour: '#5c5958' }), STUFF.paint)), rocky);
      plain.position.set(cx, lowest - 122, cz);
      plain.frustumCulled = false;
      group.add(plain);

      // Boulders near the road, for speed.
      const stones = [[], [], []];
      for (let i = 0; i < 1500 && stones[0].length + stones[1].length + stones[2].length < 560; i++) {
        const p = track.spot(roll.range(0, track.length), roll.sign() * (30 + 260 * roll() ** 2), 0);
        const size = roll.range(4, 15) * (roll.chance(0.1) ? 2.2 : 1);
        const y = ground(p[0], p[2]);
        if (clear(p[0], y, p[2]) < size + 24) continue;
        stones[i % 3].push(stand([p[0], y + size * 0.1, p[2]], [size, size * roll.range(0.6, 1.3), size], [roll.range(-0.4, 0.4), roll.range(0, 6), roll.range(-0.4, 0.4)]));
      }
      stones.forEach((mats, i) => many(M.rock(20 + i, 1), mats, rocky, mats.map(() => roll.pick(['#d8d8e0', '#b8b8c4', '#eceaf0']))));

      // Domes.
      const domes = [];
      for (let i = 0; i < 1500 && domes.length < 13; i++) {
        const s = roll.range(0, track.length);
        const R = roll.range(70, 165);
        const p = track.spot(s, roll.sign() * roll.range(R + 60, R + 420), 0);
        const y = ground(p[0], p[2]);
        if (room(p[0], p[2], y + R) < R + 45 || domes.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < q[3] + R + 20)) continue;
        domes.push([p[0], Math.max(y, lowest - 90) + 4, p[2], R]);
      }
      const places = domes.map(([x, y, z, R]) => stand([x, y, z], R, [0, roll.range(0, 6), 0]));
      many(M.dome(), places, paint.dome);
      many(M.skirt(theme), places, solid);
      const masts = [];
      for (let i = 0; i < 400 && masts.length < 26; i++) {
        const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(60, 240), 0);
        const y = ground(p[0], p[2]);
        if (room(p[0], p[2], y + 60) < 48 || domes.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < q[3] * 1.2)) continue;
        masts.push(stand([p[0], y - 2, p[2]], roll.range(0.9, 1.7), [0, roll.range(0, 6), 0]));
      }
      many(M.mast(theme), masts, solid);

      // Runs of cage, and runs between great walls with strings of lamps across.
      const [cages, left, right, strings] = [[], [], [], []];
      for (let s = 230; s < track.length - 200; ) {
        const caged = L.hash(Math.floor(s / 300), 3, 7) % 2;
        const unit = caged ? 40 : 30;
        let long = 0;
        while (long < (caged ? 280 : 330) && quiet(s + long, s + long + unit, caged ? 0.0032 : 0.0024) && !busy(s + long)) long += unit;
        if (long < unit * 3) {
          s += 40;
          continue;
        }
        for (let q = 0; q < long; q += unit) {
          if (caged) cages.push(onRoad(s + q + unit / 2));
          else {
            right.push(onRoad(s + q + unit / 2, track.half + 11, -2));
            left.push(onRoad(s + q + unit / 2, -track.half - 11, -2, [-1, 1, 1]));
            if ((q / unit) % 2) strings.push(onRoad(s + q, 0, 29, [1, 1, 1], roll.range(-0.35, 0.35)));
          }
        }
        s += long + roll.range(180, 420);
      }
      many(M.truss(theme), cages, solid);
      const wall = M.wall(theme);
      many(wall, left, solid);
      many(wall, right, solid);
      many(M.cable(theme), strings, solid);
    }

    // ================================================================ Infall
    function infall() {
      const rocky = keep(paint.solid({ rock: 0.9 }));
      // Rocks: thin near the road, thick in a belt that winds round it.
      const stones = [[], [], [], []];
      const count = () => stones.reduce((a, b) => a + b.length, 0);
      for (let i = 0; i < 5000 && count() < 900; i++) {
        const close = i % 3;
        const p = track.spot(roll.range(0, track.length), 0, 0);
        const size = close ? roll.range(1.5, 13) : roll.range(18, 95) * (roll.chance(0.12) ? 1.8 : 1);
        const reach = close ? 40 + 200 * roll() ** 1.6 : roll.range(130, 1100);
        const [a, b] = [roll.range(0, Math.PI * 2), roll.range(-0.6, 0.6)];
        const at = [p[0] + Math.cos(a) * Math.cos(b) * reach, p[1] + Math.sin(b) * reach, p[2] + Math.sin(a) * Math.cos(b) * reach];
        if (clear(...at) < size * 1.35 + 34) continue;
        stones[(size > 30 ? 0 : 2) + (i % 2)].push(stand(at, [size, size * roll.range(0.6, 1), size * roll.range(0.7, 1.2)], [roll.range(0, 6), roll.range(0, 6), 0]));
      }
      stones.forEach((mats, i) => many(M.rock(40 + i, i < 2 ? 2 : 1), mats, rocky, mats.map(() => roll.pick(['#8f96a8', '#7a7f8e', '#a59c94', '#6c7488']))));

      // Pieces of whatever was here before.
      const wrecks = [[], []];
      const spots = [];
      for (let i = 0; i < 900 && spots.length < 46; i++) {
        const p = track.spot(roll.range(0, track.length), 0, 0);
        const size = roll.range(110, 420);
        const [a, reach] = [roll.range(0, Math.PI * 2), roll.range(120, 700)];
        const at = [p[0] + Math.cos(a) * reach, p[1] + roll.range(-190, 160), p[2] + Math.sin(a) * reach];
        if (clear(...at) < size * 0.62 + 30 || spots.some((q) => Math.hypot(q[0] - at[0], q[1] - at[1], q[2] - at[2]) < (q[3] + size) * 0.5)) continue;
        spots.push([...at, size]);
        wrecks[i % 2].push(stand(at, size, [roll.range(-0.5, 0.5), roll.range(0, 6), roll.range(-0.6, 0.6)]));
      }
      wrecks.forEach((mats, i) => many(M.wreck(theme, i + 1), mats, solid));

      // Old roads that wind away into the hole.
      const hole = vec(theme.at).normalize();
      const across = new THREE.Vector3().crossVectors(hole, new THREE.Vector3(0, 1, 0)).normalize();
      const over = new THREE.Vector3().crossVectors(across, hole);
      const middle = new THREE.Vector3((x0 + x1) / 2, 600, (z0 + z1) / 2);
      const ruins = S.mesh();
      for (let r = 0; r < 4; r++) {
        const [phase, wide] = [r * 1.7 + 0.4, 15 - r];
        const rows = [];
        const n = 130;
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const a = phase + t * 7.5;
          const R = 2300 * (1 - t) ** 1.25 + 330 * (1 - t) + 45;
          const c = middle.clone().addScaledVector(hole, 900 + 5200 * t).addScaledVector(across, Math.cos(a) * R).addScaledVector(over, Math.sin(a) * R * 0.92);
          rows.push(c);
        }
        for (let i = 0; i < n; i++) {
          // Pieces are missing, more towards the hole.
          if (L.hash(i, r, 5) % 100 < 6 + i * 0.12 || clear(rows[i].x, rows[i].y, rows[i].z) < 130) continue;
          const [p, q] = [rows[i], rows[i + 1]];
          const f = q.clone().sub(p).normalize();
          const centre = middle.clone().addScaledVector(hole, p.clone().sub(middle).dot(hole));
          const u = centre.sub(p).normalize();
          const side = new THREE.Vector3().crossVectors(f, u).normalize().multiplyScalar(wide);
          const corner = (o, k, l) => o.clone().addScaledVector(side, k).addScaledVector(u, l);
          const face = (a, b, c, d, normal, colour, stuff) => ruins.quad(...[a, b, c, d].map((v) => ruins.vert(v.x, v.y, v.z, normal.x, normal.y, normal.z, stuff, 0, colour)));
          face(corner(p, -1, 0), corner(p, 1, 0), corner(q, 1, 0), corner(q, -1, 0), u, theme.steel, STUFF.metal);
          face(corner(p, 1, -5), corner(p, -1, -5), corner(q, -1, -5), corner(q, 1, -5), u.clone().negate(), theme.steelB, STUFF.metal);
          for (const k of [-1, 1]) face(corner(p, k * 1.04, -5), corner(p, k * 1.04, 2.5), corner(q, k * 1.04, 2.5), corner(q, k * 1.04, -5), side.clone().normalize().multiplyScalar(k), theme.steelB, STUFF.metal);
          if (i % 2) for (const k of [-1, 1]) face(corner(p, k * 0.96, 0.6), corner(p, k * 0.9, 0.6), corner(q, k * 0.9, 0.6), corner(q, k * 0.96, 0.6), u, k > 0 ? theme.railB : theme.rail, STUFF.light);
        }
      }
      const ruin = new THREE.Mesh(geo(ruins), solid);
      ruin.frustumCulled = false;
      group.add(ruin);

      // Dust that glitters as you pass is the streaks' job (look.js); here, a few slow big rocks turn by themselves.
      const turning = [];
      for (let i = 0; i < 300 && turning.length < 7; i++) {
        const p = track.spot(roll.range(0, track.length), 0, 0);
        const size = roll.range(35, 80);
        const [a, reach] = [roll.range(0, Math.PI * 2), roll.range(size * 1.4 + 45, 300)];
        const at = [p[0] + Math.cos(a) * reach, p[1] + roll.range(-40, 90), p[2] + Math.sin(a) * reach];
        if (clear(...at) < size * 1.35 + 34) continue;
        const mesh = new THREE.Mesh(turning.length ? turning[0].mesh.geometry : geo(M.rock(60, 3)), rocky);
        mesh.position.set(...at);
        mesh.scale.setScalar(size);
        mesh.rotation.set(roll.range(0, 6), roll.range(0, 6), 0);
        group.add(mesh);
        turning.push({ mesh, rate: roll.range(0.05, 0.16) * roll.sign() });
      }
      steps.push((dt) => {
        for (const t of turning) t.mesh.rotateY(t.rate * dt);
      });
    }

    roadMesh();
    furniture();
    if (home) {
      home.build({
        THREE, L, S, M, paint, track, theme, group, steps, roll, solid, STUFF, wearing, clamp, ease,
        geo, vec, keep, onRoad, stand, many, lit, sheet, samples, room, clear, quiet, busy, runs, land, traffic, around: [x0, x1, z0, z1],
      });
    } else ({ bay, farside, infall })[theme.kind]();

    return {
      group,
      onRoad,
      step: (dt, camera) => steps.forEach((f) => f(dt, camera)),
      dispose() {
        const seen = new Set();
        group.traverse((o) => {
          if (o.geometry && !seen.has(o.geometry)) {
            seen.add(o.geometry);
            o.geometry.dispose();
          }
        });
        own.forEach((m) => paint.drop(m));
      },
    };
  }

  Object.assign(FS, { makePlace });
})();
