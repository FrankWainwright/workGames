// Rally from the driver's seat, in the browser: the inside of the car in all five kinds of weather, hands, wheel, needles
// and wipers that show what the car really does, a road that no arm covers, and a camera that changes nothing else.
// Pictures: shots/rally-cockpit-*.png. node dev/tests/t-rally-cockpit.cjs [weather|hands|plain]: one part, or all side by side.
const assert = require('assert');
const { run } = require('./harness.cjs');
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const O = { args: GL, query: '?debug&fancy', viewport: { width: 800, height: 450 } };
const ALL = ['clear', 'evening', 'rain', 'night', 'fog'];

const open = async (page) => {
  await page.evaluate(() => (location.hash = '#/play/rally'));
  await page.waitForSelector('.kit-overlay:not([hidden])', { timeout: 60000 });
  await page.evaluate(() => {
    const r = window.__rally;
    r.loop.stop();
    /** Drive for so many seconds and draw only the last two pictures: one takes about a second without a graphics chip, and the mirror is drawn every other time. */
    window.go = (keys, seconds, seen = true) => {
      const { renderer } = r.view;
      const draw = renderer.render;
      renderer.render = () => {};
      r.pilot = () => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, analog: false, ...keys });
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) {
        if (seen && i >= n - 2) renderer.render = draw;
        r.frame(1 / 60);
      }
      renderer.render = draw;
      r.readouts();
      return [r.car.x, r.car.y, r.car.z, r.car.speed];
    };
    window.begin = (s) => {
      r.start();
      r.loop.stop();
      r.run.count = 0;
      r.car.hold = false;
      window.go({}, 0.1, false);
      r.put(r.stage.at(s));
      r.view.cut = true;
    };
    window.camera = (id) => {
      r.view.camera = id;
      r.view.cut = true;
    };
    /** Average colour of a part of the picture just drawn (shares of its width and height, from the bottom left). */
    window.look = (x0, y0, x1, y1) => {
      const gl = r.view.renderer.getContext();
      const [W, H] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      const [w, h] = [Math.round((x1 - x0) * W), Math.round((y1 - y0) * H)];
      const px = new Uint8Array(4 * w * h);
      gl.readPixels(Math.round(x0 * W), Math.round(y0 * H), w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const rgb = [0, 0, 0];
      let two = 0;
      for (let i = 0; i < px.length; i += 4) {
        for (let c = 0; c < 3; c++) rgb[c] += px[i + c] / (px.length / 4);
        two += ((px[i] + px[i + 1] + px[i + 2]) / 3) ** 2 / (px.length / 4);
      }
      const light = (rgb[0] + rgb[1] + rgb[2]) / 3;
      return { rgb, light, spread: Math.sqrt(Math.max(0, two - light * light)) };
    };
  });
};
const part = process.argv[2];
const only = (name, ...test) => (!part || part === name ? run(...test) : 0);

only('weather', 'rally-cockpit', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => window.begin(300));
  // ---- C comes to it, and it is kept for next time
  for (const camera of ['far', 'bonnet', 'cockpit']) {
    await page.evaluate(() => window.__rally.loop.start());
    await page.keyboard.press('KeyC');
    assert.strictEqual(await page.evaluate(() => (window.__rally.loop.stop(), window.__rally.view.camera)), camera);
  }
  assert.strictEqual(await page.evaluate(() => window.__rally.prefs.camera), 'cockpit');

  const seen = {};
  for (const id of ALL) {
    seen[id] = await page.evaluate((id) => {
      const r = window.__rally;
      r.turn(id);
      window.begin(300);
      window.go({ throttle: 1 }, 2.4);
      const { cabin } = r.view.skin;
      return {
        broken: r.view.skin.broken, on: r.view.skin.inside, shown: cabin.shown, speed: Math.round(r.car.speed * 3.6), gear: r.car.gear,
        road: window.look(0.42, 0.47, 0.56, 0.6), roof: window.look(0.35, 0.9, 0.6, 0.98), dash: window.look(0.42, 0.02, 0.58, 0.25), all: window.look(0, 0, 1, 1), mirror: window.look(0.74, 0.75, 0.88, 0.785),
        readout: getComputedStyle(document.querySelector('.rl-readout')).display, ground: getComputedStyle(document.querySelector('.rl-under')).display,
      };
    }, id);
    await shot(id);
    const q = seen[id];
    const say = JSON.stringify(q);
    assert(!q.broken && q.on, `${id}: ${say}`);
    assert(q.road.light > 24 && q.road.light < 245, `${id}: the road cannot be seen: ${say}`);
    assert(q.roof.light > 10 && q.dash.light > 5, `${id}: the inside is a black hole: ${say}`);
    assert(q.road.light > q.dash.light * 1.3, `${id}: the road should be the brightest thing: ${say}`);
    assert(q.all.spread > 14, `${id}: ${say}`);
    assert(q.mirror.light > 14, `${id}: nothing in the mirror: ${say}`);
    assert(q.shown.speed === q.speed && q.shown.gear === q.gear, `${id}: the display shows another speed or gear: ${say}`);
    // The dials are in the car now, so the figures on the screen go; what the road is made of stays.
    assert(q.readout === 'none' && q.ground !== 'none', say);
  }
  assert(seen.rain.shown.wiped > 0 && seen.clear.shown.wiped === 0, 'the wipers go in the rain only');

  // ---- they stop where they lie, not halfway up the glass
  const wiped = await page.evaluate(() => {
    const r = window.__rally;
    r.turn('rain');
    window.go({}, 0.5, false);
    const during = r.view.skin.cabin.shown.wiped;
    r.turn('clear');
    window.go({}, 0.1, false);
    const after = r.view.skin.cabin.shown.wiped;
    window.go({}, 1.5, false);
    return [during, after, r.view.skin.cabin.shown.wiped];
  });
  assert(wiped[0] > 0 && wiped[1] > 0 && wiped[2] === 0, `wipers: ${wiped}`);
}, O);

