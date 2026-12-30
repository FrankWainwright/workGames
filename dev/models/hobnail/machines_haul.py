# What the Burrow pulls and what it is for: the Dray, a flat wagon with a crane that hooks on behind the forge; the Slip, a stand
# where a town builds a part for the Sleeper out of what is brought there; and the seven parts themselves.
#
# The numbers of the crane (its pins, how far it goes) are read from the model by haul.js, so it can be changed here alone. What lies
# on the bed is drawn by the game: boards are 2.21 m wide and iron 1.75, and the jaws and the stakes are made for that.
import math

import numpy as np

import tech
from castings import Forge, V, X, Y, Z, about, cast, curve, front, side, unit
from machines_home import running_gear, shut
from tech import DIM, boom, cab, hazard, motor, reactor

G, D, L, O, K, C = 'bottle', 'dark bottle', 'cream', 'signal', 'dark iron', 'copper'
BED = 1.62  # how high its floor is


def dray():
    t = Forge('dray', 'Dray', 5.2, kind='truck', about='A wagon for whatever is too big for the kitchen. Its crane lifts 9 t and reaches 12 m')
    r = 0.7
    # ------------------------------------------------------------ frame: two rails under a floor of slats, a tail that slopes up like a boat's
    rail = shut([(-4.45, 1.5), (-4.3, 1.28), (-3.2, 1.12), (3.0, 1.12), (4.35, 1.02), (4.35, 1.3), (3.2, 1.5)])
    for sx in (1, -1):
        t.put(cast(rail, 0.09, ((0, 0.6), (0.03, 1))), side((0.52 * sx, 0, 0)), K, name='chassis', mat='metal')
        t.put(cast(shut([(-4.5, BED + 0.02), (-4.38, 1.36), (-3.9, 1.3), (2.35, 1.3), (2.62, 1.42), (2.62, BED + 0.02)]), 0.07, ((0, 0.6), (0.025, 1))), side((1.4 * sx, 0, 0)), G, name='side rails', crease=20)
        t.put(cast(shut([(-4.3, 1.52), (-4.3, 1.42), (2.4, 1.42), (2.4, 1.52)]), 0.012), side((1.476 * sx, 0, 0)), L, name='side lines')
    for z in np.linspace(-4.2, 2.3, 8):
        t.metal('cross beams', K).cube((0, 1.47, z), (1.36, 0.07, 0.08))
    for i in range(9):  # the slats, worn bright in the middle
        x = -1.2 + i * 0.3
        t.metal('slats', 'timber').cube((x, BED - 0.03, -0.92), (0.13, 0.03, 3.42))
    for z in (-3.9, -2.0, 0.0, 1.95):
        t.metal('slat bands', 'iron', fine=True).cube((0, BED + 0.002, z), (1.34, 0.006, 0.05))
    running_gear(t, 'front', -0.6, r, 0.5, 1.18, pivot=0.62, body=1.42)
    running_gear(t, 'back', -2.25, r, 0.5, 1.18, pivot=0.62, body=1.42)
    # ------------------------------------------------------------ stakes that keep the load in, and the board that keeps it off the crane
    for sx in (1, -1):
        for z in (-3.75, -2.35, 0.55, 1.95):
            a, b = V(1.43 * sx, 1.36, z), V(1.47 * sx, 3.55, z)
            t.put(cast(shut([(0, 0.075), (0.3, 0.09), (2.0, 0.05), (2.2, 0.03), (2.2, -0.03), (2.0, -0.05), (0.3, -0.09), (0, -0.075)]), 0.055, ((0, 0.6), (0.02, 1))), (np.column_stack([unit(b - a), Z, np.cross(unit(b - a), Z)]), a), O if z in (-3.75, 1.95) else K, name='stakes')
            t.metal('stake shoes', K).block((1.44 * sx, 1.5, z), (0.1, 0.2, 0.14), 0.02)
            t.metal('stake pins', 'pale steel', fine=True).bolts([V(1.54 * sx, 1.56, z), V(1.54 * sx, 1.42, z)], X * sx, 0.03, 0.025, sides=6)
    board = shut([(-1.46, 1.42), (1.46, 1.42), (1.46, 2.9), (1.0, 3.42), (-1.0, 3.42), (-1.46, 2.9)])
    win = [shut([(-1.26, 1.72), (-0.32, 1.72), (-0.32, 3.2), (-0.94, 3.2), (-1.26, 2.84)]), shut([(1.26, 1.72), (0.32, 1.72), (0.32, 3.2), (0.94, 3.2), (1.26, 2.84)])]
    t.put(cast(board.difference(win[0]).difference(win[1]), 0.07, ((0, 0.6), (0.025, 1))), front((0, 0, 2.7)), G, name='headboard', crease=20)
    for s in (1, -1):
        for i in range(7):
            t.metal('mesh', K, fine=True).bar((s * (0.36 + i * 0.13), 1.74, 2.7), (s * (0.36 + i * 0.13), 3.18 if i < 5 else 2.95 - (i - 5) * 0.14, 2.7), 0.014, 0, 5)
        for i in range(8):
            t.metal('mesh', K, fine=True).bar((s * 0.32, 1.86 + i * 0.17, 2.7), (s * (1.25 if i < 6 else 1.06), 1.86 + i * 0.17, 2.7), 0.014, 0, 5)
        t.lamp((1.16 * s, 3.5, 2.62), V(0, -0.62, -1), 0.13, 'glow')
        t.light('tail lamps', 'signal', 'base', False).cube((1.18 * s, 1.5, -4.56), (0.1, 0.07, 0.03))
        hazard(t, 'base', (0.78 * s, 1.47, -4.5), 0.7, 0.2, about(Y, 180), 4)
    t.number((0, 2.44, 2.62), 0.5, '7', about(Y, 180))
    # what hangs under it: a box of chains, a tank, a guard so that nobody ends up under the wheels
    t.paint('chain boxes', D).block((1.12, 0.98, 1.3), (0.3, 0.28, 0.72), 0.05)
    t.metal('box latches', 'brass', fine=True).block((1.43, 1.05, 1.0), (0.02, 0.05, 0.08), 0.01).block((1.43, 1.05, 1.6), (0.02, 0.05, 0.08), 0.01)
    t.tray('tanks', 'metal', 'pale steel').lathe([[0, -0.75], [0.24, -0.7], [0.3, -0.56], [0.3, 0.56], [0.24, 0.7], [0, 0.75]], (-1.1, 0.98, 1.3), Z, 14)
    for z in (0.85, 1.75):
        t.metal('tank straps', K, fine=True).hoop((-1.1, 0.98, z), Z, 0.305, 0.022, 14, 5)
    for sx in (1, -1):
        for y in (0.72, 1.02):
            t.metal('guards', L).bar((1.34 * sx, y, -4.1), (1.34 * sx, y, -3.15), 0.035, 0.008, 6)
        t.metal('guards', K).bar((1.34 * sx, 0.68, -3.6), (1.34 * sx, 1.36, -3.6), 0.03, 0, 6)
    # ------------------------------------------------------------ the bar with its eye, which goes up and down with the ground
    bar = t.hinge('drawbar', (0, 1.14, 4.3), X, -55, 55)
    for sx in (1, -1):
        t.metal('drawbars', 'dark iron', bar).bar((0.5 * sx, 1.14, 4.3), (0.1 * sx, 1.12, 5.95), 0.075, 0.01, 8)
        t.metal('drawbar eyes', 'iron').bar((0.36 * sx, 1.14, 4.3), (0.66 * sx, 1.14, 4.3), 0.12, 0.02, 12)
    t.metal('drawbars', 'iron', bar).bar((-0.38, 1.13, 4.95), (0.38, 1.13, 4.95), 0.055, 0.01, 8).hoop((0, 1.12, 6.12), Y, 0.14, 0.055, 16, 8)
    t.hose([V(0.2, 1.4, 4.2), V(0.26, 1.55, 4.8), V(0.12, 1.4, 5.5), V(0.05, 1.2, 6.0)], 0.035, bar, 'hull red')
    # ------------------------------------------------------------ outriggers: they go down while the crane works
    t.metal('outrigger beams', K).cube((0, 1.24, 3.55), (1.3, 0.13, 0.17))
    for sx, n in ((1, 'left'), (-1, 'right')):
        o = t.slide(f'outrigger {n}', (1.2 * sx, 1.24, 3.55), X * sx, 0, 0.95)
        t.metal('outrigger arms', 'pale steel', o).cube((0.78 * sx, 1.24, 3.55), (0.62, 0.085, 0.12))
        t.paint('outrigger heads', O, o).block((1.42 * sx, 1.3, 3.55), (0.16, 0.34, 0.18), 0.04)
        hazard(t, o, (1.42 * sx, 1.36, 3.75), 0.26, 0.4, None, 2)
        j = t.slide(f'jack {n}', (1.42 * sx, 1.0, 3.55), -Y, 0, 1.2, o)
        t.metal('jacks', 'pale steel', j).bar((1.42 * sx, 0.62, 3.55), (1.42 * sx, 1.5, 3.55), 0.075, 0.004, 10)
        t.metal('jack feet', K, j).lathe([[0, 0.5], [0.3, 0.5], [0.3, 0.56], [0.1, 0.68], [0, 0.68]], (1.42 * sx, 0, 3.55), Y, 12)
    # ------------------------------------------------------------ the crane: a post, two links, two tubes that slide out of the second
    P0, E, W = V(0, 4.72, 3.5), V(0, 4.72, -0.2), V(0, 4.72, -3.5)
    t.put(cast(shut([(2.95, 1.3), (4.15, 1.3), (3.95, 2.1), (3.1, 2.1)]), 0.5, ((0, 0.86), (0.07, 1))), side(), D, name='plinths', crease=20)
    t.metal('slew rings', 'iron').lathe([[0.56, 0], [0.56, 0.1], [0.5, 0.14], [0, 0.14]], (0, 2.08, 3.5), Y, 24).bolts([V(0, 2.19, 3.5) + about(Y, a) @ V(0.51, 0, 0) for a in range(0, 360, 30)], Y, 0.03, 0.03, sides=6)
    y = t.hinge('slew', (0, 2.2, 3.5), Y, -180, 180)
    post = curve([(-0.42, 2.2, 1), (0.42, 2.2, 1), (0.34, 2.8), (0.3, 3.9), (0.36, 4.6), (0.22, 5.02), (-0.2, 5.02), (-0.34, 4.6), (-0.3, 3.7), (-0.42, 2.9)])
    for sx in (1, -1):
        t.put(cast(post, 0.07, ((0, 0.6), (0.025, 1))), side((0.27 * sx, 0, 3.5)), O, y, 'crane posts', crease=20)
    t.metal('crane cores', K, y).cube((0, 3.1, 3.5), (0.2, 0.92, 0.2)).lathe([[0.5, 0], [0.5, 0.08], [0.4, 0.16], [0, 0.16]], (0, 2.2, 3.5), Y, 20)
    b = t.hinge('boom', P0, X, -30, 76, y)
    s = t.hinge('stick', E, X, -152, 6, b)
    boom(t, b, P0, E, Y, 0.24, 0.24, [(0, 0.28), (0.16, 0.36), (0.6, 0.3), (1, 0.27)], [(0, 0.28), (0.2, 0.42), (0.55, 0.4), (0.86, 0.26), (1, 0.27)], 0.19, O, K, (0.12, 0.87), 0.12, (0.24, 0.72, 3), ((0.76, 0.8, L), (0.82, 0.84, L)), name='crane booms', pipes=2, glow=None)
    motor(t, P0, X, 0.25, 0.42, b, L, fins=10)
    motor(t, E, X, 0.26, 0.36, s, L, fins=10)
    t.piston(y, V(0, 2.62, 3.12), b, V(0, 4.36, 2.0), 0.1, near=P0)
    u = unit(W - E)
    # the second link is a square tube with an open end; its tubes are in it
    t.put(cast(shut([(-0.2, -0.24), (0.12, -0.27), (3.0, -0.19), (3.0, 0.19), (0.12, 0.27), (-0.2, 0.24)]), 0.17, ((0, 0.7), (0.04, 1))), (np.column_stack([u, Y, np.cross(u, Y)]), E), O, s, 'crane sticks', crease=20)
    for k in (1.0, 1.9, 2.92):
        t.metal('stick collars', K, s).cube(E + u * k, (0.2, 0.225, 0.05))
    t.hose([E + V(0.1, 0.36, 0.3), E + V(0.12, 0.46, -0.2), E + V(0.12, 0.27, -0.9), E + V(0.12, 0.25, -2.8)], 0.035, s)
    s1 = t.slide('reach 1', W, u, 0, 2.6, s)
    t.metal('tubes', 'pale steel', s1).cube(E + u * 1.62, (0.125, 0.14, 1.46))
    t.metal('stick collars', K, s1).cube(E + u * 3.04, (0.15, 0.17, 0.05))
    s2 = t.slide('reach 2', W, u, 0, 2.6, s1)
    t.metal('tubes', 'cream', s2).cube(E + u * 1.72, (0.09, 0.1, 1.5))
    t.metal('stick heads', K, s2).block(W, (0.13, 0.15, 0.13), 0.03).bar(W - X * 0.2, W + X * 0.2, 0.07, 0.01, 10)
    # ------------------------------------------------------------ the grab: it hangs, turns, and closes two rubber jaws on the sides of a load
    h = t.hinge('hang', W, X, -120, 200, s2)
    t.metal('links', 'iron', h).cube(W - Y * 0.15, (0.05, 0.17, 0.09)).cube(W - Y * 0.15 + X * 0.14, (0.025, 0.15, 0.07)).cube(W - Y * 0.15 - X * 0.14, (0.025, 0.15, 0.07))
    q = t.hinge('rotor', W - Y * 0.3, Y, -200, 200, h)
    t.metal('rotors', 'iron', q).lathe([[0, -0.12], [0.2, -0.12], [0.24, -0.06], [0.24, 0.08], [0.16, 0.14], [0, 0.14]], W - Y * 0.34, Y, 16)
    t.paint('grabs', L, q).block(W - Y * 0.56, (0.34, 0.11, 0.98), 0.04)
    for z in (-0.72, 0.72):
        t.metal('grab beams', K, q).cube(W + V(0, -0.56, z), (0.94, 0.07, 0.1))
        hazard(t, q, W + V(0, -0.5, z + math.copysign(0.27, z)), 0.5, 0.12, about(Y, 0 if z > 0 else 180), 4)
    t.light('dim strips', DIM, q, False).cube(W - Y * 0.6 + Z * 0.99, (0.2, 0.02, 0.012)).cube(W - Y * 0.6 - Z * 0.99, (0.2, 0.02, 0.012))
    for sx, n in ((1, 'left'), (-1, 'right')):
        j = t.slide(f'jaw {n}', W + V(0.92 * sx, -0.6, 0), X * sx, 0, 0.55, q)
        t.put(cast(shut([(-0.9, 0.0), (0.9, 0.0), (0.9, -0.62), (0.72, -0.86), (-0.72, -0.86), (-0.9, -0.62)]), 0.03, ((0, 0.6), (0.012, 1))), side(W + V(0.965 * sx, -0.62, 0)), O, j, 'jaws')
        t.metal('jaw pads', K, j).cube(W + V(0.926 * sx, -1.05, 0), (0.014, 0.34, 0.82))
        for z in (-0.72, 0.72):
            t.metal('jaw arms', 'pale steel', j).cube(W + V(0.66 * sx, -0.56, z), (0.3, 0.045, 0.06)).block(W + V(0.98 * sx, -0.62, z), (0.05, 0.13, 0.12), 0.02)
    t.seat('bed', (0, BED + 0.02, 0.6))
    t.info['bed'] = dict(y=BED, z=[-4.2, 2.36], eye=[0, 1.12, 6.12], jaw=0.912, under=0.67, wheels=[-0.6, -2.25], side=1.18)
    t.info['stance'] = {'boom': 14, 'stick': -38, 'hang': 24}
    return t



