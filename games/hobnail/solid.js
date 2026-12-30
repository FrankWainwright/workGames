// Hobnail: what a machine is to the touch. No page code, so it also runs in Node (after joints.js).
//
//   const S = Hobnail.makeSolids();
//   S.add(actor, rows, index);              rows and index as Hobnail.unpack() gives them; two of a kind share their tree
//   S.near(p, r);                           once a step: which bones are within r metres of p, and where they are now
//   S.ray(from, way, far)                   what is hit first: { t, at, n, who, bone, name } or null
//   S.skip                                  an actor that near() leaves out, or a Set of them
//   S.push(p, r)                            a ball at p: how it has to move to be clear of everything, or null. Railings only count here
//
// Every bone has a tree of boxes round its triangles, in the place where the machine was built. A question is turned into that
// place, so a leg 700 m long that swings costs no more than a wall that stands still.
//
// Three things are simpler to the touch than they look: a railing is a wall as high as it is (model.fences; one can still look, shoot
// and climb through it), a flight of stairs a smooth slope (model.ramps), and a crawler track a belt (model.belts) that takes along
// whoever stands on it (walk.js).
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { mul, back, point, way, one, clamp } = H.math, { min, max, abs, sqrt, hypot, sin, cos, PI } = Math;
  /** What nobody can stand on or bump into. */
  const SOFT = /rail|^stairs$|ladder|lamp|clip|rope|cable|stay|antenna|window|bracket|hose|wire|strand/i, THIN = new Set(['light', 'decal', 'decal2', 'lit', 'link']);
  const LEAF = 6;

  /** Has this triangle a size? One with none (a cone that ends in a point is made with them) has no direction to push anybody. */
  const real = (P, a, b, c) => { a *= 3; b *= 3; c *= 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], l = max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz); return hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > l * 1e-6; };
  function treeOf(pos, all) { // all: corners, three to a triangle
    const tris = []; for (let i = 0; i < all.length; i += 3) if (real(pos, all[i], all[i + 1], all[i + 2])) tris.push(all[i], all[i + 1], all[i + 2]);
    const n = tris.length / 3, B = new Float32Array(n * 6), C = new Float32Array(n * 3), order = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      order[i] = i;
      for (let c = 0; c < 3; c++) { const a = pos[tris[i * 3] * 3 + c], b = pos[tris[i * 3 + 1] * 3 + c], d = pos[tris[i * 3 + 2] * 3 + c]; B[i * 6 + c] = min(a, b, d); B[i * 6 + 3 + c] = max(a, b, d); C[i * 3 + c] = B[i * 6 + c] + B[i * 6 + 3 + c]; }
    }
    // boxes: lo, hi; then where its triangles start (or its second child), and how many it has (0: it has children)
    const cap = max(1, Math.ceil(n / LEAF) * 4 + 8), box = new Float32Array(cap * 6), at = new Uint32Array(cap), num = new Uint32Array(cap); let used = 0;
    const build = (a, b) => {
      const me = used++; let x0 = 1e30, y0 = 1e30, z0 = 1e30, x1 = -1e30, y1 = -1e30, z1 = -1e30, u0 = 1e30, v0 = 1e30, w0 = 1e30, u1 = -1e30, v1 = -1e30, w1 = -1e30;
      for (let i = a; i < b; i++) { const q = order[i] * 6, k = order[i] * 3; x0 = min(x0, B[q]); y0 = min(y0, B[q + 1]); z0 = min(z0, B[q + 2]); x1 = max(x1, B[q + 3]); y1 = max(y1, B[q + 4]); z1 = max(z1, B[q + 5]); u0 = min(u0, C[k]); v0 = min(v0, C[k + 1]); w0 = min(w0, C[k + 2]); u1 = max(u1, C[k]); v1 = max(v1, C[k + 1]); w1 = max(w1, C[k + 2]); }
      box.set([x0, y0, z0, x1, y1, z1], me * 6);
      if (b - a <= LEAF) { at[me] = a; num[me] = b - a; return me; }
      const e = [u1 - u0, v1 - v0, w1 - w0], ax = e[0] > e[1] && e[0] > e[2] ? 0 : e[1] > e[2] ? 1 : 2, cut = [u0, v0, w0][ax] + e[ax] / 2; let i = a, j = b - 1;
      while (i <= j) { if (C[order[i] * 3 + ax] < cut) i++; else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; } }
      if (i === a || i === b) i = (a + b) >> 1; // all in one place: cut the list in half
      build(a, i); at[me] = build(i, b); num[me] = 0; return me;
    };
    if (n) build(0, n);
    const T = new Uint32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) T[i * 3 + c] = tris[order[i] * 3 + c];
    return { pos, T, box, at, num, n };
  }

  const stack = new Uint32Array(128);
  function rayIn(t, o, d, far, hit) {
    if (!t.n) return hit; const { pos: P, T, box: b, at, num } = t, ix = 1 / (d[0] || 1e-12), iy = 1 / (d[1] || 1e-12), iz = 1 / (d[2] || 1e-12); let sp = 0; stack[sp++] = 0; if (hit) far = hit.t;
    while (sp) {
      const k = stack[--sp], q = k * 6, x0 = (b[q] - o[0]) * ix, x1 = (b[q + 3] - o[0]) * ix, y0 = (b[q + 1] - o[1]) * iy, y1 = (b[q + 4] - o[1]) * iy, z0 = (b[q + 2] - o[2]) * iz, z1 = (b[q + 5] - o[2]) * iz;
      if (max(min(x0, x1), min(y0, y1), min(z0, z1), 0) > min(max(x0, x1), max(y0, y1), max(z0, z1), far)) continue;
      if (!num[k]) { stack[sp++] = at[k]; stack[sp++] = k + 1; continue; }
      for (let i = at[k]; i < at[k] + num[k]; i++) {
        const a = T[i * 3] * 3, c = T[i * 3 + 1] * 3, e = T[i * 3 + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[c] - ax, uy = P[c + 1] - ay, uz = P[c + 2] - az, vx = P[e] - ax, vy = P[e + 1] - ay, vz = P[e + 2] - az;
        const px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx, det = ux * px + uy * py + uz * pz; if (abs(det) < 1e-12) continue;
        const inv = 1 / det, sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * px + sy * py + sz * pz) * inv; if (u < -1e-5 || u > 1.00001) continue;
        const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < -1e-5 || u + v > 1.00001) continue;
        const s = (vx * qx + vy * qy + vz * qz) * inv; if (s < 0 || s >= far) continue;
        far = s; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = hypot(nx, ny, nz) * (nx * d[0] + ny * d[1] + nz * d[2] > 0 ? -1 : 1); hit = { t: s, n: [nx / l, ny / l, nz / l] };
      }
    }
    return hit;
  }
  /** The place on a triangle that is nearest to p. */
  function nearest(p, ax, ay, az, bx, by, bz, cx, cy, cz, o) {
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = p[0] - ax, apy = p[1] - ay, apz = p[2] - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    const at = (v, w) => { o[0] = ax + abx * v + acx * w; o[1] = ay + aby * v + acy * w; o[2] = az + abz * v + acz * w; };
    if (d1 <= 0 && d2 <= 0) return at(0, 0);
    const bpx = p[0] - bx, bpy = p[1] - by, bpz = p[2] - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return at(1, 0);
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
    const cpx = p[0] - cx, cpy = p[1] - cy, cpz = p[2] - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return at(0, 1);
    const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
    const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return at(1 - w, w); }
    const den = 1 / (va + vb + vc || 1); at(vb * den, vc * den);
  }
  function pushIn(t, p, r, out) { // the deepest place where the ball sits in something
    if (!t.n) return out; const { pos: P, T, box: b, at, num } = t; let sp = 0; stack[sp++] = 0; const o = [0, 0, 0]; let best = out ? out.deep : 0;
    while (sp) {
      const k = stack[--sp], q = k * 6; if (p[0] + r < b[q] || p[0] - r > b[q + 3] || p[1] + r < b[q + 1] || p[1] - r > b[q + 4] || p[2] + r < b[q + 2] || p[2] - r > b[q + 5]) continue;
      if (!num[k]) { stack[sp++] = at[k]; stack[sp++] = k + 1; continue; }
      for (let i = at[k]; i < at[k] + num[k]; i++) {
        const a = T[i * 3] * 3, c = T[i * 3 + 1] * 3, e = T[i * 3 + 2] * 3; nearest(p, P[a], P[a + 1], P[a + 2], P[c], P[c + 1], P[c + 2], P[e], P[e + 1], P[e + 2], o);
        const x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2], l = sqrt(x * x + y * y + z * z), deep = r - l; if (!(deep > best) || l < 1e-7) continue; // written so that no number at all is no push either
        best = deep; out = { deep, n: [x / l, y / l, z / l] };
      }
    }
    return out;
  }

  /** Railings, stairs and tracks as the few triangles they are to the touch. first: the number of the first new corner. */
  function shapes(model, first) {
    const pos = [], hard = model.bones.map(() => []), soft = model.bones.map(() => []);
    const quad = (l, ...p) => { const k = first + pos.length / 3; for (const q of p) pos.push(...q); l.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (const [a, b, c, d, e, f, h, bone] of model.fences || []) quad(soft[bone], [a, b, c], [d, e, f], [d, e + h, f], [a, b + h, c]);
    for (const [a, b, c, d, e, f, w, bone] of model.ramps || []) { const l = hypot(d - a, f - c) || 1, x = ((f - c) / l) * w * 0.5, z = (-(d - a) / l) * w * 0.5; quad(hard[bone], [a - x, b, c - z], [a + x, b, c + z], [d + x, e, f + z], [d - x, e, f - z]); }
    for (const b of model.belts || []) { // round both drums, and closed at the sides
      const l = hard[model.bones.indexOf(b.bone)], r = b.r * 1.08, s = b.wide / 2, line = []; for (let i = 0; i <= 8; i++) line.push([b.y - cos((i / 8) * PI) * r, b.z1 + sin((i / 8) * PI) * r]); for (let i = 0; i <= 8; i++) line.push([b.y + cos((i / 8) * PI) * r, b.z0 - sin((i / 8) * PI) * r]);
      const mid = [b.y, (b.z0 + b.z1) / 2]; line.forEach((p, i) => { const q = line[(i + 1) % line.length]; quad(l, [b.x - s, ...p], [b.x + s, ...p], [b.x + s, ...q], [b.x - s, ...q]); for (const k of [-s, s]) { const n = first + pos.length / 3; pos.push(b.x + k, ...p, b.x + k, ...q, b.x + k, ...mid); l.push(n, n + 1, n + 2); } });
    }
    return { pos, hard, soft };
  }

  const kept = new Map(); // by model: the trees of its bones
  function treesOf(model, rows, index) {
    if (kept.has(model)) return kept.get(model);
    const lists = model.bones.map(() => []); for (const [name, mat, , , t0, nt, bone] of model.parts) { if (THIN.has(mat) || SOFT.test(name)) continue; const L = lists[bone]; for (let i = t0 * 3; i < (t0 + nt) * 3; i++) L.push(index[i]); }
    const extra = shapes(model, rows.pos.length / 3), pos = extra.pos.length ? new Float32Array(rows.pos.length + extra.pos.length) : rows.pos; if (extra.pos.length) { pos.set(rows.pos); pos.set(extra.pos, rows.pos.length); }
    extra.hard.forEach((l, i) => { for (const k of l) lists[i].push(k); });
    const trees = [...lists, ...extra.soft].map((l, i) => { const j = model.move[model.bones[i]], t = treeOf(pos, j && (j.kind === 'line' || j.kind === 'ram') ? [] : l); t.soft = i >= lists.length; if (t.n) { const b = t.box; t.mid = [0, 1, 2].map((c) => (b[c] + b[c + 3]) / 2); t.R = hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2; } return t; });
    kept.set(model, trees); return trees;
  }

  H.makeSolids = () => {
    const all = []; let here = [];
    return {
      all, skip: null, get here() { return here; },
      add(actor, rows, index) { const trees = treesOf(actor.model, rows, index); all.push({ actor, trees, m: trees.map(one), inv: trees.map(one) }); },
      /** Which bones are close enough to matter. Everything below only asks those. */
      near(p, r) {
        here = []; const q = [0, 0, 0];
        for (const a of all) {
          const c = a.actor; if ((this.skip && (c === this.skip || (this.skip.has && this.skip.has(c)))) || hypot(p[0] - c.x, p[1] - c.y, p[2] - c.z) > r + c.R * 1.8) continue;
          a.trees.forEach((t, k) => { if (!t.n) return; const i = k % c.rig.bone.length, m = mul(a.m[k], c.m, c.rig.bone[i]); point(m, t.mid, q); if (hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > r + t.R) return; back(m, a.inv[k]); here.push({ a, i, t, m, inv: a.inv[k], mid: [...q] }); });
        }
        return here;
      },
      ray(o, d, far) {
        let best = null; const a = [0, 0, 0], b = [0, 0, 0];
        for (const h of here) {
          if (h.t.soft) continue;
          const x = h.mid[0] - o[0], y = h.mid[1] - o[1], z = h.mid[2] - o[2], s = clamp(x * d[0] + y * d[1] + z * d[2], 0, best ? best.t : far); if (hypot(x - d[0] * s, y - d[1] * s, z - d[2] * s) > h.t.R) continue;
          const hit = rayIn(h.t, point(h.inv, o, a), way(h.inv, d, b), best ? best.t : far, null); if (hit) best = { t: hit.t, n: way(h.m, hit.n), who: h.a.actor, bone: h.i, inv: h.inv };
        }
        if (best) { best.at = [o[0] + d[0] * best.t, o[1] + d[1] * best.t, o[2] + d[2] * best.t]; best.name = best.who.model.bones[best.bone]; }
        return best;
      },
      push(p, r) {
        let out = null; const a = [0, 0, 0];
        for (const h of here) { if (hypot(p[0] - h.mid[0], p[1] - h.mid[1], p[2] - h.mid[2]) > h.t.R + r) continue; const was = out, got = pushIn(h.t, point(h.inv, p, a), r, was); if (got !== was) out = { deep: got.deep, n: way(h.m, got.n), who: h.a.actor, bone: h.i }; }
        return out;
      },
    };
  };
})();
