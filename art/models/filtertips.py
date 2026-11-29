"""Filtertips-Schachtel: versifft, eingedellt."""
from pipeline import geo, wear
from labels.make_labels import brand_names
from ._common import label, origin_to_bottom


def build(variant: int, seed: int):
    brand = brand_names("tips")[variant % 3]
    obj = geo.rounded_box((0.06, 0.035, 0.015), bevel=0.0025, segments=2, name=f"filtertips_{variant}")
    geo.crumple(obj, strength=0.0015, seed=seed + 10 + variant)
    geo.planar_uv(obj, "Z")
    wear.apply(obj, "cream", label=label("tips", brand, 0.85, seed), edge_wear=0.7, grime=0.8,
               stains=0.5, fade=0.0, seed=seed, wear_color="paper_white", edge_radius=0.004, roughness=0.8)
    origin_to_bottom(obj)
    return obj