# ---------------------------------------------------------------- the slip: a bridge that prints a part, layer by layer
def slip():
    t = Forge('slip', 'Workshop', 7.4, kind='still', about='A bed with a bridge that runs along it and melts boards and iron into a part for the Sleeper')
    # ------------------------------------------------------------ the bed: a plate on beams, two saddles that hold the part, rails for the bridge
    t.metal('bed plates', 'iron').block((-1.5, 0.2, 0), (2.5, 0.12, 5.6), 0.06)
    for x in (-3.5, 0.5):
        t.metal('bed beams', K).cube((x, 0.06, 0), (0.16, 0.14, 5.7))
        t.metal('rails', 'pale steel').cube((x, 0.4, 0), (0.07, 0.08, 5.5))
        for z in (-5.4, 5.4):
            t.paint('stops', O).block((x, 0.55, z), (0.17, 0.24, 0.12), 0.03)
    for z in np.linspace(-4.8, 4.8, 9):
        t.metal('sleepers', K, fine=True).cube((-1.5, 0.335, z), (2.2, 0.02, 0.09))
    for z in (-2.1, 2.1):
        t.put(cast(shut([(-1.25, 0.3), (1.25, 0.3), (1.12, 0.92), (0.86, 0.92), (0.6, 0.72), (-0.6, 0.72), (-0.86, 0.92), (-1.12, 0.92)]), 0.16, ((0, 0.6), (0.04, 1))), front((-1.5, 0, z)), L, name='saddles', crease=20)
        t.metal('saddle pads', K).cube((-2.49, 0.925, z), (0.13, 0.02, 0.15)).cube((-0.51, 0.925, z), (0.13, 0.02, 0.15))
    # where the goods lie, painted on the ground, with posts so that nobody backs into the bridge
    for z0, z1 in ((-7.7, -0.55), (0.25, 8.0)):
        for x in (1.75, 4.85):
            t.paint('ground lines', O).cube((x, 0.035, (z0 + z1) / 2), (0.06, 0.012, (z1 - z0) / 2))
        for z in (z0, z1):
            t.paint('ground lines', O).cube((3.3, 0.035, z), (1.6, 0.012, 0.06))
    for z in (-8.2, 8.4):
        t.metal('posts', O).bar((4.95, 0, z), (4.95, 1.0, z), 0.11, 0.02, 8)
        t.light('post lamps', 'signal', 'base', False).lathe([[0.1, 0], [0.1, 0.12], [0, 0.16]], (4.95, 1.0, z), Y, 8)
    # ------------------------------------------------------------ the bridge: legs on wheels, a beam, a head that goes from side to side, and a glass cab for the smith
    b = t.slide('bridge', (-1.5, 0.4, 0), Z, -4.4, 4.4)
    for sx in (1, -1):
        x = -1.5 + 2.0 * sx
        t.put(cast(shut([(-0.75, 0.62), (0.75, 0.62), (0.62, 1.05), (0.3, 1.5), (0.26, 3.9), (0.42, 4.7), (-0.42, 4.7), (-0.26, 3.9), (-0.3, 1.5), (-0.62, 1.05)]), 0.13, ((0, 0.6), (0.04, 1))), side((x, 0, 0)), G, b, 'bridge legs', crease=20)
        for z in (-0.5, 0.5):
            t.metal('rollers', K, b).bar((x - 0.1, 0.58, z), (x + 0.1, 0.58, z), 0.13, 0.02, 12)
        hazard(t, b, (x + 0.14 * sx, 0.84, 0), 1.1, 0.24, about(Y, 90 * sx), 6)
        t.metal('pipes', C, b).pipe([V(x + 0.16 * sx, 1.0, 0.14), V(x + 0.16 * sx, 4.0, 0.12), V(x + 0.05 * sx, 4.9, 0.1)], 0.035, 6)
    t.put(cast(shut([(-2.35, 4.35), (2.35, 4.35), (2.5, 4.62), (2.3, 5.0), (1.2, 5.16), (-1.2, 5.16), (-2.3, 5.0), (-2.5, 4.62)]), 0.34, ((0, 0.8), (0.05, 1))), front((-1.5, 0, 0)), G, b, 'beams', crease=20)
    t.put(cast(shut([(-2.0, 4.66), (2.0, 4.66), (2.0, 4.76), (-2.0, 4.76)]), 0.012), front((-1.5, 0, 0.347)), L, b, 'beam lines')
    t.metal('head rails', 'pale steel', b).cube((-1.5, 4.32, 0.2), (1.8, 0.04, 0.05)).cube((-1.5, 4.32, -0.2), (1.8, 0.04, 0.05))
    # two hoppers on top, one for wood and one for iron, and the melter between them that glows
    for x, colour in ((-2.55, 'timber'), (-0.45, 'iron')):
        t.put(cast(shut([(-0.34, 5.1), (0.34, 5.1), (0.62, 5.75), (0.62, 6.1), (-0.62, 6.1), (-0.62, 5.75)]), 0.5, ((0, 0.86), (0.06, 1))), front((x, 0, 0)), D, b, 'hoppers', crease=20)
        t.metal('hopper loads', colour, b).block((x, 6.08, 0), (0.52, 0.07, 0.42), 0.05)
    reactor(t, b, V(-1.5, 5.62, 0), Y, 0.36, 0.95, K, '#c8622a', 8)
    t.hose([V(-1.5, 5.2, 0.4), V(-1.2, 5.0, 0.72), V(-1.1, 4.4, 0.6), V(-1.4, 4.1, 0.3)], 0.06, b)
    h = t.slide('head', (-1.5, 4.2, 0), X, -1.0, 1.0, b)
    t.paint('heads', O, h).block((-1.5, 4.14, 0), (0.34, 0.15, 0.32), 0.04)
    n = t.slide('nozzle', (-1.5, 3.6, 0), Y, -0.6, 0.6, h)
    t.metal('nozzle tubes', 'pale steel', n).bar((-1.5, 3.0, 0), (-1.5, 4.5, 0), 0.075, 0.004, 10)
    t.metal('nozzles', K, n).lathe([[0, -0.36], [0.06, -0.34], [0.2, 0.06], [0.2, 0.2], [0, 0.2]], (-1.5, 2.96, 0), Y, 12)
    t.light('nozzle light', '#ffb45e', n, False).lathe([[0.055, 0], [0.03, -0.06], [0, -0.07]], (-1.5, 2.62, 0), Y, 8)
    t.lamp((-2.9, 4.22, 0.28), V(0.45, -1, 0.1), 0.12, 'glow', b)
    t.lamp((-0.1, 4.22, 0.28), V(-0.45, -1, 0.1), 0.12, 'glow', b)
    cab(t, b, V(-4.45, 2.3, 0), V(0.62, 0.85, 0.72), O, about(Y, 90), ('moss', 'coat'), door=0, lamps=0)
    t.metal('cab arms', K, b).cube((-3.72, 1.5, 0.35), (0.3, 0.07, 0.07)).cube((-3.72, 1.5, -0.35), (0.3, 0.07, 0.07)).cube((-3.72, 3.1, 0), (0.3, 0.06, 0.3))
    # ------------------------------------------------------------ what drives it, and the sign that is seen from the road
    t.paint('drives', D).block((-1.5, 0.75, -5.35), (0.9, 0.42, 0.34), 0.06)
    motor(t, (-0.35, 0.78, -5.35), X, 0.3, 0.3, 'base', 'iron', fins=10)
    tech.fan(t, 'fan turn', 'base', V(-2.0, 1.2, -5.35), 0.26, K, blades=6, long=0.14)
    m = V(-4.4, 0, 5.4)
    t.metal('masts', K).block(m + V(0, 0.12, 0), (0.3, 0.12, 0.3), 0.04).bar(m, m + V(0, 7.0, 0), 0.09, 0.02, 8)
    t.metal('masts', K).bar(m + V(0, 6.6, 0), m + V(0.0, 6.6, -1.7), 0.05, 0.01, 6)
    hexa = Hex(0.72)
    for z in (-0.65, -1.35):
        t.metal('masts', K).bar(m + V(0, 6.62, z), m + V(0, 6.1, z), 0.025, 0, 5)
    for s, c, k in ((1.0, O, 0.05), (0.8, D, 0.07)):
        t.put(cast(shut([(x * s, y * s) for x, y in hexa]), k), side(m + V(0, 5.7, -1.0)), c, name='signs', crease=20)
    # a wheel with teeth, and in it the head of a dwarf, asleep: two lines for the eyes
    for s in (1, -1):
        t.metal('sign marks', L).hoop(m + V(0.08 * s, 5.7, -1.0), X, 0.36, 0.05, 18, 4)
        for z in (-0.14, 0.14):
            t.metal('sign marks', L).cube(m + V(0.08 * s, 5.74, -1.0 + z), (0.01, 0.03, 0.08))
    t.light('mast lamps', 'signal', 'base', False).lathe([[0.12, 0], [0.14, 0.14], [0, 0.22]], m + V(0, 7.0, 0), Y, 10)
    t.info['stance'] = {'bridge': -4.3, 'nozzle': 0.5}
    return t


