import sys
from pathlib import Path

from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings
from app.core.security import rate_limiter
from app.main import _storage, app


def test_full_gateway_to_dashboard_pipeline():
    _storage.reset_local()
    rate_limiter.reset()
    client = TestClient(app)
    headers = {"X-Device-Key": get_settings().allowed_device_keys[0]}

    # 1. Gateway forwards telemetry from rover
    tel = client.post(
        "/api/v1/telemetry",
        headers=headers,
        json={
            "device_id": "SL-INT-NODE",
            "gateway_id": "SL-INT-GW",
            "msg_id": 1001,
            "data_origin": "TEST",
            "acceleration": {"x": 0.01, "y": 0.02, "z": 0.99},
            "gyroscope": {"x": 0.0, "y": 0.0, "z": 0.0},
            "gps": {"valid": True, "latitude": 13.0827, "longitude": 80.2707, "satellites": 8},
            "lora": {"rssi_dbm": -71, "snr_db": 9.0, "frequency_mhz": 433.0},
            "hardware_status": {"mpu6050": "CONNECTED", "neo6m": "FIX_ACQUIRED", "ra02": "CONNECTED"},
        },
    )
    assert tel.status_code == 200

    # 2. Gateway forwards impact event
    evt = client.post(
        "/api/v1/events",
        headers=headers,
        json={
            "device_id": "SL-INT-NODE",
            "gateway_id": "SL-INT-GW",
            "msg_id": 1002,
            "data_origin": "TEST",
            "event_type": "IMPACT_ALERT",
            "acceleration": {"x": 4.1, "y": 1.2, "z": 0.45},
            "gyroscope": {"x": 195.0, "y": 40.0, "z": -15.0},
            "gps": {"valid": True, "latitude": 13.0827, "longitude": 80.2707, "satellites": 8},
            "lora": {"rssi_dbm": -73, "snr_db": 8.4, "frequency_mhz": 433.0},
            "notes": "Integration impact test",
        },
    )
    assert evt.status_code == 200
    evt_data = evt.json()["event"]
    assert evt_data["ai_assessment"]["classification"] == "ANOMALOUS_IMPACT_OR_ROLLOVER"

    # 3. Network & Gateway statuses reflect real observed packets
    net = client.get("/api/v1/network/status").json()
    assert net["node_status"] == "ONLINE"
    assert net["gateway_status"] == "ONLINE"
    assert net["total_packets_observed"] == 2
    assert net["last_rssi_dbm"] == -73

    # 4. Operator acknowledges event
    ack = client.post(
        f"/api/v1/events/{evt_data['event_id']}/acknowledge",
        json={"acknowledged_by": "IntegrationTester"},
    )
    assert ack.status_code == 200
    assert ack.json()["verification_status"] == "ACKNOWLEDGED"

    # 5. GPS trail contains recorded valid coordinates
    trail = client.get("/api/v1/gps/trail").json()
    assert "SL-INT-NODE" in trail
    assert len(trail["SL-INT-NODE"]) == 2
    assert trail["SL-INT-NODE"][0]["latitude"] == 13.0827
