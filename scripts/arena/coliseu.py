"""
The Coliseum of the draw (src/renderer/src/components/DrawArena.tsx), made in Blender:

    blender -b --factory-startup -P scripts/arena/coliseu.py -- <out folder> [stills|flight|top|vulture|video] [scale %] [n/of]

"stills" renders the first and last pictures of the camera's flight and writes places.json (where the
gate, the sand and the seats are on the 1600 x 900 scene); "flight" renders the entrance and the
flight, picture by picture, "top" the wind in the trees seen from above, in a loop; "vulture" the
bird that the scene moves over the fight; and "pixel", "naval" and "race" are the other two draws, in pixel art: "pixel" the entrance they share,
"naval-flight"/"race-flight" the flight down to the flooded arena or the track, "naval-loop"/"race-loop"
what goes on behind the ships and the chariots, "naval-still"/"race-still" one picture of it, "race-spina"
the middle of the track over nothing (the chariots pass behind it).
"video" joins the pictures in flight.webm (scale 100) or top.webm (scale 1). With n/of, only one
picture in every so many is rendered, to share the work: 0/3, 1/3 and 2/3 at the same time.
"""
import json, math, os, random, sys
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT, MODE, SCALE = args[0], args[1] if len(args) > 1 else "stills", int(args[2]) if len(args) > 2 else 100
SHOW = MODE.split("-")[0] if MODE.split("-")[0] in ("pixel", "naval", "race") else None
TEXEL = 0.085  # the side of a texture's pixel, in the scene's units
SHARE, OF = map(int, args[3].split("/")) if len(args) > 3 else (0, 1)
FPS, FRAMES = 30, 78
# Everyone walks in for these many pictures before the camera leaves (FLIGHT_AT_MS).
BEFORE = 150
# The wind comes back to where it was after these many pictures.
LOOP = 120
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
    if dark and SHOW:
        # Pixel art: a few flat tones on a grid.
        coord, snap, noise, ramp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeVectorMath"), n.new("ShaderNodeTexNoise"), n.new("ShaderNodeValToRGB")
        snap.operation = "SNAP"
        snap.inputs[1].default_value = (TEXEL,) * 3
        noise.inputs["Scale"].default_value = scale * 1.5
        noise.inputs["Detail"].default_value = 10
        noise.inputs["Roughness"].default_value = 0.72
        ramp.color_ramp.interpolation = "CONSTANT"
        tones = [(0.0, 0.0, 0.72), (0.36, 0.0, 1.0), (0.45, 0.5, 1.0), (0.53, 1.0, 1.0), (0.64, 1.0, 1.28)]
        while len(ramp.color_ramp.elements) < len(tones):
            ramp.color_ramp.elements.new(0.5)
        for el, (at, mix, light) in zip(ramp.color_ramp.elements, tones):
            el.position = at
            el.color = (*(min(1, (d + (c - d) * mix) * light) for c, d in zip(color, dark)), 1)
        l.new(coord.outputs["Object"], snap.inputs[0])
        l.new(snap.outputs[0], noise.inputs["Vector"])
        l.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        l.new(ramp.outputs["Color"], b.inputs["Base Color"])
    elif dark:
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
SAND = material("sand", (0.78, 0.55, 0.30), (0.47, 0.28, 0.13) if SHOW else (0.62, 0.41, 0.21), 1.1, bump=0.3)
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
FLAGS = []
band = [ring(SA - 0.015, SB - 0.015, i / n * math.tau, z) for z in (0.42, 0.6) for i in range(n)]
mesh("band", band, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], RED)
for i in range(BAYS):
    if floors_at(i) == 4 and i % 4 == 0:
        t = i / BAYS * math.tau
        x, y, _ = ring(A - 0.3, B - 0.3, t, 0)
        block((x, y, 5.75), (0.05, 0.05, 1.1), (0, 0, 0), GOLD)
        FLAGS.append((block((x + 0.24, y, 6.08), (0.48, 0.02, 0.34), (0, 0, 0), RED), x, y))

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

