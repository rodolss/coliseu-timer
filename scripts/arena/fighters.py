"""
The fighters of the draw: one blocky 3D model, eight pixel-art skins (four women, four men), original
characters that only recall well-known kinds of worlds: stars, magic schools, elves and dwarves, Rome.

  blender -b -P scripts/arena/fighters.py -- <folder>

Writes f00.png... (one per frame, the eight one below the other) and items.png (their weapons).
scripts/arena/pack.mjs then joins them in one picture for the program.
"""
import math
import random
import sys

import bpy
from mathutils import Vector

OUT = sys.argv[sys.argv.index("--") + 1]
CELL = 176  # pixels
UNITS = 40  # model units in a cell; the body is 24 tall
TEXELS = 2  # skin pixels for each unit
TILT = math.radians(30)  # how much from above they are seen

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def rgb(h):
    return tuple(int(h[i : i + 2], 16) / 255 for i in (1, 3, 5))


def linear(c):
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


FACES = {  # corners, from the upper left as one looks at the face, clockwise
    "front": [(-1, -1, 1), (1, -1, 1), (1, -1, -1), (-1, -1, -1)],
    "back": [(1, 1, 1), (-1, 1, 1), (-1, 1, -1), (1, 1, -1)],
    "right": [(-1, 1, 1), (-1, -1, 1), (-1, -1, -1), (-1, 1, -1)],
    "left": [(1, -1, 1), (1, 1, 1), (1, 1, -1), (1, -1, -1)],
    "top": [(-1, 1, 1), (1, 1, 1), (1, -1, 1), (-1, -1, 1)],
    "bottom": [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1)],
}
seq = 0


def box(parent, center, size, color, paint=(), glow=0.0, rot=None, rough=0.06):
    """A box with a pixel texture. paint: (face, x, y, w, h, color), in skin pixels from the upper left."""
    global seq
    seq += 1
    rnd = random.Random(seq)
    sx, sy, sz = size
    dims = {"front": (sx, sz), "back": (sx, sz), "right": (sy, sz), "left": (sy, sz), "top": (sx, sy), "bottom": (sx, sy)}
    px = {f: (max(1, round(w * TEXELS)), max(1, round(h * TEXELS))) for f, (w, h) in dims.items()}
    width, height = max(w for w, _ in px.values()), sum(h for _, h in px.values())
    img = bpy.data.images.new(f"t{seq}", width, height)
    data = [0.0] * (width * height * 4)
    verts, faces, uvs = [], [], []
    top = 0
    for name, corners in FACES.items():
        w, h = px[name]
        grid = [[rgb(color) for _ in range(w)] for _ in range(h)]
        for f, x, y, pw, ph, c in paint:
            if f != name and not (f == "sides" and name in ("front", "back", "left", "right")):
                continue
            for j in range(max(0, y), min(h, y + ph)):
                for i in range(max(0, x), min(w, x + pw)):
                    grid[j][i] = rgb(c)
        for j in range(h):
            for i in range(w):
                shade = 1 + rnd.choice((-1, 0, 0, 1)) * rough
                if not glow and h > 3 and j == h - 1:
                    shade -= 0.14
                at = ((height - 1 - (top + j)) * width + i) * 4
                data[at : at + 4] = [min(1, v * shade) for v in grid[j][i]] + [1]
        base = len(verts)
        verts += [tuple(c * s / 2 for c, s in zip(k, size)) for k in corners]
        faces.append((base, base + 1, base + 2, base + 3))
        u, v0, v1 = w / width, 1 - top / height, 1 - (top + h) / height
        uvs += [(0, v0), (u, v0), (u, v1), (0, v1)]
        top += h
    img.pixels = data
    mesh = bpy.data.meshes.new(f"m{seq}")
    mesh.from_pydata(verts, [], faces)
    layer = mesh.uv_layers.new()
    for i, uv in enumerate(uvs):
        layer.data[i].uv = uv
    mat = bpy.data.materials.new(f"m{seq}")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Closest"
    shader = nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = 0.85
    shader.inputs["Specular IOR Level"].default_value = 0.1
    links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    if glow:
        links.new(tex.outputs["Color"], shader.inputs["Emission Color"])
        shader.inputs["Emission Strength"].default_value = glow
    mesh.materials.append(mat)
    ob = bpy.data.objects.new(f"b{seq}", mesh)
    scene.collection.objects.link(ob)
    ob.parent = parent
    ob.location = center
    if rot:
        ob.rotation_euler = [math.radians(a) for a in rot]
    return ob


