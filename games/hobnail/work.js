// Hobnail: how machines handle goods: the cutting, lifting and lowering of logs in Tallwood, and the loading of trucks. No page
// code, so it also runs in Node (after rope.js and chain.js, with the models).
//
//   Hobnail.wood()      where the work in the wood is: { stages, boughs, stores }, made once. PLACES.wood says near which places
//   Hobnail.WORK        what each machine does, as life.js wants it: DO (each step) and MOVE (instead of its own way to move)
//
// A Dawdle goes hand over hand along a grafted bough. Where its hands are follows from how far along it is and from nothing else, so
// it can go back the way it came, and a hand that holds never slides (tested). It stops at every 1.5 m, where all four hold on. It
// shuts its ring round the limb that has grown, cuts, and lets the log down onto a heap. A Longhorn lifts logs with its crane: the arm
// is worked out from where the log lies. A Stage takes logs off the trams of the ropeway and sends them down its chain, or the other
// way round. Each job is a generator: it does a little every step and goes on where it was.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, PI, min, max, abs, hypot, floor, round, sqrt, atan2, acos } = Math, TAU = PI * 2, RAD = PI / 180;
  const soft = (k) => { k = min(1, max(0, k)); return k * k * (3 - 2 * k); }, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => atan2(sin(a), cos(a));
  /** The turn between two logs, which look the same from both ends: -90 to 90 degrees. */
  const lined = (a) => wrap(2 * a) / 2;

  // ------------------------------------------------------------------ where everything stands
  /** The chain of a Stage, in its own metres: where a log on it lies when the chain has run v metres. */
  const chainAt = (v) => [13.4 + 0.669 * (0.5 + v) + 0.744 * 1.1, -28.4 - 0.744 * (0.5 + v) + 0.669 * 1.1], CRADLE = [0.1, -24.6];
  let made = null;
  function wood() {
    if (made) return made; const P = H.PLACES.wood, L = H.Land, rope = H.rope(), stores = [], way = globalThis.HobnailModels.bough.way;
    const stages = P.stages.map((o) => {
      let u = 0, d = 1e9; for (let i = 0; i < rope.L; i++) { const p = rope.at(i), l = hypot(p.x - o.near[0], p.z - o.near[1]); if (l < d) { d = l; u = i; } }
      const p = rope.at(u), yaw = p.yaw + (o.flip ? PI : 0), c = cos(yaw), s = sin(yaw), at = (x, z = 0) => [p.x + x * c + z * s, p.z - x * s + z * c]; let foot = 61.4; for (let v = 20; v < 61.4; v += 0.2) { const [x, y] = chainAt(v); if (p.y + y - 1.1 < L.plain(...at(x))) { foot = v; break; } }
      return { ...o, u, x: p.x, y: p.y, z: p.z, yaw, at, foot, world: ([x, y], z = 0) => { const q = at(x, z); return [q[0], p.y + y, q[1], yaw]; } };
    });
    const boughs = P.boughs.map((o) => { const c = cos(o.yaw), s = sin(o.yaw), y = L.plain(o.x, o.z), on = (z) => { const k = clamp((z + 60) / 2, 0, 59.999), i = floor(k), f = k - i, a = way[i], b = way[i + 1]; return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f]; }; return { ...o, y, on, at: (x, h, z) => [o.x + x * c + z * s, y + h, o.z - x * s + z * c] }; });
    for (const o of P.heaps) { let at = o.at; if (o.bough !== undefined) { const b = boughs[o.bough], q = b.at(b.on(b.drop)[0], 0, b.drop); at = [q[0], q[2]]; } stores.push({ id: o.id, good: 'log', town: o.town, cap: o.cap, first: o.first, x: at[0], z: at[1], yaw: o.turn * RAD }); }
    return (made = { stages, boughs, stores, stage: (id) => stages.find((q) => q.id === id) });
  }

  // ------------------------------------------------------------------ jobs
  /** For T seconds: f(k) with k from 0 to 1, soft at both ends. */
  function* over(a, T, f) { let t = 0; while (t < T) { t = min(T, t + a.dt); f(soft(t / T), t); yield; } }
  function* rest(a, T) { for (let t = 0; t < T; t += a.dt) yield; }
  /** Runs a job of an actor, step by step. */
  const run = (a, dt, job) => { a.dt = dt; if (!a.job) a.job = job(a); if (a.job.next().done) a.job = null; };
  const glide = (a, name, to, T) => { const from = a.rig.get(name); return over(a, T, (k) => a.rig.set(name, from + (to - from) * k)); };

  // ------------------------------------------------------------------ the arms of cranes
  /** Two links in a plane that have to reach (h, y), bent upwards: the angles of both, or null. */
  function reach(h, y, a, b) { const d = clamp(hypot(h, y), abs(a - b) + 0.01, a + b - 0.01), f = atan2(y, h) + acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)); return [f, atan2(y - a * sin(f), h - a * cos(f))]; }
  /** The crane of a Longhorn: it turns about (0, 0, 5.4), its rest pose reaches back. c: [turn, how far out, how high, which way the
   *  log lies], for the middle of a log in its grab. */
  const PIN = [11, 5.4], BOOM = hypot(6.6, 6), STICK = hypot(3.98, 9.8), B0 = atan2(6.6, 6), S0 = atan2(-3.98, 9.8);
  const cyl = (p, lie) => [atan2(-p[0], -(p[2] - PIN[1])), hypot(p[0], p[2] - PIN[1]), p[1], lie];
  function crane(a, c) {
    a.arm = c; const y = c[2] + 2.6 - PIN[0], d = hypot(c[1], y), long = clamp(d * 0.74, STICK, STICK + 7), [f, g] = reach(c[1], y, BOOM, long), b = (f - B0) / RAD, s = (g - f - (S0 - B0)) / RAD;
    a.rig.set('crane', c[0] / RAD); a.rig.set('boom', b); a.rig.set('stick', s); a.rig.set('reach', long - STICK); a.rig.set('hang', -(b + s)); a.rig.set('rotor', wrap(c[3] - c[0]) / RAD);
  }
  const RACK = [[-0.98, 9.42, -8], [0.98, 9.44, -8], [0, 11.02, -8]], grab = (a, k) => { a.rig.set('grab left', 44 * k); a.rig.set('grab right', -44 * k); };
  const swing = (a, to, T) => { const c = [...a.arm]; return over(a, T, (k) => crane(a, c.map((v, i) => v + (to[i] - v) * k))); };
  const racks = (a) => { for (let i = 0; i < 3; i++) a.rig.set(`log ${i + 1}`, a.has > i ? 1 : 0); };
  /** One log from here to there; both are the middle of a log in the machine's own metres, and which way it lies. */
  function* carry(a, from, to, got, gone) {
    const high = (c, y) => [c[0], c[1], y, c[3]], A = cyl(...from), B = cyl(...to), lift = 15.6; if (a.arm[2] < lift - 0.5) yield* swing(a, high(a.arm, lift), 1.4);
    yield* over(a, 0.5, (k) => grab(a, k)); yield* swing(a, high(A, max(lift - 3, A[2] + 2.5)), 0.6 + abs(A[0] - a.arm[0]) * 1.5); yield* swing(a, A, 0.7 + abs(a.arm[2] - A[2]) * 0.13); yield* over(a, 0.5, (k) => grab(a, 1 - k)); got(); a.rig.set('held', 1); yield* rest(a, 0.3);
    yield* swing(a, high(A, lift), 0.7 + (lift - A[2]) * 0.16); yield* swing(a, high(B, lift), 0.8 + abs(B[0] - A[0]) * 2.2); yield* swing(a, B, 0.8 + (lift - B[2]) * 0.17); yield* over(a, 0.5, (k) => grab(a, k)); a.rig.set('held', 0); gone(); yield* swing(a, high(B, min(lift, B[2] + 2.5)), 0.7);
  }
  /** What a Longhorn does while it stands beside a heap: it fills its rack, or empties it. It leaves room if the next heap is higher. */
  function* serve(a) {
    const S = a.life.chain.stores, st = S[a.stop.at], load = a.stop.load, full = a.stop.more && S[a.stop.more].have > st.have + 1 ? 1 : 3, slot = (s) => [a.local([s.x, s.y + 1.05, s.z]), lined(s.yaw - a.yaw)]; let t = 0;
    while (load ? a.has < full && t < (a.stop.more ? 8 : a.has ? 40 : 75) : a.has > 0 && t < 150) {
      const i = load ? st.hold() : st.book(); if (i < 0) { t += a.dt; a.wait = 1; yield; continue; } t = 0; const s = st.slots[i], other = [RACK[load ? a.has : a.has - 1], 0];
      const job = load ? carry(a, slot(s), other, () => st.take(i), () => { a.has++; racks(a); }) : carry(a, other, slot(s), () => { a.has--; racks(a); }, () => { const [x, y, z] = a.world(a.rig.at('held', [0, 9.97, -10.4])); st.fill(i, [x, y, z, a.yaw + (a.arm[3])], 0.4); });
      for (;;) { a.wait = 1; if (job.next().done) break; yield; }
    }
    const park = [0, 13.4, a.has ? 13.4 : 11.4, 0]; const job = (function* () { yield* swing(a, [a.arm[0], a.arm[1], 15.6, a.arm[3]], 1); yield* swing(a, [0, 13.4, 15.6, 0], 0.8 + abs(a.arm[0]) * 1.8); yield* swing(a, park, 1); yield* over(a, 0.4, (k) => grab(a, 1 - k)); })(); for (;;) { a.wait = 1; if (job.next().done) break; yield; } a.wait = 0.1;
  }

  // ------------------------------------------------------------------ hand over hand
  const S = 6, HOLD = 0.78, SPEED = 0.62, CUT = -12;
  /** Where hand k holds, or is on its way to, when the body is s metres along: { f: metres along the bough, up: 0 to 1, open } */
  function hand(l, s) { const a = s / S + l.phase, n = floor(a), q = a - n, home = l.ankle[2] > 0 ? 16 : -16, at = (m) => (m - l.phase + HOLD / 2) * S + home; if (q < HOLD) return { f: at(n), up: 0 }; const k = (q - HOLD) / (1 - HOLD); return { f: at(n) + S * soft((k - 0.18) / 0.64), up: sin(PI * k) ** 0.7, k }; }
  /** It faces the way the bough comes from (-z), so that its saw is at the limb: along = -z. */
  function cling(a) {
    const B = a.bough, z = a.spot, f = B.on(z + 16), b = B.on(z - 16), m = B.on(z), x = (f[0] + b[0] + m[0]) / 3, y = (f[1] + b[1] + m[1]) / 3, w = B.at(x, y, z); a.x = w[0]; a.z = w[2]; a.yaw = B.yaw + PI + sin(a.t * 0.31) * 0.006; a.y = w[1] + sin(a.t * 0.8) * 0.04; a.pitch = (f[1] - b[1]) / 32 * 0.8; a.roll = sin(a.t * 0.43) * 0.006 + (a.sway || 0); a.place(); a.short = 0; let sway = 0;
    a.hands = a.rig.legs.map((l, k) => {
      const h = hand(l, -z), q = B.on(-h.f), side = l.ankle[0] > 0 ? -1 : 1, p = B.at(q[0] + side * (q[2] + 1.75 + h.up * 2.6), q[1] - 0.6 + h.up * 1.5, -h.f); sway += side * h.up; a.short = max(a.short, a.rig.plant(k, a.local(p), 0)); a.rig.set(`${l.name} claws`, (l.ankle[0] > 0 ? -46 : 46) * soft(h.up * 1.6)); return { at: p, up: h.up };
    }); a.sway = (a.sway || 0) + (sway * 0.012 - (a.sway || 0)) * min(1, (a.dt || 0) * 1.5);
  }
  function* go(a, to) { to = round(to / 1.5) * 1.5 - 0.09; while (abs(to - a.spot) > 0.004) { const d = to - a.spot, v = min(SPEED, sqrt(0.5 * abs(d)) + 0.02); a.pace = v; a.spot += clamp(d, -v * a.dt, v * a.dt); yield; } a.spot = to; a.pace = 0; }
  /** The ring at the end of the saw's arm: p is where its middle goes, in the machine's own metres; it faces along the machine. */
  const SAW = [-2.9, -31, 11.6], SB = hypot(8.8, 4.1), SA = hypot(6.4, 4.3), SB0 = atan2(4.1, 8.8), SA0 = atan2(-4.3, 6.4), PARK = [-3.3, -35.6, 26.2];
  function ring(a, p, open) {
    a.tip = p; const x = p[0] - SAW[0], z = p[2] - SAW[2], d = hypot(x, z), t = atan2(x, z) + Math.asin(clamp(0.6 / d, -1, 1)), [f, g] = reach(sqrt(d * d - 0.36), p[1] + 4.1 - SAW[1], SB, SA), b = -(f - SB0) / RAD, s = -(g - f - (SA0 - SB0)) / RAD;
    a.rig.set('saw turn', t / RAD); a.rig.set('saw boom', b); a.rig.set('saw arm', s); a.rig.set('cutter', -(b + s)); a.rig.set('cutter turn', -t / RAD); a.rig.set('ring left', 50 * open); a.rig.set('ring right', -50 * open);
  }
  const moveRing = (a, p, o0, o1, T) => { const q = [...a.tip]; return over(a, T, (k) => ring(a, q.map((v, i) => v + (p[i] - v) * k), o0 + (o1 - o0) * k)); };
  const tongs = (a, k) => { for (const n of ['fore', 'aft']) { a.rig.set(`tong ${n} left`, 40 * k); a.rig.set(`tong ${n} right`, -40 * k); } };
  function* dawdle(a) {
    const B = a.bough, chain = a.life.chain, st = chain.stores[a.heap], tree = a.tree;
    if (!a.has) {
      a.bound = ''; a.empty = 'It goes to the limb that has grown back'; yield* go(a, CUT); a.empty = 'It waits for the limb to grow'; while (tree.rig.get('limb') < 1) yield; a.empty = 'It cuts a limb';
      const [lx, ly, lz] = tree.model.limb, at = () => a.local(B.at(lx, ly, lz - 21.8)), up = (p, h) => [p[0], p[1] + h, p[2]]; yield* moveRing(a, up(at(), 4.6), 0, 1, 4); yield* moveRing(a, at(), 1, 1, 2.2); yield* over(a, 1.4, (k) => ring(a, at(), 1 - k)); yield* over(a, 1.5, (k) => tongs(a, k));
      a.cutting = true; yield* over(a, 7, () => ring(a, at(), 0)); a.cutting = false; tree.rig.set('limb', 0); tree.cut = 0; const log = chain.log(), yaw = B.yaw, put = (z, h) => { const p = B.at(lx, ly - 1.05 + h, z); log.x = p[0]; log.y = p[1]; log.z = p[2]; log.yaw = yaw; }; put(lz - 11, 0); a.hot = B.at(lx, ly, lz - 22);
      const end = a.spot; yield* over(a, 1.6, (k) => ring(a, at(), k)); { const p = a.tip; yield* over(a, 5, (k) => { ring(a, up(p, 5 * soft(k * 2)).map((v, i) => v + (PARK[i] - v) * soft(k * 1.6 - 0.6)), 1 - k); const h = a.y - 40.4 - (B.y + ly - 1.05); put(lz - 11 + (end - lz + 11) * k, h * k); }); }
      yield* over(a, 1.2, (k) => tongs(a, 1 - k)); log.size = 0; a.has = 1; a.rig.set('log', 1);
    }
    a.bound = 'the heap below'; yield* go(a, B.drop); let i; while ((i = st.book()) < 0) yield; const s = st.slots[i], turn = lined(s.yaw - a.yaw) / RAD, low = s.y + 1.05 - (a.y - 39.35), T = 2 + abs(low) / 2.4;
    yield* over(a, T, (k) => { a.rig.set('winch', low * k); a.rig.set('swivel', turn * soft(k * 2.2 - 0.3)); }); yield* over(a, 1.2, (k) => tongs(a, k)); a.has = 0; a.rig.set('log', 0); { const p = a.world(a.rig.at('swivel', [0, -40.4, 0])); st.fill(i, [p[0], p[1], p[2], a.yaw + turn * RAD], 1.1); }
    yield* rest(a, 0.8); yield* over(a, T * 0.7, (k) => { a.rig.set('winch', low * (1 - k)); a.rig.set('swivel', turn * (1 - k)); tongs(a, 1 - k); });
  }

  // ------------------------------------------------------------------ the Stage, and the trams that stop over it
  function* stage(a) {
    const { chain } = a.life, W = a.stage, st = chain.stores[W.id === 'east' ? 'topple' : 'west'], foot = W.foot, roll = function* (from, to, T) { const l = chain.log(); yield* over(a, T, (k) => { l.x = from[0] + (to[0] - from[0]) * k; l.y = from[1] - 1.05 + (to[1] - from[1]) * k; l.z = from[2] + (to[2] - from[2]) * k; l.yaw = from[3] + lined(to[3] - from[3]) * k; }); l.size = 0; };
    if (W.id === 'east') { // down: from the tram to the heap
      while (!a.laid) yield; const i = st.book(); if (i < 0) { yield; return; } yield* rest(a, 1.6); a.laid = 0; a.rig.set('laid log', 0); yield* roll(W.world(CRADLE), W.world(chainAt(0)), 2.6); a.rig.set('chain', 0); a.rig.set('log', 1); yield* glide(a, 'chain', foot, 11); a.rig.set('log', 0); st.fill(i, ((p) => [p[0], p[1] - 1.05, p[2], p[3]])(W.world(chainAt(foot))), 2.4); yield* glide(a, 'chain', 0, 5);
    } else { // up: from the heap to the tram
      if (a.laid) { yield; return; } if (a.rig.get('chain') < foot) yield* glide(a, 'chain', foot, 5); let i; while ((i = st.hold()) < 0) yield; const s = st.take(i); yield* roll([s.x, s.y + 1.05, s.z, s.yaw], W.world(chainAt(foot)), 2.6); a.rig.set('log', 1); yield* glide(a, 'chain', 0, 11); a.rig.set('log', 0); yield* roll(W.world(chainAt(0)), W.world(CRADLE), 2.6); a.laid = 1; a.rig.set('laid log', 1);
    }
  }
  const jaws = (a, k) => { for (const n of ['back', 'front']) { a.rig.set(`tong ${n} left`, 38 * k); a.rig.set(`tong ${n} right`, -38 * k); } };
  /** A tram over a Stage: down in the east, up in the west. */
  function* tram(a) {
    const s = a.stop.of, load = a.stop.load, show = () => { for (let i = 0; i < 3; i++) a.rig.set(`log ${i + 1}`, a.has > i ? 1 : 0); }; let t = 0; const job = (function* () {
      yield* rest(a, 1.5); while (s && (load ? a.has < 3 && t < 55 : a.has > 0 && t < 90)) { if (load ? !s.laid : s.laid) { t += a.dt; yield; continue; } yield* over(a, 1, (k) => jaws(a, k)); if (load) { s.laid = 0; s.rig.set('laid log', 0); a.has++; } else { a.has--; s.laid = 1; s.rig.set('laid log', 1); } show(); yield* over(a, 1, (k) => jaws(a, 1 - k)); }
      yield* rest(a, 1);
    })(); for (;;) { a.wait = 1; if (job.next().done) break; yield; } a.wait = 0.1;
  }

  /** A Hauler tips its ore at the quay, and is filled at the mine. A load is two heaps. */
  function* truck(a) {
    const st = a.life.chain.stores[a.stop.tip ? 'rimside ore' : 'cut ore'], I = []; let t = 0; const job = (function* () {
      while (t < 90 && (a.stop.tip ? a.has : !a.has) && (a.stop.tip ? st.room : st.have) < 2) { t += a.dt; yield; } if (t >= 90 || (a.stop.tip ? !a.has : a.has)) return; for (let i = 0; i < 2; i++) I.push(a.stop.tip ? st.book() : st.hold());
      if (a.stop.tip) { yield* glide(a, 'tip', -46, 6); a.has = 0; const p = a.world([0, 1, -27]); I.forEach((i, k) => st.fill(i, [p[0], p[1] - 0.5, p[2], 0], 2.5 + k)); yield* glide(a, 'load', 0, 4); yield* rest(a, 1); yield* glide(a, 'tip', 0, 6); }
      else { a.has = 1; for (const i of I) { const k = a.rig.get('load'); st.take(i); yield* over(a, 6, (e) => a.rig.set('load', k + 0.5 * e)); } }
    })(); for (;;) { a.wait = 1; if (job.next().done) break; yield; } a.wait = 0.1;
  }

  const DO = {
    hauler(a, t, dt) { if (!a.ready) { a.ready = true; a.rig.set('load', a.has); } if (a.fresh || a.job) { a.fresh = false; run(a, dt, truck); } },
    longhorn(a, t, dt) { if (!a.arm) { racks(a); a.rig.set('held', 0); a.has0 = a.has; crane(a, [0, 13.4, a.has ? 13.4 : 11.4, 0]); grab(a, 0); } a.rig.set('dish', t * 0.08); a.rig.set('blade', a.pace > 0.3 ? 30 : 12); if (a.fresh || a.job) { a.fresh = false; run(a, dt, serve); } const n = (a.stops || []).find((s) => (a.has > 0) !== !!s.load); a.bound = a.has && n ? n.name : ''; },
    dawdle(a, t, dt) { if (!a.tip) { ring(a, [...PARK], 0); tongs(a, 0); a.rig.set('log', a.has); } run(a, dt, dawdle); a.rig.set('cab turn', 12 + 16 * sin(t * 0.23)); a.rig.set('cab lift', 4 * sin(t * 0.17)); a.rig.set('cab level', -4 * sin(t * 0.17)); a.rig.set('dish', t * 0.07); a.rig.set('fan left', t * 1.6); a.rig.set('fan right', -t * 1.6); const w = a.rig.get('winch') / 5; a.rig.set('drum', w); a.rig.set('drum aft', -w); a.rig.set('radiator left', -8 + 6 * sin(t * 0.11)); a.rig.set('radiator right', 8 - 6 * sin(t * 0.11)); },
    bough(a, t, dt) { if (a.cut === undefined) { a.cut = 1; a.rig.set('limb', 1); } if (a.cut < 1) { a.cut = min(1, a.cut + dt / 150); a.rig.set('limb', a.cut); a.rig.pose(); } },
    stage(a, t, dt) { if (a.laid === undefined) { a.laid = 0; a.rig.set('laid log', 0); a.rig.set('log', 0); a.rig.set('chain', a.stage.id === 'west' ? a.stage.foot : 0); } const was = a.rig.get('chain'); run(a, dt, stage); a.sheave = (a.sheave || 0) + (a.rig.get('chain') - was) / 3.1; a.rig.set('sheave', a.sheave); },
    ropewalk(a, t, dt) { if (a.shown !== true) { a.shown = true; for (let i = 0; i < 3; i++) a.rig.set(`log ${i + 1}`, a.has > i ? 1 : 0); jaws(a, 0); } a.bound = a.has ? 'Topple' : ''; if (a.fresh || a.job) { a.fresh = false; run(a, dt, tram); } },
  };
  const MOVE = { dawdle: cling };
  Object.assign(H, { wood, WORK: { DO, MOVE, hand, S, HOLD, chainAt } });
})();
