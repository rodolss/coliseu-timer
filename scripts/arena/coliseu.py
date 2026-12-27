"""
The Coliseum of the draw (src/renderer/src/components/DrawArena.tsx), made in Blender:

    blender -b --factory-startup -P scripts/arena/coliseu.py -- <out folder> [stills|flight] [scale %]

"stills" renders the first and last pictures of the camera's flight and writes places.json (where the
gate, the sand and the seats are on the 1600 x 900 scene); "flight" renders every picture of it
and "video" joins them in flight.webm.
"""
import json, math, os, random, sys
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT, MODE, SCALE = args[0], args[1] if len(args) > 1 else "stills", int(args[2]) if len(args) > 2 else 100
FPS, FRAMES = 30, 78
random.seed(7)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
scene = bpy.context.scene

# ---------------------------------------------------------------- materials
def material(name, color, dark=None, scale=3.0, rough=0.9, emit=0.0, bump=0.15):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    if dark:
        coord, noise, ramp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeTexNoise"), n.new("ShaderNodeValToRGB")
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = 8
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.36, 0.64
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*dark, 1), (*color, 1)
        l.new(coord.outputs["Object"], noise.inputs["Vector"])
        l.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        l.new(ramp.outputs["Color"], b.inputs["Base Color"])
        if bump:
            bm = n.new("ShaderNodeBump")
            bm.inputs["Strength"].default_value = bump
            l.new(noise.outputs["Fac"], bm.inputs["Height"])
            l.new(bm.outputs["Normal"], b.inputs["Normal"])
    else:
        b.inputs["Base Color"].default_value = (*color, 1)
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m

STONE = material("stone", (0.62, 0.42, 0.25), (0.40, 0.25, 0.14), 2.2)
SEATS = material("seats", (0.52, 0.36, 0.23), (0.36, 0.23, 0.14), 1.6)
SAND = material("sand", (0.78, 0.55, 0.30), (0.62, 0.41, 0.21), 1.1, bump=0.3)
EARTH = material("earth", (0.105, 0.045, 0.025), (0.06, 0.026, 0.015), 0.5)
DARK = material("dark", (0.018, 0.008, 0.005))
RED = material("red", (0.55, 0.012, 0.018), rough=0.7)
GOLD = material("gold", (0.75, 0.45, 0.10), rough=0.35)
FIRE = material("fire", (1.0, 0.32, 0.05), emit=14)

