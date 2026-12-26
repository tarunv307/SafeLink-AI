import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls, Stars, useGLTF } from "@react-three/drei";
import gsap from "gsap";
import * as THREE from "three";
import { Link } from "react-router-dom";
import { HARDWARE_COMPONENTS } from "../components/HardwareCatalog";
import {
  SceneErrorBoundary,
  Static3DFallback,
  useWebGLAvailable,
} from "./WebGLSupport";

export type CityHeroMode = "city" | "aerial" | "interior" | "exploded";

function resolveComponentFromMeshName(meshName: string): string | null {
  const lower = meshName.toLowerCase();
  for (const comp of HARDWARE_COMPONENTS) {
    if (lower.startsWith(comp.meshPrefix)) return comp.id;
  }
  return null;
}

function AmbientTrafficCar({
  laneX,
  speed,
  offsetZ,
  color,
}: {
  laneX: number;
  speed: number;
  offsetZ: number;
  color: string;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    const z = ((offsetZ + t * speed + 26) % 52) - 26;
    ref.current.position.set(laneX, 0.24, z);
  });

  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[1.0, 0.34, 2.0]} />
        <meshStandardMaterial color={color} metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.22, -0.1]}>
        <boxGeometry args={[0.84, 0.2, 1.05]} />
        <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.15} />
      </mesh>
      <mesh position={[0, 0.0, speed > 0 ? 1.01 : -1.01]}>
        <boxGeometry args={[0.78, 0.08, 0.04]} />
        <meshBasicMaterial color={speed > 0 ? "#70E8FF" : "#FF4757"} />
      </mesh>
    </group>
  );
}

