# What a dwarf wants to come home to: the hall, moved into space.
import math

import numpy as np

from engine import V, box, cyl, ell, region, slab, smooth, spline, turn, unit
from solid import Thing


def tankard():
    t = Thing('tankard', 'Tankard', 'hall', about='Sealed, because foam and low gravity do not mix. The lid opens.')
    t.metal('body', 'light grey').lathe([[0, 0], [0.062, 0], [0.068, 0.008], [0.068, 0.02], [0.061, 0.03], [0.058, 0.1], [0.061, 0.155], [0.066, 0.162], [0.066, 0.172], [0.056, 0.172], [0.056, 0.15], [0, 0.15]], sides=22)
    t.light('beer', 'amber', fine=False).lathe([[0.0555, 0.15], [0.0555, 0.158], [0, 0.158]], sides=20)
    t.paint('foam', 'white').ball((0.02, 0.166, 0.012), 0.031, 10, 6, squash=0.6).ball((-0.022, 0.166, 0.02), 0.029, 10, 6, squash=0.6).ball((-0.004, 0.166, -0.024), 0.032, 10, 6, squash=0.6)
    t.parts[-1].lit = 1
    for y in (0.038, 0.118):
        t.paint('hoops', 'red').lathe([[0.058, y], [0.0645, y + 0.002], [0.0645, y + 0.02], [0.058, y + 0.022]], sides=22)
    t.sticker('body band', 'key', mat='key').band((0, 0.089, 0), (0, 1, 0), 0.0605, 0.03, 2, 10)
    t.light('window', 'amber').block((0, 0.089, 0.0595), (0.016, 0.022, 0.004), 0.003)
    t.metal('window rim', 'dark', fine=True).rim((0, 0.089, 0.061), (0.022, 0.028, 0.004), 0.006, 0.006, edge=0.002)
    t.paint('handle', 'orange').sweep([[-0.055, 0.145, 0, 0.013, 0.011], [-0.098, 0.148, 0, 0.014, 0.012], [-0.124, 0.115, 0, 0.014, 0.013], [-0.122, 0.062, 0, 0.014, 0.012], [-0.092, 0.032, 0, 0.014, 0.011], [-0.055, 0.036, 0, 0.013, 0.011]], sides=10)
    b = t.joint('lid', (-0.066, 0.174, 0), (0, 0, 1), 'open', amount=68)
    t.paint('lid', 'white', b).lathe([[0, 0.173], [0.068, 0.173], [0.072, 0.178], [0.07, 0.186], [0.05, 0.202], [0.02, 0.21], [0, 0.211]], sides=22, soft=45)
    t.horns((0.03, 0.198, 0), 0.052, b)
    t.metal('hinge', 'dark', fine=True).bar((-0.07, 0.176, -0.016), (-0.07, 0.176, 0.016), 0.009, 0.002, 10)
    t.metal('thumb rest', 'dark', b, True).block((-0.088, 0.194, 0), (0.007, 0.02, 0.012), 0.004, turn(0, 0, 18))
    return t


