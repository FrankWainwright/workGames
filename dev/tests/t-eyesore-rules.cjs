// Eyesore's rules in Node, no page. Every ring of every eye can be got through from wherever the last one left you, with
// arithmetic of its own and not the builder's; plates land on the beat; better hands last longer; standing still,
// running in circles and hammering the lunge do not pay; and Sleepless never ends by itself.
//   node dev/tests/t-eyesore-rules.cjs            all of it, on every core (about 40 seconds)
//   node dev/tests/t-eyesore-rules.cjs fair       one part: fair, basics, hands, tricks, sleepless
const assert = require('assert');
const { fork } = require('child_process');
const { EY, play, many } = require('./eyesore-player.cjs');

const { EYES, TEMPERS, PATTERNS, DT, SPIN } = EY;
const TAU = Math.PI * 2;
const mod = (a, m) => ((a % m) + m) % m;
const say = (...a) => console.log('[eyesore-rules]', ...a);
const EACH = EYES.map((_, i) => i);

/** Every ring of a run as it lands, whoever is playing: a ghost goes through them all. */
function rings(o, seconds) {
  const list = new Map();
  let over = null;
  const G = EY.makeRun({ ...o, ghost: true });
  while (G.t < seconds && !G.over) {
    G.step({ turn: 0 });
    for (const ring of G.rings) {
      if (ring.at > G.t) break;
      if (!list.has(ring.id)) list.set(ring.id, { ...ring, beat: G.beat - (G.t - ring.at) / G.spb, eye: G.eye, step: G.step4 });
    }
    over = G.over;
  }
  return { list: [...list.values()], G, over };
}

// ---------------------------------------------------------------- can it be done?
const CELLS = 720;
const PACE = Math.floor((SPIN * DT) / (TAU / CELLS)); // cells a step, rounded down
/** The places you could be in, step by step. Returns the narrowest it ever got, in radians, and at which ring. */
function reach(list) {
  let here = new Uint8Array(CELLS).fill(1);
  let next = new Uint8Array(CELLS);
  const spread = (by) => {
    if (by * 2 + 1 >= CELLS) {
      if (here.includes(1)) here.fill(1);
      return;
    }
    // Twice round, once each way: how long since the last place you could be in.
    next.fill(0);
    for (const way of [1, -1]) {
      let since = CELLS;
      for (let i = 0; i < CELLS * 2; i++) {
        const c = way > 0 ? i % CELLS : CELLS - 1 - (i % CELLS);
        since = here[c] ? 0 : since + 1;
        if (since <= by) next[c] = 1;
      }
    }
    [here, next] = [next, here];
  };
  const open = (ring, t, kind) => {
    const turned = ring.turn * (t - ring.at);
    for (let c = 0; c < CELLS; c++) if (here[c] && ring.kind[Math.floor(mod(((c + 0.5) / CELLS) * TAU - turned, TAU) / (TAU / ring.n)) % ring.n] !== kind) here[c] = 0;
  };
  let narrow = { left: TAU, ring: null };
  let step = Math.floor(list[0].at / DT);
  let first = 0;
  const end = Math.max(...list.map((r) => r.at + r.thick)) / DT;
  for (; step < end; step++) {
    const t = step * DT;
    while (first < list.length && list[first].at + list[first].thick < t) first++;
    const beside = [];
    const landing = [];
    for (let i = first; i < list.length && list[i].at <= t; i++) {
      if (list[i].at > t - DT) landing.push(list[i]);
      if (!list[i].shut && t < list[i].at + list[i].thick) beside.push(list[i]);
    }
    // Nothing beside you: as far as you like until the next ring lands.
    if (!beside.length && !landing.length) {
      const upTo = first < list.length ? Math.ceil(Math.min(...list.slice(first, first + 3).map((r) => (r.at > t ? r.at : Infinity))) / DT) : step + 1;
      const wait = Math.max(1, Math.min(240, upTo - step));
      spread(PACE * wait);
      step += wait - 1;
      continue;
    }
    // A closed ring is gone through where there is glass. Glass elsewhere counts as a wall: nobody has to lunge there.
    for (const ring of landing) if (ring.shut) open(ring, ring.at, 2);
    for (const ring of beside) open(ring, t, 0);
    const left = here.reduce((a, b) => a + b, 0) * (TAU / CELLS);
    if (left < narrow.left) narrow = { left, ring: landing[0] || beside[0] };
    if (!left) return narrow;
    spread(PACE);
  }
  return narrow;
}

