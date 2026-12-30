// Hobnail: what hangs in the air. It reads the game and changes nothing.
//
//   H.makeCable(look, x, z)          the cable of the Upline
//   const sky = H.makeWeather(look); look.scene.add(sky.all);
//   sky.step(dt, eye, t, { W, clock, fronts, dusk, share })     each frame. W: H.weatherAt for the eye; clock: the time the
//                                    weather goes by; share: 0 to 1, how much of it a slow PC draws
//   sky.pour(at, { n, r, up, size, colour })     drops that fall as slowly as things that fall far do: 0 water, 1 earth, 2 sparks
// Fronts from afar (curtains), what flies past in one (streaks), banks of mist, smoke and steam in columns, and what falls.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE;
  const SOFT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

  /** The cable, from its foot to where the eye gives up: a strip that turns to the eye and is never thinner than a pixel, with lamps on it. */
  H.makeCable = (look, x, z, y0 = 96, y1 = 5200, thick = 1.3) => {
    const N = 90, P = new Float32Array((N + 1) * 6), I = [], S = H.shaders; for (let i = 0; i <= N; i++) { const k = (i / N) ** 1.6; P.set([-1, k, 0, 1, k, 0], i * 6); if (i < N) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I);
    const m = look.own(`${S.LIB} in vec3 position; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uFoot; uniform vec2 uLong; out vec3 vPos; out float vSide, vThin; void main() { vec3 p = vec3(uFoot.x, mix(uLong.x, uLong.y, position.y), uFoot.z), d = uEye - p; vec3 s = normalize(cross(vec3(0.0, 1.0, 0.0), d)); float w = max(uFoot.w, length(d) * uPix * 1.05); vThin = uFoot.w / w; vSide = position.x; p += s * w * position.x; vPos = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      `${S.LIB} layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; in vec3 vPos; in float vSide, vThin; uniform vec2 uLong;
      void main() { vec3 d = vPos - uEye; float L = length(d), px = L * uPix, turn = asin(clamp(vSide, -1.0, 1.0)), lay = fract((vPos.y * 0.35 + turn * 0.9) * 1.0), near = 1.0 - smoothstep(0.03, 0.12, px); // strands laid round each other
        vec3 c = mix(vec3(0.17, 0.18, 0.21), vec3(0.36, 0.37, 0.4), smoothstep(-0.2, 0.5, vSide)); c *= 1.0 - near * 0.55 * smoothstep(0.2, 0.0, min(lay, 1.0 - lay)); c = mix(c, vec3(0.5, 0.26, 0.12), step(fract(vPos.y / 120.0), 0.03));
        float up = clamp((vPos.y - uLong.x) / (uLong.y - uLong.x), 0.0, 1.0), a = (1.0 - smoothstep(0.5, 1.0, up)) * mix(0.8, 1.0, smoothstep(0.0, 0.5, vThin)); vec2 k = deck(vPos); float thick = air(vPos) * 0.72; // it is seen from further than anything else
        c = mix(mix(c, airColour(d / L), thick), cloudColour(d / L, k.y), k.x); a *= 1.0 - k.x * 0.9;
        float beat = fract(uTime * 0.35 - vPos.y / 900.0), lamp = smoothstep(max(3.0, px * 2.2), 0.0, abs(mod(vPos.y, 300.0) - 150.0)) * smoothstep(0.12, 0.0, beat); vec3 glow = vec3(1.0, 0.3, 0.2) * lamp * 2.2 * (1.0 - thick * 0.6) * (1.0 - k.x); // a light runs up it
        oCol = vec4(c * a + glow * a, a); oInk = vec4(0.0); }`, { uFoot: { value: new THREE.Vector4(x, 0, z, thick) }, uLong: { value: new THREE.Vector2(y0, y1) } }, { ...SOFT, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.userData = { main: m }; return mesh;
  };

  const { sin, cos, PI, random, min, max, hypot, floor, exp, abs } = Math, soft = (a, b, v) => { const k = min(1, max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const quads = (n, ...attrs) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const o = attrs.map(([name, size]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); g.setAttribute(name, a); return a; }); g.instanceCount = n; return [g, ...o]; };
  const mesh = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.userData = { main: m }; return o; };
  const FLAT = 'layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk;';
  /** What a front is made of over each land, seen from outside: colour, how thick, how much of it billows. */
  const STUFF = { snow: [[0.50, 0.57, 0.68], 0.93, 0.7], rain: [[0.29, 0.35, 0.42], 0.86, 0.15], sand: [[0.60, 0.42, 0.27], 0.97, 0.9], ash: [[0.20, 0.18, 0.20], 0.95, 0.8], bloom: [[0.50, 0.32, 0.50], 0.8, 0.8] };
  /** The same from within: colour, metres a second it falls, how much the wind takes it along, how long and how wide a streak is. */
  const FLY = { snow: [[0.95, 0.97, 1.0], 3.2, 1, 0.024, 0.022, 0.92], rain: [[0.78, 0.84, 0.88], 19, 0.45, 0.05, 0.0075, 0.62], sand: [[0.80, 0.62, 0.45], 0.8, 1.35, 0.05, 0.013, 0.7], ash: [[0.12, 0.11, 0.12], 2.2, 0.45, 0.014, 0.026, 0.85], bloom: [[0.94, 0.66, 0.86], -0.35, 0.3, 0.02, 0.02, 0.75] };

  H.makeWeather = (look) => {
    const S = H.shaders, all = new THREE.Group(), L = H.Land, PL = H.PLACES;
    // ------------------------------------------------------------ fronts, seen from afar: a round curtain under the clouds
    const SEG = 72, walls = H.fronts(0).map((f, i) => {
      const P = new Float32Array((SEG + 1) * 6), C = new Float32Array((SEG + 1) * 10), I = []; for (let k = 0; k <= SEG; k++) { const a = (k / SEG) * PI * 2; P.set([a, 0, 0, a, 1, 0], k * 6); if (k < SEG) I.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const own = new THREE.InterleavedBuffer(C, 5); g.setAttribute('aInk', new THREE.InterleavedBufferAttribute(own, 3, 0)); g.setAttribute('aHow', new THREE.InterleavedBufferAttribute(own, 2, 3)); g.setIndex(I);
      const m = look.own(`${S.LIB} in vec3 position, aInk; in vec2 aHow; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uAt; out vec3 vPos, vInk; out vec2 vHow, vN; void main() { float a = position.x, w = 1.0 + 0.07 * sin(a * 3.0 + 1.0) + 0.04 * sin(a * 7.0), r = uAt.z * w * (1.0 + 0.1 * position.y), dr = (0.21 * cos(a * 3.0 + 1.0) + 0.28 * cos(a * 7.0)) / w; vN = vec2(cos(a) + dr * sin(a), sin(a) - dr * cos(a)); vPos = vec3(uAt.x + cos(a) * r + 620.0 * position.y, mix(-12.0, 1500.0, position.y), uAt.y + sin(a) * r + 260.0 * position.y); vInk = aInk; vHow = aHow; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0); }`,
        `${S.LIB} ${FLAT} in vec3 vPos, vInk; in vec2 vHow, vN; uniform vec4 uAt;
        void main() {
          vec3 d = vPos - uEye; float L = length(d), rim = abs(dot(normalize(d.xz), normalize(vN))), y = vPos.y / 1500.0, go = uTime * 26.0;
          // curtains of it hang down and lean; billows roll along its foot
          vec3 q0 = vec3(vPos.x - uAt.x, vPos.y * 0.8, vPos.z - uAt.y) * 0.0021; vec2 bend = vec2(fbm(q0 * 1.3 + 3.0 + uTime * 0.008), fbm(q0 * 1.3 + 17.0 - uTime * 0.008)); float roll = fbm(q0 * 1.5 + bend.xyx * 1.6 - vec3(uTime * 0.012, 0.0, 0.0));
          float rod = fbm(vec3(q0.x * 2.0 + bend.x * 0.8 + q0.y * 0.6, (vPos.y + go * 3.0) * 0.0006, q0.z * 2.0 + q0.y * 0.4)), head = 0.34 + 0.4 * noise(vec3(q0.x * 0.7, uTime * 0.008, q0.z * 0.7));
          // seen from outside it is as thick as the way through it is long, so it has no sides: from the middle outwards it only gets thinner, in rags
          float off = sqrt(max(1.0 - rim * rim, 0.0)) + (bend.y - 0.5) * 0.8 + (rod - 0.5) * 0.2, thin = smoothstep(1.0, 0.3, off) * smoothstep(0.02, 0.3, rim);
          float hang = mix(0.6, 1.0, smoothstep(0.3, 0.62, rod)), puff = smoothstep(head + 0.22, head - 0.2, y + (roll - 0.5) * 0.9);
          float k = mix(hang, max(hang * 0.55, puff), vHow.y) * vHow.x * uAt.w * smoothstep(1.0, 0.35, y + (roll - 0.5) * 0.4) * smoothstep(260.0, 900.0, L) * thin; k = 1.0 - (1.0 - k) * (1.0 - k);
          vec3 c = vInk * mix(0.78, 1.1, smoothstep(0.34, 0.66, mix(rod, roll, vHow.y) + y * 0.22)); c *= dot(uHaze, vec3(0.333)) * 0.98; vec2 q = deck(vPos); float far = min(air(vPos), 1.0 - exp(-L / 9000.0)) * 0.72; // seen from further than anything else, and in front of the clouds: it hangs out of them
          c = mix(c, airColour(d / L), far); c = mix(c, cloudColour(d / L, q.y), q.x * 0.35); oCol = vec4(c * k, k); oInk = vec4(0.0);
        }`, { uAt: { value: new THREE.Vector4(f.x, f.z, f.r, f.k) } }, { ...SOFT, side: THREE.DoubleSide });
      const o = mesh(g, m, 4 + i * 0.1); all.add(o); return { o, own, C, m, next: 0 };
    });
    const kinds = Object.keys(STUFF), dress = (w, f, t) => { for (let k = 0; k <= SEG; k++) { const a = (k / SEG) * PI * 2, q = H.weatherAt(t, f.x + cos(a) * f.r * 0.8, f.z + sin(a) * f.r * 0.8); let sum = 0; const c = [0, 0, 0, 0, 0]; for (const n of kinds) { const v = q[n]; sum += v; for (let i = 0; i < 3; i++) c[i] += STUFF[n][0][i] * v; c[3] += STUFF[n][1] * v; c[4] += STUFF[n][2] * v; } sum = sum || 1; for (let i = 0; i < 5; i++) w.C[k * 10 + i] = w.C[k * 10 + 5 + i] = c[i] / sum; } w.own.needsUpdate = true; };

    // ------------------------------------------------------------ what flies past inside one: streaks in a box that goes with the eye
    const N = 3400, [sg, sat] = quads(N, ['aSeed', 4]); for (let i = 0; i < N * 4; i++) sat.array[i] = random();
    const su = { uRoom: look.room.uRoom, uRoomDim: look.room.uRoomDim, uGo: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -1, 0) }, uTint: { value: new THREE.Vector4() }, uThick: { value: 0.01 } };
    const streaks = mesh(sg, look.own(`${S.LIB} in vec3 position; in vec4 aSeed; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uGo, uVel; uniform float uThick; uniform mat4 uRoom; uniform vec4 uRoomDim; out vec2 vAt; out float vK;
      void main() { const vec3 B = vec3(44.0, 26.0, 44.0); vec3 p = aSeed.xyz * B + uGo * (0.8 + aSeed.w * 0.4) + vec3(sin(uTime * 1.3 + aSeed.y * 40.0), 0.0, cos(uTime * 1.1 + aSeed.x * 40.0)) * 0.35; p = mod(p - uEye + B * 0.5, B) - B * 0.5; float L = length(p), w = max(uThick * (0.6 + 0.8 * aSeed.w), L * uPix * 0.7), l = max(length(uVel) * (0.8 + 0.4 * aSeed.w), w); vec3 way = normalize(uVel), side = normalize(cross(way, p / max(L, 0.01)) + vec3(1e-4));
        vK = smoothstep(22.0, 9.0, L) * smoothstep(0.5, 2.2, L) * min(1.0, uThick * (0.6 + 0.8 * aSeed.w) / w + 0.25); { vec3 q = (uRoom * vec4(p + uEye, 1.0)).xyz; if (uRoomDim.w > 0.5 && abs(q.x) < 1.5 && q.y > 1.2 && q.y < 4.7 && q.z > -3.3 && q.z < 3.2) vK = 0.0; } vAt = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(p + uEye + side * position.x * w + way * position.y * l * 0.5, 1.0); }`,
      `precision highp float; ${FLAT} uniform vec4 uTint; in vec2 vAt; in float vK; void main() { float k = smoothstep(1.0, 0.25, abs(vAt.x)) * smoothstep(1.0, 0.5, abs(vAt.y)) * vK * uTint.a; oCol = vec4(uTint.rgb * k, k); oInk = vec4(0.0); }`, su, { ...SOFT, side: THREE.DoubleSide }), 9); streaks.userData.part = 'dust'; all.add(streaks);

    // ------------------------------------------------------------ banks of mist: long, low and slow, so that something can stand in front of one and behind the next
    const SIDE = 9, GAP = 430, M = SIDE * SIDE, [bg, bat, bhow] = quads(M, ['aAt', 4], ['aHow', 4]); let cell = '';
    const banks = mesh(bg, look.own(`${S.LIB} in vec3 position; in vec4 aAt, aHow; uniform mat4 viewMatrix, projectionMatrix; out vec2 vAt; out vec4 vHow; out vec3 vPos; void main() { vec3 p = aAt.xyz; p.xz += vec2(sin(uTime * 0.013 + aHow.x * 6.0), cos(uTime * 0.011 + aHow.x * 9.0)) * 60.0; vec3 d = p - uEye; vec3 side = normalize(vec3(-d.z, 0.0, d.x) + vec3(1e-4)); vAt = position.xy; vHow = aHow; p += side * position.x * aAt.w; p.y += (position.y + 0.72) * aHow.y; vPos = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); if (aHow.z <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      `${S.LIB} ${FLAT} in vec2 vAt; in vec4 vHow; in vec3 vPos; uniform float uShare; void main() { vec3 d = vPos - uEye; float L = length(d.xz), s = vHow.x * 50.0, n = noise(vec3(vAt.x * 2.6 + s - uTime * 0.012, vAt.y * 1.1 + s, uTime * 0.02)) * 0.62 + noise(vec3(vAt.x * 8.0 + s - uTime * 0.02, vAt.y * 2.6, 4.0 + s)) * 0.38; float top = smoothstep(0.85, -0.2, vAt.y + (0.5 - n) * 1.3), foot = smoothstep(-1.0, -0.55, vAt.y), ends = smoothstep(1.0, 0.45, abs(vAt.x)); float k = top * foot * ends * vHow.z * uShare * smoothstep(120.0, 520.0, L) * smoothstep(1950.0, 1250.0, L);
        vec3 c = mix(uHaze * 1.02, uGlow, 0.12 + 0.2 * smoothstep(0.2, 0.9, dot(normalize(d), uL))) * mix(0.9, 1.05, smoothstep(-0.3, 0.5, vAt.y + n - 0.5)); c = mix(c, airColour(normalize(d)), air(vPos)); oCol = vec4(c * k, k); oInk = vec4(0.0); }`, { uShare: { value: 1 } }, SOFT), 4.6); banks.userData.part = 'mist'; all.add(banks);
    const lay = (eye) => { const cx = floor(eye.x / GAP), cz = floor(eye.z / GAP), now = `${cx} ${cz}`; if (now === cell) return; cell = now; let i = 0; const w = [0, 0, 0, 0, 0, 0, 0]; for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++, i++) { const X = cx + a - (SIDE >> 1), Z = cz + b - (SIDE >> 1), h = (n) => { const v = sin(X * 127.1 + Z * 311.7 + n * 74.7) * 43758.5453; return v - floor(v); }, x = (X + 0.15 + h(1) * 0.7) * GAP, z = (Z + 0.15 + h(2) * 0.7) * GAP, g = L.plain(x, z), high = 20 + 34 * h(3); L.mix(x, z, w); const much = g < 0 ? 0.75 : 0.45 * w[0] + 0.7 * w[1] + 0.25 * w[2] + 0.9 * w[3] + 0.7 * w[4] + 0.5 * w[5] + 0.85 * w[6]; bat.setXYZW(i, x, max(0, g) - 3, z, 230 + 260 * h(4)); bhow.setXYZW(i, h(5), high, h(6) < much ? 0.34 + 0.4 * h(7) : 0, 0); } bat.needsUpdate = bhow.needsUpdate = true; };

    // ------------------------------------------------------------ columns: the volcano's smoke, the breath of the Pit, geysers
    const cols = [{ x: PL.vent.x, y: PL.vent.y - 60, z: PL.vent.z, n: 40, high: 1500, r0: 70, r1: 430, lean: 1500, T: 190, colour: 0, much: 0.85, hot: 1 }, { ...PL.vent.side, n: 26, high: 420, r0: 26, r1: 190, lean: 900, T: 120, colour: 0, much: 0.8, hot: 1 }, { x: PL.hole.x, y: -90, z: PL.hole.z, n: 16, high: 330, r0: 170, r1: 300, lean: 160, T: 90, colour: 1, much: 0.3, wide: 250 }, ...PL.geysers.map((g, i) => ({ x: g.x, y: max(0, L.plain(g.x, g.z)), z: g.z, n: 24, high: g.high, r0: 7, r1: 30, lean: 45, T: 9, colour: 2, much: 0.8, geyser: i }))];
    const total = cols.reduce((s, c) => s + c.n, 0), [pg, pat, phow] = quads(total, ['aAt', 4], ['aHow', 4]);
    const smoke = mesh(pg, look.own(`${S.LIB} in vec3 position; in vec4 aAt, aHow; uniform mat4 viewMatrix, projectionMatrix; out vec2 vAt; out vec4 vHow; out vec3 vPos; void main() { vAt = position.xy; vHow = aHow; vPos = aAt.xyz; vec4 v = viewMatrix * vec4(aAt.xyz, 1.0); v.xy += position.xy * aAt.w; gl_Position = projectionMatrix * v; if (aHow.w <= 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      `${S.LIB} ${FLAT} in vec2 vAt; in vec4 vHow; in vec3 vPos; uniform float uDusk;
      void main() { float s = vHow.x * 40.0, n = noise(vec3(vAt * 1.6 + s, s + uTime * 0.05)) * 0.55 + noise(vec3(vAt * 3.7 + s, 3.0 + s)) * 0.3 + noise(vec3(vAt * 8.0 + s, 7.0)) * 0.15, r = length(vAt), k = smoothstep(0.12, 0.5, smoothstep(1.0, 0.4, r + n * 0.8 - 0.28)) * vHow.w;
        vec3 u = vec3(dot(uL, normalize(cross(vec3(0.0, 1.0, 0.0), uEye - vPos))), uL.y, 0.0); float lit = smoothstep(-0.25, 0.35, dot(vAt, normalize(u.xy + 1e-4)) * 0.7 + (n - 0.48) * 1.5), kind = vHow.y;
        vec3 lo = kind < 0.5 ? vec3(0.20, 0.18, 0.20) : kind < 1.5 ? uHaze * vec3(0.74, 0.5, 0.72) : uHaze * 0.82, hi = kind < 0.5 ? mix(vec3(0.42, 0.38, 0.38), uGlow, 0.22) : kind < 1.5 ? uHaze * vec3(1.02, 0.72, 0.98) : mix(uHaze, vec3(1.0), 0.45); vec3 c = mix(lo, hi, lit) * mix(1.0, 0.62, uDusk * step(kind, 0.5));
        vec3 d = vPos - uEye; float L = length(d), far = min(air(vPos), 1.0 - exp(-L / 7000.0)); vec2 q = deck(vPos); c = mix(c, airColour(d / L), kind < 0.5 ? far * 0.7 : air(vPos)); vec3 hot = vec3(1.0, 0.36, 0.12) * vHow.z * smoothstep(0.35, -0.7, vAt.y + (n - 0.5)) * (0.35 + 0.9 * uDusk) * (1.0 - far * 0.7); q.x *= kind < 0.5 ? 0.35 : 1.0; c = mix(c + hot, cloudColour(d / L, q.y), q.x); k *= 1.0 - q.x * 0.6; oCol = vec4(c * k, k); oInk = vec4(0.0); }`, { uDusk: { value: 0 } }, SOFT), 4.4); smoke.userData.part = 'mist'; all.add(smoke);
    const seeds = Array.from({ length: total }, () => [random(), random() * 2 - 1, random() * 2 - 1, random()]), order = [];
    function columns(clock, eye, wind) {
      order.length = 0; let i = 0; const wx = wind[0] / (hypot(...wind) || 1), wz = wind[1] / (hypot(...wind) || 1);
      for (const c of cols) { const blow = c.geyser === undefined ? 1 : H.geyser(clock, c.geyser), away = hypot(c.x - eye.x, c.z - eye.z); for (let j = 0; j < c.n; j++, i++) { const q = seeds[i]; if (blow < 0.02 || (c.geyser !== undefined && away > 3500)) continue; const u = (clock / c.T + j / c.n) % 1, up = c.geyser === undefined ? 1 - (1 - u) ** 1.7 : (1 - (1 - u) ** 2.2) * blow, r = (c.r0 + (c.r1 - c.r0) * (c.geyser === undefined ? up : u)) * (0.8 + 0.4 * q[0]), lean = c.lean * u * u; const x = c.x + wx * lean + q[1] * ((c.wide || 0) + r * 0.4), z = c.z + wz * lean + q[2] * ((c.wide || 0) + r * 0.4), y = c.y + c.high * up + q[1] * r * 0.15; order.push([hypot(x - eye.x, y - eye.y, z - eye.z), x, y, z, r, q[3], c.colour, c.hot ? soft(0.3, 0, u) : 0, c.much * soft(0, 0.06, u) * soft(1, 0.55, u) * min(1, blow * 1.6)]); } }
      order.sort((a, b) => b[0] - a[0]); for (let k = 0; k < order.length; k++) { const o = order[k]; pat.setXYZW(k, o[1], o[2], o[3], o[4]); phow.setXYZW(k, o[5], o[6], o[7], o[8]); } pg.instanceCount = order.length; pat.needsUpdate = phow.needsUpdate = true;
    }

    // ------------------------------------------------------------ what falls: water off a lifted foot, earth, sparks
    const F = 520, [fg, fat, fway] = quads(F, ['aAt', 4], ['aWay', 4]), drops = Array.from({ length: F }, () => ({ left: 0 })); let turn = 0;
    const falls = mesh(fg, look.own(`${S.LIB} in vec3 position; in vec4 aAt, aWay; uniform mat4 viewMatrix, projectionMatrix; out vec2 vAt; out vec3 vPos; flat out float vKind; void main() { vec3 d = aAt.xyz - uEye; float L = length(d), v = length(aWay.xyz); vec3 way = aWay.xyz / max(v, 0.01), side = normalize(cross(way, d / max(L, 0.01)) + vec3(1e-4)); float w = max(aAt.w, L * uPix * 0.8); vec3 p = aAt.xyz + side * position.x * w + way * position.y * max(w, v * 0.075); vAt = position.xy; vPos = p; vKind = aWay.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); if (aAt.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      `${S.LIB} ${FLAT} in vec2 vAt; in vec3 vPos; flat in float vKind; void main() { float r = length(vAt * vec2(1.0, 0.92)), k = smoothstep(1.0, 0.6, r) * (vKind < 0.5 ? 0.78 : 0.95); vec3 c = vKind < 0.5 ? mix(uHaze * 0.62, vec3(0.95), smoothstep(-0.2, 0.7, vAt.x)) : vKind < 1.5 ? vec3(0.17, 0.15, 0.15) : vec3(1.7, 0.75, 0.25); vec3 d = vPos - uEye; c = mix(c, airColour(normalize(d)), air(vPos)); oCol = vec4(c * k, k); oInk = vec4(0.0); }`, {}, { ...SOFT, side: THREE.DoubleSide }), 5.5); falls.userData.part = 'mist'; all.add(falls);

    const tint = [0, 0, 0], vel = new THREE.Vector3(0, -3, 0); let k = 0, thick = 0.01, long = 0.02, strong = 0.5;
    return {
      all, columns, cols,
      pour(p, { n = 6, r = 1, up = 0, out = 0, size = 0.3, colour = 0, low = 0 } = {}) { for (let i = 0; i < n; i++) { const a = random() * PI * 2, w = Math.sqrt(random()) * r; Object.assign(drops[(turn = (turn + 1) % F)], { x: p[0] + sin(a) * w, y: p[1] - random() * size * 2, z: p[2] + cos(a) * w, vx: sin(a) * out * random(), vy: up * (0.5 + random()), vz: cos(a) * out * random(), size: size * (0.4 + random() * 0.9), colour, low, left: colour === 2 ? 2 + random() * 2 : 12 }); } },
      step(dt, eye, t, { W, clock, dusk = 0, share = 1, on = true }) {
        const F_ = H.fronts(clock); walls.forEach((w, i) => { const f = F_[i]; w.o.visible = on && f.k > 0.02; w.m.uniforms.uAt.value.set(f.x, f.z, f.r, f.k); if ((w.next -= dt) <= 0) { w.next = 2.5 + i; dress(w, f, clock); } });
        // the mix of what flies here
        const f = [0, 0, 0, 0, 0, 0, 0, 0]; let sum = 0; for (const n in FLY) { const v = W[n], q = FLY[n]; sum += v; for (let i = 0; i < 3; i++) f[i] += q[0][i] * v; for (let i = 1; i < 6; i++) f[i + 2] += q[i] * v; } k = on ? min(1, sum) : 0; streaks.visible = k > 0.03;
        if (sum > 0.001) { const j = dt ? 1 - exp(-dt * 2) : 1; for (let i = 0; i < 3; i++) tint[i] = f[i] / sum; thick = f[6] / sum; long = f[5] / sum; strong = f[7] / sum; vel.x += (W.wind[0] * (f[4] / sum) - vel.x) * j; vel.z += (W.wind[1] * (f[4] / sum) - vel.z) * j; vel.y += (-f[3] / sum - vel.y) * j; }
        const g = su.uGo.value; g.addScaledVector(vel, dt); if (abs(g.x) > 44e2) g.x %= 44; if (abs(g.y) > 26e2) g.y %= 26; if (abs(g.z) > 44e2) g.z %= 44; su.uVel.value.copy(vel).multiplyScalar(long); if (su.uVel.value.lengthSq() < 1e-6) su.uVel.value.y = -0.001; su.uThick.value = thick; const light = 1 - 0.45 * dusk; su.uTint.value.set(tint[0] * light, tint[1] * light, tint[2] * light, strong * k); sg.instanceCount = floor(N * max(0.3, share) * (0.25 + 0.75 * k));
        lay(eye); banks.material.uniforms.uShare.value = 0.55 + 0.35 * dusk; banks.visible = share > 0.3; smoke.material.uniforms.uDusk.value = dusk; columns(clock, eye, W.wind);
        drops.forEach((b, i) => { if (b.left > 0) { b.left -= dt; const pull = b.colour === 2 ? 3 : 9.8; b.vy -= pull * dt; b.x += (b.vx + W.wind[0] * 0.12) * dt; b.y += b.vy * dt; b.z += (b.vz + W.wind[1] * 0.12) * dt; if (b.y < b.low) b.left = 0; fat.setXYZW(i, b.x, b.y, b.z, b.left > 0 ? b.size : 0); fway.setXYZW(i, b.vx, b.vy, b.vz, b.colour); } else fat.setW(i, 0); }); fat.needsUpdate = fway.needsUpdate = true;
      },
    };
  };
})();
