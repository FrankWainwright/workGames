# What towns are made of. Every piece stands on level ground at y = 0, except the Pier, which stands in the water at y = 0. A dwarf is
# 1.4 m tall, a storey 3.6 m, a door 2.6 by 1.5 m: the measures of homes.py. life.js says how they are put together.
import math

import numpy as np

import bits
import folk
import homes
import organs
from castings import Forge, V, X, Y, Z, about, brick, cast, curve, front, groove, limb, lofted, mirrored, place, plan, pockets, prism, rect, ribs, side, sink, span, tube, union, unit

L, K, O, M_, S_, B_ = 'cream', 'dark iron', 'signal', 'mustard', 'coal', 'slate blue'
PAINT = ['cream', 'teal', 'mustard', 'bone', 'slate blue', 'coral', 'moss', 'sand', 'hull red', 'mint']


def lamp_post(t, p, way=(0, 0, 1), high=5.2, r=0.2):
    p, w = V(*p), unit(V(*way))
    t.metal('lamp posts', K).pipe([p, p + V(0, high * 0.6, 0), p + V(0, high * 0.95, 0) + w * 0.2, p + V(0, high, 0) + w * 1.1], 0.08, 7, seg=4)
    t.metal('lamp posts', K).lathe([[0.26, 0], [0.24, 0.3], [0.12, 0.5], [0, 0.5]], p, Y, 8)
    t.lamp(p + V(0, high - 0.12, 0) + w * 1.15, V(0, -1, 0.05), r, 'glow')


def bunting(t, a, b, n=9, sag=1.2, seed=0):
    """A line across the street with flags on it, or washing."""
    a, b = V(*a), V(*b)
    at = lambda k: a + (b - a) * k - V(0, sag * 4 * k * (1 - k), 0)
    t.metal('lines', K, fine=True).pipe([at(k) for k in np.linspace(0, 1, 7)], 0.02, 4, seg=2)
    w = unit(b - a)
    f = np.column_stack([w, Y, np.cross(w, Y)])
    for i in range(n):
        q = at((i + 0.7) / (n + 0.4))
        h = 0.55 + 0.35 * ((i * 7 + seed) % 3) / 2
        t.paint('flags', PAINT[(i * 3 + seed) % 10]).slab([[-0.3, 0], [0.3, 0], [0.26 if (i + seed) % 2 else 0.02, -h], [-0.26 if (i + seed) % 2 else -0.02, -h]], -0.015, 0.015, 'z', 0, at=q, rot=f)


def tables(t, x, z, seed):
    t.paint('tables', 'timber').lathe([[0.62, 0.74], [0.66, 0.8], [0, 0.8]], (x, 0, z), Y, 10)
    t.metal('table legs', K).bar((x, 0, z), (x, 0.76, z), 0.06, 0.01, 6)
    for i in range(3):
        a = i * 2.1 + seed
        t.paint('stools', PAINT[(i + seed) % 10]).lathe([[0.2, 0], [0.16, 0.1], [0.24, 0.42], [0, 0.44]], (x + math.sin(a) * 1.05, 0, z + math.cos(a) * 1.05), Y, 8)


