# Models the player cars for Apex Circuit ("gt") and Fast Lane ("street"), and the other rides of Fast
# Lane ("muscle", "micro" and "bike"), with Blender's Python module and writes them as compact mesh
# data. Development only: the games load the files it writes.
#
#   python3 -m venv /tmp/blender && /tmp/blender/bin/pip install bpy
#   /tmp/blender/bin/python dev/models/toon-cars.py games/_shared/toon-cars-data.js gt street
#   /tmp/blender/bin/python dev/models/toon-cars.py games/fast-lane/rides-data.js muscle micro bike
#
# The proportions are exaggerated on purpose: big wheels, short squashed bodies, wide arches and
# oversized wings. To calm a car down, change the numbers in SPEC and run this again.
import base64
import math
import struct
import sys

import bpy  # must come before bmesh
import bmesh
from mathutils import Vector

# Lengths in metres. fa / ra: axle positions (front is +y here), rf / rr: wheel radii,
# wf / wr: tyre widths, arch_f / arch_r: how far the arches reach from the centre line.
SPEC = {
    'gt': dict(fa=1.23, ra=-1.20, rf=0.40, rr=0.47, wf=0.38, wr=0.48, arch_f=1.10, arch_r=1.20, roof=1.17),
    'street': dict(fa=1.20, ra=-1.16, rf=0.40, rr=0.45, wf=0.36, wr=0.44, arch_f=1.06, arch_r=1.13, roof=1.25),
    'muscle': dict(fa=1.45, ra=-1.36, rf=0.41, rr=0.49, wf=0.34, wr=0.52, arch_f=1.10, arch_r=1.18, roof=1.36, spokes=5),
    'micro': dict(fa=1.02, ra=-1.02, rf=0.31, rr=0.31, wf=0.22, wr=0.22, arch_f=0.84, arch_r=0.84, roof=1.52, spokes=3),
    'bike': dict(fa=0.74, ra=-0.70, rf=0.33, rr=0.34, wf=0.13, wr=0.20, arch_f=0.115, arch_r=0.15, roof=0, spokes=6, single=True),
}
MATS = ['paint', 'glass', 'trim', 'tyre', 'rim', 'head', 'tail', 'accent', 'metal', 'stripe']


def mk(name, verts, faces, mat, bevel=0, seg=1, ang=30):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o['m'] = MATS.index(mat)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.angle_limit, b.use_clamp_overlap = bevel, seg, math.radians(ang), True
    return o


def loft(name, stations, mat, **k):
    """stations: (y, [(x, z) half section from bottom centre to top centre])"""
    V, F, m = [], [], 0
    for y, half in stations:
        pts = [(x, y, z) for x, z in half] + [(-x, y, z) for x, z in reversed(half) if x > 1e-6]
        m = len(pts)
        V += pts
    for i in range(len(stations) - 1):
        for j in range(m):
            F.append((i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j))
    F.append(tuple(range(m)))
    F.append(tuple(range((len(stations) - 1) * m, len(stations) * m)))
    return mk(name, V, F, mat, **k)


def box(name, c, s, mat, bevel=0.012, rot=(0, 0, 0), taper=None):
    x, y, z = s
    V = [(sx * x / 2, sy * y / 2, sz * z / 2) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    if taper:
        V = [(vx * (taper[0] if vz > 0 else 1), vy * (taper[1] if vz > 0 else 1), vz) for vx, vy, vz in V]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mk(name, V, F, mat, bevel=bevel)
    o.location, o.rotation_euler = c, rot
    return o


def cyl(name, c, r, d, mat, axis='X', n=20, bevel=0, r2=None):
    rot = (0, math.pi / 2, 0) if axis == 'X' else (math.pi / 2, 0, 0) if axis == 'Y' else (0, 0, 0)
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=d, location=c, rotation=rot)
    o = bpy.context.object
    o.name = name
    o['m'] = MATS.index(mat)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.angle_limit = bevel, 1, math.radians(40)
    return o


def plate(name, pts, mat, thick):
    a, b, c = [Vector(p) for p in pts[:3]]
    n = (b - a).cross(c - a).normalized() * thick
    k = len(pts)
    V = [tuple(Vector(p)) for p in pts] + [tuple(Vector(p) + n) for p in pts]
    F = [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)]
    return mk(name, V, F, mat)


def flare(side, y, z, r0, r1, x0, x1, a0, a1, n=12):
    """A chunky wheel arch: a band that swells out and rolls over at the lip."""
    V, F = [], []
    prof = [(r0, x0), (r1 + 0.02, x0), (r1, x1 - 0.10), (r1 - 0.05, x1), (r0, x1)]
    k = len(prof)
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        for r, x in prof:
            V.append((side * x, y + math.cos(a) * r, z + math.sin(a) * r))
    for i in range(n):
        for j in range(k):
            F.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    F += [tuple(range(k)), tuple(range(n * k + k - 1, n * k - 1, -1))]
    return mk('flare', V, F, 'paint')