def Hex(r):
    return [(r * math.cos(math.radians(60 * i + 30)), r * math.sin(math.radians(60 * i + 30))) for i in range(6)]


# ---------------------------------------------------------------- the seven parts. Each lies on the same skid, 6 m long, with two cheeks for the jaws of the crane (at x = 1.05, up to its top)
def part(id, name, high):
    t = Forge(id, name, high, kind='thing', about='')
    t.info['cut'] = 4
    for sx in (1, -1):
        t.metal('skids', K).block((0.78 * sx, 0.11, 0), (0.09, 0.11, 2.95), 0.03)
        t.paint('skid ends', O).cube((0.78 * sx, 0.12, 2.9), (0.1, 0.12, 0.07)).cube((0.78 * sx, 0.12, -2.9), (0.1, 0.12, 0.07))
        for z in (-0.72, 0.72):
            t.metal('cheeks', K).cube((0.96 * sx, high / 2, z), (0.05, high / 2, 0.08))
        t.paint('cheeks', L).cube((1.015 * sx, high - 0.42, 0), (0.035, 0.36, 0.86))
        for z in (-0.6, 0.6):
            t.paint('cheek marks', O).cube((1.052 * sx, high - 0.42, z), (0.004, 0.3, 0.07))
    for z in (-2.4, -0.72, 0.72, 2.4):
        t.metal('skids', K).cube((0, 0.12, z), (0.8, 0.08, 0.09))
    return t


