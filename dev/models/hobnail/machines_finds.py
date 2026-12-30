# What lies about on the planet and has no job any more, or a job nobody explained: the Upline (a cable into the sky with its foot in
# the sea, a car that climbs it and a station above the clouds), Number One (a giant from before the Sleeper), Long Patience (the ship
# that brought the first dwarves), the Ear (a dish that listens) and Wrong Turn (a borer that came out in the wrong place).
# finds.js says where they are and what the logbook tells about them.
import math

import numpy as np
from shapely.affinity import scale
from shapely.geometry import Point, Polygon, box

import bits
import folk
import homes
import organs
import tech
from castings import Forge, V, X, Y, Z, about, brick, cast, curve, front, lofted, pockets, prism, place, rect, side, sink, span, tube, union, unit
from machines_sleeper import snake

L, D, K, C, R, O, M_, S, I = 'cream', 'slate blue', 'dark iron', 'copper', 'rust', 'signal', 'mustard', 'pale steel', 'iron'


def disc(r, hole=0.0, n=16):
    p = Point(0, 0).buffer(r, quad_segs=n)
    return p.difference(Point(0, 0).buffer(hole, quad_segs=n)) if hole else p


def floor(t, poly, y0, y1, colour, name='decks', mat='hull', bone='base'):
    """A flat piece seen from above: x to the right, z down the page."""
    lo, hi = min(y0, y1), max(y0, y1)
    R_ = np.column_stack([X, -Z, Y])
    return t.put(prism(scale(poly, 1, -1, origin=(0, 0)), lo, hi), (R_, V(0, 0, 0)), colour, bone, name, mat, crease=30)


def circle(r, y, n, a0=0.0, a1=math.tau, z=0.0):
    return [V(math.sin(a) * r, y, z + math.cos(a) * r) for a in np.linspace(a0, a1, n)]


def people(t, spots, y, seed=1, bone='base'):
    rng = np.random.default_rng(seed)
    for i, (x, z) in enumerate(spots):
        folk.figure(t, bone, (x, y, z), float(rng.uniform(0, 360)), list(folk.SUITS)[(i + seed) % len(folk.SUITS)], ('hard', 'lamp', 'coat')[i % 3])


# ================================================================ the Upline
def upfoot():
    """Where the cable is held: three buttresses in the sea, a collar that pulls on it, a deck on top for the car, and a pontoon with a lift. The car needs the hole in the deck and 7 m under it."""
    T_ = 156  # the deck
    t = Forge('upfoot', 'The Upline', 170, kind='still', about='A cable that goes up and does not stop. It was here before anybody. The car on it still runs, and it stops above the clouds', cut=9)
    for k in range(3):
        a = math.radians(60 + k * 120)
        d = V(math.sin(a), 0, math.cos(a))
        M = np.column_stack([d, Y, np.cross(d, Y)])
        leg = curve([(108, -60, 1), (104, -6), (88, 26), (52, 66), (24, 104), (15, 138, 1), (7, 138, 1), (8, 96), (24, 56), (50, 22), (62, -10), (64, -60, 1)])
        m = cast(leg, [(8, 5.5), (100, 11)], ((0, 0.45), (2.4, 1)), 7)
        m = sink(m, pockets(leg.buffer(-3.2), [[(30, 100), (0, 60)], [(70, 66), (20, 30)], [(100, 40), (50, 0)]], 3.4, 1.6, 6), [(8, 5.5), (100, 11)], 2.4, 0.8)
        cut = lambda lo, hi: prism(rect(-10, lo, 140, hi), -40, 40)
        t.put(m ^ cut(-70, 7), (M, V(0, 0, 0)), R, name='buttresses', mat='hull', crease=26)
        t.put(m ^ cut(7, 96), (M, V(0, 0, 0)), L, name='buttresses', mat='hull', crease=26)
        t.put(m ^ cut(96, 160), (M, V(0, 0, 0)), D, name='buttresses', mat='hull', crease=26)
        e = np.cross(d, Y)
        for s in (1, -1):  # the rams that keep it tight
            p, q = d * 58 + Y * 40 + e * 15 * s, d * 13 + Y * 112 + e * 4 * s
            t.metal('rams', K).bar(p, p + (q - p) * 0.58, 2.6, 0.4, 14)
            t.metal('ram rods', S).bar(p + (q - p) * 0.5, q, 1.5, 0.2, 12)
            t.metal('ram eyes', I).ball(p, 3.4, 12, 8).ball(q, 2.4, 12, 8)
            t.tray('cables', 'rubber', K).pipe([d * 80 + e * 9 * s, d * 66 + Y * 30 + e * 12 * s, d * 46 + Y * 41 + e * 10 * s], 0.7, 6, seg=6)
        homes.block(t, 'base', d * 84 + Y * 23, (9, 5, 5), None, None, about(Y, math.degrees(a) + 180), seed=60 + k, foot=8)
        t.ladder(d * 45 + Y * 40.4 - e * 7, d * 24 + Y * 78 - e * 7.6, unit(d + Y * 0.6), 0.6, 'base', 'brass', 0.45)
    # the collar: drums, a ring of motors, lamps that look up
    for y0, y1, r0, r1, c in ((116, 124, 9, 16, D), (124, 131, 16, 16, O), (131, 143, 15, 9, L)):
        t.tray('collars', 'hull', c).lathe([[4.2, y0], [r0, y0], [r1, y1], [4.2, y1], [4.2, y0]], (0, 0, 0), Y, 24)
    for k in range(6):
        a = k * math.tau / 6
        d = V(math.sin(a), 0, math.cos(a))
        t.metal('collar rams', S).bar(d * 12 + Y * 100, d * 12.6 + Y * 118, 0.9, 0.1, 10)
        t.lamp(d * 44 + Y * (T_ - 3.6), unit(d - Y * 0.4), 1.2, 'glow')
        tech.motor(t, d * 13.4 + Y * 127.5, unit(np.cross(d, Y)), 3.4, 2.2, 'base', 'iron')
    # the deck: a ring with a hole for the car, and spokes to the buttresses
    ring = disc(46).difference(disc(10.6))
    floor(t, ring, T_ - 1.4, T_, I)
    t.tray('deck keels', 'hull', D).lathe([[17, T_ - 1.4], [45, T_ - 1.4], [44, T_ - 4], [34, T_ - 7], [19, T_ - 8], [17, T_ - 1.4]], (0, 0, 0), Y, 40)
    for r in (45.4, 11.2):
        t.metal('deck rims', K).hoop((0, T_ - 0.8, 0), Y, r, 0.9, 48, 6)
    for k in range(9):
        a = k * math.tau / 9 + 0.1
        d = V(math.sin(a), 0, math.cos(a))
        t.metal('deck struts', K).bar(d * 15.5 + Y * 128, d * 38 + Y * (T_ - 5), 1.3, 0.1, 10)
    gap = 0.2
    t.rail(circle(45.2, T_, 40, gap, math.tau - gap), 1.1, 'base', O, 3, 0.05)
    t.rail(circle(11.1, T_, 14, 0.5, math.tau - 0.5), 1.1, 'base', O, 2, 0.05)
    for k in range(5):
        a = math.radians((28, 92, 150, 210, 268)[k])
        homes.block(t, 'base', (math.sin(a) * 34, T_, math.cos(a) * 34), (6.5 + (k % 2) * 2, 5, 4.2), None, None, about(Y, math.degrees(a) + 180), seed=70 + k, foot=0.3)
    organs.crane(t, 'crane', (-30, T_, 24), 8, 26, M_, r=0.6, lean=30)
    for a in range(0, 360, 40):
        q = V(math.sin(math.radians(a + 12)) * 20, T_, math.cos(math.radians(a + 12)) * 20)
        t.metal('lamp posts', K).bar(q, q + Y * 5, 0.12, 0, 6)
        t.lamp(q + Y * 5, V(0, -1, 0), 0.3, 'glow')
    people(t, [(18, 6), (15, -9), (-14, 12), (4, 18), (6, 17), (-24, -14), (30, 6), (-3, 40)], T_, 3)
    # the pontoon: a truck that swims comes up its ramp; the lift goes from there to the deck
    t.paint('pontoons', R).block((0, -0.6, 66), (17, 1.7, 13), 0.5)
    t.paint('pontoon tops', 'dark cream').cube((0, 1.12, 66), (16.6, 0.03, 12.6))
    t.paint('ramps', I).slab([[79, 1.12], [96, -4.2], [96, -5.4], [79, -0.4]], -6, 6, 'x')
    for s in (1, -1):
        t.metal('piles', K).bar((17 * s, -40, 56), (17 * s, 7, 56), 1.2, 0.2, 10).bar((17 * s, -40, 76), (17 * s, 7, 76), 1.2, 0.2, 10)
        t.truss((6.6 * s, 0, 51.4), (6.6 * s, T_ + 6, 51.4), 2.2, 2.2, 0.26, 44, colour=O)
        t.lamp((16 * s, 5, 78), V(0, -0.5, 1), 0.5, 'glow')
    bits.crate(t, 'base', (11, 2.6, 60), (3, 1.4, 1.4), 'teal', 1)
    bits.crate(t, 'base', (11, 2.6, 63.4), (3, 1.4, 1.4), 'hull red', 2)
    li = t.slide('lift', (0, 1.2, 51), Y, 0, T_ - 1.42)
    t.paint('lift floors', M_, li).cube((0, 1.3, 51), (5.2, 0.12, 4.7))
    for s in (1, -1):
        t.metal('lift shoes', K, li).block((5.6 * s, 2.2, 51.4), (0.5, 1.4, 1.3), 0.1)
        t.rail([(5.0 * s, 1.42, 47.4), (5.0 * s, 1.42, 55.4)], 1.1, li, O, 2, 0.04)
    t.seat('pontoon', (0, 1.2, 60))
    t.seat('deck', (0, T_ + 0.05, 30))
    for y in (60, 110, T_ + 5):
        t.metal('lift ties', K).bar((-7.6, y, 52.4), (7.6, y, 52.4), 0.4, 0.05, 6)
        t.metal('lift ties', K).bar((-6.6, y, 50.6), (-10, min(y + 2, T_ - 4), 38 if y > 140 else 0), 0.35, 0.05, 6).bar((6.6, y, 50.6), (10, min(y + 2, T_ - 4), 38 if y > 140 else 0), 0.35, 0.05, 6) if y > 140 else None
    organs.dress(t, 34, 5, names=('buttresses',), walls=0.9, big=1.2)
    return t


