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


def median_rgb(png: str):
    img = Image.open(png).convert("RGB")
    st = ImageStat.Stat(img, _covered_mask(img))
    return tuple(c / 255 for c in st.median)


def delta_e(a, b) -> float:
    """CIE76 zwischen zwei sRGB-Farben (0..1)."""
    def lab(c):
        lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for c_ in [c] for x in c_]
        X = (0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047
        Y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
        Z = (0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883
        f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
        return 116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))
    la, lb = lab(a), lab(b)
    return sum((x - y) ** 2 for x, y in zip(la, lb)) ** 0.5


def triangles(obj) -> int:
    objs = [o for o in [obj, *obj.children_recursive] if o.type == "MESH"]
    return sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
