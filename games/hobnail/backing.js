// Hobnail: what helps to go backwards: a line on the ground for where the last wheels will go, a lamp at the tail, and the look out of
// the back. It reads the truck (drive.js) and the arithmetic (tow.js) and changes neither.
//
//   const back = Hobnail.makeBacking(look, truck, haul);  look.scene.add(back.all);
//   back.step(dt, { line, dusk });       every picture while he drives; line: draw it at all
//   back.off();                          when he does not
//   back.eye(), back.yaw()               where the look out of the back is from, and which way the tail of the last trailer points
//   back.k                               0 to 1: how much the picture is about going back, for the camera
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE, { sin, cos, max, min, exp } = Math;
  const N = 40, SIDE = 1.2, HALF = 0.13; // points along a track, how far a wheel is from the middle, half the width of its track
  H.makeBacking = (look, truck, haul) => {
    const all = new THREE.Group(), P = H.shaders, a = truck.a, W = haul && haul.a, geo = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3), how = new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3), index = [];
    for (const s of [0, 1]) for (let i = 0; i < N - 1; i++) { const q = (i * 2 + s) * 2, n = q + 4; index.push(q, q + 1, n, q + 1, n + 1, n); }
    geo.setAttribute('position', at); geo.setAttribute('aHow', how); geo.setIndex(index); at.setUsage(THREE.DynamicDrawUsage); how.setUsage(THREE.DynamicDrawUsage);
    // aHow: across the track (-1 to 1), metres along it, how far the train would be folded by then
    const line = new THREE.Mesh(geo, look.own(`${P.LIB} in vec3 position, aHow; uniform mat4 viewMatrix, projectionMatrix; out vec3 vHow; void main() { vHow = aHow; vec3 d = uEye - position; vec3 p = position + d / max(0.01, length(d)) * min(0.6, 0.02 * length(d)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      `${P.LIB} layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; in vec3 vHow; uniform vec2 uShow; void main() { float k = smoothstep(1.0, 0.55, abs(vHow.x)) * smoothstep(uShow.y, uShow.y - 4.0, vHow.y) * uShow.x * (0.55 + 0.45 * step(0.35, fract(vHow.y * 0.5))); vec3 c = mix(vec3(0.95, 0.72, 0.32), vec3(0.86, 0.16, 0.08), smoothstep(0.55, 0.9, vHow.z)); oCol = vec4(c * k, k) * 0.85; oInk = vec4(0.0); }`,
      { uShow: { value: new THREE.Vector2(0, 14) } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    line.frustumCulled = false; line.renderOrder = 5; line.visible = false; line.userData = { main: line.material }; all.add(line);
    const lamp = { at: new THREE.Vector3(), r: 11, colour: new THREE.Vector3(1, 0.93, 0.82), on: false }; look.lamps.push(lamp);
    const on = () => haul && haul.hooked && W, tail = () => (on() ? W.world([0, 3.1, -4.6]) : a.world([0, 3.5, -8.55], 'trailer')); let shown = 0, held = 0, k = 0;
    const yaw = () => (on() ? W.yaw : truck.tail ?? a.yaw), surface = (x, z) => max(0, H.Land.at(x, z));
    return {
      all, yaw, eye: tail, get k() { return k; },
      /** The middle of the last trailer, for the camera behind it. */
      middle: () => (on() ? W.world([0, 2.2, -1.5]) : a.world([0, 2.2, -6.6], 'trailer')),
      off() { shown = held = k = 0; line.visible = lamp.on = false; },
      step(dt, { line: draw = true, dusk = 0 } = {}) {
        const back = truck.back; held = back ? 2 : truck.speed > 1.5 ? 0 : held - dt; const go = held > 0 ? 1 : 0; shown += (go - shown) * (1 - exp(-dt * 6)); k += (go - k) * (1 - exp(-dt * 2.2)); lamp.on = back && dusk > 0.3; if (lamp.on) { const p = tail(), w = yaw(); lamp.at.set(p[0] - sin(w) * 4, p[1] - 0.4, p[2] - cos(w) * 4); }
        line.visible = draw && shown > 0.02; if (!line.visible) return; const s = truck.train(), T = H.Tow, long = on() ? 15 : 13, way = T.path(s, long, long / (N - 1), truck.help === 'tail' ? truck.ask : null), c = cos(a.yaw), n = sin(a.yaw), bx = a.x - n * 1.72, bz = a.z - c * 1.72; let i = 0;
        for (; i < N; i++) { const [x, z, w, bent] = way[min(i, way.length - 1)], X = bx + n * z + c * x, Z = bz + c * z - n * x, u = cos(w + a.yaw), v = -sin(w + a.yaw); for (const [j, side] of [[0, SIDE], [1, -SIDE]]) for (const e of [0, 1]) { const o = side + (e ? HALF : -HALF), px = X + u * o, pz = Z + v * o, q = (i * 2 + j) * 2 + e; at.setXYZ(q, px, surface(px, pz) + 0.06, pz); how.setXYZ(q, e ? 1 : -1, (min(i, way.length - 1) * long) / (N - 1), bent); } }
        at.needsUpdate = how.needsUpdate = true; line.material.uniforms.uShow.value.set(shown, long);
      },
    };
  };
})();
