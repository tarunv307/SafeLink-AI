from datetime import datetime, timedelta, timezone
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings
from app.core.security import rate_limiter
from app.main import _storage, app


@pytest.fixture(autouse=True)
def reset_state():
    _storage.reset_local()
    rate_limiter.reset()
    yield


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def device_headers():
    key = get_settings().allowed_device_keys[0]
    return {"X-Device-Key": key}


def test_health_endpoint(client: TestClient):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["storage_mode"] == "local"
    assert body["firebase_connected"] is False


def test_empty_offline_states(client: TestClient):
    assert client.get("/api/v1/devices").json() == []
    assert client.get("/api/v1/events").json() == []
    assert client.get("/api/v1/gateway/status").json() == []
    net = client.get("/api/v1/network/status").json()
    assert net["node_status"] == "OFFLINE"
    assert net["gateway_status"] == "OFFLINE"
    assert net["total_packets_observed"] == 0
    assert net["last_rssi_dbm"] is None


def test_telemetry_requires_valid_device_key(client: TestClient):
    payload = {
        "device_id": "SL-NODE-01",
        "msg_id": 1,
        "acceleration": {"x": 0.0, "y": 0.0, "z": 1.0},
        "gyroscope": {"x": 0.0, "y": 0.0, "z": 0.0},
    }
    res_missing = client.post("/api/v1/telemetry", json=payload)
    assert res_missing.status_code == 401

    res_wrong = client.post("/api/v1/telemetry", json=payload, headers={"X-Device-Key": "wrong"})
    assert res_wrong.status_code == 403


