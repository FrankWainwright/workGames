// Hobnail: what the ground does to a wheel. No page code, so it also runs in Node (after land.js).
//
//   Hobnail.groundAt(x, z, storm)   { id, name, grip, drag, sink, soft }     storm: what weatherAt gives, if there is weather
//   Hobnail.softAt(x, z, ny)        0 to 1: how deep it is there. ground.js paints the same number, so one sees what is soft
//
// grip: how hard a wheel can push, brake or hold a bend, in parts of the weight. drag: how much the ground holds the truck back, in
// metres a second, every second. sink: how much wheels that spin dig themselves in. Roads are hard whatever country they cross, and
// that is what they are for. Every country has soft places in it, some 50 to 150 m across: deep snow, bog, sand, ash. They lie where
// it is flat, never on a road or on levelled ground, and can always be driven round.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { abs, min, max, hypot } = Math, mix = [0, 0, 0, 0, 0, 0, 0];
  const G = (H.GROUND = {
    //        firm                                                                     soft
    snow: [{ id: 'snow', name: 'Snow', grip: 0.36, drag: 0.5, sink: 0.35 }, { id: 'drift', name: 'Deep snow', grip: 0.27, drag: 1.35, sink: 1 }],
    ice: [{ id: 'ice', name: 'Ice', grip: 0.15, drag: 0.1, sink: 0 }, { id: 'ice', name: 'Snow on ice', grip: 0.24, drag: 0.4, sink: 0.2 }],
    canyon: [{ id: 'dust', name: 'Dust and rock', grip: 0.66, drag: 0.34, sink: 0.1 }, { id: 'sand', name: 'Loose sand', grip: 0.42, drag: 1.25, sink: 0.9 }],
    forest: [{ id: 'moss', name: 'Forest floor', grip: 0.55, drag: 0.42, sink: 0.25 }, { id: 'mud', name: 'Mud', grip: 0.29, drag: 1.3, sink: 1 }],
    heath: [{ id: 'grass', name: 'Heath', grip: 0.58, drag: 0.38, sink: 0.2 }, { id: 'mud', name: 'Bog', grip: 0.25, drag: 1.6, sink: 1.1 }],
    cinder: [{ id: 'ash', name: 'Cinder', grip: 0.55, drag: 0.42, sink: 0.2 }, { id: 'ash', name: 'Deep ash', grip: 0.36, drag: 1.3, sink: 0.9 }],
    pit: [{ id: 'grass', name: 'Crust', grip: 0.6, drag: 0.34, sink: 0.1 }, { id: 'mud', name: 'Spore mud', grip: 0.3, drag: 1.35, sink: 1 }],
  });
  const ROAD = { id: 'road', name: 'Road', grip: 0.82, drag: 0.1, sink: 0 }, WHITE = { id: 'road', name: 'Snowy road', grip: 0.56, drag: 0.14, sink: 0 }, SEA = { id: 'water', name: 'Afloat', grip: 0.3, drag: 0, sink: 0 }, WADE = { id: 'water', name: 'Shallows', grip: 0.5, drag: 0.8, sink: 0.2 };
  /** Is this a place where people work and drive about: a town, the mine, a station, a heap? 0 to 1. */
  let yards = null; const BOX = 256, KEY = (x, z) => Math.floor(x / BOX) * 4096 + Math.floor(z / BOX), yard = (x, z) => {
    if (!yards) { const P = H.PLACES, all = [...P.towns.map((t) => [t.x, t.z, t.r + 25]), [P.mine.x, P.mine.z, P.mine.out], ...P.beds.map((b) => [b[0], b[1], b[2] + b[3] * 0.3]), ...H.rail().halts.map((t) => [t.x, t.z, 85]), ...P.stores.map((s) => [s.x, s.z, 40])], cut = new Map(); for (const y of all) for (let a = Math.floor((y[0] - y[2] - 20) / BOX); a <= (y[0] + y[2] + 20) / BOX; a++) for (let b = Math.floor((y[1] - y[2] - 20) / BOX); b <= (y[1] + y[2] + 20) / BOX; b++) { const c = a * 4096 + b; if (!cut.has(c)) cut.set(c, []); cut.get(c).push(y); } yards = cut; }
    const here = yards.get(KEY(x, z)); if (!here) return 0; let k = 0; for (const [a, b, r] of here) { const d = hypot(x - a, z - b); if (d < r + 20) k = max(k, min(1, (r + 20 - d) / 20)); } return k;
  };
  /** ny: how flat it is, 1 is level. Whoever knows it already may say so. */
  H.softAt = (x, z, ny) => {
    const L = H.Land, n = (L.fbm(x / 118 + 31, z / 118 + 7, 3) - 0.53) * 9; if (n <= 0) return 0; const r = abs(L.road(x, z)); if (r < 11) return 0;
    // the slope beside a road counts as levelled on the map, but nobody has rolled it: there it may be soft from a few metres off the road on
    const hard = 1 - max(yard(x, z), L.calm(x, z) * 1.4 * min(1, max(0, (r - 58) / 20))); if (hard <= 0) return 0;
    if (ny === undefined) ny = L.lie(x, z, 3)[1]; return min(1, n) * min(1, (r - 11) / 7) * hard * min(1, max(0, (ny - 0.945) * 32));
  };
  H.groundAt = (x, z, storm) => {
    const L = H.Land, KINDS = H.PLACES.KINDS, w = L.mix(x, z, mix), wet = L.wet(x, z), o = { id: 'road', name: '', grip: 0, drag: 0, sink: 0, soft: 0, hard: 0 }; if (wet > 0.8) return { ...SEA, soft: 0, hard: 0 };
    // how much of a road this is: a road, a town, or ground that somebody has levelled
    const r = abs(L.road(x, z)), road = min(1, max(0, (6.4 - r) / 1.8)), soft = (o.soft = road < 1 ? H.softAt(x, z) : 0), hard = (o.hard = max(road, yard(x, z), min(1, max(0, (L.calm(x, z) - 0.55) * 4)) * min(1, max(0, (r - 58) / 20)) * (1 - min(1, soft * 3)))); let most = 0, sum = 0;
    if (hard < 1) { KINDS.forEach((k, i) => { if (w[i] < 0.02) return; const [a, b] = G[k], q = w[i]; sum += q; o.grip += (a.grip + (b.grip - a.grip) * soft) * q; o.drag += (a.drag + (b.drag - a.drag) * soft) * q; o.sink += (a.sink + (b.sink - a.sink) * soft) * q; if (q > most) { most = q; const s = soft > 0.45 ? b : a; o.id = s.id; o.name = s.name; } }); o.grip /= sum; o.drag /= sum; o.sink /= sum; }
    if (hard > 0) { const cold = min(1, (w[0] + w[1]) * 1.2), q = { grip: ROAD.grip + (WHITE.grip - ROAD.grip) * cold, drag: ROAD.drag + (WHITE.drag - ROAD.drag) * cold }; o.grip += (q.grip - o.grip) * hard; o.drag += (q.drag - o.drag) * hard; o.sink *= 1 - hard; if (hard > 0.5) { o.id = 'road'; o.name = r < 8 ? (cold > 0.6 ? 'Snowy road' : 'Road') : cold > 0.6 ? 'Packed snow' : 'Hard ground'; } }
    // a storm: rain turns earth to mud, snow and ash cover the road, sand drifts over it
    if (storm && storm.k > 0.02) { const rain = storm.rain || 0, lie = (storm.snow || 0) + 0.7 * (storm.ash || 0) + 0.6 * (storm.sand || 0), earth = w[3] + w[4] + w[6]; o.grip *= 1 - 0.14 * rain - 0.2 * rain * earth * (1 - hard) - 0.3 * min(1, lie); o.drag += (0.35 * rain * earth * (1 - hard)) + 0.22 * lie; o.sink += (1 - hard) * (0.35 * rain * earth + 0.25 * lie); if (rain > 0.4 && hard > 0.5) o.name = 'Wet road'; else if (rain > 0.4 && earth > 0.5 && soft < 0.45) o.name = 'Wet earth'; }
    if (wet > 0.05) { const k = min(1, wet / 0.5); o.grip += (WADE.grip - o.grip) * k; o.drag += (WADE.drag - o.drag) * k; o.sink *= 1 - k * 0.6; if (k > 0.5) { o.id = 'water'; o.name = 'Shallows'; } }
    return o;
  };
})();
