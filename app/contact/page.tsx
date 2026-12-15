import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

export default function ContactPage() {
  return (
    <main className="min-h-screen bg-[#101316] px-4 py-10 pb-24 text-[#F8F6FA] sm:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LenkaLogo compact />
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#C4B8CC] transition hover:text-[#F8F6FA]"
          >
            ← Back to LENKA STORES
          </Link>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
            Customer &amp; Order Support
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F8F6FA] sm:text-4xl">
            Contact LENKA STORES
          </h1>
          <p className="mt-3 text-sm text-[#C4B8CC]">
            Questions about products, combo packs, bulk pre-bookings, or UTR
            verification? Reach our team directly.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-[0_10px_30px_rgba(43,11,61,0.28)]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#C4B8CC]">
              Phone &amp; WhatsApp
            </p>
            <p className="mt-2 text-lg font-bold text-[#F8F6FA]">
              +91 89776 27028
            </p>
            <a
              href="https://wa.me/918977627028"
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] px-4 py-2 text-xs font-bold text-[#F8F6FA] transition hover:bg-[#3B1254]"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
              Message on WhatsApp →
            </a>
          </div>

          <div className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-[0_10px_30px_rgba(43,11,61,0.28)]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#C4B8CC]">
              Email
            </p>
            <p className="mt-2 break-all text-lg font-bold text-[#F8F6FA]">
              vardhansai8116@gmail.com
            </p>
            <a
              href="mailto:vardhansai8116@gmail.com"
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#472847] bg-[#101316] px-4 py-2 text-xs font-semibold text-[#C4B8CC] transition hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
            >
              <Mail className="h-3.5 w-3.5" />
              Hyderabad &amp; Visakhapatnam Ops
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}