def bearing():
    t = part('bearing', 'Shoulder Bearing', 1.5)
    for z, r in ((-1.75, 0.68), (1.75, 0.68), (0, 0.7)):  # three rings on one axle, with rollers between them
        c = V(0, 0.92 if z else 0.8, z)
        t.metal('races', 'pale steel').hoop(c, Z, r * 0.82, 0.13, 22, 6)
        t.paint('rings', C if z else 'bottle').lathe([[r * 0.95, -0.3], [r, -0.24], [r, 0.24], [r * 0.95, 0.3], [r * 0.72, 0.3], [r * 0.72, -0.3], [r * 0.95, -0.3]], c, Z, 24)
        for k in range(9):
            a = k * math.tau / 9
            t.metal('rollers', 'iron').bar(c + V(math.cos(a) * r * 0.56, math.sin(a) * r * 0.56, -0.34), c + V(math.cos(a) * r * 0.56, math.sin(a) * r * 0.56, 0.34), r * 0.13, 0.02, 8)
        t.metal('chocks', K).cube((0, 0.2, z), (0.62, 0.12, 0.22))
    t.metal('axles', 'dark iron').bar((0, 0.9, -2.8), (0, 0.9, 2.8), 0.27, 0.05, 14).bolts([V(0.17 * math.cos(a), 0.9 + 0.17 * math.sin(a), 2.8) for a in np.linspace(0, math.tau, 6, endpoint=False)], Z, 0.035, 0.03, sides=6)
    return t


