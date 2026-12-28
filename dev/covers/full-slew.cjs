// Photographs the menu cover for Full Slew inside the real game, with the camera moved to a better spot. Development only.
//
//   node dev/covers/full-slew.cjs games/full-slew/cover.webp [quality]
//
// A .webp is encoded by the browser itself, so nothing else is needed. A .png is saved as it is.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const [out = 'cover.png', quality = 0.84] = process.argv.slice(2);

// Where the race is stopped, and the camera: metres right of, above and ahead of the player's car.
const SHOT = { circuit: 'carousel', craft: 'castor', from: 330, car: { v: 262, side: 1, x: -1.5, dir: 0.02, slip: 0.5 }, at: [3.9, 2.4, -10], look: [-0.7, 2, 2], fov: 50, roll: 0.06 };

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.addInitScript(([circuit, craft]) => localStorage.setItem('workgames:game:full-slew:prefs', JSON.stringify({ circuit, craft })), [SHOT.circuit, SHOT.craft]);
  await page.goto(`file://${ROOT}/index.html?debug#/play/full-slew`);
  await page.waitForFunction(() => window.__fullSlew, null, { timeout: 60000 });
  await page.addStyleTag({ content: '.kit-overlay, .kit-hud, .fs-hud, .fs-call, .kit-toast, .player__bar { display: none !important; }' });
  await page.waitForFunction(() => window.__fullSlew.mode === 'menu' && window.__fullSlew.race, null, { timeout: 60000 });
  await page.evaluate(() => window.__fullSlew.begin('race'));
  await page.waitForFunction(() => window.__fullSlew.mode === 'drive', null, { timeout: 60000 });
  await page.evaluate((shot) => {
    const f = window.__fullSlew;
    f.loop.stop();
    const { race, track, view, FS } = f;
    const hands = { eye: 0.85, nerve: 0.95, thrift: 0.5, lane: 0 };
    while (race.cars[0].s < shot.from) race.step(1 / 60, FS.pilot(race.cars[0], track, hands));
    // The rivals close behind, sliding through the same bend.
    const me = race.cars[0];
    const pack = [[-13, 5.5], [-20, -5], [-30, 2], [-43, 8], [-52, -4], [-66, 3], [-80, -7]];
    race.cars.slice(1).forEach((car, i) => Object.assign(car, { s: me.s + pack[i][0], x: pack[i][1], v: 262, h: 0, air: false, down: 0, stun: 0, energy: 0.6 }));
    const render = view.renderer.render;
    view.renderer.render = () => {};
    const pose = () => {
      for (const [i, car] of race.cars.entries()) {
        const c = shot.car;
        Object.assign(car, { v: c.v, side: c.side, dir: c.dir, nose: c.dir + c.slip * (1 - i * 0.05), steer: 0.7, scraping: false, boosting: i === 0 || i === 3 });
      }
    };
    // A second of sliding lays the ribbons.
    for (let i = 0; i < 40; i++) {
      pose();
      for (const [j, car] of race.cars.entries()) {
        car.s += 262 / 60;
        car.x = j ? pack[j - 1][1] : c0(i);
      }
      view.frame(1 / 60, race, { car: me, camera: 'chase' });
    }
    function c0(i) {
      return shot.car.x - (39 - i) * 0.06;
    }
    view.renderer.render = render;
    // Then the camera goes where the picture is.
    const { camera } = view;
    const project = camera.updateProjectionMatrix;
    camera.updateProjectionMatrix = function () {
      const V = camera.position.constructor;
      const p = track.at(me.s, {});
      const spot = ([x, h, z]) => new V(p.x + p.r[0] * (me.x + x) + p.u[0] * h + p.f[0] * z, p.y + p.r[1] * (me.x + x) + p.u[1] * h + p.f[1] * z, p.z + p.r[2] * (me.x + x) + p.u[2] * h + p.f[2] * z);
      camera.position.copy(spot(shot.at));
      camera.up.set(...p.u);
      camera.lookAt(spot(shot.look));
      camera.rotateZ(shot.roll);
      camera.fov = shot.fov;
      project.call(camera);
      camera.updateMatrixWorld();
    };
    view.frame(0, race, { car: me, camera: 'orbit' });
  }, SHOT);
  await page.waitForTimeout(500);
  const png = await page.screenshot();
  if (!/\.webp$/.test(out)) fs.writeFileSync(out, png);
  else {
    const url = await page.evaluate(async ([data, q]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [1920, 1080];
      c.getContext('2d').drawImage(img, 0, 0, 1920, 1080);
      return c.toDataURL('image/webp', q);
    }, [png.toString('base64'), +quality]);
    fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(out, fs.statSync(out).size);
  await browser.close();
})();
