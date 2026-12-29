# The deep: stone in flat cuts, and what grows and hides in it.
import math

import numpy as np

from engine import V, box, cap, cyl, ell, fbm, lay, noise, region, slab, smooth, spline, tube, turn, unit
from solid import Thing

X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
SQ = [[1, 1], [-1, 1], [-1, -1], [1, -1]]


def spike(t, base, way, size, r, colour='crystal', name='crystals', sides=6, mat='crystal', bone='base'):
    """One crystal: a prism with a slanted point."""
    way = unit(way)
    return t.tray(name, mat, colour, bone).lathe([[r * 0.72, -r * 0.6], [r, size * 0.18], [r * 0.94, size * 0.74], [r * 0.12, size], [0, size]], base, way, sides, soft=1, hint=(0.31, 0.2, 0.93))


def cluster(t, at, n, size, r, seed, spread=0.7, up=Y, colour='crystal', name='crystals', pale='#c8f8ff'):
    rnd = np.random.default_rng(seed)
    at, up = V(*at), unit(up)
    a0 = unit(np.cross(up, V(0.3, 0.1, 0.9)))
    b0 = np.cross(up, a0)
    for i in range(n):
        a, k = i * 2.4 + rnd.uniform(-0.3, 0.3), math.sqrt(i / max(n, 1))
        side = a0 * math.cos(a) + b0 * math.sin(a)
        s = size * (1 - 0.62 * k) * rnd.uniform(0.85, 1.15)
        spike(t, at + side * r * 2.1 * k * 1.3, up + side * k * spread, s, r * (1 - 0.5 * k), pale if i % 4 == 1 else colour, name)


def pillar():
    t = Thing('pillar', 'Stone pillar', 'cave', cell=0.045, about='Holds up the roof. Blast it only if you have somewhere else to be.')
    c = tube([[0, -0.2, 0, 1.0], [0.05, 0.5, 0.0, 0.72], [0.1, 1.4, 0.05, 0.5], [0.02, 2.3, 0.0, 0.5], [-0.1, 3.2, -0.05, 0.72], [-0.1, 4.0, 0, 1.1]], 4)
    t.rock('stone', 1500, c.within(slab(1, -0.1, 3.9)), ell((0.6, 0.1, 0.35), (0.5, 0.35, 0.45)), ell((-0.6, 0.1, 0.3), (0.45, 0.28, 0.4)), facets=150, cell=0.045, bumps=0.11, seed=4, stretch=(1, 1.7, 1))
    cluster(t, (0.42, 1.25, 0.3), 5, 0.42, 0.06, 3, up=(0.7, 0.4, 0.6))
    return t


def stalagmites():
    t = Thing('spikes', 'Stalagmites', 'cave', about='They were here first.')
    S = [((0, 0), 1.7, 0.36, (0.06, 0.02)), ((0.52, 0.16), 1.0, 0.27, (0.1, 0.0)), ((-0.46, 0.2), 1.2, 0.27, (-0.09, 0.04)), ((0.2, 0.5), 0.55, 0.2, (0.03, 0.05)), ((-0.18, -0.42), 0.8, 0.24, (0, -0.06))]
    t.rock('stone', 1100, *[tube([[x, -0.1, z, r * 1.3], [x + lx * 0.3, h * 0.35, z + lz * 0.3, r * 0.68], [x + lx * 0.8, h * 0.75, z + lz * 0.8, r * 0.32], [x + lx, h, z + lz, 0.025]], 4) for (x, z), h, r, (lx, lz) in S], facets=130, cell=0.024, bumps=0.028, seed=2, stretch=(1, 2.2, 1))
    return t


def stalactites():
    t = Thing('drips', 'Stalactites', 'cave', hang=True, about='Hangs from the roof. Sound carries, so do not sing under them.')
    S = [((0, 0), 1.5, 0.34), ((0.5, 0.1), 0.95, 0.25), ((-0.45, 0.16), 1.1, 0.25), ((0.12, 0.45), 0.6, 0.2), ((-0.12, -0.4), 0.85, 0.22)]
    t.rock('stone', 1000, ell((0, 0.05, 0), (0.95, 0.22, 0.75)), *[tube([[x, 0.05, z, r * 1.3], [x, -h * 0.35, z, r * 0.66], [x, -h * 0.75, z, r * 0.3], [x, -h, z, 0.022]], 4) for (x, z), h, r in S], facets=120, cell=0.026, bumps=0.028, seed=6, stretch=(1, 2.2, 1), foot=False).cut(slab(1, 0.12, 9))
    return t


