# SafeLink AI — API Reference (`/api/v1`)

Interactive OpenAPI/Swagger documentation is served at `/docs` on the running FastAPI server.

## Authentication Headers
- **Device Ingestion (`POST /telemetry`, `POST /events`):** Requires `X-Device-Key: <SAFELINK_DEVICE_API_KEY>`.
- **Operator Actions (`POST /events/test`, `POST /events/{id}/acknowledge`):** Requires `X-Operator-Key: <SAFELINK_OPERATOR_API_KEY>` when `SAFELINK_REQUIRE_OPERATOR_AUTH=true`.

## Endpoints Summary

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/health` | Public | Backend health, storage mode, Firebase status, AI status, uptime |
| `GET` | `/api/v1/devices` | Public | List known devices with live/offline TTL status |
| `GET` | `/api/v1/devices/{device_id}` | Public | Get single device telemetry & hardware flags |
| `POST` | `/api/v1/telemetry` | `X-Device-Key` | Ingest periodic heartbeat/sensor telemetry (deduplicated) |
| `POST` | `/api/v1/events` | `X-Device-Key` | Ingest accident/rollover/manual alert with AI advisory scoring |
| `POST` | `/api/v1/events/test` | `X-Operator-Key` | Create explicitly labeled `TEST` event for pipeline verification |
| `GET` | `/api/v1/events` | Public | List events (optional `?data_origin=` & `?device_id=` filters) |
| `GET` | `/api/v1/events/{event_id}` | Public | Retrieve single event details |
| `POST` | `/api/v1/events/{event_id}/acknowledge` | `X-Operator-Key` | Acknowledge an alert with operator ID & notes |
| `GET` | `/api/v1/gateway/status` | Public | List LoRa gateway status, packet counts, and real RSSI/SNR |
| `GET` | `/api/v1/network/status` | Public | Node-to-gateway-to-cloud link summary |
| `GET` | `/api/v1/logs` | Public | Recent structured ingestion/system logs |
| `POST` | `/api/v1/ai/classify` | Public | Run standalone AI IMU anomaly advisory classifier |
