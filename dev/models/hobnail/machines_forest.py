# What the machines of the forest work at: the Long Bough, two great trees whose boughs were grafted into one, which a Dawdle hangs
# from; the Old Man, a tree that fell before anybody was here and is being sawn up from one end; and the Stage, where the ropeway
# puts its logs down. The Long Bough keeps the way along its bough in `way`, so that the game knows where hands can go.
import math

import numpy as np

import folk
import homes
import organs
from machines_wood import trunk_
from castings import Forge, Polygon, V, X, Y, Z, about, cast, curve, ellipsoid, front, lofted, plan, prism, skin, unit

BARK, PALE, RING, TOP, UNDER = '#5f5348', '#c39a6a', '#a87c4f', '#6f8163', '#46584a'


def tube(t, pts, radii, colour, bone='base', name='trunks', sides=12, seed=1, rough=0.07, mat='bark', cut=(False, False)):
    """A trunk or a limb: rings along a path, with ridges in the bark that run all the way along it."""
    q = np.random.default_rng(seed)
    P = [np.asarray(p, float) for p in pts]
    ridge = q.uniform(1 - rough, 1 + rough, sides) - np.array([rough * 0.8 if sides > 14 and k % 3 == 0 else 0 for k in range(sides)])
    rings, hint = [], None
    for i, (p, r) in enumerate(zip(P, radii)):
        w = unit(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)])
        u = unit(np.cross(w, V(0.13, 0.2, 1) if hint is None else np.cross(hint, w)))
        u = unit(hint - w * (hint @ w)) if hint is not None else u
        hint = u
        v = np.cross(w, u)
        rings.append([p + (u * math.cos(k / sides * math.tau) + v * math.sin(k / sides * math.tau)) * r * ridge[k] * q.uniform(0.985, 1.015) for k in range(sides)])
    t.put(lofted(rings), front(), colour, bone, name, mat, 22)
    for on, p, w, r in ((cut[0], P[0], unit(P[0] - P[1]), radii[0]), (cut[1], P[-1], unit(P[-1] - P[-2]), radii[-1])):
        if on:
            face(t, p, w, r, bone)
    return rings


def face(t, p, w, r, bone='base'):
    """A sawn face with its years on it."""
    t.paint('cuts', PALE, bone).lathe([[r * 0.95, 0], [r * 0.6, r * 0.02], [0, r * 0.024]], p, w, 18)
    for k in (0.72, 0.46, 0.22):
        t.paint('year rings', RING, bone).lathe([[r * k, r * 0.012], [r * (k - 0.02), r * 0.045], [r * (k - 0.06), r * 0.02]], p, w, 18)


def leaves(t, c, r, high, seed, bone='base'):
    """A cloud of leaves: domed above, nearly flat below, light on top."""
    q = np.random.default_rng(seed)
    a = q.uniform(0, 9, 3)
    m = ellipsoid((0, 0, 0), 1.0, 20).warp(lambda p: (lambda x, y, z: (lambda k: (x * k * r + c[0], (y * k if y > 0 else y * 0.32) * high + c[1], z * k * r + c[2]))(1 + 0.2 * math.sin(x * 3.1 + a[0]) * math.cos(z * 2.7 + a[1]) + 0.13 * math.sin(y * 5 + x * 4 + a[2])))(*p))
    P, N, T = skin(m, 6)
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    ny = n[:, 1] / np.maximum(np.linalg.norm(n, axis=1), 1e-9)
    for colour, ok in ((TOP, ny > 0.5), ('#5b6e57', (ny <= 0.5) & (ny > 0.02)), (UNDER, ny <= 0.02)):
        if ok.any():
            F = T[ok]
            t.tray('leaves', 'leaf', colour, bone)._add(P[F].reshape(-1, 3), N[F].reshape(-1, 3), np.arange(F.size).reshape(-1, 3), None, False)


HALF, HIGH = 66.0, 78.0


def bough_at(z):
    """Where the middle of the grafted bough is and how thick it is, z metres from the graft."""
    k = abs(z) / HALF
    return V(2.4 * math.sin(z / 19.0), HIGH + 4.6 * (1 - k * k) + 0.7 * math.sin(z / 11.0), z), 1.95 + 1.5 * k ** 2.6 + 0.34 * math.exp(-(z / 3.2) ** 2)


