// Rally: the inside of the car in the real picture, for the camera in the driver's head (view.camera = 'cockpit').
//
//   const cabin = Rally.makeCabin(THREE, { make, U, shape, caster, keep, scene, renderer });
//   cabin.group             goes into the shell; it is only seen while cabin.on
//   cabin.on = true;
//   cabin.frame(dt, car, units);          wheel, hands, levers, needles, wipers. It reads the car and changes nothing
//   cabin.mirror(car, shell, now);        what is behind, for the mirrors. Call it before the scene is drawn
//   cabin.pane              the material of the windows from in here
//
// The shapes come from dev/art/rally/cabin.py (art-cabin.js), what is painted on them from dials.js, and what they are
// made of from CABIN_F in shaders.js. Everything here is in the axes of the car: x forwards, y up, z to the right.
(() => {
  const Rally = (globalThis.Rally = globalThis.Rally || {});
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const RATIO = 7.85; // turns of the steering wheel for one of the front wheels: 270 degrees to full lock
  const HOLD = 0.95; // radians the hands go with the wheel; past that it slips through them, and no arm crosses the road
  const [LOWER, UPPER] = [0.27, 0.3]; // the sleeves, as cabin.py made them
  const SWEEP = [0.05, 1.62]; // radians the wipers go, from lying down
  const WIPE = 1.25; // seconds there and back

  function makeCabin(THREE, { make, U, shape, caster, keep, scene, renderer }) {
    const ART = window.ART2.cabin;
    const G = Rally.GLSL;
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

    // ---------------------------------------------------------------- the painted sheet, and what the needles show
    const paper = document.createElement('canvas');
    paper.width = paper.height = 1024;
    const sheet = keep(new THREE.CanvasTexture(paper));
    Object.assign(sheet, { flipY: false, anisotropy: 8, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    let unit = '';
    const behind = keep(new THREE.WebGLRenderTarget(512, 128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
    const own = {
      uSheet: { value: sheet }, uMirror: { value: behind.texture }, uDial: { value: new THREE.Vector4() }, uNum: { value: new THREE.Vector4(-1, -1, -1, 0) },
      uTell: { value: new THREE.Vector4() }, uTrip: { value: 0 }, uRevs: { value: 0 }, uSuit: { value: V(0.02, 0.035, 0.095) }, uTrim: { value: V(0.42, 0.03, 0.02) },
    };
    const stuff = make(G.CABIN_V, G.CABIN_F, { uniforms: own, side: THREE.DoubleSide });

    // ---------------------------------------------------------------- the parts
    const group = new THREE.Group();
    group.position.y = -Rally.SPEC.cg;
    group.visible = false;
    function mirrored(g) {
      const m = keep(g.clone());
      for (const name of ['position', 'normal']) {
        const a = m.attributes[name];
        for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
      }
      const i = m.index.array;
      for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
      return m;
    }
    /** The windows, as they look from in here. */
    const pane = make(G.CAR_V, G.PANE_F, {
      uniforms: { uLow: { value: V(...ART.glass.low) }, uSlope: { value: V(...ART.glass.up) }, uPivots: { value: new THREE.Vector4(...ART.glass.pivots.flat()) } },
      transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, depthWrite: false,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, // what is on the glass stays sharp, what is behind it streams past
    });
    function part(geometry) {
      const o = new THREE.Group();
      const mesh = new THREE.Mesh(geometry, stuff);
      mesh.frustumCulled = false;
      o.add(mesh, caster(mesh));
      group.add(o);
      return o;
    }
    const shapes = Object.fromEntries(['cabin', 'wheel', 'lever', 'pull', 'wiper1', 'wiper2', 'glove', 'sleeve', 'arm'].map((id) => [id, shape(ART[id])]));
    part(shapes.cabin);
    const home = {}; // where each moving part stands, and how
    const moving = {};
    for (const id of Object.keys(ART.frames)) {
      moving[id] = part(shapes[id]);
      const m = new THREE.Matrix4().fromArray(ART.frames[id]);
      home[id] = { p: V(), q: new THREE.Quaternion() };
      m.decompose(home[id].p, home[id].q, V());
      moving[id].position.copy(home[id].p);
      moving[id].quaternion.copy(home[id].q);
    }
    const left = mirrored(shapes.glove);
    // side: 1 is the right hand. from: the shoulder. pole: where the elbow points
    const arms = [-1, 1].map((side) => ({
      side, from: V(-0.5, 0.88, -0.345 + side * 0.2), pole: V(-0.1, -1, side * 0.75).normalize(),
      glove: part(side < 0 ? left : shapes.glove), sleeve: part(shapes.sleeve), upper: part(shapes.arm),
    }));

    // ---------------------------------------------------------------- hands
    const Y = V(0, 1, 0);
    const X = V(1, 0, 0);
    const Z = V(0, 0, 1);
    const spin = new THREE.Quaternion();
    const q = new THREE.Quaternion();
    const grip = new THREE.Quaternion();
    const basis = new THREE.Matrix4();
    const [p, wrist, elbow, shoulder, to, bend, bar, across, away] = Array.from({ length: 9 }, () => V());
    /** The sleeves, from the shoulder to the wrist, with the elbow where two such lengths meet. */
    function reach(arm) {
      const { side, glove, sleeve, upper } = arm;
      wrist.set(side * 0.0385, 0.086, 0.012).applyQuaternion(glove.quaternion).add(glove.position);
      shoulder.copy(arm.from);
      to.copy(wrist).sub(shoulder);
      let far = to.length();
      to.multiplyScalar(1 / far);
      const most = LOWER + UPPER - 0.012;
      if (far > most) {
        shoulder.addScaledVector(to, far - most); // the shoulder comes along
        far = most;
      }
      const along = (UPPER * UPPER - LOWER * LOWER + far * far) / (2 * far);
      const out = Math.sqrt(Math.max(0, UPPER * UPPER - along * along));
      bend.copy(arm.pole).addScaledVector(to, -arm.pole.dot(to)).normalize();
      elbow.copy(shoulder).addScaledVector(to, along).addScaledVector(bend, out);
      sleeve.position.copy(wrist);
      sleeve.quaternion.setFromUnitVectors(X, p.copy(elbow).sub(wrist).normalize());
      upper.position.copy(elbow);
      upper.quaternion.setFromUnitVectors(X, p.copy(shoulder).sub(elbow).normalize());
    }

    // ---------------------------------------------------------------- the mirrors: a small picture of what is behind
    const back = new THREE.PerspectiveCamera(9.5, 4, 0.3, 260);
    let turns = 0;

    // ---------------------------------------------------------------- every frame
    let gear = 1;
    let shift = 0; // seconds the hand is still away
    let way = 1; // up or down through the gears
    let hand = 0; // 0 on the wheel, 1 on a lever
    let goal = 'lever';
    let lean = 0;
    let tug = 0;
    let trip = 0;
    let oil = 0.3;
    let wiped = 0; // 0 to 1 through a stroke
    let blink = 0;
    let shown = null;
    const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
    function frame(dt, car, units) {
      if (units !== unit) {
        unit = units;
        Rally.dials(paper.getContext('2d'), unit);
        sheet.needsUpdate = true;
      }
      // the wheel, and hands that go with it as far as arms can
      const turn = car.steer * RATIO;
      const { wheel, lever, pull } = moving;
      wheel.quaternion.copy(home.wheel.q).multiply(spin.setFromAxisAngle(Y, turn));
      const round = turn / (1 + (turn / HOLD) ** 4) ** 0.25;
      spin.setFromAxisAngle(Y, round);
      for (const { side, glove } of arms) {
        glove.quaternion.copy(home.wheel.q).multiply(spin);
        glove.position.set(side * ART.rim, 0, 0).applyQuaternion(glove.quaternion).add(home.wheel.p);
        glove.quaternion.multiply(q.setFromAxisAngle(X, 0.62 * Math.max(0, Math.sin(side * round)))); // the wrist hangs down from the hand that is up
      }
      // the right hand leaves it for a gear or for the handbrake
      if (car.gearTo !== gear) {
        way = car.gearTo > gear ? 1 : -1;
        gear = car.gearTo;
        shift = 0.34;
      }
      shift = Math.max(0, shift - dt);
      const held = car.handbrake > 0.1 && !car.hold;
      const wants = held ? 'pull' : shift > 0 ? 'lever' : null;
      if (wants) goal = wants;
      hand += ((wants ? 1 : 0) - hand) * ease(wants ? 26 : 13, dt);
      lean += ((shift > 0.1 && shift < 0.27 ? -way * 0.15 : 0) - lean) * ease(45, dt);
      tug += (car.handbrake - tug) * ease(28, dt);
      lever.quaternion.copy(home.lever.q).multiply(q.setFromAxisAngle(Z, -lean));
      pull.quaternion.copy(home.pull.q).multiply(q.setFromAxisAngle(Z, tug * 0.3));
      if (hand > 0.004) {
        const { glove } = arms[1];
        const on = moving[goal];
        p.fromArray(ART.tops[goal]).applyQuaternion(on.quaternion).add(home[goal].p);
        // round the lever: z down along it, the arm coming from behind
        bar.set(...ART.tops[goal]).applyQuaternion(on.quaternion).normalize().negate();
        away.set(-0.82, 0.3, 0.42);
        away.addScaledVector(bar, -away.dot(bar)).normalize();
        across.crossVectors(away, bar);
        basis.makeBasis(across, away, bar);
        grip.setFromRotationMatrix(basis);
        const k = hand * hand * (3 - 2 * hand);
        glove.quaternion.slerp(grip, k);
        glove.position.lerp(p, k);
        glove.position.x -= 0.1 * Math.sin(Math.PI * k); // back off the rim and round, not through it
        glove.position.y += 0.02 * Math.sin(Math.PI * k);
      }
      for (const arm of arms) reach(arm);

      // needles and figures
      const { rpm } = car;
      const { value: dial } = own.uDial;
      const k = dt > 0 ? ease(30, dt) : 1;
      dial.x += (clamp(rpm / 1000 / Rally.DIAL.revs) - dial.x) * k;
      dial.y += (clamp(car.boost * 0.74 + 0.02) - dial.y) * (dt > 0 ? ease(14, dt) : 1);
      oil += (0.5 + 0.12 * clamp((rpm - 2500) / 4500) - oil) * ease(0.03, dt);
      dial.z = oil;
      blink = (blink + dt * 11) % 1;
      const over = rpm > Rally.SPEC.limit - 320;
      own.uRevs.value = over ? (blink < 0.5 ? 9 : 0) : clamp((rpm - 4300) / (Rally.SPEC.limit - 320 - 4300)) * 8;
      own.uTell.value.set(car.handbrake > 0.1 || car.hold ? 1 : 0, U.uLamps.value > 0 ? 1 : 0, rpm < 1500 ? 1 : 0, car.wheels.some((w) => w.down && w.rhoX > 1.6) ? 1 : 0);
      const speed = Math.round(car.speed * (unit === 'mph' ? 2.23694 : 3.6));
      own.uNum.value.set(car.gear < 0 ? 11 : car.gear === 0 ? 10 : car.gear, speed > 99 ? Math.floor(speed / 100) : -1, speed > 9 ? Math.floor(speed / 10) % 10 : -1, speed % 10);
      trip = (trip + (car.speed * dt) / 1000) % 100;
      own.uTrip.value = trip;

      // the wipers finish the stroke they are in when the rain stops
      const rain = U.uRain.value > 0;
      if (rain || wiped > 0) wiped += dt / WIPE;
      if (wiped >= 1) wiped = rain ? wiped % 1 : 0;
      U.uWipe.value.set(wiped, SWEEP[0], SWEEP[1], WIPE);
      const angle = SWEEP[0] + (SWEEP[1] - SWEEP[0]) * (0.5 - 0.5 * Math.cos(wiped * 2 * Math.PI));
      for (const id of ['wiper1', 'wiper2']) moving[id].quaternion.copy(home[id].q).multiply(q.setFromAxisAngle(Y, angle));
      shown = { turn, hand, goal, wiped, speed, gear: own.uNum.value.x };
    }

    function mirror(car, shell, now) {
      // Every other picture is enough: what is behind only gets smaller.
      if (turns++ % 2 && !now) return;
      p.set(-1.75, 0.72, 0).applyQuaternion(shell.quaternion).add(shell.position);
      back.position.copy(p);
      back.up.set(...car.u);
      to.set(...car.f).multiplyScalar(-10).addScaledVector(back.up, 0.1).add(p);
      back.lookAt(to);
      back.updateMatrixWorld();
      shell.visible = false;
      own.uMirror.value = null; // it cannot be read while it is being drawn
      renderer.setRenderTarget(behind);
      renderer.clear();
      renderer.render(scene, back);
      shell.visible = true;
      own.uMirror.value = behind.texture;
    }

    return {
      group, frame, mirror, pane,
      picture: behind.texture,
      /** What the hands and the dials show just now, for tests. */
      get shown() {
        return shown;
      },
      get on() {
        return group.visible;
      },
      set on(v) {
        group.visible = v;
      },
      /** The colour on the gloves and down the sleeves. */
      trim(r, g, b) {
        own.uTrim.value.set(r, g, b).multiplyScalar(0.85);
      },
    };
  }

  Object.assign(Rally, { makeCabin });
})();