# ---------------------------------------------------------------- the flooded arena, the track, and who watches
WATER = None
SEA = 0.34      # how high the water stands
if SHOW == "naval":
    m = bpy.data.materials.new("water")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.16
    coord, snap, split = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeVectorMath"), n.new("ShaderNodeSeparateXYZ")
    snap.operation = "SNAP"
    snap.inputs[1].default_value = (TEXEL * 0.8,) * 3
    l.new(coord.outputs["Object"], snap.inputs[0])
    l.new(snap.outputs[0], split.inputs[0])
    # Two of the four dimensions of the noise go round in a circle: the waves come back to where they were.
    TURN = []
    def waves(scale, stretch, detail):
        join, tex = n.new("ShaderNodeCombineXYZ"), n.new("ShaderNodeTexNoise")
        tex.noise_dimensions = "4D"
        tex.inputs["Scale"].default_value, tex.inputs["Detail"].default_value = scale, detail
        wide = n.new("ShaderNodeMath")
        wide.operation = "MULTIPLY"
        wide.inputs[1].default_value = stretch
        l.new(split.outputs["X"], join.inputs["X"])
        l.new(split.outputs["Y"], wide.inputs[0])
        l.new(wide.outputs[0], join.inputs["Y"])
        l.new(join.outputs[0], tex.inputs["Vector"])
        TURN.append((join.inputs["Z"], tex.inputs["W"], 0.75 / scale))
        return tex
    big, small = waves(0.9, 1.7, 3), waves(2.6, 2.2, 4)
    mix = n.new("ShaderNodeMath")
    mix.operation = "MULTIPLY_ADD"
    mix.inputs[1].default_value = 0.5
    half = n.new("ShaderNodeMath")
    half.operation = "MULTIPLY"
    half.inputs[1].default_value = 0.5
    l.new(small.outputs["Fac"], half.inputs[0])
    l.new(big.outputs["Fac"], mix.inputs[0])
    l.new(half.outputs[0], mix.inputs[2])
    # Foam where the water meets the wall.
    edge = n.new("ShaderNodeVectorMath")
    edge.operation = "MULTIPLY"
    edge.inputs[1].default_value = (1 / SA, 1 / SB, 0)
    far = n.new("ShaderNodeVectorMath")
    far.operation = "LENGTH"
    rise = n.new("ShaderNodeMapRange")
    rise.inputs[1].default_value, rise.inputs[2].default_value, rise.inputs[3].default_value, rise.inputs[4].default_value = 0.90, 1.0, 0, 0.17
    plus = n.new("ShaderNodeMath")
    l.new(snap.outputs[0], edge.inputs[0])
    l.new(edge.outputs[0], far.inputs[0])
    l.new(far.outputs["Value"], rise.inputs[0])
    l.new(mix.outputs[0], plus.inputs[0])
    l.new(rise.outputs[0], plus.inputs[1])
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    tones = [(0, (0.004, 0.055, 0.085)), (0.42, (0.008, 0.10, 0.135)), (0.50, (0.018, 0.17, 0.20)), (0.565, (0.05, 0.29, 0.30)), (0.62, (0.62, 0.80, 0.74))]
    while len(ramp.color_ramp.elements) < len(tones):
        ramp.color_ramp.elements.new(0.5)
    for el, (at, color) in zip(ramp.color_ramp.elements, tones):
        el.position, el.color = at, (*color, 1)
    l.new(plus.outputs[0], ramp.inputs["Fac"])
    l.new(ramp.outputs["Color"], b.inputs["Base Color"])
    bm = n.new("ShaderNodeBump")
    bm.inputs["Strength"].default_value, bm.inputs["Distance"].default_value = 0.35, 0.2
    l.new(mix.outputs[0], bm.inputs["Height"])
    l.new(bm.outputs["Normal"], b.inputs["Normal"])
    bpy.ops.mesh.primitive_circle_add(vertices=128, radius=1, fill_type="NGON", location=(0, 0, SEA))
    WATER = bpy.context.object
    WATER.scale = (SA + 0.01, SB + 0.01, 1)
    bpy.ops.object.transform_apply(scale=True, location=False)
    WATER.data.materials.append(m)

