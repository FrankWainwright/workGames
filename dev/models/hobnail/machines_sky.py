# What flies: the Longshanks, a skeleton of a freighter that carries its load under its spine, and the Plumb Line, a tanker
# that hangs upright in the air like a string of lamps.
import math

import numpy as np

import bits
import organs
from castings import Forge, LineString, Point, Polygon, V, X, Y, Z, about, brick, cast, curve, ellipsoid, front, groove, limb, line, lofted, mirrored, place, plan, pockets, prism, rect, ribs, rounded, side, sink, skin, span, tube, turn, union, unit


def fan(t, name, c, r, bone, colour, lip='signal', blades=9, deep=0.42, rate=2.2, glow='azure'):
    """A lift engine: a deep ring with a fan in it, struts, and a burner underneath. It blows down."""
    c = np.asarray(c, float)
    h = r * deep
    t.tray('fan rings', 'hull', colour, bone).lathe([[r * 0.98, -h], [r * 1.12, -h * 0.8], [r * 1.2, -h * 0.1], [r * 1.18, h * 0.6], [r * 1.06, h], [r * 0.98, h * 0.92], [r * 0.94, 0], [r * 0.98, -h]], c, Y, 34)
    t.metal('fan lips', lip, bone).hoop(c + Y * h * 0.95, Y, r * 1.03, r * 0.045, 34, 6)
    b = t.spin(name + ' fan', c, Y, rate, bone)
    for i in range(blades):
        R = about(Y, i * 360 / blades)
        t.metal('fan blades', 'pale steel', b).cube(c + R @ V(r * 0.56, h * 0.25, 0), (r * 0.37, r * 0.02, r * 0.13), R @ about(X, 26))
    t.metal('fan hubs', 'dark iron', b).lathe([[r * 0.2, -h * 0.2], [r * 0.24, 0], [r * 0.24, h * 0.5], [r * 0.12, h * 0.9], [0, h * 0.95]], c, Y, 16)
    for i in range(4):
        R = about(Y, 45 + i * 90)
        t.metal('fan struts', 'dark iron', bone).cube(c + R @ V(r * 0.5, -h * 0.55, 0), (r * 0.5, r * 0.05, r * 0.03), R)
    t.metal('burner cans', 'dark iron', bone).lathe([[r * 0.34, -h * 1.05], [r * 0.38, -h * 0.9], [r * 0.3, -h * 0.4], [0, -h * 0.4]], c, Y, 18)
    t.light('burners', glow, bone, False).lathe([[r * 0.31, -h * 1.0], [r * 0.2, -h * 0.86], [0, -h * 0.84]], c, Y, 16)
    t.fire(c - Y * h * 1.05, -Y, r * 0.3, bone, glow, r * 2.4)


