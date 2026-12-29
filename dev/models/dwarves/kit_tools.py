# What a space dwarf carries. Handles run up y from 0; things that are aimed point along +z.
import math

import numpy as np

from engine import V, turn, unit
from solid import Thing

DIAMOND = [[1, 0], [0.25, 1], [-1, 0.55], [-1, -0.55], [0.25, -1]]


def grip(t, y0, y1, r=0.03, colour='red', n=7, bone='base'):
    """Rubber rings to hold on to."""
    p = [[r * 0.8, y0]]
    for i in range(n):
        a, h = y0 + (y1 - y0) * i / n, (y1 - y0) / n
        p += [[r * 0.9, a + h * 0.04], [r * 1.12, a + h * 0.25], [r * 1.12, a + h * 0.72], [r * 0.9, a + h * 0.96]]
    t.tray('grip', 'rubber', colour, bone).lathe(p + [[r * 0.8, y1]], sides=12, soft=60)


def pick():
    t = Thing('pick', 'Power pick', 'tools', stand='lean', about='Red crescent head with a piston behind it. Every swing lands twice.')
    t.metal('haft', 'dark grey').bar((0, 0.03, 0), (0, 0.84, 0), 0.021, sides=12)
    grip(t, 0.07, 0.31)
    grip(t, 0.47, 0.62, colour='brown', n=4)
    t.paint('pommel', 'white').block((0, 0.03, 0), (0.034, 0.03, 0.026), 0.012)
    t.metal('collar', 'grey').lathe([[0.03, 0.66], [0.042, 0.68], [0.042, 0.75], [0.034, 0.77], [0.034, 0.8]], sides=14)
    t.paint('housing', 'white').block((0, 0.86, -0.006), (0.062, 0.078, 0.05), 0.016)
    t.paint('housing stripe', 'orange').block((0, 0.823, -0.006), (0.065, 0.013, 0.053), 0.005)
    t.metal('housing bolts', 'steel', fine=True).bolts([(x, y, 0.044) for x in (-0.043, 0.043) for y in (0.8, 0.918)], (0, 0, 1), 0.0075, 0.007).bolts([(x, y, -0.056) for x in (-0.043, 0.043) for y in (0.8, 0.918)], (0, 0, -1), 0.0075, 0.007)
    t.lamp((0, 0.872, 0.043), (0, 0, 1), 0.021)
    t.metal('piston', 'grey').bar((0, 0.9, -0.05), (0, 0.9, -0.13), 0.034, 0.006, 14)
    t.paint('piston cap', 'red').bar((0, 0.9, -0.12), (0, 0.9, -0.155), 0.04, 0.008, 14)
    t.tray('hose', 'rubber', 'navy').pipe([[0, 0.9, -0.14], [0.03, 0.84, -0.17], [0.045, 0.74, -0.1], [0.03, 0.69, -0.02]], 0.0095, 7)

    def row(k, fat=1.0):
        w = 0.058 * (1 - 0.66 * abs(k) ** 2.1) * fat
        return [0.43 * k, 0.945 + 0.03 - 0.165 * k * k, 0, w, 0.03 * (1 - 0.6 * abs(k) ** 1.6) * fat]

    six = [[1, 0], [0.5, 1], [-0.5, 1], [-1, 0], [-0.5, -1], [0.5, -1]]
    t.paint('head', 'red').sweep([row(k) for k in np.linspace(-0.7, 0.7, 13)], six, (0, 1, 0), curve=False)
    e = lambda s: [row(k * s, 1.12 if k < 0.98 else 0.4) for k in np.linspace(0.64, 1, 7)]
    t.metal('points', 'steel').sweep(e(1), six, (0, 1, 0), curve=False).sweep(e(-1), six, (0, 1, 0), curve=False)
    t.metal('head clamp', 'dark').block((0, 0.965, 0), (0.05, 0.062, 0.037), 0.012)
    return t