SPINA = []
if SHOW == "race":
    before = set(scene.objects)
    MARBLE = material("marble", (0.80, 0.70, 0.56), (0.56, 0.44, 0.32), 2.4)
    GRANITE = material("granite", (0.55, 0.20, 0.13), (0.36, 0.11, 0.07), 3.0)
    L = 2.35
    block((0, 0, 0.13), (2 * L, 0.56, 0.26), (0, 0, 0), MARBLE)
    block((0, 0, 0.29), (2 * L - 0.14, 0.42, 0.07), (0, 0, 0), STONE)
    for s in (-1, 1):
        # The turning posts: three golden cones on a round base.
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.40, depth=0.34, location=(s * (L + 0.12), 0, 0.17))
        bpy.context.object.data.materials.append(MARBLE)
        for dx, dy in ((0.13, 0), (-0.09, 0.15), (-0.09, -0.15)):
            bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.13, radius2=0.03, depth=0.72, location=(s * (L + 0.12 + dx), dy, 0.68))
            bpy.context.object.data.materials.append(GOLD)
        # A statue on a pedestal, and the eggs that count the laps.
        x = s * 1.55
        block((x, 0, 0.50), (0.26, 0.26, 0.40), (0, 0, 0), MARBLE)
        block((x, 0, 0.88), (0.17, 0.12, 0.36), (0, 0, 0), GOLD)
        block((x, 0, 1.13), (0.13, 0.13, 0.13), (0, 0, 0), GOLD)
        block((x + s * 0.13, 0, 1.12), (0.05, 0.05, 0.34), (0, 0.5 * s, 0), GOLD)
        for dx in (-0.16, 0.16):
            block((s * 0.85 + dx, 0, 0.60), (0.07, 0.07, 0.60), (0, 0, 0), MARBLE)
        block((s * 0.85, 0, 0.92), (0.56, 0.12, 0.06), (0, 0, 0), MARBLE)
        for k in range(4):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.055, location=(s * 0.85 - 0.19 + k * 0.127, 0, 1.0))
            bpy.context.object.scale.z = 1.35
            bpy.context.object.data.materials.append(RED if k < 3 else GOLD)
    block((0, 0, 0.50), (0.46, 0.40, 0.40), (0, 0, 0), MARBLE)
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.21, radius2=0.12, depth=1.9, location=(0, 0, 1.62), rotation=(0, 0, math.pi / 4))
    bpy.context.object.data.materials.append(GRANITE)
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.125, radius2=0, depth=0.22, location=(0, 0, 2.68), rotation=(0, 0, math.pi / 4))
    bpy.context.object.data.materials.append(GOLD)
    SPINA = [o for o in scene.objects if o not in before]
    # The finish line, and the ruts of the wheels.
    LIME = material("lime", (0.85, 0.80, 0.70))
    for i in range(9):
        for j in range(2):
            if (i + j) % 2 == 0:
                block((0.09 + 0.18 * j - 0.18, -0.75 - i * 0.36, 0.03), (0.18, 0.36, 0.012), (0, 0, 0), LIME)
    RUT = material("rut", (0.60, 0.39, 0.20), (0.50, 0.31, 0.15), 2.0)
    for a, b in ((3.55, 1.45), (3.95, 1.95), (4.4, 2.5), (4.85, 3.05)):
        v = [ring(a + d, b + d, i / 128 * math.tau, 0.024) for d in (0, 0.07) for i in range(128)]
        mesh("rut", v, [(i, (i + 1) % 128, 128 + (i + 1) % 128, 128 + i) for i in range(128)], RUT)

