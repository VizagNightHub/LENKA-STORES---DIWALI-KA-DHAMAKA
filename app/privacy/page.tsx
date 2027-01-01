import type { Metadata } from "next";
import Link from "next/link";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How LENKA STORES collects, protects, verifies, and handles customer account, order, and payment verification information.",
  alternates: {
    canonical: "/privacy",
  },
};

interface PrivacySection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

const LAST_UPDATED = "December 24, 2026";

const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    id: "data-collected",
    number: "01",
    title: "Information We Collect",
    paragraphs: [
      "We collect strictly the minimum personal and transactional data required to operate customer accounts, verify prepaid orders, prevent fraud, and coordinate deliveries across India.",
    ],
    bullets: [
      "Account & Identity Details: Your name, email address (including when signing in via Google Sign-In), optional profile photo, and mobile number.",
      "Delivery Information: House/flat number, street/road, landmark, city, district, state, and pincode.",
      "Order & Payment Verification Data: Ordered product variants, order totals, your 12-digit UPI UTR reference, and uploaded payment confirmation screenshots.",
      "Platform Preferences & Technical Telemetry: Saved wishlist items, product reviews, basic device/page performance metrics, and error logs used to keep the website fast and reliable.",
    ],
  },
  {
    id: "how-we-use",
    number: "02",
    title: "How We Use Your Information",
    paragraphs: [
      "Your information is processed exclusively for legitimate store operations and customer support—never for spam or unauthorized advertising.",
    ],
    bullets: [
      "Verifying prepaid UPI payments and blocking duplicate or fraudulent UTR submissions.",
      "Confirming, packing, dispatching, and updating tracking status for your orders.",
      "Resolving cancellations, refunds, replacement claims, and WhatsApp/email inquiries.",
      "Maintaining platform uptime, fixing technical crashes, and improving page loading speed.",
    ],
  },
  {
    id: "google-auth",
    number: "03",
    title: "Google Sign-In & Account Security",
    paragraphs: [
      "LENKA STORES supports 1-tap Google Sign-In alongside legacy mobile/password accounts powered by Firebase Authentication.",
      "When you choose Continue with Google, we receive only your basic identity profile (such as name, email address, and profile photo) to create or access your LENKA STORES account. We never see, store, or request your Google password.",
    ],
  },
  {
    id: "payment-proofs",
    number: "04",
    title: "UPI UTR & Payment Screenshot Confidentiality",
    paragraphs: [
      "All payment screenshots and 12-digit UTR numbers submitted at checkout are stored solely for manual verification by our authorized operations team.",
      "We do not collect or store bank account passwords, UPI PINs, OTPs, debit/credit card numbers, or CVVs anywhere on LENKA STORES.",
    ],
  },
  {
    id: "sharing",
    number: "05",
    title: "Data Sharing & Third-Party Infrastructure",
    paragraphs: [
      "We never sell, rent, or trade your personal data with third-party marketers or data brokers.",
      "Limited data is processed strictly through trusted service providers needed to run the store safely:",
    ],
    bullets: [
      "Cloud Hosting & Authentication: Google Firebase (Authentication & Firestore database) and Vercel (website hosting).",
      "Logistics & Fulfillment: Courier or regional transport partners receive only the recipient name, phone number, and delivery address required to complete shipment.",
      "Legal Compliance: Disclosures required under applicable Indian law, court orders, or lawful government requests.",
    ],
  },
  {
    id: "cookies",
    number: "06",
    title: "Cookies, Local Storage & Session State",
    paragraphs: [
      "LENKA STORES uses essential browser storage (such as localStorage and session tokens) to keep you signed in, preserve your shopping cart, remember recently viewed products, and maintain smooth site navigation.",
      "You may clear browser storage anytime through your browser settings, though clearing it may sign you out or reset your active cart.",
    ],
  },
  {
    id: "retention",
    number: "07",
    title: "Data Retention & Minimization",
    paragraphs: [
      "We retain account, order, and payment verification records only for as long as necessary to fulfill orders, process refunds/warranty claims, maintain accounting compliance, and resolve disputes.",
      "When data is no longer required for operational or legal obligations, it is securely deleted or anonymized.",
    ],
  },
  {
    id: "rights",
    number: "08",
    title: "Your Privacy Rights & Data Removal Requests",
    paragraphs: [
      "In alignment with Indian data protection principles, including the Digital Personal Data Protection Act, 2023 (as applicable), you may request access to, correction of, or deletion of your personal information held by LENKA STORES.",
    ],
    bullets: [
      "Profile & address updates can be edited directly inside your My Account page.",
      "For account deletion or personal data removal requests, email lenkaventures26@gmail.com or message +91 89776 27028 from your registered email/phone.",
      "Verified deletion requests are reviewed and actioned promptly, subject to mandatory order/tax recordkeeping requirements.",
    ],
  },
  {
    id: "children",
    number: "09",
    title: "Age Requirement & Children's Privacy",
    paragraphs: [
      "LENKA STORES is intended for adults aged 18 years and older. We do not knowingly collect personal data from minors for purchasing orders—especially for restricted seasonal categories like Diwali Ka Dhamaka.",
    ],
  },
  {
    id: "updates",
    number: "10",
    title: "Policy Updates & Privacy Contact",
    paragraphs: [
      "We may revise this Privacy Policy periodically as we add new platform features, security controls, or regulatory updates. Continued use of the Platform after an update reflects acceptance of the revised policy.",
      "For privacy concerns, data correction, or removal requests, contact our designated Privacy & Grievance Desk below.",
    ],
  },
];

