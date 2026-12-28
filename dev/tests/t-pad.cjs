// The controller itself: walking the menu in every style, notes, a controller the browser does not know, going back to the
// keys or the mouse, one that is pulled out, and two at once. What it does in the games is in t-pad-games.cjs and t-pad-controls.cjs.
const { run: runs, sleep } = require('./harness.cjs');
// node dev/tests/t-pad.cjs worn    only the parts with that in the name
const words = process.argv.slice(2);
const run = (name, ...rest) => (!words.length || words.some((w) => name.includes(w))) && runs(name, ...rest);
const { plug, lost } = require('./pad.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};
const query = '?debug';

run('pad-menu', async (page, { shot }) => {
  must(!(await page.evaluate(() => document.documentElement.dataset.pad)), 'nothing should show before a controller is used');
  const pad = await plug(page);
  const here = () => page.evaluate(() => (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent).trim().slice(0, 40));
  const hash = () => page.evaluate(() => location.hash.replace(/^#\/?/, ''));
  must(/Test Pad connected/.test(await page.locator('.pad-note').textContent()), 'it should say that there is one');

  // The first press already does something, and the ring shows.
  await pad.tap('down');
  must(await page.locator('.pad-ring:not([hidden])').count(), 'the ring should show');
  const first = await here();
  for (let i = 0; i < 3; i++) await pad.tap('down');
  must((await here()) !== first, 'down should move on');
  for (let i = 0; i < 9; i++) await pad.tap('right');
  await sleep(500);
  const tile = await here();
  await shot('home');
  // A direction that is held repeats.
  await pad.stick(-1, 0);
  await sleep(1100);
  await pad.stick(0, 0);
  must((await here()) !== tile, 'holding the stick to the left should run back along the row');

  await pad.tap('a');
  await page.waitForSelector('[role="dialog"]');
  await sleep(500);
  must(/play/i.test(await here()), `details should open on Play, not on "${await here()}"`);
  must(/Controller/.test(await page.locator('[role="dialog"]').textContent()), 'details should say how a controller works');
  await shot('details');
  must(!(await lost(page)).lost.length, 'every button of the details should be in reach');
  await pad.tap('b');
  await sleep(500);
  must(!(await page.locator('[role="dialog"]').count()), 'B should close them');
  // Everything on the page can be reached: this is the row arrows' and the tiles' own business.
  await pad.tap('a');
  await sleep(500);
  await pad.tap('a');
  await page.waitForSelector('.player');
  must(/^play\//.test(await hash()), 'A twice should start the game');
  await page.evaluate(() => (location.hash = '/'));
  await page.waitForSelector('.hero');

  for (const style of ['launcher', 'stacks', 'cells', 'sheet']) {
    await page.selectOption('.skin-picker__select', style);
    await sleep(400);
    const seen = new Set();
    for (const way of ['down', 'down', 'right', 'right', 'down', 'left', 'down', 'right']) {
      await pad.tap(way);
      seen.add(await here());
    }
    must(seen.size >= 3, `${style}: the ring hardly moves (${[...seen].join(' | ')})`);
    await shot(style);
    // A until a game is on: the styles take one, two or three presses.
    if (await page.evaluate(() => /^[☆★]$/.test(document.activeElement.textContent.trim()))) await pad.tap('left');
    for (let i = 0; i < 6 && !/^play\//.test(await hash()); i++) {
      await pad.tap('a');
      await sleep(600);
      if (await page.evaluate(() => /^(close|←|back)/i.test(document.activeElement.textContent.trim()))) await pad.tap('right');
    }
    console.log(`${style.padEnd(9)} ${await hash()}`);
    must(/^play\//.test(await hash()), `${style}: A should end up in a game`);
    await page.evaluate(() => (location.hash = '/'));
    await sleep(500);
  }
}, { query });

run('pad-switch', async (page, { shot }) => {
  const pad = await plug(page);
  await page.evaluate(() => (location.hash = '/play/snake'));
  await page.waitForSelector('.kit-overlay:not([hidden]) .btn--primary');
  await sleep(500);
  await pad.tap('down');
  must(await page.locator('.kit-padhelp').isVisible(), 'the panel should say what the controller does');
  // The keys again: the ring and the help go.
  await page.keyboard.press('Tab');
  await sleep(100);
  must(!(await page.locator('.kit-padhelp').isVisible()) && !(await page.locator('.pad-ring:not([hidden])').count()), 'a key should put the controller away');
  await pad.tap('down');
  await page.mouse.move(300, 300);
  await page.mouse.move(340, 320);
  must(!(await page.evaluate(() => document.documentElement.dataset.pad)), 'so should the mouse');
  // The button that starts it is not also the first thing the game hears, and one held at the end picks nothing.
  await pad.tap('start');
  await sleep(300);
  must((await page.evaluate(() => window.__pad.mode)) === 'game', 'Start should press the main button');
  // Pulled out: the game pauses.
  await pad.tap('up');
  await pad.unplug();
  await sleep(200);
  must(await page.locator('.kit-overlay:not([hidden])').count(), 'without its controller the game should pause');
  must(/disconnected/i.test(await page.locator('.pad-note').textContent()), 'and say why');
  await shot('unplugged');
  const again = await plug(page);
  await again.tap('down');
  await sleep(400);
  await again.tap('a');
  await sleep(200);
  must((await page.evaluate(() => window.__pad.mode)) === 'game', 'and go on with it again');

  // Two of them, two players.
  await page.evaluate(() => (location.hash = '/play/paddle-ball'));
  await page.waitForSelector('.kit-overlay:not([hidden]) .btn--primary');
  const two = await plug(page, { count: 2 });
  await sleep(500);
  await page.locator('.kit-seg__btn', { hasText: /2 players/i }).first().click();
  await two.tap('up');
  for (let i = 0; i < 4 && (await page.evaluate(() => window.__pad.mode)) === 'menu'; i++) {
    await sleep(400);
    await two.tap('start');
  }
  const at = () => page.evaluate(() => __paddleBall.match.players.map((p) => p.y));
  const before = await at();
  await two.stick(0, -1, 0);
  await two.stick(0, 1, 1);
  await sleep(500);
  await two.letGo();
  const after = await at();
  must(after[0] < before[0] - 0.2 && after[1] > before[1] + 0.2, `each should move its own player: ${before} to ${after}`);
  await shot('two');
}, { query });

// A battery that dies, a stick that no longer rests in the middle, a knock against the desk.
run('pad-worn', async (page) => {
  const open = async (id) => {
    await page.evaluate((id) => (location.hash = `/play/${id}`), id);
    await page.waitForFunction((id) => document.querySelector(`.player[data-game="${id}"] .kit-overlay:not([hidden]) .btn--primary`), id);
    await sleep(500);
  };
  await open('brick-breaker');
  await page.evaluate(() => {
    window.__down = new Set();
    window.addEventListener('keydown', (e) => window.__down.add(e.code), true);
    window.addEventListener('keyup', (e) => window.__down.delete(e.code), true);
  });
  const down = () => page.evaluate(() => [...window.__down].join());
  const pad = await plug(page);
  await sleep(500);
  await pad.tap('start');
  await sleep(400);
  await pad.hold('a');
  must(await down(), 'A should hold a key down');
  await pad.unplug();
  must(!(await down()), `a key should not stay down without its controller: ${await down()}`);
  must(!(await page.locator('.pad-ring:not([hidden]), .pad-pointer:not([hidden])').count()), 'nor the ring stay on the screen');

  await open('siege-line');
  const worn = await plug(page);
  await sleep(500);
  await worn.tap('start');
  await sleep(400);
  must((await page.evaluate(() => window.__pad.mode)) === 'game', 'Start should start it');
  await page.mouse.move(300, 300);
  await page.mouse.move(340, 320);
  await page.evaluate(() => {
    window.__made = 0;
    window.addEventListener('pointermove', (e) => !e.isTrusted && (window.__made += 1), true);
  });
  await worn.stick(0.3, 0);
  await sleep(300);
  must(!(await page.evaluate(() => window.__made)), 'a stick that rests off centre should not move the pointer of somebody with the mouse');
  await worn.stick(0.9, 0);
  must(await page.evaluate(() => window.__made), 'but a real push should');
  await worn.stick(0.3, 0);
  await page.mouse.move(341, 321);
  must(await page.evaluate(() => document.documentElement.dataset.pad), 'a knock against the desk should not put the controller away');
}, { query });

run('pad-lesson', async (page, { shot }) => {
  // One that the browser has no layout for: the buttons in another order, triggers that rest at -1, and a d-pad that is a hat.
  const ORDER = ['x', 'a', 'b', 'y', 'lb', 'rb', 'back', 'start'];
  const REST = [0, 0, 0, 0, 0, 0, 3.28]; // left stick, right stick, LT, RT, hat
  const HAT = { up: -1, right: -0.43, down: 0.14, left: 0.71 };
  await plug(page, { mapping: '', id: '0079-0006-Generic USB Joystick (Vendor: 0079 Product: 0006)', buttons: 12, axes: REST });
  const set = (fn, arg) => page.evaluate(async ({ body, arg }) => {
    new Function('p', 'arg', body)(window.__fake[0], arg);
    await window.__frames(4);
  }, { body: fn, arg });
  const press = async (name) => {
    const b = ORDER.indexOf(name);
    if (b >= 0) {
      await set('p.buttons[arg] = { value: 1, pressed: true }', b);
      await set('p.buttons[arg] = { value: 0, pressed: false }', b);
      return;
    }
    const [axis, value, rest] = {
      lt: [4, 1, -1], rt: [5, 1, -1], up: [6, HAT.up, 3.28], down: [6, HAT.down, 3.28], left: [6, HAT.left, 3.28], right: [6, HAT.right, 3.28],
      su: [1, -1, 0], sd: [1, 1, 0], sl: [0, -1, 0], sr: [0, 1, 0], ru: [3, -1, 0], rd: [3, 1, 0], rl: [2, -1, 0], rr: [2, 1, 0],
    }[name];
    await set('p.axes[arg[0]] = arg[1]', [axis, value]);
    await set('p.axes[arg[0]] = arg[1]', [axis, rest]);
    if (axis === 4 || axis === 5) await sleep(1700); // a new place of rest is believed after a moment
  };
  await press('a');
  await page.waitForSelector('.pad-lesson');
  const names = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'up', 'down', 'left', 'right', 'su', 'sd', 'sl', 'sr', 'ru', 'rd', 'rl', 'rr'];
  for (const name of names) {
    await press(name);
    if (name === 'b') await shot('question');
  }
  must(!(await page.locator('.pad-lesson').count()), `the questions should be over, but it asks: ${await page.locator('.pad-lesson strong').textContent().catch(() => '')}`);
  const read = () => page.evaluate(() => {
    const p = WorkGames.pad.first();
    return { on: p.buttons.map((b, i) => (b.pressed ? i : -1)).filter((i) => i >= 0), axes: p.axes.map((a) => +a.toFixed(2)) };
  });
  must(!(await read()).on.length, `at rest nothing should be down: ${JSON.stringify(await read())}`);
  await set('p.axes[6] = arg', HAT.left);
  must((await read()).on.join() === '14', 'the hat to the left should be the d-pad to the left');
  await set('p.axes[6] = 3.28; p.axes[4] = 0; p.axes[1] = -0.5; p.buttons[1] = { value: 1, pressed: true }');
  const now = await read();
  const half = await page.evaluate(() => WorkGames.pad.first().buttons[6].value);
  must(now.on.join() === '0' && now.axes[1] === -0.5 && Math.abs(half - 0.5) < 0.02, `button, stick and half a trigger: ${JSON.stringify(now)} ${half}`);
  await set('p.axes[4] = -1; p.axes[1] = 0; p.buttons[1] = { value: 0, pressed: false }');
  // Asked once: it is still known after the page is loaded again.
  await page.evaluate(() => (location.hash = '/'));
  await page.reload();
  await page.waitForSelector('.hero');
  await plug(page, { mapping: '', id: '0079-0006-Generic USB Joystick (Vendor: 0079 Product: 0006)', buttons: 12, axes: [0, 0, 0, 0, -1, -1, 3.28] });
  await press('a');
  must(!(await page.locator('.pad-lesson').count()), 'it should remember the controller');
}, { query });
