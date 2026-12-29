# What stands about in the streets: small things that are drawn many at a time, so each is one stiff piece of some hundred triangles.
# The game gives every one another colour where the paint is bright (look.crowd), and towns.js says where they stand. A dwarf is 1.4 m.
import math

import numpy as np

from castings import Forge, V, X, Y, Z, about, unit

L, K, O, M_ = 'cream', 'dark iron', 'signal', 'mustard'


def thing(id, name, tall):
    t = Forge(id, name, tall, kind='thing', about='')
    t.info['cut'] = 4
    return t


def box(t, c, half, colour, turn=0.0, lid=True, band=K):
    """A crate with a rim, corner irons and two bands."""
    R = about(Y, turn)
    c, h = V(*c), half
    t.paint('crates', colour).block(c, half, 0.03, R)
    for s in (1, -1):
        t.metal('crate bands', band).cube(c + R @ V(s * h[0] * 0.55, 0, 0), (0.035, h[1] * 1.03, h[2] * 1.03), R)
    if lid:
        t.metal('crate bands', band).cube(c + R @ V(0, h[1] * 0.96, 0), (h[0] * 1.05, 0.03, h[2] * 1.05), R)
    t.metal('crate bands', 'brass').cube(c + R @ V(0, h[1] * 0.55, h[2] * 1.02), (0.09, 0.07, 0.03), R)


def crates():
    t = thing('crates', 'Crates', 1.7)
    box(t, (-0.5, 0.36, 0), (0.5, 0.36, 0.42), 'signal', 6)
    box(t, (0.62, 0.45, 0.05), (0.45, 0.45, 0.45), 'timber', -9)
    box(t, (-0.35, 1.02, -0.02), (0.42, 0.3, 0.36), 'teal', -14)
    box(t, (0.3, 0.22, 0.86), (0.36, 0.22, 0.28), 'bone', 24)
    t.metal('crate bands', 'iron').lathe([[0.2, 0.9], [0.2, 1.3], [0.12, 1.36], [0, 1.36]], (0.65, 0, 0.05), Y, 9)
    return t


def kegs():
    t = thing('kegs', 'Kegs', 1.5)
    prof = [[0.0, 0.04], [0.27, 0.04], [0.31, 0.1], [0.35, 0.42], [0.31, 0.76], [0.27, 0.82], [0, 0.82]]
    for p, c in (((-0.42, 0, 0), 'hull red'), ((0.32, 0, -0.1), 'signal'), ((-0.02, 0, 0.62), 'hull red')):
        t.paint('kegs', c).lathe(prof, p, Y, 12)
        for y in (0.2, 0.64):
            t.metal('keg hoops', 'brass').lathe([[0.345, y - 0.04], [0.365, y], [0.345, y + 0.04]], p, Y, 12)
        t.metal('keg hoops', K).lathe([[0.07, 0.82], [0.07, 0.95], [0, 0.95]], p, Y, 7)
    t.paint('kegs', 'teal').lathe(prof, (-0.05, 1.14, -0.42), Z, 12)
    t.metal('keg hoops', 'brass').lathe([[0.345, 0.2], [0.365, 0.24], [0.345, 0.28]], (-0.05, 1.14, -0.42), Z, 12)
    t.metal('hoses', K).pipe([(-0.42, 0.94, 0), (-0.5, 1.1, 0.3), (-0.3, 0.7, 0.8), (-0.02, 0.94, 0.62)], 0.035, 5, seg=3)
    return t


