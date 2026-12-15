#!/usr/bin/env python3
"""Lightweight, zero-dependency dashboard server + Home Assistant proxy for home.pi.local."""

from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import json
import mimetypes
import os
import shutil
import socket
import threading
import time
import urllib.error
import urllib.request

import alistair
import collections_store
import offline_dbs
import theme_proxy
import vault_store

AQI_LATEST_PATH = lambda: os.path.join(DATA_DIR, "aqi_latest.json")
AQI_RAW_LOG = lambda: os.path.join(DATA_DIR, "aqi_raw.log")
AQI_UPSTREAM_IP = "140.245.254.77"

# Prana Air / AQI.in numeric sensor IDs (verified & updated once live payload is captured)
AQI_SENSOR_MAP = {
    1: ("aqi", "AQI", "AQI", "aqi"),
    3: ("pm25", "PM2.5", "µg/m³", "pm25"),
    4: ("pm10", "PM10", "µg/m³", "pm10"),
    5: ("pm1", "PM1.0", "µg/m³", "pm1"),
    11: ("temperature", "Temperature", "°C", "temperature"),
    12: ("humidity", "Humidity", "%", "humidity"),
    13: ("noise", "Noise", "dB", None),
    18: ("hcho", "HCHO", "mg/m³", None),
    30: ("tvoc", "TVOC", "ppb", "volatile_organic_compounds_parts"),
    71: ("pc03", "Particles >0.3µm", "#/0.1L", None),
    72: ("pc05", "Particles >0.5µm", "#/0.1L", None),
    73: ("pc10", "Particles >1.0µm", "#/0.1L", None),
    74: ("pc25", "Particles >2.5µm", "#/0.1L", None),
    75: ("pc50", "Particles >5.0µm", "#/0.1L", None),
    76: ("pc100", "Particles >10µm", "#/0.1L", None),
}


