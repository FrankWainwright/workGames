// Full Slew: the skies. Each is painted once, into a cube of pictures, when a circuit is opened. Everything that
// needs the sky afterwards (the background, haze, reflections, the light on a wall) looks it up there, so a sky can be as
// rich as it likes without costing anything in a race.
//
//   const skies = FullSlew.makeSkies(THREE, renderer);
//   const cube = skies.paint(FullSlew.THEMES.carousel, 1024);   // a cube texture; alpha is glow, as everywhere
//   skies.dispose();
//
// A sky is a function `vec4 place(vec3 d)`: the colour in direction d (y is up), and how much it glows. The first three are
// here; the others are in the file of their place (place-*.js).
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  const TOOLS = /* glsl */ `
    varying vec3 vD;
    uniform vec3 uSunAt, uAt;
    // The 0.37 keeps fract away from its jump at 0, where two ways of rounding would tear the noise.
    float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973) + 0.37); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float noise(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      vec2 e = vec2(0.0, 1.0);
      return mix(
        mix(mix(hash(i), hash(i + e.yxx), f.x), mix(hash(i + e.xyx), hash(i + e.yyx), f.x), f.y),
        mix(mix(hash(i + e.xxy), hash(i + e.yxy), f.x), mix(hash(i + e.xyy), hash(i + e.yyy), f.x), f.y), f.z);
    }
    float fbm(vec3 p) {
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 6; i++) { s += a * noise(p); p = p * 2.03 + vec3(17.1, 9.2, 5.7); a *= 0.5; }
      return s;
    }
    // Crests, for lightning, mountains and wisps.
    float ridge(vec3 p) {
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++) { s += a * (1.0 - abs(noise(p) * 2.0 - 1.0)); p = p * 2.1 + vec3(3.1, 11.7, 7.3); a *= 0.5; }
      return s;
    }
    float sq(float v) { return v * v; }
  `;

  const PLACES = {
    // Dusk over a bay: gold at the horizon, slate and navy above, clouds lit from below, towers in the haze.
    bay: /* glsl */ `
      vec4 place(vec3 d) {
        float h = d.y;
        vec2 flatD = normalize(d.xz + 1e-5);
        float side = dot(flatD, normalize(uSunAt.xz)) * 0.5 + 0.5; // 1 towards the sun
        float near = max(dot(d, uSunAt), 0.0);
        vec3 c = mix(vec3(1.0, 0.56, 0.22), vec3(0.72, 0.31, 0.2), smoothstep(0.0, 0.13, h));
        c = mix(c, vec3(0.24, 0.17, 0.26), smoothstep(0.07, 0.3, h));
        c = mix(c, vec3(0.045, 0.06, 0.14), smoothstep(0.2, 0.75, h));
        // Away from the sun it is night already.
        c = mix(mix(vec3(0.16, 0.13, 0.26), vec3(0.02, 0.03, 0.08), smoothstep(0.0, 0.5, h)), c, 0.12 + 0.88 * side * side * side);
        // Banks of cloud, long and flat, their undersides on fire near the sun.
        vec2 q = d.xz / (max(h, 0.0) + 0.16);
        float n = fbm(vec3(q.x * 1.1, q.y * 1.1, 2.0) + fbm(vec3(q * 0.7, 9.0)) * 1.3);
        float cover = smoothstep(0.44, 0.66, n) * smoothstep(0.015, 0.12, h);
        float edge = smoothstep(0.44, 0.52, n) - smoothstep(0.52, 0.66, n);
        vec3 lit = mix(vec3(0.1, 0.09, 0.17), vec3(0.95, 0.4, 0.17), sq(side) * side * (1.0 - smoothstep(0.1, 0.55, h)));
        vec3 dark = mix(vec3(0.035, 0.04, 0.09), vec3(0.3, 0.12, 0.13), sq(side) * (1.0 - smoothstep(0.05, 0.5, h)));
        c = mix(c, mix(dark, lit, edge * 0.8 + 0.12), cover * 0.86);
        c += vec3(1.0, 0.5, 0.18) * (near * near * near * near * 0.16);
        float r = acos(clamp(dot(d, uSunAt), -1.0, 1.0));
        float disc = 1.0 - smoothstep(0.05, 0.056, r);
        c += vec3(1.0, 0.72, 0.36) * exp(-r * 9.0) * 0.75;
        c = mix(c, vec3(1.0, 0.93, 0.72), disc);
        float glow = max(disc * 0.8, exp(-r * 8.0) * 0.35);
        // Three rows of far towers, each paler than the one in front.
        float a = atan(d.z, d.x);
        for (int i = 0; i < 3; i++) {
          float k = float(i);
          float cells = 210.0 - k * 48.0;
          float cell = floor((a / 6.28318 + 0.5) * cells);
          float at = fract((a / 6.28318 + 0.5) * cells);
          float tall = hash(vec3(cell, k * 7.0, 3.0));
          float crowd = 0.35 + 0.65 * noise(vec3(cell * 0.09, k * 5.0, 1.0));
          float top = (0.018 + 0.1 * tall * tall * tall * tall + 0.03 * tall) * crowd * (1.35 - k * 0.18);
          float wide = 0.28 + 0.2 * hash(vec3(cell, k, 9.0));
          float body = step(abs(at - 0.5), wide * (h < top * 0.6 ? 1.0 : 0.62)) * step(h, top);
          vec3 haze = mix(vec3(0.085, 0.075, 0.15), vec3(0.62, 0.27, 0.15), sq(side) * side) * (1.05 - k * 0.27);
          float pane = step(0.8, hash(vec3(floor(at * 7.0) + cell * 9.0, floor(h * 420.0), k)));
          vec3 lamp = mix(vec3(1.0, 0.7, 0.36), vec3(0.35, 0.85, 1.0), step(0.6, hash(vec3(cell, k, 4.0))));
          c = mix(c, haze + lamp * pane * 0.26, body);
          glow = mix(glow, pane * 0.25, body);
        }
        // Below the horizon it is water, which the game draws itself; this is for reflections.
        c = mix(c, vec3(0.05, 0.05, 0.09) + vec3(0.3, 0.13, 0.05) * sq(side) * side, smoothstep(0.0, -0.05, h));
        return vec4(c, glow * step(-0.01, h));
      }`,

    // The far side of a moon, under a planet that fills a third of the sky.
    farside: /* glsl */ `
      vec4 place(vec3 d) {
        float h = d.y;
        float toSun = dot(normalize(d.xz + 1e-5), normalize(uSunAt.xz)) * 0.5 + 0.5;
        vec3 c = mix(vec3(0.3, 0.255, 0.115), vec3(0.075, 0.085, 0.07), smoothstep(0.0, 0.3, h));
        c = mix(c, vec3(0.012, 0.016, 0.026), smoothstep(0.18, 0.72, h));
        c *= 0.5 + 0.6 * toSun;
        float glow = 0.0;
        // The planet. x runs towards its lit edge.
        float R = 0.74;
        float ang = acos(clamp(dot(d, uAt), -1.0, 1.0));
        vec3 px = normalize(cross(uAt, vec3(0.32, 1.0, 0.1)));
        vec3 py = cross(px, uAt);
        vec2 p = vec2(dot(d, px), dot(d, py)) / sin(R);
        float r = length(p);
        float way = clamp(dot(p / max(r, 0.001), normalize(vec2(0.96, -0.2))), 0.0, 1.0);
        if (ang < R && r < 1.0) {
          vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r * r)));
          float light = clamp(dot(n, normalize(vec3(0.86, -0.2, 0.16))) * 1.2 + 0.1, 0.0, 1.0);
          float warp = fbm(n * 2.4 + 4.0);
          float land = fbm(n * 3.1 + warp * 1.7);
          float cloud = smoothstep(0.47, 0.75, fbm(n * vec3(4.0, 7.0, 4.0) + warp * 2.6 + 20.0));
          float peaks = ridge(n * 11.0 + warp * 3.0);
          vec3 ground = mix(vec3(0.05, 0.055, 0.06), vec3(0.34, 0.25, 0.16), smoothstep(0.4, 0.62, land)) * (0.55 + 0.6 * peaks);
          vec3 s = mix(ground, vec3(0.86, 0.8, 0.7), cloud * 0.72);
          s *= 0.05 + 1.2 * light;
          // The low sun glares off the clouds down there.
          float glare = exp(-sq(length(p - vec2(0.6, -0.44)) * 4.2));
          s += vec3(1.0, 0.84, 0.58) * glare * (0.3 + cloud * 0.9);
          float air = smoothstep(0.86, 1.0, r) * way;
          s = mix(s, vec3(0.92, 0.94, 1.0), air * air * 0.95);
          c = mix(s, c, 0.05);
          glow = air * air * 0.5 + glare * cloud * 0.35;
        } else {
          float air = exp(-(ang - R) * 26.0) * way * way;
          c += vec3(0.8, 0.86, 1.0) * air * 0.75;
          glow = air * 0.35;
        }
        // The sun, small and hard, low over the hills.
        float sun = acos(clamp(dot(d, uSunAt), -1.0, 1.0));
        c += vec3(1.0, 0.92, 0.74) * (exp(-sun * 16.0) * 0.55 + exp(-sun * 3.4) * 0.1);
        float disc = 1.0 - smoothstep(0.018, 0.024, sun);
        c = mix(c, vec3(1.0, 0.98, 0.92), disc);
        glow = max(glow, max(disc, exp(-sun * 16.0) * 0.5));
        // Two ranges of hills.
        float a = atan(d.z, d.x);
        for (int i = 0; i < 2; i++) {
          float k = float(i);
          vec3 round = vec3(cos(a), sin(a), k * 3.0) * (5.0 + k * 3.0);
          float top = (0.028 + 0.1 * sq(ridge(round) - 0.25)) * (1.5 - k * 0.6);
          float rock = ridge(vec3(cos(a) * 24.0, h * 60.0, sin(a) * 24.0));
          vec3 hill = mix(vec3(0.085, 0.095, 0.125), vec3(0.04, 0.042, 0.052), k) * (0.55 + rock) + vec3(0.2, 0.15, 0.07) * toSun * toSun * 0.35 * (1.0 - k);
          float is = 1.0 - smoothstep(top - 0.003, top, h);
          c = mix(c, hill, is);
          glow *= 1.0 - is;
        }
        c = mix(c, vec3(0.03, 0.03, 0.035), smoothstep(0.0, -0.1, h));
        return vec4(c, glow);
      }`,

    // Round a black hole: a white-gold whirlpool, blue nebula, and a sea of ice cloud below.
    infall: /* glsl */ `
      vec4 place(vec3 d) {
        vec3 hx = normalize(cross(uAt, vec3(0.0, 1.0, 0.0)));
        vec3 hy = cross(hx, uAt);
        float ang = acos(clamp(dot(d, uAt), -1.0, 1.0));
        vec2 p = vec2(dot(d, hx), dot(d, hy));
        float a = atan(p.y, p.x);
        float R = 0.25;
        float r = ang / R;
        // The nebula, pulled round towards the hole.
        float pull = 1.9 / (0.35 + ang);
        vec3 w = d * 2.1 + vec3(cos(a + pull), sin(a + pull), pull * 0.4) * 0.85;
        float n = fbm(w + fbm(w * 1.7 + 3.0) * 1.5);
        float wisps = ridge(w * 1.6 + n * 2.0);
        vec3 c = mix(vec3(0.008, 0.014, 0.034), vec3(0.105, 0.155, 0.25), smoothstep(0.36, 0.72, n));
        c += vec3(0.23, 0.28, 0.38) * smoothstep(0.6, 0.86, wisps) * smoothstep(0.42, 0.7, n) * 0.55;
        c += vec3(0.3, 0.11, 0.06) * smoothstep(0.52, 0.74, fbm(d * 3.0 + 40.0)) * 0.55;
        // The whirlpool: streaks along a spiral, white inside, then gold, then blue.
        float turn = a + 2.7 * log(max(r, 0.2));
        vec3 q = vec3(cos(turn) * 2.2, sin(turn) * 2.2, log(max(r, 0.2)) * 5.5);
        float strands = fbm(q * 1.5 + fbm(q) * 0.7);
        float fine = ridge(vec3(cos(turn) * 5.0, sin(turn) * 5.0, r * 7.0));
        float arms = 0.5 + 0.5 * sin(turn * 2.0 + 0.6);
        float fall = smoothstep(0.98, 1.1, r) * exp(-(r - 1.0) * 0.72);
        float disc = fall * (0.24 + 1.5 * smoothstep(0.36, 0.7, strands)) * (0.4 + 0.85 * fine) * (0.55 + 0.75 * arms);
        vec3 hot = mix(vec3(1.0, 0.94, 0.82), vec3(1.0, 0.62, 0.34), smoothstep(1.05, 1.9, r));
        hot = mix(hot, vec3(0.42, 0.56, 0.86), smoothstep(1.8, 3.6, r));
        c += hot * disc * 0.95;
        // The ring of light at its edge, brighter where the disc comes towards you.
        float ring = exp(-sq((r - 1.06) * 13.0)) * (0.75 + 0.35 * cos(a - 2.4));
        c += vec3(1.0, 0.95, 0.86) * ring * 1.3;
        float hole = 1.0 - smoothstep(0.97, 1.02, r);
        c = mix(c, vec3(0.0, 0.0, 0.004), hole);
        float glow = clamp(ring * 0.8 + disc * 0.34, 0.0, 0.85) * (1.0 - hole);
        // Below: ice cloud, lit by the ring.
        float down = smoothstep(-0.02, -0.4, d.y);
        vec2 s = d.xz / (max(-d.y, 0.0) + 0.22);
        float sea = fbm(vec3(s * 1.6, 5.0) + fbm(vec3(s * 0.9, 8.0)) * 1.9);
        float crest = ridge(vec3(s * 3.4, 2.0) + sea * 2.0);
        float lit = 0.35 + 0.65 * smoothstep(-0.6, 0.9, dot(normalize(d.xz + 1e-5), normalize(uAt.xz)));
        vec3 ice = mix(vec3(0.02, 0.045, 0.09), vec3(0.4, 0.52, 0.66), smoothstep(0.38, 0.74, sea) * lit);
        ice += vec3(0.5, 0.56, 0.62) * smoothstep(0.68, 0.92, crest) * smoothstep(0.5, 0.7, sea) * lit * 0.7;
        c = mix(c, ice, down * 0.85);
        return vec4(c, glow * (1.0 - down));
      }`,
  };

  function makeSkies(THREE, renderer) {
    const kept = {};
    const box = new THREE.BoxGeometry(2, 2, 2);
    function paint(theme, size) {
      const name = `${theme.kind} ${size}`;
      if (kept[name]) return kept[name].texture;
      // Two sizes of one sky are never wanted at once.
      for (const k of Object.keys(kept)) {
        kept[k].dispose();
        delete kept[k];
      }
      const cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      const material = new THREE.ShaderMaterial({
        vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }',
        fragmentShader: `${TOOLS} ${PLACES[theme.kind] || FS.PLACES[theme.kind].sky} void main() { vec4 c = place(normalize(vD)); gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), clamp(c.a, 0.0, 1.0)); }`,
        uniforms: { uSunAt: { value: new THREE.Vector3(...theme.sunAt).normalize() }, uAt: { value: new THREE.Vector3(...theme.at).normalize() } },
        side: THREE.BackSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      });
      const scene = new THREE.Scene();
      const mesh = new THREE.Mesh(box, material);
      mesh.frustumCulled = false;
      scene.add(mesh);
      new THREE.CubeCamera(0.1, 10, cube).update(renderer, scene);
      material.dispose();
      kept[name] = cube;
      return cube.texture;
    }
    return {
      paint,
      dispose() {
        for (const cube of Object.values(kept)) cube.dispose();
        box.dispose();
      },
    };
  }

  Object.assign(FS, { makeSkies });
})();
