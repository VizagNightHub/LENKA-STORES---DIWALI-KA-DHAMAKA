import { doc, increment, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

export type AdFormat =
  | "HERO_BANNER"
  | "BANNER"
  | "TICKER"
  | "COUNTDOWN"
  | "POPUP"
  | "EXIT_INTENT"
  | "VIDEO"
  | "SPOTLIGHT"
  | "MID_SPLIT"
  | "FLOATING_PILL";

export type AdTargetMode = "ALL" | "DROPSHIP" | "NORMAL";
export type StoreCatalogMode = "NORMAL" | "DROPSHIP" | "HYBRID";
export type AdTargetType =
  | "NONE"
  | "PRODUCT"
  | "CATEGORY"
  | "STORE_PAGE"
  | "CUSTOM_URL";

export type AdScheduleStatus = "live" | "scheduled" | "paused" | "expired";

export interface LiveAd {
  id: string;
  format?: AdFormat;
  title: string;
  subtitle?: string;
  badge?: string | null;
  ctaLabel?: string | null;
  couponCode?: string | null;
  targetType?: AdTargetType;
  targetProductId?: string | null;
  targetCategorySlug?: string | null;
  href?: string | null;
  image?: string | null;
  mobileImage?: string | null;
  videoUrl?: string | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  endsAt?: string | null;
  priority?: number;
  targetMode?: AdTargetMode;
  active?: boolean;
  views?: number;
  clicks?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdFormatMeta {
  id: AdFormat;
  label: string;
  shortLabel: string;
  placement: string;
  description: string;
  defaultCta: string;
  supportsImage: boolean;
  supportsMobileImage: boolean;
  supportsVideo: boolean;
  supportsCountdown: boolean;
  supportsProduct: boolean;
}

export const AD_FORMATS: AdFormatMeta[] = [
  {
    id: "HERO_BANNER",
    label: "Main Hero Banner",
    shortLabel: "Hero Banner",
    placement: "Top of Home (P2)",
    description: "Full-width top promo directly under the hero title.",
    defaultCta: "Explore Offer",
    supportsImage: true,
    supportsMobileImage: true,
    supportsVideo: false,
    supportsCountdown: false,
    supportsProduct: false,
  },
  {
    id: "BANNER",
    label: "Promo Slider",
    shortLabel: "Promo Slider",
    placement: "Home Carousel",
    description: "Multi-slide carousel ordered by priority.",
    defaultCta: "Shop Now",
    supportsImage: true,
    supportsMobileImage: true,
    supportsVideo: false,
    supportsCountdown: false,
    supportsProduct: false,
  },
  {
    id: "TICKER",
    label: "Sticky Top Offer Bar",
    shortLabel: "Top Ticker",
    placement: "Sticky Top Strip",
    description: "Compact scrolling offer bar with 1-click coupon copy.",
    defaultCta: "View Deal",
    supportsImage: false,
    supportsMobileImage: false,
    supportsVideo: false,
    supportsCountdown: false,
    supportsProduct: false,
  },
  {
    id: "COUNTDOWN",
    label: "Flash Countdown Sale",
    shortLabel: "Countdown",
    placement: "Home Deal Grid",
    description: "Live ticking DD:HH:MM:SS timer that auto-expires.",
    defaultCta: "Grab Deal",
    supportsImage: true,
    supportsMobileImage: true,
    supportsVideo: false,
    supportsCountdown: true,
    supportsProduct: false,
  },
  {
    id: "POPUP",
    label: "Welcome Popup",
    shortLabel: "Welcome Popup",
    placement: "First Visit Modal",
    description: "First-visit offer modal with coupon code (once per session).",
    defaultCta: "Shop Now",
    supportsImage: true,
    supportsMobileImage: true,
    supportsVideo: false,
    supportsCountdown: false,
    supportsProduct: false,
  },
  {
    id: "EXIT_INTENT",
    label: "Exit-Intent Popup",
    shortLabel: "Exit Intent",
    placement: "Desktop Leave Modal",
    description: "Triggers when desktop visitors move to leave (once/session).",
    defaultCta: "Claim Offer",
    supportsImage: true,
    supportsMobileImage: true,
    supportsVideo: false,
    supportsCountdown: false,
    supportsProduct: false,
  },
  {
    id: "VIDEO",
    label: "Video / Reel Ad",
    shortLabel: "Video / Reel",
    placement: "Home Media Row",
    description: "Muted autoplay looping reel with sound toggle + CTA.",
    defaultCta: "Watch & Shop",
    supportsImage: true,
    supportsMobileImage: false,
    supportsVideo: true,
    supportsCountdown: false,
    supportsProduct: false,
  },
  {
    id: "SPOTLIGHT",
    label: "Product Spotlight",
    shortLabel: "Spotlight",
    placement: "Featured Card",
    description: "Pulls real product photo, price, MRP, discount & CTA.",
    defaultCta: "Buy Now",
    supportsImage: true,
    supportsMobileImage: false,
    supportsVideo: false,
    supportsCountdown: false,
    supportsProduct: true,
  },
  {
    id: "MID_SPLIT",
    label: "Mid-Page Split Banner",
    shortLabel: "Mid-Page Split",
    placement: "Between Sections",
    description: "Compact horizontal offer banner between storefront sections.",
    defaultCta: "Explore Deals",
    supportsImage: true,
    supportsMobileImage: true,
    supportsVideo: false,
    supportsCountdown: false,
    supportsProduct: false,
  },
  {
    id: "FLOATING_PILL",
    label: "Floating Promo Pill",
    shortLabel: "Floating Pill",
    placement: "Bottom-Left Chip",
    description: "Subtle bottom-left deal pill (hidden on checkout & chat).",
    defaultCta: "Claim",
    supportsImage: false,
    supportsMobileImage: false,
    supportsVideo: false,
    supportsCountdown: false,
    supportsProduct: false,
  },
];

export const AD_FORMAT_MAP: Record<AdFormat, AdFormatMeta> = AD_FORMATS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AdFormat, AdFormatMeta>
);

export function getAdFormatMeta(format?: string | null): AdFormatMeta {
  if (format && format in AD_FORMAT_MAP) {
    return AD_FORMAT_MAP[format as AdFormat];
  }
  return AD_FORMAT_MAP.BANNER;
}

export interface AdQuickTemplate {
  id: string;
  label: string;
  format: AdFormat;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  couponCode: string;
  priority: number;
  hoursFromNow?: number;
}

export const QUICK_TEMPLATES: AdQuickTemplate[] = [
  {
    id: "new-year",
    label: "New Year Launch",
    format: "HERO_BANNER",
    badge: "NEW YEAR DROP",
    title: "New Year Mega Launch — Up to 30% Off",
    subtitle: "Fresh drops live across our store. Limited stock ready to dispatch.",
    ctaLabel: "Shop New Drops",
    couponCode: "LENKANY27",
    priority: 100,
  },
  {
    id: "flash-deal",
    label: "Flash Deal",
    format: "COUNTDOWN",
    badge: "FLASH SALE",
    title: "Lightning Deals — Ends Tonight",
    subtitle: "Extra savings on curated picks before the timer hits zero.",
    ctaLabel: "Grab Flash Deal",
    couponCode: "FLASH15",
    priority: 95,
    hoursFromNow: 24,
  },
  {
    id: "free-shipping",
    label: "Free Shipping",
    format: "TICKER",
    badge: "FREE SHIPPING",
    title: "Free Express Delivery on orders above ₹999",
    subtitle: "Fast dispatch across AP, Telangana & India",
    ctaLabel: "Start Shopping",
    couponCode: "FREESHIP",
    priority: 90,
  },
  {
    id: "weekend-offer",
    label: "Weekend Offer",
    format: "MID_SPLIT",
    badge: "WEEKEND SPECIAL",
    title: "Flat ₹200 Off This Weekend Only",
    subtitle: "Apply code at checkout on orders above ₹1,499.",
    ctaLabel: "Claim ₹200 Off",
    couponCode: "WEEKEND200",
    priority: 80,
  },
];

export const EXCLUDED_AD_PREFIXES = ["/checkout", "/lenka-ops-d27"];

export function isExcludedAdRoute(pathname?: string | null): boolean {
  if (!pathname) return false;
  return EXCLUDED_AD_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function getTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const t = new Date(value).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof value === "object") {
    const obj = value as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === "function") return obj.toMillis();
    if (typeof obj.seconds === "number") return obj.seconds * 1000;
  }
  return 0;
}

