// Hobnail: how a machine moves. No page code, so it also runs in Node.
//
//   const rig = Hobnail.rigOf(model);      model: one of HobnailModels (written by dev/models/hobnail/build_machines.py)
//   rig.set('boom', 20);                   degrees for a hinge, metres for a slide or a track, turns for a wheel; kept within its limits
//   rig.set('log', 0);                     something it carries: 0 gone, 1 there; a heap can be half full, and what grows half grown
//   rig.plant(0, [x, y, z]);               puts the foot of leg 0 there (the machine's own metres); yaw, thigh and shin follow
//   rig.pose();                            everything has moved: rig.m is 16 numbers for each bone, column by column, like three.js
//   rig.at('bucket', [x, y, z])            where a point that hangs on a bone is now, given where it is at rest
//
// Everything is in the machine's own metres: y up, front towards +z, left at +x. Rams and ropes have no value of their
// own; they reach from one eye to the other wherever those have gone.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {});
  const RAD = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ------------------------------------------------------------ matrices, column by column
  const one = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  /** out = a * b, both rigid (or with a scale); the bottom row is always 0 0 0 1. */
  function mul(out, a, b) {
    for (let c = 0; c < 4; c++) {
      const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = c === 3 ? 1 : 0;
      const r0 = a[0] * x + a[4] * y + a[8] * z + a[12] * w, r1 = a[1] * x + a[5] * y + a[9] * z + a[13] * w, r2 = a[2] * x + a[6] * y + a[10] * z + a[14] * w;
      out[c * 4] = r0; out[c * 4 + 1] = r1; out[c * 4 + 2] = r2; out[c * 4 + 3] = w;
    }
    return out;
  }
  /** A turn about an axis through a point. */
  function about(out, axis, at, rad) {
    const [x, y, z] = axis, c = Math.cos(rad), s = Math.sin(rad), t = 1 - c;
    out[0] = t * x * x + c; out[1] = t * x * y + s * z; out[2] = t * x * z - s * y; out[3] = 0;
    out[4] = t * x * y - s * z; out[5] = t * y * y + c; out[6] = t * y * z + s * x; out[7] = 0;
    out[8] = t * x * z + s * y; out[9] = t * y * z - s * x; out[10] = t * z * z + c; out[11] = 0;
    for (let i = 0; i < 3; i++) out[12 + i] = at[i] - (out[i] * at[0] + out[4 + i] * at[1] + out[8 + i] * at[2]);
    out[15] = 1;
    return out;
  }
  const point = (m, p, o = [0, 0, 0]) => {
    const [x, y, z] = p;
    o[0] = m[0] * x + m[4] * y + m[8] * z + m[12]; o[1] = m[1] * x + m[5] * y + m[9] * z + m[13]; o[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    return o;
  };
  const way = (m, p, o = [0, 0, 0]) => {
    const [x, y, z] = p;
    o[0] = m[0] * x + m[4] * y + m[8] * z; o[1] = m[1] * x + m[5] * y + m[9] * z; o[2] = m[2] * x + m[6] * y + m[10] * z;
    return o;
  };
  /** The inverse of a rigid matrix. */
  function back(m, o = one()) {
    const a = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]], x = m[12], y = m[13], z = m[14];
    o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; o[4] = a[3]; o[5] = a[4]; o[6] = a[5]; o[8] = a[6]; o[9] = a[7]; o[10] = a[8];
    o[12] = -(o[0] * x + o[4] * y + o[8] * z); o[13] = -(o[1] * x + o[5] * y + o[9] * z); o[14] = -(o[2] * x + o[6] * y + o[10] * z);
    o[3] = o[7] = o[11] = 0; o[15] = 1;
    return o;
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  /** The shortest turn that takes direction a to direction b, as a 3 by 3 in a 4 by 4. */
  function swing(out, a, b) {
    const c = dot(a, b);
    if (c < -0.99999) return about(out, unit(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])), [0, 0, 0], Math.PI);
    const v = cross(a, b), k = 1 / (1 + c);
    out[0] = v[0] * v[0] * k + c; out[1] = v[0] * v[1] * k + v[2]; out[2] = v[0] * v[2] * k - v[1]; out[3] = 0;
    out[4] = v[0] * v[1] * k - v[2]; out[5] = v[1] * v[1] * k + c; out[6] = v[1] * v[2] * k + v[0]; out[7] = 0;
    out[8] = v[0] * v[2] * k + v[1]; out[9] = v[1] * v[2] * k - v[0]; out[10] = v[2] * v[2] * k + c; out[11] = 0;
    out[12] = out[13] = out[14] = 0; out[15] = 1;
    return out;
  }

  class Rig {
    constructor(model) {
      this.model = model;
      this.names = model.bones;
      this.index = Object.fromEntries(model.bones.map((n, i) => [n, i]));
      const n = model.bones.length;
      this.rows = new Float32Array(n * 16); this.old = true; // m and bone, further down, are these
      this.each = Array.from({ length: n }, (_, i) => this.rows.subarray(i * 16, i * 16 + 16));
      this.each.forEach((b) => { b[0] = b[5] = b[10] = b[15] = 1; });
      this.v = new Float64Array(n); model.bones.forEach((name, i) => { if (model.move[name] && model.move[name].kind === 'load') this.v[i] = 1; });
      this.j = model.bones.map((name) => {
        const j = model.move[name];
        return j ? { ...j, name, up: this.index[j.up], to: j.to === undefined ? -1 : this.index[j.to] } : null;
      });
      // joints that hang on others come after them; whatever aims at something comes last of all
      const aims = (j) => j.kind === 'ram' || j.kind === 'line';
      this.order = this.j.map((_, i) => i).filter((i) => this.j[i] && !aims(this.j[i]));
      const deep = (i) => { let d = 0; while (this.j[i]) { i = this.j[i].up; d++; } return d; };
      this.order.sort((a, b) => deep(a) - deep(b));
      this.aims = this.j.map((_, i) => i).filter((i) => this.j[i] && aims(this.j[i]));
      // the eyes a ram or a rope runs between
      for (const i of this.aims) {
        const j = this.j[i];
        if (j.kind === 'ram') j.eye = { bone: this.j[j.to].up, at: this.j[j.to].at };
        else j.eye = { bone: j.to, at: j.end };
        j.rest = Math.hypot(j.eye.at[0] - j.at[0], j.eye.at[1] - j.at[1], j.eye.at[2] - j.at[2]);
      }
      this.legs = (model.legs || []).map((l) => this.study(l));
      this.flat = null; // the feet stay level with the world when the machine leans: a 3 by 3 that undoes its lean
      this.pose();
    }

    study(l) {
      const out = unit([l.ankle[0] - l.pivot[0], 0, l.ankle[2] - l.pivot[2]]);
      const flat = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return [d[0] * out[0] + d[2] * out[2], d[1]]; };
      const phi = (v) => Math.atan2(-v[1], v[0]);
      const u = flat(l.hip, l.knee), w = flat(l.knee, l.ankle);
      const s = Math.sin(phi(w) - phi(u)) >= 0 ? 1 : -1;
      const id = (p) => this.index[`${l.name} ${p}`];
      return { ...l, out, yaw0: Math.atan2(out[0], out[2]), l1: Math.hypot(...u), l2: Math.hypot(...w), a1: phi(u), a2: phi(w), s, bones: [id('yaw'), id('thigh'), id('shin'), id('foot')], short: 0, turn: 0 };
    }

    limit(name) { const j = this.j[this.index[name]]; return j && j.lo !== undefined ? [j.lo, j.hi] : null; }
    get(name) { return this.v[this.index[name]]; }
    set(name, value) {
      const i = this.index[name], j = this.j[i];
      if (!j) throw new Error(`${this.model.id} has no joint ${name}`);
      this.v[i] = j.lo === undefined ? value : clamp(value, j.lo, j.hi);
      return this;
    }

    /** Puts the ankle of a leg where the foot stands on `p`; turn: which way the foot points (radians, 0 is as built). */
    plant(k, p, turn = 0) {
      const l = this.legs[k];
      const x = p[0] - l.pivot[0], z = p[2] - l.pivot[2], y = p[1] + l.sole;
      let yaw = Math.atan2(x, z) - l.yaw0;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      const jy = this.j[l.bones[0]], jt = this.j[l.bones[1]], js = this.j[l.bones[2]];
      yaw = clamp(yaw, jy.lo * RAD, jy.hi * RAD);
      // in the plane of the leg, from its hip
      const far = Math.cos(Math.atan2(x, z) - l.yaw0 - yaw) * Math.hypot(x, z) - ((l.hip[0] - l.pivot[0]) * l.out[0] + (l.hip[2] - l.pivot[2]) * l.out[2]);
      const v = [far, y - l.hip[1]], want = Math.hypot(...v), d = clamp(want, Math.abs(l.l1 - l.l2) * 1.001, (l.l1 + l.l2) * 0.9995);
      const base = Math.atan2(-v[1], v[0]);
      const a = Math.acos(clamp((l.l1 * l.l1 + d * d - l.l2 * l.l2) / (2 * l.l1 * d), -1, 1)), b = Math.acos(clamp((l.l2 * l.l2 + d * d - l.l1 * l.l1) / (2 * l.l2 * d), -1, 1));
      const wrap = (q) => Math.atan2(Math.sin(q), Math.cos(q));
      const t1 = clamp(wrap(base - l.s * a - l.a1), jt.lo * RAD, jt.hi * RAD), t2 = clamp(wrap(base + l.s * b - l.a2 - t1), js.lo * RAD, js.hi * RAD);
      this.v[l.bones[0]] = yaw / RAD; this.v[l.bones[1]] = t1 / RAD; this.v[l.bones[2]] = t2 / RAD;
      l.turn = turn;
      // how far the foot is from where it was asked to be: 0 unless the leg is too short or a joint is at its end
      const p1 = l.a1 + t1, p2 = l.a2 + t1 + t2;
      l.short = Math.hypot(l.l1 * Math.cos(p1) + l.l2 * Math.cos(p2) - v[0], -l.l1 * Math.sin(p1) - l.l2 * Math.sin(p2) - v[1]);
      return l.short;
    }

    /** Every bone is to be worked out again, which happens when somebody asks where one is. Most of 300 machines are out of sight and nobody does. */
    pose() { this.old = true; return this; }
    get m() { if (this.old) this.work(); return this.rows; }
    get bone() { if (this.old) this.work(); return this.each; }
    work() {
      this.old = false; const A = this.a || (this.a = one()), B = this.b || (this.b = one()), Q = this.q || (this.q = one());
      for (const i of this.order) {
        const j = this.j[i], up = this.bone[j.up], v = this.v[i];
        if (j.kind === 'slide') { A[0] = A[5] = A[10] = 1; A[1] = A[2] = A[4] = A[6] = A[8] = A[9] = 0; for (let c = 0; c < 3; c++) A[12 + c] = j.axis[c] * v; mul(this.bone[i], up, A); }
        else if (j.kind === 'hinge' || j.kind === 'swing' || j.kind === 'open') mul(this.bone[i], up, about(A, j.axis, j.at, v * RAD));
        else if (j.kind === 'spin') mul(this.bone[i], up, about(A, j.axis, j.at, v * 2 * Math.PI));
        else if (j.kind === 'track' || j.kind === 'roll') this.bone[i].set(up);
        else if (j.kind === 'load') { // what it carries: gone at 0; a heap sinks onto its floor as it gets less
          if (v <= 0.001) { this.bone[i].fill(0); this.bone[i][15] = 1; for (let c = 0; c < 3; c++) this.bone[i][12 + c] = point(up, j.at)[c]; }
          else { for (let c = 0; c < 16; c++) A[c] = c % 5 ? 0 : 1; if (j.heap) { A[5] = v; A[13] = j.at[1] * (1 - v); } if (j.grows) { const c = j.grows === 'x' ? 0 : 2; A[c * 5] = v; A[12 + c] = j.at[c] * (1 - v); } mul(this.bone[i], up, A); }
        }
        else if (j.kind === 'ball') {
          // a foot goes where the leg takes it, but does not lean with it
          const at = point(up, j.at), l = this.legs.find((g) => g.bones[3] === i), yaw = l ? l.turn : 0;
          about(A, [0, 1, 0], [0, 0, 0], yaw);
          const M = this.flat ? mul(B, this.flat, A) : A, o = this.bone[i];
          o.set(M);
          const p = way(M, j.at);
          for (let c = 0; c < 3; c++) o[12 + c] = at[c] - p[c];
          o[3] = o[7] = o[11] = 0; o[15] = 1;
        } else throw new Error('No such joint: ' + j.kind);
      }
      for (const i of this.aims) {
        const j = this.j[i], up = this.bone[j.up], from = point(up, j.at), to = point(this.bone[j.eye.bone], j.eye.at);
        const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], L = Math.hypot(...d) || 1e-6, dir = [d[0] / L, d[1] / L, d[2] / L];
        j.now = L;
        A.fill(0, 12); for (let c = 0; c < 12; c++) A[c] = up[c]; A[12] = A[13] = A[14] = 0; A[15] = 1;
        const M = mul(B, swing(Q, unit(way(up, j.axis)), dir), A), o = this.bone[i];
        if (j.kind === 'line') { // stretched along its own axis
          const k = L / j.rest - 1, a = j.axis;
          for (let c = 0; c < 9; c++) { const r = c % 3, q = (c / 3) | 0; Q[q * 4 + r] = (r === q ? 1 : 0) + k * a[r] * a[q]; }
          Q[12] = Q[13] = Q[14] = 0;
          mul(o, M, Q);
        } else o.set(M);
        const p = way(o, j.at);
        for (let c = 0; c < 3; c++) o[12 + c] = from[c] - p[c];
        o[15] = 1;
      }
      return this;
    }

    at(bone, p, out) { return point(this.bone[typeof bone === 'number' ? bone : this.index[bone]], p, out); }

    /** How far each ram is out: 0 all the way in, 1 all the way out. Anything outside says that the machine tears itself apart. */
    rams() { if (this.old) this.work(); return (this.model.rams || []).map((r) => ({ ...r, now: (this.j[this.index[r.a]].now - r.lo) / Math.max(r.hi - r.lo, 1e-6), long: this.j[this.index[r.a]].now })); }
  }

  H.rigOf = (model) => new Rig(model);
  H.math = { mul, about, point, way, back, one, dot, cross, unit, swing, clamp, RAD };
})();
