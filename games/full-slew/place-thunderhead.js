// Full Slew: Thunderhead, a farm that harvests lightning from the top of a storm.
// What a place file holds is described at the top of places.js.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  FS.PLACES = FS.PLACES || {};

  const theme = {
    kind: 'thunderhead', at: [-0.55, 0.42, -0.72], sunAt: [-0.55, 0.42, -0.72], sun: '#cdd6ff', key: 1.1, ambient: 3.6, stars: 1,
    deckA: '#0f0f18', deckB: '#1b1a29', line: '#f1ecff', rail: '#a06bff', railB: '#ffe04a', warn: '#ff4fd0', pad: '#5affea',
    steel: '#353449', steelB: '#191828', lamp: '#ffe9a0', lampB: '#b48cff', gloss: 1, plasma: 0, haze: 5200, floor: 'cloud',
  };

  // Night above the weather: a cold moon, thunderheads all round, lit from inside, and the last violet of the day.
  const sky = /* glsl */ `
    vec4 place(vec3 d) {
      float h = d.y;
      vec3 c = mix(vec3(0.2, 0.09, 0.3), vec3(0.035, 0.028, 0.095), smoothstep(0.0, 0.34, h));
      c = mix(c, vec3(0.006, 0.008, 0.026), smoothstep(0.2, 0.8, h));
      float a = atan(d.z, d.x);
      vec3 ring = vec3(cos(a), sin(a), 0.0);
      // A seam of light where the sun went down.
      float west = 0.5 + 0.5 * cos(a - 1.2);
      c += vec3(0.95, 0.3, 0.42) * exp(-sq((h - 0.02) * 17.0)) * west * west * 0.75;
      float glow = 0.0;
      float moon = acos(clamp(dot(d, uAt), -1.0, 1.0));
      float face = 1.0 - smoothstep(0.098, 0.102, moon);
      vec3 seas = vec3(0.86, 0.88, 1.0) * (0.55 + 0.6 * smoothstep(0.35, 0.65, fbm(d * 13.0)));
      c += vec3(0.5, 0.52, 0.95) * exp(-moon * 4.2) * 0.42;
      c = mix(c, seas, face);
      glow = max(face * 0.32, exp(-moon * 9.0) * 0.3);
      // Three rows of clouds that boil up from the storm; the far ones flicker.
      for (int i = 0; i < 3; i++) {
        float k = float(i);
        vec3 p = ring * (2.0 + k * 1.1) + vec3(0.0, 0.0, k * 7.0);
        float swell = noise(p * 1.1);
        float puffs = fbm(vec3(ring.xy * (6.0 + k * 3.0), h * 9.0 + k * 3.0));
        float top = (0.05 + 0.58 * sq(swell)) * (1.18 - k * 0.36) + (puffs - 0.5) * 0.17;
        float is = 1.0 - smoothstep(top - 0.018, top, h);
        float folds = fbm(vec3(ring.xy * (9.0 + k * 4.0), h * 13.0) + fbm(vec3(ring.xy * 5.0, h * 6.0)) * 1.4);
        float edge = smoothstep(top - 0.11, top, h);
        vec3 body = mix(vec3(0.04, 0.03, 0.08), vec3(0.2, 0.15, 0.36), smoothstep(0.35, 0.7, folds)) * (1.1 - k * 0.26);
        body += vec3(0.4, 0.42, 0.75) * edge * smoothstep(0.4, 0.7, folds) * (0.3 + 0.7 * max(0.0, dot(normalize(d.xz + 1e-5), normalize(uAt.xz))));
        // Lightning inside.
        float spark = smoothstep(0.62, 0.9, noise(vec3(ring.xy * 3.1, h * 5.0 + k * 11.0)));
        body += mix(vec3(0.75, 0.55, 1.0), vec3(1.0, 0.92, 0.6), step(0.5, noise(ring * 2.0 + k))) * spark * smoothstep(0.42, 0.68, folds) * 1.1;
        c = mix(c, body, is);
        glow = mix(glow, spark * smoothstep(0.5, 0.7, folds) * 0.45, is);
      }
      c = mix(c, vec3(0.06, 0.045, 0.12), smoothstep(0.0, -0.12, h));
      return vec4(c, glow);
    }`;

  // The top of the storm, as it goes by below: folds that drift, moonlight on their backs, and light that comes and goes in them.
  const CLOUD = /* glsl */ `
    void main() {
      vec3 away = vW - cameraPosition;
      vec2 q = vW.xz;
      vec4 a = texture2D(uNoise, q / 1900.0 + uTime * vec2(0.0011, 0.0006)), b = texture2D(uNoise, q / 610.0 + a.ra * 0.35 - uTime * vec2(0.0021, 0.0008)), d = texture2D(uNoise, q / 190.0 + b.ar * 0.3);
      vec4 b2 = texture2D(uNoise, (q + uSunAt.xz * 60.0) / 610.0 + a.ra * 0.35 - uTime * vec2(0.0021, 0.0008));
      float high = a.r * 0.5 + b.r * 0.35 + d.r * 0.15;
      float lee = clamp((b.r - b2.r) * 4.0 + 0.5, 0.0, 1.0);
      vec3 c = mix(vec3(0.05, 0.036, 0.11), vec3(0.34, 0.27, 0.58), smoothstep(0.34, 0.64, high));
      c += uSun * lee * smoothstep(0.42, 0.62, high) * 0.24;
      // Cells of the storm light up one after another.
      vec2 cell = floor(q / 900.0 + a.r * 0.6);
      float t = uTime * 0.55 + hash3(vec3(cell, 1.0)) * 40.0;
      float on = step(0.66, hash3(vec3(cell, floor(t))));
      float u = fract(t);
      float flash = on * exp(-u * 5.0) * (0.6 + 0.4 * sin(u * 70.0));
      vec2 in_ = fract(q / 900.0 + a.r * 0.6) - 0.5;
      float k0 = flash * smoothstep(0.5, 0.05, length(in_)) * smoothstep(0.34, 0.6, high);
      c += mix(vec3(0.7, 0.5, 1.0), vec3(1.0, 0.9, 0.55), step(0.5, hash3(vec3(cell, 4.0)))) * k0 * 1.7;
      float k = thick(away);
      gl_FragColor = vec4(haze(c, away, k), k0 * 0.4 * (1.0 - k));
    }`;

  /** Two pylons with stacks of insulators, and an arc between their heads. */
  function gate({ steel, steelB, rail, railB }, M) {
    const L = WorkGames.library;
    const S = L.shapes;
    const { STUFF, wearing } = FS;
    const m = S.mesh();
    for (const s of [-1, 1]) {
      const c = s < 0 ? rail : railB;
      m.add(M.beam([s * 20, -6, 3], [s * 21.5, 21, 0], 1.7, steel)).add(M.beam([s * 20, -6, -3], [s * 21.5, 21, 0], 1.7, steel));
      m.add(M.beam([s * 20.6, 6, 1.6], [s * 20.6, 6, -1.6], 0.8, steelB)).add(M.beam([s * 21, 13, 0.9], [s * 21, 13, -0.9], 0.8, steelB));
      const stack = [[0.6, 0]];
      for (let i = 0; i < 6; i++) stack.push([2.4 - i * 0.2, 0.5 + i * 1.5], [2.5 - i * 0.2, 0.8 + i * 1.5], [0.8, 1.25 + i * 1.5]);
      m.add(wearing(S.lathe(stack, { sides: 8, colour: steelB }).crease(20), STUFF.metal), { at: [s * 21.5, 21, 0] });
      for (let i = 0; i < 6; i += 2) m.add(wearing(S.torus(1.15, 0.2, { sides: 3, rings: 8, colour: c }), STUFF.light), { at: [s * 21.5, 22.6 + i * 1.5, 0] });
      m.add(wearing(S.ico(1.9, { detail: 1, colour: c }), STUFF.alive, 1), { at: [s * 21.5, 30, 0] });
      m.add(M.beam([s * 18.6, 1.4, 0], [s * 20.4, 17, 0], 0.3, c, STUFF.light));
    }
    // The arc itself, frozen: a crooked line, bright.
    const dice = L.rng('arc');
    for (let k = 0; k < 2; k++) {
      const path = Array.from({ length: 15 }, (_, i) => {
        const t = i / 14;
        const loose = Math.sin(t * Math.PI);
        return [-21 + t * 42, 32.5 + loose * (4 + k * 2.5) + dice.range(-1.6, 1.6) * loose, dice.range(-1.5, 1.5) * loose];
      });
      m.add(wearing(S.tube(path, k ? 0.14 : 0.28, { sides: 3, colour: k ? '#d9c8ff' : '#ffffff' }), STUFF.light));
    }
    return m;
  }

  /** A short rod with a ball and three fins. */
  function post({ steel, steelB, railB }) {
    const S = WorkGames.library.shapes;
    const { STUFF, wearing } = FS;
    const m = S.mesh();
    m.add(wearing(S.lathe([[0.9, 0], [0.6, 0.5], [0.24, 1], [0.16, 6.4], [0.1, 6.5]], { sides: 5, colour: steel }), STUFF.metal), { at: [0.5, 0, 0] });
    for (const y of [2.2, 3.1, 4]) m.add(wearing(S.lathe([[0.2, 0], [0.75, 0.14], [0.2, 0.36]], { sides: 6, colour: steelB }), STUFF.metal), { at: [0.5, y, 0] });
    m.add(wearing(S.ico(0.42, { detail: 0, colour: railB }), STUFF.light), { at: [0.5, 6.4, 0] });
    return m;
  }

  function build(T) {
    const { THREE, L, S, M, paint, track, group, steps, roll, solid, STUFF, wearing, geo, keep, onRoad, stand, many, lit, samples, room, clear, runs, traffic } = T;
    const [x0, x1, z0, z1] = T.around;
    const { steel, steelB, rail, railB, lamp, lampB } = theme;
    const low = samples.reduce((m, p) => Math.min(m, p[1]), 1e9) - 210;

    const sea = new THREE.Mesh(new THREE.CircleGeometry(15000, 64).rotateX(-Math.PI / 2), keep(paint.ground(CLOUD, {}, { vertexColors: false })));
    sea.position.set((x0 + x1) / 2, low, (z0 + z1) / 2);
    sea.frustumCulled = false;
    sea.userData.open = true;
    group.add(sea);
    // Banks of cloud that stand up out of it: sheets that face you, with ragged edges.
    const banks = [];
    for (let i = 0; i < 1600 && banks.length < 64; i++) {
      const [x, z] = [roll.range(x0 - 1500, x1 + 1500), roll.range(z0 - 1500, z1 + 1500)];
      const near = room(x, z, 1e4);
      const wide = roll.range(300, 560) * (near > 700 ? 1.8 : 1);
      const tall = wide * roll.range(0.42, 0.72);
      if (near < 60 || (near < wide * 0.4 && room(x, z, low + tall * 0.8) < wide * 0.4)) continue;
      banks.push(stand([x, low + tall * 0.34, z], [wide, tall, roll()]));
    }
    const sheets = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), keep(paint.ground(/* glsl */ `
      void main() {
        vec2 q = vUv - 0.5;
        float seed = vM.x;
        vec4 a = texture2D(uNoise, vUv * vec2(0.9, 0.5) + seed * 7.3), b = texture2D(uNoise, vUv * vec2(2.3, 1.3) + a.ra * 0.4 + seed * 3.1);
        vec4 lit = texture2D(uNoise, vUv * vec2(2.3, 1.3) + a.ra * 0.4 + seed * 3.1 + vec2(0.02, 0.035));
        float body = 1.0 - length(q * vec2(1.9, 2.0)) * 1.0 + (a.r - 0.5) * 1.5 + (b.r - 0.5) * 0.9;
        float cover = smoothstep(0.18, 0.5, body);
        float back = clamp((b.r - lit.r) * 5.0 + 0.4, 0.0, 1.0);
        vec3 c = mix(vec3(0.07, 0.05, 0.14), vec3(0.31, 0.25, 0.54), smoothstep(0.3, 0.7, b.r)) * (0.6 + 0.8 * vUv.y);
        c += uSun * back * (0.05 + 0.3 * vUv.y * vUv.y);
        float t = uTime * 0.5 + seed * 40.0;
        float on = step(0.64, fract(sin(floor(t) * 12.9898 + seed * 9.0) * 43758.5)) * exp(-fract(t) * 4.5);
        c += mix(vec3(0.75, 0.55, 1.0), vec3(1.0, 0.9, 0.6), step(0.5, seed)) * on * smoothstep(0.4, 0.75, a.a) * 1.1;
        vec3 away = vW - cameraPosition;
        float k = thick(away);
        gl_FragColor = vec4(haze(c, away, k), cover * smoothstep(40.0, 260.0, length(away)) * smoothstep(0.02, 0.22, vUv.y) * 0.94);
      }`, {}, {
      vertexColors: false, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv; varying vec3 vM;
        void main() {
          vec3 at = instanceMatrix[3].xyz;
          vec3 to = cameraPosition - at;
          vec3 side = normalize(vec3(to.z, 0.0, -to.x));
          vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
          vM = vec3(length(instanceMatrix[2].xyz));
          vN = vec3(0.0, 1.0, 0.0); vC = vec3(1.0); vO = position; vUv = uv;
          vW = at + side * position.x * size.x + vec3(0.0, position.y * size.y, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    })), banks.length);
    banks.forEach((m, i) => sheets.setMatrixAt(i, m));
    sheets.frustumCulled = false;
    sheets.userData.open = true;
    group.add(sheets);

    // Rods: great masts that stand in the storm, with cages, rings and a head that catches it.
    const mast = (() => {
      const m = S.mesh();
      const R = (y) => 26 * (1 - y / 620) ** 1.5 + 3;
      const legs = 4;
      const steps_ = [0, 70, 140, 210, 280, 350, 420];
      for (let i = 0; i < legs; i++) {
        const p = (y, o = 0) => [Math.cos(((i + o) / legs) * 6.283) * R(y), y, Math.sin(((i + o) / legs) * 6.283) * R(y)];
        for (let j = 0; j < steps_.length - 1; j++) {
          const [a, b] = [steps_[j], steps_[j + 1]];
          m.add(M.beam(p(a), p(b), 2.6, steel)).add(M.beam(p(a), p(b, 1), 1.2, steelB)).add(M.beam(p(b), p(b, 1), 1.6, steelB));
        }
      }
      for (const [y, r, c] of [[210, 34, rail], [350, 26, railB]]) {
        m.add(wearing(S.torus(r, 2.4, { sides: 5, rings: 24, colour: steel }), STUFF.metal), { at: [0, y - 2.4, 0] });
        m.add(wearing(S.torus(r + 1.8, 0.8, { sides: 3, rings: 24, colour: c }), STUFF.light), { at: [0, y + 0.6, 0] });
        for (let k = 0; k < 4; k++) m.add(M.beam([Math.cos(k * 1.571) * r, y, Math.sin(k * 1.571) * r], [Math.cos(k * 1.571) * 6, y + 20, Math.sin(k * 1.571) * 6], 1, steelB));
      }
      const stack = [[2, 420]];
      for (let i = 0; i < 7; i++) stack.push([12 - i * 1.1, 424 + i * 8], [12 - i * 1.1, 426 + i * 8], [2.6, 429 + i * 8]);
      m.add(wearing(S.lathe([...stack, [1, 486], [0.5, 560]], { sides: 10, colour: steelB }).crease(20), STUFF.metal));
      m.add(wearing(S.ico(7, { detail: 1, colour: '#e8dcff' }), STUFF.alive, 1), { at: [0, 478, 0] });
      return m;
    })();
    const rods = [];
    for (let i = 0; i < 900 && rods.length < 26; i++) {
      const [x, z] = [roll.range(x0 - 500, x1 + 500), roll.range(z0 - 500, z1 + 500)];
      if (room(x, z, 1e4) < 80 || rods.some((q) => Math.hypot(q[0] - x, q[2] - z) < 330)) continue;
      rods.push([x, low - 30, z, roll.range(0.95, 1.4)]);
    }
    many(mast, rods.map(([x, y, z, k]) => stand([x, y, z], k, [0, roll.range(0, 6), 0])), solid);

    // Lightning: into the heads of the rods, and from one to the next.
    const bolts = S.mesh();
    const strike = (a, b, w, when, crooked = 0.09) => {
      const n = 14;
      const long = Math.hypot(...a.map((v, i) => b[i] - v));
      const path = Array.from({ length: n + 1 }, (_, i) => a.map((v, k) => v + ((b[k] - v) * i) / n + (i && i < n ? roll.range(-1, 1) * long * crooked * 0.6 : 0)));
      for (const [dx, dz] of [[1, 0], [0, 1]]) for (let i = 0; i < n; i++) {
        const [p, q] = [path[i], path[i + 1]];
        bolts.quad(...[[p, -1], [p, 1], [q, 1], [q, -1]].map(([o, s]) => bolts.vert(o[0] + dx * s * w, o[1] + (Math.abs(b[1] - a[1]) < long * 0.5 ? s * w * 0.7 : 0), o[2] + dz * s * w, 0, 0, 1, s * 0.5 + 0.5, i / n, [when, 0, 0])));
      }
      return path;
    };
    rods.forEach(([x, y, z, k], i) => {
      const head = [x, y + 560 * k, z];
      for (let j = 0; j < 2; j++) {
        const when = roll();
        const path = strike([x + roll.range(-260, 260), head[1] + roll.range(500, 900), z + roll.range(-260, 260)], head, 3.6, when);
        const from = path[roll.int(4, 9)];
        strike(from, [from[0] + roll.range(-240, 240), from[1] - roll.range(60, 220), from[2] + roll.range(-240, 240)], 1.6, when);
      }
      const next = rods.map((q, m) => [Math.hypot(q[0] - x, q[2] - z), m]).sort((a, b) => a[0] - b[0])[1];
      if (next && next[0] < 900 && next[1] > i) {
        const [a, b] = [[x, y + 478 * k, z], [rods[next[1]][0], rods[next[1]][1] + 478 * rods[next[1]][3], rods[next[1]][2]]];
        if (Array.from({ length: 12 }, (_, q) => clear(...a.map((v, m) => v + ((b[m] - v) * q) / 11))).every((v) => v > 90)) strike(a, b, 2, roll(), 0.05);
      }
    });
    lit(bolts, keep(paint.light('bolt', '#c9a8ff', { vertexColors: true }))).userData.open = true;

    // Collectors: ships like seeds, with sails of wire, moored high over the road.
    const ship = (() => {
      const m = S.mesh();
      const ring = (z, r, squash = 0.8) => Array.from({ length: 12 }, (_, i) => [Math.sin((i / 12) * 6.283) * r, Math.cos((i / 12) * 6.283) * r * squash, z]);
      m.add(wearing(S.loft([[-60, 2], [-48, 9], [-24, 17], [6, 20], [34, 15], [54, 6], [62, 1.4]].map(([z, r]) => ring(z, r)), { colour: steel }).crease(18), STUFF.metal));
      m.add(wearing(S.loft([[-34, 5], [-26, 7], [22, 7], [32, 4]].map(([z, r]) => ring(z, r, 0.55)), { colour: steelB }).crease(20), STUFF.windows), { at: [0, -17, 0] });
      for (const s of [-1, 1]) {
        m.add(wearing(S.foil([{ from: [s * 15, 2, 26], to: [s * 15, 2, -22], thick: 1.6 }, { from: [s * 52, 16, 6], to: [s * 52, 16, -26], thick: 0.8 }, { from: [s * 80, 34, -20], to: [s * 80, 34, -34], thick: 0.4 }], { colour: steelB }), STUFF.metal));
        for (let i = 0; i < 4; i++) m.add(M.beam([s * (24 + i * 14), 6 + i * 6, 18 - i * 9], [s * (24 + i * 14), 5.4 + i * 6, -20 - i * 3], 0.5, i % 2 ? rail : railB, STUFF.light));
        m.add(wearing(S.lathe([[2, 0], [5, 3], [5, 16], [3.4, 20]], { sides: 12, colour: steelB }).crease(25), STUFF.metal), { at: [s * 25, -4, -28], rot: [-Math.PI / 2, 0, 0] });
        m.add(wearing(S.cylinder(3.3, 3.3, 0.4, { sides: 12, colour: lampB }), STUFF.light), { at: [s * 25, -4, -48.2], rot: [Math.PI / 2, 0, 0] });
      }
      m.add(wearing(S.foil([{ from: [0, 14, -30], to: [0, 10, -56], thick: 1.4 }, { from: [0, 40, -50], to: [0, 40, -64], thick: 0.5 }], { colour: steel }), STUFF.metal));
      m.add(M.beam([0, 14.6, 44], [0, 17.4, 0], 0.5, lamp, STUFF.light));
      return m;
    })();
    const ships = [];
    for (let i = 0; i < 1200 && ships.length < 15; i++) {
      const p = track.spot(roll.range(0, track.length), roll.range(-330, 330), 0);
      const c = [p[0], p[1] + roll.range(60, 280), p[2]];
      const k = roll.range(0.9, 2.1);
      if (clear(...c) < 85 * k + 34 || ships.some((q) => Math.hypot(...q.at.map((v, j) => v - c[j])) < 300) || rods.some((q) => Math.hypot(q[0] - c[0], q[2] - c[2]) < 120 * k)) continue;
      ships.push({ at: c, k });
    }
    many(ship, ships.map(({ at, k }) => stand(at, k, [roll.range(-0.06, 0.06), roll.range(0, 6), 0])), solid);

    // Kites on long wires close to the road: something near, for speed.
    const kite = S.mesh();
    kite.add(M.beam([0, 0, 0], [3, -95, 6], 0.24, steelB));
    kite.add(wearing(S.foil([{ from: [-9, 0, 2], to: [-9, -0.6, -2], thick: 0.2 }, { from: [0, 3, 5], to: [0, 1.6, -4], thick: 0.7 }, { from: [9, 0, 2], to: [9, -0.6, -2], thick: 0.2 }], { colour: steel }), STUFF.metal));
    kite.add(M.beam([-8.6, 0.3, 2.2], [0, 3.3, 5.2], 0.22, railB, STUFF.light)).add(M.beam([0, 3.3, 5.2], [8.6, 0.3, 2.2], 0.22, rail, STUFF.light));
    kite.add(wearing(S.ico(0.9, { detail: 1, colour: lamp }), STUFF.light), { at: [0, -0.6, 0] });
    const kites = [];
    for (let i = 0; i < 900 && kites.length < 80; i++) {
      const p = track.spot(roll.range(0, track.length), 0, 0);
      const [a, r] = [roll.range(0, 6.28), roll.range(36, 120)];
      const c = [p[0] + Math.cos(a) * r, p[1] + roll.range(8, 60), p[2] + Math.sin(a) * r];
      if ([0, 24, 48, 72, 96].some((y) => clear(c[0] + y * 0.03, c[1] - y, c[2] + y * 0.06) < 32)) continue;
      kites.push(stand(c, 1, [0, roll.range(0, 6), 0]));
    }
    many(kite, kites, solid);

    // Coils: runs where the road goes through the windings of a machine.
    const turns = [];
    for (const [s, long] of runs({ unit: 24, most: 170, bend: 0.003, rest: [900, 1500] })) for (let q = 0; q <= long; q += 12) turns.push(onRoad(s + q, 0, 0, 1, 0));
    const coil = S.mesh();
    const hoop = (r, z) => Array.from({ length: 17 }, (_, i) => [Math.cos(-0.35 + (i / 16) * 3.84) * r, Math.sin(-0.35 + (i / 16) * 3.84) * r * 0.92 + 5, z + (i / 16 - 0.5) * 12]);
    coil.add(wearing(S.tube(hoop(26, 0), 0.8, { sides: 4, colour: '#6a4a2e' }), STUFF.metal));
    coil.add(wearing(S.tube(hoop(25.1, 0), 0.16, { sides: 3, colour: rail }), STUFF.light));
    many(coil, turns, solid);
    traffic(Array.from({ length: 7 }, () => ({ at: [roll.range(x0, x1), low + roll.range(420, 700), roll.range(z0, z1)], long: roll.range(3000, 5200), turn: roll.range(0, 3.1), tight: roll.range(0.35, 0.7), red: roll.chance(0.5) ? 0.9 : 0 })), '#cdbcff');
  }

  FS.PLACES.thunderhead = { theme, sky, post, gate, build };
})();
