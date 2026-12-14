import { ArrowLeft, Flame, PackageSearch, Sparkles } from "lucide-react";
import Link from "next/link";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#101316] px-4 py-12 text-[#F8F6FA]">
      <div className="w-full max-w-lg rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-7 text-center shadow-[0_16px_44px_rgba(43,11,61,0.45)] sm:p-10">
        <div className="mb-6 flex justify-center">
          <LenkaLogo />
        </div>

        <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] px-4 py-1.5 text-xs font-bold tracking-widest text-[#C4B8CC]">
          <Sparkles className="h-3.5 w-3.5 text-[#F8F6FA]" />
          ERROR 404 • SHELF EMPTY
        </div>

        <h1 className="text-6xl font-black tracking-tight text-[#F8F6FA] sm:text-7xl">
          404
        </h1>

        <h2 className="mt-3 text-lg font-bold text-[#F8F6FA] sm:text-xl">
          This shelf is emptier than a Diwali sky at 2 AM.
        </h2>

        <p className="mt-2.5 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
          Either this link took a wrong turn at KPHB, or the drop vanished faster
          than our best-selling cracker combo.
        </p>

        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
          <Link
            href="/"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-3 text-xs font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Store
          </Link>

          <Link
            href="/diwali-ka-dhamaka"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#101316] px-5 py-3 text-xs font-bold text-[#F8F6FA] transition hover:border-[#C4B8CC] sm:text-sm"
          >
            <Flame className="h-4 w-4 text-amber-400" />
            Diwali Combos
          </Link>
        </div>

        <Link
          href="/track-order"
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B8CC] hover:text-[#F8F6FA] hover:underline"
        >
          <PackageSearch className="h-3.5 w-3.5" />
          Looking for your order? Track it here
        </Link>

        <p className="mt-7 border-t border-[#472847] pt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C4B8CC]/75">
          LENKA DESIGN STUDIO · LENKA VENTURES
        </p>
      </div>
    </main>
  );
}
