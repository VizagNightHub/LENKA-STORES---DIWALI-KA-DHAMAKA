"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  Loader2,
  Mail,
  Package,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import {
  exportMultiSheetExcel,
  type ExcelSheetDefinition,
} from "@/lib/exportMultiSheetExcel";
import {
  exportStyledExcel,
  type ExcelCellValue,
  type ExcelColumn,
} from "@/lib/exportStyledExcel";
import { adminDb } from "@/lib/firebase";

const EMERGENCY_EMAIL = "lenkaventures26@gmail.com";

const BACKUP_COLLECTIONS = [
  "orders",
  "products",
  "ads",
  "coupons",
  "customers",
  "feedback",
  "used_utrs",
  "bank_credits",
  "support_chats",
  "mail_threads",
  "settings",
  "stats",
  "gani_chats",
  "gani_memory",
  "gani_audits",
  "site_errors",
  "site_visits",
] as const;

interface BackupSummaryCounts {
  totalDocs: number;
  totalProducts: number;
  dropshipProducts: number;
  normalProducts: number;
  totalOrders: number;
  processingOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  rtoOrders: number;
  customers: number;
  usedUtrs: number;
  bankCredits: number;
  paymentsAndUtrs: number;
  ordersWithUtr: number;
  ganiChats: number;
  ganiMemory: number;
  ganiAudits: number;
  ganiRecords: number;
  totalOrderValue: number;
  totalRefundValue: number;
}

interface BackupPayload {
  meta: {
    app: string;
    version: string;
    createdAt: string;
    includeScreenshots: boolean;
    collectionCounts: Record<string, number>;
    totalDocs: number;
    summary?: BackupSummaryCounts;
    collectionErrors?: string[];
  };
  data: Record<string, Record<string, Record<string, unknown>>>;
}

interface SnapshotVault {
  payload: BackupPayload;
  jsonText: string;
  filename: string;
  sizeKb: number;
  summary: BackupSummaryCounts;
  collectionErrors: string[];
}

interface BackupMetaRecord {
  lastBackupAt?: string;
  lastBackupFile?: string;
  lastTotalDocs?: number;
  lastSizeKb?: number;
  includeScreenshots?: boolean;
  collectionCounts?: Record<string, number>;
  collectionErrors?: string[];
  summary?: BackupSummaryCounts;
}

const EXPORT_LABELS: Record<string, string> = {
  orders: "Orders Sheet",
  customers: "Customers List",
  bank_credits: "Bank Credits / UTRs",
  products: "Products Catalog",
  coupons: "Coupons & Offers",
  support_chats: "Support Tickets",
};

function stripLargeImages(obj: unknown): unknown {
  if (typeof obj === "string") {
    if (obj.startsWith("data:image/") && obj.length > 5000) {
      return "[EXCLUDED_SCREENSHOT]";
    }
    if (obj.startsWith("data:video/") && obj.length > 5000) {
      return "[EXCLUDED_VIDEO]";
    }
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(stripLargeImages);
  }
  if (obj && typeof obj === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = stripLargeImages(v);
    }
    return out;
  }
  return obj;
}

function formatHeaderLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatDateValue(val: unknown): string {
  if (!val) return "-";
  if (typeof val === "number") {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString("en-IN");
  }
  if (typeof val === "string") {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? val : d.toLocaleString("en-IN");
  }
  if (typeof val === "object") {
    const ts = val as { seconds?: number; _seconds?: number; toDate?: () => Date };
    if (typeof ts.toDate === "function") {
      return ts.toDate().toLocaleString("en-IN");
    }
    const secs = ts.seconds ?? ts._seconds;
    if (typeof secs === "number") {
      return new Date(secs * 1000).toLocaleString("en-IN");
    }
  }
  return "-";
}

function formatExcelCell(val: unknown): ExcelCellValue {
  if (val === null || val === undefined || val === "") return "-";
  if (typeof val === "boolean") return val ? "YES" : "NO";
  if (typeof val === "number") return Number.isFinite(val) ? val : "-";
  if (typeof val === "string") {
    if (val.startsWith("data:image/") || val.startsWith("data:video/")) {
      return "[MEDIA_DATA]";
    }
    return val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return "-";
    if (
      val.every(
        (x) =>
          x &&
          typeof x === "object" &&
          ("name" in (x as Record<string, unknown>) ||
            "label" in (x as Record<string, unknown>))
      )
    ) {
      return val
        .map((x) => {
          const obj = x as Record<string, unknown>;
          const label = String(obj.name || obj.label || "");
          const qty = obj.quantity ?? obj.qty;
          const variant = obj.variant ? ` (${String(obj.variant)})` : "";
          return qty ? `${label}${variant} x${String(qty)}` : `${label}${variant}`;
        })
        .join(", ");
    }
    const joined = val
      .map((x) => {
        if (typeof x === "string" && x.startsWith("data:image/")) {
          return "[IMAGE]";
        }
        return typeof x === "object" ? JSON.stringify(x) : String(x);
      })
      .join(", ");
    return joined.length > 260 ? `${joined.slice(0, 257)}...` : joined;
  }
  if (typeof val === "object") {
    const ts = val as { seconds?: number; _seconds?: number; toDate?: () => Date };
    if (typeof ts.toDate === "function") {
      return ts.toDate().toLocaleString("en-IN");
    }
    const secs = ts.seconds ?? ts._seconds;
    if (typeof secs === "number") {
      return new Date(secs * 1000).toLocaleString("en-IN");
    }
    const str = JSON.stringify(val);
    return str.length > 260 ? `${str.slice(0, 257)}...` : str;
  }
  return String(val);
}

function isDropshipProduct(record: Record<string, unknown>): boolean {
  return String(record.fulfillmentType || "").toUpperCase() === "DROPSHIP";
}

function isProcessingOrder(record: Record<string, unknown>): boolean {
  const st = String(record.status || "").toUpperCase();
  return st !== "COMPLETED" && st !== "CANCELLED" && st !== "RTO";
}

function isCompletedOrder(record: Record<string, unknown>): boolean {
  return String(record.status || "").toUpperCase() === "COMPLETED";
}

function isRtoOrAppealOrder(record: Record<string, unknown>): boolean {
  const st = String(record.status || "").toUpperCase();
  const cancelledBy = String(record.cancelledBy || "").toUpperCase();
  return st === "RTO" || (st === "CANCELLED" && cancelledBy === "CUSTOMER");
}

function isCancelledOrder(record: Record<string, unknown>): boolean {
  return String(record.status || "").toUpperCase() === "CANCELLED";
}

function mapEntries(
  colMap: Record<string, Record<string, unknown>> | undefined
): Array<{ id: string; data: Record<string, unknown> }> {
  if (!colMap || typeof colMap !== "object") return [];
  return Object.entries(colMap)
    .filter(([, value]) => value && typeof value === "object")
    .map(([id, data]) => ({ id, data }));
}

