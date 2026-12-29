// The five looks: how each one shades the suit, what stands behind it, and what goes over the finished picture.
// glsl: helpers, then back() (the place, by ray), then surface() (the dwarf); finish() is the last pass.
(() => {
  // ------------------------------------------------------------------ lettering and patterns, painted into one picture
  const at = (g, w, h, [x, y, a, b]) => [x * w, (1 - y - b) * h, a * w, b * h];
  const word = (g, text, font, colour, [x, y, w, h], squash = 0.86) => {
    g.save(); g.font = `${h * 0.9}px ${font}`; g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const m = g.measureText(text), tall = m.actualBoundingBoxAscent, k = (w * 0.94) / m.width;
    g.translate(x + w / 2, y + h / 2); g.scale(k, (h * squash) / tall); g.fillText(text, 0, tall / 2); g.restore();
  };
  const cross = (g, back, line, [x, y, w, h]) => {
    g.fillStyle = back; g.fillRect(x, y, w, h); g.strokeStyle = line; g.lineWidth = w * 0.14;
    g.strokeRect(x + w * 0.07, y + h * 0.05, w * 0.86, h * 0.9);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h); g.moveTo(x + w, y); g.lineTo(x, y + h); g.stroke();
  };
  const meander = (g, back, line, [x, y, w, h], n = 8) => {
    g.fillStyle = back; g.fillRect(x, y, w, h); g.strokeStyle = line; g.lineWidth = h * 0.12; g.lineJoin = 'miter';
    const s = w / n, a = (u, v) => [x + s * u, y + h * v];
    for (let i = 0; i < n; i++) {
      g.beginPath();
      [[0, 0.86], [0, 0.14], [0.8, 0.14], [0.8, 0.68], [0.4, 0.68], [0.4, 0.42]].forEach(([u, v], j) => g[j ? 'lineTo' : 'moveTo'](...a(i + 0.1 + u, v)));
      g.stroke(); g.beginPath(); g.moveTo(...a(i + 0.04, 0.86)); g.lineTo(...a(i + 1.1, 0.86)); g.stroke();
    }
  };
  // one band that crosses over and under itself and has no end
  const knot = (g, line, [x, y, w, h]) => {
    g.save(); g.translate(x + w / 2, y + h / 2); g.scale(w / 2, h / 2); g.lineCap = 'butt';
    const p = (t) => [0.76 * Math.sin(2 * t), 0.76 * Math.sin(3 * t + 0.4)], N = 720;
    const piece = (from, to) => { g.beginPath(); for (let i = from; i <= to; i++) g[i === from ? 'moveTo' : 'lineTo'](...p((i / N) * Math.PI * 2)); };
    const run = (from, to) => { piece(from, to); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 0.34; g.strokeStyle = '#000'; g.stroke(); g.globalCompositeOperation = 'source-over'; g.strokeStyle = line; g.lineWidth = 0.2; g.stroke(); };
    run(0, N);
    // every second crossing is drawn again, so that the band goes over it
    const X = [];
    for (let i = 0; i < N; i++) for (let j = i + 12; j < N - (i < 12 ? 12 : 0); j++) { const a = p((i / N) * Math.PI * 2), b = p((j / N) * Math.PI * 2); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.0085 && !X.some((q) => Math.abs(q[0] - i) < 9 && Math.abs(q[1] - j) < 9)) X.push([i, j]); }
    X.flatMap(([i, j]) => [i, j]).sort((a, b) => a - b).forEach((i, k) => { if (k % 2) run(i - 17, i + 17); });
    g.lineWidth = 0.09; g.strokeStyle = line; g.strokeRect(-0.95, -0.95, 1.9, 1.9);
    g.restore();
  };
  const CELL = window.DwarfRig.CELL;
  const letters = (name, colour, xBack, xLine) => (g, w, h) => {
    word(g, name, '"Dela Gothic One", Impact, sans-serif', colour, at(g, w, h, CELL.decal));
    word(g, name, '"Dela Gothic One", Impact, sans-serif', colour, at(g, w, h, CELL.pack));
    cross(g, xBack, xLine, at(g, w, h, CELL.decal2));
  };

  // ------------------------------------------------------------------ shared by the two drawn looks
  const DRAWN = `/*figure*/
    // the grain of a marker: long streaks that run their own way on every piece
    float streak(float turn, float fine) {
      float a = vPart * 2.4 + turn; vec3 p = vObj; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy;
      return noise(p * vec3(88.0, 7.0, 60.0) * fine + vPart);
    }
    float pupil(float size) { vec3 d = normalize(vOn); return smoothstep(size, size - 0.05, acos(clamp(dot(d, normalize(vec3(0.0, -0.04, 1.0))), -1.0, 1.0))); }`;

  const LIT = `
    vec3 pbr(vec3 c, float rough, float metal, vec3 n, vec3 v, float ao, float s, vec3 sun) {
      vec3 f0 = mix(vec3(0.04), c, metal), d = c * (1.0 - metal), r = reflect(-v, n); float nl = max(dot(n, uL), 0.0), nv = max(dot(n, v), 0.0);
      vec3 f = fres(f0, nv, rough); float so = clamp(pow(nv + ao, 2.0 * rough + 0.2) - 1.0 + ao, 0.0, 1.0);
      return sun * s * (d * nl * 0.3183 + shine(n, v, uL, f0, rough)) + d * env(n, 1.0) * ao + env(r, rough) * f * so * (1.0 - rough * rough * 0.5);
    }`;
  const FILM = `vec3 film(vec3 c) { return srgb(clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0)); }`;

  const LOOKS = [];

  // ================================================================== 1. marker
  LOOKS.push({
    id: 'marker', name: 'Marker', line: 'The DW7 drawing, stood up in 3D', back: '#f6f4ee', dark: false, ink: true, light: [-0.55, 0.95, 0.75],
    atlas: letters('DW7', '#fc5a08', '#a9a9a9', '#2a2a2c'),
    glsl: `
      vec3 back(vec3 ro, vec3 rd, vec2 uv) {
        vec3 c = vec3(0.972, 0.966, 0.945) - (noise(vec3(uv * uSize * 0.55, 1.0)) - 0.5) * 0.018;
        if (rd.y < 0.0) {
          vec3 p = ro - rd * (ro.y / rd.y); float s = 1.0 - shadow(p, vec3(0, 1, 0), 0.02) * under(p.xz);
          vec2 q = mat2(0.82, 0.57, -0.57, 0.82) * p.xz;
          float hatch = noise(vec3(q.x * 5.0, q.y * 60.0, 2.0)) * 0.55 + noise(vec3(q.x * 9.0, q.y * 130.0, 5.0)) * 0.3;
          float m = smoothstep(0.62, 0.42, hatch + (1.0 - s) * 0.95) * smoothstep(1.6, 0.8, length(p.xz));
          c = mix(c, vec3(0.7, 0.705, 0.73), m * 0.85);
        }
        return c;
      }
      ${DRAWN}
      vec4 surface(vec3 n, vec3 v) {
        vec4 ink_ = texture2D(uAtlas, vUv); // before any branch, or Direct3D will not have it
        vec3 c = vCol.rgb; float g = streak(0.0, 1.0);
        if (IS(GLASS)) {
          float a = vObj.x * 0.75 + vObj.y * 0.66 + (noise(vObj * 26.0) - 0.5) * 0.012, w = abs(fract(a * 8.0) - 0.5);
          float k = smoothstep(0.1, 0.075, w) * step(0.42, noise(vec3(floor(a * 8.0 + 0.5), vObj.y * 9.0, 1.0))) * smoothstep(0.24, 0.3, noise(vObj * vec3(7.0, 7.0, 5.0)));
          k *= n.z > -2.0 ? 1.0 : 0.0; return vec4(vec3(0.42, 0.85, 0.98), 1.0) * k * 0.72;
        }
        if (IS(DECAL) || IS(DECAL2)) { vec4 t = ink_; if (t.a < 0.5) discard; c = t.rgb / max(t.a, 0.01); }
        float s = shadow(vPos, n, 0.012), l = dot(n, uL) * 0.9 + 0.1; if (IS(SKIN) || IS(HAIR) || IS(LINING)) s = max(s, 0.62); float t = min(l, s * 1.5 - 0.32) + (vAo - 0.75) * 0.7 + (fbm(vObj * 17.0) - 0.5) * 0.4 + (g - 0.5) * 0.16;
        float one = smoothstep(0.17, 0.12, t), two = smoothstep(-0.26, -0.31, t), pale = smoothstep(0.55, 0.9, min(c.r, min(c.g, c.b)));
        vec3 dim = mix(c * vec3(0.72, 0.67, 0.74), vec3(0.715, 0.72, 0.745), pale), deep = mix(c * vec3(0.5, 0.44, 0.56), vec3(0.52, 0.525, 0.56), pale);
        vec3 o = mix(c, dim, one * (0.86 + 0.14 * g)); o = mix(o, deep, two);
        o *= 1.0 - smoothstep(0.55, 0.62, g) * 0.045; // where two strokes lie over each other
        // slivers of paper the pen has missed, on the side of the light
        float miss = smoothstep(0.735, 0.76, streak(0.7, 0.8)) * smoothstep(0.45, 0.75, l) * (1.0 - one) * (IS(SKIN) || IS(HAIR) || IS(EYE) ? 0.0 : 1.0);
        o = mix(o, vec3(0.98), miss * 0.9);
        if (IS(SKIN) || IS(HAIR) || IS(LEATHER)) { o = mix(o, vec3(0.03, 0.04, 0.12), smoothstep(-0.16, -0.36, vBend) * 0.92); }
        if (IS(SKIN) || IS(HAIR)) o = mix(o, vec3(0.47, 0.72, 0.98), smoothstep(0.1, 0.3, vBend) * smoothstep(0.35, 0.6, l) * 0.55);
        if (IS(EYE)) o = mix(vec3(0.9, 0.95, 1.0), vec3(0.02, 0.03, 0.1), pupil(0.42));
        if (IS(LIGHT)) o = mix(c, vec3(1.0), smoothstep(0.72, 0.8, dot(n, normalize(uL + v * 0.6))) * 0.9);
        if (IS(FUR)) o = mix(o, c * 0.45, smoothstep(0.6, 0.68, noise(vObj * vec3(95.0, 16.0, 95.0))) * 0.7);
        return vec4(o, 1.0);
      }`,
    finish: `vec3 finish() {
      vec2 p = vAt * uSize, w = (vec2(noise(vec3(p / uUnit * 0.05, 1.0)), noise(vec3(p / uUnit * 0.05, 9.0))) - 0.5) * uUnit * 2.2; vec2 q = vAt + w / uSize;
      vec3 c = textureLod(uMain, q, 0.0).rgb; float k = noise(vec3(p / uUnit * 0.028, 4.0));
      return mix(c, vec3(0.045, 0.045, 0.06), ink(q, uUnit * (1.7 + 2.3 * k), 0.8));
    }`,
  });

  // ================================================================== 2. magenta deep
  LOOKS.push({
    id: 'magenta', name: 'Magenta deep', line: 'The DWVII drawing: hue does the shading', back: '#7a1470', dark: true, ink: true, light: [-0.5, 0.75, 0.85],
    atlas: (g, w, h) => { letters('DWVII', '#fff6ee', '#6d6a3c', '#23222a')(g, w, h); meander(g, '#e59a92', '#6a2f22', at(g, w, h, CELL.key)); },
    bows: (i) => (i ? [[0.03, -0.1, 0.17], [0.0, -0.05, -0.02]] : [[-0.1, -0.12, 0.26], [-0.2, 0.02, 0.0]]),
    glsl: `
      vec3 back(vec3 ro, vec3 rd, vec2 uv) {
        vec2 p = (uv - 0.5) * vec2(uSize.x / uSize.y, 1.0); float t = fbm(vec3(p * 7.0, 3.0)), g = noise(vec3(p.x * 46.0 + p.y * 14.0, p.y * 5.0, 2.0));
        vec3 c = mix(vec3(1.0, 0.72, 0.62), vec3(0.98, 0.3, 0.62), smoothstep(-0.05, 0.4, length(p * vec2(1.3, 0.8) - vec2(0.02, 0.08)) + (g - 0.5) * 0.12));
        vec2 e = (p + vec2(0.0, 0.3)) * vec2(1.0, 0.5); float er = length(e); vec2 en = e / max(er, 0.001);
        for (int i = 0; i < 5; i++) {
          float k = float(i), wall = 0.17 + k * 0.078 + 0.13 * noise(vec3(en * 3.4 + k * 9.0, k)) + 0.03 * noise(vec3(en * 17.0 + k * 5.0, k));
          float m = smoothstep(0.0, 0.004, er - wall + (g - 0.5) * 0.03);
          vec3 a = i == 0 ? vec3(0.95, 0.2, 0.6) : i == 1 ? vec3(0.83, 0.1, 0.56) : i == 2 ? vec3(0.64, 0.07, 0.55) : i == 3 ? vec3(0.44, 0.07, 0.49) : vec3(0.26, 0.05, 0.36);
          a *= 0.86 + 0.28 * step(0.5, g + (t - 0.5) * 0.7); a = mix(a, vec3(1.0, 0.5, 0.78), smoothstep(0.014, 0.0, er - wall + (g - 0.5) * 0.03) * m * 0.55);
          c = mix(c, a, m);
        }
        if (rd.y < 0.0) {
          vec3 q = ro - rd * (ro.y / rd.y); float r = length(q.xz), s = min(shadow(q, vec3(0, 1, 0), 0.02), 1.0) * under(q.xz), z = noise(vec3((q.x + uRoll.x) * 3.0, (q.z + uRoll.y) * 24.0, 8.0));
          vec3 a = mix(vec3(0.93, 0.24, 0.5), vec3(0.5, 0.07, 0.5), smoothstep(0.35, 1.7, r + (z - 0.5) * 0.7));
          a = mix(a, vec3(1.0, 0.62, 0.42), smoothstep(0.62, 0.7, z) * smoothstep(1.3, 0.5, r) * 0.6); a = mix(a, vec3(0.24, 0.03, 0.34), smoothstep(0.75, 0.45, s + (z - 0.5) * 0.4) * 0.92);
          c = mix(a, c, smoothstep(2.2, 3.4, r));
        }
        // specks of pen
        vec2 d = p * 34.0, f = fract(d) - 0.5; float h = hash(vec3(floor(d), 5.0));
        c = mix(c, vec3(1.0, 0.86, 0.95), step(0.95, h) * smoothstep(0.13, 0.09, length(f - (vec2(hash(vec3(floor(d), 1.0)), hash(vec3(floor(d), 2.0))) - 0.5) * 0.6)));
        return c;
      }
      ${DRAWN}
      vec4 surface(vec3 n, vec3 v) {
        vec4 ink_ = texture2D(uAtlas, vUv); // before any branch, or Direct3D will not have it
        vec4 key_ = texture2D(uAtlas, vec2(fract(vUv.x), vUv.y));
        vec3 c = vCol.rgb; float g = streak(0.0, 0.8), g2 = streak(1.1, 1.3), rimv = 1.0 - max(dot(n, v), 0.0);
        if (IS(GLASS)) { float a = vObj.x * 0.5 - vObj.y * 0.8 + vObj.z * 0.3, w = abs(fract(a * 6.0) - 0.5), k = smoothstep(0.07, 0.05, w) * step(0.5, noise(vec3(floor(a * 6.0 + 0.5), 1.0, vObj.x * 5.0))); return vec4(1.0, 0.84, 0.92, 1.0) * k * 0.5; }
        if (IS(KEY)) { c = key_.rgb; }
        if (IS(DECAL)) { vec4 t = ink_; if (t.a < 0.5) discard; return vec4(vec3(1.0, 0.97, 0.94) - (1.0 - smoothstep(0.1, 0.3, dot(n, uL))) * vec3(0.12, 0.25, 0.2), 1.0); }
        float s = shadow(vPos, n, 0.012), l = dot(n, uL) * 0.75 + 0.25;
        float t = min(l, s * 1.35 - 0.15) + (vAo - 0.8) * 0.9 + (g - 0.5) * 0.34 + (fbm(vObj * 9.0) - 0.5) * 0.22;
        // every step down changes the colour before it changes the light: yellow, orange, red, violet
        float dull = 1.0 - smoothstep(0.1, 0.45, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)));
        vec3 up = mix(mix(c, vec3(1.0, 0.45, 0.55), 0.3), mix(c, vec3(1.0, 0.95, 0.56), 0.42) + 0.04, smoothstep(0.18, 0.45, c.g)), d1 = c * vec3(0.93, 0.64, 0.66) + vec3(0.05, 0.0, 0.05), d2 = c * vec3(0.66, 0.32, 0.5) + vec3(0.09, 0.0, 0.11), d3 = c * vec3(0.3, 0.12, 0.3) + vec3(0.12, 0.01, 0.19);
        up = mix(up, mix(c, vec3(0.85, 0.62, 0.95), 0.34), dull);
        vec3 o = mix(c, up, smoothstep(0.72, 0.76, t)); o = mix(o, d1, smoothstep(0.42, 0.37, t)); o = mix(o, d2, smoothstep(0.12, 0.07, t)); o = mix(o, d3, smoothstep(-0.16, -0.21, t));
        o = mix(o, o * vec3(0.9, 0.8, 0.9), smoothstep(0.58, 0.63, g2) * 0.7);
        // the cave shines back from both sides
        o = mix(o, mix(vec3(1.0, 0.25, 0.68), c, 0.25), smoothstep(0.62, 0.72, rimv + (g - 0.5) * 0.2) * smoothstep(0.35, 0.1, t) * 0.75);
        // white pen, broken into dashes, along everything that sticks out
        float dash = step(0.52, noise(vObj * 42.0 + vPart)) * smoothstep(0.3, 0.42, vBend - (IS(RUBBER) ? 0.14 : 0.0)) * smoothstep(0.5, 0.6, l) * smoothstep(0.35, 0.5, s);
        if (!IS(SKIN) && !IS(EYE) && !IS(HAIR)) o = mix(o, vec3(1.0, 0.98, 0.95), dash * 0.95);
        if (IS(HOSE)) { float a = abs(fract(vUv.x * 30.0) - 0.5); o = mix(o, vec3(0.1, 0.05, 0.3), smoothstep(0.36, 0.4, a) * 0.9); o = mix(o, vec3(1.0), smoothstep(0.72, 0.8, dot(n, normalize(uL + v))) * smoothstep(0.34, 0.3, a)); }
        if (IS(SKIN) || IS(HAIR) || IS(EYE)) {
          o = mix(vec3(0.27, 0.03, 0.2), vec3(0.86, 0.16, 0.3), smoothstep(0.0, 0.5, l + (vAo - 0.7) * 0.8 + (g - 0.5) * 0.2)); o = mix(o, vec3(1.0, 0.56, 0.5), smoothstep(0.62, 0.68, l + (vAo - 0.7) * 0.8 + vBend * 0.5));
          o = mix(o, vec3(0.13, 0.0, 0.1), smoothstep(-0.14, -0.34, vBend) * 0.9); if (IS(EYE)) o = mix(vec3(1.0, 0.8, 0.72), vec3(0.1, 0.0, 0.08), pupil(0.45));
        }
        if (IS(LIGHT)) o = mix(c, vec3(1.0), smoothstep(0.6, 0.7, dot(n, normalize(uL + v)) - 0.22));
        if (IS(SCREEN)) o = mix(mix(vec3(0.42, 0.36, 0.55), vec3(0.72, 0.64, 0.8), step(0.5, g)), vec3(1.0, 0.85, 0.95), step(0.8, fract((vObj.x + vObj.y * 1.6) * 16.0)) * 0.7);
        return vec4(o, 1.0);
      }`,
    finish: `vec3 finish() {
      vec2 p = vAt * uSize, w = (vec2(noise(vec3(p / uUnit * 0.06, 1.0)), noise(vec3(p / uUnit * 0.06, 9.0))) - 0.5) * uUnit * 1.8, q = vAt + w / uSize;
      vec3 c = textureLod(uMain, q, 0.0).rgb; float k = noise(vec3(p / uUnit * 0.035, 4.0));
      c = mix(c, vec3(0.075, 0.02, 0.09), ink(q, uUnit * (1.4 + 1.9 * k), 0.75));
      return c + (noise(vec3(p * 0.9, 3.0)) - 0.5) * 0.03;
    }`,
  });

  // ================================================================== 3. hard vacuum
  LOOKS.push({
    id: 'vacuum', name: 'Hard vacuum', line: 'The same suit, built and worn for thirty years', back: '#08090b', dark: true, light: [-0.75, 0.62, 0.62], glow: 1.1,
    atlas: letters('DW7', '#c4511c', '#77787a', '#26272a'),
    glsl: `
      const vec3 SUN = vec3(6.4, 6.0, 5.4);
      vec3 env(vec3 d, float r) { // black above, lit dust below, and one lamp of the lander behind the camera
        vec3 dust = vec3(0.145, 0.138, 0.128) * SUN * 0.2; float w = 0.04 + r * 0.7;
        vec3 c = mix(dust, vec3(0.012, 0.013, 0.016), smoothstep(-w, w, d.y));
        float a = smoothstep(0.32 + r * 0.6, 0.18 - r * 0.2, abs(d.x - 0.42)) * smoothstep(0.3 + r * 0.6, 0.12 - r * 0.2, abs(d.y - 0.42)) * step(0.0, d.z + r);
        return c + vec3(0.8, 0.92, 1.1) * a * mix(1.5, 0.22, r);
      }
      float dunes(vec2 p) {
        float h = fbm(vec3(p * 1.7, 0.0)) * 0.11 + fbm(vec3(p * 9.0, 4.0)) * 0.026;
        for (int i = 0; i < 2; i++) { float k = i == 0 ? 2.3 : 7.0; vec2 q = p * k + float(i) * 4.7, c = floor(q); float z = hash(vec3(c, 7.0)), r = length(fract(q) - 0.5 - (vec2(hash(vec3(c, 1.0)), hash(vec3(c, 2.0))) - 0.5) * 0.4) / (0.12 + 0.16 * z); // small craters
          h += step(i == 0 ? 0.45 : 0.8, z) * (smoothstep(1.0, 0.0, r) * -0.075 + 0.03 * smoothstep(0.45, 0.0, abs(r - 1.05))) * (i == 0 ? 1.0 : 0.3); }
        return h;
      }
      vec3 back(vec3 ro, vec3 rd, vec2 uv) {
        if (rd.y < -0.004) {
          vec3 p = ro - rd * (ro.y / rd.y); float r = length(p.xz), e = 0.012 + r * 0.004;
          vec2 g = p.xz + uRoll; float a = dunes(g), k = smoothstep(9.0, 2.0, r), pit = fbm(vec3(g * 40.0, 2.0));
          vec3 n = normalize(vec3((a - dunes(g + vec2(e, 0))) / e, 1.0 / (0.4 + 0.6 * k), (a - dunes(g + vec2(0, e))) / e));
          float s = shadow(p, vec3(0, 1, 0), 0.012), l = max(dot(n, uL), 0.0);
          vec3 c = vec3(0.135, 0.129, 0.12) * (0.75 + 0.5 * pit) * (SUN * 0.3183 * l * s + env(vec3(0, 1, 0), 1.0) * 2.0 + 0.012) * mix(1.0, under(p.xz), 0.65);
          return mix(c, vec3(0.085, 0.082, 0.078), smoothstep(5.0, 16.0, r));
        }
        float az = rd.x / -rd.z, hill = 0.012 + 0.05 * noise(vec3(az * 9.0, 3.0, 0.0)) * smoothstep(0.02, 0.2, abs(az + 0.02)) + 0.008 * fbm(vec3(az * 60.0, 1.0, 0.0));
        if (rd.y < hill) return vec3(0.105, 0.1, 0.093) * (0.55 + 0.75 * fbm(vec3(az * 70.0, rd.y * 160.0, 2.0))) * mix(1.15, 0.5, smoothstep(-0.2, 0.25, az)) * smoothstep(-0.03, hill, rd.y + 0.02);
        vec3 c = vec3(0.0015, 0.0018, 0.0026);
        vec3 q = rd * 210.0, f = fract(q) - 0.5; float h = hash(floor(q)); c += vec3(0.9, 0.95, 1.0) * smoothstep(0.985, 1.0, h) * smoothstep(0.34, 0.0, length(f)) * 0.8;
        // a world with a ring of weather, low over the hills
        vec2 d = (rd.xy / -rd.z - vec2(0.115, 0.11)) / 0.075; float r = length(d);
        if (r < 1.0) { vec3 n = vec3(d, sqrt(1.0 - r * r)); float l = max(dot(n, normalize(vec3(-0.75, 0.35, 0.25))), 0.0), b = fbm(vec3(n.x * 2.0 + n.y, n.y * 9.0, 1.0)); c = mix(vec3(0.3, 0.16, 0.09), vec3(0.75, 0.55, 0.38), b) * l * 1.3; }
        return c;
      }
      ${LIT}
      /*figure*/
      vec4 surface(vec3 n, vec3 v) {
        vec4 ink_ = texture2D(uAtlas, vUv); // before any branch, or Direct3D will not have it
        vec3 c = lin(vCol.rgb); float ao = vAo * vAo, s = shadow(vPos, n, 0.006), rough = 0.6, metal = 0.0, dust = 0.0, px = fwidth(vObj.y) + fwidth(vObj.x);
        float f1 = fbm(vObj * 11.0), f2 = fbm(vObj * 48.0), f3 = noise(vObj * 190.0); vec3 glow = vec3(0.0);
        bool inside = IS(SKIN) || IS(HAIR) || IS(HAIRMASS) || IS(EYE) || IS(LINING) || (vObj.y > 1.1 && length(vObj.xz) < 0.23 && (IS(LEATHER) || IS(METAL)));
        if (IS(GLASS)) {
          vec3 r = reflect(-v, n); float k = 0.045 + 0.95 * pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 4.0), smear = smoothstep(0.5, 0.8, fbm(vObj * vec3(9.0, 30.0, 9.0)));
          vec3 o = (env(r, 0.05) * k * 2.2 + SUN * s * (shine(n, v, uL, vec3(0.05), 0.12) + smear * 0.006)) * vec3(1.0, 0.86, 0.62);
          return vec4(o, 0.1 + smear * 0.05);
        }
        if (IS(CLOTH) || IS(FUR)) {
          float w = smoothstep(0.0035, 0.0009, px); vec3 q = vObj * 1250.0;
          n = bump(n, (f2 - 0.5) * 0.0045 + f1 * 0.004 + (sin(q.x + q.z) * sin(q.y)) * 0.00016 * w); c *= 0.72 + 0.5 * f1; rough = 0.92;
          if (IS(FUR)) { vec3 fq = vObj * vec3(170.0, 30.0, 170.0) + (f1 - 0.5) * 9.0; float h = noise(fq) * 0.6 + noise(fq * 2.7) * 0.4; n = bump(n, h * 0.0022); c *= 0.4 + 1.2 * h; rough = 0.75; }
        } else if (IS(PAINT)) {
          // the paint goes first where things knock against it: edges, then speckles
          float wear = smoothstep(0.17, 0.3, vBend * (0.55 + f1 * 0.9) + (f2 - 0.5) * 0.5 + (f3 - 0.5) * 0.1) + smoothstep(0.735, 0.75, f2) * 0.8;
          wear = clamp(wear, 0.0, 1.0); float edge = smoothstep(0.0, 0.4, wear) * (1.0 - smoothstep(0.4, 1.0, wear));
          n = bump(n, -wear * 0.0009 + f1 * 0.0007); rough = mix(0.36 + f2 * 0.22, 0.42, wear); metal = wear * 0.9;
          c = mix(c * (0.84 + 0.25 * f1), vec3(0.3, 0.295, 0.285) * (0.6 + f2 * 0.6), wear); c = mix(c, vec3(0.2, 0.17, 0.12), edge * 0.35);
          float run = noise(vec3(vObj.x * 60.0, vObj.y * 5.0, vObj.z * 60.0)); c *= 1.0 - smoothstep(0.62, 0.8, run) * 0.2;
        } else if (IS(METAL)) { metal = 1.0; rough = 0.34 + f2 * 0.3; c = c * 0.62 + 0.03; n = bump(n, f2 * 0.0008); c *= 0.75 + 0.45 * f1; }
        else if (IS(RUBBER)) { rough = 0.62 + f2 * 0.2; n = bump(n, f3 * 0.0006 * smoothstep(0.004, 0.001, px) + f2 * 0.0012); c *= 0.8 + 0.4 * f1; }
        else if (IS(LEATHER)) { rough = 0.62; n = bump(n, f2 * 0.0022); c *= 0.6 + 0.8 * f2; }
        else if (IS(DECAL) || IS(DECAL2)) { vec4 t = ink_; if (t.a < 0.5 || f2 > 0.62) discard; c = lin(t.rgb / max(t.a, 0.01)) * (0.7 + 0.5 * f1); rough = 0.5; }
        else if (IS(LIGHT)) { float on = 0.5 + 0.5 * step(0.12, fract(uTime * 0.55 + vPart * 0.31)); glow = c * (vPart < 30.0 ? on : 1.0) * (0.7 + 1.5 * pow(max(dot(n, v), 0.0), 2.0)) * 1.5; rough = 0.15; c *= 0.3; }
        if (inside) {
          // two small lamps under the rim of the visor
          vec3 on = normalize(vOn), o = vec3(0.0); float wrap = IS(SKIN) ? 0.35 : 0.1; vec3 hn = on;
          if (IS(SKIN)) { hn = normalize(on + (vec3(noise(vObj * 300.0), noise(vObj * 300.0 + 9.0), 0.5) - 0.5) * 0.35); c = mix(c, c * vec3(1.25, 0.62, 0.52), smoothstep(0.5, 0.75, fbm(vObj * 22.0)) * 0.6 + smoothstep(0.03, 0.0, length(vObj - vec3(0.0, 1.205, 0.13)) - 0.03) * 0.5); c *= 0.7 + 0.5 * f3 * f2 * 2.0; }
          if (IS(HAIR)) { float h = noise(vObj * vec3(420.0, 24.0, 420.0)); c *= 0.4 + 1.0 * h; hn = normalize(on + (h - 0.5) * 0.7); }
          if (IS(EYE)) { vec3 d = normalize(vOn); float a = acos(clamp(dot(d, normalize(vec3(0.0, -0.05, 1.0))), -1.0, 1.0)); c = mix(vec3(0.62, 0.55, 0.5), mix(vec3(0.1, 0.17, 0.24), vec3(0.25, 0.4, 0.5), noise(vec3(atan(d.y, d.x) * 9.0, 1.0, 1.0))) * smoothstep(0.42, 0.33, a), smoothstep(0.42, 0.39, a)) * smoothstep(0.15, 0.18, a); }
          for (int i = 0; i < 2; i++) { vec3 d = vec3(i == 0 ? -0.15 : 0.15, i == 0 ? 1.13 : 1.4, 0.2) - vObj; float q = dot(d, d); d *= inversesqrt(q); float l = clamp((dot(hn, d) + wrap) / (1.0 + wrap), 0.0, 1.0);
            vec3 lamp = (i == 0 ? vec3(1.0, 0.72, 0.42) : vec3(0.75, 0.86, 1.0)) * (i == 0 ? 0.05 : 0.036) / (q + 0.006); o += lamp * (c * mix(vec3(l), pow(vec3(l), vec3(0.75, 1.15, 1.25)), wrap) + shine(hn, normalize(vec3(0.0, 1.27, 1.6) - vObj), d, vec3(0.03), IS(EYE) ? 0.12 : 0.48) * 0.5); }
          return vec4(o * (0.25 + 0.75 * vAo) + c * SUN * 0.16 * max(dot(n, uL), 0.0) * s, 1.0);
        }
        // dust: thick on the boots, thin on everything that faces up
        dust = clamp(smoothstep(0.62, 0.02, vObj.y + (f1 - 0.5) * 0.45) * 0.85 + smoothstep(0.55, 1.0, n.y) * 0.32 * f1 + (1.0 - ao) * 0.3, 0.0, 0.92) * (0.55 + 0.45 * smoothstep(0.35, 0.6, f2));
        c = mix(c, vec3(0.17, 0.16, 0.145), dust * 0.8); rough = mix(rough, 0.95, dust); metal *= 1.0 - dust;
        return vec4(pbr(c, rough, metal, n, v, ao, s, SUN) + glow, 1.0);
      }`,
    finish: `${FILM}
      vec3 finish() {
        vec3 c = textureLod(uMain, vAt, 0.0).rgb + textureLod(uGlow, vAt, 0.0).rgb * 0.55; vec2 d = vAt - 0.5;
        c = film(c * 1.05 * (1.0 - dot(d, d) * 0.75)); return c + (hash(vec3(gl_FragCoord.xy, fract(uTime) * 60.0)) - 0.5) * 0.022;
      }`,
  });

  // ================================================================== 4. blister pack
  const card = (g, w, h) => {
    const big = '"Dela Gothic One", Impact, sans-serif', k = w / 1000;
    g.fillStyle = '#17246b'; g.fillRect(0, 0, w, h);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) { g.fillStyle = ['#ffffff', '#ffd84a', '#8fd0ff'][i % 3]; g.beginPath(); g.arc(rnd() * w, rnd() * h, (0.8 + rnd() * rnd() * 5) * k, 0, 7); g.fill(); }
    const cx = w * 0.5, cy = h * 0.58;
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; g.fillStyle = i % 2 ? '#ff8a1c' : '#ffc02e'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * w * 0.62, cy + Math.sin(a) * w * 0.62); g.lineTo(cx + Math.cos(a + 0.286) * w * 0.62, cy + Math.sin(a + 0.286) * w * 0.62); g.fill(); }
    const f = g.createRadialGradient(cx, cy, 0, cx, cy, w * 0.5); f.addColorStop(0, '#fff6c8'); f.addColorStop(0.5, 'rgba(255,220,110,.75)'); f.addColorStop(1, 'rgba(255,170,40,0)'); g.fillStyle = f; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e3201b'; g.beginPath(); g.moveTo(0, h * 0.075); g.lineTo(w, h * 0.045); g.lineTo(w, h * 0.215); g.lineTo(0, h * 0.25); g.fill();
    g.save(); g.transform(1, -0.036, -0.12, 1, 0, 0);
    g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const line = (t, x, y, size, fill, edge, lw, max) => { g.font = `${size}px ${big}`; const m = Math.min(1, max / g.measureText(t).width); g.save(); g.translate(x, y); g.scale(m, 1); g.strokeStyle = edge; g.lineWidth = lw; g.strokeText(t, 0, 0); g.fillStyle = fill; g.fillText(t, 0, 0); g.restore(); };
    line('DW7', w * 0.325, h * 0.168, 178 * k, '#ffdd1f', '#17246b', 26 * k, w * 0.42);
    line('POWER HAMMER', w * 0.79, h * 0.148, 46 * k, '#ffffff', '#17246b', 13 * k, w * 0.4);
    line('SWINGS!', w * 0.79, h * 0.198, 46 * k, '#ffffff', '#17246b', 13 * k, w * 0.4);
    g.restore();
    g.fillStyle = '#ffdd1f'; g.fillRect(0, h * 0.965, w, h * 0.035);
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(w / 2 - 34 * k, h * 0.032, 17 * k, 0, 7); g.arc(w / 2 + 34 * k, h * 0.032, 17 * k, 0, 7); g.rect(w / 2 - 34 * k, h * 0.032 - 17 * k, 68 * k, 34 * k); g.fill(); g.globalCompositeOperation = 'source-over';
  };
  card.size = [1024, 1186];
  LOOKS.push({
    id: 'blister', name: 'Blister pack', line: 'The suit as a plastic toy from 1983', back: '#d9d4c6', dark: false, light: [-0.5, 0.85, 0.95], glow: 1.4,
    atlas: letters('DW7', '#ff6a13', '#9aa0a8', '#2b2d33'), card, frame: { y: 0.92, tall: 2.14, wide: 1.78 },
    glsl: `
      const vec3 SUN = vec3(2.9, 2.8, 2.65);
      vec3 env(vec3 d, float r) { // a shop: strip lights above, a bright window on the left, a pale floor
        float w = 0.05 + r * 0.6; vec3 c = mix(vec3(0.34, 0.3, 0.26), vec3(0.5, 0.52, 0.56), smoothstep(-w, w, d.y));
        float win = smoothstep(0.34 + r * 0.6, 0.27 - r * 0.25, abs(d.x + 0.55)) * smoothstep(0.42 + r * 0.6, 0.34 - r * 0.25, abs(d.y - 0.42)) * smoothstep(-r, 0.1, d.z);
        float bar = smoothstep(0.09 + r * 0.5, 0.05 - r * 0.2, abs(d.x + 0.55)) * (1.0 - r); win *= 1.0 - bar * 0.75;
        float top = smoothstep(0.12 + r * 0.6, 0.07 - r * 0.2, abs(d.z - 0.25)) * smoothstep(0.55, 0.75, d.y);
        return c + vec3(1.0, 0.99, 0.95) * (win * mix(2.3, 0.35, r) + top * mix(2.6, 0.4, r));
      }
      vec3 back(vec3 ro, vec3 rd, vec2 uv) {
        // the card stands behind him, on a white shelf
        vec3 w = vec3(0.62, 0.6, 0.55) * (1.0 - 0.25 * length(uv - 0.5)); float t = (-0.62 - ro.z) / rd.z; vec3 p = ro + rd * t; vec2 q = vec2(p.x / 1.9 + 0.5, p.y / 2.2), qx = dFdx(q), qy = dFdy(q);
        if (t > 0.0 && p.y > 0.0) {
          float k = min(min(q.x, 1.0 - q.x), min(q.y * 1.16, (1.0 - q.y) * 1.16));
          if (k > 0.0) { vec4 a = textureGrad(uCard, q, qx, qy); if (a.a > 0.5) { w = lin(a.rgb / a.a) * (0.5 + 0.55 * shadow(p, vec3(0, 0, 1), 0.05)) * mix(0.86, 1.0, smoothstep(0.0, 0.004, k)); w += 0.035 * smoothstep(0.3, 0.8, fbm(vec3(q * 3.0, 1.0))); } }
          else w *= 0.86 + 0.14 * smoothstep(0.0, 0.05, -k);
        }
        t = -ro.y / rd.y;
        if (rd.y < 0.0) { vec3 f = ro + rd * t; if (f.z > -0.62) {
          w = vec3(0.7, 0.68, 0.63) * (0.45 + 0.6 * shadow(f, vec3(0, 1, 0), 0.05)) * under(f.xz); vec3 r = reflect(rd, vec3(0, 1, 0)); float h = (-0.62 - f.z) / r.z; vec3 m = f + r * h; vec2 q = vec2(m.x / 1.9 + 0.5, m.y / 2.2);
          vec4 a = textureLod(uCard, q, 3.5); if (h > 0.0 && abs(q.x - 0.5) < 0.5) w = mix(w, lin(a.rgb), 0.16 * smoothstep(0.5, 0.0, q.y)); } }
        return w;
      }
      ${LIT}
      /*figure*/
      vec4 surface(vec3 n, vec3 v) {
        vec4 ink_ = texture2D(uAtlas, vUv); // before any branch, or Direct3D will not have it
        vec3 c = lin(vCol.rgb); float ao = vAo, s = shadow(vPos, n, 0.02), rough = 0.2, metal = 0.0; vec3 glow = vec3(0.0);
        if (IS(GLASS)) { vec3 r = reflect(-v, n); float k = 0.06 + 0.9 * pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 4.0); vec3 o = env(r, 0.02) * k * 1.3 + SUN * s * shine(n, v, uL, vec3(0.05), 0.1); return vec4(o + vec3(0.01, 0.05, 0.07), 0.1); }
        if (IS(DECAL) || IS(DECAL2)) { vec4 t = ink_; if (t.a < 0.5) discard; c = lin(t.rgb / max(t.a, 0.01)); rough = 0.35; }
        if (IS(RUBBER)) rough = 0.42; if (IS(CLOTH)) rough = 0.3; if (IS(FUR) || IS(HAIR) || IS(HAIRMASS) || IS(LEATHER)) rough = 0.36;
        if (IS(METAL)) { metal = 0.75; rough = 0.2; c = c * 0.7 + 0.12; }
        if (IS(EYE)) { float a = acos(clamp(dot(normalize(vOn), normalize(vec3(0.0, -0.04, 1.0))), -1.0, 1.0)); c = mix(vec3(0.85), vec3(0.03, 0.05, 0.12), smoothstep(0.46, 0.42, a)); }
        if (IS(LIGHT)) { glow = c * 0.35; rough = 0.08; }
        n = bump(n, (fbm(vObj * 26.0) - 0.5) * 0.0008);
        // where the two halves of the mould met
        float seam = abs(vObj.z + 0.012); if (IS(PAINT) || IS(CLOTH) || IS(RUBBER) || IS(SKIN)) n = bump(n, smoothstep(0.0022, 0.0004, seam) * 0.0007);
        // plastic lets a little light in: shadows keep their colour
        vec3 o = pbr(c, rough, metal, n, v, ao, s, SUN); float wrap = clamp((dot(n, uL) + 0.5) / 1.5, 0.0, 1.0) - max(dot(n, uL), 0.0);
        o += c * c * (1.0 - metal) * SUN * 0.3 * (wrap * 0.9 + (1.0 - s) * 0.12) * ao;
        return vec4(o + glow, 1.0);
      }`,
    finish: `${FILM} vec3 finish() { return film((textureLod(uMain, vAt, 0.0).rgb + textureLod(uGlow, vAt, 0.0).rgb * 0.12) * 0.92); }`,
  });

  // ================================================================== 5. forge iron
  LOOKS.push({
    id: 'forge', name: 'Forge iron', line: 'The suit as dwarves would have built it', back: '#120d0b', dark: true, light: [-0.7, 0.85, 0.6], glow: 0.9,
    atlas: (g, w, h) => knot(g, '#ffffff', at(g, w, h, CELL.knot)),
    bows: (i) => { const s = i ? -1 : 1; return [[0.06 * s, 0.09, 0.06], [0.2 * s, -0.02, 0.05]]; },
    glsl: `
      const vec3 SUN = vec3(4.6, 4.5, 4.4);
      float flick() { return 0.86 + 0.14 * sin(uTime * 7.0) * sin(uTime * 4.3 + 1.0) + 0.06 * sin(uTime * 17.0); }
      vec3 env(vec3 d, float r) { // cold daylight from a shaft above, molten iron low behind him on both sides
        vec3 c = mix(vec3(0.075, 0.042, 0.028), vec3(0.055, 0.07, 0.09), smoothstep(-0.3 - r, 0.5 + r, d.y));
        c += vec3(0.62, 0.78, 0.95) * smoothstep(0.42 + r * 0.6, 0.3 - r * 0.3, length(d.xz - vec2(-0.32, 0.25))) * step(0.0, d.y + r) * mix(1.5, 0.22, r);
        float a = smoothstep(0.42 + r * 0.8, 0.2 - r * 0.3, abs(abs(d.x) - 0.8)) * smoothstep(0.34 + r * 0.6, 0.08 - r * 0.2, abs(d.y + 0.02)) * smoothstep(0.75, -0.25, d.z);
        return c + vec3(2.7, 0.72, 0.13) * a * mix(0.8, 0.2, r) * flick();
      }
      vec3 hall(vec2 p) {
        // p: metres across and up on a wall six metres back
        float glowx = exp(-pow(abs(p.x), 2.0) * 0.32), y = p.y; vec3 c = mix(vec3(0.5, 0.13, 0.025), vec3(0.018, 0.016, 0.02), smoothstep(-0.2, 2.6, y + abs(p.x) * 0.3)) * (0.5 + glowx);
        c *= 0.75 + 0.5 * fbm(vec3(p * 1.1, uTime * 0.05));
        for (int i = 0; i < 2; i++) { float k = float(i), gap = 1.9 + k * 0.75, x = abs(mod(p.x + gap * 0.5, gap) - gap * 0.5), w = 0.3 + 0.16 * k + 0.1 * smoothstep(2.2, 3.4, y) + 0.1 * smoothstep(0.4, 0.0, y), m = smoothstep(0.02, 0.0, abs(x - gap * 0.5) - w);
          float seam = smoothstep(0.03, 0.0, abs(fract(y * 1.4 + k * 0.3) - 0.5) - 0.47); vec3 a = mix(vec3(0.12, 0.035, 0.012), vec3(0.012, 0.011, 0.013), smoothstep(-0.2, 1.7, y)) * (0.6 + 0.6 * k) * (1.0 - 0.0 * seam);
          a += vec3(0.5, 0.13, 0.025) * smoothstep(0.05, 0.0, w - abs(x - gap * 0.5)) * smoothstep(2.4, 0.2, y) * (1.0 - k * 0.4); c = mix(c, a, m); }
        return c * flick();
      }
      vec3 back(vec3 ro, vec3 rd, vec2 uv) {
        float t = -ro.y / rd.y;
        if (rd.y < 0.0 && ro.z + rd.z * t > -5.0) {
          vec3 p = ro + rd * t; vec2 fl = p.xz + uRoll, q = fl * 1.35, f = fract(q + vec2(0.5 * mod(floor(q.y), 2.0), 0.0)) - 0.5; float joint = smoothstep(0.47, 0.5, max(abs(f.x), abs(f.y))), g = fbm(vec3(fl * 6.0, 1.0)), r = length(p.xz);
          vec3 a = vec3(0.075, 0.066, 0.06) * (0.55 + 0.9 * g) * (1.0 - 0.75 * joint); float s = shadow(p, vec3(0, 1, 0), 0.04);
          vec3 c = a * (SUN * 0.3183 * uL.y * s * smoothstep(2.6, 0.4, r) + env(vec3(0, 1, 0), 1.0) + vec3(1.6, 0.42, 0.08) * flick() * (0.12 + 0.55 * smoothstep(0.5, -4.0, p.z))) * under(p.xz);
          vec3 m = reflect(rd, normalize(vec3((g - 0.5) * 0.12, 1.0, (fbm(vec3(fl.yx * 6.0, 4.0)) - 0.5) * 0.12))); float z = (-6.0 - p.z) / m.z; if (z > 0.0) c += hall((p + m * z).xy) * 0.32 * (1.0 - joint) * (0.4 + g) * smoothstep(0.5, 3.0, length(p.xz - vec2(0.0, 1.6)));
          return c;
        }
        return hall((ro + rd * ((-6.0 - ro.z) / rd.z)).xy);
      }
      ${LIT}
      /*figure*/
      vec4 surface(vec3 n, vec3 v) {
        vec4 ink_ = texture2D(uAtlas, vUv); // before any branch, or Direct3D will not have it
        vec3 c = lin(vCol.rgb); float ao = vAo * vAo, s = shadow(vPos, n, 0.02), rough = 0.45, metal = 1.0, f1 = fbm(vObj * 13.0), f2 = fbm(vObj * 55.0); vec3 glow = vec3(0.0);
        if (IS(KNOT)) { vec4 t = ink_; if (t.a < 0.45) discard; c = vec3(0.5, 0.27, 0.1); rough = 0.34; }
        else if (IS(METAL)) {
          bool gold = c.r > c.b * 2.0; float e = rim(), wide = max(vEdge.x, max(vEdge.y, vEdge.z));
          float worn = smoothstep(0.001 + max(f2 - 0.38, 0.0) * 0.013, 0.0004, e) * smoothstep(0.02, 0.05, wide) * smoothstep(0.4, 0.55, f1 + f2 * 0.3); n = bump(n, f2 * 0.0011 + f1 * 0.0012);
          if (gold) { rough = 0.33 + f2 * 0.25; c = mix(c, vec3(0.055, 0.105, 0.08), smoothstep(0.62, 0.35, vAo + (f1 - 0.5) * 0.7) * 0.75); c = mix(c, vec3(0.95, 0.62, 0.3), worn * 0.7); }
          else { rough = 0.4 + f1 * 0.3; c = c * 1.75 * (0.6 + 0.7 * f1); c = mix(c, vec3(0.16, 0.062, 0.026), smoothstep(0.56, 0.72, f1 + (1.0 - vAo) * 0.25) * 0.6); c = mix(c, vec3(0.46, 0.45, 0.44), worn * 0.7); rough = mix(rough, 0.4, worn); }
        } else { metal = 0.0; rough = 0.85;
          if (IS(CLOTH)) { n = bump(n, sin(vObj.x * 900.0) * sin(vObj.y * 900.0) * 0.00025 + f2 * 0.002); c *= 0.7 + 0.6 * f2; }
          if (IS(FUR)) { float h = noise(vObj * vec3(120.0, 22.0, 120.0)); c *= 0.4 + 1.2 * h; }
          if (IS(LEATHER)) { rough = 0.6; c *= 0.6 + 0.8 * f2; } if (IS(HOSE)) { rough = 0.4; n = bump(n, abs(fract(vUv.x * 24.0) - 0.5) * 0.012); }
          if (IS(LINING)) return vec4(vec3(0.004, 0.0025, 0.002), 1.0); }
        if (IS(LIGHT)) { float h = fbm(vObj * vec3(22.0, 14.0, 22.0) - vec3(0.0, uTime * 1.3, 0.0)); glow = mix(vec3(1.5, 0.16, 0.015), vec3(5.5, 2.5, 0.55), smoothstep(0.3, 0.7, h)) * flick(); if (vFine > 0.5) glow = vec3(6.0, 2.4, 0.5); return vec4(glow, 1.0); }
        vec3 o = pbr(c, rough, metal, n, v, ao, s, SUN);
        // the furnace in his chest lights his beard, his arms and the ground from in front
        vec3 on = normalize(vOn), f0 = mix(vec3(0.04), c, metal), base = c * (1.0 - metal * 0.75);
        for (int i = 0; i < 2; i++) { vec3 d = vec3(i == 0 ? -0.17 : 0.17, 0.79, 0.37) - vObj; float q = dot(d, d); d *= inversesqrt(q); o += vec3(1.0, 0.3, 0.05) * flick() * 0.055 / (q + 0.012) * clamp(dot(on, d) + 0.15, 0.0, 1.0) * (base + f0 * 0.5) * vAo; }
        return vec4(o + glow, 1.0);
      }`,
    finish: `${FILM}
      vec3 finish() { vec2 d = vAt - 0.5; vec3 c = textureLod(uMain, vAt, 0.0).rgb + textureLod(uGlow, vAt, 0.0).rgb * vec3(0.9, 0.62, 0.42); c = film(c * 1.35 * (1.0 - dot(d, d) * 0.9)); return c + (hash(vec3(gl_FragCoord.xy, fract(uTime) * 60.0)) - 0.5) * 0.018; }`,
    motes: [
      { n: 44, size: 0.2, from: 'smoke', add: false, glsl: {
        path: `vec3 path(vec3 at, vec4 a, inout float size) { float t = fract(uTime * 0.16 + a.x); vec3 p = (modelMatrix * uBones[1] * vec4(at, 1.0)).xyz; size = 0.35 + t * 2.4; vTint = vec4(mix(vec3(0.24, 0.07, 0.015), vec3(0.02, 0.019, 0.02), smoothstep(0.0, 0.22, t)), 0.42 * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.25, t)); return p + vec3((a.y - 0.5) * 0.35 * t + 0.1 * t * t, t * 0.95, (a.z - 0.5) * 0.35 * t - 0.12 * t); }`,
        dot: `float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, r) * vTint.a; gl_FragColor = vec4(vTint.rgb * a, a);` } },
      { n: 70, size: 0.012, add: true, glsl: {
        path: `vec3 path(vec3 at, vec4 a, inout float size) { float t = fract(uTime * (0.1 + a.w * 0.12) + a.x); size = 0.5 + a.z; vTint = vec4(vec3(5.0, 1.7, 0.3) * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.5, t), 1.0); return vec3((a.y - 0.5) * 3.4 + sin(uTime * 1.3 + a.w * 20.0) * 0.12, t * 2.3 - 0.05, -1.7 + a.z * 2.3 + cos(uTime + a.x * 20.0) * 0.1); }`,
        dot: `float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vTint.rgb * smoothstep(1.0, 0.2, r), 0.0);` } },
    ],
  });

  window.DwarfLooks = LOOKS;
})();