def mesh(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    me.validate()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return o

# ---------------------------------------------------------------- the building: an ellipse seen from above
A, B = 9.4, 7.8          # outer wall
SA, SB = 5.5, 4.0        # sand
BAYS = 64
def ring(a, b, t, z):    # t = 0 is the front, growing to the right
    return (a * math.sin(t), -b * math.cos(t), z)

verts, faces = [], []
dv, df = [], []
def quad(ps, V=None, F=None):
    V, F = (verts, faces) if V is None else (V, F)
    i = len(V)
    V.extend(ps)
    F.append(tuple(range(i, i + len(ps))))

def bay(k, z, h, inset, opening=0.62, arch_h=0.74, square=False, thick=0.55):
    """One bay of a floor: a wall with an arch (or a small window) through it."""
    t0, t1 = (k - 0.5) / BAYS * math.tau, (k + 0.5) / BAYS * math.tau
    P = lambda u, v, d: ring(A - inset - d, B - inset - d, t0 + (t1 - t0) * u, z + v * h)
    l, r = 0.5 - opening / 2, 0.5 + opening / 2
    if square:
        l, r, lo, hi = 0.36, 0.64, 0.38, 0.66
        outline = [(l, lo), (l, hi), (r, hi), (r, lo)]
        for d in (0, thick):
            quad([P(0, 0, d), P(l, 0, d), P(l, 1, d), P(0, 1, d)])
            quad([P(r, 0, d), P(1, 0, d), P(1, 1, d), P(r, 1, d)])
            quad([P(l, 0, d), P(r, 0, d), P(r, lo, d), P(l, lo, d)])
            quad([P(l, hi, d), P(r, hi, d), P(r, 1, d), P(l, 1, d)])
        outline.append(outline[0])
    else:
        spring = arch_h - 0.26
        n = 10
        arc = [(0.5 - math.cos(math.pi * i / n) * opening / 2, spring + math.sin(math.pi * i / n) * 0.26) for i in range(n + 1)]
        for d in (0, thick):
            quad([P(0, 0, d), P(l, 0, d), P(l, 1, d), P(0, 1, d)])
            quad([P(r, 0, d), P(1, 0, d), P(1, 1, d), P(r, 1, d)])
            for (u0, v0), (u1, v1) in zip(arc, arc[1:]):
                quad([P(u0, v0, d), P(u1, v1, d), P(u1, 1, d), P(u0, 1, d)])
        outline = [(l, 0), *arc, (r, 0)]
    for (u0, v0), (u1, v1) in zip(outline, outline[1:]):
        quad([P(u0, v0, 0), P(u1, v1, 0), P(u1, v1, thick), P(u0, v0, thick)])
    quad([P(0, 1, 0), P(1, 1, 0), P(1, 1, thick), P(0, 1, thick)])
    for u in (0, 1):
        quad([P(u, 0, 0), P(u, 1, 0), P(u, 1, thick), P(u, 0, thick)])
    # A cornice over the floor and a half column on each side, standing out.
    for v0, v1, out in ((0.93, 1.0, 0.16), (0.88, 0.93, 0.08)):
        quad([P(0, v0, -out), P(1, v0, -out), P(1, v1, -out), P(0, v1, -out)])
        quad([P(0, v1, -out), P(1, v1, -out), P(1, v1, 0), P(0, v1, 0)])
        quad([P(0, v0, -out), P(1, v0, -out), P(1, v0, 0), P(0, v0, 0)])
    for u0, u1, u2 in ((-0.055, 0.0, 0.055),):
        quad([P(u0, 0, 0), P(u1, 0, -0.13), P(u1, 0.88, -0.13), P(u0, 0.88, 0)])
        quad([P(u1, 0, -0.13), P(u2, 0, 0), P(u2, 0.88, 0), P(u1, 0.88, -0.13)])

FLOORS = [(0.0, 1.45), (1.45, 1.3), (2.75, 1.25), (4.0, 1.25)]
def floors_at(k):
    """How many floors still stand: whole on the left, broken in steps to the right, like the real one."""
    k = (k + BAYS // 2) % BAYS - BAYS // 2
    if 3 <= k <= 22:
        return {3: 4, 4: 3, 5: 3, 21: 3, 22: 3}.get(k, 2)
    return 4
GATE = {-1, 0, 1}
for k in range(BAYS):
    kk = (k + BAYS // 2) % BAYS - BAYS // 2
    for f in range(floors_at(k)):
        if kk in GATE and f == 0:
            continue
        z, h = FLOORS[f]
        bay(k, z, h, 0.0 + f * 0.05, square=(f == 3))
mesh("walls", verts, faces, STONE)

# Dark corridor behind the arches, so no light comes through.
n = 128
v, fc = [], []
for i in range(n):
    t = i / n * math.tau
    k = round(i / n * BAYS) % BAYS
    v += [ring(A - 0.85, B - 0.85, t, 0), ring(A - 0.85, B - 0.85, t, 2.7)]
for i in range(n):
    t = i / n * BAYS
    kk = (round(t) + BAYS // 2) % BAYS - BAYS // 2
    j = (i + 1) % n
    fc.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
mesh("corridor", v, fc, DARK)

# Loose broken blocks where the wall ends.
def block(p, s, rot, mat=STONE):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p, rotation=rot)
    o = bpy.context.object
    o.scale = s
    o.data.materials.append(mat)
    return o
for k in range(2, 24):
    top = floors_at(k)
    z = sum(h for _, h in FLOORS[:top])
    for _ in range(3 if top < 4 else 1):
        t = (k + random.uniform(-0.5, 0.5)) / BAYS * math.tau
        s = random.uniform(0.16, 0.42)
        block(ring(A - 0.3, B - 0.3, t, z + s * 0.3), (s * 1.3, s, s), (random.uniform(-0.3, 0.3), random.uniform(-0.3, 0.3), -t))
for _ in range(26):
    t = random.uniform(0.35, 2.0)
    s = random.uniform(0.12, 0.4)
    r = random.uniform(0.5, 2.2)
    block(ring(A + r, B + r, t, s * 0.3), (s * 1.4, s, s), (random.random(), random.random(), random.random()))

# The gate: a taller arch through the first floor, with banners and torches.
gv, gf = [], []
W, H, D = 1.75, 1.95, 1.5
front = -B - 0.42
arc = [(-math.cos(math.pi * i / 16) * 0.72, 1.05 + math.sin(math.pi * i / 16) * 0.72) for i in range(17)]
def G(x, z, d): return (x, front + d, z)
for d in (0, D):
    quad([G(-W, 0, d), G(-0.72, 0, d), G(-0.72, H, d), G(-W, H, d)], gv, gf)
    quad([G(0.72, 0, d), G(W, 0, d), G(W, H, d), G(0.72, H, d)], gv, gf)
    for (x0, z0), (x1, z1) in zip(arc, arc[1:]):
        quad([G(x0, z0, d), G(x1, z1, d), G(x1, H, d), G(x0, H, d)], gv, gf)
for (x0, z0), (x1, z1) in zip([(-0.72, 0), *arc], [*arc, (0.72, 0)]):
    quad([G(x0, z0, 0), G(x1, z1, 0), G(x1, z1, D), G(x0, z0, D)], gv, gf)
quad([G(-W, H, 0), G(W, H, 0), G(W, H, D), G(-W, H, D)], gv, gf)
for x in (-W, W):
    quad([G(x, 0, 0), G(x, H, 0), G(x, H, D), G(x, 0, D)], gv, gf)
mesh("gate", gv, gf, STONE)
block((0, front + 0.1, H + 0.09), (2 * W + 0.3, 0.5, 0.18), (0, 0, 0))
block((0, front - 0.02, H - 0.1), (2 * W + 0.1, 0.1, 0.08), (0, 0, 0), GOLD)
for x in (-1.22, 1.22):
    block((x, front - 0.05, 1.1), (0.46, 0.04, 1.2), (0, 0, 0), RED)
    block((x, front - 0.08, 1.72), (0.58, 0.06, 0.06), (0, 0, 0), GOLD)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.1, location=(x * 0.71, front - 0.16, 1.3))
    bpy.context.object.data.materials.append(FIRE)
    bpy.context.object.scale.z = 1.6
block((0, front + 1.2, 0.9), (1.5, 0.05, 1.8), (0, 0, 0), DARK)

# The stands: steps from the sand's wall up to the outer one.
STEPS = 11
LOW, HIGH = 0.55, 3.3
def stand(i, part=0.0):
    f = (i + part) / STEPS
    return SA + 0.25 + (A - 0.9 - SA - 0.25) * f, SB + 0.25 + (B - 0.9 - SB - 0.25) * f
profile = [(SA, SB, 0.0), (SA, SB, LOW + 0.18), (SA + 0.12, SB + 0.12, LOW + 0.18), (SA + 0.12, SB + 0.12, LOW)]
for i in range(STEPS):
    z = LOW + (HIGH - LOW) * i / (STEPS - 1)
    a0, b0 = stand(i)
    a1, b1 = stand(i + 1)
    profile += [(a0, b0, z), (a1, b1, z)]
n = 192
v = [ring(a, b, i / n * math.tau, z) for a, b, z in profile for i in range(n)]
fc = [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in range(len(profile) - 1) for i in range(n)]
mesh("stands", v, fc, SEATS)
# Aisles and doors between the blocks of seats.
for i in range(12):
    t = (i + 0.5) / 12 * math.tau
    for s in range(STEPS):
        z = LOW + (HIGH - LOW) * s / (STEPS - 1)
        a, b = stand(s, 0.25)
        block(ring(a, b, t, z + 0.06), (0.24, 0.2, 0.12), (0, 0, t), STONE)
for i in range(4):
    t = i / 4 * math.tau
    x, y, _ = ring(SA - 0.02, SB - 0.02, t, 0)
    block((x, y, 0.3), (0.9, 0.12, 0.62), (0, 0, t), DARK)
# A red band and banners round the sand.
band = [ring(SA - 0.015, SB - 0.015, i / n * math.tau, z) for z in (0.42, 0.6) for i in range(n)]
mesh("band", band, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], RED)
for i in range(BAYS):
    if floors_at(i) == 4 and i % 4 == 0:
        t = i / BAYS * math.tau
        x, y, _ = ring(A - 0.3, B - 0.3, t, 0)
        block((x, y, 5.75), (0.05, 0.05, 1.1), (0, 0, 0), GOLD)
        block((x + 0.24, y, 6.08), (0.48, 0.02, 0.34), (0, 0, 0), RED)

bpy.ops.mesh.primitive_circle_add(vertices=128, radius=1, fill_type="NGON", location=(0, 0, 0.02))
sand = bpy.context.object
sand.scale = (SA, SB, 1)
bpy.ops.object.transform_apply(scale=True, location=False)
sand.data.materials.append(SAND)
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
bpy.context.object.data.materials.append(EARTH)
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, front - 12, 0.01))
bpy.context.object.scale = (2.6, 24, 1)
bpy.context.object.data.materials.append(material("road", (0.36, 0.21, 0.12), (0.26, 0.14, 0.08), 1.5))

