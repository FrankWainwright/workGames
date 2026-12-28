// Eyesore in the browser. Four pages at once:
//   play   the menu, sleeping eyes, the keys, pausing, dying, a blink, what is saved, Sleepless, the settings, the mouse
//   look   the full picture (WebGL) in all six eyes, how often it flashes, and losing the graphics chip in the middle
//   sizes  the panels in seven sizes of window, and playing with two thumbs
//   sound  every tune and every noise, rendered to a file and measured: not silent, not too loud, and louder as it goes on
//   node dev/tests/t-eyesore.cjs            all of them
//   node dev/tests/t-eyesore.cjs look       one
const assert = require('assert');
const { run, sleep } = require('./harness.cjs');

const words = process.argv.slice(2);
const part = (name, fn, options) => (!words.length || words.includes(name)) && run(`eyesore-${name}`, fn, options);

async function open(page) {
  await page.evaluate(() => (location.hash = '/play/eyesore'));
  await page.waitForFunction(() => window.__eyesore && document.querySelector('.ey .kit-panel button'), null, { timeout: 60000 });
}
const state = (page) => page.evaluate(() => __eyesore.state);
const until = (page, want, timeout = 20000) => page.waitForFunction((want) => __eyesore.state === want, want, { timeout });
const button = (page, name) => page.locator('.ey .kit-btn', { hasText: new RegExp(`^${name}`) }).first();
const saved = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => /eyesore/.test(k)).map(([k, v]) => [k.split(/[:./]/).pop(), JSON.parse(v)])));
/** A run without a plate in it for a while, to try the keys in. */
const calm = (page) =>
  page.evaluate(() => {
    const { G } = __eyesore;
    const step = G.step;
    G.step = (input) => {
      G.rings = [];
      step(input);
    };
  });

