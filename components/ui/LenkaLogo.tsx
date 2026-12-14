"use client";

import Link from "next/link";

interface LenkaLogoProps {
  className?: string;
  compact?: boolean;
}

export function LenkaLogo({ className = "", compact = false }: LenkaLogoProps) {
  return (
    <Link
      href="/"
      aria-label="LENKA STORE Home"
      className={`inline-flex items-center gap-2.5 group select-none ${className}`}
    >
      {/* Geometric LS Monogram matching the header preview */}
      <svg
        width={compact ? 30 : 34}
        height={compact ? 30 : 34}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform duration-200 group-hover:scale-105"
      >
        {/* Outer subtle #2E1A2E frame */}
        <rect
          x="1"
          y="1"
          width="38"
          height="38"
          rx="8"
          fill="#101316"
          stroke="#2E1A2E"
          strokeWidth="1.5"
        />
        {/* Bold L */}
        <path
          d="M9 10H13.5V26H21V30H9V10Z"
          fill="#F8F6FA"
        />
        {/* Interlocking Geometric S */}
        <path
          d="M31 14.5C31 11.8 28.8 10 25.5 10H20.5C17.5 10 15.5 11.7 15.5 14.2C15.5 16.8 17.3 18.1 20.8 18.8L24.5 19.5C26.5 19.9 27.2 20.6 27.2 21.8C27.2 23.1 26.1 24 24.3 24H19.5V28H24.8C28.6 28 31.2 26 31.2 22.8C31.2 20 29.4 18.4 25.8 17.7L22.1 17C20.3 16.6 19.6 16 19.6 14.9C19.6 13.8 20.6 13.2 22.2 13.2H26.8V14.5H31Z"
          fill="#F8F6FA"
        />
      </svg>

      {/* Stacked LENKA / STORE Wordmark */}
      <div className="flex flex-col leading-none">
        <span className="text-[15px] sm:text-[17px] font-extrabold tracking-[0.12em] text-[#F8F6FA]">
          LENKA
        </span>
        <span className="text-[10px] sm:text-[11px] font-medium tracking-[0.26em] text-[#C4B8CC] mt-0.5">
          STORE
        </span>
      </div>
    </Link>
  );
}
