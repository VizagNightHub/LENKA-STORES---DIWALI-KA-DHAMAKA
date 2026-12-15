import Link from "next/link";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#101316] px-4 py-10 pb-24 text-[#F8F6FA] sm:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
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
            Policies
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[#F8F6FA] sm:text-4xl">
            Terms, Shipping &amp; Refund Policy
          </h1>
        </div>

        <div className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-[0_10px_30px_rgba(43,11,61,0.28)] sm:p-8">
          <ul className="list-disc space-y-4 pl-5 text-sm leading-relaxed text-[#C4B8CC]">
            <li>
              <strong className="text-[#F8F6FA]">Pan-India Shipping:</strong>{" "}
              Fashion Wear, Electronics, and New Launch items ship across India.
            </li>
            <li>
              <strong className="text-[#F8F6FA]">Fireworks Restriction:</strong>{" "}
              Diwali Ka Dhamaka firecracker combos are supplied strictly within
              Andhra Pradesh &amp; Telangana to buyers aged 18+ in compliance
              with safety regulations.
            </li>
            <li>
              <strong className="text-[#F8F6FA]">Prepaid Verification:</strong>{" "}
              All orders are verified against your 12-digit UTR and payment
              screenshot before dispatch. Duplicate UTRs are automatically
              rejected.
            </li>
            <li>
              <strong className="text-[#F8F6FA]">Returns &amp; Refunds:</strong>{" "}
              Damaged or wrong electronics/fashion items must be reported on
              WhatsApp (+91 89776 27028) within 48 hours of delivery with an
              unboxing video. Cancelled or unverified orders are refunded to the
              source UPI ID within 3–5 business days.
            </li>
          </ul>
        </div>
      </div>
    </main>
  );
}