// ================================================================ playing
part('play', async (page, { shot }) => {
  await open(page);
  assert.strictEqual(await state(page), 'menu');
  assert(await page.evaluate(() => __eyesore.press.plain), 'no graphics chip here: the plain picture');
  assert(/flashes/.test(await page.locator('.ey .kit-text').textContent()), 'somebody new is told that it flashes');
  const moved = await page.evaluate(() => __eyesore.G.t);
  await sleep(500);
  assert((await page.evaluate(() => __eyesore.G.t)) > moved, 'the machine plays behind the menu');
  await shot('menu');

  // Only the first eye is awake.
  const eye = (n) => page.locator(`.ey-eye[data-eye="${n}"]`);
  assert.strictEqual(await page.locator('.ey-eye').count(), 7);
  assert.deepStrictEqual(await page.locator('.ey-eye__best').allTextContents(), ['new', 'asleep', 'asleep', 'asleep', 'asleep', 'asleep', 'asleep']);
  await eye(1).click();
  assert(/Get halfway through Hazel/.test(await page.locator('.ey-about').textContent()), 'a sleeping eye says how to wake it');
  assert.strictEqual(await eye(0).getAttribute('aria-checked'), 'true', 'and is not chosen');
  await page.keyboard.press('ArrowRight');
  assert.strictEqual(await eye(0).getAttribute('aria-checked'), 'true', 'nor with the keys');

  // The keys.
  await button(page, 'Get in its eye').click();
  await until(page, 'play');
  await calm(page);
  const at = () => page.evaluate(() => __eyesore.G.a);
  const turn = (a, b) => ((((b - a) % 6.2832) + 9.4248) % 6.2832) - 3.1416;
  for (const [key, way] of [['ArrowRight', 1], ['ArrowLeft', -1], ['d', 1], ['a', -1]]) {
    const a = await at();
    await page.keyboard.down(key);
    await page.waitForFunction(([a, way]) => ((((__eyesore.G.a - a) * way) % 6.2832) + 6.2832) % 6.2832 > 0.3, [a, way]);
    await page.keyboard.up(key);
    await sleep(80);
    const b = await at();
    await sleep(120);
    assert.strictEqual(await at(), b, `${key}: it stops when the key is let go`);
  }
  {
    // A tap shorter than a picture still moves it.
    const a = await at();
    await page.keyboard.press('ArrowRight');
    await sleep(200);
    const by = turn(a, await at());
    assert(by > 0.02 && by < 1, `a tap is a small step, ${by}`);
    // Of two keys the last one counts.
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('ArrowLeft');
    await sleep(100);
    assert.strictEqual(await page.evaluate(() => __eyesore.G.turn), -1);
    await page.keyboard.up('ArrowLeft');
    await sleep(100);
    assert.strictEqual(await page.evaluate(() => __eyesore.G.turn), 1);
    await page.keyboard.up('ArrowRight');
  }
  for (const key of ['Space', 'ArrowUp', 'w']) {
    await page.waitForFunction(() => __eyesore.G.dash <= 0 && __eyesore.G.cool <= 0);
    await page.keyboard.press(key);
    await page.waitForFunction(() => __eyesore.G.dash > 0 || __eyesore.G.cool > 0, null, { timeout: 2000 });
  }
  // The mouse: a button for each way, both to lunge.
  await page.waitForFunction(() => __eyesore.G.dash <= 0 && __eyesore.G.cool <= 0);
  await page.mouse.move(600, 500);
  await page.mouse.down({ button: 'left' });
  await sleep(100);
  assert.strictEqual(await page.evaluate(() => __eyesore.G.turn), -1, 'the left button goes left');
  await page.mouse.down({ button: 'right' });
  await page.waitForFunction(() => __eyesore.G.dash > 0 || __eyesore.G.cool > 0, null, { timeout: 2000 });
  await page.mouse.up({ button: 'left' });
  await sleep(100);
  assert.strictEqual(await page.evaluate(() => __eyesore.G.turn), 1, 'the right one goes right');
  await page.mouse.up({ button: 'right' });
  await sleep(100);
  assert.strictEqual(await page.evaluate(() => __eyesore.G.turn), 0);

  // Pausing, and carrying on after a moment to look round.
  await page.keyboard.press('Escape');
  await until(page, 'paused');
  const stood = await page.evaluate(() => __eyesore.G.t);
  await sleep(300);
  assert.strictEqual(await page.evaluate(() => __eyesore.G.t), stood, 'time stands still');
  await shot('paused');
  await page.keyboard.press('Escape');
  await until(page, 'play');
  assert((await page.evaluate(() => __eyesore.G.t)) - stood < 0.1, 'it does not start at once');
  await page.waitForFunction((t) => __eyesore.G.t > t + 0.2, stood);
  await page.keyboard.press('KeyP');
  await until(page, 'paused');
  await button(page, 'Carry on').click();
  await until(page, 'play');
  await page.evaluate(() => (window.__was = __eyesore.G));
  await page.keyboard.press('KeyR');
  assert(await page.evaluate(() => __eyesore.G !== __was && __eyesore.G.t < 1), 'R starts again');

  // Doing nothing ends it, and the panel says how it went.
  await until(page, 'over');
  await sleep(300);
  assert(/^\d+% sore$/.test(await page.locator('.ey .kit-title').textContent()));
  await shot('over');
  let s = await saved(page);
  assert(s.progress.best['hazel:awake'].sore < 25 && s.progress.open === 1, `saved: ${JSON.stringify(s)}`);
  // Again: with Space on the panel, and with R before there is one.
  await page.keyboard.press('Space');
  await until(page, 'play');
  await until(page, 'ending');
  await page.keyboard.press('KeyR');
  await until(page, 'play', 3000);
  assert(await page.evaluate(() => __eyesore.G.t < 1 && document.querySelector('.ey .kit-overlay').hidden), 'R does not wait for the panel');

  // Halfway wakes the next eye, though you die.
  await page.evaluate(() => {
    __eyesore.start(0, 11);
    while (__eyesore.G.sore < 51) __eyesore.ahead(0.5, 'show');
  });
  await until(page, 'over');
  assert(/Tom is awake/.test(await page.locator('.ey .kit-text').textContent()));
  s = await saved(page);
  assert.strictEqual(s.progress.open, 2);

  // A blink, and Sleepless.
  await page.evaluate(() => {
    __eyesore.start(0, 12);
    __eyesore.ahead(120, 'show');
  });
  await until(page, 'over');
  assert.strictEqual(await page.locator('.ey .kit-title').textContent(), 'It blinked');
  assert(/So is Sleepless/.test(await page.locator('.ey .kit-text').textContent()));
  await sleep(300);
  await shot('won');
  await button(page, 'Next: Tom').click();
  await until(page, 'play');
  assert.strictEqual(await page.evaluate(() => __eyesore.G.eye), 1);
  await page.evaluate(() => {
    __eyesore.start(6, 3);
    __eyesore.ahead(20, 'show');
  });
  await sleep(100);
  assert.strictEqual(await page.locator('.ey .kit-hud').textContent().then((t) => /Eyes/.test(t)), true, 'Sleepless counts eyes');
  await until(page, 'over');
  assert(/^0:\d\d\.\d$/.test(await page.locator('.ey .kit-title').textContent()), 'Sleepless is about time');
  s = await saved(page);
  assert(s.progress.all.awake > 20 && s.progress.best['hazel:awake'].time > 20, JSON.stringify(s));

  // The menu has all that, also after a reload.
  await button(page, 'Eyes').click();
  await until(page, 'menu');
  for (const again of [false, true]) {
    if (again) {
      await page.reload();
      await page.waitForFunction(() => window.__eyesore && document.querySelector('.ey .kit-panel button'));
    }
    const best = await page.locator('.ey-eye__best').allTextContents();
    assert(/ s$/.test(best[0]) && best[1] === 'new' && best[2] === 'asleep' && /^0:/.test(best[6]), best.join());
    assert(!/flashes/.test(await page.locator('.ey .kit-text').textContent()), 'and no longer warns');
    assert.strictEqual(await eye(6).getAttribute('aria-checked'), 'true', 'the last one played is chosen');
  }
  await page.keyboard.press('ArrowRight');
  assert.strictEqual(await eye(0).getAttribute('aria-checked'), 'true', 'the arrow keys go round');
  await page.keyboard.press('ArrowRight');
  assert.strictEqual(await eye(1).getAttribute('aria-checked'), 'true');
  await page.keyboard.press('ArrowRight');
  assert.strictEqual(await eye(6).getAttribute('aria-checked'), 'true', 'and past the ones that sleep');

  // Settings.
  const set = (label, value) => page.locator('.ey .kit-option', { hasText: label }).locator('.kit-seg__btn', { hasText: new RegExp(`^${value}$`) }).click();
  await eye(0).click();
  await set('Temper', 'Furious');
  assert.strictEqual((await page.locator('.ey-eye__best').allTextContents())[0], 'new', 'every temper has its own best');
  await button(page, 'Get in its eye').click();
  assert.strictEqual(await page.evaluate(() => __eyesore.G.pace), 1.2);
  await page.evaluate(() => __eyesore.menu());
  await set('Flashing and shaking', 'Soft');
  await set('Sound', 'On');
  s = await saved(page);
  assert(s.prefs.temper === 'furious' && s.prefs.flash === 'soft' && s.prefs.sound === 'on', JSON.stringify(s.prefs));
  await page.keyboard.press('KeyM');
  s = await saved(page);
  assert.strictEqual(s.prefs.sound, 'off', 'M turns the sound off');
  await page.keyboard.press('KeyM');
  await page.evaluate(() => {
    __eyesore.start(1, 4);
    __eyesore.ahead(8, 'show');
    __eyesore.drive('show');
  });
  await sleep(1500); // with the sound on, and the band playing
  assert.strictEqual(await state(page), 'play');
  await shot('soft');

  // Leaving takes everything along.
  await page.evaluate(() => (location.hash = '/'));
  await page.waitForSelector('.hero');
  assert(await page.evaluate(() => !window.__eyesore && !document.querySelector('.ey')), 'nothing is left behind');
}, { query: '?debug', viewport: { width: 1280, height: 720 } });