def keg():
    t = Thing('keg', 'Pressure keg', 'hall', lamps=[[0.0, 0.36, 0.5, 0.5, '#ffb030']], about='The most important machine on the ship.')
    y, z = 0.42, (0, 0, 1)
    p = [[0, -0.42], [0.2, -0.42], [0.21, -0.41], [0.225, -0.4], [0.27, -0.2], [0.285, 0], [0.27, 0.2], [0.225, 0.4], [0.2, 0.4], [0.2, 0.385], [0, 0.385]]
    t.paint('keg', 'white').lathe(p, (0, y, 0), z, 28, soft=30)
    r = lambda a: float(np.interp(abs(a), [0, 0.2, 0.4], [0.285, 0.27, 0.225]))
    for a in (-0.33, -0.15, 0.15, 0.33):
        t.metal('hoops', 'dark grey').lathe([[r(a - 0.025) - 0.004, a - 0.025], [r(a - 0.025) + 0.011, a - 0.022], [r(a + 0.025) + 0.011, a + 0.022], [r(a + 0.025) - 0.004, a + 0.025]], (0, y, 0), z, 28)
    t.paint('keg band', 'orange').lathe([[r(0.085) - 0.004, -0.085], [r(0.085) + 0.004, -0.083], [r(0) + 0.004, 0], [r(0.085) + 0.004, 0.083], [r(0.085) - 0.004, 0.085]], (0, y, 0), z, 28, soft=60)
    t.sticker('keg mark', 'tankard').paper((0.2935, y, 0), 0.13, 0.13, turn(0, 90, 0), True)
    t.paint('face', 'tan').lathe([[0.196, 0.385], [0.196, 0.39], [0, 0.39]], (0, y, 0), z, 24)
    t.dial((0, y + 0.1, 0.392), z, 0.045)
    t.light('level', 'amber').block((0.115, y, 0.39), (0.014, 0.075, 0.007), 0.005)
    t.metal('level rim', 'dark', fine=True).rim((0.115, y, 0.392), (0.022, 0.084, 0.007), 0.008, 0.008, edge=0.003)
    t.metal('tap', 'steel').bar((0, y - 0.09, 0.38), (0, y - 0.09, 0.47), 0.021, 0.004, 12).bar((0, y - 0.085, 0.455), (0, y - 0.155, 0.455), 0.016, 0.003, 10)
    t.paint('tap lever', 'red').bar((0, y - 0.07, 0.44), (0, y + 0.0, 0.46), 0.011, 0.004, 8).ball((0, y + 0.012, 0.463), 0.021, 12, 6)
    for a in (-0.23, 0.23):
        t.metal('cradle', 'grey').tub([[0, 0.24, 0.045, 0.03], [0.045, 0.24, 0.045, 0.03], [0.055, 0.22, 0.03, 0.02]], at=(0, 0, a))
        t.metal('cradle arms', 'grey').sweep([[0.06, 0.05, a, 0.03, 0.03], [0.17, 0.09, a, 0.03, 0.028], [0.265, 0.21, a, 0.03, 0.022], [0.3, 0.33, a, 0.03, 0.018]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], z, both=True)
    t.metal('cradle beam', 'dark grey').block((0, 0.055, 0), (0.05, 0.03, 0.24), 0.012)
    t.paint('gas bottle', 'red').bar((0, y + 0.35, -0.2), (0, y + 0.35, 0.14), 0.058, 0.024, 16)
    t.metal('bottle straps', 'dark', fine=True).hoop((0, y + 0.35, -0.12), z, 0.059, 0.007, 16, 6).hoop((0, y + 0.35, 0.05), z, 0.059, 0.007, 16, 6)
    t.metal('bottle seat', 'grey').block((0, y + 0.285, -0.03), (0.035, 0.03, 0.12), 0.01)
    t.tray('hose', 'rubber', 'navy').pipe([[0, y + 0.35, 0.14], [0.02, y + 0.35, 0.24], [0.08, y + 0.3, 0.36], [0.1, y + 0.2, 0.42], [0.06, y + 0.12, 0.4]], 0.015, 8)
    return t


def anvil():
    t = Thing('anvil', 'Magnet anvil', 'hall', lamps=[[0, 0.42, 0, 0.8, '#50e0ff']], about='Holds the work down when there is not enough gravity to do it.')
    t.metal('foot', 'grey').tub([[0, 0.34, 0.25, 0.06], [0.07, 0.34, 0.25, 0.06], [0.1, 0.29, 0.2, 0.05]])
    t.paint('base', 'white').tub([[0.095, 0.26, 0.18, 0.05], [0.3, 0.235, 0.16, 0.05], [0.33, 0.22, 0.145, 0.04]])
    t.hazard((0, 0.2, 0.1815), 0.36, 0.06, turn(-5.4, 0, 0))
    t.hazard((0, 0.2, -0.1815), 0.36, 0.06, turn(0, 180, 0) @ turn(-5.4, 0, 0))
    t.light('coil', 'cyan', fine=False).lathe([[0.13, 0], [0.13, 0.11]], (0, 0.33, 0), sides=20)
    for i in range(4):
        t.metal('coil rings', 'dark').lathe([[0.12, 0], [0.16, 0.004], [0.16, 0.014], [0.12, 0.018]], (0, 0.333 + i * 0.028, 0), sides=20)
    t.metal('waist', 'dark grey').tub([[0.44, 0.2, 0.13, 0.04], [0.47, 0.18, 0.11, 0.04], [0.53, 0.2, 0.12, 0.04], [0.57, 0.27, 0.15, 0.04]])
    t.metal('top', 'grey').block((-0.03, 0.635, 0), (0.31, 0.07, 0.145), 0.016)
    t.metal('horn', 'grey').sweep([[0.27, 0.64, 0, 0.125, 0.062], [0.4, 0.645, 0, 0.1, 0.055], [0.52, 0.662, 0, 0.062, 0.04], [0.62, 0.69, 0, 0.008, 0.008]], side=(0, 0, 1), sides=14)
    t.metal('face plate', 'steel').block((-0.04, 0.708, 0), (0.285, 0.012, 0.125), 0.006)
    t.metal('hardy hole', 'black', fine=True).block((-0.27, 0.716, 0.05), (0.02, 0.006, 0.02), 0.002)
    t.paint('heel', 'red').block((-0.345, 0.625, 0), (0.035, 0.045, 0.1), 0.014)
    t.lamp((-0.18, 0.245, 0.174), (0, 0.1, 1), 0.024, 'red')
    t.lamp((0.18, 0.245, 0.174), (0, 0.1, 1), 0.024, 'cyan')
    t.metal('foot bolts', 'steel', fine=True).bolts([(x, 0.075, z) for x in (-0.29, 0.29) for z in (-0.2, 0.2)], (0, 1, 0), 0.022, 0.024)
    return t


