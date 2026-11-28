"""Мелкие рисованные значки для декора карты (@2x): деревья трёх видов, скамейка, фонарь, фонтан.
Рисуются кодом с лёгким дрожанием линий, чтобы выглядеть как от руки. Выход: public/map/icons/*.png
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "map" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
SS = 4
INK = (47, 50, 55, 235)


def canvas(w, h):
    im = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im, "RGBA")


def wobble_circle(cx, cy, r, seed, n=40, amp=0.06):
    rnd = random.Random(seed)
    ph = rnd.uniform(0, 6)
    return [
        (cx + math.cos(t) * r * (1 + amp * math.sin(t * 5 + ph)), cy + math.sin(t) * r * (1 + amp * math.sin(t * 5 + ph)))
        for t in [i / n * math.tau for i in range(n + 1)]
    ]


def shadow(d, cx, cy, rx, ry):
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(60, 70, 60, 55))


def tree_round(seed=1):
    w, h = 30, 34
    im, d = canvas(w, h)
    s = SS
    shadow(d, 15 * s, 30 * s, 9 * s, 2.6 * s)
    d.line([(15 * s, 30 * s), (15 * s, 20 * s)], fill=(110, 78, 50, 255), width=int(2.4 * s))
    pts = wobble_circle(15 * s, 13 * s, 10.5 * s, seed)
    d.polygon(pts, fill=(118, 178, 96, 255))
    # тень кроны и штрихи
    d.polygon(wobble_circle(17.5 * s, 15.5 * s, 7 * s, seed + 1), fill=(86, 146, 74, 150))
    for k in range(5):
        x = (9 + k * 2.8) * s
        d.line([(x, 7 * s + k * s), (x + 4 * s, 4 * s + k * s)], fill=(160, 205, 130, 200), width=int(1 * s))
    d.line(pts, fill=INK, width=int(1.3 * s), joint="curve")
    return im.resize((w * 2, h * 2), Image.LANCZOS)


def tree_pine(seed=2):
    w, h = 26, 38
    im, d = canvas(w, h)
    s = SS
    shadow(d, 13 * s, 34 * s, 7 * s, 2.2 * s)
    d.line([(13 * s, 34 * s), (13 * s, 29 * s)], fill=(110, 78, 50, 255), width=int(2.2 * s))
    tiers = [(30, 10.5), (23, 8.5), (16, 6.5)]
    for i, (base, half) in enumerate(tiers):
        top = base - 13
        poly = [(13 * s, top * s), ((13 + half) * s, base * s), ((13 - half) * s, base * s)]
        d.polygon(poly, fill=(62, 120, 78, 255))
        d.polygon([(13 * s, top * s), ((13 + half) * s, base * s), (14 * s, base * s)], fill=(46, 98, 62, 255))
        d.line(poly + [poly[0]], fill=INK, width=int(1.2 * s), joint="curve")
    return im.resize((w * 2, h * 2), Image.LANCZOS)


def tree_birch(seed=3):
    w, h = 26, 36
    im, d = canvas(w, h)
    s = SS
    shadow(d, 13 * s, 32 * s, 7 * s, 2.2 * s)
    d.line([(13 * s, 32 * s), (13 * s, 15 * s)], fill=(245, 243, 236, 255), width=int(2.6 * s))
    for y in (19, 23, 27):
        d.line([(12 * s, y * s), (14 * s, y * s)], fill=INK, width=int(1 * s))
    pts = []
    rnd = random.Random(seed)
    for i in range(41):
        t = i / 40 * math.tau
        r = 1 + 0.08 * math.sin(t * 6 + rnd.uniform(0, 1))
        pts.append((13 * s + math.cos(t) * 8 * s * r, 11 * s + math.sin(t) * 10 * s * r))
    d.polygon(pts, fill=(168, 205, 110, 255))
    d.polygon(wobble_circle(15 * s, 13 * s, 5.5 * s, seed + 2), fill=(138, 180, 92, 150))
    d.line(pts, fill=INK, width=int(1.2 * s), joint="curve")
    return im.resize((w * 2, h * 2), Image.LANCZOS)


def bench():
    w, h = 22, 14
    im, d = canvas(w, h)
    s = SS
    shadow(d, 11 * s, 12 * s, 9 * s, 1.6 * s)
    d.rectangle([3 * s, 3 * s, 19 * s, 6 * s], fill=(176, 120, 72, 255), outline=INK, width=int(1 * s))
    d.rectangle([3 * s, 7 * s, 19 * s, 9 * s], fill=(196, 140, 88, 255), outline=INK, width=int(1 * s))
    for x in (5, 17):
        d.line([(x * s, 9 * s), (x * s, 12 * s)], fill=INK, width=int(1.3 * s))
    return im.resize((w * 2, h * 2), Image.LANCZOS)


def lamp():
    w, h = 12, 30
    im, d = canvas(w, h)
    s = SS
    shadow(d, 6 * s, 28 * s, 3.5 * s, 1.2 * s)
    d.line([(6 * s, 28 * s), (6 * s, 8 * s)], fill=INK, width=int(1.6 * s))
    d.ellipse([2 * s, 2 * s, 10 * s, 10 * s], fill=(252, 236, 170, 255), outline=INK, width=int(1.1 * s))
    d.ellipse([4 * s, 4 * s, 7 * s, 7 * s], fill=(255, 255, 240, 220))
    return im.resize((w * 2, h * 2), Image.LANCZOS)


def fountain():
    w, h = 26, 24
    im, d = canvas(w, h)
    s = SS
    d.ellipse([2 * s, 13 * s, 24 * s, 22 * s], fill=(181, 211, 234, 255), outline=INK, width=int(1.2 * s))
    d.ellipse([6 * s, 15 * s, 20 * s, 20 * s], fill=(150, 192, 226, 255))
    for k, dx in enumerate((-5, 0, 5)):
        pts = [((13 + dx * t) * s, (16 - 12 * math.sin(math.pi * t * 0.9)) * s) for t in [i / 12 for i in range(13)]]
        d.line(pts, fill=(74, 124, 171, 230), width=int(1.2 * s))
    d.line([(13 * s, 16 * s), (13 * s, 3 * s)], fill=(74, 124, 171, 230), width=int(1.4 * s))
    return im.resize((w * 2, h * 2), Image.LANCZOS)


for name, img in {
    "tree-round": tree_round(),
    "tree-pine": tree_pine(),
    "tree-birch": tree_birch(),
    "bench": bench(),
    "lamp": lamp(),
    "fountain": fountain(),
}.items():
    img.save(OUT / f"{name}.png", optimize=True)
    print(name, img.size)
