// The Chase of Hock and Hoof, in the browser: from practice and as a job of the yard, riding off the tracks, finding a place
// and a shoe, the map, going home, what is kept, and a phone.
const assert = require('assert');
const { run } = require('./harness.cjs');
const { args, open, button, text, saved, practice, horse, offer } = require('./hock-page.cjs');

run('hock-roam', async (page, { shot }) => {
  await open(page);
  await practice(page, 'Honey');
  await page.click('.hh-tab:text-is("The Chase")');
  assert(/0 of 16 places and 0 of 24 lost shoes/.test(await text(page, '.hh-horse')));
  await page.evaluate(() => look());
  await shot('practice');
  await button(page, 'Ride out');
  assert.strictEqual(await text(page, '.kit-title'), 'The Chase', 'the first ride explains itself');
  await button(page, 'Ride');
  await page.evaluate(() => G.begin('chase', { seed: 4 }));
  assert(await page.evaluate(() => !G.view.arena.group.visible && G.view.ground !== undefined), 'the ring is put away');
  assert((await page.evaluate(() => colours())) > 25);

  // straight across the grass, where no track goes
  const off = await page.evaluate(() => {
    const { land } = G.play;
    const from = { ...G.view.horse.at };
    const goal = { x: from.x + 40, z: from.z - 60 };
    const took = roamTo(goal, { near: 5, secs: 60 });
    return { took, lane: land.lane(G.view.horse.at.x, G.view.horse.at.z), far: G.play.out.far };
  });
  assert(off.took > 0 && off.far > 50, `she can ride where she likes: ${JSON.stringify(off)}`);

  // the map: M opens and closes it, and a place that is not known yet is shown the way to
  await page.keyboard.press('KeyM');
  assert.strictEqual(await page.evaluate(() => G.mode), 'paused');
  await page.keyboard.press('KeyM');
  assert.strictEqual(await page.evaluate(() => G.mode), 'ride', 'M closes it again');
  await page.click('.hh-map');
  await page.waitForTimeout(400); // it fades in
  await shot('map');
  await button(page, 'Somewhere new');
  const target = await page.evaluate(() => (go(0.8), G.play.target));
  assert(target && target !== 'yard', 'it leads somewhere');
  await page.evaluate(() => look());
  assert.strictEqual(await text(page, '.hh-flag b'), 'Somewhere new', 'and does not say where');
  await shot('flag');
  const found = await page.evaluate((id) => ({ took: roamTo(id, { near: 3, secs: 150 }), at: [...G.play.out.places], target: G.play.target, pops: document.querySelector('.hh-marks').textContent, name: G.play.land.places.find((p) => p.id === id).name }), target);
  assert(found.at.includes(target) && found.target === null && found.pops.includes(found.name), `found: ${JSON.stringify(found)}`);
  await page.evaluate(() => (go(0.4), look()));
  await shot('place');
  assert.deepStrictEqual((await saved(page, 'chase')).places, [target], 'and kept at once');

  // beside the tower, facing away from it: Space held shows all of it, let go it is the ride again
  const tower = await page.evaluate(() => {
    const p = G.play.land.places.find((q) => q.id === 'tower');
    G.begin('chase', { seed: 4, at: { x: p.x + 18, z: p.z - 12, h: 0.6 } });
    go(0.4);
    const was = aimed(p);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    go(4);
    look();
    const cam = G.view.three;
    const at = (up) => cam.position.clone().set(p.x, G.view.ground(p.x, p.z) + up, p.z).project(cam).y;
    return { was, now: aimed(p), foot: at(0), top: at(78), name: document.querySelector('.hh-now strong').textContent };
  });
  assert(tower.was > 60 && tower.now < 2, `the camera turns to it and stays there: ${JSON.stringify(tower)}`);
  assert(tower.foot > -1 && tower.top < 0.97 && tower.top > 0.5, `from its foot to its top: ${JSON.stringify(tower)}`);
  assert.strictEqual(tower.name, 'Pye Green Tower');
  await shot('tower');
  const back = await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    go(1);
    look();
    return { off: aimed(G.play.land.places.find((q) => q.id === 'tower')), fov: G.view.three.fov, marks: document.querySelector('.hh-marks').textContent, looking: !!document.querySelector('.is-looking') };
  });
  assert(back.off > 60 && back.fov < 48 && !back.looking && !/Nothing/.test(back.marks), `and back: ${JSON.stringify(back)}`);

  // a lost shoe
  const shoe = await page.evaluate(() => {
    const { land } = G.play;
    const { x, z } = land.shoes[4]; // out in a field, 27 m from a track
    const e = land.points.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
    G.begin('chase', { seed: 4, at: { x: e.x, z: e.z, h: Math.atan2(-(z - e.z), x - e.x) } });
    const took = roamTo({ x, z }, { near: 3, pace: 2, secs: 40 });
    go(0.5);
    return { took, shoes: [...G.play.out.shoes], places: G.play.out.places.size };
  });
  assert.deepStrictEqual(shoe.shoes, [4], `a shoe: ${JSON.stringify(shoe)}`);
  assert.strictEqual(shoe.places, 2, 'what was found is still there on the next ride');

  // jump something, in canter
  const jumped = await page.evaluate(() => {
    const { land } = G.play;
    for (const l of land.logs.slice(0, 12)) {
      const h = l.turn === undefined ? l.h : l.turn;
      G.begin('chase', { seed: 4, at: { x: l.x - Math.cos(h) * 26, z: l.z + Math.sin(h) * 26, h } });
      roamTo({ x: l.x + Math.cos(h) * 12, z: l.z - Math.sin(h) * 12 }, { near: 4, secs: 14 });
      if (G.play.out.jumped.size) return G.play.out.jumped.size;
    }
    return 0;
  });
  assert(jumped > 0, 'a log is jumped');

  // home, and put away with Enter
  const home = await page.evaluate(() => {
    const { land } = G.play;
    const yard = land.places.find((p) => p.home);
    G.begin('chase', { seed: 4, at: { x: yard.x + 30, z: yard.z + 40, h: 1 } });
    go(0.2);
    tap('Enter');
    go(0.2);
    const early = G.mode;
    roamTo({ x: yard.x + 110, z: yard.z + 130 }, { near: 8, secs: 60 });
    roamTo('yard', { near: 36, secs: 90 });
    go(0.2);
    tap('Enter');
    go(2);
    look();
    return [early, G.mode].join();
  });
  assert.strictEqual(home, 'ride,over', 'Enter at the yard ends it, but not before she has been anywhere');
  await page.waitForTimeout(400);
  await shot('sheet');
  assert(/In all, 2 of 16 places and 1 of 24/.test(await text(page, '.hh-sheet')));
  await button(page, 'Change horse or ride');
  assert(await page.evaluate(() => G.view.arena.group.visible && G.view.ground === undefined), 'back in the ring');
}, { args, query: '?debug' });