def furnace():
    t = Thing('furnace', 'Furnace', 'hall', lamps=[[0, 0.95, 1.0, 3.4, '#ff7a1e']], smoke=[[1.05, 2.72, -0.1], [-1.05, 2.72, -0.1]], about='A smelter that wears the helmet. Ore in at the top, metal out at the chin, smoke out of the horns.')
    t.boot((0.5, 0, 0.12), 0.44, 14, True)
    t.boot((0.5, 0, -0.42), 0.36, 180 - 14, True)
    t.metal('belly', 'dark grey').tub([[0.24, 0.66, 0.5, 0.2], [0.34, 0.76, 0.6, 0.22], [0.5, 0.78, 0.62, 0.22]])
    t.paint('body', 'white').tub([[0.48, 0.8, 0.62, 0.24], [0.6, 0.84, 0.66, 0.26], [1.55, 0.78, 0.62, 0.28], [1.78, 0.66, 0.52, 0.28], [1.86, 0.5, 0.38, 0.24]], seg=5)
    t.paint('belt', 'navy').tub([[0.5, 0.855, 0.675, 0.27], [0.52, 0.87, 0.69, 0.27], [0.62, 0.868, 0.688, 0.27], [0.64, 0.85, 0.67, 0.27]], seg=5, caps=False)
    # the mouth, in the red frame of the visor
    t.tray('mouth', 'lining', 'black').block((0, 1.12, 0.64), (0.5, 0.36, 0.03), 0.01)
    t.tray('melt', 'lava', 'amber').block((0, 1.1, 0.665), (0.47, 0.32, 0.02), 0.006)
    t.paint('visor', 'red').rim((0, 1.12, 0.69), (0.6, 0.46, 0.1), 0.115, 0.17, edge=0.02, seg=5)
    for i in range(-2, 3):
        t.metal('bars', 'dark').bar((i * 0.17, 0.74, 0.735), (i * 0.17, 1.5, 0.735), 0.026, 0.004, 10)
    t.metal('visor bolts', 'steel', fine=True).bolts([(x, y, 0.79) for x in (-0.54, 0.54) for y in (0.8, 1.12, 1.44)], (0, 0, 1), 0.024, 0.018)
    # chin: a spout, and the mould it pours into
    t.metal('spout', 'dark grey').tub([[-0.1, 0.17, 0.02, 0.01], [0.24, 0.12, 0.02, 0.01]], rot=turn(68, 0, 0), at=(0, 0.6, 0.74))
    t.metal('spout walls', 'grey').block((0.15, 0.6, 0.82), (0.02, 0.055, 0.17), 0.008, turn(24, 0, 0), both=True)
    t.tray('pour', 'lava', 'amber').sweep([[0, 0.67, 0.72, 0.09, 0.016], [0, 0.6, 0.86, 0.08, 0.018], [0, 0.53, 0.955, 0.06, 0.02], [0, 0.36, 0.985, 0.045, 0.024], [0, 0.15, 0.985, 0.05, 0.03]], side=(1, 0, 0), sides=8)
    t.metal('mould', 'dark grey').tub([[0, 0.22, 0.15, 0.03], [0.2, 0.26, 0.18, 0.03]], at=(0, 0, 0.98))
    t.tray('mould melt', 'lava', 'amber').block((0, 0.2, 0.98), (0.215, 0.012, 0.135), 0.006)
    t.metal('mould rim', 'grey').rim((0, 0.195, 0.98), (0.265, 0.185, 0.022), 0.045, 0.03, turn(-90, 0, 0), edge=0.006)
    # cheeks: tan consoles
    for s in (1, -1):
        R = turn(0, 90 * s, 0)
        t.paint('side console', 'tan').block((0.82 * s, 1.0, 0.0), (0.05, 0.28, 0.36), 0.03)
        t.dial((0.872 * s, 1.12, 0.17), (s, 0, 0), 0.07)
        t.dial((0.872 * s, 1.12, -0.03), (s, 0, 0), 0.05)
        t.paint('levers', 'red', fine=True)
        for i in range(3):
            t.parts[-1].bar((0.86 * s, 0.86, -0.02 + i * 0.09), (0.93 * s, 0.93, -0.02 + i * 0.09), 0.011, 0.002, 7).ball((0.935 * s, 0.94, -0.02 + i * 0.09), 0.022, 10, 6)
        t.hazard((0.873 * s, 0.78, 0.0), 0.6, 0.055, R)
        t.lamp((0.872 * s, 1.14, -0.22), (s, 0, 0), 0.035, 'red' if s > 0 else 'cyan')
    # horns for chimneys
    H = [[0.72, 1.62, -0.1, 0.17], [0.94, 1.6, -0.1, 0.17], [1.08, 1.74, -0.1, 0.16], [1.13, 2.0, -0.1, 0.145], [1.1, 2.3, -0.1, 0.125], [1.05, 2.5, -0.1, 0.115]]
    t.paint('horns', 'white').sweep(H, sides=16, both=True)
    t.paint('horn cuffs', 'orange').sweep([[0.76, 1.615, -0.1, 0.19], [0.84, 1.607, -0.1, 0.19], [0.92, 1.61, -0.1, 0.187]], sides=16, both=True)
    t.paint('horn tips', 'red').lathe([[0.112, 0], [0.13, 0.02], [0.105, 0.23], [0.085, 0.25], [0.07, 0.25], [0.07, 0.1]], (1.055, 2.47, -0.1), (-0.2, 1, 0), 16, True)
    # top: hopper and lamps
    t.metal('hopper', 'dark tan').tub([[1.8, 0.28, 0.24, 0.06], [1.98, 0.3, 0.26, 0.06], [2.24, 0.48, 0.42, 0.08]], caps=False)
    t.tray('hopper dark', 'lining', 'black').block((0, 2.02, 0), (0.29, 0.01, 0.25), 0.004)
    t.metal('hopper inside', 'dark').tub([[2.24, 0.465, 0.405, 0.08], [2.02, 0.29, 0.25, 0.06]], caps=False)
    t.paint('hopper rim', 'orange').rim((0, 2.24, 0), (0.51, 0.45, 0.03), 0.06, 0.1, turn(-90, 0, 0), edge=0.01)
    t.rock('ore', 700, *[ell((x, y, z), r) for x, y, z, r in ((-0.18, 2.12, 0.05, 0.17), (0.14, 2.14, -0.1, 0.18), (0.1, 2.1, 0.16, 0.15), (-0.08, 2.16, -0.2, 0.14))], facets=60, colour='slate', cell=0.016, bumps=0.02, foot=False)
    t.lamp((0.36, 1.74, 0.47), (0.12, 0.4, 1), 0.075, both=True)
    t.sticker('body key', 'key', mat='key').paper((0, 0.57, 0.6915), 1.15, 0.085)
    for s in (1, -1):
        t.metal('louvres', 'dark grey')
        for i in range(5):
            t.parts[-1].block((0.35 * s, 0.95 + i * 0.1, -0.655), (0.24, 0.022, 0.03), 0.01, turn(-25, 0, 0))
    return t


