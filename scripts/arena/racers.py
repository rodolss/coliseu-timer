"""
The ships and the chariots of the other two draws: blocky 3D models with pixel-art textures, one for
each of the eight of fighters.py, who go aboard. Seen from the camera of coliseu.py, with the same
sun, each one with its shadow.

  blender -b --factory-startup -P scripts/arena/racers.py -- <folder> ship|chariot [n/of]

Writes s000.png or c000.png...: 24 headings (15 degrees apart, from facing the camera, turning to the
left of the picture's far side) by 3 steps of the oars or of the gallop; the eight one below the other.
scripts/arena/pack.mjs joins them.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import fighters
from fighters import CAST, DARK, GOLD, STEEL, WOOD, box, joint, pose, scene

args = sys.argv[sys.argv.index("--") + 1 :]
OUT, WHAT = args[0], args[1]
SHARE, OF = map(int, args[2].split("/")) if len(args) > 2 else (0, 1)
CELL = 160  # pixels
UNITS = 80  # model units in a cell
TILT = math.radians(48)  # coliseu.py, CLOSE
HEADINGS, STEPS = 24, 3
d = math.radians

# The colours of each one: main, second, and the emblem's.
COLORS = [("#e8772a", "#f2f2ee", "#2f6db3"), ("#7a5a3a", "#efe2c0", "#2f9cff"), ("#1f8a80", "#23303c", "#f0c040"), ("#7a4ad0", "#dfe2ea", "#2c2836"), ("#3f8a4e", "#dfe8d0", "#e0a82e"), ("#6a7280", "#c2521f", "#e0a82e"), ("#2a5a78", "#5ab0c8", "#c03e22"), ("#c02a30", "#f2d9a0", "#e0a82e")]


def emblem(n, w, h, color, face):
    """A sign for each one, in the middle of a sail or of a chariot's front."""
    x, y = w // 2, h // 2
    signs = [
        [(-1, -4, 2, 8), (-4, -1, 8, 2), (-2, -2, 4, 4)],  # star
        [(-1, -5, 2, 8), (-3, 2, 6, 1), (-1, 3, 2, 2)],  # blade
        [(-4, 2, 8, 2), (-2, -1, 4, 3), (-1, -4, 2, 3)],  # hat
        [(1, -5, 2, 4), (-2, -2, 4, 2), (-3, 0, 2, 5)],  # bolt
        [(-1, -5, 2, 10), (-4, -2, 3, 3), (1, -3, 3, 3)],  # leaf
        [(-4, -4, 8, 4), (-1, 0, 2, 5)],  # hammer
        [(-4, -3, 3, 2), (1, -3, 3, 2), (-3, -1, 6, 3), (-1, 2, 2, 3)],  # dragon
        [(-4, -4, 8, 2), (-3, -2, 6, 3), (-1, 1, 2, 3)],  # shield
    ][n]
    return [(face, x + a, y + b, c, e, color) for a, b, c, e in signs]


def rider(n, parent, at, scale):
    f = CAST[n]((0, 0, 0))
    f.base.parent = parent
    f.base.location = at
    f.base.scale = (scale,) * 3
    return f