def drum():
    t = part('drum', 'Cable Drum', 1.9)
    c = V(0, 1.05, 0.55)
    for z in (-1.35, 1.35):
        t.paint('flanges', O).lathe([[0.88, -0.07], [0.88, 0.07], [0.5, 0.12], [0, 0.12], [0, -0.12], [0.5, -0.12], [0.88, -0.07]], c + Z * z, Z, 26)
        for k in range(6):
            a = k * math.tau / 6
            t.metal('flange webs', K).cube(c + V(math.cos(a) * 0.52, math.sin(a) * 0.52, z), (0.26, 0.05, 0.12), about(Z, math.degrees(a)))
        t.metal('stands', K).cube((0, 0.55, 0.55 + z * 1.14), (0.34, 0.5, 0.08))
    for i in range(16):
        t.metal('ropes', 'pale steel' if i % 5 else 'iron').hoop(c + Z * (-1.2 + i * 0.16), Z, 0.68, 0.085, 22, 6)
    motor(t, (0, 1.0, -1.7), Z, 0.5, 0.95, 'base', 'bottle', fins=16)
    t.tray('gear cases', 'paint', L).block((0, 0.95, -2.5), (0.6, 0.62, 0.22), 0.08)
    t.metal('couplings', 'brass').lathe([[0.3, -0.12], [0.34, 0], [0.3, 0.12], [0, 0.12]], (0, 1.0, -1.1), Z, 14)
    return t


