"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";

export type VoiceState =
  | "standby"
  | "listening"
  | "thinking"
  | "speaking"
  | "error";

interface GaniVoiceSphereProps {
  state: VoiceState;
  audioLevelRef: React.MutableRefObject<number>;
  frequencyDataRef?: React.MutableRefObject<Uint8Array | null>;
  compact?: boolean;
  className?: string;
}

const STATE_CONFIG: Record<
  VoiceState,
  { hex: number; rotSpeed: number; rippleAmp: number; breathAmp: number }
> = {
  standby: { hex: 0x00c8ff, rotSpeed: 0.16, rippleAmp: 0.04, breathAmp: 0.032 },
  listening: { hex: 0x00c8ff, rotSpeed: 0.28, rippleAmp: 0.26, breathAmp: 0.04 },
  thinking: { hex: 0xaa6eff, rotSpeed: 0.72, rippleAmp: 0.095, breathAmp: 0.05 },
  speaking: { hex: 0x00ffbe, rotSpeed: 0.34, rippleAmp: 0.28, breathAmp: 0.045 },
  error: { hex: 0xff4d4f, rotSpeed: 0.1, rippleAmp: 0.03, breathAmp: 0.025 },
};

const VERTEX_SHADER = `
  uniform float uTime;
  uniform float uAudio;
  uniform float uRippleAmp;
  uniform float uBreathAmp;
  uniform float uPointBase;
  uniform float uReducedMotion;

  attribute float aSeed;
  varying float vDepth;
  varying float vPulse;

  void main() {
    float motion = 1.0 - uReducedMotion;
    vec3 dir = normalize(position);
    float breath = sin(uTime * 1.45) * uBreathAmp * motion;
    float waveA = sin(dir.x * 5.2 + uTime * 2.6 + aSeed * 6.2831);
    float waveB = cos(dir.y * 5.8 - uTime * 2.1 + dir.z * 4.0);
    float ripple = (waveA * 0.55 + waveB * 0.45) * (uRippleAmp * (0.35 + uAudio * 1.65)) * motion;

    vec3 displaced = position * (1.0 + breath + ripple);
    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Front dots larger and brighter than back dots
    float depthNorm = clamp((mvPosition.z + 3.9) / 2.2, 0.12, 1.0);
    vDepth = depthNorm;
    vPulse = 0.65 + 0.35 * sin(uTime * 3.0 + aSeed * 12.0) * motion + uAudio * 0.45;

    float sizeFactor = 0.55 + depthNorm * 1.15;
    gl_PointSize = uPointBase * sizeFactor * (3.2 / max(-mvPosition.z, 1.0));
  }
`;

const FRAGMENT_SHADER = `
  uniform vec3 uColor;
  varying float vDepth;
  varying float vPulse;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    // Soft bloom falloff
    float core = smoothstep(0.5, 0.06, dist);
    float halo = pow(max(0.0, 1.0 - dist * 2.0), 2.4) * 0.85;
    float alpha = (core * 0.65 + halo * 0.55) * (0.18 + vDepth * 0.82) * clamp(vPulse, 0.4, 1.35);

    vec3 tint = mix(uColor, vec3(1.0), core * vDepth * 0.35);
    gl_FragColor = vec4(tint, alpha);
  }
`;

function createFibonacciPoints(count: number, radius: number): {
  positions: Float32Array;
  seeds: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / Math.max(count - 1, 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;

    positions[i * 3] = Math.cos(theta) * r * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = Math.sin(theta) * r * radius;
    seeds[i] = (i * 0.61803398875) % 1;
  }

  return { positions, seeds };
}