def boulders():
    t = Thing('boulders', 'Boulders', 'cave', about='Cover, seat, or tomorrow\'s work.')
    rnd = np.random.default_rng(12)
    for i, (c, r) in enumerate((((0, 0.34, 0), 0.52), ((0.78, 0.16, 0.3), 0.3), ((-0.66, 0.12, 0.42), 0.24), ((0.3, 0.06, 0.7), 0.13))):
        c = V(*c)
        lumps = [box(c + V(*rnd.uniform(-0.22, 0.22, 3)) * r, V(0.95, 0.62, 0.8) * r * rnd.uniform(0.75, 1), 0.02, turn(*rnd.uniform(-35, 35, 3))) for _ in range(3)]
        t.rock('stone', (420, 240, 200, 90)[i], *lumps, facets=(44, 28, 24, 14)[i], cell=max(0.014, r * 0.06), bumps=r * 0.06, seed=i + 5, colour='slate' if i == 1 else 'rock')
    return t


def crystals():
    t = Thing('crystals', 'Crystal cluster', 'cave', lamps=[[0, 0.6, 0.2, 2.2, '#50e0ff']], about='Lights the cave, hums at night, sells well.')
    t.rock('stone', 420, ell((0, 0.02, 0), (0.62, 0.26, 0.52)), ell((0.35, 0.0, 0.3), (0.35, 0.2, 0.3)), facets=44, cell=0.03, bumps=0.05, seed=3)
    cluster(t, (0, 0.12, 0), 13, 1.35, 0.17, 5, 0.75)
    return t


def seam():
    t = Thing('seam', 'Gold seam', 'cave', lamps=[[0, 0.7, 0.8, 1.0, '#ffc21a']], about='What it is all about. Swing at the shiny part.')
    t.rock('stone', 800, ell((0, 0.5, 0), (0.95, 0.8, 0.55)), ell((-0.6, 0.2, 0.2), (0.5, 0.45, 0.45)), ell((0.65, 0.25, 0.15), (0.5, 0.42, 0.45)), facets=80, cell=0.035, bumps=0.07, seed=11)
    t.rock('gold', 700, *[ell(c, r) for c, r in (((-0.42, 0.95, 0.3), 0.17), ((-0.2, 0.78, 0.44), 0.19), ((0.05, 0.66, 0.5), 0.2), ((0.3, 0.52, 0.48), 0.19), ((0.52, 0.36, 0.5), 0.17), ((0.7, 0.18, 0.5), 0.14), ((-0.02, 1.1, 0.28), 0.12), ((-0.7, 0.32, 0.5), 0.13))], facets=70, colour='gold', cell=0.016, bumps=0.022, seed=5, mat='gold')
    return t


def nuggets():
    t = Thing('nuggets', 'Finds', 'cave', about='What ends up in the bag: gold, crystal, iron, and the one with the rune on it. Each is a piece of its own.')
    t.rock('gold', 260, box((-0.46, 0.09, 0), (0.12, 0.08, 0.09), 0.02, turn(8, 30, 12)), ell((-0.4, 0.15, 0.02), (0.1, 0.075, 0.08)), ell((-0.53, 0.07, 0.07), 0.07), facets=30, colour='gold', cell=0.01, bumps=0.01, seed=2, mat='gold')
    cluster(t, (-0.12, 0.02, 0.02), 5, 0.3, 0.05, 2, 0.8)
    t.rock('iron', 220, box((0.22, 0.1, -0.04), (0.11, 0.09, 0.09), 0.02, turn(10, 24, 8)), ell((0.3, 0.07, 0.02), (0.09, 0.07, 0.08)), facets=26, colour='wine', cell=0.01, bumps=0.01, seed=7, mat='paint')
    t.metal('ingots', 'gold').tub([[0, 0.12, 0.055, 0.008], [0.055, 0.1, 0.04, 0.008]], at=(0.05, 0, 0.32)).tub([[0, 0.12, 0.055, 0.008], [0.055, 0.1, 0.04, 0.008]], at=(0.05, 0, 0.44)).tub([[0, 0.12, 0.055, 0.008], [0.055, 0.1, 0.04, 0.008]], at=(0.05, 0.056, 0.38), rot=turn(0, 7, 0))
    t.metal('rune coin', 'steel').lathe([[0, 0], [0.095, 0], [0.105, 0.008], [0.105, 0.024], [0.095, 0.032], [0, 0.032]], (0.56, 0.115, 0.1), (0, 0.35, 1), 8)
    t.sticker('coin knot', 'knot').paper(V(0.56, 0.115, 0.1) + unit(V(0, 0.35, 1)) * 0.0335, 0.15, 0.15, turn(-19.3, 0, 0))
    return t


