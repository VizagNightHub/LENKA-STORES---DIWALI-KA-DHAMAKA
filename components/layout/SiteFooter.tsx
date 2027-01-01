import Link from "next/link";
import { FIREWORKS_BOOKING_ENABLED } from "@/lib/storeGuards";

export const SiteFooter = () => {
  return (
    <footer className="border-t border-white/10 bg-[#09090b] px-4 py-12 text-[#E1E0CC]/75 sm:px-8 md:px-12">
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 md:flex-row md:items-center">
        <div>
          <p className="text-base font-semibold tracking-tight text-white">
            LENKA STORES
          </p>
          <p className="mt-1 text-xs text-[#E1E0CC]/65">
            Operated by LENKA VENTURES • Proprietor: Lenka Vardhan Sai
          </p>
          <p className="mt-1 text-[11px] text-[#E1E0CC]/55">
            Operating Base: Visakhapatnam, Andhra Pradesh &amp; Hyderabad,
            Telangana, India
          </p>
          <p className="mt-1 text-[11px] text-[#E1E0CC]/55">
            Customer Care:{" "}
            <a href="tel:+918977627028" className="hover:text-[#FFD54A]">
              +91 8977627028
            </a>{" "}
            •{" "}
            <a
              href="mailto:lenkaventures26@gmail.com"
              className="hover:text-[#FFD54A]"
            >
              lenkaventures26@gmail.com
            </a>
          </p>
          <p className="mt-1 max-w-xl text-[11px] text-[#E1E0CC]/50">
            Grievance Officer: Lenka Vardhan Sai (Founder &amp; Grievance
            Officer) • lenkaventures26@gmail.com • +91 8977627028 — Complaints
            acknowledged within 48 hours and resolved within 1 month (under the
            Consumer Protection (E-Commerce) Rules, 2020).
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-5 text-xs font-medium">
          {FIREWORKS_BOOKING_ENABLED && (
            <Link href="/diwali-ka-dhamaka" className="hover:text-[#FFD54A]">
              Diwali Dhamaka
            </Link>
          )}
          <Link href="/fashion-wear" className="hover:text-[#FFD54A]">
            Fashion Wear
          </Link>
          <Link href="/electronics" className="hover:text-[#FFD54A]">
            Electronics
          </Link>
          <Link href="/new-launch" className="hover:text-[#FFD54A]">
            New Launch
          </Link>
          <Link href="/about" className="hover:text-[#FFD54A]">
            About
          </Link>
          <Link href="/contact" className="hover:text-[#FFD54A]">
            Contact
          </Link>
          <Link href="/help" className="hover:text-[#FFD54A]">
            Help
          </Link>
          <Link href="/terms" className="hover:text-[#FFD54A]">
            Terms
          </Link>

          <div className="flex items-center gap-2.5 pl-1">
            <a
              href="https://www.instagram.com/the_lenka_8116?bqrl=MWZoNGtpZHMyM2dscA=="
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#111114] px-3 py-1.5 text-[#E1E0CC] transition-colors hover:border-[#FFD54A] hover:text-[#FFD54A]"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.75" />
                <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.75" />
                <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" />
              </svg>
              <span>Instagram</span>
            </a>

            <a
              href="https://www.youtube.com/channel/UC0sC5Fil2UV9W24JKoafzpg"
              target="_blank"
              rel="noreferrer"
              aria-label="YouTube"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#111114] px-3 py-1.5 text-[#E1E0CC] transition-colors hover:border-[#FFD54A] hover:text-[#FFD54A]"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
                <rect x="2.5" y="5" width="19" height="14" rx="4" stroke="currentColor" strokeWidth="1.75" />
                <path d="M10 9.2 15.5 12 10 14.8V9.2Z" fill="currentColor" />
              </svg>
              <span>YouTube</span>
            </a>
          </div>
        </nav>
      </div>
    </footer>
  );
};
