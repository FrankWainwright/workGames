# What the machines share: arms with armour over a dark core, legs like tusks, hands, hooves. t is a castings.Forge.
# Lengths across a limb are given in shares of `s`, its size: about the radius of its fattest joint times two.
import math

import numpy as np

from castings import LineString, Point, Polygon, V, X, Y, Z, about, cast, curve, groove, limb, line, pockets, prism, rect, rounded, sink, span, tube, turn, union, unit, unary_union, biggest, distance, spoints, _along, affinity


def slant(L, k0, k1, lean=0.0, high=9.0):
    """The strip of a limb between two shares of its length, with ends that lean."""
    return Polygon([(k0 * L - lean * high, -high), (k1 * L - lean * high, -high), (k1 * L + lean * high, high), (k0 * L + lean * high, high)])


def rivets(t, poly, wide, frame, bone, inset, gap, r, share=1.0, colour='iron', both=False, faces=(1, -1), keep=None):
    """Bolt heads along the rim of a casting."""
    M, at = frame
    w = _along(wide)
    s = t.metal('rivets', colour, bone, True)
    q = poly.buffer(-inset, join_style='mitre')
    for g in getattr(q, 'geoms', [q]):
        c = g.exterior
        n = max(3, round(c.length / gap))
        P = np.array([c.interpolate(i / n, normalized=True).coords[0] for i in range(n)])
        if keep is not None:
            P = np.array([p for p in P if keep(p)])
        if not len(P):
            continue
        z = w(P[:, 0], P[:, 1]) * share
        for f in faces:
            s.bolts([M @ V(*p, h * f) + at for p, h in zip(P, z)], M[:, 2] * f, r, r * 0.55, both, sides=6)


def patch(t, area, wide, frame, colour, bone, roll, whole, name='livery', both=False, off=0.006):
    """Paint of another colour on part of a casting: it follows the rolled edges of the whole."""
    w = _along(wide)
    if area.area <= 0:
        return
    ds, ss = np.array([r[0] for r in roll]), np.array([r[1] for r in roll])

    def high(x, y):
        return w(x, y) * np.interp(distance(whole.boundary, spoints(np.column_stack([x, y]))), ds, ss) + off

    inner = [whole.buffer(-d, join_style='mitre') for d in ds[1:]]
    # cut along the lines where the edge of the casting breaks, so that the paint lies flat between them
    parts, left = [], area
    for q in inner:
        parts.append(left.difference(q))
        left = left.intersection(q)
    parts.append(left)
    for p in parts:
        for g in getattr(p, 'geoms', [p]):
            if getattr(g, 'area', 0) > 1e-4:
                t.put(cast(g.buffer(off * 0.5, join_style='mitre'), high, ((0, 1),)), frame, colour, bone, name, both=both)


def arm(t, bone, a, b, up, ra, rb, top, low, wide, colour, core='dark iron', cover=(0.1, 0.9), lean=0.25, windows=None, rib=0.07, seams=(), depth=None, name='arms', shell=None, slim=0.7, both=False, trim=None, bolts=True, skip=1.18):
    """A dark casting from hub to hub with painted armour round its middle. top and low: (share, metres off the line).
    windows: the share of the length that is pressed into ribs. seams: shares where two sheets of armour meet."""
    F = span(a, b, up)
    L = float(np.linalg.norm(np.asarray(b, float) - np.asarray(a, float)))
    full = limb(L, ra, rb, top, low)
    W = [(0, wide[0]), (L * 0.5, wide[1]), (L, wide[2])] if isinstance(wide, (tuple, list)) else wide
    w0 = max(wide) if isinstance(wide, (tuple, list)) else wide
    e = w0 * 0.2
    slimmer = [(x, w * slim) for x, w in W] if isinstance(W, list) else W * slim
    inner = biggest(full.buffer(-e * 0.45))
    c = cast(inner, slimmer, ((0, 0.6), (e * 0.7, 1)))
    c = c + union([tube((0, 0, -w0 * slim), (0, 0, w0 * slim), ra * 0.86), tube((L, 0, -w0 * slim), (L, 0, w0 * slim), rb * 0.86)])
    t.put(c, F, core, bone, name + ' core', 'metal', both=both)
    armour = shell if shell is not None else full
    armour = armour.intersection(slant(L, *cover, lean)).difference(Point(0, 0).buffer(ra * skip, quad_segs=6)).difference(Point(L, 0).buffer(rb * skip, quad_segs=6))
    armour = biggest(armour.buffer(-e * 0.3).buffer(e * 0.3, quad_segs=2).simplify(e * 0.03))
    m = cast(armour, W, ((0, 0.62), (e * 0.55, 0.92), (e * 1.3, 1)))
    d = depth or w0 * 0.2
    if windows:
        k0, k1, n = windows
        reg = armour.intersection(slant(L, k0, k1, lean)).buffer(-e * 1.5)
        reg = biggest(reg)
        if reg.area > 0:
            x0, y0, x1, y1 = reg.bounds
            xs = np.linspace(x0, x1, n + 1)
            zig = [(x, y0 - 1 if i % 2 else y1 + 1) for i, x in enumerate(xs)]
            zig = [(x, (reg.bounds[1] if i % 2 else reg.bounds[3])) for i, x in enumerate(xs)]
            m = sink(m, pockets(reg, [zig], rib * 1.2, 0.0, e * 0.4, least=(e * 1.2) ** 2), W, d, d * 0.5)
    for k in seams:
        m = groove(m, [(k * L - lean * 5, -5), (k * L + lean * 5, 5)], W, w0 * 0.07, w0 * 0.07)
    t.put(m, F, colour, bone, name, both=both)
    if bolts:
        rivets(t, armour, W, F, bone, e * 0.75, max(e * 3.2, L / 14), e * 0.2, 0.96, both=both)
    if trim:
        patch(t, armour.intersection(slant(L, trim[0], trim[1], lean)), W, F, trim[2], bone, ((0, 0.62), (e * 0.55, 0.92), (e * 1.3, 1)), armour, both=both)
    return F, L, armour, W


