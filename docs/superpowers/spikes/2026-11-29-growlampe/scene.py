"""Wegwerf-Spike: Growlampe in 3 Stufen + Test-Kunde (Kiffer), zwei Looks.
Aufruf: python scene.py <lowpoly|comic> <out.png>
"""
import sys, math, random
import bpy
from mathutils import Vector

STYLE = sys.argv[1]
OUT = sys.argv[2]
COMIC = STYLE == "comic"
random.seed(4)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- Materialien ----------
_mats = {}
def outline_mat():
    if "OUT" in _mats:
        return _mats["OUT"]
    m = bpy.data.materials.new("OUT")
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs[0].default_value = (0.03, 0.02, 0.03, 1)
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(geo.outputs["Backfacing"], mix.inputs[0])
    nt.links.new(em.outputs[0], mix.inputs[1])
    nt.links.new(tr.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    _mats["OUT"] = m
    return m

def mat(name, rgb, rough=0.6, metal=0.0, emit=0.0):
    key = (name, STYLE)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*rgb, 1)
    if COMIC:
        p.inputs["Base Color"].default_value = tuple(min(1, c ** 0.8 * 1.1) for c in rgb) + (1,)
        # flach: matt, kein Metall-Glanz, Farben satter
        p.inputs["Roughness"].default_value = 1.0
        p.inputs["Metallic"].default_value = 0.0
        p.inputs["Specular IOR Level"].default_value = 0.0
    else:
        p.inputs["Roughness"].default_value = rough
        p.inputs["Metallic"].default_value = metal
    if emit:
        p.inputs["Emission Color"].default_value = (*rgb, 1)
        p.inputs["Emission Strength"].default_value = emit
    _mats[key] = m
    return m

def finish(obj, m, outline=0.012, smooth=False):
    obj.data.materials.append(m)
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    if False and COMIC and outline:
        obj.data.materials.append(outline_mat())
        sol = obj.modifiers.new("outline", "SOLIDIFY")
        sol.thickness = outline
        sol.offset = 1
        sol.use_flip_normals = True
        sol.material_offset = len(obj.data.materials) - 1
    return obj

def box(loc, size, m, rot=(0, 0, 0), outline=0.012, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = o.modifiers.new("bev", "BEVEL"); b.width = bevel; b.segments = 2
    return finish(o, m, outline)

def cyl(loc, r, depth, m, rot=(0, 0, 0), verts=16, outline=0.012):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.object, m, outline)

def sphere(loc, r, m, scale=(1, 1, 1), seg=24, outline=0.015, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return finish(o, m, outline, smooth=True)

def wire(a, b, m, r=0.006):
    a, b = Vector(a), Vector(b)
    d = b - a
    mid = (a + b) / 2
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=r, depth=d.length, location=mid)
    o = bpy.context.object
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    return finish(o, m, 0.004)

# ---------- Raum ----------
wall = mat("wall", (0.22, 0.20, 0.24) if not COMIC else (0.32, 0.27, 0.36))
floor = mat("floor", (0.18, 0.16, 0.15) if not COMIC else (0.30, 0.25, 0.24))
box((0, 1.2, 1.5), (9, 0.1, 4), wall, outline=0)
box((0, -1, -0.05), (9, 5, 0.1), floor, outline=0)

CEIL = 2.7

# ---------- Lampe 1: ranzig ----------
def lamp_ranzig(x):
    body = mat("rz_body", (0.62, 0.62, 0.58), rough=0.8)
    rust = mat("rz_rust", (0.45, 0.20, 0.08), rough=1)
    tape = mat("rz_tape", (0.62, 0.62, 0.66), rough=0.4)
    off = mat("rz_off", (0.10, 0.08, 0.10))
    red = mat("rz_red", (1.0, 0.05, 0.15), emit=6)
    blue = mat("rz_blue", (0.25, 0.15, 1.0), emit=6)
    cable = mat("cable", (0.05, 0.05, 0.05))
    tilt = (0, math.radians(9), math.radians(4))
    y = 1.85
    panel = box((x, 0, y), (0.62, 0.42, 0.07), body, rot=tilt)
    # Rostflecken
    for i in range(5):
        rx, ry = random.uniform(-0.25, 0.25), random.uniform(-0.17, 0.17)
        box((x + rx, ry, y + 0.036 + rx * 0.16), (random.uniform(0.04, 0.09), random.uniform(0.03, 0.06), 0.006), rust, rot=tilt, outline=0)
    # Klebeband-Streifen (über einen Riss)
    box((x - 0.05, 0.02, y + 0.04 - 0.008), (0.05, 0.46, 0.012), tape, rot=(0, math.radians(9), math.radians(25)), outline=0.006)
    box((x + 0.02, 0.0, y + 0.04 + 0.003), (0.05, 0.46, 0.012), tape, rot=(0, math.radians(9), math.radians(-15)), outline=0.006)
    # LEDs, ein paar tot
    for i in range(6):
        for j in range(4):
            lx = x - 0.24 + i * 0.096
            ly = -0.14 + j * 0.095
            lz = y - 0.04 - (lx - x) * math.tan(math.radians(9))
            dead = random.random() < 0.3
            m = off if dead else (red if (i + j) % 3 else blue)
            sphere((lx, ly, lz), 0.018, m, seg=8, outline=0)
    # schiefe Aufhängung: eine Kette, ein Kabel
    wire((x - 0.28, 0, y + 0.06), (x - 0.15, 0, CEIL), cable)
    wire((x + 0.28, 0, y + 0.10), (x + 0.12, 0, CEIL), cable, r=0.004)
    # baumelndes Kabel
    wire((x + 0.3, 0.15, y), (x + 0.42, 0.2, y - 0.45), cable)
    wire((x + 0.42, 0.2, y - 0.45), (x + 0.36, 0.25, y - 0.75), cable)

