#!/usr/bin/env python3
"""Lightweight reverse proxy that injects the shared Apple-frosted theme into HTML pages."""

from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import http.client
import json
import mimetypes
import os
import re
import threading
import time
import xml.etree.ElementTree as ET

PROXY_PORT = int(os.environ.get("THEME_PROXY_PORT", "3001"))
STATIC_DIR = os.environ.get("STATIC_DIR", "/app/static")

mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")

_catalog_lock = threading.Lock()
_catalog_cache = {"entries": [], "ts": 0}


def fetch_wiki_catalog():
    now = time.time()
    with _catalog_lock:
        if _catalog_cache["entries"] and now - _catalog_cache["ts"] < 30:
            return _catalog_cache["entries"]
    try:
        conn = http.client.HTTPConnection("kiwix", 8080, timeout=15)
        conn.request("GET", "/catalog/v2/entries?count=-1")
        resp = conn.getresponse()
        xml_bytes = resp.read()
        root = ET.fromstring(xml_bytes)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        entries = []
        for entry in root.findall("a:entry", ns):
            title = entry.findtext("a:title", "", ns)
            summary = entry.findtext("a:summary", "", ns)
            language = entry.findtext("a:language", "", ns)
            name = entry.findtext("a:name", "", ns)
            flavour = entry.findtext("a:flavour", "", ns)
            icon = ""
            href = ""
            for link in entry.findall("a:link", ns):
                rel = link.attrib.get("rel", "")
                ltype = link.attrib.get("type", "")
                if "thumbnail" in rel:
                    icon = link.attrib.get("href", "")
                elif ltype == "text/html":
                    href = link.attrib.get("href", "")
            if href and not href.endswith("/"):
                href += "/"
            entries.append({
                "title": title,
                "summary": summary,
                "language": language,
                "name": name,
                "flavour": flavour,
                "icon": icon,
                "href": href,
            })
        # Keep non-devdocs first, sorted cleanly
        entries.sort(key=lambda e: (e["name"].startswith("devdocs_"), e["language"] != "eng", e["title"].lower()))
        with _catalog_lock:
            _catalog_cache["entries"] = entries
            _catalog_cache["ts"] = now
        return entries
    except Exception:
        with _catalog_lock:
            return _catalog_cache["entries"]

UPSTREAMS = {
    "wiki.home.pi.local": ("kiwix", 8080),
    "wiki.pi.local": ("kiwix", 8080),
    "read.home.pi.local": ("kavita", 5000),
    "books.pi.local": ("kavita", 5000),
    "pdf.home.pi.local": ("bentopdf", 8080),
    "pdf.pi.local": ("bentopdf", 8080),
    "tools.home.pi.local": ("it-tools", 80),
    "tools.pi.local": ("it-tools", 80),
    "chef.home.pi.local": ("cyberchef", 8000),
    "chef.pi.local": ("cyberchef", 8000),
    "draw.home.pi.local": ("excalidraw", 80),
    "draw.pi.local": ("excalidraw", 80),
    "photos.home.pi.local": ("gallery-server", 2283),
    "gallery.pi.local": ("gallery-server", 2283),
    "music.home.pi.local": ("192.168.10.101", 4533),
    "navidrome.pi.local": ("192.168.10.101", 4533),
    "ha.home.pi.local": ("192.168.10.101", 8123),
    "ha.pi.local": ("192.168.10.101", 8123),
    "homeassistant.pi.local": ("192.168.10.101", 8123),
    "docs.home.pi.local": ("paperless", 8000),
    "paperless.pi.local": ("paperless", 8000),
    "dns.home.pi.local": ("192.168.10.101", 3006),
    "adguard.pi.local": ("192.168.10.101", 3006),
    "status.home.pi.local": ("uptime-kuma", 3001),
    "kuma.pi.local": ("uptime-kuma", 3001),
    "metrics.home.pi.local": ("beszel", 8090),
    "beszel.pi.local": ("beszel", 8090),
    "docker.home.pi.local": ("portainer", 9000),
    "portainer.pi.local": ("portainer", 9000),
    "map.home.pi.local": ("192.168.10.211", 8088),
    "map.pi.local": ("192.168.10.211", 8088),
}