function createSegmentedRing(
  radius: number,
  segments: number,
  gapRatio: number
): THREE.BufferGeometry {
  const verts: number[] = [];
  const arcStep = (Math.PI * 2) / segments;
  const subSteps = 10;

  for (let s = 0; s < segments; s++) {
    const start = s * arcStep;
    const end = start + arcStep * (1 - gapRatio);
    for (let k = 0; k < subSteps; k++) {
      const a0 = start + ((end - start) * k) / subSteps;
      const a1 = start + ((end - start) * (k + 1)) / subSteps;
      verts.push(
        Math.cos(a0) * radius,
        Math.sin(a0) * radius,
        0,
        Math.cos(a1) * radius,
        Math.sin(a1) * radius,
        0
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

export function GaniVoiceSphere({
  state,
  audioLevelRef,
  frequencyDataRef,
  compact = false,
  className = "",
}: GaniVoiceSphereProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<VoiceState>(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 180);
    const height = Math.max(container.clientHeight, compact ? 150 : 280);
    const isSmall = compact || width < 520;
    const dotCount = isSmall ? 900 : 1800;

    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );
    let reducedMotion = reducedMotionQuery.matches ? 1 : 0;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches ? 1 : 0;
    };
    reducedMotionQuery.addEventListener?.("change", onMotionChange);

    // Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Scene & Camera
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 20);
    camera.position.set(0, 0, compact ? 3.8 : 4.2);

    // Fibonacci glowing dot sphere
    const { positions, seeds } = createFibonacciPoints(dotCount, 1.0);
    const sphereGeo = new THREE.BufferGeometry();
    sphereGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    sphereGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    const currentColor = new THREE.Color(STATE_CONFIG[stateRef.current].hex);
    const targetColor = new THREE.Color(STATE_CONFIG[stateRef.current].hex);

    const sphereMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAudio: { value: 0 },
        uRippleAmp: { value: STATE_CONFIG[stateRef.current].rippleAmp },
        uBreathAmp: { value: STATE_CONFIG[stateRef.current].breathAmp },
        uPointBase: { value: isSmall ? 4.4 : 5.6 },
        uReducedMotion: { value: reducedMotion },
        uColor: { value: currentColor },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const spherePoints = new THREE.Points(sphereGeo, sphereMat);
    scene.add(spherePoints);

    // Two thin segmented counter-rotating HUD rings
    const innerRingGeo = createSegmentedRing(1.24, 10, 0.34);
    const innerRingMat = new THREE.LineBasicMaterial({
      color: currentColor.clone(),
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerRing = new THREE.LineSegments(innerRingGeo, innerRingMat);
    innerRing.rotation.x = Math.PI * 0.38;
    scene.add(innerRing);

    const outerRingGeo = createSegmentedRing(1.4, 16, 0.42);
    const outerRingMat = new THREE.LineBasicMaterial({
      color: currentColor.clone(),
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerRing = new THREE.LineSegments(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI * 0.28;
    outerRing.rotation.y = Math.PI * 0.14;
    scene.add(outerRing);

    // Resize handling
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 160);
      const h = Math.max(container.clientHeight, compact ? 140 : 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Pause when tab hidden
    let isHidden = document.hidden;
    const handleVisibility = () => {
      isHidden = document.hidden;
    };
    document.addEventListener("visibilitychange", handleVisibility);

    // Animation loop
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let smoothAudio = 0;
    let smoothRot = STATE_CONFIG[stateRef.current].rotSpeed;
    let smoothRipple = STATE_CONFIG[stateRef.current].rippleAmp;
    let smoothBreath = STATE_CONFIG[stateRef.current].breathAmp;

    const bars = 64;
    const smoothedBars = new Float32Array(bars);

    const drawWaveform = (hexCss: string, level: number, active: boolean) => {
      const canvas = waveCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.max(canvas.clientWidth, 180);
      const cssH = compact ? 28 : 44;
      if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const freq = frequencyDataRef?.current;
      const gap = 2;
      const barW = Math.max(1.5, (cssW - gap * (bars - 1)) / bars);
      const midY = cssH / 2;

      for (let i = 0; i < bars; i++) {
        const normPos = i / (bars - 1);
        const centerWeight = 1 - Math.abs(normPos - 0.5) * 1.45;
        const envelope = Math.max(0.18, centerWeight);

        let targetVal = 0.08 * envelope;
        if (active) {
          if (freq && freq.length > 0) {
            const idx = Math.floor(
              (Math.abs(normPos - 0.5) * 2) * Math.min(freq.length - 1, 48)
            );
            targetVal = Math.max(0.1, (freq[idx] / 255) * envelope * 1.15);
          } else {
            const wave =
              0.55 +
              0.45 *
                Math.sin(elapsed * 7.2 + i * 0.38) *
                Math.cos(elapsed * 3.1 - i * 0.21);
            targetVal = Math.max(0.1, (0.14 + level * 0.92 * wave) * envelope);
          }
        } else if (stateRef.current === "thinking") {
          const wave = 0.5 + 0.5 * Math.sin(elapsed * 5.0 + i * 0.32);
          targetVal = (0.16 + wave * 0.32) * envelope;
        } else if (stateRef.current === "standby") {
          const wave = 0.5 + 0.5 * Math.sin(elapsed * 1.8 + i * 0.24);
          targetVal = (0.08 + wave * 0.12) * envelope;
        }

        smoothedBars[i] += (targetVal - smoothedBars[i]) * 0.22;
        const barH = Math.max(2, smoothedBars[i] * (cssH - 4));
        const x = i * (barW + gap);

        ctx.fillStyle = hexCss;
        ctx.globalAlpha = 0.35 + Math.min(smoothedBars[i], 1) * 0.65;
        ctx.fillRect(x, midY - barH / 2, barW, barH);
      }
      ctx.globalAlpha = 1;
    };

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (isHidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const cfg = STATE_CONFIG[stateRef.current];
      // Smooth ~0.5s transition factor
      const lerpFactor = 1 - Math.exp(-dt * 6.0);

      targetColor.setHex(cfg.hex);
      currentColor.lerp(targetColor, lerpFactor);
      smoothRot += (cfg.rotSpeed - smoothRot) * lerpFactor;
      smoothRipple += (cfg.rippleAmp - smoothRipple) * lerpFactor;
      smoothBreath += (cfg.breathAmp - smoothBreath) * lerpFactor;

      const targetAudio = Math.min(Math.max(audioLevelRef.current, 0), 1);
      smoothAudio += (targetAudio - smoothAudio) * (1 - Math.exp(-dt * 12.0));

      const motion = 1 - reducedMotion;
      sphereMat.uniforms.uTime.value = elapsed;
      sphereMat.uniforms.uAudio.value = smoothAudio;
      sphereMat.uniforms.uRippleAmp.value = smoothRipple;
      sphereMat.uniforms.uBreathAmp.value = smoothBreath;
      sphereMat.uniforms.uReducedMotion.value = reducedMotion;

      spherePoints.rotation.y += dt * smoothRot * motion;
      spherePoints.rotation.x = Math.sin(elapsed * 0.35) * 0.14 * motion;

      innerRingMat.color.copy(currentColor);
      outerRingMat.color.copy(currentColor);
      innerRing.rotation.z += dt * (smoothRot * 1.4) * motion;
      outerRing.rotation.z -= dt * (smoothRot * 0.95) * motion;

      renderer.render(scene, camera);

      const isActiveWave =
        stateRef.current === "listening" || stateRef.current === "speaking";
      drawWaveform(`#${currentColor.getHexString()}`, smoothAudio, isActiveWave);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedMotionQuery.removeEventListener?.("change", onMotionChange);

      sphereGeo.dispose();
      sphereMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [compact, audioLevelRef, frequencyDataRef]);

  return (
    <div className={`flex flex-col items-center w-full select-none ${className}`}>
      <div
        ref={containerRef}
        className={
          compact
            ? "relative w-full h-[155px] overflow-hidden"
            : "relative w-full max-w-[540px] h-[300px] sm:h-[380px] overflow-hidden"
        }
      />
      <div className={compact ? "w-full px-3 pb-1" : "w-full max-w-[500px] px-4 pt-2"}>
        <canvas
          ref={waveCanvasRef}
          className={compact ? "w-full h-[28px] block" : "w-full h-[44px] block"}
        />
      </div>
    </div>
  );
}