def table():
    t = Thing('table', 'Long table', 'hall', about='Seats eight, or six in full suits. Bolted down, for good reasons.')
    for i in range(4):
        t.paint('planks', 'wood').block(((i - 1.5) * 0.225, 0.72, 0), (0.107, 0.035, 1.12), 0.014)
    for z in (-1.1, 0, 1.1):
        t.metal('plank bands', 'dark grey').block((0, 0.722, z), (0.462, 0.041, 0.042), 0.01)
        t.metal('band bolts', 'steel', fine=True).bolts([((i - 1.5) * 0.225, 0.763, z) for i in range(4)], (0, 1, 0), 0.017, 0.012)
    for z in (-0.72, 0.72):
        t.paint('legs', 'white').sweep([[0.18, 0.69, z, 0.07, 0.055], [0.22, 0.4, z, 0.075, 0.045], [0.33, 0.07, z, 0.08, 0.05]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], both=True)
        t.paint('leg stripes', 'red').sweep([[0.222, 0.41, z, 0.079, 0.05], [0.245, 0.33, z, 0.079, 0.05]], [[1, 1], [-1, 1], [-1, -1], [1, -1]], both=True)
        t.metal('leg feet', 'grey').tub([[0, 0.13, 0.13, 0.05], [0.05, 0.13, 0.13, 0.05], [0.08, 0.1, 0.1, 0.04]], at=(0.35, 0, z), both=True)
        t.paint('cross beams', 'navy').block((0, 0.36, z), (0.23, 0.035, 0.035), 0.01)
    t.paint('long beam', 'navy').block((0, 0.36, 0), (0.04, 0.045, 0.72), 0.012)
    for s in (1, -1):
        t.paint('bench planks', 'wood').block((0.76 * s, 0.4, 0), (0.17, 0.03, 1.02), 0.013)
        for z in (-0.95, 0.95):
            t.metal('bench bands', 'dark grey').block((0.76 * s, 0.401, z), (0.176, 0.036, 0.034), 0.009)
        for z in (-0.65, 0.65):
            t.paint('bench legs', 'white').tub([[0.04, 0.15, 0.06, 0.03], [0.37, 0.1, 0.05, 0.03]], at=(0.76 * s, 0, z))
            t.metal('bench feet', 'grey').tub([[0, 0.19, 0.1, 0.04], [0.05, 0.18, 0.09, 0.04]], at=(0.76 * s, 0, z))
    return t