def terrace(id, name, seed, tones):
    """A row of homes on two steps with a street in front of each, stairs between them, and what stands about in a street. 62 by 34 m."""
    t = Forge(id, name, 24, kind='town', about='Homes on two steps')
    rng = np.random.default_rng(seed)
    # the step: a wall of plates with arches in it, workshops behind them
    up = 5.4
    wall = curve([(-31, -1.2, 1), (31, -1.2, 1), (31, up, 1), (-31, up, 1)])
    bays = [-24.5, -14.7, -4.9, 4.9, 24.5]
    holes = [curve([(x - 3.5, -2, 1), (x + 3.5, -2, 1), (x + 3.5, 2.7), (x + 2.0, 4.1), (x - 2.0, 4.1), (x - 3.5, 2.7)]) for x in bays]
    for h in holes:
        wall = wall.difference(h)
    t.put(cast(wall, 0.6, ((0, 0.7), (0.12, 1))), front((0, 0, -1.6)), 'dark cream', name='walls', mat='hull')
    t.tray('walls', 'hull', 'dark cream').slab([[-31, up], [31, up], [31, up - 0.5], [-31, up - 0.5]], -17, -1.6, 'z')
    for x in (-31, 31):
        t.tray('walls', 'hull', 'dark cream').slab([[-17, -1.2], [-1.4, -1.2], [-1.4, up], [-17, up]], x - 0.5, x + 0.5, 'x', 0.05)
    t.tray('walls', 'hull', K).slab([[-31, -1.2], [31, -1.2], [31, up], [-31, up]], -8.2, -7.8, 'z')
    for i, x in enumerate(bays):  # what is behind the arches
        k = (i + seed) % 5
        t.lamp((x, 3.55, -2.6), V(0, -0.8, 0.5), 0.17, 'glow')
        if k == 0:
            t.paint('counters', 'timber').block((x, 0.6, -2.6), (2.9, 0.55, 0.45), 0.05)
            for j in range(5):
                t.paint('wares', PAINT[(j + seed) % 10]).block((x - 2.2 + j * 1.1, 1.35, -2.6), (0.38, 0.2, 0.3), 0.05)
            t.paint('awnings', PAINT[seed % 10]).slab([[0.0, 4.4], [2.6, 3.3], [2.6, 3.15], [0.0, 4.2]], x - 3.4, x + 3.4, 'x', at=(0, 0, -1.0))
        elif k == 1:
            for j in range(4):
                t.metal('barrels', ('brass', 'iron', 'hull red', 'teal')[j]).lathe([[0.42, 0], [0.5, 0.08], [0.55, 0.62], [0.5, 1.18], [0.42, 1.24], [0, 1.24]], (x - 2.4 + j * 1.25, 0, -3.0 - (j % 2) * 0.9), Y, 12)
        elif k == 2:
            t.paint('doors', PAINT[(seed + 3) % 10]).slab([[x - 3.4, 0], [x + 3.4, 0], [x + 3.4, 4.0], [x - 3.4, 4.0]], -2.6, -2.4, 'z', 0.03)
            for j in range(6):
                t.metal('door ribs', K).cube((x, 0.4 + j * 0.62, -2.36), (3.35, 0.05, 0.05))
        elif k == 3:
            t.metal('hearths', K).block((x, 0.45, -5.7), (1.7, 0.45, 0.75), 0.08).block((x, 2.1, -6.1), (1.5, 0.7, 0.35), 0.1).bar((x - 1.5, 0.8, -6.0), (x - 1.5, 2.2, -6.0), 0.14, 0, 6).bar((x + 1.5, 0.8, -6.0), (x + 1.5, 2.2, -6.0), 0.14, 0, 6)
            t.light('forges', '#ff7a2a', 'base', False).block((x, 1.05, -5.6), (1.2, 0.35, 0.3), 0.1)
            t.metal('anvils', S_).slab([[-0.7, 0.9], [0.9, 0.95], [0.5, 0.62], [0.25, 0.5], [0.3, 0.0], [-0.3, 0.0], [-0.2, 0.5], [-0.6, 0.62]], -0.2, 0.2, 'z', 0.03, at=(x + 0.6, 0, -3.1))
            folk.figure(t, 'base', (x - 0.6, 0, -3.1), 90, 'plated', 'hard', None, dict(armR=-130, foreR=-40, armL=-40))
        else:
            for j in range(3):
                bits.crate(t, 'base', (x - 1.9 + j * 1.9, 0.85 if j != 1 else 0.7, -3.4), (0.85, 0.85 if j != 1 else 0.7, 1.0), PAINT[(j * 3 + seed) % 10], j)
    # the homes: four on the step, one pair at street level behind a yard
    x = -29.5
    n = 0
    while x < 28:
        w = float(rng.uniform(3.3, 5.0))
        if x + 2 * w > 31.5:
            w = (31 - x) / 2
        if w < 2.2:
            break
        homes.home(t, 'base', (x + w, up, -12.2 - float(rng.uniform(0, 0.8))), (w - 0.18, float(rng.uniform(3.6, 7.0)), 4.3), tones[n % len(tones)], PAINT[(n * 3 + seed) % 10], seed=seed * 20 + n, foot=0.25)
        x += 2 * w
        n += 1
    # street on the step: rail, lamps, washing, stairs down
    t.rail([(-30.6, up, -1.15), (9.2, up, -1.15)], 1.1, colour=O if seed % 2 else 'brass', gap=2.4)
    t.rail([(20.6, up, -1.15), (30.6, up, -1.15)], 1.1, colour=O if seed % 2 else 'brass', gap=2.4)
    organs.stairs(t, (19.8, 0, 1.0), (10.2, up, 1.0), 2.4, colour=K, step=0.3)
    t.metal('landings', K).cube((14.9, up - 0.12, -0.55), (5.4, 0.12, 0.6))
    t.metal('landings', K).cube((9.0, up - 0.12, 0.4), (1.3, 0.12, 1.7))
    for i, px in enumerate((-26, -9, 7)):
        lamp_post(t, (px, up, -1.5), (0, 0, 1), 4.6)
    for i, px in enumerate((-20, 3, 27)):
        lamp_post(t, (px, 0, 5.4), (0, 0, -1), 5.4)
    for i in range(3):
        a = -27 + i * 17
        bunting(t, (a, up + 4.2 + i % 2, -8.4), (a + 9, up + 3.8, -1.3), 7, 0.9, seed + i)
    tables(t, -14 + seed, 2.6, seed)
    tables(t, -10.6 + seed, 3.4, seed + 1)
    t.metal('kegs', 'copper').lathe([[0.7, 0], [0.95, 0.15], [0.95, 1.5], [0.6, 2.0], [0.2, 2.2], [0.2, 2.6], [0, 2.6]], (-18 + seed, 0, 0.4), Y, 14)
    for i in range(7):
        q = V(float(rng.uniform(-29, 29)), 0, float(rng.uniform(0.2, 1.6)))
        if 8 < q[0] < 21:
            continue
        t.paint('boxes', PAINT[int(rng.integers(10))]).block(q + V(0, 0.4, 0), (0.45, 0.4, 0.45), 0.05, about(Y, float(rng.uniform(0, 90))))
    # a few who stay where they are
    for k, (p, yaw, su, sh, pose) in enumerate((((-13.2 + seed, 0, 1.7), 40, 'moss', 'hard', dict(armR=-70, foreR=-60)), ((-22, up, -1.7), 10, 'visor', 'tube', dict(armL=-55, armR=-55)), ((24, 0, 1.4), -60, 'coat', 'coat', dict(head=30)), ((-3, up, -6.8), 150, 'rust', 'hard', dict(armL=-20)))):
        folk.figure(t, 'base', p, yaw, su, sh, None, pose)
    t.info['cut'] = 4
    t.info['smokes'] = t.info.get('smokes', [])[:16]
    t.seat('street', (0, 0.1, 3))
    t.seat('step', (-18, up + 0.1, -3))
    return t


def terrace_a():
    return terrace('terracea', 'Coopers Row', 1, ['cream', 'teal', 'bone', 'coral', 'sand', 'slate blue'])


def terrace_b():
    return terrace('terraceb', 'Lamp Row', 4, ['mint', 'mustard', 'cream', 'hull red', 'bone', 'cobalt'])


