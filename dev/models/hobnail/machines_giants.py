# The colossi: what the world is about. Each has a country of its own, one idea, and one outline you know from ten kilometres away.
#   Cloudwader (1,000 m)   its legs go up into the clouds; what they carry is only seen from above them
#   Millstone (420 m)      a town in a wheel
#   Lamplighter (300 m)    looks for people in the fog
#   Basker (300 m long)    eats snow and spits out ore
#   Graveyard Shift (270 m long)  a pit town on tracks, with a wheel of buckets
# Rules for things this big: one bold outline, few colours, and always something a person uses: a stair, a rail, a door, lit windows.
import math

import numpy as np

import bits
import organs
from castings import Forge, LineString, Point, Polygon, V, X, Y, Z, about, brick, cast, curve, ellipsoid, front, groove, limb, line, lofted, mirrored, place, plan, pockets, prism, rect, ribs, rounded, side, sink, skin, span, tube, turn, union, unit


def cloudwader():
    t = Forge('cloudwader', 'Cloudwader', 1000, kind='giant', about='It walks with its feet on the ground and its back in the sun, and drinks clouds. Whoever is born up there may never see the ground')
    L, B, O, K = 'cream', 'cobalt', 'signal', 'dark iron'
    # ------------------------------------------------------------ the body: a ray, 560 m from nose to tail and 640 m across
    zs = np.linspace(-250, 230, 33)
    wide = lambda z: float(np.interp(z, [-250, -210, -150, -90, -20, 60, 120, 170, 205, 230], [14, 34, 92, 200, 316, 270, 170, 104, 74, 52]))
    high = lambda z: float(np.interp(z, [-250, -180, -90, 0, 90, 170, 230], [10, 24, 48, 62, 58, 44, 22]))
    mid = lambda z: 862 + 26 * (z / 240) ** 2 * (1 if z > 0 else 1.6)
    droop = lambda x: -54 * (abs(x) / 320) ** 1.9
    def sec(z, k=1.0, lift=0.0):
        w, h, y = wide(z), high(z), mid(z)
        u = np.array([0, 0.12, 0.26, 0.42, 0.6, 0.78, 0.92, 1.0])
        lens = lambda q: (1 - q ** 1.25) ** 0.62
        core = lambda x: math.exp(-(x / 74) ** 2)
        lo = [(x, y + droop(x) - h * (0.20 * lens(x / w) + 0.62 * core(x)) * k) for x in u * w]
        hi = [(x, y + droop(x) + h * (0.16 * lens(x / w) + 0.40 * core(x) ** 1.5) * k + lift) for x in (u * w)[::-1]]
        return lo + hi
    body = lofted(ribs([(z, sec(z)) for z in zs]))
    up = lofted(ribs([(z, [(0, mid(z) + 0 - 1), *[(x, mid(z) + droop(x) - 1) for x in np.linspace(0.1, wide(z) * 1.05, 8)], *[(x, mid(z) + 160) for x in np.linspace(wide(z) * 1.05, 0, 8)]]) for z in zs]))
    # gills: long slots through the wings, where the cloud goes in
    slots = []
    for i in range(5):
        for sx in (1, -1):
            a = V((96 + i * 33) * sx, 0, 66 - i * 5)
            slots.append(place(prism(curve([(-7, -62 + i * 7, 1), (6, -70 + i * 7, 1), (9, 46 - i * 10, 1), (-4, 56 - i * 10, 1)]), 700, 1000), (np.column_stack([X * sx, Z, -Y * sx]) if sx > 0 else np.column_stack([X * sx, Z, Y]), V(a[0], 0, a[2]))) if False else brick((a[0], 850, a[2] - 10 + i), (5.5, 120, 58 - i * 7), about(Y, (8 + i * 5) * sx)))
    body = body - union(slots)
    wl = t.hinge('wing left', (150, 852, 0), Z, -14, 12)
    wr = t.hinge('wing right', (-150, 852, 0), Z, -12, 14)
    for name, m in (('base', body ^ brick((0, 870, 0), (150, 200, 400))), (wl, body ^ brick((551, 870, 0), (400, 200, 400))), (wr, body ^ brick((-551, 870, 0), (400, 200, 400)))):
        t.put(m ^ up, front(), B, name, 'back', 'hull', crease=26)
        t.put(m - up, front(), L, name, 'belly', 'hull', crease=26)
    for sx, b in ((1, wl), (-1, wr)):  # what covers the fold, and a bright edge along the wing
        t.put(cast(curve([(-150, 0, 1), (-60, 9), (60, 10), (118, 0, 1), (60, -8), (-60, -9)]), 13, ((0, 0.4), (3, 1))), (np.column_stack([Z, X * sx, -Y * sx]) if sx < 0 else np.column_stack([Z, X, Y]), V(150 * sx, 850, 0)), K, name='hinges', mat='metal')
        pts = [V((wide(z) + 1) * sx, mid(z) + droop(wide(z)), z) for z in np.linspace(-120, 112, 15)]
        t.tray('edges', 'hull', O, b).pipe(pts, 4.2, 6)
        for i, (x, y, z) in enumerate(pts[::2]):
            t.light('wing lamps', 'glow' if i % 2 else 'signal', b, False).ball((x + 5 * sx, y, z), 2.6, 8, 5)
        for i in range(5):  # nets behind the gills, wet and heavy, that hang down into the cloud
            x0, z0 = (99 + i * 33) * sx, 0 - i * 5
            bb = 'base' if x0 * sx < 150 else b
            y0 = mid(z0) + droop(x0) - 8
            drop = 120 - i * 13
            for q in range(7):
                u = q / 6 - 0.5
                t.metal('nets', K, bb, fine=True).bar((x0, y0, z0 + u * 92), (x0 + 3 * sx, y0 - drop * (1 - abs(u) * 0.8), z0 + u * 74), 0.5, 0, 4)
            for q in range(1, 6):
                r = 1 - q / 6 * 0.2
                t.metal('nets', K, bb, fine=True).pipe([(x0, y0 - drop * q / 6 * (1 - abs(u) * 0.8), z0 + u * 92 * r) for u in np.linspace(-0.5, 0.5, 7)], 0.45, 4, curve=False)
    # ------------------------------------------------------------ the head: a wide mouth, and over it the bridge
    lip = curve(mirrored([(0, 268), (30, 262), (58, 238, 1), (62, 214, 1), (30, 224), (0, 228)]))
    t.put(cast(lip, 7, ((0, 0.3), (2, 0.8), (5, 1)), 8), plan((0, mid(230) - 16, 0)), O, name='lip', mat='hull')
    t.put(cast(curve(mirrored([(0, 262), (24, 254), (47, 226, 1), (44, 196, 1), (0, 196)])), 8, ((0, 0.25), (3, 0.8), (7, 1)), 8), plan((0, mid(230) + 15, 0)), B, name='brow', mat='hull')
    for sx in (1, -1):
        for i in range(5):
            t.put(cast(curve([(0, -13, 1), (2.4, 0), (0, 13, 1), (-2.4, 0)]), 2.2), front(((i * 11 + 4) * sx, mid(230) - 1, 246 - i * 5)), K, name='baleen', mat='metal')
    c = V(0, mid(226) + 24, 232)
    h8 = lambda w, d, y, dz=0: [c + V(x, y, z + dz) for x, z in ((-w * 0.5, d), (w * 0.5, d), (w, d * 0.2), (w, -d), (-w, -d), (-w, d * 0.2))]
    t.canopy(h8(20, 13, 0) + h8(24, 17, 9, 1), 'base', K, 0.4, lambda n, m: abs(n[1]) > 0.8 or n[2] < -0.8, L, glass='dark')
    t.put(lofted([h8(26, 19, 9, 1), h8(26, 19, 11, 1), h8(14, 9, 16)]), front(), L, name='bridge roof', mat='hull', crease=20)
    for k in range(3):
        for sx in (1, -1):
            for i in range(6):
                z = 188 - i * 34
                x = min(wide(z), 88) * 0.86
                t.windows((x * sx * 0.98, mid(z) - high(z) * 0.2 - k * 7 - 4, z), 26, 4.6, about(Y, 90 * sx) @ about(X, 24)) if False else None
    # ------------------------------------------------------------ a tail with a tall fin, and a long whip that steers
    fin = curve([(-120, 0, 1), (-160, 26), (-206, 112, 1), (-244, 122, 1), (-232, 60), (-236, 4, 1)])
    t.put(cast(fin, [(-244, 1.6), (-180, 5.5), (-120, 2)], ((0, 0.25), (3, 0.8), (9, 1)), 8), side((0, mid(-180) + 4, 0)), O, name='fin', mat='hull')
    t.put(cast(fin.intersection(rect(-260, 74, -100, 90)).buffer(-0.1), [(-244, 1.8), (-180, 5.8), (-120, 2.3)], ((0, 0.3), (3, 0.85), (9, 1)), 8), side((0, mid(-180) + 4, 0)), L, name='fin band', mat='hull')
    w0 = t.hinge('tail', (0, mid(-245), -245), Y, -30, 30)
    organs.trunk(t, w0, [V(0, mid(-245), -238), V(0, mid(-245) - 8, -300), V(0, mid(-245) - 30, -370), V(0, mid(-245) - 40, -440)], [13, 9, 6, 3.4], 12, B, K, 'tail')
    t.light('warning lamps', O, w0, False).ball((0, mid(-245) - 40, -446), 5, 10, 6)
    # ------------------------------------------------------------ the town on its back, which has never been in the shade
    ground = lambda x, z: mid(z) + droop(x) + high(z) * (0.16 * (1 - (abs(x) / wide(z)) ** 1.25) ** 0.62 + 0.40 * math.exp(-(x / 74) ** 2) ** 1.5)
    rng = np.random.default_rng(21)
    cols, roofs = ['cream', 'sand', 'coral', 'mint', 'cream', 'mustard'], ['copper', 'dark teal', 'hull red', 'copper']
    n = 0
    for i in range(420):
        x, z = rng.normal(0, 40), rng.uniform(-150, 150)
        if abs(x) > 92 or abs(x) < 7 or math.hypot(x, z - 62) < 32 or math.hypot(x + 0, z + 60) < 26:
            continue
        w, d = rng.uniform(4, 6.2), rng.uniform(4, 6.4)
        spot = (x, z, max(w, d))
        if any(math.hypot(x - a, z - b) < r + spot[2] + 2.2 for a, b, r in t.__dict__.setdefault('taken', [])):
            continue
        t.taken.append(spot)
        h = rng.uniform(3, 6) + 10 * math.exp(-((x / 40) ** 2 + ((z + 20) / 60) ** 2)) * rng.random()
        G = [ground(x + a * w, z + b * d) for a in (-1, 1) for b in (-1, 1)]
        organs.house(t, 'base', (x, max(G) - 0.2, z), (w, h + 1, d), cols[n % 6], None, about(Y, rng.uniform(-20, 20)), front=-90 if x > 0 else 90, foot=max(G) - min(G) + 2)
        n += 1
        if n >= 56:
            break
    del t.taken
    t.metal('street', 'dark cream').slab([[-4, -160], [4, -160], [4, 170], [-4, 170]], 0, 0.5, 'y', at=(0, ground(0, 0) + 0.4, 0)) if False else None
    p = V(0, ground(0, 62), 62)  # a pond of drunk cloud, and the tower with its windmill
    t.metal('pond rim', 'brass').lathe([[24, -3], [27, -3], [27, 1.4], [24, 1.4]], p, Y, 36)
    t.tray('pond', 'pane', 'azure').lathe([[24.2, 0.5], [0, 0.5]], p, Y, 36)
    b = V(0, ground(0, -60) - 2, -60)
    t.tray('tower', 'hull', L).lathe([[15, 0], [13, 6], [9.5, 22], [8, 58], [11, 64], [11, 68], [0, 68]], b, Y, 24)
    for y in (18, 38):
        r0, r1 = np.interp([y, y + 9], [6, 22, 58], [13, 9.5, 8])
        t.tray('tower bands', 'hull', O).lathe([[r0 + 0.15, y], [r1 + 0.15, y + 9]], b, Y, 24)
    t.rail([b + about(Y, a) @ V(10.6, 68, 0) for a in range(0, 360, 24)], 1.3, 'base', K, 4, 0.12, closed=True)
    t.metal('tower roof', 'copper').lathe([[9, 68], [9, 78], [11, 78.5], [5, 88], [1, 100], [0, 101]], b, Y, 20)
    for a in range(0, 360, 45):
        t.windows(b + about(Y, a) @ V(0, 73, 9.05), 6, 5, about(Y, a))
    ml = t.spin('mill', b + V(0, 52, 13), Z, 0.03)
    t.metal('mill hubs', K, ml).lathe([[0, -6], [2.4, -6], [3.4, 0], [2, 3], [0, 4]], b + V(0, 52, 13), Z, 14)
    for i in range(6):
        R = about(Z, i * 60)
        t.put(cast(curve([(-0.7, 3, 1), (0.7, 3, 1), (4.6, 20), (3.2, 33, 1), (-1.4, 31, 1), (-1.8, 14)]), 0.4), (R @ about(Y, 24), b + V(0, 52, 14)), L if i % 2 else O, ml, 'sails', 'hull')
    # ------------------------------------------------------------ four legs: each shin is a tower 640 m high that you could live in
    for i, (sx, sz, ph) in enumerate(((1, 1, 0.0), (-1, 1, 0.5), (1, -1, 0.75), (-1, -1, 0.25))):
        hip, knee, ankle = V(70 * sx, 838, 92 * sz - 6), V(214 * sx, 700, 178 * sz - 6), V(196 * sx, 34, 186 * sz - 6)
        y, th, sh, ft, out, across = t.leg(f'leg {i + 1}', hip, knee, ankle, 'base', (-42, 42), (-32, 32), (-34, 34), 34, ph)
        t.metal('hips', K, y).lathe([[0, -34], [20, -34], [26, -26], [26, 22], [18, 30], [0, 30]], hip, Y, 26)
        t.hub(hip, across, 19, 26, th, O, K, 12)
        u = knee - hip
        bow = np.cross(across, unit(u))
        bow = bow if bow[1] > 0 else -bow
        organs.trunk(t, th, [hip + u * 0.02, hip + u * 0.35 + bow * 18, hip + u * 0.72 + bow * 14, knee], [15, 24, 20, 17], 5, B, K, 'thighs', start=0.1, sides=20)
        t.hub(knee, across, 23, 30, sh, O, K, 14)
        w = ankle - knee
        o2 = np.cross(across, unit(w))
        o2 = o2 if o2 @ out > 0 else -o2
        path = lambda q: knee + w * q + o2 * 26 * math.sin(math.pi * min(1, q * 1.15)) ** 1.0 * (1 - q) ** 0.6
        rad = lambda q: float(np.interp(q, [0, 0.08, 0.24, 0.5, 0.8, 0.94, 1], [15, 23, 25, 17.5, 12.5, 11.5, 14]))
        # the shaft, with a hollow side where the lift runs
        n_ = 15
        for k in range(n_):
            q0, q1 = 0.03 + 0.95 * k / n_, 0.03 + 0.95 * (k + 1.0) / n_
            rings = []
            for q in np.linspace(q0, q1, 4):
                f = (q - q0) / (q1 - q0)
                r = rad(q) * (0.94 + 0.1 * f ** 2)
                e = path(q)
                rings.append([tuple(e + across * math.cos(h) * r + o2 * math.sin(h) * r * 1.12) for h in np.linspace(0, math.tau, 20, endpoint=False)])
            t.put(lofted(rings), front(), O if k in (4, 11) else (B if k < 2 or k > 13 else L), sh, 'shins', 'hull', crease=30)
            e, r = path(q1), rad(q1) * 1.07
            t.put(lofted([[tuple(e + unit(w) * dz + across * math.cos(h) * r * m + o2 * math.sin(h) * r * 1.12 * m) for h in np.linspace(0, math.tau, 20, endpoint=False)] for dz, m in ((-1.6, 1.0), (-1.2, 1.05), (1.2, 1.05), (1.6, 0.98))]), front(), K, sh, 'collars', 'metal', crease=30)
            if k % 3 == 1:  # a landing all round, with a rail and lamps: this is what says how big it is
                g = [e + across * math.cos(h) * r * 1.34 + o2 * math.sin(h) * r * 1.46 for h in np.linspace(0, math.tau, 21)[:-1]]
                t.put(lofted([[tuple(p - Y * 0.6) for p in g], [tuple(p) for p in g]]) if g[0][1] < 1e9 else None, front(), K, sh, 'landings', 'metal')
                t.rail(g, 1.3, sh, 'brass', 4, 0.12, closed=True)
                for j in range(0, 20, 4):
                    t.light('landing lamps', 'glow', sh, False).ball(g[j] + Y * 2.4, 0.8, 8, 5)
            f = unit(o2 - Y * (o2 @ Y))
            rot = np.column_stack([np.cross(Y, f), Y, f])
            t.windows(path((q0 + q1) / 2) + o2 * rad((q0 + q1) / 2) * 1.13, 12, 5, rot, sh)
            t.windows(path((q0 + q1) / 2) - o2 * rad((q0 + q1) / 2) * 1.13 + Y * 9, 12, 5, rot @ about(Y, 180), sh)
        for s in (1, -1):  # rails of the lift, and pipes as thick as a train
            t.metal('lift rails', 'brass', sh).pipe([path(q) + o2 * (rad(q) * 1.12 + 2.6) + across * 3.4 * s for q in np.linspace(0.08, 0.95, 12)], 0.5, 5)
            t.metal('mains', K, sh).pipe([path(q) + across * s * (rad(q) * 1.06 + 2.2) - o2 * 2 for q in np.linspace(0.05, 0.97, 12)], 2.1, 8)
        lf = t.slide(f'lift {i + 1}', path(0.5) + o2 * (rad(0.5) * 1.12 + 4), unit(w), -250, 280, sh)
        cc = path(0.5) + o2 * (rad(0.5) * 1.12 + 4.4)
        t.tray('lifts', 'hull', O, lf).cube(cc, (3.6, 4.6, 2.4), rot)
        t.light('lift lamps', 'glow', lf, False).cube(cc + f * 2.42 + Y * 0.6, (2.8, 2.2, 0.1), rot)
        n1 = -o2
        ea, eb = hip + u * 0.42 - bow * 16, path(0.12) + n1 * 27
        t.metal('ram lugs', K, th).bar(hip + u * 0.42, ea, 5, 0.4, 10)
        t.piston(th, ea, sh, eb, 4.6, near=knee, sides=14)
        # the foot: a hoof in three parts, as big as a village
        g = ankle - Y * 34
        t.metal('ankles', K, ft).ball(ankle, 14.5, 20, 12)
        t.tray('feet', 'hull', B, ft).lathe([[0, 34], [10, 33], [13, 26], [20, 15], [30, 9], [33, 4], [31, 0], [0, 0]], g, Y, 30)
        for q in range(3):
            R = about(Y, math.degrees(math.atan2(out[0], out[2])) + (q - 1) * 74)
            toe = curve([(12, 25, 1), (30, 20), (52, 10), (66, -5, 1), (50, -7, 1), (20, -5, 1)])
            t.put(cast(toe, [(12, 11), (50, 8.5), (66, 2.5)], ((0, 0.4), (3, 1)), 6), (R @ side()[0], g), L, ft, 'toes', 'hull')
            t.put(cast(curve([(50, 11, 1), (60, 5.4), (74, -8, 1), (57, -7, 1), (52, 2, 1)]), [(50, 9.4), (74, 1.4)], ((0, 0.4), (2, 1)), 6), (R @ side()[0], g), O, ft, 'claws', 'hull')
        t.rail([g + about(Y, a) @ V(31.4, 8.2, 0) for a in range(0, 360, 20)], 1.3, ft, 'brass', 4, 0.12, closed=True)
        t.seat(f'foot {i + 1}', g + Y * 9, ft)
    t.seat('back', (3, ground(3, 104) + 0.2, 104))
    organs.dress(t, 130, 4, names=('shins', 'thighs', 'feet', 'toes'), big=1.5, boxes=1.4)
    organs.dress(t, 60, 5, names=('belly',), big=1.6, walls=1.1, rails=0.3, keep=lambda p, n: n[1] < -0.2)
    t.info['stance'] = {'wing left': 4, 'wing right': -4, 'tail': 10, 'lift 1': 140, 'lift 2': -120, 'lift 3': 200, 'lift 4': 30}
    return t


