"use client";

import { collection, doc, onSnapshot } from "firebase/firestore";
import {
  AlertTriangle,
  Eye,
  Heart,
  LayoutGrid,
  RefreshCw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MidPageAdBanner } from "@/components/ads/PromoBanner";
import { useCart } from "@/components/cart/CartProvider";
import { CategorySymbol } from "@/components/categories/CategoryGrid";
import {
  ProductQuickViewModal,
  QuickViewProduct,
  readWishlist,
  toggleWishlistStorage,
} from "@/components/product/ProductQuickViewModal";
import { recordRecentlyViewed } from "@/components/product/RecentlyViewedStrip";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { CATEGORIES } from "@/data/categories";
import { getSubcategoriesFor } from "@/data/masterCategories";
import { db } from "@/lib/firebase";
import {
  categoriesMatch,
  FIREWORKS_BOOKING_ENABLED,
  getCategoryQueryAliases,
  isFireworksCategory,
  isFireworksProduct,
  normalizeCategorySlug,
} from "@/lib/storeGuards";

type CatalogMode = "NORMAL" | "DROPSHIP" | "HYBRID";

interface VariantOption {
  label: string;
  stock: number;
}

interface ShopProduct {
  id: string;
  name: string;
  title?: string;
  tagline?: string;
  subtitle?: string;
  description?: string;
  category: string;
  subcategory?: string | null;
  price: number;
  salePrice?: number;
  mrp?: number;
  comparePrice?: number;
  badge?: string;
  image?: string;
  images?: string[];
  variants?: VariantOption[];
  items?: string[];
  active?: boolean;
  hidden?: boolean;
  fulfillmentType?: string;
}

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
  icon?: string;
}

type BudgetKey = "all" | "under499" | "500to1499" | "1500plus" | "wishlist";
type SortKey = "featured" | "price-asc" | "price-desc" | "discount-desc";

const SHOP_QUERY_TIMEOUT_MS = 10_000;

