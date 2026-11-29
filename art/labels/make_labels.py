"""Etiketten, Preisschilder und Schilder als PNG (Pillow + Oswald).

Alle Marken sind erfunden. Farben nur aus der Palette.
"""
import math, random, pathlib
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops, ImageEnhance

from pipeline.palette import COLORS

FONT = str(pathlib.Path(__file__).resolve().parents[1] / "fonts" / "Oswald.ttf")


def c(name: str, a: int = 255) -> tuple[int, int, int, int]:
    r, g, b = COLORS[name]
    return (round(r * 255), round(g * 255), round(b * 255), a)


def font(size: int, weight: str = "Bold") -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(FONT, size)
    f.set_variation_by_name(weight)
    return f


def fit_font(text: str, max_w: int, max_h: int, weight: str = "Bold") -> ImageFont.FreeTypeFont:
    size = max_h
    while size > 8:
        f = font(size, weight)
        x0, y0, x1, y1 = f.getbbox(text)
        if x1 - x0 <= max_w and y1 - y0 <= max_h:
            return f
        size -= 2
    return font(8, weight)


def text(d: ImageDraw.ImageDraw, xy, s: str, f, fill, stroke=None, sw=0, misprint=None, anchor="mm"):
    """Text mit Kontur; misprint=(dx, dy, farbe) druckt eine versetzte Farbschicht darunter."""
    if misprint:
        dx, dy, col = misprint
        d.text((xy[0] + dx, xy[1] + dy), s, font=f, fill=col, anchor=anchor)
    d.text(xy, s, font=f, fill=fill, stroke_width=sw, stroke_fill=stroke, anchor=anchor)


# ---------------------------------------------------------------- Abnutzung

