// Draws the kit: any number of things and dwarves in one picture, with one ink line over all of it.
// What dwarves made is drawn like the Marker dwarf: flat colours, grey pen in the shade. What grew in the cave is drawn
// like Magenta deep: the shade changes hue. So everything that matters stands out from the rock without help.
(() => {
  const THREE = window.THREE;
  const { LIB, VARY, VERT, FACE, QUAD, GREY } = window.DwarfStage.shared, { build, Rig, MATS } = window.DwarfRig;
  const MORE = ['rock', 'crystal', 'gold', 'lava', 'rune'], KINDS = [...MATS, ...MORE], LAMPS = 10, BONES = 8;
  const NEAR = 0.3, FAR = 60, V3 = (a) => new THREE.Vector3(...a);
  const UP = V3([0, 1, 0]);

  // ------------------------------------------------------------------ unpacking
  async function unzip(text) {
    const s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  /** A thing of the kit as geometry: { solid, glass }. The rows are listed in pack() of kit_build.py. */
  async function unpack(m) {
    const buf = await unzip(m.data), n = m.n; let at = 0;
    const take = (T, w) => { const a = new T(buf, at, n * w); at += a.byteLength; return a; };
    const P = take(Int16Array, 3), N = take(Int8Array, 3), C = take(Uint8Array, 1), A = take(Uint8Array, 1), B = take(Uint8Array, 1), I = take(Uint8Array, 1), U = take(Uint8Array, 2);
    const E = m.flat ? take(Uint8Array, 3) : null, K = m.flat ? take(Uint8Array, 1) : null; at = (at + 3) & ~3;
    const T = n < 65536 ? new Uint16Array(buf, at, m.tris * 3) : new Uint32Array(buf, at, m.tris * 3);
    const pos = new Int16Array(n * 4), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), info = new Uint8Array(n * 4), kind = new Uint8Array(n * 4), edge = new Uint8Array(n * 4), uv = new Float32Array(n * 2);
    const pal = m.colours.map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));
    m.parts.forEach(([, mat, v0, nv, , , bone, fine, cell], p) => {
      const c = window.DwarfAtlas.uv[cell || (mat === 'key' || mat === 'knot' ? mat : '')], k = KINDS.indexOf(mat); if (k < 0) throw new Error('No such material: ' + mat);
      for (let i = v0; i < v0 + nv; i++) {
        const q = i * 4, rgb = pal[C[i]];
        for (let a = 0; a < 3; a++) { pos[q + a] = P[a * n + i]; nor[q + a] = N[a * n + i]; col[q + a] = rgb[a]; if (E) edge[q + a] = E[a * n + i]; }
        info[q] = A[i]; info[q + 1] = B[i]; info[q + 2] = I[i]; info[q + 3] = bone;
        kind[q] = k; kind[q + 1] = fine; kind[q + 2] = p; kind[q + 3] = K ? K[i] : 0;
        const x = U[i] / 255, y = U[n + i] / 255; uv[i * 2] = c ? c[0] + x * c[2] : x; uv[i * 2 + 1] = c ? c[1] + y * c[3] : y;
      }
    });
    const pick = (glass) => { const out = []; for (const [, mat, , , t0, nt] of m.parts) if ((mat === 'glass') === glass) for (let i = t0 * 3; i < (t0 + nt) * 3; i++) out.push(T[i]); return out; };
    const make = (idx) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 4)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
      g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4)); g.setAttribute('aKind', new THREE.BufferAttribute(kind, 4)); g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4)); g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); return g;
    };
    const glass = pick(true);
    return { solid: make(pick(false)), glass: glass.length ? make(glass) : null };
  }

  // ------------------------------------------------------------------ shaders
  const THING = `
    attribute vec4 aCol, aInfo, aKind, aEdge; attribute vec2 aUv;
    uniform mat4 uBones[${BONES}]; uniform float uGrain, uStroke, uThin;
    ${VARY}
    void main() {
      mat4 B = uBones[int(aInfo.w + 0.5)]; vec3 q = position * uGrain; vec4 p = modelMatrix * (B * vec4(q, 1.0));
      vPos = p.xyz; vObj = q * uStroke; vOn = normal; vNor = mat3(modelMatrix) * (mat3(B) * normal);
      vCol = aCol; vUv = aUv; vAo = aInfo.x / 255.0; vBend = aInfo.y / 127.5 - 1.0; vId = aInfo.z; vKind = aKind.x; vFine = max(aKind.y, uThin); vPart = aKind.z;
      vFlat = step(0.5, aKind.w); vEdge = aEdge.xyz * 0.002; vBary = vec3(1.0 - step(1.5, aKind.w), step(1.5, aKind.w) * (1.0 - step(2.5, aKind.w)), step(2.5, aKind.w));
      gl_Position = projectionMatrix * viewMatrix * p;
    }`;

  const LIB2 = LIB.replace('n * 0.007 + uL * 0.004', 'n * uBias').replace('soft / 3.4', 'soft / uSpan') + `
    ${MORE.map((m, i) => `#define ${m.toUpperCase()} ${MATS.length + i}.0`).join('\n')}
    uniform vec4 uLamp[${LAMPS}]; uniform vec3 uLampC[${LAMPS}]; uniform float uHaze, uBlink, uDeep;
    // lamps: rgb is their colour here, a is how strong they are
    vec4 lamps(vec3 p, vec3 n) {
      vec4 s = vec4(0.0);
      for (int i = 0; i < ${LAMPS}; i++) { vec3 d = uLamp[i].xyz - p; float r = length(d), k = max(0.0, 1.0 - r / max(uLamp[i].w, 0.001)) * (0.55 + 0.45 * dot(n, d) / max(r, 0.001)); s += vec4(uLampC[i], 1.0) * k; }
      return s;
    }
    vec3 steps(vec3 c, float t) { // the cave's own way down: brighter and warmer, then red, then violet
      vec3 up = mix(c, vec3(1.0, 0.5, 0.6), 0.42), d1 = c * vec3(0.76, 0.46, 0.82) + vec3(0.01, 0.0, 0.03), d2 = c * vec3(0.46, 0.26, 0.6) + vec3(0.04, 0.0, 0.08), d3 = c * vec3(0.22, 0.1, 0.36) + vec3(0.07, 0.01, 0.14);
      vec3 o = mix(c, up, smoothstep(0.76, 0.8, t)); o = mix(o, d1, smoothstep(0.5, 0.46, t)); o = mix(o, d2, smoothstep(0.22, 0.18, t)); return mix(o, d3, smoothstep(-0.08, -0.12, t));
    }`.replace('uniform vec4 uLamp', 'uniform float uBias, uSpan; uniform vec4 uLamp');

  // uBias and uSpan have to be known before shadow() is
  const HEAD = LIB2.replace(' uniform float uBias, uSpan;', '').replace('uniform float uBias, uSpan; ', '').replace('uniform float uTime;', 'uniform float uTime, uBias, uSpan;');

  const DRAWN = `
    float streak(float turn, float fine) { float a = vPart * 2.4 + turn; vec3 p = vObj; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy; return noise(p * vec3(88.0, 7.0, 60.0) * fine + vPart); }
    float pupil(float size) { vec3 d = normalize(vOn); return smoothstep(size, size - 0.05, acos(clamp(dot(d, normalize(vec3(0.0, -0.04, 1.0))), -1.0, 1.0))); }
    vec3 haze(vec3 c, float k) { float d = length(vPos - uEye); return mix(c, vec3(1.0, 0.3, 0.6), k * uHaze * smoothstep(9.0, 22.0, d)); }
    vec4 stone(vec3 n, vec3 v) {
      vec3 c = vCol.rgb, p = vObj; float g = noise(vec3(p.x * 9.0 + p.y * 3.0, p.y * 1.4 - p.x * 0.6, p.z * 9.0) + vPart), g2 = noise(vec3(p.x * 30.0 - p.y * 9.0, p.y * 3.0, p.z * 30.0));
      float s = shadow(vPos, n, 0.03), l = dot(n, uL) * 0.78 + 0.24, t = min(l, s * 1.1 - 0.02) + (vAo - 0.8) * 0.95 + (g - 0.5) * 0.3 + (g2 - 0.5) * 0.12;
      vec4 w = lamps(vPos, n); vec3 lc = w.rgb / max(w.a, 0.001);
      // in the camp the cave is dark at its edges and glows where the tunnels are, so the middle holds the eye
      t -= uDeep * (0.95 * smoothstep(3.5, 10.0, length(vec2(vPos.x * 0.95, vPos.y * 1.5)) + (g - 0.5) * 1.6) + 0.62 * smoothstep(1.0, 6.5, vPos.z + abs(vPos.x) * 0.35 + (g - 0.5) * 2.0));
      float pool = smoothstep(0.2, 0.23, w.a + (g - 0.5) * 0.22), hot = smoothstep(0.52, 0.55, w.a + (g - 0.5) * 0.22);
      vec3 o = steps(c, t + pool * 0.16 + hot * 0.16); o = mix(o, o * 0.55 + lc * 0.5, pool * 0.42 + hot * 0.2);
      // light pen along the edges that catch it, broken into dashes
      float e = rim(), wide = clamp(length(vPos - uEye) * 0.0022, 0.004, 0.028);
      o = mix(o, mix(vec3(1.0, 0.72, 0.86), lc, pool * 0.6), smoothstep(wide * 1.5, wide * 0.6, e) * step(0.56, noise(p * 5.0 + 3.0)) * smoothstep(0.3, 0.55, t) * 0.8);
      // specks of white pen
      vec3 q = p * 5.5, f = fract(q) - 0.5; o = mix(o, vec3(1.0, 0.86, 0.95), step(0.93, hash(floor(q))) * smoothstep(0.17, 0.1, length(f)) * 0.8);
      return vec4(haze(o, 0.85), 1.0);
    }
    vec4 surface(vec3 n, vec3 v) {
      vec4 ink_ = texture2D(uAtlas, vUv); // read before any branch: Direct3D will not have it inside one
      if (IS(ROCK)) return stone(n, v);
      vec3 c = vCol.rgb; float g = streak(0.0, 1.0), nv = max(dot(n, v), 0.0);
      if (IS(GLASS)) {
        float a = vObj.x * 0.75 + vObj.y * 0.66 + (noise(vObj * 26.0) - 0.5) * 0.012, w = abs(fract(a * 5.0) - 0.5), k = smoothstep(0.1, 0.075, w) * step(0.42, noise(vec3(floor(a * 5.0 + 0.5), vObj.y * 6.0, 1.0)));
        return vec4(vec3(0.72, 0.95, 1.0), 1.0) * max(k * 0.62, 0.07);
      }
      if (IS(LAVA)) {
        vec3 p = vObj * 7.0; float a = noise(p + vec3(0.0, uTime * 0.5, uTime * 0.2)) * 0.65 + noise(p * 2.3 - vec3(uTime * 0.4, 0.0, 0.0)) * 0.35;
        return vec4(mix(mix(vec3(0.92, 0.1, 0.1), vec3(1.25, 0.5, 0.06), smoothstep(0.36, 0.39, a)), vec3(1.7, 1.35, 0.42), smoothstep(0.53, 0.56, a)), 1.0);
      }
      if (IS(RUNE)) { vec4 t = ink_; if (t.a < 0.5) discard; return vec4(c * (1.15 + 0.35 * sin(uTime * 1.3)), 1.0); }
      if (IS(CRYSTAL)) {
        float t = dot(n, uL) * 0.5 + 0.5 + (g - 0.5) * 0.12, up = clamp(vObj.y * 0.4, 0.0, 0.3);
        vec3 o = mix(c * vec3(0.3, 0.42, 0.86), c, smoothstep(0.42, 0.45, t + up)); o = mix(o, mix(c, vec3(1.0), 0.62), smoothstep(0.8, 0.83, t)); o = mix(o, vec3(0.16, 0.13, 0.55), smoothstep(0.2, 0.16, t + (vAo - 0.7) * 0.4));
        o = mix(o, vec3(1.0), smoothstep(0.75, 0.78, streak(0.9, 0.45)) * 0.75); return vec4(haze(o * 1.08, 0.3), 1.0);
      }
      if (IS(DECAL) || IS(KEY) || IS(KNOT)) { vec4 t = ink_; if (t.a < 0.5) discard; c = t.rgb / max(t.a, 0.01); }
      if (IS(SCREEN)) { vec3 t = textureLod(uAtlas, vUv, 1.0).rgb; return vec4(t * (0.94 + 0.12 * step(0.5, fract(vObj.y * 60.0 + uTime))) * 1.15, 1.0); }
      float s = shadow(vPos, n, max(0.012, uSpan * 0.0012)), l = dot(n, uL) * 0.9 + 0.1; if (IS(SKIN) || IS(HAIR) || IS(LINING)) s = max(s, 0.62);
      float t = min(l, s * 1.5 - 0.32) + (vAo - 0.75) * 0.7 + (fbm(vObj * 17.0) - 0.5) * 0.36 + (g - 0.5) * 0.16;
      vec4 w = lamps(vPos, n); float pool = smoothstep(0.34, 0.38, w.a + (g - 0.5) * 0.16); t += pool * 0.24;
      float one = smoothstep(0.17, 0.12, t), two = smoothstep(-0.26, -0.31, t), pale = smoothstep(0.55, 0.9, min(c.r, min(c.g, c.b)));
      vec3 dim = mix(c * vec3(0.72, 0.62, 0.78), vec3(0.755, 0.7, 0.81), pale), deep = mix(c * vec3(0.48, 0.38, 0.6), vec3(0.53, 0.45, 0.65), pale);
      vec3 o = mix(c, dim, one * (0.86 + 0.14 * g)); o = mix(o, deep, two); o *= 1.0 - smoothstep(0.55, 0.62, g) * 0.045;
      if (IS(GOLD) || (IS(METAL) && c.r > 0.9 && c.b < 0.3)) { o = mix(o, vec3(1.0, 0.95, 0.55), smoothstep(0.62, 0.66, t)); o = mix(o, vec3(0.82, 0.32, 0.12), one * 0.45); }
      o = mix(o, o * 0.62 + (w.rgb / max(w.a, 0.001)) * 0.5, pool * 0.3);
      // the cave shines back from the side that is turned away
      o = mix(o, mix(vec3(1.0, 0.3, 0.68), c, 0.3), smoothstep(0.66, 0.74, 1.0 - nv + (g - 0.5) * 0.2) * smoothstep(0.3, 0.0, t) * 0.5);
      float miss = smoothstep(0.735, 0.76, streak(0.7, 0.8)) * smoothstep(0.45, 0.75, l) * (1.0 - one) * (IS(SKIN) || IS(HAIR) || IS(EYE) || IS(LINING) ? 0.0 : 1.0);
      o = mix(o, vec3(0.98), miss * 0.85);
      if (IS(SKIN) || IS(HAIR)) { o = mix(o, vec3(0.03, 0.04, 0.12), smoothstep(-0.16, -0.36, vBend) * 0.92); o = mix(o, vec3(0.47, 0.72, 0.98), smoothstep(0.1, 0.3, vBend) * smoothstep(0.35, 0.6, l) * 0.55); }
      if (IS(EYE)) o = mix(vec3(0.9, 0.95, 1.0), vec3(0.02, 0.03, 0.1), pupil(0.42));
      if (IS(LIGHT)) o = mix(c * 1.25, vec3(1.7), smoothstep(0.72, 0.8, dot(n, normalize(uL + v * 0.6)) + (g - 0.55) * 0.55) * 0.9) * (c.g < 0.2 ? uBlink : 1.0);
      if (IS(FUR)) o = mix(o, c * 0.45, smoothstep(0.6, 0.68, noise(vObj * vec3(95.0, 16.0, 95.0))) * 0.7);
      return vec4(haze(o, 0.25), 1.0);
    }`;

  // behind one thing on its own: the glow of the cave, its floor, and its walls in five layers
  const BEHIND = `
    vec3 back(vec3 ro, vec3 rd, vec2 uv) {
      vec2 p = (uv - 0.5) * vec2(uSize.x / uSize.y, 1.0); float t = fbm(vec3(p * 7.0, 3.0)), g = noise(vec3(p.x * 46.0 + p.y * 14.0, p.y * 5.0, 2.0));
      vec3 c = mix(vec3(1.0, 0.72, 0.62), vec3(0.98, 0.36, 0.64), smoothstep(-0.05, 0.4, length(p * vec2(0.9, 0.8) - vec2(0.02, 0.08)) + (g - 0.5) * 0.12));
      vec2 e = (p + vec2(0.0, 0.3)) * vec2(0.72, 0.5); float er = length(e); vec2 en = e / max(er, 0.001);
      for (int i = 0; i < 5; i++) {
        float k = float(i), wall = 0.22 + k * 0.08 + 0.13 * noise(vec3(en * 3.4 + k * 9.0, k)) + 0.03 * noise(vec3(en * 17.0 + k * 5.0, k)), m = smoothstep(0.0, 0.004, er - wall + (g - 0.5) * 0.03);
        vec3 a = i == 0 ? vec3(0.95, 0.24, 0.61) : i == 1 ? vec3(0.83, 0.13, 0.56) : i == 2 ? vec3(0.64, 0.08, 0.55) : i == 3 ? vec3(0.44, 0.07, 0.49) : vec3(0.26, 0.05, 0.36);
        a *= 0.9 + 0.2 * step(0.5, g + (t - 0.5) * 0.7); a = mix(a, vec3(1.0, 0.5, 0.78), smoothstep(0.014, 0.0, er - wall + (g - 0.5) * 0.03) * m * 0.5); c = mix(c, a, m);
      }
      vec3 q = ro - rd * ((ro.y - uFloor) / min(rd.y, -0.0001)); float r = length(q.xz) / uRadius;
      if (rd.y < 0.0 && uFloor > -90.0) {
        float s = shadow(q, vec3(0, 1, 0), 0.02 * uRadius), z = noise(vec3(q.x * 3.0, q.z * 24.0, 8.0 * uRadius) / uRadius);
        vec3 a = mix(vec3(0.93, 0.28, 0.53), vec3(0.5, 0.07, 0.5), smoothstep(0.5, 1.9, r + (z - 0.5) * 0.7));
        a = mix(a, vec3(1.0, 0.62, 0.42), smoothstep(0.62, 0.7, z) * smoothstep(1.3, 0.5, r) * 0.6);
        vec4 w = lamps(q, vec3(0, 1, 0)); a = mix(a, a * 0.5 + w.rgb / max(w.a, 0.001) * 0.55, smoothstep(0.2, 0.24, w.a + (z - 0.5) * 0.3) * 0.5);
        a = mix(a, vec3(0.24, 0.03, 0.34), smoothstep(0.75, 0.45, s + (z - 0.5) * 0.4) * 0.88); c = mix(a, c, smoothstep(2.4, 3.6, r));
      }
      vec2 d = p * 34.0, f = fract(d) - 0.5; float h = hash(vec3(floor(d), 5.0));
      return mix(c, vec3(1.0, 0.86, 0.95), step(0.95, h) * smoothstep(0.13, 0.09, length(f - (vec2(hash(vec3(floor(d), 1.0)), hash(vec3(floor(d), 2.0))) - 0.5) * 0.6)));
    }`;
  // behind the camp: only the glow at the end of the tunnels
  const DEEP = `vec3 back(vec3 ro, vec3 rd, vec2 uv) { float g = noise(vec3(rd.x * 30.0, rd.y * 9.0, 2.0)); return mix(vec3(1.0, 0.78, 0.62), vec3(1.0, 0.45, 0.6), smoothstep(0.0, 0.34, abs(rd.y - 0.02) + (g - 0.5) * 0.12)); }`;

  const INK = `
    uniform vec2 uNF;
    float far(vec2 p) { float z = textureLod(uDepth, p, 0.0).x * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
    // a line wherever two pieces meet, thick between big ones, thin round small ones and in folds, thinner far away
    float ink(vec2 p, float unit) {
      vec2 px = 1.0 / uSize; vec4 c = textureLod(uId, p, 0.0); float d = far(p), fat = 0.0, thin = 0.0, crease = 0.0, wide = max(1.15, unit * clamp(uAt / d, 0.3, 1.5)), step1 = 0.02 + 0.011 * d;
      for (int i = 0; i < 18; i++) {
        float r = sqrt((float(i) + 0.5) / 18.0), a = float(i) * 2.39996; vec2 o = vec2(cos(a), sin(a)) * r, q = p + o * px * wide;
        vec4 s = textureLod(uId, q, 0.0); float gap = abs(far(q) - d), other = step(0.002, abs(s.r - c.r));
        fat += max(other, max(step(step1 * 3.0, gap), step(0.4, abs(sign(s.a) - sign(c.a))))) * step(0.7, s.a < 0.1 ? 1.0 : s.a) * step(0.7, c.a < 0.1 ? 1.0 : c.a);
        q = p + o * px * max(1.0, wide * 0.42); s = textureLod(uId, q, 0.0); other = step(0.002, abs(s.r - c.r));
        thin += max(other, max(step(step1 * 3.0, abs(far(q) - d)), step(0.4, abs(sign(s.a) - sign(c.a)))));
        crease += step(0.1, c.a) * smoothstep(0.12, 0.34, length(s.gb - c.gb)) * (1.0 - other);
      }
      float rock = step(0.7, c.a) * step(c.a, 0.9);
      return clamp(max(smoothstep(0.08, 0.24, fat / 18.0), max(smoothstep(0.08, 0.26, thin / 18.0), smoothstep(0.12, 0.34, crease / 18.0) * mix(0.8, 0.55, rock))), 0.0, 1.0);
    }`;
  const FINISH = `
    vec3 finish() {
      vec2 p = vAt * uSize, w = (vec2(noise(vec3(p / uUnit * 0.05, 1.0)), noise(vec3(p / uUnit * 0.05, 9.0))) - 0.5) * uUnit * 1.7, q = vAt + w / uSize;
      vec3 c = textureLod(uMain, q, 0.0).rgb; float k = noise(vec3(p / uUnit * 0.03, 4.0));
      c = mix(min(c, 1.0), vec3(0.06, 0.02, 0.085), ink(q, uUnit * (1.5 + 2.1 * k))); vec3 b = textureLod(uGlow, vAt, 0.0).rgb;
      return 1.0 - (1.0 - c) * (1.0 - min(b * uBloom, 0.6)) + (noise(vec3(p * 0.9, 3.0)) - 0.5) * 0.022;
    }`;
  const PLAIN = `if (IS(DECAL) || IS(DECAL2) || IS(KEY) || IS(KNOT) || IS(GLASS) || IS(RUNE)) discard;`;
  const PUFF = {
    vert: `attribute vec4 aSeed; uniform float uTime; uniform vec2 uSize; varying float vAge, vSpin; void main() {
      float a = fract(uTime * (0.16 + 0.08 * aSeed.x) + aSeed.y); vAge = a; vSpin = aSeed.w * 6.28 + a;
      vec3 p = position + vec3(sin(a * 5.0 + aSeed.z * 6.0) * 0.12 * a + a * 0.22, a * (1.0 + aSeed.x * 0.6), cos(aSeed.w * 9.0) * 0.1 * a) * aSeed.z;
      vec4 q = viewMatrix * modelMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = max(1.0, (0.1 + 0.34 * sqrt(a)) * aSeed.z * projectionMatrix[1][1] * uSize.y * 0.5 / -q.z); }`,
    frag: `varying float vAge, vSpin; void main() {
      vec2 p = gl_PointCoord - 0.5; float a = atan(p.y, p.x) + vSpin, r = length(p) * 2.0 + 0.08 * sin(a * 5.0) + 0.05 * sin(a * 9.0 + 2.0), cut = 0.78 * smoothstep(0.0, 0.12, vAge) * smoothstep(1.0, 0.62, vAge);
      if (r > cut) discard; vec3 c = dot(p, vec2(0.7, 0.7)) > 0.02 ? vec3(0.62, 0.42, 0.72) : vec3(0.86, 0.68, 0.88); gl_FragColor = vec4(r > cut - 0.09 ? vec3(0.16, 0.05, 0.2) : c, 1.0); }`,
  };

  // ------------------------------------------------------------------ the world
  class World {
    constructor(canvas) {
      const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }));
      if (!r.capabilities.isWebGL2) throw new Error('WebGL 2');
      r.autoClear = false; r.setPixelRatio(1); r.getContext().getExtension('EXT_color_buffer_float'); r.getContext().getExtension('EXT_color_buffer_half_float');
      this.cam = new THREE.PerspectiveCamera(30, 1, NEAR, FAR); this.sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
      const t = (this.atlas = new THREE.CanvasTexture(window.DwarfAtlas.paint())); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
      this.shade = this.depthTarget(2048, 2048); this.sets = new Map(); this.shapes = new Map(); this.bodies = new Map();
      const v = (value) => ({ value });
      this.uni = {
        uTime: v(0), uL: v(V3([-0.55, 0.95, 0.75]).normalize()), uEye: v(V3([0, 0, 0])), uSM: v(new THREE.Matrix4()), uShadow: v(this.shade.depthTexture), uAtlas: v(t), uSize: v(new THREE.Vector2()), uRoll: v(new THREE.Vector2()), uFeet: v(new THREE.Vector4(99, 99, 99, 99)),
        uBias: v(0.02), uSpan: v(4), uLamp: v(Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -99, 0, 0.001))), uLampC: v(Array.from({ length: LAMPS }, () => V3([0, 0, 0]))), uHaze: v(0), uDeep: v(0), uBlink: v(1), uFloor: v(0), uRadius: v(1), uInv: v(new THREE.Matrix4()),
      };
      this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); this.quad.frustumCulled = false;
      this.flat = new THREE.Scene(); this.flat.add(this.quad);
      const behind = (g) => this.pass(`${HEAD}\n#define vKind 99.0\nuniform mat4 uInv; uniform float uFloor, uRadius; varying vec2 vAt;\n${g}\nvoid main() { vec4 a = uInv * vec4(vAt * 2.0 - 1.0, 1.0, 1.0); gl_FragColor = vec4(back(uEye, normalize(a.xyz / a.w - uEye), vAt), 1.0); }`, this.uni);
      this.backs = { alone: behind(BEHIND), camp: behind(DEEP), grey: behind(GREY.replace(/vec4 surface[\s\S]*$/, '').replace('rd.y < -0.001', 'rd.y < -0.001 && uFloor > -90.0').replace('ro.y / rd.y', '(ro.y - uFloor) / rd.y').replace('length(p.xz))', 'length(p.xz) / uRadius)').replace('under(p.xz)', '1.0')) };
      this.blur = this.pass(`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uCut; varying vec2 vAt; void main() { vec3 c = vec3(0.0); float w = 0.0;
        for (int i = -4; i <= 4; i++) { float g = exp(-float(i * i) / 7.0); vec3 s = min(textureLod(uFrom, vAt + uStep * float(i), 0.0).rgb, 4.0); c += max(s - uCut, 0.0) * g; w += g; } gl_FragColor = vec4(c / w, 1.0); }`, { uFrom: v(null), uStep: v(new THREE.Vector2()), uCut: v(0) });
      this.copy = this.pass(`uniform sampler2D uFrom; varying vec2 vAt; void main() { gl_FragColor = vec4(textureLod(uFrom, vAt, 0.0).rgb, 1.0); }`, { uFrom: v(null) });
      this.end = this.pass(`${HEAD}\n#define vKind 99.0\nuniform sampler2D uMain, uId, uDepth, uGlow; uniform float uUnit, uBloom, uAt; varying vec2 vAt;\n${INK}\n${FINISH}\nvoid main() { gl_FragColor = vec4(finish(), 1.0); }`, { ...this.uni, uMain: v(null), uId: v(null), uDepth: v(null), uGlow: v(null), uUnit: v(1), uBloom: v(0.5), uAt: v(4), uNF: v(new THREE.Vector2(NEAR, FAR)) });
    }

    depthTarget(w, h) {
      const t = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter; return t;
    }
    pass(fragmentShader, uniforms) { return new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms, depthTest: false, depthWrite: false }); }
    set(w, h) {
      const key = w + 'x' + h; let t = this.sets.get(key);
      if (!t) {
        if (this.sets.size > 2) { const [k, o] = this.sets.entries().next().value; Object.values(o).forEach((x) => { x.depthTexture?.dispose(); x.dispose(); }); this.sets.delete(k); }
        const make = (a, b, samples) => new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
        this.sets.set(key, (t = { main: make(w, h, 4), id: this.depthTarget(w, h), g1: make(w >> 2, h >> 2, 0), g2: make(w >> 2, h >> 2, 0) }));
      }
      return t;
    }

    /** The five ways one mesh can be drawn. */
    dress(vertexShader, own) {
      const uniforms = { ...this.uni, ...own }, side = THREE.DoubleSide, head = `${HEAD}\n${FACE}\n`, main = 'void main() { vec3 n = normalize(vNor), v = normalize(uEye - vPos); if (!gl_FrontFacing) n = -n; gl_FragColor = surface(n, v); }', M = (o) => new THREE.ShaderMaterial({ vertexShader, uniforms, side, ...o });
      return {
        look: M({ fragmentShader: head + DRAWN + main }),
        glass: M({ fragmentShader: head + DRAWN + main, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, side: THREE.FrontSide }),
        grey: M({ fragmentShader: head + GREY.slice(GREY.indexOf('vec4 surface')).replace('IS(KNOT)', 'IS(KNOT) || IS(KEY) || IS(RUNE)') + main }),
        wire: M({ fragmentShader: `${VARY} void main() { gl_FragColor = vec4(vec3(0.06, 0.08, 0.12), 0.55); }`, wireframe: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
        id: M({ fragmentShader: `${HEAD}\n${VARY}\nuniform float uWho; void main() { ${PLAIN} vec3 n = normalize(mat3(viewMatrix) * vNor); if (!gl_FrontFacing) n = -n; gl_FragColor = vec4((1.0 + mod(floor(vId + uWho * 53.0 + 0.5), 250.0)) / 255.0, n.xy * 0.5 + 0.5, IS(ROCK) ? 0.8 : vFine > 0.5 ? 0.5 : 1.0); }` }),
        depth: M({ fragmentShader: `${VARY} void main() { gl_FragColor = vec4(1.0); }` }),
      };
    }

    /** Puts a thing of the kit into a scene. Give it `place` = { at, turn, size }. */
    async thing(scene, m, { at = [0, 0, 0], turn = 0, tilt = null, size = 1, still = false, stroke = 1.2 } = {}) {
      if (!this.shapes.has(m.id)) this.shapes.set(m.id, unpack(m));
      const geo = await this.shapes.get(m.id), bones = Array.from({ length: BONES }, () => new THREE.Matrix4()), big = Math.max(...m.box[1].map((v, i) => v - m.box[0][i]));
      const own = { uBones: { value: bones }, uGrain: { value: m.grain }, uThin: { value: big < 0.75 ? 1 : 0 }, uStroke: { value: m.scene ? 0.35 : Math.min(stroke, Math.max(0.4, 1.7 / big)) }, uWho: { value: scene.things.length % 97 } };
      const t = { m, bones, still, open: 0, root: new THREE.Group(), mats: this.dress(THING, own), meshes: [], glass: null, offset: scene.things.length * 1.7 };
      t.root.position.set(...at); if (tilt) t.root.quaternion.copy(tilt); else t.root.rotation.y = turn; t.root.scale.setScalar(size);
      const mesh = (g) => { const o = new THREE.Mesh(g, t.mats.look); o.frustumCulled = false; t.root.add(o); return o; };
      t.meshes.push(mesh(geo.solid)); if (geo.glass) { t.glass = mesh(geo.glass); t.glass.material = t.mats.glass; }
      if (m.smoke) { t.puff = this.puffs(m.smoke, big); t.root.add(t.puff); }
      scene.root.add(t.root); scene.things.push(t); this.move(t, 0); return t;
    }

    puffs(from, big) {
      const n = from.length * 9, pos = new Float32Array(n * 3), seed = new Float32Array(n * 4); let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < n; i++) { pos.set(from[i % from.length], i * 3); seed.set([rnd(), Math.floor(i / from.length) / 9 + rnd() * 0.05, Math.min(1.2, big * 0.4) * (0.8 + rnd() * 0.4), rnd()], i * 4); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
      const o = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: PUFF.vert, fragmentShader: PUFF.frag, uniforms: this.uni })); o.frustumCulled = false; return o;
    }

    /** Moves the parts that move. open is 0 to 1. */
    move(t, time) {
      const { m, bones } = t; if (t.still) time = 0;
      m.bones.forEach((name, i) => {
        const j = m.move[name], B = bones[i]; if (!j) { B.identity(); return; }
        const at = V3(j.at), ax = V3(j.axis), T = new THREE.Matrix4(), back = new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z); let a = 0, by = new THREE.Vector3();
        if (j.kind === 'spin') a = time * j.rate * Math.PI * 2;
        else if (j.kind === 'swing') a = ((j.amount * Math.PI) / 180) * (j.amount < 0 ? 0.5 - 0.5 * Math.cos((time / j.every) * 6.283) : Math.sin((time / j.every) * 6.283));
        else if (j.kind === 'open') { if (j.slide) by.copy(ax).multiplyScalar(j.amount * t.open); else a = ((j.amount * Math.PI) / 180) * t.open; }
        else if (j.kind === 'roll') { by.set(j.amount * t.open, 0, 0); a = (j.amount * t.open) / j.radius; }
        T.makeRotationAxis(ax, a); B.makeTranslation(at.x + by.x, at.y + by.y, at.z + by.z).multiply(T).multiply(back);
      });
    }

    /** A dwarf, from the looks page. */
    async dwarf(scene, model, { at = [0, 0, 0], turn = 0, pose = 'stand', beat = 0 } = {}) {
      if (!this.bodies.has(model.name)) this.bodies.set(model.name, build(model));
      const geo = await this.bodies.get(model.name), rig = new Rig(model), cell = window.DwarfLooks.find((l) => l.id === 'marker').atlas;
      if (!this.suit) { const c = document.createElement('canvas'), t = new THREE.CanvasTexture(c); c.width = c.height = 1024; const go = () => { const g = c.getContext('2d'); g.clearRect(0, 0, 1024, 1024); cell(g, 1024, 1024); t.needsUpdate = true; }; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; go(); document.fonts?.ready.then(go); this.suit = t; }
      const d = { dwarf: true, rig, pose, beat, root: new THREE.Group(), meshes: [], mats: this.dress(VERT, { uBones: { value: rig.mats }, uAtlas: { value: this.suit }, uWho: { value: (scene.things.length + 41) % 97 } }), m: { box: [[-0.6, 0, -0.5], [0.6, 1.5, 0.5]] } };
      d.root.position.set(...at); d.root.rotation.y = turn;
      const mesh = (g) => { const o = new THREE.Mesh(g, d.mats.look); o.frustumCulled = false; d.root.add(o); return o; };
      d.meshes.push(mesh(geo.solid)); if (geo.glass) { d.glass = mesh(geo.glass); d.glass.material = d.mats.glass; }
      scene.root.add(d.root); scene.things.push(d); return d;
    }

    /** A scene to put things in. floor: a height, or null for something that hangs in the air. */
    scene(o = {}) { return { root: new THREE.Scene(), things: [], floor: 0, radius: 1, haze: 0, back: 'alone', lamps: [], ...o }; }
    remove(scene, t) { scene.root.remove(t.root); scene.things.splice(scene.things.indexOf(t), 1); Object.values(t.mats).forEach((m) => m.dispose()); }

    light(scene, eye) {
      const L = [], W = new THREE.Vector3();
      for (const t of scene.things) { if (t.dwarf || t.still === 'dark') continue; t.root.updateMatrixWorld(); for (const [x, y, z, r, c] of t.m.lamps || []) { W.set(x, y, z).applyMatrix4(t.root.matrixWorld); L.push([W.x, W.y, W.z, r * 1.25 * t.root.scale.x, c, t.m.blink]); } }
      for (const l of scene.lamps) L.push(l);
      L.sort((a, b) => b[3] / (4 + Math.hypot(b[0] - eye.x, b[1] - eye.y, b[2] - eye.z)) - a[3] / (4 + Math.hypot(a[0] - eye.x, a[1] - eye.y, a[2] - eye.z)));
      for (let i = 0; i < LAMPS; i++) { const l = L[i], p = this.uni.uLamp.value[i], c = this.uni.uLampC.value[i]; if (!l) { p.set(0, -99, 0, 0.001); c.set(0, 0, 0); continue; } p.set(l[0], l[1], l[2], l[3] * (l[5] ? 0.4 + 0.6 * this.uni.uBlink.value : 1)); const q = new THREE.Color(l[4]); c.set(q.r, q.g, q.b); }
    }

    /** Draws into a plain 2D canvas instead, for a small picture. */
    snap(scene, canvas, o) {
      const w = canvas.width, h = canvas.height; if (!this.out || this.out.width !== w || this.out.height !== h) { this.out?.dispose(); this.out = new THREE.WebGLRenderTarget(w, h); }
      this.draw(scene, { ...o, w, h, out: this.out }); const px = new Uint8Array(w * h * 4), im = new ImageData(w, h); this.renderer.readRenderTargetPixels(this.out, 0, 0, w, h, px);
      for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      canvas.getContext('2d').putImageData(im, 0, 0);
    }

    fill(material, target, x, y, w, h) {
      const r = this.renderer; this.quad.material = material; r.setRenderTarget(target);
      if (!target) { r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.setScissorTest(true); } r.render(this.flat, this.cam); if (!target) r.setScissorTest(false);
    }

    /** One picture: view is 'look', 'grey' or 'mesh'; eye and aim are points; fov in degrees; pen is how wide a line is, 1 as usual. */
    draw(scene, { x = 0, y = 0, w, h, time = 0, eye, aim, fov = 30, view = 'look', dpr = 1, pen = 1, bloom = 0.5, sun = null, out = null }) {
      const r = this.renderer, u = this.uni, cam = this.cam, T = this.set(w, h), plain = view !== 'look';
      cam.fov = fov; cam.aspect = w / h; cam.position.copy(eye); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      u.uTime.value = time; u.uBlink.value = Math.sin(time * 5) > 0 ? 1 : 0.4; u.uEye.value.copy(eye); u.uSize.value.set(w, h); u.uHaze.value = plain ? 0 : scene.haze; u.uDeep.value = scene.back === 'camp' ? 1 : 0; u.uFloor.value = scene.floor === null ? -99 : scene.floor; u.uRadius.value = scene.radius;
      u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uL.value.set(...(sun || [-0.55, 0.95, 0.75])).normalize();
      for (const t of scene.things) if (t.dwarf) t.rig.pose(t.pose, time + t.beat, 0.03); else this.move(t, time + (t.still ? 0 : t.offset));
      this.light(scene, eye);
      const c = scene.middle || aim, s = scene.radius * (scene.back === 'camp' ? 1 : 1.55), S = this.sun; S.left = S.bottom = -s; S.right = S.top = s; S.far = s * 6; S.updateProjectionMatrix();
      S.position.copy(u.uL.value).multiplyScalar(s * 3).add(c); S.lookAt(c); S.updateMatrixWorld(); u.uSM.value.multiplyMatrices(S.projectionMatrix, S.matrixWorldInverse); u.uSpan.value = s * 2; u.uBias.value = Math.max(0.004, s * 0.0036);
      const wear = (k, glass) => { for (const t of scene.things) { for (const o of t.meshes) { o.material = t.mats[k]; o.visible = !(k === 'depth' && t.m.scene); } if (t.glass) t.glass.visible = glass; if (t.puff) t.puff.visible = glass && !plain; } };
      r.setClearColor(0x000000, 0); wear('depth', false); r.setRenderTarget(this.shade); r.clear(); r.render(scene.root, S);
      if (!plain) { wear('id', false); r.setRenderTarget(T.id); r.clear(); r.render(scene.root, cam); }
      this.quad.material = this.backs[plain ? 'grey' : scene.back]; r.setRenderTarget(T.main); r.clear(); r.render(this.flat, cam); wear(plain ? 'grey' : 'look', !plain); r.render(scene.root, cam);
      if (view === 'mesh') { wear('wire', false); r.render(scene.root, cam); }
      if (plain) { this.copy.uniforms.uFrom.value = T.main.texture; this.fill(this.copy, out, x, y, w, h); return; }
      const b = this.blur.uniforms, go = (from, to, sx, sy, cut) => { b.uFrom.value = from.texture; b.uStep.value.set(sx, sy); b.uCut.value = cut; this.fill(this.blur, to); };
      go(T.main, T.g1, 3 / w, 0, 1.0); go(T.g1, T.g2, 0, 4 / h, 0); go(T.g2, T.g1, 10 / w, 0, 0); go(T.g1, T.g2, 0, 10 / h, 0);
      const e = this.end.uniforms, d = eye.distanceTo(aim); e.uMain.value = T.main.texture; e.uId.value = T.id.texture; e.uDepth.value = T.id.depthTexture; e.uGlow.value = T.g2.texture; e.uBloom.value = bloom; e.uAt.value = d; e.uUnit.value = Math.max(0.34 * dpr, Math.min(w, h) * 0.00245) * pen;
      this.fill(this.end, out, x, y, w, h);
    }
  }
  World.UP = UP;
  window.DwarfWorld = World;
})();
