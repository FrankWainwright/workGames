// Hobnail: what is only there for a moment: dust, snow in the air, the line, flames and beams. It reads the game and changes nothing.
//
//   const fx = Hobnail.makeFx(look);  look.scene.add(fx.all);
//   fx.puff(at, { n, size, wide, up, colour, life });  fx.line(from, to) or fx.line(null);  fx.jets(dwarf, strong)
//   fx.wear(actor, group)      flames and the lamp's beam of a machine;  fx.step(dt, eye, { flakes, colour })
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE, { sin, cos, PI, random, min, max } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), POOL = 420;
  H.makeFx = (look) => {
    const all = new THREE.Group(), P = H.shaders, soft = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    // ------------------------------------------------------------ dust
    const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    const at = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4), how = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4); quad.setAttribute('aAt', at); quad.setAttribute('aHow', how); quad.instanceCount = POOL;
    const dust = new THREE.Mesh(quad, look.own(`${P.LIB} in vec3 position; in vec4 aAt, aHow; uniform mat4 viewMatrix, projectionMatrix; out vec2 vAt; out vec4 vHow; out vec3 vPos; void main() { vAt = position.xy; vHow = aHow; vPos = aAt.xyz; vec4 v = viewMatrix * vec4(aAt.xyz, 1.0); v.xy += position.xy * aAt.w; gl_Position = projectionMatrix * v; if (aHow.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      `${P.LIB} layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; in vec2 vAt; in vec4 vHow; in vec3 vPos;
      void main() { float s = vHow.x * 40.0, n = noise(vec3(vAt * 1.7 + s, s)) * 0.6 + noise(vec3(vAt * 4.0 + s, 3.0 + s)) * 0.3, r = length(vAt), k = smoothstep(1.0, 0.45, r + n * 0.75 - 0.25); k = smoothstep(0.1, 0.55, k) * vHow.w; float up = smoothstep(-0.35, 0.3, vAt.y + (n - 0.45) * 0.9);
        vec3 c = mix(uHaze * 0.55, mix(uHaze, uGlow, 0.25) * 0.98, up) * mix(vec3(1.0), vec3(1.12, 0.94, 0.8), clamp(vHow.y, 0.0, 1.0)); c = mix(c, mix(vec3(0.42, 0.52, 0.55), vec3(0.84, 0.88, 0.88), up), step(1.5, vHow.y)); c = mix(c, mix(vec3(0.12, 0.09, 0.07), vec3(0.30, 0.23, 0.17), up), step(2.5, vHow.y)); if (vHow.y < -0.5) c = mix(vec3(0.16, 0.15, 0.16), vec3(0.36, 0.34, 0.34), up); vec3 d = vPos - uEye; c = mix(c, airColour(normalize(d)), air(vPos)); oCol = vec4(c * k, k); oInk = vec4(0.0); }`, {}, soft)); dust.frustumCulled = false; dust.renderOrder = 6; dust.userData = { main: dust.material, part: 'mist' }; all.add(dust);
    const bits = Array.from({ length: POOL }, () => ({ left: 0 })); let turn = 0;
    // ------------------------------------------------------------ flakes, sand, spores: a box of them that goes with the eye
    const N = 900, seed = new Float32Array(N * 3).map(() => random()), pts = new THREE.BufferGeometry(); pts.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    const flakes = new THREE.Points(pts, look.own(`${P.LIB} in vec3 position; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uGo, uRoomDim; uniform mat4 uRoom; uniform float uBig; out float vK; void main() { const vec3 B = vec3(46.0, 26.0, 46.0); vec3 p = position * B + uGo.xyz * (0.7 + position.x * 0.6) + vec3(sin(uTime * 0.7 + position.y * 40.0), 0.0, cos(uTime * 0.6 + position.x * 40.0)) * 0.5; p = mod(p - uEye + B * 0.5, B) - B * 0.5; float L = length(p); vK = smoothstep(23.0, 8.0, L) * smoothstep(0.4, 1.6, L); { vec3 q = (uRoom * vec4(p + uEye, 1.0)).xyz; if (uRoomDim.w > 0.5 && abs(q.x) < 1.5 && q.y > 1.2 && q.y < 4.7 && q.z > -3.3 && q.z < 3.2) vK = 0.0; } gl_Position = projectionMatrix * viewMatrix * vec4(p + uEye, 1.0); gl_PointSize = clamp(uBig * (0.6 + position.z) / (L * uPix), 1.0, 9.0); }`,
      'precision highp float; layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; uniform vec4 uTint; in float vK; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, k = smoothstep(1.0, 0.6, r) * vK * uTint.a; oCol = vec4(uTint.rgb * k, k); oInk = vec4(0.0); }', { uRoom: look.room.uRoom, uRoomDim: look.room.uRoomDim, uGo: { value: new THREE.Vector4() }, uBig: { value: 0.03 }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) } }, soft)); flakes.frustumCulled = false; flakes.renderOrder = 9; flakes.userData = { main: flakes.material, part: 'dust' }; all.add(flakes);
    // ------------------------------------------------------------ the line
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6, 24, true).translate(0, 0.5, 0).rotateX(PI / 2), look.own(`${P.LIB} in vec3 position, normal; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform float uSag; out vec3 vPos, vNor; void main() { vec4 w = modelMatrix * vec4(position, 1.0); float px = length(uEye - w.xyz) * uPix; w.xyz += mat3(modelMatrix) * vec3(position.xy, 0.0) * max(0.0, px * 0.9 / 0.014 - 1.0); w.y -= uSag * position.z * (1.0 - position.z) * 4.0; vPos = w.xyz; vNor = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      `${P.LIB} ${P.OUT} in vec3 vPos, vNor; void main() { put(vec3(0.09, 0.08, 0.08), vec3(0.0), vPos, normalize(vNor), 251.0, 0.4); }`, { uSag: { value: 0 } })); rope.frustumCulled = false; rope.visible = false; rope.userData = { main: rope.material }; all.add(rope);
    // ------------------------------------------------------------ jets on his back, and what machines burn
    const jet = [1, -1].map((s) => { const b = look.beam('#7fd8ff'); b.visible = false; b.userData.side = s; all.add(b); return b; }), worn = [];
    const place = (b, from, way, long, wide) => { b.position.copy(from); b.lookAt(from.x + way.x, from.y + way.y, from.z + way.z); b.scale.set(wide, wide, long); };

    return {
      all,
      puff(p, { n = 1, size = 1, wide = 0, up = 0.4, colour = 0, life = 2, strong = 0.8 } = {}) {
        for (let i = 0; i < n; i++) { const b = bits[(turn = (turn + 1) % POOL)], a = random() * PI * 2, w = n > 1 ? (0.55 + 0.45 * random()) * wide : 0; Object.assign(b, { x: p[0] + sin(a) * w * 0.55, y: p[1] + size * 0.25 * random(), z: p[2] + cos(a) * w * 0.55, vx: (sin(a) * w) / life, vz: (cos(a) * w) / life, vy: up * size * (0.5 + random()) / life, size: size * (0.55 + 0.6 * random()), left: life * (0.7 + 0.6 * random()), seed: random(), colour, strong }); b.all = b.left; }
      },
      line(from, to, tight = 1) { rope.visible = !!from; if (!from) return; const d = V(to[0] - from[0], to[1] - from[1], to[2] - from[2]), l = d.length(); place(rope, V(...from), d, l, 0.014); rope.material.uniforms.uSag.value = l * 0.06 * (1 - tight); },
      jets(p, yaw, strong) { for (const b of jet) { b.visible = strong > 0.01; if (b.visible) { place(b, V(p[0] - sin(yaw) * 0.34 + cos(yaw) * 0.15 * b.userData.side, p[1] + 0.5, p[2] - cos(yaw) * 0.34 - sin(yaw) * 0.15 * b.userData.side), V(-sin(yaw) * 0.14, -1, -cos(yaw) * 0.14), 0.75 * strong + 0.1 * random(), 0.24); b.material.uniforms.uStrong.value = 1.5; } } },
      wear(a) {
        for (const f of a.model.fires || []) { const b = look.beam(f.colour); all.add(b); worn.push({ a, b, bone: a.rig.index[f.bone], at: f.at, way: f.way, r: f.r, long: f.long, fire: true, o: random() * 9 }); }
        const B = a.model.beam; if (B) { const b = look.beam('#ffd9a0'), lamp = { at: V(), r: 60, colour: new THREE.Color(1, 0.8, 0.55), on: true }; lamp.colour = V(1.0, 0.78, 0.5); look.lamps.push(lamp); all.add(b); worn.push({ a, b, bone: a.rig.index[B.bone], at: B.at, way: B.way, lamp }); }
      },
      step(dt, eye, t, { flakes: k = 0, tint = [1, 1, 1], big = 0.03, go = [0.4, -0.7, 0.2], dark = 0 } = {}) {
        bits.forEach((b, i) => { if (b.left > 0) { b.left -= dt; const s = b.left / b.all, drag = Math.exp(-dt * 0.8); b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= drag; b.vz *= drag; at.setXYZW(i, b.x, b.y, b.z, b.size * (1 + (1 - s) * 1.6)); how.setXYZW(i, b.seed, b.colour, 0, max(0, min(1, s * 1.4) * min(1, (1 - s) * 9 + 0.2) * b.strong)); } else how.setW(i, 0); }); at.needsUpdate = how.needsUpdate = true;
        const f = flakes.material.uniforms, g = f.uGo.value; g.x += go[0] * dt; g.y += go[1] * dt; g.z += go[2] * dt; for (const [c, m] of [['x', 46], ['y', 26], ['z', 46]]) if (Math.abs(g[c]) > m * 200) g[c] %= m; f.uTint.value.set(...tint, k); f.uBig.value = big; flakes.visible = k > 0.02;
        for (const w of worn) {
          const p = w.a.world(w.at, w.bone), q = w.a.world([w.at[0] + w.way[0], w.at[1] + w.way[1], w.at[2] + w.way[2]], w.bone), d = V(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
          if (w.fire) { place(w.b, V(...p), d, w.long * (0.92 + 0.08 * sin(t * 31 + w.o)), w.r * 2.2); w.b.material.uniforms.uStrong.value = 0.34; continue; }
          const on = 0.25 + 0.75 * dark; let l = 40; for (let i = 0; i < 40 && l < 700; i++) { const h = p[1] + d.y * l - Math.max(0, H.Land.at(p[0] + d.x * l, p[2] + d.z * l)); if (h < 1) break; l += max(3, h * 0.7); } place(w.b, V(...p), d, l * 1.04, l * 0.42); w.b.material.uniforms.uStrong.value = 0.42 * on; w.lamp.at.set(p[0] + d.x * l * 0.95, p[1] + d.y * l * 0.95 + 6, p[2] + d.z * l * 0.95); w.lamp.r = min(140, l * 0.32); w.lamp.on = l < 690;
        }
      },
    };
  };
})();
