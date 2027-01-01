"use client";

import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatedSearchInput } from "@/components/ui/AnimatedSearchInput";
import { db } from "@/lib/firebase";
import {
  FIREWORKS_BOOKING_ENABLED,
  isFireworksProduct,
} from "@/lib/storeGuards";

interface SearchProduct {
  id: string;
  name: string;
  tagline?: string;
  category: string;
  price: number;
  images?: string[];
}

const CACHE_KEY = "lenka_all_products_search";
const CACHE_TTL_MS = 2 * 60 * 1000;

export const GlobalSearchBar = () => {
  const [expanded, setExpanded] = useState(false);
  const [queryText, setQueryText] = useState("");
  const [products, setProducts] = useState<SearchProduct[]>([]);
  const [hiddenSlugs, setHiddenSlugs] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const ensureLoaded = async () => {
    try {
      const catSnap = await getDoc(doc(db, "stats", "categories"));
      if (catSnap.exists()) {
        const items = (catSnap.data()?.items || {}) as Record<
          string,
          { slug?: string; active?: boolean }
        >;
        const hidden = new Set<string>();
        for (const [key, row] of Object.entries(items)) {
          if (row.active === false) {
            hidden.add((row.slug || key).replace(/^\//, ""));
          }
        }
        setHiddenSlugs(hidden);
      }
    } catch {
      // Ignore category fetch error
    }

    if (loaded || loading) return;
    setLoading(true);
    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as { ts: number; data: SearchProduct[] };
        if (Date.now() - parsed.ts < CACHE_TTL_MS && Array.isArray(parsed.data)) {
          setProducts(parsed.data);
          setLoaded(true);
          setLoading(false);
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
        ...(d.data() as Omit<SearchProduct, "id">),
      }));
      setProducts(list);
      setLoaded(true);
      try {
        sessionStorage.setItem(
          CACHE_KEY,
          JSON.stringify({ ts: Date.now(), data: list })
        );
      } catch {
        // Ignore quota errors
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (expanded) {
      ensureLoaded();
    }
  }, [expanded]);

  useEffect(() => {
    if (!expanded) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [expanded]);

  const clean = queryText.trim().toLowerCase();
  const matches = clean
    ? products
        .filter(
          (p) =>
            !hiddenSlugs.has(p.category) &&
            (FIREWORKS_BOOKING_ENABLED || !isFireworksProduct(p)) &&
            `${p.name} ${p.tagline || ""} ${p.category}`
              .toLowerCase()
              .includes(clean)
        )
        .slice(0, 8)
    : [];

  return (
    <div ref={wrapperRef} className="relative z-50">
      <AnimatedSearchInput
        value={queryText}
        onChange={setQueryText}
        placeholder="Search store..."
        collapsed={!expanded}
        onToggle={(nextCollapsed) => {
          setExpanded(!nextCollapsed);
          if (nextCollapsed) setQueryText("");
        }}
      />

      <AnimatePresence>
        {expanded && clean && (
          <motion.div
            initial={{ opacity: 0, y: -10, scaleY: 0.92 }}
            animate={{ opacity: 1, y: 0, scaleY: 1 }}
            exit={{ opacity: 0, y: -8, scaleY: 0.92 }}
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            style={{ transformOrigin: "top center" }}
            className="fixed inset-x-3 top-16 z-50 max-h-80 overflow-y-auto rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-2 text-[#F8F6FA] shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
          >
            {loading ? (
              <p className="p-3 text-xs text-[#C4B8CC]">Searching store...</p>
            ) : matches.length === 0 ? (
              <p className="p-3 text-xs text-[#C4B8CC]">
                No matching products found.
              </p>
            ) : (
              matches.map((p) => (
                <Link
                  key={p.id}
                  href={`/product/${p.id}`}
                  onClick={() => {
                    setQueryText("");
                    setExpanded(false);
                  }}
                  className="flex items-center justify-between gap-3 rounded-xl p-2.5 transition hover:bg-[#2B0B3D]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={p.images?.[0] || "/images/new-launch.png"}
                      alt={p.name}
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-lg border border-[#472847] bg-[#101316] object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#F8F6FA]">
                        {p.name}
                      </p>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-[#C4B8CC]">
                        {p.category.replace(/-/g, " ")}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-[#F8F6FA]">
                    ₹{Number(p.price || 0).toLocaleString("en-IN")}
                  </span>
                </Link>
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default GlobalSearchBar;
