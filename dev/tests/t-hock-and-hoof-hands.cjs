// Combing a mane and shoeing a foot in Hock and Hoof, in the browser: with a real mouse, from practice and from the yard,
// and with a finger on a phone. The knacks themselves are tested in Node, in t-hock-and-hoof-care.cjs.
const assert = require('assert');
const { run } = require('./harness.cjs');
const { args, open, button, text, horse, offer } = require('./hock-page.cjs');
const settle = (page) => page.evaluate(() => (go(1.6), look(), Promise.all(document.getAnimations().map((a) => a.finished))));
/** Every button at the foot of the screen can be reached and pressed, and the hint is on the screen. */
const fits = (page) => page.evaluate(() => [...document.querySelectorAll('.hh-tool, .hh-hint')].filter((b) => b.offsetParent).every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));

const smith = run('hock-farrier', async (page, { shot }) => {
  await open(page);
  await button(page, 'Practice');
  await page.click('.hh-tab:text-is("Farrier")');
  assert(/apron/i.test(await text(page, '.kit-panel')));
  await shot('practice');
  const feet = () => page.evaluate(() => G.page.find('pewter').feet);
  const was = await feet();
  await button(page, 'Put on the apron');
  assert.strictEqual(await text(page, '.kit-title'), 'The farrier', 'the first time explains itself');
  await button(page, 'Start');
  await page.evaluate(() => go(0.3));
  // one lump with the mouse itself
  const lump = await page.evaluate(() => {
    const c = G.play.s.clods[1];
    return [c.y - 0.2, c.y + 0.2].map((y) => G.play.spot([c.x, y])).map(([x, y]) => [((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight]);
  });
  for (let k = 0; k < 6; k++) {
    await page.mouse.move(...lump[0]);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) {
      await page.mouse.move(lump[0][0], lump[0][1] + ((lump[1][1] - lump[0][1]) * i) / 6);
      await page.evaluate(() => G.step(1 / 60, false));
    }
    await page.mouse.up();
  }
  assert(await page.evaluate(() => G.play.s.clods[1].left <= 0), 'the mouse picks it out');
  await page.evaluate(() => shoeOn('trim'));
  assert.strictEqual(await page.evaluate(() => G.play.s.stage), 'trim', 'a clean foot leads on to the rasp');
  await page.evaluate(() => look());
  await shot('rasp');
  await page.evaluate(() => shoeOn('fit'));
  await page.evaluate(() => (go(0.4), look()));
  await shot('anvil');
  // the fire, by its button and by its key
  await page.evaluate(() => (G.play.s.heat = 0.1));
  await page.click('.hh-tool:has-text("Back in the fire")');
  assert(await page.evaluate(() => G.play.s.fire > 0));
  await page.evaluate(() => go(2));
  assert(await page.evaluate(() => G.play.s.heat > 0.9));
  await page.evaluate(() => shoeOn('nail'));
  assert(await page.evaluate(() => G.play.s.fits() === 1), 'and the shoe fits');
  // a nail by the space bar
  const nailed = await page.evaluate(() => {
    const { s } = G.play;
    for (let i = 0; i < 900 && s.at < 1; i++) {
      G.step(1 / 60, false);
      if (Math.abs(s.lean()) < 0.06) G.play.key('Space');
    }
    return s.at;
  });
  assert.strictEqual(nailed, 1);
  await page.evaluate(() => (go(0.3), look()));
  await shot('nails');
  await page.evaluate(() => shoeOn());
  await settle(page);
  await shot('done');
  assert(await page.evaluate(() => G.mode === 'over'));
  assert(/farrier did the other three|flinched/.test(await text(page, '.kit-panel')));
  assert.strictEqual(await feet(), was, 'practice changes nothing at home');
  // the next foot is another one, and the stage is cleared up when she leaves
  const first = await page.evaluate(() => G.play.foot);
  await button(page, 'Another foot');
  await page.evaluate(() => (go(0.3), look()));
  assert(await page.evaluate((f) => G.play.foot === (f + 1) % 4 && G.play.s.stage === 'pick', first));
  const pieces = () => page.evaluate(() => { let n = 0; G.view.scene.traverse(() => n++); return n; });
  const busy = await pieces();
  await page.evaluate(() => ((G.prefs.seen = true), G.begin('ring', { free: true }), go(0.3)));
  assert((await pieces()) < busy, 'nothing is left hanging in the air');
  assert(await page.evaluate(() => G.rider && !document.querySelector('.hh-bench').children.length));
}, { args, query: '?debug' });

const yard = run('hock-care', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => (Object.assign(G.prefs, { seenFarrier: true, seenMane: true }), Object.assign(G.page.yard.horses[0], { feet: 0.2, tangle: 0.85 })));
  await button(page, 'Open the yard');
  await page.click('.hh-stall:text-is("Bracken")');
  await offer(page, 'farrier');
  await shot('jobs');
  assert(/worn thin/.test(await text(page, '.hh-job:has(strong:text-is("The farrier"))')));
  await page.click('.hh-job:has(strong:text-is("The farrier"))');
  await page.evaluate(() => (go(0.3), shoeOn()));
  await settle(page);
  assert(/Feet/.test(await text(page, '.hh-gains')), 'the yard says what it did');
  await button(page, 'Back to the yard');
  let x = await horse(page, 'bracken');
  assert(x.feet > 0.8 && x.shod === 1, JSON.stringify(x));
  await offer(page, 'mane');
  await page.click('.hh-job:has(strong:text-is("Mane and tail"))');
  await page.evaluate(() => (go(0.5), combOn()));
  await page.evaluate(() => (go(0.2), look()));
  await shot('mane');
  // the tail by its key, and stop half way: what was combed counts
  await page.keyboard.press('Digit2');
  await page.evaluate(() => go(1));
  assert.strictEqual(await page.evaluate(() => G.play.part), 'tail');
  await page.evaluate(() => look());
  await shot('tail');
  await page.keyboard.press('Digit3');
  await settle(page);
  await shot('combed');
  await button(page, 'Back to the yard');
  x = await horse(page, 'bracken');
  assert(x.tangle > 0.02 && x.tangle < 0.6, `half the knots are out: ${x.tangle}`);
  assert(await page.evaluate(() => G.page.yard.done.length === 2));
  await offer(page, 'farrier');
  assert(await page.evaluate(() => [...document.querySelectorAll('.hh-job')].find((b) => /farrier/.test(b.textContent)).disabled), 'new shoes need no farrier');
}, { args, query: '?debug' });