def hammer():
    t = Thing('hammer', 'Power hammer', 'tools', stand='lean', about='The one from the drawing, rebuilt to be cheap enough to put in every hand.')
    t.paint('end', 'white').block((0, 0.095, 0), (0.033, 0.095, 0.019), 0.012)
    t.metal('end holes', 'dark', fine=True).bar((0, 0.035, -0.0205), (0, 0.035, 0.0205), 0.0095, 0.001, 10).bar((0, 0.075, -0.0205), (0, 0.075, 0.0205), 0.0075, 0.001, 10)
    grip(t, 0.185, 0.42, n=8)
    t.metal('collar', 'grey').lathe([[0.026, 0.415], [0.042, 0.425], [0.042, 0.505], [0.034, 0.515], [0.034, 0.6]], sides=16)
    y, x = 0.64, (1, 0, 0)
    t.paint('head', 'white').lathe([[0.066, -0.235], [0.0735, -0.225], [0.0735, 0.12], [0.068, 0.128]], (0, y, 0), x, 24)
    t.metal('face', 'dark grey').lathe([[0.06, 0.118], [0.08, 0.128], [0.08, 0.175], [0.068, 0.188], [0, 0.188]], (0, y, 0), x, 22)
    t.metal('back', 'grey').lathe([[0, -0.262], [0.05, -0.262], [0.068, -0.248], [0.068, -0.225]], (0, y, 0), x, 22)
    t.metal('rings', 'dark', fine=True).lathe([[0.0735, 0.066], [0.0765, 0.068], [0.0765, 0.076], [0.0735, 0.078]], (0, y, 0), x, 24).lathe([[0.0735, -0.186], [0.0765, -0.184], [0.0765, -0.176], [0.0735, -0.174]], (0, y, 0), x, 24)
    for a in (0, 180):
        t.paint('marks', 'red', fine=True).lathe([[0.0755, -0.075], [0.0755, 0.035]], (0, y, 0), x, 6, span=(a - 20, a + 22)).lathe([[0.0755, -0.165], [0.0755, -0.115]], (0, y, 0), x, 6, span=(a - 34, a + 8))
    for a in range(0, 360, 60):
        w = turn(a + 30, 0, 0) @ V(0, 1, 0)
        t.metal('bolts', 'steel', fine=True).bolts([V(-0.205, y, 0) + w * 0.0735, V(0.095, y, 0) + w * 0.0735], w, 0.0085, 0.007)
    return t


