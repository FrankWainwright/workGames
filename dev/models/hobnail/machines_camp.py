# What works round the camp: the Fiddler, a loader with one arm much too big, and the Skillet, a gold pan on three legs.
import math

import numpy as np

import organs
import tech
from castings import Forge, LineString, Point, Polygon, V, X, Y, Z, about, brick, cast, curve, ellipsoid, front, groove, limb, line, lofted, mirrored, place, plan, pockets, prism, rect, rounded, side, sink, span, tube, turn, union, unit


def fiddler():
    t = Forge('fiddler', 'Fiddler', 3.4, kind='tracks', about='A loader on tracks with two arms. The big one lifts boulders, the small one does the fine work, and the driver sits between them')
    C, D, K, L = 'coral', '#b93a3a', 'dark iron', 'cream'
    T = np.eye(3)
    at = V(0, 1.62, -0.1)
    # ------------------------------------------------------------ the hull: plate with hard corners, an engine behind, the cab in front to the left
    p = Polygon([(1.55, 1.05), (1.7, 1.35), (1.45, 1.72), (0.1, 1.78), (-0.2, 2.15), (-1.75, 2.2), (-2.15, 1.85), (-2.1, 1.25), (-1.7, 0.98), (1.2, 0.92)])
    m = cast(p, 0.86, ((0, 0.86), (0.12, 1)))
    m = sink(m, [Polygon([(-1.6, 1.35), (-0.45, 1.35), (-0.45, 1.95), (-1.6, 1.95)])], 0.86, 0.05, 0.03)
    t.put(m, side(), C, name='hulls', crease=24)
    for i in range(5):
        for sx in (1, -1):
            t.metal('louvres', K, fine=True).cube((0.83 * sx, 1.44 + i * 0.11, -1.02), (0.03, 0.025, 0.54), about(Z, -30 * sx))
    t.metal('frames', K).cube((0, 0.98, -0.2), (0.7, 0.16, 1.5)).cube((0, 1.4, 1.42), (1.15, 0.24, 0.3))
    tech.hazard(t, 'base', (0, 1.42, 1.735), 1.5, 0.24, None, 7)
    t.number((0.868, 1.32, 0.55), 0.42, '9', about(Y, 90), True)
    h = t.hinge('hatch', V(0, 2.2, -1.72), X, -72, 0)
    t.paint('hatch', D, h).block((0, 2.22, -1.05), (0.62, 0.05, 0.68), 0.04)
    t.grab(V(-0.16, 2.26, -0.6), V(0.16, 2.26, -0.6), (0, 0.08, 0.02), 0.016, h, K)
    tech.reactor(t, 'base', (0, 1.55, -2.2), X, 0.3, 1.3, L, bars=8)
    # the cab: one seat behind glass, off to one side so that the big arm has room
    c = V(0.36, 1.72, 0.66)
    tech.cab(t, 'base', c, (0.6, 0.84, 0.74), C, None, ('coat',), D, s=0.5, lamps=2)
    # a mast with two cameras, for what the driver cannot see
    foot = V(-0.55, 2.15, -0.35)
    e = t.hinge('stalk left', foot, Z, -12, 12)
    t.metal('camera masts', K, e).bar(foot, foot + Y * 0.95, 0.045, 0.01, 8)
    g = t.hinge('eye left', foot + Y * 0.95, Y, -70, 70, e)
    t.paint('cameras', L, g).block(foot + V(0, 1.08, 0.05), (0.2, 0.09, 0.15), 0.03)
    for sx in (1, -1):
        t.metal('lenses', K, g).bar(foot + V(0.1 * sx, 1.08, 0.18), foot + V(0.1 * sx, 1.08, 0.26), 0.06, 0.01, 12)
    t.light('dim lenses', tech.DIM, g, False).lathe([[0.045, 0], [0, 0.01]], foot + V(0.1, 1.08, 0.262), Z, 10).lathe([[0.045, 0], [0, 0.01]], foot + V(-0.1, 1.08, 0.262), Z, 10)
    t.lamp(foot + V(0, 1.22, 0), Y, 0.05, 'signal', g)
    # ------------------------------------------------------------ tracks on arms: they splay when it stands
    for sx, n in ((1, 'left'), (-1, 'right')):
        a = t.hinge('splay ' + n, (0.75 * sx, 1.12, -0.25), Z * sx, -8, 26)
        w = t.hinge('track arm ' + n, (0.8 * sx, 1.12, -0.25), X, -16, 16, a)
        t.metal('track hips', K, a).ball((0.78 * sx, 1.12, -0.25), 0.27, 14, 8)
        for z in (0.45, -0.95):
            F = span(V(0.8 * sx, 1.1, -0.25 + (z + 0.25) * 0.3), V(1.35 * sx, 0.62, z), Y)
            Lk = 0.75
            t.put(cast(limb(Lk, 0.17, 0.14, [(0.1, 0.15), (0.5, 0.13), (0.9, 0.12)], [(0.1, 0.13), (0.5, 0.05), (0.9, 0.11)]), 0.09, ((0, 0.5), (0.04, 1))), F, K, w, 'track links arms', 'metal')
        t.tracks(w, 1.52 * sx, -1.3, 0.85, 0.44, 0.42, 0.5, 'track ' + n, rim='dark iron')
        skirt = curve([(-1.72, 0.5, 1), (-1.35, 0.98, 1), (-0.5, 1.1), (0.5, 1.02, 1), (1.18, 0.62), (1.24, 0.36, 1), (0.75, 0.3, 1), (0.5, 0.52), (-0.95, 0.52), (-1.3, 0.3, 1)])
        W = 0.07
        s_ = cast(skirt, W, ((0, 0.4), (0.05, 0.85), (0.1, 1)))
        s_ = sink(s_, pockets(skirt.intersection(rect(-1.4, 0.4, 0.75, 1.2)), [[(-0.75, 0), (-0.55, 2)]], 0.09, 0.09, 0.05), W, 0.025, 0.02)
        t.put(s_, side((1.83 * sx, 0, 0)), C, w, 'skirts')
        t.put(cast(curve([(-1.6, 0.86, 1), (-1.3, 1.08, 1), (0.55, 1.1, 1), (1.2, 0.72, 1), (1.32, 0.78, 1), (0.6, 1.2, 1), (-1.35, 1.18, 1), (-1.75, 0.92, 1)]), 0.3), side((1.6 * sx, 0, 0)), D, w, 'track guards')
    # ------------------------------------------------------------ the great hand, carried across the chest like a shield
    S, E, Wr = V(-1.2, 1.42, 1.3), V(-2.0, 1.62, 2.35), V(-1.0, 1.75, 3.2)
    y = t.hinge('great shoulder', S, Y, -45, 45)
    b = t.hinge('great arm', S, unit(np.cross(Y, E - S)), -40, 30, y)
    t.metal('shoulders', K, y).ball(S, 0.33, 16, 10)
    organs.arm(t, b, S, E, Y, 0.3, 0.32, [(0.08, 0.32), (0.5, 0.42), (0.92, 0.34)], [(0.08, 0.3), (0.5, 0.26), (0.92, 0.3)], (0.24, 0.32, 0.26), C, K, (0.16, 0.84), 0.0, name='great arms')
    ax = unit(np.cross(Y, E - S))
    e = t.hinge('great elbow', E, Y, -30, 60, b)
    t.hub(E, Y, 0.3, 0.29, e, D, K, 6)
    organs.arm(t, e, E, Wr, Y, 0.3, 0.3, [(0.1, 0.34), (0.5, 0.48), (0.92, 0.34)], [(0.1, 0.32), (0.5, 0.38), (0.92, 0.32)], (0.25, 0.36, 0.28), C, K, (0.14, 0.86), 0.1, name='great arms', seams=(0.5,))
    # the hand itself: long, deep, held up on its edge
    way_ = unit(V(0.86, 0.42, 0.3))
    up_ = unit(V(-0.4, 0.9, 0.1))
    h_ = t.hinge('great wrist', Wr, unit(np.cross(way_, up_)), -55, 40, e)
    r_ = t.spin('great roll', Wr, way_, 0, h_)
    t.metal('wrists', K, h_).ball(Wr, 0.32, 16, 10)
    F = span(Wr + way_ * 0.15, Wr + way_ * 1.6, up_)
    f = lambda x, yy, z=0: F[0] @ V(x, yy, z) + F[1]
    t.metal('great heads', 'iron', r_).bar(Wr + way_ * 0.12, Wr + way_ * 0.42, 0.36, 0.05, 16)
    t.light('dim motor rings', tech.DIM, r_, False).hoop(Wr + way_ * 0.43, way_, 0.35, 0.018, 18, 5)
    m = cast(Polygon([(0.25, -0.46), (0.25, 0.46), (0.62, 0.62), (1.0, 0.5), (1.12, 0.1), (1.12, -0.3), (0.8, -0.62)]), 0.42, ((0, 0.75), (0.08, 1)))
    m = sink(m, [Polygon([(0.42, -0.28), (0.42, 0.3), (0.9, 0.3), (0.9, -0.28)])], 0.42, 0.06, 0.03)
    t.put(m, F, C, r_, 'great heads')
    lower = Polygon([(0.72, -0.34), (0.86, -0.66), (1.6, -0.86), (2.3, -0.62), (2.55, -0.12), (2.42, -0.1), (2.15, -0.42), (1.6, -0.56), (1.05, -0.32)])
    upper = Polygon([(0.78, 0.36), (1.0, 0.8), (1.75, 0.98), (2.45, 0.66), (2.68, 0.06), (2.54, 0.06), (2.26, 0.42), (1.7, 0.66), (1.15, 0.42)])
    j = t.hinge('great jaw', f(0.95, 0.34), F[0][:, 2], -8, 48, r_)
    for o, bone, zs in ((lower, r_, (-0.3, 0, 0.3)), (upper, j, (-0.16, 0.16))):
        for z in zs:
            t.put(cast(o, 0.075, ((0, 0.55), (0.035, 1))), (F[0], f(0, 0, z)), D if bone == j else K, bone, 'grab plates')
    for x, yy, bone, w_ in ((1.5, -0.7, r_, 0.38), (2.2, -0.5, r_, 0.38), (1.5, 0.8, j, 0.26), (2.25, 0.6, j, 0.26)):
        t.metal('grab bars', 'iron', bone).bar(f(x, yy, -w_), f(x, yy, w_), 0.06, 0.01, 8)
    t.hub(f(0.95, 0.34), F[0][:, 2], 0.2, 0.45, j, L, K, 6)
    t.piston(r_, f(0.4, 0.62), j, f(1.35, 0.86), 0.07, near=f(0.95, 0.34))
    t.hose([E + V(-0.1, 0.42, 0), E + V(0.25, 0.75, 0.35), Wr + V(-0.35, 0.6, -0.1), Wr + V(-0.15, 0.34, 0.02)], 0.05, e, ribbed=9)
    # ------------------------------------------------------------ the small hand: long, thin, with a torch
    S, E, Wr = V(1.15, 1.35, 1.32), V(1.75, 1.85, 1.95), V(1.45, 1.05, 2.75)
    y = t.hinge('small shoulder', S, Y, -50, 50)
    ax = unit(np.cross(Y, E - S))
    b = t.hinge('small arm', S, ax, -45, 45, y)
    t.metal('shoulders', K, y).ball(S, 0.21, 14, 8)
    organs.arm(t, b, S, E, Y, 0.17, 0.17, [(0.1, 0.17), (0.5, 0.24), (0.9, 0.17)], [(0.1, 0.15), (0.5, 0.08), (0.9, 0.15)], (0.13, 0.16, 0.12), C, K, (0.16, 0.86), 0.05, name='small arms')
    ax2 = unit(np.cross(Wr - E, Y))
    e = t.hinge('small elbow', E, ax2, -50, 40, b)
    t.hub(E, ax2, 0.17, 0.19, e, D, K, 5)
    organs.arm(t, e, E, Wr, V(0, 0.6, 1), 0.16, 0.12, [(0.1, 0.18), (0.35, 0.26), (0.9, 0.12)], [(0.1, 0.16), (0.5, 0.04), (0.9, 0.11)], (0.12, 0.14, 0.09), C, K, (0.12, 0.84), 0.04, name='small arms')
    w = unit(Wr - E)
    r_ = t.spin('small wrist', Wr, w, 0, e)
    t.metal('small hands', K, r_).bar(Wr - w * 0.05, Wr + w * 0.2, 0.12, 0.02, 12)
    for i, a in enumerate((0, 120, 240)):
        o = unit(about(w, a) @ unit(np.cross(w, X)))
        j = t.hinge(f'finger {i + 1}', Wr + w * 0.18 + o * 0.1, unit(np.cross(w, o)), -14, 40, r_)
        t.put(cast(Polygon([(0, -0.05), (0.02, 0.06), (0.26, 0.17), (0.5, 0.02), (0.47, -0.02), (0.26, 0.09), (0.1, 0.0)]), 0.045, ((0, 0.6), (0.02, 1))), span(Wr + w * 0.18 + o * 0.1, Wr + w * 0.7 + o * 0.1, o), 'iron', j, 'fingers', 'metal')
    t.metal('torches', 'brass', e).bar(E + (Wr - E) * 0.45 + V(0.17, 0.02, 0.06), Wr + V(0.17, -0.12, 0.12), 0.035, 0.008, 8)
    # ------------------------------------------------------------ the back: a rack with what the day needs
    for sx in (1, -1):
        t.metal('racks', K).pipe([at + T @ V(0.62 * sx, 0.72, -0.9), at + T @ V(0.66 * sx, 1.18, -1.05), at + T @ V(0.62 * sx, 1.15, -2.1), at + T @ V(0.5 * sx, 0.35, -2.1)], 0.035, 7)
    for z in (-1.15, -1.6, -2.05):
        t.metal('racks', K, fine=True).bar(at + T @ V(-0.64, 1.17, z), at + T @ V(0.64, 1.17, z), 0.028, 0.004, 7)
    t.paint('crates', 'timber').block(at + T @ V(-0.25, 1.42, -1.6), (0.32, 0.22, 0.38), 0.03, T)
    t.tray('bed rolls', 'cloth', 'bottle').bar(at + T @ V(0.32, 1.36, -1.95), at + T @ V(0.32, 1.36, -1.2), 0.17, 0.04, 14)
    t.paint('jerrycans', 'mustard').block(at + T @ V(0.62, 0.95, -1.55), (0.07, 0.19, 0.15), 0.03, T)
    t.metal('stacks', K).pipe([at + T @ V(-0.66, 0.6, -1.1), at + T @ V(-0.82, 1.15, -1.25), at + T @ V(-0.84, 1.7, -1.5), at + T @ V(-0.84, 1.86, -1.75)], 0.07, 10)
    t.metal('whips', 'iron', fine=True).pipe([at + T @ V(0.7, 0.8, -1.0), at + T @ V(0.75, 1.9, -1.25), at + T @ V(0.8, 2.6, -1.75)], 0.011, 5)
    t.grille(at + T @ V(0, 0.28, -2.02), 0.7, 0.32, T @ turn(20, 180, 0), 'base', 5)
    t.seat('hatch', at + T @ V(0, 0.75, -0.2))
    t.info['stance'] = {'splay left': 13, 'splay right': 13, 'great shoulder': -6, 'great jaw': 14, 'eye left': -18}
    return t