export function getAdScheduleStatus(
  ad: Pick<LiveAd, "active" | "startsAt" | "expiresAt" | "endsAt" | "format">,
  nowMs: number
): AdScheduleStatus {
  if (ad.active === false) return "paused";

  if (ad.expiresAt) {
    const expMs = new Date(ad.expiresAt).getTime();
    if (!Number.isNaN(expMs) && expMs <= nowMs) return "expired";
  }

  if (ad.format === "COUNTDOWN" && ad.endsAt) {
    const endMs = new Date(ad.endsAt).getTime();
    if (!Number.isNaN(endMs) && endMs <= nowMs) return "expired";
  }

  if (ad.startsAt) {
    const startMs = new Date(ad.startsAt).getTime();
    if (!Number.isNaN(startMs) && startMs > nowMs) return "scheduled";
  }

  return "live";
}

export function isAdVisibleForMode(
  ad: Pick<LiveAd, "targetMode">,
  catalogMode: StoreCatalogMode
): boolean {
  const mode = String(ad.targetMode || "ALL").toUpperCase();
  if (mode === "ALL" || !mode) return true;
  if (catalogMode === "HYBRID") return true;
  return mode === catalogMode;
}

export function sortAdsByPriority(ads: LiveAd[]): LiveAd[] {
  return [...ads].sort((a, b) => {
    const pa = Number.isFinite(Number(a.priority)) ? Number(a.priority) : 0;
    const pb = Number.isFinite(Number(b.priority)) ? Number(b.priority) : 0;
    if (pb !== pa) return pb - pa;
    return getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt);
  });
}

