# TrueSmartHome

A self-hosted home server, offline internet archive, smart-home control plane, and native Android companion—built around a Raspberry Pi 4, a Lenovo laptop with a GTX 1650 doing the heavy lifting, and a slightly judgmental British butler named **Alistair**.

The goal wasn't to build a homelab that looks like a spaceship cockpit. It was to build a house that still works when the fibre goes down, doesn't phone home to Silicon Valley, and feels calm to use on a Tuesday afternoon.

---

## What's Inside

### 1. `home.pi.local` — The Dashboard & Alistair
- **Zero-dependency Python backend** ([`server.py`](docker/home-dashboard/server.py)) running on Alpine (~15 MB RAM), caching service probes in the background so page loads stay near-instant.
- **Apple-inspired frosted glass UI** ([`index.html`](docker/home-dashboard/static/index.html), [`styles.css`](docker/home-dashboard/static/styles.css), [`app.js`](docker/home-dashboard/static/app.js)) with locally bundled **Instrument Serif** and **Plus Jakarta Sans** (`100%` offline, zero external CDNs).
- **Alistair** ([`alistair.py`](docker/home-dashboard/alistair.py)): A posh, dry-witted British steward (equal parts Benedict Cumberbatch impatience, Stephen Fry melancholy, and Shashi Tharoor vocabulary) with **200+ context-aware remarks** and persistent usage memory. He notices when the Pi is running hot, when you set the bedroom AC to 16 °C like you're preserving Victorian taxidermy, or when you've opened Wikipedia four times in an hour.
- **Same-origin Home Assistant proxy**: Live controls for Havells Solar generation, Bedroom AC (`-1°` / `+1°` / toggle), Dreame L10 Prime room-by-room cleaning, Wake-on-LAN for the Lenovo PC, TV toggle, and AdGuard DNS pause—with explicit `Off` / `Switched off` states.

### 2. Offline Internet (`*.home.pi.local`)
All local services share a unified dark frosted-glass theme and a Shadow-DOM quick-switcher dock injected on the fly by [`theme_proxy.py`](docker/home-dashboard/theme_proxy.py) + [`shared-theme.css`](docker/home-dashboard/static/shared-theme.css) + [`shared-nav.js`](docker/home-dashboard/static/shared-nav.js), routed through Caddy with `zstd` + `gzip` compression and AdGuard Home DNS rewrites:

| Subdomain | Service | Purpose |
| :--- | :--- | :--- |
| `home.pi.local` | Home Dashboard | Alistair, Spotlight search & Home Assistant controls |
| `wiki.home.pi.local` | Kiwix | Offline English & Hindi Wikipedia, Medical, iFixit, Cooking, Gardening, Wikivoyage, DevDocs |
| `read.home.pi.local` | Kavita | Offline eBooks, PDFs, manuals & comics |
| `pdf.home.pi.local` | BentoPDF | Client-side WebAssembly PDF merge, split, compress & convert |
| `photos.home.pi.local` | Noodle Gallery (Immich) | Self-hosted photo & video library (with ML offloaded to Lenovo) |
| `music.home.pi.local` | Navidrome | Self-hosted music streaming |
| `tools.home.pi.local` | IT-Tools | Everyday converters, encoders & utilities |
| `chef.home.pi.local` | CyberChef | Data & file decoding workbench |
| `draw.home.pi.local` | Excalidraw | Offline whiteboard & diagrams |
| `ha.home.pi.local` | Home Assistant | Full smart-home automation backend |
| `docs.home.pi.local` | Paperless | Document & receipt archive |
| `dns.home.pi.local` | AdGuard Home | Network-wide ad-blocking & `.pi.local` DNS rewrites |
| `status.home.pi.local` | Uptime Kuma | Service health monitor |

### 3. Split-Brain Compute (Pi + Lenovo Offload)
The Raspberry Pi handles storage, DNS, Caddy, Home Assistant, and lightweight containers, while **Immich Machine Learning** (CLIP smart search, face recognition, OCR) is offloaded over LAN to the Lenovo laptop's **GTX 1650 (CUDA)**—cutting ~1.3 GB RAM and ~55% CPU off the Pi.

### 4. `HomeHubAndroid` — Native Android App & Widgets
Located in [`HomeHubAndroid/`](HomeHubAndroid/), built in Kotlin + Jetpack Compose:
- Matches the web dashboard's neutral `#0e0e10` / `#f5f5f7` frosted aesthetic and `FontFamily.Serif` typography.
- Automatically resolves `home.pi.local` → `192.168.10.100:3000` → Tailscale fallback (`100.83.26.115:3000`).
- Built-in WebView with a frosted `← Home` bar for opening any `*.home.pi.local` app seamlessly.
- **Two Home Screen Widgets:**
  1. **Alistair & Home Controls (`4×2`)**: Live Alistair remark + one-tap AC toggle, Dreame clean, and Lenovo Wake.
  2. **Offline Library & Tools (`4×1`)**: Instant shortcuts to Wiki, Reading, PDF Tools, Photos, and Music.

### 5. `Sonora` / `TrueMusicAndroid` & Home Assistant Config
- [`TrueMusicAndroid/`](TrueMusicAndroid/): Native Android music player bridging Navidrome and YouTube Music.
- [`homeassistant/`](homeassistant/): Automations, scripts, room-by-room vacuum switches, solar billing templates, and Lovelace configuration.

---

## Running `home-dashboard` Locally or on a Pi

```bash
cd docker/home-dashboard
python3 server.py
```

Or via Docker (`python:3.12-alpine`) behind Caddy with `*.home.pi.local` pointed at your host.