def drill():
    t = Thing('drill', 'Rock drill', 'tools', stand='aim', lamps=[[0, 0.15, 0.24, 0.6, '#ffe060']], about='Two hands and a lot of noise. The bit turns.')
    z = (0, 0, 1)
    t.paint('body', 'white').lathe([[0, -0.27], [0.07, -0.27], [0.096, -0.24], [0.096, 0.08], [0.088, 0.1]], (0, 0, 0), z, 24)
    t.paint('body ring', 'red').lathe([[0.096, -0.2], [0.102, -0.196], [0.102, -0.164], [0.096, -0.16]], (0, 0, 0), z, 24)
    t.sticker('body stripes', 'hazard2').band((0, 0, 0.035), z, 0.0975, 0.05, 5, 4)
    t.metal('gearbox', 'grey').lathe([[0.09, 0.09], [0.112, 0.105], [0.112, 0.165], [0.085, 0.2], [0.07, 0.215], [0.07, 0.25], [0.05, 0.25]], (0, 0, 0), z, 22)
    t.metal('gearbox bolts', 'steel', fine=True)
    for a in range(0, 360, 45):
        w = turn(0, 0, a) @ V(0, 1, 0)
        t.parts[-1].bolts([w * 0.112 + V(0, 0, 0.135)], w, 0.01, 0.007)
    b = t.joint('bit', (0, 0, 0), z, 'spin', rate=1.4)
    t.metal('chuck', 'dark', b).lathe([[0.056, 0.24], [0.056, 0.285], [0.07, 0.292], [0.07, 0.31], [0.045, 0.32]], (0, 0, 0), z, 6)
    t.metal('bit', 'steel', b).lathe([[0.052, 0.31], [0.043, 0.45], [0.026, 0.62], [0.0, 0.76]], (0, 0, 0), z, 16)
    s = np.linspace(0, 1, 60)
    r = np.interp(0.32 + 0.41 * s, [0.31, 0.45, 0.62, 0.76], [0.052, 0.043, 0.026, 0.002]) + 0.013 * (1 - s * 0.7)
    a = s * math.tau * 4.2
    t.metal('bit flute', 'dark grey', b).sweep(np.column_stack([np.cos(a) * r, np.sin(a) * r, 0.32 + 0.41 * s, 0.015 * (1 - 0.65 * s), 0.012 * (1 - 0.6 * s)]), [[1, 0], [0, 1], [-1, 0], [0, -1]], (0, 0, 1), curve=False)
    # handles
    t.tray('rear handle', 'rubber', 'dark').pipe([[0, 0.05, -0.26], [0, 0.09, -0.36], [0, 0.02, -0.44], [0, -0.09, -0.42], [0, -0.13, -0.33], [0, -0.06, -0.25]], 0.021, 9)
    t.paint('trigger', 'red', fine=True).block((0, -0.01, -0.385), (0.01, 0.03, 0.018), 0.006)
    t.metal('side arm', 'grey').bar((0.09, 0.02, 0.0), (0.15, 0.03, 0.0), 0.017, sides=10)
    t.tray('side handle', 'rubber', 'red').lathe([[0, 0], [0.018, 0], [0.024, 0.01], [0.021, 0.05], [0.025, 0.1], [0.02, 0.125], [0, 0.13]], (0.14, 0.028, 0), (1, 0.12, 0), 12)
    # tank on the other side, hose, lamp, dial, louvres
    t.paint('tank', 'orange').lathe([[0, -0.21], [0.026, -0.205], [0.038, -0.185], [0.038, -0.03], [0.026, -0.008], [0, 0]], (-0.128, 0.0, 0.02), z, 14, soft=50)
    t.metal('tank bands', 'dark', fine=True).hoop((-0.128, 0, -0.03), z, 0.039, 0.005, 14, 6).hoop((-0.128, 0, -0.14), z, 0.039, 0.005, 14, 6)
    t.tray('hose', 'rubber', 'navy').pipe([[-0.128, 0, 0.015], [-0.13, 0.03, 0.07], [-0.1, 0.07, 0.11], [-0.07, 0.085, 0.13]], 0.011, 7)
    t.lamp((0, 0.135, 0.12), z, 0.03)
    t.paint('lamp stalk', 'white').block((0, 0.115, 0.09), (0.028, 0.03, 0.035), 0.01)
    t.dial((0, 0.088, -0.1), (0, 1, -0.25), 0.026)
    for x in (1, -1):
        t.metal('louvres', 'dark grey', fine=True)
        for i in range(4):
            t.parts[-1].block((0.092 * x, 0.02 - 0.0, -0.13 + i * 0.022), (0.012, 0.035, 0.006), 0.003)
    return t


def axe():
    t = Thing('axe', 'Hot axe', 'tools', stand='lean', lamps=[[0.2, 0.7, 0, 0.7, '#ff7a20']], about='A bearded axe whose edge glows. The battery is the counterweight.')
    t.metal('haft', 'dark grey').bar((0, 0.03, 0), (0, 0.9, 0), 0.02, sides=12)
    grip(t, 0.08, 0.34, colour='brown', n=9)
    t.paint('pommel', 'red').ball((0, 0.035, 0), 0.034, 12, 8)
    for y in (0.4, 0.46):
        t.paint('haft bands', 'navy').lathe([[0.02, y], [0.027, y + 0.004], [0.027, y + 0.032], [0.02, y + 0.036]], sides=12)
    out = [[0.02, 0.63], [0.075, 0.6], [0.1, 0.52], [0.14, 0.435], [0.2, 0.44], [0.248, 0.53], [0.27, 0.64], [0.264, 0.75], [0.232, 0.85], [0.18, 0.9], [0.115, 0.845], [0.02, 0.83]]
    t.metal('blade', 'dark').blade(out, thick=0.018, edge=0.03)
    t.paint('blade plate', 'navy').blade([[0.02, 0.66], [0.1, 0.645], [0.15, 0.6], [0.175, 0.7], [0.155, 0.795], [0.1, 0.79], [0.02, 0.805]], thick=0.0245, edge=0.006)
    edge = [[0.142, 0.422, 0], [0.206, 0.426, 0], [0.26, 0.525, 0], [0.284, 0.64, 0], [0.277, 0.754, 0], [0.242, 0.862, 0], [0.178, 0.916, 0]]
    t.light('hot edge', 'amber', fine=False).sweep([[*p, w, 0.009] for p, w in zip(edge, (0.006, 0.017, 0.021, 0.022, 0.021, 0.017, 0.005))], [[1, 0], [0, 1], [-1, 0], [0, -1]], (1, 0, 0), seg=4)
    t.sticker('blade runes', 'runes').paper((0.092, 0.722, 0.0252), 0.105, 0.05).paper((0.092, 0.722, -0.0252), 0.105, 0.05, turn(0, 180, 0))
    t.metal('socket', 'grey').block((0, 0.73, 0), (0.038, 0.12, 0.034), 0.014)
    t.paint('battery', 'orange').block((-0.085, 0.73, 0), (0.05, 0.075, 0.042), 0.018)
    t.metal('battery straps', 'dark', fine=True).block((-0.085, 0.765, 0), (0.053, 0.009, 0.045), 0.004).block((-0.085, 0.695, 0), (0.053, 0.009, 0.045), 0.004)
    t.lamp((-0.137, 0.73, 0), (-1, 0, 0), 0.016, 'cyan')
    t.tray('wire', 'rubber', 'red').pipe([[-0.09, 0.805, 0], [-0.06, 0.86, 0.01], [0.0, 0.875, 0.012], [0.05, 0.845, 0.012]], 0.0075, 7)
    t.metal('top spike', 'steel').lathe([[0.022, 0], [0.022, 0.02], [0, 0.085]], (0, 0.88, 0), sides=8)
    return t


