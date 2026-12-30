// Hobnail: pushing trailers. What a trailer does when the truck goes backwards, who holds the wheel meanwhile, and where the tail will go.
// No page code, so it also runs in Node (before drive.js).
//
// Pulled, a trailer straightens itself. Pushed, it does the opposite: it goes to the other side than the wheel, and every bend in the
// train grows by itself until something touches. The truck has two pivots, one at each end of the drawbar, and with the wagon a third.
// Two loose pivots so close together cannot be pushed by anybody, so for going back rams hold the turntable of the forge. By hand they pull
// it straight and lock it: what is left is one long trailer, or two with the wagon, and those obey the wheel. The help also steers with
// them: when the bar stands further round than the front wheels can cure, it turns the wheels of the forge until the bar comes back.
//
//   const s = { steer, bar, table, wag, long }        how the train stands, in radians: the front wheels, the bar against the truck, the
//                                                     forge against the bar, the wagon against the forge (null without one), and its length
//   Tow.push(s, ds, dyaw)                             the train after ds metres back, in which the truck turned by dyaw: changes s
//   Tow.rams(s, to, dt)                               the turntable goes towards an angle, as fast as its rams can: changes s
//   Tow.wheel(s, ask), Tow.table(s, ask)              the help: how to steer, and how to turn the table, so that the tail goes where he asks
//                                                     (ask: right is +1)
//   Tow.pace(s, ask, steer)                           how fast the help lets it go (m/s), given where the front wheels are now
//   Tow.path(s, metres, step, ask)                    where the last wheels go, seen from the truck: with the wheel as it is, or with the help
//                                                     if there is an ask: [x, z, which way they point, how far it is folded by then]
//   Tow.bent(s)                                       0 straight, 1 folded up; from about 0.6 on only pulling forward helps
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { clamp } = H.math, { sin, cos, tan, atan, atan2, sqrt, exp, abs, sign, max, PI } = Math;
  /** Metres: the wheelbase of the truck, its back wheels to the hook, the bar, the bar's end to the wheels of the forge, those to the hook for the wagon. */
  const BASE = 4.34, M1 = 1.63, BAR = 1.9, TAIL = 1.35, M2 = 1.82, L1 = BAR + TAIL;
  /** How far each pivot folds before something touches, how fast the rams of the turntable are (radians a second), the front wheels (radians). */
  const FOLD = { bar: 0.96, table: 1.2, wag: 1.25 }, LOCK = 0.7, MOST = 0.56;
  /** How a trailer stands to what pushes it on a steady bend. k: the bend of its own way, 1 / metres; l: its length; m: from the wheels in front to its hook. */
  const lean = (k, l, m) => { if (!k) return 0; const r1 = 1 / abs(k), r0 = sqrt(max(0.01, r1 * r1 + l * l - m * m)); return sign(k) * (atan(l / r1) + atan(m / r0)); };

  function push(s, ds, dyaw) {
    // the hook goes back with the truck and swings to the side, and the wheels of the forge may only roll
    const t = s.bar + s.table, turn = (-ds * sin(-t) - M1 * dyaw * cos(t)) / (BAR * cos(s.table) + TAIL);
    if (s.wag !== null) { const back = ds * cos(t) + M1 * dyaw * sin(-t), w = (-back * sin(-s.wag) - M2 * turn * cos(s.wag)) / s.long; s.wag += w - turn; }
    s.bar += turn - dyaw; return s;
  }
  function rams(s, to, dt) { const g = clamp(clamp(to, -FOLD.table, FOLD.table) - s.table, -LOCK * dt, LOCK * dt), b = (TAIL * g) / (BAR * cos(s.table) + TAIL); if (s.wag !== null) { const w = s.wag - (g - b) * (1 + (M2 * cos(s.wag)) / s.long); if (abs(w) > FOLD.wag * 0.97 && abs(w) > abs(s.wag)) return s; s.wag = w; } s.table += g; s.bar -= b; return s; } // not into the wagon
  /** What the bar should stand at for the way he asks for, and how far round it is instead. */
  function aim(s, ask) {
    let k = -ask * (s.wag === null ? 0.105 : 0.075);
    if (s.wag !== null) { const d = -s.wag, to = lean(k, s.long, M2); k = clamp((sin(d) / s.long + 0.24 * (d - to)) / (1 + (M2 / s.long) * cos(d)), -0.125, 0.125); }
    return lean(k, L1, M1);
  }
  /** The line from the hook to the wheels of the forge, against the truck. Turning the table bends the bar but not this line, so the help steers by it. */
  const kink = (table) => atan2(TAIL * sin(table), BAR + TAIL * cos(table)), line = (s) => s.bar + kink(s.table);
  /** What the front wheels would have to do (the tangent of their angle) to bring that line where it belongs, with the turntable at an angle. */
  const need = (s, ask, table, firm = 0.75) => { const p = line(s), t = p - kink(table) + table, l = BAR * cos(table) + TAIL; return (BASE * (-sin(t) / l - firm * (p + aim(s, ask)))) / (1 + (M1 / l) * cos(t)); };
  const wheel = (s, ask) => clamp(atan(need(s, ask, s.table)), -MOST, MOST);
  /** The rams help when the front wheels alone cannot bring the line back, as far as the wagon behind has room for it. */
  function table(s, ask) { const n = need(s, ask, 0, 0.3), most = s.wag === null ? FOLD.table : clamp(0.9 + sign(n) * s.wag, 0, FOLD.table); return n * line(s) < 0 ? sign(n) * clamp(1.6 * (abs(n) - 0.45), 0, most) : 0; }
  const pace = (s, ask, steer = 0) => { const k = clamp((max(bent(s) - 0.45, (abs(wheel(s, ask) - steer) - 0.12) * 1.2)) / 0.4, 0, 1), g = clamp((abs(table(s, ask) - s.table) - 0.15) / 0.4, 0, 1); return (3.4 - 2.3 * k) * (1 - 0.92 * g); };
  const bent = (s) => max(abs(s.bar + s.table * 0.6) / FOLD.bar, s.wag === null ? 0 : abs(s.wag) / FOLD.wag);
  function path(s, metres, step = 0.4, ask = null) {
    const q = { ...s }, out = [], FINE = 6, ds = step / FINE, dt = ds / 2.4; let x = 0, z = 0, yaw = 0, steer = s.steer; // as if it went at a walk
    for (let d = 0; d <= metres + 1e-6; d += step) {
      const b = yaw + q.bar, t = b + q.table; let px = x - sin(yaw) * M1 - sin(b) * BAR - sin(t) * TAIL, pz = z - cos(yaw) * M1 - cos(b) * BAR - cos(t) * TAIL, w = t; if (q.wag !== null) { w = t + q.wag; px -= sin(t) * M2 + sin(w) * q.long; pz -= cos(t) * M2 + cos(w) * q.long; }
      const f = bent(q); out.push([px, pz, w, f]); if (f >= 1) break;
      for (let i = 0; i < FINE; i++) { rams(q, ask === null ? 0 : table(q, ask), dt); if (ask !== null) steer += clamp((wheel(q, ask) - steer) * (1 - exp(-dt * 9)), -1.08 * dt, 1.08 * dt); const dyaw = (-tan(steer) / BASE) * ds; push(q, ds, dyaw); x -= sin(yaw) * ds; z -= cos(yaw) * ds; yaw += dyaw; }
    }
    return out;
  }
  H.Tow = { BASE, M1, BAR, TAIL, M2, L1, FOLD, LOCK, MOST, push, rams, wheel, table, pace, path, bent, lean, PI };
})();