def bolts(t, bone, c, r, big, n=5):
    for i in range(n):
        o = about(X, i * 360 / n)
        t.metal('wheel bolts', 'iron', bone).bar(V(*c) + o @ V(0, r, 0) - X * big, V(*c) + o @ V(0, r, 0) + X * big, big, 0, 6)


def roller(t, name, at, r):
    """A wheel that turns with the track that was made last."""
    b = t.spin(name, at, X, 0)
    t.belts[-1]['turn'].append([b, r])
    return b


def millstone():
    t = Forge('millstone', 'Millstone', 420, kind='giant', about='A town in a wheel. It has rolled up and down the same canyon for three hundred years, and the canyon is its rut')
    R0, C, R_, L, K, O = 210, V(0, 210, 0), 'hull red', 'cream', 'dark iron', 'mustard'
    wh = t.spin('wheel', C, X, 0.0)
    # ------------------------------------------------------------ the tyre
    t.tray('tyre', 'hull', R_, wh).lathe([[R0 - 34, -24], [R0 - 30, -33], [R0 - 10, -38], [R0 - 4, -34], [R0 - 4, 34], [R0 - 10, 38], [R0 - 30, 33], [R0 - 34, 24], [R0 - 34, -24]], C, X, 96)
    for s in (1, -1):
        t.tray('tyre bands', 'hull', L, wh).lathe([[R0 - 26, 34.4 * s], [R0 - 14, 37.4 * s]], C, X * 1, 96) if s > 0 else t.tray('tyre bands', 'hull', L, wh).lathe([[R0 - 14, -37.4], [R0 - 26, -34.4]], C, X, 96)
        t.metal('tyre rims', K, wh).hoop(C + X * 27 * s, X, R0 - 34, 2.2, 96, 6)
    for i in range(48):
        F = about(X, i * 7.5)
        for s in (1, -1):
            t.put(cast(curve([(-4.6, -6, 1), (4.6, -6, 1), (3.4, 5, 1), (-3.4, 5, 1)]), 17, ((0, 0.6), (1.4, 1)), 6), (F @ side()[0] @ np.eye(3), C + F @ V(18.5 * s, R0 - 4.5, 0) + F @ V(0, 0, 6.5 * s)), K, wh, 'cleats', 'metal') if i % 1 == 0 else None
        a = i * 7.5 + 3.75
        G = about(X, a)
        for s in (1, -1):
            for q in (0, 1):
                nrm = np.column_stack([G @ Z * -s, G @ Y, X * s])
                t.windows(C + X * 38.6 * s * (0.985 if q else 0.965) + G @ V(0, R0 - 12 - q * 9 + 0, 0) + X * 0.5 * s, 17, 4.4, nrm, wh) if q == 0 else None
            t.light('rim lamps', 'glow', wh, False).ball(C + G @ V(28.5 * s, R0 - 35.4, 0), 1.0, 8, 5) if i % 2 == 0 else None
    # ------------------------------------------------------------ seven spokes, bent as if it had stopped suddenly
    for i in range(7):
        F = about(X, i * 360 / 7)
        sp = curve([(-13, 34, 1), (13, 30, 1), (19, 84), (12, 134), (16, 178, 1), (-14, 178, 1), (-7, 130), (-3, 84)])
        W = 12
        m = cast(sp, W, ((0, 0.45), (3, 1)), 6)
        m = sink(m, pockets(sp.buffer(-3.4), [[(-20, 72), (40, 62)], [(-20, 118), (40, 126)]], 2.4, 1.2, 2.5), W, 5, 1)
        t.put(m, (F @ side()[0], C), L if i else O, wh, 'spokes', 'hull')
        t.put(cast(sp.intersection(rect(-40, 140, 40, 154)).buffer(-0.05), W + 0.3, ((0, 0.45), (3, 1)), 6), (F @ side()[0], C), R_, wh, 'spoke bands', 'hull')
        for s in (1, -1):
            t.metal('spoke pipes', K, wh).pipe([C + F @ V(s * 14, 34, -8), C + F @ V(s * 14, 84, 2), C + F @ V(s * 14, 134, -4), C + F @ V(s * 14, 178, -8)], 1.4, 7)
        # stairs and lamps along it
        for q in np.linspace(48, 168, 7):
            t.light('spoke lamps', 'glow', wh, False).ball(C + F @ V(10.6, q, 3), 0.7, 8, 5).ball(C + F @ V(-10.6, q, 3), 0.7, 8, 5)
    # ------------------------------------------------------------ houses that hang in the rim like seats in a fairground wheel, and so stay level.
    # Two in every gap, a third of the gap from either spoke: 150 m from the axle a spoke is 44 m away, and a house needs 23 all round
    cols = ['sand', 'coral', 'mint', 'cream', 'teal', 'mustard', 'cream']
    for i in range(14):
        F = about(X, (i // 2 + (1 + i % 2) / 3) * 360 / 7)
        p = C + F @ V(0, R0 - 60, 0)
        for s in (1, -1):
            t.metal('yokes', K, wh).bar(C + F @ V(17 * s, R0 - 33.5, 9), p + X * 17 * s, 1.3, 0, 8).bar(C + F @ V(17 * s, R0 - 33.5, -9), p + X * 17 * s, 1.3, 0, 8)
        g = t.hinge(f'house {i + 1}', p, X, -100000, 100000, wh)
        t.metal('axles', K, g).bar(p - X * 18, p + X * 18, 1.5, 0, 10)
        w, d = 10.5 + i % 3 * 0.8, 8 + i % 2 * 1.6
        t.metal('floors', K, g).cube(p + V(0, -17, 0), (w + 2.4, 0.7, d + 3.4))
        for sx in (1, -1):
            for sz in (1, -1):
                t.metal('hangers', K, g).bar(p + V(14.4 * sx, 0, 0), p + V((w + 1.8) * sx, -17, (d + 2.4) * sz), 0.5, 0, 6)
        h = 4 + i % 4
        organs.house(t, g, p + V(0, -16.3, 0), (w * 0.8, h, d * 0.8), cols[i % 7], ('copper', 'dark teal', 'hull red')[i % 3])
        t.rail([p + V(x, -16.3, z) for x, z in ((-w - 2.1, -d - 3), (w + 2.1, -d - 3), (w + 2.1, d + 3), (-w - 2.1, d + 3))], 1.2, g, 'brass', 4, 0.1, closed=True)
        t.lamp(p + V(0, -18, 0), -Y, 1.0, 'glow', g)
    # ------------------------------------------------------------ the hub. The axle stands still and the wheel turns on it, so whatever hangs
    # from the axle has to hang outside the spokes (they and their pipes reach 15.4 m out): the old town is two halves, one on
    # each end of the axle, with a street through the axle from one to the other. The halves are heavy, and that is what the
    # motors push against: a pinion on each half drives the ring of teeth on the hub
    t.metal('hubs', K, wh).lathe([[22.6, -15], [40, -13], [43, -8], [43, 8], [40, 13], [22.6, 15]], C, X, 48)
    t.metal('bearings', 'pale steel').lathe([[14, -16], [22, -16], [22, 16], [14, 16]], C, X, 40)
    t.metal('axle', 'iron').lathe([[5, -68], [15, -68], [15, 68], [5, 68], [5, -68]], C, X, 28)
    ring, pin = 69, 12  # teeth, 4.2 m apart: the pinion goes round 5.75 times for one turn of the wheel (life.js)
    tooth = lambda r, n, wide: [[-r * np.pi / n * 0.52, r - 2.2], [r * np.pi / n * 0.52, r - 2.2], [r * np.pi / n * 0.3, r + wide], [-r * np.pi / n * 0.3, r + wide]]
    for s in (1, -1):
        t.metal('gear rings', 'iron', wh).lathe([[36, 12 * s], [44.6, 12 * s], [44.6, 19.4 * s], [36, 19.4 * s], [36, 12 * s]][::s], C, X, 69)
        for i in range(ring):
            t.metal('teeth', 'pale steel', wh).slab([[z, y] for z, y in tooth(46, ring, 1.0)], 16.4 * s, 19.4 * s, 'x', 0.1, rot=about(X, i * 360 / ring), at=C) if s > 0 else t.metal('teeth', 'pale steel', wh).slab([[z, y] for z, y in tooth(46, ring, 1.0)], -19.4, -16.4, 'x', 0.1, rot=about(X, i * 360 / ring), at=C)
        q = C - Y * 54
        pi_ = t.spin(f"pinion {'left' if s > 0 else 'right'}", q + X * 18 * s, X, 0)
        t.metal('pinions', 'iron', pi_).bar(q + X * 16.6 * s, q + X * 19.2 * s, 6.4, 0.2, 24)
        for i in range(pin):
            t.metal('teeth', 'pale steel', pi_).slab([[z, y] for z, y in tooth(8, pin, 0.9)], min(16.6 * s, 19.2 * s), max(16.6 * s, 19.2 * s), 'x', 0.1, rot=about(X, i * 360 / pin), at=q)
        t.metal('motors', O).bar(q + X * 19.6 * s, q + X * 26 * s, 4.6, 0.6, 20)
        # the half that hangs here: two cheeks on the axle, a street between them, and houses round it
        w = curve([(-13, -60, 1), (13, -60, 1), (12, -34), (17, -8), (16, 6), (8, 17), (-8, 17), (-16, 6), (-17, -8), (-12, -34)])
        for x, h in ((29.5, 3.4), (57, 3.4)):
            m = cast(w, h, ((0, 0.4), (1.6, 1)), 6)
            t.put(sink(m, pockets(w.buffer(-3), [[(-30, -40), (30, -40)], [(-30, -22), (30, -22)]], 2.0, 0.6, 2), h, 1.2, 0.6), (side()[0], C + X * x * s), L, name='cheeks', mat='hull')
        for x in (24.4, 34, 51.6, 62.4):
            t.tray('collars', 'hull', O).lathe([[14, x - 1.1], [18, x - 0.8], [18, x + 0.8], [14, x + 1.1]], C, X, 30) if s > 0 else t.tray('collars', 'hull', O).lathe([[14, -x - 1.1], [18, -x - 0.8], [18, -x + 0.8], [14, -x + 1.1]], C, X, 30)
        f, M, H = C - Y * 60, 43.5 * s, 20.5
        keel = lofted([[(M + x * H, f[1] - 26, zz) for x, zz in ((-0.4, -9), (0.4, -9), (0.4, 9), (-0.4, 9))], [(M + x * H, f[1] - 13, zz) for x, zz in ((-0.85, -24), (0.85, -24), (0.85, 24), (-0.85, 24))], [(M + x * H, f[1] - 2, zz) for x, zz in ((-1, -33), (1, -33), (1, 33), (-1, 33))], [(M + x * H, f[1] + 1, zz) for x, zz in ((-1, -33), (1, -33), (1, 33), (-1, 33))]])
        t.put(keel, front(), R_, name='old town', mat='hull', crease=20)
        t.rail([(M + x, f[1] + 1, z) for x, z in ((-H + 0.8, -32), (H - 0.8, -32), (H - 0.8, 32), (-H + 0.8, 32))], 1.2, 'base', 'brass', 4, 0.1, closed=True)
        for i, (x, z, a, d) in enumerate(((-6, 23, 8, 7), (11, 23, 6, 6), (0.5, 0, 7, 5.5), (-10, -23, 6, 7), (7, -23, 8, 6))):
            organs.house(t, 'base', (M + x * s, f[1] + 1, z), (a, 8, d), cols[(i + (2 if s > 0 else 5)) % 7], ('copper', 'dark teal')[i % 2], about(Y, i * 5 - 10))
        for zz in (-22, 0, 22):
            t.windows((M + 19.6 * s, f[1] - 8, zz), 13, 4.4, about(Y, 90 * s) @ about(X, 22))
        for z in (1, -1):
            t.windows((M, f[1] - 8, 29.4 * z), 24, 4.4, about(Y, 0 if z > 0 else 180) @ about(X, 34))
        for z, h in ((28, 24), (-28, 19)):
            t.tray('funnels', 'hull', O).lathe([[2.2, 0], [1.8, h * 0.9], [2.2, h * 0.92], [2.2, h], [1.5, h], [1.5, h * 0.9], [0, h * 0.9]], (M + 17 * s, f[1] + 1, z), Y, 16)
        # up to the end of the axle, and through it to the other half
        t.metal('landings', K).cube(C + V(71.5 * s, -5.6, 0), (4.2, 0.5, 6)).bar(C + V(66 * s, -13, 4), C + V(74 * s, -6, 5), 0.6, 0, 6).bar(C + V(66 * s, -13, -4), C + V(74 * s, -6, -5), 0.6, 0, 6)
        t.rail([C + V(67.6 * s, -5.1, 5.8), C + V(75.4 * s, -5.1, 5.8), C + V(75.4 * s, -5.1, -4)], 1.2, 'base', 'brass', 3, 0.08)
        t.metal('landings', K).cube(C + V(65.5 * s, -59.4, 0), (3.4, 0.4, 4))
        t.metal('ladder posts', K).bar(C + V(67.3 * s, -59, -4.6), C + V(67.3 * s, -5.8, -4.6), 0.35, 0, 6)
        t.ladder(C + V(67.3 * s, -59, -5.2), C + V(67.3 * s, -5.1, -5.2), -Z, 0.7, 'base', 'brass', 0.45)
        for x in (12, 34, 56):
            t.light('street lamps', 'glow', 'base', False).ball(C + V(x * s, 4.6, 0), 0.5, 8, 5)
        an = t.slide(f"anchor {'left' if s > 0 else 'right'}", V(M + 9 * s, f[1] - 24, 0), -Y, -20, 90)
        z0 = V(M + 9 * s, f[1], 0)
        t.metal('anchors', K, an).bar(z0 - Y * 18, z0 - Y * 48, 0.9, 0, 8).lathe([[0, -68], [3.6, -62], [8, -55], [8, -51], [2.6, -48], [0, -48]], z0, Y, 14)
        for zz in (1, -1):  # searchlights on the end of the axle, forwards and back
            t.lamp(C + V(64 * s, 6, 17 * zz), V(0, -0.2, zz), 4.4, 'glow')
            t.metal('lamp arms', K).bar(C + V(62.4 * s, 4, 12 * zz), C + V(64 * s, 6, 15.6 * zz), 1.3, 0, 8)
        t.light('warning lamps', 'signal', wh, False).ball(C + V(37 * s, 0, R0 - 6), 2.4, 8, 5).ball(C + V(37 * s, 0, -R0 + 6), 2.4, 8, 5)
    t.seat('old town', (43.5, C[1] - 58.9, 10.4))
    t.seat('the street in the axle', (0, C[1] - 4.9, 0))
    organs.dress(t, 90, 6, names=('spokes', 'tyre bands', 'cheeks', 'old town'), big=1.2)
    organs.dress(t, 40, 7, names=('tyre',), big=1.3, walls=1.1, lights=0, keep=lambda p, n: abs(n[0]) > 0.5)
    return t


def lamplighter():
    t = Forge('lamplighter', 'Lamplighter', 300, kind='giant', about='They walk the fog in a line and look for people who are lost. Nobody has ever asked what they do with them')
    K, G, B, L, O = 'dark iron', 'bottle', 'brass', 'cream', 'signal'
    # ------------------------------------------------------------ four legs with the knees above the back
    for i, (sx, sz, ph) in enumerate(((1, 1, 0.0), (-1, 1, 0.5), (1, -1, 0.75), (-1, -1, 0.25))):
        d = unit(V(sx, 0, sz * 1.05))
        hip, knee, ankle = V(15 * sx, 150, 20 * sz), d * 74 + V(0, 206, 0), d * 92 + V(0, 8, 0)
        y, th, sh, ft, out, across = t.leg(f'leg {i + 1}', hip, knee, ankle, 'base', (-50, 50), (-36, 36), (-34, 34), 8, ph)
        t.metal('hips', K, y).lathe([[0, -10], [7, -10], [8.6, -7], [8.6, 7], [6, 10], [0, 10]], hip, Y, 20)
        u, w = knee - hip, ankle - knee
        bow = np.cross(across, unit(u))
        bow = bow if bow[1] > 0 else -bow
        th_ = limb(float(np.linalg.norm(u)), 7, 6, [(0.25, 9.5), (0.6, 7.5)], [(0.3, 5.0), (0.7, 4.6)])
        t.put(sink(cast(th_, [(0, 5.4), (80, 4.2)], ((0, 0.4), (1.6, 1)), 5), pockets(th_.buffer(-1.6), [[(28, -20), (24, 20)], [(52, -20), (57, 20)]], 1.4, 0.8, 1.2), 5, 1.4, 0.5), span(hip, knee, bow), G, th, 'thighs', 'hull')
        t.hub(hip, across, 6.2, 7.0, th, B, K, 10)
        t.hub(knee, across, 6.6, 7.2, sh, B, K, 10)
        o2 = np.cross(across, unit(w))
        o2 = o2 if o2 @ out > 0 else -o2
        pt = lambda q: knee + w * q + o2 * 13 * math.sin(math.pi * q ** 0.75)
        r = lambda q: float(np.interp(q, [0, 0.12, 0.3, 0.6, 1], [4.4, 7.2, 6.4, 3.6, 2.9]))
        q_ = np.linspace(0.02, 0.98, 13)
        organs.trunk(t, sh, [pt(0.03), pt(0.18), pt(0.36)], [5, 7.4, 5.4], 3, G, B, 'shins', start=0.0)
        t.metal('shanks', K, sh).pipe([pt(q) for q in np.linspace(0.3, 0.98, 9)], 2.5, 10)
        for q in (0.5, 0.68, 0.86):
            t.tray('shin rings', 'hull', L if q != 0.68 else O, sh).lathe([[2.7, -5], [3.9, -4], [3.9, 4], [2.7, 5]], pt(q), unit(pt(q + 0.02) - pt(q - 0.02)), 18)
        t.metal('tendons', 'pale steel', sh).pipe([pt(q) - o2 * (r(q) + 1.6) for q in np.linspace(0.08, 0.94, 9)], 0.7, 6)
        ea, eb = hip + u * 0.46 - bow * 5.5, pt(0.15) - o2 * 8.6
        t.piston(th, ea, sh, eb, 1.5, near=knee, sides=12)
        t.metal('ankles', K, ft).ball(ankle, 4.2, 14, 8)
        for q in range(4):
            R = about(Y, math.degrees(math.atan2(out[0], out[2])) + (0, 62, -62, 180)[q])
            toe = curve([(-2, 11, 1), (3, 11), (13, 5.4), (25, -2.4, 1), (14, 0.6), (0, 4, 1)]) if q < 3 else curve([(-2, 11, 1), (3, 10), (10, 3), (15, -2, 1), (8, 0.6), (0, 4, 1)])
            t.put(cast(toe, 2.0, ((0, 0.4), (0.8, 1)), 5), (R @ side()[0], ankle - Y * 8), K, ft, 'toes', 'metal')
    # ------------------------------------------------------------ the body: a boat-tailed hull, high in front, with a lit gallery round it
    rows = []
    for z in np.linspace(-58, 40, 17):
        k = (z + 58) / 98
        w = 19 * math.sin(math.pi * min(1, 0.06 + k * 0.92)) ** 0.62
        y, h = 148 + 16 * k ** 2, 6 + 16 * math.sin(math.pi * min(1, 0.05 + k * 0.9)) ** 0.8
        rows.append((z, [(0, y - h), (w * 0.62, y - h * 0.86), (w, y - h * 0.2), (w * 0.97, y + h * 0.3), (w * 0.6, y + h * 0.86), (0, y + h)]))
    hull = lofted(ribs(rows))
    cut = lambda a, b: place(prism(curve([(z, 148 + 16 * ((z + 58) / 98) ** 2 + a, 1) for z in np.linspace(-62, 44, 15)] + [(z, 148 + 16 * ((z + 58) / 98) ** 2 + b, 1) for z in np.linspace(44, -62, 15)]), -40, 40), side())
    t.put(hull ^ cut(-3.4, 60), front(), G, name='hull', mat='hull', crease=26)
    t.put(hull ^ cut(-8, -3.4), front(), L, name='band', mat='hull', crease=26)
    t.put(hull ^ cut(-60, -8), front(), 'dark bottle', name='keel', mat='hull', crease=26)
    for sx in (1, -1):
        pts = []
        for z in np.linspace(-44, 32, 9):
            k = (z + 58) / 98
            pts.append(V((19 * math.sin(math.pi * min(1, 0.06 + k * 0.92)) ** 0.62 + 3.2) * sx, 148 + 16 * k ** 2 - 8, z))
        t.metal('galleries', K).pipe([p - X * 1.5 * sx - Y * 1.3 for p in pts], 1.1, 5)
        rings = [[p + X * 0.15 * sx, p - X * 4.4 * sx, p - X * 4.4 * sx - Y * 0.35, p + X * 0.15 * sx - Y * 0.35] for p in pts]
        t.tray('gallery decks', 'hull', K).loft([r[::-sx] for r in rings])  # what you walk on
        t.rail(pts, 1.1, 'base', B, 3, 0.07)
        for a, b in zip(pts[1:-1], pts[2:]):
            f = unit(np.cross(Y, b - a)) * (1 if sx < 0 else -1)
            f = f if f[0] * sx > 0 else -f
            t.windows((a + b) / 2 + Y * 2.6 - f * 2.6, 8.4, 2.6, np.column_stack([np.cross(Y, f), Y, f]))
            t.light('gallery lamps', 'glow', 'base', False).ball(a + Y * 3.2 - f * 1.6, 0.4, 8, 5)
    # what it burns: tanks in a row along the back, like the spines of a fish
    for i, (z, r) in enumerate(((14, 6.4), (1, 7.2), (-13, 6.6), (-26, 5.4), (-37, 4.2))):
        y = 148 + 16 * ((z + 58) / 98) ** 2 + 13 - i * 1.5
        t.tray('tanks', 'hull', B if i % 2 else 'copper').ball((0, y + r * 0.6, z), r, 20, 12)
        t.metal('tank straps', K).hoop((0, y + r * 0.6, z), Z, r * 1.01, 0.4, 24, 5)
        t.put(cast(curve([(-r * 0.7, 0, 1), (-r * 1.4, r * 1.5, 1), (r * 0.6, 0, 1)]), 0.5), side((0, y + r * 1.4, z)), O, name='spines', mat='hull')
    tl = t.hinge('tail', (0, 148, -56), X, -20, 20)
    organs.trunk(t, tl, [V(0, 148, -54), V(0, 150, -76), V(0, 162, -96), V(0, 184, -108)], [4.6, 3.6, 2.6, 1.6], 8, G, B, 'tail')
    t.light('warning lamps', O, tl, False).ball((0, 187, -109), 2.0, 10, 6)
    # ------------------------------------------------------------ the neck: three long bones that rise, bend over, and hold out the lamp
    n0 = V(0, 170, 30)
    sw = t.hinge('neck turn', n0, Y, -70, 70)
    t.metal('neck foot', K, sw).lathe([[9, -8], [11, -4], [11, 2], [8, 5], [0, 5]], n0, Y, 22)
    a0, a1, a2, a3 = n0 + Y * 3, V(0, 238, 12), V(0, 290, 44), V(0, 276, 92)
    n1 = t.hinge('neck low', a0, X, -24, 34, sw)
    n2 = t.hinge('neck high', a1, X, -34, 30, n1)
    n3 = t.hinge('neck top', a2, X, -30, 40, n2)
    for b, p, q, r0, r1, col, bend in ((n1, a0, a1, 6.6, 5.0, G, -7), (n2, a1, a2, 5.2, 4.2, G, -5), (n3, a2, a3, 4.4, 3.2, G, 6)):
        w = q - p
        o = unit(np.cross(X, w))
        organs.trunk(t, b, [p + w * 0.04, p + w * 0.35 + o * bend * 0.8, p + w * 0.7 + o * bend * 0.7, q - w * 0.02], [r0 * 0.9, r0 * 1.15, r1 * 1.1, r1 * 0.9], 5, col, B, 'neck', flat=1.25)
        t.metal('neck pipes', 'copper', b).pipe([p + w * 0.05 + X * r0, p + w * 0.4 + o * bend * 0.8 + X * r0 * 1.2, p + w * 0.95 + X * r1], 0.8, 6).pipe([p + w * 0.05 - X * r0, p + w * 0.4 + o * bend * 0.8 - X * r0 * 1.2, p + w * 0.95 - X * r1], 0.8, 6)
    for c, b, r in ((a0, n1, 5.6), (a1, n2, 5.4), (a2, n3, 4.8)):
        t.hub(c, X, r, 7.0, b, B, K, 10)
    t.ladder(a0 + V(0, 6, 9.5), a1 + V(0, -8, 9), Z, 0.7, n1, B, 0.45)
    # ------------------------------------------------------------ the lamp: a lighthouse on a hook, with shutters like eyelids
    hy = t.hinge('lamp turn', a3, Y, -80, 80, n3)
    c = a3 + V(0, -26, 4)
    hd = t.hinge('lamp tilt', a3 + V(0, -4, 2), X, -40, 50, hy)
    t.hub(a3 + V(0, -4, 2), X, 3.6, 6, hd, B, K, 8)
    oc = lambda r, y, k=8: [c + V(math.sin(math.radians(22.5 + i * 45)) * r, y, math.cos(math.radians(22.5 + i * 45)) * r) for i in range(k)]
    tp = lambda ps: [tuple(p) for p in ps]
    t.put(lofted([tp(oc(16.5, 10)), tp(oc(17, 11.4)), tp(oc(11, 17)), tp(oc(4, 21)), tp(oc(3, 23))]), front(), G, hd, 'lamp roof', 'hull', crease=20)
    t.put(lofted([tp(oc(5, -17)), tp(oc(12, -14)), tp(oc(14.6, -10.6)), tp(oc(14.6, -9.4))]), front(), G, hd, 'lamp floor', 'hull', crease=20)
    for i in range(8):
        a = math.radians(22.5 + i * 45)
        t.metal('lamp posts', K, hd).bar(c + V(math.sin(a) * 13.8, -9.6, math.cos(a) * 13.8), c + V(math.sin(a) * 15.4, 10.2, math.cos(a) * 15.4), 0.7, 0, 6)
    t.rail(oc(16.2, -9.2), 1.1, hd, B, 3, 0.07, closed=True)
    t.metal('galleries', K, hd).slab([[p[0] - c[0], p[2] - c[2]] for p in oc(16.6, 0)], -10, -9.3, 'y', at=(c[0], c[1], c[2]))
    t.light('great lamps', 'glow', hd, False).ball(c, 6.4, 20, 12)
    t.metal('lenses', B, hd).hoop(c + Z * 4.6, Z, 7.4, 0.6, 30, 6).hoop(c + Z * 6.6, Z, 5.2, 0.5, 26, 6).hoop(c + Z * 2.0, Z, 8.6, 0.7, 32, 6)
    t.tray('reflectors', 'metal', 'pale steel', hd).lathe([[0, -9.5], [5, -8.6], [9, -5.6], [11, -1], [10.4, -1], [8.6, -5.2], [4.8, -8], [0, -8.8]], c, Z, 26)
    for k, (s, lo, hi) in enumerate(((1, -4, 88), (-1, -88, 4))):
        ld = t.hinge('shutter ' + ('up' if s > 0 else 'down'), c, X, lo, hi, hd)
        sh = lofted([[tuple(c + about(X, -s * e) @ V(math.sin(q) * R, 0, math.cos(q) * R)) for q in np.linspace(-1.0, 1.0, 9)] + [tuple(c + about(X, -s * e) @ V(math.sin(q) * (R - 0.8), 0, math.cos(q) * (R - 0.8))) for q in np.linspace(1.0, -1.0, 9)] for e, R in ((22, 18.6), (40, 18.8), (58, 18.4), (74, 17.4))])
        t.put(sh, front(), O if s > 0 else G, ld, 'shutters', 'hull', crease=24)
    t.info['beam'] = dict(bone=hd, at=[float(v) for v in c], way=[0, 0, 1])
    t.seat('gallery', V(19.0, 147.2, 6))
    t.seat('lamp', c + V(0, -9.2, -14), hd)
    organs.dress(t, 70, 8, names=('hull', 'keel', 'thighs', 'shins', 'neck', 'band'), big=0.9, boxes=0.8)
    t.info['stance'] = {'neck turn': 0, 'lamp tilt': 24, 'tail': -6, 'shutter up': -2}
    return t


def basker():
    t = Forge('basker', 'Basker', 150, kind='giant', about='It crawls over the plain with its mouth open. Snow and rock go in at the front, ore stays in the belly, and hot gravel comes out of the gills')
    D, L, O, K, E = 'slate blue', 'cream', 'signal', 'dark iron', 'ember'
    # ------------------------------------------------------------ the body: a basking shark, all mouth
    #            z     half  bottom  top
    st = [(156, 50, 12, 84), (150, 56, 9, 91), (128, 57, 11, 96), (96, 53, 17, 98), (56, 47, 24, 97), (10, 41, 28, 92), (-40, 32, 31, 83), (-86, 21, 36, 72), (-126, 11, 42, 63), (-152, 5, 47, 58)]
    zz = [s[0] for s in st][::-1]
    g = lambda z, k: float(np.interp(z, zz, [s[k] for s in st][::-1]))
    def ring(z, k=1.0, inset=0.0, n=30):
        w, lo, hi = g(z, 1) - inset, g(z, 2) + inset, g(z, 3) - inset
        cy, hy = (lo + hi) / 2, (hi - lo) / 2
        out = []
        for q in np.linspace(0, math.tau, n, endpoint=False):
            s, c = math.sin(q), math.cos(q)
            e = 0.78 if c < 0 else 0.9
            out.append((math.copysign(abs(s) ** e, s) * w * k, cy + math.copysign(abs(c) ** e, c) * hy * k, z))
        return out
    zs = [-152, -138, -112, -86, -62, -40, -14, 12, 38, 62, 84, 106, 128, 142, 150, 156]
    shift = lambda r: [(x, y, z - 26 * ((y - 50) / 42 < 0) * abs((y - 50) / 42) ** 1.3 * max(0, (z - 90) / 66)) for x, y, z in r]  # the lower jaw is shorter
    body = lofted([shift(ring(z)) for z in zs])
    mouth = lofted([shift(ring(z, 1.0, i)) for z, i in ((60, 15), (92, 9), (124, 6), (146, 4.4), (157, 3))])
    body = body - mouth
    gills = []
    for i in range(5):
        for sx in (1, -1):
            gills.append(brick((g(66 - i * 15, 1) * sx, 56, 66 - i * 15), (13, 22 - i * 1.6, 2.6), about(X, -14) @ about(Y, 22 * sx)))
    body = body - union(gills)
    line_y = lambda z: 52 + 9 * (z / 150) ** 2
    cut = lambda a, b: place(prism(curve([(z, line_y(z) + a, 1) for z in np.linspace(-160, 160, 15)] + [(z, line_y(z) + b, 1) for z in np.linspace(160, -160, 15)]), -70, 70), side())
    t.put(body ^ cut(4, 80), front(), D, name='back', mat='hull', crease=28)
    t.put(body ^ cut(-1, 4), front(), O, name='line', mat='hull', crease=28)
    t.put(body ^ cut(-80, -1), front(), L, name='belly', mat='hull', crease=28)
    t.put(lofted([shift(ring(z, 1.0, i)) for z, i in ((61, 16.5), (92, 10.6), (120, 7.6))]) - lofted([shift(ring(z, 1.0, i)) for z, i in ((62, 19), (92, 13), (121, 10))]), front(), 'dark red', name='throat', mat='hull', crease=28)
    for i in range(5):  # inside the gills it is hot
        for sx in (1, -1):
            z = 66 - i * 15
            t.tray('fire', 'light', E, 'base').cube((g(z, 1) * sx * 0.78, 56, z), (0.8, 18 - i * 1.4, 3.6), about(X, -14) @ about(Y, 22 * sx))
            for q in range(4):
                t.metal('gill bars', K).cube((g(z, 1) * sx * 0.93, 42 + q * 9.4 - i * 0.2, z - (42 + q * 9.4 - 56) * 0.25), (3.4, 0.5, 3.2), about(Y, 22 * sx))
            c = V(g(z, 1) * 0.99 * sx, 33.5 + i * 1.6, z + 5)
            t.put(cast(curve([(0, 1, 1), (9, -5, 1), (9, -7.4, 1), (0, -3.4, 1)]), 3.4, ((0, 0.6), (0.4, 1))), (np.column_stack([X * sx, Y, Z * sx]), c), K, name='spouts', mat='metal')
    for q in np.linspace(0.0, math.tau, 25)[:-1]:  # a collar of ribs round the mouth
        pass
    R = shift(ring(151, 1.0, -0.6, 40))
    t.metal('lips', K).pipe([V(*p) for p in R + R[:1]], 3.2, 8, seg=2)
    for i in range(0, 40):
        a = V(*shift(ring(149, 1.0, 1.5, 40))[i])
        d = unit(V(0, 50, 149) - a)
        if a[1] < 60:
            t.put(cast(curve([(-2.2, -1, 1), (2.2, -1, 1), (0.6, 9, 1), (-0.6, 9, 1)]), 1.1), (np.column_stack([np.cross(d, Z), d, Z]) if False else np.column_stack([unit(np.cross(d, Z)), d, unit(np.cross(unit(np.cross(d, Z)), d))]), a), 'pale steel', name='teeth', mat='metal')
    # the drums that tear up the ground in front of the lower jaw
    for k, (y, z, r, rate) in enumerate(((13, 158, 11, 0.16), (36, 159, 8, -0.2))):
        dr = t.spin(f'drum {k + 1}', (0, y, z), X, rate)
        wide = 43 - k * 3
        t.metal('drums', K, dr).lathe([[0, -wide], [r * 0.7, -wide], [r * 0.8, -wide + 2], [r * 0.8, wide - 2], [r * 0.7, wide], [0, wide]], (0, y, z), X, 26)
        for i in range(8):
            for j in range(15):
                F = about(X, i * 45 + j * 21)
                t.put(cast(curve([(-1.8, r * 0.72, 1), (1.8, r * 0.72, 1), (2.4, r * 1.16, 1), (0.6, r * 1.02, 1)]), 1.7), (F @ side()[0], V((j - 7) * wide / 7.6, y, z)), O if (i + j) % 5 == 0 else 'pale steel', dr, 'picks', 'metal')
        for sx in (1, -1):
            t.metal('drum arms', K).bar((wide * sx + 2 * sx, y, z), (g(100, 1) * 0.9 * sx, 34 + k * 8, 98), 3.0, 0, 10)
    # ------------------------------------------------------------ fins: the tall one is the bridge, those at the sides are decks, the tail is a rudder
    fb = curve([(26, 86, 1), (6, 104), (-14, 142, 1), (-34, 150, 1), (-38, 138), (-32, 112), (-34, 80, 1)])
    W = [(-38, 2.6), (-10, 7), (26, 2.4)]
    m = cast(fb, W, ((0, 0.25), (3, 0.75), (8, 1)), 6)
    t.put(m, side(), D, name='bridge fin', mat='hull')
    t.put(cast(fb.intersection(rect(-60, 128, 40, 134)).buffer(-0.05), [(-38, 2.9), (-10, 7.3), (26, 2.7)], ((0, 0.3), (3, 0.8), (8, 1)), 6), side(), O, name='fin band', mat='hull')
    for sx in (1, -1):
        for y, z, w in ((101, -9, 20), (108, -14, 18), (115, -18, 14), (122, -22, 11)):
            t.windows((7.15 * sx, y, z), w, 3.4, about(Y, 90 * sx))
        t.rail([(9.5 * sx, 140.5, -16), (9.5 * sx, 140.5, -36)], 1.1, 'base', 'brass', 3, 0.07)
    c = V(0, 146, -18)
    q = [c + V(x, y, z) for x, y, z in ((-9, -4, -10), (9, -4, -10), (9, -4, 5), (4, -4, 10), (-4, -4, 10), (-9, -4, 5), (-10, 3, -11), (10, 3, -11), (10.4, 3, 7), (5, 3, 13), (-5, 3, 13), (-10.4, 3, 7))]
    t.canopy(q, 'base', K, 0.2, lambda n, m: abs(n[1]) > 0.8 or n[2] < -0.8, L, glass='dark')
    t.put(lofted([[tuple(c + V(x, y, z)) for x, z in ((-11 * k, -12 * k), (11 * k, -12 * k), (11.4 * k, 8 * k), (5.6 * k, 14 * k), (-5.6 * k, 14 * k), (-11.4 * k, 8 * k))] for y, k in ((3, 1), (4.2, 1), (7, 0.5))]), front(), L, name='bridge roof', mat='hull', crease=20)
    rd = t.spin('radar', c + V(0, 10, -2), Y, 0.8)
    t.metal('masts', K).bar(c + V(0, 6, -2), c + V(0, 10, -2), 0.4, 0, 8).bar(c + V(-4, 5, -8), c + V(-4, 22, -8), 0.18, 0, 5).bar(c + V(4, 5, -8), c + V(4, 17, -8), 0.18, 0, 5)
    t.metal('radars', O, rd).slab([[-5, -0.5], [5, -0.5], [5, 0.5], [-5, 0.5]], -0.2, 0.2, 'z', 0.0, at=c + V(0, 10.4, -2))
    t.light('warning lamps', O, 'base', False).ball(c + V(-4, 22.8, -8), 0.9, 8, 5)
    for sx in (1, -1):
        n = 'left' if sx > 0 else 'right'
        f = t.hinge('fin ' + n, (40 * sx, 45, 34), Z * sx, -16, 24)
        w = curve([(-4, 24, 1), (14, 16), (40, -8), (56, -34, 1), (50, -42, 1), (28, -26), (6, -16), (-4, -20, 1)])
        t.put(cast(w, [(0, 3.4), (50, 1.2)], ((0, 0.25), (2.4, 0.8), (6, 1)), 6), (np.column_stack([X * sx, Z, -Y * sx]), V(38 * sx, 45, 34)), D, f, 'side fins', 'hull')
        t.put(cast(w.intersection(rect(30, -60, 36, 40)).buffer(-0.02), [(0, 3.7), (50, 1.5)], ((0, 0.3), (2.4, 0.85), (6, 1)), 6), (np.column_stack([X * sx, Z, -Y * sx]), V(38 * sx, 45, 34)), O, f, 'side fins', 'hull')
        t.metal('fin roots', K).lathe([[0, -14], [6, -13], [7, -8], [7, 8], [6, 13], [0, 14]], (41 * sx, 45, 34), Z, 18)
    r = t.hinge('tail', (0, 52, -140), Y, -28, 28)
    tail = curve([(-134, 58, 1), (-156, 66), (-178, 96), (-196, 124, 1), (-202, 122, 1), (-190, 84), (-176, 52), (-184, 30), (-190, 16, 1), (-184, 14, 1), (-164, 34), (-134, 46, 1)])
    t.put(cast(tail, [(-200, 0.8), (-160, 3.4), (-134, 5)], ((0, 0.25), (2.4, 0.8), (6, 1)), 6), side(), D, r, 'tail', 'hull')
    t.put(cast(tail.intersection(rect(-220, 94, -120, 104)).buffer(-0.02), [(-200, 1.1), (-160, 3.7), (-134, 5.3)], ((0, 0.3), (2.4, 0.85), (6, 1)), 6), side(), O, r, 'tail', 'hull')
    t.light('warning lamps', O, r, False).ball((0, 124.6, -200), 1.2, 8, 5)
    # ------------------------------------------------------------ tracks under it: two under the jaw, two under the belly
    for sx, z, x in ((1, 78, 28), (-1, 78, 28), (1, -22, 21), (-1, -22, 21)):
        nm = f"tracks {'front' if z > 0 else 'back'} {'left' if sx > 0 else 'right'}"
        t.tracks('base', x * sx, z - 19, z + 19, 8.6, 7.6, 14, nm, K, O, hubs=False)
        t.put(cast(curve([(z - 21, 9.5, 1), (z - 15, 15), (z + 15, 15), (z + 21, 9.5, 1), (z + 15, 5, 1), (z - 15, 5, 1)]), 5, ((0, 0.5), (0.8, 1))), side((x * sx, 0, 0)), K, name='track frames', mat='hull')
        for k in (1, 2, 3):  # the first and the last place are taken by the drums
            rw = roller(t, f'{nm} wheel {k}', (x * sx, 4.7, z - 16 + k * 8), 3.3)
            for s in (1, -1):
                t.metal('road wheels', 'iron', rw).lathe([[0, -0.9], [2.9, -0.9], [3.3, -0.5], [3.3, 0.6], [2.5, 0.9], [1.2, 0.5], [0, 1.1]], (x * sx + 7.2 * s, 4.7, z - 16 + k * 8), X * s, 18)
                bolts(t, rw, (x * sx + 8.0 * s, 4.7, z - 16 + k * 8), 1.9, 0.34)
        for s in (1, -1):
            for j, e in enumerate((z - 19, z + 19)):
                t.metal('sprockets', O, f'{nm} drum {j + 1}').lathe([[0, -0.8], [6, -0.8], [6.6, 0.2], [5.2, 0.8], [3.0, 0.2], [2.2, 1.6], [0, 1.6]], (x * sx + 7.2 * s, 8.6, e), X * s, 24)
                bolts(t, f'{nm} drum {j + 1}', (x * sx + 7.7 * s, 8.6, e), 4.4, 0.6, 8)
        for e in (-9, 9):
            t.metal('struts', K).bar((x * sx, 13, z + e), (x * 0.8 * sx, g(z, 2) + 9, z + e * 0.7), 2.6, 0, 12)
            t.metal('strut rods', 'pale steel').bar((x * sx + 4.4 * sx, 13, z + e), (x * 0.9 * sx + 4 * sx, g(z, 2) + 10, z + e * 0.7), 1.1, 0, 10)
    # ------------------------------------------------------------ people: a street on its back, stairs up the flank, lamps, washing, cranes
    top = lambda x, z: (g(z, 2) + g(z, 3)) / 2 + (g(z, 3) - g(z, 2)) / 2 * max(0, 1 - (abs(x) / g(z, 1)) ** 2.1) ** 0.5
    cols = ['cream', 'sand', 'teal', 'coral', 'mint', 'mustard']
    for i, (x, z, w, h, d) in enumerate(((-12, 108, 5, 5, 6), (11, 112, 5, 7, 5), (-13, 92, 5, 8, 5), (13, 94, 6, 5, 7), (-12, 74, 5, 6, 7), (12, 74, 5, 9, 6), (-13, 56, 6, 9, 5), (13, 54, 5, 6, 7), (-11, 38, 5, 5, 6), (11, 36, 5, 7, 5), (-9, -50, 4, 5, 6), (8, -54, 4, 7, 5), (-6, -72, 3.5, 4, 5), (6, -76, 3.5, 5, 5))):
        hi, lo = top(max(0, abs(x) - w), z), top(abs(x) + w, z)  # level with the street, on legs where the back falls away; the door looks at the street
        organs.house(t, 'base', (x, hi - 0.15, z), (w, h, d), cols[i % 6], None, about(Y, i * 7 % 13 - 6), front=-90 if x > 0 else 90, foot=hi - lo + 2)
    for sx in (1, -1):
        pts = [V(g(z, 1) * 0.56 * sx, top(g(z, 1) * 0.56, z), z) for z in np.linspace(-90, 132, 16)]
        t.rail(pts, 1.2, 'base', 'brass', 3, 0.07)
        for p in pts[1::2]:
            t.light('street lamps', 'glow', 'base', False).ball(p + Y * 3.4 - X * sx, 0.5, 8, 5)
            t.metal('lamp posts', K, fine=True).bar(p - X * sx, p + Y * 3.2 - X * sx, 0.1, 0, 5)
    for z in np.linspace(-110, 128, 14):
        for sx in (1, -1):
            y = line_y(z) + 11
            hw = g(z, 1) * max(0.05, 1 - ((y - (g(z, 2) + g(z, 3)) / 2) / ((g(z, 3) - g(z, 2)) / 2)) ** 2.1) ** 0.5
            if -95 < z < -8 or z > 74:
                t.windows((hw * sx * 1.012, y, z), 13, 4, about(Y, 90 * sx) @ about(X, -18 if True else 0))
    x = lambda z: g(z, 1) + 4
    organs.climb(t, [(30, 0.4, -60), (30, 11, -46), (30, 22, -60), (33, 33, -46), (36, 44, -60)], 1.6)
    organs.climb(t, [(36, 44, -60), (38, 55, -44), (33, 66, -58), (29, 74, -44)], 1.6)
    t.metal('stair frames', K).bar((33, 0, -53), (35, 60, -53), 0.6, 0, 6).bar((27, 0, -53), (28, 40, -53), 0.6, 0, 6)
    organs.crane(t, 'crane', (0, top(0, 122) - 1, 122), 12, 40, 'mustard', r=0.9, lean=30)
    for px, z, h in ((-4, -36, 20), (3, -41, 17), (-2, -46, 14)):
        t.tray('funnels', 'hull', O).lathe([[2.4, -4], [2, h * 0.9], [2.4, h * 0.92], [2.4, h], [1.7, h], [1.7, h * 0.9], [0, h * 0.9]], (px, top(0, z), z), Y, 16)
    for sx in (1, -1):  # eyes: two lamps as big as houses, low on the snout
        c = V(47 * sx, 80, 128)
        t.metal('eye rings', K).lathe([[4.4, -3], [6, -2], [6, 2], [4.8, 3]], c, unit(V(0.72 * sx, 0.1, 0.7)), 24)
        t.light('eyes', 'glow', 'base', False).ball(c + unit(V(0.72 * sx, 0.1, 0.7)) * 0.4, 4.4, 18, 10)
    t.seat('street', (0, top(0, 84) + 0.1, 84))
    t.seat('stairs', (30, 0.5, -62))
    organs.dress(t, 120, 9, names=('back', 'belly', 'line', 'bridge fin'), keep=lambda p, n: p[1] > 16)
    organs.dress(t, 40, 10, names=('throat', 'back', 'belly'), walls=0.95, keep=lambda p, n: p[2] > 70 and n[2] > -0.1 and abs(p[0]) < 54 and p @ n < 40)
    t.info['stance'] = {'crane': 150, 'fin left': 4, 'fin right': 4, 'tail': -12}
    return t


def graveyard():
    t = Forge('graveyard', 'Graveyard Shift', 105, kind='giant', about='A pit town on tracks. It has been digging since before anybody on board was born, and it only stops when somebody dies')
    K, C, R_, G = 'dark iron', 'coal', 'rust', 'glow'
    # ------------------------------------------------------------ four crawlers, each as big as a block of flats
    for k, (sx, z) in enumerate(((1, 34), (-1, 34), (1, -36), (-1, -36))):
        nm = f"crawler {'front' if z > 0 else 'back'} {'left' if sx > 0 else 'right'}"
        t.tracks('base', 33 * sx, z - 17, z + 17, 8.6, 7.6, 15, nm, K, 'iron', hubs=False)
        x = 33 * sx
        t.put(cast(curve([(z - 19, 9.5, 1), (z - 13, 14.4), (z + 13, 14.4), (z + 19, 9.5, 1), (z + 14, 5, 1), (z - 14, 5, 1)]), 5.2, ((0, 0.5), (0.8, 1))), side((x, 0, 0)), C, name='crawler frames', mat='hull')
        for q in (1, 2, 3):  # the first and the last place are taken by the drums
            rw = roller(t, f'{nm} wheel {q}', (x, 4.7, z - 15 + q * 7.5), 3.3)
            for s in (1, -1):
                t.metal('road wheels', K, rw).lathe([[0, -0.9], [2.9, -0.9], [3.3, -0.5], [3.3, 0.6], [2.5, 0.9], [1.2, 0.5], [0, 1.1]], (x + 7.7 * s, 4.7, z - 15 + q * 7.5), X * s, 20)
                bolts(t, rw, (x + 8.5 * s, 4.7, z - 15 + q * 7.5), 1.9, 0.34)
        for s in (1, -1):
            for j, zz in enumerate((z - 17, z + 17)):
                t.metal('drums', K, f'{nm} drum {j + 1}').lathe([[0, -0.8], [6.2, -0.8], [6.8, 0.2], [5.4, 0.8], [3.0, 0.2], [2.2, 1.6], [0, 1.6]], (x + 7.7 * s, 8.6, zz), X * s, 26)
                bolts(t, f'{nm} drum {j + 1}', (x + 8.2 * s, 8.6, zz), 4.5, 0.6, 8)
        t.metal('trunnions', K).bar((x, 11, z), (17 * sx, 22, z * 0.72), 4.6, 0, 12)
        t.piston('base', (x - 3 * sx, 15, z + 9), 'base', (20 * sx, 27, z * 0.72 + 8), 1.4, both=False) if False else t.metal('struts', 'iron').bar((x, 14, z + 10), (19 * sx, 27, z * 0.72 + 7), 1.3, 0, 10).bar((x, 14, z - 10), (19 * sx, 27, z * 0.72 - 7), 1.3, 0, 10)
    t.put(cast(curve([(-26, -46, 1), (26, -46, 1), (34, -22), (34, 22), (26, 46, 1), (-26, 46, 1), (-34, 22), (-34, -22)]), 3.4, ((0, 0.5), (1.4, 1)), 5), plan((0, 24.5, 0)), C, name='chassis', mat='hull')
    t.metal('slew ring', K).lathe([[22, 27.6], [27, 27.6], [27.6, 28.6], [27.6, 30.4], [26, 31.4], [22, 31.4]], (0, 0, 0), Y, 40)
    tw = t.spin('town', (0, 30, 0), Y, 0.0) if False else t.hinge('town', (0, 30, 0), Y, -180, 180)
    # ------------------------------------------------------------ the town: slabs of steel that lean outwards, cut open where people live
    # outline of a floor: long and narrow, pointed at the front
    fl = lambda w, zb, zf, y, nose=0.42: [(w, y, zf - 15), (w * nose, y, zf), (-w * nose, y, zf), (-w, y, zf - 15), (-w, y, zb + 9), (-w * 0.7, y, zb), (w * 0.7, y, zb), (w, y, zb + 9)]
    low = lofted([fl(17, -40, 26, 31), fl(21, -47, 33, 37), fl(25, -56, 40, 46), fl(27, -60, 43, 52)])
    mid = lofted([fl(27, -60, 43, 57.5), fl(31, -66, 47, 64), fl(33, -69, 49, 84), fl(31, -67, 46, 88)])
    top = lofted([fl(20, -60, 26, 92), fl(22, -62, 29, 96), fl(20, -60, 24, 105)])
    cuts = [brick((0, 72, 48), (12, 5.5, 12)), brick((32, 69.5, 14), (6, 3.6, 13)), brick((-32, 76, -6), (6, 3.6, 17)), brick((-33, 66, 24), (6, 3.0, 9)), brick((33, 78, -38), (6, 3.6, 15)), brick((0, 74, -68), (15, 6, 8))]
    lc = [brick((24, 44.4, 20), (7, 3.4, 12)), brick((-24, 44.4, -20), (7, 3.4, 16)), brick((25, 45, -30), (7, 3, 10))]
    grooves = [place(prism(rect(-0.35, 57, 0.35, 90), 26, 40), (np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], float).T @ np.eye(3), V(0, 0, z))) for z in ()]
    t.put(low - union(lc), front(), C, tw, 'undercroft', 'hull', crease=18)
    t.put(mid - union(cuts), front(), 'slate blue', tw, 'walls', 'hull', crease=18)
    t.put(top, front(), C, tw, 'crown', 'hull', crease=18)
    for w, zb, zf, y, h in ((28.5, -62, 45, 52, 5.5), (24, -63, 34, 88, 4)):  # between the slabs: a street all round, set back, lit
        t.put(lofted([fl(w - 5, zb + 6, zf - 6, y), fl(w - 5, zb + 6, zf - 6, y + h)]), front(), 'dark copper', tw, 'streets', 'hull', crease=18)
        pts = [V(*p) for p in fl(w + 3.4, zb - 3.4, zf + 3.4, y)]
        t.metal('street decks', K, tw).slab([[p[0], p[2]] for p in pts], y - 0.7, y, 'y', 0.0)
        t.rail(pts, 1.1, tw, 'brass', 2.4, 0.055, closed=True)
        inn = [V(*p) for p in fl(w - 4.9, zb + 5.9, zf - 5.9, y)]
        for a, b in zip(inn, inn[1:] + inn[:1]):
            L = np.linalg.norm(b - a)
            n = unit(np.cross(b - a, Y))
            n = n if n @ (a + b - V(0, 0, zb + zf)) > 0 else -n
            rot = np.column_stack([np.cross(Y, n), Y, n])
            t.windows((a + b) / 2 + Y * 2.1 + n * 0.12, L * 0.9, 3.0, rot, tw)
            for q in np.arange(5, L - 3, 11):
                t.light('street lamps', G, tw, False).ball(a + (b - a) * q / L + n * 0.9 + Y * (h - 0.9), 0.36, 8, 5)
    for c, n, wide, high in [((0, 72, 36.2), Z, 23, 10.6), ((26.2, 69.5, 14), X, 25, 7), ((-26.2, 76, -6), -X, 33, 7), ((-27.2, 66, 24), -X, 17, 5.8), ((27.2, 78, -38), X, 29, 7), ((0, 74, -60.2), -Z, 29, 11), ((17.2, 44.4, 20), X, 23, 6.4), ((-17.2, 44.4, -20), -X, 31, 6.4), ((18.2, 45, -30), X, 19, 5.6)]:
        c = V(*c)
        rot = np.column_stack([np.cross(Y, n), Y, n])
        s = rot[:, 0]
        t.tray('rooms', 'hull', 'dark copper', tw).cube(c - n * 0.2, (wide / 2, high / 2, 0.3), rot)
        t.windows(c + n * 0.2, wide * 0.92, high * 0.82, rot, tw)
        edge = c + n * 6.4 - Y * (high / 2 - 0.02)
        t.metal('balconies', K, tw).cube(edge + n * 0.6 - Y * 0.25, (wide / 2, 0.25, 6.4), rot)
        t.rail([edge + n * 0.4 - s * wide / 2 + n * 6.2, edge + n * 6.6 + s * wide / 2], 1.1, tw, 'brass', 2.2, 0.055)
        for q in np.linspace(-0.38, 0.38, max(2, int(wide / 9))):
            t.light('street lamps', G, tw, False).ball(c + s * wide * q + n * 1.6 + Y * (high / 2 - 0.7), 0.42, 8, 5)
    # plates, pipes and boxes on the walls, so that nothing that big is smooth
    rng = np.random.default_rng(8)
    for sx in (1, -1):
        for z, y, w, h in ((-52, 76, 7, 7), (-22, 62.5, 9, 3.2), (30, 80, 6, 3), (4, 81, 8, 2.4), (-30, 69, 6, 3), (18, 61, 6, 2)):
            z = z + (0 if sx > 0 else 5)
            t.tray('plates', 'hull', C, tw).cube((33.1 * sx, y, z), (0.7, h, w))
            t.metal('plate bars', K, tw).cube((33.9 * sx, y, z - w * 0.5), (0.25, h * 0.92, 0.3)).cube((33.9 * sx, y, z + w * 0.5), (0.25, h * 0.92, 0.3))
        for z in (-14.5, 1.5, 37):
            t.metal('risers', K, tw).pipe([(34.4 * sx, 58, z), (34.4 * sx, 83, z), (31.5 * sx, 90, z), (24 * sx, 92, z)], 0.8, 8, curve=False)
        for q in range(26):
            z, y = rng.uniform(-60, 34), rng.uniform(60, 86)
            t.metal('boxes', K, tw).cube((33.4 * sx, y, z), (rng.uniform(0.3, 1.2), rng.uniform(0.4, 1.4), rng.uniform(0.5, 1.6)))
    t.greeble = None
    # ------------------------------------------------------------ the bridge: a lit glass box that sticks out at the corner of the prow
    c = V(20, 77.5, 44)
    q = [c + about(Y, 32) @ V(x, y, z) for x, y, z in ((-7, -3.2, -6), (7, -3.2, -6), (7.4, -3.2, 5), (-7.4, -3.2, 5), (-7.6, 3.4, -6), (7.6, 3.4, -6), (8.4, 3.4, 8.2), (-8.4, 3.4, 8.2))]
    t.canopy(q, tw, K, 0.2, lambda n, m: abs(n[1]) > 0.8 or n @ (about(Y, 32) @ Z) < -0.5, C, glass='clear')
    t.tray('desks', 'hull', 'dark copper', tw).cube(c + about(Y, 32) @ V(0, -2.6, 1.5), (5.6, 0.6, 0.8), about(Y, 32))
    for x in (-4.5, 0, 4.5):
        t.light('bridge lamps', G, tw, False).ball(c + about(Y, 32) @ V(x, 2.7, 1), 0.5, 8, 5)
    t.put(lofted([[tuple(c + about(Y, 32) @ V(x * k, y, z * k - 1)) for x, z in ((-7, -6), (7, -6), (7, 6), (-7, 6))] for y, k in ((-11, 0.3), (-3.3, 1.0))]), front(), C, tw, 'bridge foot', 'hull', crease=18)
    # ------------------------------------------------------------ stairs: from the ground to the roof, all of them outside
    ld = t.hinge('gangway', (21.5, 30.6, -44), X, -4, 62, tw) if False else None
    organs.climb(t, [(12, 0.4, -58), (12, 9.6, -46.5), (12, 18.4, -58), (12, 27.8, -46.5)], 1.6)
    organs.climb(t, [(12, 27.8, -46.5), (22, 34, -50), (30.6, 43, -40), (30.9, 52.0, -28)], 1.6, tw) if False else organs.climb(t, [(12, 27.9, -48), (26, 36, -52), (30.4, 44, -42), (31.2, 52.2, -30)], 1.6)
    zz = [(35.6, 52.1, -58), (35.6, 60, -47), (35.6, 68, -58), (35.6, 76, -47), (35.6, 84, -58), (30, 88.1, -58)]
    organs.climb(t, zz, 1.5, tw)
    zz = [(-35.6, 52.1, 34), (-35.6, 60, 24), (-35.6, 68, 34), (-35.6, 76, 24), (-35.6, 84, 34), (-28, 88.1, 32)]
    organs.climb(t, zz, 1.5, tw)
    organs.climb(t, [(24.4, 88.1, -44), (24.4, 96.6, -32), (24.4, 105.1, -44), (20, 105.1, -46)], 1.5, tw)
    t.rail([V(*p) + V(0, 0, 0) for p in fl(20, -60, 24, 105)], 1.1, tw, 'brass', 2.4, 0.055, closed=True)
    # ------------------------------------------------------------ the arm: a lattice 95 m long with a wheel of buckets, held by stays from a mast
    fo = V(0, 60, 44)
    bm = t.hinge('boom', fo, X, -12, 16, tw)
    tip = V(0, 40, 138)
    wc = tip + V(0, 0, 6)
    # the arm forks in front of the wheel, 28 m from its axle: the wheel turns between the two arms and touches neither
    fork = fo + (tip - fo) * 0.68
    t.truss(fo + V(0, -2, -6), fork, 13, 10, 1.0, 9, bm, K, wide2=19, high2=7)
    t.metal('fork beams', K, bm).bar(fork + X * -11, fork + X * 11, 1.8, 0.2, 8)
    for s in (1, -1):
        t.truss(fork + X * 9.6 * s, wc + X * 9.6 * s, 2.6, 6, 0.55, 6, bm, K, wide2=2.2, high2=4)
        t.metal('wheel bearings', 'rust', bm).bar(wc + X * 7.6 * s, wc + X * 11.8 * s, 3.6, 0.5, 18)
        t.metal('wheel motors', 'iron', bm).bar(wc + X * 11.6 * s, wc + X * 15 * s, 2.4, 0.4, 14)
    t.tray('conveyor', 'rubber', C, bm).arm(fo + V(0, 2, -4), tip + V(0, 2, 0), X, [[0, -0.4], [1, -0.4], [1, 0.4], [0, 0.4]], 2.4) if False else t.tray('conveyor', 'rubber', C, bm).bar(fo + V(0, 4.4, -4), fork + V(0, 5.2, -1), 1.3, 0, 6)
    wh = t.spin('bucket wheel', wc, X, 0.05, bm)
    t.metal('wheel rims', K, wh).hoop(wc + X * 4.4, X, 19, 1.1, 40, 7).hoop(wc - X * 4.4, X, 19, 1.1, 40, 7).lathe([[0, -7], [4.6, -7], [5, -5], [5, 5], [4.6, 7], [0, 7]], wc, X, 20)
    for i in range(12):
        F = about(X, i * 30)
        t.metal('spokes', 'iron', wh).bar(wc + F @ V(4.4, 4.4, 0), wc + F @ V(4.4, 18.6, 0), 0.75, 0, 6).bar(wc + F @ V(-4.4, 4.4, 0), wc + F @ V(-4.4, 18.6, 0), 0.75, 0, 6)
        b = curve([(-3.6, 17.6, 1), (3.2, 17.8, 1), (4.8, 21.4), (3.6, 25.4, 1), (0.6, 23.8), (-3.6, 22.4, 1)])
        m = cast(b, 5.4, ((0, 0.75), (0.5, 1))) - prism(curve([(-1.8, 18.8, 1), (2.6, 19, 1), (6.4, 25.4, 1), (3.2, 24.2, 1), (-1.6, 21.8, 1)]), -4.7, 4.7)
        t.put(m, (F @ side()[0], wc), 'rust' if i % 4 == 0 else 'iron', wh, 'buckets', 'hull')
        for q in (-3.6, 0, 3.6):
            t.put(cast(curve([(3.2, 24.6, 1), (5.4, 24.4, 1), (4.4, 27.6, 1)]), 0.5), (F @ side()[0], wc + F @ V(q, 0, 0)), 'pale steel', wh, 'teeth', 'metal')
    mast = V(0, 128, 6)
    for sx in (1, -1):
        t.metal('mast', K, tw).bar((11 * sx, 104, 14), mast, 1.2, 0, 8).bar((11 * sx, 104, -14), mast, 1.0, 0, 8)
        t.rope(tw, mast + X * sx, bm, fo + (tip - fo) * 0.62 + V(4 * sx, 3.4, 0), 0.4)
        t.rope(tw, mast + X * sx, bm, fo + (tip - fo) * 0.9 + V(9.6 * sx, 3.2, 0), 0.4)
        t.rope(tw, mast + X * sx, tw, V(15 * sx, 90, -104), 0.4)
    for m, x, y in ((0.24, 7.4, 3.4), (0.5, 8.4, 3), (0.88, 9.6, 3.6)):
        a = fo + (tip - fo) * m
        t.light('boom lamps', G, bm, False).ball(a + V(x, y, 0), 0.6, 8, 5).ball(a + V(-x, y, 0), 0.6, 8, 5)
    t.light('warning lamps', 'signal', tw, False).ball(mast + Y * 2, 1.2, 10, 6)
    t.light('warning lamps', 'signal', bm, False).ball(wc + V(13, 3.2, 0), 1.0, 10, 6).ball(wc + V(-13, 3.2, 0), 1.0, 10, 6)
    # behind: a counterweight on a boom of its own, and the chute where the spoil falls
    t.truss(V(0, 88, -58), V(0, 90, -112), 26, 9, 1.0, 6, tw, K, wide2=22, high2=8)
    t.put(cast(curve([(-104, 80, 1), (-118, 82), (-122, 90), (-120, 100, 1), (-102, 100, 1)]), 15, ((0, 0.5), (1.5, 1)), 5), side(), R_, tw, 'counterweight', 'hull')
    t.number((0, 91, -121.6), 8, '9', about(Y, 180), bone=tw)
    ch = t.hinge('chute', (0, 52, -62), X, -14, 20, tw)
    t.truss((0, 52, -58), (0, 44, -126), 8, 7, 0.7, 9, ch, K, wide2=5, high2=4)
    t.rope(tw, V(0, 92, -100), ch, V(0, 48, -108), 0.35)
    t.tray('conveyor', 'rubber', C, ch).bar((0, 54, -56), (0, 46.4, -128), 1.2, 0, 6)
    # chimneys, aerials, cranes on the roof
    for x, z, h, r in ((-9, -46, 26, 3.2), (-1, -50, 22, 2.8), (7, -47, 24, 2.6)):
        t.tray('funnels', 'hull', C, tw).lathe([[r * 1.2, 103], [r, 105 + h * 0.9], [r * 1.15, 105 + h * 0.92], [r * 1.15, 105 + h], [r * 0.85, 105 + h], [r * 0.85, 105 + h * 0.9], [0, 105 + h * 0.9]], (x, 0, z), Y, 16)
        t.tray('funnel bands', 'hull', R_, tw).lathe([[r * 1.08, 105 + h * 0.62], [r * 1.04, 105 + h * 0.76]], (x, 0, z), Y, 16)
    organs.house(t, tw, (0, 105, -16), (9, 3.2, 11), 'slate blue', 'dark iron')
    organs.house(t, tw, (-8, 105, 8), (6, 2.6, 5), 'dark copper', 'dark iron')
    organs.crane(t, 'roof crane', (13, 105, 8), 8, 26, R_, tw, r=0.6, lean=30)
    for x, z, h in ((-14, 16, 18), (-16, 12, 12), (15, -54, 15)):
        t.metal('aerials', K, tw, fine=True).bar((x, 104, z), (x, 105 + h, z), 0.13, 0, 5)
        t.light('warning lamps', 'signal', tw, False).ball((x, 105.4 + h, z), 0.45, 8, 5)
    for x, z, h in ((8, 20, 14), (-10, -6, 18), (4, -30, 16), (-6, 12, 12), (14, 0, 15)):  # what hangs from the belly
        t.tray('hoses', 'rubber', C, tw).pipe([(x, 33, z), (x + 2, 33 - h * 0.35, z + 1.4), (x - 1, 33 - h * 0.62, z)], 0.45, 6)
    t.seat('ground', (12, 0.5, -60))
    t.seat('street', (31.6, 52.1, -26), tw)
    t.seat('roof', (12, 105.1, -20), tw)
    organs.dress(t, 130, 11, names=('undercroft', 'walls', 'crown', 'chassis', 'counterweight', 'crawler frames'), keep=lambda p, n: n[1] < 0.6)
    t.info['stance'] = {'boom': 4, 'roof crane': 60}
    return t


ALL = [cloudwader, millstone, lamplighter, basker, graveyard]
