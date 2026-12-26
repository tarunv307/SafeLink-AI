import { useCallback, useEffect, useState } from "react";
import { safelinkApi } from "../services/api";
import type {
  GatewayStatus,
  NetworkStatus,
  SafeLinkDevice,
  SafeLinkEvent,
  SystemHealth,
  SystemLogEntry,
} from "../types/safelink";

export interface SafeLinkSnapshot {
  health: SystemHealth | null;
  devices: SafeLinkDevice[];
  events: SafeLinkEvent[];
  gateways: GatewayStatus[];
  network: NetworkStatus | null;
  logs: SystemLogEntry[];
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
}

export function useSafeLinkData(pollIntervalMs = 5000): SafeLinkSnapshot {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [devices, setDevices] = useState<SafeLinkDevice[]>([]);
  const [events, setEvents] = useState<SafeLinkEvent[]>([]);
  const [gateways, setGateways] = useState<GatewayStatus[]>([]);
  const [network, setNetwork] = useState<NetworkStatus | null>(null);
  const [logs, setLogs] = useState<SystemLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [h, d, e, g, n, l] = await Promise.all([
        safelinkApi.getHealth(),
        safelinkApi.getDevices(),
        safelinkApi.getEvents(),
        safelinkApi.getGatewayStatus(),
        safelinkApi.getNetworkStatus(),
        safelinkApi.getLogs(40),
      ]);
      setHealth(h);
      setDevices(d);
      setEvents(e);
      setGateways(g);
      setNetwork(n);
      setLogs(l);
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
    if (pollIntervalMs <= 0) return;
    const timer = window.setInterval(() => {
      void refresh();
    }, pollIntervalMs);
    return () => window.clearInterval(timer);
  }, [pollIntervalMs, refresh]);

  return {
    health,
    devices,
    events,
    gateways,
    network,
    logs,
    loading,
    error,
    lastUpdated,
    refresh,
  };
}
