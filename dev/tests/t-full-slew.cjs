// Full Slew in the browser: menus, keys, a gamepad, every circuit and car, that no scenery stands in the road, a whole race
// with its results, and what is saved.
// How it drives is tested in t-full-slew-rules.cjs. Pictures: shots/full-slew-*.png
const assert = require('assert');
const { run, sleep } = require('./harness.cjs');
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** So many seconds with these keys held, by the game's own clock, drawing only the last frame. */
const hold = (page, keys, seconds) =>
  page.evaluate(([keys, seconds]) => {
    const f = window.__fullSlew;
    f.loop.stop();
    f.pilot = keys ? () => keys : (car, t) => f.FS.pilot(car, t, { eye: 0.85, nerve: 0.95, thrift: 0.5, lane: 0 });
    const { renderer } = f.view;
    const draw = renderer.render;
    renderer.render = () => {};
    for (let t = 0; t < seconds; t += 1 / 60) f.frame(1 / 60);
    renderer.render = draw;
    f.frame(1 / 60);
    f.pilot = null;
    const { s, v, side, dir, nose, energy, boosting, air } = f.race.cars[0];
    return { s, v, side, dir, nose, energy, boosting, air, mode: f.mode, time: f.race.time };
  }, [keys, seconds]);
/** How many different colours the picture has, on a coarse grid. */
const colours = (page) =>
  page.evaluate(() => {
    const f = window.__fullSlew;
    f.view.frame(0, f.race, { car: f.race.cars[0], camera: f.prefs.camera });
    const gl = f.view.renderer.getContext();
    const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const seen = new Set();
    for (let y = 0; y < 30; y++) for (let x = 0; x < 50; x++) {
      const i = (Math.floor((y / 30) * h) * w + Math.floor((x / 50) * w)) * 4;
      seen.add((px[i] >> 4) * 256 + (px[i + 1] >> 4) * 16 + (px[i + 2] >> 4));
    }
    return seen.size;
  });
/** Corners of the scenery that are where cars drive: over the deck, from just above it to the top of a leap. */
const inTheRoad = (page) =>
  page.evaluate(() => {
    const { view, track } = window.__fullSlew;
    const V = view.camera.position.constructor;
    const M = view.camera.matrixWorld.constructor;
    const cell = 40;
    const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    const near = new Map();
    const every = 2;
    for (let i = 0; i < track.N; i += every) {
      const p = { ...track.at(i * track.step, {}) };
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const k = key(p.x + a * cell, p.y + b * cell, p.z + c * cell);
        if (!near.has(k)) near.set(k, []);
        near.get(k).push({ s: i * track.step, x: p.x, y: p.y, z: p.z, f: [...p.f], r: [...p.r], u: [...p.u] });
      }
    }
    const bad = [];
    let looked = 0;
    const [v, one, all] = [new V(), new M(), new M()];
    view.place.group.updateMatrixWorld(true);
    view.place.group.traverse((o) => {
      if (!o.isMesh || o.userData.open) return;
      const pos = o.geometry.attributes.position;
      for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) {
        all.copy(o.matrixWorld);
        if (o.isInstancedMesh) {
          o.getMatrixAt(n, one);
          all.multiply(one);
        }
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(all);
          looked++;
          for (const p of near.get(key(v.x, v.y, v.z)) || []) {
            const d = [v.x - p.x, v.y - p.y, v.z - p.z];
            const dot = (a) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
            if (Math.abs(dot(p.f)) > track.step * every || Math.abs(dot(p.r)) > track.half - 0.1) continue;
            const h = dot(p.u);
            if (h > 0.4 && h < 15) {
              bad.push(`${o.geometry.attributes.position.count} corners, s ${Math.round(p.s)}, x ${dot(p.r).toFixed(1)}, h ${h.toFixed(1)}`);
              break;
            }
          }
        }
      }
    });
    return { looked, bad: bad.length, first: bad.filter((_, i) => i % Math.ceil(bad.length / 6) === 0) };
  });
const NAMES = { carousel: 'Meridian Bay', nightshift: 'Farside', infall: 'Infall' };
const open = async (page) => {
  await page.evaluate(() => (location.hash = '#/play/full-slew'));
  await page.waitForFunction(() => window.__fullSlew && document.querySelector('.kit-overlay:not([hidden])'), null, { timeout: 40000 });
};
/** How far from the middle of the road any corner of the car gets when it slews right beside a rail, at any angle. */
const throughTheRail = (page) =>
  page.evaluate(() => {
    const { view, race, track } = window.__fullSlew;
    const car = race.cars[0];
    const kept = { ...car };
    const rig = view.rigs[0];
    const render = view.renderer.render;
    view.renderer.render = () => {};
    const p = track.at(car.s, {});
    const points = rig.body.geometry.attributes.position;
    const v = rig.at.clone();
    let widest = 0;
    for (const x of [-13.8, 13.8]) {
      for (let a = -75; a <= 75; a += 15) {
        Object.assign(car, { x, dir: 0, nose: (a * Math.PI) / 180, h: 0, air: false, down: 0, side: Math.sign(a) });
        for (let i = 0; i < 3; i++) view.frame(1 / 60, race, { car, camera: 'chase' });
        rig.group.updateMatrixWorld(true);
        for (let i = 0; i < points.count; i++) {
          v.fromBufferAttribute(points, i).applyMatrix4(rig.body.matrixWorld);
          widest = Math.max(widest, Math.abs((v.x - p.x) * p.r[0] + (v.y - p.y) * p.r[1] + (v.z - p.z) * p.r[2]));
        }
      }
    }
    view.renderer.render = render;
    Object.assign(car, kept);
    return { widest, half: track.half, corners: points.count };
  });
