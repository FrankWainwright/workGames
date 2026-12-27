// Plaiting and clipping in Hock and Hoof, in Node: even hands make even plaits, the ears are worth watching, a line that
// closes makes a pattern, clippers work against the hair, a pattern survives being saved, and what both do for a horse in
// the yard. Takes a few seconds. The page is tested in t-hock-and-hoof-salon.cjs.
const assert = require('assert');
const { H, Yard } = require('./hock-yard.cjs');
const { plait, HANDS } = require('./hock-plaiter.cjs');
const clipper = require('./hock-clipper.cjs');
const say = (...a) => console.log('[hock-turnout]', ...a);
const mean = (list, f) => list.reduce((a, x) => a + f(x), 0) / list.length;
const seeds = (n) => Array.from({ length: n }, (_, i) => i + 1);
const { NX, NY, CELL, X0 } = H.COAT;
const SHEET = NX * NY;

// ---------------------------------------------------------------- plaits
{
  const s = H.plaiting({ seed: 3 });
  const cross = (tight, side = s.side()) => {
    assert(s.pull(side), 'the strand comes');
    while (s.held && s.tight < tight) s.step(1 / 60);
    s.let();
  };
  assert.strictEqual(s.side(), 1, 'the right one goes first');
  assert.strictEqual(s.aim(), null, 'and as tight as you like');
  cross(0.5);
  assert.strictEqual(s.side(), -1);
  assert(Math.abs(s.aim() - 0.5) < 0.03);
  assert(!s.pull(1) && s.now.rows.length === 0, 'the wrong one undoes the last crossing');
  // hardly pulled at all: it falls out again
  s.pull(1);
  s.step(0.1);
  s.let();
  assert.strictEqual(s.now.rows.length, 0);
  // held for ever it is too tight, and the horse says so
  s.pull(1);
  const mood = s.mood;
  for (let i = 0; i < 200 && s.held; i++) s.step(1 / 60);
  assert(!s.held && s.tugs >= 1 && s.mood < mood);
  // uneven is worse than even, whichever way
  assert(s.worth({ rows: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5] }) === 1 && s.worth({ rows: [0.7, 0.72, 0.69, 0.7, 0.71, 0.7] }) === 1);
  assert(s.worth({ rows: [0.3, 0.7, 0.3, 0.7, 0.3, 0.7] }) < 0.4);
  const by = Object.fromEntries(Object.entries(HANDS).map(([k, how]) => [k, seeds(30).map((seed) => plait({ seed, ...how }))]));
  const q = (k) => mean(by[k], (x) => x.quality());
  assert(q('good') > q('fair') + 0.02 && q('fair') > q('poor') + 0.1 && q('good') > 0.93 && q('poor') > 0.4, JSON.stringify([q('poor'), q('fair'), q('good')]));
  assert(by.fair.every((x) => x.done && x.time < 110) && mean(by.good, (x) => x.time) > 35, 'it takes about a minute');
  const deaf = seeds(30).map((seed) => plait({ seed, ...HANDS.good, heed: false }));
  assert(mean(deaf, (x) => x.tugs) > 1 && mean(deaf, (x) => x.quality()) < q('good') - 0.03, 'its ears are worth watching');
  const half = H.plaiting({ seed: 1 });
  assert.strictEqual(half.quality(), 0, 'nothing done is worth nothing');
  say(`plaits: quality ${['poor', 'fair', 'good'].map((k) => `${k} ${q(k).toFixed(2)}`).join(', ')}`);
}

// ---------------------------------------------------------------- chalk
{
  const s = H.clipping({ seed: 2 });
  assert.strictEqual(s.next(), 'chalk', 'nothing to clip yet');
  const round = (x, y, r, upTo) => {
    let was = [x + r, y];
    for (let i = 1; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2 * upTo;
      const at = [x + r * Math.cos(a), y + r * Math.sin(a)];
      s.draw(0, was, at);
      was = at;
    }
    return s.lift(0);
  };
  assert(!round(-0.1, 1.2, 0.14, 0.6) && !s.size() && s.news.pop().kind === 'gap', 'a line with a gap is no pattern');
  assert(s.chalk.every((v) => !v), 'and is wiped off');
  assert(round(-0.1, 1.2, 0.14, 0.95) && s.news.pop().kind === 'shape', 'the last bit closes by itself');
  const all = Math.PI * 0.14 ** 2 / CELL ** 2;
  assert(Math.abs(s.area[0] - all) < all * 0.25, `${s.area[0]} squares, and a circle has ${Math.round(all)}`);
  assert(!s.area[1], 'on one side only');
  s.wipe(0);
  assert(!s.size());
  for (const id of Object.keys(H.CLIP.STAMPS)) {
    const t = H.clipping({ seed: 1 });
    assert(t.stamp(1, [-0.1, 1.2], id) && t.ready() && !t.area[0], `${id} is big enough to clip`);
    assert(t.want.every((v, k) => !v || t.can[k]), 'and keeps off its head and legs');
  }
}