run('hock-roam-job', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => ((G.prefs.seenChase = true), G.G.savePrefs()));
  await button(page, 'Open the yard');
  await page.click('.hh-stall:text-is("Bracken")');
  const was = await page.evaluate(() => ({ ...G.page.find('bracken') }));
  await offer(page, 'chase');
  await page.click('.hh-job:has(strong:text-is("Ride the Chase"))');
  await page.evaluate(() => (roamTo('coppice', { secs: 100 }), G.pause()));
  await button(page, 'End the ride here');
  await page.evaluate(() => (go(2), look()));
  assert(/Fitness.*\+\d/.test(await text(page, '.hh-gains')), 'a ride on the Chase does the horse good, wherever it ends');
  await page.waitForTimeout(400);
  await shot('job');
  await button(page, 'Back to the yard');
  const now = await horse(page, 'bracken');
  assert(now.fitness > was.fitness && now.mud > was.mud, JSON.stringify([was, now]));
  await page.evaluate(() => (go(0.2), look()));
  assert(await page.evaluate(() => G.view.arena.group.visible && G.view.actors.length === 3));
  await shot('yard');
}, { args, query: '?debug' });

run('hock-roam-phone', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => ((G.prefs.seenChase = true), G.begin('chase', { seed: 4 }), go(1), look()));
  for (const [width, height] of [[820, 1180], [915, 412], [360, 640], [412, 839]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const at = await page.evaluate(() => {
      go(0.1);
      const map = document.querySelector('.hh-map').getBoundingClientRect();
      const hit = document.elementFromPoint(map.left + map.width / 2, map.top + map.height / 2);
      const over = [...document.querySelectorAll('.hh-touch button')].filter((b) => {
        const r = b.getBoundingClientRect();
        return b.offsetParent && r.left < map.right && r.right > map.left && r.top < map.bottom && r.bottom > map.top;
      });
      return { hit: !!hit.closest('.hh-map'), over: over.map((b) => b.textContent), wide: document.documentElement.scrollWidth <= innerWidth };
    });
    assert(at.hit && !at.over.length && at.wide, `${width} by ${height}: the map can be pressed: ${JSON.stringify(at)}`);
  }
  await page.tap('.hh-map');
  await page.waitForTimeout(400);
  await page.evaluate(() => look());
  await shot('map');
  const box = await page.evaluate(() => {
    const panel = document.querySelector('.kit-panel');
    return { cut: panel.scrollHeight - panel.clientHeight, low: panel.getBoundingClientRect().bottom - innerHeight };
  });
  assert(box.cut < 2 && box.low <= 0, `the whole map fits: ${JSON.stringify(box)}`);
  await button(page, 'Ride on');
  assert.strictEqual(await page.evaluate(() => G.mode), 'ride');
}, { args, query: '?debug', device: 'Pixel 7' });
