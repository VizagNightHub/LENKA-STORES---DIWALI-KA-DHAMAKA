"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";

interface BeamPath {
  id: string;
  d: string;
  reverse?: boolean;
  delay: number;
}

const LEFT_NODES = [
  {
    id: "lenka-stores",
    label: "Lenka Stores",
    image: "/images/lenka-stores.png",
    isSecret: false,
  },
  {
    id: "lenka-solar-soon",
    label: "Coming Soon",
    image: "",
    isSecret: true,
  },
];

const RIGHT_NODES = [
  {
    id: "lenka-capital",
    label: "Lenka Capital",
    image: "/images/lenka-capital.png",
  },
  {
    id: "lenka-ascend",
    label: "Lenka Ascend",
    image: "/images/lenka-ascend.png",
  },
  {
    id: "lenka-design-studios",
    label: "Lenka Design Studios",
    image: "/images/lenka-design-studios.png",
  },
];

export const LenkaVenturesBeam = () => {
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
      const d = `M ${sx} ${sy} C ${sx + ctrlOffset} ${sy}, ${cx - ctrlOffset} ${cy}, ${cx} ${cy}`;
      nextPaths.push({
        id: `beam-${node.id}`,
        d,
        reverse: false,
        delay: idx * 0.6,
      });
    });

    RIGHT_NODES.forEach((node, idx) => {
      const el = nodeRefs.current[node.id];
      if (!el) return;
      const r = el.getBoundingClientRect();
      const sx = r.left - cRect.left + r.width / 2;
      const sy = r.top - cRect.top + r.height / 2;
      const ctrlOffset = Math.max(40, Math.abs(sx - cx) * 0.5);
      const d = `M ${sx} ${sy} C ${sx - ctrlOffset} ${sy}, ${cx + ctrlOffset} ${cy}, ${cx} ${cy}`;
      nextPaths.push({
        id: `beam-${node.id}`,
        d,
        reverse: true,
        delay: idx * 0.5 + 0.3,
      });
    });

    setSvgSize({ width: cRect.width, height: cRect.height });
    setPaths(nextPaths);
  }, []);

  useEffect(() => {
    updatePaths();
    const timer = setTimeout(updatePaths, 150);

    const observer = new ResizeObserver(() => {
      updatePaths();
    });
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    window.addEventListener("resize", updatePaths);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("resize", updatePaths);
    };
  }, [updatePaths]);

  return (
    <section className="relative w-full overflow-hidden rounded-3xl border border-[#472847] bg-[#2E1A2E]/60 px-3 py-8 shadow-2xl sm:px-8 sm:py-12">
      <div className="mb-6 text-center sm:mb-8">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#C4B8CC] uppercase">
          Lenka Ventures Ecosystem
        </p>
        <h2 className="mt-1.5 text-lg font-bold text-[#F8F6FA] sm:text-2xl">
          Unified Brands Powered by One Vision
        </h2>
      </div>

      <div
        ref={containerRef}
        className="relative mx-auto flex w-full max-w-4xl items-center justify-between gap-4 py-2 sm:gap-12 md:gap-20"
      >
        {/* Dynamic SVG Beams */}
        <svg
          width={svgSize.width}
          height={svgSize.height}
          viewBox={`0 0 ${Math.max(svgSize.width, 1)} ${Math.max(svgSize.height, 1)}`}
          fill="none"
          className="pointer-events-none absolute inset-0 z-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="lenkaBeamGrad"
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
                strokeOpacity="0.65"
              />
              <motion.path
                d={beam.d}
                stroke="url(#lenkaBeamGrad)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="48 220"
                initial={{ strokeDashoffset: 268, opacity: 0.9 }}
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

        {/* Left Column */}
        <div className="relative z-10 flex flex-col items-center justify-center gap-7 sm:gap-10">
          {LEFT_NODES.map((node) => (
            <div key={node.id} className="flex flex-col items-center">
              <div
                ref={setNodeRef(node.id)}
                className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#472847] bg-[#101316] p-2.5 shadow-lg transition-transform duration-300 hover:scale-105 hover:border-[#C4B8CC] sm:h-20 sm:w-20 sm:p-3"
              >
                {node.isSecret ? (
                  <div className="flex flex-col items-center justify-center text-center leading-none">
                    <span className="text-xl font-extrabold text-[#F8F6FA] sm:text-2xl">
                      ?
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold tracking-[0.16em] text-[#C4B8CC] sm:text-xs">
                      LSE
                    </span>
                  </div>
                ) : (
                  <img
                    src={node.image}
                    alt={node.label}
                    className="h-full w-full object-contain"
                    loading="eager"
                    decoding="async"
                  />
                )}
              </div>
              <span className="mt-2 max-w-[84px] rounded-full bg-[#101316]/85 px-2 py-0.5 text-center text-[10px] font-semibold leading-tight text-[#D8CEE0] sm:max-w-[130px] sm:text-xs">
                {node.label}
              </span>
            </div>
          ))}
        </div>

        {/* Center Hub: Lenka Ventures */}
        <div className="relative z-10 flex flex-col items-center justify-center">
          <div
            ref={centerRef}
            className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#C4B8CC]/70 bg-[#101316] p-3 shadow-[0_0_35px_rgba(168,85,247,0.3)] transition-transform duration-300 hover:scale-105 sm:h-28 sm:w-28 sm:p-3.5"
          >
            <img
              src="/images/lenka-ventures.png"
              alt="Lenka Ventures"
              className="h-full w-full object-contain"
              loading="eager"
              decoding="async"
            />
          </div>
          <span className="mt-2.5 rounded-full border border-[#472847] bg-[#101316]/90 px-3 py-0.5 text-center text-[11px] font-bold tracking-wider text-[#F8F6FA] uppercase sm:text-xs">
            Lenka Ventures
          </span>
        </div>

        {/* Right Column */}
        <div className="relative z-10 flex flex-col items-center justify-center gap-6 sm:gap-8">
          {RIGHT_NODES.map((node) => (
            <div key={node.id} className="flex flex-col items-center">
              <div
                ref={setNodeRef(node.id)}
                className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#472847] bg-[#101316] p-2.5 shadow-lg transition-transform duration-300 hover:scale-105 hover:border-[#C4B8CC] sm:h-20 sm:w-20 sm:p-3"
              >
                <img
                  src={node.image}
                  alt={node.label}
                  className="h-full w-full object-contain"
                  loading="eager"
                  decoding="async"
                />
              </div>
              <span className="mt-2 max-w-[84px] rounded-full bg-[#101316]/85 px-2 py-0.5 text-center text-[10px] font-semibold leading-tight text-[#D8CEE0] sm:max-w-[140px] sm:text-xs">
                {node.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default LenkaVenturesBeam;
