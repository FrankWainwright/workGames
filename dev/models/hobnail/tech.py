# Parts that make a machine look like a machine: booms of plate with hard edges and their pipes on the outside, cabs with somebody
# at the controls, power plants that glow through their casing, fins that shed the heat, plates with stripes. Nothing here looks
# like part of an animal, and it should stay that way: the owner likes a machine that stands or moves like one, not a face on it.
import math

import numpy as np
from shapely.geometry import LineString, Point, Polygon

import folk
import organs
from castings import V, X, Y, Z, about, biggest, brick, cast, front, groove, pockets, side, sink, span, tube, union, unit
from organs import patch, rivets, slant


DIM, HEAT = '#4f9db2', '#b04a1c'  # light that is meant to be seen, not to light the place up: strips, rings, hot fins


def outline(L, top, low):
    """The side of a boom with straight edges: top and low are (share of its length, metres off the line)."""
    return Polygon([(k * L, h) for k, h in top] + [(k * L, -h) for k, h in low[::-1]]).buffer(0)


def boom(t, bone, a, b, up, ra, rb, top, low, wide, colour, core='dark iron', cover=(0.12, 0.88), lean=0.0, holes=None, stripe=None, seams=(), slim=0.62, name='booms', pipes=1, glow=None, bolts=True):
    """An arm of plate between two pins: a dark frame that runs right through, and armour bolted round it with hard corners.
    holes: (from, to, how many) windows in the armour that show the frame. stripe: (from, to, colour). pipes: how many hoses run along
    its back. glow: (from, to) a strip of light along its flank. Returns a function from (along, up, across) to a place."""
    F = span(a, b, up)
    L = float(np.linalg.norm(np.asarray(b, float) - np.asarray(a, float)))
    M, o = F
    at = lambda x, y=0.0, z=0.0: M @ V(x, y, z) + o
    W = [(0, wide[0]), (L, wide[1])] if isinstance(wide, (tuple, list)) else wide
    w = max(wide) if isinstance(wide, (tuple, list)) else wide
    full = outline(L, top, low)
    slimmer = [(x, q * slim) for x, q in W] if isinstance(W, list) else W * slim
    # the frame: lower than the armour, with an eye at either end
    f = biggest(full.buffer(-w * 0.14, join_style='mitre')).union(Polygon([(0, ra * 0.8), (L, rb * 0.8), (L, -rb * 0.8), (0, -ra * 0.8)]))
    c = cast(biggest(f.buffer(0)), slimmer, ((0, 0.75), (w * 0.08, 1)))
    c = c + union([tube((0, 0, -w * slim), (0, 0, w * slim), ra), tube((L, 0, -w * slim), (L, 0, w * slim), rb)])
    t.put(c, F, core, bone, name + ' frames', 'metal')
    shell = full.intersection(slant(L, *cover, lean)).difference(Point(0, 0).buffer(ra * 1.16, quad_segs=5)).difference(Point(L, 0).buffer(rb * 1.16, quad_segs=5))
    shell = biggest(shell)
    roll = ((0, 0.74), (w * 0.2, 1))
    m = cast(shell, W, roll)
    if holes:
        k0, k1, n = holes
        reg = biggest(shell.intersection(slant(L, k0, k1, lean)).buffer(-w * 0.34, join_style='mitre'))
        x0, y0, x1, y1 = reg.bounds
        ribs = [[(x - (y1 - y0) * lean, y0 - 1), (x + (y1 - y0) * lean, y1 + 1)] for x in np.linspace(x0, x1, n + 1)[1:-1]]
        m = sink(m, pockets(reg, ribs, w * 0.3, 0.0, 0.02 * w, least=(w * 0.2) ** 2), W, w * (1 - slim) + 0.02, w * 0.1)
    for k in seams:
        m = groove(m, [(k * L - lean * 5, -5, 1), (k * L + lean * 5, 5, 1)], W, w * 0.06, w * 0.06)
    t.put(m, F, colour, bone, name, crease=24)
    if stripe:
        for s0, s1, col in ([stripe] if isinstance(stripe[0], (int, float)) else stripe):
            patch(t, shell.intersection(slant(L, s0, s1, lean)), W, F, col, bone, roll, shell)
    if bolts:
        ends = lambda p: p[0] < (cover[0] + 0.1) * L or p[0] > (cover[1] - 0.1) * L
        rivets(t, shell, W, F, bone, w * 0.3, w * 0.42, w * 0.055, 1.0, keep=ends)
    hi = lambda x: float(np.interp(x / L, [k for k, _ in top], [h for _, h in top]))
    k0, k1 = cover[0] + 0.03, cover[1] - 0.03
    for i in range(pipes):  # hoses clipped along its back
        z = (i - (pipes - 1) / 2) * w * 0.42
        xs = np.linspace(k0 * L, k1 * L, 7)
        t.tray('hoses', 'rubber', 'coal', bone).pipe([at(-ra * 0.2, ra * 0.95, z * 0.8)] + [at(x, hi(x) + w * 0.13, z) for x in xs] + [at(L + rb * 0.1, rb * 1.05, z * 0.8)], w * 0.09, 6, seg=2)
        if i == 0:
            for x in xs[1:-1:2]:
                t.metal('clips', 'iron', bone, True).block(at(x, hi(x) + w * 0.12, 0), (w * 0.1, w * 0.17, w * (0.24 + 0.24 * (pipes - 1))), w * 0.03, M)
    if glow:
        for s in (1, -1):
            x0, x1 = glow[0] * L, glow[1] * L
            q = float(np.interp((x0 + x1) / 2, [0, L], wide)) if isinstance(wide, (tuple, list)) else wide
            t.metal('strip beds', 'coal', bone, True).cube(at((x0 + x1) / 2, glow[2] if len(glow) > 2 else 0, s * q), ((x1 - x0) / 2 + 0.06, w * 0.13, w * 0.03), M)
            t.light('dim strips', DIM, bone, False).cube(at((x0 + x1) / 2, glow[2] if len(glow) > 2 else 0, s * (q + w * 0.03)), ((x1 - x0) / 2, w * 0.06, w * 0.03), M)
    return at, L


