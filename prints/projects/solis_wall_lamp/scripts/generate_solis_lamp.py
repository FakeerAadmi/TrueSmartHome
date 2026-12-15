#!/usr/bin/env python3
"""
Parametric STL generator for the Solis Plug-In Wall Lamp (Hollow + Bayonet Lock + Bulb Socket)
Sized for Anycubic Kobra 2 Neo (220 x 220 x 250 mm build volume).

Outputs:
  1. solis_shade_hollow.stl      - 1.2 mm hollow pleated shade with 3-tab bayonet twist-lock skirt
  2. solis_base_mount.stl        - Base + bayonet collar + 54 mm snap-in bulb adapter bay + wall mount
  3. solis_adapter_e27_40mm.stl  - Snap-in adapter for standard E27 40 mm threaded-collar bulb holders
  4. solis_adapter_b22_28mm.stl  - Snap-in adapter for B22 / slim 28 mm bulb holders
  5. solis_adapter_m10.stl       - Snap-in adapter for M10x1 threaded-stem bulb holders
"""

import os
import struct
import numpy as np


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
STL_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "stl"))


def write_binary_stl(filepath: str, triangles: np.ndarray) -> None:
    """Write (N, 3, 3) float32 triangles to a binary STL file."""
    n_tris = len(triangles)
    v0 = triangles[:, 0]
    v1 = triangles[:, 1]
    v2 = triangles[:, 2]
    normals = np.cross(v1 - v0, v2 - v0)
    norms = np.linalg.norm(normals, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    normals = (normals / norms).astype(np.float32)

    with open(filepath, "wb") as f:
        header = b"Solis Plug-In Wall Lamp - Kobra 2 Neo".ljust(80, b"\0")
        f.write(header[:80])
        f.write(struct.pack("<I", n_tris))
        data = np.zeros(
            n_tris,
            dtype=[
                ("n", "<f4", (3,)),
                ("v0", "<f4", (3,)),
                ("v1", "<f4", (3,)),
                ("v2", "<f4", (3,)),
                ("attr", "<u2"),
            ],
        )
        data["n"] = normals
        data["v0"] = v0.astype(np.float32)
        data["v1"] = v1.astype(np.float32)
        data["v2"] = v2.astype(np.float32)
        data["attr"] = 0
        f.write(data.tobytes())


def catmull_rom_1d(pts_t: np.ndarray, pts_r: np.ndarray, t_eval: np.ndarray) -> np.ndarray:
    """Evaluate a smooth Catmull-Rom spline through (pts_t, pts_r) at t_eval in [0, 1]."""
    r = np.concatenate(([2 * pts_r[0] - pts_r[1]], pts_r, [2 * pts_r[-1] - pts_r[-2]]))
    out = np.zeros_like(t_eval, dtype=np.float64)
    for idx, tv in enumerate(t_eval):
        i = np.searchsorted(pts_t, tv, side="right") - 1
        i = max(0, min(i, len(pts_t) - 2))
        u = (tv - pts_t[i]) / max(1e-9, (pts_t[i + 1] - pts_t[i]))
        u2 = u * u
        u3 = u2 * u
        p0, p1, p2, p3 = r[i], r[i + 1], r[i + 2], r[i + 3]
        out[idx] = 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * u
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3
        )
    return out


