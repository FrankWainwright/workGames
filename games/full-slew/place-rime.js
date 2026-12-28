// Full Slew: Rime, a frozen sea with something bright under the ice.
// What a place file holds is described at the top of places.js.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  FS.PLACES = FS.PLACES || {};

  const theme = {
    kind: 'rime', at: [-0.3, 0.55, 0.78], sunAt: [0.62, 0.2, -0.76], sun: '#a9c8ff', key: 0.7, ambient: 2.5, stars: 1,
    deckA: '#10161d', deckB: '#1c2630', line: '#eafcff', rail: '#6affc9', railB: '#b17cff', warn: '#ff5470', pad: '#ffd94a',
    steel: '#4a5866', steelB: '#1d2732', lamp: '#d8f6ff', lampB: '#7cffd6', gloss: 1.1, plasma: 0, haze: 4200, floor: 'ice',
  };

  // The long night: northern lights in folds, a small far sun that never comes up, peaks of ice.
  const sky = /* glsl */ `
    vec4 place(vec3 d) {
      float h = d.y;
      float a = atan(d.z, d.x);
      vec3 ring = vec3(cos(a), sin(a), 0.0);
      vec3 c = mix(vec3(0.09, 0.2, 0.3), vec3(0.014, 0.03, 0.085), smoothstep(0.0, 0.4, h));
      c = mix(c, vec3(0.005, 0.008, 0.03), smoothstep(0.35, 0.95, h));
      float dawn = max(dot(normalize(d.xz + 1e-5), normalize(uSunAt.xz)), 0.0);
      c += vec3(0.55, 0.42, 0.62) * exp(-sq((h - 0.01) * 11.0)) * pow(dawn, 6.0) * 0.8;
      float glow = 0.0;
      // Bands of the lights: thin at the foot, drawn out upwards, green to violet.
      vec2 q = d.xz / (max(h, 0.0) + 0.28);
      for (int i = 0; i < 4; i++) {
        float k = float(i);
        vec2 p = q * (0.62 + k * 0.16) + vec2(k * 3.7, k * 1.9);
        float bend = (fbm(vec3(p * 0.9, k)) - 0.5) * 3.4;
        float line = p.y * 0.8 + p.x * (0.3 - 0.2 * k) + bend;
        float at = fract(line * 0.5) - 0.5;
        float foot = exp(-sq(at * 26.0)) + exp(-max(at, 0.0) * 7.0) * step(0.0, at) * 0.75;
        float rays = 0.45 + 0.75 * noise(vec3(p.x * 21.0 + bend * 8.0, line * 1.3, k * 5.0));
        float on = smoothstep(0.38, 0.62, noise(vec3(p * 0.8, 9.0 + k))) * smoothstep(0.03, 0.2, h) * smoothstep(1.0, 0.6, h);
        vec3 tint = mix(vec3(0.1, 1.0, 0.55), vec3(0.62, 0.2, 1.0), smoothstep(0.0, 0.35, at + 0.04 * k));
        float v = foot * rays * on * (0.62 - k * 0.09);
        c += tint * v;
        glow += v * 0.24;
      }
      // Peaks, snow on one side, a cold light along their feet.
      for (int i = 0; i < 3; i++) {
        float k = float(i);
        float r = ridge(ring * (3.2 + k * 2.4) + k * 6.0);
        float top = 0.015 + (0.3 - k * 0.07) * sq(r - 0.12) * 1.25;
        float is = 1.0 - smoothstep(top - 0.003, top + 0.001, h);
        float face = ridge(vec3(ring.xy * (17.0 + k * 6.0) + h * 6.0, h * 16.0 + k));
        vec3 rock = mix(vec3(0.05, 0.1, 0.17), vec3(0.42, 0.58, 0.78), smoothstep(0.46, 0.64, face)) * (0.85 - k * 0.22);
        rock = mix(rock, vec3(0.1, 0.55, 0.5), smoothstep(0.05, -0.01, h) * 0.5);
        c = mix(c, rock * (0.55 + 0.45 * dawn), is);
        glow *= 1.0 - is;
      }
      c = mix(c, vec3(0.05, 0.13, 0.19), smoothstep(0.005, -0.12, h));
      return vec4(c, glow);
    }`;

  // The sheet: clear ice with snow blown over it, cracks that go down a long way, and light that moves underneath.
  const ICE = /* glsl */ `
    void main() {
      vec3 away = vW - cameraPosition;
      vec3 view = -normalize(away);
      vec2 q = vW.xz;
      // What is deeper slides less: look it up where the line of sight gets to.
      vec2 deep = view.xz / max(view.y, 0.12) * -1.0;
      vec4 snow = texture2D(uNoise, q / 520.0), fine = texture2D(uNoise, q / 57.0);
      vec4 a = texture2D(uNoise, q / 210.0 + snow.ra * 0.12), b = texture2D(uNoise, (q + deep * 9.0) / 210.0 + snow.ra * 0.12), e = texture2D(uNoise, (q + deep * 26.0) / 390.0 + 0.4);
      float crack = smoothstep(0.86, 0.99, a.g) + 0.55 * smoothstep(0.84, 0.98, b.g) + 0.4 * smoothstep(0.8, 0.98, e.g);
      float under = smoothstep(0.5, 0.8, texture2D(uNoise, (q + deep * 40.0) / 1100.0 + uTime * vec2(0.0024, 0.0013)).r);
      vec3 live = mix(vec3(0.05, 0.75, 0.62), vec3(0.42, 0.2, 0.95), smoothstep(0.35, 0.65, texture2D(uNoise, q / 2300.0).r));
      vec3 n = normalize(vec3((fine.r - 0.5) * 0.1, 1.0, (fine.a - 0.5) * 0.1));
      float f = five(1.0 - max(dot(view, n), 0.0));
      vec3 c = vec3(0.012, 0.06, 0.09) + live * under * (0.2 + 0.4 * e.r);
      c += mix(vec3(0.3, 0.75, 0.85), live * 1.3, 0.45) * crack * (0.35 + under * 0.9);
      c = mix(c, sky(reflect(-view, n), 1.6) * 1.05, 0.16 + 0.68 * f);
      float cover = smoothstep(0.5, 0.64, snow.r * 0.7 + fine.r * 0.3);
      vec3 white = vec3(0.62, 0.74, 0.86) * (around(vec3(0.0, 1.0, 0.0)) + uSun * 0.16) * (0.7 + 0.5 * fine.r);
      c = mix(c, white, cover * 0.85);
      float k = thick(away);
      gl_FragColor = vec4(haze(c, away, k), (under * 0.12 + crack * under * 0.3) * (1.0 - cover) * (1.0 - k));
    }`;

  /** One shard: a prism with a slanted point. */
  function shard(S, r, tall, colour, dice, bright = 1) {
    const sides = 6;
    const ring = (y, k, lean = 0) => Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2 + 0.3;
      return [Math.cos(a) * r * k, y + Math.cos(a) * lean, Math.sin(a) * r * k * 0.82];
    });
    const lean = dice.range(-0.9, 0.9) * r;
    return FS.wearing(S.loft([ring(0, 0.72), ring(tall * 0.3, 1), ring(tall * 0.76, 0.86, lean * 0.6), ring(tall, 0.1, lean * 0.1)], { colour }).crease(10), FS.STUFF.crystal, bright);
  }

  /** Two shards that lean over the road, held by clamps, with a bar of light between. */
  function gate({ steel, steelB, rail, railB }, M) {
    const L = WorkGames.library;
    const S = L.shapes;
    const { STUFF, wearing } = FS;
    const dice = L.rng('rime gate');
    const m = S.mesh();
    for (const s of [-1, 1]) {
      m.add(shard(S, 5, 52, s < 0 ? '#8fffe0' : '#c9a8ff', dice), { at: [s * 30, -15, 0], rot: [0, 0, s * 0.3] });
      m.add(shard(S, 2.6, 26, '#a8f0ff', dice), { at: [s * 32, -14, 6], rot: [-0.18, 0.4, -s * 0.12] });
      m.add(shard(S, 2, 19, '#a8f0ff', dice), { at: [s * 33, -14, -6], rot: [0.24, 0.9, -s * 0.2] });
      for (const [x, y] of [[27.4, 1], [22.4, 17]]) {
        m.add(wearing(S.torus(5.1, 0.9, { sides: 4, rings: 8, colour: steel }).crease(30), STUFF.metal), { at: [s * x, y, 0], rot: [0, 0, s * 0.3] });
        m.add(wearing(S.torus(5.7, 0.26, { sides: 3, rings: 8, colour: s < 0 ? rail : railB }), STUFF.light), { at: [s * x, y + 0.6, 0], rot: [0, 0, s * 0.3] });
      }
      m.add(M.beam([s * 28, 1, 0], [s * 26, -10, 0], 1.6, steelB));
    }
    m.add(M.beam([-20, 24.6, 0], [20, 24.6, 0], 1.3, steel)).add(M.beam([-19, 23.7, 0], [0, 23.7, 0], 0.4, rail, STUFF.light)).add(M.beam([0, 23.7, 0], [19, 23.7, 0], 0.4, railB, STUFF.light));
    return m;
  }

  /** A splinter of ice in a steel shoe. */
  function post({ steelB, steel }) {
    const L = WorkGames.library;
    const S = L.shapes;
    const { STUFF, wearing } = FS;
    const m = S.mesh();
    m.add(wearing(S.lathe([[1, 0], [0.9, 1.1], [0.55, 1.6]], { sides: 6, colour: steelB }).crease(20), STUFF.metal), { at: [0.8, 0, 0] });
    m.add(shard(S, 0.62, 6.2, '#b9fff0', L.rng('post')), { at: [0.8, 1, 0], rot: [0, 0, -0.08] });
    m.add(wearing(S.torus(0.8, 0.14, { sides: 3, rings: 6, colour: steel }), STUFF.metal), { at: [0.8, 1.7, 0] });
    return m;
  }

  function build(T) {
    const { THREE, L, S, M, paint, track, group, steps, roll, solid, STUFF, wearing, clamp, ease, geo, keep, onRoad, stand, many, lit, samples, room, clear, runs } = T;
    const [x0, x1, z0, z1] = T.around;
    const { steel, steelB, rail, railB, lamp, lampB } = theme;
    const level = samples.reduce((m, p) => Math.min(m, p[1]), 1e9) - 34;
    const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const sheet = new THREE.Mesh(new THREE.CircleGeometry(13000, 64).rotateX(-Math.PI / 2), keep(paint.ground(ICE, {}, { vertexColors: false })));
    sheet.position.set(mx, level, mz);
    sheet.frustumCulled = false;
    sheet.userData.open = true;
    group.add(sheet);

    // Spires: clusters of shards, from the height of a house to that of a tower.
    const spire = (seed) => {
      const dice = L.rng(`spire ${seed}`);
      const m = S.mesh();
      m.add(shard(S, 5.4, 62, ['#9ff4ff', '#a8ffe6', '#c8b4ff'][seed % 3], dice), { rot: [dice.range(-0.12, 0.12), 0, dice.range(-0.12, 0.12)] });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + seed;
        const out = dice.range(3, 9);
        const lean = 0.16 + out * 0.055;
        m.add(shard(S, dice.range(1.8, 4), dice.range(16, 44) - out, dice.pick(['#9ff4ff', '#a8ffe6', '#c8b4ff', '#e8fbff']), dice), { at: [Math.cos(a) * out, -2, Math.sin(a) * out], rot: [Math.sin(a) * lean, dice.range(0, 6), -Math.cos(a) * lean] });
      }
      return m;
    };
    const spires = [[], [], []];
    const taken = [];
    for (let i = 0; i < 2600 && taken.length < 150; i++) {
      const far = roll.chance(0.3);
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(46, far ? 900 : 300), 0);
      const k = roll.range(0.6, 1.6) * (far ? 2.6 : roll.chance(0.14) ? 2.2 : 1);
      if (room(p[0], p[2], level + 62 * k) < 24 * k + 26 || taken.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < (q[3] + k) * 13)) continue;
      taken.push([p[0], level, p[2], k]);
      spires[taken.length % 3].push(stand([p[0], level - 3 * k, p[2]], [k, k * roll.range(0.8, 1.25), k], [0, roll.range(0, 6), 0]));
    }
    spires.forEach((mats, i) => many(spire(i + 1), mats, solid));

    // Floes that have ridden up over one another, and bergs with snow on them.
    const floe = (seed) => {
      const dice = L.rng(`floe ${seed}`);
      const m = S.mesh();
      for (let i = 0; i < 6; i++) {
        const [w, d, t] = [dice.range(12, 30), dice.range(12, 26), dice.range(2, 4.4)];
        const side = Array.from({ length: 7 }, (_, k) => [Math.cos((k / 7) * 6.283) * w * dice.range(0.6, 1), Math.sin((k / 7) * 6.283) * d * dice.range(0.6, 1)]);
        m.add(wearing(S.loft([side.map(([x, z]) => [x, z, 0]), side.map(([x, z]) => [x * 0.97, z * 0.97, t])], { colour: '#a9d4e6' }).crease(20), STUFF.crystal, 0.3), { at: [dice.range(-16, 16), dice.range(-3, 5), dice.range(-16, 16)], rot: [-Math.PI / 2 + dice.range(-0.45, 0.45), dice.range(-0.4, 0.4), dice.range(0, 6)] });
      }
      return m;
    };
    const floes = [[], []];
    for (let i = 0; i < 1600 && floes[0].length + floes[1].length < 130; i++) {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(50, 460), 0);
      const k = roll.range(0.6, 1.5);
      if (room(p[0], p[2], level + 24 * k) < 36 * k + 24 || taken.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < (q[3] * 12 + k * 26))) continue;
      floes[i % 2].push(stand([p[0], level, p[2]], k, [0, roll.range(0, 6), 0]));
    }
    floes.forEach((mats, i) => many(floe(i + 1), mats, solid));
    const berg = S.rock ? S.rock(1, { detail: 3, seed: 4, colour: '#ffffff' }) : S.ico(1, { detail: 3, colour: '#ffffff' });
    const noise = L.noise('berg');
    berg.transform((x, y, z) => {
      const k = 0.7 + noise.fbm(x * 1.3 + 4, z * 1.3, { octaves: 3 }) * 0.9;
      return [x * k, Math.max(y, -0.25) * (0.5 + 0.9 * noise.fbm(x * 1.7, z * 1.7 + 8, { octaves: 2 })), z * k];
    });
    berg.crease(28).paint((x, y, z, nx, ny) => (ny > 0.55 ? [0.68, 0.78, 0.9] : [0.16, 0.36, 0.48]));
    const bergs = [];
    for (let i = 0; i < 1400 && bergs.length < 44; i++) {
      const [x, z] = [roll.range(x0 - 1500, x1 + 1500), roll.range(z0 - 1500, z1 + 1500)];
      const k = roll.range(70, 210);
      if (room(x, z, level + k * 1.4) < k * 1.6 + 34 || taken.some((q) => Math.hypot(q[0] - x, q[2] - z) < k * 1.4 + q[3] * 10)) continue;
      bergs.push(stand([x, level - k * 0.08, z], [k * 1.3, k, k], [0, roll.range(0, 6), 0]));
    }
    many(wearing(berg, STUFF.paint), bergs, keep(paint.solid({ rock: 0.7 })));

    // The station that drills here: a ring on legs over a hole, a beam of light going up out of it.
    const station = S.mesh();
    station.add(wearing(S.torus(46, 6, { sides: 8, rings: 28, colour: steel }).crease(30), STUFF.metal), { at: [0, 40, 0] });
    station.add(wearing(S.torus(46, 6.3, { sides: 4, rings: 28, colour: '#28343f' }).crease(20), STUFF.windows), { at: [0, 40, 0], scale: [1.06, 0.6, 1.06] });
    station.add(wearing(S.torus(39, 0.8, { sides: 3, rings: 28, colour: rail }), STUFF.light), { at: [0, 42, 0] });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      station.add(M.beam([c * 46, 40, s * 46], [c * 58, -6, s * 58], 2, steelB)).add(M.beam([c * 40, 42, s * 40], [c * 12, 62, s * 12], 1.2, steelB));
      if (i % 2) station.add(wearing(S.box([12, 9, 14], { colour: '#2c3946' }).crease(20), STUFF.windows), { at: [c * 46, 46, s * 46], rot: [0, -a, 0] });
      station.add(M.beam([c * 58, -4, s * 58], [c * 57, 1, s * 57], 1, i % 2 ? lamp : lampB, STUFF.light));
    }
    station.add(wearing(S.lathe([[13, 58], [15, 62], [9, 70], [7, 92], [9, 94], [7, 98]], { sides: 12, colour: steel }).crease(24), STUFF.metal));
    station.add(wearing(S.cylinder(5, 5, 60, { sides: 10, colour: '#8fffe8' }), STUFF.light), { at: [0, 0, 0] });
    const posts = [];
    for (let i = 0; i < 1200 && posts.length < 7; i++) {
      const p = track.spot(roll.range(0, track.length), roll.sign() * roll.range(130, 420), 0);
      if (room(p[0], p[2], level + 110) < 104 || taken.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 80 + q[3] * 10) || posts.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 700)) continue;
      posts.push([p[0], level, p[2]]);
    }
    many(station, posts.map((p) => stand(p, 1, [0, roll.range(0, 6), 0])), solid);
    const beams = S.mesh();
    for (const [x, y, z] of posts) for (const [c, s] of [[1, 0], [0, 1]]) beams.quad(...[[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => beams.vert(x + a * 9 * c, y + 96 + b * 900, z + a * 9 * s, s, 0, c, a * 0.5 + 0.5, 0.5 + b * 0.5)));
    lit(beams, keep(paint.light('streak', '#7affe0'))).userData.open = true;

    // Curtains of the lights come down near the road in places.
    const lights = S.mesh();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283 + roll.range(-0.2, 0.2);
      const far = Math.max(x1 - x0, z1 - z0) * roll.range(0.5, 0.85) + 700;
      const [x, z] = [mx + Math.cos(a) * far, mz + Math.sin(a) * far];
      const base = level + roll.range(260, 420);
      const n = 26;
      const long = roll.range(1500, 2600);
      const tall = roll.range(700, 1200);
      let last = null;
      for (let j = 0; j <= n; j++) {
        const t = j / n;
        const along = (t - 0.5) * long;
        const off = Math.sin(t * 7 + i) * 150 + Math.sin(t * 17 + i * 2) * 50;
        const [px, pz] = [x - Math.sin(a) * along + Math.cos(a) * off, z + Math.cos(a) * along + Math.sin(a) * off];
        const row = [0, 1].map((v) => lights.vert(px, base + v * tall, pz, 0, 0, 1, t, v, [0.55, 0.18, 1]));
        if (last) lights.quad(last[0], row[0], row[1], last[1]);
        last = row;
      }
    }
    lit(lights, keep(paint.light('curtain', '#2dffa0', { vertexColors: true }))).userData.open = true;

    // Snow walls: where the road is cut through a ridge of ice, blue light comes through both sides.
    const cuts = [];
    for (const [s, long] of runs({ unit: 24, most: 312, bend: 0.0034, rest: [420, 820] })) for (let q = 12; q < long; q += 24) cuts.push([onRoad(s + q), q / long]);
    const wall = (() => {
      const dice = L.rng('cut');
      const m = S.mesh();
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) m.add(shard(S, dice.range(3.4, 4.8), dice.range(28, 40), ['#8fe9ff', '#9fffe2', '#bfaaff'][i % 3], dice, 1), { at: [s * (27.5 + dice.range(0, 3)), -12, -9 + i * 6], rot: [dice.range(-0.1, 0.1), dice.range(0, 6), s * dice.range(0.02, 0.17)] });
        m.add(M.beam([s * 21.5, 5, -12], [s * 21.5, 5, 12], 0.5, s < 0 ? rail : railB, STUFF.light));
        m.add(M.beam([s * 21.5, -4, 0], [s * 21.5, 5.6, 0], 0.9, steelB));
      }
      return m;
    })();
    many(wall, cuts.map(([m, t]) => m.clone().scale(new THREE.Vector3(1, 0.55 + 0.45 * ease(clamp(Math.sin(t * Math.PI) * 1.6)), 1))), solid);

    // Loose crystals that hang in the air: something near, for speed.
    const bit = shard(S, 1.1, 5, '#c8fff4', L.rng('bit'));
    const bits = [];
    for (let i = 0; i < 1500 && bits.length < 150; i++) {
      const p = track.spot(roll.range(0, track.length), 0, 0);
      const [a, r] = [roll.range(0, 6.28), roll.range(26, 90)];
      const c = [p[0] + Math.cos(a) * r, p[1] + roll.range(-8, 44), p[2] + Math.sin(a) * r];
      if (clear(...c) < 25 || c[1] < level + 5) continue;
      bits.push({ at: c, k: roll.range(0.6, 1.9), rot: [roll.range(0, 6), roll.range(0, 6), roll.range(0, 6)], phase: roll.range(0, 6) });
    }
    const hung = many(bit, bits.map((b) => stand(b.at, b.k, b.rot)), solid);

    let t = 0;
    steps.push((dt) => {
      t += dt;
      bits.forEach((b, i) => hung.setMatrixAt(i, stand([b.at[0], b.at[1] + Math.sin(t * 0.6 + b.phase) * 1.2, b.at[2]], b.k, [b.rot[0], b.rot[1] + t * 0.3, b.rot[2]])));
      hung.instanceMatrix.needsUpdate = true;
    });
  }

  FS.PLACES.rime = { theme, sky, post, gate, build };
})();
