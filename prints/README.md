# 3D Printing Hub

Central directory for 3D-printed smart home & room projects, slicer profiles, and parametric scripts.

## Printer & Setup
* **Printer:** Anycubic Kobra 2 Neo (`220 × 220 × 250 mm`, `0.4 mm` nozzle, direct-drive, PEI bed)
* **Control:** OctoPrint at `http://print.home.pi.local` (`192.168.10.101:5006`)
* **Slicer:** PrusaSlicer (active profiles live in `~/Library/Application Support/PrusaSlicer/`; backups are versioned in `profiles/prusaslicer/`)

## Structure
* `profiles/prusaslicer/` — Versioned PrusaSlicer print & filament `.ini` profiles
* `projects/` — Individual print projects (`stl/`, `scripts/`, `README.md`)
  * [solis_wall_lamp](projects/solis_wall_lamp/README.md) — 3-tier pleated Solis wall sconce with bayonet twist-lock & E27/B22/M10 bulb adapters
