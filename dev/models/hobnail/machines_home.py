# The Burrow: a camper that can go anywhere, and a forge on two wheels behind it. Truck, workshop and home.
# It bends in two places: where the drawbar meets the truck, and where it meets the trailer. Parked, the trailer swings
# round to the right and the two of them make a yard.
import math

import numpy as np

import organs
from castings import Forge, LineString, Point, Polygon, V, X, Y, Z, about, brick, cast, curve, ellipsoid, front, groove, limb, line, lofted, mirrored, place, plan, pockets, prism, rect, ribs, rounded, side, sink, span, tube, turn, union, unit


def shut(pts):
    return curve([(*p, 1) for p in pts])


def boxy(profile, sections, both=3.0):
    """A hull with flat faces: its side view and its front view, cut out of one another. sections: right half of the front view, from the floor up."""
    f = shut(mirrored(sections))
    return place(prism(profile, -both, both), side()) ^ place(prism(f, -9, 9), front())


def running_gear(t, n, z, r, wide, x, bone='base', steer=False, pivot=0.75, body=2.0, colour='signal', near=0.0):
    """A pair of wheels, each on an arm of its own with a spring and a damper."""
    for sx, s in ((1, 'left'), (-1, 'right')):
        piv = V(0.55 * sx, r + 0.22, z + pivot)
        a = t.hinge(f'{n} arm {s}', piv, X, -12, 12, bone)
        ax = V((x - 0.36) * sx, r, z)
        e = V((x - 0.5) * sx, r, z)
        Lk = float(np.linalg.norm(e - piv))
        t.put(cast(limb(Lk, 0.16, 0.22, [(0.1, 0.14), (0.5, 0.2), (0.9, 0.19)], [(0.1, 0.14), (0.5, 0.03), (0.9, 0.18)]), 0.1, ((0, 0.5), (0.04, 1))), span(piv, e, Y), 'dark iron', a, 'wheel arms', 'metal')
        t.piston(bone, V(0.6 * sx, body, z + 0.08 + near), a, V((x - 0.52) * sx, r + 0.12, z + near), 0.08, 'dark iron', eyes=False, sides=10)
        for k in range(6):
            t.metal('springs', colour, a, True).hoop(V((x - 0.53) * sx, r + 0.22 + k * (0.08 if near == 0 else 0.06), z + near), Y, 0.125, 0.02, 12, 5)
        up = t.hinge(f'{n} steer {s}', ax, Y, -34, 34, a) if steer else a
        w = t.spin(f'{n} wheel {s}', V(x * sx, r, z), X, 1, up)
        t.metal('axles', 'dark iron', up).bar(V((x - 0.56) * sx, r, z), V((x - 0.1) * sx, r, z), 0.13, 0.01, 12)
        t.wheel(w, (x * sx, r, z), r, wide, 'cream', 15, side=sx)


def arch(t, z, r, x, wide, bone='base', colour='dark bottle', lip='signal', back=1.0, ahead=1.0, cut=None):
    """A square-shouldered mudguard with a coloured lip."""
    a, h = r + 0.2, 2 * r + 0.2
    pts = [(z - a * 1.12 * back, r * 0.95), (z - a * 0.98, h * 0.86), (z - a * 0.58, h), (z + a * 0.58, h), (z + a * 0.98, h * 0.86), (z + a * 1.12 * ahead, r * 0.95)]
    k = 0.1
    inner = [(z + (p[0] - z) * 0.91, p[1] - k * (1 if 0 < i < 5 else 0)) for i, p in enumerate(pts)]
    p = shut(pts + inner[::-1])
    for sx in (1, -1):
        q = cast(p, wide / 2, ((0, 0.92), (0.02, 1)))
        if cut is not None:  # where there is a room above it, it stops at the floor
            q = place(q, side((x * sx, 0, 0))) - cut
        t.put(q, side((x * sx, 0, 0)) if cut is None else plan(), colour, bone, 'mudguards')
        t.put(cast(p.buffer(0.012, join_style='mitre'), 0.035), side(((x + wide / 2 - 0.02) * sx, 0, 0)), lip, bone, 'mudguard lips')
        t.metal('flaps', 'dark iron', bone).cube((x * sx, r * 0.95 - 0.16, z - a * 1.1 * back), (wide * 0.44, 0.2, 0.014))


def pane_in(t, p, frame, bone='base', trim='dark iron', wide=0.06, bars=0):
    """A window in a wall: a frame that stands proud, a sheet of glass, and perhaps bars."""
    M, a = frame
    t.put(prism(p.buffer(wide, join_style='mitre').difference(p.buffer(-0.01)), -0.03, 0.045), frame, trim, bone, 'window frames', 'metal')
    c = np.array(p.exterior.coords)[:-1]
    t.tray('house glass', 'glass', '#ffffff', bone)._flat([([M @ V(x, y, 0.005) + a for x, y in c], M[:, 2])])
    x0, y0, x1, y1 = p.bounds
    for i in range(bars):
        x = x0 + (i + 1) / (bars + 1) * (x1 - x0)
        t.metal('window bars', trim, bone).bar(M @ V(x, y0, 0.01) + a, M @ V(x, y1, 0.01) + a, 0.018, 0.002, 6)


# ---------------------------------------------------------------- the shell of the house, which machines_snug.py lines from inside
FLOOR = 1.72  # the middle of the floor boards; one walks 2 cm higher
PROFILE = [(-3.0, 1.98), (-2.75, 1.62), (1.02, 1.62), (1.06, 3.36), (2.75, 3.42), (3.3, 3.62), (3.34, 3.86), (2.35, 4.34), (-2.75, 4.42), (-3.3, 3.55), (-3.3, 2.55)]
TILT, SLOPE = math.degrees(math.atan2(0.06, 1.44)), math.degrees(math.atan2(0.42, 1.08))
LONG = shut([(-0.62, -0.3), (0.72, -0.3), (0.52, 0.32), (-0.62, 0.32)])
SMALL = shut([(-0.4, -0.26), (0.4, -0.26), (0.4, 0.26), (-0.28, 0.26)])
DOOR = shut([(-0.44, -0.98), (0.44, -0.98), (0.44, 0.62), (0.3, 0.78), (-0.44, 0.78)])
SKY = shut([(-0.7, -0.24), (0.7, -0.24), (0.58, 0.24), (-0.58, 0.24)])
POP = shut([(-0.82, -2.3), (0.82, -2.3), (0.82, 0.95), (-0.82, 0.95)])
PASSAGE = shut([(-0.43, 1.0), (0.43, 1.0), (0.43, 3.1), (0.31, 3.24), (-0.31, 3.24), (-0.43, 3.1)])  # from the house into the cab
FLUE = V(-1.12, 0, -1.74)  # where the pipe of the stove goes up through the shoulder


def wall_at(sx, z, y):
    """The frame of a place on a side wall: x along it (to the back on the left side), y up, thickness outwards."""
    return about(Y, 90 * sx) @ about(X, -TILT), V((1.44 + (y - 1.86) / 1.44 * 0.06) * sx, y, z)


