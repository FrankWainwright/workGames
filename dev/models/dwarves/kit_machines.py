# What the company sent along. Every machine borrows something from the suit: the red visor, the horns, the two lamps,
# the ribbed boots, the hazard tape.
import math

import numpy as np

from engine import V, ell, spline, turn, unit
from solid import Thing

SQ = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def lumps(t, places, r, colour, name='ore', tris=500, seed=1, facets=60):
    """A heap of ore."""
    rnd = np.random.default_rng(seed)
    t.rock(name, tris, *[ell(p, r * rnd.uniform(0.8, 1.2)) for p in places], facets=facets, colour=colour, cell=max(0.012, r * 0.13), bumps=r * 0.14, seed=seed, foot=False)


def wheel(t, c, r, w, bone='base', rim='red', both=False, tread='dark'):
    """A wheel on an axle along x."""
    c = V(*c)
    t.tray('tyres', 'rubber', tread, bone).lathe([[r * 0.72, -w], [r * 0.93, -w], [r, -w * 0.6], [r, w * 0.6], [r * 0.93, w], [r * 0.72, w]], c, X, 20, both)
    t.paint('wheels', rim, bone).lathe([[0, -w * 0.7], [r * 0.74, -w * 0.7], [r * 0.74, w * 0.7], [r * 0.66, w * 0.78], [r * 0.3, w * 0.5], [r * 0.26, w * 1.05], [0, w * 1.05]], c, X, 16, both)


def cart():
    t = Thing('cart', 'Ore cart', 'machines', lamps=[[0, 0.62, 0.9, 1.2, '#ffe060']], about='Fits the rails. Tip it, ride it, or push it at something.')
    t.paint('tub', 'red').tub([[0.32, 0.27, 0.42, 0.08], [0.42, 0.33, 0.5, 0.08], [0.86, 0.42, 0.62, 0.08]], caps=True)
    t.tray('tub dark', 'lining', 'wine').block((0, 0.862, 0), (0.39, 0.006, 0.59), 0.004)
    t.metal('tub rim', 'grey').rim((0, 0.87, 0), (0.46, 0.66, 0.035), 0.07, 0.09, turn(-90, 0, 0), edge=0.01)
    for z in (-0.32, 0.0, 0.32):
        t.metal('tub ribs', 'dark grey').sweep([[0.345, 0.42, z, 0.035, 0.02], [0.435, 0.85, z, 0.035, 0.02]], SQ, Z, both=True)
        t.metal('rivets', 'steel', fine=True).bolts([(0.38, 0.5, z), (0.44, 0.78, z)], (1, -0.2, 0), 0.016, 0.012, both=True)
    t.sticker('cart number', 'number').paper((0.397, 0.65, 0.16), 0.24, 0.24, turn(0, 90, 0) @ turn(11, 0, 0), True)
    t.metal('frame', 'dark').block((0, 0.29, 0), (0.24, 0.05, 0.56), 0.02)
    t.metal('buffers', 'grey').bar((0, 0.3, 0.55), (0, 0.3, 0.68), 0.045, 0.008, 12).bar((0, 0.3, 0.67), (0, 0.3, 0.7), 0.085, 0.01, 16).bar((0, 0.3, -0.55), (0, 0.3, -0.68), 0.045, 0.008, 12).bar((0, 0.3, -0.67), (0, 0.3, -0.7), 0.085, 0.01, 16)
    for i, z in enumerate((-0.33, 0.33)):
        b = t.joint('wheels%d' % i, (0, 0.17, z), X, 'spin', rate=0.35)
        t.metal('axles', 'dark grey', b).bar((-0.36, 0.17, z), (0.36, 0.17, z), 0.03, 0.004, 10)
        for s in (1, -1):
            t.metal('wheels', 'grey', b).lathe([[0, -0.03], [0.14, -0.03], [0.145, 0.03], [0.17, 0.034], [0.17, 0.052], [0, 0.056]], (0.33 * s, 0.17, z), (-s, 0, 0), 20)
            t.metal('wheel holes', 'dark', b, True)
            for a in range(0, 360, 72):
                t.parts[-1].bar(V(0.359 * s, 0.17, z) + turn(a, 0, 0) @ V(0, 0.085, 0), V(0.362 * s, 0.17, z) + turn(a, 0, 0) @ V(0, 0.085, 0), 0.03, 0.001, 8)
    t.lamp((0, 0.62, 0.575), (0, 0, 1), 0.085)
    t.horns((0, 0.905, 0.7), 0.2)
    t.paint('horn block', 'orange').block((0, 0.905, 0.71), (0.05, 0.035, 0.03), 0.012)
    t.metal('push bar', 'dark').pipe([[-0.32, 0.8, -0.62], [-0.32, 0.97, -0.78], [-0.28, 1.0, -0.82], [0.28, 1.0, -0.82], [0.32, 0.97, -0.78], [0.32, 0.8, -0.62]], 0.022, 8)
    t.tray('push grip', 'rubber', 'orange').bar((-0.2, 1.0, -0.822), (0.2, 1.0, -0.822), 0.032, 0.008, 10)
    lumps(t, [(-0.18, 0.9, -0.25), (0.15, 0.92, -0.3), (0.0, 0.98, 0.0), (0.2, 0.9, 0.12), (-0.2, 0.9, 0.18), (0.05, 0.9, 0.38), (-0.12, 0.88, 0.42), (0.02, 0.86, -0.46)], 0.17, 'slate', tris=700)
    lumps(t, [(0.1, 1.02, -0.14), (-0.16, 1.02, 0.03), (0.12, 1.0, 0.24)], 0.085, 'gold', 'gold ore', 260, 3, 30)
    return t


def rail():
    t = Thing('rail', 'Track, straight', 'machines', wide=2.0, about='Two metres. Pieces join end to end.')
    for i in range(4):
        t.paint('sleepers', 'wood').block((0.02 * (-1) ** i, 0.04, -0.75 + i * 0.5), (0.5, 0.04, 0.1), 0.014, turn(0, 1.6 * (-1) ** i, 0))
        t.metal('chairs', 'dark').block((0.33, 0.085, -0.75 + i * 0.5), (0.075, 0.012, 0.055), 0.005, both=True)
        t.metal('spikes', 'steel', fine=True).bolts([(0.28, 0.098, -0.75 + i * 0.5), (0.385, 0.098, -0.75 + i * 0.5)], Y, 0.013, 0.012, both=True)
    for w, y, d in ((0.045, 0.1, 0.008), (0.012, 0.13, 0.03), (0.026, 0.165, 0.014)):
        t.metal('rails', {0.045: 'dark grey', 0.012: 'grey', 0.026: 'steel'}[w]).block((0.33, y, 0), (w, d, 1.0), 0.004, both=True)
    return t


def bend():
    t = Thing('bend', 'Track, bend', 'machines', wide=2.2, about='A quarter of a circle, three metres across the middle.')
    R, c = 1.5, V(-1.5, 0, -0.75)
    p = lambda a, r, y: c + V(math.cos(a) * r, y, math.sin(a) * r)
    for i in range(5):
        a = math.radians(9 + 18 * i)
        t.paint('sleepers', 'wood').block(p(a, R, 0.04), (0.5, 0.04, 0.09), 0.014, turn(0, -math.degrees(a), 0))
        for r in (R - 0.33, R + 0.33):
            t.metal('chairs', 'dark').block(p(a, r, 0.085), (0.07, 0.012, 0.05), 0.005, turn(0, -math.degrees(a), 0))
    A = np.radians(np.linspace(0, 90, 13))
    for r in (R - 0.33, R + 0.33):
        for w, y, d, k in ((0.045, 0.1, 0.008, 'dark grey'), (0.012, 0.13, 0.03, 'grey'), (0.026, 0.165, 0.014, 'steel')):
            t.metal('rails', k).sweep([[*p(a, r, y), d, w] for a in A], SQ, Y, curve=False)
    return t


