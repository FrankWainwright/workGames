// Hock and Hoof: the play for leading a young horse out, seen from beside its shoulder. The rules are in lead.js; this
// draws the things in the ring, what the wind does to them, the rope, and her hands.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  H.HOW = H.HOW || {};
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const Name = (t) => t.name[0].toUpperCase() + t.name.slice(1);

  H.HOW.lead = {
    title: 'Leading it out', short: 'Leading', group: 'Teaching',
    practice: ['Take the rope', 'A yearling, a rope and a ring full of things it has never seen. Get it used to every one of them, in any order you like. The horse is yours as it was at one and a half: a grey was still dark then.'],
    rows: ({ row, h, touch }) => [
      row(['↑'], touch ? 'Walk on. Or hold the button' : 'Hold to walk on'),
      row(['←', '→'], touch ? 'Turn. Or slide a finger' : 'Turn'),
      row(['Space'], 'Stand and steady it, with a hand on its neck'),
      h('p', {}, 'A young horse keeps its distance from things it does not know. Its head goes up when it is close enough. Stop there and let it look, and it gets used to them. Then a few steps more.'),
      h('p', {}, 'If it plants its feet, stop pulling. Pull, and it jumps away.'),
      h('p', {}, 'A stroke calms it for two or three seconds; then let go and stroke again. Do it early: once it is very frightened it hardly notices. And listen for the wind, because then things flap.'),
      h('p', {}, 'Some things it has to sniff. Others it has to walk over or through.'),
    ],
  };

  H.PLAYS.lead = (G) => {
    const { view, h } = G;
    const THREE = window.THREE;
    const P = H.PAINT;
    const S = H.Shapes(view.arena.land);
    const { span } = view.arena.land;
    let me = null;
    let seed = 1;
    let s = null;
    let told = 0;
    let ended = 0;
    let blown = 0; // how far the wind has come, for the cloth
    let bob = 0;
    let turned = 0;
    let feelF = 0;
    let eyeY = 1.5;
    const press = { walk: 0, hand: false };
    const drag = { on: false, x: 0, side: 0 };
    const at = new THREE.Vector3();
    const v = new THREE.Vector3();

    // ================================================================ the things
    const field = new THREE.Group();
    view.scene.add(field);
    let made = [];
    let moving = []; // (wind, time) => …
    const keep = (m) => (made.push(m), m);
    /** A thing's own ground: x along the way through it, z across. */
    function stand(t) {
      const g = new THREE.Group();
      g.position.set(t.x, 0, t.z);
      g.rotation.y = t.turn;
      field.add(g);
      const wood = S.heap();
      const shade = S.heap();
      const [c, n] = [Math.cos(t.turn), Math.sin(t.turn)];
      const out = (a, b) => [t.x + a * c + b * n, t.z - a * n + b * c];
      return {
        g, wood,
        post(a, b, high, r = 0.045, form = [P.pale, 1]) {
          S.tube(wood, [a, 0, b], [a, high, b], r, [form], 8);
          S.flat(shade, S.shadeRing(out(a, b), out(a, b), 0, high, r), 0.0125, [0, 0]);
        },
        cast: (a0, b0, a1, b1, low, high) => S.flat(shade, S.shadeRing(out(a0, b0), out(a1, b1), low, high), 0.0125, [0, 0]),
        done() {
          if (wood.idx.length) keep(S.make('wood', wood, g));
          if (shade.idx.length) keep(S.make('sand', shade, field));
        },
      };
    }
    /** Cloth of nu by nv pieces: where(u, v, wind) gives each corner. Two forms for its stripes. */
    function cloth(to, nu, nv, where, forms) {
      const pieces = S.patches('wood', nu * nv, to);
      keep(pieces.mesh);
      const grid = [];
      moving.push((wind) => {
        for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) grid[i * (nv + 1) + j] = where(i / nu, j / nv, wind);
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
          const o = i * (nv + 1) + j;
          const q = [grid[o], grid[o + nv + 1], grid[o + nv + 2], grid[o + 1]];
          // lighter where it leans towards the sky
          const slope = (q[0][0] + q[1][0] - q[2][0] - q[3][0]) * 0.8;
          const [colour, light] = forms(i, j);
          pieces.set(i * nv + j, q, colour, clamp(light + slope, 0.62, 1.12));
        }
        pieces.done();
      });
    }
    const wave = (a, k = 1) => Math.sin(blown * k + a);
    const BUILD = {
      sheet(t) {
        const b = stand(t);
        for (const z of [-1.25, 1.25]) b.post(0, z, 1.72);
        S.tube(b.wood, [0, 1.66, -1.3], [0, 1.66, 1.3], 0.028, [[P.pale, 0.95]], 6);
        S.tube(b.wood, [0, 0.55, -1.25], [0, 0.55, 1.25], 0.028, [[P.pale, 0.95]], 6);
        b.cast(0, -1.25, 0, 1.25, 0.35, 1.7);
        b.done();
        // tied along the top; the wind gets under the bottom of it
        cloth(b.g, 10, 7, (u, w, wind) => {
          const free = w ** 1.4;
          const swell = free * (0.06 + 0.75 * wind) * (0.55 + 0.45 * wave(u * 5 + w * 3.5, 2.1));
          const ruff = free * (0.03 + 0.12 * wind) * wave(u * 13 + w * 4, 3.7);
          return [0.045 + swell + ruff, 1.67 - w * 1.32 + free * 0.62 * wind * (0.6 + 0.4 * wave(u * 4, 2.1)), -1.22 + u * 2.44];
        }, (i) => [i % 5 < 3 ? P.blue : P.white, 0.98]);
      },
      umbrella(t) {
        const b = stand(t);
        const turn = new THREE.Group();
        b.g.add(turn);
        const heap = S.heap();
        const R = 0.62;
        const [top, tip] = [[0.5, 0.62, 0], new THREE.Vector3(0.78, 0.5, 0).normalize()];
        // lying on its side, its handle on the ground: eight panels round a stick
        const side = new THREE.Vector3(0, 0, 1);
        const up = new THREE.Vector3().crossVectors(side, tip).normalize();
        const rim = (k, r, back) => {
          const a = (k / 8) * Math.PI * 2;
          return [0, 1, 2].map((n) => top[n] - tip.getComponent(n) * back + (up.getComponent(n) * Math.cos(a) + side.getComponent(n) * Math.sin(a)) * r);
        };
        for (let k = 0; k < 8; k++) {
          const form = [k % 2 ? P.red : P.white, 1];
          const rows = [[0, 0], [R * 0.5, 0.09], [R * 0.86, 0.24], [R, 0.38]];
          for (let j = 0; j < 3; j++) {
            const q = [rim(k, ...rows[j]), rim(k + 1, ...rows[j]), rim(k + 1, ...rows[j + 1]), rim(k, ...rows[j + 1])];
            const n = new THREE.Vector3().fromArray(q[2]).sub(v.fromArray(q[0])).cross(new THREE.Vector3().fromArray(q[3]).sub(at.fromArray(q[1]))).normalize();
            if (n.dot(tip) < 0) n.negate();
            S.quad(heap, q, n.toArray(), form);
            S.quad(heap, [...q].reverse(), n.negate().toArray(), [form[0], 0.7]);
          }
        }
        const end = [0, 1, 2].map((n) => top[n] - tip.getComponent(n) * 0.92);
        S.tube(heap, [0, 1, 2].map((n) => top[n] + tip.getComponent(n) * 0.07), end, 0.011, [[P.black, 1]], 6);
        S.ball(heap, end, [0.03, 0.03, 0.03], [P.dark, 1], 0, 8);
        const mesh = keep(S.make('wood', heap, turn));
        mesh.position.set(-0.4, 0, 0);
        const shade = S.heap();
        S.flat(shade, Array.from({ length: 14 }, (_, i) => [t.x + S.SHADE[0] * 0.3 + Math.cos(i / 14 * 6.283) * 0.62, t.z + S.SHADE[1] * 0.3 + Math.sin(i / 14 * 6.283) * 0.5]), 0.0125, [0, 0]);
        keep(S.make('sand', shade, field));
        b.done();
        moving.push((wind) => {
          turn.rotation.set(0.05 * wave(0, 3) * (0.2 + wind), 0.25 * wave(1, 0.7) * (0.25 + wind), 0.09 * wind * wave(2, 4.1));
          turn.position.y = 0.05 * wind * Math.abs(wave(0.5, 3.4));
        });
      },
      scarecrow(t) {
        const b = stand(t);
        b.post(0, 0, 1.75, 0.05, [P.dark, 1.05]);
        S.tube(b.wood, [0, 1.36, -0.72], [0, 1.4, 0.72], 0.032, [[P.dark, 1.05]], 6);
        S.ball(b.wood, [0.02, 1.1, 0], [0.19, 0.36, 0.27], [P.plum, 0.95], 0, 12);
        S.ball(b.wood, [0.02, 1.7, 0], [0.145, 0.17, 0.14], [P.pale, 1.08], 0, 12);
        for (const z of [-0.055, 0.055]) S.ball(b.wood, [0.155, 1.73, z], [0.012, 0.019, 0.019], [P.black, 1], 0, 8);
        for (let k = -2; k <= 2; k++) S.ball(b.wood, [0.148, 1.635 + Math.abs(k) * 0.008, k * 0.026], [0.008, 0.008, 0.011], [P.black, 1], 0, 6);
        S.tube(b.wood, [0.01, 1.81, 0], [0.02, 1.835, 0], 0.27, [[P.straw, 1]], 14);
        S.tube(b.wood, [0.02, 1.83, 0], [0.03, 1.99, 0], 0.135, [[P.straw, 0.95]], 12);
        S.tube(b.wood, [0.02, 1.835, 0], [0.022, 1.865, 0], 0.141, [[P.red, 1]], 12);
        for (let k = 0; k < 26; k++) {
          // straw out of the cuffs and from under the coat
          const [z, y] = k < 8 ? [-0.78, 1.36] : k < 16 ? [0.78, 1.4] : [span(-0.2, 0.2), 0.74];
          const d = k < 16 ? [span(-0.08, 0.08), span(-0.12, 0.05), Math.sign(z) * span(0.08, 0.17)] : [span(-0.05, 0.05), -span(0.08, 0.2), span(-0.05, 0.05)];
          S.tube(b.wood, [0, y, z], [d[0], y + d[1], z + d[2]], 0.007, [[P.straw, span(0.9, 1.1)]], 4);
        }
        b.cast(0, -0.72, 0, 0.72, 1.3, 1.42);
        b.cast(0, -0.24, 0, 0.24, 0.75, 1.42);
        b.cast(0, -0.2, 0, 0.2, 1.55, 1.95);
        b.done();
        // its sleeves and the tails of its coat
        for (const m of [-1, 1]) cloth(b.g, 5, 3, (u, w, wind) => [0.03 + w * (0.02 + 0.3 * wind * (0.6 + 0.4 * wave(u * 4, 2.6))), 1.415 - w * (0.24 - 0.12 * wind) + (m > 0 ? 0.01 : -0.01) + 0.03 * wind * wave(u * 6, 4) * w, m * (0.18 + u * 0.56)], () => [P.plum, 0.98]);
        cloth(b.g, 5, 4, (u, w, wind) => [0.16 - 0.34 * u + w * (0.05 + 0.35 * wind * (0.6 + 0.4 * wave(u * 5, 2.4))), 0.95 - w * (0.42 - 0.18 * wind), -0.27 + 0.09 * wave(u * 3 + w, 2) * wind * w], () => [P.plum, 0.92]);
        cloth(b.g, 5, 4, (u, w, wind) => [0.16 - 0.34 * u + w * (0.05 + 0.35 * wind * (0.6 + 0.4 * wave(u * 5 + 1, 2.4))), 0.95 - w * (0.42 - 0.18 * wind), 0.27 + 0.09 * wave(u * 3 + w + 2, 2) * wind * w], () => [P.plum, 0.92]);
      },
      flags(t) {
        const b = stand(t);
        const HIGH = 2.55;
        for (const z of [-1.75, 1.75]) b.post(0, z, HIGH, 0.05, [P.white, 1]);
        for (const z of [-1.75, 1.75]) S.ball(b.wood, [0, HIGH + 0.03, z], [0.07, 0.07, 0.07], [P.red, 1], 0, 8);
        b.done();
        const sag = (u) => HIGH - 0.05 - 0.22 * Math.sin(Math.PI * u);
        const N = 8;
        const line = S.patches('wood', N * 3 * 2, b.g);
        keep(line.mesh);
        moving.push((wind) => {
          for (let i = 0; i < N; i++) {
            const [u0, u1] = [(i + 0.12) / N, (i + 0.88) / N];
            const z = (u) => -1.75 + 3.5 * u;
            const lift = 0.06 + 0.95 * wind * (0.75 + 0.25 * wave(i * 1.7, 3.1));
            const long = 0.34;
            const row = (w) => {
              const half = 1 - w;
              const mid = (u0 + u1) / 2;
              const out = Math.sin(lift * 1.25) * long * w + 0.05 * wind * wave(i * 2 + w * 4, 4.3) * w;
              return [lerp(mid, u0, half), lerp(mid, u1, half)].map((u) => [out, sag(u) - Math.cos(lift * 1.25) * long * w, z(u)]);
            };
            for (let k = 0; k < 3; k++) {
              const [p, q] = [row(k / 3), row((k + 1) / 3)];
              const colour = [P.red, P.yellow, P.blue, P.white][i % 4];
              line.set((i * 3 + k) * 2, [p[0], p[1], q[1], q[0]], colour, 1 - 0.12 * k * wind);
              // the string it hangs on
              const [s0, s1] = [(i + k / 3) / N, (i + (k + 1) / 3) / N];
              line.set((i * 3 + k) * 2 + 1, [[0, sag(s0) + 0.008, z(s0)], [0, sag(s1) + 0.008, z(s1)], [0, sag(s1) - 0.008, z(s1)], [0, sag(s0) - 0.008, z(s0)]], P.dark, 1);
            }
          }
          line.done();
        });
      },
      puddle(t) {
        const b = stand(t);
        const ring = (k, wob) => Array.from({ length: 30 }, (_, i) => {
          const a = (i / 30) * Math.PI * 2;
          const r = k * (1 + wob * (0.5 * Math.sin(a * 3 + t.x) + 0.35 * Math.sin(a * 5 + t.z)));
          return [Math.cos(a) * 1.75 * r, -Math.sin(a) * 1.9 * r];
        });
        const wet = S.heap();
        S.flat(wet, ring(1.13, 0.1).map(([a, z]) => [t.x + a * Math.cos(t.turn) + z * Math.sin(t.turn), t.z - a * Math.sin(t.turn) + z * Math.cos(t.turn)]), 0.0115, [0, 0]);
        keep(S.make('sand', wet, field));
        const water = S.heap();
        S.flat(water, ring(1, 0.1), 0.016, [1, 0]);
        keep(S.make('water', water, b.g));
        b.done();
      },
      bridge(t) {
        const b = stand(t);
        for (let k = 0; k < 10; k++) S.box(b.wood, [-1.26 + k * 0.28, 0.028, 0], [0.262, 0.034, 1.86 + span(-0.03, 0.03)], [k % 3 === 1 ? P.straw : P.pale, 0.9 + 0.05 * (k % 4)]);
        for (const z of [-0.98, 0.98]) {
          S.tube(b.wood, [-1.4, 0.055, z], [1.4, 0.055, z], 0.05, [[P.white, 1], [P.green, 1], [P.white, 1], [P.green, 1], [P.white, 1]], 8);
          b.cast(-1.4, z, 1.4, z, 0, 0.1);
        }
        b.done();
      },
    };

    // ================================================================ the rope and her hands
    const holding = S.heap();
    S.hand(holding, true);
    const fist = S.make('wood', holding, view.scene);
    const opened = S.heap();
    S.hand(opened);
    const palm = S.make('wood', opened, view.scene);
    const BITS = 18;
    const SIDES = 5;
    const rope = S.patches('wood', BITS * SIDES, view.scene);
    view.paint.scenery([fist, palm, rope.mesh]);
    let out = 0;
    /** The rope hangs from the ring of the headcollar to her hand, tight when she pulls, and on in a loop below her hand. */
    function hang(from, to, tight) {
      const far = from.distanceTo(to);
      const sag = lerp(0.32, 0.015, clamp(tight)) * clamp(1.3 - far * 0.35, 0.25, 1);
      const r = 0.0085;
      const spots = [];
      for (let i = 0; i <= BITS; i++) {
        const u = i / BITS;
        const p = v.lerpVectors(from, to, u);
        spots.push([p.x, p.y - sag * 4 * u * (1 - u), p.z]);
      }
      const rings = spots.map((p, i) => {
        const [a, b] = [spots[Math.max(0, i - 1)], spots[Math.min(BITS, i + 1)]];
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const l = Math.hypot(...d) || 1;
        const side = [-d[2] / l, 0, d[0] / l];
        const m = Math.hypot(...side) || 1;
        const e = side.map((q) => q / m);
        const n = [d[1] / l * e[2] - d[2] / l * e[1], d[2] / l * e[0] - d[0] / l * e[2], d[0] / l * e[1] - d[1] / l * e[0]];
        return Array.from({ length: SIDES }, (_, k) => {
          const a_ = (k / SIDES) * Math.PI * 2;
          return p.map((q, j) => q + (e[j] * Math.cos(a_) + n[j] * Math.sin(a_)) * r);
        });
      });
      for (let i = 0; i < BITS; i++) for (let k = 0; k < SIDES; k++) {
        const m = (k + 1) % SIDES;
        rope.set(i * SIDES + k, [rings[i][k], rings[i + 1][k], rings[i + 1][m], rings[i][m]], i % 2 ? P.blue : P.white, 1);
      }
      rope.done();
    }

    const holder = (label, key, on, off) => {
      const el = h('button', { type: 'button', class: 'hh-tool' }, h('kbd', {}, key), h('strong', {}, label));
      el.addEventListener('pointerdown', (e) => (el.setPointerCapture(e.pointerId), on()));
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(end, off);
      return el;
    };
    const walkOn = holder('Walk on', '↑', () => (press.walk = 1), () => (press.walk = 0));
    const steady = holder('Steady it', 'Space', () => (press.hand = true), () => (press.hand = false));

    const play = {
      hands: true,
      space: true,
      paused: 'It has found some grass.',
      get s() { return s; },
      again: () => ({ again: true }),
      leave() {
        clear();
        field.removeFromParent();
        for (const m of [fist, palm, rope.mesh]) S.drop(m);
        G.bench();
        for (const a of view.actors) a.mood = a.eyes = null;
      },
      after() {
        fist.visible = palm.visible = rope.mesh.visible = false;
        const { x, z, heading } = view.horse.at;
        const k = view.rig.frame.height / 1.6;
        const narrow = view.three.aspect < 1;
        return { at: [x, 0, z], far: 6.6 * k + 1.2, up: 1.5, turn: -heading + (Math.sin(heading) > 0 ? 1.25 : -1.25), side: narrow ? 0.01 : 1.6, look: 1 * k, swing: 0.08, low: narrow ? 0.9 : 2.1, glide: 2 };
      },
    };
    function clear() {
      for (const m of made) S.drop(m);
      field.clear();
      made = [];
      moving = [];
    }
    play.begin = ({ horse, seed: n, again = false }) => {
      if (!again) {
        // a grown horse has seen it all: practice borrows it as it was at one and a half
        me = horse.age >= H.Yard.GROWN ? { ...horse, name: `${horse.name}, long ago`, age: 1.5, trust: 0.4, bold: 0.45, led: 0.35, coat: null } : horse;
        seed = n;
      } else seed += 101;
      clear();
      const { START } = H.Leading;
      view.cast([{ id: me.id, genes: me.genes, seed: me.seed, age: me.age, tack: 'collar', x: START.x, z: START.z, h: START.h, coat: me.coat }]);
      const [actor] = view.actors;
      actor.mood = feel;
      s = H.leading(view.horse, { trust: me.trust, bold: me.bold, led: me.led }, { seed, tall: actor.rig.frame.height / 1.6 });
      for (const t of s.things) BUILD[t.id](t);
      view.paint.scenery(made);
      told = ended = blown = bob = turned = feelF = out = 0;
      press.walk = 0;
      press.hand = drag.on = false;
      drag.side = 0;
      fist.visible = rope.mesh.visible = true;
      for (const f of moving) f(0);
      G.sit({ scene: 'ring' });
      G.bench(walkOn, steady);
      look(1);
      view.cut = true;
    };

    /** How it feels about it all, in its pose. */
    function feel(p) {
      feelF = lerp(feelF, s.fear, 0.2);
      const f = feelF;
      const calm = s.calm;
      const wary = clamp(f * 2.6);
      p.ears = lerp(p.ears, 1, wary);
      if (s.doing === 'off' || f > 0.72) p.ears = lerp(p.ears, -0.7, clamp((f - 0.6) * 5));
      p.neck1 += 13 * f;
      p.neck2 += 12 * f;
      p.head += 7 * f + (f > 0.55 ? Math.sin(view.time * 17) * 1.1 : 0);
      p.dock += 16 * f;
      p.at[0] -= 0.07 * clamp((f - 0.45) * 3) * (s.doing === 'off' ? 0 : 1); // leaning back
      if (s.sniffs) {
        p.neck1 -= 24;
        p.neck2 -= 18;
        p.head += 12 + Math.sin(view.time * 12) * 2;
        p.ears = 1;
      }
      view.actors[0].eyes = calm > 0.5 && f < 0.35 ? 0.3 : 0;
    }

    // ================================================================ from beside its shoulder
    function look(dt) {
      const { heading } = view.horse.at;
      const k = 1 - Math.exp(-dt * 4);
      // mostly ahead, with its head at the side of the picture, and a little towards what it minds
      let want = -0.27;
      const t = s.sniffs || (s.fear > 0.12 && s.minds);
      if (t) want = clamp(H.near(Math.atan2(-(t.z - s.you.z), t.x - s.you.x) - heading) * 0.55 - 0.13, -0.62, 0.3);
      if (out > 0.1) want = Math.min(want, -0.27 - 0.42 * out); // round to the horse while she strokes it
      turned = lerp(turned || want, want, k * 0.6);
      const a = heading + turned;
      eyeY = 1.52 + Math.sin(bob * 7) * 0.012;
      const FAR = 3.2;
      const ahead = [s.you.x + Math.cos(a) * FAR, s.you.z - Math.sin(a) * FAR];
      view.orbit = { at: [ahead[0], 0, ahead[1]], far: FAR, up: eyeY, turn: Math.PI - a, side: 1e-6, look: 1.12, swing: 0, low: 0.05, fov: view.three.aspect < 1 ? 54 : 52 };
    }
    const X = new THREE.Vector3();
    const Y = new THREE.Vector3();
    const Z = new THREE.Vector3();
    const M = new THREE.Matrix4();
    const spot = new THREE.Vector3();
    /** A hand at the end of an arm that comes from this shoulder. */
    function arm(mesh, shoulder, up) {
      X.copy(mesh.position).sub(shoulder).normalize();
      Y.copy(up).addScaledVector(X, -X.dot(up)).normalize();
      Z.crossVectors(X, Y);
      mesh.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    }
    const UP = new THREE.Vector3(0, 1, 0);
    const shoulder = new THREE.Vector3();
    function hold(dt) {
      const cam = view.three;
      cam.updateMatrixWorld();
      const { rig } = view;
      const narrow = cam.aspect < 1;
      // the rope hand, low in the picture, drawn forward when it pulls
      const jog = Math.sin(bob * 7) * 0.006;
      fist.position.set(narrow ? -0.04 : -0.06, (narrow ? -0.27 : -0.2) + jog + 0.05 * s.pull, -0.52 + 0.12 * s.pull).applyMatrix4(cam.matrixWorld);
      shoulder.set(-0.3, -0.52, -0.02).applyMatrix4(cam.matrixWorld);
      arm(fist, shoulder, UP);
      const c = rig.anchors.cheek[1];
      rig.carry('head', v.set(c[0], c[1], -c[2]), spot);
      spot.applyMatrix4(rig.group.matrixWorld);
      hang(spot.clone(), v.set(0.03, 0.02, 0).applyMatrix4(M.compose(fist.position, fist.quaternion, X.set(1, 1, 1))).clone(), Math.max(s.pull, s.doing === 'off' ? 1 : 0));
      // and the other on its neck
      out = lerp(out, s.calm > 0.02 || (press.hand && s.calm) ? 1 : 0, 1 - Math.exp(-dt * 6));
      palm.visible = out > 0.03;
      if (!palm.visible) return;
      const k = rig.frame.height / 1.6;
      at.copy(rig.at.neck2).lerp(rig.at.head, 0.22 + 0.16 * Math.sin(view.time * 3.2));
      at.z -= 0.085 * k;
      at.y -= 0.05 * k;
      at.applyMatrix4(rig.group.matrixWorld);
      shoulder.set(0.3, -0.5, 0).applyMatrix4(cam.matrixWorld);
      X.copy(at).sub(cam.position);
      if (X.length() > 0.95) at.copy(cam.position).addScaledVector(X.normalize(), 0.95);
      const w = out * out * (3 - 2 * out);
      palm.position.set(0.3, -0.6, -0.4).applyMatrix4(cam.matrixWorld).lerp(at, w);
      // its back to her, flat on the neck
      arm(palm, shoulder, v.subVectors(at, cam.position).normalize());
    }

    play.pointer = (kind, x) => {
      if (kind === 'down') Object.assign(drag, { on: true, x });
      if (kind === 'move' && drag.on) drag.side = Math.abs(x - drag.x) > 0.06 ? Math.sign(x - drag.x) : 0;
      if (kind === 'up') Object.assign(drag, { on: false, side: 0 });
    };
    play.step = (dt, { steer = 0, walk = 0, space = false } = {}) => {
      const did = { walk: Math.max(0, walk || press.walk), steer: steer || -drag.side, hand: space || press.hand };
      if (did.hand) did.walk = 0;
      s.step(dt, did);
      view.horse.step(dt);
      if (s.speed > 0.25) {
        const step = Math.floor((bob * 7) / Math.PI);
        bob += dt * clamp(s.speed / 1.2, 0.6, 1.8);
        if (Math.floor((bob * 7) / Math.PI) !== step) G.sound.step();
      }
      blown += dt * (1.1 + 5.2 * s.wind);
      for (const f of moving) f(0.05 + 0.95 * s.wind);
      look(dt);
      hold(dt);
      for (const n of s.news.splice(0)) tell(n);
      if (s.over && !ended) ended = 0.001;
      if (ended && (ended += dt) > 0.5) results();
    };
    function tell({ kind, thing }) {
      if (kind === 'wind') {
        G.sound.rustle();
        if (s.things.some((t) => !t.done && t.flaps)) G.pop({ badge: '≈', title: 'The wind is getting up', note: 'Things will flap. Stand, and steady it', tone: 'fair' });
      }
      if (kind === 'plants') {
        G.sound.snort();
        G.pop({ badge: '!', title: 'It plants its feet', note: 'Stop pulling. Let it look', tone: 'fair' });
      }
      if (kind === 'off') {
        G.sound.snort();
        G.pop({ badge: '!', title: 'Away it goes', note: thing ? `Too close to ${thing.name}, too soon` : 'Give it a moment', tone: 'poor' });
      }
      if (kind === 'met') {
        G.sound.mark(s.met === s.things.length ? 10 : 9);
        const left = s.things.length - s.met;
        G.pop({ badge: '✓', title: thing.how === 'touch' ? `It sniffed ${thing.name}` : thing.id === 'flags' ? 'Under the flags it goes' : thing.id === 'puddle' ? 'Right through the puddle' : 'Over the bridge', note: left ? `${left} more to go` : 'That is all of them', tone: 'good' });
      }
      if (kind === 'called') G.pop({ badge: '♪', title: 'Time to go in', note: 'The rest can wait', tone: 'fair' });
    }
    play.readouts = (dt) => {
      if ((told -= dt) > 0) return;
      told = 0.1;
      const left = s.things.filter((t) => !t.done);
      const t = s.minds;
      G.card({ name: me.name, way: `${s.met} of ${s.things.length} met`, next: left.length ? `Still: ${left.map((q) => q.name.replace('the ', '')).join(', ')}` : 'All of them' });
      const { say, key } = G;
      const { help } = G.prefs;
      const tap = G.touchy();
      if (s.over || ended || s.doing === 'off' || help === 'none') return say('');
      const words = help === 'lots' || G.teach || s.met < 1;
      if (s.pull > 0) return say('pull', 'Let go: pulling makes it worse');
      if (s.sniffs) return say('sniff', 'It is having a sniff. Stand still');
      if (s.fear > 0.34 && t) return say('steady', ...(tap ? ['Hold Steady it'] : [key('Space'), 'Steady it']), `: it is not sure about ${t.name}`);
      if (!words) return say('');
      if (s.time < 8) return say('start', ...(tap ? ['Hold Walk on, and slide to turn'] : [key('↑'), 'Walk on.', key('←'), key('→'), 'Any way you like']));
      if (t && s.fear > 0.1 && t.known < 0.7) return say('wait', 'Wait here. It is getting used to it');
      if (t && t.known > 0.5) return say('go', t.how === 'touch' ? 'Now a little closer, until it can sniff it' : 'Now take it through, straight on');
      return say('');
    };
    function results() {
      const [n, q] = [s.met, s.quality()];
      const all = n === s.things.length;
      const how = s.spooks ? `It jumped away ${s.spooks === 1 ? 'once' : `${s.spooks} times`}.` : s.plants > 1 ? `It planted its feet ${s.plants} times, and never ran.` : 'It never once wanted to run.';
      G.over({ quality: q, met: n }, {
        title: all ? (q > 0.93 ? 'Afraid of nothing' : 'It has met them all') : n ? 'Braver than this morning' : 'A lot to look at',
        content: h('div', { class: 'hh-sheet' },
          h('p', { class: 'hh-total' }, h('b', {}, `${n} of ${s.things.length}`), h('span', {}, ` met. ${how}`)),
          h('ol', { class: 'hh-ladder' }, s.things.map((t) => h('li', { class: t.done ? 'is-done' : '' }, h('b', {}, t.done ? '✓' : ''), Name(t))))),
        buttons: [{ label: 'Again', primary: true, onClick: () => G.restart(play.again()) }],
      });
    }
    return play;
  };
})();
