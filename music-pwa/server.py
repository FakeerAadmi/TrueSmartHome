#!/usr/bin/env python3
"""Lightweight async server for the Morphe/M3 Music PWA + Navidrome proxy + cross-device sync."""
import json
import os
import time
from pathlib import Path
from aiohttp import web, ClientSession

ROOT = Path(__file__).parent / "static"
NAVIDROME_URL = os.environ.get("NAVIDROME_URL", "http://127.0.0.1:4533")
PORT = int(os.environ.get("PORT", "4535"))

# In-memory cross-device playback state & pending remote commands
STATE = {
    "active_device": None,
    "devices": {},
    "commands": {},  # device_id -> list of {action, ts}
}


async def handle_sync_get(request: web.Request) -> web.Response:
    device_id = request.query.get("device_id", "")
    now = time.time()
    # Prune stale devices older than 12 hours
    stale = [k for k, v in STATE["devices"].items() if now - v.get("updatedAt", 0) > 43200]
    for k in stale:
        del STATE["devices"][k]
        if STATE["active_device"] == k:
            STATE["active_device"] = None

    cmds = STATE["commands"].pop(device_id, []) if device_id else []
    return web.json_response({
        "active_device": STATE["active_device"],
        "devices": STATE["devices"],
        "commands": cmds,
        "server_time": now,
    })


async def handle_sync_post(request: web.Request) -> web.Response:
    data = await request.json()
    dev_id = data.get("device_id")
    if not dev_id:
        return web.json_response({"error": "missing device_id"}, status=400)
    data["updatedAt"] = time.time()
    STATE["devices"][dev_id] = data
    if data.get("playing") or not STATE["active_device"]:
        STATE["active_device"] = dev_id
    return web.json_response({"ok": True})


async def handle_command(request: web.Request) -> web.Response:
    data = await request.json()
    target = data.get("target_device")
    action = data.get("action")
    if not target or not action:
        return web.json_response({"error": "missing target_device or action"}, status=400)
    STATE["commands"].setdefault(target, []).append({"action": action, "ts": time.time()})
    return web.json_response({"ok": True})


async def handle_navidrome_proxy(request: web.Request) -> web.StreamResponse:
    """Proxy /rest/* to Navidrome with streaming & Range header support."""
    session: ClientSession = request.app["http"]
    target_url = f"{NAVIDROME_URL}{request.rel_url}"
    fwd_headers = {}
    for h in ("Range", "Accept", "If-None-Match", "If-Modified-Since"):
        if h in request.headers:
            fwd_headers[h] = request.headers[h]

    async with session.request(request.method, target_url, headers=fwd_headers) as upstream:
        resp_headers = {}
        for h in ("Content-Type", "Content-Range", "Accept-Ranges", "ETag", "Cache-Control"):
            if h in upstream.headers:
                resp_headers[h] = upstream.headers[h]
        if "Content-Length" in upstream.headers and "Content-Encoding" not in upstream.headers:
            resp_headers["Content-Length"] = upstream.headers["Content-Length"]
        resp = web.StreamResponse(status=upstream.status, headers=resp_headers)
        await resp.prepare(request)
        async for chunk in upstream.content.iter_chunked(65536):
            await resp.write(chunk)
        await resp.write_eof()
        return resp


async def handle_index(request: web.Request) -> web.FileResponse:
    return web.FileResponse(ROOT / "index.html")


async def on_startup(app: web.Application) -> None:
    app["http"] = ClientSession()


async def on_cleanup(app: web.Application) -> None:
    await app["http"].close()


def create_app() -> web.Application:
    app = web.Application()
    app.on_startup.append(on_startup)
    app.on_cleanup.append(on_cleanup)
    app.router.add_get("/", handle_index)
    app.router.add_get("/api/sync", handle_sync_get)
    app.router.add_post("/api/sync", handle_sync_post)
    app.router.add_post("/api/command", handle_command)
    app.router.add_route("*", "/rest/{tail:.*}", handle_navidrome_proxy)
    app.router.add_static("/", ROOT, show_index=False)
    return app


if __name__ == "__main__":
    web.run_app(create_app(), host="0.0.0.0", port=PORT)