def lens():
    t = part('lens', 'Eye Glass', 1.7)
    for z, r, w in ((-1.9, 0.62, 0.42), (-0.6, 0.72, 0.5), (0.95, 0.78, 0.62)):  # three barrels, each wider than the one behind it
        t.paint('barrels', {0.62: 'bottle', 0.72: L, 0.78: 'bottle'}[r]).lathe([[r * 0.94, -w], [r, -w + 0.06], [r, w - 0.06], [r * 0.94, w], [r * 0.8, w], [r * 0.8, -w], [r * 0.94, -w]], (0, 0.9, z), Z, 26)
        for q in (-w * 0.55, w * 0.55):
            t.metal('barrel bands', C).hoop((0, 0.9, z + q), Z, r + 0.01, 0.035, 26, 5)
        t.metal('chocks', K).cube((0, 0.2, z), (0.55, 0.12, 0.16))
    t.metal('bellows', K).lathe([[0.55, -1.5], [0.62, -1.44], [0.55, -1.38], [0.62, -1.32], [0.55, -1.26], [0.62, -1.2], [0.55, -1.14]], (0, 0.9, 0), Z, 22)
    t.metal('bellows', K).lathe([[0.62, -0.1], [0.7, 0.0], [0.62, 0.1], [0.7, 0.2], [0.62, 0.3]], (0, 0.9, 0), Z, 22)
    # the glass itself, ground from old ice, in a ring of claws
    t.light('dim glass', '#24525e', 'base', False).lathe([[0.7, 0], [0.62, 0.16], [0.42, 0.32], [0.2, 0.4], [0, 0.42]], (0, 0.9, 1.55), Z, 26)
    t.metal('glass rings', 'brass').hoop((0, 0.9, 1.57), Z, 0.72, 0.06, 26, 6)
    for k in range(8):
        a = math.radians(k * 45 + 22.5)
        t.metal('claws', 'iron').pipe([V(math.cos(a) * 0.78, 0.9 + math.sin(a) * 0.78, 1.4), V(math.cos(a) * 0.74, 0.9 + math.sin(a) * 0.74, 1.72), V(math.cos(a) * 0.58, 0.9 + math.sin(a) * 0.58, 1.8)], 0.035, 6)
    t.metal('hoods', K).cube((0, 0.62, 2.5), (0.6, 0.42, 0.05))
    return t


