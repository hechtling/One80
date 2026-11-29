"""Billig-Feuerzeug: Neonplastik mit Etikett, Metallkappe, Reibrad."""
import math
from pipeline import geo, wear
from labels.make_labels import brand_names
from ._common import label, origin_to_bottom


def build(variant: int, seed: int):
    brand = brand_names("lighter")[variant % 3]
    body = geo.rounded_box((0.025, 0.012, 0.064), bevel=0.004, segments=3, name=f"lighter_{variant}")
    geo.planar_uv(body, "Y")
    wear.apply(body, "pink", label=label("lighter", brand, 0.5, seed), edge_wear=0.5, grime=0.5, stains=0.0,
               fade=0.0, seed=seed, edge_radius=0.004, roughness=0.35)
    cap = geo.rounded_box((0.024, 0.0115, 0.012), bevel=0.0015, segments=2, name="cap")
    cap.location.z = 0.032 + 0.006
    wear.apply(cap, "chrome", edge_wear=0.3, grime=0.7, stains=0.0, fade=0.0, seed=seed + 1,
               metallic=1.0, roughness=0.35, edge_radius=0.003, wear_color="cream")
    wheel = geo.cylinder(0.0045, 0.007, verts=16, name="wheel")
    wheel.rotation_euler = (0, math.pi / 2, 0)
    wheel.location = (0.004, 0, 0.032 + 0.012 + 0.002)
    wear.apply(wheel, "ink", edge_wear=0.4, grime=0.3, stains=0.0, fade=0.0, seed=seed + 2,
               metallic=1.0, roughness=0.5, edge_radius=0.002, wear_color="chrome")
    import bpy
    for o in (cap, wheel):
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.select_set(False)
    obj = geo.join([body, cap, wheel], f"lighter_{variant}")
    origin_to_bottom(obj)
    return obj