only('hands', 'rally-cockpit-hands', async (page, { shot }) => {
  await open(page);
  // ---- the camera may not change how the car drives, and the outside comes back as it was
  const drive = (camera) => page.evaluate((camera) => {
    window.begin(300);
    window.__rally.view.skin.spray.clear(); // the dust and tracks of the last drive would be in this picture
    window.camera(camera);
    window.go({ throttle: 1 }, 2, false);
    return window.go({ throttle: 0.5, steer: 0.4 }, 1);
  }, camera);
  const chase = await drive('chase');
  const outside = await page.evaluate(() => window.__rally.view.frame(0, window.__rally.car) || [window.look(0.3, 0.1, 0.7, 0.6), window.__rally.view.skin.inside]);
  assert.deepStrictEqual(await drive('cockpit'), chase, 'the same drive from the cockpit');
  await drive('chase');
  const again = await page.evaluate(() => window.__rally.view.frame(0, window.__rally.car) || [window.look(0.3, 0.1, 0.7, 0.6), window.__rally.view.skin.inside]);
  assert(!again[1] && again[0].rgb.every((v, i) => Math.abs(v - outside[0].rgb[i]) < 3), `the car from outside, before and after: ${JSON.stringify([outside, again])}`);

  // ---- from lock to lock: hands stay on the rim, sleeves meet, and nothing gets between the eye and the road
  const turns = await page.evaluate(() => {
    const r = window.__rally;
    const { THREE } = window;
    const ART = window.ART2.cabin;
    window.camera('cockpit');
    window.begin(300);
    window.go({}, 0.1, false);
    const { cabin } = r.view.skin;
    const car = Object.create(r.car);
    const [left, right] = [0, 1].map((k) => cabin.group.children.slice(-6).slice(k * 3, k * 3 + 3)); // glove, sleeve, upper arm
    const brake = cabin.group.children[1 + Object.keys(ART.frames).indexOf('pull')]; // the first is what never moves
    const frame = new THREE.Matrix4().fromArray(ART.frames.wheel);
    const back = frame.clone().invert();
    const eye = new THREE.Vector3(-0.42, 1.12, -0.345);
    const out = { off: 0, gap: 0, high: -9, bad: false, steps: 0 };
    const show = (more, dt = 0.03) => {
      Object.defineProperties(car, Object.fromEntries(Object.entries(more).map(([k, value]) => [k, { value, configurable: true }])));
      cabin.frame(dt, car, 'km/h');
      out.steps++;
      for (const [arm, on] of [[left, true], [right, cabin.shown.hand < 0.01]]) {
        const [glove, sleeve, upper] = arm;
        const p = glove.position.clone().applyMatrix4(back);
        if (on) out.off = Math.max(out.off, Math.abs(Math.hypot(p.x, p.z) - ART.rim) + Math.abs(p.y));
        const elbow = new THREE.Vector3(0.27, 0, 0).applyQuaternion(sleeve.quaternion).add(sleeve.position);
        out.gap = Math.max(out.gap, elbow.distanceTo(upper.position));
        // how far up it reaches in the picture, as a slope from the eye: the bonnet starts at about -0.17, the sky at 0
        for (const t of [0, 0.5, 1]) {
          const q = sleeve.position.clone().lerp(elbow, t);
          q.y += 0.045;
          if (q.x > eye.x + 0.1) out.high = Math.max(out.high, (q.y - eye.y) / (q.x - eye.x));
        }
        if (![p.x, elbow.x, upper.position.x, upper.quaternion.w].every(Number.isFinite)) out.bad = true;
      }
    };
    for (let s = -0.6; s <= 0.6; s += 0.02) show({ steer: s });
    show({ steer: 0 });
    const straight = cabin.shown.turn;
    show({ steer: 0.3 });
    out.ratio = (cabin.shown.turn - straight) / 0.3;
    // a gear, and the handbrake
    show({ steer: 0, gearTo: 3 });
    for (let i = 0; i < 5; i++) show({});
    out.lever = [cabin.shown.goal, cabin.shown.hand];
    for (let i = 0; i < 30; i++) show({});
    out.home = cabin.shown.hand;
    for (let i = 0; i < 10; i++) show({ handbrake: 1 });
    out.brake = [cabin.shown.goal, cabin.shown.hand];
    const top = new THREE.Vector3(...ART.tops.pull).applyQuaternion(brake.quaternion).add(brake.position);
    out.held = right[0].position.distanceTo(top);
    // nothing of the outside is left where the driver's head is
    const body = r.view.shell.children.find((o) => o.geometry && o.geometry.drawRange.count < 1e9 && o.geometry.attributes.aK);
    const { position } = body.geometry.attributes;
    out.near = 9;
    for (let i = 0; i < body.geometry.drawRange.count; i++) {
      const v = body.geometry.index.getX(i);
      out.near = Math.min(out.near, Math.hypot(position.getX(v) - eye.x, position.getY(v) - eye.y, position.getZ(v) - eye.z));
    }
    return out;
  });
  const say = JSON.stringify(turns);
  assert(!turns.bad && turns.steps > 90, say);
  assert(turns.off < 0.003, `a hand is off the wheel: ${say}`);
  assert(turns.gap < 0.02, `the sleeves do not meet at the elbow: ${say}`);
  assert(turns.high < -0.02, `an arm covers the road ahead: ${say}`);
  assert(turns.ratio > 5 && turns.ratio < 12, `the steering wheel turns too little or too much: ${say}`);
  assert(turns.lever[0] === 'lever' && turns.lever[1] > 0.9 && turns.home < 0.02, `the hand does not change gear: ${say}`);
  assert(turns.brake[0] === 'pull' && turns.brake[1] > 0.99 && turns.held < 0.02, `the hand is not on the handbrake: ${say}`);
  assert(turns.near > 0.2, `something of the outside is in the driver's face: ${say}`);

  await page.evaluate(() => { window.begin(300); window.go({ throttle: 1 }, 2.3, false); window.go({ throttle: 1, steer: -1 }, 0.45); });
  await shot('right');
  await page.evaluate(() => { window.begin(300); window.go({ throttle: 1 }, 2.6, false); window.go({ handbrake: 1, steer: 1 }, 0.35); });
  await shot('handbrake');
  // ---- mph, and the lighter picture without the live mirror
  const light = await page.evaluate(() => {
    const r = window.__rally;
    r.view.units = 'mph';
    r.view.skin.level = 'light';
    r.view.resize();
    window.go({ throttle: 1 }, 0.5);
    return { shown: r.view.skin.cabin.shown.speed, mph: Math.round(r.car.speed * 2.23694), broken: r.view.skin.broken, light: window.look(0, 0, 1, 1).light };
  });
  await shot('light');
  assert(light.shown === light.mph && !light.broken && light.light > 15, JSON.stringify(light));
}, O);

