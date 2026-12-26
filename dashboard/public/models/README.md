# SafeLink AI — Blender 5.2 Exported 3D Models

All `.glb` models in this directory were built in **Blender 5.2.1 LTS** via [build_safelink_world.py](../../../blender/scripts/build_safelink_world.py) and exported with `export_yup=True`, `export_apply=True`, and embedded PBR materials.

## Source Blender Scenes
- `blender/scenes/safelink_smart_city.blend`
- `blender/scenes/safelink_rover.blend`

## Exported GLB Assets

| File | Description | Meshes |
|---|---|---|
| `smart-city.glb` | 130m×130m Smart City terrain, main/secondary roads, intersections, crosswalks, curbs, dividers, Hospital, Emergency Response Station, Police Station, LoRa Gateway Tower, 9 multi-story skyline buildings, streetlights, traffic signals, overhead gantry, park plaza, and trees | Full city scene |
| `rover.glb` | Assembled 4-wheel SafeLink AI emergency response rover with wheel arches, suspension brackets, skid bumpers, headlights/taillights, emergency beacon, GPS dome, LoRa whip antenna, transparent electronics enclosure, and internal modules | Complete 4WD rover |
| `rover-exploded.glb` | 4-tier exploded assembly separating chassis & 4 wheels, 4 DC motors + L298N + battery, ESP32 + NEO-6M + 2× RA-02 LoRa + MPU6050 + buzzer + emergency button, and upper canopy shell | 47 meshes |
| `esp32.glb` | ESP32 DevKit V1 module (PCB, ESP-WROOM-32 shield, USB port, dual pin headers, status LED) | 6 meshes |
| `gps.glb` | NEO-6M GPS module (PCB, ceramic patch antenna, feed pin) | 3 meshes |
| `lora.glb` | RA-02 LoRa SX1278 module (PCB, RF shield can, 433 MHz antenna) | 3 meshes |
| `mpu6050.glb` | MPU6050 6-axis IMU module (PCB, QFN IC, 8-pin header) | 3 meshes |
| `l298n.glb` | L298N dual H-bridge motor driver (red PCB, heatsink, screw terminals) | 3 meshes |

## Re-export Command

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python blender/scripts/build_safelink_world.py
```
