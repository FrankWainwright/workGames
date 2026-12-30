# The Long Mile: a freighter of 1,600 m that never lands. Five hulls on four hinges, so that it goes round a bend like a train; ten
# drums under its arms that carry it; a street down the middle between the stacks; tanks as big as a church; the wheelhouse hangs
# under the bow, because the ground is what they have to see; the crew lives in terraces over the engines. +z is forward, y = 0 is
# the street. What hangs down reaches to y = -78.
import math

import numpy as np
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

import folk
import homes
import organs
import tech
from castings import V, X, Y, Z, Forge, about, cast, curve, front, pockets, prism, place, rect, side, sink, unit
from machines_finds import disc, floor
from machines_sleeper import snake

L, D, K, C, R, O, M_, S, I = 'cream', 'slate blue', 'dark iron', 'copper', 'rust', 'signal', 'mustard', 'pale steel', 'iron'
BOX = ('teal', 'hull red', 'moss', 'sand', 'cream', 'slate blue', 'rust', 'mustard', 'teal', 'slate blue')
LONG, HALF = 320.0, 146.0


def girders(t, bone, c, holes=8, tail=0.0):
    """The two walls of a hull, 48 m high, with holes one could sail a boat through."""
    for s in (1, -1):
        p = Polygon([(-HALF + 6, -38), (HALF - 6, -38), (HALF, -30), (HALF, 4), (HALF - 5, 10), (-HALF + 5, 10), (-HALF, 4), (-HALF, -30)])
        w = 2 * HALF / holes
        cut = [Polygon([(-HALF + w * i + 5 + (4 if i % 2 else 0), -32), (-HALF + w * (i + 1) - 5 - (0 if i % 2 else 4), -32), (-HALF + w * (i + 1) - 5 - (4 if i % 2 else 0), -6), (-HALF + w * i + 5 + (0 if i % 2 else 4), -6)]).buffer(-1.6).buffer(1.6) for i in range(holes)]
        m = cast(p.difference(unary_union(cut)), 6.5, ((0, 0.4), (1.8, 0.8)), 10)
        f = (np.column_stack([Z, Y, -X]), V(50 * s, 0, c))
        lo = prism(rect(-200, -60, 200, -30), -30, 30)
        t.put(m - lo, f, D, bone, 'girders', 'hull', 26)
        t.put(m ^ lo, f, R, bone, 'girders', 'hull', 26)
        for i in range(holes):  # what is behind the holes
            z = c - HALF + w * (i + 0.5)
            t.metal('girder pipes', C if i % 3 == 0 else K, bone).bar((48 * s, -12 - (i % 3) * 5, z - w * 0.5), (48 * s, -12 - (i % 3) * 5, z + w * 0.5), 1.3 + (i % 2) * 0.6, 0, 10)
            if i % 2:
                t.metal('girder motors', I, bone).bar((50 * s, -26, z - 6), (50 * s, -26, z + 6), 4.4, 0.6, 16)
            else:
                t.metal('girder braces', K, bone).bar((50 * s, -32, z - w * 0.36), (50 * s, -6, z + w * 0.36), 1.1, 0, 8)
        t.tray('stripes', 'paint', O, bone).slab([[c - HALF + 8, 5.4], [c + HALF - 8, 5.4], [c + HALF - 8, 7.4], [c - HALF + 8, 7.4]], 56.5 * s - 0.1, 56.5 * s + 0.2 * s + 0.1, 'x')
        t.rail([(55.6 * s, 10, c - HALF + 6), (55.6 * s, 10, c + HALF - 6)], 1.1, bone, O, 6, 0.06)
        t.windows((56.9 * s, -2.4, c - 90), 40, 3.6, about(Y, 90 * s), bone)
        t.windows((56.9 * s, -2.4, c + 78), 52, 3.6, about(Y, 90 * s), bone)
        organs.stairs(t, (42.6 * s, 0, c + 40 * s), (42.6 * s, 10, c + 40 * s - 12), 1.6, bone, O, 0.4)