def climber():
    """The car: two cabins either side of the cable, wheels that hold on to it above and below, a ring to stand on. Its floor is y = 0."""
    t = Forge('climber', 'Upline car', 27, kind='machine', about='It has gone up and down since before the first tally. Nobody drives it', cut=3)
    ring = disc(10.2).difference(disc(2.3))
    floor(t, ring, -0.5, 0, I)
    t.metal('rims', K).hoop((0, -0.35, 0), Y, 10.1, 0.45, 40, 6)
    for a0, a1 in ((0.45, math.pi - 0.45), (math.pi + 0.45, math.tau - 0.45)):
        t.rail(circle(9.9, 0, 16, a0, a1), 1.1, 'base', O, 2, 0.045)
    # cabins left and right, open towards z on both ends
    for s in (1, -1):
        for y0, y1, c in ((0, 1.15, D), (3.1, 4.7, L)):
            q = [V(s * math.sin(a) * r, 0, math.cos(a) * r) for r, A in ((8.6, np.linspace(0.62, math.pi - 0.62, 13)), (3.6, np.linspace(math.pi - 0.5, 0.5, 9))) for a in A]
            p = Polygon([(v[0], v[2]) for v in q])
            if y0 > 3:
                floor(t, p.buffer(0.25), y0 + 0.5, y1, c, 'cabins', 'paint')
            floor(t, p.difference(p.buffer(-0.16)), y0, y1, c, 'cabins', 'paint')
        for a in np.linspace(0.62, math.pi - 0.62, 9):
            t.metal('posts', K).bar((s * math.sin(a) * 8.52, 1.1, math.cos(a) * 8.52), (s * math.sin(a) * 8.52, 3.2, math.cos(a) * 8.52), 0.09, 0, 6)
        for a, b in zip(np.linspace(0.62, math.pi - 0.62, 9)[:-1], np.linspace(0.62, math.pi - 0.62, 9)[1:]):
            q = [V(s * math.sin(k) * 8.5, y, math.cos(k) * 8.5) for k, y in ((a, 1.15), (b, 1.15), (b, 3.1), (a, 3.1))]
            t.tray('car glass', 'glass', '#ffffff')._flat([(q if s > 0 else q[::-1], unit(q[0] + q[2]) * V(1, 0, 1))])
        t.light('dim strips', 'glow', 'base', False).pipe([V(s * math.sin(a) * 6.4, 3.5, math.cos(a) * 6.4) for a in np.linspace(0.7, math.pi - 0.7, 8)], 0.07, 5)
        t.paint('benches', 'rust').pipe([V(s * math.sin(a) * 7.7, 0.45, math.cos(a) * 7.7) for a in np.linspace(0.8, math.pi - 0.8, 8)], 0.24, 6)
    # what climbs: three pairs of wheels above and three below, each pressed on by a ram
    for y0, up in ((5.0, 1), (-1.2, -1)):
        for lv in range(2 if up > 0 else 1):
            y = y0 + up * (2.6 + lv * 5.0)
            for k in range(3):
                a = k * math.tau / 3 + lv * 0.52
                d = V(math.sin(a), 0, math.cos(a))
                e = np.cross(d, Y)
                j = t.spin(f'wheel {up}{lv}{k}'.replace('-', 'm'), d * 2.85 + Y * y, e, 0.0)
                t.metal('tyres', 'coal', j).lathe([[0.4, -0.62], [1.42, -0.62], [1.55, -0.4], [1.55, 0.4], [1.42, 0.62], [0.4, 0.62]], d * 2.85 + Y * y, e, 22)
                t.hub(d * 2.85 + Y * y, e, 0.8, 0.86, j, C, K, 6)
                for s in (1, -1):
                    t.metal('yokes', O).bar(d * 2.85 + Y * y + e * 0.95 * s, d * 5.4 + Y * (y - 0.7 * up) + e * 0.95 * s, 0.32, 0.03, 8)
                t.metal('rams', K).bar(d * 4.9 + Y * (y - 1.7 * up), d * 3.9 + Y * (y - 0.3 * up), 0.26, 0.03, 10)
                tech.motor(t, d * 5.7 + Y * (y - 0.7 * up), e, 1.0, 1.3, 'base', 'iron')
    for k in range(6):
        a = k * math.tau / 6 + 0.26
        d = V(math.sin(a), 0, math.cos(a))
        t.metal('cage', K).bar(d * 6.6 + Y * 4.6, d * 5.0 + Y * 15.6, 0.2, 0.02, 6)
        if k % 2:
            t.metal('cage', K).bar(d * 8.6 - Y * 0.5, d * 4.4 - Y * 6.4, 0.24, 0.02, 6)
            tech.radiator(t, 'base', d * 6.4 + Y * 9.6, np.cross(d, Y) * 1.5, Y * 2.8 - d * 0.35, 12, deep=0.14)
    t.metal('cage', K).hoop((0, 15.6, 0), Y, 5.0, 0.24, 24, 6).hoop((0, 9.8, 0), Y, 5.85, 0.2, 24, 6)
    t.tray('hats', 'hull', L).lathe([[2.4, 16.2], [6.0, 15.4], [6.2, 15.8], [3.2, 18.2], [2.4, 18.2], [2.4, 16.2]], (0, 0, 0), Y, 24)
    for k in range(4):
        a = k * math.pi / 2 + 0.78
        d = V(math.sin(a), 0, math.cos(a))
        t.lamp(d * 5.0 + Y * 17.0, unit(Y + d * 0.3), 0.55, 'glow')
        t.lamp(d * 8.8 - Y * 0.9, V(0, -1, 0) + d * 0.2, 0.42, 'glow')
    
    people(t, [(6.6, 1.2), (-6.2, -2.4), (-6.4, 2.0)], 0, 5)
    t.seat('car', (0, 0.05, 6.4))
    return t


