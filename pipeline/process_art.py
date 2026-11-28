"""Готовит иллюстрации мест для карты и карточек.

Вход: data/illustrations-raw/<slug>.png (прозрачный PNG из ChatGPT)
      или data/style-ref/<n>.webp (рисунки заказчика на белом фоне — белое снимается заливкой от краёв).
Выход: public/art/<slug>-{256,512,1024}.webp и content/art.json с пропорциями.
"""
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "illustrations-raw"
OUT = ROOT / "public" / "art"
OUT.mkdir(parents=True, exist_ok=True)

# рисунки, присланные заказчиком (белый фон)
CLIENT = {"philharmonic": "1.webp", "rusdram": "2.webp", "opera": "3.webp", "lala-tulpan": "4.webp"}
# у русдрама нарисована перспективная сетка площади — на карте она лишняя, режем по линии земли
CROP_BOTTOM = {"rusdram": 0.785}


def remove_white(img: Image.Image, tol=26, close_px=9) -> Image.Image:
    """Белый фон → прозрачность. Сначала строится силуэт рисунка: тёмные и цветные штрихи
    смыкаются морфологически и заливаются изнутри, поэтому белые стены и минареты, окружённые
    контуром, остаются непрозрачными, даже если в контуре есть мелкие разрывы."""
    from scipy import ndimage

    rgb = np.asarray(img.convert("RGB")).astype(np.int16)
    dist = 255 - rgb.min(axis=2)  # насколько пиксель темнее белого
    ink = dist >= tol
    st = ndimage.generate_binary_structure(2, 1)
    closed = ndimage.binary_closing(ink, structure=st, iterations=close_px)
    silhouette = ndimage.binary_fill_holes(closed)
    silhouette = ndimage.binary_erosion(silhouette, structure=st, iterations=max(1, close_px // 3)) | ink
    alpha = np.where(silhouette, 255, 0).astype(np.float32)
    # мягкий край: светлые пиксели на границе силуэта становятся полупрозрачными
    edge = silhouette & ~ndimage.binary_erosion(silhouette, iterations=2) & (dist < tol * 2.2)
    alpha[edge] = np.clip(dist[edge] / (tol * 2.2) * 255, 60, 255)
    return Image.fromarray(np.dstack([rgb.astype(np.uint8), alpha.astype(np.uint8)]), "RGBA")


def clean_alpha(img: Image.Image) -> Image.Image:
    a = np.asarray(img.convert("RGBA")).copy()
    # убираем почти прозрачный «туман» по краям
    a[..., 3] = np.where(a[..., 3] < 12, 0, a[..., 3])
    return Image.fromarray(a, "RGBA")


def trim(img: Image.Image, pad_ratio=0.04) -> Image.Image:
    bbox = img.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
    if not bbox:
        return img
    img = img.crop(bbox)
    pad = int(max(img.size) * pad_ratio)
    canvas = Image.new("RGBA", (img.width + pad * 2, img.height + pad * 2), (0, 0, 0, 0))
    canvas.paste(img, (pad, pad))
    return canvas


def version(slug: str) -> str:
    """Короткий хеш содержимого: адрес рисунка меняется вместе с рисунком, кэш браузера не мешает."""
    import hashlib

    h = hashlib.md5()
    for size in (256, 512, 1024):
        f = OUT / f"{slug}-{size}.webp"
        if f.exists():
            h.update(f.read_bytes())
    return h.hexdigest()[:8]


def export(slug: str, img: Image.Image, manifest: dict, src: Path | None = None):
    target = OUT / f"{slug}-512.webp"
    if src and target.exists() and target.stat().st_mtime > src.stat().st_mtime:
        im = Image.open(target)
        manifest[slug] = {"w": im.width, "h": im.height, "v": version(slug)}
        return  # уже готово
    img = trim(clean_alpha(img))
    for size in (1024, 512, 256):
        im = img.copy()
        im.thumbnail((size, size), Image.LANCZOS)
        im.save(OUT / f"{slug}-{size}.webp", "WEBP", quality=86, method=4)
    im = img.copy()
    im.thumbnail((512, 512))
    manifest[slug] = {"w": im.width, "h": im.height, "v": version(slug)}
    print(f"{slug}: {im.width}x{im.height}")


def main():
    manifest: dict = {}
    for slug, name in CLIENT.items():
        src = ROOT / "data" / "style-ref" / name
        t = OUT / f"{slug}-512.webp"
        im = Image.open(src)
        if slug in CROP_BOTTOM:
            im = im.crop((0, 0, im.width, int(im.height * CROP_BOTTOM[slug])))
        export(slug, remove_white(im), manifest)
    # рисунки, которые заказчик прислал на замену (data/client-art/<slug>.webp), важнее сгенерированных
    client_dir = ROOT / "data" / "client-art"
    done = set(manifest)
    for f in sorted(client_dir.glob("*.*")):
        im = Image.open(f)
        if f.stem in CROP_BOTTOM:
            im = im.crop((0, 0, im.width, int(im.height * CROP_BOTTOM[f.stem])))
        export(f.stem, remove_white(im), manifest)
        done.add(f.stem)
    for f in sorted(RAW.glob("*.png")):
        if f.stem in done:
            continue
        t = OUT / f"{f.stem}-512.webp"
        if t.exists() and t.stat().st_mtime > f.stat().st_mtime:
            export(f.stem, Image.new("RGBA", (1, 1)), manifest, f)
            continue
        img = Image.open(f).convert("RGBA")
        a = np.asarray(img)[..., 3]
        if a.min() > 250:  # пришёл без прозрачности — снимаем белый
            img = remove_white(img)
        export(f.stem, img, manifest)
    (ROOT / "content" / "art.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf8")


if __name__ == "__main__":
    main()
