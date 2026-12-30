// Hobnail: a tiny dwarf on a planet of enormous machines.
//
// This file is the shell: loading, the menus, flying, being a dwarf, driving, the cameras, keys, readouts and what is saved.
// The rest, rules first (no page code, so they also run in Node; load them in this order):
//   joints.js   hinges, legs, pistons and ropes of a machine       models/   the machines and the dwarves (generated)
//   places.js   what is where on the map                           life.js   where every machine goes, and how it walks
//   land.js     the ground, 16 by 16 km of it (its heights are in land-data.js, which is generated)
//   chain.js    who needs what and who brings it                   work.js   how it is cut, lifted, carried and put down
//   haul.js     what the player carries, for whom, and the crane   route.js  the way there
//   solid.js    what a machine is to the touch                     walk.js   the dwarf: feet, ladders, line, thrusters
//   drive.js    the camper truck                              towns.js  what stands in the towns, and who walks there
//   rail.js, trains.js   the Hoop                             finds.js  places to find, and the logbook
// And drawing:
//   look.js     air, light, lines, materials                       ground.js, country.js, water.js   land, what stands on it, sea
//   models.js   unpacks a model        dwarf.js  poses a dwarf      fx.js     dust, flakes, flames       sound.js
//   crowd.js    walkers and birds        track.js    the rails          air.js     what hangs in the air
//   yard.js     the machine yard: every joint on a slider
WorkGames.registerGame('hobnail', {
  async mount(root, { signal, storage, exit }) {
    const { kit, h } = WorkGames, at = 'games/hobnail/', THREE_ = () => window.THREE;
    const DEBUG = /[?&]debug\b/.test(location.search), H = (globalThis.Hobnail = globalThis.Hobnail || {}); H.debug = DEBUG;
    const { sin, cos, tan, atan2, asin, hypot, exp, min, max, abs, round, floor, ceil, PI } = Math, clamp = (v, a, b) => min(b, max(a, v)), wrap = (a) => atan2(sin(a), cos(a)), calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const own = (...names) => names.reduce((p, n) => p.then(() => kit.script(`${at}${n}.js`)), Promise.resolve());
    const MACHINES = ['cloudwader', 'basker', 'graveyard', 'millstone', 'lamplighter', 'halfmoon', 'longshanks', 'plumbline', 'ropewalk', 'sleeper', 'gannet', 'skimmer', 'hauler', 'tick', 'mudlark', 'skillet', 'fiddler', 'dawdle', 'longhorn', 'whipsaw', 'drover', 'coach', 'ferry', 'boxwagon', 'flaskwagon', 'dray', 'burrow'], BUILT = ['halt', 'upfoot', 'climber', 'upstop', 'elder', 'hulk', 'ear', 'bit', 'terracea', 'terraceb', 'moot', 'market', 'depot', 'works', 'windmill', 'beacon', 'pier', 'logs', 'felled', 'stock', 'stage', 'bough', 'slip'], WALK = ['porter', 'longjohn', 'folk1', 'folk2', 'folk3', 'folk4', 'folk5'], THINGS = ['crates', 'kegs', 'cargo', 'reel', 'pipes', 'bench', 'barrow', 'garden', 'kiosk', 'tank', 'fence', 'pad', 'log', 'boards', 'pigs', 'ore', 'lifter', 'bearing', 'drum', 'lens', 'ram', 'rib', 'pump', 'gyro'], ALL = [...MACHINES, ...BUILT, ...WALK, ...THINGS], SUITS = { visor: 'Long visor', plated: 'Plated', driller: 'Heavy driller', snow: 'Orange' };
    const prefs = { suit: 'visor', sound: 'on', graphics: 'auto', shake: 'on', hints: true, cam: 1, ...storage.get('prefs', {}) }; if (!SUITS[prefs.suit]) prefs.suit = 'visor'; const save = () => storage.set('prefs', prefs);

    // ================================================================ the page, and loading
    root.classList.add('hb');
    const canvas = h('canvas', { class: 'hb-canvas' }), bar = h('i'), what = h('p', {}, 'Waking the machines'), loading = h('div', { class: 'hb-load' }, h('h2', {}, 'Hobnail'), what, h('div', { class: 'hb-load__bar' }, bar)); root.append(canvas, loading);
    const STEPS = 7 + ALL.length * 2 + 4; let done = 0; const tick = (text) => { done++; bar.style.width = `${min(100, (done / STEPS) * 100)}%`; if (text) what.textContent = text; return new Promise((r) => setTimeout(r)); };
    await Promise.all([kit.css(`${at}style.css`), kit.script('games/_shared/vendor/three.min.js'), kit.script('games/_shared/library/core.js')]);
    const L = WorkGames.library; await Promise.all([L.load('shapes'), L.font('bebas-neue'), L.font('barlow-condensed')]); await tick();
    await own('joints', 'models', 'look', 'places', 'land-data', 'land', 'rope', 'rail', 'chain', 'route', 'haul', 'work', 'trains', 'finds', 'ground', 'water', 'dwarf', 'life', 'towns', 'crowd', 'solid', 'walk', 'drive', 'country', 'track', 'air', 'fx', 'sound', 'yard'); await H.Land.load(); await tick();
    await Promise.all([...ALL, ...Object.keys(SUITS)].map((id) => kit.script(`${at}models/${id}.js`).then(() => tick()))); if (signal.aborted) return null;
    const THREE = THREE_(), Land = H.Land, HOME = H.PLACES.home, KINDS = ['snow', 'sea', 'canyon', 'forest', 'heath', 'cinder', 'pit'], hole = H.PLACES.hole, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

    let look; try { look = H.makeLook(canvas); } catch (e) { loading.remove(); root.append(h('div', { class: 'hb-load' }, h('h2', {}, 'Hobnail'), h('p', {}, 'This PC cannot draw the planet: ' + e.message + '.'), h('button', { class: 'btn btn--primary', type: 'button', onclick: exit }, 'Back'))); return null; }
    const soft = look.soft, POOR = soft || prefs.graphics === 'low', G = { H, look, prefs, SUITS, MACHINES: ALL, KINDS: [['Machines', MACHINES], ['Buildings', BUILT], ['People', WALK], ['Things', THINGS]], kit, h, root, signal, save, calm };
    const world = new THREE.Group(); look.scene.add(world); G.world = world;
    const eye = V(HOME.stand[0], Land.at(...HOME.stand) + 3, HOME.stand[1]), ground = H.makeGround(look); world.add(ground.all); for (let i = 0; i < 40 && !ground.follow(eye, 60); i++) await new Promise((r) => setTimeout(r)); const water = H.makeWater(look); world.add(water.all); await tick('Planting trees 175 m tall');
    const country = H.makeCountry(look, { more: POOR ? 0.45 : 1 }); world.add(country.all); await tick('Bolting giants together');
    const life = H.makeLife(window.HobnailModels, undefined, storage.get('work', null)), chain = life.chain, haul = life.haul, S = H.makeSolids(), GEO = {}, bodies = new Map(), un = {};
    const COVER = { snow: ['#b9c0c6', 0.4], sea: ['#b9c0c6', 0.3], canyon: ['#a98a68', 0.4], forest: ['#5d6b46', 0.35], heath: ['#77704a', 0.25], cinder: ['#4a4444', 0.4], pit: ['#6e4a68', 0.25] }, near = (x, z) => { const w = Land.mix(x, z); return KINDS[w.indexOf(max(...w))]; };
    for (const id of ALL) { un[id] = await H.unpack(HobnailModels[id]); GEO[id] = await H.geometry(HobnailModels[id], un[id]); await tick(); if (signal.aborted) { look.dispose(); return null; } }
    for (const a of life.all) { S.add(a, un[a.id].r, un[a.id].T); const g = look.made(GEO[a.id], a.rig, { tall: a.tall, fine: a.set ? 50 : a.halt ? 95 : a.town ? 170 : a.tall < 60 ? 199 : 340, cover: a.tall > 8 && (!a.town || near(a.x, a.z) < 2) ? COVER[near(a.x, a.z)] : null }); g.matrixAutoUpdate = false; world.add(g); bodies.set(a, g); }
    G.GEO = GEO; for (const q of H.railSolids()) S.add(q.actor, q.rows, q.index); await tick('Laying the Hoop'); const track = H.makeTrack(look, HobnailModels), rails = life.trains, log = H.makeLog(life, storage.get('log', null)); world.add(track.all); { const f = H.PLACES.finds.find((q) => q.id === 'upline'); world.add(H.makeCable(look, f.x, f.z)); } await tick('Showing people the way'); const streets = H.makeStreets(life); streets.goods = chain.things; const folk = H.makeFolk(streets), crowd = H.makeCrowd(look, folk, streets, GEO, HobnailModels), bump = (x, z, y, r) => country.solid(x, z, y, r) || streets.solid(x, z, y, r) || chain.solid(x, z, y, r), solid = (x, z, y, r) => bump(x, z, y, r) || haul.solid(x, z, y, r); world.add(crowd.all); haul.sit = (x, z) => !bump(x, z, Land.at(x, z) + 0.5, 1.5); await tick('Waking one dwarf');
    const fx = H.makeFx(look); world.add(fx.all); for (const a of life.all) fx.wear(a);
    const suits = {}; async function suit(id) { if (!suits[id]) { const d = H.dwarfOf(DWARVES[id]), b = look.made(await H.body(DWARVES[id]), d, { skin: true, tall: 1.4 }); b.visible = false; world.add(b); suits[id] = { d, b }; } for (const k in suits) suits[k].b.visible = false; G.dwarf = suits[id]; prefs.suit = id; }
    await suit(prefs.suit); if (signal.aborted) { look.dispose(); return null; }
    G.suit = suit;
    const burrow = life.find('burrow'), dw = Object.assign(H.makeWalker(S, { solid }), { trains: rails }), dray = life.find('dray'), sleeper = life.find('sleeper'), truck = H.makeDriver(burrow, { S, haul, solid: (x, z, y, r) => bump(x, z, y, r) || haul.solid(x, z, y, r, false) }), sound = H.makeSound(); Object.assign(G, { life, folk, crowd, streets, S, dw, truck, bodies, country, ground, fx, sound });
    signal.addEventListener('abort', () => { sound.stop(); look.dispose(); });

    // lamps that light what is round them: a few of every machine's, spread out
    for (const a of life.all) {
      const Q = GEO[a.id].lights, n = min(Q.n, a.town ? (a.id === 'terracea' || a.id === 'terraceb' ? 6 : 3) : a.halt ? 12 : a.set && a.id !== 'whipsaw' ? 2 : a.tall > 60 ? 14 : 4), picked = []; if (!Q.n) continue; let best = 0, low = 1e9; for (let i = 0; i < Q.n; i++) if (Q.at[i * 4 + 1] < low) { low = Q.at[i * 4 + 1]; best = i; }
      const far = new Float32Array(Q.n).fill(1e9); for (let k = 0; k < n; k++) { picked.push(best); let m = -1, next = 0; for (let i = 0; i < Q.n; i++) { far[i] = min(far[i], hypot(Q.at[i * 4] - Q.at[best * 4], Q.at[i * 4 + 1] - Q.at[best * 4 + 1], Q.at[i * 4 + 2] - Q.at[best * 4 + 2])); if (far[i] > m) { m = far[i]; next = i; } } best = next; }
      a.lamps = picked.map((i) => { const l = { at: V(), r: clamp(a.tall * 0.12, 5, 34), colour: V(Q.tint[i * 4], Q.tint[i * 4 + 1], Q.tint[i * 4 + 2]), on: false, p: [Q.at[i * 4], Q.at[i * 4 + 1], Q.at[i * 4 + 2]], bone: Q.tint[i * 4 + 3] }; look.lamps.push(l); return l; });
    }

    const weld = { at: V(), r: 9, colour: V(0.7, 0.85, 1), on: false }; look.lamps.push(weld); // where a part is being made
    const head = { at: V(), r: 13, colour: V(1, 0.86, 0.62), on: false }; look.lamps.push(head); // his helmet lamp, in the dark

    // ================================================================ state
    // mode: 'title' (behind the menu), 'fly', 'walk', 'drive', 'yard'
    let mode = 'title', paused = true, yaw = 0, pitch = 0, t = 0, shake = 0, dusk = 0, duskTo = 0, duskAt = 300, wide = 72, speed = 60, wheel = 1, target = null, locked = false, dragging = null, lineHeld = false, region = '', regionAt = 0, foot = 0, light = null, slowest = 0, camBack = 3.4, ride = '', horn = 40, bare = false, still = 0;
    let tight = false, train = 1, craning = 0; const vel = V(), CAMS = [['Close', 2.3, 0.95], ['Behind', 3.5, 1.05], ['Far', 9, 1.6], ['His eyes', 0, 1.12]], DAY = V(-0.5, 0.5, -0.7).normalize(), EVE = V(0.62, 0.24, -0.75).normalize();
    const mixed = { snow: 0, sea: 0, canyon: 0, forest: 0, heath: 0, cinder: 0, pit: 0, dusk: 0, cave: 0 }, air = { ...mixed, snow: 1 };
    const facing = () => V(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)), lookAt = (x, y, z) => { yaw = atan2(x - eye.x, z - eye.z); pitch = clamp(atan2(y - eye.y, hypot(x - eye.x, z - eye.z)), -1.5, 1.5); };
    const middle = (a) => a.world([0, ((a.model.box[0][1] + a.model.box[1][1]) / 2), 0]), away = (a, p = eye) => { const m = middle(a); return hypot(m[0] - p.x, m[1] - p.y, m[2] - p.z); };

    // ================================================================ readouts
    const cross = h('div', { class: 'hb-cross' }), tag = h('div', { class: 'hb-tag', hidden: true }, h('b'), h('span')), tank = h('i'), tankBox = h('div', { class: 'hb-tank' }, tank), info = h('div', { class: 'hb-info' }), keys = h('div', { class: 'hb-keys' }), place = h('div', { class: 'hb-place' }), hint = h('div', { class: 'hb-hint', role: 'status' }), task = h('div', { class: 'hb-goal', hidden: true }, h('b'), h('span')), pin = h('div', { class: 'hb-pin', hidden: true }, h('i'), h('span')), acts = h('div', { class: 'hb-acts' });
    const hud = h('div', { class: 'hb-hud', hidden: true }, pin, cross, tag, task, tankBox, info, keys, place, acts, hint); root.append(hud);
    const KEYS = {
      fly: [['Mouse', 'look'], ['W A S D', 'fly'], ['Space C', 'up, down'], ['Shift', 'fast'], ['Wheel', 'speed'], ['F', 'become the dwarf'], ['M', 'map'], ['N', 'day, dusk']],
      walk: [['Mouse', 'look'], ['W A S D', 'walk'], ['Space', 'jump, hold to burn'], ['Click', 'hold: line gun'], ['Shift', 'run'], ['E', 'drive the truck'], ['V', 'camera'], ['F', 'fly'], ['M', 'map'], ['J', 'jobs'], ['L', 'logbook'], ['N', 'day, dusk']],
      drive: [['W S', 'drive, reverse'], ['A D', 'steer'], ['Space', 'brake'], ['Q R', 'load, unload'], ['G', 'unhook the wagon'], ['E', 'get out'], ['V', 'camera'], ['T', 'take the train'], ['M', 'map'], ['J', 'jobs'], ['L', 'logbook']],
      rail: [['Mouse', 'look'], ['E', 'walk about'], ['T', 'where to get off'], ['X', 'hold: faster'], ['V', 'camera'], ['M', 'map'], ['J', 'jobs']],
    };
    const listKeys = () => { const K = KEYS[mode === 'drive' && rails.trip ? 'rail' : mode]; keys.replaceChildren(...(prefs.hints && K ? [...K, ['H', 'hide this']].map(([k, w]) => h('p', {}, h('kbd', {}, k), w)) : [])); }, metres = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : m >= 20 ? `${round(m / 5) * 5} m` : `${round(m)} m`), tallness = (a) => a.set ? `${round(a.set.nose - a.set.tail)} m long` : `${a.tall >= 10 ? round(a.tall).toLocaleString('en') : a.tall.toFixed(1)} m tall`;
    let hintLeft = 0; const say = (text, long = 4) => { hint.textContent = text; hint.classList.toggle('is-on', !!text); hintLeft = long; };
    /** Is there land between the eye and all of a machine? */
    function hidden(a, m) { for (const y of [m[1], a.y + a.model.box[1][1] * 0.95]) { let clear = true; const l = hypot(m[0] - eye.x, m[2] - eye.z), n = clamp(floor(l / 40), 4, 40); for (let i = 1; i < n && clear; i++) { const k = i / n; if (eye.y + (y - eye.y) * k < Land.at(eye.x + (m[0] - eye.x) * k, eye.z + (m[2] - eye.z) * k)) clear = false; } if (clear) return false; } return true; }
    /** The machine he is looking at. */
    function seen() {
      const f = facing(); let best = null, score = 1e9; for (const a of life.all) { if (mode === 'drive' && (a === burrow || a === dray)) continue; const m = middle(a), d = V(m[0] - eye.x, m[1] - eye.y, m[2] - eye.z), l = d.length(), size = max(a.model.box[1][0], (a.model.box[1][1] - a.model.box[0][1]) / 2, a.model.box[1][2] * 0.7); if ((l < size * 0.5 && mode !== 'fly') || (a.set && !a.lead)) continue; const off = Math.acos(clamp(d.dot(f) / l, -1, 1)) - Math.atan(size / l) * 0.8, s = max(off, 0) + l * 2e-5; if (off < 0.05 && l < 60 * a.tall + 400 && l - size < G.sight * 2.6 && s < score && !hidden(a, m)) { score = s; best = a; } } return best;
    }

    // ================================================================ going places
    function drop(x, z, y = null) { mode = 'walk'; dw.put(x, z, y); dw.yaw = yaw; pitch = clamp(pitch, -0.6, 0.5); entered(); }
    function entered() { G.dwarf.b.visible = mode === 'walk' || mode === 'drive'; vel.set(0, 0, 0); hint.classList.remove('is-on'); listKeys(); hud.hidden = bare; target = undefined; hurry(); }
    /** After a jump to somewhere else: the ground under the eye first, and new shadows. */
    function hurry() { look.hurry = true; ground.follow(eye, 90); look.warm = 0; }
    function toFly(from = eye) { if (mode === 'drive') truck.stop(); if (mode === 'walk') eye.y += 0.5; mode = 'fly'; eye.copy(from); wheel = 1; entered(); }
    /** Where the dwarf lands who is dropped from the air: at what is under the crosshair, or straight down. */
    function land() {
      const f = facing(), o = [eye.x, eye.y, eye.z], w = [f.x, f.y, f.z]; S.near(o, 1600); const hit = S.ray(o, w, 1500); let far = hit ? hit.t : 1500, k = 0, spot = hit && hit.n[1] > 0.5 ? hit.at : null; for (let i = 0; i < 300 && k < far; i++) { const g = o[1] + w[1] * k - Land.at(o[0] + w[0] * k, o[2] + w[2] * k); if (g < 0.5) { spot = [o[0] + w[0] * k, 0, o[2] + w[2] * k]; spot[1] = Land.at(spot[0], spot[2]); break; } k += clamp(g * 0.5, 0.5, 30); }
      if (spot && spot[1] < eye.y + 5) drop(spot[0], spot[2], spot[1] + 0.3); else drop(eye.x, eye.z, eye.y - 1);
    }
    const ahead = (a, d, side = 0) => [a.x + sin(a.yaw) * d + cos(a.yaw) * side, a.z + cos(a.yaw) * d - sin(a.yaw) * side];
    const GO = {
      fly(a) { if (a.set) { fly_(a); return; } const big = max(a.model.box[1][0], a.model.box[1][1], a.model.box[1][2]), [x, z] = ahead(a, big * 1.5, big * 1.15); toFly(V(x, max(a.y + a.tall * 0.4, Land.at(x, z) + max(2, a.tall * 0.12)), z)); const m = middle(a); lookAt(m[0], m[1], m[2]); entered(); },
      under(a) { // in its way, but not where it treads
        if (a.set) { const b = [...rails.halts.values()].map((q) => ({ q, in: a.set.line.when(q.halt, a.set.t) })).sort((x, y) => x.in - y.in)[0]; GO.halt(b.q.halt); return; }
        if (mode === 'drive') truck.stop(); const w = a.model.box[1][0], l = a.model.box[1][2]; let p; if (a.high) p = ahead(a, a.speed * 16 + 40, 14); else if (a.wheel) p = ahead(a, 170, w + 26); else if (a.gait) p = ahead(a, a.tall > 30 ? min(l * 1.25, 460) : 9, a.tall > 30 ? 6 : 3); else p = ahead(a, l * 0.6 + 6, w + 10);
        drop(p[0], p[1]); const m = middle(a), y = Land.at(p[0], p[1]); yaw = atan2(m[0] - p[0], m[2] - p[1]); pitch = clamp(atan2(m[1] - y, hypot(m[0] - p[0], m[2] - p[1])) * 0.8, 0.02, 0.62); dw.yaw = yaw; entered();
      },
      /** On the platform of a halt, looking along the line. */
      halt(id) { if (mode === 'drive') truck.stop(); const a = rails.halts.get(id); mode = 'walk'; dw.aboard(a, a.model.seats[0]); yaw = dw.yaw = a.yaw; pitch = 0; entered(); },
      on(a) { if (a.set) a = a.set.cars.find((c) => c.id === 'coach') || a.set.ferry; if (mode === 'drive') truck.stop(); const seats = a.model.seats || [], s = seats.find((q) => /back|gallery|roof|spine|deck|old town|street|pod/.test(q.name)) || seats[0]; mode = 'walk'; dw.aboard(a, s); { // he looks where there is something to see, not at the nearest wall
        const o = [dw.p[0], dw.p[1] + 1.3, dw.p[2]]; let far = -1; S.near(o, 260); yaw = a.yaw; for (let k = 0; k < 16; k++) { const q = a.yaw + ((k % 2 ? 1 : -1) * ceil(k / 2) * PI) / 8, h_ = S.ray(o, [sin(q), 0.02, cos(q)], 250), d = (h_ ? h_.t : 250) - k * 2; if (d > far) { far = d; yaw = q; } } } pitch = 0.05; dw.yaw = yaw; entered(); say(`You are on ${a.name}. It keeps going, and so do you.`, 5); },
      town(id) { // on its square, in front of the biggest thing there
        if (mode === 'drive') truck.stop(); const p = H.townPlan(id), b = p.things.reduce((m, o) => (HobnailModels[o.is].tall * (o.is === 'windmill' ? 0.1 : 1) > HobnailModels[m.is].tall ? o : m)), s = p.spots.filter((q) => { const d = hypot(q[0] - b.x, q[1] - b.z); return d > 30 && Land.at(q[0], q[1]) > 3 && !folk.all.some((w) => hypot(w.x - q[0], w.z - q[1]) < 5); }).sort((q, r) => hypot(q[0] - b.x, q[1] - b.z) - hypot(r[0] - b.x, r[1] - b.z))[0];
        drop(s[0], s[1]); yaw = dw.yaw = atan2(b.x - s[0], b.z - s[1]); pitch = 0.12; entered();
      },
      /** In front of a place he has found: `stand` says where, in its own metres. */
      find(id) { const f = H.PLACES.finds.find((q) => q.id === id), a = life.all.find((q) => q.find === f); if (mode === 'drive') truck.stop(); if (typeof f.stand === 'string') { mode = 'walk'; dw.aboard(a, a.model.seats.find((q) => q.name === f.stand)); yaw = dw.yaw = a.yaw + PI; pitch = 0.5; entered(); return; } const p = a.world([f.stand[0], 0, f.stand[1]]), m = middle(a); drop(p[0], p[2]); yaw = dw.yaw = atan2(m[0] - p[0], m[2] - p[2]); pitch = 0.22; entered(); },
      home() { if (rails.trip) { const f = rails.trip.state === 'ride' ? rails.trip.set.ferry : rails.halts.get(rails.trip.at || rails.trip.halt); mode = 'walk'; dw.aboard(f, f.model.seats[0]); yaw = dw.yaw = f.yaw; entered(); return; } if (mode === 'drive') truck.stop(); const p = truck.door(); drop(p[0], p[2]); yaw = atan2(burrow.x - p[0], burrow.z - p[2]) + 0.5; dw.yaw = yaw; entered(); },
    };
    /** Beside a train, as fast as it goes: the eye is carried along with it until he flies away from it. */
    let along = null; function fly_(a) { toFly(V(...a.world([a.turn ? -26 : 26, 7, a.turn ? -40 : 40]))); const m = a.set.cars[1]; lookAt(m.x, m.y + 2, m.z); along = { a, at: null }; entered(); say(`Alongside ${a.name}. Fly away from it, and it leaves you behind`, 5); }
    function pacing(dt) { if (!along) return; const a = along.a, at = a.local([eye.x, eye.y, eye.z]); if (mode !== 'fly' || hypot(...at) > 420) { along = null; return; } if (along.at && dt) { const p = a.world(along.at), y = wrap(a.yaw - along.yaw); eye.set(p[0], max(p[1], Land.foot(p[0], p[2], 0) + 0.7), p[2]); yaw = wrap(yaw + y); } }
    const pacedTo = () => { if (along) { along.at = along.a.local([eye.x, eye.y, eye.z]); along.yaw = along.a.yaw; } };
    function truckKey() {
      if (rails.trip) { // it is on a tray or on a train
        if (rails.trip.state !== 'ride') { if (mode === 'drive') say('Wait until the truck stands on the wagon'); else say('The truck is on its way. It is on the tray, or in the middle of the train'); return; }
        const f = rails.trip.set.ferry; if (mode === 'drive') { mode = 'walk'; dw.aboard(f, f.model.seats[0]); yaw = dw.yaw = f.yaw + PI - 0.12; entered(); say(`The train is yours to walk about in. ${key('E')} gets you back in the truck`, 5); } else if (hypot(dw.p[0] - burrow.x, dw.p[1] - burrow.y, dw.p[2] - burrow.z) < 16) { mode = 'drive'; yaw = burrow.yaw; pitch = -0.05; entered(); } else say('The truck is on the ferry wagon, in the middle of the train'); return;
      }
      if (mode === 'walk') { if (hypot(dw.p[0] - burrow.x, dw.p[2] - burrow.z) > 15 || abs(dw.p[1] - burrow.y) > 6) { say('The truck is not here. M, then Your truck, takes you back to it.'); return; } mode = 'drive'; truck.start(); yaw = burrow.yaw; pitch = -0.12; entered(); say('Packing up. W drives.', 3); } else if (mode === 'drive') { const p = truck.door(); truck.stop(); mode = 'walk'; dw.put(p[0], p[2], p[1]); dw.yaw = yaw; entered(); }
    }

    // ================================================================ menus
    const panel = kit.overlay(root); let screen = '';
    const opts = () => [
      { id: 'suit', label: 'Dwarf', value: prefs.suit, choices: Object.entries(SUITS).map(([value, label]) => ({ value, label })), onChange: (v) => { suit(v).then(() => { G.dwarf.b.visible = mode === 'walk' || mode === 'drive' || mode === 'title'; save(); }); } },
      { id: 'graphics', label: 'Picture', value: prefs.graphics, choices: [{ value: 'auto', label: 'Auto' }, { value: 'high', label: 'High' }, { value: 'low', label: 'Low' }], onChange: (v) => { prefs.graphics = v; level = best = 0; save(); } },
      { id: 'sound', label: 'Sound', value: prefs.sound, choices: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }], onChange: (v) => { prefs.sound = v; sound.on(v === 'on'); save(); } },
      { id: 'shake', label: 'Shaking', value: prefs.shake, choices: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }], onChange: (v) => { prefs.shake = v; save(); } },
    ];
    function begin() { paused = false; screen = ''; panel.hide(); hud.hidden = bare; sound.on(prefs.sound === 'on'); sound.hush(false); canvas.focus({ preventScroll: true }); lock(); }
    function title() { mode = 'title'; paused = true; screen = 'title'; hud.hidden = true; G.dwarf.b.visible = true; panel.show({ kicker: 'Early build', title: 'Hobnail', text: haul.awake ? 'The Sleeper is awake. You are still 1.4 m tall.' : 'You are 1.4 m tall. The machines are up to 1,000 m. One of them, the Sleeper, still lacks seven parts, and you have a truck with a crane.', options: opts(), buttons: [{ label: 'Start as the dwarf', primary: true, onClick: () => { arrive(); begin(); } }, { label: 'Start flying', onClick: () => { toFly(V(burrow.x - 60, Land.at(burrow.x - 60, burrow.z + 40) + 55, burrow.z + 40)); lookOut(); begin(); } }, { label: 'Map', onClick: () => machines('title') }, { label: 'Leave', onClick: exit }] }); }
    /** The first look: the truck ahead to the right, and behind it Cloudwader, on its way past the camp. It is put there for that,
     *  unless it is close by already. */
    function arrive() {
      const c = life.find('cloudwader'); GO.home(); if (away(c, V(burrow.x, burrow.y, burrow.z)) > 900) c.begin(c.path.near(1180, -2120) - 150); hurry();
      const a = atan2(c.x - burrow.x, c.z - burrow.z), f = [sin(a), cos(a)]; drop(burrow.x - f[0] * 9 + f[1] * 7, burrow.z - f[1] * 9 - f[0] * 7); yaw = dw.yaw = atan2(c.x - dw.p[0], c.z - dw.p[2]); pitch = 0.24; entered();
    }
    /** Turned to the biggest thing in sight. */
    function lookOut() { let b = null, s = 0; for (const a of life.all) { const d = away(a, V(burrow.x, burrow.y, burrow.z)), k = a.tall / (d + 300); if (k > s && a.tall > 60) { s = k; b = a; } } if (b) { const m = middle(b); yaw = atan2(m[0] - eye.x, m[2] - eye.z); if (mode === 'walk') yaw = atan2(m[0] - dw.p[0], m[2] - dw.p[2]); pitch = 0.1; dw.yaw = yaw; } }
    function pause() { if (paused || mode === 'title') return; paused = true; screen = 'pause'; unlock(); sound.hush(true); panel.show({ kicker: mode === 'fly' ? 'Flying' : mode === 'drive' ? 'Driving' : 'On foot', title: 'Paused', options: opts(), buttons: [{ label: 'Go on', primary: true, onClick: begin }, { label: 'Map', onClick: () => machines('pause') }, { label: 'Jobs', onClick: () => work('pause') }, { label: `Logbook, ${log.n} of ${log.all}`, onClick: () => book('pause') }, { label: 'Main menu', onClick: () => { if (mode === 'drive') truck.stop(); title(); } }, { label: 'Leave', onClick: exit }] }); }
    // ---------------------------------------------------------------- the map and the list of machines
    const MAP = 420; let sheet = null, marks = [];
    function paintMap() {
      const n = MAP * 2, g = Land.SIZE / n, col = [[190, 196, 203], [150, 170, 178], [156, 113, 84], [92, 108, 74], [150, 140, 92], [82, 77, 78], [128, 74, 116]], w = [0, 0, 0, 0, 0, 0, 0]; sheet = h('canvas', { width: n, height: n }); const c = sheet.getContext('2d'), im = c.createImageData(n, n), P = Land.plain, line = (pts) => { c.beginPath(); pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](...spot(x, z).map((v) => v * 2))); c.stroke(); };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * g - Land.HALF, z = (j + 0.5) * g - Land.HALF, a = P(x, z), o = (j * n + i) * 4, pit = hypot(x - hole.x, z - hole.z) < hole.r - 10; let q;
        if (a > 0 || pit) { Land.mix(x, z, w); const k = clamp(1 + (P(x + g, z) - a) * 0.02 + (P(x, z + g) - a) * 0.02, 0.55, 1.35); q = [0, 1, 2].map((e) => (pit ? [70, 32, 68][e] : w.reduce((s, v, r) => s + v * col[r][e], 0)) * k); } else { const d = clamp(-a / 90, 0, 1), k = a > -2.5 ? 0.5 : 1; q = [112 - 62 * d, 140 - 68 * d, 146 - 62 * d].map((v) => v * (k === 1 ? 1 : 0.62)); }
        im.data[o] = q[0]; im.data[o + 1] = q[1]; im.data[o + 2] = q[2]; im.data[o + 3] = 255;
      }
      c.putImageData(im, 0, 0); c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = 'rgba(28,28,34,.55)'; for (const r of Land.ways) line(r.P); c.lineWidth = 1.8; c.strokeStyle = '#e6d9b8'; for (const r of Land.ways) line(r.P);
      H.PLACES.NAMES.forEach((t, i) => put(c, 2, t.toUpperCase(), ...H.PLACES.LABELS[i], 15.5, 'rgba(20,22,28,.72)', 'rgba(236,230,218,.28)'));
    }
    function put(c, by, t, x, z, size, fill, edge, dy = 0) { const [a, b] = spot(x, z); c.textAlign = 'center'; c.lineJoin = 'round'; c.font = `700 ${size * by}px "Barlow Condensed", sans-serif`; c.lineWidth = (size * by) / 5; c.strokeStyle = edge; c.strokeText(t, a * by, (b + dy) * by); c.fillStyle = fill; c.fillText(t, a * by, (b + dy) * by); }
    const townMarks = (c) => { for (const t of H.PLACES.towns) { const [a, b] = spot(t.x, t.z), r = t.id === 'bellows' ? 5 : 3.5; c.fillStyle = '#ece6da'; c.strokeStyle = '#20242c'; c.lineWidth = 1.5; c.fillRect(a - r, b - r, r * 2, r * 2); c.strokeRect(a - r, b - r, r * 2, r * 2); } for (const t of H.PLACES.towns) put(c, 1, t.name, t.x, t.z, 13, '#ece6da', 'rgba(24,26,32,.9)', t.id === 'bellows' ? 17 : -7); };
    const spot = (x, z) => [(x / Land.SIZE + 0.5) * MAP, (z / Land.SIZE + 0.5) * MAP];
    /** Where the truck can get off, and how long that takes. While it is under way the same page changes where it gets off. */
    function ticket() {
      const q = rails.trip, o = q ? null : rails.offer(); if (!q && !o) { say('No halt here. Drive up to a tray: M shows where they are', 3.5); return; } if (q && (q.state === 'up' || q.state === 'wait')) { rails.cancel(); say('Down again'); return; } if (q && q.state !== 'ride') return; if (o && abs(truck.speed) > 3) { say('Stop first', 2); return; }
      const line = q ? q.line : o.line, from = q ? null : o.halt, first = q ? 0 : rails.board(from).find((b) => b.line === line).in, goal_ = haul.goal(), near = goal_ && line.stops.slice().sort((a, b) => hypot(a.x - goal_.x, a.z - goal_.z) - hypot(b.x - goal_.x, b.z - goal_.z))[0], other = R_.lines.find((l) => l !== line), mins = (t_) => (t_ < 50 ? `${round(t_ / 10) * 10} s` : `${round(t_ / 60)} min`);
      const rows = line.stops.filter((h_) => h_.id !== from).map((h_) => ({ h: h_, in: q ? line.when(h_.id, q.set.t) : first + rails.takes(line, from, h_.id) })).filter((r_) => !q || r_.in > 30).sort((a, b) => a.in - b.in), back = from && rows.filter((r_) => rails.takes(other, from, r_.h.id) + 40 < rails.takes(line, from, r_.h.id));
      screen = 'ticket'; unlock(); sound.hush(true); paused = true; const pick = (id) => { if (q) rails.change(id); else { truck.stop(); rails.take(o, id); haul.pace = 0; listKeys(); } begin(); if (!q) say(`Hold ${key('X')} to let time run faster`, 6); };
      panel.show({ kicker: q ? 'On the Hoop' : o.name, title: 'Where to?', text: q ? 'Where the truck gets off.' : `This tray is for trains to ${line.stops[(line.stops.findIndex((h_) => h_.id === from) + 1) % line.stops.length].name} and beyond. The next one is ${first < 1 ? 'here' : `${mins(first)} away`}.`, content: h('div', { class: 'hb-list hb-stops' }, ...rows.map((r_) => h('div', { class: `hb-row${near && near.id === r_.h.id ? ' is-on' : ''}` }, h('div', {}, h('b', {}, r_.h.name), h('span', {}, `${mins(r_.in)}${near && near.id === r_.h.id ? `. Nearest to your job: ${goal_.text}` : ''}${back && back.includes(r_) ? '. The tray on the other side is quicker' : ''}`)), h('div', { class: 'hb-row__go' }, h('button', { class: 'btn btn--secondary', type: 'button', onclick: () => pick(r_.h.id) }, 'Go'))))), buttons: [{ label: 'Back', primary: true, onClick: begin }] });
    }
    const R_ = H.rail();
    function machines(back) {
      if (!sheet) paintMap(); const first = screen !== 'machines'; screen = 'machines'; if (first) { unlock(); sound.hush(true); paused = true; }
      const map = h('canvas', { class: 'hb-map', width: MAP * 2, height: MAP * 2, 'aria-label': 'Map' }), c = map.getContext('2d'), list = h('div', { class: 'hb-list' }), big = life.all.filter((a) => !a.town && !a.halt && !a.finds && (!a.set || a.lead)).sort((a, b) => b.tall - a.tall), me = mode === 'title' ? V(burrow.x, burrow.y, burrow.z) : eye, aim_ = haul.goal(), road = aim_ && !aim_.wait ? H.route([burrow.x, burrow.z], [aim_.x, aim_.z]) : null; let on = null;
      c.scale(2, 2); const draw = () => { c.drawImage(sheet, 0, 0, MAP, MAP); marks = big.map((a) => [a, ...spot(a.x, a.z)]); for (const [a, x, y] of marks) { const r = a.set ? 2.6 : a.tall < 12 ? 1.7 : clamp(1.6 + a.tall ** 0.45 * 0.4, 2.5, 10); c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fillStyle = a === on ? '#e8743b' : '#20242c'; c.fill(); if (a.tall < 12 && a !== on && !a.set) continue; c.lineWidth = 1.5; c.strokeStyle = '#ece6da'; c.stroke(); } c.lineJoin = 'round'; for (const [wide_, ink] of [[4.4, 'rgba(24,26,32,.75)'], [1.7, '#7fd8e0']]) { c.beginPath(); for (let i = 0; i <= R_.points.N; i += 4) c[i ? 'lineTo' : 'moveTo'](...spot(R_.points.X[i % R_.points.N], R_.points.Z[i % R_.points.N])); c.closePath(); c.lineWidth = wide_; c.strokeStyle = ink; c.stroke(); } for (const q of R_.halts) { const [x, y] = spot(q.x, q.z); c.beginPath(); c.arc(x, y, 3.6, 0, PI * 2); c.fillStyle = '#7fd8e0'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#20242c'; c.stroke(); } townMarks(c); for (const f of H.PLACES.finds) if (log.has(f.id)) { const [x, y] = spot(f.x, f.z); c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x + 5, y); c.lineTo(x, y + 5); c.lineTo(x - 5, y); c.closePath(); c.fillStyle = '#e8743b'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#20242c'; c.stroke(); put(c, 1, f.name, f.x, f.z, 11.5, '#f0b48e', 'rgba(24,26,32,.9)', -8); } if (road) { c.lineJoin = c.lineCap = 'round'; for (const [wide_, ink] of [[5, 'rgba(24,26,32,.8)'], [2.4, '#e8743b']]) { c.beginPath(); road.P.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...spot(p[0], p[1]))); c.lineWidth = wide_; c.strokeStyle = ink; c.stroke(); } const [p, q] = spot(aim_.x, aim_.z); c.beginPath(); c.arc(p, q, 6, 0, PI * 2); c.lineWidth = 3; c.strokeStyle = '#e8743b'; c.stroke(); c.lineWidth = 1.2; c.strokeStyle = '#20242c'; c.beginPath(); c.arc(p, q, 8, 0, PI * 2); c.stroke(); } const [x, y] = spot(me.x, me.z); c.save(); c.translate(x, y); c.rotate(-yaw + PI); c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fillStyle = '#e8743b'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#20242c'; c.stroke(); c.restore(); };
      const go = (f, a) => { GO[f](a); begin(); }, kinds = new Map(), one = (id) => (on && on.id === id ? on : kinds.get(id)[0]), but = (text, onclick) => h('button', { class: 'btn btn--secondary', type: 'button', onclick }, text), line = (name, about, ...buttons) => h('div', { class: 'hb-row' }, h('div', {}, h('b', {}, name), h('span', {}, about)), h('div', { class: 'hb-row__go' }, ...buttons));
      for (const a of big) if (a !== burrow) { if (!kinds.has(a.id)) kinds.set(a.id, []); kinds.get(a.id).push(a); } for (const L of kinds.values()) L.sort((a, b) => away(a, me) - away(b, me));
      const rows = new Map([...kinds].map(([id, L]) => { const a = L[0], el = line(a.name, `${tallness(a)}, ${L.length > 1 ? `${L.length} of them, the nearest ` : ''}${metres(away(a, me))} away`, but('Fly to', () => go('fly', one(id))), but('Stand near', () => go('under', one(id))), (a.model.seats || []).length ? but('Get on', () => go('on', one(id))) : null), pick = () => { if (!on || on.id !== id) { on = L[0]; draw(); } }; el.addEventListener('pointerenter', pick); el.addEventListener('focusin', pick); return [id, el]; }));
      list.append(line('Your truck', `Burrow, ${metres(away(burrow, me))} away${road ? `. The orange line is its way: ${aim_.text}, ${metres(road.L)}` : ''}`, but('Go to it', () => { GO.home(); begin(); }), but('Jobs', () => work(back)), but('Machine yard', () => yard())), h('h3', {}, 'Towns'), ...H.PLACES.towns.slice().sort((a, b) => b.r - a.r).map((t) => line(t.name, `${t.about}, ${metres(hypot(t.x - me.x, t.z - me.z))} away`, but('Go there', () => go('town', t.id)))), line('The Cut', `An open mine, ${metres(hypot(H.PLACES.mine.x - me.x, H.PLACES.mine.z - me.z))} away`, but('Go there', () => go('town', 'cut'))), h('h3', {}, 'Places you have found'), h('p', { class: 'hb-list__say' }, `${H.PLACES.finds.filter((f) => log.has(f.id)).length} of ${H.PLACES.finds.length}. The logbook has a clue for the others.`), ...H.PLACES.finds.filter((f) => log.has(f.id)).map((f) => line(f.name, `${metres(hypot(f.x - me.x, f.z - me.z))} away`, but('Go there', () => go('find', f.id)))), h('h3', {}, 'The Hoop'), h('p', { class: 'hb-list__say' }, `A train on magnets round the sound, ${(R_.L / 1000).toFixed(0)} km. Drive onto a tray under a halt, and it takes the truck along.`), ...R_.halts.slice().sort((a, b) => hypot(a.x - me.x, a.z - me.z) - hypot(b.x - me.x, b.z - me.z)).map((q) => line(`${q.name} Halt`, `${metres(hypot(q.x - me.x, q.z - me.z))} away. Next train in ${round(min(...rails.board(q.id).map((b) => b.in)))} s`, but('Go there', () => go('halt', q.id)))), h('h3', {}, 'Machines'), ...rows.values());
      map.addEventListener('pointermove', (e) => { const b = map.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * MAP, y = ((e.clientY - b.top) / b.height) * MAP; let d = 18, n = null; for (const [a, p, q] of marks) { const l = hypot(p - x, q - y); if (l < d && a !== burrow) { d = l; n = a; } } if (n !== on) { on = n; draw(); if (n) rows.get(n.id).scrollIntoView({ block: 'nearest' }); for (const [id, r] of rows) r.classList.toggle('is-on', !!n && id === n.id); } });
      map.addEventListener('click', (e) => { if (on) { go('fly', on); return; } const b = map.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width - 0.5) * Land.SIZE, z = ((e.clientY - b.top) / b.height - 0.5) * Land.SIZE; toFly(V(x, max(0, Land.at(x, z)) + 90, z)); pitch = -0.25; begin(); }); draw();
      panel.show({ kicker: 'Map', title: 'Where to?', text: 'Click anywhere on the map to fly there.', content: h('div', { class: 'hb-machines' }, map, list), buttons: [{ label: 'Back', primary: true, onClick: () => { if (back === 'title') title(); else if (back === 'pause') { paused = false; pause(); } else begin(); } }] });
    }
    /** What he has seen from close by, and a clue for what is missing. */
    function book(back) {
      screen = 'book'; unlock(); sound.hush(true); paused = true; const P = log.pages(), part = (title, kind, about) => { const L = P.filter((g) => g.kind === kind), n = L.filter((g) => g.found).length; return [h('h3', {}, `${title}, ${n} of ${L.length}`), about ? h('p', { class: 'hb-list__say' }, about) : null, h('div', { class: 'hb-log' }, ...L.sort((a, b) => b.found - a.found).map((g) => h('div', { class: `hb-row${g.found ? '' : ' is-blank'}` }, h('div', {}, h('b', {}, g.found ? g.name : 'Not found yet'), h('span', {}, g.found ? `${g.tall ? `${g.tall >= 10 ? round(g.tall).toLocaleString('en') : g.tall.toFixed(1)} m tall. ` : ''}${g.text}` : g.clue || (g.kind === 'machine' ? `${g.tall >= 10 ? round(g.tall).toLocaleString('en') : g.tall.toFixed(1)} m tall` : 'A town'))))))]; };
      panel.show({ kicker: 'Logbook', title: `${log.n} of ${log.all}`, text: log.n === log.all ? 'You have stood in front of all of it.' : 'What you have stood in front of. Going past in the air does not count.', content: h('div', { class: 'hb-list hb-book' }, ...part('Places', 'find', 'Nobody sends you there.'), ...part('Towns', 'town'), ...part('Machines', 'machine')), buttons: [{ label: 'Back', primary: true, onClick: () => { if (back === 'pause') { paused = false; pause(); } else begin(); } }] });
    }
    /** The seven parts for the Sleeper, and under them what the whole chain has in stock, from the trees to him. */
    function work(back) {
      screen = 'work'; unlock(); sound.hush(true); paused = true; const jobs = h('div', { class: 'hb-jobs' }), box = h('div', { class: 'hb-work' });
      const fill = () => {
        jobs.replaceChildren(...haul.orders.map((o) => { const P = H.PARTS[o.part], mine = haul.job === o.i && o.state < 4, but = o.state === 4 ? null : h('button', { class: 'btn btn--secondary', type: 'button', disabled: mine, onclick: () => { haul.follow(o.i); way = null; fill(); jobs.children[o.i].querySelector('span').scrollIntoView({ block: 'nearest' }); } }, mine ? 'You are on it' : 'Take this job'); return h('div', { class: `hb-row${mine ? ' is-on' : ''}${o.state === 4 ? ' is-done' : ''}` }, h('div', {}, h('b', {}, P.name[0].toUpperCase() + P.name.slice(1)), h('span', {}, o.state === 4 ? P.done : `${o.name}, ${metres(hypot(o.a.x - burrow.x, o.a.z - burrow.z))} from the truck. ${haul.asks(o)}. ${P.does}`)), h('div', { class: 'hb-row__go' }, but)); }));
        box.replaceChildren(...chain.report().map(([name, L, about]) => h('section', {}, h('h3', {}, name), h('p', {}, about), ...L.map(([label, n, of]) => { const part = clamp(n / of, 0, 1), el = h('div', { class: `hb-stock${part < 0.12 && of !== 100 ? ' is-low' : ''}` }, h('span', {}, label), h('b', {}, of === 100 ? `${n}%` : `${n} of ${of}`), h('i', {}, h('i'))); el.lastChild.firstChild.style.width = `${part * 100}%`; return el; }))));
      };
      fill(); panel.show({ kicker: 'Jobs', title: haul.awake ? 'He is awake' : `${haul.fitted} of 7 parts are in`, text: haul.awake ? 'All seven parts are in the Sleeper. The towns go on with their own work.' : 'The Sleeper waits for these. Take a town what it needs, wait until it has built the part, then bring the part to the landing at his left boot. The truck swims.', content: h('div', { class: 'hb-both' }, jobs, h('h2', {}, 'Who has what'), h('p', {}, 'Wood and ore on their way to the Sleeper. Take what you need from any heap of boards or iron.'), box), buttons: [back === 'play' || back === 'pause' ? { label: 'Go on', primary: true, onClick: begin } : { label: 'Back', primary: true, onClick: () => title() }, { label: 'Map', onClick: () => machines(back) }] });
    }
    const keep = () => storage.set('log', log.saved()) || storage.set('work', { ...chain.save(), haul: { ...haul.save(), ...(rails.trip ? rails.landed() : null) } }); signal.addEventListener('abort', keep); let kept = 0;
    // ---------------------------------------------------------------- the machine yard
    let yardOpen = null; function yard() { const from = mode; panel.hide(); screen = 'yard'; mode = 'yard'; hud.hidden = true; paused = true; world.visible = false; yardOpen = H.makeYard(G, () => { yardOpen.close(); yardOpen = null; world.visible = true; mode = from; if (from === 'title') title(); else machines('play'); entered(); hud.hidden = true; }); }

    // ================================================================ keys, mouse, controller
    const play = () => !paused && (mode === 'fly' || mode === 'walk' || mode === 'drive');
    const kb = kit.keyboard(signal, (e) => {
      if (e.repeat) return; const k = e.code;
      if (k === 'Escape') { if (yardOpen) yardOpen.leave(); else if (screen === 'machines' || screen === 'work' || screen === 'ticket' || screen === 'book') { panel.el.querySelector('.btn--primary').click(); } else if (screen === 'pause') begin(); else pause(); return; }
      if (!play()) return;
      if (k === 'KeyF') { if (mode === 'fly') land(); else toFly(); } else if (k === 'KeyM' || k === 'Tab') { e.preventDefault(); machines('play'); } else if (k === 'KeyN') { duskTo = duskTo > 0.5 ? 0 : 1; duskAt = 420; } else if (k === 'KeyE') truckKey(); else if (k === 'KeyJ') work('play'); else if (k === 'KeyL') book('play'); else if (mode === 'drive' && k === 'KeyT') ticket(); else if (rails.trip && (k === 'KeyQ' || k === 'KeyR' || k === 'KeyG')) say('Not while the truck is on a tray or a train'); else if (mode === 'drive' && (k === 'KeyQ' || k === 'KeyR')) craneKey(k === 'KeyQ'); else if (mode === 'drive' && k === 'KeyG') { const did = truck.couple(); if (did === 'on' || did === 'off') sound.hit(0.8); say({ on: 'The wagon is hooked on', off: `The wagon stays here. ${key('G')} hooks it on again`, far: 'Back the truck up to the bar of the wagon', '': 'The crane is still at work' }[did], 3); asked = null; } else if (k === 'KeyV') { prefs.cam = (prefs.cam + 1) % CAMS.length; save(); say(CAMS[prefs.cam][0], 1.5); } else if (k === 'KeyH') { prefs.hints = !prefs.hints; save(); listKeys(); } else if (k === 'KeyP') { bare = !bare; hud.hidden = bare; }
      else if (/^Digit[1-4]$/.test(k)) { suit(Object.keys(SUITS)[+k[5] - 1]).then(() => { G.dwarf.b.visible = mode !== 'fly'; save(); }); }
    });
    const pad = kit.pad(signal, () => (yardOpen || !play() ? { stick: 'menu' } : mode === 'fly' ? { stick: 'none', a: 'Space', b: 'KeyC', rt: 'ShiftLeft', y: 'KeyF', back: 'KeyM', rs: 'KeyN' } : mode === 'drive' ? { stick: 'none', a: 'Space', x: 'KeyE', y: 'KeyF', back: 'KeyM', rs: 'KeyV', lb: rails.trip ? 'KeyX' : 'KeyQ', rb: 'KeyR', b: 'KeyG', ls: 'KeyT' } : { stick: 'none', a: 'Space', rt: 'Pad:line', lb: 'ShiftLeft', ls: 'KeyX', x: 'KeyE', y: 'KeyF', back: 'KeyM', rs: 'KeyV', b: 'KeyN' }));
    const key = (k) => (pad && pad.on ? { Q: 'LB', R: 'RB', G: 'B', W: 'RT', E: 'X', T: 'LS', X: mode === 'drive' ? 'LB' : 'LS' }[k] : k);
    function craneKey(load) {
      if (haul.busy) { haul.halt(); say('The crane stops when this piece is down', 2.5); return; } if (load ? haul.load() : haul.put()) { asked = null; say(''); return; } const l = haul.look();
      say(abs(truck.speed) > 0.6 ? 'Stop first' : l.note || (load ? (l.load ? l.load.text : 'Nothing to load here. Stop beside a heap of boards or iron') : haul.bed.length ? 'There is no room to put it down here' : 'The bed is empty'), 3.5);
    }
    const isLocked = () => document.pointerLockElement === canvas; canvas.tabIndex = -1;
    function lock() { if (isLocked() || !canvas.requestPointerLock || (pad && pad.on)) return; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* the mouse is dragged instead */ } }
    function unlock() { lineHeld = false; if (isLocked()) document.exitPointerLock(); }
    const turnBy = (x, y) => { const k = 0.0023 * (wide / 72); yaw = wrap(yaw - x * k); pitch = clamp(pitch - y * k, -1.5, 1.5); still = 0; };
    document.addEventListener('pointerlockchange', () => { const now = isLocked(); if (locked && !now && play()) pause(); locked = now; }, { signal });
    canvas.addEventListener('pointerdown', (e) => { if (!play()) return; canvas.focus({ preventScroll: true }); if (isLocked() || e.button === 2) { lineHeld = true; return; } lock(); dragging = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }, { signal });
    window.addEventListener('pointerup', () => { lineHeld = false; dragging = null; }, { signal }); canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    window.addEventListener('pointermove', (e) => { if (!play()) return; if (isLocked()) turnBy(clamp(e.movementX, -300, 300), clamp(e.movementY, -300, 300)); else if (dragging) { turnBy((e.clientX - dragging.x) * 1.4, (e.clientY - dragging.y) * 1.4); dragging = { x: e.clientX, y: e.clientY }; } }, { signal });
    canvas.addEventListener('wheel', (e) => { if (!play()) return; e.preventDefault(); if (mode === 'fly') { wheel = clamp(wheel * exp(-e.deltaY * 0.0012), 0.1, 8); say(`Speed ${wheel.toFixed(1)}`, 1); } else camBack = clamp(camBack * exp(e.deltaY * 0.001), 1.2, 30); }, { signal, passive: false });
    kit.onHide(signal, () => pause());
    const read = () => { const d = kb.isDown, x = (d('KeyD') ? 1 : 0) - (d('KeyA') ? 1 : 0) + pad.x, y = (d('KeyW') ? 1 : 0) - (d('KeyS') ? 1 : 0) - pad.y; return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), up: (d('Space') ? 1 : 0) - (d('KeyC') ? 1 : 0), fast: d('ShiftLeft', 'ShiftRight'), jump: d('Space'), line: lineHeld || d('KeyR', 'Pad:line') }; };
    const byKeys = (dt) => { const d = kb.isDown, x = (d('ArrowRight') ? 1 : 0) - (d('ArrowLeft') ? 1 : 0) + pad.rx * 1.5, y = (d('ArrowUp') ? 1 : 0) - (d('ArrowDown') ? 1 : 0) - pad.ry * 1.1; if (x || y) { yaw = wrap(yaw - x * dt * 1.7); pitch = clamp(pitch + y * dt * 1.2, -1.5, 1.5); } };

    // ================================================================ one step
    function flying(dt, i) {
      const f = facing(), r = V(-cos(yaw), 0, sin(yaw)), high = max(0, eye.y - Land.at(eye.x, eye.z)), pace = (14 + min(high, 900) * 0.35) * wheel * (i.fast ? 5 : 1), want = V().addScaledVector(f, i.y).addScaledVector(r, i.x); want.y += i.up; want.multiplyScalar(pace); vel.lerp(want, 1 - exp(-dt * 5)); eye.addScaledVector(vel, dt);
      eye.x = clamp(eye.x, -Land.HALF, Land.HALF); eye.z = clamp(eye.z, -Land.HALF, Land.HALF); eye.y = clamp(eye.y, Land.foot(eye.x, eye.z, 0) + 0.7, 3000); speed = vel.length();
    }
    function walking(dt, i) {
      const f = facing(), c = [eye.x, eye.y, eye.z], ev = dw.step(dt, { x: i.x, y: i.y, yaw, jump: i.jump, fast: i.fast, line: i.line, aim: { from: c, way: [f.x, f.y, f.z] } }); yaw = wrap(yaw + (dw.turned || 0)); speed = hypot(dw.v[0], dw.v[2]);
      for (const e of ev) {
        if (e.kind === 'land') { sound.hit(min(1, e.hard / 10)); if (!e.who && e.hard > 5) fx.puff(dw.p, { n: 6, size: 0.7, wide: 1.6, life: 1.1, strong: 0.5 }); shake = max(shake, min(0.1, e.hard * 0.008)); } else if (e.kind === 'shot') sound.line(); else if (e.kind === 'miss') say('Nothing to hold on to within 170 m', 1.6); else if (e.kind === 'arrive') sound.hit(0.7); else if (e.kind === 'blown') { shake = max(shake, 0.3); fx.puff(dw.p, { n: 14, size: 3, wide: 7, life: 2.2 }); say('Too close to the foot', 2); }
      }
      const n = floor(dw.gone / 1.05); if (dw.mode === 'walk' && n !== foot && dw.pace > 0.6) { foot = n; const w = Land.mix(dw.p[0], dw.p[2]); sound.foot(dw.on ? 'iron' : dw.wet > 0.08 ? 'water' : Land.town(dw.p[0], dw.p[2], -20) ? 'stone' : w[0] > 0.5 ? 'snow' : w[1] > 0.5 ? 'ice' : 'earth'); if (dw.wet > 0.15) fx.puff([dw.p[0], dw.p[1] + min(0.9, dw.wet), dw.p[2]], { n: 2, size: 0.35, wide: 0.7, life: 0.6, strong: 0.7, colour: 2 }); else if (!dw.on && dw.pace > 6) fx.puff(dw.p, { n: 1, size: 0.35, life: 0.7, strong: 0.35 }); }
      const who = dw.on && dw.on.who ? dw.on.who : dw.hook && dw.hook.who; if (who && who.set) { if (ride !== who.set.id) { ride = who.set.id; place.textContent = `${who.set.name} to ${rails.next(who.set, 1)[0].halt.name}`; regionAt = t; place.classList.add('is-on'); } } else if (who && who.tall > 20 && ride !== who.key) { if (ride !== undefined && ride !== who.key) place.textContent = who.name; ride = who.key; regionAt = t; place.classList.add('is-on'); } else if (!who) ride = '';
    }
    function pose(dt) {
      const { d, b } = G.dwarf; head.on = false; if (mode === 'walk') b.visible = CAMS[prefs.cam][1] > 0 && !tight; if (!b.visible) return; let what = 'stand', o = { dt };
      if (mode === 'title') { b.position.set(HOME.stand[0], Land.at(...HOME.stand), HOME.stand[1]); b.rotation.y = 0.8; d.pose('stand', t, { dt, nod: -0.2 }); return; }
      if (mode === 'drive') { const p = burrow.world([0.56, 1.72, 1.86]); b.position.set(p[0], p[1], p[2]); b.rotation.set(burrow.pitch, burrow.yaw, burrow.roll, 'YXZ'); d.pose('sit', t, { dt, look: clamp(-truck.steer * -0.01, -0.4, 0.4) }); return; }
      b.position.set(dw.p[0], dw.p[1], dw.p[2]); b.rotation.set(0, dw.yaw, 0); const f = facing(); head.on = dusk > 0.45 || air.cave > 0.4; head.at.set(dw.p[0] + f.x * 3.5, dw.p[1] + 1.5 + max(-0.6, f.y * 3.5), dw.p[2] + f.z * 3.5); const nod = clamp(-pitch * 0.55, -0.6, 0.3), turn = clamp(wrap(yaw - dw.yaw) * 0.6, -0.9, 0.9);
      if (dw.mode === 'walk') { if (dw.pace > 0.35) what = 'walk'; else if (still > 40) what = 'sit'; } else if (dw.mode === 'climb') what = 'climb'; else if (dw.mode === 'line' || dw.mode === 'hang') what = 'hang'; else what = dw.v[1] > 1 || dw.burn ? 'rise' : 'fall';
      d.pose(what, t, { ...o, gone: dw.gone, speed: dw.pace, nod: what === 'walk' ? 0 : nod, look: what === 'stand' || what === 'hang' ? turn : 0, climb: dw.climbed || 0 });
    }
    function camera(dt) {
      if (mode === 'walk' || mode === 'drive') {
        const [name, far, up] = CAMS[prefs.cam], first = far === 0, f = facing(), drive = mode === 'drive', c = drive ? burrow.world(first ? [0, 3.1, 2.4] : [0, 3.4 + 1.3 * train, -5 * train]) : [dw.p[0], dw.p[1] + up, dw.p[2]]; void name; let l = first ? 0 : drive ? max(11, far * 3) + 7 * train * (1 - craning) + 3 * craning : (far * camBack) / 3.4;
        train += clamp((haul.hooked ? 1 : 0) - train, -dt, dt); craning += clamp((haul.busy ? 1 : 0) - craning, -dt * 0.8, dt * 0.8); if (drive && !first && craning > 0) { const k = craning * craning * (3 - 2 * craning), w = dray.world([0, 2.6, 1]); for (let i = 0; i < 3; i++) c[i] += (w[i] - c[i]) * k; } // the whole train in the picture, and the crane while it works
        const off = drive ? 0 : 0.2; // it stands a little to one side, so that he is not in the way
        if (l && !drive) { S.near(c, 190); const w = [-f.x - cos(yaw) * off, -f.y, -f.z + sin(yaw) * off], k = hypot(...w), hit = S.ray(c, w.map((v) => v / k), l * k + 0.4); if (hit) l = max(0, (hit.t - 0.3) / k); for (let q = 0.5; q < l; q += 0.2) if (solid(c[0] + w[0] * q, c[2] + w[2] * q, c[1] + w[1] * q, 0.2)) { l = max(0, q - 0.3); break; } tight = l < min(far, tight ? 1.75 : 1.45); if (tight) { l = 0; c[1] = dw.p[1] + CAMS[3][2]; } } else tight = false; // no room behind him: his own eyes
        // low over the ground and looking up is where giants are giants: the eye slides along the ground, never through it
        const aside = first ? 0 : l * off; eye.set(c[0] - f.x * l - cos(yaw) * aside, c[1] - f.y * l, c[2] - f.z * l + sin(yaw) * aside); if (first && drive) eye.set(...burrow.world([0.56, 3.0, 1.9])); const g = Land.foot(eye.x, eye.z, -0.05) + (drive ? 0.8 : 0.24); if (eye.y < g && !first) eye.y = g;
      }
    }
    const SHOTS = [['cloudwader', 1.05, 0.05, 0.5], ['sleeper', 1.25, 0.03, 0.5], ['graveyard', 1.3, 0.12, 0.35], ['millstone', 1.5, 0.05, 0.45], ['lamplighter', 1.1, 0.04, 0.5], ['basker', 1.0, 0.1, 0.4], ['ropewalk', 1.6, 0.1, 0.5], ['halfmoon', 1.3, 0.08, 0.5]]; let shot = 0, shotAt = -99;
    function showing() { // behind the menu: one giant after another, from near the ground
      if (t - shotAt > 14) { shotAt = t; if (t > 1) shot = (shot + 1) % SHOTS.length; hurry(); } const [id, far, up, high] = SHOTS[shot], a = life.find(id), R = max(a.model.box[1][0], a.model.box[1][2], a.tall * 0.5), w = a.yaw + 0.6 + shot + (t - shotAt) * 0.008, x = a.x + sin(w) * R * (far + 0.6), z = a.z + cos(w) * R * (far + 0.6); eye.set(x, max(Land.at(x, z), 0) + max(2, a.tall * up), z); lookAt(a.x, a.y + a.tall * high, a.z); yaw += 0.34;
    }
    function weather(dt) {
      if ((duskAt -= dt) < 0) { duskTo = duskTo > 0.5 ? 0 : 1; duskAt = duskTo ? 200 : 420; } dusk += clamp(duskTo - dusk, -dt / 14, dt / 14); const w = Land.mix(eye.x, eye.z), r = hypot(eye.x - hole.x, eye.z - hole.z), cave = clamp((hole.r + 60 - r) / 90, 0, 1) * clamp((30 - eye.y) / 60, 0, 1), k = look.warm < 3 ? 1 : 1 - exp(-dt * 1.4), d = dusk * 0.85;
      { const off = clamp(-Land.plain(eye.x, eye.z) / 40, 0, 0.75); for (let i = 0; i < 7; i++) w[i] *= 1 - off; w[1] += off; } // out at sea it is sea air, whatever land is near
      KINDS.forEach((n, i) => { air[n] += (w[i] * (1 - d) * (1 - cave) - air[n]) * k; }); air.dusk += (d * (1 - cave) - air.dusk) * k; air.cave += (cave - air.cave) * k; look.setAir(air);
      // how far one can see comes and goes over some minutes; from high up the air is thinner still
      const clear = 1.5 + 0.9 * sin(t * 0.021 + 1.2) + 0.35 * sin(t * 0.057), u = look.u, lift = clamp((eye.y - 120) / 700, 0, 1), over = clamp((eye.y - 430) / 200, 0, 1); G.sight = (1 / u.uAir.value.x) * clear * (1 + lift * 4.5); u.uAir.value.x = 1 / G.sight; u.uAir.value.y *= 1.5; u.uDeck.value.set(390 + 40 * sin(t * 0.013), 520 + 40 * sin(t * 0.017), 0.009 - 0.004 * over, (0.72 + 0.16 * sin(t * 0.011)) * (1 - 0.42 * over)); u.uL.value.copy(DAY).lerp(EVE, dusk).normalize();
      G.flakes = { flakes: (air.snow * 0.8 + air.sea * 0.5 + air.canyon * 0.22 + air.forest * 0.25 + air.heath * 0.12 + air.cinder * 0.6 + air.pit * 0.12 + air.cave * 0.5) * (r < 1e9 ? 1 : 0), tint: air.cave > 0.5 ? [1, 0.55, 0.8] : air.canyon > 0.5 ? [0.75, 0.6, 0.45] : air.forest > 0.5 ? [0.85, 0.9, 0.6] : air.cinder > 0.5 ? [0.35, 0.33, 0.33] : air.heath + air.pit > 0.5 ? [0.9, 0.85, 0.7] : [0.95, 0.97, 1], big: air.canyon > 0.5 ? 0.02 : 0.032, go: air.cave > 0.5 ? [0.1, 0.35, 0.1] : air.forest > 0.5 ? [0.25, -0.12, 0.2] : air.cinder > 0.5 ? [0.5, -0.35, 0.3] : air.heath + air.pit > 0.5 ? [1.1, 0.02, 0.6] : [1.6 + sin(t * 0.3), air.canyon > 0.5 ? -0.1 : -1.1, 0.9], dark: dusk };
    }
    function footfalls(events) {
      for (const e of events) { if (e.kind !== 'step') continue; const d = hypot(e.at[0] - eye.x, e.at[1] - eye.y, e.at[2] - eye.z), size = e.size; if (d < 2600) sound.step(d, size / 10); const r = (e.who.gait.foot || size * 0.05) * 1.1; if (e.at[1] < -1 && size > 20) { if (d < 3200) { const at = [e.at[0], 0.5, e.at[2]]; fx.puff(at, { n: size > 300 ? 34 : 14, size: r * 0.7, wide: r * 2.4, life: 2.4 + r * 0.07, up: 1.5, strong: 0.95, colour: 2 }); fx.puff(at, { n: 6, size: r * 1.1, wide: r * 0.5, life: 2 + r * 0.05, up: 2.4, strong: 0.9, colour: 2 }); } } else if (d < 1800 && size > 20) fx.puff(e.at, { n: size > 300 ? 26 : 12, size: r * 0.55, wide: r * 2.2, life: 3 + r * 0.12, up: 0.5, strong: 0.75 }); if (d < 900 && prefs.shake === 'on' && !calm) queue.push([t + d / 900, clamp((size / 1000) * (90 / (d + 60)) * 0.55, 0, 0.4)]); }
      while (queue.length && queue[0][0] <= t) shake = max(shake, queue.shift()[1]);
    }
    const queue = [], TRAIN = new Set([burrow, dray]);
    /** People keep out of the way of trucks, and trucks out of the way of people. */
    const cars = life.all.filter((a) => a.road), inWay = []; function traffic(dt) {
      inWay.length = 0; for (const a of cars) if (hypot(a.x - eye.x, a.z - eye.z) < 600) inWay.push({ x: a.x, z: a.z, fast: a.pace, wide: a.id === 'longhorn' ? 34 : a.id === 'hauler' ? 10 : 5 }); if (mode === 'walk') inWay.push({ x: dw.p[0], z: dw.p[2] }); if (mode === 'drive') inWay.push({ x: burrow.x, z: burrow.z, fast: abs(truck.speed), wide: 5 }, { x: dray.x, z: dray.z, fast: haul.pace, wide: 5 }); folk.step(dt, [eye.x, eye.y, eye.z], inWay);
      life.near = folk.all.filter((w) => w.far < 420 && abs(Land.road(w.x, w.z)) < 9.5).map((w) => ({ x: w.x, z: w.z, r: 0.3 })); if (mode === 'walk') life.near.push({ x: dw.p[0], z: dw.p[2], r: 0.4 }); life.near.push({ x: burrow.x, z: burrow.z, r: 3 }, { x: dray.x, z: dray.z, r: 3 });
    }
    // ---------------------------------------------------------------- the goods: what one hears, sees and reads of them
    /** Where to go next: in words at the top, a mark in the picture, and along the road while he drives. */
    let way = null, wayI = 0, wayTo = '', wayAt = -9, asked = null, askAt = 0, goal = null;
    function guide(dt) {
      goal = haul.goal(); task.hidden = !goal; if (goal) { if (task.firstChild.textContent !== goal.text) task.firstChild.textContent = goal.text; if (task.lastChild.textContent !== goal.about) task.lastChild.textContent = goal.about; }
      let p = null, left = 0; if (goal && !(goal.wait && hypot(goal.x - eye.x, goal.z - eye.z) < 25)) {
        const y = goal.sea ? 9 : max(0, Land.at(goal.x, goal.z)) + 6; p = [goal.x, y, goal.z]; left = hypot(goal.x - eye.x, goal.z - eye.z);
        if (mode === 'drive' && !goal.wait && !rails.trip) { const to = `${round(goal.x)} ${round(goal.z)}`; let r = way && H.along(way, wayI, burrow.x, burrow.z, 70 + abs(truck.speed) * 4); if (t - wayAt > 2 && (to !== wayTo || !r || r.off > 130)) { way = H.route([burrow.x, burrow.z], [goal.x, goal.z]); wayI = 0; wayTo = to; wayAt = t; r = H.along(way, 0, burrow.x, burrow.z, 70); } if (r) { wayI = r.i; left = r.left + r.off; if (left > 190) p = [r.mark[0], max(0, Land.at(...r.mark)) + 3, r.mark[1]]; } }
      }
      pin.hidden = !p || (left < 14 && mode !== 'fly'); if (!pin.hidden) {
        const f = facing(), r = [-cos(yaw), 0, sin(yaw)], u = [r[1] * f.z - r[2] * f.y, r[2] * f.x - r[0] * f.z, r[0] * f.y - r[1] * f.x], d = [p[0] - eye.x, p[1] - eye.y, p[2] - eye.z], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = dot(d, [f.x, f.y, f.z]), W = root.clientWidth, T = root.clientHeight, k = T / 2 / tan((wide * PI) / 360) / max(0.01, abs(z)); let x = dot(d, r) * k, y = -dot(d, u) * k; const a = W / 2 - 60, b = T / 2 - 90, out = z < 0 || abs(x) > a || abs(y) > b;
        if (out) { if (z < 0) { y = abs(y) + 1; } const q = min(a / max(1e-3, abs(x)), b / max(1e-3, abs(y))); if (z < 0 || q < 1) { x *= q; y *= q; } } pin.style.transform = `translate(${(W / 2 + x).toFixed(1)}px, ${(T / 2 + y).toFixed(1)}px)`; pin.firstChild.style.transform = `rotate(${out ? atan2(y, x) * 57.3 - 90 : 0}deg)`; const n = metres(left); if (pin.lastChild.textContent !== n) pin.lastChild.textContent = n;
      }
      // what the crane could do from here
      if (mode !== 'drive' && !onRails() && !carRows().length) { if (acts.firstChild) acts.replaceChildren(); return; } if ((askAt -= dt) > 0 && asked) return; askAt = 0.16; asked = mode !== 'drive' || rails.trip ? {} : haul.look(); const L = [...railRows(), ...carRows()], row = (k, text, off) => L.push([k, text, off ? 'is-off' : '']);
      if (mode !== 'drive' || rails.trip) { /* nothing for the crane */ } else if (asked.busy) row('', `${asked.does || 'The crane folds up'}`); else { if (asked.load) row(key('Q'), asked.load.text, !asked.load.can); if (asked.put) row(key('R'), asked.put.text); if (!haul.hooked && truck.canCouple()) row(key('G'), 'Hook the wagon on'); if (asked.note) row('', asked.note); }
      const now = JSON.stringify(L); if (now !== guide.was || !acts.firstChild) { guide.was = now; acts.replaceChildren(...L.map(([k, text, c]) => h('p', { class: c }, k ? h('kbd', {}, k) : null, text))); }
    }
    function hauling(dt) {
      for (const e of haul.events) {
        const o = e.o, P = o && H.PARTS[o.part]; if (e.kind === 'grip' || e.kind === 'set') { const d = hypot(e.at[0] - eye.x, e.at[1] - eye.y, e.at[2] - eye.z); if (d < 140) sound.hit((e.kind === 'set' ? 0.5 + (e.hard || 0) * 0.6 : 0.4) * (1 - d / 140)); if (e.kind === 'set' && d < 200) fx.puff(e.at, { n: 5, size: 0.5, wide: 1.6, life: 1, strong: 0.4 }); if (d < 30 && prefs.shake === 'on' && !calm) shake = max(shake, 0.03 + (e.hard || 0) * 0.05); continue; }
        if (e.kind === 'start') say(`${o.name} starts to build the ${P.name}`, 5); else if (e.kind === 'made') { say(`The ${P.name} is ready in ${o.name}`, 6); sound.chime(); } else if (e.kind === 'landed') say('His crew takes it from here', 5);
        else if (e.kind === 'in') { say(`${P.done}. ${haul.fitted} of 7`, 9); sound.horn(away(sleeper), 0.62); const next = haul.orders.filter((q) => q.state < 4).sort((a, b) => hypot(a.a.x - burrow.x, a.a.z - burrow.z) - hypot(b.a.x - burrow.x, b.a.z - burrow.z))[0]; if (next) haul.follow(next.i); way = null; keep(); }
        else if (e.kind === 'awake') { place.textContent = 'The Sleeper is awake'; regionAt = t + 6; place.classList.add('is-on'); ride = ''; sound.horn(away(sleeper) * 0.4, 0.4); shake = max(shake, calm || prefs.shake !== 'on' ? 0 : 0.25); keep(); }
        else if (e.kind === 'done' && mode === 'drive') { if (e.full && e.n) say('The bed is full', 2.5); asked = null; keep(); }
      }
      let d = 700, b = null; for (const o of haul.orders) if (o.state === 1) { const l = hypot(o.a.x - eye.x, o.a.z - eye.z); if (l < d) { d = l; b = o; } } weld.on = !!b; if (b) { const P = H.PARTS[b.part], p = b.a.world([-1.5 + (b.a.rig.get('head') || 0), 0.95 + P.h * 0.75, clamp(-3.4 + (6.8 * b.t) / 45, -3, 3)]), k = 0.6 + 0.4 * sin(t * 47) * sin(t * 31); weld.at.set(p[0], p[1] + 0.4, p[2]); weld.colour.set(0.7 * k, 0.85 * k, k); if (d < 220 && Math.random() < dt * 24) fx.puff(p, { n: 2, size: 0.12, wide: 0.5, up: 1.4, colour: 1, life: 0.7 }); }
    }
    /** Something new for the logbook. A place gets its name across the picture and its story below. */
    function finding(dt) {
      log.step(dt, mode === 'drive' ? [burrow.x, burrow.y, burrow.z] : dw.p, mode); if (!log.events.length) return; const f = log.events.find((e) => e.kind === 'find'), e = f || log.events[0], more = log.events.length - 1; keep();
      if (f) { place.textContent = f.name; region = f.name; regionAt = t + 4; place.classList.add('is-on'); sound.chime(); say(f.text, 11); } else say(`In the logbook: ${e.name}${more ? ` and ${more} more` : ''}. ${log.n} of ${log.all}`, 3.5);
    }
    const tower = life.find('upfoot'), lifter = life.find('climber'), atop = life.find('upstop');
    /** The clock of the car on the Upline, for whoever stands on its deck, in it or at the top. */
    function carRows() { const w = aboard(); if (!w || (w !== tower && w !== lifter && w !== atop)) return []; const q = H.upline(life.t), L = [], top = w === atop; if (w === lifter) L.push(['', q.at ? `It ${q.at === 'deck' ? 'goes up' : 'goes down'} in ${clock(q.left)}` : `${round(lifter.y).toLocaleString('en')} m up. ${q.to === 'top' ? 'Topside' : 'The deck'} in ${clock(q.left)}`]); else if (w === tower && dw.p[1] < 100) L.push(['', 'The lift goes to the deck']); else { const s = q.until(top ? 'top' : 'deck'); L.push(['', s ? `The car is here in ${clock(s)}` : `The car is here. It leaves in ${clock(q.left)}`]); } L.push([key('X'), 'Hold: time runs faster']); return L; }
    // ---------------------------------------------------------------- the Hoop: what one hears, sees and reads of its trains
    const aboard = () => (mode === 'walk' && ((dw.on && dw.on.who) || (dw.near && dw.near.who))) || null, onRails = () => { const w = aboard(); return w && (w.set || w.halt) ? w : null; }, clock = (v) => (v < 60 ? `${max(1, round(v))} s` : `${floor(v / 60)}:${String(floor(v % 60)).padStart(2, '0')} min`);
    /** What he could do here, and when the next train comes: [key, words, dim]. */
    function railRows() {
      const L = []; if (mode === 'drive') { const q = rails.trip; if (q) { const w = rails.tells(); L.push(['', w.in ? `${w.text}${q.state === 'ride' ? '' : ','} ${clock(w.in)}` : w.text]); if (q.state === 'wait') L.push([key('T'), 'Go down again']); if (q.state === 'ride') L.push([key('T'), 'Get off somewhere else'], [key('E'), 'Walk about in the train']); if (q.state === 'wait' || q.state === 'ride') L.push([key('X'), 'Hold: time runs faster']); } else if (rails.offer()) L.push([key('T'), 'Take the train']); return L; }
      const w = onRails(); if (!w) return L; if (w.set) { const n = w.set.now, to = rails.next(w.set, 1)[0]; L.push(['', n.halt ? `${n.halt.name}. It leaves in ${clock(n.wait)}` : `Next: ${to.halt.name}, ${clock(to.in)}`]); } else for (const b of rails.board(w.halt)) L.push(['', `${b.line.id === 'out' ? 'A' : 'B'}: ${b.set.name} to ${b.to.name}, ${b.in < 1 ? 'here now' : clock(b.in)}`]); L.push([key('X'), 'Hold: time runs faster']); return L;
    }
    function railing() {
      for (const e of rails.events) {
        const p = e.trip ? e.at : [e.set.ferry.x, e.set.ferry.y, e.set.ferry.z], d = hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z); if (e.kind === 'stands' && e.set) { if (d < 160) sound.chime(); } else if (e.kind === 'leaves') { if (d < 160) sound.hit(0.5 * (1 - d / 160)); } else if (d < 200) sound.hit(0.9);
        if (e.kind === 'down') { say(`${R_.halts.find((q) => q.id === e.halt).name}. The truck is on the ground`, 4); if (mode === 'drive') { truck.start(); yaw = burrow.yaw; } listKeys(); asked = null; way = null; keep(); } else if (e.kind === 'hooks' && !e.on && mode === 'walk' && onRails() && onRails().set === e.trip.set) say('Your truck gets off here', 6);
      }
    }
    /** The nearest train: how loud it is, and how high it sings; and the spray or the snow behind it. */
    function rushing(dt) {
      const on = onRails(), ride_ = on && on.set ? on.set : mode === 'drive' && rails.trip && rails.trip.state === 'ride' ? rails.trip.set : null; let loud = 0, pitch = 1; if (ride_) { loud = 0.3 * (ride_.now.v / 125) + 0.03; pitch = 0.5 + ride_.now.v / 125; }
      for (const S of rails.sets) { const v = S.now.v; if (S === ride_ || v < 3) continue; let d = 1e9, b = null; for (const a of S.cars) { const l = hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z); if (l < d) { d = l; b = a; } } if (d > 1500) continue; const k = clamp(1 - d / 900, 0, 1) ** 2 * (0.15 + v / 125); if (k > loud) { loud = min(1, k); const f = b.turn ? -1 : 1, to = ((eye.x - b.x) * sin(b.yaw) + (eye.z - b.z) * cos(b.yaw)) * f / max(d, 1); pitch = (0.5 + v / 125) * (1 + 0.22 * to); }
        const z = S.cars[6], g = Land.plain(z.x, z.z), low = max(0, g), up = z.y - low; if (v > 35 && up < 46 && Math.random() < dt * 20) fx.puff([z.x, low + (g < -1 ? 0.4 : 1), z.z], { n: 2, size: 2.4, wide: 6, up: 1.4, life: 3.4, strong: 0.55 * (1 - up / 60), colour: g < -1 ? 2 : 0 }); }
      return { train: loud, sing: pitch };
    }
    function readouts(dt) {
      if (hintLeft > 0 && (hintLeft -= dt) <= 0) hint.classList.remove('is-on'); if (bare) return;
      const w = Land.mix(eye.x, eye.z), i = w.indexOf(max(...w)), T = Land.town(eye.x, eye.z, 30), wet = Land.plain(eye.x, eye.z) < -25, name = T ? T.name : wet && hypot(eye.x - 2100, eye.z + 2400) < 2000 ? 'The Sound' : wet ? region : H.PLACES.NAMES[i]; if (name !== region && (T || wet || w[i] > 0.7) && !ride) { region = name; place.textContent = name; regionAt = t; place.classList.add('is-on'); } if (t - regionAt > 4) place.classList.remove('is-on');
      const a = seen(); if (a !== target) { target = a; tag.hidden = !a; if (a) tag.firstChild.textContent = a.find && !log.has(a.find.id) ? 'What is that?' : a.name; } if (a) { const n = a.tall / 1.4, does = a.set ? (a.set.now.halt ? `It stands at ${a.set.now.halt.name}` : `${round(a.set.now.v * 3.6)} km/h, to ${rails.next(a.set, 1)[0].halt.name}`) : chain.tells(a); tag.lastChild.textContent = `${tallness(a)}, ${a.set ? 'a train of seven' : n >= 3 ? `${round(n)} dwarves` : 'about three of you'}. ${metres(max(0, away(a) - a.tall * 0.4))} away${does ? `. ${does}` : ''}`; }
      guide(dt); const aim = mode === 'walk' && (floor(t * 12) !== readouts.at) ? ((readouts.at = floor(t * 12)), dw.aimed({ from: [eye.x, eye.y, eye.z], way: facing().toArray() })) : undefined; if (aim !== undefined) cross.classList.toggle('is-on', !!aim); cross.hidden = mode === 'drive';
      tankBox.hidden = mode !== 'walk' || dw.tank > H.WALK.TANK - 0.01; tank.style.width = `${(dw.tank / H.WALK.TANK) * 100}%`; const high = eye.y - max(0, Land.at(eye.x, eye.z));
      info.textContent = mode === 'fly' ? `${round(high)} m up, ${round(speed * 3.6)} km/h` : mode === 'drive' ? `${round((rails.trip ? (rails.trip.state === 'ride' ? rails.trip.set.now.v : 0) : abs(truck.speed)) * 3.6)} km/h` : onRails() && onRails().set ? `${round(onRails().set.now.v * 3.6)} km/h` : dw.high > 3 ? `${round(dw.high)} m up` : '';
      if (mode === 'walk' && !hint.classList.contains('is-on') && hypot(dw.p[0] - burrow.x, dw.p[2] - burrow.z) < 14 && !readouts.told) { readouts.told = true; say('E: drive the truck', 4); }
    }

    // ---------------------------------------------------------------- how sharp the picture is: as sharp as the PC keeps up with
    // How much is drawn, best first: the size of the picture, and how much is left out (look.ease). Auto goes down when frames
    // take longer than 25 ms, and up again after a while, but not to a step that was too slow before.
    const EASE = [[1, 0], [0.85, 0], [0.75, 1], [0.64, 1], [0.55, 2], [0.45, 2], [0.4, 3]]; let level = 0, best = 0, scale = 1, mean = 16, wait = 0, last = 0;
    function fit(now) {
      const gap = last ? min(400, now - last) : 16; last = now; mean += (gap - mean) * 0.06; if (!soft && prefs.graphics === 'auto' && ++wait > 70) { if (mean > 25 && level < EASE.length - 1) { level++; best = level; wait = 0; mean = 17; } else if (mean < 17.6 && wait > 900) { if (level > best) level--; else if (best > 0) best--; wait = 0; } } [scale, look.ease] = soft ? [1, 3] : EASE[prefs.graphics === 'low' ? 5 : prefs.graphics === 'high' ? 0 : level];
      const w = root.clientWidth || 800, hh = root.clientHeight || 600, dpr = min(window.devicePixelRatio || 1, 1.5), k = soft ? min(1, 300 / hh) : scale * dpr; look.size(w * k, hh * k);
    }
    G.drawWorld = (o) => look.frame({ eye: o.eye, aim: o.aim, fov: o.fov, time: Land.time, ...o });

    const frame = (dt, now, draw = true) => {
      fit(now); if (yardOpen) { t += dt; yardOpen.step(dt); return; }
      const go = !paused || mode === 'title', step = go ? dt : 0; t += step;
      if (go) {
        const i = read(); if (play()) byKeys(dt); still = i.x || i.y || i.jump || i.line ? 0 : still + dt;
        // held: time runs faster, for as long as the PC keeps up, but not into the halt where the truck gets off
        if (play() && kb.isDown('KeyX') && ((mode === 'drive' && rails.trip && (rails.trip.state === 'wait' || (rails.trip.state === 'ride' && rails.trip.set.line.when(rails.trip.to, rails.trip.set.t) > 6))) || onRails() || carRows().length)) { const from = performance.now(); for (let n = 0; n < 8 && performance.now() - from < 13; n++) { traffic(step); life.step(step); hauling(step); railing(); if (mode === 'walk') dw.step(step, { x: 0, y: 0, yaw }), (yaw = wrap(yaw + (dw.turned || 0))); if (mode === 'drive' && !rails.trip) break; } }
        const wasYaw = burrow.yaw; traffic(step); pacedTo(); const ev = life.step(step).slice(); pacing(step); hauling(step); railing(); if (!paused) finding(step); if (mode === 'fly') flying(dt, i); else if (mode === 'walk') walking(dt, i); else if (mode === 'drive' && rails.trip) { truck.speed = 0; yaw = wrap(yaw + wrap(burrow.yaw - wasYaw)); } else if (mode === 'drive') { S.skip = haul.hooked ? TRAIN : burrow; S.near([burrow.x, burrow.y, burrow.z], 30); for (const e of truck.step(dt, { x: i.x, y: i.y || pad.rt - pad.lt, brake: i.jump })) { sound.hit(e.hard); shake = max(shake, e.hard * 0.2); } S.skip = null; if (abs(truck.speed) > 4 && Math.random() < dt * 14) fx.puff(burrow.world([Math.random() < 0.5 ? 1.2 : -1.2, 0.2, -7]), { n: 1, size: 0.9, life: 1.6, strong: 0.4 }); if (!kb.isDown('ArrowLeft', 'ArrowRight') && !dragging && still > 0.6) yaw = wrap(yaw + wrap(burrow.yaw - yaw) * (1 - exp(-dt * (abs(truck.speed) > 3 ? 1.6 : 0)))); } else showing();
        camera(dt); footfalls(ev); weather(step);
        // in thick air only the lamps of a machine are left
        for (const a of life.all) { bodies.get(a).matrix.fromArray(a.m); const d = away(a), b = bodies.get(a); b.visible = d < min(a.tall / (look.u.uPix.value * 1.2), (a.R * 2) / (look.u.uPix.value * (a.tall < 60 ? 9 + look.ease * 4 : 2))) + 60; const solid = d - a.R < G.sight * 4.6; for (const c of b.children) if (c.userData.tall) c.visible = solid; if (a.lamps) for (const l of a.lamps) { l.on = d < a.tall + 420; if (l.on) l.at.set(...a.world(l.p, l.bone)); } }
        pose(dt); const hook = mode === 'walk' && dw.hook && G.dwarf.b.visible; if (hook) { const p = dw.now(dw.hook), a = dw.p, s = dw.yaw; fx.line([a[0] - cos(s) * 0.1 + sin(s) * 0.16, a[1] + 1.45, a[2] + sin(s) * 0.1 + cos(s) * 0.16], p, dw.mode === 'line' ? 1 : 0.6); } else fx.line(null); fx.jets(dw.p, dw.yaw, mode === 'walk' && dw.mode === 'fall' && dw.burn ? 1 : 0); sound.jet(mode === 'walk' && dw.mode === 'fall' && dw.burn ? 1 : 0);
        look.u.uTime.value = Land.time; fx.step(step, eye, t, G.flakes); ground.follow(eye, 5); crowd.step(eye, facing(), life, [1, 0.8, 0.55, 0.35][look.ease]); country.follow(eye, mode === 'walk' ? V(...dw.p) : null, [1, 0.75, 0.5, 0.25][look.ease]); track.follow(eye, [1, 0.8, 0.6, 0.4][look.ease]); track.signs(step, life, eye);
        let hum = 0; for (const a of life.all) if (a.tall > 20) { const d = max(0, away(a) - a.tall * 0.5); hum = max(hum, clamp(1 - d / (a.tall * 1.6 + 60), 0, 1)); } const high = clamp((eye.y - Land.at(eye.x, eye.z)) / 400, 0, 1); sound.air({ ...rushing(step), wind: clamp(0.25 + high * 0.6 + speed / 120, 0, 1), height: high, cave: air.cave, hum, motor: mode === 'drive' ? 0.4 + abs(truck.speed) / 30 : 0, crane: haul.busy ? clamp(1 - hypot(dray.x - eye.x, dray.z - eye.z) / 90, 0, 1) * min(1, abs(haul.crane.phi.v) * 1.4 + abs(haul.crane.h.v) * 0.4 + abs(haul.crane.r.v) * 0.3) : 0 });
        if ((horn -= step) < 0 && mode !== 'title') { horn = 45 + Math.random() * 70; const c = life.all.filter((a) => a.tall > 100 && away(a) < 4500); if (c.length) { const a = c[floor(Math.random() * c.length)]; sound.horn(away(a), clamp(260 / a.tall, 0.55, 1.4)); } }
        for (const a of life.all) if (a.cutting && Math.random() < dt * 16 && away(a) < 1200) fx.puff(a.hot, { n: 2, size: 1.1, wide: 1.4, up: -1.6, colour: 1, life: 2.4 });
        readouts(dt); if ((kept += step) > 45) { kept = 0; keep(); }
      }
      if (!draw) return; const f = facing(), e = eye.clone(); if (shake > 0.002) { const q = shake; e.x += sin(t * 61) * q * 0.5; e.y += sin(t * 73 + 1) * q; e.z += cos(t * 57) * q * 0.5; shake *= exp(-dt * 3.2); }
      const push = mode === 'fly' ? clamp(speed / 900, 0, 0.4) : mode === 'walk' ? clamp((abs(dw.v[1]) - 22) / 60, 0, 0.5) : 0, fov = 72 + push * 14; wide += (fov - wide) * (1 - exp(-dt * 4));
      look.frame({ eye: e, aim: e.clone().add(f), fov: wide, time: Land.time, fast: calm ? 0 : push * 0.6, dark: dusk * 0.3, casts: soft ? 1 : look.ease > 1 ? 2 : 4 }); look.hurry = false;
    }, loop = kit.loop(signal, (dt, now) => frame(dt, now));
    loading.remove(); title(); loop.start();
    if (DEBUG) window.__hobnail = { G, H, GO, log, book, look, life, haul, rails, track, ticket, dw, S, truck, eye, craneKey, get goal() { return goal; }, get way() { return way; }, get mode() { return mode; }, get paused() { return paused; }, get screen() { return screen; }, set(o) { if ('yaw' in o) yaw = o.yaw; if ('pitch' in o) pitch = o.pitch; if ('dusk' in o) { dusk = duskTo = o.dusk; } if ('t' in o) t = o.t; }, get view() { return { yaw, pitch, wide, scale, mean, sight: G.sight, stats: look.stats }; }, aim(x, y, z) { lookAt(x, y, z); }, zoom(l) { camBack = l; }, land, toFly, drop, loop, frame, begin, machines, work, pause, title, yard, get yardOpen() { return yardOpen; } };
    return null;
  },
});
