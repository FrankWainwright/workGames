# What works in the forest: the Ropewalk, a tram in three pieces that hangs from a cable between trees of 175 m and brings
# logs down. The cable goes through the model at y = 0, so the game only has to know where the cable is. And the Dawdle, a boat
# that hangs by four arms from a bough and goes along it hand over hand; the middle of the bough goes through it at y = 0.
import math

import numpy as np

import folk
import homes
import organs
from castings import Forge, LineString, Polygon, V, X, Y, Z, about, biggest, brick, cast, curve, ellipsoid, front, groove, lofted, mirrored, plan, pockets, prism, ribs, side, sink, span, union, unit


def ropewalk():
    t = Forge('ropewalk', 'Ropewalk', 27, kind='strung', floats=True, about='A tram that hangs from a cable bolted to the trees. A crew lives in it and never comes down')
    G, K, O, L, B = 'bottle', 'dark iron', 'signal', 'cream', 'brass'
    LEN, GAP = 15.0, 4.2  # one piece, and the bellows between two
    pitch = LEN + GAP
    # the two pivots: each stands in the middle of the bellows, right under the cable
    fore = t.hinge('fore car', (0, 0, pitch / 2), Y, -32, 32, t.hinge('fore lift', (0, 0, pitch / 2), X, -14, 14))
    aft = t.hinge('aft car', (0, 0, -pitch / 2), Y, -32, 32, t.hinge('aft lift', (0, 0, -pitch / 2), X, -14, 14))

    def car(b, z0, colour, kind):
        H = LEN / 2
        nose = 1 if kind == 'fore' else -1 if kind == 'aft' else 0
        # ------------------------------------------------------------ the hull: a keel, a fat belly, shoulders that lean in
        rows = []
        for z in np.linspace(-H, H, 17):
            out = max(0.0, (z * nose - H * 0.15) / (H * 0.85)) if nose else 0.0  # how far into the round end
            w = 4.7 * math.sqrt(max(0.05, 1 - (out * 0.93) ** 2.6))
            lift = 3.4 * out ** 2.2
            rows.append((z0 + z, [(0.15, -19.4 + lift), (w * 0.34, -19.1 + lift), (w * 0.8, -17.2 + lift * 0.7), (w, -14.6 + lift * 0.3), (w * 0.96, -11.9), (w * 0.78, -9.7), (0.15, -9.5)]))
        t.put(lofted(ribs(rows)), front(), colour, b, 'hulls', 'hull', crease=24)
        for k in np.linspace(-H + 0.7, H - (5.4 if nose > 0 else 0.7), 5 if nose <= 0 else 4) if nose >= 0 else np.linspace(-H + 5.4, H - 0.7, 4):  # bent ribs outside, like the frames of a boat
            rib = curve([(4.95, -9.3, 1), (5.25, -12.0), (5.3, -14.8), (4.2, -17.6), (1.7, -19.7), (0.0, -20.0, 1), (0.0, -19.3, 1), (1.6, -19.0), (3.75, -17.1), (4.65, -14.7), (4.6, -12.0), (4.2, -9.3, 1)])
            for s in (1, -1):
                t.put(cast(rib, 0.17, ((0, 0.7), (0.08, 1))), (np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float), V(0, 0, z0 + k)), K, b, 'frames', 'metal')
        # ------------------------------------------------------------ the roof: a wide hat that throws the rain off
        rows = []
        for z in np.linspace(-H - 0.6, H + 0.6, 13):
            out = max(0.0, (z * nose - H * 0.1) / (H * 0.95)) if nose else 0.0
            w = 6.3 * math.sqrt(max(0.06, 1 - min(1, out * 0.94) ** 2.4))
            rows.append((z0 + z, [(0.15, -9.6), (w * 0.8, -9.7), (w, -10.0), (w * 1.0, -9.6), (w * 0.72, -7.9), (w * 0.36, -6.5), (0.15, -6.1)]))
        t.put(lofted(ribs(rows)), front(), 'dark copper', b, 'roofs', 'hull', crease=24)
        t.metal('ridges', O, b).cube((0, -6.0, z0 - nose * 1.2), (0.32, 0.26, H - 1.4))
        # ------------------------------------------------------------ rows of lit windows, and a band of paint under them
        n = 5 if not nose else 3
        for i in range(n):
            z = z0 + (i - (n - 1) / 2) * 2.5 - nose * 2.4
            for s in (1, -1):
                R = about(Y, 90 * s) @ about(X, 6)
                t.windows((4.72 * s, -12.7, z), 1.7, 1.5, R, b)
                t.metal('window frames', L, b).cube((4.66 * s, -12.7, z), (0.05, 0.92, 1.02), about(Z, 6 * s))
        # ------------------------------------------------------------ the hangers: two hooks of steel from the roof up round the cable, each with two wheels on it
        for q in (-H * 0.55, H * 0.55):
            hook = curve([(-0.7, -7.0, 1), (0.9, -6.9, 1), (2.6, -4.4), (2.9, -1.0), (2.2, 1.9), (0.5, 2.9), (-0.9, 2.5, 1), (-0.8, 1.5, 1), (0.5, 1.7), (1.35, 0.9), (1.7, -1.2), (1.2, -3.8), (0.0, -5.4)])
            m = cast(hook, 0.42, ((0, 0.6), (0.18, 1)))
            m = sink(m, pockets(hook.buffer(-0.28), [[(1.2, -3), (3.4, -3.4)], [(1.4, 0.4), (3.2, 1.0)]], 0.3, 0.12, 0.12), 0.42, 0.14, 0.05)
            t.put(m, front((0, 0, z0 + q)), O, b, 'hooks', 'paint', crease=30)
            for e in (-1.5, 1.5):  # bullwheels that run on the cable
                c = V(0, 1.15, z0 + q + e)
                w = t.spin(f'wheel {len([j for j in t.move if j.startswith("wheel")]) + 1}', c, X, 1, b)
                t.metal('sheaves', K, w).lathe([[0.3, -0.36], [1.24, -0.36], [1.24, -0.24], [1.0, -0.06], [1.0, 0.06], [1.24, 0.24], [1.24, 0.36], [0.3, 0.36]], c, X, 22)
                t.metal('sheave hubs', B, w).lathe([[0, -0.46], [0.34, -0.46], [0.34, 0.46], [0, 0.46]], c, X, 12)
                for a in range(5):
                    t.metal('spokes', O, w).cube(c + about(X, a * 72) @ V(0, 0.62, 0), (0.3, 0.34, 0.09), about(X, a * 72))
            t.metal('yokes', K, b).cube((-0.72, 1.7, z0 + q), (0.14, 0.34, 2.2)).cube((0.62, 1.9, z0 + q), (0.14, 0.34, 2.2))
        # ------------------------------------------------------------ a gallery along each side, with doors and lamps
        for s in (1, -1):
            a, e = z0 - H + (4.5 if nose < 0 else 0.3), z0 + H - (4.5 if nose > 0 else 0.3)
            t.metal('galleries', K, b).cube((5.75 * s, -16.0, (a + e) / 2), (0.8, 0.07, (e - a) / 2))
            t.rail([V(6.5 * s, -15.93, a), V(6.5 * s, -15.93, e)], 1.05, b, B, 2.2, 0.035)
            for z in np.linspace(a + 1, e - 1, 4):
                t.metal('brackets', K, b).bar((4.0 * s, -17.9, z), (6.4 * s, -16.05, z), 0.09, 0, 6)
            t.tray('doors', 'pane', 'deep cobalt', b).cube((4.95 * s, -14.75, z0 - nose * 2 + 1.2 * s), (0.06, 1.1, 0.6), about(Z, 3 * s))
            t.lamp((5.3 * s, -13.1, z0 - nose * 2 + 1.2 * s), X * s, 0.24, 'glow', b)
            t.lamp((6.2 * s, -10.2, z0 + H * 0.8), -Y, 0.2, 'glow', b)
            t.lamp((6.2 * s, -10.2, z0 - H * 0.8), -Y, 0.2, 'glow', b)

    car('base', 0, G, 'mid')
    car(fore, pitch, G, 'fore')
    car(aft, -pitch, 'teal', 'aft')
    # ------------------------------------------------------------ bellows: rings that slide over one another where it bends
    for s, b in ((1, fore), (-1, aft)):
        for i in range(5):
            z = s * (LEN / 2 + 0.35 + i * (GAP - 0.7) / 4)
            r = 1.0 if i % 2 else 0.9
            ring = [(0.1, -18.2 * 1.0 + 1.2), (2.4 * r, -17.0), (4.0 * r, -14.6), (3.8 * r, -11.6), (2.6 * r, -10.0), (0.1, -9.9)]
            t.put(lofted(ribs([(z - 0.3, ring), (z + 0.3, ring)])), front(), 'coal', 'base' if i < 2 else b, 'bellows', 'hull', crease=20)
        t.metal('pivots', B, 'base').lathe([[0, -0.5], [1.1, -0.5], [1.3, -0.2], [1.3, 0.2], [1.1, 0.5], [0, 0.5]], (0, -9.2, s * pitch / 2), Y, 18)
    # ------------------------------------------------------------ the driver's glass, high in the nose, and two big lamps under it
    zf = pitch + LEN / 2
    pts = [V(math.sin(math.radians(a)) * (4.5 if y > -13 else 4.35), y, zf - 4.6 + math.cos(math.radians(a)) * (4.7 if y > -13 else 5.3)) for y in (-14.2, -10.4) for a in (-80, -48, -16, 16, 48, 80)]
    t.canopy(pts, fore, L, 0.13, lambda n, m: abs(n[1]) > 0.8 or n[2] < -0.5, G, glass='dark')
    for s in (1, -1):
        t.metal('lamp cans', B, fore).bar((1.7 * s, -15.7, zf - 1.7), (1.8 * s, -15.9, zf - 0.2), 0.78, 0.1, 18)
        t.lamp((1.82 * s, -15.93, zf - 0.12), V(0.05 * s, -0.13, 1), 0.66, 'glow', fore)
    t.put(cast(curve([(-0.4, -20.4, 1), (0.5, -20.6), (3.6, -17.6), (4.6, -14.4, 1), (3.9, -14.6, 1), (3.0, -17.0), (0.4, -19.6, 1)]), 0.3, ((0, 0.6), (0.14, 1))), side((0, 0, zf - 3.4)), O, fore, 'chins', 'paint')
    # ------------------------------------------------------------ on the roofs: stoves, a water tank, a radio mast, washing
    for i, (x, z, b, h) in enumerate(((2.6, 3.6, 'base', 4.2), (-2.9, -3.0, 'base', 3.4), (2.6, -pitch - 2.0, aft, 4.8))):
        t.metal('stove pipes', K, b).bar((x, -8.6, z), (x, -8.6 + h, z), 0.3, 0.03, 10).lathe([[0, 0.7], [0.62, 0.3], [0.62, 0.18], [0.3, 0.18]], (x, -8.7 + h, z), Y, 12)
    t.metal('tanks', 'copper', aft).bar((-2.9, -6.7, -pitch - 3.6), (-2.9, -6.7, -pitch + 1.4), 1.15, 0.2, 18)
    t.metal('masts', K, fore).bar((-2.6, -8.0, pitch - 2.6), (-2.6, 5.4, pitch - 3.2), 0.1, 0.02, 6).bar((-3.5, 2.6, pitch - 3.0), (-1.7, 2.6, pitch - 3.0), 0.05, 0, 5).bar((-3.2, 3.9, pitch - 3.1), (-2.0, 3.9, pitch - 3.1), 0.05, 0, 5)
    t.lamp((-2.6, 5.6, pitch - 3.2), Y, 0.18, 'signal', fore)
    # ------------------------------------------------------------ underneath: tongs that open, each half with its own ram, and the log they bring down
    for q, z in enumerate((-5.6, 5.6)):
        for s in (1, -1):
            j = t.hinge(f'tong {"back" if q == 0 else "front"} {"left" if s > 0 else "right"}', (1.0 * s, -20.4, z), Z, -4 if s > 0 else -40, 40 if s > 0 else 4)
            jaw = curve([(0.5, -19.9, 1), (1.4, -19.8, 1), (3.4, -21.8), (3.5, -24.4), (1.8, -26.6), (0.25, -26.9, 1), (0.5, -26.2, 1), (2.0, -25.4), (2.6, -23.8), (2.3, -22.2), (0.9, -21.0, 1)])
            t.put(cast(jaw, 0.34, ((0, 0.6), (0.14, 1))), (np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float), V(0, 0, z)), O, j, 'tongs', 'paint', crease=30)
            t.pin((1.0 * s, -20.4, z), Z, 0.42, 0.62, 'base', K)
            t.piston('base', (3.5 * s, -18.4, z), j, (3.1 * s, -21.6, z), 0.2, near=(1.0 * s, -20.4, z))
        t.metal('tong blocks', K).cube((0, -19.9, z), (1.7, 0.75, 0.7))
    for n_, (x, y, r) in enumerate(((-1.02, -24.7, 1.0), (1.02, -24.75, 0.98), (0.0, -23.0, 0.96))):
        trunk_(t, t.load(f'log {n_ + 1}', (x, y, 0), 'log'), (x + 0.08, y + 0.05, -11.2), (x - 0.08, y - 0.05, 11.2), r, 4 + n_)
    # a rope ladder, for whoever has to get at the tongs
    t.ladder((5.9, -23.0, -9.0), (5.9, -16.6, -9.0), X, 0.6, 'base', B, 0.45)
    t.seat('gallery', (5.75, -15.6, 0.0))
    t.seat('roof', (0.9, -5.4, 0.6))
    t.seat('nose', (5.75, -15.6, pitch - 3.0), fore)
    return t


