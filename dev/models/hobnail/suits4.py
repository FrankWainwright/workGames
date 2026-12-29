# The dwarves of the game: three variations on G, the work suit with armoured shoulders and hydraulic arms. Each finds another place for the beard:
#   J  behind glass: a visor that goes down to the chest
#   K  outside: copper plates under a flat-plated window helmet; white, blue and yellow
#   L  in a glass tube of its own; safety orange, bars over the visor, a drill for a right hand, crawler boots
import math

import numpy as np

import suits
import suits2
import suits3
from engine import V, ell, mix, region, slab, spline, turn, unit
from solid import INK
from suits import Suit, X, Y, Z, oct_, plait
from suits3 import ARM_E, BEARD_B, FOOT_A, HELM_A, JETS_A, SCREEN, SHOULDER_B, WAIST_E, join, pick

LEG_A = 'trousers, thigh shells, shin shells, shin bands, knee pads'
PACK_A = 'pack, pack top, pack dark, pack lights, tanks'
HIPS_B = 'hip shell, hip plates, hip strips'


def dyed(fn, **dye):
    old = dict(INK)
    INK.update({k.replace('_', ' '): INK.get(v, v) for k, v in dye.items()})
    try:
        return fn()
    finally:
        INK.clear()
        INK.update(old)


def shift(parts, d, *names):
    for p in parts:
        if p.name in names:
            p.P = [q + np.asarray(d) for q in p.P]
    return parts


def one_side(parts, sign, *names):
    """Only his left (1) or right (-1) half of these trays."""
    out = []
    for p in parts:
        if p.name in names:
            keep = [i for i, q in enumerate(p.P) if q[:, 0].mean() * sign > 0]
            at, n = np.cumsum([0] + [len(q) for q in p.P]), 0
            T = []
            for i in keep:
                T.append(p.T[i] - at[i] + n)
                n += len(p.P[i])
            p.P, p.N, p.UV, p.C, p.T, p.n = [p.P[i] for i in keep], [p.N[i] for i in keep], [p.UV[i] for i in keep], [p.C[i] for i in keep], T, n
        if not hasattr(p, 'P') or p.P:
            out.append(p)
    return out


