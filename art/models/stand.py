"""Improvisierter Verkaufsstand hinter dem Kofferraum: Klapptisch, Decke, Getraenkekisten, Pappschild.

Liefert ausserdem die Ablage-Punkte (Empties slot_*) fuer Tisch, Kisten und Kofferraum.
"""
import math
import bpy
from pipeline import geo, wear
from .car import part
from ._common import label

TABLE_X, TABLE_TOP = -3.45, 0.74


def _empty(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.1
    e.location = loc
    bpy.context.collection.objects.link(e)
    return e


def build(variant: int, seed: int):
    objs = []
    metal = dict(metallic=1.0, roughness=0.45, rust=0.3, edge_wear=0.5, grime=0.6, fade=0.0, stains=0.2, edge_radius=0.03)
    table = [part("table_top", (0.8, 1.8, 0.035), (TABLE_X, 0, TABLE_TOP), "cream", bevel=0.012, grime=0.7, stains=0.6,
                  edge_wear=0.7, fade=0.2, edge_radius=0.03)]
    for i, (dx, dy) in enumerate([(-0.33, -0.82), (0.33, -0.82), (-0.33, 0.82), (0.33, 0.82)]):
        table.append(part(f"leg_{i}", (0.035, 0.035, TABLE_TOP), (TABLE_X + dx, dy, TABLE_TOP / 2), "chrome", bevel=0.01, **metal))
    t = geo.join(table, "table")
    t["bake_res"] = 1024
    objs.append(t)

    blanket = geo.rounded_box((0.95, 1.95, 0.012), bevel=0.004, segments=1, name="blanket")
    blanket.location = (TABLE_X, 0, TABLE_TOP + 0.024)
    geo.subdivide(blanket, 8)
    geo.crumple(blanket, strength=0.006, seed=seed)
    geo.planar_uv(blanket, "Z")
    wear.apply(blanket, "cream", label=label("plaid", "plaid", 0.6, seed), edge_wear=0.3, grime=0.6, stains=0.7,
               fade=0.0, seed=seed, edge_radius=0.01, roughness=0.95)
    blanket["bake_res"] = 1024
    objs.append(blanket)

    crates = []
    for i, y in enumerate((-1.35, 1.35)):
        crates.append(part(f"crate_{i}", (0.42, 0.32, 0.3), (TABLE_X - 0.05, y, 0.15), "red", bevel=0.025, rot=(0, 0, 0.15 * (i - .5)),
                           edge_wear=0.7, grime=0.7, stains=0.4, fade=0.5, roughness=0.5, edge_radius=0.03))
        crates.append(part(f"crate2_{i}", (0.42, 0.32, 0.3), (TABLE_X - 0.05, y, 0.45), "orange_yellow", bevel=0.025,
                           rot=(0, 0, -0.1 * (i - .5)), edge_wear=0.7, grime=0.7, stains=0.4, fade=0.5, roughness=0.5, edge_radius=0.03))
    c = geo.join(crates, "crates")
    c["bake_res"] = 1024
    objs.append(c)

    sign = geo.rounded_box((0.012, 0.5, 0.34), bevel=0.003, segments=1, name="sign")
    geo.planar_uv(sign, "X", flip_u=True)
    wear.apply(sign, "wood", label=label("cardboard", "OPEN|NO CREDIT. NO CARDS.|NO CREDIT CARDS.", 0.7, seed),
               edge_wear=0.6, grime=0.6, stains=0.4, fade=0.0, seed=seed + 3, edge_radius=0.01, roughness=0.9)
    sign.location = (TABLE_X - 0.48, -0.55, 0.17)
    sign.rotation_euler = (0, math.radians(-14), 0)
    sign["bake_res"] = 1024
    objs.append(sign)

    for name, size, loc in [("table-colonly", (0.85, 1.85, TABLE_TOP + 0.05), (TABLE_X, 0, (TABLE_TOP + 0.05) / 2)),
                            ("crates_a-colonly", (0.5, 0.42, 0.62), (TABLE_X - 0.05, -1.35, 0.31)),
                            ("crates_b-colonly", (0.5, 0.42, 0.62), (TABLE_X - 0.05, 1.35, 0.31))]:
        col = geo.rounded_box(size, bevel=0.01, segments=1, name=name)
        col.location = loc
        objs.append(col)

    top = TABLE_TOP + 0.03
    k = 0
    for ix in range(2):
        for iy in range(6):
            objs.append(_empty(f"slot_table_{k:02d}", (TABLE_X - 0.2 + ix * 0.4, -0.75 + iy * 0.3, top)))
            k += 1
    for i, y in enumerate((-1.35, 1.35)):
        for j in range(2):
            objs.append(_empty(f"slot_crate_{i * 2 + j:02d}", (TABLE_X - 0.05, y - 0.08 + j * 0.16, 0.6)))
    k = 0
    for ix in range(2):
        for iy in range(4):
            objs.append(_empty(f"slot_trunk_{k:02d}", (-2.25 + ix * 0.45, -0.6 + iy * 0.4, 0.5)))
            k += 1
    return objs
