# Suits for the dwarves of Hobnail, space gear first and dwarf second. These three are the first round, suits2.py has the
# second; suits3.py and suits4.py mix parts of them. The game uses the ones in suits4.py. python build_dwarf.py suitA ...
#   A  a work suit for outside: hard white torso, bubble helmet, thruster pack, magnet boots
#   B  powered armour: flat plates, a slit of light for a face, a beard of vented plates, a reactor
#   C  a pressure hull with arms: one egg of a body, a porthole, ball joints, claws, ducted fans
import math

import numpy as np

import rigged
from body import Bench, Joints, hand, legs, mirrored, put, upper
from engine import F, V, Part, cap, cyl, ell, lay, mir, mix, region, rigid, slab, smax, smooth, spline, tube, turn, unit
from face import face
from rigged import Crisp, about
from solid import INK

X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
INK.update({'shell': '#f4f5f2', 'shade': '#c5cbd3', 'char': '#34363f', 'coal': '#1f2027', 'hot': '#ff6a13', 'screen': '#3fe3ff', 'warm': '#ffe9a8', 'gun': '#6d7480', 'navy hull': '#22325c', 'blue hull': '#33508f', 'pale hull': '#8fa3c8', 'warning': '#ffc21a', 'copper': '#e0762c'})
HAIR = dict(skin='#d08d5e', beard='#c8551a', tache='#e2701f', band='#34363f', rivet='#c5cbd3', eye='#fbfbf8')


def joints():
    return Joints(hips=(0, 0.5, 0), waist=(0, 0.6, 0), neck=(0, 0.97, 0), beard=(0, 0.985, 0.2), beardB=(0, 0.8, 0.27), shoulder=(0.335, 0.875, -0.01), elbow=(0.475, 0.66, -0.01),
                  wrist=(0.545, 0.455, 0.03), reach=(0.105, 0.032), hip=(0.145, 0.5, 0), knee=(0.185, 0.31, 0.02), ankle=(0.195, 0.13, 0))


class Suit:
    def __init__(self):
        self.J = J = joints()
        self.B = B = Bench(J, INK, 0.005)
        self.part = B.part
        self.arm, self.leg = upper(J, 0.1, 0.29), legs(J, 0.055)
        self.a, self.e, self.w = J.shoulder, J.elbow, J.wrist
        self.ua, self.uf = unit(self.e - self.a), J.fore

    def tray(self, name, mat, colour, skin):
        s = Crisp(name, mat, INK.get(colour, colour), rigid(skin) if isinstance(skin, str) else skin)
        self.B.parts.append(s)
        return s

    @staticmethod
    def left(n):
        return lambda P: {n + 'L': np.where(P[:, 0] > 0, 1.0, 0.0), n + 'R': np.where(P[:, 0] > 0, 0.0, 1.0)}

    def light(self, colour, skin, name='lamps'):
        return self.tray(name, 'light', colour, skin)

    def face(self, k, at, inside, tris=4200, keep=('eyes', 'brows', 'moustache', 'beard', 'headband')):
        self.B.parts += [p for p in face(k, at, 'solid', 0.0056, 1.3, tris, HAIR, inside) if p.name in keep or p.name.startswith('face')]
        for p in self.B.parts:
            if p.name in ('moustache', 'beard', 'brows'):
                p.keep(inside)

    def nozzle(self, c, way, r, skin, both=True, glow='screen'):
        self.tray('nozzles', 'metal', 'char', skin).lathe([[r * 0.5, -r * 1.3], [r * 0.6, -r * 0.6], [r * 0.62, 0], [r, r * 1.1], [r * 0.9, r * 1.1], [r * 0.5, 0.0], [0, 0]], c, way, 16, both, hint=X)
        self.light(glow, skin, 'burn').lathe([[r * 0.52, r * 0.08], [0, r * 0.1]], c, way, 12, both, hint=X)

    def fists(self, colour='char', tips='hot'):
        g = self.part('gloves', 'rubber', colour, 4600, self.left('hand'), cell=0.0042)
        put(g, hand(self.J, 1.72, 0.026, fingers=4, fat=1.36, spread=0.0212, melt=0.004))
        J = self.J
        k = self.tray('knuckles', 'paint', tips, self.left('hand'))
        for i in range(4):
            o = (i - 1.5) * 0.0212 * 1.72
            k.block(J.fist + J.across * o - J.palm * 0.071 + J.fore * 0.012, (0.0115, 0.022, 0.012), 0.005, np.column_stack([J.across, J.fore, -J.palm]), True)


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


def shell_of(core, t, inner=0.012, lo=(-0.46, 0.05, -0.36), hi=(0.46, 1.1, 0.38)):
    """A plate that lies over a shape, cut by more shapes."""
    return lambda *more: region(lambda P: smax([core.f(P) - t, -core.f(P) - inner, *[m(P) for m in more]], 0, 0.004), V(*lo), V(*hi))


