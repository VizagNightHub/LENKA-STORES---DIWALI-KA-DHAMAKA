"use client";

import {
  LayoutGrid,
  LogOut,
  Megaphone,
  MessageSquare,
  PackageCheck,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Users,
  X,
} from "lucide-react";

export type AdminTab =
  | "orders"
  | "products"
  | "ads"
  | "coupons"
  | "customers"
  | "feedback";

interface AdminSidebarProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  counts: {
    orders: number;
    pendingOrders: number;
    products: number;
    ads: number;
    coupons: number;
    customers: number;
    feedback: number;
  };
  showBento: boolean;
  onToggleBento: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  adminEmail?: string | null;
}

const NAV_ITEMS: {
  key: AdminTab;
  label: string;
  hint: string;
  icon: typeof ShoppingBag;
}[] = [
  {
    key: "orders",
    label: "Orders",
    hint: "UTR & Dispatch",
    icon: ShoppingBag,
  },
  {
    key: "products",
    label: "Products",
    hint: "Catalog, 3D & Stock",
    icon: PackageCheck,
  },
  {
    key: "ads",
    label: "Ads",
    hint: "Banners & Popups",
    icon: Megaphone,
  },
  {
    key: "coupons",
    label: "Coupons",
    hint: "Codes & Charges",
    icon: Tag,
  },
  {
    key: "customers",
    label: "Customers",
    hint: "Accounts & Info",
    icon: Users,
  },
  {
    key: "feedback",
    label: "Feedback",
    hint: "Reviews & Notes",
    icon: MessageSquare,
  },
];

export const AdminSidebar = ({
  activeTab,
  onSelectTab,
  counts,
  showBento,
  onToggleBento,
  onSignOut,
  mobileOpen,
  onCloseMobile,
  adminEmail,
}: AdminSidebarProps) => {
  const getCount = (key: AdminTab) => {
    switch (key) {
      case "orders":
        return counts.orders;
      case "products":
        return counts.products;
      case "ads":
        return counts.ads;
      case "coupons":
        return counts.coupons;
      case "customers":
        return counts.customers;
      case "feedback":
        return counts.feedback;
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-[#472847] bg-[#101316]/95 backdrop-blur-xl">
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#472847] px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#1F2937] bg-white p-0.5 shadow-sm">
            <img
              src="/images/lenka-stores.png"
              alt="LENKA STORES Logo"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#FFD54A]">
              Private Ops
            </p>
            <h1 className="text-sm font-bold tracking-tight text-[#F8F6FA]">
              LENKA STORES
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#472847] bg-[#2E1A2E] text-[#F8F6FA] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#C4B8CC]/60">
          Control Panel
        </p>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          const count = getCount(item.key);
          const hasPendingAlert =
            item.key === "orders" && counts.pendingOrders > 0;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectTab(item.key);
                onCloseMobile();
              }}
              className={`group relative flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                isActive
                  ? "border-[#C4B8CC]/45 bg-[#2B0B3D] text-[#F8F6FA] shadow-[0_8px_22px_rgba(43,11,61,0.65)]"
                  : "border-transparent bg-transparent text-[#C4B8CC] hover:border-[#472847] hover:bg-[#2E1A2E]/70 hover:text-[#F8F6FA]"
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-[#FFD54A]" />
              )}

              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                    isActive
                      ? "border-[#FFD54A]/40 bg-[#101316]/60 text-[#FFD54A]"
                      : "border-[#472847]/70 bg-[#2E1A2E]/50 text-[#C4B8CC] group-hover:text-[#F8F6FA]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{item.label}</p>
                  <p className="truncate text-[10px] text-[#C4B8CC]/70">
                    {item.hint}
                  </p>
                </div>
              </div>

              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  hasPendingAlert
                    ? "border-[#FFD54A]/50 bg-[#FFD54A]/15 text-[#FFD54A]"
                    : isActive
                    ? "border-[#C4B8CC]/30 bg-[#101316]/70 text-[#F8F6FA]"
                    : "border-[#472847] bg-[#101316]/50 text-[#C4B8CC]"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}

        <div className="pt-4">
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#C4B8CC]/60">
            Workspace View
          </p>
          <button
            type="button"
            onClick={onToggleBento}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold transition ${
              showBento
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                : "border-[#472847] bg-[#2E1A2E]/40 text-[#C4B8CC] hover:text-[#F8F6FA]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <LayoutGrid className="h-4 w-4" />
              Live Overview Grid
            </span>
            <span className="text-[10px] font-bold">
              {showBento ? "ON" : "OFF"}
            </span>
          </button>
        </div>
      </nav>

      {/* Footer Admin Info & Sign Out */}
      <div className="space-y-2.5 border-t border-[#472847] p-4">
        {adminEmail && (
          <div className="rounded-xl border border-[#472847] bg-[#2E1A2E]/45 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#C4B8CC]/70">
              Signed in
            </p>
            <p className="truncate text-xs font-semibold text-[#F8F6FA]">
              {adminEmail}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-xs font-bold text-red-300 transition hover:bg-red-500/20"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          onClick={onCloseMobile}
        >
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" />
          <aside
            className="relative z-10 h-full w-72 max-w-[82vw] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};

export default AdminSidebar;