def moot():
    """The hall of a town: a fist of iron with a tower like the bridge of a ship standing on it. 78 m."""
    t = Forge('moot', 'The Moot', 78, kind='town', about='Where a town argues. The light on top goes out when they agree')
    # a foot of four buttresses
    base = curve(mirrored([(0, 17, 1), (9, 16.4), (15.5, 13, 1), (17, 6), (17, -6), (15.5, -13, 1), (9, -16.4), (0, -17, 1)]))
    t.put(cast(base, lambda x, y: 5.2 - 0.02 * (x * x + y * y) * 0.4, ((0, 0.1), (0.5, 0.55), (2.5, 1)), 3), plan((0, 1.0, 0)), 'dark cream', name='halls', mat='hull')
    for i in range(4):
        Q = about(Y, 45 + i * 90)
        b = curve([(6, 0, 1), (23.5, -1, 1), (24.6, 2.6, 1), (17.5, 8.5), (13.2, 20), (11.2, 34, 1), (6.4, 34, 1)])
        m = sink(cast(b, [(0, 2.1), (24, 1.5)], ((0, 0.4), (0.4, 0.84), (1.0, 1))), pockets(b.buffer(-1.0), [[(6, 12), (20, 15)], [(6, 22), (16, 24)]], 0.9, 0.5, 0.4), [(0, 2.1), (24, 1.5)], 0.4, 0.12)
        t.put(m, (Q @ side()[0], V(0, 0, 0)), L if i % 2 else 'dark cream', name='buttresses', mat='hull')
    # a shaft that turns as it goes up, with bands of windows
    rings = []
    for y, r, a in ((4, 10.5, 0), (14, 9.6, 8), (26, 8.4, 18), (38, 7.4, 30), (47, 7.0, 40)):
        rings.append([(math.sin(math.radians(a + k * 45 + 22.5)) * r, y, math.cos(math.radians(a + k * 45 + 22.5)) * r) for k in range(8)])
    t.put(lofted(rings), front(), 'teal', name='shafts', mat='hull', crease=20)
    for y, r, a in ((19, 9.1, 12), (25, 8.55, 17.4), (31, 8.0, 23.5), (37, 7.5, 29)):
        for k in range(8):
            t.windows(about(Y, a + k * 45) @ V(0, y, r * 0.945), 5.4, 2.2, about(Y, a + k * 45) @ about(X, -5))
        t.metal('bands', K).lathe([[r * 1.02, -0.2], [r * 1.06, 0], [r * 1.02, 0.2]], (0, y - 2.6, 0), Y, 8, hint=about(Y, a + 22.5) @ Z)
    # the head: three decks that hang out on one side, like the bridge of a ship
    for i, (y, w, d, dz, col) in enumerate(((45, 11.5, 9.0, 1.5, L), (50.6, 13.2, 10.2, 3.4, 'hull red'), (56.2, 9.4, 7.4, 1.4, L))):
        o = curve(mirrored([(0, d + dz + 2, 1), (w * 0.55, d + dz, 1), (w, dz + 2, 1), (w * 0.9, -d + dz, 1), (0, -d + dz - 0.6, 1)]))
        t.put(cast(o, 2.0, ((0, 0.62), (0.9, 1)), 3), plan((0, y, 0)), col, name='decks', mat='hull')
        t.metal('deck edges', K).slab([[x, z] for x, z in np.array(o.buffer(1.3, join_style='mitre').exterior.coords)[:-1]], y - 2.55, y - 2.25, 'y', 0.05)
        t.rail([(x, y - 2.2, z) for x, z in np.array(o.buffer(1.1, join_style='mitre').simplify(0.3).exterior.coords)[:-1]], 1.1, colour=O, gap=2.6, closed=True)
        t.windows((0, y, d + dz + 1.05), w * 0.9, 1.9, about(X, 0))
        for sx in (1, -1):
            e = V(w * 0.78 * sx, y, dz + 2 + (d - 2) * 0.5)
            t.windows(e + V(0.02 * sx, 0, 0.02), w * 0.45, 1.9, about(Y, math.degrees(math.atan2((d - 2), w * 0.45)) * sx))
            t.windows((w * 0.955 * sx, y, dz - d * 0.36), d * 0.9, 1.9, about(Y, 90 * sx + 6 * sx))
    t.canopy([V(x, y, z) for y, w, f, b in ((58.2, 5.4, 9.2, -3), (61.6, 6.4, 10.6, -3), (64.2, 4.4, 7.6, -3)) for x, z in ((-w * 0.5, f), (w * 0.5, f), (w, f * 0.4), (w, b), (-w, b), (-w, f * 0.4))], 'base', K, 0.16, lambda n, q: abs(n[1]) > 0.75 or n[2] < -0.8, M_, glass='dark')
    # on top: a horn, aerials, and a light in a cage
    t.metal('masts', K).bar((0, 63, -3), (0, 77, -3), 0.32, 0.05, 8)
    for y, w in ((67, 4.2), (70, 3.2), (73, 2.1)):
        t.metal('masts', K).bar((-w, y, -3), (w, y, -3), 0.13, 0.02, 6)
        for sx in (1, -1):
            t.lamp((w * sx, y, -2.8), Z, 0.24, 'glow')
    t.light('beacons', 'signal', 'base', False).ball((0, 77.6, -3), 0.8, 10, 7)
    t.put(place(cast(curve([(0, 0.6, 1), (5, 1.1), (9, 3.2, 1), (9.4, 3.2, 1), (9.4, -3.2, 1), (9, -3.2, 1), (5, -1.1), (0, -0.6, 1)]), 0.6), front()), (about(Y, -40) @ side()[0] @ about(Z, 14), V(3.2, 62.6, 1.0)), 'brass', name='horns', mat='metal') if False else t.metal('horns', 'brass').lathe([[0.5, 0], [0.7, 3], [1.4, 5.6], [3.0, 7.6], [2.8, 7.7], [1.1, 5.8], [0, 5.2]], (4.4, 60.4, -3.6), unit(V(1, 0.28, -0.5)), 18)
    # way in: a stair as broad as the street, two lamps, doors as high as a house
    for i in range(9):
        t.tray('steps', 'hull', 'bone').cube((0, 0.18 + i * 0.36, 21.6 - i * 0.62), (6.4 - i * 0.12, 0.18, 0.4 + (9 - i) * 0.0 + 0.62))
    t.put(cast(curve([(-4.6, 0, 1), (4.6, 0, 1), (4.6, 6.2), (2.4, 9.4), (-2.4, 9.4), (-4.6, 6.2)]).difference(curve([(-3.2, -1, 1), (3.2, -1, 1), (3.2, 5.4), (1.7, 7.8), (-1.7, 7.8), (-3.2, 5.4)])), 1.7, ((0, 0.6), (0.3, 1))), front((0, 2.6, 15.4)), O, name='portals', mat='hull')
    t.metal('doors', 'copper').slab([[-3.2, 0], [3.2, 0], [3.2, 5.4], [1.7, 7.8], [-1.7, 7.8], [-3.2, 5.4]], -0.2, 0.2, 'z', 0.04, at=(0, 2.6, 15.6))
    t.metal('doors', K).cube((0, 6.2, 15.9), (0.12, 3.6, 0.1))
    for sx in (1, -1):
        t.lamp((5.8 * sx, 7.4, 17.4), V(0, -0.5, 1), 0.42, 'glow')
        lamp_post(t, (8.4 * sx, 0, 20), (-sx, 0, 0), 6.4, 0.26)
        folk.figure(t, 'base', (4.6 * sx, 3.3, 17.0), 0, 'plated', 'hard', 'pole')
    t.ladder((0, 38, -7.4), (0, 58, -7.4), -Z)
    organs.dress(t, 30, 5, names=('shafts', 'buttresses', 'halls'), walls=0.9, big=0.6)
    t.info['cut'] = 5
    t.info['smokes'] = [[6, 47, -8, 'base', 0.7], [-6, 47, -8, 'base', 0.7]]
    t.seat('steps', (0, 3.4, 18))
    t.seat('deck', (0, 48.5, 13))
    return t


