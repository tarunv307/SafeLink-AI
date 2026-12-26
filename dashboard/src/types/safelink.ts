export type DataOrigin = "LIVE" | "TEST" | "SIMULATED" | "OFFLINE";

export type VerificationStatus =
  | "UNVERIFIED"
  | "TEST_EVENT"
  | "ACKNOWLEDGED"
  | "DISMISSED";

export type EventType =
  | "HEARTBEAT"
  | "IMPACT_ALERT"
  | "ROLLOVER_ALERT"
  | "MANUAL_TEST";

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

export type IncidentStatus =
  | "OPEN"
  | "ACKNOWLEDGED"
  | "RESOLVED"
  | "DISMISSED";

export interface GpsFix {
  valid: boolean;
  latitude?: number | null;
  longitude?: number | null;
  accuracy_m?: number | null;
  heading_deg?: number | null;
  satellites?: number | null;
  hdop?: number | null;
}

export interface LoraSignal {
  rssi_dbm?: number | null;
  snr_db?: number | null;
  frequency_mhz?: number;
}

export interface BatteryTelemetry {
  voltage_v?: number | null;
  percentage?: number | null;
}

export interface AIAssessment {
  classification: string;
  confidence?: number | null;
  advisory_only: boolean;
  model_status: string;
  features: Record<string, number>;
}

export interface SafeLinkDevice {
  device_id: string;
  status: "ONLINE" | "OFFLINE";
  data_origin: DataOrigin;
  last_seen?: string | null;
  gateway_id?: string | null;
  gps?: GpsFix | null;
  acceleration?: Vector3 | null;
  gyroscope?: Vector3 | null;
  lora?: LoraSignal | null;
  battery?: BatteryTelemetry | null;
  hardware: Record<string, unknown>;
}

export interface SafeLinkEvent {
  event_id: string;
  device_id: string;
  gateway_id: string;
  msg_id: number;
  event_type: EventType;
  data_origin: DataOrigin;
  source?: DataOrigin;
  verification_status: VerificationStatus;
  incident_status?: IncidentStatus;
  timestamp: string;
  is_stale?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  gps_accuracy_m?: number | null;
  acceleration: Vector3;
  gyroscope: Vector3;
  gps: GpsFix;
  lora?: LoraSignal | null;
  ai_assessment?: AIAssessment | null;
  communication_status: string;
  notes?: string | null;
  acknowledged_by?: string | null;
  acknowledged_at?: string | null;
  resolved_by?: string | null;
  resolved_at?: string | null;
}

export interface GatewayStatus {
  gateway_id: string;
  status: "ONLINE" | "OFFLINE";
  last_seen?: string | null;
  packets_received: number;
  events_forwarded: number;
  duplicates_dropped: number;
  last_rssi_dbm?: number | null;
  last_snr_db?: number | null;
}

export interface NetworkStatus {
  node_status: "ONLINE" | "OFFLINE";
  gateway_status: "ONLINE" | "OFFLINE";
  backend_status: string;
  database_status: string;
  last_packet_at?: string | null;
  last_packet_device_id?: string | null;
  last_rssi_dbm?: number | null;
  last_snr_db?: number | null;
  total_packets_observed: number;
  duplicates_prevented: number;
}

export interface SystemHealth {
  status: string;
  environment: string;
  storage_mode: string;
  firebase_connected: boolean;
  ai_model_status: string;
  timestamp: string;
  uptime_seconds: number;
}

export interface SystemLogEntry {
  timestamp: string;
  level: string;
  category: string;
  message: string;
  meta?: Record<string, unknown>;
}
