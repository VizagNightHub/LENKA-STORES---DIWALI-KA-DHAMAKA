"use client";

import React from "react";
import { FileText, MessageCircle } from "lucide-react";

export interface OrderInvoiceActionsProps {
  order: Record<string, unknown>;
}

function getOrderPhone(order: Record<string, unknown>): string {
  const customer = order.customer as Record<string, unknown> | undefined;
  const raw =
    order.phone ||
    order.mobile ||
    order.customerPhone ||
    customer?.phone ||
    customer?.mobile ||
    "";
  const digits = String(raw).replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 13) return digits;
  return "";
}

function getOrderItems(order: Record<string, unknown>): Array<{
  name: string;
  qty: number;
  price: number;
}> {
  const raw = order.items || order.products || order.cartItems;
  if (!Array.isArray(raw)) return [];
  return raw.map((it) => {
    const obj = it as Record<string, unknown>;
    return {
      name: String(obj.name || obj.title || obj.productName || "Item"),
      qty: Number(obj.quantity ?? obj.qty ?? 1) || 1,
      price: Number(obj.price ?? obj.salePrice ?? obj.unitPrice ?? 0) || 0,
    };
  });
}

function openGstInvoicePrint(order: Record<string, unknown>) {
  const customer = order.customer as Record<string, unknown> | undefined;
  const orderId = String(order.orderId || order.id || "ORD");
  const customerName = String(
    order.customerName || order.name || customer?.name || "Customer"
  );
  const customerPhone = String(
    order.phone || order.mobile || customer?.phone || "—"
  );
  const customerAddress = String(
    order.address || order.shippingAddress || customer?.address || "—"
  );
  const status = String(order.status || "PENDING_VERIFICATION");
  const utr = String(order.utr || order.utrNumber || "—");
  const total = Number(order.totalAmount ?? order.total ?? order.amount ?? 0);
  const items = getOrderItems(order);
  const dateStr = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const baseAmount = Math.round((total / 1.18) * 100) / 100;
  const gstAmount = Math.round((total - baseAmount) * 100) / 100;

  const rowsHtml =
    items.length > 0
      ? items
          .map(
            (it, idx) => `
          <tr>
            <td style="padding:10px;border-bottom:1px solid #e5e7eb;">${idx + 1}</td>
            <td style="padding:10px;border-bottom:1px solid #e5e7eb;">${it.name}</td>
            <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:center;">${it.qty}</td>
            <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:right;">₹${it.price.toLocaleString("en-IN")}</td>
            <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:right;">₹${(
              it.price * it.qty
            ).toLocaleString("en-IN")}</td>
          </tr>`
          )
          .join("")
      : `<tr>
          <td style="padding:10px;border-bottom:1px solid #e5e7eb;">1</td>
          <td style="padding:10px;border-bottom:1px solid #e5e7eb;">LENKA STORES Order #${orderId}</td>
          <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:center;">1</td>
          <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:right;">₹${total.toLocaleString("en-IN")}</td>
          <td style="padding:10px;border-bottom:1px solid #e5e7eb;text-align:right;">₹${total.toLocaleString("en-IN")}</td>
        </tr>`;

  const win = window.open("", "_blank", "width=820,height=920");
  if (!win) return;

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Invoice - ${orderId} | LENKA STORES</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111827; padding: 32px; margin: 0; }
    .box { max-width: 740px; margin: 0 auto; border: 1px solid #d1d5db; border-radius: 12px; padding: 28px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 16px; }
    .brand { font-size: 22px; font-weight: 800; letter-spacing: 0.04em; }
    .muted { color: #6b7280; font-size: 12px; }
    .meta { display: flex; justify-content: space-between; margin: 20px 0; font-size: 13px; line-height: 1.6; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th { background: #f3f4f6; text-align: left; padding: 10px; border-bottom: 1px solid #d1d5db; }
    .totals { margin-top: 20px; width: 280px; margin-left: auto; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
    .grand { border-top: 2px solid #111827; margin-top: 6px; padding-top: 8px; font-size: 16px; font-weight: 700; }
    .foot { margin-top: 28px; font-size: 11px; color: #6b7280; text-align: center; }
    @media print { .no-print { display: none; } body { padding: 0; } .box { border: none; } }
  </style>
</head>
<body>
  <div class="box">
    <div class="top">
      <div>
        <div class="brand">LENKA STORES</div>
        <div class="muted">Operated by Lenka Ventures • Hyderabad, Telangana</div>
        <div class="muted">Contact: lenkaventures26@gmail.com</div>
      </div>
      <div style="text-align:right;">
        <div style="font-weight:700;font-size:15px;">TAX INVOICE</div>
        <div class="muted">Invoice #: ${orderId}</div>
        <div class="muted">Date: ${dateStr}</div>
      </div>
    </div>

    <div class="meta">
      <div>
        <strong>Billed To:</strong><br/>
        ${customerName}<br/>
        Phone: ${customerPhone}<br/>
        ${customerAddress}
      </div>
      <div style="text-align:right;">
        <strong>Order Status:</strong> ${status}<br/>
        <strong>UTR / Ref:</strong> ${utr}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Item Description</th>
          <th style="text-align:center;">Qty</th>
          <th style="text-align:right;">Rate</th>
          <th style="text-align:right;">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="totals">
      <div><span>Taxable Value (Excl. 18% GST)</span><span>₹${baseAmount.toLocaleString("en-IN")}</span></div>
      <div><span>GST (18% Included)</span><span>₹${gstAmount.toLocaleString("en-IN")}</span></div>
      <div class="grand"><span>Total Payable</span><span>₹${total.toLocaleString("en-IN")}</span></div>
    </div>

    <div class="foot">
      Thank you for shopping with LENKA STORES! This is a computer-generated invoice.
    </div>
    <div class="no-print" style="text-align:center;margin-top:20px;">
      <button onclick="window.print()" style="padding:10px 20px;background:#111827;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:600;">Print / Save as PDF</button>
    </div>
  </div>
</body>
</html>`);
  win.document.close();
}

export function OrderInvoiceActions({ order }: OrderInvoiceActionsProps) {
  const customer = order.customer as Record<string, unknown> | undefined;
  const orderId = String(order.orderId || order.id || "ORD");
  const customerName = String(
    order.customerName || order.name || customer?.name || "Customer"
  );
  const status = String(order.status || "PENDING_VERIFICATION").toUpperCase();
  const total = Number(order.totalAmount ?? order.total ?? order.amount ?? 0);
  const phone = getOrderPhone(order);

  const waMessage =
    status === "CONFIRMED"
      ? `Hi ${customerName}, your LENKA STORES order #${orderId} (₹${total}) is CONFIRMED and being packed!`
      : status === "DISPATCHED" || status === "IN_TRANSIT"
        ? `Hi ${customerName}, your LENKA STORES order #${orderId} (₹${total}) has been DISPATCHED and is on the way!`
        : status === "COMPLETED"
          ? `Hi ${customerName}, your LENKA STORES order #${orderId} is DELIVERED. Thank you for shopping with us!`
          : `Hi ${customerName}, thank you for ordering from LENKA STORES (#${orderId}, ₹${total}). We are verifying your UTR payment.`;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          openGstInvoicePrint(order);
        }}
        title="Download / Print Branded GST Invoice PDF"
        className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--admin-text)] transition hover:border-[var(--admin-border-strong)]"
      >
        <FileText className="h-3.5 w-3.5" />
        Invoice PDF
      </button>

      {phone && (
        <a
          href={`https://wa.me/${phone}?text=${encodeURIComponent(waMessage)}`}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          title="Send Order Status Update on WhatsApp"
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-white transition hover:opacity-90"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp
        </a>
      )}
    </div>
  );
}
