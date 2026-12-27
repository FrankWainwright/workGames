// Combing and shoeing in Hock and Hoof, in Node: knots come out from the tips up, a foot can be cleaned, rasped, shod and
// nailed by anyone who takes care, carelessness costs something, and the yard keeps account of both.
const assert = require('assert');
const { comb } = require('./hock-comber.cjs');
const { shoe } = require('./hock-smith.cjs');
const { H, Yard } = require('./hock-yard.cjs');
const say = (...a) => console.log('[hock-care]', ...a);
const mean = (list, f) => list.reduce((a, x) => a + f(x), 0) / list.length;
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
const DT = 1 / 60;

// ---------------------------------------------------------------- combing
{
  const count = (tangle) => mean(many(20, (seed) => H.combing({ tangle }, { seed })), (c) => c.total);
  assert(count(0.05) < count(0.4) && count(0.4) < count(0.9), 'more tangled is more knots');
  assert.deepStrictEqual(H.combing({ tangle: 0.6 }, { seed: 3 }).locks.map((l) => l.knots.length), H.combing({ tangle: 0.6 }, { seed: 3 }).locks.map((l) => l.knots.length), 'the same every time');
  for (const tangle of [0, 0.1, 0.5, 0.95]) for (const seed of [1, 2, 3, 4]) {
    const c = comb({ tangle, seed });
    assert(c.finished() && c.quality() > 0.93, `careful hands get it all out: ${tangle} ${seed} ${c.quality()}`);
    assert(c.time < 90, `in a reasonable time: ${c.time}`);
  }
  const careful = many(10, (seed) => comb({ tangle: 0.8, seed }));
  const roots = many(10, (seed) => comb({ tangle: 0.8, seed, tips: false, firm: 0.7 }));
  const hasty = many(10, (seed) => comb({ tangle: 0.8, seed, tips: false, firm: 1.2, rush: 2 }));
  assert(mean(roots, (c) => c.time) > mean(careful, (c) => c.time) * 1.15, 'starting at the roots is slower');
  assert(mean(hasty, (c) => c.quality()) < mean(careful, (c) => c.quality()) - 0.2 && mean(hasty, (c) => c.tugs) > 8, 'pulling hurts, and shows');
  assert(hasty.every((c) => c.mood >= -1 && c.quality() >= 0), 'but it is never worse than that');
  say(`combing: careful ${mean(careful, (c) => c.time).toFixed(0)} s and ${mean(careful, (c) => c.quality()).toFixed(2)}, roots first ${mean(roots, (c) => c.time).toFixed(0)} s, hasty ${mean(hasty, (c) => c.quality()).toFixed(2)} with ${mean(hasty, (c) => c.tugs).toFixed(0)} tugs`);
}

// ---------------------------------------------------------------- a foot, job by job
const foot = (seed = 1, f = 'fore') => H.shoeing({ foot: f }, { seed });
const kinds = (s) => s.news.splice(0).map((n) => n.kind);
{
  // the pick: towards the toe is quicker, and the frog is soft
  const strokes = (up) => {
    const s = foot(2);
    const c = s.clods.find((q) => !q.stone);
    let n = 0;
    for (; c.left > 0 && n < 99; n++) s.pick([c.x, c.y - (up ? 0.04 : -0.04)], [c.x, c.y + (up ? 0.04 : -0.04)], DT);
    return n;
  };
  assert(strokes(true) * 1.8 < strokes(false), `heel to toe is the way: ${strokes(true)} against ${strokes(false)}`);
  const s = foot(2);
  s.clods.forEach((c) => (c.left = 0));
  assert(s.frog([0, -0.5]) && !s.frog([0.5, 0]) && !s.frog([0, 0.6]));
  for (let i = 0; i < 40; i++) s.pick([0, -0.6], [0, -0.5], DT);
  assert(kinds(s).includes('sore') && s.sore > 0, 'scraping the frog is felt');
  assert.strictEqual(foot(5).clods.filter((c) => c.stone).length, 1, 'there is always one stone');

  // the rasp: it takes the high places and leaves the low ones
  const r = foot(3);
  r.next();
  const before = [...r.rim];
  const top = r.rim.indexOf(Math.max(...r.rim));
  const u = (top / (H.shoeing.RIM - 1)) * 2 - 1;
  const on = (v) => r.outline(Math.max(-1, Math.min(1, v))).map((q) => q * 0.95);
  r.rasp(on(u), on(u + 0.05));
  assert(r.rim[top] < before[top], 'the high place comes down');
  assert(r.rim.every((h, i) => h <= before[i] && (Math.abs(i - top) < 6 || h === before[i])), 'and nothing far from it does');
  r.rasp([0, 0], [0.1, 0]);
  for (let i = 0; i < 400 && !r.away; i++) r.rasp(on(0), on(0.05));
  assert(kinds(r).includes('sore'), 'rasping what is level goes too far');
  assert(Math.min(...r.rim) >= -1.6, 'and never past the quick');

  // the hammer: from outside it goes in, from inside it goes out, and all behind that place goes along
  const f = foot(4);
  f.next();
  f.next();
  const { BENDS, HEEL, SHOE, MM } = H.shoeing;
  const blow = (j, from) => {
    const v = (j / (BENDS - 1)) * 2 - 1;
    const d = Math.hypot(...f.outline(v)) + f.bend(v) / MM - SHOE / 2 + (from === 'outside' ? 0.13 : -0.13);
    return f.strike([Math.sin(v * HEEL) * d, Math.cos(v * HEEL) * d]);
  };
  const shape = [...f.shoe];
  assert.deepStrictEqual({ ...blow(2, 'outside'), u: 0 }, { j: 2, from: 'outside', u: 0 });
  assert(f.shoe[2] < shape[2] && f.shoe[0] < shape[0] && f.shoe[5] === shape[5] && f.shoe[4] === shape[4], `one branch, from there to its heel: ${f.shoe}`);
  const hot = shape[2] - f.shoe[2];
  for (let t = 0; t < 12; t += DT) f.step(DT);
  const cold = f.shoe[2];
  blow(2, 'inside');
  assert(f.shoe[2] > cold && f.shoe[2] - cold < hot * 0.3, 'cold iron hardly moves');
  f.reheat();
  assert(blow(2, 'inside') === null, 'it cannot be hit in the fire');
  for (let t = 0; t < 2; t += DT) f.step(DT);
  assert(f.heat > 0.9 && f.heats === 2, 'and comes out hot');
  assert(f.strike([0, 0]) === null && f.strike([2.5, 0]) === null, 'the bare anvil bends nothing');

  // the nails: straight or not at all
  const n = foot(5);
  for (let i = 0; i < 3; i++) n.next();
  const until = (yes) => {
    for (let i = 0; i < 2000 && !yes(Math.abs(n.lean())); i++) n.step(DT);
  };
  until((l) => l > 0.4);
  assert(n.tap() === false && n.bent === 1 && n.nails[0].in === 0, 'a leaning nail bends');
  for (let i = 0; i < H.shoeing.TAPS; i++) (until((l) => l < 0.05), assert(n.tap()), n.step(DT));
  assert(n.at === 1, 'three straight blows and it is in');
}