def tusk(t, name, hip, knee, ankle, sole, s, colour, phase=0.0, up='base', core='dark iron', second=None, pivot=None, yaw=(-42, 42), thigh=(-62, 45), shin=(-50, 50), hoof='split', mark=None, crest=1.0, stripe=None, bend=1.0, post=True):
    """A leg like the tusk of something: a dark link up from the hip, a hub, and a curved blade down to a hoof.
    s is its size: the shin is about 2 s wide at the knee."""
    y, h, k, f, out, across = t.leg(name, hip, knee, ankle, up, yaw, thigh, shin, sole, phase, pivot)
    hip, knee, ankle = (np.asarray(p, float) for p in (hip, knee, ankle))
    pv = hip if pivot is None else np.asarray(pivot, float)
    if post:
        t.metal('yaw posts', core, y).lathe([[0, -s * 1.0], [s * 0.6, -s * 1.0], [s * 0.78, -s * 0.8], [s * 0.78, s * 0.6], [s * 0.56, s * 0.85], [0, s * 0.85]], pv, Y, 18)
        t.metal('yaw rings', 'iron', y).hoop(pv + Y * s * 0.28, Y, s * 0.8, s * 0.07, 20, 6)
    # the thigh: two dark cheeks with daylight between them, and a painted cover on top
    L = float(np.linalg.norm(knee - hip))
    F = span(hip, knee, Y)
    p = limb(L, s * 0.62, s * 0.7, [(0.05, s * 0.5), (0.45, s * 0.42), (0.95, s * 0.55)], [(0.05, s * 0.45), (0.5, s * 0.26), (0.95, s * 0.45)])
    slot = affinity.scale(LineString([(L * 0.36, 0), (L * 0.64, s * 0.06)]).buffer(s * 0.13, quad_segs=3), 1, 1)
    cheek = cast(p.difference(slot), s * 0.15, ((0, 0.5), (s * 0.08, 1)))
    t.put(cheek.translate((0, 0, s * 0.36)) + cheek.translate((0, 0, -s * 0.36)), F, core, h, 'thigh cheeks', 'metal')
    cover = curve([(L * 0.24, s * 0.3, 1), (L * 0.2, s * 0.62), (L * 0.42, s * 0.8), (L * 0.66, s * 0.72), (L * 0.74, s * 0.46, 1), (L * 0.6, s * 0.34, 1)])
    t.put(cast(cover, s * 0.44, ((0, 0.6), (s * 0.1, 1))), F, second or colour, h, 'thigh covers')
    t.hub(hip, across, s * 0.62, s * 0.62, h, second or colour, core, 6)
    # the shin: a blade that swells out below the knee and curves back in to the hoof
    L2 = float(np.linalg.norm(ankle - knee))
    G = span(knee, ankle, out)
    c1, c2 = 0.45 + 0.55 * bend, 0.6 * bend  # how far the outer and the inner edge bow out
    corep = limb(L2, s * 0.66, s * 0.3, [(0.08, s * 0.7), (0.34, s * (0.35 + c2)), (0.66, s * (0.2 + c2 * 0.75)), (0.96, s * 0.26)], [(0.08, s * 0.5), (0.3, s * (0.3 - c2 * 0.5)), (0.6, s * (0.18 - c2 * 0.45)), (0.96, s * 0.2)])
    W2 = [(-s, s * 0.44), (L2 * 0.25, s * 0.6), (L2 * 0.6, s * 0.42), (L2, s * 0.26)]
    cw = [(x, w * 0.76) for x, w in W2]
    c = cast(corep, cw, ((0, 0.6), (s * 0.1, 1)))
    # lamellae on its inner side, like the belly of a beetle
    cuts = [prism(LineString([(x, -s * 1.4), (x + s * 0.12, s * (0.1 + c2 * 0.4 * (1 - x / L2)))]).buffer(s * 0.05, cap_style='flat'), -9, 9) for x in np.linspace(L2 * 0.3, L2 * 0.84, 8)]
    t.put(c - union(cuts), G, core, k, 'shin core', 'metal')
    cr = s * crest
    blade = curve([(-cr * 0.7, s * 0.05, 1), (-cr * 1.25, s * 0.5, 1), (-cr * 0.62, s * 1.0), (L2 * 0.1, s * 1.22 * c1), (L2 * 0.32, s * 1.34 * c1), (L2 * 0.58, s * 1.08 * c1), (L2 * 0.8, s * 0.72 * c1 + s * 0.05), (L2 * 0.97, s * 0.42, 1),
                   (L2 * 0.9, -s * 0.02, 1), (L2 * 0.66, s * (0.06 + c2 * 0.5)), (L2 * 0.4, s * (0.12 + c2 * 0.8)), (s * 0.8, s * 0.6, 1), (-cr * 0.05, s * 0.86, 1), (-cr * 0.6, s * 0.5, 1)])
    blade = biggest(blade.difference(Point(0, 0).buffer(s * 0.79, quad_segs=6)).buffer(-s * 0.02).buffer(s * 0.02))
    roll = ((0, 0.52), (s * 0.11, 0.88), (s * 0.26, 1))
    m = cast(blade, W2, roll)
    reg = blade.intersection(slant(L2, 0.2, 0.66, 0.06)).buffer(-s * 0.21)
    if reg.area > 0:
        m = sink(m, [biggest(reg).buffer(-s * 0.05).buffer(s * 0.05, quad_segs=2).simplify(s * 0.01)], W2, s * 0.1, s * 0.05)
    m = groove(m, [(L2 * 0.72, -s), (L2 * 0.78, s * 2)], W2, s * 0.05, s * 0.05)
    t.put(m, G, colour, k, 'shins')
    rivets(t, blade, W2, G, k, s * 0.17, max(s * 0.5, L2 / 10), s * 0.035, 0.94)
    if stripe:
        patch(t, blade.intersection(slant(L2, 0.8, 0.9, 0.05)), W2, G, stripe, k, roll, blade)
    M, at = G
    q = lambda x, yy, z=0.0: M @ V(x, yy, z) + at
    t.hub(knee, across, s * 0.7, s * 0.6, k, second or colour, core, 8)
    t.grab(q(L2 * 0.12, s * 1.2 * c1, 0), q(L2 * 0.42, s * 1.24 * c1, 0), M[:, 1] * s * 0.3, s * 0.05, k, core)
    # a ram inside the bend
    u1 = unit(knee - hip)
    n1 = F[0][:, 1]
    t.piston(h, hip + u1 * L * 0.12 - n1 * s * 0.75, k, q(s * 0.75, -s * 0.35), s * 0.15, sides=10, near=knee)
    # the hoof stands flat under the ankle
    g = ankle - Y * sole
    H = np.column_stack([np.cross(Y, out), Y, out])
    t.metal('ankles', 'iron', f).ball(ankle, s * 0.3, 14, 8)
    if hoof == 'split':
        toe = curve([(0, sole * 0.95, 1), (s * 0.34, sole * 0.9), (s * 0.95, sole * 0.4), (s * 1.12, 0, 1), (-s * 0.1, 0, 1)])
        for sx in (1, -1):
            R = H @ about(Y, 13 * sx)
            t.put(cast(toe, s * 0.2, ((0, 0.6), (s * 0.06, 1))), (R @ np.array([[0, 0, 1], [0, 1, 0], [1, 0, 0]], float), g + H @ V(s * 0.24 * sx, 0, 0)), core, f, 'hooves', 'metal')
        heel = curve([(0, sole * 0.9, 1), (-s * 0.4, sole * 0.55), (-s * 0.62, 0, 1), (s * 0.1, 0, 1)])
        t.put(cast(heel, s * 0.26, ((0, 0.6), (s * 0.06, 1))), (H @ np.array([[0, 0, 1], [0, 1, 0], [1, 0, 0]], float), g), core, f, 'hooves', 'metal')
    else:
        t.metal('hooves', core, f).lathe([[s * 0.95, 0], [s, sole * 0.25], [s * 0.7, sole * 0.55], [s * 0.36, sole * 0.75], [s * 0.3, sole], [0, sole]], g, Y, 18)
        t.metal('hoof rings', 'iron', f).hoop(g + Y * sole * 0.42, Y, s * 0.86, s * 0.06, 18, 6)
    return y, h, k, f, G, L2


