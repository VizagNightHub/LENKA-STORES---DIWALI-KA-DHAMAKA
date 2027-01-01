"use client";

import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
} from "firebase/firestore";
import {
  ArrowUpRight,
  Check,
  Copy,
  Flame,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  getAdScheduleStatus,
  isAdVisibleForMode,
  isExcludedAdRoute,
  isExternalHref,
  LiveAd,
  resolveAdHref,
  sortAdsByPriority,
  StoreCatalogMode,
  trackAdClick,
  trackAdViewOncePerSession,
} from "@/lib/ads";
import { db } from "@/lib/firebase";
import { FIREWORKS_BOOKING_ENABLED, isFireworksAd } from "@/lib/storeGuards";

export interface SpotlightProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  mrp: number;
  image?: string;
  badge?: string;
  tagline?: string;
  active?: boolean;
  hidden?: boolean;
  fulfillmentType?: string;
  variants?: { label: string; stock: number }[];
}

interface StorefrontAdsContextValue {
  mounted: boolean;
  now: number | null;
  catalogMode: StoreCatalogMode;
  liveAds: LiveAd[];
  excluded: boolean;
  spotlightProducts: Record<string, SpotlightProduct>;
  copiedId: string | null;
  copyCoupon: (id: string, code: string) => void;
}

const defaultValue: StorefrontAdsContextValue = {
  mounted: false,
  now: null,
  catalogMode: "NORMAL",
  liveAds: [],
  excluded: false,
  spotlightProducts: {},
  copiedId: null,
  copyCoupon: () => {},
};

const StorefrontAdsContext =
  createContext<StorefrontAdsContextValue>(defaultValue);

export function useStorefrontAds() {
  return useContext(StorefrontAdsContext);
}

export function AdLink({
  ad,
  href,
  className,
  children,
  onClick,
}: {
  ad: LiveAd;
  href: string;
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  const handleClick = () => {
    trackAdClick(ad.id);
    onClick?.();
  };

  if (isExternalHref(href)) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
        className={className}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} onClick={handleClick} className={className}>
      {children}
    </Link>
  );
}

export function AdPicture({
  desktopSrc,
  mobileSrc,
  alt,
  className,
}: {
  desktopSrc: string;
  mobileSrc?: string | null;
  alt: string;
  className: string;
}) {
  if (mobileSrc && mobileSrc !== desktopSrc) {
    return (
      <picture className="block h-full w-full">
        <source media="(max-width: 639px)" srcSet={mobileSrc} />
        <img src={desktopSrc} alt={alt} className={className} loading="lazy" />
      </picture>
    );
  }
  return <img src={desktopSrc} alt={alt} className={className} loading="lazy" />;
}

