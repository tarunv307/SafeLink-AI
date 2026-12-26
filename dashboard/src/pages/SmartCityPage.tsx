import React, { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Eye,
  Moon,
  OctagonAlert,
  Play,
  RotateCcw,
  Square,
  Sun,
} from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import type {
  CityCameraPreset,
  CityLightingMode,
  RoverSimState,
} from "../three/SmartCitySimulator";

const SmartCitySimulator = lazy(() =>
  import("../three/SmartCitySimulator").then((m) => ({ default: m.SmartCitySimulator }))
);

export const SmartCityPage: React.FC = () => {
  const [lighting, setLighting] = useState<CityLightingMode>("day");
  const [cameraPreset, setCameraPreset] = useState<CityCameraPreset>("overview");
  const [showLabels, setShowLabels] = useState(true);
  const [running, setRunning] = useState(false);
  const [eStopped, setEStopped] = useState(false);
  const [roverSelected, setRoverSelected] = useState(true);
  const [resetSignal, setResetSignal] = useState(0);
  const [driveCommand, setDriveCommand] = useState({ forward: 0, turn: 0 });
  const [simState, setSimState] = useState<RoverSimState>({
    running: false,
    eStopped: false,
    speed: 0,
    headingRad: 0,
    x: -2.75,
    z: 18.0,
    selected: true,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W")
        setDriveCommand((d) => ({ ...d, forward: 1 }));
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S")
        setDriveCommand((d) => ({ ...d, forward: -1 }));
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A")
        setDriveCommand((d) => ({ ...d, turn: 1 }));
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D")
        setDriveCommand((d) => ({ ...d, turn: -1 }));
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "w", "W", "s", "S"].includes(e.key))
        setDriveCommand((d) => ({ ...d, forward: 0 }));
      if (["ArrowLeft", "ArrowRight", "a", "A", "d", "D"].includes(e.key))
        setDriveCommand((d) => ({ ...d, turn: 0 }));
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
            Blender 5.2 Smart City Simulation
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
              3D Smart City World
            </h1>
            <StatusBadge label="SIMULATED" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLighting((l) => (l === "day" ? "night" : "day"))}
            className="surface-panel inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
          >
            {lighting === "day" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            {lighting === "day" ? "Night View" : "Day View"}
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="surface-panel inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
          >
            <Eye className="h-3.5 w-3.5" />
            {showLabels ? "Hide Landmarks" : "Show Landmarks"}
          </button>
          <Link
            to="/hardware"
            className="btn-primary rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            Inspect Rover Internals →
          </Link>
        </div>
      </div>

      {/* Main 3D Viewport */}
      <div className="h-[540px] sm:h-[600px]">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[#071426] font-mono text-sm text-[#70E8FF]">
              Loading Smart City Environment...
            </div>
          }
        >
          <SmartCitySimulator
            lighting={lighting}
            cameraPreset={cameraPreset}
            showLabels={showLabels}
            driveCommand={driveCommand}
            running={running}
            eStopped={eStopped}
            resetSignal={resetSignal}
            roverSelected={roverSelected}
            onSelectRover={setRoverSelected}
            onSimUpdate={setSimState}
          />
        </Suspense>
      </div>

      {/* Camera & Rover Simulation Control Bar */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="surface-panel space-y-3 rounded-2xl p-4 lg:col-span-4">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase text-[var(--accent-text)]">
            <Camera className="h-4 w-4" />
            Camera Presets
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["overview", "City Overview"],
                ["topdown", "Top-Down"],
                ["follow", "Follow Rover"],
                ["reset", "Reset Camera"],
              ] as [CityCameraPreset, string][]
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCameraPreset(preset)}
                className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  cameraPreset === preset
                    ? "btn-primary"
                    : "border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--accent-soft-bg)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="surface-panel space-y-3 rounded-2xl p-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase text-[var(--accent-text)]">
              Rover Controls (Visual Simulation Only)
            </span>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">WASD / Arrows</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEStopped(false);
                setRunning(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <Play className="h-3.5 w-3.5" /> Start
            </button>
            <button
              type="button"
              onClick={() => setRunning(false)}
              className="surface-panel inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              <Square className="h-3.5 w-3.5" /> Stop
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setEStopped(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              <OctagonAlert className="h-3.5 w-3.5" /> Emergency Stop
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setEStopped(false);
                setResetSignal((n) => n + 1);
              }}
              className="surface-panel inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Rover
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Drive forward"
              onPointerDown={() => setDriveCommand((d) => ({ ...d, forward: 1 }))}
              onPointerUp={() => setDriveCommand((d) => ({ ...d, forward: 0 }))}
              onPointerLeave={() => setDriveCommand((d) => ({ ...d, forward: 0 }))}
              className="surface-panel rounded-lg p-2 text-[var(--text-primary)]"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Drive backward"
              onPointerDown={() => setDriveCommand((d) => ({ ...d, forward: -1 }))}
              onPointerUp={() => setDriveCommand((d) => ({ ...d, forward: 0 }))}
              onPointerLeave={() => setDriveCommand((d) => ({ ...d, forward: 0 }))}
              className="surface-panel rounded-lg p-2 text-[var(--text-primary)]"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Steer left"
              onPointerDown={() => setDriveCommand((d) => ({ ...d, turn: 1 }))}
              onPointerUp={() => setDriveCommand((d) => ({ ...d, turn: 0 }))}
              onPointerLeave={() => setDriveCommand((d) => ({ ...d, turn: 0 }))}
              className="surface-panel rounded-lg p-2 text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Steer right"
              onPointerDown={() => setDriveCommand((d) => ({ ...d, turn: -1 }))}
              onPointerUp={() => setDriveCommand((d) => ({ ...d, turn: 0 }))}
              onPointerLeave={() => setDriveCommand((d) => ({ ...d, turn: 0 }))}
              className="surface-panel rounded-lg p-2 text-[var(--text-primary)]"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="surface-panel space-y-2 rounded-2xl p-4 font-mono text-xs lg:col-span-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold uppercase text-[var(--accent-text)]">Sim State</span>
            <StatusBadge label={eStopped ? "UNVERIFIED" : "SIMULATED"} />
          </div>
          <div className="text-[var(--text-secondary)]">
            Local Scene X/Z: {simState.x.toFixed(1)}m, {simState.z.toFixed(1)}m
          </div>
          <div className="text-[var(--text-secondary)]">
            Speed: {simState.speed.toFixed(1)} m/s
          </div>
          <div className="text-[var(--text-secondary)]">
            Heading: {Math.round((simState.headingRad * 180) / Math.PI)}°
          </div>
          <p className="pt-1 text-[10px] text-[var(--text-muted)]">
            Not connected to physical motors or live GPS coordinates.
          </p>
        </div>
      </div>
    </div>
  );
};