function computeSummaryFromData(
  data: BackupPayload["data"]
): BackupSummaryCounts {
  const orders = mapEntries(data.orders);
  const products = mapEntries(data.products);
  const customers = mapEntries(data.customers);
  const usedUtrs = mapEntries(data.used_utrs);
  const bankCredits = mapEntries(data.bank_credits);
  const ganiChats = mapEntries(data.gani_chats);
  const ganiMemory = mapEntries(data.gani_memory);
  const ganiAudits = mapEntries(data.gani_audits);

  let dropshipProducts = 0;
  let normalProducts = 0;
  for (const p of products) {
    if (isDropshipProduct(p.data)) dropshipProducts += 1;
    else normalProducts += 1;
  }

  let processingOrders = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let rtoOrders = 0;
  let ordersWithUtr = 0;
  let totalOrderValue = 0;
  let totalRefundValue = 0;

  for (const o of orders) {
    const rec = o.data;
    if (isProcessingOrder(rec)) processingOrders += 1;
    if (isCompletedOrder(rec)) completedOrders += 1;
    if (isCancelledOrder(rec)) cancelledOrders += 1;
    if (isRtoOrAppealOrder(rec)) rtoOrders += 1;
    if (String(rec.utr || "").trim()) ordersWithUtr += 1;
    const amt = Number(rec.totalAmount ?? rec.amount ?? 0);
    if (Number.isFinite(amt)) totalOrderValue += amt;
    const refAmt = Number(rec.refundAmount ?? 0);
    if (Number.isFinite(refAmt)) totalRefundValue += refAmt;
  }

  let totalDocs = 0;
  for (const colMap of Object.values(data)) {
    if (colMap && typeof colMap === "object") {
      totalDocs += Object.keys(colMap).length;
    }
  }

  return {
    totalDocs,
    totalProducts: products.length,
    dropshipProducts,
    normalProducts,
    totalOrders: orders.length,
    processingOrders,
    completedOrders,
    cancelledOrders,
    rtoOrders,
    customers: customers.length,
    usedUtrs: usedUtrs.length,
    bankCredits: bankCredits.length,
    paymentsAndUtrs: usedUtrs.length + bankCredits.length,
    ordersWithUtr,
    ganiChats: ganiChats.length,
    ganiMemory: ganiMemory.length,
    ganiAudits: ganiAudits.length,
    ganiRecords: ganiChats.length + ganiMemory.length + ganiAudits.length,
    totalOrderValue: Math.round(totalOrderValue),
    totalRefundValue: Math.round(totalRefundValue),
  };
}

function formatOrderItemsSummary(items: unknown): string {
  if (!Array.isArray(items) || items.length === 0) return "-";
  return items
    .map((x) => {
      if (!x || typeof x !== "object") return String(x);
      const obj = x as Record<string, unknown>;
      const label = String(obj.name || obj.title || obj.label || "Item");
      const qty = obj.quantity ?? obj.qty;
      const variant = obj.variant ? ` (${String(obj.variant)})` : "";
      return qty ? `${label}${variant} x${String(qty)}` : `${label}${variant}`;
    })
    .join(", ");
}

function buildOrderAddress(o: Record<string, unknown>): string {
  const parts = [
    o.houseNo,
    o.streetRoad || o.street,
    o.landmark,
    o.address,
    o.city,
    o.district,
    o.state,
    o.pincode,
  ]
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  return parts.length > 0 ? Array.from(new Set(parts)).join(", ") : "-";
}

function getOrderTypeLabel(o: Record<string, unknown>): string {
  const src = String(o.sourceType || "").toUpperCase();
  if (src === "DROPSHIP" || src === "MIXED" || src === "NORMAL") return src;
  const items = Array.isArray(o.items) ? o.items : [];
  let hasDrop = false;
  let hasNormal = false;
  for (const it of items) {
    if (!it || typeof it !== "object") continue;
    const ft = String(
      (it as Record<string, unknown>).fulfillmentType || "NORMAL"
    ).toUpperCase();
    if (ft === "DROPSHIP") hasDrop = true;
    else hasNormal = true;
  }
  if (hasDrop && hasNormal) return "MIXED";
  if (hasDrop) return "DROPSHIP";
  return "NORMAL";
}

