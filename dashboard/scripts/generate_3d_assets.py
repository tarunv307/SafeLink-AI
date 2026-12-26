"""Generate realistic, optimized binary glTF 2.0 (.glb) 3D assets for SafeLink AI.

Produces:
  - dashboard/public/assets/vehicle/exterior.glb
  - dashboard/public/assets/vehicle/interior.glb
  - dashboard/public/assets/vehicle/exploded-view.glb
  - dashboard/public/assets/hardware/{esp32,mpu6050,neo6m,ra02,l298n}.glb
  - dashboard/public/assets/environment/smart-road.glb
  - dashboard/public/assets/environment/city-scene.glb
"""

import json
import math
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
    tire = b.add_material("tire_rubber", "#161D28", metallic=0.1, roughness=0.88)
    rim = b.add_material("alloy_rim", "#1C3557", metallic=0.8, roughness=0.22)
    hub = b.add_material("cyan_hub", "#00D9FF", metallic=0.45, roughness=0.2, emissive_hex="#00D9FF", emissive_strength=0.6)
    strut = b.add_material("suspension_arm", "#64748B", metallic=0.8, roughness=0.3)
    b.add_mesh_node(f"{name}_tire", make_cylinder(0.25, 0.18, 22, "x"), tire, (x, y, z))
    b.add_mesh_node(f"{name}_rim", make_cylinder(0.16, 0.19, 18, "x"), rim, (x, y, z))
    b.add_mesh_node(f"{name}_hub", make_cylinder(0.065, 0.20, 12, "x"), hub, (x, y, z))
    strut_x = x * 0.72
    b.add_mesh_node(f"{name}_strut", make_box(0.24, 0.05, 0.06), strut, (strut_x, y + 0.04, z))


def add_pcb_esp32(b: GLBBuilder, prefix: str, pos: Tuple[float, float, float]) -> None:
    pcb = b.add_material("esp32_pcb", "#0B1628", metallic=0.25, roughness=0.55)
    shield = b.add_material("rf_shield", "#CBD5E1", metallic=0.88, roughness=0.22)
    usb = b.add_material("usb_metal", "#94A3B8", metallic=0.9, roughness=0.2)
    pins = b.add_material("gold_pins", "#E2B857", metallic=0.9, roughness=0.2)
    led = b.add_material("led_cyan", "#00D9FF", metallic=0.1, roughness=0.2, emissive_hex="#00D9FF", emissive_strength=1.0)
    x, y, z = pos
    b.add_mesh_node(f"{prefix}_pcb", make_box(0.28, 0.03, 0.54), pcb, (x, y, z))
    b.add_mesh_node(f"{prefix}_wroom", make_box(0.18, 0.035, 0.20), shield, (x, y + 0.032, z - 0.12))
    b.add_mesh_node(f"{prefix}_usb", make_box(0.09, 0.035, 0.07), usb, (x, y + 0.025, z + 0.25))
    b.add_mesh_node(f"{prefix}_pins_l", make_box(0.025, 0.03, 0.48), pins, (x - 0.12, y - 0.01, z))
    b.add_mesh_node(f"{prefix}_pins_r", make_box(0.025, 0.03, 0.48), pins, (x + 0.12, y - 0.01, z))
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
    ceramic = b.add_material("gps_patch", "#DED6C8", metallic=0.1, roughness=0.6)
    center = b.add_material("gps_silver", "#CBD5E1", metallic=0.8, roughness=0.25)
    x, y, z = pos
    b.add_mesh_node(f"{prefix}_pcb", make_box(0.24, 0.025, 0.28), pcb, (x, y, z))
    b.add_mesh_node(f"{prefix}_antenna", make_box(0.22, 0.045, 0.22), ceramic, (x, y + 0.035, z - 0.01))
    b.add_mesh_node(f"{prefix}_feed", make_cylinder(0.025, 0.05, 12, "y"), center, (x, y + 0.04, z - 0.01))


