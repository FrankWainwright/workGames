// Full Slew: Gloamwood, a forest of fungus as tall as towers, that makes its own light.
// What a place file holds is described at the top of places.js.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  FS.PLACES = FS.PLACES || {};

  const theme = {
    kind: 'gloamwood', at: [0.5, 0.36, 0.79], sunAt: [0.5, 0.36, 0.79], sun: '#ffd2e2', key: 0.55, ambient: 2.7, stars: 1,
    deckA: '#101512', deckB: '#1c241d', line: '#f4ffe0', rail: '#a8ff2a', railB: '#ff43b4', warn: '#ffa31a', pad: '#3fe9ff',
    steel: '#4a4a3c', steelB: '#1f2119', lamp: '#ffe08a', lampB: '#9cff4a', gloss: 0.7, plasma: 0, haze: 2300, floor: 'moss',
  };

  // Dusk under a canopy: a big rosy moon in mist, trunks behind trunks, caps with light under them.
  const sky = /* glsl */ `
    vec4 place(vec3 d) {
      float h = d.y;
      float a = atan(d.z, d.x);
      vec3 ring = vec3(cos(a), sin(a), 0.0);
      vec3 c = mix(vec3(0.13, 0.17, 0.13), vec3(0.055, 0.05, 0.12), smoothstep(0.0, 0.36, h));
      c = mix(c, vec3(0.012, 0.012, 0.04), smoothstep(0.3, 0.9, h));
      float glow = 0.0;
      float moon = acos(clamp(dot(d, uAt), -1.0, 1.0));
      float face = 1.0 - smoothstep(0.17, 0.176, moon);
      vec3 disc = vec3(1.0, 0.72, 0.78) * (0.5 + 0.55 * smoothstep(0.32, 0.68, fbm(d * 8.0))) * (1.0 - 0.35 * smoothstep(0.05, 0.17, moon));
      c += vec3(0.75, 0.32, 0.46) * exp(-moon * 3.2) * 0.42;
      c = mix(c, disc, face);
      glow = max(face * 0.3, exp(-moon * 6.0) * 0.24);
      // Spores that drift in sheets.
      vec2 q = d.xz / (max(h, 0.0) + 0.3);
      float n = fbm(vec3(q * 1.2, 1.0) + fbm(vec3(q * 0.8, 4.0)) * 1.6);
      float sheet_ = smoothstep(0.5, 0.76, n) * smoothstep(0.06, 0.3, h);
      c += mix(vec3(0.3, 0.55, 0.08), vec3(0.55, 0.12, 0.42), smoothstep(0.4, 0.62, noise(vec3(q * 0.7, 8.0)))) * sheet_ * 0.42;
      // The forest, row behind row, paler with distance.
      for (int i = 0; i < 4; i++) {
        float k = float(i);
        float near = k / 3.0;
        float many = 34.0 - k * 6.0;
        float u = a / 6.28318 * many + k * 0.37;
        float id = floor(u);
        float x = fract(u) - 0.5;
        float r1 = hash(vec3(id, k, 1.0)), r2 = hash(vec3(id, k, 2.0)), r3 = hash(vec3(id, k, 3.0));
        x += (r2 - 0.5) * 0.36;
        float tall = (0.13 + 0.27 * r1) * (0.75 + 0.5 * near);
        float wide = 0.2 + 0.16 * r3;
        float cap = tall + 0.055 * sqrt(max(0.0, 1.0 - sq(x / wide))) * (0.8 + near);
        float rim = tall - 0.014 * sq(x / wide);
        float inCap = step(abs(x), wide) * smoothstep(rim - 0.002, rim + 0.001, h) * (1.0 - smoothstep(cap - 0.002, cap + 0.001, h));
        float bow = x - sin(h * 9.0 + r2 * 6.0) * 0.03;
        float stalk = (1.0 - smoothstep(0.03 + 0.02 * r3, 0.034 + 0.02 * r3, abs(bow) * (0.6 + 1.2 * h / tall))) * step(h, tall);
        vec3 mist = mix(vec3(0.12, 0.17, 0.15), vec3(0.02, 0.03, 0.03), near);
        vec3 hue = r2 < 0.4 ? vec3(0.55, 1.0, 0.12) : r2 < 0.75 ? vec3(1.0, 0.22, 0.66) : vec3(1.0, 0.72, 0.2);
        float gill = exp(-abs(h - rim) * 90.0) * step(abs(x), wide) * (0.5 + 0.5 * abs(sin(x * 150.0)));
        c = mix(c, mist * (0.7 + 0.5 * noise(vec3(ring.xy * 60.0, h * 20.0))) + hue * 0.12 * exp(-(tall - h) * 14.0), stalk);
        c = mix(c, mist * 1.15 + hue * 0.1, inCap);
        glow *= 1.0 - max(stalk, inCap);
        c += hue * gill * (0.3 + 0.35 * near);
        glow += gill * 0.25;
      }
      // Undergrowth.
      float low = 0.03 + 0.05 * fbm(vec3(ring.xy * 16.0, 2.0));
      float under = 1.0 - smoothstep(low - 0.004, low, h);
      float dot_ = step(0.93, hash(floor(vec3(ring.xy * 170.0, h * 190.0)))) * step(0.5, noise(ring * 12.0));
      c = mix(c, vec3(0.02, 0.035, 0.026) + vec3(0.5, 1.0, 0.25) * dot_ * 0.8, under);
      glow = mix(glow, dot_ * 0.5, under);
      return vec4(c, glow);
    }`;

  /** Two roots that meet over the road, hung with lanterns. */
  function gate({ rail, railB, lamp }, M) {
    const L = WorkGames.library;
    const S = L.shapes;
    const { STUFF, wearing } = FS;
    const dice = L.rng('root gate');
    const m = S.mesh();
    const bark = ['#4a3a2c', '#3a2e26', '#56442f'];
    for (let i = 0; i < 4; i++) {
      const [z, out] = [(i - 1.5) * 2, dice.range(-1.6, 1.6)];
      const path = Array.from({ length: 11 }, (_, k) => {
        const a = -0.42 + (k / 10) * (Math.PI + 0.84);
        const r = 27 + out + Math.sin(k * 1.7 + i * 2) * 1;
        return [Math.cos(a) * r, Math.sin(a) * r * 0.93 + 4, z * (1 - 0.3 * Math.sin((k / 10) * Math.PI)) + Math.cos(k * 1.3 + i) * 0.9];
      });
      m.add(wearing(S.tube(path, (t) => 0.8 + 1.5 * Math.abs(t - 0.5) ** 1.3 + (i === 2 ? 0.7 : 0), { sides: 5, colour: bark[i % 3] }), STUFF.paint));
    }
    for (let i = 0; i < 9; i++) {
      const a = 0.16 + (i / 8) * (Math.PI - 0.32);
      const drop = 1.4 + 1.8 * Math.sin(a) + (i % 2);
      const [x, y] = [Math.cos(a) * 25, Math.sin(a) * 25 * 0.93 + 4];
      m.add(M.beam([x, y, 0], [x, y - drop, 0], 0.12, '#2a2620'));
      m.add(wearing(S.lathe([[0.1, 0], [0.75, 0.5], [0.85, 1.2], [0.3, 1.9]], { sides: 6, colour: i % 3 ? lamp : i % 2 ? rail : railB }), STUFF.light), { at: [x, y - drop - 1.8, 0] });
    }
    for (let i = 0; i < 12; i++) {
      const a = dice.range(-0.2, Math.PI + 0.2);
      const r = 28.6;
      m.add(cap(S, 1.3 + dice.range(0, 1.2), 0.9, i % 2 ? rail : railB, '#8a5a6a', 7), { at: [Math.cos(a) * r, Math.sin(a) * r * 0.93 + 4, dice.range(-3, 3)], rot: [0, 0, a - Math.PI / 2] });
    }
    return m;
  }

  /** A mushroom's cap: skin above, gills below that glow. Its rim is at height 0. */
  function cap(S, r, h, glow, skin, sides = 12, spots) {
    const { STUFF, wearing } = FS;
    const m = S.mesh();
    m.add(wearing(S.lathe([[r, -h * 0.12], [r * 1.02, 0.02], [r * 0.93, h * 0.36], [r * 0.7, h * 0.72], [r * 0.36, h * 0.95], [0, h]], { sides, caps: false, colour: skin }), STUFF.paint));
    // Underneath: petals from the stalk to the rim, bright and dark by turns.
    const n = sides < 10 ? sides : sides * 2;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const k = i % 2 ? 1 : 0.55;
      const ids = [[a, r * 0.98, -h * 0.12], [b, r * 0.98, -h * 0.12], [b, r * 0.12, h * 0.1], [a, r * 0.12, h * 0.1]].map(([t, q, y], j) => m.vert(Math.cos(t) * q, y, Math.sin(t) * q, 0, -1, 0, STUFF.alive, k * (j > 1 ? 1 : 0.75), glow));
      m.quad(...ids);
    }
    if (spots) for (let i = 0; i < spots; i++) {
      const t = i * 2.4;
      const q = 0.28 + 0.5 * ((i * 0.37) % 1);
      const y = h * Math.sqrt(Math.max(0, 1 - q * q)) * 0.96;
      m.add(wearing(S.ico(r * (0.05 + 0.04 * ((i * 0.61) % 1)), { detail: 0, colour: glow }), STUFF.alive, 0.9), { at: [Math.cos(t) * q * r, y - r * 0.04, Math.sin(t) * q * r], scale: [1, 0.6, 1] });
    }
    return m;
  }

  /** A sprout with one lit cap that leans out over the rail. */
  function post({ rail }) {
    const S = WorkGames.library.shapes;
    const { STUFF, wearing } = FS;
    const m = S.mesh();
    m.add(wearing(S.tube([[1.2, -1, 0], [2.1, 2, 0], [2.4, 4.4, 0], [1.8, 6.6, 0]], (t) => 0.42 - t * 0.2, { sides: 5, colour: '#6a5a4a' }), STUFF.paint));
    m.add(cap(S, 1.5, 1, rail, '#7a4a62', 7), { at: [1.7, 6.5, 0], rot: [0, 0, 0.3] });
    return m;
  }

  function build(T) {
    const { THREE, L, S, M, paint, track, group, steps, roll, solid, STUFF, wearing, clamp, geo, keep, onRoad, stand, many, lit, room, clear, runs, land } = T;
    const { rail, railB, lamp, steelB } = theme;
    const GREEN = '#9dff2e';
    const PINK = '#ff3fa8';
    const GOLD = '#ffb52e';
    const BLUE = '#2fd8ff';
    const { height, mesh, at, lowest } = land({ colour: '#2b3a26', deep: 42, rise: 150, sink: 60, clear: 22 });
    const moss = L.noise('moss');
    mesh.paint((x, y, z, nx, ny) => {
      const k = clamp(0.5 + moss.fbm(x / 210, z / 210, { octaves: 3 }) * 1.3 - (1 - ny) * 0.5, 0.35, 1.5);
      const pink = clamp((moss.fbm(x / 500 + 7, z / 500, { octaves: 2 }) - 0.5) * 5);
      return [(0.13 + 0.2 * pink) * k, (0.3 - 0.15 * pink) * k, (0.15 + 0.1 * pink) * k];
    });
    const rough = keep(paint.solid({ rock: 0.75 }));
    const floor = new THREE.Mesh(geo(mesh), rough);
    floor.position.set(...at);
    floor.frustumCulled = false;
    group.add(floor);
    const plain = new THREE.Mesh(geo(wearing(S.plane(16000, 16000, { segments: 2, colour: '#0f1a10' }), STUFF.paint)), rough);
    plain.position.set(at[0], lowest - 62, at[2]);
    plain.frustumCulled = false;
    group.add(plain);

    // The big ones: trunks that lean and flare, caps the size of a square, smaller ones on their flanks.
    const giant = (seed) => {
      const dice = L.rng(`giant ${seed}`);
      const m = S.mesh();
      const [glow, other] = [[GREEN, BLUE], [PINK, GOLD], [GOLD, GREEN], [BLUE, PINK]][seed % 4];
      const skin = ['#5a3a56', '#7a3048', '#6a4a2a', '#2e4a5a'][seed % 4];
      const tall = 118;
      const lean = [dice.range(-9, 9), dice.range(-9, 9)];
      const line = (t) => [lean[0] * Math.sin(t * 2.2), t * tall, lean[1] * Math.sin(t * 2.6)];
      m.add(wearing(S.tube(Array.from({ length: 8 }, (_, i) => line(i / 7 - 0.06)), (t) => 5.6 + 6.5 * (1 - t) ** 3.2 + 1.6 * t ** 4, { sides: 8, colour: '#6e6252' }), STUFF.paint));
      // Veins of light that climb it.
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + seed;
        m.add(wearing(S.tube(Array.from({ length: 7 }, (_, k) => {
          const t = 0.02 + k * 0.1;
          const p = line(t - 0.06 + 0.06 * t);
          const r = 5.8 + 6.5 * (1 - t) ** 3.2;
          return [p[0] + Math.cos(a + t * 2.4) * r, p[1], p[2] + Math.sin(a + t * 2.4) * r];
        }), (t) => 0.55 * (1 - t * 0.8), { sides: 3, caps: false, colour: glow }), STUFF.alive, 0.9));
      }
      const top = line(0.94);
      m.add(cap(S, 45, 24, glow, skin, 14, 8), { at: [top[0], tall * 0.94, top[2]], rot: [dice.range(-0.1, 0.1), dice.range(0, 6), dice.range(-0.1, 0.1)] });
      m.add(wearing(S.lathe([[7.4, 0], [15, 3], [13.6, 0.8]], { sides: 14, caps: false, colour: '#8a7c68' }), STUFF.paint), { at: [line(0.68)[0], tall * 0.68, line(0.68)[2]] });
      for (let i = 0; i < 5; i++) {
        const t = 0.16 + i * 0.11;
        const a = i * 2.1 + seed;
        const p = line(t);
        const r = 5.4 + 6.5 * (1 - t) ** 3.2;
        m.add(cap(S, dice.range(5, 10), 3.4, i % 2 ? other : glow, skin, 7), { at: [p[0] + Math.cos(a) * (r + 2.5), p[1], p[2] + Math.sin(a) * (r + 2.5)], rot: [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16] });
      }
      return m;
    };
    const giants = [[], [], [], []];
    const taken = [];
    for (let i = 0; i < 2600 && taken.length < 130; i++) {
      const far = roll.chance(0.42);
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(62, far ? 1000 : 320), 0);
      const y = height(p[0], p[2]);
      const k = roll.range(0.7, 1.35) * (far ? 1.35 : 1);
      if (room(p[0], p[2], y + 145 * k) < 49 * k + 26 || taken.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < (q[3] + k) * 27)) continue;
      taken.push([p[0], y, p[2], k]);
      giants[taken.length % 4].push(stand([p[0], y - 3, p[2]], [k, k * roll.range(0.85, 1.3), k], [0, roll.range(0, 6), 0]));
    }
    giants.forEach((mats, i) => many(giant(i), mats, solid));

    // Smaller ones in rings, and balls that are about to burst.
    const ring = (seed) => {
      const dice = L.rng(`ring ${seed}`);
      const m = S.mesh();
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + dice.range(-0.2, 0.2);
        const r = dice.range(5, 11);
        const tall = dice.range(5, 17);
        const c = [GREEN, PINK, GOLD, BLUE][(i + seed) % 4];
        const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
        if (i % 4 === 3) {
          m.add(wearing(S.ico(tall * 0.24, { detail: 1, colour: c }), STUFF.alive, 0.5), { at: [x, -tall * 0.03, z] });
          continue;
        }
        const lean = dice.range(-1.5, 1.5);
        m.add(wearing(S.tube([[x, -1, z], [x + lean * 0.4, tall * 0.6, z], [x + lean, tall, z]], (t) => 0.8 - t * 0.35, { sides: 4, caps: false, colour: '#7a6e5a' }), STUFF.paint));
        m.add(cap(S, 2 + tall * 0.2, 1.4 + tall * 0.1, c, ['#6a3a5a', '#4a5a3a', '#7a4a2a'][i % 3], 6), { at: [x + lean, tall, z] });
      }
      return m;
    };
    const rings = [[], []];
    for (let i = 0; i < 2400 && rings[0].length + rings[1].length < 160; i++) {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(24, 240), 0);
      const y = height(p[0], p[2]);
      const k = roll.range(0.7, 1.9);
      if (room(p[0], p[2], y + 22 * k) < 15 * k + 23 || taken.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 17 * q[3] + 11 * k)) continue;
      rings[i % 2].push(stand([p[0], y - 0.6, p[2]], k, [0, roll.range(0, 6), 0]));
    }
    rings.forEach((mats, i) => many(ring(i + 1), mats, solid));

    // Ferns, close to the road.
    const fern = S.mesh();
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      let last = null;
      for (let j = 0; j <= 4; j++) {
        const t = j / 4;
        const [out, up, w] = [t * 9, Math.sin(t * 2.5) * 6, (1 - t) * 1.5 + 0.05];
        const row = [-1, 1].map((q) => fern.vert(c * out - s * w * q, up, s * out + c * w * q, -s * 0.3, 0.9, c * 0.3, STUFF.alive, 0.1 + t * 0.55, i % 2 ? '#3f8a3a' : '#2f7a5a'));
        if (last) fern.quad(last[0], last[1], row[1], row[0]);
        last = row;
      }
    }
    const ferns = [];
    for (let i = 0; i < 2600 && ferns.length < 420; i++) {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(22, 170), 0);
      const y = height(p[0], p[2]);
      const k = roll.range(0.8, 2.2);
      if (room(p[0], p[2], y + 8 * k) < 9 * k + 20) continue;
      ferns.push(stand([p[0], y - 0.5, p[2]], k, [0, roll.range(0, 6), 0]));
    }
    many(fern, ferns, solid);

    // Houses in the trunks: decks round some of the big ones, with lamps and bridges of rope.
    const deck = S.mesh();
    deck.add(wearing(S.lathe([[9, 0], [19, 0], [19, 1.6], [9, 1.6]], { sides: 10, colour: '#4c3c2c' }).crease(20), STUFF.paint));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      deck.add(M.beam([c * 18.6, 1.6, s * 18.6], [c * 18.6, 5, s * 18.6], 0.5, '#3a2e24', STUFF.paint));
      deck.add(wearing(S.lathe([[0, 0], [0.9, 0.9], [0, 1.8]], { sides: 4, colour: lamp }), STUFF.light), { at: [c * 18.6, 5, s * 18.6] });
      if (i % 2) {
        deck.add(wearing(S.lathe([[4.6, 0], [4.8, 6], [6.4, 6.4], [0.4, 11]], { sides: 7, colour: '#5c4630' }).crease(20), STUFF.paint), { at: [c * 13.4, 1.6, s * 13.4] });
        deck.add(wearing(S.box([2.2, 3, 0.5], { colour: lamp }), STUFF.light), { at: [c * 17.9, 3, s * 17.9], rot: [0, -a + Math.PI / 2, 0] });
      }
    }
    const decks = [];
    for (const [x, y, z, k] of taken) if (roll.chance(0.27)) for (const up of [34, 52]) if (clear(x, y + up * k, z) > 22 * k + 24) decks.push(stand([x, y + up * k, z], k * (up > 40 ? 0.82 : 1), [0, roll.range(0, 6), 0]));
    many(deck, decks, solid);

    // Hollow logs that the road runs through.
    const rib = [];
    for (const [s, long] of runs({ unit: 20, most: 220, bend: 0.0034, rest: [560, 1000] })) for (let q = 10; q < long; q += 20) rib.push(onRoad(s + q));
    const log = S.mesh();
    const dice = L.rng('log');
    for (let i = 0; i < 13; i++) {
      const a = -0.3 + (i / 12) * (Math.PI + 0.6);
      if (i === 5 || i === 9) continue; // where the bark has gone and the light comes in
      const r = 25.5 + dice.range(0, 1.4);
      log.add(wearing(S.box([7.2, 2.2, 20.4], { colour: ['#7a5c40', '#66503a', '#8a6a48'][i % 3] }).crease(20), STUFF.paint), { at: [Math.cos(a) * r, Math.sin(a) * r * 0.94 + 3, 0], rot: [0, 0, a - Math.PI / 2] });
    }
    for (let i = 0; i < 5; i++) {
      const a = 0.12 + i * 0.72;
      log.add(cap(S, 2 + (i % 3) * 0.6, 0.9, [GREEN, PINK, GOLD][i % 3], '#6a4a3a', 7), { at: [Math.cos(a) * 24, Math.sin(a) * 24 * 0.94 + 3, -7 + i * 3.4], rot: [0, 0, a - Math.PI / 2] });
    }
    for (const s of [-1, 1]) log.add(M.beam([s * 21, 1.4, -10], [s * 21, 1.4, 10], 0.35, s < 0 ? rail : railB, STUFF.light));
    many(log, rib, rough);

    // Vines with bulbs, strung between the big ones; and moths, large ones, that go about in the light.
    const vines = S.mesh();
    let strung = 0;
    for (let i = 0; i < taken.length && strung < 34; i++) {
      const [x, y, z, k] = taken[i];
      const near = taken.filter((q, j) => j > i && Math.hypot(q[0] - x, q[2] - z) < 190).slice(0, 2);
      for (const q of near) {
        const [a, b] = [[x, y + 92 * k, z], [q[0], q[1] + 92 * q[3], q[2]]];
        const line = Array.from({ length: 11 }, (_, j) => a.map((v, n) => v + ((b[n] - v) * j) / 10 - (n === 1 ? Math.sin((j / 10) * Math.PI) * 26 : 0)));
        if (line.some((p) => clear(...p) < 38)) continue;
        vines.add(wearing(S.tube(line, 0.42, { sides: 3, colour: steelB }), STUFF.paint));
        line.slice(1, -1).forEach((p, j) => vines.add(wearing(S.lathe([[0, 0], [1.1, 1.2], [0, 3]], { sides: 4, colour: [GREEN, GOLD, PINK][j % 3] }), STUFF.light), { at: [p[0], p[1] - 3.2, p[2]] }));
        strung++;
      }
    }
    const strings = new THREE.Mesh(geo(vines), solid);
    strings.frustumCulled = false;
    group.add(strings);
    const wing = S.mesh();
    for (const s of [-1, 1]) {
      const p = [[0, 0, -1.2], [s * 5, 1, -4], [s * 5.8, 1, 0], [s * 1, 0, 0.6], [s * 3.6, 0.6, 3.6]].map(([x, y, z], i) => wing.vert(x, y, z, 0, 1, 0, STUFF.alive, i ? 0.7 : 0.2, i > 2 ? PINK : BLUE));
      wing.quad(p[0], p[1], p[2], p[3]).tri(p[0], p[3], p[4]);
    }
    const moths = [];
    for (let i = 0; i < 900 && moths.length < 60; i++) {
      const p = track.spot(roll.range(0, track.length), 0, 0);
      const [a, r] = [roll.range(0, 6.28), roll.range(40, 150)];
      const c = [p[0] + Math.cos(a) * r, p[1] + roll.range(4, 60), p[2] + Math.sin(a) * r];
      if (clear(...c) < 40 || taken.some((q) => Math.hypot(q[0] - c[0], q[2] - c[2]) < 14)) continue;
      moths.push({ at: c, k: roll.range(0.7, 1.7), phase: roll.range(0, 6.28), way: roll.sign() });
    }
    const flight = many(wing, moths.map((m) => stand(m.at, m.k)), solid);

    // Spores in the air.
    const dust = S.mesh();
    for (let i = 0; i < 900; i++) {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(18, 150), 0);
      const [x, y, z, r] = [p[0], p[1] + roll.range(-30, 60), p[2], roll.range(0.4, 1.3)];
      if (clear(x, y, z) < 20) continue;
      const c = roll.pick([[0.6, 1, 0.2], [1, 0.3, 0.7], [1, 0.75, 0.25]]).map((v) => v * roll.range(0.5, 1));
      for (const [q, s] of [[1, 0], [0, 1]]) dust.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => dust.vert(x + a * r * q, y + b * r, z + a * r * s, s, 0, q, a * 0.5 + 0.5, b * 0.5 + 0.5, c)));
    }
    const spores = lit(dust, keep(paint.light('puff', '#ffffff', { vertexColors: true })));
    spores.userData.open = true;

    let t = 0;
    steps.push((dt) => {
      t += dt;
      spores.position.set(Math.sin(t * 0.21) * 4, Math.sin(t * 0.33) * 5, Math.cos(t * 0.27) * 4);
      moths.forEach((m, i) => {
        const a = t * 0.5 * m.way + m.phase;
        flight.setMatrixAt(i, stand([m.at[0] + Math.cos(a) * 8, m.at[1] + Math.sin(t * 1.7 + m.phase) * 3, m.at[2] + Math.sin(a) * 8], [m.k * (0.35 + 0.65 * Math.abs(Math.sin(t * 7 + m.phase))), m.k, m.k], [0, -a - (m.way > 0 ? Math.PI : 0), 0]));
      });
      flight.instanceMatrix.needsUpdate = true;
    });
  }

  FS.PLACES.gloamwood = { theme, sky, post, gate, build };
})();