def derrick():
    t = Thing('derrick', 'Derrick', 'machines', lamps=[[0, 2.3, 0.6, 2.0, '#ffe060'], [0, 0.1, 0, 1.2, '#ff8a2a']], about='Three legs in boots and one long drill. Stands over a seam and goes down.')
    for a in (0, 120, 240):
        R = turn(0, a, 0)
        t.boot(R @ V(0, 0, 1.12), 0.36, a)
        t.paint('legs', 'white').sweep([[*(R @ V(0, 0.2, 1.08)), 0.075, 0.065], [*(R @ V(0, 1.25, 0.66)), 0.085, 0.07], [*(R @ V(0, 2.02, 0.3)), 0.07, 0.06]], SQ, R @ V(1, 0, 0), curve=False)
        t.paint('knees', 'red').block(R @ V(0, 1.2, 0.68), (0.11, 0.13, 0.095), 0.035, R @ turn(-22, 0, 0))
        t.metal('leg pistons', 'grey').bar(R @ V(0, 0.42, 0.84), R @ V(0, 0.92, 0.62), 0.045, 0.008, 12).bar(R @ V(0, 0.9, 0.63), R @ V(0, 1.24, 0.48), 0.026, 0.004, 10)
        t.metal('collar arms', 'dark grey').bar(R @ V(0, 0.98, 0.2), R @ V(0, 1.02, 0.7), 0.03, 0.004, 8)
    t.metal('collar', 'dark grey').lathe([[0.15, 0.9], [0.24, 0.92], [0.24, 1.04], [0.15, 1.06], [0.15, 0.9]], sides=20)
    t.paint('crown', 'navy').lathe([[0.2, 1.88], [0.4, 1.94], [0.42, 2.0], [0.42, 2.1], [0.36, 2.16], [0.2, 2.18]], sides=6)
    t.paint('motor', 'white').lathe([[0.2, 2.16], [0.29, 2.2], [0.31, 2.26], [0.31, 2.56], [0.27, 2.66], [0.14, 2.74], [0, 2.76]], sides=24, soft=42)
    t.paint('motor band', 'orange').lathe([[0.31, 2.44], [0.322, 2.45], [0.322, 2.52], [0.31, 2.53]], sides=24)
    t.metal('motor fins', 'dark grey')
    for a in range(30, 360, 20):
        if min(abs(a - 0), abs(a - 360)) > 40 and abs(a - 90) > 25 and abs(a - 270) > 25:
            t.parts[-1].block(turn(0, a, 0) @ V(0, 2.32, 0.32), (0.012, 0.09, 0.035), 0.004, turn(0, a, 0))
    t.lamp((0.115, 2.36, 0.285), (0.3, -0.25, 1), 0.062, both=True)
    t.horns((0, 2.5, 0), 0.4)
    b = t.joint('stem', (0, 0, 0), Y, 'spin', rate=0.7)
    t.metal('stem', 'grey', b).bar((0, 0.45, 0), (0, 1.95, 0), 0.06, 0.004, 14)
    s = np.linspace(0, 1, 90)
    a = s * math.tau * 6
    t.metal('stem flute', 'steel', b).sweep(np.column_stack([np.cos(a) * 0.088, 0.5 + 1.28 * s, np.sin(a) * 0.088, 0.04 + 0 * s, 0.014 + 0 * s]), SQ, Y, curve=False)
    t.metal('bit', 'dark', b).lathe([[0, 0.02], [0.05, 0.12], [0.17, 0.32], [0.17, 0.4], [0.08, 0.47]], sides=9, soft=1)
    t.metal('bit teeth', 'steel', b, True)
    for i in range(6):
        q = turn(0, i * 60, 0)
        t.parts[-1].block(q @ V(0, 0.3, 0.165), (0.026, 0.055, 0.03), 0.008, q @ turn(28, 0, 0))
    for i in range(3):  # what it has thrown up
        q = turn(0, 60 + 120 * i, 0)
        lumps(t, [q @ V(0, 0.02, 0.3), q @ V(0.22, 0.0, 0.32), q @ V(-0.2, 0.0, 0.3)], 0.13, 'rock', 'spoil', 260, i + 2, 34)
    t.tray('hose', 'rubber', 'red').pipe([[0.2, 2.62, -0.1], [0.5, 2.68, -0.3], [0.72, 2.1, -0.5], [0.8, 1.2, -0.62], [0.95, 0.3, -0.8], [1.15, 0.045, -1.05], [1.4, 0.045, -1.1]], 0.04, 8)
    t.metal('hose end', 'dark').bar((1.36, 0.045, -1.095), (1.48, 0.045, -1.11), 0.055, 0.008, 12)
    return t


def lift():
    t = Thing('lift', 'Pit lift', 'machines', lamps=[[0, 2.3, 0.2, 1.8, '#ffe060']], about='A cage on a cable, with room for four or for one and a keg. The wheel turns and the cage rides up and down.')
    for x in (-1.05, 1.05):
        for z in (-0.62, 0.62):
            t.paint('posts', 'white').sweep([[x * 1.12, 0.04, z * 1.25, 0.075, 0.075], [x * 0.98, 3.35, z * 0.62, 0.065, 0.065]], SQ, Z)
            t.metal('post feet', 'grey').tub([[0, 0.17, 0.17, 0.05], [0.06, 0.17, 0.17, 0.05], [0.12, 0.11, 0.11, 0.04]], at=(x * 1.12, 0, z * 1.25))
        for y0, y1, k in ((0.35, 1.8, 0), (1.8, 3.1, 1)):
            w = lambda y: 0.62 * (1.25 - 0.63 * (y / 3.35))
            xx = lambda y: x * (1.12 - 0.14 * y / 3.35)
            t.metal('braces', 'dark grey').bar((xx(y0), y0, -w(y0)), (xx(y1), y1, w(y1)), 0.026, 0.003, 8).bar((xx(y0), y0, w(y0)), (xx(y1), y1, -w(y1)), 0.026, 0.003, 8)
    t.paint('head beams', 'navy').block((0, 3.4, 0.36), (1.18, 0.085, 0.06), 0.02).block((0, 3.4, -0.36), (1.18, 0.085, 0.06), 0.02).block((0, 2.98, 0.5), (1.05, 0.05, 0.04), 0.014).block((0, 2.98, -0.5), (1.05, 0.05, 0.04), 0.014)
    t.hazard((0, 3.4, 0.4215), 2.0, 0.12)
    t.hazard((0, 3.4, -0.4215), 2.0, 0.12, turn(0, 180, 0))
    b = t.joint('wheel', (0, 3.72, 0), Z, 'spin', rate=0.12)
    t.paint('wheel', 'red', b).lathe([[0.42, -0.06], [0.52, -0.075], [0.52, -0.045], [0.47, 0], [0.52, 0.045], [0.52, 0.075], [0.42, 0.06], [0.42, -0.06]], (0, 3.72, 0), Z, 30, soft=1)
    for i in range(6):
        w = turn(0, 0, i * 60) @ V(0, 1, 0)
        t.paint('spokes', 'red', b).bar(V(0, 3.72, 0) + w * 0.08, V(0, 3.72, 0) + w * 0.44, 0.028, 0.002, 8)
    t.metal('hub', 'gold', b).bar((0, 3.72, -0.14), (0, 3.72, 0.14), 0.1, 0.02, 8)
    t.metal('axle', 'dark').bar((0, 3.72, -0.42), (0, 3.72, 0.42), 0.04, 0.004, 10)
    t.metal('axle blocks', 'grey').block((0, 3.6, 0.36), (0.1, 0.2, 0.06), 0.02).block((0, 3.6, -0.36), (0.1, 0.2, 0.06), 0.02)
    c = t.joint('cage', (0, 0, 0), Y, 'open', amount=0.85, slide=True)
    t.metal('cable', 'dark', c).bar((0, 2.3, 0), (0, 3.6, 0), 0.02, 0.001, 8)
    t.paint('cage floor', 'tan', c).block((0, 0.12, 0), (0.78, 0.05, 0.5), 0.015)
    t.metal('cage grips', 'dark', c, True)
    for i in range(-3, 4):
        t.parts[-1].block((i * 0.2, 0.173, 0), (0.035, 0.007, 0.42), 0.004)
    t.paint('cage posts', 'red', c)
    for x in (-0.74, 0.74):
        for z in (-0.46, 0.46):
            t.parts[-1].block((x, 1.12, z), (0.035, 0.96, 0.035), 0.01)
    t.metal('cage rails', 'grey', c)
    for y in (0.62, 1.08):
        t.parts[-1].bar((-0.74, y, -0.46), (0.74, y, -0.46), 0.022, 0.002, 8).bar((-0.74, y, -0.46), (-0.74, y, 0.46), 0.022, 0.002, 8).bar((0.74, y, -0.46), (0.74, y, 0.46), 0.022, 0.002, 8)
    t.paint('cage roof', 'white', c).tub([[2.04, 0.84, 0.56, 0.08], [2.12, 0.84, 0.56, 0.08], [2.28, 0.34, 0.26, 0.08]])
    t.metal('cable eye', 'gold', c).hoop((0, 2.34, 0), Z, 0.07, 0.022, 14, 6)
    t.lamp((0.45, 2.07, 0.57), (0, -0.2, 1), 0.055, 'yellow', c, True)
    t.sticker('cage rune', 'runes', c).paper((0, 2.075, 0.5625), 0.3, 0.11)
    # the box with the lever
    t.paint('control box', 'white').block((1.42, 0.86, 0.72), (0.13, 0.2, 0.09), 0.03)
    t.metal('control post', 'dark grey').bar((1.42, 0, 0.72), (1.42, 0.68, 0.72), 0.045, 0.006, 10).bar((1.42, 0, 0.72), (1.42, 0.04, 0.72), 0.15, 0.012, 16)
    t.paint('lever', 'red').bar((1.55, 0.84, 0.72), (1.62, 1.12, 0.74), 0.017, 0.003, 8).ball((1.625, 1.14, 0.742), 0.042, 12, 7)
    t.lamp((1.37, 0.95, 0.81), Z, 0.03, 'red')
    t.lamp((1.47, 0.95, 0.81), Z, 0.03, 'cyan')
    t.sticker('control arrow', 'arrow').paper((1.42, 0.8, 0.8115), 0.16, 0.13)
    return t


