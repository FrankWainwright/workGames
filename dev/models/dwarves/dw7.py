# DW7, from the front-view drawing the owner sent: a wardrobe of a space suit. Everything on it is a separate piece, as it is
# in the drawing. marker.py, vacuum.py and blister.py build it in three ways; `how` says which.
import math

import numpy as np

from body import Bench, Joints, hand, legs, mirrored, put, rings, upper
from engine import (F, V, Part, Shape, Strips, box, cap, cyl, ell, fbm, flat, frame, grad, half, hexrgb, lay, mir, mix,
                    noise, patch, plate, region, ring, slab, smax, smooth, spline, tube, turn, unit)
from face import face


def joints():
    return Joints(hips=(0, 0.53, 0), waist=(0, 0.63, 0), neck=(0, 1.05, 0), shoulder=(0.4, 0.955, -0.01), elbow=(0.535, 0.715, -0.01),
                  wrist=(0.612, 0.5, 0.03), reach=(0.118, 0.036), hip=(0.17, 0.53, 0), knee=(0.222, 0.335, 0.015), ankle=(0.24, 0.15, 0))


def window(P, grow=0.0):
    """How far a point is outside the visor's outline, seen from the front: wider at the bottom, corners rounded."""
    y = P[:, 1] - 1.262
    x = np.abs(P[:, 0]) / (1 - 0.44 * y)
    a = np.stack([x - 0.187, np.abs(y) - 0.158], 1) + 0.055 - grow
    return np.linalg.norm(np.maximum(a, 0), axis=1) + np.minimum(a.max(1), 0) - 0.055