# Hundreds of little people of boxes, who jump: [mesh, where its points rest, when each one jumps]
CROWD = []
if SHOW in ("naval", "race"):
    people = random.Random(5)
    looks = [material(f"cloth{i}", c) for i, c in enumerate([(0.62, 0.05, 0.04), (0.75, 0.68, 0.55), (0.10, 0.22, 0.42), (0.72, 0.42, 0.06), (0.12, 0.30, 0.14), (0.36, 0.10, 0.30)])]
    faces_ = [material(f"face{i}", c) for i, c in enumerate([(0.72, 0.42, 0.26), (0.45, 0.22, 0.12), (0.20, 0.09, 0.05)])]
    hairs = [material(f"hair{i}", c) for i, c in enumerate([(0.05, 0.025, 0.02), (0.30, 0.14, 0.05), (0.62, 0.42, 0.14)])]
    parts = {}
    def bit(mat, x, y, z, sx, sy, sz, turn, jump):
        pts, sides, when = parts.setdefault(mat.name, ([], [], []))
        i = len(pts)
        c, s = math.cos(turn), math.sin(turn)
        for dz in (0, sz):
            for dx, dy in ((-sx, -sy), (sx, -sy), (sx, sy), (-sx, sy)):
                pts.append((x + dx / 2 * c - dy / 2 * s, y + dx / 2 * s + dy / 2 * c, z + dz))
        sides += [tuple(i + k for k in f) for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))]
        when += [jump] * 8
    for s in range(2, STEPS):
        a, b = stand(s, 0.55)
        z = LOW + (HIGH - LOW) * s / (STEPS - 1)
        count = int(math.pi * (a + b) / 0.36)
        for i in range(count):
            t = (i + people.uniform(-0.25, 0.25)) / count * math.tau
            # The first two rows wait for those who are out; nobody on the stairs.
            if people.random() < 0.16 or abs(((t / math.tau * 12) % 1) - 0.5) < 0.05:
                continue
            x, y, _ = ring(a, b, t, 0)
            size = people.uniform(0.9, 1.12)
            jump = (people.random() * math.tau, people.choice((3, 4, 5)), people.choice((0.02, 0.05, 0.12)))
            bit(people.choice(looks), x, y, z, 0.20 * size, 0.15 * size, 0.27 * size, t, jump)
            bit(people.choice(faces_), x, y, z + 0.27 * size, 0.15 * size, 0.14 * size, 0.14 * size, t, jump)
            bit(people.choice(hairs), x, y, z + 0.40 * size, 0.165 * size, 0.155 * size, 0.05 * size, t, jump)
            if people.random() < 0.10:
                bit(RED, x + 0.12 * math.cos(t), y + 0.12 * math.sin(t), z + 0.52, 0.2, 0.02, 0.14, t, jump)
    for name, (pts, sides, when) in parts.items():
        CROWD.append((mesh("crowd", pts, sides, bpy.data.materials[name]).data, np.array(pts), np.array(when)))

# ---------------------------------------------------------------- trees in the wind, and vultures
rnd = random.Random(21)
PINE = material("pine", (0.10, 0.17, 0.045), (0.035, 0.075, 0.02), 2.6, bump=0.4)
CYPRESS = material("cypress", (0.055, 0.115, 0.04), (0.02, 0.05, 0.018), 3.4, bump=0.4)
BUSH = material("bush", (0.20, 0.17, 0.05), (0.10, 0.08, 0.025), 3.0, bump=0.4)
BARK = material("bark", (0.16, 0.085, 0.045), (0.08, 0.04, 0.02), 5.0)
SWAY = []    # (object, where it rests, its height on the tree, the tree's place)

