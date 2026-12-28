// Hock and Hoof: a stable to run, one mini-game at a time.
//
// This file is the page: loading, saving, menus, keys, touch, readouts and the loop. Each mini-game is a "play" with a
// file of its own (play-*.js), which gets G, everything made here that it can use. The rules have no page code:
//   ring.js   the letters, the figures, the tests and the marks    course.js  fences, courses and jumping them
//   ride.js   what the player asks for, and how a horse answers    yard.js    days, jobs, growing older, shows
//   trail.js  the ground, the path and what lies along it         groom.js   mud, brushes and what a horse thinks of them
//   comb.js   knots in a mane and a tail, and getting them out    farrier.js shoeing a foot
//   family.js pairs, foals, visiting stallions, the coat book    trust.js   how a foal feels about her
//   design.js courses the player lays out                          music.js   tunes, and riding to them on the beat
// and these only draw:
//   view.js   the horses and the camera   arena.js  the ring    barn.js   the stables   jumps.js  the fences
//   country.js the land round a trail
//   plan.js   the ring on paper           sound.js  hoofbeats   shapes.js  boxes and shade
// yard-page.js is the yard on screen: choosing a horse and a job, shows, prizes. family-page.js adds breeding, foals and
// the coat book to it, with small pictures of coats drawn on the outline in silhouette.js, and adopt-page.js the horses
// that wait for a home (adopt.js has the rules).
// The horse herself is games/_shared/horse/. The plan for the rest of the game is in ROADMAP.md.
//
// A play is made by HockAndHoof.PLAYS[id](G) and has:
//   begin(options)   set the scene; G.saddle(…) puts her on a horse
//   step(dt)         one step of the rules, while mode is 'ride'
//   readouts(dt), key(code), again(), paused()   what is on screen, extra keys, starting over, words for the pause panel
//   map(canvas), leave()   a map of its own instead of the ring's; tidying up when another place is shown
//   press(code)      takes every key itself, but for the camera and the pause
//   hands, pointer(kind, x, y)   nobody rides: the mouse does the work ('move', 'down', 'up'; -1 to 1 across the picture)
//   pad              what a controller's buttons do, where the usual keys are not enough (see kit.pad)
//   after()          where the camera goes for the sheet at the end, if not to the usual place
// When it is over it calls G.over(result, panel). A ride is either practice, or belongs to a job of the yard or a class of
// a show (G.job), which then says what comes of it and which button follows.
WorkGames.registerGame('hock-and-hoof', {
  async mount(root, { signal, storage, exit }) {
    const kit = WorkGames.kit;
    const { h } = WorkGames;
    const base = 'games/hock-and-hoof/';
    const player = root.closest('.player') || root;
    player.dataset.theme = 'hock';
    root.classList.add('hh');
    const wait = h('div', { class: 'hh-wait' }, 'Saddling up…');
    await Promise.all([kit.css(`${base}font.css`), kit.css(`${base}style.css`)]);
    root.append(wait);
    await kit.script('games/_shared/vendor/three.min.js');
    for (const f of ['mesh', 'rig', 'moves', 'coats', 'face', 'paint', 'land']) await kit.script(`games/_shared/horse/${f}.js`);
    for (const f of ['ring', 'ride', 'course', 'design', 'yard', 'family', 'adopt', 'trail', 'chase', 'cross', 'groom', 'comb', 'farrier', 'muck', 'feed', 'clip', 'plait', 'trust', 'lead', 'tricks', 'music', 'shapes', 'arena', 'barn', 'props', 'country', 'woods', 'landmarks', 'wild', 'jumps', 'view', 'plan', 'sound', 'play-ring', 'play-jump', 'play-hack', 'play-chase', 'play-cross', 'play-groom', 'play-mane', 'play-farrier', 'play-muck', 'play-feed', 'play-clip', 'play-plait', 'play-trust', 'play-lead', 'play-tricks', 'play-music', 'silhouette', 'yard-page', 'family-page', 'adopt-page', 'design-page']) await kit.script(`${base}${f}.js`);
    await Promise.all(['400 40px "Hoof Display"', '500 16px "Hoof Text"', '800 16px "Hoof Text"'].map((f) => document.fonts.load(f))).catch(() => {});
    if (signal.aborted) return undefined;
    const H = window.HockAndHoof;
    const debug = /[?&]debug\b/.test(location.search);

    // ================================================================ what is kept
    const prefs = { horse: 'pewter', what: 'test', grade: 1, course: 0, tune: 1, trail: 'brook', cross: 1, help: 'some', camera: 'behind', sound: 'off', picture: 'auto', scale: 1, seen: false, ...storage.get('prefs', {}) };
    if (!H.CAMERAS.includes(prefs.camera)) prefs.camera = 'behind';
    if (!H.GRADES[prefs.grade]) prefs.grade = 1;
    if (!H.COURSES[prefs.course]) prefs.course = 0;
    if (!H.Music.LEVELS[prefs.tune]) prefs.tune = 1;
    if (!H.CROSS.LEVELS[prefs.cross]) prefs.cross = 1;
    const savePrefs = () => storage.set('prefs', prefs);
    /** A horse of the yard that can be ridden, as the plays need it. */
    const horseOf = (id = prefs.horse) => {
      const x = (job && job.horse) || H.Yard.inStalls(page.yard).find((q) => q.id === id) || H.Yard.inStalls(page.yard)[0];
      return { ...x, pace: H.Yard.paceOf(x), age: H.Yard.ageOf(x, page.yard.day), coat: page.coat(x) };
    };

    // ================================================================ page
    const canvas = h('canvas', { class: 'hh-view' });
    const nowName = h('strong');
    const nowDash = h('i');
    const nowWay = h('span');
    const nextDash = h('i');
    const nextText = h('span');
    const nextBar = h('s', { hidden: true }, h('u'));
    const nextLine = h('div', { class: 'hh-next' }, nextDash, nextText, nextBar);
    const slate = h('div', { class: 'hh-slate', hidden: true }); // for whatever else a play has to show there: G.slate(node)
    const now = h('div', { class: 'hh-now' }, nowName, h('div', {}, nowDash, nowWay), nextLine, slate);
    const map = h('canvas');
    // a play with a map of its own (play.chart) opens it when the small one is pressed
    const mapBox = h('button', { type: 'button', class: 'hh-map', tabindex: '-1', 'aria-label': 'Map', onclick: () => mode === 'ride' && play.chart && play.chart() }, map);
    const marks = h('div', { class: 'hh-marks', 'aria-live': 'polite' });
    const hint = h('div', { class: 'hh-hint' });
    const strideTag = h('div', { class: 'hh-stride' });
    const Cap = (t) => t[0].toUpperCase() + t.slice(1);
    const colour = { ...H.GAIT_COLOURS, trot: '#fffdf4' };
    const steps = H.GAITS.map((g) => h('span', { style: `--c: ${g === 'halt' ? 'transparent' : colour[g]}` }, Cap(g)));
    const bench = h('div', { class: 'hh-bench', hidden: true });
    const foot = h('div', { class: 'hh-foot' }, hint, strideTag, h('div', { class: 'hh-gaits' }, steps), bench);
    const flag = h('div', { class: 'hh-flag', hidden: true }, h('b'), h('i'));
    const hud = h('div', { class: 'hh-hud', hidden: true }, flag, now, mapBox, marks, foot);
    root.append(canvas, hud);
    const overlay = kit.overlay(root);
    const sound = H.Sound();

    let view;
    try {
      const spare = document.createElement('canvas');
      const gl = spare.getContext('webgl2');
      if (!gl) throw new Error('no WebGL 2');
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      view = H.View(canvas);
    } catch (error) {
      console.info('[hock-and-hoof] WebGL unavailable', error);
      wait.remove();
      overlay.show({
        title: '3D graphics are turned off',
        text: 'Hock and Hoof needs WebGL 2, which this browser or PC has disabled. The other games still work.',
        buttons: [{ label: 'Back to menu', primary: true, onClick: exit }],
      });
      return undefined;
    }

    let slow = 0;
    const fit = () => {
      const [w, t] = [root.clientWidth, root.clientHeight];
      if (w < 2 || t < 2) return;
      view.size(w, t, prefs.picture === 'sharp' ? 1.15 : prefs.picture === 'fast' ? 0.5 : prefs.scale);
      if (view.horse) view.frame(0);
    };
    /** On Auto, paint fewer pixels when the machine cannot keep up. */
    function watchSpeed(dt) {
      if (prefs.picture !== 'auto' || prefs.scale <= 0.4 || debug) return;
      slow = Math.max(0, slow + (dt > 1 / 40 ? dt : -dt * 1.5));
      if (slow < 2) return;
      slow = 0;
      prefs.scale = Math.max(0.4, +(prefs.scale * 0.82).toFixed(2));
      savePrefs();
      fit();
    }

    // ================================================================ riding
    let mode = 'menu'; // menu, yard, ride, paused, over
    let play = null; // the mini-game being played
    let job = null; // what the ride is for, if it is not practice
    let page = null; // the yard
    let rider = null;
    let rode = 0; // seconds in the saddle this time
    let mapFor = 0;
    let teach = false; // the first ride: say more
    const jumps = H.Jumps(window.THREE, view.arena, view.paint);

    const showHud = (on) => {
      hud.hidden = !on;
      mapBox.disabled = !(play && play.chart);
      if (touch) {
        touch.el.hidden = !on || play.hands;
        touch.look.hidden = !(play && play.look);
        // a play that takes every key wants all of them under the thumb
        const thumb = !!(play && play.press);
        touch.el.classList.toggle('is-music', thumb);
        touch.look.textContent = (play && play.lookName) || 'Look';
        if (thumb) touch.pads.append(touch.look);
        else touch.tap.prepend(touch.look);
      }
    };
    /** Leave the place a play has set up, back to the ring. */
    const tidy = () => play && play.leave && play.leave();
    /** Behind the menus: the horse stands in the ring and the camera goes slowly round. */
    function stand(me = horseOf(), show = false) {
      mode = 'menu';
      tidy();
      play = rider = null;
      G.scene = 'ring';
      showHud(false);
      view.mount(me.genes, me.seed, me.age || H.Yard.ageOf(me, page.yard.day), page.coat(me));
      view.arena.setTest(null);
      jumps.set(null);
      view.arena.rake();
      view.barn.bunting(show);
      view.place(4, -2, -3.3);
      view.orbit = { far: 6.6, up: 1.7, turn: 2.45, side: 1.75 };
    }
    /** Back in the yard: no ride is going on. */
    function home() {
      mode = 'yard';
      tidy();
      play = rider = job = null;
      showHud(false);
    }

    /** Put her on a horse, somewhere in the ring, and give the player the reins. */
    function saddle({ me = horseOf(), at, card = true, ring = undefined }) {
      view.mount(me.genes, me.seed, me.age, me.coat);
      view.place(at.x, at.z, at.h);
      G.scene = 'ring';
      view.arena.rake();
      view.barn.bunting(!!job && job.kind === 'show');
      rider = H.rider(view.horse, ring ? { ...me, ring } : me);
      view.orbit = null;
      view.camera = prefs.camera;
      view.cut = true;
      rode = mapFor = 0;
      teach = !prefs.seen;
      ready();
      now.hidden = !card;
      return me;
    }
    function ready() {
      said = '';
      marks.replaceChildren();
      flag.hidden = true;
      hud.classList.toggle('is-hands', !!play.hands);
      hud.classList.toggle('is-foot', !!play.space);
      hud.classList.toggle('is-music', !!play.press);
      showHud(true);
    }
    /** The same for a play with nobody riding: the play has set out its horses and its camera by itself. */
    function sit({ scene = 'yard' } = {}) {
      rider = null;
      G.scene = scene;
      rode = 0;
      now.hidden = false;
      jumps.set(null);
      ready();
    }
    /** Something more under the card in the corner: rows of pips, a pattern. Nothing: put it away. */
    function setSlate(...nodes) {
      slate.replaceChildren(...nodes);
      slate.hidden = !nodes.length;
    }
    /** Buttons for a play, along the foot of the screen. None: put them away. */
    function setBench(...nodes) {
      bench.className = 'hh-bench';
      bench.replaceChildren(...nodes);
      setSlate();
      bench.hidden = !nodes.length;
    }
    /** Start a mini-game. For: the job or class it belongs to; nothing for practice. */
    function begin(id, options = {}, For = null) {
      job = For;
      page.leave();
      tidy();
      play = H.PLAYS[id](G);
      G.play = play;
      const first = FIRST[id] && !options.free && !prefs[FIRST[id]] ? FIRST[id] : null;
      if (first) {
        overlay.hide();
        play.begin(options);
        mode = 'over';
        showHud(false);
        return how(() => restart(play.again()), id);
      }
      return restart(options);
    }
    const FIRST = { ring: 'seen', jump: 'seenJump', hack: 'seenHack', chase: 'seenChase', groom: 'seenGroom', mane: 'seenMane', farrier: 'seenFarrier', trust: 'seenTrust', music: 'seenMusic' };
    for (const id in H.HOW) FIRST[id] = `seen${id[0].toUpperCase()}${id.slice(1)}`;
    function restart(options) {
      jumps.set(null);
      view.arena.setTest(null);
      overlay.hide();
      play.begin(options);
      mode = 'ride';
      readouts(1);
      root.focus({ preventScroll: true });
    }

    function pause() {
      if (mode !== 'ride') return;
      mode = 'paused';
      overlay.show({
        title: play.hands ? 'Taking a moment' : 'Whoa there',
        text: job ? `${job.title}. ${play.paused}` : play.paused,
        options: settings(play.hands ? ['sound', 'help'] : ['camera', 'sound', 'help']),
        buttons: [
          { label: play.hands ? 'Carry on' : 'Ride on', primary: true, onClick: resume },
          ...(play.pauses ? play.pauses() : []),
          !(job && job.kind === 'show') && !play.pauses && { label: 'Start again', onClick: () => restart(play.again()) },
          !play.pauses && (job ? { label: job.leave.label, onClick: job.leave.go } : { label: play.hands ? 'Stop' : 'Stop riding', onClick: practice }),
        ].filter(Boolean),
      });
    }
    /** Stop the clock for something a play puts on the overlay itself. resume() goes on. */
    function hold() {
      mode = 'paused';
    }
    function resume() {
      overlay.hide();
      mode = 'ride';
      root.focus({ preventScroll: true });
    }

    /** Something that just happened, in a pill that goes away again. tone: 'good', 'fair' or 'poor'. */
    function pop({ badge, title, note = '', tone = 'good' }) {
      const el = h('div', { class: `hh-mark is-${tone}` }, h('b', {}, badge), h('span', {}, h('strong', {}, title), h('em', {}, note)));
      marks.append(el);
      while (marks.children.length > 2) marks.firstChild.remove();
      setTimeout(() => el.classList.add('is-leaving'), 2600);
      setTimeout(() => el.remove(), 3100);
    }

    // ================================================================ readouts
    const touchy = () => touch && (play && play.hands ? true : !touch.el.hidden);
    /** A key as the hints show it, or with a controller in hand the button that does the same. */
    const key = (k) => h('kbd', {}, (WorkGames.pad.active && buttonFor(k)) || k);
    let said = '';
    function say(id, ...parts) {
      if (id === said) return;
      said = id;
      hint.replaceChildren(...parts.flat());
    }
    /** Which way to turn for a place: 'to your left', 'to your right' or 'behind you'. */
    const sideOf = ({ x, z }) => {
      const at = view.horse.at;
      const a = H.near(Math.atan2(-(z - at.z), x - at.x) - at.heading);
      return Math.abs(a) > 2.2 ? 'behind you' : a > 0 ? 'to your left' : 'to your right';
    };
    const words_ = { up: () => (touchy() ? 'Faster' : '↑'), down: () => (touchy() ? 'Slower' : '↓') };
    /** Say how to get to a gait from the one asked for now. False if that is the one. */
    function sayGait(to, start) {
      const by = H.GAITS.indexOf(to) - rider.gait;
      if (!by) return false;
      const k = by > 0 ? words_.up() : words_.down();
      say(`${start}${to}${by}`, start, ...Array.from({ length: Math.abs(by) }, () => key(k)), to === 'halt' ? 'to halt' : `to ${to}`);
      return true;
    }
    /** Say how to hold for longer (1) or steadier (-1) strides. */
    function sayStride(way, why = '') {
      if (way > 0) say(`long${why}`, touchy() ? 'Hold Long' : [key('E')], touchy() ? why : `hold for longer strides${why}`);
      else say(`short${why}`, touchy() ? 'Hold Steady' : [key('Q')], touchy() ? why : `hold for steadier strides${why}`);
    }

    /** The card in the corner: a name, a line under it with the colour of a gait, and a paler line. bar: 0 to 1, how full one is after that. */
    const card = (() => {
      let last = '';
      return ({ name, gait = null, way = '', next = '', nextGait = null, bar: full = null }) => {
        const all = [name, gait, way, next, nextGait, full === null ? '' : Math.round(full * 50)].join('|');
        if (all === last) return;
        last = all;
        nowName.textContent = name;
        nowWay.textContent = way;
        nowDash.hidden = !gait;
        if (gait) nowDash.style.setProperty('--c', colour[gait]);
        nextLine.hidden = !next;
        nextText.textContent = next;
        nextBar.hidden = full === null;
        if (full !== null) {
          nextBar.firstChild.style.width = `${Math.round(full * 100)}%`;
          nextBar.classList.toggle('is-low', full < 0.42);
        }
        nextDash.hidden = !nextGait;
        if (nextGait) nextDash.style.setProperty('--c', colour[nextGait]);
      };
    })();
    /** A flag over a place in the world, or an arrow at the edge of the screen towards it. */
    const spot = new window.THREE.Vector3();
    let flagWide = 0;
    function pointAt(place, text) {
      flag.hidden = !place;
      if (!place) return;
      const [w, t] = [root.clientWidth, root.clientHeight];
      spot.set(...place).applyMatrix4(view.three.matrixWorldInverse);
      const behind = spot.z > -0.2;
      spot.applyMatrix4(view.three.projectionMatrix);
      let [x, y] = [spot.x, -spot.y];
      if (behind) [x, y] = [-x, 1];
      const off = behind || Math.abs(x) > 0.94 || y > 0.8 || y < -0.86;
      const big = Math.max(Math.abs(x) / 0.94, Math.abs(y) / 0.62, 0.001);
      if (off) [x, y] = [x / big, Math.max(-0.5, y / big)];
      if (flag.firstChild.textContent !== text) {
        flag.firstChild.textContent = text;
        flag.classList.toggle('is-wide', text.length > 4);
        flagWide = flag.firstChild.offsetWidth / 2;
      }
      // a long name stays on the screen, with the arrow at the end that points there
      const room = (flagWide + 16) / (w / 2);
      const on = Math.max(room - 1, Math.min(1 - room, x));
      flag.style.setProperty('--edge', `${x < 0 ? -flagWide : flagWide}px`);
      flag.classList.toggle('is-off', off);
      flag.style.setProperty('--turn', `${Math.atan2(y * t, x * w)}rad`);
      flag.style.transform = `translate(${((on + 1) / 2) * w}px, ${((y + 1) / 2) * t}px)`;
    }

    function readouts(dt) {
      if (play.hands) return play.readouts(dt);
      const want = play.wants ? play.wants() : null;
      steps.forEach((el, i) => {
        el.classList.toggle('is-asked', i === rider.gait);
        el.classList.toggle('is-wanted', H.GAITS[i] === want);
      });
      strideTag.textContent = rider.stride > 0 ? 'Long strides' : rider.stride < 0 ? 'Steady strides' : '';
      strideTag.hidden = !rider.stride;
      play.readouts(dt);
      if ((mapFor -= dt) <= 0) {
        mapFor = 0.1;
        if (play.map) play.map(map);
        else H.plan(map, { ...play.plan(), horse: view.horse.at });
      }
      return undefined;
    }

    // ================================================================ menus
    const words = { behind: 'Behind', above: 'Above', saddle: 'Saddle' };
    const CHOICES = {
      camera: () => ({ label: 'Camera', choices: H.CAMERAS.map((c) => ({ value: c, label: words[c] })), after: () => ((view.camera = prefs.camera), (view.cut = true)) }),
      sound: () => ({ label: 'Sound', choices: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }], after: () => (sound.on = prefs.sound === 'on') }),
      picture: () => ({ label: 'Picture', choices: [{ value: 'auto', label: 'Auto' }, { value: 'sharp', label: 'Sharp' }, { value: 'fast', label: 'Fast' }], after: () => ((prefs.scale = 1), fit()) }),
      help: () => ({ label: (mode === 'menu' ? !['test', 'jump', 'hack', 'music'].includes(prefs.what) : play && (play.hands || play.chart)) ? 'Hints' : 'Help with the line', choices: [{ value: 'lots', label: 'A lot' }, { value: 'some', label: 'A little' }, { value: 'none', label: 'None' }] }),
      what: () => ({ label: 'What', choices: [{ value: 'test', label: 'Schooling' }, { value: 'jump', label: 'Jumping' }, { value: 'chase', label: 'The Chase' }, { value: 'cross', label: 'Cross-country' }, { value: 'hack', label: 'Trails' }, { value: 'music', label: 'Music' }, { value: 'groom', label: 'Grooming' }, { value: 'mane', label: 'Mane' }, { value: 'farrier', label: 'Farrier' }, { value: 'trust', label: 'Foal' }, ...Object.entries(H.HOW).filter(([, a]) => a.practice).map(([id, a]) => ({ value: id, label: a.short }))] }),
      tune: () => ({ label: 'Tune', choices: Object.keys(H.Music.LEVELS).map((n) => ({ value: +n, label: H.Music.LEVELS[n].name })) }),
      cross: () => ({ label: 'Course', choices: Object.keys(H.CROSS.LEVELS).map((l) => ({ value: +l, label: H.CROSS.LEVELS[l].name })) }),
      trail: () => ({ label: 'Trail', choices: Object.keys(H.TRAILS).map((id) => ({ value: id, label: H.TRAILS[id].short })) }),
      grade: () => ({ label: 'Test', choices: Object.keys(H.GRADES).map((g) => ({ value: +g, label: H.GRADES[g].name })) }),
    };
    /** Pickers that act and are saved at once. */
    const settings = (ids, then) =>
      ids.map((id) => {
        const { after, ...o } = CHOICES[id]();
        return {
          id, ...o, value: prefs[id],
          onChange(v) {
            prefs[id] = v;
            savePrefs();
            if (after) after();
            if (then) then();
          },
        };
      });

    /** A choice shown as two or three large tabs instead of a row of buttons. */
    settings.tabs = (id, then) => {
      const { choices } = CHOICES[id]();
      return choices.map((c) => h('button', { type: 'button', class: 'hh-tab', 'aria-pressed': String(prefs[id] === c.value), onclick: () => ((prefs[id] = c.value), savePrefs(), then()) }, c.label));
    };

    const bar = (v) => h('div', { class: 'hh-bar' }, h('i', { style: `width: ${Math.round(v * 100)}%` }));
    const faultsIn = (n) => (n === 0 ? 'clear' : n === 1 ? '1 fault' : `${n} faults`);
    /** The title page. */
    function menu() {
      job = null;
      stand();
      const { yard } = page;
      const n = H.Yard.inStalls(yard).length;
      overlay.show({
        title: 'Hock and Hoof',
        content: h('p', { class: 'kit-text' }, page.started ? `Day ${yard.day} in the yard. ${n} ${n === 1 ? 'horse' : 'horses'} in work, ${H.Yard.rosettes(yard)} ${H.Yard.rosettes(yard) === 1 ? 'rosette' : 'rosettes'} on the wall.` : 'Three horses, a small yard, and a show every third day. School them, jump them, and take the best one along.'),
        buttons: [
          { label: page.started ? 'Back to the yard' : 'Open the yard', primary: true, onClick: () => page.open() },
          { label: 'Practice', onClick: practice },
          { label: 'How to ride', onClick: () => how(null, 'ring', menu) },
          { label: 'Settings', onClick: () => more(menu) },
        ],
      });
    }
    /** What there is to practise, in three groups: from the saddle, by hand, and with young horses. */
    const GROUPS = [['Riding', ['test', 'jump', 'chase', 'cross', 'hack', 'music']], ['Care', ['groom', 'mane', 'farrier']], ['Teaching', ['trust']]];
    for (const [id, how_] of Object.entries(H.HOW)) if (how_.practice) GROUPS.find((g) => g[0] === how_.group)[1].push(id);
    function whatTabs() {
      const all = CHOICES.what().choices.map((c) => c.value);
      const tabs = settings.tabs('what', practice);
      const mine = GROUPS.find((g) => g[1].includes(prefs.what)) || GROUPS[0];
      const pick = (g) => h('button', { type: 'button', class: 'hh-tab', 'aria-pressed': String(g === mine), onclick: () => ((prefs.what = g[1][0]), savePrefs(), practice()) }, g[0]);
      return h('div', {}, h('div', { class: 'hh-tabs is-group' }, GROUPS.map(pick)), h('div', { class: 'hh-tabs is-many' }, tabs.filter((t, i) => mine[1].includes(all[i]))));
    }
    /** A course over the Chase: a new one every time, at the level picked. */
    function crossPractice() {
      const about = h('p', { class: 'kit-text' });
      const slot = () => `x${prefs.cross}`;
      const tell = () => {
        const L = H.CROSS.LEVELS[prefs.cross];
        const best = horseOf().best[slot()];
        about.textContent = `${L.fences} fences up to ${L.to.toFixed(2)} m, all over the Chase. Find your own way from one to the next, and come home on time. ${best ? `Best so far: ${best}%.` : 'Not ridden yet.'}`;
      };
      const mounts = h('select', { 'aria-label': 'Horse', onchange: (e) => ((prefs.horse = e.target.value), savePrefs(), stand(), tell()) }, H.Yard.inStalls(page.yard).map((x) => h('option', { value: x.id }, x.name)));
      mounts.value = horseOf().id;
      tell();
      overlay.show({
        title: 'Practice',
        content: h('div', {}, whatTabs(), h('label', { class: 'hh-pick' }, 'Horse', mounts), about),
        options: settings(['cross', 'help'], tell),
        buttons: [
          { label: 'Ride the course', primary: true, onClick: () => begin('cross', { level: prefs.cross, slot: slot() }) },
          { label: 'How to ride', onClick: () => how(null, 'cross', practice) },
          { label: 'Back', onClick: () => (page.started ? page.open() : menu()) },
        ],
      });
    }
    /** Practice with a foal that belongs to nobody. A new one each time. */
    function foalPractice() {
      const start = () => {
        const n = kit.randInt(1e6);
        const rnd = H.dice(n);
        const mare = { id: 'its-mother', name: 'Its mother', genes: window.HorseCoats.random(rnd), seed: 5 + (n % 90), age: 8 };
        const foal = { id: 'foal', name: 'The foal', genes: window.HorseCoats.breed(mare.genes, window.HorseCoats.random(rnd), rnd), seed: 1 + (n % 999), age: 0.3, trust: 0.3, bold: rnd(), learnt: 2, stranger: true };
        begin('trust', { foal, other: mare, seed: n });
      };
      overlay.show({
        title: 'Practice',
        content: h('div', {}, whatTabs(), h('p', { class: 'kit-text' }, 'Win the trust of a foal: walk up to it, and stop when its ears, head or tail say so. Another foal every time. It takes a minute or two.')),
        options: settings(['help']),
        buttons: [
          { label: 'Go and meet it', primary: true, onClick: start },
          { label: 'How it works', onClick: () => how(null, 'trust', practice) },
          { label: 'Back', onClick: () => (page.started ? page.open() : menu()) },
        ],
      });
    }
    /** Practice with brush, comb or hammer. The horse is as dirty and as knotted as they come, whatever it is like at home. */
    const BY_HAND = {
      groom: ['Pick up a brush', 'Every horse here has just been rolling. Get the mud off with the rubber curry comb, then bring up a shine with the soft brush.'],
      mane: ['Pick up the comb', 'Burrs, hay and knots, in the mane and the tail. Start at the tips and work up: pull from the top and it hurts.'],
      farrier: ['Put on the apron', 'The farrier has done three feet and leaves you the fourth: clean it, rasp it level, shape a hot shoe on the anvil and nail it on.'],
    };
    function handsPractice(id) {
      const [label, line] = BY_HAND[id] || H.HOW[id].practice;
      const grown = H.Yard.inStalls(page.yard).filter((x) => H.Yard.ageOf(x, page.yard.day) >= 3);
      const mounts = h('select', { 'aria-label': 'Horse', onchange: (e) => ((prefs.horse = e.target.value), savePrefs(), stand()) }, grown.map((x) => h('option', { value: x.id }, x.name)));
      const me = () => grown.find((x) => x.id === prefs.horse) || grown[0];
      mounts.value = me().id;
      const start = () => {
        const n = 1 + kit.randInt(1e6);
        const others = grown.filter((x) => x !== me());
        if (id === 'feed') return begin(id, { horses: [me(), ...others].slice(0, 3).map((x) => ({ ...x, age: H.Yard.ageOf(x, page.yard.day), coat: page.coat(x) })), seed: n });
        begin(id, { horse: { ...me(), age: H.Yard.ageOf(me(), page.yard.day), mud: 0.65, shine: 0.2, tangle: 0.75, coat: null }, seed: n, foot: n % 4, hard: 0.2 + 0.8 * Math.random() });
      };
      overlay.show({
        title: 'Practice',
        content: h('div', {}, whatTabs(), h('label', { class: 'hh-pick' }, 'Horse', mounts), h('p', { class: 'kit-text' }, line)),
        options: settings(['help']),
        buttons: [
          { label, primary: true, onClick: start },
          { label: 'How it works', onClick: () => how(null, id, practice) },
          { label: 'Back', onClick: () => (page.started ? page.open() : menu()) },
        ],
      });
    }
    /** Any ride, any time. It changes nothing in the yard but the bests. */
    function practice() {
      job = null;
      if (mode !== 'menu' || G.scene !== 'ring') stand();
      if (prefs.what === 'trust') return foalPractice();
      if (prefs.what === 'cross') return crossPractice();
      if (BY_HAND[prefs.what] || (H.HOW[prefs.what] && H.HOW[prefs.what].practice)) return handsPractice(prefs.what);
      const jumping = prefs.what === 'jump';
      const outside = prefs.what === 'hack';
      const roam = prefs.what === 'chase';
      const music = prefs.what === 'music';
      const about = h('div', { class: 'hh-horse' });
      const tell = () => {
        const me = horseOf();
        const own = jumping && prefs.own ? G.board.course(prefs.own) : null;
        const best = me.best[own ? `own:${prefs.own}` : jumping ? `c${prefs.course}` : music ? `m${prefs.tune}` : prefs.grade];
        const c = own || H.COURSES[prefs.course];
        const line = roam ? `Heath, pine woods and old oaks, with ${Math.round(H.chase().length / 1000)} km of tracks. Go where you like and stop when you like. ${H.chaseFound(G)}.` : music ? `${H.Music.LEVELS[prefs.tune].line} ${best ? `Best so far: ${best}%.` : 'Not ridden yet.'}` : outside ? `${H.TRAILS[prefs.trail].name}: ${H.TRAILS[prefs.trail].line} About two minutes, with ${H.found(G, prefs.trail)}.` : jumping ? `${own ? (own.ready ? `Your own: ${own.fences.length} fences up to ${Math.max(...own.fences.map((f) => f.h)).toFixed(2)} m.` : 'Your own, and not ready to ride yet.') : `${H.LEVELS[c.level].name}: fences from ${H.LEVELS[c.level].from.toFixed(2)} to ${H.LEVELS[c.level].to.toFixed(2)} m.`} ${best === undefined ? 'Not jumped yet.' : `Best so far: ${faultsIn(best)}.`}` : `${H.GRADES[prefs.grade].line} ${best ? `Best so far: ${best}%.` : 'Not ridden yet.'}`;
        about.replaceChildren(h('p', {}, me.note), h('div', { class: 'hh-school' }, 'Schooling', bar(me.schooling), h('b', {}, Math.round(me.schooling * 100))), h('p', { style: 'margin: 8px 0 0; min-height: 0' }, line));
      };
      tell();
      const { list } = G.board;
      if (prefs.own && !G.board.get(prefs.own)) prefs.own = '';
      const pickCourse = (v) => {
        if (list.some((c) => c.id === v)) prefs.own = v;
        else (prefs.own = ''), (prefs.course = +v);
        savePrefs();
        practice();
      };
      const named = H.COURSES.map((c, i) => h('option', { value: String(i) }, c.name));
      const select = h('select', { 'aria-label': 'Course', onchange: (e) => pickCourse(e.target.value) }, list.length ? [h('optgroup', { label: 'The six' }, named), h('optgroup', { label: 'Yours' }, list.map((c) => h('option', { value: c.id }, c.name)))] : named);
      select.value = prefs.own || String(prefs.course);
      const boards = jumping && h('span', { class: 'hh-links' }, !G.board.full() && h('button', { type: 'button', class: 'hh-link', onclick: () => G.board.open(null, practice) }, 'Design a course'), prefs.own && h('button', { type: 'button', class: 'hh-link', onclick: () => G.board.open(prefs.own, practice) }, 'Change this one'));
      const closed = jumping && prefs.own && !G.board.course(prefs.own).ready;
      const mounts = h('select', { 'aria-label': 'Horse', onchange: (e) => ((prefs.horse = e.target.value), savePrefs(), stand(), tell()) }, H.Yard.inStalls(page.yard).map((x) => h('option', { value: x.id }, x.name)));
      mounts.value = horseOf().id;
      overlay.show({
        title: 'Practice',
        content: h('div', {}, whatTabs(), h('label', { class: 'hh-pick' }, 'Horse', mounts), about, jumping && h('div', { class: 'hh-pick' }, h('div', { class: 'hh-both' }, h('span', {}, 'Course'), boards), select)),
        options: settings(roam ? ['help'] : music ? ['tune', 'sound'] : outside ? ['trail', 'help'] : jumping ? ['help'] : ['grade', 'help'], tell),
        buttons: [
          { label: music ? 'Strike up' : outside || roam ? 'Ride out' : closed ? 'Finish the course' : jumping ? 'Jump the course' : 'Ride a test', primary: true, onClick: () => (closed ? G.board.open(prefs.own, practice) : begin(roam ? 'chase' : music ? 'music' : outside ? 'hack' : jumping ? 'jump' : 'ring')) },
          { label: 'Just ride', onClick: () => begin('ring', { free: true }) },
          { label: 'How to ride', onClick: () => how(null, roam ? 'chase' : music ? 'music' : outside ? 'hack' : jumping ? 'jump' : 'ring', practice) },
          { label: 'Back', onClick: () => (page.started ? page.open() : menu()) },
        ],
      });
    }
    function more(back) {
      overlay.show({
        title: 'Settings',
        options: settings(['camera', 'sound', 'picture', 'help']),
        buttons: [
          { label: 'Done', primary: true, onClick: back },
          page.started && {
            label: 'Start a new yard',
            onClick: () =>
              overlay.show({
                title: 'Start again?',
                text: `Every horse, rosette and stall goes back to day 1. Day ${page.yard.day} is gone for good.`,
                buttons: [
                  { label: 'Keep my yard', primary: true, onClick: () => more(back) },
                  { label: 'Start a new yard', onClick: () => (page.startAgain(), page.open()) },
                ],
              }),
          },
        ].filter(Boolean),
      });
    }
    function how(then, id, back) {
      const jumping = id === 'jump';
      const row = (keys, text) => [h('dt', {}, keys.map(key)), h('dd', {}, text)];
      const common = [
        row(['↑', '↓'], 'One gait faster or slower: halt, walk, trot, canter, gallop'),
        row(['←', '→'], 'Steer. Tap for a little, hold for more'),
      ];
      const own = H.HOW[id];
      const content = own
        ? own.rows({ row, common, h, touch, horse: horseOf() })
        : id === 'trust'
        ? [
            row(['↑', '↓'], 'Hold to walk up to it, or away from it'),
            row(['←', '→'], 'Walk round it'),
            row(['Space'], 'Hold out a hand'),
            h('p', {}, 'A foal likes people to keep their distance. Stand quietly at the edge of it, and it will let you come closer.'),
            h('p', {}, 'When it is worried it says so: its ears go back, its head goes up, or its tail swishes. Each foal has one of these that comes first. Stop when you see it. If you walk on, the foal trots off, and comes round again after a while.'),
            h('p', {}, 'Stand still with your hand out, and a foal that is not afraid may come to you.'),
          ]
        : id === 'music'
        ? [
            row(['↑', '↓'], 'Faster or slower'),
            row(['←', '→'], 'Turn. Two for a whole circle'),
            row(['E', 'Q'], 'Long or steady strides: hold to the end of the bar'),
            row(['Space'], 'Change of leg, in canter'),
            h('p', {}, `The tune is written to fit ${horseOf().name}'s stride, so the hoofbeats are the beat. Keys come along the strip: press each one as it reaches the ring.`),
            h('p', {}, 'The horse finds the way by itself. Stay on the beat, and more of the band joins in.'),
          ]
        : id === 'groom'
        ? [
            row(['1'], 'Curry comb: rubs the mud loose. Too hard for legs and heads'),
            row(['2'], 'Soft brush: takes off the dust and makes the coat shine'),
            row(['3'], 'The other side of the horse'),
            h('p', {}, touch ? 'Rub with a finger.' : 'Hold the mouse button and rub.'),
            h('p', {}, 'A horse talks with its ears. When they go soft and its eyes close, the brush is near a place it loves. When they go flat back, stop that. Find two places it loves: one is always the same, the other is new every day.'),
          ]
        : id === 'farrier'
        ? [
            h('p', {}, 'The farrier has done three feet, and leaves you the fourth. There are four jobs, and each is a knack of its own.'),
            row(['1'], 'Clean it. Scrape the mud out from the heel towards the toe, but keep off the soft grey wedge'),
            row(['2'], 'Rasp it. Rub away the blue: it marks what is too high'),
            row(['3'], 'Shape the shoe. A hammer blow from outside bends it in, one from inside bends it out, and everything behind that place goes with it. So start near the toe. When it goes dark it is cold: put it back in the fire'),
            row(['4'], 'Nail it on. Hit each nail when it stands straight, three times'),
          ]
        : id === 'mane'
        ? [
            row(['1', '2'], 'The mane, and the tail'),
            h('p', {}, `${touch ? 'Put a finger' : 'Hold the mouse button'} on a lock of hair and draw the comb down it, towards the tips.`),
            h('p', {}, 'The comb stops at a knot. Keep pulling, and a ring fills: the fuller it is, the faster the knot comes out. If it fills right up, that hurts, and you have to start again.'),
            h('p', {}, 'Start with the lowest knot in a lock. A knot with another one under it hardly moves, and it hurts much sooner. When a lock has no knots left, give it a long stroke from top to bottom.'),
          ]
        : id === 'chase'
        ? [
            ...common,
            row(['M'], 'The map. Pick a place on it and be shown the way'),
            row(['Space'], 'Hold to look at whatever is nearest'),
            row(['Enter'], 'Back at the yard: put the horse away'),
            h('p', {}, 'Go anywhere. There is no line to follow and nothing to finish. If you let go of the reins on a track, the horse keeps to it by itself. Steer off it whenever you like.'),
            h('p', {}, 'Canter at a log, a wall or some bales and the horse jumps it. Trees it goes round.'),
            h('p', {}, 'There are places to find, and lost shoes hung on stakes. The map keeps what you find, and every track you ride.'),
          ]
        : id === 'hack'
        ? [
            ...common,
            row(['Space'], 'Hold to look at whatever is nearest'),
            h('p', {}, 'Follow the path at any pace you like. Canter at a log or a low wall and the horse jumps it by itself.'),
            h('p', {}, 'Shy animals run from a canter, but stand for a trot. Horses think twice about streams, so walk up to them.'),
          ]
        : jumping
        ? [
            ...common,
            row(['E'], 'Hold for longer strides'),
            row(['Q'], 'Hold for steadier strides'),
            h('p', {}, 'Jump the fences in order, in canter, straight and over the middle. The horse takes off by itself.'),
            h('p', {}, 'Pale marks on the sand show where its next strides will fall, and the bar where it should take off. Green: the strides fit. Amber: make them longer if the last one falls short of the bar, steadier if it falls past it.'),
            h('p', {}, 'A pole down or a stop is 4 faults. So is jumping the wrong fence.'),
          ]
        : [
            ...common,
            row(['E'], 'Hold for longer strides'),
            row(['Q'], 'Hold for steadier strides. They turn tighter too'),
            row(['C'], 'Change the camera'),
            row(['P'], 'Pause'),
            h('p', {}, 'The colour of the line is the gait: blue for walk, white for trot, red for canter. Long dashes mean long strides. Change pace as you cross a bar, and stop in the square at X.'),
            h('p', {}, 'A horse needs a moment to answer, a green one longer, so ask a little early. W, A, S and D work as well.'),
          ];
      overlay.show({
        title: own ? own.title : jumping ? 'How to jump' : id === 'hack' ? 'Riding out' : id === 'chase' ? 'The Chase' : id === 'groom' ? 'Grooming' : id === 'mane' ? 'Mane and tail' : id === 'farrier' ? 'The farrier' : id === 'trust' ? 'Making friends' : id === 'music' ? 'Riding to music' : 'How to ride',
        options: id === 'music' && prefs.sound === 'off' ? settings(['sound']) : undefined,
        content: h('dl', { class: 'hh-keys' }, content),
        buttons: [
          {
            label: !then ? 'Back' : play.hands ? 'Start' : 'Ride',
            primary: true,
            onClick() {
              if (!then) return back();
              then();
              teach = true;
              prefs[FIRST[id]] = true;
              savePrefs();
              return undefined;
            },
          },
        ],
      });
    }

    /** From which way to look at a horse in the ring: from the middle, or a bit round from there if a fence is in between. */
    function clearSide(x, z) {
      const from = Math.atan2(-z, -x);
      const fences = (play.course && play.course.fences) || [];
      const room = (a) => {
        let least = 9;
        for (const f of fences) for (const s of [-2.4, -0.8, 0.8, 2.4]) for (const far of [2, 3.5, 5, 6.5, 8]) {
          least = Math.min(least, Math.hypot(x + Math.cos(a) * far - f.x - Math.sin(f.turn) * s, z + Math.sin(a) * far - f.z - Math.cos(f.turn) * s));
        }
        return Math.min(least, 1.8);
      };
      let best = from;
      for (const off of [0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) if (room(from + off) > room(best) + 0.2) best = from + off;
      return best;
    }
    /** The sheet after a ride. The ring stays behind it. */
    function sheet(panel) {
      mode = 'over';
      showHud(false);
      // seen from the middle of the ring, so that no rail is in the way; out on a trail, from in front
      const { x, z, heading } = view.horse.at;
      if (play.after) view.orbit = play.after();
      else if (play.hands) view.orbit = { far: 9.4, up: 2.05, turn: Math.PI, side: 2, look: 1.3, swing: 0.07, low: 2.3, glide: 2 };
      else view.orbit = { far: 7.2, up: 1.8, turn: view.ground ? -heading - 0.6 : clearSide(x, z), side: 2.1 };
      overlay.show(panel);
    }
    /**
     * A ride is over. result: { quality: 0 to 1, best: { key: value } if it is one, and score, or faults and time }.
     * panel: what to show, as for the overlay. Its buttons are for practice; a job brings its own.
     */
    function over(result, panel) {
      if (!job) {
        const x = page.find(horseOf().id);
        if (x && result.best) Object.assign(x.best, result.best);
        page.save();
        return sheet(panel);
      }
      const { extra, button } = job.done(result);
      if (extra) {
        const total = panel.content.querySelector('.hh-total');
        if (total) total.after(extra);
        else panel.content.prepend(extra);
      }
      return sheet({ ...panel, buttons: [{ ...button, primary: true }] });
    }

    // ================================================================ keys and touch
    const next = (list, v) => list[(list.indexOf(v) + 1) % list.length];
    function turnCamera() {
      prefs.camera = view.camera = next(H.CAMERAS, prefs.camera);
      view.cut = true;
      savePrefs();
    }
    const keys = kit.keyboard(signal, (event) => {
      if (event.repeat) return;
      const c = event.code;
      if (mode === 'paused' && (c === 'KeyP' || c === 'Escape' || (c === 'KeyM' && overlay.el.querySelector('.hh-maps')))) return resume();
      if (mode !== 'ride') return undefined;
      if (play.press && c !== 'KeyC' && c !== 'KeyP' && c !== 'Escape') return play.press(c);
      if (play.hands) return c === 'KeyP' || c === 'Escape' ? pause() : play.key && play.key(c);
      if (c === 'ArrowUp' || c === 'KeyW') rider.faster();
      else if (c === 'ArrowDown' || c === 'KeyS') rider.slower();
      else if (c === 'KeyC') turnCamera();
      else if (c === 'KeyP' || c === 'Escape') pause();
      else if (play.key) play.key(c);
      return undefined;
    });
    // The same keys on a controller. On a horse the stick is the reins; for work by hand it is the hand.
    const RIDE = { stick: 'none', dpad: 'arrows', a: 'ArrowUp', b: 'ArrowDown', rt: 'KeyE', lt: 'KeyQ', x: 'Space', y: 'KeyC', rb: 'Enter', back: 'KeyM' };
    const TUNE = { ...RIDE, stick: 'arrows' }; // every push is a press on the beat
    const FOOT = { ways: 8, a: 'Space', x: 'Space', y: 'KeyC' };
    const HAND = { stick: 'pointer', x: 'Space', y: 'Enter' };
    const padMap = () => (!play ? HAND : play.pad || (play.press ? TUNE : !play.hands ? RIDE : play.space ? FOOT : HAND));
    const pad = kit.pad(signal, padMap);
    const CODES = { '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight', '⌫': 'Backspace', '↵': 'Enter' };
    const BUTTONS = { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'Back' };
    function buttonFor(k) {
      const code = CODES[k] || (/^\d$/.test(k) ? `Digit${k}` : /^[A-Z]$/.test(k) ? `Key${k}` : k);
      const by = padMap();
      const name = Object.keys(BUTTONS).find((n) => by[n] === code);
      return name ? BUTTONS[name] : /^Arrow/.test(code) ? `Stick ${k}` : '';
    }
    kit.onHide(signal, () => !debug && pause());

    // the mouse, or one finger, for the plays that are done by hand
    let finger = null;
    const point = (kind) => (e) => {
      if (mode !== 'ride' || !play.pointer) return;
      if (kind === 'down') {
        finger = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
      } else if (finger !== null && e.pointerId !== finger) return;
      if (kind === 'up') finger = null;
      const box = canvas.getBoundingClientRect();
      play.pointer(kind, ((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    };
    for (const [type, kind] of [['pointerdown', 'down'], ['pointermove', 'move'], ['pointerup', 'up'], ['pointercancel', 'up']]) canvas.addEventListener(type, point(kind), { signal });

    let touch = null;
    function makeTouch() {
      const t = { steer: 0, stride: 0 };
      const knob = h('i', { hidden: true });
      const rein = h('div', { class: 'hh-rein' }, knob);
      let from = null;
      const on = (el, type, fn) => el.addEventListener(type, fn, { signal });
      on(rein, 'pointerdown', (e) => {
        from = { id: e.pointerId, x: e.clientX };
        rein.setPointerCapture(e.pointerId);
        const box = rein.getBoundingClientRect();
        knob.style.left = `${e.clientX - box.left}px`;
        knob.style.top = `${e.clientY - box.top}px`;
        knob.style.setProperty('--x', 0);
        knob.hidden = false;
      });
      on(rein, 'pointermove', (e) => {
        if (!from || e.pointerId !== from.id) return;
        const d = Math.max(-1, Math.min(1, (e.clientX - from.x) / 46));
        knob.style.setProperty('--x', d);
        t.steer = Math.abs(d) < 0.08 ? 0 : -d;
      });
      for (const end of ['pointerup', 'pointercancel']) on(rein, end, () => ((from = null), (t.steer = 0), (knob.hidden = true)));
      const press = (label, fn) => h('button', { type: 'button', onpointerdown: fn }, label);
      const hold = (label, v) => {
        const el = h('button', { type: 'button' }, label);
        on(el, 'pointerdown', () => (t.stride = v));
        for (const end of ['pointerup', 'pointercancel', 'pointerleave']) on(el, end, () => (t.stride = 0));
        return el;
      };
      t.el = h(
        'div',
        { class: 'hh-touch', hidden: true },
        rein,
        (t.pads = h('div', { class: 'hh-pads' }, hold('Long', 1), press('Faster', () => mode === 'ride' && (play.press ? play.press('ArrowUp') : rider.faster())), hold('Steady', -1), press('Slower', () => mode === 'ride' && (play.press ? play.press('ArrowDown') : rider.slower())))),
        (t.tap = h('div', { class: 'hh-tap' }, (t.look = press('Look', () => ((t.looking = true), mode === 'ride' && play.look && play.look()))), press('View', () => mode === 'ride' && turnCamera()), press('Pause', () => pause()))),
      );
      for (const end of ['pointerup', 'pointercancel', 'pointerleave']) on(t.look, end, () => (t.looking = false));
      root.append(t.el);
      return t;
    }
    if (window.matchMedia('(pointer: coarse)').matches) touch = makeTouch();

    // ================================================================ one frame
    function step(dt, draw = true) {
      if (mode === 'paused') return;
      const { horse } = view;
      if (mode === 'ride') {
        rode += dt;
        const left = keys.isDown('ArrowLeft', 'KeyA');
        const right = keys.isDown('ArrowRight', 'KeyD');
        const pull = (left ? 1 : 0) - (right ? 1 : 0) || (touch ? touch.steer : 0) || (play.press ? 0 : -pad.x);
        const stride = keys.isDown('KeyE') ? 1 : keys.isDown('KeyQ') || (!play.space && !play.press && keys.isDown('Space')) ? -1 : touch ? touch.stride : 0;
        const walk = (keys.isDown('ArrowUp', 'KeyW') ? 1 : 0) - (keys.isDown('ArrowDown', 'KeyS') ? 1 : 0);
        play.step(dt, { steer: pull, stride, walk, space: keys.isDown('Space') || !!(touch && touch.looking) });
        for (const e of horse.events) {
          if (e.type === 'hoof') sound.hoof(e);
          if (e.type === 'land') sound.land();
        }
        if (mode === 'ride') readouts(dt);
      } else if (G.scene === 'yard') page.live(dt);
      else {
        G.board.step(dt);
        horse.ask.speed = horse.ask.turn = 0;
        horse.step(dt);
      }
      jumps.step(dt);
      view.frame(dt, { draw });
    }
    const loop = kit.loop(signal, (dt) => {
      watchSpeed(dt);
      step(dt);
    });

    // ================================================================ what a play can use
    const G = {
      H, h, kit, root, signal, storage, prefs, savePrefs, view, jumps, sound, overlay, marks,
      begin, restart, pause, hold, resume, menu, practice, home, stand, saddle, sit, bench: setBench, slate: setSlate, sheet, over, horseOf, settings, settingsPanel: more, bar, how,
      scene: 'ring', // what is on screen: 'ring', 'yard' or a place of its own
      card, pop, say, hush: (on) => hud.classList.toggle('is-looking', on), sayGait, sayStride, sideOf, pointAt, key, touchy, colour,
      get mode() { return mode; },
      get job() { return job; },
      get page() { return page; },
      get rider() { return rider; },
      get rode() { return rode; },
      get teach() { return teach; },
      set teach(v) { teach = v; },
    };

    // ================================================================ go
    sound.on = prefs.sound === 'on';
    page = H.YardPage(G);
    H.FamilyPage(G, page);
    H.AdoptPage(G, page);
    G.board = H.DesignPage(G);
    stand();
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(root);
    wait.remove();
    menu();
    loop.start();
    if (debug) {
      window.__hockAndHoof = {
        view, prefs, loop, step, begin, restart, menu, practice, pause, H, G, jumps, page,
        get mode() { return mode; },
        get play() { return play; },
        get rider() { return rider; },
        get test() { return play && play.test; },
        get judge() { return play && play.judge; },
        get round() { return play && play.round; },
      };
    }
    return () => {
      watcher.disconnect();
      sound.close();
      delete window.__hockAndHoof;
      view.dispose();
    };
  },
});