// ---------------------------------------------------------------- whole feet
{
  for (const f of ['fore', 'hind']) for (const seed of many(12, (i) => i)) {
    const { s } = shoe({ foot: f, seed, skill: 0.95 });
    assert(s.stage === 'done' && s.quality() > 0.93, `every foot can be done well: ${f} ${seed} ${JSON.stringify(s.marks())}`);
  }
  const at = (skill) => mean(many(16, (seed) => shoe({ seed, skill })), (r) => r.s.quality());
  const [poor, fair, good] = [at(0.15), at(0.55), at(0.95)];
  assert(poor > 0.6 && poor < fair && fair <= good + 0.01, `a beginner's shoe stays on too: ${[poor, fair, good].map((q) => q.toFixed(2))}`);
  const lazy = foot(1);
  for (let i = 0; i < 4; i++) lazy.next();
  assert(lazy.stage === 'done' && lazy.quality() < 0.35, `doing nothing is worth little: ${lazy.quality()}`);
  // hammering at random must not shape a shoe
  const wild = many(8, (seed) => {
    const s = foot(seed);
    const rnd = H.dice(seed);
    s.next();
    s.next();
    for (let i = 0; i < 25; i++) {
      const a = (rnd() - 0.5) * 5;
      const r = 0.9 + (rnd() < 0.5 ? -0.13 : 0.13);
      s.strike([Math.sin(a) * r, Math.cos(a) * r]);
      for (let t = 0; t < 0.5; t += DT) s.step(DT);
      if (s.heat < 0.3) s.reheat();
    }
    return s.fits();
  });
  assert(mean(wild, (v) => v) < 0.7, `luck does not do it: ${wild}`);
  say(`shoeing: poor ${poor.toFixed(2)}, fair ${fair.toFixed(2)}, good ${good.toFixed(2)}`);
}

// ---------------------------------------------------------------- the yard
{
  const yard = Yard.fresh(3);
  const h = yard.horses[1];
  assert(h.feet === 0.5 && h.tangle === 0.45, 'a new yard starts in the middle');
  Object.assign(h, { feet: 0.3, tangle: 0.8, trust: 0.5 });
  const shown = Yard.turnout(h);
  Yard.train(h, 'mane', 1, 1, { tangle: 0 });
  assert(h.tangle === 0 && Yard.turnout(h) > shown + 5, 'a judge sees a combed mane');
  Yard.train(h, 'farrier', 0.9, 1);
  assert(h.feet > 0.9 && h.shod === 1, 'new shoes');
  assert(/good as new/.test(Yard.WORK.farrier.who(h, yard)), 'which do not need doing again tomorrow');
  const { feet } = h;
  Yard.train(h, 'flat', 0.8, 1);
  assert(h.feet < feet && h.tangle > 0, 'they wear, and hair knots');
  // good shoes make a ride worth more, by a little
  const gain = (feet) => {
    const x = { ...yard.horses[0], feet, best: {} };
    const from = x.schooling;
    Yard.train(x, 'flat', 0.8, 1);
    return x.schooling - from;
  };
  assert(gain(1) > gain(0) * 1.15 && gain(1) < gain(0) * 1.4, `feet matter a little: ${gain(1) / gain(0)}`);
  assert(gain(0) > 0, 'and nobody is stuck without a farrier');
  // a bad job never leaves it worse off
  h.feet = 0.95;
  Yard.train(h, 'farrier', 0, 1);
  assert(h.feet >= 0.95);
  // an old save, from before there were combs and shoes
  const old = JSON.parse(JSON.stringify(yard));
  for (const x of old.horses) (delete x.feet, delete x.tangle);
  assert(Yard.open(old).horses.every((x) => x.feet === 0.5 && x.tangle === 0.45), 'old saves open');
  // young ones are left alone
  const young = Yard.make(yard.day, { id: 'y', name: 'Tuppence', years: 1, coat: 'bay', seed: 4, sex: 'mare' });
  assert(Yard.WORK.farrier.who(young, yard) && Yard.WORK.mane.who(young, yard));
}
say('ok');
