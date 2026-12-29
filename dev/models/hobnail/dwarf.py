# The Hobnail dwarf: a barrel in a quilted cobalt suit under a kettle hat with one big lamp. His beard is his air supply:
# copper hose, plaited, with brass ferrules. He carries his house on his back and has nails under his boots.
# Our own design; the skeleton and the way of building are those of ../dwarves (body.py, engine.py).
import math
import os
import sys

import numpy as np

import rigged  # noqa: F401  (the colours, and the way to ../dwarves)
from body import Bench, Joints, hand, legs, mirrored, put, upper  # noqa: E402
from engine import F, V, Part, Shape, box, cap, cyl, ell, half, lay, mir, mix, noise, region, rigid, slab, smax, smooth, spline, tube, turn, unit  # noqa: E402
from face import face  # noqa: E402
from solid import INK, Solid  # noqa: E402


def joints():
    return Joints(hips=(0, 0.5, 0), waist=(0, 0.6, 0), neck=(0, 0.97, 0), beard=(0, 0.985, 0.25), beardB=(0, 0.76, 0.33), shoulder=(0.335, 0.875, -0.01), elbow=(0.475, 0.66, -0.01),
                  wrist=(0.545, 0.455, 0.03), reach=(0.105, 0.032), hip=(0.145, 0.5, 0), knee=(0.185, 0.31, 0.02), ankle=(0.195, 0.13, 0))


def plait(at):
    """Three hoses over and under each other down the line at(k): rows of x, y, z for each."""
    out = []
    for n in range(3):
        rows = []
        for k in np.linspace(0, 1, 46):
            a = k * 4.6 * math.pi + n * math.tau / 3
            c, w = at(k)
            rows.append([c[0] + math.sin(a) * w, c[1], c[2] + math.sin(2 * a) * w * 0.42])
        out.append(np.array(rows))
    return out


