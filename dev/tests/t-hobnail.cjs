// Hobnail in the browser, opened from disk: the title, walking, the line gun, riding a giant that walks, flying, the map, the
// truck, a job for the Sleeper with the wagon and its crane, the towns with everybody in them, the machine yard, what is saved, and leaving. How everything moves is tested in t-hobnail-rules.cjs.
//   node dev/tests/t-hobnail.cjs              everything, three pages at a time
//   node dev/tests/t-hobnail.cjs foot         one part: foot, truck, back, camper, evening, cargo, landing, towns, work, yard, train, sky, graphics, small
// Pictures: shots/hobnail-*.png
const assert = require('assert');
const { run, sleep } = require('./harness.cjs');

const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const KEY = 'workgames:game:hobnail:';
const asked = process.argv.slice(2);
const wanted = (name) => !asked.length || asked.includes(name);

const open = async (page) => {
  await page.evaluate(() => {
    Element.prototype.requestPointerLock = undefined; // a headless page cannot hold the mouse; the game then takes dragging
    location.hash = '#/play/hobnail';
  });
  await page.waitForFunction(() => window.__hobnail && window.__hobnail.mode === 'title', null, { timeout: 60000 });
  await page.evaluate(() => window.__hobnail.loop.stop()); // too slow without a graphics chip; the test moves the clock itself
};
/** So many seconds of the game's own time with these keys held; only the last two frames are drawn. */
const go = async (page, seconds, ...keys) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.evaluate((n) => { for (let i = 0; i < n; i++) window.__hobnail.frame(1 / 30, performance.now(), i > n - 3); }, Math.round(seconds * 30));
  for (const k of keys) await page.keyboard.up(k);
};
const state = (page) =>
  page.evaluate(() => {
    const g = window.__hobnail;
    const on = g.dw.on && g.dw.on.who;
    const { yaw, pitch } = g.view;
    return { mode: g.mode, screen: g.screen, paused: g.paused, foot: g.dw.mode, p: [...g.dw.p], high: g.dw.high, on: on ? on.id : null, eye: g.eye.toArray(), yaw, pitch, truck: { x: g.truck.a.x, z: g.truck.a.z, speed: g.truck.speed } };
  });
const button = (page, text) => page.locator('.kit-overlay:not([hidden]) button').filter({ hasText: text }).first().click();
const row = (page, name, what) => page.locator('.hb-row').filter({ hasText: name }).first().locator('button').filter({ hasText: what }).click();
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
/** Up to the door of the cab, on the outside, and in at the wheel. */
const climbIn = async (page) => {
  await page.evaluate(() => { const X = window.__hobnail; const a = X.truck.a; const p = X.truck.door(); X.dw.put(p[0], p[2], p[1]); X.frame(1 / 30, performance.now(), false); X.aim(...a.world([1.5, 2.45, 2])); });
  await go(page, 0.2);
  assert.strictEqual(await page.locator('.hb-look span').textContent(), 'Climb in at the wheel');
  await page.keyboard.press('KeyE');
};
/** How many colours the middle of the picture has: a black or an empty one has a handful. */
const colours = async (page) => {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [64, 40];
    const x = c.getContext('2d');
    x.drawImage(img, img.width * 0.1, img.height * 0.15, img.width * 0.8, img.height * 0.7, 0, 0, 64, 40);
    const d = x.getImageData(0, 0, 64, 40).data;
    const set = new Set();
    for (let i = 0; i < d.length; i += 4) set.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
    return set.size;
  }, png);
};

/** For the jobs: parkAt in the page puts the whole train in a line with its crane beside a place, and what the test reads. */
async function hauler(page) {
  await page.evaluate(() => {
    const { sin, cos } = Math;
    window.parkAt = (x, z, yaw, side) => {
      const X = window.__hobnail; // another one after the game was left
      const H = X.H;
      const t = X.truck.a;
      const h = X.haul;
      const f = [sin(yaw), cos(yaw)];
      Object.assign(h.a, { yaw, x: x + f[1] * side - f[0] * 3.5, z: z - f[0] * side - f[1] * 3.5 });
      t.yaw = yaw;
      t.rig.set('hitch', 0).set('trailer', 0);
      t.x = h.a.x + f[0] * 14.54;
      t.z = h.a.z + f[1] * 14.54;
      t.y = H.Land.foot(t.x, t.z, 0.85);
      t.sit(1); t.place(); t.rig.pose();
      h.bounce = null;
      H.lieDray(h, 0, t);
      h.a.rig.pose(); h.settle();
      X.truck.stop(); X.truck.start();
    };
  });
  const busy = () => page.evaluate(() => window.__hobnail.haul.busy);
  return {
    hud: async () => ({ goal: await page.locator('.hb-goal').textContent(), acts: await page.locator('.hb-acts').textContent() }),
    bed: () => page.evaluate(() => window.__hobnail.haul.bed.map((q) => q.is)),
    work: async (most = 120) => { for (let s = 0; s < most && (await busy()); s += 4) await go(page, 4); assert(!(await busy()), 'the crane folds up'); },
  };
}

/** For the inside of the truck: put him somewhere, let him look at a thing, and use it. */
function indoors(page, shot) {
  /** He stands there and looks at the thing: what is written under the cross? */
  const see = async (id, x, z) => {
    await page.evaluate(([id, x, z]) => { const { home, dw, truck, aim, frame } = window.__hobnail; if (x !== undefined) home.put(dw, x, z, 0); frame(1 / 30, performance.now(), false); aim(...truck.a.world(home.spots.find((s) => s.id === id).at)); }, [id, x, z]);
    await go(page, 0.15);
    return page.evaluate(() => { const e = document.querySelector('.hb-look'); return e.hidden ? '' : e.lastChild.textContent; });
  };
  const use = async (id, x, z) => { const t = await see(id, x, z); await page.keyboard.press('KeyE'); await go(page, 0.3); return t; };
  const home = (f) => page.evaluate((f) => { const { home, dw } = window.__hobnail; return new Function('h', 'w', `return ${f}`)(home, dw); }, f);
  const looks = async (name, x, z, yaw, pitch) => {
    await page.evaluate(([x, z, y, p]) => { const X = window.__hobnail; X.home.put(X.dw, x, z, 0); X.set({ yaw: X.truck.a.yaw + y, pitch: p }); }, [x, z, yaw, pitch]);
    await go(page, 0.2);
    assert((await colours(page)) > 60, `${name}: there is a room in the picture`);
    await shot(`camper-${name}`);
  };
  return { see, use, home, looks };
}