const phone = run('hock-hands-phone', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => Object.assign(G.prefs, { seenFarrier: true, seenMane: true }));
  await button(page, 'Practice');
  await page.click('.hh-tab:text-is("Mane")');
  await shot('practice');
  await button(page, 'Pick up the comb');
  await page.evaluate(() => (go(0.5), look()));
  assert(await fits(page), 'the buttons fit');
  await shot('mane');
  assert(await page.evaluate(() => document.querySelector('.hh-touch').hidden), 'no reins in the way');
  // a finger: down on a lock, along it, and up
  const before = await page.evaluate(() => G.play.c.left());
  await page.evaluate(() => combOn());
  assert((await page.evaluate(() => G.play.c.left())) < before * 0.7);
  await page.evaluate(() => G.play.leave && G.G.practice());
  await page.click('.hh-tab:text-is("Farrier")');
  await button(page, 'Put on the apron');
  for (const stage of ['pick', 'trim', 'fit', 'nail']) {
    await page.evaluate(() => (go(0.4), look()));
    assert(await fits(page), `everything fits: ${stage}`);
    assert(await page.evaluate(() => [-1, 1].every((u) => Math.abs(G.play.spot(G.play.s.outline(u * 0.6))[0]) < 0.95)), `the foot is on the screen: ${stage}`);
    await shot(stage);
    await page.evaluate((s) => (shoeOn({ pick: 'trim', trim: 'fit', fit: 'nail', nail: 'done' }[s])), stage);
  }
  await settle(page);
  await shot('done');
}, { args, query: '?debug', device: 'Pixel 7' });

Promise.all([smith, yard, phone]);
