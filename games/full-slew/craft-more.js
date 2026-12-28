// Full Slew: four more cars, the ones to be won. Load it before craft.js, which has the tools they are built with and
// describes them, and builds a whole car out of what is here:
//
//   FullSlew.MORE.<id> = { name, about, coats: [two coats of paint], body(m, colours, tools), coat(pens, colours, tools) }
//
// `body` adds its shapes to the mesh m and says where the flames and the lifters go; `coat` paints the decals.
(() => {
  'use strict';
  const FS = (globalThis.FullSlew = globalThis.FullSlew || {});
  const TAU = Math.PI * 2;

  // ================================================================ Mobula: a ray that flies
  const mobula = {
    name: 'Mobula',
    about: 'A ray with a cockpit: one wide wing, two horns and a sting.',
    coats: [
      { main: '#4a2ba8', second: '#120d2e', accent: '#ff5fd2', dark: '#13111f', glow: '#ff4fd8', number: '5', word: 'FINK', tag: '#a06bff' },
      { main: '#0d7f86', second: '#e8efe4', accent: '#c8ff3a', dark: '#101a1e', glow: '#b8ff3a', number: '5', word: 'FINK' },
    ],
    body(m, { main, second, accent, dark, glow }, T) {
      const { S, STUFF, hull, sweep, blade, bar, rod, both, nozzle, between, wearing, BACKWARDS } = T;
      const steel = '#a9aec0';
      // The wing and the body are one shape: thick in the middle, a blade at the edge, its tips a little up.
      const at = (z, w, tip, top, belly = 0.36) => [z, 0, belly, w * 0.34, belly, w * 0.72, belly + (tip - belly) * 0.55, w, tip - 0.02, w * 1.005, tip + 0.02, w * 0.74, tip + 0.03 + (top - tip) * 0.12, w * 0.42, tip + (top - tip) * 0.42, w * 0.2, tip + (top - tip) * 0.84, w * 0.08, top - 0.02, 0, top];
      m.add(hull([
        at(3.05, 0.42, 0.5, 0.6, 0.44), at(2.6, 0.62, 0.5, 0.74, 0.39), at(1.8, 0.84, 0.52, 0.92), at(0.9, 1.16, 0.58, 1.04), at(0.1, 1.6, 0.68, 1.12), at(-0.45, 1.88, 0.76, 1.13),
        at(-0.85, 1.8, 0.78, 1.12), at(-1.25, 1.32, 0.74, 1.08), at(-1.8, 0.92, 0.7, 1.0), at(-2.7, 0.62, 0.64, 0.88, 0.44), at(-3.0, 0.5, 0.62, 0.8, 0.5),
      ], main, { steps: 6, crease: 22 }));
      // Its edges, drawn in light, and the tips that curl up.
      const edge = between([[0.64, 0.5, 2.6], [0.855, 0.52, 1.8], [1.175, 0.58, 0.9], [1.615, 0.68, 0.1], [1.895, 0.76, -0.45]], 4);
      both(m, rod(edge, 0.018, glow, STUFF.light, 5));
      both(m, blade([[1.68, 0.72, -0.1, 1.66, 0.76, -0.95, 0.05], [1.86, 0.96, -0.5, 1.84, 0.99, -1.4, 0.045], [1.88, 1.36, -1.15, 1.86, 1.38, -1.85, 0.02]], main, STUFF.metal, 4));
      // Horns, hooked in towards each other, with the mouth between them.
      both(m, sweep([[0.5, 0.52, 2.72, 0.34, 0.2], [0.66, 0.5, 3.2, 0.3, 0.24], [0.62, 0.47, 3.66, 0.2, 0.22], [0.44, 0.44, 3.98, 0.08, 0.14]], main, { stuff: STUFF.metal }));
      both(m, rod(between([[0.47, 0.5, 3.08], [0.5, 0.48, 3.5], [0.38, 0.45, 3.9]], 4), 0.016, glow, STUFF.light, 5));
      m.add(bar([0.84, 0.1, 0.04], [0, 0.45, 3.03], '#050608', STUFF.carbon));
      for (let i = -2; i <= 2; i++) m.add(bar([0.02, 0.1, 0.05], [i * 0.15, 0.45, 3.04], steel, STUFF.metal));
      m.add(T.span([[0, 0.33, 3.2, 0, 0.35, 2.7, 0.04], [0.7, 0.33, 3.02, 0.7, 0.36, 2.5, 0.03], [1.3, 0.36, 2.3, 1.3, 0.39, 1.9, 0.02]], dark));
      // Glass, low and long.
      m.add(hull([
        [1.95, 0, 0.88, 0.05, 0.88, 0.06, 0.9, 0.04, 0.92, 0.02, 0.93, 0, 0.93],
        [1.45, 0, 0.9, 0.22, 0.92, 0.26, 0.98, 0.18, 1.1, 0.09, 1.14, 0, 1.15],
        [0.7, 0, 0.98, 0.31, 1.0, 0.35, 1.07, 0.25, 1.24, 0.12, 1.31, 0, 1.32],
        [-0.1, 0, 1.02, 0.28, 1.05, 0.31, 1.11, 0.22, 1.26, 0.1, 1.32, 0, 1.33],
        [-1.1, 0, 1.0, 0.06, 1.02, 0.07, 1.06, 0.05, 1.12, 0.02, 1.15, 0, 1.15],
      ], '#1b1a34', { stuff: STUFF.glass, crease: 22 }));
      m.add(rod(between([[0, 1.335, 0.3], [0, 1.33, -0.3], [0, 1.16, -1.1], [0, 1.0, -2.0], [0, 0.88, -2.7]], 4), (t) => 0.035 - t * 0.015, accent, STUFF.metal, 6));
      // Gills across the wings, and two ridges that end in the jets.
      for (let i = 0; i < 5; i++) both(m, blade([[0.62 + i * 0.05, 0.86 - i * 0.012, 0.62 - i * 0.26, 0.6 + i * 0.05, 0.9 - i * 0.012, 0.46 - i * 0.26, 0.02], [1.04 + i * 0.06, 0.76, 0.42 - i * 0.26, 1.02 + i * 0.06, 0.8, 0.26 - i * 0.26, 0.02]], dark));
      both(m, sweep([[0.55, 0.86, -0.85, 0.2, 0.08], [0.56, 0.86, -1.6, 0.4, 0.26], [0.56, 0.78, -2.3, 0.5, 0.42], [0.56, 0.7, -2.72, 0.46, 0.44]], second, { stuff: STUFF.metal }));
      both(m, bar([0.24, 0.1, 0.05], [0.56, 0.93, -1.24], '#050608', STUFF.carbon));
      both(m, (() => { const n = S.mesh(); nozzle(n, 0.56, 0.7, -2.98, 0.22, steel, dark); return n; })());
      // The sting.
      m.add(rod(between([[0, 0.8, -2.7], [0, 0.82, -3.2], [0, 0.9, -3.62]], 3), (t) => 0.07 - t * 0.045, second, STUFF.metal, 7));
      m.add(blade([[0, 0.88, -2.3, 0, 0.84, -3.0, 0.05], [0, 1.24, -2.75, 0, 1.24, -3.2, 0.03], [0, 1.44, -3.08, 0, 1.45, -3.34, 0.015]], second, STUFF.metal, 3));
      m.add(wearing(S.ico(0.05, { detail: 1, colour: '#ff2a1e' }), STUFF.light), { at: [0, 0.86, -3.62] });
      void BACKWARDS;
      return { jets: [[0.56, 0.7, -2.98, 0.22], [-0.56, 0.7, -2.98, 0.22]], lifts: [[0.78, 0.26, 1.5, 0.85], [1.24, 0.27, -0.85, 1.2]] };
    },
    coat({ top, sides }, { main, second, accent, number, word }, { twice, LINE }) {
      // A dark back that spreads into the wings like the ray's own, pale spots at the shoulders.
      top.fill(second, [[3.05, 0.2], [2.2, 0.3], [1.3, 0.42], [0.4, 0.62], [-0.1, 1.0], [-0.5, 1.9], [-0.95, 1.9], [-1.1, 1.1], [-1.9, 0.6], [-3.0, 0.4], [-3.0, -0.4], [-1.9, -0.6], [-1.1, -1.1], [-0.95, -1.9], [-0.5, -1.9], [-0.1, -1.0], [0.4, -0.62], [1.3, -0.42], [2.2, -0.3], [3.05, -0.2]]);
      twice(top, accent, [[1.2, 0.72], [0.8, 1.02], [0.42, 1.18], [0.66, 0.84]]);
      twice(top, accent, [[0.36, 1.26], [0.18, 1.42], [0.02, 1.46], [0.16, 1.28]]);
      for (const s of [1, -1]) {
        top.line(accent, 0.022, [[2.95, s * 0.24], [2.15, s * 0.35], [1.25, s * 0.48], [0.35, s * 0.7], [-0.06, s * 1.08], [-0.44, s * 1.9]]);
        top.line(LINE, 0.014, [[1.9, s * 0.5], [0.8, s * 0.9], [-0.3, s * 1.3]]);
        top.text(accent, number, -0.62, s * 1.24, 0.26);
      }
      top.text(accent, word, 2.4, 0, 0.17);
      for (const z of [2.0, -1.75]) top.line(LINE, 0.014, [[z, -1.3], [z, 1.3]]);
      sides.text(accent, word, -1.3, 1.08, 0.1);
      sides.fill(second, [[-0.2, 0.3], [-3, 0.3], [-3, 0.56], [-0.6, 0.56]]);
    },
  };

  // ================================================================ Auroch: a bull
  const auroch = {
    name: 'Auroch',
    about: 'All shoulder: horns, a blower through the bonnet and a turbine behind.',
    coats: [
      { main: '#e8b80c', second: '#17181c', accent: '#17181c', dark: '#141417', glow: '#ff3b24', number: '88', word: 'QUILL' },
      { main: '#4d5560', second: '#b01f18', accent: '#ff6a2a', dark: '#131417', glow: '#ff8a1e', number: '88', word: 'QUILL', tag: '#c9d2de' },
    ],
    body(m, { main, second, accent, dark, glow }, T) {
      const { S, STUFF, hull, sweep, blade, bar, rod, both, span, solid, wearing, BACKWARDS } = T;
      const steel = '#b9bfc9';
      // Bonnet, cabin and back in one: flat on top, upright at the sides.
      m.add(hull([
        [3.5, 0, 0.36, 0.62, 0.36, 0.72, 0.44, 0.73, 0.62, 0.66, 0.74, 0.3, 0.78, 0, 0.78],
        [3.0, 0, 0.33, 0.68, 0.33, 0.78, 0.44, 0.8, 0.7, 0.7, 0.86, 0.32, 0.9, 0, 0.9],
        [1.8, 0, 0.32, 0.66, 0.32, 0.76, 0.46, 0.78, 0.78, 0.66, 0.96, 0.32, 1.02, 0, 1.02],
        [0.7, 0, 0.32, 0.64, 0.32, 0.74, 0.48, 0.76, 0.84, 0.64, 1.02, 0.32, 1.08, 0, 1.08],
        [-0.6, 0, 0.32, 0.64, 0.32, 0.74, 0.5, 0.76, 0.88, 0.64, 1.06, 0.32, 1.12, 0, 1.12],
        [-1.9, 0, 0.36, 0.62, 0.36, 0.72, 0.54, 0.74, 0.92, 0.6, 1.1, 0.3, 1.16, 0, 1.16],
        [-2.75, 0, 0.46, 0.52, 0.46, 0.6, 0.6, 0.62, 0.94, 0.5, 1.08, 0.26, 1.12, 0, 1.12],
      ], main, { crease: 24 }));
      // The face: a slit of light in a dark mask, a ram under it, and two horns.
      m.add(bar([1.36, 0.27, 0.05], [0, 0.43, 3.5], '#07080b', STUFF.carbon));
      for (let i = -4; i <= 4; i++) m.add(bar([0.025, 0.24, 0.05], [i * 0.15, 0.44, 3.53], steel, STUFF.metal));
      both(m, bar([0.42, 0.045, 0.04], [0.43, 0.69, 3.52], glow, STUFF.light, [0, 0, 0.14]));
      m.add(span([[0, 0.24, 3.84, 0, 0.36, 3.4, 0.09], [0.9, 0.24, 3.7, 0.9, 0.36, 3.3, 0.08], [1.42, 0.27, 3.2, 1.42, 0.37, 2.86, 0.05]], dark, STUFF.metal));
      both(m, sweep([[0.72, 0.7, 2.86, 0.32, 0.26], [1.14, 0.66, 3.0, 0.3, 0.24], [1.42, 0.7, 3.36, 0.22, 0.2], [1.3, 0.84, 3.76, 0.13, 0.14], [1.04, 0.98, 3.98, 0.045, 0.05]], steel, { stuff: STUFF.metal, steps: 6, cut: 0.5 }));
      both(m, rod([[1.35, 0.69, 3.18], [1.45, 0.71, 3.38], [1.41, 0.76, 3.56]], 0.15, second, STUFF.metal, 8));
      // The blower: a box with a mouth, belts, and three red flaps.
      m.add(bar([0.62, 0.2, 1.0], [0, 1.0, 1.9], dark, STUFF.metal));
      m.add(bar([0.5, 0.2, 0.84], [0, 1.18, 1.88], steel, STUFF.metal));
      for (let i = 0; i < 7; i++) m.add(bar([0.54, 0.04, 0.045], [0, 1.24, 1.56 + i * 0.11], '#7d8490', STUFF.metal));
      m.add(hull([[2.42, 0, 1.36, 0.28, 1.36, 0.34, 1.4, 0.34, 1.56, 0.28, 1.6, 0.14, 1.61, 0, 1.61], [1.9, 0, 1.36, 0.24, 1.36, 0.29, 1.4, 0.29, 1.5, 0.23, 1.55, 0.1, 1.57, 0, 1.57], [1.5, 0, 1.36, 0.14, 1.36, 0.16, 1.38, 0.15, 1.42, 0.1, 1.44, 0.05, 1.45, 0, 1.45]], second, { stuff: STUFF.metal }));
      m.add(bar([0.6, 0.18, 0.04], [0, 1.39, 2.41], '#050608', STUFF.carbon));
      for (const x of [-0.19, 0, 0.19]) m.add(bar([0.15, 0.15, 0.03], [x, 1.405, 2.44], '#d8301c', STUFF.metal, [-0.5, 0, 0]));
      m.add(wearing(S.torus(0.13, 0.05, { sides: 6, rings: 14, colour: steel }), STUFF.metal), { at: [0, 1.12, 2.44], rot: [Math.PI / 2, 0, 0] });
      // A low cabin, slits for windows.
      m.add(hull([
        [0.95, 0, 1.0, 0.5, 1.0, 0.56, 1.03, 0.54, 1.06, 0.4, 1.09, 0.2, 1.1, 0, 1.1],
        [0.25, 0, 1.02, 0.54, 1.02, 0.6, 1.08, 0.54, 1.32, 0.42, 1.4, 0.2, 1.43, 0, 1.43],
        [-0.7, 0, 1.04, 0.54, 1.04, 0.6, 1.1, 0.54, 1.38, 0.42, 1.48, 0.2, 1.51, 0, 1.51],
        [-1.6, 0, 1.08, 0.46, 1.08, 0.52, 1.12, 0.46, 1.32, 0.34, 1.38, 0.16, 1.4, 0, 1.4],
      ], '#1c2027', { stuff: STUFF.glass, crease: 20 }));
      m.add(hull([[0.02, 0, 1.36, 0.4, 1.36, 0.46, 1.38, 0.42, 1.43, 0.32, 1.46, 0.16, 1.48, 0, 1.48], [-0.7, 0, 1.4, 0.44, 1.4, 0.5, 1.43, 0.46, 1.48, 0.34, 1.53, 0.16, 1.56, 0, 1.56], [-1.7, 0, 1.3, 0.4, 1.3, 0.44, 1.34, 0.4, 1.38, 0.3, 1.41, 0.14, 1.43, 0, 1.43]], main));
      both(m, bar([0.05, 0.3, 0.09], [0.52, 1.06, -0.52], main, STUFF.paint, [0.35, 0, 0.28]));
      // Haunches: a lifter's housing at each corner, the back ones like shoulders of a bull.
      both(m, hull([[3.02, 0, 0.36, 0.1, 0.36, 0.14, 0.44, 0.12, 0.6, 0.06, 0.66, 0.03, 0.67, 0, 0.67], [2.4, 0, 0.3, 0.24, 0.3, 0.32, 0.46, 0.3, 0.8, 0.2, 0.93, 0.08, 0.96, 0, 0.96], [1.5, 0, 0.3, 0.24, 0.3, 0.32, 0.48, 0.3, 0.82, 0.2, 0.94, 0.08, 0.97, 0, 0.97], [0.8, 0, 0.34, 0.12, 0.34, 0.16, 0.44, 0.14, 0.58, 0.08, 0.64, 0.04, 0.66, 0, 0.66]], main, { at: 1.18 }));
      both(m, hull([[-0.2, 0, 0.36, 0.1, 0.36, 0.14, 0.48, 0.12, 0.66, 0.06, 0.74, 0.03, 0.76, 0, 0.76], [-1.0, 0, 0.3, 0.32, 0.3, 0.42, 0.52, 0.4, 0.96, 0.27, 1.14, 0.1, 1.2, 0, 1.2], [-2.1, 0, 0.3, 0.34, 0.3, 0.46, 0.54, 0.44, 1.04, 0.3, 1.24, 0.12, 1.31, 0, 1.31], [-3.0, 0, 0.4, 0.22, 0.4, 0.3, 0.56, 0.28, 0.9, 0.18, 1.04, 0.08, 1.08, 0, 1.08]], main, { at: 1.28 }));
      both(m, bar([0.5, 0.36, 0.05], [1.28, 0.5, -0.36], '#050608', STUFF.carbon));
      for (const z of [-1.3, -1.6, -1.9]) both(m, blade([[1.12, 1.24, z, 1.12, 1.33, z - 0.2, 0.03], [1.5, 1.2, z, 1.5, 1.28, z - 0.2, 0.03]], dark));
      // Pipes, four a side, behind the front corners.
      for (let i = 0; i < 4; i++) {
        both(m, rod([[0.74, 0.72, 0.62 - i * 0.24], [0.96, 0.66, 0.52 - i * 0.24], [1.04, 0.5, 0.3 - i * 0.22], [1.08, 0.46, 0.02 - i * 0.2]], 0.052, '#a98a68', STUFF.metal, 7));
        both(m, wearing(S.cylinder(0.044, 0.044, 0.012, { sides: 8, colour: '#ffffff' }), STUFF.flame).transform({ at: [1.081, 0.458, -0.02 - i * 0.2], rot: BACKWARDS }));
      }
      both(m, bar([0.05, 0.1, 1.5], [1.2, 0.36, -0.1], glow, STUFF.light));
      // The turbine: a drum with a cage, and one great flame.
      const drum = (profile, colour, stuff) => m.add(solid(S.lathe(profile, { sides: 24, colour }), stuff, 24), { at: [0, 0.86, -2.3], rot: BACKWARDS });
      drum([[0.4, 0], [0.52, 0.05], [0.55, 0.3], [0.52, 0.62]], steel, STUFF.metal);
      drum([[0.52, 0.62], [0.52, 0.7]], '#ffffff', STUFF.flame);
      drum([[0.53, 0.7], [0.56, 0.72], [0.54, 0.9], [0.47, 1.1], [0.42, 1.1], [0.4, 0.8]], '#5d636e', STUFF.metal);
      m.add(wearing(S.cylinder(0.41, 0.41, 0.02, { sides: 20, colour: '#ffffff' }), STUFF.flame), { at: [0, 0.86, -3.12], rot: BACKWARDS });
      m.add(solid(S.lathe([[0.17, 0], [0.14, 0.2], [0, 0.42]], { sides: 12, colour: dark }), STUFF.metal), { at: [0, 0.86, -3.1], rot: BACKWARDS });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.52;
        m.add(rod([[Math.cos(a) * 0.6, 0.86 + Math.sin(a) * 0.6, -2.4], [Math.cos(a) * 0.62, 0.86 + Math.sin(a) * 0.62, -3.0], [Math.cos(a) * 0.5, 0.86 + Math.sin(a) * 0.5, -3.4]], 0.035, dark, STUFF.metal, 6));
      }
      m.add(span([[0, 1.62, -2.42, 0, 1.72, -2.86, 0.06], [1.0, 1.62, -2.42, 1.0, 1.72, -2.86, 0.06], [1.5, 1.56, -2.5, 1.5, 1.66, -2.9, 0.05]], second));
      both(m, blade([[0.46, 1.06, -2.2, 0.46, 1.06, -2.66, 0.05], [0.5, 1.64, -2.44, 0.5, 1.68, -2.8, 0.04]], dark));
      both(m, blade([[1.48, 1.2, -2.2, 1.48, 1.1, -2.94, 0.05], [1.52, 1.72, -2.42, 1.52, 1.8, -2.98, 0.04]], main, STUFF.metal));
      both(m, bar([0.34, 0.06, 0.04], [1.28, 0.86, -3.0], '#ff2a1e', STUFF.light));
      void accent;
      return { jets: [[0, 0.86, -3.38, 0.42]], lifts: [[1.18, 0.24, 1.9, 1.0], [1.28, 0.24, -1.7, 1.4]] };
    },
    coat({ top, sides }, { main, second, number, word }, { twice, LINE }) {
      // Two bands down the bonnet and over the roof; claws of black on the haunches.
      for (const s of [1, -1]) top.fill(second, [[3.5, s * 0.3], [3.5, s * 0.52], [-2.75, s * 0.44], [-2.75, s * 0.2]]);
      twice(top, second, [[-1.0, 1.66], [-1.3, 1.66], [-1.7, 0.9], [-1.5, 0.9]]);
      twice(top, second, [[-1.5, 1.7], [-1.8, 1.7], [-2.2, 0.94], [-2.0, 0.94]]);
      twice(top, second, [[-2.0, 1.7], [-2.25, 1.66], [-2.62, 1.0], [-2.46, 1.0]]);
      for (const s of [1, -1]) {
        top.text(second, number, 1.9, s * 1.18, 0.34);
        top.line(LINE, 0.016, [[3.0, s * 0.92], [0.8, s * 0.92]]);
      }
      top.text(second, word, 3.12, 0, 0.13);
      for (const z of [2.7, 0.95, -1.8]) top.line(LINE, 0.016, [[z, -0.8], [z, 0.8]]);
      sides.fill(second, [[3.0, 0.3], [0.8, 0.3], [1.1, 0.5], [2.8, 0.5]]);
      sides.fill(second, [[-0.3, 0.3], [-3.0, 0.3], [-3.0, 0.5], [-0.6, 0.5]]);
      sides.text(second, number, -1.75, 0.8, 0.46);
      sides.text(second, word, 1.95, 0.68, 0.16);
      sides.line(LINE, 0.016, [[0.6, 0.62], [-0.3, 0.62]]);
      void main;
    },
  };

  // ================================================================ Narwhal: one long tooth, and nothing in the middle
  const narwhal = {
    name: 'Narwhal',
    about: 'Lopsided on purpose: a hull with a lance on one side, the driver out on the other.',
    coats: [
      { main: '#eceae0', second: '#1d3fae', accent: '#3fd0ff', dark: '#14171f', glow: '#46b8ff', number: '1', word: 'PARK' },
      { main: '#141b34', second: '#d9b45c', accent: '#d9b45c', dark: '#101219', glow: '#ffcf5c', number: '1', word: 'PARK', tag: '#ffcf5c' },
    ],
    body(m, { main, second, accent, dark, glow }, T) {
      const { S, STUFF, hull, sweep, blade, bar, rod, both, nozzle, between, wearing } = T;
      const steel = '#c6ccd8';
      const A = 0.52; // where the hull is
      const B = -0.86; // and the driver
      m.add(hull([
        [2.95, 0, 0.56, 0.08, 0.56, 0.11, 0.62, 0.08, 0.7, 0.04, 0.72, 0, 0.72],
        [2.4, 0, 0.46, 0.2, 0.46, 0.28, 0.62, 0.21, 0.82, 0.1, 0.88, 0, 0.88],
        [1.4, 0, 0.36, 0.32, 0.36, 0.45, 0.64, 0.35, 0.98, 0.16, 1.07, 0, 1.08],
        [0.2, 0, 0.32, 0.38, 0.32, 0.52, 0.66, 0.42, 1.08, 0.2, 1.2, 0, 1.21],
        [-1.0, 0, 0.32, 0.38, 0.32, 0.52, 0.68, 0.42, 1.12, 0.2, 1.24, 0, 1.25],
        [-2.2, 0, 0.4, 0.33, 0.4, 0.45, 0.72, 0.36, 1.08, 0.17, 1.18, 0, 1.19],
        [-2.95, 0, 0.52, 0.27, 0.52, 0.35, 0.74, 0.27, 0.98, 0.13, 1.04, 0, 1.04],
      ], main, { at: A, steps: 6, crease: 24 }));
      // The lance: a rod with a thread of light wound round it.
      const root = [A, 0.63, 2.8];
      const tip = [A - 0.1, 0.52, 4.1];
      const line = (t) => root.map((v, i) => v + (tip[i] - v) * t);
      m.add(rod([line(0), line(0.5), line(1)], (t) => 0.095 * (1 - t) + 0.008, steel, STUFF.metal, 9));
      m.add(rod(Array.from({ length: 37 }, (_, i) => {
        const t = i / 36;
        const [x, y, z] = line(t * 0.96);
        const r = 0.1 * (1 - t) + 0.012;
        return [x + Math.cos(t * 26) * r, y + Math.sin(t * 26) * r, z];
      }), 0.013, glow, STUFF.light, 4));
      m.add(wearing(S.torus(0.13, 0.035, { sides: 6, rings: 16, colour: second }), STUFF.metal), { at: root, rot: [Math.PI / 2, 0, 0] });
      // A mouth under it, a scoop on its back, a fin.
      m.add(bar([0.36, 0.14, 0.05], [A, 0.4, 2.02], '#050608', STUFF.carbon));
      m.add(hull([[-0.1, 0, 1.12, 0.12, 1.13, 0.16, 1.24, 0.12, 1.36, 0.06, 1.4, 0, 1.4], [-0.8, 0, 1.1, 0.13, 1.12, 0.17, 1.26, 0.12, 1.42, 0.06, 1.47, 0, 1.47], [-2.3, 0, 1.0, 0.03, 1.02, 0.04, 1.1, 0.03, 1.2, 0.015, 1.22, 0, 1.22]], second, { at: A }));
      m.add(bar([0.23, 0.19, 0.04], [A, 1.155, -0.1], '#050608', STUFF.carbon));
      m.add(blade([[A, 1.12, -1.7, A, 1.0, -2.85, 0.07], [A + 0.05, 1.56, -2.3, A + 0.05, 1.56, -3.1, 0.05], [A + 0.1, 1.94, -2.86, A + 0.1, 1.96, -3.34, 0.025]], main, STUFF.paint, 3));
      m.add(blade([[A - 0.02, 1.9, -2.72, A - 0.02, 1.93, -3.3, 0.04], [A - 0.62, 1.82, -2.86, A - 0.62, 1.85, -3.3, 0.03], [B - 0.1, 1.62, -2.96, B - 0.1, 1.66, -3.26, 0.02]], second, STUFF.metal, 3));
      m.add(blade([[B - 0.08, 0.86, -2.0, B - 0.08, 0.84, -2.6, 0.05], [B - 0.1, 1.66, -2.9, B - 0.1, 1.68, -3.26, 0.025]], dark));
      // The pod: a drop of glass in a shell, with a small jet of its own.
      m.add(hull([
        [1.75, 0, 0.5, 0.07, 0.5, 0.09, 0.56, 0.07, 0.63, 0.03, 0.65, 0, 0.65],
        [1.2, 0, 0.38, 0.22, 0.38, 0.3, 0.56, 0.24, 0.74, 0.11, 0.78, 0, 0.78],
        [0.2, 0, 0.32, 0.3, 0.32, 0.41, 0.58, 0.33, 0.84, 0.15, 0.9, 0, 0.9],
        [-1.0, 0, 0.34, 0.28, 0.34, 0.38, 0.6, 0.29, 0.88, 0.13, 0.97, 0, 0.97],
        [-2.1, 0, 0.46, 0.15, 0.46, 0.2, 0.6, 0.15, 0.76, 0.07, 0.8, 0, 0.8],
      ], main, { at: B, crease: 24 }));
      m.add(hull([
        [1.3, 0, 0.7, 0.06, 0.7, 0.07, 0.73, 0.05, 0.77, 0.02, 0.78, 0, 0.78],
        [0.7, 0, 0.72, 0.23, 0.76, 0.27, 0.86, 0.19, 1.03, 0.09, 1.09, 0, 1.1],
        [0.0, 0, 0.76, 0.27, 0.82, 0.31, 0.94, 0.22, 1.18, 0.1, 1.26, 0, 1.27],
        [-0.7, 0, 0.82, 0.22, 0.88, 0.25, 0.97, 0.18, 1.14, 0.08, 1.2, 0, 1.21],
        [-1.25, 0, 0.9, 0.05, 0.92, 0.06, 0.95, 0.04, 1.0, 0.02, 1.02, 0, 1.02],
      ], '#17233a', { at: B, stuff: STUFF.glass, crease: 22 }));
      m.add(rod(between([[B + 0.07, 0.78, 1.26], [B + 0.28, 0.87, 0.66], [B + 0.32, 0.95, 0], [B + 0.26, 0.98, -0.7], [B + 0.05, 1.0, -1.2]], 4), 0.018, accent, STUFF.metal, 5));
      m.add(rod(between([[B - 0.07, 0.78, 1.26], [B - 0.28, 0.87, 0.66], [B - 0.32, 0.95, 0], [B - 0.26, 0.98, -0.7], [B - 0.05, 1.0, -1.2]], 4), 0.018, accent, STUFF.metal, 5));
      // What holds them together: two wings with light along them, and rods between.
      m.add(blade([[A - 0.3, 0.62, 0.95, A - 0.3, 0.62, 0.2, 0.1], [B + 0.3, 0.56, 0.7, B + 0.3, 0.56, 0.05, 0.08]], second, STUFF.metal));
      m.add(blade([[A - 0.3, 0.66, -0.95, A - 0.3, 0.68, -1.8, 0.12], [B + 0.24, 0.6, -0.9, B + 0.24, 0.62, -1.6, 0.09]], second, STUFF.metal));
      m.add(rod([[A - 0.34, 0.63, 0.97], [B + 0.34, 0.57, 0.72]], 0.018, glow, STUFF.light, 5));
      for (const [a, b] of [[[A - 0.4, 0.5, 0.1], [B + 0.3, 0.5, -0.95]], [[A - 0.4, 0.5, -0.95], [B + 0.3, 0.5, 0.0]]]) m.add(rod([a, b], 0.028, steel));
      // Outriggers: floats at the four corners, on thin arms, the front ones with small blades.
      both(m, hull([[2.5, 0, 0.36, 0.02, 0.36, 0.03, 0.4, 0.02, 0.44, 0.01, 0.45, 0, 0.45], [1.9, 0, 0.3, 0.09, 0.3, 0.14, 0.43, 0.09, 0.57, 0.04, 0.6, 0, 0.6], [1.1, 0, 0.32, 0.06, 0.32, 0.09, 0.42, 0.06, 0.52, 0.03, 0.54, 0, 0.54]], second, { at: 1.4 }));
      both(m, hull([[-0.9, 0, 0.36, 0.04, 0.36, 0.06, 0.44, 0.04, 0.52, 0.02, 0.54, 0, 0.54], [-1.6, 0, 0.29, 0.14, 0.29, 0.21, 0.48, 0.14, 0.7, 0.06, 0.75, 0, 0.75], [-2.5, 0, 0.32, 0.12, 0.32, 0.18, 0.5, 0.12, 0.7, 0.05, 0.74, 0, 0.74], [-3.0, 0, 0.42, 0.04, 0.42, 0.06, 0.52, 0.04, 0.6, 0.02, 0.62, 0, 0.62]], second, { at: 1.42 }));
      both(m, blade([[1.42, 0.7, -1.7, 1.42, 0.7, -2.8, 0.05], [1.52, 1.16, -2.2, 1.52, 1.18, -3.0, 0.02]], main, STUFF.metal, 3));
      for (const [a, b] of [[[A + 0.3, 0.6, 1.5], [1.34, 0.46, 1.9]], [[A + 0.36, 0.44, 1.1], [1.34, 0.4, 1.5]], [[A + 0.4, 0.72, -1.4], [1.34, 0.56, -1.7]], [[A + 0.36, 0.5, -2.0], [1.34, 0.46, -2.2]], [[B - 0.2, 0.6, 1.1], [-1.34, 0.46, 1.8]], [[B - 0.28, 0.44, 0.7], [-1.34, 0.4, 1.4]], [[B - 0.28, 0.66, -1.2], [-1.34, 0.56, -1.7]], [[B - 0.14, 0.52, -1.9], [-1.34, 0.46, -2.2]]]) m.add(rod([a, b], 0.028, steel));
      both(m, bar([0.03, 0.03, 0.9], [1.56, 0.42, -1.9], glow, STUFF.light));
      nozzle(m, A, 0.78, -3.2, 0.29, steel, dark);
      nozzle(m, B, 0.62, -2.28, 0.13, steel, dark);
      m.add(sweep([[A + 0.1, 0.5, 2.2, 0.05, 0.06], [A + 0.42, 0.5, 1.4, 0.05, 0.06], [A + 0.52, 0.54, 0.2, 0.05, 0.06], [A + 0.52, 0.56, -1.2, 0.05, 0.06]], glow, { stuff: STUFF.light, steps: 3 }));
      m.add(bar([0.3, 0.05, 0.03], [A, 0.98, -3.0], '#ff2a1e', STUFF.light));
      return { jets: [[A, 0.78, -3.2, 0.3], [B, 0.62, -2.28, 0.13]], lifts: [[1.4, 0.26, 1.7, 0.8], [1.42, 0.25, -1.9, 1.1]] };
    },
    coat({ top, sides }, { main, second, accent, number, word }, { LINE }) {
      const [a, b] = [0.52, -0.86];
      // Waves along the long hull; the pod is dark at the back.
      top.fill(second, [[2.95, a + 0.12], [1.6, a + 0.5], [0.9, a + 0.5], [1.5, a + 0.1], [0.4, a - 0.1], [1.2, a - 0.5], [2.0, a - 0.46], [2.95, a - 0.12]]);
      top.fill(second, [[0.2, a + 0.52], [-0.5, a + 0.52], [0.1, a + 0.1], [-0.9, a - 0.12], [-0.3, a - 0.52], [0.4, a - 0.52]]);
      top.line(accent, 0.024, [[1.42, a + 0.1], [0.32, a - 0.1], [1.12, a - 0.5]]);
      top.line(accent, 0.024, [[-0.58, a + 0.52], [0.02, a + 0.1], [-0.98, a - 0.12], [-0.38, a - 0.52]]);
      top.text(second, number, -1.75, a - 0.26, 0.34);
      top.text(second, word, 0.72, a + 0.3, 0.14);
      top.fill(second, [[-0.9, b + 0.4], [-2.1, b + 0.3], [-2.1, b - 0.3], [-0.9, b - 0.4], [-1.3, b]]);
      top.text(second, number, 1.42, b, 0.17);
      for (const z of [2.2, 0.3, -2.4]) top.line(LINE, 0.014, [[z, a - 0.6], [z, a + 0.6]]);
      for (const z of [1.0, -1.5]) top.line(LINE, 0.014, [[z, b - 0.45], [z, b + 0.45]]);
      sides.fill(second, [[2.6, 0.3], [-2.9, 0.3], [-2.9, 0.52], [1.8, 0.52]]);
      sides.text(second, word, -1.7, 0.92, 0.2);
      sides.text(accent, number, -2.75, 1.5, 0.3);
      void main;
    },
  };

  // ================================================================ Torc: a ring that pushes
  const torc = {
    name: 'Torc',
    about: 'A bubble in front of a ring of six small jets.',
    coats: [
      { main: '#12a05c', second: '#0c2a22', accent: '#ffd34a', dark: '#101815', glow: '#ffd23c', number: '60', word: 'TULL' },
      { main: '#f2eee6', second: '#e0452c', accent: '#1b2230', dark: '#15171c', glow: '#ff6a4a', number: '60', word: 'TULL' },
    ],
    body(m, { main, second, accent, dark, glow }, T) {
      const { S, STUFF, hull, blade, bar, rod, both, span, solid, wearing, between, BACKWARDS } = T;
      const steel = '#c4cad4';
      const [Y, Z] = [1.18, -1.72]; // the middle of the ring's front edge
      m.add(hull([
        [3.4, 0, 0.46, 0.1, 0.46, 0.14, 0.52, 0.1, 0.6, 0.05, 0.62, 0, 0.62],
        [2.8, 0, 0.38, 0.26, 0.38, 0.35, 0.54, 0.27, 0.74, 0.12, 0.8, 0, 0.8],
        [1.7, 0, 0.34, 0.42, 0.34, 0.56, 0.6, 0.45, 0.88, 0.2, 0.96, 0, 0.96],
        [0.4, 0, 0.36, 0.44, 0.36, 0.6, 0.7, 0.48, 1.02, 0.22, 1.12, 0, 1.12],
        [-0.8, 0, 0.56, 0.38, 0.56, 0.52, 0.88, 0.42, 1.2, 0.2, 1.32, 0, 1.32],
        [-1.9, 0, 0.86, 0.22, 0.86, 0.3, 1.1, 0.24, 1.32, 0.11, 1.38, 0, 1.38],
        [-2.8, 0, 1.12, 0.05, 1.12, 0.07, 1.18, 0.05, 1.24, 0.02, 1.26, 0, 1.26],
      ], main, { steps: 6, crease: 24 }));
      // The bubble, with ribs like an old bomber's nose.
      m.add(hull([
        [2.6, 0, 0.72, 0.06, 0.72, 0.08, 0.75, 0.05, 0.79, 0.03, 0.8, 0, 0.8],
        [2.1, 0, 0.74, 0.3, 0.74, 0.35, 0.86, 0.25, 1.06, 0.12, 1.13, 0, 1.14],
        [1.3, 0, 0.8, 0.42, 0.82, 0.49, 0.98, 0.36, 1.29, 0.17, 1.4, 0, 1.41],
        [0.5, 0, 0.88, 0.42, 0.92, 0.48, 1.08, 0.35, 1.4, 0.16, 1.51, 0, 1.52],
        [-0.3, 0, 1.0, 0.28, 1.06, 0.32, 1.18, 0.23, 1.38, 0.11, 1.45, 0, 1.46],
        [-0.8, 0, 1.16, 0.05, 1.18, 0.06, 1.24, 0.04, 1.3, 0.02, 1.32, 0, 1.32],
      ], '#16282a', { stuff: STUFF.glass, crease: 22 }));
      m.add(rod(between([[0, 0.81, 2.6], [0, 1.15, 2.1], [0, 1.42, 1.3], [0, 1.53, 0.5], [0, 1.47, -0.3], [0, 1.33, -0.8]], 4), 0.024, accent, STUFF.metal, 6));
      for (const [z, w, lo, hi] of [[1.75, 0.44, 0.82, 1.28], [0.9, 0.5, 0.92, 1.48], [0.05, 0.42, 1.0, 1.5]]) m.add(rod(Array.from({ length: 11 }, (_, i) => [Math.cos((i / 10) * Math.PI) * w * (1 - 0.18 * Math.sin((i / 10) * Math.PI)), lo + Math.sin((i / 10) * Math.PI) * (hi - lo), z]), 0.02, accent, STUFF.metal, 5));
      // The ring: a wing bent into a circle, light round its lip, and a groove with the fire in it.
      const turned = (profile, colour, stuff, crease = 24) => m.add(solid(S.lathe(profile, { sides: 40, colour }), stuff, crease), { at: [0, Y, Z], rot: BACKWARDS });
      turned([[0.8, 0.5], [0.79, 0.16], [0.83, 0.02], [0.9, -0.02], [0.96, 0.05], [0.98, 0.2]], steel, STUFF.metal);
      turned([[0.98, 0.2], [0.985, 0.6], [0.96, 1.0], [0.93, 1.2]], main, STUFF.paint);
      turned([[0.93, 1.2], [0.9, 1.36], [0.86, 1.36]], steel, STUFF.metal);
      turned([[0.86, 1.36], [0.82, 1.1], [0.8, 0.5]], second, STUFF.metal);
      m.add(wearing(S.torus(0.93, 0.022, { sides: 5, rings: 44, colour: glow }), STUFF.light), { at: [0, Y, Z + 0.03], rot: BACKWARDS });
      m.add(wearing(S.torus(0.99, 0.018, { sides: 5, rings: 44, colour: glow }), STUFF.light), { at: [0, Y, Z - 0.72], rot: BACKWARDS });
      const jets = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + Math.PI / 6;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const n = S.mesh();
        T.nozzle(n, c * 0.88, Y + s * 0.88, Z - 1.42, 0.115, steel, dark);
        n.add(solid(S.lathe([[0.02, 0], [0.12, 0.2], [0.145, 0.6], [0.13, 1.0]], { sides: 10, colour: dark }), STUFF.metal), { at: [c * 0.88, Y + s * 0.88, Z - 0.35], rot: BACKWARDS });
        m.add(n);
        jets.push([c * 0.88, Y + s * 0.88, Z - 1.42, 0.13]);
        // Spokes, set like a fan's.
        m.add(blade([[c * 0.2, Y + s * 0.2, Z - 0.3, c * 0.2 - s * 0.05, Y + s * 0.2 + c * 0.05, Z - 0.85, 0.05], [c * 0.82, Y + s * 0.82, Z - 0.2, c * 0.82 - s * 0.12, Y + s * 0.82 + c * 0.12, Z - 0.7, 0.04]], i % 2 ? second : dark, STUFF.metal));
      }
      // Under it: a keel, floats on bent arms, and canards.
      m.add(blade([[0, 0.4, 1.6, 0, 0.6, -0.9, 0.16], [0, 0.28, 1.2, 0, 0.3, -0.5, 0.06]], dark));
      both(m, hull([[2.6, 0, 0.36, 0.02, 0.36, 0.03, 0.4, 0.02, 0.44, 0.01, 0.45, 0, 0.45], [2.0, 0, 0.29, 0.11, 0.29, 0.17, 0.44, 0.11, 0.6, 0.05, 0.64, 0, 0.64], [1.2, 0, 0.31, 0.1, 0.31, 0.15, 0.45, 0.1, 0.6, 0.04, 0.63, 0, 0.63], [0.7, 0, 0.38, 0.03, 0.38, 0.04, 0.45, 0.03, 0.51, 0.01, 0.53, 0, 0.53]], second, { at: 1.3 }));
      both(m, hull([[-0.5, 0, 0.36, 0.03, 0.36, 0.05, 0.42, 0.03, 0.48, 0.015, 0.5, 0, 0.5], [-1.2, 0, 0.29, 0.15, 0.29, 0.23, 0.48, 0.16, 0.72, 0.07, 0.78, 0, 0.78], [-2.3, 0, 0.29, 0.15, 0.29, 0.23, 0.5, 0.16, 0.74, 0.07, 0.8, 0, 0.8], [-3.0, 0, 0.4, 0.05, 0.4, 0.07, 0.5, 0.05, 0.6, 0.02, 0.62, 0, 0.62]], second, { at: 1.44 }));
      both(m, blade([[0.5, 0.62, 2.1, 0.5, 0.64, 1.35, 0.08], [1.22, 0.5, 1.95, 1.22, 0.52, 1.35, 0.05]], main, STUFF.paint));
      both(m, blade([[0.95, 0.94, -1.95, 0.95, 0.94, -2.75, 0.09], [1.4, 0.7, -1.7, 1.4, 0.72, -2.5, 0.06]], main, STUFF.paint));
      both(m, blade([[1.44, 0.74, -1.5, 1.44, 0.74, -2.7, 0.05], [1.62, 1.2, -2.2, 1.62, 1.22, -3.0, 0.02]], main, STUFF.paint, 3));
      m.add(span([[0, 0.32, 3.62, 0, 0.35, 3.14, 0.045], [0.7, 0.32, 3.44, 0.7, 0.35, 2.98, 0.04], [1.24, 0.36, 3.0, 1.24, 0.4, 2.66, 0.02]], dark));
      both(m, bar([0.22, 0.05, 0.05], [0.2, 0.66, 3.02], glow, STUFF.light, [0.2, 0.35, 0.1]));
      both(m, bar([0.03, 0.035, 1.4], [1.66, 0.4, -1.8], glow, STUFF.light));
      m.add(bar([0.05, 0.05, 0.05], [0, 1.19, -2.82], '#ff2a1e', STUFF.light));
      both(m, bar([0.05, 0.22, 0.03], [1.44, 0.5, -2.98], '#ff2a1e', STUFF.light));
      return { jets, lifts: [[1.3, 0.26, 1.65, 0.8], [1.44, 0.24, -1.8, 1.15]] };
    },
    coat({ top, sides }, { main, second, accent, number, word }, { twice, LINE }) {
      // Rings, naturally: bands across the ring and the nose.
      top.fill(second, [[3.4, 0.2], [2.9, 0.4], [2.75, 0.4], [2.95, 0], [2.75, -0.4], [2.9, -0.4], [3.4, -0.2]]);
      twice(top, second, [[2.3, 0.6], [1.7, 0.6], [0.6, 0.44], [-0.9, 0.4], [-0.9, 0.62], [0.6, 0.64]]);
      top.line(accent, 0.022, [[2.3, 0.42], [1.7, 0.5], [0.6, 0.42], [-0.9, 0.38]]);
      top.line(accent, 0.022, [[2.3, -0.42], [1.7, -0.5], [0.6, -0.42], [-0.9, -0.38]]);
      top.fill(second, [[-2.05, 1.05], [-2.55, 1.05], [-2.55, -1.05], [-2.05, -1.05]]);
      top.line(accent, 0.03, [[-2.0, 1.05], [-2.0, -1.05]]);
      top.line(accent, 0.03, [[-2.6, 1.05], [-2.6, -1.05]]);
      top.text(accent, number, -2.3, 0, 0.34);
      top.text(accent, word, 3.12, 0, 0.12);
      for (const z of [2.45, -0.95, -2.85]) top.line(LINE, 0.014, [[z, -1.0], [z, 1.0]]);
      sides.fill(second, [[-2.05, 0.3], [-2.55, 0.3], [-2.55, 2.2], [-2.05, 2.2]]);
      sides.line(accent, 0.03, [[-2.0, 0.3], [-2.0, 2.2]]);
      sides.line(accent, 0.03, [[-2.6, 0.3], [-2.6, 2.2]]);
      sides.fill(second, [[3.0, 0.34], [-0.6, 0.34], [-0.6, 0.6], [1.0, 0.52]]);
      sides.text(accent, word, 0.7, 0.72, 0.15);
      sides.text(main, number, -1.4, 0.55, 0.2);
      void main;
    },
  };

  FS.MORE = { mobula, auroch, narwhal, torc };
})();