def chest():
    t = Thing('chest', 'Strongbox', 'hall', lamps=[[0, 0.55, 0.05, 0.9, '#ffc21a']], glow='lid', about='Opens for whoever dug it up. The lid opens.')
    t.metal('feet', 'dark grey').tub([[0, 0.075, 0.075, 0.03], [0.06, 0.07, 0.07, 0.03]], at=(0.33, 0, 0.2), both=True).tub([[0, 0.075, 0.075, 0.03], [0.06, 0.07, 0.07, 0.03]], at=(0.33, 0, -0.2), both=True)
    t.paint('box', 'navy').tub([[0.05, 0.4, 0.27, 0.03], [0.4, 0.42, 0.29, 0.03]])
    t.metal('corners', 'gold').tub([[0.045, 0.06, 0.06, 0.025], [0.41, 0.062, 0.062, 0.025]], at=(0.365, 0, 0.235), both=True).tub([[0.045, 0.06, 0.06, 0.025], [0.41, 0.062, 0.062, 0.025]], at=(0.365, 0, -0.235), both=True)
    t.metal('box rim', 'gold').rim((0, 0.405, 0), (0.435, 0.305, 0.022), 0.05, 0.03, turn(-90, 0, 0), edge=0.006)
    t.sticker('box key', 'key', mat='key').paper((0, 0.13, 0.2795), 0.6, 0.075, turn(-3.2, 0, 0))
    t.rock('gold', 700, box((0, 0.36, 0), (0.4, 0.045, 0.27), 0.02), *[ell((x, 0.4, z), (r, r * 0.85, r)) for x, z, r in ((-0.17, 0.0, 0.17), (0.11, -0.05, 0.21), (0.25, 0.08, 0.12), (-0.04, 0.1, 0.14), (-0.28, -0.1, 0.11))], facets=90, colour='gold', cell=0.014, bumps=0.012, seed=3, foot=False, mat='gold')
    t.parts[-1].lit = 0.85
    rnd = np.random.default_rng(4)
    for i in range(16):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(0.02, 0.26)
        p = (math.cos(a) * r * 1.2, 0.44 + 0.13 * math.sqrt(max(0, 1 - (r / 0.27) ** 2)), math.sin(a) * r * 0.8)
        t.metal('coins' if i % 3 else 'nuggets', 'gold', fine=True)
        t.parts[-1].bar(V(*p) - V(0, 0.008, 0), V(*p) + V(rnd.uniform(-0.01, 0.01), 0.008, rnd.uniform(-0.01, 0.01)), 0.045, 0.003, 14) if i % 3 else t.parts[-1].block(p, (0.05, 0.03, 0.03), 0.01, turn(rnd.uniform(-30, 30), rnd.uniform(0, 180), 0))
    t.light('gems', 'cyan').lathe([[0, -0.03], [0.034, 0], [0.022, 0.018], [0, 0.018]], (0.2, 0.55, 0.12), (0.2, 1, 0.3), 6, soft=1)
    t.light('gems two', 'red').lathe([[0, -0.03], [0.034, 0], [0.022, 0.018], [0, 0.018]], (-0.14, 0.56, 0.11), (-0.2, 1, 0.3), 6, soft=1)
    b = t.joint('lid', (0, 0.42, -0.3), (1, 0, 0), 'open', amount=-98)
    arc = lambda r, a0=90, a1=270: dict(span=(a0, a1), hint=(0, -1, 0))
    t.paint('lid', 'navy', b).lathe([[0.27, -0.4], [0.27, 0.4]], (0, 0.43, 0), (1, 0, 0), 13, **arc(0.27), soft=80).lathe([[0, 0.4], [0.27, 0.4]], (0, 0.43, 0), (1, 0, 0), 13, **arc(0.27)).lathe([[0.27, -0.4], [0, -0.4]], (0, 0.43, 0), (1, 0, 0), 13, **arc(0.27))
    t.tray('lid inside', 'lining', 'brown', b).block((0, 0.432, 0), (0.39, 0.006, 0.26), 0.003)
    for x in (-0.36, -0.12, 0.12, 0.36):
        t.metal('lid bands', 'gold', b).lathe([[0.265, x - 0.035], [0.284, x - 0.03], [0.284, x + 0.03], [0.265, x + 0.035]], (0, 0.43, 0), (1, 0, 0), 13, **arc(0.28))
    t.metal('lid rim', 'gold', b).rim((0, 0.445, 0), (0.43, 0.3, 0.016), 0.045, 0.03, turn(-90, 0, 0), edge=0.005)
    t.paint('lock', 'red', b).block((0, 0.435, 0.315), (0.075, 0.075, 0.028), 0.02)
    t.lamp((0, 0.455, 0.343), (0, 0, 1), 0.02, 'cyan', b)
    t.metal('lock slot', 'black', b, True).block((0, 0.405, 0.343), (0.008, 0.02, 0.004), 0.002)
    t.metal('handles', 'dark').pipe([[0.42, 0.27, -0.1], [0.48, 0.25, -0.08], [0.49, 0.22, 0], [0.48, 0.25, 0.08], [0.42, 0.27, 0.1]], 0.014, 8, both=True)
    return t


