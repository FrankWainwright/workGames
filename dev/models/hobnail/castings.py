# Castings, the way heavy machines are made: an outline that swells and tapers, shoulders that roll over in steps, pockets
# with ribs left standing between them, grooves where two sheets meet, and holes right through. Clean corners, few triangles.
#
#   curve(points)            a closed outline; a point (x, y) is passed smoothly, a point (x, y, 1) is a corner
#   limb(L, ra, rb, up, dn)  the outline of an arm from hub to hub, with fillets where the hubs join it
#   cast(outline, wide)      a solid with that outline; wide is its half thickness: a number, or [(x, half), ...] along it
#   prism(outline, lo, hi)   a plain cutter
#   pockets(region, ribs)    what is left of a region between ribs
#   Forge                    hangs castings on a bone of a Machine, and knows the parts they are used with
#
# Outlines are shapely polygons, solids are manifold3d ones, so + - & work on both.
import math

import bpy  # noqa: F401  (mathutils comes with it)
import manifold3d as mf
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from scipy.spatial import ConvexHull
from shapely import affinity, contains_xy, distance, points as spoints
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box as rect
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

from rigged import Machine, V, X, Y, Z, about, turn, unit  # noqa: F401


# ---------------------------------------------------------------- outlines
def line(pts, seg=6, closed=False):
    """A path through points: smooth, but for the points that have a third number."""
    P = [np.array(p[:2], float) for p in pts]
    hard = [len(p) > 2 and bool(p[2]) for p in pts]
    n, out = len(P), []
    for i in range(n if closed else n - 1):
        a, b = P[i], P[(i + 1) % n]
        p0 = P[i - 1] if (closed or i > 0) and not hard[i] else None
        p3 = P[(i + 2) % n] if (closed or i + 2 < n) and not hard[(i + 1) % n] else None
        out.append(a)
        if p0 is None and p3 is None:
            continue
        d = np.linalg.norm(b - a)
        ta = (b - p0) / max(np.linalg.norm(b - p0), 1e-9) * d if p0 is not None else None
        tb = (p3 - a) / max(np.linalg.norm(p3 - a), 1e-9) * d if p3 is not None else None
        if ta is None:
            ta = 2 * (b - a) - tb
        if tb is None:
            tb = 2 * (b - a) - ta
        bend = math.degrees(math.acos(np.clip(unit(ta) @ unit(tb), -1, 1)))
        k = int(np.clip(math.ceil(max(bend, math.degrees(math.acos(np.clip(unit(ta) @ unit(b - a), -1, 1)))) / 90 * seg * 1.4), 1, seg * 2))
        for j in range(1, k):
            t = j / k
            h = (2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t, -2 * t**3 + 3 * t**2, t**3 - t**2)
            out.append(h[0] * a + h[1] * ta + h[2] * b + h[3] * tb)
    if not closed:
        out.append(P[-1])
    return np.array(out)


def curve(pts, seg=6):
    return Polygon(line(pts, seg, True)).buffer(0)


def biggest(p):
    return max(p.geoms, key=lambda g: g.area) if hasattr(p, 'geoms') else p


def rounded(p, r, inner=None, q=3):
    """Every corner taken off with radius r, and every inside corner filled with `inner`."""
    inner = r if inner is None else inner
    if inner:
        p = p.buffer(inner, quad_segs=q).buffer(-inner, quad_segs=q)
    if r:
        p = p.buffer(-r, quad_segs=q).buffer(r, quad_segs=q)
    return biggest(p)


def limb(L, ra, rb, up, dn, fillet=None, q=5, seg=6):
    """up and dn: [(share of the length, metres off the line), ...] for the upper and the lower edge between the hubs."""
    body = curve([(k * L, h, *r) for k, h, *r in up] + [(k * L, -h, *r) for k, h, *r in dn[::-1]], seg)
    p = unary_union([body, Point(0, 0).buffer(ra, quad_segs=q), Point(L, 0).buffer(rb, quad_segs=q)])
    f = min(ra, rb) * 0.5 if fillet is None else fillet
    return biggest(p.buffer(f, quad_segs=3).buffer(-f, quad_segs=3).simplify(L * 0.0012))


