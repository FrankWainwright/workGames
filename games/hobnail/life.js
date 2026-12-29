// Hobnail: everything that moves by itself. No page code, so it also runs in Node (after joints.js, land.js and the models).
//
//   const life = Hobnail.makeLife(HobnailModels);
//   life.step(dt);                       everybody goes on for dt seconds
//   for (const a of life.all) ...        a.id, a.name, a.model, a.rig (posed), a.m (where it is: 16 numbers), a.x, a.y, a.z, a.yaw
//   life.events                          what happened in this step: { kind: 'step', at, size, who } for a foot that came down
//
// Who does what is in WHO, at the end of this file. A foot that is down never moves (tested): the body goes along its path, and
// the legs reach for where the feet are. How a machine sits in the world: a.world(p) and a.local(p) go from its own metres to
// the world's and back; a.world(p, bone) for a point that hangs on a bone.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, PI, min, max, abs, hypot, floor, atan2 } = Math;
  const { point, back, clamp, RAD } = H.math, TAU = PI * 2, wrap = (a) => atan2(sin(a), cos(a)), soft = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

  /** A smooth closed way through some knots: at(u) gives x, z and yaw at u metres along it. */
  function loopOf(knots) {
    const P = [], n = knots.length, S = 48; let L = 0;
    for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) {
      const [a, b, c, d] = [knots[(i + n - 1) % n], knots[i], knots[(i + 1) % n], knots[(i + 2) % n]], t = k / S, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      P.push([q(0), q(1), 0, 0]);
    }
    const N = P.length; for (let i = 0; i < N; i++) { const a = P[i], b = P[(i + 1) % N], z = P[(i + N - 1) % N]; a[2] = L; a[3] = atan2(b[0] - z[0], b[1] - z[1]); L += hypot(b[0] - a[0], b[1] - a[1]); }
    return { L, at(u) { u = ((u % L) + L) % L; let lo = 0, hi = N - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m][2] <= u) lo = m; else hi = m - 1; } const a = P[lo], b = P[(lo + 1) % N], k = (u - a[2]) / ((lo + 1 < N ? b[2] : L) - a[2]); return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw: a[3] + wrap(b[3] - a[3]) * k }; } };
  }
  const ring = (x, z, rx, rz = rx, way = 1, wob = 0) => loopOf(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU * way, r = 1 + wob * sin(i * 2.4); return [x + sin(a) * rx * r, z + cos(a) * rz * r]; }));
  const rutLoop = () => ({ L: H.Land.RUT, at: H.Land.rut });

  class Actor {
    constructor(model, o) {
      Object.assign(this, { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, u: 0, speed: 0 }, o); this.model = model; this.rig = H.rigOf(model); this.tall = model.tall; this.id = model.id; this.name = o.name || model.title;
      this.m = H.math.one(); this.inv = H.math.one(); this.t = o.t || 0; this.R = max(...model.box[1].map((v, i) => max(abs(v), abs(model.box[0][i]))));
      for (const [k, v] of Object.entries({ ...model.stance, ...o.stance })) this.rig.set(k, v);
      if (this.path) this.put(this.path.at(this.u));
      if (o.at) { [this.x, this.z] = o.at; }
      this.y = this.high ? this.level(this.x, this.z) : H.Land.at(this.x, this.z);
      if (this.gait) this.stand(); this.go(0, []); this.place();
    }
    /** To another place on its path, all at once. Only while nobody is looking. */
    begin(u) { this.u = u; this.put(this.path.at(u)); this.y = this.high ? this.level(this.x, this.z) : H.Land.at(this.x, this.z); if (this.gait) this.stand(); this.go(0, []); this.place(); }
    put(p) { this.x = p.x; this.z = p.z; this.yaw = p.yaw; }
    /** Works out the matrix: first the roll, then the pitch, then the yaw. */
    place() {
      const m = this.m, a = cos(this.yaw), b = sin(this.yaw), c = cos(this.pitch), d = sin(this.pitch), e = cos(this.roll), f = sin(this.roll);
      m[0] = a * e + b * d * f; m[1] = c * f; m[2] = -b * e + a * d * f; m[4] = -a * f + b * d * e; m[5] = c * e; m[6] = b * f + a * d * e; m[8] = b * c; m[9] = -d; m[10] = a * c; m[12] = this.x; m[13] = this.y; m[14] = this.z;
      back(m, this.inv);
    }
    world(p, bone) { return point(this.m, bone === undefined ? p : this.rig.at(bone, p)); }
    local(p) { return point(this.inv, p); }
    step(dt, events) { if (this.free) return; this.t += dt; if (this.path) this.u += this.speed * dt; this.go(dt, events); this.rig.pose(); if (this.do) this.do(this, this.t, dt); this.rig.pose(); }
    go(dt, events) {
      if (this.gait) this.walk(dt, events); else if (this.rope) this.hang(dt); else if (this.high) this.fly(dt); else if (this.wheel) this.wheels(dt); else if (this.path) this.crawl(dt); else { if (this.lie) this.sit(1); this.place(); }
    }

    // ------------------------------------------------------------ on legs
    /** gait: { T: seconds for a step of every leg, down: share of it that a foot stands, lift: metres, drop: how far it crouches, wide: how far out the feet are, shift: metres forward } */
    home(k, p) { // where foot k wants to be when the body is at p
      const l = this.rig.legs[k], g = this.gait, w = g.wide || 1, x = l.pivot[0] + (l.ankle[0] - l.pivot[0]) * w + (g.out || 0) * Math.sign(l.ankle[0]), z = l.pivot[2] + (l.ankle[2] - l.pivot[2]) * w + (g.shift || 0), a = cos(p.yaw), b = sin(p.yaw);
      return [p.x + x * a + z * b, p.z - x * b + z * a];
    }
    sole(x, z) { const r = this.gait.foot || 0, L = H.Land; if (!r) return L.at(x, z); let s = 0, t = -1e9; for (let i = 0; i < 6; i++) { const h = L.at(x + cos(i * 1.047) * r, z + sin(i * 1.047) * r); s += h; if (h > t) t = h; } return (s / 6) * 0.5 + t * 0.5; }
    order(k) { const n = this.rig.legs.length; return (this.gait.order || [0, 0.5, 0.75, 0.25])[k] ?? k / n; }
    stand() {
      const g = this.gait, here = this.path ? this.path.at(this.u) : this;
      this.feet = this.rig.legs.map((l, k) => { const q = (((this.t / g.T + this.order(k)) % 1) + 1) % 1, travel = this.speed * g.T, p = this.path ? this.path.at(this.u + travel * (g.down / 2 - min(q, g.down))) : here, [x, z] = this.home(k, p); return { x, y: this.sole(x, z), z, yaw: p.yaw, up: false, from: null, to: null }; });
      this.base = this.under();
    }
    under() { let s = 0; for (const f of this.feet) s += f.y; return s / this.feet.length; }
    walk(dt, events) {
      const g = this.gait, still = g.still; if (this.path) this.put(this.path.at(this.u));
      let sway = 0, sum = 0, tip = 0;
      this.feet.forEach((f, k) => {
        const q = (((this.t / g.T + this.order(k)) % 1) + 1) % 1, l = this.rig.legs[k];
        if (still) { sum += f.y; return; }
        if (q >= g.down) {
          if (!f.up) { // off the ground: where it will come down is known already, because the way is
            const next = this.path.at(this.u + this.speed * g.T * (1 - q + g.down / 2)), [x, z] = this.home(k, next);
            f.up = true; f.from = [f.x, f.y, f.z, f.yaw]; f.to = [x, this.sole(x, z), z, next.yaw];
          }
          const s = (q - g.down) / (1 - g.down), e = soft((s - 0.08) / 0.84), hop = sin(PI * clamp(s * 1.02, 0, 1)) ** 0.8, a = f.from, b = f.to;
          f.x = a[0] + (b[0] - a[0]) * e; f.z = a[2] + (b[2] - a[2]) * e; f.y = a[1] + (b[1] - a[1]) * e + g.lift * hop; f.yaw = a[3] + wrap(b[3] - a[3]) * e;
          sway += -Math.sign(l.ankle[0]) * hop; tip += -Math.sign(l.ankle[2]) * hop; sum += f.low = a[1] + (b[1] - a[1]) * e;
        } else {
          if (f.up) { f.up = false; [f.x, f.y, f.z, f.yaw] = f.to; if (events) events.push({ kind: 'step', at: [f.x, f.y, f.z], size: this.tall, who: this, foot: k }); }
          sum += f.low = f.y;
        }
      });
      // the body goes with the ground under its feet, sinks a little into every step and leans away from the leg that is up
      const n = this.feet.length, base = sum / n, late = 1 - Math.exp((-dt * 5) / g.T); this.base += (base - this.base) * late;
      let sx = 0, sz = 0, nx = 0, nz = 0; this.feet.forEach((f, k) => { const l = this.rig.legs[k], y = (f.low ?? f.y) - base; sx += l.ankle[0] * y; nx += l.ankle[0] ** 2; sz += (l.ankle[2] - (this.rig.mid ??= this.rig.legs.reduce((a, q) => a + q.ankle[2], 0) / n)) * y; nz += (l.ankle[2] - this.rig.mid) ** 2; }); this.hill = this.hill || [0, 0]; this.hill[0] += (atan2(sz, nz || 1) * 0.85 - this.hill[0]) * late; this.hill[1] += (atan2(sx, nx || 1) * 0.85 - this.hill[1]) * late; // it leans with the slope it stands on
      this.lean = (this.lean || 0) + (sway - (this.lean || 0)) * late; this.nod = (this.nod || 0) + (tip - (this.nod || 0)) * late;
      this.y = this.base - (g.drop || 0) - (g.bob || 0) * (0.5 + 0.5 * cos(this.t / g.T * TAU * n)); this.roll = -this.lean * (g.lean ?? 0.014) + this.hill[1]; this.pitch = this.nod * (g.lean ?? 0.014) * 0.7 - this.hill[0];
      this.place();
      const F = this.rig.flat || (this.rig.flat = H.math.one()), c = cos(this.yaw), s = sin(this.yaw), I = this.inv; // the machine's lean, undone
      for (let i = 0; i < 3; i++) { F[i] = I[i] * c + I[8 + i] * -s; F[4 + i] = I[4 + i]; F[8 + i] = I[i] * s + I[8 + i] * c; }
      this.short = 0;
      this.feet.forEach((f, k) => { const l = this.rig.legs[k], q = this.local([f.x, f.y + l.sole, f.z]); q[1] -= l.sole; this.short = max(this.short, this.rig.plant(k, q, wrap(f.yaw - this.yaw))); });
    }

    // ------------------------------------------------------------ on tracks, or standing: it lies as the ground does
    sit(k) {
      const L = H.Land, [w, l] = this.lie, a = cos(this.yaw), b = sin(this.yaw), h = (x, z) => L.at(this.x + x * a + z * b, this.z - x * b + z * a), fl = h(w, l), fr = h(-w, l), bl = h(w, -l), br = h(-w, -l);
      const y = (fl + fr + bl + br) / 4, pitch = -atan2((fl + fr - bl - br) / 2, 2 * l), roll = atan2((fl + bl - fr - br) / 2, 2 * w); this.y += (y - this.y) * k; this.pitch += (pitch - this.pitch) * k; this.roll += (roll - this.roll) * k;
    }
    crawl(dt) {
      this.put(this.path.at(this.u)); this.sit(dt ? 1 - Math.exp(-dt * max(0.3, (this.speed / this.lie[1]) * 4)) : 1); this.place();
      for (const b of this.model.belts || []) this.rig.set(b.bone, this.u);
    }
    // ------------------------------------------------------------ one great wheel
    wheels(dt) {
      this.put(this.path.at(this.u)); const L = H.Land, a = cos(this.yaw), b = sin(this.yaw); let y = -1e9; for (const x of [-40, 0, 40]) y = max(y, L.at(this.x + x * a, this.z - x * b)); y -= 2;
      this.y += (y - this.y) * (dt ? 1 - Math.exp(-dt * 0.5) : 1); this.place();
      const w = (((this.u / (TAU * this.wheel)) % 1) + 1) % 1; this.rig.set('wheel', w); for (let i = 1; i <= 14; i++) this.rig.set('house ' + i, -w * 360 + sin(this.t * 0.7 + i * 1.7) * 3.5);
    }
    // ------------------------------------------------------------ on a cable: the middle car goes along it, the other two bend after it
    hang(dt) {
      const p = this.path.at(this.u), e = 1 - Math.exp(-dt * 0.8); this.put(p); this.y = p.y; this.pitch = p.pitch; const next = this.path.at(this.u + 12), swing = clamp(wrap(next.yaw - p.yaw) * 0.25, -0.05, 0.05); this.roll += (swing + sin(this.t * 0.9) * 0.008 - this.roll) * (dt ? e : 1); this.place();
      for (const [car, s] of [['fore', 1], ['aft', -1]]) { const j = this.model.move[car + ' car'].at, half = abs(j[2]), c = this.path.at(this.u + s * half * 2), q = this.local([c.x, c.y, c.z]), x = q[0], y = q[1], z = (q[2] - j[2]) * s; this.rig.set(car + ' lift', (-atan2(y, z) * s) / RAD); this.rig.set(car + ' car', (atan2(x, hypot(y, z)) * s) / RAD); }
      for (let i = 1; i <= 12; i++) this.rig.set('wheel ' + i, (this.u / (TAU * 1.24) + i * 0.13) % 1);
    }
    // ------------------------------------------------------------ in the air
    level(x, z) { const L = H.Land; let t = -1e9; for (let i = 0; i < 9; i++) t = max(t, L.at(x + ((i % 3) - 1) * 260, z + (floor(i / 3) - 1) * 260)); return max(0, t) + this.high; }
    fly(dt) {
      if (this.path) { const was = this.yaw; this.put(this.path.at(this.u)); const next = this.path.at(this.u + max(60, this.speed * 5)), bend = wrap(next.yaw - this.yaw); this.roll += (clamp(-bend * 1.4, -0.3, 0.3) - this.roll) * (1 - Math.exp(-dt * 0.4)); if (was) this.bend = bend; }
      const want = this.path ? this.level(this.path.at(this.u + this.speed * 14).x, this.path.at(this.u + this.speed * 14).z) : this.level(this.x, this.z), k = 1 - Math.exp(-dt * 0.09), v = (want - this.y) * k; this.y += dt ? v : want - this.y;
      this.pitch += ((dt ? clamp(-v / dt / max(this.speed, 8), -0.16, 0.16) : 0) - this.pitch) * (1 - Math.exp(-dt * 0.5)); this.place();
    }
  }

  // ------------------------------------------------------------------ what each kind does with its hands
  const wave = (t, T, a, b, o = 0) => a + (b - a) * (0.5 - 0.5 * cos(((t / T + o) % 1) * TAU)), set = (r, o) => { for (const k in o) r.set(k, o[k]); };
  /** Goes from a to b, waits, and comes back: a lift. */
  const shuttle = (t, T, a, b, wait = 0.16, o = 0) => { const q = (((t / T + o) % 1) + 1) % 1, k = q < 0.5 ? soft((q - wait / 2) / (0.5 - wait)) : 1 - soft((q - 0.5 - wait / 2) / (0.5 - wait)); return a + (b - a) * k; };
  const DO = {
    cloudwader(a, t) { set(a.rig, { 'wing left': wave(t, 31, -3, 8), 'wing right': -wave(t, 31, -3, 8, 0.07), tail: wave(t, 47, -14, 14), mill: t * 0.03, 'lift 1': shuttle(t, 150, -250, 280), 'lift 2': shuttle(t, 150, -250, 280, 0.16, 0.3), 'lift 3': shuttle(t, 150, -250, 280, 0.16, 0.55), 'lift 4': shuttle(t, 150, -250, 280, 0.16, 0.8) }); },
    lamplighter(a, t) { const o = a.o || 0; set(a.rig, { 'neck turn': wave(t, 41, -40, 44, o), 'neck low': wave(t, 29, -4, 10, o), 'neck high': wave(t, 23, -8, 8, o), 'lamp turn': wave(t, 17, -30, 30, o), 'lamp tilt': wave(t, 26, 30, 50, o), tail: wave(t, 19, -10, 10) }); },
    halfmoon(a, t) { set(a.rig, { radar: t * 0.12, beam: t * 0.07, drill: wave(t, 60, -9, 30), 'drill turn': t * 0.4, lift: shuttle(t, 70, 0, 50.6), 'fore crane': 40 + wave(t, 80, -50, 50), 'fore crane jib': wave(t, 37, -5, 30), 'fore crane hook': wave(t, 53, -8, 12), 'aft crane': -70 + wave(t, 95, -40, 40), 'aft crane jib': wave(t, 41, 0, 35) }); },
    basker(a, t) { set(a.rig, { 'drum 1': t * 0.09, 'drum 2': -t * 0.12, radar: t * 0.1, 'fin left': wave(t, 21, -8, 16), 'fin right': wave(t, 21, -8, 16, 0.5), tail: wave(t, 26, -16, 16), crane: 150 + wave(t, 90, -60, 60), 'crane jib': wave(t, 35, -5, 30), 'crane hook': wave(t, 49, -6, 14) }); },
    graveyard(a, t) { set(a.rig, { town: wave(t, 170, -26, 26), boom: wave(t, 74, -4, 12), 'bucket wheel': t * 0.045, chute: wave(t, 90, -8, 12), 'roof crane': 60 + wave(t, 100, -70, 70), 'roof crane jib': wave(t, 43, -10, 35) }); },
    longshanks(a, t) { const s = clamp(-(a.bend || 0) * 60, -18, 18); set(a.rig, { 'engine front left': 14 + wave(t, 9, -2, 2), 'engine front right': -14, 'engine back left': 12, 'engine back right': -12, 'engine front left lean': 10 + s, 'engine front right lean': 10 - s, 'engine back left lean': 10 + s, 'engine back right lean': 10 - s, 'engine front left fan': t * 1.7, 'engine front right fan': -t * 1.7, 'engine back left fan': -t * 1.6, 'engine back right fan': t * 1.6, 'rudder left': s, 'rudder right': s, radar: t * 0.15, crane: 150 }); },
    plumbline(a, t) { a.roll = wave(t, 19, -0.03, 0.03); a.pitch = wave(t, 23, -0.025, 0.025); a.place(); set(a.rig, { radar: t * 0.1, hose: wave(t, 80, 6, 34), 'thruster 1': wave(t, 11, -20, 20), 'thruster 2': wave(t, 13, -20, 20), 'thruster 3': wave(t, 12, -20, 20) }); },
    millstone() {},
    mudlark(a, t) { set(a.rig, { slew: wave(t, 23, 0, 0.09), boom: wave(t, 11, -8, 24), stick: wave(t, 13, -20, 20), beak: wave(t, 7, -20, 30) }); },
    skillet(a, t) { const o = a.o || 0; set(a.rig, { 'pan tilt': wave(t, 7, -12, 14, o), 'pan roll': wave(t, 9, -9, 9, o), neck: wave(t, 5, -30, 30, o), eye: wave(t, 3.7, -34, 34, o), proboscis: max(0, sin(t * 0.7 + o * 9)) * 0.4, bit: t * 2 }); },
    fiddler(a, t) { const o = a.o || 0; set(a.rig, { 'stalk left': wave(t, 6, -12, 12, o), 'stalk right': wave(t, 7, -12, 12, o), 'eye left': wave(t, 4, -50, 50, o), 'eye right': wave(t, 4.6, -50, 50, o), 'great shoulder': wave(t, 9, -26, 14, o), 'great arm': wave(t, 8, -18, 14, o), 'great elbow': wave(t, 7, -10, 40, o), 'great jaw': wave(t, 3, 0, 36, o), 'small shoulder': wave(t, 5, -20, 20, o), 'small elbow': wave(t, 4, -20, 20, o) }); },
  };

  /** Who lives here. at or path says where; o keeps two of a kind from doing the same thing at the same time. */
  const WHO = () => [
    { is: 'cloudwader', path: ring(-1170, -1800, 1060, 1180, 1), u: 470, speed: 6.4, gait: { T: 26, down: 0.74, lift: 62, drop: 8, bob: 4, foot: 40, shift: 12, order: [0, 0.5, 0.75, 0.25] } },
    { is: 'basker', path: ring(-4250, -1080, 1300, 330, -1), u: 2600, speed: 2.2, lie: [30, 78], about: 'eats snow and rock, leaves gravel' },
    { is: 'graveyard', path: ring(-1170, -1900, 300, 260, 1), u: 300, speed: 0.7, lie: [26, 56] },
    { is: 'millstone', path: rutLoop(), u: 1200, speed: 11, wheel: 210.5 },
    { is: 'lamplighter', path: ring(2500, -2700, 560, 480, 1), u: 100, speed: 3.6, o: 0, t: 3, gait: { T: 20, down: 0.74, lift: 15, drop: 3, bob: 1.4, foot: 8, shift: 14 } },
    { is: 'lamplighter', path: ring(4100, -2300, 520, 560, -1), u: 1700, speed: 3.6, o: 0.37, t: 11, gait: { T: 20, down: 0.74, lift: 15, drop: 3, bob: 1.4, foot: 8, shift: 14 } },
    { is: 'lamplighter', path: ring(3500, -4500, 600, 520, 1), u: 2300, speed: 3.6, o: 0.71, t: 17, gait: { T: 20, down: 0.74, lift: 15, drop: 3, bob: 1.4, foot: 8, shift: 14 } },
    { is: 'halfmoon', path: ring(1250, -1500, 330, 300, 1), u: 0, speed: 1.5, gait: { T: 15, down: 0.72, lift: 5, drop: 5, bob: 0.6, foot: 5, wide: 1, out: 10, order: [0, 0.5, 0.66, 0.16, 0.33, 0.83] } },
    { is: 'halfmoon', path: ring(1500, -3700, 380, 520, -1), u: 900, speed: 1.5, t: 7, gait: { T: 15, down: 0.72, lift: 5, drop: 5, bob: 0.6, foot: 5, wide: 1, out: 10, order: [0, 0.5, 0.66, 0.16, 0.33, 0.83] } },
    { is: 'longshanks', path: ring(100, 0, 3300, 3100, 1, 0.05), u: 0, speed: 24, high: 190 },
    { is: 'longshanks', path: ring(100, 0, 3300, 3100, 1, 0.05), u: 6600, speed: 24, high: 230 },
    { is: 'longshanks', path: ring(100, 0, 3300, 3100, 1, 0.05), u: 13300, speed: 24, high: 170 },
    { is: 'plumbline', path: ring(3000, -1100, 420, 300, 1), u: 0, speed: 1.6, high: 128 },
    { is: 'plumbline', path: ring(-2300, 2900, 500, 420, -1), u: 0, speed: 1.8, high: 330, t: 9 },
    { is: 'ropewalk', path: H.rope(), rope: true, u: 1500, speed: 4.2 },
    { is: 'ropewalk', path: H.rope(), rope: true, u: 3880, speed: 4.2, t: 8 },
    { is: 'mudlark', path: ring(-260, -520, 60, 34, 1), u: 0, speed: 0.55, gait: { T: 4.4, down: 0.72, lift: 0.5, drop: 0.1, bob: 0.06, lean: 0.02 } },
    { is: 'mudlark', path: ring(420, 420, 70, 40, -1), u: 40, speed: 0.55, t: 2, gait: { T: 4.4, down: 0.72, lift: 0.5, drop: 0.1, bob: 0.06, lean: 0.02 } },
    { is: 'mudlark', path: ring(88, 46, 20, 30, 1), u: 60, speed: 0.55, t: 5, gait: { T: 4.4, down: 0.72, lift: 0.5, drop: 0.1, bob: 0.06, lean: 0.02 } },
    { is: 'skillet', path: ring(-88, -8, 20, 30, -1), u: 10, speed: 0.42, o: 0.7, t: 2, gait: { T: 2.6, down: 0.7, lift: 0.3, drop: 0.1, bob: 0.03, order: [0, 0.33, 0.66], lean: 0.02 } },
    { is: 'skillet', path: ring(-60, -455, 34, 12, 1), u: 0, speed: 0.42, o: 0, gait: { T: 2.6, down: 0.7, lift: 0.3, drop: 0.1, bob: 0.03, order: [0, 0.33, 0.66], lean: 0.02 } },
    { is: 'skillet', path: ring(40, -470, 26, 14, -1), u: 20, speed: 0.42, o: 0.4, t: 1, gait: { T: 2.6, down: 0.7, lift: 0.3, drop: 0.1, bob: 0.03, order: [0, 0.33, 0.66], lean: 0.02 } },
    { is: 'fiddler', path: ring(-120, -500, 44, 20, -1), u: 0, speed: 0.7, o: 0, lie: [1.4, 1.5] },
    { is: 'fiddler', path: ring(1510, 1660, 60, 36, 1), u: 0, speed: 0.7, o: 0.3, lie: [1.4, 1.5] },
    { is: 'burrow', at: [22, -486], yaw: 2.2, lie: [0.9, 2.2], parked: true },
  ];

  H.makeLife = (models, who = WHO()) => {
    const all = [], life = { all, events: [], t: 0, step(dt) { life.t += dt; life.events.length = 0; for (const a of all) a.step(dt, life.events); return life.events; }, find: (id) => all.find((a) => a.id === id) };
    const n = {}; for (const w of who) { const M = models[w.is]; if (!M) continue; n[w.is] = (n[w.is] || 0) + 1; const a = new Actor(M, { do: DO[w.is], ...w, stance: w.parked ? M.parked : w.stance }); a.rig.pose(); a.key = w.is + (n[w.is] > 1 ? ' ' + n[w.is] : ''); all.push(a); }
    return life;
  };
  Object.assign(H, { loopOf, ring, Actor, WHO });
})();