def tuft(p, size, mat, foot, flat=1.0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=p)
    o = bpy.context.object
    for w in o.data.vertices:
        w.co *= rnd.uniform(0.84, 1.12)
    o.scale = (size * rnd.uniform(0.9, 1.15), size * rnd.uniform(0.9, 1.15), size * flat)
    o.rotation_euler.z = rnd.uniform(0, 6)
    o.data.materials.append(mat)
    SWAY.append((o, Vector(p), p[2], foot))

def trunk(foot, height, thick):
    n = 4
    for i in range(n):
        z = height * (i + 0.5) / n
        bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=thick * (1 - 0.15 * i), radius2=thick * (0.85 - 0.15 * i), depth=height / n * 1.12, location=(foot[0], foot[1], z))
        o = bpy.context.object
        o.data.materials.append(BARK)
        SWAY.append((o, o.location.copy(), z, foot))

def pine(x, y, s):
    """The umbrella pine of Rome: a bare trunk and a flat crown."""
    trunk((x, y), 2.7 * s, 0.13 * s)
    for i in range(7):
        t = i / 6 * math.tau
        r = 0 if i == 6 else 0.82 * s
        tuft((x + math.cos(t) * r, y + math.sin(t) * r, (3.0 if i < 6 else 3.35) * s + rnd.uniform(-0.1, 0.1)), 0.72 * s, PINE, (x, y), 0.5)

def cypress(x, y, s):
    trunk((x, y), 0.5 * s, 0.12 * s)
    for i in range(6):
        f = i / 5
        tuft((x, y, (0.65 + 3.3 * f) * s), (0.56 * math.sin(math.pi * (0.24 + 0.70 * f)) + 0.05) * s, CYPRESS, (x, y), 1.35)

# All around, except before the gate, where they would stand over whoever walks in.
for i in range(46):
    t = 0.62 + (math.tau - 1.24) * (i + rnd.uniform(-0.3, 0.3)) / 45
    out = rnd.uniform(1.6, 5.4)
    x, y, _ = ring(A + out * 1.25, B + out, t, 0)
    (cypress if rnd.random() < 0.45 else pine)(x, y, rnd.uniform(0.75, 1.15))
for i in range(40):
    t = 0.5 + (math.tau - 1.0) * rnd.random()
    out = rnd.uniform(1.0, 7.0)
    x, y, _ = ring(A + out * 1.3, B + out, t, 0)
    tuft((x, y, 0.1), rnd.uniform(0.16, 0.34), BUSH, (x, y), 0.8)

# One mesh for each material, bent point by point: hundreds of loose pieces would take longer to hand
# to the renderer than the picture itself.
bpy.context.view_layer.update()
WOODS = []    # (mesh, where its points rest, the foot of the tree of each point)
for mat in (PINE, CYPRESS, BUSH, BARK):
    points, sides, feet = [], [], []
    for o, _, _, foot in SWAY:
        if o.data.materials[0] != mat:
            continue
        i = len(points)
        points += [tuple(o.matrix_world @ w.co) for w in o.data.vertices]
        sides += [tuple(i + k for k in p.vertices) for p in o.data.polygons]
        feet += [foot] * len(o.data.vertices)
    joined = mesh(mat.name + "s", points, sides, mat)
    WOODS.append((joined.data, np.array(points), np.array(feet)))
for o, *_ in SWAY:
    bpy.data.objects.remove(o)

FEATHER = material("feather", (0.035, 0.024, 0.022), rough=0.7)
QUILL = material("quill", (0.10, 0.075, 0.065), rough=0.7)
SKIN = material("skin", (0.55, 0.16, 0.12), rough=0.6)
BEAK = material("beak", (0.75, 0.62, 0.42), rough=0.4)

def part(parent, verts, faces, mat):
    o = mesh("bird", verts, faces, mat)
    o.parent = parent
    return o