export default function ShopPage() {
  const { addItem } = useCart();
  const [catalogMode, setCatalogMode] = useState<CatalogMode>("NORMAL");
  const [allProducts, setAllProducts] = useState<ShopProduct[]>([]);
  const [normalCatItems, setNormalCatItems] = useState<
    Record<string, RawCategoryDoc>
  >({});
  const [extraCatItems, setExtraCatItems] = useState<
    Record<string, RawCategoryDoc>
  >({});
  const [selectedCat, setSelectedCat] = useState<string>("all");
  const [selectedSub, setSelectedSub] = useState<string>("all");
  const [budget, setBudget] = useState<BudgetKey>("all");
  const [sortBy, setSortBy] = useState<SortKey>("featured");
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [quickViewProduct, setQuickViewProduct] =
    useState<QuickViewProduct | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setWishlist(readWishlist());
    const syncWishlist = () => setWishlist(readWishlist());
    window.addEventListener("lenka-wishlist-updated", syncWishlist);

    try {
      const params = new URLSearchParams(window.location.search);
      const catParam = params.get("cat");
      const subParam = params.get("sub");
      const qParam = params.get("q");
      if (catParam) {
        setSelectedCat(
          isFireworksCategory(catParam) && !FIREWORKS_BOOKING_ENABLED
            ? "all"
            : normalizeCategorySlug(catParam) || catParam
        );
      }
      if (subParam) setSelectedSub(subParam);
      if (qParam) setSearch(qParam);
    } catch {
      // Ignore URL parse
    }

    return () => {
      window.removeEventListener("lenka-wishlist-updated", syncWishlist);
    };
  }, []);

  useEffect(() => {
    let resolved = false;
    setLoading(true);
    setLoadError(null);

    const timeoutId = setTimeout(() => {
      if (!resolved) {
        setLoadError(
          "Products are taking longer than expected to load. Please check your connection and retry."
        );
        setLoading(false);
      }
    }, SHOP_QUERY_TIMEOUT_MS);

    // Live Catalog Mode sync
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

    // Live Standard Categories sync
    const unsubNormalCats = onSnapshot(
      doc(db, "stats", "categories"),
      (snap) => {
        if (!snap.exists()) return;
        const items = (snap.data()?.items || {}) as Record<
          string,
          RawCategoryDoc
        >;
        setNormalCatItems(items);
      },
      () => {
        // Ignore
      }
    );

    // Live Extended Catalog Categories sync
    const unsubExtraCats = onSnapshot(
      doc(db, "stats", "dropship_categories"),
      (snap) => {
        if (!snap.exists()) return;
        const items = (snap.data()?.items || {}) as Record<
          string,
          RawCategoryDoc
        >;
        setExtraCatItems(items);
      },
      () => {
        // Ignore
      }
    );

    // Live Products sync
    const unsubProducts = onSnapshot(
      collection(db, "products"),
      (snap) => {
        resolved = true;
        clearTimeout(timeoutId);
        const list: ShopProduct[] = snap.docs.map((d) => {
          const data = d.data() as Omit<ShopProduct, "id">;
          const resolvedPrice = Number(data.salePrice ?? data.price ?? 0) || 0;
          const resolvedMrp = Number(data.comparePrice ?? data.mrp ?? 0) || 0;
          const resolvedImages =
            Array.isArray(data.images) && data.images.length > 0
              ? data.images
              : data.image
              ? [data.image]
              : [];
          return {
            ...data,
            id: d.id,
            category: String(data.category || ""),
            name: String(data.name || data.title || "Product"),
            tagline: data.tagline || data.subtitle || "",
            price: resolvedPrice,
            mrp: resolvedMrp,
            images: resolvedImages,
          };
        });
        setAllProducts(list);
        setLoadError(null);
        setLoading(false);
      },
      () => {
        resolved = true;
        clearTimeout(timeoutId);
        setLoadError("Could not load products right now. Please try again.");
        setLoading(false);
      }
    );

    return () => {
      clearTimeout(timeoutId);
      unsubMode();
      unsubNormalCats();
      unsubExtraCats();
      unsubProducts();
    };
  }, [retryKey]);

  // Build visible departments based on active Catalog Mode
  const { departments, hiddenSlugs } = useMemo(() => {
    const baseMap = new Map<string, CategoryConfig>();
    const includeNormal = catalogMode === "NORMAL" || catalogMode === "HYBRID";
    const includeExtra = catalogMode === "DROPSHIP" || catalogMode === "HYBRID";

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
          href: row.href || existing?.href || `/shop?cat=${slug}`,
          active: row.active !== false,
          icon: row.icon,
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
          href: row.href || existing?.href || `/shop?cat=${slug}`,
          active: row.active !== false,
          icon: row.icon,
        });
      }
    }

    const allList = Array.from(baseMap.values());
    const hidden = new Set(
      allList
        .filter(
          (d) =>
            !d.active ||
            (!FIREWORKS_BOOKING_ENABLED && isFireworksCategory(d.slug))
        )
        .map((d) => d.slug)
    );
    return {
      departments: allList.filter(
        (d) =>
          d.active &&
          (FIREWORKS_BOOKING_ENABLED || !isFireworksCategory(d.slug))
      ),
      hiddenSlugs: hidden,
    };
  }, [catalogMode, normalCatItems, extraCatItems]);

  // Subcategories for the currently selected Main Category (supports fashion-wear <-> fashion aliases)
  const activeSubcategories = useMemo(() => {
    if (selectedCat === "all") return [];
    const direct = getSubcategoriesFor(selectedCat);
    if (direct.length > 0) return direct;
    for (const alias of getCategoryQueryAliases(selectedCat)) {
      const subs = getSubcategoriesFor(alias);
      if (subs.length > 0) return subs;
    }
    return [];
  }, [selectedCat]);

  // Reset selected category if mode changed and category isn't present
  useEffect(() => {
    if (
      selectedCat !== "all" &&
      departments.length > 0 &&
      !departments.some((d) => categoriesMatch(d.slug, selectedCat))
    ) {
      setSelectedCat("all");
      setSelectedSub("all");
    }
  }, [departments, selectedCat]);

  const filteredProducts = useMemo(() => {
    return allProducts
      .filter((p) => {
        if (p.active === false || p.hidden === true) return false;
        if (!FIREWORKS_BOOKING_ENABLED && isFireworksProduct(p)) return false;

        const isExtended =
          String(p.fulfillmentType || "NORMAL").toUpperCase() === "DROPSHIP";
        if (catalogMode === "NORMAL" && isExtended) return false;
        if (catalogMode === "DROPSHIP" && !isExtended) return false;

        if (
          Array.from(hiddenSlugs).some((h) => categoriesMatch(h, p.category))
        ) {
          return false;
        }

        const matchCat =
          selectedCat === "all" || categoriesMatch(p.category, selectedCat);
        const matchSub =
          selectedSub === "all" ||
          String(p.subcategory || "").toLowerCase() ===
            selectedSub.toLowerCase();
        const q = search.trim().toLowerCase();
        const matchSearch =
          !q ||
          (p.name || "").toLowerCase().includes(q) ||
          (p.tagline || "").toLowerCase().includes(q) ||
          (p.subcategory || "").toLowerCase().includes(q);
        const price = Number(p.price || 0);
        const matchBudget =
          budget === "all"
            ? true
            : budget === "under499"
            ? price < 500
            : budget === "500to1499"
            ? price >= 500 && price <= 1499
            : budget === "1500plus"
            ? price >= 1500
            : wishlist.includes(p.id);

        return matchCat && matchSub && matchSearch && matchBudget;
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
  }, [
    allProducts,
    catalogMode,
    hiddenSlugs,
    selectedCat,
    selectedSub,
    search,
    budget,
    wishlist,
    sortBy,
  ]);

  const handleAdd = (p: ShopProduct) => {
    if (!FIREWORKS_BOOKING_ENABLED && isFireworksProduct(p)) return;
    const firstInStock = Array.isArray(p.variants)
      ? p.variants.find((v) => v.stock > 0)?.label
      : undefined;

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
      variant: firstInStock,
      category: p.category,
    });
  };

  const handleToggleWishlist = (id: string) => {
    setWishlist(toggleWishlistStorage(id));
  };

  return (
    <main className="min-h-screen bg-[#101316] px-3 pb-28 pt-4 text-[#F8F6FA] sm:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#472847] bg-[#2E1A2E]/90 px-4 py-2.5">
          <LenkaLogo compact />

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C4B8CC]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all products..."
              className="w-full rounded-full border border-[#472847] bg-[#101316] py-1.5 pl-9 pr-4 text-xs text-[#F8F6FA] placeholder:text-[#C4B8CC]/70 focus:border-[#C4B8CC] focus:outline-none"
            />
          </div>
        </div>

        {/* Main Categories Filter Strip */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C4B8CC]">
            Categories
          </p>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setSelectedCat("all");
                setSelectedSub("all");
              }}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                selectedCat === "all"
                  ? "border-[#C4B8CC] bg-[#2B0B3D] text-[#F8F6FA]"
                  : "border-[#472847] bg-transparent text-[#D8CEE0] hover:border-[#C4B8CC]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>All Products</span>
            </button>

            {departments.map((dept) => (
              <button
                key={dept.slug}
                type="button"
                onClick={() => {
                  setSelectedCat(dept.slug);
                  setSelectedSub("all");
                }}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  selectedCat === dept.slug || categoriesMatch(selectedCat, dept.slug)
                    ? "border-[#C4B8CC] bg-[#2B0B3D] text-[#F8F6FA]"
                    : "border-[#472847] bg-transparent text-[#D8CEE0] hover:border-[#C4B8CC]"
                }`}
              >
                <CategorySymbol slug={dept.slug} icon={dept.icon} />
                <span>{dept.title}</span>
              </button>
            ))}
          </div>

          {/* Subcategories Strip (shows cleanly when a Main Category is selected) */}
          {activeSubcategories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedSub("all")}
                className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                  selectedSub === "all"
                    ? "border-[#C4B8CC] bg-[#472847] text-[#F8F6FA]"
                    : "border-[#472847]/70 bg-[#2E1A2E]/50 text-[#D8CEE0] hover:border-[#C4B8CC]"
                }`}
              >
                All
              </button>
              {activeSubcategories.map((sub) => (
                <button
                  key={sub.slug}
                  type="button"
                  onClick={() => setSelectedSub(sub.slug)}
                  className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                    selectedSub === sub.slug
                      ? "border-[#C4B8CC] bg-[#472847] text-[#F8F6FA]"
                      : "border-[#472847]/70 bg-[#2E1A2E]/50 text-[#D8CEE0] hover:border-[#C4B8CC]"
                  }`}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Budget Filter Pills & Price Sort */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#2E1A2E] pb-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { key: "all", label: "All Budgets" },
                { key: "under499", label: "Under ₹499" },
                { key: "500to1499", label: "₹500 – ₹1,499" },
                { key: "1500plus", label: "₹1,500+" },
              ] as const
            ).map((b) => (
              <button
                key={b.key}
                type="button"
                onClick={() => setBudget(b.key)}
                className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                  budget === b.key
                    ? "border-[#C4B8CC] bg-[#2B0B3D] text-[#F8F6FA]"
                    : "border-[#472847] bg-[#2E1A2E]/60 text-[#D8CEE0] hover:border-[#C4B8CC]"
                }`}
              >
                {b.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() =>
                setBudget(budget === "wishlist" ? "all" : "wishlist")
              }
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                budget === "wishlist"
                  ? "border-rose-400 bg-rose-500/20 text-rose-300"
                  : "border-[#472847] bg-[#2E1A2E]/60 text-[#D8CEE0] hover:border-rose-400/60"
              }`}
            >
              <Heart
                className={`h-3 w-3 ${
                  budget === "wishlist" ? "fill-rose-400 text-rose-400" : ""
                }`}
              />
              Saved ({wishlist.length})
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!loading && (
              <span className="hidden text-[11px] font-medium tabular-nums text-[#C4B8CC] sm:inline">
                {filteredProducts.length}{" "}
                {filteredProducts.length === 1 ? "item" : "items"}
              </span>
            )}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#241624] px-3 py-1.5 text-[11px] font-semibold text-[#C4B8CC] transition focus-within:border-[#C4B8CC]">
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
        </div>

        {/* Mid-Page Split Offer Banner (when live) */}
        <MidPageAdBanner className="!max-w-none !px-0 !py-0" />

        {/* All Products Grid */}
        {loading ? (
          <div
            aria-label="Loading products"
            aria-busy="true"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5"
          >
            {Array.from({ length: 10 }, (_, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between rounded-xl border border-[#472847] bg-[#2E1A2E] p-2 sm:p-2.5"
              >
                <div>
                  <div className="skeleton-plum aspect-[4/3] w-full rounded-lg border border-[#472847]/60" />
                  <div className="skeleton-plum mt-2 h-3 w-4/5 rounded" />
                  <div className="skeleton-plum mt-1.5 h-3 w-3/5 rounded" />
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <div className="skeleton-plum h-4 w-14 rounded" />
                    <div className="skeleton-plum h-3 w-10 rounded" />
                  </div>
                </div>
                <div className="skeleton-plum mt-2 h-7 w-full rounded-lg" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-500/40 bg-[#2E1A2E] p-8 text-center text-sm text-[#D8CEE0]">
            <AlertTriangle className="h-6 w-6 text-rose-400" />
            <p className="font-semibold text-[#F8F6FA]">{loadError}</p>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-2 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#472847] bg-[#2E1A2E] p-8 text-center text-sm text-[#D8CEE0]">
            <p>No products found matching your filters.</p>
            {(selectedCat !== "all" ||
              selectedSub !== "all" ||
              budget !== "all" ||
              search.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCat("all");
                  setSelectedSub("all");
                  setBudget("all");
                  setSearch("");
                }}
                className="cursor-pointer rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-2 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-3">
            {filteredProducts.map((p) => {
              const mrp = Number(p.mrp || 0);
              const price = Number(p.price || 0);
              const discountPct =
                mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
              const saved = wishlist.includes(p.id);

              return (
                <div
                  key={p.id}
                  className="card-spotlight group flex flex-col justify-between rounded-xl border border-[#472847] bg-[#2E1A2E] p-2 shadow-sm sm:p-2.5"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#472847]/60 bg-[#101316] p-1">
                      <Link
                        href={`/product/${p.id}`}
                        className="block h-full w-full"
                      >
                        <img
                          src={p.images?.[0] || "/images/new-launch.png"}
                          alt={p.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                        />
                      </Link>
                      {discountPct > 0 && (
                        <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-[#2B0B3D]/95 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-[#F8F6FA]">
                          {discountPct}% OFF
                        </span>
                      )}

                      <div className="absolute right-1.5 top-1.5 flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleWishlist(p.id)}
                          aria-label={
                            saved ? "Remove from Wishlist" : "Save to Wishlist"
                          }
                          className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition ${
                            saved
                              ? "border-rose-400 bg-rose-500/25 text-rose-400"
                              : "border-[#472847] bg-[#101316]/80 text-[#F8F6FA] hover:border-[#C4B8CC]"
                          }`}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              saved ? "fill-rose-400" : ""
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickViewProduct(p)}
                          aria-label={`Quick view ${p.name}`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#101316]/80 text-[#F8F6FA] backdrop-blur-md transition hover:border-[#C4B8CC]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <Link
                      href={`/product/${p.id}`}
                      className="mt-1.5 block line-clamp-2 text-[11px] font-semibold leading-tight text-[#F8F6FA] hover:text-[#C4B8CC] sm:text-xs"
                    >
                      {p.name}
                    </Link>

                    <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                      <span className="text-xs font-extrabold tabular-nums text-[#F8F6FA] sm:text-sm">
                        ₹{price.toLocaleString("en-IN")}
                      </span>
                      {mrp > price && (
                        <span className="text-[10px] tabular-nums text-[#C4B8CC]/70 line-through">
                          ₹{mrp.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAdd(p)}
                    className="btn-shimmer mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#472847] bg-[#2B0B3D] py-1.5 text-[11px] font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] active:scale-95"
                  >
                    <ShoppingBag className="h-3 w-3" />
                    Add
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ProductQuickViewModal
        product={quickViewProduct}
        isWishlisted={
          quickViewProduct ? wishlist.includes(quickViewProduct.id) : false
        }
        onToggleWishlist={handleToggleWishlist}
        onClose={() => setQuickViewProduct(null)}
      />
    </main>
  );
}