def cargo():
    """A container a dwarf can walk into, with its doors open a crack and a net of odds and ends on the roof."""
    t = thing('cargo', 'Container', 3.4)
    s = t.paint('containers', 'signal')
    s.cube((0, 1.32, 0), (1.22, 1.2, 2.9))
    for i in range(11):
        z = -2.6 + i * 0.52
        for sx in (1, -1):
            s.cube((sx * 1.24, 1.32, z), (0.05, 1.05, 0.13))
    k = t.metal('container posts', K)
    for sx in (1, -1):
        for sz in (1, -1):
            k.cube((sx * 1.2, 1.3, sz * 2.88), (0.1, 1.27, 0.09))
        k.cube((sx * 1.2, 0.08, 0), (0.1, 0.09, 2.9)); k.cube((sx * 1.2, 2.52, 0), (0.09, 0.07, 2.9))
        t.metal('container posts', 'iron').bar((sx * 0.32, 0.25, 2.97), (sx * 0.32, 2.4, 2.97), 0.03, 0, 5)
        t.metal('container posts', 'iron').cube((sx * 0.5, 1.1, 3.0), (0.2, 0.03, 0.03))
    box(t, (0.2, 2.86, 0.9), (0.6, 0.3, 0.5), 'timber', 12)
    t.paint('kegs', 'teal').lathe([[0, 0], [0.26, 0], [0.3, 0.35], [0.26, 0.7], [0, 0.7]], (-0.5, 2.58, -0.9), Y, 10)
    return t


def reel():
    t = thing('reel', 'Cable Drum', 2.1)
    for s in (1, -1):
        t.paint('reels', 'timber').lathe([[0, s * 0.55], [1.03, s * 0.55], [1.03, s * 0.66], [0, s * 0.66]][::s], (0, 1.03, 0), X, 18)
        t.metal('crate bands', K).lathe([[1.0, s * 0.53], [1.07, s * 0.6], [1.0, s * 0.68]][::s], (0, 1.03, 0), X, 18)
        t.metal('crate bands', 'brass').lathe([[0.2, s * 0.66], [0.16, s * 0.76], [0, s * 0.76]][::s], (0, 1.03, 0), X, 8)
        t.paint('crates', 'timber').slab([[-0.5, 0], [0.5, 0], [0.16, 0.24], [-0.16, 0.24]][::-1], s * 0.5 - 0.12, s * 0.5 + 0.12, 'x', 0, at=(0, 0, 0.85 * 1))
    t.paint('cables', 'signal').lathe([[0.72, -0.54], [0.78, -0.4], [0.72, -0.27], [0.78, -0.13], [0.72, 0], [0.78, 0.13], [0.72, 0.27], [0.78, 0.4], [0.72, 0.54]], (0, 1.03, 0), X, 16)
    t.paint('cables', 'signal').pipe([(0.2, 1.03, 0.77), (0.2, 0.4, 1.0), (0.3, 0.05, 1.3), (0.7, 0.05, 1.7), (1.0, 0.05, 1.2)], 0.05, 5, seg=3)
    return t


def pipes():
    t = thing('pipes', 'Pipes', 1.6)
    for i, (x, y) in enumerate(((-0.72, 0.42), (0, 0.42), (0.72, 0.42), (-0.36, 1.03), (0.36, 1.03))):
        z = (i * 37 % 5) * 0.12 - 0.2
        t.paint('pipe stock', ('teal', 'iron', 'mustard', 'iron', 'teal')[i]).lathe([[0.27, -2.9], [0.34, -2.9], [0.34, -2.7], [0.3, -2.7], [0.3, 2.9], [0.24, 2.9], [0.24, -2.9]], (x, y, z), Z, 11)
    for z in (-1.7, 1.7):
        t.paint('crates', 'timber').cube((0, 0.07, z), (1.3, 0.07, 0.12))
        for s in (1, -1):
            t.metal('crate bands', K).cube((s * 1.17, 0.5, z), (0.06, 0.5, 0.08))
        t.metal('crate bands', 'brass').pipe([(-1.12, 0.6, z), (-0.62, 1.33, z), (0, 1.42, z), (0.62, 1.33, z), (1.12, 0.6, z)], 0.03, 4, seg=2)
    return t


