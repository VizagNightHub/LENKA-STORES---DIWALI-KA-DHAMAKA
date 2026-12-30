"use client";

import React from "react";
import { ArrowRight } from "lucide-react";

interface AdminWelcomeProps {
  onEnter?: () => void;
  onGetStarted?: () => void;
  userEmail?: string | null;
}

interface BrandBanner {
  name: string;
  src: string;
  bgClass: string;
  paddingClass?: string;
}

const BRAND_LOGOS: BrandBanner[] = [
  {
    name: "Lenka Ventures",
    src: "/images/lenka-ventures.png",
    bgClass: "bg-white border border-[#E5E5E7]",
    paddingClass: "px-5 py-2.5",
  },
  {
    name: "Lenka Stores",
    src: "/images/lenka-stores.png",
    bgClass: "bg-[#101518] border border-[#E5E5E7]",
    paddingClass: "px-5 py-2.5",
  },
  {
    name: "Lenka Capital",
    src: "/images/lenka-capital.png",
    bgClass: "bg-white border border-[#E5E5E7]",
    paddingClass: "px-5 py-2.5",
  },
  {
    name: "Lenka Ascend",
    src: "/images/lenka-ascend.png",
    bgClass: "bg-white border border-[#E5E5E7]",
    paddingClass: "px-5 py-2.5",
  },
  {
    name: "Lenka Design Studios",
    src: "/images/lenka-design-studios.png",
    bgClass: "bg-white border border-[#E5E5E7]",
    paddingClass: "px-5 py-2.5",
  },
];

// Double the set inside each half so ultrawide monitors never show an empty gap
const MARQUEE_GROUP = BRAND_LOGOS.concat(BRAND_LOGOS);
const WELCOME_TEXT = "WELCOME BACK LENKA's TEAM";

const BEAM_PATHS = [
  { d: "M 270 105 C 390 105, 420 160, 510 160", dur: "2.8s", begin: "0s" },
  { d: "M 270 215 C 390 215, 420 160, 510 160", dur: "3.2s", begin: "0.7s" },
  { d: "M 690 160 C 780 160, 810 58, 930 58", dur: "2.6s", begin: "0.3s" },
  { d: "M 690 160 C 780 160, 810 160, 930 160", dur: "2.4s", begin: "1.1s" },
  { d: "M 690 160 C 780 160, 810 262, 930 262", dur: "3.0s", begin: "0.5s" },
];