def upstop():
    """The station above the clouds, y = 0 is its deck: a ring the cable goes through, homes on its rim, three long cooling sails."""
    t = Forge('upstop', 'Topside', 130, kind='still', about='The Upline goes on from here. The car does not', cut=9)
    floor(t, disc(52).difference(disc(10.6)), -1.4, 0, I)
    prof = [[11.2, -1.4], [51, -1.4], [54, -4], [50, -9], [30, -15], [20, -30], [14.6, -46], [11.6, -46], [11.2, -44], [11.2, -1.4]]  # open all the way through: the car comes up in it
    t.tray('keels', 'hull', D).lathe(prof, (0, 0, 0), Y, 36)
    t.tray('bands', 'hull', L).lathe([[51.4, -2.2], [54.6, -4.2], [53.4, -6.2], [50.2, -5]], (0, 0, 0), Y, 36)
    for k in range(18):
        a = k * math.tau / 18 + 0.17
        d = V(math.sin(a), 0, math.cos(a))
        if k % 3:
            t.windows(d * 41 - Y * 11.4, 9, 2.6, np.column_stack([np.cross(Y, unit(d - Y * 1.6)), np.cross(unit(d - Y * 1.6), np.cross(Y, unit(d - Y * 1.6))), unit(d - Y * 1.6)]))
    t.rail(circle(51.4, 0, 46, 0, math.tau), 1.1, 'base', O, 3, 0.05)
    t.rail(circle(11.1, 0, 14, 0.5, math.tau - 0.5), 1.1, 'base', O, 2, 0.05)
    # three masts, and stays from their tops to the rim
    top = V(0, 66, 0)
    for k in range(3):
        a = math.radians(k * 120 + 60)
        d = V(math.sin(a), 0, math.cos(a))
        e = np.cross(d, Y)
        t.truss(d * 22, top + d * 6, 4.6, 4.6, 0.5, 14, colour=O, side=tuple(e), wide2=2, high2=2)
        for s in (1, -1):
            t.metal('stays', K).bar(top + d * 6, unit(d + e * 0.62 * s) * 50.5, 0.3, 0, 6)
        # a sail: a boom outwards, with panes that give off heat
        t.truss(d * 50 - Y * 3, d * 138 + Y * 14, 5, 5, 0.5, 16, colour=I, side=(0, 1, 0), wide2=2.4, high2=2.4)
        for i in range(7):
            q = d * (62 + i * 11.4) + Y * (-0.4 + i * 2.2)
            for s in (1, -1):
                t.paint('sails', 'coal' if i % 3 else D).slab([[-5.0, 3], [5.0, 3], [5.0, 25 - i * 1.2], [-5.0, 25 - i * 1.2]], -0.25, 0.25, 'z', 0, rot=np.column_stack([d, e * s, np.cross(d, e * s)]), at=q)
                t.light('dim sails', '#a8481f', 'base', False).cube(q + e * s * 14, (0.12, 0.3, 10), np.column_stack([d, Y, e]))
        t.light('red lamps', '#ff5a3c', 'base', False).ball(d * 139 + Y * 15, 1.2, 10, 6)
        homes.block(t, 'base', d * 40 + e * 5, (9, 6.5, 4.6), None, None, about(Y, math.degrees(a) + 180), seed=80 + k, foot=0.3)
        homes.block(t, 'base', -d * 41 + e * 7, (7, 5.0, 4.2), None, None, about(Y, math.degrees(a)), seed=90 + k, foot=0.3)
    t.tray('crowns', 'hull', L).lathe([[4.2, 60], [9, 62], [9.6, 70], [4.2, 76], [4.2, 60]], (0, 0, 0), Y, 20)
    # a balcony that sticks out over nothing, with a telescope
    floor(t, Polygon([(-5, 48), (5, 48), (3.4, 70), (-3.4, 70)]), -0.8, 0, M_)
    t.rail([(-4.8, 0, 52), (-3.3, 0, 69.6), (3.3, 0, 69.6), (4.8, 0, 52)], 1.1, 'base', O, 2, 0.05)
    t.metal('brackets', K).bar((0, -8, 48), (0, -0.8, 66), 0.6, 0, 8)
    t.metal('telescopes', 'brass').bar((1.6, 1.5, 66.6), (1.9, 1.1, 69.4), 0.22, 0.02, 10).bar((1.6, 0, 67.6), (1.7, 1.3, 67.6), 0.08, 0, 6)
    for a in range(0, 360, 30):
        q = V(math.sin(math.radians(a + 15)) * 28, 0, math.cos(math.radians(a + 15)) * 28)
        t.metal('lamp posts', K).bar(q, q + Y * 5, 0.12, 0, 6)
        t.lamp(q + Y * 5, V(0, -1, 0), 0.3, 'glow')
    organs.crane(t, 'crane', (26, 0, -18), 9, 30, M_, r=0.6, lean=20)
    people(t, [(16, 10), (14, -12), (-16, 14), (-1.6, 67), (3, 24), (4.4, 23.4), (-30, -8), (24, 26), (-12, -26)], 0, 7)
    for i, (x, z) in enumerate(((20, 0), (22, -30), (-24, 22), (-20, -24))):
        bits.crate(t, 'base', (x, 1.4, z), (3, 1.4, 1.4), ('teal', 'hull red', 'moss', 'sand')[i], i, rot=about(Y, i * 37))
    t.seat('deck', (0, 0.05, 24))
    t.seat('balcony', (0, 0.05, 64))
    organs.dress(t, 26, 8, names=('keels',), walls=0.9, big=1.2)
    return t


