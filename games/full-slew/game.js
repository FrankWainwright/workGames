// Full Slew: a race on a ribbon in the sky, at about the speed of sound and mostly sideways.
//
// This file is the shell: loading, menus, keys and gamepad, the readouts and what is saved. The rest:
//   track.js   the road: circuits as lists of pieces, and what the road is like at any place
//   car.js     how a car drives (SPEC has the numbers to tune)
//   race.js    the start, laps, places, rivals, wakes and bumps
//   paint.js   colours of each circuit (THEMES) and the shaders
//   sky.js     the three skies, painted once
//   craft.js   the cars: four bodies, eight coats of paint
//   models.js  what stands beside the road
//   places.js  puts it there, and lays the road
//   look.js    draws a race
//   sound.js   makes the sounds
// The first three have no page code and also run in Node: dev/tests/full-slew-driver.cjs drives them.
WorkGames.registerGame('full-slew', {
  async mount(root, { signal, storage, exit }) {
    const { kit, h } = WorkGames;
    const at = 'games/full-slew/';
    await Promise.all([kit.css(`${at}style.css`), kit.script('games/_shared/vendor/three.min.js'), kit.script('games/_shared/library/core.js'), kit.script(`${at}track.js`)]);
    const L = WorkGames.library;
    await Promise.all([L.load('shapes', 'textures', 'three'), kit.script(`${at}car.js`).then(() => Promise.all([kit.script(`${at}race.js`), kit.script(`${at}cups.js`)])), kit.script(`${at}craft-more.js`).then(() => kit.script(`${at}craft.js`)), ...['paint', 'sky', 'models', 'places', 'place-hadal', 'place-thunderhead', 'place-crucible', 'place-rime', 'place-gloamwood', 'look', 'sound'].map((f) => kit.script(`${at}${f}.js`)), L.font('bebas-neue'), L.font('barlow-condensed')]);
    if (signal.aborted) return null;
    const FS = window.FullSlew;
    const LAPS = 3;
    const DEBUG = /[?&]debug\b/.test(location.search);
    const ADAPT = !DEBUG || /[?&]adapt\b/.test(location.search);
    const calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const CAMERAS = ['chase', 'low', 'nose'];
    const CAMERA_NAMES = { chase: 'Chase', low: 'Low', nose: 'Nose' };

    const prefs = { circuit: 'carousel', craft: 'razorbill', rivals: 'normal', gas: 'auto', graphics: 'high', sound: 'off', camera: 'chase', ...storage.get('prefs', {}) };
    if (!FS.CIRCUITS[prefs.circuit]) prefs.circuit = 'carousel';
    if (prefs.rivals !== 'none' && !FS.LEVELS[prefs.rivals]) prefs.rivals = 'normal';
    if (!CAMERAS.includes(prefs.camera)) prefs.camera = 'chase';
    if (!FS.CRAFTS[prefs.craft]) prefs.craft = 'razorbill';
    const save = () => storage.set('prefs', prefs);

    // ================================================================ the page
    root.classList.add('fs');
    const canvas = h('canvas', { class: 'fs-canvas' });
    const speed = h('span', { class: 'fs-speed' }, '0');
    const mach = h('span', { class: 'fs-mach' }, 'Mach 0.00');
    const needle = h('span', { class: 'fs-bar__fill' });
    const tank = h('span', { class: 'fs-tank__fill' });
    const tankBox = h('div', { class: 'fs-tank' }, tank, h('span', { class: 'fs-tank__label' }, 'Boost'));
    const angle = h('div', { class: 'fs-angle' });
    const dials = h('div', { class: 'fs-dials' }, angle, mach, h('div', { class: 'fs-readout' }, speed, h('span', { class: 'fs-unit' }, 'km/h')), h('div', { class: 'fs-bar' }, needle, h('span', { class: 'fs-bar__mach' })), tankBox);
    const map = h('canvas', { class: 'fs-map', width: 340, height: 340 });
    const call = h('div', { class: 'fs-call', role: 'status' });
    const help = h('div', { class: 'fs-help' });
    root.append(canvas, h('div', { class: 'fs-hud', hidden: true }, dials, map, help), call);
    const hudBox = root.querySelector('.fs-hud');
    const hud = kit.hud(root, [
      { id: 'place', label: 'Place', value: '–' },
      { id: 'lap', label: 'Lap', value: '–' },
      { id: 'time', label: 'Time', value: '0:00.0' },
      { id: 'best', label: 'Best lap', value: '–' },
    ]);
    const overlay = kit.overlay(root);

    let view;
    try {
      view = FS.makeView({ THREE: window.THREE, L, canvas, calm });
    } catch (error) {
      console.warn('[full-slew] WebGL unavailable', error);
      overlay.show({
        title: '3D graphics are turned off',
        text: 'This game needs WebGL, which this browser or PC has disabled. The other games still work.',
        buttons: [{ label: 'Back to menu', primary: true, onClick: exit }],
      });
      return null;
    }
    const sound = FS.makeSound();

    // ================================================================ state
    let mode = 'menu'; // menu | race | paused | done
    let race = null;
    let liveries = []; // who wears what, by car
    const chip = (i) => liveries[i].tag || liveries[i].main; // its colour on the map and in the results; a black car needs another
    let track = null;
    let results = 0; // seconds until the results come up
    let helpFor = 0;
    const tracks = {};
    const trackOf = (id) => tracks[id] || (tracks[id] = FS.makeTrack(FS.CIRCUITS[id]));
    const clock = (t) => {
      if (t == null) return '–';
      const tenths = Math.floor(t * 10 + 1e-6);
      return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
    };
    const nth = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n > 10 && n < 14) ? 0 : n % 10]}`;

    function enter(options) {
      track = trackOf(prefs.circuit);
      race = FS.makeRace({ track, laps: LAPS, ...options });
      race.tell = hear;
      liveries = FS.grid(prefs.craft);
      view.enter(track, race.cars, liveries);
      drawMap();
    }

    /** The show behind the start screen: your car, driving itself round an empty circuit. */
    function demo() {
      mode = 'menu';
      hudBox.hidden = true;
      hud.el.hidden = true;
      enter({ rivals: 0, level: 'hard', seed: 3, demo: true });
      race.tell = (name, data, car) => view.hear(name, data, car);
      for (let i = 0; i < 9 * 60; i++) race.step(1 / 60, {});
      race.laps = 1e9;
    }

    function start() {
      const alone = prefs.rivals === 'none';
      mode = 'race';
      results = 0;
      helpFor = 14;
      sound.on = prefs.sound === 'on';
      enter({ rivals: alone ? 0 : 7, level: alone ? 'normal' : prefs.rivals, seed: DEBUG ? 1 : 1 + Math.floor(Math.random() * 1e6) });
      hudBox.hidden = false;
      hud.el.hidden = false;
      hud.set('best', clock(storage.get(`lap:${track.id}`, null)));
      hud.set('lap', `1/${LAPS}`);
      help.textContent = `← → steer: hold it and the back comes out   ·   X boost   ·   ↓ brake${prefs.gas === 'manual' ? '   ·   ↑ throttle' : ''}   ·   C camera`;
      say('');
      overlay.hide();
    }

    let sayTimer = 0;
    function say(text, long = 1.1, kind = '') {
      call.textContent = text;
      call.dataset.kind = kind;
      call.classList.remove('is-in');
      if (!text) return;
      void call.offsetWidth; // start the animation again
      call.classList.add('is-in');
      sayTimer = long;
    }

    function hear(name, data, car) {
      view.hear(name, data, car);
      if (car.id !== 0) return;
      if (mode === 'race' || name === 'finish') sound.hear(name, data);
      if (name === 'light') say(String(data), 0.9, 'count');
      else if (name === 'go') say('Go!', 0.8, 'count');
      else if (name === 'mach' && data) say('Mach 1', 1.1, 'mach');
      else if (name === 'land' && data.turns && data.clean) say(data.turns > 1 ? `${data.turns} full turns` : 'Full turn', 1, 'good');
      else if (name === 'back') say('Back on the road', 1);
      else if (name === 'lap') {
        const t = car.laps[car.laps.length - 1];
        const record = kit.best(storage, `lap:${track.id}`, t, { lowerIsBetter: true });
        hud.set('best', clock(record.best));
        say(`${data === LAPS - 1 ? 'Last lap' : `Lap ${data + 1}`}   ${clock(t)}`, 1.6, record.isNew ? 'good' : '');
      } else if (name === 'finish') finish(car);
    }

    let outcome = null;
    function finish(car) {
      mode = 'done';
      results = 2.6;
      const lap = Math.min(...car.laps);
      const time = car.done;
      const alone = race.cars.length === 1;
      outcome = {
        alone,
        place: race.place(car),
        lap,
        time,
        lapRecord: kit.best(storage, `lap:${track.id}`, lap, { lowerIsBetter: true }),
        timeRecord: kit.best(storage, `race:${track.id}`, time, { lowerIsBetter: true }),
        top: car.best,
      };
      hud.set('best', clock(outcome.lapRecord.best));
      say(alone ? 'Finished' : outcome.place === 1 ? 'You win!' : `${nth(outcome.place)} place`, 2.4, outcome.place === 1 ? 'good' : '');
    }

    // ================================================================ panels
    const choice = (id, label, choices, onChange) => ({
      id,
      label,
      value: prefs[id],
      choices: choices.map(([value, text]) => ({ value, label: text })),
      onChange(value) {
        prefs[id] = value;
        save();
        if (onChange) onChange(value);
      },
    });
    const graphics = () =>
      choice('graphics', 'Graphics', [['high', 'High'], ['low', 'Low (slow PCs)']], () => {
        scale = 1;
        view.quality(prefs.graphics);
        size();
      });
    const sounds = () => choice('sound', 'Sound (M)', [['off', 'Off'], ['on', 'On']], () => (sound.on = prefs.sound === 'on' && mode !== 'menu'));
    const gas = () => choice('gas', 'Throttle', [['auto', 'Automatic'], ['manual', 'On ↑ or W']]);
    const cameras = () => choice('camera', 'Camera (C)', CAMERAS.map((c) => [c, CAMERA_NAMES[c]]));

    function menu() {
      sound.hush();
      demo();
      const about = h('p', { class: 'fs-about' }, FS.CIRCUITS[prefs.circuit].about);
      overlay.show({
        kicker: 'Early build',
        title: 'Full Slew',
        text: 'Cars that hang over the road, a road that loops, and a speed of sound to break. Hold a turn and the back steps out: sideways is how you get round, and it fills the boost.',
        content: about,
        options: [
          choice('circuit', 'Circuit', Object.values(FS.CIRCUITS).map((c) => [c.id, c.name]), () => {
            about.textContent = FS.CIRCUITS[prefs.circuit].about;
            demo();
          }),
          choice('craft', 'Car', Object.entries(FS.CRAFTS).map(([id, c]) => [id, c.name]), demo),
          choice('rivals', 'Rivals', [['none', 'None'], ...Object.entries(FS.LEVELS).map(([id, l]) => [id, l.name])]),
          gas(), cameras(), graphics(), sounds(),
        ],
        buttons: [
          { label: 'Race', primary: true, onClick: start },
          { label: 'Menu', onClick: exit },
        ],
      });
    }

    function pause() {
      if (mode !== 'race') return;
      mode = 'paused';
      sound.hush();
      overlay.show({
        title: 'Paused',
        text: '← → steer: tap to move over, hold it and the back comes out. X (or J) boost, ↓ brake, C camera, M sound, R start again. In the air, hold Space and steer to spin: a full turn fills the boost.',
        options: [gas(), cameras(), graphics(), sounds()],
        buttons: [
          { label: 'Go on', primary: true, onClick: resume },
          { label: 'Start again', onClick: start },
          { label: 'Leave the race', onClick: menu },
        ],
      });
    }
    function resume() {
      mode = 'race';
      overlay.hide();
    }

    function showResults() {
      const o = outcome;
      hudBox.hidden = hud.el.hidden = true;
      const first = race.order()[0];
      const rows = race.order().map((car, i) => {
        // Whoever is still out there gets the time their pace would give them.
        const t = car.done || race.time + (track.length * LAPS - car.s) / 285;
        return h('tr', { class: car.id ? '' : 'is-you' }, h('td', {}, nth(i + 1)), h('td', {}, h('i', { style: `background:${chip(car.id)}` }), car.name), h('td', {}, car === first ? clock(t) : `+${Math.max(0, t - first.done).toFixed(1)} s`));
      });
      overlay.show({
        kicker: o.timeRecord.isNew ? 'New best time' : o.lapRecord.isNew ? 'New best lap' : track.name,
        title: o.alone ? clock(o.time) : o.place === 1 ? 'You win!' : `${nth(o.place)} place`,
        content: o.alone ? null : h('table', { class: 'fs-table' }, h('tbody', {}, rows)),
        stats: [['Time', clock(o.time)], ['Best lap', clock(o.lap)], ['Top speed', `${Math.round(o.top * 3.6)} km/h`]],
        buttons: [
          { label: 'Race again', primary: true, onClick: start },
          { label: 'Change race', onClick: menu },
          { label: 'Menu', onClick: exit },
        ],
      });
    }

    // ================================================================ keys and gamepad
    const keys = kit.keyboard(signal, (event) => {
      if (event.repeat) return;
      const { code } = event;
      if (code === 'Escape' || code === 'KeyP') {
        if (mode === 'race') pause();
        else if (mode === 'paused') resume();
      } else if (code === 'KeyC' && mode === 'race') {
        prefs.camera = CAMERAS[(CAMERAS.indexOf(prefs.camera) + 1) % CAMERAS.length];
        save();
        kit.toast(root, `Camera: ${CAMERA_NAMES[prefs.camera]}`);
      } else if (code === 'KeyM' && mode !== 'menu') {
        prefs.sound = prefs.sound === 'on' ? 'off' : 'on';
        save();
        sound.on = prefs.sound === 'on';
        kit.toast(root, `Sound ${prefs.sound}`);
      } else if (code === 'KeyR' && mode === 'race') start();
    });
    kit.onHide(signal, pause);

    let startWas = false;
    /** What the player asks for now. Shift is left out on purpose: five taps of it bring up a Windows dialog. */
    function ask() {
      const out = {
        steer: keys.isDown('ArrowRight', 'KeyD') - keys.isDown('ArrowLeft', 'KeyA'),
        spin: keys.isDown('Space'),
        boost: keys.isDown('KeyX', 'KeyJ'),
        brake: keys.isDown('ArrowDown', 'KeyS') ? 1 : 0,
        throttle: prefs.gas === 'auto' || keys.isDown('ArrowUp', 'KeyW') ? 1 : 0,
      };
      const pad = navigator.getGamepads && [...navigator.getGamepads()].find((p) => p && p.connected && p.mapping === 'standard');
      if (pad) {
        const b = (i) => (pad.buttons[i] ? pad.buttons[i].value : 0);
        const x = pad.axes[0] || 0;
        const stick = Math.abs(x) < 0.12 ? 0 : (x - Math.sign(x) * 0.12) / 0.88;
        out.steer = Math.max(-1, Math.min(1, out.steer + stick + (b(15) - b(14))));
        out.spin = out.spin || b(0) > 0.5 || b(5) > 0.5;
        out.boost = out.boost || b(2) > 0.5 || b(1) > 0.5 || b(4) > 0.5;
        out.brake = Math.max(out.brake, b(6));
        out.throttle = Math.max(out.throttle, b(7));
        const pressed = b(9) > 0.5;
        if (pressed && !startWas) {
          if (mode === 'race') pause();
          else if (mode === 'paused') resume();
        }
        startWas = pressed;
      }
      return out;
    }

    // ================================================================ readouts
    let plan = null; // the circuit from above, drawn once
    let fit = null;
    function drawMap() {
      const S = map.width;
      let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
      for (let i = 0; i < track.N; i++) {
        [x0, x1] = [Math.min(x0, track.P[i * 3]), Math.max(x1, track.P[i * 3])];
        [z0, z1] = [Math.min(z0, track.P[i * 3 + 2]), Math.max(z1, track.P[i * 3 + 2])];
      }
      const k = (S - 44) / Math.max(x1 - x0, z1 - z0);
      fit = (x, z) => [S / 2 + (x - (x0 + x1) / 2) * k, S / 2 + (z - (z0 + z1) / 2) * k];
      plan = document.createElement('canvas');
      plan.width = plan.height = S;
      const g = plan.getContext('2d');
      g.lineJoin = g.lineCap = 'round';
      for (const [width, colour] of [[15, 'rgba(4, 8, 18, 0.75)'], [5, '#a9e9ff']]) {
        g.lineWidth = width;
        g.strokeStyle = colour;
        g.beginPath();
        for (let i = 0; i <= track.N; i += 6) {
          const j = i % track.N;
          const [x, y] = fit(track.P[j * 3], track.P[j * 3 + 2]);
          if (i && !(track.gap[j] && colour === '#a9e9ff')) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      }
    }
    function readouts() {
      const me = race.cars[0];
      const kmh = me.v * 3.6;
      speed.textContent = Math.round(kmh);
      mach.textContent = `Mach ${(me.v / FS.MACH).toFixed(2)}`;
      mach.classList.toggle('is-on', me.v >= FS.MACH);
      needle.style.transform = `scaleX(${Math.min(1, me.v / FS.SPEC.boostTop)})`;
      tank.style.transform = `scaleX(${me.energy})`;
      tankBox.classList.toggle('is-ready', me.energy > 0.35 && !me.boosting);
      tankBox.classList.toggle('is-burning', me.boosting);
      const slip = Math.round((Math.abs(Math.atan2(Math.sin(me.nose - me.dir), Math.cos(me.nose - me.dir))) * 180) / Math.PI);
      angle.textContent = me.air ? `Air ${me.airFor.toFixed(1)} s` : me.side ? `Slew ${slip}°` : '';
      if (mode === 'race') {
        hud.set('time', clock(Math.max(0, race.time)));
        hud.set('place', race.cars.length > 1 ? `${race.place(me)}/${race.cars.length}` : '–');
        hud.set('lap', `${Math.min(LAPS, me.laps.length + 1)}/${LAPS}`);
      }
      const g = map.getContext('2d');
      g.clearRect(0, 0, map.width, map.height);
      g.drawImage(plan, 0, 0);
      for (let i = race.cars.length - 1; i >= 0; i--) {
        const [x, , z] = track.spot(race.cars[i].s, 0);
        const [px, py] = fit(x, z);
        g.beginPath();
        g.arc(px, py, i ? 7 : 11, 0, Math.PI * 2);
        g.fillStyle = i ? chip(i) : '#ffffff';
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = i ? 'rgba(4, 8, 18, 0.85)' : '#ff4a1c';
        g.stroke();
      }
    }

    // ================================================================ the picture's size, lower on a slow PC
    let scale = 1;
    let slow = 0;
    let mean = 1 / 60;
    function size() {
      const ratio = (prefs.graphics === 'low' ? 0.6 : Math.min(window.devicePixelRatio || 1, 1.5)) * scale;
      view.size(Math.max(2, canvas.clientWidth), Math.max(2, canvas.clientHeight), ratio);
    }
    const watcher = new ResizeObserver(size);
    watcher.observe(canvas);
    function pace(dt) {
      if (!ADAPT || document.hidden) return;
      mean += (dt - mean) * 0.04;
      slow = mean > 1 / 42 ? slow + dt : 0;
      if (slow > 1.5 && scale > 0.5) {
        scale *= 0.82;
        slow = 0;
        mean = 1 / 60;
        size();
      }
    }

    function frame(dt) {
      if (mode === 'paused') return;
      if (mode === 'menu') race.step(dt, {});
      else race.step(dt, mode === 'race' ? (loop.pilot ? loop.pilot(race.cars[0], track) : ask()) : {});
      const me = race.cars[0];
      for (const car of race.cars) view.rub(car);
      view.frame(dt, race, mode === 'menu' ? { car: race.cars[0], camera: 'show' } : { car: me, camera: mode === 'done' ? 'orbit' : prefs.camera });
      if (mode !== 'menu') {
        readouts();
        sound.frame(me);
        helpFor -= dt;
        help.classList.toggle('is-gone', helpFor < 0 || mode === 'done');
      }
      sayTimer -= dt;
      if (sayTimer < 0) call.classList.remove('is-in');
      if (results > 0 && (results -= dt) <= 0) showResults();
      pace(dt);
    }
    const loop = kit.loop(signal, frame);

    view.quality(prefs.graphics);
    size();
    menu();
    loop.start();
    if (DEBUG) {
      window.__fullSlew = {
        FS, view, loop, frame, prefs, start, menu,
        get race() { return race; },
        get track() { return track; },
        get mode() { return mode; },
        /** Let a driver take the player's car: pilot(car, track) gives the keys. null gives them back. */
        set pilot(fn) { loop.pilot = fn; },
        /** So many seconds of racing without drawing. */
        skip(seconds, pilot = (car, t) => FS.pilot(car, t, { eye: 0.85, nerve: 0.95, thrift: 0.5, lane: 0 })) {
          for (let t = 0; t < seconds && mode === 'race'; t += 1 / 60) race.step(1 / 60, pilot(race.cars[0], track));
        },
      };
    }
    return () => {
      watcher.disconnect();
      loop.stop();
      sound.close();
      view.dispose();
      if (DEBUG) delete window.__fullSlew;
    };
  },
});
