// Rally: the handling presets, from an arcade game to a real rally car. No page code, so it also runs in Node.
//
//   Rally.wear('classic', car, driver);   // everything at once: the ground, the car, the brakes, the hands, the help
//   Rally.numbersOf('classic');           // the same numbers, for somebody else to put in place (the workshop does)
//
// FEELS has the names. DIALS has the numbers: one line for each, with a column for each preset, so that a line reads as a
// journey from one end to the other. The last column is the car as it was built (SPEC, SURFACES, HANDS), checked against
// ranges for a real one; t-rally-feel.cjs fails when the two disagree. Tune by the line: a step that goes the other way
// from its neighbours has to have a reason.
//
// Why gravity: a tyre holds as much as it is pressed down, so 1.5 times the gravity is 1.5 times the grip, brakes and
// all, and the balance of the car stays what it was. Jumps are over sooner too. That does most of the work, and only what
// is left has to be made up.
(() => {
  const Rally = (globalThis.Rally = globalThis.Rally || {});
  const { SURFACES, SPEC, HANDS, BRAKES, GRIPS, shape } = Rally;

  const FEELS = {
    arcade: { name: 'Arcade', about: 'Glued down and very fast. Slides hold themselves, and nothing really stops you' },
    lively: { name: 'Lively', about: 'Fast and forgiving, but the surface starts to matter and you have to brake' },
    classic: { name: 'Classic', about: 'Long slides you steer yourself, strong brakes, weight you can feel' },
    strict: { name: 'Strict', about: 'A real car with a little more grip and brakes than it should have' },
    real: { name: 'Real', about: 'What a rally car does. Brake early, and be gentle' },
  };
  const ORDER = Object.keys(FEELS);

  // [what, arcade, lively, classic, strict, real]
  const DIALS = {
    // ---- the car: numbers of SPEC
    car: [
      ['gravity', 15, 12.6, 10.9, 9.81, 9.81],
      ['power', 2.3, 1.7, 1.35, 1.1, 1],
      ['turbo', 0.3, 0.5, 0.75, 1, 1],
      ['drag', 0.5, 0.6, 0.7, 0.78, 0.78],
      ['yaw', 1500, 1650, 1800, 2050, 2050], // how unwilling it is to start or stop turning
      ['spring.0', 56000, 45000, 37000, 33000, 33000],
      ['spring.1', 50000, 40000, 32500, 29000, 29000],
      ['bump.0', 4300, 3500, 3000, 2700, 2700],
      ['bump.1', 3900, 3200, 2700, 2450, 2450],
      ['rebound.0', 6400, 5300, 4600, 4200, 4200],
      ['rebound.1', 5800, 4800, 4200, 3800, 3800],
      ['bar.0', 6000, 4500, 3000, 3000, 3000],
      ['bar.1', 26000, 22000, 19000, 18000, 18000],
      ['handbrake', 6500, 5200, 4300, 3600, 3600],
      ['tip', 1.55, 1.42, 1.35, 1.3, 1.3],
      ['stand', 0.45, 0.28, 0.12, 0, 0],
      ['tail', 0.8, 0.8, 0.75, 0.4, 0],
      ['keep', 16, 10, 5, 2, 0],
      ['level', 40, 20, 8, 0, 0],
    ],
    gearing: ['long', 0.7, 0.8, 0.9, 1, 1], // times every gear: less is more top speed
    // ---- the ground: what is done to every surface
    ground: [
      ['mu', 1.25, 1.16, 1.08, 1, 1], // times its grip
      ['even', 0.55, 0.35, 0.15, 0, 0], // how far the grip of all of them is pulled together: 1 would make ice hold like gravel
      ['free', 0.8, 0.6, 0.4, 0, 0], // share of what a slide costs that is given back
      ['angle', 1, 1, 1.08, 1, 1], // times the angle at which it holds best
      ['plough', 0.3, 0.5, 0.8, 1, 1],
      ['roll', 0.4, 0.6, 0.8, 1, 1],
      ['lag', 0.5, 0.7, 0.85, 1, 1],
      ['rough', 0.3, 0.5, 0.75, 1, 1],
    ],
    // ---- made up grip: see BRAKES and GRIPS in car.js
    brakes: [
      ['bite', 1.8, 1.6, 1.4, 1.2, 1],
      ['power', 3, 2.4, 1.8, 1.3, 1],
      ['front', 0.1, 0.08, 0.05, 0.03, 0],
      ['pedal', 2.5, 2, 1.6, 1.3, 1],
    ],
    grip: [
      ['front', 1.25, 1.24, 1.3, 1.24, 1],
      ['rear', 1.38, 1.36, 1.41, 1.32, 1],
    ],
    // ---- the wheel on the keys: numbers of HANDS
    hands: [
      ['turn', 1.6, 1.3, 1.1, 0.9, 0.9],
      ['fine', 0.95, 0.75, 0.6, 0.5, 0.5],
      ['home', 0.8, 0.6, 0.5, 0.4, 0.4],
      ['spring', 4, 3.2, 2.8, 2.5, 2.5],
    ],
    // ---- the settings that go with it. A player can change these afterwards
    // Real has full help too: the car is what is real there, and keys are not a wheel. With some, it spends a fifth of a lap
    // beside the road.
    steering: ['help', 'full', 'full', 'full', 'some', 'full'],
    feet: ['help', 'full', 'full', 'full', 'full', 'full'],
  };

  // The numbers before anybody touched them.
  const copy = (o) => JSON.parse(JSON.stringify(o));
  const BUILT = { surfaces: copy(SURFACES), spec: copy(SPEC), hands: copy(HANDS) };
  const MIDDLE = BUILT.surfaces.hardpack.mu;
  const bury = (o, key, v) => {
    const keys = key.split('.');
    const last = keys.pop();
    keys.reduce((q, k) => q[k], o)[last] = v;
  };

  /** Every number of a preset: { surfaces, spec, hands, brakes, grip, steering, feet }, a fresh copy each time. */
  function numbersOf(id) {
    const col = ORDER.indexOf(id) + 1;
    if (!col) throw new Error(`no such handling: ${id}`);
    const spec = copy(BUILT.spec);
    for (const row of DIALS.car) bury(spec, row[0], row[col]);
    spec.gears = spec.gears.map((g) => g * DIALS.gearing[col]);
    const w = Object.fromEntries(DIALS.ground.map((row) => [row[0], row[col]]));
    const surfaces = copy(BUILT.surfaces);
    for (const s of Object.values(surfaces)) {
      s.mu = (s.mu + (MIDDLE - s.mu) * w.even) * w.mu;
      s.slide += Math.max(0, 0.98 - s.slide) * w.free;
      for (const k of ['angle', 'plough', 'roll', 'lag', 'rough']) s[k] *= w[k];
      shape(s);
    }
    const hands = { ...copy(BUILT.hands), ...Object.fromEntries(DIALS.hands.map((row) => [row[0], row[col]])) };
    const own = Object.fromEntries(DIALS.brakes.map((row) => [row[0], row[col]]));
    return {
      surfaces, spec, hands,
      brakes: { ...BRAKES.real, ...own, name: FEELS[id].name },
      grip: { name: FEELS[id].name, hold: DIALS.grip.map((row) => row[col]) },
      steering: DIALS.steering[col],
      feet: DIALS.feet[col],
    };
  }

  /** Put a preset on a car, on the ground and in the driver's hands. */
  function wear(id, car, driver) {
    const all = numbersOf(id);
    for (const [name, s] of Object.entries(all.surfaces)) Object.assign(SURFACES[name], s);
    Object.assign(HANDS, all.hands);
    if (car) {
      Object.assign(car.spec, all.spec);
      Object.assign(car, { brakes: all.brakes, grip: all.grip });
      car.retune();
    }
    if (driver) Object.assign(driver, { steering: all.steering, feet: all.feet });
    return all;
  }

  Object.assign(Rally, { FEELS, DIALS, numbersOf, wear });
})();
