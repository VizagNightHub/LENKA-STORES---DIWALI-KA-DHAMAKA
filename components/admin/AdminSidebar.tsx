"use client";

import {
  Activity,
  FileSpreadsheet,
  Globe,
  HardDrive,
  Headphones,
  Landmark,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  MessageSquare,
  Package,
  Printer,
  ShoppingBag,
  Tag,
  Users,
  X,
} from "lucide-react";
import React from "react";

export type AdminTab =
  | "overview"
  | "live"
  | "orders"
  | "labels"
  | "sheets"
  | "bank"
  | "products"
  | "dropshipping"
  | "mail"
  | "ads"
  | "coupons"
  | "customers"
  | "support"
  | "feedback"
  | "backup";

interface NavItem {
  id: AdminTab;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: keyof NonNullable<AdminSidebarProps["counts"]>;
  highlightBadge?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export interface AdminSidebarProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  userEmail?: string | null;
  onSignOut: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  counts?: {
    orders?: number;
    readyLabels?: number;
    pendingUtr?: number;
    products?: number;
    dropshipping?: number;
    unreadMail?: number;
    ads?: number;
    coupons?: number;
    customers?: number;
    openSupport?: number;
    feedback?: number;
    siteErrors?: number;
  };
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Workspace",
    items: [
      {
        id: "overview",
        label: "Overview",
        desc: "KPIs & Live Pipeline",
        icon: LayoutDashboard,
      },
      {
        id: "live",
        label: "Live Site & Health",
        desc: "Preview, Traffic & Bugs",
        icon: Activity,
        badgeKey: "siteErrors",
        highlightBadge: true,
      },
    ],
  },
  {
    title: "Operations",
    items: [
      {
        id: "orders",
        label: "Orders",
        desc: "Fulfillment & Slips",
        icon: ShoppingBag,
        badgeKey: "orders",
      },
      {
        id: "labels",
        label: "Today Labels",
        desc: "Thermal & A4 Barcodes",
        icon: Printer,
        badgeKey: "readyLabels",
      },
      {
        id: "sheets",
        label: "Payment Sheets",
        desc: "UTR Verify & Export",
        icon: FileSpreadsheet,
        badgeKey: "pendingUtr",
        highlightBadge: true,
      },
      {
        id: "bank",
        label: "Bank Auto-Verify",
        desc: "slice Gmail & Credits",
        icon: Landmark,
      },
      {
        id: "products",
        label: "Products",
        desc: "Catalog, 3D & Stock",
        icon: Package,
        badgeKey: "products",
      },
      {
        id: "dropshipping",
        label: "Dropshipping",
        desc: "Modes, Sheet & Suppliers",
        icon: Globe,
        badgeKey: "dropshipping",
      },
    ],
  },
  {
    title: "Growth & Care",
    items: [
      {
        id: "support",
        label: "Customer Care",
        desc: "Live Chat & Tickets",
        icon: Headphones,
        badgeKey: "openSupport",
        highlightBadge: true,
      },
      {
        id: "mail",
        label: "Mail Center",
        desc: "Gmail Replies & RTO Mail",
        icon: Mail,
        badgeKey: "unreadMail",
        highlightBadge: true,
      },
      {
        id: "ads",
        label: "Ads & Campaigns",
        desc: "Banners & Festival Kit",
        icon: Megaphone,
        badgeKey: "ads",
      },
      {
        id: "coupons",
        label: "Coupons & Charges",
        desc: "Codes & Delivery Rates",
        icon: Tag,
        badgeKey: "coupons",
      },
      {
        id: "customers",
        label: "Customers",
        desc: "Profiles & History",
        icon: Users,
        badgeKey: "customers",
      },
      {
        id: "feedback",
        label: "Feedback",
        desc: "Reviews & Messages",
        icon: MessageSquare,
        badgeKey: "feedback",
      },
    ],
  },
  {
    title: "System",
    items: [
      {
        id: "backup",
        label: "Data & Backup",
        desc: "JSON Vault, CSV & Restore",
        icon: HardDrive,
      },
    ],
  },
];

export function AdminSidebar({
  activeTab,
  onSelectTab,
  userEmail,
  onSignOut,
  mobileOpen = false,
  onCloseMobile,
  counts = {},
}: AdminSidebarProps) {
  const handleSelect = (id: AdminTab) => {
    onSelectTab(id);
    if (onCloseMobile) onCloseMobile();
  };

  const sidebarContent = (
    <aside className="flex h-full w-[264px] flex-col border-r border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-text)]">
      <div className="flex items-start justify-between gap-2 border-b border-[var(--admin-border)] px-5 py-4">
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <div className="inline-flex max-w-full overflow-hidden rounded-lg border border-[var(--admin-border)] bg-[#101518]">
            <img
              src="/images/lenka-stores.png"
              alt="Lenka Stores"
              width={469}
              height={169}
              className="block h-11 w-auto max-w-full object-contain"
            />
          </div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--admin-muted)]">
            Private Ops
          </p>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="shrink-0 rounded-lg p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)] lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--admin-muted)]">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const badgeVal = item.badgeKey ? counts[item.badgeKey] : undefined;
                const showAmber =
                  item.highlightBadge && typeof badgeVal === "number" && badgeVal > 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`group relative flex w-full items-center justify-between rounded-xl px-2.5 py-2.5 text-left transition-all ${
                      isActive
                        ? "bg-[var(--admin-surface-2)] text-[var(--admin-text)]"
                        : "text-[var(--admin-text-secondary,#52525B)] hover:bg-[var(--admin-surface-2)]/70 hover:text-[var(--admin-text)]"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#111111]"
                      />
                    )}
                    <div className="flex min-w-0 items-center gap-3 pl-1">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive
                            ? "text-[#111111]"
                            : "text-[var(--admin-muted)] group-hover:text-[var(--admin-text)]"
                        }`}
                      />
                      <div className="min-w-0 leading-tight">
                        <p
                          className={`truncate text-[13px] ${
                            isActive ? "font-bold text-[#111111]" : "font-semibold"
                          }`}
                        >
                          {item.label}
                        </p>
                        <p
                          className={`truncate text-[10.5px] ${
                            isActive
                              ? "text-[#52525B]"
                              : "text-[var(--admin-muted)]"
                          }`}
                        >
                          {item.desc}
                        </p>
                      </div>
                    </div>

                    {typeof badgeVal === "number" && (
                      <span
                        className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                          isActive
                            ? "bg-[#111111] text-[#FFFFFF]"
                            : showAmber
                              ? "border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] text-[var(--admin-warning-text)]"
                              : "border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text-secondary,#52525B)]"
                        }`}
                      >
                        {badgeVal}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-[var(--admin-border)] p-3 space-y-2">
        {userEmail && (
          <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--admin-muted)]">
              Signed in
            </p>
            <p className="truncate text-[11.5px] font-medium text-[var(--admin-text)]">
              {userEmail}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-3 py-2 text-xs font-semibold text-[var(--admin-danger-text)] transition-colors hover:bg-[var(--admin-danger-bg)] hover:border-[var(--admin-danger-border)]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block">
        {sidebarContent}
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
