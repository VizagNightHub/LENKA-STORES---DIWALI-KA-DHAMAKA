"use client";

import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  AlertTriangle,
  ArrowLeft,
  EyeOff,
  LayoutGrid,
  RefreshCw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  User as UserIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { ProductReviewsModal } from "@/components/product/ProductReviewsModal";
import { ProductViewer3D } from "@/components/product/ProductViewer3D";
import { recordRecentlyViewed } from "@/components/product/RecentlyViewedStrip";
import { ShareProductButton } from "@/components/product/ShareProductButton";
import { FavoriteButton } from "@/components/ui/FavoriteButton";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { SUBCATEGORIES } from "@/data/subcategories";
import { auth, db } from "@/lib/firebase";
import {
  categoriesMatch,
  FIREWORKS_BOOKING_ENABLED,
  FIREWORKS_UNAVAILABLE_MESSAGE,
  FIREWORKS_UNAVAILABLE_TITLE,
  getCategoryQueryAliases,
  isFireworksCategory,
  isFireworksProduct,
  normalizeCategorySlug,
} from "@/lib/storeGuards";

interface VariantOption {
  label: string;
  stock: number;
}

interface StoreProduct {
  id: string;
  category: string;
  subcategory?: string | null;
  name: string;
  title?: string;
  tagline: string;
  subtitle?: string;
  price: number;
  salePrice?: number;
  mrp: number;
  comparePrice?: number;
  badge?: string;
  image?: string;
  images: string[];
  variants?: VariantOption[];
  active?: boolean;
  hidden?: boolean;
}

interface CategoryStorefrontProps {
  category?: string;
  categorySlug?: string;
  title: string;
  subtitle?: string;
  accent?: string;
}

type SortKey = "featured" | "price-asc" | "price-desc" | "discount-desc";

const CACHE_TTL_MS = 2 * 60 * 1000;
const QUERY_TIMEOUT_MS = 10_000;

function normalizeStoreProduct(
  id: string,
  data: Record<string, unknown>
): StoreProduct {
  const rawImages = Array.isArray(data.images)
    ? data.images.filter((x): x is string => typeof x === "string" && Boolean(x.trim()))
    : typeof data.image === "string" && data.image.trim()
      ? [data.image.trim()]
      : [];

  return {
    id,
    category: String(data.category || ""),
    subcategory: typeof data.subcategory === "string" ? data.subcategory : null,
    name: String(data.name || data.title || "Product"),
    tagline: String(data.tagline || data.subtitle || ""),
    price: Number(data.salePrice ?? data.price ?? 0) || 0,
    mrp: Number(data.comparePrice ?? data.mrp ?? 0) || 0,
    badge: typeof data.badge === "string" ? data.badge : undefined,
    images: rawImages,
    variants: Array.isArray(data.variants)
      ? (data.variants as VariantOption[])
      : undefined,
    active: data.active !== false,
    hidden: data.hidden === true,
  };
}

