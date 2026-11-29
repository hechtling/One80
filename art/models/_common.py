"""Gemeinsame Helfer fuer Modelle."""
import pathlib
from labels.make_labels import render

CACHE = pathlib.Path(__file__).resolve().parents[1] / ".cache" / "labels"


def label(kind: str, brand: str, wear: float, seed: int) -> str:
    safe = "".join(ch if ch.isalnum() else "_" for ch in brand)
    return render(kind, brand, str(CACHE / f"{kind}_{safe}_{seed}.png"), wear=wear, seed=seed)


def origin_to_bottom(obj) -> None:
    """Verschiebt die Geometrie so, dass der Ursprung mittig auf der Unterseite liegt."""
    me = obj.data
    zs = [v.co.z for v in me.vertices]
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    cx, cy, z0 = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs)
    for v in me.vertices:
        v.co.x -= cx
        v.co.y -= cy
        v.co.z -= z0
    me.update()