// ---------------------------------------------------------------- clippers
{
  const stroke = (dir, speed = 0.4) => {
    const s = H.clipping({ seed: 5 });
    s.stamp(0, [-0.1, 1.2], 'heart');
    s.next();
    let clean = 0;
    for (let x = -0.2; x < 0; x += speed / 60) {
      const [a, b] = dir > 0 ? [x, x + speed / 60] : [-0.2 - x, -0.2 - x - speed / 60];
      clean = s.shave(0, [a, 1.2], [b, 1.2], 1 / 60);
      s.step(1 / 60);
    }
    return { clean, done: s.done() };
  };
  const [up, down, fast] = [stroke(1), stroke(-1), stroke(1, 2)];
  assert(up.clean > 0.98 && down.clean < 0.6 && fast.clean < 0.7, JSON.stringify([up, down, fast]));
  assert(up.done > down.done * 1.1 && up.done > fast.done * 1.1, 'against the hair and not too fast');
  const by = Object.fromEntries(Object.entries(clipper.HANDS).map(([k, how]) => [k, seeds(16).map((seed) => clipper.clip({ seed, id: ['star', 'heart', 'moon', 'bolt'][seed % 4], ...how }))]));
  const q = (k) => mean(by[k], (x) => x.quality());
  assert(q('good') > q('fair') && q('fair') > q('poor') && q('good') > 0.9, JSON.stringify([q('poor'), q('fair'), q('good')]));
  // far outside the lines is what it is
  const s = H.clipping({ seed: 9 });
  s.stamp(0, [-0.1, 1.2], 'star');
  s.next();
  for (let x = -0.6; x < 0.5; x += 0.01) for (const y of [1.0, 1.1, 1.2, 1.3]) s.shave(0, [x, y], [x + 0.01, y], 0.03);
  assert(s.spill() > 0.8 && s.quality() < 0.3, 'shaving all of it is not a star');
  say(`clips: quality ${['poor', 'fair', 'good'].map((k) => `${k} ${q(k).toFixed(2)}`).join(', ')}`);

  // kept as text, and the same again
  const [good] = by.good;
  const text = good.clip();
  assert(text.length < 2500, `${text.length} characters`);
  const back = H.CLIP.unpack(text);
  assert(back.every((v, k) => v === (good.cut[k] > 0.5 ? 1 : 0)));
  const data = H.wearClip(H.coatOf({ mud: 0.2, shine: 0.5, seed: 1 }), null);
  assert(data.every((v, i) => i % 4 !== 3 || v === 255), 'a coat is long to begin with');
  const was = data.slice();
  H.wearClip(data, { mask: text, short: 1 });
  const middle = Math.floor(1.2 / CELL) * NX + Math.floor((-0.1 - X0) / CELL);
  assert(data[middle * 4 + 3] < 20 && data[(middle + SHEET) * 4 + 3] === 255, 'short here, long on the other side');
  H.wearClip(data, null);
  assert.deepStrictEqual(data, was, 'and nothing else about the coat changes');
}

// ---------------------------------------------------------------- the yard
{
  const yard = Yard.fresh(5);
  const [h] = yard.horses;
  Object.assign(h, { mud: 0.2, shine: 0.6, tangle: 0.6 });
  assert(/knots/.test(Yard.cannot(yard, h, 'plait')), 'a tangle is not plaited');
  Yard.train(h, 'mane', 1, 1, { tangle: 0 });
  assert.strictEqual(Yard.cannot(yard, h, 'plait'), '');
  const before = Yard.turnout(h, 1);
  assert(Yard.train(h, 'plait', 0.95, 1).every((d) => d.what === 'trust'));
  assert(Yard.turnout(h, 1) >= before + 6 && Yard.coat(h, 1).plait === 0.95, 'the judge sees nine plaits');
  assert(Yard.cannot(yard, h, 'plait'));
  const text = clipper.clip({ seed: 1 }).clip();
  const plain = Yard.turnout(h, 1);
  Yard.train(h, 'clip', 0.9, 1, { clip: text });
  assert(Yard.turnout(h, 1) > plain && Yard.coat(h, 1).clip.short === 1 && Yard.coat(h, 1).clip.mask === text);
  assert(/grow back/.test(Yard.cannot(yard, h, 'clip')));
  // a clipped horse stays cleaner
  const twin = { ...JSON.parse(JSON.stringify(h)), clip: null };
  Yard.train(h, 'chase', 1, 1);
  Yard.train(twin, 'chase', 1, 1);
  assert(h.mud < twin.mud);
  // saved and opened again it is all still there
  const again = Yard.open(JSON.parse(JSON.stringify(yard)), 1).horses[0];
  assert(again.clip.mask === text && again.plait === h.plait);
  // plaits last a night or two, hair takes longer
  let nights = 0;
  while (h.plait && nights < 9) (Yard.endDay(yard), nights++);
  assert(nights >= 1 && nights <= 3, `${nights} nights`);
  let days = nights;
  let last = 2;
  while (h.clip && days < 40) {
    const s = Yard.shortOf(h, yard.day);
    assert(s <= last, 'it only grows');
    last = s;
    Yard.endDay(yard);
    days++;
  }
  assert(days > 8 && days < 16, `${days} days`);
  assert.strictEqual(Yard.coat(h, yard.day).clip, null);
  // the comb takes plaits out
  Yard.train(h, 'plait', 1, yard.day);
  Yard.train(h, 'mane', 1, yard.day, { tangle: 0 });
  assert.strictEqual(h.plait, 0);
}
say('all good');