def _edge(poly, x, z):
    from shapely import distance, points
    return distance(poly.boundary, points(np.column_stack([np.ravel(x), np.ravel(z)])))


def skillet():
    t = Forge('skillet', 'Skillet', 2.8, kind='walker', about='A gold pan on three legs. It shakes, it sieves, and it carries you if you hold on')
    C, K, L = 'teal', 'dark iron', 'copper'
    for i, a in enumerate((0, 122, -122)):
        o = V(math.sin(math.radians(a)), 0, math.cos(math.radians(a)))
        p = lambda r, y: o * r + Y * y
        organs.tusk(t, f'leg {i + 1}', p(0.62, 1.1), p(1.32, 1.78), p(1.62, 0.24), 0.24, 0.27, C, i / 3, second='dark teal', stripe='cream', hoof='round', bend=1.15, crest=1.35, post=False, yaw=(-40, 40))
    t.metal('hips', K).lathe([[0, 0.72], [0.3, 0.74], [0.56, 0.95], [0.66, 1.1], [0.6, 1.24], [0.3, 1.32], [0, 1.32]], (0, 0, 0), Y, 20)
    t.metal('hip rings', 'brass').hoop((0, 1.1, 0), Y, 0.67, 0.035, 24, 6)
    # the pan leans on a gimbal and shakes
    g = t.hinge('pan tilt', (0, 1.5, 0), X, -34, 34)
    r = t.hinge('pan roll', (0, 1.5, 0), Z, -30, 30, g)
    t.metal('gimbals', K, g).ball((0, 1.45, 0), 0.24, 14, 8)
    q = t.paint('pan', L, r)
    q.lathe([[0.2, 1.5], [0.5, 1.52], [0.95, 1.62], [1.32, 1.86], [1.52, 2.14], [1.62, 2.2], [1.64, 2.26], [1.5, 2.27], [1.4, 2.18], [1.22, 1.98], [1.12, 1.98], [1.02, 1.86], [0.92, 1.86], [0.82, 1.76], [0, 1.74]], (0, 0, 0), Y, 36)
    for i in range(6):
        a = i * 60 + 30
        F = (about(Y, a) @ side()[0], V(0, 0, 0))
        t.put(cast(curve([(0.35, 1.44, 1), (0.95, 1.55), (1.36, 1.86), (1.62, 2.18, 1), (1.36, 1.98), (0.95, 1.68), (0.4, 1.58, 1)]), 0.05), F, K, r, 'pan ribs', 'metal')
    t.metal('pan rims', 'brass', r).hoop((0, 2.23, 0), Y, 1.6, 0.05, 40, 7)
    # a lip to pour from
    lip = curve([(1.3, 2.02, 1), (1.66, 2.16), (2.02, 2.4, 1), (1.98, 2.5, 1), (1.6, 2.3), (1.3, 2.2, 1)])
    t.put(cast(lip, 0.34, ((0, 0.8), (0.05, 1))), side(), L, r, 'pan lips')
    rnd = np.random.default_rng(6)
    ore = t.tray('ore', 'plain', 'dark rock', r)
    for i in range(20):
        a, d = rnd.uniform(0, math.tau), rnd.uniform(0, 0.85)
        ore.ball((math.sin(a) * d, 1.8 + (0.9 - d) * 0.34, math.cos(a) * d - 0.12), rnd.uniform(0.13, 0.27), 6, 3)
    for i in range(9):
        a, d = rnd.uniform(0, math.tau), rnd.uniform(0.2, 0.9)
        t.metal('nuggets', 'gold', r).ball((math.sin(a) * d, 1.98 + (0.9 - d) * 0.36, math.cos(a) * d - 0.1), rnd.uniform(0.07, 0.12), 6, 4)
    # one big eye on a neck under the front, a proboscis below, a rail to hold on to behind
    n = t.hinge('neck', (0, 1.02, 0.6), X, -40, 40)
    t.metal('necks', K, n).pipe([(0, 1.02, 0.55), (0, 0.86, 0.85), (0, 0.98, 1.12)], 0.09, 10)
    e = t.hinge('eye', (0, 0.98, 1.12), Y, -60, 60, n)
    t.put(cast(curve([(0.92, 0.72, 1), (0.88, 1.12), (1.1, 1.36), (1.52, 1.34, 1), (1.4, 0.98), (1.42, 0.7, 1)]), 0.27, ((0, 0.45), (0.08, 0.8), (0.18, 1))), side(), C, e, 'heads')
    t.lamp((0, 1.02, 1.42), V(0, -0.1, 1), 0.23, 'glow', e)
    d = t.slide('proboscis', (0, 0.72, 0), -Y, 0, 0.4)
    s_ = t.spin('bit', (0, 0.72, 0), Y, 1, d)
    t.metal('probe tubes', 'pale steel', d).bar((0, 0.55, 0), (0, 1.0, 0), 0.1, 0.01, 12)
    for i in range(5):
        t.metal('springs', 'brass', d, True).hoop((0, 0.6 + i * 0.045, 0), Y, 0.13, 0.016, 14, 5)
    t.metal('bits', 'iron', s_).lathe([[0, 0.22], [0.05, 0.3], [0.13, 0.46], [0.15, 0.55], [0.08, 0.6], [0, 0.6]], (0, 0, 0), Y, 7)
    t.metal('handles', 'brass', 'base').pipe([(-0.34, 1.15, -0.5), (-0.5, 1.5, -1.5), (-0.42, 2.3, -1.98), (0.42, 2.3, -1.98), (0.5, 1.5, -1.5), (0.34, 1.15, -0.5)], 0.035, 8, seg=5)
    t.put(cast(curve([(-0.36, -1.35, 1), (0.36, -1.35, 1), (0.3, -1.95, 1), (-0.3, -1.95, 1)]), 0.03), plan((0, 0.82, 0)), K, name='steps', mat='metal')
    for sx in (1, -1):
        t.metal('step struts', K).pipe([(0.3 * sx, 0.95, -0.45), (0.32 * sx, 0.78, -1.0), (0.3 * sx, 0.82, -1.9)], 0.035, 7)
    t.hose([(0.25, 1.25, -0.4), (0.5, 1.3, -0.75), (0.45, 1.62, -0.85), (0.3, 1.6, -0.5)], 0.035)
    t.seat('step', (0, 0.86, -1.65))
    t.info['stance'] = {'pan tilt': 14, 'pan roll': -7, 'eye': 16}
    return t


ALL = [fiddler, skillet]
