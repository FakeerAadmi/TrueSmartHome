# Phase 2: Core Device Integrations

---

## 1. Havells Solar Inverter Integration

Havells grid-tied and hybrid inverters in India typically use OEM loggers manufactured by I-Solar / Solarman (stick Wi-Fi loggers plugged into the bottom DB9 or USB port).

### Integration Method: `solarman` via HACS (Local Modbus TCP)
The `solarman` integration talks directly to the Wi-Fi stick on port `8899` over your local network—zero cloud dependency and 5-10 second live refresh rates.

### Step-by-step:
1. Open **HACS** -> Integrations -> Search for `Solarman` (by StephanJoubert or davidrapan). Click **Download**.
2. Restart Home Assistant.
3. Reserve a static IP for your inverter's Wi-Fi stick in your home router (e.g. `192.168.1.150`).
4. Find the **Logger Serial Number** (it is printed on the barcode sticker of the Wi-Fi stick, usually starting with `17xxxx`, `21xxxx`, or `23xxxx`).
5. In Home Assistant: **Settings** -> **Devices & Services** -> **Add Integration** -> **Solarman**.
6. Enter:
   * **Inverter Name**: `Havells Solar`
   * **Inverter IP**: `192.168.1.150`
   * **Port**: `8899`
   * **Logger Serial**: `<Serial number on stick>`
   * **Lookup file**: Select standard single-phase/three-phase inverter profile (e.g., `sofar_lsw3.yaml` or `solis_hybrid.yaml` or `deye_hybrid.yaml` based on your exact Havells OEM chassis).
7. Once loaded, you will get:
   * `sensor.havells_solar_daily_production`
   * `sensor.havells_solar_active_power` (current W/kW)
   * `sensor.havells_solar_grid_voltage`
   * Inverter temperature and status.
8. Go to **Settings -> Dashboards -> Energy** and add `sensor.havells_solar_daily_production` under **Solar Production**.

---

## 2. AQI.in Air Quality Sensor

AQI.in (Prana Air) monitors push particulate (PM2.5, PM10), CO2, TVOC, Temperature, and Humidity.

### Integration Method A: AQI.in Cloud REST API
AQI.in provides an API token through their user dashboard at `https://www.aqi.in/dashboard`.

1. Log into your account on `aqi.in`.
2. Locate your device ID and API Key under **Account Settings / API Access**.
3. Add a REST sensor to `configuration.yaml`:
   ```yaml
   sensor:
     - platform: rest
       name: "AQI.in Indoor Air Quality"
       resource: "https://api.aqi.in/v1/mobile/deviceData?deviceId=YOUR_DEVICE_ID"
       headers:
         Authorization: "Bearer YOUR_API_TOKEN"
       scan_interval: 180
       value_template: "{{ value_json.data.aqi }}"
       unit_of_measurement: "AQI"
       json_attributes_path: "$.data"
       json_attributes:
         - pm25
         - pm10
         - co2
         - temperature
         - humidity
   ```

### Integration Method B: Local IP / MQTT (If Model Supports Local Push)
* If your model has a local web configuration portal (browse to the device IP), enable local MQTT reporting and point it to the Mosquitto broker on your Raspberry Pi 4.

---

## 3. Dreame L10 Plus Robot Vacuum

The Dreame L10 Plus (with auto-empty dock) can be added via the native **Dreame Vacuum** custom integration.

### Setup:
1. Open **HACS** -> Search `Dreame Vacuum` -> Install and restart HA.
2. In HA: **Settings** -> **Devices & Services** -> **Add Integration** -> **Dreame Vacuum**.
3. Log in with your **Dreamehome** or **Mi Home (Xiaomi)** account credentials (select your account server region, typically India or Singapore).
4. The vacuum entity `vacuum.dreame_l10_plus` will appear with:
   * Cleaning modes (Quiet, Standard, Strong, Turbo)
   * Mopping water levels
   * Live cleaning map & rooms
   * Auto-empty dock controls & dustbin full sensors
   * Consumables lifecycle (Filter, main brush, side brush wear %)

---

## 4. Sony Bravia TV

Sony Bravia models running Android TV / Google TV or Sony Linux Smart OS have built-in IP control.

### Setup:
1. On the Sony Bravia TV:
   * Go to **Settings** -> **Network** -> **Home Network Setup** -> **IP Control**.
   * Set **Pre-Shared Key** (PSK) to something simple like `1234` or enable **Simple IP Control**.
   * Turn **Remote Start** to **ON** (allows HA to turn on the TV when it is asleep).
2. In Home Assistant:
   * The TV will automatically pop up in **Discovered Devices**.
   * Enter the PSK if prompted.
3. You now have full media control: Power, Source Selection (HDMI 1, HDMI 2, YouTube), Volume, and Playing State.