def pockets(region, ribs=(), rib=0.05, margin=0.06, r=0.03, least=0.0):
    """The windows between ribs: region shrunk by margin, less a strip `rib` wide along every line of ribs."""
    p = region.buffer(-margin, join_style='mitre')
    for a in ribs:
        p = p.difference(LineString(a).buffer(rib / 2, cap_style='square'))
    out = []
    for g in getattr(p, 'geoms', [p]):
        g = g.buffer(-r).buffer(r, quad_segs=2)
        for h in getattr(g, 'geoms', [g]):
            if h.area > max(least, r * r):
                out.append(h.simplify(r * 0.12))
    return out


# ---------------------------------------------------------------- solids
def _along(w):
    if callable(w):
        return w
    if isinstance(w, (int, float)):
        return lambda x, y: np.full(len(x), float(w))
    p = np.asarray(w, float)

    def f(x, y):
        # smooth between the marks, flat beyond them
        i = np.clip(np.searchsorted(p[:, 0], x) - 1, 0, len(p) - 2)
        t = np.clip((x - p[i, 0]) / np.maximum(p[i + 1, 0] - p[i, 0], 1e-9), 0, 1)
        t = t * t * (3 - 2 * t)
        return p[i, 1] + (p[i + 1, 1] - p[i, 1]) * t

    return f


def _solid(P, T):
    m = mf.Manifold(mf.Mesh(np.asarray(P, np.float32), np.asarray(T, np.uint32)))
    if m.status() != mf.Error.NoError:
        raise ValueError(f'not a solid: {m.status()}')
    return m


def cast(poly, wide, roll=((0, 0.72), (0.05, 1.0)), step=None, low=None):
    """roll: how the thickness builds up from the rim: (metres in from the outline, share of the thickness).
    step: corners inside as well, this far apart, for faces that swell instead of being flat.
    low: the thickness on the other side, if it is not the same (0 or less makes a plate that lies on its back)."""
    if hasattr(poly, 'geoms'):
        return union([cast(g, wide, roll, step, low) for g in poly.geoms if g.area > 1e-6])
    poly = poly.buffer(0)
    hi, lo = _along(wide), _along(wide if low is None else low)
    ds, ss = np.array([r[0] for r in roll], float), np.array([r[1] for r in roll], float)
    pts, edges, seen = [], [], {}

    def corner(p):
        k = (round(p[0], 5), round(p[1], 5))
        if k not in seen:
            seen[k] = len(pts)
            pts.append(k)
        return seen[k]

    def ring(c):
        ids = [corner(p) for p in list(c.coords)[:-1]]
        ids = [a for a, b in zip(ids, ids[1:] + ids[:1]) if a != b]
        if len(ids) > 2:
            edges.extend((a, b) for a, b in zip(ids, ids[1:] + ids[:1]))

    ring(poly.exterior)
    for h in poly.interiors:
        ring(h)
    for d in ds[1:]:
        q = poly.buffer(-d, join_style='mitre', mitre_limit=2.5)
        for g in getattr(q, 'geoms', [q]):
            if g.area > d * d * 0.05:
                g = g.simplify(d * 0.02)
                ring(g.exterior)
                for h in g.interiors:
                    ring(h)
    if step:
        a, b, c, d = poly.bounds
        gx, gy = np.meshgrid(np.arange(a, c + step, step), np.arange(b, d + step * 0.87, step * 0.87))
        gx[1::2] += step / 2
        ok = contains_xy(poly.buffer(-max(ds[-1], step * 0.4) - step * 0.35), gx.ravel(), gy.ravel())
        for p in np.column_stack([gx.ravel(), gy.ravel()])[ok]:
            corner(p)
    vs, es, fs, *_ = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 1, 1e-6)
    Q = np.array([[v.x, v.y] for v in vs])
    T = np.array([f for f in fs if len(f) == 3], int)
    mid = Q[T].mean(1)
    T = T[contains_xy(poly, mid[:, 0], mid[:, 1])]
    s = Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]
    ar = s[0][:, 0] * s[1][:, 1] - s[0][:, 1] * s[1][:, 0]
    T[ar < 0] = T[ar < 0][:, ::-1]
    used = np.unique(T)
    re = np.full(len(Q), -1)
    re[used] = np.arange(len(used))
    Q, T = Q[used], re[T]
    d = distance(poly.boundary, spoints(Q))
    share = np.interp(d, ds, ss)
    n = len(Q)
    top = hi(Q[:, 0], Q[:, 1]) * share
    bot = -lo(Q[:, 0], Q[:, 1]) * (share if low is None or not isinstance(low, (int, float)) else 1)
    P = np.concatenate([np.column_stack([Q, top]), np.column_stack([Q, bot])])
    # the wall follows the edges that only one triangle has
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    have = set(map(tuple, E.tolist()))
    rim = np.array([e for e in E.tolist() if (e[1], e[0]) not in have], int)
    a, b = rim[:, 0], rim[:, 1]
    T = np.concatenate([T, T[:, ::-1] + n, np.column_stack([b, a, a + n]), np.column_stack([b, a + n, b + n])])
    return _solid(P, T)


