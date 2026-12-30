# The Hoop: trains that float on magnets, 450 km/h, and the halts where they stop. Every car is a machine of its own; the game puts
# them one behind the other on the line (rail.js, life.js). The top of the beam they ride on is y = 0; its flanges are 1.5 m to
# either side and 0.5 m thick, and the arms of a car reach round them from below. A floor is 1.3 m up, everywhere.
import math

import numpy as np
from shapely.geometry import Point, Polygon, box

import folk
import homes
import tech
from castings import Forge, V, X, Y, Z, about, cast, front, lofted, place, ribs, side, tube, union, unit
from machines_home import shut
from tech import DIM, HEAT, hazard, motor, radiator, reactor

G, D, L, O, K, C, S = 'slate blue', 'dark teal', 'cream', 'signal', 'dark iron', 'copper', 'pale steel'
FLOOR = 1.3
#: half a car from the skirt up to the middle of the roof: [x, y]
RIB = [(1.72, 0.92), (2.2, 1.34), (2.36, 2.3), (2.2, 3.95), (1.52, 4.8), (0.8, 5.0), (0.0, 5.0)]
ROLL = ((0, 0.6), (0.03, 1))


def ring(grow=0.0, rows=RIB):
    p = Polygon([(x, y) for x, y in rows] + [(-x, y) for x, y in rows[::-1] if x > 0])
    return p.buffer(grow, join_style='mitre') if grow else p


def panel(t, s, z0, z1, a, b, colour, holes=(), thick=0.05, bone='base', name='shells', out=0.0, mat='paint', roll=ROLL, cut=0.0):
    """A plate on side s of a car between two points of its section. holes: [z0, z1, h0, h1, r] in metres along it and up it; cut: how much
    the corners are taken off."""
    a, b = V(a[0] * s, a[1], 0), V(b[0] * s, b[1], 0)
    up = unit(b - a)
    high = float(np.linalg.norm(b - a))
    along = -Z * s
    R = np.column_stack([along, up, np.cross(along, up)])
    f = lambda z: -z * s
    p = box(min(f(z0), f(z1)), 0, max(f(z0), f(z1)), high)
    if cut:
        p = p.buffer(-cut).buffer(cut, join_style='bevel')
    for z2, z3, h0, h1, r in holes:
        p = p.difference(box(min(f(z2), f(z3)) + r, h0 + r, max(f(z2), f(z3)) - r, h1 - r).buffer(r, quad_segs=2))
    o = a + R[:, 2] * out
    t.put(cast(p, thick, roll), (R, o), colour, bone, name, mat, crease=22)
    return R, o


def glass(t, R, o, s, holes, bone='base', deep=0.0):
    for z0, z1, h0, h1, r in holes:
        q = [o + R @ V(-z * s, h, deep) for z, h in ((z0, h0), (z1, h0), (z1, h1), (z0, h1))]
        t.tray('car glass', 'glass', '#ffffff', bone)._flat([(q if s < 0 else q[::-1], R[:, 2])])


def running(t, z0, z1, colour, stripe=O, n=None, cover=0.62):
    """What carries a car: sills, arms that hold on under the flange, magnets with the light of the gap between them, cold pipes."""
    long = z1 - z0
    n = n or max(4, round(long / 3.1))
    for s in (1, -1):
        t.put(cast(shut([(z0, 0.98), (z0 + 0.4, 0.66), (z1 - 0.4, 0.66), (z1, 0.98), (z1, 1.2), (z0, 1.2)]), 0.16, ROLL), side((1.36 * s, 0, 0)), K, name='sills', mat='metal')
        arm = shut([(1.2, 1.02), (2.0, 1.02), (2.2, 0.8), (2.24, -0.72), (2.02, -1.02), (1.1, -1.04), (0.98, -0.86), (1.02, -0.68), (1.78, -0.64), (1.86, 0.52), (1.72, 0.66), (1.2, 0.68)])
        for i in range(n):
            z = z0 + long * (i + 0.5) / n
            t.put(cast(Polygon([(x * s, y) for x, y in arm.exterior.coords]), 0.17, ((0, 0.6), (0.04, 1))), front((0, 0, z)), K, name='arms', mat='metal')
            t.metal('arm pins', 'iron', fine=True).bar((2.02 * s, 0.86, z - 0.24), (2.02 * s, 0.86, z + 0.24), 0.1, 0.02, 8).bar((2.0 * s, -0.86, z - 0.24), (2.0 * s, -0.86, z + 0.24), 0.09, 0.02, 8)
            t.metal('bumpers', S, fine=True).cube((1.72 * s, -0.1, z), (0.05, 0.26, 0.34))
        # the magnets under the flange, in blocks, and the light of the gap
        m = max(3, round(long / 1.7))
        for i in range(m):
            z = z0 + long * (i + 0.5) / m
            t.metal('magnets', 'iron').cube((1.3 * s, -0.78, z), (0.24, 0.12, long / m * 0.44))
            t.metal('coils', C, fine=True).cube((1.3 * s, -0.71, z), (0.27, 0.05, long / m * 0.3))
        t.light('dim gap', '#5fb4c9', 'base', False).cube((1.3 * s, -0.63, (z0 + z1) / 2), (0.2, 0.012, long / 2 - 0.3))
        t.light('dim gap', '#5fb4c9', 'base', False).cube((1.76 * s, 0.08, (z0 + z1) / 2), (0.012, 0.03, long / 2 - 0.3))
        for y, r, c in ((0.36, 0.07, S), (0.18, 0.05, C)):
            t.metal('cold pipes', c).pipe([(2.3 * s, y, z0 + 0.5), (2.3 * s, y, z1 - 0.5)], r, 6, curve=False)
        # skirts in pieces, so that the arms show between them
        k = max(2, round(long / 6.2))
        for i in range(k):
            a, b = z0 + long * (i + 0.5 - cover / 2) / k, z0 + long * (i + 0.5 + cover / 2) / k
            p = shut([(a, 0.98), (a + 0.55, -0.42), (b - 0.2, -0.42), (b, 0.1), (b, 0.98)])
            t.put(cast(p, 0.05, ROLL), side((2.4 * s, 0, 0)), colour, name='skirts', crease=20)
            t.put(cast(shut([(a + 0.42, -0.1), (a + 0.52, -0.34), (b - 0.26, -0.34), (b - 0.17, -0.1)]), 0.012), side((2.455 * s, 0, 0)), stripe, name='skirt stripes')
            t.metal('skirt bolts', 'iron', fine=True).bolts([V(2.45 * s, 0.8, z) for z in np.linspace(a + 0.2, b - 0.2, 5)], X * s, 0.035, 0.03, sides=6)
    t.metal('under pans', 'coal').cube((0, 1.06, (z0 + z1) / 2), (1.3, 0.1, long / 2 - 0.1))


def hoops(t, zs, colour=K, grow=0.09, wide=0.13, rows=RIB, mat='metal'):
    """The ribs of a car, on the outside."""
    p = ring(grow, rows).difference(ring(-0.04, rows)).difference(box(-9, -9, 9, 1.0))
    for z in zs:
        t.put(cast(p, wide, ((0, 0.6), (0.03, 1))), front((0, 0, z)), colour, name='ribs', mat=mat, crease=20)


def end(t, z, way, colour, shut_=False):
    """The end of a car: a wall with a way through, a collar that folds, a plate to walk over, and the coupling."""
    hole = Polygon([(-0.78, 1.0), (0.78, 1.0), (0.78, 3.3), (0.5, 3.66), (-0.5, 3.66), (-0.78, 3.3)])
    t.put(cast(ring(0.02).difference(hole), 0.08, ROLL), front((0, 0, z)), colour, name='end walls', crease=20)
    if shut_:
        t.put(cast(hole.buffer(0.02), 0.05, ROLL), front((0, 0, z - way * 0.04)), O, name='end doors', crease=20)
        t.tray('panes', 'pane', 'deep cobalt').cube((0, 2.85, z + way * 0.02), (0.34, 0.3, 0.02))
        t.grab((0.56, 2.1, z), (0.56, 2.6, z), Z * way * 0.14, 0.025)
    o, i = hole.buffer(0.3, join_style='mitre'), hole.buffer(0.1, join_style='mitre')
    for k in range(5):
        t.put(cast((o if k % 2 else o.buffer(-0.07)).difference(i), 0.05, ((0, 0.4), (0.03, 1))), front((0, 0.0, z + way * (0.12 + k * 0.1))), 'coal', name='collars', mat='rubber', crease=20)
    t.metal('bridge plates', S).cube((0, FLOOR - 0.03, z + way * 0.32), (0.74, 0.03, 0.42))
    t.metal('couplings', K).block((0, 0.5, z + way * 0.3), (0.22, 0.16, 0.36), 0.04).bar((0.5, 0.5, z), (0.5, 0.5, z + way * 0.6), 0.07, 0.01, 8).bar((-0.5, 0.5, z), (-0.5, 0.5, z + way * 0.6), 0.07, 0.01, 8)
    for s in (1, -1):
        t.hose([(1.0 * s, 0.86, z), (1.02 * s, 0.52, z + way * 0.3), (0.9 * s, 0.7, z + way * 0.58)], 0.045, colour='coal')
        t.lamp((1.72 * s, 4.1, z + way * 0.1), Z * way, 0.09, 'signal')


