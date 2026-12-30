// What a controller does in the games: sticks that are read as sticks, buttons that press the right thing, the pointer.
//   node dev/tests/t-pad-controls.cjs                 all of it (split over four pages at once)
//   node dev/tests/t-pad-controls.cjs chess contrail  only these
const { run, sleep } = require('./harness.cjs');
const { plug } = require('./pad.cjs');

const must = (ok, what) => {
  if (!ok) throw new Error(what);
};
const near = (a, b, by) => Math.abs(a - b) <= by;

/** One entry for a game: ({ page, pad, at, shot }) after its first panel has been left with A. at(fn) reads the page. */
const CHECKS = {
  async snake({ pad, at }) {
    await at(() => __snake.pose({ snake: [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }] }));
    await pad.stick(0.1, -0.95);
    await sleep(350);
    await pad.stick(0, 0);
    const ways = await at(() => __snake.G.dir);
    must(ways[1] === -1 && !ways[0], `the stick up should turn it up, got ${JSON.stringify(ways)}`);
  },
  async hobnail({ pad, at, shot }) {
    // The picture is slow without a graphics chip, so the test moves the clock and draws nothing.
    await at(() => __hobnail.loop.stop());
    const go = (seconds) => at((n) => { for (let i = 0; i < n; i++) __hobnail.frame(1 / 30, performance.now(), false); }, Math.round(seconds * 30));
    const see = () => at(() => { const g = __hobnail; return { mode: g.mode, screen: g.screen, p: [...g.dw.p], eye: g.eye.toArray(), yaw: g.view.yaw, high: g.dw.high, truck: [g.truck.a.x, g.truck.a.z], speed: g.truck.speed }; });
    const way = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
    await at(() => __hobnail.drop(__hobnail.truck.a.x - 60, __hobnail.truck.a.z + 60));
    await go(1);
    const a = await see();
    must(a.mode === 'walk', `A should start the walk, got ${a.mode}`);
    // half the stick is a slower walk than all of it
    await pad.stick(0, -0.5);
    await go(1.5);
    const b = await see();
    await pad.stick(0, -1);
    await go(1.5);
    const c = await see();
    await pad.stick(0, 0);
    must(way(a.p, b.p) > 0.8 && way(b.p, c.p) > way(a.p, b.p) * 1.3, `half the stick ${way(a.p, b.p).toFixed(1)} m, all of it ${way(b.p, c.p).toFixed(1)} m`);
    await pad.right(1, 0);
    await go(0.5);
    await pad.right(0, 0);
    must(Math.abs((await see()).yaw - c.yaw) > 0.3, 'the right stick should look about');
    await pad.hold('a', 1);
    await go(1);
    const d = await see();
    await pad.hold('a', 0);
    must(d.high > 1.5, `A held should burn the jets, ${d.high.toFixed(1)} m up`);
    await go(4);
    // up in the air: the stick flies, RT is fast
    await pad.tap('y');
    await go(0.2);
    const e = await see();
    must(e.mode === 'fly', 'Y should fly');
    await pad.stick(0, -1);
    await go(1);
    const f = await see();
    await pad.hold('rt', 1);
    await go(1);
    const g = await see();
    await pad.hold('rt', 0);
    await pad.stick(0, 0);
    must(way(f.eye, g.eye) > way(e.eye, f.eye) * 2, 'RT should fly faster');
    // the map, and back out of it
    await pad.tap('back');
    must((await see()).screen === 'machines', 'Back should open the map');
    await sleep(500); // a panel that has just opened takes no buttons yet
    await pad.tap('b');
    must((await see()).screen === '', `B should close the map, got ${(await see()).screen}`);
    // the truck
    await at(() => { __hobnail.GO.home(); __hobnail.begin(); });
    await go(0.3);
    // X uses what he looks at: beside the truck that is nothing, at the door of the cab it is the way in
    await pad.tap('x');
    await go(0.3);
    must((await see()).mode === 'walk', 'X should not get into the truck from anywhere beside it');
    await at(() => { const X = __hobnail; const a = X.truck.a; const q = X.truck.door(); X.dw.put(q[0], q[2], q[1]); X.frame(1 / 30, performance.now(), false); X.aim(...a.world([1.5, 2.45, 2])); });
    await go(0.2);
    await pad.tap('x');
    await go(1);
    const h = await see();
    must(h.mode === 'drive', 'X at the door of the cab should put him at the wheel');
    await pad.stick(0, -1);
    await go(4);
    const i = await see();
    await pad.stick(0, 0);
    must(Math.hypot(i.truck[0] - h.truck[0], i.truck[1] - h.truck[1]) > 8, 'the stick should drive it');
    // its wagon: LB asks the crane, B lets the wagon go
    await pad.hold('a', 1);
    await go(4);
    await pad.hold('a', 0);
    await pad.tap('lb');
    await go(0.2);
    const said = await at(() => [document.querySelector('.hb-hint').textContent, document.querySelector('.hb-acts').textContent].join(' '));
    must(/load/i.test(said), `LB should ask the crane, got ${said}`);
    // LT goes back, and then the right stick, pressed, looks out of the back and ahead again
    await pad.hold('lt', 1);
    await go(1.5);
    must(await at(() => __hobnail.truck.back && __hobnail.truck.speed < -0.3), 'LT should go back');
    const ahead = (await see()).yaw;
    await pad.tap('rs');
    await go(0.2);
    must(Math.cos((await see()).yaw - ahead) < 0, 'the right stick should look out of the back');
    await pad.tap('rs');
    await go(0.2);
    must(Math.cos((await see()).yaw - ahead) > 0.5, 'and ahead again');
    await pad.hold('lt', 0);
    await pad.hold('a', 1);
    await go(2);
    await pad.hold('a', 0);
    await pad.tap('b');
    must(!(await at(() => __hobnail.haul.hooked)), 'B should unhook the wagon');
    await at(() => __hobnail.frame(1 / 30, performance.now()));
    await shot('hobnail');
  },
  async 'number-merge'({ pad, at }) {
    const board = () => at(() => document.querySelector('.player__stage').textContent + __numberMerge.score);
    const before = await board();
    for (const way of ['left', 'down', 'right', 'up']) await pad.tap(way);
    await sleep(300);
    must((await board()) !== before, 'four slides should have changed the board');
  },
  async 'sliding-puzzle'({ pad, at }) {
    for (const way of ['left', 'down', 'right', 'up', 'left', 'down']) await pad.tap(way);
    must((await at(() => __slidingPuzzle.moves)) >= 2, 'the d-pad should slide tiles');
  },
  async 'four-in-a-row'({ pad, at }) {
    await pad.tap('right');
    await pad.tap('a');
    await sleep(300);
    must((await at(() => __fourInARow.G.board.flat().filter(Boolean).length)) >= 1, 'A should drop a disc');
  },
  async 'tic-tac-toe'({ pad, at }) {
    await pad.tap('a');
    await sleep(200);
    must((await at(() => __ticTacToe.G.board.filter(Boolean).length)) >= 1, 'A should play the cell with the ring');
  },
  async 'mine-field'({ pad, page, shot }) {
    await pad.tap('down');
    await pad.tap('x');
    must(await page.locator('.pad-ring:not([hidden])').count(), 'the ring should be on the board');
    await shot('mine-field');
    await pad.tap('x');
    await pad.tap('right');
    await pad.tap('a');
    must(await page.evaluate(() => __mineField.G.cells.some((c) => c.open)), 'A should dig');
  },
  async 'memory-match'({ pad, page }) {
    await sleep(1200);
    await pad.tap('a');
    await pad.tap('right');
    await pad.tap('a');
    await sleep(900);
    must((await page.evaluate(() => __memoryMatch.moves)) === 1, 'two cards turned should be one move');
  },
  async sudoku({ pad, page, at, shot }) {
    // to the first empty square, with the d-pad
    const s = await at(() => ({ at: __sudoku.selected, to: __sudoku.G.game.puzzle.findIndex((v) => !v), answer: __sudoku.G.game.solution }));
    for (let i = 0; i < Math.abs((s.to % 9) - (s.at % 9)); i++) await pad.tap(s.to % 9 > s.at % 9 ? 'right' : 'left');
    for (let i = 0; i < Math.abs(Math.floor(s.to / 9) - Math.floor(s.at / 9)); i++) await pad.tap(s.to > s.at ? 'down' : 'up');
    must((await at(() => __sudoku.selected)) === s.to, 'the d-pad should have reached the square');
    await pad.tap('a');
    must(await page.evaluate(() => document.activeElement.closest('.sd-pad')), 'A should go to the digits');
    await shot('sudoku');
    for (let i = 0; i < 8; i++) await pad.tap('left');
    const digit = s.answer[s.to];
    for (let i = 1; i < digit; i++) await pad.tap('right');
    await pad.tap('a');
    must((await at((i) => __sudoku.G.game.values[i], s.to)) === digit, `${digit} should be in the square`);
    await pad.tap('right');
    must((await at(() => __sudoku.selected)) !== s.to, 'afterwards the d-pad should move over the board again');
  },
  async 'word-guess'({ pad, page }) {
    const row = () => page.evaluate(() => __wordGuess.G.rows[0].tiles.filter((t) => t.textContent.trim() || t.dataset.letter).length);
    const none = await row();
    for (let i = 0; i < 3; i++) await pad.tap('a');
    await sleep(500);
    must((await row()) === none + 3, `A should type three letters, not ${(await row()) - none}`);
    await pad.tap('x');
    await sleep(500);
    must((await row()) === none + 2, 'X should delete one');
  },
  async chess({ pad, at, shot }) {
    // The cursor starts on the king: down to its pawn is up on the screen for White.
    await pad.tap('up');
    await pad.tap('up');
    await pad.tap('a');
    await shot('chess');
    await pad.tap('up');
    await pad.tap('up');
    await pad.tap('a');
    await sleep(300);
    const fen = await at(() => __chess.fen());
    must(/4P3/.test(fen), `e2 to e4 with the controller, but the board is ${fen}`);
  },
  async 'ace-high'({ pad, at, page }) {
    if (await at(() => window.__pad.mode === 'menu')) await pad.tap('a'); // the note for a first run
    await sleep(500);
    for (let i = 0; i < 4; i++) await pad.tap('up');
    let stacked = 0;
    for (const way of ['down', 'down', 'down', 'left', 'right', 'right']) {
      await pad.tap('a');
      stacked = await at(() => __boomtown.stack.length);
      if (stacked) break;
      await pad.tap(way);
    }
    must(stacked, `A should stack a card (the ring is on "${await page.evaluate(() => document.activeElement.textContent.slice(0, 40))}")`);
    await pad.tap('b');
    must(!(await at(() => __boomtown.stack.length)), 'B should clear the stack');
  },
  async 'brick-breaker'({ pad, at }) {
    const from = await at(() => __brickBreaker.paddleX);
    await pad.stick(0.45, 0);
    await sleep(250);
    const some = (await at(() => __brickBreaker.paddleX)) - from;
    await pad.stick(-1, 0);
    await sleep(250);
    await pad.stick(0, 0);
    const back = (await at(() => __brickBreaker.paddleX)) - from - some;
    must(some > 5 && back < -some * 1.5, `a small push should move it less than a full one: ${some}, ${back}`);
    await pad.tap('a');
    must((await at(() => __brickBreaker.state)) === 'play', 'A should launch');
  },
  async 'space-rocks'({ pad, at }) {
    const a = await at(() => __spaceRocks.ship.a ?? __spaceRocks.ship.angle);
    await pad.stick(1, 0);
    await sleep(300);
    await pad.stick(0, 0);
    must((await at(() => __spaceRocks.ship.a ?? __spaceRocks.ship.angle)) > a + 0.3, 'the stick should turn the ship');
    await pad.hold('rt');
    await sleep(300);
    must(await at(() => Math.hypot(__spaceRocks.ship.vx, __spaceRocks.ship.vy) > 10), 'RT should fly it');
    await pad.letGo();
  },
  async 'pip-roll'({ pad, at }) {
    const x = await at(() => __pipRoll.ball.x);
    await pad.stick(0.4, -0.6); // a stick that is pushed up a little must not jump
    await sleep(400);
    must((await at(() => __pipRoll.ball.x)) > x + 2, 'the stick should roll it');
    await pad.letGo();
  },
  async 'ruin-runner'({ pad, at }) {
    await pad.tap('a');
    must(await at(() => __ruinRunner.run.y > 0 || __ruinRunner.run.vy > 0), 'A should jump');
  },
  async 'copy-that'({ pad, at }) {
    const x = await at(() => __copyThat.game.targetX);
    await pad.stick(-1, 0);
    await sleep(500);
    await pad.stick(0, 0);
    must((await at(() => __copyThat.game.targetX)) < x - 20, 'the stick should aim to the left');
  },
  async eyesore({ pad, at }) {
    // No plates for a while.
    await at(() => {
      const { G } = __eyesore;
      const step = G.step;
      G.step = (input) => {
        G.rings = [];
        step(input);
      };
    });
    const turn = () => at(() => __eyesore.G.turn);
    await pad.stick(-1, 0);
    await sleep(200);
    must((await turn()) === -1, 'the stick should go left');
    await pad.stick(0.4, 0);
    await sleep(200);
    must((await turn()) > 0.1 && (await turn()) < 0.9, 'a little stick should go slowly');
    await pad.stick(0, 0);
    await sleep(200);
    must((await turn()) === 0, 'and stop in the middle');
    await pad.tap('a');
    await sleep(60);
    must(await at(() => __eyesore.G.dash > 0 || __eyesore.G.cool > 0), 'A should lunge');
  },
  async 'launch-lab'({ pad, at }) {
    const was = await at(() => __launchLab.state);
    await pad.tap('a');
    await sleep(300);
    await pad.tap('a');
    await sleep(400);
    const state = await at(() => __launchLab.state);
    must(state !== was && state !== 'menu', `two presses should launch it: ${was} to ${state}`);
  },
  async 'last-light'({ pad, at }) {
    const spot = () => at(() => [__lastLight.S.player.x, __lastLight.S.player.z]);
    const go = async (x) => {
      const a = await spot();
      const t = await at(() => __lastLight.S.time);
      await pad.stick(x, 0);
      await sleep(500);
      await pad.stick(0, 0);
      const b = await spot();
      return Math.hypot(b[0] - a[0], b[1] - a[1]) / ((await at(() => __lastLight.S.time)) - t);
    };
    const [slow, fast] = [await go(0.5), await go(-1)];
    must(slow > 0.2 && fast > slow * 1.3, `half a push should be a slow walk: ${slow.toFixed(2)}, ${fast.toFixed(2)}`);
  },
  async 'apex-circuit'({ pad, at }) {
    await at(() => __apexCircuit.warp({ at: 40, kmh: 60 }));
    for (let i = 0; i < 60 && (await at(() => __apexCircuit.state)) !== 'racing'; i++) await sleep(250);
    const speed = () => at(() => Math.hypot(__apexCircuit.car.vx, __apexCircuit.car.vz));
    await at(() => __apexCircuit.warp({ at: 40, kmh: 60 }));
    const a = await speed();
    await pad.hold('rt', 1);
    await sleep(700);
    const b = await speed();
    await pad.hold('rt', 0);
    await pad.hold('lt', 1);
    await sleep(700);
    const c = await speed();
    await pad.letGo();
    must(b > a + 0.5 && c < b - 0.5, `RT should drive and LT brake: ${[a, b, c].map((v) => v.toFixed(1))}`);
  },
  async 'fast-lane'({ pad, at }) {
    const u = () => at(() => __fastLane.run.u);
    const from = await u();
    await pad.stick(1, 0);
    await sleep(900);
    await pad.stick(0, 0);
    must(Math.abs((await u()) - from) > 0.05, 'the stick should steer');
    // The buttons for the rest, and their names on the screen.
    must((await at(() => document.querySelector('.fl-tool[data-tool="flash"] kbd').textContent)) === 'RB', 'the buttons on the screen should go by the controller');
    await at(() => {
      __fastLane.start('pinewood', { seed: 1 });
      __fastLane.empty();
      __fastLane.run.nitro = 1;
    });
    await pad.tap('a');
    await pad.tap('rb');
    await pad.tap('x');
    await pad.hold('lb', 1);
    await sleep(300);
    const did = await at(() => ({ boost: __fastLane.run.boostT > 0, smoke: __fastLane.run.smokeT > 0, flash: __fastLane.run.flashAt > 0, horn: __fastLane.run.horn }));
    await pad.letGo();
    must(Object.values(did).every(Boolean), `A nitro, X smoke, RB flash and LB horn: ${JSON.stringify(did)}`);
    await pad.tap('rs');
    await sleep(200);
    must(await at(() => __fastLane.run.sipT > 0 || __fastLane.run.drunk > 0), 'the right stick, pressed, should open a can');
  },
  async 'siege-line'({ pad, at, page, shot }) {
    // The pointer onto the button for a miner, with the stick, and a click.
    const to = await page.locator('button', { hasText: 'Miner' }).first().boundingBox();
    await point(page, pad, to.x + to.width / 2, to.y + to.height / 2);
    await shot('siege-line');
    const gold = await at(() => __siegeLine.sides[0].queue.length);
    await pad.tap('a');
    must((await at(() => __siegeLine.sides[0].queue.length)) > gold, 'a click should train a miner');
  },
  async trundlers({ pad, page }) {
    const on = () => page.evaluate(() => [...document.querySelectorAll('.tr-skill')].findIndex((b) => b.classList.contains('is-selected')));
    await pad.tap('rb');
    const a = await on();
    await pad.tap('rb');
    must((await on()) === a + 1, `RB should pick the next job: ${a}, ${await on()}`);
  },
  async swarmbreak({ pad, at, page, shot }) {
    await at(() => __swarm.start('campaign', 0));
    await sleep(300);
    await pad.tap('rb');
    must(await at(() => __swarm.game.build), 'RB should pick a tower to build');
    const c = await at(() => {
      const spot = __swarm.spot(__swarm.game.build);
      return __swarm.toClient((spot.c + 0.5) * 48, (spot.r + 0.5) * 48);
    });
    await point(page, pad, c.x, c.y);
    await shot('swarmbreak');
    await pad.tap('a');
    must((await at(() => __swarm.game.towers.length)) >= 1, 'A should build it there');
  },
  async throughput({ pad, at, page, shot }) {
    // Every town is another one, so this needs one that stays the same. Low graphics: there is no graphics chip here.
    await at(() => {
      const G = window.__throughput;
      G.open(WorkGames.throughput.createCity({ map: 'coast', seed: 4 }, G.hooks));
      G.enter(G.city);
      G.city.granted = 900000;
      G.setSpeed(0);
      G.perf.reset(1);
      G.tools.look({ x: 0, y: 100, span: 1350, yaw: 0, pitch: 60 });
    });
    await sleep(400);
    const ends = await at(() => [[-150, 100], [150, 100]].map(([x, y]) => window.__throughput.view.project(x, y, 0)).map((p) => [p.x, p.y]));
    // Hold A and drag: that is a road.
    const roads = () => at(() => Object.keys(__throughput.city.plan.s).length);
    const before = await roads();
    await point(page, pad, ...ends[0]);
    await pad.hold('a');
    await point(page, pad, ...ends[1]);
    await pad.hold('a', 0);
    await sleep(300);
    await shot('throughput');
    must((await roads()) > before, 'holding A and moving should draw a road');
    await pad.tap('y');
    must((await roads()) === before, 'Y should undo it');
  },
  async 'atom-works'({ pad, page, at }) {
    if (await at(() => window.__pad.mode === 'menu')) await pad.tap('a');
    await sleep(500);
    await point(page, pad, 420, 300);
    must(await page.locator('.pad-pointer:not([hidden])').count(), 'there should be a pointer');
  },
  async brinkhold({ pad, page }) {
    await point(page, pad, 300, 300);
    await pad.hold('lt');
    await sleep(300);
    await pad.letGo();
    await pad.tap('x');
    must(await page.evaluate(() => /dig/i.test(document.querySelector('.player__stage').textContent)), 'X should pick up the spade');
  },
  async 'paddle-ball'({ page, pad, at, shot }) {
    const me = await at(() => ({ ...__paddleBall.match.players[0] }));
    await pad.stick(0, 1);
    await sleep(500);
    await pad.stick(0, 0);
    const now = await at(() => ({ ...__paddleBall.match.players[0] }));
    must(Math.hypot(now.x - me.x, now.y - me.y) > 0.2, 'the stick should move the player');
    await shot('paddle-ball');
    void page;
  },
  async blackseam({ pad, at, shot }) {
    const P = () => at(() => ({ a: __blackseam.sim.player.angle, x: __blackseam.sim.player.x, y: __blackseam.sim.player.y, ammo: JSON.stringify(__blackseam.sim.player.ammo), pitch: __blackseam.sim.player.pitch }));
    const a = await P();
    await pad.right(1, 0);
    await sleep(400);
    await pad.right(0, 0);
    const b = await P();
    must(Math.abs(b.a - a.a) > 0.4, `the right stick should turn: ${a.a} to ${b.a}`);
    await pad.stick(0, -1);
    await sleep(500);
    await pad.stick(0, 0);
    const c = await P();
    must(Math.hypot(c.x - b.x, c.y - b.y) > 0.4, 'the left stick should walk');
    await pad.hold('rt');
    await sleep(300);
    await shot('blackseam');
    await pad.letGo();
    must((await P()).ammo !== c.ammo, 'RT should fire');
  },
  async contrail({ pad, at, shot }) {
    await at(() => (__contrail.seedDice(5), __contrail.fly('sweep', 1, null, 'flatlands')));
    for (let i = 0; i < 80 && (await at(() => __contrail.state)) !== 'flying'; i++) await sleep(250);
    const nose = () => at(() => ({ yaw: Math.atan2(__contrail.player.fwd.x, __contrail.player.fwd.z), up: __contrail.player.fwd.y, y: __contrail.player.pos.y }));
    const turnOf = async (x, y, secs) => {
      const a = await nose();
      await pad.stick(x, y);
      await at((s) => __contrail.simulate(s, { auto: false }), secs);
      await pad.stick(0, 0);
      const b = await nose();
      let d = a.yaw - b.yaw; // to the right is a smaller yaw
      d = Math.atan2(Math.sin(d), Math.cos(d));
      return { turned: d, climbed: b.up - a.up, dropped: a.y - b.y, up: b.up };
    };
    const level = await turnOf(0, 0, 1);
    must(Math.abs(level.turned) < 0.05 && Math.abs(level.climbed) < 0.08, `with the stick in the middle it should fly straight on: ${JSON.stringify(level)}`);
    const half = await turnOf(0.5, 0, 1.2);
    await turnOf(0, 0, 1.5);
    const full = await turnOf(1, 0, 1.2);
    must(half.turned > 0.1 && full.turned > half.turned * 1.15, 'a harder push should turn harder');
    must(Math.abs(full.climbed) < 0.35, `a turn should keep its height: ${full.climbed}`);
    await turnOf(0, 0, 1.5);
    const pull = await turnOf(0, 1, 1.5);
    must(pull.climbed > 0.2, `pulling the stick back should climb: ${JSON.stringify(pull)}`);
    await sleep(300);
    await shot('contrail');
  },
  async 'hock-and-hoof'({ pad, at, page, shot }) {
    await at(() => {
      const G = __hockAndHoof;
      G.loop.stop(); // the software renderer is slow: the test moves time on itself
      G.practice();
    });
    await page.waitForSelector('.kit-overlay:not([hidden]) .btn--primary');
    await sleep(500);
    for (let i = 0; i < 4 && (await at(() => __hockAndHoof.mode)) !== 'ride'; i++) {
      await pad.tap('a');
      await sleep(600);
    }
    must((await at(() => __hockAndHoof.mode)) === 'ride', 'A should start the ride');
    const go = (secs) => at((s) => { for (let t = 0; t < s; t += 1 / 60) __hockAndHoof.step(1 / 60, false); }, secs);
    await pad.tap('a');
    await pad.tap('a');
    must((await at(() => __hockAndHoof.rider.gait)) === 2, 'two presses of A should be a trot');
    await go(2);
    const head = () => at(() => __hockAndHoof.view.horse.at.heading);
    const a = await head();
    await pad.stick(-1, 0);
    await go(1.5);
    await pad.stick(0, 0);
    const b = await head();
    must(b > a + 0.2, `the stick to the left should turn the horse to the left: ${a} to ${b}`);
    await at(() => { __hockAndHoof.G.say('x', __hockAndHoof.G.key('↑'), __hockAndHoof.G.key('E')); __hockAndHoof.view.frame(1 / 60); });
    must(/A\s*RT/.test(await page.locator('.hh-hint').textContent()), `the hints should name the buttons: ${await page.locator('.hh-hint').textContent()}`);
    await shot('hock-and-hoof');
    await pad.tap('b');
    must((await at(() => __hockAndHoof.rider.gait)) === 1, 'B should slow it to a walk');
  },
  async rally({ pad, at }) {
    for (let i = 0; i < 60 && (await at(() => __rally.mode)) !== 'drive'; i++) await sleep(200);
    await pad.hold('rt', 0.8);
    await pad.stick(0.6, 0);
    await sleep(400);
    const raw = await at(() => ({ ...__rally.raw }));
    await pad.letGo();
    must(raw.analog && near(raw.throttle, 0.8, 0.01) && raw.steer < -0.3, `it should have the stick and the trigger as they are: ${JSON.stringify(raw)}`);
    await pad.tap('start', { frames: 8 });
    await sleep(300);
    must((await at(() => __rally.mode)) === 'paused', 'Start should pause');
  },
};

