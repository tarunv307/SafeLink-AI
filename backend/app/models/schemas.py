from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, model_validator


class DataOrigin(str, Enum):
    LIVE = "LIVE"
    TEST = "TEST"
    SIMULATED = "SIMULATED"
    OFFLINE = "OFFLINE"


class VerificationStatus(str, Enum):
    UNVERIFIED = "UNVERIFIED"
    TEST_EVENT = "TEST_EVENT"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    DISMISSED = "DISMISSED"


class EventType(str, Enum):
    HEARTBEAT = "HEARTBEAT"
    IMPACT_ALERT = "IMPACT_ALERT"
    ROLLOVER_ALERT = "ROLLOVER_ALERT"
    MANUAL_TEST = "MANUAL_TEST"


class Vector3(BaseModel):
    x: float = Field(..., ge=-5000.0, le=5000.0)
    y: float = Field(..., ge=-5000.0, le=5000.0)
    z: float = Field(..., ge=-5000.0, le=5000.0)


class IncidentStatus(str, Enum):
    OPEN = "OPEN"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    RESOLVED = "RESOLVED"
    DISMISSED = "DISMISSED"


class GpsFix(BaseModel):
    valid: bool = False
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    accuracy_m: Optional[float] = Field(default=None, ge=0.0, le=10000.0)
    heading_deg: Optional[float] = Field(default=None, ge=0.0, le=360.0)
    satellites: Optional[int] = Field(default=None, ge=0, le=64)
    hdop: Optional[float] = Field(default=None, ge=0.0, le=99.9)

    @model_validator(mode="after")
    def validate_fix(self) -> "GpsFix":
        if self.valid and (self.latitude is None or self.longitude is None):
            raise ValueError("latitude and longitude are required when gps.valid is true")
        return self


class LoraSignal(BaseModel):
    rssi_dbm: Optional[int] = Field(default=None, ge=-160, le=20)
    snr_db: Optional[float] = Field(default=None, ge=-30.0, le=30.0)
    frequency_mhz: float = Field(default=433.0, ge=137.0, le=1020.0)


class BatteryTelemetry(BaseModel):
    voltage_v: Optional[float] = Field(default=None, ge=0.0, le=30.0)
    percentage: Optional[float] = Field(default=None, ge=0.0, le=100.0)


def validate_timestamp_bounds(ts: Optional[datetime]) -> datetime:
    now = datetime.now(timezone.utc)
    if ts is None:
        return now
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    if ts > now + timedelta(minutes=5):
        raise ValueError("timestamp cannot be more than 5 minutes in the future")
    if ts < now - timedelta(days=30):
        raise ValueError("timestamp cannot be older than 30 days")
    return ts


class TelemetryIn(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=32, pattern=r"^[A-Za-z0-9_-]+$")
    gateway_id: str = Field(default="SL-GW-01", min_length=2, max_length=32, pattern=r"^[A-Za-z0-9_-]+$")
    msg_id: int = Field(..., ge=1)
    uptime_ms: Optional[int] = Field(default=None, ge=0)
    timestamp: Optional[datetime] = None
    data_origin: DataOrigin = DataOrigin.LIVE
    hop_count: int = Field(default=0, ge=0, le=5)
    acceleration: Vector3
    gyroscope: Vector3
    gps: GpsFix = Field(default_factory=GpsFix)
    lora: Optional[LoraSignal] = None
    battery: Optional[BatteryTelemetry] = None
    hardware_status: Dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def check_timestamp(self) -> "TelemetryIn":
        self.timestamp = validate_timestamp_bounds(self.timestamp)
        return self


class EventIn(TelemetryIn):
    event_type: EventType = EventType.IMPACT_ALERT
    notes: Optional[str] = Field(default=None, max_length=500)


class TestEventCreateIn(BaseModel):
    device_id: str = Field(default="SL-TEST-NODE", min_length=2, max_length=32, pattern=r"^[A-Za-z0-9_-]+$")
    event_type: EventType = EventType.MANUAL_TEST
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    notes: str = Field(default="Controlled dashboard test event", max_length=500)


class AcknowledgeIn(BaseModel):
    acknowledged_by: str = Field(..., min_length=1, max_length=100)
    notes: Optional[str] = Field(default=None, max_length=500)


class ResolveIn(BaseModel):
    resolved_by: str = Field(..., min_length=1, max_length=100)
    notes: Optional[str] = Field(default=None, max_length=500)


class AIClassificationResult(BaseModel):
    classification: str
    confidence: Optional[float] = None
    advisory_only: bool = True
    model_status: str
    features: Dict[str, float] = Field(default_factory=dict)


class EventOut(BaseModel):
    event_id: str
    device_id: str
    gateway_id: str
    msg_id: int
    event_type: EventType
    data_origin: DataOrigin
    source: DataOrigin
    verification_status: VerificationStatus
    incident_status: IncidentStatus = IncidentStatus.OPEN
    timestamp: datetime
    is_stale: bool = False
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    gps_accuracy_m: Optional[float] = None
    acceleration: Vector3
    gyroscope: Vector3
    gps: GpsFix
    lora: Optional[LoraSignal] = None
    ai_assessment: Optional[AIClassificationResult] = None
    communication_status: str
    notes: Optional[str] = None
    acknowledged_by: Optional[str] = None
    acknowledged_at: Optional[datetime] = None
    resolved_by: Optional[str] = None
    resolved_at: Optional[datetime] = None


class DeviceOut(BaseModel):
    device_id: str
    status: str  # "ONLINE" or "OFFLINE"
    data_origin: DataOrigin
    last_seen: Optional[datetime] = None
    gateway_id: Optional[str] = None
    gps: Optional[GpsFix] = None
    acceleration: Optional[Vector3] = None
    gyroscope: Optional[Vector3] = None
    lora: Optional[LoraSignal] = None
    battery: Optional[BatteryTelemetry] = None
    hardware: Dict[str, Any] = Field(default_factory=dict)


class GatewayStatusOut(BaseModel):
    gateway_id: str
    status: str  # "ONLINE" or "OFFLINE"
    last_seen: Optional[datetime] = None
    packets_received: int = 0
    events_forwarded: int = 0
    duplicates_dropped: int = 0
    last_rssi_dbm: Optional[int] = None
    last_snr_db: Optional[float] = None


class NetworkStatusOut(BaseModel):
    node_status: str
    gateway_status: str
    backend_status: str = "ONLINE"
    database_status: str
    last_packet_at: Optional[datetime] = None
    last_packet_device_id: Optional[str] = None
    last_rssi_dbm: Optional[int] = None
    last_snr_db: Optional[float] = None
    total_packets_observed: int = 0
    duplicates_prevented: int = 0


class AIClassifyRequest(BaseModel):
    acceleration: Vector3
    gyroscope: Vector3


class HealthOut(BaseModel):
    status: str
    environment: str
    storage_mode: str
    firebase_connected: bool
    ai_model_status: str
    timestamp: datetime
    uptime_seconds: float
