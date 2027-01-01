"use client";

import { collection, doc, onSnapshot } from "firebase/firestore";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ShoppingBag,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { db } from "@/lib/firebase";
import { FIREWORKS_BOOKING_ENABLED, isFireworksProduct } from "@/lib/storeGuards";

type CatalogMode = "NORMAL" | "DROPSHIP" | "HYBRID";

interface VariantOption {
  label: string;
  stock: number;
}

interface ShelfProduct {
  id: string;
  name: string;
  title?: string;
  tagline?: string;
  subtitle?: string;
  category: string;
  price: number;
  salePrice?: number;
  mrp?: number;
  comparePrice?: number;
  badge?: string;
  image?: string;
  images?: string[];
  variants?: VariantOption[];
  showOnShelf?: boolean;
  active?: boolean;
  hidden?: boolean;
  fulfillmentType?: string;
}

export const ProductShelf3D = () => {
  const { addItem } = useCart();
  const [catalogMode, setCatalogMode] = useState<CatalogMode>("NORMAL");
  const [allProducts, setAllProducts] = useState<ShelfProduct[]>([]);
  const [normalHidden, setNormalHidden] = useState<Set<string>>(new Set());
  const [extraHidden, setExtraHidden] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [activeBook, setActiveBook] = useState<ShelfProduct | null>(null);
  const [pageIdx, setPageIdx] = useState(0);

  useEffect(() => {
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

    const unsubCats = onSnapshot(
      doc(db, "stats", "categories"),
      (snap) => {
        if (!snap.exists()) return;
        const items = (snap.data()?.items || {}) as Record<
          string,
          { slug?: string; active?: boolean }
        >;
        const hidden = new Set<string>();
        for (const [key, row] of Object.entries(items)) {
          if (row.active === false) {
            hidden.add((row.slug || key).replace(/^\//, ""));
          }
        }
        setNormalHidden(hidden);
      },
      () => {}
    );

    const unsubExtraCats = onSnapshot(
      doc(db, "stats", "dropship_categories"),
      (snap) => {
        if (!snap.exists()) return;
        const items = (snap.data()?.items || {}) as Record<
          string,
          { slug?: string; active?: boolean }
        >;
        const hidden = new Set<string>();
        for (const [key, row] of Object.entries(items)) {
          if (row.active === false) {
            hidden.add((row.slug || key).replace(/^\//, ""));
          }
        }
        setExtraHidden(hidden);
      },
      () => {}
    );

    const unsubProducts = onSnapshot(
      collection(db, "products"),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data() as Omit<ShelfProduct, "id">;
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
      unsubCats();
      unsubExtraCats();
      unsubProducts();
    };
  }, []);

  const books = useMemo(() => {
    return allProducts.filter((p) => {
      if (p.active === false || p.hidden === true) return false;
      if (p.showOnShelf !== true) return false;
      if (!FIREWORKS_BOOKING_ENABLED && isFireworksProduct(p)) return false;
      const isExtended =
        String(p.fulfillmentType || "NORMAL").toUpperCase() === "DROPSHIP";
      if (catalogMode === "NORMAL" && isExtended) return false;
      if (catalogMode === "DROPSHIP" && !isExtended) return false;
      if (isExtended ? extraHidden.has(p.category) : normalHidden.has(p.category)) {
        return false;
      }
      return true;
    });
  }, [allProducts, catalogMode, normalHidden, extraHidden]);

  const openBook = (book: ShelfProduct) => {
    setActiveBook(book);
    setPageIdx(0);
  };

  const handleAdd = (p: ShelfProduct) => {
    if (!FIREWORKS_BOOKING_ENABLED && isFireworksProduct(p)) return;
    const firstInStock = Array.isArray(p.variants)
      ? p.variants.find((v) => v.stock > 0)?.label
      : undefined;

    addItem({
      id: p.id,
      name: p.name,
      price: Number(p.price) || 0,
      variant: firstInStock,
      category: p.category,
    });
  };

  if (!loading && books.length === 0) return null;

  const activeImages =
    activeBook?.images && activeBook.images.length > 0
      ? activeBook.images
      : ["/images/new-launch.png"];

  return (
    <section className="w-full bg-[#101316] px-3 pb-4 pt-6 text-[#F8F6FA] sm:px-8 sm:pt-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-4 flex items-end justify-between gap-2">
          <h2 className="text-xl font-bold tracking-tight text-[#F8F6FA] sm:text-3xl">
            New Launch Items
          </h2>
        </div>

        {/* 3D Bookshelf Container */}
        <div className="relative rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-4 shadow-[0_10px_34px_rgba(43,11,61,0.35)] sm:p-6">
          {loading ? (
            <div className="flex gap-4 overflow-hidden py-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-56 w-36 shrink-0 animate-pulse rounded-r-xl bg-[#101316] sm:h-64 sm:w-44"
                />
              ))}
            </div>
          ) : (
            <div
              className="flex snap-x snap-proximity gap-4 overflow-x-auto scroll-smooth overscroll-x-contain pb-4 pt-2 touch-pan-x sm:gap-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              style={{
                perspective: "1200px",
                WebkitOverflowScrolling: "touch",
              }}
            >
              {books.map((book, idx) => {
                const cover = book.images?.[0] || "/images/new-launch.png";
                return (
                  <motion.button
                    key={book.id}
                    type="button"
                    aria-label={`Open ${book.name}`}
                    onClick={() => openBook(book)}
                    whileHover={{ y: -8, rotateY: -10, scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    className="group relative flex w-36 shrink-0 snap-start cursor-pointer flex-col overflow-hidden rounded-r-2xl rounded-l-sm border border-[#472847] bg-[#101316] text-left shadow-[8px_12px_24px_rgba(16,19,22,0.55)] transition-shadow hover:shadow-[12px_18px_32px_rgba(43,11,61,0.55)] sm:w-44"
                    style={{ transformStyle: "preserve-3d" }}
                  >
                    <span className="pointer-events-none absolute inset-y-0 left-0 z-10 w-2.5 bg-gradient-to-r from-black/45 via-white/10 to-transparent" />

                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#101316]">
                      <img
                        src={cover}
                        alt={book.name}
                        width={176}
                        height={235}
                        loading={idx < 2 ? "eager" : "lazy"}
                        decoding="async"
                        fetchPriority={idx === 0 ? "high" : "low"}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101316]/90 via-transparent to-transparent" />

                      {book.badge && (
                        <span className="absolute right-2 top-2 rounded-full border border-[#472847] bg-[#2B0B3D] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#F8F6FA] shadow">
                          {book.badge}
                        </span>
                      )}

                      <div className="absolute inset-x-0 bottom-0 p-3 pl-4">
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#D8CEE0]">
                          {book.category.replace(/-/g, " ")}
                        </p>
                        <h3 className="mt-0.5 line-clamp-2 text-xs font-bold leading-snug text-[#F8F6FA] sm:text-sm">
                          {book.name}
                        </h3>
                        <p className="mt-1 text-xs font-bold tabular-nums text-[#F8F6FA]">
                          ₹{Number(book.price || 0).toLocaleString("en-IN")}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between bg-[#2B0B3D] px-3 py-1.5 pl-4 text-[10px] font-bold text-[#F8F6FA]">
                      <span>Open Edition</span>
                      <span className="text-[#D8CEE0]">
                        {(book.images?.length || 1) > 1
                          ? `${book.images?.length} pages`
                          : "1 page"}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}

          <div className="mt-1 h-2.5 w-full rounded-full bg-gradient-to-b from-[#472847] to-[#101316]" />
        </div>
      </div>

      {/* Interactive Book Open & Page-Flip Modal */}
      <AnimatePresence>
        {activeBook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveBook(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#101316]/80 p-3 backdrop-blur-sm sm:p-6"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 16 }}
              onClick={(e) => e.stopPropagation()}
              className="relative grid w-full max-w-3xl overflow-hidden rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] text-[#F8F6FA] shadow-2xl md:grid-cols-12"
            >
              <button
                type="button"
                onClick={() => setActiveBook(null)}
                aria-label="Close book"
                className="absolute right-3 top-3 z-20 cursor-pointer rounded-full border border-[#472847] bg-[#101316]/90 p-1.5 text-[#F8F6FA] shadow hover:bg-[#2B0B3D]"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="relative flex flex-col justify-between bg-[#101316] p-4 sm:p-6 md:col-span-7">
                <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[#472847] bg-[#101316] p-2 shadow-inner">
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={`${activeBook.id}-${pageIdx}`}
                      src={activeImages[pageIdx] || activeImages[0]}
                      alt={`${activeBook.name} page ${pageIdx + 1}`}
                      initial={{ opacity: 0, rotateY: 25 }}
                      animate={{ opacity: 1, rotateY: 0 }}
                      exit={{ opacity: 0, rotateY: -25 }}
                      transition={{ duration: 0.28 }}
                      className="h-full w-full object-contain"
                    />
                  </AnimatePresence>

                  {activeImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous page"
                        onClick={() =>
                          setPageIdx(
                            (i) =>
                              (i - 1 + activeImages.length) %
                              activeImages.length
                          )
                        }
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-[#472847] bg-[#2E1A2E]/95 p-2 text-[#F8F6FA] shadow-md hover:bg-[#2B0B3D]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next page"
                        onClick={() =>
                          setPageIdx((i) => (i + 1) % activeImages.length)
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-[#472847] bg-[#2E1A2E]/95 p-2 text-[#F8F6FA] shadow-md hover:bg-[#2B0B3D]"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div
                    className="flex snap-x snap-proximity gap-1.5 overflow-x-auto scroll-smooth overscroll-x-contain touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                    style={{ WebkitOverflowScrolling: "touch" }}
                  >
                    {activeImages.map((img, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={`Select page ${i + 1}`}
                        onClick={() => setPageIdx(i)}
                        className={`h-11 w-11 shrink-0 snap-start cursor-pointer overflow-hidden rounded-lg border-2 bg-[#101316] p-0.5 transition ${
                          i === pageIdx
                            ? "border-[#C4B8CC]"
                            : "border-[#472847] opacity-60 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={img}
                          alt={`Page ${i + 1}`}
                          loading="lazy"
                          className="h-full w-full object-contain"
                        />
                      </button>
                    ))}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold text-[#D8CEE0]">
                    Page {pageIdx + 1} / {activeImages.length}
                  </span>
                </div>
              </div>

              <div className="flex flex-col justify-between p-5 sm:p-6 md:col-span-5">
                <div>
                  <span className="inline-block rounded-full border border-[#472847] bg-[#2B0B3D] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#F8F6FA]">
                    {activeBook.category.replace(/-/g, " ")}
                  </span>
                  <h3 className="mt-3 text-xl font-bold leading-snug text-[#F8F6FA]">
                    {activeBook.name}
                  </h3>
                  {activeBook.tagline && (
                    <p className="mt-2 text-xs leading-relaxed text-[#D8CEE0]">
                      {activeBook.tagline}
                    </p>
                  )}

                  <div className="mt-4 flex items-baseline gap-2 border-y border-[#472847] py-3">
                    <span className="text-2xl font-bold tabular-nums text-[#F8F6FA]">
                      ₹{Number(activeBook.price || 0).toLocaleString("en-IN")}
                    </span>
                    {activeBook.mrp && activeBook.mrp > activeBook.price && (
                      <span className="text-xs tabular-nums text-[#C4B8CC]/60 line-through">
                        ₹{Number(activeBook.mrp).toLocaleString("en-IN")}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      handleAdd(activeBook);
                      setActiveBook(null);
                    }}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] py-2.5 text-xs font-bold text-[#F8F6FA] transition hover:bg-[#3B1254]"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Add to Cart
                  </button>

                  <Link
                    href={`/product/${activeBook.id}`}
                    onClick={() => setActiveBook(null)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#472847] bg-[#101316] py-2.5 text-xs font-bold text-[#F8F6FA] transition hover:border-[#C4B8CC]"
                  >
                    View Full Details <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

export default ProductShelf3D;