def street(t, bone, c, holes=(), tongue=(1, 1)):
    """The deck from wall to wall, with a tongue at each end that reaches the pin of the hinge."""
    p = box(-43.6, -HALF, 43.6, HALF)
    for k, s in zip((-1, 1), tongue):
        if s:
            p = p.union(box(-9, min(k * 140, k * 161), 9, max(k * 140, k * 161)))
    for h in holes:
        p = p.difference(h)
    from shapely.affinity import translate
    floor(t, translate(p, 0, c), -2.4, 0, I, 'decks', 'hull', bone)
    for z in np.arange(-HALF + 14, HALF, 29.2):
        if any(h.intersects(box(-40, z - 2, 40, z + 2)) for h in holes):
            continue
        t.metal('deck beams', K, bone).block((0, -5.4, c + z), (43.6, 3.0, 1.5), 0)
    for i, z in enumerate(np.arange(-HALF + 10, HALF, 34)):
        x = 6.2 * (1 if i % 2 else -1)
        if any(h.distance(Point(x, z)) < 1 for h in holes):
            continue
        t.metal('lamp posts', K, bone).bar((x, 0, c + z), (x, 5.4, c + z), 0.13, 0, 6)
        t.lamp((x, 5.4, c + z), V(-0.2 * np.sign(x), -1, 0), 0.34, 'glow', bone)


def stacks(t, bone, c, z0, z1, seed, most=5, bays=()):
    """Boxes of 24 by 8 by 8 m either side of the street, as high as they happen to be; only the ones that can be seen are made."""
    rng, H = np.random.default_rng(seed), {}
    rows = np.arange(z0 + 12.5, z1 - 12, 25.4)
    for s in (1, -1):
        for j, z in enumerate(rows):
            wave = 2.6 + 1.7 * math.sin(j * 0.9 + seed * 2.1 + s) + float(rng.uniform(-1, 1.3))
            for i in range(4):
                n = int(np.clip(round(wave + float(rng.uniform(-0.8, 0.8))), 0, most))
                if any(a < z < b for a, b in bays):
                    n = 0
                H[s, i, j] = n
    for (s, i, j), n in H.items():
        z, x = c + rows[j], (11.6 + i * 8.3) * s
        for k in range(n):
            hid = k < n - 1 and 0 < i < 3 and H.get((s, i, j - 1), 0) > k and H.get((s, i, j + 1), 0) > k and H[s, i - 1, j] > k and H[s, i + 1, j] > k
            if hid:
                continue
            colour = BOX[int(rng.integers(len(BOX)))]
            y = 0.3 + k * 8.15 + 4
            t.tray('freight', 'hull', colour, bone).cube((x, y, z), (4.0, 4.0, 12.3))
            if n - 1 == k or i in (0, 3):
                q = t.tray('box ribs', 'paint', colour, bone, True)
                for a in (-6.2, 0, 6.2):
                    q.cube((x, y, z + a), (4.1, 3.7, 0.28))
                if i in (0, 3) and (j + k) % 3 == 0:
                    f = -1 if i == 0 else 1
                    t.tray('box doors', 'paint', 'dark cream', bone, True).cube((x + 4.06 * f * s, y - 0.6, z + 5.4), (0.05, 1.4, 1.6))
    return H


def slung(t, bone, c, rows, seed):
    """More of them, that hang under the deck in straps."""
    rng = np.random.default_rng(seed)
    for z in rows:
        for x in (-29, -19.5, 19.5, 29) if rng.uniform() > 0.25 else (-24, 24):
            for k in range(int(rng.integers(1, 3))):
                y = -14.2 - k * 8.4
                t.tray('freight', 'hull', BOX[int(rng.integers(len(BOX)))], bone).cube((x, y, c + z), (4.0, 4.0, 12.3))
                for a in (-7, 7):
                    t.metal('straps', K, bone).cube((x, y + 0.2, c + z + a), (4.2, 4.3, 0.35))
            for a in (-7, 7):
                t.metal('straps', K, bone).bar((x, -2, c + z + a), (x, -10.4, c + z + a), 0.3, 0, 5)


