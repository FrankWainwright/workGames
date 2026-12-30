# Machines with joints. A Machine is a Thing of ../dwarves/solid.py whose bones turn about real pivots:
#
#   hinge(name, at, axis, lo, hi, up)   degrees about a pin                 slide(name, at, axis, lo, hi, up)   metres along a rail
#   spin(name, at, axis, rate, up)      wheels, fans, drums                 leg(name, hip, knee, ankle, up)     four joints that a walk can drive
#   piston(a_bone, a, b_bone, b, r)     a ram between two eyes: barrel and rod follow by themselves
#   rope(a_bone, a, b_bone, b, r)       a line that is always tight
#
# Everything is modelled at rest, which is 0 for every joint, in metres, y up, front towards +z, left at +x.
# A ram has to be possible: over the whole travel of its joint the rod may neither leave the barrel nor hit its end.
# fit() works that out and refuses the machine if it is not so.
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dwarves'))
import solid  # noqa: E402
from engine import F, V, frame, rigid, spline, turn, unit  # noqa: E402,F401
from solid import Solid, Thing  # noqa: E402

solid.INK.update({
    'coal': '#2c3040', 'azure deep': '#1c6fb0',
    'cobalt': '#2350d6', 'deep cobalt': '#16308f', 'copper': '#e0762c', 'dark copper': '#a84a1c', 'brass': '#f0b43c', 'cream': '#f6ecd2', 'dark cream': '#d8c79c', 'slate blue': '#46506a', 'skin': '#c98256', 'glove': '#8d5b34',
    'bottle': '#1f7a57', 'dark bottle': '#14513c', 'mint': '#9fdcbc', 'hull red': '#c8322a', 'dark red': '#7d1c22', 'rust': '#b4572a', 'teal': '#12908f', 'dark teal': '#0b5a62', 'sand': '#e3c58c', 'mustard': '#ffbe1a', 'dark mustard': '#d98a12',
    'coral': '#f2644b', 'lilac': '#b7a9dc', 'plum': '#5d3a78', 'ice': '#cfeaf5', 'iron': '#666a77', 'dark iron': '#383b47', 'pale steel': '#c3ccd6', 'bark': '#6b4a33', 'timber': '#c08a4e', 'moss': '#6f8f3a', 'signal': '#ff5a1f', 'glow': '#ffd76a', 'ember': '#ff7a2a', 'azure': '#58c9f2',
})
X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)


def _ears(p):
    """Triangles that fill a flat outline (counter-clockwise), also one with dents."""
    idx, out = list(range(len(p))), []
    cross = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    while len(idx) > 3:
        for i in range(len(idx)):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % len(idx)]
            if cross(p[a], p[b], p[c]) <= 1e-12:
                continue
            if any(cross(p[a], p[b], p[q]) >= -1e-12 and cross(p[b], p[c], p[q]) >= -1e-12 and cross(p[c], p[a], p[q]) >= -1e-12 for q in idx if q not in (a, b, c)):
                continue
            out.append([a, b, c])
            idx.pop(i)
            break
        else:
            idx.pop()  # nothing fits any more: the outline crosses itself
    return out + [idx]


