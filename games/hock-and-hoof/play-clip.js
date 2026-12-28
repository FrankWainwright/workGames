// Hock and Hoof: the play for clipping. Chalk a pattern on a winter coat, with a stencil or by hand, and take the hair off
// inside the lines. The rules are in clip.js; finding the place under the mouse is in play-groom.js.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  H.HOW = H.HOW || {};
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  H.HOW.clip = {
    title: 'Clipping', short: 'Clipping', group: 'Care',
    practice: ['Pick up the chalk', 'Chalk a pattern on a winter coat, any you like, and shave it out with the clippers. It stays on the horse until the hair grows back.'],
    rows: ({ row, h, touch }) => [
      h('p', {}, touch ? 'First the chalk. Pick a stencil and slide it to its place, or pick “By hand” and draw any shape with one line that ends where it began.' : 'First the chalk. Pick a stencil and click where it should go, or pick “By hand” and draw any shape with one line that ends where it began.'),
      row(['3'], 'Go round to the other side'),
      h('p', {}, 'Then the clippers. Hair lies backwards and down, so push forwards and up, against it, and not too fast.'),
      h('p', {}, 'When its ears go back it is about to shift its weight. Lift the clippers off until it stands still again.'),
    ],
  };

  H.PLAYS.clip = (G) => {
    const { view, h } = G;
    const THREE = window.THREE;
    const { NX, NY, CELL, X0 } = H.COAT;
    const SHEET = NX * NY;
    const { STAMPS, BLADE } = H.CLIP;
    let me = null;
    let s = null;
    let skin = null;
    let base = null; // the coat as it was
    let data = null; // the coat with chalk on it
    let side = 0;
    let seed = 1;
    let pen = 'star'; // a stencil, or 'hand'
    let doneFor = 0;
    let idle = 0;
    let rub = 0;
    let ghost = null; // where the stencil would go: the squares inside it
    let ghostAt = '';
    let clean = 1; // how well the last stroke cut
    const hand = { x: 0, y: 0, down: false, on: false, was: null };
    let hit = null;

    // ---------------------------------------------------------------- the clippers and the chalk
    const S = H.Shapes(view.arena.land);
    const P = H.PAINT;
    const tools = {};
    {
      // y is away from the horse; the blade is at the front, towards x
      const heap = S.heap();
      S.ball(heap, [-0.095, 0.034, 0], [0.105, 0.027, 0.033], [P.slate, 1], 0, 14);
      S.ball(heap, [-0.02, 0.026, 0], [0.05, 0.021, 0.035], [P.red, 1], 0, 12);
      S.box(heap, [0.026, 0.012, 0], [0.05, 0.012, 0.074], [P.slate, 1.2]);
      for (let i = -5; i <= 5; i++) S.box(heap, [0.06, 0.007, i * 0.0066], [0.026, 0.006, 0.0036], [P.white, 1]);
      S.tube(heap, [-0.19, 0.04, 0], [-0.27, 0.075, 0.01], 0.007, [[P.black, 1]], 6);
      tools.clip = S.make('wood', heap, view.scene);
      const chalk = S.heap();
      S.tube(chalk, [0, 0, 0], [-0.03, 0.075, 0], 0.0115, [[P.white, 1]], 9);
      S.tube(chalk, [-0.012, 0.03, 0], [-0.03, 0.076, 0], 0.013, [[P.blue, 1]], 9);
      tools.chalk = S.make('wood', chalk, view.scene);
    }
    const fluff = Object.fromEntries([['dark', P.dark], ['brown', P.brick], ['pale', P.white], ['gold', P.straw]].map(([id, c]) => [id, S.spray('wood', 60, view.scene, (i) => [c, 0.85 + (i % 4) * 0.08])]));
    let hair = fluff.brown;
    view.paint.scenery([tools.clip, tools.chalk, ...Object.values(fluff).map((f) => f.mesh)]);

    // ---------------------------------------------------------------- the buttons
    const press = (label, id, fn) => h('button', { type: 'button', class: 'hh-tool', onclick: () => G.mode === 'ride' && fn() }, id && h('kbd', {}, id), h('strong', {}, label));
    const pens = Object.fromEntries([...Object.keys(STAMPS), 'hand'].map((id) => [id, press(id === 'hand' ? 'By hand' : STAMPS[id].name, '', () => take(id))]));
    const wipe = press('Rub out', '2', () => rubOut());
    const over = press('Other side', '3', () => turn());
    const next = press('', '4', () => go());
    const take = (id) => {
      pen = id;
      ghost = null;
      ghostAt = '';
      idle = 0;
      for (const t in pens) pens[t].setAttribute('aria-pressed', String(t === id));
      s.changed = true;
    };
    const rubOut = () => {
      if (s.stage !== 'chalk') return;
      s.wipe(side);
      buttons();
    };
    function buttons() {
      const chalk = s.stage === 'chalk';
      for (const b of [...Object.values(pens), wipe]) b.hidden = !chalk;
      next.querySelector('strong').textContent = chalk ? 'Next: clippers' : 'Done';
      next.disabled = chalk && !s.ready();
      wipe.disabled = chalk && !s.area[side];
      next.classList.toggle('is-now', chalk ? s.ready() : s.done() > 0.95);
    }
    function go() {
      if (doneFor || next.disabled) return;
      s.next();
      ghost = null;
      hand.was = null;
      idle = 0;
      if (s.stage === 'done') doneFor = 0.001;
      else if (!s.area[side]) turn(); // to the side that has something on it
      buttons();
    }

    const play = {
      hands: true,
      pad: { stick: 'pointer', x: 'Digit1', b: 'Digit2', y: 'Digit4', back: 'Digit3' },
      spot: (at) => skin.where(view.three, side, at),
      paused: 'It can stand there half done. It has had worse.',
      get s() { return s; },
      get side() { return side; },
      get hit() { return hit; },
      get pen() { return pen; },
      get data() { return data; },
      again: () => ({ fresh: true }),
      take: (id) => take(id),
      leave() {
        for (const t in tools) S.drop(tools[t]);
        for (const f of Object.values(fluff)) S.drop(f.mesh);
        G.bench();
        for (const a of view.actors) a.mood = a.eyes = null;
      },
    };
    play.begin = ({ horse, seed: n, fresh = false }) => {
      if (!fresh) {
        me = horse;
        seed = n;
      }
      base = H.coatOf({ mud: 0, shine: me.shine === undefined ? 0.5 : me.shine, seed });
      data = base.slice();
      side = 0;
      doneFor = idle = rub = 0;
      clean = 1;
      ghost = null;
      ghostAt = '';
      Object.assign(hand, { down: false, on: false, was: null });
      const at = view.barn.stall(0).out;
      view.cast([{ id: me.id, genes: me.genes, seed: me.seed, age: me.age, tack: 'collar', x: at.x - 0.6, z: at.z, h: Math.PI / 2, coat: { ...me.coat, data, clip: { mask: '', short: 1 } } }]);
      const [actor] = view.actors;
      skin = H.surface(THREE, actor.rig);
      s = H.clipping({ seed, reach: skin.reach });
      actor.mood = feel;
      const c = new THREE.Color(window.HorseCoats.look(me.genes, me.age).base);
      const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      hair = l < 0.12 ? fluff.dark : l > 0.5 ? fluff.pale : c.r > 0.55 && c.g > 0.3 ? fluff.gold : fluff.brown;
      camera();
      G.sit({ scene: 'yard' });
      G.bench(...Object.values(pens), wipe, over, next);
      over.parentNode.classList.add('is-many');
      take('star');
      buttons();
    };
    const size = () => Math.max(0.62, view.rig.frame.height / 1.6);
    function camera() {
      const k = size();
      const { x, z } = view.horse.at;
      view.orbit = { at: [x, 0, z], far: 5.2 * k, up: 1.45 * k, turn: Math.PI, side: side ? -0.08 * k : 0.45 * k, look: 0.98 * k, swing: 0.02, low: 0.12, fov: 30 };
      view.cut = true;
    }
    function turn() {
      if (doneFor) return;
      side = 1 - side;
      const { x, z } = view.horse.at;
      const [actor] = view.actors;
      actor.horse = window.HorseMoves.create({ bones: actor.rig.frame.bones, x, z, heading: side ? -Math.PI / 2 : Math.PI / 2, seed: actor.seed });
      view.settle(actor);
      camera();
      hand.was = null;
      ghost = null;
      ghostAt = '';
      idle = 0;
      s.changed = true;
      buttons();
    }
    play.turn = turn;
    function feel(p) {
      const warn = s.warn > 0 ? 1 : 0;
      const move = s.shift > 0 ? Math.sin(clamp(s.shift / 0.7) * Math.PI) : 0;
      feel.back = lerp(feel.back || 0, warn || move ? 1 : 0, 0.18);
      p.ears = lerp(lerp(p.ears, -0.15, s.buzz > 0 ? 0.6 : 0), -1, feel.back);
      p.neck1 += 7 * feel.back;
      p.neck2 += 6 * feel.back;
      p.head += 5 * move;
      p.sway += 5 * move;
      p.y -= 0.018 * move;
      p.dock += 6 * feel.back;
      view.actors[0].eyes = s.buzz > 0 && !feel.back ? 0.25 : 0;
    }

    // ---------------------------------------------------------------- the picture of the coat
    const inside = (k) => s.want[k] || (ghost && ghost[k]);
    function draw() {
      const chalking = s.stage === 'chalk';
      for (let k = 0; k < SHEET * 2; k++) {
        const o = k * 4;
        const i = k % NX;
        const cut = s.cut[k];
        let line = s.chalk[k];
        if (!line && inside(k)) line = i < 1 || i > NX - 2 || ![-NX - 1, -NX, -NX + 1, -1, 1, NX - 1, NX, NX + 1].every((d) => inside(k + d));
        if (line && cut < 0.4 && s.stage !== 'done') {
          data[o] = 0;
          data[o + 1] = data[o + 2] = 255;
        } else for (let c = 0; c < 3; c++) data[o + c] = base[o + c] * (chalking && c === 1 ? 0.7 : 1);
      }
      H.CLIP.soft(s.cut, (k, v) => (data[k * 4 + 3] = 255 * (1 - v)));
      view.actors[0].rig.mud.needsUpdate = true;
    }
    /** The stencil under the mouse. */
    function hover() {
      if (s.stage !== 'chalk' || pen === 'hand' || !hit || doneFor) {
        if (ghost) s.changed = true;
        ghost = null;
        ghostAt = '';
        return;
      }
      const S1 = STAMPS[pen];
      const [x, y] = hit.on;
      const at = S1.whole ? `${pen}${side}` : `${pen}${side}${Math.round(x / 0.01)},${Math.round(y / 0.01)}`;
      if (at === ghostAt) return;
      ghostAt = at;
      ghost = new Uint8Array(SHEET * 2);
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const [px, py] = [X0 + (i + 0.5) * CELL, (j + 0.5) * CELL];
        if (s.can[side * SHEET + j * NX + i] && (S1.whole ? S1.in(px, py) : S1.in((px - x) / S1.size, (py - y) / S1.size))) ghost[side * SHEET + j * NX + i] = 1;
      }
      s.changed = true;
    }

    play.pointer = (kind, x, y) => {
      Object.assign(hand, { x, y, on: true });
      if (kind === 'down') {
        hand.down = true;
        hand.was = null;
      }
      if (kind === 'up') {
        if (hand.down && s.stage === 'chalk' && !doneFor) {
          seek();
          if (pen === 'hand') s.lift(side);
          else if (hit && s.stamp(side, hit.on, pen)) G.sound.brush(0, 1.2);
          ghost = null;
          ghostAt = '';
          idle = 0;
          buttons();
        }
        hand.down = false;
        hand.was = null;
      }
    };
    const seek = () => {
      hit = skin.under(view.three, hand.x, hand.y);
      if (hit && hit.side !== side) hit = null;
    };
    play.key = (code) => {
      if (code === 'Digit1' && s.stage === 'chalk') {
        const ids = Object.keys(pens);
        take(ids[(ids.indexOf(pen) + 1) % ids.length]);
      }
      if (code === 'Digit2') rubOut();
      if (code === 'Digit3') turn();
      if (code === 'Digit4' || code === 'Enter') go();
    };
    const [X, Y, Z, D] = [0, 0, 0, 0].map(() => new THREE.Vector3());
    const M = new THREE.Matrix4();
    play.step = (dt) => {
      const { horse } = view;
      Object.assign(horse.ask, { speed: 0, turn: 0, rest: true, graze: false, look: 0 });
      horse.step(dt);
      skin.follow();
      if (hand.on) seek();
      idle += dt;
      rub -= dt;
      const clipping = s.stage === 'clip';
      if (hit && hand.down && !doneFor) {
        if (hand.was) {
          const far = Math.hypot(hit.on[0] - hand.was[0], hit.on[1] - hand.was[1]);
          if (clipping) {
            const before = s.done() + s.spill();
            const was = s.shave(side, hand.was, hit.on, dt);
            if (far > 0.002) clean = lerp(clean, was, 0.25);
            const took = s.done() + s.spill() > before;
            if (took) idle = 0;
            if (took) {
              const n = 2;
              for (let i = 0; i < n; i++) hair.throw([hit.at[0] + hit.face[0] * 0.03, hit.at[1], hit.at[2] + hit.face[2] * 0.03], [hit.face[0] * 0.5 + (Math.random() - 0.5) * 0.7, Math.random() * 0.5, hit.face[2] * 0.5 + (Math.random() - 0.5) * 0.7], 0.006 + Math.random() * 0.01);
            }
            if (rub < 0) {
              rub = 0.1;
              G.sound.buzz(took);
            }
          } else if (pen === 'hand' && far > 0.001) {
            s.draw(side, hand.was, hit.on);
            idle = 0;
            if (rub < 0 && far > 0.004) {
              rub = 0.16;
              G.sound.brush(1, 0.6);
            }
          }
        }
        hand.was = hit.on;
      } else hand.was = null;
      hover();
      s.step(dt);
      for (const f of Object.values(fluff)) f.step(dt);
      for (const n of s.news.splice(0)) tell(n);
      if (s.changed) {
        s.changed = false;
        draw();
      }
      // the tool lies on the coat, or hangs in the air beside the horse
      for (const t in tools) tools[t].visible = !doneFor && t === (clipping ? 'clip' : 'chalk') && (hand.on || G.touchy());
      const b = tools[clipping ? 'clip' : 'chalk'];
      if (hit) {
        Y.fromArray(hit.face).normalize();
        // it points forwards and up along the horse, the way it cuts
        D.set(0, 0.57, side ? -0.82 : 0.82);
        X.copy(D).addScaledVector(Y, -Y.dot(D)).normalize();
        Z.crossVectors(X, Y);
        M.makeBasis(X, Y, Z);
        b.quaternion.setFromRotationMatrix(M);
        b.position.fromArray(hit.at).addScaledVector(Y, hand.down && clipping ? 0.004 : hand.down ? 0.006 : 0.035);
        if (clipping && hand.down) b.position.addScaledVector(X, Math.sin(view.time * 170) * 0.0012 - 0.045);
      } else {
        X.set(hand.x, hand.y, 0.5).unproject(view.three).sub(view.three.position).normalize();
        b.position.copy(view.three.position).addScaledVector(X, view.orbit.far - 0.45);
      }
      if (doneFor) doneFor += dt;
      else if (s.finished()) go();
      if (doneFor > 1.2) results();
    };
    function tell(n) {
      if (n.kind === 'gap') G.pop({ badge: '?', title: 'The line has a gap', note: 'End it where it began', tone: 'fair' });
      if (n.kind === 'shape') G.sound.mark(7);
      if (n.kind === 'warn') G.sound.snort();
      if (n.kind === 'slip') G.pop({ badge: '!', title: 'It shifted its weight', note: 'Its ears said so first', tone: 'poor' });
    }
    const pct = (v) => `${Math.round(v * 100)}%`;
    play.readouts = () => {
      const { help } = G.prefs;
      const { say, key } = G;
      const tap = G.touchy();
      const other = 1 - side;
      if (s.stage === 'chalk') G.card({ name: me.name, way: `${side ? 'Right' : 'Left'} side: ${s.area[side] ? 'chalked' : 'nothing yet'}`, next: s.area[other] ? `${side ? 'Left' : 'Right'} side: chalked` : '' });
      else G.card({ name: me.name, way: `${pct(s.done())} of the pattern done`, next: s.spill() > 0.03 ? `${pct(s.spill())} outside the lines` : 'Nothing outside the lines' });
      buttons();
      if (doneFor) return say('done', 'Now hold still and be admired');
      if (s.stage === 'chalk') {
        if (help === 'none') return say('');
        if (s.ready() && idle > 2.5) return tap ? say('next', 'More, or on to the clippers') : say('next', key('4'), 'for the clippers, or chalk some more');
        if (s.ready()) return say('');
        if (pen === 'hand') return say('hand', 'Draw round a shape, and end where you began');
        return say('chalk', tap ? 'Slide it to its place and let go' : 'Click where it should go', ...(tap ? [] : [key('1'), 'for another shape']));
      }
      if (s.warn > 0) return say('warn', 'Ears back. Lift the clippers!');
      if (s.shift > 0) return say('shift', 'Wait for it to stand');
      if (help === 'none') return say('');
      if (idle > 2.2 && s.done() < 0.1) return say('start', tap ? 'Push forwards and up, against the hair' : 'Hold the mouse button and push forwards and up, against the hair');
      if (hand.down && clean < 0.55) return say('with', 'That way leaves half of it. Push towards its head');
      if (s.area[side] && s.done(side) > 0.96 && s.area[other] && s.done(other) < 0.9) return say('other', key('3'), 'This side is done');
      if (s.done() > 0.9 && idle > 2.5) return say('end', key('4'), 'Good enough, or tidy up the edges');
      return say('');
    };
    function results() {
      const q = s.quality();
      for (const t in tools) tools[t].visible = false;
      G.over({ quality: q, clip: s.clip() }, {
        title: q > 0.93 ? 'Sharp' : q > 0.7 ? 'Very smart' : q > 0.4 ? 'It has character' : 'It will grow back',
        content: h('div', { class: 'hh-sheet' }, h('p', { class: 'hh-total' }, h('b', {}, pct(s.done())), h('span', {}, 'of the pattern, ', h('br'), s.spill() > 0.03 ? `and ${pct(s.spill())} as much again outside it.` : 'and nothing outside the lines.')),
          h('p', { class: 'hh-soft' }, s.slips ? `It shifted its weight ${s.slips === 1 ? 'once' : `${s.slips} times`} with the clippers on it.` : 'Not one slip.')),
        buttons: [{ label: 'Another pattern', primary: true, onClick: () => G.restart(play.again()) }, { label: 'Something else', onClick: G.practice }],
      });
    }
    play.after = () => {
      const k = size();
      const { x, z } = view.horse.at;
      return { at: [x, 0, z], far: (view.three.aspect < 1 ? 5 : 7) * k, up: 1.6 * k, turn: Math.PI, side: 1.5 * k, look: 1.15 * k, swing: 0.05, low: 2.1 };
    };
    return play;
  };
})();
