// Mucking out and the feed room in Hock and Hoof, in Node: every bed can be cleared with a forkful to spare, every card has
// an answer that the horse will eat, taking care pays, and the yard keeps account of both. Takes a few seconds.
const assert = require('assert');
const path = require('path');
const { H, Yard } = require('./hock-yard.cjs');
for (const f of ['muck', 'feed']) require(path.resolve(__dirname, '..', '..', 'games', 'hock-and-hoof', `${f}.js`));
const say = (...a) => console.log('[hock-chores]', ...a);
const mean = (list, f) => list.reduce((a, x) => a + f(x), 0) / list.length;
const { NX, NY, CLEAN, DUNG, WET, EMPTY } = H.MUCK;
const dirty = (c) => c === DUNG || c === WET;

// ---------------------------------------------------------------- the fork
{
  const s = H.mucking({ seed: 4, hard: 0.6 });
  assert.deepStrictEqual([...H.mucking({ seed: 4, hard: 0.6 }).cells], [...s.cells], 'the same stall for the same seed');
  assert(!s.lift(NX - 2, 0, false) && !s.lift(0, NY - 1, false) && !s.lift(0, NY - 2, true), 'the fork does not go through a wall');
  const [bi, bj] = [s.corner ? NX - 3 : 0, 0];
  assert(!s.lift(bi, bj, false), 'or a bucket');
  const p = s.best.path[0];
  const before = [...s.cells];
  assert(s.lift(p.i, p.j, p.turned) && s.loads.length === 1 && p.squares.every((k) => s.cells[k] === EMPTY && s.straw[k] === 0));
  assert(!s.lift(p.i, p.j, p.turned), 'there is nothing left to lift there');
  assert(s.back() && !s.loads.length);
  assert.deepStrictEqual([...s.cells], before, 'and all of it can be put back');
  // full is full
  const all = [];
  for (let j = 0; j + 2 <= NY; j += 2) for (let i = 0; i + 3 <= NX; i += 3) all.push([i, j]);
  let n = 0;
  for (const [i, j] of all) n += s.lift(i, j, false) ? 1 : 0;
  assert.strictEqual(n, s.room, 'the barrow holds what it holds');
  assert(s.news.some((x) => x.kind === 'full'));
}
/** Muck out. how: 'best' knows the answer, 'greedy' takes the dirtiest forkful it can see each time, 'blind' never turns the fork. */
function muck(seed, hard, how, rake = 60) {
  const s = H.mucking({ seed, hard });
  if (how === 'best') for (const p of s.best.path) assert(s.lift(p.i, p.j, p.turned));
  else {
    const all = [];
    for (const turned of how === 'blind' ? [false] : [false, true]) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const squares = s.under(i, j, turned);
      if (squares) all.push({ i, j, turned, squares });
    }
    while (s.dirty() && s.loads.length < s.room) {
      const worth = (p) => p.squares.reduce((a, k) => a + (dirty(s.cells[k]) ? 1 : s.cells[k] === CLEAN ? -0.2 : 0), 0);
      const p = all.reduce((a, b) => (worth(b) > worth(a) ? b : a));
      s.lift(p.i, p.j, p.turned);
    }
  }
  s.next();
  const from = s.even();
  const held = () => s.straw.reduce((a, b) => a + b, 0);
  const straw = held();
  let strokes = 0;
  for (; strokes < rake && !s.finished(); strokes++) {
    const y = 0.6 + (strokes % 8) * 0.95;
    s.rake(strokes % 2 ? [NX - 0.4, y] : [0.4, y], strokes % 2 ? [0.4, y] : [NX - 0.4, y]);
  }
  assert(Math.abs(held() - straw) < 0.35 * straw, 'raking moves straw about, it does not make any');
  assert(s.even() >= from || !rake);
  return { s, strokes };
}
{
  for (const hard of [0, 0.35, 0.7, 1]) {
    const list = Array.from({ length: 60 }, (_, i) => i + 1);
    const best = list.map((n) => muck(n, hard, 'best'));
    assert(best.every(({ s }) => s.dirty() === 0 && s.loads.length === s.room - 1), 'there is always a way, with a forkful to spare');
    assert(best.every(({ s }) => s.finished() && s.quality() > 0.95), `and that is a good bed: ${Math.min(...best.map(({ s }) => s.quality()))}`);
    assert(best.every(({ strokes }) => strokes < 40), 'the straw is even before anyone is tired of it');
    const greedy = list.map((n) => muck(n, hard, 'greedy').s);
    const blind = list.map((n) => muck(n, hard, 'blind', 0).s);
    const clear = greedy.filter((s) => !s.dirty()).length;
    say(`muck, ${hard}: ${best[0].s.room - 1} forkfuls at best; taking the dirtiest first clears ${clear} of 60 (${mean(greedy, (s) => s.quality()).toFixed(2)}), never turning the fork and no raking ${mean(blind, (s) => s.quality()).toFixed(2)}`);
    assert(clear > 20 && clear < 57, 'it takes some thought, but not a lot');
    assert(mean(greedy, (s) => s.quality()) > 0.85 && mean(blind, (s) => s.quality()) < mean(greedy, (s) => s.quality()) - 0.1);
  }
  const none = H.mucking({ seed: 2, hard: 0.5 });
  none.next();
  none.next();
  assert(none.stage === 'done' && none.quality() >= 0 && none.quality() < 0.45, 'doing nothing is worth little');
}