def rivet_gun():
    t = Thing('rivet', 'Rivet gun', 'tools', stand='aim', about='Made for hulls. Works on other things too. The drum turns.')
    z = (0, 0, 1)
    t.paint('body', 'white').block((0, 0, -0.04), (0.052, 0.062, 0.17), 0.02)
    t.paint('body side', 'tan').block((0, -0.004, -0.03), (0.0555, 0.035, 0.12), 0.012)
    t.paint('body nose', 'red').block((0, 0, 0.122), (0.056, 0.066, 0.022), 0.012)
    t.metal('barrel', 'dark').lathe([[0.03, 0.13], [0.03, 0.33], [0.024, 0.335]], (0, 0.012, 0), z, 16)
    t.metal('shroud', 'grey').lathe([[0.03, 0.14], [0.044, 0.145], [0.044, 0.26], [0.03, 0.265]], (0, 0.012, 0), z, 8)
    t.metal('muzzle', 'steel').lathe([[0.03, 0.31], [0.04, 0.316], [0.04, 0.36], [0.033, 0.366], [0.018, 0.366], [0.018, 0.34], [0, 0.34]], (0, 0.012, 0), z, 16)
    t.light('shroud slots', 'amber').block((0.0425, 0.012, 0.2), (0.003, 0.007, 0.036), 0.002, both=True)
    b = t.joint('drum', (0, -0.085, 0.03), z, 'spin', rate=0.16)
    t.metal('drum', 'grey', b).lathe([[0, -0.052], [0.078, -0.052], [0.088, -0.042], [0.088, 0.042], [0.078, 0.052], [0.0, 0.052]], (0, -0.085, 0.03), z, 20)
    for a in range(0, 360, 45):
        w = turn(0, 0, a) @ V(0, 1, 0)
        t.metal('drum rivets', 'gold', b, True).lathe([[0.012, 0], [0.012, 0.006], [0.006, 0.013], [0, 0.013]], V(0, -0.085, 0.082) + w * 0.056, z, 8)
        t.metal('drum ribs', 'dark', b, True).block(V(0, -0.085, 0.03) + w * 0.088, (0.008, 0.005, 0.03), 0.002, turn(0, 0, a))
    t.paint('drum hub', 'red', b).lathe([[0.026, 0.05], [0.026, 0.06], [0.016, 0.068], [0, 0.068]], (0, -0.085, 0.03), z, 12)
    g = turn(18, 0, 0)
    t.tray('hand grip', 'rubber', 'brown').block((0, -0.115, -0.14), (0.026, 0.075, 0.034), 0.016, g)
    t.paint('grip foot', 'white').block((0, -0.187, -0.163), (0.032, 0.014, 0.042), 0.01, g)
    t.paint('trigger', 'red', fine=True).block((0, -0.078, -0.09), (0.008, 0.024, 0.01), 0.005)
    t.metal('trigger guard', 'dark', fine=True).pipe([[0, -0.06, -0.06], [0, -0.105, -0.066], [0, -0.118, -0.1], [0, -0.108, -0.125]], 0.006, 6)
    t.paint('sight rail', 'navy').block((0, 0.072, -0.02), (0.016, 0.013, 0.12), 0.006)
    t.lamp((0, 0.088, 0.105), z, 0.021)
    t.metal('air flask', 'orange').bar((0, 0.02, -0.2), (0, 0.02, -0.33), 0.036, 0.014, 16)
    t.metal('air valve', 'steel', fine=True).bar((0, 0.02, -0.325), (0, 0.02, -0.35), 0.014, 0.003, 10)
    t.sticker('body number', 'number').paper((0.0562, -0.004, -0.095), 0.05, 0.05, turn(0, 90, 0), True)
    return t


