"""Preisschild: gelber Aufsteller, Preis per Filzstift von Hand."""
import math, bpy
from pipeline import geo, wear
from ._common import label, origin_to_bottom

PRICES = ["$1", "2 FOR $3", "$0.50"]


def build(variant: int, seed: int):
    return build_price(PRICES[variant % len(PRICES)], seed)


def build_price(text: str, seed: int):
    front = geo.rounded_box((0.05, 0.0012, 0.035), bevel=0.0005, segments=1, name="front")
    geo.planar_uv(front, "Y")
    wear.apply(front, "tag_yellow", label=label("price", text, 0.3, seed), edge_wear=0.4, grime=0.3,
               stains=0.0, fade=0.0, seed=seed, edge_radius=0.002, roughness=0.85, wear_color="paper_white")
    back = geo.rounded_box((0.05, 0.0012, 0.035), bevel=0.0005, segments=1, name="back")
    wear.apply(back, "tag_yellow", edge_wear=0.4, grime=0.4, stains=0.2, fade=0.0, seed=seed + 1,
               edge_radius=0.002, roughness=0.85)
    tilt = math.radians(18)
    front.rotation_euler.x = -tilt
    front.location = (0, -0.0055, 0.0166)
    back.rotation_euler.x = tilt
    back.location = (0, 0.0055, 0.0166)
    for o in (front, back):
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True)
        o.select_set(False)
    safe = "".join(ch if ch.isalnum() else "_" for ch in text)
    obj = geo.join([front, back], f"price_{safe}")
    origin_to_bottom(obj)
    return obj
