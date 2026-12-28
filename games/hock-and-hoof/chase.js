// Hock and Hoof: the Chase. Open country to ride in any direction: heath, dense woods, fields, a brook, and a web of tracks
// between the places there are to find. Modelled on Cannock Chase in Staffordshire, with its names, but drawn together so
// that it can be crossed in a few minutes. No page code, so it also runs in Node. Needs ring.js, ride.js, course.js and
// trail.js first.
//
//   const land = HockAndHoof.chase();                    // made once, and kept. The same every time
//   land.ground(x, z)                                    // the height of the ground, exactly as it is drawn
//   land.kindAt(x, z), land.lane(x, z)                   // what grows there; metres from the edge of the nearest track
//   land.track(x, z, heading)                            // the track underfoot, or null
//   const day = land.day(seed);                          // which animals are about today
//   const out = HockAndHoof.roaming(horse, rider, land, day, me, { places: […], shoes: […] });   // what is found already
//   rider.step(dt, …); out.before(dt); horse.step(dt); out.after(dt);
//
// North is towards -z. Tracks run between NODES; add a place to PLACES and the fingerposts, the map and the notebook
// follow. Nothing here stops anybody: a horse goes round trees and deep water by itself, and turns back only at the edge.
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const H = (root.HockAndHoof = root.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const near = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  const [X, Z] = [720, 600]; // half the size of it, in metres
  const G = 2; // metres between the points of the ground
  const TILE = 48; // and the side of a piece of it
  const PLOT = 5; // no more than one tree in each square of this size
  const BED = 0.32; // how deep the brook is. All water lies at height 0

  // ================================================================ what grows where
  // Each place belongs to the nearest of these, with ragged borders. The number at the end makes one reach further.
  // common: short grass and a few old trees. scots: heath with pines on it.
  const PATCHES = [
    [-60, -500, 'common', 40], [-230, -470, 'common', 0], [-430, -480, 'field', 0], [-620, -480, 'field', 0], [-620, -300, 'field', 20], [-330, -330, 'oak', 40], [-200, -330, 'birch', 0], [-480, -270, 'heath', 0],
    [90, -500, 'oak', 0], [60, -390, 'birch', 0], [230, -470, 'pine', 10], [400, -500, 'birch', 0], [580, -480, 'field', 0], [640, -330, 'field', 30], [620, -150, 'field', 10],
    [-400, -130, 'heath', 50], [-560, -90, 'heath', 0], [-250, -190, 'heath', 20], [-640, 60, 'scots', 0], [-500, 60, 'heath', 20], [-90, -230, 'heath', 30], [-60, -60, 'heath', 20], [35, -215, 'birch', 0],
    [180, -300, 'heath', 10], [330, -330, 'pine', 40], [470, -330, 'birch', 0], [200, -150, 'heath', 35], [350, -160, 'pine', 30], [500, -120, 'pine', 20], [70, -40, 'scots', 0], [200, 20, 'pine', 30],
    [60, 110, 'birch', 0], [-70, 120, 'birch', 0], [-220, 60, 'birch', 10], [-330, 100, 'pine', 40], [-300, 250, 'pine', 30], [-470, 210, 'pine', 10], [330, 60, 'pine', 30], [460, 150, 'oak', 0], [560, 60, 'pine', 30],
    [640, 200, 'pine', 0], [560, 330, 'heath', 25], [60, 240, 'common', 0], [200, 200, 'pine', 20], [340, 240, 'birch', 0], [440, 330, 'pine', 40], [640, 430, 'field', 0], [540, 520, 'field', 20],
    [-150, 330, 'heath', 50], [-20, 380, 'heath', 0], [-330, 400, 'scots', 10], [-470, 340, 'heath', 0], [-620, 300, 'field', 0], [-620, 480, 'field', 20], [-470, 500, 'field', 0], [-200, 520, 'birch', 0],
    [0, 520, 'pine', 30], [120, 400, 'field', 15], [130, 520, 'pine', 0], [250, 490, 'common', 18], [330, 430, 'pine', 0], [370, 540, 'oak', 0],
  ];
  // the chance of a tree in each plot, what kinds, how tall, and how deep the undergrowth is (slower going)
  const GROWTH = {
    pine: { trees: 0.86, of: [['corsican', 0.8], ['scots', 0.15], ['birch', 0.05]], size: [0.85, 1.2], deep: 0.1 },
    birch: { trees: 0.6, of: [['birch', 0.85], ['oak', 0.05], ['scots', 0.1]], size: [0.75, 1.2], deep: 0.45 },
    oak: { trees: 0.24, of: [['oak', 0.7], ['birch', 0.3]], size: [0.85, 1.25], deep: 0.5 },
    scots: { trees: 0.17, of: [['scots', 0.75], ['birch', 0.25]], size: [0.75, 1.15], deep: 0.4 },
    heath: { trees: 0.018, of: [['birch', 0.6], ['scots', 0.4]], size: [0.5, 0.95], deep: 0.4 },
    common: { trees: 0.02, of: [['oak', 0.7], ['birch', 0.3]], size: [0.8, 1.2], deep: 0 },
    field: { trees: 0.002, of: [['oak', 1]], size: [1, 1.25], deep: 0 },
  };
  const KINDS = Object.keys(GROWTH);
  // trunk: how thick it is where a horse would meet it. tall: metres, at size 1
  const TREES = { corsican: { trunk: 0.24, tall: 15 }, scots: { trunk: 0.28, tall: 12.5 }, birch: { trunk: 0.15, tall: 10.5 }, oak: { trunk: 0.52, tall: 10.5 }, alder: { trunk: 0.17, tall: 7.5 } };

  // ================================================================ places
  // Each is found by riding up to it. at: which node of the tracks it stands by; or its own spot, x and z. clear: metres
  // round it with no trees. It faces the tracks there, or `h`. solid: what a horse has to go round, as [forward, right, radius].
  const PLACES = {
    yard: { name: 'The yard', at: 'yard', x: -84, z: -494, clear: 34, home: true, line: 'Home', solid: [[0, 0, 7]] },
    coppice: { name: 'Brocton Coppice', at: 'oc', x: -344, z: -349, clear: 11, line: 'Oaks that were old before there was a map to put them on', solid: [[0, 0, 1.6]] },
    freda: { name: 'Freda\'s Grave', at: 'fr', x: -264, z: -224, clear: 9, line: 'A good dog, a long way from home', solid: [[0, 0, 1.2]] },
    boulder: { name: 'Glacial Boulder', at: 'gb', x: -416, z: -142, clear: 13, line: 'Came from Scotland, by ice', solid: [[0, 0, 1.9]] },
    trig: { name: 'Anson\'s Bank', at: 'ab', x: -574, z: -52, clear: 12, line: 'A white pillar, and all of the west behind it', solid: [[0, 0, 0.7]] },
    stones: { name: 'Stepping Stones', at: 'ss', x: 3, z: -167, clear: 9, line: 'For people. Horses go through' },
    springs: { name: 'Seven Springs', at: 's7', x: 445, z: -515, clear: 10, line: 'Count them again: there are never seven', solid: [[0, 0, 1.4]] },
    farm: { name: 'Haywood Fields', at: 'hf', x: 607, z: -348, clear: 26, line: 'Somebody has left the gate open for you', solid: [[0, 0, 5.6]] },
    range: { name: 'The Rifle Range', at: 'rr', x: 198, z: -122, clear: 24, line: 'Quiet now. The bank is good for a gallop', solid: [-9, -6, -3, 0, 3, 6, 9].map((z) => [0, z, 1.5]) },
    pools: { name: 'Fairoak Pools', at: 'fo', x: 478, z: 190, clear: 30, line: 'Three of them, one behind the other' },
    cop: { name: 'Stile Cop', at: 'sc', x: 583, z: 343, clear: 22, line: 'A bench, and half of Staffordshire', solid: [[0, 0, 1.1]] },
    tea: { name: 'Marquis Drive', at: 'md', x: 76, z: 253, clear: 24, line: 'Tea, cake and a rail to tie a horse to', solid: [[0, 0, 4.4]] },
    heath: { name: 'Brindley Heath', at: 'bh', x: -171, z: 331, clear: 14, line: 'There was a village here. There are steps, still', solid: [[0, 0, 1.5]] },
    tower: { name: 'Pye Green Tower', at: 'pg', x: -492, z: 350, clear: 20, line: 'If you can see it, you know where you are', solid: [[0, 0, 5.2]] },
    ring: { name: 'Castle Ring', at: 'cr', x: 250, z: 482, clear: 66, line: 'A fort on the highest ground there is, and older than Rome' },
    gorse: { name: 'Moors Gorse', at: 'mg', x: 14, z: 486, clear: 12, line: 'In flower, as it always is somewhere', solid: [[0, 0, 1.8]] },
    park: { name: 'Beaudesert', at: 'bd', x: 527, z: 503, clear: 14, line: 'A gateway to a house that has gone', solid: [[0, -2.6, 0.8], [0, 2.6, 0.8]] },
  };
  const POOLS = [[470, 206, 13], [497, 222, 10], [518, 244, 8]];
  const RAMPART = { x: 250, z: 482, r: 54 };

  // ================================================================ tracks
  const NODES = {
    yard: [-60, -470], ca: [-190, -440], oc: [-330, -330], bf: [-520, -380], fr: [-250, -215], gb: [-400, -130], ab: [-560, -40], tr: [-470, 90], v1: [12, -352], v2: [-38, -250], ss: [-24, -170], se: [38, -160], v3: [-98, -70], v4: [-128, 40], v5: [-130, 150],
    h1: [220, -400], s7: [430, -500], av: [330, -330], hf: [590, -330], hb: [620, -160], rr: [200, -165], pj: [370, -170], lt: [510, -90], pm: [90, -20], pk: [220, 30], bv: [340, 50], fo: [455, 165], ec: [610, 110], sc: [570, 330], md: [60, 235], mp: [200, 210],
    be: [420, 330], bd: [540, 490], cr: [250, 455], mg: [0, 500], cf: [120, 395], bh: [-150, 340], wh: [-300, 180], pg: [-470, 330], hd: [-230, 500], sw: [-580, 450], wf: [-640, 250],
    x1: [-330, -20], x2: [270, -70], x3: [450, 20], x4: [330, 180], x5: [-370, 430], x6: [130, 110], x7: [-470, -250], x8: [470, -230], x9: [110, -270], x0: [310, 360], y1: [-230, -90], y2: [-560, 180], y3: [30, -470], y4: [510, -430], y5: [-60, 420],
  };
  // [from, to, kind, name]. drive: wide and stony. track: room for two. path: one behind the other
  const EDGES = [
    ['yard', 'v1', 'drive', 'Sherbrook Valley'], ['v1', 'v2', 'drive', 'Sherbrook Valley'], ['v2', 'ss', 'drive', 'Sherbrook Valley'], ['ss', 'v3', 'drive', 'Sherbrook Valley'], ['v3', 'v4', 'drive', 'Sherbrook Valley'], ['v4', 'v5', 'drive', 'Sherbrook Valley'],
    ['pg', 'wh', 'drive', 'Marquis Drive'], ['wh', 'v5', 'drive', 'Marquis Drive'], ['v5', 'md', 'drive', 'Marquis Drive'], ['md', 'mp', 'drive', 'Marquis Drive'], ['mp', 'bv', 'drive', 'Birches Valley'], ['bv', 'fo', 'drive', 'Birches Valley'],
    ['yard', 'ca', 'track', 'Heart of England Way'], ['ca', 'oc', 'track', 'Heart of England Way'], ['oc', 'gb', 'track', 'Heart of England Way'], ['gb', 'tr', 'track', 'Heart of England Way'], ['tr', 'wh', 'track', 'Heart of England Way'], ['wh', 'bh', 'track', 'Heart of England Way'], ['bh', 'mg', 'track', 'Heart of England Way'], ['mg', 'cr', 'track', 'Heart of England Way'],
    ['yard', 'y3', 'track', 'Staffordshire Way'], ['y3', 'h1', 'track', 'Staffordshire Way'], ['h1', 's7', 'track', 'Staffordshire Way'], ['s7', 'y4', 'track', 'Staffordshire Way'], ['y4', 'hf', 'track', 'Staffordshire Way'],
    ['s7', 'av', 'track', 'Abraham\'s Valley'], ['av', 'rr', 'track', 'Abraham\'s Valley'], ['rr', 'se', 'track', 'the range road'], ['se', 'ss', 'track', 'the stepping stones'], ['rr', 'pj', 'track', 'the range road'], ['pj', 'lt', 'track', 'Lady Hill'], ['lt', 'hb', 'track', 'Lady Hill'], ['hb', 'hf', 'track', 'the field edge'],
    ['lt', 'bv', 'track', 'Birches Valley'], ['bv', 'pk', 'track', 'Penkridge Bank'], ['pk', 'pm', 'track', 'Penkridge Bank'], ['pm', 'v3', 'track', 'Penkridge Bank'], ['pm', 'rr', 'track', 'the old tramway'], ['pk', 'md', 'track', 'the old tramway'],
    ['fo', 'ec', 'track', 'the Pools road'], ['ec', 'sc', 'track', 'the Pools road'], ['sc', 'be', 'track', 'Beaudesert Old Park'], ['be', 'mp', 'track', 'Beaudesert Old Park'], ['sc', 'bd', 'track', 'Beaudesert Old Park'], ['bd', 'be', 'track', 'Beaudesert Old Park'], ['be', 'cr', 'track', 'Castle Ring'], ['cr', 'cf', 'track', 'Castle Ring'], ['cf', 'md', 'track', 'Castle Ring'],
    ['mg', 'hd', 'track', 'Brindley Heath'], ['hd', 'bh', 'track', 'Brindley Heath'], ['hd', 'sw', 'track', 'the field edge'], ['sw', 'wf', 'track', 'the field edge'], ['wf', 'pg', 'track', 'Pye Green'], ['pg', 'tr', 'track', 'Pye Green'], ['tr', 'ab', 'track', 'Anson\'s Bank'], ['ab', 'gb', 'track', 'Anson\'s Bank'], ['ab', 'bf', 'track', 'Oldacre Valley'], ['bf', 'oc', 'track', 'Oldacre Valley'], ['bf', 'ca', 'track', 'the field edge'],
    ['gb', 'v3', 'track', 'the camp road'], ['bh', 'v5', 'track', 'Brindley Heath'], ['bh', 'md', 'track', 'Brindley Heath'], ['v1', 'h1', 'track', 'Haywood Warren'],
    ['fr', 'oc', 'path'], ['fr', 'v2', 'path'], ['fr', 'ca', 'path'], ['fr', 'gb', 'path'], ['fr', 'y1', 'path'], ['y1', 'v3', 'path'], ['y1', 'x1', 'path'], ['y1', 'gb', 'path'], ['x1', 'gb', 'path'], ['x1', 'v4', 'path'], ['x1', 'wh', 'path'], ['x1', 'tr', 'path'], ['wh', 'v4', 'path'],
    ['pj', 'av', 'path'], ['h1', 'av', 'path'], ['rr', 'x2', 'path'], ['x2', 'pk', 'path'], ['x2', 'pj', 'path'], ['x2', 'bv', 'path'], ['lt', 'x3', 'path'], ['x3', 'bv', 'path'], ['x3', 'fo', 'path'], ['x3', 'ec', 'path'], ['mp', 'x4', 'path'], ['x4', 'fo', 'path'], ['x4', 'be', 'path'], ['x4', 'bv', 'path'],
    ['pg', 'x5', 'path'], ['x5', 'hd', 'path'], ['x5', 'sw', 'path'], ['x5', 'bh', 'path'], ['pk', 'x6', 'path'], ['x6', 'md', 'path'], ['x6', 'mp', 'path'], ['x6', 'pm', 'path'], ['oc', 'x7', 'path'], ['x7', 'gb', 'path'], ['x7', 'bf', 'path'], ['x7', 'ab', 'path'], ['av', 'x8', 'path'], ['x8', 'lt', 'path'], ['x8', 'hf', 'path'], ['x8', 'y4', 'path'],
    ['se', 'x9', 'path'], ['x9', 'v1', 'path'], ['x9', 'h1', 'path'], ['x9', 'rr', 'path'], ['x0', 'mp', 'path'], ['x0', 'be', 'path'], ['x0', 'cr', 'path'], ['x0', 'cf', 'path'], ['y2', 'tr', 'path'], ['y2', 'wf', 'path'], ['y2', 'pg', 'path'], ['y5', 'mg', 'path'], ['y5', 'bh', 'path'], ['y5', 'cf', 'path'], ['y5', 'md', 'path'],
  ];
  const HALF = { drive: 2.1, track: 1.45, path: 0.8 }; // from the middle to the edge
  const BROOK = [[-96, 330], [-72, 262], [-92, 200], [-58, 130], [-82, 62], [-44, -10], [-50, -80], [0, -150], [12, -222], [56, -290], [76, -360], [128, -430], [150, -510], [198, -640]];

  // ================================================================ what is about. where: the kinds of country it is seen in
  Object.assign(H.SIGHTS, {
    fallow: { name: 'Fallow deer', line: 'The whole herd, and every one of them has seen you', shy: true },
    adder: { name: 'Adder', line: 'Asleep in the sun. Leave it there' },
    woodpecker: { name: 'Green woodpecker', line: 'Laughing at something', shy: true },
    nightjar: { name: 'Nightjar', line: 'You thought it was a log' },
    cattle: { name: 'Cattle', line: 'Paid in heather to keep the birches down' },
    squirrel: { name: 'Squirrel', line: 'Has forgotten where it put them', shy: true },
  });
  const ABOUT = [
    ['fallow', ['oak', 'birch', 'heath'], 3], ['adder', ['heath'], 2], ['woodpecker', ['common', 'birch', 'oak'], 2], ['nightjar', ['heath', 'scots'], 2], ['cattle', ['heath'], 2], ['squirrel', ['pine', 'oak'], 3], ['fox', ['birch', 'pine', 'field'], 2], ['hare', ['field', 'heath'], 2],
    ['sheep', ['field'], 3], ['buzzard', ['heath', 'field'], 2], ['owl', ['field', 'birch'], 1], ['deer', ['birch', 'pine'], 1], ['picnic', ['common', 'heath'], 1], ['swing', ['oak', 'birch'], 1], ['cairn', ['heath'], 1], ['balloon', ['field', 'heath'], 1], ['kite', ['common', 'heath'], 1], ['hives', ['heath', 'field'], 1], ['scarecrow', ['field'], 1],
  ];

  let made = null;
  function chase() {
    if (made) return made;
    const rnd = H.dice(4711);
    // ---------------------------------------------------------------- smooth noise, from a sheet of random numbers
    const LAT = 64;
    const lattice = Float32Array.from({ length: LAT * LAT }, rnd);
    const noise = (x, z) => {
      const [i, j] = [Math.floor(x), Math.floor(z)];
      const [u, v] = [x - i, z - j];
      const [a, b] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
      const [i0, i1, j0, j1] = [i & 63, (i + 1) & 63, (j & 63) * LAT, ((j + 1) & 63) * LAT];
      return lerp(lerp(lattice[j0 + i0], lattice[j0 + i1], a), lerp(lattice[j1 + i0], lattice[j1 + i1], a), b) * 2 - 1;
    };
    /** Always the same number, 0 to 1, for one square of the ground. */
    const speck = (i, j, s) => {
      let h = (i * 374761393 + j * 668265263 + s * 974634777) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };

    // ---------------------------------------------------------------- the brook
    const brook = [];
    for (let i = 0; i < BROOK.length - 1; i++) for (let j = 0; j < 10; j++) {
      const [a, b, c, d] = [-1, 0, 1, 2].map((k) => BROOK[clamp(i + k, 0, BROOK.length - 1)]);
      const t = j / 10;
      const at = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      const q = i * 10 + j;
      brook.push([at(0) + Math.sin(q * 0.83) * 2.2, at(1) + Math.cos(q * 0.61) * 1.2]);
    }
    brook.push(BROOK[BROOK.length - 1]);
    const offBrook = (x, z) => {
      let best = 1e9;
      for (let i = 1; i < brook.length; i++) {
        const [ax, az] = brook[i - 1];
        const [dx, dz] = [brook[i][0] - ax, brook[i][1] - az];
        const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
        const d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
        if (d < best) best = d;
      }
      return Math.sqrt(best);
    };
    const offPools = (x, z) => Math.min(...POOLS.map(([a, b, r]) => Math.hypot(x - a, z - b) - r));
    /** Metres to the nearest water: from the middle of the brook, or from the edge of a pool. */
    const wet = (x, z) => Math.min(offBrook(x, z), Math.max(0, offPools(x, z) + 2.4));

    // ---------------------------------------------------------------- the shape of the country, before anybody walked on it
    const HILLS = [[250, 482, 190, 15], [575, 340, 130, 9], [-480, 340, 150, 7], [-400, -140, 170, 5], [-570, -50, 120, 5], [330, -330, 110, 4], [-150, 330, 120, 3]];
    const bowl = (d) => (d < 2.4 ? -BED * (1 - (d / 2.4) ** 2) : 0.1 * (d - 2.4));
    const wild = (x, z) => {
      let y = 13 + 5.5 * noise(x / 260 + 7.3, z / 260 + 1.9) + 2.6 * noise(x / 108 + 3.1, z / 108 + 8.8) + 0.75 * noise(x / 37, z / 37 + 5.5) + 0.16 * noise(x / 11 + 9.1, z / 11);
      for (const [a, b, r, h] of HILLS) {
        const d = ((x - a) ** 2 + (z - b) ** 2) / (r * r * 0.5);
        if (d < 9) y += h * Math.exp(-d);
      }
      const r = Math.hypot(x - RAMPART.x, z - RAMPART.z);
      if (r < 90) y += 3.1 * Math.exp(-(((r - RAMPART.r) / 4.6) ** 2)) - 1.7 * Math.exp(-(((r - RAMPART.r - 9.5) / 4) ** 2));
      const b = offBrook(x, z);
      if (b < 165) y = lerp(bowl(b), y, smooth(6, 165, b) ** 0.85);
      const p = offPools(x, z) + 2.4;
      if (p < 74) y = lerp(p < 2.4 ? -Math.min(1.4, BED + (2.4 - p) * 0.24) : 0.11 * (p - 2.4), y, smooth(4, 74, p));
      return y;
    };

    // ---------------------------------------------------------------- what grows there
    const nearest = (x, z) => {
      const [a, b] = [x + 27 * noise(x / 64 + 2, z / 64) + 9 * noise(x / 21, z / 21 + 4), z + 27 * noise(x / 64, z / 64 + 33) + 9 * noise(x / 21 + 7, z / 21)];
      let [d1, d2, k1, k2] = [1e9, 1e9, 0, 0];
      for (let i = 0; i < PATCHES.length; i++) {
        const q = PATCHES[i];
        const d = Math.hypot(a - q[0], b - q[1]) - q[3];
        if (d < d1) [d2, k2, d1, k1] = [d1, k1, d, i];
        else if (d < d2) [d2, k2] = [d, i];
      }
      return [PATCHES[k1][2], PATCHES[k2][2], d2 - d1];
    };
    const kindAt = (x, z) => nearest(x, z)[0];

    // ---------------------------------------------------------------- the tracks: a line of points each, ends shared
    const points = []; // { x, z, y, wet }
    const nodes = {};
    for (const id in NODES) {
      nodes[id] = { id, i: points.length, x: NODES[id][0], z: NODES[id][1], edges: [] };
      points.push({ x: NODES[id][0], z: NODES[id][1] });
    }
    const edges = EDGES.map(([a, b, kind, name = 'a path'], n) => {
      const [p, q] = [NODES[a], NODES[b]];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const [ux, uz] = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      // it wanders a little on its way, less if it is wide, and leaves each end the way it is going
      const some = Math.max(2, Math.round(len / 48));
      const sway = { drive: 0.045, track: 0.075, path: 0.1 }[kind] * len;
      const via = [p];
      const dice = H.dice(n * 131 + 17);
      const bend = (dice() - 0.5) * 2;
      for (let i = 1; i < some; i++) {
        const t = i / some;
        const off = (bend * Math.sin(Math.PI * t) + 0.7 * (dice() - 0.5) * Math.sin(Math.PI * t) ** 0.5) * sway;
        via.push([lerp(p[0], q[0], t) - uz * off, lerp(p[1], q[1], t) + ux * off]);
      }
      via.push(q);
      const raw = [];
      for (let i = 0; i < via.length - 1; i++) for (let j = 0; j < 16; j++) {
        const [A, B, C, D] = [-1, 0, 1, 2].map((k) => via[i + k] || (i + k < 0 ? [2 * p[0] - via[1][0], 2 * p[1] - via[1][1]] : [2 * q[0] - via[via.length - 2][0], 2 * q[1] - via[via.length - 2][1]]));
        const t = j / 16;
        raw.push([0, 1].map((k) => 0.5 * (2 * B[k] + (C[k] - A[k]) * t + (2 * A[k] - 5 * B[k] + 4 * C[k] - D[k]) * t * t + (3 * B[k] - A[k] - 3 * C[k] + D[k]) * t * t * t)));
      }
      raw.push(q);
      let length = 0;
      for (let i = 1; i < raw.length; i++) length += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
      const count = Math.max(3, Math.round(length / 4));
      const step = length / count;
      const ids = [nodes[a].i];
      let [over, k] = [0, 1];
      for (let i = 1; i < count; i++) {
        const want = i * step;
        for (;;) {
          const d = Math.hypot(raw[k][0] - raw[k - 1][0], raw[k][1] - raw[k - 1][1]);
          if (over + d >= want || k === raw.length - 1) {
            const t = clamp((want - over) / (d || 1));
            ids.push(points.length);
            points.push({ x: lerp(raw[k - 1][0], raw[k][0], t), z: lerp(raw[k - 1][1], raw[k][1], t) });
            break;
          }
          over += d;
          k++;
        }
      }
      ids.push(nodes[b].i);
      const e = { n, a, b, kind, name, ids, step, length, half: HALF[kind] };
      nodes[a].edges.push(e);
      nodes[b].edges.push(e);
      return e;
    });
    // their height: the country's, made even, never too steep, and down to the water where one crosses it
    for (const p of points) {
      p.y = wild(p.x, p.z);
      p.wet = wet(p.x, p.z);
      p.set = p.wet < 7;
      if (p.set) p.y = p.wet < 2.4 ? bowl(p.wet) : 0.05 + p.wet * 0.06;
    }
    const links = edges.flatMap((e) => e.ids.slice(1).map((q, i) => [points[e.ids[i]], points[q], e.step]));
    for (let pass = 0; pass < 4; pass++) {
      for (const p of points) [p.sum, p.n] = [p.y * 1.2, 1.2];
      for (const [p, q] of links) [p.sum, q.sum, p.n, q.n] = [p.sum + q.y, q.sum + p.y, p.n + 1, q.n + 1];
      for (const p of points) if (!p.set) p.y = p.sum / p.n;
    }
    for (let pass = 0; pass < 260; pass++) for (const [p, q, step] of links) {
      const over = Math.abs(q.y - p.y) - 0.15 * step;
      if (over <= 0 || (p.set && q.set)) continue;
      const up = Math.sign(q.y - p.y) * over;
      const [a, b] = p.set ? [0, 1] : q.set ? [1, 0] : [0.5, 0.5];
      p.y += up * a;
      q.y -= up * b;
    }

    // ---------------------------------------------------------------- where the tracks are, on a sheet of squares
    const [NX, NZ] = [(X * 2) / G, (Z * 2) / G];
    const FAR = 9; // beyond this it only says 'far'
    const lanes = new Float32Array(NX * NZ).fill(FAR);
    const buckets = new Map(); // the points of the tracks, by squares of 12 metres
    const bucket = (x, z) => Math.floor((x + X) / 12) * 4096 + Math.floor((z + Z) / 12);
    const put = (map, k, v) => (map.has(k) ? map.get(k).push(v) : map.set(k, [v]));
    points.forEach((p) => put(buckets, bucket(p.x, p.z), p));
    for (const e of edges) for (let i = 1; i < e.ids.length; i++) {
      const [p, q] = [points[e.ids[i - 1]], points[e.ids[i]]];
      for (let t = 0; t < 1; t += 0.25) {
        const [x, z] = [lerp(p.x, q.x, t), lerp(p.z, q.z, t)];
        const [ci, cj] = [Math.floor((x + X) / G), Math.floor((z + Z) / G)];
        for (let a = ci - 6; a <= ci + 6; a++) for (let b = cj - 6; b <= cj + 6; b++) {
          if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
          const d = Math.hypot((a + 0.5) * G - X - x, (b + 0.5) * G - Z - z) - e.half;
          if (d < lanes[b * NX + a]) lanes[b * NX + a] = d;
        }
      }
    }
    const lane = (x, z) => {
      const [u, v] = [clamp((x + X) / G - 0.5, 0, NX - 1.001), clamp((z + Z) / G - 0.5, 0, NZ - 1.001)];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const o = j * NX + i;
      return lerp(lerp(lanes[o], lanes[o + 1], u - i), lerp(lanes[o + NX], lanes[o + NX + 1], u - i), v - j);
    };

    // ---------------------------------------------------------------- the ground, a piece at a time
    const height = (x, z) => {
      let [W, Y, best] = [0, 0, 1e9];
      const [ci, cj] = [Math.floor((x + X) / 12), Math.floor((z + Z) / 12)];
      for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) {
        const list = buckets.get(a * 4096 + b);
        if (list) for (const p of list) {
          const d = (p.x - x) ** 2 + (p.z - z) ** 2;
          if (d < best) best = d;
          const w = 1 / (d + 2) ** 2;
          W += w;
          Y += w * p.y;
        }
      }
      const y = wild(x, z);
      if (!W) return y;
      const on = lerp(Y / W, y, smooth(3, 11.5, Math.sqrt(best)));
      const d = wet(x, z);
      return d > 9 ? on : Math.min(on, lerp(bowl(d), on, smooth(2.6, 7, d)));
    };
    const TI = Math.ceil((X * 2) / TILE);
    const TJ = Math.ceil((Z * 2) / TILE);
    const K = TILE / G;
    const tiles = new Array(TI * TJ).fill(null);
    /** The heights of one piece of the ground, (K + 1) by (K + 1), by x and then z. */
    const tile = (i, j) => {
      const o = i * TJ + j;
      if (tiles[o]) return tiles[o];
      const Y = new Float32Array((K + 1) * (K + 1));
      for (let a = 0; a <= K; a++) for (let b = 0; b <= K; b++) Y[a * (K + 1) + b] = height(i * TILE + a * G - X, j * TILE + b * G - Z);
      return (tiles[o] = Y);
    };
    const ground = (x, z) => {
      const [px, pz] = [clamp(x + X, 0, X * 2 - 0.01), clamp(z + Z, 0, Z * 2 - 0.01)];
      const [i, j] = [Math.floor(px / TILE), Math.floor(pz / TILE)];
      const Y = tile(i, j);
      const [u, v] = [(px - i * TILE) / G, (pz - j * TILE) / G];
      const [a, b] = [Math.floor(u), Math.floor(v)];
      const [f, g] = [u - a, v - b];
      const o = a * (K + 1) + b;
      const [p, q, r, s] = [Y[o], Y[o + 1], Y[o + K + 1], Y[o + K + 2]];
      return f > g ? p + (r - p) * f + (s - r) * g : p + (q - p) * g + (s - q) * f;
    };

    // ---------------------------------------------------------------- things to jump: beside the tracks, and out in the open
    const places = Object.entries(PLACES).map(([id, p]) => ({ id, h: Math.atan2(-(NODES[p.at][1] - p.z), NODES[p.at][0] - p.x), ...p }));
    const logs = [];
    const LOOK = { field: ['bales', 'wall', 'log'], common: ['log', 'wall'], heath: ['log', 'log', 'wall'] };
    const pointOn = (e, s) => {
      const u = clamp(s / e.step, 0, e.ids.length - 1.001);
      const i = Math.floor(u);
      const [p, q] = [points[e.ids[i]], points[e.ids[i + 1]]];
      return { x: lerp(p.x, q.x, u - i), z: lerp(p.z, q.z, u - i), h: Math.atan2(-(q.z - p.z), q.x - p.x) };
    };
    const flat = (x, z, h) => [-10, -5, 5, 10].every((d) => Math.abs(height(x + Math.cos(h) * d, z - Math.sin(h) * d) - height(x, z)) < 0.14 * Math.abs(d));
    const room = (x, z, r) => places.every((p) => Math.hypot(p.x - x, p.z - z) > r + 8) && logs.every((l) => Math.hypot(l.x - x, l.z - z) > 38) && wet(x, z) > 16;
    for (const e of edges) {
      if (e.kind === 'drive' || e.length < 90 || rnd() < 0.42) continue;
      for (let tries = 0; tries < 12; tries++) {
        const s = e.length * (0.25 + 0.5 * rnd());
        const p = pointOn(e, s);
        const turned = Math.abs(near(pointOn(e, s + 12).h - pointOn(e, s - 12).h));
        const side = (rnd() < 0.5 ? -1 : 1) * (e.half + 2.7);
        const [x, z] = [p.x - Math.sin(p.h) * side, p.z - Math.cos(p.h) * side];
        if (turned > 0.22 || !flat(x, z, p.h) || !room(x, z, 6)) continue;
        logs.push({ type: 'log', look: 'log', h: +(0.45 + 0.2 * rnd()).toFixed(2), x, z, turn: p.h, i: logs.length });
        break;
      }
    }
    for (let i = 0, more = 0; i < 3000 && more < 20; i++) {
      const [x, z, h] = [(rnd() * 2 - 1) * (X - 60), (rnd() * 2 - 1) * (Z - 60), (rnd() - 0.5) * Math.PI];
      const looks = LOOK[kindAt(x, z)];
      if (!looks || lane(x, z) < 6 || !flat(x, z, h) || !room(x, z, 6)) continue;
      logs.push({ type: 'log', look: looks[Math.floor(rnd() * looks.length)], h: +(0.5 + 0.18 * rnd()).toFixed(2), x, z, turn: h, i: logs.length });
      more++;
    }

    // ---------------------------------------------------------------- lost horseshoes: off the tracks, so that it pays to leave them
    const shoes = [];
    const lostIn = (x, z, r) => places.every((p) => p.home || Math.hypot(p.x - x, p.z - z) > r) && shoes.every((s) => Math.hypot(s.x - x, s.z - z) > 150);
    for (let i = 0; i < 9000 && shoes.length < 24; i++) {
      const [x, z] = [(rnd() * 2 - 1) * (X - 45), (rnd() * 2 - 1) * (Z - 45)];
      if (lane(x, z) < 8.9 || wet(x, z) < 9 || !lostIn(x, z, 40) || logs.some((l) => Math.hypot(l.x - x, l.z - z) < 14)) continue;
      shoes.push({ id: shoes.length, x, z, turn: rnd() * 6.28 });
    }

    // ---------------------------------------------------------------- trees, by plots, kept in squares to find them fast
    const BOX = 24;
    const [BI, BJ] = [Math.ceil((X * 2) / BOX), Math.ceil((Z * 2) / BOX)];
    const woods = Array.from({ length: BI * BJ }, () => []);
    const boxOf = (x, z) => clamp(Math.floor((x + X) / BOX), 0, BI - 1) * BJ + clamp(Math.floor((z + Z) / BOX), 0, BJ - 1);
    const pick = (of, r) => {
      for (const [k, w] of of) if ((r -= w) < 0) return k;
      return of[0][0];
    };
    const spots = Array.from({ length: BI * BJ }, () => []); // places, logs and shoes that want room round them
    const claim = (x, z, r, test) => {
      for (let a = Math.floor((x - r + X) / BOX); a <= Math.floor((x + r + X) / BOX); a++) for (let b = Math.floor((z - r + Z) / BOX); b <= Math.floor((z + r + Z) / BOX); b++) if (a >= 0 && b >= 0 && a < BI && b < BJ) spots[a * BJ + b].push(test);
    };
    for (const p of places) claim(p.x, p.z, p.clear, (x, z) => Math.hypot(p.x - x, p.z - z) < p.clear);
    for (const s of shoes) claim(s.x, s.z, 3, (x, z) => Math.hypot(s.x - x, s.z - z) < 2.4);
    // a lane before and after each jump, so that there is room to canter at it
    for (const l of logs) claim(l.x, l.z, 17, (x, z) => {
      const [a, c] = H.seen(l, x, z);
      return Math.abs(a) < 16 && Math.abs(c) < 3.1;
    });
    let count = 0;
    for (let i = 0; i < (X * 2) / PLOT; i++) for (let j = 0; j < (Z * 2) / PLOT; j++) {
      const [x, z] = [(i + 0.5 + (speck(i, j, 1) - 0.5) * 0.62) * PLOT - X, (j + 0.5 + (speck(i, j, 2) - 0.5) * 0.62) * PLOT - Z];
      const luck = speck(i, j, 3);
      if (luck > 0.86) continue;
      const clear = lane(x, z);
      if (clear < 1.5) continue;
      const b = offBrook(x, z);
      const kind = kindAt(x, z);
      const g = GROWTH[kind];
      let k;
      let size = g.size;
      if (b < 22 && b > 3.6 && luck < 0.34 && Math.abs(b - 7) < 6) [k, size] = ['alder', [0.8, 1.2]];
      else {
        // woods are thicker in some places than in others, and thin out at their edges
        const thick = clamp(0.82 + 0.5 * noise(x / 47 + 11, z / 47), 0.4, 1.05);
        if (b < 7 || luck > g.trees * thick || offPools(x, z) < 2) continue;
        k = pick(g.of, speck(i, j, 4));
      }
      if (k === 'oak' && clear < 2.6) continue;
      if (Math.abs(x) > X - 4 || Math.abs(z) > Z - 4 || spots[boxOf(x, z)].some((f) => f(x, z))) continue;
      const s = lerp(size[0], size[1], speck(i, j, 5));
      woods[boxOf(x, z)].push({ x, z, k, s, turn: speck(i, j, 6) * 6.283, r: TREES[k].trunk * s });
      count++;
    }
    const each = (list, x, z, r, fn) => {
      const [a0, a1, b0, b1] = [Math.floor((x - r + X) / BOX), Math.floor((x + r + X) / BOX), Math.floor((z - r + Z) / BOX), Math.floor((z + r + Z) / BOX)];
      for (let a = Math.max(0, a0); a <= Math.min(BI - 1, a1); a++) for (let b = Math.max(0, b0); b <= Math.min(BJ - 1, b1); b++) for (const t of list[a * BJ + b]) fn(t);
    };
    // what else a horse has to go round: buildings, stones, and water too deep for it
    const solids = Array.from({ length: BI * BJ }, () => []);
    const solid = (x, z, r) => {
      const o = { x, z, r };
      for (let a = Math.floor((x - r + X) / BOX); a <= Math.floor((x + r + X) / BOX); a++) for (let b = Math.floor((z - r + Z) / BOX); b <= Math.floor((z + r + Z) / BOX); b++) if (a >= 0 && b >= 0 && a < BI && b < BJ) solids[a * BJ + b].push(o);
    };
    for (const p of places) for (const [on, side, r] of p.solid || []) solid(p.x + Math.cos(p.h) * on + Math.sin(p.h) * side, p.z - Math.sin(p.h) * on + Math.cos(p.h) * side, r);
    for (const [x, z, r] of POOLS) solid(x, z, r - 1.6);
    for (const n of Object.values(nodes)) {
      // a fingerpost stands in the widest gap between the tracks that meet here
      const out = n.edges.map((e) => {
        const p = points[e.a === n.id ? e.ids[1] : e.ids[e.ids.length - 2]];
        return Math.atan2(-(p.z - n.z), p.x - n.x);
      }).sort((a, b) => a - b);
      let best = [0, 0];
      out.forEach((a, i) => {
        const gap = (i + 1 < out.length ? out[i + 1] : out[0] + Math.PI * 2) - a;
        if (gap > best[0]) best = [gap, a + gap / 2];
      });
      const far = 3.4 / Math.max(0.5, Math.sin(Math.min(best[0], Math.PI) / 2));
      n.post = { x: n.x + Math.cos(best[1]) * far, z: n.z - Math.sin(best[1]) * far };
      solid(n.post.x, n.post.z, 0.12);
    }

    // ---------------------------------------------------------------- the way to everywhere, for the fingerposts
    const ways = {}; // ways[node][place] = { e: which track to take, d: how far it is }
    for (const id in nodes) ways[id] = {};
    for (const p of places) {
      const d = { [p.at]: 0 };
      const todo = new Set(Object.keys(nodes));
      while (todo.size) {
        let at = null;
        for (const id of todo) if (d[id] !== undefined && (at === null || d[id] < d[at])) at = id;
        if (at === null) break;
        todo.delete(at);
        for (const e of nodes[at].edges) {
          const to = e.a === at ? e.b : e.a;
          if (d[to] === undefined || d[at] + e.length < d[to]) {
            d[to] = d[at] + e.length;
            ways[to][p.id] = { e, d: d[to] };
          }
        }
      }
    }
    // what each arm says: the nearest place that way, and nothing said twice
    for (const n of Object.values(nodes)) {
      n.arms = [];
      for (const e of n.edges) {
        const there = places.filter((p) => ways[n.id][p.id] && ways[n.id][p.id].e === e).sort((a, b) => ways[n.id][a.id].d - ways[n.id][b.id].d);
        if (!there.length) continue;
        const p = points[e.a === n.id ? e.ids[2] : e.ids[e.ids.length - 3]];
        n.arms.push({ to: there[0].id, d: ways[n.id][there[0].id].d, h: Math.atan2(-(p.z - n.z), p.x - n.x) });
      }
    }

    // ---------------------------------------------------------------- finding the track underfoot
    const pieces = new Map(); // every four metres of track, by squares of 12 metres
    for (const e of edges) for (let i = 1; i < e.ids.length; i++) {
      const [p, q] = [points[e.ids[i - 1]], points[e.ids[i]]];
      const [a, b] = [bucket(p.x, p.z), bucket(q.x, q.z)];
      put(pieces, a, [e, i - 1]);
      if (a !== b) put(pieces, b, [e, i - 1]);
    }
    /**
     * The track here, or null: { e, s: metres from its first end, off: metres to the left of it, way: 1 or -1 (the way
     * the horse faces along it), turned: radians it is turned to the left of that }. The best fit if there are several.
     */
    function track(x, z, heading, reach = 2.6) {
      let best = null;
      const [ci, cj] = [Math.floor((x + X) / 12), Math.floor((z + Z) / 12)];
      for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) for (const [e, i] of pieces.get(a * 4096 + b) || []) {
        const [p, q] = [points[e.ids[i]], points[e.ids[i + 1]]];
        const [dx, dz] = [q.x - p.x, q.z - p.z];
        const t = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz));
        const d = Math.hypot(x - p.x - dx * t, z - p.z - dz * t);
        if (d > e.half + reach) continue;
        const h = Math.atan2(-dz, dx);
        const way = Math.cos(heading - h) >= 0 ? 1 : -1;
        const along = way > 0 ? h : h + Math.PI;
        const turned = near(heading - along);
        const cost = d + Math.abs(turned) * 2.4;
        if (best && cost >= best.cost) continue;
        const off = -(x - p.x - dx * t) * Math.sin(along) - (z - p.z - dz * t) * Math.cos(along);
        best = { e, s: (i + t) * e.step, off, way, turned, cost };
      }
      return best;
    }
    /** A place further on along a track, over the crossroads too: there it goes on as straight as it can. */
    function onwards({ e, s, way }, far) {
      for (let n = 0; n < 6; n++) {
        const left = way > 0 ? e.length - s : s;
        if (left >= far) return pointOn(e, s + way * far);
        far -= left;
        const at = way > 0 ? e.b : e.a;
        const from = pointOn(e, way > 0 ? e.length - 3 : 3);
        const h = Math.atan2(-(nodes[at].z - from.z), nodes[at].x - from.x);
        let best = null;
        for (const q of nodes[at].edges) {
          if (q === e) continue;
          const out = q.a === at ? 1 : -1;
          const p = pointOn(q, out > 0 ? 8 : q.length - 8);
          const turn = Math.abs(near(Math.atan2(-(p.z - nodes[at].z), p.x - nodes[at].x) - h)) + (q.name === e.name ? -0.35 : 0);
          if (!best || turn < best.turn) best = { q, out, turn };
        }
        if (!best || best.turn > 1.5) return { x: nodes[at].x + Math.cos(h) * far, z: nodes[at].z - Math.sin(h) * far };
        [e, way] = [best.q, best.out];
        s = way > 0 ? 0 : e.length;
      }
      return pointOn(e, s);
    }

    /** What is about today: the same for one seed. */
    function day(seed = 1) {
      const dice = H.dice(seed * 23 + 9);
      const sights = [];
      for (const [what, where, most] of ABOUT) {
        const n = Math.max(most > 1 ? 1 : 0, Math.round(most * (0.45 + 0.55 * dice())));
        for (let k = 0; k < n; k++) for (let tries = 0; tries < 60; tries++) {
          const e = edges[Math.floor(dice() * edges.length)];
          const p = pointOn(e, dice() * e.length);
          const far = what === 'balloon' ? 46 + 20 * dice() : what === 'adder' ? e.half + 1.6 : e.half + 5.5 + 7 * dice();
          const side = (dice() < 0.5 ? -1 : 1) * far;
          const [x, z] = [p.x - Math.sin(p.h) * side, p.z - Math.cos(p.h) * side];
          if (Math.abs(x) > X - 20 || Math.abs(z) > Z - 20 || !where.includes(kindAt(x, z)) || (lane(x, z) < 4 && what !== 'adder') || wet(x, z) < 8) continue;
          if (places.some((q) => Math.hypot(q.x - x, q.z - z) < q.clear + 6) || logs.some((q) => Math.hypot(q.x - x, q.z - z) < 13) || shoes.some((q) => Math.hypot(q.x - x, q.z - z) < 9) || sights.some((q) => Math.hypot(q.x - x, q.z - z) < (q.what === what ? 260 : 60))) continue;
          let [shut, tight] = [0, false];
          const [dx, dz] = [p.x - x, p.z - z];
          each(woods, (x + p.x) / 2, (z + p.z) / 2, far, (t) => {
            if (Math.hypot(t.x - x, t.z - z) < (what === 'fallow' || what === 'cattle' || what === 'sheep' ? 3.4 : 2.2)) tight = true;
            const u = clamp(((t.x - x) * dx + (t.z - z) * dz) / (dx * dx + dz * dz));
            if (Math.hypot(t.x - x - dx * u, t.z - z - dz * u) < t.r + 0.5) shut++;
          });
          if (tight || shut) continue;
          sights.push({ what, x, z, h: Math.atan2(-dz, dx), y: ground(x, z), seen: false, gone: false });
          break;
        }
      }
      // and one heron, always by the pools
      const [a, b, r] = POOLS[Math.floor(dice() * POOLS.length)];
      const h = Math.atan2(-(NODES.fo[1] - b), NODES.fo[0] - a) + (dice() - 0.5);
      const [x, z] = [a + Math.cos(h) * (r - 1.4), b - Math.sin(h) * (r - 1.4)];
      sights.push({ what: 'heron', x, z, h, y: ground(x, z), seen: false, gone: false });
      return { seed, sights };
    }

    /** What grows everywhere, as numbers of KINDS, one for each square of 4 metres, by z and then x. Made when first asked for. */
    let sheet = null;
    const kinds = () => {
      if (sheet) return sheet;
      const [wide, tall] = [NX / 2, NZ / 2];
      const data = new Uint8Array(wide * tall);
      for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) data[j * wide + i] = KINDS.indexOf(kindAt((i + 0.5) * G * 2 - X, (j + 0.5) * G * 2 - Z));
      return (sheet = { data, wide, tall });
    };

    /**
     * The way from here to a place by the tracks: { points: [[x, z], …], length }. h: the way the horse faces, which it would
     * rather not have to turn round from.
     */
    function way(x, z, id, h = null) {
      const p = places.find((q) => q.id === id);
      let best = null;
      for (const e of edges) for (let i = 0; i < e.ids.length; i += 2) {
        const q = points[e.ids[i]];
        const d = Math.hypot(q.x - x, q.z - z);
        if (d > 90 && best) continue;
        const s = i * e.step;
        for (const [node, left, on] of [[e.b, e.length - s, 1], [e.a, s, -1]]) {
          const w = ways[node][id];
          if (!w && node !== p.at) continue;
          const back = h !== null && d < 6 ? 14 * (1 - Math.cos(h - pointOn(e, s).h - (on > 0 ? 0 : Math.PI))) : 0;
          const cost = d * 1.7 + left + (w ? w.d : 0) + back;
          if (!best || cost < best.cost) best = { e, i, node, on, cost };
        }
      }
      const out = [];
      const walk = (e, from, on) => {
        for (let i = from; i >= 0 && i < e.ids.length; i += on) out.push([points[e.ids[i]].x, points[e.ids[i]].z]);
      };
      walk(best.e, best.i, best.on);
      for (let at = best.node; at !== p.at;) {
        const { e } = ways[at][id];
        walk(e, e.a === at ? 1 : e.ids.length - 2, e.a === at ? 1 : -1);
        at = e.a === at ? e.b : e.a;
      }
      out.push([p.x, p.z]);
      // not back over ground that is behind already
      while (out.length > 2 && Math.hypot(out[1][0] - x, out[1][1] - z) < Math.hypot(out[0][0] - x, out[0][1] - z) + 1) out.shift();
      let length = Math.hypot(out[0][0] - x, out[0][1] - z);
      for (let i = 1; i < out.length; i++) length += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
      return { points: out, length };
    }

    const start = (() => {
      const e = edges[0];
      const p = pointOn(e, 5);
      return { x: p.x, z: p.z, h: p.h };
    })();
    return (made = {
      name: 'The Chase', X, Z, G, TILE, K, TI, TJ, BOX, BI, BJ, NX, NZ, PATCHES, POOLS, RAMPART, BED, GROWTH, TREES,
      noise, speck, wild, height, nearest, kindAt, wet, offBrook, offPools, lane, lanes, tile, ground, brook, nodes, edges, points, pointOn, places, logs, shoes, woods, solids, count, track, onwards, way, kinds, day, start,
      ways, eachTree: (x, z, r, fn) => each(woods, x, z, r, fn), eachSolid: (x, z, r, fn) => each(solids, x, z, r, fn), length: edges.reduce((a, e) => a + e.length, 0),
    });
  }

  /** The metres of a track that count as ridden together. */
  const PIECE = 16;
  const GLINT = 55; // metres from which a lost shoe catches the light,
  const OUTLOOK = 70; // and from which a place is worth stopping to look at
  /**
   * Riding wherever you like. Nothing is asked for and nothing goes wrong. known: the ids of places, the numbers of shoes
   * and the pieces of track ('3:12') found on other days. logs: what there is to jump, if it is not what is always there.
   * news: [{ kind: 'clear' | 'refuse' | 'place' | 'shoe' | 'flown' | 'edge' | 'home', … }]
   */
  function roaming(horse, rider, land, day, { schooling = 0.5, trust = 0.5, fitness = 0.5, talent = {}, seed = 1 } = {}, { places = [], shoes = [], ridden = [], follow = true, logs = land.logs, tiring = null } = {}) {
    const { ground, lane } = land;
    const straight = { length: 1e6, at: (s) => ({ x: s, z: 1e5, h: 0, k: 0 }) }; // the jumper wants a line; nobody rides it
    const over = H.jumper(horse, rider, { fences: logs, path: straight, at: [], allowed: 1e6, level: 1 }, { schooling, trust, fitness, talent, seed, free: true, round: true, tiring });
    const me = {
      time: 0, far: 0, fast: 0, news: [], places: new Set(places), shoes: new Set(shoes), ridden: new Set(ridden), jumped: new Set(), fresh: { places: [], shoes: [], ridden: 0 }, sights: day.sights,
      on: null, // the track underfoot
      place: null, // where she is, if it has a name
      near: null, // what look() would show: { kind, x, z, d, fresh, … }
      follow, // the horse keeps to a track by itself while nobody steers
      home: false,
      get sight() { return over.sight; },
      get locked() { return over.locked; },
      get seen() { return day.sights.filter((q) => q.seen); },
      get glint() { return glint; },
    };
    let bend = 0; // the way it last went round something
    let since = 0;
    let glint = null; // a lost shoe not far off
    let edge = 0;
    let left = false; // out of the yard: coming back to it means something
    const busy = () => horse.doing === 'jump' || horse.doing === 'refuse' || over.locked;

    /**
     * The turn, as 1 / radius, that takes it on as nearly as asked without meeting a trunk: a few ways round are tried,
     * and the best is taken. Returns [turn, metres of open ground that way].
     */
    function wayRound(k0, v, most) {
      const { x, z, heading } = horse.at;
      const [fx, fz] = [Math.cos(heading), -Math.sin(heading)];
      const look = 2.4 + v * 1.15;
      const about = [];
      const add = (o) => {
        const [dx, dz] = [o.x - x, o.z - z];
        const a = dx * fx + dz * fz;
        if (a < -0.6 - o.r || a > look + o.r + 1) return;
        const b = dx * fz - dz * fx; // to the left
        if (Math.abs(b) < look * 0.8 + o.r + 1.4) about.push([a, b, o.r + 0.62]);
      };
      const [mx, mz] = [x + fx * look * 0.5, z + fz * look * 0.5];
      land.eachTree(mx, mz, look * 0.6 + 1, add);
      const met = new Set();
      land.eachSolid(mx, mz, look * 0.6 + 1, (o) => !met.has(o) && (met.add(o), add(o)));
      // a log is gone round too, unless it is about to be jumped
      const aimed = over.sight && over.sight.f;
      for (const l of logs) {
        if (l === aimed || Math.abs(l.x - x) > look + 3 || Math.abs(l.z - z) > look + 3) continue;
        for (const s of [-1, -0.33, 0.33, 1]) add({ x: l.x - Math.sin(l.turn) * s * H.HALF_FENCE, z: l.z - Math.cos(l.turn) * s * H.HALF_FENCE, r: 0.45 });
      }
      if (!about.length) return [k0, look];
      const open = (k) => {
        let free = look;
        const s = k < 0 ? -1 : 1;
        const r = Math.abs(k) < 0.004 ? 0 : 1 / Math.abs(k);
        for (const [a, b0, room] of about) {
          const b = b0 * s;
          const aside = r ? Math.abs(Math.hypot(a, b - r) - r) : Math.abs(b);
          if (aside >= room) continue;
          const on = r ? Math.atan2(a, r - b) * r : a;
          if (on < 0) continue;
          free = Math.min(free, Math.max(0, on - Math.sqrt(room * room - aside * aside)));
        }
        return free;
      };
      let best = null;
      for (let i = -6; i <= 6; i++) {
        const k = i === 0 ? k0 : (i / 6) * most;
        const free = open(k);
        const cost = (Math.abs(k - k0) / most) * 0.9 + ((look - free) / look) * 3.2 + (bend && k * bend < 0 && free < look ? 0.35 : 0);
        if (!best || cost < best.cost) best = { k, free, cost };
      }
      bend = best.k !== k0 ? Math.sign(best.k) : open(k0) < look ? bend : 0;
      return [best.k, best.free];
    }

    /** Metres of open ground in a straight line, a to the left of straight on. */
    function aside(a) {
      const [c, s] = [Math.cos(horse.at.heading + a), -Math.sin(horse.at.heading + a)];
      let d = 0.8;
      for (let met = false; d < 9 && !met; d += 0.6) {
        const see = (o) => Math.hypot(o.x - horse.at.x - c * d, o.z - horse.at.z - s * d) < o.r + 0.6 && (met = true);
        land.eachTree(horse.at.x + c * d, horse.at.z + s * d, 1, see);
        land.eachSolid(horse.at.x + c * d, horse.at.z + s * d, 1, see);
      }
      return d;
    }
    let pivot = 0;

    me.before = (dt) => {
      me.news = [];
      over.before(dt);
      if (horse.speed > 0.8) pivot = 0;
      if (busy()) return;
      const { x, z, heading } = horse.at;
      const v = horse.speed;
      const [fx, fz] = [Math.cos(heading), -Math.sin(heading)];
      // up a hill it goes a little slower, and down one a little steadier; undergrowth is slower than a track
      const climb = (ground(x + fx * 2.5, z + fz * 2.5) - ground(x - fx * 2.5, z - fz * 2.5)) / 5;
      const off = smooth(0.4, 2.5, lane(x, z));
      const deep = land.GROWTH[land.kindAt(x, z)].deep * off;
      if (rider.gait > 1) horse.ask.speed *= clamp(1 - Math.max(0, climb) * 0.7 - Math.max(0, -climb - 0.08) * 0.5, 0.72, 1) * (1 - 0.16 * deep);
      if (ground(x, z) < -0.05) horse.ask.speed = Math.min(horse.ask.speed, 3.1);

      const most = 1 / rider.tightest(v);
      let k = v > 0.8 ? horse.ask.turn / v : rider.steer * most;
      // nobody steers: it keeps to the track by itself, over the crossroads too
      const on = me.on;
      const free = !rider.steer || Math.abs(rider.steer) < 0.06;
      if (me.follow && free && on && v > 0.5 && Math.abs(on.off) < on.e.half + 1.1 && Math.abs(on.turned) < 0.75) {
        const p = land.onwards(on, 2.6 + v * 0.62);
        const [dx, dz] = [p.x - x, p.z - z];
        const to = near(Math.atan2(-dz, dx) - heading);
        k = (2 * Math.sin(to)) / Math.max(1.5, Math.hypot(dx, dz));
        // it can see the bend coming, and takes it at a pace it can hold
        const later = land.onwards(on, 6 + v * 1.7);
        const bent = Math.abs(near(Math.atan2(-(later.z - p.z), later.x - p.x) - Math.atan2(-dz, dx)));
        const sharp = Math.max(Math.abs(k), bent / (5 + v * 1.1));
        if (sharp > most * 0.8) horse.ask.speed = Math.min(horse.ask.speed, Math.max(2.4, v * Math.sqrt((most * 0.8) / sharp)));
        k = clamp(k, -most, most);
      }
      // the edge of the map: it turns itself round, whichever way is shorter
      const out = Math.max(Math.abs(x) - land.X + 24, Math.abs(z) - land.Z + 24);
      const away = Math.abs(x) - land.X > Math.abs(z) - land.Z ? fx * Math.sign(x) : fz * Math.sign(z);
      if (out > 0 && away > -0.25) {
        const inside = near(Math.atan2(z, -x) - heading);
        k = lerp(k, clamp(inside * 0.6, -1, 1) * most, clamp(out / 6));
        horse.ask.speed = Math.min(horse.ask.speed, out > 12 ? 2 : 4.5);
        if (edge <= 0) me.news.push({ kind: 'edge' });
        edge = 9;
      }
      edge -= dt;
      // and round whatever is in the way
      if (horse.ask.speed > 0.1 || v > 0.3) {
        const [turn, open] = wayRound(k, v, most);
        k = turn;
        const look = 2.4 + v * 1.15;
        if (open < look) horse.ask.speed = Math.min(horse.ask.speed, Math.max(open > 0.25 ? 1.2 : 0, Math.sqrt(2 * 2.3 * Math.max(0, open - 0.5))));
        // among close trees nobody gallops
        if (off > 0.5) {
          let n = 0;
          land.eachTree(x + fx * 6, z + fz * 6, 8, (t) => Math.hypot(t.x - x - fx * 6, t.z - z - fz * 6) < 8 && n++);
          if (n > 2) horse.ask.speed = Math.min(horse.ask.speed, lerp(8, 4.7, clamp((n - 2) / 5)));
        }
      }
      if (v > 0.8) horse.ask.turn = v * k;
      else if (rider.gait && (horse.ask.speed < 0.3 || (pivot && aside(0) < 4.5))) {
        // nose to a wall: round it comes on the spot, towards whichever side is open
        if (!pivot) pivot = Math.sign(rider.steer) || Math.sign(aside(Math.PI / 2) - aside(-Math.PI / 2)) || 1;
        horse.ask.speed = 0;
        horse.ask.turn = 0.9 * pivot;
      } else if (horse.ask.speed > 0.1) horse.ask.turn = clamp((k / most) * 0.9, -0.9, 0.9);
    };

    me.after = (dt) => {
      over.after(dt);
      const v = horse.speed;
      me.time += dt;
      me.far += v * dt;
      if (horse.gait === 'canter' || horse.gait === 'gallop') me.fast += v * dt;
      // never through a trunk
      const push = (o, more) => {
        const [dx, dz] = [horse.at.x - o.x, horse.at.z - o.z];
        const d = Math.hypot(dx, dz);
        if (d >= o.r + more || d < 1e-6) return;
        horse.at.x += (dx / d) * (o.r + more - d);
        horse.at.z += (dz / d) * (o.r + more - d);
      };
      if (horse.doing !== 'jump') {
        land.eachTree(horse.at.x, horse.at.z, 1.6, (o) => push(o, 0.42));
        land.eachSolid(horse.at.x, horse.at.z, 1.6, (o) => push(o, 0.5));
      }
      horse.at.x = clamp(horse.at.x, -land.X + 3, land.X - 3);
      horse.at.z = clamp(horse.at.z, -land.Z + 3, land.Z - 3);
      for (const n of over.news) {
        if (n.kind === 'done') continue;
        if (n.kind !== 'refuse') me.jumped.add(n.fence);
        me.news.push({ ...n, log: true });
      }
      if ((since += dt) < 0.12) return;
      since = 0;
      const { x, z, heading } = horse.at;
      me.on = land.track(x, z, heading);
      if (me.on && Math.abs(me.on.off) < me.on.e.half + 1.5) {
        const id = `${me.on.e.n}:${Math.floor(me.on.s / PIECE)}`;
        if (!me.ridden.has(id)) {
          me.ridden.add(id);
          me.fresh.ridden++;
        }
      }
      me.place = null;
      for (const p of land.places) {
        const d = Math.hypot(p.x - x, p.z - z);
        if (d > Math.max(24, p.clear + 4)) continue;
        me.place = p;
        if (p.home) {
          me.home = true; // the tracks end at its gate, 35 m from the middle
          if (left) {
            left = false;
            me.news.push({ kind: 'home' });
          }
        } else if (!me.places.has(p.id)) {
          me.places.add(p.id);
          me.fresh.places.push(p.id);
          me.news.push({ kind: 'place', place: p });
        }
      }
      if (Math.hypot(land.start.x - x, land.start.z - z) > 90) left = true;
      if (!me.place || !me.place.home) me.home = false;
      me.near = interest();
      glint = null;
      for (const s of land.shoes) {
        if (me.shoes.has(s.id)) continue;
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < 3.4) {
          me.shoes.add(s.id);
          me.fresh.shoes.push(s.id);
          me.news.push({ kind: 'shoe', shoe: s });
        } else if (d < GLINT && (!glint || d < glint.d)) glint = { x: s.x, z: s.z, d };
      }
      for (const q of day.sights) {
        if (q.gone || q.seen || !H.SIGHTS[q.what].shy) continue;
        const d = Math.hypot(q.x - x, q.z - z);
        if (d < 28 && v > 5) {
          q.gone = true;
          if (d < 25) me.news.push({ kind: 'flown', what: q.what, sight: q });
        }
      }
    };
    /** How well a thing can be seen from the saddle now: 0 is not at all. */
    me.view = (q) => {
      if (q.gone || q.seen) return 0;
      const { x, z, heading } = horse.at;
      const d = Math.hypot(q.x - x, q.z - z);
      const reach = H.SIGHTS[q.what].far ? 95 : 30;
      if (d > reach) return 0;
      const a = Math.abs(near(Math.atan2(-(q.z - z), q.x - x) - heading));
      return a > 1.15 ? 0 : 1 - d / (reach * 1.4) + 0.2 * (1 - a);
    };
    const looked = new Set();
    /** What she would look at now: a sight, a lost shoe or a place, whichever is nearest. There is always a place. */
    const interest = () => {
      const { at } = horse;
      const things = H.sightsNear(day.sights, at, me.view);
      for (const s of land.shoes) if (!me.shoes.has(s.id) && Math.hypot(s.x - at.x, s.z - at.z) < GLINT) things.push({ id: `shoe${s.id}`, kind: 'shoe', x: s.x, z: s.z, reach: GLINT });
      for (const p of land.places) things.push({ id: p.id, kind: 'place', x: p.x, z: p.z, reach: OUTLOOK, place: p });
      return H.nearest(at, things, looked);
    };
    me.look = () => {
      const q = H.lookAt(interest(), looked);
      me.near = interest();
      return q;
    };
    /** 0 to 1, for the yard: going somewhere, and finding things there. */
    me.quality = () => clamp(0.2 + 0.4 * clamp(me.far / 1400) + 0.09 * me.fresh.places.length + 0.06 * me.fresh.shoes.length + 0.05 * me.seen.length + 0.035 * me.jumped.size + 0.1 * clamp(me.fresh.ridden / 50));
    return me;
  }

  Object.assign(H, { chase, roaming, CHASE: { PLACES, ABOUT, PIECE, SHOES: 24, HALF, KINDS } });
  if (typeof module !== 'undefined' && module.exports) module.exports = H;
})();
