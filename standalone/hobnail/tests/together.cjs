// Three copies of the game in one world, without a picture: does everybody see the same? node tests/together.cjs [folder for the logs]
// Each plays a script (what it can say is at the top of game/Script.cs) and writes down where it is and where it sees the others, for the
// same moments. Here they are laid side by side. A second game, at the same time, is about somebody whose computer dies: first the one at
// the wheel, then the host.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const home = path.join(__dirname, '..'), dir = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'hobnail-')), port = 24000 + Math.floor(Math.random() * 900);
fs.mkdirSync(dir, { recursive: true });
const plays = {
  Ada: ['log', 'crew 3', 'say together', 'use cab', 'go 1', 'go 7 w', 'go 2 w a', 'go 2.5 w d', 'go 4 jump', 'press E', 'say out', 'go 1', 'use lantern', 'go 2 s', 'go 14', 'say end', 'go 1'],
  Bo: ['log', 'crew 3', 'put room 0 0.5', 'use mate', 'go 2', 'use cab', 'say refused', 'go 9', 'press E', 'go 6', 'use cab', 'go 1', 'go 6 w d', 'go 4 jump', 'press E', 'go 2', 'say end', 'go 1'],
  Dot: ['log', 'crew 3', 'go 3', 'crew 2', 'say alone', 'go 3', 'use cab', 'go 3 w', 'say mine', 'go 0.5', 'die'],
  Eli: ['log', 'crew 3', 'use cab', 'go 6 w', 'die'],
  Fay: ['log', 'crew 3', 'go 60'],
  Cy: ['log', 'crew 3', 'go 2 w', 'go 2 d jump', 'look 1 0.1', 'go 2 w fast', 'put giant 0', 'go 3 w', 'go 3 a', 'press F', 'go 1.5 w', 'press F', 'go 2', 'put truck', 'go 1', 'put room -1.5 0', 'use stove door', 'go 4', 'say end', 'go 1'],
};
const outs = {}, runs = [];
function start(name, args) {
  const f = path.join(dir, `${name}.txt`); fs.writeFileSync(f, plays[name].join('\n')); outs[name] = '';
  const p = spawn(path.join(home, 'tools/godot.sh'), ['head', '--', `--play=${f}`, `--name=${name}`, ...args], { cwd: home, detached: true }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { outs[name] += d; });
  runs.push(new Promise((ok) => p.on('close', (code) => { fs.writeFileSync(path.join(dir, `${name}.log`), outs[name]); ok([name, code]); }))); const late = setTimeout(() => { try { process.kill(-p.pid); } catch (e) { p.kill(); } }, 90000); p.on('close', () => clearTimeout(late));
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok ' : 'NO '} ${what}`); if (!ok) bad++; };
(async () => {
  const second = `--join=127.0.0.1:${port + 1}`; start('Dot', [`--host=${port + 1}`]); start('Ada', [`--host=${port}`, '--suit=visor']); for (let i = 0; i < 300 && !outs.Ada.includes('HOSTS'); i++) await wait(100); for (let i = 0; i < 300 && !outs.Dot.includes('HOSTS'); i++) await wait(100); start('Eli', [second]); start('Fay', [second]); start('Bo', [`--join=127.0.0.1:${port}`, '--suit=plated']); start('Cy', [`--join=127.0.0.1:${port}`, '--suit=driller']); await Promise.all(runs);
  { const n = (who, re) => re.test(outs[who]); check(n('Dot', /SAY alone/) && n('Dot', /WORD.*Eli has left/), 'the one at the wheel was gone, and the host noticed'); check(n('Dot', /SAY mine/) && n('Dot', /driver=Dot/) && n('Fay', /driver=Dot/), 'the host could take the wheel after that, and Fay saw it'); check(n('Fay', /LOST/), `Fay was told that the host is gone: ${(outs.Fay.match(/LOST (.*)/) || [])[1]}`); for (const k of ['Dot', 'Eli', 'Fay']) { check(!/Exception/.test(outs[k]), `${k}: no errors`); delete outs[k]; } }
  const at = {}, state = {}; for (const n in outs) { at[n] = {}; state[n] = {}; for (const l of outs[n].split('\n')) { const q = l.split(' '); if (q[0] === 'AT') (at[n][q[2]] ||= {})[q[1]] = q.slice(3).map(Number); if (q[0] === 'STATE') state[n][q[1]] = l; } }
  for (const n in outs) { check(/SAY end/.test(outs[n]), `${n} played to the end`); const wrong = outs[n].split('\n').filter((l) => /^(ERROR|SCRIPT|E )|Exception|^WORD .*rong|What is/.test(l) && !/RID|leaked|Leaked|Pages in use|exit/.test(l)); check(!wrong.length, `${n}: no errors${wrong.length ? `: ${[...new Set(wrong)].slice(0, 3).join(' | ')}` : ''}`); }
  const apart = (a, b) => { const d = Object.keys(a || {}).filter((t) => b && b[t]).map((t) => [Math.hypot(...a[t].map((v, i) => v - b[t][i])), t]).sort((x, y) => x[0] - y[0]); return { n: d.length, mid: d[d.length >> 1]?.[0] ?? 99, most: d[Math.floor(d.length * 0.97)]?.[0] ?? 99, worst: d.at(-1) || [99, '-'] }; };
  const say = (r) => `half within ${r.mid.toFixed(3)} m, nearly all within ${r.most.toFixed(2)} m, the worst ${r.worst[0].toFixed(2)} m at ${r.worst[1]} s, ${r.n} moments`;
  for (const a in outs) for (const b in outs) if (a !== b) { const r = apart(at[a].me, at[b][`see:${a}`]); check(r.n > 60 && r.mid < 0.05 && r.most < 1.2, `${b} sees ${a} where ${a} is: ${say(r)}`); }
  for (const b of ['Bo', 'Cy']) for (const what of ['truck', 'wagon', 'giant']) { const r = apart(at.Ada[what], at[b][what]); check(r.n > 60 && r.mid < 0.05 && r.most < (what === 'giant' ? 0.05 : 0.6), `${what}, ${b} and Ada: ${say(r)}`); }
  const road = Object.values(at.Ada.truck).reduce((s, p, i, l) => s + (i ? Math.hypot(p[0] - l[i - 1][0], p[2] - l[i - 1][2]) : 0), 0); check(road > 60, `the truck drove ${road.toFixed(0)} m`);
  const drivers = new Set(Object.values(state.Cy).map((l) => l.match(/driver=(\S+)/)[1])); check(drivers.has('Ada') && drivers.has('Bo'), `Cy saw at the wheel: ${[...drivers].join(', ')}`); check(/Ada is at the wheel|WORD.*wheel/.test(outs.Bo) || !Object.values(state.Bo).some((l) => /mode=Drive/.test(l) && /driver=Ada/.test(l)), 'Bo could not take the wheel from Ada');
  const same = Object.keys(state.Ada).filter((t) => state.Bo[t] && state.Cy[t]).map(Number).sort((x, y) => x - y), last = same.at(-1), room = (n, t) => state[n][t].match(/room=(\S+)/)[1].split(',').map(Number); if (last) for (const b of ['Bo', 'Cy']) { const x = room('Ada', last), y = room(b, last), off = x.map((v, i) => Math.abs(v - y[i])), m = Math.max(...off); check(m < 0.06, `the room is the same for Ada and ${b}: ${m.toFixed(3)} apart at most (number ${off.indexOf(m)})`); }
  console.log(bad ? `${bad} wrong. Logs: ${dir}` : 'All three see the same world.'); process.exitCode = bad ? 1 : 0;
})();