def longshanks():
    t = Forge('longshanks', 'Longshanks', 150, kind='flyer', floats=True, about='A freighter that is all spine and ribs. It carries whole warehouses underneath')
    L, K, O, C = 'cream', 'dark iron', 'signal', 'cobalt'
    # ------------------------------------------------------------ the spine: one long bow, high in the middle, a blade at the tail
    top = lambda z: 15 - 11 * (z / 88) ** 2
    deep_ = lambda z: 5.2 + 3.4 * math.exp(-((z + 8) / 34) ** 2)
    wide_ = lambda z: 4.6 + 3.2 * math.exp(-((z + 14) / 30) ** 2)
    rows = []
    for z in np.linspace(-86, 66, 25):
        y, h, w = top(z), deep_(z), wide_(z)
        e = min(1, (z + 92) / 22, (74 - z) / 14)
        h, w = h * (0.35 + 0.65 * e), w * (0.3 + 0.7 * e)
        rows.append((z, [(0.3, y - h), (w * 0.5, y - h), (w, y - h * 0.55), (w * 1.02, y - h * 0.2), (w * 0.62, y + h * 0.22), (0.3, y + h * 0.34)]))
    sp = lofted(ribs(rows))
    win = []
    for z in np.linspace(-58, 46, 9):  # lightening holes right through, so that sky shows in the middle of it
        y, h = top(z), deep_(z)
        win.append(place(prism(curve([(z - 4.2, y - h * 0.62, 1), (z + 4.4, y - h * 0.62, 1), (z + 2.6, y - h * 0.12, 1), (z - 2.4, y - h * 0.12, 1)]), -20, 20), side()))
    sp = sp - union(win)
    cutter = lambda a, b: place(prism(curve([(z, top(z) + a * deep_(z), 1) for z in np.linspace(-92, 72, 21)] + [(z, top(z) + b * deep_(z), 1) for z in np.linspace(72, -92, 21)]), -30, 30), side())
    t.put(sp ^ cutter(-3, -0.19), front(), L, name='spine', mat='hull', crease=24)
    t.put(sp ^ cutter(-0.19, 3), front(), C, name='back', mat='hull', crease=24)
    # ------------------------------------------------------------ ribs that hold the load like fingers
    gap, z0 = 15.0, 44
    zs = [z0 - i * gap for i in range(7)]
    for i, z in enumerate(zs):
        y = top(z) - deep_(z) * 0.4
        w = 15.5
        bot = -14.5 + 2.4 * abs(z / 60) ** 2
        rb = curve([(2.0, y + 3.0, 1), (9.5, y + 2.2), (w, y - 3.4), (w + 1.6, y - 11), (w - 0.8, bot + 1.6), (w - 5.6, bot - 0.6, 1), (w - 5.2, bot + 1.2, 1), (w - 2.4, bot + 3.2), (w - 1.0, y - 10.5), (w - 2.6, y - 5.0), (8.6, y - 0.8), (2.0, y - 1.6, 1)])
        W = 1.0
        for sx in (1, -1):
            f = (np.array([[sx, 0, 0], [0, 1, 0], [0, 0, sx]], float), V(0, 0, z))
            m = cast(rb, W, ((0, 0.6), (0.4, 1)))
            m = sink(m, pockets(rb.buffer(-0.25), [[(6, y + 9), (7, y - 9)], [(w - 6, y - 3), (w + 6, y - 6)], [(w - 6, y - 9), (w + 8, y - 9.5)]], 0.8, 0.45, 0.3), W, 0.35, 0.15)
            t.put(m, f, O if i % 3 == 1 else 'dark iron', name='ribs', mat='paint' if i % 3 == 1 else 'metal')
    # what it carries: warehouses of boxes, hung in slings, no two alike
    rng = np.random.default_rng(3)
    cols = ['teal', 'signal', 'cobalt', 'mustard', 'hull red', 'sand', 'mint', 'slate blue']
    for i, z in enumerate(zs[:-1]):
        zc = z - gap / 2
        n = [3, 4, 4, 3, 4, 2][i]
        for r in range(n):
            for k in range(5):
                if rng.random() < 0.13 and r == n - 1:
                    continue
                y = top(zc) - deep_(zc) - 3.2 - r * 3.35
                bits.crate(t, 'base', ((k - 2) * 4.55, y - 0.4, zc), (2.12, 1.55, 6.2), cols[int(rng.integers(len(cols)))], i * 31 + r * 5 + k)
        for sx in (1, -1):
            for dz in (-4, 4):
                t.metal('slings', 'pale steel').cube((11.55 * sx, top(zc) - deep_(zc) - 1.4 - n * 1.65, zc + dz), (0.07, n * 1.72, 0.22))
    # ------------------------------------------------------------ a head like a hammer: the bridge hangs under it, all glass
    hz = 66
    y = top(hz)
    ham = curve(mirrored([(0, 82), (5, 80.5), (15, 73, 1), (16.5, 68, 1), (9, 64.5), (5, 58, 1), (0, 58)]))
    t.put(cast(ham, lambda x, z: 2.6 - 0.05 * np.abs(x), ((0, 0.25), (1.0, 0.7), (3, 1)), 4.0), plan((0, y + 0.4, 0)), L, name='head', mat='hull', crease=24)
    t.put(cast(ham.buffer(-1.6), 0.5), plan((0, y + 2.9, 0)), C, name='back', mat='hull')
    c = V(0, y - 1.6, 72)
    o = lambda w, d, yy, dz: [c + V(a, yy, b + dz) for a, b in ((-w * 0.5, d), (w * 0.5, d), (w, d * 0.1), (w * 0.8, -d), (-w * 0.8, -d), (-w, d * 0.1))]
    t.canopy(o(7.2, 6.0, 0, 0) + o(5.4, 4.4, -4.6, -1.2) + o(2.2, 1.8, -6.2, -2.2), 'base', K, 0.16, lambda n, m: n[2] < -0.75 or n[1] > 0.8, L, glass='dark')
    for sx in (1, -1):
        t.lamp((15.2 * sx, y - 1.2, 71.5), V(0, -0.4, 1), 1.0, 'glow')
        t.windows((9.5 * sx, y + 0.4, 77.2), 8, 1.6, about(Y, 36 * sx))
        t.light('nav lamps', 'signal' if sx > 0 else 'mint', 'base', False).ball((16.6 * sx, y + 0.4, 69), 0.6, 10, 6)
    # ------------------------------------------------------------ four lift engines on outriggers: each can lean
    for i, (sx, z, r) in enumerate(((1, 36, 9), (-1, 36, 9), (1, -38, 11), (-1, -38, 11))):
        n = f"engine {'front' if z > 0 else 'back'} {'left' if sx > 0 else 'right'}"
        yb = top(z) + 1.0
        a, e = V(3.5 * sx, yb, z), V(27.5 * sx, yb + 3.4, z)
        w = curve([(0, 1.5, 1), (8, 2.2), (17, 2.2), (24.4, 1.4, 1), (24.4, -1.2, 1), (15, -1.4), (6, -2.8), (0, -4.2, 1)])
        f = span(a, e, Y)
        W = [(0, 5.2), (12, 3.2), (24, 2.0)]
        m = cast(w, W, ((0, 0.35), (0.7, 0.8), (1.8, 1)))
        m = sink(m, [], W, 0.4)
        t.put(m, f, L, name='outriggers', mat='hull', crease=24)
        p = t.hinge(n, e, Z, -28, 28)
        q = t.hinge(n + ' lean', e, X, -40, 40, p)
        cc = e + V((r * 1.2 + 1.4) * sx, 0.2, 0)
        t.hub(e, X, 2.0, 1.9, q, O, K, 8)
        fan(t, n, cc, r, q, C)
        t.windows((15 * sx, yb + 3.4, z + 3.1), 10, 1.5, about(X, -8) @ about(Z, 8 * sx))
    # ------------------------------------------------------------ the tail: a fin and two burners with rudders in them
    fin = curve([(-52, top(-52) + 1, 1), (-66, top(-66) + 9), (-82, top(-82) + 27, 1), (-93, top(-86) + 29, 1), (-90, top(-86) + 10), (-91, top(-86) - 5, 1), (-80, top(-80) - 3, 1)])
    m = cast(fin, [(-93, 0.5), (-70, 1.4), (-52, 0.9)], ((0, 0.25), (1.2, 0.8), (3, 1)))
    t.put(m - prism(curve([(-84.2, 40, 1), (-83.6, 40, 1), (-80.6, 0, 1), (-81.4, 0, 1)]), -3, 3), side(), O, name='fin', mat='hull')
    t.put(cast(fin.intersection(rect(-100, top(-86) + 20, -40, top(-86) + 24)).buffer(-0.02), [(-93, 0.56), (-70, 1.46)], ((0, 0.3), (1.2, 0.85), (3, 1))), side(), L, name='fin band', mat='hull')
    for sx in (1, -1):
        bits.jet(t, 'base', (8.6 * sx, top(-74) - 2.2, -82), (0, 0.06, -1), 3.9, 19, C, burn=7)
        t.put(cast(curve([(0, 1.0, 1), (7, 0.8, 1), (7, -0.9, 1), (0, -1.6, 1)]), 3.6, ((0, 0.4), (0.5, 1))), span((1.5 * sx, top(-70), -71), (9 * sx, top(-70) - 1.8, -71), Y), L, name='outriggers', mat='hull')
        rd = t.hinge(f"rudder {'left' if sx > 0 else 'right'}", (8.6 * sx, top(-74) - 2.2, -83.5), Y, -30, 30)
        t.metal('rudders', K, rd).slab([[-88.6, top(-74) - 5.6], [-84, top(-74) - 6.2], [-83, top(-74) + 1.8], [-88, top(-74) + 1.2]], 8.6 * sx - 0.2, 8.6 * sx + 0.2, 'x', 0.05)
    # ------------------------------------------------------------ life along the spine: a walk with rails, houses, cranes that run on rails, aerials
    for sx in (1, -1):
        t.rail([(sx * wide_(z) * 0.66, top(z) + deep_(z) * 0.2, z) for z in np.linspace(-50, 50, 14)], 1.1, 'base', K, 4, 0.06)
    for z, h in ((8, 3.2), (-6, 5.0), (-19, 3.0)):
        organs.house(t, 'base', (0, top(z) + deep_(z) * 0.26, z), (2.6, h, 4.4), L, C)
    organs.crane(t, 'crane', (0, top(26) + 1.6, 26), 6, 24, 'mustard', r=0.55, lean=16)
    rd = t.spin('radar', (0, top(-6) + 15.4, -6), Y, 0.8)
    t.metal('masts', K).bar((0, top(-6) + 11, -6), (0, top(-6) + 15.4, -6), 0.2, 0, 6)
    t.metal('radars', O, rd).slab([[-3, -0.3], [3, -0.3], [3, 0.3], [-3, 0.3]], -0.12, 0.12, 'z', 0.0, at=(0, top(-6) + 15.6, -6))
    for x, z, h in ((2, -30, 12), (-2.4, -33, 9), (1.5, 52, 10)):
        t.metal('masts', K, fine=True).bar((x, top(z), z), (x, top(z) + h, z), 0.1, 0, 5)
    # cables that trail under it
    for x, z, h in ((6, 30, 22), (-7, 2, 30), (3, -40, 26)):
        a = V(x, -13, z)
        t.metal('hose roots', K).bar(a + Y * 9, a - Y * 0.5, 0.45, 0.05, 10)
        t.tray('hoses', 'rubber', K).pipe([a, a + V(0.6, -h * 0.4, -1), a + V(-0.6, -h * 0.75, -4), a + V(0.3, -h, -7)], 0.2, 6)
    t.seat('spine', (0, top(40) + deep_(40) * 0.36, 40))
    organs.dress(t, 70, 13, names=('spine', 'head', 'outriggers', 'fin'), walls=0.98, big=0.9)
    t.info['stance'] = {'crane': 150, 'engine front left': 6, 'engine front right': -6, 'engine back left': 8, 'engine back right': -8, 'engine front left lean': 8, 'engine front right lean': 8, 'engine back left lean': 10, 'engine back right lean': 10}
    return t