def drum(t, bone, name, s, z):
    """One of the ten that carry it: a drum on an arm, with a fan in it and heat under it. It leans to steer."""
    a, q = V(56 * s, -14, z), V(100 * s, -34, z)
    for dz in (-9, 9):
        t.truss(a + Z * dz, q + V(-14 * s, 6, dz * 0.6), 5, 7, 0.7, 5, bone, colour=O, side=(0, 0, 1))
    t.metal('drum rams', S, bone).bar(a + V(0, -16, 0), q + V(-18 * s, -14, 0), 1.4, 0.2, 12)
    j = t.hinge(name, q, X, -24, 24, bone)
    # a wide mouth, a waist full of machinery, and a skirt that flares
    t.tray('drum mouths', 'hull', L, j).lathe([[19, 18], [19.6, 25], [22, 26.4], [24.4, 24], [24, 17], [20.6, 7], [18.6, 5], [18, 9], [19, 18]], q, Y, 32)
    t.tray('drum lips', 'hull', O, j).lathe([[24.5, 23.4], [25, 22.6], [24.9, 19], [24.2, 18]], q, Y, 32)
    t.tray('drums', 'hull', D, j).lathe([[18.6, 5.2], [18.6, 3], [15.6, 1], [15, -12], [15.6, -15], [17, -16], [17, -14], [15, 4]], q, Y, 24)
    t.tray('drum skirts', 'hull', K, j).lathe([[17.2, -15], [18, -16.4], [18.6, -26], [21, -38], [23.4, -43], [22.4, -43.4], [19.6, -38], [16.8, -26], [16, -15.4]], q, Y, 32)
    t.tray('drum hems', 'hull', C, j).lathe([[21.3, -37.4], [22, -37.8], [24.4, -43], [24, -44], [22.2, -43.6]], q, Y, 32)
    for k in range(12):
        d = about(Y, k * 30 + 15) @ X
        u = np.column_stack([np.cross(Y, d), Y, d])
        t.metal('drum ribs', O if k % 3 == 0 else I, j).block(q + d * 17.4 - Y * 5.6, (0.8, 10.4, 2.4), 0.3, u)
        if k % 2:
            t.metal('drum pumps', S if k % 4 == 1 else C, j).bar(q + (about(Y, k * 30) @ X) * 16.8 + Y * 1, q + (about(Y, k * 30) @ X) * 16.8 - Y * 12, 1.8, 0.4, 10)
    t.metal('drum rims', K, j).hoop(q + Y * 25, Y, 20.4, 0.8, 32, 6)
    t.light('dim burners', '#7fb7c4', j, False).hoop(q - Y * 41, Y, 20.2, 0.7, 32, 6).hoop(q - Y * 30, Y, 16.8, 0.4, 32, 5)
    t.metal('drum cores', I, j).lathe([[0, 20], [5, 18], [6, -20], [2, -34], [0, -36]], q, Y, 16)
    f = t.spin(name + ' fan', q + Y * 8, Y, 0.35, j)
    for k in range(6):
        d = about(Y, k * 60) @ X
        t.metal('blades', S, f).slab([[5, -2.4], [17.4, -3.4], [17.4, 2.6], [5, 2.4]], -0.3, 0.3, 'z', 0, rot=np.column_stack([d, unit(np.cross(Y, d) * 0.9 + Y * 0.42), np.cross(d, unit(np.cross(Y, d) * 0.9 + Y * 0.42))]), at=q + Y * 8)
    for k in range(3):
        d = about(Y, k * 120 + 30) @ X
        t.metal('stators', K, j).bar(q + d * 5 - Y * 14, q + d * 18.4 - Y * 14, 0.7, 0, 6)
    t.lamp(q + V(23.4 * s, 15, 0), V(s, 0.2, 0), 1.0, 'glow', j)


