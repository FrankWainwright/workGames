// Fast Lane: what is on the radio. Six stations, one for each road, all of them made of notes: there are no recordings.
//
//   const { STATIONS, notesAt, next, player } = WorkGames.fastLaneRadio;
//   next('SURF 101.4', 1)                 // the name of the station after it, or '' for off: both ends join up
//   const radio = player(ac, out, noise); // an AudioContext, where it goes, and a second or two of noise
//   radio.tune('SURF 101.4');             // '' switches it off
//   radio.update();                       // every frame while it should play: writes the next quarter second
//
// How a station is written down. A bar has 16 steps. `chords` has one digit per bar, the step of the scale it stands on.
// In `bass`, `pick` and `stab` a digit is a note of that chord (0 root, 1 third, 2 fifth, 3 root an octave up, 4, 5); in
// `lead` it is a step of the scale from 1, going on with a, b, c after 9. '.' is silence and '-' holds the note. A part
// with several bars goes round at its own pace. Only the player touches the sound card, so the rest also runs in Node.
(function (G) {
  'use strict';
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const MINOR = [0, 2, 3, 5, 7, 8, 10];
  const BLUES = [0, 2, 4, 5, 7, 9, 10]; // major with a flat seventh
  const LYDIAN = [0, 2, 4, 6, 7, 9, 11];

  // Voices: wave, how loud, octaves up or down, seconds to die away (or null: as long as it is held), the top it lets through (Hz).
  const STATIONS = [
    {
      name: 'PINE FM 97.1', bpm: 104, root: 55, scale: MAJOR, chords: '15641544', // picked strings and a whistle
      bass: ['0.......2.......'], pick: ['0.2.1.2.3.2.1.2.'],
      lead: ['5---..3.5-6-5---', '2---..2.4-3-2---', '3---..3.5-6-8---', '6-5-4---........', '5---..3.5-6-9---', '8-7-5---..2-4---', '6---5-4-6-8-6---', '5-------........'],
      kick: 'x.......x.......', hat: '..x...x...x...x.',
      voices: { bass: ['sine', 0.3, -1, 0.7, 900], pick: ['triangle', 0.16, 0, 0.45, 3200], lead: ['sine', 0.13, 1, null, 4000] },
    },
    {
      name: 'SURF 101.4', bpm: 152, root: 52, scale: MINOR, chords: '11441764', // twang and a fast drummer
      bass: ['0.0.0.0.0.0.2.2.'], stab: ['....0.......0...'],
      lead: ['1.1.3.4.5---4.3.', '1.1.3.4.3---1...', '4.4.6.7.8---7.6.', '4.4.6.7.6---4...', '8---7.6.5---4.3.', '7---6.5.4---3.2.', '6.6.5.5.4.4.3.3.', '2.2.4.4.5-------'],
      kick: 'x...x...x.x.x...', snare: '....x.x.....x...', hat: 'x.x.x.x.x.x.x.x.',
      voices: { bass: ['triangle', 0.3, -1, 0.18, 900], stab: ['sawtooth', 0.05, 0, 0.12, 2400], lead: ['sawtooth', 0.13, 0, 0.35, 2600] }, echo: 0.3,
    },
    {
      name: 'MESA 88.9', bpm: 84, swing: 0.3, root: 57, scale: BLUES, chords: '141144115415', // twelve slow bars
      bass: ['0...1...2...1...', '0...2...3...2...'], stab: ['....0.......0...'],
      lead: ['5-----4-3---1---', '........3-4-5---', '8---7---5-------', '4-3-1-----------'],
      kick: 'x.......x.......', snare: '....x.......x...', hat: 'x..xx..xx..xx..x',
      voices: { bass: ['triangle', 0.32, -1, 0.5, 700], stab: ['triangle', 0.08, 0, 0.25, 1800], lead: ['sawtooth', 0.08, 0, null, 1700] }, echo: 0.2,
    },
    {
      name: 'QUAYSIDE 93.3', bpm: 76, root: 50, scale: MINOR, chords: '11441175', // dub: all bass and echo
      bass: ['0--.0.2.3--.2.0.', '0--.....0.1.2.1.'], stab: ['..0...0...0...0.'],
      lead: ['........5-4-3-1-', '................', '....3---4-5---4-', '3-1-............'],
      kick: '........x.......', snare: '........x......x', hat: 'x.x.x.xxx.x.x.x.',
      voices: { bass: ['sine', 0.46, -1, 0.4, 500], stab: ['square', 0.05, 1, 0.09, 1900], lead: ['square', 0.05, 1, null, 1500] }, echo: 0.55,
    },
    {
      name: 'SNOWLINE 92.6', bpm: 66, root: 57, scale: LYDIAN, chords: '1526', // bells over a slow chord
      pad: true, pick: ['0...2...1...3...', '4...2...3...1...'],
      lead: ['5-------........', '................', '7---9---8-------', '................'],
      voices: { pad: ['triangle', 0.07, 0, null, 1100], pick: ['sine', 0.13, 1, 1.4, 5000], lead: ['sine', 0.08, 1, null, 3000] }, echo: 0.5,
    },
    {
      name: 'NEON 104.0', bpm: 112, root: 54, scale: MINOR, chords: '16371635', // night drive
      bass: ['0.0.3.0.0.0.3.0.'], pad: true,
      lead: ['5-------4-3-----', '5---8---7---5---', '3-------4-5-----', '7-------........', '5-------4-3-----', '8---a---9---8---', '7---6---5---3---', '2-------........'],
      kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.',
      voices: { bass: ['sawtooth', 0.15, -1, 0.16, 900], pad: ['sawtooth', 0.03, 0, null, 1300], lead: ['sawtooth', 0.07, 1, null, 2600] }, echo: 0.35,
    },
  ];
  const byName = (name) => STATIONS.find((s) => s.name === name);

  const TONES = [0, 2, 4, 7, 9, 11]; // the notes of a chord, in steps of the scale from its root
  /** What starts on a step: [{ part, midi, steps }], and the drums as { part } alone. */
  function notesAt(st, step) {
    const bar = Math.floor(step / 16);
    const at = step % 16;
    const chord = parseInt(st.chords[bar % st.chords.length], 10) - 1;
    const pitch = (degree) => st.root + 12 * Math.floor(degree / 7) + st.scale[degree % 7];
    const out = [];
    const held = (line) => {
      let n = 1;
      while (line[at + n] === '-') n++;
      return n;
    };
    for (const part of ['bass', 'pick', 'stab', 'lead']) {
      if (!st[part]) continue;
      const line = st[part][bar % st[part].length];
      if (line[at] === '.' || line[at] === '-') continue;
      const n = parseInt(line[at], 36);
      const steps = held(line);
      if (part === 'lead') out.push({ part, midi: pitch(n - 1), steps });
      else if (part === 'stab') for (const q of [0, 1, 2]) out.push({ part, midi: pitch(chord + TONES[n + q]), steps });
      else out.push({ part, midi: pitch(chord + TONES[n]), steps });
    }
    if (st.pad && at === 0) for (const q of [0, 1, 2]) out.push({ part: 'pad', midi: pitch(chord + TONES[q]), steps: 16 });
    for (const part of ['kick', 'snare', 'hat']) if (st[part] && st[part][at] === 'x') out.push({ part });
    return out;
  }

  /** The station so many places further on. After the last one it is off, and then the first. */
  function next(name, by) {
    const all = [...STATIONS.map((s) => s.name), ''];
    const from = Math.max(0, all.indexOf(name));
    return all[(((from + by) % all.length) + all.length) % all.length];
  }

  function player(ac, out, noise) {
    let st = null;
    let bus = null; // what is on now; the last station fades out by itself
    let step = 0;
    let when = 0;
    // A small speaker in a door: no real bass, no real top.
    const speaker = ac.createGain();
    speaker.gain.value = 0.5;
    const low = ac.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 90;
    const high = ac.createBiquadFilter();
    high.type = 'lowpass';
    high.frequency.value = 6500;
    speaker.connect(low).connect(high).connect(out);

    function voice(note, t, long) {
      const [wave, loud, octaves, fades, top] = st.voices[note.part];
      const o = ac.createOscillator();
      const f = ac.createBiquadFilter();
      const g = ac.createGain();
      o.type = wave;
      o.frequency.value = 440 * 2 ** ((note.midi + 12 * octaves - 69) / 12);
      f.type = 'lowpass';
      f.frequency.value = top;
      const slow = note.part === 'pad' ? 0.35 : 0.012;
      const end = fades === null ? t + long : t + Math.max(fades, 0.05);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(loud, t + slow);
      if (fades === null) g.gain.setValueAtTime(loud, Math.max(t + slow, end - 0.08));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
      if (note.part === 'lead' && fades === null) {
        // Held notes waver a little, like something somebody plays.
        const v = ac.createOscillator();
        const depth = ac.createGain();
        v.frequency.value = 5.2;
        depth.gain.value = o.frequency.value * 0.006;
        v.connect(depth).connect(o.frequency);
        v.start(t + 0.15);
        v.stop(end + 0.1);
      }
      o.connect(f).connect(g).connect(bus.dry);
      if (note.part !== 'bass' && bus.echo) g.connect(bus.echo);
      o.start(t);
      o.stop(end + 0.1);
    }
    function drum(part, t) {
      const g = ac.createGain();
      g.connect(bus.dry);
      const [loud, long] = { kick: [0.55, 0.16], snare: [0.16, 0.14], hat: [0.05, 0.04] }[part];
      g.gain.setValueAtTime(loud, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + long);
      if (part === 'kick') {
        const o = ac.createOscillator();
        o.frequency.setValueAtTime(130, t);
        o.frequency.exponentialRampToValueAtTime(48, t + 0.1);
        o.connect(g);
        o.start(t);
        o.stop(t + long + 0.02);
        return;
      }
      const src = ac.createBufferSource();
      const f = ac.createBiquadFilter();
      src.buffer = noise;
      f.type = 'highpass';
      f.frequency.value = part === 'hat' ? 6000 : 1500;
      src.connect(f).connect(g);
      src.start(t, (step * 0.137) % 1);
      src.stop(t + long + 0.02);
    }
    /** What is between two stations. */
    function static_(t) {
      const src = ac.createBufferSource();
      const f = ac.createBiquadFilter();
      const g = ac.createGain();
      src.buffer = noise;
      f.type = 'bandpass';
      f.frequency.setValueAtTime(900, t);
      f.frequency.exponentialRampToValueAtTime(3200, t + 0.3);
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      src.connect(f).connect(g).connect(speaker);
      src.start(t);
      src.stop(t + 0.4);
    }
    return {
      get station() {
        return st ? st.name : '';
      },
      tune(name) {
        const to = byName(name) || null;
        if (to === st) return;
        const t = ac.currentTime;
        if (bus) {
          const old = bus;
          old.dry.gain.setTargetAtTime(0, t, 0.03);
          if (old.back) old.back.gain.setTargetAtTime(0, t, 0.05);
          setTimeout(() => old.dry.disconnect(), 1500);
          static_(t);
        }
        st = to;
        bus = null;
        if (!st) return;
        const dry = ac.createGain();
        dry.connect(speaker);
        bus = { dry };
        if (st.echo) {
          bus.echo = ac.createDelay(1);
          bus.echo.delayTime.value = Math.min(1, (60 / st.bpm) * 0.75);
          bus.back = ac.createGain();
          bus.back.gain.value = st.echo * 0.8;
          bus.echo.connect(bus.back).connect(bus.echo);
          bus.back.connect(dry);
        }
        step = 0;
        when = t + 0.3;
      },
      update() {
        if (!st) return;
        const now = ac.currentTime;
        if (when < now - 0.1) when = now + 0.05; // the page stood still
        const beat = 60 / st.bpm / 4;
        while (when < now + 0.25) {
          for (const note of notesAt(st, step)) note.midi ? voice(note, when, note.steps * beat) : drum(note.part, when);
          when += beat * (step % 2 ? 1 - (st.swing || 0) : 1 + (st.swing || 0));
          step++;
        }
      },
    };
  }

  G.fastLaneRadio = { STATIONS, notesAt, next, player };
})((globalThis.WorkGames = globalThis.WorkGames || {}));
