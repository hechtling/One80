import subprocess, pathlib
from PIL import Image, ImageStat

ROOT = pathlib.Path(__file__).resolve().parents[2]


def test_shot_tour_writes_nonuniform_png(tmp_path):
    subprocess.run([str(ROOT / "tools/shots.sh"), "res://scenes/smoke.tscn", str(tmp_path),
                    "res://data/smoke_layout.json"], check=True, timeout=300)
    png = tmp_path / "smoke.png"
    assert png.exists()
    img = Image.open(png).convert("L")
    assert img.size == (1920, 1080)
    assert ImageStat.Stat(img).stddev[0] > 2
