// Fast Lane: what you can drive, what lies on the road to pick up, and what the driver can do besides
// driving. Only numbers and words: game.js has the rules that use them, and the looks have the pictures.
//
// Rides. `pw` and `pl` are half the width and half the length in metres. The rest are factors on the
// numbers the game was tuned with, so the first ride drives exactly as the only car always did.
//   top    speed all through the run          pull   how quickly speed comes back after braking or a knock
//   grip   how hard it turns at full lock     quick  how fast the steering answers
//   hurt   speed lost to scrapes              near   how close (m) still counts as a near miss
//   armour plates fitted at the start         fragile  any touch throws the rider off
// Each has a price: whatever is easier in one is harder in another. Bests are kept per ride.
(function (WG) {
  'use strict';

  const RIDES = {
    street: {
      name: 'Ember',
      kind: 'Hot hatch',
      blurb: 'The all-rounder. No bad habits.',
      bars: { Speed: 3, Steering: 3, Toughness: 3, Slimness: 3 },
      pw: 0.92, pl: 2.15, top: 1, pull: 1, grip: 1, quick: 1, hurt: 1, near: 1.2, rear: 1, armour: 0,
    },
    muscle: {
      name: 'Bruiser',
      kind: 'Muscle car',
      blurb: 'Fast, wide and heavy. Starts with armour and shrugs off scrapes.',
      bars: { Speed: 4, Steering: 2, Toughness: 5, Slimness: 1 },
      pw: 1.0, pl: 2.4, top: 1.05, pull: 1.25, grip: 0.92, quick: 0.88, hurt: 0.5, near: 1.2, rear: 1.2, armour: 1,
    },
    micro: {
      name: 'Pip',
      kind: 'City car',
      blurb: 'Tiny and darty. Slower, and every scrape costs double.',
      bars: { Speed: 2, Steering: 4, Toughness: 2, Slimness: 4 },
      pw: 0.74, pl: 1.6, top: 0.94, pull: 0.85, grip: 1.2, quick: 1.3, hurt: 2, near: 1.1, rear: 0.8, armour: 0,
    },
    bike: {
      name: 'Wasp',
      kind: 'Motorbike',
      blurb: 'Fits anywhere. One touch and you are off. Both hands stay on the bars.',
      bars: { Speed: 5, Steering: 5, Toughness: 0, Slimness: 5 },
      pw: 0.42, pl: 1.1, top: 1.08, pull: 1.7, grip: 1.1, quick: 1.25, hurt: 2, near: 0.8, rear: 0.3, armour: 0,
      fragile: true, twoHands: true,
    },
  };

  // Things to pick up. `weight` is how often each turns up; `spare` is what one is worth when you
  // are already carrying as many as you can.
  const PICKUPS = {
    nitro: { name: 'Nitro', weight: 5, most: 3, spare: 250 },
    armour: { name: 'Armour', weight: 2, most: 1, spare: 250 },
    double: { name: 'Double points', weight: 3, time: 12 },
  };
  const PICKUP_GAP = [450, 900]; // metres between one and the next
  const BOOST = { time: 3, kmh: 80, pull: 26 }; // how long a nitro lasts, what it adds, how hard it pushes (m/s²)

  const HABITS = {
    // One hand holds the cigarette, so the wheel turns slower; but the near-miss chain runs out at half speed.
    smoke: { time: 10, chain: 0.5, steer: 0.7, forget: 40, cough: 2.5 },
    // Every can is worth another half of all points, and makes the car wander by itself. One wears off in `fade` seconds.
    drink: { sip: 1.6, most: 3, points: 0.5, fade: 20, weave: 0.085, steer: 0.13 },
  };

  WG.fastLaneRides = { RIDES, PICKUPS, PICKUP_GAP, BOOST, HABITS };
})(window.WorkGames);
