import React, { lazy, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Cpu, Layers } from "lucide-react";
import { HARDWARE_COMPONENTS } from "../components/HardwareCatalog";
import { StatusBadge } from "../components/StatusBadge";
import { useSafeLinkData } from "../hooks/useSafeLinkData";
import type { RoverViewMode } from "../three/RoverExplorerScene";

const RoverExplorerScene = lazy(() =>
  import("../three/RoverExplorerScene").then((m) => ({ default: m.RoverExplorerScene }))
);

export const HardwarePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { devices } = useSafeLinkData(5000);
  const [mode, setMode] = useState<RoverViewMode>("interior");
  const [selectedId, setSelectedId] = useState<string>("esp32");

  useEffect(() => {
    const q = searchParams.get("part");
    if (q && HARDWARE_COMPONENTS.some((c) => c.id === q)) {
      setSelectedId(q);
    }
  }, [searchParams]);

  const primaryDevice = devices[0] || null;
  const deviceOnline = primaryDevice?.status === "ONLINE";
  const selectedSpec =
    HARDWARE_COMPONENTS.find((c) => c.id === selectedId) || HARDWARE_COMPONENTS[0];

  const getComponentConnectionStatus = (id: string): string => {
    if (!deviceOnline || !primaryDevice) return "OFFLINE";
    const hw = primaryDevice.hardware || {};
    if (id === "mpu6050") {
      return typeof hw.mpu6050 === "string" && hw.mpu6050.trim() ? hw.mpu6050 : "UNKNOWN";
    }
    if (id === "neo6m") {
      return typeof hw.neo6m === "string" && hw.neo6m.trim() ? hw.neo6m : "UNKNOWN";
    }
    if (id === "ra02") {
      return typeof hw.ra02 === "string" && hw.ra02.trim() ? hw.ra02 : "UNKNOWN";
    }
    if (id === "buzzer") {
      if (typeof hw.buzzer_active !== "boolean") return "UNKNOWN";
      return hw.buzzer_active ? "ACTIVE" : "STANDBY";
    }
    if (id === "l298n" || id === "motors") {
      if (typeof hw.motors_halted !== "boolean") return "UNKNOWN";
      return hw.motors_halted ? "HALTED" : "READY";
    }
    if (id === "esp32") {
      return typeof hw.esp32 === "string" && hw.esp32.trim() ? hw.esp32 : "UNKNOWN";
    }
    if (id === "push_button") {
      return typeof hw.push_button === "string" && hw.push_button.trim() ? hw.push_button : "UNKNOWN";
    }
    return "UNKNOWN";
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-text)]">
            Interactive 3D Cutaway &amp; Exploded Electronics
          </p>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            Hardware Monitoring
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["exterior", "Rover Exterior"],
              ["interior", "Interior Cutaway"],
              ["exploded", "Exploded View"],
              ["component", "Module Zoom"],
            ] as [RoverViewMode, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              disabled={key === "component" && !selectedSpec.glbPath}
              onClick={() => setMode(key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                mode === key
                  ? "btn-primary"
                  : "surface-panel text-[var(--text-muted)] hover:border-[var(--accent-soft-border)] disabled:opacity-40"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-[460px] lg:col-span-7">
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center rounded-2xl border border-[var(--accent-soft-border)] bg-[#071426] font-mono text-sm text-[#70E8FF]">
                Loading 3D Rover Assembly...
              </div>
            }
          >
            <RoverExplorerScene
              mode={mode}
              selectedId={selectedId}
              onSelectComponent={(id) => {
                setSelectedId(id);
              }}
            />
          </Suspense>
        </div>

        <div className="surface-panel space-y-5 rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold text-[var(--accent-text)]">
                {selectedSpec.model}
              </p>
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                {selectedSpec.name}
              </h2>
            </div>
            <StatusBadge
              label={getComponentConnectionStatus(selectedSpec.id)}
              pulse={deviceOnline}
            />
          </div>

          <p className="text-sm leading-relaxed text-[var(--text-muted)]">{selectedSpec.purpose}</p>

          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-4 font-mono text-xs text-[var(--text-primary)]">
            <div>
              <span className="font-semibold text-[var(--accent-text)]">Bus:</span>{" "}
              {selectedSpec.interfaceBus}
            </div>
            <div>
              <span className="font-semibold text-[var(--accent-text)]">Pins:</span>{" "}
              {selectedSpec.pins}
            </div>
            <div>
              <span className="font-semibold text-[var(--accent-text)]">Integration:</span>{" "}
              {selectedSpec.integrationNote}
            </div>
          </div>

          <div>
            <h3 className="font-mono text-xs font-semibold uppercase text-[var(--text-muted)]">
              Technical Specifications
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-muted)]">
              {selectedSpec.specs.map((s) => (
                <li key={s} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-solid)]" />
                  {s}
                </li>
              ))}
            </ul>
          </div>

          {selectedSpec.id === "mpu6050" && (
            <div className="rounded-xl border border-[var(--border-subtle)] p-3 font-mono text-xs">
              <div className="font-semibold text-[var(--accent-text)]">Live IMU Telemetry</div>
              {deviceOnline && primaryDevice?.acceleration ? (
                <div className="mt-1 text-[var(--text-primary)]">
                  Accel (g): X={primaryDevice.acceleration.x.toFixed(2)} Y=
                  {primaryDevice.acceleration.y.toFixed(2)} Z=
                  {primaryDevice.acceleration.z.toFixed(2)}
                </div>
              ) : (
                <div className="mt-1 text-[var(--text-muted)]">
                  DEVICE OFFLINE — no live IMU stream
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center gap-2">
          <Layers className="h-4 w-4 text-[var(--accent-text)]" />
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            All 8 Hardware Modules
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {HARDWARE_COMPONENTS.map((comp) => (
            <button
              key={comp.id}
              type="button"
              onClick={() => {
                setSelectedId(comp.id);
                if (mode === "component" && !comp.glbPath) {
                  setMode("interior");
                }
              }}
              className={`surface-panel flex flex-col items-start rounded-xl p-4 text-left transition ${
                selectedId === comp.id
                  ? "border-[var(--accent-solid)] bg-[var(--accent-soft-bg)]"
                  : "hover:border-[var(--accent-soft-border)]"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <Cpu className="h-4 w-4 text-[var(--accent-text)]" />
                <StatusBadge label={getComponentConnectionStatus(comp.id)} />
              </div>
              <div className="font-display mt-2 text-sm font-semibold text-[var(--text-primary)]">
                {comp.name}
              </div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">{comp.model}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
