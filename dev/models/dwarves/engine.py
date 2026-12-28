# The sculpting tools behind the dwarves. Development only: the page loads what build.py writes.
#
# A shape is a distance field: a function that says how far each point is from the surface. Shapes melt into each
# other, get cut by others and wrinkle, and the surface is traced on a grid at the end. Because everything about a
# corner (normal, wear, shadow, which bone moves it) follows from where it is, a part can be thinned to any number of
# triangles without losing any of that.
#
# Metres, y up, the dwarf faces +z and his own left hand is on +x.
import math

import numpy as np
from scipy.spatial import cKDTree

F = np.float32
UP = np.array([0, 1, 0], F)


def V(*a):
    return np.array(a, F)


def unit(a):
    a = np.asarray(a, F)
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def mix(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def turn(x=0, y=0, z=0):
    """A rotation matrix from degrees about x, then z, then y (the library's order)."""
    x, y, z = (math.radians(a) for a in (x, y, z))
    X = np.array([[1, 0, 0], [0, math.cos(x), -math.sin(x)], [0, math.sin(x), math.cos(x)]])
    Y = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]])
    Z = np.array([[math.cos(z), -math.sin(z), 0], [math.sin(z), math.cos(z), 0], [0, 0, 1]])
    return (Y @ Z @ X).astype(F)


def frame(axis, hint=(0, 0, 1)):
    """A matrix whose columns are x, y = axis, z, with z as near to the hint as it can be."""
    y = unit(axis)
    z = np.asarray(hint, F) - y * float(np.dot(hint, y))
    if np.linalg.norm(z) < 1e-4:
        z = V(1, 0, 0) - y * y[0]
    z = unit(z)
    return np.stack([np.cross(y, z), y, z], 1).astype(F)


# ---------------------------------------------------------------- noise
def _hash(i, j, k, seed):
    h = (i.astype(np.int64) * 374761393 + j.astype(np.int64) * 668265263 + k.astype(np.int64) * 2147483647 + seed * 974634599) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 16)) * 2654435761) & 0xFFFFFFFF
    return ((h ^ (h >> 15)) & 0xFFFFFF) / 0xFFFFFF


def noise(P, scale=1.0, seed=0):
    """Smooth noise from -1 to 1. scale is the size of a lump in metres, one number or one for each axis."""
    q = P / np.asarray(scale, F)
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
                out = out + w * _hash(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c, seed)
    return (out * 2 - 1).astype(F)


def fbm(P, scale=1.0, seed=0, octaves=3):
    out, amp, tot = 0, 1.0, 0
    for o in range(octaves):
        out = out + noise(P, np.asarray(scale, F) / 2**o, seed + o * 17) * amp
        tot += amp
        amp *= 0.5
    return out / tot


def cells(P, scale, seed=0, jitter=0.85):
    """Stones that fit together: (distance to the gap between two stones, number of the stone)."""
    q = P / np.asarray(scale, F)
    i = np.floor(q).astype(np.int64)
    best = [np.full(len(P), 9.0, F), np.full(len(P), 9.0, F)]
    who = np.zeros(len(P))
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                g = i + np.array([a, b, c])
                h = [_hash(g[:, 0], g[:, 1], g[:, 2], seed + s) for s in (1, 2, 3, 4)]
                at = g + 0.5 + (np.stack(h[:3], 1) - 0.5) * jitter
                d = np.linalg.norm(at - q, axis=1).astype(F)
                near = d < best[0]
                best[1] = np.where(near, best[0], np.minimum(best[1], d))
                who = np.where(near, h[3], who)
                best[0] = np.minimum(best[0], d)
    return (best[1] - best[0]) * float(np.mean(scale)) * 0.5, who


