import math
import bpy  # noqa: F401  (stellt mathutils bereit)
from mathutils import Vector
from helpers import fresh, triangles


def _bounds(root):
    pts = [o.matrix_world @ Vector(c) for o in [root, *root.children_recursive]
           if o.type == "MESH" and not o.name.endswith("-colonly") for c in o.bound_box]
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    return [h - l for h, l in zip(hi, lo)]


def _car():
    fresh()
    from models.car import build
    return build(0, 7)


def test_car_size():
    dims = _bounds(_car())
    for g, w in zip(dims, (5.2, 1.9, 1.4)):
        assert abs(g - w) / w < 0.1, dims


def test_car_has_collision():
    root = _car()
    assert any(o.name.endswith("-colonly") for o in root.children_recursive)


def test_car_triangle_budget():
    assert triangles(_car()) <= 40000


def test_trunk_open():
    root = _car()
    lid = next(o for o in root.children_recursive if o.name.startswith("trunk_lid"))
    assert 60 <= abs(math.degrees(lid.rotation_euler.y)) <= 80


def test_stand_has_slots():
    fresh()
    from models.stand import build
    objs = build(0, 7)
    slots = [o for o in objs if o.type == "EMPTY" and o.name.startswith("slot_")]
    assert len(slots) >= 24
    assert any(o.name.startswith("slot_trunk") for o in slots)
