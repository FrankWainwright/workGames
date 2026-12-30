// Hobnail: places to find, the cable car of the Upline, and the logbook. No page code, so it also runs in Node (after trains.js).
//
// Where they are is `finds` in places.js; H.findFolk() gives their rows for WHO in life.js. The car goes by the clock (H.upline):
// what it does at any second is known, so its sign can say when it comes, and a loaded game puts it where it would have been.
//   const log = Hobnail.makeLog(life, saved);
//   log.step(dt, p, how)                  p: where he is, how: 'walk' or 'drive'. Flying finds nothing: one has to go there
//   log.events                            what he has just found: { kind: 'find' | 'town' | 'machine', id, name, text }
//   log.pages()                           everything there is, found or not, for the page
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { hypot, min, max, abs, sin, sqrt, floor } = Math, soft = (k) => { k = min(1, max(0, k)); return k * k * (3 - 2 * k); };

  /** The car: how high its floor stands, how fast it goes, and how long until it leaves or comes. */
  const UP = { deck: 156, top: 1500, wait: 45, v: 42, a: 2.4 };
  UP.way = UP.top - UP.deck; UP.ramp = UP.v / UP.a; UP.ride = UP.way / UP.v + UP.ramp; UP.round = 2 * (UP.wait + UP.ride);
  /** Metres gone after t seconds of a ride. */
  const gone = (t) => { const { v, a, ramp, ride, way } = UP; if (t <= 0) return 0; if (t >= ride) return way; return t < ramp ? (a * t * t) / 2 : t < ride - ramp ? (v * ramp) / 2 + v * (t - ramp) : way - (a * (ride - t) ** 2) / 2; };
  H.upline = (t) => { const q = ((t % UP.round) + UP.round) % UP.round, half = UP.wait + UP.ride, up = q < half, s = up ? q : q - half, m = gone(s - UP.wait); return { y: up ? UP.deck + m : UP.top - m, at: s < UP.wait ? (up ? 'deck' : 'top') : '', left: s < UP.wait ? UP.wait - s : half - s, to: up ? 'top' : 'deck', /** Seconds until it stands at 'deck' or 'top'. */ until: (where) => { const w = where === 'deck' ? 0 : half; return q >= w && q < w + UP.wait ? 0 : (w - q + UP.round) % UP.round; } }; };
  H.UPLINE = UP;

  const wave = (t, T, a, b, o = 0) => a + (b - a) * (0.5 - 0.5 * Math.cos((t / T + o) * Math.PI * 2));
  /** There and back, with a rest at both ends. */
  const lift = (t, T, a, b, rest) => { const q = ((t % T) + T) % T, h = T / 2, k = q < h ? soft((q - rest) / (h - rest)) : 1 - soft((q - h - rest) / (h - rest)); return a + (b - a) * k; };
  H.FINDS = {
    DO: {
      upfoot(a, t) { a.rig.set('lift', lift(t, 76, 0, 154.58, 12)); a.rig.set('crane', 40 + wave(t, 90, -40, 70)); },
      climber(a, t, dt) { const q = H.upline(a.life ? a.life.t : t), was = a.y; a.y = q.y; a.now = q; const d = dt ? a.y - was : 0; a.turned = ((a.turned || 0) + d / (2 * Math.PI * 1.55)) % 1; for (const k in a.model.move) if (k.startsWith('wheel')) a.rig.set(k, (a.turned + 1) % 1); a.place(); },
      upstop(a, t) { a.rig.set('crane', wave(t, 80, -70, 60)); },
      hulk(a, t) { a.rig.set('trolley', lift(t, 120, -26, 26, 14)); },
      ear(a, t) { a.rig.set('slew', lift(t, 640, -80, 100, 40)); a.rig.set('tilt', lift(t, 410, -20, 30, 30)); },
      bit(a, t) { const n = floor(t / 40), k = soft((t / 40 - n) * 5 - 3.6); a.rig.set('head', ((n + k) * 45) % 360); a.grinds = k > 0 && k < 1 ? 1 : 0; a.rig.set('crane', 30 + wave(t, 100, -50, 60)); }, // an eighth of a turn, and then nothing for a while
    },
  };
  H.findFolk = () => H.PLACES.finds.flatMap((f, i) => f.is.map((is, k) => ({ is, find: k ? undefined : f, finds: f, at: [f.x, f.z], y: (f.y ?? H.Land.plain(f.x, f.z)) + (is === 'upstop' ? UP.top : 0), yaw: ((f.yaw || 0) * Math.PI) / 180, still: true, t: i * 11.3, name: f.is.length > 1 ? undefined : f.name })));

  // ------------------------------------------------------------------ the logbook
  H.makeLog = (life, saved) => {
    const PL = H.PLACES, got = new Set(Array.isArray(saved) ? saved : []), log = { events: [], got }, kinds = new Map(); let wait = 0;
    for (const a of life.all) { if (a.town || a.halt || a.finds || a.id === 'burrow' || a.id === 'dray' || (a.set && a.id !== 'whipsaw' && a.id !== 'drover')) continue; if (!kinds.has(a.id)) kinds.set(a.id, a); }
    const PAGES = [
      ...PL.finds.map((f) => ({ kind: 'find', id: f.id, name: f.name, text: f.text, clue: f.clue, x: f.x, z: f.z, r: f.near })),
      ...PL.towns.map((t) => ({ kind: 'town', id: `town ${t.id}`, name: t.name, text: t.about, x: t.x, z: t.z, r: t.r + 30 })),
      ...[...kinds].map(([id, a]) => ({ kind: 'machine', id: `kind ${id}`, name: a.model.title || a.name, text: a.model.about || '', is: id, tall: a.tall })),
    ], tops = PL.finds.find((f) => f.id === 'upline');
    PAGES.splice(1, 0, { kind: 'find', id: 'topside', name: 'Topside', text: tops.top, clue: 'Higher than anything flies', x: tops.x, z: tops.z, r: 70, over: UP.top - 40 });
    /** How near is near enough: at its feet, for something big; beside it, for something small. */
    const close = (a) => max(14, a.R + min(60, a.tall * 0.35));
    log.step = (dt, p, how) => {
      log.events.length = 0; if ((wait -= dt) > 0 || (how !== 'walk' && how !== 'drive')) return; wait = 0.4;
      for (const g of PAGES) { if (got.has(g.id)) continue; let on = false;
        if (g.kind === 'machine') { for (const a of life.all) if (a.id === g.is && hypot(a.x - p[0], a.z - p[2]) < close(a) && abs(p[1] - a.y - a.tall / 2) < a.tall / 2 + 60) { on = true; break; } } else on = hypot(g.x - p[0], g.z - p[2]) < g.r && (g.over === undefined || p[1] > g.over);
        if (on) { got.add(g.id); log.events.push(g); } }
    };
    log.pages = () => PAGES.map((g) => ({ ...g, found: got.has(g.id) })); log.has = (id) => got.has(id);
    Object.defineProperties(log, { all: { get: () => PAGES.length }, n: { get: () => PAGES.reduce((s, g) => s + (got.has(g.id) ? 1 : 0), 0) } });
    log.saved = () => [...got]; return log;
  };
})();
