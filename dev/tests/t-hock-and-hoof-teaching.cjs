// Leading a youngster and teaching tricks in Hock and Hoof, in Node: better hands do better, a poor pair of hands still gets
// somewhere, everything in the ring can be reached and met, and the yard keeps what was learnt. Takes about 20 seconds.
const assert = require('assert');
const { teach, TRAINERS, H, stand, DT } = require('./hock-trainer.cjs');
const { lead, LEADERS } = require('./hock-leader.cjs');
const { Yard } = require('./hock-yard.cjs');
const say = (...a) => console.log('[hock-teaching]', ...a);
const mean = (list, f) => list.reduce((a, x) => a + f(x), 0) / list.length;
const { Tricks, Leading } = H;
const ROUGH = { ...LEADERS.poor };

// ---------------------------------------------------------------- where the things stand
for (let seed = 1; seed <= 60; seed++) for (const led of [0, 0.4, 1]) {
  const list = Leading.layOut(Leading.thingsFor(led), seed);
  const { x: X, z: Z } = Leading.FIELD;
  assert.strictEqual(new Set(list.map((t) => t.id)).size, Leading.thingsFor(led), 'no two alike');
  for (const t of list) {
    assert(Math.abs(t.x) < X && Math.abs(t.z) < Z, `${t.name} of ${seed} is in the ring`);
    for (const o of list) assert(o === t || Math.hypot(o.x - t.x, o.z - t.z) > 5.5, `${t.name} and ${o.name} of ${seed} have room between them`);
    assert(Math.hypot(t.x - Leading.START.x, t.z - Leading.START.z) > 5, 'and nothing is waiting at the gate');
  }
}
assert(Leading.thingsFor(0) === 3 && Leading.thingsFor(1) === 6);

// ---------------------------------------------------------------- hands
{
  const N = 6;
  for (const [who, foal] of [['timid', { trust: 0.2, bold: 0.25, led: 0, age: 1 }], ['usual', { trust: 0.45, bold: 0.5, led: 0.3, age: 1.5 }], ['steady', { trust: 0.75, bold: 0.75, led: 1, age: 2.5 }]]) {
    const by = {};
    for (const [name, how] of Object.entries(LEADERS)) {
      const all = Array.from({ length: N }, (_, i) => lead({ ...foal, ...how, seed: i * 7 + 3 }));
      const total = all[0].things.length;
      by[name] = { q: mean(all, (s) => s.quality()), met: mean(all, (s) => s.met) / total, secs: mean(all, (s) => s.time) };
      for (const s of all) assert(s.over && s.quality() > 0 && s.quality() <= 1 && s.time < Leading.TIME + 5, `${who}, ${name}: it ends`);
    }
    say(who, Object.entries(by).map(([n, b]) => `${n} ${b.q.toFixed(2)} (${(b.met * 100).toFixed(0)}% met, ${b.secs.toFixed(0)} s)`).join(', '));
    assert(by.good.q > 0.93 && by.good.met === 1, `${who}: good hands meet everything`);
    assert(by.good.q > by.fair.q + 0.04 && by.fair.q > by.poor.q + 0.08, `${who}: skill counts`);
    assert(by.poor.q > 0.3 && by.poor.met > 0.5, `${who}: and anybody gets somewhere`);
    assert(by.good.secs < 130, `${who}: in ${by.good.secs.toFixed(0)} s`);
  }
}
// marching straight at things and never stopping ends badly, but it ends, and the horse never leaves the ring
{
  let out = -99; // metres past the fence
  const s = lead({ ...ROUGH, stops: 9, seed: 5, each: (_, h) => (out = Math.max(out, Math.abs(h.at.x) - H.RING.long, Math.abs(h.at.z) - H.RING.wide)) });
  assert(s.spooks + s.plants > 1 && s.quality() < 0.8, `no patience: ${s.spooks} times off, ${s.plants} planted, ${s.quality()}`);
  assert(s.quality() > 0, 'and even so it learnt something');
  assert(out < 0, 'inside the fence');
}
// a horse left alone calms down, and she is never far from it
{
  let far = 0;
  const s = lead({ ...LEADERS.fair, seed: 9, each: (q, h) => (far = Math.max(far, Math.hypot(q.you.x - h.at.x, q.you.z - h.at.z))) });
  assert(s.met && far < 5, `she stays with it: ${far.toFixed(1)} m`);
}

