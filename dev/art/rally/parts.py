# Building things out of parts, for car.py and cabin.py: each part gets a number for what it is made of, and every point
# learns how open it is to the sky. x is forwards, y is to the left and z is up; pack() writes x forwards, y up, z right.
from kit import *
import bmesh, json, base64
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
A = np.array
from collections import defaultdict
fresh()
mats = []
for i in range(24): mats.append(bpy.data.materials.new(f'p{i}'))
OBJ = defaultdict(list)

def made(name, bm, part, into='body', smooth=38):
    me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    if part is not None:
        for p in me.polygons: p.material_index = part
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=math.radians(smooth))
    OBJ[into].append(o); return o

def box(size, at, part, bevel=0.0, seg=2, rot=(0, 0, 0), into='body', taper=None, mirror=False):
    for s in ((1, -1) if mirror else (1,)):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
            if taper: taper(v.co)
        if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        m = Matrix.Translation((at[0], at[1] * s, at[2])) @ Matrix.Rotation(rot[2] * s, 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0] * s, 4, 'X')
        bm.transform(m); made('box', bm, part, into)

def turned(profile, part, m=Matrix(), n=24, into='body', parts=None):
    """profile: (radius, along) pairs, turned round the x axis"""
    bm = bmesh.new(); rows = []
    for r, a in profile:
        rows.append([bm.verts.new((a, r * math.cos(t), r * math.sin(t))) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)] if r > 1e-6 else [bm.verts.new((a, 0, 0))])
    for i in range(len(rows) - 1):
        p, q = rows[i], rows[i + 1]
        for k in range(n):
            a, b = p[k % len(p)], p[(k + 1) % len(p)]; c, d = q[(k + 1) % len(q)], q[k % len(q)]
            f = [x for j, x in enumerate((a, b, c, d)) if x not in (a, b, c, d)[:j]]
            if len(f) > 2:
                f = bm.faces.new(f); f.material_index = parts[i] if parts else part
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.transform(m); return made('turned', bm, None if parts else part, into, 30)

def pipe(points, r, part, n=8, into='body', mirror=False):
    for s in ((1, -1) if mirror else (1,)):
        P = [Vector((p[0], p[1] * s, p[2])) for p in points]; bm = bmesh.new(); rows = []
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a = t.cross(Vector((0.21, 0.37, 0.9))).normalized(); b = t.cross(a)
            rows.append([bm.verts.new(p + r * (math.cos(u) * a + math.sin(u) * b)) for u in np.linspace(0, 2 * math.pi, n, endpoint=False)])
        for i in range(len(rows) - 1):
            for k in range(n): bm.faces.new((rows[i][k], rows[i][(k + 1) % n], rows[i + 1][(k + 1) % n], rows[i + 1][k]))
        for w in (rows[0][::-1], rows[-1]): bm.faces.new(w)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); made('pipe', bm, part, into, 60)

def cut(target, bm, part):
    me = bpy.data.meshes.new('cut'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    for p in me.polygons: p.material_index = part
    c = bpy.data.objects.new('cut', me); bpy.context.scene.collection.objects.link(c)
    m = target.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'
    bpy.context.view_layer.objects.active = target; bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(c)


def gather(objs, weighted=True):
    """corner by corner: place, slope, part"""
    P, N, M = [], [], []
    for o in objs:
        me = o.data
        if weighted and len(me.polygons) > 12:
            bpy.context.view_layer.objects.active = o; m = o.modifiers.new('w', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 60; bpy.ops.object.modifier_apply(modifier='w'); me = o.data
        me.calc_loop_triangles(); L = len(me.loop_triangles)
        if not L: continue
        co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        lv = np.empty(L * 3, np.int32); me.loop_triangles.foreach_get('vertices', lv); ll = np.empty(L * 3, np.int32); me.loop_triangles.foreach_get('loops', ll)
        nn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', nn); mi = np.empty(L, np.int32); me.loop_triangles.foreach_get('material_index', mi)
        P.append(co[lv]); N.append(nn.reshape(-1, 3)[ll]); M.append(np.repeat(mi, 3))
    return np.concatenate(P), np.concatenate(N), np.concatenate(M)
def places(objs):
    """corner by corner, after gather: where on the painted sheet, for the parts that show it (a layer called uv)"""
    out = []
    for o in objs:
        me = o.data; L = len(me.loop_triangles)
        if not L: continue
        ll = np.empty(L * 3, np.int32); me.loop_triangles.foreach_get('loops', ll); layer = me.uv_layers.get('uv'); uv = np.zeros(len(me.loops) * 2, np.float32)
        if layer: layer.data.foreach_get('uv', uv)
        out.append(uv.reshape(-1, 2)[ll])
    return np.concatenate(out)
def bvh(parts): v = np.concatenate(parts); return BVHTree.FromPolygons(v.tolist(), np.arange(len(v)).reshape(-1, 3).tolist())
sky = rng.normal(size=(56, 3)); sky /= np.linalg.norm(sky, axis=1, keepdims=True)
def openness(P, N, tree, reach):
    key, first, back = np.unique(np.round(np.c_[P * 2000, N * 6]).astype(np.int64), axis=0, return_index=True, return_inverse=True); out = np.empty(len(first))
    for q, i in enumerate(first):
        p, nn = Vector(P[i]), N[i]; got = tot = 0.0
        for d in sky:
            c = d @ nn
            if c < 0: d, c = -d, -c
            if c < 0.06: continue
            w = c * (0.55 + 0.45 * d[2]) ; tot += w; h = tree.ray_cast(p + Vector(nn) * 0.004, Vector(d), reach)
            if h[0] is None: got += w
            else: got += w * min(1, (h[3] / reach) ** 1.0) * 0.5
        out[q] = got / max(tot, 1e-6)
    return out[back.ravel()]
def pack(P, N, M, O, U=None):
    q = np.c_[np.round(P[:, [0, 2, 1]] * [1, 1, -1] * 8000), np.round(N[:, [0, 2, 1]] * [1, 1, -1] * 127), M, np.round(O * 255)].astype(np.int32)
    if U is not None: q = np.c_[q, np.round(U * 65535).astype(np.int32)]
    u, back = np.unique(q, axis=0, return_inverse=True); e = lambda a, t: base64.b64encode(a.astype(t).tobytes()).decode()
    idx = back.reshape(-1, 3); idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
    # y to the left becomes z to the right: a mirror and a swap of axes, so the triangles keep their way round
    print(len(u), 'points', len(idx), 'triangles', flush=True); assert len(u) < 65536
    more = {} if U is None else dict(u=e(u[:, 8:10], '<u2'))
    return dict(n=len(u), p=e(u[:, :3], '<i2'), s=e(u[:, 3:6], 'i1'), m=e(u[:, 6], 'u1'), o=e(u[:, 7], 'u1'), i=e(idx, '<u2'), **more)