def moss(t, bone, spots, seed, long=(0.8, 3.2), r=0.16, colours=(('#7c8655', 0.45), ('#66745a', 0.35), ('#98985c', 0.2)), sway=0.12):
    """Beards of moss that hang from a machine nobody has washed for a hundred years: a tapering tuft at each spot."""
    rng = np.random.default_rng(seed)
    names, odds = [c for c, _ in colours], [o for _, o in colours]
    for p in spots:
        L = rng.uniform(*long) * rng.uniform(0.6, 1)
        way = unit(V(rng.normal() * sway, -1, rng.normal() * sway))
        t.tray('moss', 'plain', names[rng.choice(len(names), p=odds)], bone).lathe([[0, -r * 0.8], [r, 0], [r * 0.8, L * 0.45], [0, L]], np.asarray(p, float), way, 4)


def dawdle():
    t = Forge('dawdle', 'Dawdle', 45, kind='clings', floats=True, about='It hangs from the great boughs by four arms and takes a minute over every reach. The crew lives on its belly and grows beans there')
    H_, B_, K, M_, S_ = 'hull red', 'bone', 'dark iron', 'moss', 'slate blue'
    rng = np.random.default_rng(5)
    FLOOR = -30.0
    # ------------------------------------------------------------ the hull: a boat like half a pod, slung low, with a tall prow
    def width(z):
        return 5.7 * max(0.0, 1 - abs((z + 0.6) / 15.9) ** 2.5) ** 0.5

    def keel(z):
        return FLOOR - 6.2 + (5.4 * ((z + 1.5) / 16.6) ** 2 if z > -1.5 else 4.2 * ((z + 1.5) / 14.5) ** 2)

    def sheer(z):
        return FLOOR + 1.0 + (2.8 * max(0, (z - 4) / 11.2) ** 2.2 if z > 0 else 0.9 * (z / 15) ** 2)

    zs = np.concatenate([np.linspace(-15.7, -12, 5), np.linspace(-10, 10, 9), np.linspace(12, 14.95, 5)])
    rows = []
    for z in zs:
        w, k = max(width(z), 0.35), keel(z)
        h = FLOOR - k
        rows.append((z, [(0.06, k), (w * 0.4, k + h * 0.05), (w * 0.76, k + h * 0.26), (w * 0.97, k + h * 0.62), (w, FLOOR - 0.02), (0.06, FLOOR)]))
    t.put(lofted(ribs(rows)), front(), H_, name='hulls', mat='hull', crease=26)
    # planks that lap over one another, the way boats are built: three dark strakes proud of the side
    for f, wide in ((0.3, 0.26), (0.62, 0.3), (0.93, 0.34)):
        for s in (1, -1):
            P = []
            for z in np.linspace(-14.9, 14.3, 24):
                w, k = max(width(z), 0.35), keel(z)
                h = FLOOR - k
                x = np.interp(f, [0.05, 0.26, 0.62, 1], [0.4, 0.76, 0.97, 1]) * w
                P.append(V(s * (x + 0.05), k + h * f, z))
            t.metal('strakes', K).pipe(P, wide * 0.5, 5, curve=False)
    # the side above the deck, with its rim
    for s in (1, -1):
        up, lo = [], []
        for z in np.linspace(-15.2, 14.6, 26):
            w = max(width(z), 0.3)
            lo.append(V(s * w, FLOOR - 0.1, z)); up.append(V(s * (w + 0.35 + 0.5 * max(0, (z - 6) / 9)), sheer(z), z))
        q = t.tray('bulwarks', 'hull', B_)
        for a, b, c, d in zip(lo, lo[1:], up[1:], up):
            n = unit(np.cross(b - a, d - a))
            n = n if n[0] * s > 0 else -n
            q._flat([([a, b, c, d], n), ([a - n * 0.16, b - n * 0.16, c - n * 0.16, d - n * 0.16], -n)])
        t.metal('rims', K).pipe(up, 0.2, 6, curve=False)
        moss(t, 'base', [up[i] + V(s * 0.1, -0.05, rng.uniform(-0.5, 0.5)) for i in range(1, 25) for _ in range(2)], 7 + s, (0.8, 3.4), 0.3)
        for z in np.arange(-11, 12, 2.0):
            moss(t, 'base', [V(s * width(z) * 0.8 + rng.normal() * 0.2, keel(z) + (FLOOR - keel(z)) * 0.3, z + rng.normal() * 0.3) for _ in range(3)], int(z * 7 + 200 + s), (1.0, 4.6), 0.34)
    moss(t, 'base', [V(rng.uniform(-1.6, 1.6), keel(z) + 0.3, z) for z in np.linspace(-11, 12, 34)], 31, (1.2, 5.5), 0.36)
    # a stem that curls over at the prow, like the scroll of a fiddle
    stem = curve([(12.2, -33.6, 1), (14.4, -31.9), (15.9, -29.4), (16.5, -26.6), (15.9, -24.7), (14.6, -24.3), (13.9, -25.2), (14.6, -26.0, 1), (15.1, -25.6), (15.3, -26.6), (14.7, -28.7), (13.4, -30.6), (11.6, -32.4, 1)])
    t.put(cast(stem, 0.42, ((0, 0.6), (0.2, 1))), side(), B_, name='stems')
    # portholes of the hold, and lamps under the keel
    for z in (-9, -5.6, -2.2, 1.2, 4.6, 8):
        for s in (1, -1):
            w, k = width(z), keel(z)
            p, n = V(s * w * 0.985, k + (FLOOR - k) * 0.74, z), unit(V(s, -0.16, 0))
            t.metal('porthole rims', 'brass').hoop(p, n, 0.56, 0.12, 14, 6)
            t.light('portholes', 'glow', 'base', False).lathe([[0, 0.05], [0.5, 0.05], [0.5, 0]], p, n, 12)
    # ------------------------------------------------------------ on the belly: a home, a winch, beds of beans, a line of washing
    homes.home(t, 'base', (0, FLOOR, 1.0), (2.9, 1.8, 3.4), 'cream', 'moss', about(Y, 0), seed=41, foot=0.0, floors=1)
    t.metal('winch posts', K).cube((1.5, FLOOR + 1.2, -8.6), (0.16, 1.2, 0.7)).cube((-1.5, FLOOR + 1.2, -8.6), (0.16, 1.2, 0.7))
    dr = t.spin('drum', (0, FLOOR + 1.7, -8.6), X, 0)
    t.metal('drums', 'iron', dr).lathe([[1.25, -1.35], [1.25, -1.2], [0.85, -1.1], [0.85, 1.1], [1.25, 1.2], [1.25, 1.35]], (0, FLOOR + 1.7, -8.6), X, 20)
    t.tray('drum ropes', 'rubber', 'dark cream', dr).lathe([[0.86, -1.05], [1.02, -1.0], [1.02, 1.0], [0.86, 1.05]], (0, FLOOR + 1.7, -8.6), X, 18)
    for a in range(5):
        t.paint('drum arms', 'signal', dr).cube(V(1.37, FLOOR + 1.7, -8.6) + about(X, a * 72) @ V(0, 0.55, 0), (0.05, 0.5, 0.11), about(X, a * 72))
    for s in (1, -1):  # beans
        t.paint('beds', 'timber').cube((s * 4.2, FLOOR + 0.3, -0.6), (0.62, 0.3, 3.0))
        q = np.random.default_rng(60 + s)
        for z in np.linspace(-3.3, 2.1, 14):
            t.tray('beans', 'plain', '#6f8a4c' if q.random() < 0.7 else '#8c9a55').lathe([[0, 0], [0.36, 0.12], [0.3, 0.5], [0, q.uniform(0.7, 1.35)]], (s * 4.2 + q.normal() * 0.18, FLOOR + 0.56, z), Y, 5)
    t.metal('masts', K).bar((-3.4, FLOOR, -5.6), (-3.4, FLOOR + 3.6, -5.6), 0.07, 0, 6).bar((3.4, FLOOR, -5.6), (3.4, FLOOR + 3.6, -5.6), 0.07, 0, 6).pipe([(-3.4, FLOOR + 3.5, -5.6), (0, FLOOR + 3.1, -5.6), (3.4, FLOOR + 3.5, -5.6)], 0.025, 4)
    for x, c, w, h in ((-2.4, 'cream', 0.34, 0.9), (-1.4, 'signal', 0.42, 0.7), (-0.3, 'cobalt', 0.36, 1.0), (0.8, 'cream', 0.3, 0.6), (1.9, 'mustard', 0.44, 0.85)):
        t.tray('washing', 'plain', c).cube((x, FLOOR + 3.18 + 0.02 * x * x - h * 0.5, -5.6), (w, h * 0.5, 0.03))
    t.metal('tanks', 'copper').bar((-3.3, FLOOR + 0.95, 7.2), (-3.3, FLOOR + 0.95, 10.0), 0.85, 0.16, 14)
    for i, (x, z, c) in enumerate(((3.2, 7.4, 'cobalt'), (3.5, 8.9, 'timber'), (3.1, 8.2, 'mustard'))):
        t.paint('boxes', c).block((x, FLOOR + 0.42 + 0.84 * (i == 2), z), (0.55, 0.42, 0.62), 0.08, about(Y, 9 * i))
    folk.figure(t, 'base', (2.0, FLOOR, 7.0), 24, 'moss', 'hard', None, dict(armL=-40))
    folk.figure(t, 'base', (-1.7, FLOOR, -7.0), 170, 'rust', 'hard', None, dict(armR=-60, foreR=-40))
    folk.figure(t, 'base', (4.4, FLOOR, 4.0), 85, 'visor', 'tube', None, {})
    # ------------------------------------------------------------ the arms: hip, elbow, wrist. They bow out, then come back in to the bough
    def limb_(k, name, s, f, phase):
        hip, elbow, wrist = V(4.4 * s, -28.2, 8.0 * f), V(4.6 * s, -17.2, 19.6 * f), V(4.3 * s, -0.6, 16.0 * f)
        y, h, e, hand, out, across = t.leg(name, hip, elbow, wrist, 'base', (-34, 34), (-34, 34), (-42, 40), 0.0, phase)
        # a post on the deck that the arm turns on
        t.metal('shoulder posts', K, 'base').lathe([[1.35, 0], [1.35, 0.5], [0.95, 0.8], [0.95, 1.1], [0, 1.1]], V(hip[0] * 0.97, FLOOR, hip[2]), Y, 16)
        t.metal('yokes', 'iron', y).lathe([[0, -0.75], [1.05, -0.75], [1.18, -0.5], [1.18, 0.0], [0.9, 0.25], [0, 0.25]], hip, Y, 16)
        away = unit(V(0, -0.28, 0.96 * f))
        organs.arm(t, h, hip, elbow, away, 1.0, 1.05, [(0.02, 1.0), (0.24, 1.7), (0.5, 1.85), (0.78, 1.45), (0.98, 1.05)], [(0.02, 0.9), (0.3, 0.3), (0.55, 0.05), (0.8, 0.4), (0.98, 0.95)], (0.72, 0.82, 0.62), B_, K, (0.16, 0.86), 0.16 * f, (0.26, 0.74, 5), 0.2, (0.5,), name='upper arms', trim=(0.76, 0.86, 'signal'))
        t.hub(hip, across, 1.12, 1.0, h, 'signal', K, 8)
        # the forearm: one long blade like a new moon, thick at the elbow, with a beard of moss along its back
        F = span(elbow, wrist, away)
        L = float(np.linalg.norm(wrist - elbow))
        p = curve([(-1.5, 0.1), (-1.0, 1.7), (L * 0.16, 2.75), (L * 0.42, 2.95), (L * 0.68, 2.15), (L * 0.9, 1.05), (L * 1.0, 0.62, 1), (L * 1.0, -0.62, 1), (L * 0.86, -0.4), (L * 0.6, 0.35), (L * 0.36, 0.7), (L * 0.16, 0.2), (0.4, -1.25), (-0.9, -1.1)])
        W = [(-1.5, 0.8), (L * 0.3, 0.95), (L * 0.7, 0.66), (L, 0.46)]
        m = cast(p, W, ((0, 0.45), (0.22, 0.86), (0.5, 1)))
        inner = biggest(p.intersection(Polygon([(L * 0.16, -3), (L * 0.78, -3), (L * 0.84, 5), (L * 0.2, 5)])).buffer(-0.52))
        bars = [[(x, -3), (x + 0.7, 5)] for x in np.linspace(L * 0.24, L * 0.74, 6)]
        m = sink(m, pockets(inner, bars, 0.2, 0.0, 0.12, least=0.06), W, 0.3, 0.1)
        t.put(m, F, B_ if f > 0 else 'dark cream', e, 'forearms', 'paint', 30)
        organs.rivets(t, p, W, F, e, 0.3, 1.15, 0.08, 0.92)
        at = lambda x, yy, z=0.0: F[0] @ V(x, yy, z) + F[1]
        t.metal('tendons', K, e).pipe([at(0.6, -0.6, 0.0), at(L * 0.3, -0.55), at(L * 0.65, -0.35), at(L * 0.96, -0.3)], 0.16, 7)
        back = [at(x, float(np.interp(x / L, [0, 0.16, 0.42, 0.68, 0.9], [2.0, 2.75, 2.95, 2.15, 1.05])) + 0.12, rng.uniform(-0.5, 0.5)) for x in np.linspace(L * 0.0, L * 0.86, 34)]
        moss(t, e, back, 90 + k, (1.8, 5.2), 0.34)
        moss(t, h, [hip + (elbow - hip) * q + away * 1.75 + V(rng.uniform(-0.4, 0.4), 0, 0) for q in np.linspace(0.25, 0.8, 14)], 120 + k, (1.2, 3.4), 0.32)
        t.hub(elbow, across, 1.2, 1.12, e, 'signal', K, 8)
        u = unit(elbow - hip)
        t.piston(h, hip + u * 3.4 - away * 1.15 + V(0, 0.2, 0), e, at(3.1, -0.35), 0.3, near=elbow)
        # the hand: a knuckle that stays level and three hooks that close over the top of the bough
        t.metal('wrists', 'iron', hand).ball(wrist, 0.72, 14, 9)
        t.put(cast(curve([(-0.62, -0.7, 1), (0.62, -0.7, 1), (0.8, 0.4), (0.3, 1.1, 1), (-0.6, 1.0, 1), (-0.85, 0.2)]), 2.1, ((0, 0.8), (0.2, 1))), (np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float), wrist), S_, hand, 'palms', 'metal')
        cl = t.hinge(name + ' claws', wrist, Z, -48 if s > 0 else -4, 4 if s > 0 else 48, hand)
        c0 = V(0, 0, wrist[2])
        R_ = np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float)
        arc = lambda r, a: (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
        hook = curve([(4.9, -1.2, 1), (5.1, 0.2), arc(4.55, 28), arc(4.05, 60), arc(3.62, 95), arc(3.35, 128), arc(3.05, 156), (*arc(2.62, 172), 1), arc(2.62, 150), arc(2.6, 120), arc(2.62, 85), arc(2.72, 50), arc(3.0, 22), (3.7, -0.9, 1)])
        tip = hook.intersection(Polygon([(0, 0), arc(9, 122), arc(9, 150), arc(9, 178), arc(9, 200)]))
        for i, z in enumerate((-1.45, 0.0, 1.45)):
            fr = (R_, c0 + V(0, 0, z * (1.0 + 0.12 * (i != 1))))
            t.put(cast(biggest(hook.difference(tip.buffer(0.02))), 0.36, ((0, 0.5), (0.18, 1))), fr, K, cl, 'hooks', 'metal')
            t.put(cast(biggest(tip), 0.27, ((0, 0.2), (0.2, 1))), fr, 'pale steel', cl, 'hook tips', 'metal')
        t.pin(wrist + V(0, 0, 0), Z, 0.5, 2.35, cl, 'iron')
        t.tray('pads', 'rubber', 'coal', cl).cube(c0 + V(2.62 * s, 0.35, 0), (0.16, 0.8, 1.9), about(Z, 8 * s))
        t.lamp(wrist + V(0.9 * s, -0.5, 0), V(s, -0.4, 0), 0.2, 'glow', hand)

    for k, (name, s, f, ph) in enumerate((('fore left', 1, 1, 0.0), ('fore right', -1, 1, 0.5), ('aft left', 1, -1, 0.75), ('aft right', -1, -1, 0.25))):
        limb_(k, name, s, f, ph)
    # ------------------------------------------------------------ the neck and the head: it can look all the way round, and it is never in a hurry
    n0, n1 = V(0, -30.9, 14.0), V(0, -27.6, 21.6)
    nk = t.hinge('neck turn', n0, Y, -30, 30)
    nl = t.hinge('neck', n0, X, -16, 22, nk)
    organs.trunk(t, nl, [n0 - V(0, 0.3, 1.0), n0 + V(0, -0.5, 2.6), n0 + V(0, 0.7, 5.6), n1], (1.7, 1.5, 1.25, 1.1), 6, 'dark cream', K, 'necks', sides=12)
    ht = t.hinge('head turn', n1, Y, -130, 130, nl)
    hd = t.hinge('head nod', n1 + V(0, 0, 0.4), X, -26, 34, ht)
    c = n1 + V(0, 0.1, 2.5)
    rows = []
    for u in np.linspace(0, 1, 13):
        z = -2.7 + 5.0 * u
        r = math.sin(math.acos(min(1, abs((u - 0.56) / 0.565)))) if u < 0.56 else (1 - ((u - 0.56) / 0.44) ** 3.2 * 0.42)
        r = max(r, 0.12)
        w, h = 3.25 * r, 2.75 * r
        rows.append((c[2] + z, [(0.04, c[1] - h), (w * 0.52, c[1] - h * 0.86), (w * 0.9, c[1] - h * 0.42), (w, c[1] + h * 0.12), (w * 0.84, c[1] + h * 0.62), (w * 0.45, c[1] + h * 0.92), (0.04, c[1] + h)]))
    t.put(lofted(ribs(rows)), front(), 'dark cream', hd, 'heads', 'hull', 30)
    f0 = c + V(0, 0, 2.15)
    mask = curve(mirrored([(0, 1.95), (1.35, 1.8), (2.5, 0.85), (2.55, -0.5), (1.65, -1.7), (0, -2.15)]))
    t.put(cast(mask, 0.5, ((0, 0.45), (0.2, 0.86), (0.5, 1))), front(f0), B_, hd, 'masks')
    for s in (1, -1):
        # dark patches that run down and out, a round window in each, and a heavy lid
        patch_ = curve([(0.35, 0.75), (1.2, 1.15), (2.0, 0.55), (2.5, -0.65), (2.35, -1.05), (1.7, -0.75), (0.9, -0.5), (0.4, 0.05)])
        fr = (np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float), f0 + V(0, 0, 0.09))
        t.put(cast(patch_, 0.5, ((0, 0.7), (0.12, 1))), fr, 'coal', hd, 'eye patches', 'metal')
        e = f0 + V(1.22 * s, 0.24, 0.42)
        t.tray('eyes', 'pane', 'deep cobalt', hd).ball(e, 0.72, 18, 12)
        t.light('pupils', 'glow', hd, False).lathe([[0, 0.06], [0.2, 0.05], [0.24, 0]], e + V(0, -0.1, 0.7), V(0, -0.14, 1), 12)
        t.metal('eye rings', 'brass', hd).hoop(e + V(0, 0, 0.12), Z, 0.84, 0.13, 20, 6)
        lid = t.hinge('lid ' + ('left' if s > 0 else 'right'), e, X, -46, 40, hd)
        t.put((ellipsoid((0, 0, 0), 0.86, 28) - ellipsoid((0, 0, 0), 0.76, 28)) ^ brick((0, 1.0, 0.45), (2, 1.0, 1.0), about(X, 14)), front(e), 'copper', lid, 'lids', 'paint', 40)
        # fans where its ears would be
        a = c + V(3.05 * s, 0.35, 0.1)
        t.metal('ears', K, hd).lathe([[0, 0.0], [1.05, 0.0], [1.15, 0.2], [1.0, 0.55], [0.86, 0.55], [0.8, 0.3], [0, 0.3]], a, X * s, 18)
        fan = t.spin('ear fan ' + ('left' if s > 0 else 'right'), a, X, 0.6 * s, hd)
        for i in range(5):
            t.metal('fans', 'pale steel', fan).cube(a + V(0.42 * s, 0, 0) + about(X, i * 72) @ V(0, 0.42, 0), (0.03, 0.36, 0.15), about(X, i * 72) @ about(Y, 28))
    nose = curve(mirrored([(0, 0.42), (0.62, 0.36), (0.72, 0.0), (0.4, -0.42), (0, -0.52)]))
    t.put(cast(nose, 0.42, ((0, 0.5), (0.2, 1))), front(f0 + V(0, -0.62, 0.42)), 'coal', hd, 'noses', 'metal')
    for i in range(3):
        t.metal('nose slits', 'iron', hd, True).cube(f0 + V((i - 1) * 0.36, -0.6, 0.85), (0.05, 0.2, 0.02))
    t.metal('mouths', K, hd).pipe([f0 + V(-1.05, -1.28, 0.44), f0 + V(-0.5, -1.48, 0.5), f0 + V(0, -1.52, 0.52), f0 + V(0.5, -1.48, 0.5), f0 + V(1.05, -1.28, 0.44)], 0.05, 5)
    moss(t, hd, [c + V(math.sin(a) * 2.9, 1.6 + 0.9 * math.cos(a), z) for z in np.linspace(-1.6, 1.4, 7) for a in np.linspace(-1.2, 1.2, 7)], 170, (0.7, 2.4), 0.26, sway=0.4)
    t.metal('antenna', K, hd).pipe([c + V(-1.3, 2.3, -0.6), c + V(-1.6, 4.4, -1.0), c + V(-1.5, 6.4, -1.9)], 0.06, 5)
    t.lamp(c + V(-1.5, 6.5, -1.95), Y, 0.16, 'signal', hd)
    # ------------------------------------------------------------ the saw, folded up under the stern
    b0, b1, b2 = V(0, -34.6, -8.6), V(0, -37.4, -19.6), V(0, -30.2, -25.8)
    st = t.hinge('saw turn', b0, Y, -75, 75)
    sb = t.hinge('saw boom', b0, X, -26, 38, st)
    sa = t.hinge('saw arm', b1, X, -46, 60, sb)
    t.metal('saw posts', K, st).lathe([[0, -1.4], [1.0, -1.4], [1.25, -1.0], [1.25, 0.9], [0, 1.2]], b0, Y, 16)
    organs.arm(t, sb, b0, b1, -Y, 0.85, 0.75, [(0.04, 0.9), (0.3, 1.45), (0.6, 1.2), (0.96, 0.75)], [(0.04, 0.7), (0.4, 0.1), (0.7, 0.15), (0.96, 0.65)], (0.6, 0.62, 0.5), 'signal', K, (0.12, 0.88), 0.14, (0.2, 0.74, 5), 0.16, (), name='saw booms')
    organs.arm(t, sa, b1, b2, V(0, -1, -1), 0.72, 0.5, [(0.04, 0.8), (0.35, 1.0), (0.7, 0.6), (0.96, 0.5)], [(0.04, 0.6), (0.5, 0.2), (0.96, 0.45)], (0.5, 0.5, 0.36), 'signal', K, (0.14, 0.84), 0.12, (0.2, 0.7, 3), 0.13, (), name='saw arms')
    t.hub(b1, X, 0.85, 0.75, sa, S_, K, 8)
    t.piston(st, b0 + V(0, -1.1, -1.0), sb, b0 + (b1 - b0) * 0.42 - V(0, 1.6, 0), 0.24, near=b0)
    t.piston(sb, b0 + (b1 - b0) * 0.5 + V(0, 1.2, 0), sa, b1 + unit(b2 - b1) * 2.4 + V(0, 0.2, 1.2), 0.2, near=b1)
    bl = t.spin('saw', b2, X, 1.6, sa)
    t.metal('saw blades', 'pale steel', bl).lathe([[0, -0.07], [3.0, -0.07], [3.25, 0], [3.0, 0.07], [0, 0.07]], b2, X, 30)
    for i in range(30):
        a = i * 12
        t.metal('saw teeth', 'pale steel', bl).cube(b2 + about(X, a) @ V(0, 3.3, 0), (0.06, 0.26, 0.17), about(X, a + 24))
    t.metal('saw hubs', 'iron', bl).lathe([[0, -0.5], [0.75, -0.4], [0.75, 0.4], [0, 0.5]], b2, X, 14)
    t.put(cast(curve([(-3.6, 0.2, 1), (-3.0, 2.3), (-1.2, 3.7), (0.8, 3.75, 1), (0.7, 3.3, 1), (-0.9, 3.2), (-2.6, 1.9), (-3.1, 0.2, 1)]), 0.42, ((0, 0.6), (0.1, 1))), side(b2), 'signal', sa, 'saw guards')
    t.lamp(b2 + V(0.9, 0.9, 0.6), V(0, -0.3, -1), 0.24, 'glow', sa)
    # ------------------------------------------------------------ the winch line, tongs and what hangs in them
    w = t.slide('winch', (0, keel(0), 0), Y, -48, 1.2)
    yb = keel(0) - 2.6
    g = t.hinge('swivel', (0, yb, 0), Y, -92, 92, w)
    t.metal('sheave boxes', K, w).block((0, yb + 1.25, 0), (0.5, 0.32, 1.9), 0.1).lathe([[0, 0.9], [0.4, 0.9], [0.34, 0.2], [0, 0.2]], (0, yb, 0), Y, 10)
    t.metal('sheave boxes', K).block((0, keel(0) + 0.1, 0), (0.7, 0.8, 5.4), 0.2)
    for z in (4.4, -4.4):
        t.rope('base', (0, keel(0) - 0.5, z), w, (0, yb + 1.3, z * 0.4), 0.075)
    t.put(cast(curve([(-5.2, yb - 0.45, 1), (-5.0, yb + 0.35, 1), (-1.5, yb + 0.55), (0, yb + 0.95), (1.5, yb + 0.55), (5.0, yb + 0.35, 1), (5.2, yb - 0.45, 1), (2, yb - 0.2), (-2, yb - 0.2)]), 0.34, ((0, 0.6), (0.12, 1))), side(), 'signal', g, 'spreaders')
    for z in (4.2, -4.2):
        for s in (1, -1):
            j = t.hinge(f'tong {"fore" if z > 0 else "aft"} {"left" if s > 0 else "right"}', (0.3 * s, yb - 0.4, z), Z, -4 if s > 0 else -44, 44 if s > 0 else 4, g)
            jaw = curve([(0.0, yb, 1), (0.9, yb - 0.1), (1.95, yb - 1.1), (2.0, yb - 2.5), (1.0, yb - 3.6), (0.2, yb - 3.75, 1), (0.45, yb - 3.3, 1), (1.2, yb - 2.9), (1.5, yb - 2.0), (1.2, yb - 1.1), (0.3, yb - 0.7, 1)])
            t.put(cast(jaw, 0.2, ((0, 0.6), (0.08, 1))), (np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float), V(0, 0, z)), K, j, 'tongs', 'metal')
    trunk_(t, t.load('log', (0, yb - 1.95, 0), 'log', g), (0, yb - 1.95, -11.0), (0, yb - 1.95, 11.0), 1.28, 3)
    t.info['ways'] = {'hands': 4, 'tongs': ['tong fore left', 'tong fore right', 'tong aft left', 'tong aft right']}
    t.info['stance'] = {'lid left': 14, 'lid right': 18, 'head nod': 6}
    t.seat('belly', (4.0, FLOOR + 0.05, 5.6))
    t.seat('prow', (0.9, FLOOR + 0.05, 10.8))
    t.seat('winch', (2.6, FLOOR + 0.05, -8.4))
    return t