class Crisp(Solid):
    """Solid, and three cheap shapes with hard edges, for things so big that nobody sees whether a corner is round."""

    def _flat(self, polys, colour=None, both=False):
        """Flat faces, each a list of corners; they are turned outwards from `mid` by whoever calls."""
        P, N, T = [], [], []
        for q, n in polys:
            b = len(P)
            P += list(q)
            N += [n] * len(q)
            T += [[b, b + i, b + i + 1] for i in range(1, len(q) - 1)]
        return self._add(np.array(P), np.array(N), T, colour, both)

    def cube(self, c, half, rot=None, both=False, colour=None):
        c, R, h = np.asarray(c, F), np.eye(3) if rot is None else rot, np.asarray(half, F)
        polys = []
        for a in range(3):
            for s in (1, -1):
                n = np.zeros(3)
                n[a] = s
                u, v = np.roll([1, 0, 0], a + 1), np.roll([1, 0, 0], a + 2)
                q = [n * h + (u * i + v * j) * h for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
                polys.append(([c + R @ k for k in q], R @ n))
        return self._flat(polys, colour, both)

    def slab(self, outline, lo, hi, axis='x', edge=0.0, both=False, colour=None, at=(0, 0, 0), rot=None, frame=None):
        """An outline pulled out from lo to hi. axis x: outline is (z, y); y: (x, z); z: (x, y). Dents are fine.
        frame: three columns of your own instead, for (first, second, out)."""
        p = np.asarray(outline, float)
        if np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]) < 0:
            p = p[::-1]
        M = frame if frame is not None else np.array({'x': [[0, 0, 1], [0, 1, 0], [1, 0, 0]], 'y': [[1, 0, 0], [0, 0, 1], [0, 1, 0]], 'z': [[1, 0, 0], [0, 1, 0], [0, 0, 1]]}[axis], float).T
        R, at = np.eye(3) if rot is None else rot, np.asarray(at, F)
        put = lambda q, z: np.column_stack([q, np.full(len(q), z)]) @ M.T @ R.T + at
        way = lambda n: R @ (M @ np.asarray(n, float))
        d = np.roll(p, -1, 0) - p
        d /= np.linalg.norm(d, axis=1)[:, None]
        n = np.column_stack([d[:, 1], -d[:, 0]])
        m = n + np.roll(n, 1, 0)
        m /= np.maximum((m * n).sum(1), 0.25)[:, None]
        i = p - m * edge
        tris = _ears(i)
        for z, s in ((hi, 1), (lo, -1)):
            self._add(put(i, z), np.tile(way([0, 0, s]), (len(i), 1)), tris, colour, both)
        polys, a, b = [], put(p, lo + edge), put(p, hi - edge)
        ia, ib = put(i, lo), put(i, hi)
        for k in range(len(p)):
            j = (k + 1) % len(p)
            polys.append(([a[k], a[j], b[j], b[k]], way([*n[k], 0])))
            if edge:
                polys.append(([ia[k], ia[j], a[j], a[k]], way([*n[k], -1])))
                polys.append(([b[k], b[j], ib[j], ib[k]], way([*n[k], 1])))
        return self._flat(polys, colour, both)

    def arm(self, a, b, side, outline, wide, edge=0.0, both=False, colour=None):
        """A plate from joint to joint: outline is [metres from a towards b, metres above that line]; wide is its half width."""
        a, b, side = np.asarray(a, float), np.asarray(b, float), unit(np.asarray(side, float))
        way = unit(b - a)
        up = np.cross(way, side)
        up = up if up[1] >= 0 or abs(up[1]) < 0.2 and up[2] > 0 else -up
        out = np.cross(way, up)
        return self.slab(outline, -wide, wide, edge=edge, both=both, colour=colour, at=a, frame=np.column_stack([way, up, out]))

    def loft(self, rings, caps=True, both=False, colour=None, closed=True):
        """Rings of as many corners each, one after the other, joined by flat faces: hulls."""
        rings = [np.asarray(r, float) for r in rings]
        mids = [r.mean(0) for r in rings]
        polys = []
        n = len(rings[0])
        for r, s, m0, m1 in zip(rings, rings[1:], mids, mids[1:]):
            for k in range(n if closed else n - 1):
                q = [r[k], r[(k + 1) % n], s[(k + 1) % n], s[k]]
                for t in ([q[0], q[1], q[2]], [q[0], q[2], q[3]]):
                    g = np.cross(t[1] - t[0], t[2] - t[0])
                    L = np.linalg.norm(g)
                    if L < 1e-9:
                        continue
                    if g @ (np.mean(t, 0) - (m0 + m1) / 2) < 0:
                        g = -g
                    polys.append((t, g / L))
        if caps:
            for r, m, o in ((rings[0], mids[0], mids[1]), (rings[-1], mids[-1], mids[-2])):
                w = unit(m - o)
                polys += [([m, r[k], r[(k + 1) % n]], w) for k in range(n)]
        return self._flat(polys, colour, both)

    def hull(self, rows, caps=True, colour=None):
        """A ship: rows of (z, [[x, y], ...]) with the right half of each rib from the keel up; the left is its mirror."""
        rings = []
        for z, rib in rows:
            r = np.asarray(rib, float)
            full = np.vstack([r, (r * [-1, 1])[::-1]])
            rings.append(np.column_stack([full, np.full(len(full), z)]))
        return self.loft(rings, caps, colour=colour)

    def greeble(self, c, u, v, n, high, seed=1, size=(0.1, 0.35), both=False, fill=1.0):
        """Boxes, ducts and hatches strewn over a rectangle: c its middle, u and v from there to its edges, high how far they stand out."""
        rng = np.random.default_rng(seed)
        c, u, v = (np.asarray(k, float) for k in (c, u, v))
        U, W, L = unit(u), unit(v), (np.linalg.norm(u), np.linalg.norm(v))
        N = np.cross(U, W)
        for _ in range(n):
            a, b = rng.uniform(*size, 2) * min(L)
            if rng.random() < 0.4:
                a *= 2.2
            x, y = rng.uniform(-1, 1, 2) * (np.maximum(L - np.array([a, b]), 0)) * fill
            h = high * rng.uniform(0.25, 1)
            self.cube(c + U * x + W * y + N * h / 2, (a, b, h / 2), np.column_stack([U, W, N]), both)
        return self