class Ship:
    """A small galley heading along -Y, from the water up; 60 long."""

    def __init__(self, n, at):
        main, second, sign = COLORS[n]
        self.n = n
        self.base = joint(None, at)
        self.turn = joint(self.base, (0, 0, 0))
        t = self.turn
        hull, plank = "#6e4022", "#9a6434"
        for y, w, long in ((0, 14, 26), (-16, 11, 8), (-22, 7, 6), (16, 12, 8), (22, 8, 6)):
            box(t, (0, y, 3), (w, long, 6), hull, [("sides", 0, 3, 80, 2, plank), ("sides", 0, 8, 80, 1, DARK)], rough=0.1)
            box(t, (0, y, 6.6), (w + 1.4, long, 1.6), main, [("sides", 0, 1, 80, 1, GOLD)])
            box(t, (0, y, 6.9), (w - 1.6, long, 1.6), "#b98450", [("top", 0, k, 60, 1, "#8a5a30") for k in range(0, 60, 4)])
        # The ram, the bow's post, and the stern that curls over.
        box(t, (0, -27, 1.6), (3, 9, 2.4), "#d09a3a")
        box(t, (0, -31.5, 1.6), (1.6, 3, 1.4), "#f0c866")
        box(t, (0, -25.4, 9), (2.6, 2.6, 10), hull, rot=(24, 0, 0))
        box(t, (0, -28.4, 15), (3.4, 3.8, 3.4), GOLD)
        for y, z, a in ((25.4, 9, -24), (28, 15, -10), (28, 20.4, 18), (25.4, 24.4, 52)):
            box(t, (0, y, z), (2.6, 2.4, 7), main if z > 12 else hull, [("sides", 0, 0, 40, 1, GOLD)], rot=(a, 0, 0))
        for s in (-1, 1):
            for i in range(4):
                y = -9 + i * 6
                box(t, (s * 7.9, y, 6.2), (0.9, 4, 4), second if i % 2 else main, [("sides", 2, 2, 4, 4, GOLD)])
        # Mast, yard, and a sail full of wind.
        box(t, (0, 1, 24), (1.7, 1.7, 36), WOOD)
        box(t, (0, 0, 39), (27, 1.5, 1.5), WOOD)
        stripes = [("sides", x, 0, 6, 60, second) for x in range(0, 60, 12)]
        for z, h, y in ((35.4, 6, -1.2), (29.6, 6, -2.6), (23.8, 6, -2.6), (18.6, 5, -1.4)):
            box(t, (0, y, z), (25, 0.9, h), main, stripes)
        for face, y in (("front", -3.3), ("back", -1.9)):
            box(t, (0, y, 27), (9, 0.5, 9), second, emblem(n, 18, 18, sign, face))
        box(t, (0, 4, 43.6), (0.5, 7, 3), sign)
        self.oars = []
        for s in (-1, 1):
            for i in range(5):
                oar = joint(t, (s * 6.6, -11 + i * 5.6, 5))
                box(oar, (s * 6.4, 0, 0), (13, 0.7, 0.7), "#d8a866")
                box(oar, (s * 13.4, 0, 0), (3.6, 0.7, 1.9), "#f0d8a8")
                self.oars.append((s, oar))
        self.crew = rider(n, t, (0, 14, 7.6), 0.78)

    def step(self, i, yaw):
        self.turn.rotation_euler = (0, 0, d(yaw))
        a = i / STEPS * math.tau
        for s, oar in self.oars:
            oar.rotation_euler = (0, d(s * (17 - 11 * max(0, math.sin(a)))), d(s * 24 * math.cos(a)))
        pose(self.crew, yaw=0, arm_r=-95 + 10 * math.sin(a), arm_l=-10, leg_r=-10, leg_l=12, cape=30 + 8 * math.sin(a), lift=0)


