# The inside of the Burrow: the room somebody has lived in for years. The game draws it only from close by (home-look.js), in the place of
# the truck it belongs to, so everything here is in the metres of burrow() and stands inside shell() of machines_home.py.
#
# What there is, going round from the door (right side, z 0.4): coats and boots, the crank of the roof, the way into the cab, the bench under the
# rungs that lead to the loft, the table under the long window, the second bench with the radio on its back, the bed across the end, the
# stove with its flue, the kitchen, and the door again. Everything has a use, a place, and somebody who can reach it: a dwarf is 1.42 m
# tall, sees from 1.12 m and reaches 1.7 m, so nothing one works is higher than y 3.45.
#
# What moves is a joint: doors, drawers, curtains, lamps on their hooks. What is only there at times is a `load`: the light in a lamp, the fire,
# the tea, a keepsake for every part that was delivered. `bulbs` says where light comes from and which switch it hangs on, `pictures`
# where the game puts what it draws itself (the map on the table, the cards on the board), and home.js knows what one can do where.
#
# Materials of its own (the HOME part of look.js): wood (which way the grain goes, how wide a board is), weave (which pattern), rug, ember.
import math

import numpy as np

from castings import Forge, Point, V, X, Y, Z, about, brick, cast, curve, front, line, mirrored, place, plan, prism, rect, rounded, side, skin, tube, turn, union, unit
from machines_home import DOOR, FLUE, FLOOR, LONG, PASSAGE, POP, SMALL, holes_of_house, shell, shoulder_at, shut, wall_at, windows_of_house
from rigged import Crisp, rigid

F = FLOOR + 0.02  # what one walks on
TIMBER, DARK, PALE, CREAM, GREEN, RUST, OCHRE, BLUE, PLUM = '#8d6642', '#5f432d', '#a98457', '#d2c5a2', '#4d6a55', '#94503a', '#bb8f42', '#4b6679', '#6d4a5c'
KINDS = {'plain': 0.0, 'stripe': 0.2, 'plaid': 0.4, 'quilt': 0.6, 'knit': 0.8, 'tile': 1.0}


class Grain(Crisp):
    """A tray whose corners all carry the same two numbers for the shader."""
    code = (0.0, 0.0)

    def _add(self, P, N, T, colour=None, both=False, UV=None):
        return super()._add(P, N, T, colour, both, np.tile(np.asarray(self.code, float), (len(P), 1)) if UV is None else UV)


class Room(Forge):
    def stuff(self, mat, name, colour, u=0.0, v=0.0, bone='base', fine=False):
        s = Grain(name, mat, self.k.get(colour, colour), rigid(bone))
        s.fine, s.cell, s.code = fine, None, (u, v)
        self.parts.append(s)
        return s

    def wood(self, name, colour=TIMBER, along='z', board=0.0, bone='base', fine=False):
        """along: the way of the grain. board: how wide its boards are, in metres; 0: one piece."""
        return self.stuff('wood', name, colour, {'x': 0.0, 'y': 0.5, 'z': 1.0}[along], board / 0.5, bone, fine)

    def weave(self, name, colour, kind='plain', second=0.0, bone='base', fine=False):
        """second: the other colour of the pattern, 0 cream, 0.5 a darker one, 1 orange."""
        return self.stuff('weave', name, colour, KINDS[kind], second, bone, fine)

    def lay(self, tray, solid, frame=None, crease=32):
        P, N, T = skin(solid, crease)
        M, at = frame or front()
        tray._add(P @ M.T + at, N @ M.T, T)
        return tray

    def lit(self, name, group, bone='base'):
        """The light in a lamp, which is there while its switch is on."""
        return self.load(name, (0, 3, 0), group, bone)

    def bulb(self, group, at, r, power, colour, bone='base'):
        self.info['bulbs'].append([group, *[round(float(v), 3) for v in at], r, power, *colour, bone])

    def picture(self, name, at, u, v, bone='base'):
        """A flat place for something the game draws: its middle, and the ways to its right and its upper edge."""
        self.info['pictures'].append([name, *[round(float(k), 4) for q in (at, u, v) for k in q], bone])


def wave(x0, x1, n, deep, thick=0.007, seed=0.0):
    """The outline of a curtain from above: folds from x0 to x1."""
    x = np.linspace(x0, x1, n * 8 + 1)
    y = np.sin(np.linspace(0, n * math.tau, len(x)) + seed) * deep
    return [(a, b + thick) for a, b in zip(x, y)] + [(a, b - thick) for a, b in zip(x[::-1], y[::-1])]


def lining(t):
    """Floor, boards on the walls and the ceiling, and the bows that hold them."""
    holes = holes_of_house(0.004)
    inner, way = shell(0.10), place(prism(PASSAGE, 0.6, 1.2), front())
    skin_ = shell(0.072) - inner - holes - way
    box = lambda x0, x1, y0, y1, z0, z1: brick(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), ((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2))
    t.lay(t.wood('wainscots', GREEN, 'y', 0.115), skin_ ^ box(-2, 2, 1.5, 2.5, -4, 1.0), crease=20)
    up = skin_ ^ box(-2, 2, 2.5, 3.42, -4, 4)
    t.lay(t.wood('wall boards', CREAM, 'z', 0.15), up ^ box(-2, 2, 2, 4, -2.7, 0.9), crease=20)
    t.lay(t.wood('wall boards', CREAM, 'x', 0.15), up - box(-2, 2, 2, 4, -2.7, 0.9), crease=20)
    t.lay(t.wood('ceilings', CREAM, 'z', 0.15), skin_ ^ box(-2, 2, 3.42, 5, -4, 4), crease=20)
    rest = box(-0.9, 2, 1.5, 5, -4, 0.96) + box(-2, 2, 1.5, 5, -4, -0.05)
    cut = inner - holes_of_house(0.06) - way.scale((1.2, 1.02, 1))
    dado = (cut - shell(0.128)) ^ box(-2, 2, 2.485, 2.53, -4, 0.99)
    skirt = (cut - shell(0.124)) ^ box(-2, 2, 1.7, 1.83, -4, 0.99)
    t.lay(t.wood('rails', TIMBER, 'z'), dado ^ rest, crease=20)
    t.lay(t.wood('rails', DARK, 'z'), skirt ^ rest, crease=20)
    for z in (-1.36, -0.05):
        t.lay(t.wood('bows', TIMBER, 'y'), (cut - shell(0.14)) ^ box(-2, 2, 2.53, 4.4, z - 0.03, z + 0.03), crease=20)
    # the floor: boards, a hatch in them, and a rug
    fl = t.wood('floor', '#7d5a3c', 'z', 0.13)
    fl.cube((0, FLOOR, -1.14), (1.29, 0.02, 2.12))
    t.wood('sills', DARK, 'x').cube((0, F + 0.035, 1.02), (0.42, 0.045, 0.1))
    q = [(-0.42, -1.72), (0.42, -1.72), (0.42, 0.42), (-0.42, 0.42)]
    n = 12
    rug = t.stuff('rug', 'rugs', RUST)
    P = np.array([[x, F + 0.012, z] for z in np.linspace(q[0][1], q[2][1], n + 1) for x in np.linspace(q[0][0], q[1][0], 5)])
    uv = np.array([[i / 4, j / n] for j in range(n + 1) for i in range(5)])
    P[:, 1] += 0.004 * np.sin(P[:, 0] * 9 + P[:, 2] * 5)  # it has been walked on
    T = [k for j in range(n) for i in range(4) for a in [j * 5 + i] for k in ([a, a + 5, a + 6], [a, a + 6, a + 1])]
    rug._add(P, np.tile([0, 1, 0], (len(P), 1)), T, None, False, uv)
    fr = t.weave('rug fringes', CREAM, fine=True)
    for z, s in ((q[0][1], -1), (q[2][1], 1)):
        for i in range(22):
            x = -0.41 + i * 0.039
            fr.cube((x, F + 0.006, z + 0.024 * s), (0.006, 0.004, 0.026), turn(0, (i * 37 % 17) - 8, 0))
    # the frame of the roof hatch, and a beam across it for the lantern
    ring = prism(POP.buffer(0.03, join_style='mitre') - POP.buffer(-0.05, join_style='mitre'), 4.27, 4.41)
    t.lay(t.wood('hatch frames', TIMBER, 'z'), place(ring, plan()), crease=20)
    t.wood('beams', DARK, 'x').cube((0, 4.31, -0.72), (0.84, 0.045, 0.05))
    # casings round the windows, on the inside
    for p, f in windows_of_house():
        t.lay(t.wood('casings', TIMBER, 'z' if p is not SMALL else 'y'), prism(p.buffer(0.055, join_style='mitre') - p.buffer(-0.012, join_style='mitre'), -0.135, -0.06), f, crease=20)
    M, a = wall_at(-1, 0.42, 2.72)
    b = t.hinge('house door', M @ V(-0.44, 0, 0) + a, Y, 0, 115)  # the same as the door of the truck: this is what hangs on its inside
    lite = shut([(-0.24, 0.1), (0.24, 0.1), (0.24, 0.48), (0.14, 0.58), (-0.24, 0.58)])
    t.lay(t.wood('door linings', GREEN, 'y', 0.11, b), prism(DOOR.buffer(-0.02, join_style='mitre') - lite.buffer(0.035, join_style='mitre'), -0.075, -0.05), (M, a), crease=20)
    t.metal('door latches', 'brass', b, True).block(a + M @ V(0.35, -0.13, -0.09), (0.03, 0.06, 0.014), 0.01, M).bar(a + M @ V(0.35, -0.1, -0.1), a + M @ V(0.24, -0.1, -0.12), 0.012, 0.003, 7)
    tw = t.weave('towels', CREAM, 'stripe', 1.0, b)
    tw.block(a + M @ V(-0.1, -0.3, -0.105), (0.13, 0.2, 0.014), 0.012, M)
    t.metal('towel rails', 'brass', b, True).bar(a + M @ V(-0.27, -0.09, -0.11), a + M @ V(0.07, -0.09, -0.11), 0.009, 0.002, 6).bar(a + M @ V(-0.25, -0.09, -0.11), a + M @ V(-0.25, -0.09, -0.06), 0.008, 0, 5).bar(a + M @ V(0.05, -0.09, -0.11), a + M @ V(0.05, -0.09, -0.06), 0.008, 0, 5)


def books(t, x0, x1, y, z, deep=0.09, high=0.17, seed=1, way='x', lean=True):
    """A row of books that stands on y, backs towards +z (way x) or towards -x (way z)."""
    r = np.random.default_rng(seed)
    x, cols = x0, (RUST, BLUE, OCHRE, GREEN, PLUM, '#7a3b34', '#3c4a57', CREAM)
    s, g = t.weave('books', RUST, 'plain'), t.metal('book bands', 'brass', fine=True)
    while x < x1 - 0.02:
        w = min(r.uniform(0.011, 0.024), (x1 - x) / 2)
        h, d = high * r.uniform(0.72, 1) / 2, deep * r.uniform(0.8, 1) / 2
        c = cols[int(r.integers(len(cols)))]
        tilt = 10 if lean and r.random() < 0.09 else 0
        at = V(x + w, y + h, z - (deep / 2 - d)) if way == 'x' else V(z + (deep / 2 - d), y + h, x + w)
        half = (w * 0.94, h, d) if way == 'x' else (d, h, w * 0.94)
        s.cube(at, half, turn(0, 0, tilt) if way == 'x' else turn(tilt, 0, 0), colour=c)
        if r.random() < 0.55:
            o = V(0, h * 0.55, d) if way == 'x' else V(-d, h * 0.55, 0)
            g.cube(at + o, (w * 0.8, 0.005, 0.002) if way == 'x' else (0.002, 0.005, w * 0.8))
        x += w * 2 + (0.012 if tilt else 0)