def lantern():
    t = Thing('lantern', 'Miner\'s lantern', 'tools', lamps=[[0, 0.2, 0, 2.2, '#ffd24a']], about='Hang it, carry it, put it down. The handle swings.')
    t.metal('foot', 'dark grey').lathe([[0, 0], [0.1, 0], [0.106, 0.008], [0.106, 0.03], [0.09, 0.044], [0.09, 0.07], [0.075, 0.08], [0, 0.08]], sides=20)
    t.paint('foot band', 'red').lathe([[0.09, 0.045], [0.095, 0.048], [0.095, 0.066], [0.09, 0.069]], sides=20)
    t.light('flame', 'yellow', fine=False).lathe([[0.02, 0.08], [0.046, 0.1], [0.052, 0.17], [0.046, 0.25], [0.02, 0.27], [0, 0.27]], sides=14, soft=60)
    t.tray('lantern glass', 'glass', '#ffffff').lathe([[0.078, 0.08], [0.082, 0.17], [0.078, 0.28]], sides=20, soft=60)
    for a in range(0, 360, 60):
        w = turn(0, a, 0) @ V(0, 0, 1)
        t.metal('cage', 'dark').pipe([w * 0.09 + V(0, 0.06, 0), w * 0.098 + V(0, 0.175, 0), w * 0.09 + V(0, 0.29, 0)], 0.0065, 6)
    t.metal('cage hoop', 'dark').hoop((0, 0.175, 0), (0, 1, 0), 0.098, 0.006, 20, 6)
    t.paint('cap', 'white').lathe([[0.07, 0.28], [0.104, 0.284], [0.108, 0.3], [0.092, 0.33], [0.05, 0.352], [0.035, 0.356], [0.035, 0.38], [0, 0.384]], sides=20, soft=45)
    t.paint('cap ring', 'orange').lathe([[0.104, 0.284], [0.112, 0.288], [0.112, 0.3], [0.104, 0.304]], sides=20)
    t.metal('cap vents', 'dark', fine=True)
    for a in range(30, 390, 60):
        w = turn(0, a, 0) @ V(0, 0, 1)
        t.parts[-1].block(w * 0.079 + V(0, 0.338, 0), (0.016, 0.005, 0.01), 0.003, turn(0, a, 0))
    b = t.joint('handle', (0, 0.3, 0), (1, 0, 0), 'swing', amount=16, every=2.6)
    t.metal('handle', 'grey', b).pipe([[-0.108, 0.3, 0], [-0.125, 0.37, 0], [-0.075, 0.455, 0], [0, 0.478, 0], [0.075, 0.455, 0], [0.125, 0.37, 0], [0.108, 0.3, 0]], 0.0075, 7)
    t.tray('handle grip', 'rubber', 'red', b).pipe([[-0.045, 0.47, 0], [0, 0.479, 0], [0.045, 0.47, 0]], 0.0145, 9)
    t.metal('handle pins', 'steel', fine=True).bar((0.1, 0.3, 0), (0.118, 0.3, 0), 0.013, 0.003, 10, both=True)
    return t