# ===================================================================================== A: the work suit
def suitA():
    S = Suit()
    J, part, tray, left = S.J, S.part, S.tray, S.left
    a, e, w, ua, uf = S.a, S.e, S.w, S.ua, S.uf
    # ---------------------------------------------------------------- helmet: a bubble in a hard hood
    hc = V(0, 1.155, 0.0)
    eg = ell(hc, (0.268, 0.258, 0.262))
    win = lambda P, g=0.0: (np.abs(P[:, 0] / (0.212 + g)) ** 3 + np.abs((P[:, 1] - 1.142) / (0.176 + g)) ** 3) ** (1 / 3) - 1
    sh = part('helmet', 'paint', 'shell', 3800, 'head', eg)
    sh.cut(eg.grow(-0.02), 0.002)
    sh.cut(region(lambda P: np.maximum(win(P, 0.004) * 0.2, 0.0 - P[:, 2])), 0.003)
    sh.cut(slab(1, 0, 0.965), 0.004)
    sh.bump(lambda P: -0.004 * np.exp(-((np.abs(np.abs(P[:, 0]) - 0.105) / 0.0036) ** 2)) * (P[:, 2] < 0.06) - 0.004 * np.exp(-(((P[:, 2] + 0.03) / 0.0036) ** 2)))
    part('visor frame', 'paint', 'char', 2200, 'head', region(lambda P: smax([eg.f(P) - 0.014, -eg.f(P) - 0.014, np.abs(win(P, 0.012) * 0.2) - 0.015, 0.01 - P[:, 2]], 0, 0.003), V(-0.3, 0.92, 0), V(0.3, 1.42, 0.3)), cell=0.0044)
    part('glass', 'glass', '#ffffff', 600, 'head', region(lambda P: smax([np.abs(eg.f(P) + 0.003) - 0.0025, win(P, 0.005) * 0.2, -P[:, 2]], 0), V(-0.26, 0.93, 0), V(0.26, 1.36, 0.28)))
    ln = part('lining', 'lining', 'coal', 600, 'head', eg.grow(-0.022), cell=0.007)
    ln.cut(eg.grow(-0.034), 0)
    ln.cut(region(lambda P: 0.1 - P[:, 2]), 0)
    k = 1.52
    S.face(k, (0, 1.165 - 0.122 * k, -0.03), eg.grow(-0.026))
    # one strip of crest that is a lamp, and a pod over each ear
    cr = tray('crest', 'paint', 'hot', 'head')
    rail = [[0, 1.155 + 0.262 * math.sin(q), 0.266 * math.cos(q)] for q in np.linspace(math.radians(52), math.radians(150), 12)]
    cr.sweep([[*p, 0.042, 0.014] for p in rail], [[1, -1], [0.75, 1], [-0.75, 1], [-1, -1]], X, curve=False)
    q = unit(V(0, math.sin(math.radians(50)), math.cos(math.radians(50))))
    tray('lamp house', 'metal', 'char', 'head').block(V(0, 1.155, 0) + q * 0.272, (0.082, 0.032, 0.026), 0.012, turn(-40, 0, 0))
    S.light('warm', 'head').block(V(0, 1.152, 0) + q * 0.283 + V(0, 0, 0.012), (0.07, 0.02, 0.016), 0.008, turn(-40, 0, 0))
    ep, er = tray('ear pods', 'paint', 'shade', 'head'), tray('ear rings', 'paint', 'hot', 'head')
    ep.lathe([[0.094, -0.02], [0.094, 0.018], [0.078, 0.036], [0.05, 0.036], [0.046, 0.026], [0, 0.026]], (0.255, 1.15, -0.03), X, 24, True, hint=Y)
    er.lathe([[0.097, -0.004], [0.1, 0.0], [0.1, 0.01], [0.097, 0.014]], (0.255, 1.15, -0.03), X, 24, True, hint=Y)
    S.light('screen', 'head', 'status lights').lathe([[0.03, 0.026], [0.024, 0.032], [0, 0.033]], (0.255, 1.15, -0.03), X, 14, True, hint=Y)
    an = tray('aerial', 'metal', 'char', 'head')
    an.bar((0.285, 1.2, -0.05), (0.292, 1.27, -0.07), 0.013, 0.003, 10)
    an.bar((0.292, 1.27, -0.07), (0.3, 1.5, -0.1), 0.0055, 0.001, 6)
    S.light('hot', 'head', 'aerial tip').ball((0.301, 1.505, -0.101), 0.0125, 10, 6)
    # ---------------------------------------------------------------- hard torso
    core = Part('x', 'x')
    core.add(tube([[0, 1.0, -0.01, 0.2, 0.17], [0, 0.93, -0.008, 0.285, 0.2], [0, 0.8, 0.0, 0.318, 0.225], [0, 0.65, 0.008, 0.305, 0.226], [0, 0.52, 0.004, 0.27, 0.205]], 6))
    lock = lambda r0, r1, y0, y1, b=0.007: [[r0, y0], [r1 - b, y0], [r1, y0 + b], [r1, y1 - b], [r1 - b, y1], [r0, y1]]
    nk = tray('neck ring', 'metal', 'gun', 'chest')
    nk.lathe(lock(0.17, 0.268, 0.925, 0.972), (0, 0, 0), sides=40)
    lt = tray('neck latches', 'paint', 'hot', 'chest')
    for d in (0, 52, -52, 128, -128):
        lt.block(turn(0, d, 0) @ V(0, 0.949, 0.27), (0.028, 0.019, 0.012), 0.005, turn(0, d, 0))
    bo = part('bellows', 'rubber', 'char', 3000, S.arm, core.shape())
    bo.bump(lambda P: -(np.abs(np.sin(P[:, 1] / 0.034 * math.pi)) ** 0.7 - 0.6) * 0.011)
    bo.cut(slab(1, 0, 0.475), 0.01)
    bo.cut(slab(1, 0.95, 2), 0.01)
    on = shell_of(core, 0.034)
    ring_y = lambda P: 0.688 + 0.035 * np.abs(P[:, 0]) / 0.3 - P[:, 1]
    hut = part('chest shell', 'paint', 'shell', 3600, 'chest', on(ring_y, lambda P: P[:, 1] - 0.95, lambda P: 0.105 - np.linalg.norm(np.cross(np.abs(P) * V(1, 0, 0) + P * V(0, 1, 1) - a, ua), axis=1) - 0.3 * (np.abs(P[:, 0]) < 0.24)))
    hut.bump(lambda P: -0.005 * (np.exp(-((np.abs(np.abs(P[:, 0]) - 0.178 - 0.12 * (0.95 - P[:, 1])) / 0.0036) ** 2)) + np.exp(-(((P[:, 1] - 0.735) / 0.0036) ** 2)) * (np.abs(P[:, 0]) > 0.17)))
    part('chest trim', 'paint', 'hot', 1700, 'chest', shell_of(core, 0.04)(lambda P: np.abs(ring_y(P) - 0.004) - 0.0095), cell=0.0046)
    sr = tray('shoulder rings', 'metal', 'gun', left('arm'))
    sr.lathe([[0.1, -0.018], [0.13, -0.014], [0.137, 0.0], [0.13, 0.016], [0.1, 0.02]], a + ua * 0.02 + V(0, 0.0, 0), ua, 28, True)
    # the control box on his chest
    cz = 0.262
    bx = tray('control box', 'paint', 'shade', 'chest')
    bx.slab([[-0.155, 0.745], [0.155, 0.745], [0.172, 0.765], [0.172, 0.86], [0.128, 0.9], [-0.128, 0.9], [-0.172, 0.86], [-0.172, 0.765]], cz - 0.07, cz + 0.022, 'z', 0.01)
    db = tray('control dark', 'paint', 'coal', 'chest')
    db.slab([[-0.128, 0.79], [0.036, 0.79], [0.036, 0.874], [-0.112, 0.874], [-0.128, 0.858]], cz + 0.02, cz + 0.027, 'z', 0.002)
    sc = S.light('screen', 'chest', 'display')
    for i, h in enumerate((0.022, 0.044, 0.03, 0.056, 0.038, 0.05)):
        sc.cube((-0.112 + i * 0.0165, 0.802 + h / 2, cz + 0.029), (0.0055, h / 2, 0.002))
    sc.cube((0.012, 0.852, cz + 0.029), (0.014, 0.012, 0.002))
    kn = tray('control knobs', 'metal', 'gun', 'chest')
    for x, yy, r in ((0.082, 0.846, 0.026), (0.134, 0.836, 0.017), (0.074, 0.788, 0.0125), (0.106, 0.788, 0.0125)):
        kn.bar((x, yy, cz + 0.02), (x, yy, cz + 0.04), r, 0.004, 16)
    S.light('hot', 'chest', 'control lights').cube((0.142, 0.79, cz + 0.024), (0.013, 0.013, 0.007))
    hs = tray('umbilicals', 'hose', 'char', 'chest')
    for s, col in ((1, 'hot'), (-1, 'char')):
        rows = spline(np.array([[0.13 * s, 0.762, cz - 0.02, 0.027], [0.185 * s, 0.7, cz - 0.005, 0.026], [0.27 * s, 0.655, 0.2, 0.026], [0.335 * s, 0.66, 0.06, 0.026], [0.318 * s, 0.72, -0.12, 0.026], [0.2 * s, 0.76, -0.25, 0.026]]), 9)
        rows[:, 3] *= 1 + 0.08 * np.cos(np.arange(len(rows)) * math.pi)
        hs.sweep(rows, None, Y, 10, curve=False, colour=col)
    # ---------------------------------------------------------------- belt
    bt = part('belt', 'metal', 'gun', 1700, 'hips', shell_of(core, 0.03)(lambda P: np.abs(P[:, 1] - 0.558) - 0.032))
    bz = float(lay(core.f, [[0, 0.558, 0.5]], Z, 0.03)[0][2])
    tray('belt lock', 'paint', 'hot', 'hips').slab([[-0.07, -0.038], [0.07, -0.038], [0.085, 0], [0.07, 0.038], [-0.07, 0.038], [-0.085, 0]], bz - 0.01, bz + 0.016, 'z', 0.006, at=(0, 0.558, 0))
    S.light('screen', 'hips', 'belt light').cube((0, 0.558, bz + 0.016), (0.034, 0.008, 0.003))
    pd, slot = tray('belt boxes', 'paint', 'shade', 'hips'), tray('belt box slots', 'paint', 'coal', 'hips')
    for x, z, deg in ((0.24, 0.17, 48), (0.3, 0.0, 90), (0.25, -0.15, 128)):
        c = lay(core.f, [[x, 0.545, z]], unit(V(math.sin(math.radians(deg)), 0, math.cos(math.radians(deg)))), 0.05)[0]
        pd.block(c, (0.047, 0.052, 0.03), 0.012, turn(0, deg, 0), True)
        slot.block(c + turn(0, deg, 0) @ V(0, 0.015, 0.024), (0.034, 0.005, 0.01), 0.003, turn(0, deg, 0), True)
    # the reel with his safety line
    rl = tray('line reel', 'paint', 'hot', 'hips')
    rl.lathe([[0.0, 0], [0.066, 0], [0.066, 0.012], [0.048, 0.014], [0.048, 0.04], [0.066, 0.042], [0.066, 0.054], [0, 0.054]], (-0.335, 0.49, 0.075), V(-1, 0, 0.12), 22, hint=Y)
    tray('line', 'cloth', 'warning', 'hips').lathe([[0.0505, 0.014], [0.054, 0.027], [0.0505, 0.04]], (-0.335, 0.49, 0.075), V(-1, 0, 0.12), 20, hint=Y)
    # ---------------------------------------------------------------- arms
    slv = tube([[*(a + V(-0.06, 0.01, 0)), 0.1], [*a, 0.112], [*mix(a, e, 0.5), 0.106], [*e, 0.098], [*mix(e, w, 0.5), 0.096], [*w, 0.078]], 6)
    along = lambda P: np.where((P - e) @ unit(ua + uf) < 0, (P - e) @ ua, (P - e) @ uf)
    sl = part('sleeves', 'cloth', 'shell', 3200, S.arm, slv, both=True, cell=0.0055)
    sl.bump(mirrored(lambda P: -(np.abs(np.sin(along(P) / 0.088 * math.pi)) ** 0.5 - 0.62) * 0.008))
    onarm = lambda t, lo, hi: region(lambda P: smax([slv.f(P) - t, -slv.f(P) - 0.014, lo - along(P), along(P) - hi], 0, 0.003), V(0.2, 0.38, -0.2), V(0.72, 1.1, 0.2))
    part('elbows', 'rubber', 'char', 2200, S.arm, onarm(0.008, -0.062, 0.05), both=True).bump(mirrored(lambda P: -(np.abs(np.sin(along(P) / 0.0235 * math.pi)) ** 0.7 - 0.6) * 0.011))
    q = part('arm bands', 'paint', 'hot', 1100, 'armL', onarm(0.014, -0.118, -0.088), both=True, cell=0.0046)
    q.skin = left('arm')
    fr = part('forearm shells', 'paint', 'shell', 2000, 'foreL', onarm(0.022, 0.068, 0.188), both=True)
    fr.skin = left('fore')
    tray('wrist rings', 'metal', 'gun', left('fore')).lathe([[0.07, -0.016], [0.098, -0.012], [0.102, 0.0], [0.098, 0.012], [0.07, 0.016]], w - uf * 0.012, uf, 24, True)
    M = np.column_stack([J.across, uf, np.cross(J.across, uf)])
    o = M[:, 2] if M[0, 2] > 0 else -M[:, 2]
    pc = mix(e, w, 0.6) + o * 0.11
    R = np.column_stack([np.cross(uf, o), uf, o])
    tray('wrist computers', 'paint', 'char', left('fore')).block(pc, (0.043, 0.05, 0.016), 0.008, R, True)
    S.light('screen', left('fore'), 'wrist screens').cube(pc + o * 0.0155, (0.032, 0.036, 0.002), R, True)
    S.fists('char', 'hot')
    # ---------------------------------------------------------------- legs and boots
    limb = tube([[0.135, 0.545, 0, 0.115, 0.13], [0.15, 0.47, 0.005, 0.14, 0.152], [0.172, 0.37, 0.014, 0.142, 0.15], [0.187, 0.27, 0.014, 0.134, 0.14], [0.194, 0.15, 0.004, 0.118, 0.122]], 7)
    lg = part('trousers', 'rubber', 'char', 4400, S.leg, limb, both=True, cell=0.0055)
    lg.add(ell((0, 0.52, 0.0), (0.225, 0.075, 0.17)), 0.03)
    lg.bump(lambda P: -(np.abs(np.sin(P[:, 1] / 0.03 * math.pi)) ** 0.7 - 0.6) * 0.011)
    lg.cut(slab(1, 0, 0.13))
    onleg = lambda t, *m: region(lambda P: smax([limb.f(P) - t, -limb.f(P) - 0.014, *[f(P) for f in m]], 0, 0.003), V(-0.05, 0.1, -0.22), V(0.42, 0.62, 0.24))
    part('thigh shells', 'paint', 'shell', 1700, S.leg, onleg(0.02, lambda P: np.abs(P[:, 1] - 0.44 + 0.1 * P[:, 2]) - 0.052, lambda P: 0.075 - P[:, 0]), both=True)
    part('shin shells', 'paint', 'shell', 2000, S.leg, onleg(0.022, lambda P: np.abs(P[:, 1] - 0.222) - 0.046, lambda P: 0.05 - P[:, 0]), both=True)
    part('shin bands', 'paint', 'hot', 1300, S.leg, onleg(0.026, lambda P: np.abs(P[:, 1] - 0.274) - 0.0085, lambda P: 0.05 - P[:, 0]), both=True, cell=0.0046)
    kp = tray('knee pads', 'paint', 'shade', S.leg)
    kp.slab([[-0.05, 0.045], [-0.074, 0.0], [-0.045, -0.055], [0.045, -0.055], [0.074, 0.0], [0.05, 0.045]], 0, 0.034, 'z', 0.014, True, at=(0.19, 0.333, 0.158), rot=turn(-8, 8, 0))
    yaw = turn(0, 14, 0)
    at = J.ankle * V(1, 0, 1)
    ft = tube([[0, 0.105, -0.09, 0.09, 0.085], [0, 0.11, -0.01, 0.115, 0.105], [0, 0.102, 0.085, 0.127, 0.092], [0, 0.092, 0.17, 0.127, 0.074], [0, 0.082, 0.222, 0.108, 0.056]], 6)
    pl = lambda s: s.moved(at, yaw)
    bt = part('boots', 'paint', 'shell', 3000, S.leg, both=True)
    bt.add(mir(pl(ft)))
    bt.add(mir(cyl(at + V(0, 0.09, 0), at + V(0, 0.19, 0), 0.132, 0.014, 0.138)), 0.03)
    bt.cut(slab(1, -1, 0.05), 0.0)
    bt.bump(mirrored(lambda P: -0.005 * np.exp(-((((P - at) @ yaw)[:, 2] - 0.075 - 0.3 * (P[:, 1] - 0.1)) / 0.004) ** 2)))
    sole = lambda g, y0, y1: region(lambda P: smax([ft.f(np.stack([P[:, 0], P[:, 1] * 0 + 0.09, P[:, 2]], 1)) - g, np.abs(P[:, 1] - (y0 + y1) / 2) - (y1 - y0) / 2], 0, 0.004), V(-0.19, -0.01, -0.24), V(0.19, 0.09, 0.36))
    part('soles', 'metal', 'gun', 1500, S.leg, pl(sole(0.024, 0.0, 0.042)), both=True)
    part('sole lights', 'light', 'screen', 1200, S.leg, pl(sole(0.018, 0.044, 0.056)), both=True, cell=0.0046)
    tc = tray('toe clamps', 'metal', 'char', S.leg)
    for x in (-0.062, 0.062):
        c = at + yaw @ V(x, 0.03, 0.262)
        tc.block(c, (0.026, 0.028, 0.034), 0.009, yaw, True)
    # ---------------------------------------------------------------- life support and thrusters
    pk = tray('pack', 'paint', 'shell', 'chest')
    pk.slab([[-0.2, 0.62], [0.2, 0.62], [0.255, 0.68], [0.255, 1.0], [0.2, 1.075], [-0.2, 1.075], [-0.255, 1.0], [-0.255, 0.68]], -0.475, -0.215, 'z', 0.022)
    tp = tray('pack top', 'paint', 'hot', 'chest')
    tp.slab([[-0.17, 1.062], [0.17, 1.062], [0.13, 1.12], [-0.13, 1.12]], -0.45, -0.25, 'z', 0.014)
    pdk = tray('pack dark', 'metal', 'char', 'chest')
    pdk.slab([[-0.13, 0.82], [0.13, 0.82], [0.15, 0.85], [0.15, 0.995], [0.12, 1.025], [-0.12, 1.025], [-0.15, 0.995], [-0.15, 0.85]], -0.482, -0.46, 'z', 0.004)
    for i in range(6):
        pdk.cube((0, 0.845 + i * 0.031, -0.487), (0.125, 0.008, 0.012), turn(-24, 0, 0))
    for s in (1, -1):
        S.light('screen', 'chest', 'pack lights').cube((s * 0.205, 0.92, -0.4755), (0.012, 0.075, 0.003))
    tk = tray('tanks', 'paint', 'hot', 'chest')
    for x in (0.085, -0.085):
        tk.lathe([[0, 0], [0.05, 0.012], [0.066, 0.04], [0.066, 0.115], [0.05, 0.145], [0, 0.157]], (x, 0.655, -0.5), Y, 18)
        pdk.lathe([[0.067, 0.05], [0.0715, 0.052], [0.0715, 0.066], [0.067, 0.068]], (x, 0.655, -0.5), Y, 18)
    th = tray('thruster arms', 'paint', 'shade', 'chest')
    th.slab([[0.24, 0.93], [0.34, 0.98], [0.4, 0.98], [0.4, 0.86], [0.33, 0.83], [0.24, 0.86]], -0.42, -0.29, 'z', 0.014, True)
    S.nozzle((0.372, 0.86, -0.355), V(0.12, -1, -0.12), 0.044, 'chest')
    S.nozzle((0.372, 0.925, -0.425), V(0.1, 0, -1), 0.03, 'chest')
    return S, dict(height=1.42)


