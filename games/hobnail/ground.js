// Hobnail: the ground on screen. Squares of land, small near the camera and large far away, all from the same Land.at() that the
// dwarf walks on.
//
//   const ground = Hobnail.makeGround(look);   look.scene.add(ground.all);
//   ground.follow(eye, 6);                     each frame: how many milliseconds it may spend on new squares
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE, N = 48, LEAST = 128;

  const VERT = `precision highp float; precision highp int; in vec3 position; in vec4 aNor, aMix, aMore; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vPos, vNor; out vec4 vMix, vMore;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; vNor = aNor.xyz; vMix = aMix; vMore = aMore; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const FRAG = (S) => `${S}
    in vec3 vPos, vNor; in vec4 vMix, vMore; uniform sampler2D uRoads; uniform vec4 uHole, uPrints[14]; uniform float uNow;
    void main() {
      vec3 n = normalize(vNor), p = vPos; float L = length(uEye - p), px = L * uPix, near = 1.0 - smoothstep(0.03, 0.35, px), mid = 1.0 - smoothstep(0.5, 5.0, px);
      vec4 w = vMix; float hole = smoothstep(uHole.z + 50.0, uHole.z - 20.0, length(p.xz - uHole.xy)) * smoothstep(60.0, 0.0, p.y); vec4 way = textureLod(uRoads, p.xz / ${H.PLACES.SIZE}.0 + 0.5, 0.0);
      // each country has its own ground: what lies flat, and what shows where it is steep
      float broad = fbm(vec3(p.xz * 0.006, 1.0)), fine = noise(vec3(p.xz * 1.7, 2.0)), grit = noise(vec3(p.xz * 9.0, 3.0));
      // snow: long ridges the wind has made
      float rib = noise(vec3(dot(p.xz, vec2(0.05, 0.02)), dot(p.xz, vec2(-0.16, 0.42)), 1.0)); vec3 snow = mix(vec3(0.70, 0.73, 0.77), vec3(0.80, 0.81, 0.82), smoothstep(0.4, 0.46, rib + (fine - 0.5) * 0.12)); snow = mix(snow, vec3(0.42, 0.44, 0.48), smoothstep(0.86, 0.78, n.y + (fine - 0.5) * 0.1));
      // sea: ice with snow blown over it, and cracks that go down into the dark
      vec2 q = p.xz * 0.021; float cr = abs(noise(vec3(q, 5.0)) - 0.5) + abs(noise(vec3(q * 3.1, 9.0)) - 0.5) * 0.35, cw = 0.012 + px * 0.004; vec3 ice = mix(vec3(0.36, 0.43, 0.47), vec3(0.62, 0.67, 0.69), smoothstep(0.42, 0.5, broad + (fine - 0.5) * 0.12)); ice = mix(ice, vec3(0.10, 0.14, 0.17), smoothstep(cw, cw * 0.4, cr) * mid); ice = mix(ice, vec3(0.7, 0.73, 0.75), smoothstep(0.93, 0.85, n.y));
      // canyon: bands of rock, dust where it is flat
      float band = noise(vec3(p.y * 0.21 + noise(vec3(p.xz * 0.02, 3.0)) * 1.2, 1.0, 4.0)); vec3 rock = mix(vec3(0.43, 0.29, 0.22), vec3(0.58, 0.42, 0.31), step(0.5, band)); rock = mix(rock, vec3(0.33, 0.22, 0.18), step(0.74, band)); vec3 dust = mix(vec3(0.55, 0.43, 0.33), vec3(0.62, 0.50, 0.39), smoothstep(0.45, 0.52, broad + (fine - 0.5) * 0.2)); vec3 red = mix(rock, dust, smoothstep(0.8, 0.9, n.y + (fine - 0.5) * 0.08));
      // forest: moss, needles, dark earth
      vec3 moss = mix(vec3(0.27, 0.31, 0.22), vec3(0.38, 0.41, 0.28), smoothstep(0.42, 0.52, broad + (fine - 0.5) * 0.3)); moss = mix(moss, vec3(0.27, 0.23, 0.19), smoothstep(0.62, 0.7, fbm(vec3(p.xz * 0.03, 8.0)))); moss = mix(moss, vec3(0.30, 0.29, 0.28), smoothstep(0.85, 0.77, n.y));
      // the Pit
      vec3 pit = mix(vec3(0.335, 0.225, 0.325), vec3(0.42, 0.285, 0.385), smoothstep(0.42, 0.5, broad + (fine - 0.5) * 0.2)); pit = mix(pit, vec3(0.325, 0.30, 0.335), smoothstep(0.56, 0.62, fbm(vec3(p.xz * 0.008, 9.0)))); pit = mix(pit, vec3(0.42, 0.17, 0.38), hole * 0.75); pit = mix(pit, vec3(0.23, 0.12, 0.27), step(0.55, band) * smoothstep(0.9, 0.7, n.y));
      // heath: bleached grass, patches of heather, black peat in the hollows
      float tuft = noise(vec3(p.xz * 0.55, 6.0)), herb = fbm(vec3(p.xz * 0.012, 4.0)); vec3 heath = mix(vec3(0.385, 0.375, 0.27), vec3(0.495, 0.47, 0.34), smoothstep(0.40, 0.5, broad + (tuft - 0.5) * 0.35)); heath = mix(heath, vec3(0.40, 0.29, 0.36), smoothstep(0.55, 0.6, herb + (tuft - 0.5) * 0.12)); heath = mix(heath, vec3(0.38, 0.37, 0.36), smoothstep(0.86, 0.78, n.y));
      // cinder: lava that has set, ash in the hollows, and near the top cracks that are still hot
      vec3 ash = mix(vec3(0.19, 0.18, 0.19), vec3(0.30, 0.27, 0.27), smoothstep(0.45, 0.52, broad + (fine - 0.5) * 0.25)); ash = mix(ash, vec3(0.36, 0.23, 0.19), smoothstep(0.6, 0.68, fbm(vec3(p.xz * 0.017, 2.0)))); float vein = abs(noise(vec3(p.xz * 0.016, 3.0)) - 0.5) + abs(noise(vec3(p.xz * 0.06, 8.0)) - 0.5) * 0.3, hot = smoothstep(0.022 + px * 0.0015, 0.006, vein) * smoothstep(250.0, 420.0, p.y + broad * 160.0) * vMore.y;
      vec3 c = snow * w.x + ice * w.y + red * w.z + moss * w.w + heath * vMore.x + ash * vMore.y + pit * vMore.z;
      c = mix(c, vec3(0.40, 0.41, 0.44), smoothstep(170.0, 420.0, p.y) * (1.0 - w.z) * (1.0 - vMore.y) * smoothstep(0.93, 0.8, n.y)); c = mix(c, vec3(0.78, 0.79, 0.81), smoothstep(260.0, 420.0, p.y + (broad - 0.5) * 300.0) * w.x * smoothstep(0.6, 0.72, n.y)); c = mix(c, pit * mix(1.0, 0.72, smoothstep(0.0, -200.0, p.y)), hole);
      // where a wheel sinks in (Hobnail.softAt says so): drifts, bog, loose sand, mud, deep ash. One has to see it from the cab, so it has a rim
      float deep = vMore.w * (1.0 - hole);
      if (deep > 0.02) {
        float k = deep + (fine - 0.5) * 0.24 + (noise(vec3(p.xz * 0.21, 12.0)) - 0.5) * 0.3, in_ = smoothstep(0.30, 0.42, k), rim = smoothstep(0.20, 0.33, k) * (1.0 - smoothstep(0.36, 0.5, k)), wave = noise(vec3(dot(p.xz, vec2(0.62, 0.2)), dot(p.xz, vec2(-0.07, 0.22)), 6.0)), pool = smoothstep(0.66, 0.73, noise(vec3(p.xz * 0.34, 15.0)) + (deep - 0.6) * 0.25) * step(0.5, k);
        vec3 drift = mix(vec3(0.71, 0.76, 0.84), vec3(0.93, 0.94, 0.95), smoothstep(0.38, 0.5, wave)), sand = mix(vec3(0.58, 0.45, 0.31), vec3(0.76, 0.63, 0.45), smoothstep(0.38, 0.5, wave)), mud = mix(vec3(0.20, 0.155, 0.12), vec3(0.27, 0.215, 0.165), smoothstep(0.42, 0.52, wave)), dusty = mix(vec3(0.34, 0.32, 0.33), vec3(0.47, 0.45, 0.45), smoothstep(0.38, 0.5, wave)), slime = mix(vec3(0.20, 0.10, 0.21), vec3(0.29, 0.15, 0.28), smoothstep(0.42, 0.52, wave));
        vec3 bed = drift * (w.x + w.y) + sand * w.z + mud * (w.w + vMore.x) + dusty * vMore.y + slime * vMore.z; bed = mix(bed, mix(uMid, uHaze, 0.45) * vec3(0.62, 0.66, 0.70), pool * (w.w + vMore.x + 0.7 * vMore.z) * (1.0 - smoothstep(0.3, 3.0, px)) * 0.8);
        c = mix(c, bed, in_); c *= 1.0 - 0.22 * rim * (1.0 - smoothstep(1.0, 6.0, px));
      }
      // the shore: shingle and sand, dark where it is wet, and weed below
      float dry = 1.0 - hole, shore = smoothstep(3.4, 1.2, p.y + (fine - 0.5) * 1.6) * dry; c = mix(c, mix(c, mix(vec3(0.44, 0.42, 0.38), vec3(0.56, 0.53, 0.47), smoothstep(0.42, 0.5, broad + (grit - 0.5) * 0.3 * near)), 0.72 - 0.4 * w.y), shore); c *= 1.0 - 0.34 * smoothstep(0.75, 0.25, p.y) * dry; c = mix(c, vec3(0.13, 0.20, 0.20), smoothstep(-0.5, -9.0, p.y) * dry * 0.85);
      // roads: beaten ground with ruts, and paving in the towns
      float far_ = way.b * 64.0, side = (way.r * 255.0 - 128.0) * 0.5, half_ = 4.2 + way.a * 2.6, on = smoothstep(half_ + 1.3, half_ - 0.5, abs(side) + (fine - 0.5) * 2.2) * step(far_, 40.0), rut = smoothstep(0.75, 0.3, abs(abs(abs(side) - half_ * 0.5) - 0.95)) * on * (1.0 - smoothstep(0.1, 0.8, px)); vec3 dirt = mix(vec3(0.33, 0.30, 0.28), c * 0.62, 0.42); c = mix(c, dirt, on * 0.9); c = mix(c, dirt * 0.66, rut * 0.75);
      float pave = smoothstep(0.42, 0.58, way.g + (broad - 0.5) * 0.35 + (fine - 0.5) * 0.12) * smoothstep(0.9, 0.96, n.y); vec2 slab = abs(fract(p.xz / vec2(4.0, 4.0) + 0.5) - 0.5) * 4.0; float seam = smoothstep(0.05 + px * 0.6, 0.02, min(slab.x, slab.y)) * (1.0 - smoothstep(0.03, 0.2, px)), tone = hash(vec3(floor(p.xz / 4.0 + 0.5), 1.0)); c = mix(c, (mix(vec3(0.37, 0.37, 0.38), vec3(0.44, 0.43, 0.42), tone) * (1.0 - seam * 0.45)) * mix(1.0, 0.8, smoothstep(0.55, 0.62, fbm(vec3(p.xz * 0.07, 4.0)))), pave * 0.92);
      c *= 1.0 + (grit - 0.5) * 0.10 * near; float wet = uWet.x * clamp(w.w + vMore.x + 0.5 * vMore.z, 0.0, 1.0) * (1.0 - hole); c *= 1.0 - 0.3 * wet;
      float s = shadow(p, n), l = dot(n, uL) * 0.9 + 0.1, g = noise(vec3(p.x * 3.0 + p.z, p.z * 0.4, 1.0)) * near + 0.5 * (1.0 - near), t = min(l, s * 1.5 - 0.32) + (broad - 0.5) * 0.18 + (fine - 0.5) * 0.12 * near;
      t -= uAir.w * 0.25; vec4 lm = lamps(p, n); float pool = smoothstep(0.1, 0.16, lm.a + (g - 0.5) * 0.1); t += pool * 0.3;
      // where a giant has just stood: pressed flat and dark, with a rim of what it pushed aside. It fills up again in four minutes
      if (L < 2600.0 && hole < 0.5) for (int i = 0; i < 14; i++) { if (uPrints[i].z <= 0.0) break; vec2 e = p.xz - uPrints[i].xy; float l = length(e) / uPrints[i].z; if (l > 1.6) continue; float k = clamp(1.0 - (uNow - floor(uPrints[i].w)) / 240.0, 0.0, 1.0), a = atan(e.x, e.y + 1e-4), toe = abs(mod(a - fract(uPrints[i].w) * 6.28318 + 3.14159, 6.28318) - 3.14159), lob = smoothstep(0.05, 0.5, min(toe, min(abs(toe - 1.082), 3.1416 - toe))), edge = max(l, l * (0.98 + 1.6 * lob * smoothstep(0.2, 0.45, l))) + (noise(vec3(e * 0.16, 3.0)) - 0.5) * 0.12; float in_ = smoothstep(1.0, 0.95, edge), rim = smoothstep(0.96, 1.02, edge) * smoothstep(1.3, 1.05, edge + (noise(vec3(a * 6.0, l * 4.0, 1.0)) - 0.5) * 0.3), crack = smoothstep(0.035, 0.0, abs(noise(vec3(a * 3.2, l * 0.9, 2.0)) - 0.5)) * smoothstep(1.6, 1.05, l) * step(0.98, edge); c = mix(c, c * 0.5, in_ * k * 0.9); c = mix(c, c * 1.14, rim * k); c = mix(c, c * 0.45, crack * k * 0.8); t += (in_ * -0.14 + rim * dot(normalize(vec3(e.x, 0.8, e.y)), uL) * 0.16) * k; }
      vec3 o = pen(c, t, g); if (pool > 0.0) o = mix(o, o * 0.7 + lm.rgb / max(lm.a, 0.001) * 0.42, pool * 0.45);
      // puddles in the hollows, and what the wind takes along: snow, sand and ash in long snakes over the ground
      if (wet > 0.01) { float pud = smoothstep(0.40, 0.36, noise(vec3(p.xz * 0.16, 7.0)) * 0.8 + fine * 0.2) * smoothstep(0.985, 0.995, n.y) * (1.0 - smoothstep(0.3, 3.0, px)) * wet; vec3 d = normalize(p - uEye); o = mix(o, mix(uMid, uHaze, 0.6) * mix(0.62, 1.0, clamp(1.0 + d.y * 1.6, 0.0, 1.0)), pud * 0.75); if (px < 0.02) { vec2 h_ = p.xz * 4.5, cel = floor(h_); float beat = uTime * 2.2 + hash(vec3(cel, 4.0)) * 9.0, ph = fract(beat); vec2 mid_ = vec2(hash(vec3(cel, floor(beat))), hash(vec3(cel, floor(beat) + 0.5))) * 0.6 + 0.2; float drop = smoothstep(0.07, 0.02, abs(length(fract(h_) - mid_) - ph * 0.3)) * (1.0 - ph) * smoothstep(0.012, 0.004, px) * uGale.w; o = mix(o, uHaze * 1.15, drop * 0.42 * wet); } }
      float loose = (w.x + 0.75 * w.y + 0.85 * w.z + 0.7 * vMore.y) * uGale.z * (1.0 - hole) * smoothstep(0.7, 0.9, n.y) * smoothstep(1.0, 3.0, p.y) * smoothstep(520.0, 60.0, L);
      if (loose > 0.01) { vec2 g_ = vec2(dot(p.xz, uGale.xy), dot(p.xz, vec2(-uGale.y, uGale.x))); g_.y += (noise(vec3(p.xz * 0.018, uTime * 0.05)) - 0.5) * 26.0; float sn = noise(vec3((g_.x - uWet.y) * 0.03, g_.y * 0.34, 1.0)) * 0.62 + noise(vec3((g_.x - uWet.y * 1.25) * 0.09, g_.y * 0.9, 5.0)) * 0.38, gr = noise(vec3((g_.x - uWet.y * 0.8) * 0.008, g_.y * 0.02, 9.0)); o = mix(o, mix(uHaze, vec3(1.0), 0.12) * mix(vec3(1.0), vec3(0.45), vMore.y), smoothstep(0.52, 0.72, sn + (gr - 0.5) * 0.5) * min(loose, 1.0) * 0.72); }
      vec3 glow = vec3(1.0, 0.36, 0.10) * hot; put(o + glow * 0.8, glow * 0.8, p, n, 1.0, 0.0);
    }`;

  const seven = [0, 0, 0, 0, 0, 0, 0], BIG = 2048;
  /** Roads and towns as a picture of the whole map. red: to which side of the middle of a road, and how far (half metres from 128);
   *  green: paved; blue: how far, whatever the side (a side has no meaning far from a road); alpha: a wide road for heavy trucks. */
  function roads(L) {
    const px = new Uint8Array(BIG * BIG * 4), g = L.SIZE / BIG; for (let o = 0; o < px.length; o += 4) { px[o] = 255; px[o + 2] = 255; }
    for (const w of L.ways) for (let i = 0; i + 1 < w.P.length; i++) {
      const [a, b] = w.P[i], [c, d] = w.P[i + 1], u = c - a, v = d - b, l = u * u + v * v, heavy = w.id === 'haul' || w.id === 'gorge' || w.id === 'pass' || w.id === 'skid' || w.id === 'drag' ? 255 : 0;
      for (let q = Math.max(0, Math.floor((Math.min(b, d) - 64 + L.HALF) / g)); q <= Math.min(BIG - 1, (Math.max(b, d) + 64 + L.HALF) / g); q++) for (let p = Math.max(0, Math.floor((Math.min(a, c) - 64 + L.HALF) / g)); p <= Math.min(BIG - 1, (Math.max(a, c) + 64 + L.HALF) / g); p++) {
        const x = (p + 0.5) * g - L.HALF, z = (q + 0.5) * g - L.HALF, k = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / l)), e = x - a - u * k, f = z - b - v * k, r = Math.hypot(e, f), o = (q * BIG + p) * 4; if (r * 4 >= px[o + 2]) continue;
        px[o + 2] = r * 4; px[o] = Math.min(255, Math.max(0, 128 + (e * v - f * u < 0 ? -r : r) * 2)); px[o + 3] = heavy;
      }
    }
    for (const t of H.PLACES.towns) for (let q = Math.floor((t.z - t.r + L.HALF) / g); q <= (t.z + t.r + L.HALF) / g; q++) for (let p = Math.floor((t.x - t.r + L.HALF) / g); p <= (t.x + t.r + L.HALF) / g; p++) { const r = Math.hypot((p + 0.5) * g - L.HALF - t.x, (q + 0.5) * g - L.HALF - t.z), o = (q * BIG + p) * 4; px[o + 1] = 255 * Math.min(1, Math.max(0, (t.r * 0.94 - r) / 40)); }
    const m = new THREE.DataTexture(px, BIG, BIG, THREE.RGBAFormat); m.minFilter = m.magFilter = THREE.LinearFilter; m.needsUpdate = true; return m;
  }

  H.makeGround = (look) => {
    const L = H.Land, all = new THREE.Group(), root = { x: 0, z: 0, size: 16384, kids: null, mesh: null }, jobs = [], u = { uRoads: { value: roads(L) }, uHole: { value: new THREE.Vector4(L.PIT.x, L.PIT.z, L.PIT.r, 0) }, uPrints: { value: Array.from({ length: 14 }, () => new THREE.Vector4()) }, uNow: { value: 0 } }, prints = [];
    const parts = H.shaders, main = look.own(VERT, FRAG(parts.LIB + parts.SHADOW + parts.LAMP + parts.OUT + parts.PEN), u, { side: THREE.DoubleSide }), depth = look.own(VERT, 'precision highp float; out vec4 o; void main() { o = vec4(1.0); }', u, { side: THREE.DoubleSide });
    // one list of corners for every square: a grid, and a skirt round it that hides the cracks to its neighbours
    const W = N + 3, index = []; for (let j = 0; j < W - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; index.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
    const IDX = new THREE.BufferAttribute(new Uint16Array(index), 1);
    function build(q) {
      const s = q.size / N, H_ = new Float32Array((W + 2) * (W + 2)), pos = new Float32Array(W * W * 3), nor = new Int8Array(W * W * 4), mix = new Uint8Array(W * W * 4), more = new Uint8Array(W * W * 4), x0 = q.x - q.size / 2, z0 = q.z - q.size / 2; let lo = 1e9, hi = -1e9;
      for (let j = -1; j <= N + 1; j++) for (let i = -1; i <= N + 1; i++) H_[(j + 1) * (W + 2) + i + 1] = L.at(x0 + i * s, z0 + j * s);
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const ci = Math.min(Math.max(i - 1, 0), N), cj = Math.min(Math.max(j - 1, 0), N), k = j * W + i, skirt = i === 0 || j === 0 || i === W - 1 || j === W - 1, o = (cj + 1) * (W + 2) + ci + 1, h = H_[o];
        const a = H_[o + 1] - H_[o - 1], b = H_[o + W + 2] - H_[o - W - 2], l = Math.hypot(a, 2 * s, b), m = L.mix(x0 + ci * s, z0 + cj * s, seven);
        pos[k * 3] = x0 + ci * s; pos[k * 3 + 1] = skirt ? h - s * 3 - 1 : h; pos[k * 3 + 2] = z0 + cj * s; nor[k * 4] = (-a / l) * 127; nor[k * 4 + 1] = ((2 * s) / l) * 127; nor[k * 4 + 2] = (-b / l) * 127; for (let c = 0; c < 4; c++) mix[k * 4 + c] = m[c] * 255; for (let c = 0; c < 3; c++) more[k * 4 + c] = m[c + 4] * 255; { const ny = (2 * s) / l; more[k * 4 + 3] = ny > 0.945 ? H.softAt(x0 + ci * s, z0 + cj * s, ny) * 255 : 0; } if (h < lo) lo = h; if (h > hi) hi = h;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aNor', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aMix', new THREE.BufferAttribute(mix, 4, true)); g.setAttribute('aMore', new THREE.BufferAttribute(more, 4, true)); g.setIndex(IDX);
      q.lo = lo; q.hi = hi; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.x, (lo + hi) / 2, q.z), Math.hypot(q.size * 0.71, (hi - lo) / 2 + 10));
      const m = new THREE.Mesh(g, main); m.userData = { main, depth, tall: 1e9, always: true, casts: q.size > 2100 ? 8 : q.size > 520 ? 12 : 15, floor: q.size * 0.4 }; m.matrixAutoUpdate = false; m.visible = false; q.mesh = m; all.add(m);
    }
    const drop = (q) => { if (q.kids) { q.kids.forEach(drop); q.kids = null; } if (q.mesh) { q.mesh.geometry.setIndex(null); q.mesh.geometry.dispose(); all.remove(q.mesh); q.mesh = null; } };
    const hide = (q) => { if (q.mesh) q.mesh.visible = false; if (q.kids) q.kids.forEach(hide); };
    function visit(q, eye) { // true: something is shown for this square
      const dy = q.mesh ? Math.max(eye.y - q.hi, q.lo - eye.y, 0) : 0, d = Math.hypot(Math.max(Math.abs(eye.x - q.x) - q.size / 2, 0), Math.max(Math.abs(eye.z - q.z) - q.size / 2, 0), dy);
      if (!q.mesh) { jobs.push([d / q.size, q]); return false; }
      if (q.size > LEAST && d < q.size * 1.15) {
        if (!q.kids) { const s = q.size / 2; q.kids = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ x: q.x + (a * s) / 2, z: q.z + (b * s) / 2, size: s, kids: null, mesh: null })); }
        const ok = q.kids.map((k) => visit(k, eye)); // only when all four are there may the big one go
        if (ok.every(Boolean)) { q.mesh.visible = false; return true; }
        q.kids.forEach(hide);
      } else if (q.kids && d > q.size * 1.6) { q.kids.forEach(drop); q.kids = null; } else if (q.kids) q.kids.forEach(hide);
      q.mesh.visible = true; return true;
    }
    all.userData.still = true; build(root);
    /** A giant has put its four toes down here, r metres from the middle, at time t. show: the ones nearest to the eye are drawn. */
    const print = (at, r, t, yaw) => { prints.push([at[0], at[2], r, Math.floor(t) + ((yaw / 6.28318) % 1 + 1) % 1 * 0.999]); if (prints.length > 90) prints.shift(); }, show = (eye, t) => { u.uNow.value = t; const near = prints.filter((q) => t - q[3] < 240).map((q) => [Math.hypot(q[0] - eye.x, q[1] - eye.z) - q[2] * 3, q]).sort((a, b) => a[0] - b[0]); u.uPrints.value.forEach((v, i) => (near[i] ? v.set(...near[i][1]) : v.set(0, 0, 0, 0))); };
    return { print, show, all, main, follow(eye, ms = 6) { const t0 = performance.now(); let more = true; while (more) { jobs.length = 0; visit(root, eye); jobs.sort((a, b) => a[0] - b[0]); more = jobs.length > 0; for (const [, q] of jobs) { build(q); if (performance.now() - t0 > ms) { visit(root, eye); return false; } } } return true; } };
  };
})();