def pincer(t, bone, c, along, up, L, wide, colour, edge='pale steel', curl=1.0, teeth=5, s=1.0, tip=0.3, name='pincers', both=False):
    """One jaw of a claw: a curved horn with a bright cutting edge on its inner side. It grows from c along `along`, its back towards `up`."""
    F = span(c, np.asarray(c, float) + unit(np.asarray(along, float)) * L, up)
    k = L * curl
    back = curve([(-0.12 * L, 0.02 * L, 1), (-0.1 * L, 0.2 * L), (0.2 * L, 0.32 * L + 0.05 * k), (0.62 * L, 0.24 * L + 0.02 * k), (0.95 * L, -0.02 * L), (1.04 * L, -0.2 * k, 1), (0.8 * L, -0.02 * L), (0.5 * L, 0.06 * L), (0.18 * L, 0.0), (0.0, -0.12 * L, 1)])
    W = [(-0.1 * L, wide), (0.4 * L, wide * 0.9), (L, wide * tip)]
    roll = ((0, 0.45), (wide * 0.35, 0.85), (wide * 0.9, 1))
    m = cast(back, W, roll)
    reg = biggest(back.intersection(slant(L, 0.08, 0.62)).buffer(-wide * 0.55))
    if reg.area > (wide * 0.6) ** 2:
        m = sink(m, [reg.simplify(L * 0.004)], W, wide * 0.18, wide * 0.1)
    t.put(m, F, colour, bone, name, both=both)
    jag = [(x * L, y * L) for x, y in ((0.14, 0.03),)]
    for i in range(teeth):
        a, b = 0.2 + 0.6 * i / teeth, 0.2 + 0.6 * (i + 1) / teeth
        y = lambda q: float(np.interp(q, [0.18, 0.5, 0.8, 1.04], [0.0, 0.06, -0.02, -0.2 * curl]))
        jag += [((a + 0.25 * (b - a)) * L, (y(a) - 0.075) * L), (b * L, (y(b) + 0.0) * L)]
    jag += [(0.99 * L, -0.27 * k), (1.045 * L, -0.19 * k), (0.8 * L, 0.05 * L), (0.5 * L, 0.12 * L), (0.16 * L, 0.08 * L)]
    p = Polygon(jag).buffer(0)
    if p.area > 0:
        t.put(cast(biggest(p), [(0, wide * 0.4), (L, wide * tip * 0.7)], ((0, 0.3), (wide * 0.2, 1))), F, edge, bone, name + ' edges', 'metal', both=both)
    return F


