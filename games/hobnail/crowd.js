// Hobnail: draws who walks about and what stands in the streets (towns.js), and the birds. It reads folk.all and changes nothing.
//
//   const crowd = Hobnail.makeCrowd(look, folk, streets, GEO, HobnailModels);   streets.goods: what chain.js has, size 0 for what is not there
//     scene.add(crowd.all);   crowd.step(eye, way, life, most)
//
// One draw call for each kind of walker, however many there are: look.crowd() moves their limbs on the graphics chip.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE, { min, hypot, sin, cos } = Math;

  /** Flocks that go round something: [x, z, how high, how wide, how many]. */
  const FLOCKS = [['cloudwader', 620, 420, 90], ['sleeper', 250, 230, 70], ['basker', 130, 200, 40], ['lamplighter', 210, 120, 34], ['graveyard', 150, 190, 40], ['halfmoon', 90, 130, 40]];

  /** Lamps on the small things: [what, x, y, z, how big, does it light the street]. */
  const LAMPS = [['bench', 0.65, 3.08, 0.25, 0.16, true], ['kiosk', 0, 1.9, 0.7, 0.12, true], ['garden', -0.7, 2.3, 0, 0.07], ['garden', 0.7, 2.3, 0, 0.07], ['fence', 0.86, 1.2, 0, 0.05], ['fence', -0.86, 1.2, 0, 0.05], ...Array.from({ length: 10 }, (_, i) => ['pad', sin(i * 0.6283) * 9.4, 0.3, cos(i * 0.6283) * 9.4, 0.07])], GLOW = { garden: '#d79be0', fence: '#ff6a48', pad: '#7fd8e0' };

  H.makeCrowd = (look, folk, streets, GEO, models) => {
    const all = new THREE.Group(), kinds = new Map(), P = H.shaders; for (const o of streets.all) Object.assign(o, { id: o.is, gone: 0, going: 0, size: 1 }); for (const w of [...folk.all, ...streets.all, ...(streets.goods || [])]) { w.id = w.id || w.is; if (!kinds.has(w.id)) kinds.set(w.id, []); kinds.get(w.id).push(w); }
    const lots = [...kinds].map(([id, list]) => { const g = look.crowd(GEO[id], models[id], list.length); all.add(g); return { g, list, tall: Math.max(models[id].tall / (models[id].step ? 1 : 2), (models[id].box[1][2] - models[id].box[0][2]) * 0.16) }; }); // things may go sooner than people
    { const rows = {}; for (const o of streets.all) for (const [is, x, y, z, r, lit] of LAMPS) if (is === o.is) { const at = [o.x + x * cos(o.yaw) + z * sin(o.yaw), o.y + y, o.z - x * sin(o.yaw) + z * cos(o.yaw)], c = GLOW[is] || '#ffcf8a'; (rows[c] = rows[c] || []).push([...at, r]); if (lit) look.lamps.push({ at: new THREE.Vector3(...at), r: is === 'bench' ? 11 : 7, colour: new THREE.Vector3(1.0, 0.74, 0.42), on: true }); } for (const [c, r] of Object.entries(rows)) all.add(look.halos(r, c)); }
    // ------------------------------------------------------------ birds: two triangles for each wing, and they never land
    const birds = (n) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.5, 0, 0, -0.35, 0.62, 0, 0.08, 0, 0, 0.5, 0, 0, -0.35, -0.62, 0, 0.08, 0.62, 0, 0.08, 0, 0, -0.35, 1.3, 0, -0.28, -0.62, 0, 0.08, 0, 0, -0.35, -1.3, 0, -0.28]), 3)); g.instanceCount = n;
      const s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = (Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1; for (let i = 0; i < n * 4; i++) if (s[i] < 0) s[i] += 1; g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4));
      const m = look.own(`${P.LIB} in vec3 position; in vec4 aSeed; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uRound; out vec3 vPos, vNor;
        vec3 way(float t) { float a = t * (0.11 + 0.05 * aSeed.x) + aSeed.y * 1.4 + floor(aSeed.z * 3.0) * 2.1, r = uRound.w * (0.72 + 0.34 * aSeed.x + 0.16 * sin(t * 0.13 + aSeed.w * 6.3)); return vec3(sin(a) * r, uRound.w * (0.10 * sin(t * 0.21 + aSeed.z * 6.3) + 0.22 * (aSeed.w - 0.5)), cos(a) * r); }
        void main() { vec3 at = way(uTime), f = normalize(way(uTime + 0.4) - at), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r), p = position * (0.9 + 0.7 * aSeed.x); float beat = sin(uTime * (7.0 + 3.0 * aSeed.w) + aSeed.y * 20.0) * smoothstep(-0.2, 0.5, sin(uTime * 0.7 + aSeed.x * 9.0)); p.y += abs(p.x) * (0.18 + 0.75 * beat);
          vec3 w = uRound.xyz + at + r * p.x + u * p.y + f * p.z; vPos = w; vNor = u; float far = length(uEye - w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); if (far * uPix > 1.1) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
        `${P.LIB} ${P.OUT} in vec3 vPos, vNor; void main() { put(mix(vec3(0.13, 0.14, 0.17), vec3(0.5, 0.5, 0.5), 0.12), vec3(0.0), vPos, normalize(vNor), 252.0, 0.0); }`, { uRound: { value: new THREE.Vector4() } }, { side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData = { main: m }; all.add(mesh); return mesh;
    };
    const flocks = FLOCKS.map(([id, high, wide, n]) => ({ id, high, wide, mesh: birds(n) }));

    return {
      all, shown: 0,
      /** most: a share of how far off people are still drawn. life: whom the birds follow. */
      step(eye, way, life, most = 1) {
        const pix = look.u.uPix.value || 0.0014; let shown = 0;
        for (const { g, list, tall } of lots) {
          const far = min(tall / (pix * 1.6), 1500) * most; let n = 0, close = 0;
          for (const late of [false, true]) { for (const w of list) { if (!w.size) continue; const x = w.x - eye.x, z = w.z - eye.z, d = hypot(x, z); if (d > far || d > H.SPLIT !== late || (d > 40 && x * way.x + z * way.z < -30)) continue; g.put(n++, w.x, w.y, w.z, w.yaw, w.size, w.gone, w.going, w.dye, (w.seed * 0.618) % 1, w.pitch, w.roll, w.cut); } if (!late) close = n; }
          g.show(n, close); shown += n;
        }
        for (const f of flocks) { let b = null, d = 1e9; for (const a of life.all) if (a.id === f.id) { const l = hypot(a.x - eye.x, a.z - eye.z); if (l < d) { d = l; b = a; } } f.mesh.visible = !!b && d < 1500; if (b) f.mesh.material.uniforms.uRound.value.set(b.x, b.y + f.high, b.z, f.wide); }
        this.shown = shown;
      },
    };
  };

})();
