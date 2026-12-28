// Eyesore: you are a speck in a giant eye. Stay in until it blinks.
//
// This file is the shell: loading, menus, keys, the clock and saves. The rest:
//   rules.js   the whole game, without page code (it also runs in Node)
//   press.js   puts ink, halftone dots and lettering on the screen, and hits the page
//   look.js    draws a run: the eye, plates, the speck, everything that flies about
//   sound.js   the music and the noises
// Test hooks live on window.__eyesore when the URL has ?debug. ?fancy keeps the full picture on a PC without a graphics chip.
WorkGames.registerGame('eyesore', {
  async mount(root, { signal, storage, exit }) {
    const kit = WorkGames.kit;
    const { h } = WorkGames;
    const DIR = 'games/eyesore/';
    await Promise.all([kit.css(`${DIR}style.css`), kit.script('games/_shared/library/core.js')]);
    for (const f of ['rules', 'press', 'look', 'sound']) await kit.script(`${DIR}${f}.js`);
    const L = WorkGames.library;
    const [family] = await Promise.all([L.font('dela-gothic-one'), L.font('barlow-condensed')]);
    if (signal.aborted) return;

    const EY = window.Eyesore;
    const { DT, EYES, TEMPERS } = EY;
    const DEBUG = /[?&]debug\b/.test(location.search);
    const FANCY = /[?&]fancy\b/.test(location.search);
    const ALL = EYES.length; // the place of Sleepless in the row of eyes
    root.classList.add('ey');
    const screen = (name) => (root.dataset.screen = name);

    // ============================================================ saves
    // best: by eye and temper, { sore, time } with the fastest blink. all: seconds in Sleepless, by temper.
    const saved = { open: 1, best: {}, all: {}, taught: 0, ...storage.get('progress', {}) };
    saved.open = Math.max(1, Math.min(EYES.length, saved.open));
    const calmPc = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const prefs = { sound: 'off', temper: 'awake', flash: calmPc ? 'soft' : 'full', picture: 'full', eye: 0, ...storage.get('prefs', {}) };
    if (!TEMPERS[prefs.temper]) prefs.temper = 'awake';
    const keep = () => storage.set('progress', saved);
    const keepPrefs = () => storage.set('prefs', prefs);
    const key = (eye) => `${EYES[eye].id}:${prefs.temper}`;
    const blinked = (eye) => Object.keys(TEMPERS).some((t) => (saved.best[`${EYES[eye].id}:${t}`] || {}).time);
    const isOpen = (eye) => (eye === ALL ? EYES.some((_, i) => blinked(i)) : eye < saved.open);
    const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
    if (!isOpen(prefs.eye)) prefs.eye = 0;

    // ============================================================ the picture
    const LEVELS = { full: 0, lighter: 2, plain: 4 };
    let press = null;
    let look = null;
    let size = '';
    /** A press on a canvas of its own: one that has been used for WebGL can't be used for anything else. asked: even without a chip. */
    function setUp(level, asked = false) {
      const canvas = h('canvas', { class: 'kit-canvas ey-scene' });
      let next = null;
      if (level < 4) {
        try {
          next = EY.makePress(canvas, { level, family });
        } catch (error) {
          console.warn(error);
        }
        if (next && next.soft && !FANCY && !asked) {
          next.close();
          next = null;
        }
      }
      const real = next ? canvas : h('canvas', { class: 'kit-canvas ey-scene' });
      if (!next) next = EY.makePlainPress(real, { family });
      if (press) {
        press.canvas.replaceWith(real);
        press.close();
      } else root.prepend(real);
      press = next;
      if (look) look.press = press;
      else look = EY.makeLook(press, { soft: () => prefs.flash === 'soft' });
      size = '';
      listen(real);
    }
    function layout() {
      const now = `${root.clientWidth}x${root.clientHeight}`;
      if (now !== size) {
        size = now;
        press.size(Math.max(1, root.clientWidth), Math.max(1, root.clientHeight));
      }
      // The menus stand on the left of a wide screen, so the eye looks to the right.
      const wide = root.clientWidth > 860 && root.clientWidth > root.clientHeight * 1.2;
      root.classList.toggle('is-wide', wide);
      const aside = state !== 'play' && state !== 'paused' && state !== 'ending';
      look.stand = aside && wide ? [press.w * 0.36, 0] : [0, 0];
    }

    // ============================================================ state
    let state = 'menu'; // menu | play | paused | ending | over
    let G = null;
    let pilot = null; // plays by itself behind the menu
    let picked = prefs.eye;
    let acc = 0;
    let hold = 0; // seconds the clock stands still: a blow, or the moment before carrying on
    let after = 0;
    const HOLD = { smash: 0.055, phase: 0.1, eye: 0.1, late: 0.02 };
    const sound = EY.makeSound();
    sound.on = prefs.sound === 'on';
    signal.addEventListener('abort', () => {
      sound.close();
      press.close();
    });

    const overlay = kit.overlay(root);
    const hud = kit.hud(root, [
      { id: 'sore', label: 'Sore', value: '0%' },
      { id: 'time', label: 'Time', value: '0:00.0' },
    ]);
    const hint = h('p', { class: 'ey-hint', hidden: true });
    root.append(hint);

    function paintRoot() {
      const c = EY.COATS[G.eye];
      for (const [name, v] of [['ink', c.ink], ['deep', c.deep], ['light', c.light], ['white', c.white], ['hot', c.hot[G.step4 || 0]]]) root.style.setProperty(`--ey-${name}`, v);
      const hot = c.hot[G.step4 || 0];
      root.style.setProperty('--ey-on-hot', L.colour.contrast(hot, c.ink) >= L.colour.contrast(hot, c.white) ? c.ink : c.white);
    }

    const on = (name, data) => {
      look.hear(name, data, G);
      if (HOLD[name] && prefs.flash !== 'soft') hold = Math.max(hold, HOLD[name]);
      if (!pilot) sound.hear(name, data);
      if (name === 'smash' && !pilot && saved.taught < 4) {
        saved.taught += 1;
        keep();
      }
      if (name === 'phase' || name === 'eye') paintRoot();
    };
    const begin = (eye, seed) => {
      G = EY.makeRun({ eye: eye === ALL ? 'all' : eye, temper: prefs.temper, seed, on });
      acc = hold = 0;
      paintRoot();
      return G;
    };
    const luck = () => Math.floor(Math.random() * 2 ** 31);

    /** The eye behind the menu, played by the machine. */
    function demo() {
      begin(picked, luck());
      pilot = EY.makePilot(G, 'show', 1);
    }

    function start(eye = picked, seed = luck()) {
      picked = prefs.eye = eye;
      keepPrefs();
      pilot = null;
      sound.wake();
      begin(eye, seed);
      look.clear();
      look.blinkTo(G.eye, G.step4);
      state = 'play';
      screen('play');
      overlay.hide();
      flick = 0;
      want = false;
      told = 0;
      tip(saved.taught < 4 || !Object.keys(saved.best).length);
      root.classList.add('is-playing');
    }

    function pause() {
      if (state !== 'play') return;
      state = 'paused';
      screen('paused');
      sound.stop();
      look.settle();
      look.frame(G, 0);
      overlay.show({
        title: 'Eye drops',
        text: 'Paused. It is still looking at you.',
        options: options(),
        buttons: [
          { label: 'Carry on', primary: true, onClick: resume },
          { label: 'Start again', onClick: () => start() },
          { label: 'Eyes', onClick: menu },
          { label: 'Menu', onClick: exit },
        ],
      });
    }
    function resume() {
      if (state !== 'paused') return;
      state = 'play';
      screen('play');
      overlay.hide();
      sound.wake();
      hold = 0.8;
      look.say('READY', 0, -200, 90, { life: 0.8 });
    }

    /** What to press, for somebody new. */
    function tip(show) {
      hint.hidden = !show;
      if (!show) return;
      const padded = document.documentElement.hasAttribute('data-pad');
      const [move, lunge] = padded ? ['Stick', 'A'] : touch ? ['Hold a side', 'Both sides'] : ['← →', 'Space'];
      hint.replaceChildren(h('b', {}, move), ' go round', h('i', {}), h('b', {}, lunge), ' lunge through glass');
    }

    // ============================================================ the end of a run
    function finish() {
      const won = G.over === 'blink';
      const time = G.t;
      const eye = picked;
      state = 'over';
      screen(won ? 'won' : 'over');
      root.classList.remove('is-playing');
      hint.hidden = true;
      const again = { label: 'Again', primary: !won, onClick: () => start(eye) };
      const eyes = { label: 'Eyes', onClick: menu };
      const leave = { label: 'Menu', onClick: exit };
      const opened = saved.open;
      const slept = isOpen(ALL);
      if (eye === ALL) {
        const { best, isNew } = top(saved.all, prefs.temper, time);
        keep();
        overlay.show({
          kicker: isNew ? 'New best' : 'Sleepless',
          title: `${clock(time)}`,
          text: `It took ${G.cleared} ${G.cleared === 1 ? 'turn' : 'turns'} of being stared at to get you.`,
          stats: [['Best', clock(best)], ['Streak', G.best], ['Rings burst', G.smashed]],
          buttons: [again, eyes, leave],
        });
        return;
      }
      const was = saved.best[key(eye)] || { sore: 0 };
      const now = { sore: Math.max(was.sore, Math.floor(G.sore)), time: was.time };
      const fastest = won && (!was.time || time < was.time);
      if (fastest) now.time = Math.round(time * 100) / 100;
      saved.best[key(eye)] = now;
      if (G.sore >= 50 && eye + 1 < EYES.length) saved.open = Math.max(saved.open, eye + 2);
      keep();
      const news = [];
      if (saved.open > opened) news.push(`${EYES[saved.open - 1].name} is awake.`);
      if (!slept && isOpen(ALL)) news.push('So is Sleepless: every eye in turn, and no end.');
      if (won) {
        const next = eye + 1 < EYES.length ? { label: `Next: ${EYES[eye + 1].name}`, primary: true, onClick: () => start(eye + 1) } : { label: 'Sleepless', primary: true, onClick: () => start(ALL) };
        overlay.show({
          kicker: fastest ? 'New best' : EYES[eye].name,
          title: 'It blinked',
          text: `You sat in it for ${clock(time)}. ${news.join(' ')}`,
          stats: [['Fastest', clock(now.time)], ['Streak', G.best], ['Rings burst', G.smashed]],
          buttons: [next, again, eyes, leave],
        });
        return;
      }
      overlay.show({
        kicker: G.sore > was.sore && was.sore ? 'New best' : EYES[eye].name,
        title: `${Math.floor(G.sore)}% sore`,
        text: news.join(' ') || (G.sore >= 90 ? 'It was about to blink.' : G.sore >= 50 ? 'It is watering.' : 'It hardly noticed.'),
        stats: [['Best', `${now.sore}%`], ['Time', clock(time)], ['Streak', G.best]],
        buttons: [again, eyes, leave],
      });
    }
    function top(where, name, value) {
      const isNew = where[name] != null ? value > where[name] : true;
      if (isNew) where[name] = value;
      return { best: where[name], isNew };
    }

    // ============================================================ the menu
    const PUPILS = [
      '<circle cx="32" cy="20" r="6.5"/>',
      '<path d="M32 7.5q5 12.5 0 25q-5-12.5 0-25z"/>',
      '<rect x="21" y="16" width="22" height="8" rx="4"/>',
      '<path d="M20 15q6 14 12 3q6 11 12-3q-2 14-12 8q-10 6-12-8z"/>',
      '<path d="M32 16l3.500 2v4l-3.500 2l-3.500-2v-4zM24.500 11.500l3 1.700v3.500l-3 1.700l-3-1.700v-3.500zM39.500 11.500l3 1.700v3.500l-3 1.700l-3-1.700v-3.500zM24.500 21.700l3 1.700v3.500l-3 1.700l-3-1.700v-3.500zM39.500 21.700l3 1.700v3.500l-3 1.700l-3-1.700v-3.500z"/>',
      '<path d="M32 12l7 4v8l-7 4l-7-4v-8z"/><circle cx="32" cy="20" r="2.400" fill="#ff1f1f"/>',
    ];
    function icon(eye) {
      const c = EY.COATS[eye % ALL];
      const el = h('span', { class: 'ey-icon', 'aria-hidden': 'true' });
      const lens = 'M3 20Q32-9 61 20Q32 49 3 20z';
      const iris = eye === ALL ? EY.COATS.map((k, i) => `<path fill="${k.mid}" d="M32 20L${32 + 14 * Math.cos((i / 6) * 6.2832)} ${20 + 14 * Math.sin((i / 6) * 6.2832)}A14 14 0 0 1 ${32 + 14 * Math.cos(((i + 1) / 6) * 6.2832)} ${20 + 14 * Math.sin(((i + 1) / 6) * 6.2832)}z"/>`).join('') + '<circle cx="32" cy="20" r="6"/>' : `<circle cx="32" cy="20" r="14" fill="${c.mid}"/><circle cx="32" cy="20" r="14" fill="none" stroke="${c.light}" stroke-width="2.500"/>${PUPILS[eye]}`;
      el.innerHTML = isOpen(eye)
        ? `<svg viewBox="0 0 64 40"><path d="${lens}" fill="${c.white}"/><g>${iris}</g><path d="${lens}" fill="none" stroke="currentColor" stroke-width="3.500"/></svg>`
        : '<svg viewBox="0 0 64 40"><path d="M3 18Q32 42 61 18M10 25l-5 6M20 29.500l-3 7.500M32 31v8M44 29.500l3 7.500M54 25l5 6" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"/></svg>';
      return el;
    }
    const nameOf = (eye) => (eye === ALL ? 'Sleepless' : EYES[eye].name);
    function scoreOf(eye) {
      if (!isOpen(eye)) return 'asleep';
      if (eye === ALL) return saved.all[prefs.temper] ? clock(saved.all[prefs.temper]) : 'new';
      const best = saved.best[key(eye)];
      return !best ? 'new' : best.time ? `${best.time.toFixed(1)} s` : `${best.sore}%`;
    }
    const about = h('p', { class: 'ey-about', role: 'status' });
    const row = h('div', { class: 'ey-eyes', role: 'radiogroup', 'aria-label': 'Eye' });
    const card = h('div', { class: 'ey-card' }, row, about);

    function drawEyes() {
      row.replaceChildren(
        ...[...EYES, null].map((_, eye) =>
          h(
            'button',
            { class: 'ey-eye', type: 'button', role: 'radio', 'data-eye': eye, 'aria-checked': String(eye === picked), 'aria-label': `${nameOf(eye)}, ${scoreOf(eye)}`, onclick: () => pick(eye, true) },
            icon(eye),
            h('span', { class: 'ey-eye__name' }, nameOf(eye)),
            h('span', { class: 'ey-eye__best' }, scoreOf(eye)),
          ),
        ),
      );
    }
    function describe(eye) {
      if (!isOpen(eye)) return eye === ALL ? 'Every eye in turn, without an end. Make any eye blink to wake it.' : `Fast asleep. Get halfway through ${EYES[eye - 1].name} to wake it.`;
      return eye === ALL ? 'Every eye in turn, a new one every few seconds. It never ends, so you do.' : EYES[eye].line;
    }
    /** Chooses an eye. One that sleeps only says how to wake it. */
    function pick(eye, clicked = false) {
      about.textContent = describe(eye);
      if (!isOpen(eye)) return;
      if (clicked && eye === picked) {
        start(eye);
        return;
      }
      if (eye !== picked) {
        picked = prefs.eye = eye;
        keepPrefs();
        demo();
        look.clear();
        look.blinkTo(G.eye, G.step4);
      }
      for (const el of row.children) el.setAttribute('aria-checked', String(+el.dataset.eye === picked));
    }

    function options() {
      return [
        ...(state === 'menu'
          ? [{
              id: 'temper', label: 'Temper', value: prefs.temper,
              choices: Object.entries(TEMPERS).map(([value, t]) => ({ value, label: t.name })),
              onChange(v) {
                prefs.temper = v;
                keepPrefs();
                drawEyes();
                demo();
              },
            }]
          : []),
        { id: 'sound', label: 'Sound', value: prefs.sound, choices: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }], onChange: setSound },
        {
          id: 'flash', label: 'Flashing and shaking', value: prefs.flash, choices: [{ value: 'full', label: 'Full' }, { value: 'soft', label: 'Soft' }],
          onChange(v) {
            prefs.flash = v;
            keepPrefs();
          },
        },
        {
          id: 'picture', label: 'Picture', value: press.plain ? 'plain' : prefs.picture, choices: [{ value: 'full', label: 'Full' }, { value: 'lighter', label: 'Lighter' }, { value: 'plain', label: 'Plain' }],
          onChange: setPicture,
        },
      ];
    }
    function setSound(v) {
      prefs.sound = v;
      keepPrefs();
      sound.on = v === 'on';
      if (v === 'on' && state !== 'paused') sound.wake();
    }
    function setPicture(v) {
      prefs.picture = v;
      keepPrefs();
      first = null;
      watching = true;
      setUp(LEVELS[v], true);
    }

    function menu() {
      state = 'menu';
      screen('menu');
      root.classList.remove('is-playing');
      hint.hidden = true;
      demo();
      look.clear();
      look.blinkTo(G.eye, G.step4);
      drawEyes();
      const logo = h('span', { class: 'ey-logo', 'aria-label': 'Eyesore' });
      logo.innerHTML = '<span aria-hidden="true">Eyes</span><svg aria-hidden="true" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="var(--ey-white)" stroke="currentColor" stroke-width="5"/><g class="ey-logo__iris"><circle cx="32" cy="32" r="15" fill="var(--ey-hot)"/><circle cx="32" cy="32" r="7.500" fill="var(--ey-ink)"/><circle cx="28" cy="27" r="3" fill="#fff"/></g></svg><span aria-hidden="true">re</span>';
      overlay.show({
        title: logo,
        text: `You are the speck in its eye. Dodge the plates, lunge through the glass, and stay in until it blinks.${Object.keys(saved.best).length ? '' : ' It flashes and shakes a lot: Soft turns that down.'}`,
        content: card,
        options: options(),
        buttons: [
          { label: 'Get in its eye', primary: true, onClick: () => start(picked) },
          { label: 'Menu', onClick: exit },
        ],
      });
      pick(picked);
    }

    // ============================================================ keys, sides of the screen, a controller
    let flick = 0; // a press shorter than a picture still counts
    let want = false; // a lunge
    let touch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const LEFT = new Set(['ArrowLeft', 'KeyA']);
    const RIGHT = new Set(['ArrowRight', 'KeyD']);
    const keys = kit.keyboard(signal, (event) => {
      if (event.repeat) return;
      const { code } = event;
      const way = LEFT.has(code) ? -1 : RIGHT.has(code) ? 1 : 0;
      if (code === 'KeyM') {
        setSound(prefs.sound === 'on' ? 'off' : 'on');
        kit.toast(root, prefs.sound === 'on' ? 'Sound on' : 'Sound off');
        if (state === 'menu') menu();
        return;
      }
      if (state === 'play') {
        if (way) flick = way;
        else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') want = true;
        else if (code === 'Escape' || code === 'KeyP') pause();
        else if (code === 'KeyR') start();
      } else if (state === 'paused') {
        if (code === 'Escape' || code === 'KeyP') resume();
      } else if (state === 'ending') {
        // No waiting for the panel: what there is to save is saved, and off you go again.
        if (code === 'KeyR' && G.over === 'dead') {
          finish();
          start();
        }
      } else if (state === 'over') {
        if (code === 'KeyR') start();
        else if (code === 'Escape') menu();
      } else if (state === 'menu' && way) {
        let next = picked;
        do next = (next + way + ALL + 1) % (ALL + 1);
        while (!isOpen(next));
        pick(next);
      }
    });
    const pad = kit.pad(signal, { stick: 'none', a: 'Space', x: 'Space', lb: 'ArrowLeft', lt: 'ArrowLeft', rb: 'ArrowRight', rt: 'ArrowRight', back: 'KeyM' });
    kit.onHide(signal, pause);

    const fingers = new Map(); // pointer: -1 or 1
    function listen(canvas) {
      canvas.addEventListener(
        'pointerdown',
        (event) => {
          if (state !== 'play') return;
          event.preventDefault();
          // A finger holds a side of the screen. A mouse has its two buttons.
          touch = event.pointerType !== 'mouse';
          const side = touch ? (event.clientX < root.clientWidth / 2 ? -1 : 1) : event.button === 2 ? 1 : event.button === 0 ? -1 : 0;
          if (!side || [...fingers.values()].includes(-side)) want = true;
          if (side) {
            fingers.set(touch ? event.pointerId : `m${side}`, side);
            flick = side;
          }
        },
        { signal },
      );
      canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
      // The second button of a mouse comes as a move.
      canvas.addEventListener(
        'pointermove',
        (event) => {
          if (event.pointerType !== 'mouse' || state !== 'play') return;
          const now = [event.buttons & 1 ? -1 : 0, event.buttons & 2 ? 1 : 0].filter(Boolean);
          if (now.length === 2 && fingers.size < 2) want = true;
          for (const side of [-1, 1]) {
            if (now.includes(side)) fingers.set(`m${side}`, side);
            else fingers.delete(`m${side}`);
          }
        },
        { signal },
      );
    }
    for (const name of ['pointerup', 'pointercancel']) {
      window.addEventListener(
        name,
        (event) => {
          if (event.pointerType === 'mouse') fingers.delete(`m${event.button === 2 ? 1 : -1}`);
          else fingers.delete(event.pointerId);
        },
        { signal },
      );
    }
    window.addEventListener('blur', () => fingers.clear(), { signal });

    /** Which way to go: of two keys at once, the one that was pressed last. */
    function way() {
      let turn = 0;
      for (const code of keys.held) turn = LEFT.has(code) ? -1 : RIGHT.has(code) ? 1 : turn;
      for (const side of fingers.values()) turn = side;
      if (!turn && pad.x) turn = Math.max(-1, Math.min(1, pad.x * 1.35));
      if (!turn) turn = flick;
      flick = 0;
      return turn;
    }

    // ============================================================ loop
    let told = 0; // the last ring that was pointed out
    /** Says when to press, until it has been done a few times. */
    function teach() {
      if (saved.taught >= 4) return;
      const ring = G.rings.find((x) => !x.past && x.shut);
      if (!ring || ring.id === told || ring.at - G.t > 0.62) return;
      told = ring.id;
      const text = document.documentElement.hasAttribute('data-pad') ? 'PRESS A!' : touch ? 'BOTH SIDES!' : 'SPACE!';
      look.say(text, 0, Math.min(press.h - 90, 215), Math.min(120, press.w * 0.2), { life: 0.75, fill: G.phase ? EY.COATS[G.eye].light : '#ffffff' });
    }

    let slow = 0;
    let count = 0;
    let first = null; // how slow it was, and with which picture, before anything was done about it
    let watching = true;
    /** Too many slow pictures in a row, and the picture gets simpler: here a late picture is a lost life. */
    function watchSpeed(ms) {
      if (!watching || FANCY || press.plain || document.hidden || ms > 400) return;
      slow += (ms - slow) * 0.04;
      count = slow > 23 ? count + 1 : 0;
      if (count < 60) return;
      const was = slow;
      count = 0;
      slow = 0;
      if (!first) first = { ms: was, level: press.level };
      else if (press.level > first.level && press.level >= 2 && was > first.ms * 0.85) {
        // Far fewer pixels and no faster: it is not the picture. A browser that saves energy stops at 30 a second.
        watching = false;
        press.setLevel(first.level);
        prefs.picture = first.level > 1 ? 'lighter' : 'full';
        keepPrefs();
        return;
      }
      if (press.level === 0) press.setLevel(1);
      else if (press.level === 1) press.setLevel(2);
      else if (press.level === 2) press.setLevel(3);
      else setUp(4);
      prefs.picture = press.plain ? 'plain' : press.level > 1 ? 'lighter' : 'full';
      keepPrefs();
    }

    let before = 0;
    let bot = null; // tests: a scripted player at the wheel of a real run
    kit
      .loop(signal, (dt, now) => {
        layout();
        if (before) watchSpeed(now - before);
        before = now;
        if (state === 'paused') return;
        const playing = state === 'play';
        if (hold > 0) hold -= dt;
        else if (playing || state === 'menu') {
          acc += dt;
          const turn = playing ? way() : 0;
          while (acc >= DT && !G.over) {
            acc -= DT;
            G.step(pilot ? pilot() : bot ? bot() : { turn, lunge: want });
            want = false;
            if (hold > 0) {
              acc = 0;
              break;
            }
          }
          if (playing) teach();
          if (G.over) {
            acc = 0;
            if (playing) {
              state = 'ending';
              after = G.over === 'blink' ? 1.5 : 0.85;
              hint.hidden = true;
            } else demo();
          }
        } else if (state === 'ending') {
          after -= dt;
          if (after <= 0) finish();
        }
        look.frame(G, dt);
        sound.frame(G, { muffled: state !== 'play' });
        if (playing || state === 'ending') {
          hud.set('sore', G.all ? `${G.cleared}` : `${Math.floor(G.sore)}%`);
          hud.set('time', clock(G.t));
          if (!hint.hidden && G.t > 9) hint.hidden = true;
        }
        hud.el.firstChild.firstChild.textContent = G.all ? 'Eyes' : 'Sore';
      })
      .start();

    setUp(FANCY ? 0 : LEVELS[prefs.picture] || 0);
    look.wear(picked === ALL ? 0 : picked);
    menu();

    // ============================================================ test hooks
    if (DEBUG) {
      window.__eyesore = {
        get G() {
          return G;
        },
        get state() {
          return state;
        },
        get press() {
          return press;
        },
        get look() {
          return look;
        },
        saved,
        prefs,
        sound,
        start,
        menu,
        /** Put a scripted player at the wheel, or take it away again (null). */
        drive(skill) {
          bot = skill ? EY.makePilot(G, skill, 1) : null;
        },
        /** Play ahead without drawing. */
        ahead(seconds, skill = 'show') {
          const play = EY.makePilot(G, skill, 1);
          for (let i = 0; i < seconds / DT && !G.over; i++) G.step(play());
          hold = 0;
          return { t: G.t, sore: G.sore, over: G.over };
        },
        /** One picture, `dt` later, whatever the clock says. */
        draw(dt = 1 / 60, n = 1) {
          layout();
          for (let i = 0; i < n; i++) look.frame(G, dt);
        },
        set hold(v) {
          hold = v;
        },
      };
      signal.addEventListener('abort', () => delete window.__eyesore);
    }
  },
});