export function AdminWelcome({
  onEnter,
  onGetStarted,
  userEmail,
}: AdminWelcomeProps) {
  const letters = WELCOME_TEXT.split("");
  const handleStart = onEnter || onGetStarted || (() => {});

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#F7F7F8] text-[#111111] flex flex-col">
      {/* Main Content */}
      <div className="relative z-10 flex-1 w-full flex flex-col justify-between px-4 sm:px-8 lg:px-12 py-6 sm:py-8 gap-6">
        {/* Top Heading */}
        <header className="text-center flex flex-col items-center gap-2 pt-1">
          <span className="inline-flex items-center rounded-full border border-[#E5E5E7] bg-[#FFFFFF] px-3 py-1 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#52525B]">
            Lenka Ventures • Private Operations
          </span>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-[#111111]">
            LENKA STORES ADMIN PANEL
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B] max-w-xl">
            Unified command hub for your brands, live orders, 3D catalog &amp; ads.
            {userEmail ? (
              <span className="block sm:inline sm:ml-2 text-[#111111] font-medium">
                • {userEmail}
              </span>
            ) : null}
          </p>
        </header>

        {/* Center Ecosystem Beam (Natural Rectangular Banners + Subtle Monochrome Beams) */}
        <section className="w-full max-w-[1550px] mx-auto rounded-3xl border border-[#E5E5E7] bg-[#FFFFFF] px-4 sm:px-8 lg:px-12 py-7 sm:py-10 shadow-[0_1px_3px_rgba(17,17,17,0.05)]">
          <div className="text-center mb-6 sm:mb-8">
            <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.25em] text-[#71717A] font-semibold">
              Lenka Ventures Ecosystem
            </p>
            <h2 className="text-lg sm:text-2xl font-bold text-[#111111] mt-1">
              Unified Brands Powered by One Vision
            </h2>
          </div>

          <div className="relative grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-8 lg:gap-6">
            {/* Decorative SVG Beams with Animated Pulses on Desktop */}
            <svg
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute inset-0 w-full h-full z-0"
              viewBox="0 0 1200 320"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="lenkaBeamPulse" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#111111" stopOpacity="0" />
                  <stop offset="50%" stopColor="#111111" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#71717A" stopOpacity="0" />
                </linearGradient>
              </defs>

              {BEAM_PATHS.map((beam, i) => (
                <g key={i}>
                  <path
                    d={beam.d}
                    fill="none"
                    stroke="#D4D4D8"
                    strokeWidth="1.5"
                  />
                  <path
                    d={beam.d}
                    fill="none"
                    stroke="url(#lenkaBeamPulse)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeDasharray="60 280"
                  >
                    <animate
                      attributeName="stroke-dashoffset"
                      from="340"
                      to="0"
                      dur={beam.dur}
                      begin={beam.begin}
                      repeatCount="indefinite"
                    />
                  </path>
                </g>
              ))}
            </svg>

            {/* Left Column */}
            <div className="relative z-10 flex flex-col items-center lg:items-end justify-center gap-6">
              <div className="flex flex-col items-center gap-2">
                <div className="w-48 sm:w-56 h-20 rounded-2xl bg-[#101518] border border-[#E5E5E7] px-4 py-2.5 flex items-center justify-center shadow-[0_1px_2px_rgba(17,17,17,0.06)] hover:border-[#111111] transition-colors">
                  <img
                    src="/images/lenka-stores.png"
                    alt="Lenka Stores"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <span className="text-[11px] font-semibold text-[#52525B]">
                  Lenka Stores
                </span>
              </div>

              <div className="flex flex-col items-center gap-2">
                <div className="w-48 sm:w-56 h-20 rounded-2xl bg-[#F4F4F5] border border-[#D4D4D8] border-dashed px-4 py-2.5 flex flex-col items-center justify-center">
                  <span className="text-sm font-bold tracking-wider text-[#111111]">
                    ? LSE
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-[#71717A]">
                  Coming Soon
                </span>
              </div>
            </div>

            {/* Center Hub */}
            <div className="relative z-10 flex flex-col items-center justify-center gap-3 px-2">
              <div className="w-60 sm:w-72 h-28 sm:h-32 rounded-3xl bg-[#FFFFFF] border-2 border-[#111111] px-6 py-4 flex items-center justify-center shadow-[0_6px_24px_rgba(17,17,17,0.08)]">
                <img
                  src="/images/lenka-ventures.png"
                  alt="Lenka Ventures"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <span className="px-4 py-1 rounded-full bg-[#111111] text-[11px] font-bold tracking-[0.2em] text-[#FFFFFF]">
                LENKA VENTURES
              </span>
            </div>

            {/* Right Column */}
            <div className="relative z-10 flex flex-col items-center lg:items-start justify-center gap-5">
              {[
                { name: "Lenka Capital", src: "/images/lenka-capital.png" },
                { name: "Lenka Ascend", src: "/images/lenka-ascend.png" },
                {
                  name: "Lenka Design Studios",
                  src: "/images/lenka-design-studios.png",
                },
              ].map((brand) => (
                <div key={brand.name} className="flex flex-col items-center gap-1.5">
                  <div className="w-48 sm:w-56 h-20 rounded-2xl bg-[#FFFFFF] border border-[#E5E5E7] px-4 py-2.5 flex items-center justify-center shadow-[0_1px_2px_rgba(17,17,17,0.05)] hover:border-[#D4D4D8] hover:scale-[1.02] transition-all">
                    <img
                      src={brand.src}
                      alt={brand.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-[#52525B]">
                    {brand.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Animated Welcome Banner */}
        <div className="w-full text-center py-2 sm:py-3">
          <h2
            aria-label={WELCOME_TEXT}
            className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-[0.06em] sm:tracking-[0.1em] select-none [perspective:600px]"
          >
            {letters.map((char, idx) => (
              <span
                key={idx}
                className={`lenka-letter-build ${
                  char === " "
                    ? "w-2 sm:w-4"
                    : idx >= 13
                    ? "text-[#52525B]"
                    : "text-[#111111]"
                }`}
                style={{ animationDelay: `${idx * 55}ms` }}
              >
                {char === " " ? "\u00A0" : char}
              </span>
            ))}
          </h2>
        </div>

        {/* Seamless Full-Width Logo Marquee */}
        <div className="w-full rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] py-4 sm:py-5 overflow-hidden">
          <p className="text-center text-[10px] sm:text-[11px] uppercase tracking-[0.25em] text-[#71717A] font-semibold mb-3.5">
            Lenka Ventures Ecosystem • Powered by One Vision
          </p>

          <div className="lenka-eco-marquee-mask">
            <div className="lenka-eco-marquee-track">
              <div className="lenka-eco-marquee-group">
                {MARQUEE_GROUP.map((brand, idx) => (
                  <div
                    key={`g1-${brand.name}-${idx}`}
                    className={`h-16 sm:h-20 w-44 sm:w-52 shrink-0 rounded-2xl ${brand.bgClass} ${brand.paddingClass ?? "px-4 py-2"} flex items-center justify-center shadow-[0_1px_2px_rgba(17,17,17,0.05)]`}
                  >
                    <img
                      src={brand.src}
                      alt={brand.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ))}
              </div>

              <div className="lenka-eco-marquee-group" aria-hidden="true">
                {MARQUEE_GROUP.map((brand, idx) => (
                  <div
                    key={`g2-${brand.name}-${idx}`}
                    className={`h-16 sm:h-20 w-44 sm:w-52 shrink-0 rounded-2xl ${brand.bgClass} ${brand.paddingClass ?? "px-4 py-2"} flex items-center justify-center shadow-[0_1px_2px_rgba(17,17,17,0.05)]`}
                  >
                    <img
                      src={brand.src}
                      alt=""
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom CTA Button */}
        <div className="flex justify-center pb-2">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-[#111111] px-10 py-4 text-base font-semibold tracking-wide text-[#FFFFFF] shadow-sm transition hover:bg-[#27272A]"
          >
            Get Started
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