export function StorefrontAdsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "";
  const excluded = isExcludedAdRoute(pathname);

  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [rawAds, setRawAds] = useState<LiveAd[]>([]);
  const [catalogMode, setCatalogMode] = useState<StoreCatalogMode>("NORMAL");
  const [spotlightProducts, setSpotlightProducts] = useState<
    Record<string, SpotlightProduct>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    setNow(Date.now());
  }, []);

  useEffect(() => {
    if (!mounted || excluded) return;

    const unsubMode = onSnapshot(
      doc(db, "stats", "store_controls"),
      (snap) => {
        if (!snap.exists()) return;
        const m = String(snap.data()?.catalogMode || "NORMAL").toUpperCase();
        if (m === "NORMAL" || m === "DROPSHIP" || m === "HYBRID") {
          setCatalogMode(m);
        }
      },
      () => {
        // Fallback keeps NORMAL
      }
    );

    const unsubAds = onSnapshot(
      query(collection(db, "ads")),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveAd, "id">),
        }));
        setRawAds(list);
      },
      () => {
        // Ignore read error
      }
    );

    return () => {
      unsubMode();
      unsubAds();
    };
  }, [mounted, excluded]);

  const hasCountdown = useMemo(
    () => rawAds.some((a) => a.active !== false && a.format === "COUNTDOWN" && a.endsAt),
    [rawAds]
  );

  useEffect(() => {
    if (!mounted || excluded) return;
    const intervalMs = hasCountdown ? 1000 : 30_000;
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [mounted, excluded, hasCountdown]);

  const liveAds = useMemo(() => {
    if (!mounted || excluded || now === null) return [];
    const filtered = rawAds.filter(
      (ad) =>
        isAdVisibleForMode(ad, catalogMode) &&
        getAdScheduleStatus(ad, now) === "live" &&
        (FIREWORKS_BOOKING_ENABLED || !isFireworksAd(ad))
    );
    return sortAdsByPriority(filtered);
  }, [mounted, excluded, now, rawAds, catalogMode]);

  // Fetch real product data only for live SPOTLIGHT ads referencing a product ID
  const spotlightIdsKey = useMemo(() => {
    const ids = liveAds
      .filter((a) => a.format === "SPOTLIGHT" && a.targetProductId)
      .map((a) => String(a.targetProductId))
      .filter(Boolean);
    return Array.from(new Set(ids)).sort().join(",");
  }, [liveAds]);

  useEffect(() => {
    if (!mounted || excluded || !spotlightIdsKey) return;
    let cancelled = false;
    const ids = spotlightIdsKey.split(",").filter(Boolean);

    const loadProducts = async () => {
      const next: Record<string, SpotlightProduct> = {};
      await Promise.all(
        ids.map(async (id) => {
          try {
            const snap = await getDoc(doc(db, "products", id));
            if (!snap.exists()) return;
            const d = snap.data() as Record<string, unknown>;
            const price = Number(d.salePrice ?? d.price ?? 0);
            const mrp = Number(d.comparePrice ?? d.mrp ?? 0);
            const images = Array.isArray(d.images)
              ? (d.images as string[])
              : [];
            const image = images[0] || (typeof d.image === "string" ? d.image : undefined);
            next[id] = {
              id: snap.id,
              name: String(d.name || d.title || "Featured Product"),
              category: String(d.category || ""),
              price,
              mrp,
              image,
              badge: typeof d.badge === "string" ? d.badge : undefined,
              tagline:
                typeof d.tagline === "string"
                  ? d.tagline
                  : typeof d.subtitle === "string"
                  ? d.subtitle
                  : undefined,
              active: d.active !== false,
              hidden: d.hidden === true,
              fulfillmentType:
                typeof d.fulfillmentType === "string"
                  ? d.fulfillmentType
                  : "NORMAL",
              variants: Array.isArray(d.variants)
                ? (d.variants as { label: string; stock: number }[])
                : undefined,
            };
          } catch {
            // Ignore single product fetch error
          }
        })
      );
      if (!cancelled) {
        setSpotlightProducts((prev) => ({ ...prev, ...next }));
      }
    };

    void loadProducts();
    return () => {
      cancelled = true;
    };
  }, [mounted, excluded, spotlightIdsKey]);

  const copyCoupon = useCallback((id: string, code: string) => {
    try {
      void navigator.clipboard.writeText(code);
    } catch {
      // Ignore clipboard error
    }
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((cur) => (cur === id ? null : cur));
    }, 2000);
  }, []);

  const value = useMemo(
    () => ({
      mounted,
      now,
      catalogMode,
      liveAds,
      excluded,
      spotlightProducts,
      copiedId,
      copyCoupon,
    }),
    [
      mounted,
      now,
      catalogMode,
      liveAds,
      excluded,
      spotlightProducts,
      copiedId,
      copyCoupon,
    ]
  );

  return (
    <StorefrontAdsContext.Provider value={value}>
      {!excluded && <StickyOfferTicker />}
      {children}
      {!excluded && <GlobalAdModalsAndPill />}
    </StorefrontAdsContext.Provider>
  );
}