def strut(a, b, w, mat='paint'):
    a, b = Vector(a), Vector(b)
    d = b - a
    o = box('strut', (a + b) / 2, (w, w * 0.8, d.length), mat, bevel=0)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o


def section(y, zb, wl, zm, wm, zs, ws, zt, wt=0.42):
    return (y, [(0, zb), (wl, zb), (wm, zm), (wm - 0.02, zm + 0.07), (ws, zs), (wt, zt), (0, zt + 0.015)])


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def wheel(r, w, spokes, single=False):
    """One wheel at the origin, outer face towards +x. A single one, for a bike, has two faces and can be seen through."""
    reset()
    if single:
        n = 24
        V, F = [], []
        for i in range(n):
            a = 2 * math.pi * i / n
            for rr, x in ((r * .78, -w * .42), (r * .95, -w / 2), (r, 0), (r * .95, w / 2), (r * .78, w * .42), (r * .70, w * .22), (r * .70, -w * .22)):
                V.append((x, math.cos(a) * rr, math.sin(a) * rr))
        o = 7
        for i in range(n):
            k = (i + 1) % n
            for j in range(o):
                F.append((i * o + j, k * o + j, k * o + (j + 1) % o, i * o + (j + 1) % o))
        mk('tyre', V, F, 'tyre')
        cyl('hub', (0, 0, 0), r * .2, w * .9, 'accent', n=10)
        cyl('disc', (w * .36, 0, 0), r * .46, .015, 'metal', n=16)
        for k in range(spokes):
            a = 2 * math.pi * k / spokes
            s = box('spoke', (0, 0, 0), (w * .3, r * .1, r * .62), 'rim', bevel=0)
            s.rotation_euler = (a, 0, 0)
            s.location = (0, -math.sin(a) * r * .42, math.cos(a) * r * .42)
        return export()
    cyl('tyre', (0, 0, 0), r, w, 'tyre', n=24, bevel=0.045)
    face = w / 2
    cyl('dish', (face - 0.03, 0, 0), r * 0.72, 0.08, 'trim', n=20)
    n = 20
    V, F = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        for rr, x in ((r * 0.78, face + 0.012), (r * 0.66, face + 0.022), (r * 0.62, face - 0.01)):
            V.append((x, math.cos(a) * rr, math.sin(a) * rr))
    for i in range(n):
        k = (i + 1) % n
        for j in range(2):
            F.append((i * 3 + j, k * 3 + j, k * 3 + j + 1, i * 3 + j + 1))
    lip = mk('lip', V, F, 'rim')
    me = lip.data
    for poly in me.polygons:
        if poly.normal.x < 0:
            poly.flip()
    for k in range(spokes):
        a = 2 * math.pi * k / spokes + 0.3
        o = box('spoke', (0, 0, 0), (0.035, r * 0.26, r * 0.66), 'rim', bevel=0, taper=(1, 1.35))
        o.rotation_euler = (a, 0, 0)
        o.location = (face + 0.012, -math.sin(a) * r * 0.33, math.cos(a) * r * 0.33)
    cyl('hub', (face + 0.02, 0, 0), r * 0.16, 0.05, 'accent', n=8)
    return export()


