"""Generate optimized binary glTF 2.0 (.glb) 3D assets for SafeLink AI.

Produces:
  - dashboard/public/assets/vehicle/exterior.glb
  - dashboard/public/assets/vehicle/interior.glb
  - dashboard/public/assets/vehicle/exploded-view.glb
  - dashboard/public/assets/hardware/esp32.glb
  - dashboard/public/assets/hardware/mpu6050.glb
  - dashboard/public/assets/hardware/neo6m.glb
  - dashboard/public/assets/hardware/ra02.glb
  - dashboard/public/assets/hardware/l298n.glb
  - dashboard/public/assets/environment/smart-road.glb
  - dashboard/public/assets/environment/city-scene.glb
"""

import json
import math
import os
import struct
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

OUT_ROOT = Path(__file__).resolve().parents[1] / "public" / "assets"


def hex_rgba(h: str, alpha: float = 1.0) -> List[float]:
    h = h.lstrip("#")
    return [
        round(int(h[0:2], 16) / 255.0, 4),
        round(int(h[2:4], 16) / 255.0, 4),
        round(int(h[4:6], 16) / 255.0, 4),
        alpha,
    ]


def make_box(sx: float, sy: float, sz: float) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    hx, hy, hz = sx / 2.0, sy / 2.0, sz / 2.0
    faces = [
        ([0, 0, 1], [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
        ([0, 0, -1], [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
        ([0, 1, 0], [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
        ([0, -1, 0], [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
        ([1, 0, 0], [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
        ([-1, 0, 0], [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
    ]
    positions: List[Tuple[float, float, float]] = []
    normals: List[Tuple[float, float, float]] = []
    indices: List[int] = []
    for n, quad in faces:
        base = len(positions)
        for v in quad:
            positions.append(v)
            normals.append(tuple(n))
        indices.extend([base, base + 1, base + 2, base, base + 2, base + 3])
    return (
        np.array(positions, dtype=np.float32),
        np.array(normals, dtype=np.float32),
        np.array(indices, dtype=np.uint16),
    )


def make_cylinder(
    radius: float,
    height: float,
    segments: int = 20,
    axis: str = "y",
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    half = height / 2.0
    positions: List[Tuple[float, float, float]] = []
    normals: List[Tuple[float, float, float]] = []
    indices: List[int] = []

    def orient(x: float, y: float, z: float) -> Tuple[float, float, float]:
        if axis == "x":
            return (y, x, z)
        if axis == "z":
            return (x, z, y)
        return (x, y, z)

    # Side ring
    for i in range(segments):
        a0 = 2.0 * math.pi * i / segments
        a1 = 2.0 * math.pi * (i + 1) / segments
        c0, s0 = math.cos(a0), math.sin(a0)
        c1, s1 = math.cos(a1), math.sin(a1)
        base = len(positions)
        for c, s in [(c0, s0), (c1, s1)]:
            positions.append(orient(radius * c, -half, radius * s))
            normals.append(orient(c, 0.0, s))
            positions.append(orient(radius * c, half, radius * s))
            normals.append(orient(c, 0.0, s))
        indices.extend([base, base + 2, base + 3, base, base + 3, base + 1])

    # Caps
    for sign in (-1.0, 1.0):
        center_idx = len(positions)
        positions.append(orient(0.0, sign * half, 0.0))
        normals.append(orient(0.0, sign, 0.0))
        ring_start = len(positions)
        for i in range(segments):
            ang = 2.0 * math.pi * i / segments
            positions.append(orient(radius * math.cos(ang), sign * half, radius * math.sin(ang)))
            normals.append(orient(0.0, sign, 0.0))
        for i in range(segments):
            nxt = (i + 1) % segments
            if sign > 0:
                indices.extend([center_idx, ring_start + nxt, ring_start + i])
            else:
                indices.extend([center_idx, ring_start + i, ring_start + nxt])

    return (
        np.array(positions, dtype=np.float32),
        np.array(normals, dtype=np.float32),
        np.array(indices, dtype=np.uint16),
    )


class GLBBuilder:
    """Minimal spec-compliant glTF 2.0 binary (.glb) writer with PBR materials."""

    def __init__(self) -> None:
        self.buffer = bytearray()
        self.buffer_views: List[Dict] = []
        self.accessors: List[Dict] = []
        self.materials: List[Dict] = []
        self.meshes: List[Dict] = []
        self.nodes: List[Dict] = []
        self._mat_cache: Dict[str, int] = {}

    def add_material(
        self,
        name: str,
        color_hex: str,
        metallic: float = 0.2,
        roughness: float = 0.45,
        emissive_hex: Optional[str] = None,
        emissive_strength: float = 1.0,
        alpha: float = 1.0,
    ) -> int:
        key = f"{name}_{color_hex}_{metallic}_{roughness}_{emissive_hex}_{alpha}"
        if key in self._mat_cache:
            return self._mat_cache[key]
        mat: Dict = {
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": hex_rgba(color_hex, alpha),
                "metallicFactor": metallic,
                "roughnessFactor": roughness,
            },
        }
        if alpha < 1.0:
            mat["alphaMode"] = "BLEND"
        if emissive_hex:
            rgb = hex_rgba(emissive_hex)[:3]
            mat["emissiveFactor"] = [min(1.0, round(c * emissive_strength, 4)) for c in rgb]
        idx = len(self.materials)
        self.materials.append(mat)
        self._mat_cache[key] = idx
        return idx

    def _append_bytes(self, data: bytes, target: int) -> int:
        while len(self.buffer) % 4 != 0:
            self.buffer.append(0)
        offset = len(self.buffer)
        self.buffer.extend(data)
        bv_idx = len(self.buffer_views)
        self.buffer_views.append(
            {"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target}
        )
        return bv_idx

    def add_mesh_node(
        self,
        name: str,
        geom: Tuple[np.ndarray, np.ndarray, np.ndarray],
        material_idx: int,
        translation: Tuple[float, float, float] = (0.0, 0.0, 0.0),
        rotation: Optional[Tuple[float, float, float, float]] = None,
        scale: Optional[Tuple[float, float, float]] = None,
    ) -> int:
        pos, norm, ind = geom
        pos_bv = self._append_bytes(pos.tobytes(), 34962)
        norm_bv = self._append_bytes(norm.tobytes(), 34962)
        ind_bv = self._append_bytes(ind.tobytes(), 34963)

        p_min = [float(x) for x in pos.min(axis=0)]
        p_max = [float(x) for x in pos.max(axis=0)]

        pos_acc = len(self.accessors)
        self.accessors.append(
            {
                "bufferView": pos_bv,
                "componentType": 5126,
                "count": int(len(pos)),
                "type": "VEC3",
                "min": p_min,
                "max": p_max,
            }
        )
        norm_acc = len(self.accessors)
        self.accessors.append(
            {
                "bufferView": norm_bv,
                "componentType": 5126,
                "count": int(len(norm)),
                "type": "VEC3",
            }
        )
        ind_acc = len(self.accessors)
        self.accessors.append(
            {
                "bufferView": ind_bv,
                "componentType": 5123,
                "count": int(len(ind)),
                "type": "SCALAR",
            }
        )

        mesh_idx = len(self.meshes)
        self.meshes.append(
            {
                "name": name,
                "primitives": [
                    {
                        "attributes": {"POSITION": pos_acc, "NORMAL": norm_acc},
                        "indices": ind_acc,
                        "material": material_idx,
                    }
                ],
            }
        )

        node: Dict = {"name": name, "mesh": mesh_idx, "translation": list(translation)}
        if rotation:
            node["rotation"] = list(rotation)
        if scale:
            node["scale"] = list(scale)
        node_idx = len(self.nodes)
        self.nodes.append(node)
        return node_idx

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        while len(self.buffer) % 4 != 0:
            self.buffer.append(0)

        gltf = {
            "asset": {"version": "2.0", "generator": "SafeLink-AI-GLB-Builder"},
            "scene": 0,
            "scenes": [{"nodes": list(range(len(self.nodes)))}],
            "nodes": self.nodes,
            "meshes": self.meshes,
            "materials": self.materials,
            "accessors": self.accessors,
            "bufferViews": self.buffer_views,
            "buffers": [{"byteLength": len(self.buffer)}],
        }
        json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4 != 0:
            json_bytes += b" "

        total_len = 12 + 8 + len(json_bytes) + 8 + len(self.buffer)
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, total_len))
            f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
            f.write(json_bytes)
            f.write(struct.pack("<II", len(self.buffer), 0x004E4942))
            f.write(bytes(self.buffer))


def add_wheel(b: GLBBuilder, name: str, x: float, y: float, z: float) -> None:
    tire = b.add_material("tire_rubber", "#141A24", metallic=0.1, roughness=0.85)
    rim = b.add_material("alloy_rim", "#0B1F38", metallic=0.75, roughness=0.25)
    hub = b.add_material("cyan_hub", "#00D9FF", metallic=0.4, roughness=0.2, emissive_hex="#00D9FF", emissive_strength=0.65)
    b.add_mesh_node(f"{name}_tire", make_cylinder(0.24, 0.16, 20, "x"), tire, (x, y, z))
    b.add_mesh_node(f"{name}_rim", make_cylinder(0.15, 0.17, 16, "x"), rim, (x, y, z))
    b.add_mesh_node(f"{name}_hub", make_cylinder(0.06, 0.18, 12, "x"), hub, (x, y, z))


def add_pcb_esp32(b: GLBBuilder, prefix: str, pos: Tuple[float, float, float]) -> None:
    pcb = b.add_material("esp32_pcb", "#0B1628", metallic=0.25, roughness=0.55)
    shield = b.add_material("rf_shield", "#C8D3E0", metallic=0.85, roughness=0.25)
    usb = b.add_material("usb_metal", "#A8B5C7", metallic=0.9, roughness=0.2)
    led = b.add_material("led_cyan", "#00D9FF", metallic=0.1, roughness=0.2, emissive_hex="#00D9FF", emissive_strength=1.0)
    x, y, z = pos
    b.add_mesh_node(f"{prefix}_pcb", make_box(0.28, 0.03, 0.52), pcb, (x, y, z))
    b.add_mesh_node(f"{prefix}_wroom", make_box(0.18, 0.035, 0.20), shield, (x, y + 0.032, z - 0.12))
    b.add_mesh_node(f"{prefix}_usb", make_box(0.09, 0.035, 0.07), usb, (x, y + 0.025, z + 0.24))
    b.add_mesh_node(f"{prefix}_led", make_box(0.025, 0.015, 0.025), led, (x + 0.08, y + 0.022, z + 0.18))


def add_pcb_mpu6050(b: GLBBuilder, prefix: str, pos: Tuple[float, float, float]) -> None:
    pcb = b.add_material("mpu_pcb", "#0F4C81", metallic=0.2, roughness=0.5)
    ic = b.add_material("ic_chip", "#11161F", metallic=0.3, roughness=0.4)
    pins = b.add_material("gold_pins", "#E2B857", metallic=0.9, roughness=0.2)
    x, y, z = pos
    b.add_mesh_node(f"{prefix}_pcb", make_box(0.16, 0.022, 0.21), pcb, (x, y, z))
    b.add_mesh_node(f"{prefix}_ic", make_box(0.05, 0.018, 0.05), ic, (x, y + 0.02, z))
    b.add_mesh_node(f"{prefix}_header", make_box(0.14, 0.03, 0.03), pins, (x, y + 0.015, z + 0.08))


def add_pcb_neo6m(b: GLBBuilder, prefix: str, pos: Tuple[float, float, float]) -> None:
    pcb = b.add_material("gps_pcb", "#123C69", metallic=0.2, roughness=0.5)
    ceramic = b.add_material("gps_patch", "#D9D2C5", metallic=0.1, roughness=0.6)
    center = b.add_material("gps_silver", "#C8D3E0", metallic=0.8, roughness=0.25)
    x, y, z = pos
    b.add_mesh_node(f"{prefix}_pcb", make_box(0.24, 0.025, 0.28), pcb, (x, y, z))
    b.add_mesh_node(f"{prefix}_antenna", make_box(0.22, 0.045, 0.22), ceramic, (x, y + 0.035, z - 0.01))
    b.add_mesh_node(f"{prefix}_feed", make_cylinder(0.025, 0.05, 12, "y"), center, (x, y + 0.04, z - 0.01))


def add_pcb_ra02(b: GLBBuilder, prefix: str, pos: Tuple[float, float, float]) -> None:
    pcb = b.add_material("lora_pcb", "#071426", metallic=0.25, roughness=0.45)
    can = b.add_material("lora_can", "#B8C4D4", metallic=0.88, roughness=0.22)
    ant = b.add_material("ant_copper", "#00D9FF", metallic=0.6, roughness=0.25, emissive_hex="#00D9FF", emissive_strength=0.45)
    x, y, z = pos
    b.add_mesh_node(f"{prefix}_pcb", make_box(0.22, 0.025, 0.24), pcb, (x, y, z))
    b.add_mesh_node(f"{prefix}_sx1278", make_box(0.16, 0.032, 0.16), can, (x, y + 0.028, z))
    b.add_mesh_node(f"{prefix}_antenna", make_cylinder(0.016, 0.34, 12, "y"), ant, (x + 0.07, y + 0.18, z - 0.07))


def add_pcb_l298n(b: GLBBuilder, prefix: str, pos: Tuple[float, float, float]) -> None:
    pcb = b.add_material("l298_pcb", "#B32638", metallic=0.2, roughness=0.5)
    heatsink = b.add_material("heatsink", "#2A3342", metallic=0.8, roughness=0.3)
    term = b.add_material("terminal_teal", "#16C7C2", metallic=0.2, roughness=0.4)
    x, y, z = pos
    b.add_mesh_node(f"{prefix}_pcb", make_box(0.36, 0.03, 0.36), pcb, (x, y, z))
    b.add_mesh_node(f"{prefix}_heatsink", make_box(0.20, 0.15, 0.12), heatsink, (x, y + 0.09, z - 0.06))
    b.add_mesh_node(f"{prefix}_terminals", make_box(0.30, 0.07, 0.07), term, (x, y + 0.05, z + 0.13))


def build_vehicle_exterior() -> None:
    b = GLBBuilder()
    navy = b.add_material("deep_navy", "#071426", metallic=0.45, roughness=0.35)
    mid = b.add_material("midnight_blue", "#0B1F38", metallic=0.4, roughness=0.3)
    white = b.add_material("ceramic_white", "#F4F8FC", metallic=0.2, roughness=0.22)
    cyan = b.add_material("electric_cyan", "#00D9FF", metallic=0.2, roughness=0.15, emissive_hex="#00D9FF", emissive_strength=1.0)
    dark_glass = b.add_material("sensor_visor", "#0D243F", metallic=0.75, roughness=0.12)

    # Lower structural frame + upper futuristic white canopy + sensor turret
    b.add_mesh_node("chassis_base", make_box(1.18, 0.20, 1.88), navy, (0.0, 0.34, 0.0))
    b.add_mesh_node("body_shell", make_box(1.14, 0.26, 1.66), white, (0.0, 0.56, -0.02))
    b.add_mesh_node("canopy_deck", make_box(0.92, 0.14, 1.15), mid, (0.0, 0.74, -0.05))
    b.add_mesh_node("front_visor", make_box(1.08, 0.14, 0.16), dark_glass, (0.0, 0.56, 0.80))
    b.add_mesh_node("headlight_bar", make_box(1.06, 0.05, 0.05), cyan, (0.0, 0.50, 0.89))
    b.add_mesh_node("side_trim_left", make_box(0.04, 0.04, 1.48), cyan, (-0.58, 0.52, -0.02))
    b.add_mesh_node("side_trim_right", make_box(0.04, 0.04, 1.48), cyan, (0.58, 0.52, -0.02))
    b.add_mesh_node("roof_sensor_pod", make_cylinder(0.18, 0.14, 20, "y"), mid, (0.0, 0.88, -0.05))
    b.add_mesh_node("roof_beacon_ring", make_cylinder(0.19, 0.04, 20, "y"), cyan, (0.0, 0.90, -0.05))
    b.add_mesh_node("lora_mast", make_cylinder(0.02, 0.36, 12, "y"), cyan, (0.28, 1.00, -0.45))

    for name, wx, wz in [
        ("wheel_fl", -0.72, 0.62),
        ("wheel_fr", 0.72, 0.62),
        ("wheel_rl", -0.72, -0.62),
        ("wheel_rr", 0.72, -0.62),
    ]:
        add_wheel(b, name, wx, 0.24, wz)

    b.save(OUT_ROOT / "vehicle" / "exterior.glb")


def build_vehicle_interior() -> None:
    b = GLBBuilder()
    tray = b.add_material("chassis_tray", "#0B1F38", metallic=0.45, roughness=0.4)
    glass_shell = b.add_material("cutaway_shell", "#FFFFFF", metallic=0.1, roughness=0.2, alpha=0.18)
    motor_metal = b.add_material("dc_motor", "#93A3B8", metallic=0.8, roughness=0.3)
    gearbox = b.add_material("gearbox_body", "#1E2D42", metallic=0.25, roughness=0.55)
    battery = b.add_material("battery_pack", "#16C7C2", metallic=0.25, roughness=0.35)
    wire_cyan = b.add_material("wire_bus", "#00D9FF", metallic=0.3, roughness=0.3, emissive_hex="#00D9FF", emissive_strength=0.4)
    btn_mat = b.add_material("sos_button", "#FF4757", metallic=0.2, roughness=0.4)
    buzzer_mat = b.add_material("buzzer_housing", "#1A2230", metallic=0.2, roughness=0.45)

    # Open chassis tray + translucent cutaway top shell
    b.add_mesh_node("chassis_tray", make_box(1.14, 0.08, 1.82), tray, (0.0, 0.24, 0.0))
    b.add_mesh_node("cutaway_canopy", make_box(1.14, 0.34, 1.66), glass_shell, (0.0, 0.52, -0.02))

    # 4 DC Motors
    for name, mx, mz in [
        ("motor_fl", -0.44, 0.62),
        ("motor_fr", 0.44, 0.62),
        ("motor_rl", -0.44, -0.62),
        ("motor_rr", 0.44, -0.62),
    ]:
        b.add_mesh_node(name, make_cylinder(0.08, 0.24, 16, "x"), motor_metal, (mx, 0.34, mz))
        b.add_mesh_node(f"{name}_gearbox", make_box(0.08, 0.14, 0.18), gearbox, (mx * 1.25, 0.34, mz))

    # Battery Pack + Wiring Bus
    b.add_mesh_node("battery_pack", make_box(0.38, 0.14, 0.46), battery, (0.28, 0.36, -0.45))
    b.add_mesh_node("wiring_bus_main", make_box(0.04, 0.02, 1.15), wire_cyan, (0.0, 0.30, 0.05))

    # Actual electronics inside bay
    add_pcb_esp32(b, "esp32", (0.0, 0.33, 0.12))
    add_pcb_mpu6050(b, "mpu6050", (-0.28, 0.33, 0.10))
    add_pcb_neo6m(b, "neo6m", (-0.26, 0.34, 0.46))
    add_pcb_ra02(b, "ra02", (0.30, 0.34, 0.18))
    add_pcb_l298n(b, "l298n", (-0.18, 0.33, -0.36))

    # Push Button & Buzzer
    b.add_mesh_node("push_button", make_cylinder(0.06, 0.05, 16, "y"), btn_mat, (0.30, 0.34, 0.56))
    b.add_mesh_node("buzzer", make_cylinder(0.07, 0.06, 16, "y"), buzzer_mat, (0.10, 0.34, 0.62))

    for name, wx, wz in [
        ("wheel_fl", -0.72, 0.62),
        ("wheel_fr", 0.72, 0.62),
        ("wheel_rl", -0.72, -0.62),
        ("wheel_rr", 0.72, -0.62),
    ]:
        add_wheel(b, name, wx, 0.24, wz)

    b.save(OUT_ROOT / "vehicle" / "interior.glb")


def build_exploded_view() -> None:
    b = GLBBuilder()
    navy = b.add_material("chassis_frame", "#071426", metallic=0.45, roughness=0.35)
    white = b.add_material("canopy_lid", "#F4F8FC", metallic=0.2, roughness=0.22, alpha=0.85)
    battery = b.add_material("battery_pack", "#16C7C2", metallic=0.25, roughness=0.35)
    motor_metal = b.add_material("dc_motor", "#93A3B8", metallic=0.8, roughness=0.3)
    btn_mat = b.add_material("sos_button", "#FF4757", metallic=0.2, roughness=0.4)
    buzzer_mat = b.add_material("buzzer_housing", "#1A2230", metallic=0.2, roughness=0.45)

    # Layer 1 (Bottom): Chassis & Wheels spread outward
    b.add_mesh_node("chassis_base", make_box(1.16, 0.12, 1.82), navy, (0.0, 0.10, 0.0))
    for name, wx, wz in [
        ("wheel_fl", -1.05, 0.65),
        ("wheel_fr", 1.05, 0.65),
        ("wheel_rl", -1.05, -0.65),
        ("wheel_rr", 1.05, -0.65),
    ]:
        add_wheel(b, name, wx, 0.10, wz)

    # Layer 2 (Mid-Low): 4 DC Motors + L298N + Battery
    for name, mx, mz in [
        ("motor_fl", -0.65, 0.65),
        ("motor_fr", 0.65, 0.65),
        ("motor_rl", -0.65, -0.65),
        ("motor_rr", 0.65, -0.65),
    ]:
        b.add_mesh_node(name, make_cylinder(0.08, 0.24, 16, "x"), motor_metal, (mx, 0.48, mz))
    add_pcb_l298n(b, "l298n", (-0.22, 0.52, -0.35))
    b.add_mesh_node("battery_pack", make_box(0.38, 0.14, 0.46), battery, (0.32, 0.52, -0.35))

    # Layer 3 (Mid-High): ESP32, MPU6050, NEO-6M, RA-02, Button, Buzzer
    add_pcb_esp32(b, "esp32", (0.0, 0.92, 0.05))
    add_pcb_mpu6050(b, "mpu6050", (-0.42, 0.92, 0.15))
    add_pcb_neo6m(b, "neo6m", (-0.38, 0.92, 0.55))
    add_pcb_ra02(b, "ra02", (0.42, 0.92, 0.18))
    b.add_mesh_node("push_button", make_cylinder(0.06, 0.05, 16, "y"), btn_mat, (0.38, 0.92, 0.60))
    b.add_mesh_node("buzzer", make_cylinder(0.07, 0.06, 16, "y"), buzzer_mat, (0.12, 0.92, 0.65))

    # Layer 4 (Top): Upper Protective Shell elevated
    b.add_mesh_node("top_canopy", make_box(1.14, 0.22, 1.64), white, (0.0, 1.45, -0.02))

    b.save(OUT_ROOT / "vehicle" / "exploded-view.glb")


def build_individual_hardware() -> None:
    specs = [
        ("esp32.glb", lambda b: add_pcb_esp32(b, "esp32", (0.0, 0.0, 0.0))),
        ("mpu6050.glb", lambda b: add_pcb_mpu6050(b, "mpu6050", (0.0, 0.0, 0.0))),
        ("neo6m.glb", lambda b: add_pcb_neo6m(b, "neo6m", (0.0, 0.0, 0.0))),
        ("ra02.glb", lambda b: add_pcb_ra02(b, "ra02", (0.0, 0.0, 0.0))),
        ("l298n.glb", lambda b: add_pcb_l298n(b, "l298n", (0.0, 0.0, 0.0))),
    ]
    for filename, fn in specs:
        b = GLBBuilder()
        fn(b)
        b.save(OUT_ROOT / "hardware" / filename)


def build_environment() -> None:
    # Smart Road segment
    road_b = GLBBuilder()
    asphalt = road_b.add_material("asphalt", "#0A1320", metallic=0.1, roughness=0.85)
    lane_cyan = road_b.add_material("lane_cyan", "#00D9FF", metallic=0.2, roughness=0.2, emissive_hex="#00D9FF", emissive_strength=0.9)
    curb = road_b.add_material("curb", "#152B47", metallic=0.3, roughness=0.5)
    road_b.add_mesh_node("road_surface", make_box(6.5, 0.08, 36.0), asphalt, (0.0, -0.04, 0.0))
    road_b.add_mesh_node("curb_left", make_box(0.25, 0.16, 36.0), curb, (-3.35, 0.04, 0.0))
    road_b.add_mesh_node("curb_right", make_box(0.25, 0.16, 36.0), curb, (3.35, 0.04, 0.0))
    road_b.add_mesh_node("guide_left", make_box(0.06, 0.02, 36.0), lane_cyan, (-2.85, 0.01, 0.0))
    road_b.add_mesh_node("guide_right", make_box(0.06, 0.02, 36.0), lane_cyan, (2.85, 0.01, 0.0))
    for i in range(-4, 5):
        road_b.add_mesh_node(f"dash_{i+4}", make_box(0.08, 0.02, 1.8), lane_cyan, (0.0, 0.01, i * 4.0))
    road_b.save(OUT_ROOT / "environment" / "smart-road.glb")

    # City Scene skyline & smart streetlights
    city_b = GLBBuilder()
    tower_mat = city_b.add_material("city_tower", "#0B1F38", metallic=0.55, roughness=0.35)
    window_cyan = city_b.add_material("window_glow", "#00D9FF", metallic=0.2, roughness=0.2, emissive_hex="#00D9FF", emissive_strength=0.6)
    pole_mat = city_b.add_material("pole", "#1F3652", metallic=0.7, roughness=0.3)

    buildings = [
        (-7.5, 4.2, -10.0, 3.0, 8.4, 3.0),
        (-8.0, 6.0, -2.0, 3.2, 12.0, 3.4),
        (-7.2, 3.6, 6.5, 2.8, 7.2, 2.8),
        (7.5, 5.2, -9.0, 3.0, 10.4, 3.0),
        (8.2, 7.0, 0.0, 3.4, 14.0, 3.4),
        (7.4, 4.0, 8.0, 2.8, 8.0, 2.8),
    ]
    for idx, (bx, by, bz, sx, sy, sz) in enumerate(buildings):
        city_b.add_mesh_node(f"building_{idx}", make_box(sx, sy, sz), tower_mat, (bx, by, bz))
        city_b.add_mesh_node(f"building_crown_{idx}", make_box(sx + 0.05, 0.14, sz + 0.05), window_cyan, (bx, sy - 0.3, bz))

    for idx, lz in enumerate([-10.0, -2.0, 6.0]):
        for side, lx in [("l", -3.6), ("r", 3.6)]:
            city_b.add_mesh_node(f"pole_{side}_{idx}", make_cylinder(0.06, 3.6, 10, "y"), pole_mat, (lx, 1.8, lz))
            city_b.add_mesh_node(f"lamp_{side}_{idx}", make_box(0.45, 0.08, 0.16), window_cyan, (lx * 0.88, 3.55, lz))

    city_b.save(OUT_ROOT / "environment" / "city-scene.glb")


def main() -> None:
    build_vehicle_exterior()
    build_vehicle_interior()
    build_exploded_view()
    build_individual_hardware()
    build_environment()
    print(f"Generated all SafeLink AI GLB assets under {OUT_ROOT}")


if __name__ == "__main__":
    main()