def trunk(t, bone, path, radii, n, colour, lip='dark iron', name='trunks', mat='hull', sides=16, flat=1.0, overlap=0.18, flare=1.12, start=0.0, both=False):
    """A leg or a hose made of plates that slide over one another: a curved cone in n shells, each with a rim that stands proud.
    path: points it goes through; radii: one for each; flat: how much deeper than wide it is (depth is measured along z)."""
    from engine import spline
    P = np.array([[*p, r] for p, r in zip(path, radii)], float)
    q = np.asarray(spline(P, 10), float)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q[:, :3], axis=0), axis=1))])
    at = lambda u: np.array([np.interp(u * L[-1], L, q[:, k]) for k in range(4)])

    def ring(u, k):
        a, b = at(min(1, u + 0.01)), at(max(0, u - 0.01))
        w = unit(a[:3] - b[:3])
        x = unit(np.cross(Z if abs(w[2]) < 0.8 else X, w))
        z = np.cross(w, x)
        c = at(u)
        return [c[:3] + (x * math.cos(h) + z * math.sin(h) * flat) * c[3] * k for h in np.linspace(0, math.tau, sides, endpoint=False)]

    s, m = t.tray(name, mat, colour, bone), t.metal(name + ' rims', lip, bone)
    for i in range(n):
        a, b = start + (1 - start) * i / n, start + (1 - start) * (i + 1) / n
        o = (b - a) * overlap
        us = np.linspace(a, min(1, b + o), 5)
        from castings import lofted, skin
        P_, N_, T_ = skin(lofted([ring(u, 0.93 + (flare - 0.93) * ((u - a) / (b + o - a)) ** 1.6) for u in us]), 40)
        s._add(P_, N_, T_, None, both)
        e = min(1, b + o)
        P_, N_, T_ = skin(lofted([ring(e - (b - a) * 0.07, flare * 1.0), ring(e - (b - a) * 0.06, flare * 1.035), ring(e - 0.0005, flare * 1.035), ring(e, flare * 0.98)]), 40)
        m._add(P_, N_, T_, None, both)
    return at


