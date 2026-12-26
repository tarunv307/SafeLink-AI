import React, { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import {
  SceneErrorBoundary,
  Static3DFallback,
  useWebGLAvailable,
} from "./WebGLSupport";

interface NetworkTopologyProps {
  nodeOnline: boolean;
  gatewayOnline: boolean;
  databaseStatus: string;
}

const TopologyNodes: React.FC<NetworkTopologyProps> = ({
  nodeOnline,
  gatewayOnline,
  databaseStatus,
}) => {
  const pulse1 = useRef<THREE.Mesh>(null);
  const pulse2 = useRef<THREE.Mesh>(null);

  const pNode = useMemo(() => new THREE.Vector3(-3.2, 0.2, 0), []);
  const pGateway = useMemo(() => new THREE.Vector3(0, 0.7, 0), []);
  const pCloud = useMemo(() => new THREE.Vector3(3.2, 0.2, 0), []);

  const loraLine = useMemo(() => [pNode, pGateway], [pNode, pGateway]);
  const wifiLine = useMemo(() => [pGateway, pCloud], [pGateway, pCloud]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (pulse1.current) {
      pulse1.current.visible = nodeOnline && gatewayOnline;
      if (pulse1.current.visible) {
        pulse1.current.position.lerpVectors(pNode, pGateway, (t * 0.7) % 1);
      }
    }
    if (pulse2.current) {
      pulse2.current.visible = gatewayOnline;
      if (pulse2.current.visible) {
        pulse2.current.position.lerpVectors(pGateway, pCloud, ((t * 0.7) + 0.4) % 1);
      }
    }
  });

  return (
    <>
      <gridHelper args={[10, 20, "#00D9FF", "#0E2440"]} position={[0, -0.8, 0]} />

      {/* Accident Node */}
      <group position={pNode}>
        <mesh>
          <boxGeometry args={[0.9, 0.5, 0.9]} />
          <meshStandardMaterial
            color={nodeOnline ? "#00D9FF" : "#334155"}
            emissive={nodeOnline ? "#00D9FF" : "#000000"}
            emissiveIntensity={nodeOnline ? 0.5 : 0}
          />
        </mesh>
        <Html position={[0, 0.65, 0]} center>
          <div className="whitespace-nowrap rounded border border-[#70E8FF]/40 bg-[#071426]/90 px-2 py-1 text-center font-mono text-[10px] text-white">
            Accident Node
            <div className={nodeOnline ? "text-[#16C7C2]" : "text-[#A8B5C7]"}>
              {nodeOnline ? "ONLINE" : "OFFLINE"}
            </div>
          </div>
        </Html>
      </group>

      {/* LoRa Gateway */}
      <group position={pGateway}>
        <mesh>
          <cylinderGeometry args={[0.35, 0.5, 0.95, 16]} />
          <meshStandardMaterial
            color={gatewayOnline ? "#16C7C2" : "#334155"}
            emissive={gatewayOnline ? "#16C7C2" : "#000000"}
            emissiveIntensity={gatewayOnline ? 0.45 : 0}
          />
        </mesh>
        <Html position={[0, 0.8, 0]} center>
          <div className="whitespace-nowrap rounded border border-[#70E8FF]/40 bg-[#071426]/90 px-2 py-1 text-center font-mono text-[10px] text-white">
            RA-02 Gateway
            <div className={gatewayOnline ? "text-[#16C7C2]" : "text-[#A8B5C7]"}>
              {gatewayOnline ? "ONLINE" : "OFFLINE"}
            </div>
          </div>
        </Html>
      </group>

      {/* FastAPI + Firebase Cloud */}
      <group position={pCloud}>
        <mesh>
          <octahedronGeometry args={[0.55, 0]} />
          <meshStandardMaterial color="#00D9FF" emissive="#00D9FF" emissiveIntensity={0.35} />
        </mesh>
        <Html position={[0, 0.8, 0]} center>
          <div className="whitespace-nowrap rounded border border-[#70E8FF]/40 bg-[#071426]/90 px-2 py-1 text-center font-mono text-[10px] text-white">
            FastAPI + DB
            <div className="text-[#70E8FF]">{databaseStatus}</div>
          </div>
        </Html>
      </group>

      <Line
        points={loraLine}
        color={nodeOnline && gatewayOnline ? "#00D9FF" : "#475569"}
        lineWidth={2}
        dashed={!nodeOnline || !gatewayOnline}
      />
      <Line
        points={wifiLine}
        color={gatewayOnline ? "#16C7C2" : "#475569"}
        lineWidth={2}
        dashed={!gatewayOnline}
      />

      <mesh ref={pulse1}>
        <sphereGeometry args={[0.1, 12, 12]} />
        <meshBasicMaterial color="#70E8FF" />
      </mesh>
      <mesh ref={pulse2}>
        <sphereGeometry args={[0.1, 12, 12]} />
        <meshBasicMaterial color="#16C7C2" />
      </mesh>
    </>
  );
};

export const NetworkTopologyScene: React.FC<NetworkTopologyProps> = (props) => {
  const webgl = useWebGLAvailable();
  if (!webgl) {
    return (
      <Static3DFallback
        title="LoRa Network Topology"
        subtitle="Node ↔ Gateway ↔ FastAPI/Firebase architecture view."
        imageSrc="/assets/images/architecture.webp"
      />
    );
  }

  return (
    <SceneErrorBoundary
      fallback={
        <Static3DFallback
          title="LoRa Network Topology"
          subtitle="Topology fallback active."
          imageSrc="/assets/images/architecture.webp"
        />
      }
    >
      <div className="h-full w-full overflow-hidden rounded-2xl border border-[#70E8FF]/20 bg-[#071426]">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center font-mono text-sm text-[#70E8FF]">
              Loading 3D Network Topology...
            </div>
          }
        >
          <Canvas dpr={[1, 1.5]} camera={{ fov: 42, position: [0, 2.2, 6.2] }}>
            <color attach="background" args={["#071426"]} />
            <ambientLight intensity={0.9} />
            <directionalLight position={[4, 6, 4]} intensity={1.4} />
            <TopologyNodes {...props} />
            <OrbitControls enablePan={false} minDistance={3.5} maxDistance={10} />
          </Canvas>
        </Suspense>
      </div>
    </SceneErrorBoundary>
  );
};
