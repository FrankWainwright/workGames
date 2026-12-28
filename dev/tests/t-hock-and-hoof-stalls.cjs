// Mucking out and the feed room in Hock and Hoof, in the browser: with a real mouse and keys, from practice and from the
// yard, and on a phone. The puzzles themselves are tested in Node, in t-hock-and-hoof-chores.cjs.
const assert = require('assert');
const { run } = require('./harness.cjs');
const { args, open, button, text, horse, offer, tab } = require('./hock-page.cjs');
const settle = (page) => page.evaluate(() => (go(1.6), look(), Promise.all(document.getAnimations().map((a) => a.finished.catch(() => 0)))));
const fits = (page) => page.evaluate(() => [...document.querySelectorAll('.hh-tool, .hh-hint, .hh-now')].filter((b) => b.offsetParent).every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight && r.top >= 0; }));
const at = ([x, y]) => [((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight];
const pieces = (page) => page.evaluate(() => { let n = 0; G.view.scene.traverse(() => n++); return n; });

const muck = run('hock-muck', async (page, { shot }) => {
  await open(page);
  await button(page, 'Practice');
  await tab(page, 'Care', 'Mucking out');
  await shot('practice');
  await button(page, 'Pick up the fork');
  assert.strictEqual(await text(page, '.kit-title'), 'Mucking out', 'the first time explains itself');
  await page.waitForTimeout(400);
  await shot('how');
  await button(page, 'Start');
  await page.evaluate(() => go(0.3));
  // one forkful with the mouse itself
  const p = await page.evaluate(() => { const q = G.play.s.best.path[0]; return { ...q, squares: null }; });
  if (p.turned) await page.click('.hh-tool:has-text("Turn the fork")');
  const [x, y] = await page.evaluate(([f, q]) => new Function(`return (${f})`)()(G.play.spot([q.i + (q.turned ? 1 : 1.5), q.j + (q.turned ? 1.5 : 1)])), [at.toString(), p]);
  await page.mouse.move(x, y);
  await page.evaluate(() => (go(0.1), look()));
  await shot('fork');
  await page.mouse.down();
  await page.mouse.up();
  await page.evaluate(() => (go(0.2), look()));
  await shot('lift');
  assert.strictEqual(await page.evaluate(() => G.play.s.loads.length), 1, 'the mouse lifts a forkful');
  await page.keyboard.press('Digit2');
  assert.strictEqual(await page.evaluate(() => G.play.s.loads.length), 0, 'and a key puts it back');
  await page.evaluate(() => (go(0.5), muckOn(99, false), go(0.5), look()));
  assert(/All clean/.test(await text(page, '.hh-now')), await text(page, '.hh-now'));
  await shot('clean');
  await page.evaluate(() => muckOn(0));
  await settle(page);
  await shot('done');
  assert(/it can be done in/.test(await text(page, '.kit-panel')));
  const busy = await pieces(page);
  await button(page, 'Another stall');
  await page.evaluate(() => (go(0.3), look()));
  assert(await page.evaluate(() => G.play.s.dirty() > 10 && G.play.s.stage === 'fork'), 'another stall');
  await page.evaluate(() => ((G.prefs.seen = true), G.begin('ring', { free: true }), go(0.3)));
  assert((await pieces(page)) < busy, 'nothing is left standing in the yard');
}, { args, query: '?debug' });

const feed = run('hock-feed', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => Object.assign(G.prefs, { seenFeed: true, seenMuck: true }));
  await button(page, 'Open the yard');
  await page.click('.hh-stall:text-is("Bracken")');
  await offer(page, 'feed');
  await page.click('.hh-job:has(strong:text-is("Feed room"))');
  await page.evaluate(() => (go(0.4), look()));
  await shot('card');
  const { hates, loves } = await page.evaluate(() => ({ hates: G.play.s.card.hates, loves: G.play.s.card.loves }));
  // a scoop from its bin, with the mouse, and one by its button
  const [x, y] = await page.evaluate(([f, id]) => new Function(`return (${f})`)()(G.play.spot(id)), [at.toString(), loves]);
  await page.mouse.click(x, y);
  await page.evaluate(() => (go(0.2), look()));
  await shot('scoop');
  await page.evaluate(() => (go(0.6), look()));
  assert(/loves/.test(await text(page, '.hh-marks')), 'and what it thinks of that');
  assert(await page.evaluate((id) => document.querySelector(`[data-feed="${id}"] .is-loves`), loves), 'which its button remembers');
  if (hates.length) {
    await page.click(`[data-feed="${hates[0]}"]`);
    await page.evaluate(() => (go(0.8), look()));
    await shot('hates');
    assert(/will not touch/.test(await text(page, '.hh-marks')));
  }
  const heavy = await page.evaluate(() => G.play.tilt);
  await page.keyboard.press('Backspace');
  await page.evaluate(() => go(1));
  assert((await page.evaluate(() => G.play.tilt)) >= heavy, 'the scales move with it');
  await page.evaluate(() => (feedOn(1), go(0.3), look()));
  await shot('next');
  assert(/2 of 3/.test(await text(page, '.hh-now')));
  await page.evaluate(() => feedOn());
  await settle(page);
  await shot('done');
  assert(/3 of 3/.test(await text(page, '.kit-panel')));
  await button(page, 'Back to the yard');
  const x1 = await horse(page, 'bracken');
  assert(x1.fed > 0.9 && x1.tried.includes(loves), JSON.stringify([x1.fed, x1.tried]));
  assert((await horse(page, 'pewter')).fed > 0.9, 'the neighbours were fed as well');
  assert(await page.evaluate(() => G.page.yard.done.length === 1 && G.H.Yard.left(G.page.yard) === 3), 'and the day is still whole');
  // then the bed
  await offer(page, 'muck');
  await shot('jobs');
  await page.click('.hh-job:has(strong:text-is("Muck out"))');
  await page.evaluate(() => (go(0.4), muckOn()));
  await settle(page);
  await button(page, 'Back to the yard');
  assert((await horse(page, 'bracken')).bed > 0.9);
}, { args, query: '?debug' });

const phone = run('hock-chores-phone', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => Object.assign(G.prefs, { seenFeed: true, seenMuck: true }));
  await button(page, 'Practice');
  await tab(page, 'Care', 'Feed room');
  await shot('practice');
  await button(page, 'Pick up the scoop');
  await page.evaluate(() => (go(0.5), look()));
  assert(await fits(page), 'the buttons fit');
  await shot('feed');
  await page.tap('[data-feed="oats"]');
  assert.strictEqual(await page.evaluate(() => G.play.s.bucket.join()), 'oats');
  await page.evaluate(() => feedOn());
  await settle(page);
  assert(await page.evaluate(() => G.mode === 'over'));
  await button(page, 'Something else');
  await tab(page, 'Care', 'Mucking out');
  await button(page, 'Pick up the fork');
  await page.evaluate(() => (go(0.4), look()));
  assert(await fits(page));
  assert(await page.evaluate(() => [[0, 0], [11, 0], [0, 8], [11, 8]].every((c) => G.play.spot(c).every((v) => Math.abs(v) < 1))), 'the whole stall is on the screen');
  await page.evaluate(() => (muckOn(2, false), look()));
  await shot('muck');
  await page.evaluate(() => muckOn());
  await settle(page);
  await shot('done');
}, { args, query: '?debug', device: 'Pixel 7' });

Promise.all([muck, feed, phone]);
