"""Скачивает референсные фото мест из Яндекс Карт (только для рисования иллюстраций, на сайт не попадают)
и собирает контактные листы для выбора ракурса. Список: pipeline/yandex_photos.txt (slug|orgId|фото,...)."""
import concurrent.futures as cf
import pathlib

import requests
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
out = ROOT / "data" / "photos-ref"
out.mkdir(parents=True, exist_ok=True)
jobs = []
for line in open(ROOT / "pipeline" / "yandex_photos.txt", encoding="utf8"):
    if not line.strip():
        continue
    slug, oid, ph = line.strip().split("|")
    d = out / slug
    d.mkdir(exist_ok=True)
    for i, p in enumerate(ph.split(",")):
        jobs.append((d / f"{i}.jpg", "https://avatars.mds.yandex.net/get-altay/" + p + "/XL"))


def get(job):
    f, u = job
    if f.exists():
        return
    r = requests.get(u, timeout=30, headers={"User-Agent": "Mozilla/5.0"})
    if r.ok:
        f.write_bytes(r.content)


with cf.ThreadPoolExecutor(12) as ex:
    list(ex.map(get, jobs))

slugs = sorted(p.name for p in out.iterdir() if p.is_dir())
sheets = ROOT / ".scratch"
sheets.mkdir(exist_ok=True)
for s in range(0, len(slugs), 4):
    sheet = Image.new("RGB", (8 * 200, 4 * 170), "white")
    dr = ImageDraw.Draw(sheet)
    for r, slug in enumerate(slugs[s : s + 4]):
        for i in range(8):
            f = out / slug / f"{i}.jpg"
            if f.exists():
                im = Image.open(f).convert("RGB")
                im.thumbnail((196, 150))
                sheet.paste(im, (i * 200 + 2, r * 170 + 18))
        dr.text((4, r * 170 + 2), slug, fill="red")
    sheet.save(sheets / f"sheet{s // 4}.jpg", quality=80)
print(len(jobs), "photos", len(slugs), "places")
