// The page round the five looks: which one is shown, what he is doing, and turning him with the mouse or a finger.
(() => {
  const LOOKS = window.DwarfLooks, $ = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = matchMedia('(max-width: 759px)');
  const NOTES = {
    marker: {
      about: 'The front view of DW7 you sent, as close as a model gets. Flat marker colours, grey pen in the shadows, slivers of paper where the pen missed, and a wobbly brush line round every piece. The face is one blue, as in the drawing.',
      good: 'Closest to what you sent, and it holds up from any side. New dwarves are cheap: a shape and a few flat colours, no textures.',
      bad: 'Lines crowd together when he is small, so the console and straps need simplifying for a camera that is far away. Apex Circuit and Fast Lane already have ink lines; without the paper white it starts to look like them.',
    },
    magenta: {
      about: 'The cave drawing of DWVII: cab helmet, breastplate like a bow, axe-gun on two hoses, pick on his back. Shadows change hue before they change brightness: yellow to orange to violet, with white pen dashes on the edges.',
      good: 'The strongest mood of the five, and it gives you a world as well as a character. You could pick it out from one screenshot.',
      bad: 'The background is as loud as he is. Every cave needs its own colour plan, or enemies and pickups disappear into it. An hour of full magenta is tiring.',
    },
    vacuum: {
      about: 'DW7 as if somebody had to build the suit and trust it. Chipped enamel, dusty cloth, a scuffed visor, one hard sun, and two small lamps on a real face behind the glass.',
      good: 'Weight and closeness. Best for a slow game with the camera near his shoulder, where the face and the wear can be seen.',
      bad: 'The most work by far: every rock, door and enemy has to reach this level, or he looks pasted in. It also loses what is odd about the drawings. It is the least original of the five.',
    },
    blister: {
      about: 'DW7 as a plastic toy from 1983. Glossy mouldings with a seam down the side, thick edges, stickers for the lettering, and the card he was sold on.',
      good: 'The clearest at game size: clean colours, no lines, no grime. Swapping helmets, tools and colours comes naturally, so it suits crews and unlocks.',
      bad: 'Nothing feels dangerous when everyone is a toy. Shiny plastic figures are also common, so the levels would have to carry the idea.',
    },
    forge: {
      about: 'Not from the drawings. The same suit if dwarves had built it before plastics: flat-cut iron, bronze edges, a furnace where the console was, a boiler for a backpack and a beard of iron leaves.',
      good: 'The most dwarf of the five, and it has the fewest triangles. Heat and pressure could drive the rules, not only the look.',
      bad: 'It hides the face, which is half the charm of the drawings. Dark iron on a dark floor turns to mud at game size, so he would need a lighter place or a lot less bronze.',
    },
  };
  const state = { look: 'all', view: 'look', move: 'stand', pitch: 0.06 };
  const page = document.getElementById('page');

  // ------------------------------------------------------------------ the page
  const group = (label, key, list) => {
    const s = $('div', { className: 'set', role: 'group', ariaLabel: label });
    list.forEach(([id, name]) => s.append($('button', { type: 'button', textContent: name, onclick: () => set({ [key]: id }) })));
    s.sync = () => [...s.children].forEach((b, i) => b.setAttribute('aria-pressed', String(list[i][0] === state[key])));
    return s;
  };
  const views = group('What to show', 'view', [['look', 'Look'], ['grey', 'Grey'], ['mesh', 'Mesh']]);
  const moves = group('What he does', 'move', [['stand', 'Stand'], ['walk', 'Walk'], ['work', 'Swing']]);
  const tabs = $('nav', { className: 'tabs', ariaLabel: 'Looks' });
  const all = [['all', 'All five'], ...LOOKS.map((l) => [l.id, l.name])];
  all.forEach(([id, name]) => tabs.append($('button', { type: 'button', textContent: name, onclick: () => set({ look: id }) })));
  const canvas = $('canvas', { ariaLabel: 'The dwarf, drawn live. Drag sideways or use the arrow keys to turn him.', tabIndex: 0 });
  canvas.setAttribute('role', 'img');
  const waits = Object.fromEntries(LOOKS.map((l) => [l.id, $('div', { className: 'wait' })]));
  const small = $('div', { className: 'small' }, $('div'), $('span', { textContent: 'At game size' }));
  const stage = $('div', { className: 'stage' }, canvas, small, ...Object.values(waits));
  const names = $('div', { className: 'names' }, ...LOOKS.map((l) => $('button', { type: 'button', onclick: () => set({ look: l.id }) }, $('b', { textContent: l.name }), $('span', { textContent: l.line }))));
  const notes = $('section', { className: 'notes' });
  const pick = $('div', { className: 'pick' }, $('p', {}, $('strong', { textContent: 'Best bet: Marker for the dwarf, Magenta deep for the caves. ' }), 'Both come from the drawings you sent and share the same drawing code. A flat white dwarf stands out in a loud cave, and the cave keeps him from looking like the ink games already on the menu.'));
  page.append($('header', { className: 'top' }, $('h1', { textContent: 'Space dwarves: five looks' }), views, moves), tabs, $('div', { className: 'body' }, stage, notes), names, pick);

  function tell(l) {
    const n = NOTES[l.id], m = window.DWARVES?.[l.id];
    const facts = m ? [['Triangles', m.tris.toLocaleString('en-GB')], ['Separate pieces', m.parts.length], ['File', (m.data.length / 1048576).toFixed(1) + ' MB'], ['Bones', m.bones.length]] : [];
    notes.replaceChildren($('h2', { textContent: l.name }), $('p', { textContent: n.about }), $('h3', { textContent: 'For it' }), $('p', { textContent: n.good }), $('h3', { textContent: 'Against it' }), $('p', { textContent: n.bad }),
      $('dl', {}, ...facts.flatMap(([a, b]) => [$('dt', { textContent: a }), $('dd', { textContent: String(b) })])));
  }

  // ------------------------------------------------------------------ the drawing
  let S = null, dirty = true, clock = 0, last = 0, at = 0, level = 0, slow = 0, count = 0;
  const LEVELS = [2, 1.5, 1, 0.75], figures = {}, turns = Object.fromEntries(LOOKS.map((l) => [l.id, l.id === 'magenta' ? -0.62 : 0.35])), touched = {}, clocks = {};
  const fail = (text) => { Object.values(waits).forEach((w) => (w.textContent = '')); const w = waits.marker; w.textContent = text; w.style.left = w.style.top = '50%'; };

  const shown = () => (state.look === 'all' ? LOOKS : LOOKS.filter((l) => l.id === state.look));
  function rects() {
    const w = stage.clientWidth, h = stage.clientHeight, list = shown();
    return list.map((l, i) => { const a = Math.round((w * i) / list.length), b = Math.round((w * (i + 1)) / list.length); return { l, x: a, w: b - a - (i < list.length - 1 ? 2 : 0), h }; });
  }

  function set(change) {
    Object.assign(state, change);
    if (narrow.matches && state.look === 'all') state.look = 'marker';
    const one = state.look !== 'all';
    page.classList.toggle('one', one);
    names.hidden = pick.hidden = one; notes.hidden = small.hidden = !one;
    tabs.firstChild.hidden = narrow.matches;
    [...tabs.children].forEach((b, i) => b.setAttribute('aria-pressed', String(all[i][0] === state.look)));
    views.sync(); moves.sync();
    if (one) tell(LOOKS.find((l) => l.id === state.look));
    if (change.look) { state.pitch = 0.06; try { history.replaceState(null, '', one ? '#' + state.look : location.pathname + location.search); } catch { /* a page from disk may refuse this */ } }
    size(); fetchAll();
  }

  function size() {
    if (!S) return;
    const k = Math.min(devicePixelRatio || 1, LEVELS[level]), w = Math.round(stage.clientWidth * k), h = Math.round(stage.clientHeight * k);
    if (canvas.width !== w || canvas.height !== h) S.renderer.setSize(w, h, false);
    S.k = w / stage.clientWidth;
    for (const w_ of Object.values(waits)) w_.hidden = true;
    rects().forEach(({ l, x, w: pw, h: ph }) => { const e = waits[l.id]; e.hidden = false; e.style.left = x + pw / 2 + 'px'; e.style.top = ph / 2 + 'px'; });
    S.renderer.setRenderTarget(null); S.renderer.setClearColor(0x17181b, 1); S.renderer.setViewport(0, 0, w, h); S.renderer.clear();
    dirty = true;
  }

  const script = (src) => new Promise((ok, no) => document.head.append($('script', { src, onload: ok, onerror: () => no(new Error(src)) })));
  let busy = Promise.resolve();
  function fetchAll() {
    if (!S) return;
    shown().forEach((l) => {
      if (figures[l.id] !== undefined) return;
      figures[l.id] = null; waits[l.id].textContent = 'Loading';
      busy = busy.then(async () => {
        await script(`dwarf-looks/models/${l.id}.js`);
        const f = await S.add(l, window.DWARVES[l.id]);
        if (state.look === l.id) tell(l);
        clocks[l.id] = 0; f.rig.pose(state.move, clock); f.hoses?.update();
        figures[l.id] = f; waits[l.id].textContent = ''; dirty = true; count = 0;
        await new Promise((r) => setTimeout(r, 30));
      }).catch((e) => { console.error(e); waits[l.id].textContent = 'Could not load'; });
    });
  }

  function paint({ l, x, w, h }, time) {
    const f = figures[l.id]; if (!f) return false;
    const dt = Math.min(0.1, Math.max(0, time - clocks[l.id])); clocks[l.id] = time;
    f.rig.pose(state.move, time, dt); f.hoses?.update();
    const k = S.k, sway = touched[l.id] || still ? 0 : Math.sin(time * 0.35) * 0.32, one = state.look !== 'all', turn = turns[l.id] + sway;
    f.uni.uRoll.value.x += Math.sin(turn) * f.rig.step; f.uni.uRoll.value.y += Math.cos(turn) * f.rig.step;
    const box = (a, b, c, d) => ({ x: Math.round(a * k), y: Math.round(b * k), w: Math.round(c * k), h: Math.round(d * k), dpr: k, time, turn, view: state.view });
    S.draw(f, { ...box(x, 0, w, h), pitch: state.pitch, near: one && !narrow.matches ? 1.08 : 1, wide: state.move === 'work' ? 1.82 : !one ? 1.5 : narrow.matches ? 2.1 : 1.82 });
    if (one) { const q = small.firstChild, r = q.getBoundingClientRect(), s = stage.getBoundingClientRect(); S.draw(f, { ...box(r.left - s.left + 2, s.bottom - r.bottom + 2, r.width - 4, r.height - 4), pitch: 0.62, near: 0.95 }); }
    return true;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0), gap = now - last; last = now;
    const moving = !still || state.move !== 'stand';
    if (moving) clock += dt;
    if (!moving && !dirty) return;
    const list = rects();
    dirty = false;
    if (level < LEVELS.length - 1 || !(slow > 60)) list.forEach((r) => paint(r, clock)); // fast enough: everybody, every frame
    else paint(list[at++ % list.length], clock);
    // a PC without a graphics chip: fewer pixels first, then one dwarf at a time
    if (list.every(({ l }) => figures[l.id]) && ++count > 4) { slow = slow ? slow * 0.8 + gap * 0.2 : gap; if (count > (slow > 150 ? 6 : 16) && slow > 42 && level < LEVELS.length - 1) { level = slow > 150 ? LEVELS.length - 1 : level + 1; count = 0; slow = 0; size(); } }
  }

  // ------------------------------------------------------------------ hands
  let held = null;
  const under = (e) => { const b = stage.getBoundingClientRect(), x = e.clientX - b.left; return rects().find((r) => x >= r.x && x < r.x + r.w + 2)?.l.id; };
  stage.addEventListener('pointerdown', (e) => { if (e.button) return; held = { id: under(e), x: e.clientX, y: e.clientY, far: 0 }; stage.setPointerCapture(e.pointerId); stage.classList.add('held'); });
  stage.addEventListener('pointermove', (e) => {
    if (!held?.id) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y; held.x = e.clientX; held.y = e.clientY; held.far += Math.abs(dx) + Math.abs(dy);
    if (held.far > 5) { if (!touched[held.id] && !still) turns[held.id] += Math.sin(clock * 0.35) * 0.32; touched[held.id] = true; turns[held.id] += dx * 0.011; if (e.pointerType === 'mouse') state.pitch = Math.min(0.75, Math.max(0.0, state.pitch + dy * 0.005)); dirty = true; }
  });
  const drop = (e) => { if (held && e.type === 'pointerup' && held.far <= 5 && state.look === 'all' && held.id) set({ look: held.id }); held = null; stage.classList.remove('held'); };
  stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
  canvas.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key]; if (!d) return; e.preventDefault(); shown().forEach((l) => { touched[l.id] = true; turns[l.id] += d; }); dirty = true; });
  addEventListener('resize', () => set({}));

  // ------------------------------------------------------------------ go
  const first = location.hash.slice(1);
  if (LOOKS.some((l) => l.id === first)) state.look = first;
  try {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to unpack the models. Use a current Edge, Chrome or Firefox.');
    S = new window.DwarfStage(canvas);
  } catch (e) { S = null; console.error(e); fail(/browser/.test(e.message) ? e.message : 'This page needs WebGL 2, and the browser has it switched off.'); }
  set({});
  if (S) requestAnimationFrame(frame);
  if (/[?&]debug\b/.test(location.search)) window.__dwarves = { state, set, figures, turns, get level() { return level; }, get slow() { return slow; } };
})();
