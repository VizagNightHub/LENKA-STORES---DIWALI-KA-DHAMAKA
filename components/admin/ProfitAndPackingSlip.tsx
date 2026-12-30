"use client";

import React, { useMemo, useState } from "react";
import { Calculator, Printer, IndianRupee } from "lucide-react";

export interface PackingOrderItem {
  id: string;
  orderId?: string;
  customerName?: string;
  phone?: string;
  address?: string;
  city?: string;
  pincode?: string;
  totalAmount?: number;
  amount?: number;
  utr?: string;
  status?: string;
  items?: Array<{ name?: string; title?: string; qty?: number; quantity?: number; price?: number }>;
}

function getOrderTotal(o: PackingOrderItem): number {
  return Number(o.totalAmount ?? o.amount ?? 0) || 0;
}

export function ProfitAndPackingSlip({
  orders = [],
}: {
  orders?: PackingOrderItem[];
}) {
  const [unitCostPct, setUnitCostPct] = useState(55);
  const [packingCost, setPackingCost] = useState(25);
  const [shippingCost, setShippingCost] = useState(65);
  const [selectedId, setSelectedId] = useState<string>(orders[0]?.id || "");

  const metrics = useMemo(() => {
    const confirmed = orders.filter((o) =>
      /confirm|paid|dispatch|transit|deliver|complete/i.test(
        String(o.status || "")
      )
    );
    const revenue = confirmed.reduce((s, o) => s + getOrderTotal(o), 0);
    const productCost = Math.round((revenue * unitCostPct) / 100);
    const fulfillment = confirmed.length * (packingCost + shippingCost);
    const netProfit = revenue - productCost - fulfillment;
    const marginPct = revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0;

    return {
      count: confirmed.length,
      revenue,
      productCost,
      fulfillment,
      netProfit,
      marginPct,
    };
  }, [orders, unitCostPct, packingCost, shippingCost]);

  const handlePrintSlip = () => {
    const order = orders.find((o) => o.id === selectedId) || orders[0];
    if (!order) return;

    const itemRows = (order.items || [])
      .map((it) => {
        const name = String(it.name || it.title || "Item");
        const qty = Number(it.qty ?? it.quantity ?? 1);
        const price = Number(it.price ?? 0);
        return `<tr>
          <td style="padding:8px;border:1px solid #d1d5db;">${name}</td>
          <td style="padding:8px;border:1px solid #d1d5db;text-align:center;">${qty}</td>
          <td style="padding:8px;border:1px solid #d1d5db;text-align:right;">₹${price}</td>
        </tr>`;
      })
      .join("");

    const win = window.open("", "_blank", "width=760,height=640");
    if (!win) return;

    win.document.write(`
      <html>
        <head>
          <title>Packing Slip — ${order.orderId || order.id}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
            .box { border: 2px solid #111827; padding: 18px; border-radius: 8px; }
            h1 { margin: 0 0 4px; font-size: 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
          </style>
        </head>
        <body>
          <div class="box">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;">
              <div>
                <h1>LENKA STORES</h1>
                <div style="font-size:12px;color:#4b5563;">Lenka Ventures · Dispatch Packing Slip</div>
              </div>
              <div style="text-align:right;font-size:12px;">
                <strong>Order:</strong> ${order.orderId || order.id}<br/>
                <strong>Date:</strong> ${new Date().toLocaleDateString("en-IN")}
              </div>
            </div>
            <hr style="margin:14px 0;border:none;border-top:1px solid #111827;" />
            <div style="font-size:13px;line-height:1.5;">
              <strong>Deliver To:</strong><br/>
              ${order.customerName || "Customer"}<br/>
              ${order.address || "-"}<br/>
              ${order.city || ""} ${order.pincode ? `- ${order.pincode}` : ""}<br/>
              <strong>Phone:</strong> ${order.phone || "-"}
            </div>
            <table>
              <thead>
                <tr style="background:#f3f4f6;">
                  <th style="padding:8px;border:1px solid #d1d5db;text-align:left;">Product</th>
                  <th style="padding:8px;border:1px solid #d1d5db;">Qty</th>
                  <th style="padding:8px;border:1px solid #d1d5db;text-align:right;">Price</th>
                </tr>
              </thead>
              <tbody>
                ${
                  itemRows ||
                  `<tr><td colspan="3" style="padding:8px;border:1px solid #d1d5db;">Order Items</td></tr>`
                }
              </tbody>
            </table>
            <div style="margin-top:14px;text-align:right;font-size:15px;">
              <strong>Total Amount: ₹${getOrderTotal(order).toLocaleString("en-IN")}</strong><br/>
              <span style="font-size:11px;color:#4b5563;">UTR: ${order.utr || "Verified"}</span>
            </div>
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-5 text-[#111111] shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#111111]">
            <Calculator size={16} className="text-[#111111]" />
            Net Profit Tracker &amp; Packing Slip
          </h2>
          <p className="text-xs text-[#71717A]">
            Estimate real profit margins and print shipping labels in 1 click
          </p>
        </div>

        <button
          type="button"
          disabled={orders.length === 0}
          onClick={handlePrintSlip}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 py-2 text-xs font-semibold text-[#FFFFFF] transition hover:bg-[#27272A] disabled:opacity-40"
        >
          <Printer size={14} />
          Print Packing Slip
        </button>
      </div>

      {/* Cost Inputs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <label className="space-y-1 text-xs">
          <span className="font-medium text-[#52525B]">Product Cost (%)</span>
          <input
            type="number"
            min={0}
            max={100}
            value={unitCostPct}
            onChange={(e) => setUnitCostPct(Number(e.target.value) || 0)}
            className="w-full rounded-lg border border-[#E5E5E7] bg-[#F4F4F5] px-3 py-1.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-[#52525B]">Packing / Order (₹)</span>
          <input
            type="number"
            min={0}
            value={packingCost}
            onChange={(e) => setPackingCost(Number(e.target.value) || 0)}
            className="w-full rounded-lg border border-[#E5E5E7] bg-[#F4F4F5] px-3 py-1.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-[#52525B]">Shipping / Order (₹)</span>
          <input
            type="number"
            min={0}
            value={shippingCost}
            onChange={(e) => setShippingCost(Number(e.target.value) || 0)}
            className="w-full rounded-lg border border-[#E5E5E7] bg-[#F4F4F5] px-3 py-1.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-[#52525B]">Select Order to Print</span>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full rounded-lg border border-[#E5E5E7] bg-[#F4F4F5] px-3 py-1.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
          >
            {orders.length === 0 ? (
              <option value="">No orders yet</option>
            ) : (
              orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderId || o.id} — {o.customerName || "Customer"}
                </option>
              ))
            )}
          </select>
        </label>
      </div>

      {/* Live Profit Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#E5E5E7] bg-[#F4F4F5] p-3">
          <p className="text-[11px] text-[#71717A]">Confirmed Revenue</p>
          <p className="mt-1 flex items-center text-base font-bold text-[#111111]">
            <IndianRupee size={14} />
            {metrics.revenue.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E7] bg-[#F4F4F5] p-3">
          <p className="text-[11px] text-[#71717A]">Est. Product Cost</p>
          <p className="mt-1 text-base font-bold text-[#D97706]">
            ₹{metrics.productCost.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E7] bg-[#F4F4F5] p-3">
          <p className="text-[11px] text-[#71717A]">Packing + Shipping</p>
          <p className="mt-1 text-base font-bold text-[#52525B]">
            ₹{metrics.fulfillment.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E7] bg-[#F4F4F5] p-3">
          <p className="text-[11px] text-[#71717A]">
            Net Profit ({metrics.marginPct}%)
          </p>
          <p
            className={`mt-1 text-base font-bold ${
              metrics.netProfit >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"
            }`}
          >
            ₹{metrics.netProfit.toLocaleString("en-IN")}
          </p>
        </div>
      </div>
    </div>
  );
}

export default ProfitAndPackingSlip;
