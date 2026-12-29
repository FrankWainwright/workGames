# Mixes of A (work suit), B (powered armour) and E (wearable digger). All of them stand in the same pose with the same
# joints, so a mix picks the parts it wants from each and dyes them. One leads, the other two lend:
#   G  A leads: bubble helmet, chest screen, thruster pack; B's plates and shoulders; E's arms, rams and slewing ring
#   H  B leads: light bar, copper beard, reactor; E's limbs and rams; A's hoses, magnet soles and thrusters
#   I  E leads: digger body, limbs and counterweight; a new helmet with a window over B's beard; A's thrusters and wrist screens
import numpy as np

import suits
import suits2
from engine import V, region, turn, unit
from solid import INK
from suits import Suit, X, Y, oct_

HELM_A = 'helmet, visor frame, glass, lining, face*, eyes, brows, moustache, beard, headband*, crest, lamp house, lamps, ear pods, ear rings, status lights, aerial, aerial tip, neck ring, neck latches'
SCREEN = 'control box, control dark, display, control knobs, control lights'
HELM_B = 'helmet, slot, visor, eyes, brow, fins, ear pods, status lights'
BEARD_B = 'beard plates, beard vents, beard glow, beard sides'
SHOULDER_B = 'shoulder shells, shoulder edges, shoulder lamp houses, lamps'
ARM_E = 'sleeves, booms, sticks, arm pins, rams barrel, rams rod, arm bands, claw palms, claws, claw tips, claw pins'
WAIST_E = 'slew ring, slew bolts'
LEG_E = 'trousers, thigh beams, shin beams, leg pins, leg rams barrel, leg rams rod'
FOOT_A = 'boots, soles, sole lights, toe clamps'
JETS_A = 'thruster arms, nozzles, burn'


def pick(fn, names, **dye):
    """The parts with these names out of one suit, with some of the paint changed."""
    old = dict(INK)
    INK.update({k.replace('_', ' '): INK.get(v, v) for k, v in dye.items()})
    try:
        S, _ = fn()
    finally:
        INK.clear()
        INK.update(old)
    want = [n.strip() for n in names.split(',')]
    hit = lambda n: any(n == w or w.endswith('*') and n.startswith(w[:-1]) for w in want)
    got = [p for p in S.B.parts if hit(p.name)]
    lost = [w for w in want if not any(p.name == w or w.endswith('*') and p.name.startswith(w[:-1]) for p in got)]
    assert not lost, lost
    return got


def lamps_of(parts, bone):
    """B has lamps on the shoulders only, E on the cab too: keep the ones that hang on this bone."""
    return [p for p in parts if p.name != 'lamps' or bone in next(iter(p.skin(np.array([[0.4, 1.0, 0.0]]))))]


def join(*lots):
    S = Suit()
    for lot in lots:
        S.B.parts += lot
    return S, dict(height=1.42)


def sockets(colour, z=0.24):
    """Where A's hoses go into a chest that has no control box."""
    S = Suit()
    t = S.tray('hose sockets', 'metal', colour, 'chest')
    way = unit(V(0, 0.75, -0.65))
    for s in (1, -1):
        c = V(0.128 * s, 0.77, z)
        t.lathe([[0.0, -0.016], [0.036, -0.016], [0.042, -0.008], [0.042, 0.014], [0.034, 0.022], [0.034, 0.05], [0, 0.05]], c, way, 8, hint=X)
    return S.B.parts


def suitG():
    """White, charcoal, orange: a face you can see, and arms that could lift a car."""
    A = pick(suits.suitA, ', '.join((HELM_A, SCREEN, FOOT_A, JETS_A, 'umbilicals, trousers, thigh shells, shin shells, shin bands, knee pads, pack, pack top, pack dark, pack lights, tanks')))
    B = pick(suits.suitB, 'chest shell, chest plates, bellows, core ring, core, hip shell, hip plates, hip strips, ' + SHOULDER_B, blue_hull='shell', navy_hull='char', pale_hull='shade', warning='hot')
    E = pick(suits2.suitE, ARM_E + ', arm stencils, ' + WAIST_E, plant='shell', coal='hot')
    return join(A, B, E)


def suitH():
    """Navy armour on yellow limbs: no face, only a bar of light and a beard that breathes."""
    B = pick(suits.suitB, ', '.join((HELM_B, BEARD_B, 'chest shell, chest plates, warning strips, core ring, core, bellows, hip shell, hip strips, hip plates, pack, heat fins, heat, stacks, stack glow', SHOULDER_B)), blue_hull='#2a4278', navy_hull='#1d2b52', pale_hull='#7f94bd')
    E = pick(suits2.suitE, ', '.join((ARM_E, 'arm stencils', WAIST_E, LEG_E)))
    A = pick(suits.suitA, FOOT_A + ', umbilicals, ' + JETS_A, shell='#2a4278', shade='#7f94bd', hot='plant')
    return join(B, E, A, sockets('gun', 0.272))


