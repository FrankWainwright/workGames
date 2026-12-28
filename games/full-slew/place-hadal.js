// Full Slew: Hadal, the bottom of an ocean. Everything that shines down here is alive, or keeps somebody alive.
// What a place file holds is described at the top of places.js.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  FS.PLACES = FS.PLACES || {};

  const theme = {
    kind: 'hadal', at: [0, 1, 0], sunAt: [0.3, 0.92, -0.25], sun: '#5fd8d2', key: 0.7, ambient: 3.4, stars: 0,
    deckA: '#0b1418', deckB: '#14232a', line: '#c8fff4', rail: '#25ffc4', railB: '#2f8cff', warn: '#ff5c2e', pad: '#d8ff4a',
    steel: '#2c4148', steelB: '#15242b', lamp: '#ffd28a', lampB: '#4affd8', gloss: 0.9, plasma: 0, haze: 2500, floor: 'sand',
  };

  // Black water, a pale stain where the surface must be, drifts of plankton, and the walls of the trench.
  const sky = /* glsl */ `
    vec4 place(vec3 d) {
      float h = d.y;
      vec3 c = mix(vec3(0.012, 0.075, 0.1), vec3(0.004, 0.02, 0.05), smoothstep(0.0, 0.45, abs(h)));
      float up = smoothstep(0.1, 1.0, h);
      vec2 q = d.xz / max(h, 0.25);
      float wave = ridge(vec3(q * 1.5, 3.0) + fbm(vec3(q, 1.0)));
      c += vec3(0.04, 0.34, 0.38) * up * up * (0.2 + 1.1 * smoothstep(0.45, 0.95, wave));
      float a = atan(d.z, d.x);
      vec3 round_ = vec3(cos(a), sin(a), 0.0);
      // Shafts of light that come down leaning.
      float shaft = ridge(vec3(round_.xy * 3.4 + h * 0.5, 7.0));
      c += vec3(0.02, 0.17, 0.19) * smoothstep(0.6, 0.95, shaft) * smoothstep(0.0, 0.35, h) * smoothstep(1.0, 0.4, h);
      float low = smoothstep(0.55, 0.05, abs(h - 0.05));
      float n = fbm(d * 3.0 + fbm(d * 2.0 + 5.0) * 1.7);
      float m = fbm(d * 2.3 + 30.0 + fbm(d * 3.1) * 1.2);
      c += vec3(0.0, 0.34, 0.3) * smoothstep(0.52, 0.8, n) * low;
      c += vec3(0.34, 0.05, 0.36) * smoothstep(0.54, 0.8, m) * low * 0.9;
      float glow = (smoothstep(0.6, 0.85, n) + smoothstep(0.6, 0.85, m)) * low * 0.12;
      for (int i = 0; i < 3; i++) {
        float k = float(i);
        float top = (0.05 + 0.42 * sq(ridge(round_ * (3.0 + k * 1.7) + k * 9.0) - 0.12)) * (1.35 - k * 0.4);
        float is = 1.0 - smoothstep(top - 0.004, top + 0.002, h);
        vec3 wall = mix(vec3(0.016, 0.09, 0.115), vec3(0.004, 0.022, 0.034), k * 0.5) * (0.6 + 0.8 * ridge(vec3(round_.xy * 14.0, h * 22.0)));
        // Colonies on the walls, in seams.
        float seam = smoothstep(0.8, 0.97, ridge(vec3(round_.xy * 9.0, h * 13.0) + k * 4.0));
        float dot_ = step(0.72, hash(floor(vec3(round_.xy * 300.0, h * 320.0))));
        vec3 live = mix(vec3(0.1, 1.0, 0.8), vec3(1.0, 0.25, 0.75), step(0.5, noise(vec3(round_.xy * 4.0, k))));
        c = mix(c, wall + live * seam * dot_ * 0.8, is);
        glow = mix(glow, seam * dot_ * 0.6, is);
      }
      c = mix(c, vec3(0.004, 0.018, 0.028), smoothstep(-0.02, -0.25, h));
      return vec4(c, glow);
    }`;

  /** A lamp-lit collar to be driven through: eight sides, a cluster of lights at every other corner. */
  function gate({ steel, steelB, rail, railB, lamp }, M) {
    const { STUFF } = FS;
    const L = WorkGames.library;
    const m = L.shapes.mesh();
    const R = 29;
    const at = (i, r = R, z = 0) => {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r * 0.88 + 7, z];
    };
    for (let i = 0; i < 8; i++) {
      for (const z of [-2.2, 2.2]) m.add(M.beam(at(i, R, z), at(i + 1, R, z), 1.5, steel));
      m.add(M.beam(at(i, R, -2.2), at(i, R, 2.2), 2.4, steelB));
      m.add(M.beam(at(i, R - 1.1, 0).map((v, k) => v * 0.9 + at(i + 1, R - 1.1, 0)[k] * 0.1), at(i, R - 1.1, 0).map((v, k) => v * 0.1 + at(i + 1, R - 1.1, 0)[k] * 0.9), 0.36, i % 2 ? rail : railB, STUFF.light));
      if (i % 2) continue;
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      for (const [dx, dz] of [[-1.3, 0], [1.3, 0], [0, 1.5]]) {
        m.add(FS.wearing(L.shapes.cylinder(0.95, 1.15, 1.2, { sides: 12, colour: steelB }), STUFF.metal), { at: at(i, R - 2.4).map((v, k) => v + [-Math.sin(a) * dx, Math.cos(a) * dx, dz][k]), rot: [0, 0, a - Math.PI / 2] });
        m.add(FS.wearing(L.shapes.cylinder(0.85, 0.85, 0.1, { sides: 12, colour: lamp }), STUFF.light), { at: at(i, R - 2.45).map((v, k) => v + [-Math.sin(a) * dx, Math.cos(a) * dx, dz][k]), rot: [0, 0, a - Math.PI / 2] });
      }
    }
    return m;
  }

  /** A sea pen of steel: a curled stalk with a lit bulb. */
  function post({ steelB, rail }) {
    const L = WorkGames.library;
    const m = L.shapes.mesh();
    const path = [[1.1, 0, 0], [2.3, 2.2, 0], [3, 4.6, 0], [2.7, 6.9, 0], [1.5, 8.2, 0], [0.5, 8, 0], [0.3, 7.1, 0]];
    m.add(FS.wearing(L.shapes.tube(path, (t) => 0.42 - t * 0.27, { sides: 6, colour: steelB }), FS.STUFF.metal));
    m.add(FS.wearing(L.shapes.ico(0.55, { detail: 1, colour: rail }), FS.STUFF.light), { at: [0.25, 5.95, 0] });
    return m;
  }

  function build(T) {
    const { THREE, L, S, M, paint, track, group, steps, roll, solid, STUFF, wearing, clamp, geo, keep, onRoad, stand, many, lit, samples, room, clear, runs, land } = T;
    const [x0, x1, z0, z1] = T.around;
    const { height, mesh, at, lowest } = land({ colour: '#3e5a60', deep: 52, rise: 210, sink: 60 });
    const rocky = keep(paint.solid({ rock: 0.85 }));
    // Dark silt in the hollows, paler on the crests.
    const n = L.noise('silt');
    mesh.paint((x, y, z, nx, ny) => {
      const k = clamp(0.25 + n.fbm(x / 260, z / 260, { octaves: 3 }) * 0.9 - (1 - ny) * 0.8, 0.12, 1);
      return [0.17 * k, 0.29 * k, 0.33 * k];
    });
    const floor = new THREE.Mesh(geo(mesh), rocky);
    floor.position.set(...at);
    floor.frustumCulled = false;
    group.add(floor);
    const plain = new THREE.Mesh(geo(wearing(S.plane(16000, 16000, { segments: 2, colour: '#16262c' }), STUFF.paint)), rocky);
    plain.position.set(at[0], lowest - 62, at[2]);
    plain.frustumCulled = false;
    group.add(plain);
    const TEAL = '#1cf5c0';
    const PINK = '#ff3fa8';
    const BLUE = '#3f8cff';
    /** A place on the floor beside the road, or null when something `r` wide and `h` high would be in the way. */
    const beside = (near, far, r, h) => {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(near, far), 0);
      const y = height(p[0], p[2]);
      return room(p[0], p[2], y + h) < r + 24 ? null : [p[0], y, p[2]];
    };

    // Kelp of glass: a stalk that sways one way for good, ribbons on it, and a string of lit bladders.
    const kelp = (seed) => {
      const dice = L.rng(`kelp ${seed}`);
      const m = S.mesh();
      const bend = dice.range(5, 10);
      const line = (t) => [Math.sin(t * 2.6 + seed) * bend * t, t * 62, Math.cos(t * 2.1) * bend * 0.6 * t];
      m.add(wearing(S.tube(Array.from({ length: 7 }, (_, i) => line(i / 6)), (t) => 0.75 - t * 0.55, { sides: 4, colour: '#1c4a44' }), STUFF.paint));
      for (let i = 1; i < 12; i++) {
        const t = i / 12;
        const [x, y, z] = line(t);
        const a = i * 2.4;
        const long = 9 + dice.range(-2, 5) * (1 - t);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const edge = [[0, 0, 0.6], [0.5, 2.2, 1.5], [1, 6.5, 0.2]].map(([k, up, w]) => [1, -1].map((q) => m.vert(x + c * long * k - s * w * q, y + up, z + s * long * k + c * w * q, -s * 0.3, 0.9, c * 0.3, STUFF.alive, 0.22, '#1f6a5c')));
        for (const j of [0, 1]) m.quad(edge[j][0], edge[j][1], edge[j + 1][1], edge[j + 1][0]);
        m.add(wearing(S.ico(1 + 0.5 * (1 - t), { detail: 0, colour: i % 3 ? TEAL : BLUE }), STUFF.alive, 1), { at: [x + c, y + 0.6, z + s] });
      }
      return m;
    };
    const kelps = [[], []];
    for (let i = 0; i < 1500 && kelps[0].length + kelps[1].length < 210; i++) {
      const p = beside(34, 330, 9, 70);
      if (p) kelps[i % 2].push(stand([p[0], p[1] - 3, p[2]], roll.range(0.7, 1.5), [0, roll.range(0, 6), 0]));
    }
    kelps.forEach((mats, i) => many(kelp(i + 1), mats, solid));

    // Smokers: chimneys of black stone with fire in their cracks.
    const chimney = (seed) => {
      const dice = L.rng(`smoker ${seed}`);
      const m = S.mesh();
      for (let i = 0; i < 4; i++) {
        const [x, z] = i ? [Math.cos(i * 2.1) * 7, Math.sin(i * 2.1) * 7] : [0, 0];
        const tall = (i ? 26 : 46) + dice.range(-5, 9);
        const r = i ? 3.4 : 5;
        const rows = Array.from({ length: 8 }, (_, k) => [r * (1.5 - k * 0.11) * dice.range(0.82, 1.2), (k / 7) * tall]);
        m.add(wearing(S.lathe([...rows, [rows[7][0] * 0.55, tall - 1.5]], { sides: 9, colour: '#2a2c33' }).crease(20), STUFF.paint), { at: [x, 0, z] });
        m.add(wearing(S.cylinder(rows[7][0] * 0.6, rows[7][0] * 0.6, 0.3, { sides: 9, colour: '#ff8a2a' }), STUFF.light), { at: [x, tall - 1.6, z] });
        for (let k = 0; k < 5; k++) {
          const a = dice.range(0, 6.28);
          const y = dice.range(0.1, 0.8) * tall;
          m.add(wearing(S.ico(dice.range(0.6, 1.5), { detail: 0, colour: '#ff5a1c' }), STUFF.alive, 1), { at: [x + Math.cos(a) * r * 1.15, y, z + Math.sin(a) * r * 1.15], scale: [1, 2.4, 1] });
        }
      }
      return m;
    };
    const smokers = [[], []];
    const plume = S.mesh();
    for (let i = 0; i < 900 && smokers[0].length + smokers[1].length < 36; i++) {
      const p = beside(50, 420, 16, 80);
      if (!p) continue;
      const k = roll.range(0.8, 1.7);
      smokers[i % 2].push(stand([p[0], p[1] - 3, p[2]], k, [0, roll.range(0, 6), 0]));
      for (let j = 0; j < 7; j++) puff(plume, [p[0] + Math.sin(j) * j * 2.2, p[1] + 48 * k + j * 13, p[2] + j * j * 0.8], (9 + j * 5) * k, [0.32 - j * 0.035, 0.13 - j * 0.012, 0.06], j);
    }
    smokers.forEach((mats, i) => many(chimney(i + 1), mats, rocky));
    /** Two crossed sheets of soft light. */
    function puff(to, [x, y, z], r, colour) {
      for (const [c, s] of [[1, 0], [0, 1]]) to.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => to.vert(x + a * r * c, y + b * r, z + a * r * s, s, 0, c, a * 0.5 + 0.5, b * 0.5 + 0.5, colour)));
    }
    lit(plume, keep(paint.light('puff', '#ffffff', { vertexColors: true }))).userData.open = true;

    // Gardens: cups, fans and worms in every colour, close under the road.
    const garden = (seed) => {
      const dice = L.rng(`garden ${seed}`);
      const m = S.mesh();
      for (let i = 0; i < 11; i++) {
        const [a, r] = [dice.range(0, 6.28), dice.range(1, 13)];
        const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
        const c = dice.pick([PINK, TEAL, BLUE, '#ffb14a', '#b45cff']);
        const tall = dice.range(3, 11);
        if (i % 3 === 0) m.add(wearing(S.lathe([[0.4, 0], [0.5, tall * 0.5], [tall * 0.42, tall], [tall * 0.3, tall * 0.9]], { sides: 7, colour: c }), STUFF.alive, 0.6), { at: [x, 0, z], rot: [dice.range(-0.3, 0.3), 0, dice.range(-0.3, 0.3)] });
        else for (let k = 0; k < 3; k++) {
          const [px, pz] = [x + dice.range(-1.6, 1.6), z + dice.range(-1.6, 1.6)];
          const up = tall * dice.range(0.6, 1.2);
          m.add(wearing(S.tube([[px, 0, pz], [px + dice.range(-1, 1), up * 0.6, pz], [px + dice.range(-2, 2), up, pz + dice.range(-1, 1)]], 0.32, { sides: 3, caps: false, colour: '#8fb4b0' }), STUFF.paint));
          m.add(wearing(S.lathe([[0, 0], [0.62, 0.6], [0, 1.5]], { sides: 4, colour: c }), STUFF.alive, 1), { at: [px, up, pz] });
        }
      }
      return m;
    };
    const gardens = [[], []];
    for (let i = 0; i < 1200 && gardens[0].length + gardens[1].length < 110; i++) {
      const p = beside(20, 200, 4, 12);
      if (p) gardens[i % 2].push(stand([p[0], p[1] - 1, p[2]], roll.range(0.9, 2), [0, roll.range(0, 6), 0]));
    }
    gardens.forEach((mats, i) => many(garden(i + 1), mats, solid));

    // Where people live: pressure spheres on legs, joined by pipes.
    const habitat = (() => {
      const m = S.mesh();
      const { steel, steelB, lamp, rail } = theme;
      const balls = [[0, 26, 0, 16], [34, 20, 8, 11], [-30, 22, 14, 12], [8, 20, -34, 10]];
      balls.forEach(([x, y, z, r], i) => {
        m.add(wearing(S.sphere(r, { segments: 14, rings: 8, colour: steel }), STUFF.metal), { at: [x, y - r, z] });
        m.add(wearing(S.torus(r * 1.02, r * 0.07, { sides: 5, rings: 24, colour: steelB }), STUFF.metal), { at: [x, y, z] });
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + 0.2;
          m.add(wearing(S.cylinder(r * 0.16, r * 0.16, 0.8, { sides: 10, colour: k % 3 ? lamp : '#8dfff0' }), STUFF.light), { at: [x + Math.cos(a) * r * 0.94, y + r * 0.32, z + Math.sin(a) * r * 0.94], rot: [0, -a, -Math.PI / 2 + 0.33] });
        }
        for (const a of [0.5, 2.6, 4.7]) m.add(M.beam([x + Math.cos(a) * r * 0.6, y - r * 0.6, z + Math.sin(a) * r * 0.6], [x + Math.cos(a) * r * 1.3, -14, z + Math.sin(a) * r * 1.3], 1.1, steelB));
        if (i) m.add(wearing(S.tube([[0, 24, 0], [x, y - 1, z]], 2.6, { sides: 9, colour: steelB }), STUFF.metal));
      });
      m.add(M.beam([0, 42, 0], [0, 66, 0], 0.7, steelB)).add(M.beam([0, 66, 0], [0, 69, 0], 1.6, rail, STUFF.light));
      return m;
    })();
    const homes = [];
    for (let i = 0; i < 900 && homes.length < 11; i++) {
      const p = beside(90, 380, 50, 75);
      if (p && !homes.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 260)) homes.push(p);
    }
    many(habitat, homes.map(([x, y, z]) => stand([x, y + 6, z], roll.range(0.9, 1.4), [0, roll.range(0, 6), 0])), solid);

    // The road runs through tubes of glass here and there.
    const [hoops, panes] = [[], []];
    for (const [s, long] of runs({ unit: 30, most: 390, bend: 0.0036 })) {
      for (let q = 0; q < long; q += 30) {
        hoops.push(onRoad(s + q));
        if (q) panes.push(onRoad(s + q - 15));
      }
    }
    const hoop = S.mesh();
    const arc = (r, z) => Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * Math.PI) * r, Math.sin((i / 16) * Math.PI) * r + 0.6, z]);
    for (const z of [-0.9, 0.9]) hoop.add(wearing(S.tube(arc(23, z), 0.55, { sides: 4, colour: theme.steel }), STUFF.metal));
    hoop.add(wearing(S.tube(arc(22.5, 0), 0.22, { sides: 3, colour: theme.rail }), STUFF.light));
    many(hoop, hoops, solid);
    const pane = S.mesh();
    for (let i = 0; i < 20; i++) pane.quad(...[[i, -15], [i + 1, -15], [i + 1, 15], [i, 15]].map(([k, z]) => {
      const a = (k / 20) * Math.PI;
      return pane.vert(Math.cos(a) * 23, Math.sin(a) * 23 + 0.6, z, -Math.cos(a), -Math.sin(a), 0, k / 20, z / 30 + 0.5);
    }));
    const glass = geo(pane);
    glass.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(pane.vertices).fill(1), 1));
    const tube = new THREE.InstancedMesh(glass, keep(paint.light('glass', '#9ffff0')), Math.max(1, panes.length));
    tube.count = panes.length;
    panes.forEach((m, i) => tube.setMatrixAt(i, m));
    tube.frustumCulled = false;
    group.add(tube);

    // Jellyfish, some as big as houses. They drift, and never near the road.
    const bell = S.mesh();
    const rows = [[0, 1], [0.35, 0.94], [0.68, 0.74], [0.92, 0.42], [1, 0.05], [0.93, -0.14]];
    for (let i = 0; i < 24; i++) for (let j = 0; j < rows.length - 1; j++) bell.quad(...[[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([k, l]) => {
      const a = (k / 24) * Math.PI * 2;
      const [r, y] = rows[l];
      return bell.vert(Math.cos(a) * r, y, Math.sin(a) * r, 0, 1, 0, k / 24, l / (rows.length - 1), '#ffffff');
    }));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * 0.62, Math.sin(a) * 0.62];
      for (let j = 0; j < 5; j++) {
        const at_ = (k, side) => bell.vert(x + Math.sin(k * 1.4 + i) * 0.13 * k * 0.5 + side * 0.05 * (1 - k / 6), 0.1 - k * 0.55, z + Math.cos(k * 1.1 + i) * 0.12 * k * 0.5, 0, 0, 1, 0.04, 0.95 - k * 0.12, '#ffffff');
        bell.quad(at_(j, -1), at_(j, 1), at_(j + 1, 1), at_(j + 1, -1));
      }
    }
    const jellies = [];
    const skins = [[TEAL, [0.7, 1, 0.95]], [PINK, [1, 0.6, 0.85]], ['#8a5cff', [0.75, 0.7, 1]]].map(([c, rim]) => {
      const g = geo(bell.clone().paint(() => rim));
      g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(bell.vertices).fill(1), 1));
      return [g, keep(paint.light('jelly', c, { vertexColors: true }))];
    });
    for (let i = 0; i < 2500 && jellies.length < 46; i++) {
      const p = track.spot(roll.range(0, track.length), 0, 0);
      const size = roll.range(5, 15) * (roll.chance(0.2) ? 2.4 : 1);
      const [a, far] = [roll.range(0, 6.28), roll.range(size + 30, 260)];
      const c = [p[0] + Math.cos(a) * far, p[1] + roll.range(-30, 110), p[2] + Math.sin(a) * far];
      if (clear(...c) < size * 2.2 + 30 || c[1] < height(c[0], c[2]) + size * 3) continue;
      const [g, skin] = skins[i % 3];
      const body = new THREE.Mesh(g, skin);
      body.position.set(...c);
      body.rotation.set(roll.range(-0.3, 0.3), roll.range(0, 6), roll.range(-0.3, 0.3));
      body.userData.open = true;
      group.add(body);
      jellies.push({ body, size, y: c[1], phase: roll.range(0, 6) });
    }

    // Something very large that lives here. It goes round the whole trench and takes no notice.
    const beast = S.mesh();
    const long = [[-1, 0.02, 0.02], [-0.8, 0.045, 0.05], [-0.5, 0.085, 0.1], [-0.1, 0.15, 0.17], [0.3, 0.19, 0.2], [0.62, 0.17, 0.16], [0.86, 0.11, 0.1], [1, 0.03, 0.03]];
    beast.add(wearing(S.loft(long.map(([z, w, h]) => Array.from({ length: 12 }, (_, i) => [Math.sin((i / 12) * 6.283) * w, Math.cos((i / 12) * 6.283) * h - (z > 0.4 ? (z - 0.4) * 0.05 : 0), z])), { colour: '#0d2a34' }).crease(60), STUFF.paint));
    for (const s of [-1, 1]) {
      beast.add(wearing(S.foil([{ from: [s * 0.15, -0.05, 0.5], to: [s * 0.15, -0.05, 0.22], thick: 0.03 }, { from: [s * 0.42, -0.16, 0.3], to: [s * 0.42, -0.16, 0.08], thick: 0.02 }, { from: [s * 0.62, -0.2, 0.02], to: [s * 0.62, -0.2, -0.06], thick: 0.01 }], { colour: '#103440' }), STUFF.paint));
      beast.add(wearing(S.foil([{ from: [0, 0, -0.86], to: [0, 0, -1], thick: 0.02 }, { from: [s * 0.2, 0.01, -0.98], to: [s * 0.2, 0.01, -1.1], thick: 0.012 }, { from: [s * 0.34, 0.02, -1.14], to: [s * 0.34, 0.02, -1.18], thick: 0.006 }], { colour: '#103440' }), STUFF.paint));
      for (let i = 0; i < 26; i++) {
        const z = 0.84 - i * 0.065;
        const w = long.reduce((m, [a, b], k) => (k && z <= a && z >= long[k - 1][0] ? long[k - 1][1] + ((b - long[k - 1][1]) * (z - long[k - 1][0])) / (a - long[k - 1][0]) : m), 0);
        beast.add(wearing(S.ico(0.0105 - i * 0.0002, { detail: 0, colour: i % 5 ? TEAL : PINK }), STUFF.light), { at: [s * w * 0.97, 0.012 + Math.sin(i * 0.6) * 0.012, z] });
      }
      beast.add(wearing(S.ico(0.016, { detail: 1, colour: '#ffe9a8' }), STUFF.light), { at: [s * 0.105, 0.0, 0.87] });
    }
    const giant = new THREE.Mesh(geo(beast), solid);
    giant.frustumCulled = false;
    giant.scale.setScalar(260);
    giant.userData.open = true; // it swims, and its way is kept clear below
    group.add(giant);
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const reach = Math.max(...samples.map((p) => Math.hypot(p[0] - cx, p[2] - cz))) + 380;
    const depth = samples.reduce((m, p) => m + p[1], 0) / samples.length + 60;

    let t = 0;
    steps.push((dt) => {
      t += dt;
      for (const j of jellies) {
        const beat = Math.sin(t * 1.1 + j.phase);
        j.body.position.y = j.y + Math.sin(t * 0.23 + j.phase) * 9 + beat * 0.8;
        j.body.scale.set(j.size * (1 - beat * 0.09), j.size * (1 + beat * 0.08), j.size * (1 - beat * 0.09));
      }
      const a = t * 0.026 + 1;
      giant.position.set(cx + Math.cos(a) * reach, depth + Math.sin(t * 0.11) * 40, cz + Math.sin(a) * reach);
      giant.rotation.set(Math.sin(t * 0.3) * 0.05, -a, Math.sin(t * 0.17) * 0.12);
    });
  }

  FS.PLACES.hadal = { theme, sky, post, gate, build };
})();