def handle_aqi_ingest(raw_bytes, content_type):
    from urllib.parse import parse_qs
    text = raw_bytes.decode("utf-8", errors="replace")
    try:
        with open(AQI_RAW_LOG(), "a") as lf:
            lf.write(f"{int(time.time())} ct={content_type} body={text}\n")
    except Exception:
        pass

    payload = None
    if "jsonData=" in text:
        qs = parse_qs(text, keep_blank_values=True)
        jd = qs.get("jsonData", [""])[0]
        if jd:
            payload = json.loads(jd)
    elif text.strip().startswith("{"):
        payload = json.loads(text)

    if isinstance(payload, dict):
        readings = {}
        raw_pairs = {}
        for item in payload.get("data") or []:
            if isinstance(item, (list, tuple)) and len(item) >= 2:
                sid, val = item[0], item[1]
                raw_pairs[str(sid)] = val
                if sid in AQI_SENSOR_MAP:
                    key, label, unit, dev_cls = AQI_SENSOR_MAP[sid]
                    readings[key] = {"value": val, "label": label, "unit": unit, "device_class": dev_cls}
        doc = {
            "serialNo": payload.get("serialNo"),
            "hwId": payload.get("hwId"),
            "updated_at": int(time.time()),
            "readings": readings,
            "raw": raw_pairs,
        }
        try:
            with open(AQI_LATEST_PATH(), "w") as f:
                json.dump(doc, f)
        except Exception:
            pass
        threading.Thread(target=push_aqi_to_ha, args=(doc,), daemon=True).start()

    # Relay upstream to real data.aqi.in so the AQI.in app keeps working
    try:
        req = urllib.request.Request(
            f"http://{AQI_UPSTREAM_IP}/api/v1/SendSensordata",
            data=raw_bytes,
            headers={
                "Host": "data.aqi.in",
                "Content-Type": content_type or "application/x-www-form-urlencoded",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, resp.read()
    except Exception:
        return 200, b'{"status":"success"}'


def push_aqi_to_ha(doc):
    readings = doc.get("readings") or {}
    serial = doc.get("serialNo") or "aqi_monitor"
    for key, info in readings.items():
        attrs = {
            "friendly_name": f"AQI Monitor {info['label']}",
            "unit_of_measurement": info["unit"],
            "state_class": "measurement",
            "serial_no": serial,
            "source": "aqi.in",
        }
        if info.get("device_class"):
            attrs["device_class"] = info["device_class"]
        ha_request("POST", f"/api/states/sensor.aqi_monitor_{key}", {
            "state": str(info["value"]),
            "attributes": attrs,
        })

mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")

PORT = int(os.environ.get("PORT", "3000"))
STATIC_DIR = os.environ.get("STATIC_DIR", "/app/static")
DATA_DIR = os.environ.get("DATA_DIR", "/data")
CONFIG_PATH = os.path.join(DATA_DIR, "ha_config.json")
ZIM_DIR = os.environ.get("ZIM_DIR", "/zims")
DEFAULT_HA_URL = os.environ.get("HA_URL", "http://192.168.10.101:8123")
OCTO_URL = os.environ.get("OCTO_URL", "http://octoprint:80")
OCTO_KEY = os.environ.get("OCTO_KEY", "V2VkDOIul0FD5VvP7R2zB0mjLo7sMunwpqPoktwsoMg")

SERVICES = [
    {"id": "wiki", "name": "Wikipedia & Knowledge", "sub": "wiki.home.pi.local", "url": "http://wiki.home.pi.local", "probe": "http://kiwix:8080/", "category": "offline"},
    {"id": "read", "name": "Books & Reading", "sub": "read.home.pi.local", "url": "http://read.home.pi.local", "probe": "http://kavita:5000/", "category": "offline"},
    {"id": "pdf", "name": "PDF Toolkit", "sub": "pdf.home.pi.local", "url": "http://pdf.home.pi.local", "probe": "http://bentopdf:8080/", "category": "offline"},
    {"id": "tools", "name": "IT-Tools", "sub": "tools.home.pi.local", "url": "http://tools.home.pi.local", "probe": "http://it-tools:80/", "category": "offline"},
    {"id": "chef", "name": "CyberChef", "sub": "chef.home.pi.local", "url": "http://chef.home.pi.local", "probe": "http://cyberchef:8000/", "category": "offline"},
    {"id": "draw", "name": "Excalidraw", "sub": "draw.home.pi.local", "url": "http://draw.home.pi.local", "probe": "http://excalidraw:80/", "category": "offline"},
    {"id": "birds", "name": "Bird ID Index", "sub": "home.pi.local/almanac", "url": "/almanac.html#birds", "probe": "http://127.0.0.1:3000/api/health", "category": "offline"},
    {"id": "movies", "name": "Movie Database", "sub": "home.pi.local/almanac", "url": "/almanac.html#movies", "probe": "http://127.0.0.1:3000/api/health", "category": "offline"},
    {"id": "jokes", "name": "Jokes & Riddles", "sub": "home.pi.local/almanac", "url": "/almanac.html#jokes", "probe": "http://127.0.0.1:3000/api/health", "category": "offline"},
    {"id": "facts", "name": "Did You Know", "sub": "home.pi.local/almanac", "url": "/almanac.html#facts", "probe": "http://127.0.0.1:3000/api/health", "category": "offline"},
    {"id": "map", "name": "Offline Map", "sub": "map.home.pi.local", "url": "http://map.home.pi.local", "probe": "http://127.0.0.1:3000/map.html", "category": "offline"},
    {"id": "vault", "name": "Family Vault", "sub": "vault.home.pi.local", "url": "http://vault.home.pi.local", "probe": "http://127.0.0.1:3000/vault.html", "category": "offline"},
    {"id": "collections", "name": "FMHY & Guides", "sub": "home.pi.local/collections", "url": "/collections.html", "probe": "http://127.0.0.1:3000/collections.html", "category": "offline"},
    {"id": "print", "name": "3D Printer", "sub": "print.home.pi.local", "url": "http://print.home.pi.local", "probe": "http://octoprint:80/", "category": "infra"},
    {"id": "cam", "name": "Cameras", "sub": "cam.home.pi.local", "url": "http://cam.home.pi.local", "probe": "http://192.168.10.101:1984/api/streams", "category": "infra"},
    {"id": "nvr", "name": "Frigate NVR", "sub": "nvr.home.pi.local", "url": "http://nvr.home.pi.local", "probe": "http://192.168.10.67:5000/api/stats", "category": "infra"},
    {"id": "photos", "name": "Noodle Gallery", "sub": "photos.home.pi.local", "url": "http://photos.home.pi.local", "probe": "http://gallery-server:2283/api/server/ping", "category": "media"},
    {"id": "music", "name": "Navidrome Music", "sub": "music.home.pi.local", "url": "http://music.home.pi.local", "probe": "http://192.168.10.101:4533/ping", "category": "media"},
    {"id": "music_pwa", "name": "Music PWA", "sub": "192.168.10.101:4535", "url": "http://192.168.10.101:4535", "probe": "http://192.168.10.101:4535/api/sync", "category": "media"},
    {"id": "ha", "name": "Home Assistant", "sub": "ha.home.pi.local", "url": "http://ha.home.pi.local", "probe": "http://192.168.10.101:8123/", "category": "infra"},
    {"id": "docs", "name": "Paperless Archive", "sub": "docs.home.pi.local", "url": "http://docs.home.pi.local", "probe": "http://paperless:8000/", "category": "infra"},
    {"id": "dns", "name": "AdGuard DNS", "sub": "dns.home.pi.local", "url": "http://dns.home.pi.local", "probe": "http://192.168.10.101:3006/", "category": "infra"},
    {"id": "status", "name": "Uptime Kuma", "sub": "status.home.pi.local", "url": "http://status.home.pi.local", "probe": "http://uptime-kuma:3001/", "category": "infra"},
    {"id": "metrics", "name": "Beszel Metrics", "sub": "metrics.home.pi.local", "url": "http://metrics.home.pi.local", "probe": "http://beszel:8090/", "category": "infra"},
    {"id": "docker", "name": "Portainer", "sub": "docker.home.pi.local", "url": "http://docker.home.pi.local", "probe": "http://portainer:9000/", "category": "infra"},
]

TAILSCALE_PORTS = {
    "wiki": 8085,
    "read": 5005,
    "pdf": 8091,
    "tools": 8086,
    "chef": 8087,
    "draw": 8089,
    "photos": 2284,
    "music": 4533,
    "music_pwa": 4535,
    "ha": 8123,
    "print": 5006,
    "docker": 9000,
    "dns": 3006,
}

TAILSCALE_IP = "100.83.26.115"


def is_tailscale_host(host_header):
    h = (host_header or "").split(":")[0].lower()
    return h == TAILSCALE_IP or h == "pi" or h.endswith(".ts.net")


def service_url_for_request(svc, host_header):
    if is_tailscale_host(host_header) and svc["id"] in TAILSCALE_PORTS:
        return f"http://{TAILSCALE_IP}:{TAILSCALE_PORTS[svc['id']]}"
    return svc["url"]

_cache_lock = threading.Lock()
_overview_cache = {
    "system": {},
    "zims": {"count": 0, "total_gb": 0.0, "downloading": None},
    "services": {},
    "updated_at": 0,
}


def load_ha_config():
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
            return {
                "url": data.get("url") or DEFAULT_HA_URL,
                "token": data.get("token", ""),
            }
    except Exception:
        return {"url": DEFAULT_HA_URL, "token": os.environ.get("HA_TOKEN", "")}


def save_ha_config(url, token):
    os.makedirs(DATA_DIR, exist_ok=True)
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump({"url": url.rstrip("/"), "token": token.strip()}, f)


def read_system_stats():
    stats = {"load1": 0.0, "mem_used_mb": 0, "mem_total_mb": 0, "temp_c": None, "disk_free_gb": 0.0}
    try:
        with open("/proc/loadavg", "r", encoding="utf-8") as f:
            stats["load1"] = round(float(f.read().split()[0]), 2)
    except Exception:
        pass
    try:
        meminfo = {}
        with open("/proc/meminfo", "r", encoding="utf-8") as f:
            for line in f:
                parts = line.split(":")
                if len(parts) == 2:
                    meminfo[parts[0]] = int(parts[1].strip().split()[0])
        total = meminfo.get("MemTotal", 0) // 1024
        avail = meminfo.get("MemAvailable", meminfo.get("MemFree", 0)) // 1024
        stats["mem_total_mb"] = total
        stats["mem_used_mb"] = max(0, total - avail)
    except Exception:
        pass
    try:
        with open("/sys/class/thermal/thermal_zone0/temp", "r", encoding="utf-8") as f:
            stats["temp_c"] = round(int(f.read().strip()) / 1000.0, 1)
    except Exception:
        pass
    try:
        usage = shutil.disk_usage("/mnt/storage" if os.path.exists("/mnt/storage") else "/")
        stats["disk_free_gb"] = round(usage.free / (1024 ** 3), 1)
    except Exception:
        pass
    return stats


def read_zim_stats():
    if not os.path.isdir(ZIM_DIR):
        return {"count": 0, "total_gb": 0.0, "downloading": None}
    count = 0
    total_bytes = 0
    downloading = None
    try:
        for name in os.listdir(ZIM_DIR):
            full = os.path.join(ZIM_DIR, name)
            if name.endswith(".zim"):
                count += 1
                total_bytes += os.path.getsize(full)
            elif name.endswith(".zim.part"):
                downloading = name.replace(".zim.part", "")
    except Exception:
        pass
    return {
        "count": count,
        "total_gb": round(total_bytes / (1024 ** 3), 1),
        "downloading": downloading,
    }


def probe_service(svc):
    t0 = time.monotonic()
    try:
        req = urllib.request.Request(svc["probe"], method="GET")
        with urllib.request.urlopen(req, timeout=2.0) as resp:
            ms = int((time.monotonic() - t0) * 1000)
            return {"up": resp.status < 500, "code": resp.status, "ms": ms}
    except urllib.error.HTTPError as e:
        ms = int((time.monotonic() - t0) * 1000)
        return {"up": e.code < 500, "code": e.code, "ms": ms}
    except Exception:
        return {"up": False, "code": 0, "ms": None}


def refresh_cache_loop():
    while True:
        sys_stats = read_system_stats()
        zim_stats = read_zim_stats()
        svc_status = {}
        threads = []

        def _check(s):
            svc_status[s["id"]] = probe_service(s)

        for s in SERVICES:
            t = threading.Thread(target=_check, args=(s,), daemon=True)
            t.start()
            threads.append(t)
        for t in threads:
            t.join(timeout=2.5)

        with _cache_lock:
            _overview_cache["system"] = sys_stats
            _overview_cache["zims"] = zim_stats
            _overview_cache["services"] = svc_status
            _overview_cache["updated_at"] = int(time.time())

        time.sleep(8)


def ha_request(method, path, body=None):
    cfg = load_ha_config()
    if not cfg["token"]:
        return 401, {"error": "HA_NOT_CONFIGURED"}
    url = cfg["url"].rstrip("/") + path
    headers = {
        "Authorization": f"Bearer {cfg['token']}",
        "Content-Type": "application/json",
    }
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5.0) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="ignore")
        return e.code, {"error": raw or str(e)}
    except Exception as e:
        return 502, {"error": str(e)}


class DashboardHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        return

    def send_json(self, code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw)

    def do_GET(self):
        path = self.path.split("?", 1)[0]

        if path == "/api/health":
            return self.send_json(200, {"ok": True})

        if path.startswith("/api/map/tiles/") and path.endswith(".png"):
            import sqlite3
            parts = path[len("/api/map/tiles/"): -4].split("/")
            if len(parts) == 3:
                try:
                    z, x, y = int(parts[0]), int(parts[1]), int(parts[2])
                    mbtiles = os.path.join(DATA_DIR, "offline_map.mbtiles")
                    if os.path.isfile(mbtiles):
                        conn = sqlite3.connect(mbtiles)
                        row = conn.execute("SELECT data FROM tiles WHERE z=? AND x=? AND y=?", (z, x, y)).fetchone()
                        conn.close()
                        if row and row[0]:
                            blob = row[0]
                            ctype = "image/jpeg" if blob[:2] == b"\xff\xd8" else "image/png"
                            self.send_response(200)
                            self.send_header("Content-Type", ctype)
                            self.send_header("Content-Length", str(len(blob)))
                            self.send_header("Cache-Control", "public, max-age=86400")
                            self.end_headers()
                            self.wfile.write(blob)
                            return
                except Exception:
                    pass
            self.send_response(404)
            self.end_headers()
            return

        if path == "/api/vault/profiles":
            return self.send_json(200, {"profiles": vault_store.list_profiles(DATA_DIR)})

        if path == "/api/vault/items":
            tok = self.headers.get("X-Vault-Token", "")
            try:
                return self.send_json(200, {"items": vault_store.list_items(DATA_DIR, tok)})
            except PermissionError as e:
                return self.send_json(401, {"error": str(e)})
            except Exception as e:
                return self.send_json(400, {"error": str(e)})

        if path == "/api/aqi":
            try:
                if os.path.exists(AQI_LATEST_PATH()):
                    with open(AQI_LATEST_PATH(), "r") as f:
                        return self.send_json(200, json.load(f))
            except Exception:
                pass
            return self.send_json(200, {"updated_at": None, "readings": {}, "raw": {}})

        if path.startswith("/api/octo/"):
            return self.proxy_octo("GET")

        if path.startswith("/api/almanac/"):
            from urllib.parse import parse_qs
            qs = parse_qs(self.path.split("?", 1)[1] if "?" in self.path else "")
            arg = lambda k, d="": (qs.get(k, [d])[0] or d).strip()
            ep = path[len("/api/almanac/"):]
            if ep == "birds":
                return self.send_json(200, offline_dbs.query_birds(
                    DATA_DIR, q=arg("q"), region=arg("region"), size=arg("size"),
                    habitat=arg("habitat"), color=arg("color"),
                ))
            if ep == "movies":
                try:
                    offset = int(arg("offset", "0"))
                except ValueError:
                    offset = 0
                return self.send_json(200, offline_dbs.query_movies(
                    DATA_DIR, q=arg("q"), genre=arg("genre"), decade=arg("decade"), sort=arg("sort", "rating"), offset=offset,
                ))
            if ep == "jokes":
                return self.send_json(200, offline_dbs.query_jokes(
                    DATA_DIR, q=arg("q"), kind=arg("kind", "all"), category=arg("category", "All"),
                    random_one=arg("random") == "1",
                ))
            if ep == "facts":
                return self.send_json(200, offline_dbs.query_facts(
                    DATA_DIR, q=arg("q"), category=arg("category", "All"),
                    random_one=arg("random") == "1",
                ))
            return self.send_json(404, {"error": "Unknown almanac endpoint"})

        if path.startswith("/api/collections/"):
            from urllib.parse import parse_qs
            qs = parse_qs(self.path.split("?", 1)[1] if "?" in self.path else "")
            arg = lambda k, d="": (qs.get(k, [d])[0] or d).strip()
            ep = path[len("/api/collections/"):]
            if ep == "list":
                return self.send_json(200, {"collections": collections_store.list_collections()})
            if ep == "doc":
                doc = collections_store.get_doc(arg("col", "fmhy"), arg("doc", "beginners-guide"))
                return self.send_json(200 if doc else 404, doc or {"error": "Not found"})
            if ep == "search":
                return self.send_json(200, {"hits": collections_store.search_collections(arg("q"))})
            return self.send_json(404, {"error": "Unknown collections endpoint"})

        if path == "/api/search":
            from urllib.parse import parse_qs, quote
            qs = parse_qs(self.path.split("?", 1)[1] if "?" in self.path else "")
            q = (qs.get("q", [""])[0] or "").strip()
            ql = q.lower()
            results = {"apps": [], "home": [], "zims": [], "web": []}
            if not ql:
                return self.send_json(200, results)

            ua = self.headers.get("User-Agent", "")
            hint = self.headers.get("X-Alistair-Device", "")
            person, _ = alistair.detect_identity(ua, hint)
            host_hdr = self.headers.get("Host", "")
            on_ts = is_tailscale_host(host_hdr)

            keywords = {
                "wiki": "wikipedia encyclopedia offline hindi medical cooking gardening ifixit devdocs",
                "read": "books ebooks pdfs manuals kavita reading library",
                "pdf": "bentopdf merge split compress convert document",
                "photos": "noodle gallery immich pictures videos",
                "music": "navidrome songs audio streaming",
                "draw": "excalidraw whiteboard sketch diagram",
                "birds": "bird id ornithology plumage species india wildlife",
                "movies": "movie film cinema imdb rating cast director",
                "jokes": "jokes riddles humour humor puns",
                "facts": "did you know trivia facts science psychology",
                "map": "map atlas nashik maharashtra india offline navigation",
                "vault": "password manager vault logins credentials security",
                "collections": "fmhy freemediaheckyeah awesome selfhosted privacy tldr guides links",
                "print": "3d printer anycubic kobra neo octoprint print",
                "cam": "cctv cameras dahua xvr security stream live",
                "tools": "it-tools converters encoders utilities",
                "chef": "cyberchef decode crypto hash",
                "ha": "home assistant automation smart home",
                "docs": "paperless documents receipts archive",
                "dns": "adguard adblock dns",
                "status": "uptime kuma monitor",
                "metrics": "beszel cpu ram telemetry",
                "docker": "portainer containers",
            }
            for s in SERVICES:
                if s["id"] == "photos" and person != "Shreyas":
                    continue
                hay = f"{s['name']} {s['sub']} {keywords.get(s['id'], '')}".lower()
                if ql in hay:
                    results["apps"].append({"id": s["id"], "name": s["name"], "url": service_url_for_request(s, host_hdr)})

            home_actions = [
                {"name": "Toggle Bedroom AC", "keywords": "ac air conditioner bedroom climate cool temp", "domain": "climate", "service": "toggle", "payload": {"entity_id": "climate.bedroom_air_conditioner"}},
                {"name": "Clean Entire House (Vacuum)", "keywords": "vacuum dreame clean house floor", "domain": "switch", "service": "turn_on", "payload": {"entity_id": "switch.clean_entire_house"}},
                {"name": "Clean Living Room", "keywords": "vacuum dreame clean living room", "domain": "switch", "service": "turn_on", "payload": {"entity_id": "switch.clean_living_room"}},
                {"name": "Clean Bedroom", "keywords": "vacuum dreame clean bedroom", "domain": "switch", "service": "turn_on", "payload": {"entity_id": "switch.clean_bedroom"}},
                {"name": "Return Vacuum to Dock", "keywords": "vacuum dreame dock charge", "domain": "script", "service": "turn_on", "payload": {"entity_id": "script.return_to_dock"}},
                {"name": "Wake Lenovo Laptop", "keywords": "lenovo pc wake gaming computer", "domain": "switch", "service": "turn_on", "payload": {"entity_id": "switch.lenovo_l340_gaming_pc"}},
                {"name": "Toggle TV", "keywords": "tv television media player", "domain": "media_player", "service": "toggle", "payload": {"entity_id": "media_player.tv"}},
                {"name": "Pause AdGuard (5 min)", "keywords": "adguard dns pause adblock", "domain": "script", "service": "turn_on", "payload": {"entity_id": "script.adguard_pause_5m"}},
                {"name": "Find Pixel Phone", "keywords": "find pixel phone ring", "domain": "script", "service": "turn_on", "payload": {"entity_id": "script.pixel_find_phone"}},
            ]
            for h in home_actions:
                if ql in h["name"].lower() or ql in h["keywords"]:
                    results["home"].append(h)

            wiki_base = f"http://{TAILSCALE_IP}:8085" if on_ts else "http://wiki.home.pi.local"
            read_base = f"http://{TAILSCALE_IP}:5005" if on_ts else "http://read.home.pi.local"
            music_base = f"http://{TAILSCALE_IP}:4533" if on_ts else "http://music.home.pi.local"

            if os.path.isdir(ZIM_DIR):
                for fname in sorted(os.listdir(ZIM_DIR)):
                    if fname.endswith(".zim") and ql in fname.lower():
                        slug = fname[:-4]
                        pretty = slug.split("_")[0].replace(".stackexchange.com", " StackExchange").title()
                        results["zims"].append({"name": pretty, "file": fname, "url": f"{wiki_base}/content/{slug}/"})

            enc = quote(q)
            results["web"] = [
                {"name": f'Search "{q}" in Wikipedia', "url": f"{wiki_base}/search?pattern={enc}"},
                {"name": f'Search "{q}" in Reading', "url": f"{read_base}/search?queryString={enc}"},
                {"name": f'Search "{q}" in Music', "url": f"{music_base}/app/#/song?filter=%7B%22title%22%3A%22{enc}%22%7D"},
            ]
            return self.send_json(200, results)

        if path == "/api/alistair":
            with _cache_lock:
                snap = dict(_overview_cache)
            snap["service_defs"] = [
                {k: v for k, v in s.items() if k != "probe"} for s in SERVICES
            ]
            ha_entities = None
            cfg = load_ha_config()
            if cfg.get("token"):
                code, states = ha_request("GET", "/api/states")
                if code == 200 and isinstance(states, list):
                    ha_entities = {
                        item.get("entity_id", ""): item
                        for item in states
                        if item.get("entity_id")
                    }
            ua = self.headers.get("User-Agent", "")
            hint = self.headers.get("X-Alistair-Device", "")
            return self.send_json(200, alistair.pick_remark(DATA_DIR, snap, ha_entities, user_agent=ua, device_hint=hint))

        if path == "/api/overview":
            with _cache_lock:
                snap = dict(_overview_cache)
            cfg = load_ha_config()
            ua = self.headers.get("User-Agent", "")
            hint = self.headers.get("X-Alistair-Device", "")
            person, _ = alistair.detect_identity(ua, hint)
            host_hdr = self.headers.get("Host", "")
            snap["ha_configured"] = bool(cfg["token"])
            snap["ha_url"] = cfg["url"]
            snap["service_defs"] = [
                {
                    "id": s["id"],
                    "name": s["name"],
                    "sub": s["sub"],
                    "url": service_url_for_request(s, host_hdr),
                    "category": s["category"],
                }
                for s in SERVICES
                if not (s["id"] == "photos" and person != "Shreyas")
            ]
            return self.send_json(200, snap)

        if path == "/api/ha/summary":
            code, states = ha_request("GET", "/api/states")
            if code != 200 or not isinstance(states, list):
                return self.send_json(code, states)
            wanted_prefixes = (
                "climate.bedroom_air_conditioner",
                "vacuum.l10_prime",
                "sensor.l10_prime_",
                "sensor.bedroom_air_conditioner_",
                "sensor.inverter_",
                "sensor.monthly_solar_",
                "sensor.estimated_msedcl_",
                "switch.clean_",
                "switch.lenovo_l340_gaming_pc",
                "binary_sensor.adguard_protection",
                "sensor.adguard_",
                "media_player.tv",
                "sensor.nashik_",
                "sensor.aqi_monitor_",
            )
            filtered = {}
            for item in states:
                eid = item.get("entity_id", "")
                if eid.startswith(wanted_prefixes):
                    filtered[eid] = {
                        "state": item.get("state"),
                        "attributes": item.get("attributes", {}),
                        "last_changed": item.get("last_changed"),
                    }
            return self.send_json(200, {"entities": filtered})

        # Serve static files
        host_hdr = (self.headers.get("Host") or "").lower()
        default_doc = (
            "map.html" if host_hdr.startswith("map.")
            else "vault.html" if host_hdr.startswith("vault.")
            else "printer.html" if (host_hdr.startswith("print.") or host_hdr.startswith("octoprint."))
            else "cameras.html" if host_hdr.startswith("cam.")
            else "index.html"
        )
        rel = default_doc if path == "/" else path.lstrip("/")
        full = os.path.realpath(os.path.join(STATIC_DIR, rel))
        if not full.startswith(os.path.realpath(STATIC_DIR)) or not os.path.isfile(full):
            full = os.path.join(STATIC_DIR, default_doc)
        ctype, _ = mimetypes.guess_type(full)
        with open(full, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", f"{ctype or 'application/octet-stream'}; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "public, max-age=60")
        self.end_headers()
        self.wfile.write(data)

    def proxy_octo(self, method):
        target_path = self.path[len("/api/octo"):]
        url = f"{OCTO_URL}/api{target_path}"
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else None
        headers = {"X-Api-Key": OCTO_KEY}
        if self.headers.get("Content-Type"):
            headers["Content-Type"] = self.headers["Content-Type"]
        req = urllib.request.Request(url, data=raw, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                body = r.read()
                self.send_response(r.status)
                self.send_header("Content-Type", r.headers.get("Content-Type", "application/json"))
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        except urllib.error.HTTPError as e:
            body = e.read()
            self.send_response(e.code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            self.send_json(502, {"error": str(e)})

    def do_POST(self):
        path = self.path.split("?", 1)[0]

        if path.lower() == "/api/v1/sendsensordata":
            length = int(self.headers.get("Content-Length", "0") or "0")
            raw_bytes = self.rfile.read(length) if length > 0 else b""
            code, resp_body = handle_aqi_ingest(raw_bytes, self.headers.get("Content-Type", ""))
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(resp_body)))
            self.end_headers()
            self.wfile.write(resp_body)
            return

        if path.startswith("/api/octo/"):
            return self.proxy_octo("POST")

        if path == "/api/vault/profiles":
            try:
                body = self.read_json_body()
                return self.send_json(200, vault_store.create_profile(DATA_DIR, body.get("name", ""), body.get("pin", "")))
            except Exception as e:
                return self.send_json(400, {"error": str(e)})

        if path == "/api/vault/unlock":
            try:
                body = self.read_json_body()
                return self.send_json(200, vault_store.unlock_profile(DATA_DIR, int(body.get("profile_id", 0)), body.get("pin", "")))
            except Exception as e:
                return self.send_json(401, {"error": str(e)})

        if path == "/api/vault/lock":
            vault_store.lock_session(self.headers.get("X-Vault-Token", ""))
            return self.send_json(200, {"ok": True})

        if path == "/api/vault/items":
            tok = self.headers.get("X-Vault-Token", "")
            try:
                body = self.read_json_body()
                return self.send_json(200, vault_store.upsert_item(DATA_DIR, tok, body))
            except PermissionError as e:
                return self.send_json(401, {"error": str(e)})
            except Exception as e:
                return self.send_json(400, {"error": str(e)})

        if path == "/api/alistair/event":
            try:
                body = self.read_json_body()
                alistair.record_event(DATA_DIR, body.get("type", ""), body.get("target"))
                return self.send_json(200, {"ok": True})
            except Exception as e:
                return self.send_json(400, {"error": str(e)})

        if path == "/api/ha/config":
            try:
                body = self.read_json_body()
                url = body.get("url") or DEFAULT_HA_URL
                token = body.get("token", "")
                if not token.strip():
                    return self.send_json(400, {"error": "Token is required"})
                save_ha_config(url, token)
                code, res = ha_request("GET", "/api/")
                return self.send_json(200 if code == 200 else 400, {"ok": code == 200, "detail": res})
            except Exception as e:
                return self.send_json(400, {"error": str(e)})

        if path.startswith("/api/ha/services/"):
            parts = path[len("/api/ha/services/"):].split("/", 1)
            if len(parts) != 2:
                return self.send_json(400, {"error": "Invalid service path"})
            domain, service = parts
            try:
                body = self.read_json_body()
            except Exception:
                body = {}
            code, res = ha_request("POST", f"/api/services/{domain}/{service}", body)
            return self.send_json(code, res if isinstance(res, dict) else {"result": res})

        return self.send_json(404, {"error": "Not found"})

    def do_DELETE(self):
        path = self.path.split("?", 1)[0]
        if path.startswith("/api/octo/"):
            return self.proxy_octo("DELETE")
        if path.startswith("/api/vault/items/"):
            tok = self.headers.get("X-Vault-Token", "")
            try:
                item_id = int(path[len("/api/vault/items/"):])
                return self.send_json(200, vault_store.delete_item(DATA_DIR, tok, item_id))
            except PermissionError as e:
                return self.send_json(401, {"error": str(e)})
            except Exception as e:
                return self.send_json(400, {"error": str(e)})
        return self.send_json(404, {"error": "Not found"})


if __name__ == "__main__":
    t = threading.Thread(target=refresh_cache_loop, daemon=True)
    t.start()
    pt = threading.Thread(target=theme_proxy.start_theme_proxy, daemon=True)
    pt.start()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), DashboardHandler)
    print(f"home-dashboard listening on :{PORT}", flush=True)
    server.serve_forever()
