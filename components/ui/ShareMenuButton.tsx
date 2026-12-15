/*
 * From Uiverse.io by HetPatel69 - https://uiverse.io/HetPatel69/nervous-treefrog-70
 * MIT License, Copyright (c) shadowmurphy, reglobby (murphyy), HetPatel69 (Het)
 */
"use client";

import {
  Cpu,
  Info,
  Mail,
  Rocket,
  Shirt,
  ShoppingBag,
  Sparkles,
  Truck,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/components/cart/CartProvider";

const SITE_URL = "https://lenka-stores-diwali-ka-dhamaka.vercel.app";

const MENU_LINKS = [
  { href: "/account", label: "My Account", Icon: User },
  { href: "/diwali-ka-dhamaka", label: "Diwali Ka Dhamaka", Icon: Sparkles },
  { href: "/fashion-wear", label: "Fashion Wear", Icon: Shirt },
  { href: "/electronics", label: "Electronics", Icon: Cpu },
  { href: "/new-launch", label: "New Launch", Icon: Rocket },
  { href: "/track-order", label: "Track Order", Icon: Truck },
  { href: "/about", label: "About", Icon: Info },
  { href: "/contact", label: "Contact", Icon: Mail },
];

export const ShareMenuButton = () => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { items, openDrawer } = useCart();
  const pathname = usePathname() || "/";

  const totalCount = items.reduce((s, i) => s + i.qty, 0);

  const handleShareSite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "LENKA STORE — Diwali Ka Dhamaka",
          text: "Check out LENKA STORE — Diwali Ka Dhamaka combos, streetwear & electronics!",
          url: SITE_URL,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    navigator.clipboard.writeText(SITE_URL);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open menu"
        className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-2 border-[#2E1A2E] bg-[#101316]/90 text-[#F8F6FA] shadow-md transition hover:scale-105 hover:border-[#2B0B3D] sm:h-11 sm:w-11"
      >
        {open ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-4 w-4"
          >
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-4 w-4"
          >
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          </svg>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-3.5 text-xs text-[#F8F6FA] shadow-2xl">
          <div className="lenka-nav-menu gap-1 border-b border-[#472847] pb-2.5 pl-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openDrawer();
              }}
              className="lenka-nav-item mb-1 w-full cursor-pointer justify-between border border-[#472847] bg-[#101316] px-3 py-2.5 font-bold text-[#F8F6FA] hover:border-[#C4B8CC]"
            >
              <span className="inline-flex items-center gap-2.5">
                <ShoppingBag className="h-3.5 w-3.5 text-[#C4B8CC]" />
                View Cart
              </span>
              <span className="rounded-full bg-[#2B0B3D] px-2 py-0.5 text-[10px] text-[#F8F6FA]">
                {totalCount}
              </span>
            </button>

            {MENU_LINKS.map(({ href, label, Icon }) => {
              const isActive = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setOpen(false)}
                  data-active={isActive ? "true" : "false"}
                  className={`lenka-nav-item gap-2.5 px-3 py-2 font-medium ${
                    isActive
                      ? "bg-[#101316]/85 font-semibold text-[#F8F6FA]"
                      : "text-[#C4B8CC] hover:text-[#F8F6FA]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[#C4B8CC]" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>

          <div className="mt-2.5 space-y-2">
            <button
              type="button"
              onClick={handleShareSite}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#472847] bg-[#2B0B3D] px-3 py-2.5 font-bold text-[#F8F6FA] transition hover:bg-[#3B1254]"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-3.5 w-3.5"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
              </svg>
              {copied ? "Website Link Copied!" : "Share Website"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