# ---------- Lampe 2: okay ----------
def lamp_okay(x):
    body = mat("ok_body", (0.75, 0.77, 0.80), rough=0.35, metal=0.8)
    grill = mat("ok_grill", (0.15, 0.16, 0.18))
    led = mat("ok_led", (1.0, 0.55, 0.75), emit=5)
    cable = mat("cable", (0.05, 0.05, 0.05))
    y = 1.9
    box((x, 0, y), (0.66, 0.46, 0.09), body, bevel=0.012)
    # Lüfter oben
    for k in (-0.15, 0.15):
        cyl((x + k, 0, y + 0.05), 0.08, 0.02, grill)
    # LED-Fläche
    for i in range(8):
        for j in range(5):
            sphere((x - 0.28 + i * 0.08, -0.18 + j * 0.09, y - 0.05), 0.017, led, seg=8, outline=0)
    for dx in (-0.3, 0.3):
        wire((x + dx, -0.2, y + 0.04), (x, 0, CEIL), cable, r=0.004)
        wire((x + dx, 0.2, y + 0.04), (x, 0, CEIL), cable, r=0.004)

# ---------- Lampe 3: premium (Bar-Design) ----------
def lamp_premium(x):
    frame = mat("pr_frame", (0.05, 0.05, 0.06), rough=0.25, metal=0.6)
    gold = mat("pr_gold", (0.95, 0.70, 0.20), rough=0.2, metal=1.0)
    led = mat("pr_led", (1.0, 0.88, 0.70), emit=9)
    cable = mat("cable", (0.05, 0.05, 0.05))
    y = 1.95
    box((x, -0.27, y), (0.72, 0.05, 0.05), frame, bevel=0.01)
    box((x, 0.27, y), (0.72, 0.05, 0.05), frame, bevel=0.01)
    box((x, 0, y + 0.06), (0.16, 0.12, 0.07), frame, bevel=0.01)  # Treiber
    box((x, -0.061, y + 0.06), (0.11, 0.004, 0.03), gold, outline=0)  # Typenschild
    for i in range(6):
        bx = x - 0.3 + i * 0.12
        box((bx, 0, y - 0.01), (0.05, 0.58, 0.03), frame, bevel=0.008)
        box((bx, 0, y - 0.03), (0.034, 0.54, 0.012), led, outline=0)
        box((bx, -0.29, y), (0.055, 0.012, 0.035), gold, outline=0)
    for dx in (-0.34, 0.34):
        wire((x + dx, -0.27, y + 0.03), (x, 0, CEIL), gold, r=0.004)
        wire((x + dx, 0.27, y + 0.03), (x, 0, CEIL), gold, r=0.004)

# Schilder unter den Lampen
lamp_ranzig(-2.2)
lamp_okay(-0.6)
lamp_premium(1.0)

