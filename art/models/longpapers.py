"""Longpapers-Heftchen: Billigmarke, geknickt, fleckig."""
from pipeline import geo, wear
from labels.make_labels import brand_names
from ._common import label, origin_to_bottom


def build(variant: int, seed: int):
    brand = brand_names("papers")[variant % 3]
    obj = geo.rounded_box((0.11, 0.045, 0.007), bevel=0.0015, segments=2, name=f"longpapers_{variant}")
    geo.subdivide(obj, 3)
    geo.planar_uv(obj, "Z")
    geo.crumple(obj, strength=0.0016, seed=seed + variant)
    geo.dog_ear(obj, (1, 1) if variant % 2 else (-1, 1), 0.016, 0.9)
    if variant == 1:
        geo.dog_ear(obj, (1, -1), 0.011, 0.6)
    wear.apply(obj, "paper_white", label=label("papers", brand, 1.0, seed), edge_wear=0.8, grime=0.7,
               stains=0.45, fade=0.0, seed=seed, wear_color="paper_white", edge_radius=0.003, roughness=0.75)
    origin_to_bottom(obj)
    return obj
