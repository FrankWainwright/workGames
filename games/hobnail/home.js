// Hobnail: living in the truck. No page code, so it also runs in Node (after joints.js, land.js, weather.js, life.js and walk.js).
//
//   const home = Hobnail.makeHome(HobnailModels.snug, burrow, saved);      burrow: the truck, one of life.all
//   walker.home = home;                        from now on he can walk in by the open door; walker.room is home while he is inside
//   home.step(dt, { packed, dusk, clock, weather, have });     doors, fire, kettle, and whatever hangs and swings
//   home.look(p, d)                            what he looks at and could use, or null: { id, text, does }. p, d: his eye and the way he looks, in the truck's metres
//   home.use(spot, walker)                     does it: { say, go }. go: 'drive', 'map', 'jobs', 'log', 'sleep', 'weather' is up to the shell
//   home.events                                what could be heard: 'door', 'drawer', 'switch' ...
//   home.save()
//
// Inside, everything is in the metres of the truck (its bone 'base'), so it makes no difference whether it leans, swims or rides a train. He walks
// round flat blocks (BLOCKS) on floors of three heights, and the steps outside the door belong to it too: from there on he is on foot as ever.
// What is where is written down in dev/models/hobnail/machines_snug.py; a thing that is moved there has to be moved in SPOTS here (tested).
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { hypot, max, min, abs, sin, cos, atan2, exp, PI } = Math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => atan2(sin(a), cos(a));
  const F = 1.74, CAB = 1.82, WIDE = 0.2, PACE = 1.9, EYE = 1.12, WALL = -1.33, OUT = -2.62, DOOR = 0.42; // the floor, that of the cab, how wide he is indoors, how fast; the inner face of the wall with the door, the foot of the steps, the middle of the door

  /** What one cannot walk through: x from, to, z from, to. */
  const BLOCKS = [
    [-1.6, 1.6, -4, -2.07], // the bed
    [-1.6, -0.84, -2.1, -1.45], [-1.6, -0.82, -1.45, -0.1], // stove, kitchen
    [0.62, 1.6, -2.1, -1.42], [0.5, 1.6, -1.17, -0.01], [0.62, 1.6, 0.32, 1.0], [1.3, 2, -4, 4], // bench, table, bench, wall
    [-1.7, WALL, -4, -0.02], [-1.7, WALL, 0.86, 4], [-3.2, -1.6, -1.5, 0.0], [-3.2, -1.6, 0.84, 2.4], // the wall on both sides of the door, and of the steps
    [0.43, 1.6, 0.93, 1.21], [-1.6, -0.43, 0.93, 1.21], // the wall to the front
    [0.27, 0.9, 1.66, 3], [-0.9, -0.27, 1.66, 3], [-1.6, 1.6, 2.06, 4], [1.08, 2, 1, 3], [-2, -1.08, 1, 3], // the seats, the dash, the doors of the cab
  ];
  const SHUT = [-1.7, WALL, -0.1, 0.94]; // the door itself

  /** Places to sit or lie. eye: where his eyes are then, seat: where his body is, yaw: which way it faces (0: ahead), out: where he stands up. */
  const PERCH = {
    back: { eye: [0.98, 2.87, -1.6], seat: [0.98, 1.83, -1.75], yaw: 0, out: [0.3, -1.3] },
    front: { eye: [0.98, 2.87, 0.5], seat: [0.98, 1.83, 0.65], yaw: PI, out: [0.3, 0.16] },
    mate: { eye: [-0.56, 3.0, 2.24], seat: [-0.56, 1.98, 2.1], yaw: 0, out: [0, 1.5] },
    bed: { eye: [-0.36, 2.72, -2.72], yaw: PI / 2, pitch: 0.12, out: [-0.2, -1.8], lies: true },
    loft: { eye: [-0.1, 3.98, 1.7], yaw: PI, pitch: -0.12, out: [0.3, 0.2], lies: true },
    hearth: { eye: [-0.16, 2.4, -1.72], yaw: -PI / 2, pitch: -0.14, out: [-0.3, -1.2], bare: true },
    step: { eye: [-1.52, 2.72, DOOR], seat: [-1.38, 1.56, DOOR], yaw: -PI / 2, out: [-1.0, DOOR] },
  };
  /** What opens and shuts: how far, how much of that in a second, and what it sounds like. */
  const MOVES = {
    'drawer left': [0.38, 2.4, 'drawer', 'the drawer'], 'drawer right': [0.38, 2.4, 'drawer', 'the tool drawer'], 'kitchen drawer': [0.23, 2.8, 'drawer', 'the drawer'], 'cupboard left': [-96, 2.6, 'latch', 'the cupboard'], 'cupboard right': [96, 2.6, 'latch', 'the cupboard'], 'stove door': [-104, 1.8, 'stove', 'the stove'],
  };
  const FOLD = 0.17; // how much of a curtain is left when it is pushed aside
  const FAR = 0.78; // radians: a hook lets nothing swing further
  const HANGS = [['lantern x', 'lantern z', 0.45, 0.35], ['table lamp x', 'table lamp z', 0.7, 0.3], ['charm x', 'charm z', 0.16, 0.5], ['coats', null, 0.6, 1.4], [null, 'pans', 0.3, 0.7], [null, 'hung mugs', 0.12, 0.6]]; // about x, about z, how long, how soon it comes to rest
  const PARTS = { bearing: 'The bearing', drum: 'The drum', lens: 'The lens', ram: 'The ram', rib: 'The rib', pump: 'The pump', gyro: 'The gyro' };
  const AT = { bearing: -1.88, drum: -1.76, lens: -1.64, ram: -1.52, rib: -1.4, pump: -1.28, gyro: -1.15, upline: -0.98, topside: -0.87, elder: -0.74, hulk: -0.6, ear: -0.44, bit: -0.29, sleeper: -0.12 };
  const FROM = { upline: 'A model of the Upline. Yours goes up 20 cm', topside: 'A star from Topside, where they are bigger', elder: 'An old stone hand. Number One had plenty', hulk: 'Long Patience, cut out of her own hull', ear: 'A small Ear. It hears nothing either', bit: 'A tooth-wheel from Wrong Turn', sleeper: 'The Sleeper, awake. A gift from the seven towns' };
  const STATIONS = [null, 'Radio Bellows: slow music', 'Radio Bellows: a waltz', 'The weather'];

  /** Everything he can use or look at: where it is, how big, how far he reaches (metres from his eye), and what it says and does. do: undefined for what is only looked at. */
  const SPOTS = [
    { id: 'door', at: [-1.42, 2.7, DOOR], r: 0.42, reach: 2.1, out: 3.4, text: (h) => (h.door ? 'Shut the door' : 'Open the door'), do: (h) => { if (h.moving) return { say: 'Not while it is under way' }; h.door = h.door ? 0 : 1; h.hear('door'); } },
    { id: 'step', at: [-1.45, 1.78, DOOR], r: 0.16, reach: 1.7, if: (h, p) => h.door === 1 && p[0] > -1.4, text: () => 'Sit on the doorstep', do: (h, w) => h.sit(w, 'step') },
    { id: 'cab', at: [1.5, 2.45, 2.0], r: 0.6, reach: 0, out: 3.2, text: () => 'Climb in at the wheel', do: () => ({ go: 'drive' }) },
    { id: 'wheel', at: [0.56, 2.5, 1.98], r: 0.3, reach: 1.9, text: () => 'Take the wheel', do: () => ({ go: 'drive' }) },
    { id: 'steering', at: [0.56, 2.72, 2.72], r: 0.26, reach: 1.7, text: () => 'Take the wheel', do: () => ({ go: 'drive' }) },
    { id: 'mate', at: [-0.56, 2.5, 1.98], r: 0.3, reach: 1.9, text: () => 'Sit beside the wheel', do: (h, w) => h.sit(w, 'mate') },
    { id: 'back', at: [0.98, 2.2, -1.68], r: 0.3, reach: 1.9, text: () => 'Sit down', do: (h, w) => h.sit(w, 'back') },
    { id: 'front', at: [0.98, 2.2, 0.58], r: 0.3, reach: 1.9, text: () => 'Sit down', do: (h, w) => h.sit(w, 'front') },
    { id: 'bed', at: [0.35, 2.45, -2.5], r: 0.42, reach: 2.1, text: () => 'Lie down', do: (h, w) => h.sit(w, 'bed') },
    { id: 'loft', at: [1.1, 3.25, 0.84], r: 0.26, reach: 2.2, text: () => 'Climb up to the loft', do: (h, w) => h.sit(w, 'loft') },
    { id: 'hearth', at: [-0.48, 1.78, -1.66], r: 0.17, reach: 1.7, text: () => 'Sit by the fire', do: (h, w) => h.sit(w, 'hearth') },
    { id: 'lantern', at: [0, 3.95, -0.72], r: 0.15, reach: 2.2, text: (h) => (h.lit.main ? 'Put the lamps out' : 'Light the lamps'), do: (h) => h.flip('main') },
    { id: 'switch main', at: [-0.69, 2.86, 0.88], r: 0.045, reach: 1.7, text: (h) => (h.lit.main ? 'Lamps off' : 'Lamps on'), do: (h) => h.flip('main') },
    { id: 'switch fairy', at: [-0.63, 2.86, 0.88], r: 0.045, reach: 1.7, text: (h) => (h.lit.fairy ? 'String lights off' : 'String lights on'), do: (h) => h.flip('fairy') },
    { id: 'reading', at: [-0.92, 2.86, -2.75], r: 0.12, reach: 2, text: (h) => (h.lit.reading ? 'Reading lamp off' : 'Reading lamp on'), do: (h) => h.flip('reading') },
    { id: 'loft lamp', at: [0.98, 3.84, 1.86], r: 0.12, reach: 1.6, text: (h) => (h.lit.loft ? 'Lamp off' : 'Lamp on'), do: (h) => h.flip('loft') },
    { id: 'stove door', at: [-0.88, 2.24, -1.74], r: 0.2, reach: 1.8, text: (h) => (h.to['stove door'] ? 'Shut the stove' : h.fuel < 0.7 ? 'Put a log on' : 'Open the stove'), do: (h) => { if (!h.to['stove door'] && h.fuel < 0.7) { h.feed = 2.2; h.to['stove door'] = MOVES['stove door'][0]; h.hear('stove'); return null; } return h.pull('stove door'); } },
    { id: 'logs', at: [-0.88, 1.86, -1.74], r: 0.14, reach: 1.8, text: () => 'Put a log on', do: (h) => { if (h.fuel > 0.9) return { say: 'It has all it can burn' }; if (h.feed <= 0) { h.feed = 2.2; h.to['stove door'] = MOVES['stove door'][0]; h.hear('stove'); } return null; } },
    { id: 'kettle', at: [-1.05, 2.55, -1.8], r: 0.13, reach: 1.8, text: (h) => (h.kettle.heat >= 1 ? 'Make tea' : h.kettle.on ? (h.fire < 0.2 ? 'The fire is too low for the kettle' : 'The kettle is on') : 'Put the kettle on'), does: (h) => h.kettle.heat >= 1 || !h.kettle.on, do: (h) => { if (h.kettle.heat >= 1) { h.kettle.on = false; h.kettle.heat = 0.55; h.tea = { left: 1, heat: 1 }; h.hear('pour'); return { say: 'Your mug is on the table' }; } if (h.kettle.on) return null; h.kettle.on = true; h.hear('kettle'); return h.fire < 0.2 ? { say: 'The fire is too low. Put a log on' } : null; } },
    { id: 'tea', at: [0.63, 2.5, -0.74], r: 0.07, reach: 1.9, text: (h) => (h.tea.left > 0 ? (h.tea.heat > 0.35 ? 'Drink your tea' : 'Drink your tea. It has gone cold') : 'Your mug, empty. The kettle is on the stove'), does: (h) => h.tea.left > 0, do: (h) => { if (h.tea.left <= 0) return null; h.tea.left = max(0, h.tea.left - 0.34); if (h.tea.left < 0.05) h.tea.left = 0; h.sip = 1; h.hear('sip'); return null; } },
    { id: 'radio', at: [0.86, 2.89, -1.95], r: 0.15, reach: 2, text: (h) => (h.radio ? `${STATIONS[h.radio]}. Turn on` : 'Switch the radio on'), do: (h) => { h.radio = (h.radio + 1) % STATIONS.length; h.hear('switch'); return h.radio === 3 ? { go: 'weather' } : { say: h.radio ? STATIONS[h.radio] : 'Radio off' }; } },
    { id: 'curtain', at: [1.3, 3.1, -0.53], r: 0.24, reach: 2, text: (h) => (h.to['window curtain back'] < 0.5 ? 'Draw the curtains' : 'Open the curtains'), do: (h) => { const v = h.to['window curtain back'] < 0.5 ? 1 : FOLD; h.to['window curtain back'] = h.to['window curtain front'] = v; h.hear('curtain'); } },
    { id: 'bed curtain', at: [1.02, 3.15, -1.97], r: 0.2, reach: 2, text: (h) => (h.to['bed curtain left'] < 0.5 ? 'Draw the curtain' : 'Open the curtain'), do: (h) => h.veil() },
    { id: 'bed curtain 2', at: [-1.02, 3.15, -1.97], r: 0.2, reach: 2, text: (h) => (h.to['bed curtain left'] < 0.5 ? 'Draw the curtain' : 'Open the curtain'), do: (h) => h.veil() },
    { id: 'tap', at: [-1.2, 2.62, -0.6], r: 0.11, reach: 1.8, text: (h) => (h.water ? 'Shut the tap' : 'Open the tap'), do: (h) => { h.water = h.water ? 0 : 6; h.hear('switch'); } },
    { id: 'crank', at: [-0.56, 2.72, 0.85], r: 0.1, reach: 1.7, text: (h) => (h.roof ? 'Wind the roof down' : 'Wind the roof up'), do: (h) => { if (h.roofed) return { say: 'Not while it is under way' }; h.roof = h.roof ? 0 : 1; h.hear('crank'); } },
    { id: 'map', at: [0.93, 2.44, -0.6], r: 0.27, reach: 1.9, text: () => 'Read the map', do: () => ({ go: 'map' }) },
    { id: 'log', at: [1.2, 2.46, -0.2], r: 0.11, reach: 1.9, text: () => 'Open the logbook', do: () => ({ go: 'log' }) },
    { id: 'job', at: [0.72, 2.8, 0.88], r: 0.13, reach: 1.9, text: () => 'Look at the job', do: () => ({ go: 'jobs' }) },
    { id: 'cards', at: [0, 2.98, -3.1], r: 0.4, reach: 2.2, text: () => 'Cards from seven towns: what each of them builds', do: () => ({ go: 'jobs' }) },
    { id: 'glass', at: [-0.56, 3.0, 0.88], r: 0.09, reach: 2, text: (h) => (h.storm === null ? 'Weather glass: it stays fair' : h.storm < 5 ? 'Weather glass: you are in it' : `Weather glass: a storm in ${h.storm < 90 ? 'a minute' : `${Math.round(h.storm / 60)} minutes`}`) },
    { id: 'clock', at: [0.72, 3.1, 0.88], r: 0.11, reach: 2, text: () => 'The clock is right' },
    { id: 'compass', at: [0.64, 2.45, -0.3], r: 0.05, reach: 1.8, text: () => 'The red end points north' },
    { id: 'jar', at: [0.3, 3.52, -3.03], r: 0.08, reach: 1.7, text: () => 'A splinter from the pit. It has never gone out' },
    ...Object.entries(MOVES).filter(([id]) => id !== 'stove door').map(([id, [, , , name]]) => ({ id, at: { 'drawer left': [0.785, 1.98, -2.07], 'drawer right': [-0.245, 1.98, -2.07], 'kitchen drawer': [-0.84, 2.26, -1.16], 'cupboard left': [-0.84, 2.1, -0.72], 'cupboard right': [-0.84, 2.1, -0.34] }[id], r: 0.15, reach: 1.8, text: (h) => `${h.to[id] ? 'Shut' : 'Open'} ${name}`, do: (h) => h.pull(id) })),
    ...Object.entries(AT).map(([id, z]) => ({ id: `got ${id}`, at: [1.2, 3.54, z], r: 0.05, reach: 1.9, if: (h) => h.has(id), text: () => FROM[id] || `${PARTS[id]}, in brass, from the people who built it` })),
  ];

  class Home {
    constructor(model, truck, saved = null) {
      const s = saved || {}; Object.assign(this, { model, a: truck, rig: H.rigOf(model), events: [], spots: SPOTS, lit: { main: true, fairy: true, reading: false, loft: false, ...s.lit }, door: 1, roof: 1, fuel: s.fuel ?? 0.85, fire: 0.8, feed: 0, kettle: { on: false, heat: 0, ...s.kettle }, tea: { left: 0, heat: 0, ...s.tea }, sip: 0, radio: 0, water: 0, storm: null, moving: false, to: {}, have: null, pull_: [0, -9.8, 0], swing: HANGS.map(() => [0, 0, 0, 0]), asked: 0, crank: 0, was: null });
      for (const k in MOVES) this.to[k] = 0; for (const k of ['bed curtain left', 'bed curtain right', 'window curtain back', 'window curtain front']) this.to[k] = s.drawn && s.drawn.includes(k) ? 1 : FOLD;
      truck.home = this; for (const k in this.to) this.rig.set(k, this.to[k]); this.open = this.door; this.up = this.roof; this.step(0);
    }
    save() { return { lit: { ...this.lit }, fuel: +this.fuel.toFixed(2), kettle: { ...this.kettle }, tea: { ...this.tea }, drawn: Object.keys(this.to).filter((k) => /curtain/.test(k) && this.to[k] > 0.5) }; }
    has(id) { return !!(this.have && this.have(id)); }
    hear(kind) { this.events.push(kind); }
    flip(k) { this.lit[k] = !this.lit[k]; this.hear('switch'); return null; }
    pull(k) { this.to[k] = this.to[k] ? 0 : MOVES[k][0]; this.hear(MOVES[k][2]); return null; }
    veil() { const v = this.to['bed curtain left'] < 0.5 ? 1 : FOLD; this.to['bed curtain left'] = this.to['bed curtain right'] = v; this.hear('curtain'); return null; }

    // ------------------------------------------------------------ what happens by itself
    /** packed: the truck is under way or on a tray, so door and roof stay shut. clock: hours, 0 to 24. have(id): is this keepsake his? */
    step(dt, { packed = false, roofed = false, clock = 0, have = null, t = 0 } = {}) {
      const { rig, a } = this; this.events.length = 0; if (have) this.have = have; this.moving = packed; if (packed) this.door = this.roof = 0; else if (roofed) this.roof = 0; this.roofed = roofed || packed;
      const go = (v, to, k) => v + clamp(to - v, -dt * k, dt * k); const roof = this.up; this.open = go(this.open, this.door, 0.95); this.up = go(this.up, this.roof, packed ? 0.7 : 0.32); this.crank += (this.up - roof) * 7;
      rig.set('house door', this.open * 104); rig.set('roof crank', this.crank); a.rig.set('house door', this.open * 104); a.rig.set('steps', this.open * 0.6); a.rig.set('pop-top', -15 * this.up); a.rig.set('canvas', this.up);
      if (this.feed > 0) { const was = this.feed; this.feed -= dt; if (was > 1.1 && this.feed <= 1.1) { this.fuel = min(1, this.fuel + 0.45); this.hear('log'); } if (this.feed <= 0) { this.to['stove door'] = 0; this.hear('stove'); } }
      for (const k in this.to) { const m = MOVES[k], v = rig.get(k) ?? 0, full = m ? abs(m[0]) : 1; rig.set(k, go(v, this.to[k], (m ? m[1] : 1.1) * full)); }
      // the fire eats a log in some minutes and then sleeps in its embers; the kettle needs flames
      this.fuel = max(0.1, this.fuel - dt / 900); this.fire += (clamp(0.12 + this.fuel * 0.95, 0, 1) + (this.feed > 0 && this.feed < 1.1 ? 0.15 : 0) - this.fire) * (1 - exp(-dt * 0.5)); rig.set('fire', clamp(this.fire, 0.05, 1));
      const K = this.kettle; if (K.on && this.fire > 0.2 && K.heat < 1) { K.heat = min(1, K.heat + (dt / 34) * (0.5 + this.fire * 0.6)); if (K.heat >= 1) this.hear('boil'); } else if (!K.on) K.heat = max(0, K.heat - dt / 200); rig.set('kettle lid', K.heat >= 1 ? 0.006 + 0.006 * sin(t * 31) * sin(t * 7.3) : 0);
      this.tea.heat = max(0, this.tea.heat - dt / 260); this.sip = max(0, this.sip - dt); rig.set('tea', this.tea.left > 0 ? 1 : 0); if (this.water > 0) this.water = max(0, this.water - dt); rig.set('water', this.water ? 1 : 0); rig.set('tap', go(rig.get('tap') || 0, this.water ? 74 : 0, 260));
      for (const [k, b] of [['main', 'table lit'], ['main', 'kitchen lit'], ['main', 'lantern lit'], ['fairy', 'fairy lit'], ['reading', 'reading lit'], ['loft', 'loft lit']]) rig.set(b, this.lit[k] ? 1 : 0); rig.set('radio lit', this.radio ? 1 : 0); rig.set('radio needle', go(rig.get('radio needle') || 0, [0.02, 0.035, 0.062, 0.088][this.radio], 0.12)); for (const k of ['main', 'fairy']) rig.set(`switch ${k}`, go(rig.get(`switch ${k}`) || 0, this.lit[k] ? 20 : -20, 500));
      rig.set('clock hour', -(clock % 12) / 12); rig.set('clock minute', -(clock % 1)); rig.set('compass', wrap(PI - a.yaw) * 57.2958);
      if ((this.asked -= dt) <= 0) { this.asked = 2; this.storm = H.weatherIn && a.life !== null ? H.weatherIn(t, a.x, a.z) : null; for (const k in AT) rig.set(`got ${k}`, this.has(k) ? 1 : 0); } { const v = this.storm === null ? 70 : clamp(-80 + this.storm * 0.13, -80, 60); rig.set('weather needle', go(rig.get('weather needle') || 0, v, 25)); }
      this.sway(dt); rig.pose();
    }
    /** What hangs feels what he feels: gravity, and the truck when it starts, stops, bends, climbs or is thrown about. */
    sway(dt) {
      const a = this.a, p = a.world([0, 3, -0.5]), m = a.m; if (dt > 0 && this.was) { const v = p.map((q, i) => (q - this.was[i]) / dt), far = hypot(p[0] - this.was[0], p[2] - this.was[2]); if (this.v && far < 8) { const w = v.map((q, i) => clamp((q - this.v[i]) / dt, -14, 14)), k = 1 - exp(-dt * 9), g = [-w[0], -9.8 - w[1] * 0.6, -w[2]], l = [0, 4, 8].map((c) => m[c] * g[0] + m[c + 1] * g[1] + m[c + 2] * g[2]); for (let i = 0; i < 3; i++) this.pull_[i] += (l[i] - this.pull_[i]) * k; } this.v = v; } this.was = p; if (!dt) return;
      const [x, y, z] = this.pull_, down = max(3, -y), tx = atan2(-z, down), tz = atan2(x, down), n = Math.ceil(dt / 0.012), h = dt / n;
      HANGS.forEach(([jx, jz, long, damp], i) => { const s = this.swing[i], w = down / long; for (let q = 0; q < n; q++) { s[1] += (-(s[0] - tx) * w - s[1] * damp) * h; s[0] += s[1] * h; s[3] += (-(s[2] - tz) * w - s[3] * damp) * h; s[2] += s[3] * h; for (const c of [0, 2]) if (abs(s[c]) > FAR) { s[c] = Math.sign(s[c]) * FAR; s[c + 1] *= -0.35; } } if (jx) this.rig.set(jx, s[0] * 57.2958); if (jz) this.rig.set(jz, s[2] * 57.2958); });
    }

    // ------------------------------------------------------------ what he looks at
    look(p, d, { outside = false, perch = null } = {}) {
      let best = null, low = 1e9; for (const s of SPOTS) {
        const reach = (outside ? s.out : s.reach) || 0; if (!reach || (s.if && !s.if(this, p)) || (perch && (s.id === perch || (perch === 'step' && s.id === 'door')))) continue; const q = [s.at[0] - p[0], s.at[1] - p[1], s.at[2] - p[2]], l = hypot(...q); if (l > reach + (perch ? 0.7 : 0)) continue;
        const along = q[0] * d[0] + q[1] * d[1] + q[2] * d[2]; if (along < 0.05) continue; const off = Math.acos(clamp(along / l, -1, 1)), size = Math.atan(s.r / l), v = off / size; if (v > 1.15 && off - size > 0.03) continue; const score = v + s.r * 1.6 + l * 0.06; if (score < low) { low = score; best = s; }
      }
      return best && { id: best.id, spot: best, text: best.text(this), does: !!best.do && (!best.does || best.does(this)) };
    }
    use(found, w) { const s = found && found.spot; return (s && s.do && s.do(this, w)) || {}; }

    // ------------------------------------------------------------ him
    /** Into the room, at a place in the truck's metres. */
    put(w, x, z, yaw = 0) { w.let(); Object.assign(w, { room: this, mode: 'room', perch: null, q: [x, this.floor(w, x, z), z], v: [0, 0, 0], yaw: wrap(this.a.yaw + yaw), pace: 0, was: null }); this.place(w); }
    sit(w, name) { if (w.room !== this) this.put(w, ...PERCH[name].out); w.perch = name; w.rose = 0; w.v = [0, 0, 0]; w.pace = 0; this.hear('seat'); this.place(w); return { sat: name }; }
    rise(w) { const p = PERCH[w.perch]; w.perch = null; w.q = [p.out[0], F, p.out[1]]; this.hear('seat'); this.place(w); }
    /** On foot, by the steps, when the door is open. */
    enter(w) {
      if (this.open < 0.6 || w.room || w.mode !== 'walk') return false; const q = this.a.local(w.p); if (q[0] < -2.9 || q[0] > -1.3 || abs(q[2] - DOOR) > 0.42 || q[1] > F + 0.7 || q[1] < -1.2) return false; const c = cos(this.a.yaw), s = sin(this.a.yaw), into = w.v[0] * c - w.v[2] * s; if (into < 0.5) return false;
      const v = w.v; w.let(); Object.assign(w, { room: this, mode: 'room', perch: null, q: [q[0], q[1], clamp(q[2], 0.22, 0.62)], v: [v[0], 0, v[2]], low: null }); this.place(w); return true;
    }
    /** Where the ground is below the steps, in the truck's metres. */
    ground(w) { const p = this.a.world([OUT - 0.1, 1.4, DOOR]); w.S && w.S.near(p, 30); const f = w.floor ? w.floor(p, 1.2, 4) : null; return clamp((f ? f.y : H.Land.foot(p[0], p[2])) - this.a.world([OUT - 0.1, 0, DOOR])[1], -1.5, 1.6); }
    floor(w, x, z) { if (z > 1.12) return abs(x) < 0.24 ? 1.88 : CAB; if (x > -1.55) return F; if (w.low === null || w.low === undefined) w.low = this.ground(w); return F + (w.low - F) * clamp((-1.55 - x) / (-1.55 - OUT), 0, 1); }
    leave(w) { const p = this.a.world(w.q), v = w.v; w.let(); w.mode = 'fall'; w.p = [p[0], p[1] + 0.06, p[2]]; w.v = [v[0], 0, v[2]]; }
    /** One step inside. input as in walk.js; he only walks, and gets up when he is told to go somewhere. */
    walk(w, dt, input) {
      w.events.length = 0; const a = this.a, yaw = a.yaw; w.turned = w.was === null || w.was === undefined ? 0 : wrap(yaw - w.was); w.was = yaw; w.yaw = wrap(w.yaw + w.turned); const n = Math.ceil(dt / 0.02); let x = input.x, y = input.y; const l = max(1, hypot(x, y)); x /= l; y /= l;
      if (w.perch) { w.pace = 0; w.rose = hypot(x, y) > 0.4 ? (w.rose || 0) + dt : 0; if (w.rose > 0.12 || (input.jump && !w.jumped)) this.rise(w); w.jumped = input.jump; this.place(w); return w.events; } w.jumped = input.jump;
      const L = wrap(input.yaw + w.turned - yaw), s = sin(L), c = cos(L), go = PACE * (input.fast ? 1.5 : 1), wx = (-c * x + s * y) * go, wz = (s * x + c * y) * go, k = 1 - exp((-dt / n) * 11); let vx = w.lv ? w.lv[0] : 0, vz = w.lv ? w.lv[1] : 0;
      for (let i = 0; i < n; i++) { vx += (wx - vx) * k; vz += (wz - vz) * k; const from = [w.q[0], w.q[2]]; w.q[0] += (vx * dt) / n; w.q[2] += (vz * dt) / n; this.clear(w.q); if (n && dt > 0 && i === n - 1) { w.pace = (hypot(w.q[0] - from[0], w.q[2] - from[1]) / dt) * n; } }
      w.lv = [vx, vz]; if (hypot(wx, wz) > 0.1) w.yaw = wrap(input.yaw + w.turned); w.gone += w.pace * dt; if (w.q[0] > -1.5) w.low = null; const f = this.floor(w, w.q[0], w.q[2]); w.q[1] += (f - w.q[1]) * (1 - exp(-dt * 14)); this.place(w);
      const cy = cos(yaw), sy = sin(yaw); w.v = [cy * vx + sy * vz, 0, -sy * vx + cy * vz]; if (w.q[0] < OUT) { w.lv = null; this.leave(w); } return w.events;
    }
    clear(q) {
      for (let k = 0; k < 3; k++) { let hit = false; const test = (b) => { const nx = clamp(q[0], b[0], b[1]), nz = clamp(q[2], b[2], b[3]); let dx = q[0] - nx, dz = q[2] - nz; const d = hypot(dx, dz); if (d >= WIDE) return; hit = true; if (d > 1e-6) { q[0] = nx + (dx / d) * WIDE; q[2] = nz + (dz / d) * WIDE; return; } const o = [q[0] - b[0], b[1] - q[0], q[2] - b[2], b[3] - q[2]], i = o.indexOf(min(...o)); if (i === 0) q[0] = b[0] - WIDE; else if (i === 1) q[0] = b[1] + WIDE; else if (i === 2) q[2] = b[2] - WIDE; else q[2] = b[3] + WIDE; }; for (const b of BLOCKS) test(b); if (this.open < 0.55 && q[0] > -1.6) test(SHUT); if (!hit) break; }
    }
    /** Where he is in the world, from where he is in the room. */
    place(w) { const P = w.perch && PERCH[w.perch]; w.p = this.a.world(P ? (P.seat || [P.out[0], F, P.out[1]]) : w.q); w.high = 0; w.wet = 0; w.on = null; }
    /** His eyes, in the world. */
    eyes(w) { const P = w.perch && PERCH[w.perch]; return this.a.world(P ? P.eye : [w.q[0], w.q[1] + EYE + 0.011 * sin(w.gone * 7.5) * min(1, w.pace), w.q[2]]); }
    /** Is this place in the house, behind the wall to the cab? */
    holds(p) { return p[2] < 1.05 && p[2] > -3.3 && abs(p[0]) < 1.45 && p[1] > F && p[1] < 4.6; }
    get PERCH() { return PERCH; }
  }
  H.makeHome = (model, truck, saved) => new Home(model, truck, saved); H.HOME = { OWN: ['house door', 'steps', 'pop-top'], SPOTS, BLOCKS, PERCH, STATIONS, F, WIDE, EYE, DOOR, OUT, AT };
})();