def motor(t, c, axis, r, wide, bone, colour='iron', ring=DIM, fins=14, core='dark iron'):
    """What turns a joint: a drum with cooling fins on both sides, a cap with bolts and a thin ring of light."""
    a, c = unit(np.asarray(axis, float)), np.asarray(c, float)
    h = X if abs(a @ X) < 0.8 else Z
    for s in (1, -1):
        w = a * s
        t.metal('motors', core, bone).lathe([[r, 0], [r, wide * 0.6], [r * 0.9, wide * 0.72], [r * 0.9, wide * 0.9], [r * 0.78, wide], [0, wide]], c, w, 20, hint=h)
        t.paint('motor caps', colour, bone).lathe([[r * 0.7, wide * 0.98], [r * 0.7, wide * 1.12], [r * 0.6, wide * 1.2], [0, wide * 1.2]], c, w, 8, hint=h, soft=20)
        if ring:
            t.light('dim motor rings', ring, bone, False).lathe([[r * 0.88, wide * 0.985], [r * 0.88, wide * 1.03], [r * 0.76, wide * 1.03], [r * 0.76, wide * 0.985]], c, w, 20, hint=h)
        u = unit(np.cross(a, h)); q = np.cross(a, u)
        t.metal('motor bolts', 'iron', bone, True).bolts([c + w * wide * 1.2 + (u * math.cos(i / 6 * math.tau) + q * math.sin(i / 6 * math.tau)) * r * 0.46 for i in range(6)], w, r * 0.07, r * 0.06, sides=6)
        for i in range(fins):
            R = about(a, i * 360 / fins)
            d = R @ h
            t.metal('fins', 'iron', bone, True).cube(c + w * wide * 0.34 + d * r * 1.03, (r * 0.05, wide * 0.24, r * 0.035), np.column_stack([d, w, np.cross(d, w)]))
    return t