def seat(t, c, yaw, colour):
    R, c = about(Y, yaw), np.asarray(c, float)
    t.metal('seat stands', K).cube(c + V(0, 0.16, 0), (0.09, 0.16, 0.18), R)
    q = t.paint('seats', colour)
    q.block(c + R @ V(0, 0.4, 0.02), (0.29, 0.07, 0.27), 0.05, R)
    q.block(c + R @ V(0, 0.86, -0.25), (0.28, 0.4, 0.06), 0.05, R @ about(X, -9))
    t.metal('seat arms', 'iron', fine=True).cube(c + R @ V(0.31, 0.62, 0.0), (0.03, 0.03, 0.22), R).cube(c + R @ V(-0.31, 0.62, 0.0), (0.03, 0.03, 0.22), R)


def coach():
    t = Forge('coach', 'Whipsaw coach', 5.6, kind='rail', about='Room for forty, if nobody brings an anvil. The doors open towards the platform', cut=2.4, rooms=[[[-2.3, 1.2, -14.4], [2.3, 5.0, 14.4]]])
    H = 13.7  # half its length
    running(t, -H + 0.2, H - 0.2, G)
    doors = [(-7.95, -6.15), (6.15, 7.95)]
    wins = [(-12.4, -10.7), (-10.2, -8.7), (-5.4, -3.4), (-2.6, -0.2), (0.6, 3.0), (3.6, 5.4), (8.7, 10.2), (10.7, 12.4)]
    t.metal('floors', 'iron').cube((0, FLOOR - 0.05, 0), (2.18, 0.05, H))
    for x in (-0.62, 0.62):
        t.paint('floor lines', 'mustard').cube((x, FLOOR + 0.002, 0), (0.035, 0.004, H - 0.3))
    mid = [RIB[2], RIB[3]]
    for s in (1, -1):
        panel(t, s, -H, H, RIB[0], RIB[1], K, name='lower plates')
        # the wall between floor and shoulder in two sheets; the doors go through both
        gap = [(a, b, -0.2, 2.0, 0.0) for a, b in doors]
        panel(t, s, -H, H, RIB[1], RIB[2], G, gap)
        W = [(a, b, 0.12, 1.34, 0.16) for a, b in wins]
        R, o = panel(t, s, -H, H, *mid, L, W + [(a, b, -0.2, 1.38, 0.0) for a, b in doors])
        glass(t, R, o, s, W)
        for a, b, h0, h1, r in W:
            fr = box(-b * s if s > 0 else a, h0, -a * s if s > 0 else b, h1).buffer(-r).buffer(r + 0.05, quad_segs=2)
            t.put(cast(fr.difference(fr.buffer(-0.09)), 0.075, ((0, 0.7), (0.02, 1))), (R, o), K, name='window frames', mat='metal', crease=24)
        panel(t, s, -H, H, RIB[3], RIB[4], L, thick=0.05)
        panel(t, s, -H, H, RIB[4], RIB[5], G, thick=0.05)
        # the colour that says which line it is: a band that runs under the windows, broken by the doors
        for a, b in ((-H + 0.2, doors[0][0] - 0.12), (doors[0][1] + 0.12, doors[1][0] - 0.12), (doors[1][1] + 0.12, H - 0.2)):
            panel(t, s, a, b, (2.285, 1.86), (2.33, 2.1), O, thick=0.02, out=0.06, name='line bands')
        # door posts, and the leaves; the ones on the right side open, for that is where the platform is
        for i, (a, b) in enumerate(doors):
            for z in (a, b):
                t.metal('door posts', K).cube((2.31 * s, 2.62, z), (0.1, 1.36, 0.05))
            t.metal('door posts', K).cube((2.2 * s, 3.96, (a + b) / 2), (0.14, 0.09, (b - a) / 2 + 0.05))
            t.light('dim door lights', '#d9913f', 'base', False).cube((2.36 * s, 3.96, (a + b) / 2), (0.012, 0.03, 0.55))
            bone = 'base' if s > 0 else t.slide(f'door {i + 1}', (-2.4, 2.4, (a + b) / 2), Z * (1 if i else -1) * -1, 0, 1.72)
            leaf = [(2.27, FLOOR + 0.02), (2.41, 2.3), (2.27, 3.9)]
            for (p, q), hl in (((leaf[0], leaf[1]), []), ((leaf[1], leaf[2]), [((a + b) / 2 - 0.52, (a + b) / 2 + 0.52, 0.12, 1.24, 0.14)])):
                R2, o2 = panel(t, s, a + 0.03, b - 0.03, p, q, O, hl, thick=0.035, bone=bone, name='door leaves', out=0.05)
                glass(t, R2, o2, s, hl, bone)
            t.metal('door seams', K, bone, True).cube((2.4 * s, 2.0, (a + b) / 2), (0.05, 0.05, (b - a) / 2 - 0.08))
    panel(t, 1, -H, H, (0.8, 5.0), (-0.8, 5.0), G, thick=0.05, name='roofs')
    hoops(t, [-H + 0.12, -10.45, -8.3, -5.75, -3.0, 0.2, 3.3, 5.75, 8.3, 10.45, H - 0.12])
    # on the roof: a walk between two cold ducts, coolers, a rail to hold on to
    for x in (-0.22, 0.0, 0.22):
        t.metal('roof walks', 'iron').cube((x, 5.12, 0), (0.09, 0.03, H - 0.6))
    for s in (1, -1):
        t.metal('roof ducts', S).pipe([(0.98 * s, 5.14, -H + 0.4), (0.98 * s, 5.14, H - 0.4)], 0.13, 8, curve=False)
        for z in np.arange(-12, 12.1, 3.0):
            t.metal('duct straps', K, fine=True).hoop((0.98 * s, 5.14, z), Z, 0.14, 0.03, 10, 4)
        for z0 in (-10.4, 3.4):
            radiator(t, 'base', (1.42 * s, 4.98, z0 + 3.5), V(0, 0, 3.2), V(0.42 * s, -0.5, 0) * 0.62, 18, deep=0.07)
        t.rail([(0.52 * s, 5.05, -H + 0.8), (0.52 * s, 5.05, H - 0.8)], 0.62, gap=3.6, colour=O)
    for z, n in ((-6.6, 5), (6.6, 6)):
        t.metal('roof boxes', K).block((0, 5.36, z), (0.44, 0.26, 1.0), 0.06)
        t.grille((0, 5.38, z + 1.0), 0.7, 0.34, np.eye(3), 'base', 4, deep=0.03)
    end(t, H, 1, G)
    end(t, -H, -1, G)
    # ------------------------------------------------------------ inside
    rng = np.random.default_rng(4)
    tones = ('rust', 'teal', 'mustard')
    spots = [(z, x) for z in (-11.9, -10.0, -4.4, -2.7, 1.0, 2.7, 4.4, 10.0, 11.9) for x in (-1.72, 1.72)]
    for i, (z, x) in enumerate(spots):
        yaw = 0 if z in (-11.9, -4.4, 1.0, 4.4, 10.0) else 180
        if abs(x) > 1.6 and any(a - 0.5 < z < b + 0.5 for a, b in doors):
            continue
        seat(t, (x, FLOOR, z), yaw, tones[(i // 2) % 3])
        if rng.uniform() < 0.42:
            folk.figure(t, 'base', (x, FLOOR + 0.02, z), yaw, list(folk.SUITS)[int(rng.integers(len(folk.SUITS)))], ('hard', 'coat', 'lamp', 'tube')[int(rng.integers(4))], None, dict(sit=1, armL=-30 - 20 * float(rng.uniform()), armR=-35, head=float(rng.uniform(-40, 40))))
    folk.figure(t, 'base', (0.86, FLOOR, -6.4), 200, 'plated', 'hard', None, dict(armR=-150, foreR=-20))
    folk.figure(t, 'base', (-0.95, FLOOR, 5.0), 60, 'moss' if 'moss' in folk.SUITS else 'visor', 'coat', 'box', None)
    for z in (-9.3, -8.3, -5.8, -3.55, 0.2, 5.75, 8.3, 9.3):
        for s in (1, -1):
            t.metal('hold poles', 'brass').bar((0.98 * s, FLOOR, z), (0.98 * s, 4.86, z), 0.028, 0, 6)
    for s in (1, -1):
        t.metal('racks', 'iron').cube((1.72 * s, 3.72, 0), (0.34, 0.02, H - 0.5))
        t.light('dim ceiling strips', '#d8c296', 'base', False).cube((0.62 * s, 4.93, 0), (0.09, 0.012, H - 0.6))
        for i in range(9):
            z = float(rng.uniform(-12.6, 12.6))
            t.paint('bags', ('rust', 'moss', 'sand', 'plum')[i % 4]).block((1.72 * s, 3.9, z), (0.24, 0.16, float(rng.uniform(0.2, 0.42))), 0.06, about(Y, float(rng.uniform(-14, 14))))
    t.number((2.33, 1.72, 11.5), 0.44, '45', about(Y, 90))
    t.number((-2.33, 1.72, -11.5), 0.44, '45', about(Y, -90))
    t.seat('aisle', (0, FLOOR, 0))
    t.seat('roof', (0, 5.16, -2))
    return t


def nose(id='whipsaw', name='Whipsaw', about_='450 km/h on a gap as wide as a thumb. The driver sits in front, the furnace behind', A=L, B=G, stripe=O, blunt=0.0, crew=('rust', 'visor')):
    t = Forge(id, name, 6.4, kind='rail', about=about_, cut=2.4)
    H = 15.0
    q = blunt
    # ------------------------------------------------------------ the hull that everything sits on: a wedge, cut open along its flanks
    rows = [(-H + 0.1, [(1.0, 0.9), (1.9, 1.0), (2.34, 1.6), (2.34, 2.4), (1.96, 2.86), (0, 2.9)]), (3.0, [(1.0, 0.9), (1.9, 1.0), (2.34, 1.6), (2.34, 2.34), (1.96, 2.76), (0, 2.8)]),
            (8.2 + q, [(1.0, 0.86), (1.72, 0.92), (2.0 + q * 0.1, 1.36), (1.92 + q * 0.1, 1.98), (1.46, 2.3), (0, 2.34)]), (12.4 + q, [(0.9, 0.7), (1.3, 0.74), (1.42 + q * 0.2, 0.98), (1.32 + q * 0.2, 1.4), (0.9, 1.62), (0, 1.66)]), (15.4, [(0.55, 0.46), (0.74, 0.48), (0.82 + q * 0.3, 0.6), (0.76 + q * 0.3, 0.74 + q * 0.2), (0.5, 0.84 + q * 0.2), (0, 0.85 + q * 0.2)])]
    m = lofted(ribs(rows))
    slot = lambda pts: place(cast(shut(pts), 9.0), side((0, 0, 0)))
    for s in (1, -1):  # a long scoop in either flank, with fins in it: air for the coolers
        cutter = place(cast(shut([(-6.6, 1.52), (3.2, 1.52), (5.4, 1.9), (4.4, 2.2), (-6.6, 2.2)]), 0.42), side((2.52 * s, 0, 0)))
        m = m - cutter
        for i in range(17):
            z = -6.3 + i * 0.6
            t.metal('scoop fins', K).cube((2.08 * s, 1.86, z), (0.14, 0.32, 0.05), about(Y, 24 * s))
        t.light('dim scoop glow', HEAT, 'base', False).cube((2.105 * s, 1.86, -4.6), (0.012, 0.24, 1.9))
    t.put(m, front(), A, name='hulls', crease=20)
    running(t, -H + 0.2, 6.4, B, stripe, cover=0.66)
    # ------------------------------------------------------------ the two shoes that run ahead on either side of the beam and feel for ice
    shoe = shut([(4.6, 0.98), (5.6, -0.5), (12.6, -0.86), (16.2, -0.72), (16.9, -0.3), (15.2, 0.16), (9.4, 0.62), (7.4, 0.98)])
    for s in (1, -1):
        t.put(cast(shoe, 0.13, ((0, 0.35), (0.12, 1))), side((2.06 * s, 0, 0)), B, name='shoes', crease=18)
        t.put(cast(shut([(6.4, -0.1), (12.4, -0.42), (15.6, -0.3), (15.0, -0.06), (9.4, 0.36), (6.9, 0.62)]), 0.03, ROLL), side((2.2 * s, 0, 0)), stripe, name='shoe plates', crease=18)
        for z, y in ((7.6, 0.66), (9.6, 0.36)):
            t.metal('shoe struts', K).bar((1.4 * s, 1.0, z - 0.2), (2.02 * s, y - 0.2, z + 0.7), 0.09, 0.01, 8)
        t.metal('shoe magnets', 'iron').cube((1.66 * s, -0.56, 10.6), (0.24, 0.1, 3.6))
        t.light('dim gap', '#5fb4c9', 'base', False).cube((1.66 * s, -0.45, 10.6), (0.18, 0.012, 3.5))
        t.lamp((2.06 * s, 0.02, 15.9), V(0, -0.02, 1), 0.17, 'glow')
        t.lamp((2.06 * s, 0.14, 15.3), V(0, 0.02, 1), 0.12, 'glow')
        t.metal('ice blades', S).slab([[14.2, -0.72], [17.5, -0.6], [17.7, -0.42], [15.2, -0.36]], 1.52 * s - 0.03, 1.52 * s + 0.03, 'x', 0)
    # a row of lamps let into the wedge, not two like eyes
    t.metal('lamp beds', 'coal').cube((0, 1.42 + q * 0.2, 13.0 + q), (0.9, 0.12, 0.3), about(X, 18))
    for i in range(6):
        t.lamp(((i - 2.5) * 0.28, 1.5 + q * 0.2, 13.25 + q), V(0, -0.05, 1), 0.1, 'glow')
    # ------------------------------------------------------------ the cab: a glass wedge with two people one behind the other
    g0, g1 = 2.62, 4.72 + q * 0.1
    cz = 10.9 + q * 0.4
    pts = [(x * s, y, z) for s in (1, -1) for x, y, z in ((1.42, 2.74, 1.7), (1.42, 2.44, 6.4), (0.44, 2.02, cz), (0.98, g1, 1.7), (0.98, g1, 4.5))]
    t.canopy(pts, 'base', K, 0.065, lambda n, p: n[2] < -0.9 or n[1] < -0.8, B)
    t.metal('cab floors', K).cube((0, 2.62, 4.4), (1.1, 0.04, 2.4))
    for z, up, who in ((5.4, 0.0, crew[0]), (3.5, 0.34, crew[1])):
        t.metal('seat stands', 'iron').cube((0, 2.64 + up / 2, z), (0.34, up / 2 + 0.02, 0.4))
        t.chair((0, 2.66 + up, z), 1.0, 'base', stripe, 0, screens=None)
        folk.figure(t, 'base', (0, 2.72 + up, z - 0.02), 0, who, 'hard', None, dict(sit=1, armL=-62, armR=-58))
    for s in (1, -1):
        for i in range(5):
            t.light('dim rack lights', (DIM, '#8a6a2e', HEAT)[(i + (s > 0)) % 3], 'base', False).cube((1.2 * s, 2.96, 3.0 + i * 0.6), (0.012, 0.05, 0.2))
    # ------------------------------------------------------------ behind it the engine room, with the flaps that brake on the wind
    er = [(1.5, 2.7), (1.98, 2.9), (1.98, 3.9), (1.34, 4.9), (0.7, 5.12), (0, 5.12)]
    body = place(cast(ring(0, er), 2.0, ((0, 0.93), (0.14, 1))), front((0, 0, -0.35)))
    t.put(body, front(), A, name='engine rooms', crease=18)
    hoops(t, [-2.2, 1.5], K, 0.07, 0.12, er)
    for s in (1, -1):
        t.grille((2.0 * s, 3.4, -0.4), 2.6, 0.72, about(Y, 90 * s), 'base', 9, deep=0.07)
        t.paint('intakes', B).slab([[-1.9, 3.95], [1.2, 3.95], [0.9, 4.1], [-1.9, 4.1]], 1.7 * s - 0.35, 1.7 * s + 0.35, 'x', 0.02)
        for i, z in enumerate((-1.4, 0.4)):  # they lie flat until the train slows down
            a, b = V(1.92 * s, 4.03, z), V(1.38 * s, 4.86, z)
            j = t.hinge(f'flap {"left" if s > 0 else "right"} {i + 1}', V(1.66 * s, 4.46, z + 0.72), np.cross(unit(b - a), unit(np.cross(Z * s, b - a))) * 1.0, -64, 0)
            up = unit(b - a)
            R = np.column_stack([-Z * s, up, np.cross(-Z * s, up)])
            t.put(cast(box(-0.72, 0.02, 0.72, 0.96), 0.05, ROLL), (R, a + R[:, 2] * 0.1), stripe, j, 'flaps', crease=20)
            for k in (-0.4, 0.0, 0.4):
                t.metal('flap ribs', K, j).cube(a + up * 0.5 + R[:, 2] * 0.02 + Z * k, (0.05, 0.4, 0.05), np.column_stack([R[:, 2], up, Z]))
    t.metal('whips', K).bar((0.4, 5.1, 0.9), (0.5, 6.9, -0.4), 0.026, 0, 5).bar((-0.4, 5.1, 0.9), (-0.42, 6.2, 0.1), 0.026, 0, 5)
    t.lamp((0, 5.3, 0.6), Y, 0.12, 'signal')
    # ------------------------------------------------------------ the furnace, open to the wind in its cage
    reactor(t, 'base', (0, 4.0, -5.6), Z, 1.5, 7.2, B, bars=8)
    for s in (1, -1):
        t.put(cast(shut([(-8.4, 2.8), (-7.7, 4.0), (-7.0, 2.8)]).union(shut([(-4.2, 2.8), (-3.5, 4.0), (-2.8, 2.8)])), 0.12, ROLL), side((1.0 * s, 0, 0)), K, name='cradles', mat='metal')
        radiator(t, 'base', (2.24 * s, 4.0, -5.6), V(0, 0, 2.7), V(0.2 * s, 0.98, 0), 20, K, 'iron', deep=0.12)
        for z in (-8.2, -5.6, -3.0):
            t.metal('radiator arms', K).bar((1.3 * s, 2.85, z), (2.16 * s, 3.3, z), 0.08, 0.01, 6).bar((1.05 * s, 4.95 if z == -5.6 else 4.6, z), (2.36 * s, 4.7, z), 0.06, 0.01, 6)
        for i, (y, r, c) in enumerate(((3.02, 0.13, C), (3.3, 0.09, S), (3.52, 0.07, 'coal'))):
            t.metal('steam pipes', c).pipe([(1.5 * s, y, -2.2), (1.72 * s, y - 0.02, -3.0), (1.74 * s, y - 0.05, -8.2), (1.5 * s, y, -9.0)], r, 8, seg=3)
    # ------------------------------------------------------------ the tail: a room for whoever looks after the furnace, and the way back to the coaches
    tail = [(1.72, 2.7), (2.24, 2.9), (2.2, 3.95), (1.52, 4.8), (0.8, 5.0), (0, 5.0)]
    t.put(place(cast(ring(0, tail), 2.72, ((0, 0.95), (0.14, 1))), front((0, 0, -12.1))), front(), B, name='tail rooms', crease=18)
    hoops(t, [-9.6, -12.0, -14.5], K, 0.07, 0.12, tail)
    for s in (1, -1):
        for z in (-13.25, -10.8):
            t.tray('panes', 'pane', 'deep cobalt').cube((2.235 * s, 3.45, z), (0.02, 0.32, 0.62))
            t.metal('window frames', K).cube((2.225 * s, 3.45, z), (0.03, 0.4, 0.7))
        t.metal('roof ducts', S).pipe([(0.98 * s, 5.14, -14.7), (0.98 * s, 5.14, -10.2), (0.8 * s, 4.95, -9.4), (0.7 * s, 5.0, -8.6)], 0.13, 8, seg=3)
        t.ladder((2.46 * s, 1.1, -9.25), (2.3 * s, 3.0, -9.25), X * s, 0.42)
        t.number((2.36 * s, 2.03, -10.9), 0.6, '3', about(Y, 90 * s))
    t.metal('roof walks', 'iron').cube((0, 5.06, -12.1), (0.34, 0.03, 2.4))
    end(t, -14.72, -1, B, True)
    t.seat('roof', (0, 5.1, -12))
    t.seat('beside the cab', (0, 5.14, -0.4))
    return t


def whipsaw():
    return nose()


def drover():
    return nose('drover', 'Drover', 'The same furnace in front of 200 tonnes. It carries what nobody may shake', 'hull red', K, 'mustard', 1.0, ('moss' if 'moss' in folk.SUITS else 'rust', 'plated'))


def ferry():
    t = Forge('ferry', 'Whipsaw ferry', 7.8, kind='rail', about='The wagon for whatever came on wheels. Drive onto the tray of a halt, and the tray does the rest', cut=2.4, rooms=[])
    H = 13.7
    running(t, -H + 0.2, H - 0.2, G)
    t.put(cast(box(-H, 0.92, H, 1.2), 0.12, ROLL), side((2.24, 0, 0)), L, name='side beams', crease=20)
    t.put(cast(box(-H, 0.92, H, 1.2), 0.12, ROLL), side((-2.24, 0, 0)), L, name='side beams', crease=20)
    t.metal('floors', 'iron').cube((0, FLOOR - 0.12, 0), (2.2, 0.08, H))
    # rollers across the whole floor: the load comes in over the side, not over the end
    for i in range(12):
        x = -2.02 + i * 0.367
        for k in range(6):
            z = -10.9 + k * 4.36
            t.metal('rollers', S if i % 3 else 'mustard').bar((x, FLOOR - 0.07, z - 2.05), (x, FLOOR - 0.07, z + 2.05), 0.07, 0.01, 8)
    for k in range(7):
        t.metal('roller beds', K).cube((0, FLOOR - 0.03, -13.08 + k * 4.36), (2.2, 0.03, 0.09))
    for s in (1, -1):
        for z in np.linspace(-12.4, 12.4, 9):
            t.light('dim deck lights', '#d9913f', 'base', False).cube((2.2 * s, 1.25, z), (0.03, 0.03, 0.12))
    # hooks that come up out of the floor and hold it
    for i, z in enumerate((-9.6, -3.2, 3.2, 9.6)):
        for s in (1, -1):
            j = t.hinge(f'hook {"left" if s > 0 else "right"} {i + 1}', (2.06 * s, FLOOR - 0.03, z), Z * s, 0, 84)
            t.put(cast(shut([(0, -0.05), (-0.95, -0.05), (-1.12, 0.02), (-1.12, 0.2), (-0.98, 0.2), (-0.92, 0.07), (0, 0.07)]), 0.16, ROLL), (np.diag([1.0 * s, 1, 1]) @ np.eye(3) if s > 0 else about(Y, 180), V(2.06 * s, FLOOR - 0.03, z)), O, j, 'hooks', crease=20)
            t.metal('hook pins', 'iron').bar((2.06 * s, FLOOR - 0.03, z - 0.24), (2.06 * s, FLOOR - 0.03, z + 0.24), 0.07, 0.01, 8)
    # the ends: walls with a way through, shields that lift the wind over the load, and a spine that keeps them apart
    top = [(2.2, 0.98), (2.36, 2.3), (2.3, 5.4), (1.7, 7.0), (0.9, 7.35), (0, 7.35)]
    hole = Polygon([(-0.78, 1.0), (0.78, 1.0), (0.78, 3.3), (0.5, 3.66), (-0.5, 3.66), (-0.78, 3.3)])
    win = Polygon([(-1.5, 4.3), (1.5, 4.3), (1.3, 5.7), (0.9, 6.3), (-0.9, 6.3), (-1.3, 5.7)])
    for w in (1, -1):
        end(t, H * w, w, G)
        p = ring(0, top)
        t.put(cast(p.difference(hole).difference(win), 0.1, ROLL), front((0, 0, (H - 0.42) * w)), L, name='end frames', crease=20)
        t.put(cast(p.difference(p.buffer(-0.24, join_style='mitre')).difference(box(-9, 0, 9, 1.05)), 0.3, ((0, 0.6), (0.06, 1))), front((0, 0, (H - 0.62) * w)), K, name='end hoops', mat='metal', crease=20)
        for s in (1, -1):  # the shields
            q = [V(1.52 * s, 4.82, H * w), V(2.3 * s, 3.9, H * w), V(2.32 * s, 5.4, (H - 0.6) * w), V(1.72 * s, 7.0, (H - 0.6) * w)]
            t.paint('shields', G)._flat([(q if s * w > 0 else q[::-1], unit(np.cross(q[1] - q[0], q[3] - q[0])) * (1 if s * w > 0 else -1))])
        q = [V(1.52, 4.86, H * w), V(1.72, 7.02, (H - 0.6) * w), V(0.9, 7.36, (H - 0.6) * w), V(-0.9, 7.36, (H - 0.6) * w), V(-1.72, 7.02, (H - 0.6) * w), V(-1.52, 4.86, H * w)]
        n = unit(V(0, 0.27, w))
        t.paint('shields', G)._flat([(q if w > 0 else q[::-1], n)])
        for i in range(3):
            t.paint('shield bands', O).cube((0, 5.35 + i * 0.5, (H - 0.1 - i * 0.12) * w), (1.35 - i * 0.03, 0.09, 0.03), about(X, 15 * w))
        t.lamp((1.2, 6.5, (H - 1.1) * w), V(0, -0.9, -w), 0.14, 'glow')
        t.lamp((-1.2, 6.5, (H - 1.1) * w), V(0, -0.9, -w), 0.14, 'glow')
        t.metal('panels', K).block((-1.75, 2.5, (H - 0.66) * w), (0.24, 0.42, 0.12), 0.03)
        t.light('dim rack lights', DIM, 'base', False).cube((-1.75, 2.62, (H - 0.8) * w), (0.16, 0.1, 0.01))
    t.truss((0, 7.02, -H + 0.7), (0, 7.02, H - 0.7), 1.5, 0.62, 0.07, 14, colour='iron')
    for x in (0.62, -0.62):
        t.metal('spine pipes', S).pipe([(x, 7.5, -H + 0.7), (x, 7.5, H - 0.7)], 0.1, 7, curve=False)
    for z in (-7, 0, 7):
        t.lamp((0, 6.62, z), -Y, 0.15, 'glow')
        t.metal('lamp boxes', K).cube((0, 6.78, z), (0.3, 0.05, 0.12))
    t.rail([(-2.18, FLOOR, -H + 1.2), (-2.18, FLOOR, H - 1.2)], 1.0, gap=2.8, colour=O)
    t.number((2.37, 1.06, 12.6), 0.24, '5', about(Y, 90))
    folk.figure(t, 'base', (-1.7, FLOOR, -12.2), 70, 'driller', 'hard', None, dict(armR=-70, foreR=-40))
    t.seat('deck', (-1.7, FLOOR, 11.6))
    return t


def boxwagon():
    """A goods wagon: boxes on a flat bed, shut and sealed, because what is in them is nobody's business."""
    import bits
    t = Forge('boxwagon', 'Drover boxes', 6.0, kind='rail', about='Sealed boxes, sealed again, with a note on them that says do not open', cut=2.6)
    H = 12.7
    running(t, -H + 0.2, H - 0.2, K, 'mustard')
    t.metal('floors', 'iron').cube((0, FLOOR - 0.08, 0), (2.2, 0.08, H))
    t.put(cast(box(-H, 0.92, H, 1.2), 0.12, ROLL), side((2.2, 0, 0)), 'mustard', name='side beams', both=True, crease=20)
    for (z, half, c) in ((-8.1, 4.0, 'hull red'), (0.3, 3.9, 'moss'), (8.45, 3.7, 'cobalt')):
        bits.crate(t, 'base', (0, FLOOR + 1.62, z), (2.02, 1.58, half), c)
        t.metal('lashings', K, fine=True).pipe([(2.14, FLOOR, z - 1.6), (2.14, FLOOR + 3.24, z - 1.3), (-2.14, FLOOR + 3.24, z - 1.3), (-2.14, FLOOR, z - 1.6)], 0.035, 5, curve=False)
        t.metal('lashings', K, fine=True).pipe([(2.14, FLOOR, z + 1.6), (2.14, FLOOR + 3.24, z + 1.3), (-2.14, FLOOR + 3.24, z + 1.3), (-2.14, FLOOR, z + 1.6)], 0.035, 5, curve=False)
        for s in (1, -1):
            t.number((2.09 * s, FLOOR + 2.4, z), 0.7, '7' if z < 0 else '2', about(Y, 90 * s))
    t.paint('spare boxes', 'sand').block((0.5, 4.96, 1.2), (0.9, 0.42, 1.2), 0.06).block((-0.7, 4.82, -1.4), (0.7, 0.28, 0.6), 0.05)
    for w in (1, -1):
        t.metal('couplings', K).block((0, 0.5, (H + 0.3) * w), (0.22, 0.16, 0.36), 0.04)
        t.metal('bridge plates', S).cube((0, FLOOR - 0.03, (H + 0.3) * w), (0.74, 0.03, 0.4))
        t.lamp((1.9, 1.06, (H + 0.05) * w), Z * w, 0.09, 'signal')
        t.lamp((-1.9, 1.06, (H + 0.05) * w), Z * w, 0.09, 'signal')
    t.seat('on the boxes', (0, FLOOR + 3.22, -8))
    return t


def flaskwagon():
    t = Forge('flaskwagon', 'Drover flasks', 6.0, kind='rail', about='Cold gas for the magnets, on its way to the halts. The white stuff is frost. Do not lick it', cut=2.6)
    H = 12.7
    running(t, -H + 0.2, H - 0.2, K, 'mustard')
    t.metal('floors', 'iron').cube((0, FLOOR - 0.08, 0), (2.2, 0.08, H))
    t.put(cast(box(-H, 0.92, H, 1.2), 0.12, ROLL), side((2.2, 0, 0)), 'mustard', name='side beams', both=True, crease=20)
    for i, z in enumerate((-8.2, 0, 8.2)):
        r, y = 1.95, FLOOR + 2.15
        t.tray('flasks', 'hull', 'white').lathe([[0, -3.1], [0.9, -3.0], [1.6, -2.5], [r, -1.7], [r, 1.7], [1.6, 2.5], [0.9, 3.0], [0, 3.1]], (0, y, z), Z, 22, hint=Y)
        for dz in (-1.75, 0, 1.75):
            t.metal('flask bands', K).hoop((0, y, z + dz), Z, r + 0.03, 0.09, 24, 6)
        for dz in (-1.75, 1.75):
            t.put(cast(shut([(-2.0, FLOOR), (2.0, FLOOR), (1.72, y - 0.6), (1.2, y - 1.5), (-1.2, y - 1.5), (-1.72, y - 0.6)]), 0.14, ROLL), front((0, 0, z + dz)), K, name='saddles', mat='metal')
        t.metal('valves', C).pipe([(0, y + r, z - 0.9), (0, y + r + 0.42, z - 0.9), (0, y + r + 0.42, z + 0.9), (0, y + r, z + 0.9)], 0.1, 8, curve=False).hoop((0, y + r + 0.6, z), Y, 0.26, 0.04, 14, 5)
        t.metal('valves', 'signal').bar((0, y + r, z), (0, y + r + 0.6, z), 0.05, 0, 6)
        for s in (1, -1):
            t.put(cast(box(-2.4, -0.16, 2.4, 0.16), 0.02), side((1.965 * s, y, z)), 'cobalt', name='flask lines')
            t.hose([(1.4 * s, y - 1.3, z + 2.6), (1.9 * s, y - 1.9, z + 3.0), (2.0 * s, FLOOR + 0.1, z + 3.4)], 0.07)
        t.light('dim gauges', DIM, 'base', False).lathe([[0, 0], [0.16, 0]], (0, y, z + 3.14), Z, 14, hint=Y)
    t.metal('steps', 'iron').cube((0, FLOOR + 1.0, 4.1), (0.6, 0.04, 0.3))
    for s in (1, -1):
        t.metal('steps', 'iron').cube((0.58 * s, FLOOR + 0.5, 4.1), (0.03, 0.52, 0.26))
    t.metal('roof walks', 'iron').cube((0, FLOOR + 4.28, 0), (0.3, 0.03, 9.6))
    for w in (1, -1):
        t.metal('couplings', K).block((0, 0.5, (H + 0.3) * w), (0.22, 0.16, 0.36), 0.04)
        t.metal('bridge plates', S).cube((0, FLOOR - 0.03, (H + 0.3) * w), (0.74, 0.03, 0.4))
        t.lamp((1.9, 1.06, (H + 0.05) * w), Z * w, 0.09, 'signal')
        t.lamp((-1.9, 1.06, (H + 0.05) * w), Z * w, 0.09, 'signal')
    t.seat('on the flasks', (0, FLOOR + 4.32, 0))
    return t


# ---------------------------------------------------------------------------------------------------- where they stop
HIGH, P = 24.0, 25.3  # the beams over the ground, and the platform


def thin(tray):
    """Long lines and strips: nobody misses them from afar, and they need no corners for the light."""
    tray.fine = True
    return tray


def halt():
    """A halt: the platform between the two beams, a tower with two lifts under it, and on either side a tray that takes a truck up."""
    t = Forge('halt', 'Halt', 46, kind='halt', about='A platform for passengers in the middle, a lift for trucks on either side. The board says when the next one comes', cut=4.0,
              boards=[[0, P + 3.72, 21, 0, 5.4, 1.5], [0, P + 3.72, 21, 180, 5.4, 1.5], [0, P + 3.72, -21, 0, 5.4, 1.5], [0, P + 3.72, -21, 180, 5.4, 1.5], [0, 6.75, 9.36, 0, 5.4, 1.5], [0, 6.75, -9.36, 180, 5.4, 1.5]],
              trays=dict(x=15.0, long=26.0, wide=5.2, top=P - 0.02, low=0.08))
    rng = np.random.default_rng(12)
    # ------------------------------------------------------------ what it stands on
    leg = shut([(-12.6, 21.3), (12.6, 21.3), (12.6, 20.3), (8.6, 18.0), (6.7, 11), (8.0, 0.7), (9.0, 0), (4.0, 0), (4.6, 0.7), (3.7, 9.6), (2.0, 13.6), (-2.0, 13.6), (-3.7, 9.6), (-4.6, 0.7), (-4.0, 0), (-9.0, 0), (-8.0, 0.7), (-6.7, 11), (-8.6, 18.0), (-12.6, 20.3)])
    leg = leg.difference(shut([(-2.6, 15.0), (2.6, 15.0), (5.6, 19.4), (-5.6, 19.4)]))
    face = leg.buffer(-0.62, join_style='mitre').intersection(box(-20, 1.6, 20, 20.6))
    for z in (-70, -36, 36, 70):
        t.put(cast(leg, 1.15, ((0, 0.62), (0.34, 1))), front((0, 0, z)), G, name='piers', crease=20)
        for w in (1, -1):
            t.put(cast(face, 0.05, ((0, 0.5), (0.06, 1))), front((0, 0, z + 1.17 * w)), L, name='pier plates', crease=20)
            for x in (-6.3, 6.3):
                t.put(cast(box(-1.05, -0.3, 1.05, 0.3), 0.05), front((x, 3.2, z + 1.24 * w)), O, name='pier marks')
        for x in (-6.5, 6.5):
            t.metal('pier shoes', K).block((x, 0.5, z), (3.3, 0.7, 2.3), 0.3)
        for x in (-4.5, 4.5):
            t.metal('platform posts', K).bar((x, 21.2, z), (x, 23.4, z), 0.42, 0.04, 10)
        for x in (-10, 10):
            t.metal('beam seats', 'iron').block((x, 21.35, z), (1.3, 0.16, 1.5), 0.06)
        t.ladder((9.2, 0.2, z + 0.2), (7.55, 10.6, z + 0.2), X, 0.5)
    # ------------------------------------------------------------ the platform
    hole = lambda z: box(-1.95, z - 1.75, 1.95, z + 1.75)
    deck = shut([(-3.4, -72), (3.4, -72), (7.5, -66), (7.5, 66), (3.4, 72), (-3.4, 72), (-7.5, 66), (-7.5, -66)])
    floor = deck.difference(hole(3.5)).difference(hole(-3.5))
    from castings import plan
    t.put(cast(floor, 0.22, ((0, 0.6), (0.06, 1))), plan((0, P - 0.22, 0)), 'dark cream', name='platforms', crease=20)
    for s in (1, -1):
        thin(t.paint('edge lines', 'white')).cube((6.75 * s, P + 0.004, 0), (0.12, 0.008, 65.6))
        thin(t.paint('edge lines', O)).cube((7.3 * s, P + 0.004, 0), (0.18, 0.008, 65.8))
        for z in np.arange(-64, 64.1, 1.0):
            t.metal('edge studs', K, fine=True).cube((7.02 * s, P + 0.012, z), (0.1, 0.014, 0.22))
        t.put(cast(shut([(-69, 24.86), (69, 24.86), (66, 23.6), (-66, 23.6)]), 0.4, ROLL), side((4.5 * s, 0, 0)), K, name='girders', mat='metal')
        thin(t.light('dim edge lights', '#d9913f', 'base', False)).cube((7.52 * s, P - 0.24, 0), (0.012, 0.035, 65))
        for z0, z1 in ((-66, -72), (66, 72)):
            t.rail([(7.4 * s, P, z0), (3.4 * s, P, z1), (0, P, z1)], 1.1, gap=1.8, colour=O)
    for z in np.arange(-63, 63.1, 7.0):
        t.metal('platform ribs', K).cube((0, P - 0.62, z), (7.2, 0.18, 0.16))
        if abs(z) > 12:
            t.lamp((0, P - 0.95, z), -Y, 0.16, 'glow')
    # ------------------------------------------------------------ the roof over it: wings on posts, folded like paper
    for s in (1, -1):
        for zz in (1, -1):
            z0, z1 = 13.2 * zz, 65.0 * zz
            a, b = min(z0, z1), max(z0, z1)
            m = 8
            for i in range(m):
                u, v = a + (b - a) * i / m, a + (b - a) * (i + 1) / m
                for (p, q, col, th) in (((0.42, P + 4.72), (4.4, P + 5.35), L, 0.06), ((4.4, P + 5.35), (8.7, P + 7.05), G if (i + (zz > 0)) % 4 else O, 0.05)):
                    panel(t, s, u + 0.05, v - 0.05, p, q, col, thick=th, name='roof wings', cut=0.0)
            for i in range(m + 1):
                z = a + (b - a) * i / m
                rib = shut([(0.2 * s, P + 4.3), (4.4 * s, P + 5.1), (8.9 * s, P + 6.92), (8.9 * s, P + 7.08), (4.35 * s, P + 5.34), (0.2 * s, P + 4.86)])
                t.put(cast(rib, 0.09, ROLL), front((0, 0, z)), K, name='roof ribs', mat='metal')
            thin(t.light('dim roof strips', '#d8c296', 'base', False)).cube((3.0 * s, P + 5.0, (a + b) / 2), (0.08, 0.02, (b - a) / 2 - 1), about(Z, 9 * s))
            thin(t.metal('gutters', S)).pipe([(8.86 * s, P + 7.1, a), (8.86 * s, P + 7.1, b)], 0.12, 7, curve=False)
    for z in (-58.5, -45.5, -32.5, -19.6, 19.6, 32.5, 45.5, 58.5):
        t.put(cast(shut([(-0.5, P), (0.5, P), (0.26, P + 2.4), (0.34, P + 4.0), (1.7, P + 5.0), (-1.7, P + 5.0), (-0.34, P + 4.0), (-0.26, P + 2.4)]), 0.2, ((0, 0.5), (0.08, 1))), front((0, 0, z)), G, name='roof posts', crease=20)
        for x in (-0.6, 0.6):
            t.lamp((x * 1.4, P + 4.1, z), V(x, -1, 0), 0.13, 'glow')
        hazard(t, 'base', (0, P + 0.42, z + 0.215), 0.8, 0.3, None, 4)
        hazard(t, 'base', (0, P + 0.42, z - 0.215), 0.8, 0.3, about(Y, 180), 4)
    for q in t_boards():
        t.metal('board cases', K).block((0, q[1], q[2] - (0.14 if q[3] == 0 else -0.14)), (2.85, 0.9, 0.13), 0.05)
    for z in (21, -21):
        for x in (-2.2, 2.2):
            t.metal('board stays', K).bar((x, P + 4.5, z), (x, P + 5.1, z), 0.05, 0, 6)
    # ------------------------------------------------------------ the tower: a hall on the ground, a shaft with two lifts, a house on the platform
    for sx in (1, -1):
        for z in (-5.7, 0, 5.7):
            t.metal('shaft posts', K).block((2.35 * sx, P / 2, z), (0.2, P / 2, 0.2), 0.05)
        for z in (-2.85, 2.85):
            for i in range(5):
                y = 5.6 + i * 3.9
                t.metal('shaft braces', 'iron').bar((2.35 * sx, y, z - 2.7), (2.35 * sx, y + 3.7, z + 2.7), 0.07, 0, 6).bar((2.35 * sx, y, z + 2.7), (2.35 * sx, y + 3.7, z - 2.7), 0.07, 0, 6)
        for i in range(6):
            t.metal('shaft posts', K).cube((2.35 * sx, 5.4 + i * 3.9, 0), (0.12, 0.12, 5.8))
    for z in (-5.7, 5.7):
        for i in range(6):
            t.metal('shaft posts', K).cube((0, 5.4 + i * 3.9, z), (2.3, 0.12, 0.12))
    for i, z in enumerate((3.5, -3.5)):
        j = t.slide(f'lift {i + 1}', (0, 0, z), Y, 0, P - 0.08)
        w = 1 if z > 0 else -1
        t.metal('lift floors', S, j).block((0, -0.02, z), (1.86, 0.1, 1.68), 0.03)
        t.paint('lift walls', O, j).cube((1.84, 0.62, z), (0.04, 0.54, 1.62)).cube((-1.84, 0.62, z), (0.04, 0.54, 1.62)).cube((0, 0.62, z - 1.62 * w), (1.8, 0.54, 0.04))
        for x in (1.84, -1.84):
            t.tray('car glass', 'glass', '#ffffff', j)._flat([([V(x, 1.2, z - 1.6), V(x, 1.2, z + 1.6), V(x, 2.9, z + 1.6), V(x, 2.9, z - 1.6)], X * np.sign(x))])
            for zz in (-1.6, 1.6):
                t.metal('lift frames', K, j).cube((x, 1.55, z + zz), (0.06, 1.45, 0.06))
        t.paint('lift roofs', G, j).block((0, 3.06, z), (1.9, 0.12, 1.7), 0.05)
        t.light('dim ceiling strips', '#d8c296', j, False).cube((0, 2.92, z), (1.2, 0.012, 0.1))
        t.rope('base', (0, P + 3.2, z), j, (0, 3.18, z), 0.05)
    # the hall: glass between ribs, a door at either end
    hall = [(5.9, 0), (6.6, 3.2), (5.6, 5.5), (2.9, 6.3), (0, 6.3)]
    H2 = 9.2
    for s in (1, -1):
        panel(t, s, -H2, H2, hall[0], hall[1], G, [(z - 1.25, z + 1.25, 0.9, 2.9, 0.12) for z in (-7.4, -4.4, -1.4, 1.6, 4.6, 7.4)], thick=0.08, name='hall walls')
        panel(t, s, -H2, H2, hall[1], hall[2], L, thick=0.08, name='hall walls')
        panel(t, s, -H2, H2, hall[2], hall[3], L, thick=0.08, name='hall walls')
        thin(t.paint('hall lines', O)).cube((6.62 * s, 3.2, 0), (0.05, 0.12, H2))
        for i in range(4):
            x, z = (3.9 + 0.5 * (i % 2)) * s, -6.6 + i * 4.3
            t.paint('benches', 'timber').block((x, 0.42, z), (0.5, 0.06, 1.3), 0.03)
            t.metal('bench legs', K).cube((x, 0.2, z - 0.9), (0.4, 0.2, 0.06)).cube((x, 0.2, z + 0.9), (0.4, 0.2, 0.06))
    t.put(cast(Polygon([(-2.95, -H2), (2.95, -H2), (2.95, H2), (-2.95, H2)]).difference(box(-2.2, -5.5, 2.2, 5.5)), 0.08, ROLL), plan((0, 6.3, 0)), L, name='hall roofs')
    for z in np.linspace(-H2, H2, 7):
        t.put(cast(ring(0.14, hall).difference(ring(-0.16, hall)).difference(box(-20, -3, 20, 0.02)), 0.14, ROLL), front((0, 0, z)), K, name='hall ribs', mat='metal', crease=20)
    for w in (1, -1):
        wall = ring(-0.05, hall).intersection(box(-20, 0, 20, 9)).difference(box(-2.3, -1, 2.3, 3.1))
        lights = [box(3.0 * s if s > 0 else -5.2, 1.0, 5.2 if s > 0 else -3.0, 3.0) for s in (1, -1)] + [box(-2.6, 3.6, 2.6, 5.5)]
        for q in lights:
            wall = wall.difference(q)
        t.put(cast(wall, 0.08, ROLL), front((0, 0, H2 * w)), G, name='hall ends', crease=20)
        t.metal('ramps', S).cube((0, 0.03, (H2 + 1.2) * w), (2.3, 0.04, 1.3))
        for x in (-2.6, 2.6):
            t.lamp((x, 3.5, (H2 + 0.2) * w), V(0, -0.6, w), 0.16, 'glow')
        t.light('dim door lights', '#d9913f', 'base', False).cube((0, 3.2, (H2 + 0.1) * w), (2.2, 0.04, 0.02))
    t.metal('hall floors', 'iron').cube((0, 0.03, 0), (5.7, 0.03, H2))
    for s in (1, -1):
        t.light('dim ceiling strips', '#d8c296', 'base', False).cube((3.4 * s, 5.96, 0), (0.1, 0.02, 8))
    # a counter for tickets and one for everything else
    t.paint('counters', 'rust').block((-4.3, 0.55, 7.2), (0.5, 0.55, 1.3), 0.05)
    t.metal('counter tops', 'brass').block((-4.2, 1.13, 7.2), (0.66, 0.04, 1.45), 0.02)
    folk.figure(t, 'base', (-5.2, 0.06, 7.2), 90, 'plated', 'hard', None, dict(armL=-50, foreL=-40))
    # the house on the platform: glass on all sides, open at both ends towards the lifts, a control cab on its roof
    hs = [(3.3, P), (3.6, P + 1.2), (3.5, P + 3.3), (2.7, P + 4.0), (0, P + 4.0)]
    H3 = 7.6
    for s in (1, -1):
        panel(t, s, -H3, H3, hs[0], hs[1], G, thick=0.07, name='house walls')
        W = [(z - 1.1, z + 1.1, 0.12, 1.96, 0.14) for z in (-6.2, -3.7, -1.2, 1.3, 3.8, 6.3)]
        R, o = panel(t, s, -H3, H3, hs[1], hs[2], L, W, thick=0.07, name='house walls')
        glass(t, R, o, s, W)
        panel(t, s, -H3, H3, hs[2], hs[3], L, thick=0.07, name='house walls')
    t.put(cast(box(-2.75, -H3, 2.75, H3), 0.1, ROLL), plan((0, P + 4.05, 0)), G, name='house roofs')
    for z in np.linspace(-H3, H3, 5):
        t.put(cast(ring(0.1, hs).difference(ring(-0.12, hs)).difference(box(-20, 0, 20, P + 0.02)), 0.12, ROLL), front((0, 0, z)), K, name='house ribs', mat='metal', crease=20)
    t.light('dim ceiling strips', '#d8c296', 'base', False).cube((1.9, P + 3.9, 0), (0.08, 0.02, 6.4)).cube((-1.9, P + 3.9, 0), (0.08, 0.02, 6.4))
    tech.cab(t, 'base', (0, P + 4.7, 1.4), (1.9, 1.35, 2.5), G, None, ('visor', 'moss'), O, s=1.0)
    t.metal('cab stands', K).block((0, P + 4.42, 1.2), (1.5, 0.3, 2.2), 0.08)
    motor(t, (0, P + 4.7, -4.2), X, 0.7, 0.8, 'base', G)
    t.truss((0, P + 4.1, -5.9), (0, P + 17.5, -5.9), 1.2, 1.2, 0.06, 9, colour='iron')
    tech.dish(t, 'dish', 'base', (0, P + 17.5, -5.9), 1.7, 0.8, L, 0.05)
    for y, r in ((P + 9.5, 0.9), (P + 13.5, 0.7)):
        t.paint('dishes', L).lathe([[0, 0], [r * 0.6, r * 0.12], [r, r * 0.36], [r * 0.94, r * 0.38], [r * 0.5, r * 0.18], [0, r * 0.1]], (0.7, y, -5.9), unit(V(1, 0.1, 0.3)), 16)
    t.lamp((0, P + 17.2, -5.2), Z, 0.3, 'signal')
    # ------------------------------------------------------------ the trays: down on the ground a truck drives onto one, up here it rolls over into the train
    for s, n in ((1, 'left'), (-1, 'right')):
        x = 15.0 * s
        j = t.slide(f'tray {n}', (x, 0, 0), Y, 0, P - 0.1)
        t.metal('tray floors', 'iron', j).block((x, -0.08, 0), (2.6, 0.12, 13), 0.05)
        t.put(cast(shut([(-13, -0.12), (13, -0.12), (11.4, -0.95), (-11.4, -0.95)]), 0.2, ROLL), side((x + 2.2 * s, 0, 0)), G, j, 'tray girders', crease=20)
        t.put(cast(shut([(-13, -0.12), (13, -0.12), (12.0, -0.6), (-12.0, -0.6)]), 0.14, ROLL), side((x - 2.2 * s, 0, 0)), G, j, 'tray girders', crease=20)
        for z in np.linspace(-11, 11, 8):
            t.metal('tray ribs', K, j).cube((x, -0.32, z), (2.2, 0.16, 0.12))
        for i in range(12):
            for k in range(6):
                z = -10.8 + k * 4.32
                t.metal('rollers', S if i % 3 else 'mustard', j).bar((x - 2.3 + i * 0.418, 0.02, z - 2.02), (x - 2.3 + i * 0.418, 0.02, z + 2.02), 0.06, 0.01, 6)
        for w in (1, -1):
            hazard(t, j, (x, -0.1, 13.02 * w), 5.0, 0.26, about(Y, 0 if w > 0 else 180), 12)
        # two masts with racks, and the carriages that climb them
        for z in (-7.5, 7.5):
            t.truss((x + 4.3 * s, 0, z), (x + 4.3 * s, 31.5, z), 1.5, 1.5, 0.1, 16, colour=G)
            t.metal('mast racks', 'iron').cube((x + 3.42 * s, 15.6, z), (0.08, 15.6, 0.22))
            t.metal('mast feet', K).block((x + 4.3 * s, 0.35, z), (1.3, 0.45, 1.3), 0.14)
            t.paint('carriages', O, j).block((x + 3.3 * s, 0.5, z), (0.34, 1.1, 0.62), 0.08)
            t.put(cast(shut([(2.3, -0.9), (3.2, -0.3), (3.2, 1.4), (2.9, 1.4), (2.4, 0.1)]), 0.16, ROLL), ((np.eye(3) if s > 0 else about(Y, 180)), V(x, 0, z)), K, j, 'tray arms', 'metal')
            t.rope('base', (x + 3.3 * s, 32.2, z), j, (x + 3.3 * s, 1.6, z), 0.045)
            motor(t, (x + 3.7 * s, 32.4, z), Z, 0.62, 0.5, 'base', O)
            t.lamp((x + 4.3 * s, 33.2, z), Y, 0.2, 'signal')
            t.lamp((x + 3.2 * s, 6.4, z), V(-s, -0.7, 0), 0.2, 'glow')
        t.truss((x + 4.3 * s, 31.8, -7.5), (x + 4.3 * s, 31.8, 7.5), 1.2, 1.2, 0.08, 9, colour='iron')
        # painted on the ground: where to drive, and which way it goes
        for w in (1, -1):
            for xx in (-2.95, 2.95):
                thin(t.paint('ground lines', 'mustard')).cube((x + xx, 0.03, 0), (0.14, 0.03, 13.4))
            thin(t.paint('ground lines', 'mustard')).cube((x, 0.03, 13.35 * w), (2.95, 0.03, 0.14))
            for i in range(3):
                t.paint('ground lines', 'white').slab([[-0.9, 0], [0, -1.1], [0.9, 0], [0.9, 0.5], [0, -0.6], [-0.9, 0.5]] if w > 0 else [[-0.9, 0], [0, 1.1], [0.9, 0], [0.9, -0.5], [0, 0.6], [-0.9, -0.5]], 0.0, 0.05, 'y', 0, at=(x, 0, (15.6 + i * 1.7) * w))
            for xx in (-3.3, 3.3):
                t.metal('gate posts', K).bar((x + xx, 0, 13.6 * w), (x + xx, 2.6, 13.6 * w), 0.1, 0.02, 8)
                t.lamp((x + xx, 2.75, 13.6 * w), Z * w, 0.16, 'signal' if xx > 0 else 'glow')
        t.metal('tray pits', 'coal').cube((x, 0.0, 0), (2.7, 0.02, 13.1))
    # ------------------------------------------------------------ cold gas for the beams
    for z in (-24, 24):
        for x in (-2.6, 2.6):
            t.tray('flasks', 'hull', 'white').lathe([[0, 0.9], [1.3, 1.0], [2.0, 1.7], [2.1, 2.6], [2.1, 6.4], [1.6, 7.6], [0.7, 8.2], [0, 8.3]], (x, 0, z), Y, 20)
            for y in (2.4, 4.5, 6.6):
                t.metal('flask bands', K).hoop((x, y, z), Y, 2.12, 0.08, 22, 6)
            for i in range(4):
                a = i * math.pi / 2 + 0.78
                t.metal('flask legs', K).bar((x + 1.6 * math.cos(a), 0, z + 1.6 * math.sin(a)), (x + 1.5 * math.cos(a), 2.0, z + 1.5 * math.sin(a)), 0.13, 0.01, 7)
            sx = np.sign(x)
            t.metal('cold pipes', S).pipe([(x, 8.2, z), (x, 10.5, z), (x + 1.6 * sx, 12, z), (6.4 * sx, 21.0, z), (10 * sx, 21.6, z)], 0.24, 9, seg=4)
        t.metal('manifolds', C).pipe([(-2.6, 1.3, z + 2.3), (2.6, 1.3, z + 2.3)], 0.2, 8, curve=False)
        t.paint('pump houses', O).block((0, 0.9, z + 3.2), (1.6, 0.9, 0.7), 0.1)
        t.grille((0, 1.0, z + 3.92), 2.2, 1.0, np.eye(3), 'base', 5, deep=0.05)
    # ------------------------------------------------------------ whoever waits, and what they brought
    who = list(folk.SUITS)
    spots = [(-5.2, 18), (5.0, 26), (5.6, 27.2), (-4.6, 42), (-5.4, -25), (-4.8, -26.4), (5.2, -36), (-3.6, -52), (5.0, 11.4)]
    for i, (x, z) in enumerate(spots):
        folk.figure(t, 'base', (x, P, z), float(rng.uniform(0, 360)) if i % 3 else 90 * np.sign(x), who[i % len(who)], ('hard', 'coat', 'lamp', 'tube')[i % 4], (None, 'box', None, 'tank', 'pole')[i % 5], dict(armL=-20 * (i % 3), head=float(rng.uniform(-40, 40))))
    for z in (-51.5, -39, -26, 26, 39, 51.5):
        for s in (1, -1):
            t.paint('benches', 'timber').block((1.0 * s, P + 0.44, z), (0.36, 0.05, 1.7), 0.02).block((0.42 * s, P + 0.84, z), (0.05, 0.3, 1.7), 0.02, about(Z, 8 * s))
            t.metal('bench legs', K).cube((0.9 * s, P + 0.2, z - 1.3), (0.4, 0.2, 0.05)).cube((0.9 * s, P + 0.2, z + 1.3), (0.4, 0.2, 0.05))
    for i in range(22):
        z = float(rng.uniform(15, 62)) * (1 if i % 2 else -1)
        x = float(rng.uniform(2.6, 4.6)) * (1 if i % 4 < 2 else -1)
        h = float(rng.uniform(0.22, 0.5))
        t.paint('boxes', ('sand', 'moss', 'rust', 'mustard', 'cobalt')[i % 5]).block((x, P + h, z), (float(rng.uniform(0.3, 0.6)), h, float(rng.uniform(0.3, 0.7))), 0.04, about(Y, float(rng.uniform(-20, 20))))
    t.seat('platform', (-4, P, 14))
    t.seat('hall', (0, 0.1, 11.5))
    return t


def t_boards():
    return [[0, P + 3.72, 21, 0], [0, P + 3.72, 21, 180], [0, P + 3.72, -21, 0], [0, P + 3.72, -21, 180], [0, 6.75, 9.36, 0], [0, 6.75, -9.36, 180]]


ALL = [whipsaw, drover, coach, ferry, boxwagon, flaskwagon, halt]
