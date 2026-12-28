// Full Slew in the browser: every page of the menus with keys, mouse and a gamepad, a cup from the first race to the prize,
// a Grand Prix with its flying lap, Practice with the ghost, a single race, the music, and what is saved.
// How it drives is tested in t-full-slew-rules.cjs, the circuits and cars on screen in t-full-slew-places.cjs.
// Pictures: shots/full-slew-*.png
const assert = require('assert');
const { run, sleep } = require('./harness.cjs');
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const KEY = 'workgames:game:full-slew:';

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
const state = (page) =>
  page.evaluate(() => {
    const f = window.__fullSlew;
    const run = f.run && { ...f.run, cup: f.run.cup && { ...f.run.cup } };
    return { mode: f.mode, screen: document.querySelector('.fs').dataset.screen, key: f.track.key, cars: f.race.cars.length, laps: f.race.laps, run, prefs: { ...f.prefs } };
  });
const saved = (page, key) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY + key);
/** Until the game is somewhere and not on its way there. */
const settle = (page, mode) => page.waitForFunction((mode) => window.__fullSlew && window.__fullSlew.race && window.__fullSlew.mode === mode, mode, { timeout: 40000 });
const open = async (page) => {
  await page.evaluate(() => (location.hash = '#/play/full-slew'));
  await settle(page, 'menu');
};
const button = (page, text) => page.locator('.kit-panel .btn').filter({ hasText: text }).click();
const pill = (page, text) => page.locator('.kit-panel button').filter({ hasText: text }).click();
/** How many colours a screenshot has in the middle of the picture, clear of the menus and the readouts. */
const onScreen = async (page) => {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [40, 30];
    const g = c.getContext('2d');
    g.drawImage(img, img.width * 0.55, img.height * 0.2, img.width * 0.25, img.height * 0.5, 0, 0, 40, 30);
    const px = g.getImageData(0, 0, 40, 30).data;
    const seen = new Set();
    for (let i = 0; i < px.length; i += 4) seen.add((px[i] >> 3) * 4096 + (px[i + 1] >> 3) * 64 + (px[i + 2] >> 3));
    return seen.size;
  }, png);
};
/** One frame, so that a picture shows what is there now. */
const still = (page) => page.evaluate(() => {
  window.__fullSlew.loop.stop();
  window.__fullSlew.frame(1 / 60);
});
/** To the end of this stage without drawing, and on to the page after it. */
const toTheEnd = async (page) => {
  await page.evaluate(() => {
    window.__fullSlew.loop.stop();
    window.__fullSlew.skip(420);
  });
  assert.strictEqual((await state(page)).mode, 'done', 'it should be over');
  await hold(page, null, 3);
};

