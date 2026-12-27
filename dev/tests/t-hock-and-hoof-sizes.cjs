// The yard's pages of Hock and Hoof in every size of window: the day bar never covers a panel, no panel
// covers the arrow that leaves the game, and every button is on the screen. `node dev/tests/t-hock-and-hoof-sizes.cjs list` prints every fault instead of only the first ten.
const assert = require('assert');
const { run } = require('./harness.cjs');
const { args, open, button } = require('./hock-page.cjs');

const SIZES = [[1280, 720], [1100, 700], [1024, 768], [1024, 600], [900, 640], [800, 500], [844, 390], [768, 1024], [720, 900], [390, 844], [360, 640]];

run('hock-sizes', async (page, { shot }) => {
  await open(page);
  await button(page, 'Open the yard');
  const bad = [];
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    const wrong = await page.evaluate(async () => {
      const Y = G.page;
      const press = (text) => {
        const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && x.textContent.includes(text));
        if (!b) throw new Error(`no button "${text}"`);
        b.click();
      };
      const home = () => Y.open(Y.who.id);
      const PAGES = {
        home,
        care: () => (home(), press('Care')),
        adopt: () => Y.adoption(),
        meet: () => (Y.adoption(), document.querySelector('.hh-offer').click()),
        more: () => (home(), press('More')),
        coats: () => (home(), press('More'), press('Coat book')),
        breeding: () => (home(), press('More'), press('Breeding')),
      };
      const out = [];
      for (const [name, show] of Object.entries(PAGES)) {
        show();
        await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => 0)));
        const box = (q) => document.querySelector(q).getBoundingClientRect();
        const [a, b] = [box('.kit-panel'), box('.hh-day')];
        const over = Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top);
        if (over > 1) out.push(`${name}: the day bar covers ${over.toFixed(0)} px of the panel`);
        const leave = document.elementFromPoint(36, 34);
        if (leave.closest('.kit-panel')) out.push(`${name}: the panel covers the way out`);
        if (a.top < 0 || a.bottom > innerHeight + 1) out.push(`${name}: the panel runs off the screen`);
        for (const x of document.querySelectorAll('.kit-buttons .kit-btn')) {
          const r = x.getBoundingClientRect();
          if (r.top < 0 || r.left < 0 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1) out.push(`${name}: "${x.textContent}" is off the screen`);
        }
      }
      return out;
    });
    if (width === 800 || width === 844 || width === 1280) {
      await page.evaluate(() => (G.page.open(G.page.who.id), look()));
      await shot(`${width}`);
    }
    bad.push(...wrong.map((x) => `${width} x ${height}, ${x}`));
  }
  if (process.argv[2] === 'list') console.log(bad.join('\n'));
  assert(!bad.length, `${bad.length} faults:\n${bad.slice(0, 10).join('\n')}`);
}, { args, query: '?debug' });
