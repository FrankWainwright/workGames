// Eyesore: the rules. No page code, so this also runs in Node (load games/_shared/library/core.js first).
//
// You are a speck in a giant eye, going round its pupil. The eye clenches: rings of plates close in on you, and every ring
// has a way through. Stay in long enough and the eye blinks.
//
//   const G = Eyesore.makeRun({ eye: 0, temper: 'awake', seed: 7, on: (name, data) => {} });
//   G.step({ turn: 1, lunge: false });      // one step of DT seconds. turn is -1 to 1, lunge is true for one step
//
// A ring is known only by when it arrives (`at`, in seconds) and which of its lanes are open, solid or glass. How far away
// it looks is up to the picture: distance = (at - G.t) * G.v. So nothing drawn can change what is fair.
//
//   solid   kills when it arrives, and is a wall beside you while it goes past
//   glass   the same, unless you are lunging: then the whole ring bursts
//   open    the way through
//
// `sore` runs from 0 to 100. It creeps up by itself, and faster for a close shave, a late dodge and a burst ring. At 25, 50
// and 75 everything on the screen bursts and the eye tries something else (the next of its four phases). At 100 it blinks.
//
// Patterns (PATTERNS) are written in lanes and beats. They never say how much time there is to get to the next gap: `ring`
// works that out from the worst place the last ring may have left you in, so no pattern can ask for the impossible, at any
// number of lanes, tempo or temper. t-eyesore-rules.cjs checks that with exact arithmetic.
(() => {
  'use strict';
  const EY = (globalThis.Eyesore = globalThis.Eyesore || {});
  const L = globalThis.WorkGames.library;
  const TAU = Math.PI * 2;
  const mod = (a, m) => ((a % m) + m) % m;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  const DT = 1 / 240;
  const SPIN = 8.4; // radians a second: once round in three quarters of a second
  const SKIN = 0.085; // radians: hit a plate this close to its end and you slip round it
  const GRAZE = 0.2; // radians: this close to an end is a close shave
  const LATE = 0.16; // seconds: still behind a plate this long before it lands, and then not, is a late dodge
  const LUNGE = { time: 0.2, reach: 0.1, miss: 0.3, wait: 0.12 }; // how long, how far ahead, the price of a miss, how early counts
  const THIN = 34; // how thick a plate is, in the units the picture is drawn in
  const EASE = 0.3; // seconds from one side of the ring to the other when it turns inside out
  const STREAK = 2.6; // seconds before a streak is forgotten
  const PASSIVE = 100 / 90; // sore a second for only staying alive
  const GAIN = { graze: 0.4, late: 0.8, smash: 1.5 };

  /** How fast the whole eye runs. Your own speed never changes. */
  const TEMPERS = {
    drowsy: { name: 'Drowsy', pace: 0.8 },
    awake: { name: 'Awake', pace: 1 },
    furious: { name: 'Furious', pace: 1.2 },
  };

  // ================================================================ patterns
  // b.n lanes, r dice. b.ring(open, { glass, turn, gap, all }) puts a ring as soon as it is fair. Both are lists of lanes.
  const seq = (n) => Array.from({ length: n }, (_, i) => i);
  const PATTERNS = {
    /** One gap at a time, anywhere. */
    gates(b, r) {
      for (let i = 0, k = r.int(2, 4); i < k; i++) b.ring([b.away(r, 1)]);
    },
    /** From one side to the other and back. */
    ladder(b, r) {
      let g = b.any(r);
      for (let i = 0, k = r.int(3, 4); i < k; i++) {
        b.ring([g]);
        g += b.half;
      }
    },
    /** The gap walks round, one lane at a time. */
    stairs(b, r) {
      const d = r.sign();
      let g = b.any(r);
      for (let i = 0, k = r.int(5, 8); i < k; i++) b.ring([(g += d)]);
    },
    /** Two one way, one back. */
    stagger(b, r) {
      const d = r.sign();
      let g = b.any(r);
      for (const s of [1, 1, -1, 1, 1, -1, 1].slice(0, r.int(5, 7))) b.ring([(g += s * d)]);
    },
    /** Every other lane, and then the others. */
    comb(b, r) {
      const even = seq(b.n).filter((i) => i % 2 === 0 && !(b.n % 2 && i === b.n - 1));
      const odd = seq(b.n).filter((i) => i % 2 === 1);
      const s = r.int(0, b.n - 1);
      for (let i = 0, k = r.int(3, 6); i < k; i++) b.shut((i % 2 ? odd : even).map((x) => x + s));
    },
    /** Half the ring, and then the other half. */
    halves(b, r) {
      let g = b.any(r);
      for (let i = 0, k = r.int(3, 5); i < k; i++) {
        b.shut(seq(b.half).map((x) => g + x));
        g += b.half;
      }
    },
    /** Half the ring three times in a row: a swipe of claws. */
    claws(b, r) {
      let g = b.any(r);
      for (let i = 0, k = r.int(2, 4); i < k; i++) {
        const side = seq(Math.max(b.half, b.n - 2)).map((x) => g + x);
        b.shut(side);
        b.shut(side, { gap: 0.25, close: true });
        b.shut(side, { gap: 0.25, close: true });
        g += b.half;
      }
    },
    /** The same gap twice, and then a jump. */
    butt(b, r) {
      for (let i = 0, k = r.int(2, 3); i < k; i++) {
        const g = b.away(r, 2);
        b.ring([g]);
        b.ring([g], { gap: 0.5, close: true });
      }
    },
    /** A gap that turns while it comes. */
    whirl(b, r) {
      const d = r.sign();
      for (let i = 0, k = r.int(2, 4); i < k; i++) b.ring([b.away(r, 1)], { turn: d * (i % 2 ? -1 : 1) * r.range(0.9, 1.6) });
    },
    /** Two gaps, opposite each other, turning. */
    mill(b, r) {
      const d = r.sign();
      let g = b.any(r);
      for (let i = 0, k = r.int(3, 5); i < k; i++) {
        b.ring([g, g + b.half], { turn: d * 1.2 });
        g += d;
      }
    },
    /** A few plates at a time, but one of them always where you are. */
    hail(b, r) {
      for (let i = 0, k = r.int(5, 9); i < k; i++) {
        const at = b.any(r);
        b.shut(seq(Math.max(1, b.half - 1)).map((x) => at + x));
      }
    },
    /** Two lanes between long walls, with plates to swerve round. */
    alley(b, r) {
      b.alley(b.any(r), r.int(3, 5), r.sign());
    },
    /** A closed ring with one lane of glass. */
    crack(b, r) {
      for (let i = 0, k = r.int(1, 2); i < k; i++) b.ring([], { glass: [b.away(r, i ? 1 : 0)] });
    },
    /** A closed ring, half of it glass: to find out what glass is for. */
    pane(b, r) {
      const g = b.any(r);
      b.ring([], { glass: seq(b.half).map((i) => g + i) });
    },
    /** The same glass lane again and again. */
    knock(b, r) {
      const g = b.any(r);
      for (let i = 0, k = r.int(2, 3); i < k; i++) b.ring([], { glass: [g], gap: 1 });
    },
    /** Rings made of nothing but glass. */
    drum(b, r) {
      for (let i = 0, k = r.int(3, 4); i < k; i++) b.ring([], { glass: seq(b.n), gap: 1 });
    },
    /** A gap far away, or glass close by. */
    dare(b, r) {
      for (let i = 0, k = r.int(1, 2); i < k; i++) {
        const near = b.any(r);
        b.ring([near + b.half], { glass: [near] });
      }
    },
  };

  // ================================================================ the six eyes
  // bpm: rings land on beats and half beats. A phase:
  //   n lanes. v how fast plates come (picture units a second). tight: how much more time than needed there is for a move
  //   (1 is none). rest: seconds on top. air: beats between patterns. mix: which patterns, twice for twice as often.
  //   view: how the picture turns: v radians a second, every [least, most] beats it changes its mind, whip how far it jerks.
  //   And how it looks: poly 0 round to 1 straight edges, swirl, dilate (the pupil grows and takes away your view), ink.
  //   flip: every so many patterns the eye turns inside out, and plates come from the middle.
  const EYES = [
    {
      id: 'hazel', name: 'Hazel', bpm: 126, line: 'Only human. Start here.',
      phases: [
        { n: 5, v: 230, tight: 1.9, rest: 0.26, air: 1, mix: ['gates', 'gates', 'halves', 'pane'], view: { v: 0.35, every: [12, 16] } },
        { n: 5, v: 245, tight: 1.75, rest: 0.22, air: 1, mix: ['gates', 'stairs', 'pane', 'dare', 'halves'], view: { v: 0.6, every: [8, 14] } },
        { n: 6, v: 260, tight: 1.65, rest: 0.19, air: 0.5, mix: ['stairs', 'comb', 'gates', 'drum', 'dare'], view: { v: 0.85, every: [8, 12] } },
        { n: 6, v: 275, tight: 1.55, rest: 0.17, air: 0.5, mix: ['ladder', 'stairs', 'alley', 'drum', 'knock', 'comb'], view: { v: 1.1, every: [6, 10] } },
      ],
    },
    {
      id: 'tom', name: 'Tom', bpm: 138, line: 'A cat. Three claws at a time, and no warning.',
      phases: [
        { n: 4, v: 265, tight: 1.65, rest: 0.18, air: 1, mix: ['claws', 'claws', 'gates', 'crack'], view: { v: 0.5, every: [4, 8], whip: TAU / 4 } },
        { n: 4, v: 285, tight: 1.55, rest: 0.16, air: 0.5, mix: ['claws', 'stairs', 'dare', 'ladder'], view: { v: 0.8, every: [4, 8], whip: TAU / 4 } },
        { n: 5, v: 300, tight: 1.5, rest: 0.15, air: 0.5, mix: ['claws', 'stagger', 'knock', 'comb', 'dare'], view: { v: 1, every: [4, 6], whip: TAU / 4 } },
        { n: 4, v: 320, tight: 1.42, rest: 0.14, air: 0.5, mix: ['claws', 'claws', 'ladder', 'alley', 'drum'], view: { v: 1.2, every: [4, 6], whip: TAU / 2 } },
      ],
    },
    {
      id: 'billy', name: 'Billy', bpm: 132, line: 'A goat. Rings that spin, and butt you twice.',
      phases: [
        { n: 6, v: 260, tight: 1.6, rest: 0.18, air: 1, mix: ['butt', 'whirl', 'mill', 'crack'], view: { v: 0.7, every: [4, 6] } },
        { n: 6, v: 280, tight: 1.52, rest: 0.16, air: 0.5, mix: ['butt', 'whirl', 'stairs', 'dare', 'mill'], view: { v: 1, every: [4, 6] } },
        { n: 7, v: 295, tight: 1.48, rest: 0.14, air: 0.5, mix: ['whirl', 'stagger', 'mill', 'knock', 'hail'], view: { v: 1.3, every: [4, 6] } },
        { n: 6, v: 315, tight: 1.4, rest: 0.13, air: 0.5, mix: ['butt', 'whirl', 'ladder', 'drum', 'alley'], view: { v: 1.6, every: [4, 6] } },
      ],
    },
    {
      id: 'inky', name: 'Inky', bpm: 116, line: 'A cuttlefish. Its pupil swells, and it squirts ink.',
      phases: [
        { n: 8, v: 260, tight: 1.55, rest: 0.18, air: 1, mix: ['hail', 'stairs', 'comb', 'drum'], view: { v: 0.6, every: [8, 12] }, swirl: 0.5, ink: 0.35 },
        { n: 8, v: 275, tight: 1.48, rest: 0.16, air: 0.5, mix: ['alley', 'stairs', 'halves', 'dare', 'drum'], view: { v: 0.8, every: [6, 10] }, swirl: 0.9, dilate: 30, ink: 0.5 },
        { n: 7, v: 285, tight: 1.42, rest: 0.15, air: 0.5, mix: ['stagger', 'hail', 'knock', 'gates', 'comb'], view: { v: 1, every: [6, 8] }, swirl: 1.3, dilate: 45, ink: 0.65 },
        { n: 8, v: 300, tight: 1.38, rest: 0.14, air: 0.5, mix: ['alley', 'stairs', 'ladder', 'drum', 'mill'], view: { v: 1.3, every: [4, 8] }, swirl: 1.7, dilate: 60, ink: 0.75 },
      ],
    },
    {
      id: 'buzz', name: 'Buzz', bpm: 150, line: 'A fly. Three lanes, no patience.',
      phases: [
        { n: 3, v: 290, tight: 1.6, rest: 0.16, air: 1, mix: ['gates', 'stairs', 'crack', 'stagger'], view: { v: 1.1, every: [4, 8] }, poly: 1 },
        { n: 6, v: 315, tight: 1.42, rest: 0.13, air: 0.5, mix: ['hail', 'comb', 'gates', 'drum', 'dare'], view: { v: 1.4, every: [4, 6] }, poly: 1 },
        { n: 4, v: 330, tight: 1.36, rest: 0.12, air: 0.5, mix: ['stairs', 'claws', 'knock', 'ladder'], view: { v: 1.7, every: [4, 6] }, poly: 1 },
        { n: 3, v: 345, tight: 1.3, rest: 0.11, air: 0.5, mix: ['gates', 'stagger', 'drum', 'stairs', 'alley'], view: { v: 2, every: [2, 6], whip: TAU / 3 }, poly: 1 },
      ],
    },
    {
      id: 'iris', name: 'Iris', bpm: 142, line: 'A machine. It turns itself inside out.',
      phases: [
        { n: 6, v: 290, tight: 1.45, rest: 0.14, air: 0.5, mix: ['gates', 'stairs', 'comb', 'crack', 'halves'], view: { v: 0.9, every: [8, 8] }, poly: 1, flip: 3 },
        { n: 8, v: 300, tight: 1.4, rest: 0.13, air: 0.5, mix: ['hail', 'stairs', 'drum', 'mill', 'dare'], view: { v: 1.2, every: [4, 8] }, poly: 0.6, flip: 3 },
        { n: 5, v: 315, tight: 1.35, rest: 0.12, air: 0.5, mix: ['ladder', 'stagger', 'knock', 'claws', 'butt'], view: { v: 1.5, every: [4, 8], whip: TAU / 2 }, poly: 1, flip: 2 },
        { n: 6, v: 330, tight: 1.3, rest: 0.11, air: 0.5, mix: ['alley', 'ladder', 'stairs', 'drum', 'butt', 'dare'], view: { v: 1.9, every: [4, 4], whip: TAU / 2 }, poly: 1, flip: 2 },
      ],
    },
  ];
  const PHASES = ['Annoyed', 'Watering', 'Twitching', 'Bloodshot'];

  // ================================================================ one run
  /**
   * eye: 0 to 5, or 'all' for Sleepless: every eye in turn, a phase each, without an end.
   * from: start at this phase. ghost: plates go through you. Both are for the tests and the pictures.
   */
  function makeRun({ eye = 0, temper = 'awake', seed = 1, from = 0, ghost = false, on = () => {} } = {}) {
    const dice = L.rng(`eyesore:${seed}`);
    const lay = dice.fork('patterns');
    const cam = dice.fork('camera');
    const all = eye === 'all';
    const pace0 = TEMPERS[temper].pace;

    const G = {
      eye: 0, phase: null, stage: from, temper, all, seed, pace: pace0,
      t: 0, beat: 0, spb: 0.5, v: 0, // seconds, beats, seconds a beat, units a second
      a: -TAU / 4, turn: 0, grind: 0, // the speck: where, which way it is going, which way it is pushing against a plate
      dash: 0, cool: 0, wish: 0, // the lunge: how much is left, how long until the next, a press that came too early
      sore: 0, streak: 0, idle: 0, best: 0, smashed: 0, grazed: 0, dodged: 0,
      out: false, flip: 0, // inside out?, and how far it has turned (0 to 1)
      view: 0, spin: 0, // how far the picture is turned, and how fast it is turning
      rings: [], cleared: 0, over: null, // null, 'dead' or 'blink'
    };

    // ------------------------------------------------------------ laying rings
    let cursor = 0; // the beat of the last ring
    let hang = 0; // seconds until the last ring is past, counted from the cursor
    let can = null; // the lanes the last ring may have left you in; null for anywhere
    let last = '';
    let turnOut = false; // which way the next rings come
    let since = 0; // patterns since the last flip
    let cues = [];
    let serial = 0;

    const far = (a, b, n) => Math.min(mod(a - b, n), mod(b - a, n));
    /** Beats until a ring may land, if you may have to move over k lanes first. On the half beat, unless it is closer. */
    function need(k) {
      const p = G.phase;
      const s = hang + ((k * TAU) / p.n / SPIN) * p.tight + p.rest / G.pace;
      return Math.ceil((s / G.spb) * 2 - 1e-6) / 2;
    }

    const builder = {
      get n() {
        return G.phase.n;
      },
      get half() {
        return Math.floor(G.phase.n / 2);
      },
      any: (r) => r.int(0, G.phase.n - 1),
      /** A lane at least k away from where you must be. */
      away(r, k) {
        const n = G.phase.n;
        const from = can && can.length === 1 ? can[0] : null;
        if (from == null) return r.int(0, n - 1);
        return r.pick(seq(n).filter((i) => far(i, from, n) >= Math.min(k, Math.floor(n / 2))));
      },
      ring(open, { glass = [], turn = 0, gap = 0, close = false } = {}) {
        const n = G.phase.n;
        const kind = new Array(n).fill(1);
        for (const i of glass) kind[mod(i, n)] = 2;
        for (const i of open) kind[mod(i, n)] = 0;
        // Glass is a way through only where there is no other: a gap must always be fair for somebody who will not lunge.
        const ways = open.length ? open.map((i) => mod(i, n)) : glass.map((i) => mod(i, n));
        const from = can || seq(n);
        const k = Math.max(...from.map((a) => Math.min(...ways.map((b) => far(a, b, n)))));
        cursor += close ? gap : Math.max(need(k), gap);
        put(cursor, kind, THIN / G.v, turn);
        hang = THIN / G.v;
        // A lane you could not have been in before does not count: beside a plate you cannot move.
        can = close && can ? can.filter((i) => ways.includes(i)) : ways;
      },
      shut(lanes, o) {
        const n = G.phase.n;
        const set = new Set(lanes.map((i) => mod(i, n)));
        builder.ring(seq(n).filter((i) => !set.has(i)), o);
      },
      alley(g, k, d) {
        const n = G.phase.n;
        const a = mod(g, n);
        const b = mod(g + 1, n);
        const from = can || seq(n);
        cursor += need(Math.max(...from.map((x) => Math.min(far(x, a, n), far(x, b, n)))));
        const start = cursor;
        hang = THIN / G.v;
        const swerve = Math.max(need(1), 1);
        const kind = new Array(n).fill(1);
        kind[a] = kind[b] = 0;
        const long = (k + 0.5) * swerve;
        if (n > 2) put(start, kind, long * G.spb, 0);
        let side = d > 0 ? a : b;
        for (let i = 1; i <= k; i++) {
          const stub = new Array(n).fill(0);
          stub[side] = 1;
          put(start + i * swerve, stub, THIN / G.v, 0);
          side = side === a ? b : a;
        }
        cursor = start + long;
        hang = 0;
        can = [side];
      },
    };

    function put(beat, kind, thick, turn) {
      G.rings.push({
        id: ++serial, at: G.t + (beat - G.beat) * G.spb, thick, kind, n: kind.length, turn, out: turnOut, v: G.v,
        past: false, broken: false, threat: false, glass: kind.includes(2), shut: !kind.includes(0), made: last,
      });
    }

    function fill() {
      const p = G.phase;
      // 2.6 seconds ahead is further than anybody can see.
      while (cursor < G.beat + 2.6 / G.spb) {
        if (p.flip && since >= p.flip) {
          since = 0;
          turnOut = !turnOut;
          cues.push({ beat: cursor + hang / G.spb + 0.25 });
          cursor += Math.ceil((hang + 1.3) / G.spb);
          hang = 0;
          can = null;
        }
        const name = lay.pick(p.mix.filter((m) => m !== last || p.mix.every((x) => x === last)));
        last = name;
        since += 1;
        PATTERNS[name](builder, lay);
        cursor += p.air;
        G.rings.sort((a, b) => a.at - b.at);
      }
    }

    /** The next phase, or the next eye in Sleepless. */
    function enter(stage) {
      G.stage = stage;
      const loop = Math.floor(stage / (EYES.length * 4));
      const eyeNow = all ? stage % EYES.length : eye;
      const step = all ? Math.floor(stage / EYES.length) % 4 : stage;
      const fresh = G.eye !== eyeNow || !G.phase;
      G.eye = eyeNow;
      G.phase = EYES[eyeNow].phases[step];
      G.step4 = step;
      G.pace = pace0 * (1 + loop * 0.08);
      G.spb = 60 / EYES[eyeNow].bpm / G.pace;
      G.v = G.phase.v * G.pace;
      if (fresh) G.beat = 0;
      cues = [];
      if (G.out !== turnOut) turnOut = G.out;
      if (!G.phase.flip && turnOut) {
        turnOut = false;
        cues.push({ beat: G.beat + 0.25 });
      }
      since = 0;
      can = null;
      hang = 0;
      last = '';
      cursor = Math.ceil(G.beat + 1.7 / G.spb);
      nextView = G.beat + cam.int(...G.phase.view.every);
      fill();
    }

    // ------------------------------------------------------------ rings and the speck
    const phi = (ring) => (ring.turn ? ring.turn * (G.t - ring.at) : 0);
    const laneOf = (ring, a) => Math.floor(mod(a - phi(ring), TAU) / (TAU / ring.n)) % ring.n;
    const kindAt = (ring, a) => ring.kind[laneOf(ring, a)];

    /** From a, how far to the nearest place where the ring is something else (open, or not): [distance, direction]. */
    function edge(ring, a) {
      const w = TAU / ring.n;
      const x = mod(a - phi(ring), TAU);
      const lane = Math.floor(x / w) % ring.n;
      const open = ring.kind[lane] === 0;
      let best = [Infinity, 0];
      for (const d of [-1, 1]) {
        for (let i = 1; i <= ring.n; i++) {
          if ((ring.kind[mod(lane + d * i, ring.n)] === 0) !== open) {
            const s = d > 0 ? (lane + i) * w - x : x - (lane - i + 1) * w;
            if (s < best[0]) best = [s, d];
            break;
          }
        }
      }
      return best;
    }

    function gain(kind, much = 1) {
      G.streak += 1;
      G.idle = 0;
      G.best = Math.max(G.best, G.streak);
      G.sore += GAIN[kind] * much * (1 + Math.min(G.streak - 1, 10) * 0.1);
    }

    function smash(ring) {
      ring.broken = true;
      ring.past = true;
      G.smashed += 1;
      G.dash = 0;
      G.cool = 0;
      gain('smash');
      on('smash', { ring, a: G.a, streak: G.streak });
    }

    function lunge() {
      if (G.wish > 0) G.wish -= DT;
      if (G.dash > 0) {
        G.dash -= DT;
        if (G.dash <= 0) {
          G.dash = 0;
          G.cool = LUNGE.miss;
          G.streak = 0;
          on('whiff', {});
        }
      } else if (G.cool > 0) G.cool -= DT;
      if (G.wish > 0 && G.dash <= 0 && G.cool <= 0) {
        G.wish = 0;
        G.dash = LUNGE.time;
        on('lunge', {});
      }
    }

    function meet() {
      for (const ring of G.rings) {
        const wait = ring.at - G.t;
        if (wait > LATE + DT) break; // in order of arrival
        if (ring.broken) continue;
        if (!ring.past) {
          if (G.dash > 0 && wait <= LUNGE.reach && kindAt(ring, G.a) === 2) {
            smash(ring);
            continue;
          }
          if (wait > LATE - DT) ring.threat = kindAt(ring, G.a) === 1;
          if (wait > 0) continue;
          ring.past = true;
          let [gapTo, way] = edge(ring, G.a);
          if (kindAt(ring, G.a) !== 0) {
            if (gapTo > SKIN) {
              if (ghost) {
                ring.broken = true;
                continue;
              }
              G.over = 'dead';
              on('dead', { ring, a: G.a });
              return;
            }
            G.a += way * (gapTo + 1e-4);
            gapTo = 0;
          }
          const alone = ring.thick * ring.v > THIN * 2;
          if (ring.threat && !alone) {
            G.dodged += 1;
            gain('late');
            on('late', { ring, a: G.a, streak: G.streak });
          } else if (gapTo < GRAZE) {
            G.grazed += 1;
            gain('graze', 1 - gapTo / GRAZE / 2);
            on('graze', { ring, a: G.a, side: way, streak: G.streak, near: 1 - gapTo / GRAZE });
          } else on('pass', { ring, a: G.a });
          if (ring.shut) continue;
        }
        // Beside it: a wall, which also takes you along if it turns.
        if (G.t < ring.at + ring.thick && kindAt(ring, G.a) !== 0) {
          const [s, way] = edge(ring, G.a);
          G.a += way * (s + 1e-4);
          G.grind = -way;
        }
      }
    }

    // ------------------------------------------------------------ the picture turns
    let nextView = 0;
    let way = cam.sign();
    let whip = 0;
    function watch() {
      const look = G.phase.view;
      if (G.beat >= nextView) {
        nextView += cam.int(...look.every);
        way = -way;
        if (look.whip && cam.chance(0.6)) {
          whip += way * look.whip;
          on('whip', { way });
        } else on('turn', { way });
      }
      G.spin += (way * look.v * G.pace - G.spin) * Math.min(1, DT * 7);
      const jerk = whip * Math.min(1, DT * 13);
      whip -= jerk;
      G.view = mod(G.view + G.spin * DT + jerk, TAU);
    }

    G.step = (input) => {
      if (G.over) return;
      G.t += DT;
      G.beat += DT / G.spb;
      G.turn = clamp(input.turn || 0, -1, 1);
      G.grind = 0;
      G.a += G.turn * SPIN * DT;
      if (input.lunge) G.wish = LUNGE.wait;
      lunge();
      meet();
      G.a = mod(G.a, TAU);
      if (G.over) return;

      while (cues.length && G.beat >= cues[0].beat) {
        cues.shift();
        G.out = !G.out;
        on('flip', { out: G.out });
      }
      G.flip = clamp(G.flip + ((G.out ? 1 : -1) * DT) / EASE, 0, 1);

      G.idle += DT;
      if (G.idle > STREAK && G.streak) {
        G.streak = 0;
        on('cold', {});
      }
      while (G.rings.length && G.t > G.rings[0].at + G.rings[0].thick + 0.5) G.rings.shift();
      watch();
      G.sore += PASSIVE * G.pace * DT;
      const goal = all ? (G.cleared + 1) * 25 : Math.min(100, (G.stage + 1) * 25);
      if (G.sore >= goal) {
        const burst = G.rings.filter((ring) => !ring.broken);
        G.rings = [];
        G.cleared += 1;
        if (!all && G.stage >= 3) {
          G.sore = 100;
          G.over = 'blink';
          on('blink', { burst });
          return;
        }
        const was = G.eye;
        enter(G.stage + 1);
        on(G.eye === was ? 'phase' : 'eye', { burst, stage: G.stage, was });
      }
      fill();
    };

    G.phi = phi;
    G.kindAt = kindAt;
    G.sore = all ? 0 : from * 25;
    if (all) {
      G.cleared = from;
      G.sore = from * 25;
    }
    enter(from);
    return G;
  }

  // ================================================================ a player made of code
  // It plans a second ahead over a grid of places and moments. How good it is depends on what it is given:
  //   sight  how many seconds before it lands a ring is noticed
  //   slip   how often a ring is misread by a lane, until it is `mend` seconds away
  //   lag    seconds from thinking of a move to making it
  //   shake  how far off (seconds) a lunge is
  //   bold   how much it likes glass
  //   cool   whether it waits until the last moment, for show, instead of going as soon as it sees where
  const SKILLS = {
    poor: { sight: 0.42, slip: 0.12, mend: 0.14, lag: 0.05, shake: 0.075, bold: 0 },
    fair: { sight: 0.55, slip: 0.06, mend: 0.18, lag: 0.03, shake: 0.05, bold: 0.1 },
    good: { sight: 0.75, slip: 0.025, mend: 0.24, lag: 0.017, shake: 0.03, bold: 0.35 },
    show: { sight: 1.1, slip: 0, mend: 1, lag: 0, shake: 0, bold: 0.5, cool: true },
  };
  const CELLS = 90; // one cell is half a move at full speed in one tick
  const TICK = 1 / 60;
  const AHEAD = 66;

  function makePilot(G, skill = 'fair', seed = 1) {
    const S = typeof skill === 'string' ? SKILLS[skill] : skill;
    const r = L.rng(`pilot:${seed}`);
    const price = new Float32Array((AHEAD + 1) * CELLS);
    const seen = new WeakMap(); // ring: how it is misread, when to lunge, whether that was done
    const queue = [];
    let wait = 0;
    let turn = 0;
    let going = 0;
    let still = 0;
    const HARD = 1e6;

    function read(ring) {
      let s = seen.get(ring);
      if (!s) seen.set(ring, (s = { off: r.chance(S.slip) ? r.sign() : 0, press: LUNGE.reach + 0.03 + r.gauss() * S.shake, done: false }));
      return s;
    }

    function plan() {
      price.fill(0);
      const cell = TAU / CELLS;
      for (const ring of G.rings) {
        const until = ring.at - G.t;
        if (until > S.sight) break;
        if (ring.broken || G.t > ring.at + ring.thick) continue;
        const s = read(ring);
        const off = until > S.mend ? s.off : 0;
        const k0 = Math.max(0, Math.floor((until - 0.012) / TICK));
        const k1 = Math.min(AHEAD, Math.ceil((until + ring.thick + 0.012) / TICK));
        const w = TAU / ring.n;
        for (let k = k0; k <= k1; k++) {
          const turned = ring.turn * (G.t + k * TICK - ring.at);
          for (let c = 0; c < CELLS; c++) {
            const x = mod(c * cell - turned, TAU) / w;
            const lane = Math.floor(x) % ring.n;
            const kind = ring.kind[mod(lane + off, ring.n)];
            const i = k * CELLS + c;
            if (kind === 1 || (kind === 2 && ring.past)) {
              price[i] += HARD;
              continue;
            }
            // Keep off the ends of plates.
            const f = (x - lane) * w;
            const left = ring.kind[mod(lane + off - 1, ring.n)] === kind ? 9 : f;
            const right = ring.kind[mod(lane + off + 1, ring.n)] === kind ? 9 : w - f;
            const d = Math.min(left, right);
            if (d < 0.2) price[i] += (0.2 - d) * 6;
            if (kind === 2 && !ring.shut) price[i] += (0.4 - S.bold) / (k1 - k0 + 1);
          }
        }
      }
      for (let k = AHEAD - 1; k >= 0; k--) {
        const row = k * CELLS;
        const next = row + CELLS;
        const go = S.cool ? 0.012 : 0.012 + k * 0.0003;
        for (let c = 0; c < CELLS; c++) {
          const l1 = c ? c - 1 : CELLS - 1;
          const l2 = l1 ? l1 - 1 : CELLS - 1;
          const r1 = c < CELLS - 1 ? c + 1 : 0;
          const r2 = r1 < CELLS - 1 ? r1 + 1 : 0;
          price[row + c] += Math.min(price[next + c], Math.min(price[next + l1], price[next + r1]) + go, Math.min(price[next + l2], price[next + r2]) + go * 2);
        }
      }
      const at = Math.round(G.a / cell) % CELLS;
      let best = price[CELLS + at];
      let go = 0;
      for (let m = -2; m <= 2; m++) {
        // Halfway between two gaps it has to make up its mind, and stick to it.
        const v = price[CELLS + mod(at + m, CELLS)] + 0.012 * Math.abs(m) + (m * going < 0 ? 0.05 : 0);
        if (v < best - 1e-5) {
          best = v;
          go = m;
        }
      }
      if (go) {
        going = go;
        still = 0;
      } else if (++still > 8) going = 0;
      return go / 2;
    }

    /** What to press in this step. */
    return () => {
      wait -= DT;
      if (wait <= 0) {
        wait += TICK;
        queue.push({ at: G.t + S.lag, turn: plan() });
      }
      while (queue.length && queue[0].at <= G.t) turn = queue.shift().turn;
      let press = false;
      for (const ring of G.rings) {
        const until = ring.at - G.t;
        if (until > 0.4) break;
        if (ring.past || ring.broken || !ring.glass) continue;
        const s = read(ring);
        if (!s.done && until <= s.press && kindAhead(ring) === 2) {
          s.done = true;
          press = true;
        }
      }
      return { turn, lunge: press };
    };
    function kindAhead(ring) {
      const x = mod(G.a - ring.turn * (G.t - ring.at), TAU) / (TAU / ring.n);
      return ring.kind[Math.floor(x) % ring.n];
    }
  }

  Object.assign(EY, { DT, SPIN, SKIN, GRAZE, LUNGE, THIN, TEMPERS, EYES, PHASES, PATTERNS, SKILLS, makeRun, makePilot });
  if (typeof module !== 'undefined' && module.exports) module.exports = EY;
})();