const state = (page) => page.evaluate(() => ({ mode: window.__fullSlew.mode, id: window.__fullSlew.track.id, cars: window.__fullSlew.race.cars.length, prefs: { ...window.__fullSlew.prefs } }));

run('full-slew', async (page, { shot }) => {
  await open(page);
  await sleep(300);
  await shot('menu');
  const fits = async (label) => {
    const box = await page.locator('.kit-panel .btn').filter({ hasText: new RegExp(`^${label}$`) }).boundingBox();
    const size = page.viewportSize();
    assert(box && box.y >= 0 && box.y + box.height <= size.height && box.x + box.width <= size.width, `${label} is off the screen at ${size.width} × ${size.height}`);
  };
  await fits('Race');
  await page.setViewportSize({ width: 1024, height: 600 });
  await sleep(200);
  await fits('Race');
  await shot('menu-small');
  await page.setViewportSize({ width: 1280, height: 720 });

  // ---- real keys, in real time; on Low, because this draws without a graphics chip
  await page.locator('.kit-seg__btn', { hasText: 'Low (slow PCs)' }).click();
  await page.keyboard.press('Enter');
  assert.strictEqual((await state(page)).mode, 'race', 'Enter starts the race');
  await page.waitForFunction(() => window.__fullSlew.race.cars[0].v > 40, null, { timeout: 40000 });
  // Steering alone brings the back out: no other key is down.
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => (window.__fullSlew.race.cars[0].v = 240));
  await page.waitForFunction(() => window.__fullSlew.race.cars[0].side === 1, null, { timeout: 15000 });
  await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => window.__fullSlew.race.cars[0].side === 0, null, { timeout: 15000 });
  await page.keyboard.down('KeyX');
  await page.waitForFunction(() => window.__fullSlew.race.cars[0].boosting, null, { timeout: 15000 });
  await page.keyboard.up('KeyX');
  await page.keyboard.press('KeyC');
  assert.strictEqual((await state(page)).prefs.camera, 'low', 'C changes the camera');
  await page.keyboard.press('Escape');
  assert.strictEqual((await state(page)).mode, 'paused');
  const s0 = await page.evaluate(() => window.__fullSlew.race.cars[0].s);
  await sleep(300);
  assert.strictEqual(await page.evaluate(() => window.__fullSlew.race.cars[0].s), s0, 'the car stands still while paused');
  await shot('paused');
  await page.keyboard.press('Escape');
  assert.strictEqual((await state(page)).mode, 'race');

  // ---- sound on, with every event it knows
  await page.keyboard.press('KeyM');
  assert.strictEqual((await state(page)).prefs.sound, 'on');
  await hold(page, null, 3);
  await page.keyboard.press('KeyM');

  // ---- a gamepad
  await page.evaluate(() => {
    const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }));
    window.__pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons };
    navigator.getGamepads = () => [window.__pad];
    window.__pad.axes[0] = -1;
    const f = window.__fullSlew;
    f.loop.stop();
    const car = f.race.cars[0];
    Object.assign(car, { v: 240, x: 0, dir: 0, nose: 0, side: 0, stun: 0 });
    for (let i = 0; i < 30; i++) {
      Object.assign(car, { v: 240, x: 0, dir: 0 });
      f.frame(1 / 60);
    }
  });
  assert.strictEqual(await page.evaluate(() => window.__fullSlew.race.cars[0].side), -1, 'the stick to the left slews left');
  await page.evaluate(() => {
    window.__pad.axes[0] = 0;
    window.__pad.buttons[9].value = 1;
    window.__fullSlew.frame(1 / 60);
  });
  assert.strictEqual((await state(page)).mode, 'paused', 'Start pauses');
  await page.evaluate(() => (navigator.getGamepads = () => []));

  // ---- every circuit, every camera, both qualities, a different car each time
  await page.locator('.kit-panel .btn', { hasText: 'Leave the race' }).click();
  await page.locator('.kit-seg__btn', { hasText: /^High$/ }).click();
  for (const [id, car] of [['nightshift', 'Castor'], ['infall', 'Lamprey'], ['carousel', 'Halcyon']]) {
    await page.locator('.kit-seg__btn', { hasText: NAMES[id] }).click();
    await page.locator('.kit-seg__btn', { hasText: car }).click();
    await page.setViewportSize({ width: 1024, height: 600 });
    await sleep(100);
    await fits('Race');
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => {
      window.__fullSlew.loop.stop();
      window.__fullSlew.frame(1 / 60);
    });
    await shot(`${id}-menu`);
    assert.strictEqual((await state(page)).prefs.craft, car.toLowerCase());
    const hit = await inTheRoad(page);
    assert(hit.looked > 100000, `only ${hit.looked} corners of scenery on ${id}`);
    assert.strictEqual(hit.bad, 0, `${id}: scenery in the road: ${hit.first.join(' | ')}`);
    assert.strictEqual((await state(page)).id, id, 'the show behind the menu changes with the circuit');
    const out = await throughTheRail(page);
    assert(out.corners > 1000 && out.widest < out.half, `${id}, ${car}: slewing beside a rail it reaches ${out.widest.toFixed(2)} m from the middle, and the rail stands at ${out.half}`);
    await page.locator('.kit-panel .btn', { hasText: /^Race$/ }).click();
    for (const [i, camera] of ['chase', 'low', 'nose'].entries()) {
      await page.evaluate((camera) => (window.__fullSlew.prefs.camera = camera), camera);
      await hold(page, null, i ? 3 : 8);
      const n = await colours(page);
      assert(n > 40, `${id}, ${camera}: only ${n} colours`);
      await shot(`${id}-${camera}`);
    }
    await page.keyboard.press('Escape');
    if (id === 'nightshift') {
      await page.locator('.kit-seg__btn', { hasText: 'Low (slow PCs)' }).click();
      await page.locator('.kit-panel .btn', { hasText: 'Go on' }).click();
      await hold(page, null, 0.5);
      assert((await colours(page)) > 40, 'Low graphics draws nothing');
      await shot('low-graphics');
      await page.keyboard.press('Escape');
      await page.locator('.kit-seg__btn', { hasText: /^High$/ }).click();
    }
    await page.locator('.kit-panel .btn', { hasText: 'Leave the race' }).click();
  }

  // ---- a whole race, the results and what is kept
  await page.evaluate(() => (window.__fullSlew.prefs.camera = 'chase'));
  await page.locator('.kit-panel .btn', { hasText: /^Race$/ }).click();
  await page.evaluate(() => {
    window.__fullSlew.loop.stop();
    window.__fullSlew.skip(200);
  });
  assert.strictEqual((await state(page)).mode, 'done', 'three laps end the race');
  await hold(page, null, 3);
  await page.waitForSelector('.fs-table');
  assert(!(await page.locator('.fs-map').isVisible()) && !(await page.locator('.kit-hud').isVisible()), 'the readouts lie under the results');
  await sleep(300);
  assert.strictEqual(await page.locator('.fs-table tr').count(), 8);
  assert.strictEqual(await page.locator('.fs-table .is-you').count(), 1);
  const times = await page.locator('.fs-table td:last-child').allInnerTexts();
  assert(/^\d:\d\d\.\d$/.test(times[0]) && times.slice(1).every((t) => /^\+\d+\.\d s$/.test(t)), `times: ${times}`);
  const gaps = times.slice(1).map((t) => parseFloat(t.slice(1)));
  assert.deepStrictEqual(gaps, [...gaps].sort((a, b) => a - b), 'the table is not in order');
  await shot('results');
  const kept = await page.evaluate(() => ['lap', 'race'].map((k) => +localStorage.getItem(`workgames:game:full-slew:${k}:carousel`)));
  assert(kept[0] > 25 && kept[0] < 45 && kept[1] > kept[0] * 2.8, `kept: ${kept}`);

  // ---- alone against the clock
  await page.locator('.kit-panel .btn', { hasText: 'Change race' }).click();
  await page.locator('.kit-seg__btn', { hasText: 'None' }).click();
  await page.locator('.kit-panel .btn', { hasText: /^Race$/ }).click();
  assert.strictEqual((await state(page)).cars, 1);
  await hold(page, null, 5);
  await page.keyboard.press('KeyR');
  assert(await page.evaluate(() => window.__fullSlew.race.time < 0), 'R starts again');

  // ---- leaving, coming back, and the choices are still there
  await page.evaluate(() => (location.hash = '#/'));
  await page.waitForSelector('.hero');
  assert.strictEqual(await page.evaluate(() => typeof window.__fullSlew), 'undefined', 'something is left behind');
  await open(page);
  assert.strictEqual((await state(page)).prefs.rivals, 'none', 'choices are remembered');
  assert.strictEqual((await state(page)).prefs.craft, 'halcyon', 'the car is remembered');
}, { viewport: { width: 1280, height: 720 }, args: GL, query: '?debug' });
