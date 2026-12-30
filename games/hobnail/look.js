// Hobnail: the picture. Flat marker colours, a brush line round everything, and air that gets thicker with distance.
//
// One picture is made in five steps:
//   0. gather() goes through the world once and see() picks what is in view. Of a machine it picks bit by bit, and for every bit the
//      simplest version (models.js) that is less than a pixel off
//   1. shadows: four squares round the camera (12 m to 2 km wide), each a quarter of one depth picture. The wide ones take turns, and
//      what cannot throw a shadow into the picture is left out (falls)
//   2. the near half of the world, then the far half, then the sky and what one sees through, each half with depths of its own, because one depth buffer cannot tell
//      a rivet at 1 m from another and a hull plate at 3 km from another
//   3. both write two pictures: colour (alpha: how much air lies in front of it) and ink (which piece this is, how much of a
//      line it wants, which way it faces, one over its distance)
//   4. the glow of lamps, small and blurred
//   5. the end: lines wherever the ink picture jumps, thinner and paler with distance, then the glow
// What a thing is made of is a number (H.MATS in models.js); made() below has a few lines for each.
//
//   const look = Hobnail.makeLook(canvas);
//   look.scene.add(look.machine(geometry, rig, { tall }));   look.scene.add(look.dwarf(body, rig))
//   look.frame({ eye, aim, fov, time });   look.pic: what is switched on (picture.js); look.ease: 0 to 3, how much is left out
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE;
  const SPLIT = 70, FAR = 26000, NEAR = 0.12, CASTS = [14, 70, 380, 2300], SHADE = 2048, LAMPS = 12, BULBS = 20, NOISE = 64;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), hex = (c) => V3(...[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255));

  // ------------------------------------------------------------------ what every shader shares
  // Noise: dice on the corners of a grid, mixed in between. The dice are thrown once into a block of 64 cubed, and the graphics chip
  // mixes the eight round a point by itself, in one go; working them out for every point took most of the time of a picture. Without a
  // chip that block is slower than the sums, so there they are worked out (SUMS).
  const SUMS = `
    float noise(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }`, THROW = `
#ifdef SUMS${SUMS}
#else
    uniform highp sampler3D uNoise;
    float noise(vec3 x) { vec3 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return textureLod(uNoise, fract(i / ${NOISE}.0) + (f + 0.5) / ${NOISE}.0, 0.0).r; }
#endif`;
  const LIB = `
    precision highp float; precision highp int;
    ${H.MATS.map((m, i) => `#define ${m.toUpperCase()} ${i}`).join('\n')}
    uniform vec3 uEye, uL, uTop, uMid, uHaze, uGlow, uDim, uDeep; uniform vec4 uAir; // uAir: how thick the air is, how high it reaches, its floor, how much of it is the cave's
    uniform vec4 uDeck; uniform vec3 uCloud; // uDeck: where the clouds begin and end, how thick they are, how much of the sky they cover
    uniform float uTime, uPix; uniform vec4 uGale; uniform vec2 uWet; // uGale: which way the wind goes, how much it carries along the ground, how much of a storm is here; uWet: how wet the ground is, how far the wind has come
    float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