def gantry(t, bone, c, name, z, colour):
    """A crane that strides over the stacks, on rails along the tops of the walls."""
    g = t.slide(name, (0, 10, c + z), Z, -110, 110, bone)
    for s in (1, -1):
        for dz in (-11, 11):
            t.truss((50 * s, 13, c + z + dz), (46 * s, 66, c + z + dz * 0.45), 3.4, 3.4, 0.5, 7, g, colour=colour, side=(1, 0, 0))
            t.metal('gantry shoes', K, g).block((50 * s, 11.6, c + z + dz), (2.4, 1.5, 4), 0.3)
        t.metal('gantry ties', colour, g).bar((50 * s, 15, c + z - 11), (50 * s, 15, c + z + 11), 0.9, 0, 8)
    for dz in (-5, 5):
        t.truss((-58, 68, c + z + dz), (58, 68, c + z + dz), 3.4, 5, 0.5, 18, g, colour=colour, side=(0, 0, 1))
    tr = t.slide(name + ' trolley', (0, 71, c + z), X, -40, 40, g)
    t.metal('trolleys', K, tr).block((0, 71.6, c + z), (5, 1.4, 6.6), 0.3)
    tech.cab(t, tr, (0, 61.5, c + z + 9), (2.0, 1.7, 2.2), colour)
    t.metal('cab hangers', K, tr).bar((0, 63, c + z + 9), (0, 70.4, c + z + 6), 0.4, 0, 6)
    h = t.slide(name + ' hook', (0, 52, c + z), Y, -40, 8, tr)
    t.metal('spreaders', O, h).block((0, 52, c + z), (4.2, 0.6, 11), 0.1)
    for sx in (1, -1):
        for sz in (1, -1):
            t.rope(tr, (3.6 * sx, 70.4, c + z + 5.6 * sz), h, (3.6 * sx, 52.4, c + z + 9 * sz), 0.16)
    return g


