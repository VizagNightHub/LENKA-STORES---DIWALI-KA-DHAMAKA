"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import React, { useEffect, useId, useRef, useState } from "react";

interface AnimatedBeamProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  fromRef: React.RefObject<HTMLDivElement | null>;
  toRef: React.RefObject<HTMLDivElement | null>;
  curvature?: number;
  reverse?: boolean;
  delay?: number;
  duration?: number;
}

function AnimatedBeam({
  containerRef,
  fromRef,
  toRef,
  curvature = 0,
  reverse = false,
  delay = 0,
  duration = 3.2,
}: AnimatedBeamProps) {
  const id = useId();
  const [pathD, setPathD] = useState("");
  const [svgDimensions, setSvgDimensions] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const updatePath = () => {
      if (!containerRef.current || !fromRef.current || !toRef.current) return;
      const containerRect = containerRef.current.getBoundingClientRect();
      const rectA = fromRef.current.getBoundingClientRect();
      const rectB = toRef.current.getBoundingClientRect();

      const width = containerRect.width;
      const height = containerRect.height;
      setSvgDimensions({ width, height });

      const startX = rectA.left - containerRect.left + rectA.width / 2;
      const startY = rectA.top - containerRect.top + rectA.height / 2;
      const endX = rectB.left - containerRect.left + rectB.width / 2;
      const endY = rectB.top - containerRect.top + rectB.height / 2;

      const controlY = startY - curvature;
      const d = `M ${startX},${startY} Q ${(startX + endX) / 2},${controlY} ${endX},${endY}`;
      setPathD(d);
    };

    updatePath();
    const resizeObserver = new ResizeObserver(updatePath);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    window.addEventListener("resize", updatePath);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", updatePath);
    };
  }, [containerRef, fromRef, toRef, curvature]);

  const gradientCoordinates = reverse
    ? { x1: ["90%", "-10%"], x2: ["100%", "0%"] }
    : { x1: ["10%", "110%"], x2: ["0%", "100%"] };

  return (
    <svg
      fill="none"
      width={svgDimensions.width}
      height={svgDimensions.height}
      xmlns="http://www.w3.org/2000/svg"
      className="pointer-events-none absolute left-0 top-0 transform-gpu"
      viewBox={`0 0 ${Math.max(1, svgDimensions.width)} ${Math.max(1, svgDimensions.height)}`}
    >
      <path
        d={pathD}
        stroke="#472847"
        strokeWidth={2}
        strokeOpacity={0.55}
        strokeLinecap="round"
      />
      <path
        d={pathD}
        stroke={`url(#${id})`}
        strokeWidth={2.5}
        strokeOpacity="1"
        strokeLinecap="round"
      />
      <defs>
        <motion.linearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          initial={{ x1: "0%", x2: "0%", y1: "0%", y2: "0%" }}
          animate={{
            x1: gradientCoordinates.x1,
            x2: gradientCoordinates.x2,
            y1: ["0%", "0%"],
            y2: ["0%", "0%"],
          }}
          transition={{
            delay,
            duration,
            ease: [0.16, 1, 0.3, 1],
            repeat: Infinity,
            repeatDelay: 0.4,
          }}
        >
          <stop stopColor="#A855F7" stopOpacity="0" />
          <stop stopColor="#C4B8CC" />
          <stop offset="32.5%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </motion.linearGradient>
      </defs>
    </svg>
  );
}

