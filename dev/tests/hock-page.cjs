// What the browser tests of Hock and Hoof share: opening the game, riding it with real key events, and looking at it.
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const open = async (page) => {
  await page.evaluate(() => (location.hash = '/play/hock-and-hoof'));
  await page.waitForFunction(() => window.__hockAndHoof, null, { timeout: 60000 });
  await page.evaluate(() => {
    const G = (window.G = window.__hockAndHoof);
    G.loop.stop(); // the software renderer is slow, so the test moves time on and paints only when it looks
    const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
    window.tap = (code) => (send('keydown', code), send('keyup', code));
    window.go = (secs) => {
      for (let t = 0; t < secs; t += 1 / 60) G.step(1 / 60, false);
    };
    window.look = () => G.view.frame(1 / 60);
    /** By how many degrees the camera looks past this place, to the left or right. */
    window.aimed = ({ x, z }) => {
      const cam = G.view.three;
      const to = cam.getWorldDirection(cam.position.clone());
      return Math.abs(G.H.near(Math.atan2(z - cam.position.z, x - cam.position.x) - Math.atan2(to.z, to.x))) * 57.3;
    };
    /** Ride the test with the keys, as well as a careful person would. */
    window.rideOn = (secs) => {
      const { H } = G;
      const held = { steer: '', stride: '' };
      const hold = (what, code) => {
        if (held[what] === code) return;
        if (held[what]) send('keyup', held[what]);
        if (code) send('keydown', code);
        held[what] = code;
      };
      let wait = 0;
      let t = 0;
      for (; t < secs && G.mode === 'ride' && !G.judge.done; t += 1 / 60) {
        const { judge, test, rider } = G;
        const horse = G.view.horse;
        const q = test.path.at(judge.s + 1.8 + horse.speed * 0.7);
        const a = H.near(Math.atan2(-(q.z - horse.at.z), q.x - horse.at.x) - horse.at.heading);
        hold('steer', Math.abs(a) < 0.06 ? '' : a > 0 ? 'ArrowLeft' : 'ArrowRight');
        const next = test.changes.find((c) => c.s > judge.s - 0.5);
        const want = test.paceAt(judge.s);
        const gait = next && next.s - judge.s < (next.to === 'halt' ? horse.speed ** 2 / 5 + 1 : horse.speed * 0.5) ? next.to : want.gait;
        const by = H.GAITS.indexOf(gait) - rider.gait;
        if ((wait -= 1 / 60) <= 0 && by) tap(by > 0 ? 'ArrowUp' : 'ArrowDown'), (wait = 0.12);
        hold('stride', want.stride > 0 ? 'KeyE' : want.stride < 0 ? 'KeyQ' : '');
        G.step(1 / 60, false);
      }
      hold('steer', '');
      hold('stride', '');
      return t;
    };
    /** Jump the course with the keys. until: stop when this is true. bad: ask for the wrong strides on purpose. */
    window.jumpOn = (secs, until, bad = false) => {
      const { H } = G;
      const held = { steer: '', stride: '' };
      const hold = (what, code) => {
        if (held[what] === code) return;
        if (held[what]) send('keyup', held[what]);
        if (code) send('keydown', code);
        held[what] = code;
      };
      let wait = 0;
      let t = 0;
      for (; t < secs && G.mode === 'ride' && !(until && until()); t += 1 / 60) {
        const { round, rider } = G;
        const horse = G.view.horse;
        const { path } = round.way;
        const at = (d) => path.at(Math.min(path.length, round.line.s + d));
        const q = at(1.5 + horse.speed * (Math.abs(at(2).k) > 0.05 ? 0.42 : 0.62));
        const a = H.near(Math.atan2(-(q.z - horse.at.z), q.x - horse.at.x) - horse.at.heading);
        hold('steer', Math.abs(a) < 0.05 ? '' : a > 0 ? 'ArrowLeft' : 'ArrowRight');
        if ((wait -= 1 / 60) <= 0 && rider.gait < 3 && horse.doing !== 'refuse' && !(horse.speed < 0.3 && Math.abs(a) > 0.6) && !round.done) tap('ArrowUp'), (wait = 0.25);
        const s = round.sight;
        hold('stride', !s || Math.abs(s.over) < 0.12 ? '' : (s.over > 0) !== bad ? 'KeyE' : 'KeyQ');
        G.step(1 / 60, false);
      }
      hold('steer', '');
      hold('stride', '');
      return t;
    };
    /** Ride out along the path with the keys, as far as s metres. pace: 1 walk to 4 gallop. */
    window.hackOn = (to, pace = 3) => {
      const { H } = G;
      let held = '';
      let wait = 0;
      let t = 0;
      for (; t < 260 && G.mode === 'ride' && G.play.out.s < to && !G.play.out.done; t += 1 / 60) {
        const { out, trail } = G.play;
        const horse = G.view.horse;
        const p = trail.path.at(out.s + 2.5 + horse.speed * 0.75);
        const a = H.near(Math.atan2(-(p.z - horse.at.z), p.x - horse.at.x) - horse.at.heading);
        const code = Math.abs(a) < 0.05 ? '' : a > 0 ? 'ArrowLeft' : 'ArrowRight';
        if (code !== held) {
          if (held) send('keyup', held);
          if (code) send('keydown', code);
          held = code;
        }
        if ((wait -= 1 / 60) < 0) {
          wait = 0.3;
          if (G.rider.gait < pace) tap('ArrowUp');
          else if (G.rider.gait > pace) tap('ArrowDown');
        }
        G.step(1 / 60, false);
      }
      if (held) send('keyup', held);
      return t;
    };
    /** Ride the cross-country with the keys. until: stop when this is true. */
    window.crossOn = (secs, until) => {
      const { H } = G;
      const { land, run, course } = G.play;
      const held = { steer: '', stride: '' };
      const hold = (what, code) => {
        if (held[what] === code) return;
        if (held[what]) send('keyup', held[what]);
        if (code) send('keydown', code);
        held[what] = code;
      };
      let [wait, plan, t, last, since] = [0, 0, 0, -1, 0];
      let way = [];
      for (; t < secs && G.mode === 'ride' && !run.done && !(until && until()); t += 1 / 60) {
        const { horse } = G.view;
        const f = run.to;
        const fence = run.next < course.fences.length;
        const [a, c] = H.seen(f, horse.at.x, horse.at.z);
        const lined = !fence || (a < -1.5 && Math.abs(c) < 1.2 - a * 0.22 && Math.abs(H.near(horse.at.heading - f.turn)) < 0.75);
        since = last === run.next ? since + 1 / 60 : 0;
        if ((plan -= 1 / 60) < 0 || last !== run.next) {
          plan = 1.5;
          last = run.next;
          const back = f.water ? 9 : 18 + (since > 40 ? Math.floor(since / 20) * 5 : 0);
          way = lined ? [] : H.CROSS.wayOver(land, horse.at, { x: f.x - Math.cos(f.turn) * back, z: f.z + Math.sin(f.turn) * back }).points;
          way.push([f.x, f.z]);
        }
        let from = 0;
        way.forEach((w, i) => Math.hypot(w[0] - horse.at.x, w[1] - horse.at.z) < Math.hypot(way[from][0] - horse.at.x, way[from][1] - horse.at.z) && (from = i));
        let q = way.slice(from).find((w) => Math.hypot(w[0] - horse.at.x, w[1] - horse.at.z) > 4 + horse.speed * 0.8) || [f.x, f.z];
        if (lined && fence) {
          const d = a + Math.min(-a - 0.2, 4 + horse.speed * 0.5);
          q = [f.x + Math.cos(f.turn) * d, f.z - Math.sin(f.turn) * d];
        }
        const turn = H.near(Math.atan2(-(q[1] - horse.at.z), q[0] - horse.at.x) - horse.at.heading);
        hold('steer', Math.abs(turn) < 0.05 ? '' : turn > 0 ? 'ArrowLeft' : 'ArrowRight');
        const gait = Math.abs(turn) > 1.1 && horse.speed > 3 ? 2 : 3;
        if ((wait -= 1 / 60) < 0 && horse.doing === 'go' | horse.doing === 'halt' && G.rider.gait !== gait) tap(G.rider.gait < gait ? 'ArrowUp' : 'ArrowDown'), (wait = 0.25);
        const s = run.sight;
        hold('stride', !s || Math.abs(s.over) < 0.12 ? '' : s.over > 0 ? 'KeyE' : 'KeyQ');
        G.step(1 / 60, false);
      }
      hold('steer', '');
      hold('stride', '');
      return t;
    };
    /** Ride across the Chase to a place, or to { x, z }, with the keys. near: how close is there. Returns the seconds it took. */
    window.roamTo = (to, { pace = 3, near = 8, secs = 200 } = {}) => {
      const { H } = G;
      const { land } = G.play;
      const goal = to.x === undefined ? land.places.find((p) => p.id === to) : to;
      let held = '';
      let [wait, plan, t] = [0, 0, 0];
      let way = [];
      const left = () => Math.hypot(goal.x - G.view.horse.at.x, goal.z - G.view.horse.at.z);
      for (; t < secs && G.mode === 'ride' && left() > near; t += 1 / 60) {
        const { horse } = G.view;
        if ((plan -= 1 / 60) < 0) {
          plan = 0.4;
          way = to.x === undefined ? land.way(horse.at.x, horse.at.z, to, horse.at.heading).points : [[goal.x, goal.z]];
        }
        const q = way.find((w) => Math.hypot(w[0] - horse.at.x, w[1] - horse.at.z) > 3 + horse.speed * 0.8) || [goal.x, goal.z];
        const a = H.near(Math.atan2(-(q[1] - horse.at.z), q[0] - horse.at.x) - horse.at.heading);
        const code = Math.abs(a) < 0.06 ? '' : a > 0 ? 'ArrowLeft' : 'ArrowRight';
        if (code !== held) {
          if (held) send('keyup', held);
          if (code) send('keydown', code);
          held = code;
        }
        if ((wait -= 1 / 60) < 0) {
          wait = 0.3;
          if (G.rider.gait < pace) tap('ArrowUp');
          else if (G.rider.gait > pace) tap('ArrowDown');
        }
        G.step(1 / 60, false);
      }
      if (held) send('keyup', held);
      return left() <= near ? t : -1;
    };
    /** Comb the locks that can be seen, as a careful hand would. Returns the seconds it took. */
    window.combOn = (firm = 0.75) => {
      const { play } = G;
      const { c } = play;
      let t = 0;
      const tick = (n = 1) => {
        for (let i = 0; i < n; i++) (G.step(1 / 60, false), (t += 1 / 60));
      };
      for (const lock of c.locks.filter((l) => l.part === play.part)) for (let tries = 0; tries < 12 && !c.done(lock) && G.mode === 'ride'; tries++) {
        const low = c.lowest(lock);
        const from = low ? Math.max(0.03, low.at - 0.1) : 0.03;
        const [x, y] = play.spot(lock, from);
        play.pointer('move', x, y);
        tick(12);
        play.pointer('down', x, y);
        if (!c.hold || c.hold.lock !== lock) {
          play.pointer('up', x, y); // its neighbour lies over it here
          const n = play.spot(lock, Math.min(0.95, from + 0.03 * tries));
          play.pointer('down', ...n);
        }
        const [a, b] = [play.spot(lock, 0), play.spot(lock, 1)];
        for (let k = 0; k < 1.1 && c.hold && t < 200; ) {
          if (c.strain < firm) k += c.hold.knot ? 0.004 : 0.022;
          play.pointer('move', x + (b[0] - a[0]) * k, y + (b[1] - a[1]) * k);
          tick();
        }
        play.pointer('up', 0, 0);
        tick(4);
      }
      return t;
    };
    /** Shoe the foot with the mouse: every job of the four. Returns the seconds each took. */
    const click = (play, at) => (play.pointer('move', ...play.spot(at)), play.pointer('down', ...play.spot(at)), play.pointer('up', ...play.spot(at)));
    /** Muck out the stall: the forkfuls of the best way, up to so many, and then the straw. */
    window.muckOn = (loads = 99, rake = true) => {
      const { play } = G;
      const { s } = play;
      for (const p of s.best.path.slice(0, loads)) {
        if (play.turned !== p.turned) tap('Digit1');
        click(play, [p.i + (p.turned ? 1 : 1.5), p.j + (p.turned ? 1.5 : 1)]);
        go(0.5);
      }
      if (!rake) return;
      tap('Digit3');
      for (let n = 0; n < 40 && s.stage === 'bed' && !s.finished(); n++) {
        const y = 0.6 + (n % 8) * 0.95;
        play.pointer('down', ...play.spot([0.4, y]));
        for (let k = 1; k <= 12; k++) (play.pointer('move', ...play.spot([0.4 + k * 0.85, y])), go(0.03));
        play.pointer('up', 0, 0);
      }
    };
    /** Weigh out what the card asks for and feed it, for so many horses. */
    window.feedOn = (many = 9) => {
      const { play } = G;
      const { s } = play;
      for (let n = 0; n < many && !s.done; n++) {
        while (s.bucket.length) tap('Backspace');
        for (const id of G.H.FEEDING.solve(s.card.need, s.card.hates)) (click(play, id), go(0.6));
        tap('Enter');
        go(3.4);
      }
    };
    /** Plait until so many are done. tight: how hard the very first crossing is pulled. */
    window.plaitOn = (many = 9, tight = 0.5) => {
      const { play } = G;
      const { s } = play;
      for (let n = 0; n < 3000 && s.count() < many && G.mode === 'ride'; n++) {
        if (s.rolling || s.warn || s.toss) {
          go(0.05);
          continue;
        }
        const at = play.spot(s.side());
        const aim = s.aim() === null ? tight : s.aim();
        play.pointer('down', ...at);
        for (let k = 0; k < 150 && s.held && s.tight < aim - 0.01 && !s.warn; k++) go(1 / 60);
        play.pointer('up', ...at);
        go(0.05);
      }
    };
    /** Clip what is inside the lines on the side that is seen, in strokes towards its head. */
    window.clipOn = (upTo = 1) => {
      const { play } = G;
      const { s } = play;
      const { NX, NY, CELL, X0 } = G.H.COAT;
      const stroke = ([a, b], j) => {
        let down = false;
        for (let x = X0 + a * CELL; x <= X0 + (b + 1) * CELL && s.stage === 'clip'; x += 0.012) {
          while (s.warn > 0 || s.shift > 0) {
            if (down) play.pointer('up', 0, 0);
            down = false;
            go(0.1);
          }
          const at = play.spot([x, (j + 0.5) * CELL]);
          if (!at) continue;
          play.pointer(down ? 'move' : 'down', ...at);
          down = true;
          go(1 / 60);
        }
        if (down) play.pointer('up', 0, 0);
      };
      for (let pass = 0; pass < 3; pass++) for (let j = 0; j < NY; j += 3) {
        let run = null;
        for (let i = 0; i <= NX; i++) {
          const k = play.side * NX * NY + j * NX + i;
          if (i < NX && s.want[k] && s.cut[k] < 0.9) run = [run ? run[0] : i, i];
          else if (run && (i === NX || i - run[1] > 4)) {
            if (s.stage !== 'clip' || s.done() >= upTo) return;
            stroke(run, j);
            run = null;
          }
        }
      }
    };
    /** Lead the horse up to so many things: straight there, stopping when it is unsure. Keys, as a player would. */
    window.leadOn = (many = 9, secs = 230) => {
      const { play } = G;
      const { s } = play;
      const { near, Leading } = G.H;
      const down = {};
      const hold = (code, on) => {
        if (!!down[code] === !!on) return;
        window.dispatchEvent(new KeyboardEvent((down[code] = !!on) ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
      };
      let [goal, lined, wait, stroke, circling] = [null, false, 0, 0, 0];
      for (let n = 0; n < secs * 60 && s.met < many && !s.over && G.mode === 'ride'; n++) {
        const { x, z, heading } = G.view.horse.at;
        if (!goal || goal.done) (goal = s.things.filter((t) => !t.done).sort((a, b) => a.gap - b.gap)[0]), (lined = false);
        if (!goal) {
          G.step(1 / 60, false);
          continue;
        }
        const [a] = Leading.local(goal, x, z);
        const [side, c, m] = [a > 0 ? 1 : -1, Math.cos(goal.turn), Math.sin(goal.turn)];
        const through = goal.how === 'through';
        const front = { x: goal.x + c * 4 * side, z: goal.z - m * 4 * side };
        if (Math.hypot(front.x - x, front.z - z) < 1.3) lined = true;
        const to = !(through || goal.id === 'sheet') ? goal : !lined ? front : through ? { x: goal.x - c * side * 3, z: goal.z + m * side * 3 } : goal;
        const q = near(Math.atan2(-(to.z - z), to.x - x) - heading);
        if (s.fear > 0.32 || (s.wind > 0 && s.minds && s.minds.flaps)) wait = 0.5;
        const still = (wait -= 1 / 60) > 0 || s.sniffs;
        stroke = still ? stroke + 1 / 60 : 0;
        if (stroke > 3.2) stroke = 0;
        hold('Space', still && stroke < 2.8);
        hold('ArrowUp', !still);
        // round and round a place too near to turn to: straight on for a bit, and then again
        const turns = !still && !s.round && Math.abs(q) > 0.07;
        if (circling < 0) circling = Math.min(0, circling + 1 / 60);
        else if (!still) circling = turns ? circling + 1 / 60 : 0;
        if (circling > 9) circling = -3;
        hold('ArrowLeft', turns && circling >= 0 && q > 0);
        hold('ArrowRight', turns && circling >= 0 && q < 0);
        G.step(1 / 60, false);
      }
      for (const code of Object.keys(down)) hold(code, false);
      return s.met;
    };
    /** Teach a trick: yes to the good tries only, at their deepest point. Until it knows so much, or the lesson ends. */
    window.teachOn = (upTo = 2) => {
      const { play } = G;
      const { s } = play;
      let of = null;
      for (let n = 0; n < 200 * 60 && !s.over && s.known < upTo && G.mode === 'ride'; n++) {
        const o = s.offer;
        if (o && o !== of && o.right && o.part === 'top' && s.depth >= s.mark - 0.03) (of = o), tap('Space');
        G.step(1 / 60, false);
      }
      return s.known;
    };
    window.shoeOn = (upTo = 'done') => {
      const { play } = G;
      const { s } = play;
      const { HEEL, SHOE, MM, RIM, STRAIGHT } = G.H.shoeing;
      const secs = {};
      const tick = (n = 1) => {
        for (let i = 0; i < n && G.mode === 'ride'; i++) (G.step(1 / 60, false), (secs[s.stage] = (secs[s.stage] || 0) + 1 / 60));
      };
      const drag = (points) => {
        play.pointer('move', ...play.spot(points[0]));
        play.pointer('down', ...play.spot(points[0]));
        tick();
        for (let i = 1; i < points.length; i++) for (let k = 1; k <= 8; k++) {
          play.pointer('move', ...play.spot([0, 1].map((a) => points[i - 1][a] + (points[i][a] - points[i - 1][a]) * (k / 8))));
          tick();
        }
        play.pointer('up', 0, 0);
        tick(6);
      };
      const click = (p) => {
        play.pointer('move', ...play.spot(p));
        play.pointer('down', ...play.spot(p));
        play.pointer('up', ...play.spot(p));
      };
      for (let guard = 0; guard < 900 && G.mode === 'ride' && s.stage !== upTo && s.stage !== 'done'; guard++) {
        const now = s.stage;
        if (s.ready() || s.away) tick(20);
        else if (now === 'pick') {
          const c = s.clods.find((q) => q.left > 0);
          drag([[c.x, c.y - 0.18], [c.x, c.y + 0.18]]);
        } else if (now === 'trim') {
          const u = (s.rim.indexOf(Math.max(...s.rim)) / (RIM - 1)) * 2 - 1;
          const at = (v) => s.outline(Math.max(-1, Math.min(1, v))).map((q) => q * 0.95);
          drag([at(u - 0.05), at(u + 0.05), at(u - 0.05)]);
        } else if (now === 'fit') {
          if (s.heat < 0.3) (play.key('Digit1'), tick(100));
          const a = s.advice();
          const r = Math.hypot(...s.outline(a.u)) + s.bend(a.u) / MM - SHOE / 2 + (a.from === 'outside' ? 0.13 : -0.13);
          click([Math.sin(a.u * HEEL) * r, Math.cos(a.u * HEEL) * r]);
          tick(30);
        } else {
          for (let k = 0; k < 400 && Math.abs(s.lean()) > STRAIGHT * 0.6; k++) tick();
          click([0, 0]);
          tick(20);
        }
      }
      return secs;
    };
    /** How many colours the picture has: 1 is an empty canvas. */
    window.colours = () => {
      look();
      const s = document.createElement('canvas');
      [s.width, s.height] = [64, 36];
      const g = s.getContext('2d');
      g.drawImage(document.querySelector('.hh-view'), 0, 0, 64, 36);
      const d = g.getImageData(0, 0, 64, 36).data;
      const seen = new Set();
      for (let i = 0; i < d.length; i += 4) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
      return seen.size;
    };
  });
};
const button = (page, name) => page.click(`.kit-btn:text-is("${name}")`);
const pick = (page, name) => page.click(`.kit-seg__btn:text-is("${name}")`);
const text = (page, css) => page.textContent(css);
const saved = (page, key) => page.evaluate((k) => {
  const raw = Object.entries(localStorage).find(([n]) => n.includes('hock-and-hoof') && n.endsWith(k));
  return raw ? JSON.parse(raw[1]) : null;
}, key);
/** To the practice menu, and onto a horse. */
const practice = async (page, name = 'Pewter') => {
  await button(page, 'Practice');
  await page.selectOption('.hh-pick select[aria-label="Horse"]', { label: name });
};
/** One of the things to practise. They come in groups: Riding, Care and Teaching. */
const tab = async (page, group, name) => {
  await page.click(`.hh-tabs.is-group .hh-tab:text-is("${group}")`);
  if (name) await page.click(`.hh-tabs.is-many .hh-tab:text-is("${name}")`);
};
/** A horse of the yard, as it was saved. */
const horse = async (page, id) => ((await saved(page, 'yard')) || { horses: [] }).horses.find((x) => x.id === id);
/** Make sure that a job is on today's list, and on screen: some are ridden and some are done by hand. */
const offer = (page, id) =>
  page.evaluate((job) => {
    const { yard, open } = G.page;
    if (!yard.offers.includes(job)) yard.offers.push(job);
    G.page.hands = G.page.kindOf(job);
    const now = document.querySelector('.hh-stall[aria-pressed="true"]'); // the yard is on screen: show the new list
    if (now) open(yard.horses.find((x) => x.name === now.textContent).id);
  }, id);
module.exports = { args, offer, open, button, pick, text, saved, practice, tab, horse };
