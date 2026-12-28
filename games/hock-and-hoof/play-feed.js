// Hock and Hoof: the play for the feed room. A bench in the yard with six bins and a pair of scales on it, and the horse
// whose turn it is on the other side, with an opinion about every scoop. The rules are in feed.js.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  H.HOW = H.HOW || {};
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const COLOUR = { kg: '#77736b', go: '#cf5b2c', build: '#3f7a55' };
  const NAME = { kg: 'Weight', go: 'Go', build: 'Build' };

  H.HOW.feed = {
    title: 'The feed room', short: 'Feed room', group: 'Care',
    practice: ['Pick up the scoop', 'Three horses, three buckets. Each has a card that says what it needs: weigh out exactly that, from six different feeds.'],
    rows: ({ row, h, touch }) => [
      h('p', {}, touch ? 'Tap a feed to put a scoop of it in the bucket.' : 'Click a feed, or its bin, to put a scoop of it in the bucket.'),
      row(['1', '–', '6'], 'A scoop of a feed'),
      row(['Backspace'], 'Take the last scoop out again, as often as you like'),
      row(['Enter'], 'Feed it to the horse'),
      h('p', {}, 'The squares on each feed say how much weight, go and build is in a scoop. Fill all three rows on the card, and not one square over.'),
      h('p', {}, 'Every horse has a feed it loves, and most have one they will not touch. Watch its ears when the scoop goes in: it never changes its mind.'),
    ],
  };

  H.PLAYS.feed = (G) => {
    const { view, h } = G;
    const THREE = window.THREE;
    const V3 = THREE.Vector3;
    const P = H.PAINT;
    const { FEEDS, FEED, KEYS } = H.FEEDING;
    const S = H.Shapes(view.arena.land);
    const { span } = view.arena.land;
    // what each looks like: [colour, light], how long and how thick its bits are
    const LOOK = {
      chaff: { of: [[P.straw, 1], [P.yellow, 0.95], [P.pale, 1]], long: 0.05, thick: 0.006 },
      oats: { of: [[P.pale, 1.05], [P.straw, 0.95]], long: 0.016, thick: 0.013 },
      beet: { of: [[P.dark, 1.05], [P.black, 1.1]], long: 0.03, thick: 0.014 },
      peas: { of: [[P.green, 1.1], [P.green, 0.9]], long: 0.004, thick: 0.02 },
      linseed: { of: [[P.brick, 0.9], [P.dark, 1]], long: 0.008, thick: 0.01 },
      carrots: { of: [[P.orange, 1.05], [P.orange, 0.95]], long: 0.07, thick: 0.021 },
    };
    let s = null;
    let start = null;
    let doneFor = 0;
    let idle = 0;
    let serving = 0; // seconds since the bucket went to the horse
    let given = null;
    let scoop = null; // { id, back, t }
    let feels = { good: 0, bad: 0 };
    let tilt = 0;
    let munch = 0;
    const hand = { x: 0, y: 0, on: false };

    // ================================================================ the bench. x to the right, z towards the camera
    const F = new V3(-0.956, 0, 0.292).normalize();
    const U = new V3().crossVectors(new V3(0, 1, 0), F).normalize();
    const stage = new THREE.Group();
    stage.matrixAutoUpdate = false;
    const C = new V3(39.4, 0.02, -4.2);
    stage.matrix.makeBasis(U, new V3(0, 1, 0), F).setPosition(C);
    const made = [];
    const make = (heap, to = stage) => {
      const m = S.make('wood', heap, to);
      made.push(m);
      return m;
    };
    const TOP = 0.8;
    const BIN = (i) => [(i - 2.5) * 0.43, 0.24];
    const [SX, SZ] = [-0.42, -0.3]; // the scales
    /** Loose feed in a round heap: a soft shape and bits of it on top. */
    function pile(heap, id, x, y, z, wide, high, bits, size = 1) {
      const { of } = LOOK[id];
      const [long, thick] = [LOOK[id].long * size, LOOK[id].thick * size];
      S.ball(heap, [x, y, z], [wide, high, wide * 0.92], [of[0][0], of[0][1] * 0.9], 0, 12);
      for (let k = 0; k < bits; k++) {
        const [a, r, t] = [span(0, 6.28), Math.sqrt(span(0, 0.96)) * (1 - long * size * 1.6), span(0, 6.28)];
        const [px, pz] = [x + Math.cos(a) * r * wide, z + Math.sin(a) * r * wide * 0.92];
        const py = y + high * Math.sqrt(1 - r * r) + thick * 0.4;
        S.tube(heap, [px - Math.cos(t) * long, py + span(-0.3, 0.3) * long, pz - Math.sin(t) * long], [px + Math.cos(t) * long, py + span(-0.3, 0.3) * long, pz + Math.sin(t) * long], thick, [of[k % of.length]], id === 'carrots' ? 7 : 5);
      }
    }
    {
      const heap = S.heap();
      for (let k = 0; k < 4; k++) S.box(heap, [0, TOP - 0.03, -0.42 + k * 0.29], [2.95, 0.06, 0.28], [k % 2 ? P.pale : P.straw, 0.86 + 0.05 * (k % 3)]);
      S.box(heap, [0, TOP - 0.14, 0.52], [2.8, 0.16, 0.04], [P.dark, 1]);
      for (const x of [-1.32, 1.32]) for (const z of [-0.44, 0.44]) S.box(heap, [x, (TOP - 0.06) / 2, z], [0.12, TOP - 0.06, 0.12], [P.dark, 1]);
      S.box(heap, [0, 0.22, 0], [2.6, 0.05, 0.86], [P.dark, 0.9]);
      // sacks underneath
      for (const [x, c] of [[-0.9, P.straw], [-0.25, P.pale], [0.85, P.white]]) S.ball(heap, [x, 0.42, 0.06], [0.3, 0.24, 0.26], [c, 0.9], 0, 12);
      FEEDS.forEach((f, i) => {
        const [x, z] = BIN(i);
        const [w, d, t] = [0.37, 0.4, 0.2];
        for (const n of [-1, 1]) {
          S.box(heap, [x, TOP + t / 2, z + n * (d / 2)], [w, t, 0.022], [P.pale, n > 0 ? 1 : 0.8]);
          S.box(heap, [x + n * (w / 2), TOP + t / 2, z], [0.022, t, d], [P.pale, 0.9]);
        }
        pile(heap, f.id, x, TOP + 0.1, z, 0.185, 0.115, { chaff: 60, oats: 80, beet: 50, peas: 70, linseed: 80, carrots: 0 }[f.id]);
        if (f.id === 'carrots') for (let k = 0; k < 22; k++) {
          const [a, px, pz, y] = [span(-0.6, 0.6) + (k % 2 ? 0 : 1.4), x + span(-0.08, 0.08), z + span(-0.09, 0.09), TOP + 0.17 + (k % 5) * 0.014];
          S.tube(heap, [px - Math.cos(a) * 0.075, y, pz - Math.sin(a) * 0.075], [px + Math.cos(a) * 0.075, y + 0.01, pz + Math.sin(a) * 0.075], 0.021, [[P.orange, k % 3 ? 1.05 : 0.9]], 7);
        }
      });
      make(heap);
    }
    // ---------------------------------------------------------------- the scales
    const HIGH = TOP + 0.74; // where the beam turns
    const ARM = 0.43;
    const beam = new THREE.Group();
    beam.position.set(SX, HIGH, SZ);
    const pans = [-1, 1].map(() => new THREE.Group());
    stage.add(beam, ...pans);
    {
      const heap = S.heap();
      S.tube(heap, [SX, TOP, SZ], [SX, TOP + 0.05, SZ], 0.17, [[P.dark, 1]], 16);
      S.tube(heap, [SX, TOP + 0.04, SZ], [SX, HIGH + 0.05, SZ], 0.026, [[P.slate, 1]], 9);
      S.ball(heap, [SX, HIGH + 0.09, SZ], [0.045, 0.05, 0.045], [P.yellow, 1], 0, 10);
      make(heap);
      const arm = S.heap();
      S.tube(arm, [-ARM, 0, 0], [ARM, 0, 0], 0.019, [[P.slate, 1]], 8);
      S.ball(arm, [0, 0, 0.02], [0.045, 0.045, 0.03], [P.yellow, 1], 0, 10);
      S.tube(arm, [0, 0, 0.03], [0, 0.17, 0.03], 0.007, [[P.red, 1]], 5);
      make(arm, beam);
      for (const [i, g] of pans.entries()) {
        const pan = S.heap();
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * 6.283 + 0.5;
          S.tube(pan, [0, 0, 0], [Math.cos(a) * 0.17, -0.5, Math.sin(a) * 0.17], 0.005, [[P.slate, 1]], 4);
        }
        S.tube(pan, [0, -0.515, 0], [0, -0.495, 0], i ? 0.2 : 0.19, [[P.yellow, 0.95]], 18);
        make(pan, g);
      }
    }
    const weights = new THREE.Group();
    pans[0].add(weights);
    const bucket = new THREE.Group();
    stage.add(bucket);
    {
      const heap = S.heap();
      // a rubber bucket, open at the top, and its rim
      const N = 14;
      const ring = (r, y) => Array.from({ length: N }, (_, k) => [Math.cos((k / N) * 6.2832) * r, y, Math.sin((k / N) * 6.2832) * r]);
      const [lo, hi, li, lh] = [ring(0.125, 0), ring(0.165, 0.2), ring(0.115, 0.03), ring(0.152, 0.2)];
      for (let k = 0; k < N; k++) {
        const n = (k + 1) % N;
        const [c, d] = [Math.cos(((k + 0.5) / N) * 6.2832), Math.sin(((k + 0.5) / N) * 6.2832)];
        S.quad(heap, [lo[n], lo[k], hi[k], hi[n]], [c, 0.1, d], [P.teal, 1]);
        S.quad(heap, [li[k], li[n], lh[n], lh[k]], [-c, 0.1, -d], [P.teal, 0.66]);
        S.quad(heap, [hi[n], hi[k], lh[k], lh[n]], [0, 1, 0], [P.teal, 1.1]);
      }
      make(heap, bucket);
    }
    let changing = []; // meshes made again as the bucket and the weights change
    const again = (group, fill) => {
      for (const m of group.children.filter((c) => changing.includes(c))) {
        S.drop(m);
        changing = changing.filter((c) => c !== m);
      }
      const heap = S.heap();
      if (fill(heap) === false) return;
      const m = S.make('wood', heap, group);
      changing.push(m);
      view.paint.scenery([m]);
    };
    const drawWeights = () => again(weights, (heap) => {
      let left = s.card.need.kg;
      const list = [];
      for (const n of [5, 2, 1]) for (; left >= n; left -= n) list.push(n);
      list.forEach((n, i) => {
        const [r, t] = n === 5 ? [0.068, 0.13] : n === 2 ? [0.048, 0.095] : [0.036, 0.07];
        const a = (i / list.length) * 6.283 + 0.6;
        const far = list.length > 1 ? 0.085 : 0;
        const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
        S.tube(heap, [x, -0.495, z], [x, -0.495 + t, z], r, [[P.yellow, 0.95], [P.yellow, 1.05]], 12);
        S.tube(heap, [x, -0.495 + t, z], [x, -0.47 + t, z], r * 0.4, [[P.yellow, 0.85]], 8);
      });
    });
    const drawBucket = () => again(bucket, (heap) => {
      if (!s.bucket.length) return false;
      s.bucket.slice(-5).forEach((id, k, list) => {
        const n = s.bucket.length - list.length + k;
        const r = 0.11 + 0.036 * Math.min(1, (0.03 + n * 0.026) / 0.17);
        pile(heap, id, span(-0.012, 0.012), 0.015 + n * 0.026, span(-0.012, 0.012), r * 0.93, 0.045, k > list.length - 3 ? 34 : 0, 0.62);
      });
      return true;
    });
    const scooper = new THREE.Group();
    stage.add(scooper);
    {
      const heap = S.heap();
      S.tube(heap, [0, 0, -0.06], [0, 0, 0.1], 0.06, [[P.slate, 1.05]], 12);
      S.tube(heap, [0, 0.02, 0.1], [0, 0.05, 0.24], 0.016, [[P.dark, 1]], 7);
      make(heap, scooper);
    }
    const loads = Object.fromEntries(FEEDS.map((f) => {
      const heap = S.heap();
      pile(heap, f.id, 0, 0.02, -0.01, 0.075, 0.06, 20, 0.6);
      return [f.id, make(heap, scooper)];
    }));
    const crumbs = Object.fromEntries(FEEDS.map((f) => {
      const c = S.spray('wood', 16, view.scene, (i) => LOOK[f.id].of[i % LOOK[f.id].of.length]);
      made.push(c.mesh);
      return [f.id, c];
    }));

    // ================================================================ the card and the buttons
    const pips = (k, n, need = n) => h('span', { class: 'hh-pips', style: `--c: ${COLOUR[k]}`, 'aria-label': `${n} of ${need}` }, Array.from({ length: Math.max(n, need) }, (_, i) => h('i', { class: i >= need ? 'is-over' : i < n ? 'is-in' : '' })));
    const tags = {};
    const buttons = FEEDS.map((f, i) => {
      tags[f.id] = h('em');
      return h('button', { type: 'button', class: 'hh-tool hh-feed', 'data-feed': f.id, 'aria-label': `${f.name}: weight ${f.kg}, go ${f.go}, build ${f.build}`, onclick: () => G.mode === 'ride' && add(f.id) },
        h('kbd', {}, String(i + 1)), h('strong', {}, f.name, tags[f.id]), h('span', { class: 'hh-pips' }, KEYS.flatMap((k) => Array.from({ length: f[k] }, () => h('i', { class: 'is-in', style: `--c: ${COLOUR[k]}` })))));
    });
    const press = (label, id, fn) => h('button', { type: 'button', class: 'hh-tool', onclick: () => G.mode === 'ride' && fn() }, h('kbd', {}, id), h('strong', {}, label));
    const undo = press('Take one out', '⌫', () => back());
    const feed = press('Feed it', '↵', () => serve());
    function drawCard() {
      const sum = s.sum();
      const { need } = s.card;
      G.slate(...KEYS.map((k) => h('div', { class: `hh-row${sum[k] === need[k] ? ' is-right' : ''}` }, h('span', {}, NAME[k]), pips(k, sum[k], need[k]))));
      for (const f of FEEDS) {
        const t = s.taste(f.id);
        tags[f.id].textContent = t === 'loves' ? '♥' : t === 'hates' ? '✕' : '';
        tags[f.id].className = t ? `is-${t}` : '';
        tags[f.id].title = t === 'loves' ? 'Its favourite' : t === 'hates' ? 'It will not touch this' : '';
      }
      undo.disabled = !s.bucket.length;
      feed.disabled = !s.bucket.length;
      feed.classList.toggle('is-now', s.right());
    }

    const play = {
      hands: true,
      pad: { stick: 'pointer', b: 'Backspace', y: 'Enter' },
      paused: 'It will not go cold.',
      get s() { return s; },
      get hand() { return hand; },
      get tilt() { return tilt; },
      again: () => ({ fresh: true }),
      leave() {
        stage.removeFromParent();
        for (const m of [...made, ...changing]) S.drop(m);
        changing = [];
        G.bench();
        G.slate();
        for (const a of view.actors) a.mood = a.eyes = null;
      },
    };
    const busy = () => doneFor || serving || !s;
    function add(id) {
      if (busy() || !s.add(id)) return;
      scoop = { id, t: 0 };
      idle = 0;
      changed();
    }
    function back() {
      if (busy()) return;
      const id = s.back();
      if (!id) return;
      idle = 0;
      G.sound.step();
      changed();
      drawBucket();
    }
    function serve() {
      if (busy() || !s.bucket.length) return;
      given = s.serve();
      serving = 0.001;
      scoop = null;
      drawBucketOf(given.bucket);
      idle = munch = 0;
      feels = { good: given.right ? 1 : 0.3, bad: given.hated.length ? 1 : 0 };
      const { kg, go, build } = H.FEEDING.sumOf(given.bucket);
      const { need } = s.cards[s.at - 1];
      const out = [kg !== need.kg && (kg > need.kg ? 'too much of it' : 'not enough of it'), go !== need.go && (go > need.go ? 'too much go' : 'not enough go'), build !== need.build && (build > need.build ? 'too much build' : 'not enough build')].filter(Boolean);
      const what = given.hated.length ? `${given.name} left the ${FEED[given.hated[0]].name.toLowerCase()} in the bucket` : out.length ? `But ${out.join(', and ')}` : given.loved ? 'With its favourite in it, too' : 'To the last scoop';
      G.pop({ badge: given.right ? '✓' : '~', title: given.right ? 'Just what it needed' : given.quality > 0.6 ? 'Near enough' : 'It ate it', note: what, tone: given.right ? 'good' : 'fair' });
      if (given.right) G.sound.mark(9);
    }
    const drawBucketOf = (list) => {
      const keep = s.bucket;
      s.bucket = list;
      drawBucket();
      s.bucket = keep;
    };
    const changed = () => {
      drawCard();
    };
    play.add = add;
    play.back = back;
    play.serve = serve;
    play.begin = ({ horses, seed = 1, fresh = false }) => {
      if (!fresh) start = { horses, seed };
      s = H.feeding(start);
      doneFor = idle = serving = munch = tilt = 0;
      scoop = given = null;
      if (stage.parent !== view.scene) view.scene.add(stage);
      stage.updateMatrixWorld(true);
      view.paint.scenery(made);
      G.sit({ scene: 'yard' });
      G.bench(...buttons, undo, feed);
      undo.parentNode.classList.add('is-feeds');
      next();
    };
    /** The next horse comes up to the bench. */
    function next() {
      const me = s.card.horse;
      const grown = Math.min(1, 0.72 + 0.07 * me.age);
      const at = new V3(1.02, 0, -0.78 - 1.02 * grown).applyMatrix4(stage.matrix);
      view.cast([{ id: me.id, genes: me.genes, seed: me.seed, age: me.age, tack: 'collar', x: at.x, z: at.z, h: Math.atan2(-F.z, F.x) - 0.16, coat: me.coat }]);
      view.actors[0].mood = feel;
      feels = { good: 0, bad: 0 };
      drawWeights();
      drawBucket();
      drawCard();
      place(0);
      camera();
      view.cut = true;
    }
    function camera() {
      const wide = view.three.aspect;
      const tall = clamp(1.25 - wide, 0, 0.8);
      const k = Math.max(1, 1.16 / wide);
      const at = new V3(k > 1.4 ? 0.16 : 0.06, 0, 0).applyMatrix4(stage.matrix);
      view.orbit = { at: [at.x, 0, at.z], far: (3.5 * k) / (1 + tall * 1.25), up: 2.5 + (k - 1) * 1.7, turn: Math.atan2(F.z, F.x), side: 0, look: 1.02 - (k - 1) * 0.3, swing: 0, low: 0, fov: 34 };
    }
    /** What the horse makes of it. */
    function feel(p) {
      const t = view.time;
      const low = serving ? clamp(serving * 2.4) * clamp((3.2 - serving) * 2) : 0;
      p.neck1 += -16 - 17 * low + 10 * feels.bad - 7 * feels.good * (1 - low);
      p.neck2 += -9 - 14 * low + 6 * feels.bad;
      p.head += 3 + (serving && low > 0.6 && !given.hated.length ? Math.sin(t * 11) * 2.5 : 0) + Math.sin(t * 17) * 8 * feels.bad + Math.sin(t * 9) * 5 * feels.good * (1 - low);
      p.ears = lerp(lerp(0.25, 1, feels.good), -1, clamp(feels.bad * 1.6));
      view.actors[0].eyes = low * 0.35;
    }

    // ================================================================ the hand
    const ray = new V3();
    const o = new V3();
    const inv = new THREE.Matrix4();
    /** Which bin is under a place on the screen, or 'bucket', or null. */
    function under(x, y) {
      ray.set(x, y, 0.5).unproject(view.three);
      inv.copy(stage.matrix).invert();
      ray.applyMatrix4(inv);
      o.copy(view.three.position).applyMatrix4(inv);
      ray.sub(o).normalize();
      const t = (TOP + 0.16 - o.y) / ray.y;
      const [px, pz] = [o.x + ray.x * t, o.z + ray.z * t];
      const i = FEEDS.findIndex((_, k) => Math.abs(px - BIN(k)[0]) < 0.21 && Math.abs(pz - BIN(k)[1]) < 0.26);
      return i < 0 ? null : FEEDS[i].id;
    }
    /** Where on the screen a bin is: x and y from -1 to 1. */
    play.spot = (id) => {
      const [x, z] = BIN(FEEDS.findIndex((f) => f.id === id));
      ray.set(x, TOP + 0.16, z).applyMatrix4(stage.matrix).project(view.three);
      return [ray.x, ray.y];
    };
    play.pointer = (kind, x, y) => {
      Object.assign(hand, { x, y, on: true });
      if (kind !== 'down' || busy()) return;
      const id = under(x, y);
      if (id) add(id);
    };
    play.key = (code) => {
      const n = /^(?:Digit|Numpad)([1-6])$/.exec(code);
      if (n) add(FEEDS[n[1] - 1].id);
      else if (code === 'Backspace' || code === 'Digit7') back();
      else if (code === 'Enter' || code === 'Digit8') serve();
    };

    // ================================================================ one step
    /** The beam, the pans and the bucket, for how heavy it is. */
    function place(dt) {
      const load = serving ? 0 : s.sum().kg - (scoop && !scoop.in ? FEED[scoop.id].kg : 0);
      const want = clamp((s.card.need.kg - load) * 0.05, -0.24, 0.24);
      const wob = Math.abs(want - tilt) > 0.004 ? Math.sin(view.time * 7) * 0.012 : 0;
      tilt = dt ? lerp(tilt, want, 1 - Math.exp(-dt * 5)) : want;
      beam.rotation.z = tilt + wob;
      pans.forEach((g, i) => {
        const n = i ? 1 : -1;
        g.position.set(SX + n * Math.cos(tilt + wob) * ARM, HIGH + n * Math.sin(tilt + wob) * ARM, SZ);
      });
      const [bx, by, bz] = [pans[1].position.x, pans[1].position.y - 0.495, SZ];
      const e = serving ? clamp(serving * 2.2) : 0;
      const u = e * e * (3 - 2 * e);
      bucket.position.set(lerp(bx, 0.98, u), lerp(by, TOP, u) + Math.sin(u * Math.PI) * 0.2, lerp(bz, -0.28, u));
    }
    play.step = (dt) => {
      const { horse } = view;
      Object.assign(horse.ask, { speed: 0, turn: 0, rest: false, graze: false, look: 0 });
      horse.step(dt);
      camera();
      idle += dt;
      feels.good = Math.max(0, feels.good - dt * 0.55);
      feels.bad = Math.max(0, feels.bad - dt * 0.6);
      for (const c of Object.values(crumbs)) c.step(dt, () => TOP + 0.01);
      if (scoop) {
        // out of the bin, over, and into the bucket
        scoop.t += dt / 0.46;
        const [x, z] = BIN(FEEDS.findIndex((f) => f.id === scoop.id));
        const t = clamp(scoop.t);
        const e = t * t * (3 - 2 * t);
        const to = bucket.position;
        scooper.position.set(lerp(x, to.x, e), lerp(TOP + 0.2, to.y + 0.34, e) + Math.sin(t * Math.PI) * 0.28, lerp(z, to.z + 0.04, e));
        scooper.rotation.set(t > 0.8 ? -(t - 0.8) * 4.4 : 0, 0, 0);
        if (scoop.t >= 1) {
          scoop.in = true;
          const { id } = scoop;
          ray.set(to.x, to.y + 0.24, to.z).applyMatrix4(stage.matrix);
          for (let k = 0; k < 6; k++) crumbs[id].throw([ray.x, ray.y, ray.z], [span(-0.5, 0.5), span(0.2, 0.9), span(-0.5, 0.5)], span(0.005, 0.011));
          scoop = null;
          drawBucket();
          G.sound.rustle();
          for (const n of s.news.splice(0)) tell(n);
        }
      }
      for (const [id, m] of Object.entries(loads)) m.visible = !!scoop && scoop.id === id;
      scooper.visible = !!scoop;
      if (serving) {
        serving += dt;
        if ((munch -= dt) < 0 && serving > 0.7 && serving < 2.8) {
          munch = 0.34;
          G.sound.brush(0, 0.9);
        }
        if (serving > (s.done ? 2.4 : 3.1)) {
          serving = 0;
          if (s.done) doneFor = 0.001;
          else next();
        }
      }
      place(dt);
      if (doneFor) doneFor += dt;
      if (doneFor > 0.4) results();
    };
    function tell(n) {
      feels = { good: n.taste === 'loves' ? 1 : 0, bad: n.taste === 'hates' ? 1 : 0 };
      if (n.taste === 'hates') G.sound.snort();
      if (!n.first || n.taste === 'eats') return;
      const { name } = s.card;
      if (n.taste === 'loves') G.pop({ badge: '♥', title: `${name} loves ${FEED[n.id].name.toLowerCase()}`, note: 'Remember that', tone: 'good' });
      else G.pop({ badge: '✕', title: `${name} will not touch ${FEED[n.id].name.toLowerCase()}`, note: 'Take it out again', tone: 'fair' });
    }

    play.readouts = () => {
      const { card } = s;
      const now = serving || doneFor ? s.cards[s.at - 1] : card;
      G.card({ name: s.cards.length > 1 ? `${now.name}, ${s.cards.indexOf(now) + 1} of ${s.cards.length}` : now.name, way: now.why });
      const { help } = G.prefs;
      const { say, key } = G;
      const tap = G.touchy();
      if (doneFor || serving) return say('');
      if (s.right()) return tap ? say('feed', 'Just right. Feed it') : say('feed', key('↵'), 'Just right. Feed it');
      if (help === 'none') return say('');
      const off = s.off();
      if (!s.bucket.length && idle < 7) return say('start', tap ? 'Tap a feed. Fill every row, and no square over' : 'Click a feed. Fill every row, and no square over');
      if (s.bucket.some((id) => s.taste(id) === 'hates') && idle > 1) return say('hates', 'It will not eat that.', key('⌫'), 'takes the last one out');
      const over = KEYS.find((k) => off[k] > 0);
      if (over) return say(`over${over}`, `${NAME[over]} is over.`, key('⌫'), 'takes the last one out');
      if (help === 'lots' && idle > 8) {
        const n = s.hint();
        if (n) return n.add ? say(`try${n.add}`, `Try ${FEED[n.add].name.toLowerCase()}`) : say('back', 'That will not come out even. Take one out');
      }
      return say('');
    };

    function results() {
      const right = s.served.filter((x) => x.right).length;
      const all = s.served.length;
      const q = s.quality();
      G.over({ quality: q, fed: s.served }, {
        title: right === all ? 'Every one just right' : right ? 'Clean buckets' : 'Nobody went hungry',
        content: h('div', { class: 'hh-sheet' }, h('p', { class: 'hh-total' }, h('b', {}, `${right} of ${all}`), h('span', {}, right === 1 ? 'bucket was exactly right.' : 'buckets were exactly right.')),
          h('p', { class: 'hh-soft' }, s.served.map((x) => `${x.name}: ${x.hated.length ? `would not eat the ${FEED[x.hated[0]].name.toLowerCase()}` : x.right ? 'spot on' : x.quality > 0.6 ? 'near enough' : 'some way out'}.`).join(' '))),
        buttons: [{ label: 'Three more', primary: true, onClick: () => G.restart({ horses: start.horses, seed: 1 + Math.floor(Math.random() * 1e6) }) }, { label: 'Something else', onClick: G.practice }],
      });
    }
    play.after = () => {
      const at = new V3(0.5, 0, -0.4).applyMatrix4(stage.matrix);
      return { at: [at.x, 0, at.z], far: 5.2, up: 2.1, turn: Math.atan2(F.z, F.x) - 0.2, side: 1.3, look: 1.05, swing: 0.05, low: 1.3 };
    };
    return play;
  };
})();
