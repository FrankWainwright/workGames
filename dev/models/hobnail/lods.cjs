// Hobnail: simple versions of the machines, for when they are far away.
//
//   node dev/models/hobnail/lods.cjs [name …]     (build_machines.py runs it by itself)
//
// A machine is cut into bits: all that hangs on one bone, and of a big one all that lies in one block (30 to 100 m). The game picks for every
// bit by itself how simple it may be, so whoever stands at the foot of a giant gets the foot in full and the hull 900 m up as a
// few large faces. Every bit has up to six simple versions. The first may be 12 mm off and the second 3 cm (small machines only), the next ones 0.1, 0.4,
// 1.6 and 6.4 m, and each is used where that is less than a pixel. They are made of the corners that are there already, so a version is only a list of triangles.
//
// The work is done by meshoptimizer (meshopt/, MIT licence): it takes corners away as long as the face stays where it was. What it cannot do
// is leave out a bolt, so loose pieces that are smaller than a pixel go first. Pictures (windows, numbers, tape) and the
// links of crawler tracks keep their corners, because where a corner lies on the picture says what is seen; they only go as a whole.
//
// What it adds to a model: bits [[bone, x, y, z, r, [[first triangle, how many] …], [how many in version 1, 2 …, -1: no fewer than the one before]] …] (bone -1: all of it, and the ball
// goes round the whole machine) and lod, the triangles of the versions, bit after bit within a version.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const DIR = process.env.OUT || path.join(__dirname, '../../../games/hobnail/models'), OFF = [0.012, 0.03, 0.1, 0.4, 1.6, 6.4], FEW = 700, HUE = 30; // HUE: how much a wrong colour counts next to a wrong place

const HEAD = /^(\/\/[^\n]*\n)\(globalThis\.HobnailModels \|\|= \{\}\)\.(\w+) = ([\s\S]*);\s*$/;
function read(file) { const m = HEAD.exec(fs.readFileSync(file, 'utf8')); return m && { top: m[1], id: m[2], m: JSON.parse(m[3]) }; }

/** Loose pieces: which triangles hang together. at(corner) gives a key for its place. */
function pieces(T, t0, nt, key) {
  const up = new Map(), top = (i) => { let r = i; while (up.get(r) !== r) r = up.get(r); while (up.get(i) !== r) { const n = up.get(i); up.set(i, r); i = n; } return r; };
  for (let i = t0 * 3; i < (t0 + nt) * 3; i++) { const k = key(T[i]); if (!up.has(k)) up.set(k, k); }
  for (let t = t0; t < t0 + nt; t++) { const a = top(key(T[t * 3])); up.set(top(key(T[t * 3 + 1])), a); up.set(top(key(T[t * 3 + 2])), top(a)); }
  const out = new Map(); for (let t = t0; t < t0 + nt; t++) { const k = top(key(T[t * 3])); if (!out.has(k)) out.set(k, []); out.get(k).push(t); }
  return [...out.values()];
}
/** How long, wide and thick a piece is, whichever way it lies. */
function sizes(pts) {
  const n = pts.length / 3, c = [0, 0, 0]; for (let i = 0; i < pts.length; i++) c[i % 3] += pts[i] / n;
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; for (let i = 0; i < pts.length; i += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) M[a][b] += ((pts[i + a] - c[a]) * (pts[i + b] - c[b])) / n;
  for (let k = 0; k < 12; k++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) { if (Math.abs(M[p][q]) < 1e-12) continue; const th = (M[q][q] - M[p][p]) / (2 * M[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), co = 1 / Math.sqrt(t * t + 1), s = t * co; for (let i = 0; i < 3; i++) { const a = M[i][p], b = M[i][q]; M[i][p] = co * a - s * b; M[i][q] = s * a + co * b; } for (let i = 0; i < 3; i++) { const a = M[p][i], b = M[q][i]; M[p][i] = co * a - s * b; M[q][i] = s * a + co * b; } for (let i = 0; i < 3; i++) { const a = V[i][p], b = V[i][q]; V[i][p] = co * a - s * b; V[i][q] = s * a + co * b; } }
  const w = [0, 1, 2].map((a) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < pts.length; i += 3) { const d = pts[i] * V[0][a] + pts[i + 1] * V[1][a] + pts[i + 2] * V[2][a]; lo = Math.min(lo, d); hi = Math.max(hi, d); } return hi - lo; }).sort((a, b) => b - a);
  return { w, c };
}