// ================================================================ the full picture
part('look', async (page, { shot }) => {
  await open(page);
  assert(await page.evaluate(() => !__eyesore.press.plain), 'the full picture');
  // How much there is on the screen: the picture, small, as numbers.
  const colours = () =>
    page.evaluate(() => {
      __eyesore.draw(1 / 60, 1);
      const small = document.createElement('canvas');
      small.width = 64;
      small.height = 36;
      const x = small.getContext('2d');
      x.drawImage(document.querySelector('.ey-scene'), 0, 0, 64, 36);
      const seen = new Set();
      const d = x.getImageData(0, 0, 64, 36).data;
      for (let i = 0; i < d.length; i += 4) seen.add(((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5));
      return seen.size;
    });
  const looks = [];
  for (let eye = 0; eye < 6; eye++) {
    await page.evaluate((eye) => {
      __eyesore.start(eye, 21);
      __eyesore.ahead(16, 'show');
      __eyesore.hold = 60;
      __eyesore.draw(1 / 30, 14);
    }, eye);
    const n = await colours();
    looks.push(n);
    await shot(`eye-${eye + 1}`);
    assert(n > (eye === 5 ? 6 : 20), `eye ${eye + 1} has a picture with ${n} colours`);
  }
  console.log(`  colours by eye: ${looks.join(' ')}`);

  // How often it flashes. The look runs a whole round against a press that draws nothing and writes down what it is asked.
  const flashes = (soft) =>
    page.evaluate((soft) => {
      const E = window.Eyesore;
      const real = document.createElement('canvas');
      const inner = E.makePlainPress(real, {});
      inner.size(640, 360);
      const at = [];
      let on = false;
      let t = 0;
      const press = new Proxy(inner, {
        get(o, k) {
          if (k === 'end') return (hit) => {
            if (hit.frame && !on) at.push(t);
            on = !!hit.frame;
          };
          if (['poly', 'band', 'word', 'begin', 'move'].includes(k)) return () => {};
          return o[k];
        },
      });
      let most = 0;
      for (let eye = 0; eye < 6; eye++) {
        const look = E.makeLook(press, { soft: () => soft });
        const G = E.makeRun({ eye, seed: 8, on: (name, d) => look.hear(name, d, G) });
        const pilot = E.makePilot(G, 'show', 1);
        look.wear(eye);
        at.length = t = 0;
        while (!G.over && t < 50) {
          for (let i = 0; i < 4 && !G.over; i++) G.step(pilot());
          look.frame(G, 1 / 60);
          t += 1 / 60;
        }
        at.forEach((a) => (most = Math.max(most, at.filter((b) => b >= a && b < a + 1).length)));
      }
      return most;
    }, soft);
  const [full, soft] = [await flashes(false), await flashes(true)];
  console.log(`  flashes in one second, at most: ${full}, on Soft ${soft}`);
  assert(full >= 1 && full <= 3, `it flashes at most three times a second, ${full}`);
  assert.strictEqual(soft, 0, 'on Soft it never does');

  // The other pictures, and back, in the middle of a run.
  for (const [name, level] of [['Lighter', 2], ['Plain', 4], ['Full', 0]]) {
    await page.evaluate(() => {
      __eyesore.hold = 0;
      __eyesore.start(3, 21);
    });
    await page.keyboard.press('Escape');
    await until(page, 'paused');
    await page.locator('.ey .kit-option', { hasText: 'Picture' }).locator('.kit-seg__btn', { hasText: name }).click();
    assert.strictEqual(await page.evaluate(() => __eyesore.press.level), level, name);
    assert.strictEqual(await page.locator('.ey-scene').count(), 1);
    await button(page, 'Carry on').click();
    await until(page, 'play');
    await page.evaluate(() => (__eyesore.hold = 60));
    assert((await colours()) > 8, `${name} draws`);
  }

  // The graphics chip goes away and comes back, as after a driver update.
  await page.evaluate(() => {
    const gl = document.querySelector('.ey-scene').getContext('webgl2');
    window.__lose = gl.getExtension('WEBGL_lose_context');
    __lose.loseContext();
  });
  await sleep(600);
  await page.evaluate(() => __lose.restoreContext());
  await sleep(900);
  assert((await colours()) > 8, 'there is a picture again');
}, { query: '?debug&fancy', viewport: { width: 640, height: 360 }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// ================================================================ windows of every size, and thumbs
part('sizes', async (page, { shot }) => {
  await open(page);
  await page.evaluate(() => {
    Object.assign(__eyesore.saved, { open: 6, taught: 0, best: { 'hazel:awake': { sore: 100, time: 41.2 }, 'iris:awake': { sore: 73 } }, all: { awake: 171.3 } });
  });
  const inside = (what) =>
    page.evaluate((what) => {
      const stage = document.querySelector('.ey').getBoundingClientRect();
      const panel = document.querySelector('.ey .kit-panel').getBoundingClientRect();
      const wrong = [];
      if (panel.left < stage.left - 1 || panel.right > stage.right + 1) wrong.push(`the panel is ${panel.left}..${panel.right} of ${stage.width} wide`);
      const last = [...document.querySelectorAll('.ey .kit-btn')].pop().getBoundingClientRect();
      if (last.bottom > stage.bottom + 1 || panel.top < stage.top - 1) wrong.push(`the panel is ${panel.top}..${last.bottom} of ${stage.height} high`);
      for (const el of document.querySelectorAll('.ey .kit-panel :is(.kit-btn, .kit-seg__btn, .ey-eye__name, .kit-title, .kit-option__label)')) {
        const r = el.getBoundingClientRect();
        if (r.right > panel.right + 1 || r.left < panel.left - 1) wrong.push(`${el.textContent} sticks out`);
      }
      return wrong.map((w) => `${what}: ${w}`);
    }, what);
  const bad = [];
  for (const [w, h] of [[1920, 1080], [1366, 650], [1024, 600], [820, 1180], [390, 844], [360, 640], [844, 390]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => __eyesore.menu());
    await sleep(350);
    const low = h < 500; // too low for all of it: there the panel scrolls
    if (!low) bad.push(...(await inside(`menu ${w}x${h}`)));
    await shot(`menu-${w}x${h}`);
    await page.evaluate(() => __eyesore.start(2, 5));
    await page.evaluate(() => {
      __eyesore.ahead(4, 'show');
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    });
    await until(page, 'paused');
    await sleep(200);
    if (!low) bad.push(...(await inside(`paused ${w}x${h}`)));
    await page.evaluate(() => __eyesore.start(2, 5));
    await until(page, 'over');
    await sleep(200);
    bad.push(...(await inside(`over ${w}x${h}`)));
    if (w < 500) await shot(`over-${w}x${h}`);
  }
  assert.deepStrictEqual(bad, []);

  // Two thumbs: hold a side to go that way, both to lunge.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => __eyesore.start(0, 5));
  await calm(page);
  const thumb = (type, id, x) =>
    page.evaluate(([type, id, x]) => {
      const to = type === 'pointerdown' ? document.querySelector('.ey-scene') : window;
      to.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: 600, bubbles: true, cancelable: true }));
    }, [type, id, x]);
  const turning = () => page.evaluate(() => __eyesore.G.turn);
  await thumb('pointerdown', 5, 40);
  await sleep(100);
  assert.strictEqual(await turning(), -1, 'the left side goes left');
  await thumb('pointerdown', 6, 350);
  await page.waitForFunction(() => __eyesore.G.dash > 0 || __eyesore.G.cool > 0, null, { timeout: 2000 });
  await thumb('pointerup', 5, 40);
  await sleep(100);
  assert.strictEqual(await turning(), 1, 'the right side goes right');
  await thumb('pointerup', 6, 350);
  await sleep(100);
  assert.strictEqual(await turning(), 0, 'and it stops');
}, { query: '?debug', viewport: { width: 1366, height: 650 } });