def bough():
    t = Forge('bough', 'The Long Bough', 170, kind='tree', about='Two trees whose boughs were tied together three hundred years ago, so that a Dawdle could cross')
    K, B, O = 'dark iron', 'brass', 'signal'
    q = np.random.default_rng(3)

    def girth(y):
        return 6.6 - 2.6 * y / 130 + 5.2 * math.exp(-(y + 3) / 8.0)

    for s in (1, -1):
        c = V(0, 0, s * (HALF + 1.5))
        mid = lambda y: c + V(1.6 * math.sin(y / 37 + s), y, s * 1.4 * math.sin(y / 45))
        ys = [-14, -4, 1, 4, 8, 14, 24, 38, 54, 70, 84, 98, 114, 132, 146]
        tube(t, [mid(y) for y in ys], [girth(y) * (1 if y < 100 else 1 - (y - 100) / 75) for y in ys], BARK, sides=18, seed=11 + s, rough=0.09)
        for i in range(8):  # roots
            a = i / 8 * math.tau + q.uniform(-0.25, 0.25)
            d, e, r = V(math.cos(a), 0, math.sin(a)), V(math.cos(a + 0.3), 0, math.sin(a + 0.3)), q.uniform(17, 25)
            tube(t, [c + d * 4 + Y * 13, c + d * 8.6 + Y * 5.4, c + d * r * 0.62 + e * 3 + Y * 1.2, c + e * r - Y * 3.5], [2.2, 2.5, 1.7, 0.6], BARK, name='roots', sides=7, seed=50 + i)
        for i in range(8):  # limbs, high up, each with its cloud
            y = 98 + i * 6.2
            a = i * 2.4 + 0.7 * s
            L = (34 - i * 2.0) * q.uniform(0.85, 1.1)
            p = mid(y)
            e = p + V(math.cos(a) * L, 9 + q.uniform(0, 6), math.sin(a) * L)
            tube(t, [p, p + V(math.cos(a) * L * 0.45, 2.0, math.sin(a) * L * 0.45), e], [2.6 - i * 0.16, 1.7 - i * 0.1, 0.7], BARK, name='limbs', sides=7, seed=70 + i)
            leaves(t, e, (22 - i * 0.9) * q.uniform(0.85, 1.12), 10.5, 90 + i + 20 * (s > 0))
        leaves(t, mid(146), 19, 17, 140 + s)
        # limbs that a Dawdle has had already: stubs with pale faces, all round, within reach of its saw
        for i in range(9):
            y, a = q.uniform(34, 92), q.uniform(0, math.tau)
            d = unit(V(math.cos(a), 0.22, math.sin(a)))
            if d[2] * s < -0.5 and y > 60:
                continue
            r = q.uniform(0.7, 1.5)
            p = mid(y) + d * (girth(y) - 0.8)
            tube(t, [p, p + d * q.uniform(2.6, 4.6)], [r * 1.25, r], BARK, name='stubs', sides=8, seed=160 + i, cut=(False, True))
    # ------------------------------------------------------------ the bough itself, rubbed smooth where it is held
    zs = np.linspace(-HALF - 2, HALF + 2, 47)
    at = [bough_at(z) for z in zs]
    tube(t, [p for p, _ in at], [r for _, r in at], BARK, name='boughs', sides=12, seed=5, rough=0.035)
    for z in np.linspace(-45, 45, 31):
        p, r = bough_at(z + q.uniform(-1, 1))
        a = q.uniform(0.3, 2.84)
        n = V(math.cos(a), math.sin(a), 0)
        t.paint('rubbed bark', '#86725a' if q.random() < 0.6 else '#74634f').block(p + n * r * 0.955, (0.5, 0.14, q.uniform(0.7, 1.9)), 0.1, about(Z, math.degrees(a) - 90))
    # the limb that grows back: straight, level, as deep under the bough as the tongs of a Dawdle hang. It takes 22 m of it at a time
    x, deep = bough_at(-14)[0][0], bough_at(-14)[0][1] - 39.35
    tube(t, [V(x + 1.2, deep - 1.2, -HALF), V(x + 0.3, deep - 0.3, -52), V(x, deep, -44), V(x, deep, -35.8)], [2.1, 1.35, 1.1, 1.0], BARK, name='limbs', sides=11, seed=402, cut=(False, True))
    lb = t.load('limb', V(x, deep, -36), 'log', grows=True)
    tube(t, [V(x, deep, z) for z in (-36, -29, -21, -14)], [1.0, 1.0, 0.98, 0.98], '#6a5a4c', lb, name='limbs', sides=11, seed=402)
    for z, a in ((-15.2, 60), (-18, 200), (-23, 320), (-28, 110)):  # new shoots on it
        d = V(math.cos(math.radians(a)), math.sin(math.radians(a)), 0.4)
        t.paint('shoots', '#7a6a52', lb).bar(V(x, deep, z) + d * 0.8, V(x, deep, z) + d * 2.4, 0.09, 0.05, 5)
        t.tray('leaves', 'leaf', TOP, lb).lathe([[0, -0.5], [0.75, 0], [0, 0.6]], V(x, deep, z) + d * 2.5, unit(d), 6)
    for z in (-4.6, 0, 4.6):  # the graft: three iron bands, and wedges
        p, r = bough_at(z)
        t.metal('graft bands', K).lathe([[r * 1.0, -0.42], [r * 1.05, -0.42], [r * 1.05, 0.42], [r * 1.0, 0.42]], p, Z, 18)
        t.metal('graft bolts', B).lathe([[0, 0], [0.32, 0], [0.32, 0.4], [0, 0.5]], p - Y * r * 1.03, -Y, 8)
    rng = np.random.default_rng(8)
    for z in list(np.linspace(-64, -50, 12)) + list(np.linspace(50, 64, 12)):  # beards of moss near the trunks, where nothing rubs them off
        p, r = bough_at(z)
        for x in (-0.6, 0, 0.6):
            t.tray('moss', 'plain', '#7c8655' if rng.random() < 0.6 else '#66745a').lathe([[0, -0.3], [0.45, 0], [0.34, 2], [0, rng.uniform(3, 9)]], p + V(x * r, -r * 0.75, rng.normal() * 0.4), -Y, 4)
    # ------------------------------------------------------------ up one trunk goes a stair, to a landing with a home on it
    s = -1
    c = lambda y: V(1.6 * math.sin(y / 37 + s), y, s * (HALF + 1.5) + s * 1.4 * math.sin(y / 45))
    top, n = 73.6, 232
    a0 = 2.2
    rail = []
    for i in range(n):
        y = 0.16 + i * (top - 0.1) / n
        r = girth(y) + 0.75 if y > 9 else max(girth(y) + 0.75, 10.2 - y * 0.2)
        a = a0 + i * 0.0885
        d = V(math.cos(a), 0, math.sin(a))
        p = c(y) + d * (r + 0.35)
        t.tray('treads', 'hull', 'timber').cube(p, (1.25, 0.07, 0.46), about(Y, -math.degrees(a)))
        if i % 5 == 0:
            t.metal('tread arms', K).bar(c(y) + d * (r - 1.6) - Y * 1.3, p + d * 0.9 - Y * 0.08, 0.09, 0, 5)
        if i % 4 == 0:
            rail.append(p + d * 1.15 + Y * 0.05)
        if i % 23 == 11:
            t.lamp(p - d * 0.9 + Y * 2.5, d, 0.16, 'glow')
    t.rail(rail, 1.05, 'base', B, 9, 0.035)
    # the landing: a ring round the trunk
    y, cc = top, c(top)
    R = 11.6
    ring = Polygon([(math.cos(k / 28 * math.tau) * R, math.sin(k / 28 * math.tau) * R) for k in range(28)])
    hole = Polygon([(math.cos(k / 16 * math.tau) * 4.6, math.sin(k / 16 * math.tau) * 4.6) for k in range(16)])
    a1 = a0 + (n - 1) * 0.0885
    gap = Polygon([(math.cos(a1 - b) * r, math.sin(a1 - b) * r) for r, b in ((5.4, -0.02), (8.6, -0.02), (8.6, 0.45), (8.6, 0.95), (5.4, 0.95), (5.4, 0.45))])
    t.put(prism(ring.difference(hole).difference(gap), -0.18, 0), plan(cc), 'timber', name='landings', mat='hull')
    t.metal('landing rims', K).hoop(cc - Y * 0.12, Y, R, 0.2, 28, 5)
    for k in range(10):
        d = V(math.cos(k / 10 * math.tau + 0.2), 0, math.sin(k / 10 * math.tau + 0.2))
        t.metal('landing arms', K).bar(cc + d * 4.4 - Y * 7.5, cc + d * (R - 0.8) - Y * 0.3, 0.24, 0.02, 6)
    t.rail([cc + V(math.cos(k / 24 * math.tau) * (R - 0.25), 0, math.sin(k / 24 * math.tau) * (R - 0.25)) for k in range(24)], 1.05, 'base', B, 3, 0.035, closed=True)
    for k, (deg, col, roof) in enumerate(((200, 'mustard', 'moss'), (268, 'cream', 'hull red'), (336, 'teal', 'moss'))):
        d = V(math.cos(math.radians(deg)), 0, math.sin(math.radians(deg)))
        homes.home(t, 'base', cc + d * 7.7, (2.3, 1.8, 1.7), col, roof, about(Y, 90 - deg), seed=300 + k, foot=0.0, floors=1)
    folk.figure(t, 'base', cc + V(3.2, 0, 9.0), 10, 'moss', 'hard', None, dict(armL=-60))
    folk.figure(t, 'base', cc + V(-2.6, 0, 9.6), -20, 'rust', 'hard', None, {})
    t.lamp(cc + V(6.5, 2.9, 7.4), V(0, -1, 0), 0.3, 'glow')
    t.metal('lamp posts', K).bar(cc + V(6.5, 0, 7.4), cc + V(6.5, 3.1, 7.4), 0.07, 0, 6)
    t.info['limb'] = [round(float(v), 3) for v in (x, deep, -14)]
    t.info['way'] = [[round(float(v), 3) for v in (z, *bough_at(z)[0][:2], bough_at(z)[1])] for z in np.linspace(-60, 60, 61)]
    t.info['cut'] = 9
    t.seat('landing', cc + V(0.6, 0.05, 9.4))
    t.seat('foot', c(0) + V(16, 0.4, 14))
    return t


