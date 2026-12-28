// Eyesore: the printing press. It puts flat ink, halftone dots and lettering on the screen, and then hits the page.
//
//   const press = Eyesore.makePress(canvas, { level: 0 }) || Eyesore.makePlainPress(canvas);
//   press.size(cssWidth, cssHeight);
//   press.begin(scene);                                  // the eye itself: see SCENE below
//   press.poly([x, y, x, y, …], A, B, tone);             // a convex shape. A and B are inks, tone 0 to 1 how much of B
//   press.band(inner, outer, A, B, t0, t1);              // a strip between two lines of points, with a tone along each
//   press.word('SMASH', x, y, size, turn, { fill, edge, back, alpha });
//   press.wide('SMASH')                                  // how wide it is at size 1
//   press.move(x, y, zoom);                              // from here on, somewhere else: the lids and the words stay put
//   press.end(hit);                                      // the lens: see HIT below
//
// Everything is in units with 0, 0 in the middle of the eye and y down; the screen is at least 720 high and 560 wide.
// An ink is made with Eyesore.ink('#rrggbb', alpha). B shows as halftone dots over A, so there are only ever flat colours.
//
// Two presses with the same parts: one with WebGL2, and a plain one on a 2D canvas for a PC without a graphics chip,
// which leaves out the dots, the trails and the lens. level: 0 everything, 1 no smooth edges, 2 and 3 fewer pixels.
(() => {
  'use strict';
  const EY = (globalThis.Eyesore = globalThis.Eyesore || {});
  const HALF_H = 360;
  const HALF_W = 280;

  const inks = new Map();
  /** A colour as one number, the way the graphics card reads it. */
  function ink(hex, alpha = 1) {
    const a = Math.max(0, Math.min(255, Math.round(alpha * 255)));
    let rgb = inks.get(hex);
    if (rgb === undefined) {
      const n = parseInt(hex.slice(1), 16);
      inks.set(hex, (rgb = ((n & 255) << 16) | (n & 0xff00) | (n >> 16)));
    }
    return ((a << 24) | rgb) >>> 0;
  }
  const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

  /** Lettering, drawn once per word and colours on a canvas of its own. */
  function makeLetters(family) {
    const kept = new Map();
    const letters = (text, { fill, edge, back }) => {
      const key = `${text}|${fill}|${edge}|${back}`;
      let art = kept.get(key);
      if (art) return art;
      if (kept.size > 160) kept.delete(kept.keys().next().value);
      const px = 150;
      const canvas = document.createElement('canvas');
      const g = canvas.getContext('2d');
      g.font = `400 ${px}px "${family}", Impact, sans-serif`;
      const wide = g.measureText(text).width;
      canvas.width = Math.ceil(wide + 90);
      canvas.height = Math.ceil(px * 1.5);
      g.font = `400 ${px}px "${family}", Impact, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      const x = canvas.width / 2 - 4;
      const y = canvas.height / 2;
      // Printed twice, and not quite in the same place.
      if (back) {
        g.fillStyle = g.strokeStyle = back;
        g.lineWidth = 22;
        g.strokeText(text, x + 9, y + 9);
      }
      if (edge) {
        g.strokeStyle = edge;
        g.lineWidth = 22;
        g.strokeText(text, x, y);
      }
      g.fillStyle = fill;
      g.fillText(text, x, y);
      art = { canvas, w: canvas.width / px, h: canvas.height / px, tex: null };
      kept.set(key, art);
      return art;
    };
    const ruler = document.createElement('canvas').getContext('2d');
    ruler.font = `400 100px "${family}", Impact, sans-serif`;
    /** How wide a word is, in units for every unit of its size. */
    letters.wide = (text) => ruler.measureText(text).width / 100 + 0.2;
    return letters;
  }

  // ================================================================ shaders
  // Windows turns these shaders into Direct3D, which is strict: no pow of a negative number, no texture() in a loop or a
  // branch (textureLod is fine), and smoothstep only with its edges in order. down() is the one that falls: 1 up to
  // `from`, 0 past `to`.
  const DOTS = `
  float down(float from, float to, float x) { return 1.0 - smoothstep(from, to, x); }
  float dots(vec2 at, float k) {
    vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * at / uDot;
    float d = length(fract(g) - 0.5);
    float aa = 0.75 / uDot;
    float r = clamp(k, 0.0, 1.0) * 0.76;
    return down(r - aa, r + aa, d) * step(0.02, k);
  }`;
  const NOISE = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  // Goes round: x repeats after \`per\`.
  float ring(float x, float y, float per) {
    float xi = floor(x), yi = floor(y);
    vec2 f = vec2(x - xi, y - yi);
    f = f * f * (3.0 - 2.0 * f);
    float x0 = mod(xi, per), x1 = mod(xi + 1.0, per);
    return mix(mix(hash(vec2(x0, yi)), hash(vec2(x1, yi)), f.x), mix(hash(vec2(x0, yi + 1.0)), hash(vec2(x1, yi + 1.0)), f.x), f.y);
  }`;

  const FULL = `#version 300 es
  out vec2 vUv;
  void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    vUv = p;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  // SCENE: { view, zoom, x, y (the middle, moved), time, beat, pulse, n, poly, swirl, near, pupil, kind, sore, trail, turn,
  //          out, inks: [ink, deep, mid, light, white, hot] }
  const EYE = `#version 300 es
  precision highp float;
  uniform vec2 uHalf; uniform float uScale; uniform float uDot; uniform vec2 uMid; uniform float uZoom;
  uniform float uView; uniform float uTime; uniform float uBeat; uniform float uPulse; uniform float uN; uniform float uPoly;
  uniform float uSwirl; uniform float uNear; uniform float uPupil; uniform float uKind; uniform float uSore; uniform float uTrail;
  uniform float uTurn; uniform float uOut; uniform vec3 uInks[6]; uniform sampler2D uLast;
  in vec2 vUv; out vec4 colour;
  const float TAU = 6.2831853;
  ${NOISE}
  ${DOTS}
  float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float pupil(vec2 p) {
    float s = uPupil;
    if (uKind < 0.5) return length(p) - 74.0 * s;                                             // round
    if (uKind < 1.5) { float w = 62.0 * s, h = 330.0; float R = (h * h + w * w) / (2.0 * w);  // a slit
      return length(vec2(abs(p.x) + R - w, p.y)) - R; }
    if (uKind < 2.5) return box(p, vec2(250.0, 58.0 * s), 40.0);                                // a bar
    if (uKind < 3.5) { float y = p.y + 46.0 * cos(p.x * 0.0235) * s; return max(abs(y) - 44.0 * s, abs(p.x) - 235.0); } // a wave
    if (uKind < 4.5) {                                                                          // many
      vec2 q = p / 118.0; const vec2 k = vec2(1.0, 1.7320508); vec2 a = mod(q, k) - k * 0.5, b = mod(q + k * 0.5, k) - k * 0.5;
      vec2 g = dot(a, a) < dot(b, b) ? a : b; float far = length(q - g);
      return (length(g) - 0.36 * s * down(0.2, 3.2, far)) * 118.0; }
    float a = atan(p.y, p.x) + uTime * 0.12, w = TAU / 6.0;                                      // an iris of steel
    return cos(mod(a, w) - w * 0.5) * length(p) - 84.0 * s;
  }
  void main() {
    vec2 at = vUv * 2.0 * uHalf;                        // pixels, y up
    vec2 p = (at - uHalf) * vec2(1.0, -1.0) / uScale;   // units, y down
    p = (p - uMid) / uZoom;
    float r = length(p);
    float bare = atan(p.y, p.x);
    float a = bare - uView;
    // The lanes, bent and straightened the same way as the plates.
    float lane0 = TAU / uN;
    float un = a - uSwirl * (r - uNear) / 300.0;
    float inLane = mod(un, lane0);
    float k = mix(1.0, cos(lane0 * 0.5) / cos(inLane - lane0 * 0.5), uPoly);
    float rr = r / k;
    float lane = floor(mod(un, TAU) / lane0);

    // Fibres of the iris: long streaks towards the pupil that breathe with the beat.
    float th = un / TAU;
    float flow = rr * 0.006 - uTime * 0.35 - uPulse * 0.12;
    float f = ring(th * 64.0, flow + ring(th * 12.0, uTime * 0.2, 12.0) * 2.0, 64.0) * 0.62 + ring(th * 160.0, rr * 0.016 - uTime * 0.8, 160.0) * 0.38;
    float collar = down(0.0, 30.0, abs(rr - 176.0 - 34.0 * (ring(th * 26.0, uTime * 0.4, 26.0) - 0.5)));
    float tone = 0.72 + (f - 0.5) * 2.7 + collar * 0.75 + smoothstep(60.0, 230.0, rr) * 0.45 - smoothstep(330.0, 440.0, rr) * 1.3;
    tone += (mod(lane, 2.0) < 0.5 ? 0.22 : -0.22) * (0.6 + 0.4 * uPulse);
    // A wave goes out from the pupil on every beat, or comes in when the eye is inside out.
    float wave = mix(uNear + uBeat * 640.0, 470.0 - uBeat * 420.0, uOut);
    float beat = (rr - wave) / 34.0;
    tone += 0.95 * exp(-beat * beat) * (1.0 - uBeat * 0.7);
    tone = clamp(tone, 0.0, 2.999);
    int i = int(tone);
    vec3 col = mix(uInks[i], uInks[i + 1], dots(at, fract(tone)));

    // The white of the eye, with veins that spread as it gets sore.
    float edge = 448.0 + 10.0 * sin(un * 3.0 + uTime);
    if (rr > edge) {
      float v = abs(ring(th * 40.0 + ring(th * 90.0, rr * 0.03, 90.0) * 1.4, rr * 0.008, 40.0) - 0.5);
      float w = abs(ring(th * 88.0 + ring(th * 60.0, rr * 0.05, 60.0) * 2.0, rr * 0.02, 88.0) - 0.5);
      float shade = down(edge, edge + 110.0, rr) * 0.75 + (f - 0.5) * 0.3 + (mod(lane, 2.0) < 0.5 ? 0.12 : 0.0);
      col = mix(uInks[4], uInks[3], dots(at, shade));
      float red = down(0.0, 0.02 + 0.06 * uSore, v) + down(0.0, 0.001 + 0.05 * uSore, w) * step(0.3, uSore);
      col = mix(col, uInks[5], step(0.5, red));
    }
    float limbus = down(12.0, 26.0, abs(rr - edge + 8.0));
    col = mix(col, uInks[0], max(step(0.95, limbus), dots(at, limbus * 0.9)));

    // Lines between the lanes.
    float line = min(inLane, lane0 - inLane) * r;
    col = mix(col, uInks[0], down(1.0, 2.4, line) * 0.75);

    // The pupil stands still while the world goes round it.
    float hole = pupil(p);
    col = mix(col, uInks[0], max(dots(at, down(0.0, 34.0, hole) * 0.85), step(hole, 0.0)));
    if (hole < 0.0) col = mix(col, uInks[1], dots(at, clamp(0.5 + (f - 0.5) * 1.6, 0.0, 0.8)) * 0.55 * down(-26.0, 0.0, hole));

    // What was printed a moment ago runs outwards.
    if (uTrail > 0.0) {
      float c = cos(uTurn), s = sin(uTurn);
      vec2 q = mat2(c, s, -s, c) * p * mix(0.955, 1.045, uOut);
      vec2 uv = ((q * uZoom + uMid) * uScale * vec2(1.0, -1.0) + uHalf) / (2.0 * uHalf);
      vec3 was = textureLod(uLast, uv, 0.0).rgb;
      col = mix(col, was, uTrail * smoothstep(40.0, 200.0, r));
    }
    colour = vec4(col, 1.0);
  }`;

  const SHAPE_V = `#version 300 es
  uniform vec2 uHalf; uniform float uScale; uniform vec2 uMid; uniform float uZoom;
  layout(location = 0) in vec3 aAt; layout(location = 1) in vec4 aA; layout(location = 2) in vec4 aB;
  out vec4 vA; out vec4 vB; out float vTone;
  void main() {
    vA = aA; vB = aB; vTone = aAt.z;
    vec2 p = (aAt.xy * uZoom + uMid) * uScale / uHalf;
    gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  }`;
  const SHAPE_F = `#version 300 es
  precision highp float;
  uniform float uDot;
  in vec4 vA; in vec4 vB; in float vTone; out vec4 colour;
  ${DOTS}
  void main() {
    vec4 c = mix(vA, vB, dots(gl_FragCoord.xy, vTone));
    colour = vec4(c.rgb * c.a, c.a);
  }`;

  const WORD_V = `#version 300 es
  uniform vec2 uHalf; uniform float uScale; uniform vec2 uMid; uniform float uZoom; uniform vec4 uBox; uniform vec2 uTurned;
  out vec2 vUv;
  void main() {
    vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vUv = c;
    vec2 q = (c - 0.5) * uBox.zw;
    q = vec2(q.x * uTurned.x - q.y * uTurned.y, q.x * uTurned.y + q.y * uTurned.x) + uBox.xy;
    vec2 p = (q * uZoom + uMid) * uScale / uHalf;
    gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  }`;
  const WORD_F = `#version 300 es
  precision highp float;
  uniform sampler2D uArt; uniform float uAlpha; in vec2 vUv; out vec4 colour;
  void main() { colour = texture(uArt, vUv) * uAlpha; }`;

  // HIT: { split, blur, bulge, tilt: [x, y], ink, facet, frame (0 none, 1 and 2 the two impact frames), lines,
  //        waves: [[x, y, radius, strength], …] at most four, inks: [ink, white, hot] }
  const LENS = `#version 300 es
  precision highp float;
  uniform sampler2D uPage; uniform vec2 uHalf; uniform float uScale; uniform float uDot; uniform float uTime; uniform vec2 uMid;
  uniform float uSplit; uniform float uBlur; uniform float uBulge; uniform vec2 uTilt; uniform float uInk; uniform float uFacet;
  uniform float uFrame; uniform float uLines; uniform vec4 uWaves[4]; uniform vec3 uInks[3];
  in vec2 vUv; out vec4 colour;
  ${NOISE}
  ${DOTS}
  vec2 toUv(vec2 p) { return (p * uScale * vec2(1.0, -1.0) + uHalf) / (2.0 * uHalf); }
  void main() {
    vec2 at = vUv * 2.0 * uHalf;
    vec2 p = (at - uHalf) * vec2(1.0, -1.0) / uScale;
    vec2 q = p;
    // A compound eye: every facet shows its own bit of the world, further out more so.
    if (uFacet > 0.0) {
      vec2 h = p / 46.0; const vec2 k = vec2(1.0, 1.7320508); vec2 a = mod(h, k) - k * 0.5, b = mod(h + k * 0.5, k) - k * 0.5;
      vec2 g = dot(a, a) < dot(b, b) ? a : b;
      q += g * 46.0 * uFacet * smoothstep(150.0, 420.0, length(p));
    }
    vec2 most = uHalf / uScale;
    q *= (1.0 + dot(q, uTilt)) / (1.0 + dot(most, abs(uTilt)));   // never past the edge of the page
    q *= 1.0 - uBulge * (1.0 - min(dot(q, q) / 200000.0, 1.0));
    float light = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 w = uWaves[i];
      if (w.w == 0.0) continue;
      vec2 d = q - w.xy;
      float l = length(d) + 0.001, x = (l - w.z) / (26.0 + w.z * 0.08);
      float push = exp(-x * x) * w.w;
      q -= d / l * push * 46.0;
      light += exp(-x * x * 5.0) * abs(w.w);
    }
    vec2 uv = toUv(q);
    vec2 away = (q - uMid) / 360.0;
    vec2 cut = away * uSplit * 13.0 * uScale / (2.0 * uHalf) * vec2(1.0, -1.0);
    vec3 col = vec3(textureLod(uPage, uv + cut, 0.0).r, textureLod(uPage, uv, 0.0).g, textureLod(uPage, uv - cut, 0.0).b);
    if (uBlur > 0.01) {
      vec2 pull = away * uBlur * 90.0 * uScale / (2.0 * uHalf) * vec2(1.0, -1.0);
      float j = hash(at) * 0.125;
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 8; i++) sum += textureLod(uPage, uv - pull * (float(i) / 8.0 + j), 0.0).rgb;
      col = mix(col, max(col, sum / 8.0), 0.7);
    }
    col = mix(col, uInks[1], clamp(light * 0.75, 0.0, 0.9) * dots(at, clamp(light * 1.2, 0.0, 1.0)));

    float r = length(p - uMid), th = atan(p.y - uMid.y, p.x - uMid.x) / 6.2831853;
    if (uInk > 0.0) {
      float lump = ring(th * 9.0, uTime * 0.7, 9.0) * 90.0 + ring(th * 24.0, uTime * 1.3, 24.0) * 34.0;
      float d = r + lump - 62.0 - mix(640.0, 292.0, uInk);
      float deep = smoothstep(-40.0, 40.0, d);
      float grey = dot(col, vec3(0.3, 0.59, 0.11));
      col = mix(col, uInks[0] + grey * 0.3 * uInks[2], dots(at, deep));
    }
    // Lines of speed, drawn towards the middle.
    if (uLines > 0.0) {
      float n = ring(th * 150.0, floor(uTime * 18.0) * 7.0, 150.0);
      float reach = mix(620.0, 190.0, uLines) + n * 130.0;
      float s = step(0.72, n) * step(reach, r);
      col = mix(col, uFrame > 1.5 ? uInks[0] : uInks[1], s);
    }
    if (uFrame > 0.5) {
      float g = dot(col, vec3(0.32, 0.5, 0.18));
      bool dark = g < 0.42;
      col = uFrame < 1.5 ? (dark ? uInks[1] : uInks[0]) : (dark ? uInks[0] : uInks[2]);
    }
    // Paper, and the corners a little darker.
    col *= 0.965 + 0.05 * hash(floor(at / 1.5));
    vec2 c = vUv - 0.5;
    col *= 1.0 - dot(c, c) * 0.32;
    colour = vec4(col, 1.0);
  }`;

  // ================================================================ with a graphics chip
  function makePress(canvas, { level = 0, family = 'Impact' } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', desynchronized: false });
    if (!gl) return null;
    const letters = makeLetters(family);
    const MOST = 30000; // corners in one go
    const raw = new ArrayBuffer(MOST * 20);
    const F = new Float32Array(raw);
    const U = new Uint32Array(raw);
    let used = 0;
    let P = null; // programs
    let vao = null;
    let bare = null;
    let buffer = null;
    let store = null; // what is drawn on
    let W = 1;
    let H = 1;
    let scale = 1;
    let dot = 6;
    let css = [1, 1];
    let turn = 0; // which of the two pages is being printed
    let scene = null;
    let fresh = true;
    let mid = [0, 0, 1]; // where things are drawn: x, y, zoom

    function program(vs, fs) {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, text);
        gl.compileShader(s);
        gl.attachShader(p, s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Eyesore: ${gl.getShaderInfoLog(s)}`);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Eyesore: ${gl.getProgramInfoLog(p)}`);
      const at = new Map();
      return {
        p,
        u(name) {
          if (!at.has(name)) at.set(name, gl.getUniformLocation(p, name));
          return at.get(name);
        },
      };
    }

    function build() {
      P = { eye: program(FULL, EYE), shape: program(SHAPE_V, SHAPE_F), word: program(WORD_V, WORD_F), lens: program(FULL, LENS) };
      bare = gl.createVertexArray();
      vao = gl.createVertexArray();
      buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, raw.byteLength, gl.DYNAMIC_DRAW);
      for (const [i, n, type, norm, at] of [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.UNSIGNED_BYTE, true, 12], [2, 4, gl.UNSIGNED_BYTE, true, 16]]) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, type, norm, 20, at);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      store = null;
    }

    function pages() {
      if (store) {
        store.tex.forEach((t) => gl.deleteTexture(t));
        store.fb.forEach((f) => gl.deleteFramebuffer(f));
        if (store.soft) gl.deleteRenderbuffer(store.soft);
        if (store.softFb) gl.deleteFramebuffer(store.softFb);
      }
      store = { tex: [], fb: [], soft: null, softFb: null };
      for (let i = 0; i < 2; i++) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        store.tex.push(t);
        store.fb.push(f);
      }
      const samples = level === 0 ? Math.min(4, gl.getParameter(gl.MAX_SAMPLES)) : 0;
      if (samples > 1) {
        store.soft = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, store.soft);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, W, H);
        store.softFb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, store.softFb);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store.soft);
      }
      fresh = true;
    }

    function size(w, h) {
      css = [w, h];
      // Never more than about a 1080p picture: the dots hide the difference, and an office PC has to keep up.
      const most = Math.sqrt(2.3e6 / Math.max(1, w * h));
      const ratio = Math.min(window.devicePixelRatio || 1, 2, most) * [1, 1, 0.7, 0.5][level];
      W = Math.max(2, Math.round(w * ratio));
      H = Math.max(2, Math.round(h * ratio));
      canvas.width = W;
      canvas.height = H;
      scale = Math.min(H / 2 / HALF_H, W / 2 / HALF_W);
      dot = Math.max(3.2, 6.6 * scale);
      if (!gl.isContextLost()) pages();
    }

    build();
    const lost = (event) => event.preventDefault();
    const back = () => {
      build();
      size(...css);
    };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', back);

    const common = (prog) => {
      gl.useProgram(prog.p);
      gl.uniform2f(prog.u('uHalf'), W / 2, H / 2);
      gl.uniform1f(prog.u('uScale'), scale);
      gl.uniform1f(prog.u('uDot'), dot);
      gl.uniform2f(prog.u('uMid'), mid[0], mid[1]);
      gl.uniform1f(prog.u('uZoom'), mid[2]);
    };
    const paints = (list) => new Float32Array(list.flatMap(parts));

    function flush() {
      if (!used) return;
      common(P.shape);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, U, 0, used * 5);
      gl.drawArrays(gl.TRIANGLES, 0, used);
      used = 0;
    }
    function corner(x, y, tone, A, B) {
      const i = used * 5;
      F[i] = x;
      F[i + 1] = y;
      F[i + 2] = tone;
      U[i + 3] = A;
      U[i + 4] = B;
      used += 1;
    }

    return {
      canvas,
      level,
      wide: letters.wide,
      get w() {
        return W / 2 / scale;
      },
      get h() {
        return H / 2 / scale;
      },
      size,
      setLevel(n) {
        level = this.level = n;
        size(...css);
      },
      begin(s) {
        scene = s;
        used = 0;
        mid = [s.x, s.y, s.zoom];
        if (gl.isContextLost()) return;
        gl.bindFramebuffer(gl.FRAMEBUFFER, store.softFb || store.fb[turn]);
        gl.viewport(0, 0, W, H);
        gl.disable(gl.BLEND);
        const e = P.eye;
        common(e);
        for (const [name, v] of [['View', s.view], ['Time', s.time % 600], ['Beat', s.beat], ['Pulse', s.pulse], ['N', s.n], ['Poly', s.poly], ['Swirl', s.swirl], ['Near', s.near], ['Pupil', s.pupil], ['Kind', s.kind], ['Sore', s.sore], ['Turn', s.turn], ['Out', s.out], ['Trail', fresh ? 0 : s.trail]]) gl.uniform1f(e.u(`u${name}`), v);
        gl.uniform3fv(e.u('uInks'), paints(s.inks));
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, store.tex[1 - turn]);
        gl.uniform1i(e.u('uLast'), 0);
        gl.bindVertexArray(bare);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.BLEND);
        fresh = false;
      },
      move(x, y, zoom) {
        flush();
        mid = [x, y, zoom];
      },
      poly(pts, A, B = A, tone = 0) {
        const n = pts.length / 2;
        if (used + n * 3 > MOST) flush();
        for (let i = 1; i < n - 1; i++) {
          corner(pts[0], pts[1], tone, A, B);
          corner(pts[i * 2], pts[i * 2 + 1], tone, A, B);
          corner(pts[i * 2 + 2], pts[i * 2 + 3], tone, A, B);
        }
      },
      band(inner, outer, A, B = A, t0 = 0, t1 = 0) {
        const n = inner.length / 2;
        if (used + n * 6 > MOST) flush();
        for (let i = 0; i < n - 1; i++) {
          const j = i * 2;
          corner(inner[j], inner[j + 1], t0, A, B);
          corner(outer[j], outer[j + 1], t1, A, B);
          corner(outer[j + 2], outer[j + 3], t1, A, B);
          corner(inner[j], inner[j + 1], t0, A, B);
          corner(outer[j + 2], outer[j + 3], t1, A, B);
          corner(inner[j + 2], inner[j + 3], t0, A, B);
        }
      },
      word(text, x, y, px, angle, o) {
        flush();
        if (gl.isContextLost()) return;
        const art = letters(text, o);
        gl.activeTexture(gl.TEXTURE0);
        if (!art.tex || art.gl !== vao) {
          art.tex = gl.createTexture();
          art.gl = vao; // a lost context takes its textures with it
          gl.bindTexture(gl.TEXTURE_2D, art.tex);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art.canvas);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        } else gl.bindTexture(gl.TEXTURE_2D, art.tex);
        common(P.word);
        gl.uniform4f(P.word.u('uBox'), x, y, art.w * px * (o.wide || 1), art.h * px);
        gl.uniform2f(P.word.u('uTurned'), Math.cos(angle), Math.sin(angle));
        gl.uniform1f(P.word.u('uAlpha'), o.alpha == null ? 1 : o.alpha);
        gl.uniform1i(P.word.u('uArt'), 0);
        gl.bindVertexArray(bare);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      end(hit) {
        if (gl.isContextLost()) return;
        flush();
        if (store.softFb) {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, store.softFb);
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, store.fb[turn]);
          gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, W, H);
        gl.disable(gl.BLEND);
        const l = P.lens;
        mid = [scene.x, scene.y, scene.zoom];
        common(l);
        for (const [name, v] of [['Time', scene.time % 600], ['Split', hit.split], ['Blur', hit.blur], ['Bulge', hit.bulge], ['Ink', hit.ink], ['Facet', hit.facet], ['Frame', hit.frame], ['Lines', hit.lines]]) gl.uniform1f(l.u(`u${name}`), v);
        gl.uniform2f(l.u('uTilt'), hit.tilt[0], hit.tilt[1]);
        const waves = new Float32Array(16);
        hit.waves.slice(0, 4).forEach((w, i) => waves.set(w, i * 4));
        gl.uniform4fv(l.u('uWaves'), waves);
        gl.uniform3fv(l.u('uInks'), paints(hit.inks));
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, store.tex[turn]);
        gl.uniform1i(l.u('uPage'), 0);
        gl.bindVertexArray(bare);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        turn = 1 - turn;
      },
      /** Is there no graphics chip behind this? */
      get soft() {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '');
      },
      close() {
        canvas.removeEventListener('webglcontextlost', lost);
        canvas.removeEventListener('webglcontextrestored', back);
        const end = gl.getExtension('WEBGL_lose_context');
        if (end) end.loseContext();
      },
    };
  }

  // ================================================================ without one
  function makePlainPress(canvas, { family = 'Impact' } = {}) {
    const g = canvas.getContext('2d', { alpha: false });
    const letters = makeLetters(family);
    let W = 1;
    let H = 1;
    let scale = 1;
    let s = null;
    const mixed = new Map();
    /** Two inks and a tone as one colour for the canvas. */
    function flat(A, B, tone) {
      const t = Math.round(Math.max(0, Math.min(1, tone)) * 8);
      const key = (A ^ (B * 31)) + t * 7.3 + A * 1e-3;
      let c = mixed.get(key);
      if (!c) {
        const m = (sh) => Math.round(((A >>> sh) & 255) + ((((B >>> sh) & 255) - ((A >>> sh) & 255)) * t) / 8);
        c = `rgba(${m(0)},${m(8)},${m(16)},${(m(24) / 255).toFixed(3)})`;
        if (mixed.size > 4000) mixed.clear();
        mixed.set(key, c);
      }
      return c;
    }
    const TAU = Math.PI * 2;
    return {
      canvas,
      level: 4,
      plain: true,
      wide: letters.wide,
      soft: false,
      get w() {
        return W / 2 / scale;
      },
      get h() {
        return H / 2 / scale;
      },
      size(w, h) {
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1.6e6 / Math.max(1, w * h)));
        W = canvas.width = Math.max(2, Math.round(w * ratio));
        H = canvas.height = Math.max(2, Math.round(h * ratio));
        scale = Math.min(H / 2 / HALF_H, W / 2 / HALF_W);
      },
      setLevel() {},
      begin(scene) {
        s = scene;
        const [dark, deep, mid, light, white, hot] = s.inks;
        const k = scale * s.zoom;
        g.setTransform(k, 0, 0, k, W / 2 + s.x * scale, H / 2 + s.y * scale);
        g.fillStyle = white;
        g.fillRect(-2000, -2000, 4000, 4000);
        const far = 448;
        g.fillStyle = mid;
        g.beginPath();
        g.arc(0, 0, far, 0, TAU);
        g.fill();
        // Lanes, fibres, and the wave of the beat.
        const lane = TAU / s.n;
        for (let i = 0; i < s.n; i++) {
          g.fillStyle = i % 2 ? deep : mid;
          g.globalAlpha = i % 2 ? 0.55 : 1;
          g.beginPath();
          g.moveTo(0, 0);
          g.arc(0, 0, far, s.view + i * lane, s.view + (i + 1) * lane);
          g.fill();
        }
        g.globalAlpha = 0.5;
        g.lineWidth = 3;
        for (const [n, c, a, b] of [[48, light, 110, 250], [48, deep, 200, 400]]) {
          g.strokeStyle = c;
          g.beginPath();
          for (let i = 0; i < n; i++) {
            const t = s.view + ((i + (i % 3) * 0.3) / n) * TAU;
            const o = 40 * Math.sin(i * 7.3 + s.time * 2);
            g.moveTo(Math.cos(t) * (a + o), Math.sin(t) * (a + o));
            g.lineTo(Math.cos(t) * (b + o), Math.sin(t) * (b + o));
          }
          g.stroke();
        }
        g.globalAlpha = (1 - s.beat) * 0.6;
        g.strokeStyle = light;
        g.lineWidth = 26;
        g.beginPath();
        g.arc(0, 0, s.out > 0.5 ? 470 - s.beat * 420 : s.near + s.beat * 640, 0, TAU);
        g.stroke();
        g.globalAlpha = 0.25 + s.sore * 0.7;
        g.strokeStyle = hot;
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i < 40; i++) {
          let t = (i / 40) * TAU + s.view;
          g.moveTo(Math.cos(t) * 900, Math.sin(t) * 900);
          for (let r = 860; r > 760 - s.sore * 280; r -= 40) {
            t += Math.sin(i * 12.9 + r) * 0.03;
            g.lineTo(Math.cos(t) * r, Math.sin(t) * r);
          }
        }
        g.stroke();
        g.globalAlpha = 1;
        g.strokeStyle = dark;
        g.lineWidth = 18;
        g.beginPath();
        g.arc(0, 0, far, 0, TAU);
        g.stroke();
        g.fillStyle = dark;
        g.beginPath();
        const w = s.pupil;
        if (s.kind === 1) g.ellipse(0, 0, 62 * w, 330, 0, 0, TAU);
        else if (s.kind === 2) g.rect(-250, -58 * w, 500, 116 * w);
        else if (s.kind === 3) g.ellipse(0, 0, 235, 70 * w, 0, 0, TAU);
        else g.arc(0, 0, 76 * w, 0, TAU);
        g.fill();
      },
      move(x, y, zoom) {
        const k = scale * zoom;
        g.setTransform(k, 0, 0, k, W / 2 + x * scale, H / 2 + y * scale);
      },
      poly(pts, A, B = A, tone = 0) {
        g.fillStyle = flat(A, B, tone);
        g.beginPath();
        g.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
        g.fill();
      },
      band(inner, outer, A, B = A, t0 = 0, t1 = 0) {
        g.fillStyle = flat(A, B, (t0 + t1) / 2);
        g.beginPath();
        g.moveTo(inner[0], inner[1]);
        for (let i = 2; i < inner.length; i += 2) g.lineTo(inner[i], inner[i + 1]);
        for (let i = outer.length - 2; i >= 0; i -= 2) g.lineTo(outer[i], outer[i + 1]);
        g.fill();
      },
      word(text, x, y, px, angle, o) {
        const art = letters(text, o);
        g.save();
        g.translate(x, y);
        g.rotate(angle);
        g.globalAlpha = o.alpha == null ? 1 : o.alpha;
        const w = art.w * px * (o.wide || 1);
        g.drawImage(art.canvas, -w / 2, (-art.h * px) / 2, w, art.h * px);
        g.restore();
      },
      end(hit) {
        g.setTransform(scale, 0, 0, scale, W / 2, H / 2);
        if (hit.ink > 0) {
          const r = 640 + (292 - 640) * hit.ink;
          const fade = g.createRadialGradient(s.x, s.y, Math.max(1, r - 50), s.x, s.y, r + 60);
          fade.addColorStop(0, `${hit.inks[0]}00`);
          fade.addColorStop(1, `${hit.inks[0]}c8`);
          g.fillStyle = fade;
          g.fillRect(-2000, -2000, 4000, 4000);
        }
        for (const [x, y, r, k] of hit.waves) {
          if (!k || r <= 0) continue;
          g.globalAlpha = Math.min(1, Math.abs(k));
          g.strokeStyle = hit.inks[1];
          g.lineWidth = 14 * Math.min(1, Math.abs(k)) + 2;
          g.beginPath();
          g.arc(x, y, r, 0, TAU);
          g.stroke();
        }
        g.globalAlpha = 1;
        if (hit.frame) {
          g.globalCompositeOperation = 'difference';
          g.fillStyle = '#ffffff';
          g.fillRect(-2000, -2000, 4000, 4000);
          g.globalCompositeOperation = 'source-over';
        }
      },
      close() {},
    };
  }

  Object.assign(EY, { ink, makePress, makePlainPress });
})();