def body(kind):
    reset()
    P = SPEC[kind]
    gt = kind == 'gt'
    FA, RA, RF, RR, roof = P['fa'], P['ra'], P['rf'], P['rr'], P['roof']
    if gt:
        S = [(2.02, .19, .60, .33, .66, .44, .58, .47), (1.86, .13, .80, .34, .86, .53, .74, .57), (1.23, .13, .84, .40, .90, .69, .80, .70),
             (.66, .13, .80, .42, .86, .78, .78, .81), (0, .13, .78, .42, .84, .82, .78, .84), (-.66, .13, .82, .44, .88, .90, .82, .91),
             (-1.20, .15, .88, .48, .94, .97, .86, .98), (-1.72, .26, .86, .54, .92, .97, .82, 1.0), (-1.92, .38, .78, .60, .86, .92, .78, .97)]
        wsb, wst, rt, rb, wB, wT, zb1 = .72, .10, -.44, -1.44, .72, .50, .79
    else:
        S = [(1.98, .24, .76, .42, .84, .62, .80, .65), (1.90, .17, .84, .42, .90, .67, .82, .71), (1.20, .16, .86, .46, .90, .79, .84, .82),
             (.60, .16, .84, .47, .88, .85, .84, .90), (0, .16, .83, .47, .87, .88, .84, .92), (-.70, .16, .85, .48, .89, .92, .86, .95),
             (-1.16, .18, .88, .52, .92, .97, .86, .99), (-1.78, .26, .86, .56, .90, .98, .84, 1.01), (-1.96, .36, .82, .62, .88, .94, .82, .99)]
        wsb, wst, rt, rb, wB, wT, zb1 = .62, .04, -.58, -1.40, .74, .58, .86
    b = loft('body', [section(*s) for s in S], 'paint', bevel=.025, seg=1, ang=16)
    for y, r in ((FA, RF), (RA, RR)):
        c = cyl('cut', (0, y, r), r + .07, 3, 'trim', n=24)
        c['cut'] = 1
        m = b.modifiers.new('w', 'BOOLEAN')
        m.object, m.operation, m.solver = c, 'DIFFERENCE', 'EXACT'
        cyl('well', (0, y, r), r + .06, 1.3, 'trim', n=16)
    for side in (-1, 1):
        flare(side, FA, RF, RF + .06, RF + .17, .66, P['arch_f'], -4, 186)
        flare(side, RA, RR, RR + .06, RR + .19, .66, P['arch_r'], -4, 158)  # cut short, so the fat tyre shows from behind
    # Greenhouse: small and low, so the wheels and body look bigger.
    G = [(-wB, wsb, zb1), (wB, wsb, zb1), (wT, wst, roof), (-wT, wst, roof), (-wT, rt, roof - .01), (wT, rt, roof - .01), (wB, rb, zb1 + .12), (-wB, rb, zb1 + .12)]
    mk('glass', G, [(0, 1, 2, 3), (3, 2, 5, 4), (4, 5, 6, 7), (1, 6, 5, 2), (0, 3, 4, 7), (0, 7, 6, 1)], 'glass')
    plate('roof', [(-wT - .03, rt - .05, roof - .008), (wT + .03, rt - .05, roof - .008), (wT + .03, wst + .06, roof), (-wT - .03, wst + .06, roof)], 'paint', .045)
    # Twin racing stripes over the bonnet, roof and tail.
    for s in (-1, 1):
        x0, x1 = s * .07, s * .25
        lo, hi = min(x0, x1), max(x0, x1)
        plate('stripe', [(lo, rt - .04, roof + .037), (hi, rt - .04, roof + .037), (hi, wst + .05, roof + .045), (lo, wst + .05, roof + .045)], 'stripe', .008)
        run = [s2 for s2 in S if s2[0] > .6]
        for a, c in zip(run[:-1], run[1:]):
            za, zc = a[7] + .018, c[7] + .018
            plate('stripe', [(lo, c[0], zc), (hi, c[0], zc), (hi, a[0], za), (lo, a[0], za)], 'stripe', .012)
    for s in (-1, 1):
        strut((s * wB, wsb + .02, zb1), (s * wT, wst + .02, roof + .015), .08)
        strut((s * wB, rb, zb1 + .11), (s * wT, rt, roof + .01), .14)
        strut((s * (wB - .02), rt + .16, zb1 + .07), (s * (wT + .01), rt + .18, roof), .09)
        box('mir', (s * (wB + .27), wsb - .16, zb1 + .16), (.26, .13, .17), 'paint', bevel=.03)
        strut((s * (wB + .02), wsb - .16, zb1 + .03), (s * (wB + .18), wsb - .16, zb1 + .12), .04, 'trim')
        box('skirt', (s * .98, 0, .17), (.20, 1.30, .13), 'trim', bevel=.02)
        box('vent', (s * .885, -.36, .66), (.08, .30, .20), 'trim', bevel=.02, rot=(math.radians(-14), 0, 0))
        box('door', (s * .872, .22, .60), (.03, .016, .42), 'trim', bevel=0)
    if gt:
        box('split', (0, 1.90, .11), (1.92, .42, .05), 'trim', bevel=.015)
        box('grille', (0, 1.985, .32), (1.02, .12, .20), 'trim', bevel=.03)
        for s in (-1, 1):
            box('intake', (s * .70, 1.88, .30), (.26, .20, .22), 'trim', bevel=.03, rot=(0, 0, -s * .35))
            plate('hl', [(s * .36, 2.0, .475), (s * .76, 1.82, .60), (s * .80, 1.85, .46), (s * .42, 2.03, .385)][::s], 'head', .04)
            box('hv', (s * .46, 1.10, .735), (.26, .34, .04), 'trim', bevel=.01, rot=(.16, 0, 0))
            box('canard', (s * .95, 1.86, .36), (.26, .26, .03), 'accent', bevel=0, rot=(.2, s * .15, 0))
        ty = -1.93
        for s in (-1, 1):
            box('tl', (s * .50, ty, .82), (.56, .07, .11), 'tail', bevel=.02)
            box('tl2', (s * .76, ty + .02, .69), (.12, .07, .26), 'tail', bevel=.02)
        box('panel', (0, ty + .02, .73), (1.46, .05, .30), 'trim', bevel=.02)
        box('diff', (0, -1.82, .31), (1.26, .46, .22), 'trim', bevel=.02)
        for i in (-3, -2, -1, 0, 1, 2, 3):
            box('fin', (i * .18, -1.95, .28), (.035, .28, .18), 'metal', bevel=0)
        for s in (-1, 1):
            cyl('ex', (s * .28, -2.02, .50), .115, .22, 'metal', axis='Y', n=14)
            cyl('exi', (s * .28, -2.035, .50), .085, .22, 'trim', axis='Y', n=14)
        # The wing: far too big, on tall swan-neck struts.
        box('wing', (0, -1.90, 1.62), (2.34, .52, .055), 'accent', bevel=.015, rot=(-.14, 0, 0))
        box('wing2', (0, -2.18, 1.72), (2.34, .18, .04), 'accent', bevel=.01, rot=(-.6, 0, 0))
        for s in (-1, 1):
            box('end', (s * 1.18, -1.98, 1.58), (.045, .74, .42), 'accent', bevel=.01)
            strut((s * .46, -1.62, .94), (s * .46, -1.86, 1.60), .07, 'trim')
    else:
        box('bump', (0, 1.98, .33), (1.98, .22, .24), 'trim', bevel=.04)
        box('split', (0, 2.0, .14), (2.0, .36, .06), 'trim', bevel=.01)
        box('grille', (0, 1.99, .55), (1.56, .06, .19), 'trim', bevel=.02)
        for s in (-1, 1):
            box('hl', (s * .60, 2.02, .55), (.36, .05, .16), 'head', bevel=.02)
            cyl('fog', (s * .30, 2.10, .33), .075, .05, 'head', axis='Y', n=10)
        # Bonnet scoop.
        box('scoop', (0, 1.02, .90), (.62, .66, .18), 'trim', bevel=.04, rot=(.09, 0, 0))
        ty = -1.965
        box('panel', (0, ty, .79), (1.62, .07, .24), 'trim', bevel=.02)
        for s in (-1, 1):
            for k in range(3):
                box('tl', (s * (.31 + .21 * k), ty - .035, .79), (.18, .06, .18), 'tail', bevel=.015)
        box('rbump', (0, -1.98, .48), (2.0, .24, .24), 'paint', bevel=.05)
        box('val', (0, -1.95, .29), (1.78, .22, .18), 'trim', bevel=.03)
        box('plate', (0, -2.11, .49), (.50, .03, .14), 'metal', bevel=.004)
        for s in (-1, 1):
            for x in (.46, .70):
                cyl('ex', (s * x, -2.06, .27), .095, .24, 'metal', axis='Y', n=14)
                cyl('exi', (s * x, -2.075, .27), .068, .24, 'trim', axis='Y', n=14)
        # A big whale-tail spoiler.
        box('duck', (0, -1.92, 1.17), (1.86, .50, .07), 'paint', bevel=.02, rot=(-.30, 0, 0))
        box('ducklip', (0, -2.15, 1.27), (1.86, .10, .05), 'trim', bevel=.01, rot=(-.5, 0, 0))
        for s in (-1, 1):
            box('duckleg', (s * .74, -1.80, 1.06), (.14, .40, .20), 'paint', bevel=.02)
        for k in range(3):
            box('louv', (0, -.76 - .22 * k, 1.20 - .10 * k), (1.02, .18, .03), 'trim', bevel=0, rot=(-.18, 0, 0))
    return export()