def helmet_window():
    """Flat plates, but with a window: his eyes and nose above, the copper beard below."""
    S = Suit()
    tray = S.tray
    k = 1.46
    ring = lambda y, w, d, z=0.0: [np.array(q) for q in oct_(y, w, d, 0.45, z)]
    S.face(k, (0, 1.142 - 0.122 * k, -0.02), region(lambda P: np.max([np.abs(P[:, 0]) - 0.205, np.abs(P[:, 2]) - 0.205, np.abs(P[:, 0]) + np.abs(P[:, 2]) - 0.33], 0), V(-0.21, 0.9, -0.21), V(0.21, 1.35, 0.21)), keep=('eyes', 'brows', 'moustache', 'headband', 'headband rivets'))
    hd = tray('helmet', 'paint', 'shell', 'head')
    hd.loft([oct_(0.965, 0.2, 0.19, 0.45, -0.01), oct_(1.0, 0.236, 0.228, 0.45, -0.005), oct_(1.068, 0.246, 0.244, 0.45, 0.0)])
    hd.loft([oct_(1.226, 0.246, 0.246, 0.45, 0.0), oct_(1.25, 0.262, 0.262, 0.45, 0.0), oct_(1.3, 0.25, 0.258, 0.45, 0.0), oct_(1.358, 0.18, 0.185, 0.42, -0.03), oct_(1.382, 0.1, 0.11, 0.4, -0.045)])
    lo, hi = ring(1.066, 0.246, 0.244), ring(1.228, 0.246, 0.246)
    # the corners of a ring run: right front (0), front right (1), front left (2), left front (3), then round the back
    back = [3, 4, 5, 6, 7, 0]
    hd.loft([[lo[i] for i in back], [hi[i] for i in back]], False, closed=False)
    tray('lining', 'lining', 'coal', 'head').loft([[lo[i] * [0.94, 1, 0.94] for i in back], [hi[i] * [0.94, 1, 0.94] for i in back]], False, closed=False)
    gl = tray('glass', 'glass', '#ffffff', 'head')
    fr = tray('window frame', 'paint', 'coal', 'head')
    glow = S.light('screen', 'head', 'window light')
    box = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
    for i in (0, 1, 2):
        q = [lo[i], lo[i + 1], hi[i + 1], hi[i]]
        n = unit(np.cross(q[1] - q[0], q[3] - q[0]))
        gl._flat([(q, n if n[2] > 0 else -n)])
        for a, b, r in ((lo[i], lo[i + 1], 0.013), (hi[i], hi[i + 1], 0.013)):
            fr.sweep([[*a, r, r], [*b, r, r]], box, Y, curve=False)
        a, b = hi[i] * [1.012, 1, 1.012] - Y * 0.016, hi[i + 1] * [1.012, 1, 1.012] - Y * 0.016
        glow.sweep([[*(a + (b - a) * 0.05), 0.0055, 0.0055], [*(a + (b - a) * 0.95), 0.0055, 0.0055]], box, Y, curve=False)
    for i in range(4):
        fr.sweep([[*lo[i], 0.0125, 0.0125], [*hi[i], 0.0125, 0.0125]], box, X, curve=False)
    br = tray('brow', 'paint', 'plant', 'head')
    br.loft([[[x, y, z] for x, z in ((0.282 * m, 0.03), (0.282 * m, 0.13 * m), (0.15 * m, 0.292 * m), (-0.15 * m, 0.292 * m), (-0.282 * m, 0.13 * m), (-0.282 * m, 0.03), (-0.22, 0.03), (0.22, 0.03))] for y, m in ((1.232, 1.0), (1.252, 1.02), (1.278, 0.94))])
    lb = tray('work lamps', 'metal', 'coal', 'head')
    for x in (0.15, 0.075):
        lb.block((x, 1.345, 0.162), (0.032, 0.027, 0.03), 0.007, None, True)
        S.light('warm', 'head').block((x, 1.345, 0.183), (0.025, 0.02, 0.012), 0.005, None, True)
    lb.lathe([[0.04, 0], [0.04, 0.016], [0.03, 0.02]], (0, 1.375, -0.06), Y, 14)
    S.light('hot', 'head', 'beacon').lathe([[0.032, 0.018], [0.032, 0.05], [0.022, 0.066], [0, 0.071]], (0, 1.375, -0.06), Y, 14, soft=60)
    pd = tray('ear pods', 'metal', 'gun', 'head')
    pd.lathe([[0.066, 0], [0.066, 0.03], [0.05, 0.044], [0, 0.044]], (0.246, 1.13, -0.05), X, 8, True, hint=Y)
    S.light('hot', 'head', 'status lights').lathe([[0.024, 0.044], [0.018, 0.05], [0, 0.05]], (0.246, 1.13, -0.05), X, 8, True, hint=Y)
    return S.B.parts


def suitI():
    """Yellow plant with a white helmet: his eyes in the window, the beard hung under it."""
    H = helmet_window()
    B = pick(suits.suitB, BEARD_B + ', ' + SHOULDER_B, blue_hull='shell', warning='coal')
    for p in B:  # the beard starts a little lower than it does under the light bar
        if p.name in ('beard plates', 'beard vents', 'beard glow') and p.skin(np.zeros((1, 3))).keys() == {'head'}:
            p.P = [q - V(0, 0.022, 0) for q in p.P]
    E = pick(suits2.suitE, ', '.join((ARM_E, 'arm stencils', WAIST_E, LEG_E, 'bellows, undercarriage, chest frame, vents, hazard, pads, ankle blocks, counterweight, engine, tail lights')))
    A = pick(suits.suitA, 'neck ring, umbilicals, wrist computers, wrist screens, ' + JETS_A, shade='shell', hot='coal')
    return join(H, B, E, A, sockets('gun'))
