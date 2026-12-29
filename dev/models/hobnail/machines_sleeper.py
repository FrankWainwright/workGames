# The Sleeper: a dwarf of iron, 300 m high, who sits in the sea with his arms on his knees. Nobody finished him. The right side has
# its plates; on the left the frames show, with floors and lamps in them, and scaffolding to the shoulder. y = 0 is the water.
#
# What the player brings closes him: `fit bearing`, `fit drum`, `fit ram`, `fit rib`, `fit pump` and `fit gyro` are plates that rise from
# their lower edge (0 not there, 1 whole), and `lids` (1 shut, 0 open) with `eye` are for the glass. `turn`, `head` and `elbow` move once he
# is awake. haul.js says when; life.js moves them.
import math

import numpy as np

import bits
import folk
import homes
import organs
from castings import Forge, V, X, Y, Z, about, brick, cast, curve, front, lofted, mirrored, place, plan, pockets, prism, rect, side, sink, span, tube, union, unit


def snake(path, sizes, up=Y, n=16, square=2.6):
    """A thick limb along points: sizes are (half as wide, half as deep) at each of them; square: 2 is round, more is boxy."""
    P = [np.asarray(p, float) for p in path]
    out = []
    a = np.arange(n) / n * math.tau + math.pi / n
    c, s = np.cos(a), np.sin(a)
    u, v = np.sign(c) * np.abs(c) ** (2 / square), np.sign(s) * np.abs(s) ** (2 / square)
    for i, (p, (w, d)) in enumerate(zip(P, sizes)):
        way = unit(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)])
        x = unit(np.cross(up, way)) if abs(way @ up) < 0.97 else X
        y = np.cross(way, x)
        out.append(p + np.outer(u * w, x) + np.outer(v * d, y))
    return lofted(out)


