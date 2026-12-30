// Hobnail: the inside of the truck on the screen. home.js has the rules; this draws what they say.
//
//   const indoors = Hobnail.makeIndoors(G, home, geometry, { map, jobs });     map(): a canvas with the map; jobs(): what is written on the papers
//   indoors.step(dt, { t, eye, dusk, dim, inside })    dim: how dark the weather makes it, 0 to 1
//   indoors.shown                                      whether any of it is drawn now
//
// The light of the room is worked out in the materials (ROOM in look.js) from at most 20 lamps, all in the metres of the truck. The lamps of the
// model come first, as far as they are switched on, then the windows, which are lamps too: they shine with the colour of the sky.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, hypot, min, max, round, PI } = Math, FAR = 34;
  /** Windows as lamps: where, how far they reach, how strong. on: how far something is open, 0 to 1. */
  const WINDOWS = [
    { at: [1.2, 2.95, -0.55], r: 2.5, k: 0.62, on: (h) => 1 - 0.85 * h.rig.get('window curtain back') }, { at: [1.2, 2.95, -2.35], r: 1.8, k: 0.42, on: (h) => 1 }, { at: [-1.2, 2.95, -2.35], r: 1.8, k: 0.42, on: (h) => 1 }, { at: [-1.2, 2.95, -0.6], r: 1.6, k: 0.34, on: (h) => 1 },
    { at: [0, 4.3, -1.1], r: 2.8, k: 0.75, on: (h) => 0.25 + 0.75 * h.up }, { at: [-1.35, 2.7, 0.42], r: 2.6, k: 0.85, on: (h) => h.open }, { at: [0, 2.9, 1.5], r: 2.1, k: 0.5, on: () => 1 }, { at: [0.8, 3.9, 1.35], r: 1.6, k: 0.4, on: () => 1 }, { at: [-0.8, 3.9, 1.35], r: 1.6, k: 0.4, on: () => 1 },
  ];
  /** The papers: where each is on the one canvas they share, in pixels. */
  const W = 1024, T = 1280, PAPER = { cards: [0, 0, 1024, 412], map: [0, 420, 600, 584], job: [610, 420, 400, 496], sheet: [610, 924, 400, 343] };

  H.makeIndoors = (G, home, geometry, { map, jobs }) => {
    const { look } = G, THREE = globalThis.THREE, P = H.shaders, model = home.model, a = home.a, all = new THREE.Group(), body = look.made(geometry, home.rig, { tall: 1.4, dirty: 0, indoor: true }), R = look.room; all.matrixAutoUpdate = false; body.matrixAutoUpdate = false; look.scene.add(body); all.visible = body.visible = false; look.scene.add(all);
    body.traverse((o) => { if (o.userData.depth) o.userData.depth = null; }); // the walls of the truck keep the sun out; nothing in here has to throw a shadow of its own
    const FRAME = `${P.LIB} uniform mat4 modelMatrix, viewMatrix, projectionMatrix;`;

    // ------------------------------------------------------------ papers: the map, what the towns wrote, the job
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = T; const c = canvas.getContext('2d'), tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
    { const at = [], nor = [], uv = [], ix = []; for (const [name, x, y, z, ux, uy, uz, vx, vy, vz] of model.pictures) { const [px, py, w, h] = PAPER[name], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = hypot(...n), k = at.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(x + ux * i + vx * j, y + uy * i + vy * j, z + uz * i + vz * j); nor.push(...n.map((v) => v / l)); uv.push((px + (w * (i + 1)) / 2) / W, 1 - (py + (h * (1 - j)) / 2) / T); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const m = new THREE.Mesh(g, look.own(`${FRAME} in vec3 position, normal; in vec2 uv; out vec3 vPos, vNor, vObj, vOn; out vec2 vUv; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; vNor = mat3(modelMatrix) * normal; vObj = position; vOn = normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
        `${P.LIB} ${P.OUT} in vec3 vPos, vNor, vObj, vOn; in vec2 vUv; ${P.ROOM} uniform sampler2D uBoard; void main() { vec4 t = texture(uBoard, vUv); if (t.a < 0.5) discard; vec3 c = roomLight(t.rgb / max(t.a, 0.01), vObj, normalize(vOn), 1.0, 0.5, 0.0); put(c, vec3(0.0), vPos, normalize(vNor), 252.0, 0.0); }`, { ...R, uBoard: { value: tex } }, { side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.frustumCulled = false; m.userData = { main: m.material }; all.add(m); }
    const ink = '#2b2a30', font = (s, w = 700) => (c.font = `${w} ${s}px "Barlow Condensed", sans-serif`);
    /** Text in lines that fit; gives back where the next line would be. */
    function lines(text, x, y, wide, high, most = 9) { let l = ''; for (const w of `${text}`.split(' ')) { if (l && c.measureText(`${l} ${w}`).width > wide) { c.fillText(l, x, y); y += high; l = w; if (!--most) return y; } else l = l ? `${l} ${w}` : w; } c.fillText(l, x, y); return y + high; }
    const TINT = ['#d8c6a0', '#c9d0c4', '#dcb793', '#cfc3cf', '#c2ced6', '#dccf9e', '#d6b9ac'], tilt = (i) => sin(i * 7.3) * 0.07;
    let said = '';
    function paint(J) {
      const key = JSON.stringify([J.cards, J.job, J.at]); if (key === said) return; said = key; c.clearRect(0, 0, W, T); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.lineJoin = 'round';
      // seven cards on the wall, one from each town: a stamp of what it builds, and crossed off when it is in
      J.cards.forEach((q, i) => { const w = 218, h = 172, x = 138 + (i % 4) * 246 + (i > 3 ? 122 : 0), y = i > 3 ? 304 : 106; c.save(); c.translate(x, y); c.rotate(tilt(i + 1)); c.fillStyle = 'rgba(30,22,20,.35)'; c.fillRect(-w / 2 + 5, -h / 2 + 6, w, h); c.fillStyle = TINT[i]; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = 'rgba(255,252,240,.55)'; c.fillRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16); c.fillStyle = ink; font(37, 700); c.fillText(q.town, -w / 2 + 18, -h / 2 + 48); font(26, 600); c.fillStyle = '#5a4a44'; lines(q.text, -w / 2 + 18, -h / 2 + 82, w - 36, 27, 3); c.fillStyle = '#a5402c'; c.beginPath(); c.arc(0, -h / 2 + 6, 8, 0, 7); c.fill();
        if (q.done) { c.strokeStyle = 'rgba(46,110,84,.85)'; c.lineWidth = 7; c.save(); c.translate(w * 0.24, h * 0.24); c.rotate(-0.22); c.strokeRect(-46, -23, 92, 46); font(36, 700); c.fillStyle = 'rgba(46,110,84,.9)'; c.textAlign = 'center'; c.fillText('IN', 0, 13); c.restore(); } c.restore(); });
      // the map under the glass of the table
      { const [x, y, w, h] = PAPER.map, m = map(); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#d9caa4'; c.fillRect(x, y, w, h); c.globalAlpha = 0.86; c.drawImage(m, x + 14, y + 6, h - 12, h - 12); c.globalAlpha = 1; c.globalCompositeOperation = 'multiply'; c.fillStyle = '#ecdcb6'; c.fillRect(x, y, w, h); c.globalCompositeOperation = 'source-over'; const s = (h - 12) / H.Land.SIZE, to = (px, pz) => [x + 14 + (px + H.Land.HALF) * s, y + 6 + (pz + H.Land.HALF) * s];
        if (J.way) { c.lineCap = 'round'; for (const [wd, col] of [[9, 'rgba(40,24,18,.55)'], [5, '#c8452a']]) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); J.way.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...to(p[0], p[1]))); c.stroke(); } }
        const [px, py] = to(a.x, a.z); c.fillStyle = '#c8452a'; c.strokeStyle = '#f4ead0'; c.lineWidth = 4; c.beginPath(); c.arc(px, py, 10, 0, 7); c.fill(); c.stroke(); c.strokeStyle = 'rgba(70,50,36,.3)'; c.lineWidth = 2; for (const k of [0.33, 0.66]) { c.beginPath(); c.moveTo(x + w * k, y); c.lineTo(x + w * k, y + h); c.moveTo(x, y + h * k); c.lineTo(x + w, y + h * k); c.stroke(); } c.restore(); }
      // the job: a big sheet on the board, a small one clipped to the dash
      for (const [name, big] of [['job', 1.15], ['sheet', 0.94]]) { const [x, y, w, h] = PAPER[name]; c.fillStyle = '#e8dcc0'; c.fillRect(x, y, w, h); c.fillStyle = '#c99a3c'; c.fillRect(x, y, w, 66 * big); c.fillStyle = ink; font(48 * big, 700); c.fillText(J.job.head, x + 20, y + 49 * big); font(44 * big, 700); let q = lines(J.job.text, x + 20, y + 118 * big, w - 40, 45 * big, 3); font(33 * big, 600); c.fillStyle = '#5a4a44'; for (const l of J.job.rows) q = lines(l, x + 20, q + 6, w - 40, 35 * big, 3); }
      tex.needsUpdate = true;
    }

    // ------------------------------------------------------------ steam, from the kettle and the mug
    const steam = { value: [new THREE.Vector4(...model.steam.kettle, 0), new THREE.Vector4(...model.steam.tea, 0)] };
    { const N = 18, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: N }, (_, i) => [((i >> 1) * 0.618) % 1, i % 2, (i * 0.37) % 1]).flat()), 3)); g.instanceCount = N;
      const m = new THREE.Mesh(g, look.own(`${FRAME} in vec3 position, aSeed; uniform vec4 uSteam[2]; out vec2 vAt; out float vK; void main() { vec4 s = uSteam[int(aSeed.y)]; float k = fract(uTime * 0.27 + aSeed.x), big = aSeed.y < 0.5 ? 1.0 : 0.6; vec3 p = s.xyz + vec3(sin(uTime * 1.1 + aSeed.x * 40.0) * 0.035 * k, k * 0.42 * big, cos(uTime * 0.9 + aSeed.z * 30.0) * 0.035 * k); vK = s.w * smoothstep(0.0, 0.12, k) * (1.0 - k) * (1.0 - k); vAt = position.xy; vec4 v = viewMatrix * modelMatrix * vec4(p, 1.0); v.xy += position.xy * mix(0.012, 0.075, k) * big; gl_Position = projectionMatrix * v; if (vK < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
        `precision highp float; layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; in vec2 vAt; in float vK; void main() { float k = smoothstep(1.0, 0.2, length(vAt)) * vK * 0.42; oCol = vec4(vec3(0.97, 0.93, 0.86) * k, k); oInk = vec4(0.0); }`, { uSteam: steam }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false; m.renderOrder = 9; m.userData = { main: m.material }; all.add(m); }

    // ------------------------------------------------------------ the windows from outside, when it gets dark: where he is at home
    const cosy = { value: 0 }, shutAt = { value: 1 };
    { const L = [[1.42, 2.95, -0.55, 1.5, 1, 1], [1.42, 2.95, -2.35, 0.9, 1, 0], [-1.42, 2.95, -2.35, 0.9, -1, 0], [-1.42, 2.95, -0.6, 0.7, -1, 0], [-1.45, 2.7, 0.42, 1.3, -1, 2]], g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((q) => q.slice(0, 4))), 4)); g.setAttribute('aWay', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((q) => q.slice(4))), 2)); g.instanceCount = L.length;
      const m = new THREE.Mesh(g, look.own(`${FRAME} in vec3 position; in vec4 aAt; in vec2 aWay; uniform float uCosy, uCurtain; uniform vec2 uDoor; out vec2 vAt; out float vK; void main() { vec3 w = (modelMatrix * vec4(aAt.xyz, 1.0)).xyz, n = normalize(mat3(modelMatrix) * vec3(aWay.x, 0.0, 0.0)), d = uEye - w; float l = length(d), f = dot(n, d / l); vK = uCosy * smoothstep(0.02, 0.5, f) * smoothstep(1.5, 5.0, l) * (aWay.y > 1.5 ? uDoor.x : aWay.y > 0.5 ? uCurtain : 1.0); vAt = position.xy; vec4 v = viewMatrix * vec4(w + d / l * 0.25, 1.0); v.xy += position.xy * aAt.w; gl_Position = projectionMatrix * v; if (vK < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
        `precision highp float; layout(location = 0) out vec4 oCol; layout(location = 1) out vec4 oInk; in vec2 vAt; in float vK; void main() { float k = max(0.0, 1.0 - length(vAt)); k = k * k * vK * 0.5; oCol = vec4(vec3(1.0, 0.66, 0.3) * k, 0.0); oInk = vec4(0.0); }`, { uCosy: cosy, uCurtain: shutAt, uDoor: { value: new THREE.Vector2(1, 0) } }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false; m.renderOrder = 7; m.userData = { main: m.material, part: 'glow' }; all.add(m); all.userData.door = m.material.uniforms.uDoor; }

    // ------------------------------------------------------------ light
    const at = R.uBulbAt.value, col = R.uBulbCol.value, sky = new THREE.Color(); let flick = 1, wait = 0, full = 1;
    function shine(t, dusk, dim) {
      let n = 0; const put = (x, y, z, r, k, cr, cg, cb) => { if (k < 0.01 || n >= at.length) return; at[n].set(x, y, z, r); col[n].set(cr * k, cg * k, cb * k); n++; }; flick = 0.86 + 0.1 * sin(t * 7.1) * sin(t * 4.3 + 1) + 0.06 * sin(t * 13.7);
      for (const [group, x, y, z, r, k, cr, cg, cb, bone] of model.bulbs) { const on = group === 'always' ? 1 : group === 'stove' ? home.fire * flick * (1 + 0.35 * (home.rig.get('stove door') / -100)) : home.lit[group] ? 1 : 0; if (!on) continue; const p = home.rig.at(home.rig.index[bone] ?? 0, [x, y, z]); put(p[0], p[1], p[2], r * 1.12, k * on * (1.5 + 0.3 * dusk), cr, cg, cb); }
      const day = (1 - 0.8 * dusk) * (1 - 0.45 * dim), h = look.u.uHaze.value; sky.setRGB(0.55 + 0.45 * h.x, 0.57 + 0.45 * h.y, 0.62 + 0.45 * h.z); for (const w of WINDOWS) put(...w.at, w.r * 1.1, w.k * w.on(home) * day * 1.35, sky.r, sky.g, sky.b); full = n; if (n < at.length) at[n].w = 0;
      // what comes back from the walls: a little of the day, and the warmth of what burns
      const low = 0.08 + 0.17 * day, warm = (home.lit.main ? 0.13 : 0) + (home.lit.fairy ? 0.04 : 0) + 0.05 * home.fire * flick; R.uRoomDim.value.set(low * 1.03 + warm, low + warm * 0.76, low + warm * 0.48, 1); R.uSunIn.value.set(1, 0.9, 0.7).multiplyScalar(0.85 * (1 - dusk * 0.6) * (1 - dim)); R.uFire.value = home.fire;
    }
    return {
      body, all, paint, get shown() { return body.visible; }, get lamps() { return full; },
      step(dt, { t, eye, dusk = 0, dim = 0, inside = false }) {
        const near = hypot(eye.x - a.x, eye.y - a.y, eye.z - a.z) < FAR; body.visible = all.visible = near; R.uRoomDim.value.w = near ? 1 : 0; if (!near) return; body.matrix.fromArray(a.m); all.matrix.fromArray(a.m); body.matrixWorldNeedsUpdate = all.matrixWorldNeedsUpdate = true; R.uRoom.value.fromArray(a.inv); body.userData.wear(); shine(t, dusk, dim);
        cosy.value = inside ? 0 : max(dusk, dim * 0.6) * ((home.lit.main ? 0.8 : 0) + (home.lit.fairy ? 0.2 : 0) + home.fire * 0.12); shutAt.value = 1 - 0.8 * (home.rig.get('window curtain back') || 0); all.userData.door.value.x = home.open;
        steam.value[0].w = home.kettle.heat > 0.75 ? (home.kettle.heat - 0.75) * 4 : 0; steam.value[1].w = home.tea.left > 0 ? home.tea.heat * 0.9 : 0; if ((wait -= dt) <= 0 && (inside || !said)) { wait = 1.5; paint(jobs()); }
      },
    };
  };
})();
