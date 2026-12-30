"use client";

import React, { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { AlertTriangle, EyeOff, Flame, Tag } from "lucide-react";

interface RadarProduct {
  id: string;
  name?: string;
  title?: string;
  category?: string;
  price?: number;
  stock?: number;
  active?: boolean;
  variants?: Array<{ stock?: number }>;
}

function getStock(p: RadarProduct): number {
  if (Array.isArray(p.variants) && p.variants.length > 0) {
    return p.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);
  }
  return typeof p.stock === "number" ? p.stock : 0;
}

export function MissedSalesRadar({
  onOpenCoupons,
}: {
  onOpenCoupons?: () => void;
}) {
  const [products, setProducts] = useState<RadarProduct[]>([]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "products"), (snap) => {
      setProducts(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RadarProduct, "id">),
        }))
      );
    });
    return () => unsub();
  }, []);

  const { outOfStock, lowStock, hidden } = useMemo(() => {
    const oos: RadarProduct[] = [];
    const low: RadarProduct[] = [];
    const hid: RadarProduct[] = [];

    for (const p of products) {
      const stock = getStock(p);
      if (p.active === false) {
        hid.push(p);
      } else if (stock <= 0) {
        oos.push(p);
      } else if (stock <= 5) {
        low.push(p);
      }
    }
    return { outOfStock: oos, lowStock: low, hidden: hid };
  }, [products]);

  const totalAlerts = outOfStock.length + lowStock.length + hidden.length;

  return (
    <div className="space-y-4 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-5 text-[#111111] shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#111111]">
            <Flame size={16} className="text-[#D97706]" />
            Hot-Product &amp; Missed-Sales Radar
          </h2>
          <p className="text-xs text-[#71717A]">
            Spots out-of-stock, low-stock &amp; hidden items that could cost you orders
          </p>
        </div>

        {onOpenCoupons && (
          <button
            type="button"
            onClick={onOpenCoupons}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27272A]"
          >
            <Tag size={13} />
            Create Flash Coupon
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#DC2626]/40 bg-[#FEF2F2] p-3">
          <p className="text-[11px] font-medium text-[#991B1B]">Out of Stock</p>
          <p className="mt-0.5 text-xl font-bold text-[#DC2626]">
            {outOfStock.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#D97706]/40 bg-[#FFFBEB] p-3">
          <p className="text-[11px] font-medium text-[#92400E]">
            Low Stock (≤ 5 units)
          </p>
          <p className="mt-0.5 text-xl font-bold text-[#D97706]">
            {lowStock.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E7] bg-[#F4F4F5] p-3">
          <p className="text-[11px] font-medium text-[#52525B]">
            Hidden on Storefront
          </p>
          <p className="mt-0.5 text-xl font-bold text-[#111111]">
            {hidden.length}
          </p>
        </div>
      </div>

      {totalAlerts === 0 ? (
        <div className="rounded-xl border border-[#16A34A]/40 bg-[#F0FDF4] px-4 py-3 text-xs font-medium text-[#15803D]">
          All {products.length} products are live and well-stocked — zero missed-sales risks right now!
        </div>
      ) : (
        <div className="space-y-2">
          {[...outOfStock, ...lowStock, ...hidden].slice(0, 6).map((p) => {
            const stock = getStock(p);
            const isHidden = p.active === false;
            const label = p.name || p.title || p.id;
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E5E7] bg-[#F4F4F5] px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  {isHidden ? (
                    <EyeOff size={14} className="text-[#71717A]" />
                  ) : (
                    <AlertTriangle
                      size={14}
                      className={stock <= 0 ? "text-[#DC2626]" : "text-[#D97706]"}
                    />
                  )}
                  <span className="font-semibold text-[#111111]">{label}</span>
                  {p.category && (
                    <span className="text-[11px] text-[#71717A]">
                      ({p.category})
                    </span>
                  )}
                </div>

                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    isHidden
                      ? "bg-[#E5E7EB] text-[#52525B]"
                      : stock <= 0
                        ? "bg-[#FEE2E2] text-[#DC2626]"
                        : "bg-[#FEF3C7] text-[#D97706]"
                  }`}
                >
                  {isHidden
                    ? "Hidden — unhide to sell"
                    : stock <= 0
                      ? "Restock ASAP (0 left)"
                      : `Low stock (${stock} left)`}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default MissedSalesRadar;