def trunk_(t, bone, a, b, r, seed, name='logs'):
    """A log with its bark on, a cut face at either end, and stubs where limbs were."""
    q = np.random.default_rng(seed)
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = float(np.linalg.norm(b - a))
    way = unit(b - a)
    x = unit(np.cross(Y, way)); y = np.cross(way, x)
    w = q.uniform(0.92, 1.08, (4, 10))
    t.put(lofted([a + way * L * k + np.array([(math.cos(j / 10 * math.tau) * x + math.sin(j / 10 * math.tau) * y) * r * (1.06 - 0.12 * k) * w[i][j] for j in range(10)]) for i, k in enumerate((0, 0.35, 0.7, 1))]), front(), '#6a5443', bone, name, 'paint', 16)
    for e, s, k in ((a, -1, 1.04), (b, 1, 0.92)):
        t.paint(name + ' cuts', '#c39a6a', bone).lathe([[r * k * 0.95, 0], [r * 0.55, 0.07], [0, 0.08]], e, way * s, 12)
        t.paint(name + ' rings', '#a87c4f', bone).lathe([[r * 0.6, 0.05], [r * 0.56, 0.1], [r * 0.46, 0.08]], e, way * s, 12)
    for i in range(3):
        c = a + way * L * q.uniform(0.15, 0.85)
        n = unit(x * q.normal() + y * abs(q.normal()))
        t.put(lofted([c + n * r * 0.8 + np.array([(math.cos(j / 6 * math.tau) * way + math.sin(j / 6 * math.tau) * np.cross(n, way)) * r * 0.26 for j in range(6)]), c + n * r * 1.35 + np.array([(math.cos(j / 6 * math.tau) * way + math.sin(j / 6 * math.tau) * np.cross(n, way)) * r * 0.2 for j in range(6)])]), front(), '#8a6a4a', bone, name + ' stubs', 'paint', 16)


