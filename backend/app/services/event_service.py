import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.core.config import Settings
from app.models.schemas import (
    AcknowledgeIn,
    DataOrigin,
    DeviceOut,
    EventIn,
    EventOut,
    GatewayStatusOut,
    IncidentStatus,
    NetworkStatusOut,
    ResolveIn,
    TelemetryIn,
    TestEventCreateIn,
    VerificationStatus,
)
from app.services.ai_service import BackendAIService
from app.services.firebase_service import StorageBackend

logger = logging.getLogger("safelink.events")


def _parse_iso(ts_str: Optional[str]) -> Optional[datetime]:
    if not ts_str:
        return None
    dt = datetime.fromisoformat(ts_str)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def _is_online(last_seen: Optional[datetime], ttl_seconds: int) -> bool:
    if last_seen is None:
        return False
    age = (datetime.now(timezone.utc) - last_seen).total_seconds()
    return age <= ttl_seconds


def _is_stale_event(ts: Optional[datetime], max_age_seconds: int = 600) -> bool:
    if ts is None:
        return True
    return (datetime.now(timezone.utc) - ts).total_seconds() > max_age_seconds


def _to_event_out(raw: Dict[str, Any]) -> EventOut:
    copied = dict(raw)
    origin_val = copied.get("data_origin", DataOrigin.OFFLINE.value)
    copied.setdefault("source", origin_val)
    copied.setdefault("incident_status", IncidentStatus.OPEN.value)
    gps_raw = copied.get("gps") or {}
    if gps_raw.get("valid"):
        copied.setdefault("latitude", gps_raw.get("latitude"))
        copied.setdefault("longitude", gps_raw.get("longitude"))
        copied.setdefault("gps_accuracy_m", gps_raw.get("accuracy_m"))
    else:
        copied["latitude"] = None
        copied["longitude"] = None
        copied["gps_accuracy_m"] = None
    ts_dt = _parse_iso(copied.get("timestamp"))
    copied["is_stale"] = _is_stale_event(ts_dt)
    return EventOut(**copied)


