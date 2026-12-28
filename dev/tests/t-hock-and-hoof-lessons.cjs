// Leading a youngster out and teaching tricks in Hock and Hoof, in the browser: from practice and from the yard, with keys
// and with a finger on a phone. The knacks themselves are tested in Node, in t-hock-and-hoof-teaching.cjs.
const assert = require('assert');
const { run } = require('./harness.cjs');
const { args, open, button, text, horse, offer, tab } = require('./hock-page.cjs');
const settle = (page) => page.evaluate(() => (go(1.6), look(), Promise.all(document.getAnimations().map((a) => a.finished.catch(() => 0)))));
const fits = (page) => page.evaluate(() => [...document.querySelectorAll('.hh-tool, .hh-hint, .hh-tight')].filter((b) => b.offsetParent).every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }));
const job = (page, name) => page.click(`.kit-panel button:has(strong:text-is("${name}"))`);
const stall = (page, name) => page.click(`.hh-stall:has-text("${name}")`);

const lead = run('hock-leading', async (page, { shot }) => {
  await open(page);
  await button(page, 'Practice');
  await tab(page, 'Teaching', 'Leading');
  assert(/yearling/.test(await text(page, '.kit-panel')));
  await shot('practice');
  await button(page, 'Take the rope');
  assert.strictEqual(await text(page, '.kit-title'), 'Leading it out', 'the first time explains itself');
  await shot('how');
  await button(page, 'Start');
  await page.evaluate(() => (go(0.3), look()));
  assert(await page.evaluate(() => G.play.s.things.length === 4 && !G.play.s.met && G.view.actors[0].rig.age < 2), 'a yearling, and four things');
  // the walk button, held with the mouse
  const from = await page.evaluate(() => G.view.horse.at.x);
  await page.hover('.hh-tool:has-text("Walk on")');
  await page.mouse.down();
  await page.evaluate(() => go(2));
  await page.mouse.up();
  assert((await page.evaluate(() => G.view.horse.at.x)) > from + 1, 'the button leads it on');
  await page.evaluate(() => go(1.5));
  assert(await page.evaluate(() => G.view.horse.speed < 0.1), 'and it stops when she does');
  await page.evaluate(() => (leadOn(1), look()));
  assert.strictEqual(await page.evaluate(() => G.play.s.met), 1);
  await page.waitForTimeout(400);
  await shot('met');
  // a gust
  await page.evaluate(() => {
    for (let i = 0; i < 2000 && G.play.s.wind < 0.9; i++) G.step(1 / 60, false);
    look();
  });
  await shot('wind');
  // pushed at something it is afraid of, it plants its feet or runs, and nothing breaks
  await page.evaluate(() => {
    const { s } = G.play;
    const t = s.things.find((q) => !q.done && q.how === 'touch') || s.things.find((q) => !q.done);
    const { START } = G.H.Leading;
    const h = Math.atan2(-(t.z - START.z), t.x - START.x);
    G.view.horse.place(t.x - Math.cos(h) * 5, t.z + Math.sin(h) * 5, h);
    [s.you.x, s.you.z] = s.place(0.4, 0.8);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp' }));
    for (let i = 0; i < 900 && !s.plants && !s.spooks; i++) G.step(1 / 60, false);
    look();
  });
  assert(await page.evaluate(() => G.play.s.plants + G.play.s.spooks > 0), 'it says no');
  await shot('no');
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp' }));
    go(4);
    leadOn();
  });
  await settle(page);
  assert(/4 of 4 met/.test(await text(page, '.kit-panel')), await text(page, '.kit-panel'));
  await page.waitForTimeout(300);
  await shot('result');
  // again: another ring, with nothing left over from the last one
  const count = () => page.evaluate(() => G.view.scene.children.length);
  await button(page, 'Again');
  await page.evaluate(() => go(0.2));
  const once = await count();
  await page.evaluate(() => (G.pause(), go(0.1)));
  await button(page, 'Stop');
  await tab(page, 'Teaching', 'Leading');
  await button(page, 'Take the rope');
  await page.evaluate(() => go(0.2));
  assert.strictEqual(await count(), once, 'nothing is left lying about');
}, { args, query: '?debug' });

