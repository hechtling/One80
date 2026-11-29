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


def crumple(obj, strength: float, seed: int, cuts: int = 2) -> None:
    """Knicke und Dellen: verschiebt Vertices entlang ihrer Normalen per Noise."""
    if len(obj.data.vertices) < 200:
        subdivide(obj, cuts)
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


def planar_uv(obj, axis: str = "Z", name: str = "label", flip_u: bool = False) -> None:
    """Planare UV-Projektion entlang axis ueber die Objekt-Bounding-Box (0..1) in eigene UV-Ebene."""
    me = obj.data
    uv = me.uv_layers.get(name) or me.uv_layers.new(name=name)
    co = [v.co for v in me.vertices]
    ax = {"X": (1, 2), "Y": (0, 2), "Z": (0, 1)}[axis]
    lo = [min(c[i] for c in co) for i in ax]
    hi = [max(c[i] for c in co) for i in ax]
    for loop in me.loops:
        c = me.vertices[loop.vertex_index].co
        u = (c[ax[0]] - lo[0]) / max(hi[0] - lo[0], 1e-6)
        v = (c[ax[1]] - lo[1]) / max(hi[1] - lo[1], 1e-6)
        uv.data[loop.index].uv = (1 - u if flip_u else u, v)
    obj["label_axis"] = axis


def join(objs, name: str):
    """Fuegt Mesh-Objekte zu einem zusammen (Materialien bleiben als Slots)."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def cylinder(radius: float, depth: float, verts: int = 24, bevel: float = 0.0, name: str = "cyl"):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=radius, radius2=radius, depth=depth)
    if bevel > 0:
        rim = [e for e in bm.edges if not e.is_manifold or abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=2, affect="EDGES")
    bm.to_mesh(me)
    bm.free()
    obj = _link(bpy.data.objects.new(name, me))
    for p in me.polygons:
        p.use_smooth = True
    return obj


def dog_ear(obj, corner: tuple[int, int], size: float, angle: float) -> None:
    """Knickt eine Ecke hoch (Eselsohr). corner = (+-1, +-1) in X/Y, size = Kantenlaenge des Knicks in Metern."""
    from mathutils import Matrix, Vector
    me = obj.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    cx = max(xs) if corner[0] > 0 else min(xs)
    cy = max(ys) if corner[1] > 0 else min(ys)
    # Knicklinie: Diagonale im Abstand size von der Ecke
    axis = Vector((-corner[1], corner[0], 0)).normalized()
    inward = Vector((-corner[0], -corner[1], 0)).normalized()
    pivot = Vector((cx, cy, 0)) + inward * size * 0.7071
    rot = Matrix.Rotation(angle, 4, axis)
    for v in me.vertices:
        d = (Vector((v.co.x, v.co.y, 0)) - pivot).dot(-inward)
        if d > 0:
            local = v.co - Vector((pivot.x, pivot.y, v.co.z * 0))
            v.co = (rot @ local) + Vector((pivot.x, pivot.y, 0))
    me.update()
