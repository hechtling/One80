import bpy
from PIL import Image, ImageStat


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _covered_mask(img):
    """Maske der belegten Pixel (ungenutzte UV-Flaeche bleibt beim Backen exakt schwarz)."""
    return img.convert("L").point(lambda v: 255 if v > 0 else 0)


def color_std(png: str) -> float:
    """Mittlere Standardabweichung der RGB-Kanaele (0..1), nur belegte Pixel."""
    img = Image.open(png).convert("RGB")
    st = ImageStat.Stat(img, _covered_mask(img))
    return sum(st.stddev) / 3 / 255


def mean_rgb(png: str):
    img = Image.open(png).convert("RGB")
    st = ImageStat.Stat(img, _covered_mask(img))
    return tuple(c / 255 for c in st.mean)