def house(t, bone, c, half, colour, roof='copper', rot=None, rows=1, name='houses', pitch=0.28, lit=True, glow='windows'):
    """A block of quarters with lit windows and a pitched roof: what tells you how big the rest is. c is the middle of its floor."""
    w, h, d = half
    c, R = np.asarray(c, float), np.eye(3) if rot is None else rot
    t.tray(name, 'hull', colour, bone).cube(c + R @ V(0, h, 0), (w, h, d), R)
    if roof:
        n = (R @ np.eye(3), c + R @ V(0, 2 * h, 0))
        o = min(w, d) * 0.1
        if w <= d:
            p = Polygon([(-w - o, 0), (w + o, 0), (0, w * 2 * pitch + 0.2)])
            t.put(prism(p, -d - o, d + o), n, roof, bone, name + ' roofs', 'metal')
        else:
            p = Polygon([(-d - o, 0), (d + o, 0), (0, d * 2 * pitch + 0.2)])
            t.put(prism(p, -w - o, w + o), (R @ about(Y, 90), n[1]), roof, bone, name + ' roofs', 'metal')
    if lit:
        for a, x, z in ((0, w, d), (180, w, d), (90, d, w), (-90, d, w)):
            t.windows(c + R @ about(Y, a) @ V(0, h, z + 0.03), 2 * x * 0.94, 2 * h * 0.9, R @ about(Y, a), bone, cell=glow)
    return t


def crane(t, name, c, high, long, colour, bone='base', luff=(-25, 45), lean=30, r=None, cab=True, both=False):
    """A ship's crane: a slewing post, a lattice jib that lifts, and a hook on a line."""
    c = np.asarray(c, float)
    r = r or long * 0.022
    y = t.spin(name, c, Y, 0, bone)
    t.paint('crane posts', colour, y).lathe([[r * 3.4, 0], [r * 3.4, high * 0.12], [r * 2.2, high * 0.2], [r * 1.9, high * 0.85], [r * 2.8, high], [0, high]], c, Y, 14)
    foot = c + Y * high * 0.9 + Z * r * 2.4
    j = t.hinge(name + ' jib', foot, X, *luff, y)
    way = V(0, math.sin(math.radians(lean)), math.cos(math.radians(lean)))
    tip = foot + way * long
    t.truss(foot, tip, r * 3.4, r * 3.4, r * 0.42, max(6, int(long / (r * 9))), j, colour, wide2=r * 1.4, high2=r * 1.4)
    mast = c + V(0, high * 1.45, -r * 3)
    for sx in (1, -1):
        t.metal('crane masts', colour, y).bar(c + V(r * 1.6 * sx, high * 0.95, -r), mast, r * 0.5, 0, 6)
        t.rope(y, mast, j, foot + way * long * 0.86 + V(r * 0.6 * sx, 0, 0), r * 0.16)
    if cab:
        t.tray('crane cabs', 'hull', 'cream', y).cube(c + V(r * 3.6, high * 0.86, r * 1.6), (r * 1.7, r * 2.0, r * 2.2))
        t.tray('panes', 'pane', 'deep cobalt', y).cube(c + V(r * 3.6, high * 0.86 + r * 0.6, r * 3.7), (r * 1.5, r * 1.0, r * 0.3))
    drop = long * 0.42
    hk = t.slide(name + ' hook', tip, -Y, -drop * 0.8, drop * 1.2, j)
    t.metal('hooks', 'iron', hk).block(tip - Y * drop, np.array([0.5, 0.9, 0.5]) * r * 1.8, r * 0.3).pipe([tip - Y * (drop + r * 1.2), tip - Y * (drop + r * 3) + Z * r * 1.1, tip - Y * (drop + r * 4.4), tip - Y * (drop + r * 3.4) - Z * r * 1.1], r * 0.4, 7)
    t.rope(j, tip, hk, tip - Y * (drop - r), r * 0.16)
    return y, j, hk


