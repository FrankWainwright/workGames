# The two machines that fell and fetch in Tallwood. Both are plant first: a glass cab with a crew off to one side, a crane or a cutter
# that does the work, rams and hoses on the outside, a power plant that glows. What they learnt from an animal is only how they stand:
# the Dawdle hangs from a bough by four arms, the Longhorn walks on six legs with a horn of a crane. No faces, eyes, fur or shells.
import math

import numpy as np

import folk
import tech
from castings import Forge, Polygon, V, X, Y, Z, about, biggest, cast, front, plan, pockets, side, sink, union, unit
from machines_wood import trunk_
from tech import DIM, HEAT, boom, cab, dish, fan, hazard, motor, radiator, reactor

A_, G, K, S_, O = 'bone', 'bottle', 'dark iron', 'slate blue', 'signal'  # armour, hull, frame, boxes, marks


def plate(t, pts, wide, frame, colour, bone='base', name='plates', edge=0.12, mat='paint', cut=None, deep=0.2):
    """A slab with hard corners and a chamfer round it; cut: outlines pressed into both faces."""
    p = Polygon(pts).buffer(0)
    m = cast(p, wide, ((0, 1 - edge / wide * 1.2 if wide > edge * 2 else 0.6), (edge, 1)))
    if cut:
        m = sink(m, [Polygon(c).buffer(0) for c in cut], wide, deep, 0.06)
    t.put(m, frame, colour, bone, name, mat, crease=24)
    return p


