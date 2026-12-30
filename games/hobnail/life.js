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

  /** A closed way along points that lie close together, [x, z] or [x, z, y]: at(u) gives x, z and yaw (and y) at u metres along it. */
  function wayOf(points) {
    const P = points.map((p) => [p[0], p[1], 0, 0, p[2]]), N = P.length, high = points[0].length > 2; let L = 0;
    for (let i = 0; i < N; i++) { const a = P[i], b = P[(i + 1) % N], z = P[(i + N - 1) % N]; a[2] = L; a[3] = atan2(b[0] - z[0], b[1] - z[1]); L += hypot(b[0] - a[0], b[1] - a[1]); }
    return { L, high, at(u) { u = ((u % L) + L) % L; let lo = 0, hi = N - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m][2] <= u) lo = m; else hi = m - 1; } const a = P[lo], b = P[(lo + 1) % N], k = (u - a[2]) / ((lo + 1 < N ? b[2] : L) - a[2] || 1); const o = { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw: a[3] + wrap(b[3] - a[3]) * k }; if (high) o.y = a[4] + (b[4] - a[4]) * k; return o; },
      /** How far along the way is the point nearest to a place? */
      near(x, z) { let d = 1e18, u = 0; for (const p of P) { const l = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (l < d) { d = l; u = p[2]; } } return u; } };
  }
  /** A smooth closed way through some knots, [x, z] or [x, z, y]. */
  function loopOf(knots) {
    const P = [], n = knots.length, S = 48, dims = knots[0].length;
    for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) {
      const [a, b, c, d] = [knots[(i + n - 1) % n], knots[i], knots[(i + 1) % n], knots[(i + 2) % n]], t = k / S, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      P.push(dims > 2 ? [q(0), q(1), clamp(q(2), min(b[2], c[2]), max(b[2], c[2]))] : [q(0), q(1)]);
    }
    return wayOf(P);
  }
  const ring = (x, z, rx, rz = rx, way = 1, wob = 0) => loopOf(H.PLACES.oval(x, z, rx, rz, way, wob)), trod = (id) => loopOf(H.PLACES.trods[id].knots);
  /** There and back along a road, from a to b metres of it, on the left, with a turn of radius r at either end. */
  function lane(id, a, b, side = 2.9, r = 11) {
    const w = H.Land.ways.find((q) => q.id === id), P = [], off = (p, s) => [p.x + cos(p.yaw) * s, p.z - sin(p.yaw) * s]; if (b === undefined || b > w.L) b = w.L; const n = Math.ceil((b - a) / 6), end = (p, f) => { const q = p.yaw + (f > 0 ? 0 : PI), c = [p.x + sin(q) * r * 1.5, p.z + cos(q) * r * 1.5]; for (let i = 0; i <= 12; i++) { const g = q + PI / 2 + 0.6 - (i / 12) * (PI + 1.2); P.push([c[0] + sin(g) * r, c[1] + cos(g) * r]); } };
    for (let i = 0; i <= n; i++) P.push(off(w.at(a + ((b - a) * i) / n), side)); end(w.at(b), 1); for (let i = n; i >= 0; i--) P.push(off(w.at(a + ((b - a) * i) / n), -side)); end(w.at(a), -1);
    const out = P.map((p, i) => { let x = 0, z = 0; for (let k = -2; k <= 2; k++) { const q = P[(i + k + P.length) % P.length]; x += q[0] / 5; z += q[1] / 5; } return [x, z]; }), way = wayOf(out); way.ends = [w.at(b), w.at(a)].map((q) => way.near(q.x, q.z)); return way;
  }
  /** The way of something that flies from place to place and comes down at each. places: { at: [x, z], y, yaw: which way it comes in,
   *  one way or the other, wait } or { via: [x, z] } to go round by there; up: how high it cruises, clear: metres over the ground
   *  below, steep: 1 for a boat of 80 m, less for something small. Gives { path, stops }. */
  function hop(places, { up = 70, clear = 70, steep = 1, wait = 24 } = {}) {
    const n = places.length, knots = [], L = H.Land, top = (x, z) => { let t = 0; for (let i = 0; i < 25; i++) t = max(t, L.plain(x + ((i % 5) - 2) * 85, z + (floor(i / 5) - 2) * 85)); return max(up, t + clear); }, P = places.map((p) => p.at || p.via), unit = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const ends = places.map((p, i) => { const q = P[i]; if (p.via) return [q, q]; const u = unit(P[(i + n - 1) % n], q), v = unit(q, P[(i + 1) % n]); let d = [sin(p.yaw), cos(p.yaw)]; if (d[0] * (u[0] + v[0]) + d[1] * (u[1] + v[1]) < 0) d = [-d[0], -d[1]]; p.d = d; const s = 430 * steep; return [[q[0] - d[0] * s, q[1] - d[1] * s], [q[0] + d[0] * s, q[1] + d[1] * s]]; });
    places.forEach((p, i) => {
      const q = P[i], y0 = p.y || 0; if (p.via) knots.push([...q, top(...q)]); else for (const [s, y] of [[-430, null], [-190, 26], [-60, 0], [0, 0], [60, 0], [190, 26], [430, null]]) { const x = q[0] + p.d[0] * s * steep, z = q[1] + p.d[1] * s * steep; knots.push([x, z, y === null ? top(x, z) : y0 + y * (steep < 1 ? 0.7 : 1)]); }
      const a = ends[i][1], b = ends[(i + 1) % n][0], m = Math.round(hypot(b[0] - a[0], b[1] - a[1]) / (steep < 1 ? 260 : 420)) - 1; for (let k = 1; k <= m; k++) { const e = k / (m + 1), x = a[0] + (b[0] - a[0]) * e, z = a[1] + (b[1] - a[1]) * e; knots.push([x, z, top(x, z)]); }
    });
    const path = loopOf(knots); return { path, stops: places.filter((p) => p.at).map((p) => ({ u: path.near(...p.at), wait: p.wait || wait })).sort((a, b) => a.u - b.u) };
  }

  class Actor {
    constructor(model, o) {
      Object.assign(this, { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, u: 0, speed: 0 }, o); this.model = model; this.rig = H.rigOf(model); this.tall = model.tall; this.id = model.id; this.name = o.name || model.title;
      this.m = H.math.one(); this.inv = H.math.one(); this.t = o.t || 0; this.R = max(...model.box[1].map((v, i) => max(abs(v), abs(model.box[0][i]))));
      this.spins = Object.entries(model.move || {}).filter(([k, m]) => m.kind === 'spin' && m.rate && !/wheel|crane/.test(k)).map(([k, m]) => [k, /radar|dish|ear$/.test(k) ? clamp(m.rate, -0.2, 0.2) : m.rate]); // a dish that looks round takes 5 seconds or more
      for (const [k, v] of Object.entries({ ...model.stance, ...o.stance })) this.rig.set(k, v);
      if (this.path) this.put(this.path.at(this.u)); this.pace = this.stops || this.road ? 0 : this.speed;
      if (o.at) { [this.x, this.z] = o.at; }
      this.y = o.y ?? (this.high ? this.level(this.x, this.z) : H.Land.at(this.x, this.z));
      if (this.gait) this.stand(); this.go(0, []); this.place();
    }
    /** To another place on its path, all at once. Only while nobody is looking. */
    begin(u) { this.u = u; this.pace = this.speed; this.wait = 0; this.left = null; this.release(); this.put(this.path.at(u)); this.y = this.high ? this.level(this.x, this.z) : H.Land.at(this.x, this.z); if (this.gait) this.stand(); this.go(0, []); this.place(); }
    put(p) { this.x = p.x; this.z = p.z; this.yaw = p.yaw; }
    /** Works out the matrix: first the roll, then the pitch, then the yaw. */
    place() {
      const m = this.m, a = cos(this.yaw), b = sin(this.yaw), c = cos(this.pitch), d = sin(this.pitch), e = cos(this.roll), f = sin(this.roll);
      m[0] = a * e + b * d * f; m[1] = c * f; m[2] = -b * e + a * d * f; m[4] = -a * f + b * d * e; m[5] = c * e; m[6] = b * f + a * d * e; m[8] = b * c; m[9] = -d; m[10] = a * c; m[12] = this.x; m[13] = this.y; m[14] = this.z;
      back(m, this.inv);
    }
    world(p, bone) { return point(this.m, bone === undefined ? p : this.rig.at(bone, p)); }
    local(p) { return point(this.inv, p); }
    step(dt, events) { if (this.set) { this.ride(dt); return; } if (this.free || (this.still && !this.do && !this.spins.length)) return; this.t += dt; if (this.still) { if (this.do) this.do(this, this.t, dt); else for (const [k, r] of this.spins) this.rig.set(k, (this.t * r) % 1); this.rig.pose(); return; } if (this.path) this.u += (this.stops || this.road ? this.along(dt) : this.speed) * dt; this.go(dt, events); this.rig.pose(); if (this.do) this.do(this, this.t, dt); this.rig.pose(); }
    /** A car of a train goes where the timetable says; its doors and flaps only move when they do. */
    ride(dt) { H.TRAIN.ride(this, dt); if (!this.do) return; const S = this.set, k = S.door + S.flap * 7 + S.load * 49; if (k === this.did) return; this.did = k; this.do(this, this.t, dt); this.rig.pose(); }
    go(dt, events) {
      if (this.set) { this.ride(0); return; }
      const M = this.id === 'mile' ? H.mileGo : H.WORK && H.WORK.MOVE[this.id]; if (M) M(this, dt); else if (this.gait) this.walk(dt, events); else if (this.boat) this.sail(dt); else if (this.rope) this.hang(dt); else if (this.high) this.fly(dt); else if (this.wheel) this.wheels(dt); else if (this.path) this.crawl(dt); else { if (this.lie && !dt) this.sit(1); this.place(); }
    }

    /** How fast it goes now: slower into a bend, and to a halt where it has something to do. stops: [{ u, wait }] in order. */
    along(dt) {
      if (this.wait > 0) { this.wait -= dt; return (this.pace = 0); } const soft_ = this.brake || 1.2; let most = this.speed;
      for (const s of this.stops || []) { let d = s.u - this.u; d -= Math.floor(d / this.path.L) * this.path.L; if (d < 0.6 && s !== this.left) { this.wait = s.wait; this.left = s; this.stop = s; this.down = this.fresh = true; return (this.pace = 0); } if (s !== this.left || d > 30) most = min(most, Math.sqrt(2 * soft_ * max(0, d - 0.4)) + 0.35); }
      if (this.left) { let d = this.u - this.left.u; d -= Math.floor(d / this.path.L) * this.path.L; if (d > 4 && d < this.path.L - 4) this.left = null; }
      if (this.road) { const a = this.path.at(this.u).yaw; for (const e of [6, 16, 30]) most = min(most, 3 + Math.sqrt((this.road * e) / max(0.02, abs(wrap(this.path.at(this.u + e).yaw - a))))); }
      if (this.train) for (const o of this.train) { if (o === this) continue; const d = o.u - this.u, e = d - Math.floor(d / this.path.L) * this.path.L; if (e < 400) most = min(most, Math.sqrt(2 * soft_ * max(0, e - this.gap))); } // on one cable, or on one road for logs
      if (this.minds) most = min(most, this.clear()); if (this.boat && this.berths) most = min(most, this.berth());
      this.pace += clamp(most - this.pace, -soft_ * 2.2 * dt, soft_ * dt); return this.pace;
    }

    /** One boat at a berth: whoever comes next stays up and waits until the one before is well away. berths: who has which, for all of them. */
    berth() {
      const L = this.path.L, k = this.model.boat.dry ? 0.36 : 1, ahead = (s) => { const d = s.u - this.u; return d - Math.floor(d / L) * L; }; if (this.held && this.down && L - ahead(this.held) > 280 * k && ahead(this.held) > 100) this.release();
      let s = null, d = 1e9; for (const q of this.stops) { const e = ahead(q); if (e < d && q !== this.left) { d = e; s = q; } } if (!s || s === this.held || d > 640 * k) return 1e9;
      const key = (s.key = s.key || `${Math.round(this.path.at(s.u).x / 8)},${Math.round(this.path.at(s.u).z / 8)}`); if (!this.held && !this.berths.has(key)) { this.berths.set(key, this); this.held = s; this.down = false; return 1e9; }
      return Math.sqrt(2 * (this.brake || 1.2) * max(0, d - 470 * k));
    }
    release() { if (this.held && this.berths && this.berths.get(this.held.key) === this) this.berths.delete(this.held.key); this.held = null; this.down = false; }

    /** What is in the way: somebody on the road, whoever drives in front, or, for a boat, the leg of a giant. */
    clear() {
      const s = sin(this.yaw), c = cos(this.yaw), nose = this.model.box[1][2], half = this.model.box[1][0], room = (this.pace * this.pace) / (2 * (this.brake || 1.2)); let most = 1e9;
      for (const o of this.minds()) { if (o.who === this || (this.train && this.train.includes(o.who))) continue; const x = o.x - this.x, z = o.z - this.z, f = x * s + z * c - nose - (o.r || 0), q = abs(x * c - z * s) - half - (o.w ?? o.r ?? 0); if (f < -nose || f > room + 26 || q > (o.r > 6 ? 14 : 0.7)) continue; most = min(most, f < 3 ? 0 : Math.sqrt(2 * (this.brake || 1.2) * (f - 3))); }
      return most;
    }

    // ------------------------------------------------------------ on legs
    /** Where leg k is in its stride, 0 to 1. With gait.stride (metres) that follows from how far it has gone, so it can stop and go on. */
    phase(k) { const g = this.gait, q = (g.stride ? this.u / g.stride : this.t / g.T) + this.order(k); return q - floor(q); }
    /** gait: { T: seconds for a step of every leg, down: share of it that a foot stands, lift: metres, drop: how far it crouches, wide: how far out the feet are, shift: metres forward } */
    home(k, p) { // where foot k wants to be when the body is at p
      const l = this.rig.legs[k], g = this.gait, w = g.wide || 1, x = l.pivot[0] + (l.ankle[0] - l.pivot[0]) * w + (g.out || 0) * Math.sign(l.ankle[0]), z = l.pivot[2] + (l.ankle[2] - l.pivot[2]) * w + (g.shift || 0), a = cos(p.yaw), b = sin(p.yaw);
      return [p.x + x * a + z * b, p.z - x * b + z * a];
    }
    /** A giant that minds the railway never treads on it: the foot comes down a little sooner or later. */
    aside(x, z, yaw) {
      const g = this.gait; if (!g.minds || !H.rail) return [x, z]; const R = H.rail(), r = g.foot + 17; if (R.off(x, z) >= r) return [x, z];
      for (let d = 4; d < 120; d += 4) for (const s of [d, -d]) { const a = x + sin(yaw) * s, b = z + cos(yaw) * s; if (R.off(a, b) >= r) return [a, b]; } return [x, z];
    }
    /** How high a step has to go to clear the line and a train on it; 0 if it does not cross it. */
    across(f) {
      const R = H.rail(), [a, , b] = f.from, [c, , d] = f.to; let over = 0; for (let i = 0; i <= 12; i++) { const x = a + ((c - a) * i) / 12, z = b + ((d - b) * i) / 12; if (R.off(x, z) < this.gait.foot + 16) over = max(over, R.top(x, z) + 23 - min(f.from[1], f.to[1])); } return over && max(over, this.gait.lift);
    }
    sole(x, z) { const r = this.gait.foot || 0, L = H.Land; if (!r) return L.at(x, z); let s = 0, t = -1e9; for (let i = 0; i < 6; i++) { const h = L.at(x + cos(i * 1.047) * r, z + sin(i * 1.047) * r); s += h; if (h > t) t = h; } return (s / 6) * 0.5 + t * 0.5; }
    order(k) { const n = this.rig.legs.length; return (this.gait.order || [0, 0.5, 0.75, 0.25])[k] ?? k / n; }
    stand() {
      const g = this.gait, here = this.path ? this.path.at(this.u) : this;
      this.feet = this.rig.legs.map((l, k) => { const q = this.phase(k), travel = g.stride || this.speed * g.T, p = this.path ? this.path.at(this.u + travel * (g.down / 2 - min(q, g.down))) : here, [x, z] = this.aside(...this.home(k, p), p.yaw); return { x, y: this.sole(x, z), z, yaw: p.yaw, up: false, from: null, to: null }; });
      this.base = this.under();
    }
    under() { let s = 0; for (const f of this.feet) s += f.y; return s / this.feet.length; }
    walk(dt, events) {
      const g = this.gait, still = g.still; if (this.path) this.put(this.path.at(this.u));
      let sway = 0, sum = 0, tip = 0;
      this.feet.forEach((f, k) => {
        const q = this.phase(k), l = this.rig.legs[k];
        if (still) { sum += f.y; return; }
        if (q >= g.down) {
          if (!f.up) { // off the ground: where it will come down is known already, because the way is
            const next = this.path.at(this.u + (g.stride || this.speed * g.T) * (1 - q + g.down / 2)), [x, z] = this.aside(...this.home(k, next), next.yaw);
            f.up = true; f.from = [f.x, f.y, f.z, f.yaw]; f.to = [x, this.sole(x, z), z, next.yaw]; f.over = g.minds ? this.across(f) : 0;
          }
          const s = (q - g.down) / (1 - g.down), e = f.over ? soft((s - 0.2) / 0.6) : soft((s - 0.08) / 0.84), hop = sin(PI * clamp(s * 1.02, 0, 1)) ** (f.over ? 0.45 : 0.8), a = f.from, b = f.to;
          f.x = a[0] + (b[0] - a[0]) * e; f.z = a[2] + (b[2] - a[2]) * e; f.y = a[1] + (b[1] - a[1]) * e + (f.over || g.lift) * hop; f.yaw = a[3] + wrap(b[3] - a[3]) * e;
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
      this.y = this.base - (g.drop || 0) - (g.bob || 0) * (0.5 + 0.5 * cos((g.stride ? this.u / g.stride : this.t / g.T) * TAU * n)); this.roll = -this.lean * (g.lean ?? 0.014) + this.hill[1]; this.pitch = this.nod * (g.lean ?? 0.014) * 0.7 - this.hill[0];
      this.place();
      const F = this.rig.flat || (this.rig.flat = H.math.one()), c = cos(this.yaw), s = sin(this.yaw), I = this.inv; // the machine's lean, undone
      for (let i = 0; i < 3; i++) { F[i] = I[i] * c + I[8 + i] * -s; F[4 + i] = I[4 + i]; F[8 + i] = I[i] * s + I[8 + i] * c; }
      this.short = 0;
      this.feet.forEach((f, k) => { const l = this.rig.legs[k], q = this.local([f.x, f.y + l.sole, f.z]); q[1] -= l.sole; this.short = max(this.short, this.rig.plant(k, q, wrap(f.yaw - this.yaw))); });
    }

    // ------------------------------------------------------------ on tracks, or standing: it lies as the ground does
    sit(k) {
      const L = H.Land, [w, l] = this.lie, a = cos(this.yaw), b = sin(this.yaw), h = (x, z) => L.foot(this.x + x * a + z * b, this.z - x * b + z * a, this.draft || 1e9), fl = h(w, l), fr = h(-w, l), bl = h(w, -l), br = h(-w, -l);
      const y = (fl + fr + bl + br) / 4, pitch = -atan2((fl + fr - bl - br) / 2, 2 * l), roll = atan2((fl + bl - fr - br) / 2, 2 * w); this.y += (y - this.y) * k; this.pitch += (pitch - this.pitch) * k; this.roll += (roll - this.roll) * k;
    }
    crawl(dt) {
      this.put(this.path.at(this.u)); this.sit(dt ? 1 - Math.exp(-dt * max(0.3, (this.speed / this.lie[1]) * 4)) : 1); this.place();
      const round = (r) => (((this.u / (TAU * r)) % 1) + 1) % 1; // forwards: the top of a wheel goes ahead, and the links on the ground stay where they are
      for (const b of this.model.belts || []) { this.rig.set(b.bone, -this.u); for (const [k, r] of b.turn || []) this.rig.set(k, round(r)); }
      for (const w of this.model.wheels || []) this.rig.set(w.bone, round(w.r));
      const T = this.model.trails; if (T) { const y = clamp(wrap(this.path.at(this.u + T.nose).yaw - this.yaw) / RAD * 1.4, -32, 32); for (const j of [].concat(T.steer)) this.rig.set(j, y); if (T.tail) this.rig.set(T.tail, clamp(wrap(this.path.at(this.u - T.back).yaw - this.yaw) / RAD, -60, 60)); }
    }
    // ------------------------------------------------------------ one great wheel
    wheels(dt) {
      this.put(this.path.at(this.u)); const L = H.Land, a = cos(this.yaw), b = sin(this.yaw); let y = -1e9; for (const x of [-40, 0, 40]) y = max(y, L.at(this.x + x * a, this.z - x * b)); y -= 2;
      this.y += (y - this.y) * (dt ? 1 - Math.exp(-dt * 0.5) : 1); this.place();
      const turns = this.u / (TAU * this.wheel), w = ((turns % 1) + 1) % 1; this.rig.set('wheel', w); for (const side of ['left', 'right']) this.rig.set('pinion ' + side, ((((-turns * 69) / 12) % 1) + 1) % 1); // 12 teeth of the motors on 69 of the hub for (let i = 1; i <= 14; i++) this.rig.set('house ' + i, -w * 360 + sin(this.t * 0.7 + i * 1.7) * 3.5);
    }
    // ------------------------------------------------------------ on a cable: the middle car goes along it, the other two bend after it
    hang(dt) {
      const p = this.path.at(this.u), e = 1 - Math.exp(-dt * 0.8); this.put(p); this.y = p.y; this.pitch = p.pitch; const next = this.path.at(this.u + 12), swing = clamp(wrap(next.yaw - p.yaw) * 0.25, -0.05, 0.05); this.roll += (swing + sin(this.t * 0.9) * 0.008 - this.roll) * (dt ? e : 1); this.place();
      for (const [car, s] of [['fore', 1], ['aft', -1]]) { const j = this.model.move[car + ' car'].at, half = abs(j[2]), c = this.path.at(this.u + s * half * 2), q = this.local([c.x, c.y, c.z]), x = q[0], y = q[1], z = (q[2] - j[2]) * s; this.rig.set(car + ' lift', (-atan2(y, z) * s) / RAD); this.rig.set(car + ' car', (atan2(x, hypot(y, z)) * s) / RAD); }
      for (let i = 1; i <= 12; i++) this.rig.set('wheel ' + i, (this.u / (TAU * 1.24) + i * 0.13) % 1);
    }
    // ------------------------------------------------------------ in the air from place to place, and on the water in between
    sail(dt) {
      const p = this.path.at(this.u), q = this.path.at(this.u + max(8, this.pace * 2.2)), low = clamp(1 - p.y / 14, 0, 1), was = this.y, L = H.Land, k = dt ? 1 - Math.exp(-dt * 1.1) : 1; this.put(p); this.low = low;
      const e = this.R * 0.5, s = sin(this.yaw), c = cos(this.yaw), w = this.dry ? 0 : low, W = (a, b) => L.wave(this.x + a, this.z + b, L.time); this.y = p.y + (w ? W(0, 0) * w * 0.8 : 0) + (this.dry ? 0 : (1 - low) * sin(this.t * 0.5) * 0.5);
      const climb = clamp((q.y - p.y) / max(8, this.pace * 2.2), -0.5, 0.5), bend = wrap(q.yaw - p.yaw); this.pitch += (clamp(-climb * 0.55, -0.2, 0.2) * (1 - low) - w * atan2(W(s * e, c * e) - W(-s * e, -c * e), 2 * e) - this.pitch) * k; this.roll += (clamp(-bend * 0.9, -0.35, 0.35) * (1 - low) + w * atan2(W(c * e, -s * e) - W(-c * e, s * e), 2 * e) * 0.7 - this.roll) * k; this.bend = bend; this.up = climb; void was; this.place(); const B = this.model.boat; if (B) { const hot = clamp(this.pace / this.speed, 0, 1), g = clamp(bend * 90, -28, 28); this.tilt = (this.tilt ?? 6) + (6 + 58 * hot * hot * (1 - low * 0.8) - climb * 30 - (this.tilt ?? 6)) * (dt ? 1 - Math.exp(-dt * 0.9) : 1); for (const j of B.tilt) this.rig.set(j, clamp(this.tilt + (/left/.test(j) ? g : -g) * 0.3, -12, 80)); for (const j of B.rudder) this.rig.set(j, -g); if (B.lift) this.rig.set(B.lift, clamp(climb * 40, -20, 20)); } for (const [k, r] of this.spins) this.rig.set(k, (this.t * r) % 1);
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
  /** A crane at work. It lets its hook down, waits while somebody hooks on, lifts, turns, sets down on the other side and comes back; it never turns with the hook down.
   *  from, to: [which way in degrees (0 is ahead), how far the jib is let down in degrees]; floor: how far below its foot the ground is there, for each.
   *  How long it takes follows from its size: the end of the jib goes 1.8 m a second at most and the hook 1.1, so a big one is slow. go = 0: folded away. */
  const TIP = 1.8, HOOK = 1.1, HOLD = 7, ease = (k) => soft(clamp(k, 0, 1)), cranes = new WeakMap();
  H.hoist = (a, name, t, { from, to, floor = [0, 0], go = 1, rest = from }) => {
    const all = cranes.get(a) || cranes.set(a, {}).get(a), c = all[name] || (all[name] = (() => {
      const J = (n) => a.model.move[n], post = J(name).at, foot = J(`${name} jib`).at, hook = J(`${name} hook`), v = hook.at.map((q, i) => q - foot[i]), long = Math.hypot(...v), lean = Math.atan2(v[1], Math.hypot(v[0], v[2])) / RAD, drop = hook.hi / 1.2, up = foot[1] - post[1];
      const low = ([, jib], f) => clamp(up + sin((lean - jib) * RAD) * long - drop * 1.32 - 0.6 + f, hook.lo, hook.hi), L = [low(from, floor[0]), low(to, floor[1])], high = hook.lo * 0.8, turn = (1.5 * abs(to[0] - from[0]) * RAD * long) / TIP, line = L.map((l) => (1.5 * (l - high)) / HOOK), half = line.map((l) => l * 2 + HOLD);
      return { L, high, turn, line, half, T: half[0] + half[1] + turn * 2 };
    })());
    let q = ((t % c.T) + c.T) % c.T, at = 0, k = 0; const dip = (i) => ease(q / c.line[i]) - ease((q - c.line[i] - HOLD) / c.line[i]);
    let hook = c.high; if (q < c.half[0]) hook += (c.L[0] - c.high) * dip(0); else if ((q -= c.half[0]) < c.turn) k = ease(q / c.turn); else if ((q -= c.turn) < c.half[1]) { k = 1; hook += (c.L[1] - c.high) * dip(1); } else { q -= c.half[1]; k = 1 - ease(q / c.turn); }
    const mix = (x, y, e) => x + (y - x) * e; at = mix(rest[0], mix(from[0], to[0], k), go);
    a.rig.set(name, at / 360); a.rig.set(`${name} jib`, mix(rest[1], mix(from[1], to[1], k), go)); a.rig.set(`${name} hook`, mix(c.high, hook, go));
  };
  const DO = {
    cloudwader(a, t) { set(a.rig, { 'wing left': wave(t, 31, -3, 8), 'wing right': -wave(t, 31, -3, 8, 0.07), tail: wave(t, 47, -14, 14), mill: t * 0.03, 'lift 1': shuttle(t, 150, -250, 280), 'lift 2': shuttle(t, 150, -250, 280, 0.16, 0.3), 'lift 3': shuttle(t, 150, -250, 280, 0.16, 0.55), 'lift 4': shuttle(t, 150, -250, 280, 0.16, 0.8) }); },
    lamplighter(a, t) { const o = a.o || 0; set(a.rig, { 'neck turn': wave(t, 41, -40, 44, o), 'neck low': wave(t, 29, -4, 10, o), 'neck high': wave(t, 23, -8, 8, o), 'lamp turn': wave(t, 17, -30, 30, o), 'lamp tilt': wave(t, 26, 30, 50, o), tail: wave(t, 19, -10, 10) }); },
    halfmoon(a, t) { set(a.rig, { radar: t * 0.12, beam: t * 0.07, drill: wave(t, 60, -9, 30), 'drill turn': t * 0.4, lift: shuttle(t, 70, 0, 50.6) }); H.hoist(a, 'fore crane', t, { from: [-160, 10], to: [-40, 15] }); H.hoist(a, 'aft crane', t + 31, { from: [20, 15], to: [150, 10] }); },
    basker(a, t) { set(a.rig, { 'drum 1': t * 0.09, 'drum 2': -t * 0.12, radar: t * 0.1, 'fin left': wave(t, 21, -8, 16), 'fin right': wave(t, 21, -8, 16, 0.5), tail: wave(t, 26, -16, 16) }); H.hoist(a, 'crane', t, { from: [90, 20], to: [210, 10] }); },
    graveyard(a, t, dt) { set(a.rig, { town: wave(t, 170, -26, 26), boom: wave(t, 74, -4, 12), 'bucket wheel': (a.dig = (a.dig || 0) + dt * 0.05 * (a.life && a.life.chain ? a.life.chain.digs : 1)), chute: wave(t, 90, -8, 12) }); H.hoist(a, 'roof crane', t, { from: [-10, 15], to: [130, 25] }); },
    longshanks(a, t) { const s = clamp(-(a.bend || 0) * 60, -18, 18); set(a.rig, { 'engine front left': 14 + wave(t, 9, -2, 2), 'engine front right': -14, 'engine back left': 12, 'engine back right': -12, 'engine front left lean': 10 + s, 'engine front right lean': 10 - s, 'engine back left lean': 10 + s, 'engine back right lean': 10 - s, 'engine front left fan': t * 1.7, 'engine front right fan': -t * 1.7, 'engine back left fan': -t * 1.6, 'engine back right fan': t * 1.6, 'rudder left': s, 'rudder right': s, radar: t * 0.15, crane: 150 / 360 }); },
    plumbline(a, t) { a.roll = wave(t, 19, -0.03, 0.03); a.pitch = wave(t, 23, -0.025, 0.025); a.place(); set(a.rig, { radar: t * 0.1, hose: wave(t, 80, 6, 34), 'thruster 1': wave(t, 11, -20, 20), 'thruster 2': wave(t, 13, -20, 20), 'thruster 3': wave(t, 12, -20, 20) }); },
    millstone() {},
    gannet(a, t, dt) { a.lifts = (a.lifts || 0) + clamp((a.wait > 0 ? 1 : 0) - (a.lifts || 0), -dt / 14, dt / 14); H.hoist(a, 'crane', t, { from: [-20, 10], to: [-130, 12], go: soft(a.lifts) }); }, // folded away while she flies
    sleeper(a, t) { // what has been brought to him closes him, and once all seven parts are in he wakes: lids, head, hand
      const b = a.model.breath, h = a.life && a.life.haul, w = h ? h.awake : 0, k = w * w * (3 - 2 * w), F = (id) => (h && h.fit[id]) || 0, glow = 0.72 + 0.28 * sin(t * 1.1); for (const id of ['bearing', 'drum', 'ram', 'rib', 'pump', 'gyro']) a.rig.set(`fit ${id}`, F(id));
      set(a.rig, { heart: F('pump') >= 1 ? glow : 0, eye: F('lens') > 0.5 ? 1 : 0, lids: 1 - max(F('lens') > 0.5 ? (F('lens') - 0.5) * 0.7 : 0, k), turn: k * wave(t, 47, -11, 11), elbow: k * (15 + wave(t, 23, -5, 6)) });
      set(a.rig, { [b.joint]: wave(t, b.time, -b.deg * 0.4, b.deg) - k * 7.5 }); H.hoist(a, 'yard crane', t, { from: [20, 10], to: [120, 0] }); H.hoist(a, 'head crane', t + 40, { from: [150, 10], to: [250, 20] }); H.hoist(a, 'quay crane', t + 9, { from: [70, 10], to: [160, 12] }); },
    depot(a, t) { set(a.rig, { gantry: shuttle(t, 64, -8, 22, 0.1), trolley: shuttle(t, 43, -6, 9, 0.12), hook: wave(t, 32, -3.2, 3.2) }); },
    pier(a, t) { H.hoist(a, 'crane', t, { from: [-20, 10], to: [120, 15] }); },
    slip(a, t, dt) { // the bridge runs along the part while it is being made, and waits at the ends
      const o = a.order || { state: 0, t: 0 }, to = o.state === 1 ? -3.4 + (6.8 * o.t) / 45 : o.state === 2 || o.state === 3 ? 4.3 : -4.3, was = a.bridge ?? to; a.bridge = was + clamp(to - was, -dt * 1.4, dt * 1.4); const on = o.state === 1 ? 1 : 0; a.on = (a.on || 0) + clamp(on - (a.on || 0), -dt, dt); a.made = (a.made || 0) + dt * a.on;
      set(a.rig, { bridge: a.bridge, head: wave(a.made, 2.6, -0.95, 0.95) * a.on, nozzle: wave(a.made, 1.7, -0.25, 0.2) * a.on - 0.5 * (1 - a.on), 'fan turn': (t * (0.3 + a.on)) % 1 });
    },
    logs(a, t, dt) { const w = a.town === 'rootfast' && a.life && a.life.chain ? a.life.chain.nodes.saw : null, on = !w || w.on ? 1 : 0; a.on = (a.on ?? on) + clamp(on - (a.on ?? on), -dt * 0.4, dt * 0.4); a.sawn = (a.sawn || 0) + dt * a.on; set(a.rig, { saw: wave(a.sawn, 90, -14, 32), blade: 1.8 + (wave(a.sawn, 45, 1.8, -5.5) - 1.8) * a.on, 'blade turn': (a.sawn * 1.3) % 1 }); }, // it stands still when there is nothing to saw
    mudlark(a, t) { set(a.rig, { slew: wave(t, 23, 0, 0.09), boom: wave(t, 11, -8, 24), stick: wave(t, 13, -20, 20), beak: wave(t, 7, -20, 30) }); },
    skillet(a, t) { const o = a.o || 0; set(a.rig, { 'pan tilt': wave(t, 7, -12, 14, o), 'pan roll': wave(t, 9, -9, 9, o), neck: wave(t, 5, -30, 30, o), eye: wave(t, 3.7, -34, 34, o), proboscis: max(0, sin(t * 0.7 + o * 9)) * 0.4, bit: t * 2 }); },
    fiddler(a, t) { const o = a.o || 0; set(a.rig, { 'stalk left': wave(t, 6, -5, 5, o), 'eye left': wave(t, 4, -50, 50, o), 'great shoulder': wave(t, 9, -26, 14, o), 'great arm': wave(t, 8, -18, 14, o), 'great elbow': wave(t, 7, -10, 40, o), 'great jaw': wave(t, 3, 0, 36, o), 'small shoulder': wave(t, 5, -20, 20, o), 'small elbow': wave(t, 4, -20, 20, o) }); },
  };

  /** Who lives here. at or path says where; o keeps two of a kind from doing the same thing at the same time. */
  const step4 = { T: 4.4, down: 0.72, lift: 0.5, drop: 0.1, bob: 0.06, lean: 0.02 }, step3 = { T: 2.6, down: 0.7, lift: 0.3, drop: 0.1, bob: 0.03, order: [0, 0.33, 0.66], lean: 0.02 };
  const lamp = { T: 20, down: 0.74, lift: 15, drop: 3, bob: 1.4, foot: 8, shift: 14 }, moon = { T: 15, down: 0.72, lift: 5, drop: 5, bob: 0.6, foot: 5, wide: 1, out: 10, order: [0, 0.5, 0.66, 0.16, 0.33, 0.83] };
  /** Longhorns on a road for logs: there and back, with a stop beside each heap on their left. A stop is where all six feet are down. */
  const TO = { yard: 'Rootfast', west: 'the ropeway' };
  function logRoad(id, side, r, heaps, many, speed) {
    const path = lane(id, 0, undefined, side, r), stride = path.L / Math.round(path.L / 4.4), S = H.wood().stores, stops = heaps.map(([at, load]) => { const h = S.find((s) => s.id === at), u = path.near(h.x, h.z) + 2, k = (u / stride) * 2; return { u: (Math.round(k - 0.12) / 2 + 0.06) * stride + 0.59, at, load, wait: 1, name: TO[at] }; }).sort((a, b) => a.u - b.u);
    stops.forEach((s, i) => { const n = stops[(i + 1) % stops.length]; s.more = s.load && n.load ? n.at : null; }); // there is another heap to go to
    return Array.from({ length: many }, (_, i) => { const u = path.L * ((i + 0.45) / many), next = stops.find((s) => s.u > u) || stops[0]; return { is: 'longhorn', path, stops, u, speed, brake: 0.7, road: 1, minds: 'road', gap: 46, girth: [21, 12], has: next.load ? 0 : 3, t: i * 7, gait: { stride, T: stride / speed, down: 0.62, lift: 1.4, drop: 0.4, bob: 0.08, foot: 1.4, lean: 0.01, order: [0, 0.5, 0.5, 0, 0, 0.5] } }; });
  }
  const WHO = () => {
    const PL = H.PLACES, W = H.wood(), port = (id) => { const t = PL.town(id).port; return [t.x, t.z]; }, M = PL.mine,
      // where a boat comes to rest: beyond the end of the pier, along the shore
      berth = (id, k = 0) => { const q = H.townPlan(id).piers[k]; return { at: q.berth, yaw: q.yaw + PI / 2 + k * 0.36, wait: 26 }; }, pad = (id, x, z, yaw) => { const t = id === 'cut' ? M : PL.town(id), a = [t.x + x, t.z + z]; return { at: a, y: H.Land.at(...a) + 0.12, yaw, wait: 15 }; },
      sound = hop([berth('rimside'), berth('thaw'), { via: [2200, -4000] }, berth('clinker'), { via: [2900, -1300] }]), west = hop([berth('coldharbour'), { via: [-1900, 300] }, berth('rootfast'), { via: [-1250, 900] }, { via: [-1700, -300] }], { up: 90, clear: 205 }), east = hop([berth('bellows'), { via: [900, 5400] }, { via: [-1300, 4300] }, berth('rootfast'), { via: [-1500, 600] }, { via: [200, 1500] }, { via: [600, 3200] }], { up: 90, clear: 205 }), coast = hop([berth('bellows', 1), { via: [3300, 4700] }, { via: [5300, 3700] }, { via: [6300, 700] }, { via: [6100, -900] }, berth('clinker'), { via: [2800, -500] }, { via: [1300, 1400] }, { via: [1100, 3300] }], { up: 100, clear: 190 }),
      hops = hop([pad('rimside', 116, 92, PI / 2), pad('cut', -22, -134, 1.2), pad('coldharbour', -112, 78, 0), { via: [-1500, -2500] }], { up: 60, clear: 62, steep: 0.36, wait: 15 }), north = hop([pad('thaw', 96, -84, PI / 2), pad('rimside', -20, 118, PI / 2), pad('clinker', -140, 92, PI / 2), { via: [3000, -3300] }], { up: 60, clear: 62, steep: 0.36, wait: 15 }), south = hop([pad('bellows', -44, 338, PI / 2), pad('ledge', -98, 4, 0.2), { via: [2600, 3300] }, pad('bellows', 46, 338, PI / 2), pad('rootfast', 96, 104, PI / 2), { via: [-900, 3400] }], { up: 60, clear: 200, steep: 0.36, wait: 15 }),
      haul = lane('haul', 24, H.Land.ways.find((w) => w.id === 'haul').L - 34, 4.9, 15), drives = { west: lane('west', 250, 3950), moor: lane('moor', 60, 6900), gorge: lane('gorge', 330, 2700), pass: lane('pass', 60, 2150), cold: lane('cold', 60, 3500), quay: lane('quay', 60, 430) }, many = (is, way, n, o) => Array.from({ length: n }, (_, i) => ({ is, ...way, u: way.path.L * ((i + 0.2) / n), t: i * 5.3, ...o })), by = (id, x, z) => { const t = PL.town(id); return [t.x + x, t.z + z]; }, trade = loopOf([port('rimside'), [2300, -900], port('clinker'), [5150, 300], [5450, 2300], [4300, 3900], port('bellows'), [900, 5300], [-1100, 4200], [-2500, 3100], port('rootfast'), [-2050, 400], port('coldharbour'), [-1500, -2400], port('thaw')]);
    return [
      { is: 'cloudwader', path: trod('cloudwader'), u: 0, speed: 6.4, gait: { T: 26, down: 0.74, lift: 62, drop: 8, bob: 4, foot: 40, shift: 12, minds: true, order: [0, 0.5, 0.75, 0.25] } },
      { is: 'basker', path: trod('basker'), u: 2600, speed: 2.2, lie: [30, 78] },
      { is: 'graveyard', path: ring(M.x, M.z, 215, 215, 1), u: 300, speed: 0.7, lie: [26, 56] },
      { is: 'millstone', path: trod('millstone'), u: 1200, speed: 11, wheel: 210.5 },
      { is: 'lamplighter', path: trod('lamplighter1'), u: 100, speed: 3.6, o: 0, t: 3, gait: lamp },
      { is: 'lamplighter', path: trod('lamplighter2'), u: 1700, speed: 3.6, o: 0.37, t: 11, gait: lamp },
      { is: 'lamplighter', path: trod('lamplighter3'), u: 1300, speed: 3.6, o: 0.71, t: 17, gait: lamp },
      { is: 'lamplighter', path: trod('lamplighter4'), u: 900, speed: 3.6, o: 0.2, t: 29, gait: lamp },
      { is: 'halfmoon', path: trod('halfmoon1'), u: 0, speed: 1.5, gait: moon },
      { is: 'halfmoon', path: trod('halfmoon2'), u: 900, speed: 1.5, t: 7, gait: moon },
      ...[0, 1, 2, 3, 4].map((i) => ({ is: 'longshanks', path: trade, u: (trade.L * (i + 0.12)) / 5, speed: 24, high: 78 + ((i * 17) % 40) })),
      { is: 'mile', path: H.mile().path, u: 0, speed: 22 },
      { is: 'plumbline', path: ring(2150, -2600, 300, 210, 1), u: 0, speed: 1.6, high: 128 },
      { is: 'plumbline', path: ring(-3700, 2400, 420, 360, -1), u: 0, speed: 1.8, high: 230, t: 9 },
      ...[0, 1, 2, 3].map((i) => ({ is: 'ropewalk', path: H.rope(), rope: true, u: (H.rope().L * (i + 0.55)) / 4, speed: 6, brake: 0.5, gap: 80, t: i * 8, has: [3, 3, 0, 0][i], stops: W.stages.map((q) => ({ u: q.u + 0.59, wait: 1, at: q.id, load: q.id === 'west' })).sort((a, b) => a.u - b.u) })),
      // the wood: what stands there, what hangs there, and what walks between
      ...W.stages.map((q) => ({ is: 'stage', stage: q, at: [q.x, q.z], y: q.y, yaw: q.yaw, still: true, town: 'topple' })), ...W.boughs.map((q) => ({ is: 'bough', at: [q.x, q.z], y: q.y, yaw: q.yaw, still: true, town: 'topple' })),
      ...W.boughs.map((q, i) => ({ is: 'dawdle', bough: q, heap: q.heap, spot: [-9, 21, 6][i], has: [0, 1, 1][i], t: i * 40 })), ...logRoad('skid', 17, 17, [['topple', true], ['east 1', true], ['yard', false]], 5, 3.2), ...logRoad('drag', 4, 14, [['west 1', true], ['west 2', true], ['west', false]], 1, 3.3),
      ...many('gannet', sound, 3, { line: 'sound', speed: 34, boat: true, brake: 2.4, minds: 'legs' }), ...many('gannet', west, 1, { line: 'west', speed: 32, boat: true, brake: 2.4, minds: 'legs' }), ...many('gannet', east, 2, { line: 'east', speed: 34, boat: true, brake: 2.4, minds: 'legs' }), ...many('gannet', coast, 2, { line: 'coast', speed: 36, boat: true, brake: 2.4, minds: 'legs' }),
      ...many('skimmer', hops, 3, { line: 'hops', speed: 17, boat: true, dry: true, brake: 3, minds: 'legs' }), ...many('skimmer', north, 3, { speed: 22, boat: true, dry: true, brake: 3, minds: 'legs' }), ...many('skimmer', south, 4, { speed: 21, boat: true, dry: true, brake: 3, minds: 'legs' }),
      ...many('hauler', { path: haul, stops: [{ u: haul.ends[0], wait: 1, tip: true }, { u: haul.ends[1], wait: 1 }].sort((a, b) => a.u - b.u) }, 4, { speed: 9, road: 1.6, lie: [2.4, 4.6], minds: 'road' }),
      ...Object.entries(drives).flatMap(([k, path], i) => many('tick', { path }, { west: 3, moor: 5, gorge: 3, pass: 2, cold: 3, quay: 1 }[k], { speed: 10 + (i % 3) * 1.5, road: 2.4, lie: [0.98, 1.3], brake: 2.6, minds: 'road' })),
      { is: 'sleeper', at: [3760, -1960], y: 0, yaw: 0.72, still: true },
      ...H.townThings().map((o, i) => ({ is: o.is, at: [o.x, o.z], y: o.y, yaw: o.yaw, town: o.town, still: true, t: i * 7.7 })),
      ...[[M.x + 60, M.z + 250, 34, 22, 1], [M.x - 240, M.z - 60, 26, 40, -1], [M.x + 40, M.z - 262, 40, 20, 1], [420, 250, 60, 40, -1], [-1720, -640, 50, 40, 1], [2300, -4080, 60, 36, 1]].map(([x, z, a, b, w], i) => ({ is: 'mudlark', path: ring(x, z, a, b, w), u: i * 40, speed: 0.55, t: i * 1.7, gait: step4 })),
      ...[[...by('rimside', -76, 112), 22, 12, 1], [...by('rimside', 20, 138), 16, 8, -1], [...by('thaw', -62, 44), 20, 12, 1], [...by('rootfast', 92, -98), 20, 12, 1], [...by('bellows', 90, 292), 24, 16, -1], [...by('ledge', 104, 18), 14, 12, 1]].map(([x, z, a, b, w], i) => ({ is: 'skillet', path: ring(x, z, a, b, w), u: i * 14, speed: 0.42, o: (i * 0.37) % 1, t: i * 1.3, gait: step3 })),
      ...[[...by('rimside', -52, -112), 30, 14, -1], [...by('coldharbour', -62, 116), 24, 14, 1], [...by('clinker', -112, -112), 24, 14, 1], [M.x - 120, M.z + 235, 26, 18, 1], [...by('bellows', 238, -138), 20, 14, 1]].map(([x, z, a, b, w], i) => ({ is: 'fiddler', path: ring(x, z, a, b, w), u: i * 23, speed: 0.7, o: (i * 0.41) % 1, lie: [1.4, 1.5] })),
      ...PL.slips.map((q, i) => { const t = PL.town(q.town), a = [t.x + q.x, t.z + q.z]; return { is: 'slip', town: q.town, at: a, y: H.Land.plain(...a), yaw: q.turn * RAD, still: true, t: i * 3.1 }; }),
      ...H.railFolk(),
      ...H.findFolk(),
      { is: 'dray', at: PL.home.truck, yaw: PL.home.yaw, free: true }, // haul.js puts it behind the truck, or where it was left
      { is: 'burrow', at: PL.home.truck, yaw: PL.home.yaw, lie: [0.9, 2.2], draft: 0.85, parked: true },
    ];
  };
  H.makeLife = (models, who = WHO(), saved) => {
    const all = [], life = { all, events: [], t: 0, step(dt) { life.t += dt; H.Land.time = life.t; life.events.length = 0; life.mind(); if (life.trains) life.trains.tick(dt); for (const a of all) a.step(dt, life.events); if (life.trains) life.trains.step(dt); if (life.chain) life.chain.step(dt); if (life.haul) life.haul.step(dt); return life.events; }, find: (id) => all.find((a) => a.id === id) };
    const legs = () => all.flatMap((a) => (a.tall > 150 && a.feet ? a.feet.map((f) => ({ x: f.x, z: f.z, r: (a.gait.foot || 5) + 12 })) : [])), MIND = { legs: () => life.legs, road: () => life.onRoad }; life.near = []; life.legs = []; const berths = new Map(); life.onRoad = []; life.mind = () => { life.legs = legs(); life.onRoad = [...all.filter((a) => a.minds && a.road).map((a) => ({ x: a.x, z: a.z, r: a.girth ? a.girth[0] : a.model.box[1][2] * 0.4, w: a.girth ? a.girth[1] : undefined, who: a })), ...life.near]; }; // near: { x, z, r } of the people on the roads, set by the game
    const n = {}; for (const w of who) { const M = models[w.is]; if (!M) continue; n[w.is] = (n[w.is] || 0) + 1; const a = new Actor(M, { do: DO[w.is] || H.WORK.DO[w.is] || H.TRAIN.DO[w.is] || H.FINDS.DO[w.is], ...w, minds: w.minds && MIND[w.minds], berths: w.boat ? berths : null, stance: w.parked ? M.parked : w.stance }); a.rig.pose(); a.key = w.is + (n[w.is] > 1 ? ' ' + n[w.is] : ''); all.push(a); }
    // who works with whom
    for (const a of all) { a.life = life; if (a.gap) a.train = all.filter((o) => o.id === a.id && o.path === a.path); if (a.id === 'ropewalk') { for (const s of a.stops) s.of = all.find((o) => o.id === 'stage' && o.stage.id === s.at); } if (a.id === 'dawdle') a.tree = all.find((o) => o.id === 'bough' && o.x === a.bough.x && o.z === a.bough.z); if (a.id === 'hauler') a.has = a.u < Math.max(...a.stops.map((s) => (s.tip ? s.u : 0))) ? 1 : 0; }
    if (who.length > 60) { life.chain = H.makeChain(life, saved); if (models.dray && models.slip) life.chain.haul = life.haul = H.makeHaul(life, saved && saved.haul); if (models.halt) life.trains = H.makeTrains(life); } // the whole world, and not a few machines for a test
    return life;
  };
  Object.assign(H, { loopOf, wayOf, ring, lane, hop, Actor, WHO });
})();