def depot():
    """An open shed with ribs like a whale, cargo under it, and a crane that runs through it. 46 by 28 m."""
    t = Forge('depot', 'Depot', 19, kind='town', about='Everything that comes by air lies here until somebody asks for it')
    for i, z in enumerate((-20, -10, 0, 10, 20)):
        a = curve(mirrored([(0, 18.6, 1), (6, 18.0), (12, 14.6), (15.2, 8), (15.8, -0.4, 1), (13.6, -0.4, 1), (13.3, 7.4), (10.6, 12.6), (5.4, 15.8), (0, 16.4, 1)]))
        m = cast(a, 0.55, ((0, 0.5), (0.2, 1)))
        m = sink(m, pockets(a.buffer(-0.45), [[(x * s, y), (x * s * 0.8, y - 2)] for s in (1, -1) for x, y in ((6, 19), (12, 15.6), (16, 9), (16.5, 4))], 0.6, 0.1, 0.3), 0.55, 0.3, 0.1)
        t.put(m, front((0, 0, z)), O if i in (0, 4) else K, name='ribs', mat='hull')
    for i, x0 in enumerate((-15.2, 1.6)):  # the roof is in two halves that do not meet: light comes in between
        s = 1 if x0 > 0 else -1
        pts = [(1.8 * s, 18.9), (6 * s, 18.4), (12.2 * s, 15.0), (15.5 * s, 8.4)]
        for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
            t.tray('roofs', 'hull', 'teal' if s > 0 else 'dark teal').slab([[xa, ya], [xb, yb], [xb, yb - 0.25], [xa, ya - 0.25]], -22.5, 22.5, 'z')
    t.tray('floors', 'hull', 'iron').slab([[-14, -22.5], [14, -22.5], [14, 22.5], [-14, 22.5]], -0.3, 0.12, 'y', 0.05)
    # a crane on rails under the roof
    for sx in (1, -1):
        t.metal('rails', K).cube((11.2 * sx, 12.0, 0), (0.3, 0.45, 22))
    g = t.slide('gantry', (0, 12.6, -8), Z, -10, 24)
    for z in (-9, -7):
        t.truss((-11.4, 13.1, z), (11.4, 13.1, z), 0.7, 1.3, 0.09, 12, g, M_, (0, 0, 1))
    tr = t.slide('trolley', (-2, 12.6, -8), X, -7, 10, g)
    t.paint('trolleys', O, tr).block((-2, 13.9, -8), (1.5, 0.5, 1.6), 0.1)
    hk = t.slide('hook', (-2, 6.5, -8), Y, -3.4, 3.5, tr)
    t.metal('spreaders', M_, hk).cube((-2, 6.5, -8), (2.6, 0.16, 1.2))
    bits.crate(t, hk, (-2, 4.9, -8), (2.4, 1.35, 1.25), 'teal', 3)
    for x in (-4.2, 0.2):
        t.rope(tr, (x, 13.4, -8), hk, (x, 6.7, -8), 0.05)
    rng = np.random.default_rng(31)
    for i, z in enumerate((-18.5, -14.5, 4, 8, 12, 16)):
        for k, x in enumerate((-10, -5.2, 5.4, 10.2)):
            if rng.random() < 0.25:
                continue
            for r in range(int(rng.integers(1, 4))):
                bits.crate(t, 'base', (x, 1.5 + r * 2.74, z), (2.3, 1.35, 1.7), PAINT[int(rng.integers(10))], i * 9 + k + r)
    for i in range(9):
        x, z = float(rng.uniform(-3, 3)), float(rng.uniform(-3, 20))
        t.metal('drums', ('hull red', 'teal', 'mustard')[i % 3]).lathe([[0.4, 0], [0.44, 0.05], [0.44, 1.2], [0.4, 1.25], [0, 1.25]], (x + 17.5 if i % 2 else x - 17.5, 0, z), Y, 12)
    for sx in (1, -1):
        for z in (-20, 0, 20):
            t.lamp((12.6 * sx, 11.0, z + 0.7), V(-0.5 * sx, -1, 0), 0.28, 'glow')
    t.number((0, 17.4, 20.62), 1.5, '14')
    for p, yaw, su, sh, ld, ps in (((2, 0.12, 1), 200, 'driller', 'lamp', None, dict(armL=-150, armR=-140)), ((-13, 0.12, 21), 40, 'moss', 'hard', 'box', dict(armL=-62, armR=-62)), ((7.6, 0.12, 21.3), -20, 'visor', 'tube', None, dict(armL=-40, foreL=-60))):
        folk.figure(t, 'base', p, yaw, su, sh, ld, ps)
    t.info['cut'] = 5
    t.info['stance'] = {'gantry': 6, 'trolley': 3}
    t.seat('floor', (0, 0.3, 2))
    return t


def pier():
    """A quay on legs, 96 m long, with room for a Gannet at its end. It stands in the sea: y = 0 is the water, and it begins at z = 0 on the shore."""
    t = Forge('pier', 'Pier', 16, kind='town', about='What comes in by air goes out by road from here')
    D = 2.6
    for x0, x1, z0, z1 in ((-5, 5, -14, 70), (-15, 15, 70, 96)):
        t.tray('decks', 'hull', 'dark cream').slab([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], D - 0.7, D, 'y', 0.08)
        t.metal('deck edges', S_).slab([[x0 - 0.3, z0], [x1 + 0.3, z0], [x1 + 0.3, z1 + (0.3 if z1 > 90 else 0)], [x0 - 0.3, z1 + (0.3 if z1 > 90 else 0)]], D - 1.1, D - 0.62, 'y', 0.05)
    legs = [(x, z) for z in range(4, 70, 11) for x in (-4, 4)] + [(x, z) for z in (72, 83, 94) for x in (-13.5, -4.5, 4.5, 13.5)]
    for x, z in legs:
        t.metal('piles', K).lathe([[0.62, -24], [0.62, D - 1.0]], (x, 0, z), Y, 10)
        t.paint('pile bands', 'hull red').lathe([[0.7, -0.6], [0.72, -0.5], [0.72, 0.5], [0.7, 0.6]], (x, 0, z), Y, 10)
    for z in range(4, 60, 11):
        for s in (1, -1):
            t.metal('braces', K).bar((-4 * s, -3.5, z), (4 * s, D - 1.2, z), 0.16, 0, 6)
    for sx in (1, -1):
        for z in range(3, 68, 9):
            t.metal('bollards', M_).lathe([[0.3, 0], [0.24, 0.15], [0.24, 0.62], [0.4, 0.7], [0.36, 0.9], [0, 0.92]], (4.4 * sx, D, z), Y, 10)
            t.tray('fenders', 'rubber', S_).lathe([[0.42, -0.24], [0.8, -0.28], [0.9, 0], [0.8, 0.28], [0.42, 0.24]], (5.55 * sx, D - 1.2, z + 3), X, 12, hint=Y)
        for z in range(8, 70, 16):
            lamp_post(t, (3.9 * sx, D, z + (8 if sx < 0 else 0)), (-sx, 0, 0), 5.2)
    for i, x in enumerate((-13, -6.5, 0, 6.5, 13)):
        t.metal('bollards', M_).lathe([[0.42, 0], [0.33, 0.2], [0.33, 0.85], [0.55, 0.95], [0.5, 1.2], [0, 1.24]], (x, D, 95), Y, 12)
    # a crane with a long neck on a tower, a hut, cargo that waits
    organs.crane(t, 'crane', (-10.5, D, 80), 9, 25, M_, r=0.55, lean=26)
    homes.home(t, 'base', (11, D, 74.5), (3.2, 2.0, 2.6), L, 'teal', seed=9, floors=1, foot=0.3)
    rng = np.random.default_rng(6)
    for x, z, n in ((9, 82, 2), (3.8, 82, 1), (9, 87.6, 1), (-2.4, 87.8, 2), (3.4, 88.2, 1)):
        for r in range(n):
            bits.crate(t, 'base', (x, D + 1.36 + r * 2.72, z), (2.4, 1.33, 1.5), PAINT[int(rng.integers(10))], int(x * 3 + r))
    t.ladder((5.15, -0.6, 40), (5.15, D + 0.1, 40), X)
    t.ladder((-5.15, -0.6, 18), (-5.15, D + 0.1, 18), -X)
    # two small boats that belong to somebody
    for x, z, yaw, col in ((7.4, 31, 4, 'coral'), (-7.6, 52, -176, 'teal')):
        Q = about(Y, yaw)
        h = lofted(ribs([(q, [(0.03, a), (w * 0.7, a + 0.12), (w, a + 0.55), (w * 1.04, b), (0.03, b)]) for q, w, a, b in ((3.2, 0.12, 0.2, 1.05), (2.2, 0.75, -0.25, 0.85), (0, 1.1, -0.4, 0.72), (-2.4, 1.0, -0.35, 0.75), (-3.0, 0.85, -0.2, 0.8))]))
        t.put(h - brick((0, 0.75, -0.5), (0.86, 0.55, 2.0)), (Q, V(x, 0, z)), col, name='boats')
        for q in (-1.6, 0.2):
            t.paint('benches', 'timber').cube(V(x, 0.5, z) + Q @ V(0, 0, q), (0.9, 0.05, 0.22), Q)
        t.metal('engines', K).block(V(x, 0.75, z) + Q @ V(0, 0, -3.1), (0.25, 0.42, 0.24), 0.05, Q)
    for p, yaw, su, sh, ld, ps in (((4.2, D, 58), 80, 'coat', 'coat', None, dict(sit=1)), ((-12, D, 92), 10, 'driller', 'lamp', None, dict(armL=-160, armR=-150)), ((1, D, 92.5), 20, 'moss', 'hard', None, dict(armL=-20)), ((6.8, D, 78.8), 200, 'visor', 'tube', 'box', dict(armL=-62, armR=-62))):
        folk.figure(t, 'base', p, yaw, su, sh, ld, ps)
    t.lamp((0, D + 3.4, 95.6), Z, 0.36, 'signal')
    t.metal('lamp posts', K).bar((0, D, 95.4), (0, D + 3.5, 95.4), 0.1, 0, 6)
    t.info['cut'] = 5
    t.info['stance'] = {'crane': 30}
    t.seat('end', (3, D + 0.1, 92))
    return t


