"use client";

import {
  FileSpreadsheet,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Package,
  Search,
  ShoppingBag,
  Tag,
  Users,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import type { AdminTab } from "./AdminSidebar";

interface QuickOrderItem {
  id: string;
  customerName?: string;
  phone?: string;
  utrNumber?: string;
  totalAmount?: number;
  status?: string;
}

interface AdminCommandPaletteProps {
  orders: QuickOrderItem[];
  onNavigateTab: (tab: AdminTab) => void;
}

const NAV_COMMANDS: {
  id: AdminTab;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "overview", label: "Overview", hint: "KPIs & Live Pipeline", icon: LayoutDashboard },
  { id: "orders", label: "Orders", hint: "Fulfillment & Packing Slips", icon: ShoppingBag },
  { id: "sheets", label: "Payment Sheets", hint: "UTR Verification & CSV Export", icon: FileSpreadsheet },
  { id: "products", label: "Products & 3D Catalog", hint: "Inventory & Stock Radar", icon: Package },
  { id: "ads", label: "Ads & Campaigns", hint: "Banners & Festival Kit", icon: Megaphone },
  { id: "coupons", label: "Coupons & Charges", hint: "Codes & Delivery Rates", icon: Tag },
  { id: "customers", label: "Customers", hint: "Profiles & History", icon: Users },
  { id: "feedback", label: "Feedback", hint: "Ratings & Messages", icon: MessageSquare },
];

export function AdminCommandPalette({
  orders,
  onNavigateTab,
}: AdminCommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const q = query.trim().toLowerCase();

  const matchingNav = useMemo(
    () =>
      NAV_COMMANDS.filter(
        (item) =>
          !q ||
          item.label.toLowerCase().includes(q) ||
          item.hint.toLowerCase().includes(q)
      ),
    [q]
  );

  const matchingOrders = useMemo(() => {
    if (!q) return [];
    return orders
      .filter((o) => {
        const hay = `${o.id} ${o.customerName || ""} ${o.phone || ""} ${o.utrNumber || ""}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 5);
  }, [orders, q]);

  const handleSelectTab = (tab: AdminTab) => {
    onNavigateTab(tab);
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden items-center gap-2 rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-[11px] font-medium text-[var(--admin-muted)] transition hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)] sm:flex"
        title="Quick Search (Ctrl + K)"
      >
        <Search className="h-3.5 w-3.5" />
        <span>Search</span>
        <kbd className="rounded border border-[var(--admin-border)] bg-[var(--admin-surface)] px-1.5 py-0.5 text-[9px] font-bold">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-24 backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[var(--admin-border)] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[var(--admin-muted)]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to tab, Order ID, UTR, phone..."
                style={{ backgroundColor: "transparent", borderColor: "transparent" }}
                className="w-full text-sm text-[var(--admin-text)] outline-none placeholder:text-[var(--admin-muted)]"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-2">
              {matchingNav.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
                    Navigation
                  </p>
                  {matchingNav.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectTab(item.id)}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-[var(--admin-surface-2)]"
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="h-4 w-4 text-[var(--admin-muted)]" />
                          <div>
                            <p className="text-xs font-semibold text-[var(--admin-text)]">
                              {item.label}
                            </p>
                            <p className="text-[10.5px] text-[var(--admin-muted)]">
                              {item.hint}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {matchingOrders.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
                    Matching Orders
                  </p>
                  {matchingOrders.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() =>
                        handleSelectTab(
                          !o.status || o.status === "PENDING_VERIFICATION"
                            ? "sheets"
                            : "orders"
                        )
                      }
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-[var(--admin-surface-2)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--admin-text)]">
                          {o.customerName || "Customer"} · #{o.id.slice(0, 6)}
                        </p>
                        <p className="truncate text-[10.5px] text-[var(--admin-muted)]">
                          {o.utrNumber ? `UTR: ${o.utrNumber}` : o.phone || "No UTR"}
                        </p>
                      </div>
                      <span className="ml-2 shrink-0 text-xs font-bold tabular-nums text-[var(--admin-text)]">
                        ₹{Number(o.totalAmount || 0).toLocaleString("en-IN")}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {matchingNav.length === 0 && matchingOrders.length === 0 && (
                <p className="px-3 py-6 text-center text-xs text-[var(--admin-muted)]">
                  No results for &quot;{query}&quot;
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