# ================================================================ Number One
def elder():
    """A giant from before the Sleeper, up to its chin in snow: one arm sticks out, and the top of a helmet. y = 0 is the snow."""
    t = Forge('elder', 'Number One', 150, kind='still', about='The Sleeper is not the first. This one got up by itself, walked north and sat down', cut=9)
    W = V(4, 62, 6)
    # the forearm: armour on the outer side, bones on the inner one
    path = [V(-34, -46, -52), V(-22, 4, -34), V(-8, 40, -10), W]
    core = snake(path, [(13, 12), (12, 12), (11, 10), (9, 8)], Z, 12, 2.4)
    t.put(core, front(), K, name='bones', mat='hull', crease=24)
    shell = snake(path, [(26, 25), (25, 25), (22, 21), (18, 14)], Z, 16, 2.8) - snake([path[0] - Y * 4, *path[1:-1], W + V(2, 4, 3)], [(23, 22), (22, 22), (19, 18), (15, 11)], Z, 16, 2.8)
    gone = brick(V(16, 20, -4), (26, 46, 40), about(Z, -22)) + brick(V(-30, 46, -26), (12, 9, 30), about(Z, 30))
    t.put(shell - gone, front(), D, name='armour', mat='hull', crease=24)
    for q in (0.16, 0.42, 0.68, 0.9):
        p = path[1] + (path[2] - path[1]) * q * 1.6 if q < 0.62 else path[2] + (W - path[2]) * (q - 0.62) * 2.6
        t.metal('bands', C).hoop(p, unit(path[2] - path[1]), 23.4 - 6 * q, 1.7, 26, 6)
    for a in (V(12, 0, 10), V(14, 2, -8), V(4, -4, 17)):  # rams along the bones, one of them torn loose
        p, q = path[0] + a * 1.3 + Y * 30, W + a * 0.7 - Y * 6
        t.metal('rams', I).bar(p, p + (q - p) * 0.6, 3.0, 0.4, 12)
        t.metal('ram rods', S).bar(p + (q - p) * 0.55, q, 1.7, 0.2, 10)
    for i in range(7):
        a = V(10 + i, -2 - i * 2, 12 - i * 4)
        t.tray('cables', 'rubber', K if i % 2 else R).pipe([path[1] + a + Y * 22, path[1] + a * 1.9 + V(6, 4 - i * 2, 4), path[1] + a * 2.3 + V(8, -20, 6)], 0.9, 6, seg=5)
    t.hub(W, X, 11, 13, 'base', C, K, 12)
    # the palm, open to the sky and a little towards whoever comes
    N = unit(V(0.05, 0.42, 1))
    P = W + V(3, 22, 1)
    U = unit(V(0.08, 1, -0.4))
    side_ = unit(np.cross(U, N))
    t.put(snake([W + U * 4, P, P + U * 14, P + U * 23], [(16, 9), (24, 10), (27, 10), (25, 8)], N, 16, 3.2), front(), D, name='palms', mat='hull', crease=24)
    t.put(snake([W + U * 9 + N * 7, P + U * 2 + N * 7.6, P + U * 17 + N * 7.4], [(10, 3), (18, 3.6), (20, 3)], N, 14, 3.2), front(), L, name='palm plates', mat='hull', crease=24)
    for k in range(4):  # fingers: three pieces each, bent towards the palm, more so at the little one
        q = P + U * 22 + side_ * (-20 + k * 13.4)
        a, long = math.radians((14, 4, 10, 30)[k]), (30, 34, 31, 24)[k]
        for i in range(3):
            u = U * math.cos(a) + N * math.sin(a)
            n_ = N * math.cos(a) - U * math.sin(a)
            w, e = 6.6 - i * 0.7, q + u * long * (1, 0.8, 0.66)[i]
            t.hub(q, side_, w * 0.98, w * 1.04, 'base', C, K, 8)
            t.put(snake([q + u * 1.5, q + u * w, q + (e - q) * 0.6, e - u * 2.4], [(w * 0.62, w * 0.7), (w * 0.98, w * 1.02), (w * 0.94, w), (w * 0.62, w * 0.72)], n_, 12, 3.2), front(), (O if k == 1 and i == 0 else (L, D, L)[i]), name='fingers', mat='hull', crease=24)
            t.put(snake([q + u * w * 1.1 - n_ * w * 0.9, q + (e - q) * 0.55 - n_ * w * 1.1, e - u * w * 0.8 - n_ * w * 0.8], [(w * 0.5, 1.2), (w * 0.6, 1.6), (w * 0.4, 1.0)], n_, 8, 3), front(), K, name='finger backs', mat='hull', crease=24)
            for s in (1, -1):
                t.metal('tendons', S).bar(q + n_ * w * 0.8 + side_ * 2 * s + u * 2, e + n_ * w * 0.62 + side_ * 1.6 * s - u * 1.5, 0.7, 0.1, 8)
            q, a = e, a + math.radians((26, 30, 0)[i] + k * 3)
        t.metal('finger tips', K).ball(q, 3.6, 12, 8)
    q = P - U * 9 + side_ * 23
    for i, (u, long) in enumerate(((unit(side_ + U * 0.55 + N * 0.35), 27), (unit(side_ * 0.2 + U + N * 0.75), 22))):  # the thumb
        ax, w = unit(np.cross(u, N)), 7.6 - i * 1.1
        t.hub(q, ax, w, w, 'base', C, K, 8)
        e = q + u * long
        t.put(snake([q + u * 1.5, q + u * w, q + (e - q) * 0.62, e - u * 2], [(w * 0.62, w * 0.7), (w, w), (w * 0.95, w), (w * 0.6, w * 0.7)], unit(np.cross(ax, u)), 12, 3.2), front(), D if i else L, name='fingers', mat='hull', crease=24)
        q = e
    # somebody camps in the palm
    base = P + N * 11.4 - U * 4
    B = np.column_stack([side_, Y, unit(np.cross(side_, Y))])
    t.put(prism(rect(-16, -9, 16, 9), -0.6, 0), (np.column_stack([side_, unit(np.cross(side_, Y)) * -1, Y]), base + V(0, 0, 5)), I, name='decks', mat='hull')
    homes.home(t, 'base', base + V(-5, 0, 3), (3.6, 2.4, 2.6), 'cream', 'hull red', B, seed=41, foot=0.4)
    t.rail([base + side_ * 15.6 + V(0, 0, 13.6), base - side_ * 15.6 + V(0, 0, 13.6)], 1.1, 'base', O, 2, 0.05)
    t.lamp(base + side_ * 9 + V(0, 4.4, 4), V(0, -1, 0.3), 0.5, 'glow')
    t.metal('lamp posts', K).bar(base + side_ * 9 + V(0, 0, 4), base + side_ * 9 + V(0, 4.4, 4), 0.14, 0, 6)
    folk.figure(t, 'base', tuple(base + side_ * 6 + V(0, 0, 9)), 20, 'rust', 'coat')
    t.seat('palm', tuple(base + side_ * 3 + V(0, 0.1, 10)))
    a = base + side_ * -13 + V(0, 0, 13.9)
    t.ladder((a[0], 0, a[2] + 0.3), tuple(a + V(0, 0, 0.3)), Z, 0.6, 'base', 'brass', 0.45)
    # the helmet: a hill with a slot in it, tipped over, and a light inside
    H, T_ = V(-104, -16, 70), about(X, -9) @ about(Z, 12)
    f = (T_, H)
    dome = snake([(0, -30, 0), (0, 0, 0), (0, 30, 0), (0, 52, -2), (0, 66, -4), (0, 72, -5)], [(56, 52), (60, 56), (56, 52), (42, 38), (22, 20), (6, 6)], Z, 24, 2.4)
    slot = place(prism(curve([(-42, 40, 1), (42, 40, 1), (48, 26, 1), (36, 8, 1), (-36, 8, 1), (-48, 26, 1)]), 26, 100), front())
    crest = place(prism(rect(-200, 0, 200, 300), -8, 8), side())
    t.put(dome - slot - crest, f, L, name='helmet', mat='hull', crease=24)
    t.put((dome - slot) ^ crest, f, O, name='helmet', mat='hull', crease=24)
    at = lambda *p: T_ @ V(*p) + H
    t.tray('faces', 'hull', 'coal').slab([[-44, 4], [44, 4], [48, 44], [-48, 44]], 24, 27, 'z', at=H, rot=T_)
    t.put(snake([(-46, 43, 26), (-28, 43, 43), (0, 42.6, 49), (28, 43, 43), (46, 43, 26)], [(3, 2.4), (4, 3), (4, 3.2), (4, 3), (3, 2.4)], Y, 10, 3), f, D, name='brows', mat='hull', crease=24)
    for i, x in enumerate((-36, -28, -8, 18, 32, 38)):  # what is left of its shutters
        t.metal('shutters', I if i % 2 else K).slab([[x - 2.6, 42], [x + 2.6, 42], [x + 2.2 + (i % 3) * 1.6, 42 - (31, 12, 20, 9, 16, 30)[i]], [x - 2.4 + (i % 3) * 1.6, 42 - (31, 14, 17, 11, 14, 30)[i]]], 40 - abs(x) * 0.33, 41.6 - abs(x) * 0.33, 'z', 0.2, at=H, rot=T_)
    t.windows(at(-18, 26, 28), 14, 5, T_)
    t.windows(at(20, 20, 28), 18, 4, T_)
    for i in range(3):
        homes.block(t, 'base', at(-24 + i * 24, 12.6, 36), (6.5, 4.2, 3.6), None, None, about(Y, 0), seed=50 + i, foot=5)
    # a knee, as high as a church, far enough off to work out how big the rest is
    kn = V(66, 26, 128)
    for a, w, c in ((V(48, -44, 62), 22, D), (V(88, -44, 186), 21, R)):
        u = a - kn
        t.put(snake([kn + u * 0.02, kn + u * 0.3, kn + u * 0.7, a], [(w * 0.7, w * 0.62), (w, w * 0.94), (w * 1.06, w), (w, w)], X, 16, 3.0), front(), c, name='knees', mat='hull', crease=24)
        t.metal('bands', C).hoop(kn + u * 0.42, unit(u), w * 1.09, 1.6, 26, 6)
    side_k = unit(np.cross(V(40, 0, 124), Y))
    t.hub(kn, side_k, 17, 23, 'base', C, K, 14)
    t.put(snake([kn + V(-6, 14, -18), kn + V(0, 23, -4), kn + V(4, 22, 12), kn + V(8, 12, 24)], [(13, 4), (19, 6), (19, 6), (12, 4)], Y, 14, 3), front(), L, name='knees', mat='hull', crease=24)
    # snow on everything that looks up
    for c, r in ((kn + V(2, 28, 4), (16, 3.4, 13)), (at(0, 68, -5), (22, 5, 20)), (W + V(-24, -18, -16), (14, 6, 12))):
        t.put(snake([c - Y * r[1], c, c + Y * r[1] * 0.7, c + Y * r[1]], [(r[0], r[2]), (r[0] * 0.92, r[2] * 0.92), (r[0] * 0.6, r[2] * 0.6), (r[0] * 0.2, r[2] * 0.2)], Z, 16, 2), front(), '#d5dde2', name='snow', mat='hull', crease=60)
    organs.dress(t, 44, 6, names=('armour', 'palms', 'helmet', 'knees'), walls=0.9, big=1.3)
    t.info['smokes'] = [[*map(float, at(-30, 60, 10)), 'base', 2.4]]
    t.seat('brow', tuple(at(0, 43.6, 58)))
    return t


