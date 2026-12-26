import { useCallback, useEffect, useState } from "react";
import { hasOperatorCredentials, safelinkApi } from "../services/api";
import type {
  GatewayStatus,
  NetworkStatus,
  SafeLinkDevice,
  SafeLinkEvent,
  SystemHealth,
  SystemLogEntry,
} from "../types/safelink";

export type GpsTrailPoint = {
  latitude: number;
  longitude: number;
  timestamp: string;
  data_origin: string;
};

export interface SafeLinkSnapshot {
  health: SystemHealth | null;
  devices: SafeLinkDevice[];
  events: SafeLinkEvent[];
  gateways: GatewayStatus[];
  network: NetworkStatus | null;
  logs: SystemLogEntry[];
  trails: Record<string, GpsTrailPoint[]>;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  streamConnected: boolean;
  refresh: () => Promise<void>;
}

export function useSafeLinkData(pollIntervalMs = 5000): SafeLinkSnapshot {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [devices, setDevices] = useState<SafeLinkDevice[]>([]);
  const [events, setEvents] = useState<SafeLinkEvent[]>([]);
  const [gateways, setGateways] = useState<GatewayStatus[]>([]);
  const [network, setNetwork] = useState<NetworkStatus | null>(null);
  const [logs, setLogs] = useState<SystemLogEntry[]>([]);
  const [trails, setTrails] = useState<Record<string, GpsTrailPoint[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [h, d, e, g, n, l, t] = await Promise.all([
        safelinkApi.getHealth(),
        safelinkApi.getDevices(),
        safelinkApi.getEvents(),
        safelinkApi.getGatewayStatus(),
        safelinkApi.getNetworkStatus(),
        safelinkApi.getLogs(40),
        safelinkApi.getGpsTrails().catch(() => ({})),
      ]);
      setHealth(h);
      setDevices(d);
      setEvents(e);
      setGateways(g);
      setNetwork(n);
      setLogs(l);
      setTrails(t);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Backend unreachable");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    let es: EventSource | null = null;
    // Standard browser EventSource cannot attach Authorization / X-Operator-Key headers,
    // so authenticated sessions use authenticated REST polling instead of exposing keys in URLs.
    if (typeof EventSource !== "undefined" && !hasOperatorCredentials()) {
      try {
        es = new EventSource(`${safelinkApi.baseUrl}/api/v1/stream`);
        es.onopen = () => setStreamConnected(true);
        es.onmessage = () => {
          void refresh();
        };
        es.onerror = () => setStreamConnected(false);
      } catch {
        setStreamConnected(false);
      }
    } else {
      setStreamConnected(false);
    }
    const timer =
      pollIntervalMs > 0 ? window.setInterval(() => void refresh(), pollIntervalMs) : null;
    return () => {
      if (es) es.close();
      if (timer !== null) window.clearInterval(timer);
    };
  }, [pollIntervalMs, refresh]);

  return {
    health,
    devices,
    events,
    gateways,
    network,
    logs,
    trails,
    loading,
    error,
    lastUpdated,
    streamConnected,
    refresh,
  };
}
