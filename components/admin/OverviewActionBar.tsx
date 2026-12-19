"use client";

import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  PackageX,
} from "lucide-react";
import React from "react";

export type DateRangeKey = "today" | "7d" | "30d" | "all";

interface OverviewActionBarProps {
  pendingUtrCount: number;
  outOfStockCount: number;
  activeAdsCount: number;
  dateRange: DateRangeKey;
  onDateRangeChange: (range: DateRangeKey) => void;
  filteredRevenue: number;
  filteredOrdersCount: number;
  onOpenSheets: () => void;
  onOpenRadar: () => void;
  onOpenAds: () => void;
}

const RANGE_OPTIONS: { id: DateRangeKey; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7D" },
  { id: "30d", label: "30D" },
  { id: "all", label: "All" },
];

export function OverviewActionBar({
  pendingUtrCount,
  outOfStockCount,
  activeAdsCount,
  dateRange,
  onDateRangeChange,
  filteredRevenue,
  filteredOrdersCount,
  onOpenSheets,
  onOpenRadar,
  onOpenAds,
}: OverviewActionBarProps) {
  return (
    <div className="space-y-3">
      {/* Date Range & Live Period Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)]">
            <Calendar className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--admin-muted)]">
              Period Snapshot ({RANGE_OPTIONS.find((r) => r.id === dateRange)?.label})
            </p>
            <p className="text-sm font-bold text-[var(--admin-text)]">
              ₹{filteredRevenue.toLocaleString("en-IN")}{" "}
              <span className="text-xs font-medium text-[var(--admin-muted)]">
                · {filteredOrdersCount} orders
              </span>
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1">
          {RANGE_OPTIONS.map((opt) => {
            const active = opt.id === dateRange;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onDateRangeChange(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)] shadow-sm"
                    : "text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Action-Needed Alerts */}
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={onOpenSheets}
          className="group flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3 text-left transition hover:border-[var(--admin-border-strong)]"
        >
          <div className="flex items-center gap-3">
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                pendingUtrCount > 0
                  ? "border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] text-[var(--admin-warning-text)]"
                  : "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
              }`}
            >
              {pendingUtrCount > 0 ? (
                <AlertCircle className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
            </span>
            <div>
              <p className="text-xs font-bold text-[var(--admin-text)]">
                {pendingUtrCount} Pending UTRs
              </p>
              <p className="text-[11px] text-[var(--admin-muted)]">
                {pendingUtrCount > 0
                  ? "Open Payment Sheets"
                  : "All payments verified"}
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[var(--admin-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--admin-text)]" />
        </button>

        <button
          type="button"
          onClick={onOpenRadar}
          className="group flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3 text-left transition hover:border-[var(--admin-border-strong)]"
        >
          <div className="flex items-center gap-3">
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                outOfStockCount > 0
                  ? "border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] text-[var(--admin-danger-text)]"
                  : "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
              }`}
            >
              <PackageX className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[var(--admin-text)]">
                {outOfStockCount} Out of Stock
              </p>
              <p className="text-[11px] text-[var(--admin-muted)]">
                {outOfStockCount > 0
                  ? "Open Stock Radar"
                  : "Inventory healthy"}
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[var(--admin-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--admin-text)]" />
        </button>

        <button
          type="button"
          onClick={onOpenAds}
          className="group flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3 text-left transition hover:border-[var(--admin-border-strong)]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)]">
              <CheckCircle2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[var(--admin-text)]">
                {activeAdsCount} Active Ads
              </p>
              <p className="text-[11px] text-[var(--admin-muted)]">
                Banners & Festival Kit
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[var(--admin-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--admin-text)]" />
        </button>
      </div>
    </div>
  );
}
