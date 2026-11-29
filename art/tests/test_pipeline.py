import pathlib, re
from PIL import Image
from helpers import fresh, color_std

MODELS = pathlib.Path(__file__).resolve().parents[1] / "models"


def test_rounded_box_has_bevel():
    fresh()
    from pipeline.geo import rounded_box
    obj = rounded_box((0.4, 0.2, 0.1), bevel=0.01)
    assert len(obj.data.vertices) > 8
    for got, want in zip(obj.dimensions, (0.4, 0.2, 0.1)):
        assert abs(got - want) / want < 0.01


def test_crumple_moves_vertices():
    fresh()
    from pipeline.geo import rounded_box, crumple
    obj = rounded_box((0.1, 0.05, 0.01), bevel=0.002)
    before = [v.co.copy() for v in obj.data.vertices]
    crumple(obj, strength=0.003, seed=1)
    moved = sum((v.co - b).length > 1e-5 for v, b in zip(obj.data.vertices, before))
    assert moved > len(before) * 0.3


def _baked(tmp_path, **wear_kw):
    from pipeline.geo import rounded_box
    from pipeline import wear, bake
    fresh()
    obj = rounded_box((0.3, 0.3, 0.3), bevel=0.02)
    wear.apply(obj, "green", seed=3, **wear_kw)
    return bake.bake_textures(obj, res=128, out_dir=str(tmp_path))


def test_wear_changes_color(tmp_path):
    maps = _baked(tmp_path, edge_wear=0.6, grime=0.5, stains=0.5, fade=0.2)
    assert color_std(maps["basecolor"]) > 0.02


def test_no_wear_is_flat(tmp_path):
    maps = _baked(tmp_path, edge_wear=0, grime=0, stains=0, fade=0)
    assert color_std(maps["basecolor"]) < 0.01


def test_bake_writes_three_maps(tmp_path):
    maps = _baked(tmp_path, edge_wear=0.3, grime=0.3, stains=0, fade=0)
    assert set(maps) == {"basecolor", "roughness", "normal"}
    for p in maps.values():
        assert Image.open(p).size == (128, 128)


def test_palette_only_source():
    """Farben nur ueber Palettennamen: keine Farb-Tupel in Shader-Werten oder Farbparametern."""
    lit = re.compile(r"(default_value|color|rgb)\s*=\s*\(", re.I)
    for f in MODELS.glob("*.py"):
        assert not lit.search(f.read_text()), f"Farbliteral in {f.name}: Palette benutzen"