# ---------------------------------------------------------------- shapes
class Shape:
    """f(points) -> distances, and a box that holds it."""

    def __init__(self, f, lo, hi):
        self.f, self.lo, self.hi = f, np.asarray(lo, F), np.asarray(hi, F)

    def __call__(self, P):
        return self.f(P)

    def grow(self, t):
        return Shape(lambda P: self.f(P) - t, self.lo - t, self.hi + t)

    def bump(self, fn, reach=0.01):
        return Shape(lambda P: self.f(P) + fn(P), self.lo - reach, self.hi + reach)

    def within(self, *others, k=0.005):
        """Only what lies inside the others too; the new edge is a little round, or the grid would tear it."""
        lo = np.max([self.lo] + [o.lo for o in others], 0)
        hi = np.min([self.hi] + [o.hi for o in others], 0)
        return Shape(lambda P: smax([self.f(P)] + [o.f(P) for o in others], k=k), lo, hi)

    def less(self, *others):
        return Shape(lambda P: np.max([self.f(P)] + [-o.f(P) for o in others], 0), self.lo, self.hi)

    def scaled(self, k, at=(0, 0, 0)):
        at = np.asarray(at, F)
        return Shape(lambda P: self.f((P - at) / k) * k, self.lo * k + at, self.hi * k + at)

    def moved(self, at=(0, 0, 0), rot=None):
        R = np.eye(3, dtype=F) if rot is None else rot
        at = np.asarray(at, F)
        corners = np.array([[(self.lo, self.hi)[a][0], (self.lo, self.hi)[b][1], (self.lo, self.hi)[c][2]] for a in (0, 1) for b in (0, 1) for c in (0, 1)])
        W = corners @ R.T + at
        return Shape(lambda P: self.f((P - at) @ R), W.min(0), W.max(0))


def mir(s):
    """The same on both sides of the body. Build it on +x."""

    def f(P):
        Q = P.copy()
        Q[:, 0] = np.abs(Q[:, 0])
        return s.f(Q)

    lo, hi = s.lo.copy(), s.hi.copy()
    lo[0] = -hi[0]
    return Shape(f, lo, hi)


def other(s):
    """The same on the other side."""
    lo, hi = s.lo.copy(), s.hi.copy()
    lo[0], hi[0] = -s.hi[0], -s.lo[0]
    return Shape(lambda P: s.f(P * V(-1, 1, 1)), lo, hi)


def ell(c, r, rot=None):
    c, r = np.asarray(c, F), np.asarray(r, F) * np.ones(3, F)

    def f(P):
        q = P - c
        if rot is not None:
            q = q @ rot
        a = np.linalg.norm(q / r, axis=1)
        b = np.linalg.norm(q / (r * r), axis=1)
        return np.where(b < 1e-6, -r.min(), a * (a - 1) / np.maximum(b, 1e-6))

    R = r.max() if rot is not None else r
    return Shape(f, c - R, c + R)


def cap(a, b, ra, rb=None):
    a, b = np.asarray(a, F), np.asarray(b, F)
    rb = ra if rb is None else rb
    ab = b - a
    n = max(float(ab @ ab), 1e-9)

    def f(P):
        t = np.clip(((P - a) @ ab) / n, 0, 1)
        return np.linalg.norm(P - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)

    r = max(ra, rb)
    return Shape(f, np.minimum(a, b) - r, np.maximum(a, b) + r)


def box(c, half, r=0.0, rot=None):
    c, half = np.asarray(c, F), np.asarray(half, F)

    def f(P):
        q = P - c
        if rot is not None:
            q = q @ rot
        q = np.abs(q) - half + r
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r

    R = np.linalg.norm(half) if rot is not None else half
    return Shape(f, c - R, c + R)


def cyl(a, b, r, edge=0.0, rb=None):
    """A drum from a to b with an edge as round as you say; rb makes it a cone."""
    a, b = np.asarray(a, F), np.asarray(b, F)
    ax = b - a
    h = float(np.linalg.norm(ax))
    ax = ax / h
    rb = r if rb is None else rb

    def f(P):
        q = P - a
        y = q @ ax
        rad = np.linalg.norm(q - y[:, None] * ax, axis=1)
        w = r + (rb - r) * np.clip(y / h, 0, 1)
        d = np.stack([rad - w + edge, np.abs(y - h / 2) - h / 2 + edge], 1)
        return np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(1), 0) - edge

    R = max(r, rb)
    return Shape(f, np.minimum(a, b) - R, np.maximum(a, b) + R)


def ring(c, axis, R, r, flat=1.0):
    """A ring; flat > 1 makes a taller band of it."""
    c = np.asarray(c, F)
    ax = unit(axis)

    def f(P):
        q = P - c
        y = q @ ax
        rad = np.linalg.norm(q - y[:, None] * ax, axis=1)
        return np.hypot(rad - R, y / flat) - r

    e = R + r * max(1, flat)
    return Shape(f, c - e, c + e)


