import type { Metadata } from "next";
import Link from "next/link";
import { LenkaVenturesBeam } from "@/components/about/LenkaVenturesBeam";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { BrandSocialIcon } from "@/components/ui/pushpin-tear-footer";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Learn about LENKA STORES and Lenka Ventures — founded by Lenka Vardhan Sai across Hyderabad and Visakhapatnam.",
  alternates: {
    canonical: "/about",
  },
};

const DIVISIONS = [
  {
    title: "Diwali Ka Dhamaka",
    zone: "AP & Telangana",
    href: "/diwali-ka-dhamaka",
    image: "/images/diwali.png",
    desc: "Genuine seasonal firecracker combo boxes (Small, Medium & Large) sourced directly for families across AP & Telangana without middleman markups.",
  },
  {
    title: "Fashion Wear",
    zone: "Pan-India Delivery",
    href: "/fashion-wear",
    image: "/images/fashion.png",
    desc: "Heavyweight streetwear and everyday wardrobe essentials built for lasting comfort, clean silhouettes, and direct-to-consumer value.",
  },
  {
    title: "Electronics",
    zone: "Pan-India Delivery",
    href: "/electronics",
    image: "/images/electronics.png",
    desc: "Curated ANC audio gear, smart accessories, and daily-use tech checked for quality before every dispatch.",
  },
  {
    title: "New Launch",
    zone: "Limited Drops",
    href: "/new-launch",
    image: "/images/new-launch.png",
    desc: "Limited-edition D-27 releases and early-access products brought directly to the LENKA STORES community.",
  },
];

const VENTURE_BRANDS = [
  {
    name: "Lenka Stores",
    category: "Flagship E-Commerce & Wholesale",
    logo: "/images/lenka-stores.png",
    desc: "Multi-category online retail, seasonal combo pre-booking, and direct wholesale commerce across India.",
    active: true,
  },
  {
    name: "Lenka Capital",
    category: "Equity & Capital Markets",
    logo: "/images/lenka-capital.png",
    desc: "Disciplined long-term equity investing and structured short-term capital market strategies.",
  },
  {
    name: "Lenka Design Studios",
    category: "Engineering & Software Division",
    logo: "/images/lenka-design-studios.png",
    desc: "Two specialized divisions: Electrical Engineering & 2D AutoCAD Drafting alongside full-stack custom web & software development.",
  },
  {
    name: "Lenka Ascend",
    category: "Digital Marketing & Brand Growth",
    logo: "/images/lenka-ascend.png",
    desc: "Performance marketing, creative campaigns, social growth, and digital acquisition for modern brands.",
  },
  {
    name: "Lenka Solar Energy",
    category: "Clean Energy Infrastructure",
    logo: null,
    desc: "Upcoming residential and commercial solar installation solutions advancing reliable, sustainable power.",
  },
];

const FULFILLMENT_STEPS = [
  {
    step: "01",
    title: "Browse & Order",
    desc: "Select your combo or product variant with live stock tracking and instant order ID generation.",
  },
  {
    step: "02",
    title: "Prepaid UPI + UTR",
    desc: "Pay securely via UPI and submit your 12-digit UTR with payment screenshot—protected by duplicate-UTR checks.",
  },
  {
    step: "03",
    title: "Team Verification",
    desc: "Our operations desk verifies payment credit directly, inspects items, and prepares protective packaging.",
  },
  {
    step: "04",
    title: "Dispatch & Tracking",
    desc: "Orders ship to serviceable pincodes with live status updates in My Orders, Track Order, and WhatsApp support.",
  },
];

