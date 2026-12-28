// Photographs the menu cover for Eyesore inside the real game: the speck has just gone through the glass of a ring, which
// flies to pieces, and the next plates are already closing in. Development only.
//
//   node dev/covers/eyesore.cjs out/                        writes out/eyesore.png
//   node dev/covers/eyesore.cjs out/ 0 20 29.15 0.8 name    eye, seed, second, how close, file name
//
// Then save it as games/eyesore/cover.webp, for example with Pillow (1600 wide, quality 80).
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const [out = '.', eye = 0, seed = 32, second = 17.96, close = 0.72, name = 'eyesore'] = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  // fancy: the full picture, though there is no graphics chip here
  await page.goto(`file://${ROOT}/index.html?debug&fancy#/play/eyesore`);
  await page.waitForFunction(() => window.__eyesore);
  await page.addStyleTag({ content: '.kit-hud, .kit-overlay, .player__bar, .ey-hint { display: none !important }' });
  const told = await page.evaluate(
    ({ eye, seed, second, close }) => {
      const e = window.__eyesore;
      const E = window.Eyesore;
      e.hold = 1e9;
      e.saved.taught = 9;
      e.start(eye, seed);
      e.hold = 1e9;
      const { G, press } = e;
      const word = press.word;
      press.word = (text, x, y, size, ...o) => size < 70 && word.call(press, text, x, y, size, ...o); // only the number in the pupil
      const begin = press.begin;
      press.begin = (scene) => begin.call(press, { ...scene, zoom: scene.zoom * close }); // to see that it is an eye
      const pilot = E.makePilot(G, 'show', 1);
      // Only the last part of the way there is drawn: that is slow without a chip.
      while (G.t < second) {
        for (let i = 0; i < 4 && G.t < second; i++) G.step(pilot());
        if (G.t > second - 0.6) e.draw(1 / 60, 1);
      }
      return { t: G.t, sore: G.sore, streak: G.streak };
    },
    { eye: +eye, seed: +seed, second: +second, close: +close },
  );
  await page.screenshot({ path: path.join(out, `${name}.png`), timeout: 90000 });
  console.log(name, JSON.stringify(told));
  await browser.close();
})();