def reactor():
    t = Thing('reactor', 'Power heart', 'machines', lamps=[[0, 0.95, 0.4, 2.6, '#50e0ff']], about='Runs the camp. The core glows, the flywheel hums, and nobody has read the manual.')
    t.metal('plinth', 'dark grey').lathe([[0, 0], [0.82, 0], [0.84, 0.02], [0.84, 0.12], [0.76, 0.18], [0.66, 0.2]], sides=8)
    t.paint('base', 'white').lathe([[0.66, 0.18], [0.68, 0.22], [0.68, 0.46], [0.6, 0.56], [0.42, 0.6], [0, 0.6]], sides=28, soft=25)
    t.sticker('base stripes', 'hazard2').band((0, 0.34, 0), Y, 0.6825, 0.13, 12, 3)
    t.light('core', 'cyan', fine=False).lathe([[0.2, 0.58], [0.25, 0.64], [0.21, 0.8], [0.27, 0.95], [0.21, 1.1], [0.25, 1.26], [0.2, 1.32]], sides=18, soft=70)
    t.tray('core glass', 'glass', '#ffffff').lathe([[0.36, 0.6], [0.38, 0.95], [0.36, 1.3]], sides=26, soft=60)
    for a in range(0, 360, 45):
        w = turn(0, a + 22.5, 0) @ V(0, 0, 1)
        t.metal('cage bars', 'dark').bar(w * 0.45 + V(0, 0.55, 0), w * 0.45 + V(0, 1.36, 0), 0.026, 0.002, 8)
    t.metal('cage hoop', 'gold').hoop((0, 0.95, 0), Y, 0.452, 0.022, 28, 6, flat=1.6)
    t.paint('cap', 'white').lathe([[0.34, 1.3], [0.52, 1.32], [0.56, 1.37], [0.56, 1.5], [0.48, 1.62], [0.28, 1.72], [0, 1.75]], sides=28, soft=40)
    t.paint('cap ring', 'red').lathe([[0.55, 1.38], [0.585, 1.395], [0.585, 1.46], [0.55, 1.475]], sides=28)
    t.horns((0, 1.56, 0), 0.66, lift=0.03)
    t.lamp((0.17, 1.56, 0.47), (0.25, 0.35, 1), 0.07, both=True)
    b = t.joint('fly', (0, 0.84, -0.86), Z, 'spin', rate=0.5)
    t.metal('flywheel', 'dark', b).lathe([[0.38, -0.055], [0.5, -0.065], [0.52, -0.045], [0.52, 0.045], [0.5, 0.065], [0.38, 0.055], [0.38, -0.055]], (0, 0.84, -0.86), Z, 30, soft=1)
    for i in range(5):
        w = turn(0, 0, i * 72) @ V(0, 1, 0)
        t.paint('fly spokes', 'orange', b).sweep([[*(V(0, 0.84, -0.86) + w * 0.06), 0.055, 0.025], [*(V(0, 0.84, -0.86) + w * 0.41), 0.035, 0.025]], SQ, np.cross(w, V(0, 0, 1)))
    t.metal('fly hub', 'gold', b).bar((0, 0.84, -0.98), (0, 0.84, -0.7), 0.095, 0.015, 8)
    t.metal('fly stand', 'grey').tub([[0.0, 0.3, 0.1, 0.03], [0.1, 0.2, 0.09, 0.03], [0.98, 0.1, 0.07, 0.03]], at=(0, 0, -0.7))
    t.dial((0.0, 0.47, 0.67), (0, 0.25, 1), 0.07)
    t.dial((0.2, 0.47, 0.64), (0.3, 0.25, 1), 0.05)
    t.dial((-0.2, 0.47, 0.64), (-0.3, 0.25, 1), 0.05)
    for s in (1, -1):
        t.tray('pipes', 'rubber', 'red' if s > 0 else 'navy').pipe([[0.5 * s, 1.42, -0.2], [0.78 * s, 1.36, -0.24], [0.86 * s, 1.0, -0.2], [0.84 * s, 0.5, -0.1], [0.62 * s, 0.32, -0.08]], 0.05, 9)
        t.metal('pipe cuffs', 'dark').hoop((0.86 * s, 1.0, -0.2), Y, 0.052, 0.014, 14, 6)
    return t


def conveyor():
    t = Thing('conveyor', 'Conveyor', 'machines', wide=2.2, about='Two metres of belt. Put them in a row, or teach a rookie not to ride it.')
    t.paint('sides', 'white').block((0.36, 0.62, 0), (0.035, 0.085, 1.02), 0.02, both=True)
    t.hazard((0.397, 0.62, 0), 1.7, 0.08, turn(0, 90, 0), True)
    t.tray('belt', 'rubber', 'dark').block((0, 0.655, 0), (0.315, 0.012, 0.95), 0.006).block((0, 0.545, 0), (0.315, 0.01, 0.95), 0.006)
    for z in (-0.95, 0.95):
        t.tray('belt ends', 'rubber', 'dark').bar((-0.315, 0.6, z), (0.315, 0.6, z), 0.067, 0.004, 18)
        t.metal('axles', 'steel').bar((-0.43, 0.6, z), (0.43, 0.6, z), 0.026, 0.005, 10)
    for i in range(8):
        t.tray('belt ribs', 'rubber', 'dark grey').block((0, 0.67, -0.84 + i * 0.24), (0.3, 0.01, 0.014), 0.004)
    for z in (-0.65, 0.65):
        t.metal('legs', 'grey').sweep([[0.33, 0.56, z, 0.045, 0.03], [0.4, 0.04, z, 0.045, 0.03]], SQ, Z, both=True)
        t.metal('leg feet', 'dark grey').block((0.41, 0.025, z), (0.085, 0.025, 0.085), 0.01, both=True)
        t.metal('leg beams', 'grey').block((0, 0.28, z), (0.36, 0.03, 0.025), 0.008)
    t.paint('motor', 'orange').bar((0.42, 0.47, -0.8), (0.66, 0.47, -0.8), 0.115, 0.02, 18)
    t.metal('motor cap', 'dark').bar((0.65, 0.47, -0.8), (0.69, 0.47, -0.8), 0.09, 0.012, 16)
    t.lamp((0.36, 0.735, 0.85), Y, 0.026, 'red')
    lumps(t, [(-0.1, 0.72, -0.55), (0.08, 0.74, -0.48), (0.0, 0.72, -0.7)], 0.1, 'slate', tris=300)
    lumps(t, [(0.09, 0.73, 0.05), (-0.04, 0.72, 0.14)], 0.1, 'rock', 'ore two', 240, 4, 30)
    lumps(t, [(-0.06, 0.72, 0.62), (0.07, 0.72, 0.7)], 0.09, 'gold', 'gold ore', 240, 5, 30)
    return t


