"""SafeLink AI — Blender 5.2 LTS Procedural 3D Asset & Scene Generator.

Builds:
  - blender/scenes/safelink_smart_city.blend
  - blender/scenes/safelink_rover.blend

Exports optimized glTF 2.0 (.glb) assets to both blender/exports/ and dashboard/public/models/:
  - smart-city.glb
  - rover.glb
  - rover-exploded.glb
  - esp32.glb
  - gps.glb
  - lora.glb
  - mpu6050.glb
  - l298n.glb

Run headless with:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python blender/scripts/build_safelink_world.py
"""

import math
import os
import shutil
from pathlib import Path

import bpy

REPO_ROOT = Path(__file__).resolve().parents[2]
SCENES_DIR = REPO_ROOT / "blender" / "scenes"
EXPORTS_DIR = REPO_ROOT / "blender" / "exports"
PUBLIC_MODELS_DIR = REPO_ROOT / "dashboard" / "public" / "models"

for d in (SCENES_DIR, EXPORTS_DIR, PUBLIC_MODELS_DIR):
    d.mkdir(parents=True, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def hex_to_rgb(h):
    h = h.lstrip("#")
    def srgb_to_linear(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (
        srgb_to_linear(int(h[0:2], 16) / 255.0),
        srgb_to_linear(int(h[2:4], 16) / 255.0),
        srgb_to_linear(int(h[4:6], 16) / 255.0),
        1.0,
    )


def make_mat(name, color_hex, metallic=0.1, roughness=0.5, emission_hex=None, emission_strength=0.0, alpha=1.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_rgb(color_hex)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission_hex and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_to_rgb(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"
    return mat


def add_box(name, size, location, col, mat, rotation=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0.0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


def add_cyl(name, radius, depth, location, col, mat, vertices=20, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


def add_cone(name, r1, r2, depth, location, col, mat, vertices=12):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=location
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


def export_collection_glb(collections, filename):
    bpy.ops.object.select_all(action="DESELECT")
    count = 0
    for col in collections:
        for obj in col.all_objects:
            if obj.type == "MESH":
                obj.select_set(True)
                count += 1
    out_path = EXPORTS_DIR / filename
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    shutil.copy2(out_path, PUBLIC_MODELS_DIR / filename)
    print(f"[EXPORT] {filename}: {count} meshes -> {out_path.stat().st_size // 1024} KB")


# ==============================================================================
# PART 1: BUILD REALISTIC 3D SMART CITY SCENE
# ==============================================================================

def build_smart_city():
    clear_scene()
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"

    # Materials
    m_grass = make_mat("City_Grass", "#3A6B4C", roughness=0.92)
    m_asphalt = make_mat("Road_Asphalt", "#252B36", roughness=0.86)
    m_sidewalk = make_mat("Concrete_Sidewalk", "#8B95A5", roughness=0.82)
    m_curb = make_mat("Concrete_Curb", "#6B7688", roughness=0.78)
    m_lane_white = make_mat("Lane_White", "#E5EAF2", roughness=0.55)
    m_lane_yellow = make_mat("Lane_Yellow", "#EAB308", roughness=0.55)
    m_glass_blue = make_mat("Glass_Blue", "#1D4E89", metallic=0.72, roughness=0.14)
    m_glass_light = make_mat("Glass_Light", "#3B82C4", metallic=0.68, roughness=0.16)
    m_tower_concrete = make_mat("Tower_Concrete", "#CBD5E1", roughness=0.72)
    m_tower_slate = make_mat("Tower_Slate", "#334155", metallic=0.18, roughness=0.58)
    m_tower_warm = make_mat("Tower_Warm", "#D6CFC4", roughness=0.74)
    m_win_glow = make_mat("Window_Glow", "#93C5FD", emission_hex="#60A5FA", emission_strength=0.65, roughness=0.2)
    m_metal_dark = make_mat("Metal_Dark", "#1F2937", metallic=0.82, roughness=0.32)
    m_metal_light = make_mat("Metal_Light", "#94A3B8", metallic=0.78, roughness=0.28)
    m_hospital_white = make_mat("Hospital_White", "#F8FAFC", roughness=0.45)
    m_emergency_red = make_mat("Emergency_Red", "#DC2626", roughness=0.35, emission_hex="#EF4444", emission_strength=0.35)
    m_police_blue = make_mat("Police_Blue", "#1E3A8A", roughness=0.42)
    m_cyan_accent = make_mat("Cyan_Accent", "#00D9FF", emission_hex="#00D9FF", emission_strength=1.4, roughness=0.2)
    m_teal_beacon = make_mat("Teal_Beacon", "#14B8A6", emission_hex="#14B8A6", emission_strength=1.8, roughness=0.2)
    m_signal_green = make_mat("Signal_Green", "#22C55E", emission_hex="#22C55E", emission_strength=1.8)
    m_signal_amber = make_mat("Signal_Amber", "#F59E0B", emission_hex="#F59E0B", emission_strength=1.6)
    m_trunk = make_mat("Tree_Trunk", "#5C4033", roughness=0.92)
    m_foliage_a = make_mat("Tree_Foliage_A", "#2D6A4F", roughness=0.88)
    m_foliage_b = make_mat("Tree_Foliage_B", "#40916C", roughness=0.86)
    m_lamp_glow = make_mat("Streetlamp_Glow", "#E0F2FE", emission_hex="#7DD3FC", emission_strength=2.2)

    col_terrain = ensure_collection("City_Terrain")
    col_roads = ensure_collection("City_Roads")
    col_landmarks = ensure_collection("City_Emergency_Landmarks")
    col_buildings = ensure_collection("City_Buildings")
    col_props = ensure_collection("City_Street_Props")
    col_trees = ensure_collection("City_Vegetation")

    # 1. Terrain & City Blocks (Blender Z is UP!)
    add_box("Terrain_Base", (130, 130, 0.4), (0, 0, -0.25), col_terrain, m_grass)
    # Paved city block pads
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(f"Block_Pad_{sx}_{sy}", (42, 42, 0.14), (sx * 28, sy * 28, 0.02), col_terrain, m_sidewalk)

    # Central Park Lawn Patch (SW quadrant feature)
    add_box("Park_Lawn_SW", (30, 30, 0.18), (-28, -28, 0.05), col_terrain, m_grass)
    add_box("Park_Path_NS", (2.6, 30, 0.20), (-28, -28, 0.055), col_terrain, m_sidewalk)
    add_box("Park_Path_EW", (30, 2.6, 0.20), (-28, -28, 0.055), col_terrain, m_sidewalk)
    add_cyl("Park_Plaza", 4.5, 0.22, (-28, -28, 0.06), col_terrain, m_tower_concrete, vertices=24)

    # 2. Main Boulevard (along Y) & Cross Avenue (along X) + Secondary Roads
    add_box("Road_Main_NS", (11.0, 128.0, 0.10), (0, 0, 0.01), col_roads, m_asphalt)
    add_box("Road_Cross_EW", (128.0, 10.0, 0.095), (0, 0, 0.008), col_roads, m_asphalt)
    # Secondary ring roads
    add_box("Road_Sec_East", (7.0, 96.0, 0.09), (49, 0, 0.006), col_roads, m_asphalt)
    add_box("Road_Sec_West", (7.0, 96.0, 0.09), (-49, 0, 0.006), col_roads, m_asphalt)

    # Curbs & Center Divider
    for side in (-1, 1):
        for seg_y in (-32, 32):
            add_box(f"Curb_NS_{side}_{seg_y}", (0.45, 50, 0.22), (side * 5.75, seg_y, 0.11), col_roads, m_curb)
        add_box(f"Divider_NS_{side}", (0.28, 46, 0.16), (0, side * 31, 0.08), col_roads, m_curb)
        add_box(f"CenterLine_NS_{side}", (0.14, 46, 0.175), (0, side * 31, 0.088), col_roads, m_lane_yellow)

    # Dashed Lane Markings
    for i in range(-12, 13):
        if -2 <= i <= 2:
            continue
        y = i * 4.5
        for lx in (-2.75, 2.75):
            add_box(f"Dash_NS_{lx}_{i}", (0.14, 2.0, 0.12), (lx, y, 0.018), col_roads, m_lane_white)
    for i in range(-12, 13):
        if -2 <= i <= 2:
            continue
        x = i * 4.5
        for ly in (-2.5, 2.5):
            add_box(f"Dash_EW_{ly}_{i}", (2.0, 0.14, 0.12), (x, ly, 0.018), col_roads, m_lane_white)

    # Zebra Crosswalks around main intersection
    for j in range(-5, 6):
        add_box(f"XWalk_N_{j}", (0.45, 2.2, 0.12), (j * 0.9, 6.8, 0.018), col_roads, m_lane_white)
        add_box(f"XWalk_S_{j}", (0.45, 2.2, 0.12), (j * 0.9, -6.8, 0.018), col_roads, m_lane_white)
    for j in range(-4, 5):
        add_box(f"XWalk_E_{j}", (2.2, 0.45, 0.12), (7.2, j * 0.95, 0.018), col_roads, m_lane_white)
        add_box(f"XWalk_W_{j}", (2.2, 0.45, 0.12), (-7.2, j * 0.95, 0.018), col_roads, m_lane_white)

    # 3. Emergency Infrastructure Landmarks
    # (A) Hospital — NE quadrant near main road
    hx, hy = 18.0, 18.0
    add_box("Hospital_Main", (16.0, 12.0, 12.0), (hx, hy, 6.0), col_landmarks, m_hospital_white, bevel=0.12)
    add_box("Hospital_Wing", (10.0, 10.0, 16.0), (hx + 4.5, hy + 2.0, 8.0), col_landmarks, m_hospital_white, bevel=0.1)
    add_box("Hospital_Glass_Band1", (16.15, 12.15, 1.3), (hx, hy, 4.2), col_landmarks, m_glass_light)
    add_box("Hospital_Glass_Band2", (16.15, 12.15, 1.3), (hx, hy, 7.6), col_landmarks, m_glass_light)
    add_box("Hospital_Canopy", (7.5, 4.2, 0.45), (hx - 4.0, hy - 7.8, 3.2), col_landmarks, m_glass_blue)
    add_cyl("Hospital_Col_L", 0.22, 3.2, (hx - 7.0, hy - 9.4, 1.6), col_landmarks, m_metal_light)
    add_cyl("Hospital_Col_R", 0.22, 3.2, (hx - 1.0, hy - 9.4, 1.6), col_landmarks, m_metal_light)
    # Red Cross Emblem
    add_box("Hospital_Cross_V", (0.7, 0.25, 2.6), (hx - 4.0, hy - 6.1, 9.8), col_landmarks, m_emergency_red)
    add_box("Hospital_Cross_H", (2.6, 0.25, 0.7), (hx - 4.0, hy - 6.1, 9.8), col_landmarks, m_emergency_red)

    # (B) SafeLink Emergency Response Station — SE quadrant
    ex, ey = 17.0, -17.0
    add_box("ER_Station_Body", (14.0, 10.5, 6.4), (ex, ey, 3.2), col_landmarks, m_tower_concrete, bevel=0.08)
    add_box("ER_Station_Trim", (14.2, 10.7, 0.65), (ex, ey, 6.1), col_landmarks, m_emergency_red)
    add_box("ER_Bay_1", (3.8, 0.3, 3.8), (ex - 3.2, ey + 5.3, 1.9), col_landmarks, m_glass_blue)
    add_box("ER_Bay_2", (3.8, 0.3, 3.8), (ex + 3.2, ey + 5.3, 1.9), col_landmarks, m_glass_blue)
    add_box("ER_Beacon_Bar", (4.6, 0.4, 0.35), (ex, ey + 5.35, 5.4), col_landmarks, m_cyan_accent)

    # (C) Police Station — NW quadrant
    px, py = -18.5, 17.5
    add_box("Police_Main", (14.5, 11.5, 8.8), (px, py, 4.4), col_landmarks, m_tower_slate, bevel=0.1)
    add_box("Police_Base", (15.0, 12.0, 1.8), (px, py, 0.9), col_landmarks, m_tower_concrete)
    add_box("Police_Stripe", (14.65, 11.65, 0.55), (px, py, 8.2), col_landmarks, m_police_blue)
    add_box("Police_Cyan_Accent", (14.7, 0.3, 0.25), (px, py - 5.85, 7.6), col_landmarks, m_cyan_accent)
    add_box("Police_Glass", (14.6, 11.6, 1.4), (px, py, 4.6), col_landmarks, m_glass_blue)

    # (D) Roadside SafeLink LoRa Gateway Tower — NE corner near intersection
    gx, gy = 7.8, 8.4
    add_box("LoRa_GW_Cabinet", (1.2, 1.2, 1.8), (gx, gy, 0.9), col_landmarks, m_tower_slate, bevel=0.05)
    add_cyl("LoRa_GW_Mast", 0.14, 7.2, (gx, gy, 4.5), col_landmarks, m_metal_light, vertices=12)
    add_box("LoRa_GW_Crossarm", (1.8, 0.12, 0.12), (gx, gy, 7.4), col_landmarks, m_metal_dark)
    add_cyl("LoRa_GW_Beacon", 0.32, 0.48, (gx, gy, 8.2), col_landmarks, m_teal_beacon, vertices=16)
    add_cyl("LoRa_GW_Ant_L", 0.04, 1.4, (gx - 0.75, gy, 8.1), col_landmarks, m_cyan_accent, vertices=10)
    add_cyl("LoRa_GW_Ant_R", 0.04, 1.4, (gx + 0.75, gy, 8.1), col_landmarks, m_cyan_accent, vertices=10)

    # 4. Residential & Commercial Skyline Buildings
    building_specs = [
        # (x, y, w, d, h, body_mat, glass_mat)
        (36, 18, 9.5, 9.5, 22, m_tower_slate, m_glass_blue),
        (36, 34, 10.5, 10.5, 29, m_tower_concrete, m_glass_light),
        (19, 36, 11.0, 9.5, 18, m_tower_warm, m_glass_blue),
        (-36, 18, 9.5, 10.0, 25, m_tower_concrete, m_glass_blue),
        (-35, 35, 10.5, 10.5, 32, m_tower_slate, m_glass_light),
        (-18, 36, 10.0, 9.0, 15, m_tower_warm, m_glass_light),
        (36, -18, 10.0, 10.0, 20, m_tower_concrete, m_glass_light),
        (35, -35, 11.0, 10.0, 27, m_tower_slate, m_glass_blue),
        (18, -36, 10.5, 9.0, 14, m_tower_warm, m_glass_blue),
    ]
    for idx, (bx, by, bw, bd, bh, body_m, glass_m) in enumerate(building_specs):
        add_box(f"Bldg_{idx}_Body", (bw, bd, bh), (bx, by, bh / 2.0), col_buildings, body_m, bevel=0.08)
        # Rooftop parapet & mechanical penthouse
        add_box(f"Bldg_{idx}_Penthouse", (bw * 0.55, bd * 0.55, 2.2), (bx, by, bh + 1.1), col_buildings, m_metal_dark)
        add_box(f"Bldg_{idx}_Crown", (bw + 0.14, bd + 0.14, 0.35), (bx, by, bh - 0.35), col_buildings, m_win_glow)
        floors = max(2, int(bh // 3.8))
        for fl in range(1, floors):
            add_box(
                f"Bldg_{idx}_Glass_{fl}",
                (bw + 0.1, bd + 0.1, 1.05),
                (bx, by, fl * 3.5),
                col_buildings,
                glass_m,
            )

    # 5. Streetlights, Traffic Signals, Overhead Gantry & Trees
    for idx, ly in enumerate((-40, -26, -14, 14, 26, 40)):
        for side in (-1, 1):
            px = side * 6.4
            add_cyl(f"Lamp_Pole_{idx}_{side}", 0.10, 5.2, (px, ly, 2.6), col_props, m_metal_dark, vertices=10)
            add_box(f"Lamp_Arm_{idx}_{side}", (1.6, 0.10, 0.10), (px - side * 0.75, ly, 5.15), col_props, m_metal_dark)
            add_box(f"Lamp_Head_{idx}_{side}", (0.65, 0.25, 0.10), (px - side * 1.35, ly, 5.05), col_props, m_lamp_glow)

    # Traffic Signal Posts at Intersection
    for idx, (sx, sy) in enumerate([(6.3, 6.0), (-6.3, -6.0)]):
        add_cyl(f"Traffic_Post_{idx}", 0.11, 4.4, (sx, sy, 2.2), col_props, m_metal_dark, vertices=10)
        add_box(f"Traffic_Box_{idx}", (0.42, 0.42, 1.15), (sx, sy, 3.85), col_props, m_metal_dark)
        add_box(f"Traffic_Red_{idx}", (0.22, 0.46, 0.22), (sx, sy, 4.18), col_props, m_emergency_red)
        add_box(f"Traffic_Amber_{idx}", (0.22, 0.46, 0.22), (sx, sy, 3.85), col_props, m_signal_amber)
        add_box(f"Traffic_Green_{idx}", (0.22, 0.46, 0.22), (sx, sy, 3.52), col_props, m_signal_green)

    # Overhead Smart Highway Gantry
    add_cyl("Gantry_Post_L", 0.18, 6.2, (-6.2, -19.5, 3.1), col_props, m_metal_dark, vertices=12)
    add_cyl("Gantry_Post_R", 0.18, 6.2, (6.2, -19.5, 3.1), col_props, m_metal_dark, vertices=12)
    add_box("Gantry_Truss", (13.0, 0.45, 0.55), (0, -19.5, 6.1), col_props, m_metal_light)
    add_box("Gantry_Display", (5.2, 0.18, 1.05), (0, -19.2, 6.1), col_props, m_cyan_accent)

    # Boulevard & Park Trees
    tree_positions = [
        (-8.2, -16), (-8.2, -28), (-8.2, 16), (-8.2, 28),
        (8.2, -16), (8.2, -28), (8.2, 16), (8.2, 28),
        (-20, -20), (-36, -20), (-20, -36), (-36, -36),
        (-24, -24), (-32, -32),
    ]
    for idx, (tx, ty) in enumerate(tree_positions):
        f_mat = m_foliage_a if idx % 2 == 0 else m_foliage_b
        add_cyl(f"Tree_Trunk_{idx}", 0.18, 1.9, (tx, ty, 0.95), col_trees, m_trunk, vertices=8)
        add_cone(f"Tree_Canopy_Lo_{idx}", 1.55, 0.2, 2.6, (tx, ty, 2.65), col_trees, f_mat, vertices=10)
        add_cone(f"Tree_Canopy_Hi_{idx}", 1.15, 0.1, 2.0, (tx, ty, 3.95), col_trees, f_mat, vertices=10)

    # Lighting & Cameras (Overview + Top-Down)
    bpy.ops.object.light_add(type="SUN", location=(30, -25, 45))
    sun = bpy.context.active_object
    sun.name = "City_Sun"
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(48), math.radians(15), math.radians(32))

    bpy.ops.object.camera_add(location=(26, -34, 24), rotation=(math.radians(58), 0, math.radians(36)))
    cam = bpy.context.active_object
    cam.name = "City_Overview_Camera"
    scene.camera = cam

    blend_path = SCENES_DIR / "safelink_smart_city.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    print(f"[SAVE] {blend_path}")

    export_collection_glb(
        [col_terrain, col_roads, col_landmarks, col_buildings, col_props, col_trees],
        "smart-city.glb",
    )


# ==============================================================================
# PART 2: BUILD 4-WHEEL SAFELINK ROVER + HARDWARE + EXPLODED ASSEMBLY
# ==============================================================================

def add_rover_wheel(name, x, y, z, col, m_tire, m_rim, m_hub, m_arm):
    rot_x = (0, math.pi / 2.0, 0)
    add_cyl(f"{name}_Tire", 0.26, 0.18, (x, y, z), col, m_tire, vertices=24, rotation=rot_x)
    add_cyl(f"{name}_Rim", 0.16, 0.195, (x, y, z), col, m_rim, vertices=18, rotation=rot_x)
    add_cyl(f"{name}_Hub", 0.065, 0.21, (x, y, z), col, m_hub, vertices=12, rotation=rot_x)
    arm_x = x * 0.72
    add_box(f"{name}_Bracket", (0.28, 0.07, 0.07), (arm_x, y, z + 0.04), col, m_arm)


def add_esp32_module(prefix, loc, col, m_pcb, m_metal, m_gold, m_cyan):
    x, y, z = loc
    add_box(f"{prefix}_PCB", (0.28, 0.56, 0.025), (x, y, z), col, m_pcb, bevel=0.004)
    add_box(f"{prefix}_WROOM32_Shield", (0.18, 0.22, 0.035), (x, y + 0.13, z + 0.03), col, m_metal)
    add_box(f"{prefix}_USB", (0.09, 0.07, 0.035), (x, y - 0.26, z + 0.025), col, m_metal)
    add_box(f"{prefix}_Pins_L", (0.025, 0.48, 0.03), (x - 0.12, y, z - 0.015), col, m_gold)
    add_box(f"{prefix}_Pins_R", (0.025, 0.48, 0.03), (x + 0.12, y, z - 0.015), col, m_gold)
    add_box(f"{prefix}_LED", (0.025, 0.025, 0.016), (x + 0.08, y - 0.20, z + 0.02), col, m_cyan)


def add_gps_module(prefix, loc, col, m_blue, m_ceramic, m_metal):
    x, y, z = loc
    add_box(f"{prefix}_PCB", (0.26, 0.30, 0.022), (x, y, z), col, m_blue)
    add_box(f"{prefix}_Ceramic_Patch", (0.22, 0.22, 0.045), (x, y + 0.02, z + 0.033), col, m_ceramic)
    add_cyl(f"{prefix}_Feed", 0.025, 0.052, (x, y + 0.02, z + 0.038), col, m_metal, vertices=12)


def add_lora_module(prefix, loc, col, m_pcb, m_metal, m_cyan):
    x, y, z = loc
    add_box(f"{prefix}_PCB", (0.22, 0.24, 0.024), (x, y, z), col, m_pcb)
    add_box(f"{prefix}_SX1278_Can", (0.16, 0.16, 0.034), (x, y, z + 0.028), col, m_metal)
    add_cyl(f"{prefix}_Antenna_433MHz", 0.016, 0.38, (x + 0.08, y + 0.08, z + 0.21), col, m_cyan, vertices=12)


def add_mpu6050_module(prefix, loc, col, m_blue, m_dark, m_gold):
    x, y, z = loc
    add_box(f"{prefix}_PCB", (0.16, 0.21, 0.02), (x, y, z), col, m_blue)
    add_box(f"{prefix}_IMU_IC", (0.055, 0.055, 0.018), (x, y, z + 0.019), col, m_dark)
    add_box(f"{prefix}_Header", (0.14, 0.03, 0.03), (x, y - 0.08, z + 0.015), col, m_gold)


def add_l298n_module(prefix, loc, col, m_red, m_dark, m_teal):
    x, y, z = loc
    add_box(f"{prefix}_PCB", (0.38, 0.38, 0.026), (x, y, z), col, m_red)
    add_box(f"{prefix}_Heatsink", (0.22, 0.12, 0.16), (x, y + 0.07, z + 0.095), col, m_dark)
    add_box(f"{prefix}_Terminals", (0.32, 0.075, 0.075), (x, y - 0.13, z + 0.05), col, m_teal)


def build_rover_and_hardware():
    clear_scene()
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"

    # Materials
    m_white = make_mat("Rover_White", "#F1F5F9", metallic=0.22, roughness=0.24)
    m_navy = make_mat("Rover_Navy", "#0F2540", metallic=0.45, roughness=0.35)
    m_slate = make_mat("Rover_Slate", "#334155", metallic=0.55, roughness=0.36)
    m_tray = make_mat("Rover_Aluminum_Tray", "#CBD5E1", metallic=0.72, roughness=0.34)
    m_canopy = make_mat("Rover_Clear_Canopy", "#BAE6FD", metallic=0.1, roughness=0.12, alpha=0.24)
    m_tire = make_mat("Rover_Tire", "#14181F", roughness=0.88)
    m_rim = make_mat("Rover_Rim", "#1E3A5F", metallic=0.78, roughness=0.25)
    m_cyan = make_mat("Rover_Cyan_LED", "#00D9FF", emission_hex="#00D9FF", emission_strength=1.8, roughness=0.2)
    m_red = make_mat("Rover_Emergency_Red", "#EF4444", emission_hex="#EF4444", emission_strength=1.3, roughness=0.25)
    m_teal = make_mat("Rover_Teal", "#14B8A6", metallic=0.25, roughness=0.35)
    m_pcb_dark = make_mat("PCB_Dark", "#0B1628", roughness=0.5)
    m_pcb_blue = make_mat("PCB_Blue", "#0F4C81", roughness=0.48)
    m_pcb_red = make_mat("PCB_Red", "#B91C1C", roughness=0.48)
    m_metal = make_mat("Metal_Brushed", "#CBD5E1", metallic=0.88, roughness=0.22)
    m_gold = make_mat("Pins_Gold", "#EAB308", metallic=0.9, roughness=0.2)
    m_ceramic = make_mat("GPS_Ceramic", "#E2DBD0", roughness=0.6)
    m_battery = make_mat("Battery_Pack", "#0EA5E9", metallic=0.2, roughness=0.32)

    # --- 1. ASSEMBLED 4-WHEEL ROVER (with visible wheel arches & transparent canopy) ---
    col_rover = ensure_collection("Rover_Assembled")
    add_box("Chassis_Base", (1.22, 1.98, 0.16), (0, 0, 0.28), col_rover, m_navy, bevel=0.025)
    add_box("Skid_Bumper_Front", (1.18, 0.18, 0.16), (0, -1.02, 0.30), col_rover, m_slate, bevel=0.02)
    add_box("Skid_Bumper_Rear", (1.18, 0.16, 0.16), (0, 1.00, 0.30), col_rover, m_slate, bevel=0.02)
    add_box("Body_Armor", (1.16, 1.72, 0.26), (0, 0.02, 0.48), col_rover, m_white, bevel=0.04)
    # 4 Visible Wheel Arches
    for name, fx, fy in [
        ("Arch_FL", -0.64, -0.64), ("Arch_FR", 0.64, -0.64),
        ("Arch_RL", -0.64, 0.64), ("Arch_RR", 0.64, 0.64),
    ]:
        add_box(name, (0.20, 0.64, 0.10), (fx, fy, 0.54), col_rover, m_slate, bevel=0.02)
    # Transparent electronics enclosure on top
    add_box("Electronics_Canopy", (0.96, 1.24, 0.20), (0, 0.02, 0.70), col_rover, m_canopy, bevel=0.03)
    # Lights & Emergency Indicator
    add_box("Headlight_Bar", (1.06, 0.06, 0.06), (0, -0.94, 0.50), col_rover, m_cyan)
    add_box("Taillight_Bar", (1.04, 0.06, 0.06), (0, 0.96, 0.50), col_rover, m_red)
    add_box("Side_LED_L", (0.04, 1.50, 0.045), (-0.59, 0.02, 0.46), col_rover, m_cyan)
    add_box("Side_LED_R", (0.04, 1.50, 0.045), (0.59, 0.02, 0.46), col_rover, m_cyan)
    add_cyl("Emergency_Beacon", 0.14, 0.12, (0, 0.05, 0.86), col_rover, m_cyan, vertices=20)
    add_cyl("GPS_Dome", 0.10, 0.07, (-0.28, -0.35, 0.83), col_rover, m_white, vertices=16)
    add_cyl("LoRa_Antenna_Mast", 0.02, 0.44, (0.32, 0.42, 1.00), col_rover, m_cyan, vertices=10)

    # 4 Identical DC Wheels
    for wname, wx, wy in [
        ("Wheel_FL", -0.80, -0.64), ("Wheel_FR", 0.80, -0.64),
        ("Wheel_RL", -0.80, 0.64), ("Wheel_RR", 0.80, 0.64),
    ]:
        add_rover_wheel(wname, wx, wy, 0.26, col_rover, m_tire, m_rim, m_cyan, m_slate)

    # Internal visible hardware placed inside the rover compartment
    add_esp32_module("In_ESP32", (0.0, -0.08, 0.62), col_rover, m_pcb_dark, m_metal, m_gold, m_cyan)
    add_gps_module("In_NEO6M", (-0.28, -0.34, 0.62), col_rover, m_pcb_blue, m_ceramic, m_metal)
    add_lora_module("In_RA02_Node", (0.30, -0.14, 0.62), col_rover, m_pcb_dark, m_metal, m_cyan)
    add_mpu6050_module("In_MPU6050", (-0.30, 0.08, 0.62), col_rover, m_pcb_blue, m_slate, m_gold)
    add_l298n_module("In_L298N", (-0.18, 0.36, 0.62), col_rover, m_pcb_red, m_slate, m_teal)
    add_box("In_Battery", (0.36, 0.48, 0.12), (0.28, 0.38, 0.64), col_rover, m_battery)

    # --- 2. EXPLODED 4-TIER ASSEMBLY (separate collection & origin) ---
    col_exp = ensure_collection("Rover_Exploded")
    # Tier 0: Chassis & 4 Wheels spread out
    add_box("Exp_Chassis_Base", (1.20, 1.92, 0.10), (0, 0, 0.12), col_exp, m_tray, bevel=0.02)
    for wname, wx, wy in [
        ("Exp_Wheel_FL", -1.18, -0.68), ("Exp_Wheel_FR", 1.18, -0.68),
        ("Exp_Wheel_RL", -1.18, 0.68), ("Exp_Wheel_RR", 1.18, 0.68),
    ]:
        add_rover_wheel(wname, wx, wy, 0.14, col_exp, m_tire, m_rim, m_cyan, m_slate)

    # Tier 1: 4 DC Motors + L298N + Battery + Wiring
    for mname, mx, my in [
        ("Exp_Motor_FL", -0.70, -0.68), ("Exp_Motor_FR", 0.70, -0.68),
        ("Exp_Motor_RL", -0.70, 0.68), ("Exp_Motor_RR", 0.70, 0.68),
    ]:
        add_cyl(mname, 0.085, 0.26, (mx, my, 0.60), col_exp, m_metal, vertices=16, rotation=(0, math.pi / 2.0, 0))
    add_l298n_module("Exp_L298N", (-0.24, 0.38, 0.62), col_exp, m_pcb_red, m_slate, m_teal)
    add_box("Exp_Battery", (0.38, 0.48, 0.15), (0.32, 0.38, 0.64), col_exp, m_battery)
    add_box("Exp_Wiring_Bus", (0.04, 1.25, 0.02), (0.0, 0.0, 0.58), col_exp, m_cyan)

    # Tier 2: ESP32, NEO-6M, RA-02 #1 & #2, MPU6050, Buzzer, Emergency Button
    add_esp32_module("Exp_ESP32", (0.0, -0.05, 1.12), col_exp, m_pcb_dark, m_metal, m_gold, m_cyan)
    add_gps_module("Exp_NEO6M", (-0.42, -0.52, 1.12), col_exp, m_pcb_blue, m_ceramic, m_metal)
    add_lora_module("Exp_RA02_1", (0.44, -0.18, 1.12), col_exp, m_pcb_dark, m_metal, m_cyan)
    add_lora_module("Exp_RA02_2", (0.44, 0.32, 1.12), col_exp, m_pcb_dark, m_metal, m_teal)
    add_mpu6050_module("Exp_MPU6050", (-0.44, -0.08, 1.12), col_exp, m_pcb_blue, m_slate, m_gold)
    add_cyl("Exp_Buzzer", 0.075, 0.06, (-0.14, -0.60, 1.14), col_exp, m_slate, vertices=16)
    add_cyl("Exp_Emergency_Btn", 0.065, 0.055, (0.20, -0.60, 1.14), col_exp, m_red, vertices=16)

    # Tier 3: Transparent Upper Enclosure
    add_box("Exp_Canopy_Shell", (1.16, 1.66, 0.22), (0, 0.0, 1.72), col_exp, m_canopy, bevel=0.04)

    # --- 3. INDIVIDUAL HARDWARE MODULE COLLECTIONS (centered at origin for clean GLB export) ---
    col_esp32 = ensure_collection("HW_ESP32")
    add_esp32_module("ESP32", (0, 0, 0), col_esp32, m_pcb_dark, m_metal, m_gold, m_cyan)

    col_gps = ensure_collection("HW_GPS")
    add_gps_module("NEO6M", (0, 0, 0), col_gps, m_pcb_blue, m_ceramic, m_metal)

    col_lora = ensure_collection("HW_LoRa")
    add_lora_module("RA02", (0, 0, 0), col_lora, m_pcb_dark, m_metal, m_cyan)

    col_mpu = ensure_collection("HW_MPU6050")
    add_mpu6050_module("MPU6050", (0, 0, 0), col_mpu, m_pcb_blue, m_slate, m_gold)

    col_l298 = ensure_collection("HW_L298N")
    add_l298n_module("L298N", (0, 0, 0), col_l298, m_pcb_red, m_slate, m_teal)

    # Lighting & Camera for Rover blend file
    bpy.ops.object.light_add(type="AREA", location=(3.0, -3.5, 4.0))
    light = bpy.context.active_object
    light.data.energy = 120.0
    bpy.ops.object.camera_add(location=(2.8, -3.2, 1.9), rotation=(math.radians(66), 0, math.radians(40)))
    scene.camera = bpy.context.active_object

    blend_path = SCENES_DIR / "safelink_rover.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    print(f"[SAVE] {blend_path}")

    export_collection_glb([col_rover], "rover.glb")
    export_collection_glb([col_exp], "rover-exploded.glb")
    export_collection_glb([col_esp32], "esp32.glb")
    export_collection_glb([col_gps], "gps.glb")
    export_collection_glb([col_lora], "lora.glb")
    export_collection_glb([col_mpu], "mpu6050.glb")
    export_collection_glb([col_l298], "l298n.glb")


if __name__ == "__main__":
    build_smart_city()
    build_rover_and_hardware()
    print("[DONE] All SafeLink AI Blender scenes and GLB models built successfully.")
