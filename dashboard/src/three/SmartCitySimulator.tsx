import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, useGLTF } from "@react-three/drei";
import gsap from "gsap";
import * as THREE from "three";
import {
  SceneErrorBoundary,
  Static3DFallback,
  useWebGLAvailable,
} from "./WebGLSupport";

export type CityLightingMode = "day" | "night";
export type CityCameraPreset = "overview" | "topdown" | "follow" | "reset";

export interface RoverSimState {
  running: boolean;
  eStopped: boolean;
  speed: number;
  headingRad: number;
  x: number;
  z: number;
  selected: boolean;
}

interface SimulatorProps {
  lighting: CityLightingMode;
  cameraPreset: CityCameraPreset;
  showLabels: boolean;
  driveCommand: { forward: number; turn: number };
  running: boolean;
  eStopped: boolean;
  resetSignal: number;
  onSimUpdate: (state: RoverSimState) => void;
  onSelectRover: (selected: boolean) => void;
  roverSelected: boolean;
}

// Blender (x, y, z) exported with Y-up maps to Three.js (x, z, -y)
const GATEWAY_POS = new THREE.Vector3(7.8, 8.2, -8.4);

const CityAndRoverRig: React.FC<{
  cameraPreset: CityCameraPreset;
  showLabels: boolean;
  driveCommand: { forward: number; turn: number };
  running: boolean;
  eStopped: boolean;
  resetSignal: number;
  onSimUpdate: (state: RoverSimState) => void;
  onSelectRover: (selected: boolean) => void;
  roverSelected: boolean;
}> = ({
  cameraPreset,
  showLabels,
  driveCommand,
  running,
  eStopped,
  resetSignal,
  onSimUpdate,
  onSelectRover,
  roverSelected,
}) => {
  const { scene: cityScene } = useGLTF("/models/smart-city.glb");
  const { scene: roverSceneRaw } = useGLTF("/models/rover.glb");
  const { camera } = useThree();

  const roverClone = useMemo(() => roverSceneRaw.clone(true), [roverSceneRaw]);
  const wheelMeshes = useMemo(() => {
    const wheels: THREE.Object3D[] = [];
    roverClone.traverse((obj) => {
      if (obj.name.toLowerCase().includes("wheel_") && obj.name.toLowerCase().includes("tire")) {
        wheels.push(obj);
      }
    });
    return wheels;
  }, [roverClone]);

  const roverRef = useRef<THREE.Group>(null);
  const pulseRingRef = useRef<THREE.Mesh>(null);
  const packetDotRef = useRef<THREE.Mesh>(null);
  const simRef = useRef({ x: -2.75, z: 18.0, heading: 0.0, speed: 0.0, lastReport: 0 });
  const arcLinePts = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) pts.push(new THREE.Vector3());
    return pts;
  }, []);
  const [arcVersion, setArcVersion] = useState(0);

  // Reset rover position on resetSignal change
  useEffect(() => {
    simRef.current = { x: -2.75, z: 18.0, heading: 0.0, speed: 0.0, lastReport: 0 };
    if (roverRef.current) {
      roverRef.current.position.set(-2.75, 0.05, 18.0);
      roverRef.current.rotation.y = 0;
    }
    onSimUpdate({
      running: false,
      eStopped: false,
      speed: 0,
      headingRad: 0,
      x: -2.75,
      z: 18.0,
      selected: roverSelected,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  // Camera preset transitions
  useEffect(() => {
    if (cameraPreset === "overview" || cameraPreset === "reset") {
      gsap.to(camera.position, { x: 24, y: 19, z: 32, duration: 1.0, ease: "power2.out" });
    } else if (cameraPreset === "topdown") {
      gsap.to(camera.position, { x: 0.1, y: 58, z: 0.1, duration: 1.0, ease: "power2.out" });
    }
  }, [camera, cameraPreset]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = simRef.current;

    if (eStopped) {
      s.speed = 0;
    } else if (driveCommand.forward !== 0) {
      s.speed = driveCommand.forward * 7.5;
      s.heading += driveCommand.turn * 1.45 * dt;
    } else if (running) {
      s.speed = 5.2;
      // Gentle loop along main avenue
      if (s.z < -28) s.heading = Math.PI;
      if (s.z > 28) s.heading = 0;
    } else {
      s.speed *= 0.85;
      if (Math.abs(s.speed) < 0.05) s.speed = 0;
    }

    if (s.speed !== 0) {
      s.x -= Math.sin(s.heading) * s.speed * dt;
      s.z -= Math.cos(s.heading) * s.speed * dt;
      s.x = THREE.MathUtils.clamp(s.x, -48, 48);
      s.z = THREE.MathUtils.clamp(s.z, -48, 48);
      wheelMeshes.forEach((w) => {
        w.rotation.x -= s.speed * dt * 2.5;
      });
    }

    if (roverRef.current) {
      roverRef.current.position.set(s.x, 0.05, s.z);
      roverRef.current.rotation.y = s.heading;
    }

    if (cameraPreset === "follow" && roverRef.current) {
      const targetCam = new THREE.Vector3(
        s.x + Math.sin(s.heading) * 6.5,
        3.6,
        s.z + Math.cos(s.heading) * 6.5
      );
      camera.position.lerp(targetCam, 0.08);
      camera.lookAt(s.x, 0.6, s.z);
    }

    // GPS pulse ring animation
    const t = clock.getElapsedTime();
    if (pulseRingRef.current) {
      const phase = (t * 0.8) % 1.0;
      const sc = 1 + phase * 1.4;
      pulseRingRef.current.scale.set(sc, sc, 1);
      (pulseRingRef.current.material as THREE.MeshBasicMaterial).opacity =
        Math.max(0, 0.7 * (1 - phase));
    }

    // Moving LoRa RF packet pulse dot between rover antenna & LoRa gateway tower
    if (packetDotRef.current) {
      const start = new THREE.Vector3(s.x + 0.3, 1.25, s.z);
      const mid = start.clone().lerp(GATEWAY_POS, 0.5).add(new THREE.Vector3(0, 4.5, 0));
      const u = (t * 0.55) % 1.0;
      const p1 = start.clone().lerp(mid, u);
      const p2 = mid.clone().lerp(GATEWAY_POS, u);
      packetDotRef.current.position.copy(p1.lerp(p2, u));

      for (let i = 0; i <= 20; i++) {
        const ui = i / 20;
        arcLinePts[i]
          .copy(start)
          .multiplyScalar((1 - ui) * (1 - ui))
          .addScaledVector(mid, 2 * (1 - ui) * ui)
          .addScaledVector(GATEWAY_POS, ui * ui);
      }
      if (Math.floor(t * 6) !== s.lastReport) {
        s.lastReport = Math.floor(t * 6);
        setArcVersion((v) => v + 1);
        onSimUpdate({
          running,
          eStopped,
          speed: s.speed,
          headingRad: s.heading,
          x: s.x,
          z: s.z,
          selected: roverSelected,
        });
      }
    }
  });

  return (
    <>
      <primitive object={cityScene} />

      <group
        ref={roverRef}
        position={[-2.75, 0.05, 18.0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRover(!roverSelected);
        }}
      >
        <primitive object={roverClone} />
        <mesh ref={pulseRingRef} position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.1, 1.25, 36]} />
          <meshBasicMaterial
            color={eStopped ? "#EF4444" : roverSelected ? "#00D9FF" : "#14B8A6"}
            transparent
            opacity={0.65}
            side={THREE.DoubleSide}
          />
        </mesh>
        {roverSelected && (
          <Html position={[0, 1.85, 0]} center distanceFactor={14}>
            <div className="whitespace-nowrap rounded-lg border border-[#00D9FF] bg-[#071426]/92 px-2.5 py-1 font-mono text-[10px] text-white shadow">
              SafeLink 4WD Rover · <span className="text-[#00D9FF]">SIMULATED</span>
            </div>
          </Html>
        )}
      </group>

      <Line
        key={arcVersion}
        points={arcLinePts}
        color={eStopped ? "#EF4444" : "#00D9FF"}
        lineWidth={1.6}
        transparent
        opacity={0.55}
      />
      <mesh ref={packetDotRef}>
        <sphereGeometry args={[0.18, 12, 12]} />
        <meshBasicMaterial color={eStopped ? "#EF4444" : "#70E8FF"} />
      </mesh>

      {showLabels && (
        <>
          {[
            { label: "Hospital", pos: [18, 17, -18] as [number, number, number], cls: "text-red-400 border-red-400/60" },
            { label: "Emergency Station", pos: [17, 9, 17] as [number, number, number], cls: "text-cyan-300 border-cyan-400/60" },
            { label: "Police Station", pos: [-18.5, 11.5, -17.5] as [number, number, number], cls: "text-sky-300 border-sky-400/60" },
            { label: "LoRa Gateway", pos: [7.8, 10.2, -8.4] as [number, number, number], cls: "text-teal-300 border-teal-400/60" },
          ].map((lm) => (
            <Html key={lm.label} position={lm.pos} center distanceFactor={28}>
              <div
                className={`whitespace-nowrap rounded border bg-[#071426]/85 px-2 py-0.5 font-mono text-[10px] font-semibold ${lm.cls}`}
              >
                {lm.label}
              </div>
            </Html>
          ))}
        </>
      )}
    </>
  );
};