def bench():
    """A bench under a lamp, with somebody's flask forgotten on it."""
    t = thing('bench', 'Bench', 3.6)
    for z in (-0.16, 0.02, 0.2):
        t.paint('crates', 'timber').cube((0, 0.46, z), (1.0, 0.03, 0.075))
    for y in (0.72, 0.92):
        t.paint('crates', 'timber').cube((0, y, -0.32 - (y - 0.7) * 0.2), (1.0, 0.075, 0.025), about(X, -10))
    for s in (1, -1):
        t.metal('crate bands', K).slab([[0.28, 0], [0.28, 0.44], [-0.24, 0.44], [-0.4, 1.0], [-0.46, 1.0], [-0.34, 0]], s * 0.8 - 0.04, s * 0.8 + 0.04, 'x', 0)
    t.metal('lamp posts', K).pipe([(1.35, 0, -0.2), (1.35, 2.6, -0.2), (1.3, 3.3, -0.1), (0.9, 3.45, 0.15), (0.65, 3.3, 0.25)], 0.055, 6, seg=3)
    t.metal('lamp posts', K).lathe([[0.2, 0], [0.18, 0.3], [0.09, 0.46], [0, 0.46]], (1.35, 0, -0.2), Y, 8)
    t.metal('lamp posts', 'brass').lathe([[0.24, 3.14], [0.2, 3.28], [0.06, 3.36], [0, 3.36]], (0.65, 0, 0.25), Y, 9)
    t.light('lamps', 'glow').lathe([[0, 3.04], [0.13, 3.08], [0.17, 3.16], [0, 3.17]], (0.65, 0, 0.25), Y, 8)
    t.paint('kegs', 'coral').lathe([[0.06, 0.49], [0.07, 0.7], [0.03, 0.76], [0.03, 0.8], [0, 0.8]], (-0.6, 0, 0.05), Y, 7)
    return t


def barrow():
    """A handcart full of ore, on two wheels."""
    t = thing('barrow', 'Barrow', 1.3)
    t.paint('barrows', 'mustard').loft([[[-0.42, 0.5, -0.62], [0.42, 0.5, -0.62], [0.42, 0.5, 0.42], [-0.42, 0.5, 0.42]], [[-0.62, 1.0, -0.86], [0.62, 1.0, -0.86], [0.62, 1.0, 0.7], [-0.62, 1.0, 0.7]]])
    for s in (1, -1):
        t.metal('wheels', K).lathe([[0, s * 0.62], [0.36, s * 0.62], [0.42, s * 0.67], [0.36, s * 0.74], [0, s * 0.74]][::s], (0, 0.42, 0), X, 13)
        t.metal('wheels', 'brass').lathe([[0.12, s * 0.74], [0.08, s * 0.8], [0, s * 0.8]][::s], (0, 0.42, 0), X, 7)
        t.metal('crate bands', K).pipe([(s * 0.4, 0.62, 0.6), (s * 0.42, 0.78, 1.2), (s * 0.42, 0.86, 1.5)], 0.035, 5, seg=2)
        t.metal('crate bands', K).bar((s * 0.36, 0.55, 0.5), (s * 0.36, 0.0, 0.75), 0.035, 0, 5)
    rng = np.random.default_rng(4)
    for i in range(9):
        t.metal('ore', ('coal', 'rust', 'copper')[i % 3]).block((rng.uniform(-0.4, 0.4), 1.0 + rng.uniform(0, 0.16), rng.uniform(-0.6, 0.45)), tuple(rng.uniform(0.11, 0.2, 3)), 0.05, about(unit(rng.normal(size=3)), rng.uniform(0, 180)))
    return t


def garden():
    """Mushrooms in a trough under a glass lid with a grow lamp: what a street has instead of a tree."""
    t = thing('garden', 'Garden', 2.5)
    t.paint('troughs', 'teal').loft([[[-1.3, 0, -0.42], [1.3, 0, -0.42], [1.3, 0, 0.42], [-1.3, 0, 0.42]], [[-1.46, 0.62, -0.56], [1.46, 0.62, -0.56], [1.46, 0.62, 0.56], [-1.46, 0.62, 0.56]]])
    t.metal('crate bands', K).cube((0, 0.62, 0), (1.52, 0.05, 0.62))
    t.metal('ore', 'bark').cube((0, 0.68, 0), (1.4, 0.03, 0.5))
    rng = np.random.default_rng(9)
    for i in range(9):
        x, z, h, r = -1.15 + i * 0.29, rng.uniform(-0.3, 0.3), rng.uniform(0.3, 1.05), rng.uniform(0.14, 0.3)
        t.paint('caps', 'bone').lathe([[0.06, 0.66], [0.04, 0.68 + h], [0, 0.68 + h]], (x, 0, z), Y, 6)
        t.paint('caps', ('coral', 'signal', 'mustard', 'plum')[i % 4]).lathe([[0, 0.66 + h], [r * 0.6, 0.64 + h], [r, 0.66 + h], [r * 0.75, 0.68 + h + r * 0.5], [0, 0.68 + h + r * 0.72]], (x, 0, z), Y, 9)
    for s in (1, -1):
        t.metal('lamp posts', K).pipe([(s * 1.42, 0.6, 0), (s * 1.42, 2.1, 0), (s * 1.2, 2.38, 0)], 0.04, 5, seg=2)
    t.metal('lamp posts', K).cube((0, 2.4, 0), (1.3, 0.06, 0.16))
    t.light('lamps', '#c98ad0').cube((0, 2.33, 0), (1.16, 0.02, 0.09))
    return t