only('plain', 'rally-cockpit-plain', async (page, { shot }) => {
  await open(page);
  await page.click('.kit-panel >> text=Settings');
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.click('.kit-option:has-text("Picture") .kit-seg__btn:text-is("Plain")');
  await page.waitForFunction(() => window.__rally.picture === 'plain');
  await page.click('.kit-option:has-text("Camera") .kit-seg__btn:text-is("Cockpit")');
  const row = await page.locator('.kit-option:has-text("Camera") .kit-seg__btn').evaluateAll((all) => [all.length, new Set(all.map((b) => Math.round(b.getBoundingClientRect().top))).size]);
  assert.deepStrictEqual(row, [4, 1], 'four cameras, on one line');
  await shot('settings');
  assert(await page.locator('.kit-panel button').filter({ hasText: /^Done$/ }).last().evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight), 'Done is below the edge of a small laptop');
  await page.click('text=Done');
  // ---- boxes for an inside, the figures stay on the screen, and other cameras do not see it
  const plain = await page.evaluate(() => {
    const r = window.__rally;
    window.begin(300);
    window.go({ throttle: 1 }, 2, false);
    window.go({ throttle: 1, steer: 1 }, 0.3);
    const dash = window.look(0.4, 0.25, 0.6, 0.33);
    const out = { camera: r.view.camera, dash: dash.light, sky: window.look(0.45, 0.6, 0.55, 0.7).light, readout: getComputedStyle(document.querySelector('.rl-readout')).display };
    return out;
  });
  await shot('plain');
  assert(plain.camera === 'cockpit' && plain.readout !== 'none', JSON.stringify(plain));
  assert(plain.dash < 90 && plain.sky > 120, `a dark dashboard under a light sky: ${JSON.stringify(plain)}`);
  const chase = await page.evaluate(() => {
    window.camera('chase');
    window.go({}, 0.05);
    const seen = [];
    window.__rally.view.shell.traverse((o) => o.isGroup && !o.visible && seen.push(o.children.length));
    return seen;
  });
  assert.strictEqual(chase.length, 1, `the boxes of the inside are away again: ${chase}`);
}, O);
