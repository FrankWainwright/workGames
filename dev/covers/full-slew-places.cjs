// Photographs every circuit of Full Slew for its menus, inside the real game. Development only.
//
//   node dev/covers/full-slew-places.cjs [circuit …]        writes games/full-slew/pictures/<circuit>.webp
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'games/full-slew/pictures');
// Where the camera stands on the road: metres along, right of the middle and up, and where it looks (radians).
const SHOTS = {
  carousel: [417, 0, 11, 0, -0.04],
  nightshift: [504, 0, 11, 0, -0.04],
  infall: [563, 0, 11, 0, -0.04],
  hadal: [1683, 0, 11, 0, -0.04],
  thunderhead: [4705, 0, 11, 0, -0.04],
  crucible: [455, 0, 11, 0, -0.04],
  rime: [445, 0, 11, 0, -0.04],
  gloamwood: [4311, 0, 11, 0, -0.04],
};
const [W, H] = [560, 330];

async function open(browser, id) {
  const page = await browser.newPage({ viewport: { width: W * 2, height: H * 2 } });
  page.on('pageerror', (e) => console.log(id, 'page error:', e.message));
  await page.addInitScript((circuit) => localStorage.setItem('workgames:game:full-slew:prefs', JSON.stringify({ circuit })), id);
  await page.goto(`file://${ROOT}/index.html?debug#/play/full-slew`);
  await page.waitForFunction(() => window.__fullSlew && window.__fullSlew.mode === 'menu' && window.__fullSlew.race, null, { timeout: 60000 });
  await page.addStyleTag({ content: '.kit-overlay, .kit-hud, .fs-hud, .fs-call, .kit-toast, .player__bar { display: none !important; }' });
  await page.evaluate(() => {
    const f = window.__fullSlew;
    f.loop.stop();
    f.project = f.view.camera.updateProjectionMatrix;
  });
  return page;
}
async function photograph(page, at) {
  await page.evaluate(([s, x, h, yaw, pitch]) => {
    const f = window.__fullSlew;
    const { race, track, view } = f;
    const me = race.cars[0];
    // The car itself is out of the picture, behind the camera.
    Object.assign(me, { s: s - 60, v: 0, boosting: false });
    const { camera } = view;
    camera.updateProjectionMatrix = function () {
      const V = camera.position.constructor;
      const p = track.at(s, {});
      camera.position.set(...track.spot(s, x, h));
      camera.up.set(...p.u);
      const [sn, cn] = [Math.sin(yaw), Math.cos(yaw)];
      camera.lookAt(new V(...track.spot(s, x, h)).add(new V(p.f[0] * cn + p.r[0] * sn + p.u[0] * pitch, p.f[1] * cn + p.r[1] * sn + p.u[1] * pitch, p.f[2] * cn + p.r[2] * sn + p.u[2] * pitch)));
      camera.clearViewOffset = () => {};
      camera.setViewOffset = () => {};
      camera.view = null;
      camera.fov = 58;
      f.project.call(camera);
      camera.updateMatrixWorld();
    };
    view.frame(0.4, race, { car: me, camera: 'orbit' });
    view.frame(0, race, { car: me, camera: 'orbit' });
  }, at);
  await page.waitForTimeout(300);
  const png = await page.screenshot();
  const url = await page.evaluate(async ([data, w, h]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [w, h];
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/webp', 0.8);
  }, [png.toString('base64'), W, H]);
  return Buffer.from(url.split(',')[1], 'base64');
}

module.exports = { open, photograph, SHOTS };
if (require.main === module) {
  (async () => {
    const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    fs.mkdirSync(OUT, { recursive: true });
    const wanted = process.argv.slice(2);
    for (const id of wanted.length ? wanted : Object.keys(SHOTS)) {
      const page = await open(browser, id);
      const picture = await photograph(page, SHOTS[id]);
      await page.close();
      fs.writeFileSync(path.join(OUT, `${id}.webp`), picture);
      console.log(id, picture.length);
    }
    await browser.close();
  })();
}
