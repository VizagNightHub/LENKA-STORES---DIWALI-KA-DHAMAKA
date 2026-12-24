import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

const SUPPORT_DEPARTMENTS = [
  {
    title: "Order Status & UTR Verification",
    desc: "Share your Order ID and 12-digit UTR number if your prepaid UPI payment is still pending confirmation.",
    actionLabel: "Verify Order on WhatsApp →",
    href: "https://wa.me/918977627028?text=Hi%20LENKA%20STORES%2C%20I%20need%20help%20with%20my%20Order%20ID%20%2F%20UTR%20verification.",
    external: true,
  },
  {
    title: "Damaged or Wrong Item Claims (48h)",
    desc: "For Fashion Wear, Electronics, or New Launch issues, report within 48 hours of delivery with a continuous unboxing video.",
    actionLabel: "Report Claim on WhatsApp →",
    href: "https://wa.me/918977627028?text=Hi%20LENKA%20STORES%2C%20I%20want%20to%20report%20a%20damaged%20or%20wrong%20item%20with%20an%20unboxing%20video.",
    external: true,
  },
  {
    title: "Bulk & Festive Pre-Bookings",
    desc: "Planning apartment, family, corporate, or wholesale Diwali Ka Dhamaka combo orders across AP & Telangana? Contact us directly.",
    actionLabel: "Discuss Bulk Orders →",
    href: "https://wa.me/918977627028?text=Hi%20LENKA%20STORES%2C%20I%20am%20interested%20in%20a%20bulk%20%2F%20wholesale%20pre-booking.",
    external: true,
  },
  {
    title: "Partnerships & Lenka Ventures",
    desc: "Business inquiries spanning Lenka Stores, Lenka Design Studios, Lenka Ascend, or vendor collaborations.",
    actionLabel: "Email Corporate Desk →",
    href: "mailto:vardhansai8116@gmail.com?subject=Corporate%20%2F%20Partnership%20Inquiry%20-%20Lenka%20Ventures",
    external: false,
  },
];

const SUPPORT_FAQS = [
  {
    q: "How long does UTR verification take?",
    a: "Most prepaid UPI payments are verified by our operations team shortly after submission during active support hours.",
  },
  {
    q: "Where do you ship orders?",
    a: "Fashion Wear, Electronics, and New Launch ship Pan-India. Diwali Ka Dhamaka firecracker combos ship strictly within Andhra Pradesh & Telangana for buyers aged 18+.",
  },
  {
    q: "What is required for damaged/wrong item claims?",
    a: "Report on WhatsApp (+91 89776 27028) within 48 hours of delivery with your Order ID and an unedited unboxing video.",
  },
  {
    q: "When are cancelled or unverified orders refunded?",
    a: "Approved refunds are transferred back to your source UPI ID within 3–5 business days.",
  },
];

export default function ContactPage() {
  return (
    <main className="min-h-screen bg-[#101316] px-4 py-10 pb-24 text-[#F8F6FA] sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Original Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LenkaLogo compact />
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#C4B8CC] transition hover:text-[#F8F6FA]"
          >
            ← Back to LENKA STORES
          </Link>
        </div>

        {/* Original Heading */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
            Customer &amp; Order Support
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F8F6FA] sm:text-5xl">
            Contact LENKA STORES
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-[#C4B8CC] sm:text-base">
            Questions about products, combo packs, bulk pre-bookings, or UTR
            verification? Reach our team directly.
          </p>
        </div>

        {/* Original Contact Cards (Preserved Verbatim) */}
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

        {/* NEW: Support SLA & Operations Overview */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Fastest Channel
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">WhatsApp Desk</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Email Response
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">24–48 Business Hrs</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Operating Hubs
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">HYD &amp; VIZAG</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Escalation Contact
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">Direct Team Desk</p>
          </div>
        </div>

        {/* NEW: Department Routing */}
        <section className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
              Dedicated Help Desks
            </p>
            <h2 className="mt-1.5 text-2xl font-bold text-[#F8F6FA]">
              Route Your Inquiry for Faster Resolution
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {SUPPORT_DEPARTMENTS.map((dept) => (
              <div
                key={dept.title}
                className="flex flex-col justify-between rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-6"
              >
                <div>
                  <h3 className="text-base font-bold text-[#F8F6FA] sm:text-lg">
                    {dept.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
                    {dept.desc}
                  </p>
                </div>
                <a
                  href={dept.href}
                  target={dept.external ? "_blank" : undefined}
                  rel={dept.external ? "noreferrer" : undefined}
                  className="mt-4 inline-flex w-fit items-center rounded-full border border-[#472847] bg-[#2B0B3D] px-4 py-2 text-xs font-bold text-[#F8F6FA] transition hover:border-[#C4B8CC] hover:bg-[#3B1254]"
                >
                  {dept.actionLabel}
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* NEW: Operating Hubs & Self-Service Shortcuts */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 sm:p-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
              Operating Presence
            </p>
            <h2 className="mt-2 text-xl font-bold text-[#F8F6FA]">
              Regional Operations Hubs
            </h2>
            <div className="mt-4 space-y-3 text-sm text-[#C4B8CC]">
              <div className="rounded-xl border border-[#472847] bg-[#101316]/50 p-3.5">
                <p className="font-bold text-[#F8F6FA]">Hyderabad, Telangana</p>
                <p className="mt-0.5 text-xs">
                  Digital operations, order verification, customer support &amp;
                  Pan-India dispatch coordination.
                </p>
              </div>
              <div className="rounded-xl border border-[#472847] bg-[#101316]/50 p-3.5">
                <p className="font-bold text-[#F8F6FA]">
                  Visakhapatnam, Andhra Pradesh
                </p>
                <p className="mt-0.5 text-xs">
                  Sourcing hub &amp; AP regional logistics coordination for
                  seasonal Diwali Ka Dhamaka combos.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 sm:p-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
              Quick Self-Service
            </p>
            <h2 className="mt-2 text-xl font-bold text-[#F8F6FA]">
              Instant Answers Without Waiting
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
              Check live order progress, manage your saved addresses, or review
              our complete shipping, refund, and privacy policies directly.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs font-semibold">
              <Link
                href="/track-order"
                className="rounded-xl border border-[#472847] bg-[#2B0B3D] px-4 py-3 text-center text-[#F8F6FA] transition hover:bg-[#3B1254]"
              >
                Track Order
              </Link>
              <Link
                href="/account"
                className="rounded-xl border border-[#472847] bg-[#101316]/60 px-4 py-3 text-center text-[#C4B8CC] transition hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
              >
                My Account
              </Link>
              <Link
                href="/terms"
                className="rounded-xl border border-[#472847] bg-[#101316]/60 px-4 py-3 text-center text-[#C4B8CC] transition hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
              >
                Terms &amp; Refunds
              </Link>
              <Link
                href="/privacy"
                className="rounded-xl border border-[#472847] bg-[#101316]/60 px-4 py-3 text-center text-[#C4B8CC] transition hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
              >
                Privacy Policy
              </Link>
            </div>
          </div>
        </section>

        {/* NEW: Quick Support FAQs */}
        <section className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E]/90 p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
            Before You Message
          </p>
          <h2 className="mt-1.5 text-2xl font-bold text-[#F8F6FA]">
            Frequently Asked Support Questions
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {SUPPORT_FAQS.map((item) => (
              <div
                key={item.q}
                className="rounded-2xl border border-[#472847] bg-[#101316]/55 p-5"
              >
                <h3 className="text-sm font-bold text-[#F8F6FA]">{item.q}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Credits Footer Strip */}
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
      </div>
    </main>
  );
}
