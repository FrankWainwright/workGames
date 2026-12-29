# A dwarf made of few corners, for crowds, drivers and whoever leans on a rail: about 1,500 triangles. The four suits of suits4.py,
# as they look from ten metres away. `parts` says which bone each piece hangs on, so the same figure can sit, stand or walk.
import math

import numpy as np

from rigged import V, X, Y, Z, about, unit

HIP, KNEE, SHOULDER, ELBOW, NECK = V(0.17, 0.52, 0), V(0.18, 0.29, 0.01), V(0.36, 0.95, -0.01), V(0.47, 0.72, 0), V(0, 1.03, 0)
SUITS = {  # body, plates, trim, helmet, beard
    'visor': ('#dedbd2', '#cfc6b0', '#c4622f', '#dedbd2', '#a8602e'),
    'driller': ('#c4622f', '#a9522a', '#2b2e36', '#dedbd2', '#d3a24a'),
    'plated': ('#c9c5ba', '#3c5170', '#b48b3c', '#3c5170', '#94603d'),
    'coat': ('#5b4a3c', '#6d5a45', '#b48b3c', '#46706e', '#c9c4ba'),
    'rust': ('#7d4a33', '#873f35', '#cfc6b0', '#873f35', '#4b3a30'),
    'moss': ('#66704a', '#41594b', '#b48b3c', '#cfc6b0', '#8f4a25'),
}


