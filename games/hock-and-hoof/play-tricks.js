// Hock and Hoof: the play for teaching tricks. The rules are in tricks.js; this is what she sees from where she stands, the
// carrot she throws, and the gauge beside the horse.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  H.HOW = H.HOW || {};
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const Tr = () => H.Tricks;

  H.HOW.tricks = {
    title: 'Teaching a trick', short: 'Tricks', group: 'Teaching',
    practice: ['Fill a pocket with carrots', 'The horse tries things to see what you want. Say yes to the right one at the right moment, and it learns to bow, to spin or to rear.'],
    rows: ({ row, h, touch }) => [
      row(['Space'], touch ? 'Yes! And a piece of carrot. Or press the button' : 'Yes! And a piece of carrot'),
      h('p', {}, 'The horse tries all sorts of things. Say yes when it does the one you want, just as it gets to the end of it: not on the way there, and not on the way back.'),
      h('p', {}, 'It learns exactly what you say yes to. The line on the gauge is how far it usually goes. Say yes when it goes past the line, and next time it goes further. Say yes to a small try, and small will do.'),
      h('p', {}, 'You have eight pieces of carrot. It keeps on trying for a couple of minutes, so you can wait for a good one.'),
    ],
  };

  H.PLAYS.tricks = (G) => {
    const { view, h } = G;
    const THREE = window.THREE;
    const { LIST, TREATS, usual, has, waits } = Tr();
    const AT = { x: 5, z: 31, h: -1.45 }; // on the grass, with the stables behind it
    const S = H.Shapes(view.arena.land);
    let me = null;
    let seed = 1;
    let own = false; // a job in the yard, and not practice: what it learns stays
    let only = false; // nothing to teach today: it only shows what it knows
    let tricks = {};
    let s = null; // the lesson; null while she picks a trick
    let round = 0;
    let told = 0;
    let ended = 0;
    let glad = 0;
    let puzzled = 0;
    let chew = 0;
    let bite = 0;
    let from = 0;

    const heap = S.heap();
    S.tube(heap, [-0.035, 0, 0], [0.035, 0, 0], 0.019, [[H.PAINT.orange, 1.05]], 8);
    S.ball(heap, [0.035, 0, 0], [0.008, 0.017, 0.017], [H.PAINT.yellow, 1.05], 0, 8);
    const carrot = S.make('wood', heap, view.scene);
    view.paint.scenery([carrot]);
    carrot.visible = false;
    const flight = { t: -1, from: new THREE.Vector3(), to: new THREE.Vector3() };
    const v = new THREE.Vector3();

    const mark = h('i');
    const gauge = h('div', { class: 'hh-tight is-far', hidden: true, 'aria-hidden': 'true' }, mark);
    const tool = (key, name, go, more = {}) => h('button', { type: 'button', class: `hh-tool${more.big ? ' is-big' : ''}`, disabled: !!more.off, onclick: go }, h('kbd', {}, key), h('strong', {}, name), more.note && h('span', { class: 'hh-more' }, more.note));

    const play = {
      hands: true,
      pad: { stick: 'pointer', x: 'Space', y: 'Digit4' },
      paused: 'It will remember.',
      get s() { return s; },
      get tricks() { return tricks; },
      again: () => ({ fresh: true }),
      leave() {
        gauge.remove();
        S.drop(carrot);
        G.bench();
        G.slate();
        for (const a of view.actors) a.mood = a.eyes = null;
      },
      after() {
        const { x, z } = view.horse.at;
        const narrow = view.three.aspect < 1;
        return { at: [x, 0, z], far: narrow ? 7.4 : 6.2, up: 1.5, turn: 2.75, side: narrow ? 0.01 : 1.5, look: 1.05, swing: 0.06, low: narrow ? 0.9 : 2.1, glide: 2 };
      },
    };
    play.begin = ({ horse, seed: n, yard = false, show = false, fresh = false }) => {
      if (!fresh) {
        me = horse;
        seed = n;
        own = yard;
        only = show;
        tricks = { ...(me.tricks || {}) };
      }
      s = null;
      ended = glad = puzzled = chew = told = 0;
      flight.t = -1;
      view.cast([{ id: me.id, genes: me.genes, seed: me.seed, age: me.age, tack: 'collar', x: AT.x, z: AT.z, h: AT.h, coat: me.coat }]);
      view.actors[0].mood = feel;
      const tall = clamp(1.2 - view.three.aspect, 0, 0.8);
      view.orbit = { at: [AT.x + 0.1, 0, AT.z], far: 5.5 + 0.6 * tall, up: 1.6, turn: 2.75, side: 1e-6, look: 1.12, swing: 0, low: 0.25, fov: 34 };
      view.cut = true;
      G.root.append(gauge);
      G.sit({ scene: 'yard' });
      G.slate();
      choose();
    };
    /** The three tricks. One it knows can be asked for, as often as she likes. */
    function choose() {
      G.bench(
        ...LIST.map((t, i) => {
          const known = tricks[t.id] || 0;
          const wait = only && known < 1 ? 'Not yet' : own ? waits(tricks, t.id) : '';
          return tool(String(i + 1), t.name, () => pick(i), { off: !!wait, note: wait || (known >= 1 ? 'Knows it' : known ? `${Math.round(known * 100)}%` : 'New') });
        }),
        tool('4', 'Back', () => (ended = 0.001)),
      );
    }
    function pick(i) {
      const t = LIST[i];
      if (s || ended || !t || (own && waits(tricks, t.id)) || (only && !has(tricks, t.id))) return;
      if (has(tricks, t.id)) return void ask(t.id);
      if (view.horse.showing || asked) return;
      from = tricks[t.id] || 0;
      s = H.tricking(view.horse, { trick: t.id, known: from, others: tricks, trust: me.trust === undefined ? 0.5 : me.trust, seed: seed + 17 * round++ });
      told = 0;
      yes.querySelector('span').textContent = '';
      G.bench(yes, tool('4', 'That will do', () => stop()));
      G.pop({ badge: '?', title: t.name, note: t.what, tone: 'fair' });
    }
    const yes = tool('Space', 'Yes!', () => say(), { big: true, note: ' ' });
    let asked = null; // a trick it is showing her
    /** Ask for a trick it knows. */
    function ask(id) {
      if (asked || view.horse.showing) return;
      asked = H.tricking(view.horse, { trick: id, known: 1, seed: 1, show: true });
      asked.begin(id, 1, 1.5);
    }
    function say() {
      if (!s || ended) return;
      s.yes();
    }
    function stop() {
      if (!ended && s) ended = 0.001;
    }
    play.key = (code) => {
      if (code === 'Space' || code === 'Enter') return say();
      const n = { Digit1: 0, Digit2: 1, Digit3: 2 }[code];
      if (n !== undefined) return pick(n);
      if (code === 'Digit4') return s ? stop() : (ended = ended || 0.001);
    };

    /** What it makes of all this, in its pose. */
    function feel(p) {
      const g = (s && s.gesture) || null;
      const { showing } = view.horse;
      const waitFor = s && !s.offer && !ended ? 1 : 0;
      p.ears = lerp(p.ears, 1, Math.max(waitFor * 0.8, glad));
      p.ears = lerp(p.ears, -0.35, puzzled * 0.8);
      if (!showing) {
        // looking at her pocket
        p.neck1 += 3 * waitFor;
        if (chew > 0) (p.head += Math.sin(view.time * 13) * 2.4), (p.neck2 -= 5 * Math.min(1, chew));
      }
      if (!g) return;
      const env = Math.sin(Math.PI * clamp(g.u));
      if (g.kind === 'nod') {
        const w = Math.sin(g.u * Math.PI * 6) * env;
        p.neck1 += -7 * env + 9 * w;
        p.neck2 += 8 * w;
        p.head += 13 * w;
      } else if (g.kind === 'shake') {
        const w = Math.sin(g.u * Math.PI * 9) * env;
        p.neck1 -= 16 * env;
        p.neck2 -= 14 * env;
        p.yaw = p.yaw.map((y, i) => y + [5, 13, 24][i] * w);
        p.ears = -0.5 * Math.abs(w);
      }
    }
    /** Where its mouth is. */
    function mouth(out) {
      const { rig } = view;
      return rig.carry('head', out.fromArray(rig.anchors.muzzle), out).applyMatrix4(rig.group.matrixWorld);
    }
    function toss() {
      flight.t = 0;
      flight.from.set(0.25, -0.5, -0.9).applyMatrix4(view.three.matrixWorld);
      carrot.visible = true;
    }
    function fly(dt) {
      if (flight.t < 0) return;
      flight.t += dt / 0.55;
      const u = clamp(flight.t);
      mouth(flight.to);
      carrot.position.lerpVectors(flight.from, flight.to, u);
      carrot.position.y += Math.sin(Math.PI * u) * 0.55;
      carrot.rotation.set(0, 1.2, u * 9);
      if (flight.t < 1) return;
      flight.t = -1;
      carrot.visible = false;
      chew = 1.5;
      bite = 0;
    }
    play.step = (dt) => {
      const { horse } = view;
      Object.assign(horse.ask, { speed: 0, turn: 0, rest: false, graze: false, look: 0 });
      if (s) s.step(dt);
      if (asked) {
        asked.step(dt);
        if (!asked.offer) {
          asked = null;
          chew = 0;
          toss();
          glad = 1;
        }
      }
      horse.step(dt);
      glad = Math.max(0, glad - dt / 1.6);
      puzzled = Math.max(0, puzzled - dt / 1.8);
      if (chew > 0) {
        chew -= dt;
        if ((bite -= dt) < 0) (bite = 0.36), G.sound.rustle();
      }
      fly(dt);
      if (s) for (const n of s.news.splice(0)) tell(n);
      const show = !!s && !ended && G.prefs.help !== 'none' && s.stage === 'wait';
      gauge.hidden = !show;
      if (show) {
        gauge.style.setProperty('--v', `${Math.round(clamp(s.depth) * 100)}%`);
        gauge.style.setProperty('--c', s.depth >= s.mark ? 'var(--hh-green)' : '#dba63e');
        mark.style.setProperty('--at', `${Math.round(s.mark * 100)}%`);
        const [a, b] = [G.root.clientWidth, G.root.clientHeight];
        gauge.style.transform = `translate(${a / 2 + Math.min(a / 2 - 26, b * 0.52)}px, ${b * 0.5}px)`;
      }
      if (s && s.over && !ended) ended = 0.001;
      if (ended && (ended += dt) > (s && s.over ? 0.3 : 0.5)) results();
    };
    const CALLED = { paw: 'pawing', nod: 'nodding', shake: 'shaking its head', look: 'looking about', back: 'turning the other way', bow: 'bowing', spin: 'spinning', rear: 'rearing' };
    function tell(n) {
      if (n.kind === 'yes') {
        toss();
        if (n.right) {
          glad = 1;
          G.sound.mark(n.when > 0.7 && n.better > 0.5 ? 10 : n.when > 0.35 ? 7 : 5);
          const [title, note, tone] =
            n.when < 0.35 ? (n.early ? ['Too soon', 'It had only just begun', 'fair'] : ['Too late', 'It was on its way back', 'fair'])
            : n.better > 0.8 ? ['That is it!', 'Further than ever', 'good']
            : n.better > 0.45 ? ['Yes!', n.when > 0.8 ? 'Right on the moment' : 'Nearly the right moment', 'good']
            : ['Hm. All right', 'It can go further than that', 'fair'];
          G.pop({ badge: n.when > 0.35 && n.better > 0.45 ? '✓' : '~', title, note, tone });
        } else {
          puzzled = 1;
          G.sound.dull();
          G.pop({ badge: '!', title: `So you want ${CALLED[n.what]}?`, note: 'It will try that again now', tone: 'poor' });
        }
      }
      if (n.kind === 'enough') G.pop({ badge: '♪', title: 'It has had enough', note: 'Once more, and then a rest', tone: 'fair' });
      if (n.kind === 'learnt') {
        G.sound.mark(10);
        G.pop({ badge: '★', title: `${me.name} has got it!`, note: 'Now all of it, once', tone: 'good' });
      }
    }
    play.readouts = (dt) => {
      if ((told -= dt) > 0) return;
      told = 0.08;
      const { say: hint, key } = G;
      const { help } = G.prefs;
      const tap = G.touchy();
      if (!s) {
        G.card({ name: me.name, way: only ? 'Ask, and it will' : 'What shall it learn?', next: '' });
        return help === 'none' ? hint('') : hint('pick', only ? 'Pick a trick' : LIST.some((t) => has(tricks, t.id)) ? 'Pick one to teach, or ask for one it knows' : 'Pick a trick to teach');
      }
      const t = LIST.find((q) => q.id === s.trick);
      G.card({ name: me.name, way: `${t.name}: ${s.known >= 1 ? 'knows it' : `${Math.round(s.known * 100)}% learnt`}`, next: s.treats ? `${s.treats} ${s.treats === 1 ? 'piece' : 'pieces'} of carrot left` : 'No carrots left' });
      yes.disabled = !s.treats || s.stage !== 'wait';
      yes.querySelector('span').textContent = `${s.treats} left`;
      if (ended) return hint('');
      if (s.stage !== 'wait') return hint('last', s.known >= 1 ? 'And there it is' : 'One more, to end on');
      if (help === 'none') return hint('');
      const words = help === 'lots' || G.teach;
      if (words && s.time < 6) return hint('start', `Wait for it to ${s.trick}. Let everything else go by`);
      if (words && s.right < 2) return hint('yes', ...(tap ? ['Press Yes! at the end of the movement'] : [key('Space'), 'Yes! At the end of the movement, past the line']));
      if (words && s.time < 45) return hint('wait', 'Past the line it learns more. A small one, let it go by');
      return hint('');
    };
    function results() {
      gauge.hidden = true;
      if (!s && G.job) return G.job.leave.go(); // nothing was taught, so nothing was used up
      if (!s) return void G.over({ quality: 0 }, { title: only ? 'Good horse' : 'Another time', content: h('div', { class: 'hh-sheet' }, h('p', { class: 'hh-total' }, h('span', {}, only ? `${me.name} would do it all again for a carrot.` : `${me.name} is ready when you are.`))), buttons: [{ label: 'Back to it', primary: true, onClick: () => G.restart(play.again()) }] });
      const t = LIST.find((q) => q.id === s.trick);
      const now = s.known;
      const got = now >= 1 && from < 1;
      tricks[t.id] = now;
      const used = TREATS - s.treats;
      const pct = (x) => Math.round(x * 100);
      const next = got && LIST.find((q) => q.after === t.id);
      G.over({ quality: s.quality(), trick: t.id, known: now }, {
        title: got ? `${me.name} can ${t.id}!` : now - from > 0.4 ? 'It is getting the idea' : now > from ? 'A start' : 'A bit of a muddle',
        content: h('div', { class: 'hh-sheet' },
          h('div', { class: 'hh-gains' }, h('div', { class: 'hh-stat' }, h('span', {}, t.name), h('div', { class: 'hh-bar' }, h('i', { class: 'is-new', style: `width: ${pct(now)}%` }), h('i', { style: `width: ${pct(Math.min(from, now))}%` })), h('b', {}, now >= 1 ? '★' : `${pct(now)}%`))),
          h('p', { class: 'hh-total' }, h('span', {}, `${used} ${used === 1 ? 'yes' : 'yeses'}: ${s.right - s.late} at the right moment${s.late ? `, ${s.late} too soon or too late` : ''}${s.wrong ? `, ${s.wrong} for something else` : ''}.`)),
          h('p', { class: 'hh-soft' }, got ? `It will do it whenever you ask${own ? `, from ${me.name}'s page` : ''}.${next && own ? ` Next it can learn to ${next.id}.` : ''}` : `It goes ${usual(now) > 0.75 ? 'most of' : usual(now) > 0.45 ? 'about half' : 'a little of'} the way by itself now.`)),
        buttons: [{ label: 'Again', primary: true, onClick: () => G.restart(play.again()) }],
      });
    }
    return play;
  };
})();
