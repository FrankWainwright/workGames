// A game controller, for the menu and for every game.
//
// Loaded before the views and the kit. It does nothing at all until the browser reports a controller, which it only does
// once a button on it has been pressed. After that, one of these is at work at any moment:
//
//   menus    a ring jumps from button to button: the stick or the d-pad moves it, A presses, B is Escape, Start presses
//            the main button, the right stick scrolls. This is the menu page, and every kit overlay in a game.
//   keys     while a game is being played, its own keys are pressed for it, as its map says
//   pointer  the same, for the games that are played with the mouse: the stick moves a pointer, A clicks and drags,
//            and the d-pad jumps from button to button
//
// A game says what it wants with kit.pad, next to its kit.keyboard:
//
//   const pad = kit.pad(signal, { a: 'Space', b: 'KeyH' });                     // sticks and d-pad press the arrow keys
//   const pad = kit.pad(signal, { stick: 'pointer', x: 'right', rt: 'zoom+' }); // a mouse game
//   const pad = kit.pad(signal, () => (riding ? RIDE : YARD));                  // asked again all the time
//   steer = keys + pad.x;                                                       // read a stick or a trigger as it is
//
// The map:
//   stick   'arrows' (the default) | 'wasd' | 'pointer' | 'menu' (jump from button to button) | 'none' (the game reads pad.x)
//   dpad    the same choices; if left out it does what the stick does, but jumps where the stick has a pointer, and
//           counts as the stick (in pad.x and pad.y) where the game reads that
//   right   the right stick: 'none' (the default) | 'arrows' | 'wasd' | 'wheel' | 'scroll'
//   ways    8 to let a stick press two arrows at once. The default is 4, or a slanted push would count as two moves
//   a b x y lb rb lt rt ls rs back start
//           a key by its event.code, a function, or 'click', 'right' (the right mouse button), 'zoom+', 'zoom-' (the wheel).
//           start is 'Escape' unless the map says otherwise; a is 'click' where there is a pointer or a ring
//   ring    true: draw the ring round the button that has the focus, for a board that moves the focus with the arrows
//   within  with stick 'menu': an element that the ring may not leave
//   own     true: while it is played the game reads the controller itself, with WorkGames.pad.first(). 'all': its menus too
//
// In a menu, an element with data-pad-keys="lb:Comma x:Delete" is worked with the arrow keys: A takes hold of it, the
// directions and the buttons named there are sent to it as keys, and A or B lets go again.
//
// What kit.pad gives back:
//   x, y, rx, ry   the sticks, -1 to 1 with the dead zone taken out; lt, rt the triggers, 0 to 1. All 0 behind a menu
//   down('a')      is it held?
//   on             was the controller used last, and not the keys or the mouse?
//   seats          how many controllers there are, and seat(0), seat(1): the same readings for each, for two players
//
// Buttons go by where they are, so A is the lowest of the four: a cross on a PlayStation pad, B on a Nintendo one.
// A controller the browser does not know ("mapping" is empty) asks which button is which, once: see the end of this file.
(function (WG) {
  'use strict';
  const { h } = WG;

  const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right', 'home'];
  const INDEX = Object.fromEntries(NAMES.map((name, i) => [name, i]));
  const MAPPED = NAMES.slice(0, 12);
  const DEAD = 0.16; // of the stick's travel: worn sticks rest a little off centre
  const PUSHED = 0.5; // a stick this far over counts as a direction
  const AGAIN = [0.38, 0.11]; // a held direction repeats after so many seconds, and then every so many
  const SETTLE = 0.35; // a panel that has just come up takes no presses for so long: they were meant for the game
  const ARROWS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
  const WASD = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' };
  const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const root = document.documentElement;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ================================================================ reading
  const learnt = new Map(); // controllers the browser does not know, by id: what each button turned out to be
  const keyOf = (id) => `workgames:pad:${id}`;
  function lesson(id) {
    if (!learnt.has(id)) {
      let known = null;
      try {
        known = JSON.parse(localStorage.getItem(keyOf(id)));
      } catch {
        // storage unavailable: it asks again next time
      }
      learnt.set(id, known && typeof known === 'object' ? known : null);
    }
    return learnt.get(id);
  }

  const connected = () => {
    try {
      return navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
    } catch {
      return []; // forbidden by a policy
    }
  };

  /** One reading out of a lesson: { b: 3 } is a button, { v: 1, s: -1 } an axis pushed that way, { v: 9, at: 0.7 } a hat. */
  function reading(pad, from) {
    if (!from) return 0;
    if (from.b != null) return pad.buttons[from.b] ? pad.buttons[from.b].value : 0;
    const value = pad.axes[from.v] || 0;
    if (from.at != null) return Math.abs(value - from.at) < 0.3 ? 1 : 0;
    // A trigger that is an axis rests at one end instead of in the middle.
    const rest = from.rest || 0;
    return clamp((value - rest) / (from.s - rest), 0, 1);
  }

  /** Any controller in the shape the browser calls standard, or null if it is one that still has to be learnt. */
  function standard(pad) {
    if (pad.mapping === 'standard') return pad;
    const known = lesson(pad.id);
    if (!known) return null;
    const axis = (more, less) => reading(pad, known[more]) - reading(pad, known[less]);
    return {
      id: pad.id, index: pad.index, connected: true, mapping: 'standard',
      buttons: NAMES.map((name) => {
        const value = reading(pad, known[name]);
        return { value, pressed: value > 0.5, touched: value > 0 };
      }),
      axes: [axis('sr', 'sl'), axis('sd', 'su'), axis('rr', 'rl'), axis('rd', 'ru')],
    };
  }

  /** The dead zone is a circle, and what is left of the way is stretched back to 0 to 1. */
  function stick(x = 0, y = 0) {
    const far = Math.hypot(x, y);
    if (far < DEAD) return [0, 0];
    const k = Math.min(1, (far - DEAD) / (1 - DEAD - 0.04)) / far;
    return [x * k, y * k];
  }
  const NOTHING = { x: 0, y: 0, rx: 0, ry: 0, cx: 0, cy: 0, lt: 0, rt: 0, held: NAMES.map(() => false) };
  function digest(pad) {
    const value = (i) => (pad.buttons[i] ? pad.buttons[i].value || (pad.buttons[i].pressed ? 1 : 0) : 0);
    const [x, y] = stick(pad.axes[0], pad.axes[1]);
    const [rx, ry] = stick(pad.axes[2], pad.axes[3]);
    const trigger = (i) => (value(i) < 0.06 ? 0 : value(i));
    const held = NAMES.map((_, i) => value(i) > (i === 6 || i === 7 ? 0.35 : 0.5));
    return { x, y, rx, ry, cx: held[INDEX.right] - held[INDEX.left], cy: held[INDEX.down] - held[INDEX.up], lt: trigger(6), rt: trigger(7), held };
  }

  // ================================================================ the loop
  let frame = 0;
  let last = 0;
  let seats = []; // one digest for each controller, in the order the browser has them
  let current = 0; // index (the browser's) of the controller that was used last
  let now = NOTHING; // its digest
  let was = NOTHING.held;
  let active = false; // the controller was used last, and not the keys or the mouse
  let clock = 0;
  let users = []; // kit.pad calls that are alive; the last one counts
  let mode = '';
  let modeAt = 0;
  let bound = null; // what the ring may not leave while a game is played
  const stale = new Set(); // buttons that were already down when the mode changed: they start to count once let go

  function wake() {
    if (frame || !connected().length) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function setActive(on) {
    if (active === on) return;
    active = on;
    if (on) root.dataset.pad = 'on';
    else delete root.dataset.pad;
  }

  function tick(time) {
    const dt = clamp((time - last) / 1000, 0, 0.05);
    last = time;
    const pads = connected();
    if (!pads.length) {
      frame = 0;
      gone();
      return;
    }
    frame = requestAnimationFrame(tick);
    try {
      step(dt, pads);
    } catch (error) {
      console.error('[WorkGames] controller', error);
    }
  }

  function gone() {
    seats = [];
    now = NOTHING;
    was = NOTHING.held;
    letGo(); // or a key that was held stays down in the game
    drawRing(false);
    drawPointer(false);
    if (!active) return;
    // Its battery died in the middle of a game: pause, as when the window is hidden.
    const map = mapNow();
    if (map && !map.own && !panelOpen()) tap(typeof map.start === 'string' ? map.start : 'Escape');
    setActive(false);
    note('Controller disconnected');
  }

  const using = () => users[users.length - 1] || null;
  function mapNow() {
    const user = using();
    return user ? (typeof user.map === 'function' ? user.map() : user.map) || {} : null;
  }
  const panelOpen = () => !!document.querySelector('.player .kit-overlay:not([hidden])');

  function step(dt, pads) {
    clock += dt;
    if (lessonOpen) return lessonOpen.step(pads);
    const ready = [];
    for (const pad of pads) {
      const p = standard(pad);
      if (p) ready.push([pad.index, digest(p)]);
      else if (pad.buttons.some((b) => b.pressed)) return teach(pad);
    }
    seats = ready.map(([, d]) => d);
    // The browser goes on reporting it to a window that is not in front.
    if (!ready.length || !document.hasFocus() || document.hidden) {
      now = NOTHING;
      was = NAMES.map(() => true); // whatever is down on the way back in is not a press
      letGo();
      return undefined;
    }
    const busy = ([, d]) => d.held.some(Boolean) || Math.hypot(d.x, d.y) > 0.4 || Math.hypot(d.rx, d.ry) > 0.4;
    const mine = ready.find(([i]) => i === current) || ready[0];
    const [index, d] = busy(mine) ? mine : ready.find(busy) || mine;
    if (index !== current) {
      current = index;
      was = NOTHING.held;
    }
    now = d;
    if (busy([index, d])) setActive(true);

    const map = mapNow();
    const next = map && map.own === 'all' ? 'own' : !map || panelOpen() ? 'menu' : map.own ? 'own' : map.stick === 'menu' ? 'jump' : 'game';
    const limit = (next === 'jump' && map.within) || null;
    if (next !== mode || limit !== bound) {
      bound = limit;
      const started = mode !== '';
      mode = next;
      root.toggleAttribute('data-pad-menu', mode === 'menu'); // the bar with the way out stays up there
      modeAt = clock;
      lastRect = null;
      letGo();
      if (started) {
        now.held.forEach((on, i) => on && stale.add(i));
        walk.block();
        turn.block();
      }
    }
    now.held.forEach((on, i) => !on && stale.delete(i));
    const fresh = (name) => now.held[INDEX[name]] && !was[INDEX[name]] && !stale.has(INDEX[name]);
    if (mode === 'menu') menus(dt, fresh);
    else if (mode !== 'own') {
      // A stick that rests off centre must not work against somebody with the mouse.
      if (active) playing(dt, map, fresh);
      else letGo();
    }
    drawRing(active && (mode === 'menu' || mode === 'jump' || (mode === 'game' && !!map.ring)));
    drawPointer(active && mode === 'game' && map.stick === 'pointer');
    was = now.held;
    return undefined;
  }

  // ================================================================ directions
  /** Which way a stick or the d-pad is pushed: at most one of the four, and it sticks to it while two are close. */
  function oneWay(x, y, before) {
    const [ax, ay] = [Math.abs(x), Math.abs(y)];
    if (Math.max(ax, ay) < PUSHED) return '';
    const level = before === 'left' || before === 'right' ? 1.25 : before ? 0.8 : 1;
    return ax * level > ay ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
  }
  /** Something that fires when pushed, and again and again while it is held. */
  function repeater() {
    let way = '';
    let wait = 0;
    let blocked = false;
    return {
      get way() {
        return way;
      },
      /** Returns '' or the way, and whether this is a repeat. */
      step(to, dt) {
        if (blocked && to) {
          way = to;
          return ['', false];
        }
        blocked = false;
        if (to !== way) {
          way = to;
          wait = AGAIN[0];
          return [to, false];
        }
        if (!to || (wait -= dt) > 0) return ['', false];
        wait += AGAIN[1];
        return [to, true];
      },
      /** Whatever is pushed now was meant for something else: nothing until it has been let go. */
      block() {
        blocked = true;
      },
    };
  }
  const walk = repeater();
  const turn = repeater();

  // ================================================================ keys
  const pressed = new Map(); // code → how many things on the controller hold it down
  const LETTERS = { Space: ' ', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', ShiftLeft: 'Shift', ShiftRight: 'Shift' };
  const letterOf = (code) => LETTERS[code] || (/^Key/.test(code) ? code.slice(3).toLowerCase() : /^Digit/.test(code) ? code.slice(5) : code);
  function send(type, code, repeat = false) {
    const stage = document.querySelector('.player__stage');
    const here = document.activeElement;
    // In a menu to the button with the focus, as a real key would go; otherwise straight to the game,
    // because the kit leaves Space and Enter to a button that has the focus.
    const target = mode !== 'menu' && stage ? stage : here && here !== document.body ? here : stage || document.body;
    return target.dispatchEvent(new KeyboardEvent(type, { code, key: letterOf(code), repeat, bubbles: true, cancelable: true, composed: true }));
  }
  function keyDown(code) {
    pressed.set(code, (pressed.get(code) || 0) + 1);
    send('keydown', code);
  }
  function keyUp(code) {
    const left = (pressed.get(code) || 0) - 1;
    if (left > 0) return void pressed.set(code, left);
    if (pressed.delete(code)) send('keyup', code);
  }
  function tap(code) {
    send('keydown', code);
    send('keyup', code);
  }
  const holding = new Map(); // button or direction → the code it holds
  function hold(what, code) {
    const before = holding.get(what);
    if (before === code) return;
    if (before) {
      holding.delete(what);
      keyUp(before);
    }
    if (code) {
      holding.set(what, code);
      keyDown(code);
    }
  }
  /** Everything up: another mode, or another window. */
  function letGo() {
    for (const what of [...holding.keys()]) hold(what, null);
    if (pointer.button >= 0) lift();
  }

  // ================================================================ a game being played
  const wheelWait = {}; // seconds to the next notch, by what turns it
  function playing(dt, map, fresh) {
    const ring = mode === 'jump' || !!map.ring;
    const kind = map.stick || 'arrows';

    if (kind === 'pointer') glide(dt);
    // A board that was drawn again has lost the focus: carry on from the same place.
    if (mode === 'jump' && active && !focused()) refocus();
    push('stick', kind, now.x, now.y, dt, map, walk);
    push('dpad', map.dpad || (kind === 'pointer' ? 'menu' : kind), now.cx, now.cy, dt, map, turn);
    push('right', map.right, now.rx, now.ry, dt, map, null);
    if (map.right === 'wheel') wheel(now.ry, dt, 'right');
    if (map.right === 'scroll') scroll(now.ry, dt);

    for (const name of MAPPED) {
      const wants = map[name] || (name === 'start' ? 'Escape' : name === 'a' && (ring || kind === 'pointer') ? 'click' : null);
      const down = now.held[INDEX[name]] && !stale.has(INDEX[name]);
      if (!wants) continue;
      if (typeof wants === 'function') {
        if (fresh(name)) wants();
      } else if (wants === 'click' && ring) {
        if (fresh(name)) pressFocused();
      } else if (wants === 'click' || wants === 'right') {
        const button = wants === 'right' ? 2 : 0;
        if (fresh(name) && pointer.button < 0) press(button);
        else if (!down && pointer.button === button && pointer.by === name) lift();
        if (fresh(name) && pointer.button === button) pointer.by = name;
      } else if (wants === 'zoom+' || wants === 'zoom-') {
        const far = name === 'lt' ? now.lt : name === 'rt' ? now.rt : down ? 0.7 : 0;
        wheel(wants === 'zoom+' ? -far : far, dt, name);
      } else hold(name, down ? wants : null);
    }
  }

  function push(what, kind, x, y, dt, map, again) {
    if (kind === 'menu') {
      const [way] = again.step(oneWay(x, y, again.way), dt);
      if (way) jump(...STEP[way]);
      return;
    }
    const codes = kind === 'arrows' ? ARROWS : kind === 'wasd' ? WASD : null;
    if (!codes) return;
    if (map.ways === 8 || what === 'right') {
      const level = what === 'right' ? 0.35 : 0.38;
      hold(`${what}-x`, x > level ? codes.right : x < -level ? codes.left : null);
      hold(`${what}-y`, y > level ? codes.down : y < -level ? codes.up : null);
      return;
    }
    const to = oneWay(x, y, again.way);
    const [way, repeat] = again.step(to, dt);
    if (repeat) send('keydown', codes[way], true);
    else hold(what, to ? codes[to] : null);
  }

  // ================================================================ menus
  const CAN = 'button, a[href], input, select, textarea, summary, [tabindex], [role="button"]';
  const SCROLLS = /(auto|scroll)/;

  function shown(el) {
    if (el.disabled || el.closest('[hidden], [inert], [aria-hidden="true"], [data-pad-skip]')) return false;
    if (el.getClientRects().length === 0) return false;
    const style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.pointerEvents !== 'none';
  }
  /** What the ring may reach: the panel in front, if there is one, or else the whole page. */
  function scope() {
    if (mode === 'jump' && bound) return bound;
    const front = [...document.querySelectorAll('[aria-modal="true"], .kit-overlay:not([hidden])')].filter((el) => el.getClientRects().length);
    return front[front.length - 1] || document.body;
  }
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
  };
  const inside = (a, b) => ({ left: Math.max(a.left, b.left), right: Math.min(a.right, b.right), top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom) });
  const SCREEN = () => ({ left: 0, top: 0, right: innerWidth, bottom: innerHeight });

  /** Is it there to be pressed: in sight and not covered, or only scrolled away? */
  function reachable(el, within) {
    let see = inside(rectOf(el), SCREEN());
    let scrolled = within === document.body && !document.body.classList.contains('is-locked');
    for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up);
      if (style.display === 'contents') continue; // has no box to cut anything off
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
      const moves = (SCROLLS.test(style.overflowY) && up.scrollHeight > up.clientHeight + 1) || (SCROLLS.test(style.overflowX) && up.scrollWidth > up.clientWidth + 1);
      scrolled = scrolled || moves;
      see = inside(see, rectOf(up));
    }
    if (see.right - see.left < 4 || see.bottom - see.top < 4) return scrolled;
    // A panel may keep its buttons at the bottom, over the rest of it: what is under them can be scrolled out.
    return !covered(el, see) || (scrolled && within !== document.body);
  }
  function covered(el, see) {
    const top = document.elementFromPoint((see.left + see.right) / 2, (see.top + see.bottom) / 2);
    return !!top && !el.contains(top) && !top.contains(el) && !(el.labels && [...el.labels].some((l) => l.contains(top)));
  }

  /** The arrow in the corner of a game, where only the shade of a panel lies over it: some games have no other way out. */
  function arrowOut() {
    const el = mode === 'menu' && document.querySelector('.player__back');
    if (!el || !shown(el)) return null;
    const { x, y } = rectOf(el);
    const top = document.elementFromPoint(x, y);
    return !top || el.contains(top) || top.matches('.kit-overlay') ? el : null;
  }
  function choices() {
    const out = arrowOut();
    return [...scope().querySelectorAll(CAN), ...(out && !scope().contains(out) ? [out] : [])].filter((el) => {
      const native = /^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName);
      if (!native && (el.tabIndex < 0 || el.querySelector(CAN))) return false; // a box around the buttons
      return el.type !== 'hidden' && shown(el);
    });
  }

  let lastRect = null; // where the ring was, for when a page is drawn again under it
  let lastScope = null;
  let pressedAt = null; // where A was pressed last, until the ring moves on
  let gripped = null; // the element with data-pad-keys that the directions belong to for now
  const focused = () => {
    const el = document.activeElement;
    return el && el !== document.body && !el.matches('.player__stage') && el.getClientRects().length && (scope().contains(el) || el === arrowOut()) ? el : null;
  };
  function first() {
    const all = choices();
    const near = (el) => reachable(el, scope());
    const wanted = all.find((el) => el.matches('.btn--primary, [autofocus]') && near(el)) || all.find((el) => el.getAttribute('aria-checked') === 'true' && near(el));
    return wanted || all.find((el) => inSight(el) && !el.matches('.player__back') && near(el)) || null;
  }
  const inSight = (el) => {
    const r = rectOf(el);
    return r.x > 0 && r.y > 0 && r.x < innerWidth && r.y < innerHeight;
  };
  function nearest(r) {
    let best = null;
    for (const el of choices()) {
      if (el.matches('.player__back')) continue; // the way out is only for whoever goes there
      const b = rectOf(el);
      const far = Math.hypot(b.x - r.x, b.y - r.y);
      if ((!best || far < best.far) && reachable(el, scope())) best = { el, far };
    }
    return best && best.el;
  }

  /** The next button that way from r. Left and right stay in the row if they can; up and down may drift sideways. */
  function towards(r, dx, dy, from) {
    const within = scope();
    const found = [];
    for (const el of choices()) {
      if (el === from || (from && (from.contains(el) || el.contains(from)))) continue;
      const b = rectOf(el);
      const along = dx ? (b.x - r.x) * dx : (b.y - r.y) * dy;
      const ahead = dx ? (dx > 0 ? b.left - r.right : r.left - b.right) : dy > 0 ? b.top - r.bottom : r.top - b.bottom;
      const deep = dx ? Math.min(b.right - b.left, r.right - r.left) : Math.min(b.bottom - b.top, r.bottom - r.top);
      if (along < 1 || ahead < -deep * 0.5) continue;
      let aside = dx ? Math.max(0, b.top - r.bottom, r.top - b.bottom) : Math.max(0, b.left - r.right, r.left - b.right);
      const off = dx ? Math.abs(b.y - r.y) : Math.min(Math.abs(b.x - r.x), Math.abs(b.left - r.left));
      if (dx && aside > Math.max(12, ahead * 0.6)) {
        // Nothing beside it: in a panel of two columns, over to the other one. The menu page has rows that end.
        if (within === document.body && mode === 'menu') continue;
        aside += 2000;
      }
      found.push({ el, cost: Math.max(0, ahead) + aside * 2.5 + off * 0.25 });
    }
    found.sort((a, b) => a.cost - b.cost);
    const best = found.find(({ el }) => el.matches('.player__back') || reachable(el, within));
    return best ? best.el : null;
  }

  function goTo(el) {
    el.focus({ preventScroll: true });
    const row = el.closest('.row__track');
    el.scrollIntoView({ block: scope() === document.body && !document.querySelector('.player') ? 'center' : 'nearest', inline: row ? 'center' : 'nearest' });
    if (scope() !== document.body && covered(el, inside(rectOf(el), SCREEN()))) el.scrollIntoView({ block: 'center' });
    lastRect = rectOf(el);
  }

  function refocus() {
    const to = (lastRect && nearest(lastRect)) || first();
    if (to) goTo(to);
  }

  function jump(dx, dy) {
    pressedAt = null;
    if (mode === 'game') {
      // With a pointer, the pointer is what jumps.
      const p = pointer;
      const r = p.on && p.on.isConnected ? rectOf(p.on) : { left: p.x, right: p.x, top: p.y, bottom: p.y, x: p.x, y: p.y };
      const to = towards(r, dx, dy, p.on);
      if (!to) return;
      to.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const b = inside(rectOf(to), SCREEN());
      moveTo((b.left + b.right) / 2, (b.top + b.bottom) / 2);
      p.on = to;
      return;
    }
    const here = focused();
    if (!here) return void refocus();
    if (dx && here.matches('input[type="range"]')) return void slide(here, dx);
    const to = towards(rectOf(here), dx, dy, here);
    if (to) goTo(to);
    else if (dy && scope() === document.body) window.scrollBy(0, dy * 200);
  }

  function changed(el) {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function slide(el, by) {
    const before = el.value;
    const range = (Number(el.max) || 100) - (Number(el.min) || 0);
    const least = Number(el.step) || 1;
    el.value = String(Number(el.value) + by * Math.max(least, Math.round(range / 20 / least) * least));
    if (el.value !== before) changed(el);
  }
  /** A list drops down in a window of the browser's own, which no page can drive, so A takes the next one in it. */
  function nextOption(el) {
    const open = [...el.options].filter((o) => !o.disabled);
    if (!open.length) return;
    el.value = open[(open.findIndex((o) => o.selected) + 1) % open.length].value;
    changed(el);
  }
  function pressFocused() {
    const el = focused();
    if (!el) return void refocus();
    const { x, y } = (lastRect = rectOf(el));
    const front = scope();
    if (el.dataset.padKeys != null) return void (gripped = el);
    // Where a click picks a thing and a double click opens it, the second A opens it, however long it takes.
    const twice = pressedAt && pressedAt.front === front && Math.hypot(x - pressedAt.x, y - pressedAt.y) < 30;
    pressedAt = twice ? null : { x, y, front };
    if (el.tagName === 'SELECT') nextOption(el);
    else if (!el.matches('input[type="range"]')) el.click();
    if (!twice || !front.isConnected || scope() !== front) return;
    const there = el.isConnected ? el : nearest(lastRect);
    if (there) there.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
  }

  function menus(dt, fresh) {
    const within = scope();
    if (within !== lastScope) {
      lastScope = within;
      lastRect = null;
      modeAt = clock;
    }
    // A page that was drawn again has lost the focus: carry on from the same place.
    if (active && !focused() && (lastRect || within !== document.body)) refocus();
    // One direction for both: whichever is pushed.
    const [way] = walk.step(oneWay(now.cx || now.x, now.cy || now.y, walk.way), dt);
    if (gripped) {
      if (gripped !== focused() || fresh('a') || fresh('b')) gripped = null;
      else {
        if (way) tap(ARROWS[way]);
        for (const pair of gripped.dataset.padKeys.split(' ').filter(Boolean)) {
          const [name, code] = pair.split(':');
          if (fresh(name)) tap(code);
        }
      }
      return;
    }
    const early = clock - modeAt < SETTLE;
    if (way) jump(...STEP[way]);
    if (now.ry) scroll(now.ry, dt);
    if (early) {
      for (const name of ['a', 'start']) if (fresh(name)) stale.add(INDEX[name]);
      return;
    }
    if (fresh('a')) pressFocused();
    else if (fresh('start')) {
      const main = within !== document.body && choices().find((el) => el.matches('.btn--primary'));
      if (main) main.click();
      else pressFocused();
    } else if (fresh('b')) goBack(within);
  }
  /** Escape, or where a panel does not listen to that, its Back button. */
  function goBack(panel) {
    const all = choices();
    tap('Escape');
    if (panel === document.body || scope() !== panel || !all.length || !all.every((el) => el.isConnected && el.getClientRects().length)) return;
    const back = all.find((el) => /^(←\s*)?(back|close|cancel)$/i.test(el.textContent.trim()));
    if (back) back.click();
  }

  function scroll(y, dt) {
    if (!y) return;
    const from = mode === 'game' ? document.elementFromPoint(pointer.x, pointer.y) : focused() || scope();
    let el = from;
    while (el && el !== document.body && !(SCROLLS.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1)) el = el.parentElement;
    const by = y * 1300 * dt;
    if (el && el !== document.body) el.scrollTop += by;
    else {
      const inner = scope() !== document.body && [scope(), ...scope().querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 1 && SCROLLS.test(getComputedStyle(x).overflowY));
      if (inner) inner.scrollTop += by;
      else window.scrollBy(0, by);
    }
  }

  // ================================================================ the ring and the pointer
  const ring = h('div', { class: 'pad-ring', 'aria-hidden': 'true', hidden: true });
  function drawRing(on) {
    const el = on ? focused() : null;
    ring.hidden = !el;
    if (!el) return;
    ring.classList.toggle('is-gripping', el === gripped);
    if (!ring.isConnected) document.body.append(ring);
    const r = el.getBoundingClientRect();
    ring.style.transform = `translate(${r.left}px, ${r.top}px)`;
    ring.style.width = `${r.width}px`;
    ring.style.height = `${r.height}px`;
    ring.style.borderRadius = getComputedStyle(el).borderRadius;
    lastRect = rectOf(el);
  }

  const arrow = h('div', { class: 'pad-pointer', 'aria-hidden': 'true', hidden: true });
  arrow.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 2l17 9.5-7.6 1.9L9 21z" fill="#fff" stroke="#111" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  // on: the button it was put on by the d-pad. over, down: what is under it, and what was pressed. button: which is held, or -1
  let mouseId = /Firefox/.test(navigator.userAgent) ? 0 : 1; // the browser's own mouse: a game may only capture a pointer that exists
  const pointer = { x: 0, y: 0, set: false, on: null, over: null, down: null, button: -1, by: '' };
  function drawPointer(on) {
    arrow.hidden = !on;
    if (!on) {
      if (pointer.over) hover(null);
      return;
    }
    if (!arrow.isConnected) document.body.append(arrow);
    if (!pointer.set) {
      pointer.set = true;
      moveTo(innerWidth / 2, innerHeight / 2);
    }
    [pointer.x, pointer.y] = [clamp(pointer.x, 0, innerWidth - 1), clamp(pointer.y, 0, innerHeight - 1)];
    arrow.style.transform = `translate(${pointer.x}px, ${pointer.y}px)`;
    // What is under it changes without it moving, as panels come and go.
    const under = document.elementFromPoint(pointer.x, pointer.y);
    if (under !== pointer.over && !pointer.down) hover(under);
  }
  /** Slow near the middle of the stick, for small things, and across the window in about a second at the edge. */
  function glide(dt) {
    const far = Math.hypot(now.x, now.y);
    if (!far) return;
    const speed = (90 + 1.05 * Math.max(innerWidth, innerHeight) * far * far) * dt;
    pointer.on = null;
    moveTo(pointer.x + now.x * speed, pointer.y + now.y * speed);
  }

  const MOUSE = { move: 'mousemove', down: 'mousedown', up: 'mouseup', over: 'mouseover', out: 'mouseout', enter: 'mouseenter', leave: 'mouseleave' };
  function mouse(el, what, { button = -1, dx = 0, dy = 0, related = null } = {}) {
    if (!el) return;
    const quiet = what === 'enter' || what === 'leave';
    const same = {
      bubbles: !quiet, cancelable: !quiet, composed: true, view: window, clientX: pointer.x, clientY: pointer.y, screenX: pointer.x, screenY: pointer.y,
      movementX: dx, movementY: dy, relatedTarget: related, buttons: pointer.button === 2 ? 2 : pointer.button === 0 ? 1 : 0,
    };
    el.dispatchEvent(new PointerEvent(`pointer${what}`, { ...same, button, pointerId: mouseId, pointerType: 'mouse', isPrimary: true }));
    el.dispatchEvent(new MouseEvent(MOUSE[what], { ...same, button: Math.max(0, button), detail: what === 'down' || what === 'up' ? 1 : 0 }));
  }
  const chain = (el) => {
    const list = [];
    for (let up = el; up; up = up.parentElement) list.push(up);
    return list;
  };
  function hover(el) {
    const old = pointer.over && pointer.over.isConnected ? pointer.over : null;
    if (old === el) return;
    const [left, entered] = [chain(old), chain(el)];
    if (old) {
      mouse(old, 'out', { related: el });
      for (const x of left) if (!entered.includes(x)) mouse(x, 'leave', { related: el });
    }
    pointer.over = el;
    if (el) {
      mouse(el, 'over', { related: old });
      for (const x of entered.reverse()) if (!left.includes(x)) mouse(x, 'enter', { related: old });
    }
  }
  function moveTo(x, y) {
    const [dx, dy] = [clamp(x, 0, innerWidth - 1) - pointer.x, clamp(y, 0, innerHeight - 1) - pointer.y];
    pointer.x += dx;
    pointer.y += dy;
    if (!pointer.down) hover(document.elementFromPoint(pointer.x, pointer.y));
    // While something is held it gets every move, as a finger's would.
    mouse(pointer.down || pointer.over, 'move', { dx, dy });
    if (pointer.down && pointer.down.matches('input[type="range"]')) drag(pointer.down);
  }
  function drag(el) {
    const r = el.getBoundingClientRect();
    const [lo, hi] = [Number(el.min) || 0, Number(el.max) || 100];
    const before = el.value;
    el.value = String(lo + clamp((pointer.x - r.left) / r.width, 0, 1) * (hi - lo));
    if (el.value !== before) changed(el);
  }
  function press(button) {
    const el = document.elementFromPoint(pointer.x, pointer.y);
    if (!el) return;
    if (el !== pointer.over) hover(el);
    pointer.down = el;
    pointer.button = button;
    mouse(el, 'down', { button });
    if (!pointer.down) return; // that opened a panel
    const takes = el.closest(CAN);
    if (takes && takes !== document.activeElement && !takes.matches('.player__stage')) takes.focus({ preventScroll: true });
    if (button === 2) el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, view: window, clientX: pointer.x, clientY: pointer.y, button: 2 }));
    else if (el.matches('input[type="range"]')) drag(el);
  }
  function lift() {
    const { down: el, button } = pointer;
    pointer.down = null;
    pointer.button = -1;
    if (!el) return;
    mouse(el, 'up', { button });
    if (button !== 0 || !el.isConnected) return;
    const under = document.elementFromPoint(pointer.x, pointer.y);
    const both = under && chain(under).find((x) => x.contains(el));
    if (!both) return;
    const list = both.closest('select');
    if (list) nextOption(list);
    else both.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, clientX: pointer.x, clientY: pointer.y, detail: 1 }));
  }
  /** Turn the wheel over what is under the pointer, down for far > 0: one notch at once, then up to nine a second. */
  function wheel(far, dt, what) {
    if (Math.abs(far) < 0.12) {
      wheelWait[what] = 0;
      return;
    }
    wheelWait[what] = (wheelWait[what] || 0) - dt;
    if (wheelWait[what] > 0) return;
    wheelWait[what] = 0.11 / Math.abs(far);
    const el = document.elementFromPoint(pointer.x, pointer.y);
    if (!el) return;
    const deltaY = Math.sign(far) * 100;
    if (el.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true, composed: true, view: window, clientX: pointer.x, clientY: pointer.y }))) scroll(Math.sign(far), 0.06);
  }

  // ================================================================ notes, and learning a controller
  let noteOff = 0;
  const noteBox = h('div', { class: 'pad-note', role: 'status', hidden: true });
  function note(text) {
    if (!noteBox.isConnected) document.body.append(noteBox);
    noteBox.textContent = text;
    noteBox.hidden = false;
    clearTimeout(noteOff);
    noteOff = setTimeout(() => (noteBox.hidden = true), 4200);
  }
  /** "Xbox 360 Controller (XInput STANDARD GAMEPAD)" → "Xbox 360 Controller" */
  const nameOf = (pad) => String(pad.id || '').replace(/\s*\(.*$/, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim() || 'Controller';

  const LESSON = [
    ['a', 'the lowest of the four round buttons (A or ✕)'], ['b', 'the right one of the four (B or ○)'], ['x', 'the left one of the four (X or □)'], ['y', 'the top one of the four (Y or △)'],
    ['lb', 'the upper left shoulder button'], ['rb', 'the upper right shoulder button'], ['lt', 'the lower left trigger, all the way'], ['rt', 'the lower right trigger, all the way'],
    ['back', 'the small button left of the middle (Back, View, Share)'], ['start', 'the small button right of the middle (Start, Menu, Options)'],
    ['up', 'up on the d-pad'], ['down', 'down on the d-pad'], ['left', 'left on the d-pad'], ['right', 'right on the d-pad'],
    ['su', 'the left stick up'], ['sd', 'the left stick down'], ['sl', 'the left stick to the left'], ['sr', 'the left stick to the right'],
    ['ru', 'the right stick up'], ['rd', 'the right stick down'], ['rl', 'the right stick to the left'], ['rr', 'the right stick to the right'],
  ];
  const refused = new Set(); // "Not now" lasts until the page is closed
  let lessonOpen = null;
  /** Ask for every button in turn, for a controller the browser has no layout for. */
  function teach(pad) {
    if (refused.has(pad.id) || lessonOpen) return;
    letGo();
    const known = {};
    const rest = [...pad.axes];
    let at = 0;
    let waiting = true; // for everything to be let go
    let still = 0; // since when the axes have not moved
    let seen = '';
    const ask = h('strong');
    const count = h('span');
    const close = () => {
      lessonOpen = null;
      box.remove();
    };
    const onward = () => {
      at += 1;
      waiting = true;
      if (at < LESSON.length) return show();
      learnt.set(pad.id, known);
      try {
        localStorage.setItem(keyOf(pad.id), JSON.stringify(known));
      } catch {
        // storage unavailable: it lasts until the page is closed
      }
      close();
      return note('Thanks, that is all of them');
    };
    const show = () => {
      const [id, what] = LESSON[at];
      ask.textContent = `${/^[sr][udlr]$/.test(id) ? 'Push' : 'Press'} ${what}`;
      count.textContent = `${at + 1} of ${LESSON.length}`;
    };
    const box = h(
      'div', { class: 'pad-lesson', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Set up the controller' },
      h('div', { class: 'pad-lesson__panel' }, h('h2', {}, 'Which button is which?'), h('p', {}, `The browser does not know the layout of this controller (${nameOf(pad)}). This is asked once.`), ask, count,
        h('div', { class: 'pad-lesson__buttons' },
          h('button', { class: 'btn btn--secondary', type: 'button', onclick: onward }, 'It has none, skip'),
          h('button', { class: 'btn btn--secondary', type: 'button', onclick: () => (refused.add(pad.id), close()) }, 'Not now'))),
    );
    const taken = (found) => Object.values(known).some((k) => k.b === found.b && k.v === found.v && k.s === found.s && k.at === found.at);
    const heard = (p) => {
      const b = p.buttons.findIndex((x) => x.pressed || x.value > 0.6);
      if (b >= 0) return { b };
      const v = p.axes.findIndex((x, i) => Math.abs(x - (rest[i] || 0)) > 0.6);
      if (v < 0) return null;
      // A hat gives a place on the axis for each way, and rests outside -1 to 1.
      if (Math.abs(rest[v] || 0) > 1.05) return { v, at: p.axes[v] };
      return { v, s: Math.sign(p.axes[v] - (rest[v] || 0)), ...(Math.abs(rest[v] || 0) > 0.6 && { rest: Math.sign(rest[v]) }) };
    };
    show();
    document.body.append(box);
    lessonOpen = {
      step(pads) {
        const p = pads.find((q) => q.id === pad.id);
        if (!p) return close();
        // Some triggers say 0 until they are first used, and rest at -1 from then on: that is their new place of rest.
        const axes = p.axes.map((x) => x.toFixed(2)).join();
        if (axes !== seen) [seen, still] = [axes, performance.now()];
        if (waiting && performance.now() - still > 1500 && !p.buttons.some((b) => b.pressed)) {
          p.axes.forEach((x, i) => (rest[i] = x));
          // Then half of its way was missing when it was pressed.
          for (const k of [known.lt, known.rt]) if (k && k.v != null && k.at == null && rest[k.v] * k.s < -0.6) k.rest = Math.sign(rest[k.v]);
        }
        const found = heard(p);
        if (waiting) {
          if (!found) waiting = false;
          return undefined;
        }
        if (!found || taken(found)) return undefined;
        known[LESSON[at][0]] = found;
        return onward();
      },
    };
  }

  // ================================================================ what the rest of the app uses
  const greeted = new Set();
  window.addEventListener('gamepadconnected', (event) => {
    const pad = event.gamepad;
    if (pad && !greeted.has(pad.index) && (pad.mapping === 'standard' || lesson(pad.id))) {
      greeted.add(pad.index);
      note(`${nameOf(pad)} connected: A picks, B goes back`);
    }
    wake();
  });
  window.addEventListener('gamepaddisconnected', (event) => event.gamepad && greeted.delete(event.gamepad.index));
  // The keys or the mouse are used again. Our own events are not trusted ones. A move of a pixel or two is a knock against
  // the desk, and a browser sends one of no distance when the page changes under the mouse.
  const real = (event) => event.isTrusted && active && setActive(false);
  window.addEventListener('keydown', real, true);
  window.addEventListener('pointerdown', real, true);
  window.addEventListener('pointermove', (event) => event.isTrusted && event.pointerType === 'mouse' && (mouseId = event.pointerId), true);
  window.addEventListener('mousemove', (event) => Math.hypot(event.movementX, event.movementY) > 3 && real(event), true);
  window.addEventListener('blur', letGo);
  wake();

  /** kit.pad: what the controller does in this game, until the signal is aborted. */
  function use(signal, map = {}) {
    const user = { map };
    const mine = () => using() === user && mode !== 'menu';
    // Where the d-pad has a job of its own it is not another stick.
    const merged = () => !(typeof map === 'function' ? map() || {} : map).dpad;
    if (signal.aborted) return handle(() => NOTHING, () => false, merged);
    users.push(user);
    signal.addEventListener('abort', () => {
      users = users.filter((u) => u !== user);
      if (!users.length) pointer.set = false;
    });
    // One that lies on the desk with a worn stick must not steer for somebody at the keys.
    return handle(() => (active && mine() ? now : NOTHING), mine, merged);
  }
  function handle(read, mine, merged) {
    const look = (get) => ({
      get x() { return get().x || (get().cx && merged() ? get().cx : 0); },
      get y() { return get().y || (get().cy && merged() ? get().cy : 0); },
      get rx() { return get().rx; },
      get ry() { return get().ry; },
      get lt() { return get().lt; },
      get rt() { return get().rt; },
      down: (name) => get().held[INDEX[name]] && !stale.has(INDEX[name]),
    });
    const api = look(read);
    Object.defineProperties(api, { on: { get: () => active && mine() }, seats: { get: () => seats.length } });
    api.seat = (i) => look(() => (mine() && seats[i]) || NOTHING);
    return api;
  }

  /** For the games that read a controller themselves: the first one, in the browser's standard layout, or undefined. */
  function firstPad() {
    for (const pad of connected()) {
      const p = standard(pad);
      if (p) return p;
    }
    return undefined;
  }

  WG.pad = {
    use,
    first: firstPad,
    /** For a game that has not called kit.pad: a pointer. */
    fallback(signal) {
      if (!users.length) use(signal, { stick: 'pointer', x: 'right', right: 'wheel' });
    },
    get active() {
      return active;
    },
  };
  // For the tests: which of the modes at the top it is in, and one step of the ring without waiting for a frame.
  if (/[?&]debug\b/.test(location.search)) window.__pad = { jump, scope, get mode() { return mode; }, pointer };
})(window.WorkGames);
