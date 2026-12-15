"use client";

import { collection, getDocs } from "firebase/firestore";
import {
  ArrowRight,
  Flame,
  Headphones,
  LayoutGrid,
  Shirt,
  ShoppingBag,
  Tag,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { recordRecentlyViewed } from "@/components/product/RecentlyViewedStrip";
import { CATEGORIES } from "@/data/categories";
import { db } from "@/lib/firebase";

interface VariantOption {
  label: string;
  stock: number;
}

interface HomeProduct {
  id: string;
  name: string;
  tagline?: string;
  category: string;
  price: number;
  mrp?: number;
  badge?: string;
  images?: string[];
  variants?: VariantOption[];
}

interface CategoryConfig {
  slug: string;
  title: string;
  href: string;
  active: boolean;
  icon?: string;
}

const CACHE_KEY = "lenka_all_products_search";
const CAT_CACHE_KEY = "lenka_categories_config";
const CACHE_TTL_MS = 2 * 60 * 1000;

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
  const [products, setProducts] = useState<HomeProduct[]>([]);
  const [departments, setDepartments] = useState<CategoryConfig[]>(
    CATEGORIES.map((c) => ({
      slug: c.href.replace(/^\//, ""),
      title: c.title,
      href: c.href,
      active: true,
    }))
  );
  const [activeTab, setActiveTab] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadData = async () => {
      // Load Categories config (ON/OFF + Custom Categories)
      try {
        const cachedCats = sessionStorage.getItem(CAT_CACHE_KEY);
        let catRows: Array<{
          id: string;
          slug?: string;
          title?: string;
          href?: string;
          active?: boolean;
          icon?: string;
        }> = [];

        if (cachedCats) {
          const parsed = JSON.parse(cachedCats);
          if (Date.now() - parsed.ts < CACHE_TTL_MS && Array.isArray(parsed.data)) {
            catRows = parsed.data;
          }
        }

        if (catRows.length === 0) {
          const catSnap = await getDocs(collection(db, "categories"));
          catRows = catSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
          try {
            sessionStorage.setItem(
              CAT_CACHE_KEY,
              JSON.stringify({ ts: Date.now(), data: catRows })
            );
          } catch {
            // Ignore quota
          }
        }

        const baseMap = new Map<string, CategoryConfig>();
        for (const c of CATEGORIES) {
          const slug = c.href.replace(/^\//, "");
          baseMap.set(slug, { slug, title: c.title, href: c.href, active: true });
        }

        for (const row of catRows) {
          const slug = (row.slug || row.id).replace(/^\//, "");
          const existing = baseMap.get(slug);
          baseMap.set(slug, {
            slug,
            title: row.title || existing?.title || slug,
            href: row.href || existing?.href || `/shop?cat=${slug}`,
            active: row.active !== false,
            icon: row.icon,
          });
        }

        if (active) {
          setDepartments(Array.from(baseMap.values()).filter((d) => d.active));
        }
      } catch {
        // Fallback to default CATEGORIES
      }

      // Load Products
      try {
        const cached = sessionStorage.getItem(CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as { ts: number; data: HomeProduct[] };
          if (Date.now() - parsed.ts < CACHE_TTL_MS && Array.isArray(parsed.data)) {
            if (active) {
              setProducts(parsed.data);
              setLoading(false);
            }
            return;
          }
        }
      } catch {
        // Ignore storage errors
      }

      try {
        const snap = await getDocs(collection(db, "products"));
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<HomeProduct, "id">),
        }));
        if (active) {
          setProducts(list);
          setLoading(false);
        }
        try {
          sessionStorage.setItem(
            CACHE_KEY,
            JSON.stringify({ ts: Date.now(), data: list })
          );
        } catch {
          // Ignore quota
        }
      } catch {
        if (active) setLoading(false);
      }
    };

    loadData();
    return () => {
      active = false;
    };
  }, []);

  const visibleDepartments =
    activeTab === "all"
      ? departments
      : departments.filter((d) => d.slug === activeTab);

  const handleQuickAdd = (p: HomeProduct) => {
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

  return (
    <section
      id="categories"
      className="w-full bg-[#101316] px-3 py-6 text-[#F8F6FA] sm:px-8 sm:py-10"
    >
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Transparent Outlined Department Pills with Outer Symbols */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-[#2E1A2E] pb-3.5 no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold backdrop-blur-md transition sm:text-sm ${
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
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold backdrop-blur-md transition sm:text-sm ${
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

        {/* Compact Flipkart / Amazon Style Product Grid */}
        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5 sm:gap-3.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-52 animate-pulse rounded-xl border border-[#472847] bg-[#2E1A2E]"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-8">
            {visibleDepartments.map((dept) => {
              const deptProducts = products
                .filter((p) => p.category === dept.slug)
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
                          mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

                        return (
                          <div
                            key={p.id}
                            className="flex flex-col justify-between rounded-xl border border-[#472847] bg-[#2E1A2E] p-2 shadow-sm transition hover:border-[#C4B8CC]/60 sm:p-2.5"
                          >
                            <div>
                              <Link
                                href={`/product/${p.id}`}
                                className="relative block aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#472847]/60 bg-[#101316]"
                              >
                                <img
                                  src={p.images?.[0] || "/images/new-launch.png"}
                                  alt={p.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                                />
                                {discountPct > 0 && (
                                  <span className="absolute left-1.5 top-1.5 rounded-full bg-[#2B0B3D]/95 px-1.5 py-0.5 text-[9px] font-bold text-[#F8F6FA]">
                                    {discountPct}% OFF
                                  </span>
                                )}
                              </Link>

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
                              className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#472847] bg-[#2B0B3D] py-1.5 text-[11px] font-bold text-[#F8F6FA] transition hover:bg-[#3B1254]"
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
    </section>
  );
};
