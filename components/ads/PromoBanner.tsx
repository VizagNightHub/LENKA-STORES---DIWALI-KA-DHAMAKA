"use client";

import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Megaphone,
  ShoppingBag,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  AdLink,
  AdPicture,
  useStorefrontAds,
} from "@/components/ads/StorefrontAdsProvider";
import { useCart } from "@/components/cart/CartProvider";
import {
  formatTimeLeftParts,
  LiveAd,
  resolveAdHref,
  trackAdViewOncePerSession,
} from "@/lib/ads";
import { FIREWORKS_BOOKING_ENABLED, isFireworksProduct } from "@/lib/storeGuards";

function VideoReelCard({
  ad,
  copiedId,
  copyCoupon,
}: {
  ad: LiveAd;
  copiedId: string | null;
  copyCoupon: (id: string, code: string) => void;
}) {
  const [muted, setMuted] = useState(true);
  const href = resolveAdHref(ad);

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-[#472847] bg-[#241624] shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
      <div className="relative h-56 w-full overflow-hidden bg-[#101316] sm:h-60">
        <video
          src={ad.videoUrl || "/hero.mp4.mp4"}
          poster={ad.image || undefined}
          autoPlay
          muted={muted}
          loop
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#241624]/85 via-transparent to-transparent" />

        {ad.badge && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-[#F5B731]/40 bg-[#101316]/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F5B731] backdrop-blur-sm">
            <Sparkles className="h-2.5 w-2.5" />
            {ad.badge}
          </span>
        )}

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? "Unmute video" : "Mute video"}
          className="absolute right-3 top-3 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#101316]/85 text-[#F8F6FA] backdrop-blur-sm transition hover:border-[#F5B731] hover:text-[#F5B731]"
        >
          {muted ? (
            <VolumeX className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4 text-[#F5B731]" />
          )}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-[#F8F6FA]">{ad.title}</p>
          {ad.subtitle && (
            <p className="mt-0.5 truncate text-xs text-[#C4B8CC]">
              {ad.subtitle}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {ad.couponCode && (
            <button
              type="button"
              onClick={() => copyCoupon(ad.id, ad.couponCode!)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#F5B731]/50 bg-[#101316] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#F5B731] transition hover:bg-[#2E1A2E]"
            >
              {copiedId === ad.id ? (
                <span className="text-[#10B981]">Copied!</span>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  {ad.couponCode}
                </>
              )}
            </button>
          )}

          {href && (
            <AdLink
              ad={ad}
              href={href}
              className="inline-flex items-center gap-1 rounded-full bg-[#F5B731] px-4 py-1.5 text-xs font-bold text-[#101316] transition hover:brightness-110"
            >
              {ad.ctaLabel || "Watch & Shop"}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </AdLink>
          )}
        </div>
      </div>
    </div>
  );
}

export const PromoBanner = () => {
  const { addItem } = useCart();
  const {
    mounted,
    now,
    catalogMode,
    liveAds,
    spotlightProducts,
    copiedId,
    copyCoupon,
  } = useStorefrontAds();

  const [slideIdx, setSlideIdx] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);

  const banners = useMemo(
    () => liveAds.filter((a) => !a.format || a.format === "BANNER"),
    [liveAds]
  );
  const countdowns = useMemo(
    () => liveAds.filter((a) => a.format === "COUNTDOWN"),
    [liveAds]
  );
  const videos = useMemo(
    () => liveAds.filter((a) => a.format === "VIDEO"),
    [liveAds]
  );
  const spotlights = useMemo(() => {
    return liveAds
      .filter((a) => a.format === "SPOTLIGHT")
      .filter((a) => {
        if (!a.targetProductId) return Boolean(a.image || a.title);
        const p = spotlightProducts[a.targetProductId];
        if (!p) return false;
        if (p.active === false || p.hidden === true) return false;
        if (!FIREWORKS_BOOKING_ENABLED && isFireworksProduct(p)) return false;
        const isExt =
          String(p.fulfillmentType || "NORMAL").toUpperCase() === "DROPSHIP";
        if (catalogMode === "NORMAL" && isExt) return false;
        if (catalogMode === "DROPSHIP" && !isExt) return false;
        return true;
      });
  }, [liveAds, spotlightProducts, catalogMode]);

  useEffect(() => {
    if (banners.length <= 1 || sliderPaused) return;
    const t = setInterval(
      () => setSlideIdx((i) => (i + 1) % banners.length),
      4500
    );
    return () => clearInterval(t);
  }, [banners.length, sliderPaused]);

  const currentBanner = banners[slideIdx % Math.max(1, banners.length)];

  useEffect(() => {
    if (!mounted) return;
    if (currentBanner) trackAdViewOncePerSession(currentBanner.id);
    countdowns.forEach((c) => trackAdViewOncePerSession(c.id));
    videos.forEach((v) => trackAdViewOncePerSession(v.id));
    spotlights.forEach((s) => trackAdViewOncePerSession(s.id));
  }, [mounted, currentBanner, countdowns, videos, spotlights]);

  if (!mounted) return null;
  if (
    banners.length === 0 &&
    countdowns.length === 0 &&
    videos.length === 0 &&
    spotlights.length === 0
  ) {
    return null;
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Promo Slider (multi-slide carousel ordered by priority) */}
      {currentBanner && (
        <div
          onMouseEnter={() => setSliderPaused(true)}
          onMouseLeave={() => setSliderPaused(false)}
          className="relative overflow-hidden rounded-2xl border border-[#472847] bg-[#2E1A2E] p-5 shadow-[0_12px_32px_rgba(0,0,0,0.4)] sm:p-6"
        >
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-center gap-4">
              {currentBanner.image ? (
                <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[#472847] bg-[#101316] sm:h-24 sm:w-32">
                  <AdPicture
                    desktopSrc={currentBanner.image}
                    mobileSrc={currentBanner.mobileImage}
                    alt={currentBanner.title || "Promo"}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#472847] bg-[#241624] text-[#F5B731]">
                  <Megaphone className="h-6 w-6" />
                </div>
              )}

              <div className="min-w-0">
                {currentBanner.badge && (
                  <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F5B731]">
                    <Sparkles className="h-2.5 w-2.5" />
                    {currentBanner.badge}
                  </span>
                )}
                <p className="text-base font-bold leading-snug text-[#F8F6FA] sm:text-lg">
                  {currentBanner.title}
                </p>
                {currentBanner.subtitle && (
                  <p className="mt-0.5 text-xs text-[#C4B8CC] sm:text-sm">
                    {currentBanner.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {currentBanner.couponCode && (
                <button
                  type="button"
                  onClick={() =>
                    copyCoupon(currentBanner.id, currentBanner.couponCode!)
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#F5B731]/50 bg-[#101316] px-3.5 py-2 font-mono text-xs font-bold text-[#F5B731] transition hover:bg-[#241624]"
                >
                  {copiedId === currentBanner.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      <span className="text-[#10B981]">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {currentBanner.couponCode}
                    </>
                  )}
                </button>
              )}
              {(() => {
                const href = resolveAdHref(currentBanner);
                if (!href) return null;
                return (
                  <AdLink
                    ad={currentBanner}
                    href={href}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F5B731] px-5 py-2 text-xs font-bold text-[#101316] transition hover:brightness-110"
                  >
                    {currentBanner.ctaLabel || "Shop Now"}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </AdLink>
                );
              })()}
            </div>
          </div>

          {banners.length > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-[#472847]/60 pt-3">
              <div className="flex items-center gap-1.5">
                {banners.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-label={`Go to slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={`h-1.5 cursor-pointer rounded-full transition-all ${
                      i === slideIdx % banners.length
                        ? "w-6 bg-[#F5B731]"
                        : "w-2 bg-[#101316]/80 hover:bg-[#C4B8CC]/50"
                    }`}
                  />
                ))}
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() =>
                    setSlideIdx(
                      (i) => (i - 1 + banners.length) % banners.length
                    )
                  }
                  className="cursor-pointer rounded-full border border-[#472847] bg-[#101316]/80 p-1 text-[#C4B8CC] transition hover:border-[#F5B731] hover:text-[#F8F6FA]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() =>
                    setSlideIdx((i) => (i + 1) % banners.length)
                  }
                  className="cursor-pointer rounded-full border border-[#472847] bg-[#101316]/80 p-1 text-[#C4B8CC] transition hover:border-[#F5B731] hover:text-[#F8F6FA]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Flash Countdown Sale Cards */}
      {countdowns.length > 0 && (
        <div
          className={`grid gap-4 ${
            countdowns.length === 1 ? "sm:grid-cols-1" : "sm:grid-cols-2"
          }`}
        >
          {countdowns.map((c) => {
            const parts =
              now !== null && c.endsAt
                ? formatTimeLeftParts(c.endsAt, now)
                : null;
            if (!parts) return null;
            const href = resolveAdHref(c);
            return (
              <div
                key={c.id}
                className="flex flex-col justify-between gap-4 overflow-hidden rounded-2xl border border-[#472847] bg-[#241624] p-5 shadow-[0_10px_28px_rgba(0,0,0,0.35)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#F5B731]">
                    <Clock className="h-3 w-3" />
                    {c.badge || "Flash Sale"}
                  </span>

                  <div className="flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-[#F8F6FA]">
                    {parts.hasDays && (
                      <>
                        <span className="rounded-lg border border-[#472847] bg-[#101316] px-2 py-1">
                          {parts.d}d
                        </span>
                        <span className="text-[#F5B731]">:</span>
                      </>
                    )}
                    <span className="rounded-lg border border-[#472847] bg-[#101316] px-2 py-1">
                      {parts.h}h
                    </span>
                    <span className="text-[#F5B731]">:</span>
                    <span className="rounded-lg border border-[#472847] bg-[#101316] px-2 py-1">
                      {parts.m}m
                    </span>
                    <span className="text-[#F5B731]">:</span>
                    <span className="rounded-lg border border-[#472847] bg-[#101316] px-2 py-1 text-[#F5B731]">
                      {parts.s}s
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {c.image && (
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-[#472847] bg-[#101316]">
                      <AdPicture
                        desktopSrc={c.image}
                        mobileSrc={c.mobileImage}
                        alt={c.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-bold text-[#F8F6FA]">
                      {c.title}
                    </p>
                    {c.subtitle && (
                      <p className="mt-0.5 text-xs text-[#C4B8CC]">
                        {c.subtitle}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {href && (
                    <AdLink
                      ad={c}
                      href={href}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F5B731] px-5 py-2 text-xs font-bold text-[#101316] transition hover:brightness-110"
                    >
                      {c.ctaLabel || "Grab Deal"}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </AdLink>
                  )}
                  {c.couponCode && (
                    <button
                      type="button"
                      onClick={() => copyCoupon(c.id, c.couponCode!)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#472847] bg-[#101316] px-3.5 py-2 font-mono text-[11px] font-bold text-[#F5B731] transition hover:border-[#F5B731]"
                    >
                      {copiedId === c.id ? (
                        <span className="text-[#10B981]">Copied!</span>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          {c.couponCode}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Video / Reel Ads */}
      {videos.length > 0 && (
        <div
          className={`grid gap-4 ${
            videos.length === 1 ? "sm:grid-cols-1" : "sm:grid-cols-2"
          }`}
        >
          {videos.map((v) => (
            <VideoReelCard
              key={v.id}
              ad={v}
              copiedId={copiedId}
              copyCoupon={copyCoupon}
            />
          ))}
        </div>
      )}

      {/* Product Spotlight Cards */}
      {spotlights.length > 0 && (
        <div
          className={`grid gap-4 ${
            spotlights.length === 1 ? "sm:grid-cols-1" : "sm:grid-cols-2"
          }`}
        >
          {spotlights.map((s) => {
            const p = s.targetProductId
              ? spotlightProducts[s.targetProductId]
              : undefined;
            const img = s.image || p?.image || "/images/new-launch.png";
            const name = s.title || p?.name || "Featured Product";
            const price = p?.price || 0;
            const mrp = p?.mrp || 0;
            const discountPct =
              mrp > price && price > 0
                ? Math.round(((mrp - price) / mrp) * 100)
                : 0;
            const href = resolveAdHref(s);

            return (
              <div
                key={s.id}
                className="flex flex-col gap-4 overflow-hidden rounded-2xl border border-[#472847] bg-[#241624] p-4 shadow-[0_10px_28px_rgba(0,0,0,0.35)] sm:flex-row sm:items-center sm:p-5"
              >
                <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-xl border border-[#472847] bg-[#101316] p-2 sm:h-32 sm:w-32">
                  <img
                    src={img}
                    alt={name}
                    loading="lazy"
                    className="h-full w-full object-contain"
                  />
                  {discountPct > 0 && (
                    <span className="absolute left-2 top-2 rounded-full bg-[#10B981] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#101316]">
                      {discountPct}% OFF
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F5B731]">
                      <Sparkles className="h-2.5 w-2.5" />
                      {s.badge || "Spotlight"}
                    </span>
                  </div>

                  <p className="line-clamp-2 text-base font-bold text-[#F8F6FA]">
                    {name}
                  </p>
                  {(s.subtitle || p?.tagline) && (
                    <p className="line-clamp-1 text-xs text-[#C4B8CC]">
                      {s.subtitle || p?.tagline}
                    </p>
                  )}

                  {price > 0 && (
                    <div className="flex items-baseline gap-2 pt-0.5">
                      <span className="text-lg font-extrabold tabular-nums text-[#F8F6FA]">
                        ₹{price.toLocaleString("en-IN")}
                      </span>
                      {mrp > price && (
                        <span className="text-xs tabular-nums text-[#C4B8CC]/70 line-through">
                          ₹{mrp.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {p && p.price > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstInStock = Array.isArray(p.variants)
                            ? p.variants.find((v) => v.stock > 0)?.label
                            : undefined;
                          addItem({
                            id: p.id,
                            name: p.name,
                            price: p.price,
                            variant: firstInStock,
                            category: p.category,
                          });
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F5B731] px-4 py-1.5 text-xs font-bold text-[#101316] transition hover:brightness-110"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Add to Bag
                      </button>
                    )}

                    {href && (
                      <AdLink
                        ad={s}
                        href={href}
                        className="inline-flex items-center gap-1 rounded-full border border-[#472847] bg-[#2E1A2E] px-4 py-1.5 text-xs font-bold text-[#F8F6FA] transition hover:border-[#F5B731]"
                      >
                        {s.ctaLabel || "Buy Now"}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </AdLink>
                    )}

                    {s.couponCode && (
                      <button
                        type="button"
                        onClick={() => copyCoupon(s.id, s.couponCode!)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#472847] bg-[#101316] px-3 py-1.5 font-mono text-[10px] font-bold text-[#F5B731]"
                      >
                        {copiedId === s.id ? (
                          <span className="text-[#10B981]">Copied!</span>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            {s.couponCode}
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

/**
 * Compact horizontal Mid-Page Split Banner rendered between storefront sections.
 */
export const MidPageAdBanner = ({
  className = "",
}: {
  className?: string;
}) => {
  const { mounted, liveAds, copiedId, copyCoupon } = useStorefrontAds();
  const midAds = useMemo(
    () => liveAds.filter((a) => a.format === "MID_SPLIT"),
    [liveAds]
  );

  useEffect(() => {
    if (!mounted || midAds.length === 0) return;
    trackAdViewOncePerSession(midAds[0].id);
  }, [mounted, midAds]);

  if (!mounted || midAds.length === 0) return null;

  const ad = midAds[0];
  const href = resolveAdHref(ad);

  return (
    <section
      className={`mx-auto max-w-6xl px-4 py-3 sm:px-6 ${className}`}
    >
      <div className="flex flex-col overflow-hidden rounded-2xl border border-[#472847] bg-gradient-to-r from-[#241624] via-[#2E1A2E] to-[#241624] shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:flex-row sm:items-center">
        {ad.image && (
          <div className="h-28 w-full shrink-0 overflow-hidden bg-[#101316] sm:h-24 sm:w-44">
            <AdPicture
              desktopSrc={ad.image}
              mobileSrc={ad.mobileImage}
              alt={ad.title}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <div className="flex flex-1 flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <div className="min-w-0 flex-1">
            {ad.badge && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B731]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F5B731]">
                {ad.badge}
              </span>
            )}
            <p className="mt-1 text-sm font-bold text-[#F8F6FA] sm:text-base">
              {ad.title}
            </p>
            {ad.subtitle && (
              <p className="text-xs text-[#C4B8CC]">{ad.subtitle}</p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {ad.couponCode && (
              <button
                type="button"
                onClick={() => copyCoupon(ad.id, ad.couponCode!)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#F5B731]/50 bg-[#101316] px-3 py-1.5 font-mono text-[11px] font-bold text-[#F5B731] transition hover:bg-[#241624]"
              >
                {copiedId === ad.id ? (
                  <>
                    <Check className="h-3 w-3 text-[#10B981]" />
                    <span className="text-[#10B981]">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    {ad.couponCode}
                  </>
                )}
              </button>
            )}
            {href && (
              <AdLink
                ad={ad}
                href={href}
                className="inline-flex items-center gap-1 rounded-full bg-[#F5B731] px-4 py-1.5 text-xs font-bold text-[#101316] transition hover:brightness-110"
              >
                {ad.ctaLabel || "Explore Deals"}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </AdLink>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default PromoBanner;
