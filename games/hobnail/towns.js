// Hobnail: what stands in the towns and at the places of work, and who walks there. No page code (after places.js, land.js, life.js).
//
//   Hobnail.townPlan(id)      { things: [{ is, x, z, y, yaw }], boxes, pads, spots } of one town, in metres of the world
//   Hobnail.townThings()      everything that stands in all of them, for life.js
//   Hobnail.makeFolk(life)    those who walk: folk.all (id, x, y, z, yaw, gone, going), folk.step(dt, eye, others)
//
// A plan is a list of [piece, x, z, turn in degrees], from the middle of the town, x to the east and z to the south; at 0 a piece
// looks south. BOX says how much ground each piece takes, with what stands in front of it, and where people stop at it. Nothing may
// stand on a road, on another piece or in the water (tested), and people find their own way round what is there.
(() => {
  const H = (globalThis.Hobnail = globalThis.Hobnail || {}), { sin, cos, min, max, abs, hypot, floor, round, ceil, atan2, sqrt, PI } = Math, RAD = PI / 180;
  const dice = (s) => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /** [x0, z0, x1, z1] that nobody walks through, and where they stop. */
  const BOX = {
    terracea: { box: [-31.8, -17.6, 31.8, 5.9], spots: [[-24, 8], [-5, 8.4], [5, 8], [24, 8]] },
    moot: { box: [-19, -19, 19, 23], spots: [[-3, 25], [4, 26]] },
    depot: { box: [-20.5, -23, 20.5, 23], spots: [[-6, 25.5], [4, 25], [0, -25.5]] },
    market: { box: [-13.4, -13.4, 13.4, 13.4], round: 13.4, spots: [[0, 14.6], [12.6, -7.4], [-12.6, -7.4], [14.4, 3], [-9, 11.6]] },
    works: { box: [-37.5, -15.5, 31, 21], spots: [[-14, 23], [6, 23], [24, 23]] },
    windmill: { box: [-14, -7.5, 14.5, 10], spots: [[9.5, 12]] },
    beacon: { box: [-11.2, -11.2, 11.2, 11.2], round: 11.2, spots: [[0, 13]] },
    logs: { box: [-36.5, -21, 44, 21], spots: [[46, -4], [30, 23], [-20, 23]] },
    pier: { box: [-15.5, 0, 15.5, 97], spots: [], deck: true },
  };
  BOX.terraceb = BOX.terracea;

  // ------------------------------------------------------------------ the plans
  const A = 'terracea', B = 'terraceb', D = 'depot', M = 'moot', S = 'market', W = 'works', E = 'windmill', L = 'beacon', T = 'logs';
  /** On a ring round the middle, looking in: f degrees, 0 is north, 90 east. */
  const on = (is, f, r, out = 0) => [is, sin(f * RAD) * r, -cos(f * RAD) * r, out - f];
  const PLANS = {
    rimside: { people: 26, porters: 5, seed: 11, at: [[B, -66, -47, 0], [A, 2, -45, 0], [B, 71, -57, 0], [A, -84, 50, -152], [M, -10, 52, 180], [S, 42, 24, 0], [D, 122, 22, 0], [L, 196, 34, 90]] },
    coldharbour: { people: 20, porters: 4, seed: 23, at: [[A, -32, -76, 90], [B, 21, -76, -90], [B, 47, 62, -70], [A, -8, 74, 110], [D, -80, 12, 90], [D, 78, -20, 0], [L, 128, 118, 135]] },
    thaw: { people: 18, porters: 3, seed: 37, at: [[S, 0, 2, 0], [A, 0, -52, 0], [B, 58, 4, -90], [A, 6, 60, 180], [D, -84, -34, 60], [L, -128, 84, -120]] },
    clinker: { people: 22, porters: 6, seed: 41, at: [[W, 72, -66, 0], [W, -10, -108, 0], [A, -22, 88, 90], [B, 48, 92, -90], [B, -76, -42, 0], [M, 66, 14, -90], [D, -98, 46, 90], [L, -206, 22, -90]] },
    ledge: { people: 18, porters: 5, seed: 53, at: [[W, -26, -78, 0], [A, 54, 0, -150], [B, -34, 64, -138], [D, 62, 78, 30], [S, -4, -36, 0]] },
    rootfast: { people: 20, porters: 5, seed: 67, at: [[A, 64, -40, 0], [B, 52, 36, 180], [T, -64, 74, 0], [D, -84, -8, 0], [S, 2, 34, 0], [L, 196, 36, 90]] },
    bellows: {
      people: 70, porters: 12, seed: 71, piers: [0, 62], at: [
        [M, -6, 42, 180], [S, 50, 8, 0], [S, -46, 12, 0],
        on(A, 0, 91), on(B, 72, 90), on(A, 122, 90), on(B, 172, 92), on(A, 224, 90),
        ...[-13.5, 13.5, 60, 87, 114, 141, 168, 195, 222, 249, 275].map((f, i) => on(i % 2 ? A : B, f, 153)), ...[13, 31.5, 56, 75, 94].map((f, i) => on(i % 2 ? B : A, f, 214)),
        on(W, -22, 266), on(W, 1, 268), on(D, 112, 246), on(D, 131, 250), on(D, 153, 246), on(T, -98, 262),
        on(E, 64, 330, 60), on(E, 88, 332, 60), on(E, 118, 332, 60), on(E, 176, 334, 60), on(E, 204, 334, 60),
      ],
    },
    // the floor of the open mine: Graveyard Shift goes round, everything else keeps to the middle
    cut: { mine: true, people: 16, porters: 6, seed: 83, at: [on(D, 146, 139), on(A, 62, 136), on(B, 200, 136), on(W, 252, 137)] },
  };
  /** Wind engines out on the moor, along the road from the ferry. */
  const MOOR = [[-1080, 2560], [-760, 2790], [-420, 3010], [-560, 3260], [-60, 3480], [250, 3330], [330, 3730], [760, 3560], [980, 4180], [3060, 5150], [2760, 5420]];

  const middle = (id) => (id === 'cut' ? { id, name: 'The Cut', x: H.PLACES.mine.x, z: H.PLACES.mine.z, r: 172 } : H.PLACES.town(id));
  /** Where a pier begins: the last dry ground on the way from the town to where the boats come down. side: metres to the left of it. */
  function shore(t, side = 0) {
    const d = [t.port.x - t.x, t.port.z - t.z], l = hypot(...d), f = [d[0] / l, d[1] / l], o = [t.x + f[1] * side, t.z - f[0] * side]; let u = 0; while (u < l && H.Land.plain(o[0] + f[0] * u, o[1] + f[1] * u) > 2.4) u += 1;
    return { x: o[0] + f[0] * u, z: o[1] + f[1] * u, yaw: atan2(f[0], f[1]), f, berth: [o[0] + f[0] * (u + 146), o[1] + f[1] * (u + 146)] };
  }
  const plans = {};
  function townPlan(id) {
    if (plans[id]) return plans[id]; const P = PLANS[id], t = middle(id), Land = H.Land, things = [], boxes = [], spots = [], decks = [], piers = [];
    const put = (is, x, z, yaw, y) => {
      const b = BOX[is], c = cos(yaw), s = sin(yaw), at = (p) => [x + p[0] * c + p[1] * s, z - p[0] * s + p[1] * c], o = { is, x, z, yaw, y: y ?? Land.plain(x, z) }; things.push(o);
      boxes.push({ is, x, z, c, s, b, y: o.y, at: [[b.box[0], b.box[1]], [b.box[2], b.box[1]], [b.box[2], b.box[3]], [b.box[0], b.box[3]]].map(at) }); for (const p of b.spots) spots.push([...at(p), yaw]); return at;
    };
    for (const [is, x, z, a] of P.at) put(is, t.x + x, t.z + z, a * RAD);
    if (t.port) for (const side of P.piers || [0]) { const q = shore(t, side), at = put('pier', q.x, q.z, q.yaw, 0); piers.push(q); for (const p of [[-1.8, 34], [1.6, 60], [0.6, 77], [-6, 91]]) spots.push([...at(p), q.yaw]); decks.push({ ...q, c: cos(q.yaw), s: sin(q.yaw) }); }
    return (plans[id] = { id, town: t, things, boxes, spots, decks, piers, people: P.people, porters: P.porters, seed: P.seed });
  }
  /** Is this spot under a piece? more: metres of room round it. */
  const inBox = (q, x, z, more = 0) => { const dx = x - q.x, dz = z - q.z, a = dx * q.c - dz * q.s, b = dx * q.s + dz * q.c, r = q.b.box; return q.b.round ? hypot(dx, dz) < q.b.round + more : a > r[0] - more && a < r[2] + more && b > r[1] - more && b < r[3] + more; };
  /** The planks of a pier, where one may walk: past the crane, the hut and the crates. */
  const onDeck = (q, x, z) => { const dx = x - q.x, dz = z - q.z, a = dx * q.c - dz * q.s, b = dx * q.s + dz * q.c; return (b > -16 && b < 71 && abs(a) < 3.1) || (b >= 71 && b < 79 && abs(a) < 6.4) || (b >= 79 && b < 93.4 && a > -7.6 && a < -5.4) || (b > 90.6 && b < 94 && abs(a) < 13); };
  const ids = () => Object.keys(PLANS), all = () => ids().map(townPlan);
  const townThings = () => [...all().flatMap((p) => p.things.map((t) => ({ ...t, town: p.id }))), ...MOOR.map(([x, z], i) => ({ is: 'windmill', x, z, y: H.Land.at(x, z) - 1.2, yaw: 0.9 + sin(i * 5.1) * 0.12, town: 'moor' }))];

  // ------------------------------------------------------------------ who walks
  const CELL = 2, KIND = ['folk1', 'folk2', 'folk3', 'folk4', 'folk5'];
  /** The ground of a town in squares of 2 m: 0 closed, 1 free, more where one would rather not go. */
  function floorOf(p) {
    const L = H.Land, t = p.town, far = p.decks.length ? max(...p.decks.map((q) => hypot(q.x - t.x, q.z - t.z))) + 104 : t.r + 20, n = ceil(far / CELL) * 2, x0 = t.x - (n * CELL) / 2, z0 = t.z - (n * CELL) / 2, G = new Uint8Array(n * n), home = H.PLACES.home.truck, mine = p.id === 'cut' ? H.PLACES.mine : null;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL; if (hypot(x - t.x, z - t.z) > far) continue; const deck = p.decks.some((q) => onDeck(q, x, z)); if (deck) { G[j * n + i] = 1; continue; }
      const h = L.plain(x, z); if (h < 2.2 || p.boxes.some((q) => inBox(q, x, z, 0.9)) || (mine && hypot(x - t.x, z - t.z) > t.r) || (hypot(x - home[0], z - home[1]) < 13)) continue;
      if (abs(L.plain(x + 2, z) - L.plain(x - 2, z)) + abs(L.plain(x, z + 2) - L.plain(x, z - 2)) > 1.6) continue; const r = abs(L.road(x, z)); G[j * n + i] = r < (p.id === 'rimside' || mine ? 10 : 6) ? 5 : 1;
    }
    return { n, x0, z0, G, cell: (x, z) => { const i = floor((x - x0) / CELL), j = floor((z - z0) / CELL); return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; }, spot: (c) => [x0 + ((c % n) + 0.5) * CELL, z0 + (floor(c / n) + 0.5) * CELL] };
  }
  const NEXT = [[1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 3], [1, -1, 3], [-1, 1, 3], [-1, -1, 3]];
  /** How far every square is from one spot, going round what stands there. */
  function reach(F, c0) {
    const { n, G } = F, D = new Int32Array(n * n).fill(1e9), rows = [[c0]]; D[c0] = 0;
    for (let d = 0; d < rows.length; d++) { const Q = rows[d]; if (!Q) continue; for (const c of Q) { if (D[c] !== d) continue; const i = c % n, j = (c - i) / n; for (const [a, b, w] of NEXT) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= n || z >= n) continue; const e = z * n + x; if (!G[e] || (w === 3 && (!G[j * n + x] || !G[z * n + i]))) continue; const v = d + w * G[e]; if (v < D[e]) { D[e] = v; (rows[v] = rows[v] || []).push(e); } } } }
    return D;
  }
  /** Nearest open square to a spot, or -1. */
  function open(F, x, z) { const c = F.cell(x, z); if (c >= 0 && F.G[c]) return c; for (let r = 1; r < 5; r++) for (let k = 0; k < 16; k++) { const q = F.cell(x + sin(k * PI / 8) * r * CELL, z + cos(k * PI / 8) * r * CELL); if (q >= 0 && F.G[q]) return q; } return -1; }
  /** There and back again, each on the right-hand side: a closed way, and how long one half is. */
  function walkOf(F, D, from, side) {
    const { n } = F, P = [F.spot(from)]; let c = from; while (D[c] > 0) { const i = c % n, j = (c - i) / n; let b = -1, v = D[c]; for (const [a, e, w] of NEXT) { const x = i + a, z = j + e, q = z * n + x; if (x < 0 || z < 0 || x >= n || z >= n || !F.G[q] || (w === 3 && (!F.G[j * n + x] || !F.G[z * n + i]))) continue; if (D[q] < v) { v = D[q]; b = q; } } if (b < 0) return null; c = b; P.push(F.spot(c)); }
    if (P.length < 12) return null; const ok = (x, z) => { const q = F.cell(x, z); return q >= 0 && F.G[q]; };
    for (let k = 0; k < 14; k++) for (let i = 1; i < P.length - 1; i++) { const x = (P[i - 1][0] + P[i + 1][0]) / 2 * 0.7 + P[i][0] * 0.3, z = (P[i - 1][1] + P[i + 1][1]) / 2 * 0.7 + P[i][1] * 0.3; if (ok(x, z)) P[i] = [x, z]; }
    const way = (i) => { const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, off = (i, s) => { const [a, b] = way(i), x = P[i][0] - b * s, z = P[i][1] + a * s; return ok(x, z) ? [x, z] : P[i]; };
    const out = []; for (let i = 0; i < P.length; i++) out.push(off(i, side)); for (let i = P.length - 1; i >= 0; i--) out.push(off(i, -side)); const w = H.wayOf(out); w.half = w.near(...out[P.length - 1]); return w;
  }

  /** speed: metres a second; carry: what they are drawn as. */
  class Walker {
    constructor(o) { Object.assign(this, { u: 0, wait: 0, gone: 0, going: 0, dye: 0, size: 1 }, o); this.put(); }
    put() { const p = this.way.at(this.u); this.x = p.x; this.z = p.z; this.yaw = this.turn = p.yaw; this.y = this.floor(p.x, p.z); }
    floor(x, z) { for (const q of this.decks || []) if (onDeck(q, x, z)) return max(2.6, H.Land.at(x, z)); return this.path ? H.Land.foot(x, z, 0.3) : max(H.Land.at(x, z), 0.2); }
    step(dt, others, near) {
      const L = this.way.L; let go = this.speed; if (this.wait > 0) { this.wait -= dt; go = 0; }
      if (near) for (const o of others) { // whoever stands in the way, and whatever comes along the road
        const dx = o.x - this.x, dz = o.z - this.z, l = hypot(dx, dz); if (o.fast) { if (l > 70 || o.fast < 1) continue; const a = this.way.at(this.u + 3.5), r = abs(H.Land.road(a.x, a.z)); if (r < o.wide && abs(H.Land.road(this.x, this.z)) >= o.wide - 0.4) go = 0; } else if (l < 2.6 + this.size && l > 0.01) { const f = (dx * sin(this.yaw) + dz * cos(this.yaw)) / l; if (f > 0.1) { go = 0; this.look = atan2(dx, dz); } }
      }
      this.going += (go / this.speed - this.going) * min(1, dt * 5); const d = go * dt, was = this.u; this.u += d; this.gone += d;
      if (this.half) for (const s of [0, this.half]) { const a = (((was - s) % L) + L) % L, b = (((this.u - s) % L) + L) % L; if (b < a && d > 0) { this.wait = 3 + ((this.seed * 97 + floor(this.gone)) % 17); this.turn = this.yaw; } }
      if (go || near) { const p = this.way.at(this.u); this.x = p.x; this.z = p.z; const want = go ? p.yaw : this.look ?? this.yaw, e = atan2(sin(want - this.yaw), cos(want - this.yaw)); this.yaw += e * min(1, dt * 6); if (go) this.look = undefined; if (near) this.y = this.floor(p.x, p.z); }
    }
  }
  function makeFolk() {
    const all = [], add = (o) => { all.push(new Walker({ seed: all.length + 1, ...o })); };
    for (const p of ids().map(townPlan)) {
      const F = floorOf(p), rnd = dice(p.seed), spots = p.spots.map((s) => [open(F, s[0], s[1]), s]).filter((s) => s[0] >= 0), D = new Map(), field = (i) => { if (!D.has(i)) D.set(i, reach(F, spots[i][0])); return D.get(i); }, quay = spots.map((s, i) => i).filter((i) => p.decks.some((q) => onDeck(q, spots[i][1][0], spots[i][1][1]))), goals = Array.from({ length: min(spots.length, 12) }, (_, k) => floor(((k + 0.5) / min(spots.length, 12)) * spots.length)).concat(quay.slice(0, 4));
      let made = 0, tries = 0; const many = p.people + p.porters; while (made < many && tries++ < many * 8) {
        const b = goals[floor(rnd() * goals.length)], a = floor(rnd() * spots.length), porter = made >= p.people; if (a === b) continue; const DD = field(b); if (DD[spots[a][0]] > (porter || quay.includes(b) ? 620 : 320)) continue; const w = walkOf(F, DD, spots[a][0], porter ? 1.5 : 0.9); if (!w) continue; made++;
        const k = porter ? 'porter' : p.id === 'cut' ? ['folk2', 'folk2', 'folk3'][made % 3] : KIND[floor(rnd() * 5)]; add({ id: k, way: w, half: w.half, u: rnd() * w.L, speed: porter ? 1.5 : 1.0 + rnd() * 0.45, dye: rnd(), size: porter ? 1 : 0.92 + rnd() * 0.14, decks: p.decks, town: p.id });
      }
      p.F = F;
    }
    // on the roads: carriers in a row behind somebody with a lantern, and those who change the bulbs
    const row = (id, a, b, from, list) => { const way = H.lane(id, a, b, 5.7, 5); let u = from * way.L; for (const [k, gap] of list) { add({ id: k, way, u, speed: k === 'longjohn' ? 2.1 : 1.25, dye: ((u * 0.37) % 1 + 1) % 1, path: true, town: id }); u -= gap; } };
    const train = [['folk4', 4.5], ['porter', 4.6], ['porter', 4.6], ['porter', 4.6], ['folk5', 3]];
    row('west', 260, 1500, 0.1, train); row('west', 260, 1500, 0.55, train.slice(1)); row('moor', 300, 2300, 0.2, train); row('moor', 300, 2300, 0.7, [['folk4', 3], ['folk1', 2.4], ['folk3', 2]]); row('moor', 2400, 4300, 0.3, train); row('cold', 300, 1800, 0.35, train); row('cold', 1900, 3500, 0.15, [...train, ['porter', 4.4]]); row('gorge', 420, 1900, 0.4, train); row('pass', 300, 1900, 0.6, train);
    for (const [id, a, b, f] of [['west', 300, 1900, 0.33], ['moor', 700, 3400, 0.5], ['moor', 700, 3400, 0.05], ['cold', 500, 3000, 0.62], ['gorge', 450, 2100, 0.8], ['pass', 350, 1700, 0.2]]) row(id, a, b, f, [['longjohn', 1]]);
    /** eye: only who is within 900 m of it is worked out in full. others: [{ x, z }] stands in the way, { x, z, fast, wide } drives. */
    return { all, step(dt, eye, others = []) { for (const w of all) { const d = hypot(w.x - eye[0], w.z - eye[2]); w.far = d; w.step(dt, others, d < 420); } } };
  }
  Object.assign(H, { townPlan, townThings, makeFolk, inBox, onDeck, TOWNS: ids, MOOR });
})();
