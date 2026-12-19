"use client";

import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, OrbitControls, useFBX } from "@react-three/drei";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import * as THREE from "three";

const HEAD_TEX_URL =
  "https://res.cloudinary.com/vn9omrij/image/upload/v1797598467/Code_Generated_Image.jpg";
const BODY_TEX_URL =
  "https://res.cloudinary.com/vn9omrij/image/upload/v1797598467/Code_Generated_Image_1.jpg";

// Start downloading stand-up FBX immediately on module load
useFBX.preload("/gani-standup.fbx");

export type GaniAnimMode = "standup" | "talk" | "roam";

interface Gani3DAvatarProps {
  mode: GaniAnimMode;
  isSpeaking?: boolean;
  facingYaw?: number;
  mouseLook?: { x: number; y: number };
  onStandupReady?: () => void;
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

function normalizeCharacter(root: THREE.Object3D, targetHeight = 1.82) {
  root.scale.setScalar(1);
  root.position.set(0, 0, 0);
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.y, size.x * 1.1, 0.001);
  const scale = targetHeight / maxDim;
  root.scale.setScalar(scale);

  root.position.set(
    -center.x * scale,
    -box.min.y * scale - targetHeight * 0.5,
    -center.z * scale
  );
  root.updateMatrixWorld(true);
}

function PoMixamoRig({
  mode,
  isSpeaking,
  facingYaw = 0,
  mouseLook = { x: 0, y: 0 },
  onStandupReady,
  onStandupComplete,
}: {
  mode: GaniAnimMode;
  isSpeaking: boolean;
  facingYaw: number;
  mouseLook: { x: number; y: number };
  onStandupReady?: () => void;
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

  // Only block on stand-up FBX so Po appears fast!
  const standupFbx = useFBX("/gani-standup.fbx");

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
    normalizeCharacter(standupFbx, 1.82);

    standupFbx.traverse((obj) => {
      if (!headBoneRef.current && /head/i.test(obj.name) && obj.type === "Bone") {
        headBoneRef.current = obj;
      }
    });

    const mixer = new THREE.AnimationMixer(standupFbx);
    mixerRef.current = mixer;

    const standClip = standupFbx.animations[0] || null;
    if (standClip) {
      const a = mixer.clipAction(standClip);
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      actionsRef.current.standup = a;
      a.reset().fadeIn(0.15).play();
    } else if (!standupDoneRef.current) {
      standupDoneRef.current = true;
      onStandupComplete?.();
    }

    onStandupReady?.();

    // Load talk animation in background (non-blocking!)
    let cancelled = false;
    const fbxLoader = new FBXLoader();
    fbxLoader.load(
      "/gani-talk.fbx",
      (talkObj) => {
        if (cancelled || !mixerRef.current) return;
        const talkClip = talkObj.animations?.[0];
        if (!talkClip) return;
        const t = mixerRef.current.clipAction(talkClip);
        t.setLoop(THREE.LoopRepeat, Infinity);
        actionsRef.current.talk = t;
      },
      undefined,
      () => {
        // Ignore silently if talk clip isn't loaded yet
      }
    );

    const handleFinished = (
      e: THREE.Event & { action?: THREE.AnimationAction }
    ) => {
      if (
        e.action &&
        e.action === actionsRef.current.standup &&
        !standupDoneRef.current
      ) {
        standupDoneRef.current = true;
        normalizeCharacter(standupFbx, 1.9);
        onStandupComplete?.();
      }
    };

    mixer.addEventListener("finished", handleFinished);

    return () => {
      cancelled = true;
      mixer.removeEventListener("finished", handleFinished);
      mixer.stopAllAction();
      mixer.uncacheRoot(standupFbx);
    };
  }, [standupFbx, headTex, bodyTex, onStandupReady, onStandupComplete]);

  useEffect(() => {
    const { standup, talk } = actionsRef.current;
    if (mode === "standup") return;

    if (mode === "talk" || isSpeaking) {
      if (talk) {
        standup?.fadeOut(0.3);
        talk.reset().fadeIn(0.3).play();
      }
      return;
    }

    if (talk && talk.isRunning()) {
      talk.fadeOut(0.4);
    }
    if (standup && standupDoneRef.current) {
      standup.fadeIn(0.3);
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

    const bob = mode === "roam" ? Math.sin(t * 1.8) * 0.025 : 0;
    const sway = mode === "roam" ? Math.sin(t * 1.05) * 0.02 : 0;
    groupRef.current.position.y = bob;
    groupRef.current.rotation.z = THREE.MathUtils.lerp(
      groupRef.current.rotation.z,
      sway,
      0.05
    );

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
  onStandupReady,
  onStandupComplete,
  className = "",
}: Gani3DAvatarProps) {
  return (
    <div className={`w-full h-full select-none ${className}`}>
      <Canvas
        shadows
        dpr={[1, 2]}
        // Tight close-up camera so Po fills 90% height with ZERO big empty gaps!
        camera={{ position: [0, 0.05, 3.15], fov: 36 }}
        gl={{ alpha: true, antialias: true }}
      >
        <ambientLight intensity={0.95} />
        <directionalLight
          position={[3.5, 5, 4]}
          intensity={1.65}
          color="#FFF7E8"
          castShadow
        />
        <directionalLight
          position={[-3, 2, -2]}
          intensity={0.75}
          color="#C084FC"
        />
        <Suspense fallback={null}>
          <PoMixamoRig
            mode={mode}
            isSpeaking={isSpeaking}
            facingYaw={facingYaw}
            mouseLook={mouseLook}
            onStandupReady={onStandupReady}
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
