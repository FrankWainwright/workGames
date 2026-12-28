// Fast Lane's keys, and the other things a player can set or touch: changing keys (keys.js), the radio (radio.js), the
// ink and speed lines, and what the mouse can work in the cockpit. The files without page code are checked in Node, the
// rest in both looks.
//   node dev/tests/t-fast-lane-keys.cjs [rules|comic|classic]
const { run, sleep, ROOT } = require('./harness.cjs');
const path = require('path');

const GPU_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const PREFS = 'workgames:game:fast-lane:prefs';
const must = (ok, message) => {
  if (!ok) throw new Error(message);
};
const same = (a, b, what) => must(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);

function rules() {
  require(path.join(ROOT, 'games/fast-lane/keys.js'));
  require(path.join(ROOT, 'games/fast-lane/radio.js'));
  const { fastLaneKeys: K, fastLaneRadio: R } = globalThis.WorkGames;
  const usual = K.read();
  same(usual, Object.fromEntries(Object.entries(K.ACTIONS).map(([a, { keys }]) => [a, keys])), 'the usual keys');
  const all = Object.values(usual).flat().filter(Boolean);
  must(new Set(all).size === all.length, 'two actions start with the same key');

  // A key that somebody has is swapped, and one that nobody has is only taken.
  let k = K.read();
  same(K.set(k, 'horn', 0, 'KeyQ'), [{ action: 'smoke', code: 'KeyH' }], 'taking the key of Smoke');
  same([k.horn[0], k.smoke[0]], ['KeyQ', 'KeyH'], 'after that');
  same(K.set(k, 'horn', 1, 'KeyF'), [{ action: 'flash', code: null }], 'a key for an empty slot');
  same(K.set(k, 'boost', 0, 'KeyX'), [], 'a key nobody had');
  same(K.set(k, 'left', 0, 'KeyA'), [], 'the other key of the same action');
  same(k.left, ['KeyA', 'ArrowLeft'], 'which swaps the two');
  same(K.set(k, 'drink', 0, null), [], 'emptying a slot');
  // It comes back from the save as it was, and a broken save does no harm.
  same(K.read(JSON.parse(JSON.stringify(k))), k, 'read back');
  same(K.read({ boost: ['ControlLeft', 'KeyA'], left: 'KeyA', smoke: ['KeyQ', 7, 'KeyZ'], nonsense: ['KeyB'] }), { ...usual, boost: [null, 'KeyA'], left: ['ArrowLeft', null] }, 'a broken save');
  for (const code of ['ControlLeft', 'AltRight', 'MetaLeft', 'F5', 'Escape', 'CapsLock']) must(K.refuse(code), `${code} should be refused`);
  for (const code of ['KeyB', 'ShiftLeft', 'Tab', 'Numpad4', 'Slash', 'Enter']) must(!K.refuse(code), `${code} should be allowed`);
  same([K.name('ArrowUp'), K.name('KeyQ', { KeyQ: 'A' }), K.name('Numpad4'), K.short('ShiftLeft'), K.short('Numpad4')], ['↑', 'A', 'Num 4', '⇧', 'N4'], 'names');

  // Every road has its own station, and all of them have something to play that a small speaker can bring.
  const names = R.STATIONS.map((s) => s.name);
  const source = require('fs').readFileSync(path.join(ROOT, 'games/fast-lane/game.js'), 'utf8');
  same([...source.matchAll(/radio: '([^']+)'/g)].map((m) => m[1]).sort(), [...names].sort(), 'the stations of the roads');
  for (const st of R.STATIONS) {
    let notes = 0;
    for (const line of [...(st.bass || []), ...(st.pick || []), ...(st.stab || []), ...(st.lead || []), st.kick, st.snare, st.hat]) must(line === undefined || line.length === 16, `${st.name} has a bar of ${line && line.length} steps`);
    for (let step = 0; step < 16 * 24; step++) {
      for (const n of R.notesAt(st, step)) {
        notes++;
        if (!n.midi) continue;
        const pitch = n.midi + 12 * st.voices[n.part][2];
        must(pitch >= 38 && pitch <= 100 && n.steps >= 1 && n.steps <= 16, `${st.name}, step ${step}: ${JSON.stringify(n)}`);
      }
    }
    must(notes > 150, `${st.name} plays only ${notes} notes in 24 bars`);
  }
  let at = '';
  const round = names.concat('').map(() => (at = R.next(at, 1)));
  same(round, [...names, ''], 'going round the dial');
  same(R.next('', -1), names[names.length - 1], 'going back from off');
  console.log(`[fast-lane-keys-rules] keys and ${names.length} stations: fine`);
}

const page_ = (look) =>
  run(`fast-lane-keys-${look}`, async (page, { shot }) => {
    const F = (fn, arg) => page.evaluate(fn, arg);
    const saved = () => F((k) => JSON.parse(localStorage.getItem(k)), PREFS);
    const open = async () => {
      await F(() => (location.hash = '/play/fast-lane'));
      await page.waitForSelector('.kit-overlay:not([hidden]) >> text=Fast Lane');
    };
    const drive = () => F(() => {
      const G = window.__fastLane;
      G.setRide('street');
      G.setView('cockpit');
      G.start('pinewood', { seed: 4 });
      G.empty();
      G.run.nitro = 3;
    });
    const key = (action, slot = 0) => page.locator(`[data-action="${action}"] .fl-key:not(:disabled)`).nth(slot);
    const note = () => page.textContent('.fl-key-note');
    const kbd = (tool) => page.textContent(`[data-tool="${tool}"] kbd`);
    const button = (name) => page.click(`.kit-overlay button:text-is("${name}")`);
    await F(([k, look]) => localStorage.setItem(k, JSON.stringify({ look, quality: 'low' })), [PREFS, look]); // low: there is no graphics chip here
    await open();

    // ---------------------------------------------------------------- the page
    await button('Keys');
    same(await page.locator('.fl-key-row').count(), 12, 'rows');
    await key('boost').click();
    same(await key('boost').textContent(), 'Press…', 'a slot that waits');
    await page.keyboard.press('ControlLeft');
    must(/belong to Windows/.test(await note()), `Ctrl should be refused: ${await note()}`);
    await page.keyboard.press('x');
    same(await key('boost').textContent(), 'X', 'Nitro');
    // One that is taken: they swap, and the page says so.
    await key('horn').click();
    await page.keyboard.press('q');
    same([await key('horn').textContent(), await key('smoke').textContent()], ['Q', 'H'], 'Horn and Smoke');
    must(/Smoke has H instead/.test(await note()), `the swap should be told: ${await note()}`);
    // Space is a key like any other, and must not press the button it was picked with.
    await key('flash').click();
    await page.keyboard.press('Space');
    same([await key('flash').textContent(), await key('brake', 2).textContent()], ['Space', 'F'], 'Flash and Brake');
    // Escape gives up, and leaves the page open; Delete empties.
    await key('camera').click();
    await page.keyboard.press('Escape');
    same(await key('camera').textContent(), 'C', 'Camera');
    await key('drink').click();
    await page.keyboard.press('Delete');
    same(await key('drink').textContent(), '–', 'Drink');
    must(await key('drink').evaluate((el) => el.classList.contains('is-missing')), 'an action without a key should stand out');
    await shot('page');
    // Leaving with Escape goes back to where it was opened.
    await page.keyboard.press('Escape');
    await page.waitForSelector('.fl-maps');

    // ---------------------------------------------------------------- they work
    await drive();
    same([await kbd('nitro'), await kbd('horn'), await kbd('smoke'), await kbd('flash'), await kbd('drink')], ['X', 'Q', 'H', 'Space', ''], 'the keys on the buttons');
    must(/← → steer · ↓ or F brake/.test(await page.textContent('.fl-help')), `help: ${await page.textContent('.fl-help')}`);
    await page.keyboard.press('ArrowUp');
    must(await F(() => __fastLane.run.boostT === 0), 'the old key still gives nitro');
    await page.keyboard.press('x');
    must(await F(() => __fastLane.run.boostT > 0), 'the new key gives no nitro');
    await page.keyboard.down('q');
    await page.waitForFunction(() => __fastLane.run.horn, null, { timeout: 5000 });
    await page.keyboard.up('q');
    await page.waitForFunction(() => !__fastLane.run.horn, null, { timeout: 5000 });
    // From the pause screen, and back to it. Then the usual ones again.
    await page.keyboard.press('Escape');
    await button('Keys');
    await button('Done');
    await page.waitForSelector('.kit-overlay >> text=Resume');
    await F(() => (location.hash = '/'));
    await page.waitForSelector('.hero');
    await open();
    await button('Keys');
    same([await key('boost').textContent(), await key('horn').textContent(), await key('drink').textContent()], ['X', 'Q', '–'], 'after coming back');
    await button('Usual keys');
    same([await key('boost').textContent(), await key('horn').textContent(), await key('drink').textContent(), await key('brake', 2).textContent()], ['↑', 'H', 'E', 'Space'], 'the usual keys');
    await button('Done');

    // ---------------------------------------------------------------- lines
    // From the pause screen, where the picture stands still.
    await F(() => {
      __fastLane.start('pinewood', { seed: 4 });
      __fastLane.simulate(4);
    });
    await page.keyboard.press('Escape');
    await page.click('.kit-overlay button:has-text("Camera")');
    if (look === 'comic') {
      const ink = page.locator('[data-field="ink"] input[type=number]');
      const thick = () => page.evaluate(() => {
        // How much of the road picture is as dark as the ink.
        __fastLane.draw();
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 180;
        const g = c.getContext('2d');
        g.drawImage(document.querySelector('.fl-canvas'), 0, 0, 320, 180);
        const d = g.getImageData(0, 0, 320, 180).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
        return sum / d.length;
      });
      const seen = [];
      for (const v of ['0', '100', '150']) {
        await ink.fill(v);
        await ink.press('Tab');
        await sleep(150);
        seen.push([await thick(), await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.ck .l1')).strokeWidth))]);
      }
      must(seen[0][1] === 0 && seen[1][1] > 3 && seen[2][1] > seen[1][1] * 1.4, `lines of the interior: ${seen.map((s) => s[1])}`);
      must(seen[0][0] > seen[1][0] + 1 && seen[1][0] > seen[2][0] + 0.5, `more ink should be darker: ${seen.map((s) => s[0].toFixed(1))}`);
      await ink.fill('40');
      await ink.press('Tab');
      same((await saved()).lines, { ink: 40 }, 'the saved lines');
      await ink.fill('100');
      await ink.press('Tab');
    } else must((await page.locator('.fl-cam-lines').count()) === 0, 'the classic look has no ink to change');
    await button('Done');
    await page.waitForSelector('.kit-overlay >> text=Resume');

    // ---------------------------------------------------------------- hands on the dash
    await drive();
    await sleep(200);
    const box = (id) => page.locator(`[data-reach="${id}"]`).boundingBox();
    const middle = async (id, fx = 0.5, fy = 0.5) => {
      const b = await box(id);
      return [b.x + b.width * fx, b.y + b.height * fy];
    };
    const shows = () => page.evaluate(() => document.querySelector('[data-radio], .fl-radio').textContent);
    same(await shows(), 'PINE FM 97.1', "the road's own station");
    await page.mouse.click(...(await middle('radio', 0.3)));
    same(await shows(), 'RADIO OFF', 'one to the left');
    await page.mouse.move(...(await middle('radio')));
    await page.mouse.wheel(0, 100);
    await page.waitForFunction(() => /PINE/.test(document.querySelector('[data-radio], .fl-radio').textContent), null, { timeout: 5000 });
    await page.keyboard.press('r');
    same(await shows(), 'SURF 101.4', 'the key');
    same((await saved()).station, 'SURF 101.4', 'the saved station');
    // A vent: drag to aim, click to shut.
    await page.mouse.move(...(await middle('vent-0')));
    await page.mouse.down();
    await page.mouse.move(...(await middle('vent-0', 0.9, 0.1)), { steps: 4 });
    await page.mouse.up();
    await page.mouse.click(...(await middle('vent-1')));
    const { vents } = await saved();
    must(vents[0].x > 0.6 && vents[0].y < -0.6 && !vents[0].shut && vents[1].shut, `vents: ${JSON.stringify(vents)}`);
    // The horn, for as long as it is held.
    await page.mouse.move(...(await middle('horn')));
    await page.mouse.down();
    await page.waitForFunction(() => __fastLane.run.horn, null, { timeout: 5000 });
    await page.mouse.up();
    await page.waitForFunction(() => !__fastLane.run.horn, null, { timeout: 5000 });
    // The dice: they follow the hand, and swing on when it lets go.
    if (look === 'comic') {
      const angle = () => page.evaluate(() => parseFloat((document.querySelector('.ck-charm').style.transform.match(/-?[\d.]+/) || [0])[0]));
      await page.mouse.move(...(await middle('dice')));
      await page.mouse.down();
      await page.mouse.move(...(await middle('dice', 2, 0.6)), { steps: 5 });
      await page.waitForFunction(() => parseFloat(document.querySelector('.ck-charm').style.transform.slice(7)) < -40, null, { timeout: 5000 });
      await shot('dice');
      await page.mouse.up();
      await page.waitForFunction(() => parseFloat(document.querySelector('.ck-charm').style.transform.slice(7)) > 3, null, { timeout: 8000 });
      must(Math.abs(await angle()) < 90, 'the dice should hang down again');
    }
    // None of that steered, and the rest of the window still does.
    must(await F(() => Math.abs(__fastLane.run.steer) < 0.02), 'working the dash steered the car');
    await page.mouse.move(900, 250);
    await page.mouse.down();
    await page.waitForFunction(() => __fastLane.run.steer > 0.1, null, { timeout: 5000 });
    await page.mouse.up();
    // The radio is made of real sound: it plays when the sound is on, and not on the motorbike.
    await page.keyboard.press('m');
    await page.waitForFunction(() => __fastLane.station === 'SURF 101.4', null, { timeout: 5000 });
    await F(() => {
      __fastLane.setRide('bike');
      __fastLane.start('pinewood', { seed: 4 });
      __fastLane.empty();
    });
    await page.waitForFunction(() => __fastLane.station === '', null, { timeout: 5000 });
    await page.keyboard.press('m');
    same(await page.locator('.fl-hold').count(), 1, 'on the motorbike only the horn is in reach, things');
    await shot('bike');
  }, { query: '?debug', args: GPU_ARGS, viewport: { width: 960, height: 600 } });

(async () => {
  const only = process.argv[2];
  if (!only || only === 'rules') rules();
  await Promise.all(['comic', 'classic'].filter((look) => !only || only === look).map(page_));
})().catch((error) => {
  console.error(error.stack);
  process.exitCode = 1;
});
