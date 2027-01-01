import type { Metadata } from "next";
import Link from "next/link";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

export const metadata: Metadata = {
  title: "Terms, Shipping & Refund Policy",
  description:
    "Read LENKA STORES terms of service, shipping coverage, prepaid UPI verification rules, cancellation & refund timelines, and grievance redressal details.",
  alternates: {
    canonical: "/terms",
  },
};

interface LegalSection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

const LAST_UPDATED = "December 25, 2026";

const SECTIONS: LegalSection[] = [
  {
    id: "acceptance",
    number: "01",
    title: "Acceptance of Terms & Legal Scope",
    paragraphs: [
      'Welcome to LENKA STORES ("Platform", "we", "our", "us"), operated by LENKA VENTURES (Proprietor: Lenka Vardhan Sai). Operating Base: Visakhapatnam, Andhra Pradesh & Hyderabad, Telangana, India.',
      "By accessing this website, signing in, browsing products, or placing an order, you agree to be legally bound by these Terms, Shipping & Refund Policies along with applicable Indian laws, including the Information Technology Act, 2000 and the Consumer Protection (E-Commerce) Rules, 2020.",
      "If you disagree with any part of these policies, please discontinue using the Platform before placing an order.",
    ],
  },
  {
    id: "accounts",
    number: "02",
    title: "Eligibility & Customer Accounts",
    paragraphs: [
      "You must be at least 18 years old and legally competent to contract under the Indian Contract Act, 1872 to purchase from LENKA STORES.",
      "Customers may sign in using Google Sign-In or supported legacy mobile/password credentials. You are responsible for safeguarding your account access and ensuring accurate personal and delivery details.",
    ],
    bullets: [
      "Provide accurate mobile numbers, pincodes, landmarks, and complete street addresses to prevent failed deliveries.",
      "Accounts involved in forged screenshots, duplicate UTRs, or abusive conduct may be suspended or permanently blocked without prior notice.",
    ],
  },
  {
    id: "pricing",
    number: "03",
    title: "Product Listings, Pricing & Availability",
    paragraphs: [
      "All prices on LENKA STORES are listed in Indian Rupees (INR / ₹) and reflect our current direct-to-consumer pricing. We strive to keep product imagery, combo descriptions, and live variant stock accurate at all times.",
      "Minor variations in color, finish, or packaging may occur due to screen calibration or updated manufacturer batches. In the rare event of a pricing error or unexpected stock-out after order submission, we will inform you promptly and provide an alternative or full refund.",
    ],
  },
  {
    id: "payments",
    number: "04",
    title: "Prepaid UPI Payments & UTR Verification",
    paragraphs: [
      "LENKA STORES operates exclusively on a prepaid UPI payment model supporting GPay, PhonePe, Paytm, BHIM, and other UPI-enabled banking applications.",
      "To safeguard both buyers and order integrity, every order requires submitting a valid 12-digit UTR (Unique Transaction Reference) number and a clear payment confirmation screenshot during checkout.",
    ],
    bullets: [
      "Duplicate, recycled, cropped, or edited UTRs and screenshots are automatically rejected during verification.",
      "Orders stay in PENDING_VERIFICATION status until actual payment credit is confirmed by our operations team.",
      "LENKA STORES will never ask for your UPI PIN, OTP, CVV, or banking password. Never share sensitive credentials with third parties.",
    ],
  },
  {
    id: "shipping",
    number: "05",
    title: "Shipping Zones, Dispatch & Delivery Timelines",
    paragraphs: [
      "Shipping eligibility is enforced strictly by product category to comply with courier, safety, and regional transport standards.",
    ],
    bullets: [
      "Fashion Wear, Electronics & New Launch: Ship Pan-India across serviceable pincodes.",
      "Diwali Ka Dhamaka (Firecracker Combos): Supplied strictly within serviceable regions of Andhra Pradesh & Telangana.",
      "Expected delivery dates displayed in Track Order or My Orders are estimates and may vary due to weather, regional restrictions, courier volume, or festival-peak transit times.",
    ],
  },
  {
    id: "fireworks",
    number: "06",
    title: "Diwali Ka Dhamaka Safety & Statutory Compliance",
    paragraphs: [
      "Diwali Ka Dhamaka combo packs are sold strictly for lawful personal festive use by adult buyers aged 18 years or older within Andhra Pradesh & Telangana.",
    ],
    bullets: [
      "Buyers must follow all local municipal, state government, police, and court-directed guidelines regarding permissible timings, green-cracker norms, and noise limits.",
      "Store all festive combos in a cool, dry place away from children, open flames, sparks, and heat sources.",
      "LENKA STORES and Lenka Ventures are not liable for injury, property loss, or legal penalties arising from improper storage, unauthorized resale, or unsafe usage after delivery.",
    ],
  },
  {
    id: "cancellations",
    number: "07",
    title: "Order Cancellations, RTO & Refund Policy",
    paragraphs: [
      "Customers may request order cancellation directly inside My Orders or through our in-site Live Support Chat (/help) with their Order ID. Because prepaid orders trigger packing, courier booking, and reverse-logistics (RTO) costs, refunds are governed by the stage at which cancellation occurs:",
    ],
    bullets: [
      "Within 48 hours of Order Confirmation (Before Dispatch): 100% refund of the verified order amount.",
      "After Order Dispatch (In Transit): 80% refund (20% deducted towards courier, packing, and reverse-transit handling charges).",
      "At Delivery / Doorstep Cancellation or Unanswered Delivery Calls (RTO): 60% refund (40% deducted towards two-way freight, courier penalties, and RTO return handling).",
      "Cancellation Appeal & Verification: Every cancellation request first enters 'Appeal Under Process' while our team checks order timestamps, guidelines, and confirms RTO parcel status with the delivery partner.",
      "Refund Timeline: Once your cancellation appeal is approved and you receive the confirmation message/email, the eligible refund amount is credited back to your original UPI ID or bank account within 3–5 business days.",
      "Orders cancelled directly by LENKA STORES (e.g., stock-out or unserviceable pincode) always receive a 100% refund.",
    ],
  },
  {
    id: "returns",
    number: "08",
    title: "Damaged, Wrong or Missing Items (48-Hour Rule)",
    paragraphs: [
      "Every shipment undergoes inspection prior to dispatch. If you receive a damaged, defective, incomplete, or incorrect Fashion Wear, Electronics, or New Launch item, please report it within 48 hours of delivery.",
    ],
    bullets: [
      "Submit your Order ID and a continuous, unedited unboxing video clearly displaying the sealed shipping label and product condition via our Live Support Chat (/help) or support email.",
      "Eligible verified claims are resolved with a replacement or proportional refund based on stock availability.",
      "Claims raised after 48 hours of delivery or without clear proof cannot be guaranteed. Opened or partially used festive combos are non-returnable for safety reasons.",
    ],
  },
  {
    id: "offers",
    number: "09",
    title: "Promotional Codes, Combos & Limited Drops",
    paragraphs: [
      "Coupon codes, seasonal combos, and limited-edition D-27 release offers are valid solely during their published active period and cannot be applied retroactively or exchanged for cash.",
      "We reserve the right to amend, pause, or discontinue any promotion or coupon in cases of stock exhaustion, pricing errors, or misuse.",
    ],
  },
  {
    id: "ip",
    number: "10",
    title: "Intellectual Property Rights",
    paragraphs: [
      "All trademarks, logos, brand names (including LENKA STORES, Lenka Ventures, Lenka Design Studios, Lenka Capital, and Lenka Ascend), graphics, product photography, UI designs, written copy, and website code are owned by Lenka Ventures or its licensors.",
      "Copying, reproducing, scraping, or commercially reusing any content from this Platform without prior written authorization is prohibited.",
    ],
  },
  {
    id: "prohibited",
    number: "11",
    title: "Prohibited Conduct",
    paragraphs: [
      "Users agree not to engage in actions that harm the Platform, other buyers, or store operations.",
    ],
    bullets: [
      "Submitting fake, altered, or duplicate payment UTRs and screenshots.",
      "Attempting unauthorized access to internal routes, APIs, databases, or other customers' accounts.",
      "Submitting fraudulent reviews, spam, or misleading support claims.",
    ],
  },
  {
    id: "liability",
    number: "12",
    title: "Limitation of Liability & Disclaimers",
    paragraphs: [
      'To the fullest extent permitted by Indian law, LENKA STORES is provided on an "as is" and "as available" basis without implied warranties beyond what is expressly stated on product pages.',
      "Neither LENKA STORES, Lenka Ventures, its founder, nor team members shall be liable for indirect, incidental, or consequential damages. Our maximum aggregate liability for any order-related claim is strictly limited to the verified amount paid by you for that specific order.",
    ],
  },
  {
    id: "privacy",
    number: "13",
    title: "Privacy & Customer Data Handling",
    paragraphs: [
      "We collect only the information needed to maintain your account, verify prepaid orders, deliver parcels, and respond to support requests—including your name, email address (via Google Sign-In or account registration), phone number, shipping address, and UPI verification proof.",
      "We do not sell personal customer data to third-party brokers. Information is shared strictly with logistics partners, technical infrastructure providers, or government authorities when lawfully required.",
    ],
  },
  {
    id: "force-majeure",
    number: "14",
    title: "Force Majeure",
    paragraphs: [
      "LENKA STORES is not liable for delays or inability to fulfill orders caused by events beyond reasonable control, including extreme weather, natural disasters, transport strikes, statutory bans, government restrictions, or network/payment outages.",
    ],
  },
  {
    id: "governing-law",
    number: "15",
    title: "Governing Law & Jurisdiction",
    paragraphs: [
      "These policies are governed by and interpreted in accordance with the laws of India. Any dispute arising out of or relating to your use of LENKA STORES or any purchase shall be subject to the exclusive jurisdiction of the competent courts in Hyderabad, Telangana, India.",
      "We strongly encourage customers to reach our support desk first so issues can be resolved quickly and amicably.",
    ],
  },
  {
    id: "updates",
    number: "16",
    title: "Policy Updates & Grievance Redressal",
    paragraphs: [
      "We may update these Terms, Shipping & Refund Policies periodically to reflect new product categories, operational workflows, or legal compliance changes. Updated policies become effective immediately upon publication.",
      "Complaints acknowledged within 48 hours and resolved within 1 month (under the Consumer Protection (E-Commerce) Rules, 2020).",
    ],
  },
  {
    id: "rto-abuse",
    number: "17",
    title: "Repeat Cancellations & RTO Misuse",
    paragraphs: [
      "To protect honest buyers and keep product prices fair, LENKA STORES tracks repeated doorstep refusals, unreachable delivery attempts, and habitual post-dispatch cancellations.",
    ],
    bullets: [
      "Accounts with repeated RTOs or false cancellation claims may be temporarily restricted or permanently suspended from placing new orders.",
      "Any undisputed losses caused by intentionally wrong addresses or refusal to accept verified shipments remain subject to the applicable RTO deductions outlined in Section 07.",
    ],
  },
  {
    id: "severability",
    number: "18",
    title: "Severability & Entire Agreement",
    paragraphs: [
      "If any provision of these Terms is held to be invalid or unenforceable under applicable law, that provision shall be modified or severed only to the extent necessary, and all remaining provisions shall continue in full force and effect.",
      "These Terms, together with our Privacy Policy and order checkout disclosures, constitute the entire agreement between you and LENKA STORES regarding your purchase.",
    ],
  },
];

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#101316] px-4 py-10 pb-24 text-[#F8F6FA] sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LenkaLogo compact />
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#C4B8CC] transition hover:text-[#F8F6FA]"
          >
            ← Back to LENKA STORES
          </Link>
        </div>

        {/* Heading */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C4B8CC]">
            Policies
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[#F8F6FA] sm:text-5xl">
            Terms, Shipping &amp; Refund Policy
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#C4B8CC] sm:text-base">
            Comprehensive buyer protections, prepaid UPI verification standards,
            tiered cancellation/RTO refund rules, regional shipping guidelines,
            and grievance support terms for LENKA STORES (operated by LENKA
            VENTURES).
          </p>
        </div>

        {/* Policy Quick Metadata Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Last Updated
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">{LAST_UPDATED}</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Damage Report Window
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">48 Hours</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Approved Refund Time
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">3–5 Business Days</p>
          </div>
          <div className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#C4B8CC]">
              Jurisdiction
            </p>
            <p className="mt-1 text-sm font-bold text-[#F8F6FA]">Hyderabad, TS</p>
          </div>
        </div>

        {/* Summary Card */}
        <div className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-[0_10px_30px_rgba(43,11,61,0.28)] sm:p-8">
          <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
            Key Policy Summary
          </p>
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
              <strong className="text-[#F8F6FA]">
                Tiered Cancellations &amp; Refunds:
              </strong>{" "}
              Within 48 hours of confirmation (before dispatch) ={" "}
              <strong className="text-[#F8F6FA]">100% refund</strong>; after
              dispatch = <strong className="text-[#F8F6FA]">80% refund</strong>;
              doorstep cancellation / unanswered calls (RTO) ={" "}
              <strong className="text-[#F8F6FA]">60% refund</strong>. After
              cancellation appeal approval confirmation, refunds are credited to
              your original UPI/bank within{" "}
              <strong className="text-[#F8F6FA]">3–5 business days</strong>.
            </li>
          </ul>
        </div>

        {/* Detailed Legal Clauses + Sticky Quick Navigation */}
        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-6 rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4">
              <p className="mb-3 px-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#C4B8CC]">
                Quick Navigation
              </p>
              <nav className="max-h-[70vh] space-y-1 overflow-y-auto pr-1">
                {SECTIONS.map((sec) => (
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
            {SECTIONS.map((sec) => (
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

            {/* Grievance Redressal & Support Card */}
            <section className="rounded-3xl border-2 border-[#472847] bg-gradient-to-br from-[#2B0B3D] to-[#2E1A2E] p-6 sm:p-8">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C4B8CC]">
                Grievance Redressal &amp; Official Support
              </p>
              <h2 className="mt-2 text-xl font-bold text-[#F8F6FA] sm:text-2xl">
                LENKA STORES — LENKA VENTURES
              </h2>
              <div className="mt-2 space-y-1 text-sm text-[#C4B8CC]">
                <p>
                  Proprietor / Legal Name:{" "}
                  <strong className="text-[#F8F6FA]">Lenka Vardhan Sai</strong>
                </p>
                <p>
                  Grievance Officer:{" "}
                  <strong className="text-[#F8F6FA]">Lenka Vardhan Sai</strong>{" "}
                  — Founder &amp; Grievance Officer
                </p>
                <p className="pt-1 text-xs leading-relaxed">
                  Complaints acknowledged within 48 hours and resolved within 1
                  month (under the Consumer Protection (E-Commerce) Rules,
                  2020).
                </p>
              </div>
              <div className="mt-5 grid gap-3 text-sm text-[#C4B8CC] sm:grid-cols-2">
                <div className="rounded-xl border border-[#472847] bg-[#101316]/50 p-3.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#C4B8CC]">
                    Operating Base
                  </p>
                  <p className="mt-1 font-semibold text-[#F8F6FA]">
                    Visakhapatnam, Andhra Pradesh &amp; Hyderabad, Telangana,
                    India
                  </p>
                </div>
                <Link
                  href="/help"
                  className="rounded-xl border border-[#472847] bg-[#101316]/50 p-3.5 transition hover:border-[#C4B8CC]"
                >
                  <p className="text-[10px] uppercase tracking-wider text-[#C4B8CC]">
                    Live Support Chat
                  </p>
                  <p className="mt-1 font-semibold text-[#F8F6FA]">
                    Open Help Desk (/help)
                  </p>
                </Link>
                <a
                  href="tel:+918977627028"
                  className="rounded-xl border border-[#472847] bg-[#101316]/50 p-3.5 transition hover:border-[#C4B8CC]"
                >
                  <p className="text-[10px] uppercase tracking-wider text-[#C4B8CC]">
                    Customer-Care &amp; Grievance Phone
                  </p>
                  <p className="mt-1 font-semibold text-[#F8F6FA]">
                    +91 8977627028
                  </p>
                </a>
                <a
                  href="mailto:lenkaventures26@gmail.com"
                  className="rounded-xl border border-[#472847] bg-[#101316]/50 p-3.5 transition hover:border-[#C4B8CC]"
                >
                  <p className="text-[10px] uppercase tracking-wider text-[#C4B8CC]">
                    Customer-Care &amp; Grievance Email
                  </p>
                  <p className="mt-1 break-all font-semibold text-[#F8F6FA]">
                    lenkaventures26@gmail.com
                  </p>
                </a>
              </div>
              <div className="mt-6 flex flex-wrap gap-2.5 text-xs font-semibold">
                <Link
                  href="/about"
                  className="rounded-full border border-[#472847] bg-[#101316]/60 px-4 py-2 text-[#C4B8CC] transition hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
                >
                  About Lenka Ventures
                </Link>
                <Link
                  href="/contact"
                  className="rounded-full border border-[#C4B8CC]/60 bg-[#3B1254] px-4 py-2 text-[#F8F6FA] transition hover:bg-[#472847]"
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
