"use client";

import React, { Component, Suspense, useEffect, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, OrbitControls, useGLTF, useTexture } from "@react-three/drei";
import { Box3, SRGBColorSpace, Vector3 } from "three";
import type { Bone, Group, Mesh, MeshStandardMaterial, SkinnedMesh } from "three";

// Fixed Head & Body URLs (swapped from previous screenshot!)
const GANI_HEAD_COLOR_URL =
  "https://res.cloudinary.com/vn9omrij/image/upload/v1797598467/Code_Generated_Image.jpg";
const GANI_BODY_COLOR_URL =
  "https://res.cloudinary.com/vn9omrij/image/upload/v1797598467/Code_Generated_Image_1.jpg";

interface Gani3DAvatarProps {
  modelUrl: string;
  isSpeaking?: boolean;
  isListening?: boolean;
  isBossVerified?: boolean;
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

interface RigRefs {
  head?: Bone;
  neck?: Bone;
  spine?: Bone;
  leftArm?: Bone;
  rightArm?: Bone;
  leftForeArm?: Bone;
  rightForeArm?: Bone;
  baseRot: Map<Bone, { x: number; y: number; z: number }>;
}

interface MorphTargetRef {
  mesh: Mesh | SkinnedMesh;
  index: number;
  kind: "mouth" | "smile" | "frown" | "blink";
}

function LivingPoBody({
  url,
  isSpeaking,
  isListening,
  isBossVerified,
}: {
  url: string;
  isSpeaking?: boolean;
  isListening?: boolean;
  isBossVerified?: boolean;
}) {
  const gltf = useGLTF(url);
  const [headTex, bodyTex] = useTexture([
    GANI_HEAD_COLOR_URL,
    GANI_BODY_COLOR_URL,
  ]);
  const rootRef = useRef<Group>(null);
  const rigRef = useRef<RigRefs>({ baseRot: new Map() });
  const morphsRef = useRef<MorphTargetRef[]>([]);
  const scaleRef = useRef(1);
  const yOffsetRef = useRef(0);
  const mouseRef = useRef({ x: 0, y: 0 });

  // Track pointer across the full window so GANI looks at Boss
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      mouseRef.current.x = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      mouseRef.current.y = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  // Auto-fit scale, apply crisp textures, discover bones & facial morph targets
  useEffect(() => {
    const scene = gltf.scene;

    // 1. Configure textures
    headTex.flipY = false;
    headTex.colorSpace = SRGBColorSpace;
    headTex.needsUpdate = true;

    bodyTex.flipY = false;
    bodyTex.colorSpace = SRGBColorSpace;
    bodyTex.needsUpdate = true;

    // 2. Auto-scale model so Po fills viewport big & centered
    const box = new Box3().setFromObject(scene);
    const size = new Vector3();
    const center = new Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const targetHeight = 2.65;
    const computedScale = targetHeight / maxDim;
    scaleRef.current = computedScale;
    yOffsetRef.current = -center.y * computedScale;

    scene.position.set(
      -center.x * computedScale,
      yOffsetRef.current,
      -center.z * computedScale
    );
    scene.scale.setScalar(computedScale);

    // 3. Scan meshes, materials, bones & facial morph targets
    const rig: RigRefs = { baseRot: new Map() };
    const foundMorphs: MorphTargetRef[] = [];

    const saveBone = (b: Bone) => {
      if (!rig.baseRot.has(b)) {
        rig.baseRot.set(b, {
          x: b.rotation.x,
          y: b.rotation.y,
          z: b.rotation.z,
        });
      }
    };

    scene.traverse((obj) => {
      const asBone = obj as Bone;
      if (asBone.isBone) {
        const n = (asBone.name || "").toLowerCase();
        if (!rig.head && n.includes("head") && !n.includes("end") && !n.includes("top")) {
          rig.head = asBone;
          saveBone(asBone);
        } else if (!rig.neck && n.includes("neck")) {
          rig.neck = asBone;
          saveBone(asBone);
        } else if (!rig.spine && (n.includes("spine_02") || n.includes("spine2") || n.includes("spine_01") || n === "spine")) {
          rig.spine = asBone;
          saveBone(asBone);
        } else if (!rig.leftArm && (n.includes("upperarm_l") || n.includes("leftarm") || n.includes("l_upperarm"))) {
          rig.leftArm = asBone;
          saveBone(asBone);
        } else if (!rig.rightArm && (n.includes("upperarm_r") || n.includes("rightarm") || n.includes("r_upperarm"))) {
          rig.rightArm = asBone;
          saveBone(asBone);
        } else if (!rig.leftForeArm && (n.includes("lowerarm_l") || n.includes("leftforearm") || n.includes("l_forearm"))) {
          rig.leftForeArm = asBone;
          saveBone(asBone);
        } else if (!rig.rightForeArm && (n.includes("lowerarm_r") || n.includes("rightforearm") || n.includes("r_forearm"))) {
          rig.rightForeArm = asBone;
          saveBone(asBone);
        }
      }

      const mesh = obj as Mesh;
      if (!mesh.isMesh) return;

      // Apply head vs body texture
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let m = 0; m < mats.length; m++) {
        const mat = mats[m] as MeshStandardMaterial | undefined;
        if (!mat) continue;
        const label = `${mesh.name || ""} ${mat.name || ""}`.toLowerCase();
        const isHead =
          label.includes("head") ||
          label.includes("face") ||
          label.includes("eye") ||
          label.includes("mouth") ||
          label.includes("teeth") ||
          label.includes("jaw");
        mat.map = isHead ? headTex : bodyTex;
        mat.roughness = 0.65;
        mat.metalness = 0.08;
        mat.needsUpdate = true;
      }

      // Discover facial expression & lip-sync morph targets
      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        const keys = Object.keys(mesh.morphTargetDictionary);
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          const low = key.toLowerCase();
          const idx = mesh.morphTargetDictionary[key];
          if (low.includes("jaw") || low.includes("mouthopen") || low.includes("open") || low.includes("aa") || low.includes("oh")) {
            foundMorphs.push({ mesh, index: idx, kind: "mouth" });
          } else if (low.includes("smile") || low.includes("happy") || low.includes("joy")) {
            foundMorphs.push({ mesh, index: idx, kind: "smile" });
          } else if (low.includes("frown") || low.includes("angry") || low.includes("serious") || low.includes("sad")) {
            foundMorphs.push({ mesh, index: idx, kind: "frown" });
          } else if (low.includes("blink") || low.includes("eyeclose") || low.includes("eyesclose")) {
            foundMorphs.push({ mesh, index: idx, kind: "blink" });
          }
        }
      }
    });