def make(how, colours, skin_colours):
    J = joints()
    real, toy, ink = how == 'real', how == 'toy', how == 'ink'
    B = Bench(J, colours, 0.0048 if not toy else 0.0052)
    part, pipe = B.part, B.pipe
    arm, leg = upper(J, 0.11, 0.33), legs(J, 0.06)
    soft = 1.6 if toy else 1.0  # how round the edges are
    e_ = lambda r: r * soft

    # ================================================================ helmet
    def shell_f(P):
        y = P[:, 1] - 1.262
        q = P.copy()
        q[:, 0] = P[:, 0] / (1 - 0.42 * y)
        return box((0, 1.262, 0.0), (0.243, 0.226, 0.222), 0.115).f(q)

    shell = Shape(shell_f, V(-0.3, 1.02, -0.25), V(0.3, 1.5, 0.25))
    h = part('helmet', 'paint', 'white', 4200, 'head', shell)
    h.cut(shell.grow(-0.02), 0.002)
    h.cut(region(lambda P: np.maximum(window(P, 0.004), -P[:, 2])), 0.003)
    h.cut(slab(1, 0, 1.04), 0.004)
    if real or ink:  # a seam over the top and one across
        h.bump(lambda P: 0.003 * np.exp(-((np.abs(np.abs(P[:, 0]) - 0.15) / 0.0032) ** 2)) * (P[:, 2] < 0.12) + 0.003 * np.exp(-(((P[:, 2] + 0.055) / 0.0032) ** 2)))
    fr = part('visor frame', 'paint', 'red', 2600, 'head', region(lambda P: smax([shell_f(P) - 0.017, -shell_f(P) - 0.012, np.abs(window(P, 0.014)) - 0.017, 0.02 - P[:, 2]], 0), V(-0.3, 1.02, 0.02), V(0.3, 1.5, 0.27)), cell=0.0042)
    part('glass', 'glass', '#ffffff', 700, 'head', region(lambda P: smax([np.abs(shell_f(P) + 0.003) - 0.0025, window(P, 0.006), -P[:, 2]], 0), V(-0.25, 1.05, 0), V(0.25, 1.46, 0.25)), cell=0.005)
    lin = part('lining', 'lining', 'lining', 700, 'head', shell.grow(-0.022), cell=0.007)
    lin.cut(shell.grow(-0.034), 0)
    lin.cut(half((0, 0, 0.12), (0, 0, -1)), 0)
    # the chin guard, with a tile in the middle
    chin = lambda y0, y1, t: region(lambda P: smax([shell_f(P) - t, -shell_f(P) - 0.01, np.abs(P[:, 1] + 0.05 * (1 - (P[:, 0] / 0.24) ** 2) - (y0 + y1) / 2 - 0.028) - (y1 - y0) / 2, 0.03 - P[:, 2]], 0) , V(-0.3, 1.0, 0.03), V(0.3, 1.15, 0.28))
    part('chin guard', 'paint', 'grey', 1100, 'head', chin(1.058, 1.1, 0.028), cell=0.0042)
    part('chin rim', 'paint', 'white', 900, 'head', chin(1.102, 1.114, 0.026), cell=0.004)
    B.hard('chin tile', 'paint', 'orange', 'head').plate((0, 1.06, 0.238), (0.047, 0.0135, 0.02), 0.003, 0.003, turn(8, 0, 0))
    part('neck ring', 'metal', 'grey', 1100, 'chest', region(lambda P: np.hypot(np.maximum(np.abs(np.hypot(P[:, 0] / 1.08, P[:, 2]) - 0.2) - 0.022, 0), np.maximum(np.abs(P[:, 1] - 1.035) - 0.018, 0)) - 0.007, V(-0.27, 1.0, -0.25), V(0.27, 1.07, 0.25)))

    # blocks at the sides with the horns in them
    b = part('horn blocks', 'paint', 'tan', 1700, 'head', plate((0.272, 1.29, 0.045), (0.05, 0.062, 0.07), 0.016 * soft, e_(0.007)), plate((0.27, 1.195, 0.045), (0.044, 0.044, 0.064), 0.014 * soft, e_(0.007)), both=True, cell=0.004)
    rv, hl = B.hard('horn block rivets', 'metal', 'steel', 'head'), B.hard('horn lamps', 'light', 'red', 'head')
    for x, y in ((0.247, 1.333), (0.298, 1.333), (0.247, 1.25), (0.298, 1.25)):
        rv.disc((x, y, 0.105), (x, y, 0.1205), 0.0085, 0.003, True, sides=12)
    hl.plate((0.27, 1.178, 0.108), (0.021, 0.017, 0.007), 0.003, 0.002, both=True)
    path = [[0.3, 1.285, 0.03], [0.4, 1.277, 0.036], [0.49, 1.287, 0.04], [0.565, 1.335, 0.04], [0.6, 1.4, 0.034], [0.585, 1.475, 0.026]]
    rad = [0.066, 0.066, 0.063, 0.052, 0.036, 0.004]
    horn = tube([[*p, r, r * 0.92] for p, r in zip(path, rad)], 7, side=(0, 1, 0))
    line = lambda P: P[:, 1] - np.interp(P[:, 0], [0.3, 0.4, 0.49, 0.565], [1.272, 1.262, 1.272, 1.32])
    up = region(lambda P: -line(P) + 0.0)
    dn = region(lambda P: line(P) + 0.0)
    cutn = unit((0.5, 0.86, 0))
    tip = region(lambda P: -((P - V(0.572, 1.343, 0.04)) @ cutn), V(0.45, 1.27, -1), V(0.9, 1.7, 1))
    rest = region(lambda P: (P - V(0.572, 1.343, 0.04)) @ cutn)
    in_ = lambda x: region(lambda P: P[:, 0] - x)
    out_ = lambda x: region(lambda P: x - P[:, 0])
    part('horns', 'paint', 'white', 1500, 'head', horn.within(rest), both=True)
    part('horn stripe', 'paint', 'orange', 900, 'head', horn.grow(0.0035).within(dn, in_(0.415), rest), both=True, cell=0.004)
    part('horn ends', 'paint', 'grey', 900, 'head', horn.grow(0.0035).within(dn, out_(0.42), rest), both=True, cell=0.004)
    part('horn tips', 'paint', 'red', 900, 'head', horn.grow(0.0045).within(tip), both=True, cell=0.0036)
    d = B.strips('horn decal', 'decal', 'head')
    patch(d, horn.f, (0.375, 1.3, 0.1), (1, 0, 0), (0, 1, 0), 0.1, 0.045, (0, 0, 1), (8, 4), 0.0015)

    # ================================================================ the face
    s = 1.56
    B.parts += face(s, (0, 1.262 - 0.1 * s, -0.044), 'locks' if real else 'solid', 0.005 if real else 0.004, 1.0 if real else 1.5, 6500 if real else 5000, skin_colours, shell.grow(-0.026))

    # ================================================================ backpack
    pk = part('pack', 'paint', 'white', 3000, 'chest', box((0, 1.15, -0.32), (0.48, 0.325, 0.15), 0.07 * (1.2 if toy else 1)))
    pk.cut(box((0, 1.2, -0.17), (0.43, 0.245, 0.04), 0.03), 0.004)
    pk.cut(cap((0, 0.8, -0.02), (0, 1.5, -0.02), 0.3), 0.01) if False else None
    pn = part('pack panels', 'paint', 'dark grey', 1300, 'chest', box((0, 1.2, -0.215), (0.425, 0.24, 0.03), 0.02))
    lv = B.hard('pack louvres', 'paint', 'grey', 'chest')
    for i in range(7):
        lv.plate((0.362, 1.045 + i * 0.054, -0.178), (0.07, 0.0085, 0.013), 0.003, 0.002, turn(-20, 0, 24), True)
    ho = part('lamp housings', 'paint', 'grey', 1800, 'chest', plate((0.286, 1.345, -0.125), (0.072, 0.125, 0.07), 0.066, e_(0.01)), both=True)
    part('lamp rings', 'metal', 'dark', 900, 'chest', cyl((0.286, 1.4, -0.07), (0.286, 1.4, -0.045), 0.0415, 0.004), both=True, cell=0.004)
    part('lamps', 'light', 'yellow', 700, 'chest', ell((0.286, 1.4, -0.047), (0.032, 0.032, 0.013)), both=True, cell=0.0036)
    part('small lamps', 'light', 'yellow', 300, 'chest', ell((0.286, 1.315, -0.052), (0.021, 0.0085, 0.008)), both=True, cell=0.0032)
    # its back: two bottles, a grille, a plate for the number
    part('bottles', 'paint', 'orange', 2000, 'chest', cap((0.24, 0.98, -0.47), (0.24, 1.27, -0.47), 0.088), both=True, cell=0.006)
    part('bottle bands', 'metal', 'grey', 1500, 'chest', *[cyl((0.24, y, -0.47), (0.24, y + 0.028, -0.47), 0.0945, 0.004) for y in (1.0, 1.21)], both=True)
    part('bottle valves', 'metal', 'dark', 800, 'chest', cyl((0.24, 1.34, -0.47), (0.24, 1.4, -0.47), 0.027, 0.005), both=True)
    gr = part('pack grille', 'metal', 'dark', 1500, 'chest', plate((0, 1.26, -0.475), (0.1, 0.13, 0.014), 0.02, 0.005))
    gr.bump(lambda P: np.where((np.abs(P[:, 0]) < 0.086) & (np.abs(P[:, 1] - 1.26) < 0.115) & (P[:, 2] < -0.475), 0.007 * smooth(0.3, 0.6, np.abs(np.sin(P[:, 1] * 105))), 0))
    part('pack plate', 'paint', 'tan', 400, 'chest', plate((0, 1.02, -0.475), (0.1, 0.055, 0.012), 0.012, 0.004))
    patch(d2 := B.strips('pack decal', 'decal', 'chest'), box((0, 1.02, -0.475), (0.1, 0.055, 0.012)).f, (0, 1.02, -0.6), (-1, 0, 0), (0, 1, 0), 0.15, 0.0675, (0, 0, -1), (4, 2), 0.0015)

    # ================================================================ body
    core = Part('x', 'x')
    core.add(tube([[0, 1.07, -0.02, 0.2, 0.16], [0, 0.97, -0.02, 0.325, 0.2], [0, 0.83, 0, 0.345, 0.215], [0, 0.67, 0, 0.32, 0.215], [0, 0.55, 0, 0.29, 0.2]], 6))
    cs = core.shape()
    wall = lambda t, inner=0.02: region(lambda P: np.maximum(core.f(P) - t, -core.f(P) - inner), V(-0.42, 0.45, -0.3), V(0.42, 1.12, 0.3))
    bo = part('body', 'cloth', 'dark tan', 3000, upper(J, 0.11, 0.33), cs)
    bo.bump(lambda P: -(np.abs(np.sin(P[:, 0] * 58)) ** 0.7 - 0.6) * 0.008 * (P[:, 1] < 0.93))
    bo.cut(slab(1, 0, 0.52), 0.01)
    bo.cut(slab(1, 1.04, 2), 0.01)
    part('side panels', 'cloth' if real else 'paint', 'dark grey', 1700, 'chest', wall(0.013).within(region(lambda P: smax([0.225 + (P[:, 1] - 0.75) * 0.25 - np.abs(P[:, 0]), np.abs(P[:, 1] - 0.775) - 0.09], 0)))).bump(lambda P: -np.abs(np.sin((P[:, 1] * 0.8 - np.abs(P[:, 2]) * 0.6) * 95)) ** 0.8 * 0.004)
    yk = part('yoke', 'cloth' if real else 'paint', 'light tan', 2600, 'chest', wall(0.024).within(slab(1, 0.955, 1.045)))
    yk.cut(mir(tube([[0.008, 0.985, 0.2, 0.004], [0.09, 1.02, 0.2, 0.0045], [0.2, 1.045, 0.16, 0.003]], 5)), 0.004)
    navy = tube([[0.082, 0.992, 0, 0.027], [0.16, 1.0, 0, 0.03], [0.24, 1.018, 0, 0.034], [0.32, 1.035, 0, 0.038]], 5)
    thru = region(lambda P: np.maximum(navy.f(P * V(1, 1, 0)), -P[:, 2]), V(0.04, 0.94, 0), V(0.4, 1.09, 0.4))
    part('straps', 'cloth' if real else 'paint', 'navy', 1000, 'chest', wall(0.037).within(thru), both=True)
    sb = lay(core.f, [[0.088, 0.99, 0.4]], (0, 0, 1), 0.037)[0]
    B.hard('strap bolts', 'metal', 'navy' if ink else 'steel', 'chest').disc(sb - V(0, 0, 0.01), sb + V(0, 0, 0.006), 0.0125, 0.002, True, sides=14)

    # the console: all of it is drawn, so all of it is there
    z, dy = 0.292, -0.03  # dy: the whole panel sits a little lower than it was first drawn
    part('console', 'paint', 'tan', 2000, 'chest', plate((0, 0.804, 0.2), (0.268, 0.142, 0.09), 0.055, e_(0.012))).cut(plate((0, 0.808, z), (0.236, 0.111, 0.012), 0.022, 0.003), 0.002)
    part('console panel', 'paint', 'dark tan', 600, 'chest', plate((0, 0.808, z - 0.014), (0.24, 0.115, 0.006), 0.022, 0.002))
    c = lambda x, y, w, hh, d, r=0.006, e=0.003, z0=0.0: plate((x, y + dy, z - 0.009 + d / 2 + z0), (w, hh, d / 2 + 0.004), r, e_(e))
    zz = z - 0.013

    def bit(tray, x, y, w, hh, up, r=0.005):
        tray.plate((x, y + dy, zz + up / 2), (w, hh, up / 2 + 0.004), r * (1.5 if toy else 1), 0.002 if not toy else 0.0035)

    dk, tn = B.hard('console dark', 'paint', 'dark', 'chest'), B.hard('console tan', 'paint', 'tan', 'chest')
    bit(tn, -0.004, 0.879, 0.103, 0.056, 0.012, 0.012)
    bit(tn, -0.004, 0.808, 0.103, 0.017, 0.02, 0.01)
    bit(tn, 0.03, 0.756, 0.054, 0.0215, 0.013)
    dk.shape([[0.057, 0.082], [-0.028, 0.082], [-0.057, 0.055], [-0.057, -0.082], [0.057, -0.082]], (-0.156, 0.838 + dy, zz + 0.002), 0.008)
    tn.shape([[0.036, 0.047], [-0.024, 0.047], [-0.036, 0.034], [-0.036, -0.047], [0.036, -0.047]], (-0.15, 0.818 + dy, zz + 0.005), 0.01)
    bit(dk, 0.154, 0.878, 0.053, 0.044, 0.018, 0.02)
    dk.disc((-0.051, 0.88 + dy, zz), (-0.051, 0.88 + dy, zz + 0.021), 0.043)
    for y in (0.899, 0.857):
        bit(dk, 0.045, y, 0.037, 0.0155, 0.019, 0.011)
        for i in (-1, 0, 1):
            bit(tn, 0.045 + i * 0.02, y, 0.0045, 0.0125, 0.023, 0.001)
    tn.disc((0.154, 0.878 + dy, zz), (0.154, 0.878 + dy, zz + 0.024), 0.023)
    rd, wn, yl = B.hard('console red', 'light', 'red', 'chest'), B.hard('console wine', 'paint', 'wine', 'chest'), B.hard('console yellow', 'light', 'yellow', 'chest')
    bit(rd, 0.112, 0.756, 0.0195, 0.0235, 0.015, 0.003)
    rd.disc((0.154, 0.878 + dy, zz), (0.154, 0.878 + dy, zz + 0.028), 0.0095, 0.002, sides=14)
    bit(wn, -0.058, 0.756, 0.0185, 0.0235, 0.015, 0.003)
    bit(wn, 0.172, 0.756, 0.0185, 0.0235, 0.015, 0.003)
    wn.shape([[0.046, 0.0]] + [[0.046 * math.cos(g), 0.03 * math.sin(g)] for g in np.linspace(0.35, math.pi - 0.35, 8)] + [[-0.046, 0.0]], (0.154, 0.8 + dy, zz + 0.004), 0.01)
    yl.disc((-0.051, 0.88 + dy, zz), (-0.051, 0.88 + dy, zz + 0.0245), 0.0375, 0.002)
    dk.disc((-0.051, 0.88 + dy, zz), (-0.051, 0.88 + dy, zz + 0.026), 0.0275, 0.0015)
    yl.disc((-0.051, 0.88 + dy, zz), (-0.051, 0.88 + dy, zz + 0.0285), 0.0105, 0.002, sides=14)
    sc = B.hard('console screws', 'metal', 'steel', 'chest')
    for x, y in ((-0.215, 0.932), (0.217, 0.932), (-0.17, 0.739), (0.215, 0.742)):
        sc.disc((x, y + dy, zz), (x, y + dy, zz + 0.012), 0.009, 0.002, sides=12)

    # belt, stubs of hose, codpiece
    part('hose stubs', 'rubber', 'dark tan', 900, 'chest', tube([[0.1, 0.72, 0.21, 0.042], [0.105, 0.63, 0.205, 0.036]], 4), both=True).bump(lambda P: -(np.abs(np.sin(P[:, 1] * 190)) - 0.6) * 0.004)
    part('belt', 'paint', 'white', 1900, 'hips', region(lambda P: smax([core.f(P) - 0.034, -core.f(P) - 0.004, np.abs(P[:, 1] - 0.632 + 0.018 * np.cos(P[:, 0] * 7) * (P[:, 2] > 0)) - 0.035], 0), V(-0.42, 0.56, -0.3), V(0.42, 0.7, 0.3)))
    part('belt lower', 'paint', 'light grey', 1500, 'hips', region(lambda P: smax([core.f(P) - 0.026, -core.f(P) - 0.004, np.abs(P[:, 1] - 0.585 + 0.018 * np.cos(P[:, 0] * 7) * (P[:, 2] > 0)) - 0.018], 0), V(-0.42, 0.54, -0.3), V(0.42, 0.63, 0.3)))
    co = lambda t: Shape(lambda P: box((0, 0.485, 0.17), (0.115 + t, 0.115 + t, 0.082 + t), 0.055).f(np.stack([P[:, 0] / np.clip(0.8 + (P[:, 1] - 0.4) * 1.5, 0.6, 1.15), P[:, 1], P[:, 2]], 1)), V(-0.16, 0.34, 0.05), V(0.16, 0.62, 0.28))
    cp = part('codpiece', 'paint', 'light grey', 1500, 'hips', co(0.0))
    for q in (box((0, 0.557, 0.26), (0.038, 0.004, 0.02), 0.002), box((0, 0.526, 0.26), (0.045, 0.004, 0.02), 0.002)):
        cp.cut(q, 0.002)
    cp.cut(mir(box((0.07, 0.54, 0.26), (0.004, 0.017, 0.03), 0.002)), 0.002)
    cp.cut(mir(ell((0.083, 0.578, 0.245), (0.021, 0.0095, 0.02), turn(0, 0, 25))), 0.002)
    part('codpiece pad', 'rubber', 'dark', 900, 'hips', co(0.0055).within(region(lambda P: P[:, 1] - 0.465 + 0.25 * np.abs(P[:, 0]))))

    # ================================================================ legs
    hp, kn = J.hip, J.knee
    limb = tube([[0.158, 0.575, 0, 0.125, 0.14], [0.172, 0.49, 0.005, 0.152, 0.165], [0.2, 0.39, 0.012, 0.163, 0.17], [0.222, 0.29, 0.012, 0.162, 0.168], [0.236, 0.2, 0.005, 0.146, 0.152], [0.24, 0.13, 0, 0.13, 0.135]], 7)
    lg = Part('x', 'x')
    lg.add(limb)
    lf = lambda P: limb.f(np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1))
    ly = lambda P, k=0.16: P[:, 1] + k * (np.abs(P[:, 0]) - 0.2) + 0.05 * P[:, 2]  # bands slope down to the outside
    lgs = part('legs', 'cloth', 'orange', 6000, leg, limb, both=True, cell=0.0055)
    lgs.bump(lambda P: -(np.abs(np.sin(ly(P) / 0.062 * math.pi)) ** 0.8 - 0.6) * 0.019)
    if real:
        lgs.bump(lambda P: (np.abs(noise(P, (0.03, 0.05, 0.03), 5)) * 1.6 - 0.45) * 0.0055)
    lgs.cut(slab(1, 0, 0.12))
    lgs.add(ell((0, 0.555, 0), (0.24, 0.075, 0.17)), 0.03)
    lower_ = lambda lo, hi, t, k=0.16, i=0.012: region(lambda P: smax([lf(P) - t, -lf(P) - i, np.abs(ly(P, k) - (lo + hi) / 2) - (hi - lo) / 2, 0.012 - np.abs(P[:, 0])], 0), V(-0.45, 0.1, -0.25), V(0.45, 0.66, 0.25))
    part('leg navy', 'cloth' if real else 'paint', 'navy', 1600, leg, lower_(0.52, 0.556, 0.017))
    part('leg trim', 'paint', 'white', 1500, leg, lower_(0.498, 0.521, 0.02))
    st = part('leg straps', 'leather', 'brown', 2200, leg, lower_(0.418, 0.46, 0.02, -0.1))
    st.bump(lambda P: 0.0045 * smooth(0.12, 0.0, np.abs(((np.arctan2(np.abs(P[:, 0]) - 0.195, P[:, 2]) * 3.6) % 1) - 0.5)) + 0.003 * smooth(0.004, 0.0, np.abs(np.abs(ly(P, -0.1) - 0.439) - 0.014)))
    tri = [flat([[0.115, 0.318], [0.19, 0.328], [0.15, 0.352]], 0), flat([[0.165, 0.30], [0.262, 0.298], [0.256, 0.336]], 0)]
    part('leg marks', 'paint', 'red', 700, leg, *[region(lambda P, t=t: smax([limb.f(P) - 0.012, -limb.f(P) - 0.012, t.f(P)], 0), t.lo * V(1, 1, 0), t.hi * V(1, 1, 0) + V(0, 0, 0.3)) for t in tri], both=True, cell=0.0038)
    part('ankle straps', 'cloth' if real else 'paint', 'light grey', 1700, leg, lower_(0.212, 0.256, 0.019, 0.12))
    xx = B.strips('strap crosses', 'decal2', leg)
    for sgn in (1, -1):
        patch(xx, limb.f if sgn > 0 else (lambda P: limb.f(P * V(-1, 1, 1))), (0.225 * sgn, 0.235, 0.3), (1, 0, 0), (0, 1, 0), 0.044, 0.04, (0, 0, 1), (3, 3), 0.0205)
    bk = lambda x, y, zf: lay(limb.f, [[x, y, 0.3]], (0, 0, 1), 0.018)[0]
    p1, p2 = bk(0.135, 0.252, 0), bk(0.108, 0.262, 0)
    sbk, stb = B.hard('strap buckles', 'paint', 'white', leg), B.hard('strap tabs', 'paint', 'orange', leg)
    sbk.plate(p1, (0.013, 0.032, 0.014), 0.004, 0.003, turn(0, -28, -8), True)
    sbk.plate(p2 + V(-0.012, 0.002, -0.014), (0.011, 0.027, 0.014), 0.004, 0.003, turn(0, -50, -8), True)
    stb.plate(p1 + V(-0.014, 0.0, -0.001), (0.0095, 0.021, 0.014), 0.003, 0.002, turn(0, -38, -8), True)

    # ================================================================ boots: shovels, turned well out
    yaw = turn(0, 30, 0)
    place = lambda q: q.moved(J.ankle * V(1, 0, 1), yaw)
    ft = tube([[0, 0.112, -0.115, 0.08, 0.08], [0, 0.12, -0.03, 0.118, 0.112], [0, 0.112, 0.08, 0.13, 0.105], [0, 0.09, 0.19, 0.134, 0.08], [0, 0.074, 0.275, 0.118, 0.055], [0, 0.066, 0.325, 0.088, 0.034]], 6)
    bt = part('boots', 'rubber', 'boot grey', 4200, leg, both=True)
    bt.add(mir(place(ft.bump(lambda P: np.where((P[:, 2] > 0.035) & (P[:, 1] > 0.04), -(np.abs(np.sin((P[:, 2] - 0.03) / 0.036 * math.pi)) ** 0.75 - 0.6) * 0.015, 0), 0.02))))
    bt.cut(slab(1, -1, 0.045), 0.0)
    so = part('soles', 'rubber', 'boot grey' if ink else 'dark', 1800, leg, place(region(lambda P: np.maximum(ft.f(np.stack([P[:, 0], P[:, 1] * 0 + 0.085, P[:, 2]], 1)) - 0.021, np.abs(P[:, 1] - 0.026) - 0.024), V(-0.18, 0, -0.22), V(0.18, 0.052, 0.39))), both=True)
    if not ink:
        so.bump(mirrored(lambda P: 0.008 * smooth(0.2, 0.6, np.sin(((P - J.ankle * V(1, 0, 1)) @ yaw)[:, 2] * 125)) * (P[:, 1] < 0.03)))
    part('boot trim', 'paint', 'white', 1500, leg, place(region(lambda P: smax([ft.f(P) - 0.012, -ft.f(P) - 0.01, np.abs(P[:, 1] - 0.158 + (P[:, 2] - 0.0) * 0.32) - 0.015, P[:, 2] - 0.15], 0), V(-0.18, 0.05, -0.22), V(0.18, 0.28, 0.2))), both=True, cell=0.0042)
    gd = lambda t, lo, hi: place(region(lambda P: smax([ft.f(P) - t, -ft.f(P) - 0.006, lo - P[:, 1], P[:, 1] - hi, P[:, 2] - 0.02 + (P[:, 1] - 0.05) * 0.35], 0), V(-0.2, 0, -0.24), V(0.2, 0.3, 0.2)))
    part('heel guards', 'paint', 'grey', 1300, leg, gd(0.02, 0.045, 0.105), both=True, cell=0.0044)
    part('heel plates', 'paint', 'light grey', 1300, leg, gd(0.025, 0.107, 0.185), both=True, cell=0.0044)

    # ================================================================ arms
    a, b_, w = J.shoulder, J.elbow, J.wrist
    ua = unit(b_ - a)
    sleeve_ = tube([[*(a + V(-0.06, 0.0, 0)), 0.115], [*a, 0.122], [*mix(a, b_, 0.55), 0.116], [*b_, 0.11], [*mix(b_, w, 0.5), 0.1], [*(w - J.fore * 0.0), 0.075]], 6)
    sf = lambda P: sleeve_.f(np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1))
    along = lambda P: (np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1) - a) @ ua
    slv = part('sleeves', 'cloth', 'white', 3600, arm, sleeve_, both=True, cell=0.0055)
    slv.bump(mirrored(lambda P: -(np.abs(np.sin(((P - a) @ ua) / 0.052 * math.pi)) ** 0.8 - 0.6) * 0.009 * smooth(0.16, 0.2, (P - a) @ ua)))
    if real:
        slv.bump(lambda P: (np.abs(noise(P, (0.045, 0.022, 0.045), 9)) * 1.6 - 0.45) * 0.006)
    aband = lambda lo, hi, t: region(lambda P: smax([sf(P) - t, -sf(P) - 0.012, np.abs(along(P) + 0.1 * P[:, 2] - (lo + hi) / 2) - (hi - lo) / 2], 0), V(-0.72, 0.55, -0.2), V(0.72, 1.1, 0.2))
    part('arm navy', 'cloth' if real else 'paint', 'navy', 1700, arm, aband(0.178, 0.236, 0.013)).bump(mirrored(lambda P: 0.0045 * np.exp(-((((P - a) @ ua + 0.1 * P[:, 2] - 0.207) / 0.0035) ** 2))))
    ch = part('arm bands', 'leather', 'brown', 2600, arm, aband(0.236, 0.278, 0.022), cell=0.0042)

    def links(P):
        q = P - a
        M = frame(ua)
        an = np.arctan2(q @ M[:, 0], q @ M[:, 2]) * 3.5
        v = (q @ ua + 0.1 * P[:, 2] - 0.257) / 0.0125
        u = ((an % 1) - 0.5) / 0.4
        r = (np.abs(u) ** 4 + np.abs(v) ** 4) ** 0.25
        return 0.005 * smooth(0.16, 0.05, np.abs(r - 0.86)) + 0.0035 * smooth(0.5, 0.3, r)

    ch.bump(mirrored(links))
    # orange piping over the front of the upper arm
    pp = B.strips('piping', 'paint', arm)
    f1 = lambda P: sleeve_.f(P)
    for pts in ([[0.36, 0.90, 0.3], [0.405, 0.855, 0.3], [0.43, 0.8, 0.3], [0.47, 0.765, 0.3]], [[0.44, 0.93, 0.3], [0.455, 0.875, 0.3], [0.485, 0.84, 0.3], [0.5, 0.79, 0.3]], [[0.37, 0.845, 0.3], [0.41, 0.825, 0.3], [0.455, 0.805, 0.3]]):
        pipe(pp, f1, pts, (0, 0, 1), 0.0078, 'orange', curve=False, off=0.002)
    for pts in ([[0.44, 0.9, -0.3], [0.47, 0.85, -0.3], [0.49, 0.79, -0.3]],):
        pipe(pp, f1, pts, (0, 0, -1), 0.0078, 'orange', curve=False, off=0.002)

    # shoulder: a black plate with yellow edges, and the hide thrown over it
    pc = a + V(0.085, -0.03, 0.0)
    pl = ell(pc, (0.128, 0.142, 0.162), turn(0, 0, 24))
    cutp = half(pc + V(0.01, -0.052, 0), unit((-0.35, -1, 0)))
    rim_ = lambda P: -((P - pc - V(0.01, -0.052, 0)) @ unit((-0.35, -1, 0)))
    pa = part('pauldrons', 'paint', 'dark', 1700, 'armL', pl.within(cutp), both=True)
    pe = part('pauldron edges', 'paint', 'yellow', 1700, 'armL', pl.grow(0.007).within(region(lambda P: np.maximum(np.abs(rim_(P) - 0.004) - 0.0085, -pl.f(P) - 0.012))), pl.grow(0.006).within(region(lambda P: np.maximum(np.abs(rim_(P) - 0.052) - 0.0065, -pl.f(P) - 0.012))), both=True, cell=0.0042)
    mk = part('pauldron marks', 'paint', 'orange', 500, 'armL', region(lambda P: smax([pl.f(P) - 0.0055, -pl.f(P) - 0.01, flat([[0.505, 0.955], [0.572, 0.905], [0.585, 0.985]]).f(P), -P[:, 2]], 0), V(0.48, 0.88, 0), V(0.62, 1.0, 0.2)), both=True, cell=0.0038)
    for q in (pa, pe, mk):
        q.skin = lambda P: {'armL': np.where(P[:, 0] > 0, 1.0, 0.0), 'armR': np.where(P[:, 0] > 0, 0.0, 1.0)}
    hide = part('hides', 'fur', 'brown', 5200, lambda P: {'chest': np.full(len(P), 0.55), 'armL': np.where(P[:, 0] > 0, 0.45, 0.0), 'armR': np.where(P[:, 0] > 0, 0.0, 0.45)}, cell=0.0055)
    hc = V(0.375, 0.985, -0.005)
    big = Part('x', 'x')
    big.add(ell(hc, (0.182, 0.118, 0.218), turn(0, 0, -20)))
    big.add(cap((0.27, 0.99, 0.125), (0.33, 0.905, 0.165), 0.075, 0.05), 0.05)
    big.add(cap((0.43, 0.96, 0.13), (0.44, 0.9, 0.165), 0.07, 0.045), 0.05)
    big.add(cap((0.32, 0.99, -0.13), (0.36, 0.9, -0.17), 0.08, 0.05), 0.05)

    def drape(P):
        """The hem: long over the chest and the back, short over the arm, ragged all the way."""
        q = P - hc
        an = np.arctan2(q[:, 0], q[:, 2])
        low = 0.935 - 0.06 * np.cos(2 * an + 0.35) + 0.012 * np.sin(an * 7) + 0.008 * np.sin(an * 13 + 1)
        return low - P[:, 1]

    hs = big.shape()
    hide.add(mir(region(lambda P: smax([hs.f(P), -hs.f(P) - 0.03, drape(P)], 0), hs.lo, hs.hi)))
    def creases(P):
        q = P - hc
        an = np.arctan2(q[:, 0], q[:, 2])
        t = np.sin(an * 9 + noise(P, 0.09, 12) * 3.2 + (P[:, 1] - 1) * 6)
        return -(np.abs(t) ** 0.6 - 0.62) * (0.011 if not toy else 0.008) * smooth(1.09, 1.0, P[:, 1]) + (noise(P, 0.02, 14) * 0.0022 if real else 0)
    hide.bump(mirrored(creases))

    # forearms: a white box with a tan cross plate on it and circuits either side
    M = frame(J.fore, (0, 0, 1))
    mid = mix(b_, w, 0.56)
    fb = box(mid, (0.107, 0.105, 0.111), 0.042, M)
    loc = lambda P: (P - mid) @ M
    fa = part('forearms', 'paint', 'white', 2400, 'foreL', fb, both=True)
    ib = lambda P: np.abs(loc(P)[:, 0]) - 0.026 - 0.085 * np.abs(loc(P)[:, 1] / 0.105) ** 3.2
    tc = part('forearm plates', 'paint', 'tan', 2000, 'foreL', fb.grow(0.0085).within(region(lambda P: np.maximum(ib(P), -fb.f(P) - 0.01))), both=True, cell=0.0042)
    def step(P):
        q = loc(P)
        x, y = np.abs(q[:, 0]), q[:, 1] * np.sign(q[:, 2] + 1e-6)
        lim = np.where(y > 0.03, 0.09, np.where(y > -0.02, 0.074, 0.088))
        return np.max([lim - x, np.abs(q[:, 1]) - 0.07], 0)
    pc2 = part('forearm panels', 'paint', 'light grey', 1800, 'foreL', fb.grow(0.0055).within(region(lambda P: np.maximum(step(P), -fb.f(P) - 0.01))), both=True, cell=0.0042)
    cu = part('glove cuffs', 'rubber', 'dark', 900, 'foreL', cyl(w - J.fore * 0.018, w + J.fore * 0.03, 0.08, 0.008), both=True)
    for q in (fa, tc, pc2, cu):
        q.skin = lambda P: {'foreL': np.where(P[:, 0] > 0, 1.0, 0.0), 'foreR': np.where(P[:, 0] > 0, 0.0, 1.0)}
    gl = part('gloves', 'rubber', 'dark', 5200, lambda P: {'handL': np.where(P[:, 0] > 0, 1.0, 0.0), 'handR': np.where(P[:, 0] > 0, 0.0, 1.0)}, cell=0.0042)
    put(gl, hand(J, 1.85, 0.03, fingers=4 if real else 3, fat=1.28 if real else 1.62, spread=0.0205 if real else 0.0268, melt=0.004))

    hammer(B, how)
    extra = dict(height=1.49, face=(1.262, 1.6), hold=0.30, long=0.72, tool='hammer')
    return J, B.parts, extra