def felled():
    """The Old Man: 150 m of it lie there still. The cut end is at the right, the roots stand up at the left."""
    t = Forge('felled', 'The Old Man', 34, kind='town', about='It fell before there was anybody to hear it. They have been sawing at it for ninety years, and live in what is left')
    K, B, O, M_ = 'dark iron', 'brass', 'signal', 'mustard'
    q = np.random.default_rng(21)
    AX = 7.2

    def thick(x):
        return 7.4 + 2.3 * max(0, (30 - x) / 110) + 2.6 * math.exp(-(x + 80) / 9.0)

    # the bark stands in long plates with furrows between them
    N = 44
    plate = q.uniform(0.985, 1.05, N) - np.array([0.055 if k % 3 == 0 else 0 for k in range(N)])
    rings = [[V(x, AX + 0.4 * math.sin(x / 21), 0.9 * math.sin(x / 33)) + V(0, math.sin((k + 0.5 * math.sin(x / 17)) / N * math.tau), math.cos((k + 0.5 * math.sin(x / 17)) / N * math.tau)) * thick(x) * (plate[k] + q.uniform(-0.012, 0.012)) for k in range(N)] for x in np.linspace(-82, 46, 17)]
    m = lofted(rings)
    # an arch sawn through it, high enough for the camper
    TX = -21.0
    arch = Polygon([(-3.6, -4), (3.6, -4), (3.6, 3.3), (2.7, 5.0), (0, 6.0), (-2.7, 5.0), (-3.6, 3.3)])
    m = m - prism(arch, -14, 14).translate((TX, 0, 0))
    t.put(m, front(), BARK, name='trunks', mat='bark', crease=9)
    for z in (-9.0, 9.0, -3, 3):  # shored up with timber
        out = arch.buffer(0.02)
        t.put(prism(out.difference(arch.buffer(-0.5)).intersection(Polygon([(-5, 0), (5, 0), (5, 7), (-5, 7)])), -0.4, 0.4), front((TX, 0, z * 0.93)), PALE if abs(z) > 5 else 'timber', name='shores')
        t.lamp((TX, 5.1, z), -Y, 0.22, 'glow')
    # the saw cut: the end, a slice that is nearly through, and two rounds that are off
    end = 46.0
    c = V(end, AX + 0.4 * math.sin(end / 21), 0.9 * math.sin(end / 33))
    face(t, c, X, thick(end) * 0.98)
    tube(t, [c + X * 0.7, c + X * 4.6], [thick(end), thick(end) * 0.99], BARK, name='rounds', sides=22, seed=33, cut=(True, True))
    tube(t, [V(60.5, 7.3, 6.0), V(62.6, 7.3, 9.4)], [7.3, 7.2], BARK, name='rounds', sides=20, seed=34, cut=(True, True))
    tube(t, [V(64, -0.3, -11.5), V(64, 3.6, -11.5)], [7.2, 7.1], BARK, name='rounds', sides=20, seed=35, cut=(False, True))
    for a in range(3):  # split into wedges with a wedge still in it
        t.metal('wedges', 'pale steel').lathe([[0, 0], [0.5, 0], [0.24, 0.9], [0, 0.9]], V(64, 3.6, -11.5) + about(Y, a * 60 + 14) @ V(4.4, 0, 0), Y, 5)
        t.paint('splits', '#7d5c3c').cube(V(64, 3.66, -11.5), (6.3, 0.03, 0.09), about(Y, a * 60 + 14))
    # roots, torn out and standing up like a hand
    for i in range(17):
        a = i / 17 * math.tau + q.uniform(-0.12, 0.12)
        d = V(0, math.sin(a), math.cos(a))
        R = q.uniform(15, 25) * (1.0 if d[1] > -0.15 else 0.62)
        b = V(-81, AX, 0)
        e = V(q.uniform(-7, 1), 0, 0)
        if d[1] * R < -8.5:
            R = 8.5 / abs(d[1])
        tw = V(0, math.sin(a + 0.35), math.cos(a + 0.35))
        tube(t, [b + d * 6 + X * 6, b + d * 9.6, b + d * R * 0.72 - X * 4 + tw * 1.5, b + tw * R + e - X * 3], [2.6, 2.3, 1.2, 0.25], '#57483b', name='roots', sides=7, seed=200 + i)
    t.put(ellipsoid((0, 0, 0), 1, 18).scale((3.4, 9.8, 9.8)).translate((-82, AX, 0)), front(), '#4a3e35', name='earth', mat='bark', crease=10)
    # limbs it still has, sawn short, and what grows on it now
    for x, a, r in ((-52, 62, 2.0), (-38, 118, 1.7), (-6, 70, 1.9), (10, 112, 1.6), (26, 74, 1.4)):
        d = V(0.1, math.sin(math.radians(a)), math.cos(math.radians(a)))
        p = V(x, AX, 0) + d * (thick(x) - 1.2)
        tube(t, [p, p + d * 3.4, p + d * 6.0 + X * 0.6], [r * 1.35, r * 1.05, r], BARK, name='limbs', sides=9, seed=int(230 + x), cut=(False, True))
    for i in range(24):
        x, a = q.uniform(-74, 40), math.radians(q.uniform(40, 140))
        if abs(x - TX) < 1:
            continue
        p = V(x, AX, 0) + V(0, math.sin(a), math.cos(a)) * (thick(x) - 0.15)
        t.tray('moss', 'plain', ['#7c8655', '#66745a', '#8c9160'][i % 3]).lathe([[0, 0.62], [1.3, 0.42], [2.1, 0.1], [1.9, -0.3]], p, unit(V(0, math.sin(a), math.cos(a))), 8)
    for x, hgt, sd in ((-66, 9, 1), (-57, 6.5, 2), (-12, 8, 3), (4, 6, 4), (19, 9.5, 5)):  # young trees that took root on it
        p = V(x, AX + thick(x) - 0.4, q.uniform(-2, 2))
        tube(t, [p, p + V(0.3, hgt * 0.5, 0.2), p + V(0.1, hgt, 0.5)], [0.34, 0.24, 0.12], BARK, name='saplings', sides=6, seed=260 + sd)
        for g in range(3):
            leaves(t, p + V(q.uniform(-1.4, 1.4), hgt * (0.62 + 0.2 * g), q.uniform(-1.4, 1.4)), hgt * (0.3 - 0.05 * g), hgt * 0.15, 270 + sd * 5 + g)
    # ------------------------------------------------------------ people live in it: airlocks and round windows in the bark, stove pipes on top
    for sz in (1, -1):
        for i, x in enumerate((-66, -58.5, -50, -42.5, -34) if sz > 0 else (-62, -53, -44, -36)):
            r = thick(x)
            for y in (3.1, 7.0, 10.6):
                if y > 9 and i % 2:
                    continue
                n = V(0, (y - AX) / r, sz * math.sqrt(max(0.1, 1 - ((y - AX) / r) ** 2)))
                p = V(x + (y - 6) * 0.35, AX + 0.4 * math.sin(x / 21), 0.9 * math.sin(x / 33)) + n * (r * 1.03)
                t.metal('window rings', B).hoop(p, n, 0.92, 0.16, 14, 6)
                t.light('round windows', '#b9772f', 'base', False).lathe([[0, 0.06], [0.84, 0.04], [0.84, -0.1]], p, n, 12)
                t.metal('window bars', K).cube(p + n * 0.08, (0.05, 0.86, 0.05), about(X, -math.degrees(math.asin(n[1])) * sz)).cube(p + n * 0.08, (0.86, 0.05, 0.05), about(X, -math.degrees(math.asin(n[1])) * sz))
        for x, col in (((-62.4, 'signal'), (-46.2, 'cobalt'), (-29.6, 'mustard')) if sz > 0 else ((-57.4, 'mint'), (-40.0, 'hull red'))):
            zz = sz * thick(x) * 0.93
            t.tray('door frames', 'hull', K).cube((x, 1.55, zz), (1.35, 1.65, 1.6))
            t.tray('doors', 'pane', 'deep cobalt').cube((x, 1.5, zz + sz * 1.62), (0.75, 1.3, 0.04))
            t.paint('door rims', col).cube((x, 2.95, zz + sz * 1.7), (1.1, 0.14, 0.14)).cube((x - 0.95, 1.5, zz + sz * 1.7), (0.14, 1.45, 0.12)).cube((x + 0.95, 1.5, zz + sz * 1.7), (0.14, 1.45, 0.12))
            t.lamp((x, 3.35, zz + sz * 1.9), V(0, -0.6, sz), 0.18, 'glow')
            t.metal('ramps', K).cube((x, 0.07, zz + sz * 2.4), (1.0, 0.07, 0.9))
    for x in (-60, -47.5, -35):
        t.metal('stove pipes', K).bar((x, AX + thick(x) - 1, 1.5), (x, AX + thick(x) + 3.4, 1.5), 0.34, 0.03, 9).lathe([[0, 0.8], [0.72, 0.34], [0.72, 0.2], [0.34, 0.2]], (x, AX + thick(x) + 3.4, 1.5), Y, 12)
    t.info['smokes'] = [[x, round(AX + thick(x) + 4.4, 2), 1.5] for x in (-60, -47.5, -35)]
    # a stair to the top, and a walk along it to the saw
    zt = thick(-4) + 1.4
    organs.climb(t, [V(-14, 0, zt + 1.5), V(-5.5, 5.2, zt + 1.5), V(3.5, 10.6, zt + 0.4), V(12.5, AX + thick(12) + 0.35, 4.6)], 1.3)
    walk = [V(x, AX + thick(x) + 0.36, 3.4 if x < 30 else 3.0) for x in (12.5, 20, 28, 36, 42)]
    for a, b in zip(walk, walk[1:]):
        t.tray('walks', 'hull', 'timber').cube((a + b) / 2, (float(np.linalg.norm(b - a)) / 2 + 0.05, 0.07, 0.95), about(Z, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))))
    t.rail([p + V(0, 0.07, 0.9) for p in walk], 1.05, 'base', B, 2.4, 0.035)
    organs.crane(t, 'crane', V(33, AX + thick(33) - 0.4, -1.6), 9, 26, M_, lean=34)
    # ------------------------------------------------------------ the great frame saw: a portal on rails over the trunk, with a blade that goes up and down
    g = t.slide('saw', (48.7, 0, 0), X, -9, 2.4)
    for s in (1, -1):
        t.metal('rails', K).cube((44, 0.14, 13.5 * s), (13, 0.14, 0.34))
        t.tray('bogies', 'hull', K, g).block((48.7, 1.0, 13.5 * s), (3.2, 0.8, 1.0), 0.15)
        t.truss((48.7, 1.6, 13.5 * s), (48.7, 25.0, 11.6 * s), 2.6, 1.8, 0.2, 9, g, M_, side=(1, 0, 0))
        t.lamp((49.8, 17, 11.2 * s), V(0.3, -0.7, -s), 0.42, 'glow', g)
    t.put(cast(curve([(-13.4, 24.4, 1), (-12.6, 27.0), (0, 30.4), (12.6, 27.0), (13.4, 24.4, 1), (11.2, 24.6, 1), (0, 26.4), (-11.2, 24.6, 1)]), 1.3, ((0, 0.5), (0.3, 1))), (about(Y, 90), V(48.7, 0, 0)), M_, g, 'arches', 'hull')
    f = t.slide('blade', (48.7, 21, 0), Y, -13.5, 2.2, g)
    t.put(cast(curve([(-10.6, 21.6, 1), (-9.8, 23.2), (0, 24.0), (9.8, 23.2), (10.6, 21.6, 1), (9.6, 21.2, 1), (0, 22.2), (-9.6, 21.2, 1)]), 0.5, ((0, 0.5), (0.2, 1))), (about(Y, 90), V(48.7, 0, 0)), O, f, 'blade frames', 'paint')
    w = t.slide('stroke', (48.7, 21, 0), Z, -1.4, 1.4, f)
    t.metal('blades', 'pale steel', w).cube((48.7, 20.4, 0), (0.09, 0.95, 9.4))
    for i in range(26):
        t.metal('teeth', 'pale steel', w).cube((48.7, 19.4, -9 + i * 0.72), (0.09, 0.26, 0.26), about(X, 45))
    for s in (1, -1):
        t.rope(g, (48.7, 27.0, 9.0 * s), f, (48.7, 23.0, 9.0 * s), 0.09)
    t.paint('cabs', 'teal', g).block((51.4, 21.4, 9.4), (1.3, 1.5, 1.7), 0.3)
    t.windows((52.75, 21.7, 9.4), 2.6, 1.6, about(Y, 90), g)
    # sawdust: a hill of it under the cut, with a shovel for scale
    for (x, z, r, h) in ((49, 9.6, 5.2, 2.6), (50.5, -9.2, 4.4, 2.0), (55, 1, 3.6, 1.0)):
        t.paint('sawdust', '#c9a878').lathe([[0, h], [r * 0.3, h * 0.82], [r * 0.7, h * 0.3], [r, -0.1]], (x, 0, z), Y, 14)
    for p, yaw, su, ps in (((43.4, AX + thick(42) + 0.42, 3.2), 90, 'rust', dict(armR=-70)), ((30, AX + thick(30) + 0.42, 3.5), 40, 'moss', {}), ((57.5, 0, -4.0), 120, 'moss', dict(armL=-90, foreL=-30)), ((60.6, 3.7, -9.2), -60, 'plated', dict(armR=-120)), ((-24, 0, 12.5), 20, 'visor', {}), ((-54, 0, 12.6), 160, 'rust', dict(armL=-40))):
        folk.figure(t, 'base', p, yaw, su, 'tube' if su == 'visor' else 'hard', None, ps)
    t.info['cut'] = 7
    t.info['stance'] = {'crane': 0.3}
    t.seat('top', (20, AX + thick(20) + 0.45, 3.4))
    t.seat('arch', (TX, 0.1, 13.5))
    return t


