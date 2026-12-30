// Hobnail: what hangs in the air. The cable of the Upline is in here. It reads the game and changes nothing.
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
})();
