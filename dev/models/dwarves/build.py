# Sculpts the dwarves and writes them as dev/mockups/dwarf-looks/models/<name>.js. Development only.
#
#   python3 -m venv /tmp/blender && /tmp/blender/bin/pip install bpy numpy scipy scikit-image pillow
#   /tmp/blender/bin/python dev/models/dwarves/build.py                 all five, about two minutes
#   /tmp/blender/bin/python dev/models/dwarves/build.py marker          one
#   /tmp/blender/bin/python dev/models/dwarves/build.py marker --look out.png [--rough]     and a picture of it
#   /tmp/blender/bin/python dev/models/dwarves/build.py marker --light     the same dwarf for a crowd (marker_light.js)
import base64
import gzip
import importlib
import json
import math
import multiprocessing
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from body import BONES  # noqa: E402
from engine import F, Strips, bend, grad, hexrgb, snap, thin, trace, unit, whittle  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'mockups', 'dwarf-looks', 'models')
NAMES = ['marker', 'magenta', 'vacuum', 'blister', 'forge']


def bind(skin, P):
    """The four bones that matter most at each corner, with weights that add up to 255."""
    W = np.zeros((len(P), len(BONES)))
    for b, w in skin(P).items():
        W[:, BONES.index(b)] += w
    I = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, I, 1)
    w = np.maximum(w / np.maximum(w.sum(1, keepdims=True), 1e-9), 0)
    q = np.floor(w * 255).astype(int)
    q[:, 0] += 255 - q.sum(1)
    return I.astype(np.uint8), q.astype(np.uint8)


def finish(part, rough=False):
    """One part as plain arrays."""
    if isinstance(part, Strips):
        P, N, UV, C, T = part.mesh()
        m = dict(P=P, N=N, UV=UV, C=C, T=T, bend=np.zeros(len(P), F))
    else:
        P, T = trace(part, part.cell * (1.7 if rough else 1))
        if part.facets:
            dense = P, T
            P, who = whittle(P, T, part.facets, part.stretch, seed=len(part.name) * 7 + part.facets)
            P, T = thin(P, T, part.tris)
            a = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
            ok = np.linalg.norm(a, axis=1) > 1e-9
            T, a = T[ok], unit(a[ok])
            edge = seams(P, T, a)
            b = np.repeat(bend(part.f, P[T].mean(1), 0.012), 3)
            P, N = P[T.reshape(-1)], np.repeat(a, 3, 0)
            T = np.arange(len(P)).reshape(-1, 3)
            m = dict(P=P, N=N, UV=np.zeros((len(P), 2), F), T=T, bend=b, edge=np.repeat(edge, 3, 0))
        else:
            P, T = thin(P, T, part.tris)
            P = snap(part, P)
            m = dict(P=P, N=grad(part.f, P, max(0.0012, part.cell * 0.45)), UV=np.zeros((len(P), 2), F), T=T, bend=bend(part.f, P, max(0.006, part.cell * 1.6)))
        m['C'] = np.broadcast_to(hexrgb(part.colour), (len(P), 3)).copy()
    P, N = m['P'], m['N']
    if part.tint:
        m['C'] = np.clip(part.tint(P, N, m['C']), 0, 1)
    m['aux'] = np.clip(part.aux(P, N), 0, 1) if part.aux else np.zeros(len(P), F)
    m['I'], m['W'] = bind(part.skin, P)
    m['name'], m['mat'] = part.name, part.mat
    return m


def seams(P, T, n):
    """For each triangle: how far corner 0, 1, 2 stands from the side opposite, or 0 where that side is no real edge."""
    key = {}
    _, V = np.unique(np.round(P * 20000).astype(int), axis=0, return_inverse=True)
    V = V.reshape(-1)
    for t, tri in enumerate(T):
        for i in range(3):
            a, b = V[tri[(i + 1) % 3]], V[tri[(i + 2) % 3]]
            key.setdefault((min(a, b), max(a, b)), []).append((t, i))
    out = np.zeros((len(T), 3), F)
    for rows in key.values():
        sharp = len(rows) != 2 or n[rows[0][0]] @ n[rows[1][0]] < 0.992
        if sharp:
            for t, i in rows:
                A, B, C = P[T[t][i]], P[T[t][(i + 1) % 3]], P[T[t][(i + 2) % 3]]
                e = C - B
                out[t, i] = np.linalg.norm(np.cross(A - B, e)) / max(np.linalg.norm(e), 1e-9)
    return out


SKY = {}  # what the workers of shade() share: the tree of every solid face, and the directions to look in