def strands(t, bone, a, b, R, n, r=(4, 9), side=X, squash=1.0, name='cables', colours=(('coal', 1.0),), seed=1, stray=0.12, twist=0.7, ends=(1.0, 1.0), wild=0.12, sides=5, knots=6, seg=2, inner=0.62, bend=None):
    """A limb of cables: n of them from a to b, R (a list along the way) apart from the middle, some of them loose.
    bend: points the middle goes through between a and b. squash: how deep it is compared to how wide (along the other side)."""
    from engine import spline
    rng = np.random.default_rng(seed)
    a, b = np.asarray(a, float), np.asarray(b, float)
    mid = np.asarray(spline(np.array([a, *(bend or []), b], float), 12), float) if bend else np.linspace(a, b, 13)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=1))])
    long = L[-1]
    at = lambda u: np.array([np.interp(u * long, L, mid[:, k]) for k in range(3)])
    w = unit(b - a)
    x = unit(np.asarray(side, float) - w * (np.asarray(side, float) @ w))
    z = np.cross(w, x)
    names, share = zip(*colours)
    share = np.array(share) / sum(share)
    k = np.linspace(0, 1, len(R))
    for i in range(n):
        th, tw, loose = rng.uniform(0, math.tau), rng.normal(0, twist), rng.random() < stray
        rho = rng.uniform(inner, 1.02) if not loose else rng.uniform(1.0, 1.15)
        ph, q = rng.uniform(0, math.tau, 2), rng.uniform(r[0], r[1]) * (0.75 if loose else 1)
        u0, u1 = (0.0, 1.0) if not loose else sorted(rng.uniform(0, 1, 2) * [1, 1])
        if loose:
            u0, u1 = max(0, u0 - 0.15), min(1, max(u1, u0 + 0.3) + 0.1)
        pts = []
        for j, v in enumerate(np.linspace(0, 1, knots)):
            u = u0 + (u1 - u0) * v
            h = th + tw * (v - 0.5) + wild * math.sin(ph[0] + v * 5)
            d = np.interp(u, k, R) * (rho + (0.42 * math.sin(math.pi * v) * (0.5 + 0.5 * math.sin(ph[1])) if loose else wild * 0.7 * math.sin(ph[1] + v * 6)))
            pts.append(at(u) + (x * math.cos(h) + z * math.sin(h) * squash) * d + w * rng.normal(0, long * 0.012))
        c = names[int(rng.choice(len(names), p=share))]
        t.tray(name, 'rubber', c, bone).pipe(pts, q, sides, seg=seg)
    return at


