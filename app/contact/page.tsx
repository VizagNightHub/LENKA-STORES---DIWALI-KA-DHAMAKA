import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Contact LENKA STORES customer support for order tracking, prepaid UPI UTR verification, claims, and business inquiries.",
  alternates: {
    canonical: "/contact",
  },
};

const HELP_DESKS = [
  {
    title: "Order Status & UTR Verification",
    desc: "Share your Order ID and 12-digit UTR number in Live Chat if your prepaid UPI payment is still pending confirmation.",
    cta: "Start Live Chat →",
    href: "/help",
    icon: Package,
  },
  {
    title: "Damaged or Wrong Item Claims (48h)",
    desc: "For Fashion Wear, Electronics, or New Launch issues, report within 48 hours of delivery with photos or a short unboxing clip.",
    cta: "Report Claim in Live Chat →",
    href: "/help",
    icon: ShieldAlert,
  },
  {
    title: "Bulk & Festive Pre-Bookings",
    desc: "Planning apartment, family, corporate, or wholesale Diwali Ka Dhamaka combo orders across AP & Telangana? Discuss directly with our team.",
    cta: "Discuss Bulk Orders →",
    href: "/help",
    icon: Sparkles,
  },
  {
    title: "Partnerships & Lenka Ventures",
    desc: "Business inquiries spanning Lenka Stores, Lenka Capital, Lenka Design Studios, Lenka Ascend, or vendor collaborations.",
    cta: "Email Corporate Desk →",
    href: "mailto:lenkaventures26@gmail.com?subject=LENKA%20VENTURES%20-%20Partnership%20Inquiry",
    icon: Users,
    external: true,
  },
];

const QUICK_FAQS = [
  {
    q: "How fast does the Live Support Team reply?",
    a: "GANI answers immediately 24/7 inside our Help Center. When you tap Connect to Team or upload a payment screenshot, our Admin Support Desk gets a live alert right away.",
  },
  {
    q: "Do I need WhatsApp to contact support?",
    a: "No! Everything — order checks, UTR verification, photos, and refunds — is handled right inside our official in-site Help Center chat.",
  },
  {
    q: "Where can I check my refund timeline?",
    a: "Approved refunds are transferred back to your source UPI ID within 3–5 business days. Open Live Chat or check Terms & Refunds for full details.",
  },
];

