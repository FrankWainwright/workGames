// Cross-country in Hock and Hoof, in the browser: the practice tab, flags and fences, the clock, the map, and the sheet.
const assert = require('assert');
const { run } = require('./harness.cjs');
const { args, open, button, text, practice, tab } = require('./hock-page.cjs');

run('t-hock-and-hoof-cross', async (page, { shot }) => {
  await open(page);
  await practice(page);
  await tab(page, 'Riding', 'Cross-country');
  assert(/6 fences up to 0\.65 m/.test(await text(page, '.kit-panel')));
  await shot('practice');
  await button(page, 'Ride the course');
  assert(/red flag on your right/i.test(await text(page, '.kit-panel')), 'the first time it says how');
  await button(page, 'Ride');
  await page.evaluate(() => {
    G.play.begin({ level: 1, seed: 2, slot: 'x1' });
    go(0.5);
    look();
  });
  await shot('start');
  assert(/to get round in/.test(await text(page, '.hh-now')));
  assert(await page.evaluate(() => G.play.run.time === 0), 'the clock waits for her');

  // up to each of the first fences, for a look at it
  const looks = [];
  for (let i = 0; i < 6; i++) {
    looks.push(await page.evaluate((n) => {
      const { run, course } = G.play;
      const f = course.fences[n];
      crossOn(130, () => run.next > n || (run.next === n && H_near(f) < 13));
      look();
      return [f.look, run.next, run.marks.map((m) => m.kind)];
      function H_near(q) { return Math.hypot(q.x - G.view.horse.at.x, q.z - G.view.horse.at.z); }
    }, i));
    await shot(`fence-${i + 1}-${looks[i][0]}`);
    if (i === 1) {
      await page.evaluate(() => tap('KeyM'));
      assert(/6 fences, about/.test(await text(page, '.kit-panel')));
      await page.waitForTimeout(400);
      await shot('map');
      await button(page, 'Ride on');
    }
  }
  const end = await page.evaluate(() => {
    crossOn(200, () => G.play.run.next >= 6);
    crossOn(100, () => Math.hypot(G.play.course.finish.x - G.view.horse.at.x, G.play.course.finish.z - G.view.horse.at.z) < 16);
    look();
    return { next: G.play.run.next, late: G.play.run.late, wind: G.play.run.wind };
  });
  await shot('finish');
  assert.strictEqual(end.next, 6, JSON.stringify(end));
  assert(Math.abs(end.late) < 60 && end.wind > 0.3 && end.wind <= 1, JSON.stringify(end));
  const score = await page.evaluate(() => {
    crossOn(60);
    go(3);
    look();
    return { score: G.play.run.score(), done: G.play.run.done, mode: G.mode };
  });
  await page.waitForTimeout(400);
  await shot('sheet');
  assert(score.done && score.mode === 'over' && score.score > 60, JSON.stringify(score));
  assert((await text(page, '.kit-panel')).includes(`${score.score}%`));
  const best = await page.evaluate(() => G.page.yard.horses.find((x) => x.id === G.prefs.horse).best);
  assert.strictEqual(best.x1, score.score, 'the best is kept');

  // a big one, and the flags are gone again on an ordinary ride
  await button(page, 'Change horse or ride');
  await page.evaluate(() => {
    G.begin('cross', { level: 4, seed: 2 });
    const f = G.play.course.fences.find((q) => q.look === 'table');
    const { horse } = G.view;
    G.view.place(f.x - Math.cos(f.turn) * 11 - Math.sin(f.turn) * 4, f.z + Math.sin(f.turn) * 11 - Math.cos(f.turn) * 4, f.turn);
    G.play.country.ready(horse.at.x, horse.at.z);
    G.view.cut = true;
    go(0.3);
    look();
  });
  await shot('table');
  const flags = await page.evaluate(() => {
    const n = G.play.country.meshes.length;
    G.menu();
    G.begin('chase', { seed: 3 });
    return [n, G.play.country.meshes.length, G.view.horse.at.x === G.play.land.start.x];
  });
  assert(flags[1] < flags[0], `flags are cleared away: ${flags}`);
}, { args, query: '?debug' });