// ================================================================ what it sounds like
part('sound', async (page) => {
  await open(page);
  const list = await page.evaluate(async () => {
    const E = window.Eyesore;
    /** Renders `seconds` and gives the loudest moment, how loud it is on the whole, and how loud the middle is, where the tune is. */
    async function hear(seconds, play) {
      const ctx = new OfflineAudioContext(1, 44100 * seconds, 44100);
      const desk = E.makeDesk(ctx);
      desk.gain.value = E.LOUD;
      play(E.makeBand(ctx, desk));
      const d = (await ctx.startRendering()).getChannelData(0);
      let top = 0;
      let sum = 0;
      let bad = 0;
      for (let i = 0; i < d.length; i++) {
        if (!Number.isFinite(d[i])) bad++;
        top = Math.max(top, Math.abs(d[i]));
        sum += d[i] * d[i];
      }
      const db = (v) => 20 * Math.log10(Math.sqrt(v / d.length) + 1e-9);
      const again = new OfflineAudioContext(1, d.length, 44100);
      const source = again.createBufferSource();
      source.buffer = again.createBuffer(1, d.length, 44100);
      source.buffer.copyToChannel(d, 0);
      let to = source;
      for (const [type, f] of [['highpass', 500], ['highpass', 500], ['lowpass', 3500], ['lowpass', 3500]]) {
        const b = again.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        to = to.connect(b);
      }
      to.connect(again.destination);
      source.start();
      const mid = (await again.startRendering()).getChannelData(0).reduce((a, v) => a + v * v, 0);
      return { top, loud: db(sum), mid: db(mid), bad };
    }
    const out = [];
    for (let eye = 0; eye < 6; eye++) {
      const spb = 60 / E.EYES[eye].bpm;
      const G = (step4, streak) => ({ eye, beat: 0, spb, step4, streak });
      const tune = E.TUNES[E.EYES[eye].id];
      const drums = { kick: tune.kick, snare: tune.snare, hat: tune.hat };
      const both = [];
      for (const quiet of [false, true]) {
        // The second time without the drums, which would drown what is measured.
        if (quiet) tune.kick = tune.snare = tune.hat = '.'.repeat(16);
        both.push(await hear(9, (b) => b.play(G(0, 0), 0, 9)), await hear(9, (b) => b.play(G(3, 14), 0, 9)));
      }
      Object.assign(tune, drums);
      out.push([E.EYES[eye].name, ...both]);
    }
    for (const name of ['lunge', 'whiff', 'graze', 'late', 'smash', 'phase', 'eye', 'flip', 'whip', 'dead', 'blink']) out.push([name, await hear(1.5, (b) => b.effect(name, 0.01, { streak: 6 }))]);
    // Everything at once.
    out.push(['all', await hear(6, (b) => {
      b.play({ eye: 4, beat: 0, spb: 0.4, step4: 3, streak: 14 }, 0, 6);
      for (let t = 0.2; t < 5.5; t += 0.4) for (const name of ['lunge', 'smash', 'late']) b.effect(name, t, { streak: 14 });
      b.effect('phase', 2.6);
    })]);
    return out;
  });
  const tell = (m) => `peak ${m.top.toFixed(2)} ${m.loud.toFixed(0)} dB, middle ${m.mid.toFixed(0)} dB`;
  for (const [name, ...m] of list) {
    console.log(`  ${name.padEnd(6)} ${m.map(tell).join('   ')}`);
  }
  for (const [name, ...m] of list) for (const x of m) assert(!x.bad && x.top > 0.06 && x.top <= 1, `${name}: ${tell(x)}`);
  for (const [name, calm, wild, bare, full] of list.slice(0, 6)) {
    assert(calm.loud > -32 && wild.loud < -8, `${name}: neither faint nor deafening`);
    assert(full.mid > bare.mid + 1.5, `${name}: more goes on in the last phase with a streak`);
  }
  // No tune is much louder than another.
  const loud = list.slice(0, 6).map((l) => l[1].loud);
  assert(Math.max(...loud) - Math.min(...loud) < 7, `the tunes are about as loud: ${loud.map((v) => v.toFixed(0))}`);
}, { query: '?debug' });