def figure(t, bones='base', at=(0, 0, 0), yaw=0.0, suit='visor', shape='hard', load=None, pose=None, s=1.0):
    """bones: one name for everything, or a dictionary body/head/armL/foreL/thighL/shinL/... ; shape: hard, lamp, coat or tube;
    load: None, 'pick', 'box', 'tank', 'pole'. pose: degrees for one that never moves, as in dict(sit=1, armL=-60, foreL=-50, head=10)."""
    A, B, C, H_, D = SUITS[suit] if isinstance(suit, str) else suit
    b = bones if isinstance(bones, dict) else None
    at, R0, pose = np.asarray(at, float), about(Y, yaw), pose or {}
    sit = pose.get('sit', 0)
    M = {'body': (np.eye(3), V(0, 0, 0))}

    def hang(name, pin, deg, up='body', turn_=None):
        R, o = M[up]
        Q = about(X, deg) if turn_ is None else turn_
        M[name] = (R @ Q, o + R @ (np.asarray(pin) - Q @ np.asarray(pin)))
    hang('head', NECK, pose.get('nod', 0), turn_=about(Y, pose.get('head', 0)) @ about(X, pose.get('nod', 0)))
    for n, sx in (('L', 1), ('R', -1)):
        m = V(sx, 1, 1)
        hang('arm' + n, SHOULDER * m, pose.get('arm' + n, -50 if sit else 0), turn_=about(X, pose.get('arm' + n, -50 if sit else 0)) @ about(Z, sx * pose.get('out', 0)))
        hang('fore' + n, ELBOW * m, pose.get('fore' + n, -45 if sit else 0), 'arm' + n)
        hang('thigh' + n, HIP * m, pose.get('thigh' + n, -84 * sit))
        hang('shin' + n, KNEE * m, pose.get('shin' + n, 76 * sit), 'thigh' + n)

    def tr(kind, name, colour, bone='body', fine=False):
        return kind, name, colour, bone, fine

    def go(f, p):  # a point of the figure, in the machine
        R, o = M[f]
        return at + R0 @ ((o + R @ np.asarray(p, float)) * s)

    turn_ = lambda f: R0 @ M[f][0]
    bone = lambda f: b[f] if b else bones
    tray = lambda f, mat, col, fine=False: t.tray('folk', mat, col, bone(f), fine)

    def pill(f, col, rows, mat='paint', sides=9, axis=Y, p=(0, 0, 0), squash=1.0):
        q = tray(f, mat, col)
        k = len(q.P)
        q.lathe([[r * s, h * s] for r, h in rows], (0, 0, 0), axis, sides, hint=Z)
        for i in range(k, len(q.P)):
            S = np.diag([1, 1, squash])
            q.P[i] = (q.P[i] @ S) @ turn_(f).T + go(f, p)
            q.N[i] = unit(q.N[i] @ np.diag([1, 1, 1 / squash])) @ turn_(f).T
        return q

    def box(f, col, c, half, mat='paint', rot=None, taper=(1, 1)):
        tray(f, mat, col).block(go(f, c), np.asarray(half) * s, min(half) * 0.35 * s, turn_(f) @ (np.eye(3) if rot is None else rot), seg=1, taper=taper)

    # ---------------------------------------------------------------- body: as broad as it is high
    dark = '#2b2e36'
    pill('body', A, [[0.10, 0.44], [0.24, 0.47], [0.29, 0.56], [0.30, 0.68], [0.33, 0.82], [0.33, 0.95], [0.24, 1.05], [0.12, 1.08]], sides=11, squash=0.82)
    pill('body', dark, [[0.305, 0.545], [0.325, 0.56], [0.325, 0.62], [0.31, 0.635]], 'metal', 11, squash=0.84)
    box('body', C, (0, 0.59, 0.27), (0.07, 0.05, 0.025))
    if shape == 'coat':
        pill('body', B, [[0.36, 0.24], [0.375, 0.26], [0.32, 0.55], [0.31, 0.6]], 'paint', 10, squash=0.86)
    if load == 'tank' or load is None:
        for sx in (1, -1):
            q = tray('body', 'paint', B)
            q.bar(go('body', (0.12 * sx, 0.62, -0.33)), go('body', (0.12 * sx, 0.98, -0.33)), 0.1 * s, 0.03 * s, 8)
        box('body', dark, (0, 0.8, -0.29), (0.2, 0.17, 0.05), 'metal')
        box('body', C, (0, 1.0, -0.33), (0.06, 0.05, 0.05))
    # ---------------------------------------------------------------- head: a helmet with a lit face plate, and a beard out of it
    pill('head', H_, [[0.2, 1.0], [0.25, 1.04], [0.265, 1.14], [0.25, 1.26], [0.19, 1.36], [0.09, 1.415], [0, 1.425]], sides=11)
    if shape == 'tube':
        pill('head', '#b9cad1', [[0.17, 0.78], [0.2, 0.8], [0.21, 0.92], [0.2, 1.04]], 'metal', 8, p=(0, 0, 0.12))
    if shape == 'coat':
        pill('head', B, [[0.29, 1.03], [0.31, 1.06], [0.29, 1.2], [0.2, 1.36], [0.05, 1.45], [0, 1.45]], 'paint', 9, p=(0, 0, -0.045))
        pill('head', C, [[0.02, 1.4], [0.05, 1.44], [0.03, 1.5], [0, 1.5]], sides=6, p=(0, 0, -0.05))
    face = [[-0.15, 1.08], [0.15, 1.08], [0.175, 1.2], [0.12, 1.28], [-0.12, 1.28], [-0.175, 1.2]]
    q = tray('head', 'pane', '#22304a')
    q.slab([[x * s, y * s] for x, y in face], 0.2 * s, 0.268 * s, 'z', 0.012 * s, at=go('head', (0, 0, 0)), rot=turn_('head'))
    for sx in (1, -1):
        t.light('folk eyes', 'glow', bone('head'), False).cube(go('head', (0.062 * sx, 1.185, 0.27)), np.array([0.024, 0.016, 0.006]) * s, turn_('head'))
    box('head', C, (0, 1.33, 0.0), (0.035, 0.09, 0.2))
    for x, low, out_ in ((0, 0.64, 0.345), (0.075, 0.69, 0.33), (-0.075, 0.7, 0.33), (0.145, 0.8, 0.3), (-0.145, 0.79, 0.3)):  # a beard in five strands
        tray('head', 'paint', D).slab([[k * s, y * s] for k, y in ((x - 0.044, 1.1), (x + 0.044, 1.1), (x + 0.05, low + 0.16), (x * 0.86, low), (x - 0.05, low + 0.16))], 0.17 * s, out_ * s, 'z', 0.028 * s, at=go('head', (0, 0, 0)), rot=turn_('head'))
    if shape == 'lamp':
        t.metal('folk', dark, bone('head')).bar(go('head', (0, 1.3, 0.2)), go('head', (0, 1.3, 0.3)), 0.07 * s, 0.01 * s, 8)
        t.light('folk eyes', 'glow', bone('head'), False).ball(go('head', (0, 1.3, 0.3)), 0.05 * s, 7, 4)
    # ---------------------------------------------------------------- limbs: thick, with hands and boots a size too big
    for n, sx in (('L', 1), ('R', -1)):
        m = V(sx, 1, 1)
        S, E, W = SHOULDER * m, ELBOW * m, V(0.5 * sx, 0.5, 0.05)
        tray('arm' + n, 'paint', B).ball(go('arm' + n, S), 0.15 * s, 9, 6)
        tray('arm' + n, 'paint', A).bar(go('arm' + n, S), go('arm' + n, E), 0.095 * s, 0.02 * s, 8)
        tray('fore' + n, 'metal', dark).ball(go('fore' + n, E), 0.095 * s, 8, 5)
        tray('fore' + n, 'paint', B).bar(go('fore' + n, E), go('fore' + n, W), 0.115 * s, 0.03 * s, 8)
        tray('fore' + n, 'metal', dark).ball(go('fore' + n, W - V(0, 0.05, 0)), 0.1 * s, 8, 5)
        h, k, f = HIP * m, KNEE * m, V(0.18 * sx, 0.1, 0)
        tray('thigh' + n, 'paint', A).bar(go('thigh' + n, h), go('thigh' + n, k), 0.135 * s, 0.03 * s, 8)
        tray('shin' + n, 'metal', dark).ball(go('shin' + n, k + V(0, 0, 0.03)), 0.115 * s, 8, 5)
        tray('shin' + n, 'paint', B).bar(go('shin' + n, k), go('shin' + n, f), 0.13 * s, 0.03 * s, 8)
        box('shin' + n, dark, (0.185 * sx, 0.075, 0.06), (0.125, 0.075, 0.21), 'metal', taper=(0.8, 0.7))
    # ---------------------------------------------------------------- what they carry
    if load == 'pick':
        w = [go('foreR', p) for p in ((-0.5, 0.45, -0.2), (-0.5, 0.5, 0.95))]
        t.tray('folk', 'paint', '#8f6c48', bone('foreR')).bar(w[0], w[1], 0.03 * s, 0.005, 6)
        t.metal('folk', '#a3a9ad', bone('foreR')).slab([[-0.42, -0.1], [-0.1, 0.05], [0.1, 0.05], [0.42, -0.1], [0.12, -0.05], [-0.12, -0.05]], -0.035 * s, 0.035 * s, 'z', 0.0, at=w[1], rot=turn_('foreR') @ about(X, 90) @ about(Z, 90))
    if load == 'box':
        box('body', '#8f6c48', (0, 0.72, 0.52), (0.3, 0.2, 0.2), 'paint')
        box('body', dark, (0.17, 0.72, 0.52), (0.03, 0.205, 0.205), 'metal')
    if load == 'pole':
        t.metal('folk', dark, bone('foreL')).bar(go('foreL', (0.5, 0.05, 0.1)), go('foreL', (0.5, 1.9, 0.1)), 0.022 * s, 0.004, 6)
        t.light('folk eyes', 'glow', bone('foreL'), False).ball(go('foreL', (0.5, 1.8, 0.24)), 0.075 * s, 8, 5)
        t.metal('folk', dark, bone('foreL')).bar(go('foreL', (0.5, 1.9, 0.1)), go('foreL', (0.5, 1.88, 0.26)), 0.02 * s, 0.004, 6)
    return t


def walker(id, name, suit, shape, load=None):
    """The same figure on bones, for the crowd: the game swings them (crowd.js)."""
    from castings import Forge
    t = Forge(id, name, 1.45, kind='folk', group='folk', about='')
    B = {'body': 'base'}
    B['head'] = t.hinge('head', NECK, Y, -60, 60)
    for n, sx in (('L', 1), ('R', -1)):
        m = V(sx, 1, 1)
        B['arm' + n] = t.hinge('arm' + n, SHOULDER * m, X, -170, 80)
        B['fore' + n] = t.hinge('fore' + n, ELBOW * m, X, -130, 5, B['arm' + n])
        B['thigh' + n] = t.hinge('thigh' + n, HIP * m, X, -100, 60)
        B['shin' + n] = t.hinge('shin' + n, KNEE * m, X, -5, 120, B['thigh' + n])
    figure(t, B, suit=suit, shape=shape, load=load)
    t.info['cut'] = 0.5
    t.info['step'] = dict(leg=0.52, swing=30, knee=42, arm=0 if load == 'box' else 26, hold=-62 if load == 'box' else 0)
    return t
