// Hobnail: the ground on screen. Squares of land, small near the camera and large far away, all from the same Land.at() that the
// dwarf walks on.
//
//   const ground = Hobnail.makeGround(look);   look.scene.add(ground.all);
//   ground.follow(eye, 6);                     each frame: how many milliseconds it may spend on new squares
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE, N = 48, LEAST = 128;

  const VERT = `precision highp float; precision highp int; in vec3 position; in vec4 aNor, aMix; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vPos, vNor; out vec4 vMix;
    void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; vNor = aNor.xyz; vMix = aMix; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const FRAG = (S) => `${S} in vec3 vPos, vNor; in vec4 vMix;
    void main() {
      vec3 n = normalize(vNor), p = vPos; float L = length(uEye - p), px = L * uPix, near = 1.0 - smoothstep(0.03, 0.35, px), mid = 1.0 - smoothstep(0.5, 5.0, px);
      vec4 w = vMix; float hole = smoothstep(430.0, 340.0, length(p.xz)) * smoothstep(34.0, -30.0, p.y);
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
      vec3 pit = mix(vec3(0.36, 0.17, 0.34), vec3(0.47, 0.22, 0.40), smoothstep(0.42, 0.5, broad + (fine - 0.5) * 0.2)); pit = mix(pit, vec3(0.23, 0.12, 0.27), step(0.55, band) * smoothstep(0.9, 0.7, n.y));
      vec3 c = snow * w.x + ice * w.y + red * w.z + moss * w.w; c = mix(c, vec3(0.40, 0.41, 0.44), smoothstep(150.0, 420.0, p.y) * (1.0 - w.z) * smoothstep(0.93, 0.8, n.y)); c = mix(c, vec3(0.78, 0.79, 0.81), smoothstep(260.0, 520.0, p.y + (broad - 0.5) * 300.0) * smoothstep(0.6, 0.72, n.y)); c = mix(c, pit, hole);
      c *= 1.0 + (grit - 0.5) * 0.10 * near;
      float s = shadow(p, n), l = dot(n, uL) * 0.9 + 0.1, g = noise(vec3(p.x * 3.0 + p.z, p.z * 0.4, 1.0)) * near + 0.5 * (1.0 - near), t = min(l, s * 1.5 - 0.32) + (broad - 0.5) * 0.18 + (fine - 0.5) * 0.12 * near;
      t -= uAir.w * 0.25; vec4 lm = lamps(p, n); float pool = smoothstep(0.1, 0.16, lm.a + (g - 0.5) * 0.1); t += pool * 0.3;
      vec3 o = pen(c, t, g); if (pool > 0.0) o = mix(o, o * 0.7 + lm.rgb / max(lm.a, 0.001) * 0.42, pool * 0.45);
      put(o, vec3(0.0), p, n, 1.0, 0.0);
    }`;

  H.makeGround = (look) => {
    const L = H.Land, all = new THREE.Group(), root = { x: 0, z: 0, size: 16384, kids: null, mesh: null }, jobs = [], u = {};
    const parts = H.shaders, main = look.own(VERT, FRAG(parts.LIB + parts.SHADOW + parts.LAMP + parts.OUT + parts.PEN), u, { side: THREE.DoubleSide }), depth = look.own(VERT, 'precision highp float; out vec4 o; void main() { o = vec4(1.0); }', u, { side: THREE.DoubleSide });
    // one list of corners for every square: a grid, and a skirt round it that hides the cracks to its neighbours
    const W = N + 3, index = []; for (let j = 0; j < W - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; index.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
    const IDX = new THREE.BufferAttribute(new Uint16Array(index), 1);
    function build(q) {
      const s = q.size / N, H_ = new Float32Array((W + 2) * (W + 2)), pos = new Float32Array(W * W * 3), nor = new Int8Array(W * W * 4), mix = new Uint8Array(W * W * 4), x0 = q.x - q.size / 2, z0 = q.z - q.size / 2; let lo = 1e9, hi = -1e9;
      for (let j = -1; j <= N + 1; j++) for (let i = -1; i <= N + 1; i++) H_[(j + 1) * (W + 2) + i + 1] = L.at(x0 + i * s, z0 + j * s);
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
        const ci = Math.min(Math.max(i - 1, 0), N), cj = Math.min(Math.max(j - 1, 0), N), k = j * W + i, skirt = i === 0 || j === 0 || i === W - 1 || j === W - 1, o = (cj + 1) * (W + 2) + ci + 1, h = H_[o];
        const a = H_[o + 1] - H_[o - 1], b = H_[o + W + 2] - H_[o - W - 2], l = Math.hypot(a, 2 * s, b), m = L.mix(x0 + ci * s, z0 + cj * s);
        pos[k * 3] = x0 + ci * s; pos[k * 3 + 1] = skirt ? h - s * 3 - 1 : h; pos[k * 3 + 2] = z0 + cj * s; nor[k * 4] = (-a / l) * 127; nor[k * 4 + 1] = ((2 * s) / l) * 127; nor[k * 4 + 2] = (-b / l) * 127; for (let c = 0; c < 4; c++) mix[k * 4 + c] = m[c] * 255; if (h < lo) lo = h; if (h > hi) hi = h;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aNor', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aMix', new THREE.BufferAttribute(mix, 4, true)); g.setIndex(IDX);
      q.lo = lo; q.hi = hi; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.x, (lo + hi) / 2, q.z), Math.hypot(q.size * 0.71, (hi - lo) / 2 + 10));
      const m = new THREE.Mesh(g, main); m.userData = { main, depth, tall: 1e9, always: true, casts: q.size > 2100 ? 8 : q.size > 520 ? 12 : 15 }; m.matrixAutoUpdate = false; m.visible = false; q.mesh = m; all.add(m);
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
    build(root);
    return { all, main, follow(eye, ms = 6) { const t0 = performance.now(); let more = true; while (more) { jobs.length = 0; visit(root, eye); jobs.sort((a, b) => a[0] - b[0]); more = jobs.length > 0; for (const [, q] of jobs) { build(q); if (performance.now() - t0 > ms) { visit(root, eye); return false; } } } return true; } };
  };
})();