def joint(parent, at):
    ob = bpy.data.objects.new("j", None)
    scene.collection.objects.link(ob)
    ob.parent = parent
    ob.location = at
    return ob


GOLD, STEEL, WOOD, DARK = "#e0a82e", "#a8b4c4", "#7a4a26", "#2a2430"


class Fighter:
    """The standard body. Faces -Y; its right hand is on -X. 24 units tall."""

    def __init__(self, at, skin, hair, top, legs, boots, eyes, woman, sleeves=None, belt=None):
        self.woman = woman
        self.base = joint(None, at)
        self.turn = joint(self.base, (0, 0, 0))
        self.pivot = joint(self.turn, (0, 0, 11))  # flips turn around the waist
        self.body = joint(self.pivot, (0, 0, -11))
        self.torso = joint(self.body, (0, 0, 6.5))
        self.head = joint(self.torso, (0, 0, 8))
        self.arm_r = joint(self.torso, (-5.4 if not woman else -5, 0, 7))
        self.arm_l = joint(self.torso, (5.4 if not woman else 5, 0, 7))
        self.leg_r = joint(self.body, (-2.05, 0, 6.5))
        self.leg_l = joint(self.body, (2.05, 0, 6.5))
        w = 7 if woman else 8
        belt = belt or DARK
        box(self.torso, (0, 0, 4), (w, 4.6, 8), top, [("sides", 0, 12, 20, 2, belt), ("front", w - 1, 12, 2, 2, GOLD)])
        lip = "#c2485a" if woman else "#9a5a44"
        lash = [("front", 3, 7, 5, 1, DARK), ("front", 12, 7, 5, 1, DARK), ("front", 2, 8, 1, 1, DARK), ("front", 17, 8, 1, 1, DARK)] if woman else [("front", 3, 6, 5, 1, hair), ("front", 12, 6, 5, 1, hair)]
        blush = [("front", 2, 13, 2, 1, "#e08a7a"), ("front", 16, 13, 2, 1, "#e08a7a")] if woman else []
        box(self.head, (0, 0, 5), (10, 9, 10), skin, [
            ("front", 4, 8, 4, 4, "#ffffff"), ("front", 12, 8, 4, 4, "#ffffff"),
            ("front", 5, 8, 2, 4, eyes), ("front", 13, 8, 2, 4, eyes),
            ("front", 5, 9, 2, 2, "#181020"), ("front", 13, 9, 2, 2, "#181020"),
            ("front", 8, 15, 4, 1, lip), *lash, *blush])
        for arm, side in ((self.arm_r, -1), (self.arm_l, 1)):
            box(arm, (0, 0, -3), (3, 3.2, 8), sleeves or top, [("sides", 0, 12, 8, 4, skin)])
        for leg in (self.leg_r, self.leg_l):
            box(leg, (0, 0, -3.25), (3.8, 4.2, 6.5), legs, [("sides", 0, 8, 12, 5, boots)])
            box(leg, (0, -0.6, -5.8), (4, 5.2, 1.6), boots)
        self.hand = joint(self.arm_r, (0, 0, -6.2))
        self.other = joint(self.arm_l, (0, 0, -6.2))

    def hair(self, color, long=0, fringe=True):
        h = self.head
        box(h, (0, 0.4, 10.2), (11, 10.4, 1.8), color, rough=0.12)
        box(h, (0, 4.9, 6.2 - long / 2), (11, 1.6, 8 + long), color, rough=0.12)
        for s in (-1, 1):
            box(h, (s * 5.2, 1.4, 6.8 - long * 0.3), (1.2, 7, 6 + long * 0.6), color, rough=0.12)
        if fringe:
            box(h, (-1.6, -4.7, 8.9), (7.6, 1.1, 2.2), color, rough=0.12)
            box(h, (3.6, -4.7, 8.5), (3, 1.1, 3), color, rough=0.12)

    def cape(self, color, lining, length=12, width=9.5):
        c = joint(self.torso, (0, 2.6, 7.6))
        box(c, (0, 0.5, -length / 2), (width, 0.9, length), color, [("front", 0, 0, 30, 40, lining)])
        self.cloth = c

    cloth = None

    def robe(self, color, trim, length=5.5):
        w = 8.4 if not self.woman else 7.8
        for s in (-1, 1):
            box(self.leg_r if s < 0 else self.leg_l, (0, 0, -length / 2 + 0.4), (w / 2 + 0.3, 5.4, length), color, [("sides", 0, round(length * 2) - 2, 20, 1, trim)])