function SmartCityWorld({
  mode,
  selectedPart,
  onSelectPart,
}: {
  mode: CityHeroMode;
  selectedPart: string | null;
  onSelectPart: (id: string) => void;
}) {
  const { scene: roadScene } = useGLTF("/assets/environment/smart-road.glb");
  const { scene: cityScene } = useGLTF("/assets/environment/city-scene.glb");
  const { scene: extScene } = useGLTF("/assets/vehicle/exterior.glb");
  const { scene: intScene } = useGLTF("/assets/vehicle/interior.glb");
  const { scene: expScene } = useGLTF("/assets/vehicle/exploded-view.glb");

  const roverGroupRef = useRef<THREE.Group>(null);
  const gpsPulse1 = useRef<THREE.Mesh>(null);
  const gpsPulse2 = useRef<THREE.Mesh>(null);
  const loraPulseRef = useRef<THREE.Mesh>(null);

  const gatewayPos = useMemo(() => new THREE.Vector3(5.4, 4.75, -5.8), []);

  const activeRoverScene = useMemo(() => {
    const src =
      mode === "interior" ? intScene : mode === "exploded" ? expScene : extScene;
    const cloned = src.clone(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const compId = resolveComponentFromMeshName(mesh.name);
        if (compId && compId === selectedPart) {
          const mat = (mesh.material as THREE.MeshStandardMaterial)?.clone();
          if (mat) {
            mat.emissive = new THREE.Color("#00D9FF");
            mat.emissiveIntensity = 0.75;
            mesh.material = mat;
          }
        }
      }
    });
    return cloned;
  }, [mode, extScene, intScene, expScene, selectedPart]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const driving = mode === "city" || mode === "aerial";
    const zPos = driving ? Math.sin(t * 0.35) * 6.5 : 0;
    const xPos = driving ? -2.0 + Math.sin(t * 0.2) * 0.15 : 0;

    if (roverGroupRef.current) {
      roverGroupRef.current.position.set(xPos, 0.02, zPos);
      roverGroupRef.current.rotation.y = driving ? Math.cos(t * 0.35) * 0.03 : 0.25;
    }

    [gpsPulse1.current, gpsPulse2.current].forEach((ring, idx) => {
      if (!ring) return;
      const phase = (t * 0.75 + idx * 0.5) % 1.0;
      const scale = 1.0 + phase * 1.4;
      ring.scale.set(scale, scale, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.75 * (1 - phase));
    });

    if (loraPulseRef.current && roverGroupRef.current) {
      const u = (t * 0.65) % 1;
      const start = new THREE.Vector3(
        roverGroupRef.current.position.x + 0.3,
        1.2,
        roverGroupRef.current.position.z - 0.45
      );
      const mid = start.clone().lerp(gatewayPos, 0.5).add(new THREE.Vector3(0, 2.2, 0));
      const p1 = start.clone().lerp(mid, u);
      const p2 = mid.clone().lerp(gatewayPos, u);
      loraPulseRef.current.position.copy(p1.lerp(p2, u));
    }
  });

  const loraArc = useMemo(() => {
    const start = new THREE.Vector3(-1.7, 1.2, -0.45);
    const mid = new THREE.Vector3(1.8, 4.8, -2.5);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      pts.push(
        new THREE.Vector3()
          .copy(start)
          .multiplyScalar((1 - u) * (1 - u))
          .addScaledVector(mid, 2 * (1 - u) * u)
          .addScaledVector(gatewayPos, u * u)
      );
    }
    return pts;
  }, [gatewayPos]);

  const handleRoverClick = (e: ThreeEvent<MouseEvent>) => {
    if (mode !== "interior" && mode !== "exploded") return;
    e.stopPropagation();
    const id = resolveComponentFromMeshName(e.object.name);
    if (id) onSelectPart(id);
  };

  return (
    <>
      {(mode === "city" || mode === "aerial") && (
        <>
          <primitive object={roadScene} />
          <primitive object={cityScene} />
          <AmbientTrafficCar laneX={2.1} speed={-5.2} offsetZ={10} color="#1E3A5F" />
          <AmbientTrafficCar laneX={2.1} speed={-5.2} offsetZ={-12} color="#334155" />
          <AmbientTrafficCar laneX={-2.1} speed={4.4} offsetZ={-18} color="#1E293B" />
          <Line points={loraArc} color="#00D9FF" lineWidth={1.8} transparent opacity={0.65} />
          <mesh ref={loraPulseRef}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshBasicMaterial color="#70E8FF" />
          </mesh>
          <Html position={[gatewayPos.x, gatewayPos.y + 0.65, gatewayPos.z]} center distanceFactor={14}>
            <div className="whitespace-nowrap rounded border border-[#16C7C2]/60 bg-[#071426]/90 px-2 py-0.5 font-mono text-[10px] text-[#16C7C2]">
              RA-02 LoRa Gateway
            </div>
          </Html>
        </>
      )}

      {(mode === "interior" || mode === "exploded") && (
        <gridHelper args={[8, 24, "#00D9FF", "#122B4A"]} position={[0, -0.02, 0]} />
      )}

      <group ref={roverGroupRef} onClick={handleRoverClick}>
        <primitive object={activeRoverScene} />
        <mesh ref={gpsPulse1} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.05, 1.15, 36]} />
          <meshBasicMaterial color="#00D9FF" transparent opacity={0.65} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={gpsPulse2} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.05, 1.15, 36]} />
          <meshBasicMaterial color="#16C7C2" transparent opacity={0.45} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {mode === "exploded" && (
        <group rotation={[0, 0.25, 0]}>
          {[
            { id: "esp32", label: "ESP32 DevKit V1", pos: [0.0, 1.24, 0.05] as [number, number, number] },
            { id: "mpu6050", label: "MPU6050 IMU", pos: [-0.52, 1.18, 0.15] as [number, number, number] },
            { id: "ra02", label: "RA-02 LoRa", pos: [0.52, 1.18, 0.18] as [number, number, number] },
            { id: "neo6m", label: "NEO-6M GPS", pos: [-0.46, 1.18, 0.60] as [number, number, number] },
            { id: "l298n", label: "L298N Driver", pos: [-0.26, 0.72, -0.35] as [number, number, number] },
          ].map((item) => (
            <Html key={item.id} position={item.pos} center distanceFactor={6}>
              <button
                type="button"
                onClick={() => onSelectPart(item.id)}
                className={`rounded border px-2 py-0.5 font-mono text-[10px] shadow transition ${
                  selectedPart === item.id
                    ? "border-[#00D9FF] bg-[#00D9FF] font-bold text-[#071426]"
                    : "border-[#00D9FF]/60 bg-[#071426]/90 text-[#70E8FF]"
                }`}
              >
                {item.label}
              </button>
            </Html>
          ))}
        </group>
      )}
    </>
  );
}

