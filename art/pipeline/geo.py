"""Grundformen mit Fasen und Verformungen."""
import bpy, bmesh
from mathutils import Vector, noise


def _link(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def rounded_box(size: tuple[float, float, float], bevel: float, segments: int = 3, name: str = "box"):
    """Quader mit gefasten Kanten, Ursprung in der Mitte der Unterseite? Nein: Mitte."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    b = min(bevel, min(size) * 0.49)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=segments, profile=0.5, affect="EDGES")
    bm.to_mesh(me)
    bm.free()
    obj = _link(bpy.data.objects.new(name, me))
    for p in me.polygons:
        p.use_smooth = True
    return obj


def subdivide(obj, cuts: int) -> None:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)
    bm.to_mesh(obj.data)
    bm.free()


def crumple(obj, strength: float, seed: int) -> None:
    """Knicke und Dellen: verschiebt Vertices entlang ihrer Normalen per Noise."""
    if len(obj.data.vertices) < 200:
        subdivide(obj, 3)
    off = Vector((seed * 7.31, seed * 3.17, seed * 1.93))
    scale = 1.0 / max(max(obj.dimensions), 1e-4) * 4.0
    for v in obj.data.vertices:
        n = noise.noise(v.co * scale + off)
        ridge = abs(noise.noise(v.co * scale * 2.3 + off * 2)) - 0.3
        v.co += v.normal * (n * 0.7 + ridge * 0.6) * strength
    obj.data.update()


def apply_modifiers(obj) -> None:
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