class SafeLinkService:
    """Core domain service handling telemetry, events, deduplication, and status."""

    def __init__(
        self,
        storage: StorageBackend,
        ai_service: BackendAIService,
        settings: Settings,
    ) -> None:
        self.storage = storage
        self.ai_service = ai_service
        self.settings = settings
        self.revision = 0

    def _bump_revision(self) -> None:
        self.revision += 1

    def _log(self, level: str, category: str, message: str, meta: Optional[Dict[str, Any]] = None) -> None:
        entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": level,
            "category": category,
            "message": message,
            "meta": meta or {},
        }
        self.storage.append_log(entry)

    def _update_gateway(
        self,
        gateway_id: str,
        now_iso: str,
        rssi_dbm: Optional[int],
        snr_db: Optional[float],
        is_event: bool = False,
        is_duplicate: bool = False,
    ) -> None:
        existing = self.storage.get_item("gateways", gateway_id) or {
            "gateway_id": gateway_id,
            "packets_received": 0,
            "events_forwarded": 0,
            "duplicates_dropped": 0,
        }
        existing["last_seen"] = now_iso
        existing["status"] = "ONLINE"
        if is_duplicate:
            existing["duplicates_dropped"] = int(existing.get("duplicates_dropped", 0)) + 1
        else:
            existing["packets_received"] = int(existing.get("packets_received", 0)) + 1
            if is_event:
                existing["events_forwarded"] = int(existing.get("events_forwarded", 0)) + 1
        if rssi_dbm is not None:
            existing["last_rssi_dbm"] = rssi_dbm
        if snr_db is not None:
            existing["last_snr_db"] = snr_db
        self.storage.set_item("gateways", gateway_id, existing)

    def ingest_telemetry(self, payload: TelemetryIn) -> Tuple[DeviceOut, bool]:
        dedup_key = f"tel__{payload.device_id}__{payload.msg_id}"
        now_iso = (payload.timestamp or datetime.now(timezone.utc)).isoformat()
        rssi = payload.lora.rssi_dbm if payload.lora else None
        snr = payload.lora.snr_db if payload.lora else None

        if self.storage.get_item("dedup", dedup_key):
            self._update_gateway(payload.gateway_id, now_iso, rssi, snr, is_duplicate=True)
            self._log("INFO", "DEDUP", f"Duplicate telemetry {payload.device_id} #{payload.msg_id} ignored.")
            dev = self.get_device(payload.device_id)
            assert dev is not None
            return dev, True

        self.storage.set_item("dedup", dedup_key, {"recorded_at": now_iso})
        self._update_gateway(payload.gateway_id, now_iso, rssi, snr, is_event=False)

        tel_record = {
            "device_id": payload.device_id,
            "gateway_id": payload.gateway_id,
            "msg_id": payload.msg_id,
            "timestamp": now_iso,
            "data_origin": payload.data_origin.value,
            "acceleration": payload.acceleration.model_dump(),
            "gyroscope": payload.gyroscope.model_dump(),
            "gps": payload.gps.model_dump(),
            "lora": payload.lora.model_dump() if payload.lora else None,
            "battery": payload.battery.model_dump() if payload.battery else None,
        }
        self.storage.set_item("telemetry", payload.device_id, tel_record)

        dev_record: Dict[str, Any] = {
            "device_id": payload.device_id,
            "status": "ONLINE",
            "data_origin": payload.data_origin.value,
            "last_seen": now_iso,
            "gateway_id": payload.gateway_id,
            "gps": payload.gps.model_dump(),
            "acceleration": payload.acceleration.model_dump(),
            "gyroscope": payload.gyroscope.model_dump(),
            "lora": payload.lora.model_dump() if payload.lora else None,
            "battery": payload.battery.model_dump() if payload.battery else None,
            "hardware": payload.hardware_status,
        }
        self.storage.set_item("devices", payload.device_id, dev_record)
        if payload.gps.valid and payload.gps.latitude is not None and payload.gps.longitude is not None:
            self._append_gps_trail(
                payload.device_id,
                payload.gps.latitude,
                payload.gps.longitude,
                now_iso,
                payload.data_origin.value,
            )
        self._bump_revision()
        self._log(
            "INFO",
            "TELEMETRY",
            f"Telemetry received from {payload.device_id} ({payload.data_origin.value})",
            {"msg_id": payload.msg_id, "gps_valid": payload.gps.valid},
        )
        return self._to_device_out(dev_record), False

    def ingest_event(self, payload: EventIn) -> Tuple[EventOut, bool]:
        dedup_key = f"evt__{payload.device_id}__{payload.msg_id}"
        now_iso = (payload.timestamp or datetime.now(timezone.utc)).isoformat()
        rssi = payload.lora.rssi_dbm if payload.lora else None
        snr = payload.lora.snr_db if payload.lora else None

        existing_dedup = self.storage.get_item("dedup", dedup_key)
        if existing_dedup and existing_dedup.get("event_id"):
            self._update_gateway(payload.gateway_id, now_iso, rssi, snr, is_event=True, is_duplicate=True)
            existing_evt = self.get_event(existing_dedup["event_id"])
            if existing_evt:
                self._log("INFO", "DEDUP", f"Duplicate event {payload.device_id} #{payload.msg_id} deduplicated.")
                return existing_evt, True

        # Update device & latest telemetry snapshot too
        dev_record: Dict[str, Any] = {
            "device_id": payload.device_id,
            "status": "ONLINE",
            "data_origin": payload.data_origin.value,
            "last_seen": now_iso,
            "gateway_id": payload.gateway_id,
            "gps": payload.gps.model_dump(),
            "acceleration": payload.acceleration.model_dump(),
            "gyroscope": payload.gyroscope.model_dump(),
            "lora": payload.lora.model_dump() if payload.lora else None,
            "battery": payload.battery.model_dump() if payload.battery else None,
            "hardware": payload.hardware_status,
        }
        self.storage.set_item("devices", payload.device_id, dev_record)
        self._update_gateway(payload.gateway_id, now_iso, rssi, snr, is_event=True, is_duplicate=False)

        ai_result = self.ai_service.classify(payload.acceleration, payload.gyroscope)
        event_id = f"EVT-{uuid.uuid4().hex[:10].upper()}"
        verification = (
            VerificationStatus.TEST_EVENT
            if payload.data_origin in (DataOrigin.TEST, DataOrigin.SIMULATED)
            else VerificationStatus.UNVERIFIED
        )

        evt_record = {
            "event_id": event_id,
            "device_id": payload.device_id,
            "gateway_id": payload.gateway_id,
            "msg_id": payload.msg_id,
            "event_type": payload.event_type.value,
            "data_origin": payload.data_origin.value,
            "source": payload.data_origin.value,
            "verification_status": verification.value,
            "incident_status": IncidentStatus.OPEN.value,
            "timestamp": now_iso,
            "latitude": payload.gps.latitude if payload.gps.valid else None,
            "longitude": payload.gps.longitude if payload.gps.valid else None,
            "gps_accuracy_m": payload.gps.accuracy_m if payload.gps.valid else None,
            "acceleration": payload.acceleration.model_dump(),
            "gyroscope": payload.gyroscope.model_dump(),
            "gps": payload.gps.model_dump(),
            "lora": payload.lora.model_dump() if payload.lora else None,
            "ai_assessment": ai_result.model_dump(),
            "communication_status": "DELIVERED_VIA_LORA_GATEWAY" if payload.lora else "DIRECT_API_INGEST",
            "notes": payload.notes,
            "acknowledged_by": None,
            "acknowledged_at": None,
            "resolved_by": None,
            "resolved_at": None,
        }
        self.storage.set_item("events", event_id, evt_record)
        self.storage.set_item("dedup", dedup_key, {"recorded_at": now_iso, "event_id": event_id})
        if payload.gps.valid and payload.gps.latitude is not None and payload.gps.longitude is not None:
            self._append_gps_trail(
                payload.device_id,
                payload.gps.latitude,
                payload.gps.longitude,
                now_iso,
                payload.data_origin.value,
            )
        self._bump_revision()

        self._log(
            "WARNING" if payload.data_origin == DataOrigin.LIVE else "INFO",
            "EVENT",
            f"Event {event_id} ({payload.event_type.value}) [{payload.data_origin.value}]",
            {"device_id": payload.device_id, "ai": ai_result.classification},
        )
        return _to_event_out(evt_record), False

    def create_test_event(self, payload: TestEventCreateIn) -> EventOut:
        has_coords = payload.latitude is not None and payload.longitude is not None
        msg_id = int(datetime.now(timezone.utc).timestamp() * 1000) % 2_000_000_000
        event_in = EventIn(
            device_id=payload.device_id,
            gateway_id="SL-TEST-GW",
            msg_id=msg_id,
            data_origin=DataOrigin.TEST,
            event_type=payload.event_type,
            acceleration={"x": 2.95, "y": -0.45, "z": 0.42},
            gyroscope={"x": 145.0, "y": 82.0, "z": 35.0},
            gps={
                "valid": has_coords,
                "latitude": payload.latitude,
                "longitude": payload.longitude,
            },
            notes=payload.notes,
            hardware_status={"test_mode": True},
        )
        evt, _ = self.ingest_event(event_in)
        return evt

    def _to_device_out(self, raw: Dict[str, Any]) -> DeviceOut:
        last_seen = _parse_iso(raw.get("last_seen"))
        online = _is_online(last_seen, self.settings.safelink_device_offline_ttl_seconds)
        data_origin = DataOrigin(raw.get("data_origin", DataOrigin.OFFLINE.value))
        if not online and data_origin == DataOrigin.LIVE:
            status_str = "OFFLINE"
        elif online:
            status_str = "ONLINE"
        else:
            status_str = "OFFLINE"
        copied = dict(raw)
        copied["status"] = status_str
        return DeviceOut(**copied)

    def list_devices(self) -> List[DeviceOut]:
        items = self.storage.get_collection("devices").values()
        devices = [self._to_device_out(item) for item in items]
        devices.sort(key=lambda d: d.last_seen or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
        return devices

    def get_device(self, device_id: str) -> Optional[DeviceOut]:
        raw = self.storage.get_item("devices", device_id)
        return self._to_device_out(raw) if raw else None

    def list_events(
        self,
        data_origin: Optional[DataOrigin] = None,
        device_id: Optional[str] = None,
    ) -> List[EventOut]:
        raw_events = self.storage.get_collection("events").values()
        results: List[EventOut] = []
        for item in raw_events:
            if data_origin and item.get("data_origin") != data_origin.value:
                continue
            if device_id and item.get("device_id") != device_id:
                continue
            results.append(_to_event_out(item))
        results.sort(key=lambda e: e.timestamp, reverse=True)
        return results

    def get_event(self, event_id: str) -> Optional[EventOut]:
        raw = self.storage.get_item("events", event_id)
        return _to_event_out(raw) if raw else None

    def acknowledge_event(self, event_id: str, ack: AcknowledgeIn) -> Optional[EventOut]:
        raw = self.storage.get_item("events", event_id)
        if not raw:
            return None
        now_iso = datetime.now(timezone.utc).isoformat()
        updates: Dict[str, Any] = {
            "verification_status": VerificationStatus.ACKNOWLEDGED.value,
            "incident_status": IncidentStatus.ACKNOWLEDGED.value,
            "acknowledged_by": ack.acknowledged_by,
            "acknowledged_at": now_iso,
        }
        if ack.notes:
            existing_notes = raw.get("notes")
            updates["notes"] = f"{existing_notes} | Ack: {ack.notes}" if existing_notes else ack.notes
        self.storage.update_item("events", event_id, updates)
        raw.update(updates)
        self._bump_revision()
        self._log("INFO", "ACK", f"Event {event_id} acknowledged by {ack.acknowledged_by}")
        return _to_event_out(raw)

    def resolve_event(self, event_id: str, res: ResolveIn) -> Optional[EventOut]:
        raw = self.storage.get_item("events", event_id)
        if not raw:
            return None
        now_iso = datetime.now(timezone.utc).isoformat()
        updates: Dict[str, Any] = {
            "incident_status": IncidentStatus.RESOLVED.value,
            "resolved_by": res.resolved_by,
            "resolved_at": now_iso,
        }
        if res.notes:
            existing_notes = raw.get("notes")
            updates["notes"] = f"{existing_notes} | Resolved: {res.notes}" if existing_notes else res.notes
        self.storage.update_item("events", event_id, updates)
        raw.update(updates)
        self._bump_revision()
        self._log("INFO", "RESOLVE", f"Event {event_id} resolved by {res.resolved_by}")
        return _to_event_out(raw)

    def get_gateway_status(self) -> List[GatewayStatusOut]:
        raw_gws = self.storage.get_collection("gateways").values()
        out: List[GatewayStatusOut] = []
        for gw in raw_gws:
            last_seen = _parse_iso(gw.get("last_seen"))
            online = _is_online(last_seen, self.settings.safelink_gateway_offline_ttl_seconds)
            copied = dict(gw)
            copied["status"] = "ONLINE" if online else "OFFLINE"
            out.append(GatewayStatusOut(**copied))
        out.sort(key=lambda g: g.last_seen or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
        return out

    def get_network_status(self) -> NetworkStatusOut:
        devices = self.list_devices()
        gateways = self.get_gateway_status()

        node_online = any(d.status == "ONLINE" for d in devices)
        gw_online = any(g.status == "ONLINE" for g in gateways)
        total_packets = sum(g.packets_received for g in gateways)
        total_dups = sum(g.duplicates_dropped for g in gateways)

        latest_dev = devices[0] if devices else None
        latest_gw = gateways[0] if gateways else None

        return NetworkStatusOut(
            node_status="ONLINE" if node_online else "OFFLINE",
            gateway_status="ONLINE" if gw_online else "OFFLINE",
            backend_status="ONLINE",
            database_status="FIREBASE_CONNECTED" if self.storage.firebase_connected else "LOCAL_STORE",
            last_packet_at=latest_dev.last_seen if latest_dev else None,
            last_packet_device_id=latest_dev.device_id if latest_dev else None,
            last_rssi_dbm=latest_gw.last_rssi_dbm if latest_gw else None,
            last_snr_db=latest_gw.last_snr_db if latest_gw else None,
            total_packets_observed=total_packets,
            duplicates_prevented=total_dups,
        )

    def _append_gps_trail(
        self,
        device_id: str,
        latitude: float,
        longitude: float,
        timestamp: str,
        data_origin: str,
    ) -> None:
        existing = self.storage.get_item("gps_trail", device_id) or {"points": []}
        pts: List[Dict[str, Any]] = list(existing.get("points", []))
        pts.append(
            {
                "latitude": latitude,
                "longitude": longitude,
                "timestamp": timestamp,
                "data_origin": data_origin,
            }
        )
        if len(pts) > 30:
            pts = pts[-30:]
        self.storage.set_item("gps_trail", device_id, {"points": pts})

    def get_gps_trails(self, data_origin: Optional[DataOrigin] = None) -> Dict[str, List[Dict[str, Any]]]:
        raw = self.storage.get_collection("gps_trail")
        out: Dict[str, List[Dict[str, Any]]] = {}
        for dev_id, val in raw.items():
            if not isinstance(val, dict):
                continue
            pts = list(val.get("points", []))
            if data_origin is not None:
                pts = [p for p in pts if p.get("data_origin") == data_origin.value]
            if pts:
                out[dev_id] = pts
        return out

    def get_logs(self, limit: int = 50) -> List[Dict[str, Any]]:
        return self.storage.get_logs(limit=limit)