def kiosk():
    """A stall that serves through a hatch: broth, by the smell of it."""
    t = thing('kiosk', 'Kiosk', 3.1)
    p = t.paint('kiosks', 'signal')
    p.loft([[[-1.1, 0.12, -0.8], [1.1, 0.12, -0.8], [1.1, 0.12, 0.7], [-1.1, 0.12, 0.7]], [[-1.2, 1.0, -0.86], [1.2, 1.0, -0.86], [1.2, 1.0, 0.78], [-1.2, 1.0, 0.78]]])
    t.metal('ore', 'bark').cube((0, 1.5, -0.72), (1.12, 0.55, 0.06))
    for s in (1, -1):
        p.cube((s * 1.12, 1.5, -0.1), (0.07, 0.55, 0.72))
    p.loft([[[-1.2, 2.0, -0.86], [1.2, 2.0, -0.86], [1.2, 2.0, 0.78], [-1.2, 2.0, 0.78]], [[-1.0, 2.5, -0.7], [1.0, 2.5, -0.7], [1.0, 2.5, 0.5], [-1.0, 2.5, 0.5]]])
    t.metal('crate bands', K).cube((0, 0.07, 0), (1.15, 0.08, 0.8)); t.metal('crate bands', 'brass').cube((0, 1.03, 0.86), (1.24, 0.04, 0.2))
    t.paint('awnings', 'cream').slab([[1.5, 1.86], [0.76, 2.12], [0.76, 2.06], [1.5, 1.8]], -1.2, 1.2, 'x', 0)
    for x in (-0.8, 0, 0.8):
        t.paint('awnings', 'signal').slab([[1.52, 1.87], [0.75, 2.14], [0.75, 2.08], [1.52, 1.8]], x - 0.2, x + 0.2, 'x', 0)
    t.light('lamps', 'glow').cube((0, 1.95, 0.1), (0.9, 0.03, 0.05))
    t.metal('pots', 'copper').lathe([[0, 1.07], [0.24, 1.07], [0.27, 1.2], [0.24, 1.4], [0.06, 1.44], [0, 1.44]], (-0.55, 0, 0.35), Y, 10)
    for x in (0.2, 0.45, 0.72):
        t.paint('kegs', 'bone').lathe([[0.06, 1.07], [0.09, 1.2], [0.075, 1.2], [0.05, 1.09], [0, 1.09]], (x, 0, 0.92), Y, 7)
    t.metal('lamp posts', K).pipe([(0.7, 2.4, -0.4), (0.7, 2.9, -0.4), (0.55, 3.05, -0.4)], 0.09, 7, seg=2)
    folk_ = (-0.1, 1.05, -0.1)
    t.paint('servers', 'bone').lathe([[0.0, 0], [0.3, 0.0], [0.34, 0.3], [0.2, 0.46], [0, 0.46]], folk_, Y, 9)
    t.paint('servers', 'coral').lathe([[0.0, 0.4], [0.2, 0.42], [0.22, 0.62], [0.13, 0.76], [0, 0.78]], folk_, Y, 9)
    t.metal('servers', K).cube((-0.1, 1.62, 0.1), (0.13, 0.05, 0.04))
    return t


