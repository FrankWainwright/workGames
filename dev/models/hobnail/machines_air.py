# What flies from harbour to harbour: the Gannet, two hulls with a gantry between them and its cargo slung underneath, and the
# Skimmer, a barrow with fans. Both stand on the water at y = 0.
import math

import numpy as np

import bits
import folk
import homes
import organs
from castings import Forge, V, X, Y, Z, about, brick, cast, curve, front, groove, limb, lofted, mirrored, place, plan, pockets, prism, rect, ribs, side, sink, span, tube, union, unit
from machines_sky import fan


def gannet():
    t = Forge('gannet', 'Gannet', 31, kind='boat', floats=True, about='A flying boat with two hulls. It comes down on the water, sets its cargo on the quay and is off again')
    L, R_, K, O, M_, S_ = 'cream', 'hull red', 'dark iron', 'mustard', 'slate blue', 'coal'
    HX = 14.5
    # ------------------------------------------------------------ the hulls: a hard bow that stands up out of the water, a step, a tail that sweeps up into a fin
    keel = lambda z: -1.7 + (0.0055 * max(z - 6, 0) ** 2.05) + (0.0105 * max(-z - 4, 0) ** 2) + (0.55 if z < -3 else 0)
    deck = lambda z: 5.4 + 0.0052 * max(z - 4, 0) ** 2 + 0.0085 * max(-z - 6, 0) ** 2.05
    beam = lambda z: 3.7 * min(1, (37.5 - z) / 15) ** 0.62 * min(1, (z + 44) / 20) ** 0.8
    rows = []
    for z in [-39, -35, -30, -24, -18, -12, -7, -3.1, -2.9, 2, 8, 14, 20, 26, 31, 35, 37]:
        k, d, w = keel(z), deck(z), max(0.35, beam(z))
        h = d - k
        rows.append((z, [(0.12, k), (w * 0.86, k + min(1.5, h * 0.24)), (w, k + h * 0.44), (w * 0.9, k + h * 0.8), (w * 0.62, d), (0.12, d + 0.28)]))
    hull = lofted(ribs(rows))
    # a tunnel through each bow for the thruster, and two hatches
    hull = hull - tube((-9, 4.3, 26.5), (9, 4.3, 26.5), 1.35, n=20)
    low = place(prism(rect(-60, -9, 60, 0.75), -30, 30), side())
    band = place(prism(rect(-60, 0.75, 60, 1.25), -30, 30), side())
    high = place(prism(curve([(-60, 1.25, 1), (60, 1.25, 1), (60, 60, 1), (-60, 60, 1)]), -30, 30), side())
    nose = place(prism(curve([(22, 1.25, 1), (60, 1.25, 1), (60, 60, 1), (27.5, 60, 1)]), -30, 30), side())
    for sx, n in ((1, 'left'), (-1, 'right')):
        f = front((HX * sx, 0, 0))
        t.put(hull ^ low, f, R_, name='bottoms', mat='hull', crease=24)
        t.put(hull ^ band, f, S_, name='boot tops', mat='hull', crease=24)
        t.put((hull ^ high) - nose, f, L, name='topsides', mat='hull', crease=24)
        t.put(hull ^ nose, f, O if sx > 0 else M_, name='bows', mat='hull', crease=24)
        for s2 in (1, -1):
            t.metal('thruster lips', K).hoop((HX * sx + s2 * beam(26.5) * 0.985, 4.3, 26.5), X, 1.4, 0.16, 20, 6)
        t.spin('thruster ' + n, (HX * sx, 4.3, 26.5), X, 2.4)
        for i in range(4):
            t.metal('thrusters', 'brass', 'thruster ' + n).cube(V(HX * sx, 4.3, 26.5) + about(X, i * 90) @ V(0, 0.65, 0), (0.05, 0.62, 0.24), about(X, i * 90) @ about(Y, 28))
        # windows along the side, a storey of them, a door with a gangway; tyres hung over the side for the quay
        for s2 in (1, -1):
            for i, z in enumerate((-13.5, -9.5, -5.5, 5, 9, 13)):
                w = beam(z) * 0.952
                y = keel(z) + (deck(z) - keel(z)) * 0.665
                t.sticker('windows', 'home' if (i * 5 + s2 + sx) % 3 else 'home dark', 'base', 'lit').paper((HX * sx + s2 * (w + 0.03), y, z), 1.5, 1.4, about(Y, 90 * s2) @ about(X, -10))
                t.sticker('windows', 'home dark' if (i + s2) % 2 else 'home', 'base', 'lit').paper((HX * sx + s2 * (w + 0.03), y, z + 1.7), 1.5, 1.4, about(Y, 90 * s2) @ about(X, -10))
            for z in (-15, -4, 7, 18):
                x = HX * sx + s2 * (beam(z) + 0.28)
                t.tray('fenders', 'rubber', S_).lathe([[0.42, -0.24], [0.8, -0.28], [0.9, 0], [0.8, 0.28], [0.42, 0.24]], (x, 2.0, z), X, 14, hint=Y)
                t.metal('fender ropes', 'timber', fine=True).bar((x, 2.7, z), (x - s2 * 0.9, deck(z) - 0.3, z), 0.035, 0, 5)
        t.number((HX * sx + sx * (beam(19) * 0.93), 4.2, 19), 2.3, '47' if sx > 0 else '74', about(Y, 90 * sx) @ about(X, -12) @ about(Z, 0))
        # the deck: planks between rails, bollards, hatches, vents
        pts = [(HX * sx + s2 * beam(z) * 0.6, deck(z) + 0.04, z) for s2, zs in ((1, np.linspace(-17, 27, 12)), (-1, np.linspace(27, -17, 12))) for z in zs]
        t.rail(pts, 1.1, colour=O, gap=2.6, r=0.035)
        for z in (-15, -1, 23):
            for s2 in (1, -1):
                t.metal('bollards', K).lathe([[0.2, 0], [0.16, 0.1], [0.16, 0.42], [0.27, 0.48], [0.24, 0.6], [0, 0.62]], (HX * sx + s2 * 0.5, deck(z) + 0.18, z), Y, 10)
        t.metal('deck gear', 'iron').greeble((HX * sx, deck(20) + 0.25, 20.5), (0, 0, 3), (1.5, 0, 0), 6, 1.1, 4 + sx, (0.2, 0.42))
        t.ladder((HX * sx - sx * beam(-1) * 1.02, 0.4, -1), (HX * sx - sx * beam(-1) * 0.72, deck(-1) + 0.2, -1), (-sx, 0, 0))
        a = V(HX * sx + sx * 1.75, 8.3, 32)
        t.metal('anchors', K).slab([[-0.12, 0.9], [0.12, 0.9], [0.14, -0.5], [0.75, -0.1], [0.8, -0.45], [0, -1.05], [-0.8, -0.45], [-0.75, -0.1], [-0.14, -0.5]], -0.14, 0.14, 'z', 0.03, at=a - V(0, 1.6, 0.2), rot=about(Y, 62 * sx))
    # ------------------------------------------------------------ the gantry: two arches that lean forward like a runner, and the back they carry
    legs = lambda top, thick, lean: curve(mirrored([(0, top + 1.3, 1), (6.5, top + 1.0), (11.5, top - 1.4), (15.4, top - 5.6), (17.4, 6.2, 1), (16.8, 4.4, 1), (12.0, 4.4, 1), (11.7, 6.2, 1), (10.8, top - 6.4), (7.6, top - 3.4), (0, top - 1.8, 1)]))
    W1 = 2.0
    for z0, top, lean, col in ((8.5, 17.5, 13, L), (-13, 19.5, 13, L)):
        a = legs(top, W1, lean)
        m = cast(a, W1, ((0, 0.45), (0.5, 0.86), (1.2, 1)), 1.6)
        m = sink(m, pockets(a.buffer(-0.75), [[(8.4, 30), (9.4, 8)], [(-8.4, 30), (-9.4, 8)], [(13.6, 20), (11.5, 9)], [(-13.6, 20), (-11.5, 9)], [(20, 8.6), (9, 9.4)], [(-20, 8.6), (-9, 9.4)], [(0, 0), (0, 40)]], 1.0, 0.7, 0.5), W1, 0.42, 0.15)
        Q = about(X, lean)
        t.put(m, (Q, V(0, 0, z0) + V(0, 5, 0) - Q @ V(0, 5, 0)), col, name='arches', mat='hull', crease=24)
    # the back: from a beak in front of the first arch to the tail boom behind the second
    spine = curve([(24.5, 17.4, 1), (21, 19.8), (12, 20.8), (0, 20.9), (-14, 22.6), (-27, 21.6), (-31, 20.0, 1), (-29, 18.4, 1), (-16, 17.2), (0, 16.4), (13, 15.6), (19, 14.2, 1), (24, 15.2, 1)])
    m = cast(spine, [(-31, 0.7), (-16, 3.0), (6, 3.3), (20, 2.7), (24.5, 1.4)], ((0, 0.42), (0.8, 0.82), (2.2, 1)), 1.6)
    m = m - union([place(prism(curve([(z - 2.6, 17.6, 1), (z + 2.7, 17.6, 1), (z + 3.5, 19.7, 1), (z - 1.7, 19.9, 1)]), -20, 20), side()) for z in (-20.5,)])
    m = place(m, side())
    up = place(prism(curve([(-60, 20.4, 1), (-14, 20.4, 1), (0, 19.0, 1), (14, 18.6, 1), (60, 18.4, 1), (60, 60, 1), (-60, 60, 1)]), -30, 30), side())
    t.put(m - up, front(), L, name='back', mat='hull', crease=24)
    t.put(m ^ up, front(), M_, name='back tops', mat='hull', crease=24)
    for sx in (1, -1):
        for z in (-9, -3, 3, 9, 15):
            t.sticker('windows', 'home' if (z + sx) % 4 else 'home dark', 'base', 'lit').paper((3.24 * sx if z < 14 else 3.02 * sx, 17.75, z), 1.5, 1.5, about(Y, 90 * sx))
        t.rail([(2.0 * sx, 20.75 + (0.4 if z < -8 else 0), z) for z in np.linspace(-9, 15, 7)], 1.1, colour=O, gap=2.4, r=0.035)
    # ------------------------------------------------------------ the bridge: a glass beak that hangs from the front of it and looks straight down at the load
    c = V(0, 16.2, 21.5)
    o = lambda w, f, b, y: [c + V(x, y, z) for x, z in ((-w * 0.45, f), (w * 0.45, f), (w, f * 0.3), (w, -b), (-w, -b), (-w, f * 0.3))]
    t.canopy(o(3.4, 6.2, 2.6, 1.4) + o(3.7, 5.2, 3.0, -0.9) + o(1.9, 2.6, 2.2, -3.3), 'base', K, 0.11, lambda n, q: n[1] > 0.8 or n[2] < -0.6, O, glass='dark', bars=())
    t.lamp(c + V(1.3, -2.9, 4.2), V(0, -0.7, 1), 0.42, 'glow')
    t.lamp(c + V(-1.3, -2.9, 4.2), V(0, -0.7, 1), 0.42, 'glow')
    t.metal('masts', K).bar((0, 20.6, 17), (0, 27.6, 16), 0.13, 0, 6)
    rd = t.spin('radar', (0, 26.4, 16.2), Y, 0.7)
    t.metal('radars', O, rd).slab([[-1.7, -0.22], [1.7, -0.22], [1.4, 0.3], [-1.4, 0.3]], -0.09, 0.09, 'z', 0.02, at=(0, 26.7, 16.2))
    for x, y in ((1.4, 24.6), (-1.4, 24.6), (0.9, 25.6), (-0.9, 25.6)):
        t.metal('masts', K, fine=True).bar((0, y, 16.4), (x, y, 16.4), 0.05, 0, 5)
        t.lamp((x, y, 16.5), Z, 0.17, 'glow')
    # ------------------------------------------------------------ four fans on shoulders: they lie flat to hover and tip to go
    for z, r, y, e in ((10.2, 6.6, 17.2, 15.2), (-12.4, 8.2, 19.4, 15.6)):
        for sx in (1, -1):
            n = f"{'front' if z > 0 else 'back'} {'left' if sx > 0 else 'right'}"
            a, b = V(9.4 * sx, y - 1.0, z), V((e + 1.2) * sx, y + 0.9, z)
            Lk = float(np.linalg.norm(b - a))
            w = curve([(-0.4, 1.7, 1), (Lk * 0.5, 1.75), (Lk + 0.6, 1.0, 1), (Lk + 0.6, -1.0, 1), (Lk * 0.5, -1.5), (-0.4, -2.2, 1)])
            t.put(cast(w, [(0, 2.0), (Lk, 1.25)], ((0, 0.4), (0.4, 0.85), (1.0, 1)), 1.4), span(a, b, Y), M_, name='shoulders', mat='hull', crease=24)
            q = t.hinge('tilt ' + n, b, X, -12, 82)
            t.hub(b, X, 1.35, 1.2, q, O, K, 8)
            cc = b + V((r * 1.2 + 0.9) * sx, 0.2, 0)
            fan(t, n, cc, r, q, L, 'hull red', rate=2.8)
            t.metal('fan struts', K, q).bar(b, cc - V(r * 1.05 * sx, 0, 0), 0.6, 0.1, 10)
            t.light('nav lamps', 'signal' if sx > 0 else 'mint', q, False).ball(cc + V(r * 1.2 * sx, 0.3, 0), 0.3, 8, 5)
    # ------------------------------------------------------------ the tail: two fins that lean out, a blade between them
    for sx, n in ((1, 'left'), (-1, 'right')):
        fin = curve([(-22, 8.4, 1), (-29, 13.0), (-35, 23), (-39.5, 29.5, 1), (-44.4, 30.2, 1), (-42.6, 22), (-41.0, 12.5, 1), (-37, 10, 1)])
        Q = about(Z, -7 * sx)
        f = (Q @ side()[0], V(HX * sx, 9, 0) - Q @ V(0, 9, 0))
        m = cast(fin, [(-44, 0.24), (-34, 0.62), (-22, 0.36)], ((0, 0.2), (0.6, 0.8), (1.6, 1)))
        stripe = prism(rect(-60, 22.4, 0, 26.6), -5, 5)
        t.put(m - stripe, f, R_, name='fins', mat='hull')
        t.put(m ^ stripe, f, L, name='fin bands', mat='hull')
        g = t.hinge('rudder ' + n, f[0] @ V(-41.6, 18, 0) + f[1], f[0] @ unit(V(-0.09, 1, 0)), -28, 28)
        t.metal('rudders', S_, g).slab([[-41.2, 12.6], [-42.8, 22], [-44.3, 29.6], [-47.2, 29.4], [-46.2, 21], [-44.4, 13]], -0.2, 0.2, 'x', 0.05, frame=np.column_stack([f[0][:, 0], f[0][:, 1], f[0][:, 2]]), at=f[1])
        t.number(f[0] @ V(-38.8, 24.5, 0.62 * sx) + f[1], 3.0, '47', Q @ about(Y, 90 * sx))
    y = 24.4
    bl = curve(mirrored([(0, -33.4, 1), (9, -34.6), (17.6, -37.2, 1), (17.4, -40.8, 1), (8, -38.4), (0, -37.6, 1)]))
    t.put(cast(bl, 0.42, ((0, 0.2), (0.7, 0.85), (1.6, 1))), plan((0, y, 0)), L, name='tail blades', mat='hull')
    el = t.hinge('elevator', (0, y, -38), X, -26, 26)
    t.metal('rudders', S_, el).slab(mirrored([(0, -37.9), (8, -38.7), (16, -40.6), (15.6, -42.6), (7, -40.9), (0, -40.2)]), y - 0.16, y + 0.16, 'y', 0.05)
    t.put(cast(curve([(-31.5, 18.6, 1), (-28, 21.4), (-34, 24.6, 1), (-38, 24.4, 1), (-34.4, 21)]), 0.7, ((0, 0.35), (0.5, 1))), side(), M_, name='back', mat='hull')
    # ------------------------------------------------------------ the load: a pallet as big as a street, on four ropes; it goes down onto the quay
    p = t.slide('load', (0, 7.4, -2), Y, -5.6, 1.4)
    t.put(cast(curve([(-9.2, 11.5, 1), (9.2, 11.5, 1), (10.2, 9.5, 1), (10.2, -14.6, 1), (8.8, -16.2, 1), (-8.8, -16.2, 1), (-10.2, -14.6, 1), (-10.2, 9.5, 1)]), 0.5, ((0, 0.6), (0.2, 1))), plan((0, 6.7, 0)), K, p, 'pallets', 'metal')
    rng = np.random.default_rng(8)
    cols = ['teal', 'signal', 'cobalt', 'mustard', 'hull red', 'sand', 'mint', 'slate blue']
    for i, z in enumerate((-12.2, -5.4, 1.4, 8.0)):
        for k in range(4):
            for r in range(2 if (i + k) % 3 else 1):
                bits.crate(t, p, ((k - 1.5) * 4.9, 8.6 + r * 2.72, z), (2.2, 1.32, 3.1), cols[int(rng.integers(8))], i * 7 + k)
    t.metal('tanks', 'pale steel', p).lathe([[0, -3.2], [1.2, -3.0], [1.75, -2.2], [1.75, 2.2], [1.2, 3.0], [0, 3.2]], (-2.45, 13.0, 1.4), Z, 16)
    for sx in (1, -1):
        for z in (8.4, -13.4):
            t.rope('base', (8.6 * sx, 15.0 if z > 0 else 16.6, z + 0.6), p, (9.3 * sx, 7.0, z), 0.09)
    # ------------------------------------------------------------ on the right hull a crane, on the left the cabin of whoever minds the load
    organs.crane(t, 'crane', (-HX, deck(17) + 0.3, 16.2), 4.2, 15, O, r=0.36, lean=24)
    homes.home(t, 'base', (HX, deck(-1) + 0.2, 1.2), (2.0, 1.9, 3.4), L, M_, seed=5, floors=1, foot=0.3)
    for (x, y, z, w, s_, sh, ld, ps) in ((HX + 0.6, deck(22) + 0.2, 24.4, 20, 'driller', 'lamp', None, dict(armL=-70, foreL=-40)), (-HX + 0.5, deck(8) + 0.15, 8, -80, 'visor', 'tube', None, dict(armR=-150)), (1.2, 20.9, 12.2, 60, 'moss', 'coat', None, dict(armL=-50, armR=-50)), (HX - 0.8, deck(-10) + 0.1, -10, -120, 'plated', 'hard', 'box', dict(armL=-62, armR=-62))):
        folk.figure(t, 'base', (x, y, z), w, s_, sh, ld, ps)
    for sx in (1, -1):
        t.lamp((HX * sx, deck(33) + 0.9, 33.4), V(0, -0.15, 1), 0.36, 'glow')
        t.metal('masts', K).bar((HX * sx, deck(33), 33.1), (HX * sx, deck(33) + 0.9, 33.1), 0.12, 0, 6)
    t.seat('deck', (HX, deck(14) + 0.2, 14))
    t.seat('back', (0, 20.95, 4))
    organs.dress(t, 26, 21, names=('topsides', 'arches', 'back', 'shoulders'), walls=0.95, big=0.55)
    t.info['stance'] = {'crane': 40, 'tilt front left': 14, 'tilt front right': 14, 'tilt back left': 14, 'tilt back right': 14}
    t.info['boat'] = {'tilt': ['tilt front left', 'tilt front right', 'tilt back left', 'tilt back right'], 'rudder': ['rudder left', 'rudder right'], 'lift': 'elevator', 'load': 'load'}
    t.info['smokes'] = []
    return t