const TRUST_STANDARDS = [
  {
    title: "Direct Sourcing Advantage",
    desc: "By cutting out unnecessary dealer layers, we preserve product authenticity and pass honest pricing straight to buyers.",
  },
  {
    title: "Zero Duplicate Charges",
    desc: "Every submitted UTR number is logged and validated automatically to protect both customers and order integrity.",
  },
  {
    title: "Category-Safe Logistics",
    desc: "Dedicated regional transport across AP & Telangana for festive combos, alongside Pan-India courier routing for apparel and electronics.",
  },
  {
    title: "Direct Human Accountability",
    desc: "No endless automated loops—reach the LENKA STORES team directly via WhatsApp or email with your Order ID.",
  },
];

const ROADMAP = [
  {
    phase: "Phase 01 • 2026",
    title: "Foundation & Brand Launch",
    desc: "Launched Lenka Ventures and LENKA STORES across Hyderabad & Visakhapatnam with core digital infrastructure.",
  },
  {
    phase: "Phase 02 • 2026",
    title: "Multi-Category Storefront",
    desc: "Expanded into Fashion Wear, ANC Electronics, New Launch drops, Google Sign-In customer accounts, and live order tracking.",
  },
  {
    phase: "Phase 03 • 2026–2027",
    title: "Project D-27 Festive Scale",
    desc: "Scaling pre-booked Diwali Ka Dhamaka combo fulfillment with tighter verification, faster dispatch, and stronger customer support.",
  },
];

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-[#101316] px-4 py-10 pb-24 text-[#F8F6FA] sm:px-8">
      <div className="mx-auto max-w-5xl space-y-10">
        {/* Original Top Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LenkaLogo compact />
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#C4B8CC] hover:text-[#F8F6FA]"
          >
            ← Back to LENKA STORES
          </Link>
        </div>

        {/* Original Heading */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
            About Lenka Ventures
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F8F6FA] sm:text-5xl">
            Direct From Lenka Stores to AP &amp; Telangana
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#C4B8CC] sm:text-base">
            A modern Indian commerce and ventures group built around direct
            sourcing, verified digital fulfillment, and multi-industry growth.
          </p>
        </div>

        {/* Animated Ecosystem Beam */}
        <LenkaVenturesBeam />

        {/* Original Story Block */}
        <div className="space-y-4 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 text-sm leading-relaxed text-[#C4B8CC] shadow-[0_10px_30px_rgba(43,11,61,0.3)] sm:p-8 sm:text-base">
          <p>
            <strong className="text-[#F8F6FA]">LENKA STORES</strong> is operated by{" "}
            <strong className="text-[#F8F6FA]">LENKA VENTURES</strong>, founded in
            2026 by Proprietor{" "}
            <strong className="text-[#F8F6FA]">Lenka Vardhan Sai</strong>.
            Operating Base: Visakhapatnam, Andhra Pradesh &amp; Hyderabad,
            Telangana, India.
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

        {/* Original 3 Highlight Cards */}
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

        {/* NEW: Mission & Vision */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border-2 border-[#472847] bg-gradient-to-br from-[#2B0B3D] to-[#2E1A2E] p-6 sm:p-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
              Our Mission
            </p>
            <h2 className="mt-2 text-xl font-bold text-[#F8F6FA]">
              Honest Commerce Without Friction
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#C4B8CC]">
              To deliver verified, high-value seasonal combos, streetwear, and
              everyday electronics straight from trusted sources—backed by
              transparent pricing, strict payment verification, and responsive
              support for every customer.
            </p>
          </div>

          <div className="rounded-3xl border-2 border-[#472847] bg-gradient-to-br from-[#2E1A2E] to-[#1d1522] p-6 sm:p-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
              Our Vision
            </p>
            <h2 className="mt-2 text-xl font-bold text-[#F8F6FA]">
              Scaling a Multi-Brand Indian Group
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#C4B8CC]">
              To build Lenka Ventures into a durable, technology-led ecosystem
              connecting retail commerce, engineering &amp; software design,
              digital growth, capital markets, and clean solar energy across
              India.
            </p>
          </div>
        </section>

        {/* NEW: Storefront Divisions */}
        <section className="space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
              Storefront Divisions
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#F8F6FA] sm:text-3xl">
              Four Focused Categories Under One Roof
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {DIVISIONS.map((div) => (
              <Link
                key={div.title}
                href={div.href}
                className="group flex flex-col overflow-hidden rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] transition hover:border-[#C4B8CC] sm:flex-row"
              >
                <div className="h-40 w-full shrink-0 overflow-hidden bg-[#1a111f] sm:h-auto sm:w-40">
                  <img
                    src={div.image}
                    alt={div.title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <span className="inline-block rounded-full border border-[#472847] bg-[#2B0B3D] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F8F6FA]">
                      {div.zone}
                    </span>
                    <h3 className="mt-2.5 text-lg font-bold text-[#F8F6FA]">
                      {div.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
                      {div.desc}
                    </p>
                  </div>
                  <p className="mt-3 text-xs font-semibold text-[#F8F6FA] opacity-80 transition group-hover:opacity-100">
                    Explore collection →
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* NEW: 4-Step Order & Verification Process */}
        <section className="space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
              Operational Excellence
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#F8F6FA] sm:text-3xl">
              How Every Order Is Verified &amp; Delivered
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FULFILLMENT_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-5"
              >
                <p className="font-mono text-xs font-bold tracking-widest text-[#C4B8CC]">
                  STEP {item.step}
                </p>
                <h3 className="mt-2 text-base font-bold text-[#F8F6FA]">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* NEW: Quality, Safety & Trust Standards */}
        <section className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E]/70 p-6 sm:p-8">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
              Why Customers Choose Us
            </p>
            <h2 className="mt-1.5 text-2xl font-bold text-[#F8F6FA]">
              Quality, Safety &amp; Accountability Standards
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {TRUST_STANDARDS.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-[#472847] bg-[#101316]/60 p-5"
              >
                <h3 className="text-sm font-bold text-[#F8F6FA] sm:text-base">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* NEW: Lenka Ventures Group Ecosystem */}
        <section className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 overflow-hidden rounded-xl border border-[#472847] bg-[#2E1A2E] p-1.5">
                <img
                  src="/images/lenka-ventures.png"
                  alt="Lenka Ventures"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
                  Parent Group Portfolio
                </p>
                <h2 className="text-2xl font-bold text-[#F8F6FA]">
                  The Lenka Ventures Ecosystem
                </h2>
              </div>
            </div>
            <p className="max-w-sm text-xs text-[#C4B8CC] sm:text-right sm:text-sm">
              Five specialized verticals unified under one leadership vision.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {VENTURE_BRANDS.map((brand) => (
              <div
                key={brand.name}
                className={`rounded-2xl border-2 p-5 ${
                  brand.active
                    ? "border-[#C4B8CC]/70 bg-gradient-to-br from-[#2B0B3D] to-[#2E1A2E]"
                    : "border-[#472847] bg-[#2E1A2E]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#472847] bg-[#101316]/70 p-1.5">
                    {brand.logo ? (
                      <img
                        src={brand.logo}
                        alt={brand.name}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-xs font-extrabold text-[#F8F6FA]">
                        LS
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#F8F6FA] sm:text-base">
                      {brand.name}
                    </h3>
                    <p className="text-[11px] font-medium text-[#C4B8CC]">
                      {brand.category}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
                  {brand.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* NEW: Company Roadmap */}
        <section className="space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
              Growth Trajectory
            </p>
            <h2 className="mt-1.5 text-2xl font-bold text-[#F8F6FA]">
              Building for the Long Term
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {ROADMAP.map((item) => (
              <div
                key={item.phase}
                className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-5"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C4B8CC]">
                  {item.phase}
                </p>
                <h3 className="mt-2 text-base font-bold text-[#F8F6FA]">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Leadership & Corporate Support Desk */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 sm:p-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
              Proprietor &amp; Grievance Officer
            </p>
            <h2 className="mt-2 text-xl font-bold text-[#F8F6FA]">
              Lenka Vardhan Sai
            </h2>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-[#C4B8CC]">
              Founder &amp; Grievance Officer • LENKA VENTURES
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#C4B8CC]">
              Legal Proprietor of LENKA VENTURES, operating LENKA STORES. Leads
              platform engineering, direct sourcing partnerships, and quality
              standards across every LENKA VENTURES initiative.
            </p>
            <div className="mt-4 space-y-1.5 border-t border-[#472847] pt-3.5 text-xs text-[#C4B8CC]">
              <p>
                <strong className="text-[#F8F6FA]">Grievance Officer:</strong>{" "}
                Lenka Vardhan Sai (Founder &amp; Grievance Officer)
              </p>
              <p>
                <strong className="text-[#F8F6FA]">Grievance Email:</strong>{" "}
                <a
                  href="mailto:lenkaventures26@gmail.com"
                  className="text-[#F8F6FA] underline-offset-4 hover:underline"
                >
                  lenkaventures26@gmail.com
                </a>
              </p>
              <p>
                <strong className="text-[#F8F6FA]">Grievance Phone:</strong>{" "}
                <a
                  href="tel:+918977627028"
                  className="text-[#F8F6FA] underline-offset-4 hover:underline"
                >
                  +91 8977627028
                </a>
              </p>
              <p className="pt-1 leading-relaxed">
                Complaints acknowledged within 48 hours and resolved within 1
                month (under the Consumer Protection (E-Commerce) Rules, 2020).
              </p>
            </div>
          </div>

          <div className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 sm:p-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
              Corporate &amp; Customer-Care Desk
            </p>
            <h2 className="mt-2 text-xl font-bold text-[#F8F6FA]">
              Official Contact Details
            </h2>
            <div className="mt-4 space-y-2.5 text-sm text-[#C4B8CC]">
              <p>
                <strong className="text-[#F8F6FA]">Brand / Store Name:</strong>{" "}
                LENKA STORES
              </p>
              <p>
                <strong className="text-[#F8F6FA]">Operating Entity:</strong>{" "}
                LENKA VENTURES
              </p>
              <p>
                <strong className="text-[#F8F6FA]">Operating Base:</strong>{" "}
                Visakhapatnam, Andhra Pradesh &amp; Hyderabad, Telangana, India
              </p>
              <p>
                <strong className="text-[#F8F6FA]">Customer-Care Phone:</strong>{" "}
                <a
                  href="tel:+918977627028"
                  className="text-[#F8F6FA] underline-offset-4 hover:underline"
                >
                  +91 8977627028
                </a>{" "}
                <span className="text-xs text-[#C4B8CC]">
                  (
                  <a
                    href="https://wa.me/918977627028"
                    target="_blank"
                    rel="noreferrer"
                    className="underline-offset-4 hover:text-[#F8F6FA] hover:underline"
                  >
                    WhatsApp
                  </a>
                  )
                </span>
              </p>
              <p>
                <strong className="text-[#F8F6FA]">Customer-Care Email:</strong>{" "}
                <a
                  href="mailto:lenkaventures26@gmail.com"
                  className="text-[#F8F6FA] underline-offset-4 hover:underline"
                >
                  lenkaventures26@gmail.com
                </a>
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2.5 text-xs font-semibold">
              <Link
                href="/contact"
                className="rounded-full border border-[#C4B8CC]/60 bg-[#2B0B3D] px-4 py-2 text-[#F8F6FA] transition hover:bg-[#3B1254]"
              >
                Contact Support
              </Link>
              <Link
                href="/track-order"
                className="rounded-full border border-[#472847] bg-[#101316]/60 px-4 py-2 text-[#C4B8CC] transition hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
              >
                Track Order
              </Link>
            </div>
          </div>
        </section>

        {/* Original Design Studio & Parent Company Credits */}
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

        {/* Original Social Links */}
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
