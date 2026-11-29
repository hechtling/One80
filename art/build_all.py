"""Baut alle Modelle, backt Texturen, exportiert .glb nach game/assets/ und Vorschaubilder nach art/previews/.

Aufruf: python art/build_all.py [--only goods|car|stand|lot|<modellname>]
"""
import argparse, importlib, json, math, pathlib, sys, tempfile

ART = pathlib.Path(__file__).resolve().parent
ROOT = ART.parent
sys.path.insert(0, str(ART))

import bpy
from pipeline import bake

GOODS = ["longpapers", "filtertips", "lighter", "grinder"]
# Basecolor-Aufloesung, Aux-Aufloesung (Roughness/Normal)
RES = {"price": (1024, 256), "default": (2048, 512)}


def _texel(obj, res: int) -> float:
    axis = obj.get("label_axis")
    if not axis:
        return 0.0
    idx = "XYZ".index(axis)
    uv = obj.data.uv_layers["bake"].data
    w_area = uv_area = 0.0
    for p in obj.data.polygons:
        if abs(p.normal[idx]) < 0.9 or p.area <= 0:
            continue
        pts = [uv[i].uv for i in p.loop_indices]
        a = 0.0
        for i in range(len(pts)):
            x0, y0 = pts[i]
            x1, y1 = pts[(i + 1) % len(pts)]
            a += x0 * y1 - x1 * y0
        uv_area += abs(a) / 2
        w_area += p.area
    if w_area == 0:
        return 0.0
    return res * math.sqrt(uv_area / w_area) * 0.1


def _res(name: str) -> tuple[int, int]:
    return RES["price"] if name.startswith("price") else RES["default"]


def texel_density(obj, name: str) -> float:
    """Pixel pro 10 cm auf der Etikett-Seite bei der echten Back-Aufloesung (ohne zu backen)."""
    bake.ensure_uv(obj)
    return _texel(obj, _res(name)[0])


def bake_model(obj, name: str, out_dir: str, scale: float = 1.0) -> dict:
    """scale < 1 backt kleiner (nur fuer Tests)."""
    res, aux = (max(32, int(r * scale)) for r in _res(name))
    maps = bake.bake_textures(obj, res=res, out_dir=out_dir, prefix=name, aux_res=aux)
    maps["px_per_10cm"] = _texel(obj, _res(name)[0])
    return maps


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export(obj, path: pathlib.Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    bake.export_glb(obj, str(path))


def build_goods(names=None, seed: int = 7) -> list[str]:
    from PIL import Image
    previews = []
    tmp = tempfile.mkdtemp()
    for name in names or GOODS:
        mod = importlib.import_module(f"models.{name}")
        for v in range(3):
            fresh()
            obj = mod.build(v, seed)
            tag = f"{name}_{v}"
            bake_model(obj, tag, tmp)
            export(obj, ROOT / "game/assets/goods" / f"{tag}.glb")
            pv = ART / "previews" / f"{tag}.png"
            bake.preview(obj, str(pv))
            previews.append(str(pv))
            print("built", tag, flush=True)
    return previews


def build_prices(prices, seed: int = 7) -> None:
    from models.price_tag import build_price
    tmp = tempfile.mkdtemp()
    for text in prices:
        fresh()
        obj = build_price(text, seed)
        safe = "".join(ch if ch.isalnum() else "_" for ch in text)
        bake_model(obj, f"price_{safe}", tmp)
        export(obj, ROOT / "game/assets/goods" / f"price_{safe}.glb")
        print("built price", text, flush=True)


def layout_prices() -> list[str]:
    p = ROOT / "game/data/probe_layout.json"
    if not p.exists():
        from models.price_tag import PRICES
        return PRICES
    return sorted({g["price"] for g in json.loads(p.read_text())["goods"]})


def contact_sheet(paths, out: pathlib.Path, cols: int = 4) -> None:
    from PIL import Image
    ims = [Image.open(p) for p in paths]
    s = ims[0].width // 2
    rows = math.ceil(len(ims) / cols)
    sheet = Image.new("RGB", (cols * s, rows * s), (30, 30, 34))
    for i, im in enumerate(ims):
        sheet.paste(im.resize((s, s)), ((i % cols) * s, (i // cols) * s))
    sheet.save(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    a = ap.parse_args()
    if a.only in ("all", "goods"):
        pv = build_goods()
        build_prices(layout_prices())
        contact_sheet(pv, ART / "previews" / "goods_sheet.png", cols=3)
    elif a.only in GOODS:
        build_goods([a.only])
    else:
        mod = importlib.import_module(f"models.{a.only}")
        fresh()
        obj = mod.build(0, 7)
        mod.finish(obj, ROOT, bake_model, export, ART / "previews")


if __name__ == "__main__":
    main()