def works():
    """A smelter: three chimneys that lean together, a furnace with its mouth open, tanks and pipes. 58 m."""
    t = Forge('works', 'Smelter', 58, kind='town', about='Ore goes in at one end. What comes out at the other is worth fighting over')
    # the furnace: a bell on six legs with fire in its belly
    c = V(-9, 0, 2)
    t.tray('furnaces', 'hull', 'rust').lathe([[6.2, 5.0], [8.6, 6.4], [9.4, 9.5], [8.6, 15], [6.4, 21], [4.8, 25], [4.8, 28], [5.6, 28.4], [5.6, 29.4], [4.2, 29.6]], c, Y, 26)
    for y in (6.6, 12, 18, 23.6):
        r = np.interp(y, [5, 6.4, 9.5, 15, 21, 25], [6.2, 8.6, 9.4, 8.6, 6.4, 4.8])
        t.metal('hoops', K).hoop(c + V(0, y, 0), Y, r + 0.08, 0.3, 30, 6)
    for i in range(6):
        Q = about(Y, i * 60 + 30)
        t.put(cast(curve([(5.4, 7.4, 1), (9.4, 9.4, 1), (11.6, 0, 1), (9.8, 0, 1), (8.4, 4.4), (6.4, 5.4, 1)]), 0.7, ((0, 0.5), (0.2, 1))), (Q @ side()[0], c), K, name='legs', mat='metal')
    t.metal('mouths', S_).lathe([[2.4, -0.4], [3.3, 0.2], [3.3, 1.4], [2.5, 1.5], [2.3, 0.4]], c + V(0, 9.4, 8.8), Z, 20)
    t.light('fire', '#ff8a30', 'base', False).lathe([[2.4, 0.3], [0, 0.5]], c + V(0, 9.4, 8.8), Z, 18)
    t.light('fire', '#ffb050', 'base', False).pipe([c + V(0, 7.6, 10), c + V(0, 5.0, 11.2), c + V(0.2, 1.6, 11.4)], 0.5, 8)
    t.metal('ladles', K).lathe([[1.6, 0], [2.2, 0.5], [2.6, 2.2], [2.4, 2.3], [2.0, 1.0], [0, 0.8]], c + V(0, 0, 11.6), Y, 16)
    t.light('fire', '#ffb050', 'base', False).lathe([[2.2, 1.7], [0, 1.8]], c + V(0, 0, 11.6), Y, 14)
    # chimneys that lean on each other
    tops = [V(9.0, 56, -8), V(12.5, 50, -4.5), V(5.6, 46, -4)]
    for i, (a, b, r) in enumerate(((V(13, 0, -13), tops[0], 2.6), (V(18, 0, -3), tops[1], 2.2), (V(3, 0, -9), tops[2], 2.0))):
        d = float(np.linalg.norm(b - a))
        w = unit(b - a)
        t.tray('chimneys', 'hull', ['dark cream', 'hull red', 'dark cream'][i]).lathe([[r * 1.5, 0], [r * 1.35, d * 0.06], [r, d * 0.3], [r * 0.78, d * 0.93], [r * 1.0, d * 0.95], [r * 1.0, d], [r * 0.7, d], [r * 0.6, d * 0.94]], a, w, 18, hint=X)
        for k in (0.55, 0.72):
            t.metal('hoops', K).hoop(a + (b - a) * k, w, r * 0.92, 0.22, 20, 6)
        t.tray('chimney bands', 'hull', 'bone' if i == 1 else 'hull red').lathe([[r * 0.87, d * 0.8], [r * 0.83, d * 0.86]], a, w, 18, hint=X)
        t.light('nav lamps', 'signal', 'base', False).ball(b + V(0, 0.3, r), 0.3, 8, 5)
        q = V(1, 0, 0)
        t.ladder(a + V(0, 0, 0) + w * 2 + Z * r * 1.5, a + w * d * 0.93 + Z * r * 0.86, Z)
    t.truss((8.6, 38, -9), (12.6, 38, -4.6), 1.4, 1.4, 0.12, 5)
    t.truss((5.0, 33, -6), (12.8, 33, -8.8), 1.4, 1.4, 0.12, 7)
    # pipes from one to the other, tanks, a control house on stilts, a belt that feeds it
    t.tray('pipes', 'hull', 'mustard').pipe([c + V(0, 29.4, 0), c + V(0, 34, 0), c + V(4, 36, -4), V(3.2, 28, -7), V(4.0, 24, -7.6)], 1.3, 12, seg=5)
    for k, (x, z, r, hh, col) in enumerate(((20, 9, 4.2, 11, 'teal'), (12.4, 12, 3.2, 8, 'cream'), (27, 4, 3.0, 13, 'mustard'))):
        t.tray('tanks', 'hull', col).lathe([[r, 0], [r, hh], [r * 0.75, hh + r * 0.35], [0, hh + r * 0.45]], (x, 0, z), Y, 24)
        t.rail([(x + math.sin(a) * r * 0.95, hh, z + math.cos(a) * r * 0.95) for a in np.linspace(0, math.tau, 13)[:-1]], 1.1, colour=O, closed=True, gap=2)
        t.ladder((x + r + 0.3, 0, z), (x + r + 0.3, hh, z), X)
        t.metal('pipes', K).pipe([(x, 1.2, z + r), (x, 1.2, z + r + 1.5), (x - 6, 1.2, z + r + 1.5)], 0.3, 8, seg=3)
    homes.block(t, 'base', (2.5, 0, 12.5), (6.0, 5.0, 3.6), 'cream', 'hull red', seed=61, foot=0.3)
    a, b = V(-34, 1.5, -6), V(-11.5, 31.6, 1.2)
    t.truss(a, b, 2.4, 1.6, 0.16, 16, colour=M_, side=(0, 0, 1))
    t.tray('belts', 'rubber', S_).slab([[0, 1.0], [float(np.linalg.norm(b - a)), 1.0], [float(np.linalg.norm(b - a)), 0.8], [0, 0.8]], -1.0, 1.0, frame=np.column_stack([*[span(a, b, Y)[0][:, i] for i in range(3)]]), at=a)
    for k in (0.33, 0.66):
        q = a + (b - a) * k
        t.truss((q[0], 0, q[2]), q, 1.8, 1.2, 0.13, 6, colour=K, side=(0, 0, 1))
    rng = np.random.default_rng(4)
    ore = t.tray('ore', 'paint', '#4b4350')
    for i in range(24):
        k = rng.uniform(0.02, 0.98)
        ore.cube(a + (b - a) * k + V(0, 1.4, rng.uniform(-0.5, 0.5)), rng.uniform(0.25, 0.5, 3), about(unit(rng.normal(size=3)), rng.uniform(0, 180)))
    t.put(lofted([[(x0 + math.sin(q) * r, y, -6 + math.cos(q) * r) for q in np.linspace(0, math.tau, 10)[:-1]] for x0, y, r in ((-36, -0.5, 8.5), (-36, 2.0, 6.0), (-36, 4.6, 2.6), (-36, 5.6, 0.4))]), front(), '#4b4350', name='ore heaps', mat='paint', crease=16)
    for x, z in ((-20, 14), (2, 20), (22, 18)):
        lamp_post(t, (x, 0, z), (0, 0, -1), 6, 0.26)
    for p, yaw, su, sh, ps in (((-12.6, 0, 13.4), 60, 'driller', 'lamp', dict(armL=-60, armR=-60)), ((-4.6, 0, 14.8), -120, 'plated', 'hard', dict(armR=-110, foreR=-30)), ((9, 0, 17), 20, 'rust', 'hard', {})):
        folk.figure(t, 'base', p, yaw, su, sh, None, ps)
    organs.dress(t, 24, 3, names=('furnaces', 'chimneys', 'tanks'), walls=0.95, big=0.6)
    t.info['cut'] = 5
    t.info['smokes'] = [[*map(float, q), 'base', r] for q, r in zip(tops, (2.3, 2.0, 1.7))] + [[-9, 30, 2, 'base', 1.1]]
    t.seat('yard', (-2, 0.1, 17))
    return t