def make():
    J = joints()
    B = Bench(J, INK, 0.005)
    part = B.part
    arm, leg = upper(J, 0.1, 0.29), legs(J, 0.055)

    def tray(name, mat, colour, skin):
        s = Solid(name, mat, INK.get(colour, colour), rigid(skin) if isinstance(skin, str) else skin)
        B.parts.append(s)
        return s

    def beard(P):
        a = smooth(0, 0.1, J.beard[1] - P[:, 1])
        b = smooth(-0.09, 0.09, J.beardB[1] - P[:, 1]) * a
        return {'head': 1 - a, 'beardA': a - b, 'beardB': b}

    left = lambda n: (lambda P: {n + 'L': np.where(P[:, 0] > 0, 1.0, 0.0), n + 'R': np.where(P[:, 0] > 0, 0.0, 1.0)})

    # ================================================================ the kettle hat
    hat = tray('hat', 'paint', 'cream', 'head')
    y = 1.235
    hat.lathe([[0.2, y - 0.03], [0.375, y - 0.055], [0.392, y - 0.052], [0.392, y - 0.04], [0.262, y + 0.012], [0.246, y + 0.05], [0.226, y + 0.112], [0.174, y + 0.166], [0.09, y + 0.194], [0, y + 0.2]], (0, 0, -0.005), sides=44, soft=46)
    tray('hat band', 'leather', 'glove', 'head').lathe([[0.258, y + 0.012], [0.264, y + 0.016], [0.259, y + 0.05], [0.25, y + 0.052]], (0, 0, -0.005), sides=40)
    tray('hat edge', 'metal', 'brass', 'head').hoop((0, y - 0.046, -0.005), (0, 1, 0), 0.392, 0.0105, 48, 8)
    comb_ = tray('hat comb', 'metal', 'brass', 'head')
    ridge = [[0, y + 0.075 + 0.142 * math.sin(a), -0.005 + 0.236 * math.cos(a)] for a in np.linspace(math.radians(42), math.radians(168), 14)]
    comb_.sweep([[*p, 0.024, 0.012] for p in ridge], [[1, -1], [1, 0.4], [0.5, 1], [-0.5, 1], [-1, 0.4], [-1, -1]], (1, 0, 0), curve=False)
    riv = tray('hat rivets', 'metal', 'dark copper', 'head')
    for a in range(0, 360, 30):
        if a in (0, 180):
            continue
        q = math.radians(a)
        riv.bolts([(math.sin(q) * 0.332, y - 0.012, -0.005 + math.cos(q) * 0.332)], (math.sin(q) * 0.36, 1, math.cos(q) * 0.36), 0.0115, 0.008)
    # the lamp
    lz, ly = 0.222, y + 0.098
    way = unit(V(0, -0.1, 1))
    tray('lamp house', 'metal', 'brass', 'head').lathe([[0.052, -0.06], [0.073, -0.02], [0.081, 0.03], [0.081, 0.052], [0.068, 0.052], [0.066, 0.036], [0, 0.034]], (0, ly, lz), way, 26, hint=(0, 1, 0))
    tray('lamp', 'light', 'glow', 'head').lathe([[0.066, 0.036], [0.052, 0.052], [0.028, 0.061], [0, 0.064]], (0, ly, lz), way, 22, hint=(0, 1, 0), soft=80)
    cg = tray('lamp cage', 'metal', 'dark iron', 'head')
    for a in (0, 90):
        q = turn(0, 0, a) @ V(1, 0, 0)
        cg.sweep([[*(V(0, ly, lz) + way * 0.05 + q * s * 0.074 + way * 0.022 * (1 - s * s)), 0.0055] for s in np.linspace(-1, 1, 7)], None, (0, 1, 0) if a == 0 else (1, 0, 0), 6, curve=False)

    # ================================================================ the jar his head is in
    ring_ = lambda r0, r1, y0, y1, e=0.006: [[r0, y0], [r1 - e, y0], [r1, y0 + e], [r1, y1 - e], [r1 - e, y1], [r0, y1]]
    tray('glass', 'glass', '#ffffff', 'head').lathe([[0.213, 1.03], [0.219, 1.12], [0.213, 1.215]], (0, 0, 0), sides=26, span=(-72, 72))
    hood = part('hood', 'cloth', 'cobalt', 2400, 'head', region(lambda P: smax([np.hypot(P[:, 0], P[:, 2]) - 0.232, 0.19 - np.hypot(P[:, 0], P[:, 2]), np.abs(P[:, 1] - 1.1) - 0.12, P[:, 2] - 0.075], 0, 0.02), V(-0.26, 0.95, -0.26), V(0.26, 1.24, 0.1)))
    hood.bump(lambda P: -(np.abs(np.sin(np.arctan2(P[:, 0], -P[:, 2]) * 5.5)) ** 0.6 - 0.62) * 0.012)
    part('lining', 'lining', 'deep cobalt', 500, 'head', region(lambda P: smax([np.hypot(P[:, 0], P[:, 2]) - 0.19, 0.18 - np.hypot(P[:, 0], P[:, 2]), np.abs(P[:, 1] - 1.12) - 0.13, P[:, 2] - 0.06], 0), V(-0.2, 0.98, -0.2), V(0.2, 1.25, 0.08)), cell=0.008)
    fr = tray('jar frame', 'metal', 'brass', 'head')
    fr.lathe(ring_(0.2, 0.236, 0.985, 1.04), sides=40)
    fr.lathe(ring_(0.2, 0.23, 1.188, 1.215), sides=26, span=(-80, 80))
    for s in (1, -1):
        a = math.radians(74)
        fr.block((s * math.sin(a) * 0.222, 1.115, math.cos(a) * 0.222), (0.017, 0.095, 0.014), 0.006, turn(0, s * 74, 0))
    tray('neck ring', 'metal', 'iron', 'chest').lathe(ring_(0.17, 0.25, 0.945, 0.983, 0.01), sides=36)
    k = 1.42
    colours = dict(skin='#d08d5e', beard='#c45a1e', tache='#d96a24', band='#6b3a1e', rivet='#f0b43c', eye='#fbfbf8')
    B.parts += [p for p in face(k, (0, 1.142 - 0.122 * k, -0.02), 'solid', 0.0056, 1.35, 4200, colours, region(lambda P: np.hypot(P[:, 0], P[:, 2]) - 0.205, V(-0.21, 0.9, -0.21), V(0.21, 1.3, 0.21))) if p.name in ('face skin', 'face', 'eyes', 'brows', 'moustache')]
    for p in B.parts:
        if p.name == 'moustache':  # it may not come through the glass
            p.keep(region(lambda P: np.maximum(np.hypot(P[:, 0], P[:, 2]) - 0.206, 1.0 - P[:, 1]), V(-0.21, 1.0, -0.21), V(0.21, 1.3, 0.21)))

    # ================================================================ the beard: a valve block, a moustache of pipe, plaits of hose
    vb = tray('valve block', 'metal', 'brass', 'head')
    vb.tub([[0.955, 0.07, 0.034, 0.02], [0.968, 0.082, 0.042, 0.026], [1.02, 0.086, 0.044, 0.026], [1.036, 0.074, 0.034, 0.02]], at=(0, 0, 0.243))
    dk = tray('valve dark', 'metal', 'dark iron', 'head')
    for i in (-1, 0, 1):
        dk.block((i * 0.03, 0.997, 0.286), (0.0095, 0.021, 0.005), 0.003)
    mo = tray('pipe moustache', 'metal', 'copper', 'head')
    rows = np.array([[0.05, 1.015, 0.262, 0.03], [0.1, 1.008, 0.262, 0.031], [0.158, 0.978, 0.24, 0.029], [0.205, 0.965, 0.198, 0.024], [0.238, 0.99, 0.162, 0.019], [0.246, 1.03, 0.15, 0.015]])
    S = spline(rows, 6)
    S[:, 3] *= 1 + 0.085 * np.cos(np.arange(len(S)) * math.pi)
    mo.sweep(S, None, (0, 1, 0), 12, True, curve=False)
    tray('moustache ends', 'metal', 'brass', 'head').ball((0.247, 1.04, 0.149), 0.0205, 12, 6, True)
    # in the middle a fat plait down to the belt, at both sides a single hose
    mid = lambda k_: (V(0, 0.965 - 0.415 * k_, 0.262 + 0.075 * math.sin(min(k_ * 1.5, 1) * math.pi / 2) - 0.022 * k_), 0.05 * (1 - 0.32 * k_))
    hose = tray('beard hose', 'metal', 'copper', beard)
    for n, r in enumerate(plait(mid)):
        S = np.column_stack([r, np.linspace(0.0335, 0.025, len(r))])
        S = spline(S, 2)
        S[:, 3] *= 1 + 0.07 * np.cos(np.arange(len(S)) * math.pi)
        hose.sweep(S, None, (1, 0, 0), 10, curve=False, colour=('copper', 'dark copper', 'copper')[n])
    for s, col in ((1, 'dark copper'), (-1, 'dark copper')):
        rows = np.array([[0.082, 0.985, 0.243, 0.027], [0.108, 0.9, 0.28, 0.0265], [0.122, 0.81, 0.302, 0.025], [0.116, 0.73, 0.304, 0.0225]])
        S = spline(rows * [s, 1, 1, 1], 9)
        S[:, 3] *= 1 + 0.08 * np.cos(np.arange(len(S)) * math.pi)
        hose.sweep(S, None, (1, 0, 0), 10, curve=False, colour=col)
    fe = tray('ferrules', 'metal', 'brass', beard)
    fe.lathe([[0.05, -0.028], [0.06, -0.022], [0.06, 0.022], [0.05, 0.028]], (0, 0.945, 0.268), (0, 1, 0.12), 20)
    fe.lathe([[0.012, -0.05], [0.036, -0.045], [0.041, -0.03], [0.055, -0.024], [0.055, 0.024], [0.046, 0.03]], mid(0.985)[0], (0, 1, 0.1), 20)
    fe.lathe([[0, -0.036], [0.02, -0.036], [0.03, -0.022], [0.033, 0.02], [0.027, 0.026]], (0.116, 0.725, 0.304), (0.02, 1, 0.02), 14, True)
    fe.lathe([[0.034, -0.014], [0.034, 0.014]], (0.117, 0.86, 0.292), (0.14, 1, -0.24), 14, True)

    # ================================================================ body: a quilted barrel
    core = Part('x', 'x')
    core.add(tube([[0, 1.0, -0.015, 0.17, 0.15], [0, 0.93, -0.012, 0.275, 0.19], [0, 0.8, 0.0, 0.312, 0.222], [0, 0.65, 0.012, 0.318, 0.24], [0, 0.52, 0.006, 0.275, 0.215]], 6))
    bo = part('body', 'cloth', 'cobalt', 4200, arm, core.shape())
    bo.bump(lambda P: -(np.abs(np.sin((P[:, 1] + 0.02 * np.cos(np.arctan2(P[:, 0], P[:, 2]) * 2)) / 0.074 * math.pi)) ** 0.62 - 0.62) * 0.017)
    bo.cut(slab(1, 0, 0.475), 0.01)
    bo.cut(slab(1, 0.965, 2), 0.01)
    skin_ = lambda t, *more: region(lambda P: smax([core.f(P) - t, -core.f(P) - 0.012, *[m(P) for m in more]], 0), V(-0.42, 0.42, -0.32), V(0.42, 1.05, 0.34))
    strap = tube([[0.165, 1.01, 0, 0.036], [0.172, 0.86, 0, 0.034], [0.2, 0.7, 0, 0.034], [0.225, 0.56, 0, 0.034]], 5)
    part('harness', 'leather', 'glove', 2000, 'chest', skin_(0.024, lambda P: strap.f(P * V(1, 1, 0))), both=True)
    sb = lay(core.f, [[0.176, 0.835, 0.4]], (0, 0, 1), 0.024)[0]
    bk = tray('harness buckles', 'metal', 'brass', 'chest')
    bk.rim(sb + V(0, 0, 0.004), (0.045, 0.034, 0.009), 0.013, 0.01, turn(-8, 14, 0), True)
    part('belt', 'leather', 'dark copper', 1900, 'hips', skin_(0.034, lambda P: np.abs(P[:, 1] - 0.56) - 0.046))
    part('belt edges', 'metal', 'brass', 1700, 'hips', skin_(0.04, lambda P: np.abs(np.abs(P[:, 1] - 0.56) - 0.043) - 0.0075), cell=0.0044)
    bz = float(lay(core.f, [[0, 0.56, 0.5]], (0, 0, 1), 0.034)[0][2])
    bu = tray('buckle', 'metal', 'brass', 'hips')
    bu.shape([[0.078, 0.052], [-0.078, 0.052], [-0.092, 0.0], [-0.055, -0.06], [0.055, -0.06], [0.092, 0.0]], (0, 0.56, bz + 0.004), 0.013, 0.004)
    mt = tray('buckle mark', 'paint', 'deep cobalt', 'hips')  # three peaks
    mt.shape([[0.066, -0.034], [0.03, 0.02], [0.016, 0.0], [0, 0.036], [-0.016, 0.0], [-0.03, 0.02], [-0.066, -0.034]], (0, 0.557, bz + 0.0165), 0.004, 0.0015)
    po = tray('pouches', 'leather', 'glove', 'hips')
    pf = tray('pouch flaps', 'leather', 'dark copper', 'hips')
    for x, zz, w, deg in ((0.215, 0.195, 0.055, 38), (0.3, 0.06, 0.05, 78), (0.285, -0.1, 0.055, 112)):
        c = lay(core.f, [[x, 0.525, zz]], unit(V(math.sin(math.radians(deg)), 0, math.cos(math.radians(deg)))), 0.05)[0]
        R = turn(0, deg, 0)
        po.block(c, (w, 0.056, 0.034), 0.016, R, True)
        pf.block(c + R @ V(0, 0.032, 0.007), (w + 0.006, 0.03, 0.036), 0.012, R, True)
        bk.disc(c + R @ V(0, 0.018, 0.04), c + R @ V(0, 0.018, 0.049), 0.0085, 0.002, True, sides=10)
    # a box with a dial on his right breast, and a whistle... no: a square of felt patched on by hand
    pt = lay(core.f, [[-0.262, 0.79, 0.4]], (0, 0, 1), 0.0)[0]
    pa = part('patch', 'cloth', 'mustard', 500, 'chest', skin_(0.02, box((-0.262, 0.7, 0.2), (0.05, 0.045, 0.3), 0.01, turn(0, 0, 9)).f), cell=0.0044)
    dl = lay(core.f, [[0.0, 0.0, 0.0]], (0, 0, 1), 0) if False else None  # noqa: F841

    # ================================================================ arms
    a, b_, w = J.shoulder, J.elbow, J.wrist
    ua, uf = unit(b_ - a), J.fore
    slv = tube([[*(a + V(-0.07, 0.01, 0)), 0.11], [*a, 0.118], [*mix(a, b_, 0.5), 0.11], [*b_, 0.1], [*mix(b_, w, 0.5), 0.094], [*w, 0.076]], 6)
    sl = part('sleeves', 'cloth', 'cobalt', 4000, arm, slv, both=True, cell=0.0055)

    def quilt(P):
        t = np.where((P - b_) @ unit(ua + uf) < 0, (P - a) @ ua, float((b_ - a) @ ua) + (P - b_) @ uf)
        return -(np.abs(np.sin(t / 0.068 * math.pi)) ** 0.62 - 0.62) * 0.014

    sl.bump(mirrored(quilt))
    pc = a + V(0.055, 0.012, 0)
    dome = ell(pc, (0.142, 0.128, 0.152), turn(0, 0, 18))
    dn = unit(V(-0.42, -1, 0))
    face_ = lambda P: (P - pc - V(0.01, -0.02, 0)) @ dn
    sh = part('shoulder caps', 'paint', 'cream', 1700, 'armL', dome.within(region(lambda P: smax([face_(P), -dome.f(P) - 0.012], 0))), both=True)
    se = part('shoulder edges', 'metal', 'brass', 1400, 'armL', dome.grow(0.006).within(region(lambda P: smax([np.abs(face_(P)) - 0.0085, -dome.f(P) - 0.012], 0))), both=True, cell=0.0044)
    sm = part('shoulder marks', 'paint', 'copper', 900, 'armL', dome.grow(0.004).within(region(lambda P: smax([np.abs(P[:, 2]) - 0.027, face_(P) + 0.01, -dome.f(P) - 0.01], 0))), both=True, cell=0.0044)
    for q in (sh, se, sm):
        q.skin = left('arm')
    cf = part('cuffs', 'leather', 'glove', 1500, 'foreL', cyl(w - uf * 0.1, w + uf * 0.012, 0.083, 0.012, 0.098), both=True)
    ce = part('cuff bands', 'metal', 'brass', 900, 'foreL', cyl(w - uf * 0.07, w - uf * 0.045, 0.094, 0.005, 0.0965), both=True, cell=0.0044)
    for q in (cf, ce):
        q.skin = left('fore')
    gl = part('gloves', 'leather', 'dark copper', 4600, left('hand'), cell=0.0042)
    put(gl, hand(J, 1.72, 0.026, fingers=4, fat=1.36, spread=0.0212, melt=0.004))

    # ================================================================ legs and boots
    limb = tube([[0.135, 0.545, 0, 0.118, 0.13], [0.148, 0.47, 0.005, 0.145, 0.155], [0.172, 0.37, 0.014, 0.147, 0.156], [0.187, 0.27, 0.014, 0.136, 0.142], [0.194, 0.17, 0.004, 0.115, 0.12]], 7)
    lg = part('trousers', 'cloth', 'deep cobalt', 4600, leg, limb, both=True, cell=0.0055)
    lg.add(ell((0, 0.52, 0.0), (0.225, 0.075, 0.17)), 0.03)
    lg.bump(lambda P: -(np.abs(np.sin((P[:, 1] + 0.12 * (np.abs(P[:, 0]) - 0.18)) / 0.066 * math.pi)) ** 0.62 - 0.62) * 0.016)
    lg.cut(slab(1, 0, 0.13))
    kn = ell((0.19, 0.322, 0.1), (0.092, 0.09, 0.09))
    part('knee caps', 'paint', 'cream', 1200, leg, kn.within(region(lambda P: smax([0.1 - P[:, 2], -kn.f(P) - 0.02], 0))), both=True)
    part('knee straps', 'leather', 'glove', 1500, leg, region(lambda P: smax([limb.f(np.abs(P) * V(1, 1, 0) + P * V(0, 0, 1)) - 0.012, -limb.f(np.abs(P) * V(1, 1, 0) + P * V(0, 0, 1)) - 0.01, np.abs(P[:, 1] - 0.318) - 0.016, 0.02 - np.abs(P[:, 0])], 0), V(-0.4, 0.28, -0.2), V(0.4, 0.36, 0.2)))
    yaw = turn(0, 17, 0)
    at = J.ankle * V(1, 0, 1)
    ft = tube([[0, 0.1, -0.1, 0.078, 0.078], [0, 0.105, -0.02, 0.105, 0.1], [0, 0.1, 0.075, 0.12, 0.093], [0, 0.09, 0.165, 0.122, 0.078], [0, 0.08, 0.225, 0.1, 0.06]], 6)
    bt = part('boots', 'leather', 'glove', 3600, leg, both=True)
    bt.add(mir(ft.moved(at, yaw)))
    bt.add(mir(cyl(at + V(0, 0.09, 0), at + V(0, 0.225, 0), 0.115, 0.012, 0.13)), 0.03)
    bt.cut(slab(1, -1, 0.045), 0.0)
    part('boot tops', 'cloth', 'bone', 1500, leg, mir(cyl(at + V(0, 0.195, 0), at + V(0, 0.245, 0), 0.142, 0.02))).bump(lambda P: noise(P, 0.022, 3) * 0.008)
    tc = lambda t: region(lambda P: smax([ft.f(P) - t, -ft.f(P) - 0.01, 0.118 + (P[:, 1] - 0.06) * 0.3 - P[:, 2], 0.045 - P[:, 1]], 0), V(-0.2, 0, 0.05), V(0.2, 0.2, 0.33))
    part('toe caps', 'metal', 'copper', 1300, leg, tc(0.01).moved(at, yaw), both=True)
    ol = region(lambda P: smax([ft.f(np.stack([P[:, 0], P[:, 1] * 0 + 0.09, P[:, 2]], 1)) - 0.02, np.abs(P[:, 1] - 0.032) - 0.021], 0), V(-0.18, 0, -0.22), V(0.18, 0.06, 0.34))
    part('soles', 'rubber', 'dark iron', 1500, leg, ol.moved(at, yaw), both=True)
    nl = tray('hobnails', 'metal', 'brass', leg)  # what the game is called after
    for z in (-0.13, -0.06, 0.03, 0.1, 0.17, 0.235):
        for x in ((-0.055, 0.055) if z in (-0.13, 0.235) else (-0.085, 0, 0.085)):
            nl.bolts([at + yaw @ V(x, 0.011, z)], (0, -1, 0), 0.016, 0.011, True, sides=6)
    ed = [at + yaw @ V(math.sin(q) * 0.137, 0.033, 0.06 + math.cos(q) * 0.0) for q in ()]  # noqa: F841

    # ================================================================ the house on his back
    fm = tray('pack frame', 'metal', 'pale steel', 'chest')
    for s in (1, -1):
        fm.pipe([[s * 0.21, 0.56, -0.29], [s * 0.225, 0.8, -0.3], [s * 0.225, 1.12, -0.3], [s * 0.2, 1.2, -0.29]], 0.0145, 8)
    for yy in (0.6, 1.17):
        fm.bar((-0.22, yy, -0.3), (0.22, yy, -0.3), 0.0125, sides=8)
    pk = part('pack', 'cloth', 'mustard', 3000, 'chest', box((0, 0.84, -0.385), (0.205, 0.2, 0.115), 0.07))
    pk.bump(lambda P: noise(P, (0.09, 0.05, 0.09), 4) * 0.013)
    part('pack lid', 'leather', 'glove', 1300, 'chest', box((0, 1.0, -0.39), (0.213, 0.06, 0.125), 0.05))
    ps = tray('pack straps', 'leather', 'dark copper', 'chest')
    for x in (0.1, -0.1):
        ps.sweep([[x, 1.05, -0.3, 0.021, 0.006], [x, 1.068, -0.4, 0.021, 0.006], [x, 1.02, -0.515, 0.021, 0.006], [x, 0.86, -0.511, 0.021, 0.006], [x, 0.7, -0.505, 0.021, 0.006]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], (1, 0, 0), seg=4)
        bk.rim((x, 0.9, -0.518), (0.03, 0.024, 0.006), 0.009, 0.006, turn(0, 180, 0))
    roll = tray('bedroll', 'cloth', 'coral', 'chest')
    R0 = 0.088
    roll.lathe([[0.0, -0.25], [0.02, -0.262], [0.05, -0.252], [R0 - 0.012, -0.258], [R0, -0.24], [R0, 0.24], [R0 - 0.012, 0.258], [0.05, 0.252], [0.02, 0.262], [0, 0.25]], (0, 1.13, -0.4), (1, 0, 0), 20, soft=50)
    rs = tray('bedroll straps', 'leather', 'dark copper', 'chest')
    for x in (0.13, -0.13):
        rs.lathe([[R0, -0.017], [R0 + 0.007, -0.017], [R0 + 0.007, 0.017], [R0, 0.017]], (x, 1.13, -0.4), (1, 0, 0), 20)
    # air on the left, a coil of line on the right, a lantern and a pan
    ab = tray('air flask', 'paint', 'cream', 'chest')
    ab.lathe([[0, 0], [0.04, 0.004], [0.056, 0.022], [0.056, 0.24], [0.044, 0.272], [0.022, 0.288], [0.022, 0.31], [0, 0.31]], (0.27, 0.68, -0.36), (0, 1, 0), 18)
    bk.lathe([[0.058, 0], [0.062, 0.003], [0.062, 0.021], [0.058, 0.024]], (0.27, 0.74, -0.36), sides=18)
    bk.lathe([[0.058, 0], [0.062, 0.003], [0.062, 0.021], [0.058, 0.024]], (0.27, 0.86, -0.36), sides=18)
    bk.lathe([[0.0, 0], [0.018, 0], [0.018, 0.03], [0.03, 0.034], [0.03, 0.044], [0, 0.044]], (0.27, 0.985, -0.36), sides=10)
    co = tray('coil of line', 'cloth', 'bone', 'chest')
    for i in range(4):
        co.hoop((-0.256 - i * 0.022, 0.81, -0.37), (1, 0.02 * (i - 2), 0.03 * (i % 2)), 0.1 - 0.004 * (i % 2), 0.0125, 24, 6)
    rs.block((-0.29, 0.895, -0.37), (0.052, 0.012, 0.02), 0.006)
    ln = tray('lantern', 'metal', 'dark iron', 'chest')
    lc = V(-0.12, 0.6, -0.53)
    ln.lathe([[0, 0], [0.042, 0], [0.042, 0.018], [0.034, 0.022]], lc, sides=12)
    ln.lathe([[0.036, 0], [0.042, 0.006], [0.028, 0.03], [0.01, 0.036], [0, 0.036]], lc + V(0, 0.082, 0), sides=12)
    ln.hoop(lc + V(0, 0.128, 0), (0, 0, 1), 0.017, 0.004, 12, 5)
    for q in range(4):
        d = turn(0, 45 + q * 90, 0) @ V(0.036, 0, 0)
        ln.bar(lc + d + V(0, 0.015, 0), lc + d + V(0, 0.087, 0), 0.0045, 0, 5)
    tray('lantern light', 'light', 'ember', 'chest').lathe([[0.028, 0.02], [0.031, 0.05], [0.028, 0.084]], lc, sides=10, soft=80)
    pn = tray('pan', 'metal', 'iron', 'chest')
    pn.lathe([[0, 0], [0.062, 0], [0.078, 0.026], [0.073, 0.026], [0.058, 0.006], [0, 0.006]], (0.105, 0.63, -0.512), (0, 0.05, -1), 20, hint=(0, 1, 0))
    pn.sweep([[0.105, 0.7, -0.526, 0.011, 0.005], [0.105, 0.84, -0.53, 0.009, 0.005]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], (1, 0, 0), curve=False)
    # a pennant on a whip aerial, so that he can be found in a landscape of any size
    tray('aerial', 'metal', 'dark iron', 'chest').pipe([[0.2, 1.1, -0.31], [0.205, 1.5, -0.33], [0.2, 1.86, -0.4]], 0.0065, 6)
    fl = tray('pennant', 'cloth', 'signal', 'chest')
    fl.blade([[0, 0.055], [-0.17, 0.018], [-0.19, 0.0], [-0.17, -0.02], [0, -0.055]], (0.2, 1.79, -0.385), 0.004, 0.006, turn(0, 78, 0))

    linegun(tray)
    return J, B.parts, dict(height=1.44, face=(1.14, 1.2), hold=0.07, long=0.42, tool='line')