/** The rows of a model, as build_machines.py leaves them or as this file packs them (packed: 1). */
function open(m) {
  const raw = zlib.gunzipSync(Buffer.from(m.data, 'base64')), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), n = m.n, rest = raw.subarray(n * 6, n * 14), N = new Int8Array(buf, n * 6, n * 3), C = new Uint8Array(buf, n * 9, n), O = new Uint8Array(buf, n * 10, n); let P = new Int16Array(buf, 0, n * 3), T;
  if (m.packed) { const b = new Uint8Array(buf), w = P; P = new Int16Array(n * 3); void w; for (let a = 0; a < 3; a++) { let was = 0; for (let i = 0; i < n; i++) { const z = b[a * 2 * n + i] | (b[(a * 2 + 1) * n + i] << 8); was += (z >> 1) ^ -(z & 1); P[a * n + i] = was; } } T = unpack(b.subarray(n * 14)); } else { const at = (n * 14 + 3) & ~3; T = n < 65536 ? new Uint16Array(buf, at, m.tris * 3) : new Uint32Array(buf, at, m.tris * 3); }
  return { P, N, C, O, T, rest };
}
/** And packed: places as steps from corner to corner, low bytes and high bytes apart, then the rest, then the triangles. */
function shut(n, P, rest, T) {
  const b = Buffer.alloc(n * 6); for (let a = 0; a < 3; a++) { let was = 0; for (let i = 0; i < n; i++) { const d = ((P[a * n + i] - was) << 16) >> 16, z = ((d << 1) ^ (d >> 31)) & 65535; was = P[a * n + i]; b[a * 2 * n + i] = z & 255; b[(a * 2 + 1) * n + i] = z >> 8; } }
  return zip(Buffer.concat([b, rest, pack(T)]));
}

async function make(m, { simplifier: Z, encoder: Y }) {
  const n = m.n, { P, N, C, O, T } = open(m), hue = m.colours.map((c) => [0, 2, 4].map((k) => parseInt(c.slice(k, k + 2), 16) / 255)), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), key = new Float64Array(n);
  for (const p of m.parts) for (let i = p[2]; i < p[2] + p[3]; i++) { key[i] = (P[i] + 32768) * 4294967296 + (P[n + i] + 32768) * 65536 + (P[2 * n + i] + 32768); for (let a = 0; a < 3; a++) { pos[i * 3 + a] = P[a * n + i] * p[12] + p[9 + a]; nor[i * 3 + a] = N[a * n + i] / 127; } }
  const R = Math.hypot(...m.box[1].map((v, i) => v - m.box[0][i])) / 2, BLOCK = Math.min(100, Math.max(30, R * 0.8)), whole = R < 25;
  // the pieces, and which bit each belongs to
  const bits = new Map();
  m.parts.forEach((p, id) => {
    if (p[1] === 'glass') return; const [, mat, , , t0, nt, bone, , cell] = p, flat = !!cell || mat === 'link';
    for (const list of pieces(T, t0, nt, (i) => key[i])) {
      const seen = new Set(); for (const t of list) for (let k = 0; k < 3; k++) seen.add(T[t * 3 + k]); const pts = []; for (const i of seen) pts.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); const { w, c } = sizes(pts);
      const k = whole ? '-1' : R > 25 ? [bone, ...c.map((v) => Math.floor(v / BLOCK))].join() : String(bone); if (!bits.has(k)) bits.set(k, { bone: whole ? -1 : bone, list: [], tris: 0, mid: c.slice() }); const b = bits.get(k); b.list.push({ id, list, w, flat, bone }); b.tris += list.length;
    }
  });
  // a bit that is hardly anything goes along with its neighbour on the same bone, or with what is left over from all bones
  let B = [...bits.values()]; const rest = { bone: -1, list: [], tris: 0 }, away = (a, b) => Math.hypot(...a.mid.map((v, i) => v - b.mid[i]));
  for (const b of B.filter((q) => q.bone >= 0 && q.tris < FEW).sort((a, c) => a.tris - c.tris)) { if (b.tris >= FEW) continue; const near = B.filter((q) => q !== b && q.bone === b.bone && !q.gone).sort((a, c) => away(a, b) - away(c, b))[0], to = near || rest; to.list.push(...b.list); to.tris += b.tris; b.gone = true; }
  B = B.filter((b) => !b.gone); if (rest.tris) B.push(rest);
  const quick = (idx) => { if (idx.length < 12) return idx; const own = [], num = new Map(), a = new Uint32Array(idx.length); idx.forEach((v, i) => { if (!num.has(v)) { num.set(v, own.length); own.push(v); } a[i] = num.get(v); }); const [remap] = Y.reorderMesh(a, true, false), back = new Uint32Array(own.length); remap.forEach((to, i) => { if (to < own.length) back[to] = own[i]; }); return Array.from(a, (v) => back[v]); }; // the order in which the chip has to work out the fewest corners twice
  const T2 = T.slice(), fill = m.parts.map((p) => p[4]), out = [], levels = OFF.map(() => []);
  for (const b of B) {
    b.list.sort((x, y) => x.id - y.id); const byPart = new Map(); for (const q of b.list) { if (!byPart.has(q.id)) byPart.set(q.id, []); byPart.get(q.id).push(q); }
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const runs = [];
    for (const [id, qs] of byPart) { const idx = []; for (const q of qs) for (const t of q.list) for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; idx.push(v); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], pos[v * 3 + a]); hi[a] = Math.max(hi[a], pos[v * 3 + a]); } } const L = quick(idx); T2.set(L, fill[id] * 3); runs.push([fill[id], L.length / 3]); fill[id] += L.length / 3; }
    const c = lo.map((v, a) => (v + hi[a]) / 2); let r = 0; for (const q of b.list) for (const t of q.list) for (let k = 0; k < 3; k++) { const v = T[t * 3 + k] * 3; r = Math.max(r, Math.hypot(pos[v] - c[0], pos[v + 1] - c[1], pos[v + 2] - c[2])); }
    const many = []; let last = b.tris;
    OFF.forEach((e, l) => {
      if (many.length < l || e > r * 0.75) return; if (e < 0.1 && !whole) { many.push(-1); return; } const idx = [];
      for (const [id, qs] of byPart) {
        const left = qs.filter((q) => q.w[0] > e && q.w[1] > e * 0.25), own = []; for (const q of left) for (const t of q.list) for (let k = 0; k < 3; k++) own.push(T[t * 3 + k]); if (!own.length) continue;
        if (qs[0].flat) { for (const v of own) idx.push(v); continue; }
        const num = new Map(), back = [], a = new Uint32Array(own.length); own.forEach((v, i) => { if (!num.has(v)) { num.set(v, back.length); back.push(v); } a[i] = num.get(v); });
        const p3 = new Float32Array(back.length * 3), at7 = new Float32Array(back.length * 7); back.forEach((v, i) => { p3.set([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], i * 3); at7.set([nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2], O[v] / 255, ...hue[C[v]]], i * 7); });
        const big = Z.getScale(p3, 3), kn = (e * 0.4) / big, kc = (e * HUE) / big, [s] = Z.simplifyWithAttributes(a, p3, 3, at7, 7, [kn, kn, kn, kn * 0.6, kc, kc, kc], null, 0, e, ['ErrorAbsolute', 'Permissive', 'Prune']);
        for (const v of s) idx.push(back[v]);
      }
      if (idx.length / 3 > last * 0.85) { many.push(-1); return; } // not worth a version: the one before does it
      const L = quick(idx); last = L.length / 3; many.push(last); for (const v of L) levels[l].push(v);
    });
    while (many.length && many[many.length - 1] === -1) many.pop();
    out.push([b.bone, ...c.map((v) => +v.toFixed(2)), +(r + 0.05).toFixed(2), runs, many]);
  }
  return { T: T2, bits: out, levels };
}
/** Triangles as the way from every corner to the next, the low bytes first and then the high ones: that packs to half the size. */
function pack(list) {
  const n = list.length, b = Buffer.alloc(n * 3); let was = 0; for (let i = 0; i < n; i++) { const d = list[i] - was, z = d >= 0 ? d * 2 : -d * 2 - 1; was = list[i]; b[i] = z & 255; b[n + i] = (z >> 8) & 255; b[2 * n + i] = z >> 16; }
  return b;
}
function unpack(b) { const n = b.length / 3, a = new Uint32Array(n); let was = 0; for (let i = 0; i < n; i++) { const z = b[i] | (b[n + i] << 8) | (b[2 * n + i] << 16); was += z & 1 ? -((z + 1) >> 1) : z >> 1; a[i] = was; } return a; }
const zip = (b) => zlib.gzipSync(b, { level: 9 }).toString('base64');