def windmill():
    """A wind engine: a mast that leans into the wind, and five sails like the fins of a fish. 116 m to the tip."""
    t = Forge('windmill', 'Wind Engine', 116, kind='town', about='Lowmoor never stops blowing, so somebody put it to work')
    m = curve([(-6.5, 0, 1), (6.5, 0, 1), (4.0, 14), (2.6, 40), (3.4, 70, 1), (0.4, 73, 1), (-1.6, 66), (-1.6, 40), (-3.0, 14)])
    solid = cast(m, [(-7, 2.0), (0, 3.2), (7, 2.0)], ((0, 0.3), (1.2, 0.8), (2.6, 1)), 3)
    solid = sink(solid, pockets(curve([(-2.2, 5, 1), (2.4, 5, 1), (1.2, 34, 1), (0.0, 34, 1)]), [[(-9, 14), (9, 16)], [(-9, 24), (9, 25)]], 0.8, 0.4, 0.4), 3.0, 0.8, 0.1)
    t.put(solid, side(), L, name='masts', mat='hull')
    t.put(solid ^ prism(rect(-20, 50, 20, 56), -9, 9), side((0.02, 0, 0)), O, name='mast bands', mat='hull') if False else None
    for sx in (1, -1):
        t.put(cast(curve([(0, 0, 1), (3.0, 0, 1), (11.5, -0.6, 1), (12.6, 1.4, 1), (4.0, 13), (1.6, 22, 1), (0, 22, 1)]), 1.1, ((0, 0.4), (0.4, 1))), (np.array([[sx, 0, 0], [0, 1, 0], [0, 0, sx]], float), V(0, 0, 0)), K, name='roots', mat='hull')
    h = V(0, 72, 6.2)
    t.put(cast(curve([(-7.5, 71, 1), (-8.2, 74.5), (-3, 77), (3.5, 76, 1), (5.2, 72, 1), (3.5, 68.6, 1), (-3.5, 69.5)]), 3.0, ((0, 0.4), (0.8, 0.85), (1.8, 1)), 2), side(), 'teal', name='nacelles', mat='hull')
    t.windows((3.02, 73.2, -1), 6, 1.7, about(Y, 90))
    t.windows((-3.02, 73.2, -1), 6, 1.7, about(Y, -90))
    r = t.spin('rotor', h, Z, 0.07)
    t.tray('hubs', 'hull', O, r).lathe([[2.7, -1.0], [3.1, 0.6], [2.6, 2.4], [1.2, 3.8], [0, 4.2]], h, Z, 20)
    # five sails like the fins of a fish, held by a ring and by stays: cloth on a bent spar, no two patched alike
    spar = curve([(1.0, -0.7, 1), (14, -1.1), (30, 0.2), (42, 3.4, 1), (42.6, 4.6, 1), (30, 1.9), (14, 0.7), (1.0, 0.7, 1)])
    sail = curve([(5.5, 0.4, 1), (16, 0.9), (30, 1.6), (41.5, 4.2, 1), (36, 9.6), (27, 12.6, 1), (22, 10.4), (13, 9.0, 1), (9.5, 5.4)])
    for i in range(5):
        Q = about(Z, i * 72 + 90)
        T_ = Q @ about(X, 13)
        t.put(cast(spar, [(0, 0.9), (20, 0.6), (43, 0.2)], ((0, 0.3), (0.5, 1)), 3), (T_, h), K, r, 'spars', 'metal')
        c_ = cast(sail, [(5, 0.2), (42, 0.12)], ((0, 0.5), (0.3, 1)), 3)
        cutter = prism(curve([(20.5, -9, 1), (26.5, -9, 1), (24.5, 20, 1), (17.5, 20, 1)]), -3, 3)
        t.put(c_ - cutter, (T_, h), ['bone', 'cream', 'bone', 'dark cream', 'cream'][i], r, 'sails', 'paint')
        t.put(c_ ^ cutter, (T_, h), ['hull red', 'hull red', 'teal', 'hull red', 'hull red'][i], r, 'sails', 'paint')
        for x, y in ((13, 8.6), (20, 9.8), (27, 12.0), (34, 9.8)):
            t.metal('battens', K, r).bar(h + T_ @ V(x, 0.6, 0.25), h + T_ @ V(x, y, 0.25), 0.16, 0.02, 5)
        t.light('nav lamps', 'signal', r, False).ball(h + T_ @ V(42.4, 4.2, 0), 0.4, 8, 5)
        P_, N_ = h + T_ @ V(24, 0.6, 0.3), h + about(Z, i * 72 + 162) @ about(X, 13) @ V(24, 0.6, 0.3)
        t.metal('stays', 'pale steel', r).bar(P_, N_, 0.07, 0, 5).bar(P_, h + V(0, 0, 9.5), 0.07, 0, 5)
    t.metal('hub posts', K, r).bar(h, h + V(0, 0, 9.6), 0.45, 0.1, 8)
    tail = curve([(-7.5, 73.4, 1), (-20, 75.6), (-27, 84, 1), (-31, 84.6, 1), (-29, 76), (-31.5, 66, 1), (-27.5, 66.4, 1), (-20, 72.6), (-7.5, 71.6, 1)])
    t.put(cast(tail, 0.35, ((0, 0.3), (0.4, 1)), 3), side(), O, name='vanes', mat='hull')
    homes.home(t, 'base', (9.5, 0, 6), (3.4, 3.0, 3.4), 'sand', 'teal', seed=77, foot=0.3)
    t.ladder((0, 0.2, -6.6), (0, 14, -3.3), -Z)
    t.rail([(2.6, 77.0, 1.5), (2.6, 77.0, -5), (-2.6, 77.0, -5), (-2.6, 77.0, 1.5)], 1.1, colour=O, closed=True)
    t.lamp((0, 4.2, 6.6), Z, 0.3, 'glow')
    t.info['cut'] = 6
    return t