/** Move the pointer to a place with the stick, as a person would: quickly at first, then carefully. */
async function point(page, pad, x, y) {
  await page.evaluate(async ({ x, y }) => {
    const p = window.__pad.pointer;
    const axes = window.__fake[0].axes;
    for (let i = 0; i < 400; i++) {
      const [dx, dy] = [x - p.x, y - p.y];
      const far = Math.hypot(dx, dy);
      if (far < 4) break;
      const push = far > 160 ? 1 : far > 40 ? 0.5 : 0.26;
      [axes[0], axes[1]] = [(dx / far) * push, (dy / far) * push];
      await window.__frames(1);
    }
    axes[0] = axes[1] = 0;
    await window.__frames(2);
  }, { x, y });
  const p = await page.evaluate(() => [window.__pad.pointer.x, window.__pad.pointer.y]);
  must(Math.hypot(p[0] - x, p[1] - y) < 14, `the pointer should be at ${x},${y} and is at ${p}`);
  void pad;
}

const words = process.argv.slice(2);
const all = Object.keys(CHECKS).filter((id) => !words.length || words.includes(id));
const HEAVY = ['contrail', 'apex-circuit', 'fast-lane', 'rally'];
const lanes = [[], [], [], []];
all.filter((id) => HEAVY.includes(id)).forEach((id, i) => lanes[i % 4].push(id));
all.filter((id) => !HEAVY.includes(id)).forEach((id, i) => lanes[i % 4].push(id));