    rigRef.current = rig;
    morphsRef.current = foundMorphs;
  }, [gltf, headTex, bodyTex]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const rig = rigRef.current;

    // 1. Living breathing float on root group
    if (rootRef.current) {
      rootRef.current.position.y =
        Math.sin(t * 2.1) * 0.06 + (isSpeaking ? Math.sin(t * 10) * 0.02 : 0);
      rootRef.current.rotation.y =
        Math.sin(t * 0.55) * 0.14 + mouseRef.current.x * 0.18;
    }

    // 2. Head looks toward Boss cursor
    if (rig.head) {
      const b = rig.baseRot.get(rig.head);
      if (b) {
        const nod = isSpeaking ? Math.sin(t * 7.5) * 0.08 : Math.sin(t * 1.4) * 0.03;
        rig.head.rotation.y = b.y + mouseRef.current.x * 0.25;
        rig.head.rotation.x = b.x + mouseRef.current.y * 0.14 + nod;
      }
    }

    // 3. Spine breathing sway
    if (rig.spine) {
      const b = rig.baseRot.get(rig.spine);
      if (b) {
        rig.spine.rotation.x = b.x + Math.sin(t * 2.1) * 0.035;
        rig.spine.rotation.z = b.z + Math.sin(t * 0.9) * 0.025;
      }
    }

    // 4. Arm & Hand Gestures (Active while speaking or listening!)
    if (rig.rightArm) {
      const b = rig.baseRot.get(rig.rightArm);
      if (b) {
        const wave = isSpeaking
          ? Math.sin(t * 5.2) * 0.28
          : isListening
          ? 0.15
          : Math.sin(t * 1.5) * 0.06;
        rig.rightArm.rotation.z = b.z - wave;
      }
    }
    if (rig.leftArm) {
      const b = rig.baseRot.get(rig.leftArm);
      if (b) {
        const wave = isSpeaking
          ? Math.cos(t * 4.6) * 0.22
          : Math.sin(t * 1.5 + 1) * 0.05;
        rig.leftArm.rotation.z = b.z + wave;
      }
    }
    if (rig.rightForeArm && isSpeaking) {
      const b = rig.baseRot.get(rig.rightForeArm);
      if (b) {
        rig.rightForeArm.rotation.x = b.x + Math.sin(t * 6.5) * 0.22;
      }
    }

    // 5. Real Facial Expressions, Lip-Sync & Blink
    const blinkWave = Math.sin(t * 0.95);
    const blinkVal = blinkWave > 0.98 ? 1 : 0;
    const talkVal = isSpeaking
      ? Math.max(0, (Math.sin(t * 19) * 0.5 + 0.5) * 0.85)
      : 0;

    const morphs = morphsRef.current;
    for (let i = 0; i < morphs.length; i++) {
      const entry = morphs[i];
      const inf = entry.mesh.morphTargetInfluences;
      if (!inf) continue;
      if (entry.kind === "mouth") {
        inf[entry.index] = talkVal;
      } else if (entry.kind === "smile") {
        inf[entry.index] = isBossVerified ? 0.72 : 0.0;
      } else if (entry.kind === "frown") {
        inf[entry.index] = isBossVerified ? 0.0 : 0.45;
      } else if (entry.kind === "blink") {
        inf[entry.index] = blinkVal;
      }
    }
  });

  return (
    <group ref={rootRef}>
      <primitive object={gltf.scene} />
    </group>
  );
}

export default function Gani3DAvatar({
  modelUrl,
  isSpeaking,
  isListening,
  isBossVerified,
  onTapBody,
}: Gani3DAvatarProps) {
  return (
    <div
      className="relative w-full h-full cursor-grab active:cursor-grabbing select-none"
      style={{ touchAction: "none" }}
      onDoubleClick={onTapBody}
    >
      <Canvas
        camera={{ position: [0, 0.15, 4.1], fov: 38 }}
        gl={{ alpha: true, antialias: true }}
      >
        <ambientLight intensity={1.15} />
        <directionalLight position={[4, 6, 6]} intensity={1.85} color="#FFFFFF" />
        <pointLight
          position={[-3, 2, 4]}
          intensity={1.5}
          color={isBossVerified ? "#C084FC" : "#FFD54A"}
        />

        <Suspense fallback={null}>
          <Environment preset="city" />
          <ModelErrorBoundary fallback={null}>
            <LivingPoBody
              url={modelUrl}
              isSpeaking={isSpeaking}
              isListening={isListening}
              isBossVerified={isBossVerified}
            />
          </ModelErrorBoundary>
        </Suspense>

        <OrbitControls
          enableZoom={false}
          enablePan={false}
          minPolarAngle={Math.PI / 3.2}
          maxPolarAngle={(Math.PI * 2) / 3}
        />
      </Canvas>
    </div>
  );
}
