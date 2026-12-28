// Full Slew: the road. A closed ribbon in the air that may point any way, upside down included.
// No page code, so it also runs in Node.
//
//   const track = FullSlew.makeTrack(FullSlew.CIRCUITS.carousel);
//   const p = track.at(s);          // the road at s metres: position, forward f, up u, right r, bends, width
//   track.spot(s, x, h);            // the point x metres right of the middle and h metres above the road
//   FullSlew.makeTrack(circuit, true)     // the same road driven the other way; track.key says which of the two it is
//
// A circuit is a list of pieces, driven in order. Angles are degrees, lengths metres, right is positive:
//   { go: 600 }                                 straight on
//   { turn: 90, radius: 420, bank: 40 }         a bend; `climb` metres up or down on the way
//   { hill: 60, over: 800 }                     60 m higher (or lower) after 800 m
//   { loop: 105, shift: 52 }                    a loop of that radius, leaving `shift` metres to the side
//   { roll: 1, over: 760 }                      a corkscrew: turns right over (−1: left)
//   { leap: 0.16 }                              a ramp, a gap with no road, and a landing
//   { home: true }                              the last piece: finds its own way back to the start
// Any piece can carry `pads: [[t, x], …]`, boost pads at t (0 to 1) of its length, x metres from the middle.
//
// Curves ease in and out, so nothing jerks. The two bends of the road at a place are kr, to the right, and ku, towards
// the driver's head, both in radians a metre and both as the car feels them: banking turns some kr into ku, which presses
// the car on the road instead of pushing it sideways.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const STEP = 2; // metres between samples
  const HALF = 16; // half the width of the road
  const DEG = Math.PI / 180;
  // The arc of a leap is what a car does at this speed (m/s) under SPEC.fall in car.js.
  const LEAP = { speed: 262, fall: 60, ramp: 170 };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = (t) => t * t * (3 - 2 * t);
  /** 0 at both ends, 1 in between, with soft shoulders of width r. */
  const swell = (t, r) => ease(clamp(Math.min(t, 1 - t) / r, 0, 1));

  const CIRCUITS = {
    carousel: {
      id: 'carousel',
      name: 'Meridian Bay',
      about: 'A city on the water at dusk. Wide and quick: one loop, one leap, one hairpin.',
      start: [0, 190, 0],
      pieces: [
        { go: 520, pads: [[0.8, 0]] },
        { turn: 75, radius: 420, bank: 34 },
        { hill: 70, over: 560 },
        { turn: 62, radius: 300, bank: 28, pads: [[0.99, 0]] },
        { go: 160 },
        { loop: 112, shift: 56 },
        { go: 200 },
        { turn: -66, radius: 300, bank: 30 },
        { turn: 100, radius: 280, bank: 30, climb: -50 },
        { go: 260, pads: [[0.35, 0]] },
        { leap: 0.17 },
        { go: 130 },
        { turn: 118, radius: 250, bank: 36, climb: -30 },
        { roll: 1, over: 700, pads: [[0.06, 0]] },
        { turn: -52, radius: 330, bank: 28 },
        { turn: 60, radius: 300, bank: 28 },
        { home: true },
      ],
    },
    nightshift: {
      id: 'nightshift',
      name: 'Farside',
      about: 'A moon base under a planet. Tight: two corkscrews, two leaps, no rest.',
      start: [0, 150, 0],
      pieces: [
        { go: 420, pads: [[0.7, 0]] },
        { turn: -84, radius: 280, bank: 30, climb: 40 },
        { turn: 70, radius: 260, bank: 30 },
        { roll: -1, over: 600, pads: [[0.05, 0]] },
        { leap: 0.15 },
        { go: 130 },
        { turn: -128, radius: 240, bank: 38, climb: -40 },
        { go: 200, pads: [[0.3, 0]] },
        { loop: 96, shift: -56 },
        { turn: -76, radius: 300, bank: 32 },
        { turn: 88, radius: 250, bank: 32, climb: 50 },
        { roll: 1, over: 580, pads: [[0.05, 0]] },
        { leap: 0.16 },
        { go: 130 },
        { turn: -112, radius: 250, bank: 36, climb: -30 },
        { go: 240, pads: [[0.5, 0]] },
        { turn: 64, radius: 270, bank: 30 },
        { turn: -92, radius: 260, bank: 32, climb: 35 },
        { home: true },
      ],
    },
    infall: {
      id: 'infall',
      name: 'Infall',
      about: 'A road coiled round a black hole. One long dive, one longer climb.',
      start: [0, 640, 0],
      pieces: [
        { go: 400, pads: [[0.75, 0]] },
        { turn: 200, radius: 410, bank: 44, climb: -150 },
        { go: 170, pads: [[0.6, 0]] },
        { leap: 0.17 },
        { go: 130 },
        { turn: -80, radius: 270, bank: 34, climb: -30 },
        { roll: -1, over: 620, pads: [[0.05, 0]] },
        { turn: 120, radius: 300, bank: 34 },
        { go: 160 },
        { loop: 128, shift: -60 },
        { go: 170, pads: [[0.6, 0]] },
        { turn: 430, radius: 300, bank: 46, climb: 190 },
        { hill: 60, over: 540 },
        { home: true },
      ],
    },
    hadal: {
      id: 'hadal',
      name: 'Hadal',
      about: 'The bottom of an ocean, lit by what lives there. A 200 m plunge, then a long way back up.',
      start: [0, 620, 0],
      pieces: [
        { go: 460, pads: [[0.75, 0]] },
        { turn: -85, radius: 470, bank: 38, climb: -90 },
        { hill: -200, over: 880 },
        { go: 210, pads: [[0.5, 0]] },
        { loop: 128, shift: -60 },
        { go: 210 },
        { turn: -180, radius: 310, bank: 36, climb: 40 },
        { go: 220, pads: [[0.5, 0]] },
        { leap: 0.17 },
        { go: 140 },
        { turn: 80, radius: 400, bank: 32, climb: 50 },
        { roll: 1, over: 640, pads: [[0.05, 0]] },
        { turn: -160, radius: 390, bank: 36, climb: 60 },
        { home: true },
      ],
    },
    thunderhead: {
      id: 'thunderhead',
      name: 'Thunderhead',
      about: 'A lightning farm above a storm. The fastest of them: huge bends, two leaps, a double corkscrew.',
      start: [0, 560, 0],
      pieces: [
        { go: 680, pads: [[0.3, -6], [0.75, 6]] },
        { turn: -200, radius: 590, bank: 50, climb: 40 },
        { go: 320, pads: [[0.55, 0]] },
        { leap: 0.18 },
        { go: 160 },
        { turn: 45, radius: 500, bank: 34 },
        { go: 280, pads: [[0.6, 0]] },
        { leap: 0.16 },
        { go: 180 },
        { turn: -175, radius: 450, bank: 48, climb: -80 },
        { roll: -2, over: 1200, pads: [[0.03, 0]] },
        { turn: -75, radius: 480, bank: 40 },
        { home: true },
      ],
    },
    crucible: {
      id: 'crucible',
      name: 'Crucible',
      about: 'A foundry in the mouth of a volcano. Bends that are never as tight as the last one, two corkscrews, two leaps over the melt.',
      start: [0, 420, 0],
      pieces: [
        { go: 460, pads: [[0.7, 0]] },
        { turn: -115, radius: 390, bank: 32, climb: -40 },
        { turn: -90, radius: 290, bank: 34 },
        { roll: -1, over: 600, pads: [[0.05, 0]] },
        { turn: -155, radius: 330, bank: 38, climb: -70 },
        { go: 200, pads: [[0.5, 0]] },
        { leap: 0.15 },
        { go: 130 },
        { turn: 85, radius: 290, bank: 36 },
        { hill: 100, over: 620 },
        { turn: 125, radius: 400, bank: 32 },
        { roll: 1, over: 580 },
        { go: 170 },
        { leap: 0.15 },
        { go: 130 },
        { turn: 140, radius: 300, bank: 36, climb: 60 },
        { home: true },
      ],
    },
    rime: {
      id: 'rime',
      name: 'Rime',
      about: 'A frozen sea under the northern lights. Seven sweeps, left and right: the one for going sideways.',
      start: [0, 300, 0],
      pieces: [
        { go: 440, pads: [[0.75, 0]] },
        { turn: -145, radius: 330, bank: 30, climb: 30 },
        { turn: 85, radius: 270, bank: 36, climb: -30 },
        { turn: -150, radius: 430, bank: 30, climb: -30 },
        { go: 230, pads: [[0.5, 0]] },
        { leap: 0.17 },
        { go: 160 },
        { turn: 55, radius: 300, bank: 38, climb: -40 },
        { turn: -135, radius: 400, bank: 38, climb: 40 },
        { hill: 60, over: 560 },
        { turn: 55, radius: 360, bank: 30, climb: -30 },
        { turn: -135, radius: 260, bank: 38, climb: 40 },
        { home: true },
      ],
    },
    gloamwood: {
      id: 'gloamwood',
      name: 'Gloamwood',
      about: 'A forest of glowing fungus as tall as towers. Up, down, two loops, a corkscrew: a roller coaster.',
      start: [0, 280, 0],
      pieces: [
        { go: 480, pads: [[0.75, 0]] },
        { hill: 110, over: 620 },
        { turn: -65, radius: 320, bank: 32 },
        { hill: -120, over: 600, pads: [[0.95, 0]] },
        { go: 160 },
        { loop: 96, shift: 56 },
        { go: 260, pads: [[0.5, 0]] },
        { loop: 118, shift: -58 },
        { go: 170 },
        { turn: -180, radius: 290, bank: 36 },
        { hill: 60, over: 520 },
        { leap: 0.16 },
        { go: 140 },
        { turn: 95, radius: 280, bank: 34, climb: -40 },
        { roll: 1, over: 640, pads: [[0.05, 0]] },
        { turn: -105, radius: 320, bank: 32 },
        { home: true },
      ],
    },
  };

  /** How each kind of piece turns: its length and, for t from 0 to 1, [heading rate, pitch, bank, sideways rate]. */
  function shape(p, back) {
    if (p.go) return { L: p.go, f: () => [0, 0, 0, 0] };
    if (p.turn) {
      const r = 0.26;
      const L = (Math.abs(p.turn) * DEG * p.radius) / (1 - r);
      const rise = Math.asin(clamp((p.climb || 0) / (0.5 * L), -0.6, 0.6));
      const way = Math.sign(p.turn);
      return { L, f: (t) => [(way * swell(t, r)) / p.radius, rise * Math.sin(Math.PI * t) ** 2, way * (p.bank || 0) * DEG * swell(t, 0.34), 0], turn: p.turn * DEG };
    }
    if (p.hill) {
      const rise = Math.asin(clamp(p.hill / (0.5 * p.over), -0.8, 0.8));
      return { L: p.over, f: (t) => [0, rise * Math.sin(Math.PI * t) ** 2, 0, 0] };
    }
    if (p.loop) {
      const r = 0.24;
      const L = (2 * Math.PI * p.loop) / (1 - r);
      let pitch = 0;
      let last = 0;
      return {
        L,
        f(t) {
          // Pitch is the running total of an eased bend. Called with t going up from 0.
          if (t < last) pitch = last = 0;
          pitch += (swell((t + last) / 2, r) * (t - last) * L) / p.loop;
          last = t;
          return [0, pitch, 0, (p.shift / L) * 6 * t * (1 - t)];
        },
      };
    }
    if (p.roll) return { L: p.over, f: (t) => [0, 0, p.roll * 2 * Math.PI * ease(t), 0] };
    if (p.leap) {
      const arc = (2 * p.leap * LEAP.speed ** 2) / LEAP.fall;
      const L = arc + 2 * LEAP.ramp;
      return {
        L,
        // The landing begins a little before the arc comes down to it, whichever way it is driven.
        gap: [(LEAP.ramp + arc * (back ? 0.1 : 0.06)) / L, (LEAP.ramp + arc * (back ? 0.94 : 0.9)) / L],
        f(t) {
          const d = t * L;
          const pitch = d < LEAP.ramp ? p.leap * ease(d / LEAP.ramp) : d > L - LEAP.ramp ? -p.leap * ease((L - d) / LEAP.ramp) : p.leap * (1 - (2 * (d - LEAP.ramp)) / arc);
          return [0, pitch, 0, 0];
        },
      };
    }
    throw new Error(`Full Slew: no such piece ${JSON.stringify(p)}`);
  }

  function makeTrack(circuit, back = false) {
    // ------------------------------------------------------------ 1. walk the pieces
    const raw = []; // [x, y, z, up x, up y, up z, gap, piece]
    const marks = []; // pads, in raw samples
    let [x, y, z] = circuit.start;
    let heading = 0;
    const up = (pitch, bank) => {
      const [sh, ch, sp, cp, sb, cb] = [Math.sin(heading), Math.cos(heading), Math.sin(pitch), Math.cos(pitch), Math.sin(bank), Math.cos(bank)];
      return [-sh * sp * cb + ch * sb, cp * cb, ch * sp * cb + sh * sb];
    };
    raw.push([x, y, z, 0, 1, 0, 0, 0]);
    circuit.pieces.forEach((piece, index) => {
      const first = raw.length - 1;
      if (piece.home) {
        goHome(raw, circuit.start, heading, index);
      } else {
        const { L, f, gap, turn } = shape(piece, back);
        const n = Math.round(L / STEP);
        const ds = L / n;
        const from = heading;
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          const [rate, pitch, bank, side] = f(t);
          heading += rate * ds;
          const flat = Math.cos(pitch) * ds;
          x += Math.sin(heading) * flat + Math.cos(heading) * side * ds;
          y += Math.sin(pitch) * ds;
          z += -Math.cos(heading) * flat + Math.sin(heading) * side * ds;
          raw.push([x, y, z, ...up(pitch, bank), gap && t > gap[0] && t < gap[1] ? 1 : 0, index]);
        }
        if (turn) heading = from + turn; // the sum of the steps is off by a hair
      }
      for (const [t, px] of piece.pads || []) marks.push({ i: first + t * (raw.length - 1 - first), x: px });
    });

    if (back) {
      raw.reverse();
      for (const m of marks) Object.assign(m, { i: raw.length - 1 - m.i, x: -m.x });
      // Each stretch between two samples belongs to the piece of its far end.
      for (let i = raw.length - 1; i > 0; i--) raw[i][7] = raw[i - 1][7];
    }

    // ------------------------------------------------------------ 2. even steps, then the frame at each
    const along = [0];
    for (let i = 1; i < raw.length; i++) along.push(along[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1], raw[i][2] - raw[i - 1][2]));
    const length = along[along.length - 1];
    const N = Math.round(length / STEP);
    const step = length / N;
    const P = new Float64Array(N * 3);
    const F = new Float64Array(N * 3);
    const U = new Float64Array(N * 3);
    const R = new Float64Array(N * 3);
    const kr = new Float64Array(N);
    const ku = new Float64Array(N);
    const gap = new Uint8Array(N);
    const piece = new Uint8Array(N);
    for (let i = 0, j = 0; i < N; i++) {
      const s = i * step;
      while (j < raw.length - 2 && along[j + 1] < s) j++;
      const t = clamp((s - along[j]) / (along[j + 1] - along[j] || 1), 0, 1);
      for (let k = 0; k < 3; k++) {
        P[i * 3 + k] = raw[j][k] + (raw[j + 1][k] - raw[j][k]) * t;
        U[i * 3 + k] = raw[j][3 + k] + (raw[j + 1][3 + k] - raw[j][3 + k]) * t;
      }
      gap[i] = raw[j][6] & raw[j + 1][6];
      piece[i] = raw[j + 1][7];
    }
    const wrap = (i) => ((i % N) + N) % N;
    for (let i = 0; i < N; i++) {
      const [a, b, c] = [wrap(i - 1) * 3, wrap(i + 1) * 3, i * 3];
      let [fx, fy, fz] = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
      let l = Math.hypot(fx, fy, fz);
      [fx, fy, fz] = [fx / l, fy / l, fz / l];
      let [ux, uy, uz] = [U[c], U[c + 1], U[c + 2]];
      const d = ux * fx + uy * fy + uz * fz;
      [ux, uy, uz] = [ux - fx * d, uy - fy * d, uz - fz * d];
      l = Math.hypot(ux, uy, uz);
      [ux, uy, uz] = [ux / l, uy / l, uz / l];
      F.set([fx, fy, fz], c);
      U.set([ux, uy, uz], c);
      R.set([fy * uz - fz * uy, fz * ux - fx * uz, fx * uy - fy * ux], c);
    }
    // The bends, over a few samples so that they are smooth.
    const reach = 4;
    for (let i = 0; i < N; i++) {
      const [a, b, c] = [wrap(i - reach) * 3, wrap(i + reach) * 3, i * 3];
      const [dx, dy, dz] = [F[b] - F[a], F[b + 1] - F[a + 1], F[b + 2] - F[a + 2]].map((v) => v / (2 * reach * step));
      kr[i] = dx * R[c] + dy * R[c + 1] + dz * R[c + 2];
      ku[i] = dx * U[c] + dy * U[c + 1] + dz * U[c + 2];
    }
    const pads = marks.map(({ i, x: px }) => {
      const j = Math.floor(i);
      return { s: along[j] + ((along[j + 1] || length) - along[j]) * (i - j), x: px, half: 5, long: 16 };
    });

    // ------------------------------------------------------------ 3. asking about it
    const turnsOf = (s) => ((s % length) + length) % length;
    const mixed = (A, a, b, t, k) => A[a * 3 + k] + (A[b * 3 + k] - A[a * 3 + k]) * t;
    /** The road at s. Pass `out` to fill an object again instead of making a new one. */
    function at(s, out = {}) {
      const q = turnsOf(s) / step;
      const a = Math.floor(q) % N;
      const b = (a + 1) % N;
      const t = q - Math.floor(q);
      out.x = mixed(P, a, b, t, 0);
      out.y = mixed(P, a, b, t, 1);
      out.z = mixed(P, a, b, t, 2);
      for (const [name, A] of [['f', F], ['u', U], ['r', R]]) {
        const v = out[name] || (out[name] = [0, 0, 0]);
        v[0] = mixed(A, a, b, t, 0);
        v[1] = mixed(A, a, b, t, 1);
        v[2] = mixed(A, a, b, t, 2);
      }
      out.kr = kr[a] + (kr[b] - kr[a]) * t;
      out.ku = ku[a] + (ku[b] - ku[a]) * t;
      out.gap = gap[a] === 1;
      out.half = HALF;
      out.piece = piece[a];
      return out;
    }
    const scratch = {};
    function spot(s, px, h = 0) {
      const p = at(s, scratch);
      return [p.x + p.r[0] * px + p.u[0] * h, p.y + p.r[1] * px + p.u[1] * h, p.z + p.r[2] * px + p.u[2] * h];
    }
    // Running totals of kr, so that the mean bend of any stretch is two look-ups.
    const sum = new Float64Array(N + 1);
    for (let i = 0; i < N; i++) sum[i + 1] = sum[i] + kr[i];
    const total = (s) => {
      const q = Math.floor(s / step);
      return Math.floor(q / N) * sum[N] + sum[wrap(q)];
    };
    /** The mean bend to the right between s = a and s = b. */
    const bend = (a, b) => (total(b) - total(a)) / Math.max(1, Math.floor(b / step) - Math.floor(a / step));
    /** Where the road begins again after the gap at s, or s itself when there is road. */
    function afterGap(s) {
      let i = Math.floor(turnsOf(s) / step) % N;
      let on = 0;
      while (gap[i] && on < N) {
        i = (i + 1) % N;
        on++;
      }
      return s + on * step;
    }

    return { circuit, id: circuit.id, back, key: circuit.id + (back ? ':back' : ''), name: circuit.name, length, step, N, half: HALF, pads, at, spot, bend, afterGap, P, F, U, R, kr, ku, gap, piece };
  }

  /** From where the road ends to the start, in one smooth curve that leans into its own bends. */
  function goHome(raw, start, heading, index) {
    const end = raw[raw.length - 1].slice(0, 3);
    const far = Math.hypot(start[0] - end[0], start[1] - end[1], start[2] - end[2]);
    const pull = far * 1.25;
    const v0 = [Math.sin(heading) * pull, 0, -Math.cos(heading) * pull];
    const v1 = [0, 0, -pull];
    // A quintic with no bend at either end.
    const point = (t) => {
      const [t3, t4, t5] = [t ** 3, t ** 4, t ** 5];
      const a = 10 * t3 - 15 * t4 + 6 * t5;
      const b = t - 6 * t3 + 8 * t4 - 3 * t5;
      const c = -4 * t3 + 7 * t4 - 3 * t5;
      return [0, 1, 2].map((k) => end[k] + (start[k] - end[k]) * a + v0[k] * b + v1[k] * c);
    };
    const n = Math.round((far * 1.15) / STEP);
    const points = Array.from({ length: n + 1 }, (_, i) => point(i / n));
    for (let i = 1; i <= n; i++) {
      const [a, b, c] = [points[Math.max(0, i - 2)], points[i], points[Math.min(n, i + 2)]];
      const h0 = Math.atan2(b[0] - a[0], a[2] - b[2]);
      const h1 = Math.atan2(c[0] - b[0], b[2] - c[2]);
      const bend = Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)) / Math.hypot(c[0] - a[0], c[2] - a[2]) / 0.5;
      const bank = clamp(bend * 190, -0.7, 0.7) * swell(i / n, 0.12);
      raw.push([...b, Math.cos(h0) * Math.sin(bank), Math.cos(bank), Math.sin(h0) * Math.sin(bank), 0, index]);
    }
  }

  Object.assign(FS, { CIRCUITS, makeTrack, STEP, HALF });
})();
