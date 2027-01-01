"use client";

import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { ProductViewer3D } from "@/components/product/ProductViewer3D";
import { recordRecentlyViewed } from "@/components/product/RecentlyViewedStrip";
import { ShareProductButton } from "@/components/product/ShareProductButton";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { db } from "@/lib/firebase";
import {
  FIREWORKS_BOOKING_ENABLED,
  FIREWORKS_UNAVAILABLE_MESSAGE,
  FIREWORKS_UNAVAILABLE_TITLE,
} from "@/lib/storeGuards";

interface ComboItem {
  id: string;
  name: string;
  tagline: string;
  price: number;
  mrp: number;
  badge?: string;
  itemCount?: string;
  images: string[];
  items?: string[];
  accent: string;
}

export default function DiwaliKaDhamakaPage() {
  const { addItem, openDrawer } = useCart();
  const [liveProducts, setLiveProducts] = useState<ComboItem[]>([]);
  const [categoryActive, setCategoryActive] = useState(FIREWORKS_BOOKING_ENABLED);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!FIREWORKS_BOOKING_ENABLED) {
      setCategoryActive(false);
      return;
    }

    const unsubCat = onSnapshot(
      doc(db, "stats", "categories"),
      (snap) => {
        if (snap.exists()) {
          const item = snap.data()?.items?.["diwali-ka-dhamaka"];
          if (item && item.active === false) {
            setCategoryActive(false);
            return;
          }
        }
        setCategoryActive(true);
      },
      () => setCategoryActive(true)
    );

    const q = query(
      collection(db, "products"),
      where("category", "==", "diwali-ka-dhamaka")
    );
    const unsubProd = onSnapshot(q, (snap) => {
      const list: ComboItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: data.name || "Untitled",
          tagline: data.tagline || "",
          price: Number(data.price) || 0,
          mrp: Number(data.mrp) || Number(data.price) || 0,
          badge: data.badge || undefined,
          itemCount: data.itemCount || "DIWALI SPECIAL",
          images: Array.isArray(data.images) ? data.images : ["/images/diwali.png"],
          items: Array.isArray(data.items) ? data.items : [],
          accent: "#2B0B3D",
        };
      });
      setLiveProducts(list);
    });

    return () => {
      unsubCat();
      unsubProd();
    };
  }, []);

  const toggleItems = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const displayProducts = liveProducts.filter((c) =>
    `${c.name} ${c.tagline}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  if (!FIREWORKS_BOOKING_ENABLED || !categoryActive) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#101316] px-4 pb-24 text-center text-[#F8F6FA]">
        <div className="max-w-md rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-8 shadow-xl">
          <div className="mb-4 flex justify-center">
            <LenkaLogo compact />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
            Diwali Ka Dhamaka
          </p>
          <h1 className="mt-2 text-xl font-bold text-[#F8F6FA]">
            {FIREWORKS_UNAVAILABLE_TITLE}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#C4B8CC]">
            {FIREWORKS_UNAVAILABLE_MESSAGE}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/shop"
              className="rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-2.5 text-xs font-bold text-[#F8F6FA] transition hover:bg-[#3B1254]"
            >
              Browse Shop
            </Link>
            <Link
              href="/"
              className="rounded-full border border-[#472847] bg-[#101316] px-5 py-2.5 text-xs font-semibold text-[#C4B8CC] transition hover:text-[#F8F6FA]"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#101316] pb-24 text-[#F8F6FA] md:pb-12">
      <header className="sticky top-0 z-30 border-b-2 border-[#472847] bg-[#101316]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-8">
          <div className="flex items-center gap-3">
            <LenkaLogo compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#C4B8CC] transition-colors hover:text-[#F8F6FA] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              Home
            </Link>
          </div>
          <span className="rounded-full border border-[#472847] bg-[#2B0B3D] px-3 py-1 text-[10px] font-bold tracking-widest text-[#F8F6FA] sm:text-[11px]">
            DIWALI KA DHAMAKA
          </span>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-3 pt-5 sm:px-8 sm:pt-8">
        <div className="grid items-center gap-5 rounded-2xl border-2 border-[#472847] bg-gradient-to-br from-[#2B0B3D] via-[#2E1A2E] to-[#101316] p-5 text-[#F8F6FA] shadow-[0_12px_32px_rgba(43,11,61,0.35)] sm:rounded-3xl sm:p-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#C4B8CC] sm:text-xs">
              Sivakasi Direct • AP &amp; Telangana Only
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-4xl">
              Festive Cracker Combos
            </h1>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
              Hand-picked Sivakasi firework boxes packed for maximum value.
              Prepaid-only booking via UPI with UTR verification across Andhra
              Pradesh &amp; Telangana.
            </p>

            <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-[#F8F6FA] sm:text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#101316]/60 px-3 py-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                100% Genuine Sivakasi Stock
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#101316]/60 px-3 py-1">
                <Truck className="h-3.5 w-3.5 text-[#C4B8CC]" />
                AP &amp; Telangana Priority Supply
              </span>
            </div>
          </div>

          <div className="hidden lg:col-span-4 lg:block">
            <div className="relative mx-auto aspect-[4/3] max-w-[240px] overflow-hidden rounded-2xl border-2 border-[#472847] shadow-lg">
              <img
                src="/images/diwali.png"
                alt="Lenka Stores Diwali Ka Dhamaka Combo Boxes"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-6 max-w-7xl px-3 sm:mt-8 sm:px-8">
        <div className="mb-5 flex justify-end">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#C4B8CC] sm:h-4 sm:w-4" />
            <input
              type="text"
              placeholder="Search Diwali combos..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-full border border-[#472847] bg-[#2E1A2E] py-2 pl-9 pr-4 text-xs text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 shadow-sm outline-none focus:border-[#C4B8CC] sm:py-2.5 sm:pl-10 sm:text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
          {displayProducts.map((combo, idx) => {
            const isOpen = !!expanded[combo.id];
            const hasItems = Array.isArray(combo.items) && combo.items.length > 0;
            const discountPct =
              combo.mrp > combo.price
                ? Math.round(((combo.mrp - combo.price) / combo.mrp) * 100)
                : 0;

            return (
              <motion.div
                key={combo.id}
                id={`product-${combo.id}`}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: idx * 0.05 }}
                className="relative flex flex-col justify-between rounded-xl border-2 border-[#472847] bg-[#2E1A2E] p-2.5 shadow-sm transition-all hover:border-[#C4B8CC]/60 hover:shadow-[0_8px_24px_rgba(43,11,61,0.35)] sm:rounded-2xl sm:p-3.5"
              >
                <div>
                  <div className="relative overflow-hidden rounded-lg border border-[#472847]/60 bg-[#101316] sm:rounded-xl">
                    <ProductViewer3D
                      images={combo.images}
                      alt={combo.name}
                      accent={combo.accent}
                    />
                    {combo.badge && (
                      <span className="absolute left-1.5 top-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-[#F8F6FA] sm:left-2.5 sm:top-2.5 sm:text-[10px]">
                        {combo.badge}
                      </span>
                    )}
                    <div className="absolute right-1.5 top-1.5 sm:right-2 sm:top-2">
                      <ShareProductButton
                        productId={combo.id}
                        productName={combo.name}
                        price={combo.price}
                        categoryPath="/diwali-ka-dhamaka"
                      />
                    </div>
                  </div>

                  <h2 className="mt-2.5 line-clamp-2 text-xs font-bold leading-snug text-[#F8F6FA] sm:mt-3 sm:text-sm">
                    {combo.name}
                  </h2>
                  {combo.tagline && (
                    <p className="mt-0.5 line-clamp-1 text-[10px] text-[#C4B8CC] sm:text-xs">
                      {combo.tagline}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
                    <span className="text-sm font-bold tabular-nums text-[#F8F6FA] sm:text-base">
                      ₹{combo.price.toLocaleString("en-IN")}
                    </span>
                    {combo.mrp > combo.price && (
                      <span className="text-[10px] tabular-nums text-[#C4B8CC]/55 line-through sm:text-xs">
                        ₹{combo.mrp.toLocaleString("en-IN")}
                      </span>
                    )}
                    {discountPct > 0 && (
                      <span className="text-[10px] font-bold tabular-nums text-[#10B981]">
                        {discountPct}% off
                      </span>
                    )}
                  </div>

                  {hasItems && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleItems(combo.id)}
                        className="mt-2 flex w-full cursor-pointer items-center justify-between rounded-lg border border-[#472847] bg-[#101316] px-2.5 py-1.5 text-[10px] font-semibold text-[#F8F6FA] hover:border-[#C4B8CC] sm:text-xs"
                      >
                        <span>{isOpen ? "Hide" : "Box"} Contents</span>
                        {isOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {isOpen && (
                        <ul className="mt-2 space-y-1 border-t border-[#472847] pt-2 text-[10px] text-[#C4B8CC] sm:text-xs">
                          {combo.items!.map((item) => (
                            <li key={item} className="flex items-start gap-1.5">
                              <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    recordRecentlyViewed({
                      id: combo.id,
                      name: combo.name,
                      price: combo.price,
                      category: "diwali-ka-dhamaka",
                      image: combo.images?.[0],
                    });
                    addItem({
                      id: combo.id,
                      name: combo.name,
                      price: combo.price,
                      category: "diwali-ka-dhamaka",
                    });
                    openDrawer();
                  }}
                  className="mt-2.5 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] py-1.5 text-[11px] font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] sm:mt-3 sm:py-2 sm:text-xs"
                >
                  <ShoppingBag className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  Add to Cart
                </button>
              </motion.div>
            );
          })}
        </div>

        <p className="mt-8 text-center text-[11px] text-[#C4B8CC]/80 sm:text-xs">
          Pre-booking is strictly for buyers aged 18+ in compliance with
          applicable fireworks safety and transport guidelines across Andhra
          Pradesh &amp; Telangana. Prepaid UPI orders only.
        </p>
      </section>
    </main>
  );
}