def console():
    t = Thing('console', 'Control desk', 'machines', lamps=[[0, 1.1, 0.4, 1.2, '#50e0ff']], about='Three screens, eleven keys and one lever that nobody is allowed to pull.')
    t.metal('plinth', 'dark grey').tub([[0, 0.72, 0.3, 0.06], [0.08, 0.72, 0.3, 0.06], [0.12, 0.66, 0.25, 0.05]])
    t.paint('desk', 'tan').tub([[0.1, 0.64, 0.23, 0.05], [0.7, 0.7, 0.32, 0.06], [0.78, 0.72, 0.36, 0.06]])
    r = turn(-68, 0, 0)
    t.paint('desk top', 'light tan').block((0, 0.83, 0.05), (0.76, 0.33, 0.035), 0.03, r)
    P = lambda x, y, o=0.036: V(0, 0.83, 0.05) + r @ V(x, y, o)
    for i in range(3):
        for j in range(3):
            t.paint('keys', ('red', 'yellow', 'white')[(i + j) % 3], fine=True).block(P(-0.58 + i * 0.1, -0.18 + j * 0.09), (0.036, 0.03, 0.016), 0.008, r)
    t.dial(P(-0.1, -0.06), r @ V(0, 0, 1), 0.075)
    t.dial(P(0.11, -0.06), r @ V(0, 0, 1), 0.075)
    t.metal('lever slot', 'black', fine=True).block(P(0.42, -0.03), (0.03, 0.16, 0.006), 0.004, r)
    t.metal('lever', 'steel').bar(P(0.42, 0.04), P(0.42, -0.02, 0.24), 0.018, 0.003, 8)
    t.paint('lever knob', 'red').ball(P(0.42, -0.028, 0.265), 0.05, 14, 8)
    t.hazard(P(0.58, -0.03, 0.0365), 0.3, 0.07, r @ turn(0, 0, 90))
    # screens, held up like the wings of an altar
    for x, a, w, cell in ((0, 0, 0.32, 'radar'), (0.62, -28, 0.25, 'bars'), (-0.62, 28, 0.25, 'timer')):
        R = turn(-8, a, 0)
        c = V(x, 1.32, -0.2 + abs(x) * 0.22)
        t.paint('screen boxes', 'white').block(c, (w, 0.26, 0.07), 0.05, R)
        t.paint('screen rims', 'red').rim(c + R @ V(0, 0, 0.07), (w * 0.9, 0.215, 0.022), 0.035, 0.05, R, edge=0.008)
        t.sticker('screens', cell, mat='screen').paper(c + R @ V(0, 0, 0.0785), w * 1.72, 0.36, R)
        t.metal('screen arms', 'dark').bar(V(x * 0.7, 0.84, -0.18), c + R @ V(0, -0.14, -0.08), 0.03, 0.003, 8)
    t.horns((0, 1.55, -0.22), 0.26)
    t.paint('crest', 'orange').block((0, 1.585, -0.22), (0.075, 0.035, 0.05), 0.016)
    t.tray('cables', 'rubber', 'navy').pipe([[-0.4, 1.12, -0.22], [-0.5, 0.8, -0.42], [-0.45, 0.2, -0.45], [-0.6, 0.035, -0.6], [-0.95, 0.035, -0.62]], 0.03, 8)
    t.tray('cables two', 'rubber', 'red').pipe([[0.4, 1.12, -0.22], [0.52, 0.8, -0.4], [0.44, 0.2, -0.45], [0.6, 0.03, -0.55], [0.9, 0.03, -0.72]], 0.026, 8)
    t.sticker('desk key', 'key', mat='key').paper((0, 0.45, 0.2835), 1.2, 0.1, turn(8.5, 0, 0))
    return t


def crate():
    t = Thing('crate', 'Supply crate', 'machines', about='Stacks, slides and breaks. The lid clamps with four red catches.')
    t.paint('box', 'tan').block((0, 0.32, 0), (0.42, 0.29, 0.32), 0.03)
    for x in (-1, 1):
        for z in (-1, 1):
            t.metal('corner posts', 'dark grey').block((0.395 * x, 0.325, 0.295 * z), (0.05, 0.315, 0.05), 0.016)
    for y in (0.045, 0.6):
        t.paint('frames', 'white').rim((0, y, 0), (0.455, 0.355, 0.04), 0.07, 0.03, turn(-90, 0, 0), edge=0.012)
    t.paint('lid', 'light tan').block((0, 0.625, 0), (0.37, 0.028, 0.27), 0.012)
    t.metal('lid ribs', 'dark', fine=True).block((-0.2, 0.655, 0), (0.02, 0.01, 0.23), 0.005).block((0.2, 0.655, 0), (0.02, 0.01, 0.23), 0.005)
    t.paint('catches', 'red', fine=True)
    for x in (-0.22, 0.22):
        t.parts[-1].block((x, 0.55, 0.335), (0.045, 0.065, 0.022), 0.01).block((x, 0.55, -0.335), (0.045, 0.065, 0.022), 0.01)
    t.sticker('crate mark', 'crate').paper((0, 0.29, 0.3215), 0.42, 0.36).paper((0, 0.29, -0.3215), 0.42, 0.36, turn(0, 180, 0))
    t.hazard((0.4215, 0.3, 0), 0.42, 0.07, turn(0, 90, 0), True)
    t.metal('handles', 'dark').pipe([[0.42, 0.42, -0.1], [0.47, 0.42, -0.09], [0.48, 0.42, 0], [0.47, 0.42, 0.09], [0.42, 0.42, 0.1]], 0.014, 7, both=True)
    return t


def drum():
    t = Thing('drum', 'Fuel drum', 'machines', about='Red means what it always means.')
    p = [[0, 0.02], [0.26, 0.02], [0.28, 0], [0.295, 0.02], [0.285, 0.05]]
    for y in (0.28, 0.56):
        p += [[0.285, y - 0.03], [0.302, y - 0.012], [0.302, y + 0.012], [0.285, y + 0.03]]
    t.paint('drum', 'red').lathe(p + [[0.285, 0.8], [0.295, 0.83], [0.28, 0.85], [0.262, 0.83], [0, 0.825]], sides=26)
    t.sticker('drum stripes', 'hazard2').band((0, 0.68, 0), Y, 0.2875, 0.14, 7, 4)
    t.sticker('drum mark', 'flame').band((0, 0.42, 0), Y, 0.2875, 0.18, 9, 3, span=(0, 360))
    t.metal('bung', 'steel').lathe([[0.05, 0.82], [0.05, 0.85], [0.035, 0.862], [0, 0.862]], (0.14, 0, 0.06), sides=6)
    t.metal('valve', 'grey').bar((-0.1, 0.82, -0.05), (-0.1, 0.9, -0.05), 0.026, 0.004, 10)
    t.paint('valve wheel', 'yellow').hoop((-0.1, 0.915, -0.05), Y, 0.062, 0.012, 16, 6).bar((-0.16, 0.915, -0.05), (-0.04, 0.915, -0.05), 0.009, 0.001, 6).bar((-0.1, 0.915, -0.11), (-0.1, 0.915, 0.01), 0.009, 0.001, 6)
    return t


