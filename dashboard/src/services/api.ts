import type {
  DataOrigin,
  GatewayStatus,
  NetworkStatus,
  SafeLinkDevice,
  SafeLinkEvent,
  SystemHealth,
  SystemLogEntry,
} from "../types/safelink";

const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ||
  "http://localhost:8000";

const PREFIX = "/api/v1";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${PREFIX}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.detail) detail = String(errBody.detail);
    } catch {
      // ignore non-JSON errors
    }
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}

export const safelinkApi = {
  baseUrl: API_BASE,

  getHealth(): Promise<SystemHealth> {
    return requestJson<SystemHealth>("/health");
  },

  getDevices(): Promise<SafeLinkDevice[]> {
    return requestJson<SafeLinkDevice[]>("/devices");
  },

  getEvents(dataOrigin?: DataOrigin): Promise<SafeLinkEvent[]> {
    const query = dataOrigin ? `?data_origin=${encodeURIComponent(dataOrigin)}` : "";
    return requestJson<SafeLinkEvent[]>(`/events${query}`);
  },

  getGatewayStatus(): Promise<GatewayStatus[]> {
    return requestJson<GatewayStatus[]>("/gateway/status");
  },

  getNetworkStatus(): Promise<NetworkStatus> {
    return requestJson<NetworkStatus>("/network/status");
  },

  getLogs(limit = 40): Promise<SystemLogEntry[]> {
    return requestJson<SystemLogEntry[]>(`/logs?limit=${limit}`);
  },

  getGpsTrails(): Promise<
    Record<string, Array<{ latitude: number; longitude: number; timestamp: string; data_origin: string }>>
  > {
    return requestJson("/gps/trail");
  },

  createTestEvent(payload: {
    device_id: string;
    event_type: "MANUAL_TEST" | "IMPACT_ALERT" | "ROLLOVER_ALERT";
    latitude?: number | null;
    longitude?: number | null;
    notes: string;
  }): Promise<SafeLinkEvent> {
    return requestJson<SafeLinkEvent>("/events/test", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  acknowledgeEvent(
    eventId: string,
    payload: { acknowledged_by: string; notes?: string }
  ): Promise<SafeLinkEvent> {
    return requestJson<SafeLinkEvent>(`/events/${encodeURIComponent(eventId)}/acknowledge`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
