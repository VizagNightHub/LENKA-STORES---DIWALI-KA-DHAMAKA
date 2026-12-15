import Link from "next/link";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

export default function PrivacyPage() {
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
            Data &amp; Privacy
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[#F8F6FA] sm:text-4xl">
            Privacy Policy
          </h1>
        </div>

        <div className="space-y-4 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 text-sm leading-relaxed text-[#C4B8CC] shadow-[0_10px_30px_rgba(43,11,61,0.28)] sm:p-8">
          <p>
            <strong className="text-[#F8F6FA]">LENKA STORES</strong> (operated by{" "}
            <strong className="text-[#F8F6FA]">Lenka Ventures</strong>) collects
            only the details needed to process and deliver your order: your name,
            phone number, delivery address, UPI UTR reference, and payment
            screenshot.
          </p>
          <p>
            We never sell or share your personal data with third-party marketers.
            Payment proofs are used strictly for manual verification by our
            operations team. For data removal requests, email{" "}
            <strong className="text-[#F8F6FA]">vardhansai8116@gmail.com</strong>{" "}
            or message{" "}
            <strong className="text-[#F8F6FA]">+91 89776 27028</strong>.
          </p>
        </div>
      </div>
    </main>
  );
}