def cab(t, bone, c, half, colour, rot=None, crew=('rust', 'visor'), roof=None, frame='dark iron', floor_glass=True, lamps=4, door=1, s=1.0):
    """A control cab one can see into: flat panes in a heavy frame, a floor of glass, two people at the controls and what they
    need. c is the middle of its floor, half its (width, height, length) / 2, and s the size of the frame."""
    R = np.eye(3) if rot is None else rot
    c = np.asarray(c, float)
    w, h, l = half
    H = 2 * h
    p = lambda x, y, z: c + R @ V(x, y, z)
    # every pane is flat: the lower half of the sides stands upright, the upper half leans in
    side_ = [(-l, 0.0), (-l, H * 0.5), (-l, H * 0.96), (-l * 0.2, H), (l * 0.42, H * 0.94), (l * 1.0, H * 0.5), (l * 0.96, H * 0.3), (l * 0.52, -H * 0.02)]
    pts = [p(sx * w * (1 - 0.17 * max(0, y / H - 0.5) * 2), y, z) for z, y in side_ for sx in (1, -1)]
    down, back, high = R @ Y, R @ Z, R @ Y
    t.canopy(pts, bone, frame, 0.075 * s, lambda n, m: n @ back < -0.75 or n @ high > 0.9 or (n @ down < -0.9 and not floor_glass), colour)
    # the pan it stands in, with a gap in the middle to look down through
    for sx in (1, -1):
        t.paint('cab sills', colour, bone).slab([[-l * 1.02, -0.16 * s], [l * 0.55, -0.16 * s], [l * 0.98, H * 0.22], [l * 0.9, H * 0.3], [l * 0.4, H * 0.12], [-l * 1.02, H * 0.16]], sx * w * 0.93 - 0.07 * s, sx * w * 0.93 + 0.12 * s, 'x', 0.03, at=c, rot=R)
    t.metal('cab floors', 'dark iron', bone).cube(p(0, 0.02, -l * 0.55), (w * 0.86, 0.05, l * 0.42), R)
    for x in np.linspace(-0.6, 0.6, 3):
        t.metal('cab floors', 'dark iron', bone).cube(p(x * w, 0.02, l * 0.1), (0.05, 0.05, l * 0.46), R)
    # the back wall: a rack full of lights and screens
    t.paint('racks', 'slate blue', bone).cube(p(0, H * 0.46, -l * 0.93), (w * 0.8, H * 0.44, l * 0.07), R)
    q = np.random.default_rng(int(abs(c[0] * 10 + c[2] * 3)) + 5)
    for i in range(14):
        t.light('dim rack lights', (DIM, '#8a6a2e', HEAT)[int(q.integers(3))], bone, False).cube(p(q.uniform(-0.7, 0.7) * w, H * q.uniform(0.2, 0.82), -l * 0.855), (q.uniform(0.04, 0.16) * s, 0.035 * s, 0.012), R)
    # seats, one before the other or side by side, with a console and a floating chart
    spots = [(0, l * 0.3)] if len(crew) == 1 else [(-w * 0.44, l * 0.34), (w * 0.44, l * 0.2)]
    yaw = math.degrees(math.atan2(R[0, 2], R[2, 2]))
    up = max(0.03, H * 0.44 - 0.92)  # the seats stand high enough to look over the sill
    for (x, z), who in zip(spots, crew):
        t.metal('seat stands', 'iron', bone).cube(p(x, up / 2, z), (0.3, up / 2, 0.3), R)
        t.chair(p(x, up, z), 1.0, bone, 'signal', yaw, screens=None)
        folk.figure(t, bone, p(x, up + 0.06, z - 0.02), yaw, who, 'hard' if who != 'moss' else 'lamp', None, dict(sit=1, armL=-62, armR=-58), 1.0)
    # the roof: lamps in a guard, a box that keeps the crew warm, two whips, and a light that turns
    y1 = H * 1.0
    t.paint('cab roofs', roof or colour, bone).slab([[-l * 1.05, y1], [l * 0.42, y1 * 0.965], [l * 0.62, y1 * 0.96], [l * 0.5, y1 + 0.16 * s], [-l * 0.2, y1 + 0.24 * s], [-l * 1.05, y1 + 0.2 * s]], -w * 0.95, w * 0.95, 'x', 0.05, at=c, rot=R)
    for i in range(lamps):
        t.lamp(p((i - (lamps - 1) / 2) * w * 1.5 / lamps, y1 + 0.32 * s, l * 0.42), R @ V(0, -0.35, 1), 0.15 * s, 'glow', bone)
    t.metal('lamp rails', frame, bone).pipe([p(-w * 0.9, y1 + 0.1, l * 0.36), p(-w * 0.86, y1 + 0.55 * s, l * 0.4), p(w * 0.86, y1 + 0.55 * s, l * 0.4), p(w * 0.9, y1 + 0.1, l * 0.36)], 0.035 * s, 6, curve=False)
    t.metal('coolers', 'iron', bone).block(p(-w * 0.35, y1 + 0.42 * s, -l * 0.55), (w * 0.4, 0.22 * s, l * 0.28), 0.05, R)
    t.grille(p(-w * 0.35, y1 + 0.42 * s, -l * 0.84), w * 0.6, 0.3 * s, R @ about(Y, 180), bone, 4, deep=0.03)
    t.metal('whips', frame, bone).bar(p(w * 0.7, y1, -l * 0.85), p(w * 0.8, y1 + 2.6 * s, -l * 1.25), 0.028 * s, 0, 5).bar(p(w * 0.5, y1, -l * 0.85), p(w * 0.55, y1 + 1.8 * s, -l * 1.1), 0.028 * s, 0, 5)
    t.lamp(p(w * 0.55, y1 + 0.36 * s, -l * 0.35), Y, 0.13 * s, 'signal', bone)
    # guards: bars across the front of the roof, a mirror on an arm, rails by the door
    for sx in (1, -1):
        t.metal('guards', 'signal', bone).pipe([p(sx * w * 0.88, H * 0.98, l * 0.4), p(sx * w * 1.02, H * 0.56, l * 1.1), p(sx * w * 0.98, H * 0.24, l * 1.06)], 0.05 * s, 6, curve=False)
        t.metal('mirrors', frame, bone).pipe([p(sx * w * 0.9, H * 0.86, l * 0.3), p(sx * (w + 0.55 * s), H * 0.8, l * 0.45)], 0.03 * s, 5).block(p(sx * (w + 0.62 * s), H * 0.72, l * 0.45), (0.13 * s, 0.26 * s, 0.06 * s), 0.03, R)
    t.metal('guards', 'signal', bone).pipe([p(-w * 1.0, H * 0.5, l * 1.1), p(w * 1.0, H * 0.5, l * 1.1)], 0.05 * s, 6, curve=False)
    t.grab(p(door * w * 0.98, H * 0.2, -l * 0.62), p(door * w * 0.9, H * 0.78, -l * 0.62), R @ V(door * 0.14, 0, 0), 0.03, bone)
    t.light('dim strips', DIM, bone, False).cube(p(0, -0.12, l * 0.66), (w * 0.6, 0.025, 0.02), R @ about(X, -30))
    return p


