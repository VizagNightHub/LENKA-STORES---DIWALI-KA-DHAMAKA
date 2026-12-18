"use client";

import React, { Component, Suspense, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Float, OrbitControls, useGLTF } from "@react-three/drei";
import type { Group, Mesh } from "three";

interface Gani3DAvatarProps {
  modelUrl?: string;
  isSpeaking?: boolean;
  isListening?: boolean;
  hasAlerts?: boolean;
  onTapBody?: () => void;
}

class ModelErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function GlbBody({
  url,
  isSpeaking,
  isListening,
}: {
  url: string;
  isSpeaking?: boolean;
  isListening?: boolean;
}) {
  const gltf = useGLTF(url);
  const groupRef = useRef<Group>(null);

  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.getElapsedTime();
    // Subtle alive breathing + talking bounce
    const bounce = isSpeaking ? Math.sin(t * 14) * 0.045 : Math.sin(t * 2) * 0.02;
    groupRef.current.position.y = -1.1 + bounce;
    const baseScale = isListening ? 1.04 : 1;
    const talkScale = isSpeaking ? 1 + Math.sin(t * 12) * 0.025 : baseScale;
    groupRef.current.scale.setScalar(talkScale);
  });

  return (
    <group ref={groupRef}>
      <primitive object={gltf.scene} />
    </group>
  );
}

function HoloFallbackBody({
  isSpeaking,
  isListening,
  hasAlerts,
}: {
  isSpeaking?: boolean;
  isListening?: boolean;
  hasAlerts?: boolean;
}) {
  const coreRef = useRef<Mesh>(null);
  const ring1Ref = useRef<Mesh>(null);
  const ring2Ref = useRef<Mesh>(null);

  const color = hasAlerts
    ? "#FFD54A"
    : isListening
    ? "#38BDF8"
    : isSpeaking
    ? "#E879F9"
    : "#C084FC";

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (coreRef.current) {
      coreRef.current.rotation.y = t * 0.65;
      coreRef.current.rotation.x = Math.sin(t * 0.5) * 0.25;
      const pulse = isSpeaking
        ? 1 + Math.sin(t * 16) * 0.12
        : isListening
        ? 1.08 + Math.sin(t * 6) * 0.06
        : 1 + Math.sin(t * 2.2) * 0.04;
      coreRef.current.scale.setScalar(pulse);
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = t * 0.8;
      ring1Ref.current.rotation.x = Math.PI / 2.6;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.z = -t * 0.55;
      ring2Ref.current.rotation.y = Math.PI / 3;
    }
  });

  return (
    <Float speed={2.2} rotationIntensity={0.4} floatIntensity={0.6}>
      <group>
        {/* Central Core */}
        <mesh ref={coreRef}>
          <icosahedronGeometry args={[0.72, 1]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={isSpeaking ? 1.8 : 0.9}
            wireframe={false}
            roughness={0.18}
            metalness={0.85}
          />
        </mesh>

        {/* Outer Gyro Ring 1 */}
        <mesh ref={ring1Ref}>
          <torusGeometry args={[1.08, 0.032, 16, 64]} />
          <meshStandardMaterial
            color="#F3E8FF"
            emissive={color}
            emissiveIntensity={1.2}
            metalness={0.9}
            roughness={0.15}
          />
        </mesh>

        {/* Outer Gyro Ring 2 */}
        <mesh ref={ring2Ref}>
          <torusGeometry args={[1.32, 0.02, 16, 64]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.8}
            transparent
            opacity={0.75}
          />
        </mesh>
      </group>
    </Float>
  );
}

export default function Gani3DAvatar({
  modelUrl,
  isSpeaking,
  isListening,
  hasAlerts,
  onTapBody,
}: Gani3DAvatarProps) {
  const fallbackNode = (
    <HoloFallbackBody
      isSpeaking={isSpeaking}
      isListening={isListening}
      hasAlerts={hasAlerts}
    />
  );

  return (
    <div
      className="relative w-full h-full cursor-grab active:cursor-grabbing select-none"
      style={{ touchAction: "none" }}
      onDoubleClick={onTapBody}
    >
      <Canvas
        camera={{ position: [0, 0.2, 3.7], fov: 42 }}
        gl={{ alpha: true, antialias: true }}
      >
        <ambientLight intensity={0.85} />
        <directionalLight position={[4, 6, 5]} intensity={1.6} color="#FFFFFF" />
        <pointLight
          position={[-3, 2, 3]}
          intensity={1.4}
          color={hasAlerts ? "#FFD54A" : "#C084FC"}
        />

        <Suspense fallback={fallbackNode}>
          <Environment preset="city" />
          {modelUrl ? (
            <ModelErrorBoundary fallback={fallbackNode}>
              <GlbBody
                url={modelUrl}
                isSpeaking={isSpeaking}
                isListening={isListening}
              />
            </ModelErrorBoundary>
          ) : (
            fallbackNode
          )}
        </Suspense>

        <OrbitControls
          enableZoom={false}
          enablePan={false}
          autoRotate={!isSpeaking && !isListening}
          autoRotateSpeed={1.2}
          minPolarAngle={Math.PI / 4}
          maxPolarAngle={(Math.PI * 3) / 4}
        />
      </Canvas>
    </div>
  );
}
