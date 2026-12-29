# Machined things, built corner by corner: blocks, drums, frames, horns, pipes. A sculpted box costs thousands of
# triangles before it is thinned and still has soft edges; these cost a few hundred and are crisp.
#
# A Solid is a tray of such pieces that share a material and a bone. Every call returns the tray, so they chain.
# Metres, y up, things face +z. both=True adds the mirror image on the other side of x = 0.
import math

import numpy as np

from body import Bench
from engine import F, Hard, Part, V, frame, hexrgb, rigid, spline, turn, unit

INK = {  # the marker colours of the suit, and what the cave adds
    'white': '#fbfbf8', 'light grey': '#c9c9c9', 'grey': '#a9a9a9', 'dark grey': '#757575', 'dark': '#3a3a3c', 'steel': '#e9e9e4', 'black': '#1d1c22',
    'red': '#fd1702', 'wine': '#a01018', 'orange': '#fc5a08', 'tan': '#ceb768', 'light tan': '#d9c684', 'dark tan': '#968552', 'navy': '#021a8a', 'blue': '#2f49c8',
    'brown': '#5a3520', 'wood': '#8a5230', 'yellow': '#fcee03', 'gold': '#ffc021', 'cyan': '#4fd8f4', 'amber': '#ff9d1a', 'green': '#38b36a', 'bone': '#f1e2c4',
    'rock': '#c0308f', 'dark rock': '#8a2390', 'slate': '#6f55a8', 'crystal': '#5fe0f6', 'cap': '#7df0c8',
}


def _rounded(w, h, r, seg):
    """A rectangle with round corners, counter-clockwise, and which way each point looks."""
    pts, nor = [], []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            q = np.array([math.cos(a), math.sin(a)])
            pts.append([sx * (w - r), sy * (h - r)] + q * r)
            nor.append(q)
    return np.array(pts), np.array(nor)


