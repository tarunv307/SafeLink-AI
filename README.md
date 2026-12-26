# SafeLink AI — Intelligent Accident Detection & Emergency Response Network

**Tagline:** *Intelligent Detection. Connected Response. Safer Communities.*

> **Experimental Prototype Disclaimer:** SafeLink AI is an experimental hardware, IoT, AI, and web engineering prototype. It is **not** a certified automotive, medical, or emergency-dispatch system and does **not** automatically contact public emergency services. All data streams explicitly distinguish `LIVE DATA`, `TEST DATA`, `SIMULATED DATA`, and `OFFLINE` status.

---

## Table of Contents

1. [Project Introduction](#project-introduction)
2. [Problem Statement](#problem-statement)
3. [Proposed Solution](#proposed-solution)
4. [Key Features](#key-features)
5. [System Architecture](#system-architecture)
6. [Hardware Components](#hardware-components)
7. [Software Stack](#software-stack)
8. [Repository Structure](#repository-structure)
9. [Implementation Progress](#implementation-progress)
10. [Setup Instructions](#setup-instructions)
11. [Firmware Upload Instructions](#firmware-upload-instructions)
12. [Backend Setup](#backend-setup)
13. [Frontend Setup](#frontend-setup)
14. [Firebase Setup](#firebase-setup)
15. [API Documentation](#api-documentation)
16. [Testing Instructions](#testing-instructions)
17. [Deployment Instructions](#deployment-instructions)
18. [Project Limitations](#project-limitations)
19. [Future Improvements](#future-improvements)
20. [Team Information](#team-information)
21. [License](#license)

---

## Project Introduction

SafeLink AI combines embedded motion sensing, GPS localization, long-range LoRa wireless telemetry, AI-assisted IMU anomaly classification, a FastAPI ingestion backend, Firebase Realtime Database, and an interactive 3D React/Three.js command platform to detect potential impact or rollover events on a four-wheel prototype rover and surface verified telemetry to operators.

## Problem Statement

Delayed accident reporting and dead-zone cellular coverage dramatically increase emergency response times, especially on rural highways and secondary roads. Conventional crash alert systems either rely entirely on cellular networks or lack transparent sensor verification and operator-facing spatial telemetry.

## Proposed Solution

SafeLink AI implements a two-tier communication pipeline:
1. **In-Vehicle Accident Node (ESP32 + MPU6050 + NEO-6M + RA-02 LoRa):** Continuously monitors 6-axis acceleration and angular velocity, acquires NMEA GPS coordinates, provides a manual SOS/test push button and audible buzzer, and immediately halts the 4-motor drivetrain via an L298N driver while transmitting a CRC-verified LoRa alert packet.
2. **LoRa-to-Cloud Gateway (ESP32 + RA-02 LoRa + Wi-Fi):** Receives 433 MHz LoRa frames, validates checksums, deduplicates packet IDs, appends hardware RSSI/SNR link metrics, and forwards authenticated JSON payloads to the FastAPI backend and Firebase Realtime Database.
3. **AI Motion Classifier & 3D Command Platform:** Evaluates IMU kinematics to reduce false positives (e.g., speed bumps vs. sharp impacts/rollovers) and visualizes real-time vehicle state, GPS position, hardware internals, and network health.

## Key Features

- **Honest Telemetry Provenance:** Strict distinction between `LIVE DATA`, `TEST DATA`, `SIMULATED DATA`, and `OFFLINE` (`DEVICE OFFLINE` / `NO VERIFIED EVENTS`).
- **Interactive 3D Rover & Cutaway:** Custom `.glb` exterior, cutaway interior electronics bay, exploded hardware view, and individual selectable modules rendered in React Three Fiber with WebGL fallback.
- **Authenticated LoRa + REST Pipeline:** Hardware packet IDs, CRC16 validation, replay/deduplication guards, `X-Device-Key` authentication, and rate limiting.
- **Live OpenStreetMap GPS Tracking:** Leaflet map rendering only validated GPS fixes with accuracy/satellite metadata.
- **AI-Assisted Motion Classification:** Separate scikit-learn inference pipeline with documented precision, recall, and F1 metrics.

## System Architecture

See [docs/architecture.md](docs/architecture.md) for full diagrams and data-flow specifications.

```
[MPU6050 + NEO-6M + Button] ──▶ [ESP32 Accident Node] ──(433 MHz LoRa RA-02)──▶ [ESP32 LoRa Gateway]
                                        │                                               │
                                   [L298N + Buzzer]                              (HTTPS + X-Device-Key)
                                                                                        ▼
[3D React Dashboard + Leaflet Map] ◀──(REST / Firebase RTDB)── [FastAPI Backend + AI Classifier]
```

## Hardware Components

| Component | Qty | Role |
|---|---|---|
| ESP32 DevKit V1 | 2 | MCU for Accident Node and LoRa Gateway |
| MPU6050 (GY-521) | 1 | 6-axis accelerometer + gyroscope for motion/impact sensing |
| NEO-6M GPS Module | 1 | NMEA satellite positioning |
| RA-02 LoRa (SX1278 433 MHz) | 2 | Long-range wireless node-to-gateway link (antenna required) |
| L298N Dual H-Bridge | 1 | Motor driver for 4 DC motors |
| DC Geared Motors + Wheels | 4 | 4-wheel rover propulsion |
| Tactile Push Button | 1 | Manual SOS / controlled test trigger |
| Active/Passive Buzzer | 1 | Local audible alert feedback |

## Software Stack

- **Firmware:** Arduino C++ / PlatformIO (`TinyGPS++`, `LoRa`, `Adafruit MPU6050`)
- **Backend:** Python 3, FastAPI, Pydantic v2, Firebase Admin SDK, SlowAPI/rate limiting
- **AI/ML:** Python, NumPy, scikit-learn, joblib
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Three.js, React Three Fiber, Drei, GSAP, Framer Motion, Leaflet, Recharts
- **Database & Hosting:** Firebase Realtime Database, Render (Backend), Vercel (Frontend)

## Repository Structure

```text
SafeLink-AI/
├── hardware/
│   ├── circuit-diagrams/
│   ├── pin-mapping/
│   ├── bill-of-materials/
│   └── module-tests/
├── firmware/
│   ├── accident-node/
│   ├── lora-gateway/
│   ├── lora-relay/
│   └── common/
├── backend/
│   ├── app/
│   │   ├── api/v1/
│   │   ├── core/
│   │   ├── models/
│   │   ├── services/
│   │   └── main.py
│   └── tests/
├── dashboard/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── three/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── layouts/
│   │   ├── styles/
│   │   └── types/
│   └── public/assets/
├── ai-model/
│   ├── data/
│   ├── training/
│   ├── evaluation/
│   ├── inference/
│   └── tests/
├── communication/
├── docs/
├── tests/integration/
├── demo/
├── .env.example
├── .gitignore
├── LICENSE
└── README.md
```

## Implementation Progress

- [x] **Phase 1:** Repository and project foundation
- [x] **Phase 2:** Hardware architecture and individual module testing (bench-test sketches & schematics complete; physical bench run pending hardware attachment)
- [x] **Phase 3:** ESP32 firmware and LoRa communication (accident-node, lora-gateway, optional lora-relay implemented; PlatformIO flash pending hardware)
- [x] **Phase 4:** FastAPI backend and Firebase integration (`database.rules.json`, Firebase Admin SDK adapter + local test store verified)
- [x] **Phase 5:** Premium 3D website, `.glb` assets, and dashboard (10 `.glb` models, `.webp` renders, 7 routes, Vitest + Vite production build verified)
- [x] **Phase 6:** AI-assisted event classification and testing (trained on synthetic kinematic benchmark; real crash field dataset pending)
- [x] **Phase 7:** Complete system integration (`tests/integration` & `demo/simulate_bench_gateway.py` verified)
- [x] **Phase 8:** Production deployment configuration and documentation (`vercel.json`, `render.yaml`, `docs/`; live cloud URLs pending user credentials)

## Setup Instructions

1. Copy `.env.example` to `.env` and fill in your API keys and Firebase configuration.
2. Follow the module-specific setup guides below for Firmware, Backend, AI Model, and Frontend.

## Firmware Upload Instructions

Detailed PlatformIO / Arduino IDE instructions and GPIO tables are in [hardware/pin-mapping/esp32-pin-mapping.md](hardware/pin-mapping/esp32-pin-mapping.md) and [firmware/accident-node/README.md](firmware/accident-node/README.md).

## Backend Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Frontend Setup

```bash
cd dashboard
npm install
npm run dev
```

## Firebase Setup

1. Create a Firebase project and enable **Realtime Database** and **Authentication**.
2. Deploy `database.rules.json` via Firebase Console or CLI (`firebase deploy --only database`).
3. Generate a Firebase Admin SDK service account JSON for the FastAPI backend (never commit it or expose it to the frontend).

## API Documentation

Interactive Swagger/OpenAPI docs are served at `http://localhost:8000/docs` when running the backend, and documented in [docs/api-reference.md](docs/api-reference.md).

## Testing Instructions

- **Backend:** `cd backend && pytest`
- **AI Model:** `cd ai-model && pytest`
- **Frontend:** `cd dashboard && npm test`
- **Integration:** `pytest tests/integration`

## Deployment Instructions

See [docs/deployment-report.md](docs/deployment-report.md), `render.yaml`, and `vercel.json`.

## Project Limitations

- Experimental prototype; not certified for life-safety or automated emergency dispatch.
- Requires physical ESP32/MPU6050/NEO-6M/RA-02 hardware and 433 MHz antennas for live field telemetry.
- AI classifier is trained on a documented kinematic benchmark dataset until field collision logs are collected.

## Future Improvements

- Multi-hop LoRa relay activation (`firmware/lora-relay/`).
- Real field IMU dataset collection and model fine-tuning.
- Hardware battery voltage divider telemetry on an ADC pin.

## Team Information

SafeLink AI Engineering Team — Embedded Systems, IoT Communications, AI/ML, and Full-Stack 3D Web Engineering.

## License

MIT License — see [LICENSE](LICENSE).