export const CategoryStorefront = ({
  category,
  categorySlug,
  title,
  subtitle,
}: CategoryStorefrontProps) => {
  const activeCategory = category || categorySlug || "";
  const canonicalCategory = normalizeCategorySlug(activeCategory);
  const subList =
    SUBCATEGORIES[activeCategory] || SUBCATEGORIES[canonicalCategory] || [];
  const isFireworksBlocked =
    !FIREWORKS_BOOKING_ENABLED && isFireworksCategory(activeCategory);

  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(!isFireworksBlocked);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isHidden, setIsHidden] = useState(false);
  const [selectedSub, setSelectedSub] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortKey>("featured");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [customerUid, setCustomerUid] = useState<string | null>(null);
  const [reviewProduct, setReviewProduct] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const { addItem } = useCart();

  // Live check if this category is turned OFF in Admin
  useEffect(() => {
    if (!activeCategory || isFireworksBlocked) return;
    const unsubCat = onSnapshot(
      doc(db, "stats", "categories"),
      (snap) => {
        if (snap.exists()) {
          const items = (snap.data()?.items || {}) as Record<
            string,
            { slug?: string; active?: boolean }
          >;
          const disabled = Object.entries(items).some(
            ([key, row]) =>
              row?.active === false &&
              (categoriesMatch(row.slug || key, activeCategory) ||
                key === activeCategory)
          );
          setIsHidden(disabled);
        } else {
          setIsHidden(false);
        }
      },
      () => {
        // Ignore listener error
      }
    );
    return () => unsubCat();
  }, [activeCategory, isFireworksBlocked]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u && u.email?.endsWith("@users.lenkastore.in")) {
        setCustomerUid(u.uid);
      } else {
        setCustomerUid(null);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setSelectedSub("all");
    setError(null);

    if (isFireworksBlocked || !activeCategory) {
      setProducts([]);
      setLoading(false);
      return;
    }

    let active = true;
    const cacheKey = `lenka_cat_v2_${canonicalCategory || activeCategory}`;
    setLoading(true);

    const loadProducts = async () => {
      if (retryCount === 0) {
        try {
          const cachedRaw = sessionStorage.getItem(cacheKey);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw) as { ts: number; data: StoreProduct[] };
            if (Date.now() - parsed.ts < CACHE_TTL_MS && Array.isArray(parsed.data)) {
              if (active) {
                setProducts(
                  parsed.data.filter(
                    (p) =>
                      p.active !== false &&
                      p.hidden !== true &&
                      (FIREWORKS_BOOKING_ENABLED || !isFireworksProduct(p))
                  )
                );
                setLoading(false);
              }
              return;
            }
          }
        } catch {
          // Ignore storage parse/quota errors
        }
      }

      try {
        const aliases = getCategoryQueryAliases(activeCategory);
        const q =
          aliases.length > 1
            ? query(collection(db, "products"), where("category", "in", aliases))
            : query(
                collection(db, "products"),
                where("category", "==", activeCategory)
              );

        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("QUERY_TIMEOUT")), QUERY_TIMEOUT_MS)
        );
        const snap = await Promise.race([getDocs(q), timeoutPromise]);

        const list = snap.docs
          .map((d) =>
            normalizeStoreProduct(d.id, d.data() as Record<string, unknown>)
          )
          .filter(
            (p) =>
              p.active !== false &&
              p.hidden !== true &&
              (FIREWORKS_BOOKING_ENABLED || !isFireworksProduct(p))
          );

        if (active) {
          setProducts(list);
          setError(null);
          setLoading(false);
        }

        try {
          sessionStorage.setItem(
            cacheKey,
            JSON.stringify({ ts: Date.now(), data: list })
          );
        } catch {
          // Ignore quota
        }
      } catch (err) {
        if (active) {
          setProducts([]);
          setError(
            err instanceof Error && err.message === "QUERY_TIMEOUT"
              ? "Loading took too long. Please check your connection and try again."
              : "Could not load products right now. Please try again."
          );
          setLoading(false);
        }
      }
    };

    loadProducts();
    return () => {
      active = false;
    };
  }, [activeCategory, canonicalCategory, isFireworksBlocked, retryCount]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products
      .filter((p) => {
        if (!FIREWORKS_BOOKING_ENABLED && isFireworksProduct(p)) return false;

        const matchesSub =
          selectedSub === "all" ||
          String(p.subcategory || "").toLowerCase() ===
            selectedSub.toLowerCase();
        if (!matchesSub) return false;

        if (!q) return true;
        return (
          (p.name || "").toLowerCase().includes(q) ||
          (p.tagline || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "price-asc")
          return Number(a.price || 0) - Number(b.price || 0);
        if (sortBy === "price-desc")
          return Number(b.price || 0) - Number(a.price || 0);
        if (sortBy === "discount-desc") {
          const aMrp = Number(a.mrp || 0);
          const aPrice = Number(a.price || 0);
          const bMrp = Number(b.mrp || 0);
          const bPrice = Number(b.price || 0);
          const aDisc = aMrp > aPrice ? (aMrp - aPrice) / aMrp : 0;
          const bDisc = bMrp > bPrice ? (bMrp - bPrice) / bMrp : 0;
          return bDisc - aDisc;
        }
        return 0;
      });
  }, [products, selectedSub, searchTerm, sortBy]);

  const handleAdd = (p: StoreProduct) => {
    if (!FIREWORKS_BOOKING_ENABLED && isFireworksProduct(p)) return;
    const hasVariants = Array.isArray(p.variants) && p.variants.length > 0;
    const chosenVariant =
      selectedVariants[p.id] ||
      (hasVariants ? p.variants?.find((v) => v.stock > 0)?.label : undefined);

    recordRecentlyViewed({
      id: p.id,
      name: p.name,
      price: Number(p.price) || 0,
      category: p.category,
      image: p.images?.[0],
    });

    addItem({
      id: p.id,
      name: p.name,
      price: Number(p.price) || 0,
      variant: chosenVariant,
      category: p.category,
    });
  };

  if (isFireworksBlocked) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#101316] px-4 pb-24 text-center text-[#F8F6FA]">
        <div className="max-w-md space-y-4 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-8 shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-400/40 bg-[#101316] text-amber-300">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
            {title}
          </p>
          <h1 className="text-xl font-bold text-[#F8F6FA]">
            {FIREWORKS_UNAVAILABLE_TITLE}
          </h1>
          <p className="text-xs leading-relaxed text-[#C4B8CC]">
            {FIREWORKS_UNAVAILABLE_MESSAGE}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <Link
              href="/shop"
              className="rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-2 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
            >
              Browse Shop →
            </Link>
            <Link
              href="/"
              className="rounded-full border border-[#472847] bg-[#101316] px-5 py-2 text-xs font-bold text-[#C4B8CC] hover:text-[#F8F6FA]"
            >
              Back Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (isHidden) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#101316] px-4 pb-24 text-center text-[#F8F6FA]">
        <div className="max-w-md space-y-4 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-8 shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#472847] bg-[#101316] text-[#C4B8CC]">
            <EyeOff className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-[#F8F6FA]">
            {title} is currently unavailable
          </h1>
          <p className="text-xs leading-relaxed text-[#C4B8CC]">
            This collection has been temporarily paused. Explore our other live
            products in the store!
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <Link
              href="/shop"
              className="rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-2 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
            >
              Browse Shop →
            </Link>
            <Link
              href="/"
              className="rounded-full border border-[#472847] bg-[#101316] px-5 py-2 text-xs font-bold text-[#C4B8CC] hover:text-[#F8F6FA]"
            >
              Back Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#101316] pb-20 text-[#F8F6FA] md:pb-10">
      <section className="mx-auto max-w-7xl overflow-x-hidden px-3 py-5 sm:px-6 sm:py-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <LenkaLogo compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C4B8CC] transition hover:text-[#F8F6FA] sm:text-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              Back to Store
            </Link>
          </div>

          <Link
            href="/account"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#2E1A2E] px-3 py-1 text-[11px] font-semibold text-[#F8F6FA] shadow-sm transition hover:border-[#C4B8CC] sm:px-3.5 sm:py-1.5 sm:text-xs"
          >
            <UserIcon className="h-3 w-3 text-[#C4B8CC] sm:h-3.5 sm:w-3.5" />
            {customerUid ? "My Profile" : "Login / Sign Up"}
          </Link>
        </div>

        <div className="flex flex-col gap-3 border-b border-[#2E1A2E] pb-4 sm:flex-row sm:items-end sm:justify-between sm:pb-5">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#F8F6FA] sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-xs text-[#C4B8CC] sm:text-sm">{subtitle}</p>
            )}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#C4B8CC] sm:h-4 sm:w-4" />
            <input
              type="text"
              placeholder="Search products..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-full border border-[#472847] bg-[#2E1A2E] py-2 pl-9 pr-4 text-xs text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 shadow-sm outline-none focus:border-[#C4B8CC] sm:py-2.5 sm:pl-10 sm:text-sm"
            />
          </div>
        </div>

        <div className="mt-5 grid min-w-0 gap-4 lg:mt-6 lg:grid-cols-12 lg:gap-6">
          {subList.length > 0 && (
            <aside className="min-w-0 lg:col-span-3">
              <div className="flex w-full max-w-full gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-6 lg:flex-col lg:overflow-visible lg:rounded-2xl lg:border-2 lg:border-[#472847] lg:bg-[#2E1A2E] lg:p-3 lg:shadow-sm">
                <button
                  type="button"
                  onClick={() => setSelectedSub("all")}
                  className={`flex shrink-0 cursor-pointer items-center justify-between gap-1.5 rounded-full px-3 py-1.5 text-left text-[11px] font-semibold transition lg:rounded-xl lg:px-3.5 lg:py-2.5 lg:text-xs ${
                    selectedSub === "all"
                      ? "border border-[#472847] bg-[#2B0B3D] text-[#F8F6FA]"
                      : "border border-[#472847] bg-[#2E1A2E] text-[#C4B8CC] hover:border-[#C4B8CC] hover:text-[#F8F6FA] lg:border-transparent lg:bg-transparent"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <LayoutGrid className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    All Items
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold sm:text-[10px] ${
                      selectedSub === "all"
                        ? "bg-[#101316] text-[#F8F6FA]"
                        : "bg-[#101316]/80 text-[#C4B8CC]"
                    }`}
                  >
                    {products.length}
                  </span>
                </button>

                {subList.map((sub) => {
                  const count = products.filter((p) => p.subcategory === sub.slug).length;
                  const isSelected = selectedSub === sub.slug;
                  return (
                    <button
                      key={sub.slug}
                      type="button"
                      onClick={() => setSelectedSub(sub.slug)}
                      className={`flex shrink-0 cursor-pointer items-center justify-between gap-1.5 rounded-full px-3 py-1.5 text-left text-[11px] font-semibold transition lg:rounded-xl lg:px-3.5 lg:py-2.5 lg:text-xs ${
                        isSelected
                          ? "border border-[#472847] bg-[#2B0B3D] text-[#F8F6FA]"
                          : "border border-[#472847] bg-[#2E1A2E] text-[#C4B8CC] hover:border-[#C4B8CC] hover:text-[#F8F6FA] lg:border-transparent lg:bg-transparent"
                      }`}
                    >
                      <span>{sub.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold sm:text-[10px] ${
                          isSelected
                            ? "bg-[#101316] text-[#F8F6FA]"
                            : "bg-[#101316]/80 text-[#C4B8CC]"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          <div className={subList.length > 0 ? "min-w-0 lg:col-span-9" : "min-w-0 lg:col-span-12"}>
            {/* Compact Sort Bar */}
            <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
              <p className="text-[11px] font-medium tabular-nums text-[#C4B8CC] sm:text-xs">
                {loading
                  ? "Loading collection..."
                  : error
                    ? "Unable to load collection"
                    : `${filtered.length} ${
                        filtered.length === 1 ? "product" : "products"
                      }`}
              </p>

              <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#472847] bg-[#241624] px-3 py-1.5 text-[11px] font-semibold text-[#C4B8CC] transition focus-within:border-[#C4B8CC]">
                <SlidersHorizontal className="h-3 w-3 shrink-0 text-[#C4B8CC]" />
                <select
                  aria-label="Sort products"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="cursor-pointer bg-transparent pr-1 text-[#F8F6FA] focus:outline-none"
                >
                  <option value="featured" className="bg-[#101316] text-[#F8F6FA]">
                    Sort: Featured
                  </option>
                  <option value="price-asc" className="bg-[#101316] text-[#F8F6FA]">
                    Price: Low to High
                  </option>
                  <option value="price-desc" className="bg-[#101316] text-[#F8F6FA]">
                    Price: High to Low
                  </option>
                  <option
                    value="discount-desc"
                    className="bg-[#101316] text-[#F8F6FA]"
                  >
                    Biggest Discount
                  </option>
                </select>
              </div>
            </div>

            {loading ? (
              <div
                aria-label="Loading products"
                aria-busy="true"
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4"
              >
                {Array.from({ length: 8 }, (_, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col justify-between rounded-xl border-2 border-[#472847] bg-[#2E1A2E] p-2.5 sm:rounded-2xl sm:p-3.5"
                  >
                    <div>
                      <div className="skeleton-plum aspect-square w-full rounded-lg border border-[#472847]/60 sm:aspect-[4/3] sm:rounded-xl" />
                      <div className="skeleton-plum mt-2.5 h-3.5 w-4/5 rounded sm:mt-3" />
                      <div className="skeleton-plum mt-1.5 h-3 w-3/5 rounded" />
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5">
                          <div className="skeleton-plum h-4 w-16 rounded" />
                          <div className="skeleton-plum h-3 w-10 rounded" />
                        </div>
                        <div className="skeleton-plum h-5 w-14 rounded-full" />
                      </div>
                    </div>
                    <div className="mt-2.5 space-y-1.5 sm:mt-3">
                      <div className="skeleton-plum h-7 w-full rounded-full sm:h-8" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-500/40 bg-[#2E1A2E] p-8 text-center text-xs text-[#C4B8CC] sm:p-10 sm:text-sm">
                <AlertTriangle className="h-6 w-6 text-rose-400" />
                <p className="font-semibold text-[#F8F6FA]">{error}</p>
                <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setRetryCount((c) => c + 1)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-2 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                  <Link
                    href="/shop"
                    className="rounded-full border border-[#472847] bg-[#101316] px-5 py-2 text-xs font-semibold text-[#C4B8CC] hover:text-[#F8F6FA]"
                  >
                    Browse All Products
                  </Link>
                </div>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#472847] bg-[#2E1A2E] p-8 text-center text-xs text-[#C4B8CC] sm:p-10 sm:text-sm">
                <p>
                  {searchTerm.trim() || selectedSub !== "all"
                    ? "No products match your current filter in this collection."
                    : "No products in this section yet. Check another category or check back soon!"}
                </p>
                <div className="flex flex-wrap justify-center gap-2.5">
                  {(searchTerm.trim() || selectedSub !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm("");
                        setSelectedSub("all");
                      }}
                      className="cursor-pointer rounded-full border border-[#472847] bg-[#2B0B3D] px-4 py-2 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
                    >
                      Clear Filters
                    </button>
                  )}
                  <Link
                    href="/shop"
                    className="rounded-full border border-[#472847] bg-[#101316] px-4 py-2 text-xs font-semibold text-[#C4B8CC] hover:text-[#F8F6FA]"
                  >
                    Browse All Products
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {filtered.map((p) => {
                  const variants = Array.isArray(p.variants) ? p.variants : [];
                  const availableVariants = variants.filter((v) => v.stock > 0);
                  const activeVariant =
                    selectedVariants[p.id] || availableVariants[0]?.label || "";
                  const isOutOfStock =
                    variants.length > 0 && availableVariants.length === 0;
                  const discountPct =
                    p.mrp > p.price
                      ? Math.round(((p.mrp - p.price) / p.mrp) * 100)
                      : 0;

                  return (
                    <div
                      key={p.id}
                      id={`product-${p.id}`}
                      className="card-spotlight flex flex-col justify-between rounded-xl border-2 border-[#472847] bg-[#2E1A2E] p-2.5 shadow-sm sm:rounded-2xl sm:p-3.5"
                    >
                      <div>
                        <div className="relative overflow-hidden rounded-lg border border-[#472847]/60 bg-[#101316] sm:rounded-xl">
                          <ProductViewer3D
                            images={
                              p.images?.length ? p.images : ["/images/new-launch.png"]
                            }
                            alt={p.name}
                          />
                          {p.badge && (
                            <span className="absolute left-1.5 top-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-[#F8F6FA] sm:left-2.5 sm:top-2.5 sm:text-[10px]">
                              {p.badge}
                            </span>
                          )}
                          <div className="absolute right-1.5 top-1.5 sm:right-2 sm:top-2">
                            <ShareProductButton
                              productId={p.id}
                              productName={p.name}
                              price={Number(p.price) || 0}
                              categoryPath={`/${activeCategory}`}
                            />
                          </div>
                        </div>

                        <Link
                          href={`/product/${p.id}`}
                          className="mt-2.5 block line-clamp-2 text-xs font-bold leading-snug text-[#F8F6FA] hover:text-[#C4B8CC] sm:mt-3 sm:text-sm"
                        >
                          {p.name}
                        </Link>
                        {p.tagline && (
                          <p className="mt-0.5 line-clamp-1 text-[10px] text-[#C4B8CC] sm:text-xs">
                            {p.tagline}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="text-sm font-bold tabular-nums text-[#F8F6FA] sm:text-base">
                              ₹{Number(p.price).toLocaleString("en-IN")}
                            </span>
                            {p.mrp > p.price && (
                              <span className="text-[10px] tabular-nums text-[#C4B8CC]/55 line-through sm:text-xs">
                                ₹{Number(p.mrp).toLocaleString("en-IN")}
                              </span>
                            )}
                            {discountPct > 0 && (
                              <span className="text-[10px] font-bold tabular-nums text-[#10B981]">
                                {discountPct}% off
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setReviewProduct({ id: p.id, name: p.name })}
                            className="inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-[#472847] bg-[#101316] px-1.5 py-0.5 text-[10px] font-semibold text-[#F8F6FA] hover:border-[#C4B8CC] sm:px-2 sm:py-1 sm:text-[11px]"
                          >
                            <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400 sm:h-3 sm:w-3" />
                            <span>Reviews</span>
                          </button>
                        </div>

                        {variants.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {variants.map((v) => {
                              const out = v.stock <= 0;
                              const selected = activeVariant === v.label;
                              return (
                                <button
                                  key={v.label}
                                  type="button"
                                  disabled={out}
                                  onClick={() =>
                                    setSelectedVariants((prev) => ({
                                      ...prev,
                                      [p.id]: v.label,
                                    }))
                                  }
                                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition sm:rounded-lg sm:px-2 sm:py-1 sm:text-[11px] ${
                                    out
                                      ? "cursor-not-allowed border-[#472847]/40 bg-[#101316]/50 text-[#C4B8CC]/40 line-through"
                                      : selected
                                      ? "cursor-pointer border-[#C4B8CC] bg-[#2B0B3D] text-[#F8F6FA]"
                                      : "cursor-pointer border-[#472847] bg-[#101316] text-[#C4B8CC] hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
                                  }`}
                                >
                                  {v.label} ({v.stock})
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="mt-2.5 space-y-1.5 sm:mt-3">
                        <FavoriteButton productId={p.id} compact />
                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => handleAdd(p)}
                          className="btn-shimmer inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] py-1.5 text-[11px] font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] disabled:cursor-not-allowed disabled:border-[#472847]/40 disabled:bg-[#101316] disabled:text-[#C4B8CC]/40 sm:py-2 sm:text-xs"
                        >
                          <ShoppingBag className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          {isOutOfStock ? "Out of Stock" : "Add to Cart"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {reviewProduct && (
        <ProductReviewsModal
          productId={reviewProduct.id}
          productName={reviewProduct.name}
          onClose={() => setReviewProduct(null)}
        />
      )}
    </div>
  );
};

export default CategoryStorefront;
