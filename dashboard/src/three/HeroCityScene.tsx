import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF, Line } from "@react-three/drei";
import gsap from "gsap";
import * as THREE from "three";
import {
  SceneErrorBoundary,
  Static3DFallback,
  useWebGLAvailable,
} from "./WebGLSupport";

function AnimatedRoverAndLinks() {
  const { scene: roadScene } = useGLTF("/assets/environment/smart-road.glb");
  const { scene: cityScene } = useGLTF("/assets/environment/city-scene.glb");
  const { scene: roverScene } = useGLTF("/assets/vehicle/exterior.glb");

  const roverRef = useRef<THREE.Group>(null);
  const pulseRingRef = useRef<THREE.Mesh>(null);
  const packetDotRef = useRef<THREE.Mesh>(null);

  const gatewayPos = useMemo(() => new THREE.Vector3(3.6, 3.6, -2.0), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const zPos = Math.sin(t * 0.45) * 4.5;
    const xPos = -0.9 + Math.sin(t * 0.25) * 0.25;

    if (roverRef.current) {
      roverRef.current.position.set(xPos, 0.02, zPos);
      roverRef.current.rotation.y = Math.cos(t * 0.45) * 0.04;
    }

    if (pulseRingRef.current) {
      const s = 1 + ((t * 0.8) % 1.4);
      pulseRingRef.current.scale.set(s, s, 1);
      const mat = pulseRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.75 - ((t * 0.8) % 1.4) * 0.5);
    }

    if (packetDotRef.current && roverRef.current) {
      const u = (t * 0.55) % 1;
      const start = new THREE.Vector3(
        roverRef.current.position.x + 0.28,
        1.1,
        roverRef.current.position.z - 0.45
      );
      const mid = start.clone().lerp(gatewayPos, 0.5).add(new THREE.Vector3(0, 1.4, 0));
      const p1 = start.clone().lerp(mid, u);
      const p2 = mid.clone().lerp(gatewayPos, u);
      packetDotRef.current.position.copy(p1.lerp(p2, u));
    }
  });

  const linkPoints = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const start = new THREE.Vector3(-0.62, 1.1, -0.45);
    const mid = new THREE.Vector3(1.5, 3.6, -1.2);
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const p = new THREE.Vector3()
        .copy(start)
        .multiplyScalar((1 - u) * (1 - u))
        .addScaledVector(mid, 2 * (1 - u) * u)
        .addScaledVector(gatewayPos, u * u);
      pts.push(p);
    }
    return pts;
  }, [gatewayPos]);

  return (
    <>
      <primitive object={roadScene} />
      <primitive object={cityScene} />

      <group ref={roverRef}>
        <primitive object={roverScene} />
        {/* Animated GPS Location Ring around Rover */}
        <mesh ref={pulseRingRef} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.95, 1.06, 36]} />
          <meshBasicMaterial color="#00D9FF" transparent opacity={0.6} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Roadside Gateway Beacon */}
      <mesh position={[gatewayPos.x, gatewayPos.y, gatewayPos.z]}>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshBasicMaterial color="#16C7C2" />
      </mesh>

      {/* Glowing Cyan LoRa Arc + Moving Packet Pulse */}
      <Line points={linkPoints} color="#00D9FF" lineWidth={1.6} transparent opacity={0.65} />
      <mesh ref={packetDotRef}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshBasicMaterial color="#70E8FF" />
      </mesh>
    </>
  );
}

function CameraRig() {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(6.4, 3.8, 7.6);
    gsap.to(camera.position, {
      x: 4.5,
      y: 2.7,
      z: 5.8,
      duration: 2.2,
      ease: "power2.out",
    });
  }, [camera]);
  return null;
}

export const HeroCityScene: React.FC = () => {
  const webgl = useWebGLAvailable();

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
      <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[#70E8FF]/20 bg-[#071426]">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center text-sm font-mono text-[#70E8FF]">
              Loading 3D SafeLink City Environment...
            </div>
          }
        >
          <Canvas dpr={[1, 1.75]} camera={{ fov: 45, near: 0.1, far: 120 }}>
            <color attach="background" args={["#071426"]} />
            <fog attach="fog" args={["#071426", 12, 34]} />
            <ambientLight intensity={0.75} color="#A8D8FF" />
            <directionalLight position={[6, 12, 8]} intensity={1.6} color="#FFFFFF" />
            <pointLight position={[-4, 5, 3]} intensity={1.1} color="#00D9FF" />
            <CameraRig />
            <AnimatedRoverAndLinks />
            <OrbitControls
              enablePan={false}
              minDistance={3.2}
              maxDistance={12}
              maxPolarAngle={Math.PI / 2.15}
              autoRotate
              autoRotateSpeed={0.35}
            />
          </Canvas>
        </Suspense>
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-[#071426]/80 px-3 py-1.5 font-mono text-[11px] text-[#70E8FF] backdrop-blur">
          Drag to orbit · Scroll to zoom · Conceptual 3D Rover &amp; LoRa Link
        </div>
      </div>
    </SceneErrorBoundary>
  );
};