# ===================================================================================== J
def helmet_long():
    S = Suit()
    part, tray = S.part, S.tray
    hc = V(0, 1.1, 0.0)
    eg = ell(hc, (0.29, 0.325, 0.29))
    win = lambda P, g=0.0: (np.abs(P[:, 0] / (0.226 + g)) ** 3.4 + np.abs((P[:, 1] - 1.095) / (0.232 + g)) ** 3.4) ** (1 / 3.4) - 1
    sh = part('helmet', 'paint', 'shell', 4200, 'head', eg)
    sh.cut(eg.grow(-0.02), 0.002)
    sh.cut(region(lambda P: np.maximum(win(P, 0.004) * 0.22, 0.0 - P[:, 2])), 0.003)
    sh.cut(region(lambda P: P[:, 1] + 0.35 * P[:, 2] - 0.93), 0.004)
    sh.bump(lambda P: -0.004 * np.exp(-((np.abs(np.abs(P[:, 0]) - 0.115) / 0.0038) ** 2)) * (P[:, 2] < 0.06) - 0.004 * np.exp(-(((P[:, 2] + 0.03) / 0.0038) ** 2)))
    part('visor frame', 'paint', 'char', 2400, 'head', region(lambda P: np.max([eg.f(P) - 0.015, -eg.f(P) - 0.014, np.abs(win(P, 0.012) * 0.22) - 0.016, 0.01 - P[:, 2]], 0), V(-0.33, 0.8, 0), V(0.33, 1.46, 0.32)), cell=0.0044)
    part('glass', 'glass', '#ffffff', 700, 'head', region(lambda P: np.max([np.abs(eg.f(P) + 0.003) - 0.0025, win(P, 0.005) * 0.22, -P[:, 2]], 0), V(-0.29, 0.8, 0), V(0.29, 1.4, 0.3)))
    ln = part('lining', 'lining', 'coal', 700, 'head', eg.grow(-0.022), cell=0.007)
    ln.cut(eg.grow(-0.034), 0)
    ln.cut(region(lambda P: 0.1 - P[:, 2]), 0)
    k = 1.66
    S.face(k, (0, 1.172 - 0.122 * k, -0.03), eg.grow(-0.026))
    # more beard than any helmet was made for: it fills the glass to the bottom
    bd = part('beard', 'hair', suits.HAIR['beard'], 3200, 'head', region(lambda P: np.max([eg.f(P) + 0.03, P[:, 1] - 1.015 - 0.42 * np.abs(P[:, 0]) + 0.5 * np.maximum(0.15 - P[:, 2], 0), 0.02 - P[:, 2]], 0), V(-0.28, 0.8, 0), V(0.28, 1.2, 0.27)))
    bd.bump(lambda P: (np.abs(np.modf(np.arctan2(P[:, 0], 1.2 - P[:, 1]) * 5.2 + 0.25 * np.sin(P[:, 1] * 34) + 50)[0] - 0.5) * 2) ** 1.7 * 0.017)
    cr = tray('crest', 'paint', 'hot', 'head')
    cr.sweep([[0, 1.1 + 0.329 * math.sin(q), 0.294 * math.cos(q), 0.046, 0.014] for q in np.linspace(math.radians(62), math.radians(158), 12)], [[1, -1], [0.75, 1], [-0.75, 1], [-1, -1]], X, curve=False)
    for x in (0.105,):
        n = unit(V(x / 0.29**2, 0.262 / 0.325**2, 0.12 / 0.29**2))
        c = V(x, 1.1 + 0.27, 0.12)
        tray('lamp house', 'metal', 'char', 'head').lathe([[0.03, -0.06], [0.05, -0.02], [0.053, 0.03], [0.044, 0.03], [0.042, 0.018], [0, 0.018]], c + n * 0.022, V(0.1, 0.05, 1), 18, True, hint=Y)
        S.light('warm', 'head').lathe([[0.042, 0.018], [0.028, 0.032], [0, 0.037]], c + n * 0.022, V(0.1, 0.05, 1), 16, True, hint=Y, soft=80)
    ep, er = tray('ear pods', 'paint', 'shade', 'head'), tray('ear rings', 'paint', 'hot', 'head')
    ep.lathe([[0.1, -0.03], [0.1, 0.018], [0.084, 0.036], [0.05, 0.036], [0.046, 0.026], [0, 0.026]], (0.278, 1.12, -0.04), X, 24, True, hint=Y)
    er.lathe([[0.103, -0.004], [0.106, 0.0], [0.106, 0.01], [0.103, 0.014]], (0.278, 1.12, -0.04), X, 24, True, hint=Y)
    S.light('screen', 'head', 'status lights').lathe([[0.03, 0.026], [0.024, 0.032], [0, 0.033]], (0.278, 1.12, -0.04), X, 14, True, hint=Y)
    an = tray('aerial', 'metal', 'char', 'head')
    an.bar((0.305, 1.17, -0.06), (0.312, 1.25, -0.08), 0.013, 0.003, 10)
    an.bar((0.312, 1.25, -0.08), (0.32, 1.5, -0.11), 0.0055, 0.001, 6)
    S.light('hot', 'head', 'aerial tip').ball((0.3205, 1.505, -0.111), 0.0125, 10, 6)
    # the collar leans forward to make room
    ax, c = unit(V(0, 1, 0.35)), V(0, 0.93, 0.0)
    tray('neck ring', 'metal', 'gun', 'chest').lathe([[0.2, -0.026], [0.283, -0.026], [0.292, -0.018], [0.292, 0.016], [0.283, 0.024], [0.2, 0.024]], c, ax, 44)
    lt = tray('neck latches', 'paint', 'hot', 'chest')
    M = np.column_stack([X, ax, np.cross(X, ax)])
    for d in (0, 48, -48, 130, -130):
        R = M @ turn(0, d, 0)
        lt.block(c + R @ V(0, 0, 0.294), (0.029, 0.019, 0.012), 0.005, R)
    # and the chest is cut to match
    ch = tray('chest shell', 'paint', 'shell', 'chest')
    ch.loft([oct_(0.645, 0.27, 0.215, 0.4), oct_(0.72, 0.325, 0.25, 0.4, 0.005), oct_(0.83, 0.338, 0.252, 0.42, 0.0, 0.0, -0.16), oct_(0.905, 0.31, 0.248, 0.42, 0.0, 0.0, -0.35)])
    return S.B.parts


def suitJ():
    A = shift(pick(suits.suitA, ', '.join((SCREEN, FOOT_A, JETS_A, LEG_A, PACK_A, 'umbilicals'))), (0, -0.085, 0.0), *SCREEN.split(', '), 'umbilicals')
    B = pick(suits.suitB, 'bellows, ' + HIPS_B + ', ' + SHOULDER_B, blue_hull='shell', navy_hull='char', pale_hull='shade', warning='hot')
    E = pick(suits2.suitE, ARM_E + ', arm stencils, ' + WAIST_E, plant='shell', coal='hot')
    return join(helmet_long(), A, B, E)


