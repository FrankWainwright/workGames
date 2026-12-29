// Photographs the menu cover for Hobnail inside the real game: a dwarf on the square of Rimside next to his truck, and
// Cloudwader, 1,000 m tall, walking past behind the roofs. Development only.
//
//   node dev/covers/hobnail.cjs out/                 writes out/hobnail.png
//   node dev/covers/hobnail.cjs out/ all             tries every view in VIEWS: out/hobnail-<name>.png
//
// Then save it as games/hobnail/cover.webp, for example with Pillow (1600 wide, quality 80).
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const [out = '.', which = 'square'] = process.argv.slice(2);
// Where he stands and where he looks (metres on the map, height over the ground), how far to the side he stands in the picture,
// dusk, metres from the camera to him, and where Cloudwader is on his way. No place: where the game starts.
const VIEWS = {
  square: { up: 0.36, side: -0.06, dusk: 0.35, back: 3.6 },
  quay: { at: [560, -1560], of: 'cloudwader', high: 330, side: -0.12, dusk: 0.6, back: 5 },
  street: { town: 'bellows', side: -0.3, up: 0.1, dusk: 0.7, back: 4.5 },
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const names = which === 'all' ? Object.keys(VIEWS) : [which];
  await Promise.all(
    names.map(async (name) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: which === 'all' ? 1 : 1.5 });
      page.on('pageerror', (e) => console.log('page error:', e.message));
      await page.addInitScript(() => localStorage.setItem('workgames:game:hobnail:prefs', JSON.stringify({ graphics: 'high', suit: 'snow', cam: 1, hints: false })));
      await page.goto(`file://${ROOT}/index.html?debug&fancy#/play/hobnail`);
      await page.waitForFunction(() => window.__hobnail && window.__hobnail.mode === 'title', null, { timeout: 90000 });
      await page.addStyleTag({ content: '.hb-hud, .kit-hud, .kit-overlay, .player__bar, .kit-toast { display: none !important }' });
      await page.evaluate((v) => {
        const g = window.__hobnail;
        g.loop.stop();
        [...document.querySelectorAll('.kit-overlay button')].find((b) => /Start as/.test(b.textContent)).click();
        if (v.town) g.GO.town(v.town);
        if (v.at) g.drop(...v.at);
        g.zoom(v.back);
        const a = v.of && g.life.find(v.of);
        if (a) g.aim(a.x, v.high, a.z);
        g.set({ dusk: v.dusk, yaw: g.view.yaw + (v.side || 0), ...('up' in v ? { pitch: v.up } : {}) });
        for (let i = 0; i < 40; i++) g.frame(1 / 30, performance.now(), i > 36);
      }, VIEWS[name]);
      await page.screenshot({ path: path.join(out, which === 'all' ? `hobnail-${name}.png` : 'hobnail.png') });
      await page.close();
    }),
  );
  await browser.close();
})();