def shell(P, S, cab, stripes=False, roof_mat='paint', arches=(.17, .19)):
    """What every closed car has: a body cut out over its wheels, arches, glass, pillars, mirrors and a roof."""
    FA, RA, RF, RR, roof = P['fa'], P['ra'], P['rf'], P['rr'], P['roof']
    wsb, wst, rt, rb, wB, wT, zb1, zb2 = cab
    b = loft('body', [section(*s) for s in S], 'paint', bevel=.025, seg=1, ang=16)
    for y, r in ((FA, RF), (RA, RR)):
        c = cyl('cut', (0, y, r), r + .06, 3, 'trim', n=24)
        c['cut'] = 1
        m = b.modifiers.new('w', 'BOOLEAN')
        m.object, m.operation, m.solver = c, 'DIFFERENCE', 'EXACT'
        cyl('well', (0, y, r), r + .05, P['arch_f'] * 1.2, 'trim', n=16)
    for side in (-1, 1):
        flare(side, FA, RF, RF + .05, RF + arches[0], P['arch_f'] * .62, P['arch_f'], -4, 184)
        flare(side, RA, RR, RR + .05, RR + arches[1], P['arch_r'] * .62, P['arch_r'], -4, 176)
    G = [(-wB, wsb, zb1), (wB, wsb, zb1), (wT, wst, roof), (-wT, wst, roof), (-wT, rt, roof - .01), (wT, rt, roof - .01), (wB, rb, zb2), (-wB, rb, zb2)]
    mk('glass', G, [(0, 1, 2, 3), (3, 2, 5, 4), (4, 5, 6, 7), (1, 6, 5, 2), (0, 3, 4, 7), (0, 7, 6, 1)], 'glass')
    plate('roof', [(-wT - .03, rt - .05, roof - .008), (wT + .03, rt - .05, roof - .008), (wT + .03, wst + .06, roof), (-wT - .03, wst + .06, roof)], roof_mat, .05)
    if stripes:
        for s in (-1, 1):
            lo, hi = sorted((s * .08, s * .30))
            plate('stripe', [(lo, rt - .04, roof + .042), (hi, rt - .04, roof + .042), (hi, wst + .05, roof + .05), (lo, wst + .05, roof + .05)], 'stripe', .008)
            for run in ([q for q in S if q[0] > wsb - .1], [q for q in S if q[0] < rb + .1]):
                for a, c in zip(run[:-1], run[1:]):
                    za, zc = a[7] + .018, c[7] + .018
                    plate('stripe', [(lo, c[0], zc), (hi, c[0], zc), (hi, a[0], za), (lo, a[0], za)], 'stripe', .012)
    for s in (-1, 1):
        strut((s * wB, wsb + .02, zb1), (s * wT, wst + .02, roof + .015), .07, roof_mat)
        strut((s * wB, rb, zb2 - .01), (s * wT, rt, roof + .01), .13, roof_mat)
        box('mir', (s * (wB + .20), wsb - .14, zb1 + .17), (.22, .12, .16), 'paint', bevel=.03)
        strut((s * (wB - .02), wsb - .14, zb1 + .02), (s * (wB + .14), wsb - .14, zb1 + .12), .04, 'trim')


