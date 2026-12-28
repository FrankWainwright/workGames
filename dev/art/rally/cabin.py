# The inside of the car, for the camera in the driver's head (car.py has the outside). It reads the outside from
# games/rally/real/art-car.js, so that the two fit: the same pillars, seen from within, and the same daylight.
#   python cabin.py OUT      then: python pack.py OUT cabin      and to look at it: python look-cabin.py OUT
# Here x is forwards, y is to the left and z is up, with 0 on the ground under the middle of the car.
# Writes cabin.json: a mesh for the room and one for each thing that moves (its place is in `frames`, as a 4 by 4 matrix).
#   cabin    all that stands still
#   wheel    turns about its y (towards the driver)            wiper1, wiper2   turn about their y (into the car)
#   lever    gears, leans about its base                       pull             handbrake, the same
#   glove    a right hand round a bar: x away from the palm, y along the arm, z down the bar. The left one is its mirror
#   sleeve, arm      from wrist to elbow and from elbow to shoulder, along x
from parts import *
from skimage.measure import marching_cubes
# What it is made of. cabin.js (CABIN_F) says what each looks like; dials.js paints the sheet that DIAL and LABEL show.
FLOCK, SHELL, CAGE, FOAM, BLACK, ALU, RUBBER, SUEDE, STEEL, DIAL, LABEL, RED, LED, BELT, SUIT, GLOVE, MIRROR, CARBON = range(18)
EYE = Vector((-0.42, 0.345, 1.12)); SEAT = 0.345
HERE = os.path.dirname(os.path.abspath(__file__))
frames = {}

# ---------------------------------------------------------------- helpers: things that face somewhere
def facing(at, normal, up=(0, 0, 1)):
    """A frame with z along the normal, y as much up as it can be, and x to the right of whoever looks at it."""
    n = Vector(normal).normalized(); x = Vector(up).cross(n).normalized(); y = n.cross(x)
    m = Matrix((x, y, n)).transposed().to_4x4(); m.translation = Vector(at); return m
def look(at, aside=0.0): return facing(at, EYE + Vector((0, aside, 0)) - Vector(at))
UPZ = Matrix.Rotation(-math.pi / 2, 4, 'Y') # what turned() makes along x now stands along z
def lathe(profile, m, part, at=(0, 0, 0), n=28, into='cabin', parts=None):
    """profile: (radius, height above the face)"""
    return turned(profile, part, m @ Matrix.Translation(at) @ UPZ, n, into, parts)