def prism(a, b, r, sides=6, edge=0.002, spin=0.0):
    a, b = np.asarray(a, F), np.asarray(b, F)
    M = frame(b - a)
    h = float(np.linalg.norm(b - a))
    ns = [(math.cos(spin + i * math.tau / sides), math.sin(spin + i * math.tau / sides)) for i in range(sides)]

    def f(P):
        q = (P - a) @ M
        d = np.max([q[:, 0] * c + q[:, 2] * s for c, s in ns], 0) - r
        e = np.stack([d + edge, np.abs(q[:, 1] - h / 2) - h / 2 + edge], 1)
        return np.linalg.norm(np.maximum(e, 0), axis=1) + np.minimum(e.max(1), 0) - edge

    return Shape(f, np.minimum(a, b) - r * 1.2, np.maximum(a, b) + r * 1.2)


def plate(c, half, corner=0.01, edge=0.004, rot=None):
    """A slab with round corners seen from the front (x, y) and its own small bevel; half is [w, h, d]."""
    c, half = np.asarray(c, F), np.asarray(half, F)

    def f(P):
        q = P - c
        if rot is not None:
            q = q @ rot
        a = np.abs(q[:, :2]) - half[:2] + corner
        d = np.linalg.norm(np.maximum(a, 0), axis=1) + np.minimum(a.max(1), 0) - corner
        e = np.stack([d + edge, np.abs(q[:, 2]) - half[2] + edge], 1)
        return np.linalg.norm(np.maximum(e, 0), axis=1) + np.minimum(e.max(1), 0) - edge

    R = np.linalg.norm(half) if rot is not None else half
    return Shape(f, c - R, c + R)


def flat(pts, z0=-9, z1=9, r=0.0):
    """A flat outline [[x, y], ...] pushed through along z: a cutter for plates that follow a curved shape."""
    A = np.asarray(pts, F)
    B = np.roll(A, -1, 0)

    def f(P):
        p = P[:, :2]
        d = np.full(len(P), 1e9, F)
        s = np.ones(len(P), F)
        for a, b in zip(A, B):
            e, w = b - a, p - a
            t = np.clip((w @ e) / float(e @ e), 0, 1)
            d = np.minimum(d, ((w - t[:, None] * e) ** 2).sum(1))
            c = np.stack([p[:, 1] >= a[1], p[:, 1] < b[1], e[0] * w[:, 1] > e[1] * w[:, 0]])
            s = np.where(c.all(0) | (~c).all(0), -s, s)
        return np.maximum(s * np.sqrt(d) - r, np.abs(P[:, 2] - (z0 + z1) / 2) - (z1 - z0) / 2)

    lo, hi = A.min(0) - r, A.max(0) + r
    return Shape(f, V(lo[0], lo[1], z0), V(hi[0], hi[1], z1))


def region(f, lo=(-9, -9, -9), hi=(9, 9, 9)):
    """Any rule about where a point is, as a shape to cut with."""
    return Shape(f, lo, hi)


def slab(axis, lo, hi, edge=None):
    """Everything between two heights along an axis (0, 1, 2)."""
    a = np.full(3, -9, F)
    b = np.full(3, 9, F)
    a[axis], b[axis] = lo, hi
    return Shape(lambda P: np.abs(P[:, axis] - (lo + hi) / 2) - (hi - lo) / 2, a, b)


def half(point, normal):
    """Everything on the near side of a plane; the normal points out of it."""
    point, normal = np.asarray(point, F), unit(normal)
    return Shape(lambda P: (P - point) @ normal, V(-9, -9, -9), V(9, 9, 9))


def spline(pts, seg=8):
    """Catmull-Rom through rows of numbers of any width."""
    pts = np.asarray(pts, float)
    out = []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for s in range(seg):
            t = s / seg
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    out.append(pts[-1])
    return np.array(out, F)


