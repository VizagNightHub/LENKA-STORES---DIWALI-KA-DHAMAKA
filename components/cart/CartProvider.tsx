"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, GripHorizontal, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  FIREWORKS_BOOKING_ENABLED,
  FIREWORKS_UNAVAILABLE_TITLE,
  isFireworksProduct,
} from "@/lib/storeGuards";

export interface GlobalCartItem {
  id: string;
  name: string;
  price: number;
  qty: number;
  category?: string;
  variant?: string;
}

interface CartContextValue {
  items: GlobalCartItem[];
  addItem: (item: Omit<GlobalCartItem, "qty">) => void;
  updateQty: (id: string, variant: string | undefined, delta: number) => void;
  clearCart: () => void;
  openDrawer: () => void;
}

const HIDE_FLOATING_CART_PREFIXES = [
  "/lenka-ops-d27",
  "/checkout",
  "/account",
  "/cart",
  "/help",
  "/about",
  "/privacy",
  "/terms",
  "/contact",
  "/track-order",
];

const CartContext = createContext<CartContextValue | null>(null);

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
};

export const CartProvider = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  const router = useRouter();
  const [items, setItems] = useState<GlobalCartItem[]>([]);
  const [open, setOpen] = useState(false);
  const [pillDismissed, setPillDismissed] = useState(false);
  const [goingCheckout, setGoingCheckout] = useState(false);
  const [toastName, setToastName] = useState<string | null>(null);
  const [blockedToast, setBlockedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggedRef = useRef(false);

  useEffect(() => {
    const syncFromStorage = () => {
      try {
        const raw = localStorage.getItem("lenka_d27_cart");
        setItems(raw ? JSON.parse(raw) : []);
      } catch {
        setItems([]);
      }
    };

    syncFromStorage();
    window.addEventListener("storage", syncFromStorage);
    return () => window.removeEventListener("storage", syncFromStorage);
  }, []);

  useEffect(() => {
    setOpen(false);
    setGoingCheckout(false);
  }, [pathname]);

  useEffect(() => {
    if (open) {
      router.prefetch("/checkout");
    }
  }, [open, router]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const persist = (next: GlobalCartItem[]) => {
    setItems(next);
    try {
      localStorage.setItem("lenka_d27_cart", JSON.stringify(next));
      window.dispatchEvent(new Event("storage"));
    } catch {
      // Ignore storage quota / private mode
    }
  };

  const showAddedToast = (name: string) => {
    setBlockedToast(null);
    setToastName(name);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastName(null), 2200);
  };

  const showBlockedToast = (msg: string) => {
    setToastName(null);
    setBlockedToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setBlockedToast(null), 3200);
  };

  const addItem = (item: Omit<GlobalCartItem, "qty">) => {
    if (!FIREWORKS_BOOKING_ENABLED && isFireworksProduct(item)) {
      showBlockedToast(`Fireworks ${FIREWORKS_UNAVAILABLE_TITLE.toLowerCase()}`);
      return;
    }
    setPillDismissed(false);
    const idx = items.findIndex(
      (i) => i.id === item.id && (i.variant || "") === (item.variant || "")
    );
    if (idx >= 0) {
      const copy = [...items];
      copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
      persist(copy);
    } else {
      persist([...items, { ...item, qty: 1 }]);
    }
    showAddedToast(item.name);
  };

  const updateQty = (id: string, variant: string | undefined, delta: number) => {
    const next = items
      .map((i) =>
        i.id === id && (i.variant || "") === (variant || "")
          ? { ...i, qty: i.qty + delta }
          : i
      )
      .filter((i) => i.qty > 0);
    persist(next);
  };

  const clearCart = () => persist([]);

  const hasBlockedFireworks =
    !FIREWORKS_BOOKING_ENABLED && items.some((i) => isFireworksProduct(i));

  const handleProceedToCheckout = () => {
    if (goingCheckout || hasBlockedFireworks) return;
    setGoingCheckout(true);
    router.push("/checkout");
  };

  const totalCount = items.reduce((s, i) => s + i.qty, 0);
  const totalAmount = items.reduce((s, i) => s + i.price * i.qty, 0);
  const hideFloatingBar = HIDE_FLOATING_CART_PREFIXES.some((prefix) =>
    pathname?.startsWith(prefix)
  );

  return (
    <CartContext.Provider
      value={{ items, addItem, updateQty, clearCart, openDrawer: () => setOpen(true) }}
    >
      {children}

      {/* Smooth Added-to-Cart Toast */}
      <AnimatePresence>
        {toastName && !hideFloatingBar && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
            className="fixed left-1/2 top-4 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D]/95 px-4 py-2 text-xs font-bold text-[#F8F6FA] shadow-[0_10px_28px_rgba(0,0,0,0.55)] backdrop-blur-xl"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="max-w-[200px] truncate">{toastName} added</span>
            <button
              type="button"
              onClick={() => {
                setToastName(null);
                setOpen(true);
              }}
              className="ml-1 shrink-0 cursor-pointer rounded-full bg-[#F8F6FA] px-2.5 py-0.5 text-[10px] font-extrabold text-[#2B0B3D]"
            >
              View
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Blocked Item Toast */}
      <AnimatePresence>
        {blockedToast && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: -20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
            className="fixed left-1/2 top-4 z-[60] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-amber-400/50 bg-[#2E1A2E]/95 px-4 py-2 text-xs font-bold text-amber-200 shadow-[0_10px_28px_rgba(0,0,0,0.55)] backdrop-blur-xl"
          >
            <span className="truncate">{blockedToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Draggable & Dismissible Floating Cart Pill */}
      {totalCount > 0 && !hideFloatingBar && !pillDismissed && (
        <motion.div
          drag
          dragMomentum={false}
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          onDragStart={() => {
            draggedRef.current = true;
          }}
          onDragEnd={() => {
            setTimeout(() => {
              draggedRef.current = false;
            }, 80);
          }}
          className="fixed bottom-24 right-4 z-40 flex touch-none items-center gap-1.5 rounded-full border-2 border-[#472847] bg-[#2E1A2E]/95 p-1.5 pl-3 text-xs font-bold text-[#F8F6FA] shadow-[0_10px_30px_rgba(43,11,61,0.45)] backdrop-blur-md md:bottom-6 md:right-6"
        >
          <GripHorizontal className="h-3.5 w-3.5 shrink-0 cursor-grab text-[#C4B8CC]" />

          <button
            type="button"
            onClick={() => {
              if (!draggedRef.current) setOpen(true);
            }}
            className="flex cursor-pointer items-center gap-2 pr-1"
          >
            <ShoppingBag className="h-4 w-4 text-[#F8F6FA]" />
            <span>
              {totalCount} Item{totalCount > 1 ? "s" : ""} • ₹
              {totalAmount.toLocaleString("en-IN")}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPillDismissed(true)}
            title="Hide Cart Box"
            aria-label="Hide Cart Box"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#101316] text-[#C4B8CC] transition hover:bg-rose-600 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}

      {/* Slide-Over Cart Drawer */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Shopping cart"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex justify-end bg-[#101316]/75 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col justify-between border-l-2 border-[#472847] bg-[#101316] p-5 text-[#F8F6FA] sm:p-6"
          >
            <div className="flex items-center justify-between border-b border-[#2E1A2E] pb-4">
              <h2 className="text-lg font-bold text-[#F8F6FA]">Your Cart ({totalCount})</h2>
              <button
                type="button"
                aria-label="Close cart"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-full p-1.5 text-[#C4B8CC] hover:bg-[#2E1A2E] hover:text-[#F8F6FA]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {hasBlockedFireworks && (
              <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                One or more fireworks/firecracker items in your cart are{" "}
                <strong>{FIREWORKS_UNAVAILABLE_TITLE.toLowerCase()}</strong>.
                Remove them to proceed to checkout.
              </div>
            )}

            <div className="my-4 flex-1 space-y-3 overflow-y-auto">
              {items.length === 0 ? (
                <p className="pt-10 text-center text-sm text-[#C4B8CC]">
                  Your cart is empty.
                </p>
              ) : (
                items.map((item) => {
                  const blocked =
                    !FIREWORKS_BOOKING_ENABLED && isFireworksProduct(item);
                  return (
                    <div
                      key={`${item.id}-${item.variant || "std"}`}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-4 shadow-sm ${
                        blocked
                          ? "border-amber-400/40 bg-[#2E1A2E]/70"
                          : "border-[#472847] bg-[#2E1A2E]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-semibold text-[#F8F6FA]">
                          {item.name}
                        </p>
                        {item.variant && (
                          <p className="truncate text-[11px] font-medium text-[#C4B8CC]">
                            {item.variant}
                          </p>
                        )}
                        {blocked && (
                          <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            {FIREWORKS_UNAVAILABLE_TITLE}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-[#C4B8CC]/80">
                          ₹{item.price.toLocaleString("en-IN")} each
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => updateQty(item.id, item.variant, -1)}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#101316] text-[#F8F6FA] hover:border-[#C4B8CC]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-5 text-center text-xs font-bold tabular-nums text-[#F8F6FA]">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          disabled={blocked}
                          aria-label="Increase quantity"
                          onClick={() => updateQty(item.id, item.variant, 1)}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#2B0B3D] text-[#F8F6FA] hover:bg-[#3B1254] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {items.length > 0 && (
              <div className="space-y-3 border-t border-[#2E1A2E] pt-4">
                <div className="flex items-center justify-between text-base font-bold text-[#F8F6FA]">
                  <span>Subtotal</span>
                  <span className="text-[#C4B8CC]">₹{totalAmount.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="flex cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#2E1A2E] px-4 py-3 text-xs font-semibold text-rose-400 hover:bg-rose-600 hover:text-white"
                    title="Clear Cart"
                    aria-label="Clear Cart"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleProceedToCheckout}
                    disabled={goingCheckout || hasBlockedFireworks}
                    className="flex flex-1 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#2B0B3D] py-3 text-sm font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {hasBlockedFireworks
                      ? "Remove Unavailable Items"
                      : goingCheckout
                        ? "Opening Checkout..."
                        : "Proceed to Checkout →"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </CartContext.Provider>
  );
};