def hammer(B, how):
    """The power hammer he carries across him: handle up y from 0, the head along x."""
    real, ink = how == 'real', how == 'ink'
    part = B.part
    t = 'tool'
    pm = part('tool end', 'paint', 'white', 900, t, box((0, 0.095, 0), (0.033, 0.095, 0.019), 0.012))
    pm.cut(cyl((0, 0.035, -0.1), (0, 0.035, 0.1), 0.0095), 0.001)
    pm.cut(cyl((0, 0.075, -0.1), (0, 0.075, 0.1), 0.0075), 0.001)
    gp = part('tool grip', 'rubber', 'red', 1500, t, cyl((0, 0.185, 0), (0, 0.42, 0), 0.0305, 0.006))
    gp.bump(lambda P: -(np.abs(np.sin(P[:, 1] * 130)) ** 0.5 - 0.7) * 0.0035 * (np.abs(P[:, 1] - 0.3) < 0.1))
    part('tool collar', 'metal', 'grey', 900, t, cyl((0, 0.415, 0), (0, 0.515, 0), 0.041, 0.007), cyl((0, 0.51, 0), (0, 0.6, 0), 0.034, 0.004))
    y = 0.63
    hd = part('tool head', 'paint', 'white', 1700, t, cyl((-0.235, y, 0), (0.125, y, 0), 0.0735, 0.009))
    hd.bump(lambda P: 0.0035 * (np.exp(-(((P[:, 0] - 0.07) / 0.004) ** 2)) + np.exp(-(((P[:, 0] + 0.18) / 0.004) ** 2))))
    part('tool face', 'metal', 'dark grey', 1100, t, cyl((0.12, y, 0), (0.185, y, 0), 0.079, 0.007, 0.07), cyl((-0.25, y, 0), (-0.225, y, 0), 0.066, 0.006))
    f = cyl((-0.235, y, 0), (0.125, y, 0), 0.0735, 0.009)
    marks = part('tool marks', 'paint', 'red', 900, t, cell=0.0036)
    for s in (1, -1):
        for x0, x1, y0, y1 in ((-0.075, 0.035, -0.012, 0.034), (-0.165, -0.115, -0.045, 0.005)):
            marks.add(region(lambda P, s=s, b=(x0, x1, y0, y1): smax([f.f(P) - 0.004, -f.f(P) - 0.008, b[0] - P[:, 0], P[:, 0] - b[1], b[2] - P[:, 1] + y, P[:, 1] - y - b[3], -P[:, 2] * s], 0), V(x0, y + y0, -0.1), V(x1, y + y1, 0.1)))
    tb = B.hard('tool bolts', 'metal', 'steel', t)
    for x in (-0.205, 0.095):
        for dy in (0.036, -0.036):
            for s in (1, -1):
                q = V(0, dy, s * math.sqrt(0.0735**2 - dy**2))
                tb.disc(V(x, y, 0) + q * 0.9, V(x, y, 0) + q * 1.1, 0.0095, 0.003, sides=12)
