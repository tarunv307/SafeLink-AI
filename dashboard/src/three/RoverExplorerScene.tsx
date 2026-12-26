import React, { Suspense, useEffect, useMemo } from "react";
import { Canvas, ThreeEvent, useThree } from "@react-three/fiber";
import { Html, OrbitControls, useGLTF } from "@react-three/drei";
import gsap from "gsap";
import * as THREE from "three";
import { HARDWARE_COMPONENTS } from "../components/HardwareCatalog";
import {
  SceneErrorBoundary,
  Static3DFallback,
  useWebGLAvailable,
} from "./WebGLSupport";

export type RoverViewMode = "exterior" | "interior" | "exploded" | "component";

interface RoverExplorerProps {
  mode: RoverViewMode;
  selectedId: string | null;
  onSelectComponent: (componentId: string) => void;
}

function resolveComponentFromMeshName(meshName: string): string | null {
  const lower = meshName.toLowerCase();
  for (const comp of HARDWARE_COMPONENTS) {
    if (lower.startsWith(comp.meshPrefix)) {
      return comp.id;
    }
  }
  return null;
}

const GLBModel: React.FC<{
  url: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}> = ({ url, selectedId, onSelect }) => {
  const gltf = useGLTF(url);
  const cloned = useMemo(() => gltf.scene.clone(true), [gltf.scene]);

  useEffect(() => {
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const compId = resolveComponentFromMeshName(mesh.name);
        const mat = (mesh.material as THREE.MeshStandardMaterial)?.clone();
        if (mat) {
          if (compId && compId === selectedId) {
            mat.emissive = new THREE.Color("#00D9FF");
            mat.emissiveIntensity = 0.65;
          }
          mesh.material = mat;
        }
      }
    });
  }, [cloned, selectedId]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const id = resolveComponentFromMeshName(e.object.name);
    if (id) {
      onSelect(id);
    }
  };

  return <primitive object={cloned} onClick={handleClick} />;
};

const CameraAnimator: React.FC<{ mode: RoverViewMode }> = ({ mode }) => {
  const { camera } = useThree();
  useEffect(() => {
    const targets: Record<RoverViewMode, [number, number, number]> = {
      exterior: [2.4, 1.5, 2.7],
      interior: [1.8, 1.9, 1.9],
      exploded: [2.8, 2.2, 3.0],
      component: [0.65, 0.55, 0.75],
    };
    const [x, y, z] = targets[mode];
    gsap.to(camera.position, { x, y, z, duration: 0.9, ease: "power2.out" });
  }, [camera, mode]);
  return null;
};

export const RoverExplorerScene: React.FC<RoverExplorerProps> = ({
  mode,
  selectedId,
  onSelectComponent,
}) => {
  const webgl = useWebGLAvailable();

  const selectedSpec = useMemo(
    () => HARDWARE_COMPONENTS.find((c) => c.id === selectedId) || null,
    [selectedId]
  );

  const modelUrl = useMemo(() => {
    if (mode === "component" && selectedSpec?.glbPath) {
      return selectedSpec.glbPath;
    }
    if (mode === "interior") return "/assets/vehicle/interior.glb";
    if (mode === "exploded") return "/assets/vehicle/exploded-view.glb";
    return "/assets/vehicle/exterior.glb";
  }, [mode, selectedSpec]);

  if (!webgl) {
    return (
      <Static3DFallback
        title="SafeLink AI Hardware Cutaway"
        subtitle="WebGL is unavailable; inspect component specifications in the side panel."
        imageSrc="/assets/images/architecture.webp"
      />
    );
  }

  return (
    <SceneErrorBoundary
      fallback={
        <Static3DFallback
          title="SafeLink AI Hardware Cutaway"
          subtitle="3D scene fallback active."
          imageSrc="/assets/images/architecture.webp"
        />
      }
    >
      <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[#70E8FF]/20 bg-[#071426]">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center font-mono text-sm text-[#70E8FF]">
              Loading 3D Hardware Assembly...
            </div>
          }
        >
          <Canvas dpr={[1, 1.75]} camera={{ fov: 42, position: [2.2, 1.6, 2.4] }}>
            <color attach="background" args={["#071426"]} />
            <ambientLight intensity={0.95} color="#CBE9FF" />
            <directionalLight position={[4, 7, 5]} intensity={1.7} color="#FFFFFF" />
            <pointLight position={[-3, 3, -2]} intensity={0.9} color="#00D9FF" />
            <gridHelper args={[6, 18, "#00D9FF", "#122B4A"]} position={[0, -0.02, 0]} />
            <CameraAnimator mode={mode} />
            <GLBModel url={modelUrl} selectedId={selectedId} onSelect={onSelectComponent} />

            {mode === "exploded" && (
              <group>
                <Html position={[0.0, 1.18, 0.05]} center distanceFactor={5}>
                  <button
                    type="button"
                    onClick={() => onSelectComponent("esp32")}
                    className="rounded border border-[#00D9FF]/60 bg-[#071426]/90 px-2 py-0.5 font-mono text-[10px] text-[#70E8FF] shadow"
                  >
                    ESP32 DevKit V1
                  </button>
                </Html>
                <Html position={[-0.48, 1.14, 0.15]} center distanceFactor={5}>
                  <button
                    type="button"
                    onClick={() => onSelectComponent("mpu6050")}
                    className="rounded border border-[#00D9FF]/60 bg-[#071426]/90 px-2 py-0.5 font-mono text-[10px] text-[#70E8FF] shadow"
                  >
                    MPU6050
                  </button>
                </Html>
                <Html position={[0.48, 1.14, 0.18]} center distanceFactor={5}>
                  <button
                    type="button"
                    onClick={() => onSelectComponent("ra02")}
                    className="rounded border border-[#00D9FF]/60 bg-[#071426]/90 px-2 py-0.5 font-mono text-[10px] text-[#70E8FF] shadow"
                  >
                    RA-02 LoRa
                  </button>
                </Html>
                <Html position={[-0.42, 1.14, 0.58]} center distanceFactor={5}>
                  <button
                    type="button"
                    onClick={() => onSelectComponent("neo6m")}
                    className="rounded border border-[#00D9FF]/60 bg-[#071426]/90 px-2 py-0.5 font-mono text-[10px] text-[#70E8FF] shadow"
                  >
                    NEO-6M GPS
                  </button>
                </Html>
                <Html position={[-0.25, 0.68, -0.35]} center distanceFactor={5}>
                  <button
                    type="button"
                    onClick={() => onSelectComponent("l298n")}
                    className="rounded border border-[#00D9FF]/60 bg-[#071426]/90 px-2 py-0.5 font-mono text-[10px] text-[#70E8FF] shadow"
                  >
                    L298N Driver
                  </button>
                </Html>
              </group>
            )}

            <OrbitControls enablePan={false} minDistance={0.45} maxDistance={6.5} />
          </Canvas>
        </Suspense>
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-[#071426]/85 px-3 py-1.5 font-mono text-[11px] text-[#A8B5C7]">
          Click any hardware module in 3D or the parts list to inspect specs &amp; pinout
        </div>
      </div>
    </SceneErrorBoundary>
  );
};