def charge():
    t = Thing('charge', 'Blasting charge', 'tools', lamps=[[0, 0.31, 0.05, 0.5, '#ff3010']], blink=True, about='Three red sticks, a timer and magnet feet. Put it down and walk away quickly.')
    for x, z in ((-0.062, 0.0), (0.0, 0.0), (0.062, 0.0)):
        t.paint('sticks', 'red').lathe([[0, 0.03], [0.032, 0.03], [0.034, 0.034], [0.034, 0.265], [0.03, 0.27], [0, 0.27]], (x, 0, z), sides=14)
        t.paint('stick caps', 'light tan').lathe([[0.034, 0.25], [0.036, 0.252], [0.036, 0.272], [0.026, 0.284], [0, 0.284]], (x, 0, z), sides=14)
    t.metal('straps', 'dark')
    for y in (0.075, 0.225):
        t.parts[-1].block((0, y, 0), (0.104, 0.013, 0.042), 0.012)
    t.metal('back plate', 'grey').block((0, 0.15, -0.045), (0.1, 0.13, 0.012), 0.01)
    t.metal('feet', 'dark grey').tub([[0, 0.028, 0.055, 0.02], [0.02, 0.028, 0.055, 0.02], [0.034, 0.02, 0.045, 0.018]], at=(0.07, 0, 0), both=True)
    t.paint('timer', 'white').block((0, 0.15, 0.052), (0.062, 0.05, 0.024), 0.012)
    t.metal('timer frame', 'dark', fine=True).rim((0, 0.166, 0.075), (0.046, 0.022, 0.006), 0.007, 0.006, edge=0.003)
    t.sticker('timer screen', 'timer', mat='screen').paper((0, 0.166, 0.078), 0.08, 0.034)
    t.paint('timer keys', 'red', fine=True).block((-0.032, 0.122, 0.077), (0.011, 0.009, 0.006), 0.003)
    t.paint('timer keys two', 'yellow', fine=True).block((-0.004, 0.122, 0.077), (0.011, 0.009, 0.006), 0.003).block((0.024, 0.122, 0.077), (0.011, 0.009, 0.006), 0.003)
    t.tray('wires', 'rubber', 'yellow').pipe([[-0.062, 0.28, 0], [-0.055, 0.325, 0.02], [-0.02, 0.32, 0.055], [-0.03, 0.2, 0.06]], 0.0055, 6)
    t.tray('wires two', 'rubber', 'navy').pipe([[0.062, 0.28, 0], [0.07, 0.33, 0.02], [0.035, 0.325, 0.055], [0.036, 0.2, 0.06]], 0.0055, 6)
    t.tray('wires three', 'rubber', 'orange').pipe([[0, 0.28, 0], [0.012, 0.31, 0.02], [0.008, 0.28, 0.05], [0.004, 0.2, 0.06]], 0.0055, 6)
    t.lamp((0, 0.29, 0.0), (0, 1, 0), 0.018, 'red')
    return t


