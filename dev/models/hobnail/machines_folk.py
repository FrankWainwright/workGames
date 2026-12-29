# Whoever walks in the streets: dwarves in six suits, the Porter, who carries what is too heavy for them, and Longjohn, a dwarf
# on stilts who looks after the lamps. All of them on the bones that crowd.js swings: head, arm, fore, thigh and shin, left and right.
import math

import numpy as np

import bits
import folk
from castings import Forge, V, X, Y, Z, about, cast, curve, front, limb, lofted, mirrored, place, plan, prism, rect, ribs, side, span, unit


def visor_folk():
    return folk.walker('folk1', 'Dwarf', 'visor', 'tube')


def miner():
    return folk.walker('folk2', 'Miner', 'driller', 'lamp', 'pick')


def smith():
    return folk.walker('folk3', 'Smith', 'plated', 'hard', 'tank')


def traveller():
    return folk.walker('folk4', 'Traveller', 'coat', 'coat', 'pole')


def carrier():
    return folk.walker('folk5', 'Carrier', 'moss', 'hard', 'box')


def legs(t, hip, knee, ankle, shoulder, elbow):
    B = {}
    for n, sx in (('L', 1), ('R', -1)):
        m = V(sx, 1, 1)
        B['arm' + n] = t.hinge('arm' + n, V(*shoulder) * m, X, -150, 80)
        B['fore' + n] = t.hinge('fore' + n, V(*elbow) * m, X, -130, 20, B['arm' + n])
        B['thigh' + n] = t.hinge('thigh' + n, V(*hip) * m, X, -80, 60)
        B['shin' + n] = t.hinge('shin' + n, V(*knee) * m, X, -20, 120, B['thigh' + n])
    return B


