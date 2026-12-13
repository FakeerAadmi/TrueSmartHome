#!/usr/bin/env python3
"""Builds an offline SQLite tile database (data/offline_map.mbtiles) with:
- World overview (z 0-4)
- India (z 5-7)
- Maharashtra (z 8-10)
- Nashik District & surroundings (z 11-14)
- Nashik City high detail (z 15)
"""

from concurrent.futures import ThreadPoolExecutor, as_completed
import math
import os
import sqlite3
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(HERE, "data", "offline_map.mbtiles")
UA = "TrueSmartHome-OfflineMap/1.0 (https://github.com/FakeerAadmi/TrueSmartHome)"


def deg2num(lat_deg, lon_deg, zoom):
    lat_rad = math.radians(lat_deg)
    n = 2.0 ** zoom
    xtile = int((lon_deg + 180.0) / 360.0 * n)
    ytile = int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)
    return max(0, min(int(n) - 1, xtile)), max(0, min(int(n) - 1, ytile))


def bbox_tiles(z, min_lat, max_lat, min_lon, max_lon):
    x0, y1 = deg2num(min_lat, min_lon, z)
    x1, y0 = deg2num(max_lat, max_lon, z)
    for x in range(min(x0, x1), max(x0, x1) + 1):
        for y in range(min(y0, y1), max(y0, y1) + 1):
            yield (z, x, y)


def collect_plan():
    tiles = set()
    # 1. World z 0..4
    for z in range(0, 5):
        n = 1 << z
        for x in range(n):
            for y in range(n):
                tiles.add((z, x, y))
    # 2. India z 5..7
    for z in range(5, 8):
        tiles.update(bbox_tiles(z, 6.5, 37.2, 68.0, 97.5))
    # 3. Maharashtra z 8..10
    for z in range(8, 11):
        tiles.update(bbox_tiles(z, 15.6, 22.1, 72.6, 80.9))
    # 4. Nashik district z 11..14
    for z in range(11, 15):
        tiles.update(bbox_tiles(z, 19.72, 20.18, 73.48, 73.98))
    # 5. Nashik city core z 15
    tiles.update(bbox_tiles(15, 19.94, 20.05, 73.72, 73.85))
    return sorted(tiles)


def download_tile(item):
    z, x, y = item
    url = f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=10) as r:
            data = r.read()
            if len(data) > 400 and (data[:2] == b"\xff\xd8" or data[:4] == b"\x89PNG"):
                return z, x, y, data
    except Exception:
        pass
    return z, x, y, None


def main():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.execute("CREATE TABLE IF NOT EXISTS tiles (z INTEGER, x INTEGER, y INTEGER, data BLOB, PRIMARY KEY (z, x, y))")
    existing = set(conn.execute("SELECT z, x, y FROM tiles").fetchall())
    plan = [t for t in collect_plan() if t not in existing]
    print(f"Total planned: {len(plan) + len(existing)} tiles | To download: {len(plan)}")
    if not plan:
        conn.close()
        return

    ok = 0
    batch = []
    with ThreadPoolExecutor(max_workers=12) as pool:
        futs = [pool.submit(download_tile, t) for t in plan]
        for fut in as_completed(futs):
            z, x, y, data = fut.result()
            if data:
                batch.append((z, x, y, data))
                ok += 1
                if len(batch) >= 100:
                    conn.executemany("INSERT OR REPLACE INTO tiles VALUES (?, ?, ?, ?)", batch)
                    conn.commit()
                    batch.clear()
    if batch:
        conn.executemany("INSERT OR REPLACE INTO tiles VALUES (?, ?, ?, ?)", batch)
        conn.commit()
    total = conn.execute("SELECT COUNT(*) FROM tiles").fetchone()[0]
    conn.close()
    mb = os.path.getsize(DB_PATH) / (1024 * 1024)
    print(f"Saved {total} tiles in {DB_PATH} ({mb:.2f} MB, new={ok})")


if __name__ == "__main__":
    main()
