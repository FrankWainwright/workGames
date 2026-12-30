// Hobnail: draws the line of the Hoop: two beams side by side, a hundred posts to every five kilometres, their lamps, and the boards of the halts.
//
//   const track = Hobnail.makeTrack(look, GEO);   look.scene.add(track.all);
//   track.follow(eye, near)                 each frame: which pieces are near, which far, and which not at all
//   track.signs(dt, life, eye)              what the boards of the nearest halt say
//
// One piece of beam, 25 m long, is drawn over and over. The graphics chip bends it: every copy knows its bend, its slope and how far
// it leans at either end, so the pieces meet without a gap. A post is one shape too, in three parts: the head goes where the beams
// are, the foot where the ground is, and the shaft is stretched from one to the other.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, max, min, floor, round, hypot, PI } = Math, LONG = 25, wrap = (a) => Math.atan2(sin(a), cos(a));
  const DARK = '#2f3138', IRON = '#4a4d55', PALE = '#8d8f8b', MID = '#6f7274', RUST = '#9a5232', COLD = '#5f8d96';

  function shapes(S) {
    const join = (l) => S.join(...l), box = (w, h, d, at, colour) => S.box([w, h, d], { colour }).transform({ at });
    /** S.box stands on y = 0; this one has its middle at `at`. */
    const block = (w, h, d, [x, y, z], colour) => box(w, h, d, [x, y - h / 2, z], colour);
    /** A length of one cross-section along z, cut into n, so that it can bend. */
    const run = (ring, n, colour, z0 = -LONG / 2, z1 = LONG / 2) => S.loft(Array.from({ length: n + 1 }, (_, i) => ring.map(([x, y]) => [x, y, z0 + ((z1 - z0) * i) / n])), { closed: true, caps: false, flat: true, colour });
    function beam(near) {
      const n = near ? 8 : 3, out = [], T = [[-1.5, 0], [-1.5, -0.42], [-0.62, -0.72], [-0.5, -2.1], [0.5, -2.1], [0.62, -0.72], [1.5, -0.42], [1.5, 0]].reverse(); out.push(run(T, n, PALE)); if (!near) return join(out);
      // the plates the magnets pull at, the coils under the lip, and a cold pipe along the web
      for (const s of [1, -1]) {
        out.push(run([[1.52 * s, 0.02], [1.52 * s, -0.34], [1.36 * s, -0.34], [1.36 * s, 0.02]].slice()[s > 0 ? 'slice' : 'reverse'](), n, IRON));
        for (let i = 0; i < 10; i++) out.push(block(0.62, 0.2, 1.7, [1.02 * s, -0.66, -LONG / 2 + 1.25 + i * 2.5], i % 5 === 2 ? RUST : DARK));
        out.push(run([0, 1, 2, 3, 4, 5].map((k) => [(0.86 + 0.13 * cos((k * PI) / 3)) * s, -1.32 + 0.13 * sin((k * PI) / 3)])[s > 0 ? 'reverse' : 'slice'](), n, COLD));
        for (let i = 0; i < 5; i++) out.push(block(0.5, 0.12, 0.24, [0.72 * s, -1.32, -LONG / 2 + 2.5 + i * 5], DARK));
        out.push(block(0.14, 0.5, 0.9, [0.6 * s, -1.75, 0], RUST));
      }
      // ribs over the top edge and the joint between two pieces
      for (let i = 0; i < 5; i++) out.push(block(1.9, 0.03, 0.14, [0, 0.01, -LONG / 2 + 2.5 + i * 5], IRON)); out.push(run([[-0.34, 0.025], [-0.34, 0], [0.34, 0], [0.34, 0.025]].reverse(), n, DARK)); out.push(block(3.2, 0.62, 0.3, [0, -0.29, -LONG / 2], DARK), block(1.3, 1.5, 0.26, [0, -1.4, -LONG / 2], DARK));
      return join(out);
    }
    /** Three parts: head (its y is measured from the top of the beams, its x from the beams where `wide` is 1), shaft (y from 0 to 1), foot (y from the ground). */
    function post(near) {
      const parts = [], add = (m, kind, wide = 0) => parts.push([m, kind, wide]), oct = (w, d, y, cut = 0.45) => [[-w, -d + cut], [-w + cut, -d], [w - cut, -d], [w, -d + cut], [w, d - cut], [w - cut, d], [-w + cut, d], [-w, d - cut]].map(([x, z]) => [x, y, z]).reverse();
      // the shaft: slim in the middle, with a dark slot in it from top to bottom, and hoops where one lift of concrete ends
      const at = (k) => { const e = 1 - k, w = 1.5 + 1.0 * e * e, d = 1.05 + 0.45 * e; return [w, d]; }, n = near ? 6 : 1; add(S.loft(Array.from({ length: n + 1 }, (_, i) => oct(...at(i / n), i / n)), { closed: true, caps: false, flat: true, colour: MID }), 1);
      if (near) for (const s of [1, -1]) { add(S.loft([0, 1].map((k) => { const q = (at(k)[1] + 0.02) * s, L = [[-0.42, q], [0.42, q], [0.42, q - 0.1 * s], [-0.42, q - 0.1 * s]].map(([x, z]) => [x * (0.8 + 0.4 * (1 - k)), k, z]); return s > 0 ? L.reverse() : L; }), { closed: true, caps: false, flat: true, colour: DARK }), 1); for (let i = 1; i < 6; i++) { const [w, d] = at(i / 6); add(S.loft([oct(w + 0.09, d + 0.09, i / 6 - 0.004), oct(w + 0.09, d + 0.09, i / 6 + 0.004)], { closed: true, caps: true, flat: true, colour: DARK }), 1); } }
      // the head: a wing that carries both beams, and what they lie in
      const wing = (z) => [[-1, -1.9, -2.3], [1, 1.9, -2.3], [1, 1.9, -3.0], [0, 2.4, -5.2], [0, -2.4, -5.2], [-1, -1.9, -3.0]].map(([m, x, y]) => [m, x, y, z]);
      { const A = wing(1.0), B = wing(-1.0), F = (a, b, c, d, m) => { const q = [a, b, c, d]; const mesh = S.mesh(), P = q.map((v) => [v[1] + v[0] * 6, v[2], v[3]]), u = [0, 1, 2].map((i) => P[1][i] - P[0][i]), w = [0, 1, 2].map((i) => P[2][i] - P[0][i]), c_ = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...c_) || 1; const ids = q.map((v) => mesh.vert(v[1], v[2], v[3], c_[0] / l, c_[1] / l, c_[2] / l, 0, 0, m)); mesh.quad(...ids); parts.push([mesh, 0, q.map((v) => v[0])]); };
        F(A[1], A[0], A[5], A[2], PALE); F(A[2], A[5], A[4], A[3], PALE); F(B[0], B[1], B[2], B[5], PALE); F(B[5], B[2], B[3], B[4], PALE); for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; F(A[i], A[j], B[j], B[i], i === 0 ? MID : i === 2 || i === 4 ? DARK : IRON); } }
      for (const s of [1, -1]) {
        add(block(2.5, 0.34, 1.7, [0, -2.2, 0], DARK), 0, s); if (!near) continue; add(block(0.3, 1.5, 1.1, [0.86, -1.6, 0], RUST), 0, s); add(block(0.3, 1.5, 1.1, [-0.86, -1.6, 0], RUST), 0, s); add(block(0.9, 0.16, 0.5, [2.1 * s, -2.5, 0], IRON), 0, s);
        for (const z of [1.03, -1.03]) add(block(0.9, 0.34, 0.08, [1.0 * s, -2.65, z], RUST), 0, s);
        // a stay from the shaft to the end of the wing
        for (const z of [0.6, -0.6]) add(S.box([0.16, 0.16, 0.16], { colour: DARK }).transform({ at: [0.2 * s, -3.4, z] }), 0, s);
      }
      if (near) { add(block(1.5, 1.1, 0.7, [0, -6.2, 1.5], RUST), 0); add(block(0.9, 0.5, 0.1, [0, -6.1, 1.9], DARK), 0); add(block(0.34, 0.5, 0.34, [0, -2.05, 0.9], IRON), 0); add(S.box([0.1, 1.3, 0.1], { colour: DARK }).transform({ at: [0, -1.9, 0.9] }), 0); }
      add(S.loft([oct(4.2, 3.0, -5, 1), oct(4.0, 2.8, 0.7, 1), oct(3.2, 2.1, 1.5, 0.8)], { closed: true, caps: true, flat: true, colour: IRON }), 2); if (near) for (const x of [-3.2, 3.2]) add(block(0.7, 0.5, 1.4, [x, 1.0, 0], RUST), 2);
      return parts;
    }
    return { beam, post };
  }

  const PIECE = `in vec3 position, aNor, aCol; in vec4 aAt, aHow; in vec2 aLean; uniform mat4 viewMatrix, projectionMatrix; out vec3 vPos, vNor, vCol; flat out float vWho; flat out float vBig;
    void main() { float k = position.z / ${LONG.toFixed(1)} + 0.5, r = mix(aLean.x, aLean.y, k), z = position.z * aAt.w, cr = cos(r), sr = sin(r); vec2 q = vec2(position.x * cr - position.y * sr, position.x * sr + position.y * cr), m = vec2(aNor.x * cr - aNor.y * sr, aNor.x * sr + aNor.y * cr);
      float w = aHow.x + aHow.z * z, c = cos(w), s = sin(w), w0 = aHow.x + aHow.z * z * 0.5; vec3 p = vec3(aAt.x + sin(w0) * z + q.x * c, aAt.y + aHow.y * z + q.y, aAt.z + cos(w0) * z - q.x * s);
      vPos = p; vNor = vec3(m.x * c + aNor.z * s, m.y - aNor.z * aHow.y, -m.x * s + aNor.z * c); vCol = aCol; vWho = fract(aHow.w); vBig = 14.0; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
  const POST = `in vec3 position, aNor, aCol; in vec2 aPart; in vec4 aAt, aHow; uniform mat4 viewMatrix, projectionMatrix; out vec3 vPos, vNor, vCol; flat out float vWho; flat out float vBig;
    void main() { vec3 p = position; float f = aHow.z; if (aPart.x < 0.5) p.x += aPart.y * aHow.y; else if (aPart.x < 1.5) { p.xz *= f; p.y = mix(-aAt.w - 3.0, -4.4, p.y); } else { p *= vec3(f, 1.0, f); p.y -= aAt.w; }
      float c = cos(aHow.x), s = sin(aHow.x); vPos = vec3(aAt.x + p.x * c + p.z * s, aAt.y + p.y, aAt.z - p.x * s + p.z * c); vNor = vec3(aNor.x * c + aNor.z * s, aNor.y, -aNor.x * s + aNor.z * c); vCol = aCol; vWho = fract(aHow.w); vBig = 14.0; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0); }`;

  H.makeTrack = (look, models) => {
    const THREE = window.THREE, S = WorkGames.library.shapes, SH = shapes(S), P = H.shaders, R = H.rail(), all = new THREE.Group(), F = P.LIB + P.SHADOW + P.LAMP + P.OUT + P.PEN + H.ROCK, lots = [], V3 = (...a) => new THREE.Vector3(...a);
    const kit = (vert) => { const un = { uCap: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlows: { value: 0 } }; return { main: look.own(P.LIB + vert, F, un, { side: THREE.DoubleSide }), depth: look.own(P.LIB + vert, 'precision highp float; out vec4 o; void main() { o = vec4(1.0); }', un, { side: THREE.DoubleSide }) }; }, A = kit(PIECE), B = kit(POST);
    const f3 = (a, n = 3) => new THREE.BufferAttribute(new Float32Array(a), n), shape = (m) => ({ position: f3(m.pos), aNor: f3(m.nor), aCol: f3(m.col), index: new THREE.BufferAttribute(new Uint16Array(m.idx), 1) }), beams = [shape(SH.beam(true)), shape(SH.beam(false))];
    const posts = [true, false].map((near) => { const pos = [], nor = [], col = [], part = [], idx = []; for (const [m, kind, wide] of SH.post(near)) { const n = pos.length / 3; for (const k of m.idx) idx.push(k + n); pos.push(...m.pos); nor.push(...m.nor); col.push(...m.col); for (let i = 0; i < m.pos.length / 3; i++) part.push(kind, Array.isArray(wide) ? wide[i % wide.length] : wide); } return { ...shape({ pos, nor, col, idx }), aPart: f3(part, 2) }; });
    const mesh = (s, own, sets, n, ball) => { const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'aNor', 'aCol', 'aPart']) if (s[k]) g.setAttribute(k, s[k]); g.setIndex(s.index); for (const k in sets) g.setAttribute(k, sets[k]); g.instanceCount = n; g.boundingSphere = ball; const m = new THREE.Mesh(g, own.main); m.userData = { main: own.main, depth: own.depth, tall: 1e9, always: true, casts: 15 }; m.matrixAutoUpdate = false; m.visible = false; all.add(m); return m; };
    const inst = (a, n) => new THREE.InstancedBufferAttribute(new Float32Array(a), n);

    // the line in lots of about 500 m, each with its pieces of beam and its posts
    const N = round(R.L / 500), per = round(R.L / N / LONG), l = R.L / N / per;
    for (let c = 0; c < N; c++) {
      const u0 = (c * R.L) / N, at = [], how = [], lean = [], o = R.mid(u0 + R.L / N / 2); let r = 0, k = 0;
      for (const L of R.lines) for (let i = 0; i < per; i++) {
        const go = (u) => { const p = L.at(L.sign > 0 ? u : R.L - u); return L.sign > 0 ? p : { ...p, yaw: p.yaw + PI, roll: -p.roll }; }, a = go(u0 + i * l), b = go(u0 + (i + 1) * l), m = go(u0 + (i + 0.5) * l), long = hypot(b.x - a.x, b.z - a.z); at.push((a.x + b.x) / 2 + (m.x - (a.x + b.x) / 2), (a.y + b.y) / 2, m.z, (long * 1.004) / LONG); how.push(m.yaw, (b.y - a.y) / long, wrap(b.yaw - a.yaw) / long, (k++ * 0.618 + c * 0.31) % 1); lean.push(a.roll, b.roll); r = max(r, hypot(m.x - o.x, m.y - o.y, m.z - o.z) + 14);
      }
      const n = how.length / 4, ball = new THREE.Sphere(V3(o.x, o.y, o.z), r), sets = { aAt: inst(at, 4), aHow: inst(how, 4), aLean: inst(lean, 2) }, Q = R.posts.filter((p) => p.u >= u0 && p.u < u0 + R.L / N), lot = { ball, r, m: [mesh(beams[0], A, sets, n, ball), mesh(beams[1], A, sets, n, ball)] };
      if (Q.length) { const h = max(...Q.map((p) => p.y - p.ground)), b2 = new THREE.Sphere(V3(o.x, o.y - h / 2, o.z), r + h / 2), s2 = { aAt: inst(Q.flatMap((p) => [p.x, p.y, p.z, p.y - p.ground]), 4), aHow: inst(Q.flatMap((p, i) => [p.yaw, p.wide, H.TRAIN.fat(p.y - p.ground), (i * 0.618 + c * 0.17) % 1]), 4) }; lot.m.push(mesh(posts[0], B, s2, Q.length, b2), mesh(posts[1], B, s2, Q.length, b2)); }
      lots.push(lot);
    }
    // a lamp on every post, and a row of small cold ones along the outer edge of either beam
    const local = (p, x, y, z) => [p.x + x * cos(p.yaw) + z * sin(p.yaw), p.y + y, p.z - x * sin(p.yaw) + z * cos(p.yaw)]; all.add(look.halos(R.posts.flatMap((p) => [[...local(p, 0, -1.2, 0.9), 0.24]]), '#e8a24a')); all.add(look.halos(R.posts.filter((_, i) => i % 3 === 0).map((p) => [...local(p, 0, -6.1, 2.0), 0.16]), '#ff6a48'));
    { const rows = []; for (const L of R.lines) for (let u = 0; u < R.L; u += LONG) { const p = L.at(u); rows.push([...local(p, 1.56, -0.18, 0), 0.055]); } all.add(look.halos(rows, '#7fd8e0')); }
    for (const p of R.posts) look.lamps.push({ at: V3(...local(p, 0, -1.4, 0.9)), r: 15, colour: V3(1, 0.72, 0.4), on: true });

    // ------------------------------------------------------------ the boards: one picture, on every board of the halt that is nearest
    const W = 720, T = 200, canvas = document.createElement('canvas'); canvas.width = W; canvas.height = T; const c = canvas.getContext('2d'), tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
    const board = new THREE.Group(); all.add(board); { const M = look.own(`${P.LIB} in vec3 position; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vPos, vNor; out vec2 vUv; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; vNor = mat3(modelMatrix) * vec3(0.0, 0.0, 1.0); vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`, `${P.LIB} ${P.OUT} uniform sampler2D uBoard; in vec3 vPos, vNor; in vec2 vUv; void main() { vec3 t = texture(uBoard, vUv).rgb; put(t * 1.15, t * 0.35, vPos, normalize(vNor), 251.0, 0.0); }`, { uBoard: { value: tex } }, { side: THREE.FrontSide }); for (const [x, y, z, yaw, w, h] of (models.halt || {}).boards || []) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M); m.position.set(x, y, z + cos((yaw * PI) / 180) * (Math.abs(z) > 15 ? 0.3 : 0.06)); m.rotation.y = (yaw * PI) / 180; m.userData = { main: M }; board.add(m); } }
    let wait = 0, said = '';
    const clock = (s) => (s < 1 ? 'here' : s < 60 ? `${floor(s)} s` : `${floor(s / 60)}:${String(floor(s % 60)).padStart(2, '0')}`);

    return {
      all, lots,
      follow(eye, near = 1) { for (const q of lots) { const d = q.ball.center.distanceTo(eye) - q.r, w = d < 420 * near; q.m[0].visible = w; q.m[1].visible = !w; if (q.m[2]) { q.m[2].visible = w; q.m[3].visible = !w && d < 9000; } } },
      signs(dt, life, eye) {
        const Tr = life.trains; if (!Tr) return; let b = null, d = 700; for (const a of Tr.halts.values()) { const e = hypot(a.x - eye.x, a.y + 25 - eye.y, a.z - eye.z); if (e < d) { d = e; b = a; } } board.visible = !!b; if (!b) return; board.position.set(b.x, b.y, b.z); board.rotation.y = b.yaw; board.updateMatrixWorld(true); if ((wait -= dt) > 0) return; wait = 0.25;
        const L = Tr.board(b.halt), text = L.map((q) => `${q.to.name}|${q.set.name}|${clock(q.in)}|${q.line.id}`).join('/') + b.name; if (text === said) return; said = text;
        c.fillStyle = '#10141c'; c.fillRect(0, 0, W, T); c.textBaseline = 'middle'; c.fillStyle = '#d9913f'; c.font = '700 34px "Barlow Condensed", sans-serif'; c.textAlign = 'left'; c.fillText(b.name.toUpperCase(), 22, 30); c.textAlign = 'right'; c.fillText('THE HOOP', W - 22, 30); c.fillStyle = '#2b3442'; c.fillRect(22, 52, W - 44, 3);
        L.forEach((q, i) => { const y = 92 + i * 62; c.textAlign = 'left'; c.fillStyle = '#f2e6cf'; c.font = '700 54px "Barlow Condensed", sans-serif'; c.fillText(`${i ? 'B' : 'A'}  ${q.to.name}`, 22, y); c.font = '500 36px "Barlow Condensed", sans-serif'; c.fillStyle = '#7fb9c4'; c.fillText(q.set.kind === 'goods' ? 'goods' : '', 400, y + 4); c.textAlign = 'right'; c.font = '700 54px "Barlow Condensed", sans-serif'; c.fillStyle = q.in < 1 ? '#8fd8a0' : '#ffc76a'; c.fillText(clock(q.in), W - 22, y); }); tex.needsUpdate = true;
      },
    };
  };
})();
