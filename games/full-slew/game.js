// Full Slew: a race on a ribbon in the sky, at about the speed of sound and mostly sideways.
//
// This file is the shell: loading, what is being played (a cup, a single race, practice, a Grand Prix), keys and gamepad,
// the readouts and what is saved. The rest:
//   track.js       the road: circuits as lists of pieces, either way round, and what the road is like at any place
//   car.js         how a car drives (SPEC has the numbers to tune, CARS what each car is good at)
//   rivals.js      who the rivals are, and how each of them drives
//   race.js        the start, laps, places, wakes, bumps, slams, and flying laps
//   cups.js        cups, points, what they open; and the ghost of a lap
//   keys.js        which key does what, and changing that
//   menu.js        every page of the menus
//   paint.js       colours of the first three circuits (THEMES) and the shaders
//   sky.js         the skies, painted once
//   craft.js       the cars; craft-more.js has the four that have to be won
//   models.js      what stands beside the road
//   places.js      lays the road, and puts up the first three places; place-<id>.js has the others
//   look.js        draws a race
//   radio.js       names over the cars, who comes from behind, and what the rivals say
//   sound.js       makes the sounds, music.js the music
// The first five and keys.js have no page code and also run in Node: dev/tests/full-slew-driver.cjs drives them.
WorkGames.registerGame('full-slew', {
  async mount(root, { signal, storage, exit }) {
    const { kit, h } = WorkGames;
    const at = 'games/full-slew/';
    const own = (...names) => Promise.all(names.map((f) => kit.script(`${at}${f}.js`)));
    await Promise.all([kit.css(`${at}style.css`), kit.script('games/_shared/vendor/three.min.js'), kit.script('games/_shared/library/core.js'), own('track')]);
    const L = WorkGames.library;
    await Promise.all([
      L.load('shapes', 'textures', 'three'),
      own('car').then(() => own('rivals')).then(() => own('race', 'cups')),
      own('craft-more').then(() => own('craft')),
      own('paint', 'sky', 'models', 'places', 'place-hadal', 'place-thunderhead', 'place-crucible', 'place-rime', 'place-gloamwood', 'look', 'sound', 'music', 'keys', 'radio', 'menu'),
      L.font('bebas-neue'), L.font('barlow-condensed'),
    ]);
    if (signal.aborted) return null;
    const FS = window.FullSlew;
    const DEBUG = /[?&]debug\b/.test(location.search);
    const ADAPT = !DEBUG || /[?&]adapt\b/.test(location.search);
    const calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const LAPS = { cup: 3, race: 3, prix: 5, practice: Infinity };
    const CAMERAS = { chase: 'Chase', low: 'Low', nose: 'Nose' };

    // What is saved: `prefs`; `cups` (medals, see cups.js); `cup` (one that is not finished); and by circuit, or by
    // circuit:back, `lap:` (best lap), `race:` (three laps), `prix:` (five) and `ghost:` ({ time, craft, coat, text }).
    const prefs = {
      circuit: 'carousel', back: false, cup: 'lantern', craft: 'razorbill', coat: 0, rivals: 'normal', qualify: false,
      gas: 'auto', graphics: 'high', sound: 'off', music: 'on', camera: 'chase', last: 'cup', ...storage.get('prefs', {}),
    };
    if (!FS.CIRCUITS[prefs.circuit]) prefs.circuit = 'carousel';
    if (!FS.LEVELS[prefs.rivals]) prefs.rivals = 'normal';
    if (!CAMERAS[prefs.camera]) prefs.camera = 'chase';
    if (!FS.CARS[prefs.craft]) prefs.craft = 'razorbill';
    prefs.keys = FS.readKeys(prefs.keys);
    prefs.keyNames = prefs.keyNames || {}; // what is printed on the player's own keys, by code
    const save = () => storage.set('prefs', prefs);
    const done = () => storage.get('cups', {});
    const keptCup = () => {
      const cup = storage.get('cup', null);
      return cup && FS.CUPS.some((c) => c.id === cup.id) && FS.LEVELS[cup.level] && FS.CARS[cup.craft] && cup.race < 3 ? cup : null;
    };

    // ================================================================ the page
    root.classList.add('fs');
    const canvas = h('canvas', { class: 'fs-canvas' });
    const speed = h('span', { class: 'fs-speed' }, '0');
    const mach = h('span', { class: 'fs-mach' }, 'Mach 0.00');
    const needle = h('span', { class: 'fs-bar__fill' });
    const tank = h('span', { class: 'fs-tank__fill' });
    const tankBox = h('div', { class: 'fs-tank' }, tank, h('span', { class: 'fs-tank__label' }, 'Boost'));
    const angle = h('div', { class: 'fs-angle' });
    const FASTEST = Math.max(...Object.keys(FS.CARS).map((id) => FS.specOf(id).boostTop)); // the end of the speed bar
    const dials = h('div', { class: 'fs-dials' }, angle, mach, h('div', { class: 'fs-readout' }, speed, h('span', { class: 'fs-unit' }, 'km/h')), h('div', { class: 'fs-bar' }, needle, h('span', { class: 'fs-bar__mach', style: `left: ${(FS.MACH / FASTEST) * 100}%` })), tankBox);
    const map = h('canvas', { class: 'fs-map', width: 340, height: 340 });
    const call = h('div', { class: 'fs-call', role: 'status' });
    const help = h('div', { class: 'fs-help' });
    const loading = h('div', { class: 'fs-loading', role: 'status', hidden: true });
    const hudBox = h('div', { class: 'fs-hud', hidden: true }, dials, map, help);
    root.append(canvas, hudBox, call);
    const signs = h('div', { class: 'fs-signs' }); // under the readouts
    canvas.after(signs);
    const hud = kit.hud(root, [
      { id: 'place', label: 'Place', value: '–' },
      { id: 'lap', label: 'Lap', value: '–' },
      { id: 'time', label: 'Time', value: '0:00.0' },
      { id: 'best', label: 'Best lap', value: '–' },
    ]);
    const label = hud.el.querySelector('.kit-hud__label'); // of the first readout: it changes with what is being played

    let view;
    try {
      view = FS.makeView({ THREE: window.THREE, L, canvas, calm });
    } catch (error) {
      console.warn('[full-slew] WebGL unavailable', error);
      kit.overlay(root).show({
        title: '3D graphics are turned off',
        text: 'This game needs WebGL, which this browser or PC has disabled. The other games still work.',
        buttons: [{ label: 'Back to menu', primary: true, onClick: exit }],
      });
      return null;
    }
    const sound = FS.makeSound();

    // ================================================================ state
    let mode = 'menu'; // menu | loading | drive | paused | done
    // What is being played: { kind: cup | race | practice | prix, stage: lap | race | practice, circuit, back, laps, level,
    // seed, craft, coat, cup, times }. `lap` is the flying lap that decides the grid, `times` what came out of it.
    let run = null;
    let race = null;
    let liveries = []; // who wears what, by car
    const chip = (i) => liveries[i].tag || liveries[i].main; // its colour on the map and in the results; a black car needs another
    let track = null;
    const radio = FS.makeRadio({ h, root: signs, view, chip });
    let results = 0; // seconds until the next page comes up
    let helpFor = 0;
    let tape = null; // the lap that is being driven, see cups.js
    let spirit = null; // the ghost: { time, player, pose }
    const tracks = {};
    const trackOf = (id, back = false) => {
      const key = id + (back ? ':back' : '');
      return tracks[key] || (tracks[key] = FS.makeTrack(FS.CIRCUITS[id], back));
    };
    const clock = (t) => {
      if (t == null) return '–';
      const tenths = Math.floor(t * 10 + 1e-6);
      return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
    };
    const nth = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n > 10 && n < 14) ? 0 : n % 10]}`;

    /** Go to a circuit and then on. Building a place takes a moment, so the page says where it is going first. */
    let trip = 0;
    function travel(to, then) {
      trip++;
      loading.hidden = true;
      if (track === to) return then();
      const mine = trip;
      const was = mode;
      mode = 'loading';
      loading.textContent = to.name;
      loading.hidden = false;
      requestAnimationFrame(() => setTimeout(() => {
        if (signal.aborted || mine !== trip) return;
        loading.hidden = true;
        mode = was;
        track = to;
        then();
      }, 20));
    }
    function enter(craft, coat, options) {
      race = FS.makeRace({ track, craft, ...options });
      race.tell = hear;
      liveries = FS.grid(craft, coat);
      view.enter(track, race.cars, liveries);
      view.haunt(null);
      spirit = tape = null;
      radio.quiet();
      chart();
    }

    /** The show behind the menus: a car that drives itself round an empty circuit. */
    function backdrop(page, where = [prefs.circuit, prefs.back]) {
      mode = 'menu';
      run = null;
      results = 0;
      hudBox.hidden = hud.el.hidden = true;
      say('');
      // The main menu shows a car you may drive.
      const craft = page === 'home' && !FS.opened(done()).cars.includes(prefs.craft) ? 'razorbill' : prefs.craft;
      travel(trackOf(where[0], where[1]), () => {
        const from = race && race.demo === track ? race.cars[0] : null;
        enter(craft, prefs.coat, { rivals: 0, level: 'hard', seed: 3, demo: true, laps: 1e9 });
        race.demo = track;
        race.tell = (name, data, car) => view.hear(name, data, car);
        const me = race.cars[0];
        if (from) {
          // Another car, but in the same place.
          race.time = 9;
          for (const key of ['s', 'x', 'v', 'dir', 'nose', 'side', 'energy']) me[key] = from[key];
        } else for (let i = 0; i < 9 * 60; i++) race.step(1 / 60, {});
        sound.tune(track.id);
      });
    }

    // ================================================================ what is being played
    const roll = () => (DEBUG ? 1 : 1 + Math.floor(Math.random() * 1e6));
    function begin(kind) {
      const { craft, coat } = prefs;
      const level = prefs.rivals;
      let cup = null;
      if (kind === 'cup') {
        cup = Object.assign(FS.makeCup(prefs.cup, level, !!prefs.qualify), { craft, coat, seed: roll() });
        storage.set('cup', cup);
      }
      run = { kind, cup, craft, coat, level };
      nextRace();
    }
    function carryOn() {
      const cup = keptCup();
      run = { kind: 'cup', cup, craft: cup.craft, coat: cup.coat, level: cup.level };
      nextRace();
    }
    /** The next race of a cup, or the same again. */
    function nextRace() {
      const { kind, cup } = run;
      const [circuit, back = false] = cup ? FS.CUPS.find((c) => c.id === cup.id).races[cup.race] : [prefs.circuit, prefs.back];
      Object.assign(run, { circuit, back, laps: LAPS[kind], seed: cup ? cup.seed + cup.race : roll(), times: (cup && cup.grid) || null, pole: null });
      // One attempt: whoever leaves a cup after the flying lap finds the same grid again.
      const qualify = kind === 'prix' || (cup && cup.qualify && !cup.grid);
      drive(kind === 'practice' ? 'practice' : qualify ? 'lap' : 'race');
    }
    function drive(stage) {
      menu.hide();
      const now = run;
      travel(trackOf(run.circuit, run.back), () => {
        if (run !== now) return;
        run.stage = stage;
        const { level, seed, laps, craft, coat, times } = run;
        enter(craft, coat, stage === 'race' ? { level, seed, laps, rivals: 7, grid: times && times.map((t) => t.id), chase: run.cup ? run.cup.points[0] - run.cup.points[FS.SHADOW] : 0 } : { level, seed, rivals: 0, flying: true, laps: stage === 'lap' ? 1 : Infinity });
        mode = 'drive';
        results = 0;
        helpFor = 14;
        if (stage === 'lap') run.pole = FS.qualify({ track, level, seed, craft });
        if (stage === 'practice') summon();
        sound.tune(track.id);
        hudBox.hidden = hud.el.hidden = false;
        label.textContent = { lap: 'Pole', practice: 'Ghost', race: 'Place' }[stage];
        hud.set('best', clock(storage.get(`lap:${track.key}`, null)));
        hud.set('place', stage === 'lap' ? clock(run.pole[0].time) : '–');
        hint();
        say(stage === 'race' ? '' : stage === 'lap' ? 'One flying lap' : 'Practice', 1.8);
      });
    }
    /** The line of keys at the bottom, with the first key of each. */
    function hint() {
      const key = (action) => FS.keyName(prefs.keys[action].find(Boolean) || '–', prefs.keyNames);
      help.textContent = [`${key('left')} ${key('right')} steer: hold it and the back comes out`, `${key('boost')} boost`, `${key('brake')} brake`, prefs.gas === 'manual' && `${key('gas')} throttle`].filter(Boolean).join('   ·   ');
    }
    /** The ghost of the best lap here, if one is kept. */
    function summon() {
      const kept = storage.get(`ghost:${track.key}`, null);
      if (!kept || !FS.CARS[kept.craft]) return;
      spirit = { time: kept.time, player: FS.player(kept.text), pose: {} };
      view.haunt(FS.coatsOf(kept.craft)[kept.coat % 2]);
    }
    /** A lap is over. Returns whether it is the best one here. */
    function keepLap(time) {
      const best = kit.best(storage, `lap:${track.key}`, time, { lowerIsBetter: true });
      hud.set('best', clock(best.best));
      const kept = storage.get(`ghost:${track.key}`, null);
      if (tape && !(kept && kept.time <= time)) {
        storage.set(`ghost:${track.key}`, { time, craft: run.craft, coat: run.coat, text: tape.text() });
        if (run.stage === 'practice') summon();
      }
      return best.isNew;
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
      if (run.stage === 'race') radio.hear(name, data, car, race);
      if (name === 'mood' && data === 'hunt' && !race.minds[car.id].on && mode === 'drive') sound.hear('hunt');
      if (car.id !== 0 || mode !== 'drive') return; // after the finish the car drives itself, and has nothing more to say
      sound.hear(name, data);
      if (name === 'light') say(String(data), 0.9, 'count');
      else if (name === 'go') say('Go!', 0.8, 'count');
      else if (name === 'yours') say('You drive!', 1, 'good');
      else if (name === 'line') {
        tape = FS.recorder(0);
        say('Go!', 0.7, 'count');
      } else if (name === 'hit') say('Slam!', 0.9, 'good');
      else if (name === 'mach' && data) say('Mach 1', 1.1, 'mach');
      else if (name === 'land' && data.turns && data.clean) say(data.turns > 1 ? `${data.turns} full turns` : 'Full turn', 1, 'good');
      else if (name === 'back') say('Back on the road', 1);
      else if (name === 'lap') {
        const t = car.laps[car.laps.length - 1];
        const was = spirit && spirit.time;
        const isNew = keepLap(t);
        tape = FS.recorder(data * track.length);
        const gap = was ? `   ${t < was ? '−' : '+'}${Math.abs(t - was).toFixed(2)}` : '';
        say(`${data === race.laps - 1 ? 'Last lap' : `Lap ${data + 1}`}   ${clock(t)}${gap}`, 1.8, isNew ? 'good' : '');
      } else if (name === 'finish') finish(car);
    }

    let outcome = null;
    let prize = null; // what the last race of a cup brought
    function finish(car) {
      mode = 'done';
      const last = car.laps[car.laps.length - 1];
      const before = storage.get(`lap:${track.key}`, null);
      if (run.stage === 'lap') {
        keepLap(last);
        results = 2;
        run.times = [...run.pole, { id: 0, time: last }].sort((a, b) => a.time - b.time);
        if (run.cup) {
          run.cup.grid = run.times;
          storage.set('cup', run.cup);
        }
        say(clock(last), 1.9, run.times[0].id === 0 ? 'good' : '');
        return;
      }
      results = 2.6;
      keepLap(last);
      const lap = Math.min(...car.laps);
      const whole = kit.best(storage, `${run.kind === 'prix' ? 'prix' : 'race'}:${track.key}`, car.done, { lowerIsBetter: true });
      const place = race.place(car);
      const records = [whole.isNew && 'best time', (before === null || lap < before) && 'best lap'].filter(Boolean);
      outcome = { place, lap, time: car.done, top: car.best, records };
      say(place === 1 ? 'You win!' : `${nth(place)} place`, 2.4, place === 1 ? 'good' : '');
    }
    /** What comes after the finish. */
    function after() {
      say('');
      radio.quiet();
      hudBox.hidden = hud.el.hidden = true;
      sound.hush();
      if (run.stage === 'lap') return menu.grid(run.times);
      const order = race.order();
      const first = order[0];
      const rows = order.map((car, i) => {
        // Whoever is still out there gets the time their pace would give them.
        const time = car.done || race.time + (track.length * race.laps - car.s) / 285;
        return { id: car.id, time, gap: Math.max(0, time - first.done), points: run.cup ? FS.POINTS[i] : undefined };
      });
      if (run.cup) {
        FS.score(run.cup, order.map((car) => car.id));
        const over = run.cup.race >= 3;
        if (over) {
          // Saved at once, so that closing the page on the results does not lose a cup.
          const kept = done();
          prize = FS.crown(kept, run.cup);
          storage.set('cups', kept);
        }
        storage.set('cup', over ? null : run.cup);
      }
      return menu.results({ ...outcome, rows });
    }
    function crown() {
      sound.hear('finish');
      menu.crowned(prize);
    }

    // ================================================================ pausing
    function pause() {
      if (mode !== 'drive') return;
      mode = 'paused';
      sound.hush();
      menu.paused();
    }
    function resume() {
      mode = 'drive';
      menu.hide();
    }

    // ================================================================ keys and gamepad
    const free = () => run && (run.kind === 'race' || run.kind === 'practice'); // start again whenever you like
    const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const fresh = new Set(); // keys that went down in the air, see keys.js
    const keys = kit.keyboard(signal, (event) => {
      const { code } = event;
      const is = (action) => prefs.keys[action].includes(code);
      // Tab, / and others mean something to the browser too.
      if (mode === 'drive' && Object.values(prefs.keys).some((codes) => codes.includes(code))) event.preventDefault();
      if (menu.visible && ARROWS[code]) return menu.move(...ARROWS[code]);
      if (event.repeat) return;
      if (mode === 'drive' && race.cars[0].air) fresh.add(code);
      if (code === 'Escape' || is('pause')) {
        if (mode === 'drive') pause();
        else if (menu.visible && (code === 'Escape' || mode === 'paused')) menu.back();
      } else if (menu.visible && code === 'Enter') menu.press();
      else if (is('sound') && !menu.visible) {
        prefs.sound = prefs.sound === 'on' ? 'off' : 'on';
        save();
        sound.on = prefs.sound === 'on';
        kit.toast(root, `Sound ${prefs.sound}`);
      } else if (mode !== 'drive') return;
      else if (is('camera')) {
        const ids = Object.keys(CAMERAS);
        prefs.camera = ids[(ids.indexOf(prefs.camera) + 1) % ids.length];
        save();
        kit.toast(root, `Camera: ${CAMERAS[prefs.camera]}`);
      } else if (is('again') && free()) nextRace();
    });
    kit.onHide(signal, pause);

    // The controller is read here and in the menus of this game, not pressed into keys (src/pad.js).
    kit.pad(signal, { own: 'all' });
    const gamepad = () => WorkGames.pad.first();
    const held = {}; // what was down on the pad in the last frame, and until when a direction waits to repeat
    /** The pad in the menus, and its Start button everywhere. */
    function thumb(dt) {
      const pad = gamepad();
      if (!pad) return;
      const b = (i) => !!pad.buttons[i] && pad.buttons[i].value > 0.5;
      const fresh = (id, on) => {
        const is = on && !held[id];
        held[id] = on;
        return is;
      };
      const [x, y] = [pad.axes[0] || 0, pad.axes[1] || 0];
      const way = b(14) || x < -0.6 ? 'ArrowLeft' : b(15) || x > 0.6 ? 'ArrowRight' : b(12) || y < -0.6 ? 'ArrowUp' : b(13) || y > 0.6 ? 'ArrowDown' : '';
      const [start, yes, no] = [fresh('start', b(9)), fresh('yes', b(0)), fresh('no', b(1))];
      if (!menu.visible) {
        held.way = way;
        held.wait = 0.4;
        if (start) pause();
        return;
      }
      if (way && (way !== held.way || (held.wait -= dt) < 0)) {
        held.wait = way === held.way ? 0.13 : 0.4;
        menu.move(...ARROWS[way]);
      }
      held.way = way;
      if (start && mode === 'paused') resume();
      else if (yes || start) menu.press();
      else if (no) menu.back();
    }
    /** What the player asks for now. */
    function ask() {
      if (!race.cars[0].air) fresh.clear();
      const want = FS.asked(prefs.keys, keys.held, fresh);
      const out = { steer: want.right - want.left, spin: want.spin, boost: want.boost, brake: +want.brake, throttle: +(prefs.gas === 'auto' || want.gas) };
      const pad = gamepad();
      if (pad) {
        const b = (i) => (pad.buttons[i] ? pad.buttons[i].value : 0);
        const x = pad.axes[0] || 0;
        const stick = Math.abs(x) < 0.12 ? 0 : (x - Math.sign(x) * 0.12) / 0.88;
        out.steer = Math.max(-1, Math.min(1, out.steer + stick + (b(15) - b(14))));
        out.spin = out.spin || b(0) > 0.5 || b(5) > 0.5;
        out.boost = out.boost || b(2) > 0.5 || b(1) > 0.5 || b(4) > 0.5;
        out.brake = Math.max(out.brake, b(6));
        out.throttle = Math.max(out.throttle, b(7));
      }
      return out;
    }

    // ================================================================ readouts
    let plan = null; // the circuit from above, drawn once
    function chart() {
      if (!plan || plan.track !== track) plan = { track, ...FS.chart(track, map.width) };
    }
    function readouts() {
      const me = race.cars[0];
      speed.textContent = Math.round(me.v * 3.6);
      mach.textContent = `Mach ${(me.v / FS.MACH).toFixed(2)}`;
      mach.classList.toggle('is-on', me.v >= FS.MACH);
      needle.style.transform = `scaleX(${Math.min(1, me.v / FASTEST)})`;
      tank.style.transform = `scaleX(${me.energy})`;
      tankBox.classList.toggle('is-ready', me.energy > 0.35 && !me.boosting);
      tankBox.classList.toggle('is-burning', me.boosting);
      const slip = Math.round((Math.abs(Math.atan2(Math.sin(me.nose - me.dir), Math.cos(me.nose - me.dir))) * 180) / Math.PI);
      angle.textContent = me.air ? `Air ${me.airFor.toFixed(1)} s` : me.side ? `Slew ${slip}°` : '';
      if (mode === 'drive') {
        const racing = run.stage === 'race';
        const lapTime = Number.isNaN(me.lapFrom) ? 0 : race.time - me.lapFrom;
        hud.set('time', clock(Math.max(0, racing ? race.time : lapTime)));
        hud.set('lap', race.laps === Infinity ? me.laps.length + 1 : `${Math.min(race.laps, me.laps.length + 1)}/${race.laps}`);
        if (racing) hud.set('place', `${race.place(me)}/${race.cars.length}`);
        else if (spirit && lapTime) {
          const gap = lapTime - spirit.player.when(me.s - me.laps.length * track.length);
          hud.set('place', `${gap < 0 ? '−' : '+'}${Math.abs(gap).toFixed(2)}`);
        }
      }
      const g = map.getContext('2d');
      g.clearRect(0, 0, map.width, map.height);
      g.drawImage(plan.canvas, 0, 0);
      for (let i = race.cars.length - 1; i >= 0; i--) {
        const [x, , z] = track.spot(race.cars[i].s, 0);
        const [px, py] = plan.fit(x, z);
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
      if (mode === 'paused') draw(0); // a new size wipes the picture, and nothing else draws now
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

    const draw = (dt) => view.frame(dt, race, { car: race.cars[0], camera: mode === 'menu' ? 'show' : mode === 'done' ? 'orbit' : prefs.camera });
    function frame(dt) {
      thumb(dt);
      sound.beat(mode === 'drive' ? race.cars[0] : null);
      if (mode === 'paused' || mode === 'loading' || !race) return;
      if (mode === 'menu') race.step(dt, {});
      else race.step(dt, mode === 'drive' ? (loop.pilot ? loop.pilot(race.cars[0], track) : ask()) : {});
      const me = race.cars[0];
      for (const car of race.cars) view.rub(car);
      haunt(me);
      draw(dt);
      if (mode !== 'menu') {
        readouts();
        if (run.stage === 'race') radio.frame(dt, race);
        sound.frame(me);
        helpFor -= dt;
        help.classList.toggle('is-gone', helpFor < 0 || mode === 'done');
      }
      sayTimer -= dt;
      if (sayTimer < 0) call.classList.remove('is-in');
      if (results > 0 && (results -= dt) <= 0) after();
      pace(dt);
    }
    /** Writes down where you are, and shows where you were in your best lap. */
    function haunt(me) {
      const t = race.time - me.lapFrom;
      if (tape && !me.done && t >= 0) tape.add(me, t);
      if (!spirit) return;
      // Before the first lap it comes up to the line beside you.
      if (!(t >= 0 && t < spirit.player.long)) return view.ghost(null);
      spirit.player.at(t, spirit.pose);
      spirit.pose.s += me.laps.length * track.length;
      view.ghost(spirit.pose);
    }
    const loop = kit.loop(signal, frame);

    const menu = FS.makeMenu({
      h, kit, root, signal, at, storage, prefs, save, done, keptCup, trackOf, clock, nth, chip, exit, backdrop,
      begin, carryOn, nextRace, resume, crown,
      run: () => run,
      again: nextRace,
      raceNow: () => drive('race'),
      leave: () => menu.home(),
      tick: () => sound.hear('tick'),
      onKeys: hint,
      onGraphics() {
        scale = 1;
        view.quality(prefs.graphics);
        size();
      },
      onSound() {
        sound.on = prefs.sound === 'on';
        sound.music = prefs.music === 'on';
      },
    });
    root.append(loading);
    sound.music = prefs.music === 'on';
    sound.on = prefs.sound === 'on';
    for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => sound.wake(), { signal }); // browsers keep it quiet until then
    view.quality(prefs.graphics);
    size();
    menu.home();
    loop.start();
    if (DEBUG) {
      window.__fullSlew = {
        FS, view, loop, frame, prefs, menu, sound, radio, begin, drive, backdrop,
        get race() { return race; },
        get track() { return track; },
        get mode() { return mode; },
        get run() { return run; },
        get spirit() { return spirit; },
        /** Let a driver take the player's car: pilot(car, track) gives the keys. null gives them back. */
        set pilot(fn) { loop.pilot = fn; },
        /** So many seconds of racing without drawing. */
        skip(seconds, pilot = (car, t) => FS.pilot(car, t, { eye: 0.85, nerve: 0.95, thrift: 0.5, lane: 0 })) {
          for (let t = 0; t < seconds && mode === 'drive'; t += 1 / 60) {
            race.step(1 / 60, pilot(race.cars[0], track));
            haunt(race.cars[0]);
          }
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
