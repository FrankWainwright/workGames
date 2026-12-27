// Hock and Hoof: teaching a horse a trick. It tries things, and she says yes to the right one at the right moment.
// No page code, so it also runs in Node. Needs ring.js, and a HorseMoves for the horse, which must be stepped after this.
//
//   const s = HockAndHoof.tricking(horse, { trick: 'bow', known, others: { spin: 1 }, trust, seed });
//   s.step(dt);  s.yes();     // yes: "that's it", and a piece of carrot
//   s.offer                   // what it is trying: { what, right, part: 'into', 'top' or 'back', deep } or null
//   s.depth, s.mark           // how far into the trick it is now, and how far it usually goes: 0 to 1
//   s.gesture                 // things that are only a mood, for the picture: { kind: 'nod', 'shake' or 'look', u }
//   s.treats, s.known, s.stage, s.over, s.quality()
//   s.news                    // offer, yes { right, when, better, far }, enough, finale, learnt
//
// How it works. A horse does more of what it was rewarded for, exactly that. Each time it tries the trick it goes some
// way into it, a little further or less far than it usually would. Reward a try that went further than usual, at its
// deepest point, and what is usual moves up. Reward a small one and it learns that a small one will do. Reward a nod and for a
// while it nods. There are eight pieces of carrot, so waiting for a good one is worth it.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  const LIST = [
    { id: 'bow', name: 'Bow', what: 'One leg out, down on the other knee', after: '' },
    { id: 'spin', name: 'Spin', what: 'Once round on the spot, to the left', after: 'bow' },
    { id: 'rear', name: 'Rear', what: 'Up on its hind legs, when you ask and only then', after: 'spin' },
  ];
  const TREATS = 8;
  const TIME = 110; // seconds until it has had enough
  const GAIN = 0.075; // what one perfect yes teaches
  const ROUND = Math.PI * 2;
  // what else a horse tries when it does not know what you want
  const OTHER = { bow: ['paw', 'nod', 'shake', 'look'], spin: ['back', 'paw', 'shake', 'look'], rear: ['paw', 'nod', 'shake', 'look'] };
  const LONG = { nod: 1.5, shake: 1.2, look: 1.7 }; // seconds

  /** How far a horse goes into a trick that it knows this well. */
  const usual = (known) => 0.24 + 0.72 * clamp(known);
  const has = (tricks, id) => !!tricks && (tricks[id] || 0) >= 1;
  /** Why this trick cannot be taught yet, or nothing. */
  const waits = (tricks, id) => {
    const t = LIST.find((q) => q.id === id);
    return t.after && !has(tricks, t.after) ? `After the ${LIST.find((q) => q.id === t.after).name.toLowerCase()}` : '';
  };

  H.tricking = function (horse, { trick = 'bow', known = 0, others = {}, trust = 0.5, seed = 1, show = false } = {}) {
    const rnd = H.dice(seed * 11 + 5);
    const round = () => (rnd() + rnd() + rnd()) / 1.5 - 1; // -1 to 1, mostly near 0
    const me = { trick, known, was: known, treats: TREATS, offer: null, depth: 0, get mark() { return usual(me.known); }, gesture: null, stage: 'wait', news: [], time: 0, over: false, right: 0, wrong: 0, late: 0, good: 0, tries: 0 };
    const knows = LIST.filter((q) => q.id !== trick && has(others, q.id)).map((q) => q.id);
    let pause = 1.1;
    let misses = 0; // offers since the last right one
    let muddle = 0; // it thinks something else is wanted
    let habit = '';
    let used = false; // this try has had its yes already
    let last = false; // all the carrot is gone
    const tell = (kind, more) => me.news.push({ kind, ...more });

    /** Start something: the trick itself or something else. */
    function begin(what, deep, hold) {
      const right = what === trick;
      me.offer = { what, right, deep, hold, t: 0, part: 'into', ratio: 0 };
      used = false;
      if (what === 'bow' || what === 'rear' || what === 'paw') {
        if (!horse.trick(what, { deep, hold })) return (me.offer = null);
      } else if (what === 'spin' || what === 'back') Object.assign(me.offer, { from: horse.at.heading, way: what === 'spin' ? 1 : -1 });
      else me.gesture = { kind: what, u: 0, side: rnd() < 0.5 ? -1 : 1 };
      if (right) me.tries++;
      tell('offer', { what, right });
      return me.offer;
    }
    me.begin = begin;
    function next() {
      const chance = 0.4 + 0.36 * me.known + 0.1 * trust - 0.24 * muddle;
      muddle *= 0.6;
      if (rnd() < chance || misses > 1) {
        misses = 0;
        const deep = usual(me.known) + round() * 0.17 + (rnd() < 0.25 ? 0.07 : 0);
        return begin(trick, clamp(deep, 0.14, 1), 0.5 + 0.45 * me.known);
      }
      misses++;
      const list = [...OTHER[trick], ...knows, ...(habit && muddle > 0.2 ? [habit, habit, habit, habit, habit, habit] : [])];
      const what = list[Math.floor(rnd() * list.length)];
      return begin(what, what === 'back' ? 0.2 + 0.3 * rnd() : what === 'paw' ? 1 : 0.4 + 0.4 * rnd(), what === 'paw' ? 1.1 : 0.4);
    }

    me.step = (dt) => {
      me.time += dt;
      const { ask } = horse;
      Object.assign(ask, { speed: 0, turn: 0, graze: false, rest: false, look: 0, gait: null });
      const o = me.offer;
      me.depth = 0;
      if (o) {
        o.t += dt;
        if (o.from !== undefined) {
          // round on the spot
          const far = Math.abs(horse.at.heading - o.from) / ROUND;
          if (o.part === 'into') {
            ask.turn = o.way * clamp((o.deep - far) * ROUND * 2.2, 0.45, 1.9);
            o.ratio = clamp(far / o.deep);
            if (far > o.deep - 0.012) Object.assign(o, { part: 'top', t: 0, ratio: 1 });
          } else if (o.part === 'top' && o.t > o.hold) Object.assign(o, { part: 'back', t: 0 });
          else if (o.part === 'back') {
            o.ratio = clamp(1 - o.t / 1.1);
            if (o.t > 0.75) me.offer = null;
          }
          if (o.right) me.depth = Math.min(1, o.part === 'into' ? far : o.deep * (o.part === 'top' ? 1 : o.ratio));
        } else if (me.gesture) {
          me.gesture.u = o.t / LONG[o.what];
          if (o.what === 'look') ask.look = me.gesture.side * 52 * Math.sin(Math.PI * clamp(me.gesture.u));
          if (me.gesture.u >= 1) me.offer = me.gesture = null;
        } else if (horse.showing) {
          const { e, part } = horse.showing;
          o.part = part === 'hold' ? 'top' : part === 'back' ? 'back' : 'into';
          o.ratio = e / o.deep;
          if (o.right) me.depth = e;
        } else me.offer = null;
        if (!me.offer) {
          pause = 0.55 + rnd() * 0.7;
          if (me.stage === 'finale') {
            me.stage = 'done';
            pause = 0.8;
          }
        }
        return;
      }
      if (me.over || (pause -= dt) > 0) return;
      if (me.stage === 'done') me.over = true;
      else if (last || me.time > TIME) {
        if (!last) tell('enough');
        last = true;
        me.stage = 'finale'; // once more, to end on something it can do
        tell('finale');
        begin(trick, usual(me.known) > 0.95 ? 1 : usual(me.known), 1.5);
      } else if (!show) next();
    };
    /** "Yes!" and a carrot, for whatever it is doing at this moment. False if it is doing nothing, or has had its yes. */
    me.yes = () => {
      if (!me.treats || last || used || !me.offer) return false;
      const o = me.offer;
      me.treats--;
      used = true;
      const at = { x: horse.at.x, z: horse.at.z };
      if (o.right) {
        // on the way down it is early, on the way up it is late
        const when = o.part === 'top' ? 1 : o.part === 'into' ? clamp((o.ratio - 0.62) / 0.3) : clamp((o.ratio - 0.4) / 0.42);
        const better = clamp(0.5 + (o.deep - usual(me.known)) / 0.24);
        const worth = when * (0.15 + 0.85 * better);
        me.good += worth;
        me.right++;
        if (when < 0.35) me.late++;
        me.known = clamp(me.known + GAIN * worth);
        if (me.known > 0.965) me.known = 1;
        muddle = 0;
        tell('yes', { right: true, when, early: o.part === 'into', better, far: o.deep, at });
        if (me.known >= 1 && me.was < 1) {
          tell('learnt');
          last = true;
        }
      } else {
        me.wrong++;
        muddle = 1;
        habit = o.what;
        misses = 0; // it is sure of itself, and wrong
        me.known = Math.max(0, me.known - 0.012);
        tell('yes', { right: false, what: o.what, at });
      }
      if (!me.treats) last = true;
      return true;
    };
    /** How well it went: how much of what eight pieces of carrot can teach it has learnt. */
    me.quality = () => (me.known >= 1 ? Math.max(0.8, clamp(me.good / (TREATS * 0.8))) : clamp(me.good / (TREATS * 0.8)));
    return me;
  };

  H.Tricks = { LIST, TREATS, TIME, usual, has, waits };
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