def reactor(t, bone, c, axis, r, L, colour, light='#2f7488', bars=10, core='dark iron'):
    """A power plant: a glowing drum in a cage between two heavy ends, with pipes round it."""
    a, c = unit(np.asarray(axis, float)), np.asarray(c, float)
    h = Y if abs(a @ Y) < 0.8 else X
    t.light('cores', light, bone, False).lathe([[r * 0.66, -L * 0.3], [r * 0.72, 0], [r * 0.66, L * 0.3]], c, a, 18, hint=h, soft=70)
    for s in (1, -1):
        t.metal('reactor ends', core, bone).lathe([[r * 0.6, L * 0.27], [r * 0.96, L * 0.27], [r, L * 0.3], [r, L * 0.36], [r * 0.9, L * 0.38], [0, L * 0.38]], c, a * s, 18, hint=h)
        t.paint('reactor shells', colour, bone).lathe([[r * 1.06, L * 0.33], [r * 1.12, L * 0.36], [r * 1.12, L * 0.44], [r * 0.86, L * 0.52], [r * 0.5, L * 0.53], [0, L * 0.53]], c, a * s, 10, hint=h, soft=18)
        t.metal('reactor bolts', 'iron', bone, True).bolts([c + a * s * L * 0.53 + about(a, i * 45) @ h * r * 0.36 for i in range(8)], a * s, r * 0.05, r * 0.05, sides=6)
    t.metal('reactor rings', 'iron', bone).hoop(c, a, r * 0.9, r * 0.05, 18, 6)
    for i in range(bars):
        d = about(a, i * 360 / bars) @ h
        t.metal('reactor bars', core, bone).cube(c + d * r * 0.93, (r * 0.09, L * 0.3, r * 0.055), np.column_stack([d, a, np.cross(d, a)]))
    return t


def radiator(t, bone, c, u, v, n, colour='dark iron', edge='iron', hot=HEAT, deep=0.22):
    """A panel of fins with the heat showing between them: c its middle, u and v from there to its edges; the fins run along v."""
    c, u, v = (np.asarray(q, float) for q in (c, u, v))
    a, b = float(np.linalg.norm(u)), float(np.linalg.norm(v))
    R = np.column_stack([u / a, v / b, np.cross(u / a, v / b)])
    t.light('dim radiator heat', hot, bone, False).cube(c, (a * 0.94, b * 0.92, 0.02), R)
    for i in range(n):
        t.metal('radiator fins', colour, bone).cube(c + u * ((i + 0.5) / n * 2 - 1) * 0.95, (a / n * 0.34, b * 0.95, deep), R)
    f = t.metal('radiator frames', edge, bone)
    for s in (1, -1):
        f.cube(c + v * s, (a * 1.02, deep * 0.5, deep * 1.1), R).cube(c + u * s, (deep * 0.5, b * 1.02, deep * 1.1), R)
    f.cube(c, (a, deep * 0.3, deep * 1.08), R)
    return t


