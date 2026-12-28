// Every game with nothing but a controller: open it, reach every button of its first panel, start it, play about with every
// stick and button, pause it with Start, and leave through a panel.
//   node dev/tests/t-pad-games.cjs                all of them, on three pages at once
//   node dev/tests/t-pad-games.cjs snake chess    these (-v prints what is in each panel)
const { run, sleep } = require('./harness.cjs');
const { plug, lost } = require('./pad.cjs');

const words = process.argv.slice(2);
const names = words.filter((w) => !/^-/.test(w));
const LANES = 3;
const HEAVY = ['full-slew', 'fast-lane', 'throughput', 'contrail', 'last-light', 'apex-circuit', 'rally', 'hock-and-hoof']; // slow without a graphics chip
const OWN = ['full-slew']; // walks its own menus (t-full-slew.cjs has a controller)
const YARD = ['hock-and-hoof']; // opens a yard full of things to do first
// Words on the buttons that leave the game, and on those that lead to a panel that has one.
const OUT = [/^(menu|back to menu|back to games|quit|games|leave|exit|all games|save and quit)$/i, /^(save and|title screen|main menu|quit to|change road|give up|abort|abandon)/i];

for (let lane = 0; lane < (names.length ? 1 : LANES); lane++) run(`pad-games-${lane + 1}`, async (page, { shot }) => {
  let ids = await page.evaluate(() => WorkGames.games.map((g) => g.id));
  if (names.length) ids = ids.filter((id) => names.includes(id));
  else {
    const light = ids.filter((id) => !HEAVY.includes(id));
    // 0 1 2 2 1 0 0 1: the slowest go with the quickest
    ids = [...HEAVY.filter((_, i) => [0, 1, 2, 2, 1, 0, 1, 2][i] === lane), ...light.filter((_, i) => i % LANES === lane)];
  }
  const pad = await plug(page);
  await pad.tap('down'); // the browser reports a controller only once it is used
  const bad = [];
  const mode = () => page.evaluate(() => window.__pad.mode);
  const home = () => page.evaluate(() => /^#?\/?$/.test(location.hash));
  let dice = 7;
  const rnd = () => (dice = (dice * 16807) % 2147483647) / 2147483647;

  for (const id of ids) {
    const wrong = (what) => {
      bad.push(`${id}: ${what}`);
      console.log(`  ${id}: ${what}`);
    };
    const t0 = Date.now();
    await page.evaluate((id) => (location.hash = `/play/${id}`), id);
    await page.waitForFunction(() => document.querySelector('.kit-overlay:not([hidden]) button, .sb-menu button, .player__error, .fs-page button, [data-screen] button'), null, { timeout: 60000 }).catch(() => wrong('no start screen'));
    await sleep(500);
    // The software renderer is too slow for this one: its pages work without the picture moving.
    if (id === 'hock-and-hoof') await page.waitForFunction(() => window.__hockAndHoof).then(() => page.evaluate(() => window.__hockAndHoof.loop.stop()));
    if (!OWN.includes(id)) {
      const first = await lost(page);
      if (first.lost.length) wrong(`first panel, out of reach: ${first.lost.join(', ')}`);
      if (!first.reached.length) wrong('first panel: nothing in reach');
    }
    await shot(`${id}-start`);
    // A presses the button that has the ring, which is the one that starts the game.
    for (let i = 0; i < 6 && (await page.evaluate((own) => window.__pad.mode === 'menu' || !!document.querySelector('.sb-menu:not([hidden])') || own, OWN.includes(id) && i < 4)); i++) {
      await sleep(400);
      await pad.tap('a');
      await sleep(500);
    }
    if ((await mode()) === 'menu' && !YARD.includes(id)) wrong('A does not start it');
    await shot(`${id}-play`);
    // Play about.
    for (let i = 0; i < 14; i++) {
      if (await home()) break;
      const way = rnd() * Math.PI * 2;
      await pad.stick(Math.cos(way), Math.sin(way));
      if (i % 3 === 0) await pad.right(rnd() * 2 - 1, rnd() * 2 - 1);
      const name = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'up', 'down', 'left', 'right', 'ls', 'rs'][(i * 5) % 14];
      if ((await mode()) !== 'menu' || !/^[aby]$/.test(name)) await pad.tap(name, { frames: 4 });
    }
    await pad.letGo();
    await shot(`${id}-after`);
    if (OWN.includes(id)) {
      await page.evaluate(() => (location.hash = '/'));
      await page.waitForSelector('.hero');
      console.log(`${id.padEnd(15)} opened, played  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      continue;
    }
    // Out again: Start brings a panel, and somewhere in it, or in one behind it, is the way out.
    let left = await home();
    for (let i = 0; i < 8 && !left; i++) {
      if ((await mode()) !== 'menu' && !(await page.evaluate(() => !!document.querySelector('.sb-menu:not([hidden])')))) {
        await pad.tap('start');
        await sleep(600);
        continue;
      }
      await sleep(400);
      const panel = await lost(page);
      if (panel.lost.length) wrong(`panel ${i}, out of reach: ${panel.lost.join(', ')}`);
      if (words.includes('-v')) console.log(`    ${id} panel ${i}: ${panel.reached.join(' | ')}`);
      const plain = (t) => t.replace(/^[^a-z]+/i, '');
      const out = panel.reached.find((t) => OUT[0].test(plain(t))) || panel.reached.find((t) => OUT[1].test(plain(t)));
      if (i === 0 || (i === 1 && out)) await shot(`${id}-pause`);
      if (!out) {
        await pad.tap('b');
        await sleep(500);
        if ((await mode()) === 'menu' && i > 1) await pad.tap('a');
        await sleep(500);
        continue;
      }
      await page.evaluate((out) => {
        const el = [...window.__pad.scope().querySelectorAll('button, a'), document.querySelector('.player__back')].find((b) => (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 40) === out);
        el.focus();
      }, out);
      await pad.tap('a');
      await sleep(500);
      left = await home();
    }
    if (!left) {
      wrong('no way out with the controller');
      await page.evaluate(() => (location.hash = '/'));
    }
    await page.waitForSelector('.hero');
    console.log(`${id.padEnd(15)} done  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  if (bad.length) throw new Error(`\n  ${bad.join('\n  ')}`);
}, { viewport: { width: 960, height: 640 }, query: '?debug', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