def add_pcb_ra02(b: GLBBuilder, prefix: str, pos: Tuple[float, float, float]) -> None:
    pcb = b.add_material("lora_pcb", "#071426", metallic=0.25, roughness=0.45)
    can = b.add_material("lora_can", "#B8C4D4", metallic=0.88, roughness=0.22)
    ant = b.add_material("ant_cyan", "#00D9FF", metallic=0.6, roughness=0.25, emissive_hex="#00D9FF", emissive_strength=0.45)
    x, y, z = pos
    b.add_mesh_node(f"{prefix}_pcb", make_box(0.22, 0.025, 0.24), pcb, (x, y, z))
    b.add_mesh_node(f"{prefix}_sx1278", make_box(0.16, 0.032, 0.16), can, (x, y + 0.028, z))
    b.add_mesh_node(f"{prefix}_antenna", make_cylinder(0.016, 0.36, 12, "y"), ant, (x + 0.07, y + 0.19, z - 0.07))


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
    navy = b.add_material("deep_navy", "#071426", metallic=0.55, roughness=0.32)
    mid = b.add_material("midnight_blue", "#0B1F38", metallic=0.45, roughness=0.28)
    white = b.add_material("ceramic_white", "#F4F8FC", metallic=0.25, roughness=0.20)
    cyan = b.add_material("electric_cyan", "#00D9FF", metallic=0.2, roughness=0.15, emissive_hex="#00D9FF", emissive_strength=1.0)
    tail_red = b.add_material("tail_red", "#FF4757", metallic=0.2, roughness=0.2, emissive_hex="#FF4757", emissive_strength=0.95)
    dark_glass = b.add_material("sensor_visor", "#0D243F", metallic=0.8, roughness=0.1)

    b.add_mesh_node("chassis_base", make_box(1.18, 0.18, 1.92), navy, (0.0, 0.32, 0.0))
    b.add_mesh_node("front_bumper", make_box(1.14, 0.14, 0.16), mid, (0.0, 0.36, 0.96))
    b.add_mesh_node("rear_bumper", make_box(1.14, 0.14, 0.14), mid, (0.0, 0.36, -0.94))
    b.add_mesh_node("body_shell", make_box(1.14, 0.28, 1.70), white, (0.0, 0.56, -0.02))
    b.add_mesh_node("canopy_deck", make_box(0.92, 0.14, 1.18), mid, (0.0, 0.76, -0.06))
    b.add_mesh_node("front_visor", make_box(1.06, 0.14, 0.18), dark_glass, (0.0, 0.58, 0.82))
    b.add_mesh_node("headlight_bar", make_box(1.08, 0.05, 0.05), cyan, (0.0, 0.48, 0.92))
    b.add_mesh_node("taillight_bar", make_box(1.04, 0.05, 0.05), tail_red, (0.0, 0.52, -0.90))
    b.add_mesh_node("side_trim_left", make_box(0.04, 0.045, 1.52), cyan, (-0.58, 0.52, -0.02))
    b.add_mesh_node("side_trim_right", make_box(0.04, 0.045, 1.52), cyan, (0.58, 0.52, -0.02))
    b.add_mesh_node("roof_sensor_pod", make_cylinder(0.19, 0.15, 22, "y"), mid, (0.0, 0.90, -0.06))
    b.add_mesh_node("roof_beacon_ring", make_cylinder(0.20, 0.045, 22, "y"), cyan, (0.0, 0.93, -0.06))
    b.add_mesh_node("lora_mast", make_cylinder(0.022, 0.42, 12, "y"), cyan, (0.30, 1.04, -0.48))

    for name, wx, wz in [
        ("wheel_fl", -0.76, 0.64),
        ("wheel_fr", 0.76, 0.64),
        ("wheel_rl", -0.76, -0.64),
        ("wheel_rr", 0.76, -0.64),
    ]:
        add_wheel(b, name, wx, 0.25, wz)

    b.save(OUT_ROOT / "vehicle" / "exterior.glb")