def blade(hand, length, color, guard=GOLD, glow=0.0, width=1.3):
    w = joint(hand, (0, 0, 0))
    box(w, (0, 0.2, 0), (0.9, 3.4, 0.9), WOOD if not glow else "#8a929e")
    if guard:
        box(w, (0, -1.8, 0), (0.9, 0.8, 4), guard)
    box(w, (0, -2.2 - length / 2, 0), (0.7 if not glow else 1.1, length, width), color, [] if glow else [("left", 0, 0, 40, 1, "#ffffff"), ("right", 0, 0, 40, 1, "#ffffff")], glow=glow)
    return w


def weapon(kind, hand):
    if kind == "light":
        w = blade(hand, 13, "#2f9cff", None, 1.5, 1.2)
    elif kind == "fire":
        w = blade(hand, 11, "#ff6a14", GOLD, 1.2, 2)
        for i in range(4):
            box(w, (0, -4 - i * 2.6, 1.4), (0.6, 1.2, 1.4), "#ffb52e", glow=1.3)
    elif kind == "sword":
        w = blade(hand, 9.5, "#c8d2de", GOLD, 0, 1.7)
    elif kind == "wand":
        w = joint(hand, (0, 0, 0))
        box(w, (0, -2.6, 0), (0.7, 7, 0.7), WOOD)
        box(w, (0, -6.8, 0), (1.9, 1.9, 1.9), "#fff2a0", glow=3)
        for d in ((0, -1.8, 0), (1.6, 0, 0), (-1.6, 0, 0), (0, 0, 1.6), (0, 0, -1.6)):
            box(w, (d[0], -6.8 + d[1], d[2]), (0.8, 0.8, 0.8), "#ffd84a", glow=3)
    elif kind == "axe":
        w = joint(hand, (0, 0, 0))
        box(w, (0, -3, 0), (0.9, 12, 0.9), WOOD)
        box(w, (0, -7.4, 1.9), (0.9, 4.4, 3), STEEL, [("left", 0, 0, 40, 1, "#ffffff"), ("right", 0, 0, 40, 1, "#ffffff")])
        box(w, (0, -7.4, 3.8), (0.7, 5.8, 1.2), "#e8eef4")
        box(w, (0, -7.4, -1.6), (0.9, 2.4, 2), STEEL)
    elif kind == "bow":
        w = joint(hand, (0, 0, 0))
        box(w, (0, -0.6, 0), (0.9, 1.1, 5), "#8a5a2a")
        for s in (-1, 1):
            box(w, (0, 0.2, s * 4), (0.8, 1, 4), "#a8743a", rot=(s * 25, 0, 0))
            box(w, (0, 1.9, s * 6.6), (0.7, 0.9, 3), GOLD, rot=(s * 45, 0, 0))
        box(w, (0, 2.8, 0), (0.25, 0.25, 14), "#f2f2ea")
    else:  # blaster
        w = joint(hand, (0, 0, 0))
        box(w, (0, -2.6, 0.6), (1.3, 6, 1.7), "#4a505c")
        box(w, (0, -6, 0.6), (0.8, 1.8, 0.9), "#8a929e")
        box(w, (0, -2, 2), (0.7, 3, 0.8), DARK)
        box(w, (0, -7.2, 0.6), (1, 0.8, 1), "#ff5a4a", glow=3)
    return w


