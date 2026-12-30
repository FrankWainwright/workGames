// Hobnail: what stands about on the planet. Trees of 200 m, spires, bergs, boulders, crystals and marker poles, in herds: one shape
// drawn many times, whole near by and simple far away. The shapes are built here with the library's mesh builder (shapes.js).
//
//   const country = Hobnail.makeCountry(look, { more: 1 });   look.scene.add(country.all);
//   country.follow(eye);                 each frame: which herds are near, and the small stuff round the feet
//   country.solid(x, z, y, r)            is there a trunk or a rock here? gives [nx, nz, how deep] or null
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE, { sin, cos, PI, hypot, floor, max, min, abs, sqrt } = Math, TAU = PI * 2;

  // ------------------------------------------------------------------ shapes. A tree is 1 high; everything else 1 across
  function shapes() {
    const S = WorkGames.library.shapes, R = WorkGames.library.rng, mixc = WorkGames.library.colour.mix, join = (list) => S.join(...list);
    /** A cloud of leaves: domed above, nearly flat below. */
    const crown = (r, high, seed, detail, top, low) => {
      const m = S.ico(1, { detail }), d = R(seed), a = [d() * 9, d() * 9, d() * 9];
      const p = m.pos; for (let i = 0; i < p.length; i += 3) { let x = p[i], y = p[i + 1] - 1, z = p[i + 2]; const k = 1 + 0.2 * sin(x * 3.1 + a[0]) * cos(z * 2.7 + a[1]) + 0.13 * sin(y * 5 + x * 4 + a[2]); x *= k; z *= k; y = y > 0 ? y * k : y * 0.3; p[i] = x * r; p[i + 1] = y * high; p[i + 2] = z * r; }
      return m.flat().paint((x, y, z, nx, ny) => (ny > 0.55 ? top : ny > 0.05 ? mixc(top, low, 0.55) : low));
    };
    /** cast: only what its shadow needs, the same tree with fewer corners; they lie on the same leaves, so it stays inside itself. */
    function tree(seed, near, cast) {
      const d = R('tree' + seed), out = [], lean = [d.range(-0.05, 0.05), d.range(-0.05, 0.05)], bend = d.range(0, 6), at = (k) => [lean[0] * k + 0.018 * sin(k * 5 + bend), k * 0.86, lean[1] * k + 0.018 * cos(k * 4 + bend)], n = near ? 9 : 3;
      const bark = '#5b5148', dark = '#443c38', leafs = [['#6d8063', '#3f5247'], ['#7c8560', '#48533f'], ['#5f7a70', '#374b49']][seed % 3];
      const path = Array.from({ length: n + 1 }, (_, i) => at(i / n)), fat = (t) => 0.034 * (1 - t * 0.72) + 0.03 * Math.pow(1 - min(t * 5, 1), 2);
      out.push(S.tube(path, fat, { sides: cast ? 7 : near ? 11 : 5, caps: false, colour: bark }));
      if (near) for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + d.range(-0.3, 0.3), r = d.range(0.09, 0.15); out.push(S.tube([[cos(a) * 0.02, 0.085, sin(a) * 0.02], [cos(a) * 0.052, 0.035, sin(a) * 0.052], [cos(a + 0.2) * r * 0.75, 0.007, sin(a + 0.2) * r * 0.75], [cos(a + 0.35) * r, -0.01, sin(a + 0.35) * r]], (t) => 0.019 * (1 - t * 0.7), { sides: cast ? 3 : 6, caps: false, colour: dark })); }
      const arms = near ? 8 : 5; for (let i = 0; i < arms; i++) {
        const k = 0.5 + 0.46 * (i / (arms - 1)), a = i * 2.4 + d.range(-0.4, 0.4), long = (0.24 - 0.1 * (i / arms)) * d.range(0.8, 1.15), p = at(k), q = [p[0] + cos(a) * long, p[1] + 0.05 + 0.05 * d(), p[2] + sin(a) * long];
        if (near) out.push(S.tube([p, [p[0] + cos(a) * long * 0.45, p[1] + 0.008, p[2] + sin(a) * long * 0.45], q], (t) => 0.0125 * (1 - t * 0.55), { sides: cast ? 3 : 6, caps: false, colour: bark }));
        out.push(crown((0.125 - 0.03 * (i / arms)) * d.range(0.85, 1.2) * (near ? 1 : 1.12), 0.058, seed * 50 + i, cast ? 1 : near ? 2 : 0, ...leafs).transform({ at: [q[0], q[1] - 0.004, q[2]] }));
        if (near && !cast && i < 5) for (let j = 0; j < 2; j++) { const b = d() * TAU, r = 0.07 * d(), y = q[1] - 0.004; out.push(S.tube([[q[0] + cos(b) * r, y, q[2] + sin(b) * r], [q[0] + cos(b) * r + 0.004, y - d.range(0.05, 0.16), q[2] + sin(b) * r]], 0.0011, { sides: 3, caps: false, colour: leafs[1] })); }
      }
      const p = at(1); out.push(crown(0.12 * (near ? 1 : 1.1), 0.1, seed * 50 + 40, cast ? 1 : near ? 2 : 0, ...leafs).transform({ at: [p[0], p[1] - 0.01, p[2]] }));
      return join(out);
    }
    /** A needle of canyon rock: a stack of slabs, hard ones that stick out and soft ones that the wind has eaten. */
    function spire(seed, near) {
      const d = R('spire' + seed), out = [], n = near ? 13 : 6; let y = -0.08, r = 0.2; const cols = ['#7a5544', '#8e6a50', '#5f4036', '#9a7858'];
      const rings = [], tint = []; for (let i = 0; i <= n; i++) { const k = i / n, w = (0.2 - 0.11 * k) * (i % 2 ? 1.12 : 0.88) * d.range(0.88, 1.12) * (i === n ? 0.7 : 1), sides = near ? 10 : 6, ox = 0.03 * sin(k * 5 + seed), oz = 0.03 * cos(k * 4 + seed); rings.push(Array.from({ length: sides }, (_, j) => { const a = -(j / sides) * TAU, q = w * (1 + 0.16 * sin(j * 2.3 + seed + (i >> 2))); return [ox + cos(a) * q, y + k * 1.08 + 0.012 * sin(j * 3 + i), oz + sin(a) * q]; })); }
      out.push(S.loft(rings, { closed: true, caps: true, flat: true, colour: cols[1] }));
      if (near) for (let i = 0; i < 7; i++) { const a = d() * TAU, q = 0.2 + d() * 0.16; out.push(S.rock(0.03 + d() * 0.05, { seed: seed * 9 + i, detail: 1, colour: cols[2] }).transform({ at: [cos(a) * q, -0.02, sin(a) * q] })); }
      return join(out).paint((x, yy, z, nx, ny) => (ny > 0.7 ? '#a98d6b' : cols[abs(floor(yy * 17 + seed)) % 4]));
    }
    function berg(seed, near) {
      const d = R('berg' + seed), out = [], n = near ? 6 : 3;
      for (let i = 0; i < n; i++) { const a = d() * TAU, q = i ? d.range(0.1, 0.4) : 0, h = (i ? d.range(0.2, 0.55) : 0.95), w = (i ? d.range(0.1, 0.2) : 0.24), t = d.range(0.2, 0.6), m = S.box([w * 2, h, w * d.range(1, 1.8)], { colour: '#8fa5ad' }), p = m.pos; for (let k = 0; k < p.length; k += 3) if (p[k + 1] > h * 0.5) { p[k] = p[k] * 0.5 + w * t; p[k + 1] *= 1 - 0.35 * (p[k] / w); p[k + 2] *= 0.6; } out.push(m.flat().transform({ at: [cos(a) * q, -0.06, sin(a) * q], rot: [d.range(-0.2, 0.2), d() * TAU, d.range(-0.25, 0.25)] })); }
      return join(out).paint((x, y, z, nx, ny) => (ny > 0.35 ? '#c3ced3' : y < 0.12 ? '#6d8792' : '#8fa5ad'));
    }
    const boulder = (seed, near) => S.rock(0.5, { seed: 'b' + seed, detail: near ? 2 : 1, rough: 0.34, squash: [0.8, 0.62, 0.95][seed % 3] }).flat().transform({ at: [0, -0.1, 0] }).paint((x, y, z, nx, ny) => (ny > 0.62 ? '#8b8b8c' : ny > 0 ? '#727277' : '#55555c'));
    function crystal(seed, near) {
      const d = R('c' + seed), out = [], n = near ? 8 : 4;
      for (let i = 0; i < n; i++) { const a = i ? d() * TAU : 0, l = i ? d.range(0.25, 0.8) : 0.15, h = i ? d.range(0.35, 0.75) : 1, r = h * d.range(0.09, 0.14), way = [cos(a) * l, 1, sin(a) * l], w = hypot(...way), o = i ? 0.16 : 0, b = [cos(a) * o, -0.06, sin(a) * o], t = (k) => b.map((v, j) => v + (way[j] / w) * h * k); out.push(S.tube([t(0), t(0.78), t(1)], (q) => (q > 0.9 ? 0.004 : q > 0.4 ? r : r * 0.82), { sides: 6, caps: true, colour: i % 3 ? '#b0628f' : '#c98bb0' }).flat()); }
      return join(out);
    }
    const pole = (seed, near) => join([S.cylinder(0.05, 0.035, 3.4, { sides: near ? 6 : 3, colour: '#5a5a60' }), S.box([0.34, 0.16, 0.34], { colour: '#3c3c42' }).transform({ at: [0, 3.36, 0] }), S.box([0.5, 0.42, 0.04], { colour: '#a8632f' }).transform({ at: [0.27, 2.6, 0] }), ...(near ? [S.box([0.5, 0.1, 0.5], { colour: '#3c3c42' })] : [])]);
    const stump = (seed, near) => { const d = R('stump' + seed), out = [S.tube([[0, -0.02, 0], [0, 0.012, 0], [0, 0.03, 0]], (t) => 0.055 - 0.02 * t, { sides: near ? 12 : 6, caps: true, colour: '#5b5148' })]; if (near) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + d.range(-0.3, 0.3), r = d.range(0.08, 0.13); out.push(S.tube([[cos(a) * 0.035, 0.012, sin(a) * 0.035], [cos(a) * r * 0.7, 0.004, sin(a) * r * 0.7], [cos(a + 0.2) * r, -0.01, sin(a + 0.2) * r]], (t) => 0.013 * (1 - t * 0.6), { sides: 6, caps: false, colour: '#443c38' })); } return join(out).paint((x, y, z, nx, ny, nz) => (ny > 0.9 && y > 0.025 ? '#a98a5f' : y < 0 ? '#443c38' : '#5b5148')); };
    /** The cable, the arms that hold it off the trees, and the bands round the trunks. Built round a middle, in tens of metres. */
    function ropeway(mid, near) {
      const rope = H.rope(), out = [], g = (p) => [(p[0] - mid[0]) / 10, (p[1] - mid[1]) / 10, (p[2] - mid[2]) / 10], way = rope.way.filter((_, i) => near || i % 2 === 0).map(g);
      for (let i = 0; i < way.length; i += 40) out.push(S.tube([...way.slice(i, i + 41), ...(i + 40 >= way.length ? [way[0]] : [])], near ? 0.03 : 0.05, { sides: near ? 6 : 3, caps: false, colour: '#3a3c42' }));
      for (const m of rope.masts) {
        const at = (r, y, s = 0) => g([m.x + m.inn[0] * r - m.inn[2] * s, m.at[1] + y, m.z + m.inn[2] * r + m.inn[0] * s]), far = hypot(m.at[0] - m.x, m.at[2] - m.z), k = (m.at[1] - m.y) / (175 * m.size * 0.86), fat = 175 * m.size * (0.034 * (1 - k * 0.72)) + 0.4, dir = (a, b, w, h, colour) => { const p = [[-w, -h], [w, -h], [w, h], [-w, h]], ring = (q) => p.map(([s, y]) => at(q[0], q[1] + y, s)); out.push(S.loft([ring(a), ring(b)], { closed: true, caps: true, flat: true, colour })); };
        // a bent arm over the cable, so that the tram goes by underneath, with a strut and a shoe
        dir([fat * 0.4, 9.5], [far * 0.55, 9.2], 0.75, 1.1, '#8a5533'); dir([far * 0.55, 9.2], [far + 0.3, 5.6], 0.7, 0.9, '#8a5533'); dir([far + 0.1, 6.2], [far + 0.9, 3.2], 0.55, 0.7, '#8a5533'); dir([far + 0.8, 3.6], [far + 0.1, 0.2], 0.4, 0.5, '#3a3c42'); if (!near) continue;
        dir([fat * 0.4, -3], [far * 0.52, 8.6], 0.45, 0.6, '#3a3c42');
        for (const y of [9.5, -3]) out.push(S.tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return g([m.x + cos(a) * fat, m.at[1] + y, m.z + sin(a) * fat]); }), 0.075, { sides: 6, caps: false, colour: '#3a3c42' }));
        out.push(S.tube(Array.from({ length: 13 }, (_, i) => { const q = nearest(rope, m.at, (i - 6) * 3.4); return g([q.x, q.y + 0.12, q.z]); }), 0.052, { sides: 6, caps: true, colour: '#8c6a34' })); // the saddle the wheels roll over
        for (const s of [1, -1]) out.push(S.tube([at(far * 0.55, 10.2), at(fat * 0.9, 24, s * 2)], 0.018, { sides: 4, caps: false, colour: '#3a3c42' }));
      }
      return join(out);
    }
    const nearest = (rope, p, on) => { let b = 0, d = 1e9; for (const v of rope.way) { const l = hypot(v[0] - p[0], v[2] - p[2]); if (l < d) { d = l; b = v[3]; } } for (let i = -8; i <= 8; i++) { const q = rope.at(b + i), l = hypot(q.x - p[0], q.z - p[2]); if (l < d) { d = l; b += i; i = -9; } } return rope.at(b + on); };
    // underfoot
    const chip = (seed) => S.rock(0.5, { seed: 'p' + seed, detail: 0, rough: 0.3, squash: 0.6 }).flat().paint((x, y, z, nx, ny) => (ny > 0.5 ? '#9a9a9c' : '#6b6b72'));
    const fern = (seed) => { const d = R('f' + seed), out = []; for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + d.range(-0.3, 0.3), l = d.range(0.6, 1), m = S.mesh(), c = WorkGames.library.colour.rgb(i % 2 ? '#64785a' : '#4c5f49').map((v) => v / 255), x = cos(a), z = sin(a), w = 0.11; const v = (r, y, s) => m.vert(x * r - z * s, y, z * r + x * s, 0, 1, 0, 0, 0, i % 2 ? '#64785a' : '#4c5f49'); const p = [v(0.04, 0, 0.02), v(0.04, 0, -0.02), v(l * 0.5, 0.42, w), v(l * 0.5, 0.42, -w), v(l, 0.26, 0)]; m.quad(p[0], p[2], p[3], p[1]); m.tri(p[2], p[4], p[3]); void c; out.push(m); } return join(out); };
        const tuft = (seed) => { const d = R('g' + seed), out = []; for (let i = 0; i < 9; i++) { const a = d() * TAU, l = d.range(0.35, 0.8), q = d() * 0.16, m = S.mesh(), c = d() < 0.75 ? ['#8b8152', '#9d9160'][i % 2] : '#6d5563', v = (x, y, z) => m.vert(x, y, z, 0, 1, 0, 0, 0, c); v(cos(a) * q - sin(a) * 0.05, 0, sin(a) * q + cos(a) * 0.05); v(cos(a) * q + sin(a) * 0.05, 0, sin(a) * q - cos(a) * 0.05); v(cos(a) * (q + l * 0.5), l, sin(a) * (q + l * 0.5)); m.tri(0, 1, 2); out.push(m); } return join(out); };
    /** A stone that somebody set on end, long ago. */
    const stone = (seed, near) => S.loft(Array.from({ length: near ? 6 : 3 }, (_, i, n = near ? 5 : 2) => { const d = R('s' + seed + i), k = i / n, w = 0.62 * (1 - 0.35 * k * k) * d.range(0.9, 1.08); return Array.from({ length: 7 }, (_, j) => { const a = (j / 7) * TAU; return [cos(a) * w * 0.8 + k * 0.2, k * 3.4 * (i === n ? 1 + 0.05 * cos(a) : 1), sin(a) * w * 0.45]; }); }), { closed: true, caps: true, flat: true, colour: '#74757a' }).paint((x, y, z, nx, ny) => (ny > 0.5 ? '#8d8f86' : y < 0.5 ? '#5e6152' : '#74757a'));
    return { tree, spire, berg, boulder, crystal, pole, chip, fern, stump, ropeway, tuft, stone };
  }

  const VERT = `in vec3 position; in vec3 aNor, aCol; in vec4 aAt; in vec2 aHow; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform float uSize, uSway; out vec3 vPos, vNor, vCol; flat out float vWho; flat out float vBig;
    void main() { float c = cos(aHow.x), s = sin(aHow.x), k = aAt.w * uSize; mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); vec3 p = R * position * k + aAt.xyz; float w = uSway * position.y * position.y * k; p.xz += w * vec2(sin(uTime * 0.35 + aAt.x * 0.01), cos(uTime * 0.29 + aAt.z * 0.01));
      vPos = p; vNor = R * aNor; vCol = aCol; vWho = aHow.y; vBig = k; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0); }`;
  const FRAG = `in vec3 vPos, vNor, vCol; flat in float vWho; flat in float vBig; uniform vec4 uCap; uniform float uGlows;
    void main() {
      vec3 n = normalize(vNor), p = vPos; if (!gl_FrontFacing) n = -n; float L = length(uEye - p), px = L * uPix, fine = noise(p * 1.3), broad = noise(p * (3.0 / max(vBig * 0.12, 1.0)));
      vec3 c = vCol * (1.0 + (fract(vWho * 7.31) - 0.5) * 0.16 + (broad - 0.5) * 0.16); c = mix(c, uCap.rgb, uCap.a * smoothstep(0.55, 0.8, n.y + (fine - 0.5) * 0.2));
      float s = shadow(p, n), l = dot(n, uL) * 0.8 + 0.2, g = noise(vec3(p.x * 2.0 + p.z, p.y * 0.8, 1.0)), t = min(l, s * 1.5 - 0.32) + (broad - 0.5) * 0.3; vec4 lm = lamps(p, n); float pool = smoothstep(0.1, 0.16, lm.a); t += pool * 0.3;
      vec3 o = pen(c, t, mix(0.5, g, 1.0 - smoothstep(0.05, 0.5, px))); if (pool > 0.0) o = mix(o, o * 0.7 + lm.rgb / max(lm.a, 0.001) * 0.42, pool * 0.45);
      float edge = 1.0 - max(dot(normalize(uEye - p), n), 0.0); vec3 glow = c * uGlows * (0.35 + edge * 0.8);
      put(o + glow * 0.5, glow * 0.5, p, n, floor(mod(vWho * 61.0, 250.0)) + 2.0, clamp(1.05 - px / vBig * 30.0, 0.0, 0.75));
    }`;

  H.ROCK = FRAG;
  H.makeCountry = (look, { more = 1 } = {}) => {
    const all = new THREE.Group(), P = H.shaders, SH = shapes(), Land = H.Land, V = P.LIB + VERT, F = P.LIB + P.SHADOW + P.LAMP + P.OUT + P.PEN + FRAG, herds = [], solids = new Map();
    const row = (m) => { const f = (a) => new THREE.BufferAttribute(new Float32Array(a), 3); return { position: f(m.pos), aNor: f(m.nor), aCol: f(m.col), index: new THREE.BufferAttribute(m.pos.length / 3 < 65536 ? new Uint16Array(m.idx) : new Uint32Array(m.idx), 1), r: Math.sqrt(m.pos.reduce((a, _, i) => (i % 3 ? a : max(a, m.pos[i] ** 2 + m.pos[i + 1] ** 2 + m.pos[i + 2] ** 2)), 0)), seen: m.seen }; };
    /** Two shapes in one: what is seen, and after it what its shadow is made of; from the middle distance on that is what is seen, too. */
    const both = (seen, cast) => { const n = seen.pos.length / 3, on = (k) => [...seen[k], ...cast[k]]; return { pos: on('pos'), nor: on('nor'), col: on('col'), idx: [...seen.idx, ...Array.from(cast.idx, (i) => i + n)], seen: seen.idx.length }; };
    function herd(rows, { make, kinds = 3, size = 1, tile = 700, whole = 700, gone = 20000, sway = 0, cap = [0, 0, 0, 0], glow = 0, casts = 15, solid = 0, tall = 1, lean = false }) {
      const un = { uSize: { value: size }, uSway: { value: sway }, uCap: { value: new THREE.Vector4(...cap) }, uGlows: { value: glow } }, main = look.own(V, F, un, { side: THREE.DoubleSide }), depth = look.own(V, 'precision highp float; out vec4 o; void main() { o = vec4(1.0); }', un, { side: THREE.DoubleSide });
      const near = [], far = []; for (let k = 0; k < kinds; k++) { near.push(row(lean ? both(make(k, true), make(k, true, true)) : make(k, true))); far.push(row(make(k, false))); }
      const lots = new Map(); rows.forEach((r, i) => { const id = [r[5], floor(r[0] / tile), floor(r[2] / tile)].join(); if (!lots.has(id)) lots.set(id, []); lots.get(id).push([...r, i]); });
      const mesh = (s, at, how, n, ball) => { const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'aNor', 'aCol']) g.setAttribute(k, s[k]); g.setIndex(s.index); g.setAttribute('aAt', at); g.setAttribute('aHow', how); g.instanceCount = n; g.boundingSphere = ball; const m = new THREE.Mesh(g, main); m.userData = { main, depth, tall: 1e9, always: true, casts }; m.matrixAutoUpdate = false; m.parent = all; look.spare.push(m); if (s.seen) m.onBeforeRender = (r_, sc, cam) => (cam.isOrthographicCamera || m.userData.plain ? g.setDrawRange(s.seen, Infinity) : g.setDrawRange(0, s.seen)); return m; };
      for (const [, L] of lots) {
        const n = L.length, at = new Float32Array(n * 4), how = new Float32Array(n * 2), mid = [0, 0, 0]; L.forEach((r, i) => { at.set([r[0], r[1], r[2], r[3]], i * 4); how.set([r[4], ((r[6] * 0.618) % 1) + 0.001], i * 2); for (let c = 0; c < 3; c++) mid[c] += r[c] / n; });
        let R = 0; for (const r of L) R = max(R, hypot(r[0] - mid[0], r[1] - mid[1], r[2] - mid[2]) + r[3] * size * near[L[0][5]].r); const ball = new THREE.Sphere(new THREE.Vector3(...mid), R), A = new THREE.InstancedBufferAttribute(at, 4), B = new THREE.InstancedBufferAttribute(how, 2), k = L[0][5];
        herds.push({ near: mesh(near[k], A, B, n, ball), far: mesh(far[k], A, B, n, ball), ball, whole, gone });
      }
      if (solid) for (const r of rows) { const rr = r[3] * size * solid, id = floor(r[0] / 60) + ',' + floor(r[2] / 60); if (rr < 0.4) continue; const q = [r[0], r[1], r[2], rr, r[3] * size * tall]; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const id2 = (floor(r[0] / 60) + a) + ',' + (floor(r[2] / 60) + b); void id; if (!solids.has(id2)) solids.set(id2, []); solids.get(id2).push(q); } }
    }
    const some = (list, k) => (more >= 1 ? list : list.filter((_, i) => (i * 0.618) % 1 < more * k));
    herd(Land.scatter('trees'), { make: SH.tree, lean: true, size: 175, tile: 350, whole: 620, sway: 0.004, solid: 0.05, tall: 0.9 });
    herd(Land.scatter('stumps'), { make: SH.stump, size: 175, whole: 500, gone: 5000, solid: 0.045, tall: 0.03 });
    { const m = [0, 0, 0]; for (const t of H.rope().masts) for (let i = 0; i < 3; i++) m[i] += t.at[i] / H.rope().masts.length; herd([[...m, 1, 0, 0]], { make: (_, near) => SH.ropeway(m, near), kinds: 1, size: 10, tile: 1e5, whole: 700, casts: 7 }); for (const t of H.rope().masts) look.lamps.push({ at: new THREE.Vector3(t.at[0], t.at[1] + 4, t.at[2]), r: 26, colour: new THREE.Vector3(1, 0.72, 0.42), on: true }); all.add(look.halos(H.rope().masts.map((t) => [t.at[0] + t.inn[0] * 1.1, t.at[1] + 3.2, t.at[2] + t.inn[2] * 1.1, 0.5]), '#ffb060')); }
    herd(some(Land.scatter('saplings'), 1), { make: SH.tree, lean: true, size: 175, tile: 500, whole: 110, gone: 2600, sway: 0.01, casts: 7, solid: 0.03, tall: 0.9 });
    herd(Land.scatter('spires'), { make: SH.spire, kinds: 2, size: 150, tile: 1400, whole: 900, solid: 0.15, tall: 1 });
    herd(Land.scatter('bergs'), { make: SH.berg, kinds: 1, size: 60, tile: 1600, whole: 700, solid: 0.24, tall: 0.8 });
    const rocks = some(Land.scatter('rocks'), 1), at = (k, a) => rocks.filter((r) => { const w = Land.mix(r[0], r[2]); return w.indexOf(max(...w)) === k && a; });
    [[0, [0.8, 0.82, 0.85, 0.9]], [1, [0.72, 0.77, 0.8, 0.8]], [2, [0.6, 0.45, 0.34, 0.95]], [3, [0.36, 0.41, 0.28, 0.85]], [4, [0.46, 0.45, 0.3, 0.8]], [5, [0.2, 0.19, 0.2, 0.9]], [6, [0.42, 0.24, 0.4, 0.8]]].forEach(([k, cap]) => { const L = at(k, true); if (L.length) herd(L, { make: SH.boulder, size: k === 2 ? 3.4 : 2.6, tile: 800, whole: 130, gone: 3200, cap, casts: 7, solid: 0.42, tall: 0.5 }); });
    herd(Land.scatter('stones'), { make: SH.stone, kinds: 2, size: 1.5, tile: 600, whole: 170, gone: 3000, casts: 7, solid: 0.36, tall: 3.2 });
    herd(Land.scatter('crystals'), { make: SH.crystal, kinds: 2, size: 4.4, tile: 600, whole: 160, gone: 3500, glow: 0.5, casts: 7, solid: 0.12, tall: 0.9 });
    // ------------------------------------------------------------ marked ways: from the camp to each country, a lamp every 55 m
    // the biggest crystals light what is round them
    Land.scatter('crystals').slice().sort((a, b) => b[3] - a[3]).slice(0, 46).forEach((r) => look.lamps.push({ at: new THREE.Vector3(r[0], r[1] + r[3] * 2.2, r[2]), r: 9 + r[3] * 5, colour: new THREE.Vector3(1.0, 0.42, 0.78), on: true }));
    const poles = []; for (const w of Land.ways) for (let u = 30, k = 0; u < w.L; u += 58, k++) { const p = w.at(u), side = (w.id === 'haul' ? 9.5 : 7.5) * (k % 2 ? 1 : -1), x = p.x + cos(p.yaw) * side, z = p.z - sin(p.yaw) * side; if (Land.town(x, z, -30)) continue; poles.push([x, Land.at(x, z) - 0.05, z, 1, p.yaw, 0]); }
    // over the ice there is no road, only the lamps: from Thaw to where the Lamplighters walk
    { const a = H.PLACES.town('thaw'); for (let i = 0; i < 26; i++) { const x = a.x + 130 + i * 52, z = a.z - 60 - 210 * sin(i * 0.16); poles.push([x, Land.at(x, z) - 0.05, z, 1, 1.4, 0]); } }
    herd(poles, { make: SH.pole, kinds: 1, size: 1, tile: 700, whole: 60, gone: 900, casts: 3 });
    all.add(look.halos(poles.map((p) => [p[0], p[1] + 3.42, p[2], 0.1]), '#ffc27a'));

    // ------------------------------------------------------------ underfoot: chips and ferns on a grid that goes with whoever walks
    const G = 2.1, N = 34, small = [['chip', 3, 0.16, 0.95], ['fern', 2, 0.55, 0.9], ['tuft', 2, 0.6, 0.9]].map(([what, kinds, size]) => {
      const un = { uSize: { value: 1 }, uSway: { value: what === 'chip' ? 0 : 0.03 }, uCap: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlows: { value: 0 } }, main = look.own(V, F, un, { side: THREE.DoubleSide }), depth = look.own(V, 'precision highp float; out vec4 o; void main() { o = vec4(1.0); }', un, { side: THREE.DoubleSide }), s = row(SH[what](1)), g = new THREE.InstancedBufferGeometry(); void kinds;
      for (const k of ['position', 'aNor', 'aCol']) g.setAttribute(k, s[k]); g.setIndex(s.index); const A = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 2), 2); g.setAttribute('aAt', A); g.setAttribute('aHow', B); g.instanceCount = 0;
      const m = new THREE.Mesh(g, main); m.frustumCulled = false; m.matrixAutoUpdate = false; m.userData = { main, depth, tall: 1e9, always: true, casts: 1 }; all.add(m); return { m, g, A, B, what, size };
    });
    let ci = 1e9, cj = 1e9; const dice = (i, j, k) => { let s = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) >>> 0; s = Math.imul(s ^ (s >>> 13), 1274126177) >>> 0; return ((s ^ (s >>> 16)) >>> 0) / 4294967296; };
    function feet(x, z) {
      const i0 = floor(x / G), j0 = floor(z / G); if (i0 === ci && j0 === cj) return; ci = i0; cj = j0; for (const s of small) s.n = 0;
      for (let j = j0 - N / 2; j < j0 + N / 2; j++) for (let i = i0 - N / 2; i < i0 + N / 2; i++) {
        const a = dice(i, j, 1); if (a < 0.45) continue; const px = (i + dice(i, j, 2)) * G, pz = (j + dice(i, j, 3)) * G, w = Land.mix(px, pz), b = dice(i, j, 4), wood = w[3] > 0.5, moor = w[4] > 0.5, s = small[wood && b < 0.75 ? 1 : moor && b < 0.9 ? 2 : 0]; if (!wood && !moor && a < 0.45 + 0.3 * w[0] + 0.25 * w[1]) continue; const gh = Land.at(px, pz), r = Math.abs(Land.road(px, pz)); if (gh < 0.25 || (gh < 3 && s !== small[0]) || (s !== small[0] ? r < 7.5 : r < 4 && a < 0.8) || Land.town(px, pz, s === small[0] ? -30 : -5)) continue;
        const k = s.n++; s.A.setXYZW(k, px, gh - 0.02, pz, s.size * (0.5 + b * 1.5)); s.B.setXY(k, dice(i, j, 5) * TAU, dice(i, j, 6));
      }
      for (const s of small) { s.g.instanceCount = s.n; s.A.needsUpdate = s.B.needsUpdate = true; }
    }

    const rest = all.children.slice(); all.userData.still = true;
    return {
      all, herds,
      follow(eye, foot = null, near = 1) {
        all.children.length = 0; all.children.push(...rest); // only what is there to be seen hangs in the scene, so that nobody has to walk past the thousands that are not
        for (const h of herds) { const d = h.ball.center.distanceTo(eye) - h.ball.radius; if (d < h.gone * (0.4 + 0.6 * near)) all.children.push(d < h.whole * near ? h.near : h.far); h.near.userData.plain = d > h.whole * near * 0.25; }
        const low = foot || (eye.y - Land.at(eye.x, eye.z) < 25 ? eye : null); for (const s of small) s.m.visible = !!low; if (low) feet(low.x, low.z);
      },
      solid(x, z, y, r) { const L = solids.get(floor(x / 60) + ',' + floor(z / 60)); if (!L) return null; for (const [a, b, c, q, h] of L) { const dx = x - a, dz = z - c, d = hypot(dx, dz); if (d < q + r && y < b + h && y > b - 30) return [dx / (d || 1), dz / (d || 1), q + r - d]; } return null; },
    };
  };
})();
