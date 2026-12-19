"use client";

import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, OrbitControls, useFBX } from "@react-three/drei";
import * as THREE from "three";

const HEAD_TEX_URL =
  "https://res.cloudinary.com/vn9omrij/image/upload/v1797598467/Code_Generated_Image.jpg";
const BODY_TEX_URL =
  "https://res.cloudinary.com/vn9omrij/image/upload/v1797598467/Code_Generated_Image_1.jpg";

export type GaniAnimMode = "standup" | "talk" | "roam";

interface Gani3DAvatarProps {
  mode: GaniAnimMode;
  isSpeaking?: boolean;
  facingYaw?: number;
  mouseLook?: { x: number; y: number };
  onStandupComplete?: () => void;
  className?: string;
}

function applyPoMaterials(
  root: THREE.Object3D,
  headTex: THREE.Texture,
  bodyTex: THREE.Texture
) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((raw) => {
      if (!raw) return;
      const mat = raw as THREE.MeshStandardMaterial;
      const name = `${mesh.name || ""} ${mat.name || ""}`.toLowerCase();

      if (
        name.includes("eye") ||
        name.includes("pupil") ||
        name.includes("iris") ||
        name.includes("cornea") ||
        name.includes("sclera")
      ) {
        mat.map = null;
        mat.emissiveMap = null;
        mat.color = new THREE.Color("#09090D");
        mat.emissive = new THREE.Color("#000000");
        mat.roughness = 0.08;
        mat.metalness = 0.14;
        mat.needsUpdate = true;
        return;
      }

      const isHead =
        name.includes("head") ||
        name.includes("face") ||
        name.includes("ear") ||
        name.includes("jaw") ||
        name.includes("snout");
      mat.map = isHead ? headTex : bodyTex;
      mat.color = new THREE.Color("#FFFFFF");
      mat.roughness = isHead ? 0.65 : 0.72;
      mat.metalness = 0.04;
      mat.side = THREE.DoubleSide;
      mat.needsUpdate = true;
    });
  });
}

function normalizeCharacter(root: THREE.Object3D, targetHeight = 1.92) {
  root.scale.setScalar(1);
  root.position.set(0, 0, 0);
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Measure using largest dimension so crouching frame never over-scales standing pose
  const maxDim = Math.max(size.y, size.x * 1.15, 0.001);
  const scale = targetHeight / maxDim;
  root.scale.setScalar(scale);

  root.position.set(
    -center.x * scale,
    -box.min.y * scale - targetHeight * 0.52,
    -center.z * scale
  );
  root.updateMatrixWorld(true);
}

