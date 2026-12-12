# Phase 4: Production Automations

These automations combine your specific devices to deliver real everyday convenience without user intervention.

---

## 1. "Silent House" Autonomous Cleaning
* **Trigger**: When all family members leave the house for more than 15 minutes.
* **Condition**: Dreame L10 Plus battery > 50%, and cleaning hasn't run yet today.
* **Action**: Start Dreame L10 Plus in Standard cleaning mode. If anyone returns home while it is cleaning, pause and dock the vacuum immediately.

```yaml
alias: "Vacuum: Autonomous Clean When House Is Empty"
trigger:
  - platform: state
    entity_id: zone.home
    to: "0"
    for:
      minutes: 15
condition:
  - condition: time
    after: "09:00:00"
    before: "19:00:00"
  - condition: numeric_state
    entity_id: vacuum.dreame_l10_plus
    attribute: battery_level
    above: 50
action:
  - service: vacuum.start
    target:
      entity_id: vacuum.dreame_l10_plus
  - service: notify.notify
    data:
      title: "Robot Vacuum"
      message: "Everyone is out. Dreame L10 Plus started cleaning."
```

---

## 2. Solar Excess Energy Routing
* **Trigger**: Havells solar active power exceeds 2.5 kW.
* **Action**: Send a notification or auto-trigger heavy power consumers (e.g., charge robot vacuum, notify to start washing machine or geyser).

```yaml
alias: "Solar: High Excess Generation Alert"
trigger:
  - platform: numeric_state
    entity_id: sensor.havells_solar_active_power
    above: 2500
    for:
      minutes: 10
action:
  - service: notify.notify
    data:
      title: "☀️ Free Solar Energy Available"
      message: "Havells Solar is generating over 2.5kW! Great time to run washing machine, AC, or charge appliances."
```

---

## 3. High PM2.5 / Poor Air Quality Alert on Sony Bravia TV
* **Trigger**: AQI.in indoor PM2.5 goes above 100 ug/m³ (Poor/Severe).
* **Condition**: Sony Bravia TV is currently ON (`playing` or `on`).
* **Action**: Display an on-screen toast notification on the TV warning the family to close balcony doors/windows.

```yaml
alias: "AQI: TV Alert on Hazardous Air"
trigger:
  - platform: numeric_state
    entity_id: sensor.aqi_in_indoor_pm25
    above: 100
    for:
      minutes: 5
condition:
  - condition: state
    entity_id: media_player.sony_bravia_tv
    state: "on"
action:
  - service: notify.sony_bravia_tv
    data:
      title: "⚠️ High Indoor PM2.5"
      message: "Indoor air quality has degraded. Please close open windows."
```

---

## 4. Entertainment Conflict Resolution (TV & Vacuum)
* **Trigger**: Sony Bravia TV turns ON.
* **Condition**: Dreame L10 Plus is currently cleaning in the living room.
* **Action**: Pause cleaning or return to dock so vacuum motor noise doesn't interfere with TV watching.

```yaml
alias: "Media: Pause Vacuum When Sony TV Starts"
trigger:
  - platform: state
    entity_id: media_player.sony_bravia_tv
    to: "on"
condition:
  - condition: state
    entity_id: vacuum.dreame_l10_plus
    state: "cleaning"
action:
  - service: vacuum.pause
    target:
      entity_id: vacuum.dreame_l10_plus
  - service: notify.persistent_notification
    data:
      title: "Vacuum Paused"
      message: "Dreame L10 Plus paused because TV was turned on."
```
