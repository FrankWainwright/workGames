// Adopting a horse in Hock and Hoof, in the browser: the list, one of them seen close by, a new name, a stall or the
// field, and all of it on a phone. The rules are tested in t-hock-and-hoof-adoption.cjs.
const assert = require('assert');
const { run } = require('./harness.cjs');
const { args, open, button, text, offer } = require('./hock-page.cjs');
const settle = (page) => page.evaluate(() => (go(0.6), look(), Promise.all(document.getAnimations().map((a) => a.finished.catch(() => 0)))));
const fits = async (page, what) => {
  const { width, height } = page.viewportSize();
  for (const b of await page.locator('.kit-btn').all()) {
    const r = await b.boundingBox();
    assert(r.x >= 0 && r.y >= 0 && r.x + r.width <= width + 1 && r.y + r.height <= height + 1, `${what}: a button is off the screen`);
  }
};
const listed = (page) => page.evaluate(() => G.H.Adopt.listed(G.page.yard).map((x) => ({ id: x.id, name: x.name, ride: G.H.Yard.stageOf(x, G.page.yard.day) === 'working' })));

const whole = run('hock-paddock', async (page, { shot }) => {
  await open(page);
  await button(page, 'Open the yard');
  await button(page, 'Adopt');
  assert.strictEqual(await text(page, '.kit-title'), 'Adopt a horse');
  const all = await listed(page);
  assert.deepStrictEqual(await page.$$eval('.hh-offer', (b) => b.map((x) => x.dataset.id)), all.map((x) => x.id));
  assert(/stalls are full/.test(await text(page, '.hh-about')));
  await settle(page);
  await shot('list');
  // each of them can be looked at, one after another
  await page.click('.hh-offer >> nth=0');
  for (const x of all) {
    assert.strictEqual(await text(page, '.kit-title'), x.name);
    assert(await page.evaluate((id) => G.view.actors[0].id === id, x.id), `${x.name} stands there`);
    if (all.indexOf(x) < 3 || !x.ride) {
      await settle(page);
      await shot(`meet-${all.indexOf(x)}`);
    }
    await button(page, 'Next horse');
  }
  await button(page, 'See them all');
  // one to ride: to the field, as there is no stall
  const one = all.find((x) => x.ride);
  await page.click(`.hh-offer[data-id="${one.id}"]`);
  await button(page, `Adopt ${one.name}`);
  await page.fill('.hh-name', 'Figwort');
  await shot('name');
  await page.keyboard.press('Enter');
  assert.strictEqual(await text(page, '.kit-title'), 'Welcome, Figwort');
  await settle(page);
  await shot('welcome');
  await button(page, 'Back to the yard');
  assert.strictEqual(await text(page, '.kit-title'), 'Figwort');
  assert(/Adopted on day 1/.test(await text(page, '.kit-panel')));
  await settle(page);
  await shot('home');
  // one a day
  await button(page, 'Adopt');
  assert(!(await listed(page)).some((x) => x.id === one.id) && /Adopted so far: 1/.test(await text(page, '.hh-about')));
  await page.click('.hh-offer >> nth=0');
  assert(/one horse a day/.test(await text(page, '.kit-panel')) && !(await page.$('.kit-btn:has-text("Adopt ")')));
  // it is still here after the game has been closed, and takes an empty stall
  await page.reload();
  await open(page);
  await button(page, 'Back to the yard');
  await page.evaluate(() => {
    const y = G.page.yard;
    y.horses[0].out = true;
    G.page.open('pewter');
  });
  await page.click('.hh-stall.is-empty');
  assert.strictEqual(await text(page, '.kit-title'), 'Adopt a horse', 'an empty stall leads to the paddock');
  assert(/a stall free/.test(await text(page, '.hh-about')));
  await button(page, 'Back to the yard');
  await page.click('.hh-stall:text-is("Figwort")');
  await page.click('.hh-link:text-is("Bring Figwort in to a stall")');
  await offer(page, 'flat');
  await page.click('.hh-job:has(strong:text-is("Schooling test"))');
  await page.evaluate(() => ((G.prefs.seen = true), go(0.1)));
  assert(await page.evaluate(() => G.G.job.horse.name === 'Figwort' && !!G.view.rig.seat.rider), 'and it is ridden');
}, { args, query: '?debug' });

const phone = run('hock-paddock-phone', async (page, { shot }) => {
  await open(page);
  await button(page, 'Open the yard');
  await fits(page, 'the yard');
  await page.evaluate(() => (G.page.yard.horses[1].out = true));
  await button(page, 'Adopt');
  await settle(page);
  await shot('list');
  await fits(page, 'the list');
  // the last one can be scrolled to
  await page.locator('.hh-offer').last().scrollIntoViewIfNeeded();
  await page.locator('.hh-offer').last().click();
  await settle(page);
  await shot('meet');
  await fits(page, 'one horse');
  const x = (await listed(page)).find((o) => o.ride);
  await button(page, 'See them all');
  await page.click(`.hh-offer[data-id="${x.id}"]`);
  await button(page, `Adopt ${x.name}`);
  await fits(page, 'the name');
  await button(page, 'Bring it home');
  await fits(page, 'the welcome');
  await button(page, 'Back to the yard');
  assert(await page.evaluate((id) => G.page.who.id === id && !G.H.Yard.cannot(G.page.yard, G.page.who, 'flat'), x.id), 'it has the free stall');
  await settle(page);
  await shot('home');
  await fits(page, 'home');
  // and with a field full of horses the buttons are still there, and so are the last of the jobs
  await page.evaluate(() => {
    const y = G.page.yard;
    for (let i = 0; i < 7; i++) y.horses.push({ ...JSON.parse(JSON.stringify(y.horses[1])), id: `f${i}`, name: `Field ${i}`, out: true });
    G.page.open(G.page.who.id);
  });
  await fits(page, 'home, with a full field');
  await page.locator('.hh-link').last().scrollIntoViewIfNeeded();
  assert(await page.evaluate(() => { const r = [...document.querySelectorAll('.hh-link')].pop().getBoundingClientRect(); return document.elementFromPoint(r.left + 5, r.top + r.height / 2).classList.contains('hh-link'); }), 'the rest can be scrolled to');
  await shot('full');
}, { args, query: '?debug', device: 'Pixel 7' });

Promise.all([whole, phone]);
