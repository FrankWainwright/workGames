// The dwarves' bodies: unpacks a model, keeps the one skeleton all five share, and works out their poses.
// Every bone turns about its own joint, and hands and feet are put where they have to be first; elbows and knees follow.
(() => {
  const THREE = window.THREE;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const MATS = ['cloth', 'paint', 'metal', 'rubber', 'leather', 'fur', 'skin', 'eye', 'hair', 'hairmass', 'lining', 'light', 'decal', 'decal2', 'key', 'knot', 'screen', 'glass', 'hose'];
  // small things get a thin line in the two drawn looks
  const FINE = /console|rivet|bolt|screw|lamp|key|button|grille|louvre|buckle|tab|eyes|brows|moustache|beard|headband|mark|vent|fin|muzzle|valve|screen|cross|computer face|clasp|guard|panel/;
  const FREE = 19; // a bone that never moves, for the hoses, whose corners are worked out every frame

  // ------------------------------------------------------------------ unpacking
  async function unpack(model) {
    const text = atob(model.data);
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }

  // where each kind of picture sits in the atlas: [left, bottom, width, height], 0 to 1
  const CELL = { decal: [0, 0.75, 0.5, 0.25], decal2: [0.5, 0.75, 0.125, 0.25], key: [0, 0.5, 1, 0.125], knot: [0, 0, 0.5, 0.5], pack: [0.5, 0, 0.5, 0.25], screen: [0.5, 0.25, 0.5, 0.25] };

  async function build(model) {
    const buf = await unpack(model);
    const groups = { solid: [], glass: [] };
    model.parts.forEach((p, i) => groups[p.mat === 'glass' ? 'glass' : 'solid'].push([p, i]));
    const out = {};
    for (const [kind, list] of Object.entries(groups)) {
      const n = list.reduce((a, [p]) => a + p.n, 0), m = list.reduce((a, [p]) => a + p.t * 3, 0);
      if (!n) continue;
      const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), info = new Uint8Array(n * 4);
      const kindOf = new Uint8Array(n * 4), uv = new Float32Array(n * 2), bones = new Uint8Array(n * 4), weights = new Uint8Array(n * 4), edge = new Uint8Array(n * 4), idx = new Uint32Array(m);
      let v = 0, t = 0;
      for (const [p, id] of list) {
        const k = p.n, get = (T, at, w) => new T(buf, at, k * w);
        const P = get(Int16Array, p.pos, 3), N = get(Int8Array, p.nor, 3), C = get(Uint8Array, p.col, 3), A = get(Uint8Array, p.ao, 1), X = get(Uint8Array, p.aux, 1), B = get(Uint8Array, p.bend, 1);
        const I = get(Uint8Array, p.bones, 4), W = get(Uint8Array, p.weights, 4), U = p.uv !== undefined ? get(Uint8Array, p.uv, 2) : null, E = p.edge !== undefined ? get(Uint8Array, p.edge, 3) : null;
        const cell = p.name === 'pack decal' ? CELL.pack : CELL[p.mat], mat = MATS.indexOf(p.mat);
        for (let i = 0; i < k; i++) {
          const q = v + i;
          for (let a = 0; a < 3; a++) {
            pos[q * 3 + a] = P[a * k + i] / 20000;
            nor[q * 4 + a] = N[a * k + i];
            col[q * 4 + a] = C[a * k + i];
            if (E) edge[q * 4 + a] = E[a * k + i];
          }
          info[q * 4] = A[i]; info[q * 4 + 1] = X[i]; info[q * 4 + 2] = B[i]; info[q * 4 + 3] = E ? 85 * (i % 3) + 40 : 0;
          kindOf[q * 4] = mat; kindOf[q * 4 + 1] = (id * 37) % 251 + 2; kindOf[q * 4 + 2] = id; kindOf[q * 4 + 3] = FINE.test(p.name) ? 1 : 0;
          if (U) { const x = U[i] / 255, y = U[k + i] / 255; uv[q * 2] = cell ? cell[0] + x * cell[2] : x; uv[q * 2 + 1] = cell ? cell[1] + y * cell[3] : y; }
          for (let a = 0; a < 4; a++) { bones[q * 4 + a] = I[a * k + i]; weights[q * 4 + a] = W[a * k + i]; }
        }
        if (E) for (let i = 0; i < p.t * 3; i++) idx[t + i] = v + i;
        else { const J = k < 65536 ? new Uint16Array(buf, p.idx, p.t * 3) : new Uint32Array(buf, p.idx, p.t * 3); for (let i = 0; i < p.t * 3; i++) idx[t + i] = v + J[i]; }
        v += k; t += p.t * 3;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
      g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4, true));
      g.setAttribute('aKind', new THREE.BufferAttribute(kindOf, 4));
      g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('aBones', new THREE.BufferAttribute(bones, 4));
      g.setAttribute('aWeights', new THREE.BufferAttribute(weights, 4, true));
      g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      out[kind] = g;
    }
    return out;
  }

  // ------------------------------------------------------------------ the skeleton
  class Rig {
    constructor(model) {
      const J = model.joints, v = (n) => V(...J[n]), side = (p, s) => V(p.x * s, p.y, p.z);
      this.model = model;
      this.names = model.bones;
      this.sd = model.side === 'L' ? 1 : -1; // the hand that holds the tool
      this.bind = { hips: v('hips'), chest: v('waist'), head: v('neck'), beardA: v(J.beard ? 'beard' : 'neck'), beardB: v(J.beardB ? 'beardB' : 'neck'), tool: V(0, 0, 0) };
      for (const [n, s] of [['L', 1], ['R', -1]]) Object.assign(this.bind, {
        ['arm' + n]: side(v('shoulder'), s), ['fore' + n]: side(v('elbow'), s), ['hand' + n]: side(v('wrist'), s),
        ['thigh' + n]: side(v('hip'), s), ['shin' + n]: side(v('knee'), s), ['foot' + n]: side(v('ankle'), s),
      });
      this.fist = v('fist'); this.palm = v('palm'); this.across = v('across');
      this.p = {}; this.q = {};
      for (const n of Object.keys(this.bind)) { this.p[n] = this.bind[n].clone(); this.q[n] = new THREE.Quaternion(); }
      this.mats = Array.from({ length: FREE + 1 }, () => new THREE.Matrix4());
      this.lag = { x: 0, z: 0 };
      const len = (a, b) => this.bind[a].distanceTo(this.bind[b]);
      this.arm = [len('armL', 'foreL'), len('foreL', 'handL')];
      this.leg = [len('thighL', 'shinL'), len('shinL', 'footL')];
    }

    /** Where a point of the sculpted pose is now, if it hangs on this bone. */
    at(bone, point) { return point.clone().sub(this.bind[bone]).applyQuaternion(this.q[bone]).add(this.p[bone]); }

    child(bone, parent, quat) { this.p[bone].copy(this.at(parent, this.bind[bone])); this.q[bone].copy(this.q[parent]).multiply(quat); }

    /** Two bones from a joint to a goal; `pole` is where the middle joint would rather be. */
    reach(a, b, c, parent, goal, pole, [l1, l2]) {
      const from = this.at(parent, this.bind[a]);
      const d = goal.clone().sub(from), far = Math.min(d.length(), (l1 + l2) * 0.999);
      d.normalize();
      const x = (l1 * l1 - l2 * l2 + far * far) / (2 * far), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
      const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
      const mid = from.clone().addScaledVector(d, x).addScaledVector(side, h), end = from.clone().addScaledVector(d, far);
      const base = this.q[parent], swing = (q0, r0, r1) => new THREE.Quaternion().setFromUnitVectors(r0.clone().normalize().applyQuaternion(q0), r1.clone().normalize()).multiply(q0);
      this.p[a].copy(from); this.q[a].copy(swing(base, this.bind[b].clone().sub(this.bind[a]), mid.clone().sub(from)));
      this.p[b].copy(mid); this.q[b].copy(swing(this.q[a], this.bind[c].clone().sub(this.bind[b]), end.clone().sub(mid)));
      this.p[c].copy(end);
      return end;
    }

    /** A fist round the handle of the tool, `up` metres from its end. */
    grip(n, up, pole, flip = 1) {
      const s = n === 'L' ? 1 : -1, hand = 'hand' + n;
      const dir = V(0, 1, 0).applyQuaternion(this.q.tool), at = dir.clone().multiplyScalar(up).add(this.p.tool);
      const mirror = (v) => V(v.x * s, v.y, v.z);
      const fore0 = this.bind['hand' + n].clone().sub(this.bind['fore' + n]).normalize(), acr0 = mirror(this.across), off = mirror(this.fist).sub(this.bind[hand]);
      const m0 = new THREE.Matrix4().makeBasis(acr0, fore0, acr0.clone().cross(fore0)), inv = m0.clone().invert();
      const wrist = at.clone().sub(off), q = new THREE.Quaternion();
      for (let i = 0; i < 4; i++) {
        this.reach('arm' + n, 'fore' + n, hand, 'chest', wrist, pole, this.arm);
        const f = this.p[hand].clone().sub(this.p['fore' + n]).normalize();
        const a = dir.clone().multiplyScalar(flip), g = f.addScaledVector(a, -f.dot(a)).normalize();
        q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, g, a.clone().cross(g)).multiply(inv));
        wrist.copy(at).sub(off.clone().applyQuaternion(q));
      }
      this.reach('arm' + n, 'fore' + n, hand, 'chest', wrist, pole, this.arm);
      this.q[hand].copy(q);
      return at;
    }

    hang(n, wrist, pole, twist) {
      this.reach('arm' + n, 'fore' + n, 'hand' + n, 'chest', wrist, pole, this.arm);
      const f = this.p['hand' + n].clone().sub(this.p['fore' + n]).normalize();
      this.q['hand' + n].copy(new THREE.Quaternion().setFromAxisAngle(f, twist)).multiply(this.q['fore' + n]);
    }

    /** The tool: its end at `at`, its handle along `dir`, the side it strikes with towards `edge`. */
    hold(at, dir, edge) {
      const y = dir.clone().normalize(), x = edge.clone().addScaledVector(y, -edge.dot(y)).normalize(), z = x.clone().cross(y);
      this.q.tool.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      this.p.tool.copy(at);
    }

    foot(n, ankle, pitch, yaw = 0) {
      const s = n === 'L' ? 1 : -1;
      this.reach('thigh' + n, 'shin' + n, 'foot' + n, 'hips', ankle, V(s * 0.45, 0, 1), this.leg);
      this.q['foot' + n].setFromEuler(new THREE.Euler(pitch, yaw * s, 0, 'YXZ'));
    }

    /** One picture of a movement: 'stand', 'walk' or 'work', at t seconds. */
    pose(what, t, dt = 0) {
      const S = this.sd, e = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
      const gun = this.model.tool === 'gun', hold = this.model.hold, A = this.bind.footL, sin = Math.sin, cos = Math.cos;
      const T = S > 0 ? 'L' : 'R', O = S > 0 ? 'R' : 'L';
      this.step = 0; // metres walked since the last picture
      const breath = sin(t * 1.7);
      if (what === 'walk') {
        const w = (t * 5.2) % (Math.PI * 2), stride = 0.15;
        this.step = ((dt * 5.2) / Math.PI) * stride * 2;
        this.p.hips.set(sin(w) * 0.028, this.bind.hips.y - 0.022 + Math.abs(cos(w)) * 0.02, 0);
        this.q.hips.copy(e(0.05, -cos(w) * 0.13, -sin(w) * 0.045));
        this.child('chest', 'hips', e(0.04, cos(w) * 0.2, sin(w) * 0.06));
        this.child('head', 'chest', e(-0.03, -cos(w) * 0.07, -sin(w) * 0.03));
        for (const [n, s, f] of [['L', 1, w], ['R', -1, w + Math.PI]]) {
          // on the ground a foot slides straight back at the speed of the floor; in the air it swings forward
          const u = ((f / (Math.PI * 2)) % 1 + 1) % 1, up = u > 0.5, k = up ? (u - 0.5) * 2 : u * 2;
          const z = up ? -stride + (2 * stride) * (k * k * (3 - 2 * k)) : stride - 2 * stride * k, y = up ? sin(k * Math.PI) * 0.075 : 0;
          this.foot(n, V(A.x * 0.93 * s, A.y + y, z), up ? sin(k * Math.PI) * 0.32 - k * 0.12 : 0);
        }
        const sw = cos(w);
        this.hang(O, this.at('chest', V(-S * 0.585, 0.5, 0.06)).add(V(0, 0.03, sw * 0.13 * -S)), V(-S * 0.9, 0.1, -0.7), S * 0.55);
        this.carry(gun, S, T, hold, sw * 0.05 * S, 0.02);
      } else if (what === 'work') {
        const w = (t / 1.7) % 1, ease = (a, b) => { const k = Math.min(1, Math.max(0, (w - a) / (b - a))); return k * k * (3 - 2 * k); };
        const wind = ease(0, 0.42), hit = Math.pow(Math.min(1, Math.max(0, (w - 0.46) / 0.13)), 1.7), back = ease(0.72, 1);
        const k = [[V(S * 0.12, 0.6, 0.42), V(S * 0.5, 0.62, 0.55), V(-S, 0.1, 0.2)], [V(S * 0.3, 0.78, 0.26), V(S * 0.8, 0.52, -0.42), V(-S * 0.3, 0.55, 0.75)], [V(S * 0.05, 0.6, 0.42), V(-S * 0.12, -0.28, 0.95), V(-S * 0.55, -0.85, -0.2)]];
        const m = (i) => { const a = k[0][i].clone().lerp(k[1][i], wind); if (hit > 0) { if (i === 1) { a.lerp(V(S * 0.42, 0.72, 0.5), Math.min(1, hit * 2)); if (hit > 0.5) a.lerp(k[2][i], hit * 2 - 1); } else a.lerp(k[2][i], hit); } return a.lerp(k[0][i], back); };
        const twist = (wind * (1 - hit) * 0.55 - hit * (1 - back) * 0.3) * S, bend = hit * (1 - back) * 0.24 - wind * (1 - hit) * 0.07;
        this.p.hips.set(-S * 0.02 * hit * (1 - back), this.bind.hips.y - 0.02 - hit * (1 - back) * 0.045, -0.01);
        this.q.hips.copy(e(bend * 0.35, twist * 0.3, 0));
        this.child('chest', 'hips', e(bend * 0.65, twist * 0.7, 0));
        this.child('head', 'chest', e(-bend * 0.3, -twist * 0.6, 0));
        this.foot('L', V(A.x * 1.1, A.y, S > 0 ? -0.08 : 0.07), 0);
        this.foot('R', V(-A.x * 1.1, A.y, S > 0 ? 0.07 : -0.08), 0);
        const dir = m(1).normalize(), low = gun ? 0.08 : 0.13, high = gun ? 0.3 : 0.33;
        this.hold(m(0).addScaledVector(dir, -low), dir, m(2));
        this.grip(T, high, V(S * 1, -0.5, -0.3), 1);
        this.grip(O, low, V(-S * 1, -0.6, 0.1), 1);
      } else {
        this.p.hips.set(sin(t * 0.6) * 0.006, this.bind.hips.y - 0.012 + breath * 0.0025, 0);
        this.q.hips.copy(e(0.02, 0, sin(t * 0.6) * 0.008));
        this.child('chest', 'hips', e(0.045 + breath * 0.008, sin(t * 0.37) * 0.025, 0));
        this.child('head', 'chest', e(0.0 - breath * 0.005 + sin(t * 0.43) * 0.02, sin(t * 0.31) * 0.14 + sin(t * 0.83) * 0.04, 0));
        this.foot('L', V(A.x * 1.04, A.y, S > 0 ? 0.02 : -0.02), 0);
        this.foot('R', V(-A.x * 1.04, A.y, S > 0 ? -0.02 : 0.02), 0);
        this.hang(O, this.at('chest', V(-S * 0.575, 0.485 + breath * 0.003, 0.085)), V(-S * 0.9, 0.1, -0.6), S * 0.6);
        this.carry(gun, S, T, hold, 0, breath * 0.003);
      }
      // the beard swings after the body
      const goal = what === 'walk' ? { x: 0.06 + sin(t * 10.4) * 0.06, z: sin(t * 5.2) * 0.09 } : what === 'work' ? { x: this.q.chest.x * 0.9, z: this.q.chest.y * 0.5 } : { x: breath * 0.01, z: sin(t * 0.6) * 0.012 };
      const k = 1 - Math.exp(-dt * 7);
      this.lag.x += (goal.x - this.lag.x) * (dt ? k : 1); this.lag.z += (goal.z - this.lag.z) * (dt ? k : 1);
      this.child('beardA', 'head', e(-this.lag.x, 0, this.lag.z));
      this.child('beardB', 'beardA', e(-this.lag.x * 1.3, 0, this.lag.z * 1.4));
      const one = V(1, 1, 1);
      this.names.forEach((n, i) => {
        const b = this.bind[n];
        this.mats[i].compose(this.p[n].clone().sub(b.clone().applyQuaternion(this.q[n])), this.q[n], one);
      });
    }

    /** How the tool is held when it is not being used: the hammer across the hip, the gun levelled at the ground ahead. */
    carry(gun, S, T, hold, dz, dy) {
      const fist = this.at('chest', gun ? V(S * 0.47, 0.44 + dy, 0.25 + dz) : V(S * 0.475, 0.425 + dy, 0.27 + dz));
      const dir = (gun ? V(-S * 0.5, -0.06, 0.86) : V(-S * 0.36, 0.92, 0.14)).applyQuaternion(this.q.chest).normalize();
      this.hold(fist.addScaledVector(dir, -hold), dir, gun ? V(0, -1, 0) : V(-S, 0, 0.18));
      this.grip(T, hold, V(S * 0.9, 0.1, -0.7), 1);
    }
  }

  // ------------------------------------------------------------------ hoses: worked out anew for every picture
  class Hoses {
    constructor(rig, spec, bows) { // bows(i): how far each end of hose i goes straight on before it bends
      this.rig = rig; this.spec = spec; this.bows = bows; this.seg = 34; this.sides = 9;
      const n = spec.ends.length * (this.seg + 1) * (this.sides + 1), g = (this.geometry = new THREE.BufferGeometry());
      const fill = (size, fn, T = Uint8Array) => { const a = new T(n * size); for (let i = 0; i < n; i++) fn(a, i); return a; };
      const c = spec.colour, rgb = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
      g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor);
      g.setAttribute('aCol', new THREE.BufferAttribute(fill(4, (a, i) => a.set([...rgb, 255], i * 4)), 4, true));
      g.setAttribute('aInfo', new THREE.BufferAttribute(fill(4, (a, i) => a.set([215, 0, 128, 0], i * 4)), 4, true));
      g.setAttribute('aKind', new THREE.BufferAttribute(fill(4, (a, i) => a.set([18, 90 + 40 * Math.floor(i / (n / spec.ends.length)), 0, 0], i * 4)), 4));
      g.setAttribute('aUv', new THREE.BufferAttribute(fill(2, (a, i) => { a[i * 2] = Math.floor(i / (this.sides + 1)) % (this.seg + 1) / this.seg; a[i * 2 + 1] = (i % (this.sides + 1)) / this.sides; }, Float32Array), 2));
      g.setAttribute('aBones', new THREE.BufferAttribute(fill(4, (a, i) => a.set([FREE, FREE, FREE, FREE], i * 4)), 4));
      g.setAttribute('aWeights', new THREE.BufferAttribute(fill(4, (a, i) => a.set([255, 0, 0, 0], i * 4)), 4, true));
      g.setAttribute('aEdge', new THREE.BufferAttribute(new Uint8Array(n * 4), 4));
      const I = [];
      for (let h = 0; h < spec.ends.length; h++) for (let i = 0; i < this.seg; i++) for (let j = 0; j < this.sides; j++) {
        const a = (h * (this.seg + 1) + i) * (this.sides + 1) + j, b = a + this.sides + 1;
        I.push(a, a + 1, b, a + 1, b + 1, b);
      }
      g.setIndex(I);
    }

    update() {
      let i = 0;
      this.spec.ends.forEach(([ba, pa, bb, pb], h) => {
        const r = this.rig, a = r.at(ba, V(...pa)), b = r.at(bb, V(...pb)), [ca, cb] = this.bows(h);
        const c1 = a.clone().add(V(...ca).applyQuaternion(r.q[ba])), c2 = b.clone().add(V(...cb).applyQuaternion(r.q[bb]));
        const curve = new THREE.CubicBezierCurve3(a, c1, c2, b), u = V(0, 0, 0), w = V(0, 0, 0);
        u.set(1, 0, 0);
        for (let s = 0; s <= this.seg; s++) {
          const t = s / this.seg, c = curve.getPoint(t), d = curve.getTangent(t);
          u.addScaledVector(d, -u.dot(d)).normalize(); w.crossVectors(d, u);
          const fat = this.spec.r * (1 + 0.1 * Math.cos(s * Math.PI));
          for (let j = 0; j <= this.sides; j++, i++) {
            const g = (j / this.sides) * Math.PI * 2, x = Math.cos(g), y = Math.sin(g), nx = u.x * x + w.x * y, ny = u.y * x + w.y * y, nz = u.z * x + w.z * y;
            this.pos.setXYZ(i, c.x + nx * fat, c.y + ny * fat, c.z + nz * fat); this.nor.setXYZ(i, nx, ny, nz);
          }
        }
      });
      this.pos.needsUpdate = this.nor.needsUpdate = true;
    }
  }

  window.DwarfRig = { build, Rig, Hoses, CELL, MATS, FREE };
})();
