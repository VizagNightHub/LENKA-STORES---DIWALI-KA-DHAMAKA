"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
      const ctrlOffset = Math.max(40, Math.abs(cx - sx) * 0.5);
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
      const ctrlOffset = Math.max(40, Math.abs(sx - cx) * 0.5);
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
      ? "border-[#C4B8CC]/55 bg-white shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
      : "border-[#472847] bg-[#101316] shadow-[0_8px_24px_rgba(0,0,0,0.55)]";

  return (
    <div className="flex min-h-screen w-full flex-col justify-between bg-[#101316] px-4 py-8 text-[#F8F6FA] sm:px-8 lg:px-12">
      <div className="mx-auto flex w-full w-full flex-1 flex-col justify-center gap-8">
        {/* Top Welcome Headline */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="text-center"
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-[#FFD54A]">
            Lenka Ventures • Private Operations
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#F8F6FA] sm:text-4xl">
            WELCOME BACK LENKA&apos;s TEAM
          </h1>
          <p className="mt-2 text-xs text-[#C4B8CC] sm:text-sm">
            Unified command hub for your brands, live orders, 3D catalog &amp; ads.
          </p>
        </motion.div>

        {/* Lenka Ventures Ecosystem Beam (Natural Rectangular Brand Banners) */}
        <section className="relative w-full overflow-hidden rounded-3xl border border-[#472847] bg-[#2E1A2E]/60 px-4 py-8 shadow-2xl sm:px-10 sm:py-10">
          <div className="mb-6 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
              Lenka Ventures Ecosystem
            </p>
            <h2 className="mt-1 text-base font-bold text-[#F8F6FA] sm:text-xl">
              Unified Brands Powered by One Vision
            </h2>
          </div>

          <div
            ref={containerRef}
            className="relative mx-auto flex w-full w-full max-w-[1600px] items-center justify-between gap-4 py-2 sm:gap-10 md:gap-16"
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
                  <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
                </linearGradient>
              </defs>

              {paths.map((beam) => (
                <g key={beam.id}>
                  <path
                    d={beam.d}
                    stroke="#472847"
                    strokeWidth="2"
                    strokeOpacity="0.7"
                  />
                  <motion.path
                    d={beam.d}
                    stroke="url(#adminBeamGrad)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray="52 240"
                    initial={{ strokeDashoffset: 292, opacity: 0.95 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{
                      duration: 2.4,
                      repeat: Infinity,
                      ease: "linear",
                      delay: beam.delay,
                    }}
                  />
                </g>
              ))}
            </svg>

            {/* Left Brand Banners */}
            <div className="relative z-10 flex flex-col items-center justify-center gap-6 sm:gap-8">
              {LEFT_NODES.map((node) => (
                <div key={node.id} className="flex flex-col items-center">
                  <div
                    ref={setNodeRef(node.id)}
                    className={`flex h-14 w-28 items-center justify-center overflow-hidden rounded-2xl border-2 px-2.5 py-1.5 transition-transform duration-300 hover:scale-105 sm:h-16 sm:w-40 ${cardSurface(
                      node.surface
                    )}`}
                  >
                    {node.isSecret ? (
                      <div className="flex items-center gap-1.5 text-center">
                        <span className="text-lg font-extrabold text-[#F8F6FA] sm:text-xl">
                          ?
                        </span>
                        <span className="text-xs font-bold tracking-[0.16em] text-[#C4B8CC]">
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
                  <span className="mt-1.5 rounded-full bg-[#101316]/85 px-2.5 py-0.5 text-[10px] font-semibold text-[#D8CEE0] sm:text-xs">
                    {node.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Center Hub: Lenka Ventures Banner */}
            <div className="relative z-10 flex flex-col items-center justify-center">
              <div
                ref={centerRef}
                className="flex h-20 w-36 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#C4B8CC]/80 bg-white px-4 py-2 shadow-[0_0_40px_rgba(168,85,247,0.35)] transition-transform duration-300 hover:scale-105 sm:h-24 sm:w-52"
              >
                <img
                  src="/images/lenka-ventures.png"
                  alt="Lenka Ventures"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <span className="mt-2.5 rounded-full border border-[#472847] bg-[#101316]/90 px-3.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F8F6FA] sm:text-xs">
                Lenka Ventures
              </span>
            </div>

            {/* Right Brand Banners */}
            <div className="relative z-10 flex flex-col items-center justify-center gap-5 sm:gap-7">
              {RIGHT_NODES.map((node) => (
                <div key={node.id} className="flex flex-col items-center">
                  <div
                    ref={setNodeRef(node.id)}
                    className={`flex h-14 w-28 items-center justify-center overflow-hidden rounded-2xl border-2 px-2.5 py-1.5 transition-transform duration-300 hover:scale-105 sm:h-16 sm:w-40 ${cardSurface(
                      node.surface
                    )}`}
                  >
                    <img
                      src={node.image}
                      alt={node.label}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <span className="mt-1.5 rounded-full bg-[#101316]/85 px-2.5 py-0.5 text-center text-[10px] font-semibold text-[#D8CEE0] sm:text-xs">
                    {node.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom Ecosystem Brand Strip (Matches Main Footer Style) */}
        <div className="w-full overflow-hidden rounded-2xl border border-[#472847] bg-[#2E1A2E]/35 py-4">
          <p className="mb-3 text-center text-[10px] font-bold uppercase tracking-[0.22em] text-[#C4B8CC]">
            Lenka Ventures Ecosystem • Powered by One Vision
          </p>
          <div className="relative overflow-hidden">
            <div className="lenka-eco-track gap-4 px-4">
              {[...MARQUEE_LOGOS, ...MARQUEE_LOGOS, ...MARQUEE_LOGOS].map(
                (brand, idx) => (
                  <div
                    key={`${brand.name}-${idx}`}
                    className={`flex h-12 w-36 shrink-0 items-center justify-center rounded-xl border px-3 py-1.5 shadow-md sm:h-14 sm:w-44 ${
                      brand.dark
                        ? "border-[#472847] bg-[#101316]"
                        : "border-white/20 bg-white"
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

        {/* SpecularButton CTA */}
        <div className="flex justify-center pt-1">
          <SpecularButton
            size="lg"
            radius={18}
            tint="#2B0B3D"
            tintOpacity={0.65}
            textColor="#F8F6FA"
            lineColor="#FFD54A"
            baseColor="#472847"
            intensity={1}
            idleIntensity={0.45}
            shineSize={12}
            shineFade={36}
            thickness={1.4}
            glow={1.1}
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
  );
};

export default AdminWelcome;
