// Full Slew: Crucible, a foundry in the throat of a volcano.
// What a place file holds is described at the top of places.js.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  FS.PLACES = FS.PLACES || {};

  const theme = {
    kind: 'crucible', at: [0.2, 0.96, 0.1], sunAt: [0.35, 0.5, 0.79], sun: '#ff9a58', key: 0.75, ambient: 2.1, stars: 0,
    deckA: '#131011', deckB: '#241c1b', line: '#fff0dc', rail: '#ff9d1e', railB: '#ff2f3c', warn: '#35e8ff', pad: '#3fefff',
    steel: '#4a4140', steelB: '#201a1b', lamp: '#ffc070', lampB: '#39e4ff', gloss: 0.6, plasma: 0, haze: 3400, floor: 'rock',
  };

  // Looking up from inside: smoke with fire under it, the walls of the crater, and one round piece of night.
  const sky = /* glsl */ `
    vec4 place(vec3 d) {
      float h = d.y;
      float a = atan(d.z, d.x);
      vec3 ring = vec3(cos(a), sin(a), 0.0);
      vec3 c = mix(vec3(0.42, 0.12, 0.035), vec3(0.09, 0.03, 0.035), smoothstep(0.0, 0.5, h));
      float glow = 0.0;
      // The smoke turns round the mouth.
      vec2 q = d.xz / max(h + 0.2, 0.2);
      float turn = length(q);
      vec2 w = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
      float n = fbm(vec3(w * 1.3, 2.0) + fbm(vec3(w * 0.9, 6.0)) * 1.5);
      float m = fbm(vec3(w * 2.6 + 0.07, 2.0) + fbm(vec3(w * 0.9, 6.0)) * 1.5);
      vec3 smoke = mix(vec3(0.05, 0.02, 0.03), vec3(0.62, 0.19, 0.055), smoothstep(0.4, 0.72, n) * smoothstep(1.0, 0.15, h));
      smoke += vec3(1.0, 0.42, 0.1) * smoothstep(0.02, 0.16, n - m + 0.02) * smoothstep(0.9, 0.05, h) * 0.32;
      c = mix(c, smoke, smoothstep(0.02, 0.2, h));
      // The mouth, with the night in it and a cold star or two.
      float up = acos(clamp(dot(d, uAt), -1.0, 1.0));
      float mouth = 1.0 - smoothstep(0.3, 0.44, up + (n - 0.5) * 0.5);
      c = mix(c, vec3(0.02, 0.05, 0.11) + vec3(0.1, 0.35, 0.45) * smoothstep(0.5, 0.75, fbm(d * 5.0)) * 0.5, mouth);
      glow = mouth * step(0.9985, hash(floor(d * 210.0)));
      c += vec3(0.7, 0.9, 1.0) * glow;
      // Crater walls in two rows, with seams of fire and works built into them.
      for (int i = 0; i < 2; i++) {
        float k = float(i);
        float top = 0.17 - k * 0.06 + 0.2 * (ridge(ring * (2.4 + k * 2.0) + k * 5.0) - 0.45);
        float is = 1.0 - smoothstep(top - 0.003, top + 0.002, h);
        float rock = ridge(vec3(ring.xy * 11.0, h * 7.0 + k));
        vec3 wall = mix(vec3(0.17, 0.06, 0.04), vec3(0.06, 0.022, 0.024), k) * (0.4 + 0.9 * rock) * (1.0 + 1.5 * smoothstep(0.12, -0.02, h));
        float vein = smoothstep(0.86, 0.99, ridge(vec3(ring.xy * 5.0 + h * 0.8, h * 3.4 + k * 8.0))) * smoothstep(top, top - 0.1, h);
        wall += vec3(1.0, 0.4, 0.07) * vein * 1.2;
        vec2 grid = vec2(a * 150.0, h * 240.0);
        float works = step(0.62, noise(vec3(floor(a * 9.0), floor(h * 22.0), k))) * step(0.76, hash(vec3(floor(grid), k))) * step(0.3, fract(grid.x)) * step(0.35, fract(grid.y));
        wall += mix(vec3(1.0, 0.7, 0.35), vec3(0.2, 0.9, 1.0), step(0.8, hash(vec3(floor(a * 9.0), 3.0, k)))) * works * 0.8;
        c = mix(c, wall, is);
        glow = mix(glow, max(vein * 0.8, works * 0.4), is);
      }
      c = mix(c, vec3(0.4, 0.1, 0.02), smoothstep(0.02, -0.2, h));
      return vec4(c, glow);
    }`;

  // Lava: dark plates that crawl, and what is under them.
  const LAVA = /* glsl */ `
    void main() {
      vec3 away = vW - cameraPosition;
      vec2 q = vW.xz;
      vec4 w = texture2D(uNoise, q / 1300.0 + uTime * vec2(0.0009, 0.0005));
      vec2 p = q / 240.0 + (w.ra - 0.5) * 1.2 + uTime * vec2(0.004, 0.0022);
      vec4 a = texture2D(uNoise, p), b = texture2D(uNoise, p * 3.1 + w.gr * 0.4);
      float hot = smoothstep(0.42, 0.7, w.r);
      float crack = smoothstep(0.72 - hot * 0.2, 0.98, a.g) + 0.5 * smoothstep(0.75, 1.0, b.g) * (0.3 + hot);
      float pool = smoothstep(0.56, 0.72, w.r * 0.62 + a.r * 0.38);
      float beat = 0.85 + 0.15 * sin(uTime * 0.7 + w.a * 30.0);
      float k0 = clamp(crack + pool, 0.0, 1.0) * beat;
      vec3 crust = vec3(0.075, 0.035, 0.03) * (0.4 + 1.2 * b.r) + vec3(0.3, 0.05, 0.01) * hot * 0.5;
      vec3 fire = mix(vec3(0.75, 0.09, 0.01), vec3(1.0, 0.62, 0.16), clamp(pool * (0.35 + 0.9 * b.r) + crack * 0.35, 0.0, 1.0));
      vec3 c = mix(crust, fire, k0);
      float k = thick(away);
      gl_FragColor = vec4(haze(c, away, k), k0 * 0.3 * (1.0 - k));
    }`;
  // Lava on its way down: long tongues, brighter in the middle. The UVs run across and down, in metres.
  const FALL = /* glsl */ `
    void main() {
      vec3 away = vW - cameraPosition;
      vec4 a = texture2D(uNoise, vec2(vUv.x * 0.8, vUv.y / 130.0 - uTime * 0.16)), b = texture2D(uNoise, vec2(vUv.x * 2.1 + 0.3, vUv.y / 60.0 - uTime * 0.31));
      float mid = 1.0 - abs(vUv.x * 2.0 - 1.0);
      float k0 = smoothstep(0.0, 0.3, mid) * (0.35 + 0.8 * a.r + 0.35 * b.r);
      vec3 c = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.66, 0.2), clamp(k0 * mid * 1.6 - 0.15, 0.0, 1.0));
      float k = thick(away);
      gl_FragColor = vec4(haze(c, away, k), clamp(k0, 0.0, 1.0) * 0.4 * (1.0 - k));
    }`;

  /** A gantry over the road, with a ladle of metal hanging from it. */
  function gate({ steel, steelB, rail, railB, lampB }, M) {
    const S = WorkGames.library.shapes;
    const { STUFF, wearing } = FS;
    const m = S.mesh();
    for (const s of [-1, 1]) {
      for (const z of [-4, 4]) {
        m.add(M.beam([s * 23, -10, z * 1.5], [s * 21, 30, z], 1.8, steel));
        m.add(M.beam([s * 22.6, -2, z * 1.4], [s * 21.6, 14, -z * 1.2], 0.8, steelB)).add(M.beam([s * 21.6, 14, z * 1.2], [s * 21, 29, -z], 0.8, steelB));
      }
      m.add(M.beam([s * 20.6, 2, 0], [s * 20, 20, 0], 0.5, s < 0 ? rail : railB, STUFF.light));
      m.add(M.beam([s * 21.6, 14, 5], [s * 21.6, 14, -5], 1, steel));
    }
    for (const z of [-4, 4]) m.add(M.beam([-29, 31, z], [29, 31, z], 2.2, steel));
    for (let i = -3; i <= 3; i++) m.add(M.beam([i * 8, 31, -4], [(i + 0.5) * 8, 31, 4], 0.7, steelB));
    m.add(M.beam([-20, 29.7, 4.6], [20, 29.7, 4.6], 0.4, rail, STUFF.light)).add(M.beam([-28, 32.6, 4], [-18, 32.6, 4], 0.8, lampB, STUFF.light));
    // The ladle hangs well above the cars.
    m.add(wearing(S.box([8, 3, 9], { colour: steelB }).crease(20), STUFF.metal), { at: [7, 32.4, 0] });
    for (const x of [4.6, 9.4]) m.add(M.beam([x, 31, 0], [x, 26.5, 0], 0.4, steel));
    m.add(wearing(S.lathe([[1.6, 0], [2.7, 0.5], [3.4, 6], [3.7, 6.1], [3.7, 6.7], [3, 6.7], [2.9, 6]], { sides: 12, colour: steelB }).crease(24), STUFF.metal), { at: [7, 19.6, 0] });
    m.add(wearing(S.cylinder(3, 3, 0.2, { sides: 12, colour: '#ffb43c' }), STUFF.light), { at: [7, 25.7, 0] });
    m.add(wearing(S.torus(3.35, 0.16, { sides: 4, rings: 14, colour: '#ff6a1c' }), STUFF.light), { at: [7, 22.6, 0] });
    return m;
  }

  /** A brazier on a stout leg. */
  function post({ steel, steelB, rail }) {
    const S = WorkGames.library.shapes;
    const { STUFF, wearing } = FS;
    const m = S.mesh();
    m.add(wearing(S.box([0.7, 5.4, 0.9], { colour: steelB }).crease(20), STUFF.metal), { at: [0.9, 2.7 - 2.7, 0] });
    m.add(wearing(S.lathe([[0.3, 0], [1.1, 0.7], [1.25, 1.8], [1, 1.8]], { sides: 7, colour: steel }).crease(24), STUFF.metal), { at: [0.9, 5, 0] });
    m.add(wearing(S.cylinder(1, 1, 0.3, { sides: 7, colour: rail }), STUFF.light), { at: [0.9, 6.3, 0] });
    return m;
  }

  function build(T) {
    const { THREE, L, S, M, paint, track, group, steps, roll, solid, STUFF, wearing, clamp, geo, keep, onRoad, stand, many, lit, samples, room, clear, quiet, runs, land } = T;
    const [x0, x1, z0, z1] = T.around;
    const { steel, steelB, rail, railB, lamp, lampB } = theme;
    const base = samples.reduce((m, p) => Math.min(m, p[1]), 1e9);
    const level = base - 40; // the lava
    const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const reach = Math.max(...samples.map((p) => Math.hypot(p[0] - mx, p[2] - mz)));
    const dirt = L.noise('slag');
    const { height, mesh, at } = land({
      colour: '#3a2c2a', deep: 92, rise: 210, sink: 100, clear: 26,
      // Steps of cooled rock, and the wall of the crater all round.
      more: (x, z, h, far) => {
        const step = 26;
        const q = h / step;
        const flat = (Math.floor(q) + clamp((q - Math.floor(q) - 0.62) / 0.38) ** 1.5) * step;
        const wall = clamp((Math.hypot(x - mx, z - mz) - reach - 420) / 620);
        // Lakes, wide ones, right up to the road.
        const lake = clamp((dirt.fbm(x / 520 + 9, z / 520, { octaves: 2 }) - 0.44) * 9);
        return h * 0.35 + flat * 0.65 + wall * wall * 640 - lake * (70 + 60 * clamp(far / 300)) * (1 - clamp(wall * 4));
      },
    });
    mesh.paint((x, y, z, nx, ny) => {
      const k = clamp(0.35 + dirt.fbm(x / 300, z / 300, { octaves: 3 }) * 0.8 - (1 - ny) * 0.35, 0.16, 1);
      const warm = clamp(1 - (y + at[1] - level) / 70) * 0.75; // lit from below
      return [0.2 * k + warm * 0.55, 0.15 * k + warm * 0.12, 0.15 * k + warm * 0.02];
    });
    const rocky = keep(paint.solid({ rock: 1 }));
    const floor = new THREE.Mesh(geo(mesh), rocky);
    floor.position.set(...at);
    floor.frustumCulled = false;
    group.add(floor);
    const lava = new THREE.Mesh(new THREE.CircleGeometry(9000, 48).rotateX(-Math.PI / 2), keep(paint.ground(LAVA, {}, { vertexColors: false })));
    lava.position.set(mx, level, mz);
    lava.frustumCulled = false;
    lava.userData.open = true;
    group.add(lava);

    // Blast furnaces: a stack, a hot belly, pipes round it, and a chute that never closes.
    const furnace = (seed) => {
      const dice = L.rng(`furnace ${seed}`);
      const m = S.mesh();
      m.add(wearing(S.lathe([[24, -60], [24, 0], [21, 4], [19, 26], [25, 46], [22, 74], [12, 104], [11, 128], [14, 132], [14, 138], [9, 138]], { sides: 14, colour: steelB }).crease(26), STUFF.metal));
      for (const [y, r] of [[8, 21.5], [36, 23.4], [60, 24.4]]) m.add(wearing(S.torus(r, 1.5, { sides: 5, rings: 18, colour: steel }), STUFF.metal), { at: [0, y, 0] });
      m.add(wearing(S.torus(25.4, 0.7, { sides: 3, rings: 20, colour: '#ff7a1c' }), STUFF.light), { at: [0, 47, 0] });
      m.add(wearing(S.cylinder(8.6, 8.6, 0.6, { sides: 14, colour: '#ffb347' }), STUFF.light), { at: [0, 137.6, 0] });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        m.add(wearing(S.box([3.4, 9, 1], { colour: i % 4 ? '#ff8a28' : lampB }), STUFF.light), { at: [Math.cos(a) * 19.6, 12, Math.sin(a) * 19.6], rot: [0, -a + Math.PI / 2, 0] });
      }
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.4 + seed;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const top = dice.range(84, 118);
        m.add(wearing(S.tube([[c * 40, -60, s * 40], [c * 40, top - 12, s * 40], [c * 34, top, s * 34], [c * 10, top, s * 10]], 3.4, { sides: 7, colour: steel }), STUFF.metal));
        for (const y of [20, 52]) m.add(M.beam([c * 40, y, s * 40], [c * 22, y, s * 22], 1.1, steelB));
      }
      const shed = [dice.range(44, 58), dice.range(26, 40), dice.range(30, 40)];
      m.add(wearing(S.box([shed[0], shed[1] + 60, shed[2]], { colour: '#2c2426' }).crease(20), STUFF.windows), { at: [54, -60, 0] });
      m.add(wearing(S.box([shed[0] + 4, 3, shed[2] + 4], { colour: steelB }).crease(20), STUFF.metal), { at: [54, shed[1], 0] });
      for (let i = 0; i < 3; i++) m.add(wearing(S.cylinder(2.6, 3.4, 44 + i * 9, { sides: 8, colour: steelB }), STUFF.metal), { at: [42 + i * 12, shed[1], 6] });
      return m;
    };
    const stacks = [[], []];
    const sites = [];
    for (let i = 0; i < 1500 && sites.length < 20; i++) {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(110, 420), 0);
      const k = roll.range(0.9, 1.5);
      const y = Math.max(height(p[0], p[2]), level) + 8;
      if (room(p[0], p[2], y + 150 * k) < 96 * k + 24 || sites.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 250)) continue;
      sites.push([p[0], y, p[2], k]);
      stacks[sites.length % 2].push(stand([p[0], y, p[2]], k, [0, roll.range(0, 6), 0]));
    }
    stacks.forEach((mats, i) => many(furnace(i + 1), mats, solid));

    // Smoke and embers over the stacks.
    const smoke = S.mesh();
    for (const [x, y, z, k] of sites) for (let j = 0; j < 8; j++) {
      const [px, py, pz, r] = [x + j * j * 2.4, y + (142 + j * 26) * k, z + Math.sin(j + x) * j * 3, (12 + j * 9) * k];
      for (const [c, s] of [[1, 0], [0, 1]]) smoke.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => smoke.vert(px + a * r * c, py + b * r, pz + a * r * s, s, 0, c, a * 0.5 + 0.5, b * 0.5 + 0.5, [0.42 / (1 + j * 0.7), 0.13 / (1 + j * 0.7), 0.03])));
    }
    lit(smoke, keep(paint.light('puff', '#ffffff', { vertexColors: true }))).userData.open = true;

    // Falls of lava: from pipes in the rock down to the lake.
    const falls = S.mesh();
    const spouts = [];
    for (let i = 0; i < 1400 && spouts.length < 22; i++) {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(70, 330), 0);
      const near = room(p[0], p[2], 1e4);
      const high = roll.range(110, 250);
      if (near < 62 || spouts.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 190)) continue;
      const y = level + high;
      const a = roll.range(0, 6.28);
      const w = roll.range(7, 15);
      spouts.push([p[0], y, p[2], a, w]);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const rows = 7;
      for (const turn of [0, 1]) {
        const [cc, ss] = turn ? [-s, c] : [c, s];
        let last = null;
        for (let j = 0; j <= rows; j++) {
          const t = j / rows;
          const out = Math.sqrt(t) * 9;
          const [x, z] = [p[0] - s * out, p[2] + c * out];
          const half = w * (0.5 + t * 0.35);
          const row = [-1, 1].map((q) => falls.vert(x + cc * q * half, y + 2 - t * (high + 6), z + ss * q * half, -s, 0, c, (q + 1) / 2, t * high, '#ffffff'));
          if (last) falls.quad(last[0], last[1], row[1], row[0]);
          last = row;
        }
      }
    }
    const pour = new THREE.Mesh(geo(falls), keep(paint.ground(FALL, {})));
    pour.frustumCulled = false;
    group.add(pour);
    const spout = S.mesh();
    spout.add(wearing(S.lathe([[1.15, 0], [1.25, 0.2], [1.25, 0.6], [0.95, 0.6], [0.9, 7]], { sides: 12, caps: false, colour: steel }).crease(26), STUFF.metal), { rot: [-Math.PI / 2, 0, 0] });
    for (const x of [-1, 1]) spout.add(M.beam([x, -40, -2.4], [x * 0.8, 0.6, -2.4], 0.34, steelB));
    spout.add(M.beam([-1, -14, -2.4], [1, -20, -2.4], 0.2, steelB));
    many(spout, spouts.map(([x, y, z, a, w]) => stand([x, y + w * 0.5, z], w * 0.62, [0, -a, 0])), solid);

    // Pillars of basalt.
    const pillar = (() => {
      const dice = L.rng('basalt');
      const m = S.mesh();
      for (let i = 0; i < 15; i++) {
        const [a, r] = [i * 2.4, Math.sqrt(i) * 4.6];
        const tall = 62 - r * 1.6 + dice.range(-9, 12);
        m.add(wearing(S.cylinder(4.4, 4.6, tall, { sides: 6, colour: ['#2e2626', '#3a3030', '#241d1f'][i % 3] }).crease(20), STUFF.paint), { at: [Math.cos(a) * r, -22, Math.sin(a) * r] });
      }
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.3;
        m.add(M.beam([Math.cos(a) * 15.5, -20, Math.sin(a) * 15.5], [Math.cos(a + 0.12) * 13.8, dice.range(2, 16), Math.sin(a + 0.12) * 13.8], 0.8, '#ff6a14', STUFF.light));
      }
      return m;
    })();
    const pillars = [];
    for (let i = 0; i < 2200 && pillars.length < 120; i++) {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(40, 420), 0);
      const k = roll.range(0.6, 1.7);
      const y = Math.max(height(p[0], p[2]), level);
      if (room(p[0], p[2], y + 60 * k) < 24 * k + 26 || sites.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 90)) continue;
      pillars.push(stand([p[0], y, p[2]], [k, k * roll.range(0.8, 1.5), k], [roll.range(-0.1, 0.1), roll.range(0, 6), roll.range(-0.1, 0.1)]));
    }
    many(pillar, pillars, rocky);

    // Halls: walls of plate with glowing slits, and hot rolls overhead.
    const bays = [];
    for (const [s, long] of runs({ unit: 24, most: 264, bend: 0.0026, rest: [480, 900] })) for (let q = 12; q < long; q += 24) bays.push(onRoad(s + q));
    const hall = S.mesh();
    for (const s of [-1, 1]) {
      hall.add(M.beam([s * 23, -8, 11], [s * 23, 24, 11], 1.8, steel)).add(M.beam([s * 23, 24, 11], [s * 11, 33, 11], 1.6, steel)).add(M.beam([s * 11, 33, 11], [0, 33, 11], 1.6, steel));
      hall.add(wearing(S.box([1, 13, 22], { colour: '#332a2a' }).crease(20), STUFF.metal), { at: [s * 24, 9, 0] });
      hall.add(wearing(S.box([1, 6, 22], { colour: '#2a2222' }).crease(20), STUFF.metal), { at: [s * 24, -6, 0] });
      for (const z of [-7, 0, 7]) hall.add(wearing(S.box([0.6, 1.5, 6.4], { colour: s < 0 ? rail : railB }), STUFF.light), { at: [s * 24, 2, z] });
      hall.add(wearing(S.cylinder(1.3, 1.3, 24, { sides: 8, colour: steelB }), STUFF.metal), { at: [s * 20, 27, -12], rot: [Math.PI / 2, 0, 0] });
    }
    for (const x of [-6, 0, 6]) hall.add(wearing(S.box([3, 0.7, 20], { colour: x ? '#ff5a14' : '#ffc061' }), STUFF.light), { at: [x, 35, 0] });
    many(hall, bays, solid);

    // Cooling towers of cyan light, the one cold thing here; and drones that carry ingots.
    const drone = S.mesh();
    drone.add(wearing(S.box([6, 1.6, 9], { colour: steel }).crease(20), STUFF.metal));
    for (const [x, z] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) {
      drone.add(wearing(S.torus(2.3, 0.35, { sides: 4, rings: 12, colour: steelB }), STUFF.metal), { at: [x, 1.2, z] });
      drone.add(wearing(S.cylinder(1.7, 1.7, 0.15, { sides: 10, colour: lampB }), STUFF.light), { at: [x, 1, z] });
    }
    drone.add(wearing(S.box([3, 2.4, 6], { colour: '#ff9a34' }), STUFF.light), { at: [0, -4.4, 0] });
    for (const x of [-1.4, 1.4]) drone.add(M.beam([x, 0, 0], [x, -2.4, 0], 0.2, steelB));
    const drones = [];
    for (let i = 0; i < 700 && drones.length < 46; i++) {
      const p = track.spot(roll.range(0, track.length), 0, 0);
      const [a, r] = [roll.range(0, 6.28), roll.range(40, 160)];
      const c = [p[0] + Math.cos(a) * r, p[1] + roll.range(20, 90), p[2] + Math.sin(a) * r];
      if (clear(...c) < 38 || sites.some((q) => Math.hypot(q[0] - c[0], q[2] - c[2]) < 100)) continue;
      drones.push({ at: c, k: roll.range(0.9, 1.5), turn: roll.range(0, 6.28), phase: roll.range(0, 6.28) });
    }
    const flock = many(drone, drones.map(({ at: c, k, turn }) => stand(c, k, [0, turn, 0])), solid);

    // Sparks that rise off the lake.
    const count = 420;
    const embers = S.mesh();
    for (let i = 0; i < count; i++) {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(24, 200), 0);
      const [x, y, z, r] = [p[0], roll.range(level, level + 260), p[2], roll.range(0.5, 1.5)];
      if (clear(x, y, z) < 22) continue;
      for (const [c, s] of [[1, 0], [0, 1]]) embers.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => embers.vert(x + a * r * c, y + b * r, z + a * r * s, s, 0, c, a * 0.5 + 0.5, b * 0.5 + 0.5, [1, 0.45, roll.range(0.05, 0.2)])));
    }
    const rising = lit(embers, keep(paint.light('puff', '#ffffff', { vertexColors: true })));
    rising.userData.open = true;

    // Lamps on the banks, cyan, so that the road reads against the fire.
    const lampAt = [];
    for (let s = 90; s < track.length - 100; s += 90) if (quiet(s - 10, s + 10, 0.004)) for (const side of [-1, 1]) lampAt.push(onRoad(s, side * (track.half + 2), -1.4));
    const beacon = S.mesh();
    beacon.add(wearing(S.box([0.7, 0.5, 9], { colour: lampB }), STUFF.light));
    many(beacon, lampAt, solid);

    let t = 0;
    const m4 = new THREE.Matrix4();
    steps.push((dt) => {
      t += dt;
      rising.position.y = Math.sin(t * 0.2) * 14;
      drones.forEach((d, i) => {
        m4.copy(stand([d.at[0], d.at[1] + Math.sin(t * 0.8 + d.phase) * 3, d.at[2]], d.k, [Math.sin(t + d.phase) * 0.05, d.turn, Math.cos(t * 0.7 + d.phase) * 0.06]));
        flock.setMatrixAt(i, m4);
      });
      flock.instanceMatrix.needsUpdate = true;
    });
    void lamp;
  }

  FS.PLACES.crucible = { theme, sky, post, gate, build };
})();