def mushrooms():
    t = Thing('shrooms', 'Lamp mushrooms', 'cave', lamps=[[0, 0.8, 0.3, 1.9, '#7dffc8']], about='Grow wherever dwarves have spilled beer. Good light, bad soup.')
    rnd = np.random.default_rng(9)
    for (x, z), h, r in (((0, 0), 1.25, 0.42), ((0.52, 0.18), 0.78, 0.28), ((-0.48, 0.22), 0.6, 0.24), ((0.2, 0.52), 0.36, 0.15), ((-0.16, 0.5), 0.24, 0.11), ((-0.34, -0.36), 0.88, 0.25)):
        lx, lz = rnd.uniform(-0.09, 0.09), rnd.uniform(-0.06, 0.06)
        t.paint('stalks', 'bone').sweep([[x, -0.01, z, r * 0.34], [x + lx * 0.2, h * 0.3, z + lz * 0.2, r * 0.2], [x + lx * 0.7, h * 0.72, z + lz * 0.7, r * 0.17], [x + lx, h * 0.96, z + lz, r * 0.24]], sides=10, seg=3)
        d = unit(V(lx * 1.2, 1, lz * 1.2))
        at = V(x + lx, h * 0.86, z + lz)
        t.light('gills', 'cap', fine=False).lathe([[r * 0.2, r * 0.1], [r * 0.92, -r * 0.08]][::-1], at, d, 18)
        t.paint('caps', 'orange' if r > 0.2 else 'red').lathe(spline(np.array([[r * 0.93, -r * 0.1], [r, 0.0], [r * 0.86, r * 0.32], [r * 0.5, r * 0.62], [0.0, r * 0.74]]), 3), at, d, 20, soft=60)
        for k in range(6 if r > 0.2 else 3):
            a, e = k * 2.4 + x * 9, 0.5 + 0.32 * (k % 3)
            q = unit(V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)))
            p = at + V(q[0] * r * 0.93, q[1] * r * 0.72, q[2] * r * 0.93)
            t.light('spots', 'cap').lathe([[r * 0.13, -0.006], [r * 0.12, 0.004], [0, 0.012]], p, unit(V(q[0], q[1] * 1.4, q[2])), 9)
    t.rock('stone', 260, ell((0.05, -0.02, 0.05), (0.72, 0.14, 0.6)), facets=30, cell=0.03, bumps=0.03, seed=3, colour='dark rock')
    return t


def geode():
    t = Thing('geode', 'Cracked geode', 'cave', cell=0.03, lamps=[[0, 0.7, 0.4, 2.0, '#50e0ff']], about='Grey outside, a cathedral inside. Big enough to sit in.')
    c = V(0, 0.72, 0)
    t.rock('shell', 1100, ell(c, (0.98, 0.9, 0.85)), facets=100, colour='slate', cell=0.034, bumps=0.06, seed=9).cut(ell(c + V(0, 0.02, 0.3), (0.72, 0.66, 0.85)), 0.02)
    t.rock('lining', 420, ell(c, (0.86, 0.79, 0.74)), facets=60, colour='#2f63d8', cell=0.034, bumps=0.02, seed=9).cut(ell(c + V(0, 0.02, 0.36), (0.66, 0.6, 0.86)), 0.02).cut(region(lambda P: 0.33 - P[:, 2], (-9, -9, 0.33), (9, 9, 9)))
    rnd = np.random.default_rng(3)
    for i in range(30):
        a = i * 2.39996
        u = math.sqrt((i + 0.5) / 30)
        d = unit(V(math.cos(a) * u * 1.5, math.sin(a) * u * 1.5, -math.sqrt(max(0.02, 1 - u * u)) - 0.05))
        p = c + V(d[0] * 0.66, d[1] * 0.6, 0.3 + d[2] * 0.76)
        if p[1] < 0.1:
            continue
        spike(t, p, -d + V(0, 0, 0.35), rnd.uniform(0.2, 0.42), rnd.uniform(0.045, 0.085), '#c8f8ff' if i % 3 == 0 else 'crystal')
    return t