function CameraController({ mode }: { mode: CityHeroMode }) {
  const { camera } = useThree();
  useEffect(() => {
    const presets: Record<CityHeroMode, [number, number, number]> = {
      city: [4.8, 3.2, 8.2],
      aerial: [11.5, 9.5, 13.5],
      interior: [1.9, 2.0, 2.1],
      exploded: [2.7, 2.3, 3.0],
    };
    const [x, y, z] = presets[mode];
    gsap.to(camera.position, { x, y, z, duration: 1.15, ease: "power2.out" });
  }, [camera, mode]);
  return null;
}

export const HeroCityScene: React.FC = () => {
  const webgl = useWebGLAvailable();
  const [mode, setMode] = useState<CityHeroMode>("city");
  const [selectedPart, setSelectedPart] = useState<string | null>("esp32");

  const partSpec = useMemo(
    () => HARDWARE_COMPONENTS.find((c) => c.id === selectedPart) || null,
    [selectedPart]
  );

  if (!webgl) {
    return (
      <Static3DFallback
        title="SafeLink AI — Smart City Emergency Rover"
        subtitle="WebGL is unavailable on this device; displaying static SafeLink AI concept render."
      />
    );
  }

  return (
    <SceneErrorBoundary
      fallback={
        <Static3DFallback
          title="SafeLink AI — Smart City Emergency Rover"
          subtitle="Interactive 3D fallback active."
        />
      }
    >
      <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[#0096C7]/35 bg-[#071426] shadow-2xl">
        {/* Top Interactive Mode Bar */}
        <div className="absolute left-3 right-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#70E8FF]/25 bg-[#071426]/85 p-1 backdrop-blur">
            {(
              [
                ["city", "Smart City"],
                ["aerial", "City Aerial"],
                ["interior", "Interior Cutaway"],
                ["exploded", "Exploded View"],
              ] as [CityHeroMode, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                  mode === key
                    ? "bg-[#00D9FF] text-[#071426]"
                    : "text-[#CBD5E1] hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="hidden rounded-lg border border-[#70E8FF]/25 bg-[#071426]/80 px-2.5 py-1 font-mono text-[10px] text-[#70E8FF] backdrop-blur sm:inline-block">
            3D Smart City · Drag to rotate · Scroll to zoom
          </span>
        </div>

        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center font-mono text-sm text-[#70E8FF]">
              Loading 3D SafeLink Smart City World...
            </div>
          }
        >
          <Canvas dpr={[1, 1.75]} camera={{ fov: 46, near: 0.1, far: 160, position: [4.8, 3.2, 8.2] }}>
            <color attach="background" args={["#06101F"]} />
            <fog attach="fog" args={["#06101F", 18, 52]} />
            <Stars radius={45} depth={25} count={800} factor={2.5} saturation={0} fade speed={0.4} />
            <ambientLight intensity={0.85} color="#CBE6FF" />
            <directionalLight position={[10, 18, 12]} intensity={1.75} color="#FFFFFF" />
            <pointLight position={[-4, 6, 4]} intensity={1.2} color="#00D9FF" />
            <pointLight position={[5.4, 5, -5.8]} intensity={1.0} color="#16C7C2" />
            <CameraController mode={mode} />
            <SmartCityWorld
              mode={mode}
              selectedPart={selectedPart}
              onSelectPart={setSelectedPart}
            />
            <OrbitControls
              enablePan
              minDistance={1.4}
              maxDistance={26}
              maxPolarAngle={Math.PI / 2.08}
              autoRotate={mode === "city" || mode === "aerial"}
              autoRotateSpeed={0.28}
            />
          </Canvas>
        </Suspense>

        {(mode === "interior" || mode === "exploded") && partSpec && (
          <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00D9FF]/45 bg-[#071426]/90 px-4 py-2.5 text-xs text-white backdrop-blur">
            <div>
              <span className="font-mono text-[10px] uppercase text-[#00D9FF]">
                {partSpec.model}
              </span>
              <div className="font-display font-semibold">{partSpec.name}</div>
              <div className="text-[11px] text-[#A8B5C7]">{partSpec.pins}</div>
            </div>
            <Link
              to={`/hardware?part=${partSpec.id}`}
              className="rounded-lg bg-[#00D9FF] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#071426]"
            >
              Inspect Module →
            </Link>
          </div>
        )}
      </div>
    </SceneErrorBoundary>
  );
};
