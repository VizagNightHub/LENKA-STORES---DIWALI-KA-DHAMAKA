"use client";

import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import {
  Eye,
  Heart,
  LayoutGrid,
  Search,
  ShoppingBag,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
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
import { db } from "@/lib/firebase";

interface VariantOption {
  label: string;
  stock: number;
}

interface ShopProduct {
  id: string;
  name: string;
  tagline?: string;
  description?: string;
  category: string;
  price: number;
  mrp?: number;
  badge?: string;
  images?: string[];
  variants?: VariantOption[];
  items?: string[];
}

interface CategoryConfig {
  slug: string;
  title: string;
  href: string;
  active: boolean;
  icon?: string;
}

type BudgetKey = "all" | "under499" | "500to1499" | "1500plus" | "wishlist";
type SortKey = "featured" | "price-asc" | "price-desc";

const CACHE_KEY = "lenka_all_products_search";
const CAT_CACHE_KEY = "lenka_categories_config";
const CACHE_TTL_MS = 2 * 60 * 1000;

export default function ShopPage() {
  const { addItem } = useCart();
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [departments, setDepartments] = useState<CategoryConfig[]>(
    CATEGORIES.map((c) => ({
      slug: c.href.replace(/^\//, ""),
      title: c.title,
      href: c.href,
      active: true,
    }))
  );
  const [selectedCat, setSelectedCat] = useState<string>("all");
  const [budget, setBudget] = useState<BudgetKey>("all");
  const [sortBy, setSortBy] = useState<SortKey>("featured");
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [quickViewProduct, setQuickViewProduct] =
    useState<QuickViewProduct | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setWishlist(readWishlist());
    const syncWishlist = () => setWishlist(readWishlist());
    window.addEventListener("lenka-wishlist-updated", syncWishlist);

    try {
      const params = new URLSearchParams(window.location.search);
      const catParam = params.get("cat");
      if (catParam) setSelectedCat(catParam);
    } catch {
      // Ignore URL parse
    }

    let active = true;

    const loadCategories = async () => {
      try {
        let items: Record<
          string,
          { slug?: string; title?: string; href?: string; active?: boolean; icon?: string }
        > | null = null;

        const cachedCats = sessionStorage.getItem(CAT_CACHE_KEY);
        if (cachedCats) {
          const parsed = JSON.parse(cachedCats);
          if (Date.now() - parsed.ts < CACHE_TTL_MS && parsed.data) {
            items = parsed.data;
          }
        }

        if (!items) {
          const catSnap = await getDoc(doc(db, "stats", "categories"));
          if (catSnap.exists()) {
            items = (catSnap.data()?.items || {}) as Record<
              string,
              { slug?: string; title?: string; href?: string; active?: boolean; icon?: string }
            >;
            try {
              sessionStorage.setItem(
                CAT_CACHE_KEY,
                JSON.stringify({ ts: Date.now(), data: items })
              );
            } catch {
              // Ignore
            }
          }
        }

        if (items && active) {
          const baseMap = new Map<string, CategoryConfig>();
          for (const c of CATEGORIES) {
            const slug = c.href.replace(/^\//, "");
            baseMap.set(slug, { slug, title: c.title, href: c.href, active: true });
          }
          for (const [key, row] of Object.entries(items)) {
            const slug = (row.slug || key).replace(/^\//, "");
            const existing = baseMap.get(slug);
            baseMap.set(slug, {
              slug,
              title: row.title || existing?.title || slug,
              href: row.href || existing?.href || `/shop?cat=${slug}`,
              active: row.active !== false,
              icon: row.icon,
            });
          }
          setDepartments(Array.from(baseMap.values()).filter((d) => d.active));
        }
      } catch {
        // Fallback to default CATEGORIES
      }
    };

    const loadProducts = async () => {
      try {
        const cached = sessionStorage.getItem(CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as { ts: number; data: ShopProduct[] };
          if (Date.now() - parsed.ts < CACHE_TTL_MS && Array.isArray(parsed.data)) {
            if (active) {
              setProducts(parsed.data);
              setLoading(false);
            }
            return;
          }
        }
      } catch {
        // Ignore
      }

      try {
        const prodSnap = await getDocs(collection(db, "products"));
        const prodList = prodSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ShopProduct, "id">),
        }));
        if (active) {
          setProducts(prodList);
          setLoading(false);
        }
        try {
          sessionStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ ts: Date.now(), data: prodList })
          );
        } catch {
          // Ignore
        }
      } catch {
        if (active) setLoading(false);
      }
    };

    loadCategories();
    loadProducts();

    return () => {
      active = false;
      window.removeEventListener("lenka-wishlist-updated", syncWishlist);
    };
  }, []);

  const hiddenSlugs = new Set(
    CATEGORIES.map((c) => c.href.replace(/^\//, "")).filter(
      (slug) => !departments.some((d) => d.slug === slug)
    )
  );

  const filteredProducts = products
    .filter((p) => {
      if (hiddenSlugs.has(p.category)) return false;
      const matchCat = selectedCat === "all" || p.category === selectedCat;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.tagline || "").toLowerCase().includes(q);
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
      return matchCat && matchSearch && matchBudget;
    })
    .sort((a, b) => {
      if (sortBy === "price-asc") return Number(a.price || 0) - Number(b.price || 0);
      if (sortBy === "price-desc") return Number(b.price || 0) - Number(a.price || 0);
      return 0;
    });

  const handleAdd = (p: ShopProduct) => {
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
          <Link href="/" aria-label="Back to Home">
            <LenkaLogo compact />
          </Link>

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

        {/* Top Categories Filter Strip */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C4B8CC]">
            Categories
          </p>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCat("all")}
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
                onClick={() => setSelectedCat(dept.slug)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  selectedCat === dept.slug
                    ? "border-[#C4B8CC] bg-[#2B0B3D] text-[#F8F6FA]"
                    : "border-[#472847] bg-transparent text-[#D8CEE0] hover:border-[#C4B8CC]"
                }`}
              >
                <CategorySymbol slug={dept.slug} icon={dept.icon} />
                <span>{dept.title}</span>
              </button>
            ))}
          </div>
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
              onClick={() => setBudget(budget === "wishlist" ? "all" : "wishlist")}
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

          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#2E1A2E] px-3 py-1 text-[11px] font-semibold text-[#D8CEE0]">
            <SlidersHorizontal className="h-3 w-3 text-[#C4B8CC]" />
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="cursor-pointer bg-transparent text-[#F8F6FA] focus:outline-none"
            >
              <option value="featured" className="bg-[#101316]">
                Sort: Featured
              </option>
              <option value="price-asc" className="bg-[#101316]">
                Price: Low to High
              </option>
              <option value="price-desc" className="bg-[#101316]">
                Price: High to Low
              </option>
            </select>
          </div>
        </div>

        {/* Bottom All Products Compact Grid */}
        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-52 animate-pulse rounded-xl border border-[#472847] bg-[#2E1A2E]"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-[#472847] bg-[#2E1A2E] p-8 text-center text-sm text-[#D8CEE0]">
            No products found matching your filters.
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
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#472847]/60 bg-[#101316]">
                      <Link href={`/product/${p.id}`} className="block h-full w-full">
                        <img
                          src={p.images?.[0] || "/images/new-launch.png"}
                          alt={p.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </Link>
                      {discountPct > 0 && (
                        <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-[#2B0B3D]/95 px-1.5 py-0.5 text-[9px] font-bold text-[#F8F6FA]">
                          {discountPct}% OFF
                        </span>
                      )}

                      <div className="absolute right-1.5 top-1.5 flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleWishlist(p.id)}
                          aria-label={saved ? "Remove from Wishlist" : "Save to Wishlist"}
                          className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border backdrop-blur-md transition ${
                            saved
                              ? "border-rose-400 bg-rose-500/25 text-rose-400"
                              : "border-[#472847] bg-[#101316]/80 text-[#F8F6FA] hover:border-[#C4B8CC]"
                          }`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${saved ? "fill-rose-400" : ""}`} />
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
                      <span className="text-xs font-extrabold text-[#F8F6FA] sm:text-sm">
                        ₹{price.toLocaleString("en-IN")}
                      </span>
                      {mrp > price && (
                        <span className="text-[10px] text-[#C4B8CC]/70 line-through">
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
