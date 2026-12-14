"use client";

import { motion } from "framer-motion";
import { Home, LayoutGrid, ShoppingBag, Truck, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/components/cart/CartProvider";

export const MobileBottomNav = () => {
  const pathname = usePathname() || "/";
  const { openDrawer } = useCart();
  const [pressedKey, setPressedKey] = useState<string | null>(null);

  // Hide on Admin pages and Checkout
  if (pathname.startsWith("/lenka-ops-d27") || pathname.startsWith("/checkout")) {
    return null;
  }

  const isShopRoute =
    pathname.startsWith("/diwali-ka-dhamaka") ||
    pathname.startsWith("/fashion-wear") ||
    pathname.startsWith("/electronics") ||
    pathname.startsWith("/new-launch") ||
    pathname.startsWith("/product");

  const activeKey =
    pressedKey === "shop" && pathname === "/"
      ? "shop"
      : pathname === "/"
      ? "home"
      : isShopRoute
      ? "shop"
      : pathname.startsWith("/track-order")
      ? "track"
      : pathname.startsWith("/account")
      ? "account"
      : "home";

  const triggerWave = (key: string) => {
    setPressedKey(key);
    setTimeout(() => {
      setPressedKey((prev) => (prev === key ? null : prev));
    }, 550);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 px-3 pb-[env(safe-area-inset-bottom)] md:hidden">
      <nav
        aria-label="Mobile Navigation"
        className="pointer-events-auto relative mx-auto max-w-md overflow-hidden rounded-[28px] border border-white/15 bg-[#101316]/45 px-2 py-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-2xl backdrop-saturate-150"
      >
        {/* Subtle liquid glass sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.09] via-transparent to-[#2B0B3D]/30"
        />

        <div className="relative grid grid-cols-5 items-center text-center">
          {/* Home */}
          <Link
            href="/"
            onClick={() => triggerWave("home")}
            className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold"
          >
            {activeKey === "home" && (
              <motion.span
                layoutId="mobile-nav-liquid-pill"
                transition={{ type: "spring", stiffness: 380, damping: 28, mass: 0.8 }}
                className="absolute inset-x-1 inset-y-0.5 rounded-2xl border border-white/20 bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_14px_rgba(43,11,61,0.45)]"
              />
            )}
            {pressedKey === "home" && (
              <motion.span
                initial={{ scale: 0.4, opacity: 0.65 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="pointer-events-none absolute h-8 w-8 rounded-full bg-[#C4B8CC]/30"
              />
            )}
            <motion.span
              whileTap={{ scale: 0.84 }}
              animate={{ y: activeKey === "home" ? -1.5 : 0, scale: activeKey === "home" ? 1.08 : 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
              className={`relative z-10 flex flex-col items-center gap-0.5 ${
                activeKey === "home" ? "text-[#F8F6FA]" : "text-[#C4B8CC]/75"
              }`}
            >
              <Home className="h-4 w-4" />
              <span>Home</span>
            </motion.span>
          </Link>

          {/* Shop */}
          <Link
            href="/#categories"
            onClick={() => triggerWave("shop")}
            className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold"
          >
            {activeKey === "shop" && (
              <motion.span
                layoutId="mobile-nav-liquid-pill"
                transition={{ type: "spring", stiffness: 380, damping: 28, mass: 0.8 }}
                className="absolute inset-x-1 inset-y-0.5 rounded-2xl border border-white/20 bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_14px_rgba(43,11,61,0.45)]"
              />
            )}
            {pressedKey === "shop" && (
              <motion.span
                initial={{ scale: 0.4, opacity: 0.65 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="pointer-events-none absolute h-8 w-8 rounded-full bg-[#C4B8CC]/30"
              />
            )}
            <motion.span
              whileTap={{ scale: 0.84 }}
              animate={{ y: activeKey === "shop" ? -1.5 : 0, scale: activeKey === "shop" ? 1.08 : 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
              className={`relative z-10 flex flex-col items-center gap-0.5 ${
                activeKey === "shop" ? "text-[#F8F6FA]" : "text-[#C4B8CC]/75"
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
              <span>Shop</span>
            </motion.span>
          </Link>

          {/* Center Cart Glass Orb */}
          <motion.button
            type="button"
            onClick={() => {
              triggerWave("cart");
              openDrawer();
            }}
            whileTap={{ scale: 0.86 }}
            whileHover={{ scale: 1.05 }}
            transition={{ type: "spring", stiffness: 420, damping: 20 }}
            className="relative flex cursor-pointer flex-col items-center justify-center gap-0.5 py-0.5 text-[10px] font-bold text-[#F8F6FA]"
          >
            {pressedKey === "cart" && (
              <motion.span
                initial={{ scale: 0.5, opacity: 0.7 }}
                animate={{ scale: 1.9, opacity: 0 }}
                transition={{ duration: 0.55, ease: "easeOut" }}
                className="pointer-events-none absolute h-9 w-9 rounded-full bg-[#C4B8CC]/35"
              />
            )}
            <span className="relative z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-[#2B0B3D]/75 text-[#F8F6FA] shadow-[0_6px_18px_rgba(43,11,61,0.7),inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-xl">
              <ShoppingBag className="h-4 w-4" />
            </span>
            <span className="relative z-10">Cart</span>
          </motion.button>

          {/* Track */}
          <Link
            href="/track-order"
            onClick={() => triggerWave("track")}
            className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold"
          >
            {activeKey === "track" && (
              <motion.span
                layoutId="mobile-nav-liquid-pill"
                transition={{ type: "spring", stiffness: 380, damping: 28, mass: 0.8 }}
                className="absolute inset-x-1 inset-y-0.5 rounded-2xl border border-white/20 bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_14px_rgba(43,11,61,0.45)]"
              />
            )}
            {pressedKey === "track" && (
              <motion.span
                initial={{ scale: 0.4, opacity: 0.65 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="pointer-events-none absolute h-8 w-8 rounded-full bg-[#C4B8CC]/30"
              />
            )}
            <motion.span
              whileTap={{ scale: 0.84 }}
              animate={{ y: activeKey === "track" ? -1.5 : 0, scale: activeKey === "track" ? 1.08 : 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
              className={`relative z-10 flex flex-col items-center gap-0.5 ${
                activeKey === "track" ? "text-[#F8F6FA]" : "text-[#C4B8CC]/75"
              }`}
            >
              <Truck className="h-4 w-4" />
              <span>Track</span>
            </motion.span>
          </Link>

          {/* Account */}
          <Link
            href="/account"
            onClick={() => triggerWave("account")}
            className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold"
          >
            {activeKey === "account" && (
              <motion.span
                layoutId="mobile-nav-liquid-pill"
                transition={{ type: "spring", stiffness: 380, damping: 28, mass: 0.8 }}
                className="absolute inset-x-1 inset-y-0.5 rounded-2xl border border-white/20 bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_14px_rgba(43,11,61,0.45)]"
              />
            )}
            {pressedKey === "account" && (
              <motion.span
                initial={{ scale: 0.4, opacity: 0.65 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="pointer-events-none absolute h-8 w-8 rounded-full bg-[#C4B8CC]/30"
              />
            )}
            <motion.span
              whileTap={{ scale: 0.84 }}
              animate={{ y: activeKey === "account" ? -1.5 : 0, scale: activeKey === "account" ? 1.08 : 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
              className={`relative z-10 flex flex-col items-center gap-0.5 ${
                activeKey === "account" ? "text-[#F8F6FA]" : "text-[#C4B8CC]/75"
              }`}
            >
              <User className="h-4 w-4" />
              <span>Account</span>
            </motion.span>
          </Link>
        </div>
      </nav>
    </div>
  );
};

export default MobileBottomNav;
