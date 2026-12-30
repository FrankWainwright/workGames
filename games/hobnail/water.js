// Hobnail: the sea. One sheet that goes with the eye, with waves near by, drawn in ink: strokes on the swell, foam where it is
// shallow, floes where it is cold. The waves are the same sums as Land.wave(), so what floats goes up and down with them.
//
//   const water = Hobnail.makeWater(look);   look.scene.add(water.all);   water.follow(eye);
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE;
  const WAVES = `
    // height of the water, and its slope. The same numbers as in Land.wave
    vec3 wave(vec2 p, float t) {
      vec3 o = vec3(0.0); vec2 d; float a;
      d = vec2(0.052, 0.031); a = dot(p, d) + t * 0.77; o += vec3(sin(a) * 0.22, d * cos(a) * 0.22);
      d = vec2(-0.071, 0.104); a = dot(p, d) + t * 1.1; o += vec3(sin(a) * 0.11, d * cos(a) * 0.11);
      d = vec2(0.31, 0.12); a = dot(p, d) + t * 1.8; o += vec3(sin(a) * 0.035, d * cos(a) * 0.035);
      return o;
    }`;
  const VERT = (S) => `${S.LIB} ${WAVES} in vec3 position; uniform mat4 viewMatrix, projectionMatrix; out vec3 vPos; out vec3 vWave;
    void main() { vec3 p = vec3(position.x + uEye.x, 0.0, position.z + uEye.z); float r = length(position.xz), k = smoothstep(700.0, 120.0, r); vWave = wave(p.xz, uTime); p.y = vWave.x * k; vWave.yz *= k; vPos = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
  const FRAG = (S) => `${S.LIB} ${S.SHADOW} ${S.LAMP} ${S.OUT} ${S.PEN} ${WAVES}
    in vec3 vPos, vWave; uniform sampler2D uBed; uniform vec4 uHole; uniform vec4 uFeet[10];
    // the nearest of some scattered points, and the second nearest: floes
    vec2 cells(vec2 p) { vec2 i = floor(p), f = fract(p), o = vec2(9.0); for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) { vec2 g = vec2(float(a), float(b)); float h1 = hash(vec3(i + g, 1.0)), h2 = hash(vec3(i + g, 7.0)); float d = length(g + vec2(h1, h2) - f); if (d < o.x) o = vec2(d, o.x); else o.y = min(o.y, d); } return o; }
    void main() {
      vec3 p = vPos; if (length(p.xz - uHole.xy) < uHole.z) discard;
      vec4 bed = textureLod(uBed, p.xz / ${H.PLACES.SIZE}.0 + 0.5, 0.0); float deep = bed.r * 32.0 - 4.0, cold = smoothstep(0.38, 0.9, bed.g), L = length(uEye - p), px = L * uPix, near = 1.0 - smoothstep(0.02, 0.25, px), mid = 1.0 - smoothstep(0.4, 5.0, px);
      vec2 q = p.xz + vec2(noise(vec3(p.xz * 0.02, uTime * 0.05)), noise(vec3(p.xz * 0.02 + 30.0, uTime * 0.05))) * 14.0;
      // small waves: long across the wind
      vec2 wind = vec2(q.x * 0.86 + q.y * 0.5, -q.x * 0.5 + q.y * 0.86); float rip = noise(vec3(wind * vec2(0.55, 0.16) + uTime * 0.5, uTime * 0.35)), big = noise(vec3(wind * vec2(0.075, 0.018) + uTime * 0.09, uTime * 0.06)), wide = noise(vec3(p.xz * 0.0021, uTime * 0.012));
      vec3 n = normalize(vec3(-vWave.y - (rip - 0.5) * 0.35 * near - (big - 0.5) * 0.25 * mid, 1.0, -vWave.z - (noise(vec3(q * 0.4, uTime * 0.4)) - 0.5) * 0.3 * near)), d = normalize(p - uEye);
      vec3 c = mix(vec3(0.24, 0.40, 0.41), vec3(0.115, 0.215, 0.255), smoothstep(0.0, 11.0, deep)); c = mix(c, vec3(0.075, 0.14, 0.185), smoothstep(12.0, 27.0, deep) * 0.8); c *= 0.9 + 0.2 * wide;
      // the sky lies on it where one looks along it, in flat patches and not in a smooth ramp
      float look_ = pow(clamp(1.0 + dot(d, n), 0.0, 1.0), 3.0), patch_ = smoothstep(0.44, 0.52, big + look_ * 0.32 - 0.12); vec3 sky_ = mix(uMid, uHaze, 0.55); c = mix(c, sky_, clamp(look_ * 0.55 + patch_ * look_ * 0.5, 0.0, 0.82));
      // ink on the crests
      float line = smoothstep(0.011 + px * 0.014, 0.004, abs(big - 0.56)) * mid * (1.0 - smoothstep(0.55, 0.8, look_)) * step(0.4, noise(vec3(wind * vec2(0.02, 0.05), 4.0))), fine = smoothstep(0.04, 0.01, abs(rip - 0.62)) * near; c = mix(c, vec3(0.055, 0.10, 0.14), line * 0.55 + fine * 0.28);
      float crest = smoothstep(0.69, 0.74, big + (rip - 0.5) * 0.12) * mid; c = mix(c, vec3(0.62, 0.70, 0.71), crest * 0.5);
      // foam: along the shore, and a second line that comes in with the swell
      float edge = deep + vWave.x * 1.6 + (noise(vec3(p.xz * 0.21, uTime * 0.25)) - 0.5) * 1.5, foam = smoothstep(0.75, 0.45, edge), in_ = fract(deep * 0.33 + uTime * 0.07 + noise(vec3(p.xz * 0.03, 2.0)) * 0.6), roll_ = smoothstep(0.1, 0.03, abs(in_ - 0.5)) * smoothstep(3.4, 1.2, deep) * step(0.42, noise(vec3(p.xz * 0.09, 5.0))); float white = max(foam, roll_ * 0.8) * (1.0 - smoothstep(3.0, 14.0, px)); c = mix(c, vec3(0.80, 0.84, 0.84), white * 0.85);
      // where a giant stands in it: foam round the leg, and rings that run away from it
      for (int i = 0; i < 10; i++) { if (uFeet[i].z <= 0.0) break; vec2 e = p.xz - uFeet[i].xy; float l = length(e), k = l - uFeet[i].z; if (k > 190.0) continue; float wob = (noise(vec3(e * 0.11, uTime * 0.4)) - 0.5) * 9.0 + (rip - 0.5) * 3.0, fresh = uFeet[i].w, rim = smoothstep(3.0 + 7.0 * fresh, 0.0, k + wob * 0.6) + smoothstep(2.6, 0.6, abs(k + wob - 13.0 - 34.0 * (1.0 - fresh))) * fresh; float ring = smoothstep(0.80, 0.97, sin(k * 0.30 - uTime * 1.7 + wob * 0.25)) * smoothstep(150.0, 12.0, k) * mid; c = mix(c, vec3(0.80, 0.85, 0.85), clamp(rim, 0.0, 1.0) * 0.85); c = mix(c, vec3(0.48, 0.58, 0.60), ring * (0.35 + 0.5 * fresh)); }
      // floes: thin ice in the cold, whole sheets of it close to Stillwater
      if (cold > 0.02) { vec2 e = cells(p.xz * 0.045 + vec2(uTime * 0.004, 0.0)), e2 = cells(p.xz * 0.19 + 9.0); float gap = (e.y - e.x) - (0.9 - cold * 1.02) * 0.62, small = (e2.y - e2.x) - (1.15 - cold) * 0.55; float ice = max(smoothstep(0.0, 0.03 + px * 0.01, gap), smoothstep(0.0, 0.06 + px * 0.03, small) * step(gap, 0.0) * step(0.3, cold)); vec3 w = mix(vec3(0.56, 0.62, 0.65), vec3(0.72, 0.76, 0.78), smoothstep(0.42, 0.5, noise(vec3(p.xz * 0.05, 3.0)))); c = mix(c, w, ice * smoothstep(0.02, 0.12, cold)); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), ice)); }
      float s = shadow(p, vec3(0.0, 1.0, 0.0)), g = noise(vec3(p.x * 2.0, p.z * 0.4, 1.0)); vec4 lm = lamps(p, n); float t = min(0.62 + dot(n, uL) * 0.3, s * 1.5 - 0.32); t -= uAir.w * 0.2;
      vec3 o = pen(c, t, g); float pool = smoothstep(0.05, 0.12, lm.a); if (pool > 0.0) o = mix(o, o * 0.7 + lm.rgb / max(lm.a, 0.001) * 0.42, pool * 0.5);
      // the sun on it: broken into flakes
      float hot = pow(max(dot(reflect(d, n), uL), 0.0), 26.0) * s; o += uGlow * smoothstep(0.5, 0.72, hot + (rip - 0.5) * 0.5 * near + (big - 0.5) * 0.7) * 0.42;
      put(o, vec3(0.0), p, vec3(0.0, 1.0, 0.0), 3.0, 0.0);
    }`;

  H.makeWater = (look) => {
    const { Land, PLACES } = H, { N, high } = Land.grid, all = new THREE.Group(), RINGS = 74, ROUND = 88, pos = [], idx = [];
    const data = new Uint8Array(N * N * 4), w = [0, 0, 0, 0, 0, 0, 0]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, x = ((i + 0.5) / N - 0.5) * Land.SIZE, z = ((j + 0.5) / N - 0.5) * Land.SIZE; data[o * 4] = Math.min(255, Math.max(0, ((-high[o] + 4) / 32) * 255)); if (high[o] < 3) { let c = 0; for (const [a, b] of [[0, 0], [260, 0], [-260, 0], [0, 260], [0, -260]]) c += Land.mix(x + a, z + b, w)[1] / 5; data[o * 4 + 1] = Math.min(255, c * (1 - 0.55 * Land.calm(x, z)) * 235); } data[o * 4 + 3] = 255; }
    const bed = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); bed.minFilter = bed.magFilter = THREE.LinearFilter; bed.needsUpdate = true;
    pos.push(0, 0, 0); for (let r = 0; r < RINGS; r++) { const R = 0.7 * Math.pow(26000 / 0.7, r / (RINGS - 1)); for (let a = 0; a < ROUND; a++) pos.push(Math.sin((a / ROUND) * 6.28318) * R, 0, Math.cos((a / ROUND) * 6.28318) * R); }
    for (let a = 0; a < ROUND; a++) { idx.push(0, 1 + a, 1 + ((a + 1) % ROUND)); for (let r = 0; r < RINGS - 1; r++) { const p = 1 + r * ROUND + a, q = 1 + r * ROUND + ((a + 1) % ROUND); idx.push(p, p + ROUND, q, q, p + ROUND, q + ROUND); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.setIndex(idx);
    const m = look.own(VERT(H.shaders), FRAG(H.shaders), { uBed: { value: bed }, uHole: { value: new THREE.Vector4(PLACES.hole.x, PLACES.hole.z, PLACES.hole.r + 45, 0) }, uFeet: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) } }, { side: THREE.DoubleSide }), mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData = { main: m }; all.add(mesh);
    return { all, mesh, bed, feet: m.uniforms.uFeet.value };
  };
})();