def beacon():
    """A lighthouse: a leg bent like a wader's, with a lamp for a head. 52 m."""
    t = Forge('beacon', 'Beacon', 52, kind='town', about='It looks for those who are late')
    leg = curve([(-7, -2, 1), (7, -2, 1), (3.2, 10), (1.0, 22), (4.4, 34), (4.8, 40, 1), (0.6, 41, 1), (-1.6, 33), (-3.0, 20), (-4.0, 9)])
    m = cast(leg, 2.6, ((0, 0.35), (0.8, 0.82), (1.8, 1)), 2)
    for i, (y0, y1) in enumerate(((-3, 9), (9, 17), (17, 25), (25, 33), (33, 42))):
        t.put(m ^ prism(rect(-20, y0, 20, y1), -9, 9), side(), 'hull red' if i % 2 else L, name='towers', mat='hull')
    t.tray('feet', 'hull', 'dark cream').lathe([[11, -6], [10.5, 0.2], [9.6, 1.2], [0, 1.2]], (0, 0, 0), Y, 16)
    c = V(0, 43.5, 3.4)
    t.metal('galleries', K).lathe([[2.0, -2.8], [4.8, -1.9], [5.0, -1.5], [0, -1.5]], c, Y, 18)
    t.rail([c + V(math.sin(a) * 4.8, -1.5, math.cos(a) * 4.8) for a in np.linspace(0, math.tau, 17)[:-1]], 1.1, colour=O, closed=True, gap=2)
    hd = t.spin('lamp', c, Y, 0.09)
    t.metal('lamp drums', 'brass', hd).lathe([[1.7, -1.4], [1.9, -1.2], [1.9, 1.2], [1.7, 1.4], [0, 1.4]], c, Y, 18)
    t.lamp(c + V(0, 0, 1.7), Z, 1.15, 'glow', hd)
    for i in range(8):
        a = i * math.pi / 4 + 0.2
        t.metal('lamp posts', K).bar(c + V(math.sin(a) * 3.1, -1.5, math.cos(a) * 3.1), c + V(math.sin(a) * 2.9, 2.4, math.cos(a) * 2.9), 0.13, 0.02, 6)
    t.tray('hats', 'hull', 'teal').lathe([[4.2, 2.3], [4.3, 2.6], [2.8, 4.0], [0.6, 5.4], [0.4, 7.6], [0, 7.8]], c, Y, 18)
    homes.home(t, 'base', (6.6, 1.2, 2.5), (2.6, 2.4, 3.0), 'cream', 'hull red', seed=33, foot=0.2)
    t.ladder((0, 1.2, -5.4), (0, 9, -4.0), -Z)
    organs.dress(t, 10, 9, names=('towers',), walls=0.98, big=0.5)
    t.beam = dict(bone=hd, at=t._r(c + V(0, 0, 2)), way=[0, -0.05, 1])
    t.info['beam'] = t.beam
    t.info['cut'] = 4
    t.seat('gallery', c + V(0, -1.4, 4.0))
    return t


def market():
    """What fills a square: stalls, a well, benches, a tree in a pot, and an argument. 26 by 26 m."""
    t = Forge('market', 'Market', 9, kind='town', about='')
    rng = np.random.default_rng(17)
    for i in range(9):
        a = i / 9 * math.tau
        p = V(math.sin(a) * 10.4, 0, math.cos(a) * 10.4)
        Q = about(Y, math.degrees(a) + 180)
        f = lambda x, y, z: p + Q @ V(x, y, z)
        for sx in (1, -1):
            for z, h in ((1.0, 2.5), (-1.1, 3.0)):
                t.metal('poles', K).bar(f(1.8 * sx, 0, z), f(1.8 * sx, h, z), 0.05, 0.01, 6)
        t.paint('awnings', PAINT[(i * 3 + 1) % 10]).slab([[1.6, 2.35], [-1.3, 3.1], [-1.3, 3.0], [1.6, 2.25]], -2.1, 2.1, 'x', 0, at=p, rot=Q)
        t.paint('awnings', 'bone').slab([[1.62, 2.38], [-1.28, 3.13], [-1.28, 3.0], [1.62, 2.25]], -0.5, 0.5, 'x', 0, at=p, rot=Q)
        t.paint('counters', 'timber').block(f(0, 0.55, 0.7), (1.75, 0.5, 0.4), 0.04, Q)
        for k in range(5):
            t.paint('wares', PAINT[int(rng.integers(10))]).block(f(-1.35 + k * 0.66, 1.22, 0.7), (0.24, 0.17, 0.24), 0.05, Q)
        t.lamp(f(0, 2.35, 0.9), V(0, -1, 0), 0.12, 'glow')
        folk.figure(t, 'base', f(rng.uniform(-0.8, 0.8), 0, -0.3), math.degrees(a) + 180, list(folk.SUITS)[i % 6], ('hard', 'coat', 'tube')[i % 3], None, dict(armL=-30 - 40 * (i % 3), foreL=-40))
    # the well: a pump with three spouts, and a crystal under glass
    t.tray('wells', 'hull', 'dark cream').lathe([[3.2, 0], [3.2, 0.9], [2.7, 0.95], [2.7, 0.5], [0, 0.5]], (0, 0, 0), Y, 16)
    t.metal('pumps', 'copper').lathe([[0.8, 0.5], [0.6, 1.2], [0.42, 2.8], [0.9, 3.2], [0.9, 3.6], [0, 3.7]], (0, 0, 0), Y, 14)
    t.light('crystals', '#c45aa0', 'base', False).lathe([[0.0, 3.6], [0.5, 4.2], [0.36, 5.4], [0, 6.3]], (0, 0, 0), Y, 6)
    for i in range(3):
        a = i * 2.1
        d = V(math.sin(a), 0, math.cos(a))
        t.metal('pumps', 'copper').pipe([V(0, 2.4, 0), V(0, 2.6, 0) + d * 0.9, V(0, 2.2, 0) + d * 1.5, V(0, 1.7, 0) + d * 1.55], 0.12, 8, seg=4)
        lamp_post(t, d * 5.6, (-d[0], 0, -d[2]), 4.8)
        tables(t, float(math.sin(a + 1) * 6.2), float(math.cos(a + 1) * 6.2), i)
    for p, yaw, su, sh, ps in (((4.4, 0, 1.2), -80, 'rust', 'hard', dict(armR=-100, foreR=-20)), ((3.3 - 6.2, 0, 3.9), 120, 'visor', 'tube', dict(armL=-120)), ((-3.6, 0, 3.0), 60, 'coat', 'coat', {})):
        folk.figure(t, 'base', p, yaw, su, sh, None, ps)
    t.info['cut'] = 3
    return t


