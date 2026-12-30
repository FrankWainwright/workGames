// Hobnail: how much of the picture is drawn, and what that costs on this PC.
//
//   H.PICTURE                      FIELDS (one switch each: id, label, choices), PRESETS, STEPS (how Auto gives way). No page code.
//   H.pictureOf(prefs)             the player's own settings, made whole; it also reads what older versions saved
//   H.picture(set, level, soft)    what they come to right now: { scale, ease, shadows, trees, folk, lines, … }. level: how far down
//                                  Auto has gone; soft: there is no graphics chip
//   H.makeMeter(look)              begin() and end() round every picture, now() -> { fps, js, gpu } (gpu: null where the browser cannot tell)
//   H.speedTest(look, o)           draws the same few places over and over, each time with another part left out, and says what each costs
//   H.picturePage(o)               the page in the menu: { show(back), stop() }
//
// A new effect: a line in FIELDS, and look.js, fx.js, air.js or game.js leaves it out when look.pic says so. A mesh with
// userData.part = 'mist' goes with the switch of that name by itself.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { min, max, round } = Math, SWITCH = [[true, 'On'], [false, 'Off']];
  const FIELDS = [
    ['sharp', 'Sharpness', [['auto', 'Auto'], [1, 'Full'], [0.75, '75%'], [0.55, '55%'], [0.4, '40%']]],
    ['limit', 'Frame limit', [[0, 'None'], [60, '60'], [30, '30']]],
    ['detail', 'Far detail', [[0, 'High'], [1, 'Medium'], [2, 'Low']]],
    ['shadows', 'Shadows', [[4, 'Far'], [2, 'Near'], [0, 'Off']]],
    ['trees', 'Trees and rocks', [[1, 'All'], [0.6, 'Fewer'], [0.25, 'Few']]],
    ['folk', 'People and birds', [[1, 'All'], [0.6, 'Fewer'], [0.3, 'Few']]],
    ['lines', 'Ink lines', SWITCH], ['glow', 'Glow of lamps', SWITCH], ['shafts', 'Shafts of light', SWITCH], ['clouds', 'Clouds', SWITCH],
    ['mist', 'Mist and smoke', SWITCH], ['dust', 'Snow and dust', SWITCH], ['storms', 'Storms', SWITCH], ['north', 'Northern lights', SWITCH],
    ['rate', 'Show frame rate', SWITCH],
  ];
  const BEST = { sharp: 1, limit: 0, detail: 0, shadows: 4, trees: 1, folk: 1, lines: true, glow: true, shafts: true, clouds: true, mist: true, dust: true, storms: true, north: true, rate: false };
  const PRESETS = { auto: { ...BEST, sharp: 'auto' }, high: BEST, medium: { ...BEST, sharp: 0.75, detail: 1, trees: 0.6, folk: 0.6 }, low: { ...BEST, sharp: 0.55, detail: 2, shadows: 2, trees: 0.25, folk: 0.3, shafts: false, mist: false } };
  const TASTE = ['limit', 'storms', 'north', 'rate'], NAMES = { auto: 'Auto', high: 'High', medium: 'Medium', low: 'Low', own: 'My own' }; // a preset leaves TASTE alone
  // Auto, best first: how sharp the picture is, and how much is left out (look.ease)
  const STEPS = [[1, 0], [0.85, 0], [0.75, 1], [0.64, 1], [0.55, 2], [0.45, 2], [0.4, 3]];
  H.PICTURE = { FIELDS, PRESETS, STEPS, TASTE };

  H.pictureOf = (prefs) => {
    const set = { ...PRESETS.auto, preset: 'auto' }, old = prefs.graphics; if (!prefs.pic) { if (PRESETS[old]) Object.assign(set, PRESETS[old], { preset: old }); if (prefs.weather === 'off') set.storms = false; }
    for (const [id, , choices] of FIELDS) { const v = prefs.pic && prefs.pic[id]; if (choices.some((c) => c[0] === v)) set[id] = v; } if (prefs.pic && NAMES[prefs.pic.preset]) set.preset = prefs.pic.preset;
    return set;
  };
  /** Another preset, or one field changed, which makes it the player's own. */
  H.pictureWith = (set, id, v) => (id === 'preset' ? { ...set, ...Object.fromEntries(Object.entries(PRESETS[v]).filter(([k]) => !TASTE.includes(k))), preset: v } : { ...set, [id]: v, preset: TASTE.includes(id) ? set.preset : 'own' });
  H.picture = (set, level = 0, soft = false) => {
    const o = { ...set, scale: set.sharp, ease: [0, 2, 3][set.detail] }, step = STEPS[min(level, STEPS.length - 1)]; if (set.sharp === 'auto') o.scale = step[0];
    const e = soft ? 3 : set.preset === 'auto' ? step[1] : 0; o.ease = max(o.ease, e); if (e) { o.trees = min(o.trees, [1, 0.75, 0.5, 0.25][e]); o.folk = min(o.folk, [1, 0.8, 0.55, 0.35][e]); if (e > 1) o.shadows = min(o.shadows, soft ? 1 : 2); if (e > 2) o.shafts = false; }
    return o;
  };

  // ------------------------------------------------------------------ how long a picture takes
  H.makeMeter = (look) => {
    const gl = look.gl.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), open = []; let from = 0, last = 0, on = null, js = 0, gpu = null, gap = 0, n = 0;
    return {
      begin() { from = performance.now(); if (++n > 6) gap += (min(500, from - last) - gap) * (gap ? 0.06 : 1); last = from; }, // the first few are not like the others: the chip is still making its programs
      /** Round the drawing alone: the graphics chip keeps a clock of its own. */
      draw(f, clock) {
        if (ext && clock && open.length < 4) { on = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, on); } f(); if (on) { gl.endQuery(ext.TIME_ELAPSED_EXT); open.push(on); on = null; }
        while (open.length && gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) { const q = open.shift(), v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (!gl.getParameter(ext.GPU_DISJOINT_EXT) && v < 2000) gpu = gpu === null ? v : gpu + (v - gpu) * 0.08; }
      },
      end() { if (n > 6) js += (min(500, performance.now() - from) - js) * (js ? 0.06 : 1); },
      now: () => ({ fps: gap ? 1000 / gap : 0, js, gpu }),
      text() { if (!js) return 'Measuring'; const n = this.now(); return `${round(n.fps)} a second. Processor ${n.js.toFixed(1)} ms${n.gpu === null ? '' : `, graphics chip ${n.gpu.toFixed(1)} ms`}`; },
    };
  };

  // ------------------------------------------------------------------ the speed test
  const LESS = [['sharp', 0.55, 'Sharpness at 55%'], ['detail', 2, 'Far detail low'], ['shadows', 2, 'Shadows near only'], ['shadows', 0, 'Shadows off'], ['trees', 0.25, 'Few trees and rocks'], ['folk', 0.3, 'Few people'], ['lines', false, 'Ink lines off'], ['glow', false, 'Glow off'], ['shafts', false, 'Shafts of light off'], ['clouds', false, 'Clouds off'], ['mist', false, 'Mist and smoke off'], ['dust', false, 'Snow and dust off']];
  /** spots: [[name, go()], …]; draw(set): one picture of where one is now, with these settings; mine: the player's own; say(text, how far).
   *  It does not wait for the screen, which shows no more than 60 or so a second: it draws a dozen pictures and then asks for one pixel, which the graphics chip
   *  can only give when it has done them all. The quicker of two rounds counts, because something else on the PC may get in the way of one. */
  /*  Each place also says where the time goes: rules (the world goes on by a hair), draw (telling the chip what to do, with nothing waiting in line) and
   *  chip (how much longer a picture takes than the processor needs for it: near nothing means that the chip is waiting for the processor). */
  H.speedTest = async (look, { spots, draw, rules = () => {}, mine, say, gone = () => false, count = 12, times = 2 }) => {
    const gl = look.gl.getContext(), px = new Uint8Array(4), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), breath = () => new Promise((r) => setTimeout(r)), out = [], all = 5 + LESS.length; let k = 0;
    const time = async (set, name) => {
      await breath(); if (gone()) throw new Error('stopped'); say(name, k++ / (all * spots.length)); look.warm = 0; draw(set); draw(set); done(); look.warm = 9; // every shadow once, and from there on they take turns as they do in the game
      let best = { all: 1e9 }; for (let n = 0; n < times; n++) { look.turn = 11; let js = 0; const from = performance.now(); for (let i = 0; i < count; i++) { const a = performance.now(); draw(set); js += performance.now() - a; } done(); const all = (performance.now() - from) / count; if (all < best.all) best = { all, js: js / count }; }
      return best;
    }, mid = (l) => l.sort((a, b) => a - b)[l.length >> 1], now = () => performance.now();
    for (const [name, go] of spots) {
      go(); say(name, k / (all * spots.length)); for (let i = 0; i < min(count, 8); i++) draw(BEST); done(); const R = [], D = []; for (let i = 0; i < min(count, 9); i++) { const p = now(); rules(); const q = now(); draw(BEST); D.push(now() - q); R.push(q - p); done(); } const own_ = { rules: mid(R), draw: mid(D) }, a = await time(BEST, name), less = []; for (const [id, v] of LESS) less.push((await time({ ...BEST, [id]: v }, name)).all); const medium = await time(PRESETS.medium, name), low = await time(PRESETS.low, name), own = await time(mine, name), b = await time(BEST, name), high = (a.all + b.all) / 2;
      out.push({ name, high, ...own_, chip: max(0, high - own_.draw), medium: medium.all, low: low.all, mine: own.all, saves: less.map((v) => high - v) });
    }
    const worst = (id) => max(...out.map((o) => o[id] + o.rules)), mean = (f) => out.reduce((s, o) => s + f(o), 0) / out.length, fits = ['high', 'medium', 'low'].find((id) => worst(id) < 14.5) || ['high', 'medium', 'low'].find((id) => worst(id) < 28) || 'low';
    return { spots: out, best: fits, soft: look.soft, worst: { high: worst('high'), medium: worst('medium'), low: worst('low'), mine: worst('mine') }, parts: LESS.map(([, , text], i) => ({ text, ms: mean((o) => o.saves[i]), share: mean((o) => o.saves[i] / o.high) })).sort((p, q) => q.ms - p.ms), size: [look.w, look.h], chip: look.maker };
  };
  const sum = (o, id) => (o[id] + o.rules).toFixed(1);
  H.speedText = (r) => [`Hobnail speed test, ${r.size.join(' x ')}`, r.chip, ...r.spots.map((o) => `${o.name}: high ${sum(o, 'high')} ms (rules ${o.rules.toFixed(1)}, drawing ${o.draw.toFixed(1)}, waiting for the chip ${o.chip.toFixed(1)}), medium ${sum(o, 'medium')}, low ${sum(o, 'low')}, mine ${sum(o, 'mine')}`), ...r.parts.map((p) => `${p.text}: ${p.ms.toFixed(1)} ms, ${round(p.share * 100)}%`)].join('\n');

  // ------------------------------------------------------------------ the page
  const NO_CHIP = 'The browser is not using a graphics chip here: the processor draws everything, small and with little detail. If this PC has one, turn on hardware acceleration in the settings of the browser.';
  /** set(): the settings; change(set): the player has changed them; meter; test(say, gone): runs the speed test; back(where) */
  H.picturePage = ({ h, panel, get, change, meter, test, back, signal, soft }) => {
    let leave = null, where = '', clock = 0, run = 0, result = null; const stop = () => { clearInterval(clock); clock = 0; run++; }; signal.addEventListener('abort', stop);
    const line = h('p', { class: 'hb-rate-line' }), list = () => panel.el.querySelector('.kit-options') || {};
    function show(from = where, keep = null) {
      stop(); where = from; leave = () => { stop(); back(where); }; const set = get(), pick = (id) => (v) => { const all = [...panel.el.querySelectorAll('.kit-seg__btn')], at = all.indexOf(document.activeElement), top = list().scrollTop; change(H.pictureWith(get(), id, v)); show(where, { at, top }); };
      const presets = ['auto', 'high', 'medium', 'low', ...(set.preset === 'own' ? ['own'] : [])].map((value) => ({ value, label: NAMES[value] })), one = ([id, label, choices]) => ({ id, label, value: set[id], choices: choices.map(([value, text]) => ({ value, label: text })), onChange: pick(id) });
      line.textContent = meter.text(); clock = setInterval(() => { line.textContent = meter.text(); }, 500);
      panel.show({ kicker: 'Graphics', title: 'Picture', text: soft ? NO_CHIP : 'What you change shows at once. Auto gives up sharpness first, then far detail, when the PC cannot keep up.', content: h('div', { class: 'hb-picture' }, line), options: [{ id: 'preset', label: 'Quality', value: set.preset, choices: presets, onChange: (v) => (v === 'own' ? null : pick('preset')(v)) }, ...FIELDS.map(one)], buttons: [{ label: 'Back', primary: true, onClick: leave }, { label: 'Speed test', onClick: measure }] });
      if (keep) { const all = [...panel.el.querySelectorAll('.kit-seg__btn')]; list().scrollTop = keep.top; if (all[keep.at]) all[keep.at].focus({ preventScroll: true }); }
    }
    async function measure() {
      stop(); leave = () => show(); const me = run, bar = h('i'), say = (text, k) => { if (me !== run) return; what.textContent = text; bar.style.width = `${k * 100}%`; }, what = h('p', {}, 'Starting');
      panel.show({ kicker: 'Graphics', title: 'Speed test', text: 'Every part of the picture is left out once, in four places. The game stands still while this runs.', content: h('div', { class: 'hb-picture' }, what, h('div', { class: 'hb-load__bar' }, bar)), buttons: [{ label: 'Stop', primary: true, onClick: () => show() }] });
      try { result = await test(say, () => me !== run); } catch (e) { if (e.message !== 'stopped') { what.textContent = `That did not work: ${e.message}`; } return; } if (me === run) tell(result);
    }
    function tell(r) {
      const top = max(...r.parts.map((p) => p.ms), 0.1), fps = (ms) => `${ms.toFixed(1)} ms, ${round(1000 / ms)} a second`, set = get(), row = (name, text) => h('div', { class: 'hb-cost' }, h('span', {}, name), h('b', {}, text));
      const copy = h('button', { class: 'btn btn--secondary', type: 'button', onclick: async () => { const text = H.speedText(r); let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch { const a = h('textarea', {}, text); panel.el.append(a); a.select(); try { ok = document.execCommand('copy'); } catch { /* then not */ } a.remove(); } copy.textContent = ok ? 'Copied' : 'Could not copy'; } }, 'Copy the numbers');
      panel.show({ kicker: 'Speed test', title: r.soft ? 'No graphics chip in use' : r.worst[r.best] < 14.5 ? `${NAMES[r.best]} is right for this PC` : r.worst[r.best] < 28 ? `${NAMES[r.best]}, at 30 a second` : 'Too much for this PC', text: r.soft ? NO_CHIP : r.worst[r.best] < 14.5 ? `It keeps 60 pictures a second even in the heaviest of the four places.` : r.worst[r.best] < 28 ? 'No quality keeps 60 a second everywhere, but this one keeps 30.' : 'Even Low does not keep 30 pictures a second everywhere. Turn off what costs most, below.',
        content: h('div', { class: 'hb-picture' }, h('h3', {}, 'The heaviest place'), row('High', fps(r.worst.high)), row('Medium', fps(r.worst.medium)), row('Low', fps(r.worst.low)), row(`Yours (${NAMES[set.preset]})`, fps(r.worst.mine)), row('High: processor, then waiting for the graphics chip', (() => { const o = r.spots.reduce((a, b) => (b.high + b.rules > a.high + a.rules ? b : a)); return `${(o.rules + o.draw).toFixed(1)} ms, ${o.chip.toFixed(1)} ms`; })()), h('h3', {}, 'What each part would save'), ...r.parts.map((p) => { const el = h('div', { class: 'hb-stock' }, h('span', {}, p.text), h('b', {}, p.ms < 0.15 ? 'nothing' : `${p.ms.toFixed(1)} ms`), h('i', {}, h('i'))); el.lastChild.firstChild.style.width = `${(max(0, p.ms) / top) * 100}%`; return el; }), copy),
        buttons: [...(set.preset === r.best || r.soft ? [] : [{ label: `Use ${NAMES[r.best]}`, primary: true, onClick: () => { change(H.pictureWith(get(), 'preset', r.best)); show(); } }]), { label: 'Back', primary: set.preset === r.best || r.soft, onClick: () => show() }] });
    }
    return { show, stop, measure, leave: () => leave() };
  };
})();
