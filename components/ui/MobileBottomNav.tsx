"use client";

import { Home, LayoutGrid, ShoppingBag, Truck, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { Dock, DockIcon, DockItem, DockLabel } from "@/components/core/dock";

export const MobileBottomNav = () => {
  const pathname = usePathname() || "/";
  const { openDrawer } = useCart();

  // Hide on Admin pages and Checkout
  if (pathname.startsWith("/lenka-ops-d27") || pathname.startsWith("/checkout")) {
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

  const itemClass = (isActive: boolean) =>
    `rounded-full border transition-colors ${
      isActive
        ? "border-[#C4B8CC]/70 bg-[#2E1A2E] text-[#F8F6FA] shadow-[0_0_16px_rgba(196,184,204,0.28)]"
        : "border-[#472847] bg-[#101316]/90 text-[#C4B8CC] hover:border-[#C4B8CC]/50 hover:text-[#F8F6FA]"
    }`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-2 z-40 flex justify-center px-2 pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="pointer-events-auto max-w-full">
        <Dock className="items-end" panelHeight={60} magnification={62}>
          <Link href="/" aria-label="Home">
            <DockItem className={itemClass(activeKey === "home")}>
              <DockLabel>Home</DockLabel>
              <DockIcon>
                <Home className="h-full w-full" />
              </DockIcon>
            </DockItem>
          </Link>

          <Link href="/shop" aria-label="Shop">
            <DockItem className={itemClass(activeKey === "shop")}>
              <DockLabel>Shop</DockLabel>
              <DockIcon>
                <LayoutGrid className="h-full w-full" />
              </DockIcon>
            </DockItem>
          </Link>

          <button
            type="button"
            onClick={openDrawer}
            aria-label="Cart"
            className="focus:outline-none"
          >
            <DockItem className="rounded-full border border-[#C4B8CC]/50 bg-[#2B0B3D] text-[#F8F6FA] shadow-[0_6px_18px_rgba(43,11,61,0.75)] hover:bg-[#3B1254]">
              <DockLabel>Cart</DockLabel>
              <DockIcon>
                <ShoppingBag className="h-full w-full" />
              </DockIcon>
            </DockItem>
          </button>

          <Link href="/track-order" aria-label="Track Order">
            <DockItem className={itemClass(activeKey === "track")}>
              <DockLabel>Track</DockLabel>
              <DockIcon>
                <Truck className="h-full w-full" />
              </DockIcon>
            </DockItem>
          </Link>

          <Link href="/account" aria-label="Account">
            <DockItem className={itemClass(activeKey === "account")}>
              <DockLabel>Account</DockLabel>
              <DockIcon>
                <User className="h-full w-full" />
              </DockIcon>
            </DockItem>
          </Link>
        </Dock>
      </div>
    </div>
  );
};

export default MobileBottomNav;