const PARTS = {
  async foot(page, shot) {
    await open(page);
    await go(page, 0.3);
    await shot('title');
    assert.deepStrictEqual(await page.locator('.kit-overlay:not([hidden]) .kit-buttons button, .kit-overlay:not([hidden]) .btn--primary').first().textContent(), 'Start as the dwarf');
    await button(page, 'Start as the dwarf');
    await go(page, 1);
    const a = await state(page);
    assert.strictEqual(a.mode, 'walk');
    assert(!a.paused && a.foot === 'walk', 'he stands on the ground');
    const first = await page.evaluate(() => { const g = window.__hobnail; const c = g.life.find('cloudwader'); const p = g.dw.p; return { giant: Math.hypot(c.x - p[0], c.z - p[2]), way: Math.atan2(c.x - p[0], c.z - p[2]) - g.view.yaw, truck: Math.hypot(g.truck.a.x - p[0], g.truck.a.z - p[2]) }; });
    assert(first.giant < 1100 && Math.abs(Math.sin(first.way)) < 0.2 && Math.cos(first.way) > 0, `the first thing he sees is a giant: ${JSON.stringify(first)}`);
    assert(first.truck < 15, 'and his truck');
    await shot('home');
    assert((await colours(page)) > 25, 'there is a picture');
    // walking, looking, jumping
    await go(page, 3, 'KeyA');
    const b = await state(page);
    assert(far(a.p, b.p) > 8, `he walked ${far(a.p, b.p).toFixed(1)} m in 3 s`);
    await go(page, 0.6, 'ArrowRight');
    assert(Math.abs((await state(page)).yaw - b.yaw) > 0.4, 'the arrows look about');
    await go(page, 1.2, 'Space');
    assert((await state(page)).high > 2, 'he jumps and burns');
    await go(page, 4);
    // under a giant, and on it
    await page.keyboard.press('KeyM');
    assert.strictEqual((await state(page)).screen, 'machines');
    await sleep(200);
    await shot('map');
    await row(page, 'Cloudwader', 'Stand near');
    await go(page, 4);
    assert.strictEqual((await state(page)).foot, 'walk');
    await shot('under');
    assert((await colours(page)) > 20, 'there is a picture under a giant');
    await page.keyboard.press('KeyM');
    await row(page, 'Cloudwader', 'Get on');
    await go(page, 1);
    const c = await state(page);
    assert.strictEqual(c.on, 'cloudwader');
    assert(c.high > 700, `${c.high.toFixed(0)} m up`);
    await go(page, 5);
    const d = await state(page);
    assert.strictEqual(d.on, 'cloudwader', 'he is still on it');
    assert(far(c.p, d.p) > 10, 'and it has taken him along');
    await shot('aboard');
    // F: into the air, and back to the ground where he looks
    await page.keyboard.press('KeyF');
    await go(page, 0.5);
    assert.strictEqual((await state(page)).mode, 'fly');
    const e = await state(page);
    await go(page, 2, 'KeyW', 'ShiftLeft');
    const f = await state(page);
    assert(far(e.eye, f.eye) > 200, `he flew ${far(e.eye, f.eye).toFixed(0)} m in 2 s`);
    await page.evaluate(() => window.__hobnail.set({ pitch: -0.9 }));
    await page.keyboard.press('KeyF');
    await go(page, 3);
    const g = await state(page);
    assert.strictEqual(g.mode, 'walk', 'F puts him on the ground');
    assert.strictEqual(g.foot, 'walk');
    // the line gun
    await page.evaluate(() => { const X = window.__hobnail; const m = X.life.find('basker'); X.GO.under(m); });
    await go(page, 1);
    await page.evaluate(() => { const X = window.__hobnail; const m = X.life.find('basker'); X.aim(m.x, m.y + 70, m.z); });
    const h = await state(page);
    await go(page, 2.5, 'KeyR');
    const i = await state(page);
    assert(i.p[1] > h.p[1] + 8 && ['line', 'hang', 'walk'].includes(i.foot), `the line pulls him up (${(i.p[1] - h.p[1]).toFixed(1)} m, ${i.foot})`);
    await shot('line');
    // Esc
    await page.keyboard.press('Escape');
    assert.strictEqual((await state(page)).screen, 'pause');
    const j = await state(page);
    await go(page, 1, 'KeyW');
    assert.deepStrictEqual((await state(page)).p, j.p, 'nothing moves while it is paused');
    await button(page, 'Go on');
    await page.keyboard.press('Escape');
    await button(page, 'Leave');
    await page.waitForFunction(() => /^#?\/?$/.test(location.hash));
  },

  async truck(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    await go(page, 0.5);
    const look = (yaw, pitch) => page.evaluate(([y, p]) => { const X = window.__hobnail; X.set({ yaw: X.truck.a.yaw + y, pitch: p }); }, [yaw, pitch]);
    const label = async () => { await go(page, 0.2); return page.evaluate(() => { const e = document.querySelector('.hb-look'); return e.hidden ? '' : e.lastChild.textContent; }); };
    const room = () => page.evaluate(() => { const { dw } = window.__hobnail; return dw.room ? [...dw.q] : null; });
    // in on foot: up the steps, through the open door, forward between the seats, and E on the one with the wheel
    await page.evaluate(() => { const X = window.__hobnail; const p = X.truck.a.world([-6, 0, 0.42]); X.dw.put(p[0], p[2]); });
    await go(page, 0.5);
    await page.keyboard.press('KeyE');
    await go(page, 0.2);
    assert.strictEqual((await state(page)).mode, 'walk', 'E beside the truck does nothing by itself');
    await look(Math.PI / 2, 0.05);
    await go(page, 3.2, 'KeyW');
    assert((await room()) && (await room())[1] > 1.7, `he walked in: ${await room()}`);
    await page.evaluate(() => { const { home, dw } = window.__hobnail; home.put(dw, 0.05, 0.4, 0); });
    await look(0, 0);
    await go(page, 1.5, 'KeyW');
    assert((await room())[2] > 1.7, `and forward between the seats: ${await room()}`);
    await look(1.2, -0.4);
    assert.strictEqual(await label(), 'Take the wheel');
    await page.keyboard.press('KeyE');
    await go(page, 2);
    const a = await state(page);
    assert.strictEqual(a.mode, 'drive', 'E on the seat takes the wheel');
    await go(page, 5, 'KeyW');
    await go(page, 1.5, 'KeyW', 'KeyD');
    const b = await state(page);
    assert(Math.hypot(b.truck.x - a.truck.x, b.truck.z - a.truck.z) > 25, 'it drives');
    assert(b.truck.speed > 6);
    const bend = await page.evaluate(() => ['hitch', 'trailer'].map((j) => window.__hobnail.truck.a.rig.get(j)));
    assert(bend.every((v) => Math.abs(v) > 0.5), `both pivots bend: ${bend.map((v) => v.toFixed(1)).join(' and ')}`);
    await shot('truck');
    await go(page, 4, 'Space');
    await page.keyboard.press('KeyE');
    await go(page, 1);
    assert.strictEqual((await state(page)).mode, 'walk');
    assert(await room(), 'up from the seat he stands in the truck');
    // out again: the door has shut by itself, so it has to be opened
    await page.evaluate(() => { const { home, dw } = window.__hobnail; home.put(dw, -0.4, 0.42, -Math.PI / 2); });
    await look(-Math.PI / 2, 0);
    assert.strictEqual(await label(), 'Open the door');
    await go(page, 1, 'KeyW');
    assert(await room(), 'a shut door is shut');
    await page.keyboard.press('KeyE');
    await go(page, 1.3);
    await go(page, 1.8, 'KeyW');
    const c = await state(page);
    assert(!(await room()) && c.foot === 'walk', 'he is outside again');
    assert(Math.hypot(c.p[0] - c.truck.x, c.p[2] - c.truck.z) < 7, 'next to it');
    await page.keyboard.press('KeyF');
    await page.keyboard.press('KeyE');
    await go(page, 0.2);
    assert.strictEqual((await state(page)).mode, 'fly', 'E does nothing in the air');
    // the forest tram, at dusk
    await page.keyboard.press('KeyM');
    await row(page, 'Ropewalk', 'Get on');
    await page.keyboard.press('KeyN');
    await go(page, 9);
    assert.strictEqual((await state(page)).on, 'ropewalk');
    await shot('tram');
    assert((await colours(page)) > 20, 'there is a picture on the tram');
  },

  // going back with the wagon: the view out of the back, the line on the ground, the tail going where he says on both sides of the picture, and by
  // hand, where it folds up, says so and is pulled straight again. The seat also carries his eyes round with the cab
  async back(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    await go(page, 0.3);
    await climbIn(page);
    await go(page, 0.5);
    const how = () => page.evaluate(() => {
      const X = window.__hobnail; const w = X.haul.a; const T = X.truck; const rows = [...document.querySelectorAll('.hb-acts p')].map((e) => e.textContent);
      let line = null; X.look.scene.traverse((o) => { if (o.material && o.material.uniforms && o.material.uniforms.uShow) line = o; });
      const wheels = w.world([0, 0, -1.4]); const f = [Math.sin(X.view.yaw), Math.cos(X.view.yaw)];
      return { yaw: X.view.yaw, cab: T.a.yaw, tail: w.yaw, bent: T.bent, back: T.back, speed: T.speed, steer: T.steer, rows, hint: document.querySelector('.hb-hint').textContent, line: !!line && line.visible, eye: X.eye.toArray(), wheels, right: [-f[1], f[0]], cam: X.eye.distanceTo({ x: wheels[0], y: wheels[1], z: wheels[2] }) };
    });
    const turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const open_ = await page.evaluate(() => { const { x, y, z, yaw } = window.__hobnail.truck.a; return { x, y, z, yaw }; });
    // the seat turns with the cab, while a key is held too
    await page.evaluate(() => { const X = window.__hobnail; X.set({ yaw: X.truck.a.yaw + 0.3, pitch: -0.1 }); });
    await go(page, 0.1, 'ArrowLeft'); // he turns his head: for some seconds it stays where he turns it
    const a = await how();
    const off = turn(a.yaw, a.cab);
    await go(page, 4, 'KeyW', 'KeyD');
    const b = await how();
    assert(Math.abs(turn(b.cab, a.cab)) > 0.4, `the cab turns: ${turn(b.cab, a.cab)}`);
    assert(off > 0.3 && Math.abs(turn(b.yaw, b.cab) - off) < 0.03, `and his eyes with it: ${turn(b.yaw, b.cab).toFixed(2)} instead of ${off.toFixed(2)}`);
    assert(!b.line && !b.rows.some((r) => /back/.test(r)), 'going forward there is no line');
    await go(page, 5, 'KeyW'); // straight again: a wagon that stands bent has to come straight before it can swing the other way
    await go(page, 4, 'Space');
    // back, from the seat, and then with the view out of the back
    await go(page, 1.5, 'KeyS');
    const c = await how();
    assert(c.back && c.line, `a line on the ground: ${JSON.stringify(c)}`);
    assert(c.rows.some((r) => /Look out of the back/.test(r)), `it says how to look out of the back: ${c.rows}`);
    await page.keyboard.press('KeyC');
    await go(page, 4, 'KeyS');
    const d = await how();
    assert(Math.abs(turn(d.yaw, d.tail + Math.PI)) < 0.05, 'C looks out of the back, square to the tail');
    assert(d.cam < 7, `from the end of the wagon: ${d.cam.toFixed(1)} m`);
    await shot('back');
    for (const [key, side] of [['KeyD', 1], ['KeyA', -1]]) {
      const p = await how();
      await go(page, 5, 'KeyS', key);
      const q = await how();
      const moved = (q.wheels[0] - p.wheels[0]) * p.right[0] + (q.wheels[2] - p.wheels[2]) * p.right[1];
      assert(moved * side > 0.4, `looking back, ${key} takes the tail to that side of the picture: ${moved.toFixed(1)} m`);
      await go(page, 6, 'KeyS');
    }
    // from outside the camera goes behind the wagon, and there right is right again
    await page.keyboard.press('KeyC');
    await page.keyboard.press('KeyV');
    await page.keyboard.press('KeyV');
    await go(page, 5, 'KeyS');
    const e = await how();
    assert(Math.abs(turn(e.yaw, e.tail)) < 0.2 && e.cam > 8, `the camera stands behind the wagon: ${turn(e.yaw, e.tail).toFixed(2)}, ${e.cam.toFixed(0)} m`);
    await go(page, 5, 'KeyS', 'KeyD');
    const f = await how();
    assert((f.wheels[0] - e.wheels[0]) * e.right[0] + (f.wheels[2] - e.wheels[2]) * e.right[1] > 0.4, 'and D takes the tail to the right');
    await shot('back-outside');
    await go(page, 3, 'KeyW');
    // by hand, from the menu: the wheel stays where he leaves it, it folds up, says so, and forward cures it
    await go(page, 3, 'Space');
    await page.keyboard.press('Escape');
    await page.evaluate(() => { const X = window.__hobnail; if (!X.paused) X.pause(); });
    await button(page, 'By hand, with the line');
    await page.evaluate(() => window.__hobnail.begin());
    assert.strictEqual(await page.evaluate(() => window.__hobnail.truck.help), 'hand');
    await go(page, 0.8, 'KeyS', 'KeyD');
    const g = await how();
    await go(page, 0.5, 'KeyS');
    assert(Math.abs((await how()).steer - g.steer) < 0.5 && Math.abs(g.steer) > 5, `the wheel stays where he leaves it: ${g.steer}`);
    let told = false;
    for (let i = 0; i < 25 && !/Folded up/.test((await how()).hint); i++) { await go(page, 1, 'KeyS'); told = told || (await how()).rows.some((r) => /Folding up/.test(r)); }
    const k = await how();
    assert(told && /Folded up/.test(k.hint) && Math.abs(k.speed) < 0.05, `it folds up, and he is told in time: ${told}, ${k.hint}, ${k.bent}`);
    await shot('back-folded');
    await go(page, 8, 'KeyW');
    assert((await how()).bent < 0.2, 'pulling forward makes it straight again');
    assert.strictEqual(await page.evaluate((key) => JSON.parse(localStorage.getItem(`${key}prefs`)).back, KEY), 'line', 'the choice is kept');
    // without the line there is none
    await page.evaluate(() => window.__hobnail.pause());
    await page.locator('.kit-overlay:not([hidden]) button').filter({ hasText: /^By hand$/ }).first().click();
    await page.evaluate(() => window.__hobnail.begin());
    await page.evaluate((at) => { const X = window.__hobnail; Object.assign(X.truck.a, at); X.truck.a.rig.set('hitch', 0).set('trailer', 0); X.truck.a.place(); X.truck.a.rig.pose(); X.haul.behind(); X.truck.start(); }, open_); // back where there is room
    await go(page, 4, 'Space');
    await go(page, 1.5, 'KeyS');
    const m = await how();
    assert(m.back && !m.line, 'by hand alone there is no line');
    // the view out of the back closes when he drives off or gets up
    await page.keyboard.press('KeyC');
    await go(page, 6, 'KeyW');
    const z = await how();
    assert(Math.abs(turn(z.yaw, z.cab)) < 1, `driving off he looks ahead again: ${JSON.stringify(z)}`);
  },

  // the inside of the truck: everything in it is worked by looking at it and pressing E
  async camper(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    await go(page, 0.3);
    const { see, use, home, looks } = indoors(page, shot);
    await looks('back', 0.15, 0.45, Math.PI, -0.12);
    await looks('front', 0.1, -1.3, 0.3, 0.05);
    await looks('kitchen', 0.35, -0.9, -1.7, -0.25);
    // the door, the lamps, and the fire
    assert.strictEqual(await use('door', -0.4, 0.42), 'Shut the door');
    await go(page, 1.2);
    assert.strictEqual(await home('h.open'), 0);
    assert.strictEqual(await use('switch main', -0.4, 0.4), 'Lamps off');
    assert.strictEqual(await home('h.lit.main'), false);
    const lit = () => page.evaluate(() => window.__hobnail.indoors.lamps);
    const dark = await lit();
    await use('switch main');
    await go(page, 0.2);
    assert((await lit()) > dark, 'more lamps burn when they are on');
    await home('(h.fuel = 0.4)');
    assert.strictEqual(await use('stove door', -0.35, -1.4), 'Put a log on');
    await go(page, 3);
    assert((await home('h.fuel')) > 0.7, 'the log is on');
    // a mug of tea
    assert.strictEqual(await use('kettle'), 'Put the kettle on');
    await go(page, 50);
    assert.strictEqual(await use('kettle'), 'Make tea');
    assert.strictEqual(await see('tea', 0.2, -0.6), 'Drink your tea');
    await page.keyboard.press('KeyE');
    await go(page, 0.3);
    assert((await home('h.tea.left')) < 1);
    // the radio, the map, the cards, the logbook
    for (const words of ['Switch the radio on', 'Radio Bellows: slow music. Turn on', 'Radio Bellows: a waltz. Turn on']) assert.strictEqual(await use('radio', 0.2, -1.5), words);
    assert(/The weather\. Here: /.test(await page.locator('.hb-hint').textContent()), await page.locator('.hb-hint').textContent());
    for (const [id, x, z, screen] of [['map', 0.2, -0.6, 'machines'], ['cards', 0, -1.75, 'work'], ['log', 0.2, -0.3, 'book']]) {
      await use(id, x, z);
      await sleep(350);
      assert.strictEqual((await state(page)).screen, screen, `${id} opens its page`);
      await page.keyboard.press('Escape');
      await sleep(350);
      assert(!(await state(page)).paused && (await home('!!w.room')), `${id}: back in the room`);
    }
  },

  // an evening in it: sitting, sleeping, coming back to it, and in small windows
  async evening(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    await go(page, 0.3);
    const { see, use, home, looks } = indoors(page, shot);
    // sitting: he goes down, sees out, and gets up when he walks
    for (const id of ['back', 'front', 'mate', 'hearth', 'loft']) {
      await use(id, id === 'mate' ? 0 : id === 'loft' ? 0.3 : 0.1, id === 'mate' ? 1.3 : id === 'loft' ? 0.1 : id === 'front' ? 0.1 : -1.2);
      assert.strictEqual(await home('w.perch'), id);
      assert((await colours(page)) > 40, `${id}: a picture`);
      await shot(`camper-${id}`);
      await go(page, 0.4, 'KeyW');
      assert.strictEqual(await home('w.perch'), null, `${id}: up again`);
    }
    // to bed: E again to sleep, and it is evening when he wakes
    assert.strictEqual(await use('bed', 0.1, -1.7), 'Lie down');
    await page.evaluate(() => { const X = window.__hobnail; X.set({ yaw: X.truck.a.yaw + 1.2, pitch: 0.6 }); });
    await go(page, 0.2);
    assert.strictEqual(await page.locator('.hb-look span').textContent(), 'Sleep till dusk');
    await page.keyboard.press('KeyE');
    await go(page, 3.5);
    assert(await page.evaluate(() => window.__hobnail.G.dusk > 0.9 || document.querySelector('.hb-hint').textContent.startsWith('Dusk')), 'it is dusk');
    await go(page, 0.5, 'KeyW');
    await looks('dusk', 0.15, 0.45, Math.PI, -0.12);
    // it is as he left it when he comes back, and in a small window nothing lies on anything else
    await use('switch fairy', -0.4, 0.4);
    const was = await home('JSON.stringify(h.lit)');
    await page.evaluate(() => (location.hash = '#/'));
    await page.waitForSelector('.hero');
    await open(page);
    await button(page, 'Start as the dwarf');
    await go(page, 0.3);
    assert.strictEqual(await home('JSON.stringify(h.lit)'), was, 'the lamps are as he left them');
    for (const [w, h] of [[390, 760], [800, 460]]) {
      await page.setViewportSize({ width: w, height: h });
      assert.strictEqual(await see('kettle', -0.35, -1.4), 'Put the kettle on');
      const clash = await page.evaluate(() => {
        const L = ['.hb-goal', '.hb-look', '.hb-keys', '.hb-info', '.hb-hint.is-on'].map((q) => [q, document.querySelector(q)]).filter(([, e]) => e && !e.hidden && e.textContent && getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0.1).map(([q, e]) => [q, e.getBoundingClientRect()]);
        const out = [];
        for (const [q, r] of L) if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${q} sticks out`);
        L.forEach(([q, r], i) => L.slice(i + 1).forEach(([p, s]) => { if (r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom) out.push(`${q} and ${p}`); }));
        return out;
      });
      await shot(`camper-${w}`);
      assert.deepStrictEqual(clash, [], `${w} × ${h}`);
    }
  },

  // one job from the first load of iron to the landing at the Sleeper's boot, with the keys. The driving between is done in
  // t-hobnail-rules.cjs; here the truck is put down where it has to go.
  async cargo(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    await go(page, 0.3);
    await climbIn(page);
    await go(page, 1);
    const { hud, bed, work } = await hauler(page);
    const a = await hud();
    assert(/^Fetch 3 loads of iron/.test(a.goal), `the first goal: ${a.goal}`);
    assert(await page.locator('.hb-pin span').isVisible(), 'a mark shows the way');
    await page.keyboard.press('KeyQ');
    await go(page, 0.2);
    assert(/Nothing to load|Stop first/.test(await page.locator('.hb-hint').textContent()), 'Q says why nothing happens');
    // the heap, the crane, the bed
    await page.evaluate(() => { const X = window.__hobnail; const s = X.haul.nearest('pigs', 3).store; s.set(s.cap); parkAt(s.x, s.z, s.yaw, s.half[0] + 2.7); });
    await go(page, 0.5);
    assert.strictEqual((await hud()).acts, 'QLoad 3 loads of iron');
    await page.keyboard.press('KeyQ');
    await go(page, 9);
    await shot('cargo-crane');
    assert(/Loading iron/.test((await hud()).acts), 'it says what the crane does');
    const still = await state(page);
    await go(page, 1, 'KeyW');
    assert(far([still.truck.x, still.truck.z], [(await state(page)).truck.x, (await state(page)).truck.z]) < 0.2, 'the truck waits for its crane');
    await work();
    assert.strictEqual((await bed()).length, 1, 'W stops the crane when the piece on the hook is down');
    await page.keyboard.press('KeyQ');
    await go(page, 1);
    await work();
    assert.deepStrictEqual(await bed(), ['pigs', 'pigs', 'pigs']);
    assert(/^Fetch 1 stack of boards/.test((await hud()).goal), (await hud()).goal);
    // it drives with them
    const b = await state(page);
    await go(page, 4, 'KeyW');
    await go(page, 0.1);
    const c = await state(page);
    assert(Math.hypot(c.truck.x - b.truck.x, c.truck.z - b.truck.z) > 10, 'it drives with a load');
    await shot('cargo-loaded');
    // the page Jobs takes another one, and back again
    await page.keyboard.press('KeyJ');
    await sleep(350);
    assert.strictEqual((await state(page)).screen, 'work');
    assert.strictEqual(await page.locator('.hb-jobs .hb-row').count(), 7);
    await shot('cargo-jobs');
    await row(page, 'Keel rib', 'Take this job');
    assert.strictEqual(await page.evaluate(() => window.__hobnail.haul.job), 4);
    await row(page, 'Shoulder bearing', 'Take this job');
    await page.keyboard.press('Escape');
    assert.strictEqual((await state(page)).paused, false);
    // the workshop: iron off the wagon, boards from somebody else, and then it is built
    await page.evaluate(() => { const o = window.__hobnail.haul.orders[0]; o.stock.boards.set(1); parkAt(o.a.x, o.a.z, o.a.yaw, 7.4); });
    await go(page, 0.5);
    assert(/^Bring it to Rimside/.test((await hud()).goal), (await hud()).goal);
    assert.strictEqual((await hud()).acts, 'RGive the workshop 3 loads of iron');
    await page.keyboard.press('KeyR');
    await go(page, 1);
    await work();
    await go(page, 6);
    assert(/Rimside builds the shoulder bearing/.test((await hud()).goal), (await hud()).goal);
    await shot('cargo-workshop');
    await go(page, 45);
    assert(/^Load the shoulder bearing/.test((await hud()).goal), (await hud()).goal);
    await page.keyboard.press('KeyQ');
    await go(page, 1);
    await work();
    assert.deepStrictEqual(await bed(), ['bearing']);
    // the map shows the way to him
    await page.keyboard.press('KeyM');
    assert(/The orange line is its way: Take the shoulder bearing to the Sleeper/.test(await page.locator('.hb-list .hb-row').first().textContent()));
    await sleep(350);
    await shot('cargo-map');
    await page.keyboard.press('Escape');
  },

  // the other half: a part on the wagon, in the sea at his boot, and what comes after it
  async landing(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    await go(page, 0.3);
    await climbIn(page);
    await go(page, 1);
    const { hud, bed, work } = await hauler(page);
    await page.evaluate(() => {
      const X = window.__hobnail;
      const o = X.haul.orders[0];
      const pass = (s) => { for (let i = 0; i < s * 20; i++) X.haul.step(0.05); };
      for (const s of Object.values(o.stock)) s.set(s.cap);
      pass(50);
      parkAt(o.a.x, o.a.z, o.a.yaw, 7.4);
      X.haul.load();
      pass(50);
    });
    assert.deepStrictEqual(await bed(), ['bearing']);
    // it is still there the next time
    await page.evaluate(() => { const X = window.__hobnail; const G = X.life.find('sleeper'); const p = G.world(X.H.PLACES.landing.at); parkAt(p[0], p[2], G.yaw + Math.PI / 2, -8.6); });
    await go(page, 0.5);
    await page.evaluate(() => (location.hash = '#/'));
    await page.waitForSelector('.hero');
    await open(page);
    assert.deepStrictEqual(await bed(), ['bearing'], 'the part is still on the wagon');
    assert(await page.evaluate(() => window.__hobnail.truck.a.y) > -1.5, 'and the truck still swims');
    await button(page, 'Map');
    await row(page, 'Your truck', 'Go to it');
    await go(page, 0.3);
    await climbIn(page);
    await go(page, 1);
    assert.strictEqual((await state(page)).mode, 'drive', 'he gets in from the water');
    assert.strictEqual((await hud()).acts, 'RHand over the shoulder bearing');
    await shot('cargo-landing');
    await page.keyboard.press('KeyR');
    await go(page, 1);
    await work();
    assert.deepStrictEqual(await bed(), []);
    for (let s = 0; s < 120 && !(await page.evaluate(() => window.__hobnail.haul.fitted)); s += 6) await go(page, 6);
    assert.strictEqual(await page.evaluate(() => window.__hobnail.haul.fitted), 1, 'his crew fits it');
    assert.notStrictEqual(await page.evaluate(() => window.__hobnail.haul.job), 0, 'and the next job is the nearest one');
    // the wagon stays where it is unhooked
    await page.keyboard.press('KeyG');
    await go(page, 3, 'KeyW');
    assert.strictEqual(await page.evaluate(() => window.__hobnail.haul.hooked), false);
    const gap = await page.evaluate(() => { const X = window.__hobnail; return Math.hypot(X.truck.a.x - X.haul.a.x, X.truck.a.z - X.haul.a.z); });
    assert(gap > 17, `the truck drives off without it: ${gap.toFixed(1)} m`);
    // what is written on the picture does not lie on top of something else, in any window
    for (const [w, h] of [[390, 760], [800, 460], [1280, 720], [1920, 1000]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(() => { const X = window.__hobnail; const s = X.haul.nearest('pigs', 3).store; s.set(s.cap); X.haul.hooked = true; X.haul.follow(4); parkAt(s.x, s.z, s.yaw, s.half[0] + 2.7); X.aim(s.x, s.y + 1, s.z); });
      await go(page, 0.5);
      const clash = await page.evaluate(() => {
        const L = ['.hb-goal', '.hb-tag', '.hb-acts', '.hb-keys', '.hb-info', '.hb-hint.is-on'].map((q) => [q, document.querySelector(q)]).filter(([, e]) => e && !e.hidden && e.textContent && getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0.1).map(([q, e]) => [q, e.getBoundingClientRect()]);
        const out = [];
        for (const [q, r] of L) if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${q} sticks out`);
        L.forEach(([q, r], i) => L.slice(i + 1).forEach(([p, s]) => { if (r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom) out.push(`${q} and ${p}`); }));
        return out;
      });
      await shot(`cargo-${w}`);
      assert.deepStrictEqual(clash, [], `${w} × ${h}`);
    }
  },

  // every town from the map: he stands on its ground, in a picture, with people about who walk; and a flying boat takes him along
  async towns(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    const towns = await page.evaluate(() => window.__hobnail.H.PLACES.towns.map((t) => [t.id, t.name]));
    assert.strictEqual(towns.length, 8);
    for (const [id, name] of [...towns, ['cut', 'The Cut']]) {
      await page.keyboard.press('KeyM');
      await row(page, name, 'Go there');
      await go(page, 1);
      const near = () => page.evaluate(() => { const X = window.__hobnail; const p = X.dw.p; return X.G.folk.all.map((w, i) => [i, w.x, w.z, Math.hypot(w.x - p[0], w.z - p[2])]).filter((w) => w[3] < 160); });
      const a = await near();
      await go(page, 3);
      const b = new Map((await near()).map((w) => [w[0], w]));
      const s = await state(page);
      assert.strictEqual(s.mode, 'walk');
      assert.strictEqual(s.foot, 'walk', `${name}: he stands`);
      assert(s.high < 3, `${name}: he is ${s.high.toFixed(1)} m up`);
      const walked = a.filter((w) => b.has(w[0]) && Math.hypot(b.get(w[0])[1] - w[1], b.get(w[0])[2] - w[2]) > 1.5).length;
      assert(walked >= (id === 'cut' ? 3 : 8), `${name}: ${walked} of ${a.length} people walk`);
      assert((await colours(page)) > 18, `${name}: there is a picture`);
      await shot(`town-${id}`);
    }
    // a wall of a house stops him, and so does a crate
    const into = await page.evaluate(() => {
      const X = window.__hobnail;
      const o = X.G.streets.all.find((q) => q.is === 'cargo' && q.town === 'rimside');
      return [o.C[0][0], o.C[0][1]];
    });
    await page.evaluate(([x, z]) => { const X = window.__hobnail; X.drop(x + 9, z); X.set({ yaw: -Math.PI / 2, pitch: 0 }); }, into);
    await go(page, 4, 'KeyW');
    const c = await state(page);
    assert(Math.hypot(c.p[0] - into[0], c.p[2] - into[1]) > 1, 'he cannot walk through a container');
    // up with a boat
    await page.keyboard.press('KeyM');
    await row(page, 'Gannet', 'Get on');
    await go(page, 5);
    assert.strictEqual((await state(page)).on, 'gannet');
    await shot('gannet');
  },

  // the work in the wood: riding both machines, what they carry in words, a heap that is in the way, the page Work, and its stocks
  // are still there the next time
  async work(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    for (const [name, id] of [['Dawdle', 'dawdle'], ['Longhorn', 'longhorn']]) {
      await page.keyboard.press('KeyM');
      await row(page, name, 'Get on');
      await go(page, 5);
      const s = await state(page);
      assert.strictEqual(s.on, id, `he stands on ${name}`);
      assert(s.high > (id === 'dawdle' ? 25 : 3), `${name}: ${s.high.toFixed(1)} m up`);
      await shot(`on-${id}`);
      await page.keyboard.press('KeyM');
      await row(page, name, 'Stand near');
      await go(page, 1);
      await page.evaluate((id) => { const X = window.__hobnail; const p = X.dw.p; const a = X.life.all.filter((q) => q.id === id).sort((u, v) => Math.hypot(u.x - p[0], u.z - p[2]) - Math.hypot(v.x - p[0], v.z - p[2]))[0]; X.aim(a.x, a.y + (id === 'dawdle' ? -30 : 8), a.z); }, id);
      await go(page, 0.7);
      const tag = await page.locator('.hb-tag').textContent();
      assert(tag.includes(name) && /log|limb/.test(tag), `the label says what ${name} is doing: ${tag}`);
      await shot(`near-${id}`);
      assert((await colours(page)) > 18, `${name}: there is a picture`);
    }
    // a heap of logs stops him
    const heap = await page.evaluate(() => { const X = window.__hobnail; const s = X.life.chain.stores.topple; X.drop(s.x + 13, s.z + 2); X.set({ yaw: -Math.PI / 2, pitch: 0 }); return [s.x, s.n]; });
    assert(heap[1] > 5, 'there are logs at Topple');
    await go(page, 5, 'KeyW');
    const into = (await state(page)).p[0] - heap[0];
    assert(into > 5, `he walked ${(6.2 - into).toFixed(1)} m into the heap`);
    // the page Work
    await page.keyboard.press('KeyM');
    await button(page, 'Jobs');
    await sleep(350);
    assert.strictEqual((await state(page)).screen, 'work');
    assert.strictEqual(await page.locator('.hb-work section').count(), 9);
    const said = await page.locator('.hb-work').textContent();
    for (const w of ['Tallwood', 'Topple', 'Rootfast', 'Clinker', 'The Sleeper', 'Logs', 'Heaps of ore', 'Percent built']) assert(said.includes(w), `the page does not say ${w}`);
    await shot('work');
    await page.keyboard.press('Escape');
    assert.strictEqual((await state(page)).paused, false, 'Esc goes on with the game');
    // what is saved
    const was = await page.evaluate(() => { const C = window.__hobnail.life.chain; C.nodes.sleeper.made = 450; C.stores.yard.set(17); return C.save(); });
    await page.evaluate(() => (location.hash = '#/'));
    await page.waitForSelector('.hero');
    await open(page);
    const now = await page.evaluate(() => window.__hobnail.life.chain.save());
    assert.strictEqual(now.built, 450, 'the Sleeper is as far as it was');
    assert(Math.abs(now.stores.yard - was.stores.yard) <= 1, `${now.stores.yard} logs in the yard after ${was.stores.yard}`);
  },

  async yard(page, shot) {
    await open(page);
    await button(page, 'Map');
    await page.locator('button').filter({ hasText: 'Machine yard' }).click();
    await go(page, 0.5);
    assert.strictEqual((await state(page)).mode, 'yard');
    const names = [];
    const count = await page.locator('.hb-yard__pick option').count();
    assert(count >= 45, `${count} things to look at`);
    for (let i = 0; i < count; i++) {
      await go(page, 0.1);
      const name = await page.locator('.hb-yard h2').textContent();
      const sliders = await page.locator('.hb-joint input').count();
      const joints = await page.evaluate(() => Object.values(window.HobnailModels[window.__hobnail.yardOpen.id].move || {}).filter((j) => /hinge|slide|spin|load/.test(j.kind)).length);
      assert.strictEqual(sliders, joints, `${name} has a slider for every joint and for all it carries`);
      if (!sliders) assert(await page.locator('.hb-yard__none').isVisible(), `${name}: nothing says that nothing moves`);
      assert(!names.includes(name), `${name} came twice`);
      names.push(name);
      await page.locator('.hb-yard button').filter({ hasText: 'Next' }).click();
    }
    assert.strictEqual(names[0], 'Burrow');
    assert.strictEqual(new Set(names).size, count);
    assert.strictEqual(await page.locator('.hb-yard h2').textContent(), 'Burrow', 'round to the first again');
    await page.locator('.hb-yard__pick').selectOption({ label: 'Gannet' });
    await go(page, 0.3);
    assert.strictEqual(await page.locator('.hb-yard h2').textContent(), 'Gannet', 'the list goes straight to one');
    await shot('yard-gannet');
    await page.locator('.hb-yard__pick').selectOption({ label: 'Burrow' });
    await go(page, 0.1);
    // a slider moves its joint, to its end and no further
    const at = () => page.evaluate(() => { const y = window.__hobnail.yardOpen; const r = y.rows[0]; return [r.b, y.rig.get(r.b), r.lo, r.hi]; });
    await page.locator('.hb-joint input').first().focus();
    await page.keyboard.press('End');
    await go(page, 0.2);
    const [bone, v, , hi] = await at();
    assert(Math.abs(v - hi) < 0.01, `${bone} is at ${v} of ${hi}`);
    await page.locator('.hb-yard button').filter({ hasText: 'Move by itself' }).click();
    await go(page, 1);
    const before = await at();
    await go(page, 1);
    assert.notStrictEqual((await at())[1], before[1], 'it moves by itself');
    await page.locator('.hb-yard button').filter({ hasText: 'Reset' }).click();
    await go(page, 2);
    await shot('yard');
    assert((await colours(page)) > 12);
    // drag to turn it
    const side = () => page.evaluate(() => { window.__hobnail.frame(1 / 30, performance.now()); return window.__hobnail.look.u.uEye.value.toArray(); });
    const from = await side();
    await page.mouse.move(400, 400);
    await page.mouse.down();
    await page.mouse.move(600, 380, { steps: 4 });
    await page.mouse.up();
    assert(far(from, await side()) > 2, 'dragging turns it');
    await page.keyboard.press('Escape');
    await go(page, 0.1);
    assert.strictEqual((await state(page)).mode, 'title', 'Esc leads back');
    assert(await page.locator('.hb-yard').count() === 0, 'the yard is put away');
    // what is saved
    await page.locator('.kit-overlay:not([hidden]) button').filter({ hasText: 'Plated' }).click();
    await page.waitForFunction((key) => Object.keys(localStorage).some((k) => k.startsWith(key) && localStorage[k].includes('plated')), KEY);
    await page.evaluate(() => (location.hash = '#/'));
    await page.waitForSelector('.hero');
    await open(page);
    assert.strictEqual(await page.evaluate(() => window.__hobnail.G.prefs.suit), 'plated', 'the suit is still on');
  },

  // the Hoop: from a halt on foot, then the truck onto a tray, into a train and out again somewhere else; the freighter; the logbook
  async train(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    await page.keyboard.press('KeyM');
    await sleep(350);
    assert((await page.locator('.hb-machines').textContent()).includes('The Hoop'), 'the map names the railway');
    await shot('map');
    await row(page, 'Rimside Halt', 'Go there');
    await go(page, 1);
    assert.strictEqual((await state(page)).on, 'halt', 'he stands on the platform');
    await page.evaluate(() => { const X = window.__hobnail; const T = X.life.trains; const n = Math.min(...T.board('rimside').map((b) => b.in)); for (let t = 0; t < n + 6; t += 1 / 15) X.life.step(1 / 15); });
    await go(page, 0.5);
    assert((await colours(page)) > 18, 'there is a picture of the halt');
    await shot('halt');
    // the truck: beside a tray, T, a place, and there it is
    await page.evaluate(() => {
      const X = window.__hobnail;
      const h = X.life.trains.halts.get('rimside');
      const p = h.world([17, 0, 9]);
      X.GO.home();
      const a = X.truck.a;
      Object.assign(a, { x: p[0], z: p[2], yaw: h.yaw + 0.2 });
      a.y = X.H.Land.at(p[0], p[2]);
      a.place();
      X.haul.behind();
      X.drop(p[0] + 3, p[2]);
    });
    await go(page, 0.3);
    await climbIn(page);
    await go(page, 0.3);
    assert.strictEqual((await state(page)).mode, 'drive');
    await page.keyboard.press('KeyT');
    await sleep(350);
    assert.strictEqual((await state(page)).screen, 'ticket');
    await shot('ticket');
    const to = await page.evaluate(() => { const X = window.__hobnail; const o = X.rails.offer(); return o.line.stops[(o.line.stops.findIndex((s) => s.id === 'rimside') + 1) % o.line.stops.length].name; });
    await row(page, to, 'Go').catch(() => page.locator('.hb-stops button').first().click());
    await go(page, 1);
    assert(await page.evaluate(() => !!window.__hobnail.rails.trip), 'the tray has the truck');
    let rode = false;
    for (let i = 0; i < 60; i++) {
      const s = await page.evaluate(() => { const X = window.__hobnail; for (let k = 0; k < 150; k++) X.frame(1 / 20, performance.now(), false); return X.rails.trip ? X.rails.trip.state : 'done'; });
      if (s === 'ride' && !rode) { rode = true; await go(page, 1); assert((await colours(page)) > 14, 'there is a picture of the ride'); await shot('ride'); }
      if (s === 'done') break;
    }
    assert(rode, 'the truck was in a train');
    const s = await page.evaluate(() => { const X = window.__hobnail; const a = X.truck.a; const h = X.life.trains; const near = [...h.halts].map(([id, q]) => [id, Math.hypot(q.x - a.x, q.z - a.z)]).sort((u, v) => u[1] - v[1])[0]; return { trip: !!h.trip, near }; });
    assert(!s.trip && s.near[0] !== 'rimside' && s.near[1] < 60, `it came down at ${s.near[0]}, ${s.near[1].toFixed(0)} m off`);
    // the freighter: her pad from the map, and aboard
    await page.keyboard.press('KeyM');
    await row(page, 'Mile End', 'Go there');
    await go(page, 1);
    const pad = await state(page);
    assert(pad.mode === 'walk' && pad.high < 1, 'he stands beside the place where the lift comes down');
    assert(/lift|Long Mile/i.test(await page.locator('.hb-hud').textContent()), 'the readout says when she comes');
    await page.keyboard.press('KeyM');
    await row(page, 'The Long Mile', 'Get on');
    await go(page, 2);
    assert.strictEqual((await state(page)).on, 'mile');
    await shot('mile');
    // the logbook: what he stood in front of is in it, and there is a clue for the rest
    await page.keyboard.press('KeyL');
    await sleep(950);
    assert.strictEqual((await state(page)).screen, 'book');
    const book = await page.locator('.hb-book').textContent();
    assert(book.includes('The Long Mile') && book.includes('Not found yet') && book.includes('Ribs on the south coast'));
    await shot('logbook');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__hobnail.GO.find('elder'));
    await go(page, 2);
    assert(await page.evaluate(() => window.__hobnail.log.has('elder')), 'Number One is in the logbook');
    await shot('elder');
  },

  // the weather: a front from afar and from within over four kinds of land, the northern lights, and people who speak
  async sky(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    const to = (t, x, z, yaw = 1, pitch = 0.05) => page.evaluate(([t, x, z, yaw, pitch]) => { const X = window.__hobnail; X.life.t = t; X.life.step(0.01); X.drop(x, z); X.set({ yaw, pitch }); X.look.warm = 0; }, [t, x, z, yaw, pitch]);
    const now = () => page.evaluate(() => { const { NOW, G } = window.__hobnail; return { ...NOW, sight: G.sight }; });
    // a clear place, and then the same clock with a storm over him, wherever one is
    const spots = await page.evaluate(() => {
      const { H } = window.__hobnail;
      const out = {};
      for (let t = 0; t < 1600; t += 20) for (const f of H.fronts(t)) for (const [a, b] of [[0, 0], [600, 0], [-600, 0], [0, 600], [0, -600]]) {
        const x = f.x + a;
        const z = f.z + b;
        if (Math.max(Math.abs(x), Math.abs(z)) > 7000 || H.Land.plain(x, z) < 3 || H.Land.plain(x, z) > 330) continue;
        const q = H.weatherAt(t, x, z);
        if (q[q.kind] > 0.85 && !out[q.kind]) out[q.kind] = [t, x, z];
      }
      return out;
    });
    assert(Object.keys(spots).length >= 4, `storms of ${Object.keys(spots)}`);
    await to(0, 1200, -4700, 3, 0.3);
    await go(page, 2);
    const clear = await now();
    assert(clear.k < 0.05, 'no storm at Stillwater at the start');
    for (const kind of Object.keys(spots)) {
      await to(...spots[kind]);
      await go(page, 3);
      const q = await now();
      assert(q[kind] > 0.6, `${kind}: ${q[kind].toFixed(2)}`);
      assert(q.sight < clear.sight * 0.7, `${kind}: he still sees ${q.sight.toFixed(0)} m`);
      assert((await colours(page)) > 8, `${kind}: there is a picture`);
      await shot(`sky-${kind}`);
    }
    // northern lights
    await to(0, 1200, -4700, 3, 0.35);
    await page.evaluate(() => window.__hobnail.set({ dusk: 1 }));
    await go(page, 2);
    assert(await page.evaluate(() => window.__hobnail.look.u.uNight.value > 0.3), 'the lights are on in the north');
    await shot('sky-lights');
    // the setting turns storms off
    await page.evaluate(() => { const g = window.__hobnail.G; g.prefs.pic = { ...g.prefs.pic, storms: false }; });
    const any = Object.values(spots)[0];
    await to(...any);
    await go(page, 1);
    assert((await now()).k < 0.05, 'no storms when they are off');
    await page.evaluate(() => { const g = window.__hobnail.G; g.prefs.pic = { ...g.prefs.pic, storms: true }; });
    // somebody speaks to him, and the words stand over their head and within the picture
    await page.evaluate(() => { const X = window.__hobnail; X.set({ dusk: 0 }); X.life.t = 0; X.GO.town('bellows'); });
    await go(page, 0.3);
    await page.evaluate(() => { const X = window.__hobnail; const p = X.dw.p; const w = X.folk.all.filter((q) => q.town === 'bellows' && q.id !== 'longjohn').sort((a, b) => Math.hypot(a.x - p[0], a.z - p[2]) - Math.hypot(b.x - p[0], b.z - p[2]))[0]; const q = w.way.at(w.u + 3); X.drop(q.x + 1, q.z); });
    await go(page, 4);
    const said = page.locator('.hb-say');
    assert(await said.isVisible(), 'somebody says something');
    // from behind it stands at the edge of the picture and says so; then he turns round to whoever it is
    const turn = (way) => page.evaluate((way) => { const X = window.__hobnail; const w = X.talk.now.who; X.set({ yaw: Math.atan2(w.x - X.dw.p[0], w.z - X.dw.p[2]) + way, pitch: 0 }); }, way);
    await turn(Math.PI);
    await go(page, 0.1);
    assert(await said.isVisible() && await said.evaluate((e) => e.classList.contains('is-behind')), 'one also hears who stands behind him');
    await shot('sky-behind');
    await turn(0);
    await go(page, 0.1);
    assert(!(await said.evaluate((e) => e.classList.contains('is-behind'))), 'he looks at who speaks');
    const box = await said.boundingBox();
    assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= (await page.viewportSize()).width);
    await shot('talk');
  },

  // the Graphics page: every switch does something, at once and while the game is paused, and is kept; the speed test puts everything back
  async graphics(page, shot) {
    await page.evaluate((k) => localStorage.setItem(`${k}prefs`, JSON.stringify({ suit: 'plated', graphics: 'high', weather: 'off' })), KEY); // as an older version saved it
    await open(page);
    const pic = () => page.evaluate(() => window.__hobnail.G.prefs.pic);
    assert.deepStrictEqual([(await pic()).preset, (await pic()).storms], ['high', false], 'old settings are read');
    // this PC has no graphics chip, where the game leaves out nearly everything by itself: for this test it takes it for one that has
    await page.evaluate(() => {
      const X = window.__hobnail;
      const real = X.H.picture;
      X.H.picture = (set, level) => real(set, level, false);
      X.begin();
      X.GO.town('bellows');
      X.set({ dusk: 0.7 });
      for (let i = 0; i < 9; i++) X.frame(1 / 30, performance.now(), false);
      X.pause();
    });
    await button(page, 'Graphics');
    assert.strictEqual(await page.evaluate(() => window.__hobnail.screen), 'picture');
    const pick = (label, choice) => page.locator('.kit-option').filter({ hasText: label }).locator('button').filter({ hasText: new RegExp(`^${choice}$`) }).click();
    /** What one picture takes: triangles, and a small copy of the picture itself. */
    const look = () =>
      page.evaluate(() => {
        const X = window.__hobnail;
        for (let i = 0; i < 2; i++) X.frame(1 / 30, performance.now()); // both of these go round what there is to be seen
        X.look.warm = 0;
        X.look.hurry = true;
        X.frame(1 / 30, performance.now());
        const c = Object.assign(document.createElement('canvas'), { width: 96, height: 60 });
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(document.querySelector('.hb-canvas'), 0, 0, 96, 60);
        return { triangles: X.look.gl.info.render.triangles, folk: X.G.crowd.shown, scale: X.pic.scale, clock: X.life.t, at: X.eye.toArray(), px: [...x.getImageData(0, 0, 96, 60).data] };
      });
    const differs = (a, b) => a.px.reduce((n, v, i) => n + (Math.abs(v - b.px[i]) > 6 ? 1 : 0), 0) / a.px.length;
    await pick('Sharpness', '40%');
    const all = await look();
    assert.strictEqual((await pic()).preset, 'own', 'a change makes it his own');
    assert(differs(all, await look()) < 0.002, 'the same picture twice');
    await shot('graphics');
    for (const [label, off, on] of [['Ink lines', 'Off', 'On'], ['Glow of lamps', 'Off', 'On'], ['Clouds', 'Off', 'On'], ['Shadows', 'Off', 'Far'], ['People and birds', 'Few', 'All'], ['Far detail', 'Low', 'High']]) {
      await pick(label, off);
      const now = await look();
      const share = differs(all, now);
      const less = 1 - now.triangles / all.triangles;
      console.log(`[hobnail] ${label} ${off}: ${(share * 100).toFixed(1)}% of the picture differs, ${(less * 100).toFixed(0)}% fewer triangles`);
      // people are counted: from where he stands a house may hide the ones it leaves out
      if (/People/.test(label)) assert(now.folk < all.folk * 0.8, `${label} ${off}: ${now.folk} people instead of ${all.folk}`);
      else assert(share > 0.004 || less > 0.02, `${label} does something`);
      if (/Shadows|Far/.test(label)) assert(less > 0.01, `${label} ${off} draws less`);
      assert.deepStrictEqual([now.clock, now.at], [all.clock, all.at], 'nothing moves while it is paused');
      await pick(label, on);
    }
    assert(differs(all, await look()) < 0.01, 'with everything on again it is the same picture');
    // the qualities: each draws less than the one before
    let before = { triangles: 1e9, scale: 9 }; // without a graphics chip the picture itself stays small
    for (const q of ['High', 'Medium', 'Low']) {
      await pick('Quality', q);
      const now = await look();
      console.log(`[hobnail] ${q}: ${now.triangles} triangles, ${now.scale * 100}% as sharp`);
      assert(now.triangles < before.triangles * (q === 'Low' ? 0.8 : 1) && now.scale < before.scale, q);
      before = now;
      await shot(`graphics-${q.toLowerCase()}`);
    }
    assert.strictEqual((await pic()).storms, false, 'a quality leaves the storms as he wants them');
    // the trees are in the forest
    await pick('Quality', 'High');
    await pick('Sharpness', '40%');
    await page.evaluate(() => {
      const X = window.__hobnail;
      window.wasAt = X.eye.toArray();
      const m = X.H.PLACES.town('topple');
      X.eye.set(m.x, X.H.Land.at(m.x, m.z) + 60, m.z);
    });
    const many = await look();
    await pick('Trees and rocks', 'Few');
    const few = await look();
    console.log(`[hobnail] in the forest, few trees: ${((1 - few.triangles / many.triangles) * 100).toFixed(0)}% fewer triangles`);
    assert(few.triangles < many.triangles * 0.97, `few trees: ${few.triangles} of ${many.triangles}`);
    await pick('Quality', 'Low');
    await page.evaluate(() => window.__hobnail.eye.set(...window.wasAt));
    // the speed test: a place and a picture each is enough here
    const stood = await page.evaluate(() => [...window.__hobnail.dw.p]);
    const r = await page.evaluate(async () => {
      const X = window.__hobnail;
      const r = await X.speedTest(() => 0, () => false, { count: 1, only: 1 });
      return { parts: r.parts, best: r.best, worst: r.worst, text: X.H.speedText(r), at: X.eye.toArray(), clock: X.life.t };
    });
    assert(r.parts.length === 12 && r.parts.every((p) => Number.isFinite(p.ms)) && r.worst.high > 0 && r.text.split('\n').length === 15, r.text);
    assert.deepStrictEqual([r.at, await page.evaluate(() => [...window.__hobnail.dw.p])], [all.at, stood], 'he stands where he stood');
    assert(Math.abs(r.clock - all.clock) < 0.001, 'and no time has gone by');
    // stopped in the middle, it is over at once
    await button(page, 'Speed test');
    await button(page, 'Stop');
    await page.waitForFunction(() => document.querySelector('.kit-title').textContent === 'Picture');
    await page.keyboard.press('Escape');
    assert.strictEqual(await page.evaluate(() => window.__hobnail.screen), 'pause', 'Escape goes back to the pause');
    // the frame limit, with nothing to draw
    const rate = await page.evaluate(async () => {
      const X = window.__hobnail;
      let n = 0;
      const was = X.look.frame;
      X.look.frame = () => n++;
      X.G.prefs.pic = { ...X.G.prefs.pic, limit: 30, rate: true };
      X.frame(0, performance.now());
      n = 0;
      X.loop.start();
      await new Promise((r) => setTimeout(r, 1500));
      X.loop.stop();
      X.look.frame = was;
      return { rate: n / 1.5, text: document.querySelector('.hb-rate').textContent, shown: !document.querySelector('.hb-rate').hidden };
    });
    assert(rate.rate > 3 && rate.rate < 33, `${rate.rate} pictures a second with a limit of 30`);
    assert(rate.shown && /a second\. Processor|Measuring/.test(rate.text), rate.text);
    // kept for the next time
    const kept = await page.evaluate((k) => JSON.parse(localStorage.getItem(`${k}prefs`)), KEY);
    assert(kept.pic.preset === 'low' && !('graphics' in kept) && !('weather' in kept), JSON.stringify(kept));
  },

  // one error does not stop the game, and an error that will not go away is told
  async broke(page, shot) {
    await open(page);
    await button(page, 'Start as the dwarf');
    const after = await page.evaluate(async () => {
      const X = window.__hobnail;
      window.told = [];
      window.reportError = (e) => window.told.push(e.message);
      const was = X.look.frame;
      let n = 0;
      X.look.frame = (o) => { if (n++ < 2) throw new Error('made up'); was.call(X.look, o); };
      X.loop.start();
      await new Promise((r) => setTimeout(r, 2500));
      const seen = n;
      X.look.frame = () => { throw new Error('for good'); };
      for (let i = 0; i < 100 && !document.querySelector('.hb-broke'); i++) await new Promise((r) => setTimeout(r, 150));
      X.loop.stop();
      X.look.frame = was;
      return { seen, told: window.told, text: (document.querySelector('.hb-broke') || {}).textContent };
    });
    assert(after.seen > 3, `the game went on after an error for ${after.seen} pictures`);
    assert(after.told.includes('made up') && /for good/.test(after.text || ''), JSON.stringify(after));
    await shot('broke');
  },

  // a small window: every button of every panel can be reached, and nothing sticks out at the side
  async small(page, shot) {
    await open(page);
    for (const [w, h] of [[390, 760], [800, 460], [1920, 1000]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const screen of ['title', 'machines', 'work', 'book', 'graphics', 'yard']) {
        await page.evaluate((s) => { const X = window.__hobnail; if (s === 'yard') X.yard(); else X[s]('title'); X.frame(1 / 30, performance.now(), false); }, screen);
        await go(page, 0.1);
        const bad = await page.evaluate(() => {
          const out = [];
          for (const b of document.querySelectorAll('.kit-overlay:not([hidden]) button, .hb-yard button')) {
            b.scrollIntoView({ block: 'nearest' });
            const r = b.getBoundingClientRect();
            if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 || r.width < 20) out.push(`${b.textContent} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
          }
          return out;
        });
        assert.deepStrictEqual(bad, [], `${screen} at ${w} × ${h}`);
        await shot(`small-${w}-${screen}`);
        if (screen === 'yard') await page.evaluate(() => window.__hobnail.yardOpen.leave());
      }
    }
  },
};

(async () => {
  // three pages at a time: without a graphics chip more of them only wait for each other, and then run out of time. The long parts go first
  const LONG = ['graphics', 'landing', 'cargo', 'back', 'train', 'yard'];
  const queue = Object.keys(PARTS).filter(wanted).sort((a, b) => LONG.includes(b) - LONG.includes(a));
  const one = (name) => run('hobnail', async (page, { shot }) => { const t = Date.now(); await PARTS[name](page, shot); console.log(`[hobnail] ${name}: passed in ${((Date.now() - t) / 1000).toFixed(0)} s`); }, { args: GL, query: '?debug' });
  const next = async () => { while (queue.length) await one(queue.shift()); };
  await Promise.all([next(), next(), next()]);
})();
