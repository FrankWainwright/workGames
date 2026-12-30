# What drives on the roads: the Hauler, which takes ore from the mine to the quay and bends in the middle, and the Tick, a buggy
# that everybody drives badly.
import math

import numpy as np

import bits
import folk
import organs
from castings import Forge, V, X, Y, Z, about, brick, cast, curve, front, groove, limb, lofted, mirrored, place, plan, pockets, prism, rect, ribs, side, sink, span, tube, union, unit


def hauler():
    t = Forge('hauler', 'Hauler', 8.4, kind='truck', about='It takes ore from the mine to the quay, day and night. It stops for dwarves. It takes a while')
    A, L, K, O, S_ = 'mustard', 'cream', 'dark iron', 'signal', 'coal'
    R, W = 1.75, 1.5
    wheels = []

    def axle(n, z, x, up='base', steer=False, side_=(1, -1)):
        for sx in side_:
            s = 'left' if sx > 0 else 'right'
            b = up
            if steer:
                b = t.hinge(f'{n} steer {s}', (x * sx, R, z), Y, -34, 34, up)
            w = t.spin(f'{n} wheel {s}', (x * sx, R, z), X, 1, b)
            t.wheel(w, (x * sx, R, z), R, W, 'cream', 13, side=sx)
            wheels.append(dict(bone=w, r=R))
        t.metal('axles', K, up).bar((-x + 0.4, R, z), (x - 0.4, R, z), 0.34, 0.05, 10)
        t.metal('diffs', 'iron', up).ball((0, R, z), 0.72, 12, 8)

    axle('front', 4.4, 2.75, steer=True)
    axle('drive', -1.0, 2.75)
    axle('back', -4.7, 2.75)
    # ------------------------------------------------------------ the tractor: a wedge of a bonnet that is all grille, the cab pushed out to one side over the wheel
    fr = curve([(7.2, 1.5, 1), (7.6, 2.4, 1), (6.4, 2.75), (3.0, 2.65), (-6.0, 2.55, 1), (-6.6, 2.0, 1), (-6.2, 1.4, 1), (0, 1.25), (6, 1.3)])
    for sx in (1, -1):
        t.put(cast(fr, 0.16, ((0, 0.5), (0.05, 1))), side((1.15 * sx, 0, 0)), S_, name='chassis', mat='metal')
    hood = []
    for z, w, lo, hi in ((7.9, 1.55, 1.7, 3.6), (7.6, 1.9, 1.5, 4.3), (5.6, 2.0, 2.4, 5.0), (3.0, 2.0, 2.6, 5.3), (1.6, 1.9, 2.6, 5.35)):
        hood.append((z, [(0.05, lo), (w * 0.9, lo), (w, lo + 0.5), (w * 0.98, hi - 0.55), (w * 0.72, hi), (0.05, hi + 0.12)]))
    h = lofted(ribs(hood))
    t.put(h - brick((0, 2.75, 7.9), (1.32, 0.78, 0.9)), front(), A, name='bonnet', mat='paint', crease=24)
    t.grille((0, 2.75, 7.42), 2.6, 1.5, bars=7, deep=0.1)
    for sx in (1, -1):
        t.lamp((1.42 * sx, 3.95, 7.62), Z, 0.27, 'glow')
        t.lamp((0.75 * sx, 4.12, 7.55), Z, 0.2, 'glow')
        t.put(cast(curve([(6.3, 3.1, 1), (6.2, 3.9), (5.2, 4.15), (3.4, 4.1), (2.6, 3.6), (2.4, 2.9, 1), (2.75, 2.9, 1), (3.1, 3.5), (4.4, 3.72), (5.6, 3.55), (5.95, 3.1, 1)]), 0.86, ((0, 0.6), (0.06, 1))), side((2.85 * sx, 0, 0)), S_, name='mudguards')
    bump = curve(mirrored([(0, 8.7, 1), (2.2, 8.5, 1), (3.3, 7.4, 1), (3.3, 6.9, 1), (2.6, 7.2, 1), (1.6, 7.9, 1), (0, 8.0, 1)]))
    t.put(cast(bump, 0.42, ((0, 0.6), (0.08, 1))), plan((0, 1.35, 0)), O, name='bumpers', mat='paint')
    t.number((0, 1.36, 8.72), 0.62, '308', bone='base')
    # the cab, high up on the left, with a way up
    c = V(1.35, 5.0, 2.2)
    o = lambda w, f, b, y, x=0: [c + V(x + a, y, z) for a, z in ((-w, f), (w, f), (w, -b), (-w, -b))]
    t.canopy(o(1.35, 1.5, 1.5, 0.35) + o(1.42, 1.95, 1.5, 1.0) + o(1.25, 1.1, 1.4, 2.35), 'base', K, 0.07, lambda n, q: abs(n[1]) > 0.75 or n[2] < -0.8, A, glass='clear')
    t.put(cast(curve([(-0.3, -1.6, 1), (3.0, -1.6, 1), (3.0, 1.9, 1), (-0.3, 1.9, 1)]), 0.3, ((0, 0.5), (0.08, 1))), plan((0, 5.1, 2.2)), S_, name='cab floors', mat='metal')
    t.chair(c + V(0, 0.4, -0.2), 0.95)
    folk.figure(t, 'base', c + V(0, 0.45, -0.1), 0, 'rust', 'lamp', None, dict(sit=1), 0.95)
    t.lamp(c + V(-0.7, 2.5, 1.2), V(0, -0.2, 1), 0.17, 'glow')
    t.lamp(c + V(0.7, 2.5, 1.2), V(0, -0.2, 1), 0.17, 'glow')
    t.light('beacons', 'signal', 'base', False).ball(c + V(0, 2.62, -0.6), 0.17, 8, 5)
    organs.stairs(t, (3.0, 1.9, 0.6), (3.0, 5.3, 2.6), 0.7, colour=O, step=0.36, rails=(1,))
    # engine and stacks behind and beside it
    bits.engine(t, 'base', (-0.75, 4.0, 0.1), (1.35, 1.1, 1.5), 'iron', 9, 0)
    for x, y in ((-2.1, 8.0), (-1.55, 7.4)):
        t.metal('stacks', K).pipe([(x, 3.6, 0.6), (x, 5, 0.6), (x, y - 0.6, 0.6), (x - 0.1, y, 0.1)], 0.2, 10, seg=3)
        t.metal('stack guards', 'pale steel', fine=True).lathe([[0.3, 5.0], [0.3, 6.6]], (x, 0, 0.6), Y, 10)
    t.tray('tanks', 'metal', 'pale steel').lathe([[0, -1.4], [0.6, -1.3], [0.72, -1.0], [0.72, 1.0], [0.6, 1.3], [0, 1.4]], (-2.7, 3.0, 1.75), Z, 14)
    t.put(cast(curve([(1.3, 4.5, 1), (-6.2, 4.15, 1), (-6.2, 3.75, 1), (1.3, 3.75, 1)]), 3.2, ((0, 0.8), (0.1, 1)), 1.0), side(), S_, name='back mudguards', mat='metal')
    # ------------------------------------------------------------ the hinge, and a hopper on six more wheels
    h0 = (0, 2.5, -7.6)
    p = t.hinge('hitch', h0, Y, -62, 62)
    t.hub(h0, Y, 0.85, 0.8, 'base', O, K, 8)
    t.put(cast(curve([(-6.0, 2.9, 1), (-7.6, 3.1), (-8.4, 2.5), (-7.6, 1.9), (-6.0, 2.1, 1)]), 0.5, ((0, 0.6), (0.08, 1))), side(), K, name='hitches', mat='metal')
    neck = curve([(-7.3, 3.6, 1), (-9.4, 4.0), (-11, 3.0, 1), (-24.6, 3.0, 1), (-25.0, 2.0, 1), (-11.6, 1.9, 1), (-10, 1.9), (-8.2, 2.9, 1), (-7.0, 2.9, 1)])
    for sx in (1, -1):
        t.put(cast(neck, 0.2, ((0, 0.5), (0.06, 1))), side((0.95 * sx, 0, 0)), K, p, 'chassis', 'metal')
    for i, z in enumerate((-15.6, -19.4, -23.2)):
        axle(f'hopper {i + 1}', z, 2.75, p)
    tip = t.hinge('tip', (0, 3.2, -24.4), X, -48, 0, p)
    rows = []
    for z, wb, wt, yb, yt in ((-10.2, 2.1, 3.2, 5.3, 7.7), (-11.6, 1.9, 3.7, 3.4, 8.0), (-17.8, 1.9, 3.75, 3.3, 7.5), (-23.6, 1.9, 3.7, 3.4, 7.6), (-25.2, 1.9, 3.3, 5.0, 7.4)):
        rows.append((z, [(0.05, yb), (wb, yb), (wb + (wt - wb) * 0.55, yb + (yt - yb) * 0.34), (wt, yt - 0.35), (wt, yt), (0.05, yt)]))
    tub = lofted(ribs(rows))
    inner = lofted(ribs([(z, [(0.05, yb + 0.4), (max(0.3, wb - 0.3), yb + 0.4), (wt - 0.32, yt + 0.5), (0.05, yt + 0.5)]) for z, wb, wt, yb, yt in ((-10.8, 2.0, 3.2, 5.3, 7.7), (-17.8, 2.0, 3.75, 3.4, 7.6), (-24.6, 2.0, 3.3, 4.6, 7.5))]))
    t.put(tub - inner, front(), A, tip, 'hoppers', 'paint', 24)
    for z in (-12.4, -15.0, -17.6, -20.2, -22.8):
        for sx in (1, -1):
            t.put(cast(curve([(1.95, 3.4, 1), (3.1, 4.9, 1), (3.72, 7.3, 1), (3.98, 7.3, 1), (3.35, 4.7, 1), (2.2, 3.2, 1)]), 0.16, ((0, 0.6), (0.04, 1))), (np.diag([sx, 1.0, sx]), V(0, 0.1, z)), S_, tip, 'hopper ribs', 'metal')
    t.number((3.55, 6.1, -17), 1.5, '308', about(Y, 90) @ about(X, -17), True, tip)
    # a heap of ore with something in it that shines
    rng = np.random.default_rng(12)
    lo = t.load('load', (0, 4.2, -17.6), 'ore', tip, heap=True)
    rock = t.tray('ore', 'paint', '#4b4350', lo)
    heap = [(z, w, y) for z, w, y in ((-11.2, 1.6, 7.4), (-13.0, 2.9, 8.2), (-16, 3.2, 8.9), (-19, 3.2, 8.7), (-22, 3.0, 8.1), (-24.2, 2.0, 7.3))]
    t.put(lofted(ribs([(z, [(0.05, 6.0), (w, 6.0), (w, 6.9), (w * 0.55, y - 0.35), (0.05, y)]) for z, w, y in heap])), front(), '#4b4350', lo, 'ore', 'paint', 20)
    for _ in range(46):
        z, x = rng.uniform(-23.6, -11.8), rng.uniform(-2.6, 2.6)
        y = np.interp(-z, [-q[0] for q in heap], [q[2] for q in heap]) - abs(x) * 0.42
        r = rng.uniform(0.18, 0.55)
        rock.cube((x, y, z), (r, r * 0.8, r * 0.9), about(unit(rng.normal(size=3)), rng.uniform(0, 180)))
        if rng.random() < 0.28:
            t.light('ore light', '#c45aa0', lo, False).cube((x + 0.3, y + 0.2, z), (r * 0.35, r * 0.7, r * 0.3), about(unit(rng.normal(size=3)), rng.uniform(0, 90)))
    t.piston(p, (0, 2.6, -13.2), tip, (0, 3.6, -15.8), 0.24, near=(0, 3.2, -24.4)) if False else None
    for sx in (1, -1):
        t.light('tail lamps', 'signal', p, False).cube((1.5 * sx, 2.5, -25.05), (0.24, 0.14, 0.05))
    t.seat('back', (0, 3.6, -3.4))
    t.info['cut'] = 1.4
    t.info['wheels'] = wheels
    t.info['trails'] = dict(steer=['front steer left', 'front steer right'], nose=4.4, tail='hitch', back=17)
    t.info['smokes'] = [[-2.2, 8.0, 0.1, 'base', 0.45]]
    t.info['stance'] = {'hitch': 16, 'front steer left': 14, 'front steer right': 14}
    return t


