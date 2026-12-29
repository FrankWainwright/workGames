# The frozen sea: the Halfmoon, a drilling town in a crescent of a hull that wades from hole to hole.
import math

import numpy as np

import bits
import organs
from castings import Forge, LineString, Point, Polygon, V, X, Y, Z, about, brick, cast, curve, ellipsoid, front, groove, limb, line, lofted, mirrored, place, plan, pockets, prism, rect, ribs, rounded, side, sink, skin, span, tube, turn, union, unit


def halfmoon():
    t = Forge('halfmoon', 'Halfmoon', 110, kind='giant', about='A town that drills for gas under the frozen sea and wades from hole to hole')
    R_, L, N, K, O = 'hull red', 'cream', 'slate blue', 'dark iron', 'signal'
    # ------------------------------------------------------------ the hull: a crescent, keel and deck both sweep up to the ends
    keel = lambda z: 56 + 19 * abs(z / 64) ** 2.3 + (3 if z > 0 else 0) * abs(z / 64) ** 2
    sheer = lambda z: 69.5 + 13 * abs(z / 64) ** 2.1 + (6 if z > 0 else 0) * abs(z / 64) ** 2
    beam_ = lambda z: 17.5 * max(0.02, 1 - abs(z / 66) ** 2.6) ** 0.62
    rows = []
    for z in np.linspace(-64, 64, 27):
        k, s, b = keel(z), sheer(z), beam_(z)
        h = s - k
        rows.append((z, [(0, k), (b * 0.42, k + h * 0.05), (b * 0.7, k + h * 0.2), (b * 0.86, k + h * 0.42), (b * 0.97, k + h * 0.62), (b, k + h * 0.66), (b * 1.03, k + h * 0.7), (b * 1.09, s), (0, s - 0.01)][:-1]))
    hull = lofted(ribs(rows))
    cutdeck = lofted(ribs([(z, [(0, sheer(z) - 1.5), (beam_(z) * 1.02 - 0.5, sheer(z) - 1.5), (beam_(z) * 1.09 - 0.45, sheer(z) + 2), (0.01, sheer(z) + 2)]) for z in np.linspace(-61, 61, 27)]))
    hull = hull - cutdeck
    pool = tube((0, 40, -6), (0, 90, -6), 5.2, n=28)
    hull = hull - pool
    line_ = lambda a, b: place(prism(curve([(z, keel(z) + (sheer(z) - keel(z)) * a, 1) for z in np.linspace(-66, 66, 23)] + [(z, keel(z) + (sheer(z) - keel(z)) * b, 1) for z in np.linspace(66, -66, 23)]), -40, 40), side())
    t.put(hull ^ line_(-1, 0.6), front(), R_, name='hull', mat='hull', crease=30)
    t.put(hull ^ line_(0.6, 0.7), front(), K, name='rubbing strake', mat='metal', crease=30)
    t.put(hull ^ line_(0.7, 3), front(), L, name='topsides', mat='hull', crease=30)
    dk = lambda z: sheer(z) - 1.5
    # ribs under the belly, so that there is something to look up at
    for z in np.linspace(-46, 46, 12):
        b, k, h = beam_(z), keel(z), sheer(z) - keel(z)
        p = curve([(0, k - 0.9, 1), (b * 0.45, k + h * 0.05 - 0.8), (b * 0.75, k + h * 0.2 - 0.5), (b * 0.92, k + h * 0.44), (b * 1.02, k + h * 0.62, 1), (b * 0.9, k + h * 0.5, 1), (b * 0.6, k + h * 0.25), (0, k + 1, 1)])
        q = prism(p, -0.45, 0.45)
        t.put(q + q.mirror((1, 0, 0)), front((0, 0, z)), 'dark red', name='belly ribs', mat='metal', crease=30)
    # ------------------------------------------------------------ six legs: long trunks of sliding plates, bent like the legs of something asleep on its feet
    for i, (sx, z, ph) in enumerate(((1, 33, 0.0), (-1, 33, 0.5), (1, 0, 0.5), (-1, 0, 0.0), (1, -33, 0.0), (-1, -33, 0.5))):
        lean = 1 if z >= 0 else -1
        hip = V(15.5 * sx, keel(z) + 6.5, z)
        knee, ankle = V(25.5 * sx, 35, z + 7.5 * lean), V(24.5 * sx, 4.6, z - 1.5 * lean)
        y, th, sh, ft, out, across = t.leg(f'leg {i + 1}', hip, knee, ankle, 'base', (-44, 44), (-48, 48), (-60, 60), 4.6, ph)
        t.metal('hip drums', K, y).lathe([[0, -6.2], [4.6, -6.2], [5.6, -4.8], [5.6, 3.6], [4.4, 5.2], [0, 5.2]], hip, Y, 24)
        t.tray('hip rings', 'hull', O, y).lathe([[5.55, -1.6], [5.95, -1.4], [5.95, 1.0], [5.55, 1.2]], hip, Y, 24)
        t.hub(hip, across, 3.3, 5.4, th, O, K, 10)
        u = knee - hip
        bow = unit(np.cross(across, u))
        bow = bow if bow[1] > 0 else -bow
        organs.trunk(t, th, [hip, hip + u * 0.3 + bow * 3.0, hip + u * 0.7 + bow * 2.6, knee - u * 0.06], [2.6, 4.0, 3.5, 2.7], 5, N, K, 'thighs', start=0.08)
        t.hub(knee, across, 3.1, 4.0, sh, O, K, 10)
        w = ankle - knee
        o2 = unit(np.cross(across, w))
        o2 = o2 if o2 @ out > 0 else -o2
        organs.trunk(t, sh, [knee + w * 0.03, knee + w * 0.28 + o2 * 3.2, knee + w * 0.62 + o2 * 2.4, ankle + w * -0.05], [2.5, 3.5, 2.6, 1.7], 7, N, K, 'shins', start=0.1)
        ea, eb = hip + u * 0.42 - bow * 2.9, knee + w * 0.16 - o2 * 3.6
        t.metal('ram lugs', K, th).bar(hip + u * 0.42 + bow * 1.0, ea, 0.9, 0.1, 10)
        t.piston(th, ea, sh, eb, 0.8, near=knee, sides=12)
        t.metal('ankles', 'iron', ft).ball(ankle, 1.9, 16, 10)
        g = ankle - Y * 4.6
        t.tray('feet', 'hull', K, ft).lathe([[7.4, 0], [7.8, 0.7], [6.4, 1.5], [3.4, 2.3], [2.1, 3.6], [0, 3.6]], g, Y, 22)
        t.metal('foot rims', O, ft).hoop(g + Y * 1.0, Y, 7.35, 0.28, 26, 6)
        for a in range(5):
            Q = about(Y, a * 72 + 20)
            t.put(cast(curve([(5.2, 0.4, 1), (6.6, 1.9), (9.2, 1.2), (10.8, -1.2, 1), (8.6, -0.4), (7.0, -0.6, 1)]), 0.75, ((0, 0.4), (0.4, 1))), (Q @ side()[0], g), 'iron', ft, 'ice claws', 'metal')
        # a ladder all the way up one leg, with a landing at the knee
        if i in (0, 3):
            t.ladder(ankle + o2 * 2.3 + V(0, 1.5, 0), knee + w * 0.3 + o2 * 7.2, o2, 0.7, sh, O, 0.4)
    # ------------------------------------------------------------ the bridge: a pod on the horn of the moon, leaning out over nothing
    zb = 62
    pb = V(0, sheer(58) - 1.2, 58)
    neck = curve([(48, sheer(48) - 2, 1), (56, sheer(56) + 0.5), (64, sheer(62) + 6), (69, sheer(62) + 7.5, 1), (69, sheer(62) + 3.6, 1), (64, sheer(62) + 0.5), (60, sheer(60) - 4, 1), (48, sheer(48) - 6, 1)])
    t.put(cast(neck, [(48, 4.2), (69, 2.6)], ((0, 0.5), (0.8, 0.9), (1.6, 1))), side(), L, name='neck', mat='hull')
    c = V(0, sheer(62) + 6.4, 71)
    hexa = lambda w, d, y, dz=0.0: [c + V(x, y, z + dz) for x, z in ((-w * 0.55, d), (w * 0.55, d), (w, d * 0.35), (w, -d * 0.7), (w * 0.6, -d), (-w * 0.6, -d), (-w, -d * 0.7), (-w, d * 0.35))]
    t.put(lofted([hexa(3.4, 3.0, -3.4), hexa(6.4, 5.4, -1.2), hexa(7.6, 6.2, 0.4), hexa(7.8, 6.4, 1.0)]), front(), O, name='bridge', mat='hull', crease=20)
    t.canopy(hexa(7.4, 6.0, 1.0) + hexa(8.4, 6.9, 4.0, 0.5), 'base', K, 0.13, lambda n, m: abs(n[1]) > 0.8, L, glass='dark')
    t.put(lofted([hexa(9.0, 7.6, 4.0, 0.5), hexa(9.1, 7.7, 4.5, 0.5), hexa(6.6, 5.4, 5.6), hexa(3.6, 3.0, 5.9)]), front(), L, name='bridge', mat='hull', crease=20)
    t.put(lofted([hexa(3.2, 2.6, 5.8), hexa(3.4, 2.8, 8.2), hexa(2.6, 2.0, 8.8)]), front(), O, name='bridge', mat='hull', crease=20)
    t.windows(c + V(0, 7.1, 2.82), 3.4, 1.4)
    for p, r in ((V(4.4, 7.1, -1.6), 1.5), (V(-4.6, 6.8, -0.6), 1.1)):
        t.paint('domes', 'white').ball(c + p, r, 16, 10)
    rd = t.spin('radar', c + V(0, 11.2, 0), Y, 0.9)
    t.metal('masts', K).bar(c + V(0, 8.8, 0), c + V(0, 11.2, 0), 0.22, 0.02, 8)
    t.metal('radars', 'signal', rd).slab([[-3.4, -0.35], [3.4, -0.35], [3.4, 0.35], [-3.4, 0.35]], -0.12, 0.12, 'z', 0.0, at=c + V(0, 11.5, 0))
    t.rail([p + V(0, 0, 0) for p in hexa(8.9, 7.5, 4.5, 0.5)], 1.1, 'base', K, 3.0, 0.05, closed=True)
    for x in (-4, 4):
        t.lamp(c + V(x, -0.4, 6.0), V(0, -0.35, 1), 0.7, 'glow')
    # ------------------------------------------------------------ the lighthouse, a little off the middle
    b = V(-5.5, dk(-18), -19)
    t.tray('tower', 'hull', L).lathe([[4.6, -1], [4.4, 1.5], [3.4, 5], [2.7, 13], [2.35, 22], [3.4, 23.6], [3.4, 24.4], [0, 24.4]], b, Y, 22)
    for h in (8.5, 16.5):
        r0 = float(np.interp(h, [5, 13, 22], [3.4, 2.7, 2.35]))
        r1 = float(np.interp(h + 4.0, [5, 13, 22], [3.4, 2.7, 2.35]))
        t.tray('tower bands', 'hull', R_).lathe([[r0 + 0.05, h], [r1 + 0.05, h + 4.0]], b, Y, 22)
    t.rail([b + about(Y, a) @ V(3.3, 24.4, 0) for a in range(0, 360, 30)], 1.1, 'base', K, 2.4, 0.05, closed=True)
    t.canopy([b + about(Y, a) @ V(2.0, h, 0) for a in range(0, 360, 45) for h in (24.4, 28.0)], 'base', K, 0.09, lambda n, m: abs(n[1]) > 0.8, L)
    t.metal('lantern roof', 'copper').lathe([[2.7, 28], [2.6, 28.4], [1.5, 29.8], [0.4, 30.8], [0.35, 31.6], [0, 31.7]], b, Y, 16)
    lt = t.spin('beam', b + Y * 26.2, Y, 0.35)
    t.light('beacons', 'glow', lt, False).ball(b + Y * 26.2, 0.95, 14, 8)
    t.metal('lenses', 'brass', lt).lathe([[1.15, -0.5], [1.35, 0], [1.15, 0.5]], b + Y * 26.2, X, 16)
    # ------------------------------------------------------------ a town between them, on three storeys of deck, never in rows
    rng = np.random.default_rng(12)
    cols = [L, L, 'sand', 'teal', 'coral', 'mint', L]
    spots = [(7.5, -33, 3.2, 3.0, 5.5, 8), (-7.5, -35, 3.4, 4.2, 4.5, -6), (0.5, -44, 3.6, 3.0, 3.2, 90), (8.5, -21, 3.4, 5.2, 4.2, -4), (8, 6, 3.2, 3.2, 5.6, 5), (-8.5, 4, 3.2, 4.6, 4.6, -5), (8.2, 19, 3.6, 4.6, 4.2, -3), (-8.2, 17, 3.4, 3.0, 5.4, 4), (0, 28, 4.4, 5.0, 3.4, 0), (6.6, 31, 2.6, 2.8, 3.6, -8), (-6.6, 32, 2.6, 3.4, 3.4, 9)]
    for i, (x, z, w, h, d, a) in enumerate(spots):
        organs.house(t, 'base', (x, dk(z) - 0.4, z), (w, h, d), cols[i % len(cols)], 'copper' if i % 3 else 'dark teal', about(Y, a))
    for i, (x, y, z, w, h, d, a) in enumerate(((8.4, 10.0, -21, 2.4, 2.0, 2.8, 20), (-7.6, 8.0, -35.5, 2.2, 1.7, 2.6, -20), (0.6, 9.8, 28, 2.6, 2.2, 2.4, 12), (-8.4, 8.8, 4.4, 2.2, 1.8, 2.6, 14))):
        organs.house(t, 'base', (x, dk(z) - 0.4 + y, z), (w, h, d), cols[(i + 3) % len(cols)], 'copper', about(Y, a))
    # chimneys, tanks, crates
    for x, z, h in ((4.6, -27.5, 15), (6.6, -28.2, 13), (-3.6, 10.5, 12)):
        t.tray('funnels', 'hull', O).lathe([[0.95, -1], [0.8, h * 0.8]], (x, dk(z), z), Y, 14)
        t.metal('funnel tops', K).lathe([[0.82, h * 0.78], [0.95, h * 0.82], [0.95, h], [0.7, h], [0.7, h * 0.95], [0, h * 0.95]], (x, dk(z), z), Y, 14)
    for x, z in ((-11.2, -8), (-11.2, -13.5), (11.4, -8.5)):
        t.tray('tanks', 'hull', 'teal').lathe([[0, 0], [2.3, 0], [2.5, 0.5], [2.5, 4.6], [1.6, 5.6], [0, 5.9]], (x, dk(z), z), Y, 18)
        t.metal('tank rims', K).hoop((x, dk(z) + 3.2, z), Y, 2.52, 0.09, 18, 5)
    for i, (x, y, z, a) in enumerate(((3, 0, 38, 10), (3.2, 2.6, 38.4, -6), (-3.4, 0, 39, 95), (-11, 0, 11, 90), (11, 0, 12.4, 88))):
        bits.crate(t, 'base', (x, dk(z) + 1.3 + y, z), (1.22, 1.3, 3.0), ('signal', 'cobalt', 'mustard', 'teal', 'hull red')[i], i, rot=about(Y, a))
    # ------------------------------------------------------------ the well: a derrick over a hole through the hull, and a platform that goes down to the ice
    d0 = V(0, dk(-6), -6)
    for sx in (1, -1):
        for sz in (1, -1):
            t.metal('derrick', O).bar(d0 + V(5.6 * sx, 0, 5.6 * sz), d0 + V(1.2 * sx, 27, 1.2 * sz), 0.32, 0, 6)
    for k in np.linspace(0.12, 0.92, 7):
        w = 5.6 + (1.2 - 5.6) * k
        for a in range(4):
            Q = about(Y, 90 * a)
            t.metal('derrick', O).bar(d0 + Q @ V(-w, 27 * k, w), d0 + Q @ V(w, 27 * k, w), 0.17, 0, 5)
            w2 = 5.6 + (1.2 - 5.6) * min(1, k + 0.133)
            t.metal('derrick', O).bar(d0 + Q @ V(-w, 27 * k, w), d0 + Q @ V(w2, 27 * min(1, k + 0.133), w2), 0.12, 0, 5)
    t.metal('derrick', K).block(d0 + V(0, 27.4, 0), (1.9, 0.9, 1.9), 0.2)
    ds = t.slide('drill', d0 + V(0, -2, 0), -Y, -9, 44)
    dr = t.spin('drill turn', d0, Y, 0.6, ds)
    t.metal('drill strings', 'pale steel', dr).bar(d0 + V(0, -34, 0), d0 + V(0, 14, 0), 0.38, 0.02, 10)
    t.metal('drill heads', K, dr).lathe([[0, -40], [0.9, -37.6], [1.7, -35.8], [1.7, -34.6], [0.9, -33.6], [0, -33.6]], d0, Y, 8)
    t.metal('travelling blocks', 'mustard', ds).block(d0 + V(0, 14.6, 0), (1.3, 1.1, 0.9), 0.2)
    lf = t.slide('lift', V(0, keel(12) - 4, 13), -Y, 0, 50.6)
    yf = keel(12) - 4
    t.tray('lifts', 'hull', O, lf).cube((0, yf - 0.4, 14), (5.0, 0.4, 4.2))
    t.hazard((0, yf - 0.4, 18.22), 9.6, 0.7, bone=lf)
    t.rail([(4.8, yf, 10), (4.8, yf, 18), (1.6, yf, 18)], 1.1, lf, 'mustard', 2.0, 0.05)
    t.rail([(-4.8, yf, 10), (-4.8, yf, 18), (-1.6, yf, 18)], 1.1, lf, 'mustard', 2.0, 0.05)
    bits.crate(t, lf, (-2.9, yf + 1.2, 12.6), (1.1, 1.15, 2.0), 'cobalt', 4)
    for sx in (1, -1):
        for z in (10.2, 17.8):
            t.rope('base', V(4.6 * sx, keel(z) + 2.2, z), lf, V(4.6 * sx, yf, z), 0.09)
    # hoses and chains that hang from it all the time
    for x, z, h, k in ((9, 18, 22, 2), (-10, -12, 27, -2), (7, -24, 19, 3), (-6, 24, 24, -3)):
        a = V(x, keel(z) + 4, z)
        t.tray('hoses', 'rubber', K).pipe([a, a + V(k, -h * 0.5, 1), a + V(k * 0.4, -h, -1.4), a + V(-k * 0.6, -h * 1.24, -1)], 0.34, 7)
    # ------------------------------------------------------------ cranes, a landing disc on the other horn, boats, masts, rails
    organs.crane(t, 'fore crane', (-10.6, dk(24) - 0.2, 24.5), 9, 30, 'mustard', r=0.62, lean=34)
    organs.crane(t, 'aft crane', (10.2, dk(-13.5), -14.8), 8, 26, 'mustard', r=0.55, lean=48)
    p = V(0, sheer(-62) + 3.6, -63)
    t.tray('landing disc', 'hull', N).lathe([[0, -1.6], [3, -1.6], [9.6, -0.5], [10, -0.3], [10, 0], [0, 0]], p, Y, 30)
    t.paint('landing marks', O).lathe([[7.2, 0.0], [7.2, 0.05], [8.0, 0.05], [8.0, 0.0]], p, Y, 30)
    for i in range(10):
        q = p + about(Y, i * 36) @ V(9.4, 0.12, 0)
        t.light('disc lamps', 'azure', 'base', False).ball(q, 0.24, 8, 5)
    for a in (25, -25, 155, -155):
        t.metal('disc struts', K).bar(p + about(Y, a) @ V(0, -0.8, 6.5), V(math.sin(math.radians(a)) * 2, sheer(-56) - 2, -54), 0.3, 0, 7)
    for z in (-26, -8, 9, 27):
        for sx in (1, -1):
            bx = beam_(z) * 1.09 + 1.5
            y0 = sheer(z) - 0.4
            t.paint('boats', O).slab([[-3.0, 0.5], [-2.2, -0.7], [2.2, -0.7], [3.2, 0.6]], bx * sx - 1.05, bx * sx + 1.05, 'x', 0.35, at=(0, y0, z))
            t.metal('davits', K).pipe([(bx * sx - 2.2 * sx, y0, z - 2), (bx * sx - 1.8 * sx, y0 + 2.6, z - 2), (bx * sx, y0 + 2.6, z - 2), (bx * sx, y0 + 0.6, z - 2)], 0.11, 6, curve=False)
            t.metal('davits', K).pipe([(bx * sx - 2.2 * sx, y0, z + 2), (bx * sx - 1.8 * sx, y0 + 2.6, z + 2), (bx * sx, y0 + 2.6, z + 2), (bx * sx, y0 + 0.6, z + 2)], 0.11, 6, curve=False)
    for sx in (1, -1):
        t.rail([(sx * (beam_(z) * 1.09 - 0.3), sheer(z), z) for z in np.linspace(-58, 58, 24)], 1.0, 'base', K, 3.2, 0.05)
    for x, z, h in ((3.4, 44, 16), (-2.6, 47, 11), (2.4, -48, 14)):
        t.metal('masts', K).bar((x, dk(z), z), (x, dk(z) + h, z), 0.16, 0, 6)
        t.lamp((x, dk(z) + h + 0.3, z), Y, 0.35, 'signal')
    for z in (-42, -24, -8, 8, 24, 42):  # portholes: rows of lit windows in the hull
        for sx in (1, -1):
            k, h = keel(z), sheer(z) - keel(z)
            t.windows((sx * (beam_(z) * 1.06 + 0.12), k + h * 0.85, z), 14, 2.2, about(Y, 90 * sx) @ about(X, 0))
    t.seat('lift', (2, yf + 0.05, 15.4), lf)
    t.seat('deck', (0, dk(0) + 0.05, 14))
    t.seat('bridge', c + V(0, 4.55, 5.5))
    organs.dress(t, 80, 12, names=('hull', 'topsides', 'thighs', 'shins', 'bridge', 'neck'), big=0.9)
    t.info['stance'] = {'fore crane': 40, 'aft crane': -70, 'lift': 22, 'drill': 14}
    return t


ALL = [halfmoon]
