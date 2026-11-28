"""Декор карты: деревья в парках, скамейки, фонари, фонтаны — из OpenStreetMap (Overpass API).

Деревья: реальные natural=tree + рассыпанные по паркам и скверам (не в лесах — там текстура крон),
с рангом zoom, чтобы при отдалении их было меньше. Результат: public/map/decor.geojson.
Запуск: python pipeline/build_decor.py
"""
import json
import math
import random
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "map" / "decor.geojson"
# центр, Затон, Черниковка, Сипайлово — где гуляют люди
S, W, N, E = 54.685, 55.90, 54.835, 56.10
QUERY = f"""
[out:json][timeout:120];
(
  way["leisure"~"park|garden"]({S},{W},{N},{E});
  relation["leisure"="park"]({S},{W},{N},{E});
  way["landuse"="grass"]["name"]({S},{W},{N},{E});
  node["natural"="tree"]({S},{W},{N},{E});
  node["amenity"="bench"]({S},{W},{N},{E});
  node["highway"="street_lamp"]({S},{W},{N},{E});
  node["amenity"="fountain"]({S},{W},{N},{E});
  way["amenity"="fountain"]({S},{W},{N},{E});
);
out geom;
"""


def fetch():
    for url in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"):
        for _ in range(3):
            try:
                r = requests.post(url, data={"data": QUERY}, timeout=180, headers={"User-Agent": "ufa-map-builder/1.0"})
                if r.ok:
                    return r.json()
            except requests.RequestException:
                pass
            time.sleep(5)
    raise SystemExit("Overpass недоступен")


def point_in_poly(x, y, poly):
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi:
            inside = not inside
        j = i
    return inside


M_LAT = 111_320
M_LON = 111_320 * math.cos(math.radians(54.73))


def scatter(poly, spacing_m, rnd):
    xs = [p[0] for p in poly]
    ys = [p[1] for p in poly]
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
    area = (maxx - minx) * M_LON * (maxy - miny) * M_LAT
    n = int(area / (spacing_m**2) * 1.6)
    pts = []
    grid = {}
    cell = spacing_m
    for _ in range(min(n, 4000)):
        x = rnd.uniform(minx, maxx)
        y = rnd.uniform(miny, maxy)
        if not point_in_poly(x, y, poly):
            continue
        gx, gy = int(x * M_LON / cell), int(y * M_LAT / cell)
        if any((gx + dx, gy + dy) in grid for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
            continue
        grid[(gx, gy)] = True
        pts.append((x, y))
    return pts


def main():
    data = fetch()
    rnd = random.Random(42)
    feats = []
    trees_real = 0
    for el in data["elements"]:
        tags = el.get("tags", {})
        if el["type"] == "node":
            x, y = el["lon"], el["lat"]
            if tags.get("natural") == "tree":
                kind = "tree-pine" if tags.get("leaf_type") == "needleleaved" else rnd.choice(["tree-round", "tree-round", "tree-birch"])
                feats.append((kind, x, y, 15))
                trees_real += 1
            elif tags.get("amenity") == "bench":
                feats.append(("bench", x, y, 16))
            elif tags.get("highway") == "street_lamp":
                feats.append(("lamp", x, y, 16.5))
            elif tags.get("amenity") == "fountain":
                feats.append(("fountain", x, y, 15))
        elif el["type"] == "way" and "geometry" in el:
            poly = [(g["lon"], g["lat"]) for g in el["geometry"]]
            if tags.get("amenity") == "fountain":
                cx = sum(p[0] for p in poly) / len(poly)
                cy = sum(p[1] for p in poly) / len(poly)
                feats.append(("fountain", cx, cy, 15))
                continue
            if len(poly) < 4:
                continue
            for i, (x, y) in enumerate(scatter(poly, 22, rnd)):
                kind = rnd.choices(["tree-round", "tree-pine", "tree-birch"], [6, 2, 2])[0]
                z = 14 if i % 4 == 0 else 15 if i % 4 == 1 else 16
                feats.append((kind, x, y, z))
        elif el["type"] == "relation":
            for m in el.get("members", []):
                if m.get("role") == "outer" and "geometry" in m:
                    poly = [(g["lon"], g["lat"]) for g in m["geometry"]]
                    if len(poly) >= 4:
                        for i, (x, y) in enumerate(scatter(poly, 24, rnd)):
                            kind = rnd.choices(["tree-round", "tree-pine", "tree-birch"], [6, 2, 2])[0]
                            feats.append((kind, x, y, 14 if i % 4 == 0 else 15 if i % 4 == 1 else 16))
    # лишние фонари вдоль магистралей делают карту шумной — оставляем каждый третий
    out = []
    lamp_i = 0
    for kind, x, y, z in feats:
        if kind == "lamp":
            lamp_i += 1
            if lamp_i % 3:
                continue
        out.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(x, 6), round(y, 6)]}, "properties": {"k": kind, "z": z}})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"type": "FeatureCollection", "features": out}, separators=(",", ":")), encoding="utf8")
    kinds = {}
    for f in out:
        kinds[f["properties"]["k"]] = kinds.get(f["properties"]["k"], 0) + 1
    print("decor:", len(out), kinds, f"real trees {trees_real}", OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