def prop():
    t = Thing('prop', 'Roof prop', 'cave', wide=3.0, lamps=[[0, 2.15, 0.2, 1.6, '#ffe060']], about='Steel where timber used to be. Put one every four metres and sleep well.')
    for s in (1, -1):
        t.paint('props', 'white').block((1.3 * s, 1.2, 0), (0.11, 1.12, 0.11), 0.025)
        t.metal('prop feet', 'grey').tub([[0, 0.26, 0.24, 0.06], [0.07, 0.26, 0.24, 0.06], [0.16, 0.15, 0.15, 0.04]], at=(1.3 * s, 0, 0))
        t.hazard((1.3 * s, 0.62, 0.1115), 0.21, 0.4)
        t.hazard((1.3 * s, 0.62, -0.1115), 0.21, 0.4, turn(0, 180, 0))
        t.metal('jacks', 'dark grey').bar((1.3 * s, 2.28, 0), (1.3 * s, 2.46, 0), 0.075, 0.01, 12)
        t.paint('jack rings', 'red').bar((1.3 * s, 2.3, 0), (1.3 * s, 2.36, 0), 0.13, 0.012, 8)
        t.paint('knee braces', 'red').sweep([[1.22 * s, 1.7, 0, 0.055, 0.055], [0.72 * s, 2.42, 0, 0.055, 0.055]], SQ, Z)
    t.paint('beam', 'navy').block((0, 2.56, 0), (1.62, 0.12, 0.13), 0.03)
    t.metal('beam plates', 'grey').block((1.3, 2.56, 0), (0.17, 0.135, 0.145), 0.02, both=True).block((0, 2.56, 0), (0.12, 0.135, 0.145), 0.02)
    t.metal('beam bolts', 'steel', fine=True)
    for x in (-1.3, 1.3):
        t.parts[-1].bolts([(x + a, 2.56 + b, 0.145) for a in (-0.1, 0.1) for b in (-0.07, 0.07)], Z, 0.022, 0.016)
    t.sticker('beam key', 'key', mat='key').paper((0.62, 2.56, 0.1315), 0.86, 0.13).paper((-0.62, 2.56, 0.1315), 0.86, 0.13)
    t.metal('lamp wire', 'dark').bar((0, 2.45, 0.0), (0, 2.28, 0.0), 0.012, 0.001, 6)
    t.paint('lamp shade', 'orange').lathe([[0.17, 2.12], [0.175, 2.14], [0.08, 2.26], [0.04, 2.3], [0, 2.3]], sides=18, soft=40)
    t.light('bulb', 'yellow', fine=False).ball((0, 2.12, 0), 0.075, 14, 8)
    return t