run('full-slew', async (page, { shot }) => {
  // ---- a save from before there were cups still works
  await page.evaluate((KEY) => {
    localStorage.setItem(`${KEY}prefs`, JSON.stringify({ circuit: 'infall', craft: 'castor', coat: 1, rivals: 'none', gas: 'auto', graphics: 'low', sound: 'off', camera: 'chase' }));
    localStorage.setItem(`${KEY}lap:infall`, '39.5');
  }, KEY);
  await open(page);
  let at = await state(page);
  assert.deepStrictEqual([at.screen, at.key, at.prefs.craft, at.prefs.rivals], ['home', 'infall', 'castor', 'normal'], 'an old save');
  await still(page);
  await shot('home');

  // ---- every button of every page is on the screen, also in a small window
  const fits = async (label) => {
    for (const [width, height] of [[1024, 600], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await sleep(60);
      const out = await page.evaluate(() => [...document.querySelectorAll('.kit-panel button')].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight);
      }).map((b) => b.textContent));
      assert.deepStrictEqual(out, [], `${label}: off the screen at ${width} × ${height}`);
    }
  };
  await fits('the main menu');

  // ---- the keys: down the list, into a page, and back
  await page.evaluate(() => window.__fullSlew.loop.start());
  const focused = () => page.evaluate(() => document.activeElement.dataset.id || document.activeElement.textContent);
  assert.strictEqual(await focused(), 'cup');
  for (const id of ['race', 'practice', 'prix', 'rivals']) {
    await page.keyboard.press('ArrowDown');
    assert.strictEqual(await focused(), id, 'the arrow keys go down the list');
  }
  await page.keyboard.press('Enter');
  assert.strictEqual((await state(page)).screen, 'rivals');
  assert.strictEqual(await page.locator('.fs-who tbody tr').count(), 7);
  await fits('the rivals');
  await shot('rivals');
  await page.keyboard.press('Escape');
  await page.locator('[data-id="rivals"]').focus();
  await page.keyboard.press('ArrowDown');
  assert.strictEqual(await focused(), 'settings');
  await page.keyboard.press('Enter');
  assert.strictEqual((await state(page)).screen, 'settings');
  await fits('settings');
  await shot('settings');
  await page.keyboard.press('Escape');
  assert.strictEqual((await state(page)).screen, 'home');

  // ---- cups: two are open, a locked one cannot be entered
  await page.locator('[data-id="cup"]').click();
  assert.strictEqual(await page.locator('.fs-cup').count(), 8);
  assert.strictEqual(await page.locator('.fs-cup.is-locked').count(), 6);
  assert.strictEqual(await page.locator('.fs-cup').first().locator('.fs-card__strip').count(), 3, 'a cup shows its three tracks');
  await page.locator('.fs-cup[data-id="frostfire"]').click();
  assert(await page.locator('.kit-panel .btn--primary').isDisabled(), 'a locked cup can be entered');
  await page.locator('.fs-cup[data-id="lantern"]').click();
  await pill(page, 'No: start last');
  await pill(page, /^Easy$/);
  await fits('cups');
  // Names and medals share a line: with all of them open and in a narrow window they have to stay apart.
  await page.setViewportSize({ width: 960, height: 540 });
  const tight = await page.evaluate(() => [...document.querySelectorAll('.fs-cup')].filter((c) => {
    const range = document.createRange();
    range.selectNodeContents(c.querySelector('.fs-card__name'));
    const medals = c.querySelector('.fs-card__foot').getBoundingClientRect();
    return range.getBoundingClientRect().right > medals.right - 74;
  }).map((c) => c.textContent));
  assert.deepStrictEqual(tight, [], 'names of cups under their medals');
  await page.setViewportSize({ width: 1280, height: 720 });
  await shot('cups');
  await button(page, 'Choose a car');
  await settle(page, 'menu');

  // ---- cars: what they are good at, and the four that have to be won
  assert.strictEqual(await page.locator('.fs-car').count(), 8);
  assert.strictEqual(await page.locator('.fs-car.is-locked').count(), 4);
  assert.strictEqual(await page.locator('.kit-panel .kit-title').innerText().then((t) => t.toLowerCase()), 'castor');
  const marks = () => page.locator('.fs-mark b').allInnerTexts();
  const castor = await marks();
  assert.strictEqual(castor.length, 5);
  await page.locator('.fs-car[data-id="mobula"]').click();
  assert(await page.locator('.kit-panel .btn--primary').isDisabled(), 'a locked car can be driven');
  assert.match(await page.locator('.fs-note').innerText(), /win a cup/);
  await page.locator('.fs-car[data-id="lamprey"]').click();
  assert.notDeepStrictEqual(await marks(), castor, 'two cars with the same numbers');
  await settle(page, 'menu');
  await fits('cars');
  await still(page);
  await shot('garage');

  // ---- a cup without qualifying: from the back, three races, and the prize
  await button(page, /^Race$/);
  await settle(page, 'drive');
  at = await state(page);
  assert.deepStrictEqual([at.key, at.cars, at.laps, at.run.stage], ['carousel', 8, 3, 'race']);
  assert(await page.evaluate(() => { const [me, ...others] = window.__fullSlew.race.cars; return others.every((c) => c.s > me.s); }), 'without qualifying you start last');
  await toTheEnd(page);
  assert(!(await page.locator('.fs-map').isVisible()) && !(await page.locator('.kit-hud').isVisible()), 'the readouts lie under the results');
  assert.strictEqual(await page.locator('.fs-table tr').count(), 8);
  assert.strictEqual(await page.locator('.fs-table .is-you').count(), 1);
  assert.strictEqual(await page.locator('.fs-table tr').first().locator('td').last().innerText(), '+10');
  await fits('results');
  await shot('results');
  await button(page, 'Standings');
  await fits('standings');
  assert.match(await page.locator('.kit-panel').innerText(), /Zuri Tarn (is \d+ points? (behind|ahead of) you|has as many points as you)/, 'who follows you');
  await shot('standings');
  // Leaving in the middle keeps the cup, also when the page is closed.
  await button(page, 'Leave');
  await settle(page, 'menu');
  await page.evaluate(() => (location.hash = '#/'));
  await page.waitForSelector('.hero');
  assert.strictEqual(await page.evaluate(() => typeof window.__fullSlew), 'undefined', 'something is left behind');
  await open(page);
  assert.strictEqual(await focused(), 'kept');
  await page.locator('[data-id="kept"]').click();
  await settle(page, 'drive');
  at = await state(page);
  assert.deepStrictEqual([at.run.cup.race, at.key, at.run.craft], [1, 'rime', 'lamprey'], 'the cup goes on where it was left');
  await toTheEnd(page);
  await button(page, 'Standings');
  await button(page, 'Next race');
  await settle(page, 'drive');
  await toTheEnd(page);
  assert.deepStrictEqual([await saved(page, 'cups'), await saved(page, 'cup')], [{ lantern: { easy: 1 } }, null], 'won, and saved as soon as the last race is over');
  await button(page, 'Standings');
  await shot('podium');
  await button(page, 'Go on');
  assert.match((await page.locator('.kit-panel').innerText()).toLowerCase(), /you won the cup![\s\S]*ember cup[\s\S]*mobula/);
  await fits('the prize');
  await shot('crowned');
  await button(page, 'More cups');
  assert.strictEqual(await page.locator('.fs-cup.is-locked').count(), 5, 'a podium opens the next cup');
  assert.strictEqual(await page.locator('.fs-cup[data-id="lantern"] .fs-medal--gold').count(), 1);

  // ---- a Grand Prix: tracks, backwards, one flying lap, the grid, the race
  await page.keyboard.press('Escape');
  await settle(page, 'menu');
  await page.locator('[data-id="prix"]').click();
  assert.strictEqual(await page.locator('.fs-track').count(), 8);
  assert.strictEqual(await page.locator('.fs-track[data-id="infall"] .fs-card__foot').innerText(), '0:39.5', 'best laps from before');
  await page.locator('.fs-track[data-id="crucible"]').click();
  await pill(page, 'Backwards');
  await pill(page, /^Normal$/);
  await fits('tracks');
  await shot('tracks');
  await button(page, 'Choose a car');
  await settle(page, 'menu');
  await page.locator('.fs-car[data-id="mobula"]').click();
  await settle(page, 'menu');
  await button(page, 'Go and qualify');
  await settle(page, 'drive');
  at = await state(page);
  assert.deepStrictEqual([at.key, at.cars, at.laps, at.run.stage, at.run.craft], ['crucible:back', 1, 1, 'lap', 'mobula']);
  assert(await page.evaluate(() => window.__fullSlew.race.cars[0].v > 200 && window.__fullSlew.race.cars[0].s < 0), 'a flying lap starts before the line, at speed');
  await hold(page, null, 2);
  await shot('flying-lap');
  await page.keyboard.press('KeyR');
  assert.strictEqual((await state(page)).run.stage, 'lap', 'there is one attempt: R does nothing');
  await toTheEnd(page);
  const times = await page.locator('.fs-table td:last-child').allInnerTexts();
  assert(times.length === 8 && /^\d:\d\d\.\d$/.test(times[0]) && times.slice(1).every((t) => /^\+\d+\.\d s$/.test(t)), `times: ${times}`);
  const mine = await page.evaluate(() => [...document.querySelectorAll('.fs-table tr')].findIndex((r) => r.classList.contains('is-you')));
  await fits('the grid');
  await shot('grid');
  await button(page, 'To the grid');
  await settle(page, 'drive');
  at = await state(page);
  assert.deepStrictEqual([at.key, at.cars, at.laps, at.run.stage], ['crucible:back', 8, 5, 'race']);
  assert.strictEqual(await page.evaluate(() => window.__fullSlew.race.cars.filter((c) => c.s > window.__fullSlew.race.cars[0].s).length), mine, 'the grid is not the one that was shown');
  await toTheEnd(page);
  const gaps = (await page.locator('.fs-table td:last-child').allInnerTexts()).slice(1).map((t) => parseFloat(t.slice(1)));
  assert.deepStrictEqual(gaps, [...gaps].sort((a, b) => a - b), 'the table is not in order');
  assert((await saved(page, 'prix:crucible:back')) > 4.8 * (await saved(page, 'lap:crucible:back')), 'best times of a Grand Prix');
  await button(page, 'Main menu');
  await settle(page, 'menu');

  // ---- practice, with the ghost of the best lap
  await page.locator('[data-id="practice"]').click();
  await page.locator('.fs-track[data-id="rime"]').click();
  await pill(page, 'Forwards');
  assert.strictEqual(await page.locator('.kit-panel button').filter({ hasText: /^Hard$/ }).count(), 0, 'practice has no rivals');
  await button(page, 'Choose a car');
  await settle(page, 'menu');
  await button(page, 'Drive');
  await settle(page, 'drive');
  assert.strictEqual((await state(page)).laps, Infinity);
  await page.evaluate((KEY) => localStorage.removeItem(`${KEY}ghost:rime`), KEY);
  await page.keyboard.press('KeyR');
  await settle(page, 'drive');
  assert.strictEqual(await page.evaluate(() => window.__fullSlew.spirit), null);
  await page.evaluate(() => {
    const f = window.__fullSlew;
    f.loop.stop();
    while (f.race.cars[0].laps.length < 1) f.skip(1);
  });
  await hold(page, null, 2);
  const ghost = await saved(page, 'ghost:rime');
  assert(ghost.craft === 'mobula' && ghost.time > 25 && ghost.time < 45, 'the first lap leaves a ghost');
  const near = await page.evaluate(() => {
    const f = window.__fullSlew;
    return { ghost: f.spirit.pose.s, me: f.race.cars[0].s };
  });
  assert(Math.abs(near.ghost - near.me) < 400, `the ghost is ${Math.round(near.ghost - near.me)} m ahead`);
  await shot('ghost');

  // ---- real keys, in real time
  await page.evaluate(() => window.__fullSlew.loop.start());
  const car = (what) => page.waitForFunction(what, null, { timeout: 15000 });
  await page.keyboard.down('ArrowRight');
  await car(() => window.__fullSlew.race.cars[0].side === 1);
  await page.keyboard.up('ArrowRight');
  await car(() => window.__fullSlew.race.cars[0].side === 0);
  await page.evaluate(() => (window.__fullSlew.race.cars[0].energy = 1));
  await page.keyboard.down('KeyX');
  await car(() => window.__fullSlew.race.cars[0].boosting);
  await page.keyboard.up('KeyX');
  await page.keyboard.press('KeyC');
  assert.strictEqual((await state(page)).prefs.camera, 'low', 'C changes the camera');
  await page.keyboard.press('Escape');
  assert.strictEqual((await state(page)).mode, 'paused');
  const s0 = await page.evaluate(() => window.__fullSlew.race.cars[0].s);
  await sleep(300);
  assert.strictEqual(await page.evaluate(() => window.__fullSlew.race.cars[0].s), s0, 'the car stands still while paused');
  await fits('paused');
  // `fits` changed the size of the window, which wipes the picture. It has to be drawn again though nothing moves.
  assert((await onScreen(page)) > 20, 'the picture is gone after a change of size while paused');
  await shot('paused');
  await page.keyboard.press('Escape');
  assert.strictEqual((await state(page)).mode, 'drive');

  // ---- other keys, changed while paused: Shift boosts, and what it does not may be read under the slots
  const slot = (id) => page.locator(`.fs-key[data-id="${id}"]`);
  const note = () => page.locator('.fs-note').innerText();
  await page.keyboard.press('Escape');
  await button(page, 'Change keys');
  assert.strictEqual((await state(page)).screen, 'keys');
  await fits('the keys');
  await slot('boost-0').click();
  assert.strictEqual(await slot('boost-0').innerText(), 'Press a key');
  await shot('keys-waiting');
  await page.keyboard.press('Escape');
  assert.deepStrictEqual([(await state(page)).screen, await slot('boost-0').innerText()], ['keys', 'X'], 'Escape only stops the waiting');
  await slot('boost-0').click();
  await page.keyboard.press('Control');
  assert.match(await note(), /Ctrl/);
  await page.keyboard.press('ShiftLeft');
  assert.strictEqual(await slot('boost-0').innerText(), 'Left Shift');
  assert.match(await note(), /Left Shift is now Boost.*Sticky Keys/);
  // With the keyboard alone, Space on Space's own slot included. The arrows are taken from steering and it is told.
  await slot('camera-0').focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  assert.deepStrictEqual([await slot('camera-0').innerText(), await slot('spin-0').innerText()], ['Space', 'C'], 'two keys change places');
  await page.keyboard.press('Enter');
  await page.keyboard.press('KeyC');
  assert.deepStrictEqual([await slot('camera-0').innerText(), await slot('spin-0').innerText()], ['C', 'Space'], 'and back');
  await slot('brake-1').click();
  await page.keyboard.press('Delete');
  assert.strictEqual(await slot('brake-1').innerText(), '–');
  await fits('the keys with a message');
  await shot('keys');
  await page.setViewportSize({ width: 1024, height: 600 });
  await sleep(100);
  await shot('keys-small');
  await page.setViewportSize({ width: 1280, height: 720 });
  assert.deepStrictEqual((await saved(page, 'prefs')).keys.boost, ['ShiftLeft', 'KeyJ']);
  await page.keyboard.press('Escape');
  assert.strictEqual((await state(page)).screen, 'paused');
  await page.keyboard.press('Escape');
  assert.match(await page.locator('.fs-help').innerText(), /Left Shift boost/);
  const drives = () => page.evaluate(() => Object.assign(window.__fullSlew.race.cars[0], { energy: 1, boosting: false }) && null);
  await drives();
  await page.keyboard.down('KeyX');
  await sleep(300);
  assert(!(await page.evaluate(() => window.__fullSlew.race.cars[0].boosting)), 'the old key still boosts');
  await page.keyboard.up('KeyX');
  await page.keyboard.down('ShiftLeft');
  await car(() => window.__fullSlew.race.cars[0].boosting);
  await page.keyboard.down('ArrowLeft');
  await car(() => window.__fullSlew.race.cars[0].steer < -0.2);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.up('ShiftLeft');
  await car(() => !window.__fullSlew.race.cars[0].boosting);

  // ---- the same key for boost and spin: held over a jump it does not spin, pressed in the air it does. Either way it
  // boosts once the car is down (nothing boosts in the air)
  await page.keyboard.press('Escape');
  await button(page, 'Change keys');
  await slot('boost-0').click();
  await page.keyboard.press('Space');
  assert.match(await note(), /press it again to spin/);
  assert.deepStrictEqual([await slot('boost-0').innerText(), await slot('spin-0').innerText()], ['Space', 'Space']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__fullSlew.loop.stop());
  // How far it turns in a third of a second of flight, with Space held on the road first or pressed in the air.
  const flight = async (inTheAir) => {
    const go = (how) => page.evaluate((how) => {
      const f = window.__fullSlew;
      Object.assign(f.race.cars[0], { v: 280, spun: 0, x: 0, dir: 0, nose: 0, steer: 0, side: 0, down: 0, ...how });
      f.frame(1 / 60);
    }, how);
    const [road, air] = [{ s: 100, air: false, h: 0, vh: 0, energy: 1, boosting: false }, { air: true, h: 30, vh: 30 }];
    await go(road);
    if (!inTheAir) await page.keyboard.down('Space');
    await go({});
    await go(air);
    if (inTheAir) await page.keyboard.down('Space');
    await page.keyboard.down('ArrowRight');
    const spun = await page.evaluate(() => {
      for (let i = 0; i < 20; i++) window.__fullSlew.frame(1 / 60);
      return window.__fullSlew.race.cars[0].spun;
    });
    await page.keyboard.up('ArrowRight');
    await go(road);
    assert(await page.evaluate(() => window.__fullSlew.race.cars[0].boosting), 'back on the road it boosts');
    await page.keyboard.up('Space');
    return spun;
  };
  const [over, spin] = [await flight(false), await flight(true)];
  assert(over < 0.8 && spin > 1.5, `held over the jump it turns ${over.toFixed(2)}, pressed in the air ${spin.toFixed(2)}`);
  await page.evaluate(() => window.__fullSlew.loop.start());
  await page.keyboard.press('Escape');
  await button(page, 'Change keys');
  await button(page, 'Back to the usual keys');
  assert.deepStrictEqual([await slot('boost-0').innerText(), await slot('brake-1').innerText()], ['X', 'S']);
  await slot('boost-1').click();
  await page.keyboard.press('ShiftRight');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await settle(page, 'drive');

  // ---- sound and music on, with every event they know
  await page.keyboard.press('KeyM');
  assert.strictEqual((await state(page)).prefs.sound, 'on');
  await hold(page, null, 3);
  await page.evaluate(() => {
    const { sound, race } = window.__fullSlew;
    for (const name of ['tick', 'light', 'go', 'line', 'boost', 'dry', 'pad', 'slam', 'hit', 'struck', 'bump', 'land', 'mach', 'fall', 'lap', 'finish']) sound.hear(name, name === 'land' ? { hard: 30 } : 1);
    for (const id of Object.keys(window.__fullSlew.FS.CIRCUITS)) {
      sound.tune(id);
      sound.beat(race.cars[0]);
    }
  });
  await page.keyboard.press('KeyM');

  // ---- a gamepad: on the road, then through the menus into a single race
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
    window.__press = (i) => {
      for (const value of [1, 0]) {
        window.__pad.buttons[i].value = value;
        f.frame(1 / 60);
      }
    };
  });
  assert.strictEqual(await page.evaluate(() => window.__fullSlew.race.cars[0].side), -1, 'the stick to the left slews left');
  await page.evaluate(() => {
    window.__pad.axes[0] = 0;
    window.__press(9);
  });
  assert.strictEqual((await state(page)).mode, 'paused', 'Start pauses');
  await page.evaluate(() => window.__press(1));
  assert.strictEqual((await state(page)).mode, 'drive', 'B goes back');
  await page.evaluate(() => window.__press(9));
  await button(page, /^Leave$/);
  await settle(page, 'menu');
  await page.locator('[data-id="prix"]').focus();
  await page.evaluate(() => {
    window.__press(12);
    window.__press(12);
    window.__press(0);
  });
  assert.deepStrictEqual([(await state(page)).screen, await page.locator('.kit-panel .kit-title').innerText().then((t) => t.toLowerCase())], ['tracks', 'just race'], 'up twice and A');
  await page.evaluate(() => {
    window.__press(15); // from Rime to Gloamwood
    window.__press(0);
  });
  await settle(page, 'menu');
  assert.deepStrictEqual([(await state(page)).screen, (await state(page)).prefs.circuit], ['garage', 'gloamwood']);
  await page.evaluate(() => window.__press(0));
  await settle(page, 'drive');
  at = await state(page);
  assert.deepStrictEqual([at.key, at.cars, at.laps, at.run.stage], ['gloamwood', 8, 3, 'race']);

  // ---- names over the cars in front, a mark for the one that comes from behind, and a line on the radio
  const signs = () => page.evaluate(() => ({
    marks: [...document.querySelectorAll('.fs-mark-of')].filter((m) => !m.hidden).map((m) => {
      const r = m.getBoundingClientRect();
      return { name: m.querySelector('b').textContent, kind: m.className.replace('fs-mark-of', '').trim(), x: (r.left + r.right) / 2 / innerWidth, y: (r.top + r.bottom) / 2 / innerHeight };
    }),
    radio: document.querySelector('.fs-radio').classList.contains('is-in') ? document.querySelector('.fs-radio').textContent : '',
    log: window.__fullSlew.radio.log.map((l) => l.join(' ')),
  }));
  await hold(page, null, 5.2);
  let seen = await signs();
  assert(seen.marks.length && seen.marks.filter((m) => !m.kind.includes('is-behind')).length <= 3, `names: ${JSON.stringify(seen.marks)}`);
  for (const m of seen.marks) assert(m.x > -0.05 && m.x < 1.05 && m.y > 0 && m.y < 1, `a name off the picture: ${JSON.stringify(m)}`);
  assert(seen.log.includes('2 start'), `the radio: ${seen.log}`);
  await shot('names');
  // The Hammer a little behind you, and nobody else about.
  await page.evaluate(() => {
    const f = window.__fullSlew;
    const [me] = f.race.cars;
    f.race.time = 20;
    Object.assign(me, { s: f.track.length + 60, x: 0, v: 250, dir: 0, nose: 0, energy: 0, air: false, h: 0, down: 0 });
    f.race.cars.forEach((c, i) => i && Object.assign(c, { s: me.s - 900 - i * 50, air: false, h: 0, down: 0 }));
    Object.assign(f.race.cars[7], { s: me.s - 26, x: 5, v: 252, dir: 0, nose: 0, energy: 0.5, stun: 0 });
    Object.assign(f.race.minds[7], { wait: 0, hunt: null, mood: '', on: 0 });
  });
  await hold(page, null, 0.1);
  seen = await signs();
  const bram = seen.marks.find((m) => m.name === 'Bram Tull');
  assert(bram && /is-after-you/.test(bram.kind) && /is-behind/.test(bram.kind) && bram.x > 0.5 && bram.y > 0.7, `the warning: ${JSON.stringify(seen.marks)}`);
  assert(seen.log.includes('7 hunt') && /^Bram Tull/.test(seen.radio), `the radio: ${seen.log}, now "${seen.radio}"`);
  await sleep(250);
  await shot('hunted');
  await page.evaluate(() => (navigator.getGamepads = () => []));
  await hold(page, null, 6);
  await page.keyboard.press('KeyR');
  await settle(page, 'drive');
  assert(await page.evaluate(() => window.__fullSlew.race.time < 0), 'R starts a single race again');
  await toTheEnd(page);
  assert.strictEqual(await page.locator('.kit-panel .btn').filter({ hasText: 'Another track' }).count(), 1);

  // ---- leaving, coming back, and the choices are still there
  await page.evaluate(() => (location.hash = '#/'));
  await page.waitForSelector('.hero');
  await open(page);
  at = await state(page);
  assert.deepStrictEqual([at.prefs.last, at.prefs.circuit, at.prefs.craft, at.prefs.camera, await focused()], ['race', 'gloamwood', 'mobula', 'low', 'race'], 'choices are remembered');
  assert.deepStrictEqual(at.prefs.keys.boost, ['KeyX', 'ShiftRight'], 'the keys are remembered');
}, { viewport: { width: 1280, height: 720 }, args: GL, query: '?debug' });
