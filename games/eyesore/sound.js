// Eyesore: the sound. Everything is made here from oscillators and noise, and a tune for every eye.
//
//   const sound = Eyesore.makeSound();
//   sound.on = true; sound.wake();       // on a click or a key press: before one the browser keeps it quiet
//   sound.frame(G, { muffled });         // every frame: writes down the notes of the next moment
//   sound.hear(name, data, G);           // every event of the run
//   sound.stop();                        // when the game is paused
//
// The music follows the run and not the other way round: a note is due when G.beat gets there. Plates land on beats and
// half beats (rules.js), so they land on the drums, and when a blow holds the picture for a moment the band waits too.
//
// makeBand(ctx, out) is the band alone. It works with an OfflineAudioContext, which is how t-eyesore.cjs listens to it.
//
// A tune is bars of sixteen steps, one character a step:
//   kick snare hat   x a hit, o a soft one
//   bass             0-9 a-z steps of the scale above the root of the bar, . silence, - holds the last one
//   lead, arp        the same, an octave or two up. lead comes in with the second phase, arp with the third
//   sing             how loud the lead is, to be heard over the bass of that tune
//   roots            the step of the scale each bar stands on
(() => {
  'use strict';
  const EY = (globalThis.Eyesore = globalThis.Eyesore || {});
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const SCALES = {
    minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    harmonic: [0, 2, 3, 5, 7, 8, 11],
    half: [0, 1, 3, 4, 6, 7, 9], // half steps and whole steps in turn, which never sound at home
  };
  const TUNES = {
    hazel: {
      key: 33, scale: 'minor', sing: 0.16, roots: [0, 0, 5, 6], wave: 'sawtooth', bite: 900,
      kick: ['x..x..x.x..x..x.', 'x..x..x.x..x.xx.'], snare: ['....x.......x...', '....x..o....x.o.'], hat: 'x.xxx.xxx.xxx.xx',
      bass: ['0..0..7.0..0..4.', '0..0..7.a..7.4..'], lead: ['7-..7-..9-..b---', 'b-..9-..7-..4---'], arp: '0.4.7.4.b.7.4.7.', voice: 'square',
    },
    tom: {
      key: 31, scale: 'phrygian', sing: 0.34, roots: [0, 0, 1, 0], wave: 'sawtooth', bite: 850,
      kick: ['x...x...x...x...', 'x...x...x..xx.x.'], snare: ['....x.......x...', '....x.......x.xx'], hat: '..x...x...x...x.',
      bass: ['0.070.080.070.10', '0.070.080.a.8.71'], lead: ['7.7.8---b-a-8-7-', '7.7.8---e---b-a-'], arp: '7..7..8..7..b..8', voice: 'sawtooth',
    },
    billy: {
      key: 34, scale: 'dorian', sing: 0.26, roots: [0, 3, 0, 4], wave: 'sawtooth', bite: 1100,
      kick: ['x..x..x..x..x.x.', 'x..x..x..x..xxx.'], snare: ['....x.......x...', '....x..x....x..x'], hat: 'xxoxxoxxoxxoxxox',
      bass: ['0..0..4..4..7.4.', '0..0..4..7..9.7.'], lead: ['7-9b-9b-7---4---', '9-b-c-b-9-7-5-4-'], arp: '7.b.e.b.7.b.e.g.', voice: 'triangle',
    },
    inky: {
      key: 28, scale: 'harmonic', sing: 0.28, roots: [0, 0, 5, 4], wave: 'sawtooth', bite: 700, wobble: true,
      kick: ['x.....x...x.....', 'x.....x...x..x..'], snare: ['........x.......', '........x.....oo'], hat: 'x.x.x.xxx.x.x.x.',
      bass: ['0-----0---0-4---', '0-----7---6-4---'], lead: ['7---....b---....', 'c---b---9---6---'], arp: '7.9.b.e.b.9.7.6.', voice: 'triangle',
    },
    buzz: {
      key: 35, scale: 'half', sing: 0.15, roots: [0, 0, 2, 1], wave: 'sawtooth', bite: 2100,
      kick: ['x...x...x...x...', 'x.x.x...x.x.x.xx'], snare: ['....x..x.x..x...', '....x..x.x..x.xx'], hat: 'xxxxxxxxxxxxxxxx',
      bass: ['0000.000.0000.00', '0000.111.2222.11'], lead: ['7898789a9898789a', 'ba9a9898a9878987'], arp: '7..a..7..b..a..8', voice: 'sawtooth',
    },
    iris: {
      key: 29, scale: 'phrygian', sing: 0.18, roots: [0, 1, 0, 6], wave: 'square', bite: 1700,
      kick: ['x...x...x...x..x', 'x...x.x.x...x.xx'], snare: ['....x.......x...', '....x..x....x..x'], hat: 'x.o.x.o.x.o.x.oo',
      bass: ['0.0..0.0.0..0.7.', '0.0..0.0.1..1.8.'], lead: ['e...e.....d.b...', 'e...e.....g.f.e.'], arp: '7.7.e.7.8.7.e.b.', voice: 'square',
    },
  };
  const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const step = (c) => (c === '.' || c === '-' ? null : parseInt(c, 36));

  function makeBand(ctx, out) {
    const node = (type, set, to) => {
      const n = ctx[`create${type}`]();
      for (const [k, v] of Object.entries(set || {})) {
        if (n[k] instanceof AudioParam) n[k].value = v;
        else n[k] = v;
      }
      if (to) n.connect(to);
      return n;
    };
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    {
      const d = noise.getChannelData(0);
      let s = 1;
      for (let i = 0; i < d.length; i++) {
        s = (s * 16807) % 2147483647;
        d[i] = (s / 2147483647) * 2 - 1;
      }
    }
    // band -> tone (a filter that shuts in the menus) -> out; the bass and the lead duck under the kick.
    const tone = node('BiquadFilter', { type: 'lowpass', frequency: 18000, Q: 0.6 }, out);
    const duck = node('Gain', { gain: 1 }, tone);
    const drums = node('Gain', { gain: 1 }, tone);
    const echo = node('Delay', { delayTime: 0.3 }, null);
    const again = node('Gain', { gain: 0.34 }, echo);
    echo.connect(node('BiquadFilter', { type: 'bandpass', frequency: 1500, Q: 0.5 }, again));
    again.connect(duck);
    const send = node('Gain', { gain: 0.3 }, echo);
    const effects = node('Gain', { gain: 1.9 }, out);

    function env(to, t, top, long, rise = 0.003) {
      const g = node('Gain', { gain: 0 }, to);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(top, t + rise);
      g.gain.exponentialRampToValueAtTime(0.0008, t + long);
      return g;
    }
    function osc(to, t, long, type, f, f1 = f, bend = long) {
      const o = node('Oscillator', { type }, to);
      o.frequency.setValueAtTime(Math.max(20, f), t);
      if (f1 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + bend);
      o.start(t);
      o.stop(t + long + 0.02);
      return o;
    }
    function hiss(to, t, long, type, f, q = 0.8, f1 = f) {
      const b = node('BiquadFilter', { type, Q: q }, to);
      b.frequency.setValueAtTime(f, t);
      if (f1 !== f) b.frequency.exponentialRampToValueAtTime(f1, t + long);
      const s = node('BufferSource', { buffer: noise, loop: true }, b);
      s.start(t, (t * 7.13) % 0.9);
      s.stop(t + long + 0.02);
    }

    function kick(t, v) {
      osc(env(drums, t, 0.85 * v, 0.24), t, 0.24, 'sine', 170, 44, 0.09);
      osc(env(drums, t, 0.2 * v, 0.03), t, 0.03, 'square', 900, 200);
      duck.gain.cancelScheduledValues(t);
      duck.gain.setValueAtTime(0.32, t);
      duck.gain.linearRampToValueAtTime(1, t + 0.17);
    }
    function snare(t, v) {
      hiss(env(drums, t, 0.42 * v, 0.17), t, 0.17, 'bandpass', 2300, 0.6);
      osc(env(drums, t, 0.3 * v, 0.1), t, 0.1, 'triangle', 240, 150);
    }
    const hat = (t, v) => hiss(env(drums, t, 0.13 * v, 0.045), t, 0.045, 'highpass', 8200);

    function bass(t, long, f, tune, heat, spb) {
      const lp = node('BiquadFilter', { type: 'lowpass', Q: 7 }, env(duck, t, 0.3, long + 0.05, 0.004));
      const top = tune.bite * (0.8 + heat * 1.8);
      if (tune.wobble) {
        // Dug up from the bottom of the sea.
        lp.frequency.setValueAtTime(top, t);
        const lfo = node('Oscillator', { type: 'sine', frequency: (heat > 0.5 ? 3 : 2) / spb });
        lfo.connect(node('Gain', { gain: top * 0.75 }, lp.frequency));
        lfo.start(t);
        lfo.stop(t + long + 0.05);
      } else {
        lp.frequency.setValueAtTime(top * 1.6, t);
        lp.frequency.exponentialRampToValueAtTime(Math.max(90, top * 0.22), t + long);
      }
      osc(lp, t, long, tune.wave, f);
      osc(lp, t, long, 'sawtooth', f * 1.007);
      osc(env(duck, t, 0.34, long + 0.03, 0.004), t, long, 'sine', f);
    }
    function lead(t, long, f, type, v, heat) {
      const e = env(duck, t, v, long + 0.12, 0.005);
      e.connect(send);
      const lp = node('BiquadFilter', { type: 'lowpass', frequency: 1700 + heat * 4200, Q: 1.5 }, e);
      osc(lp, t, long + 0.1, type, f);
      osc(lp, t, long + 0.1, type, f * 1.009);
    }

    let tune = TUNES.hazel;
    let next = 0;
    let was = 1e9;
    const pitch = (n, bar) => {
      const s = SCALES[tune.scale];
      const i = n + tune.roots[bar % tune.roots.length];
      return hertz(tune.key + s[i % 7] + 12 * Math.floor(i / 7));
    };
    const held = (line, i) => {
      let n = 1;
      while (i + n < 16 && line[i + n] === '-') n += 1;
      return n;
    };

    return {
      /** Writes down every note until `ahead` seconds from now. now: the time of the context that G.beat stands for. */
      play(G, now, ahead = 0.12) {
        const name = EY.EYES[G.eye].id;
        if (G.beat < was - 0.5 || TUNES[name] !== tune) next = Math.ceil(G.beat * 4 - 0.02);
        was = G.beat;
        tune = TUNES[name];
        echo.delayTime.value = Math.min(0.9, G.spb * 0.75);
        const heat = clamp(G.streak / 14);
        const stage = G.step4 || 0;
        for (;;) {
          const due = now + (next / 4 - G.beat) * G.spb;
          if (due > now + ahead) return;
          const i = next % 16;
          const bar = Math.floor(next / 16);
          next += 1;
          if (due < now - 0.03) continue;
          const t = Math.max(due, now + 0.001);
          const long = G.spb / 4;
          const take = (v) => (Array.isArray(v) ? v[bar % v.length] : v)[i];
          const loud = (c) => (c === 'x' ? 1 : c === 'o' ? 0.45 : 0);
          if (loud(take(tune.kick))) kick(t, loud(take(tune.kick)));
          if (loud(take(tune.snare))) snare(t, loud(take(tune.snare)));
          if (loud(take(tune.hat))) hat(t, loud(take(tune.hat)));
          const low = tune.bass[bar % tune.bass.length];
          if (step(low[i]) != null) bass(t, long * held(low, i) * 0.95, pitch(step(low[i]), bar), tune, heat, G.spb);
          const high = tune.lead[bar % tune.lead.length];
          if (stage >= 1 && bar % 4 !== 3 && step(high[i]) != null) lead(t, long * held(high, i) * 0.9, pitch(step(high[i]) + 7, bar), tune.voice, tune.sing, heat);
          if ((stage >= 2 || heat > 0.6) && step(tune.arp[i]) != null) lead(t, long * 0.6, pitch(step(tune.arp[i]) + 14, bar), 'square', 0.075, heat);
        }
      },
      /** From the menus the music comes through a wall. */
      muffle(on, t) {
        tone.frequency.cancelScheduledValues(t);
        tone.frequency.setTargetAtTime(on ? 420 : 18000, t, on ? 0.12 : 0.05);
      },
      effect(name, t, d = {}) {
        const n = Math.min(d.streak || 0, 14);
        const up = 2 ** ((n * 2) / 12);
        if (name === 'lunge') hiss(env(effects, t, 1.4, 0.15), t, 0.15, 'bandpass', 900, 0.9, 3800);
        if (name === 'whiff') osc(env(effects, t, 0.32, 0.18), t, 0.18, 'triangle', 220, 90);
        if (name === 'graze') {
          hiss(env(effects, t, 0.22, 0.1), t, 0.1, 'highpass', 5200);
          osc(env(effects, t, 0.09, 0.12), t, 0.12, 'square', 520 * up, 780 * up);
        }
        if (name === 'late') {
          hiss(env(effects, t, 0.7, 0.26), t, 0.26, 'bandpass', 5000, 1, 700);
          osc(env(effects, t, 0.17, 0.22), t, 0.22, 'square', 620 * up, 1240 * up);
        }
        if (name === 'smash') {
          osc(env(effects, t, 0.8, 0.42), t, 0.42, 'sine', 150, 32);
          hiss(env(effects, t, 0.5, 0.36), t, 0.36, 'lowpass', 6500, 0.7, 300);
          for (let i = 0; i < 6; i++) osc(env(effects, t + i * 0.022, 0.05, 0.3), t + i * 0.022, 0.3, 'triangle', (1900 + ((i * 733) % 1700)) * (1 + n * 0.02));
        }
        if (name === 'phase' || name === 'eye') {
          osc(env(effects, t, 0.8, 0.9), t, 0.9, 'sine', 120, 26);
          hiss(env(effects, t, 0.5, 0.8), t, 0.8, 'lowpass', 9000, 0.7, 160);
          hiss(env(effects, t + 0.3, 0.12, 0.9, 0.7), t + 0.3, 0.9, 'bandpass', 400, 2, 6000);
        }
        if (name === 'flip') osc(env(effects, t, 0.3, 0.4), t, 0.4, 'sawtooth', d.out ? 110 : 660, d.out ? 660 : 110);
        if (name === 'whip') hiss(env(effects, t, 0.9, 0.22, 0.05), t, 0.22, 'bandpass', 500, 1, 2200);
        if (name === 'dead') {
          osc(env(effects, t, 0.9, 0.8), t, 0.8, 'sine', 210, 24);
          osc(env(effects, t, 0.3, 0.7), t, 0.7, 'sawtooth', 420, 32);
          hiss(env(effects, t, 0.6, 0.6), t, 0.6, 'lowpass', 7000, 0.7, 120);
        }
        if (name === 'blink') {
          osc(env(effects, t, 0.9, 1.3), t, 1.3, 'sine', 100, 22);
          hiss(env(effects, t, 0.55, 1.1), t, 1.1, 'lowpass', 5000, 0.7, 90);
          [0, 4, 7, 11, 14].forEach((s, i) => lead(t + 0.45 + i * 0.09, 0.5, hertz(57 + s), 'triangle', 0.11, 0.6));
        }
      },
    };
  }

  const LOUD = 0.55;
  /** What everything goes through on its way out: a volume, and a limiter so that ten blows at once don't crackle. */
  function makeDesk(ctx) {
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -10;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.12;
    const round = ctx.createWaveShaper();
    round.oversample = '2x';
    // Straight up to 0.7, and then bent over so that it never gets past 1. Beyond 1 in, the curve stays at its end.
    round.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = (i / 1024 - 1) * 2;
      const a = Math.abs(x);
      return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.23 * Math.tanh((a - 0.7) / 0.23));
    });
    const half = ctx.createGain();
    half.gain.value = 0.5; // the curve is written for -2 to 2
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(limit).connect(half).connect(round).connect(ctx.destination);
    return out;
  }

  function makeSound() {
    let ctx = null;
    let band = null;
    let out = null;
    let on = false;
    let wall = null;
    function build() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      out = makeDesk(ctx);
      band = makeBand(ctx, out);
      return true;
    }
    const ready = () => on && band && ctx.state === 'running';
    return {
      get on() {
        return on;
      },
      set on(v) {
        on = v;
        if (out) out.gain.setTargetAtTime(on ? LOUD : 0, ctx.currentTime, 0.02);
      },
      wake() {
        if (!on || (!ctx && !build())) return;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        out.gain.setTargetAtTime(LOUD, ctx.currentTime, 0.02);
      },
      frame(G, { muffled = false } = {}) {
        if (!ready()) return;
        if (wall !== muffled) band.muffle((wall = muffled), ctx.currentTime);
        if (!G.over) band.play(G, ctx.currentTime);
      },
      hear(name, data) {
        if (ready()) band.effect(name, ctx.currentTime + 0.001, data);
      },
      stop() {
        if (out) out.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      },
      close() {
        if (ctx) ctx.close().catch(() => {});
        ctx = band = null;
      },
    };
  }

  Object.assign(EY, { TUNES, LOUD, makeDesk, makeBand, makeSound });
})();
