// Plaiting and clipping in Hock and Hoof, in the browser: with a real mouse and keys, from practice and from the yard, what
// stays on the horse afterwards, the turnout class, and a phone. The rules are tested in t-hock-and-hoof-turnout.cjs.
const assert = require('assert');
const { run } = require('./harness.cjs');
const { args, open, button, text, horse, offer, tab } = require('./hock-page.cjs');
const settle = (page) => page.evaluate(() => (go(2), look(), Promise.all(document.getAnimations().map((a) => a.finished.catch(() => 0)))));
const fits = (page) => page.evaluate(() => [...document.querySelectorAll('.hh-tool, .hh-hint, .hh-now')].filter((b) => b.offsetParent).every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight && r.top >= 0; }));
const at = ([x, y]) => [((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight];
const place = (page, what) => page.evaluate(([f, w]) => new Function(`return (${f})`)()(G.play.spot(w)), [at.toString(), what]);
const job = (page, name) => page.click(`.hh-job:has(strong:text-is("${name}"))`);
const stall = (page, name) => page.click(`.hh-stall:text-is("${name}")`);
const pieces = (page) => page.evaluate(() => { let n = 0; G.view.scene.traverse(() => n++); return n; });

const plait = run('hock-plait', async (page, { shot }) => {
  await open(page);
  await button(page, 'Practice');
  await tab(page, 'Care', 'Plaiting');
  await button(page, 'Start plaiting');
  assert.strictEqual(await text(page, '.kit-title'), 'Plaiting', 'the first time explains itself');
  await page.waitForTimeout(400);
  await shot('how');
  await button(page, 'Start');
  await page.evaluate(() => (go(0.6), look()));
  await shot('start');
  // one crossing with the mouse, one with a key, and the wrong key
  await page.mouse.move(...(await place(page, 1)));
  await page.mouse.down();
  await page.evaluate(() => (go(0.8), look()));
  assert(await page.evaluate(() => G.play.s.held === 1 && G.play.s.tight > 0.3));
  await page.mouse.up();
  assert.strictEqual(await page.evaluate(() => G.play.s.now.rows.length), 1);
  await page.keyboard.down('ArrowLeft');
  await page.evaluate(() => (go(0.6), look()));
  await shot('pull');
  await page.keyboard.up('ArrowLeft');
  assert.strictEqual(await page.evaluate(() => G.play.s.now.rows.length), 2);
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.up('ArrowLeft');
  await page.evaluate(() => (go(0.1), look()));
  assert(/Wrong strand/.test(await text(page, '.hh-marks')));
  assert.strictEqual(await page.evaluate(() => G.play.s.now.rows.length), 1, 'which undoes one');
  await page.evaluate(() => (plaitOn(5), go(1.4), look()));
  assert(/Plait 6 of 9/.test(await text(page, '.hh-now')));
  await shot('five');
  await page.evaluate(() => plaitOn());
  await settle(page);
  await shot('done');
  assert(/9 of 9/.test(await text(page, '.kit-panel')));
  // the same game again starts with loose hair, and leaves nothing behind
  await button(page, 'Again');
  await page.evaluate(() => (go(0.4), look()));
  assert.strictEqual(await page.evaluate(() => G.play.s.count()), 0);
  await page.evaluate(() => ((G.prefs.seen = true), G.begin('ring', { free: true }), go(0.3)));
  const left = await page.evaluate(() => [...G.view.rig.locks.mane].filter((g) => g.pull || g.thin === 0).length);
  assert.strictEqual(left, 0, 'the mane hangs loose again');
  assert.strictEqual(await page.locator('.hh-tight').count(), 0);
}, { args, query: '?debug' });

const clip = run('hock-clip', async (page, { shot }) => {
  await open(page);
  await button(page, 'Practice');
  await tab(page, 'Care', 'Clipping');
  await button(page, 'Pick up the chalk');
  await page.waitForTimeout(400);
  await shot('how');
  await button(page, 'Start');
  await page.evaluate(() => (go(0.5), look()));
  assert(await page.locator('.hh-tool:has-text("Next: clippers")').isDisabled());
  const start = await pieces(page);
  // a stencil with the mouse, and then a shape by hand
  await page.click('.hh-tool:has-text("Heart")');
  await page.mouse.click(...(await place(page, [-0.12, 1.22])));
  await page.evaluate(() => (go(0.1), look()));
  const heart = await page.evaluate(() => G.play.s.size());
  assert(heart > 150, `${heart} squares`);
  await page.click('.hh-tool:has-text("By hand")');
  const ring = [];
  for (let i = 0; i <= 14; i++) ring.push(await place(page, [0.52 + 0.1 * Math.cos((i / 14) * 6.1), 1.24 + 0.13 * Math.sin((i / 14) * 6.1)]));
  await page.mouse.move(...ring[0]);
  await page.mouse.down();
  await page.evaluate(() => go(0.02));
  for (const p of ring) {
    await page.mouse.move(...p);
    await page.evaluate(() => go(0.03));
  }
  await page.evaluate(() => look());
  await shot('chalk');
  await page.mouse.up();
  await page.evaluate(() => (go(0.1), look()));
  assert((await page.evaluate(() => G.play.s.size())) > heart + 40, 'and what is inside the line is part of it');
  await page.keyboard.press('Digit4');
  assert.strictEqual(await page.evaluate(() => G.play.s.stage), 'clip');
  await page.evaluate(() => (go(0.2), clipOn(0.5), go(0.1), look()));
  await shot('half');
  assert(/% of the pattern done/.test(await text(page, '.hh-now')));
  await page.evaluate(() => (clipOn(), G.play.s.stage === 'clip' && tap('Digit4')));
  await settle(page);
  await shot('done');
  assert(await page.evaluate(() => G.play.s.quality() > 0.85), String(await page.evaluate(() => [G.play.s.quality(), G.play.s.done(), G.play.s.spill()])));
  await button(page, 'Another pattern');
  await page.evaluate(() => (go(0.3), look()));
  assert(await page.evaluate(() => G.play.s.size() === 0 && G.play.data.every((v, i) => i % 4 !== 3 || v === 255)), 'a whole coat again');
  assert.strictEqual(await pieces(page), start);
}, { args, query: '?debug' });

const yard = run('hock-turnout', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => {
    Object.assign(G.prefs, { seen: true, seenPlait: true, seenClip: true, seenGroom: true, seenMane: true });
    Object.assign(G.page.yard.horses[0], { tangle: 0.05, mud: 0.1, shine: 0.7 });
  });
  await button(page, 'Open the yard');
  await stall(page, 'Bracken');
  await offer(page, 'plait');
  await shot('jobs');
  await job(page, 'Plait the mane');
  await page.evaluate(() => (go(0.4), plaitOn()));
  await settle(page);
  await button(page, 'Back to the yard');
  assert((await horse(page, 'bracken')).plait > 0.9);
  await offer(page, 'clip');
  await job(page, 'Clip a pattern');
  await page.evaluate(() => {
    go(0.4);
    for (const side of [0, 1]) {
      G.play.take('star');
      const p = G.play.spot([-0.1, 1.2]);
      G.play.pointer('down', ...p);
      G.play.pointer('up', ...p);
      if (!side) G.play.turn();
      go(0.1);
    }
    tap('Digit4');
    clipOn();
    G.play.turn();
    go(0.1);
    clipOn();
    if (G.play.s.stage === 'clip') tap('Digit4');
  });
  await settle(page);
  await shot('stars');
  await button(page, 'Back to the yard');
  const x = await horse(page, 'bracken');
  assert(x.clip && x.clip.q > 0.8 && x.clip.mask.length > 100, JSON.stringify(x.clip));
  assert(await page.evaluate(() => G.H.Yard.left(G.page.yard) === 3), 'and the day is still whole');
  await page.evaluate(() => (go(0.5), look()));
  await shot('stall');
  // ridden, it wears both
  await offer(page, 'flat');
  await job(page, 'Schooling test');
  await page.evaluate(() => {
    G.view.camera = 'behind';
    rideOn(6);
    G.view.orbit = { far: 4.4, up: 1.7, turn: 1.5, side: 0.2 };
    go(0.1);
    look();
  });
  await shot('ridden');
  assert(await page.evaluate(() => G.view.rig.locks.mane.every((g) => g.thin === 0) && G.view.rig.mud.image.data.some((v, i) => i % 4 === 3 && v < 40)), 'plaits and stars go along');
  // another horse has neither
  await page.evaluate(() => (G.pause(), go(0.1)));
  await button(page, 'Back to the yard');
  await stall(page, 'Pewter');
  await offer(page, 'flat');
  await job(page, 'Schooling test');
  await page.evaluate(() => go(0.5));
  assert(await page.evaluate(() => G.view.rig.locks.mane.every((g) => g.thin === undefined) && !G.view.rig.mud.image.data.some((v, i) => i % 4 === 3 && v < 255)), 'and only on that horse');
  await page.evaluate(() => (G.pause(), go(0.1)));
  await button(page, 'Back to the yard');
  // a show: the judge can be shown a plaited mane
  await page.evaluate(() => {
    const { yard } = G.page;
    while (!G.H.Yard.isShow(yard.day)) G.H.Yard.endDay(yard);
    Object.assign(yard.horses[0], { tangle: 0.05, plait: 0 });
    G.page.open('bracken');
  });
  await button(page, 'Take Bracken');
  assert(/Plait the mane/.test(await text(page, '.kit-panel')), 'one of the things to do before the judge comes');
  await shot('class');
  const would = +(await text(page, '.kit-panel')).match(/would get (\d+)%/)[1];
  await button(page, 'Plait the mane');
  await page.evaluate(() => (go(0.3), plaitOn()));
  await settle(page);
  await button(page, 'Back to the class');
  const now = await text(page, '.kit-panel');
  assert(+now.match(/would get (\d+)%/)[1] >= Math.min(100, would + 5), 'and it counts');
  assert(!/Comb mane/.test(now) && !/Plait the mane/.test(now), 'no comb after that');
}, { args, query: '?debug' });

