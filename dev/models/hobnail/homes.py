# Where people live in Hobnail: pressure hulls with an airlock, bolted down wherever there is work. A dwarf in a suit is 1.42 m tall
# and 1 m wide, and everything here is made for that, with room to spare: an airlock is 2.6 m high and 1.5 m wide, a storey 3.6 m,
# a window begins at the height of a chest and is 1.4 m high. Never more than two storeys: a block with five rows of windows the
# size of a hand looks like a toy town.
#
#   home(t, bone, c, half, colour, trim, rot, seed)   one home. c: the middle of its floor; half: (wide, -, deep), half of each
#   block(t, bone, c, half, colour, ...)              fills a footprint of any size with homes, side by side
#   kit(t, bone, ...)                                 what stands about outside: tanks, drums, crates, a heat pump, a bench
import math

import numpy as np

from rigged import V, X, Y, Z, about

STOREY, DOOR, WIDE = 3.6, 2.6, 1.5
WALLS = ['cream', 'mustard', 'slate blue', 'cream', 'signal', 'mint', 'dark cream', 'cobalt', 'cream', 'teal']
TRIMS = ['signal', 'cobalt', 'mustard', 'dark teal', 'hull red']


class Local:
    """Shapes in the metres of one home."""

    def __init__(self, t, bone, c, R):
        self.t, self.bone, self.c, self.R = t, bone, np.asarray(c, float), R

    def at(self, *p):
        return self.c + self.R @ V(*p)

    def cube(self, name, mat, colour, p, half, turn=0.0, fine=False, axis=Y):
        self.t.tray(name, mat, colour, self.bone, fine).cube(self.at(*p), half, self.R @ about(axis, turn))

    def slab(self, name, mat, colour, outline, lo, hi, axis='z', edge=0.0, fine=False, at=(0, 0, 0), turn=0.0):
        self.t.tray(name, mat, colour, self.bone, fine).slab(outline, lo, hi, axis, edge, at=self.at(*at), rot=self.R @ about(Y, turn))

    def bar(self, name, colour, a, b, r, sides=5, fine=False):
        self.t.metal(name, colour, self.bone, fine).bar(self.at(*a), self.at(*b), r, 0, sides)

    def lathe(self, name, mat, colour, profile, p, way=(0, 1, 0), sides=12, fine=False):
        self.t.tray(name, mat, colour, self.bone, fine).lathe(profile, self.at(*p), self.R @ np.asarray(way, float), sides)


def window(q, x, y, z, turn, lit, wide=1.5, high=1.4):
    """One window on a wall whose outside looks along `turn` (0 is +z): x along the wall, y its middle, z how far out the wall is."""
    A = about(Y, turn)
    p = lambda a, b, c: A @ V(a, b, c)
    e, w, h = 0.26, wide / 2 + 0.17, high / 2 + 0.17
    q.slab('window frames', 'metal', 'dark iron', [(-w + e, -h), (w - e, -h), (w, -h + e), (w, h - e), (w - e, h), (-w + e, h), (-w, h - e), (-w, -h + e)], -0.05, 0.1, 'z', at=p(x, y, z), turn=turn)
    q.t.sticker('home windows', 'home' if lit else 'home dark', q.bone, 'lit').paper(q.at(*p(x, y, z + 0.13)), wide, high, q.R @ A)
    q.cube('window hoods', 'metal', 'iron', p(x, y + h + 0.07, z + 0.2), (w + 0.06, 0.05, 0.24), turn, True)