def skimmer():
    t = Forge('skimmer', 'Skimmer', 3.4, kind='boat', floats=True, about='A barrow with fans. Everybody has a cousin who owns one')
    A, L, K, O = 'teal', 'cream', 'dark iron', 'signal'
    # ------------------------------------------------------------ a wedge for a hull: low nose, high square stern
    rows = []
    for z, w, k, d in ((5.2, 0.35, 0.55, 0.95), (4.4, 0.95, 0.1, 1.15), (3.0, 1.35, -0.25, 1.35), (0.5, 1.5, -0.35, 1.3), (-2.4, 1.5, -0.35, 1.35), (-4.2, 1.42, -0.1, 1.6), (-5.2, 1.2, 0.35, 1.9)):
        rows.append((z, [(0.05, k), (w * 0.8, k + 0.22), (w, k + (d - k) * 0.5), (w * 0.96, d), (0.05, d)]))
    h = lofted(ribs(rows))
    bed = brick((0, 1.55, -1.9), (1.22, 0.75, 2.55))
    low = place(prism(rect(-9, -4, 9, 0.35), -9, 9), side())
    t.put((h - bed) - low, front(), A, name='hull', mat='paint', crease=24)
    t.put(h ^ low, front(), 'coal', name='hull bottom', mat='paint', crease=24)
    # the cab: glass all round, set to one side
    c = V(0.3, 1.25, 1.9)
    o = lambda w, f, b, y: [c + V(x, y, z) for x, z in ((-w, f), (w, f), (w, -b), (-w, -b))]
    t.canopy(o(0.78, 1.25, 0.75, 0) + o(0.62, 0.35, 0.7, 1.12), 'base', K, 0.045, lambda n, q: n[1] > 0.8 or n[2] < -0.8, L, glass='clear')
    t.chair(c + V(0, -0.35, -0.2), 0.85)
    folk.figure(t, 'base', c + V(0, -0.33, -0.12), 0, 'moss', 'lamp', None, dict(sit=1), 0.92)
    t.grab((-0.75, 1.36, 2.9), (-0.75, 1.36, 1.5), (0, 0.28, 0), 0.03, colour=O)
    t.lamp((0.55, 0.95, 4.75), Z, 0.15, 'glow')
    t.lamp((-0.55, 0.95, 4.75), Z, 0.15, 'glow')
    # two fans beside it, a third in the tail; arms like a gull's wing
    for sx, n in ((1, 'left'), (-1, 'right')):
        a, b, e = V(1.2 * sx, 1.15, 0.6), V(2.0 * sx, 2.05, 0.35), V(2.75 * sx, 1.75, 0.3)
        for p, q in ((a, b), (b, e)):
            Lk = float(np.linalg.norm(q - p))
            t.put(cast(curve([(-0.12, 0.2, 1), (Lk + 0.12, 0.16, 1), (Lk + 0.12, -0.14, 1), (-0.12, -0.2, 1)]), 0.42, ((0, 0.4), (0.08, 1))), span(p, q, Y), L, name='wings', mat='paint')
        w = t.hinge('tilt ' + n, e, X, -20, 80)
        t.hub(e, X, 0.27, 0.24, w, O, K, 6)
        fan(t, n, e + V(1.62 * sx, 0, 0), 1.22, w, L, 'signal', 7, 0.36, 4.5)
    boom = curve([(-4.6, 1.75, 1), (-6.6, 3.0, 1), (-7.12, 3.12, 1), (-7.12, 2.62, 1), (-6.6, 2.4, 1), (-5.0, 0.9, 1)])  # ends where the ring of the tail fan begins
    t.put(cast(boom, 0.22, ((0, 0.4), (0.1, 1))), side(), A, name='booms', mat='paint')
    fan(t, 'tail', V(0, 3.05, -8.1), 0.85, 'base', L, 'signal', 6, 0.36, 5)
    for sx, n in ((1, 'left'), (-1, 'right')):
        g = t.hinge('rudder ' + n, (0.95 * sx, 3.1, -8.0), Y, -30, 30)
        t.put(cast(curve([(-7.5, 2.8, 1), (-8.4, 4.4, 1), (-9.5, 4.5, 1), (-9.2, 2.6, 1)]), 0.06, ((0, 0.3), (0.05, 1))), side((1.05 * sx, 0, 0)), O, g, 'fins', 'paint')
    # what is in the bed: sacks, a barrel, a ladder, boxes lashed down
    for x, y, z, hw, hh, hd, col in ((0.6, 1.25, -0.6, 0.5, 0.42, 0.6, 'mustard'), (-0.55, 1.15, -0.7, 0.52, 0.33, 0.5, 'timber'), (0.5, 1.2, -2.2, 0.6, 0.38, 0.8, 'slate blue'), (-0.6, 1.5, -2.6, 0.42, 0.62, 0.42, 'hull red')):
        t.paint('boxes', col).block((x, y, z), (hw, hh, hd), 0.05)
        t.metal('straps', K, fine=True).cube((x, y, z), (hw + 0.012, hh + 0.012, 0.05))
    t.metal('barrels', 'brass').lathe([[0.3, 0], [0.36, 0.05], [0.39, 0.45], [0.36, 0.85], [0.3, 0.9], [0, 0.9]], (0.3, 0.82, -3.75), Y, 14)
    t.tray('skids', 'rubber', K).bar((0.9, -0.42, 2.6), (0.9, -0.42, -3.6), 0.12, 0.04, 8, True)
    t.number((1.5, 0.95, -2.0), 0.55, '12', about(Y, 90), True)
    t.seat('deck', (-0.6, 1.4, 2.0))
    t.info['cut'] = 0.8
    t.info['stance'] = {'tilt left': 10, 'tilt right': 10}
    t.info['boat'] = {'tilt': ['tilt left', 'tilt right'], 'rudder': ['rudder left', 'rudder right'], 'dry': True}
    return t


ALL = [gannet, skimmer]
