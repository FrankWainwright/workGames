// Full Slew: colours and shaders. Everything is drawn with these few materials, and they all take their light, haze and
// reflections from one painted sky (sky.js), so that the road, the cars and the far hills belong together.
//
//   const paint = FullSlew.makePaint(THREE, L);
//   paint.wear(FullSlew.THEMES.carousel, cube);        // a place, and its sky as a cube texture
//   paint.road, paint.solid({ rock }), paint.car(decals), paint.light(kind, colour), paint.sky, paint.water, paint.dome
//   paint.set.uTime.value = …                          // uniforms that all of them share
//
// Shapes say what they are made of in their UVs (`FS.wearing(mesh, FS.STUFF.metal)`), so one material draws a whole car.
//
// The picture's alpha is not transparency but glow: what a material writes there is what blooms.
// Shaders have to compile on Windows, where they become Direct3D: no texture2D inside a branch or a loop (a Lod or Grad
// call is fine), and no pow of something that can be negative.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  // kind: which sky. rail and railB: the light along the left and the right edge. key and ambient: how strong the sun and
  // the sky are on things. gloss: how wet the road is. plasma: how much lightning runs over it.
  const THEMES = {
    // Meridian Bay: a city on the water at dusk.
    carousel: {
      kind: 'bay', at: [0, 1, 0], sunAt: [0.62, 0.085, -0.78], sun: '#ffa65e', key: 0.95, ambient: 1.35, stars: 0,
      deckA: '#0d0f16', deckB: '#171a24', line: '#d9e6ff', rail: '#19d3ff', railB: '#ff7a1c', warn: '#ff4a1c', pad: '#9dff3c',
      steel: '#2a2f3d', steelB: '#14171f', lamp: '#ffc06a', lampB: '#38dcff', gloss: 1, plasma: 0, haze: 4300, floor: 'water',
    },
    // Farside: a base on a moon, under a planet.
    nightshift: {
      kind: 'farside', at: [-0.12, 0.5, -0.86], sunAt: [0.86, 0.06, -0.5], litAt: [0.62, 0.46, -0.64], sun: '#fff0d2', key: 0.95, ambient: 4.2, stars: 1,
      deckA: '#101116', deckB: '#1a1b22', line: '#e6e0ff', rail: '#ff2a1e', railB: '#ff2a1e', warn: '#ffb01f', pad: '#5affc8',
      steel: '#3a3d46', steelB: '#1b1d23', lamp: '#eef4ff', lampB: '#ff3a26', gloss: 0.42, plasma: 1, haze: 5200, floor: 'rock',
    },
    // Infall: a road that spirals down to a black hole.
    infall: {
      kind: 'infall', at: [0.25, 0.36, -0.9], sunAt: [0.25, 0.36, -0.9], sun: '#ffe2bd', key: 1, ambient: 2.1, stars: 1,
      deckA: '#15181f', deckB: '#232833', line: '#f1f5ff', rail: '#7fc4ff', railB: '#ffb25a', warn: '#ff3220', pad: '#52ffd2',
      steel: '#343b49', steelB: '#171b24', lamp: '#bfe2ff', lampB: '#ff3a22', gloss: 0.72, plasma: 0, haze: 6400, floor: 'none',
    },
  };

  // What a corner is made of: the first UV of every shape that paint.solid and paint.car draw.
  // alive: glows from within and breathes; the second UV says how much. crystal: clear, with light caught in its edges.
  const STUFF = { paint: 0, metal: 1, glass: 2, carbon: 3, light: 4, windows: 5, crowd: 6, flame: 7, alive: 8, crystal: 9 };
  /** The colours of a circuit: here, or in the file of its place. */
  const themeOf = (id) => THEMES[id] || FS.PLACES[id].theme;
  /** Say what a mesh is made of. Returns it. */
  function wearing(mesh, stuff, more = 0) {
    for (let i = 0; i < mesh.uv.length; i += 2) {
      mesh.uv[i] = stuff;
      mesh.uv[i + 1] = more;
    }
    return mesh;
  }

  const SKY = /* glsl */ `
    uniform samplerCube uSky; uniform sampler2D uNoise;
    uniform vec3 uSun, uSunAt, uAt, uRail, uRailB;
    uniform float uTime, uHaze, uKey, uAmbient;
    float hash3(vec3 p) { p = fract(p * 0.1031 + 0.37); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    vec3 sky(vec3 d, float soft) { return textureCubeLodEXT(uSky, d, soft).rgb; }
    // Light from all round, from the smallest pictures of the sky.
    vec3 around(vec3 n) { return sky(n + vec3(0.0, 0.35, 0.0), 7.5) * uAmbient; }
    // Far things fade into the sky behind them.
    float thick(vec3 away) { float k = length(away) / uHaze; return 1.0 - exp(-k * k * 1.7); }
    vec3 haze(vec3 c, vec3 away, float k) { return mix(c, sky(away / max(length(away), 0.001), 4.0), k); }
    float five(float f) { return f * f * f * f * f; }
  `;

  const VERT = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv; varying vec3 vM;
    void main() {
      vec4 p = vec4(position, 1.0);
      vec3 n = normal;
      vC = vec3(1.0);
      #ifdef USE_COLOR
        vC = color;
      #endif
      vO = position;
      vM = normal;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        n = mat3(instanceMatrix) * (n / (size * size));
        vO = position * size;
      #endif
      #ifdef USE_INSTANCING_COLOR
        vC *= mix(instanceColor, vec3(1.0), step(3.5, uv.x) * step(uv.x, 4.5)); // lights keep their own colour
      #endif
      vUv = uv;
      vec4 w = modelMatrix * p;
      vW = w.xyz;
      vN = normalize(mat3(modelMatrix) * n);
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;

  const ROAD_VERT = /* glsl */ `
    attribute vec4 info; // metres across, metres along, which part, bend to the right (1/m)
    varying vec4 vInfo; varying vec3 vN; varying vec3 vW;
    void main() {
      vInfo = info;
      vN = normal;
      vW = position;
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
    }
  `;

  // Parts: 0 the deck, 1 the inside of a rail (info.x is ±(100 + metres up it)), 2 the top of a rail, 3 below, 4 the outside.
  const ROAD_FRAG = /* glsl */ `
    varying vec4 vInfo; varying vec3 vN; varying vec3 vW;
    uniform vec3 uDeckA, uDeckB, uLine, uWarn, uSteel, uSteelB, uLamp;
    uniform float uHalf, uBlur, uLength, uGloss, uPlasma;
    ${SKY}
    float area(float q, float duty) { return floor(q) * duty + min(fract(q), duty); }
    // Stripes along the road, averaged over w metres: sharp close by, smeared by speed, never flickering.
    float band(float x, float period, float duty, float w) {
      float k = max(w / period, 0.0001);
      float p = x / period;
      return clamp((area(p + k * 0.5, duty) - area(p - k * 0.5, duty)) / k, 0.0, 1.0);
    }
    // A line of light at x = 0, r wide.
    float line(float x, float r, float w) { return clamp((r + w - abs(x)) / w, 0.0, 1.0) * min(1.0, r / w + 0.35); }
    void main() {
      float x = vInfo.x, s = vInfo.y, part = vInfo.z;
      float side = abs(x);
      vec2 across = vec2(dFdx(x), dFdy(x)), along = vec2(dFdx(s), dFdy(s));
      float ws = abs(along.x) + abs(along.y);
      float w = ws + uBlur;
      float wx = abs(across.x) + abs(across.y) + 0.02;
      float bend = smoothstep(0.2, 0.75, clamp(abs(vInfo.w) * 300.0, 0.0, 1.0));
      float way = sign(vInfo.w);
      vec3 away = vW - cameraPosition;
      vec3 view = -normalize(away);
      vec3 n = normalize(vN);
      vec3 amb = around(n);
      float sun = max(dot(n, uSunAt), 0.0);
      float glow = 0.0;
      vec3 rail = x < 0.0 ? uRail : uRailB;
      vec3 c;
      // The noise is smeared along the road by speed, the way the eye would see it.
      vec2 dx = vec2(across.x, 0.0), dy = vec2(across.y, 0.0), ds = vec2(0.0, w);
      vec4 grit = textureGrad(uNoise, vec2(x / 9.0, s / 74.0), dx / 9.0, dy / 9.0 + ds / 74.0);
      vec4 fine = textureGrad(uNoise, vec2(x / 5.0, s / 11.0), dx / 5.0, dy / 5.0 + ds / 11.0);
      if (part < 0.5) {
        // Steel plates, 12 m long and a third of the road wide, no two alike.
        float third = floor((x + uHalf) / (uHalf / 1.5));
        vec2 plate = vec2(third, floor(s / 12.0 + third * 0.5));
        float tone = mix(hash3(vec3(plate, 3.0)), 0.5, clamp(w / 14.0, 0.0, 1.0));
        c = mix(uDeckA, uDeckB, tone * 0.7 + grit.r * 0.5 - 0.1);
        c *= 0.72 + 0.6 * fine.r;
        float seam = 1.0 - band(s + third * 6.0, 12.0, 0.985, w);
        float cut = line(abs(fract((x + uHalf) / (uHalf / 1.5) + 0.5) - 0.5) * (uHalf / 1.5), 0.05, wx);
        c *= 1.0 - 0.6 * max(seam, cut);
        c *= amb * 1.6 + uSun * sun * uKey + 0.24;
        // Lightning, on the moon: a white-violet river between the lanes, running the other way.
        float river = 0.0;
        if (uPlasma > 0.0) {
          vec2 q = vec2(x / 21.0, s / 47.0);
          vec2 gx = dx / 21.0, gy = dy / 21.0 + ds / 47.0;
          float web = textureGrad(uNoise, q + vec2(uTime * 0.013, uTime * 0.21), gx, gy).g;
          float net = textureGrad(uNoise, q * 1.9 + vec2(-uTime * 0.02, uTime * 0.33), gx * 1.9, gy * 1.9).g;
          float bolt = web * web * web * 1.1 + net * net * net * net * 0.8;
          river = (1.0 - smoothstep(uHalf * 0.5, uHalf * 0.8, side + grit.r * 4.0 - 2.0)) * uPlasma;
          c = mix(c, vec3(0.13, 0.11, 0.2) * (0.5 + fine.r), river * 0.8);
          c += vec3(0.62, 0.55, 1.0) * bolt * river * 0.85;
          glow = bolt * river * 0.4;
        }
        // What it mirrors: the sky, drawn out towards you as on a wet road.
        vec3 r = reflect(-view, normalize(n + vec3(grit.r - 0.5, 0.0, grit.a - 0.5) * 0.06));
        float f = five(1.0 - max(dot(view, n), 0.0));
        float wet = uGloss * (0.6 + 0.4 * smoothstep(0.25, 0.75, grit.a)) * (1.0 - river);
        c = mix(c, sky(r, 3.4 - uGloss), clamp((0.07 + 0.75 * f) * wet, 0.0, 0.85));
        // Lanes, and arrowheads down the middle.
        float lane = line(side - uHalf / 3.0, 0.09, wx) * band(s, 26.0, 0.42, w);
        c = mix(c, uLine, lane * 0.75);
        float arrow = band(s + side * 1.5, 78.0, 0.05, w + wx) * (1.0 - smoothstep(3.6, 3.6 + wx, side)) * (1.0 - bend);
        c = mix(c, uLine, arrow * 0.5);
        // Slanted bars of light that lean into a bend, brightest on its outside.
        float lean = smoothstep(-uHalf * 0.4, uHalf * 0.95, -x * way) * smoothstep(uHalf - 1.4, uHalf - 2.2, side);
        float bars = bend * lean * band(s + way * x * 1.6, 34.0, 0.16, w + wx);
        c += uWarn * bars * 0.95;
        glow += bars * 0.28;
        // A line of light along both edges, what it spills on the road, and a dark kerb outside it.
        c *= 1.0 - 0.55 * smoothstep(uHalf - 0.9 - wx, uHalf - 0.9, side);
        float edge = line(side - (uHalf - 1.05), 0.11, wx);
        vec3 lit = mix(rail, uWarn, bend * 0.8);
        c = mix(c, lit * 0.8 + 0.25, edge);
        glow += edge * 0.85;
        c += lit * exp(-(uHalf - side) * 0.42) * (0.18 + 0.32 * grit.a * uGloss + 0.1);
        // The start: a chequered band.
        float at = min(s, uLength - s);
        float check = abs(step(0.5, fract(s / 6.0)) - step(0.5, fract(x / 6.0)));
        c = mix(c, mix(vec3(0.03), vec3(0.9), check), 1.0 - step(9.0, at));
      } else if (part < 1.5) {
        // The rails: a tube of light on dark steel, and running arrows on a bend.
        float h = side - 100.0;
        c = mix(uSteelB, uSteel, 0.35 + 0.5 * grit.r) * (amb * 1.5 + 0.12);
        c *= 1.0 - 0.5 * (1.0 - band(s, 12.0, 0.97, w));
        vec3 hot = mix(rail, uWarn, bend);
        float tube = line(h - 0.42, 0.1, wx);
        float dash = mix(1.0, band(s, 48.0, 0.86, w), 0.7);
        float run = band(s + abs(h - 1.2) * 5.0 - uTime * 30.0, 15.0, 0.45, w) * smoothstep(0.7, 0.8, h) * (1.0 - smoothstep(1.6, 1.7, h));
        c += hot * exp(-abs(h - 0.42) * 3.2) * 0.42;
        c = mix(c, hot * 0.85 + 0.3, tube * dash);
        c = mix(c, hot, run * bend * 0.95);
        glow = max(tube * dash * 0.9, run * bend * 0.6);
      } else if (part < 2.5) {
        c = mix(uSteelB, uSteel, 0.6 + 0.6 * grit.r - 0.2) * (amb * 1.7 + uSun * sun * uKey + 0.1);
        c = mix(c, rail, 0.1);
      } else {
        // Girders and lit ports on the outside and below.
        float rib = band(s, 24.0, 0.9, w);
        c = mix(uSteelB * 0.6, uSteel, rib * (0.5 + 0.6 * grit.r)) * (amb * 1.7 + uSun * sun * uKey + 0.06);
        float port = band(s, 6.0, 0.5, w) * band(s, 96.0, 0.4, w) * step(3.5, part);
        c = mix(c, uLamp, port * 0.7);
        glow = port * 0.4;
      }
      float k = thick(away);
      gl_FragColor = vec4(haze(c, away, k), glow * (1.0 - k));
    }
  `;

  const SOLID_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv; varying vec3 vM;
    uniform vec3 uLamp, uLampB; uniform float uRock, uDim;
    ${SKY}
    void main() {
      vec3 n = normalize(vN);
      if (!gl_FrontFacing) n = -n;
      vec3 away = vW - cameraPosition;
      vec3 view = -normalize(away);
      float stuff = floor(vUv.x + 0.5);
      vec3 step3 = fwidth(vO); // here, because a branch may not ask
      float stepV = fwidth(vUv.y);
      // Rock and scuffed plate, from the side and from above.
      vec4 a = texture2D(uNoise, vW.xz / 61.0), b = texture2D(uNoise, vec2(vW.x + vW.z, vW.y * 1.4) / 47.0), d = texture2D(uNoise, vec2(vW.x - vW.z * 0.6, vW.y + vW.z * 0.4) / 13.0);
      float rough = mix(b.r, a.r, abs(n.y));
      float crack = mix(b.g, a.g, abs(n.y));
      vec4 wide = texture2D(uNoise, vW.xz / 390.0);
      vec3 bumpy = normalize(n + (vec3(a.r, d.r, b.r) - 0.5) * 0.9 * uRock);
      vec3 c = vC * mix(1.0, (0.6 + 0.8 * rough) * (0.72 + 0.5 * d.r) * (0.55 + 0.9 * wide.r) * (1.0 - 0.4 * crack * crack), max(uRock, 0.35));
      float sun = max(dot(bumpy, uSunAt), 0.0);
      c *= around(bumpy) + uSun * sun * uKey * 1.25;
      float glow = 0.0;
      if (stuff > 0.5 && stuff < 3.5) {
        vec3 r = reflect(-view, n);
        float f = five(1.0 - max(dot(view, n), 0.0));
        float much = stuff < 1.5 ? 0.22 : stuff < 2.5 ? 0.42 : 0.06;
        c = mix(c, sky(r, 2.5 + rough * 2.0), much + (0.85 - much) * f);
      } else if (stuff > 3.5 && stuff < 4.5) {
        c = vC * 1.05;
        glow = 0.75;
      } else if (stuff > 4.5 && stuff < 5.5) {
        // Lit windows, from the size of the wall in metres; whole floors go dark.
        vec2 q = vec2(abs(vM.x) > abs(vM.z) ? vO.z : vO.x, vO.y) / vec2(3.6, 5.2);
        vec2 fw = vec2(abs(vM.x) > abs(vM.z) ? step3.z : step3.x, step3.y) / vec2(3.6, 5.2) + 0.001;
        vec2 cell = floor(q);
        vec2 u = abs(fract(q) - 0.5);
        float pane = (1.0 - smoothstep(0.36, 0.36 + fw.x, u.x)) * (1.0 - smoothstep(0.2, 0.2 + fw.y, u.y));
        float far = clamp(max(fw.x, fw.y) * 1.3 - 0.2, 0.0, 1.0);
        float seed = floor(vC.r * 255.0 + vC.b * 97.0);
        float level = hash3(vec3(cell.y, seed, 5.0));
        float on = hash3(vec3(floor(cell.x / 3.0), cell.y, seed));
        float lit = step(0.62, on * 0.6 + level * 0.55);
        vec3 lamp = mix(uLamp, uLampB, step(0.62, hash3(vec3(seed, floor(cell.y / 9.0), 1.0))));
        float k = mix(pane * lit, 0.17, far) * (1.0 - step(0.6, abs(vM.y)));
        c = mix(c, lamp * (0.6 + 0.5 * on), k * 0.85);
        glow = k * 0.42;
        // The glass between them mirrors the dusk.
        float f = five(1.0 - max(dot(view, n), 0.0));
        c = mix(c, sky(reflect(-view, n), 2.0), (0.1 + 0.5 * f) * (1.0 - k));
      } else if (stuff > 8.5) {
        // Ice: it shows the sky behind it, bent, and its thin edges are bright.
        float f = five(1.0 - abs(dot(view, n)));
        vec3 through = sky(refract(-view, n, 0.8), 3.0) * 0.8 + vC * (0.1 + 0.5 * around(n));
        c = mix(through, sky(reflect(-view, n), 1.5 + rough * 2.0), 0.18 + 0.6 * f);
        float vein = smoothstep(0.62, 0.95, crack);
        c += vC * (0.55 * f + 0.4 * vein + 0.16 * vUv.y);
        glow = 0.16 * f + 0.2 * vein * vUv.y;
      } else if (stuff > 7.5) {
        float beat = 0.8 + 0.2 * sin(uTime * 1.1 + vW.x * 0.013 + vW.z * 0.019);
        float f = 1.0 - abs(dot(view, n));
        c = c * 0.6 + vC * vUv.y * beat * (0.6 + 0.4 * f) * (0.75 + 0.5 * d.r);
        glow = vUv.y * beat * 0.42;
      } else if (stuff > 5.5) {
        // A crowd: heads in rows, and now and then a camera flash.
        vec2 q = vec2(vO.z / 0.9, vUv.y / 0.9);
        vec2 cell = floor(q);
        float who = hash3(vec3(cell, 2.0));
        float head = 1.0 - smoothstep(0.25, 0.5, length(fract(q) - 0.5));
        float far = clamp(max(step3.z, stepV) / 0.9 - 0.3, 0.0, 1.0);
        vec3 coat = mix(vec3(0.12, 0.12, 0.17), mix(uLamp, uLampB, step(0.5, fract(who * 13.0))), step(0.72, who) * 0.7);
        c = mix(coat * mix(0.35 + 0.9 * head, 0.7, far), coat * around(n), 0.4);
        float flash = step(0.9965, hash3(vec3(cell, floor(uTime * 7.0)))) * head * (1.0 - far);
        c += vec3(0.9, 0.95, 1.0) * flash;
        glow = flash + step(0.72, who) * head * 0.12;
      }
      c *= uDim;
      float k = thick(away);
      gl_FragColor = vec4(haze(c, away, k), glow * (1.0 - k) * uDim);
    }
  `;

  // Lacquer, bare metal, glass and carbon. The stripes, numbers and panel lines are a picture laid over the paint from
  // above and from both sides.
  const CAR_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv; varying vec3 vM;
    uniform sampler2D uDecals; uniform vec3 uUp, uGlowColour; uniform float uFlash, uBurn;
    ${SKY}
    void main() {
      vec3 n = normalize(vN);
      vec3 away = vW - cameraPosition;
      vec3 view = -normalize(away);
      float stuff = floor(vUv.x + 0.5);
      vec4 top = texture2D(uDecals, FROM_TOP);
      vec4 left = texture2D(uDecals, FROM_LEFT);
      vec4 right = texture2D(uDecals, FROM_RIGHT);
      vec3 m = normalize(vM);
      vec4 art = abs(m.x) > 0.72 ? (m.x > 0.0 ? left : right) : top * step(0.0, m.y);
      art *= 1.0 - step(0.5, stuff);
      vec3 base = vC * (1.0 - art.a) + art.rgb;
      // Panels are a touch rougher where the noise says so: scuffs in the lacquer.
      float scuff = texture2D(uNoise, vO.xz * vec2(0.9, 0.35) + vO.y * 0.3).r;
      float up = dot(n, uUp);
      float low = smoothstep(-0.1, 0.75, vO.y);
      vec3 light = around(n) * 1.1 + uSun * max(dot(n, uSunAt), 0.0) * uKey * 1.1 + (0.16 + 0.3 * max(up, 0.0));
      // The rails light its flanks, and its own jets light its belly.
      light += (uRail + uRailB) * 0.1 * (1.0 - abs(up)) + uGlowColour * max(-up, 0.0) * 0.8 * (1.0 - low);
      vec3 c = base * light * (0.35 + 0.65 * low);
      vec3 r = reflect(-view, n);
      float f = five(1.0 - max(dot(view, n), 0.0));
      float rise = dot(r, uUp);
      // The road below it is dark, and there is a strip of light along the horizon, as in a studio.
      vec3 mirror = mix(vec3(0.02, 0.022, 0.03), sky(r, 1.5 + scuff), smoothstep(-0.12, 0.05, rise));
      float strip = smoothstep(0.07, 0.0, abs(rise - 0.2)) * 0.55 + smoothstep(0.3, 0.0, abs(rise - 0.62)) * 0.14;
      mirror += (uSun * 0.35 + 0.5) * strip;
      float glow = 0.0;
      if (stuff < 0.5) c = mix(c, mirror, 0.1 + 0.55 * f) + strip * 0.1;
      else if (stuff < 1.5) c = mix(c * 0.6, mirror * (vC * 1.1 + 0.2), 0.6 + 0.3 * f) + vC * strip * 0.25;
      else if (stuff < 2.5) c = mix(vC * light * 0.4, mirror, 0.3 + 0.65 * f) + strip * 0.12;
      else if (stuff < 3.5) c = mix(c, mirror, 0.05 + 0.35 * f) + vC * strip * 0.35;
      else if (stuff < 4.5) { c = vC * 1.05 + 0.12; glow = 0.85; }
      else { c = mix(vC, uGlowColour, 0.75) * (0.5 + uBurn * 1.1) + uBurn * 0.45; glow = 0.45 + uBurn * 0.5; }
      float spec = max(dot(r, uSunAt), 0.0);
      spec *= spec; spec *= spec; spec *= spec; spec *= spec; spec *= spec;
      // Bright paint rolls off softly instead of going flat white.
      if (stuff < 3.5) { c = 1.12 * (1.0 - exp(-c * 1.05)) + uSun * spec * 0.8; glow = spec * 0.35; }
      c = mix(c, vec3(1.0), uFlash);
      gl_FragColor = vec4(c, glow + uFlash * 0.5);
    }
  `;

  // The lifters: dark blades with slots of light, which swing round to where the car really goes.
  const LIFT_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv; varying vec3 vM;
    uniform vec3 uGlowColour; uniform float uHot;
    ${SKY}
    void main() {
      vec3 n = normalize(vN);
      vec3 view = normalize(cameraPosition - vW);
      float slot = smoothstep(0.32, 0.26, abs(fract(vO.z * 4.5) - 0.5)) * step(abs(vO.z), 0.52);
      float belly = smoothstep(-0.2, -0.75, vM.y);
      float lit = max(belly, slot * step(abs(vM.y), 0.8));
      vec3 c = vec3(0.05, 0.055, 0.07) * (1.0 + around(n) * 2.0) + sky(reflect(-view, n), 3.0) * 0.12;
      c = mix(c, mix(uGlowColour, vec3(1.0), 0.2 + uHot * 0.6), lit);
      gl_FragColor = vec4(c, lit * (0.6 + uHot * 0.4));
    }
  `;

  // Water far below, or a sheet of it: it mirrors the sky, brokenly, and shows the drowned lights of the town.
  const WATER_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv; varying vec3 vM;
    ${SKY}
    void main() {
      vec3 away = vW - cameraPosition;
      float far = length(away);
      vec3 view = -away / far;
      vec2 q = vW.xz;
      vec4 a = texture2D(uNoise, q / 390.0 + uTime * vec2(0.006, 0.004)), b = texture2D(uNoise, q / 97.0 - uTime * vec2(0.013, 0.009)), c = texture2D(uNoise, q / 1700.0);
      vec2 tilt = (vec2(a.r, a.a) - 0.5) * 0.16 + (vec2(b.r, b.a) - 0.5) * 0.2;
      tilt *= 1.0 / (1.0 + far * 0.0006);
      vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y));
      vec3 r = reflect(-view, n);
      r.y = abs(r.y) + 0.012;
      float f = 0.04 + 0.9 * five(1.0 - max(dot(view, n), 0.0));
      vec3 pic = sky(r, 1.6);
      float spark = max(dot(normalize(r), uSunAt), 0.0);
      spark = pow(spark, 220.0);
      vec3 deep = vec3(0.012, 0.018, 0.034) * (0.6 + c.r);
      vec3 col = deep + pic * f + uSun * spark * 0.7;
      float k = thick(away);
      // Its alpha here is how much hides the towers' own mirror image, which is drawn first.
      gl_FragColor = vec4(haze(col, away, k), mix(0.5 + f * 0.3, 1.0, k));
    }
  `;

  // Domes of glass panes: every triangle carries its corners in its UVs, and the seams run where two corners are equally
  // far, which makes hexagons.
  const DOME_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv; varying vec3 vM;
    uniform vec3 uLamp;
    ${SKY}
    void main() {
      vec3 b = vec3(vUv, 1.0 - vUv.x - vUv.y);
      float top = max(b.x, max(b.y, b.z)), low = min(b.x, min(b.y, b.z)), mid = 1.0 - top - low;
      float w = fwidth(top - mid) + 0.001;
      float seam = 1.0 - smoothstep(0.05, 0.05 + w * 1.5, top - mid);
      vec3 n = normalize(vN);
      vec3 away = vW - cameraPosition;
      vec3 view = -normalize(away);
      float f = five(1.0 - max(dot(view, n), 0.0));
      float inside = smoothstep(0.75, 0.0, n.y);
      vec3 c = vec3(0.05, 0.07, 0.1) * around(n) + uLamp * (0.08 + 0.3 * inside);
      c = mix(c, sky(reflect(-view, n), 1.5), 0.25 + 0.6 * f);
      c = mix(c, vec3(0.1, 0.11, 0.13) * (around(n) + 0.3), seam);
      float k = thick(away);
      gl_FragColor = vec4(haze(c, away, k), (1.0 - seam) * inside * 0.22 * (1.0 - k));
    }
  `;

  const SKY_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv; varying vec3 vM;
    uniform float uStars, uSwirl;
    ${SKY}
    vec3 round_(vec3 d, float a) { float c = cos(a), s = sin(a); return d * c + cross(uAt, d) * s + uAt * dot(uAt, d) * (1.0 - c); }
    void main() {
      vec3 d = normalize(vO);
      // The whirlpool turns, fastest in the middle: two turning pictures, each faded out before it jumps back.
      float near = uSwirl * smoothstep(1.25, 0.2, acos(clamp(dot(d, uAt), -1.0, 1.0)));
      float t = uTime * 0.035;
      vec4 a = textureCubeLodEXT(uSky, round_(d, near * (fract(t) - 0.5) * 0.9), 0.0);
      vec4 b = textureCubeLodEXT(uSky, round_(d, near * (fract(t + 0.5) - 0.5) * 0.9), 0.0);
      vec4 c = mix(a, b, abs(fract(t) - 0.5) * 2.0);
      if (uStars > 0.5) {
        vec3 q = d * 170.0;
        float roll = hash3(floor(q));
        float dot_ = 1.0 - smoothstep(0.04, 0.28, length(fract(q) - 0.5));
        float room = 1.0 - smoothstep(0.02, 0.12, max(c.r, max(c.g, c.b)));
        c.rgb += vec3(0.85, 0.9, 1.0) * dot_ * step(0.984, roll) * room * smoothstep(0.02, 0.2, d.y) * (0.4 + 0.6 * fract(roll * 91.0));
      }
      gl_FragColor = c;
    }
  `;

  // Light that adds up: ribbons, flames, streaks, sparks.
  const LIGHT_VERT = /* glsl */ `
    attribute float fade;
    varying float vA; varying vec2 vUv; varying vec3 vC; varying float vK;
    void main() {
      vA = fade; vUv = uv; vC = vec3(1.0);
      #ifdef USE_COLOR
        vC = color;
      #endif
      vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      vec4 v = modelViewMatrix * p;
      vK = length(v.xyz);
      gl_Position = projectionMatrix * v;
    }
  `;
  const LIGHTS = {
    ribbon: 'float k = vA * (1.0 - (vUv.x * 2.0 - 1.0) * (vUv.x * 2.0 - 1.0)); vec3 c = mix(uColour, vec3(1.0), k * k * 0.25) * k * 0.5; k *= 0.3;',
    flame: 'float k = (1.0 - vUv.y); k = k * k * uPower * (0.8 + 0.2 * sin(uTime * 90.0 + vUv.y * 14.0)); vec3 c = mix(uColour, vec3(1.0), k * 0.7) * k;',
    streak: 'float k = sin(vUv.y * 3.14159) * (1.0 - abs(vUv.x * 2.0 - 1.0)) * uPower; vec3 c = uColour * k;',
    shock: 'float k = pow(max(1.0 - abs(vUv.y * 2.0 - 1.0), 0.0), 2.0) * uPower; vec3 c = mix(uColour, vec3(1.0), 0.6) * k;',
    spark: 'float k = vA; vec3 c = mix(vC, vec3(1.0), 0.4) * k * (1.0 - abs(vUv.x * 2.0 - 1.0));',
    pad: 'float q = fract(vUv.y * 3.0 + abs(vUv.x - 0.5) * -1.6 - uTime * 2.2); float k = 0.25 + 0.75 * step(0.5, q); k *= smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x); vec3 c = uColour * k * 0.65;',
    // What the lifters throw on the road: two long pools.
    pool: 'vec2 q = vUv * 2.0 - 1.0; float a = abs(q.x) - 0.46; float k = exp(-a * a * 22.0) * (1.0 - q.y * q.y) * smoothstep(1.0, 0.7, abs(q.x)) * uPower; vec3 c = uColour * k;',
    // A screen in the air: scan lines over blocks that change.
    screen: `vec2 q = vUv * vec2(9.0, 16.0); float t = floor(uTime * 0.7 + floor(vC.r * 40.0));
      float cell = fract(sin(dot(floor(q * vec2(1.0, 0.5)) + t * 3.0, vec2(12.9898, 78.233))) * 43758.5453);
      float bars = step(vUv.x, 0.12 + 0.8 * fract(sin((floor(q.y) + t) * 91.7) * 4375.5)) * step(0.4, fract(q.y));
      float big = 1.0 - smoothstep(0.02, 0.05, abs(length((vUv - vec2(0.5, 0.68)) * vec2(1.0, 1.7)) - 0.2 - 0.04 * sin(uTime + vC.r * 30.0)));
      float k = mix(bars * step(vUv.y, 0.42) * 0.8, big, step(0.42, vUv.y)) + step(0.86, cell) * 0.25 + 0.1;
      k *= (0.8 + 0.2 * sin(vUv.y * 260.0 - uTime * 9.0)) * smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.97, vUv.x) * exp(-vK / 2600.0) * uPower; vec3 c = vC * k;`,
    // The film inside a gate.
    film: 'vec2 q = vUv * 2.0 - 1.0; float r = length(q); float a = atan(q.y, q.x); float k = smoothstep(0.55, 1.0, r) * step(r, 1.0) * (0.3 + 0.7 * abs(sin(a * 5.0 + r * 9.0 - uTime * 3.0))) * 0.7 * uPower * exp(-vK / 1500.0); vec3 c = uColour * k;',
    // Far traffic: beads of light, their fade running along the lane.
    // Far lightning: a ribbon that is there for a blink; vC.r says when.
    bolt: 'float t = uTime * 0.42 + vC.r * 17.0; float on = step(0.74, fract(sin(floor(t) * 12.9898 + vC.r * 78.2) * 43758.5)); float u = fract(t); float k = on * max(0.0, 1.0 - u * 3.2) * (0.55 + 0.45 * sin(u * 90.0)) * pow(max(1.0 - abs(vUv.x * 2.0 - 1.0), 0.0), 1.6) * uPower; vec3 c = mix(uColour, vec3(1.0), 0.55 * k) * k;',
    // A curtain of light that hangs and folds: northern lights, or light that falls through water.
    curtain: 'float s = vUv.x * 26.0; float k = 0.5 + 0.5 * sin(s + sin(s * 0.37 + uTime * 0.23) * 2.6 + uTime * 0.31); k = 0.25 + 0.75 * k * k; k *= smoothstep(0.0, 0.1, vUv.y) * pow(max(1.0 - vUv.y, 0.0), 1.4) * smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * uPower; vec3 c = mix(uColour, vC, smoothstep(0.1, 0.75, vUv.y)) * k; k *= 0.35;',
    // A bell of jelly, or a pane of curved glass: bright along its ribs and its rim. v runs from the top to the rim.
    jelly: 'float rib = 1.0 - abs(fract(vUv.x * 12.0) * 2.0 - 1.0); rib *= rib; float v = vUv.y; float k = (0.1 + 0.55 * v * v * v + 0.4 * rib * rib * v) * (0.8 + 0.2 * sin(uTime * 1.3 + vC.b * 20.0)) * uPower * exp(-vK / 1800.0); vec3 c = mix(uColour, vC, v) * k;',
    glass: 'float a = abs(fract(vUv.x * 3.0 + 0.18) * 2.0 - 1.0); float k = (0.03 + 0.22 * smoothstep(0.86, 1.0, a) + 0.1 * smoothstep(0.4, 0.0, abs(vUv.x - 0.72))) * uPower * exp(-vK / 700.0); vec3 c = uColour * k; k *= 0.2;',
    // Something soft and round, brighter at its rim: jellyfish, spores, embers far off.
    puff: 'vec2 q = vUv * 2.0 - 1.0; float r = length(q); float k = smoothstep(1.0, 0.1, r) * (0.55 + 0.45 * sin(uTime * 0.9 + vC.b * 30.0)) * uPower * exp(-vK / 1500.0); vec3 c = vC * k;',
    lane: 'float q = fract(vUv.y * vC.r * 60.0 - uTime * 0.12); float k = smoothstep(0.0, 0.05, q) * smoothstep(0.16, 0.05, q) * (1.0 - abs(vUv.x * 2.0 - 1.0)) * exp(-vK / 3200.0); vec3 c = mix(uColour, vec3(1.0, 0.25, 0.12), vC.g) * k;',
  };

  /** Four kinds of noise in one tiling picture: soft shapes, a web of thin crests, specks, and other soft shapes. */
  function noisePicture(THREE, L) {
    const n = L.noise(77);
    const size = 256;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0, i = 0; y < size; y++) {
      for (let x = 0; x < size; x++, i += 4) {
        const [u, v] = [x / size, y / size];
        data[i] = 255 * n.fbm(u * 6, v * 6, { octaves: 5, period: 6 });
        const bend = n.fbm(u * 4 + 9, v * 4, { octaves: 3, period: 4 });
        const crest = (k, o) => 1 - Math.min(1, Math.abs(n.perlin(u * k + bend * 1.6 + o, v * k + bend * 1.6, k)) * 3.4);
        data[i + 1] = 255 * Math.min(1, Math.max(crest(5, 0), crest(11, 3) * 0.8));
        data[i + 2] = (L.hash(x, y, 3) % 256);
        data[i + 3] = 255 * n.fbm(u * 5 + 40, v * 5 + 7, { octaves: 4, period: 5 });
      }
    }
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 2; // more is hardly seen, and costs a slow PC dearly: most of the picture reads this one
    t.needsUpdate = true;
    return t;
  }

  function makePaint(THREE, L) {
    const v3 = () => ({ value: new THREE.Color() });
    const num = (value = 0) => ({ value });
    const noise = noisePicture(THREE, L);
    const set = {
      uSky: { value: null }, uNoise: { value: noise }, uSun: v3(), uSunAt: { value: new THREE.Vector3(0, 1, 0) }, uAt: { value: new THREE.Vector3(0, 1, 0) },
      uTime: num(), uHaze: num(4000), uKey: num(1), uAmbient: num(1), uStars: num(), uSwirl: num(), uBlur: num(), uGloss: num(), uPlasma: num(),
      uDeckA: v3(), uDeckB: v3(), uLine: v3(), uRail: v3(), uRailB: v3(), uWarn: v3(), uSteel: v3(), uSteelB: v3(), uLamp: v3(), uLampB: v3(),
      uHalf: num(16), uLength: num(1),
    };
    const made = [];
    const make = (o) => {
      const m = new THREE.ShaderMaterial({ ...o, uniforms: { ...set, ...(o.uniforms || {}) }, extensions: { derivatives: true, shaderTextureLOD: true } });
      made.push(m);
      return m;
    };
    const BOTH = THREE.DoubleSide;
    const { TOP, LEFT, RIGHT } = FS.DECALS;
    const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
    blank.needsUpdate = true;
    const paint = {
      set,
      theme: null,
      road: make({ vertexShader: ROAD_VERT, fragmentShader: ROAD_FRAG.replace(/textureGrad\(/g, 'texture2DGradEXT('), side: BOTH }),
      // Drawn after everything solid, as far off as can be, so that nothing is painted twice.
      sky: make({ vertexShader: VERT.replace(/gl_Position = .*;/, '$& gl_Position.z = gl_Position.w * 0.99999;'), fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false }),
      water: make({
        vertexShader: VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      }),
      dome: make({ vertexShader: VERT, fragmentShader: DOME_FRAG }),
      /** rock: how rough, 0 to 1. dim: how bright, for a mirror image. */
      solid: ({ rock = 0, dim = 1, side = BOTH } = {}) => make({ vertexShader: VERT, fragmentShader: SOLID_FRAG, vertexColors: true, side, uniforms: { uRock: num(rock), uDim: num(dim) } }),
      car: (decals, glow) =>
        make({
          vertexShader: VERT,
          fragmentShader: CAR_FRAG.replace('FROM_TOP', TOP).replace('FROM_LEFT', LEFT).replace('FROM_RIGHT', RIGHT),
          vertexColors: true, side: BOTH,
          uniforms: { uDecals: { value: decals || blank }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uGlowColour: { value: new THREE.Color(glow) }, uFlash: num(), uBurn: num(0.3) },
        }),
      /** Ground of its own kind for one place: a fragment shader with the varyings and tools of the others. */
      ground: (body, uniforms = {}, o = {}) =>
        make({
          vertexShader: VERT,
          fragmentShader: `varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv; varying vec3 vM; ${SKY} ${body}`,
          vertexColors: true, side: BOTH, uniforms, ...o,
        }),
      /** A car of light that you can see through: only its edges, and thin lines that run over it. */
      ghost: (colour) =>
        make({
          vertexShader: VERT,
          fragmentShader: `varying vec3 vN; varying vec3 vW; varying vec3 vO; uniform vec3 uColour; uniform float uPower, uTime;
            void main() {
              vec3 away = vW - cameraPosition;
              float far = length(away);
              float rim = 1.0 - abs(dot(normalize(vN), away / far));
              float lines = 0.75 + 0.25 * sin(vO.y * 42.0 - uTime * 7.0);
              float k = (0.07 + rim * rim * 0.75) * lines * uPower * smoothstep(3.0, 11.0, far);
              gl_FragColor = vec4(mix(uColour, vec3(1.0), 0.35) * k, clamp(k, 0.0, 1.0) * 0.5);
            }`,
          uniforms: { uColour: { value: new THREE.Color(colour) }, uPower: { value: 1 } },
          transparent: true, depthWrite: false, side: BOTH,
          blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        }),
      lift: (colour) => make({ vertexShader: VERT, fragmentShader: LIFT_FRAG, uniforms: { uGlowColour: { value: new THREE.Color(colour) }, uHot: num() } }),
      /** kind: a key of LIGHTS. */
      light: (kind, colour, o = {}) =>
        make({
          vertexShader: LIGHT_VERT,
          fragmentShader: `uniform vec3 uColour; uniform float uPower, uTime; varying float vA; varying vec2 vUv; varying vec3 vC; varying float vK;
            void main() { ${LIGHTS[kind]} gl_FragColor = vec4(c, clamp(k, 0.0, 1.0) * 0.8); }`,
          uniforms: { uColour: { value: new THREE.Color(colour) }, uPower: { value: 1 } },
          transparent: true, depthWrite: false, side: BOTH,
          blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
          ...o,
        }),
      /** Low graphics: plainer textures. */
      fine(yes) {
        const want = yes ? 2 : 1;
        if (noise.anisotropy === want) return;
        noise.anisotropy = want;
        noise.needsUpdate = true;
      },
      wear(theme, cube) {
        paint.theme = theme;
        for (const [name, key] of Object.entries({ uSun: 'sun', uDeckA: 'deckA', uDeckB: 'deckB', uLine: 'line', uRail: 'rail', uRailB: 'railB', uWarn: 'warn', uSteel: 'steel', uSteelB: 'steelB', uLamp: 'lamp', uLampB: 'lampB' })) set[name].value.set(theme[key]);
        set.uSunAt.value.set(...(theme.litAt || theme.sunAt)).normalize();
        set.uAt.value.set(...theme.at).normalize();
        for (const [name, key] of Object.entries({ uHaze: 'haze', uKey: 'key', uAmbient: 'ambient', uStars: 'stars', uGloss: 'gloss', uPlasma: 'plasma' })) set[name].value = theme[key];
        set.uSwirl.value = theme.kind === 'infall' ? 1 : 0;
        set.uSky.value = cube;
      },
      /** Forget a material made here, when a car leaves. */
      drop(material) {
        const i = made.indexOf(material);
        if (i >= 0) made.splice(i, 1);
        material.dispose();
      },
      dispose() {
        made.forEach((m) => m.dispose());
        noise.dispose();
        blank.dispose();
      },
    };
    return paint;
  }

  Object.assign(FS, { THEMES, STUFF, themeOf, wearing, makePaint });
})();
