// Hobnail: what is where on the map, and why. No page code: the game reads it, and so does the script that makes the land
// (dev/art/hobnail-land.cjs), which levels the ground under towns, roads and the ways the giants tread. After a change to `trods`,
// `towns` (where, how wide), `roads`, `mine` or `hole`, make the land again.
//
// The map is 16 by 16 km, x to the east and z to the south, in metres; the sea stands at 0. Seven grounds round a deep sound:
//   The Pale (snow, north-west)          Coldharbour, and Basker, who eats the hills behind it
//   Stillwater (ice, north)              Thaw; Lamplighters walk on the ice
//   Cinder (a volcano, north-east)       Clinker, where they cast iron, and the Sleeper, who is not finished
//   The Shelves (red rock, east)         Ledge, at the foot of the walls; Millstone goes round in its rut and grinds ore
//   Lowmoor (heath, south)               Bellows, the city, on a bay below the Shelves; wind engines
//   Tallwood (trees of 175 m, west)      Topple, where they fell, and Rootfast, where they saw; the ropeway goes between the boughs
//   The Pit (magenta, in the middle)     Rimside, where you live; the Cut, an open mine that Graveyard Shift digs
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), TAU = Math.PI * 2;
  const oval = (x, z, rx, rz = rx, way = 1, wob = 0) => Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU * way, r = 1 + wob * Math.sin(i * 2.4); return [x + Math.sin(a) * rx * r, z + Math.cos(a) * rz * r]; });

  H.PLACES = {
    SIZE: 16000, KINDS: ['snow', 'ice', 'canyon', 'forest', 'heath', 'cinder', 'pit'],
    NAMES: ['The Pale', 'Stillwater', 'The Shelves', 'Tallwood', 'Lowmoor', 'Cinder', 'The Pit'],
    /** Where the names stand on the map. */
    LABELS: [[-3900, -3900], [2300, -4900], [3700, 1700], [-4300, 3500], [200, 3500], [5300, -2700], [-150, 250]],
    /** The hole in the middle: r, and how deep below the sea its floor is. A road winds down its wall. */
    hole: { x: 100, z: -500, r: 480, deep: 235 },
    /** An open mine: a floor of r at height y, and walls in benches out to `out`. */
    mine: { x: -800, z: -1950, r: 325, out: 520, y: 20, heap: 105 },

    /** Ways that something big has trodden or cut. knots: a closed loop. wide: metres to either side that are made even, soft: over
     *  how many more the old ground comes back, keep: how much of the bumps stays, low and high: how deep and how high the way may
     *  lie, cut: it is sunk into the rock and has walls. */
    trods: {
      cloudwader: { knots: oval(2150, -2600, 1180, 860, 1), wide: 265, soft: 170, keep: 0.12, low: -62, high: -34 },
      halfmoon1: { knots: oval(330, -3620, 330, 260, 1), wide: 48, soft: 90, keep: 0.1, low: -19, high: -15 },
      halfmoon2: { knots: oval(3050, -1350, 340, 290, -1), wide: 48, soft: 110, keep: 0.1, low: -19, high: -15 },
      lamplighter1: { knots: oval(1330, -4830, 520, 330, 1), wide: 90, soft: 60, keep: 0.4, low: 1, high: 3 },
      lamplighter2: { knots: oval(2750, -4620, 480, 340, -1), wide: 90, soft: 60, keep: 0.4, low: 1, high: 3 },
      lamplighter3: { knots: oval(2950, -5850, 440, 360, 1), wide: 90, soft: 60, keep: 0.4, low: 1, high: 3 },
      lamplighter4: { knots: oval(3700, 4750, 430, 400, 1), wide: 95, soft: 120, keep: 0.1, low: -46, high: -28 },
      basker: { knots: oval(-4000, -1700, 1000, 430, -1), wide: 125, soft: 260, keep: 0.25, low: 20, high: 90 },
      millstone: { knots: [[2020, 1720], [2150, 1050], [2820, 760], [3420, 1120], [4040, 760], [4760, 900], [5080, 1560], [4740, 2120], [4720, 2700], [4180, 2960], [3560, 2560], [2920, 2860], [2250, 2430]], wide: 84, soft: 205, keep: 0.05, low: 15, high: 26, cut: true },
    },
    /** Towns: r is how far the even ground goes, y how high it lies, port: where boats come down on the water, r there how wide it is. */
    towns: [
      { id: 'rimside', about: 'The quay, and the ore from the mine', name: 'Rimside', x: 330, z: -1560, r: 150, y: 9, soft: 170, port: { x: 690, z: -1610, r: 150 } },
      { id: 'coldharbour', about: 'The last warm rooms before the snow', name: 'Coldharbour', x: -2420, z: -1130, r: 150, y: 9, soft: 170, port: { x: -2280, z: -720, r: 150 } },
      { id: 'thaw', about: 'A village on the ice', name: 'Thaw', x: 1120, z: -4010, r: 140, y: 5, soft: 120, port: { x: 800, z: -3830, r: 130 } },
      { id: 'clinker', about: 'Iron, smoke and the Sleeper', name: 'Clinker', x: 4710, z: -1300, r: 170, y: 11, soft: 180, port: { x: 4300, z: -1330, r: 160 } },
      { id: 'ledge', about: 'Ore from the Shelves, ground by Millstone', name: 'Ledge', x: 1840, z: 2680, r: 150, y: 20, soft: 130, cut: true },
      { id: 'bellows', about: 'The city, under its wind engines', name: 'Bellows', x: 1950, z: 4760, r: 390, y: 10, soft: 260, port: { x: 2420, z: 4260, r: 220 } },
      { id: 'rootfast', about: 'Timber from Tallwood', name: 'Rootfast', x: -2160, z: 1700, r: 140, y: 10, soft: 150, port: { x: -1770, z: 1690, r: 130 } },
      { id: 'topple', about: 'The felling camp, in and round a fallen tree', name: 'Topple', x: -2780, z: 2410, r: 150, y: 166, soft: 90, wood: 45 }, // wood: the trees come closer than to other towns
    ],
    /** Roads, through these points. half: metres to either side that are even, steep: how much it may rise (0.1 if not given), ends: how
     *  high it begins and ends, logs: for something on legs that carries timber, so nobody walks there. The first runs from the floor of
     *  the mine to the quay. */
    roads: [
      { id: 'haul', half: 26, way: [[-640, -1880], [-430, -1800], [-160, -1690], [110, -1600], [330, -1580], [470, -1600], [582, -1598]] },
      { id: 'west', half: 18, way: [[330, -1580], [60, -1430], [-330, -1230], [-720, -760], [-900, -180], [-1110, 330], [-1420, 760], [-1900, 1080], [-2270, 1400], [-2170, 1690], [-2060, 1700], [-1905, 1692]] },
      { id: 'moor', half: 18, way: [[-1110, 330], [-1330, 820], [-1300, 1500], [-1340, 2250], [-920, 2880], [-120, 3300], [700, 3830], [1330, 4430], [1720, 4680], [1950, 4760]] },
      { id: 'gorge', half: 20, cut: true, way: [[1950, 4760], [1660, 4420], [1460, 4000], [1340, 3500], [1420, 3080], [1840, 2690], [2060, 2560], [2290, 2370]] },
      { id: 'quay', half: 18, way: [[1950, 4760], [2060, 4642], [2170, 4524], [2298, 4387]] },
      { id: 'pass', half: 20, cut: true, way: [[4160, 790], [4180, 300], [4340, -180], [4600, -660], [4720, -1050], [4700, -1240], [4600, -1310], [4475, -1326]] },
      { id: 'cold', half: 18, way: [[-430, -1800], [-560, -1430], [-1020, -1330], [-1430, -1700], [-1640, -2180], [-2080, -2230], [-2390, -1840], [-2430, -1420], [-2420, -1130], [-2334, -893]] },
      { id: 'skid', half: 38, steep: 0.2, ends: [166, 10], logs: true, way: [[-2855, 2425], [-2855, 2335], [-2815, 2272], [-2740, 2250], [-2690, 2250], [-2600, 2228], [-2480, 2172], [-2402, 2072], [-2440, 1962], [-2520, 1880], [-2486, 1790], [-2385, 1765], [-2300, 1830]] },
      { id: 'drag', half: 40, steep: 0.14, ends: [131, 126], logs: true, way: [[-4300, 2322], [-4307, 2400], [-4275, 2437], [-4225, 2446], [-4130, 2446]] },
    ],
    /** Where the camper stands, and where he stands on the title page. */
    home: { truck: [392, -1452], yaw: 2.5, stand: [401, -1461] },
    /** Sea bed that has to be deep enough, or shallow enough, for something that is not a town: [x, z, r, soft, lowest, highest]. */
    beds: [[3760, -1960, 190, 160, -34, -30], [-1050, -3650, 150, 100, -20, -9], [-2283, 1846, 52, 50, 10, 10], [-4100, 2442, 50, 70, 126, 126]],
    /** The wood that is worked in Tallwood. stages: where the ropeway takes logs up and puts them down, near this place, and whether the
     *  chain goes down to its other side. boughs: the middle of each grafted bough, which way it runs, and where its Dawdle puts logs
     *  down, in metres along it. */
    wood: { stages: [{ id: 'east', near: [-2957, 2362], flip: true }, { id: 'west', near: [-4405, 2415] }], boughs: [{ x: -4235, z: 2440, yaw: 0, drop: 30 }, { x: -4125, z: 2440, yaw: 0, drop: 30 }, { x: -2700, z: 2243, yaw: Math.PI, drop: 30 }] },
  };
  H.PLACES.town = (id) => H.PLACES.towns.find((t) => t.id === id);
  H.PLACES.oval = oval;
})();
