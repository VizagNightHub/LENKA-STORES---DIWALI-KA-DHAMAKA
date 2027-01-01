"use client";

import { NewtonsCradleLoader } from "@/components/ui/NewtonsCradleLoader";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
} from "firebase/firestore";
import {
  ArrowLeft,
  Box,
  Check,
  CheckCircle2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
  Zap,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { ProductReviewsModal } from "@/components/product/ProductReviewsModal";
import { ProductViewer3D } from "@/components/product/ProductViewer3D";
import { recordRecentlyViewed } from "@/components/product/RecentlyViewedStrip";
import { ShareProductButton } from "@/components/product/ShareProductButton";
import { FavoriteButton } from "@/components/ui/FavoriteButton";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { db } from "@/lib/firebase";
import {
  FIREWORKS_BOOKING_ENABLED,
  FIREWORKS_UNAVAILABLE_MESSAGE,
  FIREWORKS_UNAVAILABLE_TITLE,
  isFireworksProduct,
} from "@/lib/storeGuards";

const ModelViewer = dynamic(() => import("@/components/ui/ModelViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-xs text-[#C4B8CC]">
      Loading 3D Model...
    </div>
  ),
});

interface VariantOption {
  label: string;
  stock: number;
  price?: number;
  mrp?: number;
  color?: string;
  size?: string;
  image?: string;
}

interface ProductDetail {
  id: string;
  name: string;
  tagline?: string;
  description?: string;
  category: string;
  subcategory?: string;
  price: number;
  salePrice?: number;
  mrp?: number;
  comparePrice?: number;
  badge?: string;
  images?: string[];
  model3dUrl?: string;
  items?: string[];
  highlights?: string[];
  inTheBox?: string;
  variants?: VariantOption[];
}

interface ReviewItem {
  id: string;
  authorName?: string;
  userName?: string;
  rating: number;
  comment?: string;
  variantLabel?: string | null;
  verified?: boolean;
  photos?: string[];
  createdAt?: { seconds?: number; toMillis?: () => number } | number | null;
}

function getReviewTimestampMs(createdAt: ReviewItem["createdAt"]): number {
  if (!createdAt) return 0;
  if (typeof createdAt === "number") return createdAt;
  if (typeof createdAt.toMillis === "function") return createdAt.toMillis();
  if (typeof createdAt.seconds === "number") return createdAt.seconds * 1000;
  return 0;
}