Promise.all(
  lanes.map(
    (ids, lane) =>
      ids.length &&
      run(`pad-controls-${lane + 1}`, async (page, { shot }) => {
        const bad = [];
        for (const id of ids) {
          try {
            await page.evaluate(() => localStorage.clear());
            await page.evaluate((id) => (location.hash = `/play/${id}`), id);
            await page.waitForFunction(() => document.querySelector('.kit-overlay:not([hidden]) button, .sb-menu button'), null, { timeout: 60000 });
            const pad = await plug(page);
            await sleep(500);
            if (id !== 'hock-and-hoof' && id !== 'contrail' && id !== 'swarmbreak') {
              for (let i = 0; i < 6 && (await page.evaluate(() => window.__pad.mode === 'menu' || !!document.querySelector('.kit-overlay:not([hidden])'))); i++) {
                await sleep(400);
                await pad.tap('a');
                await sleep(300);
              }
            } else await pad.tap('up');
            await CHECKS[id]({ page, pad, at: (fn, arg) => page.evaluate(fn, arg), shot: () => shot(id) });
            await pad.letGo();
            console.log(`${id.padEnd(15)} ok`);
          } catch (error) {
            bad.push(`${id}: ${error.message.split('\n')[0]}`);
            console.log(`${id.padEnd(15)} WRONG: ${error.message.split('\n').slice(0, 3).join(' ')}`);
            await shot(`${id}-wrong`);
          }
          await page.evaluate(() => (location.hash = '/'));
          await page.waitForSelector('.hero');
        }
        if (bad.length) throw new Error(bad.join('\n'));
      }, { viewport: { width: 960, height: 640 }, query: '?debug', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }),
  ),
);
