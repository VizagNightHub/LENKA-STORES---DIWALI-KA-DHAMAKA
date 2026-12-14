"use client";

import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Mail,
  MapPin,
  MessageCircle,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { BRAND_PROFILES, FOUNDER_INFO } from "@/data/brands";

export default function BrandDetailPage() {
  const params = useParams();
  const slug = String(params?.slug || "");
  const brand =
    BRAND_PROFILES.find((b) => b.slug === slug) || BRAND_PROFILES[0];

  return (
    <main className="min-h-screen bg-[#101316] px-4 py-8 pb-24 text-[#F8F6FA] sm:px-8 md:pb-14">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LenkaLogo compact />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B8CC] hover:text-[#F8F6FA] sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to LENKA STORES
          </Link>
        </div>

        {/* Hero Company Card */}
        <section className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-[0_12px_36px_rgba(43,11,61,0.35)] sm:p-8">
          <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
            <div
              className={`flex h-24 w-48 shrink-0 items-center justify-center rounded-2xl border-2 border-[#472847] p-3 shadow-md ${
                brand.darkLogoBg ? "bg-[#101316]" : "bg-[#F8F6FA]"
              }`}
            >
              <img
                src={brand.logo}
                alt={brand.name}
                className="h-full w-full object-contain"
              />
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#F8F6FA]">
                <Building2 className="h-3 w-3" />
                {brand.category}
              </span>
              <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#F8F6FA] sm:text-3xl">
                {brand.name}
              </h1>
              <p className="mt-1 text-xs font-medium text-[#C4B8CC] sm:text-sm">
                {brand.tagline}
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#C4B8CC]/80">
                <MapPin className="h-3.5 w-3.5 text-[#F8F6FA]" />
                {brand.location}
              </p>
            </div>
          </div>

          <div className="mt-6 border-t border-[#472847] pt-5">
            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[#C4B8CC]">
              What We Do
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#F8F6FA]/90 sm:text-base">
              {brand.overview}
            </p>

            <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {brand.highlights.map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-2 rounded-xl border border-[#472847] bg-[#101316] p-3 text-xs text-[#C4B8CC]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={brand.ctaHref}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-2.5 text-xs font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] sm:text-sm"
              >
                {brand.ctaLabel}
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <a
                href={`https://wa.me/${FOUNDER_INFO.whatsapp}?text=${encodeURIComponent(
                  `Hi, I'd like to know more about ${brand.name}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#101316] px-5 py-2.5 text-xs font-bold text-[#F8F6FA] transition hover:border-[#C4B8CC] sm:text-sm"
              >
                <MessageCircle className="h-4 w-4 text-emerald-400" />
                WhatsApp Enquiry
              </a>
            </div>
          </div>
        </section>

        {/* Founder & Leadership Card */}
        <section className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-md sm:p-7">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#C4B8CC]">
            <UserCheck className="h-3.5 w-3.5 text-[#F8F6FA]" />
            Founder &amp; Leadership
          </p>
          <h2 className="mt-2 text-xl font-bold text-[#F8F6FA] sm:text-2xl">
            {FOUNDER_INFO.name}
          </h2>
          <p className="text-xs font-semibold text-[#C4B8CC]">
            {FOUNDER_INFO.role}
          </p>
          <p className="mt-3 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
            {FOUNDER_INFO.bio}
          </p>

          <div className="mt-4 flex flex-wrap gap-2.5 text-xs font-semibold">
            <a
              href={`mailto:${FOUNDER_INFO.email}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#101316] px-3.5 py-2 text-[#F8F6FA] hover:border-[#C4B8CC]"
            >
              <Mail className="h-3.5 w-3.5 text-[#C4B8CC]" />
              {FOUNDER_INFO.email}
            </a>
            <a
              href={`https://wa.me/${FOUNDER_INFO.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#101316] px-3.5 py-2 text-[#F8F6FA] hover:border-[#C4B8CC]"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
              {FOUNDER_INFO.phoneDisplay}
            </a>
          </div>
        </section>

        {/* Switch to Other Sister Brands */}
        <section className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-5 sm:p-6">
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.2em] text-[#C4B8CC]">
            Explore All Lenka Ventures Brands
          </p>
          <div className="flex flex-wrap gap-2">
            {BRAND_PROFILES.map((b) => {
              const active = b.slug === brand.slug;
              return (
                <Link
                  key={b.slug}
                  href={`/brands/${b.slug}`}
                  className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                    active
                      ? "border-[#C4B8CC] bg-[#2B0B3D] text-[#F8F6FA]"
                      : "border-[#472847] bg-[#101316] text-[#C4B8CC] hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
                  }`}
                >
                  {b.name}
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
