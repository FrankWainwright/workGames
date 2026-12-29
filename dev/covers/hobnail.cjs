// Photographs the menu cover for Hobnail inside the real game: a dwarf on the snow, and Cloudwader, 1,000 m tall, walking
// over him. Development only.
//
//   node dev/covers/hobnail.cjs out/                 writes out/hobnail.png
//   node dev/covers/hobnail.cjs out/ all             tries every view in VIEWS: out/hobnail-<name>.png
//
// Then save it as games/hobnail/cover.webp, for example with Pillow (1600 wide, quality 80).
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const [out = '.', which = 'dusk'] = process.argv.slice(2);
// Who it is of; how far off he stands, in which direction from it (radians, 0 is where it goes); where he looks up to (metres
// over the ground), how far to the side; dusk; seconds that go by first; metres from
// the camera to him.
const VIEWS = {
  giant: ['cloudwader', 640, 0.7, 330, -0.12, 0, 20, 5.5],
  step: ['cloudwader', 520, 0.72, 300, -0.2, 0, 21, 6],
  dusk: ['cloudwader', 640, 0.7, 330, -0.12, 0.7, 20, 5.5],
  side: ['cloudwader', 700, 0.95, 330, 0.12, 0, 20, 5.5],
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
      await page.evaluate(([id, far, way, high, side, dusk, wait, back]) => {
        const g = window.__hobnail;
        g.loop.stop();
        const a = g.life.find(id);
        g.begin();
        g.set({ dusk });
        for (let i = 0; i < wait * 20; i++) g.life.step(1 / 20);
        const w = a.yaw + way;
        g.drop(a.x + Math.sin(w) * far, a.z + Math.cos(w) * far);
        g.zoom(back);
        for (let i = 0; i < 24; i++) {
          g.aim(a.x, g.H.Land.at(a.x, a.z) + high, a.z);
          g.set({ yaw: g.view.yaw + side });
          g.frame(1 / 30, performance.now(), i > 20);
        }
      }, VIEWS[name]);
      await page.screenshot({ path: path.join(out, which === 'all' ? `hobnail-${name}.png` : 'hobnail.png') });
      await page.close();
    }),
  );
  await browser.close();
})();