# ================================================================ Long Patience
def hulk():
    """The ship the first ones came in: 460 m, broken in three. Its ribs stand open in the middle; the engines are at the south end (-z)."""
    t = Forge('hulk', 'Long Patience', 110, kind='still', about='It brought the first of them, four hundred years late. They cut the towns out of it, and there is still some left', cut=9)
    zs = np.linspace(-190, 236, 20)
    def size(z):
        k = (z + 190) / 426
        return 40 * (1 - max(0, k - 0.62) ** 2 * 5.2), 34 * (1 - max(0, k - 0.62) ** 2 * 3.8)
    body = snake([(0, 24 + 6 * max(0, (z - 80) / 150) ** 2, z) for z in zs], [size(z) for z in zs], Y, 24, 3.6)
    inner = snake([(0, 24 + 6 * max(0, (z - 80) / 150) ** 2, z) for z in zs], [(size(z)[0] - 2.6, size(z)[1] - 2.6) for z in zs], Y, 24, 3.6)
    shell = body - inner
    part = lambda z0, z1: brick((0, 20, (z0 + z1) / 2), (120, 120, (z1 - z0) / 2))
    low = lambda y: brick((0, y - 100, 0), (200, 100, 400))
    # the stern: whole, but for two gashes
    gash = lambda pts, a, b: place(prism(Polygon(pts), a, b), side())
    stern = (shell ^ part(-190, -52)) - gash(((-128, 40), (-112, 58), (-96, 50), (-84, 62), (-68, 44), (-80, 30), (-98, 36), (-110, 28)), 10, 60) - gash(((-88, 6), (-80, 30), (-66, 38), (-46, 34), (-46, 4), (-64, 10)), -60, -10)
    t.put(stern - low(8), front(), L, name='stern', mat='hull', crease=24)
    t.put(stern ^ low(8), front(), R, name='stern', mat='hull', crease=24)
    # the middle: ribs, a keel, and what plates nobody has needed yet
    mid = shell ^ part(-52, 116)
    for z in range(-44, 116, 16):
        t.put((body - snake([(0, 24, -200), (0, 24, 240)], [(33.4, 27.4)] * 2, Y, 24, 3.6)) ^ brick((0, 24, z), (100, 100, 1.5)), front(), I if z % 32 else O, name='ribs', mat='hull', crease=24)
    keep = [((-38, 20, 0), (12, 20, 24)), ((38, 8, 60), (14, 16, 40)), ((-30, 52, 84), (24, 12, 24)), ((38, 44, 96), (10, 12, 14)), ((-39, 6, 72), (9, 13, 36)), ((10, 58, -30), (20, 8, 14))]
    t.put(union([mid ^ brick(c, h) for c, h in keep]), front(), D, name='plates', mat='hull', crease=24)
    for x in (-24, 0, 24):
        t.truss((x, 52, -52), (x, 52, 116), 3.6, 3.6, 0.5, 20, colour=K)
    # the bow has come off: it lies turned away and on its side
    M = about(Y, 13) @ about(Z, -17)
    bow = shell ^ part(130, 240)
    at = V(24, 5, 34)
    piv = V(0, 24, 130)
    fr = (M, piv - M @ piv + at)
    t.put(bow - low(16), fr, L, name='bow', mat='hull', crease=24)
    t.put(bow ^ low(16), fr, R, name='bow', mat='hull', crease=24)
    g = lambda *p: M @ (V(*p) - piv) + piv + at
    for x, y, w in ((-19, 45, 15), (0, 47.5, 16), (19, 45, 15)):  # the bridge looks out over a nose that points nowhere
        t.windows(g(x, y - 1.5, 201 + 6 * (x == 0)), w, 4.4, M @ about(X, -34))
    # floors inside the stern, seen through the gash and from the open end
    for y in (4, 18, 32, 46):
        w = 34 if 10 < y < 40 else 28
        t.tray('floors', 'hull', I).slab([[-w, -186], [w, -186], [w, -50 - y * 0.3], [-w, -50 - y * 0.3]], y - 0.7, y, 'y')
        t.rail([(-w + 1, y, -51 - y * 0.3), (w - 1, y, -51 - y * 0.3)], 1.1, 'base', O, 3, 0.05)
        for i in range(3):
            homes.block(t, 'base', (-20 + i * 20 + (y % 3), y, -62 - (i % 2) * 6), (7.0, 5.2, 4.0), None, None, about(Y, 0), seed=int(100 + y + i), foot=0.3) if y > 6 else None
        for x in (-w + 4, 0, w - 4):
            t.lamp((x, y + 11.6, -56), V(0, -0.8, 0.6), 0.6, 'glow')
    for i, y in enumerate((4, 18, 32)):
        organs.stairs(t, (24 - i * 16, y, -72 + 0), (24 - i * 16 - 0, y + 14, -96), 1.8, colour=K, step=0.4)
    # three engines nobody could take apart
    for i, (x, y, r) in enumerate(((-24, 40, 17), (24, 40, 17), (0, 11, 19))):
        c = V(x, y, -190)
        t.metal('engine mounts', K).lathe([[r * 0.5, 0], [r * 0.62, -4], [r * 0.5, 12], [0, 12]], c, -Z, 24)
        t.tray('bells', 'hull', (C, 'dark copper', C)[i]).lathe([[r * 0.42, 10], [r * 0.62, 18], [r * 0.86, 32], [r * 1.04, 52], [r * 1.0, 52], [r * 0.8, 32], [r * 0.55, 18], [r * 0.34, 10]], c, -Z, 32)
        for q in (16, 26, 38, 51):
            t.metal('bell bands', K).hoop(c - Z * q, Z, float(np.interp(q, [10, 18, 32, 52], [r * 0.42, r * 0.62, r * 0.86, r * 1.04])) + 0.5, 0.7, 32, 6)
        for k in range(8):
            a = k * math.tau / 8
            t.metal('bell pipes', S).pipe([c + V(math.cos(a) * rr, math.sin(a) * rr, -z) for z, rr in ((8, r * 0.62), (18, r * 0.7), (32, r * 0.95), (48, r * 1.09))], 0.5, 6)
    # the breakers: a gantry over the ribs, ladders, heaps of plate, a fire
    for z in (24, 44):
        for s in (1, -1):
            t.truss((52 * s, 0, z), (52 * s, 78, z), 4, 4, 0.5, 14, colour=M_)
        t.truss((-54, 80, z), (54, 80, z), 4.4, 4.4, 0.5, 18, colour=M_, side=(0, 0, 1))
    tr = t.slide('trolley', (0, 80, 34), X, -30, 30)
    t.metal('trolleys', K, tr).block((0, 83.4, 34), (5, 1.6, 11), 0.3)
    tech.cab(t, tr, (0, 76.6, 28), (1.5, 1.3, 1.7), 'signal')
    t.tray('ropes', 'rubber', K, tr).pipe([(0, 82, 36), (0, 58, 36)], 0.14, 5, curve=False)
    t.put(cast(curve([(-9, -5, 1), (8, -7, 1), (11, 4, 1), (-6, 6, 1)]), 0.6, ((0, 1),)), (about(Y, 30), V(0, 52, 36)), D, tr, 'loose plates', 'hull')
    rng = np.random.default_rng(9)
    for i in range(12):
        c = V(float(rng.uniform(-30, 34)), 0.5 + (i % 4) * 0.7, float(rng.uniform(60, 108)))
        t.put(cast(curve([(-7, -3, 1), (6, -4, 1), (8, 3, 1), (-5, 4, 1)]), 0.35, ((0, 1),)), (about(Y, float(rng.uniform(0, 360))) @ about(X, 90 + float(rng.uniform(-7, 7))), c), (R, D, L, I)[i % 4], name='loose plates', mat='hull')
    for s, z in ((1, 8), (-1, 88)):
        t.ladder((36.6 * s, 0, z), (36.6 * s, 50, z), X * -s, 0.6, 'base', 'brass', 0.45)
    for x, z in ((-12, 66), (18, 28), (-22, 20), (4, 100)):
        t.metal('lamp posts', K).bar((x, 0, z), (x, 7, z), 0.16, 0, 6)
        t.lamp((x, 7, z), V(0, -1, 0.2), 0.5, 'glow')
    people(t, [(-10, 64), (-13, 62), (16, 30), (20, 26), (2, 84), (-22, 24), (10, -48), (6, 98)], 0.05, 11)
    for i, (x, z) in enumerate(((-28, 44), (-28, 50), (26, 2), (-6, 110))):
        bits.crate(t, 'base', (x, 1.4, z), (3, 1.4, 1.4), ('teal', 'moss', 'mustard', 'sand')[i], i, rot=about(Y, i * 21))
    for p in ((22, 0.6, 104), (-30.6, 26, -44)):
        t.fire(p, (0.2, 0.5, 1), 0.22, 'base', 'azure', 2.2)
    organs.dress(t, 70, 12, names=('stern', 'bow', 'plates'), walls=0.95, big=1.5)
    t.seat('ribs', (0, 0.1, 46))
    t.seat('deck', (-8, 32.05, -66))
    t.info['smokes'] = [[20.0, 60.0, -80.0, 'base', 2.0]]
    return t