def body_muscle():
    """Long bonnet, short tail, an engine that does not fit under it."""
    reset()
    P = SPEC['muscle']
    S = [(2.38, .34, .88, .52, .96, .74, .92, .78), (2.28, .24, .93, .50, 1.0, .82, .94, .86), (1.45, .20, .95, .50, 1.0, .90, .95, .94),
         (.60, .20, .93, .50, .97, .93, .93, .98), (-.20, .20, .93, .50, .97, .95, .93, 1.0), (-.90, .20, .94, .52, .98, 1.02, .95, 1.04),
         (-1.45, .22, .95, .54, 1.02, 1.06, .97, 1.08), (-2.08, .30, .94, .58, 1.0, 1.05, .94, 1.08), (-2.36, .40, .90, .64, .96, 1.0, .92, 1.05)]
    shell(P, S, (.40, -.18, -.92, -1.72, .82, .62, .95, 1.05), stripes=True)
    for s in (-1, 1):
        box('skirt', (s * 1.0, .05, .22), (.18, 1.70, .14), 'trim', bevel=.02)
        box('door', (s * .955, .20, .66), (.03, .016, .48), 'trim', bevel=0)
        box('door', (s * .965, -.86, .70), (.03, .016, .48), 'trim', bevel=0)
        box('gill', (s * .975, .92, .70), (.05, .07, .22), 'trim', bevel=0, rot=(-.3, 0, 0))
        box('gill', (s * .975, .78, .70), (.05, .07, .22), 'trim', bevel=0, rot=(-.3, 0, 0))
        # Exhausts down each side, two pipes a side.
        for k in range(2):
            cyl('ex', (s * (1.02 + .03 * k), .05 - .1 * k, .25 + .13 * k), .062, 1.5, 'metal', axis='Y', n=10)
            cyl('exi', (s * (1.02 + .03 * k), -.72 - .1 * k, .25 + .13 * k), .045, .1, 'trim', axis='Y', n=10)
    # A wide mouth with the lamps in it, under a brow.
    box('mouth', (0, 2.38, .62), (1.80, .12, .28), 'trim', bevel=.03)
    box('brow', (0, 2.36, .80), (1.94, .22, .09), 'paint', bevel=.03)
    for k in range(3):
        box('bar', (0, 2.45, .54 + .08 * k), (.98, .03, .025), 'metal', bevel=0)
    for s in (-1, 1):
        for x in (.62, .82):
            cyl('hl', (s * x, 2.45, .62), .088, .05, 'head', axis='Y', n=14)
    box('bump', (0, 2.42, .40), (1.96, .20, .15), 'metal', bevel=.04)
    box('chin', (0, 2.36, .24), (1.80, .24, .12), 'trim', bevel=.02)
    # The blower: a block with two rows of trumpets.
    box('cowl', (0, 1.32, 1.0), (.74, .86, .14), 'trim', bevel=.03)
    box('blower', (0, 1.30, 1.13), (.50, .66, .18), 'metal', bevel=.04)
    box('hat', (0, 1.34, 1.27), (.56, .52, .13), 'accent', bevel=.03, taper=(.86, .9))
    for s in (-1, 0, 1):
        box('butterfly', (s * .17, 1.60, 1.27), (.13, .03, .08), 'trim', bevel=0)
    cyl('pulley', (0, 1.68, 1.09), .12, .06, 'trim', axis='Y', n=14)
    # Lamps right across the tail.
    ty = -2.38
    box('panel', (0, ty, .86), (1.82, .08, .26), 'trim', bevel=.02)
    for s in (-1, 1):
        for k in range(3):
            box('tl', (s * (.30 + .23 * k), ty - .04, .86), (.20, .06, .17), 'tail', bevel=.015)
    box('rbump', (0, -2.40, .56), (1.98, .20, .17), 'metal', bevel=.04)
    box('val', (0, -2.32, .36), (1.76, .22, .20), 'trim', bevel=.03)
    box('plate', (0, -2.51, .56), (.50, .03, .13), 'stripe', bevel=.004)
    box('duck', (0, -2.26, 1.15), (1.80, .42, .06), 'trim', bevel=.02, rot=(-.22, 0, 0))
    for s in (-1, 1):
        box('duckleg', (s * .76, -2.18, 1.08), (.10, .30, .12), 'trim', bevel=.01)
    return export()


