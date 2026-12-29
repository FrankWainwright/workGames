// The camp: where everything in the kit stands when it is all in one cave, and what the crew is doing.
// [id, x, z, turn in degrees, { y, size, open, … }]. Metres; the way in is towards the camera.
window.DwarfCamp = {
  things: [
    ['room', 0, 0, 0, { still: 'dark' }],
    // home at the back on the left, the lander on the right, and between them whoever was here first
    ['hut', -4.5, -3.3, 30, { open: 1 }], ['lander', 4.3, -3.5, -28, { open: 1 }], ['king', -0.75, -5.9, 4, { size: 1.12 }], ['mast', -7.1, -1.5, 40],
    // work, on the right
    ['derrick', 6.75, -1.0, -20], ['reactor', 1.75, -4.6, -12], ['crawler', 5.0, 1.05, -44], ['console', 2.75, -0.55, -28],
    // the hall, on the left
    ['furnace', -6.1, 0.95, 58, { size: 0.86 }], ['anvil', -4.6, 1.75, 24], ['table', -2.15, -0.1, 72], ['keg', -3.35, 1.75, 30], ['chest', -1.6, 2.7, 14, { open: 0.92 }],
    ['tankard', -1.75, 0.15, 200, { y: 0.755, still: true }], ['tankard', -2.75, -0.1, 20, { y: 0.755, still: true, open: 1 }], ['tankard', -2.3, -0.35, 120, { y: 0.755, still: true }],
    // tracks from the tunnel at the back to the front
    ['rail', 1.0, -2.3, 0], ['rail', 1.0, -0.3, 0], ['rail', 1.0, 1.7, 0], ['rail', 1.0, 3.7, 0], ['rail', 1.0, 5.7, 0], ['cart', 1.0, 0.55, 0, { y: 0.17 }],
    // supplies
    ['crate', -3.55, -6.0, 16], ['crate', 6.1, 3.3, -14], ['crate', 6.15, 3.28, 8, { y: 0.655 }], ['crate', 6.0, 4.4, -40], ['drum', 2.5, 1.25, 20], ['drum', -6.5, -1.0, 40], ['drum', -5.9, -1.3, 10],
    ['flood', -2.3, -2.5, 14], ['garden', -5.5, 3.4, 40, { size: 0.86 }], ['lantern', -0.75, 2.95, 20, { size: 1.15 }], ['flask', 2.35, 1.95, 0], ['charge', 3.0, 3.35, -14, { size: 1.15 }],
    ['alarm', 0.05, -2.9, 6], ['prop', 3.4, -7.2, -8, { size: 1.05 }],
    // the cave itself
    ['pillar', -8.3, 3.0, 30, { size: 1.05 }], ['pillar', 8.0, -3.6, 160, { size: 1.25 }], ['spikes', 8.4, 1.6, 40, { size: 1.1 }], ['spikes', -2.9, -6.6, 10, { size: 0.9 }], ['spikes', -7.6, 4.6, 90, { size: 0.9 }],
    ['drips', -2.2, -4.2, 20, { y: 6.0, size: 1.3 }], ['drips', 2.4, -1.4, 80, { y: 6.6, size: 1.3 }], ['drips', -5.6, 0.2, 140, { y: 5.5, size: 1.2 }], ['drips', 6.0, -0.6, 200, { y: 5.7, size: 1.1 }],
    ['crystals', -2.4, -4.7, 30, { size: 0.95 }], ['crystals', 7.3, -2.4, 200, { size: 0.95 }], ['crystals', -7.1, 2.9, 80, { size: 0.7 }], ['geode', -3.35, 4.5, 38, { size: 0.68 }], ['seam', 3.95, 4.15, -34, { size: 0.9 }],
    ['shrooms', 1.0, -6.2, 10, { size: 0.8 }], ['shrooms', -4.0, 5.3, 70, { size: 0.7 }], ['boulders', 5.3, 5.9, 30, { size: 0.8 }], ['boulders', -7.4, -3.2, 70], ['nuggets', -1.2, 4.75, 12, { size: 1.15 }], ['vent', 6.1, -6.0, 0, { size: 0.9 }],
  ],
  crew: [
    { at: [-0.05, 3.9], turn: 8, pose: 'stand', beat: 0 },
    { at: [2.75, 4.75], turn: 128, pose: 'work', beat: 0.4 },
    { at: [2.75, -1.45], turn: 10, pose: 'stand', beat: 2.1 },
  ],
  camera: { aim: [0.1, 1.0, -0.9], from: [0.5, 4.5, 11.6], fov: 38, yaw: [-20, 20], pitch: [-9, 12] },
  // on its own: how far it is turned (degrees), and how far open it stands to begin with
  show: {
    drill: { turn: -58 }, rivet: { turn: 62 }, finder: { turn: 40 }, charge: { turn: 20 }, tankard: { open: 0.85, near: 1.2 }, chest: { open: 1, near: 1.1 }, door: { open: 0, turn: 18 }, hut: { open: 1, turn: 22, near: 0.8 }, lander: { open: 1, turn: 26, near: 0.8 }, lift: { open: 0.3 },
    crawler: { turn: 42 }, rune: { turn: 8 }, nuggets: { turn: 10 }, king: { turn: 20 }, console: { turn: 16 }, geode: { turn: 18 }, mast: { turn: 14, near: 1.12 }, ladder: { turn: 28, near: 1.14 }, rail: { near: 0.85 }, bend: { near: 0.8 }, cart: { turn: 34 }, axe: { turn: 26 }, reactor: { turn: 30 }, furnace: { turn: 28 },
  },
};
