// Full Slew: cups, points and what they open; and the ghost of a lap. No page code, so it also runs in Node.
// Load track.js first.
//
//   FullSlew.CUPS                             eight cups of three races: [circuit, driven backwards]
//   const cup = FullSlew.makeCup('lantern', 'normal');       // { id, level, race: 0, points: [0 × 8], … }: plain data
//   FullSlew.score(cup, order)                after each race: the ids of the cars as they finished
//   FullSlew.standings(cup)                   ids, the leader first
//   FullSlew.crown(done, cup)                 at the end: writes the place down, returns { place, cups, cars } newly open
//   FullSlew.opened(done)                     { cups: [ids], cars: [ids], wins }: what may be played
//
// `done` is what is saved: { [cup]: { [level]: best place } }, places 1 to 3 only.
//
//   const tape = FullSlew.recorder(s0);  tape.add(car, t);  tape.text()      a lap as a short string; s0 is where it starts
//   const ghost = FullSlew.player(text);  ghost.at(t, out)                   { s, x, h, nose, dir } at t seconds, s from s0
//   ghost.when(s)                                                            when it was s metres past the start
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});

  // Every circuit is in three cups, and driven backwards in at least one of the last four.
  const BACK = true;
  const CUPS = [
    { id: 'lantern', name: 'Lantern Cup', races: [['carousel'], ['rime'], ['gloamwood']] },
    { id: 'deepwater', name: 'Deepwater Cup', races: [['hadal'], ['thunderhead'], ['nightshift']] },
    { id: 'ember', name: 'Ember Cup', races: [['crucible'], ['carousel'], ['infall']] },
    { id: 'undergrowth', name: 'Undergrowth Cup', races: [['gloamwood'], ['hadal'], ['crucible']] },
    { id: 'stormglass', name: 'Stormglass Cup', races: [['thunderhead', BACK], ['infall'], ['rime']] },
    { id: 'mirror', name: 'Mirror Cup', races: [['nightshift', BACK], ['carousel', BACK], ['hadal', BACK]] },
    { id: 'frostfire', name: 'Frostfire Cup', races: [['rime', BACK], ['nightshift'], ['crucible', BACK]] },
    { id: 'lastlight', name: 'Last Light Cup', races: [['infall', BACK], ['gloamwood', BACK], ['thunderhead']] },
  ];
  const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
  const FIRST = 2; // cups that are open from the start
  // How many different cups have to be won for a car. The other four are there from the start.
  const PRIZES = { mobula: 1, auroch: 2, narwhal: 3, torc: 5 };

  const makeCup = (id, level, qualify = false) => ({ id, level, qualify, race: 0, points: Array(8).fill(0), best: Array(8).fill(9), last: [], seed: 1 });

  function score(cup, order) {
    cup.last = order.slice();
    order.forEach((car, place) => {
      cup.points[car] += POINTS[place] || 0;
      cup.best[car] = Math.min(cup.best[car], place + 1);
    });
    cup.race++;
    cup.grid = null; // the next race has another one
    return cup;
  }
  /** Level on points: the better single result, then the later race. */
  const standings = (cup) => cup.points.map((_, i) => i).sort((a, b) => cup.points[b] - cup.points[a] || cup.best[a] - cup.best[b] || cup.last.indexOf(a) - cup.last.indexOf(b));

  function opened(done) {
    const best = (cup) => Math.min(9, ...Object.values((done && done[cup.id]) || {}));
    const wins = CUPS.filter((c) => best(c) === 1).length;
    const podiums = CUPS.filter((c) => best(c) <= 3).length;
    return {
      wins,
      cups: CUPS.slice(0, FIRST + podiums).map((c) => c.id),
      cars: Object.keys(FS.CARS).filter((id) => !(PRIZES[id] > wins)),
    };
  }
  function crown(done, cup) {
    const before = opened(done);
    const place = standings(cup).indexOf(0) + 1;
    const kept = done[cup.id] || (done[cup.id] = {});
    if (place <= 3) kept[cup.level] = Math.min(kept[cup.level] || 9, place);
    if (!Object.keys(kept).length) delete done[cup.id];
    const after = opened(done);
    return { place, cups: after.cups.filter((id) => !before.cups.includes(id)), cars: after.cars.filter((id) => !before.cars.includes(id)) };
  }

  // ================================================================ ghosts
  // Ten times a second: metres since the last time, metres across, metres up, and both angles, two characters each.
  const EVERY = 0.1;
  const BASE = 90;
  const RANGES = [[0, 60], [-20, 20], [-40, 60], [-Math.PI, Math.PI], [-Math.PI, Math.PI]];
  const char = (n) => String.fromCharCode(35 + n + (n >= 57 ? 1 : 0)); // from # up, without the backslash
  const code = (c) => (c > 92 ? c - 36 : c - 35);
  const pack = (v, [a, b]) => {
    const n = Math.round(Math.min(1, Math.max(0, (v - a) / (b - a))) * (BASE * BASE - 1));
    return char(Math.floor(n / BASE)) + char(n % BASE);
  };
  const unpack = (text, i, [a, b]) => a + ((code(text.charCodeAt(i)) * BASE + code(text.charCodeAt(i + 1))) / (BASE * BASE - 1)) * (b - a);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  /** Call `add` every frame with the time since the start of the lap. Between two frames it works out where the car was. */
  function recorder(from = 0) {
    let text = '';
    let rows = 0;
    let far = 0; // where the ghost will be after what is written: errors do not add up
    let was = null;
    return {
      add({ s, x, h, nose, dir }, t) {
        const now = { t, s: s - from, x, h, nose, dir };
        const last = was || { ...now, t: 0, s: 0 }; // the clock starts on the line, a little before the first frame
        for (; rows * EVERY <= t; rows++) {
          const k = t > last.t ? Math.min(1, Math.max(0, (rows * EVERY - last.t) / (t - last.t))) : 1;
          const mix = (a, b) => a + (b - a) * k;
          const turn = (a, b) => wrap(a + wrap(b - a) * k);
          const bits = pack(mix(last.s, now.s) - far, RANGES[0]);
          far += unpack(bits, 0, RANGES[0]);
          text += bits + pack(mix(last.x, x), RANGES[1]) + pack(mix(last.h, h), RANGES[2]) + pack(turn(last.nose, nose), RANGES[3]) + pack(turn(last.dir, dir), RANGES[4]);
        }
        was = now;
      },
      text: () => text,
    };
  }
  function player(text) {
    const rows = [];
    let s = 0;
    for (let i = 0; i + 10 <= text.length; i += 10) {
      s += unpack(text, i, RANGES[0]);
      rows.push([s, ...[1, 2, 3, 4].map((k) => unpack(text, i + k * 2, RANGES[k]))]);
    }
    const last = rows.length - 1;
    return {
      long: last * EVERY,
      at(t, out = {}) {
        const q = Math.min(Math.max(0, t / EVERY), last);
        const [a, b] = [rows[Math.floor(q)], rows[Math.min(last, Math.floor(q) + 1)]];
        const k = q - Math.floor(q);
        const mix = (i) => a[i] + (b[i] - a[i]) * k;
        const turn = (i) => a[i] + wrap(b[i] - a[i]) * k;
        return Object.assign(out, { s: mix(0), x: mix(1), h: mix(2), nose: turn(3), dir: turn(4) });
      },
      when(at) {
        let [lo, hi] = [0, last];
        if (at >= rows[hi][0]) return last * EVERY;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (rows[mid][0] <= at) lo = mid;
          else hi = mid;
        }
        const long = rows[hi][0] - rows[lo][0];
        return (lo + (long > 0 ? Math.min(1, Math.max(0, (at - rows[lo][0]) / long)) : 0)) * EVERY;
      },
    };
  }

  Object.assign(FS, { CUPS, POINTS, PRIZES, makeCup, score, standings, crown, opened, recorder, player });
})();
