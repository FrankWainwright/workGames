// Full Slew: the music, played by a small band of oscillators. No recordings, and a tune for every circuit.
//
//   const music = FullSlew.makeMusic(ctx, out);     // any AudioContext, also an OfflineAudioContext
//   music.play('hadal');                            // changes at the next bar
//   music.heat(0.7);                                // 0 to 1: how many of the band play, and how bright
//   music.schedule(ctx.currentTime + 0.35);         // every frame: writes down the notes up to then
//
// A tune (TUNES) is four bars of sixteen steps, round and round, on four chords. Chords, bass and lead are steps of its
// scale, so nothing in it can be out of key. How to read the strings, one character a step:
//   drums  x a hit, o a soft one
//   bass   0–9 steps of the scale above the root of the chord
//   arp    0–9 up the notes of the chord: 0 1 2, and 3 is the first again, an octave up
//   lead   0–9 a–z steps of the scale from the key note, − holds the last one
// The band comes in one after the other as `heat` rises (WHEN). `full` is what only boost gets you: hats on every
// step, open ones between the kicks, the arp an octave up, and a lead that does not rest and is doubled.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

  const SCALES = {
    minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    harmonic: [0, 2, 3, 5, 7, 8, 11],
  };
  const WHEN = { pad: 0, arp: 0.08, hat: 0.22, kick: 0.3, bass: 0.34, snare: 0.45, clank: 0.5, lead: 0.62, full: 0.8 };

  // key: the note of the bass, as a MIDI number. swing: how late every other step is, as a part of a step.
  const TUNES = {
    // Meridian Bay: a night drive.
    carousel: {
      bpm: 122, key: 33, scale: 'minor', chords: [0, 5, 2, 6], voice: 'sawtooth', pluck: 'square',
      kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..o...o...o...oo', bass: '0.00.00.0.00.070',
      arp: ['0.2.3.2.4.3.2.1.'], lead: ['7---....9-7-6---', '5---....7-5-4---', '9---b-9-8-7-9---', 'd---c---b-9-8-6-'],
    },
    // Farside: one note, and what is under it.
    nightshift: {
      bpm: 134, key: 28, scale: 'phrygian', chords: [0, 0, 1, 0], voice: 'sawtooth', pluck: 'sawtooth',
      kick: 'x...x...x...x..x', snare: '....o.......x...', hat: 'o.x.o.x.o.x.o.xx', bass: '.000.000.000.017',
      arp: ['0.....3.....1...', '..2.....4.....3.'], lead: ['7-------8---7---', '................', '8-------a---8---', '7---5---4-------'],
    },
    // Infall: slow, and always going down.
    infall: {
      bpm: 108, key: 26, scale: 'dorian', chords: [0, 6, 3, 5], voice: 'sawtooth', pluck: 'triangle',
      kick: 'x.....x...x.....', snare: '........x.......', hat: 'o...o...o...o.o.', bass: '0--0--0-0--0--4-',
      arp: ['5.4.3.2.1.0.1.2.'], lead: ['e-----d-c---b---', 'c-----b-9-------', 'a-----9-7---9---', '8---7---5---4---'],
    },
    // Hadal: bells under water.
    hadal: {
      bpm: 106, key: 30, scale: 'minor', chords: [0, 5, 3, 4], voice: 'triangle', pluck: 'sine',
      kick: 'x.......x.x.....', snare: '....o.......o...', hat: '..o...o...o...o.', bass: '0.....0.4.....7.',
      arp: ['4..2..5..3..4.6.', '5..3..4..1..3.2.'], lead: ['e---------b-----', 'c---------9-----', 'a-----b---c-----', 'b---------------'],
    },
    // Thunderhead: flat out.
    thunderhead: {
      bpm: 146, key: 36, scale: 'minor', chords: [0, 6, 5, 4], voice: 'sawtooth', pluck: 'square',
      kick: 'x...x...x...x...', snare: '....x..o....x.oo', hat: 'x.o.x.o.x.o.x.o.', bass: '0070007000700474',
      arp: ['0.3.2.4.3.5.4.3.'], lead: ['7-9-b---b-c-b-9-', 'd---c-b-9-------', '5-7-9---c-b-9-7-', '8---b---d-------'],
    },
    // Crucible: hammers.
    crucible: {
      bpm: 128, key: 31, scale: 'phrygian', chords: [0, 1, 0, 6], voice: 'sawtooth', pluck: 'sawtooth',
      kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: 'o.o.o.o.o.o.o.o.', clank: '..x...x....x..x.', bass: '0.0..0.00.0..010',
      arp: ['0..3..0..4..0.3.'], lead: ['7---8-7-5-------', '8---a-8-7-------', '7---8-7-5---4---', '6---5---3-------'],
    },
    // Rime: ice and light.
    rime: {
      bpm: 118, key: 35, scale: 'lydian', chords: [0, 1, 5, 4], voice: 'triangle', pluck: 'triangle',
      kick: 'x...x...x...x...', snare: '............x...', hat: '..o.o.o...o.o.o.', bass: '0..0..0.0..0..4.',
      arp: ['6.4.5.3.4.2.5.7.', '7.5.6.4.5.3.4.6.'], lead: ['b-----d---e-----', 'f-----e---d-----', 'c-----b---9-----', 'b---a---b-------'],
    },
    // Gloamwood: something is dancing in there.
    gloamwood: {
      bpm: 114, key: 38, scale: 'dorian', chords: [0, 3, 6, 4], voice: 'triangle', pluck: 'sine', swing: 0.3,
      kick: 'x..x..x...x.x...', snare: '....x.......x..o', hat: 'o.oo.oo.o.oo.oo.', clank: '......x.......x.', bass: '0..0.4..7..4.0..',
      arp: ['0.23.2.43.2.1.2.', '3.45.4.32.4.3.1.'], lead: ['7-9-a-b---9-7---', 'a-b-c---b-a-----', 'd-c-b-9-b---9---', '8---b-9-8-7-----'],
    },
  };

  const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  /** How many half tones a step of a scale is above the key note. */
  const above = (scale, step) => scale[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7);

  function makeMusic(ctx, out) {
    const node = (type, set = {}, ...to) => {
      const n = ctx[`create${type}`]();
      for (const [name, value] of Object.entries(set)) {
        if (n[name] instanceof AudioParam) n[name].value = value;
        else n[name] = value;
      }
      let at = n;
      for (const next of to) at = at.connect(next);
      return n;
    };
    // Everything with a tone goes through `body`, which ducks under every kick.
    const drums = node('Gain', { gain: 0.9 }, out);
    const body = node('Gain', { gain: 1 }, out);
    const bright = node('BiquadFilter', { type: 'lowpass', frequency: 900, Q: 0.5 }, body);
    const low = node('Gain', { gain: 1 }, body);
    // An echo of three steps for the plucks and the lead.
    const echo = ctx.createDelay(1.5);
    const again = node('Gain', { gain: 0.36 });
    const damp = node('BiquadFilter', { type: 'lowpass', frequency: 2600, Q: 0.3 });
    echo.connect(damp).connect(again).connect(echo);
    again.connect(body);
    const wet = node('Gain', { gain: 0.5 }, echo);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0, r = 7; i < data.length; i++) {
      r = (r * 16807) % 2147483647;
      data[i] = (r / 2147483647) * 2 - 1;
    }

    let tune = null;
    let next = null;
    let heat = 0;
    let step = 0;
    let at = 0; // when that step is

    /** One note with a quick start and a slow end. */
    function pluck(type, f, t, long, loud, to, { cut = 0, attack = 0.004, detune = 0 } = {}) {
      const g = node('Gain', { gain: 0 });
      const o = node('Oscillator', { type, frequency: f, detune });
      if (cut) {
        const b = node('BiquadFilter', { type: 'lowpass', Q: 3 });
        b.frequency.setValueAtTime(cut, t);
        b.frequency.exponentialRampToValueAtTime(Math.max(90, cut * 0.22), t + long);
        o.connect(b).connect(g);
      } else o.connect(g);
      g.connect(to);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(loud, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0004, t + attack + long);
      o.start(t);
      o.stop(t + attack + long + 0.02);
      return { o, g };
    }
    function hiss(type, f, t, long, loud, to, Q = 0.8) {
      const g = node('Gain', { gain: 0 }, to);
      const s = node('BufferSource', { buffer: noise }, node('BiquadFilter', { type, frequency: f, Q }, g));
      g.gain.setValueAtTime(loud, t);
      g.gain.exponentialRampToValueAtTime(0.0004, t + long);
      s.start(t, (step * 0.137) % 0.7);
      s.stop(t + long + 0.02);
    }
    function pad(notes, t, long, loud) {
      for (const f of notes) {
        const g = node('Gain', { gain: 0 }, bright);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(loud, t + long * 0.25);
        g.gain.setValueAtTime(loud, t + long * 0.8);
        g.gain.linearRampToValueAtTime(0, t + long * 1.12);
        for (const detune of [-7, 7]) {
          const o = node('Oscillator', { type: tune.voice, frequency: f, detune }, g);
          o.start(t);
          o.stop(t + long * 1.15);
        }
      }
    }

    function write(t, long) {
      const i = step % 16;
      const bar = Math.floor(step / 16) % 4;
      const round = Math.floor(step / 64);
      const scale = SCALES[tune.scale];
      const root = tune.chords[bar];
      const plays = (who) => heat >= WHEN[who];
      const hit = (line) => (line ? { x: 1, o: 0.45 }[line[i]] || 0 : 0);
      const tone = (s, octave = 0) => hertz(tune.key + 12 * octave + above(scale, s));
      const chordTone = (n) => root + [0, 2, 4][n % 3] + 7 * Math.floor(n / 3);

      if (i === 0) pad([0, 1, 2, 4].map((n) => tone(chordTone(n), root > 3 ? 1 : 2)), t, long * 16, tune.voice === 'triangle' ? 0.04 : 0.036);

      const kick = plays('kick') && hit(tune.kick);
      if (kick) {
        const { o } = pluck('sine', 150, t, 0.3, 0.85 * kick, drums, { attack: 0.002 });
        o.frequency.setValueAtTime(155, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
        body.gain.setValueAtTime(0.5, t);
        body.gain.linearRampToValueAtTime(1, t + Math.min(0.24, long * 2.6));
      }
      const snare = plays('snare') && hit(tune.snare);
      if (snare) {
        hiss('bandpass', 1900, t, 0.17, 0.5 * snare, drums, 0.6);
        pluck('triangle', 190, t, 0.09, 0.3 * snare, drums);
      }
      const hat = plays('hat') && hit(tune.hat);
      const full = plays('full');
      if (hat || full) hiss('highpass', 7800, t, hat === 1 ? 0.07 : 0.035, 0.2 * (hat || 0.4), drums);
      if (full && i % 4 === 2) hiss('highpass', 6200, t, 0.16, 0.2, drums);
      if (plays('clank') && hit(tune.clank)) for (const [f, l] of [[523, 0.09], [791, 0.07], [1283, 0.05]]) pluck('square', f * (tune.swing ? 1.5 : 1), t, 0.1, l * 0.5, wet, { cut: 3200 });

      const b = tune.bass[i];
      if (plays('bass') && b >= '0' && b <= '9') {
        const f = tone(root + +b - (root > 4 ? 7 : 0));
        pluck('sawtooth', f, t, long * 1.7, 0.3, low, { cut: 260 + heat * 900 });
        pluck('sine', f, t, long * 1.7, 0.26, low);
      }

      const line = tune.arp[bar % tune.arp.length];
      const a = line[i];
      if (plays('arp') && a >= '0' && a <= '9') {
        const f = tone(chordTone(+a), 2);
        const loud = { square: 0.045, sawtooth: 0.05, triangle: 0.13, sine: 0.13 }[tune.pluck];
        const { g } = pluck(tune.pluck, f, t, long * 2.4, loud, bright, tune.pluck === 'sine' ? {} : { cut: 1200 + heat * 3000 });
        g.connect(wet);
        if (full) pluck('triangle', f * 2, t, long * 1.5, 0.07, bright).g.connect(wet);
      }

      // The lead rests every other round, so that it stays something to look forward to.
      const l = tune.lead[bar];
      if (plays('lead') && (round % 2 === 0 || full) && l[i] !== '.' && l[i] !== '-') {
        let held = 1;
        while (l[i + held] === '-') held++;
        const f = tone(parseInt(l[i], 36), 2);
        for (const detune of full ? [-6, 6, 1200] : [-6, 6]) {
          const o = node('Oscillator', { type: tune.voice === 'triangle' ? 'square' : 'sawtooth', frequency: f, detune });
          const cut = node('BiquadFilter', { type: 'lowpass', frequency: 1500 + heat * 1700, Q: 1 });
          const g = node('Gain', { gain: 0 }, body);
          g.connect(wet);
          o.connect(cut).connect(g);
          const end = t + held * long;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.055, t + 0.02);
          g.gain.setTargetAtTime(0.034, t + 0.03, 0.12);
          g.gain.setTargetAtTime(0, end - 0.02, 0.05);
          // A singer's shake on long notes.
          if (held > 3) for (let q = 0; q < 6; q++) o.detune.linearRampToValueAtTime(detune + (q % 2 ? 14 : -14), t + long * 2 + q * 0.09);
          o.start(t);
          o.stop(end + 0.3);
        }
      }
    }

    return {
      get tune() {
        return tune;
      },
      play(id) {
        const wanted = TUNES[id] || TUNES.carousel;
        if (!tune) tune = wanted;
        next = wanted === tune ? null : wanted;
      },
      heat(value) {
        // Up at once, down slowly: letting go of the boost should not stop the band.
        const v = clamp(value);
        heat = v > heat ? Math.min(v, heat + 0.02) : heat - (heat - v) * 0.004;
        bright.frequency.setTargetAtTime(700 + heat * heat * 5200, ctx.currentTime, 0.2);
      },
      schedule(until) {
        if (at < ctx.currentTime) at = ctx.currentTime + 0.06; // just started, or the page was asleep
        while (at < until) {
          if (next && step % 16 === 0) {
            tune = next;
            next = null;
            step = 0;
          }
          const long = 15 / tune.bpm;
          echo.delayTime.setValueAtTime(long * 3, at);
          write(at + (step % 2 ? (tune.swing || 0) * long : 0), long);
          at += long;
          step++;
        }
      },
    };
  }

  Object.assign(FS, { TUNES, makeMusic });
})();
