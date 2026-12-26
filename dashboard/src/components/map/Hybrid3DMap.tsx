import React, { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type {
  CustomLayerInterface,
  Map as MapLibreMap,
  StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crosshair,
  Globe,
  LocateFixed,
  Maximize2,
  Mountain,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import type { DataOrigin, SafeLinkDevice, SafeLinkEvent } from "../../types/safelink";
import { StatusBadge } from "../StatusBadge";

interface Hybrid3DMapProps {
  devices: SafeLinkDevice[];
  events: SafeLinkEvent[];
  originFilter: DataOrigin | "ALL";
  onAcknowledge?: (eventId: string) => Promise<void>;
  onResolve?: (eventId: string) => Promise<void>;
  isDark: boolean;
}

function buildHybridStyle(showSatellite: boolean, showBuildings: boolean): StyleSpecification {
  const sources: StyleSpecification["sources"] = {
    esriSatellite: {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics",
      maxzoom: 19,
    },
    osmRaster: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap contributors",
      maxzoom: 19,
    },
    openFreeMap: {
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
    },
    terrainDem: {
      type: "raster-dem",
      tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
      tileSize: 256,
      encoding: "terrarium",
      maxzoom: 14,
    },
  };

  const layers: StyleSpecification["layers"] = [
    {
      id: "basemap-layer",
      type: "raster",
      source: showSatellite ? "esriSatellite" : "osmRaster",
      minzoom: 0,
      maxzoom: 22,
    },
  ];

  if (showBuildings) {
    layers.push({
      id: "roads-overlay",
      type: "line",
      source: "openFreeMap",
      "source-layer": "transportation",
      minzoom: 11,
      paint: {
        "line-color": showSatellite ? "rgba(112, 232, 255, 0.35)" : "rgba(7, 20, 38, 0.25)",
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.6, 16, 2.2],
      },
    });
    layers.push({
      id: "3d-buildings",
      type: "fill-extrusion",
      source: "openFreeMap",
      "source-layer": "building",
      minzoom: 13.5,
      paint: {
        "fill-extrusion-color": showSatellite ? "#1B3554" : "#94A3B8",
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], 12],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 0.78,
      },
    });
  }

  return {
    version: 8,
    name: "SafeLink AI Hybrid 3D",
    sources,
    layers,
  };
}

function createAccuracyCircleGeoJSON(lat: number, lng: number, radiusM: number) {
  const steps = 48;
  const coords: Array<[number, number]> = [];
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    coords.push([lng + Math.cos(theta) * dLng, lat + Math.sin(theta) * dLat]);
  }
  return {
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        properties: {},
        geometry: { type: "Polygon" as const, coordinates: [coords] },
      },
    ],
  };
}

