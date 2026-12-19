"use client";

import React, { useMemo, useState } from "react";
import { Calendar, Check, Copy, Sparkles } from "lucide-react";

interface FestivalPreset {
  id: string;
  name: string;
  month: number; // 0-indexed
  day: number;
  headline: string;
  couponCode: string;
  discountHint: string;
  caption: string;
}

const FESTIVALS: FestivalPreset[] = [
  {
    id: "new-year",
    name: "New Year",
    month: 0,
    day: 1,
    headline: "NEW YEAR MEGA SALE — Flat 15% Off Storewide!",
    couponCode: "LENKANY27",
    discountHint: "15% OFF on orders above ₹999",
    caption:
      "🎉 Happy New Year from LENKA STORES! Start the year with exclusive deals — use code LENKANY27 for 15% OFF on orders above ₹999. Limited stock, shop now!",
  },
  {
    id: "sankranti",
    name: "Bhogi & Sankranti",
    month: 0,
    day: 14,
    headline: "SANKRANTI DHAMAKA — Festive Deals Live Now!",
    couponCode: "SANKRANTI27",
    discountHint: "12% OFF + Free Gift above ₹1,499",
    caption:
      "🪁 Sankranti Subhakankshalu! Celebrate with special festive offers at LENKA STORES. Apply code SANKRANTI27 for 12% OFF. Fast AP & Telangana dispatch!",
  },
  {
    id: "ugadi",
    name: "Ugadi",
    month: 2,
    day: 19,
    headline: "UGADI SPECIAL — Fresh Arrivals & Festive Savings",
    couponCode: "UGADI27",
    discountHint: "10% OFF on new launch items",
    caption:
      "🌿 Ugadi Subhakankshalu! New beginnings, new favorites at LENKA STORES. Use UGADI27 for 10% OFF on fresh arrivals today!",
  },
  {
    id: "rakhi",
    name: "Raksha Bandhan",
    month: 7,
    day: 28,
    headline: "RAKHI GIFTING — Surprise Deals For Your Siblings",
    couponCode: "RAKHI27",
    discountHint: "₹150 OFF on gift combos above ₹1,299",
    caption:
      "🎁 Celebrate Raksha Bandhan with thoughtful gifts from LENKA STORES! Apply RAKHI27 to get ₹150 OFF on orders above ₹1,299.",
  },
  {
    id: "ganesh",
    name: "Ganesh Chaturthi",
    month: 8,
    day: 14,
    headline: "VINAYAKA CHAVITHI OFFERS — Shop Festive Essentials",
    couponCode: "GANESH27",
    discountHint: "10% OFF sitewide",
    caption:
      "🙏 Vinayaka Chavithi Subhakankshalu! Enjoy festive savings at LENKA STORES with code GANESH27 (10% OFF). Order early for timely delivery!",
  },
  {
    id: "diwali",
    name: "Diwali Ka Dhamaka",
    month: 10,
    day: 8,
    headline: "DIWALI KA DHAMAKA — Biggest Festive Sale of the Year!",
    couponCode: "DHAMAKA27",
    discountHint: "Up to 25% OFF on pre-bookings",
    caption:
      "🪔 Diwali Ka Dhamaka is LIVE at LENKA STORES! Pre-book now and save up to 25% with code DHAMAKA27. Limited slots — reserve today!",
  },
];

function daysUntil(month: number, day: number): number {
  const now = new Date();
  let target = new Date(now.getFullYear(), month, day);
  if (target.getTime() < now.getTime() - 86400000) {
    target = new Date(now.getFullYear() + 1, month, day);
  }
  return Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 86400000));
}

export function FestivalCampaignKit({
  onOpenAds,
  onOpenCoupons,
}: {
  onOpenAds?: () => void;
  onOpenCoupons?: () => void;
}) {
  const sorted = useMemo(
    () =>
      [...FESTIVALS]
        .map((f) => ({ ...f, days: daysUntil(f.month, f.day) }))
        .sort((a, b) => a.days - b.days),
    []
  );

  const [selectedId, setSelectedId] = useState(sorted[0].id);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const active = sorted.find((f) => f.id === selectedId) || sorted[0];

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="space-y-4 rounded-2xl border-[1.5px] border-[#1F2937] bg-white p-5 text-[#111827] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#111827]">
            <Sparkles size={16} className="text-[#2563EB]" />
            1-Click Festival Campaign Kit
          </h2>
          <p className="text-xs text-[#6B7280]">
            Ready banner headline, coupon code &amp; WhatsApp/Instagram caption drafts
          </p>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-[#2563EB]/40 bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#2563EB]">
          <Calendar size={12} />
          Next: {sorted[0].name} ({sorted[0].days}d)
        </span>
      </div>

      {/* Festival Selector Pills */}
      <div className="flex flex-wrap gap-2">
        {sorted.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setSelectedId(f.id)}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              f.id === active.id
                ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                : "border-[#1F2937]/30 bg-[#F9FAFB] text-[#374151] hover:bg-[#F3F4F6]"
            }`}
          >
            {f.name} · {f.days}d
          </button>
        ))}
      </div>

      {/* Campaign Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-[#1F2937]/40 bg-[#F9FAFB] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
              Banner Headline
            </span>
            <button
              type="button"
              onClick={() => copyText("headline", active.headline)}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#2563EB]"
            >
              {copiedKey === "headline" ? <Check size={12} /> : <Copy size={12} />}
              {copiedKey === "headline" ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-1.5 text-sm font-bold text-[#111827]">
            {active.headline}
          </p>
        </div>

        <div className="rounded-xl border border-[#1F2937]/40 bg-[#F9FAFB] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
              Suggested Coupon
            </span>
            <button
              type="button"
              onClick={() => copyText("coupon", active.couponCode)}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#2563EB]"
            >
              {copiedKey === "coupon" ? <Check size={12} /> : <Copy size={12} />}
              {copiedKey === "coupon" ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-1.5 font-mono text-sm font-bold text-[#111827]">
            {active.couponCode}
          </p>
          <p className="text-[11px] text-[#6B7280]">{active.discountHint}</p>
        </div>
      </div>

      <div className="rounded-xl border border-[#1F2937]/40 bg-[#F9FAFB] p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
            WhatsApp / Instagram Caption
          </span>
          <button
            type="button"
            onClick={() => copyText("caption", active.caption)}
            className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#2563EB]"
          >
            {copiedKey === "caption" ? <Check size={12} /> : <Copy size={12} />}
            {copiedKey === "caption" ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#374151]">
          {active.caption}
        </p>
      </div>

      {(onOpenAds || onOpenCoupons) && (
        <div className="flex flex-wrap gap-2 pt-1">
          {onOpenAds && (
            <button
              type="button"
              onClick={onOpenAds}
              className="cursor-pointer rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Open Ads Page
            </button>
          )}
          {onOpenCoupons && (
            <button
              type="button"
              onClick={onOpenCoupons}
              className="cursor-pointer rounded-lg border border-[#1F2937] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
            >
              Open Coupons Page
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default FestivalCampaignKit;
