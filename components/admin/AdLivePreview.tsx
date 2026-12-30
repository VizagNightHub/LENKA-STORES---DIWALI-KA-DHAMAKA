"use client";

import {
  ArrowUpRight,
  Clock,
  Copy,
  Flame,
  Megaphone,
  Monitor,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  AdFormat,
  formatTimeLeftParts,
  getAdFormatMeta,
} from "@/lib/ads";

export interface PreviewProductData {
  id: string;
  name: string;
  price: number;
  mrp: number;
  image?: string;
}

export interface AdLivePreviewProps {
  format: AdFormat;
  title: string;
  subtitle: string;
  badge: string;
  ctaLabel: string;
  couponCode: string;
  href: string | null;
  image: string;
  mobileImage: string;
  videoUrl: string;
  endsAt: string;
  selectedProduct: PreviewProductData | null;
}

export function AdLivePreview({
  format,
  title,
  subtitle,
  badge,
  ctaLabel,
  couponCode,
  href,
  image,
  mobileImage,
  videoUrl,
  endsAt,
  selectedProduct,
}: AdLivePreviewProps) {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    if (format !== "COUNTDOWN") return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [format]);

  const meta = getAdFormatMeta(format);
  const activeImg =
    viewport === "mobile" && mobileImage ? mobileImage : image;
  const displayTitle =
    title.trim() ||
    (format === "SPOTLIGHT" && selectedProduct
      ? selectedProduct.name
      : "Your Campaign Headline");
  const displaySubtitle =
    subtitle.trim() || "Short offer details appear right here on your store.";
  const displayCta = ctaLabel.trim() || meta.defaultCta;
  const displayBadge = badge.trim();
  const displayCoupon = couponCode.trim().toUpperCase();

  const countdownParts =
    format === "COUNTDOWN" && endsAt && nowMs !== null
      ? formatTimeLeftParts(endsAt, nowMs)
      : null;

  return (
    <div className="rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#111111]">
            Live Storefront Preview
          </p>
          <p className="text-[11px] text-[#52525B]">
            {meta.label} • {meta.placement}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#E5E5E7] bg-[#F4F4F5] p-0.5">
          <button
            type="button"
            onClick={() => setViewport("desktop")}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
              viewport === "desktop"
                ? "bg-[#FFFFFF] text-[#111111] shadow-sm"
                : "text-[#52525B] hover:text-[#111111]"
            }`}
          >
            <Monitor className="h-3 w-3" /> Desktop
          </button>
          <button
            type="button"
            onClick={() => setViewport("mobile")}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
              viewport === "mobile"
                ? "bg-[#FFFFFF] text-[#111111] shadow-sm"
                : "text-[#52525B] hover:text-[#111111]"
            }`}
          >
            <Smartphone className="h-3 w-3" /> Mobile
          </button>
        </div>
      </div>

      {/* Authentic dark-plum storefront frame */}
      <div className="flex justify-center rounded-xl border border-[#E5E5E7] bg-[#101316] p-3">
        <div
          className={`w-full transition-all duration-200 ${
            viewport === "mobile" ? "max-w-[330px]" : "max-w-full"
          }`}
        >
          {/* Subtle browser frame indicator */}
          <div className="mb-2.5 flex items-center justify-between px-1 text-[10px] text-[#C4B8CC]/70">
            <span className="font-semibold tracking-wider text-[#F8F6FA]/80">
              LENKA STORES
            </span>
            <span className="tabular-nums">
              {viewport === "mobile" ? "390px" : "1280px"} • Dark Plum
            </span>
          </div>

          {format === "TICKER" && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#472847] bg-[#241624] px-3 py-2 text-[#F8F6FA]">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px]">
                {displayBadge && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B731]/20 px-2 py-0.5 text-[9px] font-bold uppercase text-[#F5B731]">
                    <Sparkles className="h-2.5 w-2.5" />
                    {displayBadge}
                  </span>
                )}
                <span className="truncate font-semibold">{displayTitle}</span>
                {displayCoupon && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B731]/50 bg-[#101316] px-2 py-0.5 font-mono text-[10px] font-bold text-[#F5B731]">
                    <Copy className="h-2.5 w-2.5" />
                    {displayCoupon}
                  </span>
                )}
                {href && (
                  <span className="inline-flex items-center gap-0.5 font-bold text-[#F5B731]">
                    {displayCta}
                    <ArrowUpRight className="h-3 w-3" />
                  </span>
                )}
              </div>
              <X className="h-3.5 w-3.5 shrink-0 text-[#C4B8CC]" />
            </div>
          )}

          {(format === "HERO_BANNER" || format === "BANNER") && (
            <div
              className={`overflow-hidden rounded-2xl border border-[#472847] ${
                format === "HERO_BANNER" ? "bg-[#241624]" : "bg-[#2E1A2E]"
              }`}
            >
              <div
                className={`grid items-center ${
                  viewport === "mobile" ? "grid-cols-1" : "grid-cols-12"
                }`}
              >
                {activeImg ? (
                  <div
                    className={`bg-[#101316] ${
                      viewport === "mobile"
                        ? "h-32 w-full"
                        : "col-span-5 h-36 w-full"
                    }`}
                  >
                    <img
                      src={activeImg}
                      alt={displayTitle}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div
                    className={`flex items-center justify-center bg-[#101316]/60 text-[#F5B731] ${
                      viewport === "mobile"
                        ? "h-20 w-full"
                        : "col-span-3 h-36 w-full"
                    }`}
                  >
                    <Megaphone className="h-7 w-7" />
                  </div>
                )}

                <div
                  className={`space-y-2 p-4 ${
                    viewport === "mobile"
                      ? ""
                      : activeImg
                      ? "col-span-7"
                      : "col-span-9"
                  }`}
                >
                  {displayBadge && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#F5B731]">
                      <Sparkles className="h-2.5 w-2.5" />
                      {displayBadge}
                    </span>
                  )}
                  <p className="text-sm font-bold leading-snug text-[#F8F6FA]">
                    {displayTitle}
                  </p>
                  <p className="line-clamp-2 text-[11px] text-[#C4B8CC]">
                    {displaySubtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {href && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B731] px-3 py-1 text-[10px] font-bold text-[#101316]">
                        {displayCta}
                        <ArrowUpRight className="h-3 w-3" />
                      </span>
                    )}
                    {displayCoupon && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B731]/50 bg-[#101316] px-2.5 py-1 font-mono text-[10px] font-bold text-[#F5B731]">
                        <Copy className="h-2.5 w-2.5" />
                        {displayCoupon}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {format === "COUNTDOWN" && (
            <div className="space-y-3 rounded-2xl border border-[#472847] bg-[#241624] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/15 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#F5B731]">
                  <Clock className="h-2.5 w-2.5" />
                  {displayBadge || "FLASH SALE"}
                </span>
                <div className="flex items-center gap-1 font-mono text-[10px] font-bold tabular-nums text-[#F8F6FA]">
                  <span className="rounded border border-[#472847] bg-[#101316] px-1.5 py-0.5">
                    {countdownParts ? `${countdownParts.h}h` : "23h"}
                  </span>
                  <span className="text-[#F5B731]">:</span>
                  <span className="rounded border border-[#472847] bg-[#101316] px-1.5 py-0.5">
                    {countdownParts ? `${countdownParts.m}m` : "59m"}
                  </span>
                  <span className="text-[#F5B731]">:</span>
                  <span className="rounded border border-[#472847] bg-[#101316] px-1.5 py-0.5 text-[#F5B731]">
                    {countdownParts ? `${countdownParts.s}s` : "42s"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {activeImg && (
                  <img
                    src={activeImg}
                    alt={displayTitle}
                    className="h-14 w-16 shrink-0 rounded-lg border border-[#472847] object-cover"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#F8F6FA]">
                    {displayTitle}
                  </p>
                  <p className="line-clamp-2 text-[11px] text-[#C4B8CC]">
                    {displaySubtitle}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {href && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B731] px-3.5 py-1.5 text-[10px] font-bold text-[#101316]">
                    {displayCta}
                    <ArrowUpRight className="h-3 w-3" />
                  </span>
                )}
                {displayCoupon && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#472847] bg-[#101316] px-2.5 py-1 font-mono text-[10px] font-bold text-[#F5B731]">
                    <Copy className="h-2.5 w-2.5" />
                    {displayCoupon}
                  </span>
                )}
              </div>
            </div>
          )}

          {(format === "POPUP" || format === "EXIT_INTENT") && (
            <div className="mx-auto max-w-[300px] overflow-hidden rounded-2xl border border-[#472847] bg-[#241624] text-center shadow-2xl">
              {activeImg && (
                <div className="relative h-28 w-full overflow-hidden border-b border-[#472847] bg-[#101316]">
                  <img
                    src={activeImg}
                    alt={displayTitle}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border border-[#472847] bg-[#101316]/85 text-[#F8F6FA]">
                    <X className="h-3 w-3" />
                  </span>
                </div>
              )}
              <div className="space-y-2 p-4">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/15 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#F5B731]">
                  {format === "EXIT_INTENT" ? (
                    <Flame className="h-2.5 w-2.5" />
                  ) : (
                    <Sparkles className="h-2.5 w-2.5" />
                  )}
                  {displayBadge ||
                    (format === "EXIT_INTENT"
                      ? "Wait — Before You Go"
                      : "Welcome Offer")}
                </span>
                <p className="text-sm font-bold text-[#F8F6FA]">
                  {displayTitle}
                </p>
                <p className="text-[11px] text-[#C4B8CC]">{displaySubtitle}</p>
                <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                  {displayCoupon && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B731]/50 bg-[#101316] px-2.5 py-1 font-mono text-[10px] font-bold text-[#F5B731]">
                      <Copy className="h-2.5 w-2.5" />
                      {displayCoupon}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B731] px-3.5 py-1 text-[10px] font-bold text-[#101316]">
                    {displayCta}
                  </span>
                </div>
              </div>
            </div>
          )}

          {format === "VIDEO" && (
            <div className="overflow-hidden rounded-2xl border border-[#472847] bg-[#241624]">
              <div className="relative h-36 w-full bg-[#101316]">
                <video
                  src={videoUrl.trim() || "/hero.mp4.mp4"}
                  poster={image || undefined}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="h-full w-full object-cover"
                />
                {displayBadge && (
                  <span className="absolute left-2.5 top-2.5 rounded-full border border-[#F5B731]/40 bg-[#101316]/85 px-2 py-0.5 text-[9px] font-bold uppercase text-[#F5B731]">
                    {displayBadge}
                  </span>
                )}
                <span className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border border-[#472847] bg-[#101316]/85 text-[#F8F6FA]">
                  <VolumeX className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#F8F6FA]">
                    {displayTitle}
                  </p>
                  <p className="truncate text-[10px] text-[#C4B8CC]">
                    {displaySubtitle}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#F5B731] px-3 py-1 text-[10px] font-bold text-[#101316]">
                  {displayCta}
                </span>
              </div>
            </div>
          )}

          {format === "SPOTLIGHT" && (() => {
            const p = selectedProduct;
            const img = image || p?.image || "/images/new-launch.png";
            const price = p?.price || 0;
            const mrp = p?.mrp || 0;
            const disc =
              mrp > price && price > 0
                ? Math.round(((mrp - price) / mrp) * 100)
                : 0;
            return (
              <div
                className={`flex gap-3 rounded-2xl border border-[#472847] bg-[#241624] p-3.5 ${
                  viewport === "mobile" ? "flex-col" : "flex-row items-center"
                }`}
              >
                <div
                  className={`relative shrink-0 overflow-hidden rounded-xl border border-[#472847] bg-[#101316] p-2 ${
                    viewport === "mobile" ? "h-28 w-full" : "h-24 w-24"
                  }`}
                >
                  <img
                    src={img}
                    alt={displayTitle}
                    className="h-full w-full object-contain"
                  />
                  {disc > 0 && (
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-[#10B981] px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-[#101316]">
                      {disc}% OFF
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B731]/15 px-2 py-0.5 text-[9px] font-bold uppercase text-[#F5B731]">
                    <Sparkles className="h-2.5 w-2.5" />
                    {displayBadge || "SPOTLIGHT"}
                  </span>
                  <p className="line-clamp-2 text-sm font-bold text-[#F8F6FA]">
                    {displayTitle}
                  </p>
                  {price > 0 ? (
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-sm font-extrabold tabular-nums text-[#F8F6FA]">
                        ₹{price.toLocaleString("en-IN")}
                      </span>
                      {mrp > price && (
                        <span className="text-[10px] tabular-nums text-[#C4B8CC]/70 line-through">
                          ₹{mrp.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-[10px] text-[#C4B8CC]">
                      Pick a product in Target Picker to pull live price &amp; MRP.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B731] px-3 py-1 text-[10px] font-bold text-[#101316]">
                      <ShoppingBag className="h-2.5 w-2.5" /> Add to Bag
                    </span>
                    <span className="rounded-full border border-[#472847] bg-[#2E1A2E] px-3 py-1 text-[10px] font-bold text-[#F8F6FA]">
                      {displayCta}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          {format === "MID_SPLIT" && (
            <div
              className={`flex overflow-hidden rounded-2xl border border-[#472847] bg-gradient-to-r from-[#241624] via-[#2E1A2E] to-[#241624] ${
                viewport === "mobile" ? "flex-col" : "flex-row items-center"
              }`}
            >
              {activeImg && (
                <div
                  className={`shrink-0 bg-[#101316] ${
                    viewport === "mobile" ? "h-24 w-full" : "h-20 w-28"
                  }`}
                >
                  <img
                    src={activeImg}
                    alt={displayTitle}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="flex flex-1 flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  {displayBadge && (
                    <span className="inline-block rounded-full bg-[#F5B731]/15 px-2 py-0.5 text-[9px] font-bold uppercase text-[#F5B731]">
                      {displayBadge}
                    </span>
                  )}
                  <p className="truncate text-xs font-bold text-[#F8F6FA]">
                    {displayTitle}
                  </p>
                  <p className="truncate text-[10px] text-[#C4B8CC]">
                    {displaySubtitle}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#F5B731] px-3 py-1 text-[10px] font-bold text-[#101316]">
                  {displayCta}
                </span>
              </div>
            </div>
          )}

          {format === "FLOATING_PILL" && (
            <div className="flex h-28 flex-col justify-end rounded-xl border border-dashed border-[#472847]/70 bg-[#101316] p-3">
              <p className="mb-auto text-[10px] text-[#C4B8CC]/60">
                Storefront bottom-left (clears Cart &amp; Chat on right)
              </p>
              <div className="flex max-w-[270px] items-center gap-2 rounded-full border border-[#472847] bg-[#241624] py-1.5 pl-2 pr-1.5 text-[#F8F6FA] shadow-lg">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F5B731]/20 text-[#F5B731]">
                  <Tag className="h-3 w-3" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[10px] font-bold">
                    {displayBadge ? `${displayBadge}: ` : ""}
                    {displayTitle}
                  </p>
                  {displayCoupon && (
                    <p className="font-mono text-[9px] text-[#F5B731]">
                      {displayCoupon}
                    </p>
                  )}
                </div>
                <X className="h-3 w-3 shrink-0 text-[#C4B8CC]" />
              </div>
            </div>
          )}
        </div>
      </div>

      {mobileImage && viewport === "desktop" && (
        <p className="mt-2 text-[11px] text-[#52525B]">
          Mobile banner image uploaded — toggle <strong>Mobile</strong> above to preview it.
        </p>
      )}
    </div>
  );
}