def union(ms):
    return mf.Manifold.batch_boolean(list(ms), mf.OpType.Add)


def prism(poly, lo, hi):
    if hasattr(poly, 'geoms'):
        return union([prism(g, lo, hi) for g in poly.geoms])
    poly = orient(poly, 1)
    rings = [np.array(poly.exterior.coords)[:-1]] + [np.array(h.coords)[:-1] for h in poly.interiors]
    return mf.CrossSection(rings).extrude(hi - lo).translate((0, 0, lo))


def sink(solid, polys, wide, depth, draft=0.02, both=True):
    """Pockets pressed into the faces of a casting, `depth` below them, with sloping sides."""
    w = _along(wide)
    cuts = []
    for p in polys:
        def hi(x, y):
            return w(x, y) + 1.0

        d = min(draft, math.sqrt(p.area) * 0.2)
        c = cast(p, hi, ((0, 1), (d, 1)), low=lambda x, y, p=p, d=d: -w(x, y) - 0.002 + (depth + 0.002) * np.clip(distance(p.boundary, spoints(np.column_stack([x, y]))) / d, 0, 1))
        cuts.append(c)
        if both:
            cuts.append(c.mirror((0, 0, 1)))
    return solid - union(cuts) if cuts else solid


def groove(solid, path, wide, size=0.02, depth=0.02, both=True, seg=6):
    """A gap between two sheets along a path, cut into both faces and across the edge."""
    p = LineString(line(path, seg)).buffer(size / 2, cap_style='flat', join_style='mitre')
    w = _along(wide)
    c = cast(p.segmentize(size * 12), lambda x, y: w(x, y) + 1, ((0, 1), (size / 3, 1)), low=lambda x, y: depth - w(x, y))
    return solid - (union([c, c.mirror((0, 0, 1))]) if both else c)


def ellipsoid(c, r, n=24):
    return mf.Manifold.sphere(1.0, n).scale(tuple(float(k) for k in np.broadcast_to(r, 3))).translate(tuple(map(float, c)))