# ===================================================================================== B: powered armour
def oct_(y, w, d, c=0.35, z=0.0, x=0.0, tilt=0.0):
    """Eight corners round a rectangle whose own corners are cut off."""
    a, b = w * (1 - c), d * (1 - c)
    return [[x + px, y + tilt * pz, z + pz] for px, pz in ((w, b), (a, d), (-a, d), (-w, b), (-w, -b), (-a, -d), (a, -d), (w, -b))]


def suitB():
    S = Suit()
    J, part, tray, left = S.J, S.part, S.tray, S.left
    a, e, w, ua, uf = S.a, S.e, S.w, S.ua, S.uf
    # ---------------------------------------------------------------- helmet: a prow with a slit
    hd = tray('helmet', 'paint', 'blue hull', 'head')
    hd.loft([oct_(1.175, 0.24, 0.24, 0.45, 0.0), oct_(1.215, 0.262, 0.262, 0.45, 0.0), oct_(1.27, 0.252, 0.262, 0.45, 0.0), oct_(1.335, 0.19, 0.19, 0.42, -0.03), oct_(1.362, 0.1, 0.11, 0.4, -0.045)])
    hd.loft([oct_(0.965, 0.2, 0.19, 0.45, -0.01), oct_(1.0, 0.232, 0.225, 0.45, -0.005), oct_(1.1, 0.24, 0.24, 0.45, 0.0)])
    tray('slot', 'paint', 'coal', 'head').loft([oct_(1.085, 0.222, 0.222, 0.45, 0.0), oct_(1.18, 0.222, 0.222, 0.45, 0.0)])
    # the face: a bar of light from cheek to cheek, brighter where the eyes are
    vz = S.light('screen', 'head', 'visor')
    vz.loft([[[x, yy, z] for x, z in ((0.238, 0.06), (0.238, 0.115), (0.128, 0.236), (-0.128, 0.236), (-0.238, 0.115), (-0.238, 0.06), (-0.2, 0.06), (0.2, 0.06))] for yy in (1.098, 1.17)])
    ey = S.light('warm', 'head', 'eyes')
    for s in (1, -1):
        ey.slab([[-0.036, -0.004], [0.036, -0.016], [0.036, 0.013], [-0.036, 0.019]], 0.232, 0.242, 'z', 0.002, at=(s * 0.066, 1.133, 0), rot=np.diag([-s, 1.0, 1.0]))
    br = tray('brow', 'paint', 'pale hull', 'head')
    br.loft([[[x, yy, z] for x, z in ((0.282 * k, 0.05), (0.282 * k, 0.13 * k), (0.15 * k, 0.292 * k), (-0.15 * k, 0.292 * k), (-0.282 * k, 0.13 * k), (-0.282 * k, 0.05), (-0.22, 0.05), (0.22, 0.05))] for yy, k in ((1.176, 1.0), (1.2, 1.02), (1.232, 0.95))])
    fin = tray('fins', 'paint', 'warning', 'head')
    fin.slab([[0.24, 1.255], [0.1, 1.375], [-0.2, 1.4], [-0.27, 1.27], [-0.1, 1.3]], -0.026, 0.026, 'x', 0.008)
    pods = tray('ear pods', 'metal', 'gun', 'head')
    pods.lathe([[0.066, 0], [0.066, 0.03], [0.05, 0.044], [0, 0.044]], (0.245, 1.1, -0.06), X, 8, True, hint=Y)
    S.light('hot', 'head', 'status lights').lathe([[0.024, 0.044], [0.018, 0.05], [0, 0.05]], (0.245, 1.1, -0.06), X, 8, True, hint=Y)
    # ---------------------------------------------------------------- the beard: vented plates, each hung from the last
    R = turn(-14, 0, 0)

    def bib(bone, c, top, bottom, high, thick, R, vents, colour='copper'):
        t = tray('beard plates', 'paint', colour, bone)
        t.slab([[-top, 0], [-bottom, -high], [bottom, -high], [top, 0], [top * 0.7, 0.018], [-top * 0.7, 0.018]], -thick, thick, 'z', 0.01, at=c, rot=R)
        d, g = tray('beard vents', 'paint', 'coal', bone), S.light('hot', bone, 'beard glow')
        for i in range(vents):
            y = -high * (i + 0.75) / (vents + 0.45)
            x = (top + (bottom - top) * -y / high) * 0.62
            d.cube(np.asarray(c) + R @ V(0, y, thick), (x, high / vents * 0.24, 0.006), R)
            g.cube(np.asarray(c) + R @ V(0, y, thick + 0.003), (x * 0.86, high / vents * 0.085, 0.006), R)
        return t

    bib('head', (0, 1.075, 0.232), 0.155, 0.142, 0.105, 0.04, turn(-6, 0, 0), 2)
    bib('beardA', (0, 0.955, 0.252), 0.128, 0.105, 0.12, 0.035, R, 3, 'dark copper')
    bib('beardB', (0, 0.825, 0.288), 0.095, 0.03, 0.15, 0.03, turn(-9, 0, 0), 3)
    sd = tray('beard sides', 'paint', 'dark copper', 'head')
    sd.slab([[-0.05, 0.02], [-0.035, -0.17], [0.02, -0.21], [0.05, -0.02], [0.03, 0.03]], -0.026, 0.026, 'z', 0.009, True, at=(0.196, 1.045, 0.2), rot=turn(-6, 38, 0))
    # ---------------------------------------------------------------- torso
    ch = tray('chest shell', 'paint', 'blue hull', 'chest')
    ch.loft([oct_(0.665, 0.265, 0.21, 0.4, 0.0), oct_(0.735, 0.325, 0.25, 0.4, 0.005), oct_(0.86, 0.335, 0.245, 0.42, 0.0), oct_(0.935, 0.29, 0.21, 0.42, -0.01), oct_(0.985, 0.215, 0.17, 0.42, -0.01)])
    pp = tray('chest plates', 'paint', 'pale hull', 'chest')
    pp.slab([[0.045, 0.71], [0.185, 0.725], [0.27, 0.8], [0.262, 0.905], [0.1, 0.93], [0.045, 0.88]], 0.232, 0.272, 'z', 0.013, True, rot=turn(0, 0, 0))
    wr = tray('warning strips', 'paint', 'warning', 'chest')
    wr.slab([[0.19, 0.842], [0.258, 0.842], [0.255, 0.872], [0.186, 0.872]], 0.27, 0.276, 'z', 0.001, True)
    ring = tray('core ring', 'metal', 'gun', 'chest')
    ring.lathe([[0.052, 0], [0.072, 0.0], [0.072, 0.034], [0.058, 0.044], [0.05, 0.03]], (0, 0.695, 0.215), V(0, -0.1, 1), 8, hint=Y)
    S.light('screen', 'chest', 'core').lathe([[0.052, 0.022], [0.034, 0.036], [0, 0.04]], (0, 0.695, 0.215), V(0, -0.1, 1), 8, hint=Y)
    core = Part('x', 'x')
    core.add(tube([[0, 0.98, -0.01, 0.2, 0.16], [0, 0.8, 0, 0.29, 0.2], [0, 0.65, 0.004, 0.25, 0.195], [0, 0.52, 0.0, 0.245, 0.19]], 6))
    bo = part('bellows', 'rubber', 'char', 2400, S.arm, core.shape())
    bo.bump(lambda P: -(np.abs(np.sin(P[:, 1] / 0.036 * math.pi)) ** 0.7 - 0.6) * 0.011)
    bo.cut(slab(1, 0, 0.475), 0.01)
    bo.cut(slab(1, 0.96, 2), 0.01)
    hp = tray('hip shell', 'paint', 'navy hull', 'hips')
    hp.loft([oct_(0.505, 0.255, 0.205, 0.4), oct_(0.54, 0.29, 0.225, 0.4), oct_(0.59, 0.285, 0.222, 0.4)])
    hp.slab([[-0.07, 0.6], [-0.09, 0.53], [-0.045, 0.415], [0.045, 0.415], [0.09, 0.53], [0.07, 0.6]], 0.2, 0.258, 'z', 0.014)
    wr2 = tray('hip strips', 'paint', 'warning', 'hips')
    wr2.slab([[-0.052, 0.565], [0.052, 0.565], [0.044, 0.535], [-0.044, 0.535]], 0.256, 0.264, 'z', 0.002)
    tray('hip plates', 'paint', 'pale hull', 'hips').slab([[-0.085, 0.595], [-0.1, 0.5], [-0.05, 0.41], [0.05, 0.41], [0.1, 0.5], [0.085, 0.595]], 0, 0.034, 'z', 0.012, True, at=(0.285, 0, 0.0), rot=turn(0, 90, 0))
    # ---------------------------------------------------------------- arms: slabs of shoulder, pistons, gauntlets
    slv = tube([[*(a + V(-0.06, 0.01, 0)), 0.095], [*a, 0.1], [*mix(a, e, 0.5), 0.084], [*e, 0.078], [*mix(e, w, 0.5), 0.08], [*w, 0.07]], 6)
    along = lambda P: np.where((P - e) @ unit(ua + uf) < 0, (P - e) @ ua, (P - e) @ uf)
    part('sleeves', 'rubber', 'char', 2600, S.arm, slv, both=True, cell=0.0055).bump(mirrored(lambda P: -(np.abs(np.sin(along(P) / 0.028 * math.pi)) ** 0.7 - 0.6) * 0.01))
    pa = tray('shoulder shells', 'paint', 'blue hull', left('arm'))
    c, Rz = a + V(0.055, 0.005, 0), turn(0, 0, -24)
    put_ = lambda rows: [[c + Rz @ np.array(q) for q in r] for r in rows]
    pa.loft(put_([oct_(-0.105, 0.128, 0.165, 0.4), oct_(-0.02, 0.15, 0.185, 0.4), oct_(0.07, 0.135, 0.165, 0.42), oct_(0.125, 0.07, 0.1, 0.4)]), both=True)
    tray('shoulder edges', 'paint', 'warning', left('arm')).loft(put_([oct_(-0.112, 0.134, 0.171, 0.4), oct_(-0.086, 0.14, 0.177, 0.4)]), both=True)
    lh = c + Rz @ V(0.02, 0.012, 0.176)
    tray('shoulder lamp houses', 'metal', 'char', left('arm')).block(lh, (0.056, 0.036, 0.02), 0.008, Rz, True)
    S.light('warm', left('arm')).block(lh + V(0, 0, 0.012), (0.045, 0.025, 0.013), 0.006, Rz, True)
    M = lambda way: np.column_stack([unit(np.cross(way, Z)), way, Z])
    fa = tray('gauntlets', 'paint', 'blue hull', left('fore'))
    m0 = M(uf)
    fa.loft([[e + m0 @ np.array(q) for q in r] for r in (oct_(0.045, 0.092, 0.095, 0.4), oct_(0.085, 0.118, 0.122, 0.4), oct_(0.185, 0.112, 0.114, 0.4), oct_(0.212, 0.09, 0.092, 0.4))], both=True)
    gp = tray('gauntlet plates', 'paint', 'pale hull', left('fore'))
    side = m0[:, 0] if m0[0, 0] > 0 else -m0[:, 0]
    F0 = np.column_stack([np.cross(uf, side), uf, side])
    gp.slab([[-0.06, 0.06], [0.06, 0.06], [0.078, 0.1], [0.06, 0.2], [-0.06, 0.2], [-0.078, 0.1]], 0.105, 0.136, 'z', 0.01, True, at=e, rot=F0)
    S.light('screen', left('fore'), 'gauntlet lights').cube(e + F0 @ V(0, 0.13, 0.137), (0.032, 0.012, 0.003), F0, True)
    dj = tray('elbow joints', 'metal', 'gun', left('arm'))
    dj.lathe([[0.0, -0.1], [0.05, -0.1], [0.062, -0.088], [0.062, 0.088], [0.05, 0.1], [0, 0.1]], e, Z, 12, True, hint=Y)
    S.fists('char', 'warning')
    # ---------------------------------------------------------------- legs
    limb = tube([[0.135, 0.535, 0, 0.1, 0.11], [0.15, 0.45, 0.005, 0.115, 0.125], [0.175, 0.35, 0.012, 0.11, 0.118], [0.19, 0.24, 0.01, 0.1, 0.105], [0.195, 0.14, 0.0, 0.1, 0.105]], 7)
    lg = part('trousers', 'rubber', 'char', 3400, S.leg, limb, both=True, cell=0.0055)
    lg.add(ell((0, 0.52, 0.0), (0.2, 0.06, 0.15)), 0.03)
    lg.bump(lambda P: -(np.abs(np.sin(P[:, 1] / 0.03 * math.pi)) ** 0.7 - 0.6) * 0.01)
    lg.cut(slab(1, 0, 0.12))
    th = tray('thigh shells', 'paint', 'navy hull', left('thigh'))
    th.loft([oct_(0.375, 0.115, 0.135, 0.4, 0.012, 0.185), oct_(0.44, 0.125, 0.145, 0.4, 0.008, 0.18), oct_(0.485, 0.1, 0.12, 0.4, 0.004, 0.185)], both=True)
    sn = tray('shin shells', 'paint', 'blue hull', left('shin'))
    sn.loft([oct_(0.115, 0.148, 0.16, 0.4, 0.0, 0.2), oct_(0.19, 0.15, 0.158, 0.4, 0.006, 0.198), oct_(0.275, 0.122, 0.135, 0.4, 0.012, 0.19)], both=True)
    tray('knee pads', 'paint', 'warning', left('shin')).slab([[-0.045, 0.06], [-0.068, 0.01], [-0.04, -0.075], [0.04, -0.075], [0.068, 0.01], [0.045, 0.06]], 0, 0.04, 'z', 0.014, True, at=(0.188, 0.315, 0.132), rot=turn(-6, 6, 0))
    tray('shin plates', 'paint', 'pale hull', left('shin')).slab([[-0.062, 0.225], [-0.085, 0.14], [0.085, 0.14], [0.062, 0.225]], 0.155, 0.18, 'z', 0.01, True, at=(0.199, 0, 0), rot=turn(0, 6, 0))
    yaw = turn(0, 12, 0)
    at = J.ankle * V(1, 0, 1)
    bt = tray('boots', 'paint', 'navy hull', S.leg)
    sec = lambda z, w_, h, c=0.3: [at + yaw @ V(x, y, z) for x, y in ((w_, 0.03), (w_, h * (1 - c)), (w_ * (1 - c), h), (-w_ * (1 - c), h), (-w_, h * (1 - c)), (-w_, 0.03))]
    bt.loft([sec(-0.17, 0.105, 0.12), sec(-0.1, 0.14, 0.17), sec(0.09, 0.146, 0.17), sec(0.2, 0.135, 0.11), sec(0.265, 0.1, 0.075)], both=True)
    so = tray('soles', 'metal', 'gun', S.leg)
    out_ = lambda k, y: [at + yaw @ V(x * k, y, z * k + 0.05 * (1 - k)) for x, z in ((0.155, 0.16), (0.118, 0.285), (-0.118, 0.285), (-0.155, 0.16), (-0.155, -0.12), (-0.11, -0.19), (0.11, -0.19), (0.155, -0.12))]
    so.loft([out_(0.97, 0.0), out_(1.0, 0.012), out_(1.0, 0.036)], both=True)
    cl = tray('toe clamps', 'paint', 'warning', S.leg)
    for x in (-0.062, 0.062):
        cl.slab([[0.22, 0.03], [0.305, 0.0], [0.315, 0.03], [0.25, 0.085], [0.2, 0.09]], x - 0.026, x + 0.026, 'x', 0.007, True, at=at, rot=yaw)
    # ---------------------------------------------------------------- the reactor on his back
    pk = tray('pack', 'paint', 'navy hull', 'chest')
    pk.loft([oct_(0.63, 0.2, 0.09, 0.4, -0.31), oct_(0.7, 0.25, 0.13, 0.4, -0.335), oct_(0.98, 0.25, 0.13, 0.4, -0.335), oct_(1.06, 0.17, 0.085, 0.4, -0.32)])
    fn, gl = tray('heat fins', 'metal', 'gun', 'chest'), S.light('hot', 'chest', 'heat')
    gl.cube((0, 0.83, -0.462), (0.105, 0.115, 0.006))
    for i in range(7):
        fn.cube((-0.096 + i * 0.032, 0.83, -0.478), (0.0075, 0.125, 0.026))
    st = tray('stacks', 'metal', 'char', 'chest')
    st.lathe([[0.05, 0], [0.05, 0.2], [0.062, 0.21], [0.062, 0.245], [0.046, 0.245], [0.042, 0.19], [0, 0.18]], (0.185, 0.98, -0.35), V(0.22, 1, -0.22), 8, True)
    S.light('hot', 'chest', 'stack glow').lathe([[0.041, 0.2], [0, 0.202]], (0.185, 0.98, -0.35), V(0.22, 1, -0.22), 8, True)
    pi = tray('back pistons', 'metal', 'pale steel', 'chest')
    pi.bar((0.27, 0.62, -0.2), (0.3, 0.92, -0.22), 0.017, 0.003, 10, True)
    tray('back barrels', 'metal', 'gun', 'chest').bar((0.27, 0.6, -0.2), (0.287, 0.78, -0.21), 0.028, 0.005, 10, True)
    return S, dict(height=1.42)


