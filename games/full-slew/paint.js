// Full Slew: colours and shaders. Everything is drawn with these few materials, and they all share one sky, so that the
// road, the cars and the haze pick up the same light.
//
//   const paint = FullSlew.makePaint(THREE);
//   paint.wear(FullSlew.THEMES.carousel);
//   paint.road, paint.solid({ glow }), paint.car(), paint.light(…), paint.sky, paint.floor
//   paint.set.uTime.value = …                          // uniforms that all of them share
//
// The picture's alpha is not transparency but glow: what a material writes there is what blooms.
// Shaders have to compile on Windows, where they become Direct3D: no texture2D inside a branch or a loop, and no pow of
// something that can be negative.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  const THEMES = {
    // A fairground in a peach and turquoise sky, above the clouds.
    carousel: {
      top: '#1583b8', mid: '#7fd6d2', low: '#ffd3a1', deep: '#f79b8f', sun: '#fff3cf', ray: '#fff1c9', rays: 0.17, stars: 0,
      sunAt: [0.55, 0.42, -0.72],
      shade: '#6b3b78', // what the shadows lean to
      deckA: '#43256b', deckB: '#4d2c78', line: '#ffe9c4', edgeA: '#ff4f64', edgeB: '#fff2d9',
      rail: '#27d9d0', warn: '#ffb02e', hull: '#f3e3cf', hullB: '#ff6b6b', pad: '#ffe14d',
      floor: 'clouds', floorA: '#ef8f92', floorB: '#ffe7cc', haze: 5200,
      candy: ['#ff5a6e', '#fff0d6', '#27c4c0', '#ffc13d', '#7a4bc2'],
      windows: 0,
    },
    // The same fair after dark, above a city.
    nightshift: {
      top: '#060824', mid: '#241056', low: '#c42b78', deep: '#160a35', sun: '#ffd0e6', ray: '#8b2bd0', rays: 0.2, stars: 1,
      sunAt: [-0.5, 0.2, -0.84],
      shade: '#1b1250',
      deckA: '#10122e', deckB: '#161a3d', line: '#8ef7ff', edgeA: '#ff2f92', edgeB: '#1c1440',
      rail: '#2ef2ff', warn: '#ff7a1f', hull: '#1b1c40', hullB: '#ff2f92', pad: '#c8ff3d',
      floor: 'city', floorA: '#0b0724', floorB: '#ffb36b', haze: 4300,
      candy: ['#2a1f66', '#ff2f92', '#1e2f78', '#35d6e8', '#3b1b6e'],
      windows: 1,
    },
  };

  const SKY = /* glsl */ `
    uniform vec3 uTop, uMid, uLow, uDeep, uSun, uSunAt, uRay;
    uniform float uRays, uStars, uTime, uHaze;
    float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    vec3 sky(vec3 d) {
      float h = d.y;
      vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.24, h));
      c = mix(c, uTop, smoothstep(0.14, 0.8, h));
      c = mix(c, uDeep, smoothstep(0.02, -0.34, h));
      // A pinwheel round the sun, turning slowly.
      vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), uSunAt));
      vec3 sy = cross(uSunAt, sx);
      float r = acos(clamp(dot(d, uSunAt), -1.0, 1.0));
      float a = atan(dot(d, sy), dot(d, sx) + 1e-5);
      float w = sin(a * 9.0 + r * 3.4 - uTime * 0.1);
      c += uRay * uRays * smoothstep(-0.05, 0.05, w) * smoothstep(0.08, 0.3, r) * (1.0 - smoothstep(0.7, 2.1, r));
      float ring = smoothstep(0.185, 0.19, r) * (1.0 - smoothstep(0.215, 0.22, r));
      c = mix(c, uSun, ring * 0.55);
      c = mix(c, uSun, 1.0 - smoothstep(0.128, 0.134, r));
      c += uSun * exp(-r * 5.5) * 0.2;
      return c;
    }
    // Far things fade into the sky behind them.
    vec3 haze(vec3 c, vec3 away) {
      float d = length(away);
      float k = d / uHaze;
      return mix(c, sky(away / max(d, 0.001)), 1.0 - exp(-k * k * 1.6));
    }
  `;

  const VERT = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv;
    void main() {
      vec4 p = vec4(position, 1.0);
      vec3 n = normal;
      vC = vec3(1.0);
      #ifdef USE_COLOR
        vC = color;
      #endif
      vO = position;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        n = mat3(instanceMatrix) * n;
        vO = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      #endif
      #ifdef USE_INSTANCING_COLOR
        vC *= instanceColor;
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

  const ROAD_FRAG = /* glsl */ `
    varying vec4 vInfo; varying vec3 vN; varying vec3 vW;
    uniform vec3 uDeckA, uDeckB, uLine, uEdgeA, uEdgeB, uRail, uWarn, uHull, uHullB;
    uniform float uHalf, uBlur, uLength;
    ${SKY}
    float area(float q, float duty) { return floor(q) * duty + min(fract(q), duty); }
    // Stripes along the road, averaged over w metres: sharp close by, smeared by speed, never flickering.
    float band(float x, float period, float duty, float w) {
      float k = max(w / period, 0.0001);
      float p = x / period;
      return clamp((area(p + k * 0.5, duty) - area(p - k * 0.5, duty)) / k, 0.0, 1.0);
    }
    void main() {
      float x = vInfo.x, s = vInfo.y, part = vInfo.z;
      float side = abs(x);
      float w = fwidth(s) + uBlur;
      float wx = fwidth(x) + 0.02;
      float bend = clamp(abs(vInfo.w) * 300.0, 0.0, 1.0);
      bend = smoothstep(0.2, 0.75, bend);
      float way = sign(vInfo.w);
      vec3 view = normalize(cameraPosition - vW);
      vec3 n = normalize(vN);
      float glow = 0.0;
      vec3 c;
      if (part < 0.5) {
        c = mix(uDeckA, uDeckB, band(s, 90.0, 0.5, w));
        // Slanted bars that lean into a bend.
        c = mix(c, mix(uDeckB, uWarn, 0.42), bend * 0.85 * band(s + way * x * 1.6, 34.0, 0.36, w + wx) * smoothstep(uHalf - 1.6, uHalf - 2.6, side));
        // Lane dashes, and arrowheads down the middle.
        float lane = 1.0 - smoothstep(0.13, 0.13 + wx, abs(side - uHalf / 3.0));
        c = mix(c, uLine, lane * band(s, 26.0, 0.42, w) * 0.85);
        float arrow = band(s + side * 1.5, 78.0, 0.07, w + wx) * (1.0 - smoothstep(3.6, 3.6 + wx, side)) * (1.0 - bend);
        c = mix(c, uLine, arrow * 0.6);
        // Candy stripes along both edges, lit by the rails.
        float edge = smoothstep(uHalf - 1.7 - wx, uHalf - 1.7, side);
        vec3 stripes = mix(uEdgeB, uEdgeA, band(s, 14.0, 0.5, w));
        c = mix(c, stripes, edge);
        // The start: a chequered band.
        float at = min(s, uLength - s);
        float check = abs(step(0.5, fract(s / 6.0)) - step(0.5, fract(x / 6.0)));
        c = mix(c, mix(vec3(0.06), vec3(0.98), check), 1.0 - step(9.0, at));
        vec3 r = reflect(-view, n);
        float f = 1.0 - max(dot(view, n), 0.0);
        f = f * f * f * f;
        c = mix(c, sky(r), 0.05 + 0.5 * f);
        vec3 spill = mix(uRail, uWarn, bend);
        c += spill * exp(-(uHalf - side) * 0.55) * 0.55;
      } else if (part < 1.5) {
        // The rails: running arrows on a bend, long dashes elsewhere.
        float h = vInfo.x - floor(vInfo.x / 100.0) * 100.0; // metres up the rail
        vec3 calm = uRail * (0.55 + 0.45 * band(s, 40.0, 0.7, w));
        float run = band(s + abs(h - 0.65) * 5.0 - uTime * 30.0, 15.0, 0.5, w);
        vec3 hot = mix(uWarn * 0.35, uWarn, run);
        c = mix(calm, hot, bend);
        glow = 0.6;
      } else if (part < 2.5) {
        c = mix(uEdgeB, uEdgeA, band(s, 28.0, 0.5, w));
        c *= 0.75 + 0.35 * max(dot(n, uSunAt), 0.0);
      } else {
        float lit = 0.55 + 0.45 * dot(n, uSunAt);
        c = mix(uHull, uHullB, band(s, 60.0, 0.12, w));
        c = mix(c * uDeep, c, 0.35 + 0.65 * lit);
        float strip = band(s, 20.0, 0.3, w) * step(3.5, part);
        c = mix(c, uRail, strip * 0.8);
        glow = strip * 0.5;
      }
      float far = length(cameraPosition - vW) / uHaze;
      gl_FragColor = vec4(haze(c, vW - cameraPosition), glow * exp(-far * far));
    }
  `;

  const SOLID_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv;
    uniform vec3 uShade; uniform float uGlow, uWindows;
    ${SKY}
    void main() {
      vec3 n = normalize(vN);
      if (!gl_FrontFacing) n = -n;
      float lit = 0.5 + 0.5 * dot(n, uSunAt);
      vec3 c = vC * mix(uShade * 0.75, vec3(1.0), 0.25 + 0.75 * lit);
      c += vC * uSun * 0.12 * max(n.y, 0.0);
      float glow = uGlow;
      if (uWindows > 0.5) {
        // Lit windows on the walls, from the size of the wall in metres.
        vec2 q = vec2(abs(n.x) > abs(n.z) ? vO.z : vO.x, vO.y) / vec2(7.0, 9.0);
        vec2 fw = fwidth(q);
        vec2 cell = floor(q);
        vec2 u = abs(fract(q) - 0.5);
        float pane = (1.0 - smoothstep(0.3, 0.3 + fw.x, u.x)) * (1.0 - smoothstep(0.26, 0.26 + fw.y, u.y));
        pane = mix(pane, 0.3, clamp(max(fw.x, fw.y) * 1.4, 0.0, 1.0));
        float on = hash3(vec3(cell, floor(vC.r * 90.0)));
        vec3 lamp = mix(vec3(1.0, 0.72, 0.4), vec3(0.45, 0.9, 1.0), step(0.75, fract(on * 7.0)));
        float k = pane * step(0.52, on) * (1.0 - step(0.6, abs(n.y)));
        c = mix(c, lamp, k * 0.9);
        glow = max(glow, k * 0.4);
      }
      c = mix(c, vC, uGlow);
      float far = length(cameraPosition - vW) / uHaze;
      gl_FragColor = vec4(haze(c, vW - cameraPosition), glow * exp(-far * far));
    }
  `;

  // Lacquer: the sky in the paint, with a bright line along the horizon.
  const CAR_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv;
    uniform vec3 uShade, uRail, uUp; uniform float uFlash;
    ${SKY}
    void main() {
      vec3 n = normalize(vN);
      vec3 view = normalize(cameraPosition - vW);
      float lit = 0.5 + 0.5 * dot(n, normalize(uSunAt + uUp * 0.6));
      vec3 c = vC * mix(uShade * 0.8, vec3(1.12), lit);
      vec3 r = reflect(-view, n);
      float f = 1.0 - max(dot(view, n), 0.0);
      float up = dot(r, uUp);
      vec3 mirror = mix(uShade * 0.35, sky(normalize(vec3(r.x, abs(r.y) * 0.8 + 0.1, r.z))), smoothstep(-0.06, 0.06, up));
      c = mix(c, mirror, 0.14 + 0.6 * f * f * f);
      c += vec3(1.0) * smoothstep(0.045, 0.0, abs(up - 0.16)) * 0.35;
      float spec = max(dot(r, uSunAt), 0.0);
      spec *= spec; spec *= spec; spec *= spec; spec *= spec; spec *= spec;
      c += uSun * spec * 0.9;
      c += uRail * max(-dot(n, uUp), 0.0) * 0.25;
      c = mix(c, vec3(1.0), uFlash);
      gl_FragColor = vec4(c, spec * 0.35 + uFlash * 0.5);
    }
  `;

  // The ball wheels: bands round the axis they roll on, so you see which way each car really goes.
  const BALL_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv;
    uniform vec3 uGlowColour; uniform float uHot;
    void main() {
      float across = vO.x / 0.66;
      float bands = smoothstep(0.1, 0.16, abs(fract(across * 2.0 + 0.5) - 0.5));
      vec3 view = normalize(cameraPosition - vW);
      float rim = 1.0 - max(dot(view, normalize(vN)), 0.0);
      vec3 c = mix(uGlowColour, vec3(0.1, 0.09, 0.16), bands * 0.85);
      c = mix(c, vec3(1.0), uHot * (1.0 - bands) * 0.7);
      c += uGlowColour * rim * rim * (0.35 + uHot * 0.6);
      gl_FragColor = vec4(c, (1.0 - bands) * 0.7 + uHot * 0.3);
    }
  `;

  const FLOOR_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv;
    uniform sampler2D uMap; uniform vec3 uFloorA, uFloorB; uniform float uCity;
    ${SKY}
    void main() {
      vec2 q = vW.xz;
      float a = texture2D(uMap, q / 5200.0 + uTime * 0.0012).r;
      float b = texture2D(uMap, q / 1450.0 - uTime * 0.0021).r;
      float t = texture2D(uMap, q / mix(900.0, 760.0, uCity)).g;
      vec3 cloud = mix(uFloorA, uFloorB, clamp(a * 0.75 + b * 0.45, 0.0, 1.0));
      vec3 city = uFloorA + uFloorB * t * (0.35 + a * 0.9);
      vec3 c = mix(cloud, city, uCity);
      vec3 away = vW - cameraPosition;
      float far = length(away) / uHaze;
      gl_FragColor = vec4(haze(c, away * vec3(1.0, 0.25, 1.0)), t * uCity * 0.35 * exp(-far * far * 2.0));
    }
  `;

  const SKY_FRAG = /* glsl */ `
    varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vO; varying vec2 vUv;
    ${SKY}
    void main() {
      vec3 d = normalize(vO);
      vec3 c = sky(d);
      if (uStars > 0.5) {
        vec3 q = d * 150.0;
        float roll = hash3(floor(q));
        float dot_ = 1.0 - smoothstep(0.05, 0.3, length(fract(q) - 0.5));
        c += vec3(0.85, 0.9, 1.0) * dot_ * step(0.982, roll) * smoothstep(0.05, 0.4, d.y);
      }
      float r = acos(clamp(dot(d, uSunAt), -1.0, 1.0));
      gl_FragColor = vec4(c, (1.0 - smoothstep(0.1, 0.16, r)) * 0.16);
    }
  `;

  // Light that adds up: ribbons, flames, streaks, sparks.
  const LIGHT_VERT = /* glsl */ `
    attribute float fade;
    varying float vA; varying vec2 vUv; varying vec3 vC;
    void main() {
      vA = fade; vUv = uv; vC = vec3(1.0);
      #ifdef USE_COLOR
        vC = color;
      #endif
      vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * p;
    }
  `;
  const LIGHTS = {
    ribbon: 'float k = vA * (1.0 - (vUv.x * 2.0 - 1.0) * (vUv.x * 2.0 - 1.0)); vec3 c = mix(uColour, vec3(1.0), k * k * 0.45) * k;',
    flame: 'float k = (1.0 - vUv.y); k = k * k * uPower * (0.8 + 0.2 * sin(uTime * 90.0 + vUv.y * 14.0)); vec3 c = mix(uColour, vec3(1.0), k * 0.7) * k;',
    streak: 'float k = sin(vUv.y * 3.14159) * (1.0 - abs(vUv.x * 2.0 - 1.0)) * uPower; vec3 c = uColour * k;',
    shock: 'float k = pow(max(1.0 - abs(vUv.y * 2.0 - 1.0), 0.0), 2.0) * uPower; vec3 c = mix(uColour, vec3(1.0), 0.6) * k;',
    spark: 'float k = vA; vec3 c = mix(vC, vec3(1.0), 0.4) * k * (1.0 - abs(vUv.x * 2.0 - 1.0));',
    pad: 'float q = fract(vUv.y * 3.0 + abs(vUv.x - 0.5) * -1.6 - uTime * 2.2); float k = 0.35 + 0.65 * step(0.45, q); k *= smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x); vec3 c = uColour * k;',
  };

  function makePaint(THREE) {
    const v3 = () => ({ value: new THREE.Color() });
    const set = {
      uTop: v3(), uMid: v3(), uLow: v3(), uDeep: v3(), uSun: v3(), uRay: v3(), uSunAt: { value: new THREE.Vector3(0, 1, 0) },
      uRays: { value: 0 }, uStars: { value: 0 }, uTime: { value: 0 }, uHaze: { value: 4000 }, uBlur: { value: 0 },
      uDeckA: v3(), uDeckB: v3(), uLine: v3(), uEdgeA: v3(), uEdgeB: v3(), uRail: v3(), uWarn: v3(), uHull: v3(), uHullB: v3(), uShade: v3(),
      uFloorA: v3(), uFloorB: v3(), uCity: { value: 0 }, uMap: { value: null }, uHalf: { value: 16 }, uLength: { value: 1 },
    };
    const made = [];
    const make = (o) => {
      const m = new THREE.ShaderMaterial({ ...o, uniforms: { ...set, ...(o.uniforms || {}) }, extensions: { derivatives: true } });
      made.push(m);
      return m;
    };
    const BOTH = THREE.DoubleSide;
    const paint = {
      set,
      theme: null,
      road: make({ vertexShader: ROAD_VERT, fragmentShader: ROAD_FRAG, side: BOTH }),
      sky: make({ vertexShader: VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false }),
      floor: make({ vertexShader: VERT, fragmentShader: FLOOR_FRAG }),
      solid: ({ glow = 0, windows = 0 } = {}) => make({ vertexShader: VERT, fragmentShader: SOLID_FRAG, vertexColors: true, side: BOTH, uniforms: { uGlow: { value: glow }, uWindows: { value: windows } } }),
      car: () => make({ vertexShader: VERT, fragmentShader: CAR_FRAG, vertexColors: true, uniforms: { uUp: { value: new THREE.Vector3(0, 1, 0) }, uFlash: { value: 0 } } }),
      ball: (colour) => make({ vertexShader: VERT, fragmentShader: BALL_FRAG, uniforms: { uGlowColour: { value: new THREE.Color(colour) }, uHot: { value: 0 } } }),
      /** kind: a key of LIGHTS. */
      light: (kind, colour, o = {}) =>
        make({
          vertexShader: LIGHT_VERT,
          fragmentShader: `uniform vec3 uColour; uniform float uPower, uTime; varying float vA; varying vec2 vUv; varying vec3 vC;
            void main() { ${LIGHTS[kind]} gl_FragColor = vec4(c, clamp(k, 0.0, 1.0) * 0.8); }`,
          uniforms: { uColour: { value: new THREE.Color(colour) }, uPower: { value: 1 } },
          transparent: true, depthWrite: false, side: BOTH,
          blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
          ...o,
        }),
      wear(theme, map) {
        paint.theme = theme;
        for (const [name, key] of Object.entries({ uTop: 'top', uMid: 'mid', uLow: 'low', uDeep: 'deep', uSun: 'sun', uRay: 'ray', uDeckA: 'deckA', uDeckB: 'deckB', uLine: 'line', uEdgeA: 'edgeA', uEdgeB: 'edgeB', uRail: 'rail', uWarn: 'warn', uHull: 'hull', uHullB: 'hullB', uShade: 'shade', uFloorA: 'floorA', uFloorB: 'floorB' })) {
          set[name].value.set(theme[key]);
        }
        set.uSunAt.value.set(...theme.sunAt).normalize();
        set.uRays.value = theme.rays;
        set.uStars.value = theme.stars;
        set.uHaze.value = theme.haze;
        set.uCity.value = theme.floor === 'city' ? 1 : 0;
        set.uMap.value = map;
      },
      dispose: () => made.forEach((m) => m.dispose()),
    };
    return paint;
  }

  Object.assign(FS, { THEMES, makePaint });
})();
