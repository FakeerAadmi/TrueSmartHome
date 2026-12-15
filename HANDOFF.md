# TrueSmartHome — Project & Session Handoff

> Open this folder in Antigravity on any machine (e.g. Lenovo `D:\TrueSmartHome`) and tell the agent: **"Read `HANDOFF.md` and continue from there."**

## Repositories
- **Main Homelab / Dashboard / Offline Internet:** `https://github.com/FakeerAadmi/TrueSmartHome.git` (`main`)
- **Sonora Music App (Android):** `https://github.com/FakeerAadmi/Sonora.git` (`TrueMusicAndroid/`)

---

## Network & Devices (LAN `192.168.10.0/24`)
| Device | IP / Host | Notes |
|---|---|---|
| **Main Router** | `192.168.10.1` | DHCP + Static leases |
| **Raspberry Pi 4 (Wired `eth0`)** | `192.168.10.101` | **Primary Pi IP** (also Tailscale `100.83.26.115`; `wlan0` is `192.168.10.50` — do not hardcode `wlan0`) |
| **Lenovo Laptop (Windows + GTX 1650)** | `192.168.10.67` | Runs **Frigate NVR** (`D:\frigate\`) in Docker Desktop |
| **Dahua XVR (`DH-XVR4A04`)** | `192.168.10.91` | Bound via DHCP MAC `00:e0:4c:a2:dc:11`; `MainFormat` tuned to `15 FPS / 2048 Kb/s`, `ExtraFormat` `352x288 / 640 Kb/s` |
| **AQI.in Monitor (`serialNo: 8856A6EF5E24`)** | `192.168.10.88` | Posts every 60s to `data.aqi.in` (rewritten in AdGuard to `192.168.10.101`, relayed upstream + pushed to HA) |
| **TP-Link Extender (1st Floor)** | Dual-band Normal Mode | 2.4 GHz (Ch 11, 20 MHz) + 5 GHz (Ch 44, 80 MHz) |
| **iPhone 11 (Wall Dashboard)** | Landscape `?kiosk=1` | Opens `http://home.pi.local/?kiosk=1` in Guided Access; in-app sheet viewer keeps subpages inside PWA |

---

## Services on Raspberry Pi (`192.168.10.101`)
Appdata lives under `/mnt/faststorage/appdata/` and bulk offline media under `/mnt/storage/offline-internet/`:

- **Caddy (`/mnt/faststorage/appdata/caddy/Caddyfile`):** Reverse proxy for `*.home.pi.local` and `data.aqi.in`.
- **AdGuard Home (`:3006`):** Rewrites `*.home.pi.local`, `*.pi.local`, and `data.aqi.in` → `192.168.10.101`.
- **Home Dashboard (`home.pi.local`, `:3000`):**
  - Source in `docker/home-dashboard/` (`server.py`, `alistair.py`, `collections_store.py`, `offline_dbs.py`, `vault_store.py`, `static/`).
  - **Note on container mounts:** `home-dashboard` bind-mounts individual `.py` files and `static/` from `/mnt/faststorage/appdata/home-dashboard/`. If adding a new `.py` module, copy it into the container (`docker cp ... home-dashboard:/app/`) or add its mount.
  - **HA config:** Stored server-side in `/mnt/faststorage/appdata/home-dashboard/data/ha_config.json` (excluded from git).
  - **Alistair:** Recognizes `?kiosk=1` (`X-Alistair-Device: Wall Console`) as `Shreyas | Wall Console` (not Shravani).
- **Home Assistant (`ha.home.pi.local`, `:8123`):**
  - Mosquitto MQTT integration connected (`192.168.10.101:1883`).
  - `lovelace.control` (`Material You` theme) includes **2nd Floor Air** (`sensor.aqi_monitor_*`) and `/control/aqi-detail`.
  - Automation `frigate_zone_person_alert` notifies `notify.mobile_app_pixel_8a` with snapshot when `person` enters `yard_inside` or `side_passage` (`30s` cooldown).
- **Offline Collections (`home.pi.local/collections.html`):**
  - Cloned to `/mnt/storage/offline-internet/collections/` (`fmhy`, `awesome-selfhosted`, `awesome-privacy`, `awesome`, `tldr`).
- **`go2rtc` (`:1984`, `:8554`):** Pulls `cam1`/`cam1_hd` (Side Wall) and `cam2`/`cam2_hd` (Main Gate & Yard) from `192.168.10.91:554`.
- **OctoPrint (`print.home.pi.local`, `:5006`):** Connected to **Anycubic Kobra 2 Neo** (bed mesh probed at `60 °C` and saved via `M500`).
- **Music PWA (`:4535`):** Source in `music-pwa/` (`server.py` + `static/`), providing a Navidrome `/rest/*` proxy and cross-device playback sync (`/api/sync`, `/api/command`).
- **Other Pi services:** Kiwix (`wiki`), Kavita (`read`), BentoPDF (`pdf`), Immich/Noodle (`photos`), Navidrome (`music`), Vivi Music, Paperless (`docs`), Uptime Kuma (`status`), Beszel (`metrics`), Portainer (`docker`), IT-Tools (`tools`), CyberChef (`chef`), Excalidraw (`draw`).

---

## Services on Lenovo (`192.168.10.67`)
- **Frigate NVR (`nvr.home.pi.local` → `192.168.10.67:5000`):**
  - Config & compose in `D:\frigate\config\config.yml` and `D:\frigate\docker-compose.yml`, media in `D:\frigate\media`.
  - Uses `preset-nvidia-h264` (GTX 1650) for decode + `cpu1` detector, MQTT `192.168.10.101:1883`.
  - Cameras & zones: `gate_yard` (`cam2`/`cam2_hd`, zone `yard_inside`), `side_wall` (`cam1`/`cam1_hd`, zone `side_passage`).
  - **Windows SSH note:** If pulling Docker images over SSH fails with `wincred` logon session error, use `docker --config D:\frigate\.docker pull ...` or `--pull never`.
