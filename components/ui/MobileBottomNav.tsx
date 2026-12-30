"use client";

import { motion } from "framer-motion";
import { Home, LayoutGrid, ShoppingBag, Truck, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";

export const MobileBottomNav = () => {
  const pathname = usePathname() || "/";
  const { openDrawer } = useCart();

  // Hide on Admin pages, Checkout, and Product detail pages (uses sticky buy bar)
  if (
    pathname.startsWith("/lenka-ops-d27") ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/product/")
  ) {
    return null;
  }

  const isShopRoute =
    pathname.startsWith("/shop") ||
    pathname.startsWith("/diwali-ka-dhamaka") ||
    pathname.startsWith("/fashion-wear") ||
    pathname.startsWith("/electronics") ||
    pathname.startsWith("/new-launch") ||
    pathname.startsWith("/product");

  const activeKey =
    pathname === "/"
      ? "home"
      : isShopRoute
      ? "shop"
      : pathname.startsWith("/track-order")
      ? "track"
      : pathname.startsWith("/account")
      ? "account"
      : "home";

  const navItems = [
    { key: "home", label: "Home", href: "/", Icon: Home },
    { key: "shop", label: "Shop", href: "/shop", Icon: LayoutGrid },
    { key: "track", label: "Track", href: "/track-order", Icon: Truck },
    { key: "account", label: "Account", href: "/account", Icon: User },
  ] as const;

  return (
    <nav
      aria-label="Mobile Navigation"
      className="pointer-events-none fixed inset-x-0 bottom-2.5 z-40 flex justify-center px-3 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="pointer-events-auto flex w-full max-w-[380px] items-center justify-between gap-1 rounded-full border border-[#472847]/90 bg-[#101316]/95 px-2 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        {navItems.slice(0, 2).map(({ key, label, href, Icon }) => {
          const isActive = activeKey === key;
          return (
            <Link
              key={key}
              href={href}
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
              className="relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition-transform duration-150 active:scale-95"
            >
              {isActive && (
                <motion.span
                  layoutId="lenka-bottom-nav-active"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full border border-[#C4B8CC]/55 bg-[#2E1A2E] shadow-[0_0_16px_rgba(196,184,204,0.22)]"
                />
              )}
              <Icon
                className={`relative z-10 h-[18px] w-[18px] transition-colors duration-200 ${
                  isActive ? "text-[#F8F6FA]" : "text-[#C4B8CC]"
                }`}
              />
              <span
                className={`relative z-10 text-[10px] font-medium leading-none tracking-wide transition-colors duration-200 ${
                  isActive ? "text-[#F8F6FA]" : "text-[#C4B8CC]/80"
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}

        {/* Center Cart Button */}
        <button
          type="button"
          onClick={openDrawer}
          aria-label="Cart"
          className="relative mx-0.5 flex flex-col items-center justify-center gap-0.5 rounded-full border border-[#C4B8CC]/55 bg-[#2B0B3D] px-4 py-1.5 text-[#F8F6FA] shadow-[0_6px_18px_rgba(43,11,61,0.75)] transition-all duration-200 hover:bg-[#3B1254] active:scale-95 focus:outline-none"
        >
          <ShoppingBag className="h-[18px] w-[18px]" />
          <span className="text-[10px] font-semibold leading-none tracking-wide">
            Cart
          </span>
        </button>

        {navItems.slice(2).map(({ key, label, href, Icon }) => {
          const isActive = activeKey === key;
          return (
            <Link
              key={key}
              href={href}
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
              className="relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition-transform duration-150 active:scale-95"
            >
              {isActive && (
                <motion.span
                  layoutId="lenka-bottom-nav-active"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full border border-[#C4B8CC]/55 bg-[#2E1A2E] shadow-[0_0_16px_rgba(196,184,204,0.22)]"
                />
              )}
              <Icon
                className={`relative z-10 h-[18px] w-[18px] transition-colors duration-200 ${
                  isActive ? "text-[#F8F6FA]" : "text-[#C4B8CC]"
                }`}
              />
              <span
                className={`relative z-10 text-[10px] font-medium leading-none tracking-wide transition-colors duration-200 ${
                  isActive ? "text-[#F8F6FA]" : "text-[#C4B8CC]/80"
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default MobileBottomNav;
