// Adopting horses in Hock and Hoof, in Node: who is on the list and for how long, what each one's past has done to it,
// where it goes when it comes home, and what stops it.
const assert = require('assert');
const { play, H, Yard } = require('./hock-yard.cjs');
const { Adopt, Family } = H;
const Coats = require('../../games/_shared/horse/coats.js');
const say = (...a) => console.log('[hock-adoption]', ...a);
const plain = (x) => JSON.parse(JSON.stringify(x));
const between = (v, [a, b]) => v >= a - 0.006 && v <= b + 0.006;

// ---------------------------------------------------------------- the list
{
  const yard = Yard.fresh(11);
  const list = Adopt.listed(yard);
  assert.strictEqual(list.length, Adopt.PLACES);
  assert.deepStrictEqual(plain(Adopt.listed(yard)), plain(list), 'looking again changes nothing');
  assert(JSON.stringify(plain(Adopt.listed(Yard.fresh(12))).map((x) => x.genes)) !== JSON.stringify(plain(list).map((x) => x.genes)), 'another yard has other horses');
  const pasts = {};
  const coats = new Set();
  let news = 0;
  let days = 0;
  let most = 0;
  let alike = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const y = Yard.fresh(seed);
    let before = null;
    const stayed = {};
    for (let d = 0; d < 48; d++, y.day++) {
      const now = Adopt.listed(y);
      assert.strictEqual(new Set(now.map((x) => x.name)).size, now.length, `no two of a name: ${now.map((x) => x.name)}`);
      assert.strictEqual(new Set(now.map((x) => x.id)).size, now.length);
      assert(!now.some((x) => y.horses.some((h) => h.name === x.name)), 'nor one from home');
      assert(now.filter((x) => Yard.stageOf(x, y.day) === 'working').length >= 5, 'there is always somebody to ride');
      for (const x of now) {
        const { offer, ...h } = x;
        assert(offer.left >= 1 && offer.left <= Adopt.STAY, `${offer.left}`);
        assert(offer.line && offer.tag && h.name.length <= 12);
        stayed[h.id] = (stayed[h.id] || 0) + 1;
        const s = Adopt.STORIES[offer.past];
        pasts[offer.past] = (pasts[offer.past] || 0) + 1;
        for (const k of ['schooling', 'trust', 'fitness', 'mud', 'shine', 'tangle', 'feet']) {
          assert(h[k] >= 0 && h[k] <= 1, `${k} ${h[k]}`);
          if (s[k]) assert(between(h[k], s[k]), `${offer.past}: ${k} ${h[k]}`);
        }
        for (const k of Family.TALENTS) assert(h.talent[k] > 0.05 && h.talent[k] < 0.95, `${k} ${h.talent[k]}`);
        const came = y.day + offer.left - Adopt.STAY;
        assert(between((came - h.born) / Yard.YEAR, s.ages), `as old as its story: ${offer.past} ${(came - h.born) / Yard.YEAR}`);
        coats.add(Coats.page(h.genes));
      }
      const same = Math.max(...Object.values(now.reduce((o, x) => ({ ...o, [Coats.page(x.genes)]: (o[Coats.page(x.genes)] || 0) + 1 }), {})));
      most = Math.max(most, same);
      alike += same;
      const ids = now.map((x) => x.id);
      if (before) {
        const fresh = ids.filter((id) => !before.includes(id));
        assert.deepStrictEqual(now.filter((x) => x.offer.fresh).map((x) => x.id), fresh, 'the new ones are marked');
        assert(fresh.length >= 1 && fresh.length <= 2, `somebody new every day: ${fresh}`);
        news += fresh.length;
        days++;
      }
      before = ids;
    }
    assert(Object.values(stayed).every((n) => n <= Adopt.STAY));
  }
  assert.deepStrictEqual(Object.keys(pasts).sort(), Object.keys(Adopt.STORIES).sort(), 'every past turns up');
  assert(coats.size > 10, `in many colours: ${coats.size}`);
  assert(most <= 4 && alike / (days + 8) < 2.6, `not all of one colour: ${most} at worst, ${alike / (days + 8)} on most days`);
  say(`${(news / days).toFixed(1)} new horses a day in ${coats.size} colours: ${JSON.stringify(pasts)}`);
}