def slab(size, m, part, bevel=0.003, at=(0, 0, 0), into='cabin', seg=2, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.transform(Matrix.Diagonal((*size, 1)))
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
    bm.transform(m @ Matrix.Translation(at) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')); return made('slab', bm, part, into)
SHEET = 1024.0 # the painted sheet, in points
def plate(w, h, m, part, rect, at=(0, 0, 0), into='cabin', round_=False):
    """A flat piece of the painted sheet. rect: left, top, right, bottom in points of it."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('uv')
    P = [(math.cos(t) / 2, math.sin(t) / 2) for t in np.linspace(0, 2 * math.pi, 40, endpoint=False)] if round_ else [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]
    f = bm.faces.new([bm.verts.new((x * w, y * h, 0)) for x, y in P])
    for l, (x, y) in zip(f.loops, P): l[uv].uv = ((rect[0] + (rect[2] - rect[0]) * (x + .5)) / SHEET, (rect[1] + (rect[3] - rect[1]) * (.5 - y)) / SHEET)
    bm.transform(m @ Matrix.Translation(at)); return made('plate', bm, part, into)
def bulb(m, k, r=0.0045, at=(0, 0, 0)):
    """A little lamp; k says which, and the page lights it."""
    o = lathe([(0, r * .9), (r * .55, r * .75), (r * .92, r * .3), (r, 0)], m, LED, at, 12); uv = o.data.uv_layers.new(name='uv')
    for d in uv.data: d.uv = ((k + .5) / 16, .5)
def tube(points, r, part, into='cabin', n=10): pipe(points, r, part, n, into)
def bent(points, steps=6):
    """a smooth line through points"""
    P = [A(p, float) for p in points]; P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        for t in np.linspace(0, 1, steps, endpoint=False):
            a, b, c, d = P[i - 1:i + 3]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]
def grid(rows, part, into='cabin', parts=None, smooth=40, flip=False):
    """rows of points, joined into a skin; parts: what each strip between two points of a row is made of"""
    bm = bmesh.new(); V = [[bm.verts.new(p) for p in r] for r in rows]
    for i in range(len(V) - 1):
        for k in range(len(V[0]) - 1):
            f = bm.faces.new((V[i][k], V[i][k + 1], V[i + 1][k + 1], V[i + 1][k])[::-1 if flip else 1]); f.material_index = parts[k] if parts else part
    return made('grid', bm, None if parts else part, into, smooth)

# ---------------------------------------------------------------- the shell: the pillars, the roof and the sills of the outside, from within
t = open(os.path.join(HERE, '../../../games/rally/real/art-car.js')).read(); car = json.loads(t[t.index('ART2.car = ') + 11:t.rindex(';')])
def unpack(q):
    d = lambda k, T: np.frombuffer(base64.b64decode(q[k]), T)
    p = d('p', '<i2').reshape(-1, 3) / 8000; s = d('s', 'i1').reshape(-1, 3) / 127; i = d('i', '<u2').reshape(-1, 3)
    return A([p[:, 0], -p[:, 2], p[:, 1]]).T, A([s[:, 0], -s[:, 2], s[:, 1]]).T, d('m', 'u1'), i
P, N, K, I = unpack(car['body']); C = P[I].mean(1); part_of = K[I[:, 0]]; flat = N[I].mean(1)
# The same test is in real.js (`within`): what is left out of the outside when the eye is inside.
within = (part_of == 8) | (part_of == 13) | ((part_of == 11) & (C[:, 2] > 1) & (np.abs(C[:, 0]) < 1.5)) | ((part_of == 7) & (C[:, 0] > -1.6) & (C[:, 0] < .7) & (C[:, 2] > .55) & (np.abs(C[:, 1]) < .75))
within |= (part_of == 2) & (C[:, 0] > .7) & (C[:, 0] < .9) & (C[:, 2] > .88) & (C[:, 2] < .98) & (np.abs(C[:, 1]) < .66)       # the wipers, which move here
within |= (part_of == 0) & (C[:, 0] < .72) & (C[:, 0] > -1.72) & (C[:, 2] > .84) & (C[:, 2] < .93) & (np.abs(C[:, 1]) < .74) & (flat[:, 2] > .7)  # the lid of the lower body
outside = P[I[~within]].reshape(-1, 3)
skin = ~within & np.isin(part_of, (0, 10)) & (P[I][:, :, 2].min(1) > .842) & (C[:, 0] < .80) & (C[:, 2] < 1.43) & (C[:, 0] > -1.75) & (np.abs(C[:, 1]) < .80)
skin &= ~((np.abs(C[:, 0] + .18) < .2) & (np.abs(C[:, 1]) < .2) & (C[:, 2] > 1.38)) # not the scoop
bm = bmesh.new()
for tri in np.nonzero(skin)[0]:
    f = bm.faces.new([bm.verts.new(P[v] - N[v] * .010) for v in I[tri][::-1]]); f.material_index = SHELL if part_of[tri] == 0 else RUBBER
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4); made('lining', bm, None, 'cabin', 32)

def side_w(z): return .772 - .150 * max(0, (z - .86) / .515) ** 1.15   # half the width of the cabin, as in car.py
def glass_x(y, z): return .845 - .80 * max(0, (z - .86) / .515) ** .94 + .085 * (1 - .25 * (z - .86)) * (1 - (abs(y) / side_w(z) / .94) ** 2) * .9 - .02

box((1.56, 1.46, .02), (.16, 0, .30), SHELL, into='cabin'); box((1.10, .25, .24), (-.12, 0, .42), SHELL, .05, 3, into='cabin')      # floor and tunnel
box((.03, 1.50, .62), (.90, 0, .60), SHELL, into='cabin'); box((.30, 1.46, .02), (.80, 0, .42), SHELL, rot=(0, -.75, 0), into='cabin'); box((.03, 1.40, .55), (-.95, 0, .57), SHELL, into='cabin')
for s in (1, -1):
    box((.30, .20, .50), (.88, s * .66, .54), SHELL, .05, 3, into='cabin') # over the front wheel
    # the door: a flat panel with a rim, a pull strap, a handle, and the roll of felt under the window
    m = facing((.02, s * .728, .615), (0, -s, 0)); X = lambda v: -v * s # forwards on this panel
    slab((1.20, .56, .012), m, CARBON, .005); slab((.86, .30, .008), m, SHELL, .012, (X(.04), -.02, .009), seg=3)
    for x in (-.40, -.13, .14, .41):
        for y in (-.225, .238): lathe([(0, .0045), (.004, .0042), (.0065, .001), (.0065, 0)], m, STEEL, (X(x * 1.32), y, .006), 10)
    tube([Vector(m @ Vector((X(x), y, z))) for x, y, z in bent([(.34, .195, .012), (.25, .205, .040), (.12, .205, .046), (.02, .195, .012)])], .009, BELT)
    slab((.13, .026, .012), m, ALU, .004, (X(.32), .150, .016)); lathe([(0, .02), (.012, .02), (.014, .016), (.014, 0)], m, BLACK, (X(.265), .150, .010), 18)
    rows = [[(x, s * (.742 + .030 * math.cos(a)), .890 + .024 * math.sin(a)) for a in np.linspace(-.3, math.pi + .5, 9)] for x in np.linspace(-.60, .70, 24)]
    grid(rows, FLOCK, flip=s > 0)
    slab((.42, .50, .01), facing((.70, s * .715, .60), (-.12, -s, 0)), SHELL, .004)

# ---------------------------------------------------------------- the cage
for s in (1, -1):
    y = lambda v: s * v
    tube([(.655, y(.690), .30)] + bent([(.650, y(.695), .86), (.630, y(.692), .925), (.36, y(.640), 1.105), (.085, y(.582), 1.282), (.02, y(.560), 1.302), (-.30, y(.548), 1.312), (-.78, y(.548), 1.318)]), .0195, CAGE, n=14)
    tube([(-.78, y(.70), .30), (-.78, y(.548), 1.318)], .0195, CAGE); tube([(.650, y(.685), .74), (-.78, y(.690), .40)], .0175, CAGE); tube([(.650, y(.685), .36), (-.78, y(.690), .82)], .0175, CAGE)
    # the plates that stiffen the corner by the pillar, with holes to save weight
    a, b, c = Vector((.20, y(.600), 1.213)), Vector((.075, y(.44), 1.292)), Vector((.055, y(.575), 1.290)); n = (b - a).cross(c - a).normalized()
    bm = bmesh.new(); lo = [bm.verts.new(p - n * .0012) for p in (a, b, c)]; hi = [bm.verts.new(p + n * .0012) for p in (a, b, c)]
    for q in (lo[::-1], hi, *[(lo[i], lo[(i + 1) % 3], hi[(i + 1) % 3], hi[i]) for i in range(3)]): bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); made('gusset', bm, CAGE, 'cabin', 30)
    tube(bent([(-.02, y(.557), 1.303), (-.30, y(.548), 1.312), (-.60, y(.548), 1.316)]), .031, FOAM, n=14)       # padding beside the heads
    for x in (.0, -.33): tube([(x, y(.556), 1.3045), (x - .012, y(.556), 1.305)], .0325, BLACK, n=14)              # its straps
tube([(.075, -.585, 1.288), (.075, .585, 1.288)], .0195, CAGE, n=14); tube([(-.78, -.548, 1.318), (-.78, .548, 1.318)], .0195, CAGE); tube([(.06, .54, 1.300), (-.76, -.50, 1.325)], .0165, CAGE)
tube([(.655, -.690, .80), (.655, .690, .80)], .0175, CAGE)
for z, x in ((1.383, -.34), (1.379, .0)): box((.05, 1.02, .016), (x, 0, z), SHELL, .006, into='cabin')         # ribs under the roof
m = facing((-.165, 0, 1.368), (0, 0, -1), (1, 0, 0)); slab((.25, .27, .030), m, BLACK, .010); slab((.19, .10, .012), m, BLACK, .004, (0, .055, .018), rot=(.35, 0, 0)); slab((.19, .010, .010), m, RED, .003, (0, .118, .022))

# ---------------------------------------------------------------- the dashboard: one roll of felt from the glass back to the driver
def far(y): return glass_x(min(abs(y), .70), .915) - .012
dash = [(None, .912), (.70, .926), (.60, .934), (.50, .938), (.43, .937), (.392, .931), (.370, .918), (.360, .898), (.358, .872), (.364, .80), (.380, .72), (.415, .66), (.50, .625), (.62, .615)]
rows = []
for y in np.linspace(.722, -.722, 60):
    f = far(y); row = []
    for x, z in dash: row.append((f if x is None else min(x, f - .008 * (1 + (x < .69))), y, z + .004 * (1 - (y / .72) ** 2)))
    rows.append(row)
grid(rows, None, parts=[FLOCK] * 7 + [CARBON] * 3 + [BLACK] * 3)
box((.10, 1.44, .02), (.79, 0, .902), FLOCK, .004, into='cabin')
for y in (.52, .26, -.10, -.36, -.62): # the slots that keep the glass clear
    slab((.17, .020, .004), facing((.665, y, .9335 + .004 * (1 - (y / .72) ** 2)), (0.10, 0, 1), (1, 0, 0)), BLACK, .0015)
    for k in range(7): slab((.0025, .017, .003), facing((.665, y, .9335 + .004 * (1 - (y / .72) ** 2)), (0.10, 0, 1), (1, 0, 0)), RUBBER, 0, (-.069 + k * .023, 0, .002))
slab((.62, .012, .012), facing((.369, -.02, .905), (-1, 0, .25)), ALU, .004) # a thin rail under the felt
for y in (-.31, .27): lathe([(0, .012), (.006, .011), (.008, .007), (.008, 0)], facing((.369, y, .905), (-1, 0, .25)), STEEL, (0, 0, .002), 6)

# The instruments in front of the driver: a hood with felt outside, and a plate with three dials.
def hood(k, drop, out=0.0):
    pts = []
    for a in np.linspace(0, math.pi, 27):
        c, s_ = math.cos(a), math.sin(a); e = 2 / 3.4; w, h = .182 * (1 + .05 * drop) - out, (.118 - out) * (1 - drop)
        pts.append((k, SEAT + w * abs(c) ** e * (1 if c > 0 else -1), .910 + h * abs(s_) ** e))
    return pts
H = [hood(x, d, o) for x, d, o in ((.352, 0, .010), (.300, 0, .009), (.283, 0, .008), (.279, 0, .004), (.283, 0, .0005), (.30, 0, 0), (.36, .015, 0), (.44, .10, 0), (.53, .30, 0), (.60, .62, 0), (.645, .85, 0))]
o = grid(H, FLOCK, smooth=60); bm = bmesh.new(); bm.from_mesh(o.data)
if sum((f.normal.dot(f.calc_center_median() - Vector((.45, SEAT, .90)))) * f.calc_area() for f in bm.faces if f.calc_center_median().x > .32) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
bm.to_mesh(o.data); bm.free(); o.data.set_sharp_from_angle(angle=math.radians(60))
D = facing((.349, SEAT, .945), (-1, 0, .20)); bm = bmesh.new(); inv = D.inverted(); edge = [inv @ Vector(p) for p in hood(.349, 0, .0095)] # the plate, cut to fit under it
f = bm.faces.new([bm.verts.new((p.x, p.y, 0)) for p in edge] + [bm.verts.new((x, -.085, 0)) for x in (.172, -.172)]); f.normal_update()
if f.normal.z < 0: f.normal_flip()
bm.transform(D); made('plate', bm, CARBON, 'cabin')
def dial(x, y, r, rect):
    plate(2 * r, 2 * r, D, DIAL, rect, (x, y, .0012), round_=True); lathe([(r - .0005, .001), (r + .0005, .0085), (r + .003, .0098), (r + .0055, .0085), (r + .0065, 0)], D, BLACK, (x, y, 0), 44)
dial(0, .003, .0585, (0, 0, 384, 384)); dial(-.112, -.004, .0365, (384, 0, 640, 256)); dial(.112, -.004, .0365, (640, 0, 896, 256))
for k, x, y in ((8, -.066, -.046), (9, .066, -.046), (10, -.066, .050), (11, .066, .050)): lathe([(.0052, .003), (.0066, .0025), (.0066, 0)], D, STEEL, (x, y, 0), 16); bulb(D, k, .0048, (x, y, .001))
for x, y in ((-.158, .030), (.158, .030), (-.160, -.062), (.160, -.062)): lathe([(0, .003), (.003, .0028), (.0045, .001), (.0045, 0)], D, STEEL, (x, y, 0), 10)

# The display on top of the dashboard, right of the wheel, where the hands do not cover it short of a lot of lock: gear, speed, lamps for the revs.
M = look((.415, -.050, .985)); slab((.190, .098, .030), M, BLACK, .008, (0, 0, -.015), seg=3); plate(.174, .066, M, DIAL, (0, 768, 512, 962), (0, -.009, .0006))
for i in range(8): bulb(M, i, .0055, (-.070 + i * .020, .0365, .0003))
for y in (-.10, 0): tube([(.44, y, .93), (.43, y, .965)], .006, STEEL)
# The co-driver's: distance and time. And the bar to hold on to.
M = look((.420, -.385, .980), -.5); slab((.160, .082, .034), M, BLACK, .008, (0, 0, -.017), seg=3); plate(.146, .058, M, DIAL, (512, 768, 1024, 972), (0, .004, .0006))
for i in range(5): slab((.018, .009, .006), M, RUBBER, .002, (-.052 + i * .026, -.032, .001))
tube([(.45, -.385, .93), (.44, -.385, .955)], .010, BLACK)
tube(bent([(.375, -.30, .860), (.315, -.31, .868), (.300, -.36, .868), (.300, -.58, .868), (.315, -.63, .868), (.375, -.64, .860)]), .012, RUBBER)

# The switches, between the two. What is written there is painted by dials.js, in the same places.
M = look((.318, -.035, .800)); W, T = .250, .192
slab((W, T, .010), M, BLACK, .004, (0, 0, -.006)); plate(W - .010, T - .010, M, LABEL, (0, 400, 480, 764), (0, 0, .0002)); at = lambda px, py: ((px / 480 - .5) * (W - .010), (.5 - py / 364) * (T - .010))
for i in range(6): # toggles
    for j in range(2):
        x, y = at(48 + i * 77, 62 + j * 104); up = 1 if (i * 5 + j * 3) % 4 else -1
        lathe([(.0085, 0), (.0085, .003), (.006, .0035), (.0055, .008), (.004, .0085)], M, STEEL, (x, y, 0), 6); a = Vector((x, y, .007)); b = a + Vector((0, up * .0075, .019)); tube([M @ a, M @ (a * .4 + b * .6), M @ b], .0030, STEEL, n=8); lathe([(0, .004), (.003, .003), (.0042, 0), (.003, -.003)], M, STEEL, tuple(b), 10)
        if (i, j) in ((0, 0), (5, 0)): # a red guard over the two that must not be touched
            for sx in (-1, 1): slab((.0016, .030, .020), M, RED, .0006, (x + sx * .0095, y, .010))
            slab((.021, .0016, .020), M, RED, .0006, (x, y - .015, .010))
for px, part, r in ((60, BLACK, .0155), (160, BLACK, .0155)): # knobs to turn
    x, y = at(px, 290); lathe([(0, .021), (r - .004, .021), (r - .002, .019), (r, .004), (r + .001, .002), (r + .001, 0)], M, part, (x, y, 0), 24); slab((.0022, .012, .002), M, LABEL, 0, (x, y + .006, .0212))
    for a in np.linspace(0, 2 * math.pi, 14, endpoint=False): slab((.002, .003, .014), M, part, .0005, (x + (r - .0005) * math.cos(a), y + (r - .0005) * math.sin(a), .011), rot=(0, 0, a + math.pi / 2))
for px, part in ((270, STEEL), (348, RED), (426, ALU)): # buttons to push
    x, y = at(px, 290); lathe([(.0145, 0), (.0145, .004), (.012, .0055), (.0112, .004)], M, STEEL, (x, y, 0), 26); lathe([(0, .0095), (.008, .0092), (.0103, .0075), (.0106, .002)], M, part, (x, y, 0), 26)
for x, y in ((-W / 2 + .007, T / 2 - .007), (W / 2 - .007, T / 2 - .007), (-W / 2 + .007, -T / 2 + .007), (W / 2 - .007, -T / 2 + .007)): lathe([(0, .003), (.0028, .0028), (.004, .001), (.004, 0)], M, STEEL, (x, y, .0002), 10)
# the red handle that sets off the extinguisher, and a loom of wires going down
slab((.010, .034, .012), look((.352, -.215, .845)), RED, .004, (0, 0, .020)); tube([(.352, -.215, .845), Vector(look((.352, -.215, .845)) @ Vector((0, 0, .018)))], .003, STEEL)
for k in range(4): tube(bent([(.345, -.165 - k * .008, .735), (.325, -.172 - k * .009, .69), (.35, -.16 - k * .011, .62), (.40, -.15 - k * .01, .55)]), .0038, (RED, BLACK, BELT, BLACK)[k], n=6)

# the mirror, on its foot, and the rally plate on the glass
at_m = Vector((.150, 0, 1.262)); n = ((EYE - at_m).normalized() + Vector((-1, 0, -.045))).normalized(); M = facing(at_m, n)
slab((.250, .066, .020), M, BLACK, .009, (0, 0, -.010), seg=3); plate(.240, .056, M, MIRROR, (0, 0, SHEET, SHEET), (0, 0, .0006)); tube([M @ Vector((0, .010, -.018)), (.19, 0, 1.300)], .008, BLACK); slab((.05, .05, .01), facing((.19, 0, 1.300), (-.5, 0, -1), (1, 0, 0)), BLACK, .003)

# the column, and the stalk of the lamps
C0 = Vector((.085, SEAT, .885)); tilt = math.radians(24); axis = Vector((-math.cos(tilt), 0, math.sin(tilt))); F = facing(C0, axis)
tube([F @ Vector((0, 0, -.105)), F @ Vector((0, 0, -.34))], .024, BLACK, n=20); lathe([(.026, -.10), (.040, -.112), (.043, -.13), (.043, -.24), (.032, -.27)], F, BLACK, n=24)
for s in (1, -1): tube([F @ Vector((s * .04, .012, -.135)), F @ Vector((s * .105, .030, -.128))], .0052, BLACK, n=8); lathe([(0, .006), (.006, .005), (.0072, 0), (.0072, -.018), (.0052, -.022)], F @ Matrix.Translation((s * .112, .032, -.127)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Y'), BLACK, n=12)

# ---------------------------------------------------------------- what moves: the steering wheel
I4 = Matrix(); frames['wheel'] = F; RIM = .1655
bm = bmesh.new(); ring = []
for a in np.linspace(0, 2 * math.pi, 96, endpoint=False):
    grip = 1 + .10 * sum(math.exp(-((a - q + math.pi) % (2 * math.pi) - math.pi) ** 2 / .035) for q in (.45, math.pi - .45)) # thicker where the thumbs go
    ring.append([bm.verts.new(((RIM + .0148 * grip * math.cos(b)) * math.cos(a), (RIM + .0148 * grip * math.cos(b)) * math.sin(a), .0172 * grip * math.sin(b))) for b in np.linspace(0, 2 * math.pi, 16, endpoint=False)])
for i in range(96):
    for k in range(16): bm.faces.new((ring[i][k], ring[i][(k + 1) % 16], ring[(i + 1) % 96][(k + 1) % 16], ring[(i + 1) % 96][k]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces); made('rim', bm, SUEDE, 'wheel', 80)
for a in (0, math.pi, -math.pi / 2): # three spokes, dished towards the dashboard
    bm = bmesh.new(); up = []; lo = []
    for r, w, z in ((.160, .024, .000), (.150, .0205, -.002), (.125, .0165, -.014), (.095, .0155, -.030), (.065, .0175, -.042), (.040, .025, -.046)):
        up.append([bm.verts.new((r, y * w, z + .002)) for y in (-1, -.5, 0, .5, 1)]); lo.append([bm.verts.new((r, y * w, z - .002)) for y in (-1, -.5, 0, .5, 1)])
    for i in range(5):
        for k in range(4):
            if i in (1, 2, 3) and k in (1, 2): continue # a slot down the middle
            bm.faces.new((up[i][k], up[i][k + 1], up[i + 1][k + 1], up[i + 1][k])); bm.faces.new((lo[i][k], lo[i + 1][k], lo[i + 1][k + 1], lo[i][k + 1]))
        for k in (0, 4): bm.faces.new((up[i][k], up[i + 1][k], lo[i + 1][k], lo[i][k]))
        if i in (1, 2, 3):
            for k in (1, 3): bm.faces.new((up[i][k], up[i + 1][k], lo[i + 1][k], lo[i][k]))
    for i in (1, 4):
        for k in (1, 2): bm.faces.new((up[i][k], up[i][k + 1], lo[i][k + 1], lo[i][k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.transform(Matrix.Rotation(a, 4, 'Z')); made('spoke', bm, ALU, 'wheel', 30)
lathe([(.0235, -.034), (.026, -.036), (.044, -.040), (.047, -.043), (.047, -.050), (.030, -.056), (.030, -.092), (.034, -.095), (.034, -.108), (.022, -.112)], I4, BLACK, n=36, into='wheel')
for i in range(6): a = i * math.pi / 3 + .5236; lathe([(.0016, .0015), (.002, .0035), (.004, .0035), (.0046, .002), (.0046, 0)], I4, STEEL, (.0365 * math.cos(a), .0365 * math.sin(a), -.0405), 10, 'wheel')
lathe([(.0235, -.0355), (.0235, -.030), (.0215, -.0275)], I4, BLACK, n=30, into='wheel'); plate(.043, .043, I4, LABEL, (896, 0, 1024, 128), (0, 0, -.0275), 'wheel', True)
for x, y, part in ((.108, .034, RED), (-.108, .034, ALU)): slab((.034, .020, .012), I4, BLACK, .004, (x, y - .006, -.018), 'wheel', rot=(0, -.45 if x > 0 else .45, 0)); lathe([(0, .004), (.0045, .0036), (.0055, .002), (.0055, -.004)], I4, part, (x, y - .006, -.0105), 14, 'wheel')

# the two levers beside it, drawn standing on their pivots
frames['lever'] = Matrix.Translation((.135, .070, .56)); TOP = Vector((-.040, 0, .315)); d = TOP.normalized()
tube([(0, 0, 0), TOP * .72], .0075, ALU, 'lever', 12); m = facing(TOP, d, (1, 0, 0)); lathe([(0, .012), (.008, .011), (.0145, .005), (.0168, -.004), (.0165, -.03), (.0148, -.07), (.0125, -.084), (.008, -.088)], m, SUEDE, n=22, into='lever'); plate(.018, .018, facing(TOP + d * .0116, d + Vector((-.25, 0, 0)), (1, 0, 0)), LABEL, (896, 128, 1024, 256), into='lever', round_=True)
frames['pull'] = Matrix.Translation((.215, -.022, .55)); TOP2 = Vector((-.050, 0, .335)); d = TOP2.normalized(); m = facing(TOP2 * .5, (0, 1, 0), d)
slab((.024, TOP2.length * .9, .007), m, ALU, .002, into='pull'); m = facing(TOP2, d, (1, 0, 0)); lathe([(0, .006), (.010, .005), (.0142, .001), (.0148, -.006), (.0148, -.10), (.0162, -.103), (.0162, -.11), (.010, -.112)], m, RED, n=22, into='pull')
for k in range(9): lathe([(.0150, 0), (.0156, .0012), (.0156, .0040), (.0150, .0052)], m, RED, (0, 0, -.096 + k * .0100), 22, 'pull')
for y in (.044, .096, -.050, .006): box((.16, .005, .11), (.15, y, .565), ALU, .002, into='cabin') # the plates they turn between

# ---------------------------------------------------------------- the wipers: arm, blade and rubber, lying along x with their pivot at 0
low = Vector((glass_x(0, .915), 0, .915)); high = Vector((glass_x(0, 1.30), 0, 1.30)); slope = (high - low).normalized(); inwards = Vector((0, -1, 0)).cross(slope)
for name, y, r in (('wiper1', .585, .53), ('wiper2', .045, .50)):
    p = low + slope * -.008; f = Matrix((Vector((0, -1, 0)), slope, inwards)).transposed().to_4x4(); f.translation = (p.x, y, p.z); frames[name] = f
    a, b = .075, r; tube([(a, 0, -.004), (b, 0, -.004)], .0038, RUBBER, name, 6); slab((b - a, .006, .004), I4, BLACK, .001, ((a + b) / 2, 0, -.012), name)
    for q in (.2, .5, .8): slab((.05, .010, .006), I4, BLACK, .002, (a + (b - a) * q, 0, -.016), name)
    c = (a + b) / 2; slab((c, .013, .005), I4, BLACK, .0015, (c / 2, 0, -.026), name, rot=(0, .012, 0)); slab((.03, .018, .016), I4, BLACK, .004, (c, 0, -.021), name); lathe([(0, .012), (.010, .010), (.013, 0), (.013, -.03)], I4, BLACK, (0, 0, -.030), 16, name)

# ---------------------------------------------------------------- the driver: a hand in a glove, closed round a bar, and two sleeves
def seg(p, a, b, ra, rb): # how far from a tapered sausage
    a, b = A(a, float), A(b, float); ab = b - a; h = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - a - h[..., None] * ab, axis=-1) - (ra + (rb - ra) * h)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
g = .0013; lo = A([-.045, -.062, -.052]); hi = A([.085, .080, .135]); X = np.stack(np.meshgrid(*[np.arange(l, h, g) for l, h in zip(lo, hi)], indexing='ij'), -1)
hand = None
for y, r, long in ((.0325, .0108, 1.0), (.0108, .0112, 1.0), (-.0108, .0108, 1.0), (-.0315, .0097, .9)):
    pts = [(.040, y, -.004), (.0300, y * .98, -.0285), (.0015, y * .95, -.0325), (-.0255, y * .95, -.0150), (-.0245, y * .96, .0135 * long)]; f = None
    for a, b, q in zip(pts, pts[1:], (1.06, 1.0, .97, .93)): d_ = seg(X, a, b, r * q, r * q * .97); f = d_ if f is None else smin(f, d_, .004)
    hand = f if hand is None else smin(hand, f, .0022)
for a, b, ra, rb in (((.042, .026, .002), (.040, .010, .070), .0135, .019), ((.042, -.022, .002), (.039, -.022, .070), .0130, .018), ((.044, .002, .000), (.040, -.006, .070), .0135, .021)): hand = smin(hand, seg(X, a, b, ra, rb), .010)
thumb = smin(smin(seg(X, (.036, .008, .056), (.0250, .034, .0410), .0165, .0138), seg(X, (.0250, .034, .0410), (.0040, .0475, .0298), .0130, .0118), .004), seg(X, (.0040, .0475, .0298), (-.0185, .0500, .0195), .0115, .0100), .003)
hand = smin(hand, thumb, .009); hand = smin(hand, seg(X, (.039, -.008, .070), (.038, -.012, .125), .0275, .0300), .012); hand = np.maximum(hand, X[..., 2] - .118)
cuff = np.maximum(np.abs(seg(X, (.0385, -.010, .06), (.038, -.012, .14), .0305, .0325)) - .0016, np.abs(X[..., 2] - .098) - .014); hand = np.minimum(hand, cuff); hand = np.maximum(hand, -(np.hypot(X[..., 0], X[..., 2]) - .0152))
v, f, _, _ = marching_cubes(hand, 0.0, spacing=(g,) * 3); v += lo; bm = bmesh.new(); V = [bm.verts.new(p) for p in v]
for q in f: bm.faces.new([V[i] for i in q])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = made('glove', bm, GLOVE, 'glove', 180); bpy.context.view_layer.objects.active = o
for kind, kw in (('SMOOTH', dict(iterations=2, factor=.5)), ('DECIMATE', dict(ratio=min(1, 5200 / len(f))))):
    k = o.modifiers.new('m', kind); [setattr(k, a, b) for a, b in kw.items()]; bpy.ops.object.modifier_apply(modifier='m')
if sum(p.normal.dot(p.center - Vector((.04, 0, .03))) * p.area for p in o.data.polygons) < 0: o.data.flip_normals()

def sleeve(name, long, ra, rb, amount):
    """a tube of loose cloth, with folds across it that are deepest at the inside of the elbow"""
    from scipy.ndimage import gaussian_filter
    n, m = 60, 40; q = gaussian_filter(rng.normal(size=(n, m)), (1.3, 5), mode=('nearest', 'wrap')); q /= np.abs(q).max(); big = gaussian_filter(rng.normal(size=(n, m)), (5, 6), mode=('nearest', 'wrap')); big /= np.abs(big).max(); rows = []
    for i in range(n):
        t = i / (n - 1); r0 = ra + (rb - ra) * t ** .8 + .004 * math.exp(-((t - .03) / .03) ** 2); row = []
        for k in range(m + 1): a = 2 * math.pi * k / m; r = r0 + amount * (.25 + .75 * t) * q[i, k % m] + amount * .8 * big[i, k % m]; row.append((t * long, r * math.cos(a), r * math.sin(a)))
        rows.append(row)
    rows.insert(0, [(.004, y * .82, z * .82) for _, y, z in rows[0]]); o = grid(rows, SUIT, name, smooth=70); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
sleeve('sleeve', .27, .0345, .054, .0065); sleeve('arm', .30, .056, .070, .007)

# ---------------------------------------------------------------- how much daylight reaches each point, then out
G = {k: gather(v) for k, v in OBJ.items()}; U = {k: places(OBJ[k]) for k in OBJ}
ident = Matrix(); put = lambda k: (G[k][0] @ A(frames.get(k, ident).to_3x3()).T + A(frames.get(k, ident).translation)) if k in frames else G[k][0]
turn = lambda k: G[k][1] @ A(frames[k].to_3x3()).T if k in frames else G[k][1]
fixed = [outside, put('cabin')]; inside = bvh(fixed + [put(k) for k in ('wheel', 'lever', 'pull')]); room = bvh(fixed); out = {'frames': {}}
swap = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1))) # x forwards, y left, z up becomes x forwards, y up, z right
for k in G:
    if k in ('glove', 'sleeve', 'arm'): O = .30 + .62 * openness(G[k][0], G[k][1], bvh([G[k][0]]), .10)
    elif k.startswith('wiper'): O = np.full(len(G[k][0]), .8)
    else: O = openness(put(k), turn(k), inside if k == 'cabin' else room, .9)
    print(k, end=' '); out[k] = pack(*G[k], O, U[k])
for k, m in frames.items(): m = swap @ m @ swap.inverted(); out['frames'][k] = [round(m[r][c], 5) for c in range(4) for r in range(4)]
out['tops'] = {'lever': [TOP.x, TOP.z - .035, -TOP.y], 'pull': [TOP2.x, TOP2.z - .05, -TOP2.y]}; out['rim'] = RIM
out['glass'] = {'low': [low.x, low.z, 0], 'up': [slope.x, slope.z, 0], 'pivots': [[-.585, .53], [-.045, .50]]}
json.dump(out, open(os.path.join(OUT, 'cabin.json'), 'w')); print('cabin.json', os.path.getsize(os.path.join(OUT, 'cabin.json')) // 1024, 'KB')
# put together for look-cabin.py
for k, m in frames.items():
    for o in OBJ[k]: o.data.transform(m)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'cabin.blend'))
