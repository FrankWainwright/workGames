// Hobnail: the sound, all of it made here from noise and simple waves. Nothing is played before the first key or click.
//
//   const sound = Hobnail.makeSound(); sound.on(true);
//   sound.air({ wind, height, cave, hum, motor, crane, train, sing, rain });     every frame, 0 to 1 each
//   sound.step(metres, big);  sound.horn(metres, deep);  sound.foot(kind);  sound.line();  sound.hit();  sound.jet(0..1)
//
// A giant's step comes as late as sound takes to get here (340 m a second): the foot is down, and then you hear it.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { min, max, exp, random } = Math;
  H.makeSound = () => {
    let ac = null, out, noise, wind, low, wet, cave, hum, jet, rush, song, room, whine, live = false;
    const node = (make, set = {}, to = out) => { const n = ac[make](); for (const [k, v] of Object.entries(set)) if (n[k] && n[k].setValueAtTime) n[k].value = v; else n[k] = v; if (to) n.connect(to); return n; };
    const source = (filter, gain, loop = true) => { const g = node('createGain', { gain }), f = node('createBiquadFilter', filter, g), s = node('createBufferSource', { buffer: noise, loop }, f); s.start(0, random() * 3); return { g, f, s }; };
    function start() {
      if (ac) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = 0; const squeeze = ac.createDynamicsCompressor(); out.connect(squeeze); squeeze.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.35 + b * 3; }
      // a big empty place: a tail made of noise that dies away
      const tail = ac.createBuffer(2, ac.sampleRate * 3.2, ac.sampleRate); for (let c = 0; c < 2; c++) { const t = tail.getChannelData(c); for (let i = 0; i < t.length; i++) t[i] = (random() * 2 - 1) * exp((-i / ac.sampleRate) * 1.9); } const conv = node('createConvolver', { buffer: tail }, node('createGain', { gain: 0.35 })); room = node('createGain', { gain: 1 }, null); room.connect(out); room.connect(conv);
      wind = source({ type: 'bandpass', frequency: 420, Q: 0.7 }, 0); low = source({ type: 'lowpass', frequency: 90, Q: 0.4 }, 0); wet = source({ type: 'highpass', frequency: 2600, Q: 0.3 }, 0); jet = source({ type: 'bandpass', frequency: 1300, Q: 0.8 }, 0); rush = source({ type: 'bandpass', frequency: 600, Q: 0.6 }, 0); song = node('createGain', { gain: 0 }); { const f = node('createBiquadFilter', { type: 'lowpass', frequency: 900 }, song); song.tones = [[96, 'sawtooth'], [144.5, 'triangle'], [290, 'triangle']].map(([v, type]) => { const o = node('createOscillator', { frequency: v, type }, f); o.start(); return [o, v]; }); }
      cave = node('createGain', { gain: 0 }); for (const f of [55, 82.6, 110.4]) node('createOscillator', { frequency: f, type: 'sine' }, cave).start(); whine = node('createGain', { gain: 0 }); { const f = node('createBiquadFilter', { type: 'bandpass', frequency: 640, Q: 1.4 }, whine); whine.pitch = [node('createOscillator', { frequency: 118, type: 'sawtooth' }, f), node('createOscillator', { frequency: 237, type: 'sawtooth' }, f)]; whine.pitch.forEach((o) => o.start()); } hum = node('createGain', { gain: 0 }); const hf = node('createBiquadFilter', { type: 'lowpass', frequency: 160 }, hum); for (const f of [36, 36.7, 72.3]) node('createOscillator', { frequency: f, type: 'sawtooth' }, hf).start();
    }
    const to = (p, v, t = 0.25) => p.setTargetAtTime(v, ac.currentTime, t);
    function thump(when, f0, f1, long, loud, to_ = room) { const g = node('createGain', { gain: 0 }, to_), o = node('createOscillator', { type: 'sine' }, g); o.frequency.setValueAtTime(f0, when); o.frequency.exponentialRampToValueAtTime(f1, when + long * 0.5); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + 0.012); g.gain.exponentialRampToValueAtTime(0.0006, when + long); o.start(when); o.stop(when + long + 0.05); }
    function burst(when, freq, q, long, loud, type = 'bandpass', to_ = room) { const g = node('createGain', { gain: 0 }, to_), f = node('createBiquadFilter', { type, frequency: freq, Q: q }, g), s = node('createBufferSource', { buffer: noise, loop: true }, f); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + 0.008); g.gain.exponentialRampToValueAtTime(0.0006, when + long); s.start(when, random() * 3); s.stop(when + long + 0.05); }
    const ok = () => live && ac && ac.state === 'running';
    return {
      get live() { return live; },
      on(v) { live = v; if (v) start(); if (!ac) return; if (v && ac.state !== 'running') ac.resume().catch(() => {}); to(out.gain, v ? 0.8 : 0, 0.1); },
      hush(v) { if (ac) to(out.gain, v || !live ? 0 : 0.8, 0.15); },
      air({ wind: w = 0, height = 0, cave: c = 0, hum: k = 0, motor = 0, crane = 0, train = 0, sing = 1, rain = 0 }) { if (!ok()) return; const gust = 0.8 + 0.2 * Math.sin(ac.currentTime * 0.6) * Math.sin(ac.currentTime * 0.23 + 1); to(wind.g.gain, (0.05 + 0.3 * w) * gust * (1 - c * 0.7)); to(wind.f.frequency, 260 + 500 * w + 260 * height); to(low.g.gain, 0.1 + 0.16 * motor); to(wet.g.gain, rain * 0.16 * (0.85 + 0.15 * gust), 0.6); to(cave.gain, c * 0.035, 1); to(hum.gain, k * 0.2, 0.4); to(rush.g.gain, 0.9 * train * train, 0.09); to(rush.f.frequency, 260 + 620 * sing, 0.09); to(song.gain, 0.07 * train, 0.1); song.tones.forEach(([o, v]) => to(o.frequency, v * sing, 0.08)); to(whine.gain, crane ? 0.02 + 0.05 * crane : 0, 0.08); whine.pitch.forEach((o, i) => to(o.frequency, (i ? 237 : 118) * (0.7 + 0.5 * crane), 0.12)); },
      /** Two notes on a pipe: something is ready. */
      chime() { if (!ok()) return; const t = ac.currentTime; [392, 587].forEach((f, i) => { const g = node('createGain', { gain: 0 }, room), o = node('createOscillator', { type: 'triangle', frequency: f }, g); g.gain.setValueAtTime(0, t + i * 0.22); g.gain.linearRampToValueAtTime(0.16, t + i * 0.22 + 0.02); g.gain.exponentialRampToValueAtTime(0.0006, t + i * 0.22 + 1.3); o.start(t + i * 0.22); o.stop(t + i * 0.22 + 1.4); }); },
      jet(v) { if (ok()) to(jet.g.gain, v * 0.22, 0.05); },
      /** metres away; big: tens of metres that the foot measures. */
      step(metres, big) { if (!ok()) return; const t = ac.currentTime + metres / 340, near = 1 / (1 + metres / (60 + big * 6)), l = min(1, big / 40); if (near * l < 0.004) return; thump(t, 70 - 34 * l, 24 - 6 * l, 1.1 + 2.4 * l, min(1.1, near * (0.35 + l))); burst(t, 130, 0.5, 1.2 + 2 * l, near * (0.3 + 0.7 * l), 'lowpass'); burst(t + 0.05, 700, 0.5, 0.6 + l, near * near * 0.35); },
      horn(metres, deep = 1) { if (!ok()) return; const t = ac.currentTime + metres / 340, near = min(0.3, 90 / (metres + 250)), g = node('createGain', { gain: 0 }, room), f = node('createBiquadFilter', { type: 'lowpass', frequency: 120 }, g); f.frequency.setValueAtTime(110, t); f.frequency.linearRampToValueAtTime(420, t + 1.2); f.frequency.linearRampToValueAtTime(140, t + 4.6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(near, t + 0.9); g.gain.setValueAtTime(near, t + 3); g.gain.exponentialRampToValueAtTime(0.0005, t + 5.4); for (const [k, d] of [[1, 0], [1.5, 0.2], [2.01, -0.3], [0.5, 0]]) { const o = node('createOscillator', { type: 'sawtooth', detune: d * 20 }, f); o.frequency.setValueAtTime(52 * deep * k * 0.94, t); o.frequency.linearRampToValueAtTime(52 * deep * k, t + 0.7); o.start(t); o.stop(t + 5.6); } },
      foot(what) { if (!ok()) return; const t = ac.currentTime, r = 0.9 + random() * 0.25; if (what === 'iron') { burst(t, 1900 * r, 5, 0.09, 0.16); burst(t, 520 * r, 7, 0.16, 0.22); } else if (what === 'snow') burst(t, 900 * r, 0.7, 0.13, 0.2, 'bandpass'); else if (what === 'ice') burst(t, 2600 * r, 2, 0.07, 0.12); else if (what === 'water') { burst(t, 700 * r, 0.6, 0.34, 0.2); burst(t + 0.06, 1700 * r, 1.2, 0.2, 0.08); } else if (what === 'stone') { burst(t, 760 * r, 1.6, 0.07, 0.2); burst(t, 2300 * r, 3, 0.04, 0.06); } else burst(t, 420 * r, 0.8, 0.12, 0.2); },
      line() { if (!ok()) return; const t = ac.currentTime; burst(t, 3000, 1, 0.16, 0.3); thump(t, 210, 70, 0.18, 0.35); burst(t + 0.1, 5200, 4, 0.5, 0.05); },
      hit(loud = 1) { if (!ok()) return; const t = ac.currentTime; thump(t, 160, 48, 0.22, 0.4 * loud); burst(t, 1500, 3, 0.14, 0.2 * loud); },
      stop() { if (ac) ac.close().catch(() => {}); ac = null; live = false; },
    };
  };
})();
