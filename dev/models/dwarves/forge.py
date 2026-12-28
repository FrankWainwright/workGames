# Forge iron: the owner's suit as the dwarves would have built it before plastics. Plates cut flat and riveted, bronze
# on the edges, a furnace where the console was, and a beard of iron leaves hung outside the helmet.
import math

import numpy as np

from body import Bench, Joints, beard, hand, legs, mirrored, put, upper
from engine import (F, V, Part, Shape, box, cap, cyl, ell, flat, frame, half, hexrgb, lay, mir, mix, noise, patch, region,
                    ring, slab, sleeve, smax, smooth, tube, turn, unit)

COLOURS = {
    'iron': '#4a4e55', 'dark iron': '#2e3136', 'pale iron': '#6d7178', 'bronze': '#b07a3a', 'hide': '#4a3022', 'cloth': '#3a2a24', 'ember': '#ff7a1c',
    'black': '#1b1a1c', 'leather': '#543524',
}


def make():
    J = Joints(hips=(0, 0.52, 0), waist=(0, 0.62, 0), neck=(0, 1.05, 0), beard=(0, 1.05, 0.2), beardB=(0, 0.86, 0.29), shoulder=(0.41, 0.95, -0.01), elbow=(0.545, 0.71, -0.01),
               wrist=(0.622, 0.495, 0.03), reach=(0.118, 0.036), hip=(0.17, 0.53, 0), knee=(0.22, 0.335, 0.015), ankle=(0.238, 0.14, 0))
    B = Bench(J, COLOURS, 0.0048)
    part = B.part
    arm, leg = upper(J, 0.115, 0.34), legs(J, 0.06)
    own = lambda b: (lambda P: {b + 'L': np.where(P[:, 0] > 0, 1.0, 0.0), b + 'R': np.where(P[:, 0] > 0, 0.0, 1.0)})

    # ================================================================ the helm: an anvil with a slot in it
    tap = lambda P, k: np.stack([P[:, 0] / (1 - k * (P[:, 1] - 1.26)), P[:, 1], P[:, 2] / (1 - 0.2 * (P[:, 1] - 1.26))], 1)
    raw = box((0, 1.262, 0.0), (0.225, 0.215, 0.21), 0.07)
    helm = Shape(lambda P: raw.f(tap(P, 0.42)), V(-0.28, 1.02, -0.25), V(0.28, 1.49, 0.25))
    slot = lambda P, g=0.0: np.minimum(box((0, 1.285, 0), (0.158 + g, 0.034 + g, 9), 0.01).f(P + np.stack([P[:, 0] * 0, -0.16 * np.abs(P[:, 0]), P[:, 0] * 0], 1)), box((0, 1.19, 0), (0.03 + g, 0.1 + g, 9), 0.01).f(P))
    h = part('helm', 'metal', 'iron', 1500, 'head', helm, facets=130, stretch=(1, 1.2, 1))
    h.cut(helm.grow(-0.03)).cut(region(lambda P: np.maximum(slot(P), -P[:, 2])), 0.0).cut(slab(1, 0, 1.055))
    ed = part('helm edges', 'metal', 'bronze', 2200, 'head', region(lambda P: smax([helm.f(P) - 0.016, -helm.f(P) - 0.012, np.abs(slot(P) - 0.012) - 0.014, 0.04 - P[:, 2]]), helm.lo - 0.03, helm.hi + 0.03), facets=170)
    part('helm band', 'metal', 'bronze', 900, 'head', region(lambda P: smax([helm.f(P) - 0.019, -helm.f(P) - 0.01, np.abs(P[:, 1] - 1.075) - 0.02]), helm.lo - 0.03, helm.hi + 0.03), region(lambda P: smax([helm.f(P) - 0.02, -helm.f(P) - 0.01, np.abs(P[:, 0]) - 0.024, 1.36 - P[:, 1]]), helm.lo - 0.03, helm.hi + 0.03), facets=90)
    br = part('brow', 'metal', 'iron', 900, 'head', mir(box((0.092, 1.363, 0.2), (0.115, 0.026, 0.045), 0.01, turn(12, 14, 9))), facets=60)
    vo = part('dark inside', 'lining', 'black', 300, 'head', box((0, 1.25, 0.08), (0.18, 0.17, 0.04), 0.02), cell=0.008)
    part('eyes', 'light', 'ember', 500, 'head', mir(ell((0.075, 1.293, 0.142), (0.037, 0.0145, 0.012), turn(0, 0, 9))), cell=0.0034)
    rv = B.hard('helm rivets', 'metal', 'bronze', 'head')
    for x in (0.06, 0.13, 0.195):
        c = lay(helm.f, [[x, 1.075, 0.5]], (0, 0, 1), 0.015)[0]
        n = unit(V(x * 1.2 if x > 0.18 else 0, 0, 1))
        rv.disc(c, c + n * 0.014, 0.0095, 0.004, True, sides=10)
    pt = part('hose caps', 'metal', 'bronze', 900, 'head', cyl((0.13, 1.15, 0.13), (0.2, 1.135, 0.18), 0.04, 0.006), both=True, facets=60)
    bp = part('boiler caps', 'metal', 'bronze', 900, 'chest', cyl((0.3, 1.06, -0.34), (0.3, 1.14, -0.33), 0.04, 0.006), both=True, facets=60)
    # horns: cut from the solid, bronze shoes and tips
    hp = [[0.2, 1.33, 0.0, 0.066], [0.3, 1.325, 0.01, 0.066], [0.41, 1.335, 0.018, 0.058], [0.5, 1.385, 0.02, 0.046], [0.545, 1.46, 0.012, 0.03], [0.54, 1.54, 0.0, 0.004]]
    horn = tube(hp, 6)
    part('horns', 'metal', 'pale iron', 1500, 'head', horn, both=True, facets=130, stretch=(1.6, 1, 1))
    inx = lambda a, b: region(lambda P: np.maximum(a - P[:, 0], P[:, 0] - b))
    part('horn shoes', 'metal', 'bronze', 1300, 'head', horn.grow(0.013).within(inx(0.215, 0.275)), horn.grow(0.009).within(inx(0.36, 0.385)), both=True, facets=110)
    ct = unit((0.35, 0.93, 0))
    part('horn tips', 'metal', 'bronze', 700, 'head', horn.grow(0.004).within(region(lambda P: -((P - V(0.54, 1.455, 0)) @ ct), V(0.4, 1.4, -1), V(1, 2, 1))), both=True, facets=50)

    # ================================================================ the beard: iron leaves, three rows
    sk = beard(J, 0.08)
    lv, le = B.hard('beard', 'metal', 'pale iron', sk), B.hard('beard edges', 'metal', 'bronze', sk)
    def leaf(w, l):
        return np.array([[0, -l], [w * 0.62, -l * 0.62], [w, -l * 0.1], [w * 0.92, l * 0.55], [w * 0.5, l], [-w * 0.5, l], [-w * 0.92, l * 0.55], [-w, -l * 0.1], [-w * 0.62, -l * 0.62]])
    bf = tube([[0, 1.08, 0.13, 0.17, 0.1], [0, 0.96, 0.19, 0.17, 0.09], [0, 0.84, 0.245, 0.12, 0.08], [0, 0.74, 0.27, 0.05, 0.05]], 6)
    for row, (y, n, spread, w, l, up) in enumerate(((0.8, 2, 0.052, 0.05, 0.105, 0.002), (0.79, 1, 0, 0.05, 0.125, 0.012), (0.89, 3, 0.088, 0.052, 0.105, 0.018), (0.985, 4, 0.082, 0.05, 0.1, 0.03), (1.04, 5, 0.071, 0.042, 0.068, 0.042))):
        for i in range(n):
            u = i - (n - 1) / 2
            x = u * spread
            c = lay(bf.f, [[x, y + 0.03 * abs(u) * (row > 1), 0.6]], (0, 0, 1), up)[0]
            R = turn(-24 + row * 2, x * 190, -x * 95)
            le.shape(leaf(w, l), c, 0.0085, 0.004, R)
            lv.shape(leaf(w - 0.0085, l - 0.012), c + R @ V(0, 0, 0.0055), 0.0085, 0.005, R)
    part('beard root', 'metal', 'dark iron', 900, sk, bf.within(slab(1, 0.76, 1.09)), facets=70)

    # ================================================================ body: a boiler with a door
    core = tube([[0, 1.03, -0.02, 0.27, 0.2], [0, 0.93, -0.01, 0.37, 0.25], [0, 0.79, 0.015, 0.38, 0.265], [0, 0.66, 0.01, 0.34, 0.24], [0, 0.55, 0, 0.29, 0.21]], 6)
    bo = part('body', 'metal', 'iron', 2400, 'chest', core, facets=190, stretch=(1, 1.3, 1))
    bo.cut(slab(1, 0, 0.655)).cut(slab(1, 1.06, 2))
    part('belly', 'cloth', 'cloth', 1800, upper(J, 0.115, 0.34), core.grow(-0.012)).bump(lambda P: -(np.abs(np.sin(P[:, 1] / 0.034 * math.pi)) ** 0.6 - 0.6) * 0.011)
    wall = lambda lo, hi, t: region(lambda P: smax([core.f(P) - t, -core.f(P) - 0.012, np.abs(P[:, 1] - (lo + hi) / 2) - (hi - lo) / 2]), V(-0.45, 0.5, -0.32), V(0.45, 1.1, 0.34))
    part('body bands', 'metal', 'bronze', 1700, 'chest', wall(0.648, 0.69, 0.017), wall(0.955, 0.985, 0.015), facets=150, stretch=(1.4, 1, 1.4))
    c = V(0, 0.8, 0.27)
    # door: the beard hides its middle, so it is wide, with the fire showing either side
    dr = part('furnace', 'light', 'ember', 500, 'chest', box((0, 0.785, 0.268), (0.225, 0.075, 0.012), 0.006), cell=0.007)
    bars = B.hard('furnace bars', 'metal', 'dark iron', 'chest')
    for i in range(-5, 6):
        bars.plate((i * 0.041, 0.785, 0.287), (0.0095, 0.08, 0.012), 0.003, 0.003)
    fr = part('furnace frame', 'metal', 'bronze', 1500, 'chest', box((0, 0.785, 0.265), (0.258, 0.108, 0.042), 0.018), facets=100)
    fr.cut(box((0, 0.785, 0.3), (0.222, 0.073, 0.06), 0.01), 0.002)
    fv = B.hard('furnace rivets', 'metal', 'pale iron', 'chest')
    for x in (0.24,):
        for y in (0.7, 0.785, 0.87):
            fv.disc((x, y, 0.3), (x, y, 0.315), 0.009, 0.004, True, sides=10)
    # belt, tassets and a knotwork buckle
    part('belt', 'leather', 'leather', 1300, 'hips', wall(0.578, 0.632, 0.03), facets=100, stretch=(1.4, 1, 1.4))
    part('buckle', 'metal', 'bronze', 700, 'hips', box((0, 0.6, 0.245), (0.075, 0.052, 0.03), 0.02), facets=50)
    kn = B.strips('buckle knot', 'knot', 'hips')
    patch(kn, box((0, 0.6, 0.245), (0.075, 0.052, 0.03), 0.02).f, (0, 0.6, 0.4), (1, 0, 0), (0, 1, 0), 0.115, 0.075, (0, 0, 1), (4, 3), 0.003)
    ts, te = part('tassets', 'metal', 'iron', 1700, legs(J, 0.13), facets=130), part('tasset edges', 'metal', 'bronze', 1500, legs(J, 0.13), facets=110)
    for x, z, yaw, w, l in ((0.0, 0.215, 0, 0.082, 0.1), (0.17, 0.2, 24, 0.078, 0.085), (0.3, 0.07, 72, 0.082, 0.085), (0.28, -0.12, 118, 0.08, 0.085)):
        for q, g, d in ((ts, 0.0, 0.0), (te, -0.004, -0.004)):
            R = turn(-9, yaw, 0)
            s = box((x, 0.485, z), (w + 0.008 * (g < 0) - 0.008, l + 0.008 * (g < 0) - 0.008, 0.016 - 0.005 * (g < 0)), 0.01, R)
            q.add(mir(s) if x else s)

    # ================================================================ on his back: a boiler on its side and two chimneys
    part('boiler', 'metal', 'dark iron', 1500, 'chest', cyl((-0.33, 0.98, -0.36), (0.33, 0.98, -0.36), 0.165, 0.02), facets=120, stretch=(2.5, 1, 1))
    part('boiler hoops', 'metal', 'bronze', 1500, 'chest', *[cyl((x - 0.02, 0.98, -0.36), (x + 0.02, 0.98, -0.36), 0.176, 0.004) for x in (-0.26, 0, 0.26)], facets=150)
    chm = tube([[0.2, 1.05, -0.36, 0.062], [0.205, 1.25, -0.37, 0.058], [0.21, 1.42, -0.38, 0.056]], 4)
    ch = part('chimneys', 'metal', 'dark iron', 1300, 'chest', chm.within(slab(1, 0, 1.44)), both=True, facets=100, stretch=(1, 2.5, 1))
    ch.cut(mir(cap((0.209, 1.36, -0.378), (0.211, 1.6, -0.382), 0.043)))
    part('chimney caps', 'metal', 'bronze', 1100, 'chest', cyl((0.21, 1.405, -0.38), (0.21, 1.445, -0.38), 0.072, 0.006), both=True, facets=90).cut(mir(cap((0.209, 1.36, -0.378), (0.211, 1.6, -0.382), 0.043)))
    part('chimney fire', 'light', 'ember', 200, 'chest', cyl((0.21, 1.36, -0.38), (0.21, 1.395, -0.38), 0.046, 0.004), both=True, cell=0.006)
    dg = part('boiler gauge', 'light', 'ember', 300, 'chest', cyl((0, 0.98, -0.53), (0, 0.98, -0.545), 0.04, 0.003))

    # ================================================================ arms
    a, b_, w = J.shoulder, J.elbow, J.wrist
    ua = unit(b_ - a)
    sl = tube([[*(a + V(-0.07, 0, 0)), 0.11], [*a, 0.115], [*mix(a, b_, 0.6), 0.108], [*b_, 0.106], [*mix(b_, w, 0.5), 0.1], [*w, 0.08]], 6)
    sv = part('sleeves', 'cloth', 'cloth', 2600, arm, sl, both=True, cell=0.0055)
    sv.bump(mirrored(lambda P: -(np.abs(np.sin(((P - a) @ ua) / 0.034 * math.pi)) ** 0.6 - 0.6) * 0.01))
    # shoulder plates lie over each other like roof tiles
    pc = a + V(0.055, -0.02, 0)
    for i, (r, t0, t1, col) in enumerate((((0.165, 0.165, 0.19), -0.02, 0.2, 'iron'), ((0.152, 0.158, 0.178), -0.085, 0.0, 'iron'), ((0.14, 0.152, 0.166), -0.145, -0.065, 'iron'))):
        e_ = ell(pc, r, turn(0, 0, 24))
        g = lambda P, pc=pc: (P - pc) @ unit((0.5, 1, 0))
        sh = lambda t, lo, hi, e_=e_: region(lambda P: smax([e_.f(P) - t, -e_.f(P) - 0.016, lo - g(P), g(P) - hi], k=0.003), e_.lo - 0.02, e_.hi + 0.02)
        part(f'shoulder {i}', 'metal', col, 1300, own('arm') if i else (lambda P: {'chest': np.full(len(P), 0.35), 'armL': np.where(P[:, 0] > 0, 0.65, 0), 'armR': np.where(P[:, 0] > 0, 0, 0.65)}), sh(0, t0, t1), both=True, facets=[110, 70, 70][i])
        part(f'shoulder edge {i}', 'metal', 'bronze', 900, B.parts[-1].skin, sh(0.007, t0 - 0.004, t0 + 0.017), both=True, facets=90, cell=0.0044)
    # the hide he threw over them
    hc = V(0.335, 1.035, -0.05)
    hs = ell(hc, (0.19, 0.1, 0.235), turn(0, 0, -22))
    def hem(P):
        q = P - hc
        an = np.arctan2(q[:, 0], q[:, 2])
        return 0.985 - 0.06 * np.cos(2 * an + 0.5) + 0.014 * np.sin(an * 8) - P[:, 1]
    hd = part('hides', 'fur', 'hide', 2600, 'chest', region(lambda P: smax([hs.f(P), -hs.f(P) - 0.035, hem(P)]), hs.lo, hs.hi), both=True, facets=300, stretch=(1, 1.6, 1))
    hd.bump(mirrored(lambda P: -(np.abs(np.sin(np.arctan2(P[:, 0] - hc[0], P[:, 2] - hc[2]) * 9 + noise(P, 0.09, 3) * 3)) ** 0.6 - 0.6) * 0.016))
    # forearms and fists
    M = frame(J.fore, (0, 0, 1))
    mid = mix(b_, w, 0.54)
    fb = Shape(lambda P: box((0, 0, 0), (0.108, 0.115, 0.112), 0.03).f(((P - mid) @ M) * (V(1, 1, 1) + ((P - mid) @ M)[:, 1:2] * V(0.9, 0, 0.9))), mid - 0.2, mid + 0.2)
    part('forearms', 'metal', 'iron', 1500, own('fore'), fb, both=True, facets=90)
    q = lambda P: (P - mid) @ M
    part('forearm edges', 'metal', 'bronze', 1500, own('fore'), region(lambda P: smax([fb.f(P) - 0.011, -fb.f(P) - 0.01, np.abs(np.abs(q(P)[:, 1]) - 0.094) - 0.0145]), fb.lo, fb.hi), both=True, facets=120)
    rn = B.strips('forearm knots', 'knot', own('fore'))
    d = unit(V(0.86, 0.08, 0.5) - J.fore * float(V(0.86, 0.08, 0.5) @ J.fore))
    s_ = np.cross(-J.fore, d)
    patch(rn, fb.f, mid + d * 0.3, s_, -J.fore, 0.15, 0.13, d, (8, 6), 0.003)
    patch(rn, lambda P: fb.f(P * V(-1, 1, 1)), (mid + d * 0.3) * V(-1, 1, 1), -s_ * V(-1, 1, 1), -J.fore * V(-1, 1, 1), 0.15, 0.13, d * V(-1, 1, 1), (8, 6), 0.003)
    gl = part('gloves', 'metal', 'dark iron', 3600, own('hand'), cell=0.0044, facets=420)
    put(gl, hand(J, 1.95, 0.031, fingers=3, fat=1.62, spread=0.0268, melt=0.002))

    # ================================================================ legs and boots
    limb = tube([[0.158, 0.575, 0, 0.12, 0.14], [0.172, 0.49, 0.006, 0.146, 0.16], [0.2, 0.39, 0.012, 0.155, 0.165], [0.22, 0.29, 0.012, 0.152, 0.16], [0.234, 0.2, 0.004, 0.14, 0.147], [0.238, 0.12, 0, 0.128, 0.134]], 7)
    lg = part('legs', 'cloth', 'cloth', 3000, leg, limb.grow(-0.012), both=True, cell=0.0058)
    lg.bump(lambda P: -(np.abs(np.sin(P[:, 1] / 0.034 * math.pi)) ** 0.6 - 0.6) * 0.01)
    lg.add(ell((0, 0.555, 0), (0.24, 0.07, 0.17)), 0.03)
    lg.cut(slab(1, 0, 0.12))
    ly = lambda P: P[:, 1] + 0.14 * (np.abs(P[:, 0]) - 0.2)
    lame = lambda lo, hi, t, flare: region(lambda P: smax([limb.f(P) - t - flare * (hi - ly(P)), -limb.f(P) - 0.006, np.abs(ly(P) - (lo + hi) / 2) - (hi - lo) / 2], k=0.003), limb.lo - 0.05, limb.hi + 0.05)
    # each ring of the legs is a hoop that flares over the next
    for i, (lo, hi) in enumerate(((0.395, 0.47), (0.33, 0.405), (0.262, 0.34), (0.195, 0.272))):
        part(f'leg hoop {i}', 'metal', 'iron', 1100, leg, lame(lo, hi, 0.004, 0.25), both=True, facets=85, stretch=(1.2, 1, 1.2))
        part(f'leg hoop edge {i}', 'metal', 'bronze', 900, leg, lame(lo - 0.004, lo + 0.011, 0.012 + 0.25 * (hi - lo) * 0.9, 0.0), both=True, facets=80, stretch=(1.4, 1, 1.4), cell=0.0044)
    yaw = turn(0, 28, 0)
    place = lambda s: s.moved(J.ankle * V(1, 0, 1), yaw)
    ft = tube([[0, 0.112, -0.11, 0.09, 0.09], [0, 0.125, -0.02, 0.125, 0.118], [0, 0.118, 0.08, 0.137, 0.11], [0, 0.1, 0.19, 0.142, 0.088], [0, 0.085, 0.275, 0.126, 0.062], [0, 0.075, 0.32, 0.094, 0.038]], 6)
    bt = part('boots', 'metal', 'dark iron', 2600, leg, place(ft), both=True, facets=190)
    bt.cut(slab(1, -1, 0.045))
    foot_ = lambda P: (P * V(1, 1, 1) - J.ankle * V(1, 0, 1)) @ yaw
    for i, (z0, z1) in enumerate(((0.07, 0.15), (0.14, 0.22), (0.21, 0.4))):
        part(f'toe plate {i}', 'metal', 'iron', 900, leg, place(region(lambda P, z0=z0, z1=z1: smax([ft.f(P) - 0.02 + 0.13 * (P[:, 2] - z0) * (z1 < 0.3), -ft.f(P) - 0.006, z0 - P[:, 2], P[:, 2] - z1, 0.045 - P[:, 1]], k=0.003), V(-0.2, 0, -0.2), V(0.2, 0.3, 0.42))), both=True, facets=60)
    part('soles', 'metal', 'bronze', 1300, leg, place(region(lambda P: smax([ft.f(np.stack([P[:, 0], P[:, 1] * 0 + 0.088, P[:, 2]], 1)) - 0.027, np.abs(P[:, 1] - 0.025) - 0.024], k=0.006), V(-0.2, 0, -0.24), V(0.2, 0.055, 0.4))), both=True, facets=110)

    # ================================================================ the maul
    t = 'tool'
    part('tool handle', 'leather', 'leather', 700, t, cyl((0, 0.05, 0), (0, 0.56, 0), 0.0285, 0.006), facets=70, stretch=(1, 3, 1))
    part('tool fittings', 'metal', 'bronze', 1300, t, cyl((0, 0.0, 0), (0, 0.055, 0), 0.043, 0.012), cyl((0, 0.41, 0), (0, 0.44, 0), 0.036, 0.004), cyl((0, 0.5, 0), (0, 0.56, 0), 0.047, 0.008), facets=110)
    y = 0.66
    hd = part('tool head', 'metal', 'iron', 1300, t, box((0, y, 0), (0.2, 0.09, 0.09), 0.018), facets=60)
    hd.cut(mir(box((0.105, y, 0), (0.014, 0.2, 0.2), 0.004)).within(region(lambda P: 0.082 - np.maximum(np.abs(P[:, 1] - y), np.abs(P[:, 2])))))
    part('tool faces', 'metal', 'bronze', 900, t, mir(box((0.185, y, 0), (0.03, 0.1, 0.1), 0.014)), facets=60)
    part('tool fire', 'light', 'ember', 500, t, mir(box((0.105, y, 0), (0.0115, 0.083, 0.083), 0.004)), cell=0.005)
    tk = B.strips('tool knot', 'knot', t)
    for s in (1, -1):
        patch(tk, box((0, y, 0), (0.2, 0.09, 0.09)).f, (0, y, 0.3 * s), (s, 0, 0), (0, 1, 0), 0.15, 0.13, (0, 0, s), (2, 2), 0.002)
    return J, B.parts, dict(height=1.5, face=(1.2, 1.7), hold=0.3, long=0.75, tool='hammer', hoses=dict(r=0.026, colour='#1f1d1e', sag=-0.05, ends=[['chest', [s * 0.3, 1.12, -0.33], 'head', [s * 0.17, 1.14, 0.17]] for s in (1, -1)]), smoke=[[0.21, 1.44, -0.38], [-0.21, 1.44, -0.38]])
