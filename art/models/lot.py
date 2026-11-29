"""Ghetto-Parkplatz am Abend: Asphalt mit Pfuetzen, Backsteinwand mit Schild, Laterne, Container,
Betonbarrieren mit Warnstreifen. Unsichtbare Kollisionskoerper (-colonly) begrenzen den Spielbereich.
"""
import math, random
import bpy, bmesh
from pipeline import geo, wear
from .car import part, _apply
from ._common import label


def _collider(name, size, loc):
    o = geo.rounded_box(size, bevel=0.01, segments=1, name=f"{name}-colonly")
    o.location = loc
    return o


def _puddle(i, x, y, r, seed):
    rnd = random.Random(seed + i)
    me = bpy.data.meshes.new(f"puddle_{i}")
    bm = bmesh.new()
    n = 28
    center = bm.verts.new((0, 0, 0))
    ring = []
    phase = [rnd.uniform(0, 6.28) for _ in range(3)]
    for k in range(n):
        a = k / n * 2 * math.pi
        rr = r * (1 + .25 * math.sin(2 * a + phase[0]) + .15 * math.sin(3 * a + phase[1]) + .1 * math.sin(5 * a + phase[2]))
        ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a) * .7, 0)))
    for k in range(n):
        bm.faces.new((center, ring[k], ring[(k + 1) % n]))
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(f"puddle_{i}", me)
    bpy.context.collection.objects.link(o)
    o.location = (x, y, 0.004)
    o.rotation_euler.z = rnd.uniform(0, 3.14)
    mat = bpy.data.materials.get("puddle") or bpy.data.materials.new("puddle")
    o.data.materials.append(mat)
    return o