def stairs(t, a, b, wide=1.1, bone='base', colour='brass', step=0.32, rails=(1, -1), posts=2.2, plate='dark iron'):
    """A straight flight from a up to b (the middle of its first and last step), with rails."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    n = max(2, int(round(abs(d[1]) / step)))
    f = unit([d[0], 0, d[2]])
    R = np.column_stack([np.cross(Y, f), Y, f])
    run = math.hypot(d[0], d[2]) / n
    s = t.tray('stairs', 'metal', plate, bone, True)
    for i in range(n + 1):
        s.cube(a + d * i / n - Y * 0.04, (wide / 2, 0.04, run * 0.62), R)
    for k in (1, -1):
        o = R[:, 0] * wide / 2 * k
        t.metal('stringers', plate, bone).arm(a + o - Y * 0.2, b + o - Y * 0.2, R[:, 0], None, 0.05) if False else t.metal('stringers', plate, bone).bar(a + o - Y * 0.18, b + o - Y * 0.18, 0.13, 0, 4)
    for k in rails:
        o = R[:, 0] * wide / 2 * k
        t.rail([a + o, b + o], 1.0, bone, colour, posts, 0.04)


def climb(t, pts, wide=1.1, bone='base', colour='brass', land=1.6):
    """Flights from point to point with a landing at each."""
    pts = [np.asarray(p, float) for p in pts]
    for i, p in enumerate(pts):
        t.metal('landings', 'dark iron', bone).cube(p - Y * 0.06, (land / 2 + 0.2, 0.06, land / 2 + 0.2))
    for p, q in zip(pts, pts[1:]):
        f = unit([q[0] - p[0], 0, q[2] - p[2]]) * land * 0.45
        stairs(t, p + f, q - f, wide, bone, colour)


def dress(t, n=60, seed=1, names=None, bones=None, pipes=1.0, boxes=1.0, rails=1.0, lights=1.0, up=(0, 1, 0), keep=None, big=1.0, colour='dark iron', lamp='glow', walls=0.72):
    """Goes over the hull of a giant and fits it out for people: balconies with a door, a lamp and a ladder, runs of pipes that
    follow the plates, boxes and vents. n is how many balconies; the rest goes with it. keep(p, normal) says where it may work."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    rng = np.random.default_rng(seed)
    lots = {}
    for p in t.parts:
        if p.mat != 'hull' or not hasattr(p, 'P') or not p.P or (names and p.name not in names):
            continue
        b = next(iter(p.skin(np.zeros((1, 3)))))
        if bones and b not in bones:
            continue
        P, T = np.concatenate(p.P), np.concatenate([np.asarray(x, int).reshape(-1, 3) for x in p.T])
        L = lots.setdefault(b, [[], [], 0])
        L[0].append(P)
        L[1].append(T + L[2])
        L[2] += len(P)
    up = np.asarray(up, float)
    faces = []
    for b, (P, T, _) in lots.items():
        P, T = np.vstack(P), np.vstack(T)
        N = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        A = np.linalg.norm(N, axis=1) / 2
        ok = A > 1e-6
        T, N, A = T[ok], N[ok] / (2 * A[ok])[:, None], A[ok]
        faces.append((b, P, T, N, A, BVHTree.FromPolygons([Vector(v) for v in P], [tuple(int(i) for i in f) for f in T])))
    size = np.array([f[4].sum() for f in faces])

    def spot(wall=True):
        for _ in range(60):
            b, P, T, N, A, tree = faces[int(rng.choice(len(faces), p=size / size.sum()))]
            i = int(rng.choice(len(T), p=A / A.sum()))
            u, v = rng.random(2)
            if u + v > 1:
                u, v = 1 - u, 1 - v
            p = P[T[i, 0]] * (1 - u - v) + P[T[i, 1]] * u + P[T[i, 2]] * v
            nn = N[i]
            if wall and abs(nn @ up) > walls:
                continue
            if keep and not keep(p, nn):
                continue
            # nothing may stand in front of it, and the hull has to go on for a little on all sides
            hit = tree.ray_cast(Vector(p + nn * 0.3), Vector(nn), 9 * big)
            if hit[0] is not None:
                continue
            return b, p, nn, tree
        return None

    def near(tree, p, reach=6.0):
        c, nn, _, d = tree.find_nearest(Vector(p), reach * big)
        return (None, None) if c is None else (np.array(c), np.array(nn))

    def march(tree, p, nn, way_, long, off, step=2.5):
        """A line that keeps to the surface."""
        out, d = [p + nn * off], 0.0
        while d < long:
            f = way_ - nn * (way_ @ nn)
            if np.linalg.norm(f) < 0.3:
                break
            q, m = near(tree, p + unit(f) * step * big, 3.0)
            if q is None or m @ nn < 0.55 or np.linalg.norm(q - p) < step * big * 0.4:
                break
            p, nn = q, unit(m * 0.5 + nn * 0.5)
            out.append(p + nn * off)
            d += step * big
        return out, p, nn

    K, s = colour, big
    for _ in range(n):  # balconies
        g = spot()
        if g is None:
            continue
        b, p, nn, tree = g
        f = unit(nn - up * (nn @ up))
        R = np.column_stack([np.cross(up, f), up, f])
        w = rng.uniform(1.6, 5.0) * s
        d = (1.5 + 1.1 * abs(nn @ up)) * s
        c = p + f * d * 0.5
        t.metal('balconies', K, b, True).cube(c - up * 0.08 * s, (w, 0.09 * s, d * 0.62), R)
        for sx in (1, -1):
            t.metal('brackets', K, b, True).bar(c + R[:, 0] * w * 0.8 * sx + f * d * 0.4, p + R[:, 0] * w * 0.8 * sx - up * d * 0.9, 0.08 * s, 0, 4)
        t.rail([c + R @ V(-w, 0, -d * 0.55), c + R @ V(-w, 0, d * 0.6), c + R @ V(w, 0, d * 0.6), c + R @ V(w, 0, -d * 0.55)], 1.1 * s, b, 'brass', 1.7 * s, 0.05 * s)
        x = rng.uniform(-0.5, 0.5) * w
        door = p + R[:, 0] * x + up * 1.0 * s
        t.metal('door frames', 'iron', b, True).cube(door + f * 0.1 * s, (0.62 * s, 1.05 * s, 0.25 * s), R)
        t.metal('doors', 'coal' if rng.random() < 0.6 else 'signal', b, True).cube(door + f * 0.2 * s, (0.48 * s, 0.93 * s, 0.2 * s), R)
        t.light('door lamps', lamp, b, False).ball(door + up * 1.5 * s + f * 0.6 * s, 0.17 * s, 6, 4)
        if rng.random() < 0.7 * rails:  # and a way up or down from it
            way_ = up * (1 if rng.random() < 0.6 else -1)
            pts, *_x = march(tree, p + R[:, 0] * w * 0.72, nn, way_, rng.uniform(8, 34) * s, 0.35 * s, 3.2)
            for a, e in zip(pts, pts[1:]):
                if way_ @ up < 0:
                    a, e = e, a
                t.ladder(a, e, unit(nn), 0.6 * s, b, 'brass', 0.5 * s)
    for _ in range(int(n * 0.55 * lights)):  # rooms behind the plates: rows of lit windows that follow the hull round
        g = spot()
        if g is None:
            continue
        b, p, nn, tree = g
        side_, W, H = unit(np.cross(up, nn)), 8.0, 4.0
        for storey in range(int(rng.integers(1, 4))):
            q, m = near(tree, p + unit(up - nn * (up @ nn)) * storey * 5.2)
            if q is None:
                break
            for _k in range(int(rng.integers(1, 7))):
                a = unit(np.cross(up, m))
                R = np.column_stack([a, np.cross(m, a), m])
                flat = True
                for u, v in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
                    c, cn = near(tree, q + R @ V(u * W * 0.48, v * H * 0.46, 0), 2.0)
                    if c is None or cn @ m < 0.9 or abs((c - q) @ m) > 0.35:
                        flat = False
                if not flat:
                    break
                t.metal('window frames', 'coal', b, True).cube(q + m * 0.02, (W * 0.5, H * 0.42, 0.3), R)
                t.windows(q + m * 0.36, W * 0.97, H * 0.8, R, b)
                q, m2 = near(tree, q + a * W * 1.01, 2.5)
                if q is None or m2 @ m < 0.8:
                    break
                m = m2
    for _ in range(int(n * 0.8 * pipes)):  # pipes, a few side by side, that turn corners together
        g = spot()
        if g is None:
            continue
        b, p, nn, tree = g
        m = int(rng.integers(1, 5))
        r = rng.uniform(0.12, 0.42) * s
        side_ = unit(np.cross(up, nn))
        way_ = up * (1 if rng.random() < 0.5 else -1) if rng.random() < 0.7 else side_
        legs = [(way_, rng.uniform(10, 50)), (side_ if way_ @ up else up, rng.uniform(4, 16)), (way_, rng.uniform(8, 40))][: int(rng.integers(1, 4))]
        for k in range(m):
            q, qn = near(tree, p + unit(np.cross(way_, nn)) * k * r * 2.6)
            if q is None:
                break
            line_ = []
            for w_, long in legs:
                pts, q, qn = march(tree, q, qn, w_, (long + k * 1.2) * s, r * 1.25)
                line_ += pts if not line_ else pts[1:]
            if len(line_) > 1:
                t.metal('conduits', K if rng.random() < 0.7 else ('iron', 'copper', 'slate blue')[int(rng.integers(3))], b, True).pipe(line_, r, 5, curve=False)
                for j in range(1, len(line_) - 1, 3):
                    t.metal('clips', 'iron', b, True).ball(line_[j], r * 1.35, 6, 4)
    for _ in range(int(n * 3.2 * boxes)):  # boxes, vents, plates that were put on later
        g = spot(False)
        if g is None:
            continue
        b, p, nn, tree = g
        a = np.cross(up, nn)
        a = unit(a) if np.linalg.norm(a) > 0.2 else X
        R = np.column_stack([a, np.cross(nn, a), nn])
        z = np.exp(rng.normal(0, 0.55, 3)) * [0.8, 1.0, 0.38] * s
        t.metal('fittings', (K, 'iron', 'coal', 'slate blue')[int(rng.integers(4))], b, True).cube(p + nn * z[2] * 0.6, tuple(z), R)
        if rng.random() < 0.12:
            t.light('hull lamps', lamp, b, False).ball(p + nn * (z[2] * 1.6 + 0.2 * s), 0.18 * s, 6, 4)
