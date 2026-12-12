# Phase 5: Repurposing Old Phones, Gaming PC & Maruti Dzire

---

## 1. Lenovo K30 Note: Wall-Mounted Touch Dashboard

Rather than gathering dust in a drawer, turn the Lenovo K30 Note into an always-on smart control center in the hallway or living room.

### Setup Guide:
1. **Prepare Phone**: Factory reset the K30 Note to clear bloatware. Connect it to home Wi-Fi.
2. **Mounting**: Use a magnetic phone mount or 3M Command velcro strips on a hallway wall near a power outlet. Keep it plugged in with an angled Micro-USB cable.
3. **App**: Install **Fully Kiosk Browser & Launcher** (or **WallPanel**).
4. **Configuration in Fully Kiosk**:
   * Set start URL to your Home Assistant dashboard: `http://<PI_IP>:8123/lovelace/wall-kiosk`.
   * Enable **Keep Screen On** (or use camera motion detection to wake the screen when someone approaches!).
   * Enable **Kiosk Mode** to lock down the interface so nobody accidentally leaves the screen.
5. **Dashboard Contents**:
   * Live Solar Generation gauge (Havells)
   * Indoor Air Quality badge (AQI.in)
   * Sony Bravia remote controls
   * One-tap "Start Vacuum" button
   * Weather & Time

---

## 2. Lenovo L340 Gaming Laptop: Headless Game Streaming

Turn your gaming PC into a private home game server so you can play your PC games on your **MacBook Air M1** in bed or on the **Sony Bravia TV** in 4K/60fps.

### Setup Guide:
1. **On Lenovo L340 (Windows)**:
   * Enable **Wake-on-LAN (WoL)** in Windows Device Manager and BIOS.
   * Download and install **Sunshine** (open-source low-latency game stream host: `https://github.com/LizardByte/Sunshine`).
   * Connect L340 to your router via Ethernet if possible for flawless 60+ FPS streaming.
2. **On MacBook Air M1**:
   * Download **Moonlight Game Streaming** for macOS.
   * Pair with Sunshine.
3. **On Sony Bravia TV**:
   * Install **Moonlight** from the Google TV / Android TV Play Store on the Bravia.
   * Pair a Bluetooth controller (PS4, Xbox, or cheap wireless gamepad) directly to the TV.
4. **In Home Assistant**:
   * Add the `wake_on_lan` switch in HA to turn on the L340 directly from your phone or Apple Watch!

---

## 3. Maruti Suzuki Swift Dzire 2013: Connected Car & Geofencing

The 2013 Swift Dzire has a standard 16-pin OBD-II port located under the dashboard above the pedals.

### Option A: 4G GPS Tracker with OBD-II (Zero Maintenance)
* **Hardware**: JioMotive, Onelap Micro, or standard 4G OBD GPS tracker.
* **Features**: Live car tracking, engine diagnostics, vehicle battery voltage, towing alerts.
* **HA Integration**: Uses Traccar or Webhook integration. When the car enters the home geofence:
  * Porch lights turn on.
  * AC / room pre-cools.
  * TV announces: *"Dzire has entered neighborhood"*.

### Option B: Repurposing the Moto G2 as a Dedicated Car Tracker
* If you replace the Moto G2 battery:
  1. Put an inexpensive SIM card with minimal data into the Moto G2.
  2. Install **Home Assistant Companion App** or **Traccar Client**.
  3. Keep the phone plugged into the Dzire's 12V socket (via a dual-port USB adapter) and hide it in the glove compartment or center console.
  4. Use an app like **Tasker** or **Automate**:
     * When power is connected (Engine On) -> Turn on GPS & Mobile Data.
     * When power is disconnected (Engine Off) -> Send last parking location and go to deep sleep.