def about(axis, deg):
    a, r = unit(np.asarray(axis, F)), math.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + math.sin(r) * K + (1 - math.cos(r)) * K @ K


class Machine(Thing):
    def __init__(self, id, name, tall, cell=0.02, **info):
        super().__init__(id, name, info.pop('group', 'machine'), cell, **info)
        self.info['tall'] = tall  # how much of a giant it is: picks the thickness of its lines and how far the shadows in its corners reach
        self.rams, self.lines, self.legs, self.seats, self.fires, self.steps, self.belts = [], [], [], [], [], [], []
        self.fences, self.ramps = [], []  # railings, built last (fence), and flights of stairs

    def tray(self, name, mat, colour='white', bone='base', fine=False, cell=None):
        s = Crisp(name, mat, self.k.get(colour, colour), rigid(bone))
        s.fine, s.cell = fine, cell
        self.parts.append(s)
        return s

    # ------------------------------------------------------------ joints
    def hinge(self, name, at, axis, lo, hi, up='base', **k):
        assert lo <= 0 <= hi, name
        return self.joint(name, at, axis, 'hinge', up, lo=lo, hi=hi, **k)

    def slide(self, name, at, axis, lo, hi, up='base', **k):
        assert lo <= 0 <= hi, name
        return self.joint(name, at, axis, 'slide', up, lo=lo, hi=hi, **k)

    def spin(self, name, at, axis, rate, up='base', **k):
        return self.joint(name, at, axis, 'spin', up, rate=rate, **k)

    def load(self, name, at, good, up='base', heap=False, grows=False):
        """What a machine carries, which the game shows only while it does. heap: it sinks as it gets less; at: the middle of its floor.
        grows: it gets longer along z, out of `at`."""
        return self.joint(name, at, Y, 'load', up, lo=0, hi=1, good=good, **({'heap': True} if heap else {}), **({'grows': True} if grows else {}))

    def leg(self, name, hip, knee, ankle, up='base', yaw=(-35, 35), thigh=(-45, 45), shin=(-60, 60), sole=0.0, phase=0.0, pivot=None):
        """yaw about an upright pin, thigh and shin about level pins across the leg, and a foot that stays flat.
        sole: how far the ground is below the ankle. phase: when in a stride it steps, 0 to 1."""
        hip, knee, ankle = (np.asarray(p, float) for p in (hip, knee, ankle))
        pivot = hip if pivot is None else np.asarray(pivot, float)
        out = unit(V(ankle[0] - pivot[0], 0, ankle[2] - pivot[2]))
        across = unit(np.cross(Y, out))
        a = self.hinge(name + ' yaw', pivot, Y, *yaw, up)
        b = self.hinge(name + ' thigh', hip, across, *thigh, a)
        c = self.hinge(name + ' shin', knee, across, *shin, b)
        d = self.joint(name + ' foot', ankle, Y, 'ball', c)
        self.legs.append(dict(name=name, hip=self._r(hip), knee=self._r(knee), ankle=self._r(ankle), pivot=self._r(pivot), sole=sole, phase=phase))
        return a, b, c, d, out, across

    @staticmethod
    def _r(p):
        return [round(float(v), 4) for v in p]

    def seat(self, name, at, bone='base'):
        """Where somebody stands when they are put aboard."""
        self.seats.append(dict(name=name, at=self._r(at), bone=bone))

    def fire(self, at, way, r, bone='base', colour='azure', long=6.0):
        """An engine that burns: the game draws the flame."""
        self.fires.append(dict(at=self._r(at), way=self._r(unit(np.asarray(way, F))), r=r, long=long, bone=bone, colour=self.k.get(colour, colour)))

    # ------------------------------------------------------------ where things get to
    def matrix(self, bone, turned):
        """The joint matrices for the angles in `turned`; the rest are at rest."""
        M = np.eye(4)
        while bone != 'base':
            j = self.move[bone]
            A = np.eye(4)
            q = turned.get(bone, 0)
            if j['kind'] == 'slide':
                A[:3, 3] = np.array(j['axis']) * q
            elif j['kind'] == 'hinge':
                R = about(j['axis'], q)
                A[:3, :3], A[:3, 3] = R, np.array(j['at']) - R @ np.array(j['at'])
            M = A @ M
            bone = j['up']
        return M

    def _chain(self, bone):
        out = []
        while bone != 'base':
            out.append(bone)
            bone = self.move[bone]['up']
        return out

    def reach(self, a_bone, a, b_bone, b):
        """The shortest and the longest distance between two eyes, over every joint between them."""
        A, B = self._chain(a_bone), self._chain(b_bone)
        js = [j for j in set(A) ^ set(B) if self.move[j]['kind'] in ('hinge', 'slide')]
        grid = [np.linspace(self.move[j]['lo'], self.move[j]['hi'], 25 if len(js) == 1 else 7) for j in js]
        d = []
        for q in np.stack(np.meshgrid(*grid), -1).reshape(-1, len(js)) if js else [[]]:
            t = dict(zip(js, q))
            p = self.matrix(a_bone, t) @ [*a, 1] - self.matrix(b_bone, t) @ [*b, 1]
            d.append(float(np.linalg.norm(p)))
        return min(d), max(d)

    # ------------------------------------------------------------ rams and lines
    def piston(self, a_bone, a, b_bone, b, r, colour='dark iron', rod='pale steel', eyes=True, sides=12, both=False, near=None):
        """The barrel sits on a, the rod on b. near: the pin of the joint it works; the rod's eye is moved towards that
        until a ram of this length is possible."""
        if near is not None:
            n, b0 = np.asarray(near, float), np.asarray(b, float)
            for k in np.linspace(1, 0.1, 37):
                b = n + (b0 - n) * k
                lo, hi = self.reach(a_bone, np.asarray(a, float), b_bone, b)
                if hi < 2 * lo - 2.4 * r - max(0, lo * 0.06 - r * 1.2) - 0.01 * lo:
                    break
        if both:
            m = V(-1, 1, 1)
            self.piston(a_bone, np.asarray(a) * m, b_bone, np.asarray(b) * m, r, colour, rod, eyes, sides)
        a, b = np.asarray(a, float), np.asarray(b, float)
        lo, hi = self.reach(a_bone, a, b_bone, b)
        keep = max(r * 1.2, lo * 0.06)  # rod that always stays inside
        barrel = lo - r * 0.9
        if hi - barrel + keep > lo - r * 0.5:
            raise ValueError(f'{self.id}: the ram from {a_bone} to {b_bone} runs from {lo:.2f} to {hi:.2f} m; it cannot be longer than {2 * lo - 2.4 * r:.2f}')
        n = len(self.rams)
        A, B = f'ram{n} barrel', f'ram{n} rod'
        self.joint(A, a, unit(b - a), 'ram', a_bone, to=B)
        self.joint(B, b, unit(a - b), 'ram', b_bone, to=A)
        way = unit(b - a)
        side = X if abs(way @ X) < 0.75 else Z
        self.metal('ram barrels', colour, A).lathe([[0, r * 0.5], [r * 0.7, r * 0.5], [r, r * 0.9], [r, barrel - r * 0.7], [r * 1.16, barrel - r * 0.6], [r * 1.16, barrel - r * 0.06], [r * 1.05, barrel], [0, barrel]], a, way, sides, hint=side)
        self.metal('ram rods', rod, B).bar(b, b - way * (lo - r * 0.55), r * 0.58, 0, sides)
        if eyes:
            self.metal('ram eyes', 'iron', A).bar(a - side * r * 0.95, a + side * r * 0.95, r * 0.95, r * 0.12, sides)
            self.metal('ram eyes', 'iron', B).bar(b - side * r * 0.95, b + side * r * 0.95, r * 0.95, r * 0.12, sides)
        self.rams.append(dict(a=A, b=B, lo=round(lo, 3), hi=round(hi, 3), barrel=round(barrel, 3), rod=round(lo - r * 0.55, 3)))
        return A, B

    def rope(self, a_bone, a, b_bone, b, r, colour='dark iron', sides=5):
        a, b = np.asarray(a, float), np.asarray(b, float)
        A = f'line{len(self.lines)}'
        self.joint(A, a, unit(b - a), 'line', a_bone, to=b_bone, end=self._r(b))
        self.metal('lines', colour, A).bar(a, b, r, 0, sides)
        self.lines.append(A)
        return A

    # ------------------------------------------------------------ what gives the size away: things a dwarf uses
    def rail(self, pts, high=1.05, bone='base', colour='brass', gap=2.4, r=0.03, closed=False, both=False):
        """A railing with posts along a path at floor height. It is solid in the game. It is only noted down here: fence() builds it
        when the machine is finished, and leaves a gap wherever a ladder or a flight of stairs comes through."""
        p = [np.asarray(q, float) for q in pts] + ([np.asarray(pts[0], float)] if closed else [])
        for a, b in zip(p, p[1:]):
            for m in ([1, -1] if both else [1]):
                self.fences.append(dict(a=a * [m, 1, 1], b=b * [m, 1, 1], high=high, bone=bone, colour=colour, gap=gap, r=r))
        return self

    def fence(self):
        """Builds the railings, with gaps, and writes down what of them is left: [a, b, height, bone] for solid.js."""
        up, box, out, cut = V(0, 1, 0), [[1, 1], [-1, 1], [-1, -1], [1, -1]], [], 0
        doors = []  # a box round every way up: middle of its foot, along, across, half of its width, how far it goes on at both ends
        for l in self.steps:
            f = unit(np.asarray(l['face'], F) * [1, 0, 1])
            doors.append((np.asarray(l['a'], F), np.asarray(l['b'], F), np.cross(up, f), f, l['wide'] / 2 + 0.22, 1.1))
        for l in self.ramps:
            a, b = np.asarray(l[0], F), np.asarray(l[1], F)
            f = unit((b - a) * [1, 0, 1])
            doors.append((a, b, np.cross(up, f), f, l[2] / 2 - 0.1, 0.75))
        for q in self.fences:
            a, b, h, r = q['a'], q['b'], q['high'], q['r']
            L = float(np.linalg.norm(b - a))
            if L < 0.02:
                continue
            n = max(2, int(math.ceil(L / 0.08)) + 1)
            at = np.linspace(0, 1, n)
            P = a + (b - a) * at[:, None]
            free = np.ones(n, bool)
            for lo, hi, side, f, half, on in doors:
                d = P - lo
                run = float((hi - lo) @ f)
                steep = abs(run) < 0.3 * (hi[1] - lo[1])  # a ladder: one place, all the way up
                x, z = d @ side, d @ f
                if steep:
                    t = np.clip(d[:, 1] / max(hi[1] - lo[1], 0.1), 0, 1)
                    hit = (np.abs(x - t * float((hi - lo) @ side)) < half) & (np.abs(z - t * run) < on) & (d[:, 1] > -h - 0.6) & (d[:, 1] < hi[1] - lo[1] + 0.9)
                else:
                    t = np.clip(z / run, 0, 1)
                    y = d[:, 1] - t * (hi[1] - lo[1])
                    hit = (np.abs(x) < half) & (z * np.sign(run) > -on) & (z * np.sign(run) < abs(run) + on) & (y > -h) & (y < 2.1)
                free &= ~hit
            s = self.metal('rails', q['colour'], q['bone'], True)
            way, i = unit(b - a), 0
            cut += int((~free).sum() > 0)
            while i < n:
                if not free[i]:
                    i += 1
                    continue
                j = i
                while j + 1 < n and free[j + 1]:
                    j += 1
                c, d = P[i], P[j]
                l = float(np.linalg.norm(d - c))
                if l > 0.25 or (i == 0 and j == n - 1):
                    for k in (h, h * 0.55):
                        s.sweep([[*(c + up * k), r, r], [*(d + up * k), r, r]], box, np.cross(up, way) if abs(way[1]) < 0.9 else X, curve=False, caps=False)
                    m = max(1, round(l / q['gap']))
                    for k in range(m + 1):
                        o = c + (d - c) * k / m
                        s.sweep([[*o, r, r], [*(o + up * h), r, r]], box, way, curve=False, caps=False)
                    out.append([*[round(float(v), 2) for v in (*c, *d, h)], self.bones.index(q['bone'])])
                i = j + 1
            if not s.P:
                self.parts.remove(s)
        self.fences = out
        return cut

    def ladder(self, a, b, face, wide=0.5, bone='base', colour='brass', step=0.4, both=False):
        """From a up to b; face is the side it is climbed on."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        for m in ([1, -1] if both else [1]):
            self.steps.append(dict(a=self._r(a * [m, 1, 1]), b=self._r(b * [m, 1, 1]), face=self._r(unit(np.asarray(face, float)) * [m, 1, 1]), wide=wide, bone=bone))
        up, s = unit(b - a), self.metal('ladders', colour, bone, True)
        side = unit(np.cross(up, np.asarray(face, float)))
        box = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
        for k in (-1, 1):
            s.sweep([[*(a + side * k * wide / 2), 0.03, 0.03], [*(b + side * k * wide / 2), 0.03, 0.03]], box, side, curve=False, caps=False, both=both)
        n = int(np.linalg.norm(b - a) / step)
        for i in range(1, n):
            q = a + up * i * step
            s.sweep([[*(q - side * wide / 2), 0.02, 0.02], [*(q + side * wide / 2), 0.02, 0.02]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], up, curve=False, caps=False, both=both)
        return self

    def windows(self, c, wide, high, rot=None, bone='base', both=False):
        """A sheet of windows on a big wall: three to every 8 m, a storey is 4 m, each window as high as a dwarf. On something small
        (a cabin) single ones, side by side."""
        R, c = np.eye(3) if rot is None else rot, np.asarray(c, float)
        if wide < 6 or high < 3:
            k = max(1, round(wide / 2.1))
            for i in range(k):
                x = ((i + 0.5) / k - 0.5) * wide
                self.sticker('windows', 'home' if (i * 7 + round(abs(c[2]) * 3)) % 3 else 'home dark', bone, 'lit').paper(c + R @ V(x, 0, 0), min(1.4, wide / k * 0.8), min(1.6, high * 0.92), R, both)
            return self
        n, m = max(1, round(wide / 8)), max(1, round(high / 4))
        for i in range(n):
            for j in range(m):
                s = self.sticker('windows', ('windows', 'windows b', 'windows c')[(i * 5 + j * 7 + round(abs(c[2]) + abs(c[0]))) % 3], bone, 'lit')
                s.paper(c + R @ V((i + 0.5) / n * wide - wide / 2, (j + 0.5) / m * high - high / 2, 0), wide / n, high / m, R, both)
        return self

    def truss(self, a, b, wide, high, r, bays=8, bone='base', colour='iron', side=(1, 0, 0), both=False, wide2=None, high2=None):
        """A lattice girder from a to b."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        way = unit(b - a)
        s = unit(np.asarray(side, float) - way * float(way @ np.asarray(side, float)))
        u = np.cross(way, s)
        t = self.metal('trusses', colour, bone)
        box = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
        wide2, high2 = wide2 or wide, high2 or high

        def at(i, sx, sy):
            k = i / bays
            return a + (b - a) * k + s * sx * (wide + (wide2 - wide) * k) / 2 + u * sy * (high + (high2 - high) * k) / 2

        def rod(p, q, w):
            d = unit(q - p)
            t.sweep([[*p, w, w], [*q, w, w]], box, s if abs(d @ s) < 0.8 else u, curve=False, caps=False, both=both)

        for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
            rod(at(0, sx, sy), at(bays, sx, sy), r)
        for i in range(bays + 1):
            for (p, q) in (((1, 1), (-1, 1)), ((-1, 1), (-1, -1)), ((-1, -1), (1, -1)), ((1, -1), (1, 1))):
                rod(at(i, *p), at(i, *q), r * 0.6)
                if i < bays:
                    rod(at(i + (i % 2), *p), at(i + 1 - (i % 2), *q), r * 0.6)
        return self

    def hull(self, name, colour, bone='base', fine=False):
        """Painted plate: the game rules it into sheets of 2 by 4 m with rivets and rust."""
        return self.tray(name, 'hull', colour, bone, fine)

    # ------------------------------------------------------------ running gear
    def wheel(self, bone, c, r, wide, rim='mustard', lugs=16, tyre='dark iron', hub='brass', both=False, side=1):
        """A tyre with lugs on an axle along x; its good side faces left, or right with side=-1."""
        c = np.asarray(c, F)
        w, X_ = wide / 2, X * side
        t = self.tray('tyres', 'rubber', tyre, bone)
        t.lathe([[r * 0.6, -w * 0.8], [r * 0.86, -w], [r * 0.95, -w * 0.82], [r * 0.955, w * 0.82], [r * 0.86, w], [r * 0.6, w * 0.8]], c, X_, 28, both, hint=Y)
        for i in range(lugs):
            for s in (1, -1):
                a = (i + (0.5 if s > 0 else 0)) / lugs * math.tau
                R = about(X, math.degrees(a)) @ about(Y, 0) @ about(Y, 16 * s)
                t.cube(c + about(X, math.degrees(a)) @ V(s * w * 0.5, r * 0.965, 0), (w * 0.52, r * 0.04, r * 0.062), R, both)
        d = self.paint('rims', rim, bone)
        d.lathe([[0, -w * 0.5], [r * 0.6, -w * 0.72], [r * 0.64, -w * 0.72], [r * 0.64, w * 0.72], [r * 0.58, w * 0.72], [r * 0.5, w * 0.3], [r * 0.24, w * 0.42], [0, w * 0.42]], c, X_, 24, both, hint=Y)
        h = self.metal('hubs', hub, bone, True)
        h.lathe([[r * 0.2, w * 0.3], [r * 0.2, w * 0.7], [r * 0.14, w * 0.86], [0, w * 0.86]], c, X_, 14, both, hint=Y)
        for i in range(8):
            q = c + about(X, i * 45) @ V(w * 0.36 * side, r * 0.4, 0)
            h.bolts([q], X_, r * 0.045, r * 0.05, both, sides=6)
        return self

    def tracks(self, bone, x, z0, z1, y0, r, wide, name, colour='dark iron', rim='mustard', both=False, hubs=True):
        """A crawler track round two drums. Every link carries its number, so the game can send it round: turn the joint
        `name` (metres; with both=True the right one is `name` + ' right')."""
        L, loop = z1 - z0, 2 * (z1 - z0) + math.tau * r
        n = min(250, max(12, round(loop / (r * 0.42))))
        for side in ((1, -1) if both else (1,)):
            b = self.joint(name + ('' if side > 0 else ' right'), (x * side, y0, (z0 + z1) / 2), X, 'track', bone)
            s = self.tray('track links', 'link', colour, b)
            drums = [self.spin(f"{name}{'' if side > 0 else ' right'} drum {k + 1}", (x * side, y0, z), X, 0, bone) for k, z in enumerate((z0, z1))]
            self.belts.append(dict(bone=b, y=round(y0, 4), r=round(r, 4), z0=round(z0, 4), z1=round(z1, 4), n=n, x=round(x * side, 3), wide=wide, turn=[[d, round(r, 4)] for d in drums]))
            for k, z in enumerate((z0, z1)):  # the drums turn with it, and one can see that they do: spokes and bolts
                q, w = V(x * side, y0, z), self.metal('track wheels', 'iron', drums[k])
                w.bar(q - X * wide * 0.46, q + X * wide * 0.46, r * 0.88, r * 0.05, 20)
                for s_ in (1, -1) if hubs else ():
                    e = q + X * wide * 0.46 * s_
                    self.metal('track hubs', rim, drums[k]).bar(e - X * wide * 0.03, e + X * wide * 0.03, r * 0.26, r * 0.03, 12)
                    for i in range(5):
                        o = about(X, i * 72)
                        self.metal('track hubs', 'dark iron', drums[k]).bar(e + o @ V(0, r * 0.2, 0), e + o @ V(0, r * 0.74, 0), r * 0.075, r * 0.02, 6)
            for i in range(n):
                d = i / n * loop
                if d < L:
                    p, a = V(x * side, y0 - r, z0 + d), 180
                elif d < L + math.pi * r:
                    q = (d - L) / r
                    p, a = V(x * side, y0 - math.cos(q) * r, z1 + math.sin(q) * r), 180 - math.degrees(q)
                elif d < 2 * L + math.pi * r:
                    p, a = V(x * side, y0 + r, z1 - (d - L - math.pi * r)), 0
                else:
                    q = (d - 2 * L - math.pi * r) / r
                    p, a = V(x * side, y0 + math.cos(q) * r, z0 - math.sin(q) * r), -math.degrees(q)
                R = about(X, a)
                k = len(s.P)
                s.cube(p, (wide / 2, r * 0.06, loop / n * 0.47), R)
                s.cube(p + R @ V(0, r * 0.1, 0), (wide / 2, r * 0.07, loop / n * 0.14), R)
                for j in range(k, len(s.P)):
                    s.UV[j] = np.tile([i / 255, 0], (len(s.P[j]), 1))
        f = self.paint('track frames', rim, bone)
        f.slab([[z0, y0 - r * 0.62], [z1, y0 - r * 0.62], [z1 + r * 0.3, y0], [z1, y0 + r * 0.5], [z0, y0 + r * 0.5], [z0 - r * 0.3, y0]], x - wide * 0.36, x + wide * 0.36, 'x', r * 0.08, both)
        w = self.metal('track wheels', 'iron', bone)
        k = max(2, round(L / (r * 1.05)))
        for i in range(k):
            z = z0 + (i + 0.5) / k * L
            w.bar((x - wide * 0.42, y0 - r * 0.6, z), (x + wide * 0.42, y0 - r * 0.6, z), r * 0.33, r * 0.04, 12, both)
        return self

    def pin(self, c, axis, r, wide, bone='base', colour='iron', both=False, cap='brass'):
        """The bolt a joint turns on, with a cap at each end."""
        a = unit(np.asarray(axis, F))
        c = np.asarray(c, F)
        self.metal('pins', colour, bone).bar(c - a * wide, c + a * wide, r, r * 0.1, 18, both)
        self.metal('pin caps', cap, bone, True).bar(c - a * wide * 1.06, c + a * wide * 1.06, r * 0.55, r * 0.1, 12, both)
        return self

    def grille(self, c, wide, high, rot=None, bone='base', bars=6, both=False, colour='dark iron', deep=0.05):
        R = np.eye(3) if rot is None else rot
        s = self.metal('grilles', colour, bone, True)
        for i in range(bars):
            s.cube(np.asarray(c, F) + R @ V(0, ((i + 0.5) / bars - 0.5) * high, 0), (wide / 2, high / bars * 0.27, deep), R @ about(X, 28), both)
        return self

    def pane(self, outline, z, bone='base', axis='z', both=False, thick=0.02, at=(0, 0, 0), rot=None, dark=True):
        """Glass one can not see through from outside: dark blue with a glint. For a cabin that is not modelled inside."""
        self.tray('panes', 'pane', 'deep cobalt', bone).slab(outline, z - thick, z + thick, axis, 0, both, at=at, rot=rot)
        return self

    def number(self, c, high, text, rot=None, both=False, bone='base'):
        """Big painted numerals, 0 to 9."""
        s = R = None
        R = np.eye(3) if rot is None else rot
        for i, d in enumerate(text):
            s = self.sticker('numbers', 'n' + d, bone, 'decal')
            for m in ([1, -1] if both else [1]):
                x = (i - (len(text) - 1) / 2) * high * 0.62
                if m == 1:
                    s.paper(np.asarray(c, float) + R @ V(x, 0, 0), high * 0.6, high, R)
                else:  # the other side reads the right way round as well
                    q = np.asarray(c, float) * [-1, 1, 1]
                    W = np.diag([-1.0, 1, 1]) @ R @ np.diag([-1.0, 1, 1])
                    s.paper(q + W @ V(x, 0, 0), high * 0.6, high, W)
        return self

    def data(self):
        out = dict(rams=self.rams, legs=self.legs, seats=self.seats, fires=self.fires, ladders=self.steps, belts=self.belts, fences=self.fences, ramps=[[*[round(float(v), 2) for v in (*a, *b, w)], self.bones.index(k)] for a, b, w, k in self.ramps])
        return {k: v for k, v in out.items() if v}
