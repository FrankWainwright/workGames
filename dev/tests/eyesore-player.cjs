// Scripted players for Eyesore: how long a poor, fair and good pair of hands lasts in every eye.
//   node dev/tests/eyesore-player.cjs              20 runs of each, Awake
//   node dev/tests/eyesore-player.cjs 40 furious   more of them, at another temper
//   node dev/tests/eyesore-player.cjs 20 awake all Sleepless
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
require(path.join(ROOT, 'games/_shared/library/core.js'));
const EY = require(path.join(ROOT, 'games/eyesore/rules.js'));

/** One run: how long, how sore, and what happened. `most` seconds at the longest. */
function play({ eye = 0, temper = 'awake', seed = 1, skill = 'fair', from = 0, most = 240, on }) {
  const count = {};
  const G = EY.makeRun({
    eye, temper, seed, from,
    on: (name, data) => {
      count[name] = (count[name] || 0) + 1;
      if (on) on(name, data, G);
    },
  });
  const pilot = EY.makePilot(G, skill, seed);
  while (!G.over && G.t < most) G.step(pilot());
  return { G, count };
}

/** `runs` runs: how often it blinked, and the middle one of the times and of how sore it got. */
function many(o, runs) {
  const list = Array.from({ length: runs }, (_, i) => play({ ...o, seed: i + 1 }).G);
  const mid = (f) => list.map(f).sort((a, b) => a - b)[Math.floor(runs / 2)];
  return {
    blinked: list.filter((G) => G.over === 'blink').length / runs,
    time: mid((G) => G.t),
    sore: mid((G) => G.sore),
    win: list.filter((G) => G.over === 'blink').map((G) => G.t).sort((a, b) => a - b)[0] || null,
    streak: mid((G) => G.best),
  };
}

module.exports = { EY, play, many };

if (require.main === module) {
  // One process for every line, as many at a time as there are cores.
  const { fork } = require('child_process');
  const [runs = 20, temper = 'awake', all] = process.argv.slice(2);
  if (process.env.EYESORE_LINE) {
    const o = JSON.parse(process.env.EYESORE_LINE);
    process.send(many(o, +runs));
    process.disconnect();
  } else {
    const jobs = [];
    for (const eye of all ? ['all'] : EY.EYES.map((_, i) => i)) for (const skill of ['poor', 'fair', 'good', 'show']) jobs.push({ eye, temper, skill, most: all ? 180 : 240 });
    const lines = [];
    let next = 0;
    let shown = 0;
    const work = () => {
      if (next >= jobs.length) return;
      const i = next++;
      const { eye, skill } = jobs[i];
      const child = fork(__filename, process.argv.slice(2), { env: { ...process.env, EYESORE_LINE: JSON.stringify(jobs[i]) } });
      child.on('message', (m) => {
        const name = eye === 'all' ? 'Sleepless' : EY.EYES[eye].name;
        lines[i] = `${name.padEnd(10)}${skill.padEnd(6)} blinked ${String(Math.round(m.blinked * 100)).padStart(3)}%   lasts ${m.time.toFixed(1).padStart(5)} s   sore ${m.sore.toFixed(0).padStart(3)}   best streak ${String(m.streak).padStart(3)}   fastest blink ${m.win ? m.win.toFixed(1) : '-'}`;
        while (lines[shown]) console.log(lines[shown++]);
      });
      child.on('exit', work);
    };
    for (let i = 0; i < Math.min(jobs.length, require('os').cpus().length); i++) work();
  }
}