const tricks = run('hock-tricks', async (page, { shot }) => {
  await open(page);
  await button(page, 'Practice');
  await tab(page, 'Teaching', 'Tricks');
  await shot('practice');
  await button(page, 'Fill a pocket with carrots');
  await button(page, 'Start');
  await page.evaluate(() => (go(0.3), look()));
  await page.waitForTimeout(400);
  await shot('choose');
  await page.click('.hh-tool:has-text("Bow")');
  // no yes to anything else
  await page.evaluate(() => {
    for (let i = 0; i < 6000 && !(G.play.s.offer && G.play.s.offer.right && G.play.s.offer.part === 'top'); i++) G.step(1 / 60, false);
    look();
  });
  await shot('offer');
  await page.click('.hh-tool:has-text("Yes!")');
  assert(await page.evaluate(() => G.play.s.known > 0 && G.play.s.treats === 7), 'yes, and a piece of carrot');
  await page.evaluate(() => (go(0.35), look()));
  await page.waitForTimeout(350);
  await shot('yes');
  const known = await page.evaluate(() => teachOn());
  assert(known > 0.25 && known < 0.7, `one lesson: ${known}`);
  await settle(page);
  assert(/Bow/.test(await text(page, '.kit-panel')));
  await page.waitForTimeout(300);
  await shot('result');
  await button(page, 'Again');
  await page.evaluate(() => (go(0.2), tap('Digit3'), go(0.1)));
  assert(await page.evaluate(() => G.play.s && G.play.s.trick === 'rear'), 'practice may start with any of them');
}, { args, query: '?debug' });

const yard = run('hock-lessons-yard', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => Object.assign(G.prefs, { seen: true, seenLead: true, seenTricks: true }));
  await page.evaluate(() => {
    const { yard, open } = G.page;
    const { Yard } = G.H;
    if (yard.horses.length > 2) yard.horses.pop();
    yard.horses.push(Yard.make(yard.day, { id: 'tup', name: 'Tuppence', years: 1.3, coat: 'palomino', seed: 4, sex: 'f', schooling: 0, trust: 0.3, fitness: 0.3, talent: { jump: 0.5, pace: 0.5, bold: 0.4 } }));
    open('tup');
  });
  await offer(page, 'lead');
  await page.waitForTimeout(400);
  await shot('page');
  await job(page, 'Lead it out');
  await page.evaluate(() => go(0.3));
  assert(await page.evaluate(() => G.play.s.things.length === 3), 'three things, the first time');
  await page.evaluate(() => (leadOn(), 0));
  await settle(page);
  await button(page, 'Back to the yard');
  const young = await horse(page, 'tup');
  assert(young.led > 0.15 && young.schooling > 0, JSON.stringify([young.led, young.schooling]));
  assert(await page.evaluate(() => G.H.Yard.left(G.page.yard) === 3), 'and the day is still whole');
  // tricks: looked at and left, nothing is used up
  await stall(page, 'Bracken');
  await offer(page, 'tricks');
  await job(page, 'Teach a trick');
  await page.evaluate(() => (go(0.3), look()));
  assert(await page.evaluate(() => document.querySelectorAll('.hh-tool:disabled').length === 2), 'the spin and the rear come later');
  await page.waitForTimeout(400);
  await shot('choose');
  await page.click('.hh-tool:has-text("Back")');
  await page.evaluate(() => go(1));
  assert(await page.evaluate(() => !G.page.yard.done.some((d) => /tricks/.test(JSON.stringify(d)))), 'nothing taught, nothing used up');
  await offer(page, 'tricks');
  await job(page, 'Teach a trick');
  await page.evaluate(() => (go(0.3), tap('Digit1'), teachOn()));
  await settle(page);
  await button(page, 'Back to the yard');
  const half = (await horse(page, 'bracken')).tricks.bow;
  assert(half > 0.2 && half < 0.8, `half learnt: ${half}`);
  // the lesson in which it gets there
  await page.evaluate(() => {
    const { yard, open } = G.page;
    yard.horses[0].tricks.bow = 0.93;
    G.H.Yard.endDay(yard);
    if (G.H.Yard.isShow(yard.day)) G.H.Yard.endDay(yard);
    open('bracken');
  });
  await offer(page, 'tricks');
  await job(page, 'Teach a trick');
  await page.evaluate(() => {
    go(0.3);
    tap('Digit1');
    teachOn(1);
    for (let i = 0; i < 900 && !(G.play.s.stage === 'finale' && G.play.s.offer && G.play.s.offer.part === 'top'); i++) G.step(1 / 60, false);
    look();
  });
  await page.waitForTimeout(400);
  await shot('finale');
  await page.evaluate(() => {
    for (let i = 0; i < 900 && G.mode === 'ride'; i++) G.step(1 / 60, false);
  });
  await settle(page);
  assert(/can bow/.test(await text(page, '.kit-title')));
  await page.waitForTimeout(300);
  await shot('learnt');
  await button(page, 'Back to the yard');
  assert.strictEqual((await horse(page, 'bracken')).tricks.bow, 1);
  await page.evaluate(() => go(0.4));
  await page.waitForTimeout(400);
  await shot('knows');
  await page.click('.kit-panel button:has-text("Ask Bracken to bow")');
  await page.evaluate(() => {
    go(0.3);
    tap('Digit1');
    for (let i = 0; i < 600 && !(G.view.horse.showing && G.view.horse.showing.part === 'hold'); i++) G.step(1 / 60, false);
  });
  assert(await page.evaluate(() => G.view.horse.showing && G.view.horse.showing.name === 'bow'), 'it bows for the asking');
}, { args, query: '?debug' });