// ---------------------------------------------------------------- coming home
{
  const yard = Yard.fresh(21);
  const pick = (f) => Adopt.listed(yard).find(f);
  const working = (x) => Yard.stageOf(x, yard.day) === 'working';
  assert.strictEqual(Family.free(yard), 0, 'a new yard has no stall free');
  const one = pick(working);
  assert(Adopt.home(yard, one) === 'field' && !Adopt.whyNot(yard, one), 'but there is always the field');
  const mine = Adopt.adopt(yard, one, '  Lady   Grey ');
  assert(mine.name === 'Lady Grey' && yard.horses.includes(mine) && !mine.offer && mine.adopted.day === yard.day);
  assert.strictEqual(Yard.stageOf(mine, yard.day), 'out');
  assert(!Adopt.listed(yard).some((x) => x.id === one.id), 'it is off the list');
  assert(/one horse a day/.test(Adopt.whyNot(yard, pick(working))) && Adopt.adopt(yard, pick(working)) === null, 'one a day');
  Yard.endDay(yard);
  // with a stall free it can be ridden the same day
  yard.horses[0].out = true;
  const two = pick(working);
  assert.strictEqual(Adopt.home(yard, two), 'stall');
  const second = Adopt.adopt(yard, two, '');
  assert(second.name === two.name, 'no name is its own name');
  assert(!Yard.cannot(yard, second, 'flat') && Family.free(yard) === 0);
  for (const id of Object.keys(Yard.WORK)) if (!Yard.WORK[id].young && !Yard.cannot(yard, second, id)) Yard.train(plain(second), id, 0.7, yard.day);
  Yard.endDay(yard);
  const old = pick((x) => x.retired);
  const foalish = pick((x) => Yard.stageOf(x, yard.day) === 'youngster');
  if (foalish) assert.strictEqual(Adopt.home(yard, foalish), 'field');
  assert(old && Adopt.adopt(yard, old) && Yard.stageOf(yard.horses[yard.horses.length - 1], yard.day) === 'retired', 'an old one gets its field');
  // it is saved like any other
  const again = Yard.open(plain(yard));
  assert.deepStrictEqual(plain(Adopt.listed(again)), plain(Adopt.listed(yard)));
  assert.deepStrictEqual(Adopt.count(again), { all: 3, here: 3, settled: 0 });
  // trust is what makes it a home, and that is news once
  const x = again.horses.find((h) => h.name === 'Lady Grey');
  x.trust = 0.75;
  const told = [...Yard.endDay(again), ...Yard.endDay(again), ...Yard.endDay(again)].filter((n) => n.kind === 'settled' && n.horse === x.id);
  assert.strictEqual(told.length, 1, 'told once');
  assert(Adopt.count(again).settled >= 1);
  // a full field
  while (Family.inField(again).length < Family.FIELD) again.horses.push(Yard.make(again.day, { id: `f${again.horses.length}`, name: `F${again.horses.length}`, years: 2, coat: 'bay', seed: 1, sex: 'f', talent: { jump: 0.5, pace: 0.5, bold: 0.5 }, trust: 0.5, schooling: 0, fitness: 0.4 }));
  const last = Adopt.listed(again).find((h) => Yard.stageOf(h, again.day) === 'working');
  assert(!Family.free(again) && /no room/.test(Adopt.whyNot(again, last)) && Adopt.adopt(again, last) === null, 'until the field is full');
  // a save from before there was a paddock
  const before = plain(Yard.fresh(5));
  delete before.adopted;
  assert.strictEqual(Adopt.listed(Yard.open(before)).length, Adopt.PLACES);
}

// ---------------------------------------------------------------- what it does to the game
{
  const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
  const wins = (adopting) => {
    const logs = Array.from({ length: 30 }, (_, i) => play({ seed: i + 1, days: 60, skill: 0.5, adopting }));
    return { rosettes: mean(logs.map((g) => Yard.rosettes(g.yard))), adopted: mean(logs.map((g) => g.adopted)), last: mean(logs.map((g) => g.opened[4] || 60)) };
  };
  const [without, using] = [wins(false), wins(true)];
  assert(using.adopted > 2, `it does adopt: ${using.adopted}`);
  assert(using.rosettes > without.rosettes * 0.85 && using.rosettes < without.rosettes * 1.35, `it neither ruins a yard nor wins it: ${JSON.stringify([without, using])}`);
  say(`a fair rider in 60 days: ${without.rosettes.toFixed(0)} rosettes without adopting, ${using.rosettes.toFixed(0)} with ${using.adopted.toFixed(1)} adopted`);
}
say('ok');