def longhorn():
    t = Forge('longhorn', 'Longhorn', 15, kind='walks', about='It fetches logs with its feelers, lays them on its back, shuts its wing cases over them and walks to the saw. It never spills one')
    W_, K, B_, S_, C_ = '#61788a', 'dark iron', 'bone', 'coal', 'signal'
    rng = np.random.default_rng(9)
    # ------------------------------------------------------------ the belly: rings that lap over one another, narrow at the waist, with somebody living in it
    def half(z):  # how wide and how high it is at z: abdomen, waist, chest
        w = 3.5 * max(0.0, 1 - max(0.0, (-z - 2.0) / 14.6) ** 2.3) ** 0.55 if z < 1.5 else 3.5 - 0.9 * math.exp(-((z - 3.6) / 1.4) ** 2)
        return max(0.25, w)

    edges = [-16.2, -13.6, -11.0, -8.4, -5.8, -3.2, -0.6, 2.0]
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        rows = []
        for u in np.linspace(0, 1, 4):
            z = a + (b + 0.35 - a) * u
            w, f = half(z) * (0.93 + 0.09 * u), 5.0 + 0.10 * max(0, -z - 6) + (0.0 if z < 0 else 0.1 * z)
            rows.append((z, [(0.05, f), (w * 0.5, f + 0.12), (w * 0.88, f + 0.95), (w, f + 2.1), (w * 0.94, 7.9), (0.05, 7.95)]))
        t.put(lofted(ribs(rows)), front(), S_ if i % 2 else 'slate blue', name='bellies', mat='hull', crease=26)
    for z in (-10.6, -8.0, -5.4, -2.8):
        for s in (1, -1):
            w = half(z) * 1.0
            t.windows((s * (w + 0.02), 7.05, z), 1.5, 1.1, about(Y, 90 * s), 'base')
            t.metal('window frames', 'brass').cube((s * (w - 0.02), 7.05, z), (0.05, 0.68, 0.9))
    # the chest: a shield with a spike at either side, which carries the head and the feelers
    rows = [(z, [(0.05, 5.2 + 0.1 * abs(z - 5)), (w * 0.6, 5.3), (w * 0.95, 6.4), (w, 7.8), (w * 0.8, 9.3), (w * 0.4, 10.05), (0.05, 10.2)]) for z, w in ((1.7, 2.3), (2.6, 3.0), (3.8, 3.5), (5.4, 3.6), (6.8, 3.2), (7.9, 2.5), (8.5, 1.9))]
    t.put(lofted(ribs(rows)), front(), W_, name='chests', mat='hull', crease=26)
    for s in (1, -1):
        t.put(cast(curve([(3.2, 3.3, 1), (4.3, 4.2), (5.4, 4.9, 1), (4.5, 5.6), (3.2, 6.6, 1)]), 0.62, ((0, 0.2), (0.5, 1))), (np.array([[s, 0, 0], [0, 0, 1], [0, 1, 0]], float), V(0, 7.9, 0)), S_, name='spikes')
        t.put(cast(curve([(-0.9, 0, 1), (-0.5, 1.1), (0.4, 1.25), (0.95, 0.3), (0.5, -0.9), (-0.4, -1.0)]), 0.16, ((0, 0.4), (0.1, 1))), (about(Y, 90 * s) @ about(X, -34), V(3.0 * s, 8.75, 5.4)), S_, name='spots')
    # ------------------------------------------------------------ the wing cases: two long shells hinged along the spine's ends, that shut over the load
    cradle = 8.35
    for s in (1, -1):
        side_ = 'left' if s > 0 else 'right'
        w = t.hinge('wing ' + side_, (s * 2.55, 8.1, -6.5), Z, -62 if s > 0 else -8, 8 if s > 0 else 62)
        rings = []
        for z in np.linspace(-20.2, 1.9, 19):
            u = (z + 20.2) / 22.1  # 0 at the tail, 1 at the shoulder
            r = (min(1, (u * 3.0 + 0.06)) ** 0.6) * (1 - 0.16 * max(0, (u - 0.82) / 0.18) ** 2)
            wide, high = 4.0 * r, 4.1 * r ** 0.8
            A = [-14, 8, 30, 52, 72, 89]
            out = [V(s * wide * math.cos(math.radians(a)), 7.9 + (1 - r) * 1.1 + high * math.sin(math.radians(a)), z) for a in A]
            inn = [V(s * (wide - 0.24) * math.cos(math.radians(a)), 7.9 + (1 - r) * 1.1 + (high - 0.24) * math.sin(math.radians(a)), z) for a in A[::-1]]
            ring = out + inn
            rings.append(ring if s > 0 else ring[::-1])
        t.put(lofted(rings), front(), W_, w, 'wing cases', 'hull', 30)
        # the black spots of the beetle they were painted after, and a pale edge
        def on(z, a, lift=0.03):
            u = (z + 20.2) / 22.1
            r = (min(1, (u * 3.0 + 0.06)) ** 0.6) * (1 - 0.16 * max(0, (u - 0.82) / 0.18) ** 2)
            return V(s * (4.0 * r + lift) * math.cos(math.radians(a)), 7.9 + (1 - r) * 1.1 + (4.1 * r ** 0.8 + lift) * math.sin(math.radians(a)), z)
        for z0, a0, rz, ra in ((-1.6, 40, 1.5, 21), (-8.2, 46, 2.3, 30), (-15.0, 42, 1.6, 26)):
            P, T = [], []
            for i in range(5):
                for j in range(20):
                    g, q = j / 20 * math.tau, i / 4
                    wob = 1 + 0.12 * math.sin(3 * g + z0)
                    P.append(on(z0 + math.sin(g) * rz * q * wob, a0 + math.cos(g) * ra * q * wob))
            for i in range(4):
                for j in range(20):
                    a, b, c, d = i * 20 + j, i * 20 + (j + 1) % 20, (i + 1) * 20 + (j + 1) % 20, (i + 1) * 20 + j
                    T += [[a, b, c], [a, c, d]]
            P, T = np.array(P), np.array(T)
            N = np.array([unit(V(p[0], p[1] - 7.9, 0)) for p in P])
            n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
            T = np.where(((n * N[T[:, 0]]).sum(1) < 0)[:, None], T[:, ::-1], T)
            for lift, c, k in ((0.0, B_, 1.0), (0.025, S_, 0.86)):
                mid = P[:20].mean(0)
                t.tray('spots' if k < 1 else 'spot rims', 'paint', c, w)._add(mid + (P - mid) * [1, 1, k] + N * lift + (0 if k == 1 else (mid - P) * [0.1, 0.1, 0]), N, T, None, False)
        t.metal('wing edges', B_, w).pipe([on(z, 89, 0.05) for z in np.linspace(-19.9, 1.8, 14)], 0.13, 5)
        t.metal('wing edges', B_, w).pipe([on(z, -13, 0.05) for z in np.linspace(-19.9, 1.8, 14)], 0.13, 5)
        for z in (-12.5, -6.0, -0.4):  # what they turn on
            t.pin((s * 2.55, 8.1, z), Z, 0.36, 0.9, 'base', 'iron')
        t.piston('base', (s * 2.9, 6.3, -4.2), w, on(-4.2, -8, -0.2), 0.18, near=(s * 2.55, 8.1, -4.2))
        for z in (-17.4, -9.6, -2.8):
            t.lamp(on(z, 4, 0.12), V(s, 0, 0), 0.16, 'signal' if z < -17 else 'glow', w)
    # the bed the logs lie in, and the chocks that hold them
    t.put(cast(curve([(-2.2, -14.8, 1), (2.2, -14.8, 1), (2.5, -2), (2.2, 1.9, 1), (-2.2, 1.9, 1), (-2.5, -2)]), 0.16, ((0, 0.6), (0.1, 1))), plan((0, 8.0, 0)), K, name='beds', mat='hull')
    for z in (-13.4, -8.2, -3.0, 1.0):
        t.put(cast(curve(mirrored([(0, 8.1, 1), (1.4, 8.15), (2.35, 8.7), (2.5, 9.5, 1), (2.15, 9.6, 1), (1.7, 8.75), (0.9, 8.36), (0, 8.34, 1)])), 0.22, ((0, 0.6), (0.08, 1))), front((0, 0, z)), C_, name='chocks')
    for n_, (x, y, r) in enumerate(((-0.98, 9.32, 0.94), (0.98, 9.34, 0.92), (0.0, 10.92, 0.9))):
        trunk_(t, t.load(f'log {n_ + 1}', (x, y, -7.5), 'log'), (x, y, -18.6), (x, y, 2.4), r, 70 + n_)
    # ------------------------------------------------------------ the head: hung low in front of the chest, all eyes
    hy = t.hinge('head turn', (0, 7.4, 8.3), Y, -26, 26)
    hd = t.hinge('head nod', (0, 7.4, 8.3), X, -16, 24, hy)
    organs.trunk(t, hd, [V(0, 7.5, 7.7), V(0, 7.4, 8.7), V(0, 7.2, 9.5)], (1.7, 1.6, 1.55), 3, K, 'iron', 'neck rings', 'metal', 14)
    rows = [(z, [(0.05, lo), (w * 0.55, lo + 0.15), (w * 0.95, lo + 0.9), (w, 7.1), (w * 0.75, hi - 0.35), (w * 0.35, hi - 0.05), (0.05, hi)]) for z, w, lo, hi in ((9.1, 1.6, 5.9, 8.6), (9.8, 2.25, 5.3, 9.1), (10.9, 2.5, 4.9, 9.2), (12.0, 2.35, 4.6, 8.7), (13.0, 1.9, 4.45, 7.7), (13.8, 1.3, 4.45, 6.6))]
    t.put(lofted(ribs(rows)), front(), W_, hd, 'heads', 'hull', 26)
    t.put(cast(curve(mirrored([(0, 13.95), (1.0, 13.9), (1.75, 13.1), (1.35, 12.2), (0, 11.9)])), 0.24, ((0, 0.5), (0.1, 1))), (np.array([[1, 0, 0], [0, -0.5, 0.866], [0, 0.866, 0.5]], float), V(0, 13.6, 0.55)), S_, hd, 'brows')
    for s in (1, -1):  # an eye is a dome of many panes; the driver sits behind the left one
        e = V(2.05 * s, 7.45, 11.5)
        t.metal('eye rims', 'brass', hd).hoop(e + V(0.12 * s, 0, 0.05), unit(V(s, 0.12, 0.55)), 1.2, 0.17, 18, 6)
        dome = ellipsoid((0, 0, 0), 1.16, 12)
        t.put(dome, front(e), 'deep cobalt', hd, 'eyes', 'pane', 5)
        for i in range(26):  # some of the panes are lit
            q = rng.normal(size=3); q = unit(V(abs(q[0]) * s + 0.25 * s, q[1] * 0.8, q[2] * 0.7 + 0.45))
            t.light('eye lights', 'glow' if i % 3 else '#d98a4a', hd, False).lathe([[0, 0.03], [0.1, 0.03], [0.12, 0]], e + q * 1.13, q, 6)
        # jaws that hold a butt end while the feelers take the other
        j = t.hinge('jaw ' + ('left' if s > 0 else 'right'), (1.0 * s, 5.2, 13.2), Y, -34 if s > 0 else -16, 16 if s > 0 else 34, hd)
        organs.pincer(t, j, V(1.0 * s, 5.1, 13.2), V(0.16 * s, -0.12, 1), V(s, 0, 0), 3.5, 0.42, C_, curl=1.15, name='jaws')
        t.pin((1.0 * s, 5.15, 13.2), Y, 0.5, 0.62, hd, K)
        for i in range(2):  # palps
            t.metal('palps', K, hd).pipe([(0.5 * s, 4.7, 13.3 - i * 0.5), (0.75 * s, 3.9, 13.9 - i * 0.6), (0.6 * s, 3.3, 13.7 - i * 0.6)], 0.13, 6)
        t.lamp((1.45 * s, 5.75, 13.35), V(0.1 * s, -0.25, 1), 0.3, 'glow', hd)
    t.grille((0, 5.6, 13.98), 1.5, 0.8, about(X, 20), hd, 5, deep=0.08)
    # ------------------------------------------------------------ the feelers: two cranes, banded, longer than the whole beast
    for s in (1, -1):
        n = 'left' if s > 0 else 'right'
        P = [V(1.35 * s, 9.0, 11.2), V(4.6 * s, 13.6, 11.8), V(8.6 * s, 16.4, 4.6), V(8.4 * s, 14.4, -4.6), V(6.6 * s, 10.6, -10.6)]
        a = t.hinge('feeler turn ' + n, P[0], Y, -96 if s > 0 else -30, 30 if s > 0 else 96, hd)
        ax = lambda u, v: unit(np.cross(Y, V(v[0] - u[0], 0, v[2] - u[2])))
        b1 = t.hinge('feeler root ' + n, P[0], ax(P[0], P[1]), -30, 46, a)
        b2 = t.hinge('feeler arm ' + n, P[1], ax(P[1], P[2]), -60, 80, b1)
        b3 = t.hinge('feeler whip ' + n, P[2], ax(P[2], P[3]), -60, 95, b2)
        b4 = t.hinge('feeler tip ' + n, P[3], ax(P[3], P[4]), -70, 90, b3)
        t.metal('feeler posts', K, a).lathe([[0, -0.7], [0.85, -0.7], [0.95, -0.4], [0.95, 0.4], [0.7, 0.7], [0, 0.7]], P[0], Y, 16)
        for i, (bn, u, v, ra, rb, m) in enumerate(((b1, P[0], P[1], 0.72, 0.6, 2), (b2, P[1], P[2], 0.6, 0.48, 4), (b3, P[2], P[3], 0.48, 0.36, 4), (b4, P[3], P[4], 0.36, 0.26, 3))):
            for q in range(m):  # each piece swells towards its end and is dark there, like a joint of bamboo
                c0, c1 = u + (v - u) * (q / m), u + (v - u) * ((q + 1) / m)
                r0, r1 = ra + (rb - ra) * q / m, ra + (rb - ra) * (q + 1) / m
                L = float(np.linalg.norm(c1 - c0)); way = unit(c1 - c0)
                t.paint('feeler bands', B_ if q % 2 == 0 else '#8fa0a8', bn).lathe([[0, 0], [r0 * 0.72, 0], [r0 * 0.66, L * 0.35], [r0 * 0.76, L * 0.7]], c0, way, 10)
                t.metal('feeler joints', S_, bn).lathe([[r0 * 0.76, L * 0.68], [r1 * 1.12, L * 0.86], [r1 * 1.15, L * 0.96], [r1 * 0.8, L * 1.0], [0, L]], c0, way, 10)
                if q == m - 1 and i < 3:  # a tuft of black bristle at every elbow
                    for g in range(9):
                        h = about(way, g * 40) @ unit(np.cross(way, V(0.3, 1, 0.2)))
                        t.tray('tufts', 'plain', S_, bn).lathe([[0, 0], [0.1, 0], [0, 0.95]], c1 - way * 0.35 + h * r1 * 0.9, unit(h + way * 0.5), 4)
            if i:
                t.pin(u, ax(u, v), ra * 0.8, ra * 1.15, bn, 'brass')
        t.piston(a, P[0] + V(1.0 * s, 0.4, -0.5), b1, P[0] + (P[1] - P[0]) * 0.55 + V(0.35 * s, -0.5, -0.3), 0.16, near=P[0])
        t.hose([P[1] + V(0, 0.75, 0), P[1] + (P[2] - P[1]) * 0.35 + V(0, 0.85, 0), P[1] + (P[2] - P[1]) * 0.75 + V(0, 0.72, 0), P[2] + V(0, 0.55, 0.1)], 0.09, b2)
        # a hand with three fingers on a swivel
        g = t.hinge('hand turn ' + n, P[4], Y, -100, 100, b4)
        t.metal('swivels', 'iron', g).lathe([[0, 0], [0.42, 0], [0.5, 0.3], [0.36, 0.8], [0, 0.8]], P[4] + V(0, 0.1, 0), -Y, 12)
        for i in range(3):
            d = about(Y, i * 120 + 60 * (s > 0)) @ V(0, 0, 1)
            f = t.hinge(f'finger {i + 1} {n}', P[4] + d * 0.4 - Y * 0.55, unit(np.cross(Y, d)), -40, 26, g)
            t.put(cast(curve([(-0.05, 0.15, 1), (0.5, 0.0), (0.92, -0.65), (0.82, -1.5), (0.2, -2.05, 1), (0.42, -1.45), (0.5, -0.8), (0.24, -0.4), (-0.12, -0.25, 1)]), 0.15, ((0, 0.5), (0.06, 1))), (np.column_stack([d, Y, np.cross(d, Y)]), P[4] + d * 0.35 - Y * 0.5), C_, f, 'fingers')
        trunk_(t, t.load('held ' + n, P[4] - Y * 2.0, 'log', g), P[4] + V(0, -2.05, -10.5), P[4] + V(0, -2.05, 10.5), 0.92, 80 + s, 'held logs')
    # ------------------------------------------------------------ six legs like tusks
    for name, s, hip, knee, ank, ph in ((
            ('fore', 1, (2.7, 6.5, 5.6), (7.4, 11.2, 9.4), (10.4, 1.3, 12.6), 0.0)), (('mid', 1, (3.1, 6.3, 1.0), (8.6, 11.6, -0.4), (12.6, 1.3, -1.4), 0.5)), (('hind', 1, (3.2, 6.3, -3.4), (8.0, 12.0, -10.4), (10.6, 1.3, -17.0), 0.0))):
        for s in (1, -1):
            m = V(s, 1, 1)
            organs.tusk(t, f'{name} {"left" if s > 0 else "right"}', V(*hip) * m, V(*knee) * m, V(*ank) * m, 1.3, 1.05, 'slate blue' if name != 'mid' else W_, ph if s > 0 else (ph + 0.5) % 1, second=C_, yaw=(-40, 40), thigh=(-46, 46), shin=(-52, 56), stripe=B_)
            k, g = V(*knee) * m, V(*ank) * m
            for q in np.linspace(0.12, 0.7, 12):  # bristles along the back of the shin
                d = unit(unit(V(g[0] - k[0], 0, g[2] - k[2])) + Y * 0.55 + V(0, 0, rng.uniform(-0.5, 0.5)))
                t.tray('bristles', 'plain', S_, f'{name} {"left" if s > 0 else "right"} shin').lathe([[0, 0], [0.09, 0], [0, 0.9]], k + (g - k) * q + unit(V(g[0] - k[0], 0, g[2] - k[2])) * 1.0, d, 4)
    # ------------------------------------------------------------ for the crew: a door in the belly, a ladder, a gallery round the stern, a stove
    t.metal('galleries', K).cube((4.35, 6.0, -7.2), (0.7, 0.07, 3.6))
    t.rail([V(5.0, 6.06, -10.7), V(5.0, 6.06, -3.7)], 1.05, 'base', 'brass', 2.0, 0.035)
    for z in (-9.6, -7.2, -4.8):
        t.metal('brackets', K).bar((3.0, 5.2, z), (4.9, 5.95, z), 0.08, 0, 6)
    t.ladder((4.9, 1.0, -7.2), (4.9, 6.1, -7.2), X, 0.6)
    t.lamp((4.0, 7.75, -8.4), X, 0.16, 'glow')
    t.metal('stove pipes', K).bar((-3.2, 6.6, -12.2), (-4.6, 7.0, -12.6), 0.2, 0.02, 8).bar((-4.6, 6.9, -12.6), (-4.6, 9.2, -12.8), 0.2, 0.02, 8)
    t.number((-3.62, 6.35, 0.6), 1.0, '12', about(Y, -90))
    folk.figure(t, 'base', (4.3, 6.07, -5.2), 80, 'visor', 'hard', None, dict(armL=-30))
    t.info['stance'] = {'wing left': -52, 'wing right': 52}
    t.seat('gallery', (4.35, 6.1, -8.6))
    t.seat('chest', (0, 10.2, 5.2))
    return t


ALL = (ropewalk, dawdle, longhorn)
