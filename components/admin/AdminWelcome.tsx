"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LightRays } from "@/components/ui/LightRays";
import { SpecularButton } from "@/components/ui/SpecularButton";

interface BeamPath {
  id: string;
  d: string;
  delay: number;
}

interface BrandNode {
  id: string;
  label: string;
  image: string;
  surface: "dark" | "light";
  isSecret?: boolean;
}

const LEFT_NODES: BrandNode[] = [
  {
    id: "lenka-stores",
    label: "Lenka Stores",
    image: "/images/lenka-stores.png",
    surface: "dark",
  },
  {
    id: "lenka-solar-soon",
    label: "Coming Soon",
    image: "",
    surface: "dark",
    isSecret: true,
  },
];

const RIGHT_NODES: BrandNode[] = [
  {
    id: "lenka-capital",
    label: "Lenka Capital",
    image: "/images/lenka-capital.png",
    surface: "light",
  },
  {
    id: "lenka-ascend",
    label: "Lenka Ascend",
    image: "/images/lenka-ascend.png",
    surface: "light",
  },
  {
    id: "lenka-design-studios",
    label: "Lenka Design Studios",
    image: "/images/lenka-design-studios.png",
    surface: "light",
  },
];

const MARQUEE_LOGOS: { name: string; image: string; dark?: boolean }[] = [
  { name: "Lenka Ventures", image: "/images/lenka-ventures.png" },
  { name: "Lenka Design Studios", image: "/images/lenka-design-studios.png" },
  { name: "Lenka Stores", image: "/images/lenka-stores.png", dark: true },
  { name: "Lenka Capital", image: "/images/lenka-capital.png" },
  { name: "Lenka Ascend", image: "/images/lenka-ascend.png" },
];

interface AdminWelcomeProps {
  onGetStarted: () => void;
}