def body_micro():
    """A bubble on four little wheels, with the key to wind it up still in its back."""
    reset()
    P = SPEC['micro']
    S = [(1.56, .30, .50, .44, .60, .60, .52, .64), (1.42, .20, .64, .42, .73, .74, .64, .80), (1.02, .17, .69, .42, .77, .86, .72, .92),
         (.40, .17, .70, .42, .77, .90, .74, .95), (-.30, .17, .70, .42, .77, .92, .74, .96), (-1.02, .18, .70, .44, .77, .93, .73, .97),
         (-1.42, .24, .66, .46, .74, .88, .66, .93), (-1.57, .34, .56, .50, .66, .76, .56, .82)]
    shell(P, S, (1.02, .42, -1.02, -1.46, .70, .57, .90, .92), roof_mat='stripe', arches=(.13, .13))
    for s in (-1, 1):
        strut((s * .72, -.12, .94), (s * .60, -.14, 1.52), .07, 'stripe')
        box('door', (s * .765, .50, .66), (.03, .014, .46), 'trim', bevel=0)
        box('door', (s * .765, -.20, .66), (.03, .014, .46), 'trim', bevel=0)
        box('handle', (s * .775, -.08, .80), (.03, .13, .03), 'metal', bevel=0)
        box('skirt', (s * .73, 0, .17), (.10, 1.40, .08), 'trim', bevel=.01)
        # Big round eyes.
        cyl('rim', (s * .47, 1.44, .68), .165, .16, 'metal', axis='Y', n=18)
        cyl('hl', (s * .47, 1.53, .68), .13, .03, 'head', axis='Y', n=18)
        cyl('tl', (s * .50, -1.58, .62), .085, .06, 'tail', axis='Y', n=12)
        cyl('tl', (s * .50, -1.55, .80), .06, .06, 'head', axis='Y', n=12)
    box('smile', (0, 1.555, .47), (.62, .05, .09), 'trim', bevel=.02)
    box('bump', (0, 1.58, .32), (1.26, .13, .10), 'metal', bevel=.03)
    box('rbump', (0, -1.60, .34), (1.26, .13, .10), 'metal', bevel=.03)
    box('plate', (0, -1.625, .52), (.36, .03, .12), 'accent', bevel=.004)
    cyl('ex', (.34, -1.64, .24), .05, .18, 'metal', axis='Y', n=10)
    # The wind-up key.
    cyl('shaft', (0, -1.70, .80), .035, .34, 'metal', axis='Y', n=8)
    for s in (-1, 1):
        cyl('key', (s * .15, -1.86, .80), .13, .045, 'accent', axis='Y', n=16)
        cyl('keyh', (s * .15, -1.86, .80), .055, .055, 'trim', axis='Y', n=10)
    # A roof rack with a suitcase.
    for s in (-1, 1):
        box('rack', (s * .44, -.34, 1.60), (.035, 1.0, .035), 'metal', bevel=0)
    for y in (-.74, -.34, .06):
        box('rack', (0, y, 1.60), (.92, .035, .035), 'metal', bevel=0)
    box('case', (-.06, -.42, 1.71), (.62, .46, .18), 'accent', bevel=.03)
    box('strap', (.10, -.42, 1.71), (.05, .48, .195), 'trim', bevel=0)
    return export()


