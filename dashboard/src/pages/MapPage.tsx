import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { AlertTriangle, MapPin, Navigation, Radio, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { StatusBadge } from "../components/StatusBadge";
import { useSafeLinkData } from "../hooks/useSafeLinkData";

interface MapPoint {
  id: string;
  kind: "DEVICE" | "EVENT";
  deviceId: string;
  lat: number;
  lng: number;
  timestamp: string;
  origin: string;
  title: string;
  satellites?: number | null;
  hdop?: number | null;
}

export const MapPage: React.FC = () => {
  const { devices, events, gateways, trails, error, lastUpdated, streamConnected, refresh } =
    useSafeLinkData(5000);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasAutoFittedRef = useRef(false);

  const [selectedPoint, setSelectedPoint] = useState<MapPoint | null>(null);
  const [tileStatus, setTileStatus] = useState<"loading" | "ready" | "error">("loading");

  const validPoints = useMemo<MapPoint[]>(() => {
    const pts: MapPoint[] = [];
    for (const d of devices) {
      if (d.gps?.valid && d.gps.latitude != null && d.gps.longitude != null) {
        pts.push({
          id: `dev-${d.device_id}`,
          kind: "DEVICE",
          deviceId: d.device_id,
          lat: d.gps.latitude,
          lng: d.gps.longitude,
          timestamp: d.last_seen || new Date().toISOString(),
          origin: d.status === "ONLINE" ? d.data_origin : "OFFLINE",
          title: `Rover ${d.device_id}`,
          satellites: d.gps.satellites,
          hdop: d.gps.hdop,
        });
      }
    }
    for (const e of events) {
      if (e.gps?.valid && e.gps.latitude != null && e.gps.longitude != null) {
        pts.push({
          id: e.event_id,
          kind: "EVENT",
          deviceId: e.device_id,
          lat: e.gps.latitude,
          lng: e.gps.longitude,
          timestamp: e.timestamp,
          origin: e.data_origin,
          title: `${e.event_type} (${e.event_id})`,
          satellites: e.gps.satellites,
          hdop: e.gps.hdop,
        });
      }
    }
    return pts;
  }, [devices, events]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [20, 0],
      zoom: 2,
    });
    const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    });
    tiles.on("loading", () => setTileStatus("loading"));
    tiles.on("load", () => setTileStatus("ready"));
    tiles.on("tileerror", () => setTileStatus("error"));
    tiles.addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (validPoints.length === 0) return;

    // Draw GPS movement trail polylines when sequential coordinates exist
    Object.entries(trails).forEach(([devId, pts]) => {
      if (pts.length >= 2) {
        const latLngs = pts.map((p) => [p.latitude, p.longitude] as L.LatLngExpression);
        L.polyline(latLngs, {
          color: "#0284C7",
          weight: 3,
          opacity: 0.75,
          dashArray: "6 4",
        })
          .bindTooltip(`${devId} GPS Trail (${pts.length} fixes)`)
          .addTo(group);
      }
    });

    const bounds: L.LatLngExpression[] = [];
    for (const pt of validPoints) {
      const color = pt.kind === "EVENT" ? "#FF4757" : "#00D9FF";
      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: pt.kind === "EVENT" ? 10 : 8,
        color,
        fillColor: color,
        fillOpacity: 0.75,
        weight: 2,
      });
      marker.bindTooltip(`${pt.title} [${pt.origin}]`);
      marker.on("click", () => setSelectedPoint(pt));
      marker.addTo(group);
      bounds.push([pt.lat, pt.lng]);
    }

    if (!hasAutoFittedRef.current) {
      hasAutoFittedRef.current = true;
      if (bounds.length === 1) {
        map.setView(bounds[0], 15);
      } else if (bounds.length > 1) {
        map.fitBounds(L.latLngBounds(bounds), { padding: [45, 45] });
      }
    }
  }, [validPoints, trails]);

  const primaryGw = gateways[0] || null;
  const anyGpsValid = validPoints.length > 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
            OpenStreetMap + Leaflet Live Tracking
          </p>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            Live GPS Map
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={streamConnected ? "ONLINE" : "OFFLINE"} pulse={streamConnected} />
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {lastUpdated ? `Sync: ${lastUpdated.toLocaleTimeString()}` : "Syncing..."}
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="surface-panel inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Live Map Telemetry & Connection Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-panel rounded-xl p-3.5">
          <div className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
            Backend Stream
          </div>
          <div className="mt-1 font-display text-sm font-bold text-[var(--text-primary)]">
            {error ? "BACKEND ERROR" : streamConnected ? "SSE LIVE STREAM" : "POLLING ACTIVE"}
          </div>
        </div>
        <div className="surface-panel rounded-xl p-3.5">
          <div className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
            NEO-6M GPS Validity
          </div>
          <div className="mt-1 font-display text-sm font-bold text-[var(--text-primary)]">
            {anyGpsValid ? `${validPoints.length} VALID FIX(ES)` : "NO VALID FIX"}
          </div>
        </div>
        <div className="surface-panel rounded-xl p-3.5">
          <div className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
            Gateway Status
          </div>
          <div className="mt-1 flex items-center gap-2 font-display text-sm font-bold text-[var(--text-primary)]">
            <Radio className="h-4 w-4 text-[var(--accent-text)]" />
            {primaryGw ? `${primaryGw.gateway_id} (${primaryGw.status})` : "GATEWAY OFFLINE"}
          </div>
        </div>
        <div className="surface-panel rounded-xl p-3.5">
          <div className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
            OpenStreetMap Tiles
          </div>
          <div className="mt-1 font-display text-sm font-bold text-[var(--text-primary)]">
            {tileStatus === "ready"
              ? "TILES LOADED"
              : tileStatus === "error"
                ? "TILE LOAD ERROR"
                : "LOADING TILES..."}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-[var(--alert-text)]">
          API Error: {error}
        </div>
      )}

      {!anyGpsValid && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <Navigation className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
            <span>
              <strong>NO VALID LIVE GPS COORDINATES:</strong> Pan and zoom OpenStreetMap freely.
              SafeLink AI never plots hardcoded fake coordinates as live GPS data.
            </span>
          </div>
          <Link
            to="/events"
            className="font-mono font-semibold text-[var(--accent-strong)] hover:underline"
          >
            Create Geolocated Test Event →
          </Link>
        </div>
      )}

      {tileStatus === "error" && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          OpenStreetMap tiles could not be loaded (check internet access or tile server).
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="relative h-[480px] overflow-hidden rounded-2xl border border-[var(--border-subtle)] lg:col-span-8">
          <div ref={mapContainerRef} className="h-full w-full" />
        </div>

        <div className="surface-panel space-y-4 rounded-2xl p-5 lg:col-span-4">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Location Details
          </h2>

          {selectedPoint ? (
            <div className="space-y-3 rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] p-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                  {selectedPoint.title}
                </span>
                <StatusBadge label={selectedPoint.origin} />
              </div>
              <div className="space-y-1 font-mono text-xs text-[var(--text-secondary)]">
                <div>Device: {selectedPoint.deviceId}</div>
                <div>Lat: {selectedPoint.lat.toFixed(6)}</div>
                <div>Lng: {selectedPoint.lng.toFixed(6)}</div>
                <div>GPS Validity: VALID</div>
                {selectedPoint.satellites != null && (
                  <div>Satellites: {selectedPoint.satellites}</div>
                )}
                {selectedPoint.hdop != null && <div>HDOP: {selectedPoint.hdop}</div>}
                <div>Time: {new Date(selectedPoint.timestamp).toLocaleString()}</div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Select a marker on OpenStreetMap or pick a recorded location below to view GPS
              validity, timestamp, and provenance.
            </p>
          )}

          <div className="space-y-2">
            <h3 className="font-mono text-xs font-semibold uppercase text-[var(--text-muted)]">
              Recorded Locations
            </h3>
            {validPoints.length === 0 ? (
              <p className="font-mono text-xs text-[var(--text-muted)]">
                Awaiting valid NEO-6M GPS telemetry...
              </p>
            ) : (
              validPoints.map((pt) => (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => {
                    setSelectedPoint(pt);
                    mapRef.current?.setView([pt.lat, pt.lng], 15);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] p-3 text-left text-xs text-[var(--text-primary)] transition hover:border-[var(--accent-soft-border)]"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <MapPin className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    {pt.title}
                  </span>
                  <StatusBadge label={pt.origin} />
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
