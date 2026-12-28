// The cockpit of Fast Lane in windows of every shape: ultrawide, 4:3, tablets and phones both ways up, every ride, both
// looks. The dash has to leave the road in view, the mirror has to be on screen, and nothing may lie over the mirror or
// the speed. The bonnet may not hide the road. One picture of each is saved in shots/. The other cameras are checked for the same, without mirror and dash.
//   node dev/tests/t-fast-lane-shapes.cjs [comic|classic]
const { run, sleep } = require('./harness.cjs');

const GPU_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SHAPES = {
  '32x9': [1920, 540], '21x9': [1720, 720], '16x9': [1280, 720], '4x3': [1024, 768], '5x4': [960, 768], 'tablet': [768, 1024],
  'phone': [844, 390], 'small-phone': [667, 375], 'phone-up': [390, 844], 'small-phone-up': [360, 640],
};
const RIDES = ['street', 'muscle', 'micro', 'bike'];
// Pictures of the two that differ most; the others are only measured.
const PICTURED = ['street', 'bike'];

const measure = (view) => {
  const inside = view === 'cockpit';
  const F = window.__fastLane;
  const W = innerWidth;
  const H = innerHeight;
  const box = (el) => {
    const r = el && el.getBoundingClientRect();
    return r && r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null;
  };
  const $ = (q) => document.querySelector(q);
  const meets = (a, b) => !!a && !!b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
  const speed = box(inside ? $('.ck-gauges .digits') || $('.fl-dig') : $('.fl-speedo'));
  const things = {
    mirror: inside ? box($('.fl-mirror')) : null, score: box($('.kit-hud')), help: box($('.fl-help')), combo: box($('.fl-combo')), warning: box($('.fl-rear')), braking: box($('.fl-brake')),
    ...Object.fromEntries([...document.querySelectorAll('.fl-tool')].map((el) => [`button ${el.dataset.tool}`, box(el)])),
  };
  const wrong = [];
  for (const [name, b] of Object.entries(things)) {
    if (!b) continue;
    if (b.l < -1 || b.t < -1 || b.r > W + 1 || b.b > H + 1) wrong.push(`${name} is off the screen (${[b.l, b.t, b.r, b.b].map(Math.round)})`);
    if (name !== 'mirror' && meets(b, things.mirror)) wrong.push(`${name} lies over the mirror`);
    if (name !== 'mirror' && meets(b, speed)) wrong.push(`${name} lies over the speed`);
    if (/button/.test(name) && meets(b, things.help)) wrong.push(`the help lies over ${name}`);
  }
  if (inside && !things.mirror) wrong.push('no mirror');
  if (!things.help) wrong.push('no help');
  if (!speed) wrong.push('no speed');
  else if (speed.b - speed.t < 8) wrong.push(`the speed is ${(speed.b - speed.t).toFixed(1)} px high`);
  if (!inside) return wrong;
  const dash = parseFloat($('.fl').style.getPropertyValue('--fl-dash')) / H;
  if (!(dash > 0.1 && dash < 0.47)) wrong.push(`the dash takes ${Math.round(dash * 100)}% of the height`);
  // What stands on the bonnet must not hide the road: how far ahead is the first of it that shows? The camera looks
  // along the road, 0.3 m down over 40 m.
  const parts = [...document.querySelectorAll('[data-part="bonnet"] *')].map((el) => el.getBoundingClientRect()).filter((r) => r.height);
  const top = Math.min(H - dash * H, ...parts.map((r) => r.top));
  const down = Math.atan(((top - H / 2) / (H / 2)) * Math.tan((F.camera.fov * Math.PI) / 360)) + Math.atan(0.3 / 40) - (F.cams.cockpit.tilt * Math.PI) / 180;
  const first = down > 0 ? F.cams.cockpit.height / Math.tan(down) : Infinity;
  if (first > 18) wrong.push(`the road shows only from ${first.toFixed(0)} m ahead`);
  // Three lanes have to be in view, and the sides must not be torn apart.
  const cam = F.camera;
  const across = (2 * Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) * 180) / Math.PI;
  if (across < 42 || across > 135) wrong.push(`the camera sees ${Math.round(across)}° across`);
  return wrong;
};

const only = process.argv[2];
const looks = ['comic', 'classic'].filter((look) => !only || look === only);
Promise.all(looks.map((look) =>
  run(`fast-lane-shapes-${look}`, async (page, { shot }) => {
    await page.evaluate((look) => localStorage.setItem('workgames:game:fast-lane:prefs', JSON.stringify({ look })), look);
    await page.evaluate(() => (location.hash = '/play/fast-lane'));
    await page.waitForSelector('.kit-overlay:not([hidden]) >> text=Fast Lane');
    const wrong = [];
    for (const [shape, [width, height]] of Object.entries(SHAPES)) {
      await page.setViewportSize({ width, height });
      await sleep(120);
      for (const ride of RIDES) {
        await page.evaluate((ride) => {
          const F = window.__fastLane;
          F.setRide(ride);
          F.setView('cockpit');
          F.start('cargo', { seed: 6, auto: true });
          F.simulate(3);
          F.draw();
        }, ride);
        await page.waitForFunction(() => document.querySelector('.fl').dataset.view === 'cockpit');
        for (const w of await page.evaluate(measure, 'cockpit')) wrong.push(`${shape} ${ride}: ${w}`);
        if (PICTURED.includes(ride)) await shot(`${shape}-${ride}`);
      }
      for (const view of ['chase', 'top']) {
        await page.evaluate(([view]) => {
          const F = window.__fastLane;
          F.setRide('street');
          F.setView(view);
          F.start('cargo', { seed: 6, auto: true });
          F.simulate(3);
          F.draw();
        }, [view]);
        await page.waitForFunction((view) => document.querySelector('.fl').dataset.view === view, view);
        for (const w of await page.evaluate(measure, view)) wrong.push(`${shape} ${view}: ${w}`);
      }
    }
    if (wrong.length) throw new Error(wrong.join('\n  '));
    console.log(`[fast-lane-shapes-${look}] ${Object.keys(SHAPES).length} shapes, ${RIDES.length} rides, three cameras: nothing covered, nothing off the screen`);
  }, { query: '?debug', args: GPU_ARGS, viewport: { width: 1280, height: 720 } })));
