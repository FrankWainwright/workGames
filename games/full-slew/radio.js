// Full Slew: what you see and hear of the rivals while you race: names over the cars in front, a mark for whoever comes
// from behind, and now and then a line on the radio. It reads the race and never changes it.
//
//   const radio = FullSlew.makeRadio({ h, root, view, chip });      // chip(id): the colour of a car
//   radio.hear(name, data, car);        everything race.tell says
//   radio.frame(dt, race);              every frame of a race, after it is drawn
//   radio.quiet();                      no race
//   radio.log                           the last lines, for the tests: [id, key]
//
// Lines are in DRIVERS (rivals.js), under the reason for them. They come in turn, not by chance.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  // How much a line matters. One that matters more cuts another off; the others wait until the radio was silent for a while.
  const WEIGHT = { hunt: 3, attack: 3, crack: 3, hit: 3, struck: 3, block: 2, pass: 2, passed: 2, missed: 2, start: 1, chase: 1, show: 1, nervous: 1, win: 1 };
  const SILENCE = [0, 5, 2.5, 0.6];
  const LONG = 2.4; // seconds a line stays
  const AGAIN = 14; // before the same rival says the same kind of thing
  const SEEN = 160; // metres: names of cars further off would only be in the way
  const BEHIND = 60;

  function makeRadio({ h, root, view, chip }) {
    const who = h('b');
    const line = h('span');
    const box = h('div', { class: 'fs-radio', role: 'status' }, who, line);
    // One mark for every rival; it is a name over the car or, for a car that is out of the picture, a mark at the edge.
    const marks = FS.DRIVERS.map((d) => h('div', { class: 'fs-mark-of', hidden: true }, h('b', {}, d.name), h('span', {}, d.known)));
    root.append(...marks, box);

    let time = 0;
    let now = null; // { weight, until }
    let last = -9; // when the last line ended
    let hitter = null;
    const said = {}; // when each rival said each kind of thing, and how often
    const side = []; // who was in front of you, by car: 1 or −1
    const log = [];

    function say(id, key) {
      const driver = FS.DRIVERS[id - 1];
      const lines = driver.says[key];
      const weight = WEIGHT[key];
      if (!lines || !weight) return;
      const before = said[id + key] || { at: -99, times: 0 };
      if (time - before.at < AGAIN) return;
      if (now ? weight <= now.weight : time - last < SILENCE[weight]) return;
      said[id + key] = { at: time, times: before.times + 1 };
      now = { weight, until: time + LONG };
      who.textContent = driver.name;
      line.textContent = lines[before.times % lines.length];
      box.style.setProperty('--of', chip(id));
      box.classList.add('is-in');
      log.push([id, key]);
      if (log.length > 40) log.shift();
    }
    function hush() {
      box.classList.remove('is-in');
      if (now) last = time;
      now = null;
    }

    function hear(name, data, car, race) {
      const me = race.cars[0];
      const mine = car === me;
      const far = Math.abs(car.s - me.s);
      if (name === 'go') say(2, 'start');
      else if (name === 'mood') {
        // What they do to each other is their business, unless you can see it.
        const { on } = race.minds[car.id];
        if (data === 'show' ? car.s > me.s && far < 220 : data === 'crack' ? far < 150 : data === 'missed' || !on) say(car.id, data);
      } else if (name === 'hit') hitter = car;
      else if (name === 'struck') {
        if (mine && hitter && !car.done) say(hitter.id, 'hit');
        else if (hitter === me) say(car.id, 'struck');
      } else if (name === 'finish' && !mine && data === 1) say(car.id, 'win');
    }

    const shown = [];
    function frame(dt, race) {
      time += dt;
      if (now && time > now.until) hush();
      const me = race.cars[0];
      shown.length = 0;
      const near = race.cars.slice(1).sort((a, b) => Math.abs(a.s - me.s) - Math.abs(b.s - me.s));
      let [ahead, behind] = [0, 0];
      for (const car of near) {
        const gap = car.s - me.s;
        const mark = marks[car.id - 1];
        const mind = race.minds[car.id];
        // Who got past whom.
        const was = side[car.id];
        if (Math.abs(gap) > 6) {
          side[car.id] = Math.sign(gap);
          if (was && was !== side[car.id] && race.time > 5 && !me.done && me.down <= 0 && car.down <= 0) say(car.id, gap > 0 ? 'pass' : 'passed');
        }
        const spot = gap > -8 && gap < SEEN && car.down <= 0 ? view.where(car) : null;
        const edge = !spot && gap > -BEHIND && gap < 8 && car.down <= 0;
        const show = !me.done && race.time > 1.4 && ((spot && ahead < 3) || (edge && behind < 2));
        mark.hidden = !show;
        if (!show) continue;
        const after = !mind.on && (mind.mood === 'hunt' || mind.mood === 'swing');
        mark.classList.toggle('is-after-you', after);
        mark.classList.toggle('is-attacking', !mind.on && mind.mood === 'attack');
        mark.classList.toggle('is-behind', !spot);
        mark.style.setProperty('--of', chip(car.id));
        let [x, y] = spot || [];
        if (spot) {
          ahead++;
          // Two names in one place: the one further off goes up.
          for (const other of shown) if (Math.abs(other[0] - x) < 130 && Math.abs(other[1] - y) < 40) y = other[1] - 40;
          shown.push([x, y]);
          mark.style.opacity = Math.min(1, 1.25 - gap / SEEN);
        } else {
          behind++;
          const { width, height } = view.box;
          // Where it is across the road, seen from you. Whoever is level with you is at the edge of the picture.
          const across = Math.max(-1, Math.min(1, (car.x - me.x) / 14));
          x = width * (0.5 + across * (gap > -8 ? 0.44 : 0.3));
          y = height - (gap > -8 ? 240 : 70) - (behind > 1 ? 40 : 0);
          mark.style.opacity = after ? 1 : 0.4 + 0.6 * (1 + gap / BEHIND);
        }
        mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    }

    function quiet() {
      hush();
      last = -9;
      time = 0;
      hitter = null;
      side.length = 0;
      for (const key of Object.keys(said)) said[key].at = -99;
      for (const mark of marks) mark.hidden = true;
    }
    return { hear, frame, quiet, log };
  }

  Object.assign(FS, { makeRadio });
})();