def slab(parent, outline, mat, z=0.0, thick=0.035):
    n = len(outline)
    v = [(x, y, z + d) for d in (0, thick) for x, y in outline]
    part(parent, v, [tuple(range(n))[::-1], tuple(range(n, 2 * n)), *[(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]], mat)

def empty(parent=None, at=(0, 0, 0)):
    o = bpy.data.objects.new("joint", None)
    scene.collection.objects.link(o)
    o.parent, o.location = parent, at
    return o

def vulture():
    """Heads along +Y, wings along X; about 2.4 from tip to tip."""
    body = empty()
    for at, size, mat in (((0, 0, 0), (0.15, 0.36, 0.13), FEATHER), ((0, 0.36, 0.03), (0.09, 0.09, 0.08), QUILL), ((0, 0.47, 0.04), (0.055, 0.08, 0.055), SKIN), ((0, 0.57, 0.02), (0.025, 0.06, 0.03), BEAK)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=at)
        o = bpy.context.object
        o.scale, o.parent = size, body
        o.data.materials.append(mat)
    slab(body, [(-0.09, -0.28), (0.09, -0.28), (0.19, -0.62), (0, -0.68), (-0.19, -0.62)], FEATHER)
    wings = []
    for side in (-1, 1):
        inner = empty(body, (side * 0.09, 0.08, 0.05))
        slab(inner, [(0, 0.16), (side * 0.52, 0.24), (side * 0.52, -0.24), (0, -0.26)], FEATHER)
        slab(inner, [(side * 0.02, -0.18), (side * 0.52, -0.16), (side * 0.52, -0.30), (side * 0.02, -0.33)], QUILL, -0.01, 0.02)
        outer = empty(inner, (side * 0.52, 0, 0))
        slab(outer, [(0, 0.24), (side * 0.3, 0.18), (side * 0.32, -0.1), (0, -0.24)], FEATHER)
        for k in range(5):
            x0, y0 = side * (0.30 - 0.035 * k), 0.15 - 0.075 * k
            slab(outer, [(x0, y0), (x0 + side * (0.36 - 0.05 * k), y0 - 0.03 - 0.05 * k), (x0 + side * (0.34 - 0.05 * k), y0 - 0.09 - 0.05 * k), (x0, y0 - 0.07)], QUILL)
        wings.append((side, inner, outer))
    return body, wings

def flap(bird, phase, strength=1.0):
    """phase: 0 to 1, one beat of the wings."""
    _, wings = bird
    up = 0.12 + 0.5 * strength * math.sin(phase * math.tau)
    tip = 0.10 + 0.55 * strength * math.sin(phase * math.tau - 1.0)
    for side, inner, outer in wings:
        inner.rotation_euler.y, outer.rotation_euler.y = -side * up, -side * tip

BIRDS = [] if MODE in ("top", "video", "vulture") or (SHOW and SHOW != "pixel" and not MODE.endswith("flight")) else [(vulture(), 3.6 + i * 1.15, 7.0 + (i * 1.7) % 3.4, i * 2.1, 1.0 + (i % 3) * 0.16) for i in range(6)]

def alive(t):
    """Everything that moves, at a time in seconds; the wind repeats every LOOP pictures."""
    w = math.tau * FPS / LOOP
    for me, rest, foot in WOODS:
        z = np.maximum(0, rest[:, 2])
        # A gust goes from the left to the right.
        ph = -foot[:, 0] * 0.32 - foot[:, 1] * 0.12
        push = 0.55 + 0.45 * np.sin(w * t + ph)
        shiver = 0.16 * np.sin(w * 5 * t + ph * 3 + z) + 0.10 * np.sin(w * 7 * t + ph * 5 + z * 2 + rest[:, 1])
        bend = (z / 3.2) ** 1.5 * (0.42 * push + shiver * (0.4 + push * 0.6))
        now = rest + np.stack([bend, 0.25 * bend * np.sin(ph), -np.abs(bend) * 0.12], axis=1)
        me.vertices.foreach_set("co", now.ravel())
        me.update()
    for me, rest, when in CROWD:
        now = rest.copy()
        now[:, 2] += np.maximum(0, np.sin(w * when[:, 1] * t + when[:, 0])) * when[:, 2]
        me.vertices.foreach_set("co", now.ravel())
        me.update()
    if WATER:
        for z, fourth, radius in TURN:
            z.default_value, fourth.default_value = math.cos(w * t) * radius, math.sin(w * t) * radius
    for i, (o, x, y) in enumerate(FLAGS):
        a = 0.28 * math.sin(w * 6 * t - i * 1.3) + 0.12 * math.sin(w * 9 * t - i)
        o.location.x, o.location.y = x + 0.24 * math.cos(a), y + 0.24 * math.sin(a)
        o.rotation_euler.z = a
    for i, (bird, radius, height, start, speed) in enumerate(BIRDS):
        a = start + t * speed * 0.62
        bird[0].location = (math.cos(a) * radius * 1.5, math.sin(a) * radius, height + 0.35 * math.sin(a * 2 + i))
        bird[0].rotation_euler = (0, -0.42, a)
        # A few beats, then a glide.
        go = (t * 1.5 + i * 0.37) % 3
        flap(bird, go % 1, 1.0 if go < 2 else 0.12)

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
# The other two draws are seen from closer: [angle, distance, looking at].
CLOSE = (48, 13.6, (0, 0.15, 0.35))
def pose(k):
    s = k * k * (3 - 2 * k)
    # Up first, then over: an arc from the front to above.
    end, near, look = CLOSE if SHOW else (63, 28.6, (0, 0.35, 0.6))
    ang = math.radians(4.5 + (end - 4.5) * s)
    dist = 30.5 + (near - 30.5) * s - (1.0 if SHOW else 5.0) * math.sin(math.pi * s)
    at = Vector((0, look[1] * s, 3.4 + (look[2] - 3.4) * s))
    if SHOW:
        # What is far from the middle goes out of focus, as in a model.
        cam.data.dof.use_dof = True
        cam.data.dof.focus_distance, cam.data.dof.aperture_fstop = dist, 0.11
    if WATER:
        WATER.location.z = -0.2 + (SEA + 0.2) * min(1, max(0, (s - 0.35) / 0.5))
    pos = at + Vector((0, -math.cos(ang) * dist, math.sin(ang) * dist))
    cam.location = pos
    cam.rotation_euler = (at - pos).to_track_quat("-Z", "Y").to_euler()

r = scene.render
r.engine = "CYCLES"  # with persistent data only what moved is sent again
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
scene.cycles.denoising_use_gpu = True
scene.cycles.max_bounces = 5
r.use_persistent_data = True
r.resolution_x, r.resolution_y, r.resolution_percentage = 1920, 1080, SCALE
r.fps = FPS
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Punchy"
scene.view_settings.exposure = 0.3

def shot(k, name, t=0.0):
    pose(k)
    alive(t)
    r.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)