def build_vehicle_interior() -> None:
    b = GLBBuilder()
    tray = b.add_material("chassis_tray", "#CBD5E1", metallic=0.35, roughness=0.45)
    wall = b.add_material("chassis_wall", "#94A3B8", metallic=0.4, roughness=0.4)
    glass_shell = b.add_material("cutaway_shell", "#FFFFFF", metallic=0.1, roughness=0.15, alpha=0.16)
    motor_metal = b.add_material("dc_motor", "#D1D5DB", metallic=0.85, roughness=0.25)
    gearbox = b.add_material("gearbox_body", "#64748B", metallic=0.35, roughness=0.5)
    battery = b.add_material("battery_pack", "#00B4D8", metallic=0.25, roughness=0.3)
    wire_cyan = b.add_material("wire_bus", "#00D9FF", metallic=0.3, roughness=0.3, emissive_hex="#00D9FF", emissive_strength=0.45)
    wire_red = b.add_material("wire_power", "#FF4757", metallic=0.2, roughness=0.4)
    btn_mat = b.add_material("sos_button", "#FF4757", metallic=0.2, roughness=0.4)
    buzzer_mat = b.add_material("buzzer_housing", "#1E293B", metallic=0.2, roughness=0.45)

    # CAD-inspired aluminum tray & side walls matching user reference diagram
    b.add_mesh_node("chassis_tray", make_box(1.16, 0.06, 1.84), tray, (0.0, 0.22, 0.0))
    b.add_mesh_node("wall_left", make_box(0.04, 0.26, 1.84), wall, (-0.56, 0.35, 0.0))
    b.add_mesh_node("wall_right", make_box(0.04, 0.26, 1.84), wall, (0.56, 0.35, 0.0))
    b.add_mesh_node("wall_front", make_box(1.16, 0.26, 0.04), wall, (0.0, 0.35, 0.90))
    b.add_mesh_node("wall_rear", make_box(1.16, 0.26, 0.04), wall, (0.0, 0.35, -0.90))
    b.add_mesh_node("cutaway_canopy", make_box(1.16, 0.28, 1.72), glass_shell, (0.0, 0.62, -0.02))

    # 4 DC Motors + Gearboxes
    for name, mx, mz in [
        ("motor_fl", -0.34, 0.64),
        ("motor_fr", 0.34, 0.64),
        ("motor_rl", -0.34, -0.64),
        ("motor_rr", 0.34, -0.64),
    ]:
        b.add_mesh_node(name, make_cylinder(0.085, 0.24, 16, "x"), motor_metal, (mx, 0.34, mz))
        gx = mx * 1.42
        b.add_mesh_node(f"{name}_gearbox", make_box(0.08, 0.16, 0.22), gearbox, (gx, 0.34, mz))

    # Battery Pack + Red/Cyan Wiring Harness
    b.add_mesh_node("battery_pack", make_box(0.36, 0.15, 0.48), battery, (0.28, 0.33, -0.45))
    b.add_mesh_node("wiring_bus_power", make_box(0.03, 0.02, 0.55), wire_red, (0.14, 0.27, -0.25))
    b.add_mesh_node("wiring_bus_data", make_box(0.04, 0.02, 1.15), wire_cyan, (0.0, 0.27, 0.08))

    add_pcb_esp32(b, "esp32", (0.0, 0.30, 0.12))
    add_pcb_mpu6050(b, "mpu6050", (-0.28, 0.30, 0.08))
    add_pcb_neo6m(b, "neo6m", (-0.25, 0.31, 0.48))
    add_pcb_ra02(b, "ra02", (0.31, 0.31, 0.18))
    add_pcb_l298n(b, "l298n", (-0.20, 0.30, -0.36))

    b.add_mesh_node("push_button", make_cylinder(0.06, 0.05, 16, "y"), btn_mat, (0.30, 0.31, 0.56))
    b.add_mesh_node("buzzer", make_cylinder(0.07, 0.06, 16, "y"), buzzer_mat, (0.10, 0.31, 0.62))

    for name, wx, wz in [
        ("wheel_fl", -0.76, 0.64),
        ("wheel_fr", 0.76, 0.64),
        ("wheel_rl", -0.76, -0.64),
        ("wheel_rr", 0.76, -0.64),
    ]:
        add_wheel(b, name, wx, 0.25, wz)

    b.save(OUT_ROOT / "vehicle" / "interior.glb")