# ---------------------------------------------------------------- light: a red sunset
world = scene.world or bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
n_, l_ = world.node_tree.nodes, world.node_tree.links
co, sep, ramp = n_.new("ShaderNodeTexCoord"), n_.new("ShaderNodeSeparateXYZ"), n_.new("ShaderNodeValToRGB")
l_.new(co.outputs["Generated"], sep.inputs[0])
l_.new(sep.outputs["Z"], ramp.inputs["Fac"])
e = ramp.color_ramp.elements
e[0].position, e[0].color = 0.0, (1.0, 0.27, 0.06, 1)
e[1].position, e[1].color = 0.55, (0.035, 0.006, 0.014, 1)
m = e.new(0.16)
m.color = (0.42, 0.035, 0.03, 1)
l_.new(ramp.outputs["Color"], n_["Background"].inputs["Color"])
n_["Background"].inputs["Strength"].default_value = 0.9
def sun(rot, power, color, angle):
    bpy.ops.object.light_add(type="SUN", rotation=[math.radians(r) for r in rot])
    s = bpy.context.object.data
    s.energy, s.color, s.angle = power, color, math.radians(angle)
sun((34, 0, -32), 6.5, (1.0, 0.80, 0.58), 3)
sun((40, 0, 40), 1.6, (1.0, 0.50, 0.36), 25)
bpy.ops.object.light_add(type="POINT", location=(0, front - 0.6, 1.2))
bpy.context.object.data.energy, bpy.context.object.data.color = 60, (1, 0.45, 0.15)

