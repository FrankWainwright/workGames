// The page round the kit: the camp, one thing at a time, and a card for every piece.
(() => {
  const $ = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const THREE = window.THREE, KIT = window.DWARF_KIT, CAMP = window.DwarfCamp, D = Math.PI / 180, V = (...a) => new THREE.Vector3(...a);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GROUPS = [
    ['tools', 'Tools', 'What goes into a hand, or gets left on the floor and tripped over.'],
    ['hall', 'The hall', 'The dwarf half: beer, gold, fire and old stone.'],
    ['machines', 'Machines', 'The space half. Each one borrows from the suit: the red visor, the horns, the two lamps, the ribbed boots.'],
    ['cave', 'The cave', 'What was there before, and what holds the roof up.'],
  ];
  const ALL = GROUPS.flatMap(([g]) => KIT[g].filter((m) => !m.scene)), BY = Object.fromEntries(GROUPS.flatMap(([g]) => KIT[g]).map((m) => [m.id, m]));
  const state = { id: null, view: 'look', dwarf: false, open: 0 }, page = document.getElementById('page');

  // ------------------------------------------------------------------ the page
  const views = $('div', { className: 'set', role: 'group', ariaLabel: 'What to show' }, ...[['look', 'Look'], ['grey', 'Grey'], ['mesh', 'Mesh']].map(([id, name]) => { const b = $('button', { type: 'button', textContent: name, onclick: () => { state.view = id; sync(); } }); b.dataset.id = id; return b; }));
  const canvas = $('canvas', { tabIndex: 0 }), wait = $('div', { className: 'wait', textContent: 'Unpacking the camp' }), tag = $('div', { className: 'tag', hidden: true });
  canvas.setAttribute('role', 'img');
  const stage = $('div', { className: 'stage' }, canvas, wait, tag), facts = $('section', { className: 'facts', hidden: true }), show = $('div', { className: 'show' }, stage, facts);
  const tris = ALL.reduce((a, m) => a + m.tris, 0), bytes = ALL.reduce((a, m) => a + m.data.length, 0), num = (n) => n.toLocaleString('en-GB');
  page.append($('header', { className: 'top' }, $('h1', { textContent: 'Space dwarves: the kit' }), $('p', { className: 'sum', textContent: `${ALL.length} pieces, ${num(tris)} triangles, ${(bytes / 1048576).toFixed(1)} MB` }), views), show);
  const cards = new Map();
  for (const [g, name, line] of GROUPS) {
    const grid = $('div', { className: 'cards' });
    for (const m of KIT[g]) { if (m.scene) continue; const c = $('canvas', { width: 4, height: 4 }), b = $('button', { type: 'button', onclick: () => pick(m.id, true) }, c, $('span', { textContent: m.title })); c.setAttribute('aria-hidden', 'true'); cards.set(m.id, { b, c }); grid.append(b); }
    page.append($('section', { className: 'group' }, $('h2', { textContent: name }), $('p', { textContent: line }), grid));
  }
  page.append($('div', { className: 'foot' }));

  const opens = (m) => Object.values(m.move).some((j) => j.kind === 'open' || j.kind === 'roll');
  const word = { lift: ['Send it up', 'Bring it down'], door: ['Roll it open', 'Roll it shut'] };
  function tell(m) {
    const size = m.box[0].map((v, i) => (m.box[1][i] - v).toFixed(2)), moving = Object.keys(m.move).length, b = [];
    if (opens(m)) b.push($('button', { type: 'button', textContent: (word[m.id] || ['Open it', 'Close it'])[state.open > 0.5 ? 1 : 0], onclick: () => { state.open = state.open > 0.5 ? 0 : 1; tell(m); dirty = true; } }));
    const size_ = $('button', { type: 'button', textContent: 'Dwarf for size', onclick: () => { state.dwarf = !state.dwarf; tell(m); alone(); } }); size_.setAttribute('aria-pressed', String(state.dwarf)); b.push(size_);
    b.push($('button', { type: 'button', className: 'home', textContent: 'Back to the camp', onclick: () => pick(null) }));
    const rows = [['Size', `${size[0]} × ${size[2]} m, ${size[1]} m high`], ['Triangles', num(m.tris)], ['File', `${Math.max(1, Math.round(m.data.length / 1024))} KB`], ['Moving parts', moving ? String(moving) : 'None'], ...(m.lamps ? [['Lights', String(m.lamps.length)]] : [])];
    facts.replaceChildren($('h2', { textContent: m.title }), $('p', { textContent: m.about }), $('div', { className: 'do' }, ...b), $('dl', {}, ...rows.flatMap(([a, c]) => [$('dt', { textContent: a }), $('dd', { textContent: c })])));
  }
  function sync() {
    [...views.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === state.view)));
    for (const [id, { b }] of cards) b.setAttribute('aria-current', String(id === state.id));
    canvas.setAttribute('aria-label', state.id ? `${BY[state.id].title}, drawn live. Drag or use the arrow keys to turn it.` : 'The camp, drawn live. Drag or use the arrow keys to look round it. Every piece in it has a card below.');
    dirty = true;
  }

  // ------------------------------------------------------------------ the drawing
  let W = null, dirty = true, clock = 0, last = 0, level = 0, slow = 0, count = 0, frozen = false, camp = null, solo = null, soloOf = '', job = 0;
  const LEVELS = [2, 1.5, 1, 0.75], look = { yaw: 0, pitch: 0, touched: false }, spin = { turn: 0, pitch: 0.28, touched: false };

  async function pitch() { // puts up the camp
    const s = W.scene({ back: 'camp', radius: 9.6, haze: 0.4, middle: V(0, 0.5, -1) });
    for (const [id, x, z, t, o = {}] of CAMP.things) { const q = await W.thing(s, BY[id], { ...o, at: [x, o.y || 0, z], turn: t * D }); q.open = o.open || 0; }
    for (const c of CAMP.crew) await W.dwarf(s, window.DWARVES.marker_light, { ...c, at: [c.at[0], 0, c.at[1]], turn: c.turn * D });
    camp = s; wait.textContent = ''; dirty = true;
  }

  /** One thing on its own, or with the dwarf next to it. */
  async function stand(m, dwarf) {
    const [a, z] = m.box, size = a.map((v, k) => z[k] - v), air = m.hang || m.stand === 'aim', lift = !dwarf ? 0 : m.hang ? Math.max(2.4, size[1] + 0.3) : m.stand === 'aim' ? 0.85 : 0;
    const flat = Math.hypot(size[0], size[2]) / 2, s = W.scene({ floor: air && !dwarf ? null : 0 }), t = await W.thing(s, m, { at: [0, lift, 0], stroke: 1.7 });
    let lo = a[1] + lift, hi = z[1] + lift, wide = flat, cx = 0;
    if (dwarf) { const x = -(Math.min(flat, size[0] / 2 + 0.25) + 0.75); await W.dwarf(s, window.DWARVES.marker_light, { at: [x, 0, 0.1], turn: 0.3 }); lo = 0; hi = Math.max(hi, 1.5); wide = (flat - x + 0.6) / 2; cx = (flat + x - 0.6) / 2; }
    const off = V((a[0] + z[0]) / 2, 0, (a[2] + z[2]) / 2); t.off = off; s.thing = t; s.mid = V(cx, (lo + hi) / 2, 0);
    s.radius = Math.max(0.1, Math.hypot(wide, (hi - lo) / 2)); s.wide = wide; s.high = (hi - lo) / 2; s.more = m.id === 'door' ? 1.3 : opens(m) && !m.move.cage ? 1.14 : 1; return s;
  }
  function set(s, turn) { const t = s.thing, y = t.root.position.y; t.root.rotation.y = turn; t.root.position.copy(t.off.clone().applyAxisAngle(window.DwarfWorld.UP, turn).negate()); t.root.position.y = y; }
  function from(s, turn, pitch, aspect) { set(s, turn); const half = 13 * D, d = (Math.max(s.radius / Math.sin(half), s.wide / Math.tan(half) / aspect + s.wide * 0.6) * 0.92) * s.more + 0.02; return { eye: V(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(d).add(s.mid), aim: s.mid, fov: 26 }; }

  async function alone() {
    const id = state.id, key = id + state.dwarf, mine = ++job; if (!W || !id) return;
    const s = await stand(BY[id], state.dwarf); if (mine !== job) return;
    if (solo) solo.things.slice().forEach((t) => W.remove(solo, t));
    s.thing.open = state.open; solo = s; soloOf = key; dirty = true;
  }

  function pick(id, scroll) {
    if (id !== state.id) { state.id = id; const h = CAMP.show[id] || {}; state.open = h.open || 0; spin.turn = (h.turn ?? 30) * D; spin.pitch = 0.28; spin.touched = false; soloOf = ''; }
    show.classList.toggle('one', !!id); facts.hidden = !id; tag.hidden = true; if (id) tell(BY[id]);
    try { history.replaceState(null, '', id ? '#' + id : location.pathname + location.search); } catch { /* a page from disk may refuse this */ }
    size(); sync(); alone();
    if (scroll) stage.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }

  function size(k0) {
    if (!W) return;
    const k = Math.min(devicePixelRatio || 1, k0 || LEVELS[level]), w = Math.max(2, Math.round(stage.clientWidth * k)), h = Math.max(2, Math.round(stage.clientHeight * k));
    if (canvas.width !== w || canvas.height !== h) W.renderer.setSize(w, h, false);
    W.k = k; dirty = true;
  }

  function view() { // where the camera of the camp is
    const C = CAMP.camera, aim = V(...C.aim), e = V(...C.from).sub(aim), sway = look.touched || still || frozen ? 0 : Math.sin(clock * 0.16) * 9, tall = stage.clientWidth / stage.clientHeight, hold = (v, [a, b]) => Math.min(b, Math.max(a, v));
    look.yaw = hold(look.yaw, C.yaw); look.pitch = hold(look.pitch, C.pitch);
    const yaw = Math.atan2(e.x, e.z) + (look.yaw + sway) * D, pit = Math.asin(e.y / e.length()) + look.pitch * D, d = e.length();
    if (tall < 1.35) aim.x += 0.1 + (look.yaw + sway) * 0.09; // a narrow window sees a part of it; turning walks along
    return { eye: V(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)).multiplyScalar(d).add(aim), aim, fov: C.fov };
  }
  function draw() {
    const w = canvas.width, h = canvas.height, o = { w, h, time: clock, view: state.view, dpr: W.k };
    if (!state.id) { if (camp) W.draw(camp, { ...o, ...view(), pen: 0.5, bloom: 0.45 }); return !!camp; }
    if (!solo || soloOf !== state.id + state.dwarf) return false;
    const sway = spin.touched || still || frozen ? 0 : Math.sin(clock * 0.4) * 0.35;
    W.draw(solo, { ...o, ...from(solo, spin.turn + sway, spin.pitch, w / h), pen: state.dwarf ? Math.max(0.36, Math.min(0.8, 1.35 / solo.radius)) : 0.8 }); return true;
  }

  // the cards are drawn once each, a few milliseconds at a time, when they come into sight
  const todo = []; let eye = null;
  async function card(id) {
    const { c } = cards.get(id), m = BY[id], px = Math.round(Math.min(2, devicePixelRatio || 1) * 200), h = CAMP.show[id] || {}, s = await stand(m, false);
    c.width = c.height = px; s.thing.open = h.open || 0; s.more *= 0.96 * (h.near || 1); W.snap(s, c, { time: 1.2, ...from(s, (h.turn ?? 30) * D, 0.28, 1), pen: 1.05, dpr: px / 200 }); s.things.slice().forEach((t) => W.remove(s, t));
  }

  let busy = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const gap = now - last, dt = Math.min(0.1, gap / 1000 || 0); last = now; if (!W || document.hidden) return;
    const t = state.id && solo?.thing, opening = t && Math.abs(t.open - state.open) > 0.001;
    if (opening) { t.open = frozen || still ? state.open : t.open + Math.sign(state.open - t.open) * Math.min(Math.abs(state.open - t.open), dt * 1.1); dirty = true; }
    const seen = stage.getBoundingClientRect(), on = seen.bottom > 0 && seen.top < innerHeight, live = !still && !frozen;
    if (live) clock += dt;
    if (on && (live || dirty)) {
      if (frozen && !held && canvas.width < Math.round(stage.clientWidth * Math.min(devicePixelRatio || 1, 1))) size(1);
      if (draw()) {
        dirty = false;
        // a PC without a graphics chip: fewer pixels first, then a picture that only changes when somebody touches it
        if (live && !todo.length && ++count > 3) { slow = slow ? slow * 0.7 + gap * 0.3 : gap; if (count > (slow > 150 ? 5 : 20) && slow > 45) { if (slow > 400 || (level === LEVELS.length - 1 && slow > 110)) { frozen = true; level = 2; } else if (level < LEVELS.length - 1) level = slow > 150 ? LEVELS.length - 1 : level + 1; count = 0; slow = 0; size(); } }
      }
    }
    if (todo.length && camp && !busy) { busy = true; card(todo.shift()).catch((e) => console.error(e)).then(() => { busy = false; }); count = 0; }
  }

  // ------------------------------------------------------------------ hands
  let held = null; const ray = new THREE.Raycaster();
  function under(e) {
    if (state.id || !camp) return null;
    const b = stage.getBoundingClientRect(), c = view(), cam = W.cam; cam.fov = c.fov; cam.aspect = b.width / b.height; cam.position.copy(c.eye); cam.lookAt(c.aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    ray.setFromCamera({ x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 }, cam); let best = null, near = 1e9;
    for (const t of camp.things) { if (t.dwarf || t.m.scene) continue; const q = ray.ray.clone().applyMatrix4(t.root.matrixWorld.clone().invert()), hit = q.intersectBox(new THREE.Box3(V(...t.m.box[0]), V(...t.m.box[1])), V()); if (!hit) continue; const d = hit.applyMatrix4(t.root.matrixWorld).distanceTo(c.eye); if (d < near) { near = d; best = t.m; } }
    return best;
  }
  stage.addEventListener('pointerdown', (e) => { if (e.button) return; held = { x: e.clientX, y: e.clientY, far: 0 }; stage.setPointerCapture(e.pointerId); stage.classList.add('held'); });
  stage.addEventListener('pointermove', (e) => {
    if (!held) { if (e.pointerType !== 'mouse') return; const m = under(e), b = stage.getBoundingClientRect(); stage.classList.toggle('over', !!m); tag.hidden = !m; if (m) { tag.textContent = m.title; const x = e.clientX - b.left, y = e.clientY - b.top; tag.style.transform = `translate(${Math.min(x + 14, b.width - tag.offsetWidth - 6)}px, ${Math.max(6, y - 40)}px)`; } return; }
    const dx = e.clientX - held.x, dy = e.clientY - held.y; held.x = e.clientX; held.y = e.clientY; held.far += Math.abs(dx) + Math.abs(dy); if (held.far <= 5) return;
    tag.hidden = true; if (frozen && canvas.width > stage.clientWidth * 0.5) size(0.45);
    if (state.id) { if (!spin.touched && !still && !frozen) spin.turn += Math.sin(clock * 0.4) * 0.35; spin.touched = true; spin.turn += dx * 0.011; if (e.pointerType === 'mouse') spin.pitch = Math.min(1.2, Math.max(-0.1, spin.pitch + dy * 0.006)); }
    else { if (!look.touched && !still && !frozen) look.yaw += Math.sin(clock * 0.16) * 9; look.touched = true; look.yaw -= dx * 0.07; if (e.pointerType === 'mouse') look.pitch += dy * 0.06; }
    dirty = true;
  });
  const drop = (e) => { if (held && e.type === 'pointerup' && held.far <= 5) { const m = under(e); if (m) pick(m.id); } held = null; stage.classList.remove('held'); dirty = true; };
  stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop); stage.addEventListener('pointerleave', () => { tag.hidden = true; });
  canvas.addEventListener('keydown', (e) => {
    const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] || []; if (e.key === 'Escape' && state.id) { pick(null); return; } if (x === undefined) return; e.preventDefault();
    if (state.id) { spin.touched = true; spin.turn += x * 0.2; spin.pitch = Math.min(1.2, Math.max(-0.1, spin.pitch + y * 0.1)); } else { look.touched = true; look.yaw += x * 4; look.pitch += y * 2; } dirty = true;
  });
  addEventListener('resize', () => size());

  // ------------------------------------------------------------------ go
  try {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to unpack the models. Use a current Edge, Chrome or Firefox.');
    W = new window.DwarfWorld(canvas);
  } catch (e) { W = null; console.error(e); wait.textContent = /browser/.test(e.message) ? e.message : 'This page needs WebGL 2, and the browser has it switched off.'; }
  const first = location.hash.slice(1); if (cards.has(first)) pick(first); else sync();
  if (W) {
    size(); requestAnimationFrame(frame);
    pitch().catch((e) => { console.error(e); wait.textContent = 'Could not unpack the camp'; });
    eye = new IntersectionObserver((list) => { for (const x of list) if (x.isIntersecting) { eye.unobserve(x.target); todo.push(x.target.dataset.id); } }, { rootMargin: '300px' });
    for (const [id, { c }] of cards) { c.dataset.id = id; eye.observe(c); }
  }
  if (/[?&]debug\b/.test(location.search)) window.__kit = { state, pick, look, spin, todo, get level() { return level; }, get frozen() { return frozen; }, get slow() { return slow; }, get camp() { return camp; }, get world() { return W; }, draw };
})();
