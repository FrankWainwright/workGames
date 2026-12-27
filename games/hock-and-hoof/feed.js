// Hock and Hoof: the feed room. No page code, so it also runs in Node. Needs ring.js first (for dice).
//
//   const s = HockAndHoof.feeding({ horses: [{ id, name, seed, age, fitness, tried }], seed: 3 });
//   s.card                    // the horse whose turn it is: { name, why, need: { kg, go, build }, tried }
//   s.add('oats'), s.back()   // a scoop into the bucket, and the last one out again
//   s.sum()                   // what is in the bucket: { kg, go, build }
//   s.serve()                 // it gets what is in the bucket, and the next horse's card comes up
//   s.hint()                  // the scoop to add next, { back: true } to take one out, or null when it is right
//   s.quality(), s.done
//
// The puzzle: six feeds, and each scoop has a weight, some go and some build. A card asks for all three exactly. There is
// always an answer without the feeds that the horse will not touch, and with the one it loves in it. Which those are is
// not on the card until the horse has had its nose in them once: watch its ears. They are the same all its life.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  const FEEDS = [
    { id: 'chaff', name: 'Chaff', kg: 2, go: 0, build: 0 },
    { id: 'oats', name: 'Oats', kg: 2, go: 3, build: 0 },
    { id: 'beet', name: 'Beet', kg: 3, go: 1, build: 1 },
    { id: 'peas', name: 'Peas', kg: 2, go: 1, build: 2 },
    { id: 'linseed', name: 'Linseed', kg: 1, go: 0, build: 2 },
    { id: 'carrots', name: 'Carrots', kg: 1, go: 1, build: 0 },
  ];
  const FEED = Object.fromEntries(FEEDS.map((f) => [f.id, f]));
  const KEYS = ['kg', 'go', 'build'];
  // how much of each kind of feed turns up in a horse's ration, and what the card says about it
  const KINDS = {
    young: { why: 'Still growing: plenty to build with', mix: { peas: 3, linseed: 3, beet: 2, chaff: 1, carrots: 1, oats: 0.3 }, scoops: [3, 5] },
    old: { why: 'Old teeth: soft food, and enough of it', mix: { beet: 4, linseed: 2, chaff: 1.5, carrots: 1.5, peas: 1, oats: 0.4 }, scoops: [3, 5] },
    hard: { why: 'Fit and working hard: it needs the go', mix: { oats: 4, beet: 2, peas: 2, chaff: 1, linseed: 1, carrots: 1 }, scoops: [5, 7] },
    easy: { why: 'Not doing much: fill it up, do not wind it up', mix: { chaff: 4, beet: 2, linseed: 1.5, carrots: 1.5, peas: 0.7, oats: 0.2 }, scoops: [4, 5] },
    steady: { why: 'Steady work: a bit of everything', mix: { oats: 2, chaff: 2, beet: 2, peas: 1.5, linseed: 1, carrots: 1.5 }, scoops: [4, 6] },
  };
  const kindOf = (h) => (h.age < 4 ? 'young' : h.age >= 17 ? 'old' : h.fitness > 0.68 ? 'hard' : h.fitness < 0.42 ? 'easy' : 'steady');

  /** What a horse thinks of each feed, all its life: { loves: id, hates: [ids] }. */
  function tastesOf(h) {
    const rnd = H.dice((h.seed || 1) * 53 + 7);
    const order = FEEDS.map((f) => [f.id === 'carrots' ? rnd() * 0.6 : rnd(), f.id]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const fussy = rnd();
    return { loves: order[0], hates: order.slice(order.length - (fussy < 0.3 ? 0 : fussy < 0.75 ? 1 : 2)) };
  }

  const sumOf = (list) => {
    const s = { kg: 0, go: 0, build: 0 };
    for (const id of list) for (const k of KEYS) s[k] += FEED[id][k];
    return s;
  };
  /** The fewest scoops that make exactly this, without some feeds: a list, or null. */
  function solve(need, without = [], most = 9) {
    const ids = FEEDS.filter((f) => !without.includes(f.id)).sort((a, b) => b.kg + b.go + b.build - (a.kg + a.go + a.build));
    let best = null;
    const go = (i, kg, g, b, path) => {
      if (kg < 0 || g < 0 || b < 0 || path.length > most || (best && path.length >= best.length)) return;
      if (!kg && !g && !b) {
        best = [...path];
        return;
      }
      if (i >= ids.length) return;
      const f = ids[i];
      for (let n = Math.min(6, Math.floor(kg / f.kg)); n >= 0; n--) go(i + 1, kg - n * f.kg, g - n * f.go, b - n * f.build, [...path, ...Array(n).fill(f.id)]);
    };
    go(0, need.kg, need.go, need.build, []);
    return best;
  }
  /** A horse's ration for today. */
  function cardOf(h, seed) {
    const rnd = H.dice(seed * 41 + (h.seed || 1) * 17 + 3);
    const { loves, hates } = tastesOf(h);
    const kind = kindOf(h);
    const { why, mix, scoops } = KINDS[kind];
    const many = scoops[0] + Math.floor(rnd() * (scoops[1] - scoops[0] + 1));
    const can = FEEDS.filter((f) => !hates.includes(f.id));
    for (let tries = 0; ; tries++) {
      const list = [loves];
      while (list.length < many) {
        const all = can.reduce((a, f) => a + mix[f.id], 0);
        let at = rnd() * all;
        list.push((can.find((f) => (at -= mix[f.id]) < 0) || can[0]).id);
      }
      const need = sumOf(list);
      // three different things at least, and all three numbers have a say
      if ((new Set(list).size >= 3 && need.go > 0 && need.build > 0 && solve(need, hates).length >= 3) || tries > 40) return { id: h.id, name: h.name, horse: h, kind, why, need, loves, hates, tried: new Set(h.tried || []), answer: list };
    }
  }

  function feeding({ horses, seed = 1 }) {
    const cards = horses.map((h, i) => cardOf(h, seed + i * 7));
    const me = { cards, at: 0, bucket: [], served: [], news: [], done: false };
    Object.defineProperty(me, 'card', { get: () => cards[Math.min(me.at, cards.length - 1)] });
    me.sum = () => sumOf(me.bucket);
    /** What it is out by: { kg, go, build }, more than asked for is above 0. */
    me.off = () => {
      const s = me.sum();
      return Object.fromEntries(KEYS.map((k) => [k, s[k] - me.card.need[k]]));
    };
    me.right = () => KEYS.every((k) => me.off()[k] === 0) && !me.bucket.some((id) => me.card.hates.includes(id));
    /** 'loves', 'hates' or 'eats', once it has been under its nose; else ''. */
    me.taste = (id) => (!me.card.tried.has(id) ? '' : me.card.loves === id ? 'loves' : me.card.hates.includes(id) ? 'hates' : 'eats');
    me.add = (id) => {
      if (me.done || !FEED[id] || me.bucket.length >= 10) return false;
      me.bucket.push(id);
      const first = !me.card.tried.has(id);
      me.card.tried.add(id);
      me.news.push({ kind: 'scoop', id, taste: me.taste(id), first });
      return true;
    };
    me.back = () => {
      if (me.done || !me.bucket.length) return null;
      return me.bucket.pop();
    };
    /** How good a bucket is for the horse whose turn it is, 0 to 1. */
    me.worth = () => {
      const o = me.off();
      const { need } = me.card;
      const miss = KEYS.reduce((a, k) => a + Math.min(1, Math.abs(o[k]) / Math.max(3, need[k])), 0);
      const hated = me.bucket.filter((id) => me.card.hates.includes(id)).length;
      return clamp(1 - 0.42 * miss - (hated ? 0.12 + 0.06 * hated : 0) - (me.bucket.includes(me.card.loves) ? 0 : 0.06));
    };
    me.serve = () => {
      if (me.done || !me.bucket.length) return null;
      const { card } = me;
      const out = { id: card.id, name: card.name, quality: me.worth(), right: me.right(), hated: me.bucket.filter((id) => card.hates.includes(id)), loved: me.bucket.includes(card.loves), tried: [...card.tried], bucket: me.bucket };
      me.served.push(out);
      me.bucket = [];
      me.at++;
      me.done = me.at >= cards.length;
      return out;
    };
    /** What to do next, for somebody who is stuck. */
    me.hint = () => {
      if (me.right()) return null;
      const { card } = me;
      const hates = card.hates.filter((id) => card.tried.has(id)); // only what the player could know
      if (me.bucket.some((id) => hates.includes(id))) return { back: true };
      const o = me.off();
      const rest = solve({ kg: -o.kg, go: -o.go, build: -o.build }, card.hates);
      return rest && rest.length ? { add: rest[0] } : me.bucket.length ? { back: true } : null;
    };
    me.quality = () => (me.served.length ? me.served.reduce((a, s) => a + s.quality, 0) / cards.length : 0);
    return me;
  }

  Object.assign(H, { feeding, FEEDING: { FEEDS, FEED, KEYS, KINDS, tastesOf, cardOf, solve, sumOf } });
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
