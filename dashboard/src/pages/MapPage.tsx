import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { MapPin, Navigation } from "lucide-react";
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
  const { devices, events } = useSafeLinkData(5000);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<MapPoint | null>(null);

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
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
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

    const bounds: L.LatLngExpression[] = [];
    for (const pt of validPoints) {
      const color = pt.kind === "EVENT" ? "#FF4757" : "#00D9FF";
      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: pt.kind === "EVENT" ? 10 : 8,
        color,
        fillColor: color,
        fillOpacity: 0.7,
        weight: 2,
      });
      marker.bindTooltip(`${pt.title} [${pt.origin}]`);
      marker.on("click", () => setSelectedPoint(pt));
      marker.addTo(group);
      bounds.push([pt.lat, pt.lng]);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 15);
    } else if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [40, 40] });
    }
  }, [validPoints]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#00D9FF]">
            OpenStreetMap + Leaflet
          </p>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Live GPS Map</h1>
        </div>
        <div className="font-mono text-xs text-[var(--text-muted)]">
          Valid GPS coordinates plotted: {validPoints.length}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="relative h-[460px] overflow-hidden rounded-2xl border border-[#70E8FF]/20 lg:col-span-8">
          <div ref={mapContainerRef} className="h-full w-full" />
          {validPoints.length === 0 && (
            <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center bg-[#071426]/65 p-6 text-center backdrop-blur-[2px]">
              <div className="max-w-md rounded-2xl border border-[#70E8FF]/30 bg-[#0B1F38]/95 p-6">
                <Navigation className="mx-auto h-8 w-8 text-[#00D9FF]" />
                <h2 className="font-display mt-3 text-lg font-bold text-white">
                  NO VALID LIVE GPS COORDINATES
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#A8B5C7]">
                  SafeLink AI never plots hardcoded coordinates as live GPS data. Connect a NEO-6M
                  fix or create a geolocated test event on the Events page to inspect markers.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="surface-panel space-y-4 rounded-2xl p-5 lg:col-span-4">
          <h2 className="font-display text-lg font-bold">Location Details</h2>

          {selectedPoint ? (
            <div className="space-y-3 rounded-xl border border-[#00D9FF]/30 bg-[#00D9FF]/5 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold">{selectedPoint.title}</span>
                <StatusBadge label={selectedPoint.origin} />
              </div>
              <div className="space-y-1 font-mono text-xs">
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
              Select a marker on the map or choose a verified point below to view coordinates and
              GPS validity metadata.
            </p>
          )}

          <div className="space-y-2">
            <h3 className="font-mono text-xs uppercase text-[var(--text-muted)]">
              Recorded Locations
            </h3>
            {validPoints.length === 0 ? (
              <p className="font-mono text-xs text-[var(--text-muted)]">Empty</p>
            ) : (
              validPoints.map((pt) => (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => setSelectedPoint(pt)}
                  className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] p-3 text-left text-xs transition hover:border-[#00D9FF]/50"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <MapPin className="h-3.5 w-3.5 text-[#00D9FF]" />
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