def bridge():
    t = Thing('bridge', 'Rope bridge', 'cave', wide=3.8, about='Rated for one dwarf. The rating was done by an elf.')
    L = 3.4
    sag = lambda x: 0.62 - 0.26 * (1 - (2 * x / L) ** 2)
    for s in (1, -1):
        for z in (-0.46, 0.46):
            t.paint('posts', 'white').block((L / 2 * s + 0.08 * s, 0.86, z), (0.075, 0.86, 0.075), 0.022)
            t.paint('post caps', 'red').block((L / 2 * s + 0.08 * s, 1.74, z), (0.095, 0.05, 0.095), 0.024)
            t.metal('post feet', 'grey').block((L / 2 * s + 0.08 * s, 0.05, z), (0.14, 0.05, 0.14), 0.02)
        t.metal('sills', 'dark grey').block((L / 2 * s + 0.08 * s, 0.6, 0), (0.09, 0.06, 0.46), 0.02)
    n = 13
    for i in range(n):
        x = -L / 2 + L * (i + 0.5) / n
        a = math.degrees(math.atan(1.04 * 2 * 2 * x / L / L * 0.5 * 2 * 0.5 * 2 * 0.5 * L / L))
        if i == 8:
            continue  # it was like that when we got here
        t.paint('boards', 'wood').block((x, sag(x), 0), (0.105, 0.025, 0.43), 0.01, turn(3 * (-1) ** i if i % 3 == 0 else 0, 2 * (-1) ** i, a))
    xs = np.linspace(-L / 2 - 0.02, L / 2 + 0.02, 14)
    for z in (-0.4, 0.4):
        t.tray('ropes', 'rubber', 'tan').pipe([(x, sag(x) - 0.035, z) for x in xs], 0.022, 7, seg=2)
    for z in (-0.46, 0.46):
        t.tray('hand ropes', 'rubber', 'orange').pipe([(x, sag(x) + 0.98 - 0.0 * x, z) for x in xs], 0.024, 7, seg=2)
        for i in range(1, 7):
            x = -L / 2 + L * i / 7
            t.tray('drop ropes', 'rubber', 'tan').bar((x, sag(x) - 0.03, z * 0.88), (x, sag(x) + 0.98, z), 0.012, 0.001, 6)
    return t


def ladder():
    t = Thing('ladder', 'Ladder', 'cave', about='Three metres. Short rungs apart, for short legs.')
    t.paint('rails', 'orange').block((0.26, 1.5, 0), (0.032, 1.5, 0.045), 0.012, both=True)
    for i in range(12):
        t.metal('rungs', 'grey').bar((-0.25, 0.16 + i * 0.245, 0), (0.25, 0.16 + i * 0.245, 0), 0.021, 0.002, 8)
    for y in (0.4, 2.6):
        t.metal('brackets', 'dark').block((0.26, y, -0.09), (0.04, 0.05, 0.065), 0.01, both=True)
        t.metal('wall plates', 'dark grey').block((0.26, y, -0.155), (0.075, 0.09, 0.012), 0.01, both=True)
        t.metal('plate bolts', 'steel', fine=True).bolts([(0.3, y + 0.06, -0.143), (0.3, y - 0.06, -0.143)], Z, 0.015, 0.012, both=True)
    t.paint('rail tips', 'red').block((0.26, 3.0, 0), (0.04, 0.05, 0.053), 0.016, both=True)
    return t