def tick():
    t = Forge('tick', 'Tick', 2.2, kind='truck', about='A buggy with one lamp that works. The other one is why it has a cage')
    A, L, K, O = 'signal', 'cream', 'dark iron', 'mustard'
    R, W, x = 0.55, 0.46, 0.98
    wheels = []
    for n, z in (('front', 1.35), ('back', -1.3)):
        for sx in (1, -1):
            s = 'left' if sx > 0 else 'right'
            b = t.hinge(f'steer {s}', (x * sx, R, z), Y, -34, 34) if n == 'front' else 'base'
            w = t.spin(f'{n} wheel {s}', (x * sx, R, z), X, 1, b)
            t.wheel(w, (x * sx, R, z), R, W, L, 11, side=sx)
            wheels.append(dict(bone=w, r=R))
            for dz in (-0.22, 0.22):
                t.metal('arms', K).bar((0.36 * sx, 0.72, z + dz), (x * 0.82 * sx, R, z), 0.045, 0.01, 6)
            t.metal('springs', O).bar((0.42 * sx, 1.12, z * 0.92), (0.78 * sx, R + 0.05, z), 0.075, 0.01, 8)
    body = lofted(ribs([(z, [(0.03, a), (w * 0.8, a), (w, a + 0.2), (w * 0.92, b), (0.03, b + 0.03)]) for z, w, a, b in ((2.05, 0.24, 0.62, 0.86), (1.4, 0.42, 0.5, 1.04), (0.6, 0.66, 0.42, 1.08), (-0.7, 0.7, 0.42, 1.0), (-1.5, 0.56, 0.5, 1.02), (-1.9, 0.44, 0.62, 0.98))]))
    t.put(body - brick((0, 1.0, -0.12), (0.5, 0.42, 0.62)), front(), A, name='tubs', crease=24)
    t.chair((0, 0.55, -0.42), 0.72, colour='coal')
    folk.figure(t, 'base', (0, 0.42, -0.28), 0, 'coat', 'coat', None, dict(sit=1, armL=-64, armR=-64), 0.94)
    t.metal('wheel', K).hoop((0, 1.16, 0.42), unit(V(0, 0.55, -0.8)), 0.19, 0.022, 14, 6)
    cage = [((0.52, 1.0, 0.62), (0.46, 1.98, -0.1)), ((0.46, 1.98, -0.1), (0.46, 1.98, -0.85)), ((0.46, 1.98, -0.85), (0.5, 1.0, -1.45)), ((0.5, 1.02, -0.75), (0.46, 1.98, -0.85))]
    for a, b in cage:
        t.metal('cages', K).bar(a, b, 0.04, 0.008, 7, True)
    for y, z in ((1.98, -0.1), (1.98, -0.85)):
        t.metal('cages', K).bar((-0.46, y, z), (0.46, y, z), 0.04, 0.008, 7)
    t.paint('roofs', L).slab([[-0.5, -0.92], [0.5, -0.92], [0.5, 0.0], [-0.5, 0.0]], 2.0, 2.05, 'y', 0.01)
    t.lamp((0.3, 1.02, 1.92), V(0, -0.05, 1), 0.13, 'glow')
    t.metal('lamps', K).lathe([[0.13, -0.08], [0.14, 0.02], [0.1, 0.0], [0, -0.03]], (-0.3, 1.0, 1.9), unit(V(-0.3, -0.5, 1)), 10)
    t.lamp((0, 2.12, 0.0), Z, 0.1, 'glow')
    bits.engine(t, 'base', (0, 1.12, -1.55), (0.34, 0.26, 0.34), 'iron', 4, 2)
    t.paint('boxes', 'moss').block((0.0, 1.52, -1.5), (0.42, 0.18, 0.3), 0.03)
    t.metal('straps', K, fine=True).cube((0.0, 1.52, -1.5), (0.43, 0.19, 0.03))
    t.metal('whips', K, fine=True).bar((-0.44, 1.0, -1.7), (-0.5, 3.2, -1.95), 0.014, 0, 5)
    t.paint('flags', O).slab([[-1.95, 3.18], [-2.4, 3.05], [-1.95, 2.92]], -0.51, -0.49, 'x', 0)
    t.number((0.71, 0.86, -0.4), 0.3, '5', about(Y, 90), True)
    t.info['wheels'] = wheels
    t.info['trails'] = dict(steer=['steer left', 'steer right'], nose=1.35)
    t.info['cut'] = 0.6
    return t


ALL = [hauler, tick]