def shoulder_at(sx, z, k):
    return about(Y, 90 * sx) @ about(X, -SLOPE), V((1.5 - 0.42 * k) * sx, 3.42 + 1.08 * k, z)


def windows_of_house():
    return [(LONG, wall_at(1, -0.55, 2.9)), (SMALL, wall_at(1, -2.35, 2.9)), (SMALL, wall_at(-1, -2.35, 2.9)), (SKY, shoulder_at(1, 1.35, 0.4)), (SKY, shoulder_at(-1, 1.35, 0.4)), (Point(0, 0).buffer(0.21, quad_segs=5), wall_at(-1, -0.6, 2.95))]


def shell(d):
    """The house as a solid, `d` metres in from its outer face."""
    nose = [(0, 3.4 - d), (0.92 - 0.57 * d, 3.4 - d), (1.55 - 0.71 * d, 2.55 - 0.71 * d), (1.55 - 0.71 * d, -3.4), (0, -3.4)]
    return boxy(shut(PROFILE).buffer(-d, join_style='mitre') if d else shut(PROFILE), [(0, 1.5 + d), (1.2 - d * 0.6, 1.5 + d), (1.44 - d, 1.86), (1.5 - d, 3.3), (1.5 - d, 3.42), (1.08 - d, 4.5 - d), (0, 4.5 - d)]) ^ place(prism(shut(mirrored(nose)), 0, 6), plan())


def holes_of_house(more=0.0):
    """Everything that is cut out of its walls."""
    b = lambda p: p.buffer(more, join_style='mitre') if more else p
    return union([place(prism(b(p), -0.5, 0.5), f) for p, f in windows_of_house()] + [place(prism(b(DOOR), -0.5, 0.5), wall_at(-1, 0.42, 2.72)), place(prism(b(POP.buffer(-0.03)), 4.0, 5), plan()), place(prism(b(PASSAGE), 0.7, 1.12), front()), tube((FLUE[0], 3.6, FLUE[2]), (FLUE[0], 5, FLUE[2]), 0.1 + more)])


WHEEL_AT, WHEEL_WAY = V(0.56, 2.7, 2.62), unit(V(0, 0.76, -0.65))


def dial(t, c, n, r, lo, hi, name=None, red=None, marks=9, face='cream'):
    """A round instrument in a panel that looks along n, with a needle of its own if it has a name: the joint `<name> needle`, 0 to 1 over
    the scale. lo, hi: where the scale begins and ends, in degrees from straight up, clockwise as the driver sees it. red: from where on."""
    c, n = np.asarray(c, float), unit(np.asarray(n, float))
    right = unit(np.cross(n, Y))  # to the driver's right, who looks against n
    up = np.cross(right, n)
    way = lambda a: up * math.cos(math.radians(a)) + right * math.sin(math.radians(a))
    t.metal('dial rims', 'brass', fine=True).hoop(c + n * 0.012, n, r * 1.06, r * 0.11, 24, 6)
    t.paint('dial faces', face, fine=True).bar(c - n * 0.02, c + n * 0.006, r, 0.0, 24)
    for i in range(marks):
        a = lo + (hi - lo) * i / (marks - 1)
        big = i % 2 == 0
        w = way(a)
        t.metal('dial marks', 'signal' if red is not None and i / (marks - 1) >= red else 'coal', fine=True).bar(c + w * r * (0.66 if big else 0.78) + n * 0.008, c + w * r * 0.93 + n * 0.008, r * (0.045 if big else 0.028), 0, 4)
    if name:
        b = t.hinge(name + ' needle', c + n * 0.012, -n, 0, hi - lo)
        t.metal('needles', 'signal', b, True).bar(c - way(lo) * r * 0.2 + n * 0.014, c + way(lo) * r * 0.82 + n * 0.014, r * 0.035, 0, 4).bar(c + n * 0.006, c + n * 0.022, r * 0.12, 0.002, 10)
    else:
        a = lo + (hi - lo) * 0.62
        t.metal('needles', 'coal', fine=True).bar(c - way(a) * r * 0.2 + n * 0.014, c + way(a) * r * 0.8 + n * 0.014, r * 0.045, 0, 4)


