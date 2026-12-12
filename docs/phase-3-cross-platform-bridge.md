# Phase 3: The Cross-Platform Family Bridge

The biggest challenge in multi-OS homes is that mom and dad won't use Apple Home, and you shouldn't have to fiddle with 5 different manufacturer apps on your iPhone. 

Home Assistant acts as the **Universal Translator**.

```
                +----------------------------+
                |    Home Assistant (Pi 4)   |
                +--------------+-------------+
                               |
         +---------------------+---------------------+
         |                                           |
+--------v----------+                     +----------v---------+
|  HomeKit Bridge   |                     |  Google Assistant  |
|  (Built-in HA)    |                     |  & Device Controls |
+--------+----------+                     +----------+---------+
         |                                           |
+--------v----------+                     +----------v---------+
| User: iPhone      |                     | User: Pixel        |
| User: Mac Air M1  |                     | Mom: Android Phone |
| (Apple Home App,  |                     | Dad: Android Phone |
|  Siri, Control Ctr|                     | (Google Home & QS) |
+-------------------+                     +--------------------+
```

---

## 1. For Your iPhone & Mac Air M1: Apple HomeKit Bridge

Home Assistant includes a certified **HomeKit Bridge** integration that mimics official HomeKit accessories.

### How to set it up:
1. In Home Assistant: **Settings** -> **Devices & Services** -> **Add Integration** -> **HomeKit Bridge**.
2. Select the domains you want exposed to Apple Home:
   * `switch`, `light`, `vacuum` (Dreame L10 Plus), `media_player` (Sony TV), `sensor` (AQI and Solar).
3. A QR code will pop up on your HA screen.
4. On your **iPhone**:
   * Open the native **Apple Home** app.
   * Tap `+` -> **Add Accessory** -> Scan the QR code.
   * Tap **Add Anyway** (Uncertified accessory prompt).
5. Assign devices to rooms (Living Room, Roof, etc.).

### Results for iPhone/Mac:
* Swipe down iOS Control Center: One-tap toggle for TV, vacuum, and lights.
* Ask Siri: *"Hey Siri, start vacuuming"* or *"Hey Siri, turn off the living room TV"*.
* Mac Air M1: Control all appliances directly from the macOS menu bar or Home widget.

---

## 2. For Your Pixel and Parents' Android Phones: Google Home & Android Controls

### Approach A: Home Assistant Companion App (Recommended for All Androids)
1. Install **Home Assistant** from the Google Play Store on your Pixel, Mom's phone, and Dad's phone.
2. Log each phone in with their own HA user account (create accounts in HA under **Settings -> People**).
3. **Android Quick Settings Device Controls**:
   * On Pixel and modern Android (Android 11+), swipe down the Quick Settings shade and tap **Device Controls** (or edit tiles to add it).
   * Select **Home Assistant**.
   * Star the 3-4 most important toggles for parents (e.g. Sony TV, Living Room Lights, Robot Vacuum Clean).
   * **Why parents love this**: They never need to launch an app. One swipe from the top of their screen gives them physical-feeling buttons.

### Approach B: Google Assistant Integration (Voice Control)
* Enable the Google Assistant integration via **Home Assistant Cloud (Nabu Casa)** (1-click) or via the **free Google Cloud Console DIY method**.
* Once connected, say to Google Assistant: *"Hey Google, start the vacuum"* or *"Hey Google, is the solar generating power?"*.

---

## 3. Location Tracking & Battery Sensors

With the HA Companion app installed on all 4 phones:
* Each phone creates a `device_tracker.<name>_phone` and `sensor.<name>_phone_battery_level`.
* HA creates a smart group: `zone.home`.
* When **all 4 trackers** leave `zone.home` -> The house enters **Away Mode**.
* When **any 1 tracker** enters `zone.home` -> The house enters **Welcome Mode**.
