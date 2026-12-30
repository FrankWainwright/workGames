// Hobnail: from the packed files in models/ to geometry. Machines are written by dev/models/hobnail/build_machines.py,
// the dwarves by build_dwarf.py; both become the same rows, so that one shader draws them all.
//
//   await Hobnail.geometry(HobnailModels.mudlark)   { solid, glass, bits }: bits say which triangles of solid to draw from how far (see lods.cjs)
//   await Hobnail.body(DWARF_LOOKS.visor)           the same for a dwarf, with weights for the 18 bones
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE;
  // the number of a material is its place in this list; look.js makes a #define of each
  const MATS = ['cloth', 'paint', 'metal', 'rubber', 'leather', 'fur', 'skin', 'eye', 'hair', 'hairmass', 'lining', 'light', 'decal', 'decal2', 'key', 'knot', 'screen', 'glass', 'hose', 'rock', 'crystal', 'gold', 'lava', 'rune', 'hull', 'lit', 'pane', 'link', 'leaf', 'bark', 'plain', 'wood', 'weave', 'rug', 'ember'];

  async function unzip(text) {
    const s = atob(text), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  /** What pack() and shut() in lods.cjs made: the way from every corner to the next. */
  function unpackList(b, Kind = Uint32Array) { const n = b.length / 3, a = new Kind(n); let was = 0; for (let i = 0; i < n; i++) { const z = b[i] | (b[n + i] << 8) | (b[2 * n + i] << 16); was += z & 1 ? -((z + 1) >> 1) : z >> 1; a[i] = was; } return a; }
  function unpackSteps(b, n) { const P = new Int16Array(n * 3); for (let a = 0; a < 3; a++) { const lo = a * 2 * n, hi = lo + n; let was = 0; for (let i = 0; i < n; i++) { const z = b[lo + i] | (b[hi + i] << 8); was += (z >> 1) ^ -(z & 1); P[a * n + i] = was; } } return P; }
  const rgb = (c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16));

  function rows(n, weights) {
    return { pos: new Float32Array(n * 3), nor: new Int8Array(n * 4), col: new Uint8Array(n * 4), more: new Uint8Array(n * 4), uv: new Float32Array(n * 2), bones: weights && new Uint8Array(n * 4), weights: weights && new Uint8Array(n * 4) };
  }
  function shape(r, index) {
    const g = new THREE.BufferGeometry(), put = (name, a, w, norm) => g.setAttribute(name, new THREE.BufferAttribute(a, w, norm));
    put('position', r.pos, 3); put('aNor', r.nor, 4, true); put('aCol', r.col, 4, true); put('aMore', r.more, 4); put('aUv', r.uv, 2);
    if (r.bones) { put('aBones', r.bones, 4); put('aWeights', r.weights, 4, true); }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    return g;
  }

  /** A machine. The rows are listed in pack() of build_machines.py. */
  async function unpack(m) {
    const buf = await unzip(m.data), n = m.n, P = unpackSteps(new Uint8Array(buf, 0, n * 6), n);
    let at = n * 6;
    const take = (T, w) => { const a = new T(buf, at, n * w); at += a.byteLength; return a; };
    const N = take(Int8Array, 3), C = take(Uint8Array, 1), A = take(Uint8Array, 1), I = take(Uint8Array, 1), U = take(Uint8Array, 2);
    const T0 = unpackList(new Uint8Array(buf, at), n < 65536 ? Uint16Array : Uint32Array), T = new T0.constructor(T0.length);
    { // the triangles in another order: glass comes last; from here on the parts say where theirs are now
      let to = 0; if (!m.sorted) { m.parts = [...m.parts.filter((p) => p[1] !== 'glass'), ...m.parts.filter((p) => p[1] === 'glass')].map((p) => { p = p.slice(); p.from = p[4]; p[4] = to; to += p[5]; return p; }); m.sorted = true; }
      for (const p of m.parts) T.set(T0.subarray(p.from * 3, (p.from + p[5]) * 3), p[4] * 3);
    }
    const pal = m.colours.map(rgb), r = rows(n), belts = m.belts || [];
    // the simple versions for far away (dev/models/hobnail/lods.cjs): bits of the machine with a ball round each, and for every version where its triangles are
    const L = unpackList(new Uint8Array(await unzip(m.lod))), own = m.bits.reduce((a, b) => a + b[5].reduce((q, r_) => q + r_[1], 0), 0) * 3, index = new (n < 65536 ? Uint16Array : Uint32Array)(own + L.length); let to = 0;
    const bits = m.bits.map(([bone, x, y, z, r_, runs]) => { const s = to; for (const [t0, k] of runs) { index.set(T0.subarray(t0 * 3, (t0 + k) * 3), to); to += k * 3; } return { bone, at: [x, y, z], r: r_, v: [[s, to - s]] }; });
    const most = Math.max(...m.bits.map((b) => b[6].length)); for (let l = 0; l < most; l++) m.bits.forEach((b, i) => { const k = b[6][l]; if (k === undefined) return; if (k < 0) bits[i].v.push(bits[i].v[l]); else { bits[i].v.push([to, k * 3]); to += k * 3; } });
    index.set(L, own); const far = { bits, index };
    let glass = m.tris;
    for (const part of m.parts) {
      const [name, mat, v0, nv, t0, nt, bone, fine, cell, x0, y0, z0, grain] = part;
      const k = MATS.indexOf(mat), c = cell ? H.atlas.uv[cell] : null, o = [x0, y0, z0], belt = mat === 'link' ? belts.findIndex((b) => b.bone === m.bones[bone]) : 0;
      if (k < 0) throw new Error(`${m.id}: no such material: ${mat} (${name})`);
      if (cell && !c) throw new Error(`${m.id}: no such picture: ${cell}`);
      if (mat === 'glass') glass = Math.min(glass, t0); void nt;
      for (let i = v0; i < v0 + nv; i++) {
        const q = i * 4, p = pal[C[i]];
        for (let a = 0; a < 3; a++) { r.pos[i * 3 + a] = P[a * n + i] * grain + o[a]; r.nor[q + a] = N[a * n + i]; r.col[q + a] = p[a]; }
        r.col[q + 3] = A[i]; r.more[q] = k; r.more[q + 1] = I[i]; r.more[q + 2] = bone; r.more[q + 3] = fine;
        const x = U[i] / 255, y = U[n + i] / 255;
        r.uv[i * 2] = c ? c[0] + x * c[2] : mat === 'link' ? U[i] : x; r.uv[i * 2 + 1] = c ? c[1] + y * c[3] : mat === 'link' ? belt : y;
      }
    }
    return { r, T, glass, far };
  }
  /** What the graphics chip gets; got: what unpack() gave, if that has been done. */
  async function geometry(m, got = null) {
    const { r, T, glass, far } = got || (await unpack(m)), out = { solid: shape(r, far.index), glass: null, bits: far.bits };
    if (glass < m.tris) { out.glass = shape(r, T.slice(glass * 3)); for (const k of Object.keys(out.solid.attributes)) out.glass.setAttribute(k, out.solid.attributes[k]); }
    // where the lamps are: every loose piece of 'light' is one
    const at4 = [], tint = [];
    for (const [name, mat, v0, nv, t0, nt, bone] of m.parts) {
      if (mat !== 'light' || name.startsWith('dim ')) continue; // dim: a strip or a screen that glows by itself, and lights nothing up
      const up = Int32Array.from({ length: nv }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      for (let i = t0 * 3; i < (t0 + nt) * 3; i += 3) { const a = top(T[i] - v0); up[top(T[i + 1] - v0)] = a; up[top(T[i + 2] - v0)] = a; }
      const box = new Map(); for (let i = 0; i < nv; i++) { const k = top(i), p = (v0 + i) * 3; let b = box.get(k); if (!b) box.set(k, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9, v0 + i])); for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], r.pos[p + c]); b[c + 3] = Math.max(b[c + 3], r.pos[p + c]); } }
      for (const b of box.values()) { at4.push((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 3.46); tint.push(r.col[b[6] * 4] / 255, r.col[b[6] * 4 + 1] / 255, r.col[b[6] * 4 + 2] / 255, bone); }
    }
    out.lights = { n: tint.length / 4, at: new Float32Array(at4), tint: new Float32Array(tint) };
    const [lo, hi] = m.box, c = lo.map((v, i) => (v + hi[i]) / 2), R = Math.hypot(...hi.map((v, i) => v - lo[i])) / 2;
    for (const g of [out.solid, out.glass]) if (g) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...c), R * 1.25 + 0.5);
    out.rows = r; out.index = T; // for walking on it (solid.js)
    return out;
  }

  const FINE = /console|rivet|bolt|screw|lamp|key|button|grille|louvre|buckle|tab|eyes|brows|moustache|beard|headband|mark|vent|fin|muzzle|valve|screen|cross|computer|clasp|guard|panel|light|knob|dial|stencil|pin|claw tip|strip|socket|tip/;
  /** A dwarf. The rows are those of build.py in dev/models/dwarves. */
  async function body(model) {
    const buf = await unzip(model.data), groups = { solid: [], glass: [] }, out = { solid: null, glass: null };
    model.parts.forEach((p, i) => groups[p.mat === 'glass' ? 'glass' : 'solid'].push([p, i]));
    for (const [kind, list] of Object.entries(groups)) {
      const n = list.reduce((a, [p]) => a + p.n, 0), r = rows(n, true), idx = new Uint32Array(list.reduce((a, [p]) => a + p.t * 3, 0));
      if (!n) continue;
      let v = 0, t = 0;
      for (const [p, id] of list) {
        const k = p.n, get = (T, at, w) => new T(buf, at, k * w), P = get(Int16Array, p.pos, 3), N = get(Int8Array, p.nor, 3), C = get(Uint8Array, p.col, 3), A = get(Uint8Array, p.ao, 1), B = get(Uint8Array, p.bend, 1), I = get(Uint8Array, p.bones, 4), W = get(Uint8Array, p.weights, 4);
        const mat = MATS.indexOf(p.mat), fine = FINE.test(p.name) ? 1 : 0;
        if (mat < 0) throw new Error('No such material: ' + p.mat);
        for (let i = 0; i < k; i++) {
          const q = v + i;
          for (let a = 0; a < 3; a++) { r.pos[q * 3 + a] = P[a * k + i] / 20000; r.nor[q * 4 + a] = N[a * k + i]; r.col[q * 4 + a] = C[a * k + i]; }
          r.nor[q * 4 + 3] = B[i] - 128; r.col[q * 4 + 3] = A[i];
          r.more[q * 4] = mat; r.more[q * 4 + 1] = ((id * 37) % 251) + 2; r.more[q * 4 + 3] = fine;
          for (let a = 0; a < 4; a++) { r.bones[q * 4 + a] = I[a * k + i]; r.weights[q * 4 + a] = W[a * k + i]; }
        }
        const J = p.edge !== undefined ? null : k < 65536 ? new Uint16Array(buf, p.idx, p.t * 3) : new Uint32Array(buf, p.idx, p.t * 3);
        for (let i = 0; i < p.t * 3; i++) idx[t + i] = v + (J ? J[i] : i);
        v += k; t += p.t * 3;
      }
      out[kind] = shape(r, idx);
      out[kind].boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 1.5);
    }
    return out;
  }

  // ------------------------------------------------------------------ pictures: numbers, tape and little windows
  const SIZE = 1024, CELLS = { windows: [0, 512, 512, 256], 'windows b': [512, 768, 512, 256], 'windows c': [512, 320, 512, 180], home: [0, 780, 160, 184], 'home dark': [170, 780, 160, 184], 'home round': [340, 780, 160, 160], 'home band': [170, 968, 160, 52], hazard: [0, 0, 1024, 128], hazard4: [0, 0, 512, 128], hazard2: [0, 0, 256, 128], arrow: [512, 512, 256, 256] };
  for (let i = 0; i < 10; i++) CELLS['n' + i] = [i * 96 + 8, 144, 84, 160];
  const INK = '#1d1c22';
  // numerals out of straight strokes on a 4 by 8 grid, for a stencil
  const DIGITS = {
    0: [[1, 0], [3, 0], [4, 1], [4, 7], [3, 8], [1, 8], [0, 7], [0, 1], [1, 0]], 1: [[0.8, 1.6], [2.4, 0], [2.4, 8]], 2: [[0, 1.4], [1, 0], [3, 0], [4, 1.2], [4, 3], [0, 7], [0, 8], [4, 8]],
    3: [[0, 0], [4, 0], [1.8, 3.2], [3, 3.2], [4, 4.4], [4, 7], [3, 8], [1, 8], [0, 7]], 4: [[3, 8], [3, 0], [0, 5], [0, 5.8], [4, 5.8]], 5: [[4, 0], [0.3, 0], [0.3, 3.4], [3, 3.4], [4, 4.6], [4, 7], [3, 8], [1, 8], [0, 7]],
    6: [[3.4, 0], [2, 0], [0, 3], [0, 7], [1, 8], [3, 8], [4, 7], [4, 5], [3, 4], [0, 4]], 7: [[0, 0], [4, 0], [4, 1], [1.6, 8]], 8: [[1, 0], [3, 0], [4, 1], [4, 2.8], [3, 3.8], [1, 3.8], [0, 2.8], [0, 1], [1, 0], [1, 0], [1, 3.8], [0, 5], [0, 7], [1, 8], [3, 8], [4, 7], [4, 5], [3, 3.8]],
    9: [[0.6, 8], [2, 8], [4, 5], [4, 1], [3, 0], [1, 0], [0, 1], [0, 3], [1, 4], [4, 4]] };
  function paint() {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const g = c.getContext('2d');
    g.fillStyle = '#f7c21c'; g.fillRect(0, 0, 1024, 128); g.fillStyle = INK;
    for (let x = -128; x < 1152; x += 128) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 64, 128); g.lineTo(x + 192, 0); g.lineTo(x + 128, 0); g.fill(); }
    g.strokeStyle = '#fbf6e6'; g.lineWidth = 19; g.lineJoin = 'miter'; g.miterLimit = 3;
    for (const [d, pts] of Object.entries(DIGITS)) {
      const [x, y, w, h] = CELLS['n' + d];
      g.beginPath(); pts.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + 14 + (a / 4) * (w - 28), y + 14 + (b / 8) * (h - 28))); g.stroke();
      g.clearRect(x, y + h * 0.5 - 3, w, 5); // the bridge of the stencil
    }
    { const [x, y] = CELLS.arrow; g.fillStyle = '#fbf6e6'; g.beginPath(); [[128, 24], [222, 124], [164, 124], [164, 228], [92, 228], [92, 124], [34, 124]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a, y + b)); g.fill(); }
    // eight by four metres of a ship's side: one storey, three windows as high as a dwarf, with a bar across. red: window, green: how
    // brightly it is lit; black is wall, and is not drawn
    const glass = (x, y, w, h, lit, bars = true) => { g.fillStyle = `rgb(255,${lit},0)`; g.fillRect(x, y, w, h); g.fillStyle = '#000'; if (bars) { g.fillRect(x + w * 0.5 - w * 0.035, y, w * 0.07, h); g.fillRect(x, y + h * 0.36, w, w * 0.07); } };
    for (const [id, row] of [['windows', [255, 0, 160]], ['windows b', [0, 255, 0]], ['windows c', [0, 0, 255]]]) { const [x, y, w, h] = CELLS[id]; g.fillStyle = '#000'; g.fillRect(x, y, w, h); row.forEach((lit, i) => glass(x + ((i + 0.5) / 3) * w - w * 0.082, y + h * 0.26, w * 0.164, h * 0.42, lit)); }
    const pane = (id, lit, r, fn) => { const [x, y, w, h] = CELLS[id]; g.fillStyle = '#000'; g.fillRect(x, y, w, h); g.fillStyle = `rgb(255,${lit},0)`; g.beginPath(); g.moveTo(x + r, y); for (const [a, b, c2, d] of [[x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y], [x, y, x + w, y]]) g.arcTo(a, b, c2, d, r); g.fill(); g.fillStyle = '#000'; if (fn) fn(x, y, w, h); };
    // blue: what stands inside, against the light
    const room = (x, y, w, h, list) => { g.fillStyle = 'rgb(255,255,200)'; for (const [a, b, c2, d] of list) g.fillRect(x + a * w, y + b * h, c2 * w, d * h); g.fillStyle = 'rgb(255,255,90)'; };
    const bar1 = (x, y, w, h) => { g.fillStyle = '#000'; g.fillRect(x + w * 0.64, y, w * 0.06, h); };
    pane('home', 255, 26, (x, y, w, h) => { room(x, y, w, h, [[0.08, 0.62, 0.5, 0.05], [0.14, 0.44, 0.09, 0.18], [0.28, 0.5, 0.14, 0.12], [0.74, 0.55, 0.2, 0.45]]); g.fillRect(x, y, w, h * 0.16); bar1(x, y, w, h); }); pane('home dark', 0, 26, bar1);
    pane('home band', 255, 8, (x, y, w, h) => { room(x, y, w, h, [[0.06, 0.7, 0.36, 0.3], [0.12, 0.42, 0.13, 0.3], [0.62, 0.56, 0.3, 0.06], [0.66, 0.3, 0.07, 0.26], [0.8, 0.36, 0.09, 0.2]]); g.fillRect(x, y, w, h * 0.14); });
    { const [x, y, w, h] = CELLS['home round']; g.fillStyle = '#000'; g.fillRect(x, y, w, h); g.fillStyle = 'rgb(255,255,0)'; g.beginPath(); g.arc(x + w / 2, y + h / 2, w * 0.48, 0, 7); g.fill(); g.fillStyle = '#000'; g.fillRect(x + w * 0.47, y, w * 0.06, h); g.fillRect(x, y + h * 0.47, w, h * 0.06); }
    const t = new THREE.CanvasTexture(c);
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
    return t;
  }
  const uv = Object.fromEntries(Object.entries(CELLS).map(([k, [x, y, w, h]]) => [k, [(x + 1.5) / SIZE, 1 - (y + h - 1.5) / SIZE, (w - 3) / SIZE, (h - 3) / SIZE]]));

  H.OFF = [0.012, 0.03, 0.1, 0.4, 1.6, 6.4]; // how many metres a simple version may be off: the same as in lods.cjs
  Object.assign(H, { MATS, unpack, geometry, body, unzip, atlas: { paint, uv } });
})();
