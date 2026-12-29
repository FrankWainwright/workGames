# Things that dig: the Mudlark, a digger that stands and strikes like a heron.
import math

import numpy as np

import organs
from castings import Forge, LineString, Point, V, X, Y, Z, about, brick, cast, curve, ellipsoid, front, groove, line, lofted, plan, pockets, prism, rect, rounded, side, sink, span, tube, turn, union, unit


def mudlark():
    t = Forge('mudlark', 'Mudlark', 9.5, kind='walker', about='A digger that stands and strikes like a heron')
    C, D, K = 'mustard', 'dark mustard', 'dark iron'
    # ------------------------------------------------------------ hips: a low dark cross with a slewing ring
    b = curve([(1.15, 1.5, 1), (0.5, 1.05), (-0.5, 1.05), (-1.15, 1.5, 1), (-1.6, 1.15, 1), (-1.0, 0.4), (-1.0, -0.4), (-1.6, -1.15, 1), (-1.15, -1.5, 1), (-0.5, -1.05), (0.5, -1.05), (1.15, -1.5, 1), (1.6, -1.15, 1), (1.0, -0.4), (1.0, 0.4), (1.6, 1.15, 1)])
    t.put(cast(b, 0.42, ((0, 0.45), (0.12, 0.8), (0.3, 1))), plan((0, 2.62, 0)), K, name='hips', mat='metal')
    t.put(cast(b.buffer(-0.2), 0.12, ((0, 0.5), (0.05, 1))), plan((0, 3.02, 0)), C, name='hip plate')
    t.metal('slew ring', 'iron').lathe([[0.98, 3.08], [1.02, 3.1], [1.02, 3.3], [0.9, 3.36], [0, 3.36]], (0, 0, 0), Y, 28)
    t.metal('slew bolts', 'pale steel', 'base', True).bolts([V(math.sin(a), 3.2, math.cos(a)) * [1.02, 1, 1.02] for a in np.linspace(0, math.tau, 24, endpoint=False)], Y, 0.04, 0.02)
    t.metal('sump', K).lathe([[0, 1.75], [0.35, 1.78], [0.62, 2.05], [0.7, 2.3]], (0, 0, 0), Y, 18)
    for i, (sx, sz, ph) in enumerate(((1, 1, 0.0), (-1, 1, 0.5), (1, -1, 0.5), (-1, -1, 0.0))):
        o = unit(V(sx * 0.9, 0, sz * 0.85))
        p = lambda r, y: o * r + Y * y
        organs.tusk(t, f'leg {i + 1}', p(1.95, 2.62), p(3.15, 3.7), p(3.85, 0.6), 0.6, 0.72, C, ph, second=D, stripe='coal')
    # ------------------------------------------------------------ the body slews; it is all shoulder and tail
    s = t.spin('slew', (0, 3.36, 0), Y, 0)
    outline = curve([(2.05, 4.35, 1), (1.7, 3.62), (0.7, 3.42, 1), (-0.8, 3.42, 1), (-1.9, 4.0), (-3.0, 5.0, 1), (-4.3, 6.5, 1), (-3.9, 7.0, 1), (-2.4, 6.5), (-0.9, 5.7), (0.5, 5.5), (1.45, 5.05)])
    W = [(-4.3, 0.5), (-2.4, 1.1), (-0.8, 0.98), (0.5, 1.02), (2.0, 0.55)]
    core = cast(outline.buffer(-0.12), [(z, w * 0.82) for z, w in W], ((0, 0.6), (0.2, 0.9), (0.45, 1)))
    t.put(core, side(), K, s, 'body core', 'metal')
    # armour: a wing over the tail, a cowl over the shoulder, a chin. What is between them stays open.
    wing = curve([(-0.75, 5.72, 1), (-1.35, 5.1), (-1.6, 4.35, 1), (-2.1, 4.2, 1), (-3.05, 4.95, 1), (-4.42, 6.52, 1), (-3.98, 7.12, 1), (-2.4, 6.62)])
    cowl = curve([(-0.45, 5.68, 1), (0.55, 5.62), (1.5, 5.16), (2.16, 4.4, 1), (1.5, 4.32), (0.75, 4.75, 1), (0.1, 4.75), (-0.75, 5.2, 1)])
    chin = curve([(2.1, 4.24, 1), (1.76, 3.55), (0.7, 3.34, 1), (-0.85, 3.34, 1), (-1.85, 3.85), (-1.5, 4.1, 1), (-0.7, 3.95), (0.65, 4.0), (1.3, 4.2, 1)])
    roll = ((0, 0.6), (0.16, 0.9), (0.4, 1))
    m = cast(wing, W, roll)
    vent = curve([(-2.0, 4.75, 1), (-2.75, 5.35, 1), (-2.62, 5.75, 1), (-1.72, 5.3, 1)])
    m = sink(m, [vent], W, 0.22, 0.06)
    m = groove(m, [(-2.95, 4.6), (-2.85, 5.6), (-3.2, 7.2)], W, 0.05, 0.05)
    m = groove(m, [(-1.45, 4.1), (-1.55, 5.4), (-1.3, 6.4)], W, 0.05, 0.05)
    t.put(m, side(), C, s, 'wings')
    for i in range(5):
        for sx in (1, -1):
            t.metal('slats', 'iron', s).cube(V(sx * 0.99, 5.0 + i * 0.13, -1.95 - i * 0.13), (0.05, 0.035, 0.42), turn(-35, 0, 0))
    organs.patch(t, wing.intersection(curve([(-2.95, 4.0, 1), (-3.35, 5.7, 1), (-3.0, 7.4, 1), (-3.5, 7.4, 1), (-3.95, 5.8, 1), (-3.6, 4.0, 1)])), W, side(), 'coal', s, roll, wing)
    m = cast(cowl, W, roll)
    m = groove(m, [(0.35, 4.3), (0.7, 5.9)], W, 0.05, 0.05)
    t.put(m, side(), C, s, 'cowls')
    organs.patch(t, cowl.intersection(curve([(0.8, 4.0, 1), (1.15, 6, 1), (1.4, 6, 1), (1.05, 4.0, 1)])), W, side(), 'coal', s, roll, cowl)
    m = cast(chin, W, roll)
    m = groove(m, [(0.2, 3.0), (0.1, 4.4)], W, 0.05, 0.05)
    t.put(m, side(), D, s, 'chins')
    for q in (wing, cowl, chin):
        organs.rivets(t, q, W, side(), s, 0.26, 0.5, 0.028, 0.95)
    # a keel along the tail, with a beacon and a whip
    keel = curve([(-1.2, 6.0, 1), (-2.4, 6.82), (-3.6, 7.5, 1), (-3.95, 7.42, 1), (-3.8, 6.9, 1), (-2.4, 6.4, 1)])
    t.put(cast(keel, 0.1, ((0, 0.5), (0.06, 1))), side(), D, s, 'keels')
    t.metal('whips', 'iron', s, True).pipe([(0.5, 6.4, -2.6), (0.52, 7.6, -2.9), (0.56, 8.9, -3.5)], 0.018, 5)
    t.lamp((0, 7.62, -3.72), Y, 0.09, 'signal', s)
    # the open middle: an engine, pipes and hoses
    e = t.metal('engine', 'iron', s)
    for i, z in enumerate((-1.35, -0.95, -0.55, -0.15)):
        e.bar((0.86, 4.35, z), (1.02, 4.62, z), 0.15, 0.03, 12, both=True)
        t.metal('engine heads', 'copper', s).bar((1.0, 4.58, z), (1.05, 4.67, z), 0.11, 0.02, 12, both=True)
    t.metal('manifolds', 'dark copper', s).pipe([(1.05, 4.24, 0.05), (1.1, 4.2, -0.7), (1.08, 4.3, -1.5), (1.0, 4.75, -1.9)], 0.085, 8, both=True)
    t.hose([(0.9, 4.45, 0.5), (1.3, 4.1, 0.15), (1.25, 3.75, -0.7), (0.98, 3.75, -1.2)], 0.065, s, both=True)
    t.hose([(0.85, 5.35, -0.6), (1.3, 5.3, -0.5), (1.32, 4.7, 0.3), (0.95, 4.5, 0.85)], 0.055, s, both=True)
    # tail: a grille, a counterweight and two stacks swept back like a crest
    t.grille((0, 5.72, -3.72), 1.05, 1.3, turn(-42, 180, 0), s, 8, deep=0.06)
    for x in (0.34, -0.34):
        t.metal('stacks', K, s).pipe([(x, 6.0, -1.7), (x * 1.1, 6.75, -1.85), (x * 1.3, 7.3, -2.5), (x * 1.45, 7.62, -3.5)], 0.13, 12)
        t.metal('stack tips', 'copper', s).pipe([(x * 1.42, 7.58, -3.35), (x * 1.52, 7.74, -3.95)], 0.155, 12, curve=False)
        t.light('tail lamps', 'signal', s, False).cube((0.42, 6.62, -4.32), (0.07, 0.12, 0.04), both=True)
    t.number((1.105, 6.02, -2.32), 0.55, '4', turn(0, 90, 0) @ turn(0, 0, -22), True, s)
    # a walk along the right, and the ladder up to it
    t.put(cast(curve([(-1.0, 1.5, 1), (-1.75, 1.2, 1), (-1.75, -1.5, 1), (-1.05, -2.3, 1)]), 0.04), plan((0, 4.02, 0)), K, s, 'walks', 'metal')
    t.rail([(-1.72, 4.06, -1.5), (-1.72, 4.06, 1.15)], 0.62, s, K, 0.9, 0.026)
    t.ladder((-1.82, 2.2, -0.35), (-1.82, 4.6, -0.35), (-1, 0, 0), 0.5, s, K, 0.34)
    # ------------------------------------------------------------ the eye: a glass pod slung out on the left, looking down
    at = V(1.3, 3.5, 2.0)
    pod = [(-0.62, 0.1, -0.85), (0.62, 0.1, -0.85), (-0.62, 1.75, -0.95), (0.62, 1.75, -0.95), (-0.42, 0.0, 0.45), (0.42, 0.0, 0.45), (-0.7, 0.85, 1.25), (0.7, 0.85, 1.25), (-0.5, 1.75, 0.5), (0.5, 1.75, 0.5)]
    R = turn(12, 6, 0)
    t.canopy([R @ V(*p) for p in pod], s, K, 0.05, lambda n, m: n[2] < -0.55 or n[1] < -0.8, C, at=at)
    t.chair(at + R @ V(0, 0.12, -0.35), 1.1, s, 'rust')
    t.put(cast(curve([(-1.05, 1.72, 1), (0.5, 1.82), (1.25, 1.62, 1), (0.6, 2.02), (-0.95, 2.08, 1)]), 0.66, ((0, 0.7), (0.12, 1))), (R @ side()[0], at), C, s, 'brows')
    t.put(cast(curve([(-1.0, -0.05, 1), (0.3, -0.12, 1), (0.62, 0.12, 1), (-1.0, 0.42, 1)]), 0.6, ((0, 0.7), (0.1, 1))), (R @ side()[0], at), D, s, 'pod chins')
    for x in (-0.36, 0.36):
        t.lamp(at + R @ V(x, 2.0, 0.85), R @ V(0, -0.15, 1), 0.15, 'glow', s)
    t.metal('pod arms', K, s).bar((0.5, 4.2, 1.35), at + R @ V(-0.3, 0.8, -0.8), 0.24, 0.03, 12)
    t.grab(at + R @ V(0.72, 0.3, -0.7), at + R @ V(0.72, 1.4, -0.75), (0.14, 0, 0), 0.025, s, 'signal')
    # ------------------------------------------------------------ the neck: boom, stick, beak
    x0 = -0.28
    B, E, H_ = V(x0, 5.25, -0.35), V(x0, 8.9, 2.9), V(x0, 4.7, 5.0)
    up = V(0, 0.75, -0.66)
    bm = t.hinge('boom', B, X, -22, 40, s)
    F, L, arm_, W1 = organs.arm(t, bm, B, E, V(0, 1, -0.8), 0.5, 0.4, [(0.05, 0.52), (0.26, 1.12), (0.5, 1.28), (0.78, 0.8), (0.96, 0.4)], [(0.05, 0.44), (0.24, 0.0), (0.5, -0.36), (0.76, -0.2), (0.95, 0.26)], (0.4, 0.46, 0.3), C, K, (0.1, 0.9), 0.12, (0.2, 0.74, 4), 0.09, (0.8,), name='boom', trim=(0.8, 0.9, 'coal'))
    q = lambda x, y, z=0: F[0] @ V(x, y, z) + F[1]
    st = t.hinge('stick', E, X, -42, 48, bm)
    G, L2, stick_, W2 = organs.arm(t, st, E, H_, V(0, 0.5, 1), 0.44, 0.27, [(-0.14, 0.34), (0.05, 0.68), (0.24, 0.8), (0.6, 0.42), (0.96, 0.22)], [(-0.16, 0.2), (0.05, 0.36), (0.36, 0.02), (0.66, 0.02), (0.96, 0.22)], (0.34, 0.32, 0.2), C, K, (-0.2, 0.86), 0.1, (0.3, 0.72, 3), 0.07, (0.24,), name='stick', skip=1.12)
    g = lambda x, y, z=0: G[0] @ V(x, y, z) + G[1]
    t.hub(B, X, 0.5, 0.56, bm, D, K, 8)
    t.hub(E, X, 0.42, 0.46, st, D, K, 8)
    # two lifting rams under the throat, one along the back for the stick, one down the front for the beak
    for z in (0.62, -0.62):
        t.piston(s, V(x0 + z, 4.55, 1.1), bm, q(L * 0.44, 0.55, z * 0.84), 0.125, near=B + V(z * 0.84, 0, 0))
    t.metal('ram pins', 'iron', bm).bar(q(L * 0.44, 0.55, -0.62), q(L * 0.44, 0.55, 0.62), 0.12, 0.02, 12)
    t.metal('ram pins', 'iron', s).bar((x0 - 0.75, 4.55, 1.1), (x0 + 0.75, 4.55, 1.1), 0.13, 0.02, 12)
    horn = curve([(-0.3, -0.05, 1), (-0.98, 0.05), (-1.12, 0.32), (-0.85, 0.5), (-0.1, 0.62, 1), (0.1, 0.2, 1)])
    t.put(cast(horn, 0.17, ((0, 0.6), (0.06, 1))).translate((0, 0, 0.21)) + cast(horn, 0.17, ((0, 0.6), (0.06, 1))).translate((0, 0, -0.21)), G, K, st, 'stick horns', 'metal')
    t.piston(bm, q(L * 0.36, 1.48), st, g(-0.93, 0.27), 0.135, near=E)
    lug = curve([(L * 0.3, 0.9, 1), (L * 0.33, 1.56), (L * 0.39, 1.56), (L * 0.48, 0.9, 1)])
    t.put(cast(lug, 0.1).translate((0, 0, 0.2)) + cast(lug, 0.1).translate((0, 0, -0.2)), F, K, bm, 'lugs', 'metal')
    t.hose([q(L * 0.16, 0.86, 0.3), q(L * 0.3, 1.5, 0.42), q(L * 0.62, 1.45, 0.36), q(L * 0.86, 0.75, 0.28)], 0.05, bm)
    t.hose([q(L * 0.16, 0.8, 0.18), q(L * 0.34, 1.72, 0.36), q(L * 0.6, 1.62, 0.3), q(L * 0.88, 0.7, 0.14)], 0.05, bm)
    t.lamp(q(L * 0.7, 0.18, 0.24), V(0, -0.8, 0.5), 0.13, 'glow', bm)
    t.lamp(q(L * 0.7, 0.18, -0.24), V(0, -0.8, 0.5), 0.13, 'glow', bm)
    # the beak: a bucket like a cupped hand, and a thumb that closes on it
    bk = t.hinge('beak', H_, X, -70, 55, st)
    bz = lambda pts: [(z, y) for z, y in pts]
    shell = curve([(0.1, 0.32, 1), (0.52, 0.12), (0.72, -0.5), (0.45, -1.15), (-0.2, -1.55), (-0.98, -1.5, 1), (-0.94, -1.38, 1), (-0.25, -1.36), (0.26, -1.02), (0.5, -0.5), (0.36, -0.06), (-0.12, 0.1, 1)])
    cheek = curve([(0.1, 0.3, 1), (0.5, 0.1), (0.7, -0.5), (0.43, -1.13), (-0.2, -1.52), (-0.96, -1.47, 1), (-0.5, -0.95), (-0.42, -0.3), (-0.2, 0.12, 1)])
    fr = (side()[0], H_ + V(0, -0.08, 0.1))
    m = cast(shell, 0.72, ((0, 0.97), (0.03, 1)))
    m = m + union([cast(cheek, 0.05, ((0, 0.4), (0.04, 1))).translate((0, 0, z)) for z in (0.7, -0.7)])
    t.put(m, fr, D, bk, 'beak')
    t.put(union([cast(curve([(0.02, 0.36, 1), (0.6, 0.2), (0.82, -0.45), (0.62, -0.95, 1), (0.4, -0.5), (0.2, 0.0)]), 0.06).translate((0, 0, z)) for z in (0.42, 0, -0.42)]), fr, K, bk, 'beak ribs', 'metal')
    tooth = curve([(-0.86, -1.58, 1), (-1.16, -1.55, 1), (-1.52, -1.3, 1), (-1.14, -1.4, 1), (-0.86, -1.34, 1)])
    t.put(union([cast(tooth, 0.085, ((0, 0.35), (0.05, 1))).translate((0, 0, z)) for z in np.linspace(-0.62, 0.62, 5)]), fr, 'pale steel', bk, 'teeth', 'metal')
    t.hub(H_, X, 0.27, 0.36, bk, D, K, 6)
    link = g(L2 * 0.8, 0.52)
    rk = t.hinge('rocker', g(L2 * 0.8, 0.12), X, -40, 40, st)
    t.put(cast(curve([(-0.1, 0, 1), (-0.1, 0.42), (0.1, 0.42), (0.1, 0, 1), (0, -0.12)]), 0.06).translate((0, 0, 0.26)) + cast(curve([(-0.1, 0, 1), (-0.1, 0.42), (0.1, 0.42), (0.1, 0, 1), (0, -0.12)]), 0.06).translate((0, 0, -0.26)), (G[0], g(L2 * 0.8, 0.12)), K, rk, 'rockers', 'metal')
    t.piston(st, g(L2 * 0.16, 0.86), rk, g(L2 * 0.8, 0.47), 0.095, near=g(L2 * 0.8, 0.12))
    t.seat('pod', at + R @ V(0, 0.06, -0.2), s)
    t.seat('walk', (-1.4, 4.08, 0.2), s)
    t.info['stance'] = {'slew': 14}
    return t


ALL = [mudlark]