def test_telemetry_ingestion_without_fake_battery(client: TestClient, device_headers: dict):
    payload = {
        "device_id": "SL-NODE-01",
        "gateway_id": "SL-GW-01",
        "msg_id": 10,
        "data_origin": "LIVE",
        "acceleration": {"x": 0.05, "y": -0.02, "z": 0.99},
        "gyroscope": {"x": 0.5, "y": -0.3, "z": 0.1},
        "gps": {"valid": False},
        "lora": {"rssi_dbm": -74, "snr_db": 8.5, "frequency_mhz": 433.0},
    }
    res = client.post("/api/v1/telemetry", json=payload, headers=device_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["deduplicated"] is False
    assert body["device"]["status"] == "ONLINE"
    assert body["device"]["battery"] is None

    dev_res = client.get("/api/v1/devices/SL-NODE-01")
    assert dev_res.status_code == 200
    assert dev_res.json()["lora"]["rssi_dbm"] == -74


def test_event_creation_and_duplicate_prevention(client: TestClient, device_headers: dict):
    payload = {
        "device_id": "SL-NODE-01",
        "gateway_id": "SL-GW-01",
        "msg_id": 42,
        "data_origin": "LIVE",
        "event_type": "IMPACT_ALERT",
        "acceleration": {"x": 3.4, "y": -1.2, "z": 0.5},
        "gyroscope": {"x": 180.0, "y": 40.0, "z": -25.0},
        "gps": {"valid": True, "latitude": 12.9716, "longitude": 77.5946, "satellites": 7},
        "lora": {"rssi_dbm": -82, "snr_db": 6.2},
    }
    first = client.post("/api/v1/events", json=payload, headers=device_headers)
    assert first.status_code == 200
    first_body = first.json()
    assert first_body["deduplicated"] is False
    event_id = first_body["event"]["event_id"]

    # Duplicate packet from retry or relay must return same event_id with deduplicated=True
    second = client.post("/api/v1/events", json=payload, headers=device_headers)
    assert second.status_code == 200
    second_body = second.json()
    assert second_body["deduplicated"] is True
    assert second_body["event"]["event_id"] == event_id

    events_list = client.get("/api/v1/events").json()
    assert len(events_list) == 1
    assert events_list[0]["ai_assessment"]["advisory_only"] is True


def test_validation_rejects_future_timestamp_and_incomplete_gps(client: TestClient, device_headers: dict):
    future_ts = (datetime.now(timezone.utc) + timedelta(minutes=20)).isoformat()
    bad_ts_payload = {
        "device_id": "SL-NODE-01",
        "msg_id": 99,
        "timestamp": future_ts,
        "acceleration": {"x": 0.0, "y": 0.0, "z": 1.0},
        "gyroscope": {"x": 0.0, "y": 0.0, "z": 0.0},
    }
    assert client.post("/api/v1/telemetry", json=bad_ts_payload, headers=device_headers).status_code == 422

    bad_gps_payload = {
        "device_id": "SL-NODE-01",
        "msg_id": 100,
        "acceleration": {"x": 0.0, "y": 0.0, "z": 1.0},
        "gyroscope": {"x": 0.0, "y": 0.0, "z": 0.0},
        "gps": {"valid": True},
    }
    assert client.post("/api/v1/telemetry", json=bad_gps_payload, headers=device_headers).status_code == 422


def test_test_event_and_acknowledge_flow(client: TestClient):
    res = client.post(
        "/api/v1/events/test",
        json={"device_id": "SL-TEST-01", "notes": "Bench verification"},
    )
    assert res.status_code == 200
    evt = res.json()
    assert evt["data_origin"] == "TEST"
    assert evt["verification_status"] == "TEST_EVENT"

    ack_res = client.post(
        f"/api/v1/events/{evt['event_id']}/acknowledge",
        json={"acknowledged_by": "Operator-1", "notes": "Confirmed test alert"},
    )
    assert ack_res.status_code == 200
    ack_evt = ack_res.json()
    assert ack_evt["verification_status"] == "ACKNOWLEDGED"
    assert ack_evt["acknowledged_by"] == "Operator-1"


def test_operator_auth_protects_sensitive_endpoints(client: TestClient, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "safelink_require_operator_auth", True)

    # Health check stays public for deployment monitors
    assert client.get("/api/v1/health").status_code == 200

    protected_paths = [
        "/api/v1/devices",
        "/api/v1/events",
        "/api/v1/gateway/status",
        "/api/v1/network/status",
        "/api/v1/logs",
        "/api/v1/gps/trail",
    ]
    for path in protected_paths:
        assert client.get(path).status_code == 401
        assert client.get(path, headers={"X-Operator-Key": "wrong"}).status_code == 403
        assert (
            client.get(path, headers={"X-Operator-Key": settings.safelink_operator_api_key}).status_code
            == 200
        )


def test_production_rejects_default_placeholder_secrets(monkeypatch):
    from app.core.config import Settings

    s = Settings(safelink_env="production")
    with pytest.raises(RuntimeError):
        s.validate_production_secrets()


def test_incident_schema_fields_and_resolve_workflow(client: TestClient, device_headers: dict):
    payload = {
        "device_id": "SL-NODE-99",
        "gateway_id": "SL-GW-01",
        "msg_id": 501,
        "data_origin": "LIVE",
        "event_type": "IMPACT_ALERT",
        "acceleration": {"x": 3.8, "y": 0.4, "z": 0.5},
        "gyroscope": {"x": 160.0, "y": 30.0, "z": 20.0},
        "gps": {
            "valid": True,
            "latitude": 12.9716,
            "longitude": 77.5946,
            "accuracy_m": 4.2,
            "heading_deg": 90.0,
        },
    }
    res = client.post("/api/v1/events", json=payload, headers=device_headers)
    assert res.status_code == 200
    evt = res.json()["event"]
    assert evt["source"] == "LIVE"
    assert evt["incident_status"] == "OPEN"
    assert evt["gps_accuracy_m"] == 4.2
    assert evt["is_stale"] is False

    resolved = client.post(
        f"/api/v1/events/{evt['event_id']}/resolve",
        json={"resolved_by": "Operator-1", "notes": "Cleared"},
    )
    assert resolved.status_code == 200
    assert resolved.json()["incident_status"] == "RESOLVED"
    assert resolved.json()["resolved_by"] == "Operator-1"