export const AdminWelcome = ({ onGetStarted }: AdminWelcomeProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [paths, setPaths] = useState<BeamPath[]>([]);
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });

  const setNodeRef = (id: string) => (el: HTMLDivElement | null) => {
    nodeRefs.current[id] = el;
  };

  const updatePaths = useCallback(() => {
    const container = containerRef.current;
    const center = centerRef.current;
    if (!container || !center) return;

    const cRect = container.getBoundingClientRect();
    const centerRect = center.getBoundingClientRect();

    const cx = centerRect.left - cRect.left + centerRect.width / 2;
    const cy = centerRect.top - cRect.top + centerRect.height / 2;

    const nextPaths: BeamPath[] = [];

    LEFT_NODES.forEach((node, idx) => {
      const el = nodeRefs.current[node.id];
      if (!el) return;
      const r = el.getBoundingClientRect();
      const sx = r.left - cRect.left + r.width / 2;
      const sy = r.top - cRect.top + r.height / 2;
      const ctrlOffset = Math.max(48, Math.abs(cx - sx) * 0.5);
      const d = `M ${sx} ${sy} C ${sx + ctrlOffset} ${sy}, ${
        cx - ctrlOffset
      } ${cy}, ${cx} ${cy}`;
      nextPaths.push({ id: `beam-${node.id}`, d, delay: idx * 0.5 });
    });

    RIGHT_NODES.forEach((node, idx) => {
      const el = nodeRefs.current[node.id];
      if (!el) return;
      const r = el.getBoundingClientRect();
      const sx = r.left - cRect.left + r.width / 2;
      const sy = r.top - cRect.top + r.height / 2;
      const ctrlOffset = Math.max(48, Math.abs(sx - cx) * 0.5);
      const d = `M ${sx} ${sy} C ${sx - ctrlOffset} ${sy}, ${
        cx + ctrlOffset
      } ${cy}, ${cx} ${cy}`;
      nextPaths.push({ id: `beam-${node.id}`, d, delay: idx * 0.45 + 0.25 });
    });

    setSvgSize({ width: cRect.width, height: cRect.height });
    setPaths(nextPaths);
  }, []);

  useEffect(() => {
    updatePaths();
    const timer = setTimeout(updatePaths, 160);
    const observer = new ResizeObserver(() => updatePaths());
    if (containerRef.current) observer.observe(containerRef.current);
    window.addEventListener("resize", updatePaths);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("resize", updatePaths);
    };
  }, [updatePaths]);

  const cardSurface = (surface: "dark" | "light") =>
    surface === "light"
      ? "border-[#C4B8CC]/70 bg-white shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
      : "border-[#C4B8CC]/30 bg-[#101316]/90 shadow-[0_10px_28px_rgba(0,0,0,0.55)]";

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden bg-[#101316] text-[#F8F6FA]">
      {/* Full-Screen Live LightRays Background */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <LightRays
          raysOrigin="top-center"
          raysColor="#C084FC"
          raysSpeed={0.9}
          lightSpread={0.75}
          rayLength={3.2}
          glow={0.85}
          haze={0.3}
          atmosphere={0.9}
          intensity={1.15}
          followMouse
          mouseInfluence={0.18}
          cursorShadow
          clickPulse
          opacity={0.78}
        />
      </div>

      {/* Main Content (Full-Width Edge-to-Edge) */}
      <div className="relative z-10 flex w-full flex-1 flex-col justify-between gap-6 px-4 py-8 sm:px-8 lg:px-14">
        {/* Top Welcome Headline */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="text-center"
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#FFD54A]">
            Lenka Ventures • Private Operations
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#F8F6FA] sm:text-5xl">
            WELCOME BACK LENKA&apos;s TEAM
          </h1>
          <p className="mt-2 text-xs text-[#D8CEE0] sm:text-sm">
            Unified command hub for your brands, live orders, 3D catalog &amp; ads.
          </p>
        </motion.div>

        {/* Full-Width Glassmorphic Ecosystem Beam */}
        <section className="relative w-full overflow-hidden rounded-3xl border border-[#C4B8CC]/25 bg-[#2E1A2E]/35 px-4 py-10 shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-md sm:px-12 sm:py-12">
          <div className="mb-6 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#C4B8CC]">
              Lenka Ventures Ecosystem
            </p>
            <h2 className="mt-1 text-lg font-bold text-[#F8F6FA] sm:text-2xl">
              Unified Brands Powered by One Vision
            </h2>
          </div>

          <div
            ref={containerRef}
            className="relative mx-auto flex w-full max-w-[1550px] items-center justify-between gap-4 py-3 sm:gap-12 md:gap-20"
          >
            {/* Dynamic SVG Beams */}
            <svg
              width={svgSize.width}
              height={svgSize.height}
              viewBox={`0 0 ${Math.max(svgSize.width, 1)} ${Math.max(
                svgSize.height,
                1
              )}`}
              fill="none"
              className="pointer-events-none absolute inset-0 z-0 h-full w-full"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="adminBeamGrad"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                >
                  <stop offset="0%" stopColor="#9333EA" stopOpacity="0" />
                  <stop offset="50%" stopColor="#E879F9" stopOpacity="1" />
                  <stop offset="100%" stopColor="#FFD54A" stopOpacity="0" />
                </linearGradient>
              </defs>

              {paths.map((beam) => (
                <g key={beam.id}>
                  <path
                    d={beam.d}
                    stroke="#C4B8CC"
                    strokeWidth="2"
                    strokeOpacity="0.28"
                  />
                  <motion.path
                    d={beam.d}
                    stroke="url(#adminBeamGrad)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeDasharray="60 280"
                    initial={{ strokeDashoffset: 340, opacity: 0.95 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{
                      duration: 2.3,
                      repeat: Infinity,
                      ease: "linear",
                      delay: beam.delay,
                    }}
                  />
                </g>
              ))}
            </svg>

            {/* Left Brand Banners */}
            <div className="relative z-10 flex flex-col items-center justify-center gap-8 sm:gap-10">
              {LEFT_NODES.map((node) => (
                <div key={node.id} className="flex flex-col items-center">
                  <div
                    ref={setNodeRef(node.id)}
                    className={`flex h-16 w-32 items-center justify-center overflow-hidden rounded-2xl border-2 px-3 py-2 transition-transform duration-300 hover:scale-105 sm:h-20 sm:w-48 lg:w-56 ${cardSurface(
                      node.surface
                    )}`}
                  >
                    {node.isSecret ? (
                      <div className="flex items-center gap-2 text-center">
                        <span className="text-xl font-extrabold text-[#F8F6FA] sm:text-2xl">
                          ?
                        </span>
                        <span className="text-xs font-bold tracking-[0.18em] text-[#C4B8CC] sm:text-sm">
                          LSE
                        </span>
                      </div>
                    ) : (
                      <img
                        src={node.image}
                        alt={node.label}
                        className="max-h-full max-w-full object-contain"
                      />
                    )}
                  </div>
                  <span className="mt-2 rounded-full border border-[#472847] bg-[#101316]/85 px-3 py-0.5 text-[10px] font-semibold text-[#D8CEE0] sm:text-xs">
                    {node.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Center Hub: Lenka Ventures Banner */}
            <div className="relative z-10 flex flex-col items-center justify-center">
              <div
                ref={centerRef}
                className="flex h-22 w-40 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#C4B8CC]/90 bg-white px-5 py-3 shadow-[0_0_55px_rgba(192,132,252,0.5)] transition-transform duration-300 hover:scale-105 sm:h-28 sm:w-64 lg:h-32 lg:w-72"
              >
                <img
                  src="/images/lenka-ventures.png"
                  alt="Lenka Ventures"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <span className="mt-3 rounded-full border border-[#C4B8CC]/40 bg-[#101316]/90 px-4 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#F8F6FA] sm:text-xs">
                Lenka Ventures
              </span>
            </div>

            {/* Right Brand Banners */}
            <div className="relative z-10 flex flex-col items-center justify-center gap-6 sm:gap-8">
              {RIGHT_NODES.map((node) => (
                <div key={node.id} className="flex flex-col items-center">
                  <div
                    ref={setNodeRef(node.id)}
                    className={`flex h-16 w-32 items-center justify-center overflow-hidden rounded-2xl border-2 px-3 py-2 transition-transform duration-300 hover:scale-105 sm:h-20 sm:w-48 lg:w-56 ${cardSurface(
                      node.surface
                    )}`}
                  >
                    <img
                      src={node.image}
                      alt={node.label}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <span className="mt-2 rounded-full border border-[#472847] bg-[#101316]/85 px-3 py-0.5 text-center text-[10px] font-semibold text-[#D8CEE0] sm:text-xs">
                    {node.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom Full-Width Ecosystem Marquee + SpecularButton */}
        <div className="space-y-6">
          <div className="w-full overflow-hidden rounded-2xl border border-[#C4B8CC]/20 bg-[#2E1A2E]/30 py-4 backdrop-blur-md">
            <p className="mb-3 text-center text-[10px] font-bold uppercase tracking-[0.24em] text-[#C4B8CC]">
              Lenka Ventures Ecosystem • Powered by One Vision
            </p>
            <div className="relative overflow-hidden">
              <div className="lenka-eco-track gap-5 px-4">
                {[...MARQUEE_LOGOS, ...MARQUEE_LOGOS, ...MARQUEE_LOGOS].map(
                  (brand, idx) => (
                    <div
                      key={`${brand.name}-${idx}`}
                      className={`flex h-12 w-36 shrink-0 items-center justify-center rounded-xl border px-3 py-1.5 shadow-md sm:h-14 sm:w-44 ${
                        brand.dark
                          ? "border-[#472847] bg-[#101316]"
                          : "border-white/25 bg-white"
                      }`}
                    >
                      <img
                        src={brand.image}
                        alt={brand.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <SpecularButton
              size="lg"
              radius={18}
              tint="#2B0B3D"
              tintOpacity={0.7}
              textColor="#F8F6FA"
              lineColor="#FFD54A"
              baseColor="#472847"
              intensity={1.1}
              idleIntensity={0.48}
              shineSize={12}
              shineFade={36}
              thickness={1.4}
              glow={1.2}
              followMouse
              proximity={260}
              onClick={onGetStarted}
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" />
            </SpecularButton>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminWelcome;