def scarf(f, a, b):
    stripes = [("sides", x, 0, 2, 8, b) for x in range(0, 24, 4)]
    box(f.torso, (0, 0, 8), (8.8, 6.4, 2), a, stripes)
    box(f.torso, (2, -2.9, 4.6), (2.2, 0.9, 6), a, [("sides", 0, y, 8, 2, b) for y in range(1, 12, 4)])


def crest(f, metal, red):
    h = f.head
    box(h, (0, 0.2, 9.6), (11.2, 10.6, 3.4), metal, [("sides", 0, 5, 40, 1, "#fff0b0")])
    box(h, (0, 5, 5.4), (11.2, 1.2, 8), metal)
    for s in (-1, 1):
        box(h, (s * 5.3, 0.6, 5), (1.1, 8, 7.4), metal)
        box(h, (s * 4.3, -4.7, 4), (1.6, 1, 5), metal)
    box(h, (0, -4.9, 6.8), (1.3, 0.8, 3), metal)
    for i, (y, z) in enumerate([(-4.4, 12), (-2.4, 13), (0, 13.4), (2.4, 13), (4.6, 12), (6, 9.8)]):
        box(h, (0, y, z), (2, 2.6, 3.6), red, rough=0.2)


def stars_knight(at):
    f = Fighter(at, "#e8b088", "#6a4426", "#d8c49a", "#8a7350", "#4a3020", "#3a7ac0", False, belt="#5a3a20")
    f.hair("#7a4e2a")
    box(f.torso, (0, -2.4, 4.6), (2.2, 0.5, 6.4), "#efe2c0")
    for s in (-1, 1):
        box(f.torso, (s * 3.3, 0, 4.2), (2, 5.6, 8.2), "#6a4a2e")
    box(f.head, (0, -4.6, 1.2), (6.4, 0.9, 2.2), "#7a4e2a", [("front", 4, 0, 5, 2, "#e8b088")])
    box(f.torso, (0, 2.6, 8), (9.6, 3, 2.6), "#5a3c24")
    f.cape("#6a4a2e", "#4a3220", 12.5)
    weapon("light", f.hand)
    return f


def star_pilot(at):
    f = Fighter(at, "#c98a5c", "#3a2418", "#f08228", "#f08228", "#33343c", "#5a3a1a", True, belt="#33343c")
    f.hair("#4a2c1a", 3)
    box(f.torso, (0, 0, 5), (7.5, 5.4, 4.6), "#eceae2", [("front", 2, 2, 4, 4, "#8a929e"), ("front", 3, 3, 1, 1, "#ff4a3a"), ("front", 5, 3, 1, 1, "#4ae07a"), ("front", 9, 0, 2, 10, "#c8c4b8")])
    h = f.head
    box(h, (0, 0.4, 10), (11.8, 11, 3), "#f2f2ee", [("top", 9, 0, 5, 30, "#2f6db3"), ("front", 9, 0, 5, 9, "#2f6db3")])
    box(h, (0, 0.6, 12), (8.6, 8, 1.6), "#f2f2ee", [("top", 6, 0, 5, 30, "#2f6db3")])
    for s in (-1, 1):
        box(h, (s * 5.8, 1, 6), (1.3, 7.6, 6.6), "#f2f2ee", [("sides", 5, 4, 5, 5, "#e0403c")])
    box(h, (0, -5.3, 10), (9.6, 0.8, 2.6), "#f2c23a", [("front", 1, 1, 8, 1, "#fff2b0")])
    weapon("blaster", f.hand)
    return f