def hazard(t, bone, c, wide, high, rot=None, n=6, dark='coal', light='mustard'):
    """A plate with slanted stripes, for whatever may not be walked into."""
    R = np.eye(3) if rot is None else rot
    c = np.asarray(c, float)
    t.paint('hazard plates', light, bone).cube(c, (wide / 2, high / 2, 0.03), R)
    s = wide / n
    plate = Polygon([(-wide / 2, -high / 2), (wide / 2, -high / 2), (wide / 2, high / 2), (-wide / 2, high / 2)])
    for i in range(-1, n + 1):
        x = -wide / 2 + i * s
        q = Polygon([(x, -high / 2), (x + s * 0.5, -high / 2), (x + s * 0.5 + high * 0.6, high / 2), (x + high * 0.6, high / 2)]).intersection(plate)
        if q.area > 1e-4 and q.geom_type == 'Polygon':
            t.paint('hazard stripes', dark, bone).slab(np.array(q.exterior.coords)[:-1].tolist(), 0.03, 0.045, 'z', 0, at=c, rot=R)
    return t


def fan(t, name, bone, c, r, colour, rate=9.0, blades=5, way=Y, core='dark iron', long=0.8):
    """A ducted fan on a gimbal; the name of the joint that tilts it is given back."""
    c = np.asarray(c, float)
    a = unit(np.asarray(way, float))
    j = t.hinge(name + ' tilt', c, X, -35, 35, bone)
    t.paint('ducts', colour, j).lathe([[r * 0.98, long * 0.5], [r * 1.1, long * 0.56], [r * 1.24, long * 0.3], [r * 1.18, -long * 0.4], [r * 1.02, -long * 0.56], [r * 0.95, -long * 0.5], [r * 0.95, long * 0.4], [r * 0.98, long * 0.5]], c, a, 20, hint=Z)
    t.metal('duct rims', core, j).hoop(c + a * long * 0.52, a, r * 1.03, r * 0.05, 20, 6).hoop(c - a * long * 0.52, a, r * 0.99, r * 0.05, 20, 6)
    t.light('dim burners', DIM, j, False).hoop(c - a * long * 0.42, a, r * 0.93, r * 0.03, 20, 5)
    for i in range(3):
        d = about(a, i * 120 + 30) @ (Z if abs(a @ Z) < 0.8 else X)
        t.metal('stators', core, j).cube(c - a * long * 0.34 + d * r * 0.5, (r * 0.48, long * 0.12, r * 0.05), np.column_stack([d, a, np.cross(d, a)]))
    s = t.spin(name, c, a, rate, j)
    t.metal('fan hubs', 'iron', s).lathe([[0, -long * 0.3], [r * 0.24, -long * 0.3], [r * 0.24, long * 0.1], [r * 0.12, long * 0.34], [0, long * 0.36]], c, a, 12, hint=Z)
    for i in range(blades):
        d = about(a, i * 360 / blades) @ (Z if abs(a @ Z) < 0.8 else X)
        t.metal('fan blades', 'pale steel', s).cube(c + d * r * 0.56, (r * 0.36, r * 0.02, r * 0.14), np.column_stack([d, a, np.cross(d, a)]) @ about(X, 26))
    return j


def dish(t, name, bone, c, r, high, colour='cream', rate=0.25):
    """A mast with a dish that turns."""
    c = np.asarray(c, float)
    t.metal('masts', 'dark iron', bone).bar(c, c + Y * high, r * 0.12, 0.01, 8)
    j = t.spin(name, c + Y * high, Y, rate, bone)
    q = c + Y * (high + r * 0.5)
    w = unit(V(0, 0.35, 1))
    t.paint('dishes', colour, j).lathe([[0, 0], [r * 0.5, r * 0.08], [r * 0.92, r * 0.3], [r, r * 0.36], [r * 0.94, r * 0.36], [r * 0.5, r * 0.14], [0, r * 0.06]], q, w, 18)
    t.metal('dish horns', 'iron', j).bar(q, q + w * r * 0.7, r * 0.04, 0, 6).ball(q + w * r * 0.72, r * 0.1, 8, 6).bar(c + Y * high, q, r * 0.1, 0, 8)
    return j