function PoMixamoRig({
  mode,
  isSpeaking,
  facingYaw = 0,
  mouseLook = { x: 0, y: 0 },
  onStandupComplete,
}: {
  mode: GaniAnimMode;
  isSpeaking: boolean;
  facingYaw: number;
  mouseLook: { x: number; y: number };
  onStandupComplete?: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const standupDoneRef = useRef(false);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const headBoneRef = useRef<THREE.Object3D | null>(null);
  const actionsRef = useRef<{
    standup: THREE.AnimationAction | null;
    talk: THREE.AnimationAction | null;
  }>({ standup: null, talk: null });

  const standupFbx = useFBX("/gani-standup.fbx");
  const talkFbx = useFBX("/gani-talk.fbx");

  const { headTex, bodyTex } = useMemo(() => {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const h = loader.load(HEAD_TEX_URL);
    const b = loader.load(BODY_TEX_URL);
    h.colorSpace = THREE.SRGBColorSpace;
    b.colorSpace = THREE.SRGBColorSpace;
    h.flipY = true;
    b.flipY = true;
    return { headTex: h, bodyTex: b };
  }, []);

  useEffect(() => {
    applyPoMaterials(standupFbx, headTex, bodyTex);
    normalizeCharacter(standupFbx, 1.92);

    // Find head bone for subtle cursor-tracking look
    standupFbx.traverse((obj) => {
      if (!headBoneRef.current && /head/i.test(obj.name) && obj.type === "Bone") {
        headBoneRef.current = obj;
      }
    });

    const mixer = new THREE.AnimationMixer(standupFbx);
    mixerRef.current = mixer;

    const standClip = standupFbx.animations[0] || null;
    const talkClip = talkFbx.animations[0] || null;

    if (standClip) {
      const a = mixer.clipAction(standClip);
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      actionsRef.current.standup = a;
    }

    if (talkClip) {
      const t = mixer.clipAction(talkClip);
      t.setLoop(THREE.LoopRepeat, Infinity);
      actionsRef.current.talk = t;
    }

    const handleFinished = (e: THREE.Event & { action?: THREE.AnimationAction }) => {
      if (
        e.action &&
        e.action === actionsRef.current.standup &&
        !standupDoneRef.current
      ) {
        standupDoneRef.current = true;
        // Re-center once standing straight so feet & head stay perfectly framed
        normalizeCharacter(standupFbx, 2.05);
        onStandupComplete?.();
      }
    };

    mixer.addEventListener("finished", handleFinished);

    if (actionsRef.current.standup) {
      actionsRef.current.standup.reset().fadeIn(0.2).play();
    } else if (!standupDoneRef.current) {
      standupDoneRef.current = true;
      onStandupComplete?.();
    }

    return () => {
      mixer.removeEventListener("finished", handleFinished);
      mixer.stopAllAction();
      mixer.uncacheRoot(standupFbx);
    };
  }, [standupFbx, talkFbx, headTex, bodyTex, onStandupComplete]);

  useEffect(() => {
    const { standup, talk } = actionsRef.current;
    if (mode === "standup") {
      if (standup && !standupDoneRef.current) {
        talk?.fadeOut(0.25);
        standup.reset().fadeIn(0.2).play();
      }
      return;
    }

    if (mode === "talk" || isSpeaking) {
      if (talk) {
        standup?.fadeOut(0.35);
        talk.reset().fadeIn(0.35).play();
      }
      return;
    }

    if (talk && talk.isRunning()) {
      talk.fadeOut(0.45);
    }
    if (standup && standupDoneRef.current) {
      standup.fadeIn(0.35);
      standup.paused = false;
    }
  }, [mode, isSpeaking]);

  useFrame((state, delta) => {
    mixerRef.current?.update(Math.min(delta, 0.05));
    if (!groupRef.current) return;

    const t = state.clock.getElapsedTime();
    const cursorYaw = mode === "standup" ? 0 : mouseLook.x * 0.22;
    const targetYaw = mode === "standup" ? 0 : facingYaw + cursorYaw;

    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      targetYaw,
      0.06
    );

    const bob = mode === "roam" ? Math.sin(t * 1.8) * 0.035 : 0;
    const sway = mode === "roam" ? Math.sin(t * 1.05) * 0.025 : 0;
    groupRef.current.position.y = bob;
    groupRef.current.rotation.z = THREE.MathUtils.lerp(
      groupRef.current.rotation.z,
      sway,
      0.05
    );

    // Subtle head nod toward Boss cursor
    if (headBoneRef.current && mode !== "standup") {
      headBoneRef.current.rotation.x = THREE.MathUtils.lerp(
        headBoneRef.current.rotation.x,
        mouseLook.y * 0.14,
        0.08
      );
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={standupFbx} />
    </group>
  );
}

export default function Gani3DAvatar({
  mode,
  isSpeaking = false,
  facingYaw = 0,
  mouseLook = { x: 0, y: 0 },
  onStandupComplete,
  className = "",
}: Gani3DAvatarProps) {
  return (
    <div className={`w-full h-full select-none ${className}`}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0.1, 5.1], fov: 35 }}
        gl={{ alpha: true, antialias: true }}
      >
        <ambientLight intensity={0.95} />
        <directionalLight
          position={[3.5, 5, 4]}
          intensity={1.6}
          color="#FFF7E8"
          castShadow
        />
        <directionalLight
          position={[-3, 2, -2]}
          intensity={0.7}
          color="#C084FC"
        />
        <Suspense fallback={null}>
          <PoMixamoRig
            mode={mode}
            isSpeaking={isSpeaking}
            facingYaw={facingYaw}
            mouseLook={mouseLook}
            onStandupComplete={onStandupComplete}
          />
          <Environment preset="studio" />
        </Suspense>
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          minPolarAngle={Math.PI / 2.6}
          maxPolarAngle={Math.PI / 1.9}
        />
      </Canvas>
    </div>
  );
}
