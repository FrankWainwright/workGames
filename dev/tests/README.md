# Regression tests

These are browser tests for development only. Playing the games never needs any of this, and nothing in `index.html` loads it.

Each test opens `index.html` straight from disk in headless Chromium, the same way players open it. It plays or pokes one game and fails on any of these:

- a console error;
- a page error;
- an outside network request;
- a thrown check.

## Run

You need Node 18+ and Playwright with its Chromium:

```
npm install --no-save playwright
npx playwright install chromium
node dev/tests/run-all.cjs --changed    # what this branch can affect (use this before a PR)
node dev/tests/run-all.cjs --changed --list   # just say which tests that is, and why
node dev/tests/run-all.cjs              # everything (about 25 minutes)
node dev/tests/run-all.cjs atom lab     # only files with "atom" or "lab" in the name
node dev/tests/t-atom-works-puzzles.cjs # one test
```

`--changed` compares the branch with `origin/main`, counting uncommitted and new files too:

- **A game's files** run that game's tests plus the menu smoke tests (`t-all-games`, `t-home`, `t-skins`, `t-template`) and, for that game only, the controller tests.
- **A game with two looks** runs `t-looks` as well.
- **A test file** runs that test.
- **`games/registry.js` or a cover** runs the smoke tests.
- **A shared helper other than the kit** (such as `games/_shared/gif.js`) runs the tests of the games that load it.
- **The viewer pages in `dev/viewer/`** run the tests named after them.
- **Docs, the generators in `dev/art/`, `dev/covers/` and `dev/models/`, the design pages in `dev/mockups/`, and `standalone/`** run nothing. `standalone/hobnail` has tests of its own, listed in its README.
- **Anything shared by every game** runs the whole suite: `src/`, `index.html`, `kit.js`, `vendor/` or `harness.cjs`.

Games live in their own folders and only one is mounted at a time, so a change to one game can't break another.

`npm install` here only downloads Playwright into `node_modules/`, which git ignores. It changes nothing in the game.

Screenshots go to `dev/tests/shots/`, which git also ignores. A failing test saves `<name>-FAILED.png`. Look at the screenshots after a UI change: a test can pass and still look wrong.

## What's here

