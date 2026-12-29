// Every sticker, screen and carving of the kit, painted into one picture. The letters are made up here: strokes on a
// small grid, thrown with a fixed seed, so they are nobody else's runes.
(() => {
  const SIZE = 2048;
  // left, top, width, height in pixels
  const CELLS = {
    key: [0, 0, 1024, 128], hazard: [0, 128, 1024, 128], hazard4: [0, 128, 512, 128], hazard2: [0, 128, 256, 128], runes: [1024, 0, 512, 256], number: [1536, 0, 256, 256], arrow: [1792, 0, 256, 256],
    stele: [0, 256, 512, 1024], knot: [512, 256, 512, 512], timer: [1024, 256, 512, 256], bars: [1536, 256, 512, 256], radar: [512, 768, 512, 384],
    crate: [1024, 512, 512, 448], tankard: [1536, 512, 256, 256], bolt: [1792, 512, 256, 256], flame: [1536, 768, 256, 256],
  };
  const INK = '#1d1c22', WHITE = '#fbfbf8', RED = '#fd1702', ORANGE = '#fc5a08', YELLOW = '#fcee03';

  /** One letter: a post or two and a few slanted strokes, as a list of lines on a 2 by 4 grid. */
  function rune(n) {
    let s = n * 7919 + 13; const r = (k) => (s = (s * 16807) % 2147483647) % k;
    const x = r(3), out = [[x, 0, x, 4]];
    for (let i = 0, k = 2 + r(2); i < k; i++) { const y = r(4), to = x === 1 ? r(2) * 2 : 2 - x; out.push([x, y, to, Math.min(4, y + 1 + r(2)) * (r(2) ? 1 : 1)]); if (r(3) === 0) out.push([to, y, x, y + 1]); }
    return out;
  }
  function write(g, n, x, y, w, h, wide, colour) {
    g.strokeStyle = colour; g.lineWidth = wide; g.lineCap = 'square'; g.lineJoin = 'miter'; g.beginPath();
    for (const [a, b, c, d] of rune(n)) { g.moveTo(x + (a / 2) * w, y + (b / 4) * h); g.lineTo(x + (c / 2) * w, y + (d / 4) * h); }
    g.stroke();
  }
  const poly = (g, pts, fill, line, wide = 8) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = wide; g.stroke(); } };

  const PAINT = {
    key(g, w, h) { // square waves that hook into each other
      g.fillStyle = '#f0a08e'; g.fillRect(0, 0, w, h); g.fillStyle = '#8a2a20'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
      g.strokeStyle = '#8a2a20'; g.lineWidth = 13; g.lineJoin = 'miter'; g.beginPath();
      const u = 128;
      for (let x = 0; x < w; x += u) { g.moveTo(x, h - 24); g.lineTo(x + 12, h - 24); g.lineTo(x + 12, 26); g.lineTo(x + u - 26, 26); g.lineTo(x + u - 26, h - 50); g.lineTo(x + 58, h - 50); g.lineTo(x + 58, 60); g.moveTo(x + 12, h - 24); g.lineTo(x + u, h - 24); }
      g.stroke();
    },
    hazard(g, w, h) { g.fillStyle = '#f7c21c'; g.fillRect(0, 0, w, h); g.fillStyle = INK; for (let x = -h; x < w + h; x += 128) poly(g, [[x, h], [x + 64, h], [x + 64 + h, 0], [x + h, 0]], INK); },
    runes(g, w, h) { for (let i = 0; i < 4; i++) write(g, i * 3 + 5, 44 + i * 118, 44, 70, h - 88, 21, WHITE); },
    number(g, w, h) { g.fillStyle = WHITE; g.beginPath(); g.arc(w / 2, h / 2, 118, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = INK; g.stroke(); write(g, 21, 58, 62, 52, 132, 21, RED); write(g, 8, 146, 62, 52, 132, 21, RED); },
    arrow(g) { poly(g, [[128, 24], [222, 124], [164, 124], [164, 228], [92, 228], [92, 124], [34, 124]], RED, INK, 10); },
    stele(g, w, h) { // a dwarf's helmet over seven lines of small print
      g.strokeStyle = WHITE; g.lineWidth = 17; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.arc(256, 206, 104, Math.PI, 0); g.lineTo(360, 268); g.lineTo(152, 268); g.closePath(); g.moveTo(186, 214); g.lineTo(326, 214); g.stroke();
      g.beginPath(); g.moveTo(152, 170); g.bezierCurveTo(70, 176, 52, 120, 62, 58); g.moveTo(360, 170); g.bezierCurveTo(442, 176, 460, 120, 450, 58); g.stroke();
      for (let r = 0; r < 6; r++) for (let i = 0; i < 5; i++) if (r * 5 + i !== 28) write(g, r * 5 + i + 3, 74 + i * 78, 336 + r * 108, 44, 74, 13, WHITE);
    },
    knot(g, w) { // one cord round eight loops, over and under
      g.translate(w / 2, w / 2);
      const at = (t) => { const r = 156 + 62 * Math.cos((t * 8) / 3); return [Math.cos(t) * r, Math.sin(t) * r]; }, N = 960, full = Math.PI * 6;
      const run = (a, b, wide, colour) => { g.beginPath(); for (let i = 0; i <= 12; i++) { const [x, y] = at(a + ((b - a) * i) / 12); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineWidth = wide; g.strokeStyle = colour; g.stroke(); };
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k < 48; k++) { if (k % 2 !== pass) continue; const a = (k / 48) * full - 0.06, b = ((k + 1) / 48) * full + 0.06; g.lineCap = 'butt'; run(a, b, 58, INK); g.lineCap = 'round'; run(a - 0.03, b + 0.03, 38, '#ffc021'); }
    },
    timer(g, w, h) { g.fillStyle = '#2a0608'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) write(g, i * 5 + 2, 52 + i * 112 + (i > 1 ? 22 : 0), 58, 62, 140, 20, '#ff4a2a'); g.fillStyle = '#ff4a2a'; g.fillRect(262, 92, 20, 20); g.fillRect(262, 150, 20, 20); },
    bars(g, w, h) { g.fillStyle = '#0b1a3a'; g.fillRect(0, 0, w, h); [0.4, 0.72, 0.55, 0.9, 0.35, 0.62, 0.8].forEach((v, i) => { g.fillStyle = i === 3 ? ORANGE : i % 2 ? YELLOW : '#4fd8f4'; g.fillRect(34 + i * 65, h - 26 - v * 190, 42, v * 190); }); g.fillStyle = WHITE; g.fillRect(24, h - 26, w - 48, 6); },
    radar(g, w, h) {
      g.fillStyle = '#0b1a3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4fd8f4'; g.lineWidth = 7;
      for (const r of [60, 120, 176]) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w / 2, h - 8); g.moveTo(66, h / 2); g.lineTo(w - 66, h / 2); g.stroke();
      g.fillStyle = 'rgba(79,216,244,.45)'; g.beginPath(); g.moveTo(w / 2, h / 2); g.arc(w / 2, h / 2, 176, -1.5, -0.75); g.fill();
      for (const [x, y, r, c] of [[330, 110, 17, YELLOW], [190, 246, 13, YELLOW], [214, 120, 11, ORANGE], [350, 262, 22, YELLOW]]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    },
    crate(g, w, h) { // a pick across a hammer, and two letters
      g.save(); g.translate(w / 2, 168); g.lineCap = 'round';
      for (const s of [1, -1]) { g.save(); g.rotate(s * 0.72); g.strokeStyle = INK; g.lineWidth = 24; g.beginPath(); g.moveTo(0, 140); g.lineTo(0, -104); g.stroke(); if (s > 0) { g.lineWidth = 30; g.beginPath(); g.moveTo(-92, -70); g.quadraticCurveTo(0, -146, 92, -70); g.stroke(); } else { g.fillStyle = INK; g.fillRect(-66, -138, 132, 62); } g.restore(); }
      g.restore(); for (let i = 0; i < 3; i++) write(g, i * 4 + 11, 136 + i * 92, 336, 52, 84, 17, RED);
    },
    tankard(g) { poly(g, [[62, 74], [174, 74], [166, 226], [70, 226]], WHITE, INK, 13); g.lineWidth = 15; g.strokeStyle = INK; g.beginPath(); g.arc(178, 142, 40, -1.4, 1.5); g.stroke(); g.fillStyle = WHITE; for (const [x, y, r] of [[76, 64, 27], [118, 52, 33], [160, 64, 27]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.lineWidth = 11; g.beginPath(); g.arc(76, 64, 27, 2.4, 5.2); g.stroke(); g.beginPath(); g.arc(118, 52, 33, 3.6, 5.9); g.stroke(); g.beginPath(); g.arc(160, 64, 27, 4.4, 7); g.stroke(); },
    bolt(g) { poly(g, [[150, 16], [52, 146], [118, 146], [96, 240], [206, 100], [138, 100]], YELLOW, INK, 13); },
    flame(g) { g.beginPath(); g.moveTo(128, 20); g.bezierCurveTo(214, 104, 214, 232, 128, 236); g.bezierCurveTo(42, 232, 40, 144, 92, 100); g.bezierCurveTo(96, 136, 120, 136, 120, 100); g.bezierCurveTo(122, 70, 112, 48, 128, 20); g.closePath(); g.fillStyle = YELLOW; g.fill(); g.strokeStyle = INK; g.lineWidth = 11; g.stroke(); },
  };

  function paint() {
    const c = document.createElement('canvas'); c.width = c.height = SIZE;
    const g = c.getContext('2d');
    for (const [id, [x, y, w, h]] of Object.entries(CELLS)) { if (!PAINT[id]) continue; // a piece of its neighbour
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); PAINT[id](g, w, h); g.restore(); }
    return c;
  }
  // as [left, bottom, width, height], 0 to 1, pulled in a little so that neighbours never bleed in
  const uv = Object.fromEntries(Object.entries(CELLS).map(([k, [x, y, w, h]]) => [k, [(x + 1.5) / SIZE, 1 - (y + h - 1.5) / SIZE, (w - 3) / SIZE, (h - 3) / SIZE]]));
  window.DwarfAtlas = { paint, uv, PAINT, CELLS };
})();
