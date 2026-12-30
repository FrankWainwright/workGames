// Hobnail: what one hears in the truck: the stove, the kettle, the clock, rain on the roof, doors and drawers, and the radio. Made here, like all sound.
//
//   const room = Hobnail.makeRoomSound(ac, to, noise);      sound.js makes it, and plays it through sound.home(...) and sound.room(kind)
//   room.step({ near, fire, kettle, water, rain, radio })   every frame: how close he is to all of it (0 to 1), and how strong each of it is
//   room.play(kind)                                         'door', 'drawer', 'latch', 'stove', 'log', 'curtain', 'switch', 'pour', 'sip', 'seat' ...
//
// A tune of the radio is a list of chords, one for every bar, and a melody: [note, beats, note, beats ...], notes as on a piano (60 is the C in the middle, 0 a rest).
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { random, min } = Math;
  const TUNES = [null,
    { pace: 70, bar: 4, chords: 'F Dm Bb C F Am Bb C Dm Am Bb F Gm C F F', melody: [69, 2, 72, 1, 69, 1, 65, 3, 67, 1, 74, 2, 72, 1, 69, 1, 67, 4, 69, 1, 72, 1, 77, 2, 76, 2, 72, 2, 74, 1.5, 72, 0.5, 70, 1, 69, 1, 67, 3, 0, 1, 65, 1, 69, 1, 74, 2, 72, 3, 69, 1, 70, 1, 74, 1, 77, 1, 74, 1, 72, 4, 70, 2, 69, 1, 67, 1, 64, 1, 67, 1, 70, 1, 67, 1, 65, 4, 0, 4], voice: 'bell' },
    { pace: 126, bar: 3, chords: 'Dm Dm A A Dm Gm A Dm F F C C Gm Dm A Dm', melody: [69, 1, 74, 1, 76, 1, 77, 2, 76, 1, 73, 2, 76, 1, 69, 3, 69, 1, 74, 1, 77, 1, 79, 2, 77, 1, 76, 1, 73, 1, 76, 1, 74, 3, 77, 1, 81, 1, 77, 1, 72, 2, 77, 1, 76, 1, 79, 1, 76, 1, 72, 3, 74, 1, 79, 1, 82, 1, 81, 2, 77, 1, 76, 1, 77, 0.5, 76, 0.5, 73, 1, 74, 3], voice: 'reed' },
  ];
  const ROOT = { C: 48, D: 50, F: 53, G: 55, A: 57, Bb: 58 }, hz = (n) => 440 * 2 ** ((n - 69) / 12);

  H.makeRoomSound = (ac, to, noise) => {
    const node = (make, set = {}, dest = null) => { const n = ac[make](); for (const [k, v] of Object.entries(set)) if (n[k] && n[k].setValueAtTime) n[k].value = v; else n[k] = v; if (dest) n.connect(dest); return n; };
    const out = node('createGain', { gain: 0 }, to), air = (type, frequency, Q) => { const g = node('createGain', { gain: 0 }, out), f = node('createBiquadFilter', { type, frequency, Q }, g), s = node('createBufferSource', { buffer: noise, loop: true }, f); s.start(0, random() * 3); return g; };
    const glow = air('lowpass', 170, 0.5), hiss = air('bandpass', 3400, 0.8), boil = air('bandpass', 320, 1.6), tap = air('bandpass', 1900, 0.7), rain = air('bandpass', 1250, 0.5), drops = air('highpass', 4200, 0.4);
    // a loudspeaker as big as a hand
    const box = node('createGain', { gain: 0 }, out), low = node('createBiquadFilter', { type: 'lowpass', frequency: 2500, Q: 0.7 }, box), set = node('createBiquadFilter', { type: 'highpass', frequency: 260, Q: 0.6 }, low); { const g = node('createGain', { gain: 0.012 }, set), s = node('createBufferSource', { buffer: noise, loop: true }, g); s.start(); }
    const slide = (p, v, t = 0.2) => p.setTargetAtTime(v, ac.currentTime, t);
    const burst = (when, frequency, Q, long, loud, type = 'bandpass', dest = out) => { loud *= 1 + Q * 0.4; /* a narrow band lets less through */ const g = node('createGain', { gain: 0 }, dest), f = node('createBiquadFilter', { type, frequency, Q }, g), s = node('createBufferSource', { buffer: noise, loop: true }, f); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, when + long); s.start(when, random() * 3); s.stop(when + long + 0.03); };
    const swish = (when, a, b, long, loud) => { const g = node('createGain', { gain: 0 }, out), f = node('createBiquadFilter', { type: 'bandpass', frequency: a, Q: 0.9 }, g), s = node('createBufferSource', { buffer: noise, loop: true }, f); f.frequency.setValueAtTime(a, when); f.frequency.linearRampToValueAtTime(b, when + long); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + long * 0.3); g.gain.linearRampToValueAtTime(0.0005, when + long); s.start(when, random() * 3); s.stop(when + long + 0.03); };
    const tone = (when, f0, f1, long, loud, type = 'sine', dest = out) => { const g = node('createGain', { gain: 0 }, dest), o = node('createOscillator', { type }, g); o.frequency.setValueAtTime(f0, when); o.frequency.exponentialRampToValueAtTime(f1, when + long); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, when + long); o.start(when); o.stop(when + long + 0.03); };
    const creak = (when, f, long, loud) => { const g = node('createGain', { gain: 0 }, out), b = node('createBiquadFilter', { type: 'bandpass', frequency: f * 9, Q: 5 }, g), o = node('createOscillator', { type: 'sawtooth' }, b); o.frequency.setValueAtTime(f, when); o.frequency.linearRampToValueAtTime(f * 1.5, when + long * 0.6); o.frequency.linearRampToValueAtTime(f * 1.2, when + long); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + long * 0.3); g.gain.linearRampToValueAtTime(0.0005, when + long); o.start(when); o.stop(when + long + 0.02); };
    const PLAY = {
      door: (t) => { creak(t, 34, 0.55, 0.12); tone(t + 0.95, 130, 55, 0.18, 0.3); burst(t + 0.95, 900, 2, 0.09, 0.2); }, drawer: (t) => { swish(t, 500, 900, 0.22, 0.14); tone(t + 0.2, 180, 80, 0.09, 0.2); }, latch: (t) => { burst(t, 2400, 5, 0.04, 0.2); creak(t + 0.05, 60, 0.25, 0.06); }, stove: (t) => { creak(t, 90, 0.3, 0.07); burst(t + 0.3, 1500, 7, 0.22, 0.24); tone(t + 0.3, 420, 380, 0.3, 0.06); },
      log: (t) => { tone(t, 150, 62, 0.14, 0.32); burst(t, 700, 1.5, 0.12, 0.25); for (let i = 0; i < 9; i++) burst(t + 0.1 + random() * 0.8, 2600 + random() * 2600, 3, 0.03, 0.05 + random() * 0.09); }, curtain: (t) => { swish(t, 1500, 3200, 0.5, 0.22); for (let i = 0; i < 6; i++) burst(t + i * 0.07, 5200, 9, 0.05, 0.05); }, switch: (t) => { burst(t, 3200, 6, 0.03, 0.28); burst(t + 0.035, 2100, 6, 0.03, 0.16); },
      kettle: (t) => { burst(t, 1700, 9, 0.35, 0.16); tone(t, 520, 500, 0.3, 0.05); }, boil: (t) => tone(t, 900, 1650, 1.8, 0.035), pour: (t) => { swish(t, 700, 1900, 1.4, 0.3); }, sip: (t) => { swish(t, 1300, 2300, 0.28, 0.12); tone(t + 0.45, 300, 170, 0.12, 0.08); burst(t + 1.1, 2600, 9, 0.12, 0.08); }, seat: (t) => { swish(t, 340, 180, 0.3, 0.3); creak(t + 0.08, 48, 0.2, 0.04); }, crank: (t) => { for (let i = 0; i < 16; i++) burst(t + i * 0.18, 1700 + (i % 2) * 500, 7, 0.04, 0.2); }, sleep: (t) => swish(t, 420, 160, 0.9, 0.12),
    };
    let on = 0, next = 0, beat = 0, bar = 0, note = 0, crack = 0, tick = 0, side = 0, pat = 0;
    function music(k) { // a bar at a time, a little ahead
      const T = TUNES[k], now = ac.currentTime; if (k !== on) { on = k; next = now + 0.25; bar = note = 0; } if (!T) return; beat = 60 / T.pace; while (next < now + 0.35) {
        const c = T.chords.split(' '), q = c[bar % c.length], minor = q.endsWith('m'), r = ROOT[minor ? q.slice(0, -1) : q], C = [r, r + (minor ? 3 : 4), r + 7]; const soft_ = T.voice === 'bell' ? 0.9 : 0.35;
        tone(next, hz(r - 12), hz(r - 12), beat * (T.bar === 3 ? 0.9 : 1.9), 0.3, 'triangle', set); if (T.bar === 4) { tone(next + beat * 2, hz(r - 5), hz(r - 5), beat * 1.7, 0.2, 'triangle', set); C.forEach((n, i) => tone(next + beat * (0.5 + i * 0.5), hz(n + 12), hz(n + 12), beat * 2.4, 0.09, 'sine', set)); } else for (const b of [1, 2]) C.forEach((n) => tone(next + beat * b, hz(n + 12), hz(n + 12), beat * soft_, 0.05, 'sawtooth', set));
        for (let b = 0; b < T.bar - 0.01;) { const n = T.melody[note], l = T.melody[note + 1]; if (n) { if (T.voice === 'bell') { tone(next + b * beat, hz(n), hz(n), beat * l * 1.5 + 0.4, 0.22, 'sine', set); tone(next + b * beat, hz(n) * 4, hz(n) * 4, 0.35, 0.03, 'sine', set); } else for (const d of [0.997, 1.004]) { const g = node('createGain', { gain: 0 }, set), o = node('createOscillator', { type: 'sawtooth', frequency: hz(n) * d }, g), t = next + b * beat; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.075, t + 0.05); g.gain.setValueAtTime(0.075, t + beat * l * 0.8); g.gain.linearRampToValueAtTime(0, t + beat * l * 0.97); o.start(t); o.stop(t + beat * l); } } b += l; note = (note + 2) % T.melody.length; }
        next += beat * T.bar; bar++; }
    }
    return {
      play(kind) { if (PLAY[kind]) PLAY[kind](ac.currentTime + 0.01); },
      step({ near = 0, fire = 0, kettle = 0, water = 0, rain: wetness = 0, radio = 0 }) {
        slide(out.gain, near, 0.15); if (near < 0.01) { on = 0; return; } const t = ac.currentTime; slide(glow.gain, 0.16 * fire); slide(hiss.gain, kettle > 0.6 ? (kettle - 0.6) * 0.09 : 0); slide(boil.gain, kettle > 0.35 ? (kettle - 0.35) * 0.3 : 0); slide(tap.gain, water ? 0.09 : 0, 0.08); slide(rain.gain, 0.2 * wetness, 0.6); slide(drops.gain, 0.05 * wetness, 0.6); slide(box.gain, radio ? 0.5 : 0, 0.05);
        if (t > crack) { crack = t + 0.05 + random() ** 3 * 1.6 / (0.3 + fire); if (fire > 0.15) burst(t, 1800 + random() * 3800, 2 + random() * 5, 0.015 + random() * 0.03, min(0.2, 0.03 + random() ** 4 * 0.3) * fire); } if (t > tick) { tick = t + 1; side = 1 - side; burst(t, side ? 3900 : 3300, 12, 0.025, 0.05); } if (wetness > 0.1 && t > pat) { pat = t + (0.02 + random() * 0.12) / wetness; burst(t, 900 + random() * 1700, 4, 0.03, 0.025 + random() * 0.045); }
        if (radio === 3) { if (on !== 3) { on = 3; next = t; } while (next < t + 0.2) { tone(next, 880, 880, 0.09, 0.05, 'sine', set); next += 2.4; } } else music(radio);
      },
    };
  };
  H.TUNES = TUNES;
})();