def on_scene(p):
    q = world_to_camera_view(scene, cam, Vector(p))
    return [round(q.x * 1600, 1), round((1 - q.y) * 900, 1)]

os.makedirs(OUT, exist_ok=True)
# When the flight ends: the loop from above goes on from the same wind.
END = 40.0
if MODE == "video":
    # The pictures are finished: joined as they are, without the colours being worked out again.
    scene.view_settings.view_transform, scene.view_settings.look, scene.view_settings.exposure = "Standard", "None", 0
    # The fourth argument says which, for the other two draws.
    letter, count, name = {
        "pixel": ("p", BEFORE, "pixel"),
        "naval-flight": ("nf", FRAMES, "naval-flight"), "naval-loop": ("nl", LOOP, "naval"),
        "race-flight": ("rf", FRAMES, "race-flight"), "race-loop": ("rl", LOOP, "race"),
    }.get(args[4] if len(args) > 4 else "", ("f", BEFORE + FRAMES, "flight") if SCALE != 1 else ("t", LOOP, "top"))
    r.resolution_percentage = 100
    strip = scene.sequence_editor_create().strips.new_image(name, os.path.join(OUT, letter + "000.png"), 1, 1)
    for i in range(1, count):
        strip.elements.append(f"{letter}{i:03d}.png")
    strip.frame_final_duration = count
    scene.frame_start, scene.frame_end = 1, count
    r.use_sequencer = True
    if hasattr(r.image_settings, "media_type"):
        r.image_settings.media_type = "VIDEO"
    r.image_settings.file_format = "FFMPEG"
    r.ffmpeg.format, r.ffmpeg.codec = "WEBM", "WEBM"
    r.ffmpeg.constant_rate_factor, r.ffmpeg.ffmpeg_preset, r.ffmpeg.audio_codec = "MEDIUM", "GOOD", "NONE"
    r.filepath = os.path.join(OUT, name + ".webm")
    r.use_file_extension = False
    bpy.ops.render.render(animation=True)