def garden():
    t = Thing('garden', 'Air garden', 'machines', lamps=[[0, 1.0, 0.3, 1.8, '#7dffb0']], about='Moss in a tank makes the air. Dwarves guard it better than the gold. The fan turns.')
    t.metal('plinth', 'dark grey').tub([[0, 0.56, 0.44, 0.1], [0.1, 0.56, 0.44, 0.1], [0.14, 0.5, 0.38, 0.09]])
    t.paint('base', 'white').tub([[0.13, 0.5, 0.39, 0.1], [0.44, 0.5, 0.39, 0.1], [0.5, 0.44, 0.33, 0.09]])
    t.paint('base band', 'orange').tub([[0.36, 0.508, 0.398, 0.104], [0.37, 0.516, 0.406, 0.106], [0.42, 0.516, 0.406, 0.106], [0.43, 0.508, 0.398, 0.104]], caps=False)
    t.tray('tank', 'glass', '#ffffff').tub([[0.5, 0.41, 0.3, 0.1], [1.42, 0.41, 0.3, 0.1]], caps=False)
    t.metal('soil', 'brown').tub([[0.49, 0.39, 0.28, 0.09], [0.6, 0.39, 0.28, 0.09]])
    rnd = np.random.default_rng(6)
    t.rock('moss', 700, *[ell((rnd.uniform(-0.25, 0.25), 0.6 + rnd.uniform(0, 0.12), rnd.uniform(-0.15, 0.15)), rnd.uniform(0.1, 0.17)) for _ in range(9)], facets=90, colour='green', cell=0.018, bumps=0.02, foot=False, mat='paint')
    t.parts[-1].lit = 0.85
    for i in range(5):  # ferns that reach for the lamp
        a, r = i * 1.257 + 0.4, 0.13
        x, z = math.cos(a) * r, math.sin(a) * r * 0.7
        h = 1.02 + 0.26 * rnd.random()
        S = spline(np.array([[x, 0.66, z], [x * 1.15, (h + 0.66) / 2, z * 1.1], [x * 1.9, h, z * 1.7]]), 4)
        t.paint('stems', 'cap', fine=True).sweep(np.column_stack([S, np.linspace(0.016, 0.009, len(S))]), sides=6, curve=False)
        t.parts[-1].lit = 1
        for k in (3, 5, 7):
            for s in (1, -1):
                R = turn(0, -math.degrees(a) + 90, 0) @ turn(0, 0, s * 34 + (0 if s > 0 else 180))
                w = 1.25 - 0.1 * k
                t.paint('leaves', 'green' if k == 5 else 'cap', fine=True).blade([[0, -0.015], [0.07 * w, -0.045 * w], [0.17 * w, 0], [0.07 * w, 0.045 * w], [0, 0.015]], S[k], 0.006, 0.01, R)
                t.parts[-1].lit = 1
    for x in (-0.42, 0.42):
        for z in (-0.31, 0.31):
            t.metal('tank posts', 'dark').bar((x * 0.93, 0.48, z * 0.92), (x * 0.93, 1.44, z * 0.92), 0.022, 0.002, 8)
    t.light('grow lamp', 'yellow', fine=False).block((0, 1.405, 0), (0.28, 0.018, 0.17), 0.01)
    t.paint('cap', 'white').tub([[1.42, 0.46, 0.35, 0.1], [1.54, 0.46, 0.35, 0.1], [1.64, 0.32, 0.24, 0.08]])
    b = t.joint('fan', (0, 1.66, 0), Y, 'spin', rate=0.6)
    t.metal('fan ring', 'grey').lathe([[0.2, 1.62], [0.24, 1.62], [0.24, 1.73], [0.2, 1.73], [0.2, 1.62]], sides=22, soft=1)
    for i in range(5):
        R = turn(0, i * 72, 0)
        t.paint('fan blades', 'red', b).block(R @ V(0, 1.68, 0.105), (0.05, 0.006, 0.085), 0.004, R @ turn(0, 0, 24))
    t.metal('fan hub', 'gold', b).bar((0, 1.63, 0), (0, 1.72, 0), 0.04, 0.008, 10)
    t.dial((-0.24, 0.27, 0.392), Z, 0.06)
    t.dial((-0.08, 0.27, 0.392), Z, 0.045)
    t.lamp((0.1, 0.28, 0.392), Z, 0.025, 'cyan')
    t.sticker('garden rune', 'runes').paper((0.3, 0.26, 0.3925), 0.2, 0.1)
    t.tray('air hose', 'rubber', 'navy').pipe([[0.5, 0.28, 0], [0.68, 0.26, 0.02], [0.78, 0.08, 0.1], [0.9, 0.04, 0.3], [0.86, 0.04, 0.6]], 0.036, 8)
    return t


def flood():
    t = Thing('flood', 'Floodlight', 'machines', lamps=[[0, 1.5, 1.2, 3.0, '#ffe88a']], about='Three legs, two lamps, no switch.')
    for a in (0, 120, 240):
        R = turn(0, a + 60, 0)
        t.metal('legs', 'dark grey').bar(R @ V(0, 0.95, 0.03), R @ V(0, 0.03, 0.5), 0.025, 0.003, 8)
        t.paint('feet', 'red').lathe([[0, 0], [0.065, 0], [0.065, 0.02], [0.03, 0.045], [0, 0.045]], R @ V(0, 0, 0.52), sides=12)
        t.metal('stays', 'grey').bar(R @ V(0, 0.45, 0), R @ V(0, 0.5, 0.27), 0.012, 0.001, 6)
    t.metal('mast', 'grey').bar((0, 0.4, 0), (0, 1.5, 0), 0.03, 0.004, 12)
    t.paint('mast collar', 'orange').bar((0, 0.9, 0), (0, 1.02, 0), 0.055, 0.012, 14)
    t.paint('bar', 'navy').block((0, 1.55, 0), (0.42, 0.04, 0.035), 0.014)
    for s in (1, -1):
        R = turn(8, 12 * s, 0)
        c = V(0.23 * s, 1.7, 0.05)
        t.paint('lamp heads', 'white').lathe([[0, -0.16], [0.07, -0.155], [0.13, -0.1], [0.17, 0.02], [0.17, 0.07]], c, R @ V(0, 0, 1), 22, soft=45)
        t.lamp(c + R @ V(0, 0, 0.05), R @ V(0, 0, 1), 0.145)
        t.metal('yokes', 'dark').pipe([c + V(-0.18, 0, 0), c + V(-0.18, -0.12, 0), c + V(0, -0.17, 0), c + V(0.18, -0.12, 0), c + V(0.18, 0, 0)], 0.015, 7)
    t.paint('battery', 'red').block((0.0, 0.14, -0.02), (0.13, 0.1, 0.1), 0.025)
    t.metal('battery cap', 'dark').block((0, 0.25, -0.02), (0.1, 0.02, 0.075), 0.01)
    t.tray('cable', 'rubber', 'yellow').pipe([[0.05, 0.26, -0.02], [0.1, 0.5, -0.09], [0.06, 1.1, -0.07], [0.1, 1.5, -0.04]], 0.012, 6)
    return t


def mast():
    t = Thing('mast', 'Radio mast', 'machines', lamps=[[0, 3.4, 0, 1.0, '#ff3010']], blink=True, about='Home answers after eleven minutes, usually to say no. The dish turns.')
    t.metal('foot', 'grey').tub([[0, 0.42, 0.42, 0.08], [0.06, 0.42, 0.42, 0.08], [0.1, 0.36, 0.36, 0.07]])
    w = lambda y: 0.31 - 0.18 * y / 2.7
    for sx, sz in SQ:
        t.paint('mast legs', 'white').bar((sx * w(0), 0.08, sz * w(0)), (sx * w(2.7), 2.7, sz * w(2.7)), 0.036, 0.002, 8)
    H = [0.12, 0.85, 1.52, 2.12, 2.64]
    for i, (a, b) in enumerate(zip(H, H[1:])):
        for q in range(4):
            R = turn(0, 90 * q, 0)
            s = 1 if (i + q) % 2 else -1
            t.paint('mast braces', 'red', fine=True).bar(R @ V(-w(a) * s, a, w(a)), R @ V(w(b) * s, b, w(b)), 0.022, 0.001, 6)
            t.paint('mast hoops', 'orange', fine=True).bar(R @ V(-w(b), b, w(b)), R @ V(w(b), b, w(b)), 0.026, 0.001, 6)
    t.metal('mast head', 'dark grey').bar((0, 2.68, 0), (0, 2.8, 0), 0.15, 0.02, 14)
    j = t.joint('dish', (0, 2.8, 0), Y, 'swing', amount=50, every=9)
    t.metal('dish neck', 'grey', j).bar((0, 2.78, 0), (0, 2.98, 0), 0.05, 0.006, 12)
    d = unit(V(0, 0.45, 1))
    c = V(0, 3.02, 0.04)
    t.paint('dish', 'white', j).lathe([[0, 0], [0.2, 0.03], [0.36, 0.1], [0.47, 0.2], [0.485, 0.2], [0.485, 0.17], [0.38, 0.06], [0.2, -0.02], [0, -0.05]][::-1], c, d, 26, soft=50)
    t.paint('dish rim', 'orange', j).hoop(c + d * 0.19, d, 0.482, 0.018, 28, 6)
    for a in (90, 210, 330):
        M = np.array([math.cos(math.radians(a)), math.sin(math.radians(a))])
        u = unit(np.cross(d, V(1, 0, 0)))
        p = c + d * 0.17 + (V(1, 0, 0) * M[0] + u * -M[1]) * 0.42
        t.metal('dish struts', 'dark', j, True).bar(p, c + d * 0.46, 0.01, 0.001, 6)
    t.paint('dish horn', 'red', j).bar(c + d * 0.38, c + d * 0.52, 0.04, 0.01, 10)
    t.metal('aerial', 'dark').bar((-0.1, 2.75, -0.06), (-0.1, 3.7, -0.06), 0.012, 0.001, 6)
    t.light('beacon', 'red').ball((-0.1, 3.73, -0.06), 0.045, 12, 8)
    t.paint('relay box', 'tan').block((0, 0.42, 0.27), (0.15, 0.2, 0.09), 0.03)
    t.sticker('relay bolt', 'bolt').paper((0, 0.45, 0.3615), 0.17, 0.17)
    t.lamp((0.09, 0.27, 0.36), Z, 0.018, 'red')
    return t