def body_bike():
    reset()
    P = SPEC['bike']
    FA, RA, RF, RR = P['fa'], P['ra'], P['rf'], P['rr']
    # Frame, engine and tank.
    box('engine', (0, .06, .42), (.34, .50, .34), 'metal', bevel=.05)
    box('case', (0, -.16, .34), (.38, .34, .22), 'trim', bevel=.04)
    for k in range(4):
        box('fin', (0, .12, .50 + .05 * k), (.37, .30, .018), 'trim', bevel=0)
    mk('tank', [(-.09, .46, .78), (.09, .46, .78), (.17, .20, .74), (-.17, .20, .74), (-.12, -.16, .70), (.12, -.16, .70),
                (-.07, .42, .92), (.07, .42, .92), (.14, .20, 1.0), (-.14, .20, 1.0), (-.09, -.16, .84), (.09, -.16, .84)],
       [(0, 1, 2, 3), (3, 2, 5, 4), (6, 9, 8, 7), (9, 10, 11, 8), (0, 6, 7, 1), (1, 7, 8, 2), (2, 8, 11, 5), (5, 11, 10, 4), (4, 10, 9, 3), (3, 9, 6, 0)], 'paint', bevel=.02)
    box('seat', (0, -.36, .80), (.26, .44, .09), 'trim', bevel=.03, rot=(.10, 0, 0))
    mk('tail', [(-.13, -.50, .78), (.13, -.50, .78), (.10, -.52, .92), (-.10, -.52, .92), (-.05, -.98, .98), (.05, -.98, .98), (.04, -1.0, 1.05), (-.04, -1.0, 1.05)],
       [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (0, 3, 2, 1), (4, 5, 6, 7)], 'paint', bevel=.01)
    box('tl', (0, -1.0, 1.0), (.16, .05, .07), 'tail', bevel=.01)
    box('plate', (0, -.98, .72), (.20, .02, .13), 'stripe', bevel=0, rot=(-.3, 0, 0))
    strut((0, -.88, .94), (0, -.98, .72), .04, 'trim')
    # Swinging arm, forks, mudguard.
    for s in (-1, 1):
        strut((s * .13, -.14, .36), (s * .13, RA, RR), .07, 'metal')
        strut((s * .10, .47, .92), (s * .10, FA, RF), .06, 'accent')
        strut((s * .10, .56, .70), (s * .10, FA + .01, RF), .075, 'metal')
        box('foot', (s * .22, -.24, .36), (.14, .05, .03), 'metal', bevel=0)
        # Handlebars, mirrors.
        strut((s * .05, .42, 1.0), (s * .34, .30, 1.02), .04, 'trim')
        box('grip', (s * .36, .29, 1.02), (.13, .06, .055), 'tyre', bevel=.01, rot=(0, 0, s * .35))
        strut((s * .22, .40, 1.02), (s * .30, .46, 1.18), .022, 'trim')
        box('mir', (s * .33, .46, 1.21), (.15, .04, .09), 'paint', bevel=.015)
        # Two stripes down each flank of the fairing.
        plate('flank', [(s * .165, .62, .74), (s * .20, .16, .66), (s * .19, .08, .40), (s * .15, .44, .44)][::s], 'paint', .02)
        plate('stripe', [(s * .19, .50, .66), (s * .215, .30, .625), (s * .21, .22, .46), (s * .185, .40, .48)][::s], 'stripe', .014)
    arch = flare(1, FA, RF, RF + .02, RF + .05, -.075, .075, 20, 150)
    arch['m'] = MATS.index('paint')
    # Nose and screen.
    mk('nose', [(-.17, .50, .80), (.17, .50, .80), (.14, .54, 1.04), (-.14, .54, 1.04), (-.08, .84, .84), (.08, .84, .84), (.09, .76, .98), (-.09, .76, .98)],
       [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (0, 3, 2, 1), (4, 5, 6, 7)], 'paint', bevel=.02)
    for s in (-1, 1):
        box('hl', (s * .055, .83, .90), (.085, .05, .07), 'head', bevel=.01, rot=(.5, 0, 0))
    plate('screen', [(-.12, .60, 1.03), (.12, .60, 1.03), (.10, .46, 1.24), (-.10, .46, 1.24)], 'glass', .015)
    # A fat pipe on the right.
    strut((.14, .20, .30), (.20, -.30, .32), .08, 'metal')
    o = cyl('ex', (.22, -.62, .44), .075, .56, 'metal', axis='Y', n=12, r2=.06)
    o.rotation_euler = (math.radians(90 + 14), 0, 0)
    return export()


