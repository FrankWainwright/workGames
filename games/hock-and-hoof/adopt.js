// Hock and Hoof: the Halfway Paddock, where horses wait for a home. Who is there today, what each has behind it, and
// bringing one back. No page code, so it also runs in Node. Needs yard.js and family.js first.
//
//   const A = HockAndHoof.Adopt;
//   A.listed(yard)          // eight horses, each with .story, .line, .left (days until it goes elsewhere) and .fresh
//   A.whyNot(yard, horse)   // '' if it can come home today, or the reason in words
//   A.home(yard, horse)     // where it would live: 'stall' or 'field'
//   A.adopt(yard, horse, name)
//
// The list is made from the yard's own number and the day, so nothing of it is saved but who was taken. Each horse stays
// six days, and they came on different days, so there is somebody new every morning. It costs nothing: what it takes is
// room. No horse here has been hurt. Some have been forgotten about, which a brush, a comb and a farrier can put right.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const { Yard, Family } = H;
  const Coats = () => root.HorseCoats || require('../_shared/horse/coats.js');
  const PLACES = 8;
  const STAY = 6; // days
  const SETTLED = 0.7; // trust: from here on it is at home
  const NAMES = ['Biscuit', 'Domino', 'Pickle', 'Marigold', 'Captain', 'Toffee', 'Bandit', 'Conker', 'Duchess', 'Smudge', 'Comet', 'Treacle', 'Button', 'Sparrow', 'Jigsaw', 'Nutmeg', 'Monty', 'Echo', 'Parsnip', 'Skipper', 'Velvet', 'Magpie', 'Crumpet', 'Whisper', 'Tinker', 'Major', 'Poppy', 'Rafferty', 'Dolly', 'Zephyr', 'Bertie', 'Ginger', 'Moth', 'Samphire', 'Rumour', 'Patch', 'Cricket', 'Goose', 'Hector', 'Inkwell', 'Lady Jane', 'Moss', 'Noodle', 'Orchid', 'Pepper', 'Quince', 'Rascal', 'Shandy', 'Tumbler', 'Ursula', 'Walnut', 'Yeti', 'Bonnet', 'Fable', 'Gulliver', 'Figgy'];

  // Where they come from. ages: how old, in years. Then what it did to them: [from, to] for whatever is not as usual.
  const STORIES = {
    track: {
      ages: [4, 7], tag: 'Quick, and knows little else', schooling: [0.05, 0.16], fitness: [0.6, 0.8], trust: [0.2, 0.35], pace: [0.62, 0.85], bold: [0.35, 0.65],
      lines: ['Was quick on the racecourse, but never quite quick enough.', 'Won one race, by a nose, on a wet Tuesday. Nobody has asked for a circle since.', 'Bred to run and retired at four. Goes like the wind, and steers like it too.'],
    },
    school: {
      ages: [9, 13], tag: 'Knows the job', schooling: [0.42, 0.6], fitness: [0.35, 0.5], trust: [0.45, 0.6], jump: [0.25, 0.5], pace: [0.2, 0.45], bold: [0.45, 0.7],
      lines: ['Carried beginners round a ring for years, and never once complained.', 'The riding school closed. Taught half the village to trot.', 'Knows every letter in the ring, and will take you to the next one by itself.'],
    },
    show: {
      ages: [8, 12], tag: 'Has jumped big fences', schooling: [0.3, 0.5], fitness: [0.4, 0.55], trust: [0.25, 0.4], jump: [0.62, 0.82], pace: [0.4, 0.65], bold: [0.4, 0.7],
      lines: ['Jumped at county shows until its rider went off to university.', 'There is a box of rosettes with it, and a saddle that fits nobody.', 'Used to clear everything in the ring, and once the ring itself.'],
    },
    forgotten: {
      ages: [5, 11], tag: 'Wants a good brush', schooling: [0.1, 0.3], fitness: [0.25, 0.4], trust: [0.12, 0.25], mud: [0.85, 1], shine: [0.05, 0.15], tangle: [0.85, 0.95], feet: [0.02, 0.12], jump: [0.35, 0.75], pace: [0.35, 0.7], bold: [0.35, 0.7],
      lines: ['Has had a big field all to itself since spring, and looks it.', 'Under the mud there is a horse, and by all accounts a nice one.', 'Nobody has seen its ears for a year. The fringe is in the way.'],
    },
    farm: {
      ages: [5, 10], tag: 'Afraid of nothing', schooling: [0.12, 0.25], fitness: [0.65, 0.85], trust: [0.4, 0.55], bold: [0.72, 0.92], pace: [0.15, 0.35], jump: [0.3, 0.55],
      lines: ['Pulled logs out of a wood. Walks past tractors as if they were sheep.', 'Worked with cattle on the hill, and has opinions about gates.', 'Delivered milk until last year. Still stops at every front door.'],
    },
    shy: {
      ages: [4, 9], tag: 'Nobody has won it over yet', schooling: [0.08, 0.22], fitness: [0.4, 0.55], trust: [0.03, 0.1], bold: [0.1, 0.3], jump: [0.55, 0.82], pace: [0.5, 0.78],
      lines: ['Stands at the far end of the paddock and watches. It has not decided about you.', 'Jumped out twice, and came back both times for its tea.', 'Says no to most things, politely. Somebody patient could have a very good horse here.'],
    },
    family: {
      ages: [6, 12], tag: 'Easy to like', schooling: [0.2, 0.38], fitness: [0.3, 0.45], trust: [0.55, 0.72], shine: [0.5, 0.75], tangle: [0.1, 0.3],
      lines: ['Outgrown by three sisters, one after another. Expects plaits.', 'Has lived behind a house all its life, and knocks on the back door.', 'Loved by a family that moved to the city. Comes with a letter saying what it likes.'],
    },
    young: {
      ages: [1.2, 2.8], tag: 'Too young to ride', schooling: [0, 0.05], fitness: [0.3, 0.45], trust: [0.1, 0.35], jump: [0.35, 0.82], pace: [0.35, 0.82], bold: [0.3, 0.8],
      lines: ['Born in a hedge on New Year\'s Day, to everybody\'s surprise.', 'All legs. Falls over them about once a day.', 'Followed a postman home. Nobody has come to ask for it.'],
    },
    old: {
      ages: [18, 22], tag: 'Looking for a quiet field', schooling: [0.6, 0.85], fitness: [0.25, 0.35], trust: [0.5, 0.75], retired: true,
      lines: ['Has done its work, and done it well. Would like grass, and somebody to stand next to.', 'Took four children to their first show. Now it would like a rest.', 'Too old for a saddle, not too old for carrots.'],
    },
  };
  const RIDING = ['track', 'school', 'show', 'forgotten', 'farm', 'shy', 'family'];
  // what each place in the paddock is kept for: five to ride, a young one, an old one, and one with a coat out of the ordinary
  const KEPT = [RIDING, RIDING, RIDING, RIDING, RIDING, ['young'], ['old'], RIDING];

  // and not all of one colour. '' is anything out of the ordinary: diluted, dun, roan, patched or grey
  const COLOURS = ['bay', 'chestnut', '', 'bay', 'grey', '', 'black'];
  const special = (g) => ['cr', 'd', 'g', 'rn', 'to'].some((l) => g[l][0] + g[l][1]);
  const shuffle = (list, rnd) => list.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  /** When each place falls free: they are spread over the six days. */
  const shift = (i) => Math.floor((i * STAY) / PLACES);

  function horseAt(yard, i) {
    const turn = Math.floor((yard.day + shift(i)) / STAY);
    const came = turn * STAY - shift(i);
    const rnd = H.dice(yard.seed * 23 + turn * 1311 + i * 977 + 7);
    const id = `a${i}-${turn}`;
    // neighbours have different pasts
    const pasts = shuffle(RIDING, H.dice(yard.seed * 5 + turn * 71));
    const past = KEPT[i] === RIDING ? pasts[i % RIDING.length] : KEPT[i][0];
    const s = STORIES[past];
    const some = (k, from, to) => {
      const [a, b] = s[k] || [from, to];
      return +(a + (b - a) * rnd()).toFixed(2);
    };
    const colour = COLOURS[(((i * 3 + turn) % COLOURS.length) + COLOURS.length) % COLOURS.length];
    const suits = (g) => (i === PLACES - 1 || !colour ? special(g) : Coats().page(g) === colour);
    let genes = Coats().random(rnd);
    for (let n = 0; n < 60 && !suits(genes); n++) genes = Coats().random(rnd);
    const names = shuffle(NAMES, H.dice(yard.seed * 3 + 1));
    const name = names[(((turn * PLACES + i) % names.length) + names.length) % names.length];
    const x = Yard.make(came, {
      id, name: yard.horses.some((h) => h.name === name) ? `${name} II` : name, sex: rnd() < 0.5 ? 'f' : 'm', years: some('ages'), genes, seed: 1 + Math.floor(rnd() * 9999),
      schooling: some('schooling', 0.1, 0.3), trust: some('trust', 0.2, 0.4), fitness: some('fitness', 0.35, 0.5), mud: some('mud', 0.1, 0.4), shine: some('shine', 0.3, 0.5), tangle: some('tangle', 0.2, 0.6), feet: some('feet', 0.3, 0.6),
      talent: { jump: some('jump', 0.3, 0.75), pace: some('pace', 0.3, 0.75), bold: some('bold', 0.3, 0.75) },
    });
    if (s.retired) x.retired = true;
    return { x, past, line: s.lines[Math.floor(rnd() * s.lines.length)], tag: s.tag, left: came + STAY - yard.day, fresh: came === yard.day };
  }
  /** Who is waiting for a home today. */
  function listed(yard) {
    const gone = new Set((yard.adopted || []).map((a) => a.id));
    return Array.from({ length: PLACES }, (_, i) => horseAt(yard, i))
      .filter(({ x }) => !gone.has(x.id))
      .map(({ x, ...about }) => Object.assign(x, { offer: about }));
  }
  const rideable = (yard, h) => Yard.stageOf(h, yard.day) === 'working';
  const room = (yard) => Family.inField(yard).length + yard.horses.filter((h) => h.foal).length < Family.FIELD;
  /** Where it would live: 'stall', 'field', or '' when there is no room for it. */
  const home = (yard, h) => (rideable(yard, h) && Family.free(yard) ? 'stall' : room(yard) ? 'field' : '');
  /** Why this horse cannot come home today, or ''. */
  function whyNot(yard, h) {
    const last = (yard.adopted || [])[(yard.adopted || []).length - 1];
    if (last && last.day === yard.day) return 'They bring one horse a day. Come back tomorrow';
    if (!home(yard, h)) return 'There is no room: find somebody in the field a new home first';
    return '';
  }
  /** Bring it home. Returns the horse as it now is in the yard, or null. */
  function adopt(yard, h, name = h.name) {
    if (whyNot(yard, h)) return null;
    const { offer, ...x } = h;
    const where = home(yard, h);
    x.name = String(name).replace(/\s+/g, ' ').trim().slice(0, 14) || h.name;
    x.adopted = { day: yard.day, past: offer.past, line: offer.line };
    if (where === 'field' && rideable(yard, h)) x.out = true; // until there is a stall for it
    yard.adopted = [...(yard.adopted || []), { id: h.id, day: yard.day }];
    yard.horses.push(x);
    return x;
  }
  /** Horses from the paddock that still live here, and how many of them feel at home. */
  function count(yard) {
    const here = yard.horses.filter((h) => h.adopted);
    return { all: (yard.adopted || []).length, here: here.length, settled: here.filter((h) => h.adopted.settled).length };
  }
  Yard.NIGHT.push((yard, news) => {
    for (const h of yard.horses) if (h.adopted && !h.adopted.settled && h.trust >= SETTLED && yard.day > h.adopted.day + 1) {
      h.adopted.settled = yard.day;
      news.push({ kind: 'settled', horse: h.id });
    }
  });

  H.Adopt = { PLACES, STAY, SETTLED, NAMES, STORIES, listed, whyNot, home, adopt, count };
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
