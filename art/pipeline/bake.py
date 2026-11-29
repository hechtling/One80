"""Backen von Texturen, glTF-Export und Vorschaubilder."""
import bpy


def export_glb(obj, path: str) -> None:
    """Exportiert obj samt Kindern als .glb (Y oben)."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in [obj, *obj.children_recursive]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True)

import math, os
from mathutils import Vector


def ensure_uv(obj) -> None:
    """Legt eine eigene UV-Ebene 'bake' (Smart-Projekt) an und macht sie aktiv.

    Andere UV-Ebenen (z. B. 'label') werden dafuer kurz ausgelagert: Blender packt sonst schlecht.
    """
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    me = obj.data
    if "bake" not in me.uv_layers:
        stash = {u.name: [tuple(d.uv) for d in u.data] for u in me.uv_layers}
        for u in list(me.uv_layers):
            me.uv_layers.remove(u)
        me.uv_layers.new(name="bake")
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003, correct_aspect=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        for name, data in stash.items():
            u = me.uv_layers.new(name=name)
            for i, xy in enumerate(data):
                u.data[i].uv = xy
    uv = me.uv_layers["bake"]
    me.uv_layers.active = uv
    uv.active_render = True


def _setup_cycles(samples: int = 32) -> None:
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.render.bake.margin = 4


def bake_textures(obj, res: int, out_dir: str, prefix: str | None = None, aux_res: int | None = None) -> dict[str, str]:
    """Brennt Basecolor/Roughness/Normal des aktuellen Materials in PNGs und ersetzt das Material
    durch ein Bildtextur-Material. Gibt {'basecolor','roughness','normal'} -> Pfad zurueck."""
    os.makedirs(out_dir, exist_ok=True)
    prefix = prefix or obj.name
    _setup_cycles()
    ensure_uv(obj)
    out = {}
    specs = [("basecolor", "DIFFUSE", "sRGB"), ("roughness", "ROUGHNESS", "Non-Color"), ("normal", "NORMAL", "Non-Color")]
    for key, btype, cs in specs:
        r = res if key == "basecolor" else (aux_res or res)
        img = bpy.data.images.new(f"{prefix}_{key}", r, r, alpha=False)
        img.colorspace_settings.name = cs
        if key == "normal":
            img.generated_color = (0.5, 0.5, 1.0, 1.0)
        nodes = []
        for slot in obj.material_slots:
            nt = slot.material.node_tree
            n = nt.nodes.new("ShaderNodeTexImage")
            n.image = img
            nt.nodes.active = n
            nodes.append((nt, n))
        kw = {"type": btype}
        if btype == "DIFFUSE":
            kw["pass_filter"] = {"COLOR"}
        bpy.ops.object.bake(**kw)
        for nt, n in nodes:
            nt.nodes.remove(n)
        path = os.path.join(out_dir, f"{prefix}_{key}.png")
        img.filepath_raw = path
        img.file_format = "PNG"
        img.save()
        out[key] = path
    _replace_with_images(obj, prefix, out)
    for uv in [u for u in obj.data.uv_layers if u.name != "bake"]:
        obj.data.uv_layers.remove(uv)
    return out


def _replace_with_images(obj, prefix: str, maps: dict[str, str]) -> None:
    mat = bpy.data.materials.new(prefix)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = obj.material_slots[0].material.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value if obj.material_slots else 0.0

    def tex(key, cs):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(maps[key], check_existing=False)
        t.image.colorspace_settings.name = cs
        return t

    nt.links.new(tex("basecolor", "sRGB").outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex("roughness", "Non-Color").outputs["Color"], bsdf.inputs["Roughness"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex("normal", "Non-Color").outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def preview(obj, path: str, res: int = 768) -> None:
    """Vorschaubild: Eevee, warmes 3-Punkt-Licht, Kamera rahmt obj samt Kindern."""
    sc = bpy.context.scene
    objs = [o for o in [obj, *obj.children_recursive] if o.type == "MESH"]
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    center, radius = (lo + hi) / 2, max((hi - lo).length / 2, 0.01)
    tmp = []
    cam = bpy.data.objects.new("pv_cam", bpy.data.cameras.new("pv_cam")); tmp.append(cam)
    cam.data.lens = 50
    d = radius / math.tan(cam.data.angle / 2) * 1.15
    direction = Vector((0.75, -1.0, 0.65)).normalized()
    cam.location = center + direction * d
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.clip_start = d / 100
    for name, off, energy, color in [("key", (2, -2, 3), 1000, (1, 0.85, 0.65)), ("fill", (-3, -1, 1), 300, (0.7, 0.8, 1)),
                                     ("rim", (0, 3, 2), 600, (1, 0.9, 0.8))]:
        L = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA")); tmp.append(L)
        L.data.energy = energy * radius * radius * 1.2
        L.data.size = radius * 2
        L.data.color = color
        L.location = center + Vector(off) * radius * 2
        L.rotation_euler = (center - L.location).to_track_quat("-Z", "Y").to_euler()
    for o in tmp:
        sc.collection.objects.link(o)
    sc.camera = cam
    try:
        sc.render.engine = "BLENDER_EEVEE"
    except TypeError:
        sc.render.engine = "BLENDER_EEVEE_NEXT"
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.film_transparent = False
    if sc.world is None:
        sc.world = bpy.data.worlds.new("pv")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.05, 0.06, 1)
    sc.view_settings.view_transform = "Standard"
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in tmp:
        bpy.data.objects.remove(o)
