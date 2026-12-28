// A game controller made of nothing, for the tests: the browser is told that it has one, and the test holds it.
//   const pad = await plug(page);
//   await pad.tap('a');  await pad.hold('rt', 1);  await pad.stick(1, 0);  await pad.right(0, -1);  await pad.letGo();
const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right', 'home'];

/** Everything a page needs to believe in the controllers in window.__fake. Call again after a page has been loaded again. */
async function plug(page, { count = 1, mapping = 'standard', id = 'Test Pad (STANDARD GAMEPAD)', buttons = 17, axes = [0, 0, 0, 0] } = {}) {
  await page.evaluate(
    ({ count, mapping, id, buttons, axes }) => {
      window.__fake = Array.from({ length: count }, (_, index) => ({
        id, index, connected: true, mapping, axes: axes.slice(), timestamp: 0,
        buttons: Array.from({ length: buttons }, () => ({ value: 0, pressed: false, touched: false })),
      }));
      navigator.getGamepads = () => window.__fake.slice();
      window.__frames = async (n = 2) => {
        for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r));
      };
      window.__set = (i, value, seat = 0) => (window.__fake[seat].buttons[i] = { value, pressed: value > 0.5, touched: value > 0 });
      for (const gamepad of window.__fake) window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad }));
    },
    { count, mapping, id, buttons, axes },
  );
  const at = (name) => (typeof name === 'number' ? name : NAMES.indexOf(name));
  const axis = (from) => (x, y, seat = 0) =>
    page.evaluate(async ({ x, y, seat, from }) => {
      window.__fake[seat].axes[from] = x;
      window.__fake[seat].axes[from + 1] = y;
      await window.__frames(2);
    }, { x, y, seat, from });
  return {
    /** Down for a few frames and up again. */
    tap: (name, { frames = 3, seat = 0 } = {}) =>
      page.evaluate(async ({ i, frames, seat }) => {
        window.__set(i, 1, seat);
        await window.__frames(frames);
        window.__set(i, 0, seat);
        await window.__frames(3);
      }, { i: at(name), frames, seat }),
    hold: (name, value = 1, seat = 0) =>
      page.evaluate(async ({ i, value, seat }) => {
        window.__set(i, value, seat);
        await window.__frames(3);
      }, { i: at(name), value, seat }),
    stick: axis(0),
    right: axis(2),
    letGo: () =>
      page.evaluate(async () => {
        for (const p of window.__fake) {
          p.axes.fill(0);
          p.buttons.forEach((_, i) => window.__set(i, 0, p.index));
        }
        await window.__frames(3);
      }),
    unplug: () =>
      page.evaluate(async () => {
        window.__fake = [];
        await window.__frames(3);
      }),
  };
}

/** The buttons of the panel in front (or of the page) that the ring cannot get to from where it is. Needs ?debug. */
const lost = (page) =>
  page.evaluate(() => {
    const scope = window.__pad.scope();
    // The arrow in the corner counts where nothing but the shade of the panel lies over it.
    const arrow = document.querySelector('.player__back');
    const box = arrow && arrow.getBoundingClientRect();
    const top = arrow && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    const out = arrow && !scope.contains(arrow) && top && (arrow.contains(top) || top.matches('.kit-overlay')) ? [arrow] : [];
    const wanted = [...scope.querySelectorAll('button, a[href], input, select'), ...out].filter(
      (el) => !el.disabled && el.type !== 'hidden' && el.tabIndex >= 0 && el.checkVisibility({ visibilityProperty: true }) && !el.closest('[data-pad-skip], [inert], [aria-hidden="true"]') && getComputedStyle(el).pointerEvents !== 'none',
    );
    const start = scope.contains(document.activeElement) && document.activeElement !== document.body ? document.activeElement : wanted[0];
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length) {
      const from = queue.shift();
      const slider = from && from.matches('input[type="range"]');
      for (const [dx, dy] of slider ? [[0, -1], [0, 1]] : [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        from.focus({ preventScroll: true });
        from.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        window.__pad.jump(dx, dy);
        const to = document.activeElement;
        if (!seen.has(to)) {
          seen.add(to);
          queue.push(to);
        }
      }
    }
    start.focus({ preventScroll: true });
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.value || el.tagName).trim().slice(0, 40);
    return { reached: wanted.filter((el) => seen.has(el)).map(name), lost: wanted.filter((el) => !seen.has(el)).map(name) };
  });

module.exports = { plug, lost, NAMES };
