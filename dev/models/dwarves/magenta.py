# Magenta deep: DWVII, from the cave drawing the owner sent. A cab for a helmet, a breastplate like the bow of a
# boat, an axe that is also a gun on two hoses, and a red pick on his back.
import math

import numpy as np

from body import Bench, Joints, hand, legs, mirrored, put, upper
from engine import (F, V, Part, Shape, box, cap, cyl, ell, flat, frame, half, hexrgb, lay, mir, mix, noise, patch, region,
                    ring, slab, sleeve, smax, smooth, tube, turn, unit)
from face import face

COLOURS = {
    'yellow': '#f4bf38', 'olive': '#6d6a3c', 'dark olive': '#4a4838', 'orange': '#ef4a14', 'pink': '#e58cc4', 'blue': '#3a2da0', 'lilac': '#8b80a8',
    'brown': '#7a5426', 'tan': '#a8823a', 'boot': '#7b5c28', 'black': '#23222a', 'red': '#ff2a0c', 'wine': '#b01030', 'lamp': '#fff000', 'magenta': '#ea1688',
    'grey': '#7d7a80', 'violet': '#7a58c4', 'lining': '#3c0f1c', 'key': '#d99a8c',
}
FACE = dict(skin='#a3202c', beard='#8a1f2c', tache='#b52f3c', band='#5a1420', rivet='#e06a70', eye='#1a0508')


