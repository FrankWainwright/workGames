// Three copies of the game in one world, without a picture: does everybody see the same? node tests/together.cjs [world | gone | serve] [folder for the logs]
//   world    three who walk, fly, ride a giant, live in the truck and drive it (45 seconds)
//   gone     somebody's computer dies: first that of the one at the wheel, then the host's (a minute). Not both at once: too many for four cores
//   serve    a server without a player: the password, a restart, a power cut, and the world that is still there after them (a minute)
// Each plays a script (what it can say is at the top of game/Script.cs) and writes down where it is and where it sees the others, for the
// same moments. Here they are laid side by side.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const home = path.join(__dirname, '..'), part = process.argv[2] || 'world', dir = process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'hobnail-')), port = 24000 + Math.floor(Math.random() * 900);
fs.mkdirSync(dir, { recursive: true });
const plays = {
  Ada: ['log', 'crew 3', 'say together', 'use cab', 'go 1', 'go 7 w', 'go 2 w a', 'go 2.5 w d', 'go 4 jump', 'press E', 'say out', 'go 1', 'use lantern', 'go 2 s', 'go 14', 'say end', 'go 1'],
  Bo: ['log', 'crew 3', 'put room 0 0.5', 'use mate', 'go 2', 'use cab', 'say refused', 'go 9', 'press E', 'go 6', 'use cab', 'go 1', 'go 6 w d', 'go 4 jump', 'press E', 'go 2', 'say end', 'go 1'],
  Dot: ['put room 0 0.5', 'use lantern', 'use cab', 'go 4 w d', 'go 3 jump', 'press E', 'go 0.5', 'say before', 'save', 'put truck', 'use lantern', 'load', 'go 0.1', 'say after', 'log', 'crew 3', 'go 1', 'crew 2', 'say alone', 'go 3', 'use cab', 'go 3 w', 'say mine', 'go 0.5', 'die'],
  Eli: ['log', 'crew 3', 'use cab', 'go 6 w', 'die'],
  Fay: ['log', 'crew 3', 'go 80'],
  Cy: ['log', 'crew 3', 'go 2 w', 'go 2 d jump', 'look 1 0.1', 'go 2 w fast', 'put giant 0', 'go 3 w', 'go 3 a', 'press F', 'go 1.5 w', 'press F', 'go 2', 'put truck', 'go 1', 'put room -1.5 0', 'use stove door', 'go 4', 'say end', 'go 1'],
};
Object.assign(plays, {
  Gus: ['go 60'], Hal: ['log', 'crew 2', 'use cab', 'go 6 w', 'go 3 jump', 'press E', 'go 0.5', 'use lantern', 'go 1.5', 'say end', 'go 0.5'], Ivy: ['log', 'crew 2', 'put room 0 0.5', 'go 13', 'say end'],
  Jon: ['log', 'go 1', 'say found', 'use cab', 'go 5 w', 'go 2 jump', 'press E', 'go 0.5', 'say left', 'go 1'], Kay: ['log', 'go 1.5', 'say found', 'go 0.5'],
});
const outs = {}, runs = [], suits = ['visor', 'plated', 'driller'];
function start(name, args) {
  const f = path.join(dir, `${name}.txt`); fs.writeFileSync(f, plays[name].join('\n')); outs[name] = '';
  const p = spawn(path.join(home, 'tools/godot.sh'), ['head', '--', `--play=${f}`, `--name=${name}`, `--suit=${suits[Object.keys(outs).length % 3]}`, ...args], { cwd: home, detached: true }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { outs[name] += d; });
  runs.push(new Promise((ok) => p.on('close', (code) => { fs.writeFileSync(path.join(dir, `${name}.log`), outs[name]); ok([name, code]); }))); const late = setTimeout(() => { try { process.kill(-p.pid); } catch (e) { p.kill(); } }, 95000); p.on('close', () => clearTimeout(late));
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok ' : 'NO '} ${what}`); if (!ok) bad++; };
const at = {}, state = {};
function read(n) { at[n] = {}; state[n] = {}; for (const l of outs[n].split('\n')) { const q = l.split(' '); if (q[0] === 'AT') (at[n][q[2]] ||= {})[q[1]] = q.slice(3).map(Number); if (q[0] === 'STATE') state[n][q[1]] = l; } }
function clean(n) { const wrong = outs[n].split('\n').filter((l) => /^(ERROR|SCRIPT|E )|Exception|^WORD .*rong|What is/.test(l) && !/RID|leaked|Leaked|Pages in use|exit/.test(l)); check(!wrong.length, `${n}: no errors${wrong.length ? `: ${[...new Set(wrong)].slice(0, 3).join(' | ')}` : ''}`); }
async function game(host, ...guests) { start(host, [`--host=${port}`]); for (let i = 0; i < 300 && !outs[host].includes('HOSTS'); i++) await wait(100); for (const g of guests) start(g, [`--join=127.0.0.1:${port}`]); await Promise.all(runs); for (const n of [host, ...guests]) { read(n); clean(n); } }

/** Three who walk, fly, ride a giant, live in the truck and drive it one after the other. */
async function world() {
  await game('Ada', 'Bo', 'Cy'); const all = ['Ada', 'Bo', 'Cy']; for (const n of all) check(/SAY end/.test(outs[n]), `${n} played to the end`);
  // nearly all: Cy is put somewhere else five times, and at such a moment there is nothing to compare
  const apart = (a, b) => { const d = Object.keys(a || {}).filter((t) => b && b[t]).map((t) => [Math.hypot(...a[t].map((v, i) => v - b[t][i])), t]).sort((x, y) => x[0] - y[0]); return { n: d.length, mid: d[d.length >> 1]?.[0] ?? 99, most: d[Math.floor(d.length * 0.92)]?.[0] ?? 99, worst: d.at(-1) || [99, '-'] }; };
  const say = (r) => `half within ${r.mid.toFixed(3)} m, nearly all within ${r.most.toFixed(2)} m, the worst ${r.worst[0].toFixed(2)} m at ${r.worst[1]} s, ${r.n} moments`;
  for (const a of all) for (const b of all) if (a !== b) { const r = apart(at[a].me, at[b][`see:${a}`]); check(r.n > 60 && r.mid < 0.05 && r.most < 1.2, `${b} sees ${a} where ${a} is: ${say(r)}`); }
  for (const b of ['Bo', 'Cy']) for (const what of ['truck', 'wagon', 'giant']) { const r = apart(at.Ada[what], at[b][what]); check(r.n > 60 && r.mid < 0.05 && r.most < (what === 'giant' ? 0.05 : 0.6), `${what}, ${b} and Ada: ${say(r)}`); }
  const road = Object.values(at.Ada.truck).reduce((s, p, i, l) => s + (i ? Math.hypot(p[0] - l[i - 1][0], p[2] - l[i - 1][2]) : 0), 0); check(road > 60, `the truck drove ${road.toFixed(0)} m`);
  const drivers = new Set(Object.values(state.Cy).map((l) => l.match(/driver=(\S+)/)[1])); check(drivers.has('Ada') && drivers.has('Bo'), `Cy saw at the wheel: ${[...drivers].join(', ')}`); check(/Ada is at the wheel|WORD.*wheel/.test(outs.Bo) || !Object.values(state.Bo).some((l) => /mode=Drive/.test(l) && /driver=Ada/.test(l)), 'Bo could not take the wheel from Ada');
  const same = Object.keys(state.Ada).filter((t) => state.Bo[t] && state.Cy[t]).map(Number).sort((x, y) => x - y), last = same.at(-1), room = (n, t) => state[n][t].match(/room=(\S+)/)[1].split(',').map(Number); if (last) for (const b of ['Bo', 'Cy']) { const x = room('Ada', last), y = room(b, last), off = x.map((v, i) => Math.abs(v - y[i])), m = Math.max(...off); check(m < 0.06, `the room is the same for Ada and ${b}: ${m.toFixed(3)} apart at most (number ${off.indexOf(m)})`); }
}

/** Somebody's computer dies: first that of the one at the wheel, then the host's. Before that, a world is saved and loaded. */
async function gone() {
  await game('Dot', 'Eli', 'Fay'); const n = (who, re) => re.test(outs[who]), said = (w) => (outs.Dot.match(new RegExp(`SAY ${w} (.*)`)) || ['', ''])[1].split(' ').map(Number), a = said('before'), b = said('after');
  check(a.length > 6 && a.every((v, i) => isNaN(v) || Math.abs(v - b[i]) < (i < 5 ? 2.5 : 0.01)), `a world that is saved and loaded is the same, and he is in the middle of the room: ${a.join(' ')} / ${b.join(' ')}`);
  check(n('Dot', /SAY alone/) && n('Dot', /WORD.*Eli has left/), 'the one at the wheel was gone, and the host noticed'); check(n('Dot', /SAY mine/) && n('Dot', /driver=Dot/) && n('Fay', /driver=Dot/), 'the host could take the wheel after that, and Fay saw it'); check(n('Fay', /LOST/), `Fay was told that the host is gone: ${(outs.Fay.match(/LOST (.*)/) || [])[1]}`);
}

/** A server without a player. It is stopped the way a computer stops its services, and once as if the power went. */
async function serve() {
  const file = path.join(dir, 'world.json'); fs.rmSync(file, { force: true }); let said = ''; const seed = `--join=127.0.0.1:${port}`, key = '--password=mug and spoon';
  const open = async () => { said = ''; const p = spawn(path.join(home, 'tools/godot.sh'), ['head', '--', '--server', `--port=${port}`, `--world=${file}`], { cwd: home, detached: true, env: { ...process.env, HOBNAIL_PASSWORD: 'mug and spoon' } }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said += d; fs.appendFileSync(path.join(dir, 'server.log'), d); }); for (let i = 0; i < 300 && !/waits on port/.test(said) && p.exitCode === null; i++) await wait(100); return p; };
  const end = async (p, how) => { const off = new Promise((ok) => p.on('close', ok)); process.kill(-p.pid, how); await off; }, words = (n, w) => (outs[n].match(new RegExp(`SAY ${w} (.*)`)) || ['', ''])[1], truck = (n, w) => words(n, w).split('truck ')[1]?.split(' ').map(Number) || [], near = (a, b) => a.length > 2 && a.every((v, i) => Math.abs(v - b[i]) < 0.1);
  const lamp = (n, i = -1) => Object.values(state[n]).at(i)?.match(/room=(\S+)/)[1].split(',').slice(9).join(), play = async (...who) => { runs.length = 0; for (const n of who) start(n, [seed, key]); await Promise.all(runs); for (const n of who) { read(n); clean(n); } };
  let p = await open(); check(/with a password/.test(said), `it waits: ${said.trim().split('\n').at(-1)}`); start('Gus', [seed, '--password=mug']); start('Fay', [seed]); await Promise.all(runs); check(/LOST That is not the password/.test(outs.Gus), 'a wrong password is refused'); check(/LOST That world has a password/.test(outs.Fay), 'so is none');
  await play('Hal', 'Ivy'); check(/SAY end/.test(outs.Hal) && /SAY end/.test(outs.Ivy), 'two play in it'); const moved = truck('Hal', 'end'); check(near(moved, truck('Ivy', 'end')), `both see the truck in the same place: ${moved.join(' ')}`); check(/driver=Hal/.test(outs.Ivy), 'Ivy saw Hal at the wheel');
  await wait(300); check(/Nobody is in/.test(said), 'it notices that everybody has left'); const time = JSON.parse(fs.readFileSync(file)).T; await wait(1500); await end(p, 'SIGTERM'); check(/Stopped, and the world is saved/.test(said) && Math.abs(JSON.parse(fs.readFileSync(file)).T - time) < 0.5, 'it saves when it is stopped, and time had stood still while nobody was in');
  p = await open(); await play('Jon'); const kept = truck('Jon', 'found'); check(near(moved, kept), `after a restart the truck is where they left it: ${kept.join(' ')}`); const there = truck('Jon', 'left'); check(there.length > 2 && !near(there, kept), `Jon drove it on: ${there.join(' ')}`); await wait(400); await end(p, 'SIGKILL');
  p = await open(); await play('Kay'); check(near(there, truck('Kay', 'found')), 'after a power cut too'); check(lamp('Kay') && lamp('Kay') === lamp('Hal') && lamp('Hal') !== lamp('Hal', 0), `and the lamps in the room are as Hal left them: ${lamp('Hal', 0)} / ${lamp('Kay')}`); await end(p, 'SIGTERM');
  fs.writeFileSync(file, '{"Version":1'); p = await open(); await wait(300); check(/not a world this version can read/.test(said) && fs.readFileSync(file, 'utf8') === '{"Version":1', 'a broken file is left alone, and it says so'); try { process.kill(-p.pid); } catch (e) { /* it has stopped by itself */ }
}

(async () => { await { world, gone, serve }[part](); console.log(bad ? `${bad} wrong. Logs: ${dir}` : { world: 'All three see the same world.', gone: 'Nobody is left hanging.', serve: 'The server keeps the world.' }[part]); process.exitCode = bad ? 1 : 0; })();
