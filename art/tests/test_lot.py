import bpy  # noqa: F401
from mathutils import Vector
from helpers import fresh, triangles

AREA = (-7.0, 4.0, -3.6, 3.6)  # x0, x1, y0, y1 des Spielbereichs


def _lot():
    fresh()
    from models.lot import build
    return build(0, 7)


def _bounds_xy(o):
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return min(p.x for p in pts), max(p.x for p in pts), min(p.y for p in pts), max(p.y for p in pts)


def test_lot_size():
    ground = next(o for o in _lot() if o.name == "ground")
    assert ground.dimensions.x >= 14 and ground.dimensions.y >= 14


def test_lot_has_puddle_material():
    objs = _lot()
    mats = {s.material.name for o in objs if o.type == "MESH" for s in o.material_slots}
    assert "puddle" in mats
    assert sum(1 for o in objs if o.name.startswith("puddle")) >= 3


def test_lot_has_light_empty():
    assert any(o.type == "EMPTY" and o.name == "light_street" for o in _lot())


def test_lot_triangle_budget():
    assert sum(triangles(o) for o in _lot() if o.type == "MESH") <= 60000


def test_boundary_closed():
    """Jeder Punkt auf dem Rand des Spielbereichs (alle 0.25 m) liegt in einem Kollisionskoerper."""
    boxes = [_bounds_xy(o) for o in _lot() if o.name.endswith("-colonly")]
    x0, x1, y0, y1 = AREA
    pts = []
    n = 0
    while n * 0.25 <= (x1 - x0):
        pts += [(x0 + n * 0.25, y0), (x0 + n * 0.25, y1)]
        n += 1
    n = 0
    while n * 0.25 <= (y1 - y0):
        pts += [(x0, y0 + n * 0.25), (x1, y0 + n * 0.25)]
        n += 1
    for x, y in pts:
        assert any(a - .01 <= x <= b + .01 and c - .01 <= y <= d + .01 for a, b, c, d in boxes), (x, y)