// ---------------------------------------------------------------- the feed room
{
  const { FEEDS, tastesOf, cardOf, solve, sumOf } = H.FEEDING;
  const seen = { loves: new Set(), hates: new Set(), kinds: new Set() };
  let fussy = 0;
  let scoops = 0;
  let n = 0;
  for (let seed = 1; seed <= 80; seed++) for (const [age, fitness] of [[2, 0.5], [8, 0.8], [8, 0.3], [8, 0.5], [19, 0.5]]) {
    const horse = { id: 'x', name: 'X', seed, age, fitness };
    const c = cardOf(horse, seed * 3);
    assert.deepStrictEqual(tastesOf(horse), tastesOf({ seed }), 'a horse keeps its tastes');
    assert.deepStrictEqual(sumOf(c.answer), c.need);
    assert(c.answer.includes(c.loves) && !c.answer.some((id) => c.hates.includes(id)), 'there is an answer it likes');
    const a = solve(c.need, c.hates);
    assert(a && a.length <= c.answer.length && a.length <= 7, 'and it is found');
    assert(Object.values(c.need).every((v) => v > 0 && v <= 21), JSON.stringify(c.need));
    seen.loves.add(c.loves);
    c.hates.forEach((id) => seen.hates.add(id));
    seen.kinds.add(c.kind);
    fussy += c.hates.length;
    scoops += a.length;
    n++;
  }
  assert(seen.loves.size === FEEDS.length && seen.hates.size >= FEEDS.length - 1 && seen.kinds.size === 5, 'all sorts of horses');
  say(`feed: ${(scoops / n).toFixed(1)} scoops a bucket, ${(fussy / n).toFixed(1)} feeds a horse will not touch`);

  const horses = [{ id: 'a', name: 'A', seed: 3, age: 5, fitness: 0.5 }, { id: 'b', name: 'B', seed: 8, age: 2, fitness: 0.4, tried: [] }, { id: 'c', name: 'C', seed: 12, age: 18, fitness: 0.5 }];
  // the hints lead there, from wherever the player is
  for (let seed = 1; seed <= 30; seed++) {
    const s = H.feeding({ horses, seed });
    const rnd = H.dice(seed * 7);
    while (!s.done) {
      for (let k = 0; k < 2; k++) s.add(FEEDS[Math.floor(rnd() * 6)].id);
      let steps = 0;
      for (; !s.right(); steps++) {
        assert(steps < 30, 'the hints go round in circles');
        const next = s.hint();
        if (next.back) s.back();
        else s.add(next.add);
      }
      const out = s.serve();
      assert(out.right && out.quality > 0.9);
    }
    assert(s.quality() > 0.93 && s.served.length === 3);
  }
  // tastes come out one at a time, and are remembered
  const s = H.feeding({ horses, seed: 2 });
  const { hates, loves } = s.card;
  assert.strictEqual(s.taste(loves), '', 'the card does not say');
  s.add(loves);
  assert(s.taste(loves) === 'loves' && s.news.pop().first);
  s.back();
  assert(!s.bucket.length && s.taste(loves) === 'loves', 'taking it out does not forget it');
  if (hates.length) (s.add(hates[0]), assert.strictEqual(s.taste(hates[0]), 'hates'), assert(!s.right()));
  // near is worth something, nothing like it is not, and a hated feed costs
  const worth = (list) => ((s.bucket = [...list]), s.worth());
  const { answer } = s.card;
  const other = FEEDS.find((f) => !answer.includes(f.id) && !hates.includes(f.id)) || FEEDS[0];
  assert(worth(answer) === 1 && worth(answer.slice(1)) < 1 && worth(answer.slice(1)) > 0.5 && worth([...answer, other.id, other.id, other.id, other.id]) < 0.75 && worth([other.id]) < worth(answer.slice(1)));
  assert.strictEqual(H.feeding({ horses, seed: 2 }).serve(), null, 'nobody is given an empty bucket');
}

// ---------------------------------------------------------------- what the yard makes of it
{
  const yard = Yard.fresh(6);
  const [b, p] = yard.horses;
  const flat = (fed) => {
    const h = JSON.parse(JSON.stringify(b));
    if (fed) Yard.train(h, 'feed', 1, 1);
    const from = h.schooling;
    Yard.train(h, 'flat', 1, 1);
    return h.schooling - from;
  };
  assert(flat(true) > flat(false) * 1.07 && flat(true) < flat(false) * 1.2, 'a horse that has eaten well learns a little more');
  Yard.train(b, 'muck', 1, 1);
  Object.assign(b, { mud: 0.2, shine: 0.6, tangle: 0.2 });
  Object.assign(p, { mud: 0.2, shine: 0.6, tangle: 0.2 });
  yard.horses = Array.from({ length: 20 }, (_, i) => ({ ...JSON.parse(JSON.stringify(i % 2 ? b : p)), id: `h${i}` }));
  Yard.endDay(yard);
  const [clean, not] = [1, 0].map((k) => yard.horses.filter((_, i) => i % 2 === k));
  assert(mean(clean, (h) => h.mud) < mean(not, (h) => h.mud) - 0.08 && mean(clean, (h) => h.shine) > mean(not, (h) => h.shine), 'a clean bed keeps a horse clean');
  assert(yard.horses.every((h) => !h.bed && !h.fed), 'and both are for one day');
  const home = Yard.fresh(6);
  home.done.push({ horse: 'bracken', job: 'muck' }, { horse: 'bracken', job: 'feed' });
  assert.strictEqual(Yard.left(home), 3, 'neither uses up the day');
}
say('all good');