def finder():
    t = Thing('finder', 'Ore finder', 'tools', stand='aim', lamps=[[0, 0.05, -0.12, 0.5, '#50e0ff']], about='Points at what is worth digging. The dish turns, the screen lies a little.')
    z = (0, 0, 1)
    t.paint('body', 'white').block((0, 0, -0.02), (0.07, 0.05, 0.1), 0.02)
    t.paint('body trim', 'navy').block((0, -0.03, -0.02), (0.074, 0.013, 0.104), 0.01)
    r = turn(-52, 0, 0) @ turn(0, 180, 0)
    t.paint('screen box', 'tan').block((0, 0.078, -0.062), (0.072, 0.052, 0.022), 0.012, r)
    t.metal('screen rim', 'dark', fine=True).rim(V(0, 0.078, -0.062) + r @ V(0, 0, 0.023), (0.058, 0.041, 0.006), 0.008, 0.01, r, edge=0.003)
    t.sticker('ore screen', 'radar', mat='screen').paper(V(0, 0.078, -0.062) + r @ V(0, 0, 0.0245), 0.1, 0.068, r)
    t.tray('grip', 'rubber', 'red').lathe([[0, -0.2], [0.028, -0.2], [0.033, -0.19], [0.027, -0.15], [0.032, -0.1], [0.027, -0.05], [0.027, -0.03]], (0, 0, -0.03), sides=12, soft=60)
    b = t.joint('dish', (0, 0, 0), z, 'spin', rate=0.3)
    t.metal('neck', 'grey').lathe([[0.03, 0.07], [0.03, 0.11], [0.022, 0.116], [0.022, 0.14]], (0, 0, 0), z, 14)
    t.paint('dish', 'orange', b).lathe([[0.02, 0.13], [0.06, 0.142], [0.09, 0.17], [0.102, 0.205], [0.096, 0.205], [0.082, 0.176], [0.055, 0.154], [0, 0.148]], (0, 0, 0), z, 20, soft=50)
    t.metal('feeler', 'steel', b).bar((0, 0, 0.14), (0, 0, 0.225), 0.006, 0.001, 6)
    t.light('feeler tip', 'cyan', b).ball((0, 0, 0.235), 0.016, 12, 6)
    for a in (0, 120, 240):
        w = turn(0, 0, a) @ V(0, 1, 0)
        t.metal('dish struts', 'dark', b, True).pipe([w * 0.09 + V(0, 0, 0.195), V(0, 0, 0.228)], 0.0035, 5, curve=False)
    t.metal('aerial', 'dark', fine=True).pipe([[0.052, 0.04, -0.06], [0.056, 0.16, -0.065], [0.066, 0.26, -0.075]], 0.004, 6)
    t.light('aerial tip', 'red').ball((0.066, 0.266, -0.076), 0.01, 10, 6)
    t.dial((-0.071, 0.012, -0.02), (-1, 0, 0), 0.026)
    t.paint('knob', 'red', fine=True).bar((0.068, 0.01, -0.03), (0.088, 0.01, -0.03), 0.02, 0.004, 12)
    return t


def flask():
    t = Thing('flask', 'Air flask', 'tools', about='Ten minutes of breath. Every dwarf counts them.')
    t.paint('bottle', 'white').lathe([[0, 0.02], [0.05, 0.02], [0.082, 0.045], [0.088, 0.08], [0.088, 0.27], [0.076, 0.315], [0.045, 0.345], [0.03, 0.35]], sides=22, soft=50)
    t.paint('bottle band', 'yellow').lathe([[0.088, 0.1], [0.0905, 0.102], [0.0905, 0.17], [0.088, 0.172]], sides=22)
    t.sticker('bottle mark', 'arrow').band((0, 0.136, 0), (0, 1, 0), 0.0915, 0.05, 5, 4)
    t.metal('foot', 'dark grey').lathe([[0, 0], [0.076, 0], [0.084, 0.01], [0.084, 0.034], [0.07, 0.044]], sides=20)
    t.metal('neck', 'grey').lathe([[0.03, 0.345], [0.036, 0.35], [0.036, 0.372], [0.024, 0.378], [0.024, 0.41], [0, 0.41]], sides=12)
    t.paint('tap', 'red').lathe([[0, -0.012], [0.04, -0.012], [0.044, -0.004], [0.044, 0.006], [0.036, 0.012], [0, 0.012]], (0, 0.42, 0), sides=6)
    t.dial((0, 0.388, 0.034), (0, 0.15, 1), 0.026)
    t.metal('gauge pipe', 'grey').bar((0, 0.385, 0), (0, 0.388, 0.03), 0.011, 0.002, 8)
    t.metal('guard', 'dark').pipe([[-0.07, 0.325, 0], [-0.082, 0.42, 0], [-0.05, 0.468, 0], [0.05, 0.468, 0], [0.082, 0.42, 0], [0.07, 0.325, 0]], 0.008, 7)
    t.tray('hose', 'rubber', 'navy').pipe([[-0.02, 0.385, 0], [-0.065, 0.385, 0.03], [-0.115, 0.33, 0.045], [-0.118, 0.2, 0.05], [-0.095, 0.12, 0.05]], 0.011, 8)
    t.paint('mouthpiece', 'red', fine=True).bar((-0.099, 0.14, 0.05), (-0.09, 0.075, 0.05), 0.017, 0.004, 10)
    return t


ALL = [pick, hammer, drill, axe, rivet_gun, lantern, charge, finder, flask]
