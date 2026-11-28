"""Вырезает векторные тайлы Уфы из ежедневной сборки Protomaps (OpenStreetMap, ODbL).

Скачиваются только нужные куски архива по HTTP Range, весь мир (~140 ГБ) не качается.
Запуск: python pipeline/extract_basemap.py [YYYYMMDD]
Результат: data/basemap.pmtiles (z0–15, схема Protomaps Basemap v4).
"""
import gzip
import math
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests
from pmtiles.tile import (
    Compression,
    TileType,
    deserialize_directory,
    deserialize_header,
    find_tile,
    zxy_to_tileid,
)
from pmtiles.writer import Writer

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from city import BBOX, MAX_ZOOM  # noqa: E402

build = sys.argv[1] if len(sys.argv) > 1 else None
if not build:
    builds = requests.get("https://build-metadata.protomaps.dev/builds.json", timeout=30).json()
    build = builds[-1]["key"].removesuffix(".pmtiles")
URL = f"https://build.protomaps.com/{build}.pmtiles"
print("source:", URL)

session = threading.local()


def get_bytes(offset: int, length: int) -> bytes:
    s = getattr(session, "s", None)
    if s is None:
        s = session.s = requests.Session()
    for attempt in range(5):
        try:
            r = s.get(URL, headers={"Range": f"bytes={offset}-{offset + length - 1}"}, timeout=60)
            r.raise_for_status()
            if len(r.content) != length:
                raise IOError("short read")
            return r.content
        except Exception:
            if attempt == 4:
                raise
    raise RuntimeError


header = deserialize_header(get_bytes(0, 127))
assert header["tile_compression"] == Compression.GZIP and header["internal_compression"] == Compression.GZIP


def decompress(b: bytes) -> bytes:
    return gzip.decompress(b)


root_dir = deserialize_directory(
    get_bytes(header["root_offset"], header["root_length"])
)
leaf_cache: dict[int, list] = {}
leaf_lock = threading.Lock()


def locate(tile_id: int):
    directory = root_dir
    for _ in range(4):
        entry = find_tile(directory, tile_id)
        if entry is None:
            return None
        if entry.run_length > 0:
            return entry.offset, entry.length
        off = header["leaf_directory_offset"] + entry.offset
        with leaf_lock:
            cached = leaf_cache.get(off)
        if cached is None:
            cached = deserialize_directory(get_bytes(off, entry.length))
            with leaf_lock:
                leaf_cache[off] = cached
        directory = cached
    return None


def lonlat_to_tile(lon: float, lat: float, z: int):
    n = 2**z
    x = int((lon + 180) / 360 * n)
    lr = math.radians(lat)
    y = int((1 - math.asinh(math.tan(lr)) / math.pi) / 2 * n)
    return x, y


tiles = []
w, s, e, n = BBOX
for z in range(0, MAX_ZOOM + 1):
    x0, y0 = lonlat_to_tile(w, n, z)
    x1, y1 = lonlat_to_tile(e, s, z)
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            tiles.append((z, x, y))
print("tiles to fetch:", len(tiles))


def fetch(zxy):
    tid = zxy_to_tileid(*zxy)
    loc = locate(tid)
    if loc is None:
        return tid, None
    return tid, get_bytes(header["tile_data_offset"] + loc[0], loc[1])


results = []
with ThreadPoolExecutor(24) as pool:
    for i, (tid, data) in enumerate(pool.map(fetch, tiles)):
        if data:
            results.append((tid, data))
        if i % 500 == 0:
            print(f"  {i}/{len(tiles)}", flush=True)

results.sort()
out = ROOT / "data" / "basemap.pmtiles"
out.parent.mkdir(exist_ok=True)
with open(out, "wb") as f:
    writer = Writer(f)
    for tid, data in results:
        writer.write_tile(tid, data)
    new_header = dict(header)
    new_header.update(
        min_zoom=0,
        max_zoom=MAX_ZOOM,
        min_lon_e7=int(w * 1e7),
        min_lat_e7=int(s * 1e7),
        max_lon_e7=int(e * 1e7),
        max_lat_e7=int(n * 1e7),
        center_zoom=12,
        center_lon_e7=int(55.97 * 1e7),
        center_lat_e7=int(54.74 * 1e7),
        tile_type=TileType.MVT,
        tile_compression=Compression.GZIP,
    )
    writer.finalize(new_header, {"attribution": "© OpenStreetMap contributors, Protomaps", "build": build})
print("written", out, out.stat().st_size // 1024, "KB,", len(results), "tiles")