function StickyOfferTicker() {
  const { mounted, liveAds, copiedId, copyCoupon } = useStorefrontAds();
  const [dismissed, setDismissed] = useState(false);

  const tickers = useMemo(
    () => liveAds.filter((a) => a.format === "TICKER"),
    [liveAds]
  );

  useEffect(() => {
    if (!mounted) return;
    try {
      if (sessionStorage.getItem("lenka_ticker_dismissed") === "1") {
        setDismissed(true);
      }
    } catch {
      // Ignore
    }
  }, [mounted]);

  useEffect(() => {
    if (!mounted || dismissed || tickers.length === 0) return;
    tickers.forEach((t) => trackAdViewOncePerSession(t.id));
  }, [mounted, dismissed, tickers]);

  if (!mounted || dismissed || tickers.length === 0) return null;

  const shouldScroll = tickers.length > 1;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem("lenka_ticker_dismissed", "1");
    } catch {
      // Ignore
    }
  };

  const renderTickerItem = (t: LiveAd, dupKey?: string) => {
    const href = resolveAdHref(t);
    return (
      <div
        key={dupKey ? `${t.id}-${dupKey}` : t.id}
        className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-4 text-[11px] font-medium text-[#F8F6FA] sm:text-xs"
      >
        {t.badge && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B731]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F5B731]">
            <Sparkles className="h-2.5 w-2.5" />
            {t.badge}
          </span>
        )}
        <span className="font-semibold text-[#F8F6FA]">{t.title}</span>
        {t.subtitle && (
          <span className="hidden text-[#C4B8CC] sm:inline">• {t.subtitle}</span>
        )}
        {t.couponCode && (
          <button
            type="button"
            onClick={() => copyCoupon(t.id, t.couponCode!)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#F5B731]/50 bg-[#101316]/90 px-2 py-0.5 font-mono text-[10px] font-bold text-[#F5B731] transition hover:bg-[#F5B731] hover:text-[#101316]"
          >
            {copiedId === t.id ? (
              <>
                <Check className="h-2.5 w-2.5 text-[#10B981]" />
                <span className="text-[#10B981]">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-2.5 w-2.5" />
                {t.couponCode}
              </>
            )}
          </button>
        )}
        {href && (
          <AdLink
            ad={t}
            href={href}
            className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#F5B731] underline-offset-2 hover:underline"
          >
            {t.ctaLabel || "View"}
            <ArrowUpRight className="h-3 w-3" />
          </AdLink>
        )}
      </div>
    );
  };

  return (
    <div
      role="region"
      aria-label="Store Offers"
      className="sticky top-0 z-50 flex w-full items-center border-b border-[#472847] bg-[#241624]/95 py-2 text-[#F8F6FA] shadow-md backdrop-blur-md"
    >
      <div className="min-w-0 flex-1 overflow-hidden">
        {shouldScroll ? (
          <div className="lenka-ad-marquee flex w-max items-center gap-6 hover:[animation-play-state:paused]">
            {tickers.map((t) => renderTickerItem(t, "a"))}
            {tickers.map((t) => renderTickerItem(t, "b"))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2 px-2">
            {renderTickerItem(tickers[0])}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss offer bar"
        className="mr-2 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#C4B8CC] transition hover:bg-[#472847] hover:text-[#F8F6FA]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function GlobalAdModalsAndPill() {
  const pathname = usePathname() || "";
  const { mounted, liveAds, copiedId, copyCoupon } = useStorefrontAds();
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [pillDismissed, setPillDismissed] = useState(false);

  const welcomeAd = useMemo(
    () => liveAds.find((a) => a.format === "POPUP") || null,
    [liveAds]
  );
  const exitAd = useMemo(
    () => liveAds.find((a) => a.format === "EXIT_INTENT") || null,
    [liveAds]
  );
  const pillAd = useMemo(
    () => liveAds.find((a) => a.format === "FLOATING_PILL") || null,
    [liveAds]
  );

  // Welcome Popup (once per session)
  useEffect(() => {
    if (!mounted || !welcomeAd) return;
    try {
      if (sessionStorage.getItem("lenka_popup_seen") === "1") return;
      const t = setTimeout(() => {
        setWelcomeOpen(true);
        trackAdViewOncePerSession(welcomeAd.id);
        try {
          sessionStorage.setItem("lenka_popup_seen", "1");
        } catch {
          // Ignore
        }
      }, 2200);
      return () => clearTimeout(t);
    } catch {
      return undefined;
    }
  }, [mounted, welcomeAd]);

  // Exit-Intent Popup (desktop mouseleave, once per session)
  useEffect(() => {
    if (!mounted || !exitAd) return;
    if (typeof window === "undefined") return;
    const isDesktopPointer = window.matchMedia?.("(pointer: fine)").matches;
    if (!isDesktopPointer) return;

    try {
      if (sessionStorage.getItem("lenka_exit_popup_seen") === "1") return;
    } catch {
      // Ignore
    }

    let armed = false;
    const armTimer = setTimeout(() => {
      armed = true;
    }, 3500);

    const handleLeave = (e: MouseEvent) => {
      if (!armed || welcomeOpen) return;
      if (e.clientY > 12) return;
      try {
        if (sessionStorage.getItem("lenka_exit_popup_seen") === "1") return;
        sessionStorage.setItem("lenka_exit_popup_seen", "1");
      } catch {
        // Ignore
      }
      setExitOpen(true);
      trackAdViewOncePerSession(exitAd.id);
    };

    document.addEventListener("mouseleave", handleLeave);
    return () => {
      clearTimeout(armTimer);
      document.removeEventListener("mouseleave", handleLeave);
    };
  }, [mounted, exitAd, welcomeOpen]);

  // Floating Pill dismissal check
  useEffect(() => {
    if (!mounted || !pillAd) return;
    try {
      if (sessionStorage.getItem(`lenka_pill_dismissed_${pillAd.id}`) === "1") {
        setPillDismissed(true);
        return;
      }
      setPillDismissed(false);
    } catch {
      // Ignore
    }
    trackAdViewOncePerSession(pillAd.id);
  }, [mounted, pillAd]);

  if (!mounted) return null;

  const isProductDetail = pathname.startsWith("/product/");
  const activeModalAd = welcomeOpen
    ? { ad: welcomeAd, kind: "welcome" as const, close: () => setWelcomeOpen(false) }
    : exitOpen
    ? { ad: exitAd, kind: "exit" as const, close: () => setExitOpen(false) }
    : null;

  const modalHref = activeModalAd?.ad ? resolveAdHref(activeModalAd.ad) : null;
  const pillHref = pillAd ? resolveAdHref(pillAd) : null;

  return (
    <>
      {/* Welcome / Exit-Intent Modal */}
      {activeModalAd?.ad && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeModalAd.ad.title}
          onClick={activeModalAd.close}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#101316]/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#472847] bg-[#241624] text-center text-[#F8F6FA] shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
          >
            <button
              type="button"
              onClick={activeModalAd.close}
              aria-label="Close offer"
              className="absolute right-3.5 top-3.5 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#101316]/85 text-[#F8F6FA] transition hover:bg-[#2E1A2E]"
            >
              <X className="h-4 w-4" />
            </button>

            {activeModalAd.ad.image && (
              <div className="relative h-44 w-full overflow-hidden border-b border-[#472847] bg-[#101316]">
                <AdPicture
                  desktopSrc={activeModalAd.ad.image}
                  mobileSrc={activeModalAd.ad.mobileImage}
                  alt={activeModalAd.ad.title}
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#241624] via-transparent to-transparent" />
              </div>
            )}

            <div className="p-6">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#F5B731]">
                {activeModalAd.kind === "exit" ? (
                  <>
                    <Flame className="h-3 w-3" />
                    {activeModalAd.ad.badge || "Wait — Before You Go"}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3" />
                    {activeModalAd.ad.badge || "Welcome Offer"}
                  </>
                )}
              </span>

              <h3 className="mt-3 text-xl font-bold leading-snug text-[#F8F6FA]">
                {activeModalAd.ad.title}
              </h3>

              {activeModalAd.ad.subtitle && (
                <p className="mt-2 text-sm leading-relaxed text-[#C4B8CC]">
                  {activeModalAd.ad.subtitle}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {activeModalAd.ad.couponCode && (
                  <button
                    type="button"
                    onClick={() =>
                      copyCoupon(activeModalAd.ad!.id, activeModalAd.ad!.couponCode!)
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#F5B731]/60 bg-[#101316] px-4 py-2.5 font-mono text-xs font-bold text-[#F5B731] transition hover:bg-[#2E1A2E]"
                  >
                    {copiedId === activeModalAd.ad.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                        <span className="text-[#10B981]">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        {activeModalAd.ad.couponCode}
                      </>
                    )}
                  </button>
                )}

                {modalHref ? (
                  <AdLink
                    ad={activeModalAd.ad}
                    href={modalHref}
                    onClick={activeModalAd.close}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B731] px-6 py-2.5 text-xs font-bold text-[#101316] transition hover:brightness-110"
                  >
                    {activeModalAd.ad.ctaLabel || "Shop Now"}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </AdLink>
                ) : (
                  <button
                    type="button"
                    onClick={activeModalAd.close}
                    className="cursor-pointer rounded-full bg-[#F5B731] px-6 py-2.5 text-xs font-bold text-[#101316] transition hover:brightness-110"
                  >
                    {activeModalAd.ad.ctaLabel || "Got It"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Bottom-Left Floating Corner Promo Pill (never overlaps right-side Cart / Chat) */}
      {pillAd && !pillDismissed && (
        <div
          className={`fixed bottom-24 left-3 z-30 max-w-[260px] items-center gap-2 rounded-full border border-[#472847] bg-[#241624]/95 py-1.5 pl-2 pr-1.5 text-[#F8F6FA] shadow-[0_12px_28px_rgba(0,0,0,0.5)] backdrop-blur-md md:bottom-5 md:left-5 md:max-w-[320px] ${
            isProductDetail ? "hidden md:flex" : "flex"
          }`}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5B731]/20 text-[#F5B731]">
            <Tag className="h-3.5 w-3.5" />
          </span>

          <div className="min-w-0 flex-1">
            {pillHref ? (
              <AdLink
                ad={pillAd}
                href={pillHref}
                className="block truncate text-[11px] font-bold text-[#F8F6FA] hover:text-[#F5B731]"
              >
                {pillAd.badge ? `${pillAd.badge}: ` : ""}
                {pillAd.title}
              </AdLink>
            ) : (
              <p className="truncate text-[11px] font-bold text-[#F8F6FA]">
                {pillAd.badge ? `${pillAd.badge}: ` : ""}
                {pillAd.title}
              </p>
            )}
            {pillAd.couponCode && (
              <button
                type="button"
                onClick={() => copyCoupon(pillAd.id, pillAd.couponCode!)}
                className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] font-semibold text-[#F5B731]"
              >
                {copiedId === pillAd.id ? (
                  <span className="text-[#10B981]">Code copied!</span>
                ) : (
                  <>
                    <Copy className="h-2.5 w-2.5" />
                    {pillAd.couponCode}
                  </>
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            aria-label="Hide deal pill"
            onClick={() => {
              setPillDismissed(true);
              try {
                sessionStorage.setItem(`lenka_pill_dismissed_${pillAd.id}`, "1");
              } catch {
                // Ignore
              }
            }}
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#C4B8CC] transition hover:bg-[#472847] hover:text-[#F8F6FA]"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </>
  );
}
