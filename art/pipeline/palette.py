"""Feste Farbpalette (einzige Quelle fuer Farben). Werte in sRGB 0..1.

Grundton nach Referenzbild 1: Gruen, Creme, Gelb-Orange, rote Akzente.
"""

def _hex(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


COLORS: dict[str, tuple[float, float, float]] = {
    "green": _hex("2f7a55"),
    "green_dark": _hex("1d4a37"),
    "cream": _hex("e9dfc4"),
    "orange_yellow": _hex("f2a72e"),
    "red": _hex("c8382e"),
    "asphalt": _hex("3a3a3f"),
    "rust": _hex("8a4a26"),
    "paper_white": _hex("f1ece0"),
    "tag_yellow": _hex("f7d43a"),
    "ink": _hex("1b1a1f"),
    "brick": _hex("8c4a3c"),
    "grime": _hex("4a3b2a"),
    "pink": _hex("e8508f"),
    "cyan": _hex("33b6c9"),
    "purple": _hex("6a4aa0"),
    "chrome": _hex("b8bcc2"),
    "wood": _hex("9c6b43"),
}


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def linear(name: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    """Farbe fuer Blender-Shader (linear, RGBA)."""
    r, g, b = COLORS[name]
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)
