// Eyesore: what a run looks like. It reads the run (rules.js) and hears its events, and never changes it.
//
//   const look = Eyesore.makeLook(press, { soft: () => false });
//   look.wear(2);                    // the colours of an eye, at once
//   look.blinkTo(2);                 // the same behind closed lids
//   look.hear(name, data, G);        // every event of the run
//   look.frame(G, dt);               // draws one picture
//   look.stand = [x, y];             // where the middle of the eye is, in units: the menus push it aside
//
// The whole screen is one eye: the iris is the floor, the pupil the middle, and the lids come in from the top and bottom.
// A plate is only a time (when it lands) and some lanes; `far` turns the time into a distance from the pupil, or from the
// rim when the eye is inside out. `at` bends every point the same way as the iris in press.js, or the plates would not
// stay in their lanes.
(() => {
  'use strict';
  const EY = (globalThis.Eyesore = globalThis.Eyesore || {});
  const L = globalThis.WorkGames.library;
  const { ink } = EY;
  const TAU = Math.PI * 2;
  const mod = (a, m) => ((a % m) + m) % m;
  const { clamp, lerp } = L;

  const CORE = 58; // the pupil in the middle
  const NEAR = 92; // where the speck goes round
  const RIM = 300; // and where when the eye is inside out

  // Every eye has six inks, and plates that change colour with its temper. hot: the plates of the four phases, hot2: every
  // other pattern. All of them have an ink edge and a pale front, so they can be told from light and dark alike.
  const COATS = [
    { ink: '#0c1512', deep: '#11503a', mid: '#3f9a4a', light: '#e4c93f', white: '#fff5dd', hot: ['#ff4421', '#ff3b2f', '#f5245c', '#ff1744'], hot2: ['#ff8a1f', '#ff7a1a', '#ff5a2a', '#ff6a00'], lid: '#c4603f' },
    { ink: '#170a22', deep: '#a35a00', mid: '#f0ab00', light: '#fff06a', white: '#fffce6', hot: ['#e6177f', '#d3109a', '#b012c4', '#e0125c'], hot2: ['#7a1fd0', '#6a24e0', '#e6177f', '#8a10b0'], lid: '#4a2a5c' },
    { ink: '#0b1026', deep: '#1c4f96', mid: '#58b2ea', light: '#dff4ff', white: '#ffffff', hot: ['#ff6a00', '#ff5400', '#ff3d00', '#f52a00'], hot2: ['#d81e5b', '#c9184a', '#ffa200', '#b5179e'], lid: '#b98a5e' },
    { ink: '#0d0520', deep: '#3a1078', mid: '#8a2fe0', light: '#ff8fd6', white: '#ffe9fb', hot: ['#2ff0b4', '#25e6d0', '#7dff5a', '#d8ff3a'], hot2: ['#ffe14a', '#fff07a', '#2ff0e6', '#2ff0b4'], lid: '#26426e' },
    { ink: '#18040a', deep: '#6d001c', mid: '#dc0a30', light: '#ff8a3a', white: '#ffe8d2', hot: ['#ccff2a', '#b4ff1a', '#e8ff3a', '#8cff2a'], hot2: ['#36f0ff', '#5af0d0', '#ccff2a', '#fff23a'], lid: '#20302a' },
    { ink: '#050505', deep: '#262626', mid: '#a8a8a8', light: '#f4f4f4', white: '#ffffff', hot: ['#ff1f1f', '#ff1010', '#ff0033', '#ff0000'], hot2: ['#ff1f1f', '#ff1010', '#ff0033', '#ff0000'], lid: '#3a3a3a' },
  ];
  // The machine turned inside out: its own negative.
  const swap = (c) => ({ ...c, ink: c.white, deep: c.light, light: c.deep, white: c.ink });
  const NEGATIVE = { 5: swap(COATS[5]) };
  const SMASHED = ['SMASH', 'CRACK', 'KRRSH', 'POW', 'SHATTER', 'BOOM', 'CRUNCH'];
  const DODGED = ['LATE!', 'PHEW', 'NEARLY', 'YIKES'];
  const SHAVED = ['CLOSE', 'CLOSER', 'TIGHT', 'HAIR'];

  function makeLook(press, { soft = () => false } = {}) {
    const r = L.rng('eyesore-look');
    let coat = COATS[0];
    let eye = 0;
    let hot = coat.hot[0];
    let hot2 = coat.hot2[0];
    let time = 0;

    // What eases towards what the run says.
    const S = { x: 0, y: 0, poly: 0, swirl: 0, dilate: 0, ink: 0, heat: 0, n: 5, stage: 0, out: 0 };
    // What a blow does, and forgets again.
    const K = { shake: 0, punch: 0, split: 0, blur: 0, lines: 0, pulse: 0, gulp: 0, shock: 0, lurch: 0 };
    const FADE = { shake: 9, punch: 7, split: 6, blur: 7, lines: 6, pulse: 5, gulp: 9, shock: 4, lurch: 6 };
    const waves = [];
    const bits = [];
    const words = [];
    const tail = [];
    let frames = []; // impact frames still to come: [kind, seconds]
    let frameWait = 0;
    const lid = { open: 0, want: 1, v: 0, squint: 0, next: null, slam: false };
    let lastBeat = 0;
    let deadAt = null;
    let zoomIn = 0;

    // ------------------------------------------------------------ where things are
    let view = 0;
    let near = NEAR;
    let core = CORE;
    let bend = null; // [swirl, poly, lane] of this picture
    /** Adds the point at angle a (as the rules count) and distance d to a list. */
    function at(list, a, d) {
      const [swirl, poly, lane] = bend;
      const m = mod(a, lane) - lane / 2;
      const k = d * (1 + (Math.cos(lane / 2) / Math.cos(m) - 1) * poly);
      const th = a + (swirl * (d - near)) / 300 + view;
      list.push(Math.cos(th) * k, Math.sin(th) * k);
      return list;
    }
    const spot = (a, d) => at([], a, d);

    /** How far out the front of a ring is. Plates surge with the beat, and are where they should be on it. */
    function front(ring, G) {
      const lurch = 0.02 * Math.sin(TAU * G.beat);
      const dist = (ring.at - G.t - (ring.at > G.t ? lurch : 0)) * ring.v;
      return ring.out ? RIM - dist : near + dist;
    }

    // ------------------------------------------------------------ bits: shards, sparks, puffs
    const MOST = 1100;
    function bit(o) {
      if (bits.length >= MOST) bits.splice(0, 40);
      o.age = 0;
      bits.push(o);
    }
    function sparks(x, y, n, dir, spread, speed, colour) {
      for (let i = 0; i < n; i++) {
        const a = dir + r.range(-spread, spread);
        const v = speed * r.range(0.4, 1.3);
        bit({ kind: 1, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 3.2, life: r.range(0.18, 0.5), size: r.range(2, 5), A: colour });
      }
    }
    function puffs(x, y, n, speed, colour, size = 14) {
      for (let i = 0; i < n; i++) {
        const a = r.range(0, TAU);
        const v = speed * r.range(0.2, 1);
        bit({ kind: 2, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 4, life: r.range(0.3, 0.7), size: size * r.range(0.5, 1.4), A: colour });
      }
    }
    /** A ring goes to pieces, away from x, y. */
    function shatter(ring, G, x, y, force) {
      const d = front(ring, G);
      const thick = Math.min(ring.thick * ring.v, 420) * (ring.out ? -1 : 1);
      const lane = TAU / ring.n;
      const turned = G.phi(ring);
      const far = Math.hypot(press.w, press.h);
      const rows = Math.max(1, Math.round(Math.abs(thick) / 40));
      ring.kind.forEach((kind, i) => {
        if (!kind) return;
        for (let row = 0; row < rows; row++) {
          const d0 = d + (thick * row) / rows;
          const d1 = d + (thick * (row + 1)) / rows;
          if (Math.min(d0, d1) > far || Math.max(d0, d1) < core) continue;
          const cuts = Math.max(2, Math.min(9, Math.round((lane * Math.max(60, Math.abs(d0))) / 34)));
          for (let c = 0; c < cuts; c++) {
            const a0 = turned + (i + c / cuts) * lane;
            const a1 = turned + (i + (c + 1) / cuts) * lane;
            const p = [];
            at(p, a0 + r.range(0, 0.02), d0);
            if (r.chance(0.6)) at(p, (a0 + a1) / 2, d0 + (d1 - d0) * r.range(-0.2, 0.15));
            at(p, a1 - r.range(0, 0.02), d0);
            at(p, a1 - r.range(0, 0.03), d1);
            at(p, a0 + r.range(0, 0.03), d1);
            let mx = 0;
            let my = 0;
            for (let q = 0; q < p.length; q += 2) {
              mx += p[q];
              my += p[q + 1];
            }
            mx /= p.length / 2;
            my /= p.length / 2;
            for (let q = 0; q < p.length; q += 2) {
              p[q] -= mx;
              p[q + 1] -= my;
            }
            const dx = mx - x;
            const dy = my - y;
            const l = Math.hypot(dx, dy) + 40;
            const v = (force * r.range(0.5, 1.5) * 380) / (l + 160) + force * 0.35 * r.range(0.3, 1);
            const m = Math.hypot(mx, my) + 1;
            bit({
              kind: 0, x: mx, y: my, pts: p, turn: 0, spin: r.range(-9, 9), drag: 1.5, life: r.range(0.55, 1.25),
              vx: (dx / l) * v + (mx / m) * force * 0.25, vy: (dy / l) * v + (my / m) * force * 0.25,
              A: ink(kind === 2 ? coat.white : tintOf(ring, G)), B: ink(kind === 2 ? coat.light : coat.ink), tone: r.range(0, 0.45),
            });
          }
        }
      });
    }

    /** The colour of a ring's plates: it keeps the one it came with. */
    function tintOf(ring, G) {
      return ring.tint || (ring.tint = COATS[G.eye][ring.id % 2 && ring.made !== 'claws' ? 'hot' : 'hot2'][G.step4]);
    }
    function wave(x, y, strength, speed = 1100, life = 0.6) {
      if (waves.length > 3) waves.shift();
      waves.push({ x, y, k: strength, speed, life, age: 0 });
    }
    function word(text, x, y, size, o = {}) {
      if (words.length > 5) words.shift();
      words.push({ text, x, y, size, turn: r.range(-0.16, 0.16), life: 0.55, age: 0, fill: coat.white, edge: coat.ink, back: hot, ...o });
    }
    /** Across the bottom, as big as it fits. The readouts are at the top. */
    function headline(text, o) {
      const size = Math.min(140, (press.w * 1.55) / press.wide(text), press.h * 0.4);
      words.length = 0;
      word(text, 0, Math.min(press.h - 105, 232), size, { life: 1.15, turn: -0.05, ...o });
    }
    /** Beside the speck, with its near end clear of the lanes that matter next. */
    function shout(list, G, size, o) {
      const [px] = spot(G.a, near);
      const text = r.pick(list);
      const s = px > 0 ? 1 : -1;
      const tall = press.w < press.h;
      const from = tall ? 0 : 150;
      const fits = Math.min(size, ((tall ? press.w * 1.7 : press.w * 0.95) - from) / press.wide(text));
      const half = (press.wide(text) * fits) / 2;
      word(text, tall ? s * (press.w * 0.9 - half) : s * r.range(from + half, press.w * 0.95 - half), tall ? r.sign() * r.range(260, press.h * 0.72) : r.range(-0.55, 0.55) * Math.min(press.h, 330), fits, o);
    }
    /** Two pictures in black and white, like the blow in a comic. Never more than two of these a second. */
    function impact(strong) {
      if (soft() || frameWait > 0) return;
      frames = strong ? [[1, 0.06], [2, 0.07]] : [[1, 0.035], [2, 0.04]];
      frameWait = 0.5;
    }
    function hit(o) {
      const k = soft() ? 0.3 : 1;
      for (const [name, v] of Object.entries(o)) K[name] = Math.max(K[name], v * (name === 'lines' || name === 'pulse' || name === 'gulp' ? 1 : k));
    }

    // ------------------------------------------------------------ colours
    function wear(next, stage = 0) {
      eye = next;
      coat = COATS[next];
      tint(stage);
    }
    function tint(stage) {
      S.stage = stage;
      hot = coat.hot[stage];
      hot2 = coat.hot2[stage];
    }
    function blinkTo(next, stage = 0) {
      if (next === eye && !lid.next) {
        tint(stage);
        return;
      }
      lid.next = [next, stage];
      lid.want = 0;
    }

    // ------------------------------------------------------------ events
    const HEAR = {
      lunge(d, G) {
        const [x, y] = spot(G.a, orbit(G));
        const out = Math.atan2(y, x);
        sparks(x, y, 7, out + Math.PI, 0.5, 340, ink(coat.white));
        hit({ punch: 0.02 });
      },
      whiff(d, G) {
        const [x, y] = spot(G.a, orbit(G));
        puffs(x, y, 5, 120, ink(coat.ink), 9);
      },
      pass() {
        hit({ gulp: 0.5 });
      },
      graze({ ring, side, near: how, streak }, G) {
        const [x, y] = spot(G.a, orbit(G));
        const out = Math.atan2(y, x);
        sparks(x, y, 8 + Math.round(how * 10), out + side * 1.2, 0.5, 520, ink(coat.white));
        sparks(x, y, 5, out + side * 1.2, 0.8, 380, ink(tintOf(ring, G)));
        hit({ split: 0.35 + how * 0.4, shake: 3 + how * 3, gulp: 0.7 });
        if (how > 0.55 || streak % 5 === 0) shout(SHAVED, G, 46 + how * 22, { life: 0.4 });
      },
      late(d, G) {
        const [x, y] = spot(G.a, orbit(G));
        sparks(x, y, 22, Math.atan2(y, x), 2.6, 640, ink(coat.white));
        wave(x, y, 0.35, 900, 0.35);
        hit({ split: 1, shake: 7, punch: 0.035, lines: 0.45, gulp: 1 });
        shout(DODGED, G, 78);
      },
      smash({ ring, streak }, G) {
        const [x, y] = spot(G.a, orbit(G) + (ring.out ? -24 : 24));
        shatter(ring, G, x, y, 620);
        sparks(x, y, 34, Math.atan2(y, x), 3.1, 1000, ink(coat.white));
        puffs(x, y, 12, 420, ink(coat.white), 18);
        wave(x, y, 1);
        impact(false);
        hit({ shake: 15, punch: 0.09, split: 1.6, blur: 1, lines: 0.85, shock: 1, gulp: 1 });
        shout(SMASHED, G, 104 + Math.min(streak, 10) * 5, { life: 0.6 });
      },
      phase({ burst }, G) {
        blow(burst, G, 760);
        if (G.all) blinkTo(G.eye, G.step4);
        else tint(G.step4);
        lid.squint = 0.34;
        headline(`${EY.PHASES[G.step4].toUpperCase()}!`, { fill: coat.light });
      },
      eye({ burst }, G) {
        blow(burst, G, 820);
        blinkTo(G.eye, G.step4);
        headline(EY.EYES[G.eye].name.toUpperCase(), { fill: COATS[G.eye].light, edge: COATS[G.eye].ink, back: COATS[G.eye].hot[0] });
      },
      flip({ out }) {
        coat = (out && NEGATIVE[eye]) || COATS[eye];
        wave(0, 0, out ? 0.9 : -0.9, 900, 0.7);
        impact(false);
        hit({ split: 1.4, shake: 9, blur: 0.8, punch: 0.06, lines: 0.5 });
        headline(out ? 'INSIDE OUT' : 'OUTSIDE IN', { life: 0.75, turn: 0.04 });
      },
      whip() {
        hit({ split: 0.7, blur: 0.45, shake: 5 });
      },
      turn() {
        hit({ punch: 0.02 });
      },
      dead({ ring }, G) {
        const [x, y] = spot(G.a, orbit(G));
        deadAt = [x, y];
        for (let i = 0; i < 26; i++) {
          const a = r.range(0, TAU);
          const v = r.range(150, 900);
          const s = r.range(4, 11);
          bit({ kind: 0, x, y, pts: [-s, -s * 0.5, s, -s * 0.2, s * 0.2, s], turn: r.range(0, 6), spin: r.range(-12, 12), drag: 2.2, life: r.range(0.6, 1.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v, A: ink(coat.white), B: ink(tintOf(ring, G)), tone: 0.3 });
        }
        sparks(x, y, 50, 0, Math.PI, 1100, ink(coat.white));
        puffs(x, y, 16, 340, ink(coat.ink), 26);
        wave(x, y, 1.1, 1000, 0.8);
        impact(true);
        frameWait = 1;
        hit({ shake: 26, punch: 0.12, split: 2.6, blur: 1.4, lines: 1, shock: 1 });
        lid.squint = 0.5;
        headline(r.pick(['SQUASHED', 'SPLAT', 'GOTCHA', 'FLICKED', 'WIPED']), { life: 1.6, turn: -0.07 });
      },
      blink({ burst }, G) {
        blow(burst, G, 1100);
        impact(true);
        frameWait = 1;
        lid.want = 0;
        lid.slam = true;
        hit({ shake: 24 });
        words.length = 0;
        word('BLINK', 0, -Math.min(press.h * 0.4, 130), Math.min(210, (press.w * 1.6) / press.wide('BLINK')), { age: -0.22, life: 1.35, turn: -0.04, fill: coat.white });
      },
    };
    function blow(burst, G, force) {
      for (const ring of burst) if (ring.at - G.t < 1.6) shatter(ring, G, 0, 0, force);
      wave(0, 0, 1.2, 1200, 0.8);
      wave(0, 0, 0.6, 700, 0.9);
      impact(true);
      hit({ shake: 18, punch: 0.12, split: 2, blur: 1.2, lines: 1, shock: 1, gulp: 1 });
    }

    const ease = (t) => t * t * (3 - 2 * t);
    /** How far out the speck is. A lunge throws it at the plates. */
    function orbit(G) {
      const d = lerp(near, RIM, ease(G.flip));
      const throwing = G.dash > 0 ? Math.sin((Math.PI * G.dash) / EY.LUNGE.time) * 24 : 0;
      return d + (G.out ? -throwing : throwing);
    }

    // ------------------------------------------------------------ drawing
    function plate(ring, a0, a1, d0, d1, glass, G) {
      const lane = TAU / ring.n;
      const steps = Math.max(2, Math.ceil((a1 - a0) / lane - 1e-6) * Math.max(3, Math.ceil(lane / 0.1)));
      const rows = bend[0] ? Math.max(1, Math.ceil((d1 - d0) / 60)) : 1;
      const line = (d, pad) => {
        const p = [];
        const cut = pad / Math.max(30, d);
        for (let i = 0; i <= steps; i++) at(p, clamp(a0 + ((a1 - a0) * i) / steps, a0 - 1, a1 + 1) + (i === 0 ? cut : i === steps ? -cut : 0), d);
        return p;
      };
      const whole = a1 - a0 > TAU - 0.01;
      const gap = whole ? 0 : 4;
      const rim = whole ? 0 : -1;
      const black = ink(coat.ink);
      const strip = (x0, x1, pad, A, B, t0, t1) => {
        let lower = line(x0, pad);
        for (let i = 1; i <= rows; i++) {
          const upper = line(x0 + ((x1 - x0) * i) / rows, pad);
          press.band(lower, upper, A, B, t0 + ((t1 - t0) * (i - 1)) / rows, t0 + ((t1 - t0) * i) / rows);
          lower = upper;
        }
      };
      strip(d0 - 5, d1 + 5, rim, black, black, 0, 0);
      const wait = ring.at - G.t;
      const lead = Math.min(9, (d1 - d0) * 0.3);
      const [f0, f1] = ring.out ? [d1 - lead, d1] : [d0, d0 + lead];
      if (glass) {
        // Glass flickers, faster when it is time to go through it.
        const go = wait < 0.3 && wait > -0.02;
        const lit = go ? (Math.floor(time * 24) % 2 ? coat.light : coat.white) : coat.white;
        strip(d0, d1, gap, ink(lit), ink(coat.light), 0.1 + 0.25 * (0.5 + 0.5 * Math.sin(time * 9 + ring.id)), 0.35);
        const dice = L.hash(ring.id, Math.round(a0 * 100));
        const n = Math.max(3, Math.round(((a1 - a0) * d0) / 26));
        for (let i = 1; i < n; i++) {
          const q = ((dice >>> (i % 24)) & 7) / 7 - 0.5;
          const b = a0 + ((a1 - a0) * (i + q * 0.5)) / n;
          const c = a0 + ((a1 - a0) * (i - q * 0.9)) / n;
          const [x0, y0] = spot(b, d0);
          const [x1, y1] = spot(c, d1);
          const [mx, my] = spot((b + c) / 2 + 0.012 * (i % 2 ? 1 : -1), (d0 + d1) / 2);
          stroke(x0, y0, mx, my, 1.7, black);
          stroke(mx, my, x1, y1, 1.7, black);
        }
        return;
      }
      const body = ink(ring.tint);
      strip(d0, d1, gap, body, black, ring.out ? 0.5 : 0, ring.out ? 0 : 0.5);
      strip(f0, f1, gap, ink(coat.white), body, 0.12, 0.12);
    }
    function stroke(x0, y0, x1, y1, w, A, w1 = w) {
      const l = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = (-(y1 - y0) / l) * 0.5;
      const ny = ((x1 - x0) / l) * 0.5;
      press.poly([x0 + nx * w, y0 + ny * w, x1 + nx * w1, y1 + ny * w1, x1 - nx * w1, y1 - ny * w1, x0 - nx * w, y0 - ny * w], A);
    }

    function rings(G) {
      const far = Math.hypot(press.w, press.h) * 1.05;
      const list = G.rings.filter((ring) => !ring.broken);
      for (let q = list.length - 1; q >= 0; q--) {
        const ring = list[q];
        const d = front(ring, G);
        const thick = ring.thick * ring.v;
        let d0 = ring.out ? d - thick : d;
        let d1 = ring.out ? d : d + thick;
        d0 = Math.max(d0, core - 6);
        d1 = Math.min(d1, far);
        if (d1 - d0 < 1) continue;
        tintOf(ring, G);
        const lane = TAU / ring.n;
        const turned = G.phi(ring);
        // Plates of the same kind side by side are one plate.
        const first = ring.kind.findIndex((k, i) => k !== ring.kind[mod(i - 1, ring.n)]);
        if (first < 0) {
          plate(ring, turned, turned + TAU, d0, d1, ring.kind[0] === 2, G);
          continue;
        }
        for (let i = 0; i < ring.n; ) {
          const kind = ring.kind[(first + i) % ring.n];
          let j = i + 1;
          while (j < ring.n && ring.kind[(first + j) % ring.n] === kind) j += 1;
          if (kind) plate(ring, turned + (first + i) * lane, turned + (first + j) * lane, d0, d1, kind === 2, G);
          i = j;
        }
      }
    }

    function disc(d, A, B, tone, dy = 0) {
      const p = [];
      for (let i = 0; i < 48; i++) at(p, (i / 48) * TAU, d);
      if (dy) for (let i = 1; i < p.length; i += 2) p[i] += dy;
      press.poly(p, A, B, tone);
    }
    function arc(d0, d1, from, to, A) {
      const p = [];
      const q = [];
      const n = Math.max(2, Math.ceil(Math.abs(to - from) / 0.12));
      for (let i = 0; i <= n; i++) {
        at(p, from + ((to - from) * i) / n - view, d0);
        at(q, from + ((to - from) * i) / n - view, d1);
      }
      press.band(p, q, A);
    }

    function middle(G) {
      const c = core + K.gulp * 5 + K.pulse * 3;
      disc(c + 6, ink(coat.ink));
      disc(c, ink(hot));
      disc(c - 5, ink(coat.ink));
      // How sore it is, in the one place you are looking at.
      const part = G.all ? (G.sore % 25) / 25 : G.sore / 100;
      if (part > 0.004) arc(c - 15, c - 8, -TAU / 4, -TAU / 4 + TAU * part, ink(coat.light));
      const [sx, sy] = spot(G.a, 1);
      if (G.streak >= 2) {
        const pop = 1 + K.gulp * 0.35;
        press.word(String(G.streak), 0, -2, (G.streak > 99 ? 34 : 50) * pop, 0, { fill: coat.white, edge: null, back: hot });
      } else {
        // The light in its eye looks at you.
        const x = sx * 12 - 9;
        const y = sy * 12 - 11;
        for (const [dx, dy, a, b] of [[0, 0, 11, 14], [20, 22, 5, 6]]) {
          const p = [];
          for (let i = 0; i < 16; i++) p.push(x + dx + Math.cos((i / 16) * TAU) * a, y + dy + Math.sin((i / 16) * TAU) * b);
          press.poly(p, ink(coat.white));
        }
      }
    }

    function speck(G, dt) {
      const d = orbit(G);
      const [x, y] = spot(G.a, d);
      if (dt > 0) {
        tail.push([G.a, d, 0]);
        for (const t of tail) t[2] += dt;
        while (tail.length && tail[0][2] > 0.16) tail.shift();
      }
      // The tail stays where it was on the iris, and turns with it.
      const lined = tail.map(([a, e]) => spot(a, e));
      for (let i = 1; i < lined.length; i++) {
        const w0 = (15 * (i - 1)) / lined.length;
        const w1 = (15 * i) / lined.length;
        stroke(lined[i - 1][0], lined[i - 1][1], lined[i][0], lined[i][1], w0 + 5, ink(coat.ink), w1 + 5);
      }
      for (let i = 1; i < lined.length; i++) {
        const w0 = (13 * (i - 1)) / lined.length;
        const w1 = (13 * i) / lined.length;
        stroke(lined[i - 1][0], lined[i - 1][1], lined[i][0], lined[i][1], w0, ink(i % 2 ? coat.light : hot), w1);
      }
      const out = Math.atan2(y, x) + (G.out ? Math.PI : 0) + G.turn * 0.42;
      const long = 1 + (G.dash > 0 ? 0.9 : 0) + K.pulse * 0.12;
      const shape = (s) => {
        const c = Math.cos(out);
        const n = Math.sin(out);
        const p = [];
        for (const [u, v] of [[21 * long, 0], [-1, 14 / long], [-13, 8], [-7, 0], [-13, -8], [-1, -14 / long]]) p.push(x + (u * c - v * n) * s, y + (u * n + v * c) * s);
        return p;
      };
      press.poly(shape(1.55), ink(coat.ink));
      press.poly(shape(1), ink(coat.white));
      if (G.grind && r.chance(0.7)) sparks(x, y, 3, out + G.grind * 1.4, 0.5, 420, ink(coat.light));
    }

    function pieces(dt) {
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.age += dt;
        if (b.age >= b.life) {
          bits[i] = bits[bits.length - 1];
          bits.pop();
          continue;
        }
        const slow = Math.exp(-b.drag * dt);
        b.vx *= slow;
        b.vy *= slow;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const left = 1 - b.age / b.life;
        if (b.kind === 0) {
          b.turn += b.spin * dt;
          const s = Math.min(1, left * 2.2);
          const c = Math.cos(b.turn) * s;
          const n = Math.sin(b.turn) * s;
          const p = [];
          const q = [];
          for (let k = 0; k < b.pts.length; k += 2) {
            const u = b.pts[k];
            const v = b.pts[k + 1];
            const X = b.x + u * c - v * n;
            const Y = b.y + u * n + v * c;
            p.push(X, Y);
            q.push(X + (X - b.x) * 0.28 + 1.5, Y + (Y - b.y) * 0.28 + 2.5);
          }
          press.poly(q, ink(coat.ink));
          press.poly(p, b.A, b.B, b.tone);
        } else if (b.kind === 1) {
          stroke(b.x, b.y, b.x - b.vx * 0.045, b.y - b.vy * 0.045, b.size * left + 1, b.A, 0.4);
        } else {
          const p = [];
          for (let k = 0; k < 9; k++) p.push(b.x + Math.cos((k / 9) * TAU) * b.size * left, b.y + Math.sin((k / 9) * TAU) * b.size * left);
          press.poly(p, b.A);
        }
      }
    }

    function shouts(dt) {
      for (let i = words.length - 1; i >= 0; i--) {
        const w = words[i];
        w.age += dt;
        if (w.age < 0) continue;
        if (w.age >= w.life) {
          words.splice(i, 1);
          continue;
        }
        const come = Math.min(1, w.age / 0.09);
        const go = Math.max(0, (w.age - (w.life - 0.14)) / 0.14);
        const size = w.size * (1 + (1 - come) * 1.3 + go * 0.25);
        const j = (1 - come) * 14 + (w.age < 0.25 ? 3 : 0);
        press.word(w.text, w.x + r.range(-j, j), w.y + r.range(-j, j), size, w.turn, { fill: w.fill, edge: w.edge, back: w.back, alpha: (0.3 + 0.7 * come) * (1 - go), wide: 1 + go * 0.5 });
      }
    }

    function lids(dt) {
      // A lid is a heavy thing: it slams shut and comes up slowly.
      const want = lid.want * (1 - lid.squint);
      lid.squint *= Math.exp(-dt * 1.3);
      const speed = want < lid.open ? 11 : 4.2;
      lid.open += clamp(want - lid.open, -speed * dt, speed * dt);
      if (lid.next && lid.open < 0.03) {
        wear(...lid.next);
        lid.next = null;
        if (!lid.slam) lid.want = 1;
      }
      const W = press.w * 1.12;
      const H = press.h * 1.12;
      const o = clamp(lid.open, 0, 1);
      const corner = 0.7 * Math.min(H, W * 0.6);
      const n = 40;
      const shut = (u) => H * 0.16 * (1 - u * u);
      const edgeTop = (u) => lerp(shut(u), -H * 1.02 + corner * Math.abs(u) ** 2.3 - K.pulse * 7, o);
      const edgeLow = (u) => lerp(shut(u), H * 1.02 - corner * 0.82 * Math.abs(u) ** 2.3 + K.pulse * 7, o);
      const black = ink(coat.ink);
      const skin = ink(coat.lid);
      for (const [f, s] of [[edgeLow, 1], [edgeTop, -1]]) {
        const lines = [[], [], [], [], []];
        for (let i = 0; i <= n; i++) {
          const u = (i / n) * 2 - 1;
          const y = f(u);
          const x = u * W;
          lines[0].push(x, y - s * 3);
          lines[1].push(x, y + s * (15 + 6 * (1 - u * u)));
          lines[2].push(x, y + s * 26);
          lines[3].push(x, y + s * 190);
          lines[4].push(x, s * H * 1.8 + (s > 0 ? Math.max(0, y) : Math.min(0, y)));
        }
        press.band(lines[1], lines[3], skin, black, 0.05, 0.55);
        press.band(lines[3], lines[4], skin, black, 0.55, 0.95);
        press.band(lines[0], lines[1], black);
        // The wet edge.
        const wet = [];
        const dry = [];
        for (let i = 0; i <= n; i++) {
          wet.push(lines[0][i * 2], lines[0][i * 2 + 1] + s * 5);
          dry.push(lines[0][i * 2], lines[0][i * 2 + 1] + s * 9);
        }
        press.band(wet, dry, ink(hot));
        // Lashes: up when it is open, down over the cheek when it is shut.
        const count = s < 0 ? 26 : 20;
        for (let i = 0; i < count; i++) {
          const u = ((i + 0.5) / count) * 2 - 1;
          const y = f(u) + s * 8;
          const x = u * W;
          const long = (s < 0 ? 74 : 44) * (0.75 + 0.25 * Math.sin(i * 2.4)) * (1 + K.pulse * 0.14);
          const way = s < 0 ? lerp(1, -1, clamp(o * 2.2, 0, 1)) : 1;
          const lean = u * 46 + Math.sin(time * 2.2 + i) * 4 + r.range(-1, 1) * K.shake * 0.4;
          const kx = x + lean * 0.35;
          const ky = y + way * long * 0.62;
          stroke(x, y, kx, ky, 11, black, 7);
          stroke(kx, ky, x + lean * 1.25, y + way * long, 7, black, 0.5);
        }
      }
    }

    // ------------------------------------------------------------ one picture
    function frame(G, dt) {
      time += dt;
      const calm = soft() ? 0.35 : 1;
      const to = (name, want, speed) => (S[name] += (want - S[name]) * (1 - Math.exp(-dt * speed)));
      const p = G.phase;
      to('x', api.stand[0], 7);
      to('y', api.stand[1], 7);
      to('poly', p.poly || 0, 6);
      to('swirl', p.swirl || 0, 3);
      to('dilate', (p.dilate || 0) * (0.5 - 0.5 * Math.cos((G.beat / 8) * TAU)), 6);
      to('ink', (p.ink || 0) * (0.55 + 0.45 * Math.sin((G.beat / 16) * TAU - 1.2)), 2);
      to('heat', G.over ? 0 : clamp(G.streak / 14, 0, 1), 3);
      to('out', G.out ? 1 : 0, 9);
      for (const name of Object.keys(K)) K[name] *= Math.exp(-FADE[name] * dt);
      const beat = Math.floor(G.beat);
      if (beat !== lastBeat && !G.over) {
        lastBeat = beat;
        K.pulse = Math.max(K.pulse, beat % 4 === 0 ? 1 : 0.7);
      }
      frameWait -= dt;
      let kind = 0;
      if (frames.length) {
        kind = frames[0][0];
        frames[0][1] -= dt;
        if (frames[0][1] <= 0) frames.shift();
      }
      if (G.over === 'dead') zoomIn += (1 - zoomIn) * (1 - Math.exp(-dt * 5));
      else zoomIn *= Math.exp(-dt * 9);

      view = G.view;
      near = NEAR + S.dilate;
      core = CORE + S.dilate * 0.9;
      bend = [S.swirl, S.poly, TAU / p.n];

      const shake = K.shake;
      const zoom = (1 + K.pulse * 0.022 * calm + K.punch) * (1 + zoomIn * 0.55);
      let x = S.x + r.range(-shake, shake);
      let y = S.y + r.range(-shake, shake);
      if (zoomIn > 0.001 && deadAt) {
        x -= deadAt[0] * zoom * zoomIn * 0.75;
        y -= deadAt[1] * zoom * zoomIn * 0.75;
      }
      const trail = (0.16 + S.heat * 0.42 + S.stage * 0.05 + (G.all ? 0.06 : 0)) * calm + K.blur * 0.25;
      const part = G.all ? 0.4 + 0.15 * S.stage : G.sore / 100;
      press.begin({
        view, zoom, x, y, time, beat: mod(G.beat, 1), pulse: K.pulse, n: p.n, poly: S.poly, swirl: S.swirl, near,
        pupil: 1 + S.dilate * 0.011 + K.pulse * 0.07 - K.shock * 0.35 + zoomIn * 0.5, kind: eye, sore: part,
        trail: clamp(trail, 0, 0.8) ** Math.max(0.4, dt * 60), turn: G.spin * dt * 0.6, out: S.out,
        inks: [coat.ink, coat.deep, coat.mid, coat.light, coat.white, hot],
      });
      rings(G);
      middle(G);
      if (!G.over || G.over === 'blink') speck(G, G.over ? 0 : dt);
      pieces(dt);
      // The lids and the words belong to the screen: the eye looks about behind them.
      press.move(r.range(-shake, shake) * 0.5, r.range(-shake, shake) * 0.5, 1);
      lids(dt);
      shouts(dt);

      const out = [];
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i];
        w.age += dt;
        if (w.age > w.life) waves.splice(i, 1);
        else out.push([w.x * zoom + x, w.y * zoom + y, w.age * w.speed, w.k * (1 - w.age / w.life) * (soft() ? 0.4 : 1)]);
      }
      press.end({
        split: (0.12 + S.heat * 0.35 + K.split + K.pulse * 0.12) * calm, blur: K.blur, bulge: 0.07 + K.pulse * 0.02 * calm + K.shock * 0.08,
        tilt: [Math.sin(time * 0.61) * 0.00012 * (1 + S.stage * 0.5) * calm, Math.cos(time * 0.47) * 0.00016 * (1 + S.stage * 0.5) * calm],
        ink: S.ink, facet: eye === 4 ? 0.09 + K.shock * 0.25 : 0, frame: kind, lines: Math.max(K.lines, S.heat > 0.6 ? (S.heat - 0.5) * 0.7 : 0) * (soft() ? 0.5 : 1), waves: out,
        inks: [coat.ink, coat.white, hot],
      });
    }

    const api = {
      stand: [0, 0],
      frame,
      wear,
      blinkTo,
      hear(name, data, G) {
        if (HEAR[name]) HEAR[name](data, G);
      },
      /** A new run: nothing left over from the last. */
      clear() {
        bits.length = words.length = waves.length = tail.length = 0;
        frames = [];
        deadAt = null;
        coat = COATS[eye];
        lastBeat = 0;
        lid.slam = false;
        lid.squint = 0;
        if (!lid.next) lid.want = 1;
        for (const name of Object.keys(K)) K[name] = 0;
      },
      /** The picture stands still for a while: not in the middle of a blow. */
      settle() {
        frames = [];
        for (const name of Object.keys(K)) K[name] = 0;
      },
      lid,
      say: word,
      get busy() {
        return { bits: bits.length, words: words.length, waves: waves.length, frames: frames.length, open: lid.open, eye };
      },
      set press(next) {
        press = next;
      },
    };
    return api;
  }

  Object.assign(EY, { makeLook, COATS });
})();
