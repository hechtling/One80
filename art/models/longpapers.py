"""Longpapers-Heftchen: Billigmarke, geknickt, fleckig."""
from pipeline import geo, wear
from labels.make_labels import brand_names
from ._common import label, origin_to_bottom


def build(variant: int, seed: int):
    brand = brand_names("papers")[variant % 3]
    obj = geo.rounded_box((0.11, 0.045, 0.007), bevel=0.0015, segments=2, name=f"longpapers_{variant}")
    geo.crumple(obj, strength=0.0012, seed=seed + variant)
    geo.planar_uv(obj, "Z")
    wear.apply(obj, "paper_white", label=label("papers", brand, 0.6, seed), edge_wear=0.6, grime=0.4,
               stains=0.0, fade=0.0, seed=seed, wear_color="paper_white", edge_radius=0.003, roughness=0.75)
    origin_to_bottom(obj)
    return obj
