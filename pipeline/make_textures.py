"""Процедурные бесшовные текстуры и мелкие значки для рисованной карты.

Всё рисуется кодом (без сторонних картинок), поэтому права чистые и стиль можно подстроить.
Каждая текстура тайлится без шва: штрихи у края дублируются с противоположной стороны.
Результат: public/map/tex/*.png (@2x для чётких экранов).
Запуск: python pipeline/make_textures.py
"""
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "map" / "tex"
OUT.mkdir(parents=True, exist_ok=True)
SS = 4  # суперсэмплинг для сглаживания штрихов


def hexrgb(h: str, a: int = 255):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4)) + (a,)


def periodic_noise(size: int, octaves=((4, 1.0), (8, 0.5), (16, 0.25), (32, 0.12)), seed=1):
    """Бесшовный шум: сумма синусоид с целыми частотами по тору."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size] / size * 2 * np.pi
    acc = np.zeros((size, size))
    for freq, amp in octaves:
        for _ in range(6):
            fx, fy = rng.integers(-freq, freq + 1, 2)
            if fx == 0 and fy == 0:
                continue
            ph = rng.uniform(0, 2 * np.pi)
            acc += amp * np.sin(fx * x + fy * y + ph)
    acc -= acc.min()
    return acc / acc.max()


def wrap_draw(draw_fn, size):
    """Рисует штрих 9 раз со сдвигом на размер тайла: края совпадают."""

    def go(*args, **kw):
        for dx in (-size, 0, size):
            for dy in (-size, 0, size):
                draw_fn(dx, dy, *args, **kw)

    return go


def paper(size=512):
    n = periodic_noise(size, seed=3)
    fine = np.random.default_rng(5).normal(0, 1, (size, size))
    fine = np.real(np.fft.ifft2(np.fft.fft2(fine) * 0 + np.fft.fft2(fine)))  # уже периодичен
    base = np.array(hexrgb("#EEEFE9")[:3], dtype=float)
    lum = (n - 0.5) * 7 + fine * 2.2
    img = np.clip(base[None, None, :] + lum[..., None], 0, 255).astype(np.uint8)
    # редкие волокна бумаги
    im = Image.fromarray(img, "RGB").convert("RGBA")
    big = im.resize((size * SS, size * SS), Image.BICUBIC)
    d = ImageDraw.Draw(big, "RGBA")
    rnd = random.Random(7)
    S = size * SS

    def fiber(dx, dy, x, y, ang, ln, col):
        pts = []
        for t in range(12):
            u = t / 11
            pts.append((x + dx + math.cos(ang) * ln * u + math.sin(u * 6) * 3, y + dy + math.sin(ang) * ln * u))
        d.line(pts, fill=col, width=2)

    f = wrap_draw(fiber, S)
    for _ in range(70):
        f(rnd.uniform(0, S), rnd.uniform(0, S), rnd.uniform(0, math.pi), rnd.uniform(30, 120), (150, 150, 140, 22))
    return big.resize((size, size), Image.LANCZOS)


def strokes_tile(size, bg, draw_one, count, seed):
    S = size * SS
    im = Image.new("RGBA", (S, S), bg)
    d = ImageDraw.Draw(im, "RGBA")
    rnd = random.Random(seed)
    f = wrap_draw(lambda dx, dy, *a: draw_one(d, rnd, dx, dy, *a), S)
    for _ in range(count):
        f(rnd.uniform(0, S), rnd.uniform(0, S))
    return im.resize((size, size), Image.LANCZOS)


def water_ripples(size=256):
    """Короткие волнистые штрихи «~» поверх заливки воды (сама заливка — цветом в стиле)."""

    def one(d, rnd, dx, dy, x, y):
        ln = rnd.uniform(26, 60) * SS / 2
        amp = rnd.uniform(2, 4) * SS / 2
        pts = [(x + dx + t, y + dy + math.sin(t / ln * math.pi * 2) * amp) for t in np.linspace(0, ln, 14)]
        d.line(pts, fill=(255, 255, 255, 150), width=int(1.6 * SS))

    rnd_state = random.Random(11)
    S = size * SS
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, "RGBA")
    pos = []
    # сетка с дрожанием: рябь ложится ровно, но не механически
    step = S / 5
    for gy in range(5):
        for gx in range(5):
            pos.append((gx * step + rnd_state.uniform(0, step * 0.7) + (gy % 2) * step / 2, gy * step + rnd_state.uniform(0, step * 0.6)))
    for x, y in pos:
        for dx in (-S, 0, S):
            for dy in (-S, 0, S):
                one(d, rnd_state, dx, dy, x, y)
    return im.resize((size, size), Image.LANCZOS)


def grass(size=256):
    """Штриховка газона: короткие пучки по 3 травинки."""

    def one(d, rnd, dx, dy, x, y):
        col = (78, 140, 66, rnd.randint(70, 120))
        for k in (-1, 0, 1):
            ang = -math.pi / 2 + k * 0.35 + rnd.uniform(-0.1, 0.1)
            ln = rnd.uniform(9, 14) * SS / 2
            d.line([(x + dx + k * 3, y + dy), (x + dx + k * 3 + math.cos(ang) * ln, y + dy + math.sin(ang) * ln)], fill=col, width=int(1.3 * SS))

    return strokes_tile(size, (0, 0, 0, 0), one, 26, 21)


def forest(size=256):
    """Кроны деревьев сверху: кружки-каракули с тенью, как в рисованных атласах."""

    def one(d, rnd, dx, dy, x, y):
        r = rnd.uniform(11, 17) * SS / 2
        cx, cy = x + dx, y + dy
        shade = (52, 110, 58, 120)
        fill = (rnd.randint(108, 130), rnd.randint(170, 190), rnd.randint(92, 110), 210)
        d.ellipse([cx - r + 3 * SS / 2, cy - r + 4 * SS / 2, cx + r + 3 * SS / 2, cy + r + 4 * SS / 2], fill=shade)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill)
        # каракуля контура
        pts = []
        for t in np.linspace(0, 2 * math.pi * 1.15, 30):
            rr = r * (1 + 0.08 * math.sin(t * 5 + x))
            pts.append((cx + math.cos(t) * rr, cy + math.sin(t) * rr))
        d.line(pts, fill=(46, 98, 52, 200), width=int(1.4 * SS))

    S = size * SS
    rnd = random.Random(31)
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, "RGBA")
    # пуассон-подобная раскладка, чтобы кроны не слипались
    pts: list[tuple[float, float]] = []
    tries = 0
    while len(pts) < 22 and tries < 4000:
        tries += 1
        p = (rnd.uniform(0, S), rnd.uniform(0, S))
        ok = True
        for q in pts:
            ddx = min(abs(p[0] - q[0]), S - abs(p[0] - q[0]))
            ddy = min(abs(p[1] - q[1]), S - abs(p[1] - q[1]))
            if ddx * ddx + ddy * ddy < (S / 6.2) ** 2:
                ok = False
                break
        if ok:
            pts.append(p)
    pts.sort(key=lambda p: p[1])
    for x, y in pts:
        for dx in (-S, 0, S):
            for dy in (-S, 0, S):
                one(d, rnd, dx, dy, x, y)
    return im.resize((size, size), Image.LANCZOS)


def hatch(size=64, color=(120, 120, 110, 60), gap=8, angle=45, width=1.0):
    """Диагональная карандашная штриховка (промзоны, кладбища, стройки)."""
    S = size * SS
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, "RGBA")
    g = gap * SS
    for k in range(-S, 2 * S, int(g)):
        d.line([(k, 0), (k + S, S)] if angle == 45 else [(k, S), (k + S, 0)], fill=color, width=int(width * SS))
    return im.resize((size, size), Image.LANCZOS)


def sand(size=128):
    rng = np.random.default_rng(9)
    a = np.zeros((size, size, 4), np.uint8)
    pts = rng.integers(0, size, (260, 2))
    for x, y in pts:
        a[y, x] = (176, 150, 96, 150)
    return Image.fromarray(a, "RGBA").filter(ImageFilter.GaussianBlur(0.3))


def save(img: Image.Image, name: str):
    img.save(OUT / name, optimize=True)
    print(name, img.size)


if __name__ == "__main__":
    save(paper(512), "paper.png")
    save(water_ripples(256), "water.png")
    save(grass(256), "grass.png")
    save(forest(256), "forest.png")
    save(hatch(48, (110, 110, 104, 55), 7, 45), "hatch.png")
    save(hatch(48, (120, 110, 100, 45), 9, -45), "hatch-cross.png")
    save(sand(128), "sand.png")