def sleeper():
    t = Forge('sleeper', 'The Sleeper', 300, kind='still', about='Somebody began to build him before there were towns. He breathes. Nobody has found out with what')
    L, D, K, C, R, B = 'dark cream', 'slate blue', 'dark iron', 'copper', 'rust', 'dark teal'
    # ------------------------------------------------------------ a back like a hill: it leans forward and its top is rounder than its foot
    body = snake([(0, -44, -52), (0, 10, -56), (0, 62, -50), (0, 112, -36), (0, 152, -18), (0, 182, -2), (0, 200, 8)], [(74, 62), (84, 68), (92, 68), (98, 64), (96, 56), (74, 46), (50, 36)], Z, 20, 2.8)
    hole = place(prism(curve([(-130, 26, 1), (40, 14, 1), (30, 92, 1), (12, 150, 1), (-20, 176, 1), (-130, 150, 1)]), 26, 140), side())  # what is missing on his left
    inner = snake([(0, -44, -52), (0, 10, -56), (0, 62, -50), (0, 112, -36), (0, 152, -18), (0, 182, -2)], [(70, 58), (80, 64), (88, 64), (94, 60), (92, 52), (70, 42)], Z, 20, 2.8)
    shell = body - (hole ^ inner)
    skin_ = body - hole
    lower = place(prism(rect(-300, -60, 300, 40), -300, 300), side())
    t.put(skin_ ^ lower, front(), R, name='back', mat='hull', crease=24)
    t.put(skin_ - lower, front(), D, name='back', mat='hull', crease=24)
    del shell
    # three more pieces close it: from the keel up, then the ribs with the heart behind them, then the top
    for name, lo, hi, colour in (('rib', -60, 66, R), ('pump', 66, 116, D), ('gyro', 116, 300, D)):
        b = t.load(f'fit {name}', (60, max(lo, -4), -50), 'plates', 'base', heap=True)
        piece = (body ^ hole) - snake([(0, -44, -52), (0, 10, -56), (0, 62, -50), (0, 112, -36), (0, 152, -18), (0, 182, -2)], [(71, 59), (81, 65), (89, 65), (95, 61), (93, 53), (71, 43)], Z, 20, 2.8)
        piece = piece ^ place(prism(rect(-300, lo, 300, hi), -300, 300), side())
        if name == 'pump':  # gaps between the ribs: the light of the heart comes through
            for z in range(-100, 40, 16):
                piece = piece - brick((80, 91, z), (60, 19, 3.2))
        elif name == 'rib':
            t.put(piece ^ lower, front(), R, b, 'back', 'hull', 24)
            piece = piece - lower
            colour = D
        t.put(piece, front(), colour, b, 'back', 'hull', 24)
    q = t.load('heart', (84, 74, -36), 'light', 'base', heap=True)
    for z in range(-84, 24, 16):
        t.light('dim heart', '#b0561f', q, False).cube((float(np.interp(z, [-84, -36, 24], [66, 80, 66])), 91, z), (1.0, 17, 2.6))
    # the frames on the open side, floor by floor, with lamps in the dark behind
    core = snake([(0, 0, -56), (0, 62, -50), (0, 112, -36), (0, 152, -18), (0, 172, -6)], [(60, 46), (66, 46), (70, 42), (66, 34), (50, 26)], Z, 16, 2.8)
    t.put(core, front(), 'coal', name='insides', mat='hull', crease=24)
    for i, y in enumerate(range(18, 172, 14)):
        f = (inner ^ hole) ^ place(prism(rect(-300, y - 0.8, 300, y + 0.8), -300, 300), side())
        t.put(f, front(), 'iron', name='floors', mat='hull')
        cz = float(np.interp(y, [10, 62, 112, 152], [-56, -50, -36, -18]))
        for k in range(5):
            q = V(np.interp(y, [0, 62, 112, 172], [60, 66, 70, 50]) + 0.6, y + 6.4, cz - 28 + k * 13)
            t.windows(q, 9, 4.4, about(Y, 90))
    for z in range(-112, 32, 12):
        ring = (inner ^ hole) - snake([(0, -44, -52), (0, 10, -56), (0, 62, -50), (0, 112, -36), (0, 152, -18), (0, 182, -2)], [(66, 54), (76, 60), (84, 60), (90, 56), (88, 48), (66, 38)], Z, 20, 2.8)
        ring = ring ^ brick((0, 90, z), (300, 200, 1.1))
        if ring.volume() > 1:
            t.put(ring, front(), O if z % 24 else M_, name='frames', mat='hull')
    # ------------------------------------------------------------ legs: drawn up, boots in the sea like two islands
    for sx in (1, -1):
        done = sx < 0
        hip, knee, ank = V(46 * sx, 2, -10), V(72 * sx, 100, 104), V(66 * sx, -20, 134)
        th = snake([hip, hip + (knee - hip) * 0.35 + V(0, 5, 0), hip + (knee - hip) * 0.75 + V(0, 6, 0), knee], [(40, 42), (42, 42), (37, 36), (29, 29)], Z, 14)
        sh = snake([knee + V(0, 6, 2), knee + V(0, -26, 9), knee + V(-3 * sx, -72, 22), ank], [(31, 30), (36, 37), (34, 36), (31, 33)], Z, 14)
        t.put(th, front(), D if done else B, name='thighs', mat='hull', crease=24)
        t.put(sh, front(), L if done else D, name='shins', mat='hull', crease=24)
        cap = snake([knee + V(0, -6, 26), knee + V(0, 4, 18), knee + V(0, 14, 4), knee + V(0, 20, -8)], [(17, 8), (24, 15), (25, 17), (16, 9)], Z, 12, 3)
        t.put(cap, front(), C, name='knee caps', mat='hull', crease=24)
        t.metal('ankles', K).hoop(ank + V(0, 18, -3), Y, 35, 2.6, 26, 6)
        boot = snake([V(66 * sx, -44, 92), V(66 * sx, -20, 104), V(66 * sx, -14, 140), V(67 * sx, -16, 172), V(68 * sx, -24, 194), V(68 * sx, -32, 204)], [(32, 24), (38, 30), (42, 34), (42, 28), (37, 22), (26, 12)], Y, 16, 3.2)
        t.put(boot, front(), R, name='boots', mat='hull', crease=24)
    # ------------------------------------------------------------ arms: shoulders like hangars, forearms as thick as his thighs, hands hanging over the knees
    for sx in (1, -1):
        done = sx < 0
        S, E, W = V(104 * sx, 160, 0), V(126 * sx, 88, 58), V(62 * sx, 126, 116)
        low = 'base' if done else t.hinge('elbow', E, unit(np.cross(W - E, Y)), 0, 26)
        if done:
            t.put(snake([S + V(-14 * sx, 26, -8), S + V(4 * sx, 14, -2), S + V(14 * sx, -8, 6), S + V(14 * sx, -26, 14)], [(30, 32), (42, 42), (43, 42), (36, 36)], Z, 16), front(), L, name='shoulders', mat='hull', crease=24)
            t.put(snake([S + V(6 * sx, -10, 8), S + (E - S) * 0.6, E + V(0, 4, -3)], [(28, 28), (27, 27), (24, 24)], Z, 14), front(), D, name='arms', mat='hull', crease=24)
            t.put(snake([E + V(4 * sx, -9, -8), E + (W - E) * 0.25 + V(4 * sx, 0, 0), E + (W - E) * 0.65, W], [(24, 24), (33, 33), (31, 30), (22, 20)], Y, 16), front(), L, name='forearms', mat='hull', crease=24)
            for k in (0.3, 0.62):
                t.metal('arm bands', K).hoop(E + (W - E) * k, unit(W - E), 33.5 - 3 * k, 2.2, 26, 6)
        else:  # only bones: girders, joints like wheels, a ram, and floors on the way up
            t.hub(S, X, 24, 17, 'base', C, K, 12)
            t.hub(E, unit(V(1, 0.2, 0)), 17, 15, 'base', C, K, 10)
            for d in (V(0, 0, 9), V(0, 0, -9)):
                t.truss(S + d, E + d, 9, 9, 1.1, 7, colour='iron', side=(1, 0, 0))
                t.truss(E + d * 0.8, W + d * 0.6, 9, 9, 1.0, 7, low, colour='iron', side=(0, 1, 0))
            t.metal('rams', 'pale steel').bar(S + V(2, -8, 26), E + V(0, 14, 16), 4.4, 0.6, 14)
            t.metal('rams', K).bar(S + V(2, -8, 26), S + (E - S) * 0.55 + V(2, 3, 23), 6.8, 0.8, 14)
            t.put(snake([S + V(-20, 34, -8), S + V(-2, 30, -4), S + V(16, 16, 2), S + V(26, -2, 6)], [(22, 30), (30, 36), (28, 36), (14, 28)], Z, 14), front(), L, name='shoulders', mat='hull', crease=24)
            up_ = t.load('fit bearing', E + V(0, -26, 0), 'plates', 'base', heap=True)
            t.put(snake([S + V(6, -10, 8), S + (E - S) * 0.6, E + V(0, 4, -3)], [(29, 29), (28, 28), (25, 25)], Z, 14), front(), D, up_, 'arms', 'hull', 24)
            fo = t.load('fit ram', E + V(0, -34, 0), 'plates', low, heap=True)
            t.put(snake([E + V(4, -9, -8), E + (W - E) * 0.25 + V(4, 0, 0), E + (W - E) * 0.65, W], [(24, 24), (33, 33), (31, 30), (22, 20)], Y, 16), front(), L, fo, 'forearms', 'hull', 24)
            for k in (0.3, 0.62):
                t.metal('arm bands', K, fo).hoop(E + (W - E) * k, unit(W - E), 33.5 - 3 * k, 2.2, 26, 6)
            ha = t.load('fit drum', W + V(0, -40, 20), 'plates', low, heap=True)
            t.put(snake([W + V(2, 4, -6), W + V(-4, 6, 10), W + V(-8, 0, 26)], [(21.5, 14.5), (26.5, 15.5), (24.5, 13.5)], Y, 14, 3), front(), D, ha, 'hands', 'hull', 24)
        # the hand: a palm over the knee and four fingers, thick as towers
        t.put(snake([W + V(2 * sx, 4, -6), W + V(-4 * sx, 6, 10), W + V(-8 * sx, 0, 26)], [(20, 13), (25, 14), (23, 12)], Y, 14, 3), front(), K if not done else D, low, 'hands', 'hull', 24)
        for k in range(4):
            q = W + V((-24 + k * 12.4) * sx + 2 * sx, -1 + (k in (1, 2)) * 2, 30)
            n = 26 + 5 * (k in (1, 2))
            t.put(snake([q, q + V(0, -5, 11), q + V(0, -14, 16), q + V(0, -n, 15)], [(5.4, 6), (5.6, 6), (5.4, 5.8), (4.4, 4.6)], X, 10, 3), front(), L if done else 'iron', low, 'fingers', 'hull', 24)
            if not done:
                t.put(snake([q + V(0, 0, 1), q + V(0, -5, 11), q + V(0, -14, 16), q + V(0, -n + 3, 15)], [(6.3, 7), (6.5, 7), (6.3, 6.7), (5.4, 5.6)], X, 10, 3), front(), L, ha, 'fingers', 'hull', 24)
            t.metal('knuckles', C, low).hoop(q + V(0, -3, 7), unit(V(0, -1, 1)), 6.4, 0.9, 14, 5)
    # ------------------------------------------------------------ the head: a helmet as big as a hill, bowed. It goes up and down with his breath
    N = V(0, 196, 4)
    y_ = t.hinge('turn', N, Y, -14, 14)
    h = t.hinge('head', N, X, -11, 5, y_)
    T_ = about(X, 13)
    f = (T_, N - T_ @ N)
    at = lambda *p: f[0] @ V(*p) + f[1]
    dome = snake([(0, 186, 10), (0, 198, 12), (0, 226, 12), (0, 252, 10), (0, 276, 6), (0, 292, 2), (0, 299, 0)], [(50, 46), (60, 56), (66, 61), (65, 60), (52, 49), (30, 29), (8, 8)], Z, 24, 2.4)
    face = brick((0, 232, 72), (46, 17, 24))
    slot = place(prism(curve([(-46, 246, 1), (46, 246, 1), (52, 230, 1), (40, 213, 1), (-40, 213, 1), (-52, 230, 1)]), 34, 110), front())
    del face
    helm = dome - slot
    crest = place(prism(rect(-200, 0, 200, 500), -9, 9), side())
    t.put(helm - crest, f, L, h, 'helmet', 'hull', 24)
    t.put(helm ^ crest, f, C, h, 'helmet', 'hull', 24)
    ridge = curve([(73, 250, 1), (66, 272), (43, 295), (0, 311), (-37, 297), (-54, 268), (-59, 246, 1), (-48, 246, 1), (-42, 266), (-30, 285), (0, 296), (38, 284), (60, 262)])
    t.put(cast(ridge, 4.5, ((0, 0.5), (2, 1)), 8), (f[0] @ side()[0], f[1]), C, h, 'crests', 'hull', 24)
    t.put(snake([(-56, 256, 40), (-34, 252, 68), (0, 250, 77), (34, 252, 68), (56, 256, 40)], [(8, 5), (9, 7), (9, 8), (9, 7), (8, 5)], Y, 10, 3), f, D, h, 'brows', 'hull', 24)
    t.tray('face', 'hull', 'coal', h).slab([[-50, 208], [50, 208], [54, 250], [-54, 250]], 38, 42, 'z', at=f[1], rot=f[0])
    nose = snake([(0, 250, 62), (0, 236, 70), (0, 222, 80), (0, 214, 74)], [(6, 6), (8, 9), (13, 12), (9, 7)], X, 12, 2.6)
    t.put(nose, f, D, h, 'nose', 'hull', 24)
    # one eye burns; the other has its shutters down
    for sx in (1, -1):
        e = at(26 * sx, 232, 46)
        t.metal('eye rings', C, h).hoop(e + f[0] @ V(0, 0, 3), f[0] @ Z, 13.5, 2.4, 26, 7)
        if sx < 0:
            t.light('eyes', '#ffb45e', h, False).lathe([[12.6, 0], [8, 1.6], [0, 2.2]], e, f[0] @ Z, 24)
            t.metal('lids', D, h).slab([[-14, 3.5], [14, 3.5], [14, 15], [-14, 15]], 1.5, 6.5, 'z', 0.4, at=e, rot=f[0])
        else:
            g = t.load('eye', e, 'light', h, grows=True)
            t.light('eyes', '#ffb45e', g, False).lathe([[12.6, 0], [8, 1.6], [0, 2.2]], e, f[0] @ Z, 24)
            t.metal('lids', D, h).slab([[-14, 3.5], [14, 3.5], [14, 15], [-14, 15]], 1.5, 6.5, 'z', 0.4, at=e, rot=f[0])
            li = t.load('lids', e + f[0] @ V(0, 12, 3), 'lids', h, heap=True)
            for k in range(6):
                t.metal('lids', 'iron', li).slab([[-13, -12 + k * 4], [13, -12 + k * 4], [13, -8.4 + k * 4], [-13, -8.4 + k * 4]], 1 + (k % 2), 4 + (k % 2), 'z', 0.3, at=e, rot=f[0])
    for sx in (1, -1):
        c = at(63 * sx, 228, 8)
        t.hub(c, f[0] @ X * sx, 17, 7, h, C, K, 10)
        t.lamp(at(34 * sx, 284, 46), f[0] @ V(0.1 * sx, -0.15, 1), 7.0, 'glow', h)
        t.metal('lamp arms', K, h).bar(at(30 * sx, 276, 26), at(34 * sx, 283, 40), 3.4, 0.4, 10)
    # the beard: five strands of plates that hang from his face to between his knees, held by rings. People live in the lower ends
    for i, (x, low, z1) in enumerate(((0, 74, 92), (19, 92, 86), (-19, 88, 86), (37, 124, 74), (-37, 118, 74))):
        top_ = at(x * 1.02, 211, 58 - abs(x) * 0.3)
        pts = [top_ + V(0, 6, -8), top_ + V(0, -14, 8), V(x * 0.98, (top_[1] + low) / 2, z1 + 4), V(x * 0.9, low + 16, z1), V(x * 0.8, low, z1 - 3)]
        t.put(snake(pts, [(9.5, 9), (11, 12), (11.5, 12), (9.5, 10), (4, 4)], X, 10, 3), front(), C if i % 2 == 0 else 'rust', 'base', 'beard', 'hull', 24)
        for k in (0.28, 0.5, 0.72, 0.88):
            q = pts[1] + (pts[4] - pts[1]) * k + V(0, 0, 5 * math.sin(k * math.pi))
            t.metal('beard rings', 'brass').hoop(q, Y, 12.4 if k < 0.8 else 9.4, 1.5, 16, 6)
        for k in (0.36, 0.42, 0.6, 0.66):
            q = pts[1] + (pts[4] - pts[1]) * k + V(0, 0, 5 * math.sin(k * math.pi) + 12.6)
            t.windows(q, 7, 3.6, np.eye(3))
    t.put(snake([at(-44, 210, 50), at(-22, 206, 70), at(0, 210, 76), at(22, 206, 70), at(44, 210, 50)], [(5, 5), (9, 8), (8, 8), (9, 8), (5, 5)], Y, 10, 2.6), front(), C, h, 'moustache', 'hull', 24)
    # ------------------------------------------------------------ the yard that never closes: scaffolding, lifts, cranes, a village on the shoulder
    x0 = 118
    for z in (-96, -58, -20):
        t.truss((x0, -40, z), (x0 - 4, 196, z), 8, 8, 0.8, 26, colour=O)
    for i, y in enumerate(range(12, 196, 23)):
        t.tray('stages', 'hull', 'iron').slab([[x0 - 26, -100], [x0 + 5, -100], [x0 + 5, -14], [x0 - 26, -14]], y - 0.4, y, 'y')
        t.rail([(x0 + 5, y, -99), (x0 + 5, y, -15)], 1.1, colour=O, gap=4, r=0.05)
        for z in (-84, -44, -28):
            t.lamp((x0 + 4, y + 5.4, z), V(1, -0.6, 0), 0.7, 'glow')
        if i:
            organs.stairs(t, (x0 + 3.6, y - 23, -90 + (i % 2) * 34), (x0 + 3.6, y, -56 - (i % 2) * 34), 1.6, colour=K, step=0.5)
        homes.block(t, 'base', (x0 - 10, y, -74 + (i % 3) * 20), (7.5, 4.4, 4.0), None, None, about(Y, 90), seed=200 + i, front=0, foot=0.3) if i < 7 else None
    cr = organs.crane(t, 'yard crane', (108, 196, -30), 34, 92, M_, r=1.7, lean=22)
    organs.crane(t, 'head crane', tuple(at(-14, 296, -16)), 16, 46, O, bone=h, r=1.0, lean=30)
    del cr
    t.tray('stages', 'hull', 'iron').slab([[92, -52], [132, -52], [132, 26], [92, 26]], 193, 196, 'y', 0.4)
    homes.block(t, 'base', (112, 196, 8), (15, 9, 5), None, None, about(Y, 90), seed=301, foot=0.3)
    for z in (22, -46):
        t.truss((128, 40, z), (128, 193, z), 6, 6, 0.7, 18, colour=O)
    # a landing on his left boot, houses on the other, ladders in between
    t.tray('stages', 'hull', 'dark cream').slab([[36, 150], [104, 150], [104, 206], [36, 206]], 2.4, 3.2, 'y', 0.2)
    for x in (40, 70, 100):
        for z in (156, 200):
            t.metal('piles', K).bar((x, -36, z), (x, 2.6, z), 0.9, 0, 8)
    t.rail([(36, 3.2, 150), (36, 3.2, 206)], 1.1, colour=O, gap=3)
    homes.block(t, 'base', (72, 3.2, 159), (24, 6.0, 4.4), None, None, None, seed=331, foot=0.3)
    homes.block(t, 'base', (-66, 14.6, 150), (17, 6.0, 4.4), None, None, None, seed=361, foot=9)
    organs.crane(t, 'quay crane', (96, 3.2, 196), 7, 22, M_, r=0.5, lean=30)
    # where a truck that swims alongside hands over a part: a painted square with a lamp at each corner, and two saddles
    for s in (1, -1):
        t.paint('landing marks', O).cube((79 + 4.2 * s, 3.23, 201.5), (0.12, 0.02, 2.2)).cube((79, 3.23, 201.5 + 2.2 * s), (4.2, 0.02, 0.12))
        t.metal('landing beams', K).cube((79 + 2.1 * s, 3.12, 201.5), (0.18, 0.09, 1.3))
        for q in (1, -1):
            t.metal('landing posts', K).bar((79 + 4.6 * s, 3.2, 201.5 + 2.6 * q), (79 + 4.6 * s, 4.3, 201.5 + 2.6 * q), 0.1, 0.02, 6)
            t.light('landing lamps', 'signal', 'base', False).lathe([[0.16, 0], [0.16, 0.2], [0, 0.3]], (79 + 4.6 * s, 4.3, 201.5 + 2.6 * q), Y, 8)
    rng = np.random.default_rng(3)
    for i in range(8):
        bits.crate(t, 'base', (46 + (i % 4) * 5.4, 4.6 + (i // 4) * 2.75, 197), (2.4, 1.35, 1.6), ['teal', 'hull red', 'mustard', 'bone', 'slate blue', 'moss', 'coral', 'sand'][i], i)
    for i in range(6):
        folk.figure(t, 'base', (float(rng.uniform(40, 100)), 3.2, float(rng.uniform(170, 190))), float(rng.uniform(0, 360)), list(folk.SUITS)[i], ('hard', 'lamp', 'coat')[i % 3])
    for a, b in ((V(108, 120, -100), V(96, 60, -112)), (V(-30, 204, -38), V(-64, 120, -96)), (V(20, 200, -36), V(30, 60, -118))):
        t.tray('cables', 'rubber', K).pipe([a, (a + b) / 2 + V(0, -30, -16), b], 1.1, 8, seg=8)
    t.windows((-40, 118, -99), 32, 12, about(Y, 180) @ about(X, 14))
    t.windows((10, 78, -118), 40, 8, about(Y, 180) @ about(X, 6))
    organs.dress(t, 130, 41, names=('back', 'thighs', 'shins', 'boots', 'shoulders', 'arms', 'forearms', 'helmet', 'beard'), walls=0.9, big=1.6)
    t.seat('shoulder', (124, 196.1, -44))
    t.seat('landing', (52, 3.3, 180))
    t.info['cut'] = 16
    t.info['smokes'] = t.info.get('smokes', []) + [[*map(float, at(0, 208, 92)), h, 5.0]]
    t.info['stance'] = {'yard crane': 60, 'head crane': 200, 'quay crane': 150, 'eye': 0, 'heart': 0, **{f'fit {k}': 0 for k in ('bearing', 'drum', 'ram', 'rib', 'pump', 'gyro')}}
    t.info['breath'] = dict(joint='head', deg=2.6, time=17)
    return t


O, M_ = 'signal', 'mustard'
ALL = [sleeper]
