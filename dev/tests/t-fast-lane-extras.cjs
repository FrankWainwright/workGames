// What you can do and drive besides steering: pickups, nitro, armour, lorries on stilts, lights and
// horn, a smoke and a drink (and what they do to your sight), the four rides, and the turning speed
// of a custom road. The rules are checked in both looks, which have to agree to the last number.
const { run, sleep } = require('./harness.cjs');

const GPU_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const KEY = 'workgames:game:fast-lane:prefs';
const must = (ok, message) => {
  if (!ok) throw new Error(message);
};
const open = async (page, look) => {
  if (look) await page.evaluate(([k, look]) => localStorage.setItem(k, JSON.stringify({ look })), [KEY, look]);
  await page.evaluate(() => (location.hash = '/play/fast-lane'));
  await page.waitForSelector('.kit-overlay:not([hidden]) >> text=Fast Lane');
};

/** Everything that can be checked without waiting, in one go, so no frame gets in between. */
const measure = () => {
  const F = window.__fastLane;
  const out = {};
  const near = (x) => +x.toFixed(3);
  /** An empty road with nothing on it but what a check puts there. */
  const fresh = (ride = 'street', road = 'pinewood') => {
    F.setRide(ride);
    F.start(road, { seed: 4 });
    F.empty();
    for (const k of F.pickups) k.got = true;
    F.simulate(0.5);
    return F.run;
  };

  // Pickups turn up by themselves, spread out and in lanes that are open.
  F.setRide('street');
  F.start('redmesa', { seed: 9, auto: true });
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    F.simulate(1);
    for (const k of F.pickups) seen.add(`${k.kind}@${Math.round(k.s)}`);
  }
  out.laid = [...seen].map((x) => ({ kind: x.split('@')[0], s: +x.split('@')[1] })).sort((a, b) => a.s - b.s);

  // Each one does what it says; a second armour is worth points.
  let r = fresh();
  for (const kind of ['nitro', 'armour', 'double']) {
    F.drop(kind, 10);
    F.simulate(0.5);
  }
  out.took = { nitro: r.nitro, armour: r.armour, double: r.doubleT > 10, picked: r.picked };
  const before = r.score;
  F.drop('armour', 10);
  F.simulate(0.5);
  out.took.spare = { armour: r.armour, points: Math.round(r.score - before) };
  F.drop('nitro', 10, 4);
  F.simulate(0.5);
  out.took.wide = r.nitro;

  // Nitro: much faster for three seconds, once per bottle.
  r = fresh();
  F.act('boost');
  const none = r.boostT;
  r.nitro = 1;
  const v0 = r.speed;
  F.act('boost');
  F.simulate(2.5);
  const v1 = r.speed;
  F.simulate(6);
  out.nitro = { none, left: r.nitro, before: Math.round(v0 * 3.6), during: Math.round(v1 * 3.6), after: Math.round(r.speed * 3.6) };

  // Points count double.
  const gain = (set) => {
    const q = fresh();
    set(q);
    const from = q.score;
    F.simulate(2);
    return q.score - from;
  };
  const plain = gain(() => {});
  out.points = { double: near(gain((q) => (q.doubleT = 12)) / plain), canned: near(gain((q) => (q.drunk = 2)) / plain) };

  // Armour takes one square hit, from the front or from behind. The next one ends it.
  const hit = (armour, type = 'van') => {
    const q = fresh();
    q.armour = armour;
    F.place(type, 16, 0.2, 10);
    const res = F.simulate(0.8);
    return { state: res.state, armour: q.armour, flying: F.flying.length, kmh: res.kmh };
  };
  out.bare = hit(0);
  out.plated = hit(1);
  out.lorry = hit(1, 'lorry');

  // Lorries on stilts: under the middle and out in front is free and pays, the legs are solid.
  const under = (offset, ride) => {
    const q = fresh(ride);
    F.place('stilt', 16, offset, 60);
    const res = F.simulate(2.2);
    return { state: res.state, unders: q.unders, crash: res.crash };
  };
  out.under = Object.fromEntries(F.rides.map((id) => [id, under(0, id)]));
  out.legs = [under(-1.75), under(1.75)];

  // Flash at the car in front: it makes way or hurries up. Four times in a row and it brakes.
  const ahead = () => {
    const q = fresh('street', 'neon');
    // In our own lane, wherever that is.
    let lane = 0;
    for (let i = 0; i < 5; i++) if (Math.abs(F.laneU(i) - q.u) < Math.abs(F.laneU(lane) - q.u)) lane = i;
    F.join('car', lane, 40, 90);
    return F.traffic[F.traffic.length - 1];
  };
  let t = ahead();
  const was = t.lane;
  t.t = 5;
  F.act('flash');
  out.flash = { moves: t.sig > 0 || t.lane !== was, hurries: t.hurry > 0, at: t.flashed };
  t = ahead();
  for (let i = 0; i < 4; i++) {
    F.act('flash');
    F.simulate(0.02);
    F.run.flashAt = -1;
  }
  out.spite = t.grump > 0;

  // A smoke stretches the near-miss chain and slows the wheel; a can pays, sways and wears off.
  const chain = (smoke) => {
    const q = fresh();
    if (smoke) F.act('smoke');
    q.combo = 3;
    q.comboT = 2;
    F.simulate(1);
    return near(2 - q.comboT);
  };
  out.chain = { plain: chain(false), smoking: chain(true) };
  r = fresh();
  const sober = F.wander;
  F.act('drink');
  const early = r.drunk;
  F.simulate(1.7);
  const one = r.drunk;
  let sway = 0;
  for (let i = 0; i < 40; i++) {
    F.simulate(0.05);
    sway = Math.max(sway, Math.abs(F.wander));
  }
  for (let i = 0; i < 6; i++) {
    F.act('drink');
    F.simulate(1.65);
  }
  out.drink = { sober, early, one: near(one), sway: near(sway), most: r.drunk <= 3 && r.drunk > 2, cans: r.cans };
  r = fresh('bike');
  F.act('smoke');
  F.act('drink');
  out.helmet = { smoke: r.smokeT, sip: r.sipT };

  // The rides: sizes, top speed, bests of their own (the first ride keeps the ones from before).
  out.rides = F.rides.map((id) => {
    const q = fresh(id);
    F.simulate(3);
    const { PW, PL } = F.sizes;
    const kmh = Math.round(q.speed * 3.6);
    F.empty();
    F.place('car', 14, 0.9 + PW - 0.12, 20); // a touch, no more
    const res = F.simulate(1.2);
    return { id, PW, PL, kmh, key: F.bestKey('pinewood'), armour: q.armour, touched: res.state };
  });

  // Turning speed: 100 is what it always was, and does not even show in a road's code or record.
  const turn = (turning) => {
    F.setCustom({ ...F.cleanCustom({}), bends: 0, turning });
    fresh('street', 'custom');
    F.run.steer = 1;
    F.simulate(0.12);
    return near(Math.abs(F.run.head));
  };
  const base = F.cleanCustom({});
  const quick = F.cleanCustom({ ...base, turning: 220 });
  // A road at 100 does not carry the number at all.
  const speed = (c) => c.turning ?? 100;
  const code = (c) => speed(F.cleanCustom(F.parseCode(F.customCode(c))));
  out.turning = {
    turn: [40, 100, 250].map(turn),
    limits: [5, 9000, 100].map((turning) => speed(F.cleanCustom({ ...base, turning }))),
    code: [code(base), code(quick)],
    hidden: !atob(F.customCode(base).slice(4).replace(/-/g, '+').replace(/_/g, '/')).includes('turning'),
    record: F.customKey(quick) !== F.customKey(base),
  };
  F.setRide('street');
  return out;
};

