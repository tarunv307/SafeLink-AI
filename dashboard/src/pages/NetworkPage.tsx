import React, { lazy, Suspense } from "react";
import { Radio, Wifi } from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import { useSafeLinkData } from "../hooks/useSafeLinkData";

const NetworkTopologyScene = lazy(() =>
  import("../three/NetworkTopologyScene").then((m) => ({ default: m.NetworkTopologyScene }))
);

export const NetworkPage: React.FC = () => {
  const { network, gateways } = useSafeLinkData(5000);

  const nodeOnline = network?.node_status === "ONLINE";
  const gatewayOnline = network?.gateway_status === "ONLINE";

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
          433 MHz LoRa RF &amp; Cloud Transport
        </p>
        <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
          Network Monitoring
        </h1>
      </div>

      <div className="h-[380px]">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center rounded-2xl border border-[var(--accent-soft-border)] bg-[#071426] font-mono text-sm text-[#70E8FF]">
              Loading 3D Network Visualization...
            </div>
          }
        >
          <NetworkTopologyScene
            nodeOnline={nodeOnline}
            gatewayOnline={gatewayOnline}
            databaseStatus={network?.database_status || "UNKNOWN"}
          />
        </Suspense>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Accident Node</span>
            <Radio className="h-4 w-4 text-[var(--accent-text)]" />
          </div>
          <div className="mt-3">
            <StatusBadge label={network?.node_status || "OFFLINE"} pulse={nodeOnline} />
          </div>
          <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
            {network?.last_packet_device_id || "No node connected"}
          </p>
        </div>

        <div className="surface-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>LoRa Gateway</span>
            <Wifi className="h-4 w-4 text-[var(--accent-text)]" />
          </div>
          <div className="mt-3">
            <StatusBadge label={network?.gateway_status || "OFFLINE"} pulse={gatewayOnline} />
          </div>
          <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
            Active gateways: {gateways.filter((g) => g.status === "ONLINE").length}
          </p>
        </div>

        <div className="surface-panel rounded-2xl p-5">
          <div className="text-xs text-[var(--text-muted)]">Last Received Packet</div>
          <div className="mt-3 font-mono text-sm font-semibold text-[var(--text-primary)]">
            {network?.last_packet_at
              ? new Date(network.last_packet_at).toLocaleString()
              : "NO PACKETS YET"}
          </div>
          <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
            Observed: {network?.total_packets_observed ?? 0} · Deduped:{" "}
            {network?.duplicates_prevented ?? 0}
          </p>
        </div>

        <div className="surface-panel rounded-2xl p-5">
          <div className="text-xs text-[var(--text-muted)]">RF Signal Telemetry</div>
          <div className="mt-3 font-mono text-sm font-semibold text-[var(--text-primary)]">
            {network?.last_rssi_dbm != null ? `${network.last_rssi_dbm} dBm` : "Unavailable"}
          </div>
          <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
            {network?.last_snr_db != null
              ? `SNR: ${network.last_snr_db} dB`
              : "Reported only from real RA-02 RX frames"}
          </p>
        </div>
      </div>
    </div>
  );
};