def dawdle():
    t = Forge('dawdle', 'Dawdle', 45, kind='clings', floats=True, about='A harvester that hangs from the great boughs by four arms. It closes a hot ring round a limb, cuts it, and lets the log down on its winch')
    FLOOR = -29.5
    # ------------------------------------------------------------ the frame: a girder, two cross-heads that carry the arms, a deck on top
    bays = [[(z - 1.05, -32.15), (z + 0.75, -32.15), (z + 1.25, -30.35), (z - 0.55, -30.35)] for z in (-4.6, -1.8, 1.0, 3.8)]
    plate(t, [(-13.4, -29.9), (-12.6, -29.5), (12.4, -29.5), (13.6, -30.4), (12.6, -32.2), (6.6, -32.9), (-6.6, -32.9), (-12.6, -32.4), (-13.8, -31.2)], 1.55, side(), G, name='girders', edge=0.2, cut=bays, deep=0.5)
    t.metal('girder cores', K).cube((0, -31.2, 0), (0.9, 1.1, 6))
    for f in (1, -1):
        z = 8.0 * f
        plate(t, [(-5.7, -29.35), (5.7, -29.35), (6.15, -30.0), (5.5, -31.3), (2.6, -33.1), (-2.6, -33.1), (-5.5, -31.3), (-6.15, -30.0)], 1.65, front((0, 0, z)), A_, name='cross-heads', edge=0.2,
              cut=[[(2.1, -32.3), (2.1, -30.3), (4.9, -30.3), (4.6, -31.2)], [(-2.1, -32.3), (-4.6, -31.2), (-4.9, -30.3), (-2.1, -30.3)]], deep=0.28)
        hazard(t, 'base', (0, -30.2, z + 1.68 * f), 3.4, 0.6, about(Y, 0 if f > 0 else 180), 8)
        t.number((0, -31.6, z + 1.66 * f), 1.5, '31', about(Y, 0 if f > 0 else 180))
        for s in (1, -1):
            t.lamp((5.0 * s, -31.75, z + 1.0 * f), V(0.25 * s, -1, 0.5 * f), 0.34, 'glow')
            t.metal('slew rings', 'iron').lathe([[1.62, 0], [1.62, 0.32], [1.44, 0.42], [0, 0.42]], (4.4 * s, -29.4, z), Y, 24).bolts([V(4.4 * s, -29.02, z) + about(Y, a) @ V(1.53, 0, 0) for a in range(0, 360, 24)], Y, 0.07, 0.07, sides=6)
    # gratings on both sides of the girder, where the crew walks
    for s in (1, -1):
        t.metal('gratings', K).cube((2.55 * s, FLOOR - 0.06, 0), (1.05, 0.06, 6.3))
        t.rail([V(3.5 * s, FLOOR, -6.2), V(3.5 * s, FLOOR, 6.2)], 1.05, 'base', O, 2.0, 0.035)
        for z in np.linspace(-6, 6, 7):
            t.metal('gratings', 'iron', 'base', True).cube((2.55 * s, FLOOR + 0.012, z), (1.05, 0.012, 0.05))
    # ------------------------------------------------------------ four arms, each on a turret
    for k, (name, s, f, ph) in enumerate((('fore left', 1, 1, 0.0), ('fore right', -1, 1, 0.5), ('aft left', 1, -1, 0.75), ('aft right', -1, -1, 0.25))):
        dz = 1.5 * (1 if s * f > 0 else -1) * f  # the two hands of a pair do not take the same place
        hip, elbow, wrist = V(4.4 * s, -27.6, 8.0 * f), V(4.9 * s, -17.0, 19.4 * f + dz * 0.5), V(4.3 * s, -0.6, 16.0 * f + dz)
        y, h, e, hand, out, across = t.leg(name, hip, elbow, wrist, 'base', (-34, 34), (-34, 34), (-42, 40), 0.0, ph)
        away = unit(V(0, -0.28, 0.96 * f))
        t.metal('turrets', K, y).lathe([[1.4, 0], [1.4, 0.35], [1.1, 0.55], [0, 0.55]], hip - Y * 1.4, Y, 10, soft=20)
        F = np.column_stack([out, Y, np.cross(out, Y)])
        for q in (1.24, -1.24):  # a fork that holds the pin of the arm
            t.put(cast(Polygon([(-1.25, -1.1), (1.2, -1.1), (1.35, -0.4), (0.75, 0.85), (-0.55, 0.85), (-1.35, -0.3)]), 0.2, ((0, 0.6), (0.08, 1))), (F, hip + F[:, 2] * q), A_, y, 'forks')
        u, L = boom(t, h, hip, elbow, away, 0.84, 0.92, [(0, 0.9), (0.14, 1.9), (0.5, 2.25), (0.86, 1.4), (1, 0.95)], [(0, 0.9), (0.16, 1.3), (0.52, 1.0), (0.86, 0.95), (1, 0.95)], (1.0, 0.92), A_, K, (0.13, 0.87), 0.18, (0.2, 0.52, 3), ((0.6, 0.66, O), (0.68, 0.7, O)), (0.56,), name='upper arms', pipes=2)
        motor(t, hip, across, 0.92, 1.5, h, O if f > 0 else S_)
        w, L2 = boom(t, e, elbow, wrist, away, 0.92, 0.62, [(0, 1.0), (0.1, 2.3), (0.34, 2.5), (0.5, 1.6), (0.9, 0.86), (1, 0.7)], [(0, 1.0), (0.1, 0.95), (0.34, 0.6), (0.5, 0.62), (0.9, 0.58), (1, 0.7)], (0.96, 0.62), A_, K, (0.09, 0.9), -0.2, (0.14, 0.42, 2), ((0.78, 0.86, G),), (0.47,), name='forearms', pipes=2, glow=(0.56, 0.72, 0.15))
        motor(t, elbow, across, 1.12, 1.42, e, O if f > 0 else S_)
        # rams: two under the upper arm, one over the elbow to a horn behind it
        for q in (1.24, -1.24):
            t.piston(y, hip + out * 1.15 - Y * 0.75 + across * q, h, u(L * 0.42, -0.75, 0) + across * q, 0.2, near=hip + across * q)
        t.metal('ram pins', 'iron', h).bar(u(L * 0.42, -0.75, 0) - across * 1.45, u(L * 0.42, -0.75, 0) + across * 1.45, 0.2, 0.02, 10)
        for q in (0.26, -0.26):
            t.put(cast(Polygon([(-0.3, -0.8), (0.6, -0.5), (0.5, 1.3), (-1.75, 1.8), (-2.05, 1.3), (-0.9, 0.5)]), 0.14, ((0, 0.6), (0.05, 1))), (tech.span(elbow, wrist, away)[0], elbow + across * q), K, e, 'horns', 'metal')
        t.piston(h, u(L * 0.4, 2.55, 0), e, w(-1.7, 1.5, 0), 0.3, near=elbow)
        t.put(cast(Polygon([(L * 0.32, 1.7), (L * 0.48, 1.8), (L * 0.43, 2.85), (L * 0.37, 2.85)]), 0.42, ((0, 0.6), (0.08, 1))), tech.span(hip, elbow, away), K, h, 'lugs', 'metal')
        # ------------------------------------------------ the clamp: a rotor, a body with a shoe that leans on the bough, and a jaw in three plates that shuts over it
        t.metal('rotors', 'iron', hand).lathe([[0, -1.5], [0.7, -1.5], [0.86, -1.3], [0.86, -0.7], [0.6, -0.5], [0, -0.5]], wrist, Y, 16)
        t.light('dim motor rings', DIM, hand, False).hoop(wrist - Y * 1.0, Y, 0.87, 0.05, 20, 5)
        R_ = np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float)
        c0 = V(0, 0, wrist[2])
        t.put(cast(Polygon([(3.05, -1.9), (3.9, -2.3), (5.3, -1.9), (5.75, -0.9), (5.2, 0.1), (3.9, 0.1), (3.0, -0.8)]), 0.62, ((0, 0.7), (0.12, 1))), (R_, c0), A_, hand, 'clamp bodies')
        for z in (-1.2, 1.2):
            t.put(cast(Polygon([(2.75, -2.2), (3.3, -2.3), (4.4, -1.5), (4.8, -0.6), (4.3, 0.0), (3.5, -0.2), (2.85, -1.0)]), 0.3, ((0, 0.6), (0.08, 1))), (R_, c0 + Z * z), K, hand, 'clamp frames', 'metal')
        t.tray('pads', 'rubber', 'coal', hand).cube(c0 + V(2.75 * s, -1.4, 0), (0.18, 0.62, 1.7), about(Z, -24 * s))
        cl = t.hinge(name + ' claws', wrist, Z, -48 if s > 0 else -4, 4 if s > 0 else 48, hand)
        jaw = Polygon([(4.9, -1.3), (5.35, 0.4), (4.75, 2.3), (3.2, 3.95), (0.9, 4.55), (-1.4, 4.1), (-2.95, 2.95), (-3.45, 1.5), (-2.75, 0.75), (-2.62, 1.05), (-2.3, 1.85), (-1.15, 2.75), (0.25, 3.0), (1.75, 2.55), (2.8, 1.45), (3.3, 0.2), (3.75, -1.0)])
        tip = jaw.intersection(Polygon([(-6, -1), (-1.75, -1), (-1.75, 8), (-6, 8)]))
        for i, z in enumerate((-1.45, 0.0, 1.45)):
            fr = (R_, c0 + Z * z)
            body = biggest(jaw.difference(tip.buffer(0.03)))
            m = cast(body, 0.26 if i != 1 else 0.36, ((0, 0.6), (0.1, 1)))
            if i != 1:
                m = sink(m, pockets(biggest(body.buffer(-0.3, join_style='mitre')), [[(3.4, 0.6), (5.6, 1.4)], [(1.9, 2.4), (3.4, 4.6)], [(-0.2, 2.8), (-0.4, 4.9)]], 0.34, 0.0, 0.05), 0.26, 0.12, 0.05)
            t.put(m, fr, A_ if i != 1 else K, cl, 'jaws')
            t.put(cast(biggest(tip), 0.28, ((0, 0.4), (0.16, 1))), fr, O, cl, 'jaw tips')
        for x, yy in ((4.6, 1.6), (2.7, 3.55), (0.2, 3.95), (-2.0, 3.0)):  # bolts that hold the plates together
            t.metal('jaw bolts', 'iron', cl).bar(c0 + V(x * s, yy, -1.95), c0 + V(x * s, yy, 1.95), 0.2, 0.03, 10)
        for x, yy, d in ((2.35, 2.05, -46), (0.3, 3.0, 2), (-1.7, 2.35, 38)):
            t.tray('pads', 'rubber', 'coal', cl).cube(c0 + V(x * s, yy, 0), (0.62, 0.1, 1.72), about(Z, d * s))
        for z in (-0.72, 0.72):
            t.piston(hand, wrist + V(0.5 * s, -1.55, z), cl, c0 + V(5.0 * s, 1.5, z), 0.17, near=wrist + Z * z)
        t.pin(wrist, Z, 0.42, 1.95, cl, 'iron', cap='pale steel')
        t.lamp(c0 + V(5.6 * s, -1.3, 0), V(s, -0.5, 0), 0.2, O, hand)
    # ------------------------------------------------------------ the cab: hung on two parallel arms at the front, to the left of the cutter
    a0 = V(2.5, -31.9, 11.4)
    b0 = V(2.5, -32.7, 15.2)
    lift = t.hinge('cab lift', a0, X, -24, 40)
    level = t.hinge('cab level', b0, X, -40, 24, lift)
    turn_ = t.hinge('cab turn', b0 + V(0, 0, 0.3), Y, -30, 80, level)
    for x in (1.0, -1.0):
        t.paint('cab arms', O, lift).arm(a0 + V(x, 0, 0), b0 + V(x, 0, 0), X, [[-0.3, 0.3], [4.2, 0.26], [4.2, -0.26], [-0.3, -0.34]], 0.16, 0.05)
        t.metal('cab arms', K, 'base').bar(a0 + V(x, -0.95, 0.2), b0 + V(x, -0.95, -0.4), 0.09, 0, 8)
    t.piston('base', a0 + V(0, -1.3, 0.2), lift, a0 + (b0 - a0) * 0.62 + V(0, -0.2, 0), 0.15, near=a0)
    t.pin(a0, X, 0.3, 1.3, 'base'); t.pin(b0, X, 0.26, 1.24, level)
    t.metal('cab brackets', K, 'base').cube(a0 + V(0, -0.5, -0.5), (1.45, 0.95, 0.55))
    t.metal('cab brackets', K, level).cube(b0 + V(0, -0.45, 0.35), (1.0, 0.9, 0.4))
    cab(t, turn_, (2.5, -36.9, 18.7), (2.05, 1.9, 2.9), A_, about(X, 6), ('visor', 'rust'), G, s=1.2)
    t.hose([a0 + V(0.5, 0.2, 0.5), a0 + V(0.55, 0.9, 1.6), b0 + V(0.5, 1.1, -0.4), b0 + V(0.5, 0.2, 0.5)], 0.08, lift)
    # ------------------------------------------------------------ the cutter: a boom on the right with a ring that shuts round a limb and burns through it
    b0, b1, b2 = V(-2.9, -31.0, 11.6), V(-3.5, -26.9, 20.4), V(-3.5, -31.2, 26.8)
    st = t.hinge('saw turn', b0, Y, -75, 75)
    sb = t.hinge('saw boom', b0, X, -30, 34, st)
    sa = t.hinge('saw arm', b1, X, -50, 60, sb)
    t.metal('saw posts', K, 'base').cube(b0 + V(0, -0.7, -0.9), (1.15, 1.1, 0.8))
    t.metal('saw posts', 'iron', st).lathe([[0, -1.3], [0.95, -1.3], [0.95, -0.9], [0.75, -0.75], [0.75, -0.4], [0, -0.4]], b0, Y, 14)
    for q in (0.72, -0.72):
        t.put(cast(Polygon([(-0.8, -0.9), (0.9, -0.9), (0.5, 0.6), (-0.4, 0.6)]), 0.13, ((0, 0.6), (0.05, 1))), side(b0 + X * q), K, st, 'saw forks', 'metal')
    u, L = boom(t, sb, b0, b1, V(0, 1, -0.4), 0.5, 0.46, [(0, 0.55), (0.2, 0.95), (0.6, 1.0), (0.88, 0.6), (1, 0.5)], [(0, 0.55), (0.2, 0.5), (0.6, 0.3), (0.88, 0.45), (1, 0.5)], (0.5, 0.42), O, K, (0.13, 0.86), 0.2, (0.22, 0.6, 3), (0.7, 0.76, A_), name='saw booms', pipes=2)
    w, L2 = boom(t, sa, b1, b2, V(0, 1, 0.6), 0.46, 0.34, [(0, 0.5), (0.14, 0.85), (0.6, 0.5), (1, 0.36)], [(0, 0.5), (0.14, 0.4), (0.6, 0.35), (1, 0.36)], (0.42, 0.32), O, K, (0.13, 0.88), 0.2, (0.2, 0.6, 2), (0.72, 0.8, A_), name='saw arms')
    motor(t, b1, X, 0.52, 0.66, sa, A_); motor(t, b0, X, 0.5, 0.95, sb, A_)
    for q in (0.62, -0.62):
        t.piston(st, b0 + V(q, -0.8, 1.0), sb, u(L * 0.46, -0.3) + X * q, 0.14, near=b0 + X * q)
    t.piston(sb, u(L * 0.42, 1.25), sa, w(-0.9, 0.7), 0.15, near=b1)
    t.put(cast(Polygon([(-0.2, -0.4), (0.3, -0.2), (0.2, 0.7), (-0.8, 0.98), (-1.1, 0.7), (-0.5, 0.2)]), 0.2, ((0, 0.6), (0.05, 1))), tech.span(b1, b2, V(0, 1, 0.6)), K, sa, 'horns', 'metal')
    hd = t.hinge('cutter', b2, X, -70, 70, sa)
    ro = t.hinge('cutter turn', b2 - Y * 0.9, Y, -100, 100, hd)
    t.metal('cutter heads', K, hd).lathe([[0.5, -0.9], [0.62, -0.7], [0.62, -0.35], [0.36, 0.0], [0, 0.0]], b2, Y, 14)
    t.pin(b2, X, 0.3, 0.6, hd)
    c = b2 - Y * 4.1
    plate(t, [(-0.95, 1.95), (0.95, 1.95), (1.25, 2.5), (0.7, 3.25), (-0.7, 3.25), (-1.25, 2.5)], 0.6, front(c), A_, ro, 'cutter heads', 0.1)
    hazard(t, ro, c + V(0, 2.62, 0.62), 1.5, 0.42, None, 5); hazard(t, ro, c + V(0, 2.62, -0.62), 1.5, 0.42, about(Y, 180), 5)
    ringp = [(math.sin(math.radians(a)), math.cos(math.radians(a))) for a in range(4, 178, 24)] + [(math.sin(math.radians(177)), math.cos(math.radians(177)))]
    for s in (1, -1):
        j = t.hinge('ring ' + ('left' if s > 0 else 'right'), c + V(0.55 * s, 2.15, 0), Z, -4 if s > 0 else -52, 52 if s > 0 else 4, ro)
        half = Polygon([(x * 2.45, y_ * 2.45) for x, y_ in ringp] + [(x * 1.72, y_ * 1.72) for x, y_ in ringp[::-1]])
        m = cast(half, 0.42, ((0, 0.62), (0.12, 1)))
        m = sink(m, pockets(half.buffer(-0.17, join_style='mitre'), [[(x * 1.2, y_ * 1.2), (x * 2.9, y_ * 2.9)] for x, y_ in ringp[1:-1]], 0.2, 0, 0.03), 0.42, 0.12, 0.04)
        M_ = np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float)
        t.put(m, (M_, c), O, j, 'rings')
        t.light('dim cutting edges', '#a9dbe6', j, False).pipe([c + V(s * x * 1.68, y_ * 1.68, 0) for x, y_ in ringp], 0.09, 6, curve=False); t.lamp(c + V(1.2 * s, 2.05, 0.4), V(0.3 * s, -0.4, 1), 0.16, 'glow', j)
        for i in range(1, len(ringp) - 1):  # emitters
            x, y_ = ringp[i]
            t.metal('emitters', 'pale steel', j).cube(c + V(s * x * 1.68, y_ * 1.68, 0), (0.12, 0.14, 0.3), about(Z, -s * math.degrees(math.atan2(x, y_))))
        t.pin(c + V(0.55 * s, 2.15, 0), Z, 0.2, 0.56, j, K)
        t.piston(ro, c + V(0.75 * s, 3.1, 0), j, c + V(2.35 * s, 1.1, 0), 0.11, near=c + V(0.55 * s, 2.15, 0))
    t.hose([w(L2 * 0.7, 0.55, 0.2), w(L2 * 0.95, 0.9, 0.35), b2 + V(0.5, -0.6, 0.6), c + V(0.4, 2.9, 0.62)], 0.08, sa, ribbed=5)
    # ------------------------------------------------------------ at the back: the power plant between two panels that shed its heat
    c = V(0, -31.3, -15.6)
    reactor(t, 'base', c, X, 1.75, 6.4, A_)
    for q in (1, -1):
        plate(t, [(-13.0, -32.4), (-13.0, -29.8), (-14.6, -29.3), (-17.2, -30.1), (-17.6, -31.6), (-16.0, -33.4), (-14.0, -33.4)], 0.22, side((3.05 * q, 0, 0)), G, name='plant frames', edge=0.08, cut=[[(-14.6, -32.6), (-14.4, -30.2), (-16.8, -30.6), (-16.4, -32.6)]], deep=0.1)
        s = q
        rj = t.hinge('radiator ' + ('left' if s > 0 else 'right'), V(3.4 * s, -30.0, -15.4), Z, -30 if s > 0 else -14, 14 if s > 0 else 30)
        radiator(t, rj, V(5.4 * s, -29.6, -15.4), V(1.7 * s, 0.35, 0), V(0, 0, 2.3), 11)
        t.pin(V(3.4 * s, -30.0, -15.4), Z, 0.24, 2.4, rj)
        t.hose([V(2.4 * s, -29.7, -13.9), V(3.0 * s, -28.8, -14.0), V(3.9 * s, -29.3, -14.2)], 0.14, 'base', 'copper')
        t.hose([V(1.0 * s, -32.9, -14.2), V(1.3 * s, -34.0, -12.0), V(1.0 * s, -34.0, -8.5), V(0.7 * s, -33.6, -5.8)], 0.17, 'base', ribbed=8)
    t.metal('vents', K).lathe([[0.55, 0], [0.75, -0.9], [0.62, -0.9], [0.45, -0.1]], (0.9, -33.0, -16.4), Y, 14).lathe([[0.55, 0], [0.75, -0.9], [0.62, -0.9], [0.45, -0.1]], (-0.9, -33.0, -16.4), Y, 14)
    t.light('vents', '#2f7488', 'base', False).lathe([[0.5, -0.4], [0, -0.35]], (0.9, -33.0, -16.4), -Y, 12).lathe([[0.5, -0.4], [0, -0.35]], (-0.9, -33.0, -16.4), -Y, 12)
    # ------------------------------------------------------------ amidships: two fans that stop it from swinging, on short outriggers
    for s in (1, -1):
        t.metal('outriggers', K).bar((1.4 * s, -31.4, 0.7), (4.6 * s, -31.9, 0.35), 0.24, 0.02, 8).bar((1.4 * s, -31.4, -0.7), (4.6 * s, -31.9, -0.35), 0.24, 0.02, 8)
        fan(t, 'fan ' + ('left' if s > 0 else 'right'), 'base', (6.4 * s, -32.0, 0), 1.6, G, 11 * s)
    # the crew's capsule under the left walk, tanks and a locker under the right
    M = side()
    plate(t, [(-6.1, -30.1), (-2.7, -30.1), (-2.3, -30.7), (-2.5, -32.3), (-3.2, -33.0), (-5.6, -33.0), (-6.3, -32.3), (-6.4, -30.7)], 1.15, side((2.75, 0, 0)), A_, name='capsules', edge=0.16)
    t.windows((3.92, -31.2, -4.9), 1.5, 0.9, about(Y, 90)); t.metal('window frames', K).cube((3.9, -31.2, -4.9), (0.04, 0.56, 0.86))
    t.tray('doors', 'pane', 'deep cobalt').cube((3.9, -31.55, -3.2), (0.05, 0.95, 0.46)); t.metal('door frames', O).cube((3.88, -31.5, -3.2), (0.045, 1.08, 0.58))
    t.lamp((3.95, -30.35, -3.2), X, 0.13, 'glow')
    t.metal('galleries', K).cube((4.5, -32.65, -4.3), (0.6, 0.06, 1.9)); t.rail([V(5.05, -32.6, -6.1), V(5.05, -32.6, -2.5)], 1.05, 'base', O, 1.6, 0.032)
    t.ladder((5.0, -32.6, -6.0), (4.0, FLOOR, -6.0), V(1, 0.2, 0), 0.5)
    for z in (4.9, 3.4):
        t.metal('tanks', 'copper').bar((-2.6, -32.6, z), (-2.6, -30.0, z), 0.62, 0.14, 14)
        t.metal('tank bands', K).hoop((-2.6, -31.9, z), Y, 0.64, 0.05, 14, 5).hoop((-2.6, -30.7, z), Y, 0.64, 0.05, 14, 5)
    t.paint('lockers', O).block((-2.75, -31.2, -4.4), (0.95, 1.0, 1.5), 0.12)
    hazard(t, 'base', (-3.72, -31.2, -4.4), 2.2, 0.5, about(Y, -90), 6)
    # ------------------------------------------------------------ on the deck: a mast with a dish, boxes, the crew, lamps
    dish(t, 'dish', 'base', (0.2, FLOOR, -11.2), 1.0, 2.2)
    t.metal('whips', K).bar((-1.0, FLOOR, -11.6), (-1.2, FLOOR + 5.2, -12.2), 0.05, 0, 5).bar((-1.2, FLOOR, -10.6), (-1.35, FLOOR + 3.6, -11.0), 0.05, 0, 5)
    t.lamp((-1.2, FLOOR + 5.3, -12.2), Y, 0.14, O)
    t.paint('boxes', S_).block((0.2, FLOOR + 0.5, 4.4), (1.0, 0.5, 1.2), 0.1).block((-0.2, FLOOR + 0.4, -4.6), (0.9, 0.4, 0.8), 0.08)
    t.light('dim box screens', DIM, 'base', False).cube((0.2, FLOOR + 1.02, 4.7), (0.4, 0.02, 0.26))
    t.metal('ducts', 'iron').greeble((0, FLOOR, 0), (0, 0, 3.2), (1.1, 0, 0), 12, 0.34, 4, (0.12, 0.3))
    folk.figure(t, 'base', (2.6, FLOOR, 2.4), 60, 'visor', 'tube', None, dict(armL=-40))
    folk.figure(t, 'base', (-2.7, FLOOR, 5.0), 10, 'rust', 'hard', None, dict(armR=-60, foreR=-40))
    for s in (1, -1):
        t.light('dim strips', DIM, 'base', False).cube((1.6 * s, -29.72, 0), (0.03, 0.04, 6.0))
        t.lamp((1.35 * s, -30.6, 13.3), V(0.2 * s, -0.4, 1), 0.36, 'glow')
    # ------------------------------------------------------------ the winch: a drum in an open box, four lines, a spreader that turns, two pairs of tongs
    keel = -35.0
    for s in (1, -1):
        plate(t, [(-3.4, -32.7), (3.4, -32.7), (2.6, -34.9), (-2.6, -34.9)], 0.14, side((1.25 * s, 0, 0)), K, name='winch cheeks', edge=0.05, mat='metal')
    for i, z in enumerate((1.5, -1.5)):
        dr = t.spin('drum' if i == 0 else 'drum aft', (0, -33.8, z), X, 0)
        t.metal('drums', 'iron', dr).lathe([[1.0, -1.0], [1.0, -0.9], [0.62, -0.84], [0.62, 0.84], [1.0, 0.9], [1.0, 1.0]], (0, -33.8, z), X, 18)
        t.tray('drum ropes', 'rubber', 'dark cream', dr).lathe([[0.6, -0.82], [0.8, -0.8], [0.8, 0.8], [0.6, 0.82]], (0, -33.8, z), X, 16)
        for a in range(4):
            t.paint('drum arms', O, dr).cube(V(1.03, -33.8, z) + about(X, a * 90) @ V(0, 0.45, 0), (0.05, 0.4, 0.1), about(X, a * 90))
    wn = t.slide('winch', (0, keel, 0), Y, -48, 1.2)
    yb = keel - 2.4
    g = t.hinge('swivel', (0, yb, 0), Y, -92, 92, wn)
    plate(t, [(-2.1, yb + 0.5), (2.1, yb + 0.5), (1.7, yb + 1.5), (-1.7, yb + 1.5)], 0.42, side(), A_, wn, 'sheave boxes', 0.08)
    t.metal('swivels', 'iron', wn).lathe([[0.55, 0], [0.7, 0.15], [0.7, 0.42], [0, 0.42]], (0, yb + 0.08, 0), Y, 14)
    t.light('dim motor rings', DIM, wn, False).hoop((0, yb + 0.3, 0), Y, 0.71, 0.04, 16, 5)
    for z in (1.6, -1.6):
        t.metal('sheaves', K, wn).lathe([[0.42, -0.5], [0.42, -0.44], [0.3, -0.36], [0.3, 0.36], [0.42, 0.44], [0.42, 0.5]], (0, yb + 1.5, z), X, 14)
        for x in (0.3, -0.3):
            t.rope('base', (x, -34.2, z), wn, (x, yb + 1.55, z), 0.06)
    plate(t, [(-5.3, yb - 0.4), (-5.3, yb + 0.1), (-1.6, yb + 0.12), (1.6, yb + 0.12), (5.3, yb + 0.1), (5.3, yb - 0.4), (4.6, yb - 0.6), (-4.6, yb - 0.6)], 0.36, side(), O, g, 'spreaders', 0.08, cut=[[(z - 1.0, yb - 0.36), (z + 1.0, yb - 0.36), (z + 1.0, yb - 0.06), (z - 1.0, yb - 0.06)] for z in (-2.4, 2.4)], deep=0.1)
    for f in (1, -1):
        hazard(t, g, (0, yb - 0.2, 5.33 * f), 0.7, 0.42, about(Y, 0 if f > 0 else 180), 3)
        t.light('dim strips', DIM, g, False).cube((0.38 * f, yb - 0.12, 0), (0.012, 0.03, 1.0))
    for z in (4.2, -4.2):
        for s in (1, -1):
            j = t.hinge(f'tong {"fore" if z > 0 else "aft"} {"left" if s > 0 else "right"}', (0.3 * s, yb - 0.4, z), Z, -4 if s > 0 else -44, 44 if s > 0 else 4, g)
            jaw = Polygon([(0.0, yb), (0.95, yb - 0.1), (1.95, yb - 1.1), (2.05, yb - 2.5), (1.15, yb - 3.55), (0.2, yb - 3.8), (0.4, yb - 3.35), (1.05, yb - 3.0), (1.5, yb - 2.2), (1.4, yb - 1.4), (0.7, yb - 0.75), (0.1, yb - 0.7)])
            t.put(cast(jaw, 0.2, ((0, 0.6), (0.08, 1))), (np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float), V(0, 0, z)), K, j, 'tongs', 'metal')
            t.piston(g, (0.36 * s, yb + 0.05, z + 0.42), j, (1.6 * s, yb - 0.9, z + 0.42), 0.1, near=(0.3 * s, yb - 0.4, z + 0.42))
    trunk_(t, t.load('log', (0, yb - 1.95, 0), 'log', g), (0, yb - 1.95, -11.0), (0, yb - 1.95, 11.0), 1.28, 3)
    t.info['ways'] = {'hands': 4, 'tongs': ['tong fore left', 'tong fore right', 'tong aft left', 'tong aft right']}
    t.seat('walk', (2.6, FLOOR + 0.05, 0.4))
    t.seat('fore', (0.4, FLOOR + 0.05, 10.6))
    t.seat('gallery', (4.5, -32.55, -4.0))
    return t


