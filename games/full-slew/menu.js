// Full Slew: every page of the menus. It shows what is saved and what is on the track, and asks the shell for the rest.
//
//   const menu = FullSlew.makeMenu(G);          // G: see the end of game.js
//   menu.home(); menu.cups(); menu.tracks('prix'); menu.garage('prix'); menu.settings(); menu.rivals(); menu.paused();
//   menu.grid(rows); menu.results(outcome); menu.standings(); menu.crowned(prize);
//   menu.move(dx, dy); menu.press(); menu.back();             the arrow keys, Enter and Escape; or a gamepad
//   FullSlew.chart(track, size)                                the circuit from above: { canvas, fit(x, z) → [px, py] }
//
// Pages are laid over the race with the shared overlay. `data-screen` on the root says which one is up, for style.css.
// Everything that is picked (a cup, a track, a car, a setting) is a group of radio buttons: arrows pick, Enter goes on.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  /** The circuit from above, with a bar over the start and an arrow for the way it goes. */
  function chart(track, size, { line = 5, colour = '#a9e9ff', edge = 'rgba(4, 8, 18, 0.75)', room = 0.065 } = {}) {
    let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < track.N; i++) {
      [x0, x1] = [Math.min(x0, track.P[i * 3]), Math.max(x1, track.P[i * 3])];
      [z0, z1] = [Math.min(z0, track.P[i * 3 + 2]), Math.max(z1, track.P[i * 3 + 2])];
    }
    const k = (size * (1 - 2 * room)) / Math.max(x1 - x0, z1 - z0);
    const fit = (x, z) => [size / 2 + (x - (x0 + x1) / 2) * k, size / 2 + (z - (z0 + z1) / 2) * k];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    g.lineJoin = g.lineCap = 'round';
    for (const [width, ink] of [[line * 3, edge], [line, colour]]) {
      g.lineWidth = width;
      g.strokeStyle = ink;
      g.beginPath();
      for (let i = 0; i <= track.N; i += 6) {
        const j = i % track.N;
        const [x, y] = fit(track.P[j * 3], track.P[j * 3 + 2]);
        if (i && !(track.gap[j] && ink === colour)) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    // The start, and which way.
    const [ax, ay] = fit(track.P[0], track.P[2]);
    const [bx, by] = fit(track.P[3 * 12], track.P[3 * 12 + 2]);
    g.translate(ax, ay);
    g.rotate(Math.atan2(by - ay, bx - ax));
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(line * 3.4, 0);
    g.lineTo(-line, line * 2);
    g.lineTo(-line, -line * 2);
    g.fill();
    return { canvas, fit };
  }

  const KINDS = {
    cup: { name: 'Play cup', about: 'Three races for points. A podium opens the next cup, winning cups opens cars.' },
    race: { name: 'Just race', about: 'One track, three laps. You start last.' },
    practice: { name: 'Practice', about: 'Alone, for as long as you like, against the ghost of your best lap.' },
    prix: { name: 'Grand Prix', about: 'One flying lap decides where you start. Then five laps.' },
  };
  const MEDALS = { 1: 'gold', 2: 'silver', 3: 'bronze' };
  function makeMenu(G) {
    const { h, kit, root, signal, storage, prefs, save, trackOf, clock, nth } = G;
    const overlay = kit.overlay(root);
    const panel = overlay.el.querySelector('.kit-panel');
    let back = null; // what Escape does on this page

    function show(screen, { focus, goBack = null, ...page }) {
      listen(null);
      root.dataset.screen = screen;
      back = goBack;
      overlay.show(page);
      overlay.el.scrollTop = 0;
      const el = focus && panel.querySelector(focus);
      if (el) el.focus({ preventScroll: true });
    }
    const hide = () => {
      listen(null);
      root.dataset.screen = '';
      back = null;
      overlay.hide();
    };
    const primary = () => panel.querySelector('.btn--primary');
    const goOn = () => {
      const b = primary();
      if (b && !b.disabled) b.click();
    };
    // Enter on something picked goes on, as it does on the pills of the shared overlay.
    panel.addEventListener('keydown', (event) => {
      const el = event.target;
      if (event.key !== 'Enter' || !el.classList.contains('fs-pick') || el.getAttribute('aria-checked') !== 'true') return;
      event.preventDefault();
      goOn();
    });

    /** A group of things of which one is picked. items: [value, children, extra attributes]. */
    function pick(kind, label, items, value, onPick) {
      const group = h('div', { class: `fs-${kind}s`, role: 'radiogroup', 'aria-label': label });
      for (const [v, children, more = {}] of items) {
        const b = h('button', {
          type: 'button', ...more, class: `fs-pick fs-${kind} ${more.class || ''}`, role: 'radio', 'aria-checked': String(v === value), 'data-id': String(v),
          onclick: () => {
            if (b.getAttribute('aria-checked') === 'true') return;
            for (const other of group.children) other.setAttribute('aria-checked', String(other === b));
            onPick(v);
          },
          ondblclick: goOn,
        }, children);
        group.append(b);
      }
      return group;
    }
    const setting = (id, label, choices, onChange) => ({
      id, label, value: prefs[id],
      choices: choices.map(([value, text]) => ({ value, label: text })),
      onChange(value) {
        prefs[id] = value;
        save();
        if (onChange) onChange(value);
      },
    });
    /** The same row of pills as in the shared overlay, for a page that lays itself out. */
    function pills(label, choices, value, onPick) {
      return h('div', { class: 'kit-option' }, h('span', { class: 'kit-option__label' }, label), pick('pill', label, choices.map(([v, text]) => [v, text]), value, onPick));
    }
    const levels = () => pills('Rivals', Object.entries(FS.LEVELS).map(([id, l]) => [id, l.name]), prefs.rivals, (v) => {
      prefs.rivals = v;
      save();
    });
    const settings = () => [
      setting('gas', 'Throttle', [['auto', 'Automatic'], ['manual', `On ${keysOf('gas').join(' or ') || 'a key'}`]], G.onKeys),
      setting('camera', 'Camera', [['chase', 'Chase'], ['low', 'Low'], ['nose', 'Nose']]),
      setting('graphics', 'Graphics', [['high', 'High'], ['low', 'Low (slow PCs)']], G.onGraphics),
      setting('sound', 'Sound', [['off', 'Off'], ['on', 'On']], G.onSound),
      setting('music', 'Music', [['on', 'On'], ['off', 'Off (only the cars)']], G.onSound),
    ];

    // ================================================================ small pictures
    const maps = new Map();
    function smallMap(track) {
      if (!maps.has(track.key)) maps.set(track.key, chart(track, 200, { line: 8, colour: '#ffffff', room: 0.1 }).canvas.toDataURL());
      return h('img', { class: 'fs-card__map', src: maps.get(track.key), alt: '' });
    }
    const picture = (id) => `url("${G.at}pictures/${id}.webp")`;
    const wayOf = ([id, backwards = false]) => trackOf(id, backwards);
    const nameOf = ([id, backwards]) => FS.CIRCUITS[id].name + (backwards ? ', backwards' : '');
    const medal = (place, level) => h('i', { class: `fs-medal fs-medal--${MEDALS[place] || 'none'}`, title: `${FS.LEVELS[level].name}: ${MEDALS[place] || 'no medal yet'}` }, FS.LEVELS[level].name[0]);

    // ================================================================ the main menu
    function home() {
      const done = G.done();
      const { wins } = FS.opened(done);
      const kept = G.keptCup();
      const item = (id, name, about, onClick) => h('button', { type: 'button', class: 'fs-item', 'data-id': id, onclick: onClick }, h('b', {}, name), h('span', {}, about));
      show('home', {
        kicker: 'Early build',
        title: 'Full Slew',
        content: h('nav', { class: 'fs-items' },
          kept && item('kept', 'Carry on', `${cupOf(kept.id).name}, race ${kept.race + 1} of 3`, G.carryOn),
          item('cup', KINDS.cup.name, wins ? `${KINDS.cup.about} ${wins} of ${FS.CUPS.length} won.` : KINDS.cup.about, cups),
          item('race', KINDS.race.name, KINDS.race.about, () => tracks('race')),
          item('practice', KINDS.practice.name, KINDS.practice.about, () => tracks('practice')),
          item('prix', KINDS.prix.name, KINDS.prix.about, () => tracks('prix')),
          item('rivals', 'Rivals', 'Who the seven are, what each of them does, and the answer to it.', rivals),
          item('settings', 'Settings', 'Throttle, camera, graphics, sound, music, and the keys.', page),
          item('exit', 'Back to WorkGames', '', G.exit)),
        focus: `.fs-item[data-id="${kept && prefs.last === 'cup' ? 'kept' : prefs.last || 'cup'}"]`,
      });
      G.backdrop('home');
    }
    const page = () => settingsPage(home);

    /** Who is who. */
    function rivals() {
      show('rivals', {
        title: 'Rivals',
        content: h('table', { class: 'fs-who' },
          h('thead', {}, h('tr', {}, ['Driver', 'What they do', 'How to beat them'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, FS.DRIVERS.map((d, i) => h('tr', { style: `--of: ${G.chip(i + 1)}` }, h('th', { scope: 'row' }, h('b', {}, d.name), h('span', {}, `${d.known}, ${FS.CRAFTS[d.craft].name}`)), h('td', {}, d.how), h('td', {}, d.beat))))),
        buttons: [{ label: 'Done', primary: true, onClick: home }],
        goBack: home,
      });
    }
    const cupOf = (id) => FS.CUPS.find((c) => c.id === id);
    const remember = (kind) => {
      prefs.last = kind;
      save();
    };

    function settingsPage(goBack) {
      show('settings', {
        title: 'Settings',
        options: settings(),
        content: h('dl', { class: 'fs-keys' }, whatKeysDo().map(([key, what]) => h('div', {}, h('dt', {}, key), h('dd', {}, what)))),
        buttons: [{ label: 'Done', primary: true, onClick: goBack }, { label: 'Change keys', onClick: () => keysPage(() => settingsPage(goBack)) }],
        goBack,
      });
    }

    // ================================================================ which key does what
    const nameOfKey = (code) => FS.keyName(code, prefs.keyNames);
    const keysOf = (action) => prefs.keys[action].filter(Boolean).map(nameOfKey);
    function whatKeysDo() {
      const of = keysOf;
      const list = (names) => names.join('  or  ') || 'No key';
      const [left, right] = [of('left'), of('right')];
      const pairs = left.length === right.length ? left.map((name, i) => `${name} ${right[i]}`) : [`${left.join(' ')} ${right.join(' ')}`.trim()];
      return [
        [list(pairs), 'Steer. A tap moves over; hold it and the back comes out, which fills the boost'],
        [list(of('boost')), 'Boost'],
        [list(of('brake')), 'Brake'],
        [list(of('spin')), 'In the air: hold it and steer to spin. A full turn fills the boost'],
        [`${list(of('camera'))}, ${list(of('sound'))}`, 'Camera, sound'],
        [list(of('again')), 'Start again (Just race and Practice)'],
        [list(['Esc', ...of('pause')]), 'Pause'],
        ['Gamepad', 'Left stick, right trigger, left trigger brakes, X or B boosts, A spins'],
      ];
    }

    let listening = null; // the slot that waits for a key: { action, slot, el }
    let tellKeys = () => {}; // writes down what is in every slot, and a message under them
    const HOW = 'Pick a slot and press the new key. Every action can have two.';
    function listen(next, message) {
      const was = listening;
      listening = next;
      if (was || next) tellKeys(next ? `Press a key for ${FS.ACTIONS[next.action].name}. Delete empties the slot, Esc keeps it as it is.` : message || HOW);
    }
    function change(code) {
      const { action, slot } = listening;
      const others = FS.setKey(prefs.keys, action, slot, code);
      save();
      G.onKeys();
      const { ACTIONS } = FS;
      const now = ACTIONS[action].name;
      const said = [code ? `${nameOfKey(code)} is now ${now}.` : `${now}: that slot is empty now.`];
      for (const other of others) said.push(other.code ? `${ACTIONS[other.action].name} has ${nameOfKey(other.code)} instead.` : `${ACTIONS[other.action].name} has lost it.`);
      if (code && prefs.keys.boost.includes(code) && prefs.keys.spin.includes(code)) said.push('It boosts on the road. In the air, press it again to spin.');
      if (/^Shift/.test(code || '')) said.push('Five presses in a row open Sticky Keys in Windows. You can turn that off in its settings.');
      listen(null, said.join(' '));
    }
    // Before anything else sees them, so that a key that is being picked does nothing else.
    let swallow = null;
    window.addEventListener('keydown', (event) => {
      if (!listening) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      const { code, key } = event;
      swallow = code;
      if (code === 'Escape') return listen(null);
      if (code === 'Delete' || code === 'Backspace') return change(null);
      const why = FS.refuseKey(code);
      if (why) return tellKeys(why);
      // On keyboards of other countries other letters are printed on the same keys.
      if (/^Key/.test(code) && /^\p{L}$/u.test(key)) prefs.keyNames[code] = key.toUpperCase();
      else if (!/^(Digit|Numpad|Space)/.test(code) && key.length === 1 && !event.shiftKey) prefs.keyNames[code] = key;
      change(code);
    }, { signal, capture: true });
    window.addEventListener('keyup', (event) => {
      if (event.code !== swallow) return;
      swallow = null;
      event.preventDefault(); // letting go of Space would press the button
      event.stopImmediatePropagation();
    }, { signal, capture: true });
    window.addEventListener('blur', () => listen(null), { signal });

    function keysPage(goBack) {
      const { ACTIONS } = FS;
      const slots = [];
      const note = h('p', { class: 'fs-note', role: 'status' }, HOW);
      const rows = Object.entries(ACTIONS).map(([action, { name, keys, fixed }]) => h('div', { class: 'fs-bind' },
        h('span', { class: 'fs-bind__name' }, name),
        fixed && h('button', { type: 'button', class: 'fs-key', disabled: true, title: 'Always' }, fixed),
        keys.map((_, slot) => {
          const el = h('button', { type: 'button', class: 'fs-key', 'data-id': `${action}-${slot}`, onclick: () => listen(listening && listening.el === el ? null : { action, slot, el }) });
          slots.push({ action, slot, el });
          return el;
        })));
      tellKeys = (message) => {
        note.textContent = message;
        for (const { action, slot, el } of slots) {
          const code = prefs.keys[action][slot];
          const waits = !!listening && listening.el === el;
          el.textContent = waits ? 'Press a key' : code ? nameOfKey(code) : '–';
          el.classList.toggle('is-waiting', waits);
          el.classList.toggle('is-missing', !waits && !prefs.keys[action].some(Boolean) && !ACTIONS[action].fixed);
          el.setAttribute('aria-label', `${ACTIONS[action].name}, key ${slot + 1}: ${waits ? 'press a key' : code ? nameOfKey(code) : 'none'}`);
        }
      };
      show('keys', {
        title: 'Keys',
        content: h('div', {}, h('div', { class: 'fs-binds' }, rows), note),
        buttons: [{ label: 'Done', primary: true, onClick: goBack }, {
          label: 'Back to the usual keys',
          onClick() {
            prefs.keys = FS.readKeys();
            save();
            G.onKeys();
            listening = null;
            tellKeys('These are the usual keys again.');
          },
        }],
        goBack,
      });
      tellKeys(HOW);
      slots[0].el.focus({ preventScroll: true });
    }

    // ================================================================ which cup
    function cups() {
      remember('cup');
      const done = G.done();
      const open = FS.opened(done);
      const locked = (id) => !open.cups.includes(id);
      if (!cupOf(prefs.cup)) prefs.cup = FS.CUPS[0].id;
      const note = h('p', { class: 'fs-note' });
      const tell = () => {
        const cup = cupOf(prefs.cup);
        const shut = locked(cup.id);
        note.textContent = shut ? 'Locked: every podium in a new cup opens the next one.' : cup.races.map(nameOf).join('  ·  ');
        const b = primary();
        if (b) b.disabled = shut;
      };
      const cards = FS.CUPS.map((cup) => {
        const best = done[cup.id] || {};
        return [cup.id, [
          h('span', { class: 'fs-card__strips' }, cup.races.map((race) => h('span', { class: 'fs-card__strip', style: `background-image: ${picture(race[0])}` }, smallMap(wayOf(race))))),
          h('span', { class: 'fs-card__name' }, cup.name.replace(' Cup', '')), // the page is called Play cup already
          h('span', { class: 'fs-card__foot' }, locked(cup.id) ? 'Locked' : Object.keys(FS.LEVELS).map((l) => medal(best[l], l))),
        ], { class: `fs-card ${locked(cup.id) ? 'is-locked' : ''}`, 'aria-label': `${cup.name}: ${cup.races.map(nameOf).join(', ')}${locked(cup.id) ? '. Locked' : ''}` }];
      });
      show('cups', {
        title: 'Play cup',
        content: h('div', {},
          pick('cup', 'Cup', cards, prefs.cup, (id) => {
            prefs.cup = id;
            save();
            tell();
          }),
          note,
          h('div', { class: 'fs-rows' }, levels(),
            pills('Qualifying', [[true, 'Yes: one flying lap'], [false, 'No: start last']], !!prefs.qualify, (v) => {
              prefs.qualify = v;
              save();
            }))),
        buttons: [{ label: 'Choose a car', primary: true, onClick: () => garage('cup') }, { label: 'Back', onClick: home }],
        focus: '.fs-cup[aria-checked="true"]',
        goBack: home,
      });
      tell();
    }

    // ================================================================ which track
    function tracks(kind) {
      remember(kind);
      const note = h('p', { class: 'fs-note' });
      const tell = () => (note.textContent = FS.CIRCUITS[prefs.circuit].about);
      const cards = () => Object.values(FS.CIRCUITS).map((c) => {
        const track = trackOf(c.id, prefs.back);
        return [c.id, [
          h('span', { class: 'fs-card__strips' }, h('span', { class: 'fs-card__strip', style: `background-image: ${picture(c.id)}` })),
          smallMap(track),
          h('span', { class: 'fs-card__name' }, c.name),
          h('span', { class: 'fs-card__foot' }, clock(storage.get(`lap:${track.key}`, null))),
        ], { class: 'fs-card', 'aria-label': c.name }];
      });
      const grid = () => pick('track', 'Track', cards(), prefs.circuit, (id) => {
        prefs.circuit = id;
        save();
        tell();
      });
      let shown = grid();
      show('tracks', {
        title: KINDS[kind].name,
        content: h('div', {}, shown, note,
          h('div', { class: 'fs-rows' },
            pills('Direction', [[false, 'Forwards'], [true, 'Backwards']], !!prefs.back, (v) => {
              prefs.back = v;
              save();
              const fresh = grid();
              shown.replaceWith(fresh);
              shown = fresh;
            }),
            kind !== 'practice' && levels())),
        buttons: [{ label: 'Choose a car', primary: true, onClick: () => garage(kind) }, { label: 'Back', onClick: home }],
        focus: '.fs-track[aria-checked="true"]',
        goBack: home,
      });
      tell();
    }

    // ================================================================ which car
    function garage(kind) {
      const open = FS.opened(G.done());
      const cup = kind === 'cup' && cupOf(prefs.cup);
      const goBack = cup ? cups : () => tracks(kind);
      const where = cup ? cup.races[0] : [prefs.circuit, prefs.back];
      const locked = (id) => !open.cars.includes(id);
      const bars = h('div', { class: 'fs-marks' });
      const about = h('p', { class: 'fs-note' });
      const coats = h('div');
      const fill = () => {
        const { craft } = prefs;
        panel.querySelector('.kit-title').textContent = FS.CRAFTS[craft].name;
        const need = FS.PRIZES[craft];
        about.textContent = locked(craft) ? `Locked: win ${need === 1 ? 'a cup' : `${need} different cups`} for it. You have won ${open.wins}.` : FS.CRAFTS[craft].about;
        bars.replaceChildren(...Object.entries(FS.MARKS).map(([id, name]) => {
          const mark = FS.CARS[craft][id];
          return h('div', { class: 'fs-mark', role: 'img', 'aria-label': `${name}: ${mark} out of 10` }, h('span', {}, name), h('span', { class: 'fs-mark__bar', style: `--mark: ${mark}` }), h('b', {}, String(mark)));
        }));
        coats.replaceChildren(pills('Paint', FS.coatsOf(craft).map((c, i) => [i, h('i', { class: 'fs-paint', title: `Paint ${i + 1}`, style: `background: linear-gradient(115deg, ${c.main} 58%, ${c.second} 58%); --glow: ${c.glow}` })]), prefs.coat, (v) => {
          prefs.coat = v;
          save();
          G.backdrop('garage', where);
        }));
        const b = primary();
        if (b) b.disabled = locked(craft);
      };
      show('garage', {
        kicker: cup ? cup.name : `${KINDS[kind].name}: ${nameOf(where)}`,
        title: ' ',
        content: h('div', {},
          pick('car', 'Car', Object.keys(FS.CARS).map((id) => [id, FS.CRAFTS[id].name, { class: locked(id) ? 'is-locked' : '' }]), prefs.craft, (id) => {
            prefs.craft = id;
            save();
            fill();
            G.backdrop('garage', where);
          }),
          about, bars, coats),
        buttons: [{ label: kind === 'practice' ? 'Drive' : kind === 'prix' || (cup && prefs.qualify) ? 'Go and qualify' : 'Race', primary: true, onClick: () => G.begin(kind) }, { label: 'Back', onClick: goBack }],
        focus: '.fs-car[aria-checked="true"]',
        goBack,
      });
      fill();
      G.backdrop('garage', where);
    }

    // ================================================================ round a race
    function paused() {
      const run = G.run();
      const again = run.kind === 'race' || run.kind === 'practice';
      show('paused', {
        kicker: titleOf(run),
        title: 'Paused',
        options: settings(),
        buttons: [
          { label: 'Go on', primary: true, onClick: G.resume },
          again && { label: 'Start again', onClick: G.again },
          { label: 'Change keys', onClick: () => keysPage(paused) },
          { label: run.kind === 'cup' ? 'Leave (the cup is kept)' : 'Leave', onClick: G.leave },
        ].filter(Boolean),
        goBack: G.resume,
      });
    }
    const titleOf = (run) => (run.kind === 'cup' ? `${cupOf(run.cup.id).name}, race ${run.cup.race + 1} of 3: ${nameOf([run.circuit, run.back])}` : `${KINDS[run.kind].name}: ${nameOf([run.circuit, run.back])}`);

    const table = (rows) => h('table', { class: 'fs-table' }, h('tbody', {}, rows.map(({ id, cells }) => h('tr', { class: id ? '' : 'is-you' }, cells.map((c, i) => h('td', {}, i === 1 && h('i', { style: `background: ${G.chip(id)}` }), c))))));
    const nameIn = (id) => (id ? [FS.DRIVERS[id - 1].name, h('small', {}, FS.DRIVERS[id - 1].known)] : 'You');

    /** After the flying lap: where everyone starts. rows: [{ id, time }], the fastest first. */
    function grid(rows) {
      const mine = rows.findIndex((r) => r.id === 0);
      show('grid', {
        kicker: titleOf(G.run()),
        title: mine ? `You start ${nth(mine + 1)}` : 'Pole position',
        content: table(rows.map(({ id, time }, i) => ({ id, cells: [nth(i + 1), nameIn(id), i ? `+${(time - rows[0].time).toFixed(1)} s` : clock(time)] }))),
        buttons: [{ label: 'To the grid', primary: true, onClick: G.raceNow }, { label: G.run().kind === 'cup' ? 'Leave (the cup is kept)' : 'Leave', onClick: G.leave }],
        goBack: null,
      });
    }

    /** o: { rows: [{ id, time, gap, points }], place, time, lap, top, records: [names] } */
    function results(o) {
      const run = G.run();
      show('results', {
        kicker: o.records.length ? `New ${o.records.join(' and ')}` : titleOf(run),
        title: o.place === 1 ? 'You win!' : `${nth(o.place)} place`,
        content: table(o.rows.map(({ id, time, gap, points }, i) => ({ id, cells: [nth(i + 1), nameIn(id), i ? `+${gap.toFixed(1)} s` : clock(time), ...(points === undefined ? [] : [`+${points}`])] }))),
        stats: [['Time', clock(o.time)], ['Best lap', clock(o.lap)], ['Top speed', `${Math.round(o.top * 3.6)} km/h`]],
        buttons: run.kind === 'cup'
          ? [{ label: 'Standings', primary: true, onClick: standings }]
          : [{ label: run.kind === 'prix' ? 'Qualify again' : 'Race again', primary: true, onClick: G.again }, { label: 'Another track', onClick: () => tracks(run.kind) }, { label: 'Main menu', onClick: home }],
        goBack: run.kind === 'cup' ? null : home,
      });
    }

    /** The cup so far, or how it ended. */
    function standings() {
      const { cup } = G.run();
      const order = FS.standings(cup);
      const over = cup.race >= 3;
      const next = !over && cupOf(cup.id).races[cup.race];
      show('standings', {
        kicker: `${cupOf(cup.id).name}, ${over ? 'final standings' : `after ${cup.race} of 3 races`}`,
        title: over ? 'The podium' : `You are ${nth(order.indexOf(0) + 1)}`,
        content: table(order.map((id, i) => ({ id, cells: [nth(i + 1), nameIn(id), String(cup.points[id])] }))),
        text: next ? `Next: ${nameOf(next)}. ${follows(cup)}` : '',
        buttons: over
          ? [{ label: 'Go on', primary: true, onClick: G.crown }]
          : [{ label: cup.qualify ? 'Next: qualify' : 'Next race', primary: true, onClick: G.nextRace }, { label: 'Leave (the cup is kept)', onClick: G.leave }],
      });
    }

    /** The one who follows you through the cup, and how close it is. */
    function follows(cup) {
      const lead = cup.points[0] - cup.points[FS.SHADOW];
      const { name } = FS.DRIVERS[FS.SHADOW - 1];
      const points = `${Math.abs(lead)} point${Math.abs(lead) === 1 ? '' : 's'}`;
      return lead > 0 ? `${name} is ${points} behind you, and will attack sooner.` : lead < 0 ? `${name} is ${points} ahead of you.` : `${name} has as many points as you.`;
    }

    /** prize: what FullSlew.crown gave. */
    function crowned({ place, cups: newCups, cars: newCars }) {
      const { cup } = G.run();
      const news = [...newCups.map((id) => ['New cup', cupOf(id).name]), ...newCars.map((id) => ['New car', FS.CRAFTS[id].name])];
      const nothing = place > 3 ? 'The first three get a medal. Have another go, or take the rivals down a level.' : place > 1 ? 'Win it for a new car.' : 'Gold. There was nothing new to open this time.';
      show('crowned', {
        kicker: `${cupOf(cup.id).name}, ${FS.LEVELS[cup.level].name}`,
        title: place === 1 ? 'You won the cup!' : `${nth(place)} in the cup`,
        content: h('div', { class: 'fs-crown' }, place <= 3 && h('i', { class: `fs-medal fs-medal--big fs-medal--${MEDALS[place]}` }, String(place)),
          news.length ? h('dl', { class: 'fs-news' }, news.map(([what, name]) => h('div', {}, h('dt', {}, what), h('dd', {}, name)))) : h('p', { class: 'fs-note' }, nothing)),
        buttons: [{ label: 'More cups', primary: true, onClick: cups }, { label: 'Main menu', onClick: home }],
        goBack: home,
      });
    }

    // ================================================================ arrows and a gamepad
    /** To the nearest button that way. In a group that also picks it; coming in from outside lands on what is picked. */
    function move(dx, dy) {
      listen(null);
      const all = [...panel.querySelectorAll('button:not([disabled])')].filter((b) => b.offsetParent);
      const from = all.includes(document.activeElement) ? document.activeElement : null;
      if (!from) {
        if (all[0]) (primary() || all[0]).focus({ preventScroll: true });
        return;
      }
      const a = from.getBoundingClientRect();
      const group = from.closest('[role="radiogroup"]');
      let best = null;
      for (const el of all) {
        if (el === from) continue;
        const b = el.getBoundingClientRect();
        const ahead = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom;
        if (ahead < -8) continue;
        const aside = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
        if (dx && aside > 0) continue; // left and right stay in the row
        const off = dx ? Math.abs(b.top - a.top) : Math.abs(b.left + b.width / 2 - a.left - a.width / 2);
        const cost = Math.max(0, ahead) + aside * 3 + off * 0.1 - (group && group.contains(el) ? 6 : 0);
        if (!best || cost < best.cost) best = { el, cost };
      }
      if (!best) return;
      const to = best.el.closest('[role="radiogroup"]');
      const inside = to && to === group;
      const el = to && !inside ? to.querySelector('[aria-checked="true"]') || best.el : best.el;
      el.focus({ preventScroll: false });
      if (inside) el.click();
      G.tick();
    }
    function press() {
      const el = document.activeElement;
      if (!panel.contains(el)) return goOn();
      if (el.getAttribute('aria-checked') === 'true') goOn();
      else el.click();
    }

    return {
      home, cups, tracks, garage, settings: page, rivals, paused, grid, results, standings, crowned, hide, move, press,
      get visible() {
        return overlay.visible;
      },
      back() {
        if (listening) listen(null);
        else if (back) back();
      },
      overlay,
    };
  }

  Object.assign(FS, { chart, makeMenu });
})();