def build_exploded_view() -> None:
    b = GLBBuilder()
    navy = b.add_material("chassis_frame", "#071426", metallic=0.45, roughness=0.35)
    white = b.add_material("canopy_lid", "#F4F8FC", metallic=0.2, roughness=0.22, alpha=0.85)
    battery = b.add_material("battery_pack", "#16C7C2", metallic=0.25, roughness=0.35)
    motor_metal = b.add_material("dc_motor", "#93A3B8", metallic=0.8, roughness=0.3)
    btn_mat = b.add_material("sos_button", "#FF4757", metallic=0.2, roughness=0.4)
    buzzer_mat = b.add_material("buzzer_housing", "#1E293B", metallic=0.2, roughness=0.45)

    b.add_mesh_node("chassis_base", make_box(1.16, 0.12, 1.84), navy, (0.0, 0.10, 0.0))
    for name, wx, wz in [
        ("wheel_fl", -1.10, 0.66),
        ("wheel_fr", 1.10, 0.66),
        ("wheel_rl", -1.10, -0.66),
        ("wheel_rr", 1.10, -0.66),
    ]:
        add_wheel(b, name, wx, 0.10, wz)

    for name, mx, mz in [
        ("motor_fl", -0.65, 0.66),
        ("motor_fr", 0.65, 0.66),
        ("motor_rl", -0.65, -0.66),
        ("motor_rr", 0.65, -0.66),
    ]:
        b.add_mesh_node(name, make_cylinder(0.085, 0.24, 16, "x"), motor_metal, (mx, 0.50, mz))
    add_pcb_l298n(b, "l298n", (-0.22, 0.54, -0.35))
    b.add_mesh_node("battery_pack", make_box(0.38, 0.14, 0.46), battery, (0.32, 0.54, -0.35))

    add_pcb_esp32(b, "esp32", (0.0, 0.96, 0.05))
    add_pcb_mpu6050(b, "mpu6050", (-0.42, 0.96, 0.15))
    add_pcb_neo6m(b, "neo6m", (-0.38, 0.96, 0.55))
    add_pcb_ra02(b, "ra02", (0.42, 0.96, 0.18))
    b.add_mesh_node("push_button", make_cylinder(0.06, 0.05, 16, "y"), btn_mat, (0.38, 0.96, 0.60))
    b.add_mesh_node("buzzer", make_cylinder(0.07, 0.06, 16, "y"), buzzer_mat, (0.12, 0.96, 0.65))

    b.add_mesh_node("top_canopy", make_box(1.14, 0.22, 1.66), white, (0.0, 1.52, -0.02))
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
    # Smart Avenue + Cross-Street + Sidewalks + Guardrails + Gantry
    road_b = GLBBuilder()
    asphalt = road_b.add_material("asphalt", "#111927", metallic=0.08, roughness=0.88)
    sidewalk = road_b.add_material("sidewalk", "#1E2D42", metallic=0.1, roughness=0.78)
    curb = road_b.add_material("curb", "#2B405E", metallic=0.25, roughness=0.55)
    lane_white = road_b.add_material("lane_white", "#E2E8F0", metallic=0.1, roughness=0.5)
    lane_cyan = road_b.add_material("lane_cyan", "#00D9FF", metallic=0.2, roughness=0.2, emissive_hex="#00D9FF", emissive_strength=0.85)
    gantry_metal = road_b.add_material("gantry_steel", "#334155", metallic=0.75, roughness=0.3)

    # Main 4-lane boulevard (Z axis) & cross street (X axis)
    road_b.add_mesh_node("ground_city", make_box(58.0, 0.1, 58.0), sidewalk, (0.0, -0.09, 0.0))
    road_b.add_mesh_node("road_main", make_box(8.8, 0.06, 56.0), asphalt, (0.0, -0.03, 0.0))
    road_b.add_mesh_node("road_cross", make_box(56.0, 0.055, 7.6), asphalt, (0.0, -0.025, -2.0))
    road_b.add_mesh_node("curb_l", make_box(0.35, 0.14, 56.0), curb, (-4.55, 0.04, 0.0))
    road_b.add_mesh_node("curb_r", make_box(0.35, 0.14, 56.0), curb, (4.55, 0.04, 0.0))
    road_b.add_mesh_node("edge_cyan_l", make_box(0.08, 0.02, 56.0), lane_cyan, (-4.1, 0.01, 0.0))
    road_b.add_mesh_node("edge_cyan_r", make_box(0.08, 0.02, 56.0), lane_cyan, (4.1, 0.01, 0.0))
    road_b.add_mesh_node("center_divider", make_box(0.16, 0.12, 56.0), curb, (0.0, 0.04, 0.0))

    for i in range(-6, 7):
        z_pos = i * 4.2
        road_b.add_mesh_node(f"dash_l_{i+6}", make_box(0.1, 0.02, 1.8), lane_white, (-2.1, 0.01, z_pos))
        road_b.add_mesh_node(f"dash_r_{i+6}", make_box(0.1, 0.02, 1.8), lane_white, (2.1, 0.01, z_pos))

    # Crosswalk stripes
    for j in range(-4, 5):
        road_b.add_mesh_node(f"xwalk_{j+4}", make_box(0.45, 0.02, 1.6), lane_white, (j * 0.9, 0.012, 2.8))

    # Smart Highway Overhead Gantry
    road_b.add_mesh_node("gantry_post_l", make_cylinder(0.14, 4.4, 12, "y"), gantry_metal, (-4.7, 2.2, -10.5))
    road_b.add_mesh_node("gantry_post_r", make_cylinder(0.14, 4.4, 12, "y"), gantry_metal, (4.7, 2.2, -10.5))
    road_b.add_mesh_node("gantry_beam", make_box(9.8, 0.35, 0.35), gantry_metal, (0.0, 4.3, -10.5))
    road_b.add_mesh_node("gantry_sign", make_box(3.8, 0.75, 0.12), lane_cyan, (0.0, 4.3, -10.3))

    road_b.save(OUT_ROOT / "environment" / "smart-road.glb")

    # Full City Skyline + Streetlights + Trees + LoRa Gateway Tower
    city_b = GLBBuilder()
    tower_dark = city_b.add_material("tower_dark", "#0D213B", metallic=0.6, roughness=0.3)
    tower_mid = city_b.add_material("tower_mid", "#163254", metallic=0.5, roughness=0.35)
    window_cyan = city_b.add_material("window_cyan", "#00D9FF", metallic=0.2, roughness=0.2, emissive_hex="#00D9FF", emissive_strength=0.65)
    window_warm = city_b.add_material("window_warm", "#93C5FD", metallic=0.2, roughness=0.2, emissive_hex="#93C5FD", emissive_strength=0.45)
    pole_mat = city_b.add_material("pole", "#334155", metallic=0.75, roughness=0.3)
    foliage = city_b.add_material("tree_canopy", "#0F5132", metallic=0.05, roughness=0.85)
    trunk = city_b.add_material("tree_trunk", "#4A3728", metallic=0.05, roughness=0.9)
    gw_teal = city_b.add_material("gw_beacon", "#16C7C2", metallic=0.3, roughness=0.2, emissive_hex="#16C7C2", emissive_strength=0.95)
    signal_green = city_b.add_material("signal_green", "#16C7C2", metallic=0.1, roughness=0.2, emissive_hex="#16C7C2", emissive_strength=1.0)

    buildings = [
        # (x, z, w, h, d, style)
        (-9.5, -18.0, 4.6, 14.0, 4.6, 0),
        (-10.2, -10.0, 5.0, 18.5, 5.0, 1),
        (-9.0, 5.5, 4.4, 11.5, 4.8, 0),
        (-10.5, 14.5, 5.2, 16.0, 5.2, 1),
        (-17.5, -14.0, 6.0, 22.0, 6.0, 1),
        (-18.0, 2.0, 5.5, 15.0, 5.5, 0),
        (-17.0, 13.0, 6.2, 20.0, 5.8, 1),
        (9.5, -17.0, 4.8, 16.5, 4.8, 1),
        (10.0, -9.0, 4.6, 12.5, 4.6, 0),
        (9.4, 6.0, 5.0, 19.0, 5.0, 1),
        (10.2, 15.0, 4.8, 13.0, 4.8, 0),
        (17.5, -12.0, 6.0, 24.0, 6.0, 0),
        (18.0, 3.0, 5.8, 17.0, 5.6, 1),
        (17.0, 14.0, 6.0, 21.0, 6.0, 0),
        (-5.5, -24.5, 6.5, 23.0, 5.0, 1),
        (5.5, -24.5, 6.5, 19.5, 5.0, 0),
    ]

    for idx, (bx, bz, bw, bh, bd, style) in enumerate(buildings):
        mat = tower_dark if style == 0 else tower_mid
        win_mat = window_cyan if style == 0 else window_warm
        city_b.add_mesh_node(f"bldg_{idx}", make_box(bw, bh, bd), mat, (bx, bh / 2.0, bz))
        # Architectural setback crown + lit horizontal floor ribbons
        city_b.add_mesh_node(f"bldg_top_{idx}", make_box(bw * 0.72, bh * 0.14, bd * 0.72), mat, (bx, bh + bh * 0.07, bz))
        city_b.add_mesh_node(f"bldg_crown_{idx}", make_box(bw + 0.06, 0.18, bd + 0.06), win_mat, (bx, bh - 0.35, bz))
        levels = max(2, int(bh // 3.5))
        for lv in range(1, levels):
            city_b.add_mesh_node(
                f"bldg_band_{idx}_{lv}",
                make_box(bw + 0.03, 0.14, bd + 0.03),
                win_mat,
                (bx, lv * 3.2, bz),
            )

    # Smart Streetlights + Boulevard Trees
    for idx, lz in enumerate([-20.0, -13.5, -6.5, 4.5, 11.5, 18.5]):
        for side, lx in [("l", -4.85), ("r", 4.85)]:
            city_b.add_mesh_node(f"pole_{side}_{idx}", make_cylinder(0.07, 4.0, 10, "y"), pole_mat, (lx, 2.0, lz))
            arm_x = lx + (0.55 if lx < 0 else -0.55)
            city_b.add_mesh_node(f"arm_{side}_{idx}", make_box(1.1, 0.08, 0.08), pole_mat, (arm_x, 3.96, lz))
            city_b.add_mesh_node(f"lamp_{side}_{idx}", make_box(0.5, 0.07, 0.2), window_cyan, (arm_x, 3.90, lz))
        # Sidewalk trees between poles
        for side, tx in [("l", -6.0), ("r", 6.0)]:
            city_b.add_mesh_node(f"trunk_{side}_{idx}", make_cylinder(0.1, 1.1, 8, "y"), trunk, (tx, 0.55, lz + 2.5))
            city_b.add_mesh_node(f"tree_{side}_{idx}", make_cylinder(0.65, 1.4, 10, "y"), foliage, (tx, 1.65, lz + 2.5))

    # Traffic Signal Post at Crosswalk
    city_b.add_mesh_node("traffic_post", make_cylinder(0.09, 3.6, 10, "y"), pole_mat, (4.7, 1.8, 2.5))
    city_b.add_mesh_node("traffic_head", make_box(0.32, 0.85, 0.32), pole_mat, (4.7, 3.2, 2.5))
    city_b.add_mesh_node("traffic_green", make_box(0.18, 0.18, 0.35), signal_green, (4.7, 2.95, 2.5))

    # Roadside SafeLink LoRa Gateway Tower
    city_b.add_mesh_node("gw_base", make_box(0.75, 1.1, 0.75), tower_mid, (5.4, 0.55, -5.8))
    city_b.add_mesh_node("gw_mast", make_cylinder(0.08, 3.8, 12, "y"), pole_mat, (5.4, 2.8, -5.8))
    city_b.add_mesh_node("gw_beacon", make_cylinder(0.22, 0.32, 16, "y"), gw_teal, (5.4, 4.75, -5.8))

    city_b.save(OUT_ROOT / "environment" / "city-scene.glb")


def main() -> None:
    build_vehicle_exterior()
    build_vehicle_interior()
    build_exploded_view()
    build_individual_hardware()
    build_environment()
    print(f"Generated upgraded SafeLink AI GLB assets under {OUT_ROOT}")


if __name__ == "__main__":
    main()
