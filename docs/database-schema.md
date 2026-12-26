# SafeLink AI — Firebase Realtime Database Schema

Security rules are defined in [database.rules.json](../database.rules.json). Public writes are completely disabled (`.write: false`); the FastAPI backend writes using the Firebase Admin SDK.

```json
{
  "devices": {
    "SL-NODE-01": {
      "device_id": "SL-NODE-01",
      "status": "ONLINE",
      "data_origin": "LIVE",
      "last_seen": "2026-12-26T04:30:00+00:00",
      "gateway_id": "SL-GW-01",
      "gps": { "valid": true, "latitude": 12.9716, "longitude": 77.5946, "satellites": 7 },
      "acceleration": { "x": 0.02, "y": -0.01, "z": 0.99 },
      "gyroscope": { "x": 0.4, "y": -0.2, "z": 0.1 },
      "lora": { "rssi_dbm": -74, "snr_db": 8.5, "frequency_mhz": 433.0 },
      "battery": null,
      "hardware": { "mpu6050": "CONNECTED", "neo6m": "FIX_ACQUIRED", "ra02": "CONNECTED" }
    }
  },
  "telemetry": {
    "SL-NODE-01": { "msg_id": 10, "timestamp": "2026-12-26T04:30:00+00:00" }
  },
  "events": {
    "EVT-A1B2C3D4E5": {
      "event_id": "EVT-A1B2C3D4E5",
      "device_id": "SL-NODE-01",
      "event_type": "IMPACT_ALERT",
      "data_origin": "LIVE",
      "verification_status": "UNVERIFIED",
      "timestamp": "2026-12-26T04:31:00+00:00",
      "gps": { "valid": true, "latitude": 12.9716, "longitude": 77.5946 },
      "ai_assessment": { "classification": "ANOMALOUS_IMPACT_OR_ROLLOVER", "advisory_only": true }
    }
  },
  "gateways": {
    "SL-GW-01": {
      "gateway_id": "SL-GW-01",
      "status": "ONLINE",
      "last_seen": "2026-12-26T04:31:00+00:00",
      "packets_received": 12,
      "events_forwarded": 1,
      "duplicates_dropped": 1,
      "last_rssi_dbm": -74,
      "last_snr_db": 8.5
    }
  }
}
```
