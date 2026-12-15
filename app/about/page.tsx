import Link from "next/link";
import { LenkaVenturesBeam } from "@/components/about/LenkaVenturesBeam";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { BrandSocialIcon } from "@/components/ui/pushpin-tear-footer";

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-[#101316] px-4 py-10 pb-24 text-[#F8F6FA] sm:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LenkaLogo compact />
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#C4B8CC] hover:text-[#F8F6FA]"
          >
            ← Back to LENKA STORES
          </Link>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
            About Lenka Ventures
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F8F6FA] sm:text-4xl">
            Direct From Lenka Stores to AP &amp; Telangana
          </h1>
        </div>

        {/* Animated Ecosystem Beam */}
        <LenkaVenturesBeam />

        <div className="space-y-4 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 text-sm leading-relaxed text-[#C4B8CC] shadow-[0_10px_30px_rgba(43,11,61,0.3)] sm:p-8 sm:text-base">
          <p>
            <strong className="text-[#F8F6FA]">LENKA STORES</strong> is operated by{" "}
            <strong className="text-[#F8F6FA]">Lenka Ventures</strong>, founded in
            2026 by Lenka Vardhan Sai across Hyderabad and Visakhapatnam.
          </p>
          <p>
            For <strong className="text-[#F8F6FA]">Diwali Ka Dhamaka</strong>, we
            source genuine firecracker combo packs directly from Lenka Stores,
            and dispatch pre-booked orders across Andhra Pradesh and
            Telangana without middleman markups.
          </p>
          <p>
            Alongside seasonal festive combos, LENKA STORES curates heavyweight
            streetwear, ANC audio gear, and limited-edition D-27 releases—all
            backed by prepaid UPI checkout and direct team verification.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-5 shadow-sm">
            <p className="text-xs text-[#C4B8CC]">Sourcing Hub</p>
            <p className="mt-1 font-bold text-[#F8F6FA]">Lenka Stores, AP</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-5 shadow-sm">
            <p className="text-xs text-[#C4B8CC]">Delivery Regions</p>
            <p className="mt-1 font-bold text-[#F8F6FA]">AP &amp; Telangana</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-5 shadow-sm">
            <p className="text-xs text-[#C4B8CC]">Order Model</p>
            <p className="mt-1 font-bold text-[#F8F6FA]">Prepaid UPI + UTR</p>
          </div>
        </div>

        {/* Design Studio & Parent Company Credits */}
        <div className="rounded-2xl border-2 border-[#472847] bg-gradient-to-r from-[#2B0B3D] to-[#2E1A2E] p-5 text-center shadow-md sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
            Website Architecture &amp; Craft
          </p>
          <p className="mt-1.5 text-base font-extrabold tracking-wide text-[#F8F6FA] sm:text-lg">
            Designed &amp; Developed by LENKA DESIGN STUDIOS
          </p>
          <p className="mt-1 text-xs font-bold uppercase tracking-[0.2em] text-[#C4B8CC]">
            Powered by LENKA VENTURES
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-[#2E1A2E] pt-6 text-xs font-semibold">
          <span className="uppercase tracking-widest text-[#C4B8CC]">Follow us:</span>
          <a
            href="https://www.instagram.com/the_lenka_8116"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-[#472847] bg-[#2E1A2E] px-4 py-2 text-[#F8F6FA] transition hover:border-[#C4B8CC]"
          >
            <BrandSocialIcon name="ig" className="h-4 w-4" />
            <span>Instagram</span>
          </a>
          <a
            href="https://www.youtube.com/channel/UC0sC5Fil2UV9W24JKoafzpg"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-[#472847] bg-[#2E1A2E] px-4 py-2 text-[#F8F6FA] transition hover:border-[#C4B8CC]"
          >
            <BrandSocialIcon name="youtube" className="h-4 w-4" />
            <span>YouTube</span>
          </a>
        </div>
      </div>
    </main>
  );
}
