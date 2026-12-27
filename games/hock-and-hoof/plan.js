// Hock and Hoof: the ring on paper, seen from above. The small plan while riding, and the big one on the judge's sheet.
//
//   HockAndHoof.plan(canvas, { test, from, to, trail, horse: { x, z, heading } })
//   HockAndHoof.plan(canvas, { fences, next, path, trail, marks, horse })          a course
(function () {
  'use strict';
  const H = (window.HockAndHoof = window.HockAndHoof || {});
  const INK = '#2b2320';
  const PAD = 4.6; // room round the ring for the letters
  const GAIT = { halt: '#3a2a24', walk: '#3f78a8', trot: '#8d7f68', canter: '#c8452a', gallop: '#5a2d6e' };
  H.GAIT_COLOURS = GAIT;
  H.PLAN_PAD = PAD;

  H.plan = function (canvas, { test = null, from = 0, to = 1e9, trail = null, horse = null, fences = null, next = -1, path = null, marks = [], picked = -1 } = {}) {
    const { long: L, wide: W } = H.RING;
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(60, Math.round((box.width || 220) * dpr));
    const h = Math.round((w * (W + PAD)) / (L + PAD));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const pen = canvas.getContext('2d');
    const k = w / ((L + PAD) * 2);
    pen.setTransform(k, 0, 0, k, w / 2, h / 2);
    pen.clearRect(-99, -99, 198, 198);
    pen.fillStyle = '#ecd8b0';
    pen.fillRect(-L, -W, L * 2, W * 2);
    pen.lineWidth = 0.45;
    pen.strokeStyle = INK;
    pen.strokeRect(-L, -W, L * 2, W * 2);
    pen.fillStyle = INK;
    pen.font = `800 ${Math.max(3, 10.5 / (k / dpr))}px "Hoof Text", sans-serif`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.lineCap = pen.lineJoin = 'round';
    for (const name in H.LETTERS) {
      const [x, z] = H.LETTERS[name];
      const [ix, iz] = [Math.abs(x) === L ? Math.sign(x) * 2.7 : 0, Math.abs(z) === W ? Math.sign(z) * 2.7 : 0];
      pen.fillText(name, x + ix, z + iz);
    }
    const thin = Math.max(0.35, (1.6 * dpr) / k);
    if (test) {
      const end = Math.min(to, test.halt);
      const run = (a, b, alpha, dash) => {
        pen.globalAlpha = alpha;
        pen.setLineDash(dash);
        pen.lineWidth = thin * 1.35;
        for (let s = a; s < b; ) {
          const gait = test.paceAt(s + 0.01).gait;
          pen.strokeStyle = trail ? INK : GAIT[gait];
          pen.beginPath();
          const p = test.path.at(s);
          pen.moveTo(p.x, p.z);
          while (s < b && test.paceAt(s + 0.01).gait === gait) {
            s = Math.min(b, s + 0.8);
            const q = test.path.at(s);
            pen.lineTo(q.x, q.z);
          }
          pen.stroke();
        }
        pen.setLineDash([]);
        pen.globalAlpha = 1;
      };
      run(from, end, trail ? 0.55 : 1, trail ? [0.8, 1.1] : []);
    }
    if (path) {
      pen.strokeStyle = INK;
      pen.globalAlpha = 0.45;
      pen.lineWidth = thin;
      pen.setLineDash([0.8, 1.1]);
      pen.save();
      pen.beginPath();
      pen.rect(-L, -W, L * 2, W * 2);
      pen.clip();
      pen.beginPath();
      for (let s = 0; s <= path.length; s += 0.8) {
        const p = path.at(s);
        if (s) pen.lineTo(p.x, p.z);
        else pen.moveTo(p.x, p.z);
      }
      pen.stroke();
      pen.restore();
      pen.setLineDash([]);
      pen.globalAlpha = 1;
    }
    if (trail) {
      pen.lineWidth = thin * 1.1;
      for (let i = 1; i < trail.length; ) {
        const gait = trail[i][2];
        pen.strokeStyle = GAIT[gait];
        pen.beginPath();
        pen.moveTo(trail[i - 1][0], trail[i - 1][1]);
        while (i < trail.length && trail[i][2] === gait) pen.lineTo(trail[i][0], trail[i++][1]);
        pen.stroke();
      }
    }
    if (fences) {
      const size = Math.max(2.1, (11 * dpr) / k);
      fences.forEach((f, i) => {
        const [s, c] = [Math.sin(f.turn), Math.cos(f.turn)];
        const half = 1.9;
        const now = i === next || i === picked;
        const m = marks.find((q) => q.fence === i);
        pen.strokeStyle = now || (m && (m.kind === 'knock' || m.stops)) ? '#b93f26' : i < next ? '#a39372' : INK;
        pen.lineWidth = thin * (f.type === 'oxer' || f.type === 'wall' ? 3 : 2);
        pen.beginPath();
        pen.moveTo(f.x - s * half, f.z - c * half);
        pen.lineTo(f.x + s * half, f.z + c * half);
        pen.stroke();
        // its number, on the side it is jumped from
        const [x, z] = [f.x - c * size * 0.95, f.z + s * size * 0.95];
        pen.fillStyle = now ? '#b93f26' : i < next ? '#a39372' : INK;
        pen.beginPath();
        pen.arc(x, z, size * 0.62, 0, 7);
        pen.fill();
        pen.fillStyle = '#fdf3dc';
        pen.font = `800 ${size}px "Hoof Text", sans-serif`;
        pen.fillText(i + 1, x, z + size * 0.06);
      });
    }
    if (horse) {
      pen.save();
      pen.translate(horse.x, horse.z);
      pen.rotate(-horse.heading);
      const r = Math.max(1.5, (7 * dpr) / k);
      pen.beginPath();
      pen.moveTo(r, 0);
      pen.lineTo(-r * 0.8, r * 0.72);
      pen.lineTo(-r * 0.4, 0);
      pen.lineTo(-r * 0.8, -r * 0.72);
      pen.closePath();
      pen.fillStyle = INK;
      pen.strokeStyle = '#fbf3e0';
      pen.lineWidth = thin * 0.8;
      pen.fill();
      pen.stroke();
      pen.restore();
    }
  };

  // ---------------------------------------------------------------- the Chase
  const TINT = { pine: '#8fa877', birch: '#bccb8e', oak: '#a5b877', scots: '#c3b18f', heath: '#d3aeb4', common: '#dfdfa8', field: '#ecdfa6' };
  let sheet = null; // the paper: what grows where, trees, and water. Drawn once, a pixel to a metre
  function paperOf(land) {
    if (sheet) return sheet;
    const { X, Z } = land;
    sheet = document.createElement('canvas');
    sheet.width = X * 2;
    sheet.height = Z * 2;
    const pen = sheet.getContext('2d');
    const { data, wide, tall } = land.kinds();
    const small = document.createElement('canvas');
    small.width = wide;
    small.height = tall;
    const dots = small.getContext('2d');
    const bits = dots.createImageData(wide, tall);
    const rgb = H.CHASE.KINDS.map((k) => [1, 3, 5].map((i) => parseInt(TINT[k].slice(i, i + 2), 16)));
    for (let i = 0; i < data.length; i++) {
      const c = rgb[data[i]];
      for (let q = 0; q < 3; q++) bits.data[i * 4 + q] = c[q];
      bits.data[i * 4 + 3] = 255;
    }
    dots.putImageData(bits, 0, 0);
    pen.drawImage(small, 0, 0, X * 2, Z * 2);
    pen.translate(X, Z);
    pen.fillStyle = 'rgba(70, 96, 60, 0.42)';
    for (const list of land.woods) for (const t of list) {
      pen.beginPath();
      pen.arc(t.x, t.z, (t.k === 'oak' ? 3.4 : 1.9) * t.s, 0, 7);
      pen.fill();
    }
    pen.strokeStyle = pen.fillStyle = '#6f9fb4';
    pen.lineWidth = 5;
    pen.lineJoin = pen.lineCap = 'round';
    pen.beginPath();
    land.brook.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z)));
    pen.stroke();
    for (const [x, z, r] of land.POOLS) {
      pen.beginPath();
      pen.arc(x, z, r, 0, 7);
      pen.fill();
    }
    pen.strokeStyle = 'rgba(110, 80, 60, 0.55)';
    pen.lineWidth = 4;
    pen.setLineDash([2, 5]);
    pen.beginPath();
    pen.arc(land.RAMPART.x, land.RAMPART.z, land.RAMPART.r, 0, 7);
    pen.stroke();
    return sheet;
  }
  /**
   * The Chase on paper. at: [x, z] of the middle and wide: metres across; without them, all of it. ridden: the pieces of track
   * that have been ridden (a Set), places: the ids that have been found. Returns where a place on the canvas is, as (px, py) => [x, z].
   */
  H.chasePlan = function (canvas, land, { horse = null, at = null, wide = 0, ridden = null, places = new Set(), way = null, target = null, trail = null, names = false, gates = null, bare = false } = {}) {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const { X, Z } = land;
    const w = Math.max(60, Math.round((box.width || 220) * dpr));
    const h = Math.round(w * (at ? 0.72 : Z / X));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const k = w / (at ? wide : X * 2);
    const [cx, cz] = at ? [Math.max(-X + wide / 2, Math.min(X - wide / 2, at[0])), Math.max(-Z + wide * 0.36, Math.min(Z - wide * 0.36, at[1]))] : [0, 0];
    const pen = canvas.getContext('2d');
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#dcd9a4';
    pen.fillRect(0, 0, w, h);
    pen.setTransform(k, 0, 0, k, w / 2 - cx * k, h / 2 - cz * k);
    pen.imageSmoothingEnabled = true;
    pen.drawImage(paperOf(land), -X, -Z);
    pen.lineCap = pen.lineJoin = 'round';
    const px = dpr / k; // one pixel of the screen, in metres
    const inside = (x, z) => !at || (Math.abs(x - cx) < wide * 0.8 && Math.abs(z - cz) < wide * 0.6);
    const LINE = { drive: 1.5, track: 1.1, path: 0.75 };
    const line = (pts, thick, colour, dash = []) => {
      pen.lineWidth = thick;
      pen.strokeStyle = colour;
      pen.setLineDash(dash);
      pen.beginPath();
      pts.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z)));
      pen.stroke();
      pen.setLineDash([]);
    };
    const thin = at ? Math.max(2.6, 1.6 * px) : 1.5 * px;
    for (const e of land.edges) {
      const pts = e.ids.map((i) => [land.points[i].x, land.points[i].z]);
      if (!pts.some(([x, z]) => inside(x, z))) continue;
      line(pts, thin * LINE[e.kind] * 1.7, 'rgba(120, 92, 58, 0.75)');
      line(pts, thin * LINE[e.kind], '#fbf0d2');
    }
    if (ridden) for (const id of ridden) {
      // where a horse of hers has been
      const [n, i] = id.split(':').map(Number);
      const e = land.edges[n];
      if (!e) continue;
      const [a, b] = [i * H.CHASE.PIECE, Math.min(e.length, (i + 1) * H.CHASE.PIECE)];
      const [p, m, q] = [land.pointOn(e, a), land.pointOn(e, (a + b) / 2), land.pointOn(e, b)];
      if (inside(m.x, m.z)) line([[p.x, p.z], [m.x, m.z], [q.x, q.z]], thin * LINE[e.kind] * 0.9, '#e39a4e');
    }
    if (trail) for (let i = 1; i < trail.length; i++) line([trail[i - 1], trail[i]], thin * 0.9, GAIT[trail[i][2]] || GAIT.walk);
    if (way) line(way, thin * 0.9, '#b93f26', [4 * px, 4 * px]);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    for (const p of land.places) {
      if (!inside(p.x, p.z) || (bare && !p.home)) continue;
      const found = p.home || places.has(p.id);
      const r = (at ? 5 : names ? 7 : 4.5) * px;
      pen.lineWidth = 1.5 * px;
      pen.strokeStyle = INK;
      pen.fillStyle = target === p.id ? '#e2b04a' : p.home ? INK : found ? '#b93f26' : '#fdf6e6';
      pen.beginPath();
      if (p.home) pen.rect(p.x - r * 0.85, p.z - r * 0.85, r * 1.7, r * 1.7);
      else pen.arc(p.x, p.z, r, 0, 7);
      pen.fill();
      pen.stroke();
      if (!found) {
        pen.fillStyle = INK;
        pen.font = `800 ${r * 1.5}px "Hoof Text", sans-serif`;
        pen.fillText('?', p.x, p.z + r * 0.1);
      }
      if (names && found) {
        // under it, or over it if the edge of the paper is near
        const size = 12 * px;
        pen.font = `800 ${size}px "Hoof Text", sans-serif`;
        const half = pen.measureText(p.name).width / 2;
        const x = Math.max(-X + half + size * 0.4, Math.min(X - half - size * 0.4, p.x));
        const z = p.z + (p.z > Z - size * 3 ? -1 : 1) * (r + size * 0.75);
        pen.lineWidth = 3.4 * px;
        pen.strokeStyle = 'rgba(253, 246, 230, 0.92)';
        pen.strokeText(p.name, x, z);
        pen.fillStyle = INK;
        pen.fillText(p.name, x, z);
      }
    }
    if (gates) {
      // the fences of a course: a bar with an arrow the way they are jumped, and a number
      const { fences, finish, next } = gates;
      const r = (at ? 8 : 9.5) * px;
      const mark = (f, label, done, now) => {
        // what is off the paper is shown at its edge, on the side where it lies
        let [x, z] = [f.x, f.z];
        const [ex, ez] = [w / k / 2 - r * 1.5, h / k / 2 - r * 1.5];
        const off = at && (Math.abs(x - cx) > ex || Math.abs(z - cz) > ez);
        if (off && !now) return;
        if (off) {
          const t = Math.min(ex / Math.max(1, Math.abs(x - cx)), ez / Math.max(1, Math.abs(z - cz)));
          [x, z] = [cx + (x - cx) * t, cz + (z - cz) * t];
        } else {
          const [c, s] = [Math.cos(f.turn), Math.sin(f.turn)];
          const tip = (a, b) => [x + c * a - s * b, z - s * a - c * b];
          pen.fillStyle = INK;
          pen.beginPath();
          [tip(r * 2.1, 0), tip(r * 0.95, r * 0.75), tip(r * 0.95, -r * 0.75)].forEach((p, i) => (i ? pen.lineTo(...p) : pen.moveTo(...p)));
          pen.fill();
        }
        pen.lineWidth = 1.6 * px;
        pen.strokeStyle = INK;
        pen.fillStyle = now ? '#e2b04a' : done ? '#c9bd97' : '#fdf6e6';
        pen.beginPath();
        pen.arc(x, z, r, 0, 7);
        pen.fill();
        pen.stroke();
        pen.fillStyle = INK;
        pen.font = `800 ${r * 1.25}px "Hoof Text", sans-serif`;
        pen.fillText(label, x, z + r * 0.08);
      };
      mark(finish, 'F', false, next === fences.length);
      for (let i = fences.length - 1; i >= 0; i--) if (i !== next) mark(fences[i], String(i + 1), i < next, false);
      if (fences[next]) mark(fences[next], String(next + 1), false, true);
    }
    if (horse) {
      pen.save();
      pen.translate(horse.x, horse.z);
      pen.rotate(-horse.heading);
      pen.beginPath();
      const a = (at ? 9 : 11) * px;
      pen.moveTo(a, 0);
      pen.lineTo(-a * 0.75, a * 0.68);
      pen.lineTo(-a * 0.4, 0);
      pen.lineTo(-a * 0.75, -a * 0.68);
      pen.closePath();
      pen.fillStyle = '#b93f26';
      pen.fill();
      pen.strokeStyle = '#fdf6e6';
      pen.lineWidth = 1.6 * px;
      pen.stroke();
      pen.restore();
    }
    return (u, v) => [cx + (u - 0.5) * (w / k), cz + (v - 0.5) * (h / k)];
  };

  /** A trail on paper. seen: what was spotted. trail: where she rode. */
  H.trailPlan = function (canvas, T, { horse = null, seen = [], trail = null } = {}) {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(60, Math.round((box.width || 220) * dpr));
    const h = Math.round(w * 0.72);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (!T.frame) {
      const [xs, zs] = [T.along.map((p) => p.x), T.along.map((p) => p.z)];
      T.frame = [Math.min(...xs) - 16, Math.max(...xs) + 16, Math.min(...zs) - 14, Math.max(...zs) + 14];
    }
    const [x0, x1, z0, z1] = T.frame;
    const k = Math.min(w / (x1 - x0), h / (z1 - z0));
    const pen = canvas.getContext('2d');
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#dcd9a4';
    pen.fillRect(0, 0, w, h);
    pen.setTransform(k, 0, 0, k, w / 2 - ((x0 + x1) / 2) * k, h / 2 - ((z0 + z1) / 2) * k);
    pen.lineCap = pen.lineJoin = 'round';
    pen.fillStyle = '#9db37a';
    for (const t of T.trees) {
      pen.beginPath();
      pen.arc(t.x, t.z, t.s * 1.7, 0, 7);
      pen.fill();
    }
    const line = (pts, wide, colour, dash = []) => {
      pen.lineWidth = wide;
      pen.strokeStyle = colour;
      pen.setLineDash(dash);
      pen.beginPath();
      pts.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z)));
      pen.stroke();
      pen.setLineDash([]);
    };
    if (T.sea) {
      // a strip of beach, and the sea
      const coast = (out) => {
        pen.beginPath();
        for (let x = x0 - 80; x <= x1 + 80; x += 4) pen.lineTo(x, T.sea.z + T.sea.bay * Math.sin(x / 34) - out);
        pen.lineTo(x1 + 80, z1 + 200);
        pen.lineTo(x0 - 80, z1 + 200);
        pen.fill();
      };
      pen.fillStyle = '#efdcab';
      coast(T.DUNES);
      pen.fillStyle = '#7fa9b8';
      coast(0);
    }
    if (T.stream.length) line(T.stream, 5, '#7fa9b8');
    if (T.pond) {
      pen.fillStyle = '#7fa9b8';
      pen.beginPath();
      pen.arc(T.pond[0], T.pond[1], T.pond[2], 0, 7);
      pen.fill();
    }
    const thin = Math.max(0.9, (1.7 * dpr) / k);
    const way = [];
    for (let s = 0; s <= T.path.length; s += 3) {
      const p = T.path.at(s);
      way.push([p.x, p.z]);
    }
    way.push(way[0]);
    line(way, thin * 3, '#a78a58');
    line(way, thin * 2, '#f2dfb2');
    for (const l of T.logs) {
      const [a, b] = [Math.sin(l.turn) * thin * 3.4, Math.cos(l.turn) * thin * 3.4];
      line([[l.x - a, l.z - b], [l.x + a, l.z + b]], thin * 1.5, '#5b4030');
    }
    if (trail) for (let i = 1; i < trail.length; i++) line([trail[i - 1], trail[i]], thin * 0.9, GAIT[trail[i][2]] || GAIT.walk);
    for (const q of seen) {
      pen.fillStyle = '#b93f26';
      pen.strokeStyle = INK;
      pen.lineWidth = thin * 0.6;
      pen.beginPath();
      // what is a long way off is marked at the edge of the map
      pen.arc(Math.max(x0 + 4, Math.min(x1 - 4, q.x)), Math.max(z0 + 4, Math.min(z1 - 4, q.z)), thin * 2.1, 0, 7);
      pen.fill();
      pen.stroke();
    }
    const home = T.path.at(0);
    pen.fillStyle = INK;
    pen.fillRect(home.x - thin * 1.6, home.z - thin * 1.6, thin * 3.2, thin * 3.2);
    if (horse) {
      pen.save();
      pen.translate(horse.x, horse.z);
      pen.rotate(-horse.heading);
      pen.beginPath();
      const a = thin * 5;
      pen.moveTo(a, 0);
      pen.lineTo(-a * 0.75, a * 0.68);
      pen.lineTo(-a * 0.4, 0);
      pen.lineTo(-a * 0.75, -a * 0.68);
      pen.closePath();
      pen.fillStyle = '#b93f26';
      pen.fill();
      pen.strokeStyle = '#fdf6e6';
      pen.lineWidth = thin * 0.8;
      pen.stroke();
      pen.restore();
    }
  };
})();