def hut():
    t = Thing('hut', 'Helmet hut', 'machines', cell=0.03, lamps=[[0, 1.1, 2.4, 2.6, '#ffc060'], [1.2, 1.9, 1.6, 1.4, '#ffe060'], [-1.2, 1.9, 1.6, 1.4, '#ffe060']], about='A bunkhouse in the shape of the helmet. In through the visor, boots off at the door.')
    t.metal('skirt', 'dark grey').lathe([[0, 0], [2.0, 0], [2.04, 0.04], [2.04, 0.2], [1.9, 0.3], [1.84, 0.3]], sides=16)
    prof = [[1.84, 0.26], [1.88, 0.5], [1.88, 0.95], [1.78, 1.45], [1.52, 1.95], [1.1, 2.33], [0.55, 2.55], [0, 2.62]]
    t.paint('dome', 'white').lathe(spline(np.array(prof), 3), sides=44, soft=60)
    r = lambda y: float(np.interp(y, [p[1] for p in prof], [p[0] for p in prof]))
    t.paint('dome band', 'navy').lathe([[r(0.34), 0.34], [r(0.34) + 0.04, 0.36], [r(0.5) + 0.04, 0.5], [r(0.52), 0.53]], sides=44)
    t.sticker('dome key', 'key', mat='key').band((0, 0.43, 0), Y, 1.915, 0.13, 8, 8)
    for a in (-52, 52, 128, 180, 232):  # ribs over the top
        R = turn(0, a, 0)
        t.paint('ribs', 'light grey').sweep([[*(R @ V(0, y, r(y) + 0.015)), 0.075, 0.035] for y in (0.5, 0.95, 1.45, 1.95, 2.3)] + [[*(R @ V(0, 2.52, 0.62)), 0.07, 0.035]], SQ, R @ V(1, 0, 0), seg=3)
    t.metal('top cap', 'grey').lathe([[0.46, 2.5], [0.46, 2.62], [0.38, 2.7], [0, 2.72]], sides=12)
    t.paint('top hatch', 'orange').lathe([[0.26, 2.68], [0.26, 2.76], [0.2, 2.8], [0, 2.8]], sides=16)
    # the visor: porch, frame, door
    t.paint('porch', 'white').block((0, 1.08, 1.6), (0.86, 0.86, 0.42), 0.24, seg=4)
    t.paint('visor', 'red').rim((0, 1.08, 2.02), (0.86, 0.84, 0.12), 0.16, 0.26, edge=0.03, seg=6)
    t.tray('doorway', 'lining', 'navy').block((0, 1.08, 2.03), (0.72, 0.7, 0.03), 0.01)
    t.light('door glow', 'amber', fine=False).block((0, 1.42, 2.05), (0.6, 0.23, 0.022), 0.01)
    t.metal('door bars', 'dark').block((0, 1.42, 2.075), (0.018, 0.23, 0.014), 0.006).block((0.3, 1.42, 2.075), (0.018, 0.23, 0.014), 0.006, both=True)
    # inside: a bunk, a blanket and a boot, flat against the light
    t.light('home light', 'amber', fine=False).block((0, 0.76, 2.052), (0.64, 0.38, 0.012), 0.004)
    t.tray('bunks', 'leather', 'brown').block((0.1, 0.52, 2.066), (0.42, 0.028, 0.01), 0.004).block((0.1, 0.86, 2.066), (0.42, 0.028, 0.01), 0.004).block((-0.32, 0.72, 2.066), (0.026, 0.34, 0.01), 0.004).block((0.52, 0.72, 2.066), (0.026, 0.34, 0.01), 0.004)
    t.paint('blankets', 'red').block((0.2, 0.59, 2.068), (0.27, 0.05, 0.01), 0.008)
    t.paint('blankets blue', 'navy').block((0.2, 0.93, 2.068), (0.27, 0.05, 0.01), 0.008)
    t.paint('pillows', 'white').block((-0.18, 0.585, 2.07), (0.09, 0.04, 0.01), 0.008).block((-0.18, 0.925, 2.07), (0.09, 0.04, 0.01), 0.008)
    j = t.joint('door', (-0.65, 0.76, 2.09), Y, 'open', amount=-104)
    t.metal('hinges', 'dark').bar((-0.65, 0.5, 2.115), (-0.65, 0.64, 2.115), 0.03, 0.006, 8).bar((-0.65, 0.92, 2.115), (-0.65, 1.06, 2.115), 0.03, 0.006, 8)
    t.paint('door', 'tan', j).block((0, 0.76, 2.11), (0.65, 0.39, 0.03), 0.026)
    t.hazard((0, 0.46, 2.1415), 1.2, 0.12, bone=j)
    t.metal('door wheel', 'dark', j).hoop((0, 0.84, 2.195), Z, 0.15, 0.024, 20, 7).bar((-0.15, 0.84, 2.195), (0.15, 0.84, 2.195), 0.018, 0.002, 7).bar((0, 0.69, 2.195), (0, 0.99, 2.195), 0.018, 0.002, 7).bar((0, 0.84, 2.13), (0, 0.84, 2.215), 0.045, 0.008, 10)
    t.metal('visor bolts', 'steel', fine=True).bolts([(0.78, y, 2.14) for y in (0.6, 1.08, 1.56)], Z, 0.04, 0.03, both=True)
    t.metal('step', 'grey').tub([[0, 0.8, 0.36, 0.06], [0.1, 0.8, 0.36, 0.06], [0.11, 0.7, 0.24, 0.05], [0.24, 0.7, 0.24, 0.05]], at=(0, 0, 2.25))
    # cab lamps, horns, windows
    t.metal('lamp arms', 'grey').bar((1.15, 1.75, 1.2), (1.22, 1.82, 1.5), 0.09, 0.01, 12, True)
    t.lamp((1.22, 1.82, 1.5), (0.35, -0.05, 1), 0.17, both=True)
    H = [[1.55, 1.55, 0.1, 0.33], [2.0, 1.52, 0.1, 0.32], [2.35, 1.66, 0.1, 0.27], [2.55, 1.98, 0.1, 0.2], [2.6, 2.4, 0.1, 0.12], [2.55, 2.78, 0.1, 0.01]]
    S = spline(np.array(H), 5)
    t.paint('horns', 'white').sweep(S[:17], side=Z, sides=14, curve=False, both=True)
    t.paint('horn tips', 'red').sweep(S[16:] * [1, 1, 1, 1.05], side=Z, sides=14, curve=False, both=True)
    t.paint('horn cuffs', 'orange').lathe([[0.33, 0], [0.4, 0.02], [0.4, 0.13], [0.34, 0.15]], (1.68, 1.54, 0.1), (1, -0.05, 0), 18, True)
    for a in (75, 115):
        R = turn(0, a, 0)
        for s in (1, -1):
            Q = turn(0, a * s, 0)
            t.metal('port rims', 'dark grey').lathe([[0.17, -0.1], [0.25, -0.1], [0.25, 0.05], [0.22, 0.08], [0.17, 0.08], [0.17, -0.1]], Q @ V(0, 1.02, 1.89), Q @ V(0, 0.02, 1), 18, soft=1)
            t.light('ports', 'amber').bar(Q @ V(0, 1.02, 1.86), Q @ V(0, 1.02, 1.91), 0.18, 0.01, 16)
    t.metal('chimney', 'dark').bar((0.75, 2.2, -0.75), (0.75, 2.95, -0.75), 0.12, 0.01, 14)
    t.metal('chimney cap', 'grey').lathe([[0.2, 2.98], [0.2, 3.02], [0, 3.14]], (0.75, 0, -0.75), sides=14)
    t.metal('chimney stays', 'dark', fine=True).bar((0.75, 2.9, -0.65), (0.75, 3.0, -0.65), 0.015, 0.001, 5).bar((0.67, 2.9, -0.8), (0.67, 3.0, -0.8), 0.015, 0.001, 5).bar((0.83, 2.9, -0.8), (0.83, 3.0, -0.8), 0.015, 0.001, 5)
    return t