def mug(t, c, colour=CREAM, bone='base', yaw=0.0, s=1.0, name='mugs'):
    c = np.asarray(c, float)
    t.paint(name, colour, bone).lathe([[0, 0], [0.036 * s, 0], [0.04 * s, 0.085 * s], [0.033 * s, 0.085 * s], [0.031 * s, 0.016 * s], [0, 0.016 * s]], c, Y, 14)
    d = about(Y, yaw) @ V(1, 0, 0)
    t.paint(name, colour, bone, True).hoop(c + d * 0.046 * s + V(0, 0.045 * s, 0), about(Y, yaw) @ Z, 0.022 * s, 0.006 * s, 10, 5)


def jar(t, c, r, h, colour, lid='brass', bone='base'):
    c = np.asarray(c, float)
    t.paint('jars', colour, bone).bar(c, c + V(0, h, 0), r, r * 0.16, 10)
    t.metal('jar lids', lid, bone, True).bar(c + V(0, h, 0), c + V(0, h + r * 0.4, 0), r * 0.92, 0.002, 10)


def plant(t, c, kind, s=1.0, pot=RUST):
    c, r = np.asarray(c, float), np.random.default_rng(int(abs(c[2] * 100) + abs(c[0] * 31)))
    t.paint('pots', pot).lathe([[0, 0], [0.042 * s, 0], [0.056 * s, 0.075 * s], [0.062 * s, 0.075 * s], [0.062 * s, 0.09 * s], [0.05 * s, 0.09 * s], [0.048 * s, 0.078 * s], [0, 0.078 * s]], c, Y, 12)
    top = c + V(0, 0.08 * s, 0)
    q = t.paint('leaves', '#5d7a4a') if kind != 'caps' else None
    if kind == 'spikes':
        for i in range(11):
            a, l = i * 2.4, s * r.uniform(0.1, 0.17)
            d = unit(V(math.cos(a) * (0.35 + i * 0.05), 1, math.sin(a) * (0.35 + i * 0.05)))
            q.sweep([[*top, 0.014 * s, 0.004 * s], [*(top + d * l * 0.6), 0.012 * s, 0.004 * s], [*(top + d * l + V(0, -0.01, 0)), 0.001, 0.001]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], unit(np.cross(d, Y)), curve=False, caps=False)
    elif kind == 'trails':
        for i in range(8):
            a = i * 0.785 + 0.3
            d = V(math.cos(a), 0, math.sin(a))
            pts = [top, top + d * 0.05 * s + V(0, 0.04 * s, 0), top + d * 0.09 * s + V(0, -0.02 * s, 0), top + d * 0.1 * s + V(0, -r.uniform(0.08, 0.17) * s, 0)]
            t.paint('stems', '#4d6640', fine=True).pipe(pts, 0.003 * s, 4, seg=3)
            for k, p in enumerate(line3(pts, 6)[1:]):
                q.block(p, (0.014 * s, 0.004 * s, 0.018 * s), 0.004 * s, turn(20, i * 47 + k * 60, 20), colour='#6d8a50' if k % 2 else None, seg=1)
    else:  # caps that glow a little: they come from the pit
        for i, (x, z, h, w) in enumerate(((0, 0, 0.11, 0.038), (0.028, 0.012, 0.07, 0.027), (-0.024, 0.02, 0.055, 0.022))):
            p = top + V(x, 0, z) * s
            t.paint('stems', CREAM, fine=True).bar(p - V(0, 0.01, 0), p + V(0, h * s, 0), 0.008 * s, 0, 6)
            t.light('dim caps', '#c77fb4').lathe([[0.01 * s, -0.004], [w * s, 0], [w * 0.8 * s, w * 0.55 * s], [w * 0.35 * s, w * 0.9 * s], [0, w * 0.95 * s]], p + V(0, h * s, 0), Y, 10, soft=80)


def line3(pts, n):
    p = np.array(pts, float)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    return np.column_stack([np.interp(np.linspace(0, d[-1], n), d, p[:, k]) for k in range(3)])