# ================================================================ the Ear
def ear():
    """A dish 240 m across on a turntable. It turns, tips and listens. y = 0 is the ground."""
    t = Forge('ear', 'The Ear', 250, kind='still', about='It listens to one spot in the sky. Once a night the crew writes down what it heard, and it has always been nothing', cut=10)
    # the round track, on blocks
    t.tray('tracks', 'hull', 'dark cream').lathe([[76, -14], [96, -14], [92, 2.2], [80, 2.2], [76, -14]], (0, 0, 0), Y, 60)
    t.metal('rails', S).hoop((0, 2.7, 0), Y, 86, 0.6, 72, 6)
    s_ = t.hinge('slew', (0, 0, 0), Y, -180, 180)
    # two A-frames on eight bogies, with the machine house between them
    top = 118
    for sx in (1, -1):
        for sz in (1, -1):
            a, b = V(52 * sx, 10, 68 * sz), V(52 * sx, top, 0)
            t.truss(a, b, 11, 11, 1.3, 11, s_, colour=L, side=(1, 0, 0), wide2=8, high2=8)
            t.truss(V(52 * sx, 10, 68 * sz), V(-4 * sx, 62, 6 * sz), 7, 7, 0.9, 9, s_, colour=I, side=(0, 0, 1))
            d = unit(V(52 * sx, 0, 68 * sz))
            e = np.cross(d, Y)
            t.metal('bogies', O, s_).block(d * 86 + Y * 8.4, (6, 2.6, 13), 0.6, np.column_stack([d, Y, e]))
            for k in (-9, -3, 3, 9):
                t.metal('bogie wheels', K, s_).bar(d * 83.4 + Y * 5.2 + e * k, d * 88.6 + Y * 5.2 + e * k, 2.5, 0.3, 20)
                t.metal('bogie hubs', C, s_).bar(d * 82.6 + Y * 5.2 + e * k, d * 89.4 + Y * 5.2 + e * k, 1.0, 0.1, 10)
        t.truss(V(52 * sx, 10, 68), V(52 * sx, 10, -68), 7, 7, 0.9, 12, s_, colour=I)
        t.hub(V(52 * sx, top, 0), X, 11, 8, s_, C, K, 12)
    t.truss(V(-52, 10, 0), V(52, 10, 0), 8, 8, 1.0, 14, s_, colour=I, side=(0, 0, 1))
    floor(t, box(-46, -13, 46, 13), 13.6, 14.6, I, 'decks', 'hull', s_)
    t.rail([(-45.6, 14.6, 12.6), (45.6, 14.6, 12.6)], 1.1, s_, O, 3, 0.05).rail([(-45.6, 14.6, -12.6), (45.6, 14.6, -12.6)], 1.1, s_, O, 3, 0.05)
    for i in range(4):
        homes.block(t, s_, (-33 + i * 22, 14.6, 0), (8, 7.5, 5.4), None, None, about(Y, 180 * (i % 2)), seed=130 + i, foot=0.3)
    organs.climb(t, [(48, 2.4, 20), (48, 14.6, -4)], 1.4, s_, O)
    # the bowl hangs between them on two pins
    H = V(0, top, 0)
    q = t.hinge('tilt', H, X, -24, 34, s_)
    R_, F = 120.0, 88.0
    deep = lambda r: r * r / (4 * F)
    rows = [0, 14, 30, 48, 66, 84, 102, R_]
    low = 26  # how far the bottom of the bowl lies over the pins, along its axis (Y here)
    for i in range(24):  # panels, a few of them of another colour, three gone
        for j, (r0, r1) in enumerate(zip(rows[1:-1], rows[2:])):
            if (i, j) in ((5, 5), (6, 5), (17, 4), (11, 5)):
                continue
            a0, a1 = (i + 0.03) * math.tau / 24, (i + 0.97) * math.tau / 24
            p = lambda r, a, up: H + V(math.sin(a) * r, low + deep(r) + up, math.cos(a) * r)
            m = (a0 + a1) / 2
            for up, flip in ((0.35, False), (-0.35, True)):
                for x0, x1 in ((a0, m), (m, a1)):
                    quad = [p(r0 + 0.5, x0, up), p(r1 - 0.2, x0, up), p(r1 - 0.2, x1, up), p(r0 + 0.5, x1, up)]
                    n = unit(np.cross(quad[1] - quad[0], quad[2] - quad[0]))
                    if (n[1] < 0) != flip:
                        quad, n = quad[::-1], -n
                    t.tray('panels' if up > 0 else 'panel backs', 'hull', (L if (i * 7 + j * 3) % 11 else 'dark cream') if up > 0 else (D if (i + j) % 7 else R), q)._flat([(quad, n)])
    t.tray('bowls', 'hull', K, q).lathe([[0, -9], [13, -8], [15, 0], [14, 1.2], [0, 1.2]], H + Y * low, Y, 24)
    for i in range(12):  # ribs behind it, and rings
        a = (i + 0.5) * math.tau / 12
        d = V(math.sin(a), 0, math.cos(a))
        rib = curve([(9, low - 9, 1), (40, low - 7 + deep(40) * 0.5), (80, low + deep(80) - 8), (R_ + 1, low + deep(R_) - 0.4, 1), (R_ - 2, low + deep(R_) - 2.2, 1), (80, low + deep(80) - 0.8), (40, low + deep(40) - 0.8), (9, low - 0.6, 1)])
        t.put(cast(rib, 0.7, ((0, 1),)), (np.column_stack([d, Y, np.cross(d, Y)]), H), I, q, 'bowl ribs', 'hull', 40)
    for r in (40, 72, 100):
        t.metal('bowl rings', K, q).hoop(H + Y * (low + deep(r) - 2.4), Y, r, 0.9, 48, 6)
    t.metal('bowl rims', O, q).hoop(H + Y * (low + deep(R_)), Y, R_ + 0.6, 1.1, 72, 6)
    for a in range(0, 360, 30):
        w = V(math.sin(math.radians(a)) * (R_ + 1), low + deep(R_) + 1.4, math.cos(math.radians(a)) * (R_ + 1))
        t.light('red lamps', '#ff5a3c', q, False).ball(H + w, 0.9, 8, 5)
    # the yoke with its counterweights, and the ram that tips it
    for sx in (1, -1):
        t.truss(H + V(44 * sx, 0, 0), H + V(26 * sx, low + deep(40) - 4, 0), 7, 16, 1.1, 5, q, colour=O, side=(1, 0, 0))
        t.truss(H + V(44 * sx, 0, 0), H + V(34 * sx, -44, 0), 6, 9, 1.0, 6, q, colour=O, side=(1, 0, 0))
        t.tray('weights', 'hull', K, q).slab([[-13, -58], [13, -58], [16, -46], [11, -38], [-11, -38], [-16, -46]], 24 * sx - 9, 24 * sx + 9, 'x', 1.0, at=H, rot=about(Y, 0))
        t.metal('pins', S, q).bar(H + V(38 * sx, 0, 0), H + V(60 * sx, 0, 0), 5.4, 0.5, 20)
        t.metal('trunnions', K, q).block(H + V(44 * sx, 0, 0), (4, 9, 9), 1.2)
    # four legs carry a cabin where the bowl throws everything together. Somebody sits in it
    fo = H + Y * (low + F)
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        d = V(math.sin(a), 0, math.cos(a))
        t.truss(H + d * 88 + Y * (low + deep(88)), fo + d * 5, 2.6, 2.6, 0.42, 16, q, colour=I, side=tuple(np.cross(d, Y)), wide2=1.6, high2=1.6)
    t.tray('cabins', 'hull', L, q).lathe([[0, -7], [3, -7], [7, -3], [7.4, 5], [5, 9], [0, 9.6]], fo, Y, 18)
    t.metal('horns', C, q).lathe([[1.4, -7], [4.0, -13], [4.4, -13], [1.9, -6.4]], fo, Y, 18)
    t.windows(fo + V(0, 1.4, 7.6), 6.4, 2.6, np.eye(3), q)
    t.light('red lamps', '#ff5a3c', q, False).ball(fo + Y * 11, 1.4, 10, 6)
    people(t, [(-30, 9.6), (-28, 10), (20, 10.4), (41, -9)], 14.65, 15, s_)
    t.seat('deck', (0, 14.7, 9.6), s_)
    t.seat('track', (0, 2.4, 84))
    return t