# ---------- Kunde: der Kiffer ----------
def stoner(x, y):
    skin = mat("skin", (0.80, 0.58, 0.42), rough=0.7)
    hood = mat("hood", (0.28, 0.48, 0.22), rough=0.9)
    pants = mat("pants", (0.20, 0.24, 0.40), rough=0.9)
    shoe = mat("shoe", (0.92, 0.90, 0.86), rough=0.7)
    beanie = mat("beanie", (0.85, 0.20, 0.15), rough=1)
    eyew = mat("eyew", (0.95, 0.80, 0.80), rough=0.5)
    pupil = mat("pupil", (0.05, 0.03, 0.02), rough=0.3)
    lid = mat("lid", (0.70, 0.48, 0.36), rough=0.7)
    joint = mat("joint", (0.95, 0.93, 0.88), rough=1)
    ember = mat("ember", (1.0, 0.35, 0.05), emit=12)
    smoke = mat("smoke", (0.85, 0.86, 0.88), rough=1)
    hair = mat("hair", (0.15, 0.09, 0.05), rough=1)
    lean = math.radians(-8)
    # Beine + Schuhe (leicht x-beinig, schlurfend)
    for s in (-1, 1):
        cyl((x + s * 0.11, y, 0.42), 0.09, 0.8, pants, rot=(0, s * 0.05, 0))
        sphere((x + s * 0.12, y - 0.07, 0.06), 0.09, shoe, scale=(1, 1.7, 0.6))
    # Körper (Hoodie, gekrümmt)
    sphere((x, y + 0.02, 1.05), 0.27, hood, scale=(1, 0.75, 1.35))
    # Kapuze im Nacken
    sphere((x, y + 0.17, 1.38), 0.17, hood, scale=(1.3, 0.8, 0.7))
    # Arme hängend
    for s in (-1, 1):
        cyl((x + s * 0.31, y + 0.02, 1.0), 0.075, 0.55, hood, rot=(0, s * 0.18, 0))
        sphere((x + s * 0.36, y, 0.70), 0.065, skin)
    # Kopf groß, nach vorn hängend
    hx, hy, hz = x, y - 0.05, 1.58
    sphere((hx, hy, hz), 0.24, skin, scale=(1, 0.95, 1.05))
    sphere((hx, hy - 0.22, hz - 0.03), 0.045, skin)  # Nase
    for s in (-1, 1):
        sphere((hx + s * 0.235, hy, hz), 0.05, skin, scale=(0.5, 1, 1))  # Ohren
    # Augen: rot, halb zu
    for s in (-1, 1):
        ex = hx + s * 0.085
        sphere((ex, hy - 0.2, hz + 0.05), 0.055, eyew, outline=0.008)
        sphere((ex + s * 0.005, hy - 0.248, hz + 0.035), 0.018, pupil, outline=0)
        sphere((ex, hy - 0.205, hz + 0.08), 0.062, lid, scale=(1, 1, 0.62), outline=0.008)
    # breites, dümmliches Grinsen
    box((hx, hy - 0.225, hz - 0.11), (0.13, 0.02, 0.025), pupil, rot=(0.25, 0, 0), outline=0)
    # Haare + Mütze
    sphere((hx, hy + 0.02, hz + 0.12), 0.235, hair, scale=(1, 1, 0.6))
    sphere((hx, hy + 0.03, hz + 0.18), 0.23, beanie, scale=(1.03, 1.03, 0.75))
    cyl((hx, hy + 0.03, hz + 0.1), 0.24, 0.07, beanie)
    sphere((hx, hy + 0.05, hz + 0.37), 0.06, beanie)  # Bommel
    # Joint im Mundwinkel
    jx, jy, jz = hx + 0.06, hy - 0.27, hz - 0.11
    cyl((jx + 0.04, jy - 0.03, jz - 0.01), 0.012, 0.13, joint, rot=(math.radians(80), 0, math.radians(-40)), verts=8, outline=0.005)
    sphere((jx + 0.085, jy - 0.08, jz - 0.02), 0.014, ember, outline=0)
    # Rauchwölkchen
    for k, (dx, dz, r) in enumerate([(0.10, 0.12, 0.05), (0.16, 0.27, 0.07), (0.12, 0.44, 0.09)]):
        sphere((jx + dx, jy - 0.08, jz + dz), r, smoke, seg=12)

stoner(2.75, -0.2)

# ---------- Licht & Kamera ----------
world = bpy.data.worlds.new("w"); scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.45, 0.42, 0.48, 1) if COMIC else (0.10, 0.10, 0.12, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.5 if COMIC else 1.0

bpy.ops.object.light_add(type="SUN", location=(0, -3, 5))
sun = bpy.context.object
sun.rotation_euler = (math.radians(50), math.radians(-15), math.radians(-20))
sun.data.energy = 2.2 if COMIC else 3.0
sun.data.angle = math.radians(5)
if not COMIC:
    bpy.ops.object.light_add(type="AREA", location=(0, -3, 3))
    a = bpy.context.object; a.data.energy = 300; a.data.size = 4
    a.rotation_euler = (math.radians(60), 0, 0)

bpy.ops.object.camera_add(location=(0.35, -4.6, 1.05), rotation=(math.radians(97), 0, 0))
cam = bpy.context.object
cam.data.lens = 26
scene.camera = cam

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.view_settings.view_transform = "Standard" if COMIC else "AgX"
scene.render.filepath = OUT
if COMIC:
    scene.render.use_freestyle = True
    scene.render.line_thickness_mode = "ABSOLUTE"
    scene.render.line_thickness = 1.5
    ls = scene.view_layers[0].freestyle_settings.linesets[0]
    ls.select_by_visibility = True
    ls.select_silhouette = True; ls.select_border = True; ls.select_crease = False
    if ls.linestyle is None:
        ls.linestyle = bpy.data.linestyles.new("ink")
    ls.linestyle.color = (0.06, 0.04, 0.07)
bpy.ops.render.render(write_still=True)
print("OK", OUT)