def fairy(t, a, b, n, sag, bone, off, seed=0):
    """Small bulbs on a wire between two nails; `bone` is the light in them."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    pts = [a + (b - a) * k + V(0, -sag * 4 * k * (1 - k), 0) for k in np.linspace(0, 1, 9)]
    t.tray('wires', 'rubber', '#4a4038', 'base', True).pipe(pts, 0.0035, 4, seg=2)
    for i, p in enumerate(line3(pts, n * 2 + 1)[1::2]):
        p = p + np.asarray(off, float)
        t.metal('sockets', 'brass', fine=True).bar(p + V(0, 0.014, 0), p + V(0, 0.032, 0), 0.007, 0, 5)
        t.paint('bulbs off', '#b9ab88', fine=True).ball(p, 0.0115, 6, 4)
        t.light('dim fairy', ('#ffc56b', '#ff9a4a', '#ffd98f', '#e8b06a')[(i + seed) % 4], bone).ball(p, 0.0135, 7, 5)


def bed(t):
    """Across the end, behind an arch with a curtain: drawers under it, books at its head."""
    z0 = -2.04
    body = [(0, 1.6), (1.2, 1.6), (1.36, 1.86), (1.41, 3.3), (1.41, 3.42), (1.0, 4.4), (0, 4.4)]
    hole = rounded(shut(mirrored([(0, 1.5), (1.13, 1.5), (1.17, 2.4), (1.17, 3.72), (1.0, 3.95), (0, 4.02)])), 0.12, 0)
    arch = prism(shut(mirrored(body)).difference(hole), z0 - 0.035, z0 + 0.035) ^ shell(0.09)
    t.lay(t.wood('arches', TIMBER, 'y'), arch ^ brick((0, 2.6, z0), (2, 1.05, 1)), crease=20)
    t.lay(t.wood('arches', TIMBER, 'x'), arch ^ brick((0, 4.15, z0), (2, 0.5, 1)), crease=20)
    # the bed: a box with two drawers, a mattress, a quilt that somebody has slept under
    t.wood('bed boxes', DARK, 'x').cube((0.27, F + 0.025, -2.62), (1.05, 0.025, 0.52)).cube((0.27, F + 0.44, -2.6), (1.07, 0.025, 0.52)).cube((0.27, F + 0.24, -2.1), (0.02, 0.19, 0.03)).cube((-0.77, F + 0.24, -2.1), (0.03, 0.22, 0.03)).cube((1.3, F + 0.24, -2.1), (0.05, 0.22, 0.03))
    for n, x in (('drawer left', 0.785), ('drawer right', -0.245)):
        b = t.slide(n, (x, F + 0.24, -2.1), Z, 0, 0.42)
        t.wood('drawers', TIMBER, 'x', bone=b).block((x, F + 0.24, -2.085), (0.485, 0.178, 0.018), 0.012)
        w = t.wood('drawer boxes', PALE, 'z', bone=b)
        w.cube((x, F + 0.09, -2.34), (0.46, 0.008, 0.24)).cube((x - 0.46, F + 0.2, -2.34), (0.008, 0.115, 0.24)).cube((x + 0.46, F + 0.2, -2.34), (0.008, 0.115, 0.24)).cube((x, F + 0.2, -2.58), (0.46, 0.115, 0.008))
        for s in (-0.2, 0.2):
            t.metal('knobs', 'brass', b, True).lathe([[0.012, 0], [0.01, 0.014], [0.022, 0.024], [0.016, 0.036], [0, 0.038]], (x + s, F + 0.24, -2.067), Z, 10)
    b = 'drawer left'
    for i, (x, c, k) in enumerate(((0.5, RUST, 'knit'), (0.73, CREAM, 'stripe'), (0.98, GREEN, 'plaid'))):
        t.weave('folded things', c, k, 0.0, b).block((x, F + 0.16 + 0.02 * (i % 2), -2.34), (0.1, 0.06 + 0.02 * (i % 2), 0.17), 0.03)
    b = 'drawer right'
    t.metal('tools', 'pale steel', b).bar((-0.55, F + 0.12, -2.45), (-0.2, F + 0.12, -2.42), 0.014, 0.003, 7).hoop((-0.6, F + 0.115, -2.45), Y, 0.04, 0.012, 12, 6).bar((-0.5, F + 0.12, -2.3), (0.05, F + 0.12, -2.24), 0.011, 0.003, 7)
    t.wood('tool handles', RUST, 'x', bone=b).bar((-0.15, F + 0.125, -2.33), (0.08, F + 0.125, -2.31), 0.02, 0.005, 8)
    t.metal('tins', 'dark mustard', b).block((0.04, F + 0.14, -2.45), (0.08, 0.05, 0.06), 0.012)
    plan_ = shut([(-0.78, -3.13), (0.93, -3.13), (1.31, -2.64), (1.32, -2.1), (-0.78, -2.1)])
    top = F + 0.62
    t.lay(t.weave('mattresses', CREAM, 'stripe', 0.5), cast(plan_, 0.08, ((0, 0.55), (0.015, 0.85), (0.05, 1.0))), plan((0, F + 0.54, 0)))
    rng = np.random.default_rng(4)
    bump = [(rng.uniform(-0.2, 1.3), rng.uniform(-3.1, -2.1), rng.uniform(0.08, 0.2), rng.uniform(-0.02, 0.05)) for _ in range(26)]

    def soft(x, y):
        h = np.full(len(x), 0.065) + 0.05 * np.exp(-((y + 2.62) ** 2) / 0.05) * np.clip((x + 0.1) * 3, 0, 1) * np.clip((1.25 - x) * 3, 0.3, 1)
        for a, b_, r, k in bump:
            h += k * 0.7 * np.exp(-((x - a) ** 2 + (y - b_) ** 2) / r**2)
        return h

    q = shut([(-0.3, -3.1), (0.92, -3.1), (1.29, -2.63), (1.3, -2.075), (-0.16, -2.075)])
    t.lay(t.weave('quilts', RUST, 'quilt'), cast(q, soft, ((0, 0.25), (0.02, 0.7), (0.06, 1.0)), step=0.085, low=0.02), plan((0, top - 0.01, 0)), crease=60)
    # it hangs over the edge, and its top is turned back
    P = [[x, top + 0.03 - d, -2.075 + 0.018 * math.sin(x * 11 + d * 7) * (d * 5) + (0.03 if d > 0 else 0)] for d in (0.0, 0.07, 0.15, 0.23) for x in np.linspace(-0.16, 1.3, 16)]
    T = [k for j in range(3) for i in range(15) for a in [j * 16 + i] for k in ([a, a + 16, a + 17], [a, a + 17, a + 1])]
    t.weave('quilts', RUST, 'quilt')._add(np.array(P), np.tile([0, 0.1, 1], (len(P), 1)), T)
    t.weave('sheets', CREAM, 'plain').sweep([[-0.3, top + 0.055, -3.06, 0.09, 0.022], [-0.28, top + 0.075, -2.7, 0.1, 0.028], [-0.22, top + 0.07, -2.35, 0.1, 0.028], [-0.17, top + 0.04, -2.085, 0.09, 0.022]], None, X, 10)
    t.weave('pillows', CREAM, 'plain').block((-0.56, top + 0.075, -2.78), (0.17, 0.075, 0.28), 0.07, turn(0, 4, -8), seg=4)
    t.weave('pillows', OCHRE, 'knit').block((-0.5, top + 0.13, -2.36), (0.15, 0.06, 0.17), 0.055, turn(6, -18, -26), seg=4)
    # the head: a chest with books that can be reached from the bed and from the room
    head = shut([(-0.8, -3.12), (-0.96, -3.12), (-1.32, -2.64), (-1.33, -2.1), (-0.8, -2.1)])
    for y in (F + 0.02, F + 0.4, F + 0.84):
        t.lay(t.wood('headboards', TIMBER, 'x'), prism(head, y - 0.018, y + 0.018), plan())
    t.wood('headboards', TIMBER, 'y').cube((-0.8, F + 0.43, -2.6), (0.016, 0.42, 0.5)).cube((-1.31, F + 0.43, -2.13), (0.02, 0.42, 0.03))
    t.wood('headboards', DARK, 'y').cube((-1.05, F + 0.43, -2.4), (0.26, 0.4, 0.012))
    books(t, -1.27, -0.86, F + 0.038, -2.2, 0.15, 0.27, 5)
    books(t, -1.27, -1.02, F + 0.418, -2.2, 0.14, 0.24, 8)
    t.weave('blankets', BLUE, 'knit').block((-0.92, F + 0.47, -2.24), (0.09, 0.05, 0.1), 0.035).block((-0.92, F + 0.56, -2.24), (0.085, 0.04, 0.095), 0.03, colour=PLUM)
    y = F + 0.858
    # on it: something to read, spectacles, water, and a lamp on a neck
    t.weave('books', PLUM).cube((-0.95, y + 0.012, -2.42), (0.085, 0.012, 0.06), turn(0, 24, 0))
    t.paint('pages', CREAM, fine=True).cube((-0.95, y + 0.013, -2.42), (0.082, 0.008, 0.063), turn(0, 24, 0))
    t.metal('spectacles', 'brass', fine=True).hoop((-0.97, y + 0.03, -2.42), Y, 0.02, 0.003, 12, 4).hoop((-0.925, y + 0.03, -2.4), Y, 0.02, 0.003, 12, 4)
    mug(t, (-0.9, y, -2.24), BLUE, yaw=200)
    c = V(-1.12, y, -2.8)
    t.metal('lamp feet', 'brass').lathe([[0, 0], [0.055, 0], [0.05, 0.015], [0.012, 0.024], [0, 0.024]], c, Y, 14).pipe([c + V(0, 0.02, 0), c + V(0.0, 0.2, 0), c + V(0.05, 0.3, 0.02), c + V(0.14, 0.32, 0.04), c + V(0.19, 0.27, 0.05)], 0.007, 6)
    way, h = unit(V(0.45, -0.85, 0.12)), c + V(0.19, 0.27, 0.05)
    t.paint('lamp shades', GREEN).lathe([[0.012, -0.01], [0.022, 0.01], [0.062, 0.085], [0.056, 0.085], [0.016, 0.014]], h, way, 14)
    t.light('dim bulbs', '#ffd08a', t.lit('reading lit', 'reading')).ball(h + way * 0.05, 0.022, 8, 6)
    t.bulb('reading', h + way * 0.1, 1.9, 0.85, (1.0, 0.74, 0.42))
    # on the wall at the back: a board for the cards, a shelf over it
    t.wood('board frames', DARK, 'x').rim((0, 2.98, -3.115), (0.66, 0.29, 0.016), 0.028, 0.02)
    t.weave('cork', '#a9825a', 'plain').cube((0, 2.98, -3.125), (0.64, 0.27, 0.006))
    t.picture('cards', (0, 2.98, -3.112), (0.62, 0, 0), (0, 0.25, 0))
    t.wood('shelves', TIMBER, 'x').cube((0, 3.43, -3.03), (0.93, 0.014, 0.1)).cube((-0.7, 3.37, -3.1), (0.014, 0.05, 0.03)).cube((0.7, 3.37, -3.1), (0.014, 0.05, 0.03))
    t.metal('shelf rails', 'brass', fine=True).bar((-0.92, 3.49, -2.94), (0.92, 3.49, -2.94), 0.006, 0, 5)
    for x in (-0.92, -0.3, 0.3, 0.92):
        t.metal('shelf rails', 'brass', fine=True).bar((x, 3.44, -2.94), (x, 3.49, -2.94), 0.005, 0, 5)
    books(t, -0.86, -0.28, 3.446, -3.03, 0.12, 0.21, 11)
    plant(t, (0.02, 3.444, -3.03), 'trails', 1.1, OCHRE)
    # a clear jar with a splinter of the pit in it: it gives a little light of its own all night
    t.tray('jar glass', 'glass', '#ffffff').lathe([[0.05, 0], [0.056, 0.02], [0.056, 0.13], [0.04, 0.15]], (0.3, 3.446, -3.03), Y, 12)
    t.wood('corks', PALE, 'y', fine=True).bar((0.3, 3.594, -3.03), (0.3, 3.62, -3.03), 0.036, 0.004, 10)
    t.light('dim splinters', '#d06cc0').loft([[(0.3 + 0.02 * math.cos(a), 3.452, -3.03 + 0.02 * math.sin(a)) for a in np.arange(5) * 1.257], [(0.305 + 0.026 * math.cos(a), 3.51, -3.03 + 0.026 * math.sin(a)) for a in np.arange(5) * 1.257], [(0.31 + 0.002 * math.cos(a), 3.56, -3.03 + 0.002 * math.sin(a)) for a in np.arange(5) * 1.257]])
    t.bulb('always', (0.3, 3.54, -2.95), 0.9, 0.22, (0.85, 0.4, 0.8))
    t.wood('boxes', DARK, 'x').block((0.55, 3.505, -3.03), (0.1, 0.06, 0.07), 0.008)
    t.metal('box bands', 'brass', fine=True).cube((0.55, 3.535, -3.03), (0.102, 0.004, 0.072))
    mug(t, (0.75, 3.446, -3.02), OCHRE, yaw=-60)
    # the curtains of the bed, open
    t.metal('curtain rails', 'brass').bar((-1.14, 3.7, z0 + 0.075), (1.14, 3.7, z0 + 0.075), 0.011, 0.002, 8)
    for s, n in ((1, 'left'), (-1, 'right')):
        t.metal('curtain rails', 'brass', fine=True).ball((1.15 * s, 3.7, z0 + 0.075), 0.022, 8, 6).bar((1.12 * s, 3.7, z0 + 0.075), (1.12 * s, 3.7, z0 + 0.02), 0.009, 0, 6)
        b = t.load(f'bed curtain {n}', (1.12 * s, 3.7, z0 + 0.075), 'bed curtain')
        t.move[b]['grows'] = 'x'
        p = wave(1.12 * s, 0.02 * s, 9, 0.034)
        t.weave('curtains', BLUE, 'stripe', 0.0, b).slab(p, F + 0.32, 3.7, 'y', at=(0, 0, z0 + 0.075))


def dinette(t):
    """Two benches and a table under the long window, with a lamp over it."""
    yb = F + 0.32
    for z, s in ((-1.7, -1), (0.6, 1)):
        b = t.wood('bench boxes', GREEN, 'y', 0.1)
        b.block((0.985, (F + yb) / 2, z), (0.36, (yb - F) / 2, 0.27), 0.008)
        t.metal('bench hinges', 'brass', fine=True).cube((0.8, yb - 0.004, z - 0.272 * s), (0.03, 0.012, 0.004)).cube((1.16, yb - 0.004, z - 0.272 * s), (0.03, 0.012, 0.004))
        t.metal('finger holes', 'brass', fine=True).hoop((0.985, F + 0.2, z - 0.272 * s), Z, 0.022, 0.005, 12, 5)
        t.weave('cushions', RUST, 'plaid').block((0.985, yb + 0.05, z), (0.36, 0.055, 0.275), 0.045, seg=3).block((0.985, yb + 0.33, z + 0.225 * s), (0.35, 0.19, 0.05), 0.045, turn(-7 * s, 0, 0), seg=3)
        for x in (0.8, 1.17):
            t.metal('buttons', 'brass', fine=True).ball((x, yb + 0.33, z + 0.172 * s), 0.012, 8, 4)
    t.weave('pillows', OCHRE, 'knit').block((1.2, yb + 0.22, -1.72), (0.05, 0.13, 0.13), 0.05, turn(0, 10, -24), seg=3)
    t.weave('pillows', BLUE, 'stripe').block((0.82, yb + 0.22, 0.7), (0.13, 0.12, 0.05), 0.045, turn(20, -12, 0), seg=3)
    t.weave('throws', CREAM, 'knit').block((1.2, yb + 0.12, 0.58), (0.11, 0.03, 0.2), 0.025, turn(0, 8, 0)).block((1.2, yb + 0.17, 0.59), (0.1, 0.025, 0.18), 0.022, turn(0, 3, 0))
    # the back of the first bench is a low wall towards the bed, with a ledge that carries the radio
    t.wood('partitions', GREEN, 'y', 0.1).cube((1.0, 2.24, -1.995), (0.385, 0.5, 0.016))
    t.wood('ledges', TIMBER, 'x').block((1.0, 2.755, -2.0), (0.4, 0.016, 0.075), 0.01)
    radio(t, V(0.86, 2.771, -1.995))
    plant(t, (1.24, 2.771, -1.99), 'spikes', 0.95, CREAM)
    # the table: a thick board with a round corner, on one leg, so that knees find room
    top = F + 0.7
    p = rounded(shut([(0.5, -1.16), (1.36, -1.16), (1.36, -0.02), (0.5, -0.02)]), 0.09)
    t.lay(t.wood('tables', PALE, 'z', 0.19), prism(p, top - 0.035, top), plan())
    t.lay(t.metal('table edges', 'brass'), prism(p.buffer(0.007).difference(p.buffer(-0.004)), top - 0.03, top - 0.006), plan())
    t.metal('table legs', 'iron').bar((0.86, F, -0.59), (0.86, top - 0.03, -0.59), 0.035, 0.006, 12).lathe([[0, 0], [0.17, 0], [0.16, 0.02], [0.05, 0.05], [0.035, 0.07]], (0.86, F, -0.59), Y, 18)
    # on it: the real map, held down by what lay about, the logbook, a compass, pencils in a tin
    t.picture('map', (0.93, top + 0.004, -0.6), (0, 0, 0.36), (0.35, 0, 0))
    t.paint('map paper', CREAM).cube((0.93, top + 0.0015, -0.6), (0.365, 0.0012, 0.375))
    t.metal('weights', 'brass').lathe([[0, 0], [0.026, 0], [0.026, 0.02], [0.01, 0.026], [0.01, 0.036], [0.016, 0.044], [0, 0.05]], (1.26, top, -0.9), Y, 12)
    t.paint('stones', '#6f6a78').block((0.62, top + 0.014, -0.93), (0.026, 0.016, 0.02), 0.014, turn(0, 30, 6))
    c = V(0.64, top, -0.3)
    t.metal('compasses', 'brass').lathe([[0, 0], [0.04, 0], [0.042, 0.018], [0.036, 0.018], [0.034, 0.01], [0, 0.01]], c, Y, 18)
    t.paint('dial faces', CREAM, fine=True).bar(c + V(0, 0.009, 0), c + V(0, 0.0115, 0), 0.033, 0, 16)
    n = t.hinge('compass', c + V(0, 0.012, 0), Y, -180, 180)
    t.metal('needles', 'signal', n, True).sweep([[*(c + V(0, 0.0135, -0.001)), 0.005, 0.001], [*(c + V(0, 0.0135, 0.028)), 0.0004, 0.001]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], X, curve=False)
    t.metal('needles', 'coal', n, True).sweep([[*(c + V(0, 0.0135, 0.001)), 0.005, 0.001], [*(c + V(0, 0.0135, -0.028)), 0.0004, 0.001]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], X, curve=False)
    b = V(1.2, top, -0.2)
    R = turn(0, 14, 0)
    t.weave('logbooks', '#7c4530').block(b + V(0, 0.018, 0), (0.09, 0.018, 0.125), 0.008, R)
    t.paint('pages', CREAM, fine=True).cube(b + V(0, 0.018, 0) + R @ V(0.004, 0, 0), (0.089, 0.012, 0.121), R)
    t.metal('box bands', 'brass', fine=True).cube(b + V(0, 0.0365, 0) + R @ V(0, 0, 0.0), (0.05, 0.0012, 0.02), R)
    t.metal('pencils', 'brass').bar((0.56, top, -0.5), (0.56, top + 0.07, -0.5), 0.028, 0.002, 12)
    for i, (dx, dz, k) in enumerate(((0.01, 0.006, OCHRE), (-0.012, 0.004, RUST), (0.002, -0.014, BLUE))):
        t.wood('pencils', k, 'y', fine=True).bar((0.56 + dx * 0.4, top + 0.01, -0.5 + dz * 0.4), (0.56 + dx * 1.8, top + 0.135 + i * 0.008, -0.5 + dz * 1.8), 0.0042, 0, 6)
    mug(t, (0.63, top, -0.74), RUST, yaw=160)
    tea = t.load('tea', (0.63, top, -0.74), 'tea')
    t.paint('tea', '#6b3f22', tea, True).bar((0.63, top + 0.062, -0.74), (0.63, top + 0.067, -0.74), 0.0325, 0, 14)
    t.info['steam'] = {'tea': [0.63, round(top + 0.1, 3), -0.74]}
    mug(t, (1.24, top, -0.42), CREAM, yaw=40)
    t.paint('plates', CREAM).lathe([[0, 0], [0.05, 0], [0.085, 0.014], [0.08, 0.018], [0.048, 0.006], [0, 0.006]], (0.62, top, -1.03), Y, 18)
    for i, a in enumerate((10, 130, 250)):
        t.paint('biscuits', '#b07a45').bar((0.62 + 0.026 * math.cos(math.radians(a)), top + 0.007 + i * 0.003, -1.03 + 0.026 * math.sin(math.radians(a))), (0.62 + 0.026 * math.cos(math.radians(a)), top + 0.017 + i * 0.003, -1.03 + 0.026 * math.sin(math.radians(a))), 0.026, 0.004, 10)
    # a lamp on a cord over the table; it swings both ways
    h = V(0.93, 3.98, -0.6)
    t.wood('lamp blocks', DARK, 'z').cube(h + V(0.06, 0.02, 0), (0.09, 0.02, 0.05))
    a = t.hinge('table lamp x', h, X, -35, 35)
    a = t.hinge('table lamp z', h, Z, -35, 35, a)
    t.tray('cords', 'rubber', '#4a4038', a).bar(h + V(0, 0.01, 0), h - V(0, 0.5, 0), 0.005, 0, 5)
    s = h - V(0, 0.68, 0)
    t.metal('lamp caps', 'brass', a).bar(s + V(0, 0.15, 0), s + V(0, 0.21, 0), 0.022, 0.005, 10)
    t.paint('lamp shades', GREEN, a).lathe([[0.02, 0.17], [0.05, 0.15], [0.15, 0.03], [0.165, 0.0], [0.16, 0.0], [0.144, 0.026], [0.046, 0.142], [0.02, 0.16]], s, Y, 22)
    t.paint('shade linings', CREAM, a).lathe([[0.158, 0.001], [0.142, 0.026], [0.045, 0.14], [0.02, 0.157]], s, Y, 22, soft=80)
    t.paint('bulbs off', CREAM, a).ball(s + V(0, 0.06, 0), 0.03, 10, 7)
    t.light('dim bulbs', '#ffd796', t.lit('table lit', 'main', a)).ball(s + V(0, 0.06, 0), 0.032, 10, 7)
    t.bulb('main', s + V(0, 0.02, 0), 2.7, 1.0, (1.0, 0.76, 0.45), a)
    # the window: a sill with pots, a rail, two curtains
    t.wood('sills', TIMBER, 'z').block((1.31, 2.555, -0.52), (0.085, 0.014, 0.8), 0.008)
    plant(t, (1.3, 2.57, -1.12), 'trails', 0.8, RUST)
    plant(t, (1.3, 2.57, -0.93), 'spikes', 0.75, OCHRE)
    plant(t, (1.3, 2.57, 0.1), 'caps', 1.0, CREAM)
    t.metal('curtain rails', 'brass').bar((1.3, 3.305, -1.32), (1.3, 3.305, 0.26), 0.009, 0.002, 8)
    for z, n, e in ((-1.3, 'back', -0.53), (0.24, 'front', -0.53)):
        t.metal('curtain rails', 'brass', fine=True).ball((1.3, 3.305, z), 0.018, 8, 6).bar((1.3, 3.305, z), (1.39, 3.33, z), 0.008, 0, 5)
        b = t.load(f'window curtain {n}', (1.3, 3.305, z), 'window curtain', grows=True)
        t.weave('curtains', OCHRE, 'stripe', 0.0, b).slab([(q[1], q[0]) for q in wave(z, e, 6, 0.024, 0.006)], 2.6, 3.305, 'y', at=(1.3, 0, 0))


def radio(t, c):
    """A radio in a wooden box: a grille, a dial that lights up, two knobs and a rod to catch the waves."""
    t.wood('radio boxes', RUST, 'x').block(c + V(0, 0.115, 0), (0.19, 0.113, 0.062), 0.03, seg=3)
    t.weave('radio cloths', CREAM, 'plain').cube(c + V(-0.07, 0.125, 0.0615), (0.095, 0.075, 0.003))
    for i in range(6):
        t.metal('radio bars', 'brass', fine=True).cube(c + V(-0.07, 0.065 + i * 0.024, 0.066), (0.097, 0.003, 0.003))
    t.paint('dial faces', CREAM).cube(c + V(0.1, 0.155, 0.0615), (0.062, 0.036, 0.003))
    for i in range(9):
        t.metal('dial marks', 'coal', fine=True).cube(c + V(0.05 + i * 0.0125, 0.168 if i % 2 else 0.163, 0.0652), (0.001, 0.007 if i % 2 else 0.013, 0.001))
    t.light('dim dials', '#ffcf7a', t.lit('radio lit', 'radio')).cube(c + V(0.1, 0.155, 0.0625), (0.062, 0.036, 0.003))
    s = t.slide('radio needle', c + V(0.05, 0.155, 0.068), X, 0, 0.1)
    t.metal('needles', 'signal', s, True).cube(c + V(0.05, 0.155, 0.067), (0.0016, 0.034, 0.0015))
    for x in (0.065, 0.135):
        t.metal('knobs', 'brass', fine=True).lathe([[0.022, 0], [0.02, 0.02], [0.012, 0.026], [0, 0.026]], c + V(x, 0.068, 0.06), Z, 12)
    t.metal('aerials', 'pale steel', fine=True).bar(c + V(-0.15, 0.22, -0.02), c + V(-0.36, 0.62, -0.03), 0.0045, 0.001, 5).ball(c + V(-0.36, 0.62, -0.03), 0.009, 6, 4)


def upper(t):
    """A shelf over the window for what he brought home, lights along its edge; lockers over the kitchen."""
    y = 3.47
    t.wood('shelves', TIMBER, 'z').block((1.225, y, -0.72), (0.17, 0.014, 1.27), 0.008)
    for z in (-1.9, -1.36, -0.05, 0.5):
        t.wood('brackets', DARK, 'y').slab([(1.38, y - 0.13), (1.4, y - 0.01), (1.12, y - 0.01)], z - 0.012, z + 0.012, 'z')
    t.metal('shelf rails', 'brass', fine=True).bar((1.07, y + 0.07, -1.98), (1.07, y + 0.07, 0.54), 0.006, 0, 5)
    for z in np.linspace(-1.96, 0.52, 7):
        t.metal('shelf rails', 'brass', fine=True).bar((1.07, y + 0.01, z), (1.07, y + 0.07, z), 0.005, 0, 5)
    fl = t.lit('fairy lit', 'fairy')
    for i, (a, b) in enumerate(((-1.97, -1.36), (-1.36, -0.72), (-0.72, -0.05), (-0.05, 0.53))):
        fairy(t, (1.05, y + 0.005, a), (1.05, y + 0.005, b), 5, 0.05, fl, (0, -0.02, 0), i)
    t.bulb('fairy', (0.95, y - 0.05, -1.3), 1.7, 0.4, (1.0, 0.7, 0.38))
    t.bulb('fairy', (0.95, y - 0.05, 0.05), 1.7, 0.4, (1.0, 0.7, 0.38))
    # maps in rolls and a basket at the front end; the rest of the shelf fills up as he gets about
    for i, (dy, dx) in enumerate(((0.035, 0.0), (0.035, 0.075), (0.096, 0.036))):
        t.paint('map rolls', CREAM).bar((1.16 + dx, y + 0.014 + dy, 0.12), (1.16 + dx, y + 0.014 + dy, 0.48), 0.033, 0.003, 10)
        t.weave('ribbons', RUST, fine=True).bar((1.16 + dx, y + 0.014 + dy, 0.29), (1.16 + dx, y + 0.014 + dy, 0.31), 0.0345, 0, 10)
    keepsakes(t, y + 0.014)
    # over the kitchen: three lockers with latches, in the slope of the roof
    for i, z in enumerate((-1.13, -0.67, -0.21)):
        t.wood('lockers', CREAM if i % 2 == 0 else GREEN, 'z').slab([(-1.02, 3.5), (-1.37, 3.5), (-1.37, 3.56), (-1.13, 4.2), (-1.02, 4.2)], z - 0.215, z + 0.215, 'z', 0.008)
        t.wood('locker doors', GREEN if i % 2 == 0 else CREAM, 'z').block((-1.015, 3.82, z), (0.012, 0.27, 0.185), 0.01)
        t.metal('latches', 'brass', fine=True).block((-0.997, 3.62, z), (0.008, 0.018, 0.03), 0.006)
    t.wood('shelves', TIMBER, 'z').block((-1.19, 3.485, -0.67), (0.18, 0.014, 0.69), 0.008)


def keepsakes(t, y):
    """On the shelf: a small brass copy of every part that is in the Sleeper, and something from every place that is not on the way."""
    B = lambda name, z, x=1.2: (t.load(name, (x, y, z), 'keepsake'), V(x, y, z))
    br = lambda b: t.metal('keepsakes', 'brass', b)
    b, c = B('got bearing', -1.88)
    br(b).hoop(c + V(0, 0.055, 0), X, 0.042, 0.013, 18, 6).hoop(c + V(0, 0.055, 0), X, 0.022, 0.006, 12, 5).cube(c + V(0, 0.006, 0), (0.02, 0.006, 0.03))
    b, c = B('got drum', -1.76)
    br(b).bar(c + V(-0.045, 0.045, 0), c + V(-0.035, 0.045, 0), 0.045, 0.002, 14).bar(c + V(0.035, 0.045, 0), c + V(0.045, 0.045, 0), 0.045, 0.002, 14).bar(c + V(-0.04, 0.045, 0), c + V(0.04, 0.045, 0), 0.026, 0, 12)
    b, c = B('got lens', -1.64)
    br(b).hoop(c + V(0, 0.062, 0), X, 0.046, 0.007, 18, 5).cube(c + V(0, 0.006, 0), (0.018, 0.006, 0.026))
    t.light('dim keepsakes', '#9fd6e8', b).ball(c + V(0, 0.062, 0), 0.04, 12, 8, squash=0.35, axis=(1, 0, 0))
    b, c = B('got ram', -1.52)
    br(b).bar(c + V(0, 0.02, -0.04), c + V(0, 0.07, 0.0), 0.016, 0.003, 9).cube(c + V(0, 0.006, 0), (0.02, 0.006, 0.05))
    t.metal('keepsakes', 'pale steel', b).bar(c + V(0, 0.07, 0.0), c + V(0, 0.118, 0.04), 0.009, 0.002, 8)
    b, c = B('got rib', -1.4)
    br(b).pipe([c + V(0, 0, -0.045), c + V(0, 0.07, -0.04), c + V(0, 0.115, 0), c + V(0, 0.07, 0.04), c + V(0, 0, 0.045)], 0.009, 6)
    b, c = B('got pump', -1.28)
    br(b).ball(c + V(0, 0.05, 0), 0.04, 12, 8).bar(c + V(0, 0, 0), c + V(0, 0.02, 0), 0.03, 0.003, 12).bar(c + V(0, 0.08, 0), c + V(0, 0.115, 0.012), 0.012, 0.003, 8).bar(c + V(0, 0.05, 0.03), c + V(0, 0.06, 0.06), 0.012, 0.003, 8)
    b, c = B('got gyro', -1.15)
    br(b).hoop(c + V(0, 0.062, 0), X, 0.05, 0.005, 18, 5).hoop(c + V(0, 0.062, 0), Z, 0.043, 0.005, 18, 5).bar(c, c + V(0, 0.012, 0), 0.03, 0.003, 12)
    t.metal('keepsakes', 'copper', b).lathe([[0, -0.008], [0.032, -0.008], [0.032, 0.008], [0, 0.008]], c + V(0, 0.062, 0), unit(V(0.4, 1, 0)), 14)
    # the places
    b, c = B('got upline', -0.98)
    t.wood('keepsakes', DARK, 'z', bone=b).cube(c + V(0, 0.008, 0), (0.035, 0.008, 0.035))
    t.metal('keepsakes', 'pale steel', b).bar(c, c + V(0, 0.2, 0), 0.004, 0, 6)
    t.paint('keepsakes', RUST, b).block(c + V(0, 0.1, 0), (0.016, 0.024, 0.016), 0.006)
    b, c = B('got topside', -0.87)
    t.metal('keepsakes', 'pale steel', b).lathe([[0, 0], [0.028, 0], [0.01, 0.02], [0.006, 0.06], [0, 0.06]], c, Y, 12)
    t.light('dim keepsakes', '#ffe2a0', b).loft([[c + V(0.022 * math.cos(a) * k, 0.085 + 0.022 * math.sin(a) * k, d) for a, k in zip(np.arange(10) * 0.628 + 0.314, [1, 0.45] * 5)] for d in (-0.005, 0.005)])
    b, c = B('got elder', -0.74)
    st = t.paint('keepsakes', '#7d7f86', b)  # an old hand of stone
    st.block(c + V(0, 0.03, 0), (0.03, 0.03, 0.04), 0.012, seg=1)
    for i in range(4):
        st.block(c + V(0, 0.075 + 0.006 * (i % 2), -0.03 + i * 0.02), (0.01, 0.028, 0.008), 0.004, seg=1)
    st.block(c + V(-0.02, 0.05, 0.05), (0.01, 0.022, 0.008), 0.004, turn(28, 0, 0), seg=1)
    b, c = B('got hulk', -0.6)
    t.wood('keepsakes', DARK, 'z', bone=b).cube(c + V(0, 0.008, 0), (0.03, 0.008, 0.085))
    t.metal('keepsakes', 'rust', b).slab([(-0.08, 0.05), (-0.06, 0.02), (0.05, 0.02), (0.08, 0.055), (0.03, 0.05), (-0.02, 0.045)], -0.014, 0.014, 'x', 0.002, at=c)
    for i in range(6):
        t.metal('keepsakes', 'rust', b).bar(c + V(0, 0.045, -0.055 + i * 0.02), c + V(0, 0.08, -0.05 + i * 0.02), 0.003, 0, 4)
    b, c = B('got ear', -0.44)
    t.metal('keepsakes', 'pale steel', b).bar(c, c + V(0, 0.05, 0), 0.008, 0, 6).lathe([[0, 0], [0.025, 0], [0.02, 0.01], [0, 0.01]], c, Y, 12)
    t.paint('keepsakes', CREAM, b).lathe([[0, 0], [0.03, 0.006], [0.055, 0.03], [0.05, 0.03], [0.028, 0.012], [0, 0.007]], c + V(0, 0.055, 0), unit(V(-0.8, 0.6, 0.2)), 16)
    b, c = B('got bit', -0.29)
    t.metal('keepsakes', 'iron', b).lathe([[0, 0], [0.045, 0], [0.045, 0.035], [0.03, 0.07], [0, 0.1]], c, Y, 10, soft=10)
    for k in range(3):
        for i in range(6):
            a = i * 1.047 + k * 0.4
            r = 0.045 - k * 0.011
            t.metal('keepsakes', 'brass', b, True).ball(c + V(r * math.cos(a), 0.03 + k * 0.022, r * math.sin(a)), 0.006, 5, 4)
    b, c = B('got sleeper', -0.12)  # for whoever has woken him: the giant himself, sitting, as high as a hand
    s = t.metal('keepsakes', 'copper', b)
    s.block(c + V(0.01, 0.055, 0), (0.024, 0.036, 0.032), 0.01, seg=1).block(c + V(-0.01, 0.105, 0), (0.017, 0.015, 0.018), 0.006, seg=1).block(c + V(-0.03, 0.016, -0.02), (0.036, 0.012, 0.011), 0.005, seg=1).block(c + V(-0.03, 0.016, 0.02), (0.036, 0.012, 0.011), 0.005, seg=1).block(c + V(-0.006, 0.05, -0.044), (0.012, 0.034, 0.01), 0.005, turn(0, 0, 14), seg=1).block(c + V(-0.006, 0.05, 0.044), (0.012, 0.034, 0.01), 0.005, turn(0, 0, 14), seg=1)
    t.light('dim keepsakes', '#ffd27a', b).cube(c + V(-0.0275, 0.107, 0), (0.001, 0.0035, 0.01))


def stove(t):
    """The heart of the place: a small iron stove on tiles, wood under it, a kettle on it, and a pipe through the roof."""
    c = V(-1.1, F, -1.74)
    # a plinth of brick with a hole for logs, and copper behind it against the heat
    t.paint('bricks', '#9a5d48').cube(c + V(-0.02, 0.015, 0), (0.25, 0.015, 0.26)).cube(c + V(-0.02, 0.205, 0), (0.25, 0.02, 0.26))
    for z in (-0.225, 0.225):
        for i in range(3):
            t.paint('bricks', ('#9a5d48', '#8b523f', '#a76a51')[i]).cube(c + V(-0.02 + (0.008 if i % 2 else 0), 0.06 + i * 0.055, z), (0.245, 0.025, 0.033))
    for i, (z, y, r) in enumerate(((-0.13, 0.075, 0.044), (-0.035, 0.07, 0.038), (0.05, 0.078, 0.047), (0.145, 0.07, 0.038), (-0.08, 0.145, 0.036), (0.005, 0.15, 0.035), (0.095, 0.145, 0.034))):
        t.wood('logs', '#6b4c33', 'x').bar(c + V(-0.24, y, z), c + V(0.2 + (i % 3) * 0.018, y, z), r, 0.002, 9)
        t.paint('log ends', '#c29a64').bar(c + V(0.2 + (i % 3) * 0.018, y, z), c + V(0.203 + (i % 3) * 0.018, y, z), r * 0.84, 0, 9)
    for i in range(5):
        for j in range(5):
            t.metal('heat shields', 'copper' if (i + j) % 2 else 'dark copper', fine=True).cube((-1.345 - (i * 0.0085), 2.08 + i * 0.2, -1.98 + j * 0.118), (0.006, 0.095, 0.055), about(Z, 2.4))
    # the stove itself
    y0 = 0.29
    body = shut([(-0.2, y0), (0.2, y0), (0.235, y0 + 0.05), (0.235, y0 + 0.36), (0.19, y0 + 0.42), (-0.19, y0 + 0.42), (-0.235, y0 + 0.36), (-0.235, y0 + 0.05)])
    hole = shut([(-0.145, y0 + 0.09), (0.145, y0 + 0.09), (0.145, y0 + 0.28), (0.09, y0 + 0.335), (-0.09, y0 + 0.335), (-0.145, y0 + 0.28)])
    iron = cast(body, 0.2, ((0, 0.86), (0.03, 1.0))) - prism(hole, -0.14, 0.3)
    t.lay(t.metal('stoves', '#33343a'), iron, side(c))
    t.metal('stove tops', '#3d3f46').block(c + V(0, y0 + 0.435, 0), (0.235, 0.02, 0.255), 0.014).hoop(c + V(0.05, y0 + 0.456, -0.06), Y, 0.1, 0.006, 20, 5)
    for x in (-0.15, 0.15):
        for z in (-0.17, 0.17):
            t.metal('stove legs', '#33343a').lathe([[0.03, 0], [0.018, 0.02], [0.024, 0.07], [0.03, 0.09]], c + V(x, 0.222, z), Y, 8)
    t.metal('stove rails', 'brass').bar(c + V(0.25, y0 + 0.41, -0.21), c + V(0.25, y0 + 0.41, 0.21), 0.009, 0.002, 7).bar(c + V(0.25, y0 + 0.41, -0.19), c + V(0.19, y0 + 0.41, -0.19), 0.007, 0, 5).bar(c + V(0.25, y0 + 0.41, 0.19), c + V(0.19, y0 + 0.41, 0.19), 0.007, 0, 5)
    t.weave('oven cloths', CREAM, 'plaid', 1.0).block(c + V(0.255, y0 + 0.345, 0.172), (0.008, 0.075, 0.034), 0.006)
    d = t.hinge('stove door', c + V(0.205, y0 + 0.2, -0.155), Y, -115, 0)
    ring = prism(hole.buffer(0.03, join_style='mitre') - hole.buffer(-0.022, join_style='mitre'), 0.195, 0.222)
    t.lay(t.metal('stove doors', '#43454d', d), ring, side(c))
    for y in (0.1, 0.3):
        t.metal('stove hinges', '#33343a', d, True).bar(c + V(0.205, y0 + y - 0.025, -0.165), c + V(0.205, y0 + y + 0.025, -0.165), 0.014, 0.002, 8)
    t.metal('stove knobs', 'brass', d, True).bar(c + V(0.22, y0 + 0.2, 0.15), c + V(0.255, y0 + 0.2, 0.15), 0.007, 0, 6).ball(c + V(0.262, y0 + 0.2, 0.15), 0.016, 8, 6)
    q = t.stuff('ember', 'stove glass', '#ff8a30', bone=d)
    lo, hi = np.array(hole.bounds[:2]), np.array(hole.bounds[2:])
    P = np.array(hole.exterior.coords)[:-1]
    uv = (P - lo) / (hi - lo)
    q._add(np.column_stack([np.full(len(P), c[0] + 0.206), P[:, 1] + c[1], P[:, 0] + c[2]]), np.tile([1, 0, 0], (len(P), 1)), [[0, i, i + 1] for i in range(1, len(P) - 1)], None, False, uv)
    f = t.load('fire', c + V(0, y0 + 0.08, 0), 'fire', heap=True)
    t.wood('burning logs', '#3a2a20', 'z', bone=f).bar(c + V(0.02, y0 + 0.115, -0.13), c + V(0.06, y0 + 0.12, 0.13), 0.028, 0.004, 8).bar(c + V(-0.05, y0 + 0.115, -0.12), c + V(-0.03, y0 + 0.118, 0.13), 0.026, 0.004, 8).bar(c + V(-0.05, y0 + 0.16, -0.08), c + V(0.07, y0 + 0.165, 0.07), 0.024, 0.004, 8)
    fl = t.stuff('ember', 'flames', '#ffffff', bone=f)
    for x, z, w, turn_ in ((0.05, -0.01, 0.17, 0), (-0.05, 0.02, 0.17, 14), (0.0, 0.05, 0.12, -30), (0.02, -0.06, 0.11, 35)):
        R = about(Y, 90 + turn_)
        o = c + V(x, y0 + 0.245, z)
        P = [o + R @ V(a * w, b * 0.13, 0) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        fl._add(np.array(P), np.tile(R @ Z, (4, 1)), [[0, 1, 2], [0, 2, 3]], None, False, np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float))
    for i in range(9):  # what is left of yesterday's logs
        t.light('dim coals', 'ember', f, False).ball(c + V(-0.07 + (i * 7 % 5) * 0.035, y0 + 0.098, -0.11 + i * 0.027), 0.017, 6, 4)
    t.bulb('stove', c + V(0.34, y0 + 0.2, 0), 2.3, 0.95, (1.0, 0.5, 0.18))
    t.bulb('stove', c + V(0.02, y0 + 0.2, 0), 0.42, 1.5, (1.0, 0.45, 0.14))  # the inside of the stove
    # the pipe, with a damper and a collar where it goes through the roof
    p = V(FLUE[0], 0, FLUE[2])
    top = c[1] + y0 + 0.45
    t.metal('stove pipes', '#33343a').bar(p + V(0, top, 0), p + V(0, 4.16, 0), 0.058, 0.002, 14).hoop(p + V(0, top + 0.02, 0), Y, 0.062, 0.012, 14, 6).hoop(p + V(0, 3.1, 0), Y, 0.06, 0.007, 14, 5).hoop(p + V(0, 3.75, 0), Y, 0.06, 0.007, 14, 5)
    t.metal('stove hinges', 'brass', fine=True).bar(p + V(0.03, 2.95, 0), p + V(0.1, 2.95, 0), 0.006, 0, 5).ball(p + V(0.105, 2.95, 0), 0.013, 8, 5)
    M, a = shoulder_at(-1, FLUE[2], 0.62)
    t.metal('pipe collars', 'copper').cube(V(-1.17, 4.0, FLUE[2]), (0.008, 0.15, 0.15), about(Z, -21))
    # a kettle whose lid rattles, tongs and a small shovel on the wall
    k = c + V(0.05, y0 + 0.455, -0.06)
    t.metal('kettles', 'copper').lathe([[0, 0.004], [0.085, 0.004], [0.1, 0.03], [0.09, 0.09], [0.05, 0.125], [0.045, 0.13]], k, Y, 18).pipe([k + V(0.075, 0.05, 0.03), k + V(0.12, 0.08, 0.05), k + V(0.135, 0.13, 0.055)], 0.013, 7)
    t.metal('kettle handles', 'brass').pipe([k + V(-0.03, 0.12, -0.06), k + V(-0.02, 0.2, -0.05), k + V(0.02, 0.2, 0.05), k + V(0.03, 0.12, 0.06)], 0.007, 6)
    l = t.slide('kettle lid', k + V(0, 0.128, 0), Y, 0, 0.02)
    t.metal('kettle lids', 'copper', l).lathe([[0.05, 0], [0.046, 0.012], [0.012, 0.022], [0.012, 0.03], [0.016, 0.038], [0, 0.044]], k + V(0, 0.126, 0), Y, 14)
    t.info['steam']['kettle'] = [round(float(v), 3) for v in k + V(0.137, 0.15, 0.056)]
    for i, z in enumerate((-1.44, -1.41)):
        t.metal('fire irons', '#33343a', fine=True).bar((-1.33, 2.3, z), (-1.325, 2.74, z), 0.006, 0, 5).hoop((-1.325, 2.755, z), Z, 0.013, 0.004, 9, 4)
    t.metal('fire irons', 'brass', fine=True).cube((-1.325, 2.27, -1.44), (0.008, 0.05, 0.028))


def kitchen(t):
    z0, z1, x0, x1, top = -1.38, -0.12, -1.36, -0.86, F + 0.7
    m = (z0 + z1) / 2
    t.wood('kitchens', TIMBER, 'z').cube((-1.12, F + 0.05, m), (0.24, 0.05, 0.62)).cube((-1.12, F + 0.62, m), (0.26, 0.02, 0.63)).cube((-1.1, F + 0.36, z0 + 0.012), (0.25, 0.28, 0.012)).cube((-1.1, F + 0.36, z1 - 0.012), (0.25, 0.28, 0.012)).cube((-1.1, F + 0.36, -0.94), (0.24, 0.27, 0.01))
    b = t.slide('kitchen drawer', (x1, F + 0.52, -1.16), X, 0, 0.26)
    t.wood('kitchen fronts', GREEN, 'z', bone=b).block((x1 + 0.005, F + 0.52, -1.16), (0.014, 0.085, 0.2), 0.01)
    t.wood('drawer boxes', PALE, 'x', bone=b).cube((-1.0, F + 0.46, -1.16), (0.13, 0.006, 0.18)).cube((-1.0, F + 0.5, -1.34), (0.13, 0.045, 0.006)).cube((-1.0, F + 0.5, -0.98), (0.13, 0.045, 0.006))
    for i in range(6):
        z = -1.31 + i * 0.05
        t.metal('cutlery', 'pale steel', b, True).cube((-0.99, F + 0.475, z), (0.085, 0.004, 0.006)).block((-0.91, F + 0.476, z), (0.022, 0.005, 0.013), 0.004, seg=1)
    t.wood('kitchen fronts', GREEN, 'z').block((x1 + 0.005, F + 0.275, -1.16), (0.014, 0.145, 0.2), 0.01)
    for n, z, s in (('cupboard left', -0.92, 1), ('cupboard right', -0.14, -1)):
        b = t.hinge(n, (x1, F + 0.36, z), Y, 0 if s < 0 else -110, 110 if s < 0 else 0)
        t.wood('kitchen fronts', GREEN, 'z', bone=b).block((x1 + 0.005, F + 0.36, z + 0.194 * s), (0.014, 0.235, 0.186), 0.01)
        t.wood('kitchen fronts', '#5d7d66', 'y', bone=b).block((x1 + 0.017, F + 0.36, z + 0.194 * s), (0.006, 0.18, 0.13), 0.005)
        t.metal('knobs', 'brass', b, True).lathe([[0.01, 0], [0.008, 0.012], [0.018, 0.02], [0.013, 0.03], [0, 0.031]], (x1 + 0.018, F + 0.4, z + 0.34 * s), X, 10)
    for z in (-1.16,):
        for y in (0.52, 0.3):
            t.metal('knobs', 'brass', 'kitchen drawer' if y > 0.4 else 'base', True).lathe([[0.01, 0], [0.008, 0.012], [0.018, 0.02], [0.013, 0.03], [0, 0.031]], (x1 + 0.018, F + y, z), X, 10)
    # what is in the cupboards
    t.metal('pots inside', 'iron').lathe([[0, 0], [0.1, 0], [0.11, 0.12], [0.1, 0.12], [0.09, 0.01], [0, 0.01]], (-1.08, F + 0.1, -0.72), Y, 16)
    for i, (z, k) in enumerate(((-0.46, RUST), (-0.36, OCHRE), (-0.26, BLUE))):
        jar(t, (-1.04 - (i % 2) * 0.09, F + 0.1, z), 0.042, 0.13 + i * 0.02, k)
    t.weave('flour sacks', CREAM, 'plain').block((-1.18, F + 0.24, -0.5), (0.09, 0.14, 0.1), 0.05, turn(0, 12, 4), seg=3)
    # the worktop, with a sink let into it, a tap that turns, and tiles behind
    sz, sx = -0.6, -1.1
    slab = prism(rect(-1.37, z0 - 0.01, x1 + 0.025, z1 + 0.01), top - 0.04, top) - prism(rounded(rect(sx - 0.13, sz - 0.17, sx + 0.13, sz + 0.17), 0.05), top - 0.1, top + 0.1)
    t.lay(t.wood('worktops', PALE, 'z', 0.13), place(slab, plan()), crease=20)
    o, i_ = rounded(rect(-0.145, -0.185, 0.145, 0.185), 0.05), rounded(rect(-0.125, -0.165, 0.125, 0.165), 0.05)
    t.lay(t.paint('sinks', CREAM), place(prism(o, 0, 0.008) + prism(i_.buffer(0.006), -0.14, 0.004) - prism(i_, -0.132, 0.1), plan((sx, top, sz))))
    t.metal('drains', 'pale steel', fine=True).bar((sx, top - 0.133, sz), (sx, top - 0.129, sz), 0.022, 0, 10)
    t.metal('taps', 'brass').pipe([(sx - 0.17, top, sz), (sx - 0.17, top + 0.2, sz), (sx - 0.12, top + 0.25, sz), (sx - 0.04, top + 0.24, sz), (sx - 0.02, top + 0.18, sz)], 0.011, 8).bar((sx - 0.17, top, sz), (sx - 0.17, top + 0.03, sz), 0.024, 0.004, 10)
    h = t.hinge('tap', (sx - 0.17, top + 0.1, sz + 0.03), Z, 0, 80)
    t.metal('tap handles', 'brass', h, True).bar((sx - 0.17, top + 0.1, sz), (sx - 0.17, top + 0.1, sz + 0.045), 0.009, 0, 6).bar((sx - 0.17, top + 0.075, sz + 0.045), (sx - 0.17, top + 0.125, sz + 0.045), 0.007, 0.002, 6)
    w = t.load('water', (sx - 0.02, top - 0.13, sz), 'water')
    t.paint('water', '#a9c9cf', w, True).bar((sx - 0.02, top - 0.13, sz), (sx - 0.02, top + 0.18, sz), 0.006, 0, 7).lathe([[0, 0], [0.05, 0], [0.04, 0.004], [0, 0.004]], (sx - 0.02, top - 0.13, sz), Y, 12)
    # tiles, laid by somebody with more patience than skill
    r = np.random.default_rng(3)
    for j in range(2):
        for i in range(11):
            k = r.random()
            t.paint('tiles', '#cfc4a4' if k < 0.55 else '#7e9a8c' if k < 0.8 else '#b5764f' if k < 0.9 else '#5f7f8c').cube((-1.352 + j * -0.003, top + 0.055 + j * 0.108, z0 + 0.058 + i * 0.1135), (0.008, 0.05, 0.053), about(Z, 2.4) @ about(X, r.uniform(-1.2, 1.2)))
    # what stands about: plates in a rack, bread on a board with the knife still in it, a cheese, tins, a bunch of onions
    for i in range(5):
        t.paint('plates', CREAM if i % 2 else '#7e9a8c').bar((-1.24, top + 0.085, -0.33 + i * 0.032), (-1.24, top + 0.085, -0.324 + i * 0.032), 0.075, 0.002, 18)
    t.wood('racks', PALE, 'z').cube((-1.29, top + 0.02, -0.26), (0.01, 0.008, 0.11)).cube((-1.19, top + 0.02, -0.26), (0.01, 0.008, 0.11))
    for i in range(6):
        t.wood('racks', PALE, 'y', fine=True).bar((-1.19, top + 0.02, -0.348 + i * 0.032), (-1.19, top + 0.08, -0.348 + i * 0.032), 0.004, 0, 5).bar((-1.29, top + 0.02, -0.348 + i * 0.032), (-1.29, top + 0.08, -0.348 + i * 0.032), 0.004, 0, 5)
    t.wood('boards', PALE, 'z').block((-1.02, top + 0.01, -1.05), (0.1, 0.01, 0.16), 0.008)
    t.paint('bread', '#a8713f').block((-1.03, top + 0.062, -1.08), (0.055, 0.045, 0.09), 0.04, turn(0, 8, 0), seg=4)
    t.paint('bread', '#dcc08c').cube((-1.017, top + 0.058, -0.988), (0.043, 0.034, 0.004), turn(0, 8, 0)).cube((-1.0, top + 0.024, -0.945), (0.043, 0.006, 0.034), turn(0, 30, 0))
    t.metal('knives', 'pale steel', fine=True).cube((-0.95, top + 0.024, -1.02), (0.012, 0.0015, 0.07), turn(0, 16, 0))
    t.wood('knives', DARK, 'z', fine=True).block((-0.93, top + 0.024, -0.92), (0.009, 0.006, 0.035), 0.004, turn(0, 16, 0), seg=1)
    t.paint('cheeses', '#c99a3e').lathe([[0, 0], [0.055, 0], [0.055, 0.045], [0, 0.045]], (-1.23, top, -1.12), Y, 16, span=(20, 320))
    for i, (z, k, h_) in enumerate(((-1.33, RUST, 0.15), (-1.24, GREEN, 0.12), (-0.86, OCHRE, 0.13))):
        jar(t, (-1.29, top, z), 0.04, h_, k)
    # the rail: pans and spoons on hooks, which swing; under the lockers a shelf of spices, and mugs below it
    y = 3.17
    t.metal('kitchen rails', 'brass').bar((-1.27, y, -1.36), (-1.27, y, -0.86), 0.008, 0.002, 7).bar((-1.27, y, -1.34), (-1.36, y, -1.34), 0.007, 0, 5).bar((-1.27, y, -0.88), (-1.36, y, -0.88), 0.007, 0, 5)
    b = t.hinge('pans', (-1.27, y, -1.1), Z, -30, 30)
    for z, r_, k in ((-1.25, 0.075, 'copper'), (-1.07, 0.06, 'copper'), (-0.94, 0.045, 'iron')):
        t.metal('pans', k, b).lathe([[0, 0], [r_ * 0.86, 0], [r_, 0.035], [r_ * 0.95, 0.035], [r_ * 0.82, 0.006], [0, 0.006]], (-1.285, y - 0.2 - r_, z), X, 18).bar((-1.27, y - 0.21, z), (-1.27, y - 0.025, z), 0.006, 0.001, 6).hoop((-1.27, y - 0.012, z), Z, 0.013, 0.003, 9, 4)
    t.wood('shelves', TIMBER, 'z').block((-1.27, 3.36, -0.6), (0.08, 0.01, 0.4), 0.006)
    for i in range(7):
        jar(t, (-1.27, 3.37, -0.95 + i * 0.075), 0.027, 0.075 + (i * 7 % 3) * 0.008, (RUST, OCHRE, GREEN, PLUM, CREAM, '#7a3b34', BLUE)[i])
    b = t.hinge('hung mugs', (-1.24, 3.35, -0.4), Z, -30, 30)
    for i, k in enumerate((CREAM, RUST, BLUE)):
        z = -0.37 + i * 0.1
        t.metal('hooks', 'brass', b, True).bar((-1.24, 3.35, z), (-1.24, 3.318, z), 0.003, 0, 4)
        c = V(-1.225, 3.235, z)
        t.paint('hung mugs', k, b).lathe([[0, 0], [0.036, 0], [0.04, 0.085], [0.033, 0.085], [0.031, 0.016], [0, 0.016]], c + V(0.042, 0.005, 0), unit(V(-0.25, 1, 0)), 12).hoop(c + V(0.0, 0.06, 0), Z, 0.022, 0.006, 10, 5)
    for i, z in enumerate((-0.93, -0.88, -0.84)):
        t.paint('onions', '#b5824c').ball((-1.3, 3.02 - i * 0.05, z + 0.02 * (i % 2)), 0.032, 9, 6)
    # a lamp in the locker over the worktop
    t.metal('lamp caps', 'brass').bar((-1.05, 3.468, -0.95), (-1.05, 3.468, -0.39), 0.014, 0.003, 8)
    t.light('dim strips', '#ffd796', t.lit('kitchen lit', 'main')).cube((-1.05, 3.453, -0.67), (0.012, 0.004, 0.27))
    t.bulb('main', (-1.0, 3.38, -0.67), 1.9, 0.62, (1.0, 0.78, 0.5))


def entry(t):
    """Next to the door: what one takes off. And on the front wall what one looks at before one drives."""
    zf = 0.885
    t.weave('mats', '#7b6242', 'knit', 0.5).block((-0.98, F + 0.012, 0.42), (0.24, 0.012, 0.36), 0.01)
    # pegs, a coat, a scarf, a cap; boots under them
    t.wood('peg boards', TIMBER, 'x').block((-0.93, 3.2, zf), (0.34, 0.04, 0.012), 0.008)
    for x in (-1.2, -1.02, -0.84, -0.66):
        t.metal('pegs', 'brass', fine=True).pipe([(x, 3.2, zf - 0.01), (x, 3.19, zf - 0.05), (x, 3.22, zf - 0.065)], 0.006, 5, seg=3)
    b = t.hinge('coats', (-1.05, 3.2, zf - 0.05), X, -14, 14)
    ct = t.weave('coats', '#54603f', 'plain', 0.0, b)
    ct.sweep([[-1.13, 3.2, zf - 0.05, 0.05, 0.03], [-1.13, 3.12, zf - 0.055, 0.13, 0.045], [-1.13, 2.8, zf - 0.06, 0.13, 0.05], [-1.13, 2.45, zf - 0.065, 0.16, 0.055], [-1.13, 2.28, zf - 0.065, 0.17, 0.055]], None, X, 12)
    for s in (-1, 1):
        ct.sweep([[-1.13 + 0.09 * s, 3.12, zf - 0.06, 0.045, 0.04], [-1.13 + 0.17 * s, 2.92, zf - 0.075, 0.045, 0.045], [-1.13 + 0.18 * s, 2.66, zf - 0.085, 0.04, 0.04]], None, X, 9)
    t.weave('linings', OCHRE, 'knit', 0.0, b).sweep([[-1.13, 3.2, zf - 0.085, 0.06, 0.02], [-1.13, 3.08, zf - 0.11, 0.035, 0.014], [-1.13, 2.6, zf - 0.122, 0.022, 0.01]], None, X, 8)
    t.metal('buttons', 'brass', b, True).ball((-1.11, 2.95, zf - 0.124), 0.012, 7, 4).ball((-1.11, 2.78, zf - 0.128), 0.012, 7, 4)
    sc = t.weave('scarves', RUST, 'stripe', 0.0, b)
    sc.sweep([[-0.83, 3.24, zf - 0.06, 0.04, 0.02], [-0.85, 3.05, zf - 0.08, 0.05, 0.016], [-0.85, 2.72, zf - 0.075, 0.055, 0.014]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], X).sweep([[-0.82, 3.24, zf - 0.05, 0.04, 0.02], [-0.79, 3.0, zf - 0.05, 0.05, 0.016], [-0.79, 2.56, zf - 0.05, 0.055, 0.014]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], X)
    t.metal('helmets', 'signal').lathe([[0.125, 0], [0.13, 0.05], [0.1, 0.11], [0.05, 0.14], [0, 0.146]], (-0.66, 3.1, zf - 0.12), unit(V(0, 0.8, -0.6)), 16)
    t.metal('helmets', 'coal', fine=True).hoop((-0.66, 3.1, zf - 0.12), unit(V(0, 0.8, -0.6)), 0.13, 0.009, 16, 5)
    for x, w in ((-1.16, 0), (-1.0, 14)):
        R = turn(0, 180 + w, 0)
        c = V(x, F + 0.024, zf - 0.12)
        for s in (-1, 1):
            o = c + R @ V(0.045 * s, 0, 0)
            t.weave('boots', '#6b4630').block(o + R @ V(0, 0.035, 0.03), (0.034, 0.034, 0.08), 0.026, R, seg=3).lathe([[0.034, 0.03], [0.036, 0.15], [0.041, 0.2], [0.034, 0.2], [0.03, 0.16]], o + R @ V(0, 0, -0.02), Y, 10)
            t.tray('boot soles', 'rubber', 'coal').block(o + R @ V(0, 0.006, 0.03), (0.036, 0.008, 0.083), 0.006, R)
    # the crank that lifts the roof, with its rope over a pulley
    c = V(-0.56, 2.72, zf + 0.01)
    t.metal('crank plates', 'iron').block(c, (0.06, 0.08, 0.012), 0.01)
    t.metal('ropes', 'dark iron', fine=True).bar(c + V(0.02, 0.03, -0.03), c + V(0.02, 1.52, -0.02), 0.004, 0, 5)
    s = t.spin('roof crank', c, -Z, 0.5)
    t.metal('cranks', 'brass', s).bar(c, c - Z * 0.05, 0.034, 0.004, 14).bar(c - Z * 0.055, c - Z * 0.055 + V(0.085, 0, 0), 0.008, 0.001, 6)
    t.wood('crank knobs', RUST, 'z', bone=s).bar(c + V(0.085, 0, -0.05), c + V(0.085, 0, -0.115), 0.014, 0.004, 9)
    # weather glass: its needle falls before a storm does
    c = V(-0.56, 3.0, zf + 0.012)
    t.wood('glass rims', DARK, 'x').lathe([[0.05, -0.012], [0.082, -0.012], [0.088, 0.0], [0.078, 0.02], [0.062, 0.022], [0.058, 0.01]], c, -Z, 22, hint=Y)
    t.paint('dial faces', CREAM).bar(c, c - Z * 0.008, 0.06, 0, 20)
    for i in range(7):
        a = math.radians(-105 + i * 35)
        d = V(-math.sin(a), math.cos(a), 0)
        t.metal('dial marks', 'coal', fine=True).bar(c + d * 0.044 - Z * 0.0095, c + d * 0.055 - Z * 0.0095, 0.0018, 0, 4)
    for i, k in enumerate((OCHRE, BLUE)):  # a sun and a cloud, for those who cannot read
        t.paint('dial marks', k, fine=True).ball(c + V(-0.03 + 0.06 * i, -0.016, -0.009), 0.007, 8, 4, squash=0.3, axis=(0, 0, 1))
    n = t.hinge('weather needle', c, -Z, -110, 110)
    t.metal('needles', 'signal', n, True).bar(c - V(0, 0.014, 0.012), c + V(0, 0.05, -0.012), 0.002, 0, 4).ball(c - Z * 0.012, 0.005, 7, 4)
    # switches by the door, so that one finds them in the dark
    t.metal('switch plates', 'brass').block((-0.66, 2.86, zf + 0.012), (0.05, 0.03, 0.006), 0.005)
    for i, n_ in enumerate(('main', 'fairy')):
        x = -0.68 + i * 0.04
        h = t.hinge(f'switch {n_}', (x, 2.86, zf + 0.004), X, -30, 30)
        t.metal('switches', 'pale steel', h, True).bar((x, 2.86, zf + 0.004), (x, 2.86, zf - 0.03), 0.006, 0.001, 6)
    # the way to the front: a casing, a name over it, a curtain that is tied back
    way = PASSAGE.buffer(0.07, join_style='mitre') - PASSAGE.buffer(-0.004, join_style='mitre')
    t.lay(t.wood('casings', TIMBER, 'y'), prism(way ^ rect(-2, 1.74, 2, 3.1) if hasattr(way, '__xor__') and False else way.intersection(rect(-2, 1.74, 2, 3.12)), 0.87, 0.93), crease=20)
    t.lay(t.wood('casings', TIMBER, 'x'), prism(way.intersection(rect(-2, 3.12, 2, 4)), 0.868, 0.93), crease=20)
    for y0, y1, z0, z1 in ((1.76, 3.12, 0.93, 1.21),):
        for s in (-1, 1):
            t.wood('casings', DARK, 'y').cube((0.434 * s, (y0 + y1) / 2, (z0 + z1) / 2), (0.006, (y1 - y0) / 2, (z1 - z0) / 2))
    t.wood('casings', DARK, 'x').cube((0, 3.236, 1.07), (0.32, 0.006, 0.14))
    cu = t.weave('curtains', PLUM, 'knit')
    cu.sweep([[0.4, 3.12, 0.84, 0.06, 0.035], [0.44, 2.8, 0.835, 0.05, 0.035], [0.485, 2.45, 0.83, 0.03, 0.028], [0.47, 2.2, 0.835, 0.055, 0.035], [0.46, 1.86, 0.835, 0.075, 0.04]], None, X, 10)
    t.metal('curtain ties', 'brass', fine=True).hoop((0.485, 2.45, 0.83), Y, 0.034, 0.006, 12, 5)
    t.metal('curtain rails', 'brass').bar((-0.46, 3.2, 0.84), (0.52, 3.2, 0.84), 0.009, 0.002, 7)
    # rungs to the loft over the front bench, a clock, and the jobs on a board
    for y in (2.72, 3.02, 3.3):
        t.wood('rungs', PALE, 'x').bar((0.98, y, zf - 0.07), (1.26, y, zf - 0.07), 0.018, 0.004, 9)
        for x in (1.0, 1.24):
            t.metal('rung feet', 'brass', fine=True).bar((x, y, zf - 0.07), (x, y, zf + 0.03), 0.01, 0, 6)
    c = V(0.72, 3.1, zf)
    t.metal('clocks', 'brass').lathe([[0.03, -0.02], [0.11, -0.02], [0.116, 0.0], [0.112, 0.03], [0.1, 0.034], [0.096, 0.018]], c, -Z, 24, hint=Y).ball(c + V(-0.05, 0.12, -0.005), 0.026, 10, 6).ball(c + V(0.05, 0.12, -0.005), 0.026, 10, 6)
    t.paint('dial faces', CREAM).bar(c, c - Z * 0.016, 0.098, 0, 24)
    for i in range(12):
        a = i * math.tau / 12
        d = V(-math.sin(a), math.cos(a), 0)
        t.metal('dial marks', 'coal', fine=True).bar(c + d * (0.07 if i % 3 == 0 else 0.08) - Z * 0.0175, c + d * 0.09 - Z * 0.0175, 0.0032 if i % 3 == 0 else 0.002, 0, 4)
    for n, l, w in (('clock hour', 0.05, 0.0042), ('clock minute', 0.078, 0.0028)):
        s = t.spin(n, c, -Z, 0)
        t.metal('hands', 'coal', s, True).bar(c - V(0, 0.012, 0.021 + w), c + V(0, l, -0.021 - w), w, 0, 4)
    t.metal('hands', 'brass', fine=True).ball(c - Z * 0.024, 0.007, 8, 5)
    c = V(0.72, 2.8, zf + 0.012)
    t.wood('job boards', DARK, 'y').block(c, (0.13, 0.16, 0.008), 0.008)
    t.metal('clips', 'brass', fine=True).block(c + V(0, 0.142, -0.014), (0.04, 0.014, 0.008), 0.005)
    t.paint('job sheets', CREAM, fine=True).cube(c + V(0.003, -0.008, -0.009), (0.112, 0.137, 0.0012), about(Z, 1.5))
    t.picture('job', c + V(0, -0.006, -0.0125), (-0.108, 0, 0), (0, 0.134, 0))
    # over it all the edge of the loft
    t.wood('loft edges', TIMBER, 'x').block((0, 3.4, 0.9), (1.38, 0.05, 0.022), 0.01)


def loft(t):
    """A second bed over the cab, as high as somebody who sits. The ceiling is a sky."""
    y = 3.5
    p = shut(mirrored([(0, 3.08), (0.8, 3.06), (1.2, 2.5), (1.27, 1.0), (0, 1.0)]))
    t.lay(t.weave('mattresses', CREAM, 'stripe', 0.5), cast(p, 0.05, ((0, 0.6), (0.02, 0.9), (0.05, 1.0))), plan((0, y + 0.03, 0)))
    rng = np.random.default_rng(9)
    bump = [(rng.uniform(-1, 1), rng.uniform(1.1, 2.4), rng.uniform(0.1, 0.22), rng.uniform(-0.01, 0.045)) for _ in range(20)]

    def soft(x, z):
        h = np.full(len(x), 0.05)
        for a, b, r, k in bump:
            h += k * np.exp(-((x - a) ** 2 + (z - b) ** 2) / r**2)
        return h

    q = shut([(-1.2, 1.02), (0.55, 1.02), (0.5, 2.35), (-1.17, 2.35)])
    t.lay(t.weave('quilts', BLUE, 'plaid', 1.0), cast(q, soft, ((0, 0.25), (0.02, 0.7), (0.06, 1.0)), step=0.1, low=0.01), plan((0, y + 0.08, 0)), crease=60)
    for x, k, kind, a in ((-0.5, CREAM, 'plain', 5), (0.12, OCHRE, 'knit', -12), (0.72, RUST, 'plaid', 20)):
        t.weave('pillows', k, kind).block((x, y + 0.155, 2.72), (0.24, 0.07, 0.15), 0.065, turn(-14, a, 0), seg=4)
    # a rail that keeps one in, with lights on it; a box for a lamp and a book
    t.wood('loft rails', TIMBER, 'x').bar((-1.24, 3.68, 0.93), (0.82, 3.68, 0.93), 0.02, 0.004, 9)
    for x in (-1.2, -0.5, 0.2, 0.8):
        t.wood('loft rails', TIMBER, 'y').bar((x, 3.44, 0.93), (x, 3.68, 0.93), 0.014, 0.002, 8)
    fl = 'fairy lit'
    for i, (a, b) in enumerate(((-1.2, -0.5), (-0.5, 0.2), (0.2, 0.8))):
        fairy(t, (a, 3.66, 0.905), (b, 3.66, 0.905), 5, 0.08, fl, (0, -0.02, 0), i)
    t.bulb('fairy', (-0.3, 3.55, 0.75), 1.6, 0.36, (1.0, 0.7, 0.38))
    t.wood('boxes', DARK, 'x').block((0.98, y + 0.17, 1.9), (0.14, 0.09, 0.2), 0.012)
    c = V(0.98, y + 0.262, 1.86)
    t.metal('lamp feet', 'brass').lathe([[0, 0], [0.04, 0], [0.036, 0.03], [0.02, 0.036]], c, Y, 12).lathe([[0.03, 0.12], [0.012, 0.14], [0, 0.14]], c, Y, 12)
    t.paint('bulbs off', CREAM).lathe([[0.02, 0.036], [0.032, 0.05], [0.032, 0.11], [0.02, 0.12]], c, Y, 12)
    t.light('dim bulbs', '#ffcf84', t.lit('loft lit', 'loft')).lathe([[0.021, 0.036], [0.034, 0.05], [0.034, 0.11], [0.021, 0.12]], c, Y, 12, soft=80)
    t.bulb('loft', c + V(-0.05, 0.1, 0), 1.8, 0.8, (1.0, 0.72, 0.4))
    t.weave('books', PLUM).cube((0.96, y + 0.275, 2.02), (0.06, 0.012, 0.045), turn(0, 12, 0)).cube((0.965, y + 0.298, 2.02), (0.055, 0.011, 0.042), turn(0, -8, 0), colour=GREEN)
    # stars that soaked up the light of the day: the sky over the place he comes from
    r = np.random.default_rng(12)
    for i in range(26):
        x, z = r.uniform(-0.8, 0.8), r.uniform(1.15, 2.3)
        s = r.uniform(0.008, 0.017)
        yy = 4.335 + (2.35 - z) * 0.0157 - 0.1
        t.light('dim stars', '#cfe3b0').cube((x, yy, z), (s, 0.0015, s * 0.28), turn(0, r.uniform(0, 90), 0)).cube((x, yy, z), (s * 0.28, 0.0015, s), turn(0, r.uniform(0, 90), 0))
    # the lantern in the middle of the room: it hangs from the beam and swings both ways
    h = V(0, 4.27, -0.72)
    a = t.hinge('lantern x', h, X, -40, 40)
    a = t.hinge('lantern z', h, Z, -40, 40, a)
    t.metal('lanterns', 'brass', a).hoop(h - V(0, 0.02, 0), Z, 0.022, 0.005, 10, 5).bar(h - V(0, 0.04, 0), h - V(0, 0.14, 0), 0.004, 0, 5)
    s = h - V(0, 0.4, 0)
    t.metal('lanterns', 'brass', a).lathe([[0, 0], [0.075, 0], [0.08, 0.02], [0.06, 0.035], [0, 0.035]], s, Y, 14).lathe([[0.06, 0.19], [0.078, 0.2], [0.05, 0.24], [0.02, 0.265], [0, 0.265]], s, Y, 14)
    for i in range(4):
        d = about(Y, 45 + 90 * i) @ X
        t.metal('lanterns', 'brass', a, True).bar(s + d * 0.066 + V(0, 0.03, 0), s + d * 0.066 + V(0, 0.2, 0), 0.0045, 0, 5)
    t.paint('bulbs off', CREAM, a).bar(s + V(0, 0.035, 0), s + V(0, 0.13, 0), 0.02, 0.004, 9)
    t.light('dim bulbs', '#ffce7e', t.lit('lantern lit', 'main', a)).lathe([[0.024, 0.036], [0.04, 0.06], [0.04, 0.16], [0.024, 0.19]], s, Y, 12, soft=80)
    t.bulb('main', s + V(0, 0.1, 0), 3.4, 1.0, (1.0, 0.77, 0.47), a)


def front_seats(t):
    """What makes the cab his: a charm on the mirror, a blanket over the other seat, a flask, a map in the door."""
    h = V(-0.02, 3.2, 3.09)
    a = t.hinge('charm x', h, X, -50, 50)
    a = t.hinge('charm z', h, Z, -50, 50, a)
    t.tray('cords', 'rubber', '#6b3a2c', a, True).bar(h, h - V(0, 0.11, 0), 0.003, 0, 4)
    c = h - V(0, 0.14, 0)
    t.metal('charms', 'brass', a).hoop(c, Z, 0.026, 0.006, 14, 5)
    t.light('dim charms', '#7fc6d6', a).ball(c, 0.017, 8, 6)
    t.weave('tassels', RUST, 'plain', 0, a).lathe([[0.004, 0], [0.012, -0.012], [0.015, -0.07], [0, -0.07]][::-1], c - V(0, 0.03, 0), Y, 8)
    b = t.weave('seat blankets', GREEN, 'plaid', 1.0)
    s = V(-0.56, 0, 2.06)
    b.block(s + V(0, 2.62, -0.335), (0.262, 0.3, 0.02), 0.018, turn(-9, 0, 0)).block(s + V(0, 2.93, -0.3), (0.262, 0.018, 0.085), 0.016, turn(-9, 0, 0)).block(s + V(0, 2.8, -0.235), (0.262, 0.14, 0.012), 0.01, turn(-9, 0, 0))
    t.weave('pillows', OCHRE, 'knit').block(s + V(0.05, 2.42, -0.14), (0.15, 0.12, 0.045), 0.04, turn(-16, 0, 8), seg=3)
    f = V(-0.2, 1.9, 1.62)
    t.metal('flasks', GREEN).lathe([[0, 0], [0.045, 0], [0.047, 0.01], [0.047, 0.2], [0.032, 0.24], [0.032, 0.25]], f, Y, 14)
    t.metal('flasks', 'pale steel').lathe([[0.034, 0.245], [0.036, 0.25], [0.036, 0.31], [0.03, 0.315], [0, 0.315]], f, Y, 14)
    t.picture('sheet', (-0.7, 2.69, 3.0003), (-0.136, 0, 0), tuple(turn(14, 0, 4) @ V(0, 0.117, 0)))


def snug():
    t = Room('snug', 'Inside the Burrow', 4.2, kind='inside', about='Where he lives', bulbs=[], pictures=[], cut=0.45)
    lining(t)
    bed(t)
    dinette(t)
    upper(t)
    stove(t)
    kitchen(t)
    entry(t)
    loft(t)
    front_seats(t)
    return t


ALL = [snug]
