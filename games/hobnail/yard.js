// Hobnail: the machine yard. One machine on a sheet of paper, a dwarf beside it for size, and a slider for every joint it has.
//
//   const yard = Hobnail.makeYard(G, leave);   yard.step(dt) each frame; yard.close() puts everything away
//
// Joints are the machine's own (models/<id>.js, `move`), and so is what it carries: the sliders stop where the joints stop, and pistons follow by themselves.
(() => {
  const wrapped = (v) => ((((v + 0.5) % 1) + 1) % 1) - 0.5; // turns, from half a turn back to half a turn on
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, max, min, hypot, PI } = Math, clamp = (v, a, b) => min(b, max(a, v));
  let last = 'burrow';
  H.makeYard = (G, leave) => {
    const { h, look, root, MACHINES, GEO } = G, THREE = window.THREE, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), stop = new AbortController(), on = { signal: stop.signal };
    const group = new THREE.Group(), kept = { sun: look.u.uL.value.clone(), deck: look.u.uDeck.value.clone(), lamps: look.lamps.map((l) => l.on), span: look.u.uSpan.value }; look.scene.add(group); group.add(look.paper()); look.setAir({ paper: 1 }); look.u.uDeck.value.set(0, 0, 0, 0); look.u.uL.value.set(-0.6, 0.52, 0.6).normalize(); look.lamps.forEach((l) => { l.on = false; });
    let id = last, M, rig, body = null, turn = 0.75, tilt = 0.16, zoom = 1, mid = V(), R = 1, run = false, t = 0, goal = {}, rows = [];
    const dwarf = { d: H.dwarfOf(DWARVES[G.prefs.suit]), b: null }; H.body(DWARVES[G.prefs.suit]).then((g) => { if (stop.signal.aborted) return; dwarf.b = look.made(g, dwarf.d, { skin: true, tall: 1.4 }); group.add(dwarf.b); stand(); });
    const pick = h('select', { class: 'hb-yard__pick', 'aria-label': 'What to look at', onchange: () => show(pick.value) }, ...G.KINDS.map(([label, ids]) => h('optgroup', { label }, ...ids.map((q) => h('option', { value: q }, window.HobnailModels[q].title)))));
    const title = h('h2'), about = h('p'), list = h('div', { class: 'hb-joints' }), button = (label, onclick, more = {}) => h('button', { class: 'btn btn--secondary', type: 'button', onclick, ...more }, label), auto = button('Move by itself', () => { run = !run; auto.setAttribute('aria-pressed', String(run)); auto.classList.toggle('btn--primary', run); });
    const panel = h('div', { class: 'hb-yard' }, pick, title, about, h('div', { class: 'hb-yard__top' }, button('Last', () => go(-1), { 'aria-label': 'Last machine' }), button('Next', () => go(1), { 'aria-label': 'Next machine' }), auto, button('Reset', () => pose('stance')), h('span', { class: 'hb-yard__extra' })), list, h('div', { class: 'hb-yard__top', style: 'margin: 12px 0 0' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: leave }, 'Back to the map')));
    const catcher = h('div', { class: 'hb-yard__catch' }); root.append(catcher, panel);
    const go = (by) => show(MACHINES[(MACHINES.indexOf(id) + by + MACHINES.length) % MACHINES.length]), say = (j, v) => (j.kind === 'load' ? `${Math.round(v * 100)}%` : j.kind === 'slide' ? `${v.toFixed(Math.abs(j.hi - j.lo) > 5 ? 0 : 2)} m` : j.kind === 'spin' ? `${Math.round(v * 360)}°` : `${Math.round(v)}°`);
    function stand() { if (!dwarf.b || !M) return; const [lo, hi] = M.box; dwarf.b.position.set(hi[0] * (M.tall > 20 ? 0.6 : 0.5) + 0.6, 0, hi[2] + 0.8 + M.tall * 0.02); }
    function show(next) {
      id = last = pick.value = next; M = window.HobnailModels[id]; if (body) group.remove(body); rig = H.rigOf(M); body = look.made(GEO[id], rig, { tall: M.tall }); group.add(body); const [lo, hi] = M.box; mid = V((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); R = hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2; if (M.floats) body.position.y = max(0, 1 - lo[1]) + M.tall * 0.1; zoom = 1; run = false; auto.classList.remove('btn--primary'); stand();
      title.textContent = M.title; about.textContent = `${M.tall >= 10 ? Math.round(M.tall).toLocaleString('en') : M.tall.toFixed(1)} m tall. ${M.about}.`.replace('..', '.');
      const J = M.bones.filter((b) => M.move[b] && /hinge|slide|spin|load/.test(M.move[b].kind)); list.replaceChildren(); rows = J.map((b) => { const j = M.move[b], lo2 = j.kind === 'spin' ? -0.5 : j.kind === 'load' ? 0 : j.lo, hi2 = j.kind === 'spin' ? 0.5 : j.kind === 'load' ? 1 : j.hi, out = h('output'), input = h('input', { type: 'range', min: lo2, max: hi2, step: (hi2 - lo2) / 200, 'aria-label': b }); input.addEventListener('input', () => { goal[b] = +input.value; rig.set(b, goal[b]); out.textContent = say(j, goal[b]); if (run) auto.click(); }); list.append(h('label', { class: 'hb-joint' }, b[0].toUpperCase() + b.slice(1), out, input)); return { b, j, lo: lo2, hi: hi2, input, out }; }); list.scrollTop = 0; auto.disabled = !rows.length; if (!rows.length) list.append(h('p', { class: 'hb-yard__none' }, 'Nothing on it moves.'));
      panel.querySelector('.hb-yard__extra').replaceChildren(...(M.parked ? [button('Set up camp', () => pose('parked'))] : [])); pose('stance', true);
    }
    /** Every joint goes to a pose; the sliders go with it. */
    function pose(which, now) { if (run) auto.click(); const P = M[which] || {}; goal = {}; for (const r of rows) goal[r.b] = clamp(P[r.b] ?? (r.j.kind === 'load' ? 1 : 0), r.lo, r.hi); if (now) for (const r of rows) { rig.set(r.b, goal[r.b]); r.input.value = goal[r.b]; } }
    catcher.addEventListener('pointerdown', (e) => { catcher.setPointerCapture(e.pointerId); let x = e.clientX, y = e.clientY; const move = (q) => { turn -= (q.clientX - x) * 0.006; tilt = clamp(tilt + (q.clientY - y) * 0.004, -0.02, 1.45); x = q.clientX; y = q.clientY; }, up = () => { catcher.removeEventListener('pointermove', move); catcher.removeEventListener('pointerup', up); catcher.removeEventListener('pointercancel', up); }; catcher.addEventListener('pointermove', move); catcher.addEventListener('pointerup', up); catcher.addEventListener('pointercancel', up); }, on);
    catcher.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom * Math.exp(-e.deltaY * 0.0012), 0.5, max(8, R / 3)); }, { passive: false, ...on });
    show(id);
    return {
      leave, panel, get id() { return id; }, get rig() { return rig; }, show, pose, get rows() { return rows; }, run() { auto.click(); },
      step(dt) {
        t += dt; rows.forEach((r, i) => { const was = rig.get(r.b) || 0; let v; if (run && r.j.kind !== 'load') v = r.j.kind === 'spin' ? (r.j.rate ? wrapped(t * clamp(r.j.rate, -0.4, 0.4)) : 0.2 * Math.sin(t * 0.12 + i)) : /* what has no speed of its own is a crane or a mast: it swings, slowly */ r.lo + (r.hi - r.lo) * (0.5 - 0.5 * cos(t * (0.35 + (i % 5) * 0.09) + i * 1.3)); else v = was + (goal[r.b] - was) * (1 - Math.exp(-dt * 5)); if (Math.abs(v - was) > 1e-5 || !r.shown) { rig.set(r.b, v); r.out.textContent = say(r.j, v); if (document.activeElement !== r.input || run) r.input.value = v; r.shown = true; } }); rig.pose();
        if (dwarf.b) dwarf.d.pose('stand', t, { dt, nod: -0.25 });
        // close up it looks at the dwarf, from afar at the machine
        const near = clamp((zoom - 1) / max(1, R / 6), 0, 1), feet = dwarf.b ? dwarf.b.position : mid, f = 32, D = (R / sin((f * PI) / 360)) * 0.86 / zoom, aim = mid.clone().add(V(0, body.position.y, 0)).lerp(V(feet.x, 0.9, feet.z), near ** 0.6), eye = aim.clone().add(V(sin(turn) * cos(tilt), sin(tilt), cos(turn) * cos(tilt)).multiplyScalar(D)); eye.y = max(eye.y, 0.35);
        const side = V(cos(turn), 0, -sin(turn)).multiplyScalar(D * 0.13); look.u.uSpan.value = R * 1.2; look.frame({ eye: eye.add(side), aim: aim.add(side), fov: f, time: t, paper: 1, reach: max(0.2, R / 40 / Math.sqrt(zoom)) });
      },
      close() { stop.abort(); panel.remove(); catcher.remove(); look.scene.remove(group); look.u.uL.value.copy(kept.sun); look.u.uDeck.value.copy(kept.deck); look.u.uSpan.value = kept.span; look.lamps.forEach((l, i) => { l.on = kept.lamps[i]; }); look.warm = 0; },
    };
  };
})();
