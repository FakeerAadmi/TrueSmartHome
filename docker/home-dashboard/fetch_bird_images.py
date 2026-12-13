#!/usr/bin/env python3
"""Downloads offline bird thumbnails from Wikipedia REST API into static/bird_imgs/
and updates birds.image_url in data/offline_dbs.db.
"""

from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
import re
import sqlite3
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(HERE, "data", "offline_dbs.db")
IMG_DIR = os.path.join(HERE, "static", "bird_imgs")
UA = "TrueSmartHome-OfflineAlmanac/1.0 (https://github.com/FakeerAadmi/TrueSmartHome)"


def slugify(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def fetch_one(row):
    bid, common, sci = row
    slug = slugify(common)
    out_file = os.path.join(IMG_DIR, f"{slug}.jpg")
    rel_url = f"/bird_imgs/{slug}.jpg"
    if os.path.isfile(out_file) and os.path.getsize(out_file) > 2000:
        return bid, rel_url

    for candidate in (common, sci):
        api_url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{urllib.parse.quote(candidate.replace(' ', '_'))}"
        try:
            req = urllib.request.Request(api_url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=8) as r:
                data = json.loads(r.read().decode("utf-8"))
            thumb = (data.get("thumbnail") or {}).get("source")
            if not thumb:
                continue
            ireq = urllib.request.Request(thumb, headers={"User-Agent": UA})
            with urllib.request.urlopen(ireq, timeout=10) as ir:
                img_bytes = ir.read()
            if len(img_bytes) > 1500:
                with open(out_file, "wb") as f:
                    f.write(img_bytes)
                return bid, rel_url
        except Exception:
            continue
    return bid, ""


def main():
    os.makedirs(IMG_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    rows = conn.execute("SELECT id, common_name, scientific_name FROM birds ORDER BY id").fetchall()
    ok = 0
    with ThreadPoolExecutor(max_workers=10) as pool:
        futs = [pool.submit(fetch_one, r) for r in rows]
        for fut in as_completed(futs):
            bid, url = fut.result()
            if url:
                conn.execute("UPDATE birds SET image_url = ? WHERE id = ?", (url, bid))
                ok += 1
    conn.commit()
    conn.close()
    print(f"Cached offline images for {ok}/{len(rows)} birds in {IMG_DIR}")


if __name__ == "__main__":
    main()