def rune_stone():
    t = Thing('rune', 'Rune stone', 'hall', cell=0.016, lamps=[[0, 1.0, 0.4, 1.4, '#50e0ff']], about='Older than the company. Somebody has clamped a reader on it.')
    lean = turn(-3, 8, 4)
    t.rock('stone', 1500, box((0, 0.85, 0), (0.36, 0.95, 0.17), 0.08, lean).within(region(lambda P: P[:, 1] + 0.5 * np.abs(P[:, 0] + 0.05) - 1.86, (-1, 0, -1), (1, 2, 1)), k=0.1), facets=95, colour='slate', bumps=0.022, seed=3)
    face = lambda x, y, o=0.0: V(0, 0.85, 0) + lean @ V(x, y - 0.85, 0.172 + o)
    t.rock('foot stones', 700, ell((0.4, 0.05, 0.12), (0.24, 0.16, 0.2)), ell((-0.38, 0.04, 0.16), (0.28, 0.14, 0.2)), ell((0.05, 0.02, 0.32), (0.26, 0.1, 0.16)), facets=60, colour='slate', bumps=0.03, seed=8)
    s = t.tray('runes', 'rune', 'cyan')
    s.cell = 'stele'
    s.paper(face(0, 1.1, 0.022), 0.46, 0.92, lean)
    y = 0.52
    t.metal('clamp', 'dark grey').rim(face(0, y, -0.17), (0.43, 0.25, 0.075), 0.05, 0.03, lean @ turn(-90, 0, 0), edge=0.012)
    t.paint('reader', 'white').block(face(0.2, y, 0.09), (0.15, 0.09, 0.05), 0.02, lean)
    t.sticker('reader screen', 'radar', mat='screen').paper(face(0.16, y + 0.012, 0.142), 0.13, 0.1, lean)
    t.metal('reader rim', 'dark', fine=True).rim(face(0.16, y + 0.012, 0.141), (0.073, 0.058, 0.007), 0.01, 0.01, lean, edge=0.003)
    t.lamp(face(0.29, y + 0.03, 0.141), lean @ V(0, 0, 1), 0.02, 'red')
    t.paint('reader keys', 'yellow', fine=True).block(face(0.29, y - 0.035, 0.142), (0.02, 0.013, 0.007), 0.004, lean)
    t.tray('cable', 'rubber', 'red').pipe([face(0.35, y, 0.06), [0.47, 0.42, 0.24], [0.56, 0.12, 0.34], [0.62, 0.035, 0.5], [0.42, 0.03, 0.66], [0.66, 0.03, 0.76]], 0.017, 8)
    t.metal('clamp bolts', 'steel', fine=True).bolts([face(-0.3, y, 0.1), face(-0.18, y, 0.1)], lean @ V(0, 0, 1), 0.024, 0.02)
    return t