def cockpit(t):
    """Where the driver sits: what one looks at for hours. Everything has a use: dials behind the wheel, the engine's gauges and the radio in
    the middle, the map board in front of the other seat, switches overhead, and blocks on the pedals because the maker had longer legs."""
    K, O = 'dark iron', 'signal'
    W, A = WHEEL_AT, WHEEL_WAY
    # the floor, the tunnel over the gearbox, and the firewall in front of the knees
    t.metal('cab floor', 'coal').cube((0, 1.8, 2.06), (1.05, 0.02, 0.98))
    t.tray('cab mats', 'rubber', K).cube((0.6, 1.828, 2.5), (0.34, 0.012, 0.42)).cube((-0.6, 1.828, 2.5), (0.34, 0.012, 0.42))
    t.put(cast(shut([(1.1, 1.8), (3.0, 1.8), (3.0, 2.12), (2.3, 2.06), (2.18, 1.88), (1.1, 1.88)]), 0.17, ((0, 0.6), (0.05, 1))), side((0, 0, 0)), 'dark bottle', name='tunnels', mat='paint')
    # the dash: a shelf under the glass, a panel that leans back, and a hood over the big dials
    dash = shut([(2.98, 2.28), (3.12, 2.28), (3.6, 2.5), (3.6, 2.6), (3.1, 2.7), (2.98, 2.62)])
    t.put(place(cast(dash, 1.16, ((0, 0.5), (0.04, 1))), side()) ^ place(prism(shut(mirrored([(0, 3.62), (0.8, 3.62), (1.17, 3.0), (1.2, 2.9), (0, 2.9)])), 0, 5), plan()), (np.eye(3), V(0, 0, 0)), 'dark bottle', name='dashes', mat='paint')
    t.tray('dash pads', 'cloth', 'rust').bar((-1.1, 2.69, 3.04), (1.1, 2.69, 3.04), 0.045, 0.02, 10)
    n = unit(V(0, 0.34, -0.94))
    at = lambda x, y: V(x, y, 2.975 + (y - 2.45) * 0.12)
    # behind the wheel: how fast, and how hard the engine works, under a hood
    hood = shut(mirrored([(0, 2.99), (0.24, 2.98), (0.34, 2.9), (0.34, 2.62), (0, 2.62)]))
    t.put(cast(hood, 0.14, ((0, 0.5), (0.03, 1))), front((0.56, 0, 3.06)), 'coal', name='hoods', mat='metal')
    f = lambda x, y: V(0.56 + x, y, 2.886 if abs(x) > 0.1 else 2.912)
    m = unit(V(0, 0.2, -0.98))
    dial(t, f(0.155, 2.83), m, 0.118, -125, 125, 'speed', None, 11)
    dial(t, f(-0.155, 2.83), m, 0.118, -125, 125, 'revs', 0.79, 9)
    dial(t, f(0, 2.72), m, 0.042, -70, 70, 'grip', None, 5, 'pale steel')
    for i, k in enumerate((O, 'glow', 'azure')):
        t.light('tell-tales', k, 'base', False).ball(f(-0.05 + 0.05 * i, 2.935) + V(0, 0, -0.002), 0.012, 8, 5)
    # the middle: four gauges, a row of switches, the radio
    t.metal('panels', 'iron').cube((-0.02, 2.46, 2.972), (0.24, 0.17, 0.012))
    for i, (x, y) in enumerate(((-0.17, 2.55), (-0.07, 2.55), (0.03, 2.55), (0.13, 2.55))):
        dial(t, V(x, y, 2.955), V(0, 0.1, -1), 0.04, -100, 100, None, 0.8 if i < 2 else None, 5)
    for i in range(7):
        x = -0.2 + i * 0.06
        t.metal('switches', 'pale steel', fine=True).bar((x, 2.465, 2.962), (x, 2.478 if i % 3 else 2.452, 2.928), 0.008, 0.002, 6)
        t.metal('switch plates', 'brass', fine=True).cube((x, 2.465, 2.958), (0.014, 0.022, 0.003))
    t.metal('radios', 'coal').cube((-0.02, 2.36, 2.965), (0.2, 0.055, 0.03))
    t.light('radio dials', 'glow', 'base', False).cube((-0.07, 2.375, 2.932), (0.09, 0.018, 0.003))
    for x in (-0.17, 0.09, 0.15):
        t.metal('radio knobs', 'brass', fine=True).bar((x, 2.35, 2.94), (x, 2.35, 2.915), 0.018, 0.004, 10)
    t.metal('microphones', K).block((0.27, 2.44, 2.93), (0.03, 0.05, 0.02), 0.012)
    t.tray('mic leads', 'rubber', K).pipe([(0.27, 2.39, 2.93), (0.25, 2.2, 2.88), (0.17, 2.18, 2.88), (0.14, 2.31, 2.94)], 0.008, 5)
    # in front of the other seat: a board with the job on it, a locker, and a rail to hold on to
    t.paint('job boards', 'timber').cube((-0.66, 2.68, 3.02), (0.24, 0.16, 0.012), turn(14, 0, 0))
    t.paint('job sheets', 'cream', fine=True).cube((-0.7, 2.69, 3.005), (0.14, 0.12, 0.004), turn(14, 0, 4)).cube((-0.53, 2.67, 3.0), (0.09, 0.09, 0.004), turn(14, 0, -6))
    for i in range(5):
        t.metal('writing', 'coal', fine=True).cube((-0.7 - (i % 2) * 0.012, 2.75 - i * 0.03, 2.989 - i * 0.0076), (0.09 - (i % 3) * 0.018, 0.004, 0.002), turn(14, 0, 4))
    t.put(cast(shut([(-0.95, 2.32), (-0.4, 2.32), (-0.4, 2.52), (-0.95, 2.52)]), 0.012, ((0, 0.3), (0.01, 1))), front((0, 0, 2.965)), 'bottle', name='lockers inside', mat='paint')
    t.metal('locker knobs', 'brass', fine=True).bar((-0.675, 2.42, 2.95), (-0.675, 2.42, 2.92), 0.018, 0.004, 10)
    t.metal('grab rails', 'pale steel').pipe([(-0.98, 2.6, 3.0), (-0.98, 2.62, 2.9), (-0.36, 2.62, 2.9), (-0.36, 2.6, 3.0)], 0.014, 7)
    t.metal('mugs', 'cream', fine=True).lathe([[0, 0], [0.04, 0], [0.044, 0.09], [0.036, 0.09], [0.034, 0.02], [0, 0.02]], V(-0.24, 2.735, 3.05), Y, 14)
    t.metal('bells', 'brass', fine=True).lathe([[0.0, 0.075], [0.022, 0.07], [0.034, 0.03], [0.052, 0.0], [0.044, 0.0], [0, 0.05]], V(1.0, 2.735, 3.03), Y, 14)
    # the wheel on its column, and the levers
    t.metal('columns', K).bar(W - A * 0.03, W - A * 0.62, 0.045, 0.006, 10).block(W - A * 0.16, (0.07, 0.05, 0.05), 0.02)
    sw = t.spin('steering wheel', W, A, 1)
    q = t.metal('steering wheel', K, sw).hoop(W, A, 0.23, 0.021, 28, 9)
    e1, e2 = X, unit(np.cross(A, X))
    for a in (90, 210, 330):
        d = e1 * math.cos(math.radians(a)) + e2 * math.sin(math.radians(a))
        q.bar(W + d * 0.03 - A * 0.02, W + d * 0.22, 0.014, 0.002, 6)
    t.metal('horn buttons', 'brass', sw, True).bar(W - A * 0.035, W + A * 0.012, 0.055, 0.008, 16)
    t.metal('stalks', K, fine=True).bar(W - A * 0.14 + X * 0.06, W - A * 0.1 + X * 0.24, 0.009, 0.002, 6).bar(W - A * 0.14 - X * 0.06, W - A * 0.1 - X * 0.24, 0.009, 0.002, 6)
    g = t.hinge('gear lever', (0.16, 2.06, 2.56), X, -14, 14)
    t.metal('levers', 'pale steel', g).pipe([(0.16, 2.06, 2.56), (0.17, 2.3, 2.58), (0.2, 2.47, 2.52)], 0.014, 7)
    t.metal('lever knobs', O, g).ball((0.2, 2.49, 2.515), 0.036, 12, 8)
    t.tray('gaiters', 'rubber', K).lathe([[0.09, 0], [0.075, 0.05], [0.05, 0.08], [0.03, 0.12]], V(0.16, 2.05, 2.56), Y, 12)
    t.metal('levers', K).bar((0.0, 2.05, 2.36), (0.0, 2.3, 2.52), 0.016, 0.003, 7)
    t.metal('lever knobs', 'hull red').bar((0.0, 2.27, 2.5), (0.0, 2.38, 2.571), 0.022, 0.006, 9)
    # the seats stand on boxes, and there are blocks on the pedals
    for sx in (1, -1):
        c = V(0.56 * sx, 0, 2.06)
        t.paint('seat boxes', 'dark bottle').block(c + V(0, 1.99, 0), (0.24, 0.18, 0.22), 0.03)
        t.tray('seat springs', 'rubber', 'coal').bar(c + V(0, 2.16, 0), c + V(0, 2.22, 0), 0.12, 0.02, 12)
        q = t.paint('seats', 'rust')
        q.block(c + V(0, 2.265, 0.0), (0.27, 0.055, 0.25), 0.045).block(c + V(0, 2.6, -0.27), (0.25, 0.32, 0.055), 0.045, turn(-9, 0, 0)).block(c + V(0, 2.98, -0.335), (0.15, 0.08, 0.045), 0.035, turn(-9, 0, 0))
        for y in (2.42, 2.58, 2.74):
            t.metal('seat seams', K, fine=True).cube(c + V(0, y, -0.208 - (y - 2.6) * 0.16), (0.21, 0.004, 0.004), turn(-9, 0, 0))
    t.metal('foot plates', 'iron').cube((0.56, 1.975, 2.58), (0.25, 0.015, 0.16)).cube((0.56, 1.9, 2.72), (0.24, 0.08, 0.012))
    for x, h in ((0.43, 0.05), (0.56, 0.05), (0.69, 0.035)):
        t.paint('pedal blocks', 'timber').cube((x, 2.07, 2.74), (0.045, h, 0.022), turn(-28, 0, 0))
        t.metal('pedals', 'pale steel', fine=True).bar((x, 2.05, 2.76), (x, 1.98, 2.96), 0.012, 0.002, 6)
    # overhead: a shelf with switches, a lamp to read by, blinds, a mirror
    t.paint('roof shelves', 'dark bottle').cube((-0.02, 3.35, 3.0), (0.27, 0.03, 0.09), turn(18, 0, 0))
    for i in range(6):
        t.metal('switches', 'pale steel', fine=True).bar((0.16 - i * 0.07, 3.32, 2.96), (0.16 - i * 0.07, 3.285, 2.94), 0.009, 0.002, 6)
        t.light('tell-tales', ('glow', 'azure', O)[i % 3], 'base', False).ball((0.16 - i * 0.07, 3.322, 2.918), 0.008, 6, 4)
    t.metal('mirrors inside', K).block((-0.02, 3.24, 3.1), (0.13, 0.035, 0.016), 0.012)
    t.lamp((-0.36, 3.34, 2.2), V(0, -1, 0), 0.05, 'glow')
    for sx in (1, -1):  # the walls: a ledge for the elbow, a net for papers
        t.tray('door pads', 'cloth', 'rust').bar((1.25 * sx, 2.52, 1.5), (1.24 * sx, 2.52, 2.75), 0.04, 0.02, 8)
        t.metal('window winders', 'pale steel', fine=True).bar((1.27 * sx, 2.3, 2.2), (1.2 * sx, 2.3, 2.2), 0.02, 0.003, 8).bar((1.21 * sx, 2.3, 2.2), (1.21 * sx, 2.18, 2.26), 0.01, 0.002, 6)