class Solid(Hard):
    cell = None  # which picture of the atlas it wears, for decals
    fine = False  # small things get a thin line
    ORDER = 1

    def _add(self, P, N, T, colour=None, both=False, UV=None):
        P, N, T = np.asarray(P, F), unit(np.asarray(N, F)), np.asarray(T, int)
        g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        keep = np.linalg.norm(g, axis=1) > 1e-10
        T, g = T[keep], g[keep]
        wrong = (g * N[T].sum(1)).sum(1) < 0
        T[wrong] = T[wrong][:, ::-1]
        UV = np.zeros((len(P), 2), F) if UV is None else np.asarray(UV, F)
        c = hexrgb(INK.get(colour, colour) if colour else self.colour)
        self._put(P, N, UV, c, T)
        if both:
            m = V(-1, 1, 1)
            self._put(P * m, N * m, UV, c, T[:, ::-1])
        return self

    def _place(self, P, N, c, rot):
        R = np.eye(3, dtype=F) if rot is None else rot
        return np.asarray(P, F) @ R.T + np.asarray(c, F), np.asarray(N, F) @ R.T

    @staticmethod
    def _weave(rows, n, closed=True):
        T = []
        for i in range(rows - 1):
            for j in range(n if closed else n - 1):
                a, b = i * n + j, i * n + (j + 1) % n
                T += [[a, b, b + n], [a, b + n, a + n]]
        return T

    # ------------------------------------------------------------ boxes
    def block(self, c, half, r=0.02, rot=None, both=False, colour=None, seg=2, taper=(1, 1)):
        """A box with every edge round; taper narrows its top (x, z)."""
        w, h, d = half
        r = min(r, w * 0.98, h * 0.98, d * 0.98)
        P, N, rows = [], [], []
        for s, turns in ((-1, range(-seg, 1)), (1, range(0, seg + 1))):
            for i in turns:
                a = math.pi / 2 * i / seg
                k = math.cos(a)
                o, q = _rounded(w - r + r * max(k, 1e-3), d - r + r * max(k, 1e-3), r * max(k, 1e-3), seg)
                y = s * (h - r) + r * math.sin(a)
                t = (y + h) / (2 * h)
                P.append(np.column_stack([o[:, 0] * (1 + (taper[0] - 1) * t), np.full(len(o), y), o[:, 1] * (1 + (taper[1] - 1) * t)]))
                N.append(np.column_stack([q[:, 0] * k, np.full(len(o), math.sin(a)), q[:, 1] * k]))
        n = len(P[0])
        T = self._weave(len(P), n)
        P, N = np.vstack(P), np.vstack(N)
        for row, s in ((0, -1), (len(P) // n - 1, 1)):
            b = len(P)
            P = np.vstack([P, P[row * n : row * n + n], P[row * n : row * n + n].mean(0)])
            N = np.vstack([N, np.tile([0, s, 0], (n + 1, 1))])
            T += [[b + n, b + j, b + (j + 1) % n] for j in range(n)]
        P, N = self._place(P, N, c, rot)
        return self._add(P, N, T, colour, both)

    def tub(self, rows, colour=None, both=False, rot=None, at=(0, 0, 0), seg=3, caps=True):
        """Round-cornered rectangles stacked up: [y, half width, half depth, corner], for hoppers, hulls and feet."""
        P, N, T = [], [], []
        for (y0, w0, d0, r0), (y1, w1, d1, r1) in zip(rows, rows[1:]):
            b = sum(len(p) for p in P)
            (a, q), (e, _) = _rounded(w0, d0, r0, seg), _rounded(w1, d1, r1, seg)
            lean = ((w0 - w1) + (d0 - d1)) / 2
            nn = np.column_stack([q[:, 0] * (y1 - y0), np.full(len(q), lean), q[:, 1] * (y1 - y0)])
            if abs(y1 - y0) < 1e-6:
                nn = np.tile([0, 1 if lean > 0 else -1, 0], (len(q), 1))
            P += [np.column_stack([a[:, 0], np.full(len(a), y0), a[:, 1]]), np.column_stack([e[:, 0], np.full(len(a), y1), e[:, 1]])]
            N += [nn, nn]
            T += [[b + i for i in t] for t in self._weave(2, len(a))]
        if caps:
            for (y, w, d, r), s in ((rows[0], -1), (rows[-1], 1)):
                b = sum(len(p) for p in P)
                a, _ = _rounded(w, d, r, seg)
                P.append(np.vstack([np.column_stack([a[:, 0], np.full(len(a), y), a[:, 1]]), [[0, y, 0]]]))
                N.append(np.tile([0, s, 0], (len(a) + 1, 1)))
                T += [[b + len(a), b + j, b + (j + 1) % len(a)] for j in range(len(a))]
        P, N = self._place(np.vstack(P), np.vstack(N), at, rot)
        return self._add(P, N, T, colour, both)

    def rim(self, c, half, wide, r=0.05, rot=None, both=False, colour=None, seg=4, edge=0.008):
        """A window frame, facing +z: half is [w, h, depth], wide is how broad the frame is."""
        w, h, d = half
        o, q = _rounded(w, h, r, seg)
        i, _ = _rounded(w - wide, h - wide, max(r - wide, 0.004), seg)
        n = len(o)
        rows = [(o, -d, q, 0), (o, d - edge, q, 0), (o, d - edge, q, 0.8), (o - q * edge, d, q, 0.8), (o - q * edge, d, q, 9), (i + q * edge, d, q, 9), (i + q * edge, d, -q, 0.8), (i, d - edge, -q, 0.8), (i, d - edge, -q, 0), (i, -d, -q, 0)]
        P = np.vstack([np.column_stack([a, np.full(n, z)]) for a, z, _, _ in rows])
        N = np.vstack([np.column_stack([b * (0 if k == 9 else 1), np.full(n, 1 if k == 9 else k)]) for _, _, b, k in rows])
        T = [[b * n + x for x in t] for b in range(0, len(rows), 2) for t in self._weave(2, n)]
        P, N = self._place(P, N, c, rot)
        return self._add(P, N, T, colour, both)

    # ------------------------------------------------------------ round things
    def lathe(self, prof, at=(0, 0, 0), axis=(0, 1, 0), sides=20, both=False, colour=None, span=None, hint=(0, 0, 1), soft=38):
        """A profile [[radius, height], ...] from the bottom up, turned round an axis. span: only from one angle to
        another, in degrees from the hint."""
        p = np.asarray(prof, float)
        s = np.diff(p, axis=0)
        s = s[np.linalg.norm(s, axis=1) > 1e-7]
        keep = [0] + [i + 1 for i, e in enumerate(np.diff(p, axis=0)) if np.linalg.norm(e) > 1e-7]
        p = p[keep]
        n2 = np.column_stack([s[:, 1], -s[:, 0]]) / np.linalg.norm(s, axis=1)[:, None]
        M = frame(axis, hint)
        a = np.arange(sides) / sides * math.tau if span is None else np.radians(np.linspace(span[0], span[1], sides))
        d = np.sin(a)[:, None] * M[:, 0] + np.cos(a)[:, None] * M[:, 2]
        P, N, T = [], [], []
        k = math.cos(math.radians(soft))
        for i in range(len(s)):
            b = i * 2 * sides
            for j, near in ((i, i - 1), (i + 1, i + 1)):
                m = n2[i]
                if 0 <= near < len(s) and n2[near] @ n2[i] > k:
                    m = n2[i] + n2[near]
                P.append(d * p[j, 0] + M[:, 1] * p[j, 1] + np.asarray(at, F))
                N.append(d * m[0] + M[:, 1] * m[1])
            T += [[b + x for x in t] for t in self._weave(2, sides, span is None)]
        return self._add(np.vstack(P), np.vstack(N), T, colour, both)

    def bar(self, a, b, r, edge=0.004, sides=16, both=False, colour=None, rb=None):
        """A drum from a to b with both edges taken off; rb makes a cone of it."""
        a, b = np.asarray(a, F), np.asarray(b, F)
        L = float(np.linalg.norm(b - a))
        q = r if rb is None else rb
        ax = unit(b - a)
        e = min(edge, L * 0.45, r * 0.9, max(q, 1e-3) * 0.9)
        return self.lathe([[0, 0], [r - e, 0], [r, e], [q, L - e], [q - e, L], [0, L]], a, ax, sides, both, colour, hint=(0, 0, 1) if abs(ax[2]) < 0.9 else (0, 1, 0))

    def hoop(self, c, axis, R, r, sides=24, seg=8, both=False, colour=None, flat=1.0):
        """A ring; flat > 1 makes a taller band of it."""
        g = np.linspace(0, math.tau, seg + 1) - math.pi / 2
        return self.lathe(np.column_stack([R + r * np.cos(g), r * flat * np.sin(g)]), c, axis, sides, both, colour, soft=80, hint=(0, 0, 1) if abs(unit(axis)[2]) < 0.9 else (0, 1, 0))

    def ball(self, c, r, sides=16, rows=8, both=False, colour=None, squash=1.0, axis=(0, 1, 0)):
        g = np.linspace(-math.pi / 2, math.pi / 2, rows + 1)
        return self.lathe(np.column_stack([np.maximum(np.cos(g), 0) * r, np.sin(g) * r * squash]), c, axis, sides, both, colour, soft=80, hint=(0, 0, 1) if abs(unit(axis)[2]) < 0.9 else (0, 1, 0))

    def bolts(self, places, way, r=0.012, out=0.01, both=False, colour=None, sides=8):
        way = unit(way)
        for p in places:
            self.lathe([[r, -out], [r, out * 0.5], [r * 0.6, out], [0, out]], p, way, sides, both, colour, hint=(0, 0, 1) if abs(way[2]) < 0.9 else (0, 1, 0))
        return self

    # ------------------------------------------------------------ along a path
    def sweep(self, rows, section=None, side=(0, 0, 1), sides=10, both=False, colour=None, curve=True, seg=5, caps=True, twist=0.0):
        """Rows of [x, y, z, across, deep] (or one radius): across is measured along `side`. section: corners from -1
        to 1 for something with flat faces, or nothing for something round."""
        R = np.asarray(rows, float)
        if R.shape[1] == 4:
            R = np.column_stack([R, R[:, 3]])
        R = spline(R, seg) if curve and len(R) > 2 else R.astype(F)
        t = unit(np.gradient(R[:, :3], axis=0))
        s = np.asarray(side, F) - t * (t @ np.asarray(side, F))[:, None]
        s = unit(s)
        u = np.cross(t, s)
        if section is None:
            g = np.arange(sides) / sides * math.tau
            faces = [(np.column_stack([np.cos(g), np.sin(g)]), np.column_stack([np.cos(g), np.sin(g)]), True)]
        else:
            q = np.asarray(section, float)
            faces = []
            for a, b in zip(q, np.roll(q, -1, 0)):
                m = np.array([b[1] - a[1], a[0] - b[0]])
                faces.append((np.array([a, b]), np.array([m, m]), False))
        P, N, T = [], [], []
        for q, m, closed in faces:
            b = sum(len(x) for x in P)
            for i in range(len(R)):
                w = twist * i / (len(R) - 1)
                cw, sw = math.cos(w), math.sin(w)
                S, U = s[i] * cw + u[i] * sw, u[i] * cw - s[i] * sw
                P.append(R[i, :3] + S * (q[:, :1] * R[i, 3]) + U * (q[:, 1:] * R[i, 4]))
                N.append(S * (m[:, :1] / max(R[i, 3], 1e-4)) + U * (m[:, 1:] / max(R[i, 4], 1e-4)))
            T += [[b + x for x in v] for v in self._weave(len(R), len(q), closed)]
        if caps:
            q = faces[0][0] if section is None else np.asarray(section, float)
            for i, z in ((0, -1), (len(R) - 1, 1)):
                b = sum(len(x) for x in P)
                P.append(np.vstack([R[i, :3] + s[i] * (q[:, :1] * R[i, 3]) + u[i] * (q[:, 1:] * R[i, 4]), R[i : i + 1, :3]]))
                N.append(np.tile(t[i] * z, (len(q) + 1, 1)))
                T += [[b + len(q), b + j, b + (j + 1) % len(q)] for j in range(len(q))]
        return self._add(np.vstack(P), np.vstack(N), T, colour, both)

    def pipe(self, pts, r, sides=8, both=False, colour=None, curve=True, seg=6):
        p = np.asarray(pts, float)
        return self.sweep(np.column_stack([p, np.full(len(p), r)]), None, (0.13, 0.31, 0.94), sides, both, colour, curve, seg)

    def blade(self, pts, c=(0, 0, 0), thick=0.01, edge=0.02, rot=None, both=False, colour=None):
        """A flat outline (counter-clockwise, x and y) that comes to an edge all round."""
        p = np.asarray(pts, float)
        a, b = p - np.roll(p, 1, 0), np.roll(p, -1, 0) - p
        q = np.column_stack([a[:, 1], -a[:, 0]]) / np.linalg.norm(a, axis=1)[:, None] + np.column_stack([b[:, 1], -b[:, 0]]) / np.linalg.norm(b, axis=1)[:, None]
        q /= np.linalg.norm(q, axis=1)[:, None]
        i, n, m = p - q * edge, len(p), p.mean(0)
        P, N, T = [], [], []
        for z in (1, -1):
            k = sum(len(x) for x in P)
            for pp, d, nn in ((p, thick * 0.12, None), (i, thick, None), (i, thick, 1), (m[None], thick, 1)):
                P.append(np.column_stack([pp, np.full(len(pp), d * z)]))
                N.append(np.tile([0, 0, z], (len(pp), 1)) if nn else np.column_stack([q * thick, np.full(n, edge * z)]))
            T += [[k + x for x in t] for t in self._weave(2, n)] + [[k + 3 * n, k + 2 * n + j, k + 2 * n + (j + 1) % n] for j in range(n)]
        P, N = self._place(np.vstack(P), np.vstack(N), c, rot)
        return self._add(P, N, T, colour, both)

    # ------------------------------------------------------------ pictures from the atlas
    def paper(self, c, wide, high, rot=None, both=False, flip=False):
        """A flat sticker, facing +z before it is turned."""
        P = np.array([[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]], float) * [wide / 2, high / 2, 1]
        uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
        P, N = self._place(P, np.tile([0, 0, 1], (4, 1)), c, rot)
        self._add(P, N, [[0, 1, 2], [0, 2, 3]], None, False, uv)
        if both:
            m = V(-1, 1, 1)
            self._add(P * m, N * m, [[0, 2, 1], [0, 3, 2]], None, False, [[1 - a, b] for a, b in uv])
        return self

    def band(self, at, axis, R, high, times=6, sides=4, span=(0, 360), hint=(0, 0, 1)):
        """The picture `times` times round a drum."""
        M = frame(axis, hint)
        step = math.radians(span[1] - span[0]) / times
        for k in range(times):
            a = math.radians(span[0]) + step * (k + np.linspace(0, 1, sides + 1))
            d = np.sin(a)[:, None] * M[:, 0] + np.cos(a)[:, None] * M[:, 2]
            P = np.vstack([np.asarray(at, F) + d * R - M[:, 1] * high / 2, np.asarray(at, F) + d * R + M[:, 1] * high / 2])
            u = np.linspace(0, 1, sides + 1)
            T = [t for j in range(sides) for t in ([j, j + 1, j + sides + 2], [j, j + sides + 2, j + sides + 1])]
            self._add(P, np.vstack([d, d]), T, None, False, np.vstack([np.column_stack([u, u * 0]), np.column_stack([u, u * 0 + 1])]))
        return self


class Thing(Bench):
    """One asset: its parts, the joints that move, and what a page has to know about it."""

    def __init__(self, id, name, group, cell=0.008, **info):
        super().__init__(None, INK, cell)
        self.id, self.bones, self.move = id, ['base'], {}
        self.info = dict(title=name, group=group, **info)

    def joint(self, name, at, axis, kind, up='base', **k):
        """kind: spin (rate in turns a second), swing (degrees there and back, every so many seconds), open (degrees,
        or metres with slide=True), roll (metres along x, turning as it goes)."""
        self.bones.append(name)
        self.move[name] = dict(at=[round(float(v), 4) for v in at], axis=[round(float(v), 4) for v in unit(axis)], kind=kind, up=up, **k)
        return name

    def tray(self, name, mat, colour='white', bone='base', fine=False, cell=None):
        s = Solid(name, mat, self.k.get(colour, colour), rigid(bone))
        s.fine, s.cell = fine, cell
        self.parts.append(s)
        return s

    def paint(self, name, colour, bone='base', fine=False):
        return self.tray(name, 'paint', colour, bone, fine)

    def metal(self, name, colour='grey', bone='base', fine=False):
        return self.tray(name, 'metal', colour, bone, fine)

    def light(self, name, colour='yellow', bone='base', fine=True):
        return self.tray(name, 'light', colour, bone, fine)

    def sticker(self, name, cell, bone='base', mat='decal'):
        return self.tray(name, mat, 'white', bone, True, cell)

    def carve(self, name, mat, colour, tris, *shapes, bone='base', facets=None, cell=None, soft=0.0, stretch=(1, 1, 1), both=False, fine=False):
        """A sculpted part, for whatever is not machined."""
        p = self.part(name, mat, colour, tris, bone, *shapes, cell=cell, facets=facets, stretch=stretch, both=both, soft=soft)
        p.fine = fine
        return p

    # ------------------------------------------------------------ what the suit and everything round it have in common
    def horns(self, at, size, bone='base', lift=0.0, colour='white', tip='red', side=(0, 0, 1), both=True, sides=10):
        """The horns of the helmet: out, then up, with red tips."""
        at = np.asarray(at, float)
        rows = np.array([[0, 0, 0, 0.17], [0.3, -0.02, 0, 0.17], [0.62, 0.06, 0, 0.145], [0.86, 0.27, 0, 0.11], [0.95, 0.55, 0, 0.07], [0.93, 0.8, 0, 0.008]]) * size
        rows[:, 1] += np.linspace(0, lift, 6)
        rows[:, :3] += at
        S = spline(rows, 5)
        k = int(len(S) * 0.66)
        self.paint('horns', colour, bone).sweep(S[: k + 1], side=side, sides=sides, curve=False, both=both)
        self.paint('horn tips', tip, bone).sweep(np.column_stack([S[k:, :3], S[k:, 3] * 1.05]), side=side, sides=sides, curve=False, both=both)
        self.paint('horn cuffs', 'orange', bone).sweep(np.column_stack([S[1:4, :3], S[1:4, 3] * 1.1]), side=side, sides=sides, curve=False, both=both)
        return self

    def lamp(self, c, way, r, colour='yellow', bone='base', both=False, ring='dark', deep=0.5):
        """A round lamp in a ring, like the two on the helmet."""
        way = unit(way)
        c = np.asarray(c, F)
        h = (0, 0, 1) if abs(way[2]) < 0.9 else (0, 1, 0)
        self.metal('lamp rings', ring, bone, True).lathe([[r * 1.12, -r * deep], [r * 1.28, r * 0.12], [r * 1.24, r * 0.28], [r * 1.0, r * 0.28], [r * 0.98, 0]], c, way, 18, both, hint=h)
        self.light('lamps', colour, bone).lathe([[r, 0.02 * r], [r * 0.82, r * 0.26], [r * 0.45, r * 0.4], [0, r * 0.44]], c, way, 16, both, hint=h, soft=80)
        return self

    def dial(self, c, way, r, bone='base', face='steel', both=False):
        way = unit(way)
        h = (0, 0, 1) if abs(way[2]) < 0.9 else (0, 1, 0)
        M = frame(way, h)
        c = np.asarray(c, F)
        self.metal('dial rings', 'dark', bone, True).lathe([[r * 1.2, -r * 0.4], [r * 1.2, r * 0.22], [r * 0.94, r * 0.22], [r * 0.94, 0]], c, way, 16, both, hint=h)
        self.paint('dial faces', face, bone, True).lathe([[r, 0.0], [r, r * 0.06], [0, r * 0.06]], c, way, 14, both, hint=h)
        q = unit(M[:, 0] * 0.6 + M[:, 2] * 0.8)
        self.paint('dial hands', 'red', bone, True).bar(c + way * r * 0.12 - q * r * 0.1, c + way * r * 0.12 + q * r * 0.78, r * 0.09, 0.0005, 5, both)
        return self

    def boot(self, c, size, yaw=0, both=False, bone='base', colour='grey', sole='dark grey'):
        """A foot for a machine, in the shape of his boots: ribbed toe, thick sole."""
        R = turn(0, yaw, 0)
        c = np.asarray(c, F)
        s = size
        self.metal('foot soles', sole, bone).tub([[0, 0.47 * s, 0.74 * s, 0.4 * s], [0.13 * s, 0.47 * s, 0.74 * s, 0.4 * s], [0.17 * s, 0.43 * s, 0.7 * s, 0.38 * s]], rot=R, at=c, both=both)
        rows = [[0, 0.17, 0.56, 0.4, 0.17], [0, 0.3, 0.4, 0.4, 0.2], [0, 0.42, 0.16, 0.39, 0.28], [0, 0.54, -0.1, 0.36, 0.36], [0, 0.56, -0.36, 0.33, 0.36]]
        S = spline(np.array(rows) * s, 4)
        n = len(S)
        S[:, 3:] *= (1 + 0.075 * np.cos(np.arange(n) * math.pi))[:, None]
        P = S.copy()
        P[:, :3] = S[:, :3] @ R.T + c
        self.metal('feet', colour, bone).sweep(P, side=R @ V(1, 0, 0), sides=12, curve=False, both=both)
        return self

    def hazard(self, c, wide, high, rot=None, both=False, bone='base'):
        k = wide / high  # the stripes keep their slant whatever the size of the tape
        self.sticker('hazard stripes', 'hazard' if k > 5.6 else 'hazard4' if k > 2.8 else 'hazard2', bone).paper(c, wide, high, rot, both)
        return self

    def rock(self, name, tris, *shapes, facets=140, colour='rock', cell=0.02, bumps=0.06, seed=1, stretch=(1, 1, 1), mat='rock', foot=True, bone='base'):
        """Stone, cut in flat faces."""
        from engine import fbm, slab

        p = self.carve(name, mat, colour, tris, *shapes, bone=bone, facets=facets, cell=cell, soft=0.12, stretch=stretch)
        if bumps:
            p.bump(lambda P: fbm(P, bumps * 6, seed, 3) * bumps)
        if foot:
            p.cut(slab(1, -9, 0.0))
        return p