# ---------------------------------------------------------------- the camera's flight
bpy.ops.object.camera_add()
cam = bpy.context.object
scene.camera = cam
cam.data.lens = 35
def pose(k):
    s = k * k * (3 - 2 * k)
    # Up first, then over: an arc from the front to above.
    ang = math.radians(4.5 + (63 - 4.5) * s)
    dist = 30.5 + (28.6 - 30.5) * s - 5.0 * math.sin(math.pi * s)
    at = Vector((0, 0.0 + 0.35 * s, 3.4 + (0.6 - 3.4) * s))
    pos = at + Vector((0, -math.cos(ang) * dist, math.sin(ang) * dist))
    cam.location = pos
    cam.rotation_euler = (at - pos).to_track_quat("-Z", "Y").to_euler()

r = scene.render
r.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for kind in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = kind
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == kind
        scene.cycles.device = "GPU"
        break
    except Exception as err:
        print("sem", kind, err)
scene.cycles.samples = 96 if MODE == "stills" else 48
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 5
r.use_persistent_data = True
r.resolution_x, r.resolution_y, r.resolution_percentage = 1920, 1080, SCALE
r.fps = FPS
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Punchy"
scene.view_settings.exposure = 0.3

def shot(k, name):
    pose(k)
    r.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)

def on_scene(p):
    q = world_to_camera_view(scene, cam, Vector(p))
    return [round(q.x * 1600, 1), round((1 - q.y) * 900, 1)]

os.makedirs(OUT, exist_ok=True)
if MODE == "video":
    # The pictures are finished: joined as they are, without the colours being worked out again.
    scene.view_settings.view_transform, scene.view_settings.look, scene.view_settings.exposure = "Standard", "None", 0
    strip = scene.sequence_editor_create().strips.new_image("flight", os.path.join(OUT, "f000.png"), 1, 1)
    for i in range(1, FRAMES):
        strip.elements.append(f"f{i:03d}.png")
    strip.frame_final_duration = FRAMES
    scene.frame_start, scene.frame_end = 1, FRAMES
    r.use_sequencer = True
    if hasattr(r.image_settings, "media_type"):
        r.image_settings.media_type = "VIDEO"
    r.image_settings.file_format = "FFMPEG"
    r.ffmpeg.format, r.ffmpeg.codec = "WEBM", "WEBM"
    r.ffmpeg.constant_rate_factor, r.ffmpeg.ffmpeg_preset, r.ffmpeg.audio_codec = "MEDIUM", "GOOD", "NONE"
    r.filepath = os.path.join(OUT, "flight.webm")
    r.use_file_extension = False
    bpy.ops.render.render(animation=True)
elif MODE == "stills":
    pose(0)
    bpy.context.view_layer.update()
    places = {"gate": on_scene((0, front, 0)), "gateTop": on_scene((0, front, 1.77))}
    shot(0, "front.png")
    pose(1)
    bpy.context.view_layer.update()
    places["sand"] = [on_scene(ring(SA * 0.8, SB * 0.76, i / 4 * math.tau, 0)) for i in range(4)]
    rows = []
    for s in (1, 4, 7, 10):
        a, b = stand(s, 0.5)
        z = LOW + (HIGH - LOW) * s / (STEPS - 1)
        rows.append([on_scene(ring(a, b, i / 48 * math.tau, z)) for i in range(48)])
    places["rows"] = rows
    json.dump(places, open(os.path.join(OUT, "places.json"), "w"))
    shot(1, "top.png")
else:
    for i in range(FRAMES):
        shot(i / (FRAMES - 1), f"f{i:03d}.png")
