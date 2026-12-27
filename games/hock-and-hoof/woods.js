// Hock and Hoof: what grows on the Chase. Trees in three grades of detail and the undergrowth round the horse, each shape
// drawn many times over in one go. Only draws: which tree stands where is decided in chase.js.
//
//   const woods = HockAndHoof.Woods(THREE, land, group, tools, { coarse, detail });   // land: from chase(); tools: HorseLand;
//                                     // coarse(x, z): rough heights; detail: 1, or less for a slow machine
//   woods.see(camera)                 // each frame: picks what is in view, when the camera has moved enough to matter
// Its meshes go into tools.meshes, like all the others.
//
// One shape is one heap (shapes.js) in metres, standing on 0, drawn with the part `grown` (paint.js).
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  // the pairs of colours in COLOURS.grown
  const C = { corsican: 0, scots: 1, birch: 2, oak: 3, alder: 4, pineBark: 5, scotsBark: 6, birchBark: 7, oakBark: 8, bracken: 9, heather: 10, gorse: 11, grass: 12, bilberry: 13, dead: 14, stem: 15, holly: 16 };
  const NEAR = 52; // metres: trees nearer than this are drawn whole,
  const MID = 170; // nearer than this in lumps, and beyond it as a few faces
  const LOW = [38, 54]; // undergrowth shrinks away between these
  const STEP = 1.15; // metres between plants
  const PATCH = 11.5; // the side of a square of them
  // the chance of each plant at each spot, by kind of country
  const FLOOR = {
    heath: [['heather', 0.62], ['bracken', 0.07], ['grass', 0.1], ['gorse', 0.006]],
    scots: [['heather', 0.36], ['bracken', 0.16], ['bilberry', 0.08], ['grass', 0.1]],
    birch: [['bracken', 0.42], ['grass', 0.16], ['bilberry', 0.05], ['holly', 0.004]],
    oak: [['bracken', 0.34], ['grass', 0.24], ['holly', 0.005], ['stump', 0.002]],
    pine: [['bilberry', 0.09], ['grass', 0.05], ['bracken', 0.04], ['stump', 0.004]],
    common: [['grass', 0.3], ['gorse', 0.0015]],
    field: [['grass', 0.24]],
  };

  H.Woods = function (THREE, land, group, tools, { coarse, detail = 1 }) {
    const { span, meshes } = tools;
    const { heap, tube, quad } = H.Shapes(tools);

    // ================================================================ shapes
    const lobes = [0, 1].map((k) => {
      // an egg of even triangles, with its corners shared
      const from = new THREE.IcosahedronGeometry(1, k).attributes.position;
      const pos = [];
      const idx = [];
      const seen = new Map();
      for (let i = 0; i < from.count; i++) {
        const p = [from.getX(i), from.getY(i), from.getZ(i)];
        const id = p.map((v) => v.toFixed(3)).join();
        if (!seen.has(id)) seen.set(id, pos.push(p) - 1);
        idx.push(seen.get(id));
      }
      return { pos, idx };
    });
    /** A lump of leaves. mid: [x, y, z, size] of the whole crown, which its light follows. */
    const lump = (h, [cx, cy, cz], [a, b, c], colour, mid, fine = 1, k = cx * 3 + cy) => {
      const o = h.pos.length / 3;
      const { pos, idx } = lobes[fine];
      for (const [u, v, w] of pos) {
        const r = 1 + 0.15 * Math.sin(u * 5 + k) * Math.sin(v * 6 + cx) + 0.1 * Math.sin(w * 9 + u * 7 + k);
        h.pos.push(cx + u * a * r, cy + v * b * r, cz + w * c * r);
        const n = [u * 0.6 + ((cx - mid[0]) / mid[3]) * 0.5, v * 0.6 + ((cy - mid[1]) / mid[3]) * 0.45, w * 0.6 + ((cz - mid[2]) / mid[3]) * 0.5];
        const l = Math.hypot(...n) || 1;
        h.nor.push(...n.map((q) => q / l));
        h.form.push(colour, clamp(0.6 + 0.24 * v + clamp((cy - mid[1]) / mid[3], -1, 1) * 0.2));
      }
      h.idx.push(...idx.map((i) => i + o));
    };
    /** A skirt of branches round the trunk: up at the middle, ragged and hanging at the edge. */
    const skirt = (h, x, z, y, r, drop, colour, points, open, turn = 0) => {
      const o = h.pos.length / 3;
      h.pos.push(x, y, z);
      h.nor.push(0, 1, 0);
      h.form.push(colour, open);
      for (let i = 0; i < points * 2; i++) {
        const a = turn + (i / (points * 2)) * Math.PI * 2;
        const out = i % 2 ? r * span(0.5, 0.66) : r * span(0.88, 1.08);
        h.pos.push(x + Math.cos(a) * out, y - drop * (i % 2 ? 0.55 : 1), z + Math.sin(a) * out);
        h.nor.push(Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8);
        h.form.push(colour, open * (i % 2 ? 0.7 : 1));
        h.idx.push(o, o + 1 + ((i + 1) % (points * 2)), o + 1 + i);
      }
    };
    /** A trunk through these points: [x, y, z, radius]. */
    const trunk = (h, points, colour, sides = 7) => {
      for (let i = 1; i < points.length; i++) {
        const [p, q] = [points[i - 1], points[i]];
        const o = h.pos.length / 3;
        for (const [x, y, z, r] of [p, q]) for (let k = 0; k < sides; k++) {
          const a = (k / sides) * Math.PI * 2;
          h.pos.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
          h.nor.push(Math.cos(a), 0.1, Math.sin(a));
          h.form.push(colour, 0.85);
        }
        for (let k = 0; k < sides; k++) {
          const m = (k + 1) % sides;
          h.idx.push(o + k, o + sides + k, o + m, o + m, o + sides + k, o + sides + m);
        }
      }
    };
    /** Lumps spread over a crown: n of them round [x, y, z], [wide, high] in all, each this big. */
    const crown = (h, n, [x, y, z], [wide, high], size, colour, fine = 1) => {
      const mid = [x, y, z, Math.max(wide, high)];
      for (let i = 0; i < n; i++) {
        const up = 1 - (2 * (i + 0.5)) / n;
        const a = i * 2.4 + x;
        const out = Math.sqrt(1 - up * up) * span(0.75, 1.05);
        const s = size * span(0.82, 1.18);
        lump(h, [x + Math.cos(a) * out * wide, y + up * high, z + Math.sin(a) * out * wide], [s, s * 0.8, s], colour, mid, fine);
      }
    };

    const SHAPES = {
      corsican(h, grade, v) {
        // planted close: a bare pole with a spire on it
        const top = 15 + v * 0.8;
        const [from, tiers] = [[5.6, 7], [5.6, 4], [5.2, 2]][grade];
        const lean = grade ? 0 : (v - 0.5) * 0.25;
        trunk(h, grade ? [[0, -0.3, 0, 0.22], [0, 8, 0, 0.13]] : [[0, -0.3, 0, 0.3], [0, 0.5, 0, 0.23], [lean, 7, 0, 0.17], [lean, 13, 0, 0.07]], C.pineBark, [8, 5, 3][grade]);
        for (let i = 0; i < tiers; i++) {
          const t = i / tiers;
          skirt(h, lean, 0, from + 1.4 + (top - from - 1.4) * ((i + 1) / tiers), (2.75 - 2.1 * t) * (grade > 1 ? 1.05 : 1), ((top - from) / tiers) * (1.5 - 0.2 * t), C.corsican, [7, 5, 3][grade], 0.62 + 0.36 * t, i * 1.3 + v);
        }
        if (!grade) for (let i = 0; i < 7; i++) {
          // dead branches where the light has gone
          const [a, y, l] = [i * 2.2 + v, 2.4 + i * 0.52, span(0.5, 1.1)];
          tube(h, [Math.cos(a) * 0.16, y, Math.sin(a) * 0.16], [Math.cos(a) * l, y - 0.12, Math.sin(a) * l], 0.022, [[C.pineBark, 0.7]], 3);
        }
      },
      scots(h, grade, v) {
        const b = v ? 0.7 : -0.5;
        trunk(h, grade > 1 ? [[0, -0.3, 0, 0.26], [b * 0.6, 9, 0, 0.16]] : [[0, -0.3, 0, 0.38], [0, 0.6, 0, 0.28], [b * 0.3, 4, 0.1, 0.23]], grade > 1 ? C.scotsBark : C.pineBark, [8, 5, 3][grade]);
        if (grade < 2) trunk(h, [[b * 0.3, 4, 0.1, 0.23], [b * 0.8, 8, -0.1, 0.17], [b, 11.4, 0, 0.09]], C.scotsBark, [8, 5][grade]);
        const top = [b, 10.9, 0, 3.2];
        // a flat crown in clouds, on branches that show
        const clouds = [[0, 1.3, 0, 1.6], [1.7, 0.3, 0.6, 1.45], [-1.6, 0.5, -0.5, 1.5], [0.2, 0.2, 1.7, 1.35], [-0.3, 0, -1.7, 1.4], [2.2, -1.5, -0.9, 1.05], [-2.1, -1.8, 0.9, 1.1], [0.9, -2.7, 1.8, 0.85]].slice(0, [8, 5, 2][grade]);
        for (const [x, y, z, r] of clouds) {
          const s = grade > 1 ? 1.75 : grade ? 1.18 : 1;
          lump(h, [b + x * (grade > 1 ? 0.7 : 1), 10.9 + y - (grade > 1 ? 0.3 : 0), z], [r * s, r * 0.52 * s, r * s], C.scots, top, grade ? 0 : 1);
          if (!grade && y < 1) tube(h, [b * 0.9, 10.2 + y * 0.5 - 0.5, 0], [b + x * 0.8, 10.7 + y, z * 0.8], 0.05, [[C.scotsBark, 0.8]], 4);
        }
      },
      birch(h, grade, v) {
        const b = v ? 0.35 : -0.25;
        trunk(h, grade > 1 ? [[0, -0.3, 0, 0.15], [b, 6, 0, 0.09]] : [[0, -0.3, 0, 0.2], [0, 0.5, 0, 0.14], [b, 5, 0.1, 0.1], [b * 1.6, 9, 0, 0.04]], C.birchBark, [7, 5, 3][grade]);
        if (!grade && v) trunk(h, [[0.05, 0.2, 0.1, 0.12], [-0.5, 4.4, 0.4, 0.085], [-0.8, 7.6, 0.3, 0.03]], C.birchBark, 6);
        // light, and hanging
        const n = [11, 6, 2][grade];
        const mid = [b, 6.8, 0, 3];
        for (let i = 0; i < n; i++) {
          const up = 1 - (2 * (i + 0.5)) / n;
          const a = i * 2.4 + v * 2;
          const out = Math.sqrt(1 - up * up) * [1.5, 1.35, 0.4][grade] * (1 - up * 0.25);
          const s = [0.98, 1.3, 2.1][grade] * span(0.85, 1.15) * (1 - up * 0.16);
          lump(h, [b + Math.cos(a) * out, 6.7 + up * [2.9, 2.5, 1.5][grade], Math.sin(a) * out], [s, s * 1.12, s], C.birch, mid, grade ? 0 : 1);
        }
      },
      oak(h, grade, v) {
        // broad and low, and older than the paths
        const w = v ? 1.08 : 1;
        trunk(h, grade > 1 ? [[0, -0.4, 0, 0.6], [0, 4, 0, 0.4]] : [[0, -0.4, 0, 0.92], [0, 0.4, 0, 0.62], [0.1, 1.8, 0, 0.5], [0, 3.1, 0, 0.56]], C.oakBark, [9, 6, 3][grade]);
        if (grade < 2) for (let i = 0; i < [6, 3][grade]; i++) {
          const a = i * (grade ? 2.1 : 1.05) + v;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          trunk(h, [[c * 0.2, 2.7, s * 0.2, 0.3], [c * 1.5 * w, 3.7 + (i % 2) * 0.6, s * 1.5 * w, 0.2], [c * 3 * w, 5 + (i % 3) * 0.4, s * 3 * w, 0.09]], C.oakBark, [6, 4][grade]);
        }
        crown(h, [13, 7, 3][grade], [0, 6.5, 0], [[3.1, 2.5], [2.7, 2.1], [1.4, 1]][grade].map((q) => q * w), [1.75, 2.35, 3.2][grade], C.oak, grade ? 0 : 1);
      },
      alder(h, grade, v) {
        for (const [x, z, r] of [[0, 0, 0.17], [0.4, 0.25, 0.12], [-0.3, 0.35, 0.11]].slice(0, [3, 2, 1][grade])) trunk(h, [[x * 0.5, -0.3, z * 0.5, r * 1.3], [x * 1.6, 4.4, z * 1.6, r * 0.6]], C.pineBark, [6, 4, 3][grade]);
        crown(h, [8, 5, 2][grade], [0, 4.6 + v * 0.3, 0], [[1.15, 2.2], [1, 1.8], [0.3, 1]][grade], [1.15, 1.45, 2][grade], C.alder, grade ? 0 : 1);
      },
    };
    const LOWLY = {
      bracken(h, v) {
        // fronds from one root, each a long leaf that arches over and narrows
        const n = 7;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283 + v * 0.5 + span(-0.25, 0.25);
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const [long, high] = [span(0.62, 0.95), span(0.68, 1)];
          const wide = span(0.2, 0.28);
          // out along the stalk: how far, how high, how wide. Then leaflets to both sides, each a tooth that points on
          const at = (t) => [(0.05 + 0.98 * t ** 1.25) * long, (1.62 * t - 0.95 * t * t + 0.02) * 1.42 * high, t < 0.3 ? 0.02 : wide * Math.min(1, (t - 0.24) * 5) * (1.06 - t)];
          const put = (r, y, side, open) => {
            h.pos.push(c * r - s * side, y, s * r + c * side);
            h.nor.push(c * 0.1, 1, s * 0.1);
            h.form.push(C.bracken, open);
            return h.pos.length / 3 - 1;
          };
          const stalk = [put(0.02, 0, 0.013, 0.3), put(0.02, 0, -0.013, 0.3), put(...at(0.34).slice(0, 2), 0, 0.6)];
          h.idx.push(...stalk);
          for (let k = 0; k < 6; k++) {
            const [r0, y0] = at(0.3 + k * 0.115);
            const [r1, y1] = at(0.3 + (k + 1) * 0.115);
            const [, , w] = at(0.36 + k * 0.115);
            const open = 0.45 + 0.5 * Math.min(1, y0);
            const [p, q] = [put(r0, y0, 0, open), put(r1, y1, 0, open)];
            for (const e of [-1, 1]) h.idx.push(p, q, put(r1 + (r1 - r0) * 0.35, (y0 + y1) / 2 - w * 0.3, w * e, open + 0.08));
          }
        }
      },
      heather(h, v) {
        // a low bush in cushions, and sprigs of flower standing up out of it
        const mid = [0, 0, 0, 0.7];
        const tufts = [[0, 0, 0.42, 0.27], ...[0, 1, 2, 3].map((i) => [Math.cos(i * 1.6 + v) * span(0.3, 0.42), Math.sin(i * 1.6 + v) * span(0.3, 0.42), span(0.24, 0.34), span(0.14, 0.21)])];
        for (const [x, z, r, y] of tufts) lump(h, [x, 0.03, z], [r, y, r], C.heather, mid, 0, x * 9 + v);
        for (let i = 0; i < 17; i++) {
          const a = i * 2.4 + v;
          const r = 0.62 * Math.sqrt((i + 0.5) / 17);
          const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
          const y = 0.27 * (1 - (r / 0.75) ** 2) - 0.03;
          const top = y + span(0.12, 0.22);
          const [c, s] = [Math.cos(a * 1.7) * 0.036, Math.sin(a * 1.7) * 0.036];
          quad(h, [[x - c, y, z - s], [x + c, y, z + s], [x + c * 0.5 + x * 0.2, top, z + s * 0.5 + z * 0.2], [x - c * 0.5 + x * 0.2, top, z - s * 0.5 + z * 0.2]], [x * 0.4, 1, z * 0.4], [[C.heather, 0.6], [C.heather, 0.6], [C.heather, 1], [C.heather, 1]]);
        }
      },
      grass(h, v) {
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4 + v;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const [r, top, w] = [span(0.03, 0.2), span(0.26, 0.48), 0.018];
          const o = h.pos.length / 3;
          h.pos.push(c * r - s * w, 0, s * r + c * w, c * r + s * w, 0, s * r - c * w, c * (r + top * 0.42), top, s * (r + top * 0.42));
          for (let k = 0; k < 3; k++) h.nor.push(c * 0.3, 0.9, s * 0.3), h.form.push(C.grass, k < 2 ? 0.45 : 1);
          h.idx.push(o, o + 1, o + 2);
        }
      },
      bilberry(h, v) {
        for (let i = 0; i < 4; i++) lump(h, [Math.cos(i * 1.7 + v) * 0.32, 0.17 + (i % 2) * 0.06, Math.sin(i * 1.7 + v) * 0.32], [0.33, 0.2, 0.33], C.bilberry, [0, 0.1, 0, 0.6], 0);
      },
      gorse(h, v) {
        for (let i = 0; i < 6; i++) lump(h, [Math.cos(i * 1.1 + v) * 0.62, 0.55 + (i % 3) * 0.32, Math.sin(i * 1.1 + v) * 0.62], [0.62, 0.55, 0.62], C.gorse, [0, 0.6, 0, 1], 1);
      },
      holly(h, v) {
        for (let i = 0; i < 5; i++) lump(h, [Math.cos(i * 2.3 + v) * 0.3, 0.6 + i * 0.42, Math.sin(i * 2.3 + v) * 0.3], [0.85 - i * 0.12, 0.55, 0.85 - i * 0.12], C.holly, [0, 1.2, 0, 1.4], 0);
      },
      stump(h, v) {
        trunk(h, [[0, -0.2, 0, 0.42], [0, 0.12, 0, 0.32], [0.03, 0.46 + v * 0.12, 0, 0.29]], C.dead, 9);
        const o = h.pos.length / 3;
        for (let i = 0; i < 9; i++) h.pos.push(0.03 + Math.cos(i * 0.698) * 0.29, 0.46 + v * 0.12, Math.sin(i * 0.698) * 0.29), h.nor.push(0, 1, 0), h.form.push(C.stem, 1);
        for (let i = 2; i < 9; i++) h.idx.push(o, o + i, o + i - 1);
        lump(h, [0.3, 0.05, 0.22], [0.24, 0.09, 0.2], C.bilberry, [0, 0, 0, 0.5], 0);
      },
    };
    const SIZE = { bracken: [0.75, 1.25], heather: [0.75, 1.3], grass: [0.8, 1.5], bilberry: [0.7, 1.3], gorse: [0.7, 1.35], holly: [0.6, 1.2], stump: [0.7, 1.15] };

    // ================================================================ many of one shape
    function crowd(shape, most, fade) {
      const h = heap();
      shape(h);
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(h.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(h.nor, 3));
      g.setAttribute('form', new THREE.Float32BufferAttribute(h.form, 2));
      g.setIndex(h.idx);
      const [spot, turned] = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4));
      for (const a of [spot, turned]) a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('spot', spot);
      g.setAttribute('turned', turned);
      g.instanceCount = 0;
      const m = new THREE.Mesh(g);
      m.part = 'grown';
      m.many = fade;
      m.frustumCulled = false;
      group.add(m);
      meshes.push(m);
      let n = 0;
      return {
        start: () => (n = 0),
        add(x, y, z, s, turn, tone, tall) {
          if (n >= most) return;
          const o = n++ * 4;
          spot.array[o] = x;
          spot.array[o + 1] = y;
          spot.array[o + 2] = z;
          spot.array[o + 3] = s;
          turned.array[o] = Math.cos(turn);
          turned.array[o + 1] = Math.sin(turn);
          turned.array[o + 2] = tone;
          turned.array[o + 3] = tall;
        },
        end() {
          g.instanceCount = n;
          m.visible = n > 0;
          for (const a of [spot, turned]) {
            a.updateRange.count = n * 4;
            a.needsUpdate = true;
          }
        },
        get count() { return n; },
        faces: h.idx.length / 3,
      };
    }
    const kinds = Object.keys(SHAPES);
    const still = [0, 0, 0];
    const trees = Object.fromEntries(kinds.map((k) => [k, [
      [0, 1].map((v) => crowd((h) => SHAPES[k](h, 0, v), 420, still)),
      [0, 1].map((v) => crowd((h) => SHAPES[k](h, 1, v), 1400, still)),
      [crowd((h) => SHAPES[k](h, 2, 0), 5200, still)],
    ]]));
    const plants = Object.fromEntries(Object.keys(LOWLY).map((k) => [k, [0, 1].map((v) => crowd((h) => LOWLY[k](h, v), ['bracken', 'heather', 'grass'].includes(k) ? 1500 : 400, [...LOW, k === 'grass' ? 0.12 : k === 'bracken' ? 0.02 : 0]))]));

    // ================================================================ what is in view
    const BOX = land.BOX;
    const boxes = [];
    for (let a = 0; a < land.BI; a++) for (let b = 0; b < land.BJ; b++) {
      const list = land.woods[a * land.BJ + b];
      if (list.length) boxes.push({ x: (a + 0.5) * BOX - land.X, z: (b + 0.5) * BOX - land.Z, list });
    }
    const patches = new Map();
    /** The plants of one square of the ground: always the same ones. */
    function patch(i, j) {
      const id = i * 4096 + j;
      let p = patches.get(id);
      if (p) return p;
      p = { x: (i + 0.5) * PATCH - land.X, z: (j + 0.5) * PATCH - land.Z, list: [] };
      const n = Math.round(PATCH / STEP);
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const [u, v] = [i * n + a, j * n + b];
        const luck = land.speck(u, v, 21);
        if (luck > 0.75) continue;
        const [x, z] = [(u + land.speck(u, v, 22)) * STEP - land.X, (v + land.speck(u, v, 23)) * STEP - land.Z];
        if (Math.abs(x) > land.X || Math.abs(z) > land.Z) continue;
        const clear = land.lane(x, z);
        if (clear < 0.45) continue;
        let r = luck * (clear < 1.3 ? 1.5 : 1) * (0.82 + 0.5 * land.noise(x / 9, z / 9 + 40) ** 2);
        const what = FLOOR[land.kindAt(x, z)].find(([, w]) => (r -= w) < 0);
        if (!what) continue;
        const k = what[0];
        const wide = { gorse: 1.6, holly: 1.5, stump: 1.4 }[k] || 0.3;
        if (clear < wide || land.wet(x, z) < 2.9 || taken(x, z)) continue;
        const [lo, hi] = SIZE[k];
        p.list.push([k, x, land.ground(x, z) - 0.02, z, (lo + (hi - lo) * land.speck(u, v, 24)) * (clear < 2 ? 0.8 : 1), land.speck(u, v, 25) * 6.283, land.speck(u, v, 26)]);
      }
      if (patches.size > 420) patches.delete(patches.keys().next().value);
      patches.set(id, p);
      return p;
    }
    const taken = (x, z) => land.places.some((p) => Math.abs(p.x - x) < 40 && Math.abs(p.z - z) < 40 && Math.hypot(p.x - x, p.z - z) < Math.min(p.clear, p.bare === undefined ? 9 : p.bare))
      || land.shoes.some((s) => Math.abs(s.x - x) < 1.3 && Math.abs(s.z - z) < 1.3)
      || land.logs.some((l) => {
        if (Math.abs(l.x - x) > 12 || Math.abs(l.z - z) > 12) return false;
        const [a, c] = H.seen(l, x, z);
        return Math.abs(a) < 9 && Math.abs(c) < 2.3;
      });

    const was = { x: 1e9, z: 1e9, a: 0, fov: 0 };
    const look = new THREE.Vector3();
    const all = [...kinds.flatMap((k) => trees[k].flat()), ...Object.values(plants).flat()];
    function see(camera, force = false) {
      const { x, z } = camera.position;
      camera.getWorldDirection(look);
      const flat = Math.hypot(look.x, look.z);
      const a = Math.atan2(look.z, look.x);
      const turned = Math.abs(H.near(a - was.a));
      if (!force && Math.hypot(x - was.x, z - was.z) < 3 && turned < 0.09 && Math.abs(camera.fov - was.fov) < 4) return;
      Object.assign(was, { x, z, a, fov: camera.fov });
      const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, camera.aspect)) + 0.14 + (flat < 0.8 ? 0.5 : 0);
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const [ch, sh] = [Math.cos(half), Math.sin(half)];
      /** Is a round of this size in the picture? */
      const inView = (dx, dz, r) => {
        const on = dx * cx + dz * cz;
        const side = Math.abs(-dx * cz + dz * cx);
        return half > 1.5 || side * ch - on * sh < r;
      };
      for (const c of all) c.start();
      const [near, mid] = [NEAR * detail, MID * detail];
      for (const b of boxes) {
        const [dx, dz] = [b.x - x, b.z - z];
        const d = Math.hypot(dx, dz);
        if (d > 560 || (d > 40 && !inView(dx, dz, BOX * 0.71 + 5))) continue;
        for (const t of b.list) {
          const far = d > near + 20 ? d : Math.hypot(t.x - x, t.z - z);
          const grade = far < near ? 0 : far < mid ? 1 : 2;
          if (t.y === undefined || (grade < 2 && !t.exact)) {
            t.exact = grade < 2;
            t.y = t.exact ? land.ground(t.x, t.z) : coarse(t.x, t.z);
          }
          const set = trees[t.k][grade];
          set[t.turn > 3.14 && set[1] ? 1 : 0].add(t.x, t.y, t.z, t.s, t.turn * 2, (t.turn * 7.7) % 1, 0.9 + ((t.turn * 3.3) % 1) * 0.22);
        }
      }
      const reach = LOW[1] + 4;
      for (let i = Math.floor((x - reach + land.X) / PATCH); i <= (x + reach + land.X) / PATCH; i++) for (let j = Math.floor((z - reach + land.Z) / PATCH); j <= (z + reach + land.Z) / PATCH; j++) {
        if (i < 0 || j < 0) continue;
        const [dx, dz] = [(i + 0.5) * PATCH - land.X - x, (j + 0.5) * PATCH - land.Z - z];
        const d = Math.hypot(dx, dz);
        if (d > reach + 6 || (d > 14 && !inView(dx, dz, PATCH * 0.71 + 1))) continue;
        for (const [k, px, py, pz, s, turn, tone] of patch(i, j).list) plants[k][turn > 3.14 ? 1 : 0].add(px, py, pz, s, turn, tone, 1);
      }
      for (const c of all) c.end();
    }
    return { see, trees, plants, C, lump, trunk, crown, faces: () => all.reduce((a, c) => a + c.count * c.faces, 0) };
  };
})();