def door():
    t = Thing('door', 'Rolling door', 'hall', cell=0.02, lamps=[[1.05, 2.5, 0.5, 1.4, '#ffe060'], [-1.05, 2.5, 0.5, 1.4, '#ffe060']], about='A gear as tall as two dwarves. It rolls aside, behind the wall.')
    c, z = V(0, 1.32, 0), (0, 0, 1)
    n = 11
    for i in range(n):
        a = math.radians(-128 + 256 * i / (n - 1))
        d = V(math.sin(a), math.cos(a), 0)
        t.rock('arch stones', 170, box(c + d * 1.5, (0.375, 0.22, 0.3 + 0.03 * (i % 2)), 0.05, turn(0, 0, -math.degrees(a))), facets=16, colour='slate', cell=0.024, bumps=0.014, seed=i, foot=True)
    t.metal('inner ring', 'dark grey').lathe([[1.17, -0.2], [1.32, -0.2], [1.32, 0.2], [1.3, 0.235], [1.17, 0.235], [1.15, 0.21], [1.15, -0.17]], c, z, 40)
    t.sticker('ring key', 'key', mat='key')
    for i in range(6):  # laid flat on the ring, piece by piece
        for j in range(5):
            u0, u1 = j / 5, (j + 1) / 5
            q = [(math.radians(-150 + 50 * (i + u)), u) for u in (u0, u1)]
            P = [c + V(math.sin(a) * r, math.cos(a) * r, 0.2375) for a, _ in q for r in (1.178, 1.292)]
            t.parts[-1]._add(P, [[0, 0, 1]] * 4, [[0, 1, 3], [0, 3, 2]], None, False, [[q[0][1], 0], [q[0][1], 1], [q[1][1], 0], [q[1][1], 1]])
    t.metal('sill', 'grey').block((0, 0.07, 0), (1.05, 0.07, 0.36), 0.025)
    t.hazard((0, 0.07, 0.3615), 1.9, 0.1)
    t.metal('sill grips', 'dark', fine=True)
    for i in range(-4, 5):
        t.parts[-1].block((i * 0.2, 0.143, 0), (0.05, 0.008, 0.28), 0.004)
    b = t.joint('gear', c, (0, 0, -1), 'roll', amount=2.5, radius=1.2)
    zz = -0.52
    t.paint('gear', 'white', b).lathe([[0, -0.1], [1.0, -0.1], [1.03, -0.08], [1.03, 0.06], [1.0, 0.08], [0.72, 0.08], [0.7, 0.05], [0.0, 0.05]], c + V(0, 0, zz), z, 36)
    for i in range(12):
        a = math.radians(i * 30 + 15)
        d = V(math.sin(a), math.cos(a), 0)
        t.metal('gear teeth', 'dark grey', b).tub([[-0.02, 0.15, 0.085, 0.02], [0.1, 0.1, 0.075, 0.02]], rot=turn(0, 0, -math.degrees(a)), at=c + d * 1.03 + V(0, 0, zz - 0.01))
        t.metal('gear bolts', 'steel', b, True).bolts([c + V(math.sin(a) * 0.86, math.cos(a) * 0.86, zz + 0.08)], z, 0.035, 0.024)
    t.paint('gear ring', 'red', b).lathe([[0.6, 0.05], [0.6, 0.085], [0.62, 0.1], [0.7, 0.1], [0.72, 0.085]], c + V(0, 0, zz), z, 32)
    t.sticker('gear knot', 'knot', b).paper(c + V(0, 0, zz + 0.053), 0.82, 0.82)
    t.metal('hub', 'gold', b).lathe([[0.24, 0.04], [0.24, 0.09], [0.2, 0.13], [0.0, 0.13]], c + V(0, 0, zz), z, 8)
    t.lamp(c + V(0, 0, zz + 0.13), z, 0.09, 'cyan', b)
    for s in (1, -1):
        t.metal('lamp arms', 'dark grey').pipe([[1.05 * s, 2.42, 0.2], [1.06 * s, 2.46, 0.33], [1.05 * s, 2.44, 0.4]], 0.03, 8)
        t.lamp((1.05 * s, 2.42, 0.42), (0, -0.35, 1), 0.085)
    t.horns((0.0, 2.93, 0.24), 0.62, lift=0.12)
    t.paint('crest', 'red').tub([[-0.13, 0.17, 0.07, 0.03], [0.15, 0.13, 0.06, 0.03]], at=(0, 2.94, 0.24))
    t.sticker('crest rune', 'runes').paper((0, 2.95, 0.309), 0.2, 0.1, turn(-2, 0, 0))
    return t