def suitJ2():
    """J for snow: safety orange where he was white, and only the helmet left white."""
    red = '#ff7418'
    head = [p for p in helmet_long() if p.name != 'chest shell']
    body = [p for p in dyed(helmet_long, shell=red) if p.name == 'chest shell']
    A = shift(pick(suits.suitA, ', '.join((SCREEN, FOOT_A, JETS_A, LEG_A, PACK_A, 'umbilicals')), shell=red, hot='shell'), (0, -0.085, 0.0), *SCREEN.split(', '), 'umbilicals')
    B = pick(suits.suitB, 'bellows, ' + HIPS_B + ', ' + SHOULDER_B, blue_hull=red, navy_hull='char', pale_hull='shade', warning='shell')
    E = pick(suits2.suitE, ARM_E + ', arm stencils, ' + WAIST_E, plant=red, coal='shell')
    return join(head, body, A, B, E)


# ===================================================================================== K
def suitK():
    H = dyed(suits3.helmet_window, plant='cobalt')
    B = pick(suits.suitB, 'chest shell, chest plates, warning strips, bellows, ' + ', '.join((HIPS_B, BEARD_B)), blue_hull='shell', navy_hull='char', pale_hull='cobalt')
    for p in B:
        if p.name in ('beard plates', 'beard vents', 'beard glow') and p.skin(np.zeros((1, 3))).keys() == {'head'}:
            p.P = [q - V(0, 0.022, 0) for q in p.P]
    B += pick(suits.suitB, SHOULDER_B, blue_hull='cobalt')
    E = pick(suits2.suitE, ARM_E + ', arm stencils, ' + WAIST_E, plant='shell', coal='cobalt')
    A = pick(suits.suitA, ', '.join((FOOT_A, JETS_A, LEG_A, PACK_A, 'neck ring, umbilicals, wrist computers, wrist screens')), hot='warning', char='char')
    return join(H, B, E, A, suits3.sockets('gun', 0.272))