def tube(a, b, r, r2=None, n=24):
    """A plain drum from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = float(np.linalg.norm(b - a))
    z = unit(b - a)
    x = unit(np.cross(Y if abs(z[1]) < 0.9 else X, z))
    M = np.column_stack([x, np.cross(z, x), z, a])
    return mf.Manifold.cylinder(L, r, r if r2 is None else r2, n).transform(M)


def brick(c, half, rot=None):
    m = mf.Manifold.cube(tuple(2 * float(h) for h in half), True)
    R = np.eye(3) if rot is None else rot
    return m.transform(np.column_stack([R, np.asarray(c, float)]))


def lofted(rings):
    """A skin over rings with as many corners each, closed at both ends."""
    R = np.array(rings, float)
    m, n = R.shape[:2]
    P = np.concatenate([R.reshape(-1, 3), [R[0].mean(0), R[-1].mean(0)]])
    T = []
    for i in range(m - 1):
        for k in range(n):
            a, b, c, d = i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k
            # the shorter diagonal, so that a skin that bends does not look dented
            if np.linalg.norm(P[a] - P[c]) <= np.linalg.norm(P[b] - P[d]):
                T += [[a, b, c], [a, c, d]]
            else:
                T += [[a, b, d], [b, c, d]]
    T += [[m * n, (k + 1) % n, k] for k in range(n)] + [[m * n + 1, (m - 1) * n + k, (m - 1) * n + (k + 1) % n] for k in range(n)]
    s = _solid(P, T)
    return s if s.volume() > 0 else _solid(P, np.array(T)[:, ::-1])


def ribs(rows, n=None):
    """Rings for lofted() from a hull written as rows of (z, [[x, y], ...]): the right half of each rib from the keel up."""
    out = []
    for z, rib in rows:
        r = np.asarray(rib, float)
        full = np.vstack([r, (r * [-1, 1])[::-1]])
        out.append(np.column_stack([full, np.full(len(full), z)]))
    return out


def skin(solid, crease=32):
    """Corners, normals and triangles of a solid: round where it bends gently, sharp where it does not."""
    m = solid.simplify(1e-4).to_mesh()
    P, T = np.asarray(m.vert_properties)[:, :3].astype(float), np.asarray(m.tri_verts).astype(int)
    g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    A = np.linalg.norm(g, axis=1)
    ok = A > 1e-9
    T, g, A = T[ok], g[ok], A[ok]
    n = g / A[:, None]
    # how wide each triangle is at each of its corners: long thin ones may not outvote the rest
    w = np.zeros((len(T), 3))
    for k in range(3):
        u, v = unit(P[T[:, (k + 1) % 3]] - P[T[:, k]]), unit(P[T[:, (k + 2) % 3]] - P[T[:, k]])
        w[:, k] = np.arccos(np.clip((u * v).sum(1), -1, 1))
    v, f, k = T.reshape(-1), np.repeat(np.arange(len(T)), 3), w.reshape(-1)
    o = np.argsort(v, kind='stable')
    v, f, k = v[o], f[o], k[o]
    start = np.concatenate([[0], np.nonzero(np.diff(v))[0] + 1, [len(v)]])
    c = math.cos(math.radians(crease))
    N = np.zeros((len(v), 3))
    for a, b in zip(start, start[1:]):
        F_ = n[f[a:b]]
        N[a:b] = ((F_ @ F_.T > c) * k[a:b][None]) @ F_
    N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
    # one corner for each place and direction
    key = np.column_stack([v, np.round(N * 200)]).astype(np.int64)
    u, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    T2 = np.empty(len(T) * 3, int)
    T2[o] = back.reshape(-1)
    return P[v[first]], N[first], T2.reshape(-1, 3)


# ---------------------------------------------------------------- hanging them on a machine
def way(a, b, side):
    """The frame of a limb: along it, up from it, out of its side; and where it starts."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    x = unit(b - a)
    z = unit(np.asarray(side, float) - x * float(x @ np.asarray(side, float)))
    y = np.cross(z, x)
    return np.column_stack([x, y, z]), a


def span(a, b, up):
    """The same, but told which way is up instead of which way is out."""
    a, b, up = (np.asarray(q, float) for q in (a, b, up))
    x = unit(b - a)
    y = unit(up - x * float(x @ up))
    return np.column_stack([x, y, np.cross(x, y)]), a


def place(solid, frame):
    """A solid moved from its own frame into the machine's, to cut it with or join it to others there; hang it with front()."""
    M, at = frame
    return solid.transform(np.column_stack([M, at]))


def mirrored(pts):
    """The other half of an outline that is the same left and right: points from the middle of the front, down the left side, to the middle of the back."""
    p = [tuple(q) for q in pts]
    return p + [(-q[0], *q[1:]) for q in p[::-1] if abs(q[0]) > 1e-9]


def plan(at=(0, 0, 0)):
    """An outline seen from above: x to the left of the machine, y towards its front, thickness upwards."""
    return np.array([[1, 0, 0], [0, 0, 1], [0, 1, 0]], float), np.asarray(at, float)