const PARTS = {
  fair([eye]) {
    let count = 0;
    let least = { left: TAU };
    for (const temper of Object.keys(TEMPERS)) {
      for (let from = 0; from < 4; from++) {
        for (let seed = 1; seed <= 12; seed++) {
          const { list } = rings({ eye, temper, seed: `fair${seed}`, from }, 22);
          assert(list.length > 12, `${EYES[eye].name}: enough rings, got ${list.length}`);
          list.sort((a, b) => a.at - b.at);
          // It has to do with the ring before, so a run starts with a second to look round.
          assert(list[0].at > 1.4, `${EYES[eye].name}: the first ring gives you time, ${list[0].at}`);
          const n = reach(list);
          assert(n.left > 0, `${EYES[eye].name} ${temper} seed ${seed}: nobody gets through ${n.ring.made} (${n.ring.kind.join('')}) at ${n.ring.at.toFixed(2)} s`);
          if (n.left < least.left) least = { left: n.left, made: n.ring.made, n: n.ring.n, temper };
          count += list.length;
        }
      }
    }
    // Not only possible, but by a margin: a good part of a lane is always within reach.
    assert(least.left > (TAU / least.n) * 0.3, `${EYES[eye].name}: ${least.made} at ${least.n} lanes leaves only ${least.left.toFixed(2)} rad`);
    return `${EYES[eye].name}: ${count} rings can all be got through; the tightest, ${least.made} (${least.temper}), leaves ${((least.left / (TAU / least.n)) * 100).toFixed(0)}% of a lane`;
  },

  basics() {
    const used = new Set();
    EYES.forEach((eye, i) => {
      assert.strictEqual(eye.phases.length, 4, `${eye.name} has four phases`);
      for (const p of eye.phases) for (const m of p.mix) used.add(m), assert(PATTERNS[m], `${eye.name}: ${m} is a pattern`);
      const { list } = rings({ eye: i, seed: 3 }, 60);
      for (const r of list) assert(Math.abs(r.beat * 4 - Math.round(r.beat * 4)) < 0.02, `${eye.name}: ${r.made} lands off the beat, at ${r.beat}`);
      for (const r of list) assert(!r.shut || r.glass, `${eye.name}: a closed ring has glass in it`);
      // The eyes in order come faster at you.
      if (i) assert(eye.phases[0].tight < EYES[0].phases[0].tight, `${eye.name} is tighter than Hazel`);
    });
    assert.deepStrictEqual([...used].sort(), Object.keys(PATTERNS).sort(), 'every pattern is in an eye');

    // The same seed is the same run, another seed is another.
    const story = (seed) => {
      const log = [];
      const { G } = play({ eye: 2, seed, skill: 'good', most: 40, on: (name, d, g) => log.push(name + g.t.toFixed(4) + (d.ring ? d.ring.kind.join('') : '')) });
      return log.join() + G.a + G.sore;
    };
    assert.strictEqual(story(4), story(4), 'the same seed plays the same');
    assert.notStrictEqual(story(4), story(5), 'another seed does not');

    // Glass: a lunge in time goes through, one too early does not, and the end of a plate is forgiving.
    const drum = () => {
      const events = [];
      const G = EY.makeRun({ eye: 0, seed: 1, on: (name) => events.push(name) });
      G.rings.length = 0;
      const ring = { id: 999, at: G.t + 1, thick: 0.1, kind: [2, 2, 2, 2, 2], n: 5, turn: 0, v: 230, glass: true, shut: true, made: 'drum' };
      G.rings.push(ring);
      return { G, ring, events };
    };
    for (const [ahead, through] of [[0.03, true], [0.12, true], [0.28, true], [0.33, false], [null, false]]) {
      const { G, ring, events } = drum();
      let pressed = false;
      while (G.t < 1.01 && !G.over) {
        const press = ahead != null && !pressed && ring.at - G.t <= ahead;
        if (press) pressed = true;
        G.step({ turn: 0, lunge: press });
      }
      assert.strictEqual(events.includes('smash'), through, `a lunge ${ahead} s before the glass ${through ? 'bursts' : 'does not burst'} it`);
      assert.strictEqual(G.over === 'dead', !through, `and ${through ? 'lives' : 'dies'}`);
    }
    // The shaders become Direct3D on Windows, which no test here can run. What it is known to mind can be read, though.
    const shaders = require('fs').readFileSync(require('path').join(__dirname, '../../games/eyesore/press.js'), 'utf8').replace(/\/\/.*$/gm, '');
    assert(!/\bpow\(/.test(shaders), 'no pow in the shaders: of a negative number it is anything');
    assert.deepStrictEqual([...shaders.matchAll(/\btexture\((\w+)/g)].map((m) => m[1]), ['uArt'], 'texture() only for the lettering: elsewhere it is in a branch or a loop');
    for (const [all, from, to] of shaders.matchAll(/\b(?:smoothstep|down)\((-?[\d.]+), (-?[\d.]+),/g)) assert(+from < +to, `the edges are in order: ${all}`);
    return 'patterns, beat, seeds, glass, and what the shaders must not do';
  },

  hands([eye]) {
    const runs = 8;
    const got = {};
    for (const skill of ['poor', 'fair', 'good', 'show']) got[skill] = many({ eye, skill }, runs);
    const name = EYES[eye].name;
    assert.strictEqual(got.show.blinked, 1, `${name}: the best player always wins`);
    assert(got.good.blinked >= 0.75, `${name}: a good one nearly always, ${got.good.blinked}`);
    assert(got.poor.time < got.fair.time || got.fair.blinked === 1, `${name}: a poor one goes before a fair one`);
    assert(got.poor.blinked <= got.fair.blinked && got.fair.blinked <= got.good.blinked + 0.13, `${name}: better hands blink it more often`);
    // Leaving it to the last moment is worth it.
    assert(got.show.time < got.good.time * 0.8, `${name}: daring wins sooner (${got.show.time.toFixed(0)} s) than playing safe (${got.good.time.toFixed(0)} s)`);
    assert(got.show.time > 25 && got.good.time < 100, `${name}: a round lasts about a minute`);
    return `${name}: ${Object.entries(got).map(([k, m]) => `${k} ${Math.round(m.blinked * 100)}% ${m.time.toFixed(0)} s`).join(', ')}`;
  },

  tricks([eye]) {
    const last = (how) => {
      const list = [];
      for (let seed = 1; seed <= 14; seed++) {
        const G = EY.makeRun({ eye, seed });
        const pilot = EY.makePilot(G, 'good', seed);
        while (!G.over && G.t < 90) G.step(how(G, pilot));
        list.push(G.t);
      }
      return list.sort((a, b) => a - b)[7];
    };
    const got = {
      still: last(() => ({ turn: 0 })),
      circles: last(() => ({ turn: 1 })),
      hammering: last(() => ({ turn: 0, lunge: true })),
      // Steers well, but leaves the glass to luck.
      lucky: last((G, pilot) => ({ turn: pilot().turn, lunge: true })),
      well: last((G, pilot) => pilot()),
    };
    for (const k of ['still', 'circles', 'hammering']) assert(got[k] < 14, `${EYES[eye].name}: ${k} should not last, ${got[k].toFixed(1)} s`);
    assert(got.lucky < got.well * 0.75, `${EYES[eye].name}: hammering the lunge (${got.lucky.toFixed(0)} s) should not pay against timing it (${got.well.toFixed(0)} s)`);
    return `${EYES[eye].name}: ${Object.entries(got).map(([k, v]) => `${k} ${v.toFixed(1)} s`).join(', ')}`;
  },

  sleepless() {
    const seen = new Set();
    const { G } = play({ eye: 'all', seed: 2, skill: 'show', most: 150, on: (name, d, g) => seen.add(g.eye) });
    assert(!G.over && G.t >= 150, `the best player is still in it after 150 s, ${G.over} at ${G.t.toFixed(0)}`);
    assert.strictEqual(seen.size, 6, 'and has been in every eye');
    assert(G.cleared >= 10, `and in ${G.cleared} of them`);
    // It keeps getting faster, so nobody stays for ever.
    const paces = [0, 24, 48].map((from) => EY.makeRun({ eye: 'all', seed: 1, from }).pace);
    assert(paces[0] < paces[1] && paces[1] < paces[2], `every time round is faster: ${paces}`);
    const late = rings({ eye: 'all', seed: 5, from: 24 }, 60).list.sort((a, b) => a.at - b.at);
    assert(reach(late).left > 0, 'and can still be done');
    const poor = many({ eye: 'all', skill: 'poor', most: 180 }, 8);
    assert(poor.time < 60, `a poor player does not last, ${poor.time.toFixed(0)} s`);
    return `${G.cleared} eyes in 150 s, a poor player lasts ${poor.time.toFixed(0)} s`;
  },
};

if (process.env.EYESORE_PART) {
  const [part, ...args] = JSON.parse(process.env.EYESORE_PART);
  try {
    process.send({ text: PARTS[part](args) });
  } catch (error) {
    process.send({ error: error.message });
  }
  process.disconnect();
} else {
  const want = process.argv.slice(2);
  const jobs = Object.keys(PARTS)
    .filter((p) => !want.length || want.includes(p))
    .flatMap((p) => (PARTS[p].length ? EACH.map((eye) => [p, eye]) : [[p]]));
  let failed = 0;
  let next = 0;
  const work = () => {
    if (next >= jobs.length) return;
    const job = jobs[next++];
    const child = fork(__filename, { env: { ...process.env, EYESORE_PART: JSON.stringify(job) } });
    let heard = false;
    child.on('message', ({ text, error }) => {
      heard = true;
      if (error) failed++;
      say(error ? `FAILED ${job[0]}: ${error}` : `${job[0]}: ${text}`);
    });
    child.on('exit', () => {
      if (!heard) failed++, say(`FAILED ${job.join(' ')}: stopped without a word`);
      work();
    });
  };
  for (let i = 0; i < Math.min(jobs.length, require('os').cpus().length); i++) work();
  process.on('exit', () => {
    if (failed) process.exitCode = 1;
    else say('all fine');
  });
}