# ===================================================================================== L
def beard_tube():
    S = Suit()
    tray, J = S.tray, S.J
    top, low = V(0, 0.955, 0.292), V(0, 0.655, 0.322)
    way = unit(low - top)
    L = float(np.linalg.norm(low - top))
    b = 'beardA'
    tray('glass', 'glass', '#ffffff', b).lathe([[0.074, 0.02], [0.076, L * 0.5], [0.074, L - 0.02]], top, way, 22, hint=Z)
    hair = tray('tube beard', 'hair', suits.HAIR['beard'], b)
    for n, r in enumerate(plait(lambda k: (top + way * L * (0.02 + 0.93 * k), 0.032 * (1 - 0.25 * k)))):
        s = spline(np.column_stack([r, np.linspace(0.029, 0.021, len(r))]), 2)
        s[:, 3] *= 1 + 0.05 * np.cos(np.arange(len(s)) * math.pi)
        hair.sweep(s, None, X, 9, curve=False, colour=('#e2701f', '#f08a34', '#c8551a')[n])
    # a dark cradle behind it, or orange hair on an orange suit is not seen
    cr = tray('tube cradle', 'paint', 'coal', 'chest')
    cr.slab([[-0.098, 0.64], [0.098, 0.64], [0.118, 0.67], [0.118, 0.905], [0.085, 0.93], [-0.085, 0.93], [-0.118, 0.905], [-0.118, 0.67]], 0.19, 0.268, 'z', 0.008)
    cp = tray('tube caps', 'metal', 'gun', b)
    cp.lathe([[0.05, -0.03], [0.086, -0.02], [0.09, 0.0], [0.09, 0.026], [0.074, 0.032]], top, way, 24, hint=Z)
    cp.lathe([[0.074, -0.034], [0.09, -0.028], [0.09, 0.0], [0.07, 0.026], [0.03, 0.034], [0, 0.034]], low, way, 24, hint=Z)
    rg = tray('tube rings', 'paint', 'shell', b)
    rg.lathe([[0.09, 0.006], [0.0935, 0.009], [0.0935, 0.018], [0.09, 0.021]], top, way, 24, hint=Z)
    rg.lathe([[0.09, -0.02], [0.0935, -0.017], [0.0935, -0.008], [0.09, -0.005]], low, way, 24, hint=Z)
    S.light('screen', b, 'tube light').lathe([[0.028, 0.034], [0.02, 0.041], [0, 0.043]], low, way, 14, hint=Z)
    # a screen on one side of his chest, dials on the other
    db = tray('chest boxes', 'paint', 'char', 'chest')
    R = turn(-3, 24, 0)
    c = V(0.212, 0.825, 0.236)
    db.slab([[-0.07, -0.055], [0.07, -0.055], [0.07, 0.04], [0.052, 0.058], [-0.07, 0.058]], -0.02, 0.022, 'z', 0.008, at=c, rot=R)
    sc = S.light('screen', 'chest', 'display')
    for i, h in enumerate((0.03, 0.055, 0.04, 0.07, 0.048)):
        sc.cube(c + R @ V(-0.044 + i * 0.022, -0.038 + h / 2, 0.023), (0.007, h / 2, 0.002), R)
    q = V(-0.212, 0.825, 0.236)
    R = turn(-3, -24, 0)
    db.slab([[-0.07, -0.055], [0.07, -0.055], [0.07, 0.058], [-0.052, 0.058], [-0.07, 0.04]], -0.02, 0.022, 'z', 0.008, at=q, rot=R)
    kn = tray('control knobs', 'metal', 'shade', 'chest')
    for x, y, r in ((-0.03, 0.014, 0.027), (0.034, 0.02, 0.019), (0.034, -0.03, 0.013), (-0.004, -0.034, 0.013)):
        kn.bar(q + R @ V(x, y, 0.02), q + R @ V(x, y, 0.042), r, 0.004, 14)
    S.light('hot', 'chest', 'control lights').cube(q + R @ V(-0.044, -0.034, 0.024), (0.013, 0.011, 0.006), R)
    # bars over the visor
    bars = tray('guard bars', 'metal', 'gun', 'head')
    for x in (0.112, -0.112):
        bars.pipe([[x, 0.985, 0.262], [x, 1.07, 0.303], [x, 1.2, 0.305], [x, 1.33, 0.235], [x, 1.42, 0.09], [x, 1.42, -0.08], [x, 1.32, -0.215]], 0.0135, 9, seg=6)
    bars.bar((-0.112, 1.405, 0.13), (0.112, 1.405, 0.13), 0.0115, 0.001, 9)
    bars.bar((-0.112, 1.42, -0.06), (0.112, 1.42, -0.06), 0.0115, 0.001, 9)
    lb = tray('work lamps', 'metal', 'coal', 'head')
    for x in (0.066, 0.0, -0.066):
        lb.block((x, 1.435, 0.13), (0.029, 0.026, 0.03), 0.007)
        S.light('warm', 'head').block((x, 1.435, 0.152), (0.022, 0.019, 0.012), 0.005)
    # the drill
    w, uf = J.wrist * V(-1, 1, 1), J.fore * V(-1, 1, 1)
    hint = Z
    ck = tray('drill chuck', 'metal', 'gun', 'handR')
    ck.lathe([[0.0, 0.0], [0.07, 0.0], [0.088, 0.02], [0.088, 0.055], [0.098, 0.06], [0.098, 0.082], [0.07, 0.092], [0, 0.092]], w + uf * 0.005, uf, 20, hint=hint)
    tray('drill band', 'paint', 'shell', 'handR').lathe([[0.0885, 0.028], [0.0915, 0.031], [0.0915, 0.044], [0.0885, 0.047]], w + uf * 0.005, uf, 20, hint=hint)
    dr = tray('drill', 'metal', 'pale steel', 'handR')
    dr.lathe([[0.082, 0.092], [0.066, 0.17], [0.036, 0.26], [0, 0.325]], w + uf * 0.005, uf, 18, hint=hint, soft=60)
    u = unit(np.cross(uf, Z))
    v = np.cross(uf, u)
    for s in (0, 1):
        rows = []
        for t in np.linspace(0, 1, 44):
            a = t * math.tau * 2.1 + s * math.pi
            r = np.interp(0.1 + t * 0.2, [0.092, 0.17, 0.26, 0.325], [0.082, 0.066, 0.036, 0.0]) + 0.002
            rows.append([*(w + uf * (0.105 + t * 0.2) + (u * math.cos(a) + v * math.sin(a)) * r), 0.012 * (1 - 0.55 * t)])
        tray('drill flutes', 'metal', 'gun', 'handR').sweep(rows, None, Z, 6, curve=False)
    return S.B.parts


def suitL():
    red = '#ff7418'
    head = pick(suits.suitA, HELM_A.replace(', lamps', '').replace(', lamp house', '').replace(', aerial, aerial tip', ''), hot=red)
    A = pick(suits.suitA, ', '.join((LEG_A, PACK_A, JETS_A)), shell=red, hot='shell', shade='char')
    B = pick(suits.suitB, 'chest shell, bellows, ' + ', '.join((HIPS_B, SHOULDER_B)), blue_hull=red, navy_hull='char', pale_hull=red, warning='shell')
    E = pick(suits2.suitE, ARM_E + ', ' + WAIST_E, plant=red, coal='shell')
    E = one_side(E, 1, 'claw palms', 'claws', 'claw tips', 'claw pins')
    D = pick(suits2.suitD, 'track links, track frames, track wheels', crab=red)
    return join(head, A, B, E, D, beard_tube())
