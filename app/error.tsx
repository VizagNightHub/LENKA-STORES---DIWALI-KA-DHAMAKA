"use client";

import { ArrowLeft, RotateCcw, ZapOff } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("LENKA STORES Error:", error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#101316] px-4 py-12 text-[#F8F6FA]">
      <div className="w-full max-w-lg rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-7 text-center shadow-[0_16px_44px_rgba(43,11,61,0.45)] sm:p-10">
        <div className="mb-6 flex justify-center">
          <LenkaLogo />
        </div>

        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#472847] bg-[#101316] text-[#C4B8CC]">
          <ZapOff className="h-7 w-7 text-amber-400" />
        </div>

        <h1 className="text-xl font-bold text-[#F8F6FA] sm:text-2xl">
          Whoa—our server just tripped over a sparkler wire.
        </h1>

        <p className="mt-2.5 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
          Don&apos;t worry, your cart and orders are completely safe. Hit relight
          below and we&apos;ll be right back.
        </p>

        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-3 text-xs font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] sm:text-sm"
          >
            <RotateCcw className="h-4 w-4" />
            Relight Page
          </button>

          <Link
            href="/"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#101316] px-5 py-3 text-xs font-bold text-[#F8F6FA] transition hover:border-[#C4B8CC] sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Store
          </Link>
        </div>

        <p className="mt-7 border-t border-[#472847] pt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C4B8CC]/75">
          LENKA DESIGN STUDIO · LENKA VENTURES
        </p>
      </div>
    </main>
  );
}