def tracks(t, x, z0, z1, r, w, both=True):
    """A crawler track beside x: a belt round two wheels with ribs on it."""
    n, m = 9, 5
    path = [(z1 + math.sin(a) * r, r - math.cos(a) * r) for a in np.linspace(0, math.pi, n)] + [(z0 - math.sin(a) * r, r + math.cos(a) * r) for a in np.linspace(0, math.pi, n)]
    P = np.array(path + path[:1])
    t.tray('track belts', 'rubber', 'dark').sweep(np.column_stack([np.full(len(P), x), P[:, 1] + 0.0, P[:, 0], np.full(len(P), w), np.full(len(P), 0.02)]), SQ, X, curve=False, caps=False, both=both)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    for k in range(int(L[-1] / 0.14)):
        s = (k + 0.5) * L[-1] / int(L[-1] / 0.14)
        z, y = np.interp(s, L, P[:, 0]), np.interp(s, L, P[:, 1])
        q = np.array([np.interp(s + 0.02, L, P[:, 0]) - np.interp(s - 0.02, L, P[:, 0]), np.interp(s + 0.02, L, P[:, 1]) - np.interp(s - 0.02, L, P[:, 1])])
        a = math.degrees(math.atan2(-q[1], q[0]))
        t.metal('track ribs', 'dark grey', fine=True).block((x, y, z), (w * 1.06, 0.034, 0.028), 0.01, turn(a, 0, 0), both)
    for z in np.linspace(z0, z1, 3):
        t.paint('track wheels', 'red').lathe([[0, -w * 0.9], [r * 0.8, -w * 0.9], [r * 0.8, w * 0.9], [r * 0.6, w * 0.7], [r * 0.3, w * 0.7], [r * 0.24, w * 1.1], [0, w * 1.1]], (x, r, z), X, 16, both)


def crawler():
    t = Thing('crawler', 'Crawler', 'machines', lamps=[[0, 0.9, 1.9, 2.4, '#ffe060']], about='One seat, two tracks and a scoop. Slow, but the wall usually moves first. The scoop lifts.')
    tracks(t, 0.62, -0.62, 0.55, 0.27, 0.16)
    t.metal('chassis', 'dark grey').block((0, 0.42, -0.05), (0.44, 0.12, 0.85), 0.04)
    t.paint('hull', 'white').tub([[0.46, 0.5, 0.82, 0.12], [0.6, 0.6, 0.88, 0.14], [0.82, 0.58, 0.84, 0.14], [0.92, 0.5, 0.74, 0.12]], at=(0, 0, -0.08))
    t.paint('hull band', 'orange').tub([[0.66, 0.602, 0.878, 0.142], [0.67, 0.612, 0.888, 0.144], [0.74, 0.606, 0.882, 0.144], [0.75, 0.594, 0.868, 0.142]], at=(0, 0, -0.08), caps=False)
    t.paint('mudguards', 'red').sweep([[0.62, 0.5, 0.95, 0.19, 0.022], [0.62, 0.63, 0.74, 0.19, 0.022], [0.62, 0.65, 0.4, 0.19, 0.022], [0.62, 0.65, -0.5, 0.19, 0.022], [0.62, 0.62, -0.85, 0.19, 0.022], [0.62, 0.5, -1.02, 0.19, 0.022]], SQ, X, both=True, seg=3)
    # cab: seat, screen, roll bar with the horns
    t.tray('seat', 'leather', 'brown').block((0, 0.98, -0.32), (0.25, 0.06, 0.22), 0.045).block((0, 1.24, -0.56), (0.25, 0.26, 0.06), 0.05, turn(-12, 0, 0))
    t.paint('dash', 'tan').block((0, 1.0, 0.36), (0.4, 0.13, 0.12), 0.05, turn(-20, 0, 0))
    t.dial((0.13, 1.06, 0.262), (0, 0.45, -1), 0.05, both=True)
    t.metal('stick', 'dark', fine=True).bar((0.12, 0.95, 0.12), (0.12, 1.22, 0.05), 0.013, 0.002, 7, both=True)
    t.paint('stick knobs', 'red', fine=True).ball((0.12, 1.235, 0.047), 0.035, 12, 7, both=True)
    t.paint('roll bar', 'white').sweep([[-0.44, 0.86, -0.62, 0.05], [-0.46, 1.4, -0.66, 0.05], [-0.4, 1.76, -0.66, 0.05], [-0.22, 1.88, -0.66, 0.05], [0.22, 1.88, -0.66, 0.05], [0.4, 1.76, -0.66, 0.05], [0.46, 1.4, -0.66, 0.05], [0.44, 0.86, -0.62, 0.05]], sides=10, seg=4)
    t.horns((0, 1.8, -0.66), 0.62, lift=0.02)
    t.lamp((0.18, 1.98, -0.6), (0, -0.05, 1), 0.075, both=True)
    t.paint('screen frame', 'red').rim((0, 1.36, 0.42), (0.46, 0.26, 0.035), 0.06, 0.1, turn(-14, 0, 0), edge=0.012)
    t.tray('wind screen', 'glass', '#ffffff').block((0, 1.36, 0.42), (0.4, 0.2, 0.004), 0.002, turn(-14, 0, 0))
    t.metal('screen posts', 'dark').bar((0.4, 0.9, 0.52), (0.42, 1.16, 0.46), 0.03, 0.003, 8, both=True)
    # engine behind, exhausts
    t.metal('engine', 'dark').block((0, 1.02, -0.82), (0.36, 0.15, 0.16), 0.03)
    for i in range(5):
        t.metal('engine fins', 'grey', fine=True).block((-0.24 + i * 0.12, 1.04, -0.82), (0.018, 0.17, 0.18), 0.008)
    t.metal('exhausts', 'grey').pipe([[0.3, 1.0, -0.9], [0.42, 1.05, -0.98], [0.44, 1.3, -1.0], [0.44, 1.62, -1.0]], 0.045, 10, both=True)
    t.paint('exhaust tips', 'red').bar((0.44, 1.58, -1.0), (0.44, 1.7, -1.0), 0.058, 0.01, 12, both=True)
    t.lamp((0.36, 0.78, 0.775), (0, 0, 1), 0.085, both=True)
    t.sticker('hull number', 'number').paper((0.0, 0.76, 0.765), 0.2, 0.2)
    # scoop
    j = t.joint('scoop', (0, 0.42, 0.75), X, 'swing', amount=-14, every=5)
    t.paint('scoop arms', 'yellow', j).sweep([[0.36, 0.42, 0.7, 0.05, 0.035], [0.38, 0.6, 1.0, 0.055, 0.035], [0.38, 0.36, 1.3, 0.05, 0.035]], SQ, V(0, 1, 0.4), both=True)
    prof = [(1.28, 0.62), (1.22, 0.42), (1.26, 0.2), (1.42, 0.07), (1.78, 0.04)]
    t.paint('scoop', 'yellow', j).sweep([[0, y, z, 0.72, 0.022] for z, y in prof], SQ, X, seg=3)
    side = [[z - 1.5, y - 0.3] for z, y in prof] + [[1.62 - 1.5, 0.3 - 0.3], [1.36 - 1.5, 0.6 - 0.3]]
    for s in (1, -1):
        t.metal('scoop sides', 'dark grey', j).blade(side, (0.72 * s, 0.3, 1.5), 0.02, 0.012, turn(0, -90, 0))
    t.metal('scoop teeth', 'steel', j)
    for i in range(6):
        t.parts[-1].sweep([[-0.6 + i * 0.24, 0.045, 1.74, 0.05, 0.026], [-0.6 + i * 0.24, 0.03, 1.94, 0.02, 0.008]], SQ, X, curve=False)
    return t


