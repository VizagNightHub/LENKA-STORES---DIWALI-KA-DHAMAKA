"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ExternalLink, Heart, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { recordRecentlyViewed } from "@/components/product/RecentlyViewedStrip";
import {
  FIREWORKS_BOOKING_ENABLED,
  FIREWORKS_UNAVAILABLE_TITLE,
  isFireworksProduct,
} from "@/lib/storeGuards";

export interface QuickViewVariant {
  label: string;
  stock: number;
}

export interface QuickViewProduct {
  id: string;
  name: string;
  tagline?: string;
  description?: string;
  category: string;
  price: number;
  mrp?: number;
  badge?: string;
  images?: string[];
  variants?: QuickViewVariant[];
  items?: string[];
}

export const WISHLIST_STORAGE_KEY = "lenka_wishlist_ids";

export function readWishlist(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleWishlistStorage(id: string): string[] {
  const current = readWishlist();
  const next = current.includes(id)
    ? current.filter((item) => item !== id)
    : [...current, id];
  try {
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("lenka-wishlist-updated"));
  } catch {
    // Ignore storage quota
  }
  return next;
}

export function ProductQuickViewModal({
  product,
  isWishlisted,
  onToggleWishlist,
  onClose,
}: {
  product: QuickViewProduct | null;
  isWishlisted: boolean;
  onToggleWishlist: (id: string) => void;
  onClose: () => void;
}) {
  const { addItem } = useCart();
  const [imgIdx, setImgIdx] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<string>("");

  useEffect(() => {
    setImgIdx(0);
    if (product?.variants && product.variants.length > 0) {
      const firstStock = product.variants.find((v) => v.stock > 0);
      setSelectedVariant(firstStock?.label || product.variants[0].label);
    } else {
      setSelectedVariant("");
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [product, onClose]);

  const images =
    product?.images && product.images.length > 0
      ? product.images
      : ["/images/new-launch.png"];

  const mrp = Number(product?.mrp || 0);
  const price = Number(product?.price || 0);
  const discountPct =
    mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

  const isFireworksBlocked =
    !FIREWORKS_BOOKING_ENABLED && isFireworksProduct(product);

  const handleAdd = () => {
    if (!product || isFireworksBlocked) return;
    recordRecentlyViewed({
      id: product.id,
      name: product.name,
      price,
      category: product.category,
      image: images[0],
    });
    addItem({
      id: product.id,
      name: product.name,
      price,
      variant: selectedVariant || undefined,
      category: product.category,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {product && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 p-2 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-4 text-[#F8F6FA] shadow-[0_24px_60px_rgba(0,0,0,0.75)] sm:p-6"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="rounded-full border border-[#472847] bg-[#2B0B3D] px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#F8F6FA]">
                {product.badge || product.category.replace(/-/g, " ")}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-label={isWishlisted ? "Remove from Wishlist" : "Save to Wishlist"}
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition ${
                    isWishlisted
                      ? "border-rose-400 bg-rose-500/20 text-rose-400"
                      : "border-[#472847] bg-[#101316] text-[#C4B8CC] hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${isWishlisted ? "fill-rose-400" : ""}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Quick View"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#101316] text-[#C4B8CC] transition hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-12">
              {/* Image Gallery */}
              <div className="space-y-2.5 sm:col-span-5">
                <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[#472847] bg-[#101316]">
                  <img
                    src={images[imgIdx] || images[0]}
                    alt={product.name}
                    className="h-full w-full object-cover"
                  />
                  {discountPct > 0 && (
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-[#2B0B3D]/95 px-2.5 py-0.5 text-[10px] font-bold tabular-nums text-[#F8F6FA]">
                      {discountPct}% OFF
                    </span>
                  )}
                </div>

                {images.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {images.map((img, i) => (
                      <button
                        key={`${img}-${i}`}
                        type="button"
                        onClick={() => setImgIdx(i)}
                        className={`h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition ${
                          i === imgIdx
                            ? "border-[#C4B8CC]"
                            : "border-[#472847] opacity-65 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={img}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Details */}
              <div className="flex flex-col justify-between gap-4 sm:col-span-7">
                <div className="space-y-3">
                  <div>
                    <h2 className="text-lg font-bold leading-snug text-[#F8F6FA] sm:text-xl">
                      {product.name}
                    </h2>
                    {product.tagline && (
                      <p className="mt-1 text-xs text-[#C4B8CC]">
                        {product.tagline}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-xl font-extrabold tabular-nums text-[#F8F6FA] sm:text-2xl">
                      ₹{price.toLocaleString("en-IN")}
                    </span>
                    {mrp > price && (
                      <span className="text-xs tabular-nums text-[#C4B8CC]/65 line-through">
                        ₹{mrp.toLocaleString("en-IN")}
                      </span>
                    )}
                    {discountPct > 0 && (
                      <span className="text-xs font-bold tabular-nums text-[#10B981]">
                        Save ₹{(mrp - price).toLocaleString("en-IN")}
                      </span>
                    )}
                  </div>

                  {product.description && (
                    <p className="text-xs leading-relaxed text-[#D8CEE0]">
                      {product.description}
                    </p>
                  )}

                  {product.variants && product.variants.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#C4B8CC]">
                        Select Option
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {product.variants.map((v) => {
                          const out = v.stock <= 0;
                          const active = selectedVariant === v.label;
                          return (
                            <button
                              key={v.label}
                              type="button"
                              disabled={out}
                              onClick={() => setSelectedVariant(v.label)}
                              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition ${
                                out
                                  ? "cursor-not-allowed border-[#472847]/40 bg-[#101316]/50 text-[#C4B8CC]/40 line-through"
                                  : active
                                    ? "border-[#C4B8CC] bg-[#2B0B3D] text-[#F8F6FA]"
                                    : "border-[#472847] bg-[#101316] text-[#D8CEE0] hover:border-[#C4B8CC]"
                              }`}
                            >
                              {v.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {product.items && product.items.length > 0 && (
                    <div className="space-y-1.5 rounded-2xl border border-[#472847] bg-[#101316]/70 p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#C4B8CC]">
                        Included Highlights
                      </p>
                      <ul className="space-y-1 text-xs text-[#D8CEE0]">
                        {product.items.slice(0, 5).map((item) => (
                          <li key={item} className="flex items-start gap-1.5">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={isFireworksBlocked}
                    onClick={handleAdd}
                    className="btn-shimmer inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] py-2.5 text-xs font-bold text-[#F8F6FA] shadow-lg transition hover:bg-[#3B1254] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    {isFireworksBlocked
                      ? FIREWORKS_UNAVAILABLE_TITLE
                      : "Add to Cart"}
                  </button>
                  <Link
                    href={`/product/${product.id}`}
                    onClick={onClose}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#472847] bg-[#101316] px-4 py-2.5 text-xs font-bold text-[#D8CEE0] transition hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
                  >
                    Full Page
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