def mile():
    t = Forge('mile', 'The Long Mile', 250, kind='machine', about='A freighter of 1,600 m that has never landed. Its street is longer than any street in Bellows, and its children have never stood on the ground', cut=30)
    # ---------------------------------------------------------------- the hulls and what joins them
    bones, at = {0: 'base'}, {}
    for i in (1, 2, -1, -2):
        n, up = ('fore' if i > 0 else 'aft') + f' {abs(i)}', bones[i - (1 if i > 0 else -1)]
        z = LONG * i - (LONG / 2) * (1 if i > 0 else -1)
        turn = t.hinge(n, (0, 0, z), Y, -34, 34, up)
        bones[i] = t.hinge(n + ' lift', (0, 0, z), X, -14, 14, turn)
        at[i] = z
        # the pin, a round floor over it, and four hoops of the bellows
        t.tray('pins', 'hull', K, up).lathe([[0, -44], [9, -44], [12, -38], [12, -6], [15, -3], [15, 0.05], [0, 0.05]], (0, 0, z), Y, 28)
        for k, b in ((-1, up), (1, bones[i])):
            k *= 1 if i > 0 else -1
            t.metal('yokes', O, b).block((0, -13, z + 13 * k), (10, 4, 9), 0.8).block((0, -33, z + 13 * k), (10, 4, 9), 0.8)
            t.metal('yoke bars', K, b).bar((9, -16, z + 20 * k), (44, -20, z + 24 * k), 2.6, 0.2, 12).bar((-9, -16, z + 20 * k), (-44, -20, z + 24 * k), 2.6, 0.2, 12)
            t.rail([(8.6, 0, z + 14 * k), (8.6, 0, z + 1 * k)], 1.1, b, O, 2, 0.05).rail([(-8.6, 0, z + 14 * k), (-8.6, 0, z + 1 * k)], 1.1, b, O, 2, 0.05)
        for s in (1, -1):
            f = 1 if i > 0 else -1
            for j, y in enumerate((-22, -26, -30)):  # cables sag from hull to hull; a ram could not follow so wide a bend
                t.rope(up, (14 * s + j * s, y, z - 20 * f), bones[i], (14 * s + j * s, y, z + 20 * f), 0.9 - j * 0.2, R if j == 1 else K, 6)
    b = bones
    shaft = box(-9, -9, 9, 9)
    tanks = [Point(0, z).buffer(38.5, quad_segs=16) for z in (-88, 0, 88)]
    street(t, b[0], 0, [shaft])
    street(t, b[1], LONG, [box(-34, -60, -12, -36), box(12, 44, 34, 68)])
    street(t, b[-1], -LONG, tanks)
    street(t, b[2], 2 * LONG, [box(-60, 62, 60, 200)], (1, 0))
    street(t, b[-2], -2 * LONG, [box(-60, -200, 60, -128)], (0, 1))
    for i in (0, 1, -1, -2):
        girders(t, b[i], LONG * i)
    # ---------------------------------------------------------------- cargo
    stacks(t, b[0], 0, -140, 140, 3, 5, bays=((-26, 26),))
    stacks(t, b[1], LONG, -140, 140, 7, 5, bays=((-66, -30), (38, 74)))
    stacks(t, b[2], 2 * LONG, -140, 40, 11, 3)
    stacks(t, b[-2], -2 * LONG, 50, 140, 13, 4)
    slung(t, b[0], 0, (-116, -86, -56, 52, 82, 112), 5)
    slung(t, b[1], LONG, (-110, -80, -8, 22, 98), 6)
    for z in (-88, 0, 88):  # three tanks, in rings
        c = V(0, -2, -LONG + z)
        t.tray('tanks', 'hull', 'hull red', b[-1]).ball(c, 36, 36, 20)
        for y, r in ((-3, 37.6), (9, 35.6), (-15, 35.0)):
            t.tray('tank rings', 'hull', O if y == -3 else K, b[-1]).lathe([[r - 2, y + 1.8], [r + 0.6, y + 1.6], [r + 0.6, y - 1.6], [r - 2, y - 1.8]], c, Y, 36)
        t.tray('tank caps', 'hull', K, b[-1]).lathe([[0, 39], [5, 39], [7, 36.4], [10, 34.6], [10, 33]], c, Y, 20).lathe([[0, -44], [6, -44], [9, -38], [12, -34], [12, -32]], c, Y, 20)
        for k in range(6):
            d = about(Y, 30 + k * 60) @ Z
            t.metal('tank pipes', S, b[-1]).pipe([c + (d * math.cos(a) + Y * math.sin(a)) * 36.7 for a in np.linspace(-1.2, 1.35, 9)], 0.5, 6)
        t.windows(c + V(0, 4, 36.4), 8, 2.4, np.eye(3), b[-1])
        t.ladder(c + V(27.4, 27.4, 0) * 0.98, c + V(6, 38.8, 0), unit(V(0.4, 1, 0)), 0.6, b[-1], 'brass', 0.45)
    gantry(t, b[1], LONG, 'gantry 1', -20, M_)
    gantry(t, b[0], 0, 'gantry 2', 70, O)
    n = 0
    for i, zs in ((-2, (-60, 70)), (-1, (-70, 100)), (0, (-110, 96)), (1, (-60, 108)), (2, (-110, -20))):
        for s, z in ((1, zs[0]), (-1, zs[1])):
            n += 1
            drum(t, b[i], f'drum {n}', s, LONG * i + z)
    # ---------------------------------------------------------------- the lift to the shore: a floor on four ropes under the middle
    for sx in (1, -1):
        for sz in (1, -1):
            t.truss((9.6 * sx, 0, 9.6 * sz), (8.4 * sx, 22, 8.4 * sz), 1.4, 1.4, 0.2, 7, b[0], colour=M_)
    t.metal('winches', K, b[0]).block((0, 23, 0), (10.4, 1.2, 10.4), 0.2).bar((-8, 26.4, 0), (8, 26.4, 0), 3.0, 0.3, 20)
    tech.motor(t, (0, 26.4, 7), X, 2.0, 2.4, b[0], 'iron')
    t.rail([(9.4, 0, 9.4), (9.4, 0, -9.4)], 1.1, b[0], O, 2, 0.05).rail([(-9.4, 0, 9.4), (-9.4, 0, -9.4)], 1.1, b[0], O, 2, 0.05)
    li = t.slide('shore lift', (0, 0, 0), Y, -420, 0, b[0])
    floor(t, box(-7.6, -7.6, 7.6, 7.6), -0.36, 0, M_, 'lift floors', 'paint', li)
    for q in (1, -1):  # a flap at both ends, to walk up
        t.metal('lift flaps', K, li).slab([[7.5, 0], [8.9, -0.36], [7.5, -0.36]], -7, 7, 'x', 0, rot=np.column_stack([Z * q, Y, X * -q]), at=(0, 0, 0))
    t.metal('lift frames', K, li).block((0, -0.2, 0), (7.7, 0.14, 7.7), 0)
    for s in (1, -1):
        t.rail([(7.3 * s, 0, -7.3), (7.3 * s, 0, 7.3)], 1.1, li, O, 2, 0.05)
        t.lamp((6.8 * s, 1.4, 6.8), V(0, -0.4, 1), 0.3, 'glow', li)
        for q in (1, -1):
            t.rope(b[0], (6.6 * s, 22, 6.6 * q), li, (7.2 * s, 0.2, 7.2 * q), 0.11)
    # ---------------------------------------------------------------- the bow: two arms that close, a blade between them, the wheelhouse below
    c, q = 2 * LONG, b[2]
    for s in (1, -1):
        t.put(snake([(50 * s, -14, c - HALF), (50 * s, -14, c - 60), (46 * s, -12, c + 20), (34 * s, -8, c + 84), (17 * s, -4, c + 132), (5 * s, -2, c + 156)], [(6.5, 24), (6.5, 24), (7.4, 25), (7, 23), (6, 19), (3, 11)], Y, 14, 3.4), front(), D, q, 'bow arms', 'hull', 26)
        t.put(snake([(52 * s, 7.4, c - HALF + 2), (52 * s, 7.4, c - 60), (48.6 * s, 9.4, c + 20), (36.4 * s, 12.4, c + 84), (18.6 * s, 13, c + 132), (6 * s, 9, c + 157)], [(5.4, 3)] * 5 + [(3, 2)], Y, 10, 3.4), front(), O, q, 'bow caps', 'hull', 26)
        for i in range(5):
            z = c - 110 + i * 42
            t.windows((58.4 * s - max(0, i - 3) * 7 * s, -4, z), 22, 3.4, about(Y, 90 * s - max(0, i - 3) * -10 * s), q) if i < 4 else None
    blade = curve([(-30, -4, 1), (30, -30), (120, -40), (196, -22, 1), (214, 2, 1), (186, 26), (130, 52), (74, 88), (52, 92, 1), (46, 66), (10, 22), (-30, 10, 1)])
    m = cast(blade, [(-30, 4.5), (60, 6), (214, 1.6)], ((0, 0.35), (3, 1)), 8)
    m = sink(m, pockets(blade.buffer(-4), [[(70, -60), (40, 100)], [(120, -60), (100, 100)], [(160, -60), (150, 100)]], 4.6, 1.8, 7), [(-30, 4.5), (60, 6), (214, 1.6)], 3, 0.9)
    t.put(m, (np.column_stack([Z, Y, -X]), V(0, 0, c)), L, q, 'blades', 'hull', 26)
    for i, (z, y) in enumerate(((78, 76), (104, 62), (132, 48))):
        t.lamp((0, y + 8 - i * 1.0, c + z + 6), V(0, 0.4, 1), 1.2, 'glow', q)
    floor(t, Polygon([(-43, c + 60), (43, c + 60), (33, c + 86), (16, c + 134), (4, c + 154), (-4, c + 154), (-16, c + 134), (-33, c + 86)]), -2.4, 0, I, 'decks', 'hull', q)
    t.truss((0, 4, c + 190), (0, 26, c + 330), 5, 5, 0.6, 18, q, colour=M_, side=(1, 0, 0), wide2=1.6, high2=1.6)  # what feels the way
    for i, z in enumerate((236, 276, 316)):
        for s in (1, -1):
            t.metal('whiskers', K, q).bar((0, 11 + i * 6.4, c + z), (s * (26 - i * 6), 16 + i * 6.4, c + z - 10), 0.35, 0, 6)
            t.light('red lamps', '#ff5a3c', q, False).ball((s * (26 - i * 6), 16 + i * 6.4, c + z - 10), 0.9, 8, 5)
    w = V(0, -62, c + 62)
    t.put(snake([w + V(0, 3, -34), w + V(0, 1, -20), w, w + V(0, 0, 18), w + V(0, 1, 25)], [(8, 6), (13, 9.6), (15, 11), (14.4, 10), (12.6, 8.6)], Y, 14, 3), front(), L, q, 'wheelhouses', 'hull', 26)
    t.put(snake([w + V(0, 9, -24), w + V(0, 11.6, -4), w + V(0, 11, 14), w + V(0, 9, 24)], [(6, 2.4), (9, 3.4), (9, 3), (7, 2)], Y, 12, 3), front(), O, q, 'wheelhouse roofs', 'hull', 26)
    for i in range(9):  # its front is glass, from the ceiling to under their feet
        a, a2 = [math.radians(-64 + k * 14.2) for k in (i, i + 1)]
        for y0, y1, r0, r1 in ((-7.4, -1, 11.4, 15.2), (-1, 6.4, 15.2, 13.6)):
            p = [w + V(math.sin(u) * r, y, 21 + math.cos(u) * r * 0.86) for u, r, y in ((a, r0, y0), (a2, r0, y0), (a2, r1, y1), (a, r1, y1))]
            nn = unit(np.cross(p[1] - p[0], p[3] - p[0]))
            t.tray('wheelhouse glass', 'pane' if i % 3 else 'glass', '#ffffff' if i % 3 == 0 else 'coal', q)._flat([(p if nn @ (p[0] - w - Z * 21) > 0 else p[::-1], nn if nn @ (p[0] - w - Z * 21) > 0 else -nn)])
            t.metal('mullions', K, q).bar(p[0], p[3], 0.3, 0, 5).bar(p[0], p[1], 0.26, 0, 5)
    t.light('dim strips', 'glow', q, False).hoop(w + V(0, 5.6, 18), Y, 9, 0.3, 20, 5)
    for s in (1, -1):
        t.windows(w + V(14.6 * s, 1.2, -2), 24, 3.2, about(Y, 90 * s), q)
        t.metal('hangers', K, q).bar(w + V(7 * s, 9, -12), (18 * s, -14, c + 30), 1.3, 0.1, 10).bar(w + V(7 * s, 9, 8), (16 * s, -14, c + 92), 1.3, 0.1, 10)
        t.lamp(w + V(6 * s, -9.6, 20), V(0, -0.8, 0.6), 1.5, 'glow', q)
    organs.climb(t, [w + V(0, 12.4, -10), (0, -22, c + 22)], 1.6, q, O)
    t.info['beam'] = dict(at=[0.0, float(w[1] - 12), float(w[2] + 10)], way=[0.0, -0.86, 0.5], bone=q)
    # ---------------------------------------------------------------- the stern: a town in terraces, two fins, four engines
    c, q = -2 * LONG, b[-2]
    for lv, (z0, z1, x) in enumerate(((-126, 30, 42), (-126, 2, 36), (-126, -30, 28))):
        y = 14 * lv
        if lv:
            floor(t, box(-x, c + z0, x, c + z1), y - 3, y, I, 'terraces', 'hull', q)
            t.rail([(-x, y, c + z1), (x, y, c + z1)], 1.1, q, O, 3, 0.05)
            for s in (1, -1):
                t.rail([(x * s, y, c + z1), (x * s, y, c + z0)], 1.1, q, O, 3, 0.05)
                for z in np.arange(z0 + 10, z1, 32):
                    t.metal('terrace posts', K, q).block(((x - 2) * s, y - 8, c + z), (0.9, 5.4, 0.9), 0)
                organs.stairs(t, (5 * s, y - 14, c + z1 + 11), (5 * s, y, c + z1 - 3), 1.8, q, O, 0.42)
        for j, z in enumerate(np.arange(z1 - 14, z0 + 6, -21)):
            for s in (1, -1):
                for xx in ((x - 9,) if x < 34 else (x - 9, x - 24)):
                    homes.block(t, q, (xx * s, y, c + z), (6.4, 5.2, 7.2), None, None, about(Y, -90 * s), seed=300 + lv * 40 + j * 5 + int(xx) + (s > 0), foot=0.4)
    fin = curve([(-150, 6, 1), (-60, 6, 1), (-96, 60), (-122, 122, 1), (-168, 146, 1), (-176, 120, 1), (-158, 60)])
    for s in (1, -1):
        m = sink(cast(fin, 3.6, ((0, 0.4), (2.6, 1)), 8), pockets(fin.buffer(-5), [[(-200, 50), (-50, 40)], [(-200, 90), (-50, 84)]], 4, 2, 6), 3.6, 2.6, 0.7)
        cut = prism(rect(-300, 100, 0, 300), -40, 40)
        f = (np.column_stack([Z, Y, -X]), V(51 * s, 0, c))
        t.put(m - cut, f, L, q, 'fins', 'hull', 26)
        t.put(m ^ cut, f, O, q, 'fins', 'hull', 26)
        t.number((55 * s, 78, c - 122), 18, '16', about(Y, 90 * s), False, q)
        t.light('red lamps', '#ff5a3c', q, False).ball((51 * s, 148, c - 168), 1.5, 10, 6)
        for y, r in ((-20, 21), (-60, 15)):
            e, x = V(0, 0, -1), (30 if y > -40 else 22) * s
            p = V(x, y, c - 128)
            t.tray('engines', 'hull', D, q).lathe([[r * 0.6, 34], [r * 0.96, 26], [r, 6], [r * 0.94, -8], [r * 0.6, -16], [0, -18]], p - Z * 16, e, 28)
            t.tray('bells', 'hull', C, q).lathe([[r * 0.56, 32], [r * 0.7, 44], [r * 0.92, 62], [r * 0.86, 62], [r * 0.6, 44], [r * 0.44, 32]], p - Z * 16, e, 28)
            for k in (0, 12, 24):
                t.metal('engine bands', K, q).hoop(p - Z * (16 + k), Z, r * 1.02, 0.8, 28, 6)
            t.light('dim bells', '#d8743a', q, False).hoop(p - Z * 62, Z, r * 0.62, 1.0, 24, 6)
            t.fire(p - Z * 64, (0, 0, -1), r * 0.5, q, 'azure', r * 4.6)
            t.metal('engine struts', K, q).bar(p + V(0, r * 0.8, 0), (x, -3, c - 110), 2.2, 0.2, 10).bar(p + V(0, r * 0.7, 20), (x + 8 * s, -3, c - 76), 1.8, 0.2, 10)
    t.truss((0, 28, c - 104), (0, 128, c - 110), 6, 6, 0.6, 16, q, colour=O, side=(1, 0, 0), wide2=2, high2=2)
    tech.dish(t, 'ear', q, (0, 129, c - 110), 9, 6)
    # ---------------------------------------------------------------- who works there
    for i, (bone, x, y, z) in enumerate(((b[0], 4, 0, 30), (b[0], -3, 0, 34), (b[0], -11, 0, 8), (b[1], 2, 0, 250), (b[1], -20, 0, 272), (b[1], 21, 0, 377), (b[2], 3, 0, 560), (b[2], -3, 0, 712), (b[-1], 41, 0, -320), (b[-1], 5, 0, -362), (b[-2], 3, 0, -560), (b[-2], -2, 14, -640), (b[-2], 3, 28, -676), (b[0], -52, 10, -60))):
        folk.figure(t, bone, (x, y, z), (i * 71) % 360, list(folk.SUITS)[i % len(folk.SUITS)], ('hard', 'lamp', 'coat')[i % 3])
    t.info['smokes'] = [[-20.0, 44.0, float(c - 60), q, 2.0], [18.0, 44.0, float(c - 84), q, 2.4], [30.0, 28.0, float(c - 20), q, 1.6]]
    t.seat('street', (0, 0.05, 40), b[0])
    t.seat('bow', (0, 0.05, 2 * LONG + 40), b[2])
    t.seat('old town', (0, 28.05, -2 * LONG - 36), b[-2])
    t.seat('tanks', (41, 0.05, -LONG + 10), b[-1])
    t.seat('shore lift', (0, 0.05, 2), li)
    organs.dress(t, 34, 6, names=('girders', 'bow arms', 'fins'), walls=0.95, big=2.2)
    return t


ALL = [mile]
