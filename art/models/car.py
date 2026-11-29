"""Die Start-Schrottkarre: erfundene, klobige US-Limousine der 80er, offener Kofferraum.

Blender-Koordinaten: X = Laenge (Front +X, Heck bei -2.6), Y = Breite, Z = oben, Boden z = 0.
"""
import math
import bpy
from pipeline import geo, wear


def _apply(o):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def part(name, size, loc, base, bevel=0.03, rot=(0, 0, 0), seg=3, **kw):
    o = geo.rounded_box(size, bevel=bevel, segments=seg, name=name)
    o.location = loc
    o.rotation_euler = rot
    _apply(o)
    defaults = dict(edge_wear=0.6, grime=0.5, stains=0.2, fade=0.35, rust=0.0, seed=hash(name) & 0xFF,
                    edge_radius=0.06)
    defaults.update(kw)
    wear.apply(o, base, **defaults)
    return o


def _taper(o, z_from: float, factor_x: float, factor_y: float) -> None:
    """Verjuengt das Objekt nach oben (Fahrgastzelle wie bei echten Limousinen)."""
    zs = [v.co.z for v in o.data.vertices]
    top = max(zs)
    cx = sum(v.co.x for v in o.data.vertices) / len(o.data.vertices)
    for v in o.data.vertices:
        t = max(0.0, (v.co.z - z_from) / max(top - z_from, 1e-6))
        v.co.x = cx + (v.co.x - cx) * (1 - (1 - factor_x) * t)
        v.co.y = v.co.y * (1 - (1 - factor_y) * t)
    o.data.update()


def wheel(name, x, y, seed):
    tire = geo.cylinder(0.33, 0.24, verts=24, bevel=0.06, name=name)
    tire.rotation_euler = (math.pi / 2, 0, 0)
    tire.location = (x, y, 0.33)
    _apply(tire)
    wear.apply(tire, "ink", edge_wear=0.3, grime=0.8, stains=0.0, fade=0.3, seed=seed, roughness=0.9,
               edge_radius=0.05, wear_color="asphalt")
    hub = geo.cylinder(0.19, 0.26, verts=20, bevel=0.02, name=name + "_hub")
    hub.rotation_euler = (math.pi / 2, 0, 0)
    hub.location = (x, y, 0.33)
    _apply(hub)
    wear.apply(hub, "chrome", edge_wear=0.4, grime=0.7, stains=0.3, fade=0.0, rust=0.4, seed=seed + 1,
               metallic=1.0, roughness=0.4, edge_radius=0.03)
    return [tire, hub]