def _seen(job):
    """How much of the sky each of these corners sees."""
    from mathutils import Vector

    P, N = job
    tree, dirs, far = SKY['tree'], SKY['dirs'], SKY['far']
    a = np.where(np.abs(N[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])
    t = unit(np.cross(a, N))
    b = np.cross(N, t)
    res = np.empty(len(N), F)
    for i in range(len(N)):
        D = dirs[:, 0:1] * t[i] + dirs[:, 1:2] * b[i] + dirs[:, 2:3] * N[i]
        s = Vector((P[i] + N[i] * 0.0035).tolist())
        hit = 0.0
        for d in D.tolist():
            q = tree.ray_cast(s, Vector(d), far)[3]
            if q is not None:
                hit += 1 - (q / far) * 0.75
        res[i] = 1 - hit / len(dirs)
    return res


def shade(meshes, rays=44, far=0.32, floor=0.0):
    """How much sky each corner sees, from the shapes round it and the floor (None: it hangs in the air)."""
    import bpy  # noqa: F401  (mathutils can only be found once bpy has been loaded)
    from mathutils.bvhtree import BVHTree

    solid = [m for m in meshes if not m['name'].startswith('tool') and m['mat'] not in ('glass', 'decal')]
    P = np.concatenate([m['P'] for m in solid])
    o = np.cumsum([0] + [len(m['P']) for m in solid])
    T = np.concatenate([m['T'] + o[i] for i, m in enumerate(solid)])
    k = len(P)
    if floor is not None:
        P = np.concatenate([P, [[-3, floor, -3], [3, floor, -3], [3, floor, 3], [-3, floor, 3]]])
        T = np.concatenate([T, [[k, k + 2, k + 1], [k, k + 3, k + 2]]])
    dirs = []
    for i in range(rays):
        u = (i + 0.5) / rays
        a = i * 2.399963
        r = math.sqrt(u)
        dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    SKY.update(tree=BVHTree.FromPolygons(P.tolist(), T.tolist(), all_triangles=True), dirs=np.array(dirs), far=far)
    jobs, mine = [], []
    for m in meshes:
        if not any(m is q for q in solid) and m['mat'] != 'decal':
            m['ao'] = np.ones(len(m['P']), F)
            continue
        # corners that share a place and a normal share the answer
        key = np.unique(np.concatenate([np.round(m['P'] * 4000), np.round(m['N'] * 20)], 1), axis=0, return_index=True, return_inverse=True)
        cuts = list(range(0, len(key[1]), 1500))
        mine.append((m, key, len(cuts)))
        jobs += [(m['P'][key[1][c:c + 1500]], m['N'][key[1][c:c + 1500]]) for c in cuts]
    with multiprocessing.get_context('fork').Pool(min(4, os.cpu_count() or 1)) as pool:
        done = pool.map(_seen, jobs, 1)
    at = 0
    for m, key, n in mine:
        res = np.concatenate(done[at:at + n])
        at += n
        ao = res[key[2].reshape(-1)]
        m['ao'] = ao


def pack(name, J, meshes, info):
    """Gzipped rows of bytes in a plain script, because a page opened from disk may not fetch a file."""
    blob, parts = [], []
    at = 0

    def put(a):
        nonlocal at
        b = a.tobytes()
        blob.append(b + b'\0' * (-len(b) % 4))
        start = at
        at += len(blob[-1])
        return start

    tris = 0
    for m in meshes:
        n, t = len(m['P']), len(m['T'])
        tris += t
        flat = 'edge' in m
        row = dict(name=m['name'], mat=m['mat'], n=n, t=t)
        row['pos'] = put(np.round(m['P'] * 20000).astype('<i2').T.copy())
        row['nor'] = put(np.round(np.clip(m['N'], -1, 1) * 127).astype(np.int8).T.copy())
        row['col'] = put(np.round(m['C'] * 255).astype(np.uint8).T.copy())
        row['ao'] = put(np.round(m['ao'] * 255).astype(np.uint8))
        row['aux'] = put(np.round(m['aux'] * 255).astype(np.uint8))
        row['bend'] = put(np.round((m['bend'] * 0.5 + 0.5) * 255).astype(np.uint8))
        row['bones'] = put(m['I'].T.copy())
        row['weights'] = put(m['W'].T.copy())
        if m['UV'].any():
            row['uv'] = put(np.round(np.clip(m['UV'], 0, 1) * 255).astype(np.uint8).T.copy())
        if flat:
            row['edge'] = put(np.round(np.clip(m['edge'], 0, 0.25) * 1000).astype(np.uint8).T.copy())
        else:
            row['idx'] = put(m['T'].astype('<u2' if n < 65536 else '<u4').reshape(-1))
        parts.append(row)
    data = base64.b64encode(gzip.compress(b''.join(blob), 9, mtime=0)).decode()
    head = dict(name=name, bones=BONES, joints=J.data(), tris=tris, parts=parts, **info)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.js')
    with open(path, 'w') as f:
        f.write('// Written by dev/models/dwarves/build.py; change that, not this.\n')
        f.write(f'(window.DWARVES ||= {{}}).{name} = {json.dumps(head, separators=(",", ":"))};\n')
        f.write(f"window.DWARVES.{name}.data = '{data}';\n")
    return tris, os.path.getsize(path)


def picture(meshes, path, size=560, views=(0, 38, 90, 180), close=None):
    """A clay turnaround with Cycles, to judge the shapes by."""
    import bpy
    from mathutils import Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    mats = {}
    for m in meshes:
        if (m['name'].startswith('tool') and close) or m['mat'] in ('glass', 'decal'):
            continue
        me = bpy.data.meshes.new(m['name'])
        P = m['P'] if not m['name'].startswith('tool') else m['P'] + np.array([-0.85, 0.3, 0])
        me.from_pydata((P[:, [0, 2, 1]] * [-1, 1, 1]).tolist(), [], m['T'].tolist())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.normals_split_custom_set_from_vertices((m['N'][:, [0, 2, 1]] * [-1, 1, 1]).tolist())
        c = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
        rgb = np.concatenate([np.where(m['C'] < 0.04045, m['C'] / 12.92, ((m['C'] + 0.055) / 1.055) ** 2.4), np.ones((len(P), 1))], 1)
        c.data.foreach_set('color', rgb.astype(F).reshape(-1))
        metal = m['mat'] in ('metal', 'iron')
        key = 'm' if metal else 'd'
        if key not in mats:
            mt = bpy.data.materials.new(key)
            b = next(n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            a = mt.node_tree.nodes.new('ShaderNodeVertexColor')
            a.layer_name = 'c'
            mt.node_tree.links.new(a.outputs[0], b.inputs['Base Color'])
            b.inputs['Roughness'].default_value = 0.45 if metal else 0.7
            b.inputs['Metallic'].default_value = 0.8 if metal else 0
            mats[key] = mt
        me.materials.append(mats[key])
        o = bpy.data.objects.new(m['name'], me)
        sc.collection.objects.link(o)
    if not sc.world:
        sc.world = bpy.data.worlds.new('w')
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (0.55, 0.6, 0.68, 1)
    bg.inputs[1].default_value = 0.55
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 20
    sc.cycles.use_denoising = False
    sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.angle = 0.12
    sc.collection.objects.link(sun)
    top = max(float(m['P'][:, 1].max()) for m in meshes if not m['name'].startswith('tool'))
    sc.render.resolution_x, sc.render.resolution_y = (size, size) if close else (int(size * 0.95), size)
    cam.data.type = 'PERSP'
    cam.data.lens = 85
    shots = []
    for v in views:
        a = math.radians(v)
        at = Vector((0, 0.03, close[0])) if close else Vector((0, 0, top * 0.5))
        dist = close[1] if close else top * 2.95
        cam.location = at + Vector((-math.sin(a) * dist, math.cos(a) * dist, top * 0.12 if not close else 0.02))
        cam.rotation_euler = (at - cam.location).to_track_quat('-Z', 'Y').to_euler()
        s = Vector((-math.sin(a - 0.6), math.cos(a - 0.6), 0.95))
        sun.rotation_euler = (-s).to_track_quat('-Z', 'Y').to_euler()
        f = f'{path}.{v}.png'
        sc.render.filepath = f
        bpy.ops.render.render(write_still=True)
        shots.append(f)
    from PIL import Image

    ims = [Image.open(s).convert('RGB') for s in shots]
    sheet = Image.new('RGB', (sum(i.width for i in ims), ims[0].height))
    x = 0
    for i in ims:
        sheet.paste(i, (x, 0))
        x += i.width
    sheet.save(path)
    for s in shots:
        os.remove(s)


PARTS = []


def _one(a):
    return finish(PARTS[a[0]], a[1])


def main(name, argv):
    t0 = time.time()
    rough = '--rough' in argv
    J, parts, info = importlib.import_module(name).make()
    if '--only' in argv:
        want = argv[argv.index('--only') + 1].split(',')
        parts = [p for p in parts if any(w in p.name for w in want)]
    if '--light' in argv:  # for a crowd: the shapes keep their lines but not their corners
        for p in parts:
            if not isinstance(p, Strips):
                p.tris = max(70, int(p.tris * (0.24 if p.name in ('face skin', 'beard', 'moustache', 'helmet', 'gloves', 'eyes', 'hides') else 0.13)))
        name += '_light'
    PARTS.extend(parts)
    with multiprocessing.get_context('fork').Pool(min(4, os.cpu_count() or 1)) as pool:
        meshes = pool.map(_one, [(i, rough) for i in range(len(parts))], 1)
    if '--look' in argv:
        path = argv[argv.index('--look') + 1]
        close = info.get('face') if '--face' in argv else None
        picture(meshes, path, close=close, views=(0, 40, 90) if close else (0, 38, 90, 180))
    if '--dry' not in argv:
        shade(meshes, 20 if rough else 44)
        tris, size = pack(name, J, meshes, info)
        print(f'{name}: {tris} triangles, {size / 1024:.0f} KB, {time.time() - t0:.0f} s')
    print('  ' + ', '.join(f"{m['name']} {len(m['T'])}" for m in meshes), f'{time.time() - t0:.0f} s')


if __name__ == '__main__':
    want = [a for a in sys.argv[1:] if a in NAMES] or NAMES
    if len(want) == 1:
        main(want[0], sys.argv[1:])
    else:
        import subprocess

        for n in want:  # one after the other: each already uses every core
            subprocess.run([sys.executable, os.path.abspath(__file__), n, *[a for a in sys.argv[1:] if a not in NAMES]], check=True)
