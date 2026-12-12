# Phase 1: Raspberry Pi 4 Foundation Setup

## 1. Operating System: Home Assistant OS (HAOS)

For the Raspberry Pi 4, **Home Assistant OS (HAOS)** is the officially recommended deployment mode. It gives you supervisor support, 1-click Add-ons (Tailscale, AdGuard, Mosquitto), and OTA updates.

### Hardware Recommendation:
* **Storage**: If possible, use a cheap **120GB/240GB USB 3.0 SATA SSD** rather than a microSD card. MicroSD cards often degrade after 1-2 years due to Home Assistant's frequent database logging (recorder). If using an SD card initially, install the `Samba Backup` add-on to keep daily Google Drive/local backups.
* **Power Supply**: Use the official Raspberry Pi 15W USB-C power supply (5.1V / 3.0A).
* **Network**: Connect via Ethernet cable to your primary Wi-Fi router for rock-solid stability.

### Flashing HAOS:
1. Download **Raspberry Pi Imager** on your Mac Air M1 or Windows PC.
2. In Imager: Choose OS -> **Other specific-purpose OS** -> **Home assistants and home automation** -> **Home Assistant** -> **Home Assistant OS for Raspberry Pi 4 / 400**.
3. Choose your storage drive (SSD or SD card) and click **Write**.
4. Plug into Pi 4, connect Ethernet, and boot.
5. In 5-10 minutes, open your browser to `http://homeassistant.local:8123` (or find the Pi's IP in your router admin).

---

## 2. Essential Add-ons Setup

Once the onboarding wizard finishes:
Go to **Settings** -> **Add-ons** -> **Add-on Store**:

### 1. Tailscale (Remote Access Without Port Forwarding)
* Install the **Tailscale** add-on and start it.
* Open Web UI, authenticate with your Google/Apple account.
* Install Tailscale on your iPhone, Pixel, and parents' phones.
* **Benefit**: You can open `http://homeassistant.local:8123` from 4G/5G anywhere in the world as if you were on your home Wi-Fi, completely encrypted and without exposing ports to the public internet.

### 2. AdGuard Home (Network-Wide Ad & Tracker Blocker)
* Install **AdGuard Home** from the Add-on Store.
* Start it and open Web UI.
* Set your home router's primary DNS to the Raspberry Pi 4's IP address.
* **Benefit**: Sony Bravia TV UI ads, in-app ads on Mom & Dad's Androids, and tracking beacons are blocked before they hit your devices.

### 3. File Editor & Terminal/SSH
* Install **Studio Code Server** or **File Editor** for editing `configuration.yaml` and `automations.yaml` directly in the browser.

### 4. HACS (Home Assistant Community Store)
* Needed for the Havells Inverter (`solarman`) and Dreame Vacuum (`dreame_vacuum`) custom components.
* Open Terminal in HA:
  ```bash
  wget -O - https://get.hacs.xyz | bash -
  ```
* Restart Home Assistant, go to **Settings -> Devices & Services -> Add Integration -> HACS**.