def band(q, x0, x1, y, z, turn, lit, high=1.5):
    """A long pane that goes across a whole front, as in the visor of a suit."""
    A, w = about(Y, turn), (x1 - x0) / 2
    p = lambda a, b, c: A @ V(a, b, c)
    x, h = (x0 + x1) / 2, high / 2
    f = lambda k: [(-w - k, -h * 0.5), (-w + 0.5 - k * 0.4, -h - k), (w - 0.5 + k * 0.4, -h - k), (w + k, -h * 0.5), (w + k, h * 0.5), (w - 0.5 + k * 0.4, h + k), (-w + 0.5 - k * 0.4, h + k), (-w - k, h * 0.5)]
    q.slab('window frames', 'metal', 'dark iron', f(0.2), -0.05, 0.22, 'z', at=p(x, y, z), turn=turn)
    n = max(1, round(2 * w / 1.9))
    for i in range(n):
        q.t.sticker('home windows', 'home band' if lit or i % 3 == 1 else 'home dark', q.bone, 'lit').paper(q.at(*p(x + ((i + 0.5) / n - 0.5) * 2 * (w - 0.12), y, z + 0.24)), (2 * w - 0.24) / n * 0.94, high * 0.86, q.R @ A)
    q.slab('window hoods', 'metal', 'iron', [(-w - 0.1, h + 0.16), (w + 0.1, h + 0.16), (w + 0.1, h + 0.3), (-w - 0.1, h + 0.3)], 0, 0.75, 'z', at=p(x, y, z), turn=turn, fine=True)


def door(q, x, z, turn, colour, seed=0, deep=0.8, ramp=0.5, number=None):
    """An airlock: a chamfered porch that stands out from the wall, a door with a round window in it, a light bar over it, a ramp."""
    A = about(Y, turn)
    w, h, o = WIDE / 2, DOOR, A @ V(x, 0, z)
    p = lambda a, b, c: tuple(A @ V(x + a, b, z + c))
    gate = lambda k, e: [(-w - k, 0), (w + k, 0), (w + k, h - e), (w + k - e, h + k), (-w - k + e, h + k), (-w - k, h - e)]
    q.slab('airlocks', 'paint', colour, gate(0.52, 0.55), 0, deep, 'z', 0.05, at=o, turn=turn)
    q.slab('door frames', 'metal', 'dark iron', gate(0.16, 0.42), deep - 0.1, deep + 0.09, 'z', at=o, turn=turn)
    q.slab('doors', 'paint', 'dark cream' if colour in ('dark iron', 'cobalt') else 'coal', gate(-0.03, 0.4), deep, deep + 0.17, 'z', 0.03, at=o, turn=turn)
    q.t.sticker('home windows', 'home round', q.bone, 'lit').paper(q.at(*p(0, h - 0.92, deep + 0.19)), 0.7, 0.7, q.R @ A)
    q.t.sticker('door stripes', 'hazard2', q.bone, 'decal').paper(q.at(*p(0, 0.42, deep + 0.185)), 1.36, 0.42, q.R @ A)
    q.cube('door handles', 'metal', 'brass', p(w * 0.62, 1.15, deep + 0.22), (0.05, 0.2, 0.06), turn, True)
    q.t.light('porch lamps', 'glow', q.bone, False).cube(q.at(*p(0, h + 0.3, deep + 0.06)), (0.62, 0.08, 0.1), q.R @ A)
    q.slab('ramps', 'metal', 'iron', [(deep - 0.1, 0.0), (deep + 0.5, 0.0), (deep + 0.5 + ramp * 2.4, -ramp), (deep - 0.1, -ramp)], x - w - 0.35, x + w + 0.35, 'x', at=A @ V(0, 0, z), turn=turn)
    if number is not None:
        q.t.number(q.at(*p(-w - 1.25, h - 0.35, 0.03)), 1.0, str(number), q.R @ A, bone=q.bone)