def lander():
    t = Thing('lander', 'Lander', 'machines', cell=0.04, lamps=[[0, 2.4, 2.6, 3.2, '#ffe060'], [1.9, 0.5, 0, 1.6, '#50e0ff'], [-1.9, 0.5, 0, 1.6, '#50e0ff']], about='Four boots, two engines and a helmet for a cab. It lands the way a dwarf sits down. The ramp opens.')
    for sx in (1, -1):
        for sz in (1, -1):
            a = 28 if sz > 0 else 152
            t.boot((1.55 * sx, 0, 1.15 * sz), 0.62, a * sx)
            t.metal('leg struts', 'grey').bar((1.52 * sx, 0.42, 1.05 * sz), (1.0 * sx, 1.5, 0.72 * sz), 0.085, 0.01, 12)
            t.paint('leg sleeves', 'white').bar((1.3 * sx, 0.9, 0.9 * sz), (0.95 * sx, 1.62, 0.7 * sz), 0.135, 0.02, 14)
            t.paint('leg cuffs', 'red').bar((1.34 * sx, 0.82, 0.925 * sz), (1.28 * sx, 0.94, 0.885 * sz), 0.155, 0.02, 14)
    t.metal('belly', 'dark grey').tub([[0.95, 0.8, 1.0, 0.25], [1.15, 1.0, 1.25, 0.3], [1.35, 1.08, 1.35, 0.32]], seg=4)
    t.paint('hull', 'white').tub([[1.32, 1.12, 1.4, 0.34], [1.45, 1.2, 1.5, 0.38], [2.35, 1.16, 1.44, 0.4], [2.75, 0.92, 1.15, 0.38], [2.9, 0.68, 0.88, 0.32]], seg=6)
    t.paint('hull belt', 'navy').tub([[1.5, 1.21, 1.51, 0.385], [1.52, 1.24, 1.54, 0.39], [1.74, 1.235, 1.535, 0.39], [1.76, 1.2, 1.5, 0.385]], seg=6, caps=False)
    for s in (1, -1):
        t.sticker('hull key', 'key', mat='key').paper((1.2425 * s, 1.63, 0.0), 2.1, 0.17, turn(0, 90 * s, 0))
    # the cab: visor, lamps, horns, two cheeks
    t.paint('cab', 'white').block((0, 2.2, 1.35), (0.86, 0.66, 0.55), 0.3, seg=5)
    t.paint('visor', 'red').rim((0, 2.26, 1.9), (0.8, 0.52, 0.13), 0.13, 0.22, edge=0.03, seg=6)
    t.tray('cab dark', 'lining', 'navy').block((0, 2.26, 1.91), (0.7, 0.42, 0.02), 0.008)
    t.light('cab glow', 'cyan', fine=False).block((0, 2.02, 1.93), (0.58, 0.12, 0.02), 0.01)
    t.tray('cab glass', 'glass', '#ffffff').block((0, 2.26, 1.99), (0.68, 0.4, 0.006), 0.003)
    t.metal('visor bolts', 'steel', fine=True).bolts([(0.735, y, 2.03) for y in (1.95, 2.26, 2.57)], Z, 0.036, 0.026, both=True)
    t.lamp((0.56, 2.82, 1.55), (0.12, 0.05, 1), 0.17, both=True)
    t.metal('lamp boxes', 'grey').block((0.56, 2.8, 1.4), (0.2, 0.16, 0.14), 0.05, both=True)
    t.paint('chin', 'orange').tub([[-0.12, 0.42, 0.16, 0.06], [0.12, 0.56, 0.2, 0.08]], at=(0, 1.62, 1.85))
    t.sticker('ship number', 'number').paper((0, 1.62, 2.055), 0.22, 0.22, turn(9, 0, 0))
    # engines on stub wings, with horns on top
    t.paint('wings', 'light grey').sweep([[1.05, 2.1, -0.35, 0.55, 0.17], [1.75, 2.16, -0.4, 0.45, 0.15]], SQ, Z, curve=False, both=True)
    e = V(2.1, 0, -0.42)
    t.paint('engines', 'white').lathe([[0.3, 1.42], [0.42, 1.5], [0.47, 1.7], [0.47, 2.5], [0.4, 2.72], [0.27, 2.86], [0.2, 2.88]], e, sides=26, both=True, soft=45)
    t.paint('engine bands', 'red').lathe([[0.47, 2.28], [0.5, 2.3], [0.5, 2.44], [0.47, 2.46]], e, sides=26, both=True)
    t.metal('engine intakes', 'dark').lathe([[0.2, 2.86], [0.22, 2.9], [0.2, 2.94], [0, 2.86]], e, sides=18, both=True)
    t.metal('nozzles', 'dark').lathe([[0.43, 0.98], [0.44, 1.0], [0.32, 1.3], [0.28, 1.46], [0.24, 1.46], [0.28, 1.3], [0.4, 0.98]], e, sides=22, both=True, soft=50)
    t.light('nozzle glow', 'cyan', fine=False).lathe([[0.0, 1.16], [0.32, 1.16], [0.26, 1.4]][::-1], e, sides=18, both=True)
    H = np.array([[2.45, 2.3, -0.42, 0.2], [2.8, 2.3, -0.42, 0.195], [3.08, 2.45, -0.42, 0.165], [3.2, 2.75, -0.42, 0.12], [3.2, 3.08, -0.42, 0.07], [3.14, 3.34, -0.42, 0.008]])
    S = spline(H, 5)
    t.paint('horns', 'white').sweep(S[:17], side=Z, sides=12, curve=False, both=True)
    t.paint('horn tips', 'red').sweep(S[16:] * [1, 1, 1, 1.05], side=Z, sides=12, curve=False, both=True)
    t.metal('tail fin', 'grey').blade([[-0.3, 0], [0.5, 0], [0.34, 0.75], [0.06, 0.86]], (0, 2.72, -0.8), 0.06, 0.05, turn(0, 90, 0))
    t.paint('tail tip', 'orange').blade([[0.0, 0.62], [0.37, 0.62], [0.34, 0.78], [0.05, 0.9]], (0, 2.72, -0.8), 0.068, 0.03, turn(0, 90, 0))
    t.metal('tanks', 'tan').bar((-0.55, 3.05, -0.1), (0.55, 3.05, -0.1), 0.26, 0.09, 20).bar((-0.55, 3.0, 0.45), (0.55, 3.0, 0.45), 0.24, 0.09, 20)
    t.metal('tank straps', 'dark', fine=True)
    for x in (-0.3, 0.3):
        t.parts[-1].hoop((x, 3.05, -0.1), X, 0.262, 0.016, 20, 6).hoop((x, 3.0, 0.45), X, 0.242, 0.016, 20, 6)
    # ramp under the chin
    j = t.joint('ramp', (0, 1.14, 1.05), X, 'open', amount=46)
    t.paint('ramp', 'tan', j).block((0, 1.1, 1.72), (0.52, 0.04, 0.68), 0.02)
    t.metal('ramp grips', 'dark', j, True)
    for i in range(5):
        t.parts[-1].block((0, 1.146, 1.24 + i * 0.24), (0.42, 0.01, 0.03), 0.005)
    t.hazard((0, 1.1, 2.4015), 0.95, 0.07, bone=j)
    return t


ALL = [cart, rail, bend, derrick, lift, reactor, conveyor, console, crate, drum, garden, flood, mast, hut, crawler, lander]
