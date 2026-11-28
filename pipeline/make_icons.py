"""Иконки приложения (PWA, favicon, apple-touch) и OG-картинка из рисунков мест."""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "public" / "icons"
ICONS.mkdir(parents=True, exist_ok=True)
PAPER = (238, 239, 233)
INK = (47, 50, 55)
TULIP = (210, 67, 59)


def bud(size: int, pad: float) -> Image.Image:
    """Бутон-капля как в логотипе, нарисован в 4× и уменьшен."""
    S = size * 4
    im = Image.new("RGBA", (S, S), PAPER + (255,))
    paper = Image.open(ROOT / "public" / "map" / "tex" / "paper.png").convert("RGBA").resize((S, S))
    im.alpha_composite(paper)
    d = ImageDraw.Draw(im)
    cx, top, bottom = S / 2, S * pad, S * (1 - pad)
    h = bottom - top
    r = h * 0.36
    cy = bottom - r
    pts = []
    for i in range(60):
        a = math.pi * (0.15 + 1.7 * i / 59)
        pts.append((cx + math.cos(a + math.pi / 2) * r, cy + math.sin(a + math.pi / 2) * r))
    pts = [(cx, top)] + pts[::-1] + [(cx, top)]
    shape = [(cx, top)]
    for i in range(61):
        a = math.pi + math.pi * i / 60  # нижняя половина круга
        shape.append((cx + math.cos(a + math.pi) * r * -1, cy + math.sin(a + math.pi) * r * -1))
    d.polygon([(cx, top)] + [(cx + r * math.cos(t), cy + r * math.sin(t)) for t in [math.radians(-30 + k * 4) for k in range(61)]], fill=TULIP)
    d.line([(cx, top)] + [(cx + r * math.cos(t), cy + r * math.sin(t)) for t in [math.radians(-30 + k * 4) for k in range(61)]] + [(cx, top)], fill=INK, width=int(S * 0.018), joint="curve")
    # прожилки-лепестки
    w = int(S * 0.02)
    d.line([(cx, cy - r * 0.55), (cx, bottom + S * 0.01)], fill=(251, 251, 248), width=w)
    d.arc([cx - r * 0.95, cy - r * 0.1, cx + r * 0.05, cy + r * 0.9], 270, 360, fill=(251, 251, 248), width=w)
    d.arc([cx - r * 0.05, cy - r * 0.1, cx + r * 0.95, cy + r * 0.9], 180, 270, fill=(251, 251, 248), width=w)
    return im.resize((size, size), Image.LANCZOS)


for size, pad, name in [(192, 0.16, "icon-192.png"), (512, 0.16, "icon-512.png"), (512, 0.26, "maskable-512.png"), (180, 0.16, "apple-touch-icon.png"), (48, 0.1, "favicon-48.png")]:
    bud(size, pad).convert("RGB").save(ICONS / name, optimize=True)
bud(64, 0.08).save(ROOT / "app" / "icon.png")
bud(180, 0.16).convert("RGB").save(ROOT / "app" / "apple-icon.png")

# OG-картинка: бумага, название и ряд рисунков
art = json.loads((ROOT / "content" / "art.json").read_text(encoding="utf8"))
og = Image.new("RGBA", (1200, 630), PAPER + (255,))
og.alpha_composite(Image.open(ROOT / "public" / "map" / "tex" / "paper.png").convert("RGBA").resize((1200, 1200)).crop((0, 0, 1200, 630)))
d = ImageDraw.Draw(og)
try:
    title_font = ImageFont.truetype(str(ROOT / "data" / "fonts" / "AmaticSC-Bold.ttf"), 120)
except OSError:
    title_font = None
order = [s for s in ["lala-tulpan", "philharmonic", "cathedral", "opera", "rusdram", "friendship", "nesterov", "kirkha"] if s in art]
x = 40
for slug in order:
    im = Image.open(ROOT / "public" / "art" / f"{slug}-512.webp").convert("RGBA")
    im.thumbnail((260, 250))
    og.alpha_composite(im, (x, 600 - im.height))
    x += im.width - 40
    if x > 1100:
        break
og.convert("RGB").save(ROOT / "public" / "og-base.png", optimize=True)
print("icons ok; og-base ok (заголовок добавляется в браузере, см. scripts)")
