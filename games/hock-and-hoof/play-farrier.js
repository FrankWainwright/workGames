// Hock and Hoof: the play for shoeing a foot. The farrier does three and leaves her the fourth: clean it, rasp it level,
// shape the hot shoe on the anvil and nail it on. The rules are in farrier.js; this draws the foot, held up between two
// knees in a leather apron, six times as large as it is.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const FEET = [['left fore', 'fore'], ['right fore', 'fore'], ['left hind', 'hind'], ['right hind', 'hind']];
  H.FEET = FEET;

  H.PLAYS.farrier = (G) => {
    const { view, h } = G;
    const THREE = window.THREE;
    const V3 = THREE.Vector3;
    const P = H.PAINT;
    const { SHOE, MM, RIM, LEVEL, BENDS, TAPS, HEEL } = H.shoeing;
    const K = 0.42; // metres on the screen for each 1 of the sole
    const S = H.Shapes(view.arena.land);
    let me = null;
    let s = null;
    let seed = 1;
    let foot = 0;
    let doneFor = 0;
    let going = 0; // seconds until the next job begins by itself
    let warned = 0;
    let idle = 0;
    let blow = 0; // the hammer coming down: 1 to 0
    let flinch = 0;
    let sound = 0;
    const hand = { x: 0, y: 0, down: false, at: null, was: null };

    // ================================================================ where it is
    // A small stage in the air in front of the barn, tilted so that the evening sun falls on it. Everything on it is
    // written as the sole is seen: x to the right, y towards the toe, z towards the eye.
    const N = new V3(-0.75, 0.62, 0.22).normalize();
    const U = new V3(-N.z, 0, N.x).normalize().multiplyScalar(-1); // to the right on the screen
    if (new V3().crossVectors(N, U).y < 0) U.multiplyScalar(-1);
    const V = new V3().crossVectors(N, U).normalize();
    const C = new V3();
    const stage = new THREE.Group();
    const held = new THREE.Group(); // the foot and the knees
    const anvil = new THREE.Group();
    stage.add(held, anvil);
    const made = [];
    const make = (heap, to, part = 'wood') => {
      const m = S.make(part, heap, to);
      made.push(m);
      return m;
    };
    /** A mesh of quads that is changed while playing: set(i, corners, colour, light). */
    function patches(count, to) {
      const heap = S.heap();
      for (let i = 0; i < count; i++) S.quad(heap, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [0, 0, 1], [0, 1]);
      const m = make(heap, to);
      const { position, normal, form } = m.geometry.attributes;
      for (const a of [position, normal, form]) a.setUsage(THREE.DynamicDrawUsage);
      const [a, b, n] = [new V3(), new V3(), new V3()];
      return {
        mesh: m,
        set(i, q, colour, light = 1) {
          a.set(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]);
          b.set(q[3][0] - q[0][0], q[3][1] - q[0][1], q[3][2] - q[0][2]);
          n.crossVectors(a, b).normalize();
          for (let k = 0; k < 4; k++) {
            position.setXYZ(i * 4 + k, ...q[k]);
            normal.setXYZ(i * 4 + k, n.x, n.y, n.z);
            form.setXY(i * 4 + k, colour, light);
          }
        },
        done() {
          position.needsUpdate = normal.needsUpdate = form.needsUpdate = true;
        },
      };
    }

    // ================================================================ the foot
    const SEG = 56;
    const scaled = (u, k, z) => {
      const [x, y] = s.outline(u);
      return [x * k, y * k, z];
    };
    let rim = null;
    let iron = null;
    let clods = [];
    let nails = [];
    /** The nearest colour of paint to a coat, for the leg behind the hoof. */
    function legColour(genes, n) {
      const c = window.HorseCoats.look(genes, me.age);
      if (c.legs[n] > 0.2) return P.white;
      const at = new THREE.Color(c.points);
      const paints = window.HorsePaint.COLOURS.paint;
      let best = [9, 0];
      for (const i of [P.white, P.dark, P.pale, P.black, P.brick, P.stone, P.straw, P.gloom]) {
        const q = new THREE.Color(paints[i]);
        const d = Math.hypot(q.r - at.r, q.g - at.g, q.b - at.b);
        if (d < best[0]) best = [d, i];
      }
      return best[1];
    }
    function buildFoot() {
      const heap = S.heap();
      const us = Array.from({ length: SEG + 1 }, (_, i) => (i / SEG) * 2 - 1);
      // the sole: a shallow bowl. The last piece closes it across the heels
      const rings = [[0.91, -0.05, 1], [0.74, -0.11, 0.94], [0.52, -0.16, 0.88], [0.27, -0.19, 0.84]];
      const quad = (a, b, c, d, colour, light) => {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const l = Math.hypot(...n) || 1;
        S.quad(heap, [a, b, c, d], n.map((q) => q / l), [colour, light]);
      };
      for (let r = 0; r < rings.length; r++) for (let i = 0; i <= SEG; i++) {
        const [k0, z0, light] = rings[r];
        const [k1, z1] = rings[r + 1] || [0, -0.2];
        const [u, w] = [us[i], us[(i + 1) % (SEG + 1)]];
        quad(scaled(u, k0, z0), scaled(u, k1, z1), scaled(w, k1, z1), scaled(w, k0, z0), P.stone, light);
      }
      // the wall, going away from the eye and in towards the leg
      for (let i = 0; i < SEG; i++) for (const [k0, z0, k1, z1, light] of [[1, 0, 0.93, -0.35, 0.95], [0.93, -0.35, 0.8, -0.9, 0.85]]) quad(scaled(us[i], k0, z0), scaled(us[i + 1], k0, z0), scaled(us[i + 1], k1, z1), scaled(us[i], k1, z1), P.pale, light);
      // the bars, from the heels in towards the middle
      for (const m of [-1, 1]) {
        const [x, y] = s.outline(m);
        S.tube(heap, [x * 0.9, y * 0.94, -0.05], [m * 0.2, -0.2, -0.13], 0.045, [[P.stone, 1]], 7);
      }
      // the frog: a wedge from the heels, with a cleft down it
      const STEPS = 9;
      const slice = (t) => {
        const y = 0.2 - 1.13 * t;
        const w = 0.27 * t ** 0.8;
        return [[-w, y, -0.17], [-w * 0.6, y, 0.02 - 0.1 * (1 - t)], [0, y, -0.035 - 0.07 * (1 - t)], [w * 0.6, y, 0.02 - 0.1 * (1 - t)], [w, y, -0.17]];
      };
      for (let i = 0; i < STEPS; i++) {
        const [a, b] = [slice(i / STEPS), slice((i + 1) / STEPS)];
        for (let k = 0; k < 4; k++) quad(b[k], b[k + 1], a[k + 1], a[k], P.slate, k === 1 || k === 2 ? 0.82 : 1);
      }
      make(heap, held);

      // the leg behind it, and the soft part of the heels
      const leg = S.heap();
      const colour = legColour(me.genes, foot);
      // from the heels down the pastern, out over the fetlock and on up the leg: y, half its width, half its depth, z
      const shape = [[-0.7, 0.6, 0.12, -0.2], [-0.84, 0.72, 0.24, -0.28], [-1.02, 0.7, 0.32, -0.36], [-1.22, 0.58, 0.36, -0.46], [-1.5, 0.5, 0.36, -0.56], [-1.78, 0.54, 0.4, -0.62], [-2.04, 0.62, 0.45, -0.66], [-2.32, 0.6, 0.45, -0.7], [-2.62, 0.48, 0.4, -0.76], [-3.2, 0.43, 0.38, -0.86], [-5.2, 0.43, 0.38, -1.2]];
      const ROUND = 18;
      const point = ([y, w, d, z], k) => [Math.cos((k / ROUND) * Math.PI * 2) * w, y, z + Math.sin((k / ROUND) * Math.PI * 2) * d];
      for (let i = 0; i + 1 < shape.length; i++) for (let k = 0; k < ROUND; k++) {
        const q = [point(shape[i], k), point(shape[i], k + 1), point(shape[i + 1], k + 1), point(shape[i + 1], k)];
        const a = ((k + 0.5) / ROUND) * Math.PI * 2;
        S.quad(leg, q, [Math.cos(a), 0, Math.sin(a)], [colour, 0.97]);
      }
      make(leg, held);

      // two knees in a leather apron
      const lap = S.heap();
      S.box(lap, [0, 2, -1.7], [14, 18, 0.1], [P.slate, 0.8]);
      for (const m of [-1, 1]) {
        S.ball(lap, [m * 1.95, -0.1, -1.05], [1.02, 6.4, 0.95], [P.brick, 0.95], 0, 22);
        for (let y = -3; y < 3; y += 0.17) S.box(lap, [m * 1.62, y, -0.13 - (Math.abs(y + 0.1) / 6.4) ** 2 * 0.9], [0.028, 0.1, 0.03], [P.straw, 1]);
      }
      make(lap, held);

      rim = patches(SEG * 3, held);
      drawRim();
      clods = s.clods.map((c) => {
        const mud = S.heap();
        const rnd = H.dice(seed * 7 + c.i);
        for (let i = 0; i < 9; i++) {
          const a = rnd() * 6.3;
          const r = rnd() * c.r * 0.7;
          const k = c.r * lerp(0.5, 0.85, rnd());
          S.ball(mud, [Math.cos(a) * r, Math.sin(a) * r * 1.25, rnd() * 0.03], [k, k * 1.1, k * 0.6], [rnd() < 0.3 ? P.gloom : P.dark, 1], rnd(), 8);
        }
        for (let i = 0; i < 3; i++) S.tube(mud, [(rnd() - 0.5) * c.r, (rnd() - 0.5) * c.r, 0.09], [(rnd() - 0.5) * c.r * 2.2, (rnd() - 0.5) * c.r * 2.2, 0.13], 0.009, [[P.straw, 1]], 4);
        if (c.stone) S.ball(mud, [0, 0, 0.07], [0.09, 0.075, 0.07], [P.white, 0.92], 0.4, 9);
        const m = make(mud, held);
        m.position.set(c.x, c.y, -0.1);
        return m;
      });

      iron = patches(40 * 5 + 2, stage);
      nails = s.nails.map((n) => {
        const one = S.heap();
        S.tube(one, [0, 0, 0], [0, 0, 0.46], 0.018, [[P.stone, 1]], 6);
        S.box(one, [0, 0, 0.47], [0.075, 0.05, 0.05], [P.slate, 1]);
        const m = make(one, held);
        m.visible = false;
        return m;
      });
    }
    /** The edge of the hoof: chalk on what is too high. */
    function drawRim() {
      for (let i = 0; i < SEG; i++) {
        const [u, w] = [(i / SEG) * 2 - 1, ((i + 1) / SEG) * 2 - 1];
        const height = (v) => {
          const f = ((v + 1) / 2) * (RIM - 1);
          const j = Math.min(RIM - 2, f | 0);
          return 0.012 + Math.max(-1, lerp(s.rim[j], s.rim[j + 1], f - j)) * 0.032;
        };
        const [a, b] = [height(u), height(w)];
        const high = s.rim[Math.round(((u + w) / 2 + 1) / 2 * (RIM - 1))] > LEVEL;
        const top = s.stage === 'pick' ? P.pale : high ? P.blue : P.white;
        rim.set(i * 3, [scaled(u, 1, a), scaled(u, 0.88, a), scaled(w, 0.88, b), scaled(w, 1, b)], top);
        rim.set(i * 3 + 1, [scaled(u, 1, a), scaled(w, 1, b), scaled(w, 0.99, -0.02), scaled(u, 0.99, -0.02)], P.pale, 0.95);
        rim.set(i * 3 + 2, [scaled(u, 0.88, a), scaled(u, 0.88, -0.08), scaled(w, 0.88, -0.08), scaled(w, 0.88, b)], P.stone, 0.8);
      }
      rim.done();
    }

    // ================================================================ the anvil and the shoe
    function buildAnvil() {
      const heap = S.heap();
      S.box(heap, [0, 0, -2.2], [12, 8, 0.1], [P.gloom, 0.9]);
      // its face, its horn to the left, and the stump it stands on
      S.box(heap, [0.55, 0, -0.35], [4.1, 2.75, 0.7], [P.slate, 1]);
      S.ball(heap, [-1.5, 0, -0.42], [1.75, 1.2, 0.42], [P.slate, 0.95], 0, 22);
      S.ball(heap, [0.4, 0, -1.6], [2.9, 2.5, 0.4], [P.dark, 0.95], 0, 22);
      S.box(heap, [2.25, 0.95, 0.002], [0.24, 0.24, 0.02], [P.black, 1]);
      make(heap, anvil);
      const chalk = S.heap();
      for (let i = 0; i < SEG; i++) {
        const [u, w] = [(i / SEG) * 2 - 1, ((i + 1) / SEG) * 2 - 1];
        if (i % 7 === 6) continue; // chalk skips
        S.quad(chalk, [scaled(u, 1.022, 0.012), scaled(u, 0.985, 0.012), scaled(w, 0.985, 0.012), scaled(w, 1.022, 0.012)], [0, 0, 1], [P.white, 1]);
      }
      make(chalk, anvil);
    }
    const HOT = [[0.72, P.yellow], [0.42, P.orange], [0.16, P.red], [-1, P.brick]];
    /** The shoe, as it is bent now. z: how high it lies. */
    function drawIron(z, colour, crease) {
      const n = 40;
      const at = (u, k, lift) => {
        const [x, y] = s.outline(u);
        const r = Math.hypot(x, y);
        const q = (r + s.bend(u) / MM - SHOE * k) / r;
        return [x * q, y * q, z + lift];
      };
      const T = 0.085;
      for (let i = 0; i < n; i++) {
        const [u, w] = [(i / n) * 2 - 1, ((i + 1) / n) * 2 - 1];
        iron.set(i * 5, [at(u, 0, T), at(u, 1, T), at(w, 1, T), at(w, 0, T)], colour);
        iron.set(i * 5 + 1, [at(u, 0, T), at(w, 0, T), at(w, 0, 0), at(u, 0, 0)], colour, 0.85);
        iron.set(i * 5 + 2, [at(u, 1, T), at(u, 1, 0), at(w, 1, 0), at(w, 1, T)], colour, 0.8);
        // the crease the nails go in, but for the toe and the heels
        const m = Math.abs((u + w) / 2);
        const c = m > 0.2 && m < 0.8;
        iron.set(i * 5 + 3, [at(u, 0.32, T + 0.004), at(u, c ? 0.55 : 0.32, T + 0.004), at(w, c ? 0.55 : 0.32, T + 0.004), at(w, 0.32, T + 0.004)], crease, 0.9);
        const hole = H.shoeing.NAILS.some((v) => Math.abs(v - (u + w) / 2) < 0.026);
        iron.set(i * 5 + 4, [at(u, 0.34, T + 0.008), at(u, hole ? 0.53 : 0.34, T + 0.008), at(w, hole ? 0.53 : 0.34, T + 0.008), at(w, 0.34, T + 0.008)], P.black);
      }
      iron.set(n * 5, [at(-1, 0, T), at(-1, 0, 0), at(-1, 1, 0), at(-1, 1, T)], colour, 0.8);
      iron.set(n * 5 + 1, [at(1, 0, T), at(1, 1, T), at(1, 1, 0), at(1, 0, 0)], colour, 0.8);
      iron.done();
    }
    /** Where the middle of the iron is, at u. */
    const onIron = (u, k = 0.45) => {
      const [x, y] = s.outline(u);
      const r = Math.hypot(x, y);
      const q = (r + s.bend(u) / MM - SHOE * k) / r;
      return [x * q, y * q];
    };

    // ================================================================ tools
    const tools = {};
    {
      const pick = S.heap();
      S.tube(pick, [0, 0, 0], [0.03, -0.05, 0.24], 0.022, [[P.stone, 1]], 7);
      S.tube(pick, [0.03, -0.05, 0.24], [0.3, -0.42, 0.42], 0.028, [[P.stone, 1]], 7);
      S.tube(pick, [0.3, -0.42, 0.42], [0.86, -1.18, 0.62], 0.075, [[P.green, 1], [P.green, 1], [P.straw, 1], [P.green, 1]], 10);
      tools.pick = make(pick, stage);
      const rasp = S.heap();
      S.box(rasp, [0, 0, 0.035], [0.27, 1.5, 0.06], [P.slate, 1]);
      for (let y = -0.68; y < 0.7; y += 0.085) S.box(rasp, [0, y, 0.069], [0.23, 0.02, 0.006], [P.stone, 1]);
      S.tube(rasp, [0, -0.75, 0.04], [0, -1.3, 0.1], 0.06, [[P.pale, 1]], 8);
      tools.trim = make(rasp, stage);
      const hammer = S.heap();
      S.box(hammer, [0, 0, 0.17], [0.23, 0.23, 0.34], [P.slate, 1]);
      S.box(hammer, [0, 0, 0.02], [0.27, 0.27, 0.05], [P.stone, 1]);
      S.tube(hammer, [0, 0, 0.24], [1.0, -1.35, 0.5], 0.052, [[P.pale, 1]], 9);
      tools.fit = make(hammer, stage);
      const light = S.heap();
      S.box(light, [0, 0, 0.11], [0.15, 0.15, 0.22], [P.slate, 1]);
      S.tube(light, [0, 0, 0.15], [0.75, -1.05, 0.4], 0.038, [[P.pale, 1]], 9);
      tools.nail = make(light, stage);
    }
    const chalkMark = (() => {
      const heap = S.heap();
      for (const a of [0.8, -0.8]) S.tube(heap, [-0.07, -0.07 * Math.sign(a), 0.02], [0.07, 0.07 * Math.sign(a), 0.02], 0.014, [[P.white, 1]], 5);
      return make(heap, stage);
    })();
    const bits = S.spray('wood', 80, view.scene, (i) => [[P.dark, P.gloom, P.white, P.stone][i % 4], 1]);
    const sparks = S.spray('wood', 60, view.scene, (i) => [i % 2 ? P.yellow : P.orange, 1]);
    made.push(bits.mesh, sparks.mesh);

    // ================================================================ buttons
    const press = (label, id, fn) => h('button', { type: 'button', class: 'hh-tool', onclick: () => G.mode === 'ride' && fn() }, h('kbd', {}, id), h('strong', {}, label));
    const fire = press('Back in the fire', '1', () => s.reheat());
    const on = press('Next', '2', () => next());
    const NAMES = { pick: 'Clean the foot', trim: 'Rasp it level', fit: 'Shape the shoe', nail: 'Nail it on', done: 'Done' };

    const play = {
      hands: true,
      pad: { stick: 'pointer', x: 'Space', b: 'Digit1', y: 'Digit2' },
      paused: 'Three feet are done, and this one can wait.',
      get s() { return s; },
      get foot() { return foot; },
      again: () => ({ fresh: true }),
      leave() {
        clear();
        for (const m of made.splice(0)) S.drop(m);
        stage.removeFromParent();
        G.bench();
        for (const a of view.actors) a.mood = null;
      },
    };
    const kept = made.length; // the tools stay; the foot is made new for each horse
    function clear() {
      for (const m of made.splice(kept)) S.drop(m);
      clods = [];
      nails = [];
    }
    play.begin = ({ horse, seed: n, foot: f = 0, fresh = false }) => {
      if (!fresh) {
        me = horse;
        seed = n;
        foot = f;
      }
      clear();
      s = H.shoeing({ foot: FEET[foot][1], trust: me.trust }, { seed });
      doneFor = going = warned = idle = blow = flinch = 0;
      Object.assign(hand, { down: false, at: null, was: null });
      const place = view.barn.stall(0).out;
      view.cast([{ id: me.id, genes: me.genes, seed: me.seed, age: me.age, tack: 'collar', x: place.x - 0.6, z: place.z, h: -Math.PI / 2, coat: me.coat }]);
      C.set(place.x - 5, 3.2, place.z + 9);
      if (stage.parent !== view.scene) view.scene.add(stage);
      stage.matrixAutoUpdate = false;
      stage.visible = true;
      stage.matrix.makeBasis(U, V, N).scale(new V3(K, K, K)).setPosition(C);
      stage.updateMatrixWorld(true);
      buildFoot();
      buildAnvil();
      view.paint.scenery(made);
      G.sit({ scene: 'yard' });
      G.bench(fire, on);
      enter();
      view.cut = true;
    };
    /** Set out what the job in hand needs. */
    function enter() {
      const { stage: now } = s;
      held.visible = now !== 'fit';
      anvil.visible = now === 'fit';
      fire.hidden = now !== 'fit';
      idle = going = 0;
      hand.was = null;
      if (now === 'trim' || now === 'pick') drawRim();
      const i = H.shoeing.STAGES.indexOf(now);
      const after = H.shoeing.STAGES[i + 1];
      on.querySelector('strong').textContent = after ? `Next: ${NAMES[after].toLowerCase()}` : 'Done';
      view.cut = true;
    }
    function next() {
      if (doneFor) return;
      s.next();
      if (s.stage === 'done') doneFor = 0.001;
      else enter();
    }
    play.next = next;
    play.after = () => {
      stage.visible = false;
      return { far: view.three.aspect < 1 ? 5 : 8.6, up: 1.5, turn: Math.PI, side: 2.1, look: 1.15, swing: 0.05, low: 2.3 };
    };

    // ================================================================ the camera and the hand
    const eye = new V3();
    function camera(dt) {
      // straight over the foot; for the nails from lower down, so that one can be seen standing
      const want = s.stage === 'nail' ? 0.72 : s.stage === 'fit' ? 0.18 : 0.1;
      camera.tilt = view.cut || camera.tilt === undefined ? want : lerp(camera.tilt, want, 1 - Math.exp(-dt * 4));
      const tall = clamp(1.25 - view.three.aspect, 0, 0.8);
      const far = 2.75 * (1 + tall * 1.25);
      eye.copy(N).multiplyScalar(Math.cos(camera.tilt)).addScaledVector(V, -Math.sin(camera.tilt)).multiplyScalar(far);
      const low = 0.14; // the buttons are at the foot of the screen
      view.orbit = {
        at: [C.x - V.x * low, C.y - V.y * low, C.z - V.z * low], turn: Math.atan2(eye.z, eye.x), far: Math.hypot(eye.x, eye.z) / (1 + tall * 1.25), up: eye.y,
        side: 0, look: 1e-6, swing: 0, low: 0, fov: 30, // look: 0 would mean the usual height
      };
    }
    const ray = new V3();
    /** The place on the sole under a place on the screen. z: how far above it. */
    function under(x, y, z = 0) {
      const { three } = view;
      ray.set(x, y, 0.5).unproject(three).sub(three.position).normalize();
      const t = (z * K - eye.copy(three.position).sub(C).dot(N)) / ray.dot(N);
      ray.multiplyScalar(t).add(three.position).sub(C);
      return [ray.dot(U) / K, ray.dot(V) / K];
    }
    /** Where on the screen a place on the sole is: x and y from -1 to 1. */
    play.spot = ([x, y], z = 0) => {
      ray.copy(C).addScaledVector(U, x * K).addScaledVector(V, y * K).addScaledVector(N, z * K).project(view.three);
      return [ray.x, ray.y];
    };
    play.pointer = (kind, x, y) => {
      hand.x = x;
      hand.y = y;
      if (kind === 'up') {
        hand.down = false;
        hand.was = null;
      }
      if (kind !== 'down' || doneFor) return;
      hand.down = true;
      hand.at = under(x, y);
      hand.was = null;
      hit();
    };
    function hit() {
      if (s.stage === 'fit' && !s.fire) {
        s.strike(hand.at);
        blow = 1;
        idle = 0;
      } else if (s.stage === 'nail') {
        s.tap();
        blow = 1;
        idle = 0;
      }
    }
    play.key = (code) => {
      if (code === 'Digit1' && s.stage === 'fit') s.reheat();
      else if (code === 'Digit2' || code === 'Enter') next();
      else if (code === 'Space' && s.stage === 'nail') hit();
      else if (code === 'Space' && s.stage === 'fit') s.reheat();
    };

    // ================================================================ one step
    const world = ([x, y], z = 0) => [C.x + (U.x * x + V.x * y + N.x * z) * K, C.y + (U.y * x + V.y * y + N.y * z) * K, C.z + (U.z * x + V.z * y + N.z * z) * K];
    const fling = (from, at, n, speed, size) => {
      for (let i = 0; i < n; i++) {
        const v = [(Math.random() - 0.5) * 2, (Math.random() - 0.2) * 2, 0.6 + Math.random()].map((q) => q * speed);
        from.throw(world(at, 0.15), [0, 1, 2].map((k) => { const a = ['x', 'y', 'z'][k]; return U[a] * v[0] + V[a] * v[1] + N[a] * v[2]; }), size * (0.6 + Math.random()));
      }
    };
    play.step = (dt) => {
      const { horse } = view;
      Object.assign(horse.ask, { speed: 0, turn: 0, rest: true, graze: false, look: 0 });
      horse.step(dt);
      if (doneFor && stage.visible === false) return;
      idle += dt;
      camera(dt);
      hand.at = under(hand.x, hand.y);
      if (hand.down && !doneFor) {
        if (hand.was) {
          const far = Math.hypot(hand.at[0] - hand.was[0], hand.at[1] - hand.was[1]);
          if (s.stage === 'pick') s.pick(hand.was, hand.at, dt);
          if (s.stage === 'trim') {
            const before = s.rim.reduce((a, b) => a + b, 0);
            s.rasp(hand.was, hand.at);
            const off = before - s.rim.reduce((a, b) => a + b, 0);
            if (off > 0.01) {
              drawRim();
              if (Math.random() < off * 2) fling(bits, hand.at, 1, 0.5, 0.008);
            }
          }
          if (far > 0.01) idle = 0;
          if ((sound -= dt) < 0 && far > 0.02) {
            sound = 0.11;
            G.sound.brush(1, clamp(far / dt / 2, 0.5, 3));
          }
        }
        hand.was = hand.at;
      } else hand.was = null;
      s.step(dt);
      for (const n of s.news.splice(0)) tell(n);
      flinch = Math.max(0, flinch - dt * 2.4);
      held.position.set(Math.sin(view.time * 41) * 0.05 * flinch, 0.1 * flinch, 0);
      held.updateMatrixWorld(true);
      draw(dt);
      bits.step(dt);
      sparks.step(dt);
      if (doneFor) {
        if ((doneFor += dt) > 1) results();
      } else if (s.ready()) {
        if ((going += dt) > 0.9) next();
      } else going = 0;
    };
    function draw(dt) {
      const { stage: now } = s;
      clods.forEach((m, i) => {
        const c = s.clods[i];
        m.visible = now === 'pick' && c.left > 0;
        const k = 0.45 + 0.55 * c.left;
        m.scale.set(k, k, k);
      });
      iron.mesh.visible = now === 'fit' || now === 'nail';
      if (now === 'fit') {
        const [, colour] = HOT.find(([v]) => s.heat > v);
        drawIron(0.012, s.fire ? P.dark : colour, s.heat > 0.42 && !s.fire ? P.red : P.black);
        iron.mesh.visible = !s.fire; // it is in the fire
      } else if (now === 'nail') drawIron(0.045, P.slate, P.gloom);
      nails.forEach((m, i) => {
        const n = s.nails[i];
        m.visible = now === 'nail' && i <= s.at;
        const [x, y] = onIron(n.u);
        const deep = clamp(n.in / TAPS);
        m.position.set(x, y, 0.13 - 0.46 * deep);
        m.rotation.set(0, i === s.at ? s.lean() * (1 - 0.25 * n.in) : 0, 0);
      });
      // what is in her hand
      blow = Math.max(0, blow - dt * 5.5);
      for (const id in tools) tools[id].visible = id === now && !doneFor && !(id === 'fit' && s.fire);
      const t = tools[now];
      if (t && hand.at) {
        const [x, y] = hand.at;
        if (now === 'trim') {
          // the rasp lies along the edge
          const a = Math.atan2(x, y);
          t.position.set(x, y, 0.1 + (hand.down ? 0 : 0.18));
          t.rotation.set(0, 0, -a + 1.15);
        } else if (now === 'pick') t.position.set(x, y, hand.down ? 0 : 0.2);
        else {
          const high = now === 'nail' ? 0.34 : 0.55;
          const up = blow ? Math.sin(Math.min(1, (1 - blow) * 1.6) * Math.PI * 0.5) * high : high;
          const n = now === 'nail' ? s.nails[s.at] : null;
          if (n) {
            // the light hammer hangs over the nail, wherever the mouse is
            const [nx, ny] = onIron(n.u);
            t.position.set(nx, ny, 0.62 - 0.46 * (n.in / TAPS) + up);
          } else t.position.set(x, y, 0.11 + up);
        }
      }
      const tip = now === 'fit' && !s.fire && !doneFor && G.prefs.help !== 'none' && (G.prefs.help === 'lots' || s.struck < 3 || idle > 3) ? s.advice() : null;
      chalkMark.visible = !!tip;
      if (tip) {
        const [x, y] = onIron(tip.u, tip.from === 'outside' ? -0.75 : 1.75);
        chalkMark.position.set(x, y, 0.02);
        chalkMark.scale.setScalar(1 + 0.22 * Math.sin(view.time * 6));
      }
    }
    const SORE = { frog: ['Not there', 'The grey wedge is soft, like the quick of a nail'], short: ['Too much', 'That bit was level already'] };
    function tell(n) {
      if (n.kind === 'out') {
        fling(bits, [n.clod.x, n.clod.y], 9, 0.8, 0.014);
        G.sound.mark(7);
        if (n.clod.stone) G.pop({ badge: '✓', title: 'A stone', note: 'That must feel better', tone: 'good' });
      } else if (n.kind === 'sore') {
        flinch = 1;
        G.sound.snort();
        const [title, note] = SORE[n.why];
        G.pop({ badge: '!', title, note, tone: 'poor' });
      } else if (n.kind === 'struck') {
        G.sound.anvil(n.soft);
        fling(sparks, onIron(n.u), Math.round(3 + 9 * n.soft), 1.1, 0.009);
      } else if (n.kind === 'miss') G.sound.anvil(0);
      else if (n.kind === 'fire') G.sound.fire();
      else if (n.kind === 'tap') G.sound.nail(n.deep);
      else if (n.kind === 'bent') {
        G.sound.nail(-1);
        G.pop({ badge: '!', title: 'Bent', note: 'Hit when it stands straight', tone: 'fair' });
      } else if (n.kind === 'level' || n.kind === 'fits') {
        G.sound.mark(9);
        G.pop({ badge: '✓', title: n.kind === 'level' ? 'Level' : 'It fits', note: n.kind === 'level' ? 'All the way round' : `${s.struck} blows`, tone: 'good' });
      }
    }

    const pct = (v) => `${Math.round(v * 100)}%`;
    const step = () => H.shoeing.STAGES.indexOf(s.stage) + 1;
    play.readouts = (dt) => {
      if ((warned -= dt) > 0) return;
      warned = 0.1;
      const { stage: now } = s;
      const far = {
        pick: () => `${s.clods.filter((c) => c.left <= 0).length} of ${s.clods.length} lumps out`, trim: () => `${pct(s.level())} level`,
        fit: () => `${pct(s.fits())} of the shoe fits`, nail: () => `${s.at} of ${s.nails.length} nails in`, done: () => 'All done',
      }[now]();
      const mood = s.away ? 'It has had enough for a moment' : s.mood < -0.25 ? 'Its ears are going back' : s.mood > 0.3 ? 'It is half asleep' : 'It stands quietly';
      G.card({ name: `${me.name}, ${FEET[foot][0]}`, way: `${Math.min(4, step())} of 4. ${NAMES[now]}: ${far}`, next: mood });
      on.setAttribute('aria-pressed', String(s.ready()));
      const { help } = G.prefs;
      const { say, key } = G;
      const tap = G.touchy();
      if (doneFor) return say('done', 'There. Four sound feet');
      if (s.away) return say('away', 'Let it have its foot back for a moment');
      if (s.ready()) return say('ready', 'Good');
      if (help === 'none') return say('');
      if (now === 'pick') return say('pick', 'Scrape the mud out from the heel towards the toe. Not on the grey wedge');
      if (now === 'trim') return say('trim', `${tap ? 'Rub' : 'Hold and rub'} along the blue until it is gone. Leave the white alone`);
      if (now === 'fit') {
        if (s.fire) return say('fire', 'Wait until it glows');
        if (s.heat < 0.3) return say('cold', key(tap ? 'Back in the fire' : '1'), tap ? '' : 'It is too cold to bend. Back in the fire');
        const a = s.advice();
        if (a && (s.struck < 3 || idle > 3 || help === 'lots')) return say(`fit${a.from}`, a.from === 'outside' ? 'Outside the chalk: hit it from outside. Work from the toe back' : 'Inside the chalk: hit it from inside. Work from the toe back');
        return say('');
      }
      if (now === 'nail') return s.at < 2 || idle > 4 || help === 'lots' ? say('nail', `${tap ? 'Tap' : 'Click'} when the nail stands straight`) : say('');
      return say('');
    };

    function results() {
      const m = s.marks();
      const q = s.quality();
      const row = (name, v) => h('div', { class: 'hh-stat' }, h('span', {}, name), G.bar(v), h('b', {}, pct(v)));
      G.over({ quality: q, foot }, {
        title: q > 0.93 ? 'As good as the farrier' : q > 0.7 ? 'Sound work' : 'It will stay on',
        content: h(
          'div',
          { class: 'hh-sheet' },
          h('p', { class: 'hh-total' }, h('b', {}, pct(q)), h('span', {}, `${me.name}'s ${FEET[foot][0]}. `, h('br'), s.sore ? `It flinched ${s.sore > 1 ? `${s.sore} times` : 'once'}, which costs a little.` : 'The farrier did the other three.')),
          h('div', { class: 'hh-stats is-born' }, row('Clean', m.pick), row('Level', m.trim), row('Fit', m.fit), row('Nails', m.nail)),
        ),
        buttons: [
          { label: 'Another foot', primary: true, onClick: () => ((foot = (foot + 1) % 4), seed++, G.restart(play.again())) },
          { label: 'Do something else', onClick: G.practice },
        ],
      });
    }
    return play;
  };
})();