export const SmartCitySimulator: React.FC<SimulatorProps> = ({ lighting, ...rest }) => {
  const webgl = useWebGLAvailable();
  const isDay = lighting === "day";

  if (!webgl) {
    return (
      <Static3DFallback
        title="SafeLink AI 3D Smart City"
        subtitle="WebGL is unavailable on this device; displaying static SafeLink AI concept render."
      />
    );
  }

  return (
    <SceneErrorBoundary
      fallback={
        <Static3DFallback
          title="SafeLink AI 3D Smart City"
          subtitle="3D viewport error fallback active."
        />
      }
    >
      <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#071426]">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center font-mono text-sm text-[#70E8FF]">
              Loading Blender 5.2 Smart City GLB (640 KB)...
            </div>
          }
        >
          <Canvas
            shadows
            dpr={[1, 1.75]}
            camera={{ fov: 46, near: 0.2, far: 240, position: [24, 19, 32] }}
          >
            <color attach="background" args={[isDay ? "#CBE3F7" : "#071426"]} />
            <fog attach="fog" args={[isDay ? "#CBE3F7" : "#071426", 55, 145]} />
            <hemisphereLight
              args={[isDay ? "#E0F2FE" : "#38BDF8", isDay ? "#64748B" : "#071426", isDay ? 1.1 : 0.45]}
            />
            <directionalLight
              position={[36, 48, 28]}
              intensity={isDay ? 2.1 : 0.75}
              color={isDay ? "#FFF7ED" : "#93C5FD"}
              castShadow
              shadow-mapSize={[1024, 1024]}
            />
            {!isDay && (
              <pointLight position={[7.8, 9, -8.4]} intensity={2.2} color="#14B8A6" distance={28} />
            )}
            <CityAndRoverRig {...rest} />
            <OrbitControls
              enablePan
              enableZoom
              minDistance={4}
              maxDistance={95}
              maxPolarAngle={Math.PI / 2.05}
            />
          </Canvas>
        </Suspense>
      </div>
    </SceneErrorBoundary>
  );
};
