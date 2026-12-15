"use client";

import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { AnimatePresence, motion } from "framer-motion";
import { Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { db } from "@/lib/firebase";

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
  const [open, setOpen] = useState(false);
  const [queryText, setQueryText] = useState("");
  const [products, setProducts] = useState<SearchProduct[]>([]);
  const [hiddenSlugs, setHiddenSlugs] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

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
    if (open) {
      ensureLoaded();
      setTimeout(() => inputRef.current?.focus(), 140);
    }
  }, [open]);

  const clean = queryText.trim().toLowerCase();
  const matches = clean
    ? products
        .filter(
          (p) =>
            !hiddenSlugs.has(p.category) &&
            `${p.name} ${p.tagline || ""} ${p.category}`
              .toLowerCase()
              .includes(clean)
        )
        .slice(0, 8)
    : [];

  return (
    <>
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.9, rotate: -10 }}
        aria-label="Search products"
        className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#101316] text-[#F8F6FA] shadow-md transition hover:border-[#C4B8CC] sm:h-11 sm:w-11"
      >
        <Search className="h-4 w-4" />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 flex items-start justify-center bg-[#101316]/80 px-4 pt-16 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, y: -36, scaleY: 0.7, scaleX: 0.94 }}
              animate={{ opacity: 1, y: 0, scaleY: 1, scaleX: 1 }}
              exit={{ opacity: 0, y: -28, scaleY: 0.7, scaleX: 0.94 }}
              transition={{ type: "spring", stiffness: 250, damping: 24 }}
              style={{ transformOrigin: "top center" }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl overflow-hidden rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-3 text-[#F8F6FA] shadow-2xl"
            >
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#C4B8CC]" />
                <input
                  ref={inputRef}
                  type="text"
                  placeholder="Search Fashion, Electronics, Diwali Combos & New Launch..."
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] py-2.5 pl-10 pr-10 text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
                <button
                  type="button"
                  aria-label="Close search"
                  onClick={() => {
                    setQueryText("");
                    setOpen(false);
                  }}
                  className="absolute right-3 cursor-pointer text-[#C4B8CC] hover:text-[#F8F6FA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {clean && (
                <div className="mt-2 max-h-80 overflow-y-auto border-t border-[#472847] pt-2">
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
                          setOpen(false);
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
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default GlobalSearchBar;
