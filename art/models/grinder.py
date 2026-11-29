"""Plastik-Grinder: zwei Haelften, Rille, Aufkleber oben."""
import bpy
from pipeline import geo, wear
from labels.make_labels import brand_names, BRANDS
from ._common import label, origin_to_bottom


def build(variant: int, seed: int):
    brand = brand_names("grinder")[variant % 3]
    col = BRANDS["grinder"][brand]["bg"]
    bottom = geo.cylinder(0.025, 0.024, verts=32, bevel=0.002, name="bottom")
    bottom.location.z = 0.012
    ring = geo.cylinder(0.0232, 0.003, verts=32, name="ring")
    ring.location.z = 0.0255
    top = geo.cylinder(0.025, 0.013, verts=32, bevel=0.002, name="top")
    top.location.z = 0.027 + 0.0065
    for o in (bottom, ring, top):
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.transform_apply(location=True)
        o.select_set(False)
    geo.planar_uv(top, "Z")
    wear.apply(top, col, label=label("grinder", brand, 0.5, seed), edge_wear=0.6, grime=0.5, stains=0.0,
               fade=0.0, seed=seed, edge_radius=0.004, roughness=0.4)
    wear.apply(bottom, col, edge_wear=0.6, grime=0.6, stains=0.2, fade=0.3, seed=seed + 1, edge_radius=0.004, roughness=0.4)
    wear.apply(ring, "ink", edge_wear=0.0, grime=0.8, stains=0.0, fade=0.0, seed=seed + 2, roughness=0.6)
    obj = geo.join([top, bottom, ring], f"grinder_{variant}")
    origin_to_bottom(obj)
    return obj