export function LenkaVenturesBeam() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);
  const storesRef = useRef<HTMLDivElement | null>(null);
  const solarRef = useRef<HTMLDivElement | null>(null);
  const capitalRef = useRef<HTMLDivElement | null>(null);
  const ascendRef = useRef<HTMLDivElement | null>(null);
  const designRef = useRef<HTMLDivElement | null>(null);

  return (
    <section className="relative overflow-hidden rounded-3xl border-2 border-[#472847] bg-gradient-to-b from-[#18111D] via-[#101316] to-[#18111D] p-4 shadow-[0_14px_40px_rgba(43,11,61,0.35)] sm:p-8">
      <div className="mb-6 text-center">
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#C4B8CC] sm:text-xs">
          Connected Ecosystem
        </p>
        <h2 className="mt-1 text-xl font-bold text-[#F8F6FA] sm:text-2xl">
          Brands Powered by Lenka Ventures
        </h2>
      </div>

      <div
        ref={containerRef}
        className="relative mx-auto flex min-h-[300px] w-full max-w-3xl items-center justify-between gap-2 px-1 py-6 sm:min-h-[340px] sm:px-6"
      >
        {/* Left Column: Lenka Stores + Coming Soon (? / LSE) */}
        <div className="z-10 flex flex-col justify-around gap-12 sm:gap-16">
          <Link
            href="/brands/lenka-stores"
            className="group flex flex-col items-center gap-1.5 text-center"
          >
            <div
              ref={storesRef}
              className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-[#472847] bg-[#2E1A2E] p-1 shadow-[0_0_20px_rgba(43,11,61,0.5)] transition group-hover:scale-105 group-hover:border-[#C4B8CC] sm:h-16 sm:w-16"
            >
              <img
                src="/images/lenka-stores.png"
                alt="Lenka Stores"
                className="h-full w-full rounded-full object-cover"
              />
            </div>
            <span className="text-[10px] font-bold text-[#F8F6FA] sm:text-xs">
              Lenka Stores
            </span>
          </Link>

          <div className="group flex flex-col items-center gap-1.5 text-center">
            <div
              ref={solarRef}
              className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-[#472847] bg-[#101316] shadow-[0_0_22px_rgba(168,85,247,0.35)] transition group-hover:scale-105 group-hover:border-[#C4B8CC] sm:h-16 sm:w-16"
            >
              <span className="text-lg font-black leading-none text-[#F8F6FA] sm:text-xl">
                ?
              </span>
              <span className="mt-0.5 text-[9px] font-extrabold tracking-widest text-[#C4B8CC] sm:text-[10px]">
                LSE
              </span>
            </div>
            <span className="text-[10px] font-bold text-[#C4B8CC] sm:text-xs">
              Coming Soon
            </span>
          </div>
        </div>

        {/* Center Hub: Lenka Ventures */}
        <div className="z-10 flex flex-col items-center gap-2 text-center">
          <Link
            href="/brands/lenka-ventures"
            className="group flex flex-col items-center gap-2"
          >
            <div
              ref={centerRef}
              className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-[#C4B8CC] bg-[#2E1A2E] p-1.5 shadow-[0_0_36px_rgba(168,85,247,0.5)] transition group-hover:scale-105 sm:h-24 sm:w-24"
            >
              <img
                src="/images/lenka-ventures.png"
                alt="Lenka Ventures"
                className="h-full w-full rounded-full object-cover"
              />
            </div>
            <span className="rounded-full border border-[#472847] bg-[#2B0B3D] px-3 py-1 text-[10px] font-extrabold tracking-wider text-[#F8F6FA] sm:text-xs">
              LENKA VENTURES
            </span>
          </Link>
        </div>

        {/* Right Column: Lenka Capital + Lenka Ascend + Lenka Design Studios */}
        <div className="z-10 flex flex-col justify-between gap-6 sm:gap-8">
          <Link
            href="/brands/lenka-capital"
            className="group flex flex-col items-center gap-1.5 text-center"
          >
            <div
              ref={capitalRef}
              className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#472847] bg-[#2E1A2E] p-1 shadow-[0_0_18px_rgba(43,11,61,0.5)] transition group-hover:scale-105 group-hover:border-[#C4B8CC] sm:h-14 sm:w-14"
            >
              <img
                src="/images/lenka-capital.png"
                alt="Lenka Capital"
                className="h-full w-full rounded-full object-cover"
              />
            </div>
            <span className="text-[10px] font-bold text-[#F8F6FA] sm:text-xs">
              Lenka Capital
            </span>
          </Link>

          <Link
            href="/brands/lenka-ascend"
            className="group flex flex-col items-center gap-1.5 text-center"
          >
            <div
              ref={ascendRef}
              className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#472847] bg-[#2E1A2E] p-1 shadow-[0_0_18px_rgba(43,11,61,0.5)] transition group-hover:scale-105 group-hover:border-[#C4B8CC] sm:h-14 sm:w-14"
            >
              <img
                src="/images/lenka-ascend.png"
                alt="Lenka Ascend"
                className="h-full w-full rounded-full object-cover"
              />
            </div>
            <span className="text-[10px] font-bold text-[#F8F6FA] sm:text-xs">
              Lenka Ascend
            </span>
          </Link>

          <Link
            href="/brands/lenka-design-studios"
            className="group flex flex-col items-center gap-1.5 text-center"
          >
            <div
              ref={designRef}
              className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#472847] bg-[#2E1A2E] p-1 shadow-[0_0_18px_rgba(43,11,61,0.5)] transition group-hover:scale-105 group-hover:border-[#C4B8CC] sm:h-14 sm:w-14"
            >
              <img
                src="/images/lenka-design-studios.png"
                alt="Lenka Design Studios"
                className="h-full w-full rounded-full object-cover"
              />
            </div>
            <span className="text-[10px] font-bold text-[#F8F6FA] sm:text-xs">
              Lenka Design Studios
            </span>
          </Link>
        </div>

        {/* Left -> Center Beams */}
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={storesRef}
          toRef={centerRef}
          curvature={-35}
          delay={0}
        />
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={solarRef}
          toRef={centerRef}
          curvature={35}
          delay={0.6}
        />

        {/* Right -> Center Beams */}
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={capitalRef}
          toRef={centerRef}
          curvature={-35}
          reverse
          delay={0.3}
        />
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={ascendRef}
          toRef={centerRef}
          curvature={0}
          reverse
          delay={0.9}
        />
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={designRef}
          toRef={centerRef}
          curvature={35}
          reverse
          delay={1.2}
        />
      </div>
    </section>
  );
}
