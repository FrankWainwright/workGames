# What the machines of Hobnail have in common: beams, cabins, feet, engines, lamps. t is a rigged.Machine.
import math

import numpy as np

from rigged import V, X, Y, Z, about, turn, unit


def beam(t, bone, a, b, side, marks, wide, colour, name='beams', edge=None, plate=None, both=False, mat=None):
    """A box girder from joint to joint. marks: (how far along, metres above the line, metres below it), from 0 to 1 and beyond.
    plate: a second colour, laid on both cheeks a little smaller."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = float(np.linalg.norm(b - a))
    line = [[k * L, u] for k, u, _ in marks] + [[k * L, -d] for k, _, d in marks[::-1]]
    e = wide * 0.16 if edge is None else edge
    s = t.tray(name, mat, colour, bone) if mat else t.paint(name, colour, bone)
    s.arm(a, b, side, line, wide, e, both)
    if plate:
        mid = np.mean(line, 0)
        inner = [[mid[0] + (x - mid[0]) * 0.86, mid[1] + (y - mid[1]) * 0.62] for x, y in line]
        t.paint(name + ' cheeks', plate, bone).arm(a, b, side, inner, wide * 1.05, e * 0.4, both)
    return s


def foot(t, bone, ankle, r, sole, colour='dark iron', pad='iron', toes=4, high=None, turned=45, both=False, shape='toes'):
    """A pad that stands flat under an ankle joint; the ground is `sole` below it."""
    a = np.asarray(ankle, float)
    g = a - Y * sole
    h = high or sole * 0.34
    m = t.metal('feet', pad, bone)
    m.lathe([[r * 0.98, 0], [r, h * 0.3], [r * 0.86, h], [r * 0.46, h * 1.5], [r * 0.34, sole * 0.96], [0, sole * 0.96]], g, Y, 16, both)
    d = t.metal('foot rings', colour, bone)
    d.lathe([[r * 0.9, h * 0.86], [r * 0.93, h * 1.06], [r * 0.7, h * 1.5], [r * 0.62, h * 1.36]], g, Y, 16, both)
    d.ball(a, r * 0.36, 14, 8, both)
    for i in range(toes):
        q = math.radians(turned + i * 360 / toes)
        o = V(math.sin(q), 0, math.cos(q))
        R = np.column_stack([np.cross(Y, o), Y, o])
        t.metal('toes', pad, bone).slab([[r * 0.6, 0], [r * 1.42, 0], [r * 1.5, h * 0.35], [r * 1.12, h * 1.05], [r * 0.6, h * 1.25]], -r * 0.2, r * 0.2, 'x', r * 0.03, both, at=g, rot=R)
    return t


def lampbar(t, bone, c, n, gap, r, way=(0, 0, 1), across=(1, 0, 0), both=False, ring='dark iron'):
    for i in range(n):
        t.lamp(np.asarray(c, float) + unit(np.asarray(across, float)) * (i - (n - 1) / 2) * gap, way, r, 'glow', bone, both, ring)
    return t


def cabin(t, bone, c, half, colour, frame='dark iron', slope=0.3, roof=None, rot=None, both=False, nose=0.0, back=True):
    """A cab one looks out of: a floor pan, posts, dark panes all round and a roof that overhangs. c is the middle of its floor;
    slope: how far the windscreen leans, as a share of its height; nose: how far its foot sticks out."""
    w, h, d = half
    c, R = np.asarray(c, float), np.eye(3) if rot is None else rot
    H = 2 * h
    side = [[-d, 0], [d + nose * d, 0], [d + nose * d, H * 0.3], [d - slope * H * 0.62, H], [-d, H]]  # z, y
    t.paint('cabs', colour, bone).slab([[-d, 0], [d + nose * d, 0], [d + nose * d * 1.02, H * 0.34], [-d, H * 0.34]], -w, w, 'x', w * 0.07, both, at=c, rot=R)
    k = 0.965
    t.tray('panes', 'pane', 'deep cobalt', bone).slab([[z * k if z < 0 else z * 0.985, y] for z, y in side], -w * k, w * k, 'x', w * 0.03, both, at=c, rot=R)
    f = t.metal('cab posts', frame, bone)
    r = w * 0.055
    box = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
    for sx in (1, -1):
        p = lambda z, y: c + R @ V(sx * w * 0.985, y, z)
        for a, b in ((p(-d, H * 0.3), p(-d, H)), (p(d + nose * d, H * 0.33), p(d - slope * H * 0.62, H)), (p(-d * 0.05, H * 0.3), p(-d * 0.05, H)), (p(-d, H * 0.34), p(d + nose * d, H * 0.34))):
            f.sweep([[*a, r, r], [*b, r, r]], box, R @ X, curve=False, both=both)
    a, b = V(0, H * 0.33, d + nose * d), V(0, H, d - slope * H * 0.62)
    f.sweep([[*(c + R @ (a + Z * r * 0.4)), r * 0.8, r * 0.8], [*(c + R @ (b + Z * r * 0.4)), r * 0.8, r * 0.8]], box, R @ X, curve=False, both=both)
    if back:
        t.paint('cabs', colour, bone).slab([[-d * 1.03, 0], [-d * 0.8, 0], [-d * 0.8, H], [-d * 1.03, H]], -w * 0.98, w * 0.98, 'x', w * 0.03, both, at=c, rot=R)
    z1 = d - slope * H * 0.62
    t.paint('cab roofs', roof or colour, bone).slab([[-d * 1.08, H * 0.985], [z1 + d * 0.2, H * 0.985], [z1 + d * 0.24, H * 1.05], [z1, H * 1.11], [-d * 0.9, H * 1.11], [-d * 1.08, H * 1.06]], -w * 1.07, w * 1.07, 'x', w * 0.05, both, at=c, rot=R)
    return t


def engine(t, bone, c, half, colour, seed=3, stacks=2, rot=None, both=False, grille=True):
    """A block with fans, ducts and a pair of exhausts, back towards -z."""
    w, h, d = half
    c, R = np.asarray(c, float), np.eye(3) if rot is None else rot
    t.paint('engines', colour, bone).slab([[-d, -h], [d, -h], [d, h * 0.8], [d * 0.7, h], [-d * 0.8, h], [-d, h * 0.7]], -w, w, 'x', min(half) * 0.12, both, at=c, rot=R)
    if grille:
        t.grille(c + R @ V(0, 0, -d * 1.01), w * 1.5, h * 1.2, R @ about(Y, 180), bone, 7, both, deep=d * 0.04)
    t.metal('ducts', 'iron', bone).greeble(c + R @ V(0, h, -d * 0.05), R @ V(0, 0, d * 0.7), R @ V(w * 0.85, 0, 0), 7, h * 0.4, seed, (0.12, 0.34), both)
    for i in range(stacks):
        x = (i - (stacks - 1) / 2) * w * 1.1
        p = c + R @ V(x, h, -d * 0.55)
        t.metal('stacks', 'dark iron', bone).pipe([p, p + R @ V(0, h * 0.8, 0), p + R @ V(0, h * 1.25, -d * 0.12), p + R @ V(0, h * 1.5, -d * 0.4)], min(w, h) * 0.13, 10, both, seg=3)
    return t


def jet(t, bone, at, way, r, long, colour, ring='dark iron', flame='azure', both=False, burn=6.0):
    """An engine that burns: a fat nacelle with a nozzle; `at` is where the flame starts, `way` is where it blows."""
    at, way = np.asarray(at, float), unit(np.asarray(way, float))
    h = X if abs(way[0]) < 0.8 else Z
    t.paint('nacelles', colour, bone).lathe([[r * 0.55, -long], [r * 0.95, -long * 0.94], [r * 1.12, -long * 0.6], [r * 1.12, -long * 0.3], [r * 0.95, -long * 0.18]], at, way, 18, both, hint=h)
    t.metal('nozzles', ring, bone).lathe([[r * 0.95, -long * 0.19], [r * 1.0, -r * 0.1], [r * 0.93, 0], [r * 0.8, 0], [r * 0.66, -long * 0.22], [0, -long * 0.22]], at, way, 18, both, hint=h)
    t.metal('intakes', ring, bone).lathe([[0, -long * 0.93], [r * 0.5, -long * 0.93], [r * 0.62, -long * 1.02], [r * 0.92, -long * 0.97]], at, way, 18, both, hint=h)
    t.light('burners', flame, bone, False).lathe([[r * 0.62, -long * 0.2], [r * 0.3, -long * 0.12], [0, -long * 0.1]], at, way, 14, both, hint=h)
    for m in ([1, -1] if both else [1]):
        t.fire(at * [m, 1, 1], way * [m, 1, 1], r * 0.72, bone, flame, burn * r)
    return t


def deck(t, outline, y, thick, colour, bone='base', edge=0.0, name='decks', both=False):
    """A floor: an outline seen from above (x, z)."""
    return t.tray(name, 'hull', colour, bone).slab(outline, y - thick, y, 'y', edge, both)


def leg(t, name, hip, knee, ankle, sole, r, colour, thick, wide, pad=0.9, phase=0.0, yaw=(-35, 35), thigh=(-40, 45), shin=(-55, 55), cheeks=None, ram=True, up='base', joint='iron', shank=None, pivot=None, toes=4, foot_=True):
    """A walking leg with everything on it: a yaw post, a thigh and a shin as box girders, pins, a ram on each and a flat foot."""
    a, b, c, d, out, across = t.leg(name, hip, knee, ankle, up, yaw, thigh, shin, sole, phase, pivot)
    hip, knee, ankle = (np.asarray(p, float) for p in (hip, knee, ankle))
    pv = hip if pivot is None else np.asarray(pivot, float)
    t.metal('yaw posts', joint, a).lathe([[0, -thick * 1.25], [wide * 1.5, -thick * 1.25], [wide * 1.7, -thick * 0.9], [wide * 1.7, thick * 0.9], [wide * 1.5, thick * 1.25], [0, thick * 1.25]], pv, Y, 16)
    beam(t, b, hip, knee, across, [(-0.06, thick * 0.55, thick * 0.55), (0.12, thick * 0.95, thick * 0.8), (0.55, thick * 0.9, thick * 0.75), (0.94, thick * 0.62, thick * 0.5), (1.05, thick * 0.3, thick * 0.3)], wide, colour, 'thighs', plate=cheeks)
    beam(t, c, knee, ankle, across, [(-0.05, thick * 0.42, thick * 0.42), (0.1, thick * 0.8, thick * 0.62), (0.42, thick * 0.78, thick * 0.6), (0.9, thick * 0.34, thick * 0.34), (1.0, thick * 0.26, thick * 0.26)], wide * 0.8, shank or colour, 'shins', plate=cheeks)
    for bone, p, k in ((b, hip, 1.32), (c, knee, 1.24)):
        t.pin(p, across, thick * 0.42, wide * k, bone, joint)
    if ram:
        L1, L2 = np.linalg.norm(knee - hip), np.linalg.norm(ankle - knee)
        u1, u2 = unit(knee - hip), unit(ankle - knee)
        n1 = np.cross(u1, across)
        n1 = n1 if n1 @ Y > 0 else -n1
        n2 = np.cross(u2, across)
        n2 = n2 if n2 @ out > 0 else -n2
        t.piston(b, hip + u1 * L1 * 0.2 + n1 * thick * 1.15, c, knee + u2 * L2 * 0.16 + n2 * thick * 1.2, thick * 0.17)
    if foot_:
        foot(t, d, ankle, pad, sole, toes=toes)
    return a, b, c, d, out, across


def crate(t, bone, c, half, colour, seed=0, both=False, rot=None):
    """A shipping container with ribs and doors at the end."""
    w, h, d = half
    c, R = np.asarray(c, float), np.eye(3) if rot is None else rot
    s = t.paint('containers', colour, bone)
    s.cube(c, half, R, both)
    n = max(4, int(d / 0.45))
    for i in range(n):
        z = -d * 0.94 + (i + 0.5) / n * d * 1.88
        for sx in (1, -1):
            s.cube(c + R @ V(sx * w, 0, z), (0.05, h * 0.9, d / n * 0.45), R, both)
    k = t.metal('container posts', 'dark iron', bone)
    for sx in (1, -1):
        for sz in (1, -1):
            k.cube(c + R @ V(sx * w * 0.98, 0, sz * d * 0.99), (0.11, h * 1.02, 0.09), R, both)
    return t