def roofkit(q, x, y, z, seed, wide, deep):
    """Machinery on a roof: a fan in a ring, a dish, tanks, a mast."""
    rng = np.random.default_rng(seed * 53 + 3)
    spots = [(-0.5, -0.45), (0.5, -0.3), (-0.45, 0.4)]
    for k, (a, b) in enumerate(spots[:2 if wide < 3.4 else 3]):
        px, pz, what = x + a * wide, z + b * deep, int(rng.integers(5))
        if what == 0:
            q.lathe('fan rings', 'metal', 'iron', [[0.95, -0.3], [1.05, 0.55], [0.82, 0.6], [0.8, 0.2], [0, 0.2]], (px, y, pz), sides=14)
            for i in range(4):
                q.cube('fan blades', 'metal', 'dark iron', (px, y + 0.4, pz), (0.78, 0.03, 0.11), i * 45, True)
        elif what == 1:
            q.bar('masts', 'dark iron', (px, y - 0.3, pz), (px, y + 1.1, pz), 0.09)
            q.lathe('dishes', 'paint', 'cream', [[0, 0], [0.5, 0.08], [0.95, 0.34], [1.0, 0.42], [0.92, 0.4], [0, 0.1]], (px, y + 1.15, pz), (0.55, 0.62, 0.55 if k else -0.4), 14)
        elif what == 2:
            for s in (-0.42, 0.42):
                q.lathe('tanks', 'paint', ('signal', 'mustard', 'cream')[int(rng.integers(3))], [[0, -1.0], [0.26, -0.96], [0.36, -0.8], [0.36, 0.8], [0.26, 0.96], [0, 1.0]], (px + s, y + 0.42, pz), (0, 0, 1), 10)
        elif what == 3:
            q.bar('masts', 'dark iron', (px, y - 0.3, pz), (px, y + 3.6, pz), 0.06, 4, True)
            for i in range(3):
                q.cube('masts', 'metal', 'dark iron', (px, y + 3.5 - i * 0.55, pz), (0.75 - i * 0.16, 0.03, 0.03), 30, True)
            q.t.light('mast lamps', 'signal', q.bone, False).ball(q.at(px, y + 3.7, pz), 0.12, 6, 4)
        else:
            q.cube('heat pumps', 'metal', 'iron', (px, y + 0.42, pz), (0.95, 0.5, 0.6))
            for i in range(4):
                q.cube('heat pumps', 'metal', 'dark iron', (px - 0.6 + i * 0.4, y + 0.42, pz + 0.61), (0.11, 0.4, 0.03), 0, True)


