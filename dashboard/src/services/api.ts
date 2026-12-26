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
const SESSION_OPERATOR_KEY = "safelink-operator-key-session";
const SESSION_BEARER_KEY = "safelink-bearer-token-session";

export function getSessionOperatorKey(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(SESSION_OPERATOR_KEY) || "";
}

export function setSessionOperatorKey(key: string): void {
  if (typeof window === "undefined") return;
  if (key.trim()) {
    window.sessionStorage.setItem(SESSION_OPERATOR_KEY, key.trim());
  } else {
    window.sessionStorage.removeItem(SESSION_OPERATOR_KEY);
  }
}

export function getSessionBearerToken(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(SESSION_BEARER_KEY) || "";
}

export function setSessionBearerToken(token: string): void {
  if (typeof window === "undefined") return;
  if (token.trim()) {
    window.sessionStorage.setItem(SESSION_BEARER_KEY, token.trim());
  } else {
    window.sessionStorage.removeItem(SESSION_BEARER_KEY);
  }
}

export function clearOperatorSession(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(SESSION_OPERATOR_KEY);
  window.sessionStorage.removeItem(SESSION_BEARER_KEY);
}

function buildAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const bearer = getSessionBearerToken();
  const opKey = getSessionOperatorKey();
  if (bearer) {
    headers["Authorization"] = `Bearer ${bearer}`;
  } else if (opKey) {
    headers["X-Operator-Key"] = opKey;
  }
  return headers;
}

export function hasOperatorCredentials(): boolean {
  return Boolean(getSessionBearerToken() || getSessionOperatorKey());
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${PREFIX}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeaders(),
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

  getGpsTrails(
    dataOrigin?: DataOrigin
  ): Promise<
    Record<string, Array<{ latitude: number; longitude: number; timestamp: string; data_origin: string }>>
  > {
    const query = dataOrigin ? `?data_origin=${encodeURIComponent(dataOrigin)}` : "";
    return requestJson(`/gps/trail${query}`);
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

  resolveEvent(
    eventId: string,
    payload: { resolved_by: string; notes?: string }
  ): Promise<SafeLinkEvent> {
    return requestJson<SafeLinkEvent>(`/events/${encodeURIComponent(eventId)}/resolve`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