# ===================================================================================== C: a pressure hull with arms
def suitC():
    S = Suit()
    J, part, tray, left = S.J, S.part, S.tray, S.left
    a, e, w, ua, uf = S.a, S.e, S.w, S.ua, S.uf
    hc = V(0, 0.945, -0.02)
    egg = ell(hc, (0.375, 0.42, 0.335))
    pc, pw = V(0, 1.045, 0.215), unit(V(0, 0.1, 1))
    dist = lambda P: np.linalg.norm(np.cross(P - pc, pw), axis=1)
    hu = part('hull', 'paint', 'mustard', 4600, 'chest', egg)
    hu.cut(egg.grow(-0.02), 0.002)
    hu.cut(region(lambda P: np.maximum(dist(P) - 0.215, -(P - pc) @ pw - 0.12)), 0.004)
    hu.cut(slab(1, 0, 0.575), 0.005)
    hu.bump(lambda P: -0.005 * (np.exp(-(((P[:, 1] - 0.735) / 0.004) ** 2)) + np.exp(-(((P[:, 1] - 1.285) / 0.004) ** 2)) + np.exp(-((P[:, 0] / 0.004) ** 2)) * (P[:, 2] < 0) + np.exp(-(((P[:, 2] + 0.06) / 0.004) ** 2)) * (P[:, 1] > 0.735)))
    part('hull band', 'paint', 'coal', 2200, 'chest', region(lambda P: smax([egg.f(P) - 0.009, -egg.f(P) - 0.012, np.abs(P[:, 1] - 0.69) - 0.034], 0, 0.003), V(-0.42, 0.6, -0.4), V(0.42, 0.78, 0.36)))
    part('band lights', 'light', 'screen', 1500, 'chest', region(lambda P: smax([egg.f(P) - 0.013, -egg.f(P) - 0.012, np.abs(P[:, 1] - 0.69) - 0.0065, 0.2 - np.abs(P[:, 0])], 0), V(-0.42, 0.66, -0.4), V(0.42, 0.72, 0.36)), cell=0.0046)
    ln = part('lining', 'lining', 'coal', 700, 'chest', egg.grow(-0.03), cell=0.008)
    ln.cut(egg.grow(-0.045), 0)
    ln.cut(region(lambda P: 0.12 - P[:, 2]), 0)
    # ---------------------------------------------------------------- the porthole
    pr = tray('port ring', 'metal', 'shade', 'chest')
    pr.lathe([[0.2, -0.03], [0.262, -0.05], [0.262, 0.018], [0.25, 0.034], [0.214, 0.04], [0.204, 0.028], [0.204, -0.02]], pc, pw, 44, hint=Y)
    pb = tray('port bolts', 'metal', 'char', 'chest')
    for i in range(12):
        q = about(pw, i * 30 + 15) @ unit(np.cross(pw, X))
        pb.bolts([pc + q * 0.236 + pw * 0.036], pw, 0.0135, 0.012, sides=6)
    g = np.linspace(0, 1, 7)
    tray('glass', 'glass', '#ffffff', 'chest').lathe([[0.207 * math.cos(t * math.pi / 2), 0.03 + 0.078 * math.sin(t * math.pi / 2)] for t in g], pc, pw, 32, hint=Y)
    inside = region(lambda P: np.maximum(egg.f(P) + 0.03, -1 - P[:, 1]) * (P[:, 2] < 0.2) + np.maximum(dist(P) - 0.2, (P - pc) @ pw - 0.03 - 0.05 * np.maximum(1 - (dist(P) / 0.2) ** 2, 0)) * (P[:, 2] >= 0.2), V(-0.4, 0.7, -0.4), V(0.4, 1.4, 0.4))
    k = 1.62
    S.face(k, (0, 1.075 - 0.122 * k, 0.045), inside)
    # ---------------------------------------------------------------- on top: hatch, light bar, sensor mast
    hc2 = tray('hatch', 'paint', 'shade', 'chest')
    hc2.lathe([[0.15, -0.03], [0.158, 0.0], [0.15, 0.022], [0.13, 0.03], [0.0, 0.036]], (0, 1.342, -0.05), V(0, 1, -0.1), 28)
    hb = tray('hatch wheel', 'metal', 'hot', 'chest')
    hb.hoop((0, 1.392, -0.055), V(0, 1, -0.1), 0.066, 0.0095, 20, 6)
    for q in (0, 60, 120):
        d = turn(0, q, 0) @ V(0.066, 0, 0)
        hb.bar(V(0, 1.392, -0.055) - d, V(0, 1.392, -0.055) + d, 0.0065, 0, 6)
    hb.bar((0, 1.37, -0.053), (0, 1.4, -0.056), 0.014, 0.003, 10)
    lb = tray('light bar', 'metal', 'char', 'chest')
    lb.sweep([[-0.26, 1.245, 0.12, 0.018, 0.018], [-0.15, 1.33, 0.185, 0.018, 0.018], [0, 1.355, 0.2, 0.018, 0.018], [0.15, 1.33, 0.185, 0.018, 0.018], [0.26, 1.245, 0.12, 0.018, 0.018]], None, Y, 8)
    for x, y, z, t in ((0.078, 1.352, 0.195, 8), (0.215, 1.288, 0.158, 26)):
        d = unit(V(math.sin(math.radians(t)), -0.12, math.cos(math.radians(t))))
        lb.lathe([[0.03, -0.03], [0.052, 0.0], [0.055, 0.038], [0.047, 0.038], [0.045, 0.026], [0, 0.026]], V(x, y, z), d, 18, True, hint=Y)
        S.light('warm', 'chest').lathe([[0.045, 0.026], [0.03, 0.04], [0, 0.045]], V(x, y, z), d, 16, True, hint=Y, soft=80)
    ms = tray('mast', 'metal', 'char', 'chest')
    ms.bar((-0.2, 1.24, -0.16), (-0.225, 1.47, -0.19), 0.011, 0.002, 8)
    ms.block((-0.23, 1.5, -0.18), (0.034, 0.024, 0.045), 0.009)
    S.light('hot', 'chest', 'camera eye').lathe([[0.015, 0], [0.01, 0.007], [0, 0.009]], (-0.23, 1.5, -0.135), Z, 12, hint=Y)
    # ---------------------------------------------------------------- the skirt, where the legs come out
    core = Part('x', 'x')
    core.add(ell((0, 0.575, -0.01), (0.31, 0.12, 0.265)))
    part('hip hull', 'paint', 'coal', 2400, 'hips', core.shape()).bump(lambda P: -(np.abs(np.sin(P[:, 1] / 0.03 * math.pi)) ** 0.7 - 0.6) * 0.009)
    # ---------------------------------------------------------------- ball joints, ring by ring
    def limb(rows, bone, ring_bone=None):
        """rows: point, radius, colour; a ball for each and a steel ring where two of them meet."""
        for (p, r, col, bn) in rows:
            tray('balls', 'paint', col, left(bn)).ball(p, r, 22, 10, True)

    def ring(p, way, r, bn, colour='shade', wide=0.02):
        tray('joint rings', 'metal', colour, left(bn)).lathe([[r * 0.7, -wide], [r - 0.006, -wide], [r, -wide + 0.006], [r, wide - 0.006], [r - 0.006, wide], [r * 0.7, wide]], p, way, 24, True, hint=Z if abs(way[2]) < 0.8 else Y)

    limb([(a + V(0.005, 0, 0), 0.128, 'mustard', 'arm'), (mix(a, e, 0.58), 0.104, 'mustard', 'arm'), (e, 0.094, 'coal', 'fore'), (mix(e, w, 0.55), 0.1, 'mustard', 'fore')], None)
    ring(a - ua * 0.0 + V(-0.035, 0.02, 0), unit(V(1, -0.25, 0)), 0.137, 'arm', 'shade', 0.024)
    ring(mix(a, e, 0.3), ua, 0.112, 'arm', 'coal')
    ring(mix(a, e, 0.86), ua, 0.1, 'arm')
    ring(mix(e, w, 0.24), uf, 0.099, 'fore')
    ring(mix(e, w, 0.94), uf, 0.09, 'fore', 'shade', 0.026)
    # claws: three fingers round what he holds
    J2 = J
    wr = tray('claw palms', 'metal', 'gun', left('hand'))
    wr.lathe([[0.0, 0.0], [0.062, 0.0], [0.07, 0.02], [0.056, 0.05], [0.0, 0.056]], w + uf * 0.012, uf, 16, True, hint=Z)
    cw, pv = tray('claws', 'paint', 'hot', left('hand')), tray('claw pins', 'metal', 'char', left('hand'))
    G, pm, ac = J2.fist, J2.palm, J2.across
    for o, sgn in ((-0.036, 1), (0.036, 1), (0.0, -1)):
        root = w + uf * 0.045 + ac * o - pm * sgn * 0.05
        M = np.column_stack([-pm * sgn, uf, ac])
        cw.slab([[-0.016, -0.012], [0.018, -0.012], [0.046, 0.045], [0.034, 0.098], [-0.026, 0.138], [-0.034, 0.122], [0.004, 0.088], [0.012, 0.05]], -0.017, 0.017, 'z', 0.005, True, at=root, rot=M)
        pv.bar(root - ac * 0.024, root + ac * 0.024, 0.0135, 0.003, 10, True)
    # ---------------------------------------------------------------- legs and boots
    h, kn, an = V(0.155, 0.47, 0), J.knee, J.ankle
    limb([(h, 0.13, 'mustard', 'thigh'), (kn + V(0, 0.01, 0.0), 0.108, 'coal', 'shin'), (V(0.194, 0.22, 0.004), 0.112, 'mustard', 'shin')], None)
    ring(mix(h, kn, 0.62), unit(kn - h), 0.12, 'thigh')
    ring(V(0.19, 0.262, 0.012), Y, 0.114, 'shin')
    ring(V(0.195, 0.15, 0.0), Y, 0.112, 'shin', 'shade', 0.024)
    yaw, at = turn(0, 14, 0), an * V(1, 0, 1)
    ft = ell((0, 0.075, 0.055), (0.148, 0.105, 0.2))
    bt = part('boots', 'paint', 'mustard', 2400, S.leg, ft.moved(at, yaw), both=True)
    bt.cut(slab(1, -1, 0.045), 0.0)
    sole = region(lambda P: smax([((P[:, 0] / 0.158) ** 2 + ((P[:, 2] - 0.055) / 0.21) ** 2) ** 0.5 * 0.17 - 0.17, np.abs(P[:, 1] - 0.024) - 0.024], 0, 0.006), V(-0.18, -0.01, -0.18), V(0.18, 0.06, 0.29))
    part('soles', 'rubber', 'coal', 1500, S.leg, sole.moved(at, yaw), both=True)
    part('boot bands', 'paint', 'coal', 1200, S.leg, region(lambda P: smax([ft.f(P) - 0.008, -ft.f(P) - 0.01, np.abs(P[:, 2] - 0.13) - 0.017, 0.045 - P[:, 1]], 0), V(-0.18, 0, 0.08), V(0.18, 0.2, 0.18)).moved(at, yaw), both=True, cell=0.0046)
    # ---------------------------------------------------------------- ducted fans and air at the back
    dc = V(0.355, 1.06, -0.2)
    dw = unit(V(0.25, 0.2, -1))
    tray('fan ducts', 'paint', 'shade', 'chest').lathe([[0.084, -0.07], [0.104, -0.055], [0.112, 0.0], [0.102, 0.075], [0.09, 0.075], [0.088, -0.04]], dc, dw, 26, True, hint=Y)
    fb = tray('fan blades', 'metal', 'char', 'chest')
    fb.lathe([[0, -0.03], [0.024, -0.02], [0.026, 0.02], [0, 0.05]], dc, dw, 12, True, hint=Y)
    u = unit(np.cross(dw, Y))
    for i in range(5):
        q = about(dw, i * 72)
        fb.cube(dc + q @ (u * 0.056), (0.033, 0.017, 0.0035), q @ np.column_stack([u, np.cross(dw, u), dw]) @ about(X, 28), True)
    tray('duct arms', 'metal', 'gun', 'chest').bar((0.25, 1.05, -0.17), (0.3, 1.055, -0.185), 0.036, 0.006, 12, True)
    tk = tray('tanks', 'paint', 'shell', 'chest')
    for y, z in ((0.84, -0.39), (1.0, -0.4)):
        tk.lathe([[0, -0.2], [0.05, -0.19], [0.078, -0.155], [0.078, 0.155], [0.05, 0.19], [0, 0.2]], (0, y, z), X, 20, hint=Y)
        S.light('screen', 'chest', 'tank lights').lathe([[0.0785, -0.012], [0.081, -0.008], [0.081, 0.008], [0.0785, 0.012]], (0, y, z), X, 20, hint=Y)
        for x in (-0.11, 0.11):
            tray('tank straps', 'metal', 'char', 'chest').lathe([[0.078, -0.014], [0.084, -0.012], [0.084, 0.012], [0.078, 0.014]], (x, y, z), X, 20, hint=Y)
    return S, dict(height=1.42)


def make_(fn):
    S, extra = fn()
    return S.J, S.B.parts, dict(face=(1.14, 1.2), hold=0.07, long=0.42, tool='line', **extra)
