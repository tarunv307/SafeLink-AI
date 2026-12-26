import React from "react";
import { Link } from "react-router-dom";
import {
  Battery,
  Cpu,
  MapPin,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
} from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatusBadge } from "../components/StatusBadge";
import { useSafeLinkData } from "../hooks/useSafeLinkData";
import { useTheme } from "../hooks/useTheme";

export const DashboardPage: React.FC = () => {
  const { theme } = useTheme();
  const { health, devices, events, gateways, network, logs, loading, error, lastUpdated, refresh } =
    useSafeLinkData(5000);

  const primaryDevice = devices[0] || null;
  const primaryGateway = gateways[0] || null;
  const anyDeviceOnline = devices.some((d) => d.status === "ONLINE");
  const verifiedOrLiveEvents = events.filter(
    (e) => e.data_origin === "LIVE" || e.verification_status === "ACKNOWLEDGED"
  );

  const eventBreakdownData = [
    { name: "LIVE", count: events.filter((e) => e.data_origin === "LIVE").length },
    { name: "TEST", count: events.filter((e) => e.data_origin === "TEST").length },
    { name: "SIMULATED", count: events.filter((e) => e.data_origin === "SIMULATED").length },
  ];

  const isDark = theme === "dark";

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
            Live Monitoring Dashboard
          </p>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            System Telemetry &amp; Status
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && (
            <span className="font-mono text-xs text-[var(--text-muted)]">
              Updated {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          <button
            type="button"
            onClick={() => void refresh()}
            className="surface-panel inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-soft-border)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-[var(--alert-text)]">
          <span>
            Backend connection error: {error}. Verify FastAPI is running and{" "}
            <code className="font-mono">VITE_API_BASE_URL</code> is configured.
          </span>
          <Link to="/settings" className="font-mono text-xs font-semibold underline">
            Configure Operator Auth →
          </Link>
        </div>
      )}

      {/* 1. System Overview & 2. Device Connection Status */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Device Connection</span>
            <Cpu className="h-4 w-4 text-[var(--accent-text)]" />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="font-display text-lg font-bold text-[var(--text-primary)]">
              {anyDeviceOnline ? primaryDevice?.device_id : "DEVICE OFFLINE"}
            </span>
            <StatusBadge
              label={anyDeviceOnline ? primaryDevice?.data_origin || "ONLINE" : "DEVICE OFFLINE"}
              pulse={anyDeviceOnline}
            />
          </div>
          <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
            {primaryDevice?.last_seen
              ? `Last seen: ${new Date(primaryDevice.last_seen).toLocaleString()}`
              : "No active ESP32 heartbeat received"}
          </p>
        </div>

        {/* 5. LoRa & 8. Gateway Status */}
        <div className="surface-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>LoRa Gateway</span>
            <Radio className="h-4 w-4 text-[var(--accent-text)]" />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="font-display text-lg font-bold text-[var(--text-primary)]">
              {primaryGateway ? primaryGateway.gateway_id : "OFFLINE"}
            </span>
            <StatusBadge
              label={primaryGateway?.status || "OFFLINE"}
              pulse={primaryGateway?.status === "ONLINE"}
            />
          </div>
          <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
            {primaryGateway?.last_rssi_dbm != null
              ? `RSSI ${primaryGateway.last_rssi_dbm} dBm · SNR ${primaryGateway.last_snr_db ?? "—"} dB`
              : "Awaiting RA-02 gateway packet"}
          </p>
        </div>

        {/* 4. GPS Location */}
        <div className="surface-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>GPS Location</span>
            <MapPin className="h-4 w-4 text-[var(--accent-text)]" />
          </div>
          <div className="mt-3">
            {primaryDevice?.gps?.valid ? (
              <div className="font-mono text-sm font-semibold text-[var(--success-text)]">
                {primaryDevice.gps.latitude?.toFixed(5)}, {primaryDevice.gps.longitude?.toFixed(5)}
              </div>
            ) : (
              <div className="font-display text-lg font-bold text-[var(--text-muted)]">
                NO VALID FIX
              </div>
            )}
          </div>
          <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
            {primaryDevice?.gps?.valid
              ? `Satellites: ${primaryDevice.gps.satellites ?? "—"}`
              : "NEO-6M coordinates shown only when valid"}
          </p>
        </div>

        {/* 9. Battery Status */}
        <div className="surface-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Battery Telemetry</span>
            <Battery className="h-4 w-4 text-[var(--accent-text)]" />
          </div>
          <div className="mt-3">
            {primaryDevice?.battery &&
            (primaryDevice.battery.percentage != null || primaryDevice.battery.voltage_v != null) ? (
              <div className="font-display text-lg font-bold text-[var(--success-text)]">
                {primaryDevice.battery.percentage != null
                  ? `${primaryDevice.battery.percentage.toFixed(0)}%`
                  : `${primaryDevice.battery.voltage_v?.toFixed(2)} V`}
              </div>
            ) : (
              <div className="font-display text-sm font-semibold text-[var(--text-muted)]">
                Telemetry Unavailable
              </div>
            )}
          </div>
          <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
            Displayed only when real ADC battery telemetry is reported
          </p>
        </div>
      </div>

      {/* 3. Accident Event Monitoring & 6. Sensor Status */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-panel rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Accident Event Monitoring
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Distinguishes LIVE, TEST, and SIMULATED records
              </p>
            </div>
            <Link
              to="/events"
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline"
            >
              Manage Events →
            </Link>
          </div>

          {events.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center">
              <ShieldAlert className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <p className="mt-2 font-mono text-sm font-semibold text-[var(--text-primary)]">
                NO VERIFIED EVENTS
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                No live or test accident alerts have been recorded by the backend yet.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {events.slice(0, 4).map((evt) => (
                <div
                  key={evt.event_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                        {evt.event_id}
                      </span>
                      <StatusBadge label={evt.data_origin} />
                      <StatusBadge label={evt.verification_status} />
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {evt.device_id} · {evt.event_type} ·{" "}
                      {new Date(evt.timestamp).toLocaleString()}
                    </p>
                  </div>
                  {evt.ai_assessment && (
                    <span className="font-mono text-[11px] font-medium text-[var(--accent-strong)]">
                      AI: {evt.ai_assessment.classification}
                    </span>
                  )}
                </div>
              ))}
              {verifiedOrLiveEvents.length === 0 && (
                <p className="font-mono text-xs text-[var(--accent-text)]">
                  Note: Only TEST/SIMULATED events present — NO VERIFIED LIVE EVENTS.
                </p>
              )}
            </div>
          )}
        </div>

        {/* 6. Sensor Status & 7. Alert History Chart */}
        <div className="surface-panel space-y-5 rounded-2xl p-6 lg:col-span-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Onboard Sensor &amp; Cloud Health
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              {[
                ["MPU6050 IMU", (primaryDevice?.hardware?.mpu6050 as string) || (anyDeviceOnline ? "UNKNOWN" : "OFFLINE")],
                ["NEO-6M GPS", (primaryDevice?.hardware?.neo6m as string) || (anyDeviceOnline ? "UNKNOWN" : "OFFLINE")],
                ["RA-02 LoRa", (primaryDevice?.hardware?.ra02 as string) || (anyDeviceOnline ? "UNKNOWN" : "OFFLINE")],
                [
                  "Backend Storage",
                  health?.firebase_connected
                    ? "FIREBASE_RTDB"
                    : health?.storage_mode?.toUpperCase() || "UNKNOWN",
                ],
              ].map(([label, state]) => (
                <div key={label} className="rounded-xl border border-[var(--border-subtle)] p-3">
                  <div className="text-[var(--text-muted)]">{label}</div>
                  <div className="mt-1 font-mono font-semibold text-[var(--accent-text)]">
                    {state}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Event Breakdown by Origin
            </h3>
            <div className="mt-2 h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eventBreakdownData}>
                  <XAxis dataKey="name" stroke={isDark ? "#A8B5C7" : "#475569"} fontSize={11} />
                  <YAxis
                    allowDecimals={false}
                    stroke={isDark ? "#A8B5C7" : "#475569"}
                    fontSize={11}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? "#0B1F38" : "#FFFFFF",
                      borderColor: isDark ? "#00D9FF" : "#0284C7",
                      color: isDark ? "#FFFFFF" : "#071426",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill={isDark ? "#00D9FF" : "#0284C7"}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* 10. System Logs */}
      <div className="surface-panel rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[var(--accent-text)]" />
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              System Logs
            </h2>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {network ? `Packets observed: ${network.total_packets_observed}` : "Waiting"}
          </span>
        </div>
        {logs.length === 0 ? (
          <p className="mt-4 font-mono text-xs text-[var(--text-muted)]">
            No backend ingestion logs recorded yet.
          </p>
        ) : (
          <div className="mt-4 max-h-60 space-y-1.5 overflow-y-auto font-mono text-xs">
            {logs.map((log, i) => (
              <div
                key={`${log.timestamp}-${i}`}
                className="flex flex-wrap gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-[var(--text-primary)]"
              >
                <span className="text-[var(--text-muted)]">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
                <span className="font-semibold text-[var(--accent-text)]">[{log.category}]</span>
                <span>{log.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