def make():
    J = Joints(hips=(0, 0.52, 0), waist=(0, 0.62, 0), neck=(0, 1.03, 0.03), shoulder=(0.42, 0.93, -0.01), elbow=(0.555, 0.7, -0.005),
               wrist=(0.625, 0.49, 0.035), reach=(0.118, 0.036), hip=(0.17, 0.53, 0), knee=(0.222, 0.335, 0.015), ankle=(0.24, 0.14, 0))
    B = Bench(J, COLOURS, 0.0048)
    part = B.part
    arm, leg = upper(J, 0.115, 0.35), legs(J, 0.06)
    own = lambda b: (lambda P: {b + 'L': np.where(P[:, 0] > 0, 1.0, 0.0), b + 'R': np.where(P[:, 0] > 0, 0.0, 1.0)})

    # ================================================================ the cab
    C = V(0, 0, 0.04)
    cab = tube([[0, 1.03, 0.04, 0.24, 0.235], [0, 1.12, 0.04, 0.236, 0.232], [0, 1.25, 0.035, 0.226, 0.222], [0, 1.4, 0.03, 0.212, 0.208]], 6).within(region(lambda P: P[:, 1] - 1.475 + 0.9 * (P[:, 0] ** 2 + (P[:, 2] - 0.03) ** 2)), k=0.05)
    ang = lambda P: np.arctan2(P[:, 0], P[:, 2] - 0.04)

    def pane(a0, a1, y0, y1, g=0.0):
        def f(P):
            a = np.stack([np.abs(np.abs(ang(P)) - (a0 + a1) / 2) * 0.225 - (a1 - a0) / 2 * 0.225, np.abs(P[:, 1] - (y0 + y1) / 2) - (y1 - y0) / 2], 1) + 0.03 - g
            return np.linalg.norm(np.maximum(a, 0), axis=1) + np.minimum(a.max(1), 0) - 0.03

        return f

    front, side = pane(-0.78, 0.78, 1.115, 1.4), pane(0.98, 1.62, 1.13, 1.375)
    holes = lambda P, g=0.0: np.minimum(front(P), side(P)) - g
    h = part('helmet', 'paint', 'yellow', 5200, 'head', cab)
    h.cut(cab.grow(-0.02), 0.003)
    h.cut(region(lambda P: holes(P)), 0.005)
    h.cut(slab(1, 0, 1.045), 0.004)
    part('window frames', 'paint', 'pink', 3600, 'head', region(lambda P: smax([cab.f(P) - 0.0125, -cab.f(P) - 0.01, np.abs(holes(P) - 0.012) - 0.0125]), cab.lo - 0.02, cab.hi + 0.02), cell=0.0044)
    part('glass', 'glass', '#ffffff', 1200, 'head', region(lambda P: smax([np.abs(cab.f(P) + 0.006) - 0.0025, holes(P, 0.004)], k=0.001), cab.lo, cab.hi), cell=0.005)
    li = part('lining', 'lining', 'lining', 700, 'head', cab.grow(-0.022), cell=0.007)
    li.cut(cab.grow(-0.034)).cut(region(lambda P: np.abs(ang(P)) - 1.75))
    part('helmet ring', 'paint', 'pink', 1500, 'head', region(lambda P: smax([np.abs(cab.f(P)) - 0.024, np.abs(P[:, 1] - 1.06) - 0.02], k=0.012), cab.lo - 0.04, cab.hi + 0.04))
    s = 1.5
    B.parts += face(s, (0, 1.262 - 0.098 * s, -0.012), 'solid', 0.0055, 1.6, 5000, FACE, cab.grow(-0.026))

    # ================================================================ breastplate, crescent, ribs
    bell = tube([[0, 1.075, 0.02, 0.262, 0.25], [0, 0.99, 0.03, 0.36, 0.275], [0, 0.87, 0.055, 0.405, 0.315], [0, 0.74, 0.085, 0.385, 0.335], [0, 0.62, 0.09, 0.35, 0.3]], 6)
    arc = lambda P: np.hypot(P[:, 2] + 0.07, P[:, 1] - 0.77) - 0.345  # out of this circle, seen from the side, is plate
    keel = lambda P: P[:, 1] - 0.745 - 0.03 * np.abs(P[:, 0]) / 0.3 + 0.045 * smooth(0.12, 0.0, np.abs(P[:, 0]))
    wall = lambda t, i=0.015: (lambda P: np.maximum(bell.f(P) - t, -bell.f(P) - i))
    bx = (V(-0.48, 0.55, -0.35), V(0.48, 1.14, 0.48))
    part('breastplate', 'paint', 'yellow', 4200, 'chest', region(lambda P: smax([wall(0.012)(P), -arc(P), -keel(P), P[:, 1] - 1.065]), *bx))
    part('breastplate rim', 'paint', 'dark olive', 2400, 'chest', region(lambda P: smax([wall(0.026)(P), -arc(P), np.abs(keel(P) + 0.012) - 0.034]), *bx))
    part('crescent', 'paint', 'blue', 2400, 'chest', region(lambda P: smax([wall(0.03)(P), np.abs(arc(P) + 0.034) - 0.036, P[:, 1] - 1.075, 0.655 - P[:, 1]]), *bx))
    part('crescent edge', 'paint', 'olive', 2200, 'chest', region(lambda P: smax([wall(0.026)(P), np.abs(arc(P) + 0.086) - 0.018, P[:, 1] - 1.06, 0.65 - P[:, 1]]), *bx))
    core = tube([[0, 1.02, -0.03, 0.28, 0.2], [0, 0.9, -0.02, 0.37, 0.245], [0, 0.76, 0.02, 0.365, 0.265], [0, 0.63, 0.02, 0.33, 0.25], [0, 0.53, 0.01, 0.29, 0.21]], 6)
    bo = part('body', 'cloth', 'orange', 4200, upper(J, 0.115, 0.35), core)
    bo.bump(lambda P: -(np.abs(np.sin((P[:, 1] + 0.1 * np.abs(P[:, 0])) / 0.062 * math.pi)) ** 0.8 - 0.6) * 0.015)
    bo.cut(slab(1, 0, 0.5), 0.01)
    # lamp, screen, buttons; a grille on the other side
    on = lambda x, y, off=0.012: lay(bell.f, [[x, y, 0.8]], (0, 0, 1), off)[0]
    q = on(0.0, 0.862)
    lk = B.hard('chest lamp ring', 'metal', 'black', 'chest')
    lk.disc(q - V(0, 0, 0.02), q + V(0, 0, 0.018), 0.047, 0.008, sides=28)
    part('chest lamp', 'light', 'lamp', 500, 'chest', ell(q + V(0, 0, 0.014), (0.036, 0.036, 0.016)), cell=0.0036)
    q, n = on(0.185, 0.915), turn(-12, 33, 0)
    sc = B.hard('chest screen', 'screen', 'lilac', 'chest')
    sc.shape([[0.072, 0.046], [-0.05, 0.046], [-0.072, -0.046], [0.05, -0.046]], q, 0.01, 0.004, n)
    q = on(0.2, 0.822)
    bt = B.hard('chest button frame', 'metal', 'black', 'chest').plate(q, (0.071, 0.0215, 0.009), 0.004, 0.003, turn(0, 30, 0))
    wb = B.hard('chest buttons', 'light', 'wine', 'chest')
    for i in (-1, 0, 1):
        wb.plate(q + turn(0, 30, 0) @ V(i * 0.0435, 0, 0.006), (0.0185, 0.0145, 0.008), 0.003, 0.002, turn(0, 30, 0))
    q = on(-0.2, 0.88)
    gm = turn(-8, -32, 0)
    B.hard('chest grille frame', 'metal', 'black', 'chest').plate(q, (0.07, 0.05, 0.007), 0.012, 0.003, gm)
    gg = B.hard('chest grille', 'paint', 'olive', 'chest')
    for i in range(5):
        gg.plate(q + gm @ V(0, (i - 2) * 0.0185, 0.006), (0.058, 0.0052, 0.008), 0.002, 0.002, gm)
    port = on(0.045, 0.735, 0.0) + V(0, -0.02, -0.01)
    pr = part('hose ports', 'metal', 'dark olive', 900, 'chest', ell(port, (0.088, 0.027, 0.04)))

    # belt straps, hip plates, the plate with two eyes
    part('belt', 'leather', 'olive', 1700, 'hips', region(lambda P: smax([core.f(P) - 0.02, -core.f(P) - 0.01, np.abs(P[:, 1] - 0.572 + 0.03 * np.cos(P[:, 0] * 5) * (P[:, 2] > 0)) - 0.028]), V(-0.42, 0.5, -0.3), V(0.42, 0.64, 0.34)))
    q = lay(core.f, [[0.155, 0.652, 0.8]], (0, 0, 1), 0.016)[0]
    r = turn(-8, 26, -34)
    B.hard('strap', 'leather', 'brown', 'chest').plate(q, (0.032, 0.075, 0.012), 0.012, 0.004, r)
    cl = part('strap clasp', 'paint', 'violet', 900, 'chest', tube([[*(q + r @ V(-0.045, 0.055, 0.0)), 0.014], [*(q + r @ V(-0.03, 0.1, 0.01)), 0.018], [*(q + r @ V(0.03, 0.1, 0.01)), 0.018], [*(q + r @ V(0.045, 0.055, 0.0)), 0.014]], 5), cell=0.004)
    rv = B.hard('strap rivets', 'metal', 'pink', 'chest')
    for x in (-0.014, 0.014):
        c = q + r @ V(x, 0.045, 0.0)
        rv.disc(c, c + r @ V(0, 0, 0.018), 0.0085, 0.003, sides=12)
    co = lambda t: Shape(lambda P: box((0, 0.485, 0.2), (0.118 + t, 0.105 + t, 0.07 + t), 0.05).f(np.stack([P[:, 0] / np.clip(0.75 + (P[:, 1] - 0.4) * 1.9, 0.55, 1.25), P[:, 1], P[:, 2]], 1)), V(-0.18, 0.35, 0.08), V(0.18, 0.62, 0.3))
    cp = part('codpiece', 'paint', 'yellow', 1700, 'hips', co(0.0))
    cp.cut(mir(ell((0.052, 0.528, 0.275), (0.024, 0.031, 0.03), turn(0, 0, -16))), 0.004)
    cp.cut(box((0, 0.478, 0.28), (0.036, 0.0032, 0.03), 0.002), 0.002)
    part('codpiece pad', 'rubber', 'dark olive', 900, 'hips', co(0.006).within(region(lambda P: P[:, 1] - 0.46 + 0.1 * np.abs(P[:, 0]))))
    ta = part('hip plates', 'paint', 'olive', 2200, legs(J, 0.12), cell=0.0052)
    for z, t in ((0.1, 0.0), (-0.07, 0.006)):
        ta.add(mir(ell((0.225, 0.5, z), (0.13, 0.155, 0.15), turn(0, 0, 10)).within(region(lambda P, z=z, t=t: np.max([-(ell((0.2, 0.49, z), (0.13, 0.17, 0.15)).f(P)), np.abs(P[:, 2] - z) - 0.09, 0.455 - P[:, 1], P[:, 1] - 0.585], 0)))))

    # ================================================================ legs and boots
    limb = tube([[0.158, 0.575, 0, 0.13, 0.15], [0.174, 0.49, 0.008, 0.156, 0.17], [0.2, 0.39, 0.014, 0.168, 0.178], [0.222, 0.29, 0.012, 0.164, 0.172], [0.236, 0.2, 0.004, 0.148, 0.155], [0.24, 0.12, 0, 0.13, 0.138]], 7)
    lg = part('legs', 'cloth', 'orange', 6000, leg, limb, both=True, cell=0.0055)
    lg.bump(lambda P: -(np.abs(np.sin((P[:, 1] + 0.3 * (np.abs(P[:, 0]) - 0.2) + 0.12 * P[:, 2]) / 0.066 * math.pi)) ** 0.8 - 0.6) * 0.02)
    lg.add(ell((0, 0.555, 0), (0.24, 0.075, 0.17)), 0.03)
    lg.cut(slab(1, 0, 0.11))
    yaw = turn(0, 26, 0)
    place = lambda q: q.moved(J.ankle * V(1, 0, 1), yaw)
    ft = tube([[0, 0.115, -0.11, 0.09, 0.09], [0, 0.125, -0.02, 0.125, 0.118], [0, 0.12, 0.08, 0.135, 0.112], [0, 0.105, 0.18, 0.138, 0.092], [0, 0.092, 0.26, 0.122, 0.07], [0, 0.082, 0.305, 0.092, 0.046]], 6)
    bo2 = part('boots', 'rubber', 'boot', 4600, leg)
    bo2.add(mir(place(ft.bump(lambda P: np.where((P[:, 2] > 0.05) & (P[:, 1] > 0.04), -(np.abs(np.sin((P[:, 2] - 0.05) / 0.031 * math.pi)) ** 0.75 - 0.6) * 0.015, 0), 0.02))))
    bo2.cut(slab(1, -1, 0.05))
    so = part('soles', 'rubber', 'pink', 1700, leg, place(region(lambda P: smax([ft.f(np.stack([P[:, 0], P[:, 1] * 0 + 0.09, P[:, 2]], 1)) - 0.026, np.abs(P[:, 1] - 0.026) - 0.025], k=0.012), V(-0.18, 0, -0.24), V(0.18, 0.055, 0.38))), both=True)
    part('boot uppers', 'leather', 'brown', 1500, leg, place(region(lambda P: smax([ft.f(P) - 0.013, -ft.f(P) - 0.008, P[:, 2] - 0.045 + (P[:, 1] - 0.12) * 0.5, 0.055 - P[:, 1]]), V(-0.18, 0.04, -0.24), V(0.18, 0.28, 0.2))), both=True)

    # ================================================================ arms
    a, b_, w = J.shoulder, J.elbow, J.wrist
    ua = unit(b_ - a)
    sl = tube([[*(a + V(-0.06, 0, 0)), 0.12], [*a, 0.13], [*mix(a, b_, 0.6), 0.13], [*b_, 0.132], [*mix(b_, w, 0.5), 0.124], [*mix(b_, w, 0.86), 0.098], [*w, 0.086]], 6)
    sv = part('sleeves', 'cloth', 'orange', 4400, arm, sl, both=True, cell=0.0055)
    sv.bump(mirrored(lambda P: -(np.abs(np.sin(((P - a) @ ua + 0.18 * P[:, 2]) / 0.058 * math.pi)) ** 0.8 - 0.6) * 0.015 * smooth(0.17, 0.2, (P - a) @ ua)))
    ky = B.strips('key bands', 'key', arm)
    for sg in (1, -1):
        f = sl.f if sg > 0 else (lambda P: sl.f(P * V(-1, 1, 1)))
        m = V(sg, 1, 1)
        sleeve(ky, f, (a + ua * 0.105) * m, (a + ua * 0.175) * m, off=0.012, colour='#d99a8c')
    kb = part('key band edges', 'paint', 'brown', 2000, arm, region(lambda P: smax([sl.f(P) - 0.018, -sl.f(P) - 0.01, np.abs(np.abs((P - a) @ ua - 0.14) - 0.041) - 0.0062]), V(0.2, 0.55, -0.25), V(0.75, 1.1, 0.25)), both=True)
    pc = a + V(0.085, 0.012, 0.012)
    pl = ell(pc, (0.15, 0.15, 0.205), turn(0, 0, 20))
    low = lambda P: -((P - pc) @ unit((-0.42, -1, 0.12))) + 0.058
    pa = part('pauldrons', 'paint', 'dark olive', 2400, own('arm'), pl.within(region(lambda P: -low(P))), both=True)
    pr2 = part('pauldron rims', 'paint', 'yellow', 2000, own('arm'), region(lambda P: smax([pl.f(P) - 0.008, -pl.f(P) - 0.012, np.abs(low(P) - 0.012) - 0.017]), pl.lo - 0.02, pl.hi + 0.02), both=True)
    pr3 = part('pauldron lips', 'paint', 'orange', 1500, own('arm'), region(lambda P: smax([pl.f(P) - 0.012, -pl.f(P) - 0.012, np.abs(low(P) + 0.012) - 0.0085]), pl.lo - 0.03, pl.hi + 0.03), both=True)
    ld = unit(V(0.52, 0.42, 0.74))
    lp = lay(pl.f, [pc + ld * 0.3], ld, 0.0)[0]
    lr = B.hard('pauldron lamp rings', 'metal', 'black', own('arm')).disc(lp - ld * 0.012, lp + ld * 0.009, 0.038, 0.004, True, sides=26)
    part('pauldron lamps', 'light', 'lamp', 700, own('arm'), ell(lp + ld * 0.006, (0.0305, 0.0305, 0.014), frame(ld)[:, [0, 2, 1]]), both=True, cell=0.0036)
    de = B.strips('pauldron decals', 'decal', own('arm'))
    dd = unit(V(0.9, 0.12, 0.18))
    patch(de, pl.f, pc + dd * 0.3 + V(0, 0.004, -0.045), (0, 0.06, -1), (0, 1, 0), 0.17, 0.076, dd, (12, 6), 0.0022)
    patch(de, lambda P: pl.f(P * V(-1, 1, 1)), (pc + dd * 0.3 + V(0, 0.004, -0.045)) * V(-1, 1, 1), (0, -0.06, 1), (0, 1, 0), 0.17, 0.076, dd * V(-1, 1, 1), (12, 6), 0.0022)
    # the rolled hood round the neck
    hood = part('hood', 'leather', 'tan', 4200, 'chest', region(lambda P: (lambda r_: np.hypot(np.hypot(P[:, 0] / 1.14, P[:, 2] + 0.02) - r_, (P[:, 1] - 1.045 + 0.1 * np.maximum(P[:, 2], 0) - 0.12 * np.maximum(-P[:, 2], 0)) * 0.92) - 0.082 - 0.016 * np.cos(np.arctan2(P[:, 0], P[:, 2])) * -1)(0.31), V(-0.5, 0.92, -0.45), V(0.5, 1.2, 0.4)), cell=0.0056)
    hood.bump(lambda P: -(np.abs(np.sin(np.arctan2(np.abs(P[:, 0]), P[:, 2]) * 7 + P[:, 1] * 26 + noise(P, 0.1, 4) * 2.4)) ** 0.6 - 0.6) * 0.012)
    hood.cut(half((0, 1, 0.17), (0, 0, -1)), 0.05)
    # wrist computers and gauntlets
    M = frame(J.fore, (0, 0, 1))
    mid = mix(b_, w, 0.42)
    side_ = unit(V(0.8, 0.1, 0.62) - J.fore * float(V(0.8, 0.1, 0.62) @ J.fore))
    R = np.stack([np.cross(-J.fore, side_), -J.fore, side_], 1).astype(F)
    q = lay(sl.f, [mid + side_ * 0.3], side_, 0.012)[0]
    B.hard('wrist computers', 'metal', 'grey', own('fore')).plate(q, (0.062, 0.076, 0.026), 0.022, 0.007, R, True)
    B.hard('wrist computer sides', 'paint', 'yellow', own('fore')).plate(q - side_ * 0.014, (0.069, 0.083, 0.018), 0.026, 0.005, R, True)
    dkp = B.hard('wrist computer faces', 'metal', 'black', own('fore'))
    dkp.plate(q + R @ V(0, 0.022, 0.026), (0.043, 0.036, 0.004), 0.008, 0.002, R, True)
    dkp.plate(q + R @ V(-0.021, -0.042, 0.026), (0.018, 0.017, 0.004), 0.005, 0.002, R, True)
    dkp.plate(q + R @ V(0.024, -0.042, 0.026), (0.018, 0.017, 0.004), 0.005, 0.002, R, True)
    B.hard('wrist screens', 'light', 'magenta', own('fore')).plate(q + R @ V(0, 0.022, 0.03), (0.034, 0.027, 0.004), 0.004, 0.002, R, True)
    B.hard('wrist keys', 'light', 'lamp', own('fore')).plate(q + R @ V(-0.021, -0.042, 0.03), (0.0115, 0.0105, 0.004), 0.003, 0.002, R, True)
    B.hard('wrist keys two', 'paint', 'lilac', own('fore')).plate(q + R @ V(0.024, -0.042, 0.03), (0.0115, 0.0105, 0.004), 0.003, 0.002, R, True)
    cf = part('gauntlets', 'rubber', 'olive', 2600, own('fore'), tube([[*(w - J.fore * 0.075), 0.103], [*(w - J.fore * 0.03), 0.1], [*(w + J.fore * 0.03), 0.084]], 4), both=True)
    cf.bump(mirrored(lambda P: -(np.abs(np.sin(((P - w) @ J.fore) / 0.024 * math.pi)) ** 0.6 - 0.65) * 0.008))
    gl = part('gloves', 'rubber', 'dark olive', 5600, own('hand'), cell=0.0042)
    put(gl, hand(J, 1.95, 0.031, fingers=3, fat=1.6, spread=0.0268, melt=0.004))
    back = J.fist - J.palm * 0.085 - J.fore * 0.045
    Rg = np.stack([np.cross(-J.fore, -J.palm), -J.fore, -J.palm], 1).astype(F)
    q = lay(gl.f, [back - J.palm * 0.08], -J.palm, 0.0)[0]
    B.hard('glove plates', 'metal', 'grey', own('hand')).plate(q, (0.056, 0.031, 0.009), 0.03, 0.004, Rg, True)
    gp = B.hard('glove lamps', 'light', 'red', own('hand'))
    for x in (-0.023, 0.023):
        gp.plate(q + Rg @ V(x, 0, 0.006), (0.0165, 0.0155, 0.007), 0.012, 0.003, Rg, True)

    # ================================================================ on his back: a pack and the red pick
    part('pack', 'paint', 'olive', 2400, 'chest', box((0, 0.93, -0.33), (0.3, 0.23, 0.12), 0.07))
    part('pack band', 'paint', 'yellow', 1300, 'chest', box((0, 0.93, -0.33), (0.306, 0.032, 0.126), 0.03))
    vt = B.hard('pack vents', 'metal', 'black', 'chest')
    for x in (-0.13, 0.13):
        for i in range(4):
            vt.plate((x, 0.8 + i * 0.026, -0.452), (0.085, 0.0075, 0.008), 0.004, 0.002, turn(0, 180, 0))
        vt.disc((x, 1.07, -0.43), (x, 1.07, -0.47), 0.05, 0.006)
    # shaft from the right hip, up behind the left shoulder
    p0, p1 = V(-0.2, 0.68, -0.5), V(0.3, 1.3, -0.46)
    ax = unit(p1 - p0)
    part('pick shaft', 'paint', 'wine', 900, 'chest', cap(p0, p1, 0.028, 0.03))
    part('pick socket', 'paint', 'violet', 900, 'chest', cyl(p1 - ax * 0.075, p1 + ax * 0.02, 0.043, 0.01))
    out = unit(np.cross(ax, V(0, 0, 1)))
    rows = []
    for t in np.linspace(-1, 1, 11):
        c = p1 + ax * (0.05 - 0.15 * t * t) + out * t * 0.4
        g = 0.074 * (1 - 0.72 * abs(t) ** 1.8)
        rows.append([*c, g * 0.9, g * 1.12])
    pk = part('pick head', 'paint', 'red', 2200, 'chest', tube(rows, 5, side=(0, 0, 1)), cell=0.005)
    pk.bump(lambda P: noise(P, 0.03, 8) * 0.004)
    part('pick edge', 'paint', 'pink', 1500, 'chest', tube([[*(V(*r_[:3]) + ax * (r_[4] * 0.62)), r_[3] * 0.72, r_[4] * 0.55] for r_ in rows], 5, side=(0, 0, 1)), cell=0.005)

    # ================================================================ the axe that is a gun: barrel up y, edge towards +x
    t = 'tool'
    part('tool barrels', 'metal', 'black', 1900, t, cyl((-0.004, 0.02, 0.027), (-0.004, 0.86, 0.027), 0.0305, 0.004), cyl((-0.004, 0.02, -0.027), (-0.004, 0.84, -0.027), 0.0305, 0.004))
    bd = part('tool bands', 'metal', 'grey', 1500, t, *[box((-0.004, y, 0), (0.0365, hh, 0.063), 0.02) for y, hh in ((0.31, 0.018), (0.4, 0.012), (0.8, 0.026), (0.1, 0.07))])
    part('tool muzzles', 'light', 'pink', 400, t, *[cyl((-0.004, 0.84, z), (-0.004, 0.865, z), 0.0165, 0.003) for z in (0.027, -0.027)], cell=0.0034)
    lens = ell((0.028, 0.575, 0), (0.19, 0.3, 0.034))
    bl = part('tool blade', 'metal', 'black', 1500, t, lens.within(half((0.03, 0, 0), (-1, 0, 0))))
    ed = lambda P: np.hypot((P[:, 0] - 0.028) / 0.19, (P[:, 1] - 0.575) / 0.3)
    part('tool edge', 'metal', 'yellow', 1700, t, region(lambda P: smax([lens.f(P) - 0.0045, 0.8 - ed(P) , 0.04 - P[:, 0]], k=0.002), V(0.02, 0.25, -0.05), V(0.24, 0.9, 0.05)), cell=0.004)
    gd = part('tool guard', 'paint', 'yellow', 1200, t, box((0.058, 0.2, 0), (0.05, 0.08, 0.0135), 0.012), cell=0.004)
    gd.cut(box((0.058, 0.2, 0), (0.034, 0.063, 0.05), 0.01), 0.002)
    gd.add(box((0.045, 0.21, 0), (0.0055, 0.03, 0.006), 0.004))
    fin = B.hard('tool fins', 'paint', 'pink', t)
    for i in range(5):
        fin.plate((0.03, 0.225 + i * 0.022 + 0.21, 0), (0.01, 0.005, 0.045), 0.002, 0.002)
    part('tool rear', 'paint', 'violet', 700, t, cyl((-0.004, -0.02, 0), (-0.004, 0.04, 0), 0.05, 0.01))

    hoses = dict(r=0.024, colour=COLOURS['blue'], sag=0.16, ends=[['chest', [round(float(v), 4) for v in port + V(dx, -0.012, 0.0)], 'tool', at] for dx, at in ((-0.04, [-0.038, 0.72, 0.0]), (0.04, [-0.038, 0.1, 0.0]))])
    return J, B.parts, dict(height=1.47, face=(1.25, 1.6), hold=0.1, long=0.86, tool='gun', side='L', hoses=hoses)