INJECT_SNIPPET = (
    b'<link rel="stylesheet" href="http://home.pi.local/shared-theme.css">'
    b'<script src="http://home.pi.local/shared-nav.js" defer></script>'
)

HOP_HEADERS = {
    "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
    "te", "trailers", "transfer-encoding", "upgrade", "content-length",
    "content-encoding", "content-security-policy",
}


class ThemeProxyHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        return

    def _serve_local_static(self, rel_path):
        full = os.path.realpath(os.path.join(STATIC_DIR, rel_path))
        if not full.startswith(os.path.realpath(STATIC_DIR)) or not os.path.isfile(full):
            self.send_error(404, "Not found")
            return
        ctype, _ = mimetypes.guess_type(full)
        with open(full, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", f"{ctype or 'application/octet-stream'}; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "public, max-age=60")
        self.end_headers()
        self.wfile.write(data)

    def _proxy(self):
        host = (self.headers.get("Host") or "").split(":")[0].lower()
        req_path = self.path.split("?", 1)[0]

        if host in ("wiki.home.pi.local", "wiki.pi.local"):
            if req_path == "/" and self.command == "GET":
                return self._serve_local_static("wiki.html")
            if req_path in ("/wiki.css", "/wiki.js"):
                return self._serve_local_static(req_path.lstrip("/"))
            if req_path.startswith("/fonts/"):
                return self._serve_local_static(req_path.lstrip("/"))
            if req_path == "/api/wiki/catalog":
                payload = json.dumps({"entries": fetch_wiki_catalog()}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(payload)
                return

        target = UPSTREAMS.get(host)
        if not target:
            self.send_error(502, f"Unknown upstream host: {host}")
            return

        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else None

        headers = {}
        for k, v in self.headers.items():
            kl = k.lower()
            if kl in ("host", "accept-encoding", "connection"):
                continue
            headers[k] = v
        headers["Host"] = f"{target[0]}:{target[1]}"
        headers["Accept-Encoding"] = "identity"

        try:
            raw = None
            resp = None
            for attempt in range(2):
                try:
                    conn = http.client.HTTPConnection(target[0], target[1], timeout=120)
                    conn.request(self.command, self.path, body=body, headers=headers)
                    resp = conn.getresponse()
                    raw = resp.read()
                    break
                except (ConnectionRefusedError, OSError) as exc:
                    if attempt == 0:
                        time.sleep(1.0)
                        continue
                    raise exc
        except Exception as e:
            self.send_error(502, str(e))
            return

        ctype = (resp.getheader("Content-Type") or "").lower()
        if "text/html" in ctype and self.command == "GET":
            # Remove <meta http-equiv="Content-Security-Policy"> (e.g. Kiwix /viewer) so shared theme/nav load
            raw = re.sub(
                rb'<meta[^>]+http-equiv=["\']?Content-Security-Policy["\']?[^>]*>',
                b"",
                raw,
                flags=re.IGNORECASE | re.DOTALL,
            )
            base_asset = "http://100.83.26.115:3000" if (host == "100.83.26.115" or host == "pi" or host.endswith(".ts.net")) else "http://home.pi.local"
            snippet = (
                f'<link rel="stylesheet" href="{base_asset}/shared-theme.css">'
                f'<script src="{base_asset}/shared-nav.js" defer></script>'
            ).encode("utf-8")
            lower = raw.lower()
            idx = lower.rfind(b"</head>")
            if idx != -1:
                raw = raw[:idx] + snippet + raw[idx:]
            else:
                idx_body = lower.rfind(b"</body>")
                if idx_body != -1:
                    raw = raw[:idx_body] + snippet + raw[idx_body:]

        self.send_response(resp.status)
        for k, v in resp.getheaders():
            if k.lower() in HOP_HEADERS:
                continue
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self): self._proxy()
    def do_POST(self): self._proxy()
    def do_PUT(self): self._proxy()
    def do_DELETE(self): self._proxy()
    def do_PATCH(self): self._proxy()
    def do_OPTIONS(self): self._proxy()
    def do_HEAD(self): self._proxy()


def start_theme_proxy():
    srv = ThreadingHTTPServer(("0.0.0.0", PROXY_PORT), ThemeProxyHandler)
    print(f"theme-proxy listening on :{PROXY_PORT}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    start_theme_proxy()