const rules = (look) => async () => {
  let m;
  await run(
    `fl-extras-${look}`,
    async (page, { shot }) => {
      await open(page, look);
      m = await page.evaluate(measure);
      const say = (what, v) => console.log(`${look} ${what}:`, JSON.stringify(v));
      const gaps = m.laid.slice(1).map((k, i) => k.s - m.laid[i].s);
      say('laid out', m.laid.map((k) => `${k.kind} ${k.s}`));
      must(m.laid.length >= 4, 'hardly any pickups on the road');
      must(gaps.every((g) => g >= 440), `pickups ${Math.min(...gaps)} m apart`);
      say('picked up', m.took);
      must(m.took.nitro === 1 && m.took.armour === 1 && m.took.double && m.took.picked === 3, 'a pickup did not count');
      must(m.took.spare.armour === 1 && m.took.spare.points > 250, 'a second armour should be worth points');
      must(m.took.wide === 1, 'picked up a bottle from another lane');
      say('nitro', m.nitro);
      must(m.nitro.none === 0 && m.nitro.left === 0, 'nitro without a bottle');
      must(m.nitro.during > m.nitro.before + 60 && m.nitro.after < m.nitro.before + 25, 'nitro does not push, or never stops');
      say('points', m.points);
      must(Math.abs(m.points.double - 2) < 0.02, 'double points are not double');
      must(m.points.canned > 1.8 && m.points.canned < 2.01, 'two cans should pay almost double');
      say('hits', [m.bare, m.plated, m.lorry]);
      must(m.bare.state !== 'running', 'a square hit without armour should end the run');
      for (const h of [m.plated, m.lorry]) must(h.state === 'running' && h.armour === 0 && h.flying === 1, `armour did not take the hit: ${JSON.stringify(h)}`);
      say('stilts', [m.under, m.legs]);
      for (const [id, u] of Object.entries(m.under)) must(u.state === 'running' && u.unders === 1, `${id} does not fit under a stilt lorry: ${JSON.stringify(u)}`);
      for (const l of m.legs) must(l.state !== 'running', 'drove through the legs of a stilt lorry');
      say('flash', [m.flash, m.spite]);
      must(m.flash.moves || m.flash.hurries, 'flashing does nothing');
      must(m.spite, 'four flashes should make the driver in front brake');
      say('habits', [m.chain, m.drink, m.helmet]);
      must(m.chain.plain > 0.95 && m.chain.smoking < 0.55, 'a cigarette should make the chain last twice as long');
      must(m.drink.sober === 0 && m.drink.early === 0 && m.drink.one > 0.95, 'a drink should work once it is down');
      must(m.drink.sway > 0.02 && m.drink.most, 'a drink should make the car wander, and stop at three');
      must(m.helmet.smoke === 0 && m.helmet.sip === 0, 'smoking or drinking with a helmet on');
      say('rides', m.rides);
      const [street, muscle, micro, bike] = m.rides;
      must(new Set(m.rides.map((q) => q.key)).size === 4 && !street.key.includes('street'), 'each ride needs bests of its own, and the first keeps the old ones');
      must(bike.PW < micro.PW && micro.PW < street.PW && street.PW < muscle.PW, 'the rides are not the sizes they should be');
      must(bike.kmh > street.kmh && muscle.kmh > street.kmh && micro.kmh < street.kmh, 'the rides are not as fast as they should be');
      must(muscle.armour === 1 && street.armour === 0, 'only the muscle car starts with armour');
      must(bike.touched !== 'running' && [street, muscle, micro].every((q) => q.touched === 'running'), 'a touch should end it for the motorbike alone');
      say('turning', m.turning);
      const [slow, usual, fast] = m.turning.turn;
      must(slow < usual * 0.75 && fast > usual * 1.5, 'turning speed does not change how the car turns');
      must(m.turning.limits.join() === '30,300,100', 'turning speed is not kept within its limits');
      must(m.turning.code.join() === '100,220' && m.turning.hidden && m.turning.record, 'turning speed and road codes');

      // To look at: what lies on the road, the way under a lorry, and every ride from behind.
      const pose = async (name, js, wait = 400) => {
        await page.evaluate((js) => new Function('F', js)(window.__fastLane), js);
        await sleep(wait);
        await shot(name);
      };
      await pose('pickups', `F.setView('chase'); F.start('saltmarsh', { seed: 2 }); F.empty(); F.simulate(1); F.drop('nitro', 15, -2.6); F.drop('armour', 19, 0); F.drop('double', 23, 2.6);`, 80);
      await pose('stilt', `F.start('cargo', { seed: 2 }); F.empty(); F.simulate(1); F.place('stilt', 14, 0, 120); F.simulate(0.2);`, 80);
      for (const id of ['muscle', 'micro', 'bike']) {
        await pose(id, `F.setRide('${id}'); F.setView('chase'); F.start('cargo', { seed: 6, auto: true }); F.simulate(9);`);
        await pose(`${id}-in`, `F.setView('cockpit');`);
      }
    },
    { args: GPU_ARGS, query: '?debug', viewport: { width: 1000, height: 625 } },
  );
  return m;
};