const phone = run('hock-salon-phone', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => Object.assign(G.prefs, { seenPlait: true, seenClip: true }));
  await button(page, 'Practice');
  await tab(page, 'Care', 'Plaiting');
  await button(page, 'Start plaiting');
  await page.evaluate(() => (go(0.5), look()));
  assert(await fits(page), 'the buttons fit');
  assert(await page.evaluate(() => [-1, 1].every((s) => Math.abs(G.play.spot(s)[0]) < 1)), 'there is room to press on both sides');
  await page.evaluate(() => (plaitOn(2), go(1.2), look()));
  await shot('plait');
  await page.evaluate(() => plaitOn());
  await settle(page);
  await shot('plaited');
  await button(page, 'Something else');
  await tab(page, 'Care', 'Clipping');
  await button(page, 'Pick up the chalk');
  await page.evaluate(() => (go(0.4), G.play.take('trace'), G.play.pointer('down', ...G.play.spot([0, 1.1])), look()));
  assert(await fits(page));
  await shot('trace');
  await page.evaluate(() => (G.play.pointer('up', ...G.play.spot([0, 1.1])), tap('Digit4'), clipOn(), G.play.s.stage === 'clip' && tap('Digit4')));
  await settle(page);
  await shot('clipped');
}, { args, query: '?debug', device: 'Pixel 7' });

Promise.all([plait, clip, yard, phone]);