def alarm():
    t = Thing('alarm', 'Alarm horn', 'hall', lamps=[[0, 0.72, 0.2, 1.0, '#ff3010']], blink=True, about='When it sounds, everyone runs. Nobody agrees which way. The lamp turns.')
    t.metal('foot', 'grey').tub([[0, 0.3, 0.26, 0.08], [0.05, 0.3, 0.26, 0.08], [0.075, 0.25, 0.21, 0.07]])
    t.paint('compressor', 'white').block((0, 0.25, 0), (0.23, 0.185, 0.18), 0.05)
    t.paint('compressor band', 'orange').block((0, 0.36, 0), (0.234, 0.025, 0.184), 0.018)
    t.dial((-0.1, 0.24, 0.181), (0, 0, 1), 0.055)
    t.metal('compressor grille', 'dark', fine=True)
    for i in range(4):
        t.parts[-1].block((0.1, 0.18 + i * 0.035, 0.178), (0.075, 0.009, 0.014), 0.004)
    t.hazard((0, 0.105, 0.181), 0.3, 0.04)
    t.metal('neck', 'dark grey').lathe([[0.075, 0.43], [0.075, 0.46], [0.05, 0.47], [0.05, 0.56]], sides=14)
    # the horn: out of the box, back over the shoulder and forwards
    H = np.array([[0, 0.55, 0.02, 0.05], [0, 0.68, -0.05, 0.055], [0, 0.84, -0.22, 0.066], [0, 1.06, -0.3, 0.082], [0, 1.27, -0.2, 0.102], [0, 1.37, 0.04, 0.128], [0, 1.36, 0.28, 0.158]], float)
    t.paint('horn', 'bone').sweep(H, side=(1, 0, 0), sides=16, seg=5)
    S = spline(H, 6)
    for i, w in ((5, 3), (14, 2), (23, 2), (31, 3)):
        r = S[i : i + w].copy()
        r[:, 3] *= 1.13
        t.metal('horn bands', 'gold').sweep(r, side=(1, 0, 0), sides=16, curve=False)
    d = unit(S[-1, :3] - S[-3, :3])
    t.metal('bell', 'gold').lathe([[0.158, -0.03], [0.176, 0.0], [0.2, 0.06], [0.27, 0.13], [0.28, 0.145], [0.265, 0.15], [0.19, 0.07], [0.15, 0.02], [0.05, -0.02], [0, -0.02]], S[-1, :3], d, 24, soft=50)
    t.tray('bell inside', 'lining', 'black').lathe([[0.155, 0.03], [0, 0.0]], S[-1, :3], d, 20)
    t.metal('horn stay', 'dark').pipe([[0, 0.42, -0.12], [0, 0.7, -0.2], [0, 0.96, -0.23]], 0.02, 8)
    b = t.joint('beacon', (0, 0.6, 0.12), (0, 1, 0), 'spin', rate=0.9)
    t.metal('beacon foot', 'dark').lathe([[0.07, 0.43], [0.07, 0.47], [0.055, 0.48], [0, 0.48]], (0, 0, 0.115), sides=14)
    t.light('beacon', 'red', fine=False).lathe([[0.052, 0.48], [0.056, 0.56], [0.04, 0.6], [0, 0.612]], (0, 0, 0.115), sides=14, soft=60)
    t.metal('beacon shade', 'dark', b).lathe([[0.062, 0.485], [0.066, 0.565], [0.048, 0.608]], (0, 0, 0.115), sides=7, span=(100, 260), soft=80)
    return t


ALL = [tankard, keg, anvil, furnace, table, chest, rune_stone, door, alarm]
