# A quick look at the inside from the driver's eye and from two other places, for whoever changes cabin.py:  python look-cabin.py OUT [eye|side|hand]
import bpy, sys, math, os
from mathutils import Vector, Matrix
out = sys.argv[1]; bpy.ops.wm.open_mainfile(filepath=os.path.join(out, 'cabin.blend')); s = bpy.context.scene
#      felt             shell            cage             pads             black            carbon-alu       rubber           suede            steel
col = [(.02, .02, .022), (.42, .43, .42), (.50, .51, .50), (.02, .02, .02), (.03, .03, .03), (.45, .45, .46), (.02, .02, .02), (.04, .04, .045), (.6, .6, .6),
       (.5, .5, .45), (.05, .05, .05), (.6, .03, .02), (.1, .9, .1), (.5, .1, .02), (.04, .06, .14), (.10, .10, .10), (.3, .4, .5), (.05, .05, .055)]
for i, c in enumerate(col):
    m = bpy.data.materials[f'p{i}']
    if m.node_tree is None: m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF') or m.node_tree.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .9 if i in (0, 3, 7, 14, 15) else .4; b.inputs['Metallic'].default_value = 1 if i in (5, 8) else 0
    o = next((n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL'), None) or m.node_tree.nodes.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(b.outputs[0], o.inputs[0])
F = bpy.data.objects['rim'].matrix_world; tilt = math.radians(24); ax = Vector((-math.cos(tilt), 0, math.sin(tilt))); x = Vector((0, 0, 1)).cross(ax).normalized(); y = ax.cross(x); F = Matrix((x, y, ax)).transposed().to_4x4(); F.translation = (.085, .345, .885)
for o in [o for o in bpy.data.objects if o.name.startswith('glove')]:
    o.matrix_world = F @ Matrix.Translation((.1655, 0, 0)); n = o.copy(); n.matrix_world = F @ Matrix.Diagonal((-1, 1, 1, 1)) @ Matrix.Translation((.1655, 0, 0)); s.collection.objects.link(n)
for o in bpy.data.objects:
    if o.name.startswith(('grid',)) and len(o.data.vertices) in (60 * 41 + 1, 2461, 2460, 2400, 2440, 2441, 2480): o.hide_render = max(v.co.x for v in o.data.vertices) < .31 and min(v.co.x for v in o.data.vertices) > -.02
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.75, .82, .95, 1); bg.inputs[1].default_value = 1.3
l = bpy.data.lights.new('l', 'SUN'); l.energy = 4; l.angle = .05; o = bpy.data.objects.new('l', l); o.rotation_euler = (.7, .5, .6); s.collection.objects.link(o)
s.render.engine = 'CYCLES'; s.cycles.samples = 20; s.cycles.max_bounces = 4; s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'; s.render.film_transparent = False; s.render.resolution_x, s.render.resolution_y = 960, 540
c = bpy.data.cameras.new('q'); co = bpy.data.objects.new('q', c); s.collection.objects.link(co); s.camera = co; c.sensor_fit = 'VERTICAL'; c.clip_start = .02
for name, at, to, fov in (('eye', (-.42, .345, 1.12), (.58, .345, 1.05), 60), ('side', (-.55, -.25, 1.15), (.35, .15, .90), 60), ('hand', (-.25, .30, 1.10), (.08, .20, .90), 34)):
    if len(sys.argv) > 2 and name not in sys.argv[2:]: continue
    c.angle = math.radians(fov); co.location = at; co.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = os.path.join(out, f'cabin-{name}.png'); bpy.ops.render.render(write_still=True)