elif MODE == "stills":
    pose(0)
    bpy.context.view_layer.update()
    places = {"gate": on_scene((0, front, 0)), "gateTop": on_scene((0, front, 1.77))}
    shot(0, "front.png", END - (BEFORE + FRAMES) / FPS)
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
    # From above, the scene has vultures of its own, that fly over the fighters.
    for bird, *_ in BIRDS:
        for o in bird[0].children_recursive:
            o.hide_render = True
    shot(1, "top.png", END)
elif MODE == "vulture":
    # Seen from above, flying up the picture, over nothing.
    for o in list(scene.objects):
        if o.type == "MESH":
            o.hide_render = True
    bird = vulture()
    r.film_transparent = True
    r.image_settings.color_mode = "RGBA"
    r.resolution_x = r.resolution_y = 192
    cam.data.type, cam.data.ortho_scale = "ORTHO", 2.7
    cam.location, cam.rotation_euler = (0, -4, 12), (math.radians(18), 0, 0)
    cam.location.y = -math.tan(math.radians(18)) * 12
    for i in range(8):
        flap(bird, i / 8)
        r.filepath = os.path.join(OUT, f"v{i}.png")
        bpy.ops.render.render(write_still=True)
elif MODE == "pixel":
    for i in range(SHARE, BEFORE, OF):
        shot(0, f"p{i:03d}.png", END + (i - BEFORE - FRAMES) / FPS)
elif SHOW and MODE.endswith("flight"):
    for i in range(SHARE, FRAMES, OF):
        shot((i + 1) / FRAMES, f"{SHOW[0]}f{i:03d}.png", END + (i - FRAMES) / FPS)
elif SHOW and MODE.endswith("loop"):
    for i in range(SHARE, LOOP, OF):
        shot(1, f"{SHOW[0]}l{i:03d}.png", END + i / FPS)
elif SHOW and MODE.endswith("still"):
    pose(1)
    bpy.context.view_layer.update()
    # What the program's own sums (components/arena-camera.ts) are checked against.
    json.dump([[*p, *on_scene(p)] for p in ((0, 0, 0), (5, 0, 0), (-3, 3, 0.5), (2, -3, 1), (0, 5.5, 2))], open(os.path.join(OUT, "camera.json"), "w"))
    shot(1, SHOW + ".png", END)
elif MODE == "race-spina":
    r.film_transparent = True
    r.image_settings.color_mode = "RGBA"
    for o in scene.objects:
        if o.type == "MESH" and o not in SPINA:
            o.visible_camera = False
    shot(1, "spina.png", END)
elif MODE == "top":
    for i in range(SHARE, LOOP, OF):
        shot(1, f"t{i:03d}.png", END + i / FPS)
else:
    for i in range(SHARE, BEFORE + FRAMES, OF):
        shot(max(0, i - BEFORE + 1) / FRAMES, f"f{i:03d}.png", END + (i - BEFORE - FRAMES) / FPS)