${THROW}
    float fbm(vec3 p) { return (noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.15) / 0.92; }
    // air: thick below, thin above, worked out along the whole line of sight
    float air(vec3 p) {
      vec3 d = p - uEye; float L = length(d), a = (uEye.y - uAir.z) / uAir.y, b = d.y / uAir.y;
      float low = exp(-clamp(a, -2.0, 30.0)) * (abs(b) < 0.001 ? 1.0 : (1.0 - exp(-clamp(b, -30.0, 30.0))) / b);
      return 1.0 - exp(-L * uAir.x * min(low, 4.0));
    }
    // how much of p is lost in the deck of clouds, and (z) how light the cloud is there. It is worked out from where the line of sight goes through
    // the middle of the deck, so legs that go up into it fade out, and from above it is a floor
    vec2 deck(vec3 p) {
      if (uDeck.w <= 0.0) return vec2(0.0);
      vec3 d = p - uEye; float L = length(d), lo = min(p.y, uEye.y), hi = max(p.y, uEye.y), in_ = max(min(hi, uDeck.y) - max(lo, uDeck.x), 0.0); if (in_ <= 0.0) return vec2(0.0);
      float m = clamp((uDeck.x + uDeck.y) * 0.5, lo, hi); vec2 q = (uEye.xz + d.xz * (m - uEye.y) / (abs(d.y) < 0.01 ? 0.01 : d.y)) + vec2(uTime * 3.0, uTime);
      float far = L * abs(m - uEye.y) / max(abs(d.y), 0.01), soft_ = smoothstep(9000.0, 2500.0, far), n = noise(vec3(q * 0.0011, 1.0)) * 0.6 + noise(vec3(q * 0.0031, 4.0)) * 0.28 + noise(vec3(q * 0.0102, 8.0)) * 0.12;
      float some = smoothstep(1.0 - uDeck.w - 0.10, 1.0 - uDeck.w + 0.12, n); some = mix(uDeck.w, some, soft_);
      return vec2((1.0 - exp(-in_ * L / max(hi - lo, 0.01) * uDeck.z)) * some, mix(0.5, smoothstep(0.35, 0.66, noise(vec3(q * 0.0024 + 31.0, 2.0)) * 0.65 + noise(vec3(q * 0.009, 6.0)) * 0.35), soft_));
    }
    vec3 cloudColour(vec3 way, float k) { float above = step(uDeck.y, uEye.y), s = max(dot(way, uL), 0.0); vec3 c = mix(uCloud * mix(0.9, 1.03, k), mix(uCloud * 0.9, vec3(1.0), 0.35 + 0.5 * k), above); return mix(c, uGlow, s * s * s * 0.45); }
    vec3 airColour(vec3 way) { float s = max(dot(way, uL), 0.0); return mix(uHaze, uGlow, s * s * s * 0.75 + s * 0.08); }`;

  const SHADOW = `
    uniform highp sampler2D uShade; uniform mat4 uCast[4]; uniform vec4 uCastSize; uniform float uShadeOn;
    float tap(vec2 q, vec2 lo, vec2 hi, float z) { return step(z, textureLod(uShade, clamp(q, lo, hi), 0.0).x); }
    // the clouds throw shadows that wander over the land: the same wind, but gaps of their own, or it would nearly always be shade
    float overcast(vec3 p) {
      if (uDeck.w <= 0.0 || p.y > uDeck.y) return 0.0;
      vec2 q = p.xz + uL.xz / max(uL.y, 0.25) * (uDeck.x - p.y) - vec2(uTime * 13.0, uTime * 5.0); float n = noise(vec3(q * 0.00125, 3.0)) * 0.74 + noise(vec3(q * 0.0046, 6.0)) * 0.26;
      return max(smoothstep(0.50, 0.57, n), uGale.w);
    }
    // 1 in the light, 0 in the shade
    float shade(vec3 p, vec3 n) {
      if (uShadeOn < 0.5) return 1.0;
      for (int i = 0; i < 4; i++) {
        if (uCastSize[i] <= 0.0) break; // as many squares as there are
        float texel = uCastSize[i] * 2.0 / ${SHADE}.0;
        vec3 c = (uCast[i] * vec4(p + n * texel * 1.6 + uL * texel * 0.6, 1.0)).xyz * 0.5 + 0.5;
        if (all(greaterThan(c.xy, vec2(0.015))) && all(lessThan(c.xy, vec2(0.985))) && c.z < 1.0) {
          vec2 cell = vec2(float(i % 2), float(i / 2)) * 0.5, q = c.xy * 0.5 + cell, lo = cell + 0.0006, hi = cell + 0.4994;
          float turn = hash(vec3(gl_FragCoord.xy, 3.0)) * 6.283, r = 1.7 / ${SHADE * 2}.0, s = 0.0;
          for (int k = 0; k < 6; k++) { float a = float(k) * 2.39996 + turn, w = sqrt((float(k) + 0.5) / 6.0) * r; s += tap(q + vec2(cos(a), sin(a)) * w, lo, hi, c.z - 0.00025); }
          return s / 6.0;
        }
      }
      return 1.0;
    }
    float shadow(vec3 p, vec3 n) { return shade(p, n) * (1.0 - 0.8 * overcast(p)); }`;

  const LAMP = `
    uniform vec4 uLampAt[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}];
    // the light of the nearest lamps: colour, and in w how much
    vec4 lamps(vec3 p, vec3 n) {
      vec4 o = vec4(0.0);
      for (int i = 0; i < ${LAMPS}; i++) { if (uLampAt[i].w <= 0.0) break; vec3 d = uLampAt[i].xyz - p; float l = length(d), k = max(1.0 - l / uLampAt[i].w, 0.0); k *= k * (0.35 + 0.65 * max(dot(n, d / max(l, 0.01)), 0.0)); o += vec4(uLampCol[i] * k, k); }
      return o;
    }`;

  // both pictures at once
  const OUT = `
    layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk;
    vec2 packed(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); return n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); }
    void put(vec3 c, vec3 glow, vec3 p, vec3 n, float id, float line) {
      vec3 d = p - uEye; float a = air(p), L = length(d);
      vec2 k = deck(p); c = mix(mix(c, airColour(d / L), a), cloudColour(d / L, k.y), k.x); a = 1.0 - (1.0 - a) * (1.0 - k.x);
      oCol = vec4(c + glow * (1.0 - a), a);
      oInk = vec4(floor(id + 0.5) * 4.0 + floor(clamp(line, 0.0, 1.0) * 3.0 + 0.5), packed(n), 1.0 / L);
    }`;

  // how marker ink lies on something: full colour in the light, one step darker in the shade, two in the corners
  const PEN = `
    vec3 pen(vec3 c, float t, float g) {
      float one = smoothstep(0.17, 0.12, t), two = smoothstep(-0.26, -0.31, t), pale = smoothstep(0.5, 0.9, min(c.r, min(c.g, c.b)));
      vec3 dim = c * mix(uDim, mix(uDim, vec3(dot(uDim, vec3(0.333))), 0.35) * 1.06, pale), deep = c * mix(uDeep, uDeep * 1.12, pale);
      vec3 o = mix(c, dim, one * (0.86 + 0.14 * g));
      return mix(o, deep, two);
    }`;

  // ------------------------------------------------------------------ indoors: the inside of the truck
  // A room has light of its own: the lamps that are on, the stove, and what comes in by the windows. All of it is in the metres of the room, so it
  // rides along when the truck does. Only what is made with indoor: true pays for this (the define INDOOR). home-look.js says what shines.
  // The four materials of a home: wood (aUv: which way the grain goes, how wide a board is), weave (which pattern, its other colour), rug and ember.
  const ROOM = `
    uniform mat4 uRoom; uniform vec4 uBulbAt[${BULBS}], uRoomDim; uniform vec3 uBulbCol[${BULBS}], uSunIn; uniform float uFire;
    // how much of the room a place is: all of it in the house and the loft, less and less of it through the passage to the seats
    float roomy(vec3 q) {
      float up = step(3.42, q.y), end = mix(2.3, 3.5, up); if (abs(q.x) > 1.47 || q.y < 1.6 || q.y > 5.2 || q.z < -3.25 || q.z > end) return 0.0;
      return mix(smoothstep(2.0, 0.95, q.z), 1.0, up) * uRoomDim.w;
    }
    // laid on in steps, like everything here, but warm: c in the light of all lamps at q. sun: how much of the sun falls there
    vec3 roomLight(vec3 c, vec3 q, vec3 n, float ao, float g, float sun) {
      vec3 sum = uRoomDim.rgb * (0.35 + 0.65 * ao) + uSunIn * sun;
      for (int i = 0; i < ${BULBS}; i++) { vec4 a = uBulbAt[i]; if (a.w <= 0.0) break; vec3 d = a.xyz - q; float l = length(d), k = max(1.0 - l / a.w, 0.0); sum += uBulbCol[i] * (k * k * (0.3 + 0.7 * max(dot(n, d) / max(l, 0.02), 0.0))) * mix(0.45, 1.0, ao); }
      float top = max(sum.r, max(sum.g, sum.b)), b = top * mix(0.72, 1.0, ao) + (g - 0.5) * 0.09;
      float lev = 0.2 + 0.2 * smoothstep(0.17, 0.21, b) + 0.22 * smoothstep(0.36, 0.41, b) + 0.2 * smoothstep(0.62, 0.68, b) + 0.2 * smoothstep(0.98, 1.06, b); lev = mix(lev, clamp(0.12 + b * 0.8, 0.0, 1.1), 0.45);
      return c * lev * mix(vec3(1.0), sum / max(top, 0.001), 0.62) * 1.12;
    }
    vec2 flat2(vec3 p, vec3 n) { vec3 a = abs(n); return a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy; }
    vec3 wooden(vec3 c, vec2 uv, float id, float px) {
      vec3 a = abs(vOn); float al, ac, end; // along the grain, across it, and whether this is where it was sawn off
      if (uv.x < 0.25) { al = vObj.x; ac = a.y > a.z ? vObj.z : vObj.y; end = a.x; } else if (uv.x < 0.75) { al = vObj.y; ac = a.x > a.z ? vObj.z : vObj.x; end = a.y; } else { al = vObj.z; ac = a.x > a.y ? vObj.y : vObj.x; end = a.z; }
      float w = uv.y * 0.5, e = id, seam = 0.0;
      if (w > 0.01) { float b = ac / w, i = floor(b), f = fract(b), h = hash(vec3(i, id, 3.0)); seam = smoothstep(max(0.0035, px * 1.5), max(0.0012, px * 0.5), min(f, 1.0 - f) * w); c *= 0.9 + 0.17 * h; e += i * 3.0; al += h * 5.0; }
      ac += (noise(vec3(al * 1.7, ac * 3.0, e)) - 0.5) * 0.035;
      vec2 kc = vec2(0.62, max(w, 0.13)), ki = floor(vec2(al, ac) / kc); float kh = hash(vec3(ki, e)); vec2 kd = vec2(al, ac) - (ki + vec2(0.3 + 0.4 * kh, 0.35 + 0.3 * fract(kh * 7.0))) * kc; float knot = length(kd * vec2(0.55, 1.0)); if (kh > 0.8) ac += 0.012 * exp(-knot * knot * 1800.0) * sign(kd.y);
      float near = 1.0 - smoothstep(0.003, 0.012, px), one = noise(vec3(al * 1.5, ac * 36.0, e)), two = noise(vec3(al * 4.0, ac * 120.0, e + 9.0));
      c *= 1.0 - (0.2 * smoothstep(0.5, 0.64, one) + 0.09 * smoothstep(0.55, 0.7, two)) * near; if (kh > 0.8) c *= 1.0 - near * (0.5 * smoothstep(0.015, 0.009, knot) + 0.16 * smoothstep(0.004, 0.0, abs(knot - 0.021)));
      if (end > 0.75) c *= 0.82; return c * (1.0 - 0.62 * seam);
    }
    vec3 woven(vec3 c, vec2 uv, vec2 q, float id, float px) {
      float k = floor(uv.x * 5.0 + 0.5), near = 1.0 - smoothstep(0.002, 0.006, px); vec3 b = uv.y < 0.25 ? vec3(0.87, 0.81, 0.67) : uv.y < 0.75 ? c * 0.55 : vec3(0.83, 0.47, 0.24);
      if (k == 1.0) { float f = fract(q.x / 0.085); c = mix(c, b, step(0.16, f) * step(f, 0.34) * 0.8 + step(0.44, f) * step(f, 0.48) * 0.8 + step(0.02, f) * step(f, 0.06) * 0.8); }
      else if (k == 2.0) { vec2 f = fract(q / 0.13), w = step(vec2(0.1), f) * step(f, vec2(0.42)), t = step(vec2(0.66), f) * step(f, vec2(0.71)); c = mix(c, b, 0.3 * (w.x + w.y)); c = mix(c, c * 0.5, max(t.x, t.y) * 0.8); }
      else if (k == 3.0) { // patches, each cut from something else, with the stitches showing
        vec2 s = q / 0.17, i = floor(s), f = fract(s); float h = hash(vec3(i, 4.0)), h2 = hash(vec3(i, 9.0));
        c = h < 0.2 ? vec3(0.6, 0.3, 0.22) : h < 0.37 ? vec3(0.76, 0.58, 0.28) : h < 0.54 ? vec3(0.31, 0.43, 0.37) : h < 0.7 ? vec3(0.3, 0.41, 0.5) : h < 0.86 ? vec3(0.83, 0.76, 0.61) : vec3(0.45, 0.31, 0.38);
        if (h2 < 0.3) { vec2 d = fract(s * 5.0) - 0.5; c = mix(c, vec3(0.88, 0.8, 0.64), step(length(d), 0.22) * 0.7); } else if (h2 < 0.55) c = mix(c, c * 0.62, step(0.5, fract((f.x + (h2 < 0.42 ? f.y : 0.0)) * 5.0))); else if (h2 < 0.7) { vec2 d = abs(f - 0.5); c = mix(c, vec3(0.86, 0.72, 0.5), step(d.x + d.y, 0.3) * 0.8); }
        vec2 e = min(f, 1.0 - f); float m = min(e.x, e.y); c *= 1.0 - 0.45 * smoothstep(0.035, 0.0, m); c = mix(c, vec3(0.92, 0.86, 0.72), step(abs(m - 0.07), 0.012) * step(0.45, fract((e.x < e.y ? f.y : f.x) * 9.0)) * near * 0.8);
      }
      else if (k == 4.0) { vec2 s = q / vec2(0.026, 0.02); float x = abs(fract(s.x) - 0.5), r = fract(s.y + x * 1.1); c *= 1.0 - near * (0.3 * smoothstep(0.32, 0.12, r) + 0.2 * smoothstep(0.42, 0.5, x)); }
      if (k != 4.0) c *= 1.0 + (noise(vec3(q.x * 420.0, q.y * 60.0, id)) + noise(vec3(q.x * 60.0, q.y * 420.0, id + 5.0)) - 1.0) * 0.2 * near;
      return c;
    }
    vec3 rugged(vec2 uv, vec3 c, float px) { // wool, knotted by hand: a border of teeth, and stars down the middle
      vec2 S = vec2(0.84, 2.14), p = uv * S, e = min(p, S - p); float m = min(e.x, e.y), al = e.x < e.y ? p.y : p.x; vec3 cream = vec3(0.86, 0.79, 0.64), blue = vec3(0.2, 0.29, 0.37), gold = vec3(0.75, 0.55, 0.26);
      p = floor(p / 0.01) * 0.01 + 0.005; // knots
      float x = abs(p.x - 0.42), y = abs(fract(p.y / 0.428) - 0.5) * 0.428, d = x + y * 1.15; vec3 o = c;
      o = mix(o, blue, step(d, 0.24)); o = mix(o, cream, step(d, 0.2)); o = mix(o, c * 0.8, step(d, 0.175)); o = mix(o, gold, step(d, 0.11)); o = mix(o, blue, step(d, 0.06)); o = mix(o, cream, step(max(x, y), 0.012));
      { float a = abs(p.x - 0.42) - 0.235, b = abs(fract(p.y / 0.428 + 0.5) - 0.5) * 0.428; o = mix(o, gold, step(abs(a) + b, 0.045)); o = mix(o, blue, step(abs(a) + b, 0.02)); }
      if (m < 0.115) { o = blue; float t = abs(fract(al / 0.07) - 0.5) * 0.07; if (m > 0.035 && m < 0.1) o = mix(blue, cream, step((m - 0.035) * 0.55, t)); } if (abs(m - 0.118) < 0.008 || abs(m - 0.03) < 0.007) o = gold; if (m < 0.014) o = c * 0.7;
      return o * (0.9 + 0.2 * noise(vec3(uv * S * 130.0, 2.0)) * (1.0 - smoothstep(0.003, 0.012, px)));
    }`;

  // ------------------------------------------------------------------ made things: machines, crates, dwarves
  const madeVert = (skin, bones) => `${LIB}
    in vec3 position; in vec4 aNor, aCol, aMore; in vec2 aUv;
    ${skin ? 'in vec4 aBones, aWeights;' : ''}
    uniform mat4 uBones[${bones}], modelMatrix, viewMatrix, projectionMatrix; uniform vec4 uBelt[4], uTurn[4];
    out vec3 vPos, vObj, vNor, vOn; out vec4 vCol; out vec2 vUv; out float vBend; flat out ivec4 vMore; out float vMine;
    ${skin ? '' : `
    // a link of a crawler track: from its place at rest to where the track has taken it
    void frame(vec4 b, float d, out vec2 p, out float a) {
      float r = b.y, L = b.w - b.z, half_ = 3.14159265 * r; d = mod(d, 2.0 * (L + half_));
      if (d < L) { p = vec2(b.x - r, b.z + d); a = 3.14159265; }
      else if (d < L + half_) { float q = (d - L) / r; p = vec2(b.x - cos(q) * r, b.w + sin(q) * r); a = 3.14159265 - q; }
      else if (d < 2.0 * L + half_) { p = vec2(b.x + r, b.w - (d - L - half_)); a = 0.0; }
      else { float q = (d - 2.0 * L - half_) / r; p = vec2(b.x + cos(q) * r, b.z - sin(q) * r); a = -q; }
    }
    void link(inout vec3 p, inout vec3 n) {
      vec4 b = uBelt[int(aUv.y + 0.5)], t = uTurn[int(aUv.y + 0.5)]; float loop = 2.0 * (b.w - b.z + 3.14159265 * b.y), d = aUv.x / t.x * loop, a0, a1; vec2 p0, p1;
      frame(b, d, p0, a0); frame(b, d + t.y, p1, a1);
      float k = a1 - a0, c = cos(k), s = sin(k); mat2 R = mat2(c, s, -s, c);
      p.yz = R * (p.yz - p0) + p1; n.yz = R * n.yz;
    }`}
    void main() {
      vec3 p = position, n = aNor.xyz; vMore = ivec4(aMore + 0.5);
      ${skin
        ? 'mat4 B = uBones[int(aBones.x + 0.5)] * aWeights.x + uBones[int(aBones.y + 0.5)] * aWeights.y + uBones[int(aBones.z + 0.5)] * aWeights.z + uBones[int(aBones.w + 0.5)] * aWeights.w;'
        : 'if (vMore.x == LINK) link(p, n); mat4 B = uBones[vMore.z];'}
      vec4 w = modelMatrix * (B * vec4(p, 1.0));
      vPos = w.xyz; vObj = position; vOn = aNor.xyz; vNor = mat3(modelMatrix) * (mat3(B) * n); vCol = aCol; vUv = aUv; vBend = aNor.w; vMine = ${skin ? 'dot(aWeights, vec4(greaterThan(aBones, vec4(1.5))) * vec4(lessThan(aBones, vec4(4.5))))' : '0.0'};
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;

  const MADE = `${LIB} ${SHADOW} ${LAMP} ${OUT} ${PEN}
    in vec3 vPos, vObj, vNor, vOn; in vec4 vCol; in vec2 vUv; in float vBend, vMine; flat in ivec4 vMore;
    uniform sampler2D uAtlas; uniform vec4 uDust, uDirt; uniform vec2 uTall; uniform float uBlink, uPlain, uMine; // uTall: how big the whole thing is, and when its lines start to fade
    float gDist;
    // strokes as wide on the picture as a marker makes them, however far away the thing is, but never wider than suits it
    float streak(float turn, float k) {
      float a = float(vMore.y) * 2.4 + turn, want = clamp(gDist * uPix * 6.0, 0.011, max(0.012, uTall.x * 0.012)), e = log2(want), f = floor(e);
      vec3 p = vObj; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy; p *= k;
      vec3 q = p * vec3(1.0, 0.08, 0.7) / exp2(f);
      float n = mix(noise(q + float(vMore.y)), noise(q * 0.5 + float(vMore.y)), e - f);
      return mix(n, 0.5, smoothstep(0.5, 1.4, gDist * uPix / want));
    }
#ifdef INDOOR
${ROOM}
#endif
    float pupil(float size) { vec3 d = normalize(vOn); return smoothstep(size, size - 0.05, acos(clamp(dot(d, normalize(vec3(0.0, -0.04, 1.0))), -1.0, 1.0))); }
    void main() {
      vec4 pic = texture(uAtlas, vUv), crisp = texture(uAtlas, vUv, -2.5); // before any branch, or Direct3D will not have it
      // seen with his own eyes: the head round the camera is gone, and where one would look into the hollow suit it is filled up
      bool filled = uMine > 0.5 && !gl_FrontFacing; if (uMine > 0.5 && (vMine > 0.5 || (vObj.y > 0.9 && abs(vObj.x) < 0.27))) discard;
      int m = vMore.x; bool skin = m == SKIN || m == HAIR || m == EYE || m == LINING;
      vec3 n = normalize(vNor), d = uEye - vPos, v; gDist = length(d); v = d / gDist;
      vec3 bends = fwidth(vNor); float round_ = step(1e-4, bends.x + bends.y + bends.z); // a bulb is round and gets a highlight, a lit panel is flat and does not
      if (!gl_FrontFacing && m != GLASS) n = -n;
      vec3 c = vCol.rgb, glow = vec3(0.0); float ao = vCol.a, g = streak(0.0, 1.0), px = gDist * uPix;
      float line = 1.0 - smoothstep(uTall.y, uTall.y * 5.0, gDist * (vMore.w == 1 ? 2.2 : 1.0)); if (uTall.x < 3.0) line = min(line, mix(1.0, 0.3, smoothstep(0.009, 0.018, px))); else if (uTall.x < 16.0) line = min(line, mix(1.0, vMore.w == 1 ? 0.0 : 0.3, smoothstep(0.018, 0.05, px))); else line = min(line, vMore.w == 1 ? 1.0 - smoothstep(0.025, 0.09, px) : mix(1.0, 0.34, smoothstep(0.08, 0.26, px)));
      if (m == GLASS) {
        float a = vObj.x * 0.75 + vObj.y * 0.66 + (noise(vObj * 26.0) - 0.5) * 0.012, w = abs(fract(a * 6.0) - 0.5), k = smoothstep(0.1, 0.075, w) * step(0.42, noise(vec3(floor(a * 6.0 + 0.5), vObj.y * 7.0, 1.0)));
        k = max(k * 0.62, 0.07) * (1.0 - air(vPos)) * (1.0 - deck(vPos).x); oCol = vec4(vec3(0.72, 0.95, 1.0) * k, k); oInk = vec4(0.0); return;
      }
      if (m == DECAL) { if (pic.a < 0.5) discard; c = pic.rgb / max(pic.a, 0.01) * mix(vec3(1.0), vCol.rgb, 0.4); }
      if (m == HULL) {
        // long strakes of plate, as on a ship: seams that run right along it, joints that never line up, and here and there a sheet that was replaced
        vec3 a = abs(vOn); vec2 q = a.y > a.x && a.y > a.z ? vObj.xz : a.x > a.z ? vObj.zy : vObj.xy;
        vec2 s = vec2(9.0, 2.4) * clamp(uTall.x / 60.0, 0.45, 1.5); float row = floor(q.y / s.y); q.x += hash(vec3(row, 7.0, 3.0)) * s.x; vec2 e = floor(q / s), f = (fract(q / s) - 0.5) * s;
        float tint = hash(vec3(e, float(vMore.y))), sx = s.x * 0.5 - abs(f.x), sy = s.y * 0.5 - abs(f.y), seam = min(sx, sy), fade = 1.0 - smoothstep(0.2, 0.7, px), w0 = max(0.022, px * 0.8);
        float calm = 1.0 - 0.85 * smoothstep(0.12, 0.35, px); c *= 1.0 + (tint - 0.5) * 0.07 * calm; if (tint > 0.93) c *= mix(1.0, 0.84, calm);
        c = mix(c, c * 0.6, max(smoothstep(w0, 0.0, sy) * 0.6, smoothstep(w0, 0.0, sx) * 0.4) * fade);
        // and close to, what a person sees of it: sheets of 3 by 1.5 m
        { vec2 t = vec2(3.0, 1.5); float r2 = floor(q.y / t.y); vec2 p2 = vec2(q.x + mod(r2, 2.0) * 1.3, q.y), f2 = (fract(p2 / t) - 0.5) * t; float s2 = min(t.x * 0.5 - abs(f2.x), t.y * 0.5 - abs(f2.y)), near = 1.0 - smoothstep(0.02, 0.07, px); c *= 1.0 + (hash(vec3(floor(p2 / t), 5.0)) - 0.5) * 0.08 * near; c = mix(c, c * 0.62, smoothstep(max(0.018, px), 0.0, s2) * near * 0.8);
          vec2 r3 = abs(fract(f2 / 0.3) - 0.5) * 0.3; c = mix(c, c * 0.68, step(length(r3), 0.03) * step(s2, 0.16) * step(0.05, s2) * (1.0 - smoothstep(0.006, 0.02, px))); }
        // what winters have left on something this size: long dark runs, and pale salt where the wind comes from
        { float big = clamp(uTall.x / 100.0, 0.0, 1.0), z = clamp(uTall.x, 30.0, 400.0), run2 = noise(vec3(q.x / z * 46.0, q.y / z * 2.4, 3.0)) * 0.65 + noise(vec3(q.x / z * 150.0, q.y / z * 5.0, 7.0)) * 0.35, wash = fbm(vObj / z * 9.0);
          // hatches a person fits through, and the lamps over them
          vec2 hc = vec2(9.0, 6.5), hq = q + vec2(0.0, hash(vec3(floor(q.x / hc.x), 2.0, 9.0)) * 3.0), hi = floor(hq / hc), hf = (fract(hq / hc) - 0.5) * hc; float hh = hash(vec3(hi, float(vMore.y) + 3.0)) , here = step(0.86, hh) * step(0.6, big) * step(a.y, 0.75), door = step(abs(hf.x), 0.55) * step(abs(hf.y), 1.0);
          c = mix(c, c * 0.42, here * door * (1.0 - smoothstep(0.2, 0.7, px))); float lamp_ = here * step(0.93, hh) * smoothstep(max(0.22, px * 1.1), max(0.1, px * 0.4), length(hf - vec2(0.0, 1.5))) * (1.0 - smoothstep(0.5, 1.6, px)); glow += vec3(1.0, 0.68, 0.3) * lamp_ * 1.6;
          c *= 1.0 - big * (smoothstep(0.52, 0.7, run2) * 0.3 + smoothstep(0.45, 0.62, wash) * 0.2); c = mix(c, vec3(0.62, 0.64, 0.66), big * smoothstep(0.62, 0.7, wash) * 0.16); }
        vec2 rv = abs(fract(f / 0.25) - 0.5) * 0.25; if (px < 0.02) c = mix(c, c * 0.7, step(length(rv), 0.022) * step(seam, 0.2) * step(0.07, seam));
        float run = a.y > 0.7 ? 0.0 : noise(vec3(q.x * 2.3, q.y * 0.22, float(vMore.y))) * smoothstep(-1.0, 0.95, f.y); c = mix(c, uDirt.rgb, smoothstep(0.52, 0.72, run) * uDirt.a);
        g = mix(g, noise(vec3(vObj * 0.35)), 0.5);
      }
      if (m == LIT) { // cabins: some with the light on
        float w = crisp.r * step(0.4, crisp.a), on = step(0.5, crisp.g / max(crisp.r, 0.01)) * w; if (w < 0.3) discard; // sharper than it should be, or the windows melt away in the distance
        c = mix(vec3(0.07, 0.1, 0.24), vec3(1.0, 0.8, 0.36), on); c *= 1.0 - 0.6 * crisp.b * on; glow = vec3(1.0, 0.62, 0.22) * on * 0.75 * (1.0 - 0.7 * crisp.b); ao = 1.0;
      }
#ifdef INDOOR
      if (m == WOOD) c = wooden(c, vUv, float(vMore.y), px);
      if (m == WEAVE) c = woven(c, vUv, flat2(vObj, vOn), float(vMore.y), px);
      if (m == RUG) c = rugged(vUv, c, px);
      if (m == EMBER) {
        if (vCol.b > 0.9) { // a flame: a picture that stands on the logs. It licks upwards and never flashes
          vec2 u = vUv; float f = fbm(vec3((u.x - 0.5) * 3.2 + float(vMore.y), u.y * 2.0 - uTime * 1.15, uTime * 0.25)), k = 1.12 - abs(u.x - 0.5) * 2.1 - u.y * (1.75 - uFire * 0.75) + (f - 0.5) * 1.5; if (k < 0.2) discard;
          c = mix(vec3(0.93, 0.33, 0.1), vec3(1.0, 0.72, 0.25), smoothstep(0.38, 0.46, k)); c = mix(c, vec3(1.0, 0.95, 0.68), smoothstep(0.72, 0.8, k)); glow = c * 0.7; line = 0.0;
        } else { // the pane of the stove: soot in its corners
          vec2 u = abs(vUv - 0.5) * 2.0; float k = max(u.x, u.y) + (noise(vec3(vUv * 7.0, 2.0)) - 0.5) * 0.5; if (k < 0.86) discard; c = mix(vec3(0.1, 0.07, 0.06), vec3(0.5, 0.2, 0.08), uFire * smoothstep(1.2, 0.8, k)); line = 0.0;
        }
      }
#endif
      float s = shadow(vPos, n), l = dot(n, uL) * 0.9 + 0.1; if (skin) s = max(s, 0.62);
      float t = min(l, s * 1.5 - 0.32) + (ao - 0.75) * 0.75 + (fbm(vObj * 17.0 * pow(1.4 / max(uTall.x, 1.4), 0.75)) - 0.5) * 0.3 + (g - 0.5) * 0.16;
      t -= uAir.w * 0.25;
      vec4 w = lamps(vPos, n); float pool = smoothstep(0.1, 0.16, w.a + (g - 0.5) * 0.1); t += pool * 0.3;
      vec3 up = vNor / max(length(vNor), 0.01);
      if (uDust.a > 0.0 && m != LIGHT && m != LIT && m != DECAL) { // snow, dust or moss on whatever looks up. It lies on the machine, so it goes where the machine goes: vObj, never vPos
        float k = up.y + (noise(vObj * 0.9 + float(vMore.y)) - 0.5) * 0.7 + (noise(vObj * 5.0) - 0.5) * 0.3; k = smoothstep(1.32 - uDust.a * 0.6, 1.37 - uDust.a * 0.6, k) * step(0.35, ao); c = mix(c, uDust.rgb, k);
      }
      vec3 o = pen(c, t, g); float one = smoothstep(0.17, 0.12, t);
      o *= 1.0 - smoothstep(0.55, 0.62, g) * 0.045;
      if (pool > 0.0) o = mix(o, o * 0.7 + w.rgb / max(w.a, 0.001) * 0.42, pool * 0.45);
      float miss = smoothstep(0.735, 0.76, streak(0.7, 0.8)) * smoothstep(0.45, 0.75, l) * (1.0 - one) * (skin || m == LIT || m == LINK || m == BARK || m == LEAF ? 0.0 : m == HULL ? 0.35 : 1.0);
      o = mix(o, vec3(0.99), miss * 0.8 * (1.0 - uAir.w * 0.6));
      if (m == SKIN || m == HAIR || m == LEATHER) o = mix(o, vec3(0.03, 0.04, 0.12), smoothstep(-0.16, -0.36, vBend) * 0.92);
      if (m == SKIN || m == HAIR) o = mix(o, vec3(0.47, 0.72, 0.98), smoothstep(0.1, 0.3, vBend) * smoothstep(0.35, 0.6, l) * 0.55);
#ifdef INDOOR
      { vec3 q = (uRoom * vec4(vPos, 1.0)).xyz; float in_ = roomy(q); if (in_ > 0.0) { vec3 k = roomLight(c, q, normalize(mat3(uRoom) * n), ao, g, step(0.45, s) * smoothstep(0.1, 0.3, l)); o = mix(o, k, in_); line = mix(line, min(line, vMore.w == 1 ? 0.34 : 0.67), in_); } if (m == EMBER) o = c; }
#endif
      if (m == EYE) o = mix(vec3(0.9, 0.95, 1.0), vec3(0.02, 0.03, 0.1), pupil(0.42));
      if (m == PANE) { // the sky in dark glass, with two strokes of paper
        vec3 r = reflect(-v, n); float a = dot(vObj, vec3(0.62, 0.7, 0.62)) / clamp(uTall.x * 0.09, 0.35, 3.0), k = abs(fract(a) - 0.5);
        o = mix(vec3(0.05, 0.09, 0.3), mix(uHaze, uTop, 0.55) * vec3(0.55, 0.7, 0.95), smoothstep(-0.1, 0.9, r.y) * 0.75); o = mix(o, vec3(0.9, 0.97, 1.0), smoothstep(0.1, 0.07, k) * 0.7 * smoothstep(-0.4, 0.3, l)); line *= 0.6;
      }
      if (m == LIT) o = c;
      if (m == LIGHT) { float b = vCol.g < 0.4 && vCol.r > 0.9 ? uBlink : 1.0; o = mix(c, vec3(1.0), smoothstep(0.72, 0.8, dot(n, normalize(uL + v * 0.6))) * 0.9 * round_); glow = c * 0.75 * b; o *= 0.55 + 0.45 * b; }
      if (filled) { o = vec3(0.045, 0.045, 0.06); glow = vec3(0.0); line = 0.0; }
      put(o, glow, vPos, n, float(vMore.y), line);
    }`;

  const DEPTH = `precision highp float; out vec4 o; void main() { o = vec4(1.0); }`;
  const QUAD = `in vec3 position; out vec2 vAt; void main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.99999, 1.0); }`;

  // ------------------------------------------------------------------ the sky
  const SKY = `${LIB} ${OUT}
    in vec2 vAt; uniform mat4 uBack; uniform float uPaper, uNight; uniform vec3 uMoon;
    void main() {
      vec4 a = uBack * vec4(vAt * 2.0 - 1.0, 1.0, 1.0); vec3 d = normalize(a.xyz / a.w - uEye);
      if (uPaper > 0.5) { oCol = vec4(vec3(0.972, 0.966, 0.945) - (noise(vec3(gl_FragCoord.xy * 0.5, 1.0)) - 0.5) * 0.018, 0.0); oInk = vec4(4.0, 0.0, 0.0, 0.0); return; }
      float y = d.y, st = noise(vec3(d.x * 3.0 + d.z * 5.0, y * 46.0, d.z * 3.0)) - 0.5, id = 1.0;
      vec3 c = mix(uMid, uTop, smoothstep(0.08, 0.62, y + st * 0.06));
      // stars where the air is thin
      vec3 q = d * 210.0, f = fract(q) - 0.5; c = mix(c, vec3(1.0), step(0.9965, hash(floor(q))) * smoothstep(0.32, 0.1, length(f)) * smoothstep(0.35, 0.8, y) * 0.8);
      // the world this one goes round: bands, a ring, and half of it in its own night
      float md = dot(d, uMoon), R = 0.235; vec3 across = normalize(cross(uMoon, vec3(0.32, 1.0, 0.1))), high = cross(across, uMoon); vec2 m = vec2(dot(d, across), dot(d, high));
      float r = length(m); vec2 ring = vec2(m.x, m.y * 3.6 - m.x * 0.0); float rr = length(ring);
      if (md > 0.0) {
        float band = noise(vec3(m.y * 34.0 + m.x * m.x * 9.0, 2.0, 1.0)) + (noise(vec3(m.x * 14.0, m.y * 70.0, 5.0)) - 0.5) * 0.5;
        vec3 ball = mix(mix(vec3(0.93, 0.62, 0.55), vec3(0.98, 0.84, 0.7), smoothstep(0.35, 0.38, band)), vec3(0.72, 0.42, 0.58), smoothstep(0.66, 0.69, band));
        vec3 nn = vec3(m / R, sqrt(max(1.0 - r * r / (R * R), 0.0))); float li = dot(nn, normalize(vec3(dot(uL, across), dot(uL, high), -dot(uL, uMoon) * 0.6 + 0.25)));
        ball = mix(ball * vec3(0.42, 0.4, 0.66), ball, smoothstep(-0.02, 0.06, li + st * 0.12));
        float rm = (rr - 0.33) / 0.2, bars = 0.55 + 0.45 * step(0.35, noise(vec3(rr * 90.0, 3.0, 3.0))), on = step(0.0, rm) * step(rm, 1.0) * bars; bool front = m.y < 0.0;
        float inBall = smoothstep(R, R - 0.0018, r); vec3 rc = mix(vec3(0.98, 0.88, 0.78), vec3(0.85, 0.6, 0.62), step(0.6, noise(vec3(rr * 60.0, 1.0, 9.0))));
        vec3 k = c; float cover = 0.0; if (!front) { k = mix(k, rc, on * 0.75); cover = on; } k = mix(k, ball, inBall); cover = max(cover, inBall); if (front) { k = mix(k, rc, on * 0.85); cover = max(cover, on); }
        c = mix(c, k, 0.62 * smoothstep(-0.02, 0.2, y)); if (inBall > 0.5) id = 2.0; if (on > 0.5 && (front || inBall < 0.5)) id = 3.0;
      }
      // long clouds, laid on with the side of a brush
      if (y > 0.015 && uDeck.w >= 0.0) { // below 0: clouds are switched off
        vec2 p = (uEye.xz + d.xz * ((1900.0 - uEye.y * 0.6) / y)) * 0.00028 + vec2(uTime * 0.0011, 0.0); float far = smoothstep(0.02, 0.12, y);
        float k = fbm(vec3(p.x * 1.0 + p.y * 0.3, p.y * 2.6, 2.0)) + (noise(vec3(p.x * 6.0, p.y * 24.0, 4.0)) - 0.5) * 0.14;
        float body = smoothstep(0.56, 0.575, k), lit = smoothstep(0.62, 0.635, k + (noise(vec3(p * 9.0, 7.0)) - 0.5) * 0.1); vec3 cc = mix(mix(uMid, vec3(1.0), 0.5), mix(uGlow, vec3(1.0), 0.6), lit);
        c = mix(c, cc, body * 0.85 * far);
      }
      float sun = dot(d, uL); vec3 h = airColour(d), glow = vec3(0.0);
      c = mix(c, h, exp(-max(y, 0.0) * 9.0)); if (y < 0.0) c = h;
      c = mix(c, uGlow, smoothstep(0.93, 1.0, sun) * 0.45 + smoothstep(0.99, 1.0, sun) * 0.3); if (sun > 0.99955) { c = vec3(1.0, 0.99, 0.93); glow = uGlow * 1.5; id = 4.0; }
      c = mix(c, uHaze * 0.5, uAir.w);
      if (uNight > 0.01 && y > 0.03) { // northern lights: folded curtains, three deep, that wander
        vec2 p = d.xz / (y + 0.16); float lay = 0.0, top = 0.0;
        for (int i = 0; i < 3; i++) { float f = float(i), x = p.x * 0.8 + p.y * 0.35 + f * 1.7, fold = noise(vec3(x * 0.9, uTime * 0.02 + f * 5.0, f)) * 2.2 + noise(vec3(x * 2.7, uTime * 0.05, f + 4.0)) * 0.5, e = p.y - p.x * 0.3 - fold + 0.6 + f * 1.1, ray = 0.45 + 0.55 * noise(vec3(x * 13.0 + fold * 3.0, uTime * 0.11, f + 9.0)); float b = smoothstep(-0.05, 0.02, e) * smoothstep(0.85, 0.0, e) * ray; lay += b; top += b * smoothstep(0.1, 0.6, e); }
        c += (mix(vec3(0.16, 0.62, 0.46), vec3(0.42, 0.26, 0.62), clamp(top / max(lay, 0.01), 0.0, 1.0)) * lay) * uNight * smoothstep(0.03, 0.2, y) * 0.62;
      }
      { vec2 k = deck(uEye + d * 24000.0); c = mix(c, cloudColour(d, k.y), k.x); glow *= 1.0 - k.x; if (k.x > 0.5) id = 1.0; }
      oCol = vec4(c + glow, id > 1.5 ? 0.62 : 1.0); oInk = vec4(id * 4.0, 0.0, 0.0, 0.0);
    }`;

  // ------------------------------------------------------------------ flat ground for the yard: paper with a hatched shadow
  const PAPER = `${LIB} ${SHADOW} ${OUT} in vec3 vPos; uniform float uSpan;
    void main() {
      float s = 1.0 - shadow(vPos, vec3(0.0, 1.0, 0.0)), k = 3.0 / uSpan; vec2 q = mat2(0.82, 0.57, -0.57, 0.82) * vPos.xz * k;
      float hatch = noise(vec3(q.x * 5.0, q.y * 60.0, 2.0)) * 0.55 + noise(vec3(q.x * 9.0, q.y * 130.0, 5.0)) * 0.3, m = smoothstep(0.62, 0.42, hatch + (1.0 - s) * 0.95);
      vec3 c = vec3(0.972, 0.966, 0.945) - (noise(vec3(gl_FragCoord.xy * 0.5, 1.0)) - 0.5) * 0.018;
      // a chequered metre rule, so that sizes can be read off
      vec2 a = abs(vPos.xz); float px = length(uEye - vPos) * uPix, cell = uSpan > 60.0 ? 10.0 : 1.0; vec2 f = abs(fract(vPos.xz / cell + 0.5) - 0.5) * cell; float grid = smoothstep(px * 1.2, 0.0, min(f.x, f.y)) * smoothstep(uSpan * 1.6, uSpan * 0.6, length(vPos.xz));
      c = mix(c, vec3(0.83, 0.85, 0.9), grid * 0.55); c = mix(c, vec3(0.7, 0.705, 0.73), m * 0.85);
      oCol = vec4(c, 0.0); oInk = vec4(4.0, 0.0, 0.0, 0.0);
    }`;

  // ------------------------------------------------------------------ the end
  const END = `precision highp float; in vec2 vAt; out vec4 o; uniform sampler2D uMain, uInk, uGlowMap, uRays; uniform vec2 uSize; uniform float uUnit, uDark, uFast, uRayOn, uGlowOn; uniform vec3 uHaze, uGlow;
    float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float noise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(vec3(i, 1.0)), hash(vec3(i + vec2(1, 0), 1.0)), f.x), mix(hash(vec3(i + vec2(0, 1), 1.0)), hash(vec3(i + vec2(1, 1), 1.0)), f.x), f.y); }
    float ink(vec2 uv, float r, out float air) {
      vec4 c = textureLod(uInk, uv, 0.0); float id = floor(c.x / 4.0), w = (c.x - id * 4.0) / 3.0, e = 0.0, near = c.w; vec2 at = uv;
      for (int i = 0; i < 4; i++) {
        float a = float(i) * 0.7854 + 0.35; vec2 d = vec2(cos(a), sin(a)) * r / uSize; vec4 p = textureLod(uInk, uv + d, 0.0), q = textureLod(uInk, uv - d, 0.0);
        float ip = floor(p.x / 4.0), iq = floor(q.x / 4.0), wp = (p.x - ip * 4.0) / 3.0, wq = (q.x - iq * 4.0) / 3.0;
        if (p.w > near) { near = p.w; at = uv + d; } if (q.w > near) { near = q.w; at = uv - d; }
        // one over the distance is flat on a flat face, so only a step or a fold bends it
        float top = max(c.w, max(p.w, q.w)), bend = abs(p.w + q.w - 2.0 * c.w) / max(top, 1e-7);
        // bare ground seen from the side is all folds: far off, only one hill in front of another counts
        float g = ip == 1.0 && iq == 1.0 && id == 1.0 && min(p.w, q.w) > 0.0 ? smoothstep(1.0 / 25.0, 1.0 / 160.0, top) : 0.0;
        e = max(e, smoothstep(0.05 + 0.25 * g, 0.16 + 0.44 * g, bend) * (0.55 + 0.45 * max(w, max(wp, wq))));
        if (ip != id || iq != id) { float lw = max(w, max(wp, wq)); e = max(e, lw > 0.4 ? lw : mix(lw, 0.8, smoothstep(0.03, 0.12, bend) * step(0.1, lw))); }
        vec2 fold = abs(p.yz - q.yz); e = max(e, smoothstep(0.55, 0.9, fold.x + fold.y) * min(wp, wq) * 0.8 * (ip == iq ? 1.0 : 0.0));
      }
      air = textureLod(uMain, at, 0.0).a;
      return e;
    }
    void main() {
#ifdef PLAIN
      vec3 col = textureLod(uMain, vAt, 0.0).rgb;
#else
      vec2 p = vAt * uSize, w = (vec2(noise(p / uUnit * 0.05), noise(p / uUnit * 0.05 + 40.0)) - 0.5) * uUnit * 1.6, q = vAt + w / uSize; float k = noise(p / uUnit * 0.028 + 9.0), air, thin, a2;
      vec4 c = textureLod(uMain, q, 0.0);
      float way_ = textureLod(uInk, q, 0.0).w, far = 1.0 - smoothstep(1.0 / 900.0, 1.0 / 70.0, way_); // a line as thick as a house makes the house a toy
      float e = ink(q, uUnit * (0.75 + 0.95 * k) * mix(1.0, 0.6, far), air) * mix(1.0, 0.62, far);
      // a heavier brush for what is close
      float close = smoothstep(0.07, 0.3, textureLod(uInk, q, 0.0).w); if (close > 0.0) e = max(e, ink(q, uUnit * (1.3 + 1.5 * k), a2) * close);
      vec3 inkc = mix(vec3(0.045, 0.045, 0.075), uHaze * 0.55, smoothstep(0.1, 0.95, air) * 0.8);
      vec3 col = mix(c.rgb, inkc, e * (1.0 - smoothstep(0.35, 0.9, air)));
#endif
      col += textureLod(uGlowMap, vAt, 0.0).rgb * 0.9 * uGlowOn; col += uGlow * textureLod(uRays, vAt, 0.0).r * uRayOn;
      vec2 v = vAt - 0.5; col *= 1.0 - dot(v, v) * (0.18 + uDark * 0.35);
      col = mix(col, vec3(1.0), uFast * smoothstep(0.32, 0.72, length(v * vec2(1.0, 0.8))) * step(0.72, noise(vec2(atan(v.y, v.x) * 38.0, floor(uFast * 7.0)))) * 0.5);
      o = vec4(min(col, 1.0), 1.0);
    }`;
  const BLUR = `precision highp float; in vec2 vAt; out vec4 o; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uCut;
    void main() { vec3 c = vec3(0.0); float w = 0.0; for (int i = -4; i <= 4; i++) { float g = exp(-float(i * i) / 7.0); vec3 s = min(textureLod(uFrom, vAt + uStep * float(i), 0.0).rgb, 4.0); c += max(s - uCut, 0.0) * g; w += g; } o = vec4(c / w, 1.0); }`;
  // light that falls past things: from every spot towards the sun, how much of the way is open sky
  const RAYS = `precision highp float; in vec2 vAt; out vec4 o; uniform sampler2D uFrom; uniform vec3 uSun; uniform float uWide;
    float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    void main() { vec2 d = uSun.xy - vAt, st = d / 18.0, p = vAt + st * hash(vec3(gl_FragCoord.xy, 5.0)); float a = 0.0, w = 1.0, sum = 0.0; for (int i = 0; i < 18; i++) { vec2 q = clamp(p, 0.001, 0.999); a += step(textureLod(uFrom, q, 0.0).w, 1e-6) * w; sum += w; w *= 0.94; p += st; } float l = length(d * vec2(uWide, 1.0)); a /= sum; o = vec4(vec3(a * a * smoothstep(1.25, 0.05, l) * uSun.z), 1.0); }`;
  // softens what is left of the steps along edges (the idea of FXAA, in a few lines)
  const SOFT = `precision highp float; in vec2 vAt; out vec4 o; uniform sampler2D uFrom; uniform vec2 uSize;
    float lum(vec3 c) { return dot(c, vec3(0.3, 0.6, 0.1)); }
    void main() {
      vec2 e = 1.0 / uSize; vec3 c = textureLod(uFrom, vAt, 0.0).rgb; float n = lum(textureLod(uFrom, vAt + vec2(0, e.y), 0.0).rgb), s = lum(textureLod(uFrom, vAt - vec2(0, e.y), 0.0).rgb), a = lum(textureLod(uFrom, vAt + vec2(e.x, 0), 0.0).rgb), w = lum(textureLod(uFrom, vAt - vec2(e.x, 0), 0.0).rgb), m = lum(c);
      float lo = min(m, min(min(n, s), min(a, w))), hi = max(m, max(max(n, s), max(a, w))); if (hi - lo < max(0.05, hi * 0.13)) { o = vec4(c, 1.0); return; }
      vec2 d = vec2(-(n - s), a - w); d /= max(min(abs(d.x), abs(d.y)), 0.02) ; d = clamp(d, -5.0, 5.0) * e;
      vec3 A = 0.5 * (textureLod(uFrom, vAt - d / 6.0, 0.0).rgb + textureLod(uFrom, vAt + d / 6.0, 0.0).rgb), B = A * 0.5 + 0.25 * (textureLod(uFrom, vAt - d * 0.5, 0.0).rgb + textureLod(uFrom, vAt + d * 0.5, 0.0).rgb); float b = lum(B);
      o = vec4(b < lo || b > hi ? A : B, 1.0);
    }`;

  /** What the air and the shade are like in each part of the world. thick: metres until two thirds of a thing are gone. */
  const AIRS = {
    paper: { top: '#5d86b8', mid: '#a9c6dc', haze: '#e9e9ea', glow: '#ffffff', dim: [0.72, 0.69, 0.78], deep: [0.5, 0.46, 0.6], thick: 1e7, high: 1e5, floor: 0, cloud: '#e9e9ea' },
    snow: { top: '#56667a', mid: '#94a2ae', haze: '#b9c2c9', glow: '#efe6d6', dim: [0.6, 0.66, 0.78], deep: [0.36, 0.41, 0.54], thick: 430, high: 120, floor: 0, cloud: '#aeb7bf' },
    sea: { top: '#3d5062', mid: '#76899a', haze: '#9fb0ba', glow: '#e6dcc4', dim: [0.55, 0.62, 0.74], deep: [0.32, 0.38, 0.52], thick: 560, high: 120, floor: 0, cloud: '#98a5ae' },
    canyon: { top: '#5b6470', mid: '#a89684', haze: '#c0a88e', glow: '#f0d9b0', dim: [0.66, 0.56, 0.6], deep: [0.4, 0.32, 0.4], thick: 700, high: 190, floor: 0, cloud: '#c3b29d' },
    forest: { top: '#4a5e66', mid: '#879a92', haze: '#9eae9f', glow: '#e9e3bd', dim: [0.5, 0.59, 0.6], deep: [0.29, 0.36, 0.4], thick: 420, high: 130, floor: 0, cloud: '#a3b0a6' },
    heath: { top: '#4f6276', mid: '#929e9f', haze: '#b1b4a7', glow: '#f3e3b8', dim: [0.58, 0.61, 0.68], deep: [0.35, 0.37, 0.46], thick: 620, high: 150, floor: 0, cloud: '#a9afa9' },
    cinder: { top: '#3a3d48', mid: '#726a68', haze: '#8b7d76', glow: '#e79a63', dim: [0.56, 0.52, 0.6], deep: [0.32, 0.29, 0.38], thick: 470, high: 170, floor: 0, cloud: '#6f6664' },
    pit: { top: '#40405a', mid: '#84748e', haze: '#a592a2', glow: '#eccbc6', dim: [0.58, 0.54, 0.7], deep: [0.34, 0.29, 0.46], thick: 560, high: 140, floor: 0, cloud: '#9c8c9b' },
    dusk: { top: '#1d2635', mid: '#3a4656', haze: '#566371', glow: '#c98e58', dim: [0.5, 0.56, 0.7], deep: [0.28, 0.32, 0.46], thick: 380, high: 120, floor: 0, cloud: '#3f4a58' },
    cave: { top: '#241630', mid: '#4a2450', haze: '#74386a', glow: '#d08a9c', dim: [0.56, 0.44, 0.64], deep: [0.32, 0.23, 0.44], thick: 620, high: 2000, floor: -300, cloud: '#74386a' },
  };

  const VIEW = new THREE.Matrix4(), PLANES = new Float64Array(24), EYE = new Float64Array(24), same = function () { return this; };
  /** The six sides of what a camera sees. */
  function planes(cam, P) {
    const m = VIEW.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
    [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]].forEach(([a, s], i) => { const x = m[3] + s * m[a], y = m[7] + s * m[4 + a], z = m[11] + s * m[8 + a], w = m[15] + s * m[12 + a], l = Math.hypot(x, y, z) || 1; P[i * 4] = x / l; P[i * 4 + 1] = y / l; P[i * 4 + 2] = z / l; P[i * 4 + 3] = w / l; });
  }
  const within = (x, y, z, r) => { const P = PLANES; for (let i = 0; i < 24; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -r) return false; return true; };
  /** What gather() knows of a thing. loose: it says itself what to leave out, and is always drawn. */
  function item(o) {
    const it = (o.item = { o, d: o.userData, loose: !o.frustumCulled, soft: o.material.transparent, x: 0, y: 0, z: 0, r: 0, mid: 0, near: 0, key: 0, balls: null, when: 0, at: null });
    o.frustumCulled = false; o.modelViewMatrix.multiplyMatrices = same; o.normalMatrix.getNormalMatrix = same; // no shader here asks for these two, and three.js works them out for every thing and camera
    return it;
  }

  function dice() {
    const px = new Uint8Array(NOISE ** 3); let s = 9; for (let i = 0; i < px.length; i++) { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0; px[i] = Math.imul(s ^ (s >>> 12), 0x297a2d39) >>> 24; }
    const t = new THREE.Data3DTexture(px, NOISE, NOISE, NOISE); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }

  class Look {
    constructor(canvas) {
      const r = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!H.debug }));
      if (!r.capabilities.isWebGL2) throw new Error('This game needs WebGL 2');
      const gl = r.getContext();
      if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This graphics chip cannot paint into half floats');
      this.maker = (() => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; })();
      this.soft = /swiftshader|llvmpipe|software|basic render/i.test(this.maker) && !/[?&]fancy\b/.test(location.search); // no graphics chip
      this.pic = { shadows: 4, lines: true, glow: true, shafts: true, clouds: true, north: true, mist: true, dust: true }; // what is switched on (picture.js); shadows: how many of the four squares
      this.ease = 0; // 0 to 3: how much is left out for a slow PC (simpler far things sooner, shadows less often)
      r.autoClear = false; r.setPixelRatio(1); r.shadowMap.enabled = false; r.info.autoReset = false;
      this.many = gl.getExtension('WEBGL_multi_draw');
      this.canvas = canvas; this.scene = new THREE.Scene(); this.scene.matrixAutoUpdate = false;
      this.cam = new THREE.PerspectiveCamera(60, 1, NEAR, FAR); this.sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.lamps = []; this.w = this.h = 0; this.scale = 1; this.dust = {};
      const u = (value) => ({ value });
      this.shade = this.depth(SHADE * 2);
      this.u = { uNoise: u(dice()), uEye: u(V3()), uL: u(V3(-0.6, 0.52, 0.6).normalize()), uTop: u(V3()), uMid: u(V3()), uHaze: u(V3()), uGlow: u(V3()), uDim: u(V3()), uDeep: u(V3()), uAir: u(new THREE.Vector4()), uDeck: u(new THREE.Vector4(0, 0, 0, 0)), uCloud: u(V3(0.8, 0.82, 0.85)), uTime: u(0), uPix: u(0.001),
        uShade: u(this.shade.depthTexture), uCast: u(CASTS.map(() => new THREE.Matrix4())), uCastSize: u(new THREE.Vector4(...CASTS)), uShadeOn: u(1), uLampAt: u(Array.from({ length: LAMPS }, () => new THREE.Vector4())), uLampCol: u(Array.from({ length: LAMPS }, () => V3())),
        uAtlas: u(H.atlas.paint()), uBlink: u(1), uMoon: u(V3(0.42, 0.4, -0.82).normalize()), uPaper: u(0), uSpan: u(3), uGale: u(new THREE.Vector4(1, 0, 0, 0)), uWet: u(new THREE.Vector2()), uNight: u(0) };
      this.room = { uRoom: u(new THREE.Matrix4()), uRoomDim: u(new THREE.Vector4(0, 0, 0, 0)), uSunIn: u(V3()), uFire: u(0), uBulbAt: u(Array.from({ length: BULBS }, () => new THREE.Vector4())), uBulbCol: u(Array.from({ length: BULBS }, () => V3())) };
      this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
      this.quad.frustumCulled = false; this.flat = new THREE.Scene(); this.flat.add(this.quad);
      this.sky = this.raw(QUAD, SKY, { ...this.u, uBack: u(new THREE.Matrix4()) }, { depthTest: true, depthWrite: false }); // it lies behind everything (0.99999), so only what is left of the picture is painted
      this.end = this.screen(END, { uMain: u(null), uInk: u(null), uGlowMap: u(null), uSize: u(new THREE.Vector2()), uUnit: u(1), uDark: u(0), uFast: u(0), uHaze: this.u.uHaze, uGlow: this.u.uGlow, uRays: u(null), uRayOn: u(0), uGlowOn: u(1) });
      this.plain = this.raw(QUAD, END, this.end.uniforms, { depthTest: false, depthWrite: false, defines: { ...this.end.defines, PLAIN: 1 } }); // the same without lines
      this.rays = this.screen(RAYS, { uFrom: u(null), uSun: u(V3()), uWide: u(1) }); this.shafts = 1;
      this.blur = this.screen(BLUR, { uFrom: u(null), uStep: u(new THREE.Vector2()), uCut: u(0) });
      this.smooth = this.screen(SOFT, { uFrom: u(null), uSize: u(new THREE.Vector2()) });
      this.air = { ...AIRS.paper }; this.setAir({ paper: 1 });
      this.turn = 0; this.stats = {}; this.floor = -40; /* no ground is lower that a shadow could fall on */ this.simple = 1; /* how many pixels a simple version of a machine may be off; 0: always all of it */ this.items = []; this.spare = []; this.stage = new THREE.Scene(); this.stage.matrixWorldAutoUpdate = false; r.sortObjects = false; // see() puts them in order
    }

    depth(size) {
      const t = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      t.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
      return t;
    }
    raw(vertexShader, fragmentShader, uniforms, { defines = {}, ...more } = {}) { return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, defines: { ...(this.soft ? { SUMS: 1 } : {}), ...defines }, ...more }); }
    screen(fragment, uniforms) { return this.raw(QUAD, fragment, uniforms, { depthTest: false, depthWrite: false }); }

    // ---------------------------------------------------------------- things
    /** rig.m has the bones; a dwarf's too. at: a THREE.Object3D that carries it (its matrixWorld is used). indoor: the light of the room reaches it. */
    made(geometry, rig, { skin = false, tall = 2, cover = null, dirt = '#7a4a2c', dirty = 0.55, balls = 0, indoor = false } = {}) {
      const n = skin ? 20 : [8, 16, 32, 64, 96, 128].find((k) => k * 16 >= rig.m.length), u = (value) => ({ value }), group = new THREE.Group(), bones = new Float32Array(n * 16);
      for (let i = 0; i < n; i++) bones[i * 16] = bones[i * 16 + 5] = bones[i * 16 + 10] = bones[i * 16 + 15] = 1;
      const belts = rig.model.belts || [];
      const uniforms = { ...this.u, ...(indoor ? this.room : {}), uBones: u(bones), uTall: u(new THREE.Vector2(tall, tall * 6)), uDust: u(cover ? new THREE.Vector4(...hex(cover[0]), cover[1]) : new THREE.Vector4(0, 0, 0, 0)), uDirt: u(new THREE.Vector4(...hex(dirt), dirty)), uPlain: u(0), uMine: u(0),
        uBelt: u(Array.from({ length: 4 }, (_, i) => { const b = belts[i]; return b ? new THREE.Vector4(b.y, b.r, b.z0, b.z1) : new THREE.Vector4(); })), uTurn: u(Array.from({ length: 4 }, (_, i) => new THREE.Vector4(belts[i] ? belts[i].n : 1, 0, 0, 0))) };
      const vert = madeVert(skin, n);
      const main = this.raw(vert, MADE, uniforms, { side: THREE.DoubleSide, defines: indoor ? { INDOOR: 1 } : {} }), depth = this.raw(vert, DEPTH, uniforms, { side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geometry.solid, main);
      mesh.userData = { main, depth, tall, bits: geometry.bits, rig }; if (geometry.bits) this.inBits(mesh);
      const settle = cover && (([c, a], k) => { const d = uniforms.uDust.value; [...hex(c)].forEach((v, i) => d.setComponent(i, d.getComponent(i) + (v - d.getComponent(i)) * k)); d.w += (a - d.w) * k; }); // what lies on it turns into what lies about
      group.add(mesh);
      if (geometry.glass) {
        const g = new THREE.Mesh(geometry.glass, this.raw(vert, MADE, uniforms, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.FrontSide }));
        g.userData = { main: g.material, glass: true, tall }; g.renderOrder = 5; group.add(g);
      }
      if (geometry.lights && geometry.lights.n) { // every lamp has a halo in the fog; from afar it is all that is left of it
        const L = geometry.lights, q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = L.n;
        q.setAttribute('aAt', new THREE.InstancedBufferAttribute(L.at, 4)); q.setAttribute('aTint', new THREE.InstancedBufferAttribute(L.tint, 4));
        const h = new THREE.Mesh(q, this.raw(`${LIB} in vec3 position; in vec4 aAt, aTint; uniform mat4 uBones[${n}], modelMatrix, viewMatrix, projectionMatrix; uniform float uBlink, uApart; out vec2 vAt; out vec4 vTint;
          void main() { vec3 w = (modelMatrix * uBones[int(aTint.w + 0.5)] * vec4(aAt.xyz, 1.0)).xyz, d = uEye - w; float L = length(d), far = L * uPix, r = max(min(aAt.w, 1.1) * 5.0, far * 5.0); vAt = position.xy; w += d / L * min(aAt.w * 1.5, L * 0.5);
            float k = (1.0 - air(w) * 0.8) * (1.0 - deck(w).x) * min(1.0, aAt.w * 9.0 / far) * smoothstep(1.0, 6.0, L / aAt.w), a = clamp(uApart / (far * 9.0), 0.0, 1.0); k *= max(a * a, 0.03); if (aTint.y < 0.45 && aTint.x > 0.6) k *= uBlink; vTint = vec4(aTint.rgb * k, k); vec4 v = viewMatrix * vec4(w, 1.0); v.xy += position.xy * r; gl_Position = projectionMatrix * v; }`,
          `precision highp float; layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; in vec2 vAt; in vec4 vTint; void main() { float r = length(vAt), k = max(0.0, 1.0 - r); k = k * k * k * 0.75 + smoothstep(0.26, 0.12, r) * 0.9; oCol = vec4(vTint.rgb * k, 0.0); oInk = vec4(0.0); }`,
          { ...uniforms, uApart: u((geometry.solid.boundingSphere.radius * 1.6) / Math.sqrt(L.n)) }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
        { const b = geometry.solid.boundingSphere; q.boundingSphere = new THREE.Sphere(b.center.clone(), b.radius * 1.08 + 5); } h.renderOrder = 7; h.userData = { main: h.material, part: 'glow' }; group.add(h);
      }
      if (rig.model.smokes && rig.model.smokes.length) group.add(this.smoke(rig.model.smokes.map((q) => [q[0], q[1], q[2], q[4] || 0.32, rig.index[q[3]]]), uniforms, n, geometry.solid.boundingSphere));
      group.userData = { uniforms, rig, settle, mine: uniforms.uMine, wear: () => { bones.set(rig.m); belts.forEach((b, i) => { uniforms.uTurn.value[i].y = rig.get(b.bone) || 0; }); }, tall };
      if (balls) group.userData.balls = Array.from({ length: balls }, () => new THREE.Sphere()); // a very long thing says where it is with several balls, because the one ball round all of it would be in every picture
      for (const c of group.children) { c.matrixWorld = group.matrixWorld; c.matrixAutoUpdate = false; c.userData.still = true; } // one matrix for all of it
      group.userData.wear();
      return group;
    }
    /** A mesh of which only some rows of triangles are drawn: d.rows, which see() works out for every camera. */
    inBits(mesh) {
      const g = mesh.geometry, d = mesh.userData, gl = this.gl.getContext(), many = this.many, type = g.index.array.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, size = g.index.array.BYTES_PER_ELEMENT; d.rows = [];
      mesh.onBeforeRender = () => g.setDrawRange(d.rows[0], d.rows[1]);
      mesh.onAfterRender = (r) => { // three.js has drawn the first row, and all is still set up for the others
        const R = d.rows, n = R.length / 2 - 1; if (n < 1) return; let sum = 0;
        if (many && n > 1) { const from = new Int32Array(n), len = new Int32Array(n); for (let i = 0; i < n; i++) { from[i] = R[i * 2 + 2] * size; len[i] = R[i * 2 + 3]; } many.multiDrawElementsWEBGL(gl.TRIANGLES, len, 0, type, from, 0, n); for (const k of len) sum += k; } else for (let i = 1; i <= n; i++) { gl.drawElements(gl.TRIANGLES, R[i * 2 + 1], type, R[i * 2] * size); sum += R[i * 2 + 1]; }
        r.info.update(sum, gl.TRIANGLES, 1);
      };
    }
    /** Smoke from chimneys: rows of [x, y, z, how wide, bone]. Every puff's place is worked out from the time, so it costs nothing to keep. */
    smoke(rows, uniforms, bones, ball) {
      const N = 26, q = new THREE.InstancedBufferGeometry(), at = [], how = []; rows.forEach((r, k) => { const n = r[3] > 1 ? N * 2 : N; for (let i = 0; i < n; i++) { at.push(r[0], r[1], r[2], r[3]); how.push(i / n, (k * 0.377 + i * 0.618) % 1, r[4]); } });
      q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = at.length / 4; q.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); q.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(how), 3));
      const m = this.raw(`${LIB} in vec3 position; in vec4 aAt; in vec3 aHow; uniform mat4 uBones[${bones}], modelMatrix, viewMatrix, projectionMatrix; out vec2 vAt; out vec3 vPos; out vec2 vHow;
        void main() { float r = aAt.w, life = 9.0 + r * 11.0, k = fract(uTime / life + aHow.x), w = r * (1.5 + 6.5 * k), high = r * 38.0 * k * (1.35 - 0.35 * k) * (0.92 + 0.08 * aHow.y); vec3 p = (modelMatrix * uBones[int(aHow.z + 0.5)] * vec4(aAt.xyz, 1.0)).xyz;
          p += vec3(0.86, 0.0, 0.5) * r * 40.0 * k * k + vec3(sin(k * 9.0 + aHow.y * 6.3), 0.0, cos(k * 7.0 + aHow.y * 6.3)) * r * 2.0 * k; p.y += high; vPos = p; vAt = position.xy; vHow = vec2(smoothstep(0.0, 0.05, k) * pow(max(1.0 - k, 0.0), 1.5) * smoothstep(0.35, 1.0, w / (length(uEye - p) * uPix * 2.2)), aHow.y * 40.0);
          vec4 v = viewMatrix * vec4(p, 1.0); v.xy += position.xy * w; gl_Position = projectionMatrix * v; if (vHow.x < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
        `${LIB} layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; in vec2 vAt, vHow; in vec3 vPos;
        void main() { float s = vHow.y, n = noise(vec3(vAt * 1.7 + s, s)) * 0.6 + noise(vec3(vAt * 4.0 + s, 3.0 + s)) * 0.3, r = length(vAt), k = smoothstep(1.0, 0.45, r + n * 0.75 - 0.25); k = smoothstep(0.1, 0.5, k) * vHow.x * 0.8; float up = smoothstep(-0.35, 0.3, vAt.y + (n - 0.45) * 0.9);
          vec3 c = mix(uHaze * 0.42, uHaze * 0.8 + 0.1, up), d = vPos - uEye; c = mix(c, airColour(normalize(d)), air(vPos)); oCol = vec4(c * k, k); oInk = vec4(0.0); }`, uniforms, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      const most = Math.max(...rows.map((r) => r[3])), h = new THREE.Mesh(q, m); q.boundingSphere = new THREE.Sphere(ball.center.clone().add(V3(20 * most, 23 * most, 12 * most)), ball.radius + 34 * most); h.renderOrder = 6; h.userData = { main: m, part: 'mist' }; return h;
    }
    /** Many of one figure that walks, in one go. model: made by walker() in folk.py: its bones are named, and its step says how it goes.
     *  Every time: clear_(), put(how far off, x, y, z, yaw, size, gone, going, dye) for each, and show(). gone: metres walked, going: 0 stands, 1 walks. */
    crowd(geometry, model, most) {
      const S = model.step || { leg: 1, swing: 1, knee: 0, arm: 0, hold: 0 }, V = geometry.bits[0].v, tiers = [];
      // what each bone is: 1 head, 2 arm, 3 forearm, 4 thigh, 5 shin; plus or minus for left and right. And what it hangs on
      const bones = model.bones.map((b) => { const m = model.move[b], k = ['head', 'arm', 'fore', 'thigh', 'shin'].findIndex((q) => b.startsWith(q)) + 1; return new THREE.Vector4(...(m ? m.at : [0, 0, 0]), k * (b.endsWith('R') ? -1 : 1)); }), up = model.bones.map((b) => (model.move[b] ? Math.max(0, model.bones.indexOf(model.move[b].up)) : 0)); while (bones.length < 12) { bones.push(new THREE.Vector4()); up.push(0); }
      const rad = Math.PI / 180, uniforms = { ...this.u, uTall: { value: new THREE.Vector2(model.tall, model.tall * 6) }, uDust: { value: new THREE.Vector4(0, 0, 0, 0) }, uDirt: { value: new THREE.Vector4(...hex('#7a4a2c'), 0.4) }, uPlain: { value: 0 }, uMine: { value: 0 }, uJoint: { value: bones }, uUp: { value: up }, uStep: { value: new THREE.Vector4(S.leg, S.swing * rad, S.knee * rad, S.arm * rad) }, uHold: { value: S.hold * rad }, uDye: { value: ['#873f35', '#b48b3c', '#46706e', '#454f5c', '#667552', '#c4bba6', '#3c5170', '#a45b48', '#7d4a33'].map((c) => new THREE.Vector3(...hex(c))) } }; // worn paint, as on the machines
      const vert = `${LIB} in vec3 position, aLie; in vec4 aNor, aCol, aMore, aAt, aHow; in vec2 aUv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec4 uJoint[12], uStep; uniform float uUp[12], uHold; uniform vec3 uDye[9];
        out vec3 vPos, vObj, vNor, vOn; out vec4 vCol; out vec2 vUv; out float vBend; flat out ivec4 vMore; out float vMine;
        float swing(float kind, float ph, float go) { float s = kind < 0.0 ? -1.0 : 1.0, k = abs(kind), a = sin(ph) * s, b = cos(ph) * s;
          if (k > 4.5) return (max(b, 0.0) * uStep.z + 0.06) * go; if (k > 3.5) return -a * uStep.y * go; if (k > 2.5) return min(uHold * 0.35 - 0.32 * go, 0.0); if (k > 1.5) return a * uStep.w * go + uHold; return 0.0; }
        void turn(inout vec3 p, inout vec3 n, vec3 at, float a) { float c = cos(a), s = sin(a); p -= at; p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); p += at; n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
        void main() { vMore = ivec4(aMore + 0.5); int b = vMore.z; float go = fract(aHow.z) * 1.0101, dye = floor(aHow.z) / 64.0, seed = aHow.w, ph = aHow.y / (4.0 * uStep.x * sin(uStep.y)) * 6.2831853 + seed * 6.28; vec3 p = position, n = aNor.xyz; vec4 J = uJoint[b];
          if (abs(J.w) > 1.5) { turn(p, n, J.xyz, swing(J.w, ph, go)); int u = int(uUp[b] + 0.5); if (u > 0) turn(p, n, uJoint[u].xyz, swing(uJoint[u].w, ph, go)); }
          else if (abs(J.w) > 0.5) { float a = (sin(uTime * 0.6 + seed * 40.0) * 0.5 + sin(uTime * 0.23 + seed * 17.0) * 0.5) * mix(0.8, 0.25, go), c = cos(a), s = sin(a); p -= J.xyz; p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); p += J.xyz; n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); }
          float roll = sin(ph) * 0.055 * go, sway = sin(ph) * uStep.y * go; p.y += -uStep.x * (1.0 - cos(sway)) + (1.0 - go) * sin(uTime * 1.6 + seed * 30.0) * 0.004 * p.y * step(0.01, uStep.z); p.xy += vec2(-p.y, p.x) * roll; n.xy += vec2(-n.y, n.x) * roll;
          p.z = min(p.z, aLie.z); { float e = cos(aLie.y), f = sin(aLie.y); p.xy = vec2(p.x * e - p.y * f, p.x * f + p.y * e); n.xy = vec2(n.x * e - n.y * f, n.x * f + n.y * e); e = cos(aLie.x); f = sin(aLie.x); p.yz = vec2(p.y * e - p.z * f, p.y * f + p.z * e); n.yz = vec2(n.y * e - n.z * f, n.y * f + n.z * e); } // cut off, leaning
          float c = cos(aAt.w), s = sin(aAt.w); vec3 w = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) * aHow.x + aAt.xyz; vNor = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
          vPos = w; vObj = position; vOn = aNor.xyz; vCol = aCol; vUv = aUv; vBend = aNor.w; vMine = 0.0;
          float hi = max(aCol.r, max(aCol.g, aCol.b)), lo = min(aCol.r, min(aCol.g, aCol.b)); // the coloured parts of a suit, in another colour
          if (vMore.x != LIGHT && hi - lo > 0.13 && dye > 0.02) { vec3 q = uDye[int(dye * 63.0 + 0.5) % 9]; vCol.rgb = mix(aCol.rgb, q * (0.45 + hi), 0.88); }
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
      // One set for every version of the figure (dev/models/hobnail/lods.cjs), from the full one to the simplest; put() picks by how far off somebody is
      const main = this.raw(vert, MADE, uniforms, { side: THREE.DoubleSide }), depth = this.raw(vert, DEPTH, uniforms, { side: THREE.DoubleSide }), group = new THREE.Group(), row = (g, k, w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * w), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
      V.forEach(([s, c], l) => {
        if (!c || (l && V[l - 1][1] === c)) return; const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'aNor', 'aCol', 'aMore', 'aUv']) g.setAttribute(k, geometry.solid.getAttribute(k)); g.setIndex(geometry.solid.index); g.instanceCount = 0;
        const t = { g, off: l ? H.OFF[l - 1] : 0, A: row(g, 'aAt', 4), B: row(g, 'aHow', 4), C: row(g, 'aLie', 3), n: 0, near: 0, lies: false }, mesh = (t.mesh = new THREE.Mesh(g, main)), sun = (r) => { let q = l; while (q + 1 < V.length && V[q + 1][1] && H.OFF[q] <= r) q++; return V[q]; };
        mesh.frustumCulled = false; mesh.visible = false; mesh.userData = { main, depth, tall: model.tall, casts: 3, from: 0 }; tiers.push(t); group.add(mesh);
        mesh.onBeforeRender = (r, q, cam) => { const [a, b] = cam.isOrthographicCamera ? sun((cam.right / SHADE) * 3) : [s, c]; g.setDrawRange(a, b); g.instanceCount = cam.far < FAR ? t.near : t.n; }; // the near half of the picture draws the near ones only: put() them first
      });
      /** d: how far off. The ones for the near half of the picture first, then near(), then the others, then show(). */
      group.put = (d, x, y, z, yaw, size, gone, going, dye, seed, pitch = 0, roll = 0, cut = 99) => {
        const may = (d * this.u.uPix.value * (this.rough || 1)) / size; let t = tiers[0]; for (const q of tiers) if (q.off <= may) t = q; const i = t.n++;
        t.A.setXYZW(i, x, y, z, yaw); t.C.setXYZ(i, pitch, roll, cut); t.lies = t.lies || pitch !== 0 || roll !== 0 || cut !== 99; t.B.setXYZW(i, size, gone, Math.floor(dye * 63) + Math.min(0.99, going * 0.99), seed);
      };
      group.clear_ = () => { for (const t of tiers) t.n = t.near = 0; }; group.near = () => { for (const t of tiers) t.near = t.n; };
      group.show = () => { const k = this.u.uPix.value * (this.rough || 1); for (const t of tiers) { const n = t.n; t.mesh.visible = n > 0; t.mesh.userData.from = t.off / k; if (!n) continue; for (const [a, w] of [[t.A, 4], [t.B, 4]]) { a.updateRange.count = n * w; a.needsUpdate = true; } if (t.lies || !t.C.version) { t.C.updateRange.count = -1; t.C.needsUpdate = true; } } };
      return group;
    }
    /** A beam in the fog, 1 m long and 1 m wide at its end until it is scaled; it points along +z. */
    beam(colour = '#ffd9a0') {
      const g = new THREE.CylinderGeometry(0.5, 0.012, 1, 40, 12, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), m = this.own(`${LIB} in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vPos, vAt; void main() { vAt = position; vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, `${LIB}
        layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; in vec3 vPos, vAt; uniform mat4 modelMatrix; uniform vec3 uTint; uniform float uStrong;
        void main() { // thicker where the line of sight goes through more of it
          vec3 o = normalize(mat3(modelMatrix) * vec3(vAt.xy, 0.0)), d = normalize(uEye - vPos); float k = abs(dot(o, d)); k = smoothstep(0.0, 0.75, k); k *= k * uStrong * mix(1.0, 0.1, smoothstep(0.0, 1.0, vAt.z)) * (0.72 + 0.5 * noise(vPos * 0.03 + vec3(uTime * 0.3, 0.0, 0.0))) * (1.0 - air(vPos) * 0.8);
          k = min(k, 0.9); oCol = vec4(uTint * k, k * 0.55); oInk = vec4(0.0); }`, { uTint: { value: hex(colour) }, uStrong: { value: 0.5 } }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, m); g.boundingSphere = new THREE.Sphere(V3(0, 0, 0.5), 0.75); mesh.renderOrder = 8; mesh.userData = { main: m }; return mesh;
    }
    /** Lamps with nothing to them but their halo: rows of [x, y, z, size]. */
    halos(rows, colour = '#ffd9a0') {
      const q = new THREE.InstancedBufferGeometry(), c = hex(colour), n = rows.length; q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = n; q.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(rows.flat()), 4));
      const m = this.raw(`${LIB} in vec3 position; in vec4 aAt; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uTint; out vec2 vAt; out vec4 vTint;
        void main() { vec3 w = aAt.xyz, d = uEye - w; float L = length(d), far = L * uPix, r = max(aAt.w * 7.0, far * 4.0); vAt = position.xy; float k = (1.0 - air(w) * 0.72) * (1.0 - deck(w).x) * min(1.0, aAt.w * 9.0 / far); vTint = vec4(uTint * k, k); vec4 v = viewMatrix * vec4(w, 1.0); v.xy += position.xy * r; gl_Position = projectionMatrix * v; }`,
        `precision highp float; layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; in vec2 vAt; in vec4 vTint; void main() { float r = length(vAt), k = max(0.0, 1.0 - r); k = k * k * k * 0.75 + smoothstep(0.26, 0.12, r) * 0.9; oCol = vec4(vTint.rgb * k, 0.0); oInk = vec4(0.0); }`,
        { ...this.u, uTint: { value: c } }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      const h = new THREE.Mesh(q, m); h.frustumCulled = false; h.renderOrder = 7; h.userData = { main: m, part: 'glow' }; return h;
    }
    /** Your own shader for ground, trees and water: gets the same light, air and lines. Give it `depth` to throw a shadow. */
    own(vertex, fragment, uniforms = {}, more = {}) { return this.raw(vertex, fragment, { ...this.u, ...uniforms }, more); }

    /** A piece of paper to stand on. */
    paper() {
      const m = this.own(`precision highp float; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vPos; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, PAPER);
      const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, m); mesh.scale.setScalar(9000); mesh.frustumCulled = false; mesh.userData = { main: m, tall: 1 };
      return mesh;
    }

    /** The weather of a place, or a mix: { snow: 0.7, sea: 0.3 }. */
    setAir(mix) {
      const sum = Object.values(mix).reduce((a, b) => a + b, 0) || 1, o = { top: V3(), mid: V3(), haze: V3(), glow: V3(), dim: V3(), deep: V3(), cloud: V3(), thin: 0, high: 0, floor: 0 };
      for (const [id, w] of Object.entries(mix)) { const a = AIRS[id], k = w / sum; if (k <= 0) continue; for (const c of ['top', 'mid', 'haze', 'glow', 'cloud']) o[c].addScaledVector(hex(a[c]), k); for (const c of ['dim', 'deep']) o[c].addScaledVector(V3(...a[c]), k); o.thin += k / a.thick; o.high += k * a.high; o.floor += k * a.floor; }
      const u = this.u; u.uTop.value.copy(o.top); u.uMid.value.copy(o.mid); u.uHaze.value.copy(o.haze); u.uGlow.value.copy(o.glow); u.uDim.value.copy(o.dim); u.uDeep.value.copy(o.deep); u.uCloud.value.copy(o.cloud);
      u.uAir.value.set(o.thin, o.high, o.floor, (mix.cave || 0) / sum);
    }

    // ---------------------------------------------------------------- one picture
    size(w, h) {
      w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
      if (w === this.w && h === this.h) return;
      this.w = w; this.h = h; this.gl.setSize(w, h, false);
      for (const t of [this.main, this.g1, this.g2, this.r1, this.r2, this.last]) if (t) t.dispose();
      const m = (this.main = new THREE.WebGLMultipleRenderTargets(w, h, 2, { stencilBuffer: true })); /* the stencil is not used: without it the depths get only 16 bits, and a window fights with its wall from 60 m on */ m.texture.forEach((t) => { t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; }); m.texture[1].minFilter = m.texture[1].magFilter = THREE.NearestFilter;
      const small = () => new THREE.WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), { type: THREE.HalfFloatType, depthBuffer: false });
      this.g1 = small(); this.g2 = small(); this.r1 = small(); this.r2 = small(); this.last = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    }
    fill(material, target) { this.quad.material = material; this.gl.setRenderTarget(target); this.gl.render(this.flat, this.cam); }

    // ---------------------------------------------------------------- what there is to draw
    // The scene is walked through once a picture: that is where everything gets its place, its bones and a ball round it. Then every
    // camera (four for the shadows, two for the picture) goes down that list and takes what it sees. three.js would walk through all of
    // it for each of them. userData.still on something says that neither it nor what is on it ever moves.
    gather(eye) {
      const out = this.items; out.length = 0; const top = this.scene;
      const walk = (o, still) => {
        const d = o.userData; if (!o.visible || (d.part && !this.pic[d.part])) return;
        if (!still) { if (o.matrixAutoUpdate) o.updateMatrix(); if (d.still) still = true; else if (!o.parent || o.parent === top) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); }
        if (d.wear) d.wear();
        if (o.isMesh || o.isPoints || o.isLine) {
          const it = o.item || item(o), g = o.geometry; let near = -1e9; it.balls = o.parent.userData.balls || null;
          if (!it.loose) {
            const s = g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere), c = s.center, e = o.matrixWorld.elements, x = c.x, y = c.y, z = c.z;
            it.x = e[0] * x + e[4] * y + e[8] * z + e[12]; it.y = e[1] * x + e[5] * y + e[9] * z + e[13]; it.z = e[2] * x + e[6] * y + e[10] * z + e[14];
            it.r = s.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
            if (it.balls) { near = 1e9; for (const q of it.balls) near = Math.min(near, q.center.distanceTo(eye) - q.radius); it.mid = near; } else { const l = Math.hypot(it.x - eye.x, it.y - eye.y, it.z - eye.z); near = l - it.r; it.mid = l - it.r * 0.5; }
          }
          it.near = near; out.push(it);
        }
        const k = o.children; for (let i = 0; i < k.length; i++) walk(k[i], still);
      };
      for (const c of top.children) walk(c, false);
      for (const it of out) it.key = it.loose ? 1e9 : it.soft ? 0 : (Math.floor(2 * Math.log2(1 + Math.max(0, it.mid + (it.d.floor || 0)))) + 1) * 65536 + (it.o.material.id & 65535); // nearest first, but what shares a shader together
      return out;
    }
    /** What a camera sees of it: solid things from near to far, and see-through ones from far to near. ok: only those that pass. */
    see(cam, ok = null, off = null, eye = null) {
      const hard = [], soft = []; planes(cam, PLANES);
      for (const it of this.items) {
        if (ok && !ok(it)) continue;
        if (!it.loose && !(it.balls ? it.balls.some((q) => within(q.center.x, q.center.y, q.center.z, q.radius)) : within(it.x, it.y, it.z, it.r))) continue;
        if (eye && !it.loose && !it.balls && !this.falls(it, eye)) continue;
        if (it.d.bits && !this.pick(it, off)) continue;
        (it.soft ? soft : hard).push(it);
      }
      hard.sort((a, b) => a.key - b.key); soft.sort((a, b) => a.o.renderOrder - b.o.renderOrder || b.near - a.near);
      return [hard.map((q) => q.o), soft.map((q) => q.o)];
    }
    /** Does the shadow of a thing get into the picture? It is the ball round it, drawn out along the light down to the lowest ground. */
    falls(it, P) {
      const L = this.u.uL.value, T = Math.max(0, it.y + it.r - this.floor) / Math.max(L.y, 0.2), x = it.x - L.x * T, y = it.y - L.y * T, z = it.z - L.z * T;
      for (let i = 0; i < 20; i += 4) if (P[i] * it.x + P[i + 1] * it.y + P[i + 2] * it.z + P[i + 3] < -it.r && P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -it.r) return false; // the sixth side is the far end, and that is out of the way
      return true;
    }
    /** Which bits of a machine this camera sees, and how simple each may be: as far off as a pixel is wide there. off: the same for all, in metres
     *  (a shadow has pixels of its own). Leaves the rows of triangles in d.rows; false: there is nothing. */
    pick(it, off) {
      const d = it.d, B = d.bits, R = d.rows, E = this.u.uEye.value, px = this.u.uPix.value * this.rough, w = it.o.matrixWorld.elements, M = d.rig.m; R.length = 0;
      if (it.when !== this.when) { // where the balls are, once a picture
        it.when = this.when; const P = it.at || (it.at = new Float64Array(B.length * 5));
        B.forEach((b, i) => {
          let [x, y, z] = b.at, r = b.r, k = 1; const q = i * 5;
          if (b.bone < 0) { P[q] = it.x; P[q + 1] = it.y; P[q + 2] = it.z; P[q + 3] = it.r; P[q + 4] = Math.max(0, it.near); return; }
          const m = b.bone * 16, X = M[m] * x + M[m + 4] * y + M[m + 8] * z + M[m + 12], Y = M[m + 1] * x + M[m + 5] * y + M[m + 9] * z + M[m + 13], Z = M[m + 2] * x + M[m + 6] * y + M[m + 10] * z + M[m + 14];
          k = Math.max(M[m] ** 2 + M[m + 1] ** 2 + M[m + 2] ** 2, M[m + 4] ** 2 + M[m + 5] ** 2 + M[m + 6] ** 2, M[m + 8] ** 2 + M[m + 9] ** 2 + M[m + 10] ** 2); r *= Math.sqrt(k);
          x = w[0] * X + w[4] * Y + w[8] * Z + w[12]; y = w[1] * X + w[5] * Y + w[9] * Z + w[13]; z = w[2] * X + w[6] * Y + w[10] * Z + w[14];
          P[q] = x; P[q + 1] = y; P[q + 2] = z; P[q + 3] = r; P[q + 4] = Math.max(0, Math.hypot(x - E.x, y - E.y, z - E.z) - r);
        });
      }
      const P = it.at, one = B.length === 1; let n = 0;
      for (let i = 0; i < B.length; i++) {
        const q = i * 5; if (!one && !within(P[q], P[q + 1], P[q + 2], P[q + 3])) continue;
        const v = B[i].v, far = off === null ? P[q + 4] * px : off; let l = 0; while (l + 1 < v.length && H.OFF[l] <= far) l++;
        const [s, c] = v[l]; if (!c) continue; if (n && R[n - 2] + R[n - 1] === s) R[n - 1] += c; else { R.push(s, c); n += 2; }
      }
      return n > 0;
    }
    paint(list, cam) { if (!list.length) return; this.stage.children = list; this.gl.render(this.stage, cam); }

    /** casts: how many of the four squares, from the smallest on. The others stay empty, which is light everywhere. */
    cast(eye, way, casts = 4) {
      casts = Math.min(casts, this.pic.shadows); if (casts !== this.casts) { this.casts = casts; this.warm = 0; }
      const r = this.gl, L = this.u.uL.value, S = this.sun, t = this.shade, C = this.cam; this.turn++;
      { const f = C.fov; C.fov = Math.min(150, f * 1.3); C.updateProjectionMatrix(); planes(C, EYE); C.fov = f; C.updateProjectionMatrix(); } // what one sees, and a little more, because the wide squares are some pictures old
      for (let i = 0; i < 4; i++) {
        if (i >= casts) { this.u.uCastSize.value.setComponent(i, 0); continue; }
        const E = this.ease, every = [1, 2, 2 + E * 2, 6 + E * 6][i], late = [0, 0, 1, 3][i]; if (this.turn % every !== late % every && this.warm > 4 && !this.hurry) continue; // the wide ones take turns
        const half = CASTS[i] * (this.reach || 1), step = (half * 2) / SHADE, mid = eye.clone().addScaledVector(way, half * (i < 3 ? 0.55 : 0.4)); mid.y = Math.max(mid.y - half * 0.1, -260);
        // moved in whole steps of its own grid, or the edges of the shadows crawl
        const right = V3(0, 1, 0).cross(L).normalize(), up = L.clone().cross(right), a = Math.round(mid.dot(right) / step) * step, b = Math.round(mid.dot(up) / step) * step, c = mid.dot(L);
        const deep = Math.max(half * 2.2, 420) + (i > 1 ? 500 : 0), at = right.clone().multiplyScalar(a).addScaledVector(up, b).addScaledVector(L, c + deep);
        S.left = -half; S.right = half; S.top = half; S.bottom = -half; S.near = 0; S.far = deep * 2; S.position.copy(at); S.up.copy(up); S.lookAt(at.clone().sub(L)); S.updateMatrixWorld(true); S.updateProjectionMatrix();
        this.u.uCast.value[i].multiplyMatrices(S.projectionMatrix, S.matrixWorldInverse); this.u.uCastSize.value.setComponent(i, half);
        const [list] = this.see(S, (it) => { const d = it.d; return !(!d.depth || (d.tall || 1e9) < step * 5 || (d.casts && !(d.casts & (1 << i))) || d.from > half * 2.2); }, step * 1.5, EYE);
        for (const o of list) o.material = o.userData.depth;
        t.viewport.set((i % 2) * SHADE, (i >> 1) * SHADE, SHADE, SHADE); t.scissor.copy(t.viewport); t.scissorTest = true; r.setRenderTarget(t); r.clear(true, true, false); this.paint(list, S);
        for (const o of list) o.material = o.userData.main;
      }
      t.scissorTest = false;
    }

    /** eye, aim: where from and what at. fov in degrees. fast: 0 to 1, streaks at the rim. */
    frame({ eye, aim, up, fov = 60, time = 0, fast = 0, dark = 0, paper = 0, shadows = true, casts = 4, reach = 1, line = 1 }) {
      const r = this.gl, u = this.u, C = this.cam, g = r.getContext(), pic = this.pic, sky = u.uDeck.value.w, north = u.uNight.value; if (!pic.clouds) u.uDeck.value.w = -1; if (!pic.north) u.uNight.value = 0; shadows = shadows && pic.shadows > 0; this.warm = (this.warm || 0) + 1; r.info.reset(); this.reach = reach;
      C.position.copy(eye); C.up.copy(up || V3(0, 1, 0)); C.lookAt(aim); C.fov = fov; C.aspect = this.w / this.h; C.near = NEAR; C.far = FAR; C.updateProjectionMatrix(); C.updateMatrixWorld(true);
      u.uEye.value.copy(eye); u.uTime.value = time; u.uPix.value = (2 * Math.tan((fov * Math.PI) / 360)) / this.h; u.uBlink.value = Math.sin(time * 4.2) > 0.2 ? 1 : 0.15; u.uPaper.value = paper;
      const near = this.lamps.filter((l) => l.on !== false).map((l) => [l.at.distanceToSquared(eye) / (l.r * l.r), l]).sort((a, b) => a[0] - b[0]).slice(0, LAMPS);
      for (let i = 0; i < LAMPS; i++) { const l = near[i] && near[i][1]; u.uLampAt.value[i].set(l ? l.at.x : 0, l ? l.at.y : 0, l ? l.at.z : 0, l ? l.r : 0); if (l) u.uLampCol.value[i].copy(l.colour); }
      this.when = (this.when || 0) + 1; this.rough = this.simple * [1, 1.5, 2.2, 3.5][this.ease]; this.gather(eye);
      const way = C.getWorldDirection(V3());
      u.uShadeOn.value = shadows ? 1 : 0; if (shadows) this.cast(eye, way, casts);
      // Whatever is in front goes first, so that nothing is worked out that something else then covers: the near half, the far half, the
      // sky, and after that all that one sees through, from the back. Each half has a part of the depths for itself.
      r.setRenderTarget(this.main); r.clear(true, true, false); const half = (a, b) => { C.near = a; C.far = b; C.updateProjectionMatrix(); };
      half(NEAR, SPLIT * 1.02); const [hard1, soft1] = this.see(C); g.depthRange(0, 0.3); this.paint(hard1, C);
      half(SPLIT, FAR); const [hard2, soft2] = this.see(C); g.depthRange(0.3, 1); this.paint(hard2, C);
      this.sky.uniforms.uBack.value.multiplyMatrices(C.matrixWorld, C.projectionMatrixInverse); this.fill(this.sky, this.main);
      this.paint(soft2, C); half(NEAR, SPLIT * 1.02); g.depthRange(0, 0.3); this.paint(soft1, C); g.depthRange(0, 1);
      this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles };
      const go = (from, to, x, y, cut) => { const q = this.blur.uniforms; q.uFrom.value = from; q.uStep.value.set(x, y); q.uCut.value = cut; this.fill(this.blur, to); };
      if (pic.glow) { go(this.main.texture[0], this.g1, 2.5 / this.w, 0, 1.02); go(this.g1.texture, this.g2, 0, 5 / this.h, 0); go(this.g2.texture, this.g1, 12 / this.w, 0, 0); go(this.g1.texture, this.g2, 0, 12 / this.h, 0); }
      // shafts of light: only with the sun in front, and not on a slow PC
      const s = u.uL.value.clone().transformDirection(C.matrixWorldInverse), x = -s.x / s.z / (Math.tan((fov * Math.PI) / 360) * C.aspect), y = -s.y / s.z / Math.tan((fov * Math.PI) / 360), in_ = pic.shafts && s.z < -0.05 && !paper && this.ease < 3 ? this.shafts * Math.max(0, 1 - Math.max(0, Math.abs(x) - 1) * 1.6) * Math.max(0, 1 - Math.max(0, Math.abs(y) - 1) * 1.6) : 0;
      if (in_ > 0.02) { const q = this.rays.uniforms; q.uFrom.value = this.main.texture[1]; q.uSun.value.set(x * 0.5 + 0.5, y * 0.5 + 0.5, 1); q.uWide.value = C.aspect; this.fill(this.rays, this.r1); go(this.r1.texture, this.r2, 3 / this.w, 0, 0); go(this.r2.texture, this.r1, 0, 3 / this.h, 0); }
      const e = this.end.uniforms; e.uRays.value = this.r1.texture; e.uRayOn.value = in_ * 0.42; e.uMain.value = this.main.texture[0]; e.uInk.value = this.main.texture[1]; e.uGlowMap.value = this.g2.texture; e.uSize.value.set(this.w, this.h); e.uUnit.value = Math.max(0.85, this.h / 820) * line; e.uDark.value = dark; e.uFast.value = fast; e.uGlowOn.value = pic.glow ? 1 : 0;
      this.fill(pic.lines ? this.end : this.plain, this.last); this.smooth.uniforms.uFrom.value = this.last.texture; this.smooth.uniforms.uSize.value.set(this.w, this.h); this.fill(this.smooth, null); u.uDeck.value.w = sky; u.uNight.value = north;
    }
    dispose() { const end = (o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [o.userData.main, o.userData.depth]) if (m) m.dispose(); } }; this.scene.traverse(end); this.spare.forEach(end); // spare: things that do not always hang in the scene
      for (const t of [this.main, this.g1, this.g2, this.r1, this.r2, this.last, this.shade, this.u.uNoise.value]) if (t) t.dispose(); this.gl.dispose(); }
  }
  H.makeLook = (canvas) => new Look(canvas);
  H.shaders = { LIB, SHADOW, LAMP, OUT, PEN, DEPTH, ROOM };
  H.AIRS = AIRS; H.SPLIT = SPLIT * 1.02;
})();