export function sanitizeHref(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return null;
}

export function resolveAdHref(ad: LiveAd): string | null {
  if (ad.targetType === "NONE") return null;
  if (ad.targetType === "PRODUCT" && ad.targetProductId) {
    return `/product/${ad.targetProductId}`;
  }
  if (ad.targetType === "CATEGORY" && ad.targetCategorySlug) {
    const slug = ad.targetCategorySlug.replace(/^\//, "");
    return `/shop?cat=${encodeURIComponent(slug)}`;
  }
  return sanitizeHref(ad.href);
}

export function isExternalHref(href: string): boolean {
  return href.startsWith("https://") || href.startsWith("http://");
}

export function calcCtr(views?: number, clicks?: number): string {
  const v = Math.max(0, Number(views || 0));
  const c = Math.max(0, Number(clicks || 0));
  if (v === 0) return "0.0%";
  return `${((c / v) * 100).toFixed(1)}%`;
}

export interface CountdownParts {
  d: string;
  h: string;
  m: string;
  s: string;
  hasDays: boolean;
  text: string;
}

export function formatTimeLeftParts(
  endsAt: string,
  nowMs: number
): CountdownParts | null {
  const diff = new Date(endsAt).getTime() - nowMs;
  if (Number.isNaN(diff) || diff <= 0) return null;
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  const dStr = String(d).padStart(2, "0");
  const hStr = String(h).padStart(2, "0");
  const mStr = String(m).padStart(2, "0");
  const sStr = String(s).padStart(2, "0");
  return {
    d: dStr,
    h: hStr,
    m: mStr,
    s: sStr,
    hasDays: d > 0,
    text: `${d > 0 ? `${d}d ` : ""}${hStr}h : ${mStr}m : ${sStr}s`,
  };
}

export function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatShortSchedule(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

// Reuses the project's existing Cloudinary unsigned preset (same as CatalogManager / DropshippingHub)
const CLOUDINARY_CLOUD_NAME = "vn9omrij";
const CLOUDINARY_UPLOAD_PRESET = "lenka_3d_models";

export function compressAdImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1200;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas error"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = () => reject(new Error("Could not read image."));
      img.src = String(reader.result || "");
    };
    reader.onerror = () => reject(new Error("File read failed."));
    reader.readAsDataURL(file);
  });
}

export async function uploadAdImage(file: File): Promise<{
  url: string;
  via: "cloudinary" | "inline";
}> {
  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
      { method: "POST", body: formData }
    );
    const data = (await res.json()) as {
      secure_url?: string;
      error?: { message?: string };
    };
    if (res.ok && data.secure_url) {
      return { url: data.secure_url, via: "cloudinary" };
    }
  } catch {
    // Fall back to compressed inline image below
  }
  const inline = await compressAdImage(file);
  return { url: inline, via: "inline" };
}

export async function uploadAdVideo(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`,
    { method: "POST", body: formData }
  );
  const data = (await res.json()) as {
    secure_url?: string;
    error?: { message?: string };
  };
  if (res.ok && data.secure_url) {
    return data.secure_url;
  }
  throw new Error(data.error?.message || "Video upload failed. Try pasting a direct .mp4 URL.");
}

export const ADS_SESSION_CACHE_KEY = "lenka_home_ads";

export function invalidateAdsCache() {
  try {
    sessionStorage.removeItem(ADS_SESSION_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const memoryViewedAds = new Set<string>();

export function trackAdViewOncePerSession(adId?: string | null) {
  if (!adId || typeof window === "undefined") return;
  if (memoryViewedAds.has(adId)) return;

  const key = `lenka_ad_viewed_${adId}`;
  try {
    if (sessionStorage.getItem(key)) {
      memoryViewedAds.add(adId);
      return;
    }
    sessionStorage.setItem(key, "1");
  } catch {
    // Ignore storage quota errors
  }
  memoryViewedAds.add(adId);

  try {
    void updateDoc(doc(db, "ads", adId), { views: increment(1) }).catch(() => {
      // Never break storefront UX if metrics write is blocked
    });
  } catch {
    // Ignore
  }
}

export function trackAdClick(adId?: string | null) {
  if (!adId || typeof window === "undefined") return;
  try {
    void updateDoc(doc(db, "ads", adId), { clicks: increment(1) }).catch(() => {
      // Never block navigation
    });
  } catch {
    // Ignore
  }
}