async function tools() { const [a, b] = await Promise.all([import('./meshopt/simplifier.mjs'), import('./meshopt/encoder.mjs')]); await a.MeshoptSimplifier.ready; await b.MeshoptEncoder.ready; return { simplifier: a.MeshoptSimplifier, encoder: b.MeshoptEncoder }; }
async function run(names, say = true) {
  const kit = await tools(), files = fs.readdirSync(DIR).filter((f) => f.endsWith('.js') && (!names.length || names.includes(f.slice(0, -3))));
  for (const f of files) {
    const file = path.join(DIR, f), got = read(file); if (!got) continue; const { m } = got, t0 = Date.now(), size = fs.statSync(file).size, old = open(m), { T, bits, levels } = await make(m, kit); m.bits = bits; m.lod = zip(pack(levels.flat()));
    m.packed = 1; const { data, lod, ...head } = m, now = shut(m.n, old.P, old.rest, T); fs.writeFileSync(file, `${got.top}(globalThis.HobnailModels ||= {}).${got.id} = ${JSON.stringify({ ...head, lod, data: now })};\n`);
    if (say) console.log(`${got.id.padEnd(11)} ${String(m.tris).padStart(7)} triangles in ${String(bits.length).padStart(3)} bits, then ${levels.map((l) => String(l.length / 3).padStart(6)).join(' ')}   ${(size / 1024).toFixed(0)} -> ${(fs.statSync(file).size / 1024).toFixed(0)} KB  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}
module.exports = { read, open, make, run, DIR, OFF };
if (require.main === module) run(process.argv.slice(2));