function createRoverThreeLayer(
  id: string,
  getRoverPose: () => { lng: number; lat: number; headingDeg: number | null } | null,
  onModelStatus: (status: "loading" | "ready" | "fallback") => void
): CustomLayerInterface {
  let camera: THREE.Camera;
  let scene: THREE.Scene;
  let renderer: THREE.WebGLRenderer;
  let roverGroup: THREE.Group | null = null;
  let mapRef: MapLibreMap | null = null;

  return {
    id,
    type: "custom",
    renderingMode: "3d",
    onAdd(map, gl) {
      mapRef = map;
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0b1f38, 1.3);
      scene.add(hemi);
      const dir = new THREE.DirectionalLight(0xffffff, 1.8);
      dir.position.set(10, 20, 15);
      scene.add(dir);

      onModelStatus("loading");
      const loader = new GLTFLoader();
      loader.load(
        "/models/rover.glb",
        (gltf) => {
          roverGroup = gltf.scene;
          scene.add(roverGroup);
          onModelStatus("ready");
          map.triggerRepaint();
        },
        undefined,
        () => {
          // Graceful geometric fallback if GLB fails to load
          const fallback = new THREE.Group();
          const body = new THREE.Mesh(
            new THREE.BoxGeometry(1.4, 0.5, 2.0),
            new THREE.MeshStandardMaterial({ color: 0x00d9ff })
          );
          body.position.y = 0.4;
          fallback.add(body);
          roverGroup = fallback;
          scene.add(roverGroup);
          onModelStatus("fallback");
          map.triggerRepaint();
        }
      );

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
    },
    render(_gl, options) {
      const pose = getRoverPose();
      if (!pose || !roverGroup || !renderer || !scene || !camera) return;

      const merc = maplibregl.MercatorCoordinate.fromLngLat([pose.lng, pose.lat], 0);
      const scale = merc.meterInMercatorCoordinateUnits() * 3.5;

      const rotateX = new THREE.Matrix4().makeRotationAxis(
        new THREE.Vector3(1, 0, 0),
        Math.PI / 2
      );
      const headingRad =
        pose.headingDeg != null && Number.isFinite(pose.headingDeg)
          ? (-pose.headingDeg * Math.PI) / 180
          : 0;
      const rotateHeading = new THREE.Matrix4().makeRotationAxis(
        new THREE.Vector3(0, 1, 0),
        headingRad
      );

      const m = new THREE.Matrix4().fromArray(options.defaultProjectionData.mainMatrix);
      const l = new THREE.Matrix4()
        .makeTranslation(merc.x, merc.y, merc.z)
        .scale(new THREE.Vector3(scale, -scale, scale))
        .multiply(rotateX)
        .multiply(rotateHeading);

      camera.projectionMatrix = m.multiply(l);
      renderer.resetState();
      renderer.render(scene, camera);
      mapRef?.triggerRepaint();
    },
  };
}

