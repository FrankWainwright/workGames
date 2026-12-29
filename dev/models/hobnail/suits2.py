# Three more proposals, each out of one family of the machines he lives among:
#   D  shell armour: a low steel carapace, forearms like drums, crawler tracks for boots, a beard of belt links
#   E  a digger one can wear: roll cage, excavator beams along arms and legs, real rams, grabs, a counterweight
#   F  the truck: a cab for a helmet, a radiator for a beard, tyre treads, a camper box on his back
import math

import numpy as np

from body import hand, legs, mirrored, upper  # noqa: F401
from engine import F, V, Part, cap, cyl, ell, lay, mir, mix, region, rigid, slab, smax, smooth, spline, tube, turn, unit  # noqa: F401
from rigged import about
from solid import INK
from suits import Suit, X, Y, Z, oct_, shell_of

INK.update({'crab': '#5f7b92', 'crab pale': '#93adc0', 'crab dark': '#3a4d5e', 'stencil': '#f2efe2', 'belt': '#d2ab72', 'belt dark': '#a47c48', 'plant': '#f5b417', 'plant dark': '#c9860c', 'truck': '#2c8261', 'truck pale': '#79c3a0', 'truck dark': '#1b5542',
            'canvas': '#c9a878', 'ginger': '#e5661c', 'tyre': '#2a2b32'})
SEG = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g'}


def digits(tray, text, c, high, R=None, both=False, thick=0.0015, bold=0.19):
    """Stencilled numerals, cut out of thin plate. They read the right way round on both sides."""
    R = np.eye(3) if R is None else R
    h, w, b = high / 2, high * 0.27, high * bold / 2
    bars = dict(a=(0, h - b, w, b), g=(0, 0, w * 0.8, b), d=(0, -h + b, w, b), f=(-w + b, h / 2, b, h / 2 - b * 0.6), b=(w - b, h / 2, b, h / 2 - b * 0.6), e=(-w + b, -h / 2, b, h / 2 - b * 0.6), c=(w - b, -h / 2, b, h / 2 - b * 0.6))
    for s in ((1, -1) if both else (1,)):
        m = np.diag([s, 1.0, 1.0])
        W = m @ R @ m
        for i, t in enumerate(text):
            x = (i - (len(text) - 1) / 2) * high * 0.72
            for q in SEG[t]:
                u, v, hw, hh = bars[q]
                tray.cube(np.asarray(c, float) * [s, 1, 1] + W @ V(x + u, v, 0), (hw, hh, thick), W)


