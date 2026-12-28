// Full Slew: draws a race. It reads the race and the track, hears events, and never changes either.
//
//   const view = FullSlew.makeView({ THREE, L, canvas, calm });
//   view.enter(track, cars, liveries);       // builds the place (places.js) and the cars (craft.js)
//   view.haunt(livery); view.ghost(pose);    // a see-through car, and where it is: { s, x, h, nose, dir } or null
//   view.frame(dt, race, { car, camera });   // camera: chase | low | nose | orbit | show
//   view.hear(name, data, car);              // the events of race.js
//   view.size(width, height, ratio); view.quality('high' | 'low'); view.dispose();
//
// Places on the road are worked out in the road's own frame, so the camera rides through a loop like the car does.
// Its dice are its own (L.rng), never the rules'.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  function makeView({ THREE, L, canvas, calm = false }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.autoClear = false;
    const paint = FS.makePaint(THREE, L);
    const skies = FS.makeSkies(THREE, renderer);
    const M = FS.models(L);
    const C = FS.crafts(L);
    const { set } = paint;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, 0.5, 14000);
    const dice = L.rng('full-slew look');
    let track = null;
    let world = null;
    let rigs = [];
    let high = true;
    let time = 0;

    const geo = (mesh) => L.three.geometry(THREE, mesh);

    // ================================================================ things that every place has
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), paint.sky);
    dome.scale.setScalar(9000);
    dome.frustumCulled = false;
    dome.renderOrder = 10;
    scene.add(dome);
    // ================================================================ the place
    const here = {};
    const vec = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    const onRoad = (...a) => world.onRoad(...a);
    /** The big pictures of the sky: smaller ones on Low. */
    const wear = () => paint.wear(FS.themeOf(track.id), skies.paint(FS.themeOf(track.id), high ? 1024 : 512));

    // ================================================================ the cars
    const shared = {
      lift: geo(C.lift()),
      flame: (() => {
        const g = new THREE.CylinderGeometry(0.36, 0.05, 1, 12, 6, true).translate(0, 0.5, 0);
        // v runs from the nozzle (0) to the tip (1); the flame points along −z
        g.rotateX(Math.PI / 2).rotateY(Math.PI);
        const uv = g.attributes.uv;
        const p = g.attributes.position;
        for (let i = 0; i < uv.count; i++) uv.setY(i, clamp(-p.getZ(i)));
        for (let i = 0; i < p.count; i++) {
          const k = lerp(1, 0.12, clamp(-p.getZ(i)));
          const r = Math.hypot(p.getX(i), p.getY(i)) || 1;
          p.setXY(i, (p.getX(i) / r) * 0.36 * k, (p.getY(i) / r) * 0.36 * k);
        }
        g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(p.count).fill(1), 1));
        return g;
      })(),
      shadow: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      pool: (() => {
        const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(4).fill(1), 1));
        return g;
      })(),
    };
    const shadowPaint = new THREE.ShaderMaterial({
      uniforms: { uDark: { value: 0.6 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform float uDark; void main() { vec2 q = vUv * 2.0 - 1.0; float k = 1.0 - smoothstep(0.35, 1.0, length(q * vec2(1.0, 1.0))); gl_FragColor = vec4(0.0, 0.0, 0.0, k * uDark); }',
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });

    // Whoever has raced once keeps their shape and their decals until the game is left.
    const garage = new Map();
    function garaged(livery) {
      if (garage.has(livery)) return garage.get(livery);
      const { mesh, jets, lifts } = C.car(livery);
      const decals = new THREE.CanvasTexture(C.decals(livery));
      Object.assign(decals, { flipY: false, premultiplyAlpha: true, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
      const made = { body: geo(mesh), decals, jets, lifts };
      garage.set(livery, made);
      return made;
    }

    const TAIL = 64; // points of a ribbon
    function ribbon(colour) {
      const g = new THREE.BufferGeometry();
      const pos = new Float32Array(TAIL * 2 * 3);
      const fade = new Float32Array(TAIL * 2);
      const uv = new Float32Array(TAIL * 2 * 2);
      const idx = [];
      for (let i = 0; i < TAIL; i++) {
        uv.set([0, i / TAIL, 1, i / TAIL], i * 4);
        if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
      }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('fade', new THREE.BufferAttribute(fade, 1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, colour);
      mesh.frustumCulled = false;
      return { mesh, g, points: [], started: false };
    }
    /** Add where the lifter is now, and lay the strip through where it was. */
    function trail(r, at, side, width, heat, dt) {
      for (const p of r.points) p.heat *= Math.exp(-dt * 1.7);
      r.points.unshift({ at, side, width, heat });
      if (r.points.length > TAIL) r.points.pop();
      const pos = r.g.attributes.position;
      const fade = r.g.attributes.fade;
      for (let i = 0; i < TAIL; i++) {
        const p = r.points[Math.min(i, r.points.length - 1)];
        const w = p.width * (1 + i * 0.012);
        for (const [k, sign] of [[0, -1], [1, 1]]) {
          pos.setXYZ(i * 2 + k, p.at[0] + p.side[0] * w * sign, p.at[1] + p.side[1] * w * sign, p.at[2] + p.side[2] * w * sign);
          fade.setX(i * 2 + k, p.heat * (1 - i / TAIL));
        }
      }
      pos.needsUpdate = fade.needsUpdate = true;
    }

    const PIVOT = 2.2; // a slewing car turns about a point this far ahead of its middle: the nose holds the line, the tail swings
    const ENDS = [3.2, 3.6, 1.7]; // from the middle to the nose, to the tail, and to the side: these stay inside the rails
    const HANG = 0.12; // how far the whole car hangs above where its lifters would touch the road
    function dress(car, livery) {
      const { body: shape, decals, jets, lifts } = garaged(livery);
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      const skin = paint.car(decals, livery.glow);
      const body = new THREE.Mesh(shape, skin);
      const lean = new THREE.Group();
      lean.add(body);
      const slots = paint.lift(livery.glow);
      const feet = lifts.map(([x, y, z, size]) => {
        const b = new THREE.Mesh(shared.lift, slots);
        b.position.set(x, y + 0.1, z);
        b.scale.setScalar(size);
        lean.add(b);
        return b;
      });
      const fire = paint.light('flame', livery.glow);
      const flames = jets.map(([x, y, z, r]) => {
        const f = new THREE.Mesh(shared.flame, fire);
        f.position.set(x, y, z + 0.06);
        f.size = r / 0.36;
        lean.add(f);
        return f;
      });
      group.add(lean);
      const spill = paint.light('pool', livery.glow, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const pool = new THREE.Mesh(shared.pool, spill);
      const shadow = new THREE.Mesh(shared.shadow, shadowPaint.clone());
      const glow = paint.light('ribbon', livery.glow);
      const tails = [ribbon(glow), ribbon(glow)];
      for (const o of [shadow, pool]) o.matrixAutoUpdate = false;
      for (const o of [group, shadow, pool]) o.traverse((q) => Object.assign(q, { frustumCulled: false, renderOrder: o === group ? -3 : 0 })); // the near things first: they hide the rest
      scene.add(group, shadow, pool, tails[0].mesh, tails[1].mesh);
      // The ribbons come from the back lifters: the last two.
      return { car, livery, group, lean, body, skin, slots, feet, fire, flames, shadow, pool, spill, glow, tails, from: lifts.slice(-2), tilt: 0, swing: 1, burn: 0, flash: 0, heat: 0, at: new THREE.Vector3() };
    }
    function undress(r) {
      for (const o of [r.group, r.shadow, r.pool, r.tails[0].mesh, r.tails[1].mesh]) scene.remove(o);
      for (const t of r.tails) t.g.dispose();
      for (const m of [r.skin, r.slots, r.fire, r.spill, r.glow]) paint.drop(m);
      r.shadow.material.dispose();
    }

    const flat = {};
    /** Where a car stands in the world. swing: 1 if it turns about a point near its nose, 0 about its middle. */
    function stand(car, swing, at) {
      const p = track.at(car.s, flat);
      const [sn, cn] = [Math.sin(car.nose), Math.cos(car.nose)];
      const f = new THREE.Vector3(p.f[0] * cn + p.r[0] * sn, p.f[1] * cn + p.r[1] * sn, p.f[2] * cn + p.r[2] * sn).normalize();
      const u = vec(p.u).normalize();
      const left = new THREE.Vector3().crossVectors(u, f).normalize();
      at.set(p.x + p.r[0] * car.x + p.u[0] * car.h, p.y + p.r[1] * car.x + p.u[1] * car.h, p.z + p.r[2] * car.x + p.u[2] * car.h);
      const arm = PIVOT * swing;
      let over = (Math.sin(car.dir) - sn) * arm;
      // Beside a rail there is no room for a tail to swing: the whole car moves over.
      const room = track.half - 0.3 - ENDS[2] * Math.abs(cn);
      const [head, end] = [car.x + over + sn * ENDS[0], car.x + over - sn * ENDS[1]];
      over -= Math.max(0, Math.max(head, end) - room) + Math.min(0, Math.min(head, end) + room);
      at.addScaledVector(vec(p.r), over).addScaledVector(vec(p.f), (Math.cos(car.dir) - cn) * arm);
      return { p, f, u, left };
    }
    function place(r, dt) {
      const { car } = r;
      // In the air it turns about its middle.
      r.swing += ((car.air ? 0 : 1) - r.swing) * (1 - Math.exp(-dt * 7));
      const { p, f, u, left } = stand(car, r.swing, r.at);
      r.group.matrix.makeBasis(left, u, f).setPosition(r.at);
      r.group.matrixWorldNeedsUpdate = true;
      r.group.visible = r.shadow.visible = r.pool.visible = car.down <= 0;
      const slip = wrap(car.nose - car.dir);
      const near = 1 - Math.exp(-dt * 9);
      r.tilt += (clamp(slip * 0.16 + car.steer * 0.05, -0.24, 0.24) - r.tilt) * near;
      r.lean.rotation.z = r.tilt;
      r.lean.rotation.x = car.air ? clamp(-car.vh * 0.004, -0.2, 0.2) : 0;
      // It bobs on its lifters, and trembles at speed.
      r.lean.position.y = HANG + (calm ? 0 : Math.sin(time * 2.1 + car.id * 1.9) * 0.05 * (1 - clamp(car.v / 90)) + Math.sin(time * 47 + car.id) * 0.012 * clamp(car.v / 200));
      // The lifters point where the car goes, whatever its nose does.
      for (const b of r.feet) b.rotation.y = slip;
      r.burn += ((car.boosting ? 1 : car.kick > 0 ? 0.75 : 0.26) * clamp(car.v / 60) - r.burn) * (1 - Math.exp(-dt * 12));
      for (const f of r.flames) {
        const wide = f.size * (0.86 + r.burn * 0.34);
        f.scale.set(wide, wide, (0.8 + r.burn * 4.6) * (0.45 + f.size * 0.6));
      }
      r.fire.uniforms.uPower.value = 0.5 + r.burn * 0.9;
      r.flash = Math.max(0, r.flash - dt * 5);
      r.skin.uniforms.uFlash.value = r.flash;
      r.skin.uniforms.uBurn.value = r.burn;
      r.skin.uniforms.uUp.value.copy(u);
      const hot = car.air || car.down > 0 ? 0 : car.side ? clamp(0.4 + Math.abs(slip) * 0.5) : car.boosting ? 0.35 : 0;
      r.heat += (hot - r.heat) * (1 - Math.exp(-dt * 14));
      r.slots.uniforms.uHot.value = r.heat;
      r.tails.forEach((t, i) => {
        const [wx, , wz] = r.from[i];
        const at = [r.at.x + left.x * wx + f.x * wz + u.x * 0.1, r.at.y + left.y * wx + f.y * wz + u.y * 0.1, r.at.z + left.z * wx + f.z * wz + u.z * 0.1];
        const [sd, cd] = [Math.sin(car.dir), Math.cos(car.dir)];
        trail(t, at, [p.r[0] * cd - p.f[0] * sd, p.r[1] * cd - p.f[1] * sd, p.r[2] * cd - p.f[2] * sd], 0.5, r.heat, dt);
      });
      // The shadow stays on the road.
      const under = r.at.clone().addScaledVector(u, 0.05 - car.h);
      r.shadow.matrix.makeBasis(left, u, f).setPosition(under).scale(new THREE.Vector3(4.9 + car.h * 0.1, 1, 9.4 + car.h * 0.1));
      r.shadow.matrixWorldNeedsUpdate = true;
      r.shadow.material.uniforms.uDark.value = p.gap ? 0 : 0.72 / (1 + Math.max(0, car.h) * 0.12);
      r.pool.matrix.makeBasis(left, u, f).setPosition(under.addScaledVector(u, 0.03)).scale(new THREE.Vector3(5.6, 1, 7.6));
      r.pool.matrixWorldNeedsUpdate = true;
      r.spill.uniforms.uPower.value = p.gap ? 0 : (0.34 + r.heat * 0.6) / (1 + Math.max(0, car.h) * 0.7);
    }

    // ================================================================ the ghost
    let spirit = null; // { mesh, at }
    function haunt(livery) {
      if (spirit) {
        scene.remove(spirit.mesh);
        paint.drop(spirit.mesh.material);
        spirit = null;
      }
      if (!livery) return;
      const mesh = new THREE.Mesh(garaged(livery).body, paint.ghost(livery.glow));
      Object.assign(mesh, { matrixAutoUpdate: false, frustumCulled: false, visible: false });
      scene.add(mesh);
      spirit = { mesh, at: new THREE.Vector3() };
    }
    function ghost(pose) {
      if (!spirit) return;
      spirit.mesh.visible = !!pose;
      if (!pose) return;
      const { f, u, left } = stand(pose, pose.h > 0.3 ? 0 : 1, spirit.at);
      spirit.mesh.matrix.makeBasis(left, u, f).setPosition(spirit.at.addScaledVector(u, HANG));
      spirit.mesh.matrixWorldNeedsUpdate = true;
    }

    // ================================================================ sparks, streaks, the sound barrier
    const SPARKS = 200;
    const sparks = [];
    const sparkMesh = (() => {
      const g = new THREE.BufferGeometry();
      const n = SPARKS * 4;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(n), 1));
      const uv = new Float32Array(n * 2);
      const idx = [];
      for (let i = 0; i < SPARKS; i++) {
        uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, paint.light('spark', '#ffffff', { vertexColors: true }));
      m.frustumCulled = false;
      scene.add(m);
      return m;
    })();
    function spray(r, count, side, colour, spread = 26) {
      const p = track.at(r.car.s, {});
      const c = new THREE.Color(colour);
      for (let i = 0; i < count; i++) {
        if (sparks.length >= SPARKS) sparks.shift();
        const at = r.at.clone().addScaledVector(vec(p.r), side * 2).addScaledVector(vec(p.u), dice.range(0.2, 1));
        const v = vec(p.f).multiplyScalar(r.car.v * dice.range(0.55, 0.95)).addScaledVector(vec(p.r), -side * dice.range(2, spread)).addScaledVector(vec(p.u), dice.range(3, spread));
        sparks.push({ at, v, down: vec(p.u).multiplyScalar(-55), life: dice.range(0.25, 0.7), age: 0, c });
      }
    }
    const [e0, e1, e2] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    function stepSparks(dt, wind) {
      const { position, color, fade } = sparkMesh.geometry.attributes;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const q = sparks[i];
        q.age += dt;
        if (q.age > q.life) {
          sparks.splice(i, 1);
          continue;
        }
        q.v.addScaledVector(q.down, dt);
        q.at.addScaledVector(q.v, dt);
      }
      for (let i = 0; i < SPARKS; i++) {
        const q = sparks[i];
        for (let k = 0; k < 4; k++) fade.setX(i * 4 + k, q ? 1 - q.age / q.life : 0);
        if (!q) continue;
        // As long as it moves past the eye in a sixtieth of a second.
        e0.copy(q.v).sub(wind).multiplyScalar(0.022);
        e1.copy(q.at).sub(camera.position);
        e2.crossVectors(e0, e1).normalize().multiplyScalar(0.07);
        [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(([a, b], k) => {
          position.setXYZ(i * 4 + k, q.at.x + e2.x * a - e0.x * b, q.at.y + e2.y * a - e0.y * b, q.at.z + e2.z * a - e0.z * b);
          color.setXYZ(i * 4 + k, q.c.r, q.c.g, q.c.b);
        });
      }
      position.needsUpdate = color.needsUpdate = fade.needsUpdate = true;
    }

    const STREAKS = 130;
    const streakPaint = paint.light('streak', '#ffffff');
    const streaks = (() => {
      const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(4).fill(1), 1));
      const m = new THREE.InstancedMesh(g, streakPaint, STREAKS);
      m.frustumCulled = false;
      m.list = Array.from({ length: STREAKS }, () => ({ s: -1e9, x: 0, h: 0, turn: 0 }));
      scene.add(m);
      return m;
    })();
    function stepStreaks(car, power) {
      streakPaint.uniforms.uPower.value = power;
      streaks.visible = power > 0.01;
      if (!streaks.visible) return;
      const long = clamp(car.v * 0.075, 3, 28);
      streaks.list.forEach((q, i) => {
        const fresh = q.s < car.s - 25 || q.s > car.s + 520;
        if (fresh) {
          q.s = car.s + (q.s < 0 || q.s > car.s + 520 ? dice.range(0, 420) : dice.range(320, 470));
          const a = dice.range(-0.15, Math.PI + 0.15);
          const far = dice.range(9, 34);
          q.x = Math.cos(a) * far;
          q.h = 2 + Math.max(0, Math.sin(a)) * far * 0.8;
          q.turn = Math.atan2(q.h - 3, q.x);
        }
        const m = onRoad(q.s, q.x, q.h);
        m.multiply(new THREE.Matrix4().makeRotationZ(q.turn + Math.PI / 2)).scale(new THREE.Vector3(0.11, 1, long));
        streaks.setMatrixAt(i, m);
      });
      streaks.instanceMatrix.needsUpdate = true;
    }

    const shocks = [0, 1, 2].map(() => {
      const g = new THREE.CylinderGeometry(1, 1.12, 0.25, 48, 1, true).rotateX(Math.PI / 2);
      g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      const m = new THREE.Mesh(g, paint.light('shock', '#ffffff'));
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      m.visible = false;
      m.age = 9;
      scene.add(m);
      return m;
    });
    function shock(r, colour, size = 60) {
      const m = shocks.reduce((a, b) => (a.age > b.age ? a : b));
      Object.assign(m, { age: 0, s: r.car.s, x: r.car.x, h: r.car.h + 1, size, follow: r.car });
      m.material.uniforms.uColour.value.set(colour);
    }
    function stepShocks(dt) {
      for (const m of shocks) {
        m.age += dt;
        const t = m.age / 0.7;
        m.visible = t < 1;
        if (!m.visible) continue;
        const R = 2 + m.size * (1 - (1 - t) ** 3);
        // It is left behind, but slowly, or nobody would see it.
        const s = lerp(m.s, m.follow.s, 0.93) + 4;
        m.matrix = onRoad(s, m.x, m.h, [R, R, 6 + R * 0.4]);
        m.matrixWorldNeedsUpdate = true;
        m.material.uniforms.uPower.value = (1 - t) ** 1.5;
      }
    }
    // The cone of mist that a car wears as it goes through the speed of sound.
    const cone = (() => {
      const g = new THREE.CylinderGeometry(4.6, 0.5, 5, 40, 8, true).rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      const fade = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) fade[i] = 1;
      g.setAttribute('fade', new THREE.BufferAttribute(fade, 1));
      const m = new THREE.Mesh(g, paint.light('shock', '#dff6ff'));
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      scene.add(m);
      return m;
    })();

    // ================================================================ cameras
    const eye = { x: 0, back: 10, fov: 70, shake: 0, roll: 0, ready: false, up: new THREE.Vector3(0, 1, 0) };
    const target = new THREE.Vector3();
    const [behind, front] = [{}, {}];
    function look(dt, race, { car, camera: mode }) {
      const fast = clamp(car.v / 385);
      const ease = (k) => (eye.ready ? 1 - Math.exp(-dt * k) : 1);
      const boost = car.boosting || car.kick > 0 ? 1 : 0;
      eye.shake = Math.max(0, eye.shake - dt * 2.4);
      if (mode === 'orbit' || mode === 'show') {
        // Beside the car and swinging round it: the start, the finish and the start screen.
        const show = mode === 'show';
        const a = show ? 0.55 + Math.sin(time * 0.21) * 0.95 : time * 0.35 + 2;
        const d = show ? 9.4 : 10.5;
        const side = clamp(car.x + Math.sin(a) * d, -track.half + 1.5, track.half - 1.5);
        // The start screen stays as far off when the rail is in the way: further ahead instead.
        const on = show ? Math.sqrt(Math.max(1, d * d - (side - car.x) ** 2)) : Math.cos(a) * d;
        const p = track.at(car.s + on, behind);
        const h = (show ? 2.3 : 2.4) + Math.sin(time * 0.17) * (show ? 0.7 : 0.9) + Math.max(0, car.h);
        camera.position.set(p.x + p.r[0] * side + p.u[0] * h, p.y + p.r[1] * side + p.u[1] * h, p.z + p.r[2] * side + p.u[2] * h);
        eye.up.set(...p.u);
        const q = track.at(car.s, front);
        target.set(q.x + q.r[0] * car.x + q.u[0] * (car.h + 1), q.y + q.r[1] * car.x + q.u[1] * (car.h + 1), q.z + q.r[2] * car.x + q.u[2] * (car.h + 1));
        eye.fov = show ? 50 : 58;
        eye.ready = false;
      } else {
        const nose = mode === 'nose';
        const low = mode === 'low';
        eye.back += ((low ? 7.6 : 10.4) + boost * 1.9 - eye.back) * ease(3.5);
        eye.x += (car.x - eye.x) * ease(low ? 12 : 8);
        const back = nose ? -2.2 : eye.back;
        const up = (nose ? 1.25 : low ? 2.1 : 3.9) + (car.air ? car.h : Math.max(0, car.h));
        const x = nose ? car.x : eye.x * 0.97;
        const p = track.at(car.s - back, behind);
        camera.position.set(p.x + p.r[0] * x + p.u[0] * up, p.y + p.r[1] * x + p.u[1] * up, p.z + p.r[2] * x + p.u[2] * up);
        // Closer in a loop, where the road ahead climbs out of the picture.
        const reach = (34 + fast * 26) / (1 + Math.max(0, p.ku) * 130);
        const q = track.at(car.s + reach, front);
        const lead = clamp(nose ? car.x + Math.sin(car.dir) * reach : lerp(eye.x, car.x, 0.5) + Math.sin(car.dir) * reach * 0.45, -track.half, track.half);
        const over = nose ? 1 : 1.2 + car.h * 0.8;
        target.set(q.x + q.r[0] * lead + q.u[0] * over, q.y + q.r[1] * lead + q.u[1] * over, q.z + q.r[2] * lead + q.u[2] * over);
        eye.up.set(...p.u);
        eye.fov += ((nose ? 76 : 60) + fast * fast * 24 + boost * (calm ? 2 : 7) - eye.fov) * ease(5);
        eye.ready = true;
        // Into the countdown from in front of the grid.
        if (race && race.time < -0.6 && !calm) {
          const t = clamp((race.time + 3.2) / 2.4);
          const k = 1 - t * t * (3 - 2 * t);
          const a = track.at(car.s + 9 - t * 10, {});
          const side = car.x + 7;
          const from = new THREE.Vector3(a.x + a.r[0] * side + a.u[0] * 1.4, a.y + a.r[1] * side + a.u[1] * 1.4, a.z + a.r[2] * side + a.u[2] * 1.4);
          camera.position.lerp(from, k);
          target.lerp(new THREE.Vector3(...track.spot(car.s, car.x, 1)), k);
        }
      }
      camera.up.copy(eye.up);
      camera.lookAt(target);
      const lean = calm || mode === 'orbit' || mode === 'show' ? 0 : clamp(-wrap(car.nose - car.dir) * 0.07 - car.steer * 0.02, -0.11, 0.11);
      eye.roll += (lean - eye.roll) * ease(5);
      camera.rotateZ(eye.roll);
      if (!calm) {
        const k = eye.shake * eye.shake * 0.035 + clamp((car.v - 270) / 120) * 0.0035;
        camera.rotateX(Math.sin(time * 71) * k);
        camera.rotateY(Math.sin(time * 83 + 1) * k);
      }
      camera.fov = eye.fov;
      // The start screen's panel covers the left: the car stands in what is left of the picture.
      if (mode === 'show' && width > height) camera.setViewOffset(width, height, -width * 0.2, 0, width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }

    // ================================================================ the lens: glow, and a blur that streams from the way ahead
    const post = (() => {
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
      quad.frustumCulled = false;
      const stage = new THREE.Scene();
      stage.add(quad);
      const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
      const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: `varying vec2 vUv; ${fragmentShader}`, uniforms, depthTest: false, depthWrite: false });
      const u = (value) => ({ value });
      const pick = mat(
        `uniform sampler2D uPic; uniform vec2 uDot;
        void main() {
          vec4 a = texture2D(uPic, vUv + uDot * vec2(-1.0, -1.0)), b = texture2D(uPic, vUv + uDot * vec2(1.0, -1.0));
          vec4 c = texture2D(uPic, vUv + uDot * vec2(-1.0, 1.0)), d = texture2D(uPic, vUv + uDot);
          gl_FragColor = vec4((a.rgb * a.a + b.rgb * b.a + c.rgb * c.a + d.rgb * d.a) * 0.25, 1.0);
        }`,
        { uPic: u(null), uDot: u(new THREE.Vector2()) },
      );
      const smear = mat(
        `uniform sampler2D uPic; uniform vec2 uWay;
        void main() {
          vec3 c = texture2D(uPic, vUv).rgb * 0.227;
          c += (texture2D(uPic, vUv + uWay * 1.385).rgb + texture2D(uPic, vUv - uWay * 1.385).rgb) * 0.316;
          c += (texture2D(uPic, vUv + uWay * 3.231).rgb + texture2D(uPic, vUv - uWay * 3.231).rgb) * 0.0703;
          gl_FragColor = vec4(c, 1.0);
        }`,
        { uPic: u(null), uWay: u(new THREE.Vector2()) },
      );
      // Red reaches further out than blue, which gives the edges their colour.
      const finish = mat(
        `uniform sampler2D uPic, uSoft; uniform vec2 uCentre; uniform float uRush, uGlowing, uFlash, uAspect; uniform vec3 uTint;
        void main() {
          vec2 way = vUv - uCentre;
          float d = length(way * vec2(uAspect, 1.0));
          vec2 st = way * uRush * smoothstep(0.2, 1.0, d) * 0.085;
          // Each pixel starts a little further along, so six looks make a smear and not six copies.
          float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec2 from = vUv - st * grain;
          vec3 a = texture2D(uPic, from).rgb;
          vec3 b = texture2D(uPic, from - st).rgb;
          vec3 c = texture2D(uPic, from - st * 2.0).rgb;
          vec3 e = texture2D(uPic, from - st * 3.0).rgb;
          vec3 f = texture2D(uPic, from - st * 4.0).rgb;
          vec3 g = texture2D(uPic, from - st * 5.0).rgb;
          vec3 pic = vec3(
            a.r * 0.10 + b.r * 0.14 + c.r * 0.18 + e.r * 0.20 + f.r * 0.20 + g.r * 0.18,
            a.g * 0.18 + b.g * 0.20 + c.g * 0.20 + e.g * 0.18 + f.g * 0.14 + g.g * 0.10,
            a.b * 0.28 + b.b * 0.24 + c.b * 0.18 + e.b * 0.14 + f.b * 0.10 + g.b * 0.06);
          pic += texture2D(uSoft, vUv - st * 2.0).rgb * uGlowing;
          pic *= 1.0 - 0.3 * smoothstep(0.55, 1.25, d);
          pic = mix(pic, uTint, uFlash);
          gl_FragColor = vec4(pic, 1.0);
        }`,
        { uPic: u(null), uSoft: u(null), uCentre: u(new THREE.Vector2(0.5, 0.5)), uRush: u(0), uGlowing: u(1), uFlash: u(0), uAspect: u(1.7), uTint: u(new THREE.Color('#ffffff')) },
      );
      let big = null;
      let small = [];
      const drop = () => [big, ...small].forEach((t) => t && t.dispose());
      return {
        finish,
        size(w, h, samples) {
          drop();
          const o = { type: THREE.UnsignedByteType, depthBuffer: false };
          // The stencil is not used, but asking for one gives 24 bits of depth. Without it three.js takes 16, and from a
          // kilometre away things 30 m behind each other shine through.
          big = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, samples, stencilBuffer: true });
          const [sw, sh] = [Math.max(1, w >> 2), Math.max(1, h >> 2)];
          small = [new THREE.WebGLRenderTarget(sw, sh, o), new THREE.WebGLRenderTarget(sw, sh, o)];
          finish.uniforms.uAspect.value = w / h;
        },
        draw(glowing) {
          renderer.setRenderTarget(big);
          renderer.clear();
          renderer.render(scene, camera);
          const run = (material, to) => {
            quad.material = material;
            renderer.setRenderTarget(to);
            renderer.render(stage, lens);
          };
          if (glowing) {
            pick.uniforms.uPic.value = big.texture;
            pick.uniforms.uDot.value.set(1 / big.width, 1 / big.height);
            run(pick, small[0]);
            for (const k of [1, 2.2]) {
              smear.uniforms.uPic.value = small[0].texture;
              smear.uniforms.uWay.value.set(k / small[0].width, 0);
              run(smear, small[1]);
              smear.uniforms.uPic.value = small[1].texture;
              smear.uniforms.uWay.value.set(0, k / small[0].height);
              run(smear, small[0]);
            }
          }
          finish.uniforms.uPic.value = big.texture;
          finish.uniforms.uSoft.value = small[0].texture;
          finish.uniforms.uGlowing.value = glowing ? 0.95 : 0;
          run(finish, null);
        },
        dispose() {
          drop();
          [pick, smear, finish].forEach((m) => m.dispose());
        },
      };
    })();

    // ================================================================ what the game calls
    let [width, height, ratio] = [2, 2, 1];
    function resize() {
      renderer.setPixelRatio(1);
      const [w, h] = [Math.max(2, Math.round(width * ratio)), Math.max(2, Math.round(height * ratio))];
      renderer.setSize(w, h, false);
      post.size(w, h, high && renderer.capabilities.isWebGL2 ? 4 : 0);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }

    const flashes = { power: 0 };
    const wind = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    const spotted = new THREE.Vector3();

    return {
      renderer, camera, scene, paint,
      get place() {
        return world;
      },
      /** The size of the picture on the page. */
      get box() {
        return { width, height };
      },
      /** Where on the page a car is, just over its roof: [x, y]; null when it is out of the picture. */
      where(car) {
        spotted.set(...track.spot(car.s, car.x, car.h + 2.7)).project(camera);
        if (spotted.z > 1 || Math.abs(spotted.x) > 1 || Math.abs(spotted.y) > 1) return null;
        return [(spotted.x * 0.5 + 0.5) * width, (0.5 - spotted.y * 0.5) * height];
      },
      get rigs() {
        return rigs;
      },
      enter(newTrack, cars, liveries) {
        if (newTrack !== track) {
          if (world) {
            scene.remove(world.group);
            world.dispose();
          }
          track = newTrack;
          wear();
          set.uHalf.value = track.half;
          set.uLength.value = track.length;
          world = FS.makePlace({ THREE, L, paint, M, track, theme: paint.theme });
          scene.add(world.group);
        }
        rigs.forEach(undress);
        rigs = cars.map((car, i) => dress(car, liveries[i % liveries.length]));
        sparks.length = 0;
        eye.ready = false;
        eye.shake = flashes.power = 0;
        for (const q of streaks.list) q.s = -1e9;
      },
      haunt,
      ghost,
      frame(dt, race, shot) {
        const { car } = shot;
        time += dt;
        set.uTime.value = time;
        set.uBlur.value = calm ? 0.5 : clamp(car.v / 110, 0.1, 3.2);
        for (const r of rigs) place(r, dt);
        look(dt, race, shot);
        world.step(dt, camera);
        dome.position.copy(camera.position);
        const riding = shot.camera !== 'orbit' && shot.camera !== 'show';
        const rig = rigs[cars(car)];
        if (rig) rig.lean.visible = shot.camera !== 'nose';
        const p = track.at(car.s, here);
        wind.set(...p.f).multiplyScalar(car.v);
        stepSparks(dt, wind);
        const rush = clamp((car.v - 130) / 230);
        stepStreaks(car, riding ? rush * (calm ? 0.25 : 0.75) : 0);
        stepShocks(dt);
        const mist = Math.exp(-(((car.v - 338) / 13) ** 2)) * (car.air ? 0 : 1);
        cone.visible = mist > 0.03 && shot.camera !== 'nose';
        if (cone.visible) {
          cone.matrix = onRoad(car.s - 1.6, car.x, car.h + 0.9);
          cone.matrixWorldNeedsUpdate = true;
          cone.material.uniforms.uPower.value = mist * 0.5;
        }
        ahead.copy(target).project(camera);
        const f = post.finish.uniforms;
        f.uCentre.value.set(clamp(ahead.x * 0.5 + 0.5, 0.2, 0.8), clamp(ahead.y * 0.5 + 0.5, 0.2, 0.85));
        f.uRush.value = calm ? 0 : riding ? rush * 0.28 + (car.boosting ? 0.14 : 0) : 0.06;
        flashes.power = Math.max(0, flashes.power - dt * 2.8);
        f.uFlash.value = calm ? 0 : flashes.power * 0.55;
        post.draw(high);
      },
      hear(name, data, car) {
        const r = rigs[cars(car)];
        if (!r) return;
        const mine = car.id === 0;
        const wall = Math.sign(car.x);
        const theme = paint.theme;
        if (name === 'scrape') spray(r, mine ? 8 : 3, wall, theme.warn);
        else if (name === 'slam') {
          spray(r, mine ? 40 : 14, wall, '#ffd9a0', 40);
          r.flash = 1;
          if (mine) eye.shake = 1.6;
        } else if (name === 'bump') {
          spray(r, 6, 0, '#ffffff');
          if (mine) eye.shake = Math.max(eye.shake, 0.6);
        } else if (name === 'hit') shock(r, theme.warn, 14);
        else if (name === 'struck') {
          spray(r, mine ? 34 : 18, -Math.sign(car.dir), '#fff0c8', 40);
          r.flash = 1;
          if (mine) eye.shake = Math.max(eye.shake, 1.3);
        } else if (name === 'mach' && data) {
          shock(r, '#ffffff', mine ? 70 : 30);
          if (mine) {
            flashes.power = 1;
            eye.shake = Math.max(eye.shake, 1.1);
          }
        } else if (name === 'pad') shock(r, theme.pad, 18);
        else if (name === 'boost' && mine) eye.shake = Math.max(eye.shake, 0.5);
        else if (name === 'land') {
          spray(r, 12, 0, r.livery.glow, 34);
          if (mine) eye.shake = Math.max(eye.shake, clamp(data.hard / 60, 0.3, 1.2));
        } else if (name === 'back') for (const t of r.tails) t.points.length = 0;
      },
      /** Sparks for as long as a car leans on a rail; the game calls it every frame. */
      rub(car) {
        if (car.scraping) spray(rigs[cars(car)], 2, Math.sign(car.x), paint.theme.warn);
      },
      size(w, h, r) {
        [width, height, ratio] = [w, h, r];
        resize();
      },
      quality(name) {
        high = name !== 'low';
        paint.fine(high);
        if (track) wear();
        resize();
      },
      dispose() {
        haunt(null);
        rigs.forEach(undress);
        if (world) {
          scene.remove(world.group);
          world.dispose();
        }
        for (const { body, decals } of garage.values()) {
          body.dispose();
          decals.dispose();
        }
        for (const g of Object.values(shared)) g.dispose();
        scene.traverse((o) => o.geometry && o.geometry.dispose());
        skies.dispose();
        paint.dispose();
        post.dispose();
        renderer.dispose();
      },
    };

    function cars(car) {
      return rigs.findIndex((r) => r.car === car);
    }
  }

  Object.assign(FS, { makeView });
})();