def burrow():
    t = Forge('burrow', 'Burrow', 4.2, kind='truck', about='A camper that goes anywhere, with a forge on two wheels behind it. Home')
    G, D, L, K, O = 'bottle', 'dark bottle', 'cream', 'dark iron', 'signal'
    # ------------------------------------------------------------ the chassis
    rail = curve([(-3.0, 1.55, 1), (-2.2, 1.6), (-0.9, 1.22), (0.7, 1.22), (1.7, 1.55), (2.9, 1.5), (3.75, 1.2, 1), (3.75, 0.92, 1), (2.9, 1.18), (1.8, 1.22), (0.7, 0.9), (-0.9, 0.9), (-2.1, 1.26), (-3.0, 1.22, 1)])
    for x in (0.48, -0.48):
        t.put(cast(rail, 0.09, ((0, 0.6), (0.04, 1))), side((x, 0, 0)), K, name='rails', mat='metal')
    for z, y in ((-2.85, 1.38), (-0.6, 1.06), (0.6, 1.06), (3.6, 1.05)):
        t.metal('crossbars', 'iron').bar((-0.48, y, z), (0.48, y, z), 0.07, 0.01, 8)
    t.metal('crossbars', 'iron').bar((0, 1.05, -1.9), (0, 1.05, 2.6), 0.07, 0.01, 8)
    t.metal('gearboxes', 'iron').block((0, 1.05, 0.3), (0.28, 0.24, 0.5), 0.06)
    r = 0.93
    running_gear(t, 'front', 2.62, r, 0.58, 1.2, steer=True, pivot=-0.8, body=1.95)
    running_gear(t, 'back', -1.72, r, 0.58, 1.2, pivot=0.8, body=1.64, near=0.42)
    arch(t, 2.62, r, 1.2, 0.64)
    arch(t, -1.72, r, 1.2, 0.64, cut=shell(0.06) ^ brick((0, 2.7, -1.1), (1.5, 1.0, 2.2)))
    for sx in (1, -1):  # between the wheels: lockers on one side, a tank on the other, and a step all along
        t.put(cast(shut([(-0.46, 0.78), (1.28, 0.78), (1.38, 0.95), (1.38, 1.5), (-0.52, 1.5), (-0.52, 0.95)]), 0.36, ((0, 0.8), (0.06, 1))), side((1.02 * sx, 0, 0)), D if sx > 0 else 'iron', name='lockers', mat='paint' if sx > 0 else 'metal')
        t.metal('side steps', K).cube((1.4 * sx, 0.72, 0.43), (0.16, 0.03, 0.9))
        t.hazard((1.565 * sx, 0.72, 0.43), 1.7, 0.09, turn(0, 90 * sx, 0))
    for z in (0.12, 0.72):
        t.metal('locker latches', 'pale steel', fine=True).cube((1.39, 1.22, z), (0.02, 0.035, 0.07))
    # the exhaust: out of the engine, along the frame and up the side, where its smoke clears the roof
    t.metal('exhausts', 'iron').pipe([(-0.4, 1.3, 3.0), (-0.9, 1.42, 1.5), (-1.5, 1.5, 1.16), (-1.6, 1.75, 1.16), (-1.6, 4.7, 1.16), (-1.6, 4.86, 1.09)], 0.06, 10, curve=False)
    t.metal('heat shields', 'pale steel').bar((-1.6, 2.0, 1.16), (-1.6, 3.7, 1.16), 0.095, 0.01, 12)
    for y in (2.1, 3.0, 3.6):
        t.metal('exhaust straps', K).cube((-1.53, y, 1.16), (0.1, 0.03, 0.05))
    # ------------------------------------------------------------ the cab: a wedge with a chin
    prof = shut([(1.1, 1.62), (1.95, 1.72), (3.35, 1.72), (3.5, 1.3), (3.95, 1.3), (4.12, 1.62), (3.98, 2.3), (3.62, 2.5), (1.1, 2.56)])
    nose = boxy(prof, [(0, 1.0), (1.12, 1.0), (1.38, 1.5), (1.42, 2.2), (1.3, 2.7), (0, 2.7)]) ^ place(prism(shut(mirrored([(0, 4.2), (0.95, 4.16), (1.32, 3.72), (1.45, 2.9), (1.45, 1.0), (0, 1.0)])), 0, 5), plan())
    nose = nose - union([place(prism(shut([(0.62 * s - 0.012, 4.4), (0.62 * s + 0.012, 4.4), (0.8 * s + 0.012, 3.4), (0.8 * s - 0.012, 3.4)]), 2.36, 3), plan()) for s in (1, -1)])
    # room for two: the wedge is hollow from the firewall to the house, and in front of that is the engine
    nose = nose - boxy(shut([(1.0, 1.79), (3.02, 1.79), (3.02, 2.44), (3.16, 2.8), (1.0, 2.8)]), [(0, 1.7), (1.06, 1.7), (1.3, 1.9), (1.34, 2.2), (1.24, 2.8), (0, 2.8)])
    t.put(nose, front(), G, name='cab', crease=20)
    cockpit(t)
    c0 = [(0.86, 2.46, 3.66), (1.3, 2.52, 2.95), (1.33, 2.54, 1.2), (0.74, 3.42, 3.2), (1.12, 3.42, 2.6), (1.14, 3.42, 1.2)]
    t.put(cast(shut(mirrored([(0, 3.4), (1.13, 3.4), (1.31, 2.55), (0, 2.55)])).difference(PASSAGE), 0.02), front((0, 0, 1.2)), G, name='cab backs', crease=20)
    t.canopy([p for q in c0 for p in (q, (-q[0], q[1], q[2]))], 'base', K, 0.05, lambda n, m: n[1] > 0.8, G, leave=lambda n, m: n[2] < -0.8 or n[1] < -0.8, bars=[((1.315, 2.53, 2.2), (1.13, 3.42, 2.05)), ((-1.315, 2.53, 2.2), (-1.13, 3.42, 2.05)), ((0, 2.48, 3.67), (0, 3.42, 3.21))])
    # chin, grille and lamps sit back in a dark mask
    mask = shut(mirrored([(0, 2.18), (0.98, 2.12), (1.04, 1.74), (0.78, 1.52), (0, 1.52)]))
    t.put(cast(mask, 0.05), (turn(-11.6, 0, 0), V(0, 0.07, 3.68)), 'coal', name='masks', mat='metal')
    for i in range(5):
        t.metal('grille bars', 'iron').cube((0, 1.68 + i * 0.095, 4.12 - i * 0.02), (0.44, 0.022, 0.03))
    for sx in (1, -1):
        t.lamp((0.74 * sx, 1.9, 4.1), V(0.06 * sx, 0, 1), 0.19, 'glow')
        t.light('indicators', O, 'base', False).cube((1.24 * sx, 1.98, 3.86), (0.09, 0.07, 0.1), about(Y, 42 * sx))
    # a bull bar one can climb, with a winch behind it
    b = t.metal('bull bars', K)
    for sx in (1, -1):
        b.pipe([(0.62 * sx, 1.22, 3.95), (0.66 * sx, 1.24, 4.42), (0.64 * sx, 1.75, 4.52), (0.6 * sx, 2.3, 4.42), (0.56 * sx, 2.56, 4.05)], 0.05, 8, curve=False)
        b.pipe([(0.64 * sx, 1.5, 4.47), (1.2 * sx, 1.5, 4.25), (1.44 * sx, 1.5, 3.75)], 0.045, 8, curve=False)
        b.bar((1.2 * sx, 1.5, 4.25), (1.2 * sx, 1.9, 4.18), 0.035, 0.004, 7)
    for y, z in ((1.24, 4.42), (1.75, 4.52), (2.3, 4.42)):
        b.bar((-0.65, y, z), (0.65, y, z), 0.045, 0.005, 8)
    w = t.spin('winch', (0, 1.38, 4.2), X, 1)
    t.metal('winch', 'brass', w).bar((-0.3, 1.38, 4.2), (0.3, 1.38, 4.2), 0.12, 0.01, 12)
    t.metal('skid plates', 'pale steel').slab([[3.3, 0.98], [3.95, 1.24], [3.93, 1.32], [3.3, 1.06]], -0.6, 0.6, 'x', 0.0)
    for sd, n in ((1, 'left'), (-1, 'right')):
        d = t.hinge('cab door ' + n, (1.42 * sd, 1.9, 2.86), Y, -72 if sd > 0 else 0, 0 if sd > 0 else 72, lid=True)
        p = shut([(1.62, 1.86), (2.8, 1.98), (2.78, 2.4), (1.62, 2.42)])
        t.put(cast(p, 0.035, ((0, 0.4), (0.03, 1))), (side()[0] @ np.eye(3), V(1.415 * sd, 0, 0)), D, d, 'cab doors')
        t.grab((1.45 * sd, 2.3, 1.7), (1.45 * sd, 2.3, 1.94), (0.06 * sd, 0, 0), 0.016, d, K)
        t.metal('mirrors', K).pipe([(1.36 * sd, 2.56, 3.0), (1.74 * sd, 2.62, 3.2), (1.74 * sd, 3.2, 3.15)], 0.022, 6, curve=False)
        t.metal('mirrors', K).block((1.75 * sd, 2.94, 3.13), (0.12, 0.22, 0.045), 0.03)
    # ------------------------------------------------------------ the camper: slab sides, broken shoulders, a loft over the cab
    solid, hollow = shell(0), shell(0.07)
    walls = solid - hollow - holes_of_house()
    spots, fd, doorp, pop = windows_of_house(), wall_at(-1, 0.42, 2.72), DOOR, POP
    # the coat: green, a cream belt that climbs towards the cab, an orange line under it
    belt = prism(shut([(-4, 2.42), (-0.2, 2.42), (0.55, 3.14), (4, 3.14), (4, 3.4), (0.42, 3.4), (-0.32, 2.7), (-4, 2.7)]), -3, 3)
    line_ = prism(shut([(-4, 2.33), (-0.16, 2.33), (0.6, 3.05), (4, 3.05), (4, 3.14), (0.55, 3.14), (-0.2, 2.42), (-4, 2.42)]), -3, 3)
    belt, line_ = place(belt, side()), place(line_, side())
    outside = solid - boxy(shut(PROFILE).buffer(-0.02, join_style='mitre'), [(0, 1.52), (1.19, 1.52), (1.42, 1.86), (1.48, 3.3), (1.48, 3.42), (1.06, 4.48), (0, 4.48)])
    t.put((walls ^ belt), front(), L, name='belt', crease=20)
    t.put((walls ^ line_), front(), O, name='line', crease=20)
    rest = walls - belt - line_
    for zc in (-1.62, 0.98):  # sheets meet here
        rest = rest - (place(prism(rect(-3, 0, 3, 6), zc - 0.012, zc + 0.012), front()) ^ outside)
    t.put(rest, front(), G, name='camper', crease=20)
    for p, f in spots:
        pane_in(t, p, f, bars=1 if p is LONG else 0)
    M, a = fd
    d = t.hinge('house door', M @ V(-0.44, 0, 0) + a, Y, 0, 115, lid=True)
    lite = shut([(-0.24, 0.1), (0.24, 0.1), (0.24, 0.48), (0.14, 0.58), (-0.24, 0.58)])
    t.put(prism(doorp.buffer(-0.015, join_style='mitre').difference(lite), -0.05, 0.03), fd, O, d, 'house doors', crease=20)
    pane_in(t, lite, (M, a + M @ V(0, 0, 0.02)), d, 'cream', 0.035)
    t.metal('handles', 'pale steel', d, True).bar(M @ V(0.33, -0.25, 0.08) + a, M @ V(0.33, 0.0, 0.08) + a, 0.02, 0.004, 6)
    st = t.slide('steps', (-1.2, 1.4, 0.42), -X, 0, 0.62)
    for i in range(3):
        t.metal('house steps', 'iron', st).cube((-0.86 - i * 0.24 + 0.1, 1.5 - i * 0.36, 0.42), (0.14, 0.025, 0.4))
    for z in (0.04, 0.8):
        t.metal('house steps', 'iron', st).bar((-0.72, 1.52, z), (-1.3, 0.72, z), 0.03, 0.004, 6)
    # ------------------------------------------------------------ the roof that lifts: hinged at the back, canvas at the sides
    hp = V(0, 4.44, -2.28)
    pt = t.hinge('pop-top', hp, X, -17, 0, lid=True)
    t.put(cast(pop.buffer(0.08, join_style='mitre'), 0.1, ((0, 0.35), (0.1, 1)), low=0.02), plan((0, 4.45, 0)), L, pt, 'pop-tops', crease=20)
    t.put(cast(shut([(-0.62, -1.9), (0.62, -1.9), (0.62, -0.35), (-0.62, -0.35)]), 0.03), plan((0, 4.57, 0)), 'cobalt', pt, 'solar panels', 'metal')
    for x in (-0.31, 0, 0.31):
        t.metal('panel lines', 'pale steel', pt, True).cube((x, 4.602, -1.12), (0.008, 0.002, 0.77))
    for i in range(4):
        t.metal('panel lines', 'pale steel', pt, True).cube((0, 4.602, -1.9 + i * 0.5), (0.62, 0.002, 0.008))
    # folded away while the roof is shut: the game gives `canvas` as much of its height as the roof is open
    cv = t.load('canvas', (0, 4.42, 0), 'canvas', pt, heap=True)
    for sx in (1, -1):
        t.put(cast(shut([(-2.25, 4.42), (0.92, 4.42), (0.9, 3.5), (-0.9, 4.02)]), 0.014), side((0.78 * sx, 0, 0)), 'dark cream', cv, 'canvas', 'cloth')
        t.put(cast(shut([(-0.35, 4.3), (0.6, 4.3), (0.6, 3.86), (0.2, 3.94), (-0.35, 4.08)]), 0.018), side((0.78 * sx, 0, 0)), 'slate blue', cv, 'canvas windows', 'cloth')
    t.put(cast(shut([(-0.78, 4.42), (0.78, 4.42), (0.78, 3.5), (-0.78, 3.5)]), 0.014), front((0, 0, 0.9)), 'dark cream', cv, 'canvas', 'cloth')
    # the loft: lamps under its brow, a rack on top of it
    for x in (-0.72, -0.27, 0.27, 0.72):
        t.lamp((x, 3.72 - 0.0, 3.36 - max(0, abs(x) - 0.5) * 0.2), V(x * 0.15, -0.1, 1), 0.15 if abs(x) < 0.5 else 0.12, 'glow')
    rk = t.metal('racks', K)
    for sx in (1, -1):
        rk.pipe([(1.0 * sx, 4.38, 1.1), (1.02 * sx, 4.62, 1.1), (0.94 * sx, 4.62, 2.5), (0.92 * sx, 4.28, 2.5)], 0.028, 7, curve=False)
        rk.bar((0.98 * sx, 4.36, 1.8), (0.98 * sx, 4.62, 1.8), 0.022, 0.003, 6)
    rk.bar((-0.94, 4.62, 2.5), (0.94, 4.62, 2.5), 0.028, 0.004, 7)
    q = t.paint('crates', 'timber')
    q.block((-0.5, 4.6, 1.6), (0.36, 0.2, 0.42), 0.03, turn(0, 5, 0)).block((0.36, 4.56, 1.42), (0.3, 0.16, 0.28), 0.03, turn(0, -9, 0))
    for z in (1.38, 1.82):
        t.metal('straps', K, fine=True).cube((-0.5, 4.605, z), (0.37, 0.205, 0.025), turn(0, 5, 0))
    t.tray('bed rolls', 'cloth', 'rust').bar((-0.55, 4.52, 2.2), (0.6, 4.5, 2.26), 0.17, 0.04, 14)
    for i, k in enumerate(('hull red', 'mustard')):
        t.paint('jerrycans', k).block((0.52 + i * 0.24, 4.62, 1.88), (0.1, 0.22, 0.14), 0.035)
    # snorkel, whip, ladder and spare wheel
    t.metal('snorkels', K).pipe([(1.34, 2.2, 1.14), (1.52, 2.5, 1.12), (1.56, 3.4, 1.12), (1.42, 4.3, 1.1), (1.42, 4.62, 1.2)], 0.075, 10)
    t.metal('snorkel caps', O).bar((1.42, 4.6, 1.14), (1.42, 4.66, 1.42), 0.1, 0.02, 12)
    t.metal('whips', 'iron', fine=True).pipe([(-1.3, 2.5, 3.1), (-1.36, 4.4, 2.9), (-1.5, 6.1, 2.2)], 0.014, 5)
    back = V(-0.55, 2.9, -3.42)
    t.tray('spare wheel', 'rubber', K).lathe([[0.36, -0.14], [0.72, -0.2], [0.8, -0.12], [0.8, 0.12], [0.72, 0.2], [0.36, 0.14]], back, Z, 24, hint=Y)
    t.paint('spare rims', L).lathe([[0, 0.02], [0.32, 0.05], [0.38, 0.1], [0.38, -0.1], [0, -0.1]], back, -Z, 18, hint=Y)
    t.ladder((0.75, 1.95, -3.38), (0.75, 4.3, -3.02), (0, 0, -1), 0.46, 'base', K, 0.34)
    for sx in (1, -1):
        t.light('tail lamps', 'signal', 'base', False).cube((1.24 * sx, 2.28, -3.18), (0.07, 0.2, 0.03), turn(-15, 0, 0))
    # an awning along the right, over the door
    aw = t.hinge('awning', (-1.53, 3.42, -0.25), Z, -84, 0)
    t.tray('awnings', 'cloth', O, aw).cube((-1.57, 2.98, -1.62), (0.014, 0.42, 0.62), turn(0, 0, -2))
    for i in range(3):
        t.tray('awnings', 'cloth', L, aw).cube((-1.57, 2.98, -2.02 + i * 0.4), (0.018, 0.425, 0.1), turn(0, 0, -2))
    # what lies inside is a model of its own, which the game draws only from close by: machines_snug.py. This is what belongs to it outside:
    # the flue with its hat, the caps for water and gas, and a grille that lets air in to the stove
    f0 = V(FLUE[0], 4.05, FLUE[2])
    t.metal('flues', 'dark iron').bar(f0, f0 + V(0, 0.82, 0), 0.075, 0.004, 12).lathe([[0.2, 0], [0.2, 0.02], [0.085, 0.1], [0.075, 0.1]], f0 + V(0, 0.1, 0), Y, 14)
    t.metal('flue hats', 'copper').lathe([[0.075, 0], [0.09, 0.02], [0.16, 0.03], [0.02, 0.12], [0, 0.12]], f0 + V(0, 0.86, 0), Y, 14).bar(f0 + V(0.05, 0.78, 0), f0 + V(0.05, 0.9, 0), 0.008, 0, 5).bar(f0 + V(-0.05, 0.78, 0), f0 + V(-0.05, 0.9, 0), 0.008, 0, 5)
    for z, y, k in ((-1.05, 2.2, 'cobalt'), (-1.28, 2.2, 'hull red')):
        M, a = wall_at(-1, z, y)
        t.metal('fillers', 'pale steel').lathe([[0.075, -0.02], [0.075, 0.02], [0.06, 0.03]], a, M[:, 2], 14)
        t.paint('filler caps', k).lathe([[0.055, 0.0], [0.055, 0.045], [0.04, 0.055], [0, 0.055]], a, M[:, 2], 12)
    M, a = wall_at(-1, -1.74, 2.1)
    for i in range(5):
        t.metal('vents', 'dark iron', fine=True).cube(a + M @ V(0, -0.08 + i * 0.04, 0.01), (0.12, 0.012, 0.012), M @ about(X, 30))
    # ------------------------------------------------------------ pivot one: the hitch. Pivot two: the turntable of the trailer
    h1, h2 = V(0, 1.12, -3.35), V(0, 1.12, -5.25)
    t.metal('hitches', 'iron').block((0, 1.2, -3.12), (0.24, 0.16, 0.24), 0.04).bar((0, 0.98, -3.35), (0, 1.36, -3.35), 0.08, 0.01, 12)
    b1 = t.hinge('hitch', h1, Y, -75, 75)
    t.metal('hitch eyes', K, b1).hoop(h1, Y, 0.16, 0.06, 18, 8)
    for sx in (1, -1):
        t.metal('drawbars', 'dark iron', b1).bar(h1 + V(0.05 * sx, 0, -0.16), h2 + V(0.42 * sx, 0, 0.1), 0.075, 0.01, 8)
    t.metal('drawbars', 'iron', b1).bar(h2 + V(-0.5, 0, 0.1), h2 + V(0.5, 0, 0.1), 0.075, 0.01, 8).lathe([[0, -0.1], [0.4, -0.1], [0.46, -0.04], [0.46, 0.06], [0.4, 0.1], [0, 0.1]], h2, Y, 22)
    t.hose([h1 + V(0.2, 0.4, 0.3), h1 + V(0.3, 0.25, -0.3), h1 + V(0.2, 0.3, -1.0), h2 + V(0.16, 0.32, 0.4)], 0.035, b1, 'hull red')
    t.paint('drawbar boxes', D, b1).block(h1 + V(0, 0.22, -1.1), (0.24, 0.16, 0.26), 0.04)
    tr = t.hinge('trailer', h2, Y, -80, 80, b1)
    tz = -6.55
    t.metal('trailer rails', K, tr).slab([[-7.9, 1.22], [-4.95, 1.22], [-4.95, 1.42], [-7.9, 1.42]], 0.36, 0.52, 'x', 0.02, both=True)
    t.metal('turntables', 'iron', tr).lathe([[0, 0.1], [0.44, 0.1], [0.44, 0.2], [0, 0.2]], h2, Y, 22)
    running_gear(t, 'trailer', tz - 0.05, r, 0.58, 1.2, tr, pivot=0.8, body=1.98)
    arch(t, tz - 0.05, r, 1.2, 0.64, tr)
    prof2 = shut([(-8.2, 2.0), (-7.95, 1.62), (-5.0, 1.62), (-4.78, 1.95), (-4.78, 3.0), (-5.2, 3.72), (-7.75, 3.72), (-8.32, 2.95)])
    sec2 = [(0, 1.5), (1.2, 1.5), (1.44, 1.86), (1.48, 2.85), (1.1, 3.72), (0, 3.72)]
    s2 = boxy(prof2, sec2)
    in2 = boxy(prof2.buffer(-0.07, join_style='mitre'), [(0, 1.5), (1.14, 1.57), (1.37, 1.86), (1.41, 2.85), (1.04, 3.64), (0, 3.64)])
    w2 = s2 - in2
    # the right side opens: the lower half folds down as a counter, the upper half up as a roof
    gap = place(prism(rect(-7.75, 1.98, -5.3, 3.3), -3, 0), side())
    lid_ = place(prism(rect(-7.75, 2.72, -5.3, 3.3), -3, 0), side())
    cnt = place(prism(rect(-7.75, 1.98, -5.3, 2.7), -3, 0), side())
    belt2 = place(prism(shut([(-9, 2.42), (-4, 2.42), (-4, 2.7), (-9, 2.7)]), -3, 3), side())
    lin2 = place(prism(shut([(-9, 2.33), (-4, 2.33), (-4, 2.42), (-9, 2.42)]), -3, 3), side())
    up_ = t.hinge('forge roof', (-1.32, 3.32, tz), Z, -88, 0, tr, lid=True)
    dn_ = t.hinge('counter', (-1.45, 1.96, tz), Z, 0, 92, tr, lid=True)
    for piece, bone in (((w2 - gap), tr), ((w2 ^ lid_), up_), ((w2 ^ cnt), dn_)):
        t.put(piece ^ belt2, front(), L, bone, 'trailer belts', crease=20) if (piece ^ belt2).num_tri() else None
        t.put(piece ^ lin2, front(), O, bone, 'trailer lines', crease=20) if (piece ^ lin2).num_tri() else None
        t.put(piece - belt2 - lin2, front(), G, bone, 'trailers', crease=20)
    for sx in (1, -1):
        for z in (-7.75, -5.3):
            t.metal('trailer ribs', K, tr).cube((1.5 * sx, 2.4, z + (0.05 if z < -6 else -0.05) * 0), (0.02, 0.5, 0.035))
    # the forge: a hearth with a hood, an anvil on a slide, tools on the wall
    t.metal('forge floor', 'timber', tr).cube((0, 1.7, tz), (1.3, 0.02, 1.5))
    s = t.metal('hearths', K, tr)
    s.slab([[-7.7, 1.7], [-6.75, 1.7], [-6.75, 2.35], [-7.7, 2.35]], 0.1, 1.2, 'x', 0.05)
    t.light('coals', 'ember', tr, False).cube((0.6, 2.36, -7.22), (0.42, 0.05, 0.34))
    t.metal('hoods', 'copper', tr).lathe([[0.62, 2.95], [0.6, 3.0], [0.16, 3.5], [0.16, 4.35], [0, 4.35]], (0.62, 0, -7.22), Y, 4 * 4)
    t.metal('chimney hats', 'copper', tr).lathe([[0, 0.26], [0.28, 0.1], [0.26, 0.07], [0, 0.12]], (0.62, 4.36, -7.22), Y, 12)
    an = curve([(-0.5, 0.42), (-0.3, 0.52, 1), (0.34, 0.52, 1), (0.36, 0.4, 1), (0.12, 0.3), (0.1, 0.14), (0.24, 0.0, 1), (-0.24, 0.0, 1), (-0.1, 0.14), (-0.12, 0.32)])
    t.put(cast(an, 0.11, ((0, 0.8), (0.03, 1))), side((-0.35, 1.98, -6.0)), 'iron', tr, 'anvils', 'metal')
    t.metal('anvil blocks', 'timber', tr).bar((-0.35, 1.7, -6.02), (-0.35, 1.98, -6.02), 0.26, 0.02, 14)
    for i, z in enumerate((-6.4, -6.12, -5.84, -5.56)):
        t.metal('hung tools', 'timber', tr, True).bar((1.3, 2.35, z), (1.28, 2.95, z), 0.022, 0.003, 6)
        t.metal('hung tools', 'iron', tr, True).block((1.28, 2.98, z), (0.05, 0.06, 0.1 if i % 2 else 0.07), 0.01)
    t.light('forge lamp', 'glow', tr, False).ball((-0.2, 3.5, -6.0), 0.09, 12, 8)
    for z, s_ in ((-5.12, 'front'), (-8.0, 'back')):
        for sx, n in ((1, 'left'), (-1, 'right')):
            j = t.slide(f'jack {s_} {n}', (0.95 * sx, 1.3, z), -Y, 0, 0.78, tr)
            t.metal('jack barrels', O, tr).bar((0.95 * sx, 0.95, z), (0.95 * sx, 1.62, z), 0.1, 0.02, 12)
            t.metal('jacks', 'pale steel', j).bar((0.95 * sx, 0.85, z), (0.95 * sx, 1.5, z), 0.065, 0.004, 10)
            t.metal('jack feet', K, j).lathe([[0, 0.78], [0.2, 0.78], [0.2, 0.83], [0.07, 0.92], [0, 0.92]], (0.95 * sx, 0, z), Y, 12)
    for sx in (1, -1):
        t.light('tail lamps', 'signal', tr, False).cube((1.2 * sx, 2.18, -8.2), (0.07, 0.16, 0.03), turn(-12, 0, 0))
    t.number((0.0, 2.95, -8.33), 0.62, '7', turn(0, 180, 0) @ turn(8, 0, 0), bone=tr)
    # the hook for the Dray: a beam under the tail, a jaw and its pin (drive.js knows where: TOW)
    t.metal('tow beams', 'dark iron', tr).cube((0, 1.2, -7.7), (0.12, 0.1, 0.5)).cube((0, 1.36, -7.6), (0.7, 0.07, 0.09))
    for q in (0.13, -0.13):
        t.metal('tow jaws', 'iron', tr).block((0, 1.12 + q, -8.32), (0.17, 0.035, 0.22), 0.02)
    t.metal('tow pins', 'signal', tr).bar((0, 0.92, -8.42), (0, 1.42, -8.42), 0.05, 0.01, 8)
    # ------------------------------------------------------------ a crane on the roof, curled up like a sleeping tail
    base = V(-0.55, 3.8, -5.72)
    y = t.spin('crane yaw', base, Y, 0, tr)
    t.metal('crane post', K, y).lathe([[0.32, -0.12], [0.34, 0.04], [0.22, 0.12], [0.17, 0.4], [0, 0.4]], base, Y, 16)
    p1, p2, p3, p4 = base + V(0, 0.42, 0), base + V(0, 1.3, -1.1), base + V(0, 1.5, 0.3), base + V(0, 0.75, 1.0)
    a1 = t.hinge('crane arm', p1, X, -8, 62, y)
    a2 = t.hinge('crane elbow', p2, X, -20, 95, a1)
    a3 = t.hinge('crane wrist', p3, X, -40, 70, a2)
    organs.arm(t, a1, p1, p2, V(0, 0.6, -0.8), 0.17, 0.16, [(0.1, 0.18), (0.45, 0.3), (0.9, 0.17)], [(0.1, 0.15), (0.5, 0.02), (0.9, 0.14)], (0.12, 0.14, 0.11), O, K, (0.12, 0.88), 0.05, (0.25, 0.75, 3), 0.035, name='crane')
    organs.arm(t, a2, p2, p3, V(0, 1, -0.3), 0.15, 0.13, [(0.1, 0.16), (0.4, 0.25), (0.9, 0.13)], [(0.1, 0.13), (0.5, 0.0), (0.9, 0.11)], (0.11, 0.12, 0.09), O, K, (0.1, 0.88), 0.05, (0.25, 0.75, 3), 0.03, name='crane')
    organs.arm(t, a3, p3, p4, V(0, 0.6, 0.8), 0.13, 0.1, [(0.1, 0.13), (0.45, 0.17), (0.9, 0.1)], [(0.1, 0.12), (0.5, 0.03), (0.9, 0.09)], (0.09, 0.1, 0.07), O, K, (0.1, 0.86), 0.04, name='crane')
    t.hub(p2, X, 0.16, 0.16, a2, L, K, 5)
    t.hub(p3, X, 0.13, 0.14, a3, L, K, 5)
    t.piston(y, base + V(0, 0.2, -0.36), a1, (p1 + p2) / 2 + V(0, -0.1, -0.12), 0.055, near=p1)
    t.hose([p1 + V(0.14, 0.2, -0.1), p1 + V(0.2, 0.75, -0.75), p2 + V(0.16, 0.28, 0.05), p2 + V(0.12, 0.32, 0.5)], 0.028, a1)
    w = t.spin('hook turn', p4, unit(p4 - p3), 0, a3)
    u = unit(p4 - p3)
    t.metal('hook heads', K, w).bar(p4 - u * 0.02, p4 + u * 0.18, 0.1, 0.015, 10)
    for i, a in enumerate((90, -90)):
        o = unit(about(u, a) @ unit(np.cross(X, u)))
        j = t.hinge(f'hook {i + 1}', p4 + u * 0.16 + o * 0.07, unit(np.cross(u, o)), -10, 45, w)
        organs.pincer(t, j, p4 + u * 0.16 + o * 0.07, u + o * 0.4, o, 0.42, 0.06, 'iron', teeth=3)
    t.seat('driver', (0.56, 2.02, 2.0))
    t.seat('house', (-0.1, FLOOR + 0.03, -0.9))
    t.seat('forge', (-0.4, 1.73, -6.6), tr)
    t.info['rooms'] = [[[-1.3, FLOOR, -2.9], [1.3, 4.3, 1.0]]]
    t.info['stance'] = {'canvas': 0, 'hitch': 9, 'trailer': 13, 'front steer left': -14, 'front steer right': -14}
    t.info['parked'] = {'canvas': 1, 'hitch': 30, 'trailer': 20, 'pop-top': -15, 'house door': 100, 'steps': 0.55, 'forge roof': -80, 'counter': 88, 'awning': -78, 'jack front left': 0.72, 'jack front right': 0.72, 'jack back left': 0.72, 'jack back right': 0.72, 'crane arm': 18, 'crane elbow': 26}
    return t


ALL = [burrow]
