"use client";

import { collection, getDocs } from "firebase/firestore";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ShoppingBag,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { db } from "@/lib/firebase";

interface VariantOption {
  label: string;
  stock: number;
}

interface ShelfProduct {
  id: string;
  name: string;
  tagline?: string;
  category: string;
  price: number;
  mrp?: number;
  badge?: string;
  images?: string[];
  variants?: VariantOption[];
  showOnShelf?: boolean;
}

const CACHE_KEY = "lenka_all_products_search";
const CACHE_TTL_MS = 2 * 60 * 1000;

export const ProductShelf3D = () => {
  const { addItem } = useCart();
  const [books, setBooks] = useState<ShelfProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeBook, setActiveBook] = useState<ShelfProduct | null>(null);
  const [pageIdx, setPageIdx] = useState(0);

  useEffect(() => {
    let active = true;

    const loadShelf = async () => {
      const applyList = (all: ShelfProduct[]) => {
        const pinned = all.filter((p) => p.showOnShelf === true);
        const selected = (pinned.length > 0 ? pinned : all).slice(0, 7);
        if (active) {
          setBooks(selected);
          setLoading(false);
        }
      };

      try {
        const cached = sessionStorage.getItem(CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as {
            ts: number;
            data: ShelfProduct[];
          };
          if (
            Date.now() - parsed.ts < CACHE_TTL_MS &&
            Array.isArray(parsed.data)
          ) {
            applyList(parsed.data);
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
          ...(d.data() as Omit<ShelfProduct, "id">),
        }));
        applyList(list);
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

    loadShelf();
    return () => {
      active = false;
    };
  }, []);

  const openBook = (book: ShelfProduct) => {
    setActiveBook(book);
    setPageIdx(0);
  };

  const handleAdd = (p: ShelfProduct) => {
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
    <section className="w-full bg-[#F8FAF9] px-3 pb-4 pt-6 text-[#0B2219] sm:px-8 sm:pt-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-4 flex items-end justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-[#0B5D3B] sm:text-xs">
              <BookOpen className="h-3.5 w-3.5" />
              Interactive Lookbook
            </p>
            <h2 className="mt-0.5 text-xl font-bold tracking-tight text-[#0B2219] sm:text-3xl">
              Featured Editions Shelf
            </h2>
          </div>
          <span className="text-[11px] font-medium text-[#4A5D54] sm:text-xs">
            Tap any book to flip pages →
          </span>
        </div>

        {/* 3D Bookshelf Container */}
        <div className="relative rounded-3xl border border-[#DCE5DF] bg-white p-4 shadow-[0_8px_30px_rgba(11,59,43,0.06)] sm:p-6">
          {loading ? (
            <div className="flex gap-4 overflow-hidden py-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-56 w-36 shrink-0 animate-pulse rounded-r-xl bg-[#EDF5F0] sm:h-64 sm:w-44"
                />
              ))}
            </div>
          ) : (
            <div
              className="flex gap-4 overflow-x-auto pb-4 pt-2 sm:gap-6"
              style={{ perspective: "1200px" }}
            >
              {books.map((book, idx) => {
                const cover = book.images?.[0] || "/images/new-launch.png";
                return (
                  <motion.button
                    key={book.id}
                    type="button"
                    onClick={() => openBook(book)}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    whileHover={{ y: -10, rotateY: -12, scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    className="group relative flex w-36 shrink-0 cursor-pointer flex-col overflow-hidden rounded-r-2xl rounded-l-sm border border-[#DCE5DF] bg-[#0B3B2B] text-left shadow-[8px_12px_24px_rgba(11,34,25,0.18)] transition-shadow hover:shadow-[12px_18px_32px_rgba(11,93,59,0.28)] sm:w-44"
                    style={{ transformStyle: "preserve-3d" }}
                  >
                    {/* Book Spine Highlight */}
                    <span className="pointer-events-none absolute inset-y-0 left-0 z-10 w-2.5 bg-gradient-to-r from-black/35 via-white/15 to-transparent" />

                    {/* Cover Image */}
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#EDF5F0]">
                      <img
                        src={cover}
                        alt={book.name}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B2219]/85 via-transparent to-transparent" />

                      {book.badge && (
                        <span className="absolute right-2 top-2 rounded-full bg-[#0B5D3B] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow">
                          {book.badge}
                        </span>
                      )}

                      <div className="absolute inset-x-0 bottom-0 p-3 pl-4">
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#A7F3D0]">
                          {book.category.replace(/-/g, " ")}
                        </p>
                        <h3 className="mt-0.5 line-clamp-2 text-xs font-bold leading-snug text-white sm:text-sm">
                          {book.name}
                        </h3>
                        <p className="mt-1 text-xs font-bold text-[#A7F3D0]">
                          ₹{Number(book.price || 0).toLocaleString("en-IN")}
                        </p>
                      </div>
                    </div>

                    {/* Ribbon / Page Edge Bottom */}
                    <div className="flex items-center justify-between bg-[#F8FAF9] px-3 py-1.5 pl-4 text-[10px] font-bold text-[#0B5D3B]">
                      <span>Open Edition</span>
                      <span>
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

          {/* Clean Shelf Ledge */}
          <div className="mt-1 h-2.5 w-full rounded-full bg-gradient-to-b from-[#DCE5DF] to-[#EDF5F0]" />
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2219]/70 p-3 backdrop-blur-sm sm:p-6"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 16 }}
              onClick={(e) => e.stopPropagation()}
              className="relative grid w-full max-w-3xl overflow-hidden rounded-3xl border border-[#DCE5DF] bg-white shadow-2xl md:grid-cols-12"
            >
              <button
                type="button"
                onClick={() => setActiveBook(null)}
                aria-label="Close book"
                className="absolute right-3 top-3 z-20 cursor-pointer rounded-full bg-white/90 p-1.5 text-[#0B2219] shadow hover:bg-[#0B5D3B] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Left Page: Flipping Image Gallery */}
              <div className="relative flex flex-col justify-between bg-[#F8FAF9] p-4 sm:p-6 md:col-span-7">
                <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[#DCE5DF] bg-white shadow-inner">
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={`${activeBook.id}-${pageIdx}`}
                      src={activeImages[pageIdx] || activeImages[0]}
                      alt={`${activeBook.name} page ${pageIdx + 1}`}
                      initial={{ opacity: 0, rotateY: 25 }}
                      animate={{ opacity: 1, rotateY: 0 }}
                      exit={{ opacity: 0, rotateY: -25 }}
                      transition={{ duration: 0.28 }}
                      className="h-full w-full object-cover"
                    />
                  </AnimatePresence>

                  {activeImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setPageIdx(
                            (i) =>
                              (i - 1 + activeImages.length) %
                              activeImages.length
                          )
                        }
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-white/90 p-2 text-[#0B5D3B] shadow-md hover:bg-[#0B5D3B] hover:text-white"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPageIdx((i) => (i + 1) % activeImages.length)
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-white/90 p-2 text-[#0B5D3B] shadow-md hover:bg-[#0B5D3B] hover:text-white"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>

                {/* Page Thumbnails / Flip Indicator */}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex gap-1.5 overflow-x-auto">
                    {activeImages.map((img, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPageIdx(i)}
                        className={`h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition ${
                          i === pageIdx
                            ? "border-[#0B5D3B]"
                            : "border-transparent opacity-60 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={img}
                          alt={`Page ${i + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold text-[#4A5D54]">
                    Page {pageIdx + 1} / {activeImages.length}
                  </span>
                </div>
              </div>

              {/* Right Page: Product Info & Actions */}
              <div className="flex flex-col justify-between p-5 sm:p-6 md:col-span-5">
                <div>
                  <span className="inline-block rounded-full bg-[#EDF5F0] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#0B5D3B]">
                    {activeBook.category.replace(/-/g, " ")}
                  </span>
                  <h3 className="mt-3 text-xl font-bold leading-snug text-[#0B2219]">
                    {activeBook.name}
                  </h3>
                  {activeBook.tagline && (
                    <p className="mt-2 text-xs leading-relaxed text-[#4A5D54]">
                      {activeBook.tagline}
                    </p>
                  )}

                  <div className="mt-4 flex items-baseline gap-2 border-y border-[#E6ECE8] py-3">
                    <span className="text-2xl font-bold text-[#0B5D3B]">
                      ₹{Number(activeBook.price || 0).toLocaleString("en-IN")}
                    </span>
                    {activeBook.mrp && activeBook.mrp > activeBook.price && (
                      <span className="text-xs text-[#4A5D54]/55 line-through">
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
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0B5D3B] py-2.5 text-xs font-bold text-white transition hover:bg-[#08472D]"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Add to Cart
                  </button>

                  <Link
                    href={`/product/${activeBook.id}`}
                    onClick={() => setActiveBook(null)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#DCE5DF] bg-[#F8FAF9] py-2.5 text-xs font-bold text-[#0B2219] transition hover:border-[#0B5D3B] hover:text-[#0B5D3B]"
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
