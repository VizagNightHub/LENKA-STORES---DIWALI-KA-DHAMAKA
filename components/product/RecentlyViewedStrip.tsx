"use client";

import { collection, doc, onSnapshot } from "firebase/firestore";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/firebase";
import { FIREWORKS_BOOKING_ENABLED, isFireworksProduct } from "@/lib/storeGuards";

export interface RecentProductItem {
  id: string;
  name: string;
  price: number;
  category: string;
  image?: string;
}

type CatalogMode = "NORMAL" | "DROPSHIP" | "HYBRID";

interface LiveProductMeta {
  active: boolean;
  fulfillmentType: string;
  name?: string;
  price?: number;
  category?: string;
}

const RECENT_KEY = "lenka_recently_viewed";

export function recordRecentlyViewed(item: RecentProductItem) {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list: RecentProductItem[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((x) => x.id !== item.id);
    // Store up to 12 so switching modes still shows matching recent items
    const updated = [item, ...filtered].slice(0, 12);
    localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

export const RecentlyViewedStrip = () => {
  const [rawItems, setRawItems] = useState<RecentProductItem[]>([]);
  const [catalogMode, setCatalogMode] = useState<CatalogMode | null>(null);
  const [productsMap, setProductsMap] = useState<
    Record<string, LiveProductMeta> | null
  >(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRawItems(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (rawItems.length === 0) return;

    const unsubControls = onSnapshot(
      doc(db, "stats", "store_controls"),
      (snap) => {
        const d = snap.exists()
          ? (snap.data() as { catalogMode?: string })
          : undefined;
        const mode = String(d?.catalogMode || "NORMAL").toUpperCase();
        if (mode === "DROPSHIP" || mode === "HYBRID" || mode === "NORMAL") {
          setCatalogMode(mode);
        } else {
          setCatalogMode("NORMAL");
        }
      },
      () => setCatalogMode("NORMAL")
    );

    const unsubProducts = onSnapshot(
      collection(db, "products"),
      (snap) => {
        const map: Record<string, LiveProductMeta> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as {
            active?: boolean;
            fulfillmentType?: string;
            name?: string;
            title?: string;
            salePrice?: number;
            price?: number;
            category?: string;
          };
          map[d.id] = {
            active: data.active !== false,
            fulfillmentType: String(data.fulfillmentType || "").toUpperCase(),
            name: data.name || data.title,
            price:
              typeof data.salePrice === "number"
                ? data.salePrice
                : typeof data.price === "number"
                  ? data.price
                  : undefined,
            category: data.category,
          };
        });
        setProductsMap(map);
      },
      () => setProductsMap({})
    );

    return () => {
      unsubControls();
      unsubProducts();
    };
  }, [rawItems.length]);

  const items = useMemo(() => {
    if (rawItems.length === 0 || !catalogMode || !productsMap) return [];

    return rawItems
      .map((item) => {
        const live = productsMap[item.id];
        if (!live) return null; // Deleted product
        if (!live.active) return null; // Hidden in Admin
        if (
          !FIREWORKS_BOOKING_ENABLED &&
          isFireworksProduct({
            category: live.category || item.category,
            name: live.name || item.name,
          })
        ) {
          return null;
        }

        const isDropship = live.fulfillmentType === "DROPSHIP";
        if (catalogMode === "DROPSHIP" && !isDropship) return null;
        if (catalogMode === "NORMAL" && isDropship) return null;

        return {
          ...item,
          name: live.name || item.name,
          price: live.price ?? item.price,
          category: live.category || item.category,
        };
      })
      .filter((x): x is RecentProductItem => x !== null)
      .slice(0, 4);
  }, [rawItems, catalogMode, productsMap]);

  if (items.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 pb-16 pt-4 sm:px-8">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C4B8CC]">
          Recently Viewed
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => (
          <Link
            key={item.id}
            href={`/${item.category}#product-${item.id}`}
            className="flex items-center gap-3 rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-3 shadow-sm transition hover:border-[#C4B8CC]"
          >
            <img
              src={item.image || "/images/new-launch.png"}
              alt={item.name}
              className="h-12 w-12 shrink-0 rounded-xl border border-[#472847] bg-[#101316] object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#F8F6FA]">{item.name}</p>
              <p className="text-xs font-semibold tabular-nums text-[#C4B8CC]">
                ₹{Number(item.price || 0).toLocaleString("en-IN")}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
};

export default RecentlyViewedStrip;