| File | Covers |
| --- | --- |
| `harness.cjs` | Shared `run(name, fn, options)` helper plus `sleep()` |
| `run-all.cjs` | Runs the `t-*.cjs` tests (all, by name, or `--changed`) and prints a pass/fail table |
| `atom-works-solutions.cjs` | A reference solution for each of the 25 puzzles in The Shipyards |
| `boomtown-bot.cjs` | Scripted players for Boomtown (random, careless, sensible, expert). Run it by itself to see how often each one wins; `t-ace-high-rules.cjs` uses it to check the balance |
| `t-ace-high*.cjs` | Boomtown (once called Ace High): the rules and balance in Node, a run played through the page, and the flight and every screen at five window sizes |
| `t-all-games.cjs`, `t-home.cjs`, `t-template.cjs` | The menu, and every game mounting and unmounting cleanly |
| `pad.cjs` | A game controller made of nothing, for the tests: `plug(page)`, then `tap('a')`, `stick(1, 0)` and so on; and `lost(page)`, the buttons of a panel that the ring can't get to |
| `t-pad.cjs` | The controller in the menu (all five styles), back to keys and mouse, pulled out in the middle of a game, two at once, a worn stick, and the questions for one that the browser doesn't know. `node dev/tests/t-pad.cjs worn` runs one part |
| `t-pad-games.cjs` | Every game with nothing but a controller: reach every button of its panels, start it, play about, pause it, leave. `node dev/tests/t-pad-games.cjs snake -v` runs one and prints its panels |
| `t-pad-controls.cjs` | What the sticks and buttons do in the games: does the jet turn harder with a harder push, does A take the chess piece. `node dev/tests/t-pad-controls.cjs contrail` runs one |
| `t-skins.cjs` | The menu styles: the Style picker, every game reachable and playable in each style, search, each style's own controls, phone width |
| `t-atom-works-*.cjs` | The Shipyards (once called Atom Works): every puzzle solved in the sim, the editor UI, repeat and wait, ghosts and the palette, solution slots, GIF export, hull shapes, the ship log, zooming and old saves |
| `t-looks.cjs` | Every game with two looks (`kit.looks`): the default, switching, remembering, nothing left behind on leaving, and the same seeded round played in both. `node dev/tests/t-looks.cjs snake` runs one game |
| `t-chess*.cjs` | Chess: the rules, the six levels and every puzzle in Node, then the page: a game with mouse and keyboard, clocks, the review, the puzzles, giving up on 3D, a phone |
| `t-contrail*.cjs` | Contrail: flight, combat and every contract won on the autopilot (`t-contrail`); every terrain, its water, roads and woods, and contracts over hard ground (`-terrain`); the town planner in Node on made-up land (`-city`); and the towns in the game: dry, solid, seen from afar, roads that stop at the gates, the harbour, and the mission generator (`-towns`) |
| `t-gif-encoder.cjs` | The shared GIF encoder: Chromium decodes back exactly the frames that went in |
| `t-hock-and-hoof-rules.cjs` | Hock and Hoof's rules in Node: the figures join up, tests differ, marks are fair, a better rider scores more, no horse goes through the fence, schooling can be felt. `node dev/tests/hock-rider.cjs [tests] [grade]` prints the marks by horse, help and skill |
| `t-hock-and-hoof-courses.cjs` | Hock and Hoof's show jumping in Node: every course fits in the ring and can be ridden, better riding and better horses get fewer faults, stops always lead on, nobody jumps a fence by turning past it. `node dev/tests/hock-jumper.cjs [courses] [level]` prints the faults by horse and skill |
| `t-hock-and-hoof-jumping.cjs` | Hock and Hoof's show jumping in the browser: a course jumped with the keys, poles that fall and are put back, the marks on the sand, the sheet and what is saved |
| `t-hock-and-hoof-design.cjs` | Courses the player lays out, in Node: what counts as ridable gets ridden, what does not says why, fences stay in the ring, and codes bring back the same course |
| `t-hock-and-hoof-board.cjs` | The drawing board in the browser: dragging and turning fences with the mouse and keys, riding the course, keeping it, codes, and a phone |
| `t-hock-and-hoof-music.cjs` | Riding to music in Node: every ride fits its tune and its horse, hooves land on the beat, all notes are in key, better hands score more, hammering on the keys does not pay. `node dev/tests/hock-dancer.cjs [rides] [level]` prints scores by horse and skill |
| `t-hock-and-hoof-dance.cjs` | Riding to music in the browser: with the keys, the band joining in and leaving, pausing, a job of the yard, a class at a show, and a phone both ways up |
| `t-hock-and-hoof-yard.cjs` | The yard's rules in Node: days, jobs, ageing, retiring, shows and prizes, and how fast a poor, fair and good player gets on. `node dev/tests/hock-yard.cjs [yards] [days] [adopt]` prints it |
| `t-hock-and-hoof-trails.cjs` | The trails in Node: slopes, bends, jumps, the ford, the sea and everything to see are fair, everything in the notebook can be found somewhere, and the worst rider on the least willing horse still gets home. `node dev/tests/hock-hacker.cjs [trail] [rides]` prints the rides by horse and skill |
| `t-hock-and-hoof-riding-out.cjs` | Riding out in the browser: looking at things, the notebook, the brook, the sheet, the same as a job of the yard, the beach and the down, picking a trail, and a phone |
| `t-hock-and-hoof-grooming.cjs` | Grooming in Node: what each brush does, how a horse shows what it likes, and that a clean horse takes less time. `node dev/tests/hock-groomer.cjs [horses]` prints times and quality |
| `t-hock-and-hoof-brushes.cjs` | Grooming in the browser: with the mouse, as a job, as the turnout class of a show, and on a phone |
| `t-hock-and-hoof-chase.cjs` | The Chase in Node, in three parts (`land`, `rides`, `places`): no track is too steep or stands in the way of a place, every place, shoe and jump can be reached, and any horse gets home from anywhere. `node dev/tests/hock-roamer.cjs` rides about in it |
| `t-hock-and-hoof-roaming.cjs` | The Chase in the browser: leaving the track, the map, finding a place, a lost shoe and a jump, going home, the same as a job of the yard, and a phone |
| `t-hock-and-hoof-care.cjs` | Combing and shoeing in Node: knots come out from the tips up, every foot can be shod well, carelessness costs a little, and what the yard keeps of both. `node dev/tests/hock-comber.cjs [tangle]` and `node dev/tests/hock-smith.cjs` print times and quality by skill |
| `t-hock-and-hoof-hands.cjs` | Combing and shoeing in the browser: with the mouse, in practice, as jobs, and on a phone |
| `t-hock-and-hoof-adoption.cjs` | Horses to adopt, in Node: who is listed and for how long, that each fits its past, where it goes, and what it does to the balance |
| `t-hock-and-hoof-paddock.cjs` | Adopting in the browser: the list, one horse close by, a new name, the field and a stall, and a phone |
| `t-hock-and-hoof-cross-rules.cjs` | Cross-country in Node, in three parts (`courses`, `riders`, `wind`): courses can be ridden, the time can be kept, and better riders get better marks. `node dev/tests/hock-crosser.cjs [courses] [level]` prints them |
| `t-hock-and-hoof-cross.cjs` | Cross-country in the browser: flags and fences, the clock, the map, the sheet and the yard |
| `t-hock-and-hoof-chores.cjs` | Mucking out and the feed room in Node: every bed can be cleared with a forkful to spare, every card has an answer, taking care pays, and small jobs are free once a day |
| `t-hock-and-hoof-stalls.cjs` | Mucking out and the feed room in the browser: with the mouse and keys, as jobs, and on a phone |
| `t-hock-and-hoof-turnout.cjs` | Plaiting and clipping in Node: even hands make even plaits, a closed line makes a pattern, and what a judge thinks of both. `node dev/tests/hock-plaiter.cjs [horses]` and `node dev/tests/hock-clipper.cjs [horses]` print times and quality |
| `t-hock-and-hoof-salon.cjs` | Plaiting and clipping in the browser: with the mouse, what stays on the horse, a turnout class, and a phone |
| `t-hock-and-hoof-teaching.cjs` | Leading a youngster and teaching tricks in Node: better hands do better, everything in the ring can be met, a horse repeats what it was rewarded for, and what the yard keeps. `node dev/tests/hock-leader.cjs [horses]` and `node dev/tests/hock-trainer.cjs [horses]` print how it goes by skill |
| `t-hock-and-hoof-lessons.cjs` | Leading and tricks in the browser: with the keys and buttons, as jobs, a trick learnt and asked for, and a phone |
| `t-hock-and-hoof-trust.cjs` | Winning a foal's trust in Node: every foal warns before it goes, reading it well is quicker and better, and everybody gets there. `node dev/tests/hock-friend.cjs [goes]` prints how it goes by foal and skill |
| `t-hock-and-hoof-friends.cjs` | Winning a foal's trust in the browser: with the keys from the yard, following, practice, and a phone |
| `t-hock-and-hoof-family.cjs` | Breeding in Node: colours come out as often as the odds say, what foals inherit, growing up, stalls and the field, and that there is always a horse to ride |
| `t-hock-and-hoof-foals.cjs` | Breeding in the browser: a pair, the birth and the name, four years on, the coat book, a horse looking for a home, and a phone |
| `t-hock-and-hoof-sizes.cjs` | The yard's pages in eleven sizes of window: nothing covers anything else, and every button is on the screen. Add `list` to print every fault |
| `t-hock-and-hoof-stable.cjs` | The yard in the browser: a job from start to finish, the end of a day, a whole show with prizes, retiring a horse, saving, and a phone |
| `t-hock-and-hoof.cjs` | Hock and Hoof in the browser: a whole test ridden with the keys, the judge's sheet, saving, riding free, the cameras, pausing, and a phone both ways up |
| `t-library.cjs` | The asset library in Node: the same seed gives the same dice, noise, textures, props and particles; meshes are sound and face outward; props stand on the ground; textures tile without a seam; palettes are readable; every font has its stylesheet and licence; and `INDEX.md` lists everything there is and nothing that isn't. Then in the browser: `L.load` and `L.font` inside the app, and the gallery (`dev/viewer/library.html`) with a tile for everything, all drawn |
| `t-horse-moves.cjs` | The horse kit in Node: every gait at five ages (hooves reach the ground, stay put and stay out of it), changes of gait, turns, bumps, clearing fences, refusing, grazing, and coats inherited as often as the odds say |
| `t-horse-viewer.cjs` | The horse viewer in the browser: every movement, age, outfit, coat and view paints a horse, the family view and its odds, the keys, and four window widths |
| `t-rally-physics.cjs` | Rally's driving in Node: sprint, braking and cornering on every surface against ranges for a real car, locked wheels, flicks, the handbrake, every brake setting on every surface, how small a circle a held key makes with every grip setting, how far short and long presses turn the steering wheel, pulling away, landings, the ground, when a pace note turns red, and a scripted driver on the three first roads, in the dry and in the rain, also one who only brakes when the note is red. `node dev/tests/rally-bench.cjs [surface]` prints the measurements, and `node dev/tests/rally-driver.cjs [loop or mixed] [surface] [skill] [steering help] [pedal help] [brakes] [grip] [weather] [heed] [handling]` prints a lap |
| `t-rally-feel.cjs` | Rally's five kinds of handling and its country roads, in Node: Real is still the car as it was built, every step is slower and has less grip than the one before, no handling turns the car over, a tap stays a tap, the roads lean where the notes say so and have no cliffs, and a scripted driver gets round all six roads with each handling. About a minute on four cores. `node dev/tests/rally-feels.cjs` prints the measurements, and `rally-feels.cjs laps [road …]` laps |
| `t-rally-contact.cjs` | Rally's tyres on bumps, in Node: one wheel over a plank and holes against the geometry of a round wheel, the recorder against a made-up car, washboard at three speeds, landings, and the scripted driver on the rough road. `node dev/tests/rally-contact.cjs [km/h] [surface or built]` prints every tyre in every section |
| `t-rally.cjs` | Rally in the browser: menus, keys, a simulated gamepad, the five kinds of handling, every surface, the clock, a marked spot, the workshop, the finish, the rough road (is it drawn where the tyres find it?) with its table, and the sound level |
| `t-rally-weather.cjs` | Rally's weather and its real picture in the browser: all five kinds on the three first roads, wet ground and lap times in the rain, the three pictures drive the same, five paints, a PC that is too old for the real picture, and a recording made in the rain. It draws without a graphics chip, so `roads`, `menu` or `old` after its name runs one part |
| `t-rally-cockpit.cjs` | Rally from the driver's seat, in the browser: the inside in all five kinds of weather, the display against the car's speed and gear, hands that stay on the wheel from lock to lock and never cover the road, gear lever, handbrake, wipers and mirror, the same drive as from outside, and the plain picture's cockpit. `weather`, `hands` or `plain` runs one part |
| `t-rally-tape.cjs` | Rally's recordings: a drive with keys, half presses, resets and changed settings is recorded in the browser, saved, and driven again in Node from the file alone, to within a millimetre. `node dev/tests/rally-tape.cjs <file>` reads a recording that somebody sends: how fast the PC drew it, every big slide, the seconds before each marked moment, and what the car would do with other settings |
| `t-full-slew-rules.cjs` | Full Slew's rules in Node: the circuits join up and keep clear of themselves both ways round, taps stay tidy and held turns slew, no trick (weaving, leaning on the rail) beats driving, Mach 1 only with the boost, every leap at five speeds, the same drive at 60 and 144 frames a second, no car better than the others, slams, the flying lap and its grid, cups and what they open, the ghost, changing keys, the character of every rival and whether the advice against them works, and races at every level. Words pick checks and circuits: `… races beats rime`, `… rivals`. `node dev/tests/full-slew-driver.cjs [races] [circuit] [skill]` prints laps, crashes and places for a poor, fair and good driver on the keys |
| `t-full-slew.cjs` | Full Slew in the browser: every page of the menus in two sizes of window, with keys and a simulated gamepad; a cup from the last place on the grid to the prize, left halfway and carried on; a Grand Prix with its flying lap; Practice with the ghost; a single race; the names and warnings of the rivals; pausing, changing keys and driving with them, sound, saves, and a save from before there were cups |
| `t-full-slew-places.cjs` | Full Slew's eight circuits and eight cars on screen: no scenery in the road either way round, no car through the rail, every camera, Low graphics. Names of circuits run only those |
| `t-fast-lane-extras.cjs` | Fast Lane's rides, pickups, nitro, armour, stilt lorries, lights, horn, smoke, drink and turning speed. The rules are measured in both looks and have to agree to the last number; then what a drink and a smoke do to the picture, in real time |
| `t-hobnail-rules.cjs` | Hobnail's rules in Node: the simple versions of the models for far away (`simple`), the settings of the picture (`picture`), every joint keeps to its travel, no foot slides and no leg is too short on the paths they walk, a dwarf stays on nine machines while they move, ladders, falling, the jets and the line gun, the ropeway, the truck, going back with one trailer and with two (`back`: with the help it never folds up, by hand it does and can be caught, and the line on the ground is where it goes), its inside (`home`: in by the steps, 53 things within reach and where the model has them, seats, tea, doors that shut before it drives, no way through the walls), the whole world for half an hour, the towns (no piece or small thing on a road, in the water or in another one, and everybody who walks there has a way round all of it), 25 minutes of flying boats, trucks and giants that must not touch a building or get stuck, a quarter of an hour of work in the wood (no hand slides on its bough, cranes reach their logs, nobody treads on anything, no log is lost), and the supply chain: every link gets work, stocks survive saving, and without logs everything after the saw runs dry; the crane of the wagon gets to every heap, workshop and landing from both sides, every step of a job survives saving, and a scripted driver (`hobnail-driver.cjs`, which also prints how long a job takes) does all seven jobs. The railway (`rail`, `aboard`, `ferry`), the places to find with their cable car and the logbook (`finds`), the Long Mile (`mile`: clear of everything below her, hinges within their travel, the clock, and her lift takes him up), and storms, geysers and what people say (`weather`). `grip`: how heavy the truck is, that roads are quicker than the country, where soft ground lies and that it never holds the truck for good (`hobnail-truck.cjs` prints the table). `touch`: tracks and wheels stand still on the ground they roll over, every railing stops him, every flight of stairs carries him, and a track takes him along. `turns`: cranes work slowly and clear of their machine; `walls`: nothing pushes him nowhere. Words pick parts: `grip touch turns walls joints walk ride up rope rail aboard ferry drive world towns finds mile weather wood chain haul jobs jobs2 boats` |
| `t-hobnail.cjs` | Hobnail in the browser, three pages at a time: the page Graphics, where every switch has to change the picture or take work away, and its speed test (`graphics`), on foot, under and aboard a giant, flying, the line gun and pausing (`foot`), into the truck by its steps, forward to the seat, driving, out by its door again, and the forest tram (`truck`), reversing with the wagon, the view out of the back and the three ways to steer it (`back`), the inside of the truck: everything in it worked with E (`camper`), sitting, sleeping and coming back to it, also in small windows (`evening`), a job from the first load of iron to the finished part, with the crane, the pages Jobs and Map (`cargo`), handing it over in the sea at the Sleeper's boot after the game was left and opened again, and what is written on the picture in four sizes of window (`landing`), every town with people who walk and a ride on a flying boat (`towns`), the two machines of the wood, what they say they carry, and the page Jobs (`work`), the machine yard and what is saved (`yard`), a trip by train with the truck, the freighter and the logbook (`train`), every kind of storm, the northern lights and somebody who speaks (`sky`), and three sizes of window (`small`) |
| `t-eyesore-rules.cjs` | Eyesore's rules in Node: every ring of every eye at every temper can be got through from wherever the last one left you, plates land on the beat, better hands last longer, hammering the lunge does not pay, and Sleepless goes on. Words pick parts: `fair basics hands tricks sleepless` |
| `t-eyesore.cjs` | Eyesore in the browser, on four pages at once: the menu, keys, mouse, saves and settings (`play`), the full picture in six eyes, how often it flashes and a lost graphics chip (`look`), seven sizes of window and two thumbs (`sizes`), and how loud every tune and noise is (`sound`) |
| `eyesore-player.cjs` | The scripted players those use. `node dev/tests/eyesore-player.cjs [runs] [temper] [all]` prints how often a poor, fair and good one makes each eye blink |
| `t-fast-lane-shapes.cjs` | Fast Lane in ten shapes of window, from 32:9 to a phone held upright, with every ride and both looks: nothing off the screen, nothing over the mirror or the speed, the bonnet out of the way of the road, enough road in view. `comic` or `classic` runs one look |
| `t-fast-lane-keys.cjs` | Fast Lane's keys (changing, swapping, refusing, saving), the radio stations as notes, the ink and speed lines, and what the mouse can work in the cockpit. `rules`, `comic` or `classic` runs one part |
| `t-last-light.cjs` | Last Light in the browser: the menu and settings, a run in each world, upgrades, winning, losing, the Climb, phone, no WebGL |
| `t-paddle-ball*.cjs` | Paddle Ball: the tennis rules, the serve and the balance of each level in Node, then both games (Classic and Centre Court) through their keys and menus |
| `t-last-light-sim.cjs` | Last Light's rules in Node: maps can be crossed, every weapon works, each world can be won, circling loses |
| `last-light-pilot.cjs` | The bot those runs use. On its own it plays any world a few times and prints how it went, for tuning |
| `t-random-lab*.cjs` | Random Orders in The Shipyards: validity across 1,566 settings and all three kinds of supplies (raw materials can always be refined into the target), old codes unchanged, the same puzzle in the browser and in Node, a raw-materials puzzle solved, inputs near the target, pan and zoom |
| other `t-*.cjs` | One or two per game, named after it |

The Shipyards and some other games expose test hooks (for example `window.__atomWorks`) only when the URL has `?debug`. Tests pass `{ query: '?debug' }` to use them.

After you change puzzles in The Shipyards, or its simulator, run `t-atom-works-puzzles.cjs`. It fails if any puzzle stops being solvable by its reference solution.