def build(variant: int, seed: int):
    root = bpy.data.objects.new("car", None)
    bpy.context.collection.objects.link(root)
    green = dict(rust=0.35, fade=0.45, edge_wear=0.7, grime=0.6, stains=0.3)

    body = [
        part("lower_front", (3.9, 1.9, 0.62), (0.65, 0, 0.64), "green", bevel=0.12, **green),
        part("hood_ridge", (1.6, 1.5, 0.06), (1.7, 0, 0.97), "green", bevel=0.03, **green),
        part("tub_floor", (1.2, 1.7, 0.06), (-1.95, 0, 0.47), "grime", bevel=0.01, grime=0.9, stains=0.6, fade=0.0, edge_wear=0.2),
        part("tub_bottom", (1.3, 1.9, 0.2), (-1.95, 0, 0.42), "green", bevel=0.06, **green),
        part("tub_left", (1.3, 0.1, 0.5), (-1.95, 0.9, 0.7), "green", bevel=0.04, **green),
        part("tub_right", (1.3, 0.1, 0.5), (-1.95, -0.9, 0.7), "green", bevel=0.04, **green),
        part("tub_back", (0.12, 1.9, 0.5), (-2.54, 0, 0.7), "green", bevel=0.05, **green),
        part("tub_front", (0.1, 1.7, 0.5), (-1.35, 0, 0.7), "green", bevel=0.03, **green),
        part("roof", (1.78, 1.6, 0.08), (-0.2, 0, 1.36), "green", bevel=0.035, **green),
        part("pillar_fl", (0.1, 0.07, 0.42), (0.88, 0.82, 1.16), "green", bevel=0.02, rot=(0, -0.45, 0), **green),
        part("pillar_fr", (0.1, 0.07, 0.42), (0.88, -0.82, 1.16), "green", bevel=0.02, rot=(0, -0.45, 0), **green),
        part("pillar_rl", (0.14, 0.07, 0.42), (-1.25, 0.82, 1.16), "green", bevel=0.02, rot=(0, 0.35, 0), **green),
        part("pillar_rr", (0.14, 0.07, 0.42), (-1.25, -0.82, 1.16), "green", bevel=0.02, rot=(0, 0.35, 0), **green),
        # Tuer in anderer Farbe (vom Schrottplatz)
        part("door_odd", (1.1, 0.04, 0.5), (0.45, -0.96, 0.66), "cream", bevel=0.03, rust=0.3, fade=0.2, edge_wear=0.8,
             grime=0.6, stains=0.4),
    ]
    geo.crumple(body[6], strength=0.03, seed=seed)  # Delle hinten
    glass = part("glass", (2.15, 1.62, 0.42), (-0.2, 0, 1.13), "ink", bevel=0.05, edge_wear=0.0, grime=0.7,
                 stains=0.5, fade=0.0, roughness=0.12)
    _taper(glass, z_from=1.13, factor_x=0.8, factor_y=0.94)
    trim = [
        part("bumper_rear", (0.16, 1.98, 0.18), (-2.66, 0, 0.42), "chrome", bevel=0.05, metallic=1.0, roughness=0.35,
             rust=0.5, edge_wear=0.4, grime=0.6, fade=0.0, wear_color="rust"),
        part("bumper_front", (0.16, 1.98, 0.18), (2.66, 0, 0.42), "chrome", bevel=0.05, metallic=1.0, roughness=0.35,
             rust=0.4, edge_wear=0.4, grime=0.6, fade=0.0, wear_color="rust"),
        part("tail_l", (0.05, 0.36, 0.15), (-2.61, 0.66, 0.8), "red", bevel=0.015, roughness=0.2, fade=0.2, grime=0.4, edge_wear=0.3),
        part("tail_r", (0.05, 0.36, 0.15), (-2.61, -0.66, 0.8), "red", bevel=0.015, roughness=0.2, fade=0.2, grime=0.4, edge_wear=0.3),
        part("tape_1", (0.06, 0.34, 0.045), (-2.64, -0.66, 0.8), "cream", bevel=0.005, rot=(0.45, 0, 0), grime=0.7, stains=0.5, fade=0.0, edge_wear=0.2),
        part("tape_2", (0.06, 0.34, 0.045), (-2.645, -0.66, 0.8), "cream", bevel=0.005, rot=(-0.4, 0, 0), grime=0.7, stains=0.5, fade=0.0, edge_wear=0.2),
        part("head_l", (0.05, 0.4, 0.17), (2.61, 0.6, 0.78), "cream", bevel=0.02, roughness=0.15, grime=0.4, fade=0.0, edge_wear=0.2),
        part("head_r", (0.05, 0.4, 0.17), (2.61, -0.6, 0.78), "cream", bevel=0.02, roughness=0.15, grime=0.4, fade=0.0, edge_wear=0.2),
    ]
    wheels = []
    for i, (x, y) in enumerate([(1.55, 0.82), (1.55, -0.82), (-1.55, 0.82), (-1.55, -0.82)]):
        wheels += wheel(f"wheel_{i}", x, y, seed + i)

    groups = {
        "car_body": (body, 2048),
        "car_glass": ([glass], 512),
        "car_trim": (trim, 1024),
        "car_wheels": (wheels, 1024),
    }
    for name, (objs, res) in groups.items():
        o = geo.join(objs, name)
        o["bake_res"] = res
        o.parent = root

    # Kofferraumdeckel: Scharnier vorne an der Wanne, 70 Grad offen
    lid = geo.rounded_box((1.28, 1.82, 0.07), bevel=0.03, segments=3, name="trunk_lid")
    for v in lid.data.vertices:
        v.co.x -= 0.64
    wear.apply(lid, "green", seed=seed + 9, edge_radius=0.06, **green)
    lid.location = (-1.32, 0, 0.98)
    lid.rotation_euler = (0, math.radians(70), 0)
    lid["bake_res"] = 1024
    lid.parent = root

    col = geo.rounded_box((5.3, 1.95, 1.0), bevel=0.05, segments=1, name="car-colonly")
    col.location = (0, 0, 0.5)
    col.parent = root
    return root