def tank():
    """Water, or air, or beer: 4 m of it on four legs, with a tap a dwarf can reach."""
    t = thing('tank', 'Tank', 5.6)
    t.paint('tanks', 'coral').lathe([[0, 1.7], [0.9, 1.75], [1.35, 2.1], [1.4, 2.4], [1.4, 4.5], [1.2, 5.0], [0.5, 5.3], [0, 5.32]], (0, 0, 0), Y, 16)
    for y in (2.35, 3.4, 4.5):
        t.metal('keg hoops', K).lathe([[1.39, y - 0.06], [1.46, y], [1.39, y + 0.06]], (0, 0, 0), Y, 16)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        d = V(math.cos(a), 0, math.sin(a))
        t.metal('lamp posts', K).bar(d * 1.35, d * 1.1 + V(0, 2.1, 0), 0.09, 0, 6); t.metal('lamp posts', K).lathe([[0.24, 0], [0.2, 0.1], [0, 0.1]], d * 1.35, Y, 7)
    t.metal('pots', 'copper').pipe([(0, 1.75, 0), (0, 1.2, 0), (0.0, 1.0, 0.5), (0, 1.0, 0.95), (0, 0.72, 1.05)], 0.09, 7, seg=3)
    t.metal('keg hoops', 'signal').lathe([[0.03, 0], [0.16, 0.0], [0.16, 0.05], [0.03, 0.05]], (0, 1.12, 0.8), Y, 8)
    t.metal('ore', 'iron').cube((0, 0.05, 1.05), (0.4, 0.05, 0.3))
    t.metal('lamp posts', 'brass').lathe([[0.16, 5.3], [0.16, 5.55], [0.26, 5.6], [0, 5.66]], (0, 0, 0), Y, 9)
    t.ladder((1.52, 0.2, 0.0), (1.52, 5.0, 0.0), (1, 0, 0), 0.4, colour=K)
    return t


def fence():
    """A barrier with a lamp on each end, to keep dwarves out from under feet."""
    t = thing('fence', 'Barrier', 1.3)
    for y in (0.5, 0.92):
        for i in range(6):
            t.paint('barriers', 'signal' if i % 2 else 'cream').cube((-0.9 + i * 0.36, y, 0), (0.18, 0.11, 0.03))
    for s in (1, -1):
        t.metal('crate bands', K).cube((s * 0.86, 0.56, 0), (0.04, 0.56, 0.05)); t.metal('crate bands', K).cube((s * 0.86, 0.04, 0), (0.06, 0.04, 0.36))
        t.light('lamps', '#ff5a3c').lathe([[0.07, 1.12], [0.09, 1.2], [0.05, 1.28], [0, 1.29]], (s * 0.86, 0, 0), Y, 7)
    return t


ALL = [crates, kegs, cargo, reel, pipes, bench, barrow, garden, kiosk, tank, fence]


def pad():
    """Where a Skimmer comes down: a ring of paint on a low steel plate, with a lamp every two metres."""
    t = thing('pad', 'Landing Pad', 0.4)
    t.metal('plates', 'iron').lathe([[9.9, 0.0], [9.6, 0.07], [7.6, 0.07]], (0, 0, 0), Y, 30)
    t.paint('barriers', 'cream').lathe([[7.6, 0.07], [6.9, 0.07]], (0, 0, 0), Y, 30)
    t.metal('plates', 'iron').lathe([[6.9, 0.07], [0, 0.07]], (0, 0, 0), Y, 30)
    for s in (1, -1):
        t.paint('barriers', 'signal').cube((s * 1.5, 0.08, 0), (0.35, 0.012, 2.6))
        t.paint('barriers', 'signal').cube((0, 0.08, s * 4.4), (1.9, 0.012, 0.3))
    for i in range(10):
        a = i * math.tau / 10
        p = (math.sin(a) * 9.4, 0.0, math.cos(a) * 9.4)
        t.metal('crate bands', K).lathe([[0.17, 0], [0.15, 0.2], [0, 0.2]], p, Y, 7)
        t.light('lamps', '#7fd8e0').lathe([[0.09, 0.2], [0.11, 0.28], [0.06, 0.36], [0, 0.37]], p, Y, 7)
    return t


ALL.append(pad)


# ---------------------------------------------------------------- goods: each is one load, and the game lays them in piles (chain.js)
def log():
    """One bough from the crowns of Tallwood, trimmed: 22 m long and thicker than a dwarf is tall."""
    t = thing('log', 'Log', 2.1)
    from machines_wood import trunk_
    trunk_(t, 'base', (0, 1.0, -11), (0, 1.0, 11), 1.0, 91)
    return t