def tube(pts, seg=6, side=(1, 0, 0), curve=True):
    """A row of [x, y, z, r] or [x, y, z, across, deep]: across is measured along `side`."""
    P0 = np.asarray(pts, float)
    if P0.shape[1] == 4:
        P0 = np.concatenate([P0, P0[:, 3:4]], 1)
    S = spline(P0, seg) if curve and len(P0) > 2 else P0.astype(F)
    S[:, 3:] = np.maximum(S[:, 3:], 0.0008)
    A, B = S[:-1], S[1:]
    AB = B[:, :3] - A[:, :3]
    L2 = np.maximum((AB**2).sum(1), 1e-12)
    is_round = np.allclose(S[:, 3], S[:, 4])
    side = np.asarray(side, F)

    def f(P):
        best = np.full(len(P), 1e9, F)
        bi = np.zeros(len(P), int)
        bt = np.zeros(len(P), F)
        for i in range(len(A)):
            q = P - A[i, :3]
            t = np.clip((q @ AB[i]) / L2[i], 0, 1)
            d = ((q - t[:, None] * AB[i]) ** 2).sum(1)
            if is_round:
                d = np.sqrt(d) - (A[i, 3] + (B[i, 3] - A[i, 3]) * t)
            n = d < best
            best = np.where(n, d, best)
            bi = np.where(n, i, bi)
            bt = np.where(n, t, bt)
        if is_round:
            return best
        a, b = A[bi], B[bi]
        m = a + (b - a) * bt[:, None]
        T = unit(AB[bi])
        s = side - T * (T @ side)[:, None]
        s = unit(s)
        n = np.cross(T, s)
        q = P - m[:, :3]
        rw = np.minimum(m[:, 3], m[:, 4])
        u = np.stack([(q * s).sum(1) / m[:, 3], (q * n).sum(1) / m[:, 4], (q * T).sum(1) / rw], 1)
        g = u / np.stack([m[:, 3], m[:, 4], rw], 1)
        k0 = np.linalg.norm(u, axis=1)
        k1 = np.linalg.norm(g, axis=1)
        return np.where(k1 < 1e-6, -rw, k0 * (k0 - 1) / np.maximum(k1, 1e-6))

    R = S[:, 3:].max(1)[:, None]
    return Shape(f, (S[:, :3] - R).min(0), (S[:, :3] + R).max(0))


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(ds, axis=0, k=0.005):
    d = ds[0]
    for e in ds[1:]:
        d = -smin(-d, -np.asarray(e, F), k)
    return d


# ---------------------------------------------------------------- a part
class Part:
    """Shapes put together in order. mat says what it is made of; skin which bones move it."""

    def __init__(self, name, mat, colour='#999999', cell=0.006, tris=1500, skin=None):
        self.name, self.mat, self.colour, self.cell, self.tris, self.skin = name, mat, colour, cell, tris, skin
        self.ops = []
        self.tint = None  # fn(P, N, base) -> colours 0 to 1
        self.aux = None  # fn(P, N) -> 0 to 1, whatever the look wants to know
        self.facets = None  # how many flat faces to whittle it down to
        self.stretch = (1, 1, 1)

    def add(self, s, k=0.0):
        self.ops.append(('add', s, k))
        return self

    def cut(self, s, k=0.0):
        self.ops.append(('cut', s, k))
        return self

    def keep(self, s, k=0.0):
        self.ops.append(('keep', s, k))
        return self

    def bump(self, fn):
        self.ops.append(('bump', fn, 0))
        return self

    @property
    def lo(self):
        return np.min([o[1].lo for o in self.ops if o[0] == 'add'], 0)

    @property
    def hi(self):
        return np.max([o[1].hi for o in self.ops if o[0] == 'add'], 0)

    def f(self, P):
        P = np.asarray(P, F)
        d = np.full(len(P), 1.0, F)
        for kind, s, k in self.ops:
            if kind == 'bump':
                near = np.abs(d) < 0.06
                if near.any():
                    d[near] += s(P[near])
                continue
            q = np.maximum(np.maximum(s.lo - P, P - s.hi), 0)
            far = np.sqrt((q * q).sum(1))
            if kind == 'add':
                n = far < d + k + 0.001
                if n.any():
                    d[n] = smin(d[n], s.f(P[n]), k)
            elif kind == 'cut':
                n = far < k + 0.03 - np.minimum(d, 0)
                if n.any():
                    d[n] = -smin(-d[n], s.f(P[n]), k)
            else:
                d = -smin(-d, -s.f(P), k)
        return d

    def shape(self, t=0.0):
        """This part as a shape, t thicker, for belts and cuffs that follow it."""
        return Shape(lambda P: self.f(P) - t, self.lo - t, self.hi + t)


def grad(f, P, h=0.002):
    k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F)
    return unit(sum(k[i] * f(P + k[i] * h)[:, None] for i in range(4)))


def bend(f, P, h=0.009):
    """How sharply the surface bends out (> 0: an edge that wears) or in (< 0: a fold that keeps the dirt)."""
    s = -6 * f(P)
    for a in range(3):
        for g in (-h, h):
            q = P.copy()
            q[:, a] += g
            s = s + f(q)
    return np.clip(s / (h * 2), -1, 1)