def porter():
    """A machine shaped like somebody who has carried all their life: huge arms, a small head between the shoulders."""
    t = Forge('porter', 'Porter', 3.1, kind='folk', about='It carries whatever is put on its back, and never asks where to')
    A, L, K, O = 'mustard', 'cream', 'dark iron', 'signal'
    hip, knee, ank, sh, el, wr = V(0.42, 1.25, -0.05), V(0.5, 0.75, 0.12), V(0.46, 0.2, -0.05), V(0.98, 2.3, 0.1), V(1.28, 1.45, 0.02), V(1.16, 0.72, 0.28)
    B = legs(t, hip, knee, ank, sh, el)
    hd = t.hinge('head', (0, 2.42, 0.42), Y, -60, 60)
    # a chest like a barrel laid across, a waist of rings, a plate for hips
    t.put(cast(curve([(-0.55, 1.95, 1), (-0.62, 2.5), (-0.2, 2.86), (0.42, 2.74), (0.72, 2.3), (0.5, 1.85), (0.1, 1.68, 1)]), 0.86, ((0, 0.55), (0.12, 0.84), (0.3, 1)), 0.3), side(), A, name='chest', crease=26)
    t.put(cast(curve([(0.2, 2.68, 1), (0.6, 2.5), (0.72, 2.2), (0.56, 1.95, 1), (0.42, 2.0, 1), (0.5, 2.3)]), 0.58, ((0, 0.8), (0.05, 1))), side((0, 0, 0.05)), L, name='chest plates', crease=26)
    for i, (y, r) in enumerate(((1.7, 0.42), (1.56, 0.38), (1.42, 0.42))):
        t.metal('waist', K).lathe([[r * 0.9, -0.07], [r, -0.03], [r, 0.03], [r * 0.9, 0.07]], (0, y, -0.02), Y, 14)
    t.put(cast(curve(mirrored([(0, 1.42, 1), (0.6, 1.4, 1), (0.66, 1.15), (0.2, 0.95, 1), (0, 0.95)])), 0.3, ((0, 0.5), (0.08, 1))), front((0, 0, -0.05)), A, name='hips')
    t.number((0, 2.2, 0.8), 0.34, '3', about(X, 14))
    # head: a lamp in a hood, one big eye
    t.put(cast(curve([(0.28, 2.32, 1), (0.22, 2.62), (0.45, 2.86), (0.86, 2.78, 1), (0.8, 2.36, 1)]), 0.27, ((0, 0.6), (0.06, 1))), side(), A, hd, 'heads', crease=26)
    t.lamp((0, 2.56, 0.84), V(0, -0.1, 1), 0.17, 'glow', hd)
    t.light('eyes', 'glow', hd, False).ball((0.17, 2.7, 0.82), 0.05, 7, 5)
    t.metal('whips', K, hd).bar((-0.22, 2.7, 0.4), (-0.26, 3.25, 0.25), 0.018, 0, 5)
    for n, sx in (('L', 1), ('R', -1)):
        m = V(sx, 1, 1)
        S, E, W, H_, N, F_ = sh * m, el * m, wr * m, hip * m, knee * m, ank * m
        t.hub(S, X, 0.36, 0.3, B['arm' + n], L, K, 6)
        t.put(cast(curve([(-0.5, -0.02, 1), (-0.42, 0.4), (0.0, 0.56), (0.42, 0.4), (0.5, -0.02, 1), (0.3, 0.1), (-0.3, 0.1)]), 0.32, ((0, 0.6), (0.06, 1))), side(S + V(0.12 * sx, 0.02, 0)), A, B['arm' + n], 'shoulders', crease=26)
        t.metal('arms', K, B['arm' + n]).bar(S, E, 0.17, 0.03, 10)
        t.piston(B['arm' + n], S + V(0.02 * sx, -0.18, -0.26), B['fore' + n], E + V(-0.02 * sx, -0.06, -0.24), 0.06, near=E) if False else None
        Lk = float(np.linalg.norm(W - E))
        t.put(cast(limb(Lk, 0.22, 0.24, [(0.2, 0.32), (0.6, 0.36), (0.95, 0.26)], [(0.2, 0.26), (0.6, 0.28), (0.95, 0.24)]), 0.24, ((0, 0.5), (0.1, 1))), span(E, W, Z), A, B['fore' + n], 'forearms', crease=26)
        t.hub(E, X, 0.2, 0.27, B['fore' + n], O, K, 5)
        for k in (-1, 0, 1):  # three fingers and a thumb
            p = W + V(-0.1 * sx, -0.18, 0.05 + k * 0.17)
            t.metal('fingers', K, B['fore' + n]).pipe([p, p + V(-0.03 * sx, -0.2, 0.03), p + V(-0.14 * sx, -0.34, 0.05)], 0.06, 6, seg=3)
        t.metal('fingers', K, B['fore' + n]).pipe([W + V(0.14 * sx, -0.12, 0.05), W + V(0.12 * sx, -0.32, 0.08), W + V(0.0, -0.44, 0.08)], 0.07, 6, seg=3)
        t.metal('palms', K, B['fore' + n]).block(W + V(0, -0.12, 0.05), (0.17, 0.1, 0.24), 0.05)
        t.hub(H_, X, 0.24, 0.24, B['thigh' + n], L, K, 5)
        t.put(cast(limb(float(np.linalg.norm(N - H_)), 0.2, 0.17, [(0.3, 0.22), (0.8, 0.18)], [(0.3, 0.2), (0.8, 0.17)]), 0.18, ((0, 0.5), (0.08, 1))), span(H_, N, Z), K, B['thigh' + n], 'thighs', 'metal')
        t.put(cast(limb(float(np.linalg.norm(F_ - N)), 0.21, 0.24, [(0.3, 0.27), (0.8, 0.3)], [(0.3, 0.2), (0.8, 0.26)]), 0.22, ((0, 0.5), (0.08, 1))), span(N, F_, Z), A, B['shin' + n], 'shins', crease=26)
        t.metal('knees', O, B['shin' + n]).ball(N + V(0, 0, 0.1), 0.17, 10, 6)
        t.paint('feet', K, B['shin' + n]).block((0.48 * sx, 0.11, 0.12), (0.27, 0.11, 0.46), 0.05, taper=(0.86, 0.8))
    # what it carries: a frame with crates, a barrel, a lantern
    t.metal('racks', K).bar((0.55, 1.5, -0.62), (0.55, 3.2, -0.75), 0.04, 0.01, 6, True).bar((-0.55, 1.62, -0.98), (0.55, 1.62, -0.98), 0.04, 0.01, 6)
    for x, y, z, w, hh, d, col in ((0.02, 1.9, -1.0, 0.56, 0.3, 0.34, 'timber'), (-0.2, 2.45, -1.0, 0.36, 0.25, 0.32, 'teal'), (0.32, 2.42, -1.0, 0.18, 0.22, 0.28, 'hull red'), (0.0, 2.92, -1.0, 0.42, 0.2, 0.3, 'moss')):
        t.paint('loads', col).block((x, y, z), (w, hh, d), 0.03)
        t.metal('straps', K, fine=True).cube((x, y, z), (0.03, hh + 0.01, d + 0.01))
    t.light('lanterns', 'glow', 'base', False).ball((0.62, 3.1, -0.72), 0.08, 8, 5)
    t.info['cut'] = 0.7
    t.info['step'] = dict(leg=1.25, swing=26, knee=40, arm=15, hold=-8)
    return t