def longhorn():
    t = Forge('longhorn', 'Longhorn', 18, kind='walks', about='It walks where no wheel can go. Its crane takes three logs off the pile, lays them in the bunk between the stakes, and carries them to the saw')
    # ------------------------------------------------------------ the frame, end to end, and a cross-head for every pair of legs
    bays = [[(z - 0.9, 5.75), (z + 0.6, 5.75), (z + 1.0, 7.25), (z - 0.5, 7.25)] for z in (-11.2, -8.9, -6.6, 1.0, 3.3, 5.6)]
    plate(t, [(12.4, 7.75), (13.7, 6.9), (12.9, 5.5), (11.4, 5.1), (-19.6, 5.1), (-20.9, 5.9), (-20.9, 7.3), (-20.2, 7.75)], 1.45, side(), G, name='frames', edge=0.16, cut=bays, deep=0.4)
    LEGS = (('fore', 9.0, 11.6, 0.0), ('mid', -3.4, -3.4, 0.5), ('hind', -15.4, -18.0, 0.0))
    for n, z, zf, ph in LEGS:
        plate(t, [(-3.7, 5.35), (-2.0, 4.7), (2.0, 4.7), (3.7, 5.35), (4.0, 6.2), (3.6, 7.6), (-3.6, 7.6), (-4.0, 6.2)], 1.25, front((0, 0, z)), A_, name='cross-heads', edge=0.16, cut=[[(1.7, 5.3), (3.0, 5.7), (3.1, 6.9), (1.7, 6.9)], [(-1.7, 5.3), (-1.7, 6.9), (-3.1, 6.9), (-3.0, 5.7)]], deep=0.2)
        for s in (1, -1):
            name = f'{n} {"left" if s > 0 else "right"}'
            hip, knee, ank = V(3.9 * s, 6.5, z), V(8.6 * s, 10.3, z + (zf - z) * 0.65), V(10.9 * s, 1.3, zf)
            y, h, k, f, out, across = t.leg(name, hip, knee, ank, 'base', (-42, 42), (-46, 46), (-52, 56), 1.3, ph if s > 0 else (ph + 0.5) % 1)
            t.metal('turrets', K, y).lathe([[0, -1.25], [0.85, -1.25], [0.95, -1.05], [0.95, -0.7], [0, -0.7]], hip, Y, 16).lathe([[0, 0.7], [0.95, 0.7], [0.95, 0.95], [0.75, 1.15], [0, 1.15]], hip, Y, 16)
            t.light('dim motor rings', DIM, y, False).hoop(hip + Y * 0.98, Y, 0.92, 0.035, 18, 5)
            F = np.column_stack([out, Y, np.cross(out, Y)])
            for q in (0.82, -0.82):
                t.put(cast(Polygon([(-0.85, -0.85), (0.7, -0.85), (0.95, -0.2), (0.8, 0.8), (-0.85, 0.8)]), 0.13, ((0, 0.6), (0.06, 1))), (F, hip + F[:, 2] * q), K, y, 'forks', 'metal')
            u, L = boom(t, h, hip, knee, Y, 0.58, 0.62, [(0, 0.62), (0.2, 1.2), (0.66, 1.25), (0.88, 0.8), (1, 0.66)], [(0, 0.62), (0.2, 0.75), (0.66, 0.5), (0.88, 0.6), (1, 0.66)], (0.64, 0.6), A_, K, (0.16, 0.85), 0.22, (0.22, 0.62, 2), (0.68, 0.76, O), name='thighs', pipes=2)
            motor(t, hip, across, 0.6, 1.1, h, O, None)
            w, L2 = boom(t, k, knee, ank, out, 0.62, 0.34, [(0, 0.66), (0.08, 1.4), (0.3, 1.5), (0.48, 0.95), (0.9, 0.5), (1, 0.36)], [(0, 0.66), (0.08, 0.6), (0.3, 0.4), (0.48, 0.42), (0.9, 0.34), (1, 0.36)], (0.64, 0.38), A_ if n != 'mid' else G, K, (0.07, 0.88), -0.22, (0.12, 0.4, 2), ((0.76, 0.85, O),), (0.44,), name='shins', pipes=1, glow=(0.54, 0.7, 0.08))
            motor(t, knee, across, 0.72, 0.94, k, S_)
            # rams: under the thigh, and over the knee to a horn behind it
            for q in (0.8, -0.8):
                t.piston(y, hip + out * 0.8 - Y * 0.75 + across * q, h, u(L * 0.5, -0.35) + across * q, 0.12, near=hip + across * q)
            t.metal('ram pins', 'iron', h).bar(u(L * 0.5, -0.35) - across * 0.95, u(L * 0.5, -0.35) + across * 0.95, 0.12, 0.02, 8)
            for q in (0.18, -0.18):
                t.put(cast(Polygon([(-0.1, -0.4), (0.45, -0.2), (0.35, 0.95), (-0.95, 1.2), (-1.2, 0.85), (-0.6, 0.3)]), 0.09, ((0, 0.6), (0.04, 1))), (tech.span(knee, ank, out)[0], knee + across * q), K, k, 'horns', 'metal')
            t.piston(h, u(L * 0.3, 1.5), k, w(-0.95, 0.95), 0.2, near=knee)
            t.put(cast(Polygon([(L * 0.18, 0.9), (L * 0.44, 1.0), (L * 0.36, 1.7), (L * 0.24, 1.7)]), 0.26, ((0, 0.6), (0.05, 1))), tech.span(hip, knee, Y), K, h, 'lugs', 'metal')
            # the foot: a plate with a tread, on a damper in a sleeve
            t.metal('ankles', 'iron', f).ball(ank, 0.36, 14, 9)
            t.metal('dampers', 'pale steel', f).lathe([[0.2, -0.75], [0.2, 0.0]], ank, Y, 12)
            t.metal('feet', K, f).lathe([[1.2, -1.3], [1.32, -1.2], [1.32, -0.98], [1.05, -0.8], [0.5, -0.68], [0.34, -0.32], [0, -0.32]], ank, Y, 8, soft=20)
            t.paint('foot plates', O if n != 'mid' else A_, f).lathe([[1.0, -0.8], [0.52, -0.66], [0.52, -0.6], [1.08, -0.76]], ank, Y, 8, soft=20)
            for a in range(0, 360, 45):
                t.metal('treads', 'iron', f).cube(ank + about(Y, a + 22) @ V(1.24, -1.14, 0), (0.16, 0.15, 0.24), about(Y, a + 22))
            t.lamp(w(L2 * 0.5, 0.86), out - Y * 0.6, 0.16, 'glow', k)
    # ------------------------------------------------------------ the bunk: a grating, five pairs of stakes, a wall that keeps logs off the crane
    t.metal('bunks', K).cube((0, 7.98, -9.0), (2.55, 0.1, 11.6))
    for z in np.linspace(-19.4, 1.4, 14):
        t.metal('bunks', 'iron', 'base', True).cube((0, 8.1, z), (2.5, 0.03, 0.07))
    for i, z in enumerate((-18.2, -13.4, -8.4, -3.6, 0.8)):
        for s in (1, -1):
            M_ = np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float)
            t.put(cast(Polygon([(0.2, 8.0), (2.1, 8.0), (2.75, 8.5), (2.95, 9.4), (2.95, 12.3), (2.62, 12.3), (2.55, 9.7), (2.3, 8.9), (1.7, 8.5), (0.2, 8.42)]), 0.24, ((0, 0.6), (0.07, 1))), (M_, V(0, 0, z)), A_, name='stakes')
            t.paint('stake tips', O).cube((2.785 * s, 12.15, z), (0.19, 0.42, 0.27))
            t.metal('stake bolts', 'iron').bar((2.6 * s, 8.7, z - 0.34), (2.6 * s, 8.7, z + 0.34), 0.16, 0.02, 10)
    for x in np.linspace(-2.5, 2.5, 6):
        t.metal('headboards', K).cube((x, 10.3, 2.95), (0.1, 2.3, 0.12))
    for y in (8.5, 10.4, 12.5):
        t.metal('headboards', O if y > 12 else K).cube((0, y, 2.95), (2.62, 0.13, 0.16))
    for n_, (x, y, r) in enumerate(((-0.98, 9.42, 0.94), (0.98, 9.44, 0.92), (0.0, 11.02, 0.9))):
        trunk_(t, t.load(f'log {n_ + 1}', (x, y, -8), 'log'), (x, y, -18.9), (x, y, 2.1), r, 70 + n_)
    # ------------------------------------------------------------ the crane: a post, a boom, a stick that slides out, a grab on a rotor
    p0, p1, p2 = V(0, 11.0, 5.4), V(0, 17.6, -0.6), V(0, 13.62, -10.4)
    t.metal('crane beds', 'iron').lathe([[1.35, 0], [1.35, 0.3], [1.15, 0.45], [0, 0.45]], (0, 7.7, 5.4), Y, 20).bolts([V(0, 8.05, 5.4) + about(Y, a) @ V(1.25, 0, 0) for a in range(0, 360, 30)], Y, 0.06, 0.06, sides=6)
    cr = t.hinge('crane', V(0, 8.2, 5.4), Y, -200, 200)
    t.paint('crane posts', O, cr).lathe([[1.05, 0], [1.05, 0.7], [0.74, 1.1], [0.74, 1.7], [0, 1.7]], (0, 8.2, 5.4), Y, 10, soft=20)
    t.light('dim motor rings', DIM, cr, False).hoop((0, 8.36, 5.4), Y, 1.06, 0.04, 20, 5)
    for q in (0.66, -0.66):
        t.put(cast(Polygon([(-1.0, 9.6), (1.0, 9.6), (0.8, 10.6), (0.55, 11.6), (-0.55, 11.6), (-1.25, 10.4)]), 0.14, ((0, 0.6), (0.06, 1))), side(V(q, 0, 5.4)), O, cr, 'crane forks')
    bm = t.hinge('boom', p0, X, -62, 24, cr)
    up = V(0, 0.7, 0.7)
    u, L = boom(t, bm, p0, p1, up, 0.5, 0.46, [(0, 0.55), (0.2, 0.9), (0.62, 1.05), (0.88, 0.66), (1, 0.5)], [(0, 0.55), (0.2, 0.7), (0.62, 0.45), (0.88, 0.45), (1, 0.5)], (0.5, 0.42), O, K, (0.13, 0.86), 0.18, (0.2, 0.6, 3), ((0.68, 0.76, A_),), name='crane booms', pipes=2, glow=(0.3, 0.42, -0.42))
    st = t.hinge('stick', p1, X, -112, 62, bm)
    up2 = V(0, 0.9, -0.4)
    w, L2 = boom(t, st, p1, p1 + (p2 - p1) * 0.86, up2, 0.46, 0.3, [(0, 0.5), (0.1, 0.82), (0.4, 0.62), (1, 0.42)], [(0, 0.5), (0.1, 0.42), (0.4, 0.34), (1, 0.4)], (0.4, 0.34), O, K, (0.08, 1.0), 0.18, (0.16, 0.6, 4), ((0.7, 0.78, A_), (0.81, 0.84, A_)), name='crane sticks', pipes=2)
    motor(t, p0, X, 0.52, 0.9, bm, A_); motor(t, p1, X, 0.5, 0.62, st, A_)
    way = unit(p2 - p1)
    ex = t.slide('reach', p2, way, 0, 7.0, st)
    n = np.cross(X, way)
    t.metal('slides', 'pale steel', ex).cube((p1 + p2) / 2 + way * 0.9, (0.2, 0.2, float(np.linalg.norm(p2 - p1)) / 2 - 0.9), np.column_stack([X, n, way]))
    t.metal('slide heads', K, ex).cube(p2 - way * 0.2, (0.3, 0.32, 0.36), np.column_stack([X, n, way]))
    for q in (0.6, -0.6):
        t.piston(cr, V(q, 9.5, 4.6), bm, u(L * 0.4, -0.5) + X * q, 0.15, near=p0 + X * q)
    t.metal('ram pins', 'iron', bm).bar(u(L * 0.4, -0.5) - X * 0.75, u(L * 0.4, -0.5) + X * 0.75, 0.15, 0.02, 8)
    t.piston(bm, u(L * 0.42, 1.35), st, w(-1.0, 0.75), 0.17, near=p1)
    t.put(cast(Polygon([(-0.2, -0.4), (0.4, -0.2), (0.3, 0.75), (-0.95, 1.0), (-1.2, 0.65), (-0.5, 0.25)]), 0.2, ((0, 0.6), (0.05, 1))), tech.span(p1, p2, up2), K, st, 'horns', 'metal')
    t.put(cast(Polygon([(L * 0.33, 0.8), (L * 0.52, 0.85), (L * 0.46, 1.5), (L * 0.38, 1.5)]), 0.28, ((0, 0.6), (0.06, 1))), tech.span(p0, p1, up), K, bm, 'lugs', 'metal')
    t.lamp(w(L2 * 0.5, -0.4), V(0, -1, -0.2), 0.18, 'glow', st); t.lamp(u(L * 0.75, -0.5), V(0, -1, -0.4), 0.18, 'glow', bm)
    hg = t.hinge('hang', p2, X, -100, 130, ex)
    ro = t.hinge('rotor', p2 - Y * 0.7, Y, -180, 180, hg)
    t.pin(p2, X, 0.2, 0.36, hg)
    t.metal('links', K, hg).cube(p2 - Y * 0.32, (0.16, 0.36, 0.2)).lathe([[0, -0.9], [0.44, -0.9], [0.44, -0.62], [0, -0.55]], p2, Y, 14)
    t.light('dim motor rings', DIM, ro, False).hoop(p2 - Y * 0.95, Y, 0.43, 0.035, 16, 5)
    plate(t, [(-0.75, 0.0), (0.75, 0.0), (0.9, -0.35), (0.6, -0.8), (-0.6, -0.8), (-0.9, -0.35)], 0.62, front(p2 - Y * 0.95), O, ro, 'grab heads', 0.08)
    for s in (1, -1):
        c = p2 + V(0.55 * s, -1.55, 0)
        j = t.hinge('grab ' + ('left' if s > 0 else 'right'), c, Z, -6 if s > 0 else -46, 46 if s > 0 else 6, ro)
        for z in (-0.52, 0, 0.52):
            o = [(-0.2, 0.2), (0.35, 0.25), (0.95, -0.5), (0.95, -1.35), (0.45, -2.05), (-0.45, -2.3), (-0.2, -1.95), (0.28, -1.65), (0.6, -1.15), (0.5, -0.65), (0.0, -0.25)]
            if (z == 0) == (s > 0):
                t.put(cast(Polygon(o), 0.13, ((0, 0.5), (0.05, 1))), (np.array([[s, 0, 0], [0, 1, 0], [0, 0, s]], float), c + Z * z), K, j, 'grabs', 'metal')
        t.metal('grab bars', 'iron', j).bar(c + V(0.78 * s, -0.8, -0.66), c + V(0.78 * s, -0.8, 0.66), 0.13, 0.02, 8)
        t.pin(c, Z, 0.17, 0.7, ro)
        t.piston(ro, p2 + V(0.15 * s, -1.2, 0.74), j, c + V(0.8 * s, -0.5, 0.74), 0.08, near=c + Z * 0.74)
    trunk_(t, t.load('held', p2 - Y * 2.6, 'log', ro), p2 + V(0, -2.6, -10.5), p2 + V(0, -2.6, 10.5), 0.92, 81, 'held logs')
    # ------------------------------------------------------------ the cab, high on the right at the front, and beside it what it needs
    t.metal('cab stands', K).cube((-1.55, 8.1, 10.4), (1.05, 0.45, 1.5))
    for z in (9.3, 11.5):
        t.metal('cab stands', 'iron').hoop((-2.2, 8.35, z), Y, 0.2, 0.1, 10, 6).hoop((-0.9, 8.35, z), Y, 0.2, 0.1, 10, 6)
    cab(t, 'base', (-1.55, 8.75, 10.7), (1.45, 1.4, 2.1), A_, None, ('driller', 'visor'), G, door=-1)
    t.ladder((-3.55, 7.7, 8.2), (-3.0, 8.8, 8.2), V(-1, 0, 0), 0.5)
    plate(t, [(7.6, 7.75), (12.3, 7.75), (13.0, 8.3), (12.4, 9.4), (10.6, 10.0), (7.6, 10.0)], 0.95, side((1.75, 0, 0)), G, name='engine housings', edge=0.12, cut=[[(8.0, 8.3), (10.4, 8.3), (10.4, 9.6), (8.0, 9.6)]], deep=0.14)
    for i in range(6):
        t.metal('louvres', K).cube((2.6, 8.45 + i * 0.2, 9.2), (0.06, 0.06, 1.12), about(Z, -30))
    for i, z in enumerate((8.4, 9.2, 10.0)):  # exhausts that glow
        t.metal('stacks', K).pipe([(1.3, 9.9, z), (1.3, 10.6, z), (1.45, 11.1 + 0.25 * i, z - 0.15), (1.9, 11.5 + 0.25 * i, z - 0.5)], 0.17, 9)
        t.light('dim stack heat', HEAT, 'base', False).lathe([[0, 0.01], [0.12, 0.01]], (1.9, 11.5 + 0.25 * i, z - 0.5), V(0.45, 0.4, -0.35), 9)
    for x in (1.2, 2.3):
        t.lamp((x, 9.35, 12.6), V(0, -0.15, 1), 0.28, 'glow')
    dish(t, 'dish', 'base', (1.6, 9.8, 11.4), 0.5, 1.4, 'cream', 0.4)
    # a blade at the front to push a pile together, a bumper with stripes, a winch
    bl = t.hinge('blade', V(0, 5.6, 13.0), X, -20, 46)
    for s in (1, -1):
        t.paint('blade arms', O, bl).arm(V(1.2 * s, 5.6, 13.0), V(1.2 * s, 4.3, 15.4), X, [[-0.3, 0.28], [2.6, 0.24], [2.9, -0.2], [-0.3, -0.3]], 0.17, 0.05)
        t.piston('base', V(1.2 * s, 6.7, 13.2), bl, V(1.2 * s, 5.0, 14.9), 0.12, near=V(1.2 * s, 5.6, 13.0))
    t.put(cast(Polygon([(15.2, 5.3), (15.6, 5.4), (15.35, 4.4), (15.5, 3.4), (16.2, 2.7), (15.9, 2.55), (15.1, 3.2), (14.95, 4.4)]), 3.1, ((0, 0.97), (0.1, 1))), side(), K, bl, 'blades', 'metal')
    hazard(t, bl, (0, 5.0, 15.56), 6.0, 0.55, about(X, 8), 12)
    hazard(t, 'base', (0, 6.55, 13.5), 2.7, 0.5, about(X, 28), 6)
    t.number((1.47, 6.5, 12.0), 1.1, '12', about(Y, 90), True)
    # ------------------------------------------------------------ between the legs: the power plant on the left, the crew on the right, tanks and fins behind
    reactor(t, 'base', V(2.95, 6.3, 2.6), Z, 1.15, 5.4, A_)
    t.metal('plant beds', K).cube((2.2, 5.1, 2.6), (1.0, 0.12, 2.6))
    t.hose([V(2.3, 7.3, 0.6), V(2.6, 8.0, -0.4), V(2.2, 7.6, -1.6)], 0.11, 'base', 'copper')
    plate(t, [(0.2, 7.5), (5.2, 7.5), (5.7, 6.9), (5.5, 5.2), (4.9, 4.7), (0.6, 4.7), (0.0, 5.2), (-0.2, 6.9)], 1.2, side((-2.8, 0, 0)), A_, name='capsules', edge=0.14)
    for z in (0.9, 2.5):
        t.windows((-4.02, 6.3, z), 1.3, 0.85, about(Y, -90)); t.metal('window frames', K).cube((-4.0, 6.3, z), (0.04, 0.52, 0.76))
    t.tray('doors', 'pane', 'deep cobalt').cube((-4.0, 6.05, 4.4), (0.05, 0.95, 0.45)); t.metal('door frames', O).cube((-3.98, 6.08, 4.4), (0.045, 1.08, 0.57))
    t.lamp((-4.05, 7.25, 4.4), -X, 0.12, 'glow')
    t.metal('galleries', K).cube((-4.75, 4.95, 2.7), (0.72, 0.06, 2.7)); t.rail([V(-5.42, 5.0, 0.1), V(-5.42, 5.0, 5.3)], 1.05, 'base', O, 1.7, 0.032)
    t.ladder((-5.1, 0.9, 0.3), (-5.1, 5.0, 0.3), -X, 0.55)
    for s in (1, -1):
        radiator(t, 'base', V(3.0 * s, 6.35, -9.4), V(0, 0, 2.9), V(0.25 * s, 1.15, 0), 13, deep=0.18)
        t.metal('radiator mounts', K).cube((2.1 * s, 6.3, -11.2), (0.75, 0.16, 0.2)).cube((2.1 * s, 6.3, -7.6), (0.75, 0.16, 0.2))
    # the back: lamps, a tow hook, a box of spares, stripes
    hazard(t, 'base', (0, 6.6, -20.93), 2.6, 0.7, about(Y, 180), 6)
    for s in (1, -1):
        t.light('tail lamps', HEAT, 'base', False).cube((1.1 * s, 7.35, -20.93), (0.26, 0.12, 0.04))
        t.light('dim strips', DIM, 'base', False).cube((1.47 * s, 5.35, -9), (0.02, 0.04, 10))
    t.metal('whips', K).bar((2.4, 9.9, 7.9), (2.7, 14.6, 7.3), 0.035, 0, 5)
    folk.figure(t, 'base', (-4.75, 5.01, 1.2), -80, 'visor', 'hard', None, dict(armL=-30))
    t.info['ways'] = {'crane': 'crane'}
    t.seat('gallery', (-4.75, 5.05, 3.4))
    t.seat('engine', (1.75, 10.05, 9.4))
    return t


ALL = (dawdle, longhorn)
