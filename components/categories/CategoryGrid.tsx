"use client";

import { collection, doc, onSnapshot } from "firebase/firestore";
import {
  ArrowRight,
  Eye,
  Flame,
  Headphones,
  Heart,
  LayoutGrid,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Tag,
  Truck,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import {
  ProductQuickViewModal,
  QuickViewProduct,
  readWishlist,
  toggleWishlistStorage,
} from "@/components/product/ProductQuickViewModal";
import { recordRecentlyViewed } from "@/components/product/RecentlyViewedStrip";
import { CATEGORIES } from "@/data/categories";
import { db } from "@/lib/firebase";
import {
  categoriesMatch,
  FIREWORKS_BOOKING_ENABLED,
  isFireworksCategory,
  isFireworksProduct,
} from "@/lib/storeGuards";

type CatalogMode = "NORMAL" | "DROPSHIP" | "HYBRID";

interface VariantOption {
  label: string;
  stock: number;
}

interface HomeProduct {
  id: string;
  name: string;
  title?: string;
  tagline?: string;
  subtitle?: string;
  description?: string;
  category: string;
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

export function CategorySymbol({ slug, icon }: { slug: string; icon?: string }) {
  if (icon) {
    return <span className="text-sm leading-none">{icon}</span>;
  }
  switch (slug) {
    case "fashion-wear":
      return <Shirt className="h-3.5 w-3.5 shrink-0" />;
    case "diwali-ka-dhamaka":
      return <Flame className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
    case "electronics":
      return <Headphones className="h-3.5 w-3.5 shrink-0" />;
    case "new-launch":
      return (
        <span className="text-sm leading-none" aria-hidden="true">
          🤫
        </span>
      );
    default:
      return <Tag className="h-3.5 w-3.5 shrink-0" />;
  }
}

export const CategoryGrid = () => {
  const { addItem } = useCart();
  const [catalogMode, setCatalogMode] = useState<CatalogMode>("NORMAL");
  const [allProducts, setAllProducts] = useState<HomeProduct[]>([]);
  const [normalCatItems, setNormalCatItems] = useState<
    Record<string, RawCategoryDoc>
  >({});
  const [extraCatItems, setExtraCatItems] = useState<
    Record<string, RawCategoryDoc>
  >({});
  const [activeTab, setActiveTab] = useState<string>("all");
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [quickViewProduct, setQuickViewProduct] =
    useState<QuickViewProduct | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setWishlist(readWishlist());
    const syncWishlist = () => setWishlist(readWishlist());
    window.addEventListener("lenka-wishlist-updated", syncWishlist);

    const unsubMode = onSnapshot(
      doc(db, "stats", "store_controls"),
      (snap) => {
        if (!snap.exists()) return;
        const m = String(snap.data()?.catalogMode || "NORMAL").toUpperCase();
        if (m === "NORMAL" || m === "DROPSHIP" || m === "HYBRID") {
          setCatalogMode(m);
        }
      },
      () => {}
    );

    const unsubNormalCats = onSnapshot(
      doc(db, "stats", "categories"),
      (catSnap) => {
        if (!catSnap.exists()) return;
        setNormalCatItems(
          (catSnap.data()?.items || {}) as Record<string, RawCategoryDoc>
        );
      },
      () => {}
    );

    const unsubExtraCats = onSnapshot(
      doc(db, "stats", "dropship_categories"),
      (catSnap) => {
        if (!catSnap.exists()) return;
        setExtraCatItems(
          (catSnap.data()?.items || {}) as Record<string, RawCategoryDoc>
        );
      },
      () => {}
    );

    const unsubProducts = onSnapshot(
      collection(db, "products"),
      (snap) => {
        const list: HomeProduct[] = snap.docs.map((d) => {
          const data = d.data() as Omit<HomeProduct, "id">;
          const resolvedImages =
            Array.isArray(data.images) && data.images.length > 0
              ? data.images
              : data.image
                ? [data.image]
                : [];
          return {
            ...data,
            id: d.id,
            name: String(data.name || data.title || "Product"),
            tagline: data.tagline || data.subtitle || "",
            price: Number(data.salePrice ?? data.price ?? 0),
            mrp: Number(data.comparePrice ?? data.mrp ?? 0),
            images: resolvedImages,
          };
        });
        setAllProducts(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => {
      unsubMode();
      unsubNormalCats();
      unsubExtraCats();
      unsubProducts();
      window.removeEventListener("lenka-wishlist-updated", syncWishlist);
    };
  }, []);

  const departments = useMemo(() => {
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

    return Array.from(baseMap.values()).filter(
      (d) =>
        d.active &&
        (FIREWORKS_BOOKING_ENABLED || !isFireworksCategory(d.slug))
    );
  }, [catalogMode, normalCatItems, extraCatItems]);

  const products = useMemo(() => {
    return allProducts.filter((p) => {
      if (p.active === false || p.hidden === true) return false;
      if (!FIREWORKS_BOOKING_ENABLED && isFireworksProduct(p)) return false;
      const isExtended =
        String(p.fulfillmentType || "NORMAL").toUpperCase() === "DROPSHIP";
      if (catalogMode === "NORMAL" && isExtended) return false;
      if (catalogMode === "DROPSHIP" && !isExtended) return false;
      return true;
    });
  }, [allProducts, catalogMode]);

  useEffect(() => {
    if (
      activeTab !== "all" &&
      !departments.some((d) => d.slug === activeTab)
    ) {
      setActiveTab("all");
    }
  }, [departments, activeTab]);

  const visibleDepartments =
    activeTab === "all"
      ? departments
      : departments.filter((d) => d.slug === activeTab);

  const handleQuickAdd = (p: HomeProduct) => {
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
    <section
      id="categories"
      className="w-full bg-[#101316] px-3 py-6 text-[#F8F6FA] sm:px-8 sm:py-10"
    >
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Sleek Trust & Delivery Strip */}
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl border border-[#472847]/70 bg-[#2E1A2E]/45 px-4 py-2.5 text-[11px] font-semibold tracking-wide text-[#D8CEE0] sm:text-xs">
          <span className="inline-flex items-center gap-1.5">
            <Truck className="h-3.5 w-3.5 text-emerald-400" />
            Fast Dispatch · AP, TS &amp; Pan-India
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#C4B8CC]" />
            100% Genuine Lenka Stores
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            Instant UPI Checkout
          </span>
        </div>

        {/* Transparent Outlined Department Pills with Outer Symbols */}
        {departments.length > 0 && (
          <div
            className="flex snap-x snap-proximity items-center gap-2 overflow-x-auto scroll-smooth overscroll-x-contain border-b border-[#2E1A2E] pb-3.5 touch-pan-x no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            <button
              type="button"
              onClick={() => setActiveTab("all")}
              className={`inline-flex shrink-0 snap-start cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold backdrop-blur-md transition sm:text-sm ${
                activeTab === "all"
                  ? "border-[#C4B8CC] bg-[#2B0B3D]/80 text-[#F8F6FA] shadow-[0_0_16px_rgba(43,11,61,0.55)]"
                  : "border-[#472847] bg-transparent text-[#D8CEE0] hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
              <span>All Departments</span>
            </button>

            {departments.map((dept) => (
              <button
                key={dept.slug}
                type="button"
                onClick={() => setActiveTab(dept.slug)}
                className={`inline-flex shrink-0 snap-start cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold backdrop-blur-md transition sm:text-sm ${
                  activeTab === dept.slug
                    ? "border-[#C4B8CC] bg-[#2B0B3D]/80 text-[#F8F6FA] shadow-[0_0_16px_rgba(43,11,61,0.55)]"
                    : "border-[#472847] bg-transparent text-[#D8CEE0] hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
                }`}
              >
                <CategorySymbol slug={dept.slug} icon={dept.icon} />
                <span>{dept.title}</span>
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5 sm:gap-3.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-52 animate-pulse rounded-xl border border-[#472847] bg-[#2E1A2E]"
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl border border-[#472847] bg-[#2E1A2E]/60 p-8 text-center text-sm text-[#D8CEE0]">
            Fresh collections launching soon at <strong>LENKA STORES</strong>.
            Check back shortly!
          </div>
        ) : (
          <div className="space-y-8">
            {visibleDepartments.map((dept) => {
              const deptProducts = products
                .filter((p) => categoriesMatch(p.category, dept.slug))
                .slice(0, activeTab === "all" ? 5 : 10);

              if (deptProducts.length === 0 && activeTab === "all") return null;

              return (
                <div key={dept.slug} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#F8F6FA] sm:text-xl">
                      <CategorySymbol slug={dept.slug} icon={dept.icon} />
                      <span>{dept.title}</span>
                    </h2>
                    <Link
                      href={dept.href}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#D8CEE0] hover:text-[#F8F6FA] hover:underline"
                    >
                      View All <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {deptProducts.length === 0 ? (
                    <div className="rounded-xl border border-[#472847] bg-[#2E1A2E]/70 p-5 text-center text-xs text-[#D8CEE0]">
                      New drops coming soon in {dept.title}.{" "}
                      <Link
                        href={dept.href}
                        className="font-bold text-[#F8F6FA] underline"
                      >
                        Open Department →
                      </Link>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-3">
                      {deptProducts.map((p) => {
                        const mrp = Number(p.mrp || 0);
                        const price = Number(p.price || 0);
                        const discountPct =
                          mrp > price
                            ? Math.round(((mrp - price) / mrp) * 100)
                            : 0;
                        const saved = wishlist.includes(p.id);

                        return (
                          <div
                            key={p.id}
                            className="card-spotlight group flex flex-col justify-between rounded-xl border border-[#472847] bg-[#2E1A2E] p-2 shadow-sm sm:p-2.5"
                          >
                            <div>
                              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#472847]/60 bg-[#101316]">
                                <Link
                                  href={`/product/${p.id}`}
                                  className="block h-full w-full"
                                >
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
                                    aria-label={
                                      saved
                                        ? "Remove from Wishlist"
                                        : "Save to Wishlist"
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
                              onClick={() => handleQuickAdd(p)}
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
    </section>
  );
};
