/*
 * From Uiverse.io by HetPatel69 - https://uiverse.io/HetPatel69/nervous-treefrog-70
 * MIT License, Copyright (c) shadowmurphy, reglobby (murphyy), HetPatel69 (Het)
 */
"use client";

import { doc, onSnapshot } from "firebase/firestore";
import {
  Cpu,
  Info,
  LayoutGrid,
  Mail,
  Rocket,
  Shirt,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { CATEGORIES } from "@/data/categories";
import { db } from "@/lib/firebase";
import {
  FIREWORKS_BOOKING_ENABLED,
  isFireworksCategory,
} from "@/lib/storeGuards";

const SITE_URL = "https://lenka-stores-diwali-ka-dhamaka.vercel.app";

type CatalogMode = "NORMAL" | "DROPSHIP" | "HYBRID";

interface CategoryConfig {
  slug: string;
  title: string;
  href: string;
  active: boolean;
  icon?: string;
}

interface RawCategoryDoc {
  slug?: string;
  title?: string;
  name?: string;
  href?: string;
  active?: boolean;
  icon?: string | null;
}

const PRIMARY_LINKS = [
  { href: "/account", label: "My Account", Icon: User },
  { href: "/shop", label: "Shop All", Icon: LayoutGrid },
];

const SECONDARY_LINKS = [
  { href: "/track-order", label: "Track Order", Icon: Truck },
  { href: "/about", label: "About", Icon: Info },
  { href: "/contact", label: "Contact", Icon: Mail },
];

function sanitizeCategoryHref(rawHref: string | undefined, slug: string): string {
  const fallback = `/shop?cat=${encodeURIComponent(slug)}`;
  if (!rawHref || !rawHref.startsWith("/")) return fallback;
  if (rawHref.startsWith("/lenka-ops") || rawHref.startsWith("/admin")) {
    return fallback;
  }
  return rawHref;
}

function renderCategoryIcon(slug: string, icon?: string) {
  if (icon) {
    return (
      <span
        className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-xs leading-none"
        aria-hidden="true"
      >
        {icon}
      </span>
    );
  }
  switch (slug) {
    case "diwali-ka-dhamaka":
      return <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#C4B8CC]" />;
    case "fashion-wear":
    case "fashion":
      return <Shirt className="h-3.5 w-3.5 shrink-0 text-[#C4B8CC]" />;
    case "electronics":
      return <Cpu className="h-3.5 w-3.5 shrink-0 text-[#C4B8CC]" />;
    case "new-launch":
      return <Rocket className="h-3.5 w-3.5 shrink-0 text-[#C4B8CC]" />;
    default:
      return <Tag className="h-3.5 w-3.5 shrink-0 text-[#C4B8CC]" />;
  }
}

export const ShareMenuButton = () => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [catalogMode, setCatalogMode] = useState<CatalogMode>("NORMAL");
  const [normalCatItems, setNormalCatItems] = useState<
    Record<string, RawCategoryDoc>
  >({});
  const [extraCatItems, setExtraCatItems] = useState<
    Record<string, RawCategoryDoc>
  >({});
  const [modeReady, setModeReady] = useState(false);
  const [normalReady, setNormalReady] = useState(false);
  const [extraReady, setExtraReady] = useState(false);
  const { items, openDrawer } = useCart();
  const pathname = usePathname() || "/";
  const menuRef = useRef<HTMLDivElement | null>(null);

  const totalCount = items.reduce((s, i) => s + i.qty, 0);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  useEffect(() => {
    const unsubMode = onSnapshot(
      doc(db, "stats", "store_controls"),
      (snap) => {
        if (snap.exists()) {
          const m = String(snap.data()?.catalogMode || "NORMAL").toUpperCase();
          if (m === "NORMAL" || m === "DROPSHIP" || m === "HYBRID") {
            setCatalogMode(m);
          }
        }
        setModeReady(true);
      },
      () => {
        setModeReady(true);
      }
    );

    const unsubNormalCats = onSnapshot(
      doc(db, "stats", "categories"),
      (catSnap) => {
        if (catSnap.exists()) {
          setNormalCatItems(
            (catSnap.data()?.items || {}) as Record<string, RawCategoryDoc>
          );
        } else {
          setNormalCatItems({});
        }
        setNormalReady(true);
      },
      () => {
        setNormalReady(true);
      }
    );

    const unsubExtraCats = onSnapshot(
      doc(db, "stats", "dropship_categories"),
      (catSnap) => {
        if (catSnap.exists()) {
          setExtraCatItems(
            (catSnap.data()?.items || {}) as Record<string, RawCategoryDoc>
          );
        } else {
          setExtraCatItems({});
        }
        setExtraReady(true);
      },
      () => {
        setExtraReady(true);
      }
    );

    return () => {
      unsubMode();
      unsubNormalCats();
      unsubExtraCats();
    };
  }, []);

  const includeNormal = catalogMode === "NORMAL" || catalogMode === "HYBRID";
  const includeExtra = catalogMode === "DROPSHIP" || catalogMode === "HYBRID";
  const categoriesReady =
    modeReady && (!includeNormal || normalReady) && (!includeExtra || extraReady);

  const visibleCategories = useMemo(() => {
    if (!categoriesReady) return [];
    const baseMap = new Map<string, CategoryConfig>();

    if (includeNormal) {
      for (const c of CATEGORIES) {
        const slug = c.href.replace(/^\//, "");
        baseMap.set(slug, {
          slug,
          title: c.title,
          href: c.href,
          active: true,
        });
      }
      for (const [key, row] of Object.entries(normalCatItems)) {
        const slug = (row.slug || key).replace(/^\//, "");
        const existing = baseMap.get(slug);
        baseMap.set(slug, {
          slug,
          title: row.title || row.name || existing?.title || slug,
          href: sanitizeCategoryHref(row.href || existing?.href, slug),
          active: row.active !== false,
          icon: row.icon || undefined,
        });
      }
    }

    if (includeExtra) {
      for (const [key, row] of Object.entries(extraCatItems)) {
        const slug = (row.slug || key).replace(/^\//, "");
        const existing = baseMap.get(slug);
        baseMap.set(slug, {
          slug,
          title: row.title || row.name || existing?.title || slug,
          href: sanitizeCategoryHref(row.href || existing?.href, slug),
          active: row.active !== false,
          icon: row.icon || undefined,
        });
      }
    }

    return Array.from(baseMap.values()).filter(
      (d) =>
        d.active &&
        (FIREWORKS_BOOKING_ENABLED || !isFireworksCategory(d.slug))
    );
  }, [categoriesReady, includeNormal, includeExtra, normalCatItems, extraCatItems]);

  const handleShareSite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "LENKA STORES",
          text: "Check out LENKA STORES — streetwear, electronics & curated drops!",
          url: SITE_URL,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    navigator.clipboard?.writeText(SITE_URL).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderNavLink = ({
    href,
    label,
    Icon,
  }: {
    href: string;
    label: string;
    Icon: typeof User;
  }) => {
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
  };

  return (
    <div ref={menuRef} className="relative">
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

            {PRIMARY_LINKS.map(renderNavLink)}

            {visibleCategories.length > 0 && (
              <div className="-ml-2 flex max-h-60 flex-col gap-1 overflow-y-auto pl-2 pr-1">
                {visibleCategories.map((cat) => {
                  const isActive =
                    !cat.href.includes("?") &&
                    (pathname === cat.href ||
                      pathname.startsWith(`${cat.href}/`));
                  return (
                    <Link
                      key={cat.slug}
                      href={cat.href}
                      onClick={() => setOpen(false)}
                      data-active={isActive ? "true" : "false"}
                      className={`lenka-nav-item gap-2.5 px-3 py-2 font-medium ${
                        isActive
                          ? "bg-[#101316]/85 font-semibold text-[#F8F6FA]"
                          : "text-[#C4B8CC] hover:text-[#F8F6FA]"
                      }`}
                    >
                      {renderCategoryIcon(cat.slug, cat.icon)}
                      <span className="truncate">{cat.title}</span>
                    </Link>
                  );
                })}
              </div>
            )}

            {SECONDARY_LINKS.map(renderNavLink)}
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