def ram():
    t = part('ram', 'Elbow Ram', 1.3)
    y = 0.72
    t.paint('cylinders', O).lathe([[0, -2.35], [0.5, -2.35], [0.56, -2.25], [0.56, -2.0], [0.5, -1.95], [0.5, 0.75], [0.57, 0.8], [0.57, 1.05], [0.5, 1.12], [0.3, 1.14]], (0, y, 0), Z, 20)
    t.metal('rods', 'pale steel').bar((0, y, 0.9), (0, y, 2.45), 0.3, 0.01, 18)
    for z, s in ((2.62, 1), (-2.62, -1)):
        t.metal('eyes', K).lathe([[0.42, -0.24], [0.42, 0.24], [0.2, 0.24], [0.2, -0.24], [0.42, -0.24]], (0, y, z), X, 18)
        t.metal('eyes', K).cube((0, y, z - 0.3 * s), (0.2, 0.26, 0.16))
        t.metal('eye rings', 'brass').hoop((0.25, y, z), X, 0.22, 0.04, 14, 5).hoop((-0.25, y, z), X, 0.22, 0.04, 14, 5)
    for z in (-1.5, -0.9, -0.3, 0.3):
        t.metal('cylinder bands', K).hoop((0, y, z), Z, 0.51, 0.045, 20, 5)
    t.metal('pipes', C).pipe([V(0.3, y + 0.42, -2.1), V(0.34, y + 0.52, -1.8), V(0.34, y + 0.52, 0.6), V(0.3, y + 0.45, 0.9)], 0.05, 7).pipe([V(-0.3, y + 0.42, -2.1), V(-0.34, y + 0.52, -1.6), V(-0.34, y + 0.52, -0.9)], 0.05, 7)
    t.metal('valves', 'brass').block((0, y + 0.52, -1.95), (0.3, 0.07, 0.16), 0.03)
    return t