/** The buttons and keys, and what a drink and a smoke look like, in real time. */
const sight = (look) => () =>
  run(
    `fl-sight-${look}`,
    async (page, { shot }) => {
      await open(page, look);
      const drive = (view = 'cockpit') =>
        page.evaluate((view) => {
          const F = window.__fastLane;
          F.setView(view);
          F.start('pinewood', { seed: 4, auto: true });
          F.empty();
        }, view);
      const look1 = () =>
        page.evaluate(() => {
          const F = window.__fastLane;
          const sheets = [...document.querySelectorAll('.fl > canvas:not(.fl-canvas)')].map((el) => el.style.visibility === 'visible');
          const inside = document.querySelector('.ck, .fl-cockpit');
          const { smokeT, sipT, drunk, steer } = F.run;
          return { ...F.sight, back: sheets[0], front: sheets[1], dash: inside.style.filter, smokeT, sipT, drunk, steer, hud: getComputedStyle(document.querySelector('.kit-hud')).filter };
        });
      const until = async (what, ok, tries = 60) => {
        let s;
        for (let i = 0; i < tries; i++) {
          s = await look1();
          if (ok(s)) return s;
          await sleep(250);
        }
        throw new Error(`${look}: ${what}: ${JSON.stringify(s)}`);
      };

      // 1. Sober: nothing over the picture.
      await drive();
      await sleep(400);
      let s = await look1();
      must(!s.back && !s.front && !s.dash && s.blur === 0, `${look}: something is over the picture of a sober driver: ${JSON.stringify(s)}`);

      // 2. A can, from its button. Pressing it must not steer.
      await page.click('.fl-tool[data-tool="drink"]');
      s = await look1();
      must(s.sipT > 0, `${look}: the drink button does nothing`);
      await until('one drink should blur the road', (x) => x.back && x.blur > 0.8 && x.double > 0);
      await page.evaluate(() => (window.__fastLane.run.drunk = 1));
      await shot('one');

      // 3. More of it, worse; the dash goes soft too, and the score stays sharp.
      let three;
      for (let i = 0; i < 40 && !(three && three.blur > 5 && three.dash); i++) {
        await page.evaluate(() => (window.__fastLane.run.drunk = 3)); // or it would wear off meanwhile
        await sleep(250);
        three = await look1();
      }
      must(three.blur > 5 && three.dash, `${look}: three drinks should blur a lot, and the dash with it: ${JSON.stringify(three)}`);
      must(three.hud === 'none', `${look}: the score is blurred`);
      await shot('three');

      // 4. A cigarette, from its key: haze over everything, thinner than a drink but there.
      await drive();
      await page.keyboard.press('q');
      s = await until('a smoke should fill the car', (x) => x.front && x.haze > 0.4 && x.back);
      must(s.smokeT > 0 && s.drunk === 0, `${look}: Q should light a cigarette: ${JSON.stringify(s)}`);
      await shot('smoke');
      // The next one is thicker.
      await page.evaluate(() => {
        const r = window.__fastLane.run;
        r.chain = 3;
        r.smokeT = 9;
      });
      await until('chain smoking should be thicker', (x) => x.haze > 0.85);
      await shot('fug');

      // 5. It clears, and the sheets are put away. From outside the car it shows as well.
      await page.evaluate(() => {
        const F = window.__fastLane;
        F.setView('chase');
        F.run.smokeT = 0;
        F.run.drunk = 2;
      });
      await until('a drink should blur the view from behind the car', (x) => x.back && x.blur > 2 && !x.dash);
      await shot('behind');
      await page.evaluate(() => (window.__fastLane.run.drunk = 0));
      // It fades a little every frame, and without a graphics chip there may be only a few of those a second.
      await until('it never clears', (x) => !x.back && !x.front, 240);

      // 6. A new run starts sober, and so does the start screen.
      await page.evaluate(() => (window.__fastLane.run.drunk = 3));
      await until('drunk again', (x) => x.blur > 1);
      await drive();
      await sleep(300);
      s = await look1();
      must(!s.back && s.blur < 0.1, `${look}: a new run started drunk: ${JSON.stringify(s)}`);

      // 7. Lights and horn from their keys and buttons.
      const horn = () => page.evaluate(() => (window.__fastLane.run.auto = false, window.__fastLane.run.horn));
      await horn();
      await page.keyboard.down('h');
      await sleep(250);
      must(await horn(), `${look}: H does not beep`);
      await page.keyboard.up('h');
      await sleep(250);
      must(!(await horn()), `${look}: the horn does not stop`);
      await page.keyboard.press('f');
      const lit = await page.evaluate(() => window.__fastLane.run.flashAt);
      must(lit > 0, `${look}: F does not flash`);
    },
    { args: GPU_ARGS, query: '?debug', viewport: { width: 1000, height: 625 } },
  );

(async () => {
  const [comic, classic] = await Promise.all([rules('comic')(), rules('classic')(), sight('comic')(), sight('classic')()]);
  if (JSON.stringify(comic) !== JSON.stringify(classic)) {
    for (const k of Object.keys(comic)) if (JSON.stringify(comic[k]) !== JSON.stringify(classic[k])) console.log('differs:', k, JSON.stringify(comic[k]), JSON.stringify(classic[k]));
    console.error('the two looks play by different rules');
    process.exitCode = 1;
  }
})();