def linegun(tray):
    """What gets him up a leg as high as a church: a drum of line and a hook that is shot. The hand is round y 0 to 0.14, the muzzle points along -x."""
    t = 'tool'
    g = tray('tool grip', 'rubber', 'dark iron', t)
    g.sweep([[0.012, 0.0, 0, 0.026, 0.02], [0.004, 0.07, 0, 0.024, 0.019], [-0.004, 0.14, 0, 0.026, 0.02]], None, (1, 0, 0), 12)
    b = tray('tool body', 'paint', 'cream', t)
    b.block((-0.045, 0.185, 0), (0.12, 0.04, 0.034), 0.014)
    m = tray('tool metal', 'metal', 'brass', t)
    m.bar((-0.16, 0.19, 0), (-0.3, 0.19, 0), 0.027, 0.005, 16, rb=0.031)
    m.bar((-0.3, 0.19, 0), (-0.318, 0.19, 0), 0.037, 0.004, 16)
    m.bar((0.0, 0.245, -0.045), (0.0, 0.245, 0.045), 0.058, 0.006, 20)
    r = tray('tool line', 'cloth', 'bone', t)
    r.bar((0.0, 0.245, -0.036), (0.0, 0.245, 0.036), 0.0605, 0.002, 20)
    h = tray('tool hook', 'metal', 'signal', t)
    h.bar((-0.31, 0.19, 0), (-0.36, 0.19, 0), 0.014, 0.003, 10)
    h.lathe([[0, 0], [0.018, 0], [0.018, 0.02], [0, 0.055]], (-0.36, 0.19, 0), (-1, 0, 0), 10)
    for q in range(3):
        R = turn(q * 120, 0, 0)
        h.sweep([[*(V(-0.35, 0.19, 0) + R @ V(x, y, 0)), 0.0075] for x, y in ((0.0, 0.01), (-0.01, 0.04), (0.02, 0.066), (0.055, 0.06))], None, R @ V(0, 0, 1), 6, seg=4)
    k = tray('tool crank', 'metal', 'dark iron', t)
    k.bar((0, 0.245, 0.045), (0, 0.245, 0.062), 0.012, 0.002, 10)
    k.sweep([[0, 0.245, 0.06, 0.008, 0.004], [0.05, 0.275, 0.06, 0.007, 0.004]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], (0, 1, 0), curve=False)
    k.bar((0.05, 0.275, 0.058), (0.05, 0.275, 0.095), 0.01, 0.002, 8)
