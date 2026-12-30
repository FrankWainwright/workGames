// Hobnail: a dwarf's skeleton and how he moves. Feet and hands are put where they have to be; knees and elbows follow.
// All dwarves share the 18 bones of dev/models/dwarves/body.py, so any suit can do anything.
//
//   const d = Hobnail.dwarfOf(DWARVES.visor);
//   d.pose('walk', t, { speed: 3, stride: 1.2 });    d.m has the bones, 16 numbers each
//
// What there is: stand, walk (any speed; it becomes a run by itself), rise and fall (in the air), climb (a ladder),
// hang (on a line, both hands up), work (hammering), wave, sit, drive (sitting, with his wrists at `hands`: [left, right]).
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), THREE = window.THREE;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), { sin, cos, PI, abs, min, max } = Math;
  const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), ONE = V(1, 1, 1);
  const soft = (k) => { k = min(1, max(0, k)); return k * k * (3 - 2 * k); };

  class Body {
    constructor(model) {
      const J = model.joints, v = (n) => V(...J[n]), side = (p, s) => V(p.x * s, p.y, p.z);
      this.model = model; this.names = model.bones; this.m = new Float32Array(20 * 16);
      this.bind = { hips: v('hips'), chest: v('waist'), head: v('neck'), beardA: v(J.beard ? 'beard' : 'neck'), beardB: v(J.beardB ? 'beardB' : 'neck'), tool: V(0, 0, 0) };
      for (const [n, s] of [['L', 1], ['R', -1]]) Object.assign(this.bind, { ['arm' + n]: side(v('shoulder'), s), ['fore' + n]: side(v('elbow'), s), ['hand' + n]: side(v('wrist'), s), ['thigh' + n]: side(v('hip'), s), ['shin' + n]: side(v('knee'), s), ['foot' + n]: side(v('ankle'), s) });
      this.p = {}; this.q = {};
      for (const n of Object.keys(this.bind)) { this.p[n] = this.bind[n].clone(); this.q[n] = new THREE.Quaternion(); }
      const len = (a, b) => this.bind[a].distanceTo(this.bind[b]);
      this.arm = [len('armL', 'foreL'), len('foreL', 'handL')]; this.leg = [len('thighL', 'shinL'), len('shinL', 'footL')];
      this.lag = { x: 0, z: 0 }; this.mat = new THREE.Matrix4(); this.was = null; this.mix = 1;
      this.pose('stand', 0);
    }
    at(bone, point) { return point.clone().sub(this.bind[bone]).applyQuaternion(this.q[bone]).add(this.p[bone]); }
    child(bone, parent, quat) { this.p[bone].copy(this.at(parent, this.bind[bone])); this.q[bone].copy(this.q[parent]).multiply(quat); }
    /** Two bones from a joint to a goal; pole is where the middle joint would rather be. */
    reach(a, b, c, parent, goal, pole, [l1, l2]) {
      const from = this.at(parent, this.bind[a]), d = goal.clone().sub(from), far = max(min(d.length(), (l1 + l2) * 0.999), abs(l1 - l2) * 1.02);
      d.normalize();
      const x = (l1 * l1 - l2 * l2 + far * far) / (2 * far), h = Math.sqrt(max(0, l1 * l1 - x * x)), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
      const mid = from.clone().addScaledVector(d, x).addScaledVector(side, h), end = from.clone().addScaledVector(d, far), base = this.q[parent];
      const swing = (q0, r0, r1) => new THREE.Quaternion().setFromUnitVectors(r0.clone().normalize().applyQuaternion(q0), r1.clone().normalize()).multiply(q0);
      this.p[a].copy(from); this.q[a].copy(swing(base, this.bind[b].clone().sub(this.bind[a]), mid.clone().sub(from)));
      this.p[b].copy(mid); this.q[b].copy(swing(this.q[a], this.bind[c].clone().sub(this.bind[b]), end.clone().sub(mid)));
      this.p[c].copy(end);
    }
    hand(n, wrist, pole, twist = 0) {
      this.reach('arm' + n, 'fore' + n, 'hand' + n, 'chest', wrist, pole, this.arm);
      const f = this.p['hand' + n].clone().sub(this.p['fore' + n]).normalize();
      this.q['hand' + n].copy(new THREE.Quaternion().setFromAxisAngle(f, twist)).multiply(this.q['fore' + n]);
    }
    foot(n, ankle, pitch, yaw = 0) {
      const s = n === 'L' ? 1 : -1;
      this.reach('thigh' + n, 'shin' + n, 'foot' + n, 'hips', ankle, V(s * 0.35, 0, 1), this.leg);
      this.q['foot' + n].setFromEuler(new THREE.Euler(pitch, yaw * s, 0, 'YXZ'));
    }

    /** gone: metres walked so far, so that the feet keep to the ground at any speed. */
    pose(what, t, { gone = 0, speed = 0, lean = 0, look = 0, nod = 0, climb = 0, dt = 0, hands = null } = {}) {
      if (what !== this.what) { this.old = Object.fromEntries(Object.keys(this.p).map((n) => [n, [this.p[n].clone(), this.q[n].clone()]])); this.what = what; this.mix = 0; }
      const A = this.bind.footL, H0 = this.bind.hips.y, breath = sin(t * 1.7);
      let sway = { x: breath * 0.01, z: sin(t * 0.6) * 0.012 };
      if (what === 'walk') {
        // up to about 2.4 m/s one foot is always down; faster, both leave the ground for a moment
        const run = soft((speed - 1.6) / 1.6), stride = 0.3 + min(speed, 6) * 0.095, w = (gone / (stride * 2)) * PI * 2, down = 0.56 - run * 0.2;
        this.p.hips.set(sin(w) * 0.028 * (1 - run), H0 - 0.03 - run * 0.03 + abs(run > 0.5 ? sin(w + 0.6) : cos(w)) * (0.02 + run * 0.055), 0);
        this.q.hips.copy(E(0.05 + run * 0.12, -cos(w) * (0.13 + run * 0.07), -sin(w) * 0.045 + lean));
        this.child('chest', 'hips', E(0.04 + run * 0.08, cos(w) * (0.2 + run * 0.14), sin(w) * 0.06)); this.child('head', 'chest', E(-0.05 - run * 0.16 + nod, -cos(w) * 0.07 + look, -sin(w) * 0.03));
        for (const [n, s, f] of [['L', 1, w], ['R', -1, w + PI]]) {
          const u = (((f / (PI * 2)) % 1) + 1) % 1, up = u > down, k = up ? (u - down) / (1 - down) : u / down, half = stride * down;
          const z = up ? -half + 2 * half * soft(k) : half - 2 * half * k, y = up ? sin(k * PI) * (0.075 + run * 0.13) : 0;
          this.foot(n, V(A.x * (0.93 - run * 0.1) * s, A.y + y, z), up ? sin(k * PI) * (0.35 + run * 0.5) - k * 0.15 : 0);
        }
        const sw = cos(w) * (0.13 + run * 0.13);
        for (const [n, s] of [['L', 1], ['R', -1]]) this.hand(n, this.at('chest', V(s * (0.585 - run * 0.08), 0.52 + run * 0.13 + max(0, -sw * s) * run * 0.5, 0.06 + run * 0.12)).add(V(0, 0, -sw * s)), V(s * 0.9, 0.1, -0.7), s * 0.55);
        sway = { x: 0.06 + sin(w * 2) * (0.05 + run * 0.12), z: sin(w) * 0.09 };
      } else if (what === 'rise' || what === 'fall') {
        const f = what === 'fall' ? 1 : 0, wob = sin(t * 9) * 0.05 * f;
        this.p.hips.set(0, H0, 0); this.q.hips.copy(E(0.1 - f * 0.05, 0, wob * 0.5 + lean)); this.child('chest', 'hips', E(0.12 + f * 0.06, 0, wob)); this.child('head', 'chest', E(-0.12 + f * 0.3 + nod, look, 0));
        this.foot('L', V(A.x * 1.1, A.y + 0.17 - f * 0.05, 0.13), 0.35); this.foot('R', V(-A.x * 1.15, A.y + 0.05, -0.12 - f * 0.05), 0.6);
        for (const s of [1, -1]) this.hand(s > 0 ? 'L' : 'R', this.at('chest', V(s * (0.6 + f * 0.04), 0.78 + f * 0.22 + sin(t * 11 + s) * 0.04 * f, 0.12)), V(s * 0.9, -0.2, -0.7), s * 0.5);
        sway = { x: -0.5 * f - 0.1, z: wob };
      } else if (what === 'climb') {
        const w = (climb / 0.8) * PI * 2;
        this.p.hips.set(sin(w) * 0.03, H0, -0.1); this.q.hips.copy(E(0.0, sin(w) * 0.06, 0)); this.child('chest', 'hips', E(0.06, -sin(w) * 0.1, sin(w) * 0.04)); this.child('head', 'chest', E(-0.22 + nod, look, 0));
        for (const [n, s, f] of [['L', 1, w], ['R', -1, w + PI]]) { const k = cos(f); this.foot(n, V(A.x * 0.72 * s, A.y + 0.12 + k * 0.11, 0.17), 0.1); this.hand(n, V(s * 0.24, 1.18 - k * 0.12, 0.3), V(s * 0.9, -0.5, -0.4), s * 0.4); }
      } else if (what === 'hang') {
        const w = sin(t * 2.1) * 0.12;
        this.p.hips.set(0, H0, 0); this.q.hips.copy(E(0.12 + w * 0.4, 0, w)); this.child('chest', 'hips', E(-0.05, 0, -w * 0.4)); this.child('head', 'chest', E(-0.35 + nod, look, 0));
        this.foot('L', V(A.x * 0.9, A.y + 0.06 + w * 0.2, 0.1 + w), 0.5); this.foot('R', V(-A.x * 0.9, A.y + 0.02 - w * 0.2, -0.05 - w), 0.6);
        this.hand('R', V(-0.1, 1.5, 0.16), V(-0.9, 0.0, -0.3), -0.4); this.hand('L', this.at('chest', V(0.56, 0.62, 0.12)), V(0.9, 0.1, -0.7), 0.5); sway = { x: -0.15, z: -w };
      } else {
        const S = 1, work = what === 'work', wave = what === 'wave', sit = what === 'sit' || what === 'drive';
        const u = (t / 1.3) % 1, hit = work ? (u < 0.55 ? soft(u / 0.55) : 1 - soft((u - 0.55) / 0.16)) : 0;
        this.p.hips.set(sin(t * 0.6) * 0.006, H0 - 0.012 + breath * 0.0025 - (sit ? 0.2 : 0), sit ? -0.02 : 0); this.q.hips.copy(E(0.02, 0, sin(t * 0.6) * 0.008));
        this.child('chest', 'hips', E(0.045 + breath * 0.008 + (work ? 0.16 - hit * 0.2 : 0), sin(t * 0.37) * 0.025 - hit * 0.3, 0)); this.child('head', 'chest', E(-breath * 0.005 + sin(t * 0.43) * 0.02 + (work ? 0.1 : 0) + nod, sin(t * 0.31) * 0.14 + sin(t * 0.83) * 0.04 + look, 0));
        if (sit) { this.foot('L', V(A.x * 1.1, A.y, 0.34), 0); this.foot('R', V(-A.x * 1.1, A.y, 0.36), 0); } else { this.foot('L', V(A.x * 1.04, A.y, 0.02), 0); this.foot('R', V(-A.x * 1.04, A.y, -0.02), 0); }
        this.hand('L', this.at('chest', V(0.575, 0.485 + breath * 0.003, 0.085)), V(0.9, 0.1, -0.6), 0.6);
        if (hands) { this.hand('L', V(...hands[0]), V(0.9, -0.5, -0.4), 0.9); this.hand('R', V(...hands[1]), V(-0.9, -0.5, -0.4), -0.9); }
        else if (work) this.hand('R', this.at('chest', V(-0.36, 0.55 + hit * 0.55, 0.42 - hit * 0.12)), V(-0.9, 0.1, -0.6), -0.4);
        else if (wave) this.hand('R', this.at('chest', V(-0.52 + sin(t * 9) * 0.09, 1.28, 0.18)), V(-0.9, -0.4, -0.2), -0.4);
        else this.hand('R', this.at('chest', V(-0.575, 0.485 + breath * 0.003, 0.085)), V(-0.9, 0.1, -0.6), -0.6);
      }
      const k = dt ? 1 - Math.exp(-dt * 7) : 1;
      this.lag.x += (sway.x - this.lag.x) * k; this.lag.z += (sway.z - this.lag.z) * k;
      this.child('beardA', 'head', E(-this.lag.x, 0, this.lag.z)); this.child('beardB', 'beardA', E(-this.lag.x * 1.3, 0, this.lag.z * 1.4));
      // from one movement into the next within a sixth of a second
      this.mix = dt ? min(1, this.mix + dt * 6) : 1; const f = soft(this.mix);
      this.names.forEach((n, i) => {
        const b = this.bind[n]; let p = this.p[n], q = this.q[n];
        if (f < 1 && this.old) { p = this.old[n][0].clone().lerp(p, f); q = this.old[n][1].clone().slerp(q, f); }
        this.mat.compose(p.clone().sub(b.clone().applyQuaternion(q)), q, ONE); this.m.set(this.mat.elements, i * 16);
      });
      return this;
    }
    get() { return 0; }
  }
  H.dwarfOf = (model) => new Body(model);
})();