def boards():
    """What one log makes: four of these. Laid with laths between, so that the wind gets in."""
    t = thing('boards', 'Boards', 1.5)
    q = np.random.default_rng(7)
    for j in range(5):
        for i in range(4):
            t.paint('boards', ['#c09a68', '#b58c5a', '#caa674'][int(q.integers(3))]).cube((-0.84 + i * 0.56 + q.uniform(-0.03, 0.03), 0.22 + j * 0.27, q.uniform(-0.09, 0.09)), (0.265, 0.095, 3.0))
        for z in (-2.2, 0, 2.2):
            t.paint('laths', '#7d5f40').cube((0, 0.085 + j * 0.27, z), (1.16, 0.04, 0.07))
    return t


def pigs():
    """Iron as it comes out of the moulds: 5 t."""
    t = thing('pigs', 'Iron', 1.0)
    for j in range(3):
        for i in range(5 - j):
            for k in range(2 if j < 2 else 1):
                t.metal('pigs', 'iron' if (i + j + k) % 3 else 'dark iron').cube((-0.72 + i * 0.36 + j * 0.18, 0.14 + j * 0.27, (k - 0.5) * 1.05 if j < 2 else 0), (0.155, 0.12, 0.48), about(Z, 0))
    return t


def ore():
    """Ore as the trucks tip it: 10 t, with something that glitters in it."""
    t = thing('ore', 'Ore', 1.9)
    q = np.random.default_rng(5)
    t.metal('ore', '#564639').lathe([[0, 1.45], [0.7, 1.2], [1.5, 0.62], [2.3, 0.1], [2.45, -0.15]], (0, 0, 0), Y, 13)
    for i in range(30):
        a, r = q.uniform(0, math.tau), 2.35 * math.sqrt(q.random())
        s = q.uniform(0.16, 0.42)
        p = V(math.cos(a) * r, max(0.05, 1.5 - r * 0.62), math.sin(a) * r)
        t.metal('ore', '#6b5645' if i % 4 else '#a0664a').cube(p, (s, s * 0.8, s), about(unit(V(q.normal(), q.normal(), q.normal())), q.uniform(0, 180)))
    return t


def lifter():
    """What loads the boats: a frame with four fans that comes down over a stack, shuts its hooks and carries it off. Its hooks are at y = 0."""
    t = thing('lifter', 'Lifter', 3.2)
    t.paint('frames', 'cream').block((0, 1.75, 0), (0.75, 0.3, 1.5), 0.1)
    t.paint('noses', 'bottle').block((0, 1.85, 1.35), (0.55, 0.26, 0.5), 0.1)
    t.metal('spines', K).cube((0, 2.1, -0.2), (0.3, 0.12, 1.2))
    for sx in (1, -1):
        for z in (-1.75, 1.75):
            c = V(1.95 * sx, 2.0, z)
            t.metal('arms', K).bar(V(0.6 * sx, 1.8, z * 0.6), c, 0.11, 0.02, 6)
            t.paint('fan rings', 'signal').hoop(c, Y, 0.95, 0.09, 14, 5)
            t.metal('fan hubs', 'iron').bar(c - Y * 0.14, c + Y * 0.12, 0.16, 0.03, 8)
            for a in (20, 80, 140):
                t.metal('fan blades', 'iron').cube(c, (0.86, 0.02, 0.09), about(Y, a) @ about(X, 14))
            t.metal('hooks', K).pipe([V(0.7 * sx, 1.6, z * 0.6), V(1.22 * sx, 1.25, z * 0.6), V(1.26 * sx, 0.2, z * 0.6), V(1.0 * sx, 0.0, z * 0.6)], 0.07, 6)
    t.light('dim eyes', '#4f9db2', 'base', False).cube((0, 1.9, 1.86), (0.34, 0.05, 0.02))
    t.light('tail lights', 'signal', 'base', False).cube((0, 1.8, -1.52), (0.3, 0.05, 0.02))
    return t


ALL += [log, boards, pigs, ore, lifter]
