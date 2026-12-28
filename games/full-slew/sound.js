// Full Slew: the sound, all made here.
//
//   const sound = FullSlew.makeSound();
//   sound.on = true;               // everything
//   sound.wake();                  // on a click or a key press: before one the browser keeps it quiet
//   sound.frame(car);              // every frame of a race
//   sound.hear(name, data);        // the player's events, from race.js
//   sound.music = true;            // the music too (music.js)
//   sound.tune('hadal');           // the tune of a circuit
//   sound.beat(car);               // every frame, also in the menus (null): plays on, and builds up with the speed
//   sound.hush(); sound.close();   // hush: only the car
//
// Lifters do not squeal, they sing: sliding sounds like a finger on the rim of a glass, higher the wider the angle.
// Past the speed of sound the car leaves its own noise behind, so everything drops to a hum and rushing air.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

  function makeSound() {
    let ctx = null;
    let parts = null;
    let on = false;
    let music = null; // the player of music.js, once there is something to play on
    let wanted = true; // whether there should be music
    let tune = 'carousel';

    function build() {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const out = ctx.createGain();
      out.gain.value = 0;
      const limit = ctx.createDynamicsCompressor();
      out.connect(limit).connect(ctx.destination);
      const bell = ctx.createGain(); // what is heard in the menus too
      bell.gain.value = 0.5;
      bell.connect(limit);
      const band = ctx.createGain();
      band.gain.value = 0;
      band.connect(limit);
      music = FS.makeMusic(ctx, band);
      music.play(tune);
      const n = ctx.sampleRate * 2;
      const noise = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const gain = (to, v = 0) => {
        const g = ctx.createGain();
        g.gain.value = v;
        g.connect(to);
        return g;
      };
      const filter = (to, type, f, q = 0.7) => {
        const b = ctx.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        b.Q.value = q;
        b.connect(to);
        return b;
      };
      const tone = (to, type, detune = 0) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.detune.value = detune;
        o.connect(to);
        o.start();
        return o;
      };
      const hiss = (to) => {
        const s = ctx.createBufferSource();
        s.buffer = noise;
        s.loop = true;
        s.connect(to);
        s.start();
        return s;
      };
      const engineOut = gain(out);
      const shell = filter(engineOut, 'lowpass', 2000, 1.2);
      const engine = [tone(shell, 'sawtooth'), tone(shell, 'sawtooth', 11), tone(gain(shell, 0.5), 'square', -1205)];
      const windOut = gain(out);
      const wind = filter(windOut, 'bandpass', 600, 0.5);
      hiss(wind);
      const songOut = gain(out);
      const song = [tone(songOut, 'sine'), tone(gain(songOut, 0.45), 'sine', 6), tone(gain(songOut, 0.2), 'triangle', 1200)];
      const jetOut = gain(out);
      const jet = filter(jetOut, 'lowpass', 700, 0.8);
      hiss(jet);
      const railOut = gain(out);
      hiss(filter(railOut, 'bandpass', 2600, 2.5));
      parts = { out, bell, band, noise, engineOut, shell, engine, windOut, wind, songOut, song, jetOut, jet, railOut };
    }

    const to = (param, value, quick = 0.05) => param.setTargetAtTime(value, ctx.currentTime, quick);

    /** One note: slides from f0 to f1. */
    function note(type, f0, f1, long, loud, when = 0, bus = parts.out) {
      const t = ctx.currentTime + when;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + long);
      g.gain.setValueAtTime(loud, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + long);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + long + 0.02);
    }
    function burst(f0, f1, long, loud) {
      const t = ctx.currentTime;
      const s = ctx.createBufferSource();
      const b = ctx.createBiquadFilter();
      const g = ctx.createGain();
      s.buffer = parts.noise;
      b.type = 'lowpass';
      b.frequency.setValueAtTime(f0, t);
      b.frequency.exponentialRampToValueAtTime(f1, t + long);
      g.gain.setValueAtTime(loud, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + long);
      s.connect(b).connect(g).connect(parts.out);
      s.start(t, Math.random());
      s.stop(t + long + 0.02);
    }

    return {
      get on() {
        return on;
      },
      set on(value) {
        on = value;
        // Before the first click or key there is no point: `wake` does it then.
        if (on && !ctx && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) build();
        if (!ctx) return;
        if (on) ctx.resume();
        to(parts.out.gain, 0, 0.05); // the next frame of a race turns it up again
        to(parts.bell.gain, on ? 0.5 : 0, 0.05);
        if (!on) to(parts.band.gain, 0, 0.05);
      },
      get music() {
        return wanted;
      },
      set music(value) {
        wanted = value;
      },
      wake() {
        if (on && !ctx) this.on = true;
        else if (on && ctx.state === 'suspended') ctx.resume();
      },
      tune(id) {
        tune = id;
        if (music) music.play(id);
      },
      beat(car) {
        if (!on || !ctx || ctx.state !== 'running') return;
        to(parts.band.gain, wanted ? (car ? 0.33 : 0.34) : 0, 0.3);
        if (!wanted) return;
        music.heat(car ? clamp((car.v - 60) / 200) * 0.7 + (car.boosting || car.supersonic ? 0.3 : 0) : 0.12);
        music.schedule(ctx.currentTime + 0.35);
      },
      frame(car) {
        if (!on || !ctx) return;
        const p = parts;
        to(p.out.gain, 0.5, 0.1);
        const v = car.v;
        const quiet = car.supersonic ? 0.3 : 1;
        const f = 46 + v * 0.42 + (car.boosting ? 24 : 0);
        p.engine.forEach((o) => to(o.frequency, f, 0.06));
        to(p.shell.frequency, (500 + v * 7) * (car.supersonic ? 0.28 : 1), 0.12);
        to(p.engineOut.gain, (car.air ? 0.05 : 0.085) * quiet + 0.01, 0.08);
        to(p.wind.frequency, 300 + v * 3.4, 0.1);
        to(p.windOut.gain, clamp(v / 385) ** 2 * (car.supersonic ? 0.34 : 0.22), 0.1);
        const slip = Math.abs(Math.atan2(Math.sin(car.nose - car.dir), Math.cos(car.nose - car.dir)));
        const sing = car.side && !car.air ? clamp(slip * 0.8) : 0;
        const base = 520 + slip * 380 + Math.sin(ctx.currentTime * 34) * 7;
        p.song.forEach((o) => to(o.frequency, base, 0.05));
        to(p.songOut.gain, sing * 0.075 * quiet, 0.05);
        to(p.jetOut.gain, car.boosting ? 0.5 : car.kick > 0 ? 0.3 : 0, 0.05);
        to(p.jet.frequency, car.boosting ? 1500 : 700, 0.2);
        to(p.railOut.gain, car.scraping ? 0.2 : 0, 0.02);
      },
      hear(name, data) {
        if (!on || !ctx) return;
        if (name === 'tick') note('triangle', 1250, 1100, 0.05, 0.1, 0, parts.bell);
        else if (name === 'light') note('square', 440, 440, 0.16, 0.12);
        else if (name === 'go' || name === 'line') note('square', 880, 880, 0.5, 0.14);
        else if (name === 'hunt') [740, 740].forEach((f, i) => note('square', f, f * 0.94, 0.09, 0.1, i * 0.14));
        else if (name === 'boost') burst(400, 5000, 0.35, 0.4);
        else if (name === 'dry') note('sine', 300, 110, 0.25, 0.12);
        else if (name === 'pad') {
          note('sawtooth', 300, 1300, 0.22, 0.09);
          note('sine', 600, 2600, 0.22, 0.09);
        } else if (name === 'slam') {
          burst(3000, 120, 0.45, 0.9);
          note('sine', 130, 34, 0.4, 0.6);
        } else if (name === 'hit') {
          burst(4200, 300, 0.22, 0.7);
          [392, 587, 784].forEach((f, i) => note('sawtooth', f, f * 1.02, 0.16, 0.09, i * 0.05));
        } else if (name === 'struck') {
          burst(1800, 90, 0.35, 0.9);
          note('sine', 160, 40, 0.3, 0.5);
        } else if (name === 'bump') burst(1200, 160, 0.16, 0.45);
        else if (name === 'land') note('sine', 110, 38, 0.3, clamp((data && data.hard) / 80, 0.12, 0.5));
        else if (name === 'mach' && data) {
          note('sine', 95, 24, 0.9, 0.9);
          burst(900, 60, 0.8, 0.8);
        } else if (name === 'fall') note('sine', 500, 60, 0.9, 0.15);
        else if (name === 'lap') [660, 880].forEach((f, i) => note('triangle', f, f, 0.18, 0.16, i * 0.1));
        else if (name === 'finish') [523, 659, 784, 1047].forEach((f, i) => note('triangle', f, f, 0.32, 0.18, i * 0.12, parts.bell));
      },
      hush() {
        if (ctx) to(parts.out.gain, 0, 0.05);
      },
      close() {
        if (ctx) ctx.close();
        ctx = music = null;
        on = false;
      },
    };
  }

  Object.assign(FS, { makeSound });
})();