def rib():
    t = part('rib', 'Keel Rib', 1.6)
    line = [(-2.95, 0.34), (-2.0, 0.62), (-0.7, 0.86), (0.7, 0.86), (2.0, 0.62), (2.95, 0.34)]
    outer = curve([(z, y + 0.62 - abs(z) * 0.09) for z, y in line] + [(z, y - 0.12 + abs(z) * 0.02) for z, y in line[::-1]])
    web = outer
    for z, r in ((-2.1, 0.17), (-1.3, 0.23), (-0.42, 0.26), (0.42, 0.26), (1.3, 0.23), (2.1, 0.17)):
        c = (z, 1.12 - 0.16 * abs(z) ** 1.35 * 0.8 + 0.02)
        web = web.difference(shut([(c[0] + r * math.cos(a), c[1] + r * math.sin(a)) for a in np.linspace(0, math.tau, 14, endpoint=False)]))
        for sx in (1, -1):
            t.metal('rib rings', 'iron').hoop((0.42 * sx, c[1], c[0]), X, r, 0.035, 14, 5)
    for sx in (1, -1):
        t.put(cast(web, 0.05, ((0, 0.6), (0.02, 1))), side((0.38 * sx, 0, 0)), C, name='rib webs', crease=20)
    for (z0, y0), (z1, y1) in zip(line, line[1:]):  # the flange on top and the one below, in straight pieces
        for k, e in ((0.62, 0.09), (-0.12, -0.02)):
            a, b = V(0, y0 + k - abs(z0) * e, z0), V(0, y1 + k - abs(z1) * e, z1)
            u = unit(b - a)
            t.metal('rib flanges', K).cube((a + b) / 2, (0.62, 0.05, float(np.linalg.norm(b - a)) / 2 + 0.03), np.column_stack([X, np.cross(u, X), u]))
            t.metal('rivets', 'pale steel', fine=True).bolts([a + (b - a) * q + V(x, 0.05, 0) for q in (0.2, 0.5, 0.8) for x in (-0.5, 0.5)], Y, 0.035, 0.03, sides=6)
    return t


def pump():
    t = part('pump', 'Heart Pump', 2.0)
    for i, z in enumerate((-1.75, -0.6, 0.6, 1.75)):  # four chambers in a row, copper, with light in them
        t.paint('chambers', C).lathe([[0.3, -0.62], [0.52, -0.5], [0.58, -0.2], [0.58, 0.3], [0.46, 0.52], [0.24, 0.62], [0, 0.62]], (0, 1.02, z), Y, 18)
        t.metal('chamber bands', K).hoop((0, 1.0, z), Y, 0.585, 0.045, 20, 5)
        t.metal('caps', 'iron').lathe([[0.26, 0], [0.26, 0.12], [0.16, 0.26], [0, 0.26]], (0, 1.6, z), Y, 12)
        for sx in (1, -1):
            t.light('dim ports', '#d9793a', 'base', False).lathe([[0.15, 0], [0.09, 0.03], [0, 0.04]], (0.56 * sx, 1.1, z), X * sx, 12)
            t.metal('port rings', 'brass').hoop((0.56 * sx, 1.1, z), X, 0.17, 0.035, 14, 5)
    for sx in (1, -1):
        t.metal('mains', 'dark iron').bar((0.44 * sx, 0.42, -2.75), (0.44 * sx, 0.42, 2.75), 0.17, 0.02, 12)
        t.metal('main flanges', 'iron').lathe([[0.26, -0.05], [0.26, 0.05], [0, 0.05]], (0.44 * sx, 0.42, 2.75), Z, 12).lathe([[0.26, -0.05], [0.26, 0.05], [0, 0.05]], (0.44 * sx, 0.42, -2.75), Z, 12)
    t.metal('rockers', 'pale steel').bar((0, 1.88, -1.9), (0, 1.88, 1.9), 0.07, 0.01, 10)
    motor(t, (0, 0.98, 2.55), Z, 0.42, 0.32, 'base', 'bottle', fins=12)
    return t


def gyro():
    t = part('gyro', 'Balance Wheel', 1.9)
    c = V(0, 1.02, 0)
    t.metal('wheels', 'brass').lathe([[0.78, -0.2], [0.84, -0.12], [0.84, 0.12], [0.78, 0.2], [0.55, 0.1], [0.2, 0.14], [0, 0.14], [0, -0.14], [0.2, -0.14], [0.55, -0.1], [0.78, -0.2]], c, Y, 28)
    for a, colour in ((0, O), (62, 'bottle')):
        n = about(Z, 90) @ Y if not a else about(Y, a) @ X
        t.paint('gimbals', colour).hoop(c, n, 0.86, 0.07, 30, 6)
    t.metal('spindles', 'pale steel').bar(c - Y * 0.8, c + Y * 0.8, 0.09, 0.01, 12)
    for s in (1, -1):  # a cage at each end with what keeps it spinning
        t.metal('arms', K).bar(c + Z * 0.86 * s, V(0, 1.0, 1.35 * s), 0.12, 0.02, 10)
        t.paint('housings', L).block((0, 0.92, 1.95 * s), (0.62, 0.62, 0.6), 0.1)
        t.light('dim strips', DIM, 'base', False).cube((0.625, 1.05, 1.95 * s), (0.008, 0.05, 0.42)).cube((-0.625, 1.05, 1.95 * s), (0.008, 0.05, 0.42))
        for k in range(5):
            t.metal('fins', K).cube((0, 1.57, (1.55 + k * 0.2) * s), (0.5, 0.08, 0.03))
        t.metal('plugs', 'brass').bar((0.25, 0.8, 2.55 * s), (0.25, 0.8, 2.8 * s), 0.11, 0.02, 10).bar((-0.25, 0.8, 2.55 * s), (-0.25, 0.8, 2.8 * s), 0.11, 0.02, 10)
    return t


ALL = [dray, slip, bearing, drum, lens, ram, rib, pump, gyro]