def build(variant: int, seed: int):
    objs = []
    ground = geo.rounded_box((16, 16, 0.2), bevel=0.01, segments=1, name="ground")
    ground.location = (-1.5, 0, -0.1)
    geo.planar_uv(ground, "Z")
    wear.tiled(ground, label("asphalt", "asphalt", 0.0, seed), (8, 8), roughness=0.85)
    objs.append(ground)

    wall = geo.rounded_box((0.4, 16, 4.2), bevel=0.02, segments=1, name="wall")
    wall.location = (4.5, 0, 2.1)
    geo.planar_uv(wall, "X")
    wear.tiled(wall, label("brick", "brick", 0.0, seed), (8, 4.2), roughness=0.9)
    objs.append(wall)

    sign = geo.rounded_box((0.03, 1.7, 0.75), bevel=0.01, segments=2, name="wallsign")
    geo.planar_uv(sign, "X", flip_u=True)
    wear.apply(sign, "cream", label=label("wallsign", "NO LOITERING|LOITERING: $5 / HOUR|ASK INSIDE", 0.5, seed),
               edge_wear=0.7, grime=0.5, stains=0.3, rust=0.3, fade=0.0, seed=seed, edge_radius=0.02, roughness=0.5,
               metallic=0.3, wear_color="chrome")
    sign.location = (4.28, -1.2, 2.5)
    sign.rotation_euler = (math.radians(2), 0, 0)
    _apply(sign)
    sign["bake_res"] = 1024
    objs.append(sign)

    lines = []
    for k, y in enumerate((-1.5, 1.5)):
        lines.append(part(f"line_{k}", (5.4, 0.1, 0.006), (0.2, y, 0.003), "orange_yellow", bevel=0.002, seg=1,
                          fade=0.7, grime=0.6, edge_wear=0.3, stains=0.3, edge_radius=0.01))
    for k, (x, y, r) in enumerate([(-1.0, -0.4, .55), (0.9, 0.5, .4), (-4.9, 1.9, .5)]):
        st = part(f"oil_{k}", (r * 2, r * 1.4, 0.004), (x, y, 0.002), "ink", bevel=0.002, seg=1, fade=0.0, grime=0.0,
                  edge_wear=0.0, stains=0.0, roughness=0.3)
        lines.append(st)
    ln = geo.join(lines, "markings")
    ln["bake_res"] = 512
    objs.append(ln)

    for i, (x, y, r) in enumerate([(-4.4, -1.2, .7), (-2.0, -2.3, .55), (-5.8, 1.4, .6), (0.4, 2.3, .8), (-3.1, 2.6, .45)]):
        objs.append(_puddle(i, x, y, r, seed))

    barriers = []
    for side, y in (("s", -3.85), ("n", 3.85)):
        for k, x in enumerate([-6.4, -4.2, -2.0, 0.2, 2.4]):
            if side == "n" and k == 4:
                continue  # dort steht der Container
            barriers.append(part(f"bar_{side}{k}", (2.05, 0.5, 0.8), (x, y, 0.4), "cream", bevel=0.08, fade=0.3, grime=0.5,
                                 stains=0.3, edge_wear=0.8, edge_radius=0.06, rot=(0, 0, math.radians(random.Random(k).uniform(-4, 4)))))
    for k, y in enumerate([-2.6, -0.4, 1.8, 3.0]):
        barriers.append(part(f"bar_w{k}", (0.5, 2.05, 0.8), (-7.2, y if k < 3 else 3.2, 0.4), "cream", bevel=0.08, fade=0.3,
                             grime=0.5, stains=0.3, edge_wear=0.8, edge_radius=0.06))
    b = geo.join(barriers, "barriers")
    b["bake_res"] = 2048
    objs.append(b)

    bands = []
    for k, x in enumerate([-6.4, -4.2, -2.0, 0.2, 2.4]):
        band = geo.rounded_box((1.7, 0.02, 0.16), bevel=0.005, segments=1, name=f"band_{k}")
        geo.planar_uv(band, "Y")
        band.location = (x, -3.59, 0.55)
        _apply(band)
        bands.append(band)
    hb = geo.join(bands, "hazard_bands")
    wear.apply(hb, "tag_yellow", label=label("hazard", "hazard", 0.6, seed), edge_wear=0.5, grime=0.6, stains=0.3,
               fade=0.0, seed=seed, edge_radius=0.01)
    hb["bake_res"] = 1024
    objs.append(hb)

    dump = [
        part("dump_body", (1.9, 1.1, 1.15), (2.6, 3.35, 0.62), "green_dark", bevel=0.06, rust=0.5, fade=0.3, grime=0.8,
             stains=0.5, edge_wear=0.8),
        part("dump_lid", (1.95, 1.15, 0.08), (2.6, 3.35, 1.24), "ink", bevel=0.03, grime=0.6, edge_wear=0.5, fade=0.2, stains=0.3),
    ]
    stripe = geo.rounded_box((1.92, 0.02, 0.18), bevel=0.005, segments=1, name="dump_stripe")
    geo.planar_uv(stripe, "Y")
    stripe.location = (2.6, 2.79, 0.95)
    _apply(stripe)
    wear.apply(stripe, "tag_yellow", label=label("hazard", "hazard", 0.6, seed + 1), edge_wear=0.5, grime=0.6,
               stains=0.3, fade=0.0, seed=seed + 1, edge_radius=0.01)
    dump.append(stripe)
    d = geo.join(dump, "dumpster")
    d["bake_res"] = 1024
    objs.append(d)

    lamp = [
        part("lamp_post", (0.14, 0.14, 4.6), (-2.3, 3.0, 2.3), "green_dark", bevel=0.03, rust=0.4, grime=0.6, edge_wear=0.6, fade=0.3),
        part("lamp_arm", (0.08, 1.1, 0.08), (-2.3, 2.5, 4.5), "green_dark", bevel=0.02, rust=0.4, grime=0.6, edge_wear=0.6, fade=0.3),
        part("lamp_head", (0.32, 0.55, 0.14), (-2.3, 2.0, 4.45), "ink", bevel=0.04, grime=0.5, edge_wear=0.5, fade=0.2),
        part("lamp_glass", (0.26, 0.45, 0.03), (-2.3, 2.0, 4.37), "orange_yellow", bevel=0.01, seg=1, grime=0.3, edge_wear=0.0,
             fade=0.0, roughness=0.2),
    ]
    lp = geo.join(lamp, "lamp")
    lp["bake_res"] = 512
    objs.append(lp)
    le = bpy.data.objects.new("light_street", None)
    le.location = (-2.3, 2.0, 4.3)
    bpy.context.collection.objects.link(le)
    objs.append(le)

    objs += [
        _collider("bound_s", (12.0, 0.5, 2.0), (-1.5, -3.85, 1.0)),
        _collider("bound_n", (12.0, 0.5, 2.0), (-1.5, 3.85, 1.0)),
        _collider("bound_w", (0.5, 8.2, 2.0), (-7.2, 0, 1.0)),
        _collider("bound_e", (0.8, 8.2, 4.0), (4.35, 0, 2.0)),
        _collider("lamp", (0.2, 0.2, 4.6), (-2.3, 3.0, 2.3)),
    ]
    return objs
