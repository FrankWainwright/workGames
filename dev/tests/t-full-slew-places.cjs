// Full Slew's places and cars in the browser: every circuit both ways round, that no scenery stands in the road, that no car
// goes through the rail, and that every camera and both qualities draw something.
//   node dev/tests/t-full-slew-places.cjs [circuit …]     all eight take about a minute; names run only those
// Pictures: shots/full-slew-places-*.png
const assert = require('assert');
const { run, sleep } = require('./harness.cjs');
const { FS } = require('./full-slew-driver.cjs');
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = Object.keys(FS.CIRCUITS);
const wanted = process.argv.slice(2).filter((id) => ALL.includes(id));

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
/** Goes there with a car, and waits until it is built. */
const go = async (page, circuit, back, craft, coat = 0) => {
  await page.evaluate(([circuit, back, craft, coat]) => {
    const f = window.__fullSlew;
    f.loop.start();
    Object.assign(f.prefs, { circuit, back, craft, coat, rivals: 'normal' });
    f.begin('race');
  }, [circuit, back, craft, coat]);
  await page.waitForFunction((key) => window.__fullSlew.mode === 'drive' && window.__fullSlew.track.key === key, circuit + (back ? ':back' : ''), { timeout: 40000 });
  await page.evaluate(() => window.__fullSlew.loop.stop());
};

run('full-slew-places', async (page, { shot }) => {
  await page.evaluate(() => (location.hash = '#/play/full-slew'));
  await page.waitForFunction(() => window.__fullSlew && window.__fullSlew.race && window.__fullSlew.mode === 'menu', null, { timeout: 40000 });
  const cars = Object.keys(FS.CARS);
  for (const id of wanted.length ? wanted : ALL) {
    // Every circuit gets a car of its own, one way round in one paint and the other way in the other.
    const craft = cars[ALL.indexOf(id)];
    for (const back of [true, false]) {
      const label = `${id}${back ? ', backwards' : ''}`;
      await go(page, id, back, craft, +back);
      const hit = await inTheRoad(page);
      assert(hit.looked > 60000, `only ${hit.looked} corners of scenery on ${label}`);
      assert.strictEqual(hit.bad, 0, `${label}: scenery in the road: ${hit.first.join(' | ')}`);
      if (back) continue;
      const out = await throughTheRail(page);
      assert(out.corners > 1000 && out.widest < out.half, `${craft}: slewing beside a rail it reaches ${out.widest.toFixed(2)} m from the middle, and the rail stands at ${out.half}`);
      for (const [i, camera] of ['chase', 'low', 'nose'].entries()) {
        await page.evaluate((camera) => (window.__fullSlew.prefs.camera = camera), camera);
        await hold(page, null, i ? 3 : 8);
        const n = await colours(page);
        assert(n > 40, `${label}, ${camera}: only ${n} colours`);
        await shot(`${id}-${camera}`);
      }
      await page.evaluate(() => window.__fullSlew.view.quality('low'));
      await hold(page, null, 0.2);
      assert((await colours(page)) > 40, `${label}: Low graphics draws nothing`);
      if (id === 'nightshift') await shot('low-graphics');
      await page.evaluate(() => window.__fullSlew.view.quality('high'));
    }
    console.log(`  ${id}: clear both ways, ${craft} stays inside the rails`);
  }
}, { viewport: { width: 1280, height: 720 }, args: GL, query: '?debug' });