class Chariot:
    """Two horses and a two-wheeled cart, heading along -Y."""

    def __init__(self, n, at):
        main, second, sign = COLORS[n]
        self.base = joint(None, at)
        self.turn = joint(self.base, (0, 0, 0))
        t = self.turn
        coats = [("#8a5230", "#3a2016"), ("#e6ddd0", "#b8a890"), ("#3a2c2a", "#181214"), ("#b07a42", "#f0dcae")]
        self.horses = []
        for k, x in enumerate((-5.4, 5.4)):
            coat, mane = coats[(n * 2 + k + n // 4) % 4]
            h = joint(t, (x, -16, 0))
            body = joint(h, (0, 0, 12))
            box(body, (0, 0, 0), (6, 17, 7), coat, rough=0.08)
            box(body, (0, 1, 3.7), (6.6, 6, 0.8), main, [("top", 0, 0, 40, 1, GOLD), ("top", 0, 11, 40, 1, GOLD)])
            box(body, (0, -5.6, 0), (6.8, 1.6, 7.6), main)
            box(body, (0, -9, 5.4), (3.8, 5, 9), coat, rot=(32, 0, 0), rough=0.08)
            box(body, (0, -6.6, 7.4), (1.6, 3.4, 9), mane, rot=(32, 0, 0))
            box(body, (0, -13.4, 9.4), (4, 7.6, 4.4), coat, [("left", 9, 3, 2, 2, "#181020"), ("right", 4, 3, 2, 2, "#181020"), ("front", 1, 4, 2, 2, "#3a2016"), ("front", 5, 4, 2, 2, "#3a2016")], rough=0.08)
            box(body, (0, -12.2, 11.9), (4.4, 1, 1), main)
            box(body, (0, -10.6, 13.6), (1.6, 2, 4), sign, rough=0.2)
            for s in (-1, 1):
                box(body, (s * 1.4, -10.2, 12.4), (1, 1, 2), coat)
            tail = joint(body, (0, 8.6, 2.6))
            box(tail, (0, 3.4, -1), (1.8, 7.4, 2.4), mane, rot=(-24, 0, 0), rough=0.15)
            legs = []
            for lx, ly, phase in ((-1.9, -6.6, 0), (1.9, -6.6, 0.16), (-1.9, 6.6, 0.5), (1.9, 6.6, 0.66)):
                leg = joint(body, (lx, ly, -2.6))
                box(leg, (0, 0, -3.6), (2, 2.4, 7.4), coat, [("sides", 0, 9, 20, 3, mane)])
                box(leg, (0, -0.2, -8), (2.4, 2.8, 1.8), DARK)
                legs.append((leg, phase))
            self.horses.append((body, tail, legs, k * 0.3))
        box(t, (0, -7, 9), (1.4, 26, 1.4), WOOD)
        box(t, (0, -18, 13), (13, 1.4, 1.4), GOLD)
        # The cart: a floor, a rounded front and two sides, lower at the back.
        cart = joint(t, (0, 11, 0))
        box(cart, (0, 0, 6.4), (13, 13, 1.6), WOOD)
        front = [("sides", 0, 0, 40, 2, GOLD), ("sides", 0, 20, 40, 1, GOLD)]
        box(cart, (0, -6.6, 12.4), (9.6, 1.4, 11), main, [*front, *emblem(n, 19, 22, sign, "front")])
        for s in (-1, 1):
            box(cart, (s * 5.7, -4.8, 12), (1.4, 5, 10), main, front, rot=(0, 0, s * 30))
            box(cart, (s * 6.6, 0.4, 10.6), (1.3, 7.4, 7.4), second, [("sides", 0, 0, 40, 2, GOLD)])
            box(cart, (s * 6.6, 4.8, 8.8), (1.3, 3, 4), second, [("sides", 0, 0, 40, 1, GOLD)])
        box(cart, (0, 0, 5.4), (20, 1.4, 1.4), STEEL)
        self.wheels = []
        for s in (-1, 1):
            wheel = joint(cart, (s * 9.2, 0, 5.6))
            for i in range(8):
                spoke = joint(wheel, (0, 0, 0))
                spoke.rotation_euler = (d(45 * i), 0, 0)
                box(spoke, (0, 0, 5), (1.8, 4.6, 1.6), WOOD if i % 2 else "#8f5a30", [("top", 0, 0, 20, 20, "#c8a060")])
                if i % 2 == 0:
                    box(spoke, (0, 0, 2.4), (1, 1, 4.4), GOLD)
            box(wheel, (s * 0.6, 0, 0), (2, 2.4, 2.4), GOLD)
            self.wheels.append(wheel)
        for x in (-4.6, 4.6):
            box(t, (x * 0.6, -11, 18.6), (0.5, 27, 0.5), "#3a2416", rot=(-4, 0, x * 1.4))
        self.crew = rider(n, cart, (0, 1, 7.2), 0.92)

    def step(self, i, yaw):
        self.turn.rotation_euler = (0, 0, d(yaw))
        for body, tail, legs, late in self.horses:
            a = (i / STEPS + late) * math.tau
            body.location.z = 12 + 1.3 * math.sin(a)
            body.rotation_euler.x = d(5 * math.cos(a))
            tail.rotation_euler.x = d(14 * math.sin(a))
            for leg, phase in legs:
                leg.rotation_euler.x = d(46 * math.sin(a + phase * math.tau))
        for wheel in self.wheels:
            wheel.rotation_euler.x = d(45 / STEPS * i)
        s = math.sin(i / STEPS * math.tau)
        pose(self.crew, yaw=0, lean=12, arm_r=-82 + 8 * s, arm_l=-78 - 8 * s, spread=-4, leg_r=-8, leg_l=10, cape=52 + 10 * s, lift=0.4 * s)


view = Vector((0, -math.cos(TILT), math.sin(TILT)))
up = Vector((0, math.sin(TILT), math.cos(TILT)))
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.type = "ORTHO"
cam.data.clip_end = 4000
scene.collection.objects.link(cam)
cam.rotation_euler = (math.pi / 2 - TILT, 0, 0)
scene.camera = cam
# The suns of coliseu.py.
for turn, energy, tint, angle in (((34, 0, -32), 5.2, (1.0, 0.86, 0.68), 3), ((40, 0, 40), 1.4, (1.0, 0.62, 0.46), 25)):
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.color, sun.data.angle = energy, tint, d(angle)
    sun.rotation_euler = [d(a) for a in turn]
    scene.collection.objects.link(sun)
world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.95, 0.82, 0.78, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.6

r = scene.render
r.engine = "CYCLES"
bpy.ops.preferences.addon_enable(module="cycles")
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for device in prefs.devices:
    device.use = device.type == "OPTIX"
scene.cycles.device = "GPU"
scene.cycles.samples = 48
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 3
r.use_persistent_data = True
r.film_transparent = True
r.filter_size = 0.6
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGBA"
r.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"

# On the ground, as far from each other as makes one cell on the picture. The middle of each is a
# little under the middle of its cell, and to its left: masts go up, shadows to the right.
apart = UNITS / math.sin(TILT)
cast = [(Ship if WHAT == "ship" else Chariot)(n, (0, -n * apart, 0)) for n in range(len(CAST))]
bpy.ops.mesh.primitive_plane_add(size=6000, location=(0, 0, 0))
bpy.context.object.is_shadow_catcher = True
r.resolution_x, r.resolution_y = CELL, CELL * len(cast)
cam.data.ortho_scale = UNITS * len(cast)
cam.location = Vector((UNITS * 0.06, -(len(cast) - 1) / 2 * apart, 0)) + up * (UNITS * 0.1) + view * 1500
for i in range(SHARE, HEADINGS * STEPS, OF):
    for one in cast:
        one.step(i % STEPS, i // STEPS * 360 / HEADINGS)
    r.filepath = f"{OUT}/{WHAT[0]}{i:03d}.png"
    bpy.ops.render.render(write_still=True)
print("DONE", WHAT)