function formatRelativeDate(createdAt: ReviewItem["createdAt"]): string {
  const ms = getReviewTimestampMs(createdAt);
  if (!ms) return "Recently";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return "1 day ago";
  if (diffDays < 30) return `${diffDays} days ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths === 1) return "1 month ago";
  if (diffMonths < 12) return `${diffMonths} months ago`;
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const getVariantColor = (v: VariantOption): string => (v.color || "").trim();

const getVariantSize = (v: VariantOption): string => {
  if (v.size && v.size.trim()) return v.size.trim();
  const raw = (v.label || "").trim();
  const color = getVariantColor(v);
  if (color && raw.includes("/")) {
    const parts = raw
      .split("/")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      if (parts[0].toLowerCase() === color.toLowerCase()) {
        return parts.slice(1).join(" / ");
      }
      if (parts[parts.length - 1].toLowerCase() === color.toLowerCase()) {
        return parts.slice(0, -1).join(" / ");
      }
    }
  }
  return raw;
};

const formatCartVariantLabel = (v: VariantOption): string => {
  const color = getVariantColor(v);
  const size = getVariantSize(v);
  if (color && size) {
    if (v.label && v.label.toLowerCase().includes(color.toLowerCase())) {
      return v.label.trim();
    }
    return `${color} · ${size}`;
  }
  return (v.label || size || color).trim();
};

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const productId = String(params?.id || "");
  const { addItem } = useCart();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [reviewsModalMode, setReviewsModalMode] = useState<
    "browse" | "write" | null
  >(null);
  const [show3DModal, setShow3DModal] = useState(false);

  const loadReviews = async (pid: string) => {
    try {
      const rq = query(
        collection(db, "products", pid, "reviews"),
        orderBy("createdAt", "desc")
      );
      const rsnap = await getDocs(rq);
      setReviews(
        rsnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ReviewItem, "id">),
        }))
      );
    } catch {
      // Ignore if no reviews yet
    }
  };

  useEffect(() => {
    if (!productId) {
      setLoading(false);
      return;
    }

    let active = true;
    const fetchProduct = async () => {
      try {
        const snap = await getDoc(doc(db, "products", productId));
        if (!snap.exists()) {
          if (active) setLoading(false);
          return;
        }
        const data = {
          id: snap.id,
          ...(snap.data() as Omit<ProductDetail, "id">),
        };
        if (active) {
          setProduct(data);
          if (Array.isArray(data.variants) && data.variants.length > 0) {
            const firstAvailable =
              data.variants.find((v) => v.stock > 0) || data.variants[0];
            if (firstAvailable) {
              setSelectedColor(getVariantColor(firstAvailable));
              setSelectedSize(getVariantSize(firstAvailable));
            }
          }
          recordRecentlyViewed({
            id: data.id,
            name: data.name,
            price: Number(data.salePrice ?? data.price ?? 0),
            category: data.category,
            image: data.images?.[0],
          });
          setLoading(false);
        }
        loadReviews(productId);
      } catch {
        if (active) setLoading(false);
      }
    };

    fetchProduct();
    return () => {
      active = false;
    };
  }, [productId]);

  const reviewStats = useMemo(() => {
    const total = reviews.length;
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;
    const allPhotos: string[] = [];

    for (const r of reviews) {
      const st = Math.min(5, Math.max(1, Math.round(Number(r.rating || 5))));
      counts[st] += 1;
      sum += st;
      if (Array.isArray(r.photos)) {
        for (const p of r.photos) {
          if (p) allPhotos.push(p);
        }
      }
    }

    const avg = total > 0 ? (sum / total).toFixed(1) : null;
    return { total, counts, avg, allPhotos };
  }, [reviews]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#101316]">
        <NewtonsCradleLoader label="Loading product..." />
      </main>
    );
  }

  if (!product) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#101316] px-4 text-center text-[#F8F6FA]">
        <h1 className="text-2xl font-bold">Product not found</h1>
        <p className="mt-2 text-sm text-[#C4B8CC]">
          This item may have been removed or is no longer available.
        </p>
        <Link
          href="/"
          className="mt-5 rounded-full border border-[#472847] bg-[#2B0B3D] px-6 py-2.5 text-sm font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
        >
          Back to Store
        </Link>
      </main>
    );
  }

  const variants = Array.isArray(product.variants) ? product.variants : [];

  // Unique colours preserving insertion order (case-insensitive dedupe)
  const uniqueColors: string[] = [];
  const seenColorKeys = new Set<string>();
  for (const v of variants) {
    const col = getVariantColor(v);
    if (!col) continue;
    const key = col.toLowerCase();
    if (!seenColorKeys.has(key)) {
      seenColorKeys.add(key);
      uniqueColors.push(col);
    }
  }
  const hasColors = uniqueColors.length > 0;

  const effectiveColor =
    hasColors &&
    selectedColor &&
    seenColorKeys.has(selectedColor.toLowerCase())
      ? selectedColor
      : hasColors
      ? uniqueColors[0]
      : "";

  const displayedVariants = hasColors
    ? variants.filter(
        (v) => getVariantColor(v).toLowerCase() === effectiveColor.toLowerCase()
      )
    : variants;

  // Dedupe size pills within the selected colour
  const displayedSizeVariants: VariantOption[] = [];
  const seenSizeKeys = new Set<string>();
  for (const v of displayedVariants) {
    const sKey = getVariantSize(v).toLowerCase();
    if (!seenSizeKeys.has(sKey)) {
      seenSizeKeys.add(sKey);
      displayedSizeVariants.push(v);
    }
  }

  const activeVariant =
    displayedVariants.find(
      (v) => getVariantSize(v).toLowerCase() === selectedSize.toLowerCase()
    ) ||
    displayedVariants.find((v) => v.stock > 0) ||
    displayedVariants[0] ||
    null;

  const activeSizeDisplay = activeVariant ? getVariantSize(activeVariant) : "";
  const activeColorSample = hasColors
    ? displayedVariants.find((v) => Boolean(v.image && v.image.trim())) ||
      displayedVariants[0] ||
      null
    : null;

  const isOutOfStock =
    variants.length > 0 &&
    (activeVariant
      ? activeVariant.stock <= 0
      : displayedVariants.every((v) => v.stock <= 0));

  const basePrice = Number(product.salePrice ?? product.price ?? 0);
  const baseMrp = Number(product.comparePrice ?? product.mrp ?? 0);

  // Live variant price & MRP override when set in Admin
  const price =
    activeVariant && Number(activeVariant.price) > 0
      ? Number(activeVariant.price)
      : basePrice;
  const mrp =
    activeVariant && Number(activeVariant.mrp) > 0
      ? Number(activeVariant.mrp)
      : baseMrp;
  const discountPct =
    mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

  // Automatically show the selected variant's image (or colour's image) first in the gallery
  const preferredImage =
    activeVariant?.image?.trim() || activeColorSample?.image?.trim() || "";
  const baseImages =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : ["/images/new-launch.png"];
  const galleryImages = preferredImage
    ? [preferredImage, ...baseImages.filter((img) => img !== preferredImage)]
    : baseImages;

  const avgRating = reviewStats.avg;
  const topReviews = reviews.slice(0, 3);
  const previewPhotos = reviewStats.allPhotos.slice(0, 4);
  const extraPhotoCount = Math.max(0, reviewStats.allPhotos.length - 4);

  const handleSelectColor = (color: string) => {
    setSelectedColor(color);
    const matching = variants.filter(
      (v) => getVariantColor(v).toLowerCase() === color.toLowerCase()
    );
    const sameSize = selectedSize
      ? matching.find(
          (v) => getVariantSize(v).toLowerCase() === selectedSize.toLowerCase()
        )
      : undefined;
    const next = sameSize || matching.find((v) => v.stock > 0) || matching[0];
    if (next) {
      setSelectedSize(getVariantSize(next));
    }
  };

  const handleSelectSize = (v: VariantOption) => {
    setSelectedSize(getVariantSize(v));
  };

  const isFireworksBlocked =
    !FIREWORKS_BOOKING_ENABLED && isFireworksProduct(product);

  const handleAdd = (goToCheckout = false) => {
    if (isFireworksBlocked) return;
    const finalLabel = activeVariant
      ? formatCartVariantLabel(activeVariant)
      : selectedSize || undefined;

    addItem({
      id: product.id,
      name: product.name,
      price,
      variant: finalLabel,
      category: product.category,
    });
    if (goToCheckout) {
      router.push("/checkout");
    }
  };

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-[#101316] pb-32 text-[#F8F6FA] md:pb-12">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        {/* Top Navigation */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <LenkaLogo compact />
            <Link
              href={`/shop?cat=${product.category}`}
              className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-[#C4B8CC] hover:text-[#F8F6FA] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="truncate">
                Back to {product.category.replace(/-/g, " ")}
              </span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <FavoriteButton productId={product.id} />
            <ShareProductButton
              productId={product.id}
              productName={product.name}
              price={price}
              categoryPath={`/product/${product.id}`}
            />
          </div>
        </div>

        {/* Main 2-Column Product Layout (Strict min-w-0 overflow-hidden prevents mobile breakout) */}
        <div className="grid w-full min-w-0 gap-6 overflow-hidden rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-4 shadow-[0_12px_32px_rgba(43,11,61,0.3)] sm:gap-8 sm:p-8 lg:grid-cols-12">
          {/* Left: Interactive Gallery */}
          <div className="w-full min-w-0 lg:col-span-5">
            <div className="relative w-full overflow-hidden rounded-2xl border border-[#472847] bg-[#101316]">
              <ProductViewer3D
                key={preferredImage || "default"}
                images={galleryImages}
                alt={product.name}
              />
              {product.badge && (
                <span className="absolute left-3 top-3 rounded-full border border-[#472847] bg-[#2B0B3D] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#F8F6FA]">
                  {product.badge}
                </span>
              )}
              {product.model3dUrl && (
                <button
                  type="button"
                  onClick={() => setShow3DModal(true)}
                  className="btn-shimmer absolute bottom-3 right-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#C4B8CC]/70 bg-[#2B0B3D]/95 px-3.5 py-1.5 text-xs font-bold text-[#F8F6FA] shadow-[0_6px_20px_rgba(0,0,0,0.6)] backdrop-blur-md transition hover:bg-[#3B1254]"
                >
                  <Box className="h-3.5 w-3.5" />
                  3D View (360°)
                </button>
              )}
            </div>
          </div>

          {/* Right: Details, Colour/Size Matrix Selector, Buy Actions */}
          <div className="flex w-full min-w-0 flex-col justify-between lg:col-span-7">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#472847] bg-[#101316] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#C4B8CC]">
                  {product.category.replace(/-/g, " ")}
                  {product.subcategory
                    ? ` · ${product.subcategory.replace(/-/g, " ")}`
                    : ""}
                </span>
                {avgRating && (
                  <button
                    type="button"
                    onClick={() => setReviewsModalMode("browse")}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#472847] bg-[#101316] px-2.5 py-1 text-xs font-bold tabular-nums text-[#F8F6FA]"
                  >
                    <Star className="h-3.5 w-3.5 fill-[#F5B731] text-[#F5B731]" />
                    {avgRating} ({reviews.length})
                  </button>
                )}
              </div>

              <h1 className="mt-3 break-words text-2xl font-bold tracking-tight text-[#F8F6FA] sm:text-3xl">
                {product.name}
              </h1>

              {(product.tagline || product.description) && (
                <p className="mt-2 break-words text-sm leading-relaxed text-[#C4B8CC]">
                  {product.description || product.tagline}
                </p>
              )}

              {/* Live Price Display (Updates instantly when Colour or Size changes) */}
              <div className="mt-4 flex flex-wrap items-baseline gap-3 border-y border-[#472847] py-4">
                <span className="text-3xl font-bold tabular-nums text-[#F8F6FA]">
                  ₹{price.toLocaleString("en-IN")}
                </span>
                {mrp > price && (
                  <span className="text-sm tabular-nums text-[#C4B8CC]/55 line-through">
                    ₹{mrp.toLocaleString("en-IN")}
                  </span>
                )}
                {discountPct > 0 && (
                  <span className="rounded-full border border-[#472847] bg-[#2B0B3D] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#10B981]">
                    Save {discountPct}%
                  </span>
                )}
                {activeVariant && (
                  <span className="text-xs font-medium text-[#C4B8CC]">
                    {hasColors && effectiveColor ? `${effectiveColor} · ` : ""}
                    <strong className="text-[#F8F6FA]">
                      {activeSizeDisplay}
                    </strong>
                  </span>
                )}
              </div>

              {/* Row 1: Colour Selector */}
              {hasColors && (
                <div className="mt-5">
                  <p className="mb-2.5 text-xs font-semibold text-[#C4B8CC]">
                    Color:{" "}
                    <span className="font-bold text-[#F8F6FA]">
                      {effectiveColor}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {uniqueColors.map((col) => {
                      const matchingForColor = variants.filter(
                        (v) =>
                          getVariantColor(v).toLowerCase() === col.toLowerCase()
                      );
                      const sample =
                        matchingForColor.find((v) =>
                          Boolean(v.image && v.image.trim())
                        ) || matchingForColor[0];
                      const colorAllOut = matchingForColor.every(
                        (v) => v.stock <= 0
                      );
                      const isSel =
                        effectiveColor.toLowerCase() === col.toLowerCase();

                      return (
                        <button
                          key={col}
                          type="button"
                          onClick={() => handleSelectColor(col)}
                          className={`inline-flex cursor-pointer items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-xs font-bold transition ${
                            isSel
                              ? "border-[#E9D5FF] bg-[#6B21A8] text-white shadow-[0_0_16px_rgba(168,85,247,0.35)]"
                              : "border-[#472847] bg-[#101316] text-[#F8F6FA] hover:border-[#C4B8CC]"
                          } ${colorAllOut ? "opacity-55" : ""}`}
                        >
                          {sample?.image && (
                            <img
                              src={sample.image}
                              alt={col}
                              className="h-6 w-6 rounded-full border border-white/25 bg-white/5 object-cover"
                            />
                          )}
                          <span>{col}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Row 2: Size / Option Selector */}
              {displayedSizeVariants.length > 0 && (
                <div className="mt-5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#C4B8CC]">
                      Size:{" "}
                      <span className="font-bold text-[#F8F6FA]">
                        {activeSizeDisplay}
                      </span>
                    </p>
                    {activeVariant && (
                      <span
                        className={`text-[11px] font-semibold ${
                          activeVariant.stock <= 0
                            ? "text-rose-400"
                            : activeVariant.stock <= 3
                            ? "text-amber-400"
                            : "text-emerald-400"
                        }`}
                      >
                        {activeVariant.stock <= 0
                          ? "Out of stock"
                          : activeVariant.stock <= 3
                          ? `Only ${activeVariant.stock} left!`
                          : `${activeVariant.stock} in stock`}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {displayedSizeVariants.map((v) => {
                      const sizeLabel = getVariantSize(v);
                      const out = v.stock <= 0;
                      const selected =
                        activeSizeDisplay.toLowerCase() ===
                        sizeLabel.toLowerCase();

                      return (
                        <button
                          key={`${effectiveColor}-${sizeLabel}`}
                          type="button"
                          disabled={out}
                          onClick={() => handleSelectSize(v)}
                          className={`min-w-[52px] rounded-full border-2 px-4 py-2 text-center text-xs font-bold transition ${
                            out
                              ? "cursor-not-allowed border-[#472847]/40 bg-[#101316]/50 text-[#C4B8CC]/40 line-through"
                              : selected
                              ? "cursor-pointer border-[#E9D5FF] bg-[#6B21A8] text-white shadow-[0_0_16px_rgba(168,85,247,0.35)]"
                              : "cursor-pointer border-[#472847] bg-[#101316] text-[#F8F6FA] hover:border-[#C4B8CC]"
                          }`}
                        >
                          {sizeLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Highlights */}
              {Array.isArray(product.highlights) &&
                product.highlights.length > 0 && (
                  <div className="mt-5 w-full min-w-0 overflow-hidden rounded-2xl border border-[#472847] bg-[#101316] p-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#C4B8CC]">
                      Highlights
                    </p>
                    <ul className="grid grid-cols-1 gap-2 text-xs text-[#C4B8CC] sm:grid-cols-2">
                      {product.highlights.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex min-w-0 items-start gap-1.5"
                        >
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span className="min-w-0 break-words">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              {Array.isArray(product.items) && product.items.length > 0 && (
                <div className="mt-4 w-full min-w-0 overflow-hidden rounded-2xl border border-[#472847] bg-[#101316] p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#C4B8CC]">
                    What&apos;s Included
                  </p>
                  <ul className="grid grid-cols-1 gap-2 text-xs text-[#C4B8CC] sm:grid-cols-2">
                    {product.items.map((item, idx) => (
                      <li
                        key={idx}
                        className="flex min-w-0 items-start gap-1.5"
                      >
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="min-w-0 break-words">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Action Buttons & Trust Strip */}
            <div className="mt-6 w-full min-w-0 space-y-4">
              {isFireworksBlocked && (
                <div className="rounded-2xl border border-amber-400/50 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
                  <p className="font-bold uppercase tracking-wider text-amber-300">
                    {FIREWORKS_UNAVAILABLE_TITLE}
                  </p>
                  <p className="mt-1">{FIREWORKS_UNAVAILABLE_MESSAGE}</p>
                </div>
              )}

              <div className="flex w-full flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={isOutOfStock || isFireworksBlocked}
                  onClick={() => handleAdd(false)}
                  className="btn-shimmer inline-flex w-full flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-[#472847] bg-[#101316] px-4 py-3 text-sm font-bold text-[#F8F6FA] transition hover:border-[#C4B8CC] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ShoppingBag className="h-4 w-4 shrink-0" />
                  <span className="truncate tabular-nums">
                    {isFireworksBlocked
                      ? "Unavailable"
                      : isOutOfStock
                        ? "Out of Stock"
                        : `Add to Cart · ₹${price.toLocaleString("en-IN")}`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isOutOfStock || isFireworksBlocked}
                  onClick={() => handleAdd(true)}
                  className="btn-shimmer inline-flex w-full flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] px-4 py-3 text-sm font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Zap className="h-4 w-4 shrink-0" />
                  <span>
                    {isFireworksBlocked ? "Booking Disabled" : "Buy Now"}
                  </span>
                </button>
              </div>

              <div className="grid w-full grid-cols-1 gap-2 rounded-2xl border border-[#472847] bg-[#101316] p-3 text-[11px] font-semibold text-[#C4B8CC] sm:grid-cols-2">
                <span className="flex min-w-0 items-center gap-2">
                  <Truck className="h-4 w-4 shrink-0 text-[#F8F6FA]" />
                  <span className="min-w-0 break-words">
                    {product.category === "diwali-ka-dhamaka"
                      ? "AP & Telangana Priority Delivery"
                      : "Fast Pan-India Delivery"}
                  </span>
                </span>
                <span className="flex min-w-0 items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="min-w-0 break-words">
                    Verified UPI Prepaid Checkout
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Classic + Modern Customer Reviews Section (Top 3 Preview + View All Modal) */}
        <section className="mt-8 w-full overflow-hidden rounded-3xl border border-[#472847] bg-[#241624] p-5 text-[#F8F6FA] shadow-sm sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-medium tracking-tight text-[#F8F6FA] sm:text-2xl">
                Customer Reviews
              </h2>
              <p className="mt-0.5 text-xs text-[#C4B8CC]">
                Verified feedback from LENKA STORES shoppers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewsModalMode("write")}
              className="shrink-0 cursor-pointer rounded-lg border border-[#472847] bg-transparent px-4 py-2 text-xs font-medium text-[#F8F6FA] transition hover:border-[#C4B8CC]/60 hover:bg-[#3B1254]/40"
            >
              Write a Review
            </button>
          </div>

          {/* Rating Summary */}
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
            <div className="flex flex-col items-start">
              <div className="text-5xl font-light leading-none tracking-tight text-[#F8F6FA]">
                {reviewStats.avg ?? "—"}
              </div>
              <div className="mt-2.5 flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((st) => {
                  const filled =
                    reviewStats.avg !== null &&
                    st <= Math.round(Number(reviewStats.avg));
                  return (
                    <Star
                      key={st}
                      className={`h-4 w-4 ${
                        filled
                          ? "fill-[#F5B731] text-[#F5B731]"
                          : "text-[#472847]"
                      }`}
                    />
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-[#C4B8CC]">
                {reviewStats.total === 0
                  ? "No reviews yet"
                  : `Based on ${reviewStats.total} ${
                      reviewStats.total === 1 ? "review" : "reviews"
                    }`}
              </p>
            </div>

            <div className="space-y-2">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = reviewStats.counts[star] || 0;
                const pct =
                  reviewStats.total > 0
                    ? Math.round((count / reviewStats.total) * 100)
                    : 0;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewsModalMode("browse")}
                    className="group flex w-full cursor-pointer items-center gap-3 text-xs opacity-90 transition hover:opacity-100"
                  >
                    <span className="flex w-7 shrink-0 items-center justify-end gap-0.5 text-[#C4B8CC] group-hover:text-[#F8F6FA]">
                      {star}
                      <Star className="h-3 w-3 fill-[#C4B8CC] text-[#C4B8CC]" />
                    </span>
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#472847]/70">
                      <div
                        className="h-full rounded-full bg-[#F5B731] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-9 shrink-0 text-right tabular-nums text-[#C4B8CC]">
                      {pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Customer Photos Preview Strip */}
          {previewPhotos.length > 0 && (
            <div className="mt-6 grid grid-cols-4 gap-2.5 sm:max-w-md">
              {previewPhotos.map((src, idx) => {
                const showOverlay = idx === 3 && extraPhotoCount > 0;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setReviewsModalMode("browse")}
                    className="relative aspect-square w-full cursor-pointer overflow-hidden rounded-xl border border-[#472847]/70 bg-[#101316]"
                  >
                    <img
                      src={src}
                      alt="Customer review photo"
                      className="h-full w-full object-cover transition hover:scale-105"
                    />
                    {showOverlay && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm font-medium text-[#F8F6FA]">
                        +{extraPhotoCount}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Top 3 Reviews Preview (Hairline Dividers, Zero Nested Boxes) */}
          {reviews.length === 0 ? (
            <p className="mt-6 border-t border-[#472847]/60 pt-5 text-xs text-[#C4B8CC]">
              No reviews yet. Be the first to review this product!
            </p>
          ) : (
            <div className="mt-6 divide-y divide-[#472847]/60 border-t border-[#472847]/60">
              {topReviews.map((r) => {
                const displayName =
                  r.authorName?.trim() || r.userName?.trim() || "Verified Customer";
                return (
                  <article key={r.id} className="py-5 last:pb-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="truncate text-sm font-semibold text-[#F8F6FA]">
                          {displayName}
                        </span>
                        {r.verified !== false && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#10B981]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verified
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] text-[#C4B8CC]/80">
                        {formatRelativeDate(r.createdAt)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((st) => (
                          <Star
                            key={st}
                            className={`h-3.5 w-3.5 ${
                              st <= Number(r.rating || 5)
                                ? "fill-[#F5B731] text-[#F5B731]"
                                : "text-[#472847]"
                            }`}
                          />
                        ))}
                      </div>
                      {r.variantLabel && (
                        <span className="text-xs text-[#C4B8CC]/80">
                          {r.variantLabel}
                        </span>
                      )}
                    </div>

                    {r.comment && (
                      <p className="mt-2.5 break-words text-sm leading-relaxed text-[#F8F6FA]/90">
                        {r.comment}
                      </p>
                    )}

                    {Array.isArray(r.photos) && r.photos.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {r.photos.slice(0, 3).map((src, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setReviewsModalMode("browse")}
                            className="h-14 w-14 cursor-pointer overflow-hidden rounded-lg border border-[#472847] bg-[#101316]"
                          >
                            <img
                              src={src}
                              alt="Customer photo"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* View All Reviews CTA when more than 3 exist */}
          {reviews.length > 3 && (
            <button
              type="button"
              onClick={() => setReviewsModalMode("browse")}
              className="mt-5 w-full cursor-pointer rounded-xl border border-[#472847] bg-[#3B1254] py-3 text-sm font-medium text-[#F8F6FA] transition hover:bg-[#4d1a6d]"
            >
              View All {reviews.length} Reviews
            </button>
          )}
        </section>
      </div>

      {/* Sticky Mobile Add-to-Cart / Buy Now Bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#472847] bg-[#101316]/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-10px_28px_rgba(0,0,0,0.55)] backdrop-blur-xl md:hidden"
        role="region"
        aria-label="Quick purchase actions"
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0 shrink-0">
            <p className="text-lg font-bold leading-none tabular-nums text-[#F8F6FA]">
              ₹{price.toLocaleString("en-IN")}
            </p>
            {(mrp > price || discountPct > 0) && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {mrp > price && (
                  <span className="text-[11px] leading-none tabular-nums text-[#C4B8CC]/60 line-through">
                    ₹{mrp.toLocaleString("en-IN")}
                  </span>
                )}
                {discountPct > 0 && (
                  <span className="rounded-full border border-[#472847] bg-[#241624] px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums text-[#10B981]">
                    {discountPct}% off
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-1 items-center justify-end gap-2">
            <button
              type="button"
              disabled={isOutOfStock || isFireworksBlocked}
              onClick={() => handleAdd(false)}
              aria-label={
                isFireworksBlocked
                  ? "Unavailable pending legal clearance"
                  : isOutOfStock
                    ? "Out of Stock"
                    : "Add to Cart"
              }
              className="btn-shimmer inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#472847] bg-[#241624] px-3.5 text-xs font-bold text-[#F8F6FA] transition hover:border-[#C4B8CC] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>Add</span>
            </button>
            <button
              type="button"
              disabled={isOutOfStock || isFireworksBlocked}
              onClick={() => handleAdd(true)}
              className="btn-shimmer inline-flex h-11 flex-1 max-w-[168px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] px-4 text-xs font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Zap className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {isFireworksBlocked
                  ? "Unavailable"
                  : isOutOfStock
                    ? "Out of Stock"
                    : "Buy Now"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Half-Screen 3D Model Viewer Popup */}
      {show3DModal && product.model3dUrl && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setShow3DModal(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border-2 border-[#472847] bg-[#101316] p-4 shadow-[0_-12px_40px_rgba(43,11,61,0.5)] sm:rounded-3xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#472847] pb-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#C4B8CC]">
                  Interactive 3D View
                </p>
                <h3 className="truncate text-base font-bold text-[#F8F6FA] sm:text-lg">
                  {product.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShow3DModal(false)}
                aria-label="Close 3D Viewer"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#2E1A2E] text-[#F8F6FA] hover:bg-[#3B1254]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 h-[55vh] max-h-[460px] min-h-[320px] w-full overflow-hidden rounded-2xl border border-[#472847] bg-[#2E1A2E]/35">
              <ModelViewer
                url={product.model3dUrl}
                width="100%"
                height="100%"
                environment="studio"
                autoRotate
                environmentIntensity={1}
                exposure={1}
                intro="rise"
                autoRotateSpeed={0.4}
                autoRotateDelay={2}
                dragRotate
                turntable={false}
                zoom
                hoverTilt={0.15}
                float={0.3}
                shadow
                shadowOpacity={0.45}
                fit={0.8}
                startAngle={-35}
                tilt={12}
                resetOnDoubleClick
              />
            </div>

            <p className="mt-2.5 text-center text-[11px] text-[#C4B8CC]">
              Drag to rotate 360° • Pinch to zoom • Double-tap to reset
            </p>
          </div>
        </div>
      )}

      {reviewsModalMode && (
        <ProductReviewsModal
          productId={product.id}
          productName={product.name}
          initialMode={reviewsModalMode}
          onClose={() => {
            setReviewsModalMode(null);
            loadReviews(product.id);
          }}
        />
      )}
    </main>
  );
}
