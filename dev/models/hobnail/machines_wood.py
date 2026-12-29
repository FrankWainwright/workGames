# What works in the forest: the Ropewalk, a tram in three pieces that hangs from a cable between trees of 175 m and brings
# logs down. The cable goes through the model at y = 0, so the game only has to know where the cable is.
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


ALL = (ropewalk,)
