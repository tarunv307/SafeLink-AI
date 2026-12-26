# SafeLink AI — System Architecture

## 1. High-Level Overview

SafeLink AI is organized into four decoupled layers:

1. **Embedded Edge Layer (`firmware/accident-node`)**
   - ESP32 DevKit V1 reads MPU6050 (6-axis IMU) and NEO-6M (NMEA GPS).
   - Evaluates impact G-force (`>= 2.8g`), rollover tilt + angular spike, and debounced manual SOS button presses.
   - Immediately cuts propulsion via L298N (`haltMotors()`) and pulses the local buzzer.
   - Transmits a 56-byte CRC16-CCITT `SafeLinkPacket` over 433 MHz LoRa (`RA-02`).

2. **LoRa-to-Cloud Gateway (`firmware/lora-gateway`)**
   - Second ESP32 + RA-02 listens continuously on 433 MHz (`SF7`, `BW 125 kHz`, `Sync 0x34`).
   - Validates magic header, packet length, and CRC16 checksum.
   - Deduplicates `(device_id, msg_id)` via an in-RAM ring buffer and forwards authenticated JSON over HTTPS (`X-Device-Key`) with exponential-backoff retries.

3. **Backend & AI Advisory Layer (`backend/` + `ai-model/`)**
   - FastAPI validates Pydantic v2 schemas, enforces timestamp bounds and per-IP rate limits, deduplicates repeated packets, and runs the decoupled scikit-learn `MotionClassifier` as an advisory signal.
   - Persists state via Firebase Admin SDK into Firebase Realtime Database (or local store for offline testing).

4. **3D Command & Monitoring Frontend (`dashboard/`)**
   - React + TypeScript + Tailwind + Three.js/React Three Fiber + Leaflet.
   - Renders custom `.glb` rover exterior, interior electronics cutaway, exploded hardware view, animated smart city hero, OpenStreetMap live GPS markers, and LoRa topology.