export default function ContactPage() {
  return (
    <main className="min-h-screen bg-[#101316] text-[#F8F6FA] pb-28 md:pb-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#2E1A2E]/80 border border-[#472847] px-5 py-3 mb-10">
          <div className="flex items-center gap-4">
            <LenkaLogo />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-[#C4B8CC] hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to LENKA STORES
            </Link>
          </div>
          <Link
            href="/help"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 text-[#101316] font-semibold text-xs px-4 py-2 hover:bg-amber-300 transition"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Open Help &amp; Live Chat
          </Link>
        </div>

        {/* Hero */}
        <div className="mb-10">
          <p className="text-xs uppercase tracking-[0.2em] text-[#C4B8CC] mb-2">
            Customer &amp; Order Support
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight">
            Contact LENKA STORES
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#C4B8CC] max-w-2xl">
            Questions about products, combo packs, bulk pre-bookings, or UTR verification? Reach our
            team directly through our in-site Help Center Live Chat.
          </p>
        </div>

        {/* Primary Channels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
          <div className="rounded-3xl bg-[#2E1A2E]/70 border border-[#472847] p-6">
            <p className="text-xs uppercase tracking-widest text-[#C4B8CC]">
              Official Live Support Desk
            </p>
            <p className="text-2xl font-bold mt-2">In-Site Help &amp; Live Chat</p>
            <p className="text-xs text-[#C4B8CC] mt-1.5">
              Instant GANI replies, photo/clip uploads &amp; direct Admin Support Desk escalation.
            </p>
            <Link
              href="/help"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#3B1254] border border-[#663078] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#4B1A6A] transition"
            >
              <MessageSquare className="w-4 h-4 text-amber-300" />
              Chat with Support Team →
            </Link>
          </div>

          <div className="rounded-3xl bg-[#2E1A2E]/70 border border-[#472847] p-6">
            <p className="text-xs uppercase tracking-widest text-[#C4B8CC]">
              Customer-Care Email &amp; Phone
            </p>
            <p className="text-xl sm:text-2xl font-bold mt-2 break-all">
              lenkaventures26@gmail.com
            </p>
            <p className="text-sm font-semibold text-amber-200 mt-1.5">
              <a href="tel:+918977627028" className="hover:underline">
                +91 8977627028
              </a>
            </p>
            <p className="text-xs text-[#C4B8CC] mt-1.5">
              Operated by LENKA VENTURES (Proprietor: Lenka Vardhan Sai). For vendor
              partnerships, formal escalations, and customer-care inquiries.
            </p>
            <a
              href="mailto:lenkaventures26@gmail.com"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#101316] border border-[#472847] px-4 py-2.5 text-sm font-medium text-white hover:border-amber-400/60 transition"
            >
              <Mail className="w-4 h-4 text-amber-300" />
              Email Customer Care
            </a>
          </div>
        </div>

        {/* SLA Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-12">
          {[
            { label: "Fastest Channel", value: "Live Support Desk" },
            { label: "Grievance Ack.", value: "Within 48 Hours" },
            { label: "Grievance Resolution", value: "Within 1 Month" },
            { label: "Operating Base", value: "Vizag & Hyderabad" },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl bg-[#1A101C] border border-[#472847] px-4 py-3.5"
            >
              <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">{item.label}</p>
              <p className="text-sm font-semibold text-white mt-1">{item.value}</p>
            </div>
          ))}
        </div>

        {/* Dedicated Help Desks */}
        <div className="mb-12">
          <p className="text-xs uppercase tracking-[0.2em] text-[#C4B8CC] mb-1">
            Dedicated Help Desks
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold mb-6">
            Route Your Inquiry for Faster Resolution
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {HELP_DESKS.map((desk) => {
              const Icon = desk.icon;
              return (
                <div
                  key={desk.title}
                  className="rounded-3xl bg-[#2E1A2E]/65 border border-[#472847] p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="w-10 h-10 rounded-xl bg-[#2B0B3D] border border-[#472847] flex items-center justify-center mb-4">
                      <Icon className="w-5 h-5 text-amber-300" />
                    </div>
                    <h3 className="text-lg font-semibold text-white">{desk.title}</h3>
                    <p className="mt-2 text-sm text-[#C4B8CC] leading-relaxed">{desk.desc}</p>
                  </div>
                  <div className="mt-5">
                    {desk.external ? (
                      <a
                        href={desk.href}
                        className="inline-flex items-center rounded-xl bg-[#3B1254] border border-[#663078] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4B1A6A] transition"
                      >
                        {desk.cta}
                      </a>
                    ) : (
                      <Link
                        href={desk.href}
                        className="inline-flex items-center rounded-xl bg-[#3B1254] border border-[#663078] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4B1A6A] transition"
                      >
                        {desk.cta}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Business Identity & Grievance Officer */}
        <div className="rounded-3xl bg-[#2E1A2E]/70 border border-[#472847] p-6 mb-10">
          <p className="text-xs uppercase tracking-[0.2em] text-[#C4B8CC] mb-1">
            Business Identity &amp; Grievance Redressal
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            LENKA STORES — Operated by LENKA VENTURES
          </h2>
          <p className="mt-2 text-sm text-[#C4B8CC]">
            Operating Base: Visakhapatnam, Andhra Pradesh &amp; Hyderabad, Telangana, India
          </p>
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-[#C4B8CC]">
            <div className="rounded-2xl bg-[#1A101C] border border-[#472847] p-4 space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
                Business &amp; Customer Care
              </p>
              <p>
                <strong className="text-white">Brand / Store Name:</strong> LENKA STORES
              </p>
              <p>
                <strong className="text-white">Operating Company / Entity:</strong> LENKA VENTURES
              </p>
              <p>
                <strong className="text-white">Proprietor / Legal Name:</strong> Lenka Vardhan Sai
              </p>
              <p>
                <strong className="text-white">Customer-Care Phone:</strong>{" "}
                <a href="tel:+918977627028" className="text-white hover:underline">
                  +91 8977627028
                </a>
              </p>
              <p>
                <strong className="text-white">Customer-Care Email:</strong>{" "}
                <a
                  href="mailto:lenkaventures26@gmail.com"
                  className="text-white break-all hover:underline"
                >
                  lenkaventures26@gmail.com
                </a>
              </p>
            </div>
            <div className="rounded-2xl bg-[#1A101C] border border-[#472847] p-4 space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
                Grievance Officer
              </p>
              <p>
                <strong className="text-white">Name:</strong> Lenka Vardhan Sai
              </p>
              <p>
                <strong className="text-white">Designation:</strong> Founder &amp; Grievance Officer
              </p>
              <p>
                <strong className="text-white">Email:</strong>{" "}
                <a
                  href="mailto:lenkaventures26@gmail.com"
                  className="text-white break-all hover:underline"
                >
                  lenkaventures26@gmail.com
                </a>
              </p>
              <p>
                <strong className="text-white">Phone:</strong>{" "}
                <a href="tel:+918977627028" className="text-white hover:underline">
                  +91 8977627028
                </a>
              </p>
              <p className="pt-1 text-xs leading-relaxed">
                Complaints acknowledged within 48 hours and resolved within 1 month (under the
                Consumer Protection (E-Commerce) Rules, 2020).
              </p>
            </div>
          </div>
        </div>

        {/* Hubs & Self-Service */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-10">
          <div className="rounded-3xl bg-[#1A101C] border border-[#472847] p-6 space-y-4">
            <p className="text-xs uppercase tracking-widest text-[#C4B8CC]">Operating Presence</p>
            <h3 className="text-xl font-bold flex items-center gap-2">
              <MapPin className="w-5 h-5 text-amber-300" />
              Operating Base
            </h3>
            <p className="text-xs text-[#C4B8CC]">
              Operating Base: Visakhapatnam, Andhra Pradesh &amp; Hyderabad, Telangana, India
            </p>
            <div className="rounded-2xl bg-[#2E1A2E]/60 border border-[#472847] p-4">
              <p className="font-semibold text-sm">Visakhapatnam, Andhra Pradesh</p>
              <p className="text-xs text-[#C4B8CC] mt-1">
                Sourcing hub &amp; AP regional logistics coordination for seasonal Diwali Ka Dhamaka
                combos.
              </p>
            </div>
            <div className="rounded-2xl bg-[#2E1A2E]/60 border border-[#472847] p-4">
              <p className="font-semibold text-sm">Hyderabad, Telangana</p>
              <p className="text-xs text-[#C4B8CC] mt-1">
                Digital operations, order verification, customer support &amp; Pan-India dispatch
                coordination.
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-[#1A101C] border border-[#472847] p-6 flex flex-col justify-between">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#C4B8CC]">
                Quick Self-Service
              </p>
              <h3 className="text-xl font-bold mt-1 flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-300" />
                Instant Answers Without Waiting
              </h3>
              <p className="text-sm text-[#C4B8CC] mt-2 leading-relaxed">
                Check live order progress, chat with GANI &amp; our team, or review our complete
                shipping, refund, and privacy policies directly.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-6">
              <Link
                href="/help"
                className="text-center rounded-xl bg-amber-400 text-[#101316] font-semibold py-2.5 text-sm hover:bg-amber-300 transition"
              >
                Live Support Chat
              </Link>
              <Link
                href="/track-order"
                className="text-center rounded-xl bg-[#3B1254] border border-[#663078] py-2.5 text-sm font-medium text-white hover:bg-[#4B1A6A] transition"
              >
                Track Order
              </Link>
              <Link
                href="/terms"
                className="text-center rounded-xl bg-[#2E1A2E] border border-[#472847] py-2.5 text-sm font-medium text-white hover:border-amber-400/50 transition"
              >
                Terms &amp; Refunds
              </Link>
              <Link
                href="/privacy"
                className="text-center rounded-xl bg-[#2E1A2E] border border-[#472847] py-2.5 text-sm font-medium text-white hover:border-amber-400/50 transition"
              >
                Privacy Policy
              </Link>
            </div>
          </div>
        </div>

        {/* FAQs */}
        <div className="rounded-3xl bg-[#2E1A2E]/55 border border-[#472847] p-6">
          <h3 className="text-lg font-bold mb-4">Common Questions</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {QUICK_FAQS.map((faq) => (
              <div
                key={faq.q}
                className="rounded-2xl bg-[#101316]/80 border border-[#472847] p-4"
              >
                <p className="text-sm font-semibold text-white">{faq.q}</p>
                <p className="text-xs text-[#C4B8CC] mt-2 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