function buildOrderSheet(
  sheetName: string,
  title: string,
  entries: Array<{ id: string; data: Record<string, unknown> }>,
  stamp: string,
  tabColor: string
): ExcelSheetDefinition {
  let totalAmountSum = 0;
  const rows: ExcelCellValue[][] = entries.map(({ id, data: o }) => {
    const amt = Number(o.totalAmount ?? o.amount ?? 0);
    const safeAmt = Number.isFinite(amt) ? amt : 0;
    totalAmountSum += safeAmt;

    return [
      String(o.orderId || id),
      String(o.customerName || o.name || "-"),
      String(o.phone || "-"),
      String(o.customerEmail || o.email || "-"),
      formatOrderItemsSummary(o.items),
      getOrderTypeLabel(o),
      safeAmt,
      String(o.paymentStatus || "-"),
      String(o.utr || "-"),
      String(o.status || "PENDING"),
      String(o.trackingId || "-"),
      String(o.expectedDeliveryDate || "-"),
      [o.city, o.state].filter(Boolean).join(", ") || "-",
      buildOrderAddress(o),
      formatDateValue(o.createdAt),
    ];
  });

  return {
    sheetName,
    title,
    subtitle: `Exported: ${stamp} IST  |  Records: ${entries.length}  |  Total Value: ₹${Math.round(totalAmountSum).toLocaleString("en-IN")}`,
    tabColor,
    columns: [
      { header: "Order ID", align: "left", minWidth: 96, maxWidth: 140 },
      { header: "Customer", align: "left", minWidth: 118, maxWidth: 180 },
      { header: "Phone", align: "center", minWidth: 96, maxWidth: 125 },
      { header: "Email", align: "left", minWidth: 130, maxWidth: 205 },
      { header: "Items", align: "left", minWidth: 170, maxWidth: 260 },
      { header: "Order Type", align: "center", minWidth: 85, maxWidth: 115 },
      {
        header: "Amount (INR)",
        align: "right",
        type: "currency",
        minWidth: 100,
        maxWidth: 135,
      },
      { header: "Payment Status", align: "center", minWidth: 105, maxWidth: 140 },
      { header: "UTR", align: "center", minWidth: 115, maxWidth: 165 },
      { header: "Order Status", align: "center", minWidth: 108, maxWidth: 145 },
      { header: "Tracking ID", align: "center", minWidth: 110, maxWidth: 155 },
      { header: "Expected Delivery", align: "center", minWidth: 105, maxWidth: 140 },
      { header: "City / State", align: "left", minWidth: 110, maxWidth: 170 },
      { header: "Full Address", align: "left", minWidth: 165, maxWidth: 260 },
      { header: "Order Date (IST)", align: "center", minWidth: 130, maxWidth: 170 },
    ],
    rows,
    statusColumnIndexes: [5, 7, 9],
    summaryRow: [
      "TOTAL",
      `${entries.length} Orders`,
      "",
      "",
      "",
      "",
      Math.round(totalAmountSum),
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
  };
}

function buildMultiSheetWorkbook(data: BackupPayload["data"]): ExcelSheetDefinition[] {
  const stamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  const orders = mapEntries(data.orders);
  const products = mapEntries(data.products);
  const customers = mapEntries(data.customers);
  const bankCredits = mapEntries(data.bank_credits);
  const usedUtrs = mapEntries(data.used_utrs);

  const processingOrders = orders.filter((e) => isProcessingOrder(e.data));
  const completedOrders = orders.filter((e) => isCompletedOrder(e.data));
  const rtoOrders = orders.filter((e) => isRtoOrAppealOrder(e.data));
  const dropshipProducts = products.filter((e) => isDropshipProduct(e.data));
  const normalProducts = products.filter((e) => !isDropshipProduct(e.data));

  // Sheet 4: RTO & Appeals
  let rtoOrderTotal = 0;
  let rtoRefundTotal = 0;
  let rtoRestockedCount = 0;
  const rtoRows: ExcelCellValue[][] = rtoOrders.map(({ id, data: o }) => {
    const orderAmt = Number(o.totalAmount ?? o.amount ?? 0);
    const safeOrderAmt = Number.isFinite(orderAmt) ? orderAmt : 0;
    const defaultPct = String(o.status || "").toUpperCase() === "RTO" ? 60 : 100;
    const pct = Number(o.refundPercent ?? defaultPct);
    const refundAmt =
      o.refundAmount !== undefined && Number.isFinite(Number(o.refundAmount))
        ? Number(o.refundAmount)
        : Math.round((safeOrderAmt * pct) / 100);
    rtoOrderTotal += safeOrderAmt;
    rtoRefundTotal += refundAmt;
    if (o.restocked) rtoRestockedCount += 1;

    return [
      String(o.orderId || id),
      String(o.customerName || o.name || "-"),
      String(o.phone || "-"),
      safeOrderAmt,
      `${pct}%`,
      refundAmt,
      String(o.utr || "-"),
      String(o.cancelledBy || (String(o.status || "").toUpperCase() === "RTO" ? "COURIER" : "-")),
      String(o.rtoReason || o.cancelReason || o.cancelComment || "-"),
      o.rtoReceived ? "YES" : "NO",
      o.restocked ? "YES" : "NO",
      String(o.refundStatus || "APPEAL_REVIEW"),
      String(o.refundUtr || "-"),
      formatDateValue(o.rtoAt || o.cancelledAt || o.createdAt),
    ];
  });

  // Sheet 5: Dropship Products
  let dropStockTotal = 0;
  const dropRows: ExcelCellValue[][] = dropshipProducts.map(({ id, data: p }) => {
    const cost = Number(p.supplierCost ?? p.costPrice ?? 0);
    const sell = Number(p.price ?? p.salePrice ?? 0);
    const mrp = Number(p.mrp ?? p.comparePrice ?? 0);
    const profit = sell - cost;
    const margin = sell > 0 ? Math.round((profit / sell) * 100) : 0;
    const stock = Number(p.stock ?? 0);
    if (Number.isFinite(stock)) dropStockTotal += stock;

    return [
      String(p.sku || "-"),
      id,
      String(p.name || p.title || "-"),
      String(p.category || "-"),
      String(p.subcategory || "-"),
      String(p.supplierPlatform || "Manual"),
      Number.isFinite(cost) ? cost : 0,
      Number.isFinite(sell) ? sell : 0,
      Number.isFinite(mrp) ? mrp : 0,
      Number.isFinite(profit) ? profit : 0,
      `${margin}%`,
      Number.isFinite(stock) ? stock : 0,
      Number.isFinite(Number(p.gstPercent ?? 0)) ? Number(p.gstPercent ?? 0) : 0,
      p.active === false ? "HIDDEN" : "LIVE",
      String(p.supplierUrl || "-"),
      formatDateValue(p.lastCheckedAt || p.updatedAt || p.createdAt),
    ];
  });

  // Sheet 6: Normal Products
  let normalStockTotal = 0;
  const normalRows: ExcelCellValue[][] = normalProducts.map(({ id, data: p }) => {
    const sell = Number(p.price ?? p.salePrice ?? 0);
    const mrp = Number(p.mrp ?? p.comparePrice ?? 0);
    const stock = Number(p.stock ?? 0);
    if (Number.isFinite(stock)) normalStockTotal += stock;

    return [
      String(p.sku || "-"),
      id,
      String(p.name || p.title || "-"),
      String(p.category || "-"),
      String(p.subcategory || "-"),
      String(p.brand || "-"),
      Number.isFinite(sell) ? sell : 0,
      Number.isFinite(mrp) ? mrp : 0,
      Number.isFinite(stock) ? stock : 0,
      Number.isFinite(Number(p.gstPercent ?? 0)) ? Number(p.gstPercent ?? 0) : 0,
      p.active === false ? "HIDDEN" : "LIVE",
      String(p.fulfillmentType || "NORMAL"),
      formatDateValue(p.updatedAt || p.createdAt),
    ];
  });

  // Sheet 7: Payments & UTRs (bank_credits + used_utrs + order payment refs)
  const paymentRows: ExcelCellValue[][] = [];
  let bankCreditSum = 0;
  let orderPaySum = 0;

  for (const { id, data: c } of bankCredits) {
    const amt = Number(c.amount ?? 0);
    if (Number.isFinite(amt)) bankCreditSum += amt;
    paymentRows.push([
      "BANK_CREDIT",
      id,
      String(c.matchedOrderId || c.orderRef || "-"),
      String(c.payerName || c.senderName || "-"),
      String(c.phone || "-"),
      String(c.utr || c.utrLast6 || id),
      Number.isFinite(amt) ? amt : 0,
      String(c.matchStatus || (c.matchedOrderId ? "MATCHED" : "PENDING")),
      String(c.bankName || "-"),
      "-",
      formatDateValue(c.receivedAt || c.createdAt),
      c.matchScore !== undefined ? `Score: ${String(c.matchScore)}` : "-",
    ]);
  }

  for (const { id, data: u } of usedUtrs) {
    const amt = Number(u.amount ?? u.totalAmount ?? 0);
    paymentRows.push([
      "USED_UTR",
      id,
      String(u.orderId || "-"),
      String(u.customerName || "-"),
      String(u.phone || "-"),
      String(u.utr || id),
      Number.isFinite(amt) ? amt : 0,
      String(u.status || "VERIFIED"),
      String(u.bankName || u.paymentApp || "-"),
      "-",
      formatDateValue(u.usedAt || u.createdAt),
      "-",
    ]);
  }

  for (const { id, data: o } of orders) {
    const utr = String(o.utr || "").trim();
    const refundUtr = String(o.refundUtr || "").trim();
    if (!utr && !refundUtr) continue;
    const amt = Number(o.totalAmount ?? o.amount ?? 0);
    if (Number.isFinite(amt)) orderPaySum += amt;
    paymentRows.push([
      "ORDER_PAYMENT",
      id,
      String(o.orderId || id),
      String(o.customerName || o.name || "-"),
      String(o.phone || "-"),
      utr || "-",
      Number.isFinite(amt) ? amt : 0,
      String(o.paymentStatus || o.status || "PENDING"),
      String(o.paymentMethod || o.paymentApp || "UPI"),
      refundUtr || "-",
      formatDateValue(o.createdAt),
      o.refundStatus ? `Refund: ${String(o.refundStatus)}` : "-",
    ]);
  }

  // Sheet 8: Customers
  let blockedCount = 0;
  const customerRows: ExcelCellValue[][] = customers.map(({ id, data: c }) => {
    if (c.blocked) blockedCount += 1;
    const address =
      [c.address, c.streetRoad, c.landmark].filter(Boolean).join(", ") || "-";
    return [
      id,
      String(c.name || "-"),
      String(c.phone || "-"),
      String(c.email || "-"),
      String(c.dob || "-"),
      address,
      String(c.city || "-"),
      String(c.district || "-"),
      String(c.state || "-"),
      String(c.pincode || "-"),
      c.blocked ? "BLOCKED" : "ACTIVE",
      formatDateValue(c.createdAt),
    ];
  });

  return [
    buildOrderSheet(
      "Orders (All)",
      "LENKA STORES — All Orders",
      orders,
      stamp,
      "FF2B0B3D"
    ),
    buildOrderSheet(
      "Processing Orders",
      "LENKA STORES — Processing Orders",
      processingOrders,
      stamp,
      "FFF59E0B"
    ),
    buildOrderSheet(
      "Completed Orders",
      "LENKA STORES — Completed Orders",
      completedOrders,
      stamp,
      "FF10B981"
    ),
    {
      sheetName: "RTO & Appeals",
      title: "LENKA STORES — RTO & Cancellation Appeals",
      subtitle: `Exported: ${stamp} IST  |  Records: ${rtoOrders.length}  |  Restocked: ${rtoRestockedCount}`,
      tabColor: "FFEA580C",
      columns: [
        { header: "Order ID", align: "left", minWidth: 96, maxWidth: 140 },
        { header: "Customer", align: "left", minWidth: 118, maxWidth: 185 },
        { header: "Phone", align: "center", minWidth: 95, maxWidth: 125 },
        {
          header: "Order Amount (INR)",
          align: "right",
          type: "currency",
          minWidth: 110,
          maxWidth: 140,
        },
        { header: "Eligible Refund %", align: "center", minWidth: 98, maxWidth: 125 },
        {
          header: "Refund Amount (INR)",
          align: "right",
          type: "currency",
          minWidth: 115,
          maxWidth: 145,
        },
        { header: "UTR", align: "center", minWidth: 115, maxWidth: 160 },
        { header: "Cancelled By", align: "center", minWidth: 92, maxWidth: 125 },
        { header: "Reason", align: "left", minWidth: 150, maxWidth: 250 },
        { header: "Parcel Received", align: "center", minWidth: 92, maxWidth: 120 },
        { header: "Restocked", align: "center", minWidth: 82, maxWidth: 110 },
        {
          header: "Appeal / Refund Status",
          align: "center",
          minWidth: 125,
          maxWidth: 170,
        },
        { header: "Refund UTR", align: "center", minWidth: 110, maxWidth: 155 },
        { header: "Date (IST)", align: "center", minWidth: 130, maxWidth: 165 },
      ],
      rows: rtoRows,
      statusColumnIndexes: [9, 10, 11],
      summaryRow: [
        "TOTAL",
        `${rtoOrders.length} Orders`,
        "",
        Math.round(rtoOrderTotal),
        "",
        Math.round(rtoRefundTotal),
        "",
        "",
        "",
        "",
        `${rtoRestockedCount} Restocked`,
        "",
        "",
        "",
      ],
    },
    {
      sheetName: "Dropship Products",
      title: "LENKA STORES — Dropship Products Catalog",
      subtitle: `Exported: ${stamp} IST  |  Products: ${dropshipProducts.length}  |  Total Stock: ${dropStockTotal}`,
      tabColor: "FF7C3AED",
      columns: [
        { header: "SKU", align: "center", minWidth: 82, maxWidth: 120 },
        { header: "Product ID", align: "left", minWidth: 105, maxWidth: 160 },
        { header: "Product Name", align: "left", minWidth: 170, maxWidth: 260 },
        { header: "Category", align: "left", minWidth: 110, maxWidth: 160 },
        { header: "Subcategory", align: "left", minWidth: 100, maxWidth: 150 },
        { header: "Platform", align: "center", minWidth: 100, maxWidth: 145 },
        {
          header: "Supplier Cost (INR)",
          align: "right",
          type: "currency",
          minWidth: 105,
          maxWidth: 135,
        },
        {
          header: "Selling Price (INR)",
          align: "right",
          type: "currency",
          minWidth: 108,
          maxWidth: 140,
        },
        {
          header: "MRP (INR)",
          align: "right",
          type: "currency",
          minWidth: 90,
          maxWidth: 120,
        },
        {
          header: "Est. Profit (INR)",
          align: "right",
          type: "currency",
          minWidth: 100,
          maxWidth: 135,
        },
        { header: "Margin %", align: "center", minWidth: 78, maxWidth: 105 },
        {
          header: "Stock",
          align: "right",
          type: "number",
          minWidth: 70,
          maxWidth: 95,
        },
        {
          header: "GST %",
          align: "center",
          type: "number",
          minWidth: 66,
          maxWidth: 88,
        },
        { header: "Status", align: "center", minWidth: 82, maxWidth: 110 },
        { header: "Supplier URL", align: "left", minWidth: 145, maxWidth: 250 },
        { header: "Last Checked", align: "center", minWidth: 125, maxWidth: 165 },
      ],
      rows: dropRows,
      statusColumnIndexes: [13],
      summaryRow: [
        "TOTAL",
        `${dropshipProducts.length} Items`,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        dropStockTotal,
        "",
        "",
        "",
        "",
      ],
    },
    {
      sheetName: "Normal Products",
      title: "LENKA STORES — Normal Products Catalog",
      subtitle: `Exported: ${stamp} IST  |  Products: ${normalProducts.length}  |  Total Stock: ${normalStockTotal}`,
      tabColor: "FF0EA5E9",
      columns: [
        { header: "SKU", align: "center", minWidth: 82, maxWidth: 120 },
        { header: "Product ID", align: "left", minWidth: 105, maxWidth: 160 },
        { header: "Product Name", align: "left", minWidth: 170, maxWidth: 260 },
        { header: "Category", align: "left", minWidth: 110, maxWidth: 160 },
        { header: "Subcategory", align: "left", minWidth: 100, maxWidth: 150 },
        { header: "Brand", align: "left", minWidth: 95, maxWidth: 140 },
        {
          header: "Selling Price (INR)",
          align: "right",
          type: "currency",
          minWidth: 108,
          maxWidth: 140,
        },
        {
          header: "MRP (INR)",
          align: "right",
          type: "currency",
          minWidth: 90,
          maxWidth: 120,
        },
        {
          header: "Stock",
          align: "right",
          type: "number",
          minWidth: 70,
          maxWidth: 95,
        },
        {
          header: "GST %",
          align: "center",
          type: "number",
          minWidth: 66,
          maxWidth: 88,
        },
        { header: "Status", align: "center", minWidth: 82, maxWidth: 110 },
        { header: "Fulfillment", align: "center", minWidth: 92, maxWidth: 120 },
        { header: "Updated / Created", align: "center", minWidth: 125, maxWidth: 165 },
      ],
      rows: normalRows,
      statusColumnIndexes: [10],
      summaryRow: [
        "TOTAL",
        `${normalProducts.length} Items`,
        "",
        "",
        "",
        "",
        "",
        "",
        normalStockTotal,
        "",
        "",
        "",
        "",
      ],
    },
    {
      sheetName: "Payments & UTRs",
      title: "LENKA STORES — Payments, Bank Credits & Used UTRs",
      subtitle: `Exported: ${stamp} IST  |  Bank Credits: ${bankCredits.length} (₹${Math.round(bankCreditSum).toLocaleString("en-IN")})  |  Used UTRs: ${usedUtrs.length}  |  Order Payment Refs: ₹${Math.round(orderPaySum).toLocaleString("en-IN")}`,
      tabColor: "FF16A34A",
      columns: [
        { header: "Source", align: "center", minWidth: 105, maxWidth: 135 },
        { header: "Doc ID", align: "left", minWidth: 110, maxWidth: 165 },
        { header: "Order ID", align: "left", minWidth: 100, maxWidth: 145 },
        { header: "Customer / Payer", align: "left", minWidth: 120, maxWidth: 185 },
        { header: "Phone", align: "center", minWidth: 96, maxWidth: 125 },
        { header: "UTR / Reference", align: "center", minWidth: 120, maxWidth: 170 },
        {
          header: "Amount (INR)",
          align: "right",
          type: "currency",
          minWidth: 102,
          maxWidth: 135,
        },
        { header: "Status / Match", align: "center", minWidth: 110, maxWidth: 155 },
        { header: "Bank / App", align: "center", minWidth: 100, maxWidth: 145 },
        { header: "Refund UTR", align: "center", minWidth: 110, maxWidth: 155 },
        { header: "Date (IST)", align: "center", minWidth: 130, maxWidth: 165 },
        { header: "Notes", align: "left", minWidth: 120, maxWidth: 210 },
      ],
      rows: paymentRows,
      statusColumnIndexes: [7],
      summaryRow: [
        "TOTAL",
        `${paymentRows.length} Entries`,
        "",
        `Credits: ${bankCredits.length}`,
        `UTRs: ${usedUtrs.length}`,
        "",
        Math.round(orderPaySum),
        "",
        "",
        "",
        "",
        `Order Refs total (Bank Credits: ₹${Math.round(bankCreditSum).toLocaleString("en-IN")})`,
      ],
    },
    {
      sheetName: "Customers",
      title: "LENKA STORES — Registered Customers",
      subtitle: `Exported: ${stamp} IST  |  Total: ${customers.length}  |  Active: ${customers.length - blockedCount}  |  Blocked: ${blockedCount}`,
      tabColor: "FF4F46E5",
      columns: [
        { header: "Customer ID", align: "left", minWidth: 110, maxWidth: 165 },
        { header: "Name", align: "left", minWidth: 120, maxWidth: 185 },
        { header: "Phone", align: "center", minWidth: 96, maxWidth: 125 },
        { header: "Email", align: "left", minWidth: 135, maxWidth: 210 },
        { header: "DOB", align: "center", minWidth: 90, maxWidth: 120 },
        { header: "Address", align: "left", minWidth: 160, maxWidth: 260 },
        { header: "City", align: "left", minWidth: 96, maxWidth: 145 },
        { header: "District", align: "left", minWidth: 96, maxWidth: 145 },
        { header: "State", align: "left", minWidth: 96, maxWidth: 145 },
        { header: "Pincode", align: "center", minWidth: 80, maxWidth: 105 },
        { header: "Status", align: "center", minWidth: 84, maxWidth: 110 },
        { header: "Created At", align: "center", minWidth: 130, maxWidth: 165 },
      ],
      rows: customerRows,
      statusColumnIndexes: [10],
      summaryRow: [
        "TOTAL",
        `${customers.length} Customers`,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        `${blockedCount} Blocked`,
        "",
      ],
    },
  ];
}

function buildColumnConfig(key: string): {
  column: ExcelColumn;
  isStatus: boolean;
} {
  const lower = key.toLowerCase();
  const isCurrency =
    lower === "amount" ||
    lower === "totalamount" ||
    lower === "refundamount" ||
    lower === "price" ||
    lower === "saleprice" ||
    lower === "mrp" ||
    lower === "compareprice" ||
    lower === "suppliercost" ||
    lower === "minorder";
  const isNumber =
    lower === "stock" ||
    lower === "qty" ||
    lower === "quantity" ||
    lower === "gstpercent";
  const isStatus =
    lower.includes("status") ||
    lower === "active" ||
    lower === "matched" ||
    lower === "restocked";

  if (isCurrency) {
    return {
      column: {
        header: `${formatHeaderLabel(key)} (INR)`,
        align: "right",
        type: "currency",
        minWidth: 100,
        maxWidth: 140,
      },
      isStatus: false,
    };
  }
  if (isNumber) {
    return {
      column: {
        header: formatHeaderLabel(key),
        align: "right",
        type: "number",
        minWidth: 72,
        maxWidth: 105,
      },
      isStatus: false,
    };
  }
  const centered =
    isStatus ||
    lower.includes("phone") ||
    lower.includes("utr") ||
    lower.includes("pincode") ||
    lower.includes("date") ||
    lower.endsWith("at") ||
    lower === "sku" ||
    lower === "code";

  return {
    column: {
      header: formatHeaderLabel(key),
      align: centered ? "center" : "left",
      minWidth: lower === "id" || lower === "orderid" ? 95 : 88,
      maxWidth:
        lower.includes("address") ||
        lower.includes("description") ||
        lower.includes("items") ||
        lower.includes("url") ||
        lower.includes("link") ||
        lower.includes("comment") ||
        lower.includes("message")
          ? 250
          : 190,
    },
    isStatus,
  };
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function DataBackupCenter() {
  const [includeScreenshots, setIncludeScreenshots] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [warnMsg, setWarnMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [backupMeta, setBackupMeta] = useState<BackupMetaRecord | null>(null);
  const [snapshotVault, setSnapshotVault] = useState<SnapshotVault | null>(null);

  const [restorePreview, setRestorePreview] = useState<BackupPayload | null>(null);
  const [restoreMode, setRestoreMode] = useState<"merge" | "overwrite">("merge");
  const [restoring, setRestoring] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const busy = busyAction !== null;

  async function loadMeta() {
    try {
      const snap = await getDoc(doc(adminDb, "stats", "backup_meta"));
      if (snap.exists()) {
        setBackupMeta(snap.data() as BackupMetaRecord);
      }
    } catch {
      // Ignore silent meta read issues
    }
  }

  useEffect(() => {
    loadMeta();
  }, []);

  const daysSinceBackup = (() => {
    if (!backupMeta?.lastBackupAt) return null;
    const diff = Date.now() - new Date(backupMeta.lastBackupAt).getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  })();

  const displayedSummary = snapshotVault?.summary ?? backupMeta?.summary ?? null;
  const displayedCollectionCounts =
    snapshotVault?.payload.meta.collectionCounts ??
    backupMeta?.collectionCounts ??
    null;
  const displayedErrors =
    snapshotVault?.collectionErrors ?? backupMeta?.collectionErrors ?? [];

  const restoreSummary = useMemo(() => {
    if (!restorePreview) return null;
    return computeSummaryFromData(restorePreview.data);
  }, [restorePreview]);

  const vaultStaleForMediaToggle =
    snapshotVault !== null &&
    snapshotVault.payload.meta.includeScreenshots !== includeScreenshots;

  async function scanAllAndSaveSnapshot(): Promise<SnapshotVault> {
    const data: BackupPayload["data"] = {};
    const collectionCounts: Record<string, number> = {};
    const collectionErrors: string[] = [];
    let totalDocs = 0;

    for (const colName of BACKUP_COLLECTIONS) {
      try {
        const snap = await getDocs(collection(adminDb, colName));
        data[colName] = {};
        snap.forEach((d) => {
          const raw = d.data() as Record<string, unknown>;
          data[colName][d.id] = includeScreenshots
            ? raw
            : (stripLargeImages(raw) as Record<string, unknown>);
        });
        collectionCounts[colName] = snap.size;
        totalDocs += snap.size;
      } catch (err) {
        data[colName] = {};
        collectionCounts[colName] = 0;
        const msg = err instanceof Error ? err.message : "read failed";
        collectionErrors.push(`${colName} (${msg})`);
      }
    }

    const summary = computeSummaryFromData(data);
    const createdAt = new Date().toISOString();
    const dateTag = createdAt.slice(0, 10);
    const filename = `lenka-stores-backup-${dateTag}.json`;

    const payload: BackupPayload = {
      meta: {
        app: "LENKA STORES",
        version: "2.0",
        createdAt,
        includeScreenshots,
        collectionCounts,
        totalDocs,
        summary,
        ...(collectionErrors.length > 0 ? { collectionErrors } : {}),
      },
      data,
    };

    const jsonText = JSON.stringify(payload, null, 2);
    const sizeKb = Math.round(new Blob([jsonText]).size / 1024);

    const metaObj: BackupMetaRecord = {
      lastBackupAt: createdAt,
      lastBackupFile: filename,
      lastTotalDocs: totalDocs,
      lastSizeKb: sizeKb,
      includeScreenshots,
      collectionCounts,
      collectionErrors,
      summary,
    };

    await setDoc(
      doc(adminDb, "stats", "backup_meta"),
      { ...metaObj, updatedAt: serverTimestamp() },
      { merge: true }
    );

    const vault: SnapshotVault = {
      payload,
      jsonText,
      filename,
      sizeKb,
      summary,
      collectionErrors,
    };

    setBackupMeta(metaObj);
    setSnapshotVault(vault);
    return vault;
  }

  async function handleScanAndSaveSnapshot() {
    setBusyAction("scan");
    setErrorMsg("");
    setWarnMsg("");
    setStatusMsg(
      `Scanning all ${BACKUP_COLLECTIONS.length} admin collections via adminDb...`
    );
    try {
      const vault = await scanAllAndSaveSnapshot();
      setStatusMsg(
        `Snapshot saved to stats/backup_meta and ready in memory: ${vault.summary.totalDocs} records (~${vault.sizeKb} KB). Use the separate download buttons below when ready.`
      );
      if (vault.collectionErrors.length > 0) {
        setWarnMsg(
          `Some collections returned read warnings: ${vault.collectionErrors.join(", ")}`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Backup scan failed. Please verify admin sign-in and Firestore rules."
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadJsonVault() {
    setBusyAction("json");
    setErrorMsg("");
    setWarnMsg("");
    try {
      let vault = snapshotVault;
      if (!vault || vaultStaleForMediaToggle) {
        setStatusMsg(
          vaultStaleForMediaToggle
            ? "Media setting changed — refreshing snapshot before download..."
            : "Scanning all admin collections to prepare Restore Vault (.JSON)..."
        );
        vault = await scanAllAndSaveSnapshot();
      }
      triggerDownload(vault.filename, vault.jsonText, "application/json");
      setStatusMsg(
        `Restore Vault downloaded: ${vault.filename} (${vault.summary.totalDocs} records, ~${vault.sizeKb} KB).`
      );
      if (vault.collectionErrors.length > 0) {
        setWarnMsg(
          `Some collections had read warnings during snapshot: ${vault.collectionErrors.join(", ")}`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not generate JSON vault."
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadAllDocumentsXlsx() {
    setBusyAction("xlsx");
    setErrorMsg("");
    setWarnMsg("");
    try {
      let vault = snapshotVault;
      if (!vault) {
        setStatusMsg(
          "Scanning all admin collections to build multi-sheet Excel workbook..."
        );
        vault = await scanAllAndSaveSnapshot();
      } else {
        setStatusMsg("Building multi-sheet styled Excel workbook (.XLSX)...");
      }

      const sheets = buildMultiSheetWorkbook(vault.payload.data);
      const dateTag = new Date().toISOString().slice(0, 10);
      const outFile = await exportMultiSheetExcel({
        filename: `lenka-stores-all-documents-${dateTag}`,
        sheets,
      });

      setStatusMsg(
        `Multi-sheet Excel downloaded: ${outFile} (${sheets.length} tabs covering orders, RTO, dropship/normal products, payments & customers).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Multi-sheet Excel generation failed."
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleEmergencyEmailBackup() {
    setBusyAction("email");
    setErrorMsg("");
    setWarnMsg("");
    try {
      let vault = snapshotVault;
      if (!vault || vaultStaleForMediaToggle) {
        setStatusMsg(
          "Scanning full database before sending Emergency Backup Email..."
        );
        vault = await scanAllAndSaveSnapshot();
      } else {
        setStatusMsg(`Sending emergency backup snapshot to ${EMERGENCY_EMAIL}...`);
      }

      const shouldAttachInlineJson = vault.jsonText.length <= 60_000;
      const res = await fetch("/api/admin/emergency-backup-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: vault.filename,
          createdAt: vault.payload.meta.createdAt,
          sizeKb: vault.sizeKb,
          includeScreenshots: vault.payload.meta.includeScreenshots,
          collectionCounts: vault.payload.meta.collectionCounts,
          collectionErrors: vault.collectionErrors,
          summary: vault.summary,
          ...(shouldAttachInlineJson ? { backupJson: vault.jsonText } : {}),
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        skipped?: boolean;
        target?: string;
        missingEnv?: string[];
        inlineJsonIncluded?: boolean;
        reason?: string;
        error?: string;
      };

      if (json.ok) {
        setStatusMsg(
          `Emergency backup email sent to ${json.target || EMERGENCY_EMAIL}! ${
            json.inlineJsonIncluded
              ? "Compact full JSON was embedded in the plain-text copy."
              : `Full JSON (~${vault.sizeKb} KB) was kept out of email body to prevent clipping — download Restore Vault (.JSON) for offline storage.`
          }`
        );
      } else if (json.skipped) {
        const envHint =
          Array.isArray(json.missingEnv) && json.missingEnv.length > 0
            ? `Missing env vars: ${json.missingEnv.join(", ")}. `
            : "";
        setWarnMsg(
          `${envHint}${json.reason || "Email transport is not configured yet."} Your snapshot is still saved in memory and ready to download below.`
        );
        setStatusMsg("");
      } else {
        setErrorMsg(
          json.error ||
            "Emergency backup email failed. Verify MAIL_SCRIPT_URL and MAIL_WEBHOOK_SECRET."
        );
        setStatusMsg("");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Emergency backup email request failed."
      );
      setStatusMsg("");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSingleSheetExport(colName: string) {
    setBusyAction(`single:${colName}`);
    setErrorMsg("");
    setWarnMsg("");
    setStatusMsg(`Generating formatted Excel for ${colName}...`);
    try {
      const snap = await getDocs(collection(adminDb, colName));
      if (snap.empty) {
        setStatusMsg(`No records found in "${colName}".`);
        return;
      }

      const docsList: Record<string, unknown>[] = [];
      const keysSet = new Set<string>(["id"]);
      snap.forEach((d) => {
        const record = { id: d.id, ...(d.data() as Record<string, unknown>) };
        Object.keys(record).forEach((k) => {
          const lower = k.toLowerCase();
          if (lower === "screenshot" || lower === "paymentscreenshot") return;
          keysSet.add(k);
        });
        docsList.push(record);
      });

      const keys = Array.from(keysSet);
      const columns: ExcelColumn[] = [];
      const statusColumnIndexes: number[] = [];

      keys.forEach((key, idx) => {
        const { column, isStatus } = buildColumnConfig(key);
        columns.push(column);
        if (isStatus) statusColumnIndexes.push(idx);
      });

      const rows: ExcelCellValue[][] = docsList.map((r) =>
        keys.map((k) => formatExcelCell(r[k]))
      );

      const summaryRow: ExcelCellValue[] = keys.map((key, idx) => {
        if (idx === 0) return "TOTAL";
        if (idx === 1) return `${docsList.length} Records`;
        if (columns[idx].type === "currency") {
          return docsList.reduce((sum, r) => {
            const n = Number(r[key]);
            return sum + (Number.isFinite(n) ? n : 0);
          }, 0);
        }
        return "";
      });

      const dateTag = new Date().toISOString().slice(0, 10);
      const label = EXPORT_LABELS[colName] || formatHeaderLabel(colName);

      exportStyledExcel({
        filename: `lenka-${colName}-${dateTag}`,
        sheetName: label,
        title: `LENKA STORES — ${label}`,
        subtitle: `Exported: ${new Date().toLocaleString("en-IN")} IST  |  Total Records: ${docsList.length}  |  Columns: ${keys.length}`,
        columns,
        rows,
        statusColumnIndexes,
        summaryRow,
      });

      setStatusMsg(
        `Formatted Excel downloaded: lenka-${colName}-${dateTag}.xlsx (${docsList.length} rows).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Excel export failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePickRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg("");
    setWarnMsg("");
    setStatusMsg("");
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!parsed?.meta || !parsed?.data || typeof parsed.data !== "object") {
        throw new Error("Invalid LENKA STORES backup JSON format.");
      }
      setRestorePreview(parsed);
    } catch (err) {
      setRestorePreview(null);
      setErrorMsg(
        err instanceof Error ? err.message : "Could not read backup file."
      );
    } finally {
      e.target.value = "";
    }
  }

  async function handleRunRestore() {
    if (!restorePreview || restoring) return;
    setRestoring(true);
    setErrorMsg("");
    setWarnMsg("");
    setStatusMsg("Restoring records to Firestore via adminDb...");
    let restoredCount = 0;

    try {
      for (const [colName, docsMap] of Object.entries(restorePreview.data)) {
        if (!docsMap || typeof docsMap !== "object") continue;
        for (const [docId, docData] of Object.entries(docsMap)) {
          if (!docData || typeof docData !== "object") continue;
          const cleanData: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(docData)) {
            if (v !== "[EXCLUDED_SCREENSHOT]" && v !== "[EXCLUDED_VIDEO]") {
              cleanData[k] = v;
            }
          }
          await setDoc(doc(adminDb, colName, docId), cleanData, {
            merge: restoreMode === "merge",
          });
          restoredCount += 1;
        }
      }
      setStatusMsg(
        `Restore complete! ${restoredCount} records restored safely (${restoreMode}).`
      );
      setRestorePreview(null);
      await loadMeta();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Restore failed midway."
      );
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div
      className="space-y-6"
      style={{ color: "var(--admin-text, #F8F6FA)" }}
    >
      {/* Health Banner */}
      <div
        className="rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4"
        style={{
          background: "var(--admin-card, #1A101C)",
          borderColor: "var(--admin-border, #472847)",
        }}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold">Data Vault &amp; Backup Center</h2>
            <p className="text-xs opacity-75 mt-0.5">
              Full admin backup across all {BACKUP_COLLECTIONS.length} collections
              (Normal &amp; Dropship products, orders, payments, customers, settings,
              GANI &amp; monitoring logs) powered by <code className="font-mono">adminDb</code>.
            </p>
            {backupMeta?.lastBackupAt ? (
              <p className="text-xs mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Last snapshot:{" "}
                  {new Date(backupMeta.lastBackupAt).toLocaleString("en-IN")}
                </span>
                <span className="opacity-70">
                  · {backupMeta.lastTotalDocs ?? 0} records • ~
                  {backupMeta.lastSizeKb ?? 0} KB
                </span>
                {snapshotVault && !vaultStaleForMediaToggle && (
                  <span className="rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Vault Ready in Memory
                  </span>
                )}
              </p>
            ) : (
              <p className="text-xs mt-2 inline-flex items-center gap-1.5 text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                No backup recorded yet — run your first full snapshot scan below.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={loadMeta}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium hover:opacity-90 transition disabled:opacity-50"
          style={{
            background: "var(--admin-surface, #101316)",
            borderColor: "var(--admin-border, #472847)",
          }}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Status
        </button>
      </div>

      {daysSinceBackup !== null && daysSinceBackup >= 7 && (
        <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 px-4 py-3 text-xs text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          It has been {daysSinceBackup} days since your last backup. Recommended:
          weekly backup (daily during Diwali peak sales).
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {warnMsg && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{warnMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Step 1: Full Scan, Manual Downloads & Emergency Email */}
      <div
        className="rounded-2xl border p-5 space-y-5"
        style={{
          background: "var(--admin-card, #1A101C)",
          borderColor: "var(--admin-border, #472847)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-semibold">
                Full Admin Backup Suite ({BACKUP_COLLECTIONS.length} Collections)
              </h3>
              <p className="text-xs opacity-70">
                Scan &amp; save a snapshot first without auto-downloading, then
                download the Restore Vault (.JSON), the 8-tab Workbook (.XLSX), or
                trigger an Emergency Email report.
              </p>
            </div>
          </div>

          <label
            className="flex items-center gap-2 text-xs cursor-pointer rounded-xl border px-3 py-2"
            style={{
              background: "var(--admin-surface, #101316)",
              borderColor: "var(--admin-border, #472847)",
            }}
          >
            <input
              type="checkbox"
              checked={includeScreenshots}
              onChange={(e) => setIncludeScreenshots(e.target.checked)}
              className="accent-amber-400"
            />
            <span>Include Payment Screenshots &amp; Chat Media</span>
          </label>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleScanAndSaveSnapshot}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 text-[#101316] font-semibold text-xs px-4 py-3.5 hover:bg-amber-300 transition disabled:opacity-50"
          >
            {busyAction === "scan" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Database className="w-4 h-4" />
            )}
            Backup All (Scan &amp; Save Snapshot)
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadJsonVault}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-200 font-semibold text-xs px-4 py-3.5 hover:bg-amber-500/25 transition disabled:opacity-50"
          >
            {busyAction === "json" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Download Restore Vault (.JSON)
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadAllDocumentsXlsx}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 text-emerald-200 font-semibold text-xs px-4 py-3.5 hover:bg-emerald-500/25 transition disabled:opacity-50"
          >
            {busyAction === "xlsx" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            Download All Documents (.XLSX)
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleEmergencyEmailBackup}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-400/50 bg-rose-500/15 text-rose-200 font-semibold text-xs px-4 py-3.5 hover:bg-rose-500/25 transition disabled:opacity-50"
          >
            {busyAction === "email" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mail className="w-4 h-4" />
            )}
            Emergency Mode: Send Full Backup to Email
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-70">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            Store downloaded backups in a private Google Drive folder (never public links) and an offline laptop copy.
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-300 shrink-0" />
            Emergency Email target: <strong className="opacity-100">{EMERGENCY_EMAIL}</strong>
          </span>
        </div>

        {vaultStaleForMediaToggle && (
          <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            Screenshot/media setting changed since the last scan. Downloading JSON or sending
            Emergency Email will re-scan automatically to match your new choice.
          </div>
        )}

        {/* Snapshot Summary Dashboard */}
        {displayedSummary && (
          <div
            className="rounded-xl border p-4 space-y-4"
            style={{
              background: "var(--admin-surface, #101316)",
              borderColor: "var(--admin-border, #472847)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                {snapshotVault
                  ? "Live Snapshot Summary (Ready in Memory)"
                  : "Last Saved Snapshot Summary"}
              </h4>
              <span className="text-[11px] opacity-70">
                {displayedSummary.totalDocs} total records · Order Value ₹
                {displayedSummary.totalOrderValue.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <SummaryCard
                icon={<Package className="w-3.5 h-3.5 text-sky-300" />}
                label="Total Products"
                value={displayedSummary.totalProducts}
                sub={`${displayedSummary.normalProducts} Normal · ${displayedSummary.dropshipProducts} Dropship`}
              />
              <SummaryCard
                icon={<Package className="w-3.5 h-3.5 text-violet-300" />}
                label="Dropship Products"
                value={displayedSummary.dropshipProducts}
                sub="Sourcing catalog"
              />
              <SummaryCard
                icon={<Package className="w-3.5 h-3.5 text-cyan-300" />}
                label="Normal Products"
                value={displayedSummary.normalProducts}
                sub="In-house catalog"
              />
              <SummaryCard
                icon={<ShoppingBag className="w-3.5 h-3.5 text-amber-300" />}
                label="Total Orders"
                value={displayedSummary.totalOrders}
                sub={`${displayedSummary.processingOrders} Proc · ${displayedSummary.completedOrders} Done`}
              />
              <SummaryCard
                icon={<RotateCcw className="w-3.5 h-3.5 text-orange-300" />}
                label="RTO & Appeals"
                value={displayedSummary.rtoOrders}
                sub={`${displayedSummary.cancelledOrders} total cancelled`}
              />
              <SummaryCard
                icon={<Users className="w-3.5 h-3.5 text-indigo-300" />}
                label="Customers"
                value={displayedSummary.customers}
                sub="Registered profiles"
              />
              <SummaryCard
                icon={<Wallet className="w-3.5 h-3.5 text-emerald-300" />}
                label="Payments / UTRs"
                value={displayedSummary.paymentsAndUtrs}
                sub={`${displayedSummary.usedUtrs} UTRs · ${displayedSummary.bankCredits} credits`}
              />
              <SummaryCard
                icon={<Bot className="w-3.5 h-3.5 text-fuchsia-300" />}
                label="GANI Records"
                value={displayedSummary.ganiRecords}
                sub={`${displayedSummary.ganiChats} chats · ${displayedSummary.ganiMemory} mem · ${displayedSummary.ganiAudits} audit`}
              />
              <SummaryCard
                icon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                label="Completed Orders"
                value={displayedSummary.completedOrders}
                sub="Delivered / closed"
              />
              <SummaryCard
                icon={<Loader2 className="w-3.5 h-3.5 text-amber-300" />}
                label="Processing Orders"
                value={displayedSummary.processingOrders}
                sub="Active pipeline"
              />
            </div>

            {displayedCollectionCounts && (
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="text-[11px] font-semibold opacity-75">
                  All {Object.keys(displayedCollectionCounts).length} Collections Breakdown
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-[11px]">
                  {Object.entries(displayedCollectionCounts).map(([col, cnt]) => (
                    <div
                      key={col}
                      className="rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2"
                      style={{ borderColor: "var(--admin-border, #472847)" }}
                    >
                      <span className="opacity-80 truncate">{col}</span>
                      <span className="font-semibold">{cnt}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {displayedErrors.length > 0 && (
              <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                <strong>Collection read warnings:</strong> {displayedErrors.join(", ")}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Existing Individual Formatted Excel Exports (Preserved) */}
      <div
        className="rounded-2xl border p-5 space-y-4"
        style={{
          background: "var(--admin-card, #1A101C)",
          borderColor: "var(--admin-border, #472847)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
          <div>
            <h3 className="text-base font-semibold">
              Individual Excel Exports (.XLSX)
            </h3>
            <p className="text-xs opacity-70">
              Quick single-collection bordered spreadsheets for offline packing,
              tax/GST audits, and daily payment checks.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { id: "orders", label: "Orders Sheet" },
            { id: "customers", label: "Customers List" },
            { id: "bank_credits", label: "Bank Credits / UTRs" },
            { id: "products", label: "Products Catalog" },
            { id: "coupons", label: "Coupons & Offers" },
            { id: "support_chats", label: "Support Tickets" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={busy}
              onClick={() => handleSingleSheetExport(item.id)}
              className="inline-flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium hover:border-emerald-400/60 transition disabled:opacity-50"
              style={{
                background: "var(--admin-surface, #101316)",
                borderColor: "var(--admin-border, #472847)",
              }}
            >
              <span>{item.label}</span>
              {busyAction === `single:${item.id}` ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 opacity-75" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Safe Restore Section */}
      <div
        className="rounded-2xl border p-5 space-y-4"
        style={{
          background: "var(--admin-card, #1A101C)",
          borderColor: "var(--admin-border, #472847)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Upload className="w-5 h-5 text-sky-400" />
            <div>
              <h3 className="text-base font-semibold">Restore from Backup (.JSON)</h3>
              <p className="text-xs opacity-70">
                Upload a saved backup file to preview Normal vs Dropship products,
                orders, customers, payments, RTO &amp; GANI counts before restoring.
              </p>
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handlePickRestoreFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold hover:border-sky-400/70 transition"
            style={{
              background: "var(--admin-surface, #101316)",
              borderColor: "var(--admin-border, #472847)",
            }}
          >
            <Upload className="w-3.5 h-3.5" />
            Choose Backup JSON File
          </button>
        </div>

        {restorePreview && (
          <div
            className="rounded-xl border p-4 space-y-4"
            style={{
              background: "var(--admin-surface, #101316)",
              borderColor: "var(--admin-border, #472847)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-sky-400">
                Preview Ready: {restoreSummary?.totalDocs ?? restorePreview.meta.totalDocs} total records
              </span>
              <span className="opacity-70">
                Created: {new Date(restorePreview.meta.createdAt).toLocaleString("en-IN")}
              </span>
            </div>

            {restoreSummary && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2 text-xs">
                <SummaryCard
                  label="Normal Products"
                  value={restoreSummary.normalProducts}
                  compact
                />
                <SummaryCard
                  label="Dropship Products"
                  value={restoreSummary.dropshipProducts}
                  compact
                />
                <SummaryCard
                  label="Orders"
                  value={restoreSummary.totalOrders}
                  sub={`${restoreSummary.processingOrders} proc · ${restoreSummary.completedOrders} done`}
                  compact
                />
                <SummaryCard
                  label="Customers"
                  value={restoreSummary.customers}
                  compact
                />
                <SummaryCard
                  label="Payments / UTRs"
                  value={restoreSummary.paymentsAndUtrs}
                  sub={`${restoreSummary.usedUtrs} UTR · ${restoreSummary.bankCredits} bank`}
                  compact
                />
                <SummaryCard
                  label="RTO & Appeals"
                  value={restoreSummary.rtoOrders}
                  compact
                />
                <SummaryCard
                  label="GANI Records"
                  value={restoreSummary.ganiRecords}
                  sub={`${restoreSummary.ganiChats}c · ${restoreSummary.ganiMemory}m · ${restoreSummary.ganiAudits}a`}
                  compact
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {Object.entries(restorePreview.data).map(([col, docsMap]) => (
                <div
                  key={col}
                  className="rounded-lg border px-3 py-2 flex items-center justify-between"
                  style={{ borderColor: "var(--admin-border, #472847)" }}
                >
                  <span className="opacity-80 truncate">{col}</span>
                  <span className="font-semibold">
                    {docsMap && typeof docsMap === "object"
                      ? Object.keys(docsMap).length
                      : 0}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="restoreMode"
                  checked={restoreMode === "merge"}
                  onChange={() => setRestoreMode("merge")}
                />
                <span>
                  <strong>Safe Merge (Recommended)</strong> — keeps existing newer fields
                </span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="restoreMode"
                  checked={restoreMode === "overwrite"}
                  onChange={() => setRestoreMode("overwrite")}
                />
                <span>
                  <strong>Full Replace</strong> — overwrites matching IDs with backup snapshot
                </span>
              </label>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={restoring}
                onClick={handleRunRestore}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-500 text-white font-semibold text-xs px-5 py-2.5 hover:bg-sky-400 transition disabled:opacity-50"
              >
                {restoring && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm &amp; Restore Data
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={() => setRestorePreview(null)}
                className="rounded-xl border px-4 py-2.5 text-xs font-medium opacity-80 hover:opacity-100"
                style={{ borderColor: "var(--admin-border, #472847)" }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  sub,
  compact = false,
}: {
  icon?: React.ReactNode;
  label: string;
  value: number;
  sub?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border ${compact ? "px-3 py-2" : "p-3"} flex flex-col gap-1`}
      style={{
        background: "var(--admin-card, #1A101C)",
        borderColor: "var(--admin-border, #472847)",
      }}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[11px] opacity-75 truncate">{label}</span>
        {icon}
      </div>
      <div className={`${compact ? "text-base" : "text-lg"} font-bold leading-tight`}>
        {value.toLocaleString("en-IN")}
      </div>
      {sub && <div className="text-[10px] opacity-60 truncate">{sub}</div>}
    </div>
  );
}