def ram(S, a, a_bone, b, b_bone, r, keep=0.62, barrel='gun', rod='pale steel', name='rams'):
    """A piston on both sides of him: the barrel hangs on one bone, the rod on the other."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    L = S.left
    t = S.tray(name + ' barrel', 'metal', barrel, L(a_bone))
    t.bar(a, a + d * keep, r, r * 0.2, 12, True)
    t.bar(a + d * (keep - 0.05), a + d * keep, r * 1.18, r * 0.2, 12, True)
    t.ball(a, r * 1.2, 10, 6, True)
    s = S.tray(name + ' rod', 'metal', rod, L(b_bone))
    s.bar(a + d * (keep * 0.55), b, r * 0.56, 0.001, 10, True)
    s.ball(b, r * 1.1, 10, 6, True)


def grab(S, colour, tip, big=1.0, thick=0.017):
    """Three steel fingers round what he holds."""
    J, left = S.J, S.left
    w, uf, pm, ac = J.wrist, J.fore, J.palm, J.across
    S.tray('claw palms', 'metal', 'gun', left('hand')).lathe([[0.0, 0.0], [0.066, 0.0], [0.074, 0.02], [0.058, 0.05], [0.0, 0.056]], w + uf * 0.012, uf, 8, True, hint=Z)
    cw, tp, pv = S.tray('claws', 'paint', colour, left('hand')), S.tray('claw tips', 'metal', tip, left('hand')), S.tray('claw pins', 'metal', 'pale steel', left('hand'))
    for o, sgn in ((-0.04, 1), (0.04, 1), (0.0, -1)):
        root = w + uf * 0.045 + ac * o * big - pm * sgn * 0.052
        M = np.column_stack([-pm * sgn, uf, ac])
        k = big
        cw.slab(np.array([[-0.018, -0.014], [0.022, -0.014], [0.052, 0.045], [0.04, 0.094], [0.018, 0.112], [0.002, 0.086], [0.014, 0.05]]) * k, -thick * k, thick * k, 'z', 0.005, True, at=root, rot=M)
        tp.slab(np.array([[0.04, 0.09], [0.018, 0.11], [-0.03, 0.146], [-0.04, 0.128], [0.004, 0.083]]) * k, -thick * k * 0.72, thick * k * 0.72, 'z', 0.004, True, at=root, rot=M)
        pv.bar(root - ac * thick * k * 1.5, root + ac * thick * k * 1.5, 0.014 * k, 0.003, 10, True)


def core_(rows):
    c = Part('x', 'x')
    c.add(tube(rows, 6))
    return c


def under(S, core, colour, pitch=0.036, deep=0.011, arm=0.0, leg=0.0):
    """What he wears under the plates: ribbed rubber from neck to ankle."""
    a, e, w, ua, uf = S.a, S.e, S.w, S.ua, S.uf
    bo = S.part('bellows', 'rubber', colour, 2600, S.arm, core.shape())
    bo.bump(lambda P: -(np.abs(np.sin(P[:, 1] / pitch * math.pi)) ** 0.7 - 0.6) * deep)
    bo.cut(slab(1, 0, 0.475), 0.01)
    bo.cut(slab(1, 0.965, 2), 0.01)
    slv = tube([[*(a + V(-0.06, 0.01, 0)), 0.1 + arm], [*a, 0.105 + arm], [*mix(a, e, 0.5), 0.09 + arm], [*e, 0.084 + arm], [*mix(e, w, 0.5), 0.084 + arm], [*w, 0.07 + arm]], 6)
    along = lambda P: np.where((P - e) @ unit(ua + uf) < 0, (P - e) @ ua, (P - e) @ uf)
    S.part('sleeves', 'rubber', colour, 2600, S.arm, slv, both=True, cell=0.0055).bump(mirrored(lambda P: -(np.abs(np.sin(along(P) / 0.028 * math.pi)) ** 0.7 - 0.6) * 0.01))
    limb = tube([[0.135, 0.535, 0, 0.105 + leg, 0.115 + leg], [0.15, 0.45, 0.005, 0.12 + leg, 0.13 + leg], [0.175, 0.35, 0.012, 0.112 + leg, 0.12 + leg], [0.19, 0.24, 0.01, 0.102 + leg, 0.107 + leg], [0.195, 0.13, 0.0, 0.1 + leg, 0.105 + leg]], 7)
    lg = S.part('trousers', 'rubber', colour, 3400, S.leg, limb, both=True, cell=0.0055)
    lg.add(ell((0, 0.52, 0.0), (0.21, 0.065, 0.16)), 0.03)
    lg.bump(lambda P: -(np.abs(np.sin(P[:, 1] / 0.031 * math.pi)) ** 0.7 - 0.6) * 0.01)
    lg.cut(slab(1, 0, 0.1))
    return slv, limb, along


# ===================================================================================== D: the shell
def suitD():
    S = Suit()
    J, part, tray, left = S.J, S.part, S.tray, S.left
    a, e, w, ua, uf = S.a, S.e, S.w, S.ua, S.uf
    core = core_([[0, 1.0, -0.01, 0.2, 0.17], [0, 0.93, -0.008, 0.28, 0.2], [0, 0.8, 0.0, 0.31, 0.22], [0, 0.65, 0.008, 0.29, 0.22], [0, 0.52, 0.004, 0.265, 0.2]])
    slv, limb, along = under(S, core, 'char')
    # ---------------------------------------------------------------- the carapace: head and shoulders under one lid
    cc = V(0, 1.055, -0.045)
    lid = ell(cc, (0.445, 0.33, 0.385))
    rim = lambda P: 1.045 + 0.17 * smooth(0.0, 0.3, P[:, 2]) * smooth(0.36, 0.17, np.abs(P[:, 0])) - P[:, 1]
    sh = part('carapace', 'paint', 'crab', 4600, 'chest', region(lambda P: smax([lid.f(P), -lid.f(P) - 0.03, rim(P)], 0, 0.006), V(-0.47, 0.98, -0.45), V(0.47, 1.42, 0.36)))
    sh.bump(lambda P: -0.005 * (np.exp(-(((np.abs(P[:, 0]) - 0.17 - 0.12 * (P[:, 2] + 0.05)) / 0.0042) ** 2)) + np.exp(-(((P[:, 2] - 0.03) / 0.0042) ** 2)) * (np.abs(P[:, 0]) < 0.17 + 0.12 * (P[:, 2] + 0.05)) + np.exp(-(((P[:, 2] + 0.12) / 0.0042) ** 2)) * (np.abs(P[:, 0]) > 0.15)))
    part('carapace edge', 'rubber', 'char', 2400, 'chest', region(lambda P: smax([lid.f(P) - 0.01, -lid.f(P) - 0.034, np.abs(rim(P) + 0.004) - 0.011], 0, 0.003), V(-0.47, 0.98, -0.45), V(0.47, 1.3, 0.36)), cell=0.0048)
    # eyes: two lamps in the lid, and a bar of small ones between
    lh = tray('lamp houses', 'metal', 'crab dark', 'chest')
    d = unit(V(0.45, 0.1, 1))
    c = V(0.232, 1.168, 0.232)
    lh.lathe([[0.04, -0.05], [0.064, -0.02], [0.068, 0.026], [0.056, 0.03], [0.054, 0.014], [0, 0.014]], c, d, 20, True, hint=Y)
    S.light('warning', 'chest').lathe([[0.054, 0.014], [0.036, 0.03], [0, 0.036]], c, d, 16, True, hint=Y, soft=80)
    st = tray('stencils', 'paint', 'stencil', 'chest')
    n = unit(V(0, 0.62, 1))
    top = V(0, 1.055 + 0.33 * 0.79, -0.045 + 0.385 * 0.613)
    R = np.column_stack([X, np.cross(n, X), n])
    digits(st, '68', top + n * 0.004, 0.085, R, thick=0.007)
    hatch = tray('hatch', 'paint', 'crab pale', 'chest')
    hatch.lathe([[0.108, -0.02], [0.114, 0.004], [0.104, 0.014], [0, 0.02]], (0, 1.375, -0.1), V(0, 1, -0.14), 8)
    tray('hatch grip', 'metal', 'char', 'chest').pipe([[-0.04, 1.39, -0.1], [-0.036, 1.42, -0.1], [0.036, 1.42, -0.1], [0.04, 1.39, -0.1]], 0.0075, 8, curve=False)
    # ---------------------------------------------------------------- under it a drum with a window, his face behind it
    drum = lambda r0, r1, y0, y1, b=0.006: [[r0, y0], [r1 - b, y0], [r1, y0 + b], [r1, y1 - b], [r1 - b, y1], [r0, y1]]
    jar = region(lambda P: np.hypot(P[:, 0], P[:, 2]) - 0.216, V(-0.22, 0.9, -0.22), V(0.22, 1.32, 0.22))
    k = 1.46
    S.face(k, (0, 1.125 - 0.122 * k, -0.018), jar)
    tray('glass', 'glass', '#ffffff', 'head').lathe([[0.221, 1.035], [0.224, 1.12], [0.219, 1.215]], sides=26, span=(-70, 70))
    dr = tray('head drum', 'paint', 'crab dark', 'head')
    dr.lathe(drum(0.19, 0.24, 0.955, 1.036), sides=36)
    dr.lathe(drum(0.19, 0.236, 1.03, 1.23), sides=20, span=(72, 288))
    dr.lathe(drum(0.19, 0.234, 1.212, 1.25), sides=36)
    for q in (70, -70):
        dr.block(turn(0, q, 0) @ V(0, 1.12, 0.226), (0.019, 0.1, 0.014), 0.005, turn(0, q, 0))
    # ---------------------------------------------------------------- the beard: two belts of links out of the jaw
    jw = tray('jaw', 'paint', 'crab', 'head')
    jw.slab([[-0.15, 1.05], [-0.13, 0.965], [0.13, 0.965], [0.15, 1.05], [0.09, 1.068], [-0.09, 1.068]], 0.2, 0.272, 'z', 0.014)

    def beard(P):
        p = smooth(0, 0.08, J.beard[1] - P[:, 1])
        q = smooth(-0.08, 0.08, J.beardB[1] - P[:, 1]) * p
        return {'head': 1 - p, 'beardA': p - q, 'beardB': q}

    bl, bd = tray('beard links', 'metal', 'belt', beard), tray('beard cord', 'rubber', 'belt dark', beard)
    for x0, x1, low, wd in ((0.0, 0.0, 0.575, 0.058), (0.1, 0.122, 0.7, 0.034)):
        path = spline(np.array([[x0, 0.985, 0.262], [x0 * 1.05, 0.9, 0.292], [(x0 + x1) / 2, 0.8, 0.305], [x1, low, 0.302]]), 24)
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        N = int(run[-1] / 0.0275)
        for sd in ((1, -1) if x0 else (1,)):
            bd.sweep([[*(p * [sd, 1, 1]), wd * 0.8, 0.014] for p in path[::6]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], X, curve=False)
            for i in range(N):
                t = (i + 0.5) / N * run[-1]
                p = np.array([np.interp(t, run, path[:, j]) for j in range(3)])
                t2 = np.array([np.interp(min(t + 0.01, run[-1]), run, path[:, j]) - np.interp(t - 0.01, run, path[:, j]) for j in range(3)])
                tilt = math.degrees(math.atan2(-t2[2], -t2[1]))
                taper = 1 - 0.42 * (i / N) ** 2
                bl.block(p * [sd, 1, 1], (wd * taper, 0.0105, 0.023), 0.005, about(X, tilt), colour='belt' if i % 5 else 'hot')
    # ---------------------------------------------------------------- body plates
    pl = shell_of(core, 0.044, 0.03)
    part('belly plate', 'paint', 'crab', 2600, 'chest', pl(lambda P: np.abs(P[:, 1] - 0.79) - 0.125 + 0.12 * np.abs(P[:, 0]), lambda P: np.abs(P[:, 0]) - 0.225, lambda P: 0.03 - P[:, 2]))
    part('belt', 'paint', 'crab dark', 1700, 'hips', shell_of(core, 0.034)(lambda P: np.abs(P[:, 1] - 0.555) - 0.04))
    bz = float(lay(core.f, [[0, 0.555, 0.5]], Z, 0.034)[0][2])
    tray('belt lock', 'paint', 'hot', 'hips').slab([[-0.075, -0.03], [0.075, -0.03], [0.062, 0.034], [-0.062, 0.034]], bz - 0.01, bz + 0.014, 'z', 0.006, at=(0, 0.555, 0))
    hp = tray('hip plates', 'paint', 'crab', 'hips')
    hp.slab([[-0.1, 0.6], [-0.115, 0.52], [-0.07, 0.42], [0.07, 0.42], [0.115, 0.52], [0.1, 0.6]], 0, 0.034, 'z', 0.012, True, at=(0.288, 0, 0.0), rot=turn(0, 90, 0))
    # ---------------------------------------------------------------- forearms: drums with ribbed collars
    M = np.column_stack([unit(np.cross(uf, Z)), uf, unit(np.cross(unit(np.cross(uf, Z)), uf))])
    fa = tray('forearm drums', 'paint', 'crab', left('fore'))
    fa.lathe([[0.08, 0.03], [0.112, 0.045], [0.126, 0.075], [0.126, 0.175], [0.112, 0.205], [0.085, 0.215]], e, uf, 26, True, hint=Z)
    rb = tray('collars', 'rubber', 'char', left('fore'))
    rb.lathe([[0.1, 0.02], [0.112, 0.026], [0.112, 0.036], [0.1, 0.042]], e, uf, 24, True, hint=Z)
    rb.lathe([[0.127, 0.1], [0.1315, 0.103], [0.1315, 0.112], [0.127, 0.115]], e, uf, 26, True, hint=Z)
    side = unit(V(1, 0, 0) - uf * uf[0])
    R = np.column_stack([unit(np.cross(uf, side)), uf, side])
    fs = tray('forearm stencils', 'paint', 'stencil', left('fore'))
    digits(fs, '7', e + uf * 0.147 + side * 0.128, 0.048, R @ about(Z, 180), True)
    sp = tray('shoulder drums', 'paint', 'crab dark', left('arm'))
    sp.lathe([[0.1, -0.03], [0.135, -0.02], [0.14, 0.01], [0.135, 0.045], [0.105, 0.055]], a + ua * 0.03, ua, 24, True, hint=Z)
    S.fists('crab dark', 'hot')
    # ---------------------------------------------------------------- legs, and crawlers for boots
    kn = tray('knee plates', 'paint', 'crab', left('shin'))
    kn.slab([[-0.066, 0.07], [-0.095, 0.0], [-0.075, -0.1], [0.075, -0.1], [0.095, 0.0], [0.066, 0.07]], 0, 0.05, 'z', 0.018, True, at=(0.19, 0.3, 0.1), rot=turn(-6, 8, 0))
    ft = left('foot')
    yaw, at = turn(0, 11, 0), J.ankle * V(1, 0, 1)
    z0, z1, r, y0 = -0.105, 0.185, 0.072, 0.077
    L = z1 - z0
    loop = 2 * L + math.tau * r
    lk, fr, wh = tray('track links', 'rubber', 'tyre', ft), tray('track frames', 'paint', 'crab', ft), tray('track wheels', 'metal', 'gun', ft)
    N = 26
    for i in range(N):
        s = i / N * loop
        if s < L:
            p, q = V(0, y0 - r, z0 + s), 180
        elif s < L + math.pi * r:
            u = (s - L) / r
            p, q = V(0, y0 - math.cos(u) * r, z1 + math.sin(u) * r), 180 - math.degrees(u)
        elif s < 2 * L + math.pi * r:
            p, q = V(0, y0 + r, z1 - (s - L - math.pi * r)), 0
        else:
            u = (s - 2 * L - math.pi * r) / r
            p, q = V(0, y0 + math.cos(u) * r, z0 - math.sin(u) * r), -math.degrees(u)
        R = yaw @ about(X, q)
        lk.block(at + yaw @ p, (0.105, 0.0105, loop / N * 0.44), 0.004, R, True, seg=1)
    fr.slab([[z0 - 0.02, y0 - 0.045], [z1 + 0.02, y0 - 0.045], [z1 + 0.05, y0], [z1 + 0.02, y0 + 0.05], [0.09, 0.2], [-0.09, 0.2], [z0 - 0.02, y0 + 0.05], [z0 - 0.05, y0]], -0.082, 0.082, 'x', 0.01, True, at=at, rot=yaw)
    fr.slab([[-0.13, 0.155], [0.2, 0.155], [0.262, 0.118], [0.262, 0.135], [0.205, 0.178], [-0.13, 0.178]], -0.122, 0.122, 'x', 0.006, True, at=at, rot=yaw)
    for z, rr in ((z0, 0.05), (z1, 0.05), (z0 + L * 0.33, 0.028), (z0 + L * 0.66, 0.028)):
        yy = y0 if rr > 0.04 else y0 - 0.034
        wh.bar(at + yaw @ V(-0.096, yy, z), at + yaw @ V(0.096, yy, z), rr, 0.006, 14, True)
    # ---------------------------------------------------------------- on his back: a box, and a roll across it like a tank turret's
    pk = tray('pack', 'paint', 'crab', 'chest')
    pk.slab([[-0.19, 0.62], [0.19, 0.62], [0.235, 0.68], [0.235, 0.94], [0.19, 0.99], [-0.19, 0.99], [-0.235, 0.94], [-0.235, 0.68]], -0.42, -0.2, 'z', 0.024)
    gr = tray('pack grille', 'metal', 'char', 'chest')
    for i in range(6):
        gr.cube((0, 0.72 + i * 0.036, -0.428), (0.13, 0.01, 0.012), turn(-24, 0, 0))
    rl = tray('back drum', 'paint', 'crab pale', 'chest')
    rl.lathe([[0, -0.29], [0.055, -0.285], [0.092, -0.255], [0.092, 0.255], [0.055, 0.285], [0, 0.29]], (0, 1.085, -0.455), X, 22, hint=Y)
    for x in (-0.15, 0.15):
        gr.lathe([[0.092, -0.017], [0.099, -0.015], [0.099, 0.015], [0.092, 0.017]], (x, 1.085, -0.455), X, 22, hint=Y)
    S.light('hot', 'chest', 'tail lights').cube((0.18, 0.9, -0.424), (0.022, 0.022, 0.006), None, True)
    return S, dict(height=1.42)


# ===================================================================================== E: the wearable digger
def suitE():
    S = Suit()
    J, part, tray, left = S.J, S.part, S.tray, S.left
    a, e, w, ua, uf = S.a, S.e, S.w, S.ua, S.uf
    core = core_([[0, 1.0, -0.01, 0.18, 0.16], [0, 0.93, -0.008, 0.25, 0.185], [0, 0.8, 0.0, 0.275, 0.2], [0, 0.65, 0.004, 0.25, 0.195], [0, 0.52, 0.0, 0.24, 0.19]])
    under(S, core, 'char', arm=-0.008, leg=-0.008)
    # ---------------------------------------------------------------- the cab: a cage with panes, a beacon on the roof
    k = 1.44
    box_ = region(lambda P: np.max([np.abs(P[:, 0]) - 0.192, np.abs(P[:, 2]) - 0.2], 0), V(-0.2, 0.9, -0.2), V(0.2, 1.34, 0.2))
    S.face(k, (0, 1.135 - 0.122 * k, -0.018), box_)
    rect = lambda y, wd, f, b: [[wd, y, f], [-wd, y, f], [-wd, y, b], [wd, y, b]]
    gl = tray('glass', 'glass', '#ffffff', 'head')
    lo, hi = rect(0.99, 0.2, 0.232, -0.16), rect(1.318, 0.215, 0.196, -0.17)
    for i, j in ((0, 1), (1, 2), (3, 0)):
        q = [np.array(lo[i]), np.array(lo[j]), np.array(hi[j]), np.array(hi[i])]
        n = unit(np.cross(q[1] - q[0], q[3] - q[0]))
        n = n if n @ (np.mean(q, 0) - V(0, 1.15, 0)) > 0 else -n
        gl._flat([(q, n)])
    cg = tray('cab posts', 'paint', 'coal', 'head')
    for p, q in zip(lo, hi):
        p, q = np.array(p), np.array(q)
        cg.sweep([[*p, 0.017, 0.017], [*q, 0.017, 0.017]], [[1, 0.6], [0.6, 1], [-0.6, 1], [-1, 0.6], [-1, -0.6], [-0.6, -1], [0.6, -1], [1, -0.6]], X, curve=False)
    for ring, r in ((lo, 0.019), (hi, 0.015)):
        for i in range(4):
            cg.sweep([[*ring[i], r, r], [*ring[(i + 1) % 4], r, r]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], Y, curve=False)
    # a bar guard over the windscreen, as on a forestry machine
    for x in (-0.098, 0.098):
        cg.bar((x, 1.0, 0.243), (x * 1.04, 1.315, 0.21), 0.0085, 0.001, 8)
    rf = tray('cab roof', 'paint', 'plant', 'head')
    rf.slab([[-0.2, 1.325], [0.235, 1.325], [0.27, 1.338], [0.25, 1.362], [-0.17, 1.372], [-0.215, 1.35]], -0.246, 0.246, 'x', 0.01)
    bw = tray('cab back', 'paint', 'plant', 'head')
    bw.slab([[-0.2, 0.985], [0.2, 0.985], [0.212, 1.32], [-0.212, 1.32]], -0.205, -0.165, 'z', 0.008)
    lb = tray('work lamps', 'metal', 'coal', 'head')
    for x in (0.17, 0.09):
        lb.block((x, 1.392, 0.2), (0.032, 0.025, 0.024), 0.007, None, True)
        S.light('warm', 'head').block((x, 1.392, 0.216), (0.025, 0.018, 0.012), 0.005, None, True)
    lb.lathe([[0.042, 0], [0.042, 0.018], [0.03, 0.022]], (0, 1.366, -0.05), Y, 16)
    S.light('hot', 'head', 'beacon').lathe([[0.034, 0.02], [0.034, 0.055], [0.024, 0.072], [0, 0.078]], (0, 1.366, -0.05), Y, 14, soft=60)
    # ---------------------------------------------------------------- trunk: a slewing ring for a waist, a frame above it
    sr = tray('slew ring', 'metal', 'gun', 'hips')
    sr.lathe([[0.2, 0.575], [0.292, 0.575], [0.3, 0.583], [0.3, 0.607], [0.292, 0.615], [0.2, 0.615]], sides=40)
    bt = tray('slew bolts', 'metal', 'pale steel', 'hips')
    for i in range(20):
        q = turn(0, i * 18, 0)
        bt.bolts([q @ V(0, 0.595, 0.3)], q @ Z, 0.0115, 0.009, sides=6)
    tb = tray('undercarriage', 'paint', 'plant', 'hips')
    tb.loft([oct_(0.465, 0.17, 0.15, 0.4), oct_(0.52, 0.25, 0.21, 0.4), oct_(0.572, 0.262, 0.222, 0.4)])
    ch = tray('chest frame', 'paint', 'plant', 'chest')
    ch.loft([oct_(0.622, 0.28, 0.225, 0.4), oct_(0.7, 0.305, 0.245, 0.4), oct_(0.87, 0.31, 0.235, 0.4), oct_(0.94, 0.27, 0.2, 0.4), oct_(0.972, 0.24, 0.2, 0.4)])
    hz = tray('hazard', 'paint', 'coal', 'chest')
    for i in range(6):  # slanted stripes over the breast
        x = -0.137 + i * 0.055
        hz.slab([[x - 0.022, 0.668], [x + 0.004, 0.668], [x + 0.03, 0.722], [x + 0.004, 0.722]], 0.238, 0.2475, 'z', 0.0)
    st = tray('stencils', 'paint', 'coal', 'chest')
    digits(st, '52', (0.0, 0.838, 0.2425), 0.098, turn(-2, 0, 0))
    vt = tray('vents', 'metal', 'coal', 'chest')
    for i in range(3):
        vt.cube((0.182, 0.8 + i * 0.03, 0.222), (0.03, 0.007, 0.012), turn(0, 26, 0), True)
    # ---------------------------------------------------------------- arms: a boom and a stick each, with rams
    side = V(0, 0, 1)
    zf = 0.0
    beam = lambda t, p, q, out, half, edge=0.008: t.arm(p, q, side, out, half, edge, True)
    A, E, W = a + V(0.02, 0.015, zf), e + V(0.012, 0, zf), w
    L1, L2 = float(np.linalg.norm(E - A)), float(np.linalg.norm(W - E))
    bm = tray('booms', 'paint', 'plant', left('arm'))
    beam(bm, A, E, [[-0.085, -0.07], [0.03, -0.095], [L1 + 0.02, -0.058], [L1 + 0.06, 0.0], [L1 + 0.02, 0.058], [0.13, 0.125], [0.02, 0.135], [-0.085, 0.07]], 0.108, 0.02)
    sk = tray('sticks', 'paint', 'plant', left('fore'))
    beam(sk, E, W, [[-0.05, -0.05], [0.05, -0.088], [0.16, -0.088], [L2 - 0.012, -0.066], [L2 - 0.012, 0.066], [0.12, 0.1], [0.0, 0.115], [-0.05, 0.06]], 0.096, 0.018)
    pn = tray('arm pins', 'metal', 'pale steel', left('arm'))
    pn.bar(A - side * 0.128, A + side * 0.128, 0.047, 0.006, 16, True)
    pn.bar(E - side * 0.118, E + side * 0.118, 0.04, 0.006, 16, True)
    out = unit(np.cross(side, ua)) if np.cross(side, ua)[0] > 0 else -unit(np.cross(side, ua))
    outf = unit(np.cross(side, uf)) if np.cross(side, uf)[0] > 0 else -unit(np.cross(side, uf))
    ram(S, A + out * 0.165 + ua * 0.0, 'arm', E + outf * 0.128 + uf * 0.075, 'fore', 0.024)
    as_ = tray('arm stencils', 'paint', 'coal', left('arm'))
    way = np.column_stack([ua * 1.0, np.cross(Z, ua), Z])
    digits(as_, '6', mix(A, E, 0.52) + out * 0.02 + side * 0.1095, 0.062, about(Z, 0) @ turn(0, 0, 32), True)
    hb = tray('arm bands', 'paint', 'coal', left('fore'))
    beam(hb, E, W, [[L2 - 0.055, -0.081], [L2 - 0.034, -0.079], [L2 - 0.034, 0.079], [L2 - 0.055, 0.085]], 0.0985, 0.0)
    grab(S, 'char', 'pale steel', 1.12, 0.02)
    # ---------------------------------------------------------------- legs: beams, rams, pads
    h, kn, an = V(0.155, 0.485, 0), J.knee, J.ankle
    t1, t2 = tray('thigh beams', 'paint', 'plant', left('thigh')), tray('shin beams', 'paint', 'plant', left('shin'))
    pr = np.array([[0.5, -0.09], [0.46, 0.085], [0.38, 0.145], [0.3, 0.13], [0.275, 0.04], [0.31, -0.07], [0.4, -0.105]])[:, ::-1]
    for x, t in ((0.252, 0.024),):
        t1.slab(pr, x - t, x + t, 'x', 0.009, True)
    t2.slab([[-0.05, 0.352], [0.11, 0.362], [0.165, 0.3], [0.135, 0.19], [0.085, 0.13], [-0.085, 0.13], [-0.115, 0.24]], 0.098, 0.292, 'x', 0.02, True)
    lp = tray('leg pins', 'metal', 'pale steel', left('shin'))
    lp.bar(V(0.078, 0.322, 0.03), V(0.312, 0.322, 0.03), 0.043, 0.006, 16, True)
    ram(S, V(0.3, 0.485, -0.065), 'thigh', V(0.31, 0.2, -0.085), 'shin', 0.021, name='leg rams')
    pd = tray('pads', 'metal', 'gun', left('foot'))
    yaw, at = turn(0, 12, 0), an * V(1, 0, 1)
    pd.slab([[0.13, 0.27], [0.155, 0.2], [0.155, -0.12], [0.11, -0.17], [-0.11, -0.17], [-0.155, -0.12], [-0.155, 0.2], [-0.13, 0.27]], 0.022, 0.062, 'y', 0.008, True, at=at, rot=yaw)
    for z in (-0.13, -0.05, 0.03, 0.11, 0.19):
        pd.cube(at + yaw @ V(0, 0.012, z), (0.135, 0.012, 0.012), yaw, True)
    ak = tray('ankle blocks', 'paint', 'plant', left('foot'))
    ak.slab([[-0.115, 0.06], [0.2, 0.06], [0.225, 0.082], [0.12, 0.15], [-0.085, 0.15]], -0.1, 0.1, 'x', 0.014, True, at=at, rot=yaw)
    # ---------------------------------------------------------------- engine and counterweight
    cw = tray('counterweight', 'paint', 'plant', 'chest')
    cw.loft([oct_(0.63, 0.27, 0.1, 0.5, -0.32), oct_(0.68, 0.31, 0.135, 0.5, -0.335), oct_(0.9, 0.31, 0.135, 0.5, -0.335), oct_(0.955, 0.25, 0.1, 0.5, -0.32)])
    en = tray('engine', 'metal', 'char', 'chest')
    en.block((0, 1.0, -0.33), (0.2, 0.075, 0.095), 0.014)
    for i in range(5):
        en.cube((-0.12 + i * 0.06, 1.002, -0.43), (0.018, 0.055, 0.008))
    ex = tray('exhaust', 'metal', 'gun', 'chest')
    ex.bar((-0.2, 1.03, -0.36), (-0.2, 1.4, -0.36), 0.03, 0.004, 14)
    ex.bar((-0.2, 1.1, -0.36), (-0.2, 1.28, -0.36), 0.043, 0.008, 14)
    ex.block((-0.2, 1.418, -0.352), (0.033, 0.006, 0.034), 0.003, turn(-28, 0, 0))
    for i in range(9):
        x = -0.24 + i * 0.06
        hz.slab([[x - 0.02, 0.7], [x + 0.008, 0.7], [x + 0.034, 0.754], [x + 0.006, 0.754]], -0.479, -0.468, 'z', 0.0)
    S.light('hot', 'chest', 'tail lights').cube((0.18, 0.86, -0.4735), (0.032, 0.02, 0.006), None, True)
    hs = tray('hydraulic lines', 'hose', 'coal', left('arm'))
    for o in (0.0, 0.03):
        hs.pipe([[0.2, 0.99 + o * 0.6, -0.27 - o], [0.3, 1.075 + o * 0.6, -0.2 - o], [0.4, 1.02 + o, -0.1 - o], [0.445, 0.9 + o, -0.09 - o * 0.4]], 0.0135, 8, True)
    return S, dict(height=1.42)


# ===================================================================================== F: the truck
def suitF():
    S = Suit()
    J, part, tray, left = S.J, S.part, S.tray, S.left
    a, e, w, ua, uf = S.a, S.e, S.w, S.ua, S.uf
    core = core_([[0, 1.0, -0.01, 0.19, 0.165], [0, 0.93, -0.008, 0.27, 0.195], [0, 0.8, 0.0, 0.3, 0.215], [0, 0.65, 0.006, 0.28, 0.21], [0, 0.52, 0.004, 0.26, 0.2]])
    slv, limb, along = under(S, core, 'canvas', pitch=0.05, deep=0.009, arm=0.004, leg=0.004)
    # ---------------------------------------------------------------- the cab he wears
    k = 1.46
    box_ = region(lambda P: np.max([np.abs(P[:, 0]) - 0.2, np.abs(P[:, 2]) - 0.205], 0), V(-0.22, 0.9, -0.22), V(0.22, 1.33, 0.22))
    S.face(k, (0, 1.15 - 0.122 * k, -0.022), box_)
    ring = lambda y, wd, f, b, c=0.05: [[wd, y, f - c], [wd - c * 1.3, y, f], [-wd + c * 1.3, y, f], [-wd, y, f - c], [-wd, y, b + c], [-wd + c, y, b], [wd - c, y, b], [wd, y, b + c]]
    low, sill, eave, roof = ring(0.96, 0.232, 0.246, -0.222), ring(1.05, 0.246, 0.262, -0.228), ring(1.288, 0.226, 0.2, -0.222), ring(1.352, 0.196, 0.15, -0.196)
    cb = tray('cab', 'paint', 'truck', 'head')
    cb.loft([low, sill])
    cb.loft([eave, ring(1.312, 0.226, 0.196, -0.222), roof])
    cb.loft([np.array(sill)[[3, 4, 5, 6, 7, 0]], np.array(eave)[[3, 4, 5, 6, 7, 0]]], False, closed=False)
    tray('lining', 'lining', 'coal', 'head').loft([(np.array(sill) * [0.95, 1, 0.95])[[3, 4, 5, 6, 7, 0]], (np.array(eave) * [0.95, 1, 0.95])[[3, 4, 5, 6, 7, 0]]], False, closed=False)
    gl = tray('glass', 'glass', '#ffffff', 'head')
    for i in (0, 1, 2):
        q = [np.array(sill[i]), np.array(sill[i + 1]), np.array(eave[i + 1]), np.array(eave[i])]
        n = unit(np.cross(q[1] - q[0], q[3] - q[0]))
        gl._flat([(q, n if n[2] > 0 else -n)])
    fr = tray('window frames', 'paint', 'coal', 'head')
    for i in (0, 1, 2, 3):
        fr.sweep([[*sill[i], 0.014, 0.012], [*eave[i], 0.012, 0.011]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], X, curve=False)
    for rr, h in ((sill, 0.013), (eave, 0.012)):
        fr.sweep([[*rr[i], h, 0.011] for i in range(4)], [[1, 1], [-1, 1], [-1, -1], [1, -1]], Y, curve=False)
    vs = tray('sun visor', 'paint', 'truck pale', 'head')
    vs.loft([[[0.236, 1.3, 0.13], [0.236, 1.3, 0.2], [0.176, 1.3, 0.262], [-0.176, 1.3, 0.262], [-0.236, 1.3, 0.2], [-0.236, 1.3, 0.13]], [[0.226, 1.325, 0.12], [0.226, 1.325, 0.182], [0.165, 1.325, 0.224], [-0.165, 1.325, 0.224], [-0.226, 1.325, 0.182], [-0.226, 1.325, 0.12]]])
    lamp = tray('roof lamp houses', 'metal', 'coal', 'head')
    for x in (0.13, 0.045):
        lamp.lathe([[0.028, -0.035], [0.043, -0.012], [0.045, 0.022], [0.037, 0.022], [0.035, 0.012], [0, 0.012]], (x, 1.386, 0.135), V(0, 0, 1), 16, True, hint=Y)
        S.light('warning', 'head').lathe([[0.035, 0.012], [0.022, 0.023], [0, 0.026]], (x, 1.386, 0.135), V(0, 0, 1), 14, True, hint=Y, soft=80)
    lamp.block((0, 1.352, 0.12), (0.19, 0.0085, 0.017), 0.005)
    wp = tray('wipers', 'metal', 'coal', 'head')
    for x in (-0.1, 0.03):
        wp.bar((x, 1.063, 0.268), (x + 0.075, 1.2, 0.238), 0.005, 0.0, 6)
    mr = tray('mirrors', 'paint', 'truck dark', 'head')
    mr.pipe([[0.245, 1.075, 0.17], [0.31, 1.07, 0.2], [0.322, 1.13, 0.2]], 0.0075, 8, True)
    mr.block((0.325, 1.165, 0.198), (0.026, 0.05, 0.014), 0.008, turn(0, -14, 0), True)
    hl = tray('headlamp rings', 'metal', 'shade', 'head')
    hl.lathe([[0.034, -0.02], [0.046, 0.0], [0.047, 0.016], [0.038, 0.018], [0.036, 0.008], [0, 0.008]], (0.178, 1.003, 0.244), unit(V(0.28, 0, 1)), 18, True, hint=Y)
    S.light('warm', 'head', 'headlamps').lathe([[0.036, 0.008], [0.024, 0.018], [0, 0.022]], (0.178, 1.003, 0.244), unit(V(0.28, 0, 1)), 16, True, hint=Y, soft=80)
    # ---------------------------------------------------------------- the beard: a radiator that hangs down in three pieces

    def grille(bone, y0, y1, w0, w1, z, R, n):
        c = V(0, y0, z)
        f, s = tray('grille frames', 'paint', 'coal', bone), tray('grille slats', 'paint', 'ginger', bone)
        f.slab([[-w0, 0], [-w1, y1 - y0], [w1, y1 - y0], [w0, 0]], -0.02, 0.012, 'z', 0.006, at=c, rot=R)
        for i in range(n):
            t = (i + 0.5) / n
            hw = w0 + (w1 - w0) * t - 0.012
            s.block(c + R @ V(0, (y1 - y0) * t, 0.017), (hw, abs(y1 - y0) / n * 0.3, 0.014), 0.005, R @ about(X, 14), seg=1)

    grille('head', 1.045, 0.945, 0.128, 0.124, 0.262, turn(-3, 0, 0), 4)
    grille('beardA', 0.94, 0.81, 0.12, 0.094, 0.27, turn(-12, 0, 0), 5)
    grille('beardB', 0.806, 0.665, 0.088, 0.04, 0.296, turn(-7, 0, 0), 5)
    # ---------------------------------------------------------------- body: doors, stripe, a winch for a buckle
    bd = tray('body', 'paint', 'truck', 'chest')
    bd.loft([oct_(0.625, 0.3, 0.232, 0.32), oct_(0.7, 0.322, 0.252, 0.32), oct_(0.88, 0.318, 0.246, 0.32), oct_(0.945, 0.28, 0.212, 0.34)])
    sp = tray('body stripe', 'paint', 'cream', 'chest')
    sp.loft([oct_(0.772, 0.3235, 0.2535, 0.32), oct_(0.812, 0.3235, 0.2535, 0.32)])
    ds = tray('door seams', 'paint', 'truck dark', 'chest')
    ds.cube((0.19, 0.76, 0.2505), (0.0035, 0.115, 0.004), None, True)
    ds.block((0.222, 0.848, 0.247), (0.024, 0.007, 0.009), 0.003, None, True)
    st = tray('stencils', 'paint', 'cream', 'chest')
    digits(st, '19', (0.232, 0.69, 0.2475), 0.045, turn(3, 0, 0))
    bp = tray('bumper', 'metal', 'gun', 'hips')
    bp.slab([[-0.27, 0.19], [-0.2, 0.262], [0.2, 0.262], [0.27, 0.19], [0.262, 0.14], [0.17, 0.205], [-0.17, 0.205], [-0.262, 0.14]], 0.515, 0.587, 'y', 0.01)
    wn = tray('winch', 'metal', 'coal', 'hips')
    wn.bar((-0.09, 0.552, 0.278), (0.09, 0.552, 0.278), 0.043, 0.006, 18)
    tray('winch line', 'cloth', 'warning', 'hips').bar((-0.062, 0.552, 0.278), (0.062, 0.552, 0.278), 0.0455, 0.002, 18)
    wn.block((0.104, 0.552, 0.276), (0.018, 0.045, 0.036), 0.007)
    wn.block((-0.104, 0.552, 0.276), (0.018, 0.045, 0.036), 0.007)
    hk = tray('winch hook', 'metal', 'hot', 'hips')
    hk.pipe([[0.0, 0.54, 0.325], [0.0, 0.49, 0.325], [0.02, 0.463, 0.325], [0.0, 0.44, 0.325], [-0.024, 0.458, 0.325]], 0.0085, 8)
    # ---------------------------------------------------------------- arms: mudguards over the shoulders
    mg = tray('mudguards', 'rubber', 'coal', left('arm'))
    mg.lathe([[0.118, -0.115], [0.172, -0.115], [0.172, 0.105], [0.154, 0.115], [0.154, -0.1]], a + V(0.028, -0.02, 0.0), X, 20, True, span=(-105, 105), hint=V(0, 1, 0))
    mt = tray('shoulder caps', 'paint', 'truck', left('arm'))
    mt.lathe([[0.11, -0.13], [0.158, -0.118], [0.158, 0.1], [0.11, 0.128]], a + V(0.028, -0.02, 0.0), X, 18, True, span=(-88, 88), hint=V(0, 1, 0))
    S.light('hot', left('arm'), 'side lights').block(a + V(0.045, 0.095, 0.117), (0.03, 0.014, 0.012), 0.005, turn(-40, 0, 0), True)
    onarm = lambda t, lo_, hi_: region(lambda P: smax([slv.f(P) - t, -slv.f(P) - 0.014, lo_ - along(P), along(P) - hi_], 0, 0.003), V(0.2, 0.38, -0.2), V(0.72, 1.1, 0.2))
    q = part('forearm shells', 'paint', 'truck', 2000, 'foreL', onarm(0.026, 0.05, 0.185), both=True)
    q.skin = left('fore')
    q = part('forearm bands', 'paint', 'cream', 1200, 'foreL', onarm(0.03, 0.105, 0.128), both=True, cell=0.0046)
    q.skin = left('fore')
    S.fists('ginger', 'coal')
    # ---------------------------------------------------------------- legs and tyre boots
    sn = tray('shin shells', 'paint', 'truck', left('shin'))
    sn.loft([oct_(0.135, 0.132, 0.142, 0.35, 0.0, 0.198), oct_(0.25, 0.134, 0.146, 0.35, 0.008, 0.194), oct_(0.285, 0.122, 0.134, 0.35, 0.01, 0.192)], both=True)
    tray('knee pads', 'rubber', 'coal', left('shin')).block((0.19, 0.322, 0.128), (0.066, 0.046, 0.03), 0.018, turn(-6, 8, 0), True)
    S.light('warning', left('shin'), 'reflectors').cube((0.212, 0.232, 0.156), (0.03, 0.012, 0.003), turn(0, 6, 0), True)
    yaw, at = turn(0, 13, 0), J.ankle * V(1, 0, 1)
    fo = left('foot')
    bt = tray('boots', 'paint', 'truck dark', fo)
    bt.slab([[-0.13, 0.05], [0.24, 0.05], [0.262, 0.08], [0.225, 0.125], [0.13, 0.158], [0.09, 0.185], [-0.12, 0.185], [-0.145, 0.12]], -0.12, 0.12, 'x', 0.022, True, at=at, rot=yaw)
    ty = tray('tyre soles', 'rubber', 'tyre', fo)
    ty.slab([[-0.16, 0.022], [0.255, 0.022], [0.292, 0.05], [0.285, 0.078], [-0.165, 0.07], [-0.185, 0.045]], -0.138, 0.138, 'x', 0.012, True, at=at, rot=yaw)
    for i in range(8):
        z = -0.145 + i * 0.056
        for sx in (1, -1):
            ty.block(at + yaw @ V(sx * 0.078, 0.022, z + (0.014 if sx > 0 else -0.014)), (0.068, 0.022, 0.0165), 0.004, yaw @ turn(0, 14 * sx, 0), True, seg=1)
    tray('toe bumpers', 'metal', 'gun', fo).slab([[0.255, 0.078], [0.296, 0.082], [0.288, 0.118], [0.232, 0.13]], -0.1, 0.1, 'x', 0.008, True, at=at, rot=yaw)
    # ---------------------------------------------------------------- the camper box on his back
    pk = tray('camper box', 'paint', 'truck', 'chest')
    pk.slab([[-0.5, 0.63], [-0.225, 0.6], [-0.225, 1.12], [-0.32, 1.16], [-0.47, 1.13], [-0.5, 1.06]], -0.255, 0.255, 'x', 0.016)
    pc = tray('camper trim', 'paint', 'cream', 'chest')
    pc.slab([[-0.505, 0.865], [-0.224, 0.865], [-0.224, 0.895], [-0.505, 0.895]], -0.259, 0.259, 'x', 0.0)
    wd = S.light('warm', 'chest', 'window')
    wf = tray('window rims', 'paint', 'coal', 'chest')
    R = turn(0, 180, 0)
    wf.rim((0.105, 0.985, -0.504), (0.096, 0.064, 0.008), 0.013, 0.014, R)
    wd.cube((0.105, 0.985, -0.5015), (0.083, 0.051, 0.002))
    wf.cube((0.105, 0.985, -0.506), (0.0045, 0.052, 0.004))
    tray('curtains', 'cloth', 'hot', 'chest').slab([[0.028, 0.932], [0.052, 0.932], [0.076, 1.034], [0.028, 1.034]], -0.5075, -0.503, 'z', 0.0)
    sw = tray('spare wheel', 'rubber', 'tyre', 'chest')
    wc, bk = V(-0.115, 0.79, -0.53), V(0, 0, -1)
    sw.lathe([[0.062, -0.04], [0.1, -0.044], [0.116, -0.026], [0.116, 0.026], [0.1, 0.044], [0.062, 0.04]], wc, bk, 22, hint=Y)
    for i in range(14):
        u = about(Z, i * 360 / 14)
        sw.cube(wc + u @ V(0, 0.117, 0), (0.0145, 0.007, 0.03), u)
    tray('spare rim', 'paint', 'ginger', 'chest').lathe([[0.063, 0.02], [0.05, 0.03], [0.03, 0.014], [0, 0.014]], wc, bk, 16, hint=Y)
    ld = tray('ladder', 'metal', 'shade', 'chest')
    for x in (0.17, 0.09):
        ld.bar((x, 0.63, -0.52), (x, 0.905, -0.52), 0.0075, 0.001, 8)
    for i in range(5):
        ld.bar((0.09, 0.66 + i * 0.052, -0.52), (0.17, 0.66 + i * 0.052, -0.52), 0.0055, 0.0, 6)
    sl = tray('solar panel', 'paint', 'deep cobalt', 'chest')
    sl.cube((0, 1.178, -0.39), (0.21, 0.008, 0.1), turn(-9, 0, 0))
    sf = tray('solar lines', 'metal', 'shade', 'chest')
    for x in (-0.21, -0.07, 0.07, 0.21):
        sf.cube((x, 1.18, -0.39), (0.0045, 0.0105, 0.103), turn(-9, 0, 0))
    ds2 = tray('dish', 'paint', 'cream', 'chest')
    dc, dw = V(-0.19, 1.29, -0.31), unit(V(-0.3, 0.7, 0.55))
    ds2.lathe([[0, 0], [0.04, 0.008], [0.072, 0.03], [0.078, 0.028], [0.044, -0.002], [0, -0.012]], dc, dw, 20)
    sf.bar((-0.19, 1.15, -0.34), dc, 0.009, 0.001, 8)
    S.light('hot', 'chest', 'dish tip').ball(dc + dw * 0.05, 0.0095, 8, 5)
    sf.bar(dc, dc + dw * 0.05, 0.004, 0, 6)
    return S, dict(height=1.42)
