// Hock and Hoof: the play for plaiting a mane. Close to the neck, one plait at a time: take the strand on the right, pull it
// over the middle, let go; then the left; and so on. The rules are in plait.js, and the hair itself is drawn by the rig.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  H.HOW = H.HOW || {};
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  H.HOW.plait = {
    title: 'Plaiting', short: 'Plaiting', group: 'Care',
    practice: ['Start plaiting', 'Nine plaits along the neck, rolled up into buttons. Right over middle, left over middle, and every crossing as tight as the last.'],
    rows: ({ row, h, touch }) => [
      h('p', {}, 'Three strands. The right one goes over the middle, then the left one, turn and turn about.'),
      touch ? h('p', {}, 'Press to the right or left of the plait and hold: the strand gets tighter. Let go when it is as tight as the others.') : row(['→', '←'], 'Hold to pull that strand tight, and let go when it is as tight as the others. Or press the mouse button to the right or left of the plait'),
      h('p', {}, 'How tight is up to you. That it is even is what counts. The wrong strand undoes the last crossing.'),
      h('p', {}, 'When the horse puts its ears back it is about to toss its head. Let go before it does.'),
    ],
  };

  H.PLAYS.plait = (G) => {
    const { view, h } = G;
    const THREE = window.THREE;
    let me = null;
    let s = null;
    let seed = 1;
    let doneFor = 0;
    let warned = 0;
    let creak = 0;
    let flinch = 0;
    let look = null; // where the camera is looking, which follows the plait in hand
    let held = null; // what is holding the strand: 'mouse', 'ArrowLeft'…
    const v = new THREE.Vector3();
    const w = new THREE.Vector3();

    const press = (label, id, fn) => h('button', { type: 'button', class: 'hh-tool', onclick: () => G.mode === 'ride' && fn() }, h('kbd', {}, id), h('strong', {}, label));
    const finish = press('Done', '4', () => end());
    const band = h('i', { hidden: true });
    const gauge = h('div', { class: 'hh-tight', hidden: true }, band);

    const play = {
      hands: true,
      pad: { stick: 'arrows', lb: 'ArrowLeft', rb: 'ArrowRight', y: 'Digit4' },
      paused: 'Keep hold of the end.',
      get s() { return s; },
      again: () => ({ fresh: true }),
      leave() {
        gone.abort();
        gauge.remove();
        G.bench();
        for (const a of view.actors) {
          a.mood = a.eyes = null;
          a.rig.plait(null);
          for (const g of a.rig.locks.mane) g.pull = null;
        }
      },
    };
    play.begin = ({ horse, seed: n, fresh = false }) => {
      if (!fresh) {
        me = horse;
        seed = n;
      }
      s = H.plaiting({ seed });
      doneFor = warned = flinch = creak = 0;
      held = look = null;
      const at = view.barn.stall(0).out;
      view.cast([{ id: me.id, genes: me.genes, seed: me.seed, age: me.age, tack: 'collar', x: at.x - 0.6, z: at.z, h: -Math.PI / 2, coat: { ...me.coat, plait: 0 } }]);
      const [actor] = view.actors;
      actor.mood = feel;
      view.settle(actor);
      aim(1);
      view.cut = true;
      G.root.append(gauge);
      G.sit({ scene: 'yard' });
      G.bench(finish);
    };
    /** The plait in hand, in the world: its middle, and how far down it the plaiting has got. */
    function middle(out, k = 0.5) {
      const { rig } = view.actors[0];
      const part = rig.maneParts[s.now.n];
      const { x } = part[Math.floor(part.length / 2)];
      return out.copy(x[Math.round(k * (x.length - 1))]).applyMatrix4(rig.group.matrixWorld);
    }
    /** The camera goes along the neck with the work. */
    function aim(k) {
      middle(v, 0.55);
      const tall = clamp(1.2 - view.three.aspect, 0, 0.8);
      const want = { x: v.x, y: v.y, z: v.z, far: 0.82 + 0.42 * tall };
      if (!look) look = want;
      for (const a in want) look[a] = lerp(look[a], want[a], k);
      view.orbit = { at: [look.x, 0, look.z], far: look.far, up: look.y + 0.06, turn: Math.PI, side: 1e-6, look: look.y, swing: 0, low: 0.02, fov: 30 };
    }
    play.after = () => {
      const { x, z } = view.barn.stall(0).out;
      return { at: [x - 0.6, 0, z + 0.5], far: view.three.aspect < 1 ? 3.6 : 5, up: 1.85, turn: Math.PI, side: view.three.aspect < 1 ? 0.01 : 1.25, look: view.three.aspect < 1 ? 1.2 : 1.55, swing: 0.05, low: view.three.aspect < 1 ? 0.9 : 1.4 };
    };
    function feel(p) {
      const bad = Math.max(0, -s.mood);
      const warn = s.warn > 0 ? 1 : 0;
      const toss = s.toss > 0 ? Math.sin(clamp(s.toss / 0.6) * Math.PI) : 0;
      feel.back = lerp(feel.back || 0, Math.max(warn, bad), 0.2);
      p.ears = lerp(p.ears, -1, feel.back);
      p.neck1 += 5 * toss + 4 * flinch;
      p.neck2 += 6 * toss + 3 * flinch;
      p.head += 16 * toss + 5 * flinch + (warn ? Math.sin(view.time * 13) * 1.6 : 0);
      view.actors[0].eyes = s.mood > 0.15 && !warn && s.held ? 0.3 : 0;
    }

    // ---------------------------------------------------------------- the hand
    const pull = (side, by) => {
      if (doneFor || G.mode !== 'ride') return;
      if (s.pull(side)) {
        held = by;
        G.sound.brush(0, 1.3);
      }
    };
    const let_ = () => {
      held = null;
      s.let();
    };
    play.pointer = (kind, x) => {
      if (kind === 'down') {
        middle(v).project(view.three);
        pull(x < v.x ? -1 : 1, 'mouse');
      }
      if (kind === 'up' && held === 'mouse') let_();
    };
    /** Where to press, for the right strand (1) or the left one (-1). */
    play.spot = (side) => {
      middle(v).project(view.three);
      return [v.x + side * 0.25, v.y];
    };
    const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
    play.key = (code) => {
      if (code === 'Digit4' || code === 'Enter') return end();
      // a key that is held repeats: only the first counts
      if (KEYS[code] && !held && !down.has(code)) {
        down.add(code);
        pull(KEYS[code], code);
      }
    };
    const down = new Set();
    const gone = new AbortController(); // these two go when the game is over, or when the page is
    G.signal.addEventListener('abort', () => gone.abort(), { signal: gone.signal });
    window.addEventListener('keyup', (e) => {
      down.delete(e.code);
      if (held === e.code) let_();
    }, { signal: gone.signal });
    window.addEventListener('blur', () => {
      down.clear();
      if (held) let_();
    }, { signal: gone.signal });

    // ---------------------------------------------------------------- every frame
    play.step = (dt) => {
      const { horse } = view;
      Object.assign(horse.ask, { speed: 0, turn: 0, rest: false, graze: false, look: 0 });
      horse.step(dt);
      flinch = Math.max(0, flinch - dt * 2);
      s.step(dt);
      if (!s.held) held = null;
      for (const n of s.news.splice(0)) tell(n);
      const { rig } = view.actors[0];
      rig.plait(s.plaits.filter((p) => p.done || p === s.now).map((p) => {
        const now = p === s.now && !s.rolling;
        // rolling up: first plaited to the tip, then round and round
        const r = p.done ? (p === s.now ? s.rolling : p.roll) : 0;
        return { n: p.n, rows: p.rows, e: now && s.held ? s.over : 0, ends: p.done ? clamp(r / 0.35) : 0, roll: p.done ? clamp((r - 0.35) / 0.65) : 0, pull: now ? s.tight : 0 };
      }));
      // the hair beside it is held back out of the way
      const { heading } = horse.at;
      rig.maneParts.forEach((part, n) => {
        const near = n < 8 && s.now.n < 8 && !doneFor ? n - s.now.n : 0;
        const by = near === 1 ? 9 : near === 2 ? 5 : near === 3 ? 2 : 0;
        for (const g of part) (g.pull = g.pull || new THREE.Vector3()).set(-Math.cos(heading) * by, 0, Math.sin(heading) * by);
      });
      if (!doneFor) aim(1 - Math.exp(-dt * 3.2));
      if (s.held && (creak -= dt) < 0) {
        creak = 0.12;
        G.sound.brush(1, 0.3 + s.tight * 2.4);
      }
      const show = !doneFor && !s.rolling && G.prefs.help !== 'none';
      gauge.hidden = !show;
      if (show) {
        const [a, b] = [G.root.clientWidth, G.root.clientHeight];
        middle(w).project(view.three);
        const off = view.three.aspect < 1 ? 0.62 : 0.34;
        gauge.style.transform = `translate(${((w.x + off + 1) / 2) * a}px, ${((1 - w.y) / 2) * b}px)`;
        const goal = s.aim();
        gauge.style.setProperty('--v', `${Math.round(clamp(s.tight) * 100)}%`);
        gauge.style.setProperty('--c', s.tight > 0.9 ? 'var(--hh-red)' : goal !== null && Math.abs(s.tight - goal) < H.PLAIT.FINE ? 'var(--hh-green)' : '#dba63e');
        band.hidden = goal === null;
        if (goal !== null) band.style.setProperty('--at', `${Math.round(goal * 100)}%`);
      }
      if (doneFor) doneFor += dt;
      else if (s.done) end();
      if (doneFor > 1.1) results();
    };
    function tell(n) {
      if (n.kind === 'cross') G.sound.mark(n.even ? 7 : 4);
      if (n.kind === 'wrong') {
        G.sound.dull();
        G.pop({ badge: '!', title: 'Wrong strand', note: n.undone ? 'The last crossing came undone' : `It is the ${s.side() > 0 ? 'right' : 'left'} one’s turn`, tone: 'poor' });
      }
      if (n.kind === 'plait') {
        G.sound.mark(9);
      }
      if (n.kind === 'warn') G.sound.snort();
      if (n.kind === 'tug' || n.kind === 'hard') {
        flinch = 1;
        G.pop({ badge: '!', title: n.kind === 'tug' ? 'It tossed its head' : 'Too tight', note: n.kind === 'tug' ? 'Its ears said so first' : 'That pulls at the skin', tone: 'poor' });
      }
    }
    function end() {
      if (doneFor) return;
      s.let();
      held = null;
      doneFor = 0.001;
    }
    play.readouts = (dt) => {
      if ((warned -= dt) > 0) return;
      warned = 0.08;
      const { say, key } = G;
      const { help } = G.prefs;
      const tap = G.touchy();
      const { rows } = s.now;
      G.card({ name: me.name, way: `Plait ${Math.min(s.at + 1, H.PLAIT.MANY)} of ${H.PLAIT.MANY}`, next: `Crossing ${Math.min(rows.length + 1, H.PLAIT.ROWS)} of ${H.PLAIT.ROWS}` });
      if (doneFor) return say('done', s.done ? 'Every one of them in place' : 'That will do');
      if (s.rolling) return say('roll', s.now.good > 0.93 ? 'Even from top to tip. Roll it up' : s.now.good > 0.7 ? 'Neat. Roll it up' : 'A bit lumpy, but it holds');
      if (s.warn > 0) return say('warn', s.held ? 'Ears back. Let go!' : 'Ears back. Wait');
      if (help === 'none') return say('');
      if (s.held) return s.over < 1 ? say('') : say('hold', s.aim() === null ? 'Let go when it is snug' : 'Let go at the mark');
      const right = s.side() > 0;
      if (s.at > 1 && help !== 'lots') return say('');
      return say(right ? 'right' : 'left', ...(tap ? [`Press on the ${right ? 'right' : 'left'} and hold`] : [key(right ? '→' : '←'), `Hold: the ${right ? 'right' : 'left'} strand over the middle`]));
    };
    function results() {
      gauge.hidden = true;
      const [many, q] = [s.count(), s.quality()];
      G.over({ quality: q }, {
        title: many < 9 ? 'Half a mane' : q > 0.94 ? 'Like a string of pearls' : q > 0.75 ? 'Very neat' : 'It holds',
        content: h('div', { class: 'hh-sheet' }, h('p', { class: 'hh-total' }, h('b', {}, `${many} of ${H.PLAIT.MANY}`), h('span', {}, many === 1 ? 'plait in. ' : 'plaits in. ', h('br'), `${Math.round((many ? s.plaits.reduce((a, p) => a + p.good, 0) / many : 0) * 100)}% even.`)),
          h('p', { class: 'hh-soft' }, s.tugs ? `${s.tugs === 1 ? 'One strand was' : `${s.tugs} strands were`} pulled too hard.` : 'It never felt a thing.')),
        buttons: [{ label: 'Again', primary: true, onClick: () => G.restart(play.again()) }, { label: 'Something else', onClick: G.practice }],
      });
    }
    return play;
  };
})();