def stage():
    """Where the ropeway puts logs down or takes them up. Its cable goes over it at y = 0, so the feet go down far enough for any ground."""
    t = Forge('stage', 'The Stage', 60, kind='town', about='The tram stops over it, opens its tongs, and the chain takes the log the rest of the way')
    K, B, O, M_, W_ = 'dark iron', 'brass', 'signal', 'mustard', 'timber'
    top, low = -28.2, -78.0
    # four legs of whole trunks, braced
    feet = [(-6.0, -15.0), (13.0, -15.0), (13.0, 15.0), (-6.0, 15.0)]
    P = lambda i, y: V(feet[i][0] * (1 + (top - y) * (0.012 if feet[i][0] > 0 else 0.022)), y, feet[i][1] * (1 + (top - y) * 0.007))
    for i in range(4):
        tube(t, [P(i, low), P(i, -50), P(i, top)], [1.0, 0.92, 0.8], '#6a5443', name='legs', sides=9, seed=20 + i)
        for y in (-36, -47, -58):
            t.metal('leg bands', K).hoop(P(i, y), Y, 0.98, 0.11, 12, 5)
    for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
        for y0, y1 in ((-28, -40), (-40, -52), (-52, -64), (-64, -76)):
            t.paint('braces', W_).bar(P(a, y0), P(b, y1), 0.32, 0.03, 7).bar(P(b, y0), P(a, y1), 0.32, 0.03, 7)
            t.paint('ledgers', W_).bar(P(a, y1), P(b, y1), 0.36, 0.03, 7)
    # the deck, with cradles the log is set down in
    t.tray('decks', 'hull', W_).cube((3.5, top - 0.3, 0), (10.6, 0.3, 17.5))
    for x in np.linspace(-6.4, 13.4, 9):
        t.paint('joists', '#6a5443').cube((x, top - 0.85, 0), (0.22, 0.32, 17.2))
    for z in (-10.5, -3.5, 3.5, 10.5):
        t.put(cast(curve([(-2.6, top, 1), (-2.4, top + 4.0, 1), (-1.9, top + 4.0, 1), (-1.5, top + 2.75), (0, top + 2.5), (2.2, top + 2.3), (12.6, top - 0.1, 1), (12.6, top - 0.3, 1), (-2.6, top - 0.3, 1)]), 0.3, ((0, 0.6), (0.1, 1))), front((0, 0, z)), K, name='cradles', mat='metal')
    # a gallery as high as the one on the tram, so that one steps across, with a waiting room
    g = -16.0
    for z in (-14, 0, 14):
        t.paint('posts', W_).bar((8.2, top, z), (8.2, g, z), 0.3, 0.03, 7).bar((12.6, top, z), (12.6, g, z), 0.3, 0.03, 7).bar((8.2, top + 1, z), (12.6, g - 0.4, z), 0.2, 0.02, 6)
    t.tray('decks', 'hull', W_).cube((10.1, g - 0.12, 0), (3.3, 0.12, 15.2))
    t.rail([V(6.95, g, -15), V(6.95, g, -3.4)], 1.05, 'base', B, 2.6, 0.035)
    t.rail([V(6.95, g, 3.4), V(6.95, g, 15), V(13.2, g, 15), V(13.2, g, -11.6)], 1.05, 'base', B, 2.6, 0.035)
    homes.home(t, 'base', (10.9, g, 5.2), (3.0, 1.8, 2.0), 'mustard', 'hull red', about(Y, -90), seed=77, foot=0.0, floors=1)
    t.lamp((7.3, g + 3.0, 3.2), -Y, 0.3, 'glow')
    t.metal('lamp posts', K).bar((7.3, g, 3.2), (7.3, g + 3.2, 3.2), 0.08, 0, 6)
    t.metal('bells', B).lathe([[0, 0.3], [0.16, 0.28], [0.24, 0], [0.36, -0.36]], (7.3, g + 2.5, -3.2), Y, 12)
    t.metal('bell posts', K).bar((7.3, g, -3.2), (7.3, g + 3.2, -3.2), 0.07, 0, 6)
    organs.climb(t, [V(13.9, top, -14.5), V(13.9, -22.0, -5.5), V(13.9, g, -13.8)], 1.2)
    # stairs down, back and forth along the far side
    pts, y, z = [V(-7.6, top, 14)], top, 14.0
    while y > low + 8:
        y -= 6.5; z = -z
        pts.append(V(-7.6 - (top - y) * 0.13, y, z * 0.8))
    organs.climb(t, pts, 1.2)
    # ------------------------------------------------------------ the chain way: three beams from the deck to the ground, with dogs that hold a log
    a, b = V(13.4, top - 0.2, 0), V(58.0, low, 0)
    way = unit(b - a)
    L = float(np.linalg.norm(b - a))
    n = unit(V(-way[1], way[0], 0))
    for z in (-7.5, 0, 7.5):
        t.truss(a + V(0, -0.7, z), b + V(0, -0.7, z), 1.1, 1.3, 0.14, 20, 'base', K, side=(0, 0, 1))
        t.metal('chains', 'iron').cube((a + b) / 2 + V(0, 0, z) + n * 0.06, (L / 2, 0.07, 0.2), about(Z, math.degrees(math.atan2(way[1], way[0]))))
    for k in range(1, 5):
        p = a + way * L * k / 5
        if p[1] < -72:
            continue
        for z in (-7.5, 7.5):
            t.paint('props', W_).bar(p + V(0, -1.6, z), V(p[0], low, z * 1.1), 0.34, 0.03, 7)
        t.paint('ledgers', W_).bar(p + V(0, -1.8, -7.5), p + V(0, -1.8, 7.5), 0.3, 0.03, 7)
    sl = t.slide('chain', a, way, 0, L * 0.92)
    for z in (-7.5, 0, 7.5):
        t.put(cast(curve([(-0.5, 0.0, 1), (1.9, 0.0, 1), (1.9, 0.9, 1), (1.6, 0.9, 1), (1.45, 0.25), (-0.5, 0.18, 1)]), 0.2), (np.column_stack([way, n, np.cross(way, n)]), a + V(0, 0, z) + n * 0.1), O, sl, 'dogs')
    trunk_(t, t.load('log', a + way * 0.5 + n * 1.15, 'log', sl), a + way * 0.5 + n * 1.1 + V(0, 0, -11), a + way * 0.5 + n * 1.1 + V(0, 0, 11), 0.98, 31)
    trunk_(t, t.load('laid log', (0, top + 3.6, 0), 'log'), (0.1, top + 3.6, -11), (0.1, top + 3.6, 11), 1.0, 32)
    d = t.spin('sheave', a + V(-0.4, 0.4, 0), Z, 0)
    t.metal('sheaves', K, d).lathe([[0, -8.6], [0.5, -8.6], [0.5, 8.6], [0, 8.6]], a + V(-0.4, -0.5, 0), Z, 12)
    t.paint('winch houses', 'teal').block((10.6, top + 1.4, -9.0), (1.9, 1.4, 2.2), 0.25)
    t.windows((8.66, top + 1.8, -9.0), 3.0, 1.6, about(Y, -90), 'base')
    t.metal('stove pipes', K).bar((11.4, top + 2.6, -9.8), (11.4, top + 5.0, -9.8), 0.24, 0.03, 8)
    folk.figure(t, 'base', (4.6, top + 0.02, 8.0), -90, 'moss', 'hard', None, dict(armL=-150))
    folk.figure(t, 'base', (8.2, g, -6.5), -90, 'visor', 'tube', None, {})
    t.lamp((-5.6, top + 3.4, 15.6), V(1, -0.5, -1), 0.36, 'glow')
    t.metal('lamp posts', K).bar((-5.8, top, 15.8), (-5.8, top + 3.6, 15.8), 0.1, 0, 6)
    t.lamp((-5.6, top + 3.4, -15.6), V(1, -0.5, 1), 0.36, 'glow')
    t.metal('lamp posts', K).bar((-5.8, top, -15.8), (-5.8, top + 3.6, -15.8), 0.1, 0, 6)
    t.info['cut'] = 7
    t.seat('gallery', (7.9, g + 0.05, -1.0))
    t.seat('deck', (5.6, top + 0.05, 13.0))
    return t


