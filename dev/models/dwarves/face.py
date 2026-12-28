# The old face behind the glass: a frown, a broken nose, eyes almost shut, a riveted band and far too much moustache.
# Sculpted at the size of a man's head with the chin at y = 0, then scaled to fill the window.
import math

import numpy as np

from engine import (F, V, Part, Shape, Strips, cap, comb, cyl, ell, half, hexrgb, lay, mir, mix, noise, rigid, ring, slab, smooth,
                    spline, tube, turn, unit)


def face(k, at, hair='solid', squint=0.0042, old=1.0, tris=6500, colours=None, inside=None):
    c = dict(skin='#b98263', beard='#8f4c25', band='#6b4a30', rivet='#a9a294', eye='#ffffff', light='#a65f30', dark='#5e2f18', grey='#b3a18c')
    c.update(colours or {})
    at = np.asarray(at, F)
    head = rigid('head')
    out = []
    h = Part('face', 'skin', c['skin'], 0.0027 * k * 0.95, tris, head)
    raw = Part('raw', 'x')
    a = raw.add
    a(ell((0, 0.165, -0.012), (0.094, 0.11, 0.114)))
    a(ell((0, 0.17, 0.03), (0.081, 0.066, 0.068)), 0.04)
    a(ell((0, 0.09, 0.034), (0.08, 0.09, 0.066)), 0.04)
    a(ell((0, 0.036, 0.034), (0.074, 0.042, 0.062)), 0.03)
    a(mir(ell((0.056, 0.102, 0.066), (0.031, 0.019, 0.026), turn(0, 0, -14))), 0.03)
    a(mir(ell((0.046, 0.076, 0.076), (0.026, 0.023, 0.02))), 0.026)
    raw.cut(mir(ell((0.0365, 0.124, 0.106), (0.0245, 0.0125, 0.018))), 0.018)
    a(mir(tube([[0.004, 0.137, 0.103, 0.0115], [0.024, 0.1405, 0.106, 0.0135], [0.049, 0.148, 0.097, 0.0125], [0.073, 0.139, 0.07, 0.009]])), 0.012)
    raw.cut(tube([[0, 0.165, 0.115, 0.004], [0, 0.139, 0.121, 0.0045]]), 0.012)
    a(tube([[0, 0.134, 0.098, 0.011], [0.002, 0.118, 0.112, 0.014], [0.003, 0.098, 0.121, 0.0155], [0, 0.082, 0.128, 0.0195]]), 0.012)
    a(ell((0, 0.077, 0.131), (0.0245, 0.02, 0.02)), 0.008)
    a(mir(ell((0.021, 0.072, 0.117), (0.0135, 0.013, 0.0155), turn(0, 18, 0))), 0.007)
    raw.cut(mir(ell((0.0095, 0.0585, 0.125), (0.0062, 0.005, 0.0095), turn(0, 14, 0))), 0.005)
    raw.cut(mir(tube([[0.031, 0.084, 0.111, 0.0035 * old], [0.038, 0.069, 0.107, 0.0045 * old], [0.048, 0.05, 0.096, 0.004 * old]])), 0.01)
    e = V(0.0355, 0.122, 0.083)
    a(mir(ell(e, 0.0186)), 0.005)
    a(mir(tube([[0.0185, 0.1195, 0.0985, 0.0026], [0.0265, 0.1255, 0.1032, 0.0036], [0.037, 0.128, 0.1036, 0.0042], [0.0475, 0.125, 0.0975, 0.0036], [0.056, 0.118, 0.088, 0.0028]])), 0.004)
    a(mir(tube([[0.0185, 0.119, 0.0985, 0.0024], [0.0275, 0.114, 0.102, 0.0036], [0.0375, 0.1125, 0.1018, 0.004], [0.048, 0.1145, 0.096, 0.0034], [0.0545, 0.1175, 0.088, 0.0024]])), 0.004)
    raw.cut(mir(ell((0.0358, 0.1195, 0.104), (0.0152, squint, 0.016), turn(0, 0, -4))), 0.0015)
    a(mir(ell((0.038, 0.1025, 0.098), (0.0175, 0.0066, 0.0075), turn(0, 0, -8))), 0.007)
    line = lambda pts, k_: raw.cut(mir(tube(np.column_stack([lay(raw.f, np.array(pts)[:, :3], (0, 0, 1), 0.0004), np.array(pts)[:, 3]]))), k_)
    # what the years did: lines cut deep enough to be seen from outside a helmet
    q = old
    line([[0.022, 0.1035, 0.1085, 0.001 * q], [0.037, 0.0955, 0.1065, 0.0017 * q], [0.056, 0.1005, 0.0945, 0.001 * q]], 0.005)
    line([[0.03, 0.094, 0.108, 0.0008 * q], [0.043, 0.0875, 0.1035, 0.0014 * q], [0.06, 0.0915, 0.09, 0.0009 * q]], 0.005)
    for dy, d in ((0.012, 0.02), (0.002, 0.004), (-0.007, -0.012), (-0.014, -0.026)):
        line([[0.0605, 0.119 + dy * 0.4, 0.0855, 0.0009 * q], [0.071, 0.119 + dy * 0.8, 0.0765, 0.0014 * q], [0.081, 0.119 + d, 0.062, 0.0008 * q]], 0.0035)
    line([[0.0085, 0.139, 0.12, 0.0013 * q], [0.0098, 0.152, 0.114, 0.0019 * q], [0.0065, 0.17, 0.106, 0.0009 * q]], 0.004)
    for y, r in ((0.161, 0.0015), (0.169, 0.0013)):
        line([[-0.058, y - 0.006, 0.084, r * 0.5], [-0.026, y + 0.004, 0.0985, r * q], [0, y - 0.003, 0.1005, r * q], [0.026, y + 0.004, 0.0985, r * q], [0.058, y - 0.006, 0.084, r * 0.5]], 0.005)
    a(ell((0, 0.034, 0.101), (0.024, 0.0085, 0.01)), 0.005)
    a(mir(ell((0.102, 0.112, -0.012), (0.0115, 0.035, 0.0225), turn(-12, 24, -12))), 0.007)
    h.add(raw.shape().scaled(k, at))
    if inside:
        h.keep(inside)
        h.cut(slab(2, -1, at[2] - 0.0 * k))

    def tint(P, N, C):
        Q = (P - at) / k
        x = np.abs(Q[:, 0])
        S = np.stack([x, Q[:, 1], Q[:, 2]], 1)
        g = lambda m, r: np.exp(-(np.linalg.norm((S - V(*m)) / V(*r), axis=1) ** 2))
        C = mix(C, C * V(0.95, 0.66, 0.62), np.clip(g((0, 0.078, 0.13), (0.026, 0.024, 0.03)) * 0.9 + g((0.05, 0.085, 0.085), (0.028, 0.022, 0.04)) * 0.7, 0, 1)[:, None])
        C = mix(C, C * V(0.75, 0.6, 0.6), (g((0.036, 0.12, 0.1), (0.024, 0.016, 0.05)) * 0.7)[:, None])
        return C * (1 + noise(Q, 0.03, 8) * 0.06)[:, None]

    h.tint = tint
    out.append(h)
    p = Part('eyes', 'eye', c['eye'], 0.0025 * k, 500, head)
    p.add(mir(ell(e, 0.0157)).scaled(k, at))
    out.append(p)

    b = Part('headband', 'leather', c['band'], 0.003 * k, 1200, head)
    band = ell((0, 0.165, 0.0), (0.0985, 0.12, 0.1135))
    b.add(band.within(slab(1, 0.172, 0.196), half((0, 0, 0.02), (0, 0, -1))).scaled(k, at), 0)
    out.append(b)
    r = Part('headband rivets', 'metal', c['rivet'], 0.0022 * k, 600, head)
    for i in range(-3, 4):
        t = i * 0.42
        d = V(math.sin(t), 0, math.cos(t))
        r.add(ell(V(0, 0.184, 0.0) + d * V(0.0985, 0, 0.1135), (0.0056, 0.0056, 0.0056)).scaled(k, at))
    out.append(r)

    # ------------------------------------------------ hair
    mass = Part('raw beard', 'x')
    mass.add(tube([[0, 0.022, 0.07, 0.08, 0.042], [0, -0.02, 0.088, 0.1, 0.045], [0, -0.07, 0.1, 0.108, 0.04]], 6))
    mass.add(mir(tube([[0.092, 0.13, 0.022, 0.014, 0.02], [0.09, 0.07, 0.036, 0.022, 0.03], [0.075, 0.02, 0.062, 0.036, 0.035]], 6)), 0.025)
    lip = lambda s: tube([[s * 0.001, 0.061, 0.124, 0.0125, 0.0125], [s * 0.024, 0.058, 0.128, 0.02, 0.0165], [s * 0.052, 0.036, 0.119, 0.023, 0.018], [s * 0.075, 0.002, 0.106, 0.019, 0.016], [s * 0.088, -0.03, 0.1, 0.006, 0.006]], 6, side=(0, 1, 0))
    if hair == 'solid':
        def comb_lines(freq, deep, fan):
            def fn(P):
                Q = (P - at) / k
                x = np.abs(Q[:, 0])
                u = fan(x, Q[:, 1]) * freq + 0.3 * np.sin(Q[:, 1] * 60 + x * 30)
                t = np.abs(u - np.floor(u) - 0.5) * 2
                return t**1.8 * deep * k

            return fn

        m = Part('beard', 'hair', c['beard'], 0.0026 * k, 3000, head)
        m.add(mass.shape().scaled(k, at))
        m.bump(comb_lines(17, 0.0058, lambda x, y: np.arctan2(x, 0.12 - y) * 2.2))
        out.append(m)
        m = Part('moustache', 'hair', c.get('tache', c['light']), 0.0023 * k, 2600, head)
        m.add(lip(1).scaled(k, at))
        m.add(lip(-1).scaled(k, at))
        m.bump(comb_lines(95, 0.0042, lambda x, y: y * 0.8 + x * 0.62 + x * x * 2))
        out.append(m)
        m = Part('brows', 'hair', c.get('tache', c['light']), 0.0021 * k, 1200, head)
        m.add(mir(tube([[0.007, 0.137, 0.115, 0.0055, 0.006], [0.028, 0.1455, 0.118, 0.0095, 0.0085], [0.055, 0.155, 0.105, 0.0085, 0.008], [0.08, 0.146, 0.075, 0.003, 0.004]], 6, side=(0, 1, 0))).scaled(k, at))
        m.bump(comb_lines(100, 0.003, lambda x, y: x * 1.0 - y * 0.7))
        out.append(m)
        return out

    m = Part('beard mass', 'hairmass', c['dark'], 0.0045 * k, 1400, head)
    m.add(mass.shape().scaled(k, at))
    out.append(m)
    rng = np.random.default_rng(5)
    dark, mid, light, grey = (hexrgb(c[n]) for n in ('dark', 'beard', 'light', 'grey'))

    def colour(gx=0.0):
        g = float(np.clip(rng.normal(0.45, 0.22), 0, 1))
        return mix(mix(dark, mid, g * 2) if g < 0.5 else mix(mid, light, g * 2 - 1), grey, gx * rng.random())

    L = Strips('beard', 'hair', skin=head)

    def ribbon(path, wide, ns, col, curl=0.45):
        L.ribbon(path * k + at, wide * k, ns, col, curl=curl)

    f = lambda P: np.minimum(mass.f(P), raw.f(P))
    T = np.linspace(0, 1, 9)
    for r_, (y, n, long, wide) in enumerate(((-0.035, 34, 0.09, 0.022), (-0.01, 42, 0.11, 0.022), (0.016, 46, 0.13, 0.021), (0.04, 40, 0.15, 0.019), (0.066, 26, 0.15, 0.018), (0.09, 18, 0.14, 0.016))):
        u = (np.arange(n) + 0.5 + rng.uniform(-0.4, 0.4, n)) / n * 2 - 1
        if y > 0.03:
            u = u[np.abs(u) > 0.42]
        n = len(u)
        t = u * 1.7
        p = np.stack([np.sin(t) * 0.1, y + u**2 * 0.03 + rng.uniform(-0.008, 0.008, n), 0.05 + np.cos(t) * 0.085], 1)
        path, ns = comb(f, p, lambda q_, t_: np.stack([0.5 * u, u * 0 - 1, u * 0 + 0.1], 1), long * rng.uniform(0.8, 1.05, n), 9, 0.002 + r_ * 0.0012, 0.005, 0.2, 1.3, rng.uniform(0, 6.28, n))
        for i in range(n):
            ribbon(path[i], wide * rng.uniform(0.7, 1.15) * np.interp(T, [0, 0.1, 0.3, 0.75, 1], [0.15, 0.6, 1, 0.75, 0.2]), ns[i], colour(0.8 if abs(abs(u[i]) - 0.3) < 0.12 else 0.2))
    for s in (1, -1):
        for i in range(60):
            v = i / 59
            g, q_ = rng.uniform(-1, 1, 2)
            pts = spline([[s * (0.0005 + 0.024 * v), 0.0585 + 0.004 * v + 0.003 * q_, 0.1275 - 0.01 * v], [s * (0.026 + 0.014 * v), 0.056 + 0.012 * g, 0.1345 - 0.004 * v + 0.003 * q_], [s * (0.056 + 0.008 * g), 0.034 + 0.018 * g, 0.129 + 0.006 * q_],
                          [s * (0.078 + 0.011 * g), 0.0 + 0.004 * q_, 0.112 + 0.008 * q_], [s * (0.09 + 0.01 * g), -0.036 + 0.01 * q_, 0.102 + 0.004 * q_]], 3)
            n = unit(np.stack([pts[:, 0] * 2.2 + s * 0.05 * g, 0.045 + g * 0.05 + pts[:, 0] * 0, pts[:, 2] * 0 + 0.13], 1))
            t = np.linspace(0, 1, len(pts))
            ribbon(pts, 0.019 * np.interp(t, [0, 0.12, 0.3, 0.7, 1], [0.2, 0.75, 1, 0.85, 0.12]), n, colour(0.6))
        n = 44
        u = np.linspace(0, 1, n)
        p = np.stack([s * mix(0.007, 0.077, u), mix(0.139, 0.147, np.sin(u * 2.6)) + rng.uniform(-0.005, 0.008, n), 0.108 + 0.012 * np.cos(u * 1.6) - 0.036 * u**2], 1)
        path, ns = comb(raw.f, p, lambda q_, t_: np.stack([s * (0.6 + u), 0.8 * (1 - u) - 0.55 * u - t_ * 0.8, u * 0 + 0.1], 1), rng.uniform(0.022, 0.034, n), 5, 0.0022, 0.007)
        for i in range(n):
            ribbon(path[i], 0.009 * np.array([0.3, 1, 0.9, 0.6, 0.1]), ns[i], mix(colour(0.8), dark, 0.2), 0.5)
    out.append(L)
    return out