def rider():
    """Whoever is on the bike, in leathers. A part of its own, so that it can come off."""
    reset()
    box('hips', (0, -.34, .93), (.36, .32, .24), 'trim', bevel=.07)
    o = box('back', (0, -.08, 1.16), (.42, .30, .56), 'accent', bevel=.09, taper=(1.12, .95))
    o.rotation_euler = (math.radians(-52), 0, 0)
    box('hump', (0, -.10, 1.33), (.20, .34, .12), 'accent', bevel=.05, rot=(math.radians(34), 0, 0))
    plate('stripe', [(-.07, -.24, 1.265), (.07, -.24, 1.265), (.07, .02, 1.435), (-.07, .02, 1.435)], 'stripe', .02)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=.18, location=(0, .24, 1.47))
    h = bpy.context.object
    h.scale = (.92, 1.12, 1.0)
    h['m'] = MATS.index('paint')
    mk('visor', [(-.15, .34, 1.52), (.15, .34, 1.52), (.15, .34, 1.42), (-.15, .34, 1.42), (-.08, .455, 1.52), (.08, .455, 1.52), (.08, .455, 1.42), (-.08, .455, 1.42)],
       [(0, 1, 5, 4), (3, 7, 6, 2), (4, 5, 6, 7), (0, 4, 7, 3), (1, 2, 6, 5), (0, 3, 2, 1)], 'glass', bevel=.01)
    box('crest', (0, .20, 1.655), (.05, .26, .03), 'stripe', bevel=.01)
    for s in (-1, 1):
        strut((s * .24, .06, 1.34), (s * .37, .14, 1.12), .13, 'accent')
        strut((s * .37, .12, 1.14), (s * .35, .30, 1.04), .105, 'accent')
        box('glove', (s * .355, .31, 1.03), (.10, .12, .09), 'tyre', bevel=.02)
        strut((s * .15, -.34, .92), (s * .27, .08, .80), .17, 'trim')
        strut((s * .27, .08, .82), (s * .24, -.24, .44), .135, 'trim')
        box('knee', (s * .29, .10, .80), (.12, .12, .14), 'paint', bevel=.03)
        box('boot', (s * .23, -.17, .40), (.11, .28, .12), 'tyre', bevel=.03)
    return export()


SOFT = ('tyre', 'ex', 'flare', 'body')


def export():
    dg = bpy.context.evaluated_depsgraph_get()
    pos, nor, mat = [], [], []
    for o in bpy.context.scene.objects:
        if o.type != 'MESH' or o.get('cut'):
            continue
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        mw = o.matrix_world
        nm = mw.to_3x3().inverted().transposed()
        for t in me.loop_triangles:
            n = (nm @ t.normal).normalized()
            for vi in t.vertices:
                v = mw @ me.vertices[vi].co
                # Blender: x right, y forward, z up. Games: x right, y up, front is -z.
                pos += [round(v.x * 1000), round(v.z * 1000), round(-v.y * 1000)]
            nor += [round(n.x * 127), round(n.z * 127), round(-n.y * 127)]
            mat.append(o.get('m', 2))
        ev.to_mesh_clear()
    b64 = lambda raw: base64.b64encode(raw).decode()
    return dict(tris=len(mat), p=b64(struct.pack('<%dh' % len(pos), *pos)), n=b64(struct.pack('<%db' % len(nor), *nor)), m=b64(bytes(mat)))


def js(d):
    return "{ tris: %d,\n      p: '%s',\n      n: '%s',\n      m: '%s' }" % (d['tris'], d['p'], d['n'], d['m'])


BODIES = {'muscle': body_muscle, 'micro': body_micro, 'bike': body_bike}

target, kinds = sys.argv[1], sys.argv[2:] or ['gt', 'street']
own = any(kind in BODIES for kind in kinds)
name = 'toonRideData' if own else 'toonCarData'
out = ['// Mesh data for %s. Made by dev/models/toon-cars.py; do not edit by hand.' % ('the other rides of Fast Lane' if own else 'the two player cars'),
       '// p: positions (int16 mm), n: one normal per triangle (int8), m: material index per triangle.',
       '(window.WorkGames = window.WorkGames || {}).%s = {' % name, '  mats: %r,' % MATS]
for kind in kinds:
    P = SPEC[kind]
    spokes, single = P.get('spokes', 5 if kind == 'gt' else 4), P.get('single', False)
    parts = dict(body=BODIES[kind]() if kind in BODIES else body(kind), front=wheel(P['rf'], P['wf'], spokes, single), rear=wheel(P['rr'], P['wr'], spokes, single))
    if single:
        parts['rider'] = rider()
    print(kind, {k: v['tris'] for k, v in parts.items()})
    out.append('  %s: {' % kind)
    out.append('    axles: { front: { z: %.3f, r: %.3f, x: %.3f }, rear: { z: %.3f, r: %.3f, x: %.3f } },' % (
        -P['fa'], P['rf'], 0 if single else P['arch_f'] - .05 - P['wf'] / 2, -P['ra'], P['rr'], 0 if single else P['arch_r'] - .05 - P['wr'] / 2))
    for k, v in parts.items():
        out.append('    %s: %s,' % (k, js(v)))
    out.append('  },')
out.append('};')
open(target, 'w').write('\n'.join(out) + '\n')