for _f, _i in ((terrace_a, 'terracea'), (terrace_b, 'terraceb')):
    _f.id = _i
ALL = [terrace_a, terrace_b, moot, depot, pier, works, windmill, beacon, market]


def logs():
    """Trunks from Tallwood, waiting for the saw: each is as thick as a house is high. 74 by 34 m."""
    t = Forge('logs', 'Timber Yard', 26, kind='town', about='One of these keeps a town warm for a winter')
    rng = np.random.default_rng(12)

    def trunk(a, b, r, seed):
        q = np.random.default_rng(seed)
        way, L_ = unit(V(*b) - V(*a)), float(np.linalg.norm(V(*b) - V(*a)))
        x = unit(np.cross(Y, way)); y = np.cross(way, x)
        w = q.uniform(0.93, 1.07, (4, 12))
        rings = [V(*a) + way * L_ * k + np.array([(math.cos(j / 12 * math.tau) * x + math.sin(j / 12 * math.tau) * y) * r * (1.06 - 0.1 * k) * w[i][j] for j in range(12)]) for i, k in enumerate((0, 0.3, 0.7, 1))]
        t.put(lofted(rings), front(), '#6a5443', name='trunks', mat='paint', crease=16)
        for e, s in ((V(*a), -1), (V(*b), 1)):
            t.paint('cuts', '#c39a6a').lathe([[r * 0.93, 0], [r * 0.6, 0.12], [0, 0.14]], e, way * s, 14)
            t.paint('year rings', '#a87c4f').lathe([[r * 0.62, 0.1], [r * 0.58, 0.16], [r * 0.5, 0.14]], e, way * s, 14)
        return way

    for i, (z, y, r) in enumerate(((-9.4, 5.4, 4.5), (0, 5.8, 4.9), (9.6, 5.3, 4.4), (-4.6, 13.4, 4.2), (4.9, 13.5, 4.0))):
        trunk((-32 + rng.uniform(-2, 2), y, z), (30 + rng.uniform(-3, 3), y, z), r, 40 + i)
    for x in (-22, 0, 22):  # what they lie in
        t.put(cast(curve([(-16, 0, 1), (16, 0, 1), (17, 8, 1), (15, 8.4, 1), (13.6, 1.4), (-13.6, 1.4), (-15, 8.4, 1), (-17, 8, 1)]), 0.6, ((0, 0.5), (0.2, 1))), (about(Y, 90) , V(x, 0, 0)), O if x else K, name='cradles', mat='hull')
        t.tray('chains', 'rubber', S_).pipe([(x + 1.6, 1.0, 15.6), (x + 1.6, 9.0, 14.6), (x + 1.6, 17.6, 7.0), (x + 1.6, 18.2, 0), (x + 1.6, 17.6, -7.0), (x + 1.6, 9.0, -14.6), (x + 1.6, 1.0, -15.6)], 0.22, 6, seg=3)
    # a saw on an arch that goes along them
    g = t.slide('saw', (-10, 0, 0), X, -16, 34)
    t.put(cast(curve(mirrored([(0, 25.6, 1), (9, 25), (18, 19), (20.4, 9), (20.6, 0.6, 1), (18.6, 0.6, 1), (18.2, 9), (16, 17.4), (8, 22.6), (0, 23.2, 1)])), 1.0, ((0, 0.5), (0.3, 1))), (about(Y, 90), V(-10, 0, 0)), M_, g, 'arches', 'hull')
    c = t.slide('blade', (-10, 21, 4.9), Y, -6, 2, g)
    t.metal('blade arms', K, c).bar((-10, 21, 4.9), (-10, 27.4, 4.9), 0.5, 0.05, 8)
    b = t.spin('blade turn', (-7.8, 20.4, 4.9), X, 1.3, c)  # beside the arch and the arm, not in them
    t.metal('blade arms', K, c).bar((-10.4, 20.4, 4.9), (-8.4, 20.4, 4.9), 0.62, 0.05, 10)
    t.metal('blades', 'pale steel', b).lathe([[4.4, -0.09], [4.7, 0], [4.4, 0.09], [0, 0.1]], (-7.8, 20.4, 4.9), X, 28)
    t.metal('blade hubs', O, b).lathe([[1.0, -0.4], [1.0, 0.4], [0, 0.5]], (-7.8, 20.4, 4.9), X, 12).slab([[-3.4, -0.28], [3.4, -0.28], [3.4, 0.28], [-3.4, 0.28]], 0.1, 0.2, 'x', 0, at=(-7.8, 20.4, 4.9))
    t.paint('cabs', 'teal', g).block((-10, 17.4, -14.4), (1.5, 1.5, 2.2), 0.3)
    t.windows((-8.46, 17.7, -14.4), 3.4, 1.7, about(Y, 90), g)
    for sx in (1, -1):
        t.tray('bogies', 'hull', K, g).block((-10, 0.8, 19.6 * sx), (2.6, 0.8, 1.0), 0.15)
        t.metal('rails', K).cube((8, 0.12, 19.6 * sx), (34, 0.12, 0.3))
        t.lamp((-9, 20, 14 * sx), V(1, -0.6, 0), 0.4, 'glow', g)
    homes.home(t, 'base', (39.5, 0, 8), (3.2, 2.4, 3.2), 'sand', 'moss', about(Y, 90), seed=83, foot=0.3)
    t.ladder((-33.6, 0, 3), (-33.6, 10.4, 3), -X)
    for p, yaw, su, sh, ps in (((-2, 17.55, -4.2), 60, 'rust', 'hard', dict(armL=-40)), ((12, 17.5, 5), -100, 'moss', 'hard', {}), ((34, 0, -6), 80, 'plated', 'hard', dict(armR=-70)), ((35.6, 0, -4.4), -120, 'visor', 'tube', dict(armL=-30, foreL=-80))):
        folk.figure(t, 'base', p, yaw, su, sh, None, ps)
    t.info['cut'] = 4
    t.info['stance'] = {'saw': 6}
    t.seat('top', (4, 18.3, 0))
    return t


ALL.append(logs)
