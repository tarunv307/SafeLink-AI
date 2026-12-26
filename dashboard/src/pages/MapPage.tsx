import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { AlertTriangle, Globe, LocateFixed, Map as MapIcon, MapPin, Navigation, Radio, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { StatusBadge } from "../components/StatusBadge";
import { useSafeLinkData } from "../hooks/useSafeLinkData";
import { useTheme } from "../hooks/useTheme";
import { safelinkApi } from "../services/api";
import type { DataOrigin } from "../types/safelink";

const Hybrid3DMap = lazy(() =>
  import("../components/map/Hybrid3DMap").then((m) => ({ default: m.Hybrid3DMap }))
);

interface MapPoint {
  id: string;
  kind: "DEVICE" | "EVENT";
  deviceId: string;
  lat: number;
  lng: number;
  timestamp: string;
  origin: DataOrigin;
  title: string;
  satellites?: number | null;
  hdop?: number | null;
}

const ORIGIN_COLORS: Record<DataOrigin, string> = {
  LIVE: "#14B8A6",
  TEST: "#0284C7",
  SIMULATED: "#D97706",
  OFFLINE: "#64748B",
};

export const MapPage: React.FC = () => {
  const { theme } = useTheme();
  const { devices, events, gateways, trails, error, lastUpdated, streamConnected, refresh } =
    useSafeLinkData(5000);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const hasAutoFittedRef = useRef(false);

  const [viewMode, setViewMode] = useState<"hybrid3d" | "leaflet2d">("hybrid3d");
  const [originFilter, setOriginFilter] = useState<DataOrigin | "ALL">("ALL");
  const [selectedPoint, setSelectedPoint] = useState<MapPoint | null>(null);
  const [tileStatus, setTileStatus] = useState<"loading" | "ready" | "error">("loading");
  const [locatingUser, setLocatingUser] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [userLoc, setUserLoc] = useState<{
    lat: number;
    lng: number;
    accuracyM: number;
    updatedAt: string;
  } | null>(null);

  const allValidPoints = useMemo<MapPoint[]>(() => {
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

  const validPoints = useMemo<MapPoint[]>(
    () =>
      originFilter === "ALL"
        ? allValidPoints
        : allValidPoints.filter((p) => p.origin === originFilter),
    [allValidPoints, originFilter]
  );

  useEffect(() => {
    if (viewMode !== "leaflet2d" || !mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, { center: [20, 0], zoom: 2 });
    const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    });
    tiles.on("loading", () => setTileStatus("loading"));
    tiles.on("load", () => setTileStatus("ready"));
    tiles.on("tileerror", () => setTileStatus("error"));
    tiles.addTo(map);

    const group = L.layerGroup().addTo(map);
    const userGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;
    userLayerRef.current = userGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      userLayerRef.current = null;
    };
  }, [viewMode]);

  useEffect(() => {
    const map = mapRef.current;
    const ug = userLayerRef.current;
    if (!map || !ug || viewMode !== "leaflet2d") return;
    ug.clearLayers();
    if (!userLoc) return;
    if (userLoc.accuracyM > 0) {
      L.circle([userLoc.lat, userLoc.lng], {
        radius: userLoc.accuracyM,
        color: "#2563EB",
        fillColor: "#2563EB",
        fillOpacity: 0.14,
        weight: 2,
      }).addTo(ug);
    }
    L.circleMarker([userLoc.lat, userLoc.lng], {
      radius: 8,
      color: "#FFFFFF",
      fillColor: "#2563EB",
      fillOpacity: 1,
      weight: 3,
    })
      .bindTooltip(`Your Location (Local Browser GPS) ±${Math.round(userLoc.accuracyM)}m`)
      .addTo(ug);
  }, [userLoc, viewMode]);

  const handleLeafletLocateMe = () => {
    if (locatingUser) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError("Geolocation is not supported by this browser.");
      return;
    }
    setLocatingUser(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracyM = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 0;
        setUserLoc({
          lat,
          lng,
          accuracyM,
          updatedAt: new Date(pos.timestamp || Date.now()).toLocaleTimeString(),
        });
        setLocatingUser(false);
        mapRef.current?.flyTo([lat, lng], 16, { duration: 1.4 });
      },
      (err) => {
        setLocatingUser(false);
        if (err.code === 1) setLocationError("Location permission denied.");
        else if (err.code === 2) setLocationError("Current location unavailable.");
        else if (err.code === 3) setLocationError("Location request timed out.");
        else setLocationError(err.message || "Unable to get current location.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Draw GPS movement trail polylines STRICTLY separated by (device_id, data_origin)
    Object.entries(trails).forEach(([devId, pts]) => {
      const byOrigin: Record<string, Array<[number, number]>> = {};
      for (const p of pts) {
        if (originFilter !== "ALL" && p.data_origin !== originFilter) continue;
        byOrigin[p.data_origin] = byOrigin[p.data_origin] || [];
        byOrigin[p.data_origin].push([p.latitude, p.longitude]);
      }
      Object.entries(byOrigin).forEach(([orig, latLngs]) => {
        if (latLngs.length >= 2) {
          const color = ORIGIN_COLORS[orig as DataOrigin] || ORIGIN_COLORS.OFFLINE;
          L.polyline(latLngs, {
            color,
            weight: orig === "LIVE" ? 4 : 2.5,
            opacity: 0.8,
            dashArray: orig === "LIVE" ? undefined : "6 4",
          })
            .bindTooltip(`${devId} [${orig}] Trail (${latLngs.length} fixes)`)
            .addTo(group);
        }
      });
    });

    const bounds: L.LatLngExpression[] = [];
    for (const pt of validPoints) {
      const color =
        pt.kind === "EVENT" && pt.origin === "LIVE"
          ? "#EF4444"
          : ORIGIN_COLORS[pt.origin] || ORIGIN_COLORS.OFFLINE;
      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: pt.kind === "EVENT" ? 10 : 8,
        color,
        fillColor: color,
        fillOpacity: 0.78,
        weight: 2,
      });
      marker.bindTooltip(`${pt.title} [${pt.origin}]`);
      marker.on("click", () => setSelectedPoint(pt));
      marker.addTo(group);
      bounds.push([pt.lat, pt.lng]);
    }

    if (bounds.length > 0 && !hasAutoFittedRef.current) {
      hasAutoFittedRef.current = true;
      if (bounds.length === 1) {
        map.setView(bounds[0], 15);
      } else {
        map.fitBounds(L.latLngBounds(bounds), { padding: [45, 45] });
      }
    }
  }, [validPoints, trails, originFilter]);

  const primaryGw = gateways[0] || null;
  const anyGpsValid = allValidPoints.length > 0;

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
          <div className="surface-panel inline-flex rounded-xl p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("hybrid3d")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                viewMode === "hybrid3d" ? "btn-primary" : "text-[var(--text-muted)]"
              }`}
            >
              <Globe className="h-3.5 w-3.5" /> 3D Hybrid
            </button>
            <button
              type="button"
              onClick={() => setViewMode("leaflet2d")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                viewMode === "leaflet2d" ? "btn-primary" : "text-[var(--text-muted)]"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" /> 2D Leaflet
            </button>
          </div>
          <StatusBadge label={streamConnected ? "ONLINE" : "UNKNOWN"} pulse={streamConnected} />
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

      {/* Origin Separation Filter Bar & Legend */}
      <div className="surface-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["ALL", "LIVE", "TEST", "SIMULATED", "OFFLINE"] as const).map((orig) => (
            <button
              key={orig}
              type="button"
              onClick={() => setOriginFilter(orig)}
              className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                originFilter === orig
                  ? "btn-primary"
                  : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {orig}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--text-muted)]">
          {(["LIVE", "TEST", "SIMULATED", "OFFLINE"] as DataOrigin[]).map((orig) => (
            <span key={orig} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: ORIGIN_COLORS[orig] }}
              />
              {orig}
            </span>
          ))}
        </div>
      </div>

      {/* Telemetry & Connection Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-panel rounded-xl p-3.5">
          <div className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
            Backend Sync
          </div>
          <div className="mt-1 font-display text-sm font-bold text-[var(--text-primary)]">
            {error ? "AUTH / API ERROR" : streamConnected ? "SSE LIVE STREAM" : "REST POLLING"}
          </div>
        </div>
        <div className="surface-panel rounded-xl p-3.5">
          <div className="text-[11px] font-mono uppercase text-[var(--text-muted)]">
            NEO-6M GPS Validity
          </div>
          <div className="mt-1 font-display text-sm font-bold text-[var(--text-primary)]">
            {anyGpsValid ? `${validPoints.length} SHOWN / ${allValidPoints.length} TOTAL` : "NO VALID FIX"}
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
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-[var(--alert-text)]">
          <span>API Error: {error}</span>
          <Link to="/settings" className="font-mono font-semibold underline">
            Operator Auth Settings →
          </Link>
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

      {viewMode === "hybrid3d" ? (
        <Suspense
          fallback={
            <div className="flex h-[500px] items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[#071426] font-mono text-sm text-[#70E8FF]">
              Loading Hybrid 3D MapLibre GL JS View...
            </div>
          }
        >
          <Hybrid3DMap
            devices={devices}
            events={events}
            originFilter={originFilter}
            isDark={theme === "dark"}
            onAcknowledge={async (eventId) => {
              await safelinkApi.acknowledgeEvent(eventId, { acknowledged_by: "Operator" });
              await refresh();
            }}
            onResolve={async (eventId) => {
              await safelinkApi.resolveEvent(eventId, { resolved_by: "Operator" });
              await refresh();
            }}
          />
        </Suspense>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
        <div className="relative h-[480px] overflow-hidden rounded-2xl border border-[var(--border-subtle)] lg:col-span-8">
          <div ref={mapContainerRef} className="h-full w-full" />
          {locationError && (
            <div
              role="alert"
              className="absolute bottom-14 right-3 z-[500] max-w-xs rounded-lg border border-red-400/60 bg-[#071426]/92 px-3 py-2 font-mono text-[11px] text-red-200 shadow-lg"
            >
              {locationError}
            </div>
          )}
          {userLoc && !locationError && (
            <div className="absolute bottom-14 right-3 z-[500] rounded-lg border border-blue-400/60 bg-[#071426]/90 px-3 py-1.5 font-mono text-[10px] text-blue-100 shadow">
              <strong className="text-blue-300">Your Location (Local)</strong> · ±
              {Math.round(userLoc.accuracyM)}m · {userLoc.updatedAt}
            </div>
          )}
          <button
            type="button"
            onClick={handleLeafletLocateMe}
            disabled={locatingUser}
            title="Go to my current location"
            aria-label="Go to my current location"
            className="absolute bottom-3 right-3 z-[500] inline-flex items-center gap-1.5 rounded-full border border-blue-400/60 bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-blue-700 disabled:opacity-60"
          >
            <LocateFixed className={`h-4 w-4 ${locatingUser ? "animate-spin" : ""}`} />
            {locatingUser ? "Locating..." : "Locate Me"}
          </button>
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
              Recorded Locations ({originFilter})
            </h3>
            {validPoints.length === 0 ? (
              <p className="font-mono text-xs text-[var(--text-muted)]">
                No matching GPS telemetry for {originFilter}.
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
      )}
    </div>
  );
};