def king():
    t = Thing('king', 'Old king', 'cave', cell=0.04, lamps=[[0, 2.6, 1.3, 1.6, '#50e0ff'], [0, 0.4, 1.6, 1.4, '#ff8a2a']], about='Somebody carved him before anyone had been here. The helmet is worrying.')
    body = [box((0, 0.3, 0.1), (1.05, 0.34, 0.95), 0.1), box((0, 1.1, -0.35), (0.98, 1.1, 0.42), 0.12), box((0.78, 1.05, 0.2), (0.22, 0.46, 0.6), 0.09), box((-0.78, 1.05, 0.2), (0.22, 0.46, 0.6), 0.09)]
    t.rock('throne', 1300, *body, facets=110, colour='slate', cell=0.045, bumps=0.04, seed=2)
    stone, pale = '#a07ad0', '#c9a6ee'
    t.rock('king', 1500, ell((0, 1.35, 0.1), (0.68, 0.72, 0.5)), ell((0.62, 1.72, 0.1), (0.32, 0.27, 0.32)), ell((-0.62, 1.72, 0.1), (0.32, 0.27, 0.32)),
           cap((0.78, 1.65, 0.12), (0.84, 1.52, 0.55), 0.2, 0.17), cap((-0.78, 1.65, 0.12), (-0.84, 1.52, 0.55), 0.2, 0.17), ell((0.82, 1.52, 0.78), (0.18, 0.15, 0.2)), ell((-0.82, 1.52, 0.78), (0.18, 0.15, 0.2)),
           cap((0.36, 0.95, 0.3), (0.42, 0.88, 0.95), 0.27, 0.24), cap((-0.36, 0.95, 0.3), (-0.42, 0.88, 0.95), 0.27, 0.24), box((0.42, 0.4, 1.0), (0.21, 0.42, 0.22), 0.09), box((-0.42, 0.4, 1.0), (0.21, 0.42, 0.22), 0.09),
           box((0.43, 0.12, 1.2), (0.24, 0.15, 0.36), 0.1), box((-0.43, 0.12, 1.2), (0.24, 0.15, 0.36), 0.1), facets=150, colour=stone, cell=0.036, bumps=0.022, seed=3)
    # the head: the same cab helmet, with a square window and the face set back in it
    h = t.rock('king helmet', 900, box((0, 2.42, 0.16), (0.56, 0.5, 0.48), 0.24), facets=70, colour=stone, cell=0.028, bumps=0.012, seed=4, foot=False)
    h.cut(box((0, 2.42, 0.7), (0.4, 0.31, 0.3), 0.06), 0.02)
    t.rock('king window', 460, box((0, 2.42, 0.6), (0.52, 0.42, 0.09), 0.1), facets=44, colour=pale, cell=0.022, bumps=0.0, foot=False).cut(box((0, 2.42, 0.6), (0.38, 0.29, 0.3), 0.05), 0.01)
    t.rock('king face', 260, box((0, 2.4, 0.36), (0.36, 0.3, 0.1), 0.05), facets=24, colour='#5d3f9a', cell=0.022, bumps=0.01, foot=False)
    t.rock('king nose', 90, ell((0, 2.36, 0.56), (0.085, 0.12, 0.11)), facets=14, colour=pale, cell=0.012, bumps=0.0, foot=False)
    t.rock('king brow', 160, box((0.17, 2.58, 0.52), (0.17, 0.05, 0.08), 0.02, turn(0, 0, 14)), box((-0.17, 2.58, 0.52), (0.17, 0.05, 0.08), 0.02, turn(0, 0, -14)), facets=20, colour=pale, cell=0.013, bumps=0.0, foot=False)
    t.light('king eyes', 'cyan', fine=False).block((0.18, 2.46, 0.475), (0.085, 0.04, 0.03), 0.015, both=True)
    t.rock('king beard', 800, tube([[0, 2.2, 0.62, 0.42, 0.11], [0, 1.95, 0.72, 0.45, 0.15], [0, 1.6, 0.74, 0.4, 0.15], [0, 1.3, 0.74, 0.27, 0.12], [0, 1.08, 0.76, 0.05, 0.05]], 4), facets=60, colour=pale, cell=0.026, bumps=0.0, foot=False, stretch=(1, 2.4, 1)).bump(lambda P: np.abs(np.sin(P[:, 0] * 15 + np.sin(P[:, 1] * 4) * 0.5)) * -0.04)
    H = np.array([[0.5, 2.6, 0.12, 0.17], [0.82, 2.57, 0.12, 0.17], [1.08, 2.71, 0.12, 0.145], [1.2, 3.0, 0.12, 0.11], [1.2, 3.32, 0.12, 0.03]])
    t.tray('king horn', 'rock', pale).sweep(H, side=Z, sides=8, seg=3)
    t.tray('king stump', 'rock', pale).sweep([[-0.5, 2.6, 0.12, 0.17], [-0.76, 2.57, 0.12, 0.17], [-0.92, 2.62, 0.12, 0.15]], side=Z, sides=8, seg=2)
    # the hammer across his knees
    t.tray('king hammer', 'rock', pale).bar((-0.98, 1.24, 0.98), (0.8, 1.24, 0.98), 0.085, 0.01, 8)
    t.rock('king hammer head', 380, box((0.98, 1.24, 0.98), (0.25, 0.23, 0.36), 0.05), facets=26, colour=pale, cell=0.026, bumps=0.01, foot=False)
    s = t.tray('throne runes', 'rune', 'cyan')
    s.cell = 'runes'
    s.paper((0, 0.33, 1.072), 0.62, 0.26).paper((1.0215, 1.05, 0.2), 0.8, 0.34, turn(0, 90, 0), True)
    cluster(t, (-0.92, 0.5, 0.95), 6, 0.5, 0.07, 8, up=(-0.4, 1, 0.3))
    return t