def side(at=(0, 0, 0)):
    """An outline seen from its left: x towards its front, y up, thickness to the left."""
    return np.array([[0, 0, 1], [0, 1, 0], [1, 0, 0]], float), np.asarray(at, float)


def front(at=(0, 0, 0)):
    return np.eye(3), np.asarray(at, float)


class Forge(Machine):
    def put(self, solid, frame, colour, bone='base', name='castings', mat='paint', crease=32, both=False, fine=False):
        """Hangs a solid, made in its own frame, on a bone."""
        P, N, T = skin(solid, crease)
        M, at = frame
        s = self.tray(name, mat, colour, bone, fine)
        s._add(P @ M.T + at, N @ M.T, T, None, both)
        return s

    def hub(self, c, axis, r, wide, bone='base', colour='mustard', core='dark iron', bolts=8, slot=True, both=False, sides=22, cap='iron'):
        """What an arm turns on: a drum that sticks out both ways, a dished face, a ring of bolts and a slotted cap."""
        a = unit(np.asarray(axis, float))
        c = np.asarray(c, float)
        h = X if abs(a @ X) < 0.8 else Z
        for s in (1, -1):
            w = a * s
            self.metal('hub drums', core, bone).lathe([[r * 0.98, 0], [r * 0.98, wide * 0.86], [r * 0.92, wide * 0.92], [r * 0.7, wide * 0.92]], c, w, sides, both, hint=h)
            self.paint('hub rings', colour, bone).lathe([[r * 0.72, wide * 0.9], [r * 0.74, wide * 1.02], [r * 0.66, wide * 1.07], [r * 0.56, wide * 1.07], [r * 0.5, wide * 0.98]], c, w, sides, both, hint=h)
            self.metal('hub caps', cap, bone).lathe([[r * 0.52, wide * 0.97], [r * 0.46, wide * 1.02], [r * 0.4, wide * 1.13], [0, wide * 1.13]], c, w, max(12, sides - 6), both, hint=h)
            u = unit(np.cross(a, h))
            q = np.cross(a, u)
            if slot:
                R = np.column_stack([unit(u + q * 0.6), np.cross(w, unit(u + q * 0.6)), w])
                self.metal('hub slots', core, bone, True).cube(c + w * wide * 1.135, (r * 0.34, r * 0.055, r * 0.012), R, both)
            if bolts:
                self.metal('hub bolts', 'iron', bone, True).bolts([c + w * wide * 0.92 + (u * math.cos(i / bolts * math.tau) + q * math.sin(i / bolts * math.tau)) * r * 0.83 for i in range(bolts)], w, r * 0.07, r * 0.06, both, sides=6)
        return self

    def hose(self, pts, r, bone='base', colour='dark iron', collar='iron', both=False, ribbed=0, seg=5):
        """A hose with a fitting at each end; ribbed: how many rings stand round it."""
        p = [np.asarray(q, float) for q in pts]
        self.tray('hoses', 'rubber', colour, bone).pipe(p, r, 8, both, seg=seg)
        c = self.metal('hose collars', collar, bone, True)
        for a, b in ((p[0], p[1]), (p[-1], p[-2])):
            d = unit(b - a)
            c.bar(a - d * r * 0.6, a + d * r * 2.2, r * 1.4, r * 0.2, 8, both)
        if ribbed:
            from engine import spline
            q = np.asarray(spline(np.array(p), 8), float)
            L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
            for s in np.linspace(L[-1] * 0.12, L[-1] * 0.88, ribbed):
                i = min(int(np.searchsorted(L, s)), len(q) - 1)
                c.hoop(q[i], unit(q[i] - q[i - 1]), r * 1.05, r * 0.22, 8, 4, both)
        return self

    def grab(self, a, b, out, r, bone='base', colour='signal', both=False):
        """A bent handrail between two feet, standing `out` off the surface."""
        a, b, o = np.asarray(a, float), np.asarray(b, float), np.asarray(out, float)
        k = (b - a) * 0.14
        self.metal('grab rails', colour, bone, True).pipe([a, a + o + k, b + o - k, b], r, 7, both, curve=False)
        return self

    def canopy(self, corners, bone='base', frame='dark iron', r=0.04, blind=None, colour='mustard', glass='clear', at=(0, 0, 0), both=False, shrink=0.0, bars=(), leave=None):
        """A faceted cab: the hull of its corners, a tube along every edge and a sheet of glass in every face.
        blind(normal, middle): faces that are plate instead; leave(normal, middle): faces that stay open. bars: extra tubes, pairs of points."""
        P = np.asarray(corners, float) + np.asarray(at, float)
        H = ConvexHull(P)
        faces = {}
        for s, e in zip(H.simplices, H.equations):
            faces.setdefault(tuple(np.round(e, 3)), []).append(s)
        groups = []
        for e, ss in faces.items():  # planes that are nearly the same are one face
            for g in groups:
                if np.dot(g[0][:3], e[:3]) > 0.9995 and abs(g[0][3] - e[3]) < 0.01 * np.ptp(P):
                    g[1].extend(ss)
                    break
            else:
                groups.append((np.array(e), list(ss)))
        edges = {}
        gl = self.tray('canopy glass', 'glass', '#ffffff', bone) if glass == 'clear' else self.tray('panes', 'pane', 'deep cobalt', bone)
        for e, ss in groups:
            n = unit(e[:3])
            ids = np.unique(np.concatenate(ss))
            m = P[ids].mean(0)
            u = unit(P[ids[0]] - m)
            w = np.cross(n, u)
            o = ids[np.argsort(np.arctan2((P[ids] - m) @ w, (P[ids] - m) @ u))]
            for a, b in zip(o, np.roll(o, -1)):
                edges[tuple(sorted((int(a), int(b))))] = 1
            q = P[o]
            if leave and leave(n, m):
                continue
            if blind and blind(n, m):
                self.paint('cab plates', colour, bone)._flat([(q - n * 0.004, n), (q - n * 0.03, -n)], both=both)
            elif glass == 'clear':
                gl._flat([(q - n * 0.004, n)], both=both)
            else:
                gl._flat([(q - n * 0.004, n)], both=both)
        f = self.metal('cab frames', frame, bone)
        for a, b in [(P[i], P[j]) for i, j in edges] + [(np.asarray(a, float) + at, np.asarray(b, float) + at) for a, b in bars]:
            f.bar(a, b, r, r * 0.2, 6, both)
        for p in P[np.unique(H.simplices)]:
            f.ball(p, r * 1.12, 6, 4, both)
        return self

    def chair(self, c, s=1.0, bone='base', colour='rust', yaw=0, both=False, screens=('azure', 'glow')):
        """A seat with a console, for anybody who looks in."""
        R = about(Y, yaw)
        c = np.asarray(c, float)
        q = self.paint('chairs', colour, bone)
        q.block(c + R @ V(0, 0.38, 0) * s, np.array([0.27, 0.07, 0.26]) * s, 0.05 * s, R, both)
        q.block(c + R @ V(0, 0.78, -0.27) * s, np.array([0.25, 0.36, 0.07]) * s, 0.06 * s, R @ turn(-10, 0, 0), both)
        self.metal('chair posts', 'dark iron', bone).bar(c, c + R @ V(0, 0.34, 0) * s, 0.09 * s, 0.01 * s, 10, both)
        k = self.metal('consoles', 'slate blue', bone)
        k.block(c + R @ V(0, 0.52, 0.62) * s, np.array([0.42, 0.05, 0.16]) * s, 0.03 * s, R @ turn(28, 0, 0), both)
        k.bar(c + R @ V(0, 0, 0.66) * s, c + R @ V(0, 0.5, 0.66) * s, 0.06 * s, 0.01 * s, 8, both)
        for x, w, col in ((-0.16, 0.13, screens and screens[0]), (0.17, 0.09, screens and screens[1])):
            self.light('screens' if screens else 'dim screens', col or '#4f9db2', bone, False).cube(c + R @ V(x, 0.58, 0.6) * s, np.array([w, 0.006, 0.08]) * s, R @ turn(28, 0, 0), both)
        return self
