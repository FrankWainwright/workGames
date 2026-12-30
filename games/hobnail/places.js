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

    /** Places to find (finds.js). Nobody sends the player there: `clue` is what the logbook says before. is: what stands there; yaw in
     *  degrees; bare: nothing grows and no rock lies within it, [metres along x, metres along z] of the place itself; stand: where
     *  the map puts him, in its own metres; near: how close counts as found; y: how high it stands, if not on the ground. */
    finds: [
      { id: 'upline', name: 'The Upline', is: ['upfoot', 'climber', 'upstop'], x: 650, z: 1750, y: 0, yaw: 180, stand: 'pontoon', near: 150, bare: 130, clue: 'A line in the sky, over the bay north of Bellows', hint: 'Follow the shore north of Bellows and look for the line in the sky. Nobody knows who put it there.', text: 'A cable that goes up and does not stop. It was here before anybody. The truck can swim up to its pontoon, a lift goes to the deck, and the car still runs by the clock.', top: 'The end of the line for the car, 1,500 m up. The cable goes on. Up here one sees that the planet is round.' },
      { id: 'elder', name: 'Number One', is: ['elder'], x: -3800, z: -3600, yaw: -24, stand: [-30, 190], near: 190, bare: 190, clue: 'Something in the snow west of Coldharbour that is not a hill', hint: 'There is a hill west of Coldharbour that is not a hill. It has hands.', text: 'The Sleeper is not the first. This one got up by itself, walked north and sat down. Nobody has found out why. Somebody has put a hut in its hand.' },
      { id: 'hulk', name: 'Long Patience', is: ['hulk'], x: 1550, z: 6050, yaw: 90, y: 4.6, stand: [125, 40], near: 230, bare: [265, 80], clue: 'Ribs on the south coast', hint: 'Ribs on the south coast, longer than the town. We cut our front door out of it.', text: 'The ship that brought the first of them, four hundred years late. The towns were cut out of it. The breakers say there is work for another eighty years.' },
      { id: 'ear', name: 'The Ear', is: ['ear'], x: 4600, z: 150, yaw: 20, stand: [40, 178], near: 150, bare: 135, clue: 'A bowl on the high rock of the Shelves', hint: 'Up on the high rock they listen to the sky. It never says anything.', text: 'It listens to one spot in the sky. Once a night the crew writes down what it heard. In ninety years that has always been: nothing.' },
      { id: 'bit', name: 'Wrong Turn', is: ['bit'], x: 5000, z: -3860, yaw: 180, stand: [-24, 135], near: 150, bare: 130, clue: 'The north side of the volcano, where there should be no hole', hint: 'Some diggers came out of the wrong side of the volcano. They call it a stop.', text: 'They set out from the Cut to dig a road under the sea, and came out here. The crew calls it a stop. Every so often the head turns a little, to show that it could.' },
    ],
    /** The way of the Long Mile (mile.js): knots, how high her street is at 28 places along it, and where she lets her lift down. */
    mile: {
      knots: [[20, -1560], [780, -1250], [1110, -500], [900, 300], [440, 1050], [250, 1800], [420, 2600], [800, 3400], [1010, 4200], [730, 5040], [-110, 5400], [-950, 5040], [-1300, 4200], [-1300, 3000], [-1300, 1600], [-1220, 300], [-1150, -500], [-780, -1250]],
      high: [390, 357, 345, 375, 401, 401, 401, 401, 411, 411, 411, 411, 411, 411, 411, 411, 442, 457, 457, 480, 497, 497, 497, 497, 497, 489, 456, 423],
      stops: [{ id: 'moor', name: 'Mile End', x: 1104, z: -323 }, { id: 'heath', name: 'Mile Down', x: 784, z: 4972 }],
    },
    /** Hot water under the ice and steam out of the lava: every so many seconds one of these blows. */
    geysers: [{ x: 1060, z: -4390, high: 95, every: 170, o: 20 }, { x: 1510, z: -4300, high: 140, every: 240, o: 150 }, { x: 2770, z: -3760, high: 170, every: 210, o: 60 }, { x: 4030, z: -2410, high: 120, every: 190, o: 100 }, { x: 5290, z: -1690, high: 110, every: 230, o: 10 }],
    /** Where the volcano smokes: at the top, which is mostly in the clouds, and out of its side. */
    vent: { x: 5420, z: -2800, y: 690, side: { x: 4830, z: -2620, y: 330 } },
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
      { id: 'drag', half: 40, steep: 0.14, ends: [136, 126], logs: true, way: [[-4300, 2322], [-4307, 2400], [-4275, 2437], [-4225, 2446], [-4085, 2446]] },
    ],
    /** The Ring, the railway on magnets: a closed line through these points, [x, z, how high its beams lie]. A halt is a straight piece;
     *  `turn` is which way it runs there (0 south, 90 east, 180 north), y the level yard under it. Where the ground is higher than the line
     *  a gorge is cut (dev/art/hobnail-land.cjs). gaps: [x, z, r] where no post may stand. rail.js lays it. */
    rail: {
      way: [
        { halt: 'rimside', at: [60, -1510], turn: 146, y: 11 }, [255, -1850, 42], [270, -2150, 42], [180, -2500, 36], [10, -2900, 34], [-120, -3300, 34], [-130, -3680, 34], [40, -4010, 34], [400, -4210, 34],
        { halt: 'thaw', at: [1120, -4240], turn: 90, y: 8 }, [1560, -4210, 34], [1930, -4040, 34], [2190, -3700, 34], [2400, -3280, 34], [2700, -2870, 34], [3080, -2620, 34], [3500, -2520, 36], [3930, -2370, 46], [4220, -2080, 58], [4470, -1850, 62], [4740, -1770, 56], [4910, -1630, 49],
        { halt: 'clinker', at: [4960, -1300], turn: 0, y: 20 }, [4930, -970, 48], [4760, -790, 55], [4450, -740, 60], [4050, -760, 55], [3600, -780, 48], [3050, -770, 44], [2500, -620, 40], [2050, -420, 48], [1650, -200, 70], [1300, 60, 92], [1060, 420, 106], [970, 850, 104], [960, 1300, 86], [980, 1800, 62], [1030, 2250, 46], [1120, 2650, 48],
        { halt: 'ledge', at: [1230, 3110], turn: 12, y: 22 }, [1270, 3650, 58], [1320, 4080, 66], [1400, 4440, 45],
        { halt: 'bellows', at: [1440, 4850], turn: 0, y: 14 }, [1410, 5200, 42], [1230, 5440, 52], [880, 5500, 64], [440, 5320, 72], [0, 4950, 68], [-500, 4430, 60], [-950, 3900, 64], [-1330, 3330, 74], [-1520, 2750, 66], [-1540, 2200, 48],
        { halt: 'rootfast', at: [-1490, 1650], turn: 180, y: 14 }, [-1560, 1100, 48], [-1760, 600, 50], [-1930, 100, 38], [-1930, -400, 32],
        { halt: 'coldharbour', at: [-1880, -1080], turn: 176, y: 6 }, [-1860, -1410, 34], [-1700, -1620, 42], [-1400, -1640, 54], [-1050, -1460, 66], [-700, -1300, 68], [-380, -1240, 58], [-160, -1300, 46],
      ],
      gaps: [],
    },
    /** Where the camper stands, and where he stands on the title page. */
    home: { truck: [392, -1452], yaw: 2.5, stand: [401, -1461] },
    /** Sea bed that has to be deep enough, or shallow enough, for something that is not a town: [x, z, r, soft, lowest, highest]. */
    beds: [[3270, -2560, 300, 330, -32, -29], [3760, -1960, 190, 160, -34, -30], [-1050, -3650, 150, 100, -20, -9], [-2283, 1846, 52, 50, 10, 10], [-4100, 2442, 50, 70, 126, 126], [-4340, 2396, 24, 50, 133, 133]],
    /** The wood that is worked in Tallwood. stages: where the ropeway takes logs up and puts them down, near this place, and whether the
     *  chain goes down to its other side. heaps: where logs lie; turn: which way they point, in degrees (0 is north to south). boughs: the middle of each grafted bough, which way it runs, and where its Dawdle puts logs
     *  down, in metres along it. */
    /** Heaps of goods in the towns, from the middle of each: turn in degrees, cap: how many fit, first: how many lie there on the first day.
     *  The first one of a town has the lifters beside it. chain.js says who brings and who takes. */
    stores: [
      { id: 'rootfast boards', town: 'rootfast', good: 'boards', x: 149, z: -57, turn: 90, cap: 18, first: 7 },
      { id: 'coldharbour boards', town: 'coldharbour', good: 'boards', x: 33, z: 166, turn: 180, cap: 18, first: 7 },
      { id: 'rimside ore', town: 'rimside', good: 'ore', x: 134, z: -66, turn: 180, cap: 8, first: 3 },
      { id: 'rimside pigs', town: 'rimside', good: 'pigs', x: 167, z: -21, turn: 90, cap: 24, first: 10 },
      { id: 'cut boards', town: 'cut', good: 'boards', x: -44, z: -114, turn: 180, cap: 12, first: 5 },
      { id: 'cut pigs', town: 'cut', good: 'pigs', x: -65, z: -114, turn: 90, cap: 16, first: 6 },
      { id: 'cut ore', town: 'cut', good: 'ore', x: -62, z: -93, turn: 135, cap: 8, first: 3 },
      { id: 'clinker ore', town: 'clinker', good: 'ore', x: -155, z: 10, turn: 0, cap: 8, first: 3 },
      { id: 'clinker pigs', town: 'clinker', good: 'pigs', x: -188, z: 1, turn: 90, cap: 24, first: 10 },
      { id: 'clinker boards', town: 'clinker', good: 'boards', x: -155, z: 28, turn: 90, cap: 18, first: 7 },
      { id: 'bellows boards', town: 'bellows', good: 'boards', x: 246, z: -291, turn: 135, cap: 18, first: 7 },
      { id: 'bellows pigs', town: 'bellows', good: 'pigs', x: 264, z: -312, turn: 135, cap: 24, first: 10 },
    ],
    /** Where a part for the Sleeper is built, from the middle of each town: a slip, with room for boards and iron in front of it and for a
     *  truck beside that (its left side). turn in degrees; eats: what the town lacks for it. haul.js has the parts. In the order in which
     *  they are offered: near ones first. */
    slips: [
      { town: 'rimside', part: 'bearing', x: 84, z: 40, turn: 30, eats: { boards: 1, pigs: 3 } },
      { town: 'coldharbour', part: 'drum', x: 26, z: 144, turn: 30, eats: { pigs: 6 } },
      { town: 'thaw', part: 'lens', x: -34, z: 70, turn: 180, eats: { boards: 1, pigs: 3 } },
      { town: 'rootfast', part: 'ram', x: 124, z: -20, turn: 270, eats: { pigs: 6 } },
      { town: 'ledge', part: 'rib', x: 20, z: -30, turn: 300, eats: { boards: 2 } },
      { town: 'bellows', part: 'pump', x: 224, z: -270, turn: 330, eats: { boards: 1, pigs: 3 } },
      { town: 'clinker', part: 'gyro', x: -118, z: -34, turn: 240, eats: { boards: 1, pigs: 5 } },
    ],
    /** Where the parts are handed over: on the landing at the Sleeper's left boot, in his own metres; yaw: how they lie there. */
    landing: { at: [79, 3.22, 201.5], yaw: Math.PI / 2 },
    wood: { stages: [{ id: 'east', near: [-2957, 2362], flip: true }, { id: 'west', near: [-4405, 2415] }], boughs: [{ x: -4235, z: 2440, yaw: 0, drop: 30, heap: 'west 1' }, { x: -4125, z: 2440, yaw: 0, drop: 30, heap: 'west 2' }, { x: -2700, z: 2243, yaw: Math.PI, drop: 30, heap: 'east 1' }],
      heaps: [{ id: 'west 1', bough: 0, turn: 90, cap: 15, first: 5 }, { id: 'west 2', bough: 1, turn: 90, cap: 15, first: 4 }, { id: 'east 1', bough: 2, turn: 90, cap: 15, first: 5 }, { id: 'west', at: [-4327, 2396], turn: -3, cap: 21, first: 9 }, { id: 'topple', town: 'topple', at: [-2894.5, 2366], turn: 0, cap: 21, first: 12 }, { id: 'yard', town: 'rootfast', at: [-2276, 1802], turn: 52, cap: 21, first: 9 }] },
  };
  H.PLACES.town = (id) => H.PLACES.towns.find((t) => t.id === id);
  H.PLACES.oval = oval;
  // what is brought to a slip lies in front of it, in heaps of its own that chain.js looks after like all the others
  for (const s of H.PLACES.slips) { const a = (s.turn * Math.PI) / 180, c = Math.cos(a), k = Math.sin(a); for (const [good, z] of [['boards', -4.1], ['pigs', 4.1]]) if (s.eats[good]) H.PLACES.stores.push({ id: `${s.town} slip ${good}`, slip: true, town: s.town, good, x: s.x + 3.3 * c + z * k, z: s.z - 3.3 * k + z * c, turn: s.turn, cap: s.eats[good], first: 0, across: 1, along: good === 'pigs' ? 3 : 1 }); }
})();
