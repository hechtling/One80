import hashlib, importlib, pathlib
import bpy, pytest
from helpers import fresh, triangles, median_rgb, delta_e

SIZES = {  # Meter, sortiert (gross -> klein), Toleranz 20 %
    "longpapers": (0.11, 0.045, 0.008),
    "filtertips": (0.06, 0.035, 0.015),
    "lighter": (0.08, 0.025, 0.012),
    "grinder": (0.05, 0.05, 0.04),
}


def _build(name, variant=0, seed=1):
    fresh()
    return importlib.import_module(f"models.{name}").build(variant, seed)


@pytest.mark.parametrize("name", SIZES)
def test_goods_real_world_size(name):
    obj = _build(name)
    got = sorted(obj.dimensions, reverse=True)
    for g, w in zip(got, SIZES[name]):
        assert abs(g - w) / w < 0.2, (name, got)


@pytest.mark.parametrize("name", list(SIZES) + ["price_tag"])
def test_goods_triangle_budget(name):
    assert triangles(_build(name)) <= 2000


@pytest.mark.parametrize("name", SIZES)
def test_texel_density_close_up(name, tmp_path):
    """>= 512 px pro 10 cm auf der Etikett-Seite (bei 40 cm Abstand ~3x Bildschirmpixel)."""
    from build_all import bake_model
    obj = _build(name)
    maps = bake_model(obj, name, str(tmp_path))
    assert maps["px_per_10cm"] >= 512, maps["px_per_10cm"]


@pytest.mark.parametrize("name", SIZES)
def test_variants_differ(name, tmp_path):
    from build_all import bake_model
    hashes = set()
    for v in range(3):
        maps = bake_model(_build(name, v), f"{name}_{v}", str(tmp_path))
        hashes.add(hashlib.md5(open(maps["basecolor"], "rb").read()).hexdigest())
    assert len(hashes) == 3


def test_price_tag_is_yellow(tmp_path):
    from build_all import bake_model
    from pipeline.palette import COLORS
    fresh()
    from models.price_tag import build_price
    maps = bake_model(build_price("$1", seed=1), "price_test", str(tmp_path))
    assert delta_e(median_rgb(maps["basecolor"]), COLORS["tag_yellow"]) < 15


def test_labels_render_text(tmp_path):
    from labels.make_labels import render
    from PIL import Image, ImageStat
    p = render("papers", "ROLL MODEL", str(tmp_path / "l.png"), wear=0.5)
    st = ImageStat.Stat(Image.open(p).convert("L"))
    assert st.stddev[0] > 30  # Schrift + Grafik, keine Flaeche