// ---------------------------------------------------------------- tricks
{
  const N = 6;
  for (const { id } of Tricks.LIST) {
    const by = {};
    for (const [name, how] of Object.entries(TRAINERS)) {
      const first = [];
      let lessons = 0;
      for (let i = 1; i <= N; i++) {
        let known = 0;
        for (let k = 0; k < 12 && known < 1; k++) {
          const s = teach({ trick: id, known, seed: i * 31 + k, ...how });
          assert(s.over && s.time < Tricks.TIME + 20, 'a lesson ends');
          assert(s.known >= 0 && s.known <= 1 && s.quality() >= 0 && s.quality() <= 1);
          if (!k) first.push(s);
          known = s.known;
          lessons++;
        }
        assert.strictEqual(known, 1, `${name} hands teach it to ${id} in the end`);
      }
      by[name] = { q: mean(first, (s) => s.quality()), lessons: lessons / N, secs: mean(first, (s) => s.time) };
    }
    say(id, Object.entries(by).map(([n, b]) => `${n} ${b.q.toFixed(2)} (${b.lessons.toFixed(1)} lessons, ${b.secs.toFixed(0)} s)`).join(', '));
    assert(by.good.q > by.fair.q + 0.08 && by.fair.q > by.poor.q + 0.06, `${id}: skill counts`);
    assert(by.good.lessons <= by.poor.lessons && by.poor.lessons < 6 && by.good.lessons >= 2, `${id}: not in one go, and not for ever`);
  }
}
// what is rewarded comes back: yes to a nod, and as a rule it nods again
{
  const again = (reward) => {
    let [same, all] = [0, 0];
    for (let seed = 1; seed <= 60; seed++) {
      const horse = stand(seed);
      const s = H.tricking(horse, { trick: 'bow', seed });
      let last = null;
      while (s.time < 60) {
        s.step(DT);
        horse.step(DT);
        for (const x of s.news.splice(0)) {
          if (x.kind !== 'offer') continue;
          if (last && (last.yes || !reward)) (all++, (same += x.what === last.what ? 1 : 0));
          last = x.right ? null : { what: x.what };
        }
        if (reward && last && s.offer && !s.offer.right && s.offer.t > 0.3 && s.yes()) last.yes = true;
      }
    }
    return same / all;
  };
  const [none, all] = [again(false), again(true)];
  say(`tries the same thing again ${(none * 100).toFixed(0)}% of the time, and ${(all * 100).toFixed(0)}% after a carrot`);
  assert(none < 0.2 && all > 0.42, 'it does what it was rewarded for');
}
// yes counts at the deepest point, once, and never with an empty pocket
{
  const horse = stand(3);
  const s = H.tricking(horse, { trick: 'bow', seed: 3 });
  const until = (f) => {
    for (let i = 0; i < 9000 && !f(); i++) (s.step(DT), horse.step(DT));
  };
  assert(!s.yes(), 'nothing to say yes to');
  until(() => s.offer && s.offer.right && s.offer.part === 'into');
  assert(s.yes() && s.known < 0.02 && s.late === 1, 'too soon teaches next to nothing');
  assert(!s.yes(), 'one yes to a try');
  until(() => !s.offer);
  until(() => s.offer && s.offer.right && s.offer.part === 'top');
  const was = s.known;
  assert(s.yes() && s.known > was, 'at the right moment it does');
  assert.strictEqual(s.treats, Tricks.TREATS - 2);
}

// ---------------------------------------------------------------- the yard keeps it
{
  const yard = Yard.fresh(5);
  const [h] = yard.horses;
  const shown = Yard.turnout({ ...h, shine: 0.5, mud: 0.2 });
  assert(!Yard.WORK.tricks.who(h, yard) && Yard.WORK.lead.who(h, yard), 'a grown horse learns tricks, and is past being led');
  assert(Yard.isFree(yard, 'tricks') && Yard.isFree(yard, 'lead'), 'neither takes one of the three jobs');
  Yard.train(h, 'tricks', 0.8, 1, { trick: 'bow', known: 0.4 });
  assert(h.tricks.bow === 0.4 && !Yard.knows(h, 'bow') && Yard.turnout({ ...h, shine: 0.5, mud: 0.2 }) === shown);
  assert(Tricks.waits(h.tricks, 'spin') && !Tricks.waits(h.tricks, 'bow'), 'one after the other');
  Yard.train(h, 'tricks', 0.8, 1, { trick: 'bow', known: 1 });
  assert(Yard.knows(h, 'bow') && !Tricks.waits(h.tricks, 'spin') && Tricks.waits(h.tricks, 'rear'));
  assert.strictEqual(Yard.turnout({ ...h, shine: 0.5, mud: 0.2 }), shown + 2, 'a bow charms the judge');
  Yard.train(h, 'tricks', 1, 1, { trick: 'spin', known: 1 });
  Yard.train(h, 'tricks', 1, 1, { trick: 'rear', known: 1 });
  assert(Yard.WORK.tricks.who(h, yard), 'and then it knows them all');

  const young = Yard.make(yard.day, { id: 'y', name: 'Tuppence', years: 1, coat: 'bay', seed: 4, sex: 'f', schooling: 0, trust: 0.3, fitness: 0.3, talent: { jump: 0.5, pace: 0.5, bold: 0.4 } });
  yard.horses.push(young);
  assert(Yard.WORK.lead.open(yard) && !Yard.WORK.lead.who(young, yard) && Yard.WORK.tricks.who(young, yard), 'a yearling is led, and too young for tricks');
  const foal = Yard.make(yard.day, { id: 'f', name: 'Farthing', years: 0.3, coat: 'bay', seed: 5, sex: 'f', schooling: 0, trust: 0.3, fitness: 0.3, talent: { jump: 0.5, pace: 0.5, bold: 0.4 } });
  assert(Yard.WORK.lead.who(foal, yard), 'a foal is too young for either');
  const { bold } = young.talent;
  for (let i = 0; i < 12; i++) Yard.train(young, 'lead', 1, 1);
  assert(young.led === 1 && young.talent.bold > bold && young.talent.bold <= Math.max(bold, 0.85), `it gets bolder: ${bold.toFixed(2)} to ${young.talent.bold.toFixed(2)}`);
  assert(young.schooling > 0 && young.schooling <= 0.3, 'and starts under the saddle with something in hand');
  const was = JSON.stringify([young.led, young.talent.bold, young.trust, young.schooling]);
  Yard.train(young, 'lead', 0, 1);
  const now = [young.led, young.talent.bold, young.trust, young.schooling];
  assert(now.every((v, i) => v >= JSON.parse(was)[i]), 'a bad morning takes nothing away');
  const old = JSON.parse(JSON.stringify(yard));
  for (const x of old.horses) (delete x.led, delete x.tricks);
  assert(Yard.open(old).horses.every((x) => !Yard.knows(x, 'bow')), 'old saves open');
}
say('ok');
