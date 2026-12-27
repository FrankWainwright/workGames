// Hock and Hoof: the play for cross-country. Fences between flags all over the Chase, in order, by any way she likes, and a
// time to come home in. The rules are in cross.js; the country is the one of the Chase (play-chase.js, wild.js).
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  H.PLAYS = H.PLAYS || {};
  H.HOW = H.HOW || {};
  const secs = (t) => `${Math.floor(Math.round(t) / 60)}:${String(Math.round(t) % 60).padStart(2, '0')}`;
  const far = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

  H.HOW.cross = {
    title: 'Cross-country',
    rows: ({ row, common, h }) => [
      ...common,
      row(['E', 'Q'], 'Hold for longer, or steadier, strides'),
      row(['M'], 'The map, with every fence on it'),
      h('p', {}, 'Jump the fences in order, red flag on your right. How you get from one to the next is up to you: round by the track, or straight over the heath.'),
      h('p', {}, 'Come home as near as you can to the time set. Early costs marks too, only fewer.'),
      h('p', {}, 'A gallop uses up the horse\'s wind. A canter keeps it, and a trot gives it back. Out of breath, it jumps badly.'),
    ],
  };

  H.PLAYS.cross = (G) => {
    const { view, prefs, h, say, key, overlay } = G;
    let me = null;
    let land = null;
    let wild = null;
    let course = null;
    let run = null;
    let day = null;
    let doneFor = 0;
    let stopped = 0;
    let way = null;
    let wayFor = 0;
    const play = {
      get run() { return run; },
      get land() { return land; },
      get course() { return course; },
      get country() { return wild; },
      paused: 'The clock has stopped.',
      again: () => ({ course, slot: play.slot }),
      wants: () => null,
      map: (canvas) => H.chasePlan(canvas, land, { horse: view.horse.at, at: [view.horse.at.x, view.horse.at.z], wide: 420, gates: gates(), way, bare: true }),
      leave() {
        if (wild) wild.course(null);
        view.outside(null);
      },
    };
    /** The part of the map the course is on. */
    const sheet = () => {
      const all = [...course.fences, course.finish];
      const [xs, zs] = [all.map((f) => f.x), all.map((f) => f.z)];
      const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      return { at: [(x0 + x1) / 2, (z0 + z1) / 2], wide: Math.max(320, x1 - x0 + 120, (z1 - z0 + 110) / 0.72) };
    };
    const gates = () => ({ fences: course.fences, finish: course.finish, next: run ? run.next : 0 });

    /** course: a made one, or level and seed for another. slot: what its best is saved as. */
    play.begin = ({ course: given = null, level = 1, seed = G.kit.randInt(1e6), slot = null } = {}) => {
      land = H.chase();
      course = given || H.crossCourse({ level, seed, land });
      play.slot = slot;
      day = land.day(course.seed);
      wild = H.wildFor(view, land);
      wild.about(day.sights);
      wild.shoes(new Set(land.shoes.map((s) => s.id))); // those are for another day
      wild.course(course);
      view.outside(wild);
      wild.ready(course.start.x, course.start.z);
      me = G.saddle({ at: course.start, ring: { long: 1e4, wide: 1e4 } });
      run = H.crossing(view.horse, G.rider, land, day, { ...me, seed: G.kit.randInt(1e6) }, { course, follow: prefs.help !== 'none' });
      doneFor = stopped = wayFor = 0;
      way = null;
    };

    play.step = (dt, { steer, stride }) => {
      const { horse } = view;
      G.rider.step(dt, { steer: doneFor ? 0 : steer, stride }, null);
      run.before(dt);
      horse.step(dt);
      run.after(dt);
      if (doneFor) {
        if ((doneFor += dt) > 2.2) results();
        return;
      }
      run.news.forEach(tell);
      stopped = Math.max(0, stopped - dt);
      if (prefs.help === 'lots' && (wayFor -= dt) < 0) {
        // a way there, for those who would like one
        wayFor = 1.5;
        const f = run.to;
        const back = f === course.finish || f.water ? 5 : 14;
        way = H.CROSS.wayOver(land, horse.at, { x: f.x - Math.cos(f.turn) * back, z: f.z + Math.sin(f.turn) * back }).points;
        way.push([f.x, f.z]);
      } else if (prefs.help !== 'lots') way = null;
    };

    const { LOOKS } = H.CROSS;
    /** How the clock stands, in a few words. */
    const clock = (late) => (Math.abs(late) < 2.5 ? 'right on time' : late > 0 ? `${Math.round(late)} s behind` : `${Math.round(-late)} s early`);
    function tell(n) {
      const f = n.fence === undefined ? null : course.fences[n.fence];
      if (n.kind === 'fence') {
        const name = `${n.fence + 1}: ${LOOKS[f.look].name}`;
        if (n.how === 'waved') G.pop({ badge: '→', title: 'Waved on', note: 'Go on to the next one', tone: 'fair' });
        else {
          G.pop({ badge: n.how === 'rough' ? '−2' : '✓', title: name, note: `${n.how === 'rough' ? n.note || 'Scrambled over' : n.how === 'neat' ? 'Spot on' : n.note || 'Clear'}, ${clock(n.late)}`, tone: n.how === 'rough' ? 'fair' : 'good' });
          G.sound.mark(n.how === 'neat' ? 8 : 6);
        }
        wayFor = 0;
        stopped = 0;
      } else if (n.kind === 'stop') {
        stopped = 7;
        G.pop({ badge: '−7', title: 'Stopped', note: n.note, tone: 'poor' });
      } else if (n.kind === 'blown') G.pop({ badge: '!', title: 'Out of breath', note: `${me.name} comes back to a canter`, tone: 'fair' });
      else if (n.kind === 'other') G.pop({ badge: '–', title: n.stop ? 'Not that one' : 'Not one of yours', note: `Fence ${run.next + 1} is next`, tone: 'fair' });
      else if (n.kind === 'edge') G.pop({ badge: '–', title: 'The edge of the Chase', tone: 'fair' });
      else if (n.kind === 'flown') wild.flee(n.sight, view.horse.at);
      else if (n.kind === 'done') {
        doneFor = 0.001;
        G.rider.ask(1);
        G.sound.mark(9);
      }
    }

    play.key = (code) => {
      if (code === 'KeyM') chart();
    };
    function chart() {
      G.hold();
      const canvas = h('canvas', { class: 'hh-chart', role: 'img', 'aria-label': 'Map of the Chase with the fences of the course' });
      const f = run.to;
      overlay.show({
        title: course.name,
        content: h('div', { class: 'hh-sheet hh-maps' }, canvas, h('p', { class: 'hh-soft' }, `${course.fences.length} fences, about ${far(course.length)} round. ${f === course.finish ? 'Only the finish is left' : `Fence ${run.next + 1}, ${LOOKS[f.look].name.toLowerCase()}, is next`}. The clock waits while you look.`)),
        buttons: [{ label: 'Ride on', primary: true, onClick: G.resume }, { label: 'Retire', onClick: () => (G.resume(), results()) }],
      });
      H.chasePlan(canvas, land, { ...sheet(), horse: view.horse.at, gates: gates(), way, bare: true, trail: run.trail });
    }
    play.chart = chart;
    play.pauses = () => [{ label: 'Map', onClick: chart }, !(G.job && G.job.kind === 'show') && { label: 'Start again', onClick: () => G.restart(play.again()) }, { label: 'Retire', onClick: () => (G.resume(), results()) }];

    function coach() {
      const { horse } = view;
      const { rider } = G;
      const touch = G.touchy();
      if (doneFor) return say('done', Math.abs(run.late) <= H.CROSS.GRACE ? 'Home on time!' : 'Home!');
      if (stopped && horse.speed < 1.5) return say('again', 'Turn round and come again');
      if (!run.running) return say('start', key(touch ? 'Faster' : '↑'), 'when you are ready: the clock starts as you move');
      const s = run.sight;
      const mine = s && s.f === course.fences[run.next];
      if (mine && s.cantering && !run.locked && prefs.help !== 'none' && s.strides < 5) {
        if (rider.gait > 3) return G.sayGait('canter', 'Steady for the fence:');
        if (!s.ok) return G.sayStride(s.over > 0 ? 1 : -1);
        return say('keep', 'That fits. Keep it');
      }
      if (prefs.help === 'none') return say('');
      if (G.rode < 9) return say('free', 'Any way you like, from flag to flag');
      const gap = Math.hypot(run.to.x - horse.at.x, run.to.z - horse.at.z);
      if (run.wind < 0.25 && rider.gait > 2) return say('wind', `${me.name} is puffing. A steady canter, or a trot`);
      if (run.late > 8 && run.wind > 0.45 && gap > 70 && rider.gait === 3) return G.sayGait('gallop', 'Behind time. Room to');
      if (run.late < -10 && rider.gait > 2 && gap > 40) return say('early', 'Well ahead of time. No hurry');
      if (rider.gait < 3 && rider.gait > 0 && gap < 40 && run.wind > 0.3 && run.to !== course.finish && !run.to.water) return G.sayGait('canter', 'For the fence:');
      return say('');
    }
    play.readouts = () => {
      coach();
      const f = run.to;
      const end = f === course.finish;
      const left = course.target - run.time;
      G.card({
        name: run.done ? 'Home' : end ? 'The finish' : `${run.next + 1} of ${course.fences.length}: ${LOOKS[f.look].name}`,
        way: !run.running ? `${secs(course.target)} to get round in` : `${left >= 0 ? `${secs(left)} left` : `${secs(-left)} over`}, ${clock(run.late)}`,
        next: H.CROSS.windOf(run.wind),
        bar: run.wind,
      });
      const { x, z } = view.horse.at;
      const d = Math.hypot(f.x - x, f.z - z);
      const label = end ? 'Finish' : String(run.next + 1);
      G.pointAt(doneFor || view.horse.doing === 'jump' ? null : [f.x, land.ground(f.x, f.z) + (end ? 3.2 : f.h + 1.6), f.z], d > 60 ? `${label} · ${far(d)}` : label);
    };

    const LOST = {
      stops: (n) => (n === 1 ? 'One stop' : `${n} stops`), waved: (n) => (n === 1 ? 'Waved past a fence' : `Waved past ${n} fences`), rough: (n) => (n === 1 ? 'One rough jump' : `${n} rough jumps`),
      missed: (n) => (n === 1 ? 'One fence not reached' : `${n} fences not reached`), time: (n) => (n > 0 ? `${n} s over the time` : `${-n} s too fast`),
    };
    function results() {
      const score = run.score();
      const old = me.best[play.slot];
      const isBest = run.done && (old === undefined || score > old);
      const drawing = h('canvas', { class: 'hh-chart' });
      const late = Math.round(run.time - course.target);
      const lost = run.lost();
      const lines = [...lost.map((l) => [`−${Math.round(l.marks)}`, LOST[l.what](l.n)]), ...run.marks.filter((m) => m.stops || m.kind === 'rough').map((m) => [`${m.fence + 1}`, `${LOOKS[m.look].name}: ${m.note || 'a bit of a scramble'}`])];
      G.over({ quality: H.Yard.quality(score), score, best: play.slot ? { [play.slot]: isBest ? score : old } : null }, {
        title: !run.done ? 'Not all the way round' : score >= 95 ? 'Double clear' : score >= 80 ? 'Well ridden' : score >= 60 ? 'Home safe' : 'A long way round',
        content: h(
          'div',
          { class: 'hh-sheet' },
          h('p', { class: 'hh-total' }, h('b', {}, `${score}%`), h('span', {}, `${course.name}. `, h('br'), run.done ? `${secs(run.time)} against ${secs(course.target)}${Math.abs(late) <= H.CROSS.GRACE ? ': on time' : ''}.` : `${run.next} of ${course.fences.length} fences jumped.`, play.slot && isBest && old !== undefined && ` Your best so far, up from ${old}%.`)),
          drawing,
          lines.length > 0 && h('div', { class: 'hh-list', tabindex: '0' }, h('table', {}, h('tbody', {}, lines.map((l) => h('tr', {}, l.map((t) => h('td', {}, t))))))),
        ),
        buttons: [
          { label: 'Ride it again', primary: true, onClick: () => G.restart(play.again()) },
          { label: 'Another course', onClick: () => G.restart({ level: course.level, slot: play.slot }) },
          { label: 'Change horse or ride', onClick: G.practice },
        ],
      });
      H.chasePlan(drawing, land, { ...sheet(), gates: { ...gates(), next: 99 }, trail: run.trail, bare: true });
    }
    /** From behind the finish, looking back at her. */
    play.after = () => ({ far: 7.4, up: 1.9, turn: -view.horse.at.heading - 0.6, side: 2.1 });
    return play;
  };
})();