export const Hybrid3DMap: React.FC<Hybrid3DMapProps> = ({
  devices,
  events,
  originFilter,
  onAcknowledge,
  onResolve,
  isDark,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const animatedLiveIdsRef = useRef<Set<string>>(new Set());

  const [mapStatus, setMapStatus] = useState<"loading" | "ready" | "error">("loading");
  const [mapError, setMapError] = useState<string | null>(null);
  const [roverModelStatus, setRoverModelStatus] = useState<"loading" | "ready" | "fallback">("loading");
  const [showSatellite, setShowSatellite] = useState(true);
  const [showBuildings, setShowBuildings] = useState(true);
  const [showTerrain, setShowTerrain] = useState(false);
  const [autoCameraEnabled, setAutoCameraEnabled] = useState(true);
  const [selectedIncident, setSelectedIncident] = useState<SafeLinkEvent | null>(null);
  const [activeAlertBanner, setActiveAlertBanner] = useState<SafeLinkEvent | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [locatingUser, setLocatingUser] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
    accuracyM: number;
    updatedAt: string;
  } | null>(null);

  const liveRoverPose = useMemo(() => {
    const candidate = devices.find(
      (d) =>
        d.gps?.valid &&
        d.gps.latitude != null &&
        d.gps.longitude != null &&
        (originFilter === "ALL" || d.data_origin === originFilter)
    );
    if (!candidate || !candidate.gps?.latitude || !candidate.gps?.longitude) return null;
    return {
      deviceId: candidate.device_id,
      lng: candidate.gps.longitude,
      lat: candidate.gps.latitude,
      headingDeg: candidate.gps.heading_deg ?? null,
      origin: candidate.status === "ONLINE" ? candidate.data_origin : "OFFLINE",
    };
  }, [devices, originFilter]);

  const poseRef = useRef(liveRoverPose);
  poseRef.current = liveRoverPose;

  const filteredEvents = useMemo(
    () =>
      events.filter(
        (e) =>
          e.gps?.valid &&
          e.gps.latitude != null &&
          e.gps.longitude != null &&
          (originFilter === "ALL" || e.data_origin === originFilter)
      ),
    [events, originFilter]
  );

  // Initialize MapLibre GL JS hybrid 3D map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    try {
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: buildHybridStyle(showSatellite, showBuildings),
        center: [77.5946, 12.9716], // Neutral city camera start only (no fake marker placed!)
        zoom: 2.2,
        pitch: 45,
        bearing: 0,
        maxPitch: 75,
      });

      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      map.addControl(new maplibregl.FullscreenControl(), "top-right");

      map.on("load", () => {
        setMapStatus("ready");
        setMapError(null);
        if (!map.getLayer("safelink-rover-3d")) {
          map.addLayer(
            createRoverThreeLayer(
              "safelink-rover-3d",
              () => poseRef.current,
              setRoverModelStatus
            )
          );
        }
        if (!map.getSource("incident-accuracy")) {
          map.addSource("incident-accuracy", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          map.addLayer({
            id: "incident-accuracy-fill",
            type: "fill",
            source: "incident-accuracy",
            paint: { "fill-color": "#EF4444", "fill-opacity": 0.16 },
          });
          map.addLayer({
            id: "incident-accuracy-stroke",
            type: "line",
            source: "incident-accuracy",
            paint: { "line-color": "#EF4444", "line-width": 2, "line-dasharray": [2, 2] },
          });
        }
        if (!map.getSource("user-location-accuracy")) {
          map.addSource("user-location-accuracy", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          map.addLayer({
            id: "user-location-accuracy-fill",
            type: "fill",
            source: "user-location-accuracy",
            paint: { "fill-color": "#2563EB", "fill-opacity": 0.14 },
          });
          map.addLayer({
            id: "user-location-accuracy-stroke",
            type: "line",
            source: "user-location-accuracy",
            paint: { "line-color": "#2563EB", "line-width": 2 },
          });
        }
      });

      map.on("error", (ev: { error?: { message?: string } }) => {
        if (ev?.error?.message) {
          setMapError(ev.error.message);
        }
      });

      mapRef.current = map;
    } catch (err) {
      setMapStatus("error");
      setMapError(err instanceof Error ? err.message : "MapLibre initialization failed");
    }

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update basemap/buildings when toggled
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mapStatus !== "ready") return;
    const style = buildHybridStyle(showSatellite, showBuildings);
    map.setStyle(style);
    map.once("styledata", () => {
      if (!map.getLayer("safelink-rover-3d")) {
        map.addLayer(
          createRoverThreeLayer("safelink-rover-3d", () => poseRef.current, setRoverModelStatus)
        );
      }
      if (showTerrain && map.getSource("terrainDem")) {
        map.setTerrain({ source: "terrainDem", exaggeration: 1.4 });
      }
    });
  }, [showSatellite, showBuildings, mapStatus, showTerrain]);

  // Toggle 3D terrain relief
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mapStatus !== "ready") return;
    if (showTerrain && map.getSource("terrainDem")) {
      map.setTerrain({ source: "terrainDem", exaggeration: 1.4 });
    } else {
      map.setTerrain(null);
    }
  }, [showTerrain, mapStatus]);

  // Render incident markers + GPS accuracy circle + auto-zoom for NEW LIVE non-stale events
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mapStatus !== "ready") return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const evt of filteredEvents) {
      const lat = evt.gps.latitude!;
      const lng = evt.gps.longitude!;
      const color =
        evt.data_origin === "LIVE"
          ? "#EF4444"
          : evt.data_origin === "TEST"
            ? "#0284C7"
            : "#D97706";

      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `Incident ${evt.event_id} (${evt.data_origin})`);
      el.style.width = "18px";
      el.style.height = "18px";
      el.style.borderRadius = "9999px";
      el.style.backgroundColor = color;
      el.style.border = "2.5px solid #FFFFFF";
      el.style.boxShadow = `0 0 16px ${color}`;
      el.style.cursor = "pointer";
      el.onclick = () => {
        setSelectedIncident(evt);
        map.flyTo({ center: [lng, lat], zoom: 17.2, pitch: 60, bearing: -20, duration: 1600 });
      };

      const marker = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
      markersRef.current.push(marker);
    }

    // Update GPS accuracy circle for selected incident when accuracy_m is genuinely provided
    const accSrc = map.getSource("incident-accuracy") as maplibregl.GeoJSONSource | undefined;
    if (accSrc) {
      if (
        selectedIncident?.gps?.valid &&
        selectedIncident.gps.latitude != null &&
        selectedIncident.gps.longitude != null &&
        selectedIncident.gps.accuracy_m != null &&
        selectedIncident.gps.accuracy_m > 0
      ) {
        accSrc.setData(
          createAccuracyCircleGeoJSON(
            selectedIncident.gps.latitude,
            selectedIncident.gps.longitude,
            selectedIncident.gps.accuracy_m
          )
        );
      } else {
        accSrc.setData({ type: "FeatureCollection", features: [] });
      }
    }

    // Priority Queue: ONLY fresh, valid, OPEN LIVE events trigger automatic emergency zoom!
    if (autoCameraEnabled) {
      const freshLive = filteredEvents
        .filter(
          (e) =>
            e.data_origin === "LIVE" &&
            !e.is_stale &&
            e.incident_status !== "RESOLVED" &&
            !animatedLiveIdsRef.current.has(e.event_id)
        )
        .sort((a, b) => {
          const prio = (t: string) => (t === "IMPACT_ALERT" || t === "ROLLOVER_ALERT" ? 0 : 1);
          return prio(a.event_type) - prio(b.event_type) || b.timestamp.localeCompare(a.timestamp);
        });

      if (freshLive.length > 0) {
        const top = freshLive[0];
        animatedLiveIdsRef.current.add(top.event_id);
        setActiveAlertBanner(top);
        setSelectedIncident(top);
        map.flyTo({
          center: [top.gps.longitude!, top.gps.latitude!],
          zoom: 17.5,
          pitch: 62,
          bearing: -25,
          duration: 2000,
        });
      }
    }
  }, [filteredEvents, mapStatus, autoCameraEnabled, selectedIncident]);

  // Render blue current-location marker + accuracy circle (strictly browser-local, distinct from rover)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mapStatus !== "ready") return;

    userMarkerRef.current?.remove();
    userMarkerRef.current = null;

    if (!map.getSource("user-location-accuracy")) {
      map.addSource("user-location-accuracy", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "user-location-accuracy-fill",
        type: "fill",
        source: "user-location-accuracy",
        paint: { "fill-color": "#2563EB", "fill-opacity": 0.14 },
      });
      map.addLayer({
        id: "user-location-accuracy-stroke",
        type: "line",
        source: "user-location-accuracy",
        paint: { "line-color": "#2563EB", "line-width": 2 },
      });
    }

    const src = map.getSource("user-location-accuracy") as maplibregl.GeoJSONSource | undefined;
    if (!userLocation) {
      src?.setData({ type: "FeatureCollection", features: [] });
      return;
    }

    const el = document.createElement("div");
    el.setAttribute("aria-label", "Your current browser location");
    el.style.width = "16px";
    el.style.height = "16px";
    el.style.borderRadius = "9999px";
    el.style.backgroundColor = "#2563EB";
    el.style.border = "3px solid #FFFFFF";
    el.style.boxShadow = "0 0 14px rgba(37, 99, 235, 0.85)";

    userMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([userLocation.lng, userLocation.lat])
      .addTo(map);

    if (userLocation.accuracyM > 0) {
      src?.setData(
        createAccuracyCircleGeoJSON(userLocation.lat, userLocation.lng, userLocation.accuracyM)
      );
    }
  }, [userLocation, mapStatus]);

  const handleLocateMe = () => {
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
        const updatedAt = new Date(pos.timestamp || Date.now()).toLocaleTimeString();
        setUserLocation({ lat, lng, accuracyM, updatedAt });
        setLocatingUser(false);
        // Move camera smoothly to user's location WITHOUT dismissing any active accident alert
        mapRef.current?.flyTo({
          center: [lng, lat],
          zoom: 16.5,
          pitch: 55,
          duration: 1500,
        });
      },
      (err) => {
        setLocatingUser(false);
        if (err.code === 1) {
          setLocationError("Location permission denied. Allow location access in browser settings.");
        } else if (err.code === 2) {
          setLocationError("Current location is unavailable. Check device GPS or network.");
        } else if (err.code === 3) {
          setLocationError("Location request timed out. Please try again.");
        } else {
          setLocationError(err.message || "Unable to retrieve current location.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleFocusRover = () => {
    if (!mapRef.current || !liveRoverPose) return;
    mapRef.current.flyTo({
      center: [liveRoverPose.lng, liveRoverPose.lat],
      zoom: 18,
      pitch: 60,
      duration: 1400,
    });
  };

  const handleResetView = () => {
    mapRef.current?.flyTo({ center: [77.5946, 12.9716], zoom: 2.2, pitch: 45, bearing: 0, duration: 1200 });
  };

  return (
    <div className="space-y-4">
      {/* Live Emergency Notification Banner */}
      {activeAlertBanner && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/50 bg-red-500/15 px-4 py-3 text-xs text-red-700 dark:text-red-200"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 animate-pulse" />
            <span>
              LIVE INCIDENT DETECTED: {activeAlertBanner.event_id} ({activeAlertBanner.event_type})
              — Device {activeAlertBanner.device_id}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveAlertBanner(null)}
            className="rounded-lg border border-red-400/50 px-2.5 py-1 font-mono text-[11px] font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hybrid 3D Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setShowSatellite((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
              showSatellite ? "btn-primary" : "surface-panel text-[var(--text-primary)]"
            }`}
          >
            <Globe className="h-3.5 w-3.5" /> {showSatellite ? "Satellite" : "Streets"}
          </button>
          <button
            type="button"
            onClick={() => setShowBuildings((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
              showBuildings ? "btn-primary" : "surface-panel text-[var(--text-primary)]"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" /> 3D Buildings
          </button>
          <button
            type="button"
            onClick={() => setShowTerrain((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
              showTerrain ? "btn-primary" : "surface-panel text-[var(--text-primary)]"
            }`}
          >
            <Mountain className="h-3.5 w-3.5" /> 3D Terrain
          </button>
          <button
            type="button"
            onClick={() => setAutoCameraEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
              autoCameraEnabled
                ? "bg-teal-600 text-white"
                : "surface-panel text-[var(--text-muted)]"
            }`}
          >
            {autoCameraEnabled ? (
              <PlayCircle className="h-3.5 w-3.5" />
            ) : (
              <PauseCircle className="h-3.5 w-3.5" />
            )}
            {autoCameraEnabled ? "Auto-Zoom ON" : "Auto-Zoom OFF"}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={!liveRoverPose}
            onClick={handleFocusRover}
            className="surface-panel inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] disabled:opacity-40"
          >
            <Crosshair className="h-3.5 w-3.5" /> Focus Rover
          </button>
          <button
            type="button"
            onClick={handleResetView}
            className="surface-panel inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset View
          </button>
        </div>
      </div>

      {/* Main Grid: Hybrid 3D Map + Operator Incident Sidebar */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="relative h-[500px] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#071426] lg:col-span-8">
          <div ref={containerRef} className="h-full w-full" />
          {mapStatus === "loading" && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#071426]/75 font-mono text-xs text-[#70E8FF]">
              Initializing Hybrid 3D Satellite Map &amp; Rover GLB...
            </div>
          )}
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2">
            <span className="rounded bg-[#071426]/85 px-2 py-1 font-mono text-[10px] text-[#70E8FF]">
              Rover GLB: {roverModelStatus.toUpperCase()}
            </span>
            <span className="rounded bg-[#071426]/85 px-2 py-1 font-mono text-[10px] text-[#CBD5E1]">
              {liveRoverPose
                ? `GPS: ${liveRoverPose.lat.toFixed(5)}, ${liveRoverPose.lng.toFixed(5)}`
                : "NO VALID ROVER GPS"}
            </span>
          </div>
          {mapError && (
            <div className="absolute left-3 right-3 top-3 rounded-lg bg-amber-500/90 px-3 py-1.5 font-mono text-[11px] text-[#071426]">
              Tile/provider warning: {mapError}
            </div>
          )}

          {locationError && (
            <div
              role="alert"
              className="absolute bottom-14 right-3 z-10 max-w-xs rounded-lg border border-red-400/60 bg-[#071426]/92 px-3 py-2 font-mono text-[11px] text-red-200 shadow-lg"
            >
              {locationError}
            </div>
          )}

          {userLocation && !locationError && (
            <div className="absolute bottom-14 right-3 z-10 rounded-lg border border-blue-400/60 bg-[#071426]/90 px-3 py-1.5 font-mono text-[10px] text-blue-100 shadow">
              <strong className="text-blue-300">Your Location (Local)</strong> · ±
              {Math.round(userLocation.accuracyM)}m · {userLocation.updatedAt}
            </div>
          )}

          {/* Floating Bottom-Right Locate Me Button */}
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locatingUser}
            title="Go to my current location"
            aria-label="Go to my current location"
            className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-blue-400/60 bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-blue-700 disabled:opacity-60"
          >
            <LocateFixed className={`h-4 w-4 ${locatingUser ? "animate-spin" : ""}`} />
            {locatingUser ? "Locating..." : "Locate Me"}
          </button>
        </div>

        {/* Premium Incident Operator Sidebar */}
        <aside className="surface-panel flex flex-col justify-between space-y-4 rounded-2xl p-5 lg:col-span-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Incident Details
              </h2>
              {selectedIncident && (
                <StatusBadge label={selectedIncident.source || selectedIncident.data_origin} />
              )}
            </div>

            {selectedIncident ? (
              <div className="space-y-2 rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] p-4 font-mono text-xs text-[var(--text-secondary)]">
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">Incident ID:</span>{" "}
                  {selectedIncident.event_id}
                </div>
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">Timestamp:</span>{" "}
                  {new Date(selectedIncident.timestamp).toLocaleString()}
                  {selectedIncident.is_stale ? " (STALE)" : ""}
                </div>
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">Device ID:</span>{" "}
                  {selectedIncident.device_id || "UNKNOWN"}
                </div>
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">GPS Coords:</span>{" "}
                  {selectedIncident.gps?.valid &&
                  selectedIncident.gps.latitude != null &&
                  selectedIncident.gps.longitude != null
                    ? `${selectedIncident.gps.latitude.toFixed(6)}, ${selectedIncident.gps.longitude.toFixed(6)}`
                    : "NOT AVAILABLE"}
                </div>
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">GPS Accuracy:</span>{" "}
                  {selectedIncident.gps?.accuracy_m != null
                    ? `±${selectedIncident.gps.accuracy_m.toFixed(1)} m`
                    : "NOT AVAILABLE"}
                </div>
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">Source:</span>{" "}
                  {selectedIncident.source || selectedIncident.data_origin}
                </div>
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">Comm Status:</span>{" "}
                  {selectedIncident.communication_status || "UNKNOWN"}
                </div>
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">Status:</span>{" "}
                  {selectedIncident.incident_status || selectedIncident.verification_status}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-5 text-center font-mono text-xs text-[var(--text-muted)]">
                No incident selected. Click a map marker or wait for a valid LIVE event.
              </div>
            )}

            {selectedIncident && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyAction || !onAcknowledge || selectedIncident.verification_status === "ACKNOWLEDGED"}
                  onClick={async () => {
                    if (!onAcknowledge) return;
                    setBusyAction(true);
                    try {
                      await onAcknowledge(selectedIncident.event_id);
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-40"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Acknowledge
                </button>
                <button
                  type="button"
                  disabled={busyAction || !onResolve || selectedIncident.incident_status === "RESOLVED"}
                  onClick={async () => {
                    if (!onResolve) return;
                    setBusyAction(true);
                    try {
                      await onResolve(selectedIncident.event_id);
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-40"
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Resolve
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] p-3 font-mono text-[10px] text-[var(--text-muted)]">
            <div className="font-semibold text-[var(--text-primary)]">
              <Maximize2 className="mr-1 inline h-3 w-3" />
              Open-Access Providers (No Private Keys)
            </div>
            <p className="mt-1">
              Satellite: Esri World Imagery · 3D Buildings &amp; Roads: OpenFreeMap (OSM) ·
              Terrain: AWS Terrarium DEM · Rover: Blender `/models/rover.glb`.
            </p>
            <p className="mt-1">
              Theme: {isDark ? "Dark" : "Light"} · Experimental prototype only.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