const phone = run('hock-lessons-phone', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => Object.assign(G.prefs, { seenLead: true, seenTricks: true }));
  await button(page, 'Practice');
  await tab(page, 'Teaching', 'Leading');
  await button(page, 'Take the rope');
  await page.evaluate(() => (go(1), look()));
  assert(await fits(page), 'the buttons fit');
  await page.waitForTimeout(400);
  await shot('lead');
  const from = await page.evaluate(() => G.view.horse.at.heading);
  await page.evaluate(() => {
    const walk = [...document.querySelectorAll('.hh-tool')].find((b) => /Walk on/.test(b.textContent));
    walk.setPointerCapture = () => {};
    walk.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1 }));
    G.play.pointer('down', 0, 0);
    G.play.pointer('move', -0.4, 0);
    go(2);
    G.play.pointer('up', -0.4, 0);
    walk.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
  });
  assert((await page.evaluate(() => G.view.horse.at.heading)) > from + 0.3, 'a finger to the left turns it left');
  await page.evaluate(() => {
    for (let i = 0; i < 40; i++) (G.play.s.fear = Math.max(G.play.s.fear, 0.3)), G.step(1 / 60, false);
    const steady = [...document.querySelectorAll('.hh-tool')].find((b) => /Steady/.test(b.textContent));
    steady.setPointerCapture = () => {};
    steady.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1 }));
    go(1);
    look();
  });
  await shot('steady');
  await page.evaluate(() => (G.pause(), go(0.1)));
  await button(page, 'Stop');
  await tab(page, 'Teaching', 'Tricks');
  await button(page, 'Fill a pocket with carrots');
  await page.evaluate(() => (go(0.5), look()));
  assert(await fits(page), 'the tricks fit');
  await page.waitForTimeout(400);
  await shot('choose');
  await page.evaluate(() => {
    tap('Digit3');
    for (let i = 0; i < 6000 && !(G.play.s.offer && G.play.s.offer.right && G.play.s.offer.part === 'top'); i++) G.step(1 / 60, false);
    look();
  });
  assert(await fits(page));
  await shot('rear');
}, { args, query: '?debug', device: 'Pixel 7' });

Promise.all([lead, tricks, yard, phone]);
