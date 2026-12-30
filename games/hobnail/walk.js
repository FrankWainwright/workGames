// Hobnail: the dwarf on foot. No page code, so it also runs in Node (after joints.js, land.js, life.js and solid.js).
//
//   const d = Hobnail.makeWalker(solids, { solid });      solid: country.solid, for trunks and rocks
//   d.put(x, z)  or  d.aboard(actor, seat)
//   life.step(dt); d.step(dt, { x, y, yaw, jump, line, aim: { from, way } });
//
// Water carries him: in the deep he floats with his chest in it, and wades more slowly the deeper it is.
//
// What stands on a machine goes with it: the place under his feet is remembered in the metres of the bone he stands on, and
// looked up again after everything has moved. So a leg that swings takes him along, and he keeps that speed when he lets go.
// d.mode: 'walk', 'fall', 'climb' (a ladder), 'line' (being reeled in), 'hang' (at the end of the line). d.events: what happened.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { point, way, clamp } = H.math, { hypot, max, min, abs, sin, cos, atan2, exp, PI } = Math;
  const RUN = 4.6, STEP = 0.62, WIDE = 0.34, TALL = 1.42, G = 11, FALL = 62, JUMP = 5.6, BURN = 24, TANK = 1.5, REACH = 170, REEL = 34, CLIMB = 4.2;
  const wrap = (a) => atan2(sin(a), cos(a)), len = (v) => hypot(v[0], v[1], v[2]);

  class Walker {
    constructor(solids, { solid = null } = {}) { Object.assign(this, { S: solids, solid, p: [0, 0, 0], v: [0, 0, 0], yaw: 0, mode: 'fall', on: null, hook: null, tank: TANK, gone: 0, pace: 0, events: [], coyote: 0, held: {}, ladder: null, still: 0, high: 0 }); }

    // ------------------------------------------------------------ where he is
    put(x, z, y = null) { this.let(); this.mode = 'fall'; this.p = [x, y === null ? H.Land.foot(x, z) + 0.05 : y, z]; this.v = [0, 0, 0]; }
    aboard(actor, seat) { if (this.home && actor === this.home.a && seat.name === 'house') { this.home.put(this, 0, 0.1); return; } const p = actor.world(seat.at, seat.bone); this.put(p[0], p[2], p[1] + 0.4); this.S.near(this.p, 60); let f = null; for (const up of [0.2, 0.9, 3]) if (!f || f.n[1] < 0.6) f = this.floor(this.p, up, 1.5) || f; if (f) this.stand(f); }
    let() { this.room = null; this.perch = null; this.on = null; this.hook = null; this.ladder = null; this.near = null; }
    /** Remember a place on something that moves. */
    hold(at, who, bone) { if (!who) return { at: [...at], who: null }; const q = who.local(at); return { who, bone, at: point(H.math.back(who.rig.bone[bone]), q), yaw: this.facing(who, bone) }; }
    now(h) { return h.who ? h.who.world(h.at, h.bone) : h.at; }
    facing(who, bone) { const f = way(who.m, way(who.rig.bone[bone], [0, 0, 1])), r = way(who.m, way(who.rig.bone[bone], [1, 0, 0])); return hypot(f[0], f[2]) > 0.3 ? atan2(f[0], f[2]) : atan2(r[0], r[2]) - PI / 2; }

    /** The floor under p: no more than `up` above it and `down` below. Land or machine, whichever is higher. */
    floor(p, up = STEP, down = 0.4) {
      const g = H.Land.foot(p[0], p[2]), hit = this.S.ray([p[0], p[1] + up, p[2]], [0, -1, 0], up + down); let f = null;
      if (g <= p[1] + up + 0.4 && g >= p[1] - down) { const n = H.Land.slope(p[0], p[2]); f = { y: g, n, who: null }; }
      if (hit && (!f || hit.at[1] > f.y)) f = { y: hit.at[1], n: hit.n, who: hit.who, bone: hit.bone, name: hit.name };
      return f;
    }
    stand(f) { if (this.mode !== 'walk') { const hard = -this.v[1]; if (hard > 3) this.events.push({ kind: 'land', hard, who: f.who }); } this.mode = 'walk'; this.p[1] = f.y; this.v[1] = 0; this.on = f.who ? this.hold(this.p, f.who, f.bone) : null; this.lie = f.n; }

    // ------------------------------------------------------------ one step
    step(dt, input) { // input: x, y from -1 to 1 (right, forward) and yaw: where the camera looks; jump, line: held or not; aim
      if (this.room) return this.room.walk(this, dt, input);
      this.events.length = 0; const press = (k) => { const was = this.held[k]; this.held[k] = !!input[k]; return this.held[k] && !was; }, jump = press('jump'), line = press('line');
      this.S.near(this.p, REACH + 20); this.carry(dt);
      if (line) this.shoot(input.aim);
      if (!input.line && this.hook && this.mode === 'line') { this.hook = null; this.mode = 'fall'; this.events.push({ kind: 'let' }); }
      if (this.trains && !this.near && !(this.on && this.on.who && this.on.who.set) && (this.mode === 'walk' || this.mode === 'fall')) this.blow(dt);
      const n = Math.ceil(dt / 0.017); for (let i = 0; i < n; i++) this[this.mode](dt / n, input, jump && i === 0);
      if (this.near) { if (this.mode === 'fall') { this.near.at = this.near.who.local(this.p); this.near.v = this.drift; } else this.near = null; }
      if (![...this.p, ...this.v].every(Number.isFinite)) this.back(); else if (this.mode === 'walk') this.safe = this.on && this.on.who ? { who: this.on.who, bone: this.on.bone, at: [...this.on.at] } : { who: null, at: [...this.p] };
      const v = hypot(this.v[0], this.v[2]); if (this.mode === 'walk') { this.gone += v * dt; this.pace = v; } this.high = this.p[1] - H.Land.foot(this.p[0], this.p[2]); this.still = v < 0.2 && this.mode === 'walk' ? this.still + dt : 0; if (this.home) this.home.enter(this);
      return this.events;
    }
    /** Should he ever be nowhere (a sum that went wrong), he is put back where he last stood. */
    back() { const s = this.safe; this.let(); this.near = null; this.p = s ? [...this.now(s)] : [0, H.Land.foot(0, 0), 0]; if (!this.p.every(Number.isFinite)) this.p = [0, H.Land.foot(0, 0), 0]; this.p[1] += 0.3; this.v = [0, 0, 0]; this.drift = [0, 0, 0]; this.turned = 0; if (!Number.isFinite(this.yaw)) this.yaw = 0; this.mode = 'fall'; this.lost = (this.lost || 0) + 1; }
    /** Everything has moved since the last step; go with what he stands on, climbs or hangs from. */
    carry(dt) {
      this.drift = [0, 0, 0]; this.turned = 0;
      if (this.near) this.ride(); if (this.mode === 'fall' && this.near) { const n = this.near, p = n.who.world(n.at), y = n.who.yaw; this.turned = wrap(y - n.yaw); this.yaw += this.turned; n.yaw = y; if (dt > 0) this.drift = p.map((v, i) => (v - this.p[i]) / dt); this.p = p; return; }
      const h = this.mode === 'climb' ? null : this.mode === 'hang' || this.mode === 'line' ? this.hook : this.on; if (!h || !h.who) return;
      if (this.mode === 'walk') this.belt(h); const p = this.now(h); if (this.mode === 'line') { return; }
      const was = this.mode === 'hang' ? this.spot : this.p, to = this.mode === 'hang' ? this.under(p) : p, d = [to[0] - was[0], to[1] - was[1], to[2] - was[2]]; this.p = [...to]; if (this.mode === 'hang') this.spot = [...to]; if (dt > 0) this.drift = d.map((v) => v / dt);
      const y = this.facing(h.who, h.bone); this.turned = wrap(y - h.yaw); this.yaw += this.turned; h.yaw = y;
    }
    /** A crawler track takes along whoever stands on it: on top it runs ahead at twice the speed of the machine, so it goes that much ahead of the machine itself. */
    belt(h) {
      const b = h.who.model.belts && h.who.model.belts.find((q) => q.bone === h.who.model.bones[h.bone]); const was = this.track; this.track = b ? { who: h.who, u: h.who.u } : null; if (!b || !was || was.who !== h.who) return; const go = h.who.u - was.u; if (!go || abs(go) > 3 || h.at[1] < b.y) return;
      h.at[2] += go; const over = h.at[2] - b.z1, back = b.z0 - h.at[2], r = b.r * 1.08, out = max(over, back); if (out > 0) h.at[1] = b.y + Math.sqrt(max(0, r * r - min(out, r) ** 2)); // and down over the drum at the end
    }
    /** In the air inside a train, or just over its roof, he goes with it, as everybody does who jumps in one. Once he is out of it he only has its speed. */
    ride() { const n = this.near, q = n.at, [lo, hi] = n.who.model.box; if (this.mode !== 'fall') { if (this.mode !== 'walk') this.near = null; return; } if (abs(q[0]) > hi[0] + 0.5 || q[1] < 0 || q[1] > hi[1] + 5 || q[2] < lo[2] - 2 || q[2] > hi[2] + 2) { this.near = null; this.v = this.v.map((v, i) => v + n.v[i]); } }
    turn(to, dt, k = 12) { this.yaw = wrap(this.yaw + wrap(to - this.yaw) * (1 - exp(-dt * k))); }
    want(input) { const a = sin(input.yaw), b = cos(input.yaw), l = max(1, hypot(input.x, input.y)); return [(-b * input.x + a * input.y) / l, (a * input.x + b * input.y) / l]; }

    walk(dt, input, jump) {
      const w = this.want(input), go = hypot(...w), k = 1 - exp(-dt * 11), wet = this.on ? 0 : min(1, H.Land.wet(this.p[0], this.p[2])), speed = RUN * (input.fast ? 1.85 : 1) * (1 - 0.6 * wet); this.wet = wet; this.v[0] += (w[0] * speed - this.v[0]) * k; this.v[2] += (w[1] * speed - this.v[2]) * k; if (go > 0.05) this.turn(atan2(w[0], w[1]), dt);
      this.tank = min(TANK, this.tank + dt * 1.6);
      if (jump) { this.leave(); this.v[1] += JUMP; this.events.push({ kind: 'jump' }); return this.fall(dt, input, false); }
      const was = [...this.p]; this.p[0] += this.v[0] * dt; this.p[2] += this.v[2] * dt; this.clear();
      const f = this.floor(this.p, STEP, 0.55), steep = f && f.n[1] < (f.who ? 0.45 : 0.42);
      if (f && !steep) { this.stand(f); if (go > 0.3) this.grab(w); }
      else if (f && steep) { // too steep: he slides off it
        if (f.y > was[1] + 0.05) { this.p = was; this.v[0] = this.v[2] = 0; const g = this.floor(was, STEP, 0.7); if (g) this.stand(g); } else { this.leave(); this.v[0] += f.n[0] * 2; this.v[2] += f.n[2] * 2; }
      } else this.leave();
      this.squash(dt);
    }
    leave() { const who = this.on && this.on.who; if (who && who.set) { this.mode = 'fall'; this.near = { who, at: who.local(this.p), yaw: who.yaw, v: [...this.drift] }; this.on = null; return; } this.mode = 'fall'; this.v = [this.v[0] + this.drift[0], this.v[1] + max(-20, this.drift[1]), this.v[2] + this.drift[2]]; this.on = null; }

    fall(dt, input) {
      const w = this.want(input), v = this.v, sp = hypot(v[0], v[2]), burn = input.jump && this.tank > 0;
      if (hypot(...w) > 0.05) { const a = 9 * dt, x = v[0] + w[0] * a, z = v[2] + w[1] * a, l = hypot(x, z), cap = max(sp, RUN * (input.fast ? 2.4 : 1.5)); v[0] = l > cap ? (x / l) * cap : x; v[2] = l > cap ? (z / l) * cap : z; this.turn(atan2(w[0], w[1]), dt, 5); }
      v[1] -= G * dt; if (burn) { v[1] += BURN * dt * (v[1] < 9 ? 1 : 0.4); this.tank -= dt; }
      // the boots brake by themselves: nobody dies of falling here
      let under = this.p[1] - H.Land.foot(this.p[0], this.p[2]); if (v[1] < -9) { const hit = this.S.ray([this.p[0], this.p[1] + 0.5, this.p[2]], [0, -1, 0], REACH); if (hit) under = min(under, this.p[1] - hit.at[1]); const safe = -Math.sqrt(2 * 34 * max(under - 0.8, 0) + 49); if (v[1] < safe) { v[1] = safe; this.brake = true; } else this.brake = false; } else this.brake = false;
      this.burn = burn || this.brake; v[1] = max(v[1], -FALL); const drag = exp(-dt * (sp > 14 ? 0.35 : 0.05)); v[0] *= drag; v[2] *= drag;
      const from = this.p[1], d = [v[0] * dt, v[1] * dt, v[2] * dt], l = len(d);
      if (l > 0.2) { const c = [this.p[0], this.p[1] + 0.8, this.p[2]], hit = this.S.ray(c, d.map((q) => q / l), l + WIDE); if (hit && hit.n[1] < 0.5) { const k = max(0, hit.t - WIDE) / l; d[0] *= k; d[1] *= k; d[2] *= k; const s = v[0] * hit.n[0] + v[1] * hit.n[1] + v[2] * hit.n[2]; if (s < 0) for (let c2 = 0; c2 < 3; c2++) v[c2] -= hit.n[c2] * s; } }
      this.p[0] += d[0]; this.p[1] += d[1]; this.p[2] += d[2]; this.clear(true);
      if (v[1] > 0) { const up = this.S.ray([this.p[0], this.p[1] + 0.5, this.p[2]], [0, 1, 0], TALL - 0.4); if (up) { this.p[1] = up.at[1] - TALL - 0.02; v[1] = min(0, v[1]); } }
      if (v[1] <= 0.5) { const f = this.floor(this.p, max(0.3, from - this.p[1] + 0.3), 0.06); if (f && f.n[1] > 0.45) { this.stand(f); return; } if (f) { this.p[1] = max(this.p[1], f.y); v[0] += f.n[0] * 8 * dt; v[2] += f.n[2] * 8 * dt; const g = H.Land.foot(this.p[0], this.p[2]); if (!f.who && this.p[1] <= g + 0.02) v[1] = max(v[1], -4); } }
      const g = H.Land.foot(this.p[0], this.p[2]); if (this.p[1] < g) { this.p[1] = g; if (v[1] < 0) { const n = H.Land.slope(this.p[0], this.p[2]); if (n[1] > 0.42) this.stand({ y: g, n, who: null }); else v[1] = -3; } }
      if (hypot(...w) > 0.3) this.grab(w);
    }

    /** Out of the walls: two balls, at the hips and at the head. */
    clear(air = false) {
      for (let i = 0; i < 4; i++) {
        let moved = false;
        for (const h of [0.62, 1.12]) { const q = [this.p[0], this.p[1] + h, this.p[2]], o = this.S.push(q, WIDE); if (!o || o.deep < 0.002) continue; const n = o.n; if (!air && n[1] > 0.75) continue; let [x, y, z] = n; if (!air) { const l = hypot(x, z); if (l < 0.15) continue; x /= l; z /= l; y = 0; } this.p[0] += x * o.deep; this.p[1] += y * o.deep; this.p[2] += z * o.deep; const s = this.v[0] * x + this.v[1] * y + this.v[2] * z; if (s < 0) { this.v[0] -= x * s; this.v[1] -= y * s; this.v[2] -= z * s; } moved = true; }
        if (!moved) break;
      }
      const t = this.solid && this.solid(this.p[0], this.p[2], this.p[1], WIDE); if (t) { this.p[0] += t[0] * t[2]; this.p[2] += t[1] * t[2]; }
    }
    /** Something heavy comes down on him: he is blown aside, not flattened. */
    squash(dt) {
      if (this.mode !== 'walk') return; const c = this.S.ray([this.p[0], this.p[1] + 0.3, this.p[2]], [0, 1, 0], 1.0); if (!c || (this.on && this.on.who === c.who && this.on.bone === c.bone)) return;
      const h = this.S.here.find((q) => q.a.actor === c.who && q.i === c.bone), m = h ? h.mid : [c.who.x, 0, c.who.z]; let x = this.p[0] - m[0], z = this.p[2] - m[2]; const l = hypot(x, z) || 1; x /= l; z /= l; if (l < 0.5) x = 1;
      for (let i = 0; i < 60; i++) { this.p[0] += x * 1.5; this.p[2] += z * 1.5; this.p[1] = H.Land.foot(this.p[0], this.p[2]); if (!this.S.ray([this.p[0], this.p[1] + 0.3, this.p[2]], [0, 1, 0], 2.2)) break; }
      this.let(); this.mode = 'fall'; this.v = [x * 9, 6, z * 9]; this.events.push({ kind: 'blown', who: c.who }); void dt;
    }

    /** A train goes by: its wind pulls at him, and whoever stands in its way is thrown off the line. trains: life.trains. */
    blow(dt) {
      const c = this.trains.hit(this.p); if (c) { const q = c.local(this.p), s = q[0] < 0 ? -1 : 1, f = c.turn ? -1 : 1, a = cos(c.yaw), b = sin(c.yaw), k = min(16, c.pace * 0.3); this.let(); this.mode = 'fall'; this.p[0] += a * s * 0.6; this.p[2] -= b * s * 0.6; this.v = [a * s * 11 + b * f * k, 7, -b * s * 11 + a * f * k]; this.events.push({ kind: 'blown', who: c }); return; }
      const w = this.trains.wind(this.p); this.p[0] += w[0] * dt * (this.mode === 'walk' ? 0.35 : 1); this.p[2] += w[2] * dt * (this.mode === 'walk' ? 0.35 : 1); this.windy = hypot(w[0], w[2]);
    }

    // ------------------------------------------------------------ ladders
    rungs() { // the ladders close by, in the world: kept for a moment, because there are hundreds
      const out = []; for (const h of new Set(this.S.here.map((q) => q.a))) for (const l of h.actor.model.ladders || []) { const b = h.actor.rig.index[l.bone], a = h.actor.world(l.a, b), e = h.actor.world(l.b, b), t = clamp((this.p[1] - a[1]) / (e[1] - a[1] || 1), 0, 1), q = [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t, a[2] + (e[2] - a[2]) * t], far = hypot(this.p[0] - q[0], this.p[2] - q[2]); if (far < 0.95 && this.p[1] > a[1] - 1.1 && this.p[1] < e[1] + 0.3) out.push({ l, who: h.actor, b, a, e, t, far }); } return out.sort((x, y) => x.far - y.far);
    }
    grab(w) {
      if ((this.wait = (this.wait || 0) - 1) > 0) return; this.wait = 4;
      for (const r of this.rungs()) { const f = way(r.who.m, way(r.who.rig.bone[r.b], r.l.face)), into = -(f[0] * w[0] + f[2] * w[1]); if (into < 0.45 || this.p[1] > r.e[1] - 0.9) continue; this.let(); this.mode = 'climb'; this.ladder = { who: r.who, b: r.b, l: r.l, u: clamp(this.p[1] - r.a[1], 0, 1e4) }; this.v = [0, 0, 0]; this.events.push({ kind: 'grab' }); return; }
    }
    climb(dt, input, jump) {
      const L = this.ladder, a = L.who.world(L.l.a, L.b), e = L.who.world(L.l.b, L.b), d = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], long = len(d), f = way(L.who.m, way(L.who.rig.bone[L.b], L.l.face)); L.u += input.y * CLIMB * dt; this.tank = TANK;
      const at = (u, out) => [a[0] + (d[0] / long) * u + f[0] * out, a[1] + (d[1] / long) * u, a[2] + (d[2] / long) * u + f[2] * out], p = at(clamp(L.u, 0, long), 0.42), dr = dt > 0 ? [0, 1, 2].map((i) => (p[i] - this.p[i]) / dt) : [0, 0, 0];
      this.p = p; this.turn(atan2(-f[0], -f[2]), dt, 16); this.pace = input.y; this.climbed = L.u;
      if (jump) { this.let(); this.mode = 'fall'; this.v = [f[0] * 4 + clamp(dr[0], -30, 30), JUMP * 0.7, f[2] * 4 + clamp(dr[2], -30, 30)]; this.wait = 30; return; }
      if (L.u >= long - 0.1 && input.y > 0) {
        const next = this.rungs().find((r) => r.l !== L.l && r.a[1] < e[1] + 1.2 && r.e[1] > e[1] + 1.2); if (next) { this.ladder = { who: next.who, b: next.b, l: next.l, u: max(0.1, e[1] - next.a[1]) }; return; }
        // step off: ahead over the edge first, then to a side, then back; a rim or a rail up to 1.8 m high is no hindrance
        const sx = f[2], sz = -f[0], top = at(long, 0); for (const [out, side] of [[-0.7, 0], [-1.2, 0], [-1.9, 0], [-0.7, 0.9], [-0.7, -0.9], [0.3, 1.1], [0.3, -1.1], [1.0, 0], [1.6, 0], [-2.8, 0], [0.4, 1.9], [0.4, -1.9]]) {
          const q = [top[0] + f[0] * out + sx * side, e[1], top[2] + f[2] * out + sz * side], g = this.floor(q, 1.9, 1.3); if (!g || g.n[1] < 0.5 || (!g.who && out > 0) || this.S.ray([q[0], g.y + 0.2, q[2]], [0, 1, 0], 1.0)) continue;
          this.let(); this.p = [q[0], g.y, q[2]]; this.v = [0, 0, 0]; this.stand(g); this.wait = 20; this.events.push({ kind: 'up' }); return;
        }
        L.u = long - 0.1;
      }
      if (L.u <= 0 && input.y < 0) { this.let(); this.mode = 'fall'; this.v = [0, 0, 0]; this.wait = 20; }
    }

    // ------------------------------------------------------------ the line
    aimed(aim) { // what the line would catch
      const o = aim.from, d = aim.way, hit = this.S.ray(o, d, REACH + 8); let best = hit; let t = 0, last = o[1] - H.Land.foot(o[0], o[2]);
      for (let i = 0; i < 90; i++) { const s = t + clamp(last * 0.6, 0.6, 12); if (s > (best ? best.t : REACH + 8)) break; const h = o[1] + d[1] * s - H.Land.foot(o[0] + d[0] * s, o[2] + d[2] * s); if (h < 0) { const k = t + ((s - t) * last) / (last - h), x = o[0] + d[0] * k, z = o[2] + d[2] * k; best = { t: k, at: [x, H.Land.foot(x, z), z], n: H.Land.lie(x, z), who: null }; break; } t = s; last = h; }
      if (!best) return null; const far = hypot(best.at[0] - this.p[0], best.at[1] - this.p[1] - 1, best.at[2] - this.p[2]); return far > REACH || far < 1.6 ? null : { ...best, far };
    }
    shoot(aim) {
      if (this.mode === 'hang') { this.mode = 'fall'; this.v = [0, 0, 0]; } const hit = aim && this.aimed(aim); if (!hit) { this.events.push({ kind: 'miss' }); return; }
      if (this.mode === 'walk') this.leave(); this.let(); this.hook = this.hold(hit.at, hit.who, hit.bone); this.hook.n = hit.who ? way(hit.inv, hit.n) : hit.n; this.hook.t = 0; this.mode = 'line'; this.events.push({ kind: 'shot', far: hit.far, who: hit.who });
    }
    under(p) { const n = this.side(); return [p[0] + n[0] * 0.45, p[1] - (n[1] < -0.5 ? TALL + 0.35 : 1.25) + max(n[1], 0) * 1.3, p[2] + n[2] * 0.45]; }
    side() { const h = this.hook; return h.who ? way(h.who.m, way(h.who.rig.bone[h.bone], h.n)) : h.n; }
    line(dt, input) {
      const h = this.hook, at = this.now(h), to = this.under(at), d = [to[0] - this.p[0], to[1] - this.p[1], to[2] - this.p[2]], l = len(d), v = this.v; h.t += dt; if (h.t < 0.12) { v[1] -= G * dt * 0.3; this.p = this.p.map((q, i) => q + v[i] * dt); return; }
      const vm = h.was && dt > 0 ? [0, 1, 2].map((i) => clamp((at[i] - h.was[i]) / dt, -60, 60)) : [0, 0, 0]; h.was = [...at]; const fast = min(REEL, 7 + l * 1.6, 6 + h.t * 60), k = 1 - exp(-dt * 7); for (let i = 0; i < 3; i++) v[i] += ((d[i] / (l || 1)) * fast + vm[i] - v[i]) * k; this.turn(atan2(d[0], d[2]), dt, 9); this.tank = min(TANK, this.tank + dt);
      const s = l < fast * dt * 1.2 || l < 0.5; this.p = s ? [...to] : this.p.map((q, i) => q + v[i] * dt); void input;
      if (!s && h.t > 0.5) { // round corners rather than through them
        const o = this.S.push([this.p[0], this.p[1] + 0.8, this.p[2]], 0.4); if (o) for (let i = 0; i < 3; i++) this.p[i] += o.n[i] * o.deep; }
      const g = H.Land.foot(this.p[0], this.p[2]); if (this.p[1] < g) this.p[1] = g;
      if (s) this.arrive(at);
    }
    arrive(at) {
      const n = this.side(), h = this.hook; this.events.push({ kind: 'arrive', who: h.who }); this.v = [0, 0, 0];
      if (n[1] > 0.55) { const f = this.floor([at[0], at[1], at[2]], 0.5, 0.8); if (f && f.n[1] > 0.5) { this.p = [at[0], f.y, at[2]]; this.hook = null; this.v = [0, 0, 0]; this.stand(f); return; } }
      if (this.mantle(at, n)) return; this.mode = 'hang'; this.spot = [...this.p];
    }
    /** Over the edge, if there is one close above. */
    mantle(at, n) { const l = hypot(n[0], n[2]); if (l < 0.3) return false; for (const deep of [0.5, 0.9]) { const x = at[0] - (n[0] / l) * deep, z = at[2] - (n[2] / l) * deep, f = this.S.ray([x, at[1] + 2.1, z], [0, -1, 0], 2.6); if (f && f.n[1] > 0.6 && f.t > 0.05 && !this.S.ray([x, f.at[1] + 0.2, z], [0, 1, 0], 1.1)) { this.let(); this.p = [x, f.at[1], z]; this.stand({ y: f.at[1], n: f.n, who: f.who, bone: f.bone }); this.events.push({ kind: 'up' }); return true; } } return false; }
    hang(dt, input, jump) {
      const n = this.side(); this.yaw = n[1] < -0.5 ? this.yaw : wrap(atan2(-n[0], -n[2])); this.tank = TANK; if (input.y > 0.5 && this.mantle(this.now(this.hook), n)) return;
      if (jump) { const w = this.want(input), dr = this.drift; this.let(); this.mode = 'fall'; this.v = [n[0] * 3 + w[0] * 4 + dr[0], JUMP * 1.15 + dr[1], n[2] * 3 + w[1] * 4 + dr[2]]; this.wait = 12; this.events.push({ kind: 'jump' }); } else if (input.y < -0.5) { const dr = this.drift; this.let(); this.mode = 'fall'; this.v = [n[0] * 1.5 + dr[0], dr[1], n[2] * 1.5 + dr[2]]; }
    }
  }
  H.Walker = Walker; H.makeWalker = (solids, o) => new Walker(solids, o); H.WALK = { RUN, REACH, TANK, TALL };
})();