export default function PrivacyPage() {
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
            Data &amp; Privacy
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[#F8F6FA] sm:text-5xl">
            Privacy Policy
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#C4B8CC] sm:text-base">
            How LENKA STORES (a Lenka Ventures company) collects, protects,
            verifies, and handles your personal and order information.
          </p>
        </div>

        {/* NEW: Quick Metadata Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Last Updated
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">{LAST_UPDATED}</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Third-Party Selling
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">Never Sold</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Sign-In Security
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">Google / Firebase</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Removal Desk
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">Email / WhatsApp</p>
          </div>
        </div>

        {/* Original Summary Card (Preserved Verbatim) */}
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
            <strong className="text-[#F8F6FA]">lenkaventures26@gmail.com</strong>{" "}
            or message{" "}
            <strong className="text-[#F8F6FA]">+91 89776 27028</strong>.
          </p>
        </div>

        {/* NEW: Detailed Privacy Sections + Sticky Navigation */}
        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-6 rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
              <p className="mb-3 px-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#C4B8CC]">
                Quick Navigation
              </p>
              <nav className="space-y-1">
                {PRIVACY_SECTIONS.map((sec) => (
                  <a
                    key={sec.id}
                    href={`#${sec.id}`}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-[#C4B8CC] transition hover:bg-[#2B0B3D] hover:text-[#F8F6FA]"
                  >
                    <span className="font-mono text-[10px] opacity-75">
                      {sec.number}
                    </span>
                    <span className="truncate">{sec.title}</span>
                  </a>
                ))}
              </nav>
            </div>
          </aside>

          <div className="space-y-4 lg:col-span-9">
            {PRIVACY_SECTIONS.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                className="scroll-mt-8 rounded-2xl border-2 border-[#472847] bg-[#2E1A2E]/90 p-5 sm:p-7"
              >
                <div className="mb-3 flex items-baseline gap-3">
                  <span className="font-mono text-xs font-bold text-[#C4B8CC]">
                    {sec.number}
                  </span>
                  <h2 className="text-lg font-bold text-[#F8F6FA] sm:text-xl">
                    {sec.title}
                  </h2>
                </div>
                <div className="space-y-3 text-sm leading-relaxed text-[#C4B8CC]">
                  {sec.paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                  {sec.bullets && (
                    <ul className="list-disc space-y-2 pl-5 pt-1">
                      {sec.bullets.map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            ))}

            {/* NEW: Privacy & Data Officer Card */}
            <section className="rounded-3xl border-2 border-[#472847] bg-gradient-to-br from-[#2B0B3D] to-[#2E1A2E] p-6 sm:p-8">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
                Privacy &amp; Data Protection Contact
              </p>
              <h2 className="mt-2 text-xl font-bold text-[#F8F6FA] sm:text-2xl">
                LENKA STORES — Lenka Ventures
              </h2>
              <p className="mt-1 text-sm text-[#C4B8CC]">
                Grievance / Data Contact:{" "}
                <strong className="text-[#F8F6FA]">Lenka Vardhan Sai</strong>
              </p>
              <div className="mt-5 grid gap-3 text-sm text-[#C4B8CC] sm:grid-cols-2">
                <a
                  href="mailto:lenkaventures26@gmail.com"
                  className="rounded-xl border border-[#472847] bg-[#101316]/50 p-3.5 transition hover:border-[#C4B8CC]"
                >
                  <p className="text-[10px] uppercase tracking-wider text-[#C4B8CC]">
                    Data Removal Email
                  </p>
                  <p className="mt-1 truncate font-semibold text-[#F8F6FA]">
                    lenkaventures26@gmail.com
                  </p>
                </a>
                <a
                  href="https://wa.me/918977627028"
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-[#472847] bg-[#101316]/50 p-3.5 transition hover:border-[#C4B8CC]"
                >
                  <p className="text-[10px] uppercase tracking-wider text-[#C4B8CC]">
                    WhatsApp Support
                  </p>
                  <p className="mt-1 font-semibold text-[#F8F6FA]">
                    +91 89776 27028
                  </p>
                </a>
              </div>
              <div className="mt-5 flex flex-wrap gap-2.5 text-xs font-semibold">
                <Link
                  href="/terms"
                  className="rounded-full border border-[#472847] bg-[#101316]/60 px-4 py-2 text-[#C4B8CC] transition hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
                >
                  Terms &amp; Refund Policy
                </Link>
                <Link
                  href="/contact"
                  className="rounded-full border border-[#C4B8CC]/60 bg-[#3B1254] px-4 py-2 text-[#F8F6FA] transition hover:bg-[#472847]"
                >
                  Contact Support
                </Link>
              </div>
            </section>
          </div>
        </div>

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