def plumbline():
    t = Forge('plumbline', 'Plumb Line', 190, kind='flyer', floats=True, about='A tanker that hangs upright. It lowers its hose into the sea and drinks for days')
    L, K, O, T_, B = 'cream', 'dark iron', 'signal', 'teal', 'brass'
    # ------------------------------------------------------------ on top: a ring that keeps it up, with a slot of fire all round
    y0 = 62
    ring = [[24, -4.6], [30, -5.4], [35.5, -2.6], [37.6, 1.0], [35, 4.4], [29.5, 5.4], [24.6, 3.4], [22.6, 0], [24, -4.6]]
    t.tray('lift ring', 'hull', L).lathe(ring, (0, y0, 0), Y, 56)
    t.tray('ring bands', 'hull', T_).lathe([[37.62, 0.4], [37.75, 1.0], [35.2, 4.5], [33.2, 4.95], [33.1, 4.75], [35, 4.3]], (0, y0, 0), Y, 56)
    t.metal('fire slot', K).lathe([[25.6, -5.0], [26.2, -5.6], [28.6, -5.9], [29.2, -5.3]], (0, y0, 0), Y, 56)
    t.light('burners', 'azure', 'base', False).lathe([[26.4, -5.62], [27.4, -6.0], [28.4, -5.88]], (0, y0, 0), Y, 56)
    for i in range(12):
        a = math.radians(i * 30)
        t.fire((math.sin(a) * 27.4, y0 - 6, math.cos(a) * 27.4), -Y, 2.6, 'base', 'azure', 18)
        t.put(cast(curve([(23.5, 5.2, 1), (30, 7.4), (36.4, 4.2, 1), (38.6, 0.8, 1), (36, 2.6, 1), (30, 5.2), (24, 3.0, 1)]), 0.55), (about(Y, i * 30 + 15) @ side()[0], V(0, y0, 0)), K, name='ring ribs', mat='metal')
    # three arms down to the mast, like the hands that hold a lamp
    for i in range(3):
        F = (about(Y, i * 120 + 20) @ side()[0], V(0, y0, 0))
        w = curve([(3, -3, 1), (3, 5, 1), (9, 6.6), (17, 4.2), (24.6, 1.8, 1), (24.6, -2.2, 1), (17, -1.0), (10, -2.8), (6.4, -9.5, 1), (3, -13, 1)])
        W = [(3, 2.6), (24, 1.3)]
        m = cast(w, W, ((0, 0.4), (0.7, 1)))
        m = sink(m, pockets(w.buffer(-0.4), [[(8.5, -12), (10, 9)], [(16.5, -9), (17.5, 9)]], 1.3, 0.5, 0.5), W, 0.5, 0.25)
        t.put(m, F, O, name='hands', mat='hull')
    # ------------------------------------------------------------ the head: engine house and bridge, on top of the mast
    oct_ = lambda r, y, k=8, a0=22.5: [(math.sin(math.radians(a0 + i * 360 / k)) * r, y, math.cos(math.radians(a0 + i * 360 / k)) * r) for i in range(k)]
    t.put(lofted([oct_(3.4, 48), oct_(6.8, 56), oct_(7.4, 66), oct_(5.6, 72), oct_(5.6, 74)]), front(), T_, name='head', mat='hull', crease=20)
    t.canopy(oct_(5.8, 74) + oct_(7.6, 79), 'base', K, 0.17, lambda n, m: abs(n[1]) > 0.8, L, glass='dark')
    t.put(lofted([oct_(8.4, 79), oct_(8.5, 79.7), oct_(5.0, 82), oct_(1.2, 83.4)]), front(), L, name='roof', mat='hull', crease=20)
    t.rail([V(*p) for p in oct_(8.2, 79.7)], 1.0, 'base', K, 3, 0.05, closed=True)
    for h, r in ((59, 7.0), (63.4, 7.35), (69.6, 6.4)):
        for i in range(8):
            t.windows((math.sin(math.radians(i * 45)) * r, h, math.cos(math.radians(i * 45)) * r), 4.4, 2, about(Y, i * 45))
    m_ = t.spin('radar', (0, 93.6, 0), Y, 0.7)  # above the tops of the other two masts
    t.metal('masts', K).bar((0, 83, 0), (0, 96, 0), 0.32, 0.02, 8).bar((2.4, 81.5, 1), (2.4, 92, 1), 0.14, 0, 6).bar((-2.0, 81.5, -1.6), (-2.0, 90, -1.6), 0.14, 0, 6)
    t.metal('radars', O, m_).slab([[-3.6, -0.4], [3.6, -0.4], [3.6, 0.4], [-3.6, 0.4]], 0.4, 0.7, 'z', 0.0, at=(0, 93.6, 0)).bar((0, 93.2, 0), (0, 94, 0), 0.75, 0, 10)
    t.lamp((0, 96.6, 0), Y, 0.6, 'signal')
    # ------------------------------------------------------------ the string: three globes, each in a cage of its own, on one mast
    t.metal('mast', K).bar((0, -58, 0), (0, 50, 0), 1.7, 0, 12)
    globes = ((30, 15.5, 'signal'), (-5, 13.0, 'signal'), (-34, 10.0, 'signal'))
    for gi, (y, r, col) in enumerate(globes):
        t.tray('globes', 'hull', ('signal', 'coral', 'mustard')[gi]).lathe([[math.sin(a) * r, -math.cos(a) * r * 1.06] for a in np.linspace(0.12, math.pi - 0.12, 19)], (0, y, 0), Y, 40)
        t.tray('globe belts', 'hull', L).lathe([[r * 0.985, -r * 0.2], [r * 1.02, -r * 0.18], [r * 1.02, r * 0.02], [r * 0.99, r * 0.05]], (0, y, 0), Y, 40)
        for i in range(6):  # a cage: ribs that stand off the skin, thick at the belt and thin at the poles
            F = (about(Y, i * 60 + gi * 20) @ side()[0], V(0, y, 0))
            aa = np.linspace(-1.32, 1.32, 13)
            outer = [(math.cos(a) * (r + 0.9 + 1.5 * math.cos(a) ** 2), math.sin(a) * (r * 1.06 + 1.1)) for a in aa]
            inner = [(math.cos(a) * (r + 0.35), math.sin(a) * (r * 1.06 + 0.3)) for a in aa[::-1]]
            t.put(cast(curve([(*p, 1) for p in outer + inner]), 0.5, ((0, 0.6), (0.2, 1))), F, K, name='cages', mat='metal')
        yb = y - r * 0.14
        t.metal('cage rings', K).hoop((0, yb + r * 0.32, 0), Y, r + 2.3, 0.4, 40, 6)
        # a gallery round the belt, for whoever has to walk round it with a spanner
        t.metal('galleries', K).lathe([[r * 1.01, -0.2], [r + 3.6, -0.2], [r + 3.6, 0.05], [r * 1.01, 0.05]], (0, yb, 0), Y, 40)
        t.rail([(math.sin(a) * (r + 3.4), yb + 0.05, math.cos(a) * (r + 3.4)) for a in np.linspace(0, math.tau, 25)[:-1]], 1.1, 'base', B, 3, 0.05, closed=True)
        t.ladder(about(Y, 30 + gi * 20) @ V(0, yb, r + 3.0), about(Y, 30 + gi * 20) @ V(0, yb + r * 0.7, r + 2.2), about(Y, 30 + gi * 20) @ Z, 0.6, 'base', B, 0.45)
        t.metal('collars', B).lathe([[1.7, -1.6], [3.4, -1.2], [4.2, 0], [3.4, 1.2], [1.7, 1.6]], (0, y + r * 1.06 + 0.9, 0), Y, 20)
        for i in range(8):
            a = i * 45 + 10
            t.light('belt lamps', 'glow', 'base', False).ball(about(Y, a) @ V(0, yb + 0.5, r + 3.7), 0.28, 8, 5)
    for i in range(4):  # pipes down the outside
        a = i * 90 + 33
        p = lambda r, y: about(Y, a) @ V(0, y, r)
        t.metal('risers', 'copper' if i % 2 else 'pale steel').pipe([p(6, 57), p(12.5, 49.5), p(19.4, 36), p(19.4, 24), p(14, 12), p(17.0, 1), p(17.0, -10), p(12, -20), p(13.6, -31), p(12.4, -40), p(5, -49), p(3, -56)], 0.55, 8, seg=4)
    # ------------------------------------------------------------ the foot: a pump house with a skirt of nozzles, and the hose
    t.put(lofted([oct_(2.2, -66), oct_(6.0, -62), oct_(7.2, -56), oct_(5.0, -50), oct_(2.6, -47.5)]), front(), T_, name='pump house', mat='hull', crease=20)
    for i in range(8):
        t.windows((math.sin(math.radians(i * 45)) * 6.4, -53.2, math.cos(math.radians(i * 45)) * 6.4), 3.6, 1.6, about(Y, i * 45))
    t.metal('pump rings', B).hoop((0, -56, 0), Y, 7.5, 0.5, 24, 7)
    for i in range(3):
        a = i * 120 + 50
        p = t.hinge(f'thruster {i + 1}', about(Y, a) @ V(0, -56, 7.4), about(Y, a) @ X, -60, 60)
        bits.jet(t, p, about(Y, a) @ V(0, -61, 11.4), (0, -1, 0), 1.9, 8, O, burn=6)
        t.metal('thruster arms', K, p).bar(about(Y, a) @ V(0, -56, 7), about(Y, a) @ V(0, -56.4, 10.6), 0.8, 0.05, 8)
    h = t.slide('hose', (0, -64, 0), -Y, 0, 40)
    organs.trunk(t, h, [V(0, -58, 0), V(0.8, -72, 0.4), V(-0.8, -88, -0.5), V(0, -100, 0)], [1.5, 1.35, 1.35, 1.7], 13, 'slate blue', K, 'hose', 'rubber', 14, flare=1.16)
    t.metal('hose heads', B, h).lathe([[0, -105], [2.6, -105], [3.6, -102.6], [2.2, -99.6], [1.4, -98]], (0, 0, 0), Y, 16)
    t.seat('gallery', (0, 30 - 15.5 * 0.14 + 0.1, 15.5 + 2.4))
    t.seat('roof', (0, 79.8, 7.4))
    organs.dress(t, 70, 14, names=('globes', 'lift ring', 'head', 'pump house', 'hands'))
    t.info['stance'] = {'hose': 16, 'thruster 1': 16, 'thruster 2': -12, 'thruster 3': 8}
    return t


ALL = [longshanks, plumbline]
