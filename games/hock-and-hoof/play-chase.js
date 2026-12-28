// Hock and Hoof: the play for the Chase. Open country, no line to follow and no end but the one she chooses: tracks to try,
// places and lost shoes to find, things to jump, and a map that fills in. The rules are in chase.js, the picture in wild.js.
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  let wild = null; // kept from one ride to the next: it takes a moment to make
  const lower = (t) => t[0].toLowerCase() + t.slice(1);
  const far = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

  /** The Chase as it is drawn, for whoever rides over it. */
  H.wildFor = (view, land) => {
    if (!wild || wild.view !== view) {
      if (wild) wild.dispose();
      wild = H.Wild(window.THREE, view, land);
      wild.view = view;
    }
    return wild;
  };
  /** What has been found on the Chase so far, on every ride. */
  H.chaseLog = (G) => ({ places: [], shoes: [], ridden: [], ...G.storage.get('chase', {}) });
  /** The same in words. */
  H.chaseFound = (G) => {
    const log = H.chaseLog(G);
    return `${log.places.length} of ${Object.keys(H.CHASE.PLACES).length - 1} places and ${log.shoes.length} of ${H.CHASE.SHOES} lost shoes found`;
  };

  H.PLAYS.chase = (G) => {
    const { view, prefs, h, say, key, overlay } = G;
    let me = null;
    let land = null;
    let day = null;
    let out = null;
    const looker = H.looker(G, (q) => {
      if (q.kind === 'shoe') return ['A lost shoe', 'Ride up to it, and it is yours'];
      return known(q.place) ? [q.place.name, q.place.line] : ['Somewhere new', 'Ride up to it'];
    });
    let target = null; // the place she is making for
    let way = null;
    let wayFor = 0;
    let trail = [];
    let trailFor = 0;
    let been = false; // away from the yard, so that being there again means home
    let doneFor = 0;

    const find = (id) => land.places.find((p) => p.id === id);
    const known = (p) => p.home || out.places.has(p.id);
    const keep = () => G.storage.set('chase', { places: [...out.places], shoes: [...out.shoes], ridden: [...out.ridden] });
    const play = {
      space: true, // Space is for looking, not for steady strides
      get out() { return out; },
      get land() { return land; },
      get day() { return day; },
      get country() { return wild; },
      get target() { return target; },
      paused: 'Nobody is in a hurry.',
      again: () => ({}),
      map(canvas) {
        H.chasePlan(canvas, land, { horse: view.horse.at, at: [view.horse.at.x, view.horse.at.z], wide: 420, ridden: out.ridden, places: out.places, way: way && way.points, target });
      },
      leave() {
        if (out) keep();
        looker.stop();
        view.outside(null);
      },
    };
    play.begin = ({ seed = G.kit.randInt(1e6), at = null } = {}) => {
      land = H.chase();
      day = land.day(seed);
      H.wildFor(view, land);
      wild.about(day.sights);
      const log = H.chaseLog(G);
      wild.shoes(new Set(log.shoes));
      view.outside(wild);
      const from = at || land.start;
      wild.ready(from.x, from.z);
      me = G.saddle({ at: from, ring: { long: 1e4, wide: 1e4 } });
      out = H.roaming(view.horse, G.rider, land, day, { ...me, seed: G.kit.randInt(1e6) }, { ...log, follow: prefs.help !== 'none' });
      doneFor = 0;
      looker.stop();
      looker.fresh = [];
      trail = [];
      target = way = null;
      been = false;
    };

    play.step = (dt, { steer, stride, space }) => {
      const { horse } = view;
      looker.step(dt, space);
      out.follow = prefs.help !== 'none';
      G.rider.step(dt, { steer: doneFor ? 0 : steer, stride }, null);
      if (!doneFor) out.before(dt);
      horse.step(dt);
      if (doneFor) {
        if ((doneFor += dt) > 1.1) results();
        return;
      }
      out.after(dt);
      out.news.forEach(tell);
      if ((trailFor -= dt) < 0) {
        trailFor = 0.5;
        trail.push([horse.at.x, horse.at.z, horse.gait]);
      }
      if (target && (wayFor -= dt) < 0) {
        wayFor = 0.6;
        way = land.way(horse.at.x, horse.at.z, target, horse.at.heading);
      }
    };

    const OVER = { log: 'Over the log', wall: 'Over the wall', bales: 'Over the bales' };
    function tell(n) {
      if (n.kind === 'refuse') G.pop({ badge: '!', title: 'Not that one', note: `${me.name} goes round it`, tone: 'fair' });
      else if (n.log) {
        G.pop({ badge: '✓', title: OVER[land.logs[n.fence].look], note: n.neat ? 'Spot on' : n.note || 'Clear', tone: 'good' });
        G.sound.mark(n.neat ? 8 : 6);
      } else if (n.kind === 'place') {
        G.pop({ badge: 'New', title: n.place.name, note: n.place.line, tone: 'good' });
        G.sound.mark(9);
        if (target === n.place.id) target = way = null;
        keep();
      } else if (n.kind === 'shoe') {
        G.pop({ badge: `${out.shoes.size}`, title: 'A lost shoe', note: out.shoes.size === H.CHASE.SHOES ? 'That is every one of them' : `${H.CHASE.SHOES - out.shoes.size} still out there`, tone: 'good' });
        G.sound.mark(9);
        wild.shoes(out.shoes);
        keep();
      } else if (n.kind === 'flown') {
        wild.flee(n.sight, view.horse.at);
        G.pop({ badge: '!', title: n.what === 'fallow' || n.what === 'waders' ? 'There they go' : `There goes a ${lower(H.SIGHTS[n.what].name)}`, note: 'Too fast to be quiet', tone: 'fair' });
      } else if (n.kind === 'edge') G.pop({ badge: '–', title: 'The edge of the Chase', note: `${me.name} turns for home ground`, tone: 'fair' });
      else if (n.kind === 'home') been = true;
    }
    /** Look at what is nearest: Space, or the button on a phone, for as long as it is held. */
    play.look = () => !doneFor && looker.start(out, wild);
    const finish = () => {
      if (doneFor) return;
      doneFor = 0.001;
      looker.stop();
      G.rider.ask(0);
    };
    play.finish = finish;
    play.key = (code) => {
      if (code === 'Space') play.look();
      else if (code === 'KeyM') chart();
      else if (code === 'Enter' && been && out.home) finish();
    };

    // ================================================================ the map
    /** Make for a place, or for nowhere. */
    play.go = (id) => {
      target = id;
      way = null;
      wayFor = 0;
    };
    /** The nearest place that has not been found. */
    const unknown = () => land.places.filter((p) => !known(p)).map((p) => [land.way(view.horse.at.x, view.horse.at.z, p.id).length, p]).sort((a, b) => a[0] - b[0])[0];
    function chart() {
      G.hold();
      const canvas = h('canvas', { class: 'hh-chart', role: 'img', 'aria-label': 'Map of the Chase. The places are listed under it.' });
      const { horse } = view;
      const draw = () => H.chasePlan(canvas, land, { horse: horse.at, ridden: out.ridden, places: out.places, way: way && way.points, target, names: true });
      const about = h('p', { class: 'hh-soft', 'aria-live': 'polite' });
      const list = h('div', { class: 'hh-stalls' });
      const choose = (id) => {
        play.go(target === id ? null : id);
        if (target) way = land.way(horse.at.x, horse.at.z, target, horse.at.heading);
        show();
      };
      function show() {
        draw();
        const p = target && find(target);
        about.textContent = p ? `${known(p) ? p.name : 'Somewhere new'}: ${far(way.length)} by the tracks. The dashed line shows the way, and nobody has to take it.` : `${out.places.size} of ${land.places.length - 1} places and ${out.shoes.size} of ${H.CHASE.SHOES} lost shoes found. Pick a place to be shown the way.`;
        list.replaceChildren(...land.places.filter(known).map((q) => h('button', { type: 'button', class: 'hh-stall', 'aria-pressed': String(target === q.id), onclick: () => choose(q.id) }, q.name)));
      }
      canvas.addEventListener('click', (e) => {
        const box = canvas.getBoundingClientRect();
        const [x, z] = draw()((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
        const near = land.places.map((p) => [Math.hypot(p.x - x, p.z - z), p]).sort((a, b) => a[0] - b[0])[0];
        if (near[0] < 90) choose(near[1].id);
      });
      const next = unknown();
      overlay.show({
        title: 'The Chase',
        content: h('div', { class: 'hh-sheet hh-maps' }, canvas, about, list),
        buttons: [
          { label: 'Ride on', primary: true, onClick: G.resume },
          next && { label: 'Somewhere new', onClick: () => (play.go(next[1].id), G.resume()) },
          { label: 'Ride home', onClick: () => (play.go('yard'), G.resume()) },
          { label: 'End the ride here', onClick: () => (G.resume(), finish()) },
        ].filter(Boolean),
      });
      show();
    }
    play.chart = chart;
    play.pauses = () => [{ label: 'Map', onClick: chart }, { label: 'End the ride here', onClick: () => (G.resume(), finish()) }];

    // ================================================================ while riding
    const WOODS = new Set(['pine', 'birch', 'oak']);
    const LANDS = { pine: 'Under the pines', birch: 'Birch woods', oak: 'Old oaks', scots: 'Pines on the heath', heath: 'Open heath', common: 'Common land', field: 'Open fields' };
    function coach() {
      const { horse } = view;
      const { rider } = G;
      const touch = G.touchy();
      if (doneFor) return say('done', 'That will do for today');
      if (rider.gait === 0 && horse.doing !== 'refuse') {
        if (been && out.home && !touch) return say('home', key('Enter'), 'to put the horse away');
        return say('start', key(touch ? 'Faster' : '↑'), 'to walk on');
      }
      const look = key(touch ? 'Look' : 'Space');
      const seen = day.sights.filter((q) => out.view(q) > 0).sort((a, b) => out.view(b) - out.view(a))[0];
      if (seen && prefs.help !== 'none') return say(`look${G.sideOf(seen)}`, `Something ${G.sideOf(seen)}. Hold`, look);
      if (out.glint && prefs.help !== 'none') return say(`glint${G.sideOf(out.glint)}`, `Something glints ${G.sideOf(out.glint)}`);
      const s = out.sight;
      if (s && s.cantering && prefs.help !== 'none' && !out.locked && s.strides < 4 && !s.ok) return G.sayStride(s.over > 0 ? 1 : -1);
      const { near } = out;
      if (near && near.fresh && near.kind === 'place' && !near.place.home && known(near.place) && prefs.help !== 'none') return say(`see${near.id}`, 'Hold', look, `to look at ${near.place.name}`);
      if (been && out.home) return say('home2', touch ? 'Home. End the ride from the pause menu' : [key('Enter'), 'to end the ride, or carry on']);
      if (G.rode < 11 && G.rode > 2.5) return say('free', 'Go anywhere, on the tracks or off them');
      if (G.rode < 20 && G.rode > 3) return say('teach', touch ? 'Tap the map to see all of it' : [key('M')], touch ? '' : 'for the map');
      if (G.rode < 28 && G.rode > 3) return say('teach2', 'Hold', look, 'to look at what is nearest');
      return say('');
    }
    play.readouts = () => {
      const found = `Places ${out.places.size} of ${land.places.length - 1} · Shoes ${out.shoes.size} of ${H.CHASE.SHOES}`;
      if (looker.at) return looker.card(found, WOODS.has(land.kindAt(view.horse.at.x, view.horse.at.z)));
      coach();
      const { x, z } = view.horse.at;
      const { on, place } = out;
      const track = on && Math.abs(on.off) < on.e.half + 2 && on.e.name !== 'a path' ? on.e.name : '';
      const p = target && find(target);
      const label = p && (known(p) ? p.name : 'Somewhere new');
      G.card({
        name: place && known(place) ? place.name : track ? track[0].toUpperCase() + track.slice(1) : LANDS[land.kindAt(x, z)],
        way: p && way ? `${label} ${far(way.length)}` : `${far(out.far)} ridden`,
        next: found,
      });
      if (p && way && prefs.help !== 'none') {
        // a flag a little way on along the track, and over the place itself at the end
        let left = 42;
        let [a, b] = [x, z];
        let mark = way.points[way.points.length - 1];
        for (const q of way.points) {
          const d = Math.hypot(q[0] - a, q[1] - b);
          if (d >= left) {
            mark = q;
            break;
          }
          left -= d;
          [a, b] = q;
        }
        G.pointAt([mark[0], land.ground(mark[0], mark[1]) + 2.4, mark[1]], label);
      } else G.pointAt(null);
    };

    function results() {
      keep();
      const { seen } = out;
      const drawing = h('canvas', { class: 'hh-chart' });
      const { places, shoes, ridden } = out.fresh;
      const metres = ridden * H.CHASE.PIECE;
      const lines = [
        ...places.map((id) => ['New', find(id).name, find(id).line]),
        ...(shoes.length ? [[`${shoes.length}`, shoes.length === 1 ? 'A lost shoe' : 'Lost shoes', out.shoes.size === H.CHASE.SHOES ? 'You have them all' : `${out.shoes.size} of ${H.CHASE.SHOES} so far`]] : []),
        ...seen.map((q) => [looker.fresh.includes(q.what) ? 'New' : '✓', H.SIGHTS[q.what].name, H.SIGHTS[q.what].line]),
      ];
      G.over({ quality: out.quality() }, {
        title: places.length ? 'New ground' : out.far > 1500 ? 'A long way round' : 'Fresh air',
        content: h(
          'div',
          { class: 'hh-sheet' },
          h('p', { class: 'hh-total' }, h('b', {}, far(out.far)), h('span', {}, `${far(out.fast)} of it at a canter or faster. `, h('br'), `${out.jumped.size === 1 ? '1 jump' : `${out.jumped.size} jumps`} cleared, ${metres ? `${far(metres)} of track you had not ridden before` : 'all on tracks you know'}.`)),
          drawing,
          lines.length > 0 && h('div', { class: 'hh-list', tabindex: '0' }, h('table', {}, h('tbody', {}, lines.map((l) => h('tr', {}, l.map((t) => h('td', {}, t))))))),
          h('p', { class: 'hh-soft' }, `In all, ${H.chaseFound(G)}.`),
        ),
        buttons: [
          { label: 'Ride out again', primary: true, onClick: () => G.restart({}) },
          { label: 'Change horse or ride', onClick: G.practice },
        ],
      });
      H.chasePlan(drawing, land, { ridden: out.ridden, places: out.places, trail });
    }
    return play;
  };
})();
