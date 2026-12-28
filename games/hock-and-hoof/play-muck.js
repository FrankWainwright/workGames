// Hock and Hoof: the play for mucking out. The horse waits outside and looks over the wall; the fork goes where the mouse is.
// The rules are in muck.js; this draws the stall, cut open at the front, out in the yard.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  H.HOW = H.HOW || {};
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  H.HOW.muck = {
    title: 'Mucking out', short: 'Mucking out', group: 'Care',
    practice: ['Pick up the fork', 'Get the dirty straw into the barrow and leave the clean. The fork lifts six squares at a time, and there is only just room enough.'],
    rows: ({ row, h, touch }) => [
      h('p', {}, touch ? 'Slide a finger to where the fork should go, and let go to lift.' : 'Click where the fork should go in. It always lifts six squares: three long and two wide.'),
      row(['1'], 'Turn the fork'),
      row(['2'], 'Put the last forkful back, as often as you like'),
      h('p', {}, 'The barrow only has room for one forkful more than it takes. Get all of the dark squares, and as little clean straw as you can.'),
      h('p', {}, 'Then shake out what is left, with a fresh armful, until it lies even. A good bed means a cleaner horse in the morning.'),
    ],
  };

  H.PLAYS.muck = (G) => {
    const { view, h } = G;
    const THREE = window.THREE;
    const V3 = THREE.Vector3;
    const P = H.PAINT;
    const { NX, NY, CLEAN, DUNG, WET, EMPTY, FORK } = H.MUCK;
    const S = H.Shapes(view.arena.land);
    const { span } = view.arena.land;
    const Q = 0.34; // metres along a square
    const [HX, HZ] = [(NX / 2) * Q, (NY / 2) * Q];
    let me = null;
    let s = null;
    let seed = 1;
    let turned = false;
    let doneFor = 0;
    let idle = 0;
    let sound = 0;
    let swing = null; // a forkful on its way to the barrow: { from, load, t }
    let shake = 0; // the horse says something: 1 to 0
    const hand = { x: 0, y: 0, on: false, down: false, at: [NX / 2, NY / 2], was: null };

    // ================================================================ where it is: x to the right, y up, z towards the camera
    const F = new V3(-0.956, 0, 0.292).normalize();
    const U = new V3().crossVectors(new V3(0, 1, 0), F).normalize();
    const stage = new THREE.Group();
    stage.matrixAutoUpdate = false;
    const C = new V3(40.6, 0.02, -4.4);
    stage.matrix.makeBasis(U, new V3(0, 1, 0), F).setPosition(C);
    const made = [];
    const make = (heap, to = stage, part = 'wood') => {
      const m = S.make(part, heap, to);
      made.push(m);
      return m;
    };
    const X = (i) => i * Q - HX;
    const Z = (j) => j * Q - HZ;

    // ---------------------------------------------------------------- the stall
    {
      const heap = S.heap();
      S.box(heap, [0, 0.005, 0], [HX * 2 + 0.3, 0.05, HZ * 2 + 0.3], [P.slate, 0.9]);
      // brick below, boards above, on three sides
      const wall = (x, z, long, turn) => {
        const [c, n] = turn ? [0, 1] : [1, 0];
        S.box(heap, [x, 0.28, z], [c ? long : 0.16, 0.56, n ? long : 0.16], [P.brick, 0.95]);
        const count = Math.round(long / 0.3);
        for (let k = 0; k < count; k++) {
          const at = ((k + 0.5) / count - 0.5) * long;
          S.box(heap, [x + c * at, 0.82, z + n * at], [c ? long / count - 0.015 : 0.09, 0.56, n ? long / count - 0.015 : 0.09], [k % 3 === 1 ? P.straw : P.pale, 0.86 + 0.1 * (k % 2)]);
        }
        S.box(heap, [x, 1.13, z], [c ? long + 0.1 : 0.2, 0.08, n ? long + 0.1 : 0.2], [P.dark, 1]);
      };
      wall(0, -HZ - 0.1, HX * 2 + 0.4, false);
      wall(-HX - 0.1, 0.02, HZ * 2 + 0.3, true);
      wall(HX + 0.1, 0.02, HZ * 2 + 0.3, true);
      for (const x of [-1, 1]) S.box(heap, [x * (HX + 0.1), 0.66, HZ + 0.22], [0.24, 1.32, 0.24], [P.dark, 1]);
      make(heap);
    }
    const bucket = new THREE.Group();
    stage.add(bucket);
    {
      const heap = S.heap();
      S.tube(heap, [0, 0, 0], [0, 0.34, 0], 0.2, [[P.blue, 1], [P.blue, 0.94], [P.blue, 1]], 14);
      S.tube(heap, [0, 0.31, 0], [0, 0.36, 0], 0.225, [[P.white, 1]], 14);
      S.tube(heap, [0, 0.352, 0], [0, 0.365, 0], 0.185, [[P.teal, 0.8]], 14);
      S.ball(heap, [0.33, 0.1, 0.3], [0.13, 0.11, 0.13], [P.red, 0.9], 0, 12); // a lick of salt
      make(heap, bucket);
    }
    // ---------------------------------------------------------------- the barrow, with room for so many heaps
    const barrow = new THREE.Group();
    barrow.position.set(1.72, 0, HZ + 0.86);
    barrow.rotation.y = 0.35;
    stage.add(barrow);
    const heaps = [];
    {
      const heap = S.heap();
      const side = (z, n) => S.quad(heap, n > 0 ? [[-0.42, 0.3, z * 0.7], [0.44, 0.3, z * 0.7], [0.62, 0.62, z], [-0.6, 0.62, z]] : [[-0.6, 0.62, z], [0.62, 0.62, z], [0.44, 0.3, z * 0.7], [-0.42, 0.3, z * 0.7]], [0, 0.25, n], [P.green, 0.96]);
      for (const [z, n] of [[0.34, 1], [-0.34, -1], [0.325, -1], [-0.325, 1]]) side(z, n);
      for (const [x0, x1, n] of [[-0.42, -0.6, -1], [0.44, 0.62, 1], [-0.41, -0.585, 1], [0.43, 0.605, -1]]) {
        const q = [[x0, 0.3, -0.24], [x0, 0.3, 0.24], [x1, 0.62, 0.34], [x1, 0.62, -0.34]];
        S.quad(heap, n < 0 ? q : [q[1], q[0], q[3], q[2]], [n, 0.3, 0], [P.green, 0.9]);
      }
      S.box(heap, [0.01, 0.3, 0], [0.88, 0.03, 0.5], [P.gloom, 0.6]);
      for (const z of [-0.27, 0.27]) {
        S.tube(heap, [-1.15, 0.52, z], [0.72, 0.22, z * 0.4], 0.024, [[P.dark, 1]], 7);
        S.tube(heap, [-0.36, 0.34, z], [-0.42, 0, z], 0.022, [[P.black, 1]], 6);
      }
      S.tube(heap, [0.72, 0.2, -0.05], [0.72, 0.2, 0.05], 0.2, [[P.black, 1]], 16);
      S.tube(heap, [0.72, 0.2, -0.056], [0.72, 0.2, 0.056], 0.11, [[P.red, 1]], 12);
      make(heap, barrow);
      for (let n = 0; n < 9; n++) {
        const pile = S.heap();
        const up = 0.36 + n * 0.075;
        const wide = 1 - Math.max(0, n - 4) * 0.13;
        for (let k = 0; k < 15; k++) S.ball(pile, [span(-0.42, 0.42) * wide, up + span(-0.02, 0.05), span(-0.24, 0.24) * wide], [0.13, 0.07, 0.1], [k % 3 ? P.pale : P.dark, 0.9], 0, 8);
        for (let k = 0; k < 44; k++) {
          const [x, z, a] = [span(-0.5, 0.5) * wide, span(-0.27, 0.27) * wide, span(0, 6.28)];
          const l = span(0.07, 0.15);
          const [dx, dz] = [Math.cos(a) * l, Math.sin(a) * l];
          S.tube(pile, [x - dx, up + 0.05 + span(0, 0.07), z - dz], [x + dx, up + 0.05 + span(0, 0.07), z + dz], 0.008, [[k % 2 ? P.straw : P.pale, 1]], 4);
        }
        const m = make(pile, barrow);
        m.visible = false;
        heaps.push(m);
      }
    }
    // ---------------------------------------------------------------- straw: a soft surface, and stalks lying on it
    const FINE = 3;
    const [WX, WY] = [NX * FINE, NY * FINE];
    const bed = S.patches('wood', WX * WY, stage);
    const STALKS = 24;
    const stalks = S.patches('wood', NX * NY * STALKS, stage);
    made.push(bed.mesh, stalks.mesh);
    const lie = Array.from({ length: NX * NY * STALKS }, () => ({ x: span(0.02, 0.98), y: span(0.02, 0.98), a: span(0, 6.28), l: span(0.07, 0.15), tip: span(-0.03, 0.05), tone: span(0, 1) }));
    const lumps = Array.from({ length: (WX + 1) * (WY + 1) }, () => span(-0.018, 0.03));
    const dung = [];
    for (let k = 0; k < NX * NY; k++) {
      const heap = S.heap();
      for (let n = 0; n < 7; n++) S.ball(heap, [span(-0.1, 0.1), 0.17 + (n > 4 ? 0.05 : 0) + span(0, 0.02), span(-0.1, 0.1)], [0.06, 0.048, 0.056], [n % 2 ? P.gloom : P.dark, span(0.7, 0.9)], span(-0.3, 0.3), 7);
      dung.push(heap);
    }
    let balls = [];
    /** How deep the straw is at a place, in squares. */
    const deep = (x, y) => {
      const [i, j] = [clamp(x - 0.5, 0, NX - 1), clamp(y - 0.5, 0, NY - 1)];
      const [a, b] = [Math.floor(i), Math.floor(j)];
      const [u, v] = [i - a, j - b];
      const at = (p, q) => s.straw[Math.min(NY - 1, q) * NX + Math.min(NX - 1, p)];
      return lerp(lerp(at(a, b), at(a + 1, b), u), lerp(at(a, b + 1), at(a + 1, b + 1), u), v);
    };
    const high = (d) => 0.03 + 0.1 * Math.min(1, d) + 0.11 * Math.max(0, d - 1) ** 0.8;
    const state = (k) => s.cells[k];
    function drawStraw() {
      const hidden = [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]];
      const loose = s.stage !== 'fork';
      const Y = (a, b) => high(deep(a / FINE, b / FINE)) + lumps[b * (WX + 1) + a];
      for (let b = 0; b < WY; b++) for (let a = 0; a < WX; a++) {
        const k = Math.floor(b / FINE) * NX + Math.floor(a / FINE);
        const n = b * WX + a;
        const c = state(k);
        const thin = s.straw[k] < 0.09;
        if (s.shut.has(k) || thin) {
          bed.set(n, hidden, 0);
          continue;
        }
        const p = (u, v) => [X(u / FINE), Y(u, v), Z(v / FINE)];
        const wet = c === WET || c === DUNG;
        // a square that is dirty has its own dark straw, right up to its edge
        bed.set(n, [p(a, b + 1), p(a + 1, b + 1), p(a + 1, b), p(a, b)], wet ? P.dark : loose && s.straw[k] < 0.35 ? P.pale : P.straw, wet ? 0.92 : 0.8 + 0.07 * ((a * 7 + b * 13) % 3));
      }
      lie.forEach((q, n) => {
        const k = Math.floor(n / STALKS);
        const [i, j] = [k % NX, Math.floor(k / NX)];
        const c = state(k);
        const much = s.straw[k];
        if (s.shut.has(k) || much * STALKS * 1.3 < n % STALKS) return void stalks.set(n, hidden, 0);
        const [x, z] = [X(i + q.x), Z(j + q.y)];
        const y = high(deep(i + q.x, j + q.y)) + 0.02 + q.tone * 0.02;
        const [dx, dz] = [Math.cos(q.a) * q.l, Math.sin(q.a) * q.l];
        const [nx, nz] = [-Math.sin(q.a) * 0.0085, Math.cos(q.a) * 0.0085];
        const wet = c === WET || c === DUNG;
        stalks.set(n, [[x - dx - nx, y, z - dz - nz], [x - dx + nx, y, z - dz + nz], [x + dx + nx, y + q.tip, z + dz + nz], [x + dx - nx, y + q.tip, z + dz - nz]], wet ? (q.tone > 0.45 ? P.dark : P.pale) : q.tone > 0.8 ? P.pale : q.tone > 0.45 ? P.yellow : P.straw, wet ? 0.85 : 1);
      });
      bed.done();
      stalks.done();
      balls.forEach((m, k) => m && (m.visible = state(k) === DUNG));
    }

    // ---------------------------------------------------------------- the fork, and the squares it would lift
    const fork = new THREE.Group();
    stage.add(fork);
    {
      const heap = S.heap();
      // tines along x, the shaft going up and back towards whoever holds it
      for (let k = -3; k <= 3; k++) S.tube(heap, [-0.46, 0.02, k * 0.1], [0.44, 0.05, k * 0.1], 0.009, [[P.slate, 1]], 5);
      S.tube(heap, [0.44, 0.05, -0.32], [0.44, 0.05, 0.32], 0.016, [[P.slate, 1]], 6);
      S.tube(heap, [0.44, 0.05, 0], [0.62, 0.22, 0], 0.017, [[P.slate, 1]], 6);
      S.tube(heap, [0.6, 0.2, 0], [1.5, 1.25, 0], 0.02, [[P.straw, 1], [P.pale, 1], [P.straw, 1]], 7);
      make(heap, fork);
    }
    const carried = new THREE.Group(); // what is on it, on the way to the barrow
    fork.add(carried);
    {
      const heap = S.heap();
      for (let k = 0; k < 16; k++) S.ball(heap, [span(-0.4, 0.4), 0.09 + span(0, 0.06), span(-0.24, 0.24)], [0.11, 0.06, 0.09], [k % 3 ? P.pale : P.dark, 0.9], 0, 8);
      for (let k = 0; k < 30; k++) {
        const [x, z, a] = [span(-0.4, 0.4), span(-0.24, 0.24), span(0, 6.28)];
        S.tube(heap, [x - Math.cos(a) * 0.1, span(0.12, 0.2), z - Math.sin(a) * 0.1], [x + Math.cos(a) * 0.1, span(0.12, 0.2), z + Math.sin(a) * 0.1], 0.008, [[P.straw, 1]], 4);
      }
      make(heap, carried);
    }
    const mark = S.patches('wood', 4, stage);
    made.push(mark.mesh);
    const bits = S.spray('wood', 60, view.scene, (i) => [i % 3 ? P.straw : P.pale, 1]);
    made.push(bits.mesh);

    // ================================================================ the buttons
    const press = (label, id, fn) => h('button', { type: 'button', class: 'hh-tool', onclick: () => G.mode === 'ride' && fn() }, h('kbd', {}, id), h('strong', {}, label));
    const turn = () => {
      if (s.stage !== 'fork' || doneFor) return;
      turned = !turned;
      G.sound.step();
    };
    const undo = () => {
      if (doneFor || !s.back()) return;
      swing = null;
      G.sound.rustle();
    };
    const next = () => {
      if (doneFor) return;
      s.next();
      if (s.stage === 'done') doneFor = 0.001;
      else enter();
    };
    const buttons = { turn: press('Turn the fork', '1', turn), back: press('Put it back', '2', undo), next: press('', '3', next) };
    function enter() {
      const forking = s.stage === 'fork';
      buttons.turn.hidden = buttons.back.hidden = !forking;
      buttons.next.querySelector('strong').textContent = forking ? 'Next: clean straw' : 'Done';
      idle = 0;
    }

    const play = {
      hands: true,
      pad: { stick: 'pointer', x: 'Digit1', b: 'Digit2', y: 'Digit3' },
      paused: 'The barrow can wait.',
      get s() { return s; },
      get turned() { return turned; },
      get hand() { return hand; },
      again: () => ({ fresh: true }),
      leave() {
        stage.removeFromParent();
        for (const m of made) S.drop(m);
        for (const m of balls) if (m) S.drop(m);
        balls = [];
        G.bench();
        for (const a of view.actors) a.mood = a.eyes = null;
      },
    };
    let start = null;
    play.begin = ({ horse, seed: n = 1, hard = 0.4, fresh = false }) => {
      if (!fresh) {
        me = horse;
        seed = n;
        start = { seed, hard };
      }
      s = H.mucking(start);
      turned = false;
      doneFor = idle = shake = 0;
      swing = null;
      Object.assign(hand, { down: false, on: false, at: [NX / 2, NY / 2], was: null });
      for (const m of balls) if (m) S.drop(m);
      balls = dung.map((heap, k) => {
        if (s.cells[k] !== DUNG) return null;
        const m = S.make('wood', heap, stage);
        m.position.set(X((k % NX) + 0.5), 0, Z(Math.floor(k / NX) + 0.5));
        return m;
      });
      bucket.position.set(s.corner ? X(NX - 1) : X(1), 0.03, Z(0.95));
      bucket.scale.x = s.corner ? -1 : 1;
      if (stage.parent !== view.scene) view.scene.add(stage);
      // the horse looks over the back wall
      const back = new V3(s.corner ? -0.55 : 0.55, 0, -HZ - 1.16).applyMatrix4(stage.matrix);
      view.cast([{ id: me.id, genes: me.genes, seed: me.seed, age: me.age, tack: 'collar', x: back.x, z: back.z, h: Math.atan2(-F.z, F.x), coat: me.coat }]);
      view.actors[0].mood = feel;
      stage.updateMatrixWorld(true);
      view.paint.scenery([...made, ...balls.filter(Boolean)]);
      camera();
      view.cut = true;
      G.sit({ scene: 'yard' });
      G.bench(buttons.turn, buttons.back, buttons.next);
      enter();
      s.changed = true;
    };
    function camera() {
      const wide = view.three.aspect;
      const tall = clamp(1.25 - wide, 0, 0.8);
      const k = Math.max(1, 1.12 / wide); // far enough off for the whole width of the stall
      const [far, up] = [5.9 * k, 4.7 * k];
      const at = new V3(0.1, 0, 0.12 + (k - 1) * 0.5).applyMatrix4(stage.matrix);
      view.orbit = { at: [at.x, 0.1, at.z], far: far / (1 + tall * 1.25), up, turn: Math.atan2(F.z, F.x), side: 0, look: 0.42, swing: 0, low: 0, fov: 34 };
    }
    /** What the horse has to say about it. */
    function feel(p) {
      const down = s.stage === 'bed' ? 0.6 : 0.2;
      p.neck1 += -24 - 6 * down;
      p.neck2 += -14;
      p.head += 4;
      p.ears = lerp(p.ears, 0.9, 0.5);
      if (shake > 0) p.head += Math.sin(view.time * 19) * 9 * shake;
      view.actors[0].eyes = doneFor ? 0.5 : 0;
    }

    // ================================================================ the hand
    const ray = new V3();
    const o = new V3();
    const inv = new THREE.Matrix4();
    /** The place on the floor, in squares, under a place on the screen. */
    function under(x, y) {
      ray.set(x, y, 0.5).unproject(view.three);
      inv.copy(stage.matrix).invert();
      ray.applyMatrix4(inv);
      o.copy(view.three.position).applyMatrix4(inv);
      ray.sub(o).normalize();
      const t = (0.12 - o.y) / ray.y;
      return [(o.x + ray.x * t + HX) / Q, (o.z + ray.z * t + HZ) / Q];
    }
    /** Where on the screen a square is: x and y from -1 to 1. */
    play.spot = ([i, j]) => {
      ray.set(X(i), 0.12, Z(j)).applyMatrix4(stage.matrix).project(view.three);
      return [ray.x, ray.y];
    };
    play.pointer = (kind, x, y) => {
      hand.x = x;
      hand.y = y;
      hand.on = true;
      if (kind === 'down') {
        hand.down = true;
        hand.was = null;
      }
      if (kind === 'up') {
        if (hand.down && s.stage === 'fork' && !doneFor) lift();
        hand.down = false;
        hand.was = null;
      }
    };
    const inside = ([x, y]) => x > -0.9 && y > -0.9 && x < NX + 0.9 && y < NY + 0.9;
    function lift() {
      hand.at = under(hand.x, hand.y);
      if (!inside(hand.at)) return;
      const [i, j] = s.corner_(hand.at[0], hand.at[1], turned);
      if (!s.lift(i, j, turned)) {
        if (!s.under(i, j, turned)) G.sound.dull();
        return;
      }
      idle = 0;
      const [w, t] = turned ? [FORK[1], FORK[0]] : FORK;
      swing = { x: X(i + w / 2), z: Z(j + t / 2), turned, t: 0 };
      G.sound.rustle();
      for (let k = 0; k < 14; k++) {
        ray.set(swing.x + span(-0.4, 0.4), 0.16, swing.z + span(-0.3, 0.3)).applyMatrix4(stage.matrix);
        bits.throw([ray.x, ray.y, ray.z], [span(-0.6, 0.6), span(0.8, 1.9), span(-0.6, 0.6)], span(0.012, 0.03));
      }
    }
    play.key = (code) => {
      if (code === 'Digit1' || code === 'Space') turn();
      else if (code === 'Digit2') undo();
      else if (code === 'Digit3' || code === 'Enter') next();
    };

    // ================================================================ one step
    play.step = (dt) => {
      const { horse } = view;
      Object.assign(horse.ask, { speed: 0, turn: 0, rest: false, graze: false, look: 0 });
      horse.step(dt);
      camera();
      idle += dt;
      shake = Math.max(0, shake - dt);
      hand.at = under(hand.x, hand.y);
      const there = hand.on && inside(hand.at);
      if (s.stage === 'bed' && hand.down && !doneFor) {
        if (hand.was && there) {
          const far = s.rake(hand.was, hand.at);
          if (far > 0.02) idle = 0;
          if ((sound -= dt) < 0 && far > 0.05) {
            sound = 0.17;
            G.sound.rustle();
            ray.set(X(hand.at[0]), 0.2, Z(hand.at[1])).applyMatrix4(stage.matrix);
            for (let k = 0; k < 3; k++) bits.throw([ray.x, ray.y, ray.z], [span(-0.7, 0.7), span(0.5, 1.4), span(-0.7, 0.7)], span(0.012, 0.028));
          }
        }
        hand.was = hand.at;
      } else hand.was = null;
      if (s.changed) {
        s.changed = false;
        drawStraw();
      }
      for (const n of s.news.splice(0)) tell(n);
      drawFork(dt, there);
      bits.step(dt, () => 0.02);
      const shown = s.loads.length - (swing ? 1 : 0);
      heaps.forEach((m, i) => (m.visible = i < shown));
      if (doneFor) doneFor += dt;
      else if (s.finished()) doneFor = 0.001;
      if (doneFor > 1.2) results();
    };
    function drawFork(dt, there) {
      const show = !doneFor && (there || swing);
      fork.visible = !!show;
      carried.visible = !!swing;
      const hide = () => {
        for (let i = 0; i < 4; i++) mark.set(i, [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]], 0);
        mark.done();
      };
      if (swing) {
        // up, over and into the barrow
        const t = clamp((swing.t += dt / 0.42));
        const e = t * t * (3 - 2 * t);
        fork.position.set(lerp(swing.x, barrow.position.x, e), 0.12 + Math.sin(t * Math.PI) * 0.75 + e * 0.6, lerp(swing.z, barrow.position.z, e));
        fork.rotation.set(0, swing.turned ? -Math.PI / 2 : lerp(0, -0.5, e), 0);
        if (t >= 1) swing = null;
      }
      if (!show || s.stage !== 'fork' || !there) {
        hide();
        if (show && !swing) {
          // shaking out straw: the fork works to and fro where the hand is
          const stir = hand.down ? Math.sin(view.time * 13) * 0.05 : 0;
          fork.position.set(X(hand.at[0]), 0.24 + stir, Z(hand.at[1]));
          fork.rotation.set(0, -0.9, hand.down ? 0.12 + stir : 0.1);
        }
        return;
      }
      const [i, j] = s.corner_(hand.at[0], hand.at[1], turned);
      const [w, t] = turned ? [FORK[1], FORK[0]] : FORK;
      const fits = !!s.under(i, j, turned) && s.loads.length < s.room;
      const [x0, x1, z0, z1] = [X(i), X(i + w), Z(j), Z(j + t)];
      const [y, b] = [0.2, 0.022];
      const strip = (n, a0, a1, c0, c1) => mark.set(n, [[a0, y, c1], [a1, y, c1], [a1, y, c0], [a0, y, c0]], fits ? P.white : P.red, 1);
      strip(0, x0, x1, z0, z0 + b * 2);
      strip(1, x0, x1, z1 - b * 2, z1);
      strip(2, x0, x0 + b * 2, z0, z1);
      strip(3, x1 - b * 2, x1, z0, z1);
      mark.done();
      if (!swing) {
        fork.position.set((x0 + x1) / 2, 0.26, (z0 + z1) / 2);
        fork.rotation.set(0, turned ? -Math.PI / 2 : 0, 0);
      }
    }
    function tell(n) {
      if (n.kind === 'full') {
        shake = 0.8;
        G.pop({ badge: '!', title: 'The barrow is full', note: 'Put one back, or make do', tone: 'fair' });
      } else if (n.kind === 'load' && !n.left) {
        G.pop({ badge: '✓', title: 'Not a dirty straw left', note: s.loads.length <= s.best.path.length ? 'And in as few forkfuls as it can be done' : 'And it all went in the barrow', tone: 'good' });
        G.sound.mark(9);
      } else if (n.kind === 'load' && n.load.dirt === 6) G.sound.mark(7);
    }

    const pct = (v) => `${Math.round(v * 100)}%`;
    play.readouts = () => {
      const left = s.dirty();
      const room = s.room - s.loads.length;
      if (s.stage === 'fork') G.card({ name: `${me.name}'s bed`, way: left ? `${left} dirty ${left === 1 ? 'square' : 'squares'} left` : 'All clean', next: room ? `Room for ${room} ${room === 1 ? 'forkful' : 'forkfuls'}` : 'The barrow is full' });
      else G.card({ name: `${me.name}'s bed`, way: `Bed ${pct(clamp(s.even() / 0.88))} even`, next: left ? `${left} dirty ${left === 1 ? 'square' : 'squares'} left under it` : 'Clean underneath' });
      buttons.next.classList.toggle('is-now', s.stage === 'fork' && !left);
      const { help } = G.prefs;
      const { say, key } = G;
      const tap = G.touchy();
      if (doneFor) return say('done', 'Somebody will sleep well');
      if (s.stage === 'bed') return say('bed', tap ? 'Rub to shake the straw out evenly' : 'Hold the mouse button and shake the straw out evenly');
      if (!left) return say('next', key('3'), 'Now the clean straw');
      if (!room) return say('full', 'Full.', key('2'), 'to put one back, or', key('3'), 'to leave the rest');
      if (help === 'none') return say('');
      if (!s.loads.length) return idle > 6 ? say('turn', key('1'), 'turns the fork') : say('start', 'It lifts six squares at once. Fit them to the dirt');
      if (help === 'lots' && idle > 7) {
        const p = s.best.path.find((q) => q.squares.filter((k) => s.cells[k] === DUNG || s.cells[k] === WET).length > 3);
        if (p) return say(`try${p.i}${p.j}`, `Try one ${p.turned ? 'upright' : 'lengthways'}, ${p.j < 2 ? 'at the back' : p.j > 3 ? 'at the front' : 'half way'}, ${p.i < 3 ? 'on the left' : p.i > 5 ? 'on the right' : 'in the middle'}`);
      }
      return say('');
    };

    function results() {
      const q = s.quality();
      const left = s.dirty();
      fork.visible = false;
      const waste = s.waste();
      G.over({ quality: q, bed: q }, {
        title: q > 0.93 ? 'Fit for a champion' : q > 0.7 ? 'A good bed' : 'It will do',
        content: h(
          'div',
          { class: 'hh-sheet' },
          h('p', { class: 'hh-total' }, h('b', {}, pct(s.clean())), h('span', {}, 'of the dirt gone. ', h('br'), `${s.loads.length} ${s.loads.length === 1 ? 'forkful' : 'forkfuls'}: it can be done in ${s.best.path.length}.`)),
          h('p', { class: 'hh-soft' }, `${left ? `${left} dirty ${left === 1 ? 'square' : 'squares'} left behind. ` : ''}${waste > 3 ? `${waste} squares of good straw went with it.` : 'Hardly any good straw wasted.'}`),
        ),
        buttons: [{ label: 'Another stall', primary: true, onClick: () => G.restart({ horse: me, seed: 1 + Math.floor(Math.random() * 1e6), hard: start.hard }) }, { label: 'The same again', onClick: () => G.restart(play.again()) }, { label: 'Something else', onClick: G.practice }],
      });
    }
    play.after = () => {
      const at = new V3(0, 0, 0.3).applyMatrix4(stage.matrix);
      return { at: [at.x, 0, at.z], far: 6.4, up: 3.1, turn: Math.atan2(F.z, F.x) - 0.25, side: 1.7, look: 0.8, swing: 0.05, low: 1.6 };
    };
    return play;
  };
})();
