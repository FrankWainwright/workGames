# What all five dwarves share: the bones and how they move the surface, and a hand that closes round a handle.
import math

import numpy as np

from engine import F, Hard, V, Part, Shape, Strips, box, cap, cyl, ell, half, lay, mir, mix, rigid, slab, smooth, spline, tube, unit

BONES = ['hips', 'chest', 'head', 'beardA', 'beardB', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR',
         'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'tool']


class Joints:
    """Where the joints are in the pose the dwarf is sculpted in. Left side only; the right is its mirror."""

    def __init__(self, **k):
        self.__dict__.update({n: np.asarray(v, F) if isinstance(v, (tuple, list)) else v for n, v in k.items()})
        self.fore = unit(self.wrist - self.elbow)  # which way the forearm points
        inward = V(-1, 0, 0)
        self.palm = unit(inward - self.fore * float(inward @ self.fore))  # out of the palm, towards the body
        self.across = unit(np.cross(self.palm, self.fore))  # along a handle held in the fist
        if self.across[2] < 0:
            self.across = -self.across
        self.fist = self.wrist + self.fore * self.reach[0] + self.palm * self.reach[1]

    def data(self):
        keys = ['hips', 'waist', 'neck', 'beard', 'beardB', 'shoulder', 'elbow', 'wrist', 'fist', 'hip', 'knee', 'ankle', 'palm', 'across', 'eye']
        return {k: [round(float(x), 4) for x in getattr(self, k)] for k in keys if hasattr(self, k)}


# ---------------------------------------------------------------- which bone moves what
def _sides(P, fn):
    out = {}
    for s, n in ((1, 'L'), (-1, 'R')):
        for k, v in fn(P * V(s, 1, 1), P[:, 0] * s > 0).items():
            out[k + n] = v
    return out


def upper(J, arm_r=0.075, body_r=0.17, waist=0.07):
    """A shirt or a chest with its arms."""

    def f(P):
        t = smooth(-waist, waist, P[:, 1] - J.waist[1])

        def side(Q, mine):
            a, b = J.shoulder, J.elbow
            ab = b - a
            u = np.clip(((Q - a) @ ab) / float(ab @ ab), 0, None)
            da = np.linalg.norm(Q - a - np.minimum(u, 1)[:, None] * ab, axis=1)
            w = J.wrist - b
            v = np.clip(((Q - b) @ w) / float(w @ w), 0, 1.3)
            db = np.linalg.norm(Q - b - v[:, None] * w, axis=1)
            d = np.minimum(da, db) / arm_r
            c = np.linalg.norm(Q * V(1, 0, 1), axis=1) / body_r
            on = smooth(-0.45, 0.45, c - d) * smooth(-0.03, 0.055, (Q - a) @ unit(ab + V(0.1, 0, 0)))
            on = np.where(mine, on, 0)
            e = smooth(-0.045, 0.045, (Q - b) @ unit(unit(ab) + unit(w)))
            h = smooth(-0.015, 0.02, (Q - J.wrist) @ J.fore)
            return {'arm': on * (1 - e), 'fore': on * e * (1 - h), 'hand': on * e * h}

        out = _sides(P, side)
        rest = 1 - sum(out.values())
        out['hips'] = rest * (1 - t)
        out['chest'] = rest * t
        return out

    return f


def legs(J, blend=0.05):
    def f(P):
        mid = smooth(-0.03, 0.03, P[:, 0])
        top = smooth(-blend, blend, J.hip[1] - P[:, 1])

        def side(Q, mine):
            m = np.where(Q[:, 0] > 0, 1, 0) * 0 + smooth(-0.03, 0.03, Q[:, 0])
            k = smooth(-0.04, 0.04, J.knee[1] - Q[:, 1])
            a = smooth(-0.02, 0.02, J.ankle[1] - Q[:, 1])
            return {'thigh': top * m * (1 - k), 'shin': top * m * k * (1 - a), 'foot': top * m * k * a}

        out = _sides(P, side)
        out['hips'] = 1 - sum(out.values())
        return out

    return f


def skirt(J, hem, share=0.62):
    """The part of a coat below the belt: it hangs from the hips and is pushed by the thighs."""

    def f(P):
        t = smooth(J.hip[1] + 0.05, hem, P[:, 1]) * share
        m = smooth(-0.07, 0.07, P[:, 0])
        return {'hips': 1 - t, 'thighL': t * m, 'thighR': t * (1 - m)}

    return f


def coat(J, hem, belt, share=0.62, **k):
    up, low = upper(J, **k), skirt(J, hem, share)

    def f(P):
        a, b = up(P), low(P)
        t = smooth(belt - 0.05, belt + 0.01, P[:, 1])
        out = {}
        for d, w in ((a, t), (b, 1 - t)):
            for n, v in d.items():
                out[n] = out.get(n, 0) + v * w
        return out

    return f


def beard(J, drop=0.07):
    """Hangs from the chin: the head carries the top, two bones of its own the rest."""

    def f(P):
        a = smooth(0, drop, J.beard[1] - P[:, 1])
        b = smooth(-drop, drop, J.beardB[1] - P[:, 1]) * a
        return {'head': 1 - a, 'beardA': a - b, 'beardB': b}

    return f


# ---------------------------------------------------------------- hands
def hand(J, s=1.0, grip=0.017, fingers=4, fat=1.0, k=0.008, thumb=1.0, spread=0.0205, melt=0.006):
    """A fist that closes round a handle: shapes to add one by one, as (shape, how softly)."""
    f, p, g, G, W = J.fore, J.palm, J.across, J.fist, J.wrist
    rf = 0.0118 * s * fat
    R = grip + rf * 0.92
    wide = spread * s * (fingers - 1) / 2
    out = []
    back = G - p * (grip + 0.012 * s)
    M = np.stack([p, -f, g], 1)
    out.append((cap(W - f * 0.02 * s, W + f * 0.012 * s, 0.03 * s * fat, 0.031 * s * fat), 0.0))
    out.append((box((W + back) / 2 + f * 0.004 * s, V(0.0155 * s * fat, float(np.linalg.norm(back - W)) * 0.62, wide + rf * 1.15), 0.014 * s, M), 0.02 * s))
    for i in range(fingers):
        o = (i - (fingers - 1) / 2) * spread * s
        size = 1 - 0.09 * abs(i - (fingers - 1) * 0.6) ** 1.3
        pts = []
        for deg, rr in ((20, 1.0), (55, 1.12), (95, 1.05), (140, 1.0), (185, 1.0), (222, 0.92)):
            a = math.radians(deg)
            pts.append([*(G + g * o + (-p * math.cos(a) + f * math.sin(a)) * R * 1.02), rf * size * rr])
        out.append((tube(pts, 5), melt * s))
        a = math.radians(48)
        out.append((ell(G + g * o + (-p * math.cos(a) + f * math.sin(a)) * (R + rf * 0.25), rf * 1.12 * size), 0.007 * s))
    if thumb:
        rt = rf * 1.16
        pts = [[*(W + f * 0.012 * s + g * 0.02 * s), rt * 1.25],
               [*(G - f * (grip + 0.022 * s) + g * (wide + 0.012 * s) + p * 0.004 * s), rt * 1.18],
               [*(G - f * (grip * 0.7 + 0.006 * s) + g * (wide + 0.004 * s) + p * (grip + rt * 0.9)), rt * 1.04],
               [*(G + f * 0.006 * s + g * (wide - 0.018 * s) + p * (grip + rf * 1.9 + rt * 0.2)), rt * 0.92]]
        out.append((tube(pts, 6), 0.012 * s))
    return out


def put(part, shapes, both=True):
    for s, k in shapes:
        part.add(mir(s) if both else s, k)
    return part


# ---------------------------------------------------------------- a box to collect the parts in
class Bench:
    """Makes parts and keeps them in order. Colours come from the look's own list, by name."""

    def __init__(self, J, colours, cell=0.0046):
        self.J, self.k, self.cell, self.parts = J, colours, cell, []

    def part(self, name, mat, colour, tris, skin, *shapes, cell=None, facets=None, stretch=(1, 1, 1), both=False, soft=0.0):
        p = Part(name, mat, self.k.get(colour, colour), cell or self.cell, tris, rigid(skin) if isinstance(skin, str) else skin)
        p.facets, p.stretch = facets, stretch
        for s in shapes:
            p.add(mir(s) if both else s, soft)
        self.parts.append(p)
        return p

    def strips(self, name, mat, skin):
        s = Strips(name, mat, skin=rigid(skin) if isinstance(skin, str) else skin)
        self.parts.append(s)
        return s

    def hard(self, name, mat, colour, skin):
        """An empty tray for machined pieces: add .plate(...), .disc(...) and .shape(...) to it."""
        s = Hard(name, mat, self.k.get(colour, colour), rigid(skin) if isinstance(skin, str) else skin)
        self.parts.append(s)
        return s

    def pipe(self, strips, f, pts, way, r, colour, off=None, seg=5, sides=7, both=True, curve=True):
        """A cord laid over a shape."""
        q = spline(pts, seg) if curve else np.concatenate([np.linspace(a, b, 6)[:-1] for a, b in zip(pts, pts[1:])] + [[pts[-1]]]).astype(F)
        q = lay(f, q, way, r * 0.35 if off is None else off)
        c = self.k.get(colour, colour)
        for s in (1, -1) if both else (1,):
            strips.cord(q * V(s, 1, 1), r, _rgb(c), sides)


def _rgb(c):
    return np.array([int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)], F)


def rings(axis, at, step, deep, sharp=0.6):
    """Padding sewn across a limb: a row of bulges along an axis."""
    ax, at = unit(axis), np.asarray(at, F)

    def fn(P):
        t = ((P * V(1, 1, 1) - at) @ ax) / step
        return -(np.abs(np.sin(t * math.pi)) ** sharp - 0.62) * deep

    return fn


def mirrored(fn):
    """A bump written for his left side, used on both."""

    def g(P):
        Q = P.copy()
        Q[:, 0] = np.abs(Q[:, 0])
        return fn(Q)

    return g