def home(t, bone, c, half, colour='cream', roof=None, rot=None, seed=0, floors=None, front=0, sides=(1, 1, 1), foot=2.6, chimney=True, trim=None):
    """front: which way the door looks, in degrees (0: +z). sides: whether the right, left and back walls have windows (a neighbour may
    stand there). foot: how far the legs go down, for ground that is not level. Gives how high it is."""
    rng = np.random.default_rng(seed * 7919 + 13)
    R = np.eye(3) if rot is None else rot
    w, d = float(half[0]), float(half[2])
    if front in (90, -90, 270):
        w, d = d, w
    q = Local(t, bone, c, R @ about(Y, front))
    n = floors or (2 if min(w, d) > 2.9 and rng.random() < 0.5 else 1)
    kind = ('pod', 'drum', 'stack', 'pod', 'tilt')[int(rng.integers(5))]
    if kind == 'stack' and n == 1:
        kind = 'pod'
    if kind == 'drum' and (w > 5.6 or n == 2 and w < 3.4):
        kind = 'tilt'
    trim = trim or (roof if roof in TRIMS else TRIMS[int(rng.integers(len(TRIMS)))])
    if trim == colour:
        trim = 'cobalt' if colour != 'cobalt' else 'signal'
    lit = lambda: rng.random() < 0.62
    F0 = 0.55  # the floor stands clear of the ground
    H = F0 + STOREY * n
    q.t.homes_n = getattr(q.t, 'homes_n', 10) + 1
    # ------------------------------------------------------------ legs with pads under it
    for sx in (1, -1):
        for sz in (1, -1):
            q.cube('home legs', 'metal', 'dark iron', (sx * (w - 0.7), F0 - (foot + F0) / 2, sz * (d - 0.8)), (0.34, (foot + F0) / 2 + 0.1, 0.34))
    q.cube('home floors', 'metal', 'dark iron', (0, F0 - 0.24, 0), (w - 0.25, 0.26, d - 0.25))

    def shell(x, y0, y1, hw, z, hd, col, cut=0.62, name='home hulls'):
        """A hull with chamfered shoulders, and a ring round it at either end and in the middle."""
        o = [(-hw + 0.3, y0), (hw - 0.3, y0), (hw, y0 + 0.4), (hw, y1 - cut), (hw - cut, y1), (-hw + cut, y1), (-hw, y1 - cut), (-hw, y0 + 0.4)]
        q.slab(name, 'hull', col, o, z - hd, z + hd, 'z', 0.14, at=(x, 0, 0))
        k = 0.13
        r = [(-hw + 0.3 - k, y0 - k), (hw - 0.3 + k, y0 - k), (hw + k, y0 + 0.4), (hw + k, y1 - cut), (hw - cut + 0.04, y1 + k), (-hw + cut - 0.04, y1 + k), (-hw - k, y1 - cut), (-hw - k, y0 + 0.4)]
        for e in ([-hd + 0.3, hd - 0.3] if hd < 3.6 else [-hd + 0.3, 0, hd - 0.3]):
            q.slab('home rings', 'metal', trim if e else 'dark iron', r, z + e - 0.17, z + e + 0.17, 'z', at=(x, 0, 0))

    def wall(turn, along, out, y, skip=None):
        k = max(1, int((2 * along - 0.9) // 3.0))
        for i in range(k):
            x = ((i + 0.5) / k - 0.5) * 2 * (along - 0.4)
            if skip is not None and abs(x - skip) < 2.15:
                continue
            window(q, x, y, out, turn, lit())

    dx = 0.0 if w < 2.9 else float(rng.choice([-1, 1])) * min(w - 1.75, w * 0.42)
    dz = d
    top = H
    if kind in ('pod', 'tilt'):
        if kind == 'pod':
            shell(0, F0, H, w, 0, d, colour)
        else:  # one shoulder high, one low, and the high roof is a sheet that drinks light
            lift = 1.5
            o = [(-w + 0.3, F0), (w - 0.3, F0), (w, F0 + 0.4), (w, H - 0.5), (-w, H + lift), (-w, F0 + 0.4)]
            q.slab('home hulls', 'hull', colour, o, -d, d, 'z', 0.12)
            k = 0.13
            for e in (-d + 0.3, d - 0.3):
                q.slab('home rings', 'metal', trim, [(-w + 0.3 - k, F0 - k), (w - 0.3 + k, F0 - k), (w + k, F0 + 0.4), (w + k, H - 0.42), (-w - k, H + lift + 0.16), (-w - k, F0 + 0.4)], e - 0.17, e + 0.17, 'z')
            a = math.degrees(math.atan2(lift + 0.5, 2 * w))
            q.cube('light sheets', 'pane', 'deep cobalt', (0, H + (lift - 0.5) / 2 + 0.24, 0), (w * 0.9, 0.07, d - 0.85), -a, axis=Z)
            q.cube('light sheets', 'metal', 'iron', (0, H + (lift - 0.5) / 2 + 0.16, 0), (w * 0.94, 0.07, d - 0.72), -a, axis=Z)
            top = H + lift
        for f in range(n):
            y = F0 + f * STOREY + 1.95
            if f == 1 or (n == 1 and w > 4.4):  # a visor
                x0, x1 = (-w + 0.75, w - 0.75) if f == 1 else ((-w + 0.6, dx - 1.75) if dx > 0 else (dx + 1.75, w - 0.6))
                if x1 - x0 > 1.6:
                    band(q, x0, x1, y, d, 0, lit())
            else:
                wall(0, w, d, y, dx)
            for s, turn in ((0, 90), (1, -90)):
                if sides[s]:
                    wall(turn, d, w, y)
            if sides[2]:
                wall(180, w, d, y)
    elif kind == 'stack':  # the upper hull lies across the lower one and looks out over the street
        y = F0 + STOREY
        shell(0, F0, y, w, 0, d, colour, 0.35)
        out = min(1.4, d * 0.3)
        shell(0, y + 0.18, H + 0.18, w * 0.86, out * 0.5, d * 0.86 + out * 0.5, trim if colour in ('cream', 'dark cream', 'mint') else 'cream', 0.7, 'upper hulls')
        band(q, -w * 0.86 + 0.6, w * 0.86 - 0.6, y + 2.1, d * 0.86 + out, 0, True)
        wall(0, w, d, F0 + 1.95, dx)
        for s, turn in ((0, 90), (1, -90)):
            if sides[s]:
                wall(turn, d, w, F0 + 1.95)
                wall(turn, d * 0.7, w * 0.86, y + 2.1)
        if sides[2]:
            wall(180, w, d, F0 + 1.95)
        top = H + 0.18
    else:  # a drum on its side, all window in front
        r = w
        rise = STOREY * n - 0.9
        o = [(-w, F0), (w, F0), (w, F0 + 0.9)] + [(r * math.cos(a), F0 + 0.9 + rise * math.sin(a)) for a in np.linspace(0.16, math.pi - 0.16, 11)] + [(-w, F0 + 0.9)]
        q.slab('home hulls', 'hull', colour, o, -d, d, 'z', 0.0)
        ring = lambda k: [(-w - k, F0 - 0.05), (w + k, F0 - 0.05), (w + k, F0 + 0.9)] + [((r + k) * math.cos(a), F0 + 0.9 + (rise + k) * math.sin(a)) for a in np.linspace(0.16, math.pi - 0.16, 11)] + [(-w - k, F0 + 0.9)]
        for e in np.linspace(-d + 0.25, d - 0.25, max(2, round(d / 1.7))):
            q.slab('home rings', 'metal', trim, ring(0.14), e - 0.16, e + 0.16, 'z')
        if w > 2.9:
            side = -np.sign(dx) or 1
            x0, x1 = (-w + 0.55, dx - 1.75) if dx > 0 else (dx + 1.75, w - 0.55)
            if x1 - x0 > 1.4:
                window(q, (x0 + x1) / 2, F0 + 1.95, d, 0, lit(), min(2.0, x1 - x0 - 0.4))
        for f in range(1, n):
            band(q, -w * 0.55, w * 0.55, F0 + f * STOREY + 1.0, d, 0, True)
        if sides[2]:
            window(q, 0, F0 + 1.95, d, 180, lit())
        top = F0 + 0.9 + rise
    q2 = Local(t, bone, q.at(0, F0, 0), q.R)
    door(q2, dx, dz, 0, trim if kind != 'stack' or colour not in ('cream',) else 'signal', seed, ramp=F0 + 0.12, number=q.t.homes_n % 90 + 10 if w > 4 and kind != 'drum' and (dx > 0 or w > 5.5) and n == 1 else None)
    if kind in ('pod', 'stack'):
        roofkit(q, 0, top + 0.12, 0, seed, w * (0.95 if kind == 'pod' else 0.8), d * 0.9)
    # ------------------------------------------------------------ pipes up a side wall, and the pipe the warm air leaves by
    s = 1 if sides[0] else -1
    if sides[0] or sides[1]:
        for k in range(2):
            z = -d + 0.9 + k * 0.42
            q.t.metal('wall pipes', ('iron', 'copper')[k], bone, True).pipe([q.at(s * (w + 0.16), F0 - 0.4, z), q.at(s * (w + 0.16), min(top, H) - 0.75, z), q.at(s * (w - 0.5), min(top, H) + 0.1, z)], 0.1, 6, seg=2)
    if chimney:
        x, z = (-0.6 if dx > 0 else 0.6) * w * 0.8, -d * 0.62
        base = top - 0.4 if kind != 'drum' else F0 + 0.9 + (STOREY * n - 0.9) * 0.7
        q.lathe('vents', 'metal', 'dark iron', [[0.3, base - F0 * 0], [0.3, top + 0.9], [0.5, top + 1.0], [0.5, top + 1.35], [0.24, top + 1.6], [0, top + 1.6]], (x, 0, z), sides=10)
        smokes = t.info.setdefault('smokes', [])
        if len(smokes) < 16 and rng.random() < 0.6:
            smokes.append([*[round(float(v), 2) for v in q.at(x, top + 1.7, z)], bone])
    return top


def block(t, bone, c, half, colour=None, roof=None, rot=None, seed=0, most=(5.2, 6.0), front=0, foot=2.6, floors=None, clutter=True):
    """Homes side by side on a footprint: as many as it takes for none to be wider than `most`. Every row has its doors to the outside."""
    R = np.eye(3) if rot is None else rot
    w, d = float(half[0]), float(half[2])
    if front in (90, -90):  # the footprint is turned with the doors
        R, w, d, front = R @ about(Y, front), d, w, 0
    n, m = max(1, math.ceil(w / most[0])), max(1, min(2, math.ceil(d / (most[1] * 1.35))))
    rng = np.random.default_rng(seed + 91)
    for j in range(m):
        for i in range(n):
            x, z = ((i + 0.5) / n - 0.5) * 2 * w, ((j + 0.5) / m - 0.5) * 2 * d
            back = m == 2 and j == 0
            s = seed * 31 + i * 5 + j * 17
            in_ = float(rng.uniform(0, 0.5)) if n > 1 else 0.0
            home(t, bone, np.asarray(c, float) + R @ V(x, 0, z), (w / n - (0.22 if n > 1 else 0), 0, d / m - in_ - 0.1), colour if colour and i + j == 0 else WALLS[(s * 3 + 1) % len(WALLS)], None, R, s, floors, front + (180 if back else 0), (i in ((n - 1,) if not back else (0,)), i in ((0,) if not back else (n - 1,)), m == 1), foot)
    if clutter:
        kit(t, bone, np.asarray(c, float), (w, 0, d), R, seed)


def kit(t, bone, c, half, rot=None, seed=0, n=3):
    """Outside a home: what people leave there. It stands along the side walls, never before the door."""
    R = np.eye(3) if rot is None else rot
    rng = np.random.default_rng(seed * 101 + 5)
    q = Local(t, bone, c, R)
    w, d = half[0], half[2]
    for i in range(n):
        s = 1 if rng.random() < 0.5 else -1
        x, z = s * (w + 1.0), float(rng.uniform(-d * 0.8, d * 0.8))
        what = int(rng.integers(5))
        if what == 0:  # a bottle of air as big as a dwarf, in a cradle
            q.cube('cradles', 'metal', 'dark iron', (x, 0.2, z), (0.6, 0.2, 0.6))
            q.lathe('air bottles', 'paint', ('teal', 'mustard', 'signal')[int(rng.integers(3))], [[0, 0.3], [0.5, 0.36], [0.62, 0.6], [0.62, 2.1], [0.42, 2.5], [0.16, 2.6], [0.16, 2.8], [0, 2.8]], (x, 0, z))
        elif what == 1:  # drums
            for a, b in ((0, 0), (0.1, 0.95), (0.75, 0.45)):
                q.lathe('drums', 'paint', ('signal', 'cobalt', 'bottle')[int(rng.integers(3))], [[0, 0], [0.4, 0], [0.42, 0.06], [0.42, 1.12], [0.4, 1.16], [0, 1.12]], (x + a * s, 0, z + b), sides=10)
        elif what == 2:  # a bench under a lamp
            q.cube('benches', 'paint', 'mustard', (x, 0.5, z), (0.32, 0.06, 1.1))
            for b in (-0.8, 0.8):
                q.cube('benches', 'metal', 'dark iron', (x, 0.24, z + b), (0.26, 0.24, 0.06))
        elif what == 3:  # a heat pump
            q.cube('heat pumps', 'metal', 'iron', (x, 0.7, z), (0.55, 0.7, 0.9))
            q.lathe('heat pumps', 'metal', 'dark iron', [[0.55, 0], [0.55, 0.08], [0.1, 0.02], [0, 0.02]], (x + s * 0.55, 0.75, z), (s, 0, 0), 12)
        else:  # cases
            q.cube('cases', 'paint', 'slate blue', (x, 0.5, z), (0.62, 0.5, 0.8), 12)
            q.cube('cases', 'paint', 'signal', (x + 0.05, 1.32, z + 0.1), (0.45, 0.32, 0.55), -20)
