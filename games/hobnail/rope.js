// Hobnail: the ropeway in the forest. A closed loop of cable bolted to great trees, and the lane that was cut for it. No page
// code, so it also runs in Node (after joints.js and land.js).
//
//   const rope = Hobnail.rope();       made once, the same every time
//   rope.at(u)       where the cable is, u metres along it: { x, y, z, yaw, pitch }        rope.L   how long it is
//   rope.masts       the trees that hold it: { x, y, z, size, turn, at: the point of the cable, inn: the way to it }
//   rope.off(x, z)   how far a place is from the lane
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, PI, hypot, max, min, atan2, abs, floor } = Math, TAU = PI * 2;
  const MID = [-2750, 2950], N = 17, ARM = 19, HIGH = 62, CLEAR = 47, BEND = 26; // metres: from trunk to cable, over the ground at a mast, over it anywhere, and of cable that a saddle bends
  let made = null;
  function make() {
    const L = H.Land, wrap = (a) => atan2(sin(a), cos(a)), P = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU + 0.09 * sin(i * 2.9), r = 690 * (1 + 0.13 * sin(a * 2 + 0.7) + 0.07 * sin(a * 3 + 2)); P.push({ a, x: MID[0] + sin(a) * r * 1.18, z: MID[1] + cos(a) * r }); }
    P.forEach((p) => { p.y = L.at(p.x, p.z) + HIGH; });
    const span = (i) => { const p = P[i], q = P[(i + 1) % N], l = hypot(q.x - p.x, q.z - p.z); return { p, q, l, sag: l * 0.026, at(k) { return [p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k - 4 * this.sag * k * (1 - k), p.z + (q.z - p.z) * k]; } }; };
    // masts are raised until nothing on the ground comes near, and until no span is too steep
    for (let turn = 0; turn < 60; turn++) for (let i = 0; i < N; i++) {
      const s = span(i); let need = 0; for (let k = 0.05; k < 1; k += 0.05) { const [x, y, z] = s.at(k); need = max(need, L.at(x, z) + CLEAR - y); } if (need > 0) { s.p.y += need * 0.6; s.q.y += need * 0.6; }
      const steep = abs(s.q.y - s.p.y) - s.l * 0.13; if (steep > 0) (s.q.y > s.p.y ? s.p : s.q).y += steep;
    }
    // the way: straight spans that hang, and a soft bend on the saddle of every mast
    const W = [], push = (v) => { const b = W[W.length - 1]; if (!b || hypot(v[0] - b[0], v[2] - b[2]) > 0.5) W.push(v); };
    for (let i = 0; i < N; i++) {
      const s = span((i + N - 1) % N), t = span(i), a = s.at(1 - BEND / s.l), c = t.at(BEND / t.l), b = [P[i].x, 0, P[i].z]; const m = (s.at(1 - BEND / s.l)[1] - s.at(1 - (BEND + 1) / s.l)[1]) * BEND, o = (t.at((BEND + 1) / t.l)[1] - t.at(BEND / t.l)[1]) * BEND; b[1] = (a[1] + m + c[1] - o) / 2;
      for (let k = 0; k <= 16; k++) { const q = k / 16, e = 1 - q; push([0, 1, 2].map((j) => a[j] * e * e + 2 * b[j] * e * q + c[j] * q * q)); } P[i].top = [0, 1, 2].map((j) => a[j] * 0.25 + b[j] * 0.5 + c[j] * 0.25);
      const n = Math.ceil(t.l / 8); for (let k = 1; k < n; k++) { const q = k / n; if (q * t.l > BEND && (1 - q) * t.l > BEND) push(t.at(q)); }
    }
    let l = 0; const n = W.length; for (let i = 0; i < n; i++) { W[i][3] = l; const b = W[(i + 1) % n]; l += hypot(b[0] - W[i][0], b[1] - W[i][1], b[2] - W[i][2]); }
    const where = (u) => { u = ((u % l) + l) % l; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (W[m][3] <= u) lo = m; else hi = m - 1; } const a = W[lo], b = W[(lo + 1) % n], k = (u - a[3]) / ((lo + 1 < n ? b[3] : l) - a[3]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
    const masts = P.map((p, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N], w = atan2(b.x - a.x, b.z - a.z), s = Math.sign(cos(w) * (MID[0] - p.x) - sin(w) * (MID[1] - p.z)) || 1, inn = [cos(w) * s, 0, -sin(w) * s], x = p.top[0] - inn[0] * ARM, z = p.top[2] - inn[2] * ARM, y = L.at(x, z); return { x, y, z, size: max(1.08, min(1.5, (p.top[1] - y + 26) / 75)), turn: (i * 2.4) % TAU, at: p.top, inn, yaw: w }; });
    const cells = new Map(); for (const v of W) { const id = floor(v[0] / 40) + ',' + floor(v[2] / 40); if (!cells.has(id)) cells.set(id, []); cells.get(id).push(v); }
    return {
      L: l, way: W, masts, wrap,
      at(u, e = 4.1) { const p = where(u), a = where(u - e), b = where(u + e), d = hypot(b[0] - a[0], b[2] - a[2]); return { x: p[0], y: p[1], z: p[2], yaw: atan2(b[0] - a[0], b[2] - a[2]), pitch: -atan2(b[1] - a[1], d) }; },
      off(x, z) { let d = 1e9; const i = floor(x / 40), j = floor(z / 40); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const v of cells.get(i + a + ',' + (j + b)) || []) d = min(d, hypot(v[0] - x, v[2] - z)); return d; },
    };
  }
  H.rope = () => made || (made = make());
})();