def vent():
    t = Thing('vent', 'Fire vent', 'cave', lamps=[[0, 0.55, 0, 2.6, '#ff7a1e']], smoke=[[0, 0.55, 0]], about='The floor breathes. Do not stand on it when it breathes in.')
    rnd = np.random.default_rng(5)
    t.rock('stone', 760, ell((0, -0.05, 0), (1.15, 0.36, 1.1)), *[box(turn(0, a, 0) @ V(0, 0.24, 0.55), V(0.24, 0.24 + 0.12 * rnd.random(), 0.17), 0.03, turn(0, a, 0) @ turn(-28, 0, rnd.uniform(-12, 12))) for a in range(0, 360, 45)], facets=80, colour='dark rock', cell=0.03, bumps=0.035, seed=6).cut(cyl((0, 0.2, 0), (0, 1.2, 0), 0.3, 0.0, 0.52), 0.05)
    stone = t.parts[-1]
    t.tray('melt', 'lava', 'amber').lathe([[0.5, 0.36], [0.3, 0.38], [0, 0.39]], sides=14)
    for a in (22, 157, 247):  # where it runs over: laid on the stone from above
        w = turn(0, a, 0) @ V(0, 0, 1)
        q = np.cross(w, V(0, 1, 0))
        S = np.array([w * r + q * 0.05 * math.sin(r * 9) + V(0, 0.6, 0) for r in np.linspace(0.5, 1.2, 9)], np.float32)
        S = lay(stone.f, S, V(0, 1, 0), 0.0, 60)
        S[:, 1] = np.maximum(S[:, 1], 0.0)
        t.tray('runs', 'lava', 'amber').sweep(np.column_stack([S, np.interp(np.arange(9), [0, 3, 7, 8], [0.08, 0.085, 0.11, 0.05]), np.full(9, 0.035)]), side=q, sides=8, seg=2)
    return t


def room():
    """The cave everything stands in: a floor, a back wall and a roof, open to the front."""
    t = Thing('room', 'Cave', 'cave', cell=0.13, scene=True, about='')

    def f(P):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        q = np.column_stack([x / 9.5, (y - 1.6) / 5.4, (z - 1.0) / 8.5])
        n = fbm(P, 3.4, 5, 3)
        hole = (np.linalg.norm(q, axis=1) - 1) * 5.4 + n * 1.15
        # a way on, at the back, and a smaller one on the left
        for c, r, k in (((3.4, 1.5, -8.5), (1.9, 2.3, 4.5), 1.0), ((-7.2, 1.1, -5.5), (3.0, 1.9, 2.2), 1.0)):
            hole = np.minimum(hole, (np.linalg.norm((P - V(*c)) / V(*r), axis=1) - 1) * min(r) + n * 0.35)
        floor = y - 0.0 - np.maximum(0, fbm(P * V(1, 0, 1), 1.7, 9, 2) - 0.12) * 0.28 * smooth(3.2, 6.0, np.hypot(x, z - 1.0)) - np.maximum(0, np.hypot(x / 1.15, z - 0.5) - 5.2) * 0.32
        rock = np.minimum(-hole, 9)
        rock = np.maximum(rock, np.minimum(z - 0.6, y - 3.8))  # no roof over the camera
        return np.maximum(np.minimum(rock, floor), np.maximum(np.abs(x) - 11, np.maximum(z - 7.5, np.maximum(np.abs(y - 2.6) - 5.2, -9.6 - z))))

    p = t.carve('walls', 'rock', 'rock', 5200, region(f, (-11, -2.6, -9.6), (11, 7.8, 7.5)), facets=620, cell=0.13, stretch=(1, 1.35, 1))
    p.tint = lambda P, N, C: np.where((N[:, 1:2] > 0.8) & (P[:, 1:2] < 0.9), np.array([[0.83, 0.2, 0.56]]), C)
    return t


ALL = [pillar, stalagmites, stalactites, boulders, crystals, seam, nuggets, mushrooms, geode, prop, bridge, ladder, king, vent, room]