def longjohn():
    """A dwarf in a basket on two long legs, with a long arm that ends in a lamp."""
    t = Forge('longjohn', 'Longjohn', 8.0, kind='folk', about='A dwarf on stilts. Somebody has to change the bulbs')
    A, L, K, O = 'teal', 'cream', 'dark iron', 'signal'
    shank = lambda L, ra, mid, rb, dn: curve([(-ra, 0, 1), (0, ra * 1.1), (L * 0.28, mid), (L * 0.7, rb * 1.5), (L, rb * 1.2), (L + rb, 0, 1), (L, -rb * 1.2), (L * 0.6, -rb), (L * 0.25, -dn), (0, -ra)])
    hip, knee, ank, sh, el = V(0.55, 5.3, 0), V(0.75, 2.8, 0.35), V(0.7, 0.25, -0.1), V(0.72, 6.0, 0.15), V(1.3, 4.9, -0.1)
    B = legs(t, hip, knee, ank, sh, el)
    t.hinge('head', (0, 6.4, 0), Y, -30, 30)
    tub = lofted(ribs([(z, [(0.03, a), (w * 0.7, a), (w, a + 0.35), (w * 1.02, b), (0.03, b)]) for z, w, a, b in ((0.95, 0.3, 5.6, 6.05), (0.6, 0.62, 5.25, 6.2), (-0.2, 0.74, 5.1, 6.25), (-0.8, 0.6, 5.3, 6.4), (-1.05, 0.4, 5.6, 6.4))]))
    from castings import brick
    t.put(tub - brick((0, 6.2, 0.0), (0.5, 0.62, 0.5)), front(), A, name='tubs', crease=26)
    folk.figure(t, 'base', (0, 5.45, -0.02), 0, 'visor', 'lamp', None, dict(armL=-40, armR=-40, foreL=-30, foreR=-30), 0.95)
    t.rail([(0.66, 6.15, 0.5), (0.72, 6.2, -0.7), (-0.72, 6.2, -0.7), (-0.66, 6.15, 0.5)], 0.35, colour=O, gap=0.7, r=0.022)
    bits.engine(t, 'base', (0, 5.75, -1.05), (0.42, 0.3, 0.3), 'iron', 2, 2)
    t.lamp((0, 5.75, 0.98), V(0, -0.35, 1), 0.2, 'glow')
    for n, sx in (('L', 1), ('R', -1)):
        m = V(sx, 1, 1)
        S, E, H_, N, F_ = sh * m, el * m, hip * m, knee * m, ank * m
        t.hub(H_, X, 0.3, 0.22, B['thigh' + n], O, K, 6)
        t.put(cast(shank(float(np.linalg.norm(N - H_)), 0.2, 0.3, 0.13, 0.2), 0.12, ((0, 0.5), (0.05, 1))), span(H_, N, Z), L, B['thigh' + n], 'thighs', crease=26)
        t.hub(N, X, 0.2, 0.18, B['shin' + n], O, K, 5)
        t.put(cast(shank(float(np.linalg.norm(F_ - N)), 0.17, 0.27, 0.08, 0.1), 0.1, ((0, 0.5), (0.04, 1))), span(N, F_, Z), A, B['shin' + n], 'shins', crease=26)
        t.paint('feet', K, B['shin' + n]).block((0.7 * sx, 0.12, 0.1), (0.3, 0.12, 0.55), 0.05, taper=(0.7, 0.7))
        t.metal('arms', K, B['arm' + n]).ball(S, 0.16, 10, 6).bar(S, E, 0.08, 0.02, 8)
        t.metal('arms', K, B['fore' + n]).ball(E, 0.12, 10, 6)
    W = V(1.55, 7.6, 1.9)
    t.metal('poles', L, B['foreL']).bar(V(1.3, 4.9, -0.1), W, 0.06, 0.01, 7)
    t.metal('poles', K, B['foreL']).pipe([W, W + V(0, 0.35, 0.4), W + V(0, 0.2, 0.75)], 0.045, 6)
    t.lamp(W + V(0, 0.12, 0.75), V(0, -1, 0.1), 0.2, 'glow', B['foreL'])
    q = V(-1.35, 3.7, 0.7)
    t.metal('poles', L, B['foreR']).bar(V(-1.3, 4.9, -0.1), q, 0.06, 0.01, 7)
    t.paint('buckets', 'mustard', B['foreR']).lathe([[0.2, -0.55], [0.3, 0], [0.32, 0.02], [0.26, 0.0], [0.18, -0.4], [0, -0.42]], q - V(0, 0.15, 0), Y, 12)
    t.metal('poles', K, B['foreR']).hoop(q - V(0, 0.12, 0), Z, 0.29, 0.02, 14, 5)
    t.info['cut'] = 1.2
    t.info['step'] = dict(leg=5.2, swing=17, knee=26, arm=7, hold=0)
    return t


for _i, _f in enumerate((visor_folk, miner, smith, traveller, carrier)):
    _f.id = f"folk{_i + 1}"
ALL = [visor_folk, miner, smith, traveller, carrier, porter, longjohn]