def dwarf(at):
    f = Fighter(at, "#e0a07a", "#b8481e", "#5c6470", "#4a3a2c", "#3a2618", "#3a5a2a", False, sleeves="#7a828e", belt="#7a4a26")
    box(f.torso, (0, 0, 4.4), (9, 5.6, 5), "#6a7280", [("sides", x, y, 1, 1, "#9aa4b2") for y in range(0, 10, 2) for x in range(y % 4 // 2, 20, 2)])
    h = f.head
    box(h, (0, -4.7, 2), (9.6, 1.8, 5), "#c2521f", [("front", 7, 1, 5, 1, "#7a2a18")], rough=0.16)
    box(h, (0, -4.6, -2.4), (6.6, 1.8, 5), "#c2521f", rough=0.16)
    for s in (-1, 1):
        box(h, (s * 2, -5, -5.4), (1.7, 1.6, 2.6), "#a83f18")
        box(h, (s * 2, -5, -4.2), (2.1, 2, 0.9), GOLD)
    f.hair("#b8481e", 1, False)
    box(h, (0, 0.2, 10), (11.6, 11, 3.2), "#7a8494", [("sides", 0, 5, 40, 2, GOLD)])
    box(h, (0, 0.2, 12.2), (7.6, 7.4, 1.8), "#8a94a4")
    box(h, (0, -5.2, 7.6), (1.6, 0.9, 4), GOLD)
    for s in (-1, 1):
        box(f.torso, (s * 5.2, 0, 7.6), (4.2, 5.4, 2.4), STEEL, [("sides", 0, 3, 20, 1, GOLD)])
    weapon("axe", f.hand)
    f.body.scale = (1.06, 1.06, 0.9)
    return f


def elf(at):
    f = Fighter(at, "#f6d2b0", "#f0d070", "#3f8a4e", "#cfd8c4", "#7a5a34", "#2f9a7a", True, belt="#a8743a")
    f.hair("#f2d478", 7)
    h = f.head
    for s in (-1, 1):
        box(h, (s * 6, 0.6, 5.4), (1.6, 1.6, 2), "#f6d2b0")
        box(h, (s * 7.1, 1.4, 6.8), (1.1, 1.2, 1.8), "#f6d2b0")
        box(f.torso, (s * 2, 0, -1), (3.7, 5, 3), "#357a44", [("sides", 0, 5, 20, 1, GOLD)])
    box(h, (0, -5, 7.8), (10, 0.5, 0.8), "#dfe8ee")
    box(h, (0, -5.3, 8.4), (1.4, 0.6, 1.8), "#7ae0c0", glow=0.7)
    box(f.torso, (0, -2.4, 5.4), (4, 0.5, 4.4), "#dfe8d0", [("front", 3, 1, 2, 6, "#3f8a4e")])
    f.cape("#2f6a4a", "#234e38", 11, 8)
    q = joint(f.torso, (2, 4.4, 5))
    box(q, (0, 0, 0), (2.6, 2.4, 8), "#7a4a26", rot=(0, 20, 0))
    for i in (-1, 0, 1):
        box(q, (1.8 + i * 0.7, 0, 5.4), (0.5, 0.5, 3), "#f2f2ea", [("sides", 0, 0, 4, 2, "#e0403c")])
    weapon("bow", f.hand)
    return f


def young_wizard(at):
    f = Fighter(at, "#f2c49c", "#c8803a", "#e8e6e0", "#4a4650", "#2a2430", "#6a4a2a", False, sleeves="#2c2836")
    f.hair("#d08a3c")
    box(f.head, (1.5, -3.4, 11.4), (2.4, 2.4, 1.8), "#d08a3c", rot=(20, 10, 0))
    box(f.head, (-2.4, -1, 11.4), (2.4, 2.8, 1.6), "#d08a3c", rot=(-10, -14, 0))
    for s in (-1, 1):
        box(f.torso, (s * 3.1, 0, 4), (2.8, 5.6, 8.4), "#2c2836", [("front", 0 if s > 0 else 5, 0, 1, 20, "#8a5ae0")])
    f.robe("#2c2836", "#8a5ae0")
    f.cape("#2c2836", "#7a4ad0", 12)
    scarf(f, "#7a4ad0", "#dfe2ea")
    weapon("wand", f.hand)
    return f


def young_witch(at):
    f = Fighter(at, "#8a5a3e", "#1e1620", "#e8e6e0", "#4a4650", "#2a2430", "#3a2010", True, sleeves="#23303c")
    f.hair("#2a1e2a", 5)
    for s in (-1, 1):
        box(f.torso, (s * 2.8, 0, 4), (2.6, 5.6, 8.4), "#23303c", [("front", 0 if s > 0 else 4, 0, 1, 20, "#2fb8a8")])
    f.robe("#23303c", "#2fb8a8")
    f.cape("#23303c", "#1f8a80", 12, 8.6)
    scarf(f, "#1f9a8c", "#f0c040")
    h = f.head
    box(h, (0, 0, 10.6), (17, 16, 1), "#23303c", rough=0.1)
    box(h, (0, 0, 11.9), (10.6, 10, 1.8), "#f0c040")
    box(h, (0, 0.2, 13.8), (9.4, 8.8, 2.4), "#2a3a48")
    box(h, (0.2, 0.8, 16), (6.6, 6.2, 2.4), "#2a3a48")
    box(h, (0.8, 2, 18), (4, 3.8, 2.2), "#2a3a48")
    box(h, (1.6, 3.8, 19.2), (2.2, 2.6, 1.8), "#2a3a48", rot=(-25, 0, 0))
    weapon("wand", f.hand)
    return f


def gladiator(at):
    f = Fighter(at, "#a86a42", "#2a1a14", "#c02a30", "#a86a42", "#7a4a26", "#4a2a14", False, sleeves="#a86a42", belt="#7a4a26")
    box(f.torso, (0, 0, 5), (8.8, 5.6, 5.6), GOLD, [("front", 3, 2, 5, 3, "#f6cc60"), ("front", 10, 2, 5, 3, "#f6cc60"), ("front", 8, 1, 1, 9, "#a87418"), ("front", 4, 7, 9, 1, "#a87418")])
    for i in range(5):
        box(f.torso, (-3.4 + i * 1.7, -2.2, -1), (1.3, 0.9, 3.6), "#8f1a20" if i % 2 else "#d03a3a", [("front", 0, 5, 4, 2, GOLD)])
    box(f.torso, (0, 1.8, -0.8), (8, 1.6, 3), "#8f1a20")
    crest(f, GOLD, "#e0202a")
    s = joint(f.other, (1.4, -1, 1))
    box(s, (0, 0, 0), (1.2, 8, 9), "#b0222a", [("sides", 0, 0, 40, 1, GOLD), ("sides", 0, 17, 40, 1, GOLD), ("left", 7, 1, 2, 16, GOLD), ("left", 1, 8, 14, 2, GOLD)])
    box(s, (0.8, 0, 0), (1, 2.6, 2.6), GOLD)
    weapon("sword", f.hand)
    return f


def dragon_warrior(at):
    f = Fighter(at, "#f2c8a4", "#a8301e", "#2a5a78", "#33404c", "#4a3020", "#2a8ad0", True, sleeves="#24485e", belt="#a8743a")
    scales = [("sides", x, y, 1, 1, "#5ab0c8") for y in range(0, 12, 2) for x in range(y % 4 // 2, 20, 2)]
    box(f.torso, (0, 0, 4.8), (7.6, 5.2, 6), "#2a5a78", scales)
    f.hair("#c03e22", 2)
    for s in (-1, 1):
        for i in range(4):
            box(f.head, (s * 4.8, -3.8, 1.4 - i * 2.1), (1.9 - i * 0.15, 1.9, 1.8), "#c03e22" if i % 2 else "#a8301e")
        box(f.head, (s * 4.8, -3.8, -6.6), (1.5, 1.5, 0.9), GOLD)
        box(f.torso, (s * 4.6, 0, 7.8), (4, 6, 2.6), "#d8ccb8", rough=0.2)
        for i, (x, z) in enumerate([(6, 11), (7.2, 12.4), (7.6, 14.2), (7.2, 15.8)]):
            box(f.head, (s * x, 0, z), (2 - i * 0.3, 2 - i * 0.35, 2), "#efe4cc")
        box(f.torso, (s * 1.9, 0, -0.8), (3.7, 5, 3), "#24485e", [("sides", 0, 5, 20, 1, "#5ab0c8")])
    box(f.head, (0, 0.2, 10.4), (11.6, 11, 2.6), STEEL, [("sides", 0, 4, 40, 1, GOLD)])
    box(f.head, (0, 0.2, 12.2), (7.6, 7.4, 1.4), STEEL)
    box(f.torso, (0, 2.4, 8), (8, 2.6, 2.6), "#d8ccb8", rough=0.2)
    f.cape("#8f1a20", "#6a1018", 11.5, 8.4)
    weapon("fire", f.hand)
    return f


# Woman, man, woman, man: neighbours never look alike.
CAST = [star_pilot, stars_knight, young_witch, young_wizard, elf, dwarf, dragon_warrior, gladiator]

d = math.radians
YAW = 50  # towards the right of the picture, the face still seen


def pose(f, yaw=YAW, flip=0, lean=0, lift=0, arm_r=-25, arm_l=-10, leg_r=0, leg_l=0, head=0, cape=12, spread=6, twist=0):
    f.turn.rotation_euler = (0, 0, d(yaw))
    f.pivot.rotation_euler = (d(flip), 0, 0)
    f.pivot.location.z = 11 + lift
    f.torso.rotation_euler = (d(lean), 0, d(twist))
    f.head.rotation_euler = (d(head - lean * 0.5), 0, d(-twist * 0.6))
    f.arm_r.rotation_euler = (d(arm_r), d(spread), 0)
    f.arm_l.rotation_euler = (d(arm_l), d(-spread), 0)
    f.leg_r.rotation_euler = (d(leg_r), 0, 0)
    f.leg_l.rotation_euler = (d(leg_l), 0, 0)
    if f.cloth:
        f.cloth.rotation_euler = (d(cape), 0, 0)


def sin(i, n, phase=0.0):
    return math.sin((i / n + phase) * 2 * math.pi)



# racers.py borrows the models from here.
if __name__ == "__main__":
    FRAMES = []
    for i in range(4):  # stand, 0-3
        FRAMES.append(dict(lift=0.35 * sin(i, 4), arm_r=-48 + 5 * sin(i, 4), arm_l=-10 - 5 * sin(i, 4), head=2 * sin(i, 4), cape=10 + 3 * sin(i, 4)))
    for i in range(6):  # run, 4-9
        s = sin(i, 6)
        FRAMES.append(dict(lean=14, lift=0.9 * abs(sin(i, 12, 0.25)), leg_r=48 * s, leg_l=-48 * s, arm_r=-35 - 32 * s, arm_l=45 * s, cape=42 + 6 * s))
    for arm, lean, twist, back, front in [(-120, -8, -20, 14, -14), (-175, -14, -30, 20, -18), (-110, 10, 5, 26, -34), (-45, 24, 28, 34, -44), (-15, 26, 34, 34, -44), (-40, 8, 10, 16, -20)]:  # strike, 10-15
        FRAMES.append(dict(arm_r=arm, spread=-10 if arm < -100 else 6, lean=lean, twist=twist, leg_r=back, leg_l=front, arm_l=20 + lean, cape=20 + lean))
    for i in range(8):  # somersault, 16-23
        tuck = 0 if i == 0 else 1 if 2 <= i <= 6 else 0.6
        FRAMES.append(dict(flip=45 * i, lift=9 * math.sin(math.pi * i / 8), lean=26 * tuck, leg_r=-95 * tuck, leg_l=-80 * tuck, arm_r=-28 - 50 * tuck, arm_l=-10 - 60 * tuck, cape=12 + 40 * tuck))
    for i in range(8):  # pirouette, 24-31
        FRAMES.append(dict(yaw=YAW + 45 * i, arm_r=-80, arm_l=-60, spread=48, leg_l=-38, lift=0.6, cape=46))
    for i in range(4):  # cheer, 32-35
        up = [0, 1.6, 2.6, 1.2][i]
        FRAMES.append(dict(lift=up, arm_r=-165 + 12 * sin(i, 4), arm_l=-165 - 12 * sin(i, 4), spread=-30, leg_r=-6 * up, leg_l=8 * up, head=-8, cape=10 + 8 * up))
    for i in range(2):  # hit, 36-37
        FRAMES.append(dict(lean=-24 - 8 * i, head=-16, arm_r=30, arm_l=-60, spread=26, leg_r=-20, leg_l=-34, lift=0.8 * i, cape=0))

    view = Vector((0, -math.cos(TILT), math.sin(TILT)))
    up = Vector((0, math.sin(TILT), math.cos(TILT)))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type = "ORTHO"
    cam.data.clip_end = 2000
    scene.collection.objects.link(cam)
    cam.rotation_euler = (math.pi / 2 - TILT, 0, 0)
    scene.camera = cam

    for energy, turn, tint in ((2.9, (40, -30, 0), (1, 0.93, 0.82)), (1.2, (60, 50, 0), (0.75, 0.82, 1))):
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        sun.data.energy = energy
        sun.data.color = tint
        sun.data.angle = 0.1
        sun.rotation_euler = [d(a) for a in turn]
        scene.collection.objects.link(sun)
    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.85, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.55

    r = scene.render
    r.engine = "BLENDER_EEVEE"
    r.film_transparent = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    r.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.eevee.taa_render_samples = 16


    def shoot(path, columns, rows, middle):
        r.resolution_x, r.resolution_y = CELL * columns, CELL * rows
        cam.data.ortho_scale = UNITS * max(columns, rows)
        cam.location = middle + view * 600
        r.filepath = path
        bpy.ops.render.render(write_still=True)


    # One below the other as the camera sees them: the feet 5 units above each cell's lower edge.
    cast = [make(up * (-i * UNITS)) for i, make in enumerate(CAST)]
    middle = up * (-(len(cast) - 1) * UNITS / 2 + UNITS / 2 - 5)
    for n, frame in enumerate(FRAMES):
        for f in cast:
            pose(f, **frame)
        shoot(f"{OUT}/f{n:02d}.png", 1, len(cast), middle)

    for ob in list(scene.collection.objects):
        if ob.type in ("MESH", "EMPTY"):
            bpy.data.objects.remove(ob)
    KINDS = ["light", "axe", "bow", "sword", "fire", "wand"]
    for i, kind in enumerate(KINDS):
        holder = joint(None, (i * UNITS, 0, 0))
        holder.scale = (2, 2, 2)
        inner = joint(holder, (0, 0, 0))
        inner.rotation_euler = (0, 0, d(90))
        w = weapon(kind, inner)
        w.location = (0, 0 if kind == "bow" else 4.5, 0)
    shoot(f"{OUT}/items.png", len(KINDS), 1, Vector(((len(KINDS) - 1) * UNITS / 2, 0, 0)))
    print("FRAMES", len(FRAMES))