def shade_profile(
    height: float = 222.0,
    n_z: int = 222,
    n_pleats: int = 40,
    pts_per_pleat: int = 6,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Generate outer & inner (n_z+1, n_ang) grids for the hollow shade.
    The bottom 10 mm of the inner wall blends into a smooth r_in = 42.0 mm
    mounting skirt with 3 chamfered bayonet locking tabs (zero supports).
    """
    pts_t = np.array([0.00, 0.10, 0.22, 0.34, 0.44, 0.53, 0.61, 0.70, 0.78, 0.85, 0.91, 0.96, 1.00])
    pts_r = np.array([46.0, 68.0, 87.0, 74.0, 60.0, 69.0, 76.0, 64.0, 51.0, 58.5, 62.0, 56.0, 50.0])

    t_eval = np.linspace(0.0, 1.0, n_z + 1)
    r_base = catmull_rom_1d(pts_t, pts_r, t_eval)
    z_vals = t_eval * height

    n_ang = n_pleats * pts_per_pleat
    theta = np.linspace(0.0, 2.0 * np.pi, n_ang, endpoint=False)
    u = (theta * n_pleats / (2.0 * np.pi)) % 1.0
    tri = 1.0 - 4.0 * np.abs(u - 0.5)
    pleat_wave = np.tanh(2.6 * tri) / np.tanh(2.6)

    amp = 0.052 * r_base[:, None]
    r_out = r_base[:, None] + amp * pleat_wave[None, :]
    r_in_pleat = r_out - 1.2

    # Smooth transition on inner wall from cylindrical skirt (r=42.0) at z=0..10 to pleated inner wall at z>=16
    blend = np.clip((z_vals[:, None] - 10.0) / 6.0, 0.0, 1.0)
    blend = blend * blend * (3.0 - 2.0 * blend)
    r_in = (1.0 - blend) * 42.0 + blend * r_in_pleat

    # Add 3 inward bayonet locking tabs on the inner skirt (120 deg apart, 18 deg wide, z=0.0..4.5)
    # Bottom has a 45-deg chamfer (z=0.0..2.0) so it prints cleanly without supports.
    tab_depth = np.zeros_like(r_in)
    for k in range(3):
        center = k * (2.0 * np.pi / 3.0)
        dtheta = np.abs(np.arctan2(np.sin(theta - center), np.cos(theta - center)))
        in_ang = dtheta <= np.radians(9.0)
        for iz, z in enumerate(z_vals):
            if 0.0 < z <= 2.0:
                d = 2.1 * (z / 2.0)
            elif 2.0 < z <= 4.5:
                d = 2.1
            else:
                d = 0.0
            if d > 0.0:
                tab_depth[iz, in_ang] = d

    r_in = r_in - tab_depth

    Xo = r_out * np.cos(theta[None, :])
    Yo = r_out * np.sin(theta[None, :])
    Xi = r_in * np.cos(theta[None, :])
    Yi = r_in * np.sin(theta[None, :])
    Z = np.broadcast_to(z_vals[:, None], Xo.shape)
    return Xo, Yo, Xi, Yi, Z, z_vals


def build_shade_hollow_stl(filepath: str, max_z=None) -> None:
    Xo, Yo, Xi, Yi, Z, z_vals = shade_profile()
    if max_z is not None:
        keep = z_vals <= max_z + 1e-6
        Xo, Yo, Xi, Yi, Z = Xo[keep], Yo[keep], Xi[keep], Yi[keep], Z[keep]
    n_z_p1, n_ang = Xo.shape
    tris = []

    for iz in range(n_z_p1 - 1):
        for ia in range(n_ang):
            ia_next = (ia + 1) % n_ang
            # Outer wall
            p00 = [Xo[iz, ia], Yo[iz, ia], Z[iz, ia]]
            p10 = [Xo[iz, ia_next], Yo[iz, ia_next], Z[iz, ia_next]]
            p01 = [Xo[iz + 1, ia], Yo[iz + 1, ia], Z[iz + 1, ia]]
            p11 = [Xo[iz + 1, ia_next], Yo[iz + 1, ia_next], Z[iz + 1, ia_next]]
            tris.append([p00, p10, p11])
            tris.append([p00, p11, p01])

            # Inner wall (reversed winding)
            q00 = [Xi[iz, ia], Yi[iz, ia], Z[iz, ia]]
            q10 = [Xi[iz, ia_next], Yi[iz, ia_next], Z[iz, ia_next]]
            q01 = [Xi[iz + 1, ia], Yi[iz + 1, ia], Z[iz + 1, ia]]
            q11 = [Xi[iz + 1, ia_next], Yi[iz + 1, ia_next], Z[iz + 1, ia_next]]
            tris.append([q00, q11, q10])
            tris.append([q00, q01, q11])

    # Bottom rim (z = 0, normal -Z)
    for ia in range(n_ang):
        ia_next = (ia + 1) % n_ang
        o0 = [Xo[0, ia], Yo[0, ia], Z[0, ia]]
        o1 = [Xo[0, ia_next], Yo[0, ia_next], Z[0, ia_next]]
        i0 = [Xi[0, ia], Yi[0, ia], Z[0, ia]]
        i1 = [Xi[0, ia_next], Yi[0, ia_next], Z[0, ia_next]]
        tris.append([o0, i0, i1])
        tris.append([o0, i1, o1])

    # Top rim (z = H, normal +Z)
    for ia in range(n_ang):
        ia_next = (ia + 1) % n_ang
        o0 = [Xo[-1, ia], Yo[-1, ia], Z[-1, ia]]
        o1 = [Xo[-1, ia_next], Yo[-1, ia_next], Z[-1, ia_next]]
        i0 = [Xi[-1, ia], Yi[-1, ia], Z[-1, ia]]
        i1 = [Xi[-1, ia_next], Yi[-1, ia_next], Z[-1, ia_next]]
        tris.append([o0, o1, i1])
        tris.append([o0, i1, i0])

    write_binary_stl(filepath, np.array(tris, dtype=np.float32))


def add_box(tris: list, x0: float, x1: float, y0: float, y1: float, z0: float, z1: float) -> None:
    c000, c100, c110, c010 = [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]
    c001, c101, c111, c011 = [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    tris.extend([[c000, c010, c110], [c000, c110, c100]])
    tris.extend([[c001, c101, c111], [c001, c111, c011]])
    tris.extend([[c000, c100, c101], [c000, c101, c001]])
    tris.extend([[c010, c011, c111], [c010, c111, c110]])
    tris.extend([[c000, c001, c011], [c000, c011, c010]])
    tris.extend([[c100, c110, c111], [c100, c111, c101]])


def add_annular_cylinder(
    tris: list, r_in: float, r_out: float, z0: float, z1: float, n_seg: int = 96
) -> None:
    theta = np.linspace(0.0, 2.0 * np.pi, n_seg, endpoint=False)
    xo, yo = r_out * np.cos(theta), r_out * np.sin(theta)
    if r_in > 0:
        xi, yi = r_in * np.cos(theta), r_in * np.sin(theta)
    for i in range(n_seg):
        j = (i + 1) % n_seg
        tris.append([[xo[i], yo[i], z0], [xo[j], yo[j], z0], [xo[j], yo[j], z1]])
        tris.append([[xo[i], yo[i], z0], [xo[j], yo[j], z1], [xo[i], yo[i], z1]])
        if r_in > 0:
            tris.append([[xi[i], yi[i], z0], [xi[j], yi[j], z1], [xi[j], yi[j], z0]])
            tris.append([[xi[i], yi[i], z0], [xi[i], yi[i], z1], [xi[j], yi[j], z1]])
            tris.append([[xo[i], yo[i], z0], [xi[i], yi[i], z0], [xi[j], yi[j], z0]])
            tris.append([[xo[i], yo[i], z0], [xi[j], yi[j], z0], [xo[j], yo[j], z0]])
            tris.append([[xo[i], yo[i], z1], [xo[j], yo[j], z1], [xi[j], yi[j], z1]])
            tris.append([[xo[i], yo[i], z1], [xi[j], yi[j], z1], [xi[i], yi[i], z1]])
        else:
            tris.append([[0.0, 0.0, z0], [xo[j], yo[j], z0], [xo[i], yo[i], z0]])
            tris.append([[0.0, 0.0, z1], [xo[i], yo[i], z1], [xo[j], yo[j], z1]])


def add_arc_segment(
    tris: list, r_in: float, r_out: float, z0: float, z1: float, a0: float, a1: float, n_seg: int = 24
) -> None:
    """Append a watertight cylindrical arc sector from angle a0 to a1 (radians)."""
    angles = np.linspace(a0, a1, n_seg + 1)
    xo, yo = r_out * np.cos(angles), r_out * np.sin(angles)
    xi, yi = r_in * np.cos(angles), r_in * np.sin(angles)

    for i in range(n_seg):
        # Outer
        tris.append([[xo[i], yo[i], z0], [xo[i + 1], yo[i + 1], z0], [xo[i + 1], yo[i + 1], z1]])
        tris.append([[xo[i], yo[i], z0], [xo[i + 1], yo[i + 1], z1], [xo[i], yo[i], z1]])
        # Inner
        tris.append([[xi[i], yi[i], z0], [xi[i + 1], yi[i + 1], z1], [xi[i + 1], yi[i + 1], z0]])
        tris.append([[xi[i], yi[i], z0], [xi[i], yi[i], z1], [xi[i + 1], yi[i + 1], z1]])
        # Bottom
        tris.append([[xo[i], yo[i], z0], [xi[i], yi[i], z0], [xi[i + 1], yi[i + 1], z0]])
        tris.append([[xo[i], yo[i], z0], [xi[i + 1], yi[i + 1], z0], [xo[i + 1], yo[i + 1], z0]])
        # Top
        tris.append([[xo[i], yo[i], z1], [xo[i + 1], yo[i + 1], z1], [xi[i + 1], yi[i + 1], z1]])
        tris.append([[xo[i], yo[i], z1], [xi[i + 1], yi[i + 1], z1], [xi[i], yi[i], z1]])

    # End caps at a0 and a1
    tris.append([[xi[0], yi[0], z0], [xo[0], yo[0], z0], [xo[0], yo[0], z1]])
    tris.append([[xi[0], yi[0], z0], [xo[0], yo[0], z1], [xi[0], yi[0], z1]])
    tris.append([[xo[-1], yo[-1], z0], [xi[-1], yi[-1], z0], [xi[-1], yi[-1], z1]])
    tris.append([[xo[-1], yo[-1], z0], [xi[-1], yi[-1], z1], [xo[-1], yo[-1], z1]])


def build_base_mount_stl(filepath: str) -> None:
    """
    Base + Bayonet Twist-Lock Collar + Snap-In Bulb Adapter Bay:
      - Outer cylinder: r_out=52 (104 mm dia), z=0..18
      - Bayonet locking collar: r_out=41.6 (r_in=37.6), z=18..28 with 3 L-shaped twist-lock slots
        (shade drops down at entry notch, twists 25 deg clockwise, locks under upper lip)
      - Raised deck at z=14..18 with a 54.4 mm center bay (r_in=27.2) + snap-in retention lip (r=26.7)
        for modular E27 / B22 / M10 bulb holder adapter plates
      - Rear wall-mount arm + 56 x 85 mm Command-strip plate + 7 mm cord slot
    """
    tris = []

    # Outer base ring (r_in=36.5, r_out=52.0, z=0..18)
    add_annular_cylinder(tris, r_in=36.5, r_out=52.0, z0=0.0, z1=18.0, n_seg=96)

    # Raised internal deck at z=14..18 (r_in=27.4, r_out=37.6) with 6 radial vent slots
    # Built as 6 solid arc sectors leaving 12-deg vent gaps
    for k in range(6):
        a0 = k * (2.0 * np.pi / 6.0) + np.radians(6.0)
        a1 = (k + 1) * (2.0 * np.pi / 6.0) - np.radians(6.0)
        add_arc_segment(tris, r_in=27.4, r_out=37.6, z0=14.0, z1=18.0, a0=a0, a1=a1, n_seg=12)

    # Solid lower ring under the deck (r_in=25.0, r_out=36.6, z=0..14) so the deck & vent slots
    # sit on solid support with zero floating bridges, leaving a 20-deg rear cord channel (z=0..10).
    add_arc_segment(
        tris, r_in=25.0, r_out=36.6, z0=0.0, z1=14.0,
        a0=np.radians(-80.0), a1=np.radians(260.0), n_seg=72
    )
    # 45-deg stepped gable over the rear cord pass-through (z=9..14) so zero flat bridges
    for s in range(5):
        z_lo = 9.0 + s
        z_hi = 10.0 + s
        gap = np.radians(10.0 - 2.0 * s)
        if gap > np.radians(1.0):
            add_arc_segment(
                tris, r_in=25.0, r_out=36.6, z0=z_lo, z1=z_hi,
                a0=np.radians(270.0) - np.radians(10.0), a1=np.radians(270.0) - gap, n_seg=3
            )
            add_arc_segment(
                tris, r_in=25.0, r_out=36.6, z0=z_lo, z1=z_hi,
                a0=np.radians(270.0) + gap, a1=np.radians(270.0) + np.radians(10.0), n_seg=3
            )
        else:
            add_arc_segment(
                tris, r_in=25.0, r_out=36.6, z0=z_lo, z1=14.0,
                a0=np.radians(260.0), a1=np.radians(280.0), n_seg=6
            )
    # Inner adapter bay wall (r_in=27.4, r_out=29.8, z=14..18)
    add_annular_cylinder(tris, r_in=27.4, r_out=29.8, z0=14.0, z1=18.0, n_seg=72)

    # Bayonet collar cylinder (r_in=36.5, r_out=39.5, z=18..28)
    # Leaves 0.4 mm radial clearance to the shade's inward tabs (r=39.9)
    add_annular_cylinder(tris, r_in=36.5, r_out=39.5, z0=18.0, z1=28.0, n_seg=96)

    # 3 outward-protruding bayonet locking lugs (at 60, 180, 300 deg; 24 deg wide)
    # 45-deg chamfer underneath (z=22.7..24.8) for zero-support printing, flat top z=24.8..28.0.
    # Shade inward tabs (z_base=18..22.5) drop through the wide gaps, then twist under these lugs.
    n_chamfer_steps = 6
    for k in range(3):
        center = k * (2.0 * np.pi / 3.0) + np.radians(60.0)
        a0 = center - np.radians(12.0)
        a1 = center + np.radians(12.0)
        for s in range(n_chamfer_steps):
            z_lo = 22.7 + (2.1 * s / n_chamfer_steps)
            z_hi = 22.7 + (2.1 * (s + 1) / n_chamfer_steps)
            r_lug = 39.5 + (2.1 * (s + 1) / n_chamfer_steps)
            add_arc_segment(tris, 39.4, r_lug, z_lo, z_hi, a0, a1, n_seg=10)
        add_arc_segment(tris, 39.4, 41.6, 24.8, 28.0, a0, a1, n_seg=10)

    # Rear wall-mount arm (y = -91..-48, with 7 mm central cord slot)
    add_box(tris, -20.0, -3.5, -91.0, -48.0, 0.0, 18.0)
    add_box(tris, 3.5, 20.0, -91.0, -48.0, 0.0, 18.0)
    add_box(tris, -3.5, 3.5, -91.0, -48.0, 7.0, 18.0)

    # Vertical wall-mount plate (y = -96..-91, 56 x 85 mm, 7 mm cord notch at bottom)
    add_box(tris, -28.0, -3.5, -96.0, -91.0, 0.0, 85.0)
    add_box(tris, 3.5, 28.0, -96.0, -91.0, 0.0, 85.0)
    add_box(tris, -3.5, 3.5, -96.0, -91.0, 9.0, 85.0)

    write_binary_stl(filepath, np.array(tris, dtype=np.float32))


def build_bulb_adapter_stl(filepath: str, hole_diameter: float) -> None:
    """
    Snap-in adapter disc (OD=54.0 mm, thickness=4.0 mm) that seats into the
    54.4 mm adapter bay in solis_base_mount.stl, with a custom center hole
    for E27 (40.5 mm), B22/slim (28.5 mm), or M10 threaded stem (10.5 mm).
    """
    tris = []
    r_in = hole_diameter / 2.0
    # Main disc (r_out = 27.0 mm -> 54.0 mm OD, 0.4 mm total clearance in 54.4 mm bay)
    add_annular_cylinder(tris, r_in=r_in, r_out=27.0, z0=0.0, z1=4.0, n_seg=72)
    # Small raised reinforcement collar around the socket hole (z=4..7 mm)
    if r_in + 3.0 < 26.5:
        add_annular_cylinder(tris, r_in=r_in, r_out=r_in + 3.0, z0=4.0, z1=7.0, n_seg=72)
    write_binary_stl(filepath, np.array(tris, dtype=np.float32))


if __name__ == "__main__":
    shade_dir = os.path.join(STL_DIR, "shade")
    base_dir = os.path.join(STL_DIR, "base")
    adapters_dir = os.path.join(STL_DIR, "adapters")
    for d in (shade_dir, base_dir, adapters_dir):
        os.makedirs(d, exist_ok=True)
    build_shade_hollow_stl(os.path.join(shade_dir, "solis_shade_hollow.stl"))
    build_shade_hollow_stl(os.path.join(shade_dir, "solis_shade_test_half.stl"), max_z=111.0)
    build_base_mount_stl(os.path.join(base_dir, "solis_base_mount.stl"))
    build_bulb_adapter_stl(os.path.join(adapters_dir, "solis_adapter_e27_40mm.stl"), hole_diameter=40.5)
    build_bulb_adapter_stl(os.path.join(adapters_dir, "solis_adapter_b22_28mm.stl"), hole_diameter=28.5)
    build_bulb_adapter_stl(os.path.join(adapters_dir, "solis_adapter_m10.stl"), hole_diameter=10.5)
    print("Generated all STL files in:", STL_DIR)