def trace(part, cell=None):
    """The surface, on a grid that is only looked at closely near it."""
    from skimage.measure import marching_cubes

    cell = cell or part.cell
    lo = part.lo - cell * 4
    n = np.ceil((part.hi + cell * 4 - lo) / cell / 8).astype(int)
    B = np.stack(np.meshgrid(*[np.arange(a) for a in n], indexing='ij'), -1).reshape(-1, 3)
    mid = lo + (B * 8 + 3.5) * cell
    d = np.concatenate([part.f(mid[i : i + 200000]) for i in range(0, len(mid), 200000)])
    G = np.repeat(np.repeat(np.repeat(np.where(d > 0, 1.0, -1.0).reshape(n), 8, 0), 8, 1), 8, 2).astype(F)
    live = B[np.abs(d) < cell * 8 * 0.87 * 1.7 + 0.004]
    o = np.stack(np.meshgrid(*[np.arange(8)] * 3, indexing='ij'), -1).reshape(-1, 3)
    for i in range(0, len(live), 600):
        I = (live[i : i + 600, None] * 8 + o[None]).reshape(-1, 3)
        G[I[:, 0], I[:, 1], I[:, 2]] = part.f((lo + I * cell).astype(F))
    P, T, _, _ = marching_cubes(G, 0.0)
    P = (lo + P * cell).astype(F)
    T = T[:, ::-1]
    a = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (a * grad(part.f, P[T].mean(1))).sum() < 0:
        T = T[:, ::-1]
    return P, T.astype(int)


def snap(part, P, times=2):
    for _ in range(times):
        d = part.f(P)
        P = P - np.clip(d, -0.01, 0.01)[:, None] * grad(part.f, P)
    return P.astype(F)


