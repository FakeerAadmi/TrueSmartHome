#!/usr/bin/env python3
"""Lightweight reverse proxy that injects the shared Apple-frosted theme into HTML pages."""

from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import http.client
import os

PROXY_PORT = int(os.environ.get("THEME_PROXY_PORT", "3001"))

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

    def _proxy(self):
        host = (self.headers.get("Host") or "").split(":")[0].lower()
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
            conn = http.client.HTTPConnection(target[0], target[1], timeout=30)
            conn.request(self.command, self.path, body=body, headers=headers)
            resp = conn.getresponse()
            raw = resp.read()
        except Exception as e:
            self.send_error(502, str(e))
            return

        ctype = (resp.getheader("Content-Type") or "").lower()
        if "text/html" in ctype and self.command == "GET":
            lower = raw.lower()
            idx = lower.rfind(b"</head>")
            if idx != -1:
                raw = raw[:idx] + INJECT_SNIPPET + raw[idx:]
            else:
                idx_body = lower.rfind(b"</body>")
                if idx_body != -1:
                    raw = raw[:idx_body] + INJECT_SNIPPET + raw[idx_body:]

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