def stock():
    """A yard where goods wait for whoever takes them on: 30 by 20 m of planks, with a hut that weighs, and room for the piles, which
    the game puts there (chain.js says how many)."""
    t = Forge('stock', 'Stockyard', 8, kind='town', about='What is here is counted, and what leaves is counted again')
    K, B = 'dark iron', 'brass'
    q = np.random.default_rng(4)
    for i in range(20):
        t.tray('planks', 'hull', 'timber' if i % 3 else '#7d5f40').cube((0, 0.03, -9.5 + i), (14.9 + q.uniform(-0.25, 0.1), 0.05 + q.uniform(0, 0.02), 0.485))
    for x, z in ((-15, -10), (15, -10), (-15, 10), (15, 10), (0, -10)):
        t.paint('posts', 'signal').cube((x, 0.7, z), (0.22, 0.7, 0.22))
        t.metal('post caps', K).cube((x, 1.46, z), (0.28, 0.08, 0.28))
    for x, z in ((-15, -10), (15, 10)):
        t.metal('lamp posts', K).bar((x, 1.4, z), (x, 6.6, z), 0.11, 0.02, 7).bar((x, 6.5, z), (x * 0.92, 6.9, z * 0.92), 0.07, 0, 5)
        t.lamp((x * 0.92, 6.8, z * 0.92), V(0, -1, 0), 0.3, 'glow')
    homes.home(t, 'base', (11.8, 0.05, -6.2), (2.2, 2.0, 2.4), 'teal', 'hull red', about(Y, -90), seed=61, foot=0.2, floors=1)
    # the scales, with a needle, and a board where what is here is chalked up
    t.metal('scales', K).cube((8.6, 0.16, 6.0), (1.5, 0.1, 1.5)).bar((8.6, 0.2, 4.4), (8.6, 2.5, 4.4), 0.16, 0.02, 8)
    t.paint('dials', 'cream').lathe([[0.62, -0.1], [0.68, 0], [0.62, 0.1], [0, 0.1]], (8.6, 2.7, 4.42), Z, 18)
    t.metal('dial rims', B).hoop((8.6, 2.7, 4.5), Z, 0.66, 0.06, 18, 5)
    t.metal('needles', K).cube((8.75, 2.85, 4.55), (0.02, 0.24, 0.02), about(Z, -45))
    for s in (1, -1):
        t.metal('board posts', K).bar((-1.2 + 1.7 * s, 0, 9.4), (-1.2 + 1.7 * s, 2.9, 9.4), 0.09, 0, 6)
    t.tray('boards', 'pane', '#25332f').cube((-1.2, 1.95, 9.4), (1.7, 0.85, 0.06))
    for i in range(4):
        w = q.uniform(0.5, 1.2)
        t.paint('chalk', 'cream').cube((-2.6 + w, 2.5 - i * 0.36, 9.47), (w, 0.045, 0.01))
        for k in range(int(q.integers(2, 6))):
            t.paint('chalk', 'cream').cube((-0.3 + k * 0.14, 2.5 - i * 0.36, 9.47), (0.025, 0.1, 0.01))
    folk.figure(t, 'base', (7.0, 0.09, 6.6), 110, 'plated', 'hard', None, dict(armL=-70, foreL=-40))
    t.info['cut'] = 4
    t.seat('gate', (-1.2, 0.1, 11.4))
    return t


ALL = (bough, felled, stage, stock)