# ================================================================ Wrong Turn
def bit():
    """A borer 150 m across that came out of the mountain. +z is the way it looks; the ground in front of it is y = 0."""
    t = Forge('bit', 'Wrong Turn', 150, kind='still', about='They set out to dig a road to the Pit, and came out here. The crew says it is only a stop', cut=9)
    R_, cy = 76.0, 58.0
    c0 = V(0, cy, 0)
    # the shield behind it, that goes into the rock
    sh = tube((0, cy, -190), (0, cy, -14), R_ - 3, n=48) - tube((0, cy, -188), (0, cy, -8), R_ - 7, n=48)
    band = lambda z0, z1: brick((0, cy, (z0 + z1) / 2), (100, 100, (z1 - z0) / 2))
    t.put(sh ^ band(-28, -14), front(), M_, name='shield', mat='hull', crease=20)
    t.put(sh ^ band(-190, -28), front(), D, name='shield', mat='hull', crease=20)
    for z in (-30, -62, -94, -126):
        t.metal('shield bands', K).hoop((0, cy, z), Z, R_ - 2.4, 1.6, 56, 6)
    # the bulkhead with its motors, and a gallery in front of them
    t.tray('bulkheads', 'hull', 'coal').lathe([[0, -34], [R_ - 7, -34], [R_ - 7, -30], [0, -30]], c0, Z, 48)
    for k in range(12):
        a = (k + 0.5) * math.tau / 12
        p = c0 + V(math.sin(a) * 44, math.cos(a) * 44, -26)
        t.metal('drives', I).bar(p - Z * 4, p + Z * 10, 6.4, 0.6, 20).bar(p + Z * 10, p + Z * 13, 3.2, 0.3, 14)
        t.metal('drive rings', C).hoop(p + Z * 5, Z, 6.6, 0.7, 22, 6)
        t.lamp(c0 + V(math.sin(a + 0.26) * 60, math.cos(a + 0.26) * 60, -29), V(0, 0, 1), 1.1, 'glow')
    # the head: a rim, eight arms, a nose; cutters on all of it
    h = t.hinge('head', c0, Z, 0, 360)
    rim = disc(R_, R_ - 9, 24)
    t.put(cast(rim, 6.5, ((0, 0.4), (2.4, 1)), 12), (np.eye(3), c0), O, h, 'rims', 'hull', 28)
    for k in range(8):
        a = k * math.tau / 8
        d = V(math.sin(a), math.cos(a), 0)
        e = V(math.cos(a), -math.sin(a), 0)
        M = np.column_stack([d, -e, np.cross(d, -e)])
        arm = curve([(8, -9, 1), (30, -7.4), (R_ - 6, -9.6, 1), (R_ - 6, 9.6, 1), (30, 7.4), (8, 9, 1)])
        m = sink(cast(arm, 5.2, ((0, 0.45), (2, 1)), 9), pockets(arm.buffer(-2.6), [[(24, -12), (24, 12)], [(44, -12), (44, 12)], [(58, -12), (58, 12)]], 2.6, 1, 4), 5.2, 1.6, 0.6)
        t.put(m, (M, c0), L if k % 2 else O, h, 'spokes', 'hull', 28)
        for i, r in enumerate((17, 27, 37, 47, 57, 67)):  # disc cutters, in saddles
            q = c0 + d * r + e * (3.2 if i % 2 else -3.2) + Z * 7.4
            t.metal('saddles', K, h).block(q - Z * 1.6, (2.5, 2.2, 1.6), 0.3, np.column_stack([d, e, Z]) if np.linalg.det(np.column_stack([d, e, Z])) > 0 else np.column_stack([e, d, Z]))
            t.metal('cutters', S, h).lathe([[0.6, -0.9], [2.0, -0.7], [2.9, -0.12], [2.9, 0.12], [2.0, 0.7], [0.6, 0.9]], q + Z * 0.4, d, 24)
        for s in (1, -1):  # scoops at the rim
            q = c0 + unit(d + e * 0.3 * s) * (R_ - 5) + Z * 5
            t.metal('scoops', K, h).slab([[-4, -3], [4, -3], [5, 5], [-5, 4]], -3, 3, 'z', 0.4, at=q, rot=np.column_stack([unit(np.cross(unit(d + e * 0.3 * s), Z)), unit(d + e * 0.3 * s), np.cross(unit(np.cross(unit(d + e * 0.3 * s), Z)), unit(d + e * 0.3 * s))]))
    t.tray('noses', 'hull', M_, h).lathe([[0, 15], [4, 14.4], [9, 11], [13, 5], [14, -4], [12, -12], [0, -12]], c0, Z, 28)
    for k in range(5):
        a = k * math.tau / 5
        q = c0 + V(math.sin(a) * 7, math.cos(a) * 7, 13)
        t.metal('cutters', S, h).lathe([[0.5, -0.7], [1.6, -0.5], [2.2, -0.1], [2.2, 0.1], [1.6, 0.5], [0.5, 0.7]], q, V(math.sin(a), math.cos(a), 0), 20)
    # what it brought with it: a heap in front, a belt that ran out of the middle, and a village of its crew on the brow
    rng = np.random.default_rng(21)
    for i in range(26):
        a, r = float(rng.uniform(-1.2, 1.2)), float(rng.uniform(12, 62))
        c = V(math.sin(a) * r, 0, 26 + math.cos(a) * r * 0.7)
        w = float(rng.uniform(1.6, 6.5))
        m = snake([c - Y * w * 0.6, c, c + Y * w * 0.5, c + Y * w * 0.8], [(w * 1.3, w), (w * 1.2, w * 1.1), (w * 0.8, w * 0.7), (w * 0.3, w * 0.25)], Z, 7, 2.2)
        t.put(m, (about(Y, 0), V(0, 0, 0)), ('#5d5350', '#6d605a', '#4b4443')[i % 3], name='rubble', mat='hull', crease=10)
    way = V(6, -9.6, 42)  # the belt begins clear of the head, which still turns now and then: what the head breaks loose falls into its hopper
    t.truss((24, 13, 16), (30, 3.4, 58), 5, 3, 0.4, 10, colour=I, side=(1, 0, 0))
    t.put(prism(rect(-2.2, 0, 2.2, float(np.linalg.norm(way))), -0.15, 0.15), (np.column_stack([X, unit(way), np.cross(X, unit(way))]), V(24, 14.9, 16)), 'coal', name='belts', mat='rubber')
    t.metal('hoppers', M_).slab([[-3.4, 15.4], [3.4, 15.4], [5.0, 20.6], [-5.0, 20.6]], 13.6, 14.2, 'z', 0.05, at=(24, 0, 0)).slab([[-3.4, 15.4], [3.4, 15.4], [5.0, 20.6], [-5.0, 20.6]], 20.0, 20.6, 'z', 0.05, at=(24, 0, 0))
    for s in (1, -1):
        t.metal('hoppers', M_).bar((24 + 4.2 * s, 18, 13.8), (24 + 4.2 * s, 18, 20.4), 1.5, 0, 4).bar((24 + 2.6 * s, 0, 17), (24 + 2.6 * s, 13, 17), 0.35, 0, 6)
    top_ = cy + R_ - 3
    t.tray('decks', 'hull', I).slab([[-26, -66], [26, -66], [26, -19], [-26, -19]], top_ - 1.6, top_ + 0.4, 'y', 0.2)
    t.rail([(-25.6, top_ + 0.4, -66), (-25.6, top_ + 0.4, -19.4), (25.6, top_ + 0.4, -19.4), (25.6, top_ + 0.4, -66)], 1.1, 'base', O, 3, 0.05)
    for i in range(4):
        homes.block(t, 'base', (-16 + (i % 2) * 30, top_ + 0.4, -34 - (i // 2) * 17), (8, 6.4, 4.6), None, None, about(Y, 0), seed=150 + i, foot=0.4)
    organs.crane(t, 'crane', (22, top_ + 0.4, -26), 8, 34, M_, r=0.7, lean=24)
    organs.stairs(t, (R_ * 1.05, 0, -22), (R_ * 1.05, 34, -66), 1.8, colour=K, step=0.45)
    t.ladder((-R_ + 1.4, 0, -20.6), (-R_ + 1.4, cy, -20.6), Z, 0.6, 'base', 'brass', 0.45)
    # a string of lamps down to the ground, and a table in front of the heap: somebody sells soup here
    string = []
    for i in range(9):  # every other lamp hangs from a post, the ones between from the wire
        a = math.radians(-60 + i * 15)
        q = V(math.sin(a) * 66, 7.5 - 1.6 * math.cos(i * math.pi), 74 + math.cos(a) * 16)
        string.append(q + Y * 0.3)
        t.light('strings', 'glow', 'base', False).ball(q, 0.32, 8, 5)
        if i % 2:
            t.metal('string posts', K).bar(q * [1, 0, 1], q + Y * 0.6, 0.13, 0, 6)
        elif i in (0, 8):
            string.insert(0, q * [1.06, 0, 1]) if i == 0 else string.append(q * [1.06, 0, 1])
    for a, b in zip(string, string[1:]):
        t.metal('string wires', K).bar(a, b, 0.05, 0, 5)
    homes.home(t, 'base', (-34, 0, 78), (4.2, 2.4, 3.0), 'cream', 'hull red', about(Y, 20), seed=77, foot=0.6)
    people(t, [(-28, 86), (-26, 85), (-30, 88), (6, 84), (30, 66), (40, 80)], 0.05, 17)
    organs.dress(t, 40, 18, names=('shield',), walls=0.9, big=1.4)
    t.seat('gallery', (0, top_ + 0.5, -24))
    t.seat('heap', (-8, 0.1, 92))
    return t


ALL = [upfoot, climber, upstop, elder, hulk, ear, bit]
