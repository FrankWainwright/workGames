// Hock and Hoof: the play for combing a mane and tail. The mouse or a finger takes a lock and draws the comb down it. The
// rules are in comb.js: from the tips up, firmly, but not so hard that it hurts.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  H.PLAYS.mane = (G) => {
    const { view, h } = G;
    const THREE = window.THREE;
    const V3 = THREE.Vector3;
    let me = null;
    let c = null;
    let part = 'mane'; // which end of the horse is seen
    let strands = []; // for each lock of the rules: the guides of the rig that belong to it
    let flocks = []; // and how they hold together
    let seed = 1;
    let start = 0;
    let doneFor = 0;
    let warned = 0;
    let creak = 0;
    let flinch = 0;
    const felt = { mood: 0, strain: 0, flinch: 0 }; // the same as it shows on the horse: nothing in a neck happens at once
    let over = null; // the lock under the mouse: { lock, t }
    const hand = { x: 0, y: 0, down: false };
    const [p, q, v] = [new V3(), new V3(), new V3()];
    let grip = null; // what a drag is measured against: { x, y, t, dx, dy, len }

    // ---------------------------------------------------------------- the comb, and what is stuck in the hair
    const S = H.Shapes(view.arena.land);
    const P = H.PAINT;
    const comb = (() => {
      const heap = S.heap();
      // the back lies along x, the teeth point down
      S.tube(heap, [-0.066, 0, 0], [0.066, 0, 0], 0.0085, [[P.brick, 1]], 8);
      S.ball(heap, [-0.066, 0, 0], [0.0095, 0.0095, 0.0095], [P.brick, 1], 0, 8);
      S.ball(heap, [0.066, 0, 0], [0.0095, 0.0095, 0.0095], [P.brick, 1], 0, 8);
      S.tube(heap, [-0.03, 0.008, 0], [0.03, 0.008, 0], 0.0075, [[P.red, 1]], 8);
      for (let i = -5; i <= 5; i++) S.tube(heap, [i * 0.0115, 0, 0], [i * 0.0118, -0.044, 0], 0.0026, [[P.brick, 1]], 5);
      return S.make('wood', heap, view.scene);
    })();
    comb.visible = false;
    const stuck = []; // a mesh for each knot
    const knotMesh = (what, n) => {
      const heap = S.heap();
      const rnd = H.dice(n * 31 + 7);
      const any = (r) => [0, 1, 2].map(() => (rnd() - 0.5) * 2 * r);
      if (what === 'burr') {
        S.ball(heap, [0, 0, 0], [0.013, 0.013, 0.013], [P.green, 1], 0, 8);
        for (let i = 0; i < 16; i++) {
          const d = any(1);
          const l = Math.hypot(...d) || 1;
          S.tube(heap, d.map((v) => (v / l) * 0.01), d.map((v) => (v / l) * 0.022), 0.0016, [[P.brick, 1]], 4);
        }
      } else {
        const long = what === 'hay' ? 0.044 : 0.026;
        for (let i = 0; i < (what === 'hay' ? 9 : 5); i++) S.tube(heap, any(long * 0.6), any(long), 0.0022, [[P.straw, 1]], 4);
        S.ball(heap, [0, 0, 0], [0.014, 0.017, 0.012], [what === 'hay' ? P.pale : P.dark, 1], 0, 7);
      }
      const m = S.make('wood', heap, view.scene);
      view.paint.scenery([m]);
      return m;
    };
    // chaff all along a lock that has not been combed through: small pale flecks
    const FLECKS = 6;
    const chaff = (() => {
      const heap = S.heap();
      for (let i = 0; i < H.combing.LOCKS.length * FLECKS; i++) S.flat(heap, [[0, 0], [0, 0], [0, 0], [0, 0]], -50, [i % 3 ? P.straw : P.white, 1]);
      const m = S.make('wood', heap, view.scene);
      m.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
      return m;
    })();
    const bits = S.spray('wood', 60, view.scene, (i) => [i % 3 ? P.straw : P.green, 1]);
    view.paint.scenery([comb, chaff, bits.mesh]);

    // ---------------------------------------------------------------- the buttons, and the ring that says how hard it pulls
    const press = (label, id, fn) => h('button', { type: 'button', class: 'hh-tool', onclick: () => G.mode === 'ride' && fn() }, h('kbd', {}, id), h('strong', {}, label));
    const ends = { mane: press('Mane', '1', () => turn('mane')), tail: press('Tail', '2', () => turn('tail')) };
    const finish = press('Done', '3', () => end());
    const ring = h('i', { class: 'hh-pull', hidden: true });

    const play = {
      hands: true,
      pad: { stick: 'pointer', x: 'Space', y: 'Digit3', lb: 'Digit1', rb: 'Digit2' },
      paused: 'The knots will still be there.',
      get c() { return c; },
      get part() { return part; },
      get over() { return over; },
      again: () => ({ fresh: true }),
      leave() {
        for (const m of [comb, chaff, bits.mesh, ...stuck.map((q) => q.mesh)]) S.drop(m);
        stuck.length = 0;
        ring.remove();
        G.bench();
        for (const a of view.actors) {
          a.mood = null;
          for (const list of Object.values(a.rig.locks)) for (const g of list) g.pull = g.knots = g.rough = g.flock = null;
        }
      },
    };
    /** Which guides of the rig make up each lock. */
    function share(rig) {
      const { mane, tail } = rig.locks;
      const crest = mane.length - 7; // the last seven are the forelock
      const across = tail.map((g, i) => [g.dir.z, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
      strands = c.locks.map((l) =>
        l.part === 'mane'
          ? mane.filter((g, i) => (l.n === 8 ? i >= crest : i < crest && Math.floor((Math.floor(i / 2) * 16) / crest) === l.n))
          : across.filter((_, k) => Math.floor((k * 5) / across.length) === l.n).map((i) => tail[i]),
      );
      // the hairs of a lock keep together until it is combed, so that one can be told from the next
      flocks = c.locks.map((l, i) => ({ with: strands[i], hold: 1 }));
      c.locks.forEach((l, i) => strands[i].forEach((g) => {
        g.knots = l.knots;
        g.rough = 1;
        g.flock = flocks[i];
        g.pull = new V3();
      }));
    }
    play.begin = ({ horse, seed: s, fresh = false }) => {
      bits.mesh.visible = true;
      if (!fresh) {
        me = horse;
        start = me.tangle;
        seed = s;
      }
      for (const q of stuck.splice(0)) S.drop(q.mesh);
      c = H.combing({ tangle: start }, { seed });
      doneFor = warned = flinch = 0;
      Object.assign(felt, { mood: c.mood, strain: 0, flinch: 0 });
      hand.down = false;
      over = grip = null;
      const place = view.barn.stall(0).out;
      view.cast([{ id: me.id, genes: me.genes, seed: me.seed, age: me.age, tack: 'collar', x: place.x - 0.6, z: place.z, h: 0, coat: me.coat }]);
      share(view.actors[0].rig);
      c.locks.forEach((l) => l.knots.forEach((k, i) => stuck.push({ lock: l, knot: k, mesh: knotMesh(k.what, seed + l.i * 5 + i), turn: i + l.i })));
      G.root.append(ring);
      G.sit({ scene: 'yard' });
      G.bench(ends.mane, ends.tail, finish);
      turn('mane');
    };
    /** Go to the neck, or round behind it to the tail. */
    function turn(to) {
      if (doneFor) return;
      part = to;
      for (const id in ends) ends[id].setAttribute('aria-pressed', String(id === to));
      const { x, z } = view.barn.stall(0).out;
      const [actor] = view.actors;
      const back = to === 'tail';
      const at = back ? { x: x - 1.9, z, h: 0.28 } : { x: x - 0.6, z, h: -Math.PI / 2 };
      actor.mood = null;
      actor.horse = window.HorseMoves.create({ bones: actor.rig.frame.bones, x: at.x, z: at.z, heading: at.h, seed: actor.seed });
      hold();
      actor.mood = feel;
      view.settle(actor);
      view.orbit = back
        ? { at: [x - 2.5, 0, z + 0.2], far: 2.6, up: 1.25, turn: Math.PI, side: 0.05, look: 0.93, swing: 0, low: 0.05, fov: 30 }
        : { at: [x - 0.6, 0, z + 0.72], far: 1.95, up: 1.78, turn: Math.PI, side: 0, look: 1.66, swing: 0, low: 0.1, fov: 30 };
      view.cut = true;
      c.let();
      grip = over = null;
    }
    play.turn = turn;
    /** Seen from the side when it is over, whichever end was done last. */
    play.after = () => {
      const { x, z } = view.barn.stall(0).out;
      const [actor] = view.actors;
      actor.horse = window.HorseMoves.create({ bones: actor.rig.frame.bones, x: x - 0.6, z, heading: -Math.PI / 2, seed: actor.seed });
      hold();
      bits.mesh.visible = false; // what was in the air
      view.settle(actor);
      view.cut = true;
      return { far: view.three.aspect < 1 ? 5 : 8.2, up: 1.9, turn: Math.PI, side: 2.1, look: 1.3, swing: 0.05, low: 2.3 };
    };
    /** How the locks are held: the tail spread out like a fan, and the lock in hand drawn towards her. */
    function hold() {
      const { hold: now } = c;
      const { heading } = view.horse.at;
      c.locks.forEach((l, i) => {
        const mine = now && now.lock === l;
        const out = mine ? 2.6 + 2.2 * c.strain : 0;
        // towards the camera, which looks along x, in the horse's own directions
        const [fx, fz] = [-Math.cos(heading) * out, -Math.sin(heading) * out];
        flocks[i].hold = 1 - 0.8 * l.smooth;
        for (const g of strands[i]) {
          g.rough = 1 - l.smooth;
          if (l.part === 'tail') g.pull.set(fx - 1.2, 0, fz + (l.n - 2) * 2.3);
          else g.pull.set(fx, 0, fz);
        }
      });
    }
    function feel(p) {
      const good = Math.max(0, felt.mood);
      const bad = Math.max(0, -felt.mood);
      const pull = felt.strain * felt.strain;
      const { flinch } = felt;
      p.ears = lerp(lerp(p.ears, -0.25, good), -1, Math.min(1, bad * 1.4 + pull * 0.5 + flinch * 0.6));
      // it leans towards a hand that pulls, and throws its head up when it hurts
      if (part === 'mane') {
        p.neck1 += -5 * good + 4 * bad - 3 * pull + 9 * flinch;
        p.neck2 += -4 * good + 3 * bad - 2 * pull + 7 * flinch;
        p.head += -3 * good + 8 * flinch;
      } else {
        p.dock += -3 * pull + 10 * flinch;
        p.head += 9 * flinch;
      }
      view.actors[0].eyes = good > 0.45 ? (good - 0.45) * 0.9 : 0;
    }

    // ================================================================ the hand
    const lines = []; // each lock on the screen and in the world: { pts: [[x, y]], at: [V3] }
    /** Where the locks are now. */
    function follow() {
      const { rig } = view.actors[0];
      const m = rig.group.matrixWorld;
      c.locks.forEach((l, i) => {
        const gs = strands[i];
        const n = gs[0].x.length;
        const me_ = (lines[i] = lines[i] || { pts: [], at: [] });
        for (let k = 0; k < n; k++) {
          const p = (me_.at[k] = me_.at[k] || new V3()).set(0, 0, 0);
          for (const g of gs) p.add(g.x[k]);
          p.multiplyScalar(1 / gs.length).applyMatrix4(m);
          v.copy(p).project(view.three);
          me_.pts[k] = [v.x * view.three.aspect, v.y];
        }
      });
    }
    const along = (line, t, out) => {
      const f = clamp(t) * (line.at.length - 1);
      const k = Math.min(line.at.length - 2, f | 0);
      return out.copy(line.at[k]).lerp(line.at[k + 1], f - k);
    };
    /** The lock nearest to a place on the screen, and how far down it. */
    function nearest(x, y) {
      let best = null;
      c.locks.forEach((l, i) => {
        if (l.part !== part) return;
        const { pts } = lines[i];
        for (let k = 0; k + 1 < pts.length; k++) {
          const [a, b] = [pts[k], pts[k + 1]];
          const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
          const f = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1));
          // a lock with something still in it is easier to get hold of than one that is done
          const d = Math.hypot(a[0] + ux * f - x, a[1] + uy * f - y) + (c.done(l) ? 0.05 : 0);
          if (!best || d < best.d) best = { lock: l, d, t: (k + f) / (pts.length - 1) };
        }
      });
      return best && best.d < 0.17 ? best : null;
    }
    play.nearest = nearest;
    /** Where on the screen a lock is, this far down it: x and y from -1 to 1. */
    play.spot = (lock, t) => {
      along(lines[lock.i], t, p).project(view.three);
      return [p.x, p.y];
    };
    play.pointer = (kind, x, y) => {
      hand.x = x * view.three.aspect;
      hand.y = y;
      if (kind === 'down') hand.down = true;
      if (kind === 'up') {
        hand.down = false;
        grip = null;
        c.let();
      }
      if (kind === 'down' && !doneFor) {
        const n = nearest(hand.x, hand.y);
        if (!n || !c.start(n.lock, n.t)) return;
        const { pts } = lines[n.lock.i];
        const [a, b] = [pts[0], pts[pts.length - 1]];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        grip = { x: hand.x, y: hand.y, t: n.t, dx: (b[0] - a[0]) / len, dy: (b[1] - a[1]) / len, len };
      }
    };
    play.key = (code) => {
      if (code === 'Digit1') turn('mane');
      if (code === 'Digit2') turn('tail');
      if (code === 'Digit3') end();
      if (code === 'Space') turn(part === 'mane' ? 'tail' : 'mane');
    };

    const X = new V3();
    const Y = new V3();
    const Z = new V3();
    const M = new THREE.Matrix4();
    play.step = (dt) => {
      const { horse } = view;
      Object.assign(horse.ask, { speed: 0, turn: 0, rest: false, graze: false, look: 0 });
      horse.step(dt);
      follow();
      flinch = Math.max(0, flinch - dt * 1.6);
      const now = { mood: c.mood, strain: c.strain, flinch };
      for (const id in felt) felt[id] = lerp(felt[id], now[id], 1 - Math.exp(-dt * (id === 'flinch' ? 14 : 6)));
      if (grip && c.hold) {
        const t = grip.t + ((hand.x - grip.x) * grip.dx + (hand.y - grip.y) * grip.dy) / grip.len;
        c.pull(t, dt);
        grip.t -= c.slack();
        if (!c.hold) grip = null;
      }
      over = c.hold ? { lock: c.hold.lock, t: c.hold.at } : nearest(hand.x, hand.y);
      c.step(dt);
      hold();
      for (const n of c.news.splice(0)) tell(n);
      if ((creak -= dt) < 0 && c.hold) {
        creak = 0.13 - 0.05 * c.strain;
        if (c.strain > 0.12) G.sound.brush(1, 0.4 + c.strain * 3);
        else if (c.hold.lock.smooth < 1) G.sound.brush(0, 1.5);
      }
      props();
      bits.step(dt);
      // how hard it pulls, round the comb
      const show = c.strain > 0.05 && G.prefs.help !== 'none' && !doneFor;
      ring.hidden = !show;
      if (show) {
        const [w, t] = [G.root.clientWidth, G.root.clientHeight];
        v.copy(comb.position).project(view.three);
        ring.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * t}px)`;
        ring.style.setProperty('--v', `${Math.round(clamp(c.strain) * 100)}%`);
        ring.style.setProperty('--c', c.strain > 0.85 ? 'var(--hh-red)' : c.strain > 0.5 ? '#dba63e' : 'var(--hh-green)');
      }
      if (doneFor) doneFor += dt;
      else if (c.finished()) end();
      if (doneFor > 1.2) results();
    };
    /** Put the comb, the burrs and the chaff where the hair is. */
    function props() {
      const eye = view.three.position;
      for (const k of stuck) {
        k.mesh.visible = k.knot.size > 0 && k.lock.part === part;
        if (!k.mesh.visible) continue;
        along(lines[k.lock.i], k.knot.at, p);
        q.copy(eye).sub(p).normalize();
        k.mesh.position.copy(p).addScaledVector(q, k.lock.part === 'tail' ? 0.07 : 0.03);
        k.mesh.rotation.set(k.turn, k.turn * 1.7, k.turn * 0.6);
        k.mesh.scale.setScalar(0.55 + 0.6 * k.knot.size);
      }
      const at = chaff.geometry.attributes.position;
      c.locks.forEach((l, i) => {
        for (let j = 0; j < FLECKS; j++) {
          const n = (i * FLECKS + j) * 4;
          const t = 0.16 + (j / FLECKS) * 0.76;
          const there = l.part === part && l.smooth < 1 && l.smooth < t;
          if (there) {
            along(lines[i], t, p);
            q.copy(eye).sub(p).normalize();
            p.addScaledVector(q, l.part === 'tail' ? 0.075 : 0.032);
            p.z += Math.sin(i * 7.3 + j * 2.9) * 0.014;
          } else p.set(0, -50, 0);
          const a = i * 2.1 + j * 1.3;
          const [u, w] = [Math.cos(a) * 0.009, Math.sin(a) * 0.009];
          at.setXYZ(n, p.x, p.y - w - u * 0.2, p.z - u + w * 0.2);
          at.setXYZ(n + 1, p.x, p.y - w + u * 0.2, p.z - u - w * 0.2);
          at.setXYZ(n + 2, p.x, p.y + w + u * 0.2, p.z + u - w * 0.2);
          at.setXYZ(n + 3, p.x, p.y + w - u * 0.2, p.z + u + w * 0.2);
        }
      });
      at.needsUpdate = true;
      comb.visible = !doneFor;
      const lie = c.hold || (over && !c.away);
      if (lie) {
        const line = lines[over.lock.i];
        along(line, over.t, p);
        along(line, Math.min(1, over.t + 0.12), Z).sub(along(line, Math.max(0, over.t - 0.12), X)).normalize();
        Y.copy(eye).sub(p).normalize();
        X.crossVectors(Z, Y).normalize();
        Y.crossVectors(X, Z).normalize();
        // leaning, as a comb is held: the teeth go in and down
        q.copy(Y).multiplyScalar(0.55).addScaledVector(Z, -0.83).normalize();
        M.makeBasis(X, q, new V3().crossVectors(X, q));
        comb.quaternion.setFromRotationMatrix(M);
        comb.position.copy(p).addScaledVector(Y, (part === 'tail' ? 0.05 : 0) + (c.hold ? 0.03 : 0.075));
      } else {
        X.set(hand.x / view.three.aspect, hand.y, 0.5).unproject(view.three).sub(eye).normalize();
        comb.position.copy(eye).addScaledVector(X, view.orbit.far - 0.3);
      }
    }
    function tell(n) {
      const line = lines[n.lock ? n.lock.i : 0];
      if (n.kind === 'free') {
        along(line, n.knot.at, p);
        for (let i = 0; i < 9; i++) bits.throw([p.x - 0.03, p.y, p.z], [-0.4 - Math.random() * 0.5, 0.3 + Math.random() * 0.9, (Math.random() - 0.5) * 1.1], 0.004 + Math.random() * 0.007);
        G.sound.mark(7);
      } else if (n.kind === 'smooth') {
        G.sound.mark(9);
        if (c.mood > 0.45 && Math.random() < 0.4) G.sound.sigh();
      } else if (n.kind === 'tug') {
        flinch = 1;
        grip = null;
        G.sound.snort();
        G.pop({ badge: '!', title: 'That hurt', note: n.under ? 'There is another knot under that one. Do the lowest first' : 'Ease off before the ring is full', tone: 'poor' });
      }
    }
    function end() {
      if (doneFor) return;
      doneFor = 0.001;
      c.let();
    }

    const count = (id) => {
      const all = c.locks.filter((l) => l.part === id);
      return `${all.filter(c.done).length} of ${all.length}`;
    };
    play.readouts = (dt) => {
      if ((warned -= dt) > 0) return;
      warned = 0.12;
      const other = part === 'mane' ? 'tail' : 'mane';
      G.card({ name: me.name, way: `${part === 'mane' ? 'Mane' : 'Tail'}: ${count(part)} locks combed`, next: `${part === 'mane' ? 'Tail' : 'Mane'}: ${count(other)}. Knots out: ${c.freed()} of ${c.total}` });
      const { help } = G.prefs;
      const { say, key } = G;
      if (doneFor) return say('done', 'Not a knot in it');
      if (c.away) return say('away', 'Give it a moment');
      if (help === 'none') return say('');
      if (c.strain > 0.85) return say('hard', 'Gently!');
      if (c.strain > 0.05) return say('pull', 'Keep pulling: it is coming');
      const all = c.locks.filter((l) => l.part === part);
      if (all.every(c.done)) return say('other', key(part === 'mane' ? '2' : '1'), `Now the ${other}`);
      if (c.time < 14 || !c.freed()) return say('start', 'Take hold just above the lowest knot, and draw the comb down');
      const l = over && over.lock;
      if (l && !c.done(l) && !c.lowest(l)) return say('long', 'No knots left in this one. A long stroke, from top to bottom');
      if (help === 'lots' && l && c.lowest(l) && over.t < c.lowest(l).at - 0.3 && l.knots.filter((k) => k.size > 0).length > 1) return say('low', 'Lower down: the last knot first');
      return say('');
    };

    function results() {
      const done = c.locks.filter(c.done).length;
      ring.hidden = true;
      G.over({ quality: c.quality(), tangle: c.left() }, {
        title: c.finished() ? (c.tugs ? 'Combed through' : 'Smooth as silk') : done > 6 ? 'Mostly combed' : 'A start',
        content: h(
          'div',
          { class: 'hh-sheet' },
          h('p', { class: 'hh-total' }, h('b', {}, `${done} of ${c.locks.length}`), h('span', {}, 'locks combed. ', h('br'), `${c.freed()} ${c.freed() === 1 ? 'knot' : 'knots'} out, and ${c.tugs ? `${c.tugs} ${c.tugs === 1 ? 'tug' : 'tugs'} that hurt.` : 'nothing that hurt.'}`)),
        ),
        buttons: [
          { label: 'Again', primary: true, onClick: () => G.restart(play.again()) },
          { label: 'Do something else', onClick: G.practice },
        ],
      });
    }
    return play;
  };
})();