def thin(P, T, tris):
    """Fewer triangles, with Blender's decimate."""
    if len(T) <= tris:
        return P, T
    import bpy

    me = bpy.data.meshes.new('m')
    me.from_pydata(P.tolist(), [], T.tolist())
    ob = bpy.data.objects.new('m', me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = tris / len(T)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    e = ev.to_mesh()
    e.calc_loop_triangles()
    Q = np.empty(len(e.vertices) * 3, F)
    e.vertices.foreach_get('co', Q)
    I = np.empty(len(e.loop_triangles) * 3, np.int32)
    e.loop_triangles.foreach_get('vertices', I)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return Q.reshape(-1, 3), I.reshape(-1, 3).astype(int)


def whittle(P, T, count, stretch=(1, 1, 1), sharp=1.0, seed=1, rounds=14):
    """Flat cuts, as a knife leaves them: triangles that lie close and look the same way share one plane, and every
    corner moves to where the planes round it meet."""
    rng = np.random.default_rng(seed)
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    n = np.cross(B - A, C - A)
    area = np.linalg.norm(n, axis=1)
    n = n / np.maximum(area, 1e-12)[:, None]
    c = (A + B + C) / 3
    size = math.sqrt(area.sum() / 2 / count)
    X = np.concatenate([c / (size * np.asarray(stretch)), n * 1.25 * sharp], 1)
    seeds = X[rng.choice(len(X), count, replace=False, p=area / area.sum())]
    for _ in range(rounds):
        who = cKDTree(seeds).query(X)[1]
        w = np.bincount(who, area, count)
        S = np.stack([np.bincount(who, X[:, j] * area, count) for j in range(6)], 1)
        ok = w > 0
        seeds[ok] = S[ok] / w[ok, None]
    who = cKDTree(seeds).query(X)[1]
    w = np.maximum(np.bincount(who, area, count), 1e-12)
    pn = unit(np.stack([np.bincount(who, n[:, j] * area, count) for j in range(3)], 1) / w[:, None])
    pc = np.stack([np.bincount(who, c[:, j] * area, count) for j in range(3)], 1) / w[:, None]
    pd = (pn * pc).sum(1)
    # each corner: the planes of the triangles round it, each counted once
    pairs = np.unique(np.stack([T.reshape(-1), np.repeat(who, 3)], 1), axis=0)
    v, k = pairs[:, 0], pairs[:, 1]
    M = np.zeros((len(P), 3, 3))
    r = np.zeros((len(P), 3))
    np.add.at(M, v, pn[k][:, :, None] * pn[k][:, None, :])
    np.add.at(r, v, pn[k] * pd[k][:, None])
    reg = 0.02
    Q = np.linalg.solve(M + reg * np.eye(3), (r + reg * P)[:, :, None])[:, :, 0]
    move = Q - P
    far = np.linalg.norm(move, axis=1, keepdims=True)
    return (P + move * np.minimum(1, size * 0.6 / np.maximum(far, 1e-9))).astype(F), who


# ---------------------------------------------------------------- bones
def rigid(bone):
    return lambda P: {bone: np.ones(len(P), F)}


def chain(rows):
    """Bones one after the other: [(bone, joint where it starts, which way it goes, how long the blend is), ...]."""

    def f(P):
        left = np.ones(len(P), F)
        out = {}
        for i, (bone, at, axis, blend) in enumerate(rows):
            if i + 1 < len(rows):
                _, nat, nax, nb = rows[i + 1]
                t = smooth(-nb, nb, (P - np.asarray(nat, F)) @ unit(nax))
                out[bone] = out.get(bone, 0) + left * (1 - t)
                left = left * t
            else:
                out[bone] = out.get(bone, 0) + left
        return out

    return f


# ---------------------------------------------------------------- hair: ribbons and cords laid on a shape
class Strips:
    """A part made of ribbons or cords rather than of a surface."""

    def __init__(self, name, mat, colour='#999999', skin=None):
        self.name, self.mat, self.colour, self.skin = name, mat, colour, skin
        self.P, self.N, self.UV, self.C, self.T = [], [], [], [], []
        self.tint = self.aux = None
        self.n = 0

    def _put(self, P, N, UV, C, T):
        self.P.append(P)
        self.N.append(N)
        self.UV.append(UV)
        self.C.append(np.broadcast_to(np.asarray(C, F), (len(P), 3)))
        self.T.append(np.asarray(T, int) + self.n)
        self.n += len(P)

    def ribbon(self, path, wide, out, colour, seed=0.0, curl=0.3):
        """A strip along a path; `out` is which way its face looks at each point; curl bends its edges back."""
        path = np.asarray(path, F)
        n = len(path)
        t = unit(np.gradient(path, axis=0))
        o = unit(out - t * (out * t).sum(1, keepdims=True))
        s = np.cross(t, o)
        w = np.asarray(wide, F).reshape(-1, 1) * 0.5
        rows = []
        for u in (-1, 0, 1):
            p = path + s * w * u - (o * w * curl if u else 0)
            nn = unit(o + s * u * curl * 1.3)
            rows.append((p, nn, np.stack([np.full(n, (u + 1) / 2, F), np.linspace(0, 1, n, dtype=F)], 1)))
        P = np.concatenate([r[0] for r in rows])
        N = np.concatenate([r[1] for r in rows])
        UV = np.concatenate([r[2] for r in rows])
        T = []
        for a in (0, 1):
            for i in range(n - 1):
                p, q = a * n + i, (a + 1) * n + i
                T += [[p, q, q + 1], [p, q + 1, p + 1]]
        T = np.array(T)
        f = np.cross(P[T[0, 1]] - P[T[0, 0]], P[T[0, 2]] - P[T[0, 0]])
        if f @ N[T[0, 0]] < 0:
            T = T[:, ::-1]
        self._put(P, N, UV, colour, T)

    def cord(self, path, r, colour, sides=6, close=True):
        """A round cord along a path, r one number or one for each point."""
        path = np.asarray(path, F)
        n = len(path)
        r = np.broadcast_to(np.asarray(r, F), n)
        t = unit(np.gradient(path, axis=0))
        a = V(0.31, 0.2, 0.93)
        u = unit(np.cross(t[0], a))
        P, N, UV = [], [], []
        for i in range(n):
            u = unit(u - t[i] * (u @ t[i]))
            v = np.cross(t[i], u)
            for j in range(sides + 1):
                g = j / sides * math.tau
                d = u * math.cos(g) + v * math.sin(g)
                P.append(path[i] + d * r[i])
                N.append(d)
                UV.append((j / sides, i / (n - 1)))
        T = []
        for i in range(n - 1):
            for j in range(sides):
                p = i * (sides + 1) + j
                q = p + sides + 1
                T += [[p, p + 1, q], [p + 1, q + 1, q]]
        if close:
            for i, sgn in ((0, -1), (n - 1, 1)):
                base = i * (sides + 1)
                k = len(P)
                P.append(path[i] + t[i] * sgn * r[i] * 0.5)
                N.append(t[i] * sgn)
                UV.append((0.5, i / (n - 1)))
                for j in range(sides):
                    T.append([base + j + 1, base + j, k] if sgn < 0 else [base + j, base + j + 1, k])
        self._put(np.array(P, F), np.array(N, F), np.array(UV, F), colour, T)

    def mesh(self):
        return [np.concatenate(a) for a in (self.P, self.N, self.UV, self.C, self.T)]


class Hard(Strips):
    """Small machined pieces, built corner by corner so that their edges are really sharp. A plate faces +z before it
    is turned; a disc runs from a to b and has its bevel at b."""

    def _loft(self, outline, normal, d, edge, place, turned, colour, both):
        n = len(outline)
        P, N, T = [], [], []

        def band(p0, n0, z0, p1, n1, z1):
            b = sum(len(x) for x in P)
            for p, q, z in ((p0, n0, z0), (p1, n1, z1)):
                P.append(np.column_stack([p, np.full(n, z)]))
                N.append(q)
            for i in range(n):
                j = (i + 1) % n
                T.extend([[b + i, b + j, b + n + j], [b + i, b + n + j, b + n + i]])

        side = np.column_stack([normal, np.zeros(n)])
        bev = unit(np.column_stack([normal, np.full(n, 0.9)]))
        inner = outline - normal * edge
        band(outline, side, -d, outline, side, d - edge)
        band(outline, bev, d - edge, inner, bev, d)
        for z, pts, s in ((d, inner, 1), (-d, outline, -1)):
            b = sum(len(x) for x in P)
            P.append(np.column_stack([np.vstack([pts, pts.mean(0)]), np.full(n + 1, z)]))
            N.append(np.tile([0, 0, s], (n + 1, 1)))
            for i in range(n):
                j = (i + 1) % n
                T.append([b + n, b + i, b + j] if s > 0 else [b + n, b + j, b + i])
        P, N, T = np.vstack(P).astype(F) @ turned.T + place, np.vstack(N).astype(F) @ turned.T, np.array(T)
        c = hexrgb(colour)
        self._put(P.astype(F), N.astype(F), np.zeros((len(P), 2), F), c, T)
        if both:
            m = V(-1, 1, 1)
            self._put((P * m).astype(F), (N * m).astype(F), np.zeros((len(P), 2), F), c, T[:, ::-1])

    def plate(self, c, half, corner=0.006, edge=0.003, rot=None, both=False, colour=None, seg=4):
        w, h, d = half
        corner = max(min(corner, w * 0.98, h * 0.98), edge * 1.05)
        pts, nor = [], []
        for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for i in range(seg + 1):
                a = math.radians(a0 + 90 * i / seg)
                q = np.array([math.cos(a), math.sin(a)])
                pts.append([sx * (w - corner), sy * (h - corner)] + q * corner)
                nor.append(q)
        self._loft(np.array(pts), np.array(nor), d, edge, np.asarray(c, F), np.eye(3, dtype=F) if rot is None else rot, colour or self.colour, both)
        return self

    def disc(self, a, b, r, edge=0.003, both=False, colour=None, sides=22):
        a, b = np.asarray(a, F), np.asarray(b, F)
        M = frame(b - a, (0.13, 0.9, 0.3) if abs(unit(b - a)[1]) < 0.8 else (0, 0, 1))
        R = np.stack([M[:, 2], M[:, 0], M[:, 1]], 1)
        t = np.arange(sides) / sides * math.tau
        q = np.column_stack([np.cos(t), np.sin(t)])
        self._loft(q * r, q, float(np.linalg.norm(b - a)) / 2, edge, (a + b) / 2, R, colour or self.colour, both)
        return self

    def shape(self, pts, c, d, edge=0.002, rot=None, both=False, colour=None):
        """Any outline that bulges outwards everywhere, given counter-clockwise."""
        p = np.asarray(pts, float)
        a, b = p - np.roll(p, 1, 0), np.roll(p, -1, 0) - p
        n = np.column_stack([a[:, 1], -a[:, 0]]) / np.linalg.norm(a, axis=1)[:, None] + np.column_stack([b[:, 1], -b[:, 0]]) / np.linalg.norm(b, axis=1)[:, None]
        n /= np.linalg.norm(n, axis=1)[:, None]
        self._loft(p, n, d, edge, np.asarray(c, F), np.eye(3, dtype=F) if rot is None else rot, colour or self.colour, both)
        return self


def lay(f, P, way, off=0.002, times=30):
    """Moves points along `way` until they lie on a shape."""
    P = np.asarray(P, F).copy()
    way = unit(way)
    for _ in range(times):
        P -= way * np.clip(f(P) - off, -0.04, 0.04)[:, None]
    return P


def patch(strips, f, mid, across, up, wide, high, way, n=(12, 6), off=0.002, colour='#ffffff'):
    """A piece of paper pressed on a shape, for lettering: uv runs left to right and bottom to top."""
    mid, across, up = np.asarray(mid, F), unit(across), unit(up)
    u, v = np.meshgrid(np.linspace(0, 1, n[0] + 1), np.linspace(0, 1, n[1] + 1))
    u, v = u.ravel(), v.ravel()
    P = lay(f, mid + across * ((u - 0.5) * wide)[:, None] + up * ((v - 0.5) * high)[:, None], way, off)
    N = grad(f, P)
    T = []
    w = n[0] + 1
    for j in range(n[1]):
        for i in range(n[0]):
            a = j * w + i
            T += [[a, a + 1, a + w + 1], [a, a + w + 1, a + w]]
    T = np.array(T)
    g = np.cross(P[T[0, 1]] - P[T[0, 0]], P[T[0, 2]] - P[T[0, 0]])
    if g @ N[T[0, 0]] < 0:
        T = T[:, ::-1]
    strips._put(P, N, np.stack([u, v], 1).astype(F), hexrgb(colour), T)


def sleeve(strips, f, a, b, tilt=(0, 0, 0), n=48, repeat=1, off=0.002, reach=0.3, colour='#ffffff'):
    """A band right round a limb between two points on its axis, for woven patterns: u runs round, v along."""
    a, b = np.asarray(a, F), np.asarray(b, F)
    M = frame(unit(b - a + np.asarray(tilt, F)))
    rows = []
    for v in (0.0, 0.5, 1.0):
        c = a + (b - a) * v
        ang = np.linspace(0, math.tau, n + 1)
        out = (np.sin(ang)[:, None] * M[:, 0] + np.cos(ang)[:, None] * M[:, 2]).astype(F)
        P = c + out * reach
        for _ in range(30):
            P = P - out * np.clip(f(P) - off, -0.04, 0.04)[:, None]
        rows.append((P, np.stack([ang / math.tau, np.full(n + 1, v)], 1)))
    P = np.concatenate([r[0] for r in rows]).astype(F)
    UV = np.concatenate([r[1] for r in rows]).astype(F)
    N = grad(f, P)
    T = []
    for j in range(2):
        for i in range(n):
            q = j * (n + 1) + i
            T += [[q, q + 1, q + n + 2], [q, q + n + 2, q + n + 1]]
    T = np.array(T)
    g = np.cross(P[T[0, 1]] - P[T[0, 0]], P[T[0, 2]] - P[T[0, 0]])
    if g @ N[T[0, 0]] < 0:
        T = T[:, ::-1]
    strips._put(P, N, UV, hexrgb(colour), T)


def comb(f, start, way, long, steps=9, off=0.002, lift=0.0, wave=0.0, waves=2.0, phase=0.0, drop=0.6):
    """Paths that start on a shape and are combed along it, many at once: start is (n, 3), way(p, t) says where each
    wants to go. Gives (n, steps, 3) points and the way each point faces."""
    p = np.asarray(start, F).copy()
    many = len(p)
    long, off, phase = (np.broadcast_to(np.asarray(a, F), many) for a in (long, off, phase))
    out, ns = [], []
    ds = (long / (steps - 1))[:, None]
    for i in range(steps):
        t = i / (steps - 1)
        for _ in range(2):
            n = grad(f, p)
            d = f(p)
            want = off + lift * t
            p = p - n * (np.clip(d - want, -0.02, 0.02) * np.where(d < want, 1.0, drop))[:, None]
        out.append(p.copy())
        ns.append(n)
        w = np.asarray(way(p, t), F)
        w = unit(w - n * (w * n).sum(1, keepdims=True) * 0.9)
        side = np.cross(w, n)
        p = p + (w + side * (wave * np.cos(phase + t * waves * math.tau))[:, None]) * ds
    return np.stack(out, 1).astype(F), np.stack(ns, 1).astype(F)


def hexrgb(c):
    if isinstance(c, str):
        return np.array([int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)], F)
    return np.asarray(c, F)