def wear(img: Image.Image, amount: float, seed: int) -> Image.Image:
    """Verblassen, Kratzer, Knickfalten, Fettflecken, schmutzige Raender."""
    rnd = random.Random(seed)
    w, h = img.size
    img = img.convert("RGBA")
    if amount <= 0:
        return img
    # Verblassen (Sonne): entsaettigen + aufhellen
    img = ImageEnhance.Color(img).enhance(1 - 0.25 * amount)
    img = Image.blend(img, Image.new("RGBA", img.size, c("cream")), 0.12 * amount)
    over = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    # Knickfalten: helle, leicht schraege Linien
    for _ in range(int(2 + 4 * amount)):
        x = rnd.uniform(0, w)
        d.line([(x, 0), (x + rnd.uniform(-w * .1, w * .1), h)], fill=(255, 250, 235, int(70 * amount)), width=max(2, w // 300))
    # Kratzer
    for _ in range(int(40 * amount)):
        x, y = rnd.uniform(0, w), rnd.uniform(0, h)
        L, a = rnd.uniform(w * .02, w * .12), rnd.uniform(0, math.pi)
        d.line([(x, y), (x + L * math.cos(a), y + L * math.sin(a))], fill=(255, 250, 240, int(90 * amount)), width=1)
    # Fettflecken: unregelmaessige Kleckse aus mehreren Kreisen, weich
    stain = Image.new("L", img.size, 0)
    sd = ImageDraw.Draw(stain)
    for _ in range(int(1 + 3 * amount)):
        cx, cy, r = rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(min(w, h) * .06, min(w, h) * .2)
        for _ in range(9):
            a, dist = rnd.uniform(0, 6.28), rnd.uniform(0, r)
            rr = r * rnd.uniform(.3, .7)
            x, y = cx + dist * math.cos(a), cy + dist * math.sin(a)
            sd.ellipse([x - rr, y - rr, x + rr, y + rr], fill=int(130 * amount))
    over = over.filter(ImageFilter.GaussianBlur(1.2))
    img = Image.alpha_composite(img, over)
    stain = stain.filter(ImageFilter.GaussianBlur(min(w, h) * .015))
    sl = Image.new("RGBA", img.size, c("grime"))
    sl.putalpha(stain)
    img = Image.alpha_composite(img, sl)
    # Schmutzige Raender
    edge = Image.new("L", img.size, 0)
    ed = ImageDraw.Draw(edge)
    bw = int(min(w, h) * 0.12)
    for i in range(bw):
        ed.rectangle([i, i, w - 1 - i, h - 1 - i], outline=int(150 * amount * (1 - i / bw) ** 2))
    noise = Image.effect_noise(img.size, 60).point(lambda v: v)
    edge = ImageChops.multiply(edge, noise.point(lambda v: min(255, v * 2)))
    dirt = Image.new("RGBA", img.size, c("grime"))
    dirt.putalpha(edge)
    img = Image.alpha_composite(img, dirt)
    # Korn
    grain = Image.effect_noise(img.size, 18).convert("RGBA")
    grain.putalpha(int(20 * amount))
    return Image.alpha_composite(img, grain)


# ---------------------------------------------------------------- Marken

BRANDS = {
    "papers": {
        "ROLL MODEL": dict(bg="red", fg="cream", accent="orange_yellow", tag="KING SIZE-ISH", sub="32 LEAVES · SLOW-ISH BURN"),
        "PAPE DADDY": dict(bg="purple", fg="tag_yellow", accent="pink", tag="EXTRA LONG*", sub="*COMPARED TO SHORT ONES"),
        "KING SLIM-ISH": dict(bg="green", fg="cream", accent="tag_yellow", tag="ULTRA THIN", sub="WAS: 40 LEAVES · NOW: 32"),
    },
    "tips": {
        "FILTA": dict(bg="cream", fg="red", accent="green", tag="50 TIPS", sub="UNBLEACHED (MOSTLY)"),
        "LIL TIPS": dict(bg="cyan", fg="ink", accent="cream", tag="PERFORATED", sub="BY HAND. BY WHO? DON'T ASK"),
        "MEGA TIP": dict(bg="orange_yellow", fg="ink", accent="red", tag="WIDE BOY", sub="FITS MOST STUFF"),
    },
    "lighter": {
        "FLAMEZ 4 LESS": dict(bg="pink", fg="cream", accent="ink", tag="CHILD-RESISTANT-ISH", sub=""),
        "SPARKY": dict(bg="cyan", fg="ink", accent="cream", tag="WORKS 9/10 TIMES", sub=""),
        "HOT DEAL": dict(bg="orange_yellow", fg="red", accent="ink", tag="NOW 20% FIRE", sub=""),
    },
    "grinder": {
        "GRIND-O-MATIC": dict(bg="green", fg="cream", accent="tag_yellow", tag="4 PIECE*", sub="*3 INCLUDED"),
        "SHREDDY": dict(bg="red", fg="cream", accent="ink", tag="SHARP-ISH TEETH", sub=""),
        "MR. GRIND": dict(bg="purple", fg="tag_yellow", accent="cream", tag="EST. LAST TUESDAY", sub=""),
    },
}


def brand_names(kind: str) -> list[str]:
    return list(BRANDS[kind])


def _stripes(d, w, h, col, n=6, slope=0.6):
    step = w / n
    for i in range(-n, n * 2):
        x = i * step
        d.polygon([(x, h), (x + step * .45, h), (x + step * .45 + h * slope, 0), (x + h * slope, 0)], fill=col)


def _papers(brand, b, rnd):
    w, h = 1024, 420
    img = Image.new("RGBA", (w, h), c(b["bg"]))
    d = ImageDraw.Draw(img)
    d.rectangle([0, h * .70, w, h], fill=c(b["accent"]))
    _stripes(d, w, int(h * .30), c(b["accent"], 70), n=10)
    f = fit_font(brand, int(w * .86), int(h * .42))
    text(d, (w / 2, h * .42), brand, f, c(b["fg"]), stroke=c("ink"), sw=6,
         misprint=(rnd.randint(4, 9), rnd.randint(-5, 5), c(b["accent"])))
    text(d, (w / 2, h * .80), b["tag"], fit_font(b["tag"], int(w * .7), int(h * .14)), c("ink"))
    text(d, (w / 2, h * .93), b["sub"], fit_font(b["sub"], int(w * .8), int(h * .07), "Medium"), c("ink"))
    d.rectangle([6, 6, w - 7, h - 7], outline=c("ink"), width=8)
    return img


def _tips(brand, b, rnd):
    w, h = 1024, 600
    img = Image.new("RGBA", (w, h), c(b["bg"]))
    d = ImageDraw.Draw(img)
    d.ellipse([w * .62, -h * .25, w * 1.25, h * .55], fill=c(b["accent"]))
    f = fit_font(brand, int(w * .8), int(h * .38))
    text(d, (w * .45, h * .38), brand, f, c(b["fg"]), stroke=c("ink"), sw=6,
         misprint=(rnd.randint(3, 8), rnd.randint(3, 8), c(b["accent"])))
    d.rectangle([0, h * .64, w, h * .82], fill=c("ink"))
    text(d, (w / 2, h * .73), b["tag"], fit_font(b["tag"], int(w * .6), int(h * .14)), c(b["bg"]))
    text(d, (w / 2, h * .91), b["sub"], fit_font(b["sub"], int(w * .85), int(h * .1), "Medium"), c("ink"))
    d.rectangle([6, 6, w - 7, h - 7], outline=c("ink"), width=8)
    return img


def _lighter(brand, b, rnd):
    w, h = 330, 1024  # hochkant
    img = Image.new("RGBA", (w, h), c(b["bg"]))
    d = ImageDraw.Draw(img)
    for y in range(0, h, 90):
        d.rectangle([0, y, w, y + 18], fill=c(b["accent"], 40))
    rot = Image.new("RGBA", (h, w), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rot)
    text(rd, (h * .45, w * .42), brand, fit_font(brand, int(h * .8), int(w * .55)), c(b["fg"]), stroke=c(b["accent"]), sw=5,
         misprint=(rnd.randint(3, 7), rnd.randint(3, 7), c("ink", 160)))
    text(rd, (h * .45, w * .82), b["tag"], fit_font(b["tag"], int(h * .7), int(w * .16)), c(b["accent"]))
    img.alpha_composite(rot.rotate(90, expand=True))
    return img


def _grinder(brand, b, rnd):
    s = 512
    img = Image.new("RGBA", (s, s), c(b["bg"]))
    d = ImageDraw.Draw(img)
    d.ellipse([20, 20, s - 20, s - 20], fill=c(b["accent"]))
    d.ellipse([46, 46, s - 46, s - 46], fill=c(b["bg"]))
    text(d, (s / 2, s * .46), brand, fit_font(brand, int(s * .7), int(s * .22)), c(b["fg"]), stroke=c("ink"), sw=4,
         misprint=(rnd.randint(2, 6), rnd.randint(2, 6), c(b["accent"])))
    text(d, (s / 2, s * .64), b["tag"], fit_font(b["tag"], int(s * .6), int(s * .08)), c(b["fg"]))
    return img


def _price(price, rnd):
    """Gelber Karton, Preis mit dickem Filzstift von Hand (Wackel-Schrift)."""
    w, h = 640, 448
    img = Image.new("RGBA", (w, h), c("tag_yellow"))
    d = ImageDraw.Draw(img)
    # Karton-Struktur
    for _ in range(300):
        x, y = rnd.uniform(0, w), rnd.uniform(0, h)
        d.point((x, y), fill=c("orange_yellow", 120))
    f = fit_font(price, int(w * .8), int(h * .58), "SemiBold")
    tw = sum(f.getlength(ch) for ch in price)
    x = (w - tw) / 2
    for ch in price:
        glyph = Image.new("RGBA", (int(f.size * 1.4), int(f.size * 1.6)), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glyph)
        gd.text((glyph.width / 2, glyph.height / 2), ch, font=f, fill=c("ink"), anchor="mm",
                stroke_width=3, stroke_fill=c("ink"))
        glyph = glyph.rotate(rnd.uniform(-9, 9), resample=Image.BICUBIC)
        gx = int(x + f.getlength(ch) / 2 - glyph.width / 2 + rnd.uniform(-4, 4))
        gy = int(h * .47 - glyph.height / 2 + rnd.uniform(-10, 10))
        img.alpha_composite(glyph, (gx, gy))
        x += f.getlength(ch) * rnd.uniform(0.92, 1.02)
    # Unterstrich, schief
    y = h * .82 + rnd.uniform(-8, 8)
    d.line([(w * .18, y), (w * .82, y + rnd.uniform(-14, 14))], fill=c("ink"), width=9)
    d.rectangle([3, 3, w - 4, h - 4], outline=c("orange_yellow"), width=6)
    return img


def _plaid(_, rnd):
    """Karierte Picknickdecke rot/creme."""
    s = 1024
    img = Image.new("RGBA", (s, s), c("cream"))
    d = ImageDraw.Draw(img)
    step = s // 8
    for i in range(0, s, step):
        d.rectangle([i, 0, i + step // 2, s], fill=c("red", 150))
        d.rectangle([0, i, s, i + step // 2], fill=c("red", 150))
        d.line([(i + step * .75, 0), (i + step * .75, s)], fill=c("green_dark", 120), width=6)
        d.line([(0, i + step * .75), (s, i + step * .75)], fill=c("green_dark", 120), width=6)
    return img


def _cardboard(msg, rnd):
    """Pappschild, mit Edding beschriftet. msg: Zeilen mit | getrennt."""
    w, h = 900, 600
    img = Image.new("RGBA", (w, h), c("wood"))
    d = ImageDraw.Draw(img)
    for y in range(0, h, 9):
        d.line([(0, y), (w, y)], fill=c("orange_yellow", 25), width=3)
    lines = msg.split("|")
    y = h * .22
    for i, line in enumerate(lines):
        size = int(h * (.34 if i == 0 else .1))
        f = fit_font(line, int(w * .86), size, "SemiBold")
        col = c("red") if i == 0 else c("ink")
        for dx, dy in ((0, 0), (2, 1)):
            d.text((w / 2 + dx + rnd.uniform(-6, 6), y + dy), line, font=f, fill=col, anchor="mm")
        y += size * 1.05 + 10
    return img


def _asphalt(_, rnd):
    """Kachelbare Asphalt-Textur (2 x 2 m): Korn, helle Splitt-Punkte, dunkle Flicken, feine Risse."""
    s = 1024
    img = Image.new("RGBA", (s, s), c("asphalt"))
    blot = Image.effect_noise((s // 16, s // 16), 40).resize((s, s), Image.BICUBIC)
    dark = Image.new("RGBA", (s, s), c("ink"))
    dark.putalpha(blot.point(lambda v: max(0, v - 110)))
    img = Image.alpha_composite(img, dark)
    d = ImageDraw.Draw(img)
    for _ in range(9000):
        x, y, r = rnd.uniform(0, s), rnd.uniform(0, s), rnd.uniform(.8, 2.6)
        col = c("chrome", rnd.randint(40, 120)) if rnd.random() < .6 else c("ink", 160)
        d.ellipse([x - r, y - r, x + r, y + r], fill=col)
    for _ in range(5):
        x, y = rnd.uniform(0, s), rnd.uniform(0, s)
        a = rnd.uniform(0, 6.28)
        pts = [(x, y)]
        for _ in range(14):
            a += rnd.uniform(-.7, .7)
            x, y = x + 18 * math.cos(a), y + 18 * math.sin(a)
            pts.append((x % s, y % s) if 0 <= x < s and 0 <= y < s else (x, y))
        d.line(pts, fill=c("ink", 200), width=3)
    grain = Image.effect_noise((s, s), 30).convert("RGBA")
    grain.putalpha(28)
    return Image.alpha_composite(img, grain)


def _brick(_, rnd):
    """Kachelbare Backsteinwand (2 x 1 m): Steine 25 x 6.5 cm, Fugen, Farbstreuung."""
    w, h = 1024, 512
    img = Image.new("RGBA", (w, h), c("cream"))
    img = Image.blend(img, Image.new("RGBA", (w, h), c("asphalt")), 0.45)
    d = ImageDraw.Draw(img)
    bw, bh, gap = w / 8, h / 15.4, 5
    for row in range(16):
        off = (bw / 2) if row % 2 else 0
        for col in range(-1, 9):
            x0, y0 = col * bw + off + gap / 2, row * bh + gap / 2
            base = COLORS["brick"]
            k = rnd.uniform(.72, 1.12)
            tint = tuple(min(255, int(v * 255 * k)) for v in base)
            if rnd.random() < .08:
                tint = tuple(int(v * 255 * .55) for v in COLORS["grime"])
            d.rounded_rectangle([x0, y0, x0 + bw - gap, y0 + bh - gap], radius=4, fill=tint + (255,))
    grain = Image.effect_noise((w, h), 40).convert("RGBA")
    grain.putalpha(30)
    return Image.alpha_composite(img, grain)


def _hazard(_, rnd):
    s = 512
    img = Image.new("RGBA", (s, s), c("tag_yellow"))
    d = ImageDraw.Draw(img)
    _stripes(d, s, s, c("ink"), n=4, slope=1.0)
    return img


def _wallsign(msg, rnd):
    """Blechschild an der Wand: creme, roter Rand, rote Ueberschrift."""
    w, h = 1024, 448
    img = Image.new("RGBA", (w, h), c("cream"))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([10, 10, w - 10, h - 10], radius=30, outline=c("red"), width=22)
    lines = msg.split("|")
    text(d, (w / 2, h * .36), lines[0], fit_font(lines[0], int(w * .82), int(h * .34)), c("red"))
    y = h * .62
    for line in lines[1:]:
        text(d, (w / 2, y), line, fit_font(line, int(w * .8), int(h * .13), "SemiBold"), c("ink"))
        y += h * .16
    for x, y in ((40, 40), (w - 40, 40), (40, h - 40), (w - 40, h - 40)):
        d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=c("chrome"))
    return img


def render(kind: str, brand: str, out: str, *, wear: float, seed: int = 0) -> str:
    """kind in papers/tips/lighter/grinder/price. Bei price ist brand der Preistext."""
    rnd = random.Random(hash((kind, brand, seed)) & 0xFFFF)
    if kind == "price":
        img = _price(brand, rnd)
    else:
        makers = {"plaid": _plaid, "cardboard": _cardboard, "asphalt": _asphalt, "brick": _brick,
                  "hazard": _hazard, "wallsign": _wallsign}
        if kind in makers:
            img = makers[kind](brand, rnd)
        else:
            img = {"papers": _papers, "tips": _tips, "lighter": _lighter, "grinder": _grinder}[kind](brand, BRANDS[kind][brand], rnd)
    img = globals()["wear"](img, wear, seed + len(brand))
    pathlib.Path(out).parent.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(out)
    return out
