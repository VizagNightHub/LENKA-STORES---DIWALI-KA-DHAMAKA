"use client";

import { deleteDoc, doc, getDoc, updateDoc } from "firebase/firestore";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  MessageCircle,
  PackageCheck,
  Printer,
  RefreshCcw,
  RotateCcw,
  Trash2,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { exportStyledExcel } from "@/lib/exportStyledExcel";
import { adminDb as db } from "@/lib/firebase";
import { printOrderInvoice } from "@/lib/printInvoice";

export interface OrderItem {
  id?: string;
  name: string;
  variant?: string;
  quantity?: number;
  qty?: number;
  price: number;
}

export interface OrderRecord {
  id: string;
  orderId?: string;
  customerName?: string;
  phone?: string;
  altPhone?: string;
  pincode?: string;
  state?: string;
  district?: string;
  city?: string;
  streetRoad?: string;
  street?: string;
  landmark?: string;
  houseNo?: string;
  address?: string;
  items?: OrderItem[];
  totalAmount?: number;
  utr?: string;
  screenshot?: string;
  status?: string;
  paymentStatus?: string;
  trackingId?: string;
  expectedDeliveryDate?: string;
  cancelReason?: string;
  cancelComment?: string;
  cancelledBy?: string;
  cancelledAt?: unknown;
  dispatchedAt?: unknown;
  createdAt?: unknown;
  rtoAt?: unknown;
  rtoReason?: string;
  rtoReceived?: boolean;
  restocked?: boolean;
  restockedAt?: unknown;
  refundStatus?:
    | "APPEAL_REVIEW"
    | "APPEAL_UNDER_PROCESS"
    | "REFUND_PENDING"
    | "REFUNDED"
    | "NO_REFUND_NEEDED"
    | string;
  refundPercent?: number;
  refundUtr?: string;
  refundAmount?: number;
  appealApprovedAt?: unknown;
  refundedAt?: unknown;
}

type OrderFilter =
  | "PROCESSING"
  | "COMPLETED"
  | "CANCELLED"
  | "RTO"
  | "REFUNDS"
  | "ALL";

type TimePeriod = "DAILY" | "WEEKLY" | "MONTHLY" | "ALL";

const RTO_REASONS = [
  "Customer unreachable / switched off",
  "Customer refused parcel at doorstep",
  "Wrong / incomplete delivery address",
  "Customer requested cancel after dispatch",
  "Damaged in transit",
  "Other courier return reason",
];

function toDateObj(raw: unknown): Date | null {
  if (!raw) return null;
  if (typeof raw === "number") {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw === "string") {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const ts = raw as { seconds?: number; toDate?: () => Date };
  if (typeof ts?.toDate === "function") {
    const d = ts.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof ts?.seconds === "number") {
    const d = new Date(ts.seconds * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatDate(raw: unknown): string {
  const d = toDateObj(raw);
  return d ? d.toLocaleString("en-IN") : "-";
}

function isWithinPeriod(raw: unknown, period: TimePeriod): boolean {
  if (period === "ALL") return true;
  const d = toDateObj(raw);
  if (!d) return false;
  const now = new Date();
  if (period === "DAILY") {
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }
  const diffMs = now.getTime() - d.getTime();
  if (period === "WEEKLY") return diffMs >= 0 && diffMs <= 7 * 86400000;
  if (period === "MONTHLY") return diffMs >= 0 && diffMs <= 30 * 86400000;
  return true;
}

function isCustomerCancelled(order: OrderRecord): boolean {
  return (
    order.status === "CANCELLED" &&
    String(order.cancelledBy || "").toUpperCase() === "CUSTOMER"
  );
}

function isRtoOrder(order: OrderRecord): boolean {
  return String(order.status || "").toUpperCase() === "RTO";
}

function getAutoRefundTier(order: OrderRecord): {
  pct: number;
  label: string;
} {
  const st = String(order.status || "").toUpperCase();
  if (st === "CANCELLED" && String(order.cancelledBy || "").toUpperCase() !== "CUSTOMER") {
    return { pct: 100, label: "Store cancellation (100%)" };
  }
  if (st === "RTO") {
    return { pct: 60, label: "Doorstep / RTO return (60%)" };
  }
  if (order.dispatchedAt || (order.trackingId && order.trackingId.trim())) {
    return { pct: 80, label: "Post-dispatch cancellation (80%)" };
  }
  const orderedAt = toDateObj(order.createdAt);
  const cancelledAt = toDateObj(order.cancelledAt || order.rtoAt) || new Date();
  if (orderedAt) {
    const diffHours = (cancelledAt.getTime() - orderedAt.getTime()) / 3600000;
    if (diffHours <= 48) {
      return { pct: 100, label: "Within 48 hrs pre-dispatch (100%)" };
    }
  }
  return { pct: 100, label: "Pre-dispatch guideline (100%)" };
}

function needsRefundQueue(order: OrderRecord): boolean {
  const st = String(order.status || "").toUpperCase();
  if (st !== "CANCELLED" && st !== "RTO") return false;
  const rf = String(order.refundStatus || "").toUpperCase();
  return rf === "REFUND_PENDING";
}

async function adjustOrderStock(
  items: OrderItem[] | undefined,
  deltaSign: 1 | -1
) {
  if (!Array.isArray(items)) return;
  for (const item of items) {
    if (!item.id || !item.variant) continue;
    const qty = Number(item.quantity ?? item.qty ?? 1);
    if (qty <= 0) continue;
    try {
      const ref = doc(db, "products", item.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) continue;
      const data = snap.data();
      if (!Array.isArray(data.variants)) continue;
      const updated = data.variants.map((v: { label: string; stock: number }) =>
        v.label === item.variant
          ? {
              ...v,
              stock: Math.max(0, (Number(v.stock) || 0) + qty * deltaSign),
            }
          : v
      );
      await updateDoc(ref, { variants: updated });
    } catch {
      // Ignore if product was deleted
    }
  }
}

export const OrdersManager = ({ orders }: { orders: OrderRecord[] }) => {
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("PROCESSING");
  const [rtoPeriod, setRtoPeriod] = useState<TimePeriod>("ALL");
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>(
    {}
  );
  const [dateInputs, setDateInputs] = useState<Record<string, string>>({});
  const [refundUtrInputs, setRefundUtrInputs] = useState<
    Record<string, string>
  >({});
  const [refundPctInputs, setRefundPctInputs] = useState<
    Record<string, number>
  >({});
  const [rtoReasonInputs, setRtoReasonInputs] = useState<
    Record<string, string>
  >({});
  const [savingTracking, setSavingTracking] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 3800);
  };

  useEffect(() => {
    setTrackingInputs((prev) => {
      const next = { ...prev };
      orders.forEach((o) => {
        if (next[o.id] === undefined && o.trackingId) {
          next[o.id] = o.trackingId;
        }
      });
      return next;
    });
    setDateInputs((prev) => {
      const next = { ...prev };
      orders.forEach((o) => {
        if (next[o.id] === undefined && o.expectedDeliveryDate) {
          next[o.id] = o.expectedDeliveryDate;
        }
      });
      return next;
    });
    setRefundUtrInputs((prev) => {
      const next = { ...prev };
      orders.forEach((o) => {
        if (next[o.id] === undefined && o.refundUtr) {
          next[o.id] = o.refundUtr;
        }
      });
      return next;
    });
  }, [orders]);

  const handleStatusChange = async (order: OrderRecord, newStatus: string) => {
    if (isCustomerCancelled(order) && newStatus !== "CANCELLED") {
      showToast(
        "err",
        "Locked: Cancelled by customer. Ask customer to place a new order."
      );
      return;
    }

    setBusyId(order.id);
    try {
      const prevStatus = String(order.status || "").toUpperCase();
      const wasClosed = prevStatus === "CANCELLED" || prevStatus === "RTO";
      const willCancel = newStatus === "CANCELLED";

      const updates: Record<string, unknown> = { status: newStatus };

      if (newStatus === "DISPATCHED" && !order.dispatchedAt) {
        updates.dispatchedAt = new Date().toISOString();
      }

      if (!wasClosed && willCancel) {
        if (!order.restocked) {
          await adjustOrderStock(order.items, 1);
          updates.restocked = true;
          updates.restockedAt = new Date().toISOString();
        }
        updates.cancelledBy = order.cancelledBy || "ADMIN";
        updates.cancelledAt = new Date().toISOString();
        if (!order.refundStatus && Number(order.totalAmount || 0) > 0) {
          updates.refundStatus = "APPEAL_REVIEW";
        }
      } else if (wasClosed && !willCancel && newStatus !== "RTO") {
        if (order.restocked) {
          await adjustOrderStock(order.items, -1);
          updates.restocked = false;
        }
      }

      await updateDoc(doc(db, "orders", order.id), updates);
      showToast(
        "ok",
        `Order ${order.orderId || order.id} updated to ${newStatus}.`
      );
    } catch {
      showToast("err", "Failed to update order status. Please retry.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkRto = async (order: OrderRecord) => {
    const reason = (rtoReasonInputs[order.id] || RTO_REASONS[0]).trim();
    if (
      !confirm(
        `Mark order ${order.orderId || order.id} as RTO?\nReason: ${reason}\n\nNote: Stock will ONLY be restocked after you confirm physical parcel receipt.`
      )
    ) {
      return;
    }
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, "orders", order.id), {
        status: "RTO",
        rtoReason: reason,
        rtoAt: new Date().toISOString(),
        rtoReceived: false,
        refundStatus:
          order.refundStatus === "REFUNDED" ||
          order.refundStatus === "NO_REFUND_NEEDED"
            ? order.refundStatus
            : "APPEAL_REVIEW",
      });
      showToast(
        "ok",
        `Order ${order.orderId || order.id} moved to RTO & Returns for appeal review.`
      );
    } catch {
      showToast("err", "Failed to mark order as RTO.");
    } finally {
      setBusyId(null);
    }
  };

  const handleAppealUnderProcess = async (order: OrderRecord) => {
    const pct = refundPctInputs[order.id] ?? getAutoRefundTier(order).pct;
    const refundAmt = Math.round((Number(order.totalAmount || 0) * pct) / 100);
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, "orders", order.id), {
        refundStatus: "APPEAL_UNDER_PROCESS",
        refundPercent: pct,
        refundAmount: refundAmt,
      });
      showToast(
        "ok",
        `Appeal set to Under Process (${pct}% = ₹${refundAmt.toLocaleString("en-IN")}).`
      );
    } catch {
      showToast("err", "Failed to update appeal status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveAppealToRefund = async (order: OrderRecord) => {
    const pct =
      refundPctInputs[order.id] ??
      order.refundPercent ??
      getAutoRefundTier(order).pct;
    const refundAmt = Math.round((Number(order.totalAmount || 0) * pct) / 100);
    if (
      !confirm(
        `Approve cancellation appeal for ${order.orderId || order.id}?\n\nEligible Refund: ${pct}% = ₹${refundAmt.toLocaleString("en-IN")}\nThis moves the order into the Refund Queue (3 working days SLA).`
      )
    ) {
      return;
    }
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, "orders", order.id), {
        refundStatus: "REFUND_PENDING",
        refundPercent: pct,
        refundAmount: refundAmt,
        appealApprovedAt: new Date().toISOString(),
      });
      showToast(
        "ok",
        `Appeal approved! Moved to Refund Queue (₹${refundAmt.toLocaleString("en-IN")}).`
      );
    } catch {
      showToast("err", "Failed to approve appeal.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRestockOrder = async (
    order: OrderRecord,
    isRtoPhysicalConfirm: boolean
  ) => {
    if (order.restocked) {
      showToast("ok", "Stock already restocked for this order.");
      return;
    }
    const label = isRtoPhysicalConfirm
      ? "Confirm physical parcel received & add item qty back to stock?"
      : "Add cancelled order item qty back to product stock?";
    if (!confirm(label)) return;

    setBusyId(order.id);
    try {
      await adjustOrderStock(order.items, 1);
      await updateDoc(doc(db, "orders", order.id), {
        restocked: true,
        restockedAt: new Date().toISOString(),
        ...(isRtoPhysicalConfirm ? { rtoReceived: true } : {}),
      });
      showToast("ok", `Stock restored for ${order.orderId || order.id}.`);
    } catch {
      showToast("err", "Failed to restore stock.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkRefunded = async (order: OrderRecord) => {
    const utr = (refundUtrInputs[order.id] || "").trim();
    if (!utr) {
      showToast(
        "err",
        "Enter the Refund UTR / Reference ID before marking refunded."
      );
      return;
    }
    const pct =
      order.refundPercent ??
      refundPctInputs[order.id] ??
      getAutoRefundTier(order).pct;
    const finalAmt =
      order.refundAmount ??
      Math.round((Number(order.totalAmount || 0) * pct) / 100);
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, "orders", order.id), {
        refundStatus: "REFUNDED",
        refundUtr: utr,
        refundPercent: pct,
        refundAmount: finalAmt,
        refundedAt: new Date().toISOString(),
      });
      showToast(
        "ok",
        `Refund logged for ${order.orderId || order.id} (₹${finalAmt.toLocaleString("en-IN")}, UTR: ${utr}).`
      );
    } catch {
      showToast("err", "Failed to log refund.");
    } finally {
      setBusyId(null);
    }
  };

  const handleNoRefundNeeded = async (order: OrderRecord) => {
    if (!confirm(`Mark ${order.orderId || order.id} as "No Refund Needed"?`)) {
      return;
    }
    setBusyId(order.id);
    try {
      await updateDoc(doc(db, "orders", order.id), {
        refundStatus: "NO_REFUND_NEEDED",
        refundedAt: new Date().toISOString(),
      });
      showToast("ok", "Updated refund status to No Refund Needed.");
    } catch {
      showToast("err", "Failed to update refund status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveDeliveryDetails = async (orderId: string) => {
    const trackingId = (trackingInputs[orderId] || "").trim();
    const expectedDeliveryDate = (dateInputs[orderId] || "").trim();
    setSavingTracking(orderId);
    try {
      await updateDoc(doc(db, "orders", orderId), {
        trackingId,
        expectedDeliveryDate,
      });
      showToast("ok", "Delivery details saved.");
    } catch {
      showToast("err", "Failed to save delivery details.");
    } finally {
      setSavingTracking(null);
    }
  };

  const handleDeleteOrder = async (order: OrderRecord) => {
    if (!confirm(`Delete order ${order.orderId || order.id}?`)) return;
    if (
      order.status !== "CANCELLED" &&
      order.status !== "RTO" &&
      !order.restocked
    ) {
      await adjustOrderStock(order.items, 1);
    }
    if (order.utr) {
      try {
        await deleteDoc(doc(db, "used_utrs", order.utr));
      } catch {
        // Ignore
      }
    }
    await deleteDoc(doc(db, "orders", order.id));
    showToast("ok", `Order ${order.orderId || order.id} deleted.`);
  };

  const processingOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status !== "COMPLETED" &&
          o.status !== "CANCELLED" &&
          o.status !== "RTO"
      ),
    [orders]
  );
  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === "COMPLETED"),
    [orders]
  );
  const cancelledOrders = useMemo(
    () => orders.filter((o) => o.status === "CANCELLED"),
    [orders]
  );
  const allRtoOrders = useMemo(
    () => orders.filter((o) => isRtoOrder(o) || isCustomerCancelled(o)),
    [orders]
  );
  const filteredRtoOrders = useMemo(
    () =>
      allRtoOrders.filter((o) =>
        isWithinPeriod(o.rtoAt || o.cancelledAt || o.createdAt, rtoPeriod)
      ),
    [allRtoOrders, rtoPeriod]
  );
  const refundQueueOrders = useMemo(
    () => orders.filter(needsRefundQueue),
    [orders]
  );

  const rtoStats = useMemo(() => {
    let value = 0;
    let restocked = 0;
    let pendingAppeal = 0;
    for (const o of filteredRtoOrders) {
      value += Number(o.totalAmount || 0);
      if (o.restocked) restocked += 1;
      const rf = String(o.refundStatus || "").toUpperCase();
      if (
        rf !== "REFUNDED" &&
        rf !== "NO_REFUND_NEEDED" &&
        rf !== "REFUND_PENDING"
      ) {
        pendingAppeal += 1;
      }
    }
    return {
      count: filteredRtoOrders.length,
      value,
      restocked,
      pendingAppeal,
    };
  }, [filteredRtoOrders]);

  const visibleOrders =
    orderFilter === "PROCESSING"
      ? processingOrders
      : orderFilter === "COMPLETED"
        ? completedOrders
        : orderFilter === "CANCELLED"
          ? cancelledOrders
          : orderFilter === "RTO"
            ? filteredRtoOrders
            : orderFilter === "REFUNDS"
              ? refundQueueOrders
              : orders;

  const exportRtoCsv = () => {
    let totalOrderAmt = 0;
    let totalRefundAmt = 0;

    const rows = filteredRtoOrders.map((o) => {
      const tier = getAutoRefundTier(o);
      const pct = o.refundPercent ?? tier.pct;
      const orderAmt = Number(o.totalAmount || 0);
      const amt = o.refundAmount ?? Math.round((orderAmt * pct) / 100);
      totalOrderAmt += orderAmt;
      totalRefundAmt += amt;

      return [
        o.orderId || o.id,
        o.customerName || "-",
        o.phone || "-",
        orderAmt,
        `${pct}%`,
        amt,
        o.utr || "-",
        o.rtoReason || o.cancelReason || "-",
        o.rtoReceived ? "YES" : "NO",
        o.restocked ? "YES" : "NO",
        o.refundStatus || "APPEAL_REVIEW",
        o.refundUtr || "-",
        formatDate(o.rtoAt || o.cancelledAt || o.createdAt),
      ];
    });

    exportStyledExcel({
      filename: `lenka-rto-${rtoPeriod.toLowerCase()}`,
      sheetName: `RTO ${rtoPeriod}`,
      title: `LENKA STORES — RTO & Cancellation Appeals (${rtoPeriod})`,
      subtitle: `Generated: ${new Date().toLocaleString("en-IN")} IST  |  Records: ${filteredRtoOrders.length}  |  Restocked: ${rtoStats.restocked}`,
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
        { header: "Date", align: "center", minWidth: 130, maxWidth: 165 },
      ],
      rows,
      statusColumnIndexes: [8, 9, 10],
      summaryRow: [
        "TOTAL",
        `${filteredRtoOrders.length} Orders`,
        "",
        totalOrderAmt,
        "",
        totalRefundAmt,
        "",
        "",
        "",
        `${rtoStats.restocked} Restocked`,
        "",
        "",
        "",
      ],
    });
  };

  const statusBadgeClass = (s?: string) => {
    if (s === "COMPLETED")
      return "border border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300";
    if (s === "CONFIRMED")
      return "border border-sky-500/30 bg-sky-500/15 text-sky-600 dark:text-sky-300";
    if (s === "DISPATCHED" || s === "IN_TRANSIT")
      return "border border-purple-500/30 bg-purple-500/15 text-purple-600 dark:text-purple-300";
    if (s === "RTO")
      return "border border-orange-500/30 bg-orange-500/15 text-orange-600 dark:text-orange-300";
    if (s === "CANCELLED")
      return "border border-red-500/30 bg-red-500/15 text-red-600 dark:text-red-300";
    return "border border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-300";
  };

  return (
    <div className="mt-4 space-y-4 sm:mt-6 sm:space-y-5">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-lg ${
            toast.type === "ok"
              ? "border-emerald-500/40 bg-emerald-600 text-white"
              : "border-red-500/40 bg-red-600 text-white"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Primary Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "PROCESSING", label: `Processing (${processingOrders.length})` },
          { id: "COMPLETED", label: `Completed (${completedOrders.length})` },
          { id: "CANCELLED", label: `Cancelled (${cancelledOrders.length})` },
          { id: "RTO", label: `RTO & Appeals (${allRtoOrders.length})` },
          {
            id: "REFUNDS",
            label: `Refund Queue (${refundQueueOrders.length})`,
          },
          { id: "ALL", label: `All Orders (${orders.length})` },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setOrderFilter(f.id as OrderFilter)}
            className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition sm:px-3.5 ${
              orderFilter === f.id
                ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                : f.id === "REFUNDS" && refundQueueOrders.length > 0
                  ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : f.id === "RTO" && allRtoOrders.length > 0
                    ? "border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300"
                    : "border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)] hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* RTO Period Bar & Summary */}
      {orderFilter === "RTO" && (
        <div className="space-y-3 rounded-2xl border border-orange-500/30 bg-[var(--admin-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(["DAILY", "WEEKLY", "MONTHLY", "ALL"] as TimePeriod[]).map(
                (p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setRtoPeriod(p)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      rtoPeriod === p
                        ? "border-orange-500 bg-orange-500 text-white"
                        : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
                    }`}
                  >
                    {p === "DAILY"
                      ? "Daily"
                      : p === "WEEKLY"
                        ? "Weekly"
                        : p === "MONTHLY"
                          ? "Monthly"
                          : "All"}
                  </button>
                )
              )}
            </div>
            <button
              type="button"
              onClick={exportRtoCsv}
              disabled={filteredRtoOrders.length === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--admin-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--admin-accent-text)] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export RTO Excel
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3">
              <p className="text-[11px] text-[var(--admin-muted)]">
                RTO / Appeals
              </p>
              <p className="text-lg font-bold text-[var(--admin-text)]">
                {rtoStats.count}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3">
              <p className="text-[11px] text-[var(--admin-muted)]">RTO Value</p>
              <p className="text-lg font-bold text-orange-600 dark:text-orange-400">
                ₹{rtoStats.value.toLocaleString("en-IN")}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3">
              <p className="text-[11px] text-[var(--admin-muted)]">Restocked</p>
              <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {rtoStats.restocked}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3">
              <p className="text-[11px] text-[var(--admin-muted)]">
                Appeal Review
              </p>
              <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
                {rtoStats.pendingAppeal}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Refund Queue Header Banner */}
      {orderFilter === "REFUNDS" && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>Approved Refund Queue (3 Working Days SLA):</strong> These
            appeals are approved. Verify the original UTR in slice Bank, send
            the exact calculated refund amount to the customer&apos;s UPI, then
            paste the <strong>Refund UTR</strong> and click{" "}
            <strong>Mark Refunded</strong>.
          </p>
        </div>
      )}

      {visibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-6 text-center text-sm text-[var(--admin-muted)] sm:p-8">
          No orders in this list right now.
        </div>
      ) : (
        visibleOrders.map((order) => {
          const lockedByCustomer = isCustomerCancelled(order);
          const isRto = isRtoOrder(order);
          const isClosed = order.status === "CANCELLED" || isRto;
          const canMarkRto =
            order.status === "DISPATCHED" ||
            order.status === "IN_TRANSIT" ||
            order.status === "CONFIRMED";

          const rfStatus = String(order.refundStatus || "").toUpperCase();
          const autoTier = getAutoRefundTier(order);
          const selectedPct =
            refundPctInputs[order.id] ?? order.refundPercent ?? autoTier.pct;
          const eligibleRefundAmt = Math.round(
            (Number(order.totalAmount || 0) * selectedPct) / 100
          );

          const showAppealBox =
            isClosed &&
            rfStatus !== "REFUND_PENDING" &&
            rfStatus !== "REFUNDED" &&
            rfStatus !== "NO_REFUND_NEEDED";
          const showRefundBox = isClosed && rfStatus === "REFUND_PENDING";

          const approvalWaMsg = `Hi ${order.customerName || ""}, your cancellation appeal for LENKA STORES order ${order.orderId || order.id} has been APPROVED. Your eligible refund of ₹${eligibleRefundAmt.toLocaleString("en-IN")} (${selectedPct}% per our Cancellation & RTO Policy) will be credited to your original UPI/bank account within 3 working days.`;

          return (
            <div
              key={order.id}
              className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[var(--admin-text)]">
                      {order.orderId || order.id}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
                        order.status
                      )}`}
                    >
                      {order.status || "PENDING_VERIFICATION"}
                    </span>
                    {lockedByCustomer && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-300">
                        <Lock className="h-3 w-3" /> Cancelled by Customer
                      </span>
                    )}
                    {order.restocked && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                        <PackageCheck className="h-3 w-3" /> Restocked
                      </span>
                    )}
                    {rfStatus === "APPEAL_UNDER_PROCESS" && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-300">
                        <Clock className="h-3 w-3" /> Appeal Under Process
                      </span>
                    )}
                    {rfStatus === "REFUND_PENDING" && (
                      <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                        Refund Approved ({order.refundPercent ?? selectedPct}%)
                      </span>
                    )}
                    {rfStatus === "REFUNDED" && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                        Refunded
                      </span>
                    )}
                    {rfStatus === "NO_REFUND_NEEDED" && (
                      <span className="rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--admin-muted)]">
                        No Refund Needed
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[var(--admin-text)]">
                    {order.customerName} • {order.phone}
                    {order.altPhone ? ` (Alt: ${order.altPhone})` : ""}
                  </p>
                  <p className="text-xs text-[var(--admin-muted)]">
                    {[
                      order.address || order.houseNo,
                      order.streetRoad || order.street,
                      order.landmark,
                      order.city,
                      order.district,
                      order.state,
                      order.pincode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  <p className="text-xs text-[var(--admin-muted)]">
                    UTR:{" "}
                    <span className="font-mono font-semibold text-[var(--admin-text)]">
                      {order.utr || "N/A"}
                    </span>{" "}
                    · Total:{" "}
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      ₹{Number(order.totalAmount || 0).toLocaleString("en-IN")}
                    </span>
                    {order.refundUtr ? (
                      <>
                        {" "}
                        · Refund UTR:{" "}
                        <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {order.refundUtr}
                        </span>
                      </>
                    ) : null}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {order.screenshot && (
                    <button
                      type="button"
                      onClick={() => setPreviewImage(order.screenshot || null)}
                      className="group flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-1.5 pr-3 hover:border-[var(--admin-border-strong)]"
                    >
                      <img
                        src={order.screenshot}
                        alt="Payment receipt"
                        className="h-9 w-9 rounded-lg object-cover"
                      />
                      <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                        View Receipt
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      printOrderInvoice({
                        orderId: order.orderId || order.id,
                        customerName: order.customerName || "Customer",
                        phone: order.phone || "",
                        addressText: [
                          order.address || order.houseNo,
                          order.streetRoad || order.street,
                          order.landmark,
                          order.city,
                          order.district,
                          order.state,
                          order.pincode,
                        ]
                          .filter(Boolean)
                          .join(", "),
                        items: order.items || [],
                        totalAmount: Number(order.totalAmount || 0),
                        utr: order.utr,
                        status: order.status,
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs font-semibold text-[var(--admin-text)] hover:border-[var(--admin-border-strong)]"
                  >
                    <Printer className="h-3.5 w-3.5" /> Bill
                  </button>

                  {order.phone && (
                    <a
                      href={`https://wa.me/91${order.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(
                        rfStatus === "REFUND_PENDING"
                          ? approvalWaMsg
                          : `Hi ${order.customerName || ""}, your LENKA STORES order ${
                              order.orderId || order.id
                            } status is: ${order.status || "PENDING_VERIFICATION"}${
                              order.expectedDeliveryDate
                                ? `. Expected Delivery: ${order.expectedDeliveryDate}`
                                : ""
                            }${
                              order.trackingId
                                ? `. Courier Tracking ID: ${order.trackingId}`
                                : ""
                            }`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />{" "}
                      {rfStatus === "REFUND_PENDING"
                        ? "Send Approval Msg"
                        : "WhatsApp"}
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteOrder(order)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>

              {/* Cancellation / RTO Reason Box */}
              {(order.status === "CANCELLED" || isRto) &&
                (order.cancelReason ||
                  order.cancelComment ||
                  order.rtoReason) && (
                  <div
                    className={`mt-3 rounded-xl border p-3 text-xs ${
                      isRto
                        ? "border-orange-500/30 bg-orange-500/10 text-orange-800 dark:text-orange-200"
                        : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-200"
                    }`}
                  >
                    <div className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] opacity-85">
                      <span>
                        <strong>Ordered:</strong> {formatDate(order.createdAt)}
                      </span>
                      <span>
                        <strong>Cancelled / RTO:</strong>{" "}
                        {formatDate(order.cancelledAt || order.rtoAt)}
                      </span>
                    </div>
                    {order.rtoReason && (
                      <p>
                        <strong>RTO Reason:</strong> {order.rtoReason}
                      </p>
                    )}
                    {order.cancelReason && (
                      <p>
                        <strong>Cancellation Reason:</strong>{" "}
                        {order.cancelReason}
                      </p>
                    )}
                    {order.cancelComment && (
                      <p className="mt-1">
                        <strong>Customer Comment / Refund Note:</strong>{" "}
                        {order.cancelComment}
                      </p>
                    )}
                  </div>
                )}

              {/* Locked Notice for Customer-Cancelled Orders */}
              {lockedByCustomer && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-300">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Stage buttons are locked because this order was cancelled by
                    the customer. Ask the customer to place a new order if they
                    still want these items.
                  </span>
                </div>
              )}

              {/* Stage Controls */}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--admin-border)] pt-3">
                <span className="text-[11px] font-semibold text-[var(--admin-muted)]">
                  Update Stage:
                </span>
                {[
                  { id: "CONFIRMED", label: "Order Confirmed" },
                  { id: "DISPATCHED", label: "Dispatched" },
                  { id: "IN_TRANSIT", label: "Out for Delivery" },
                  { id: "COMPLETED", label: "Delivered" },
                  { id: "CANCELLED", label: "Cancel" },
                ].map((st) => {
                  const disabled =
                    busyId === order.id ||
                    (lockedByCustomer && st.id !== "CANCELLED");
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleStatusChange(order, st.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                        order.status === st.id
                          ? st.id === "CANCELLED"
                            ? "border-red-500 bg-red-500/15 text-red-600 dark:text-red-300"
                            : "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                          : disabled
                            ? "cursor-not-allowed border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)] opacity-45"
                            : "cursor-pointer border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)] hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)]"
                      }`}
                    >
                      {lockedByCustomer && st.id !== "CANCELLED" && (
                        <Lock className="mr-1 inline h-3 w-3" />
                      )}
                      {st.id === "COMPLETED" && !lockedByCustomer && (
                        <CheckCircle2 className="mr-1 inline h-3 w-3" />
                      )}
                      {st.id === "CANCELLED" && (
                        <XCircle className="mr-1 inline h-3 w-3" />
                      )}
                      {st.label}
                    </button>
                  );
                })}

                {isClosed && !order.restocked && (
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => handleRestockOrder(order, isRto)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-500/25 disabled:opacity-50 dark:text-sky-300"
                  >
                    <RefreshCcw className="h-3 w-3" />
                    {isRto ? "Parcel Received & Restock" : "Restock Items"}
                  </button>
                )}
              </div>

              {/* Mark RTO Bar */}
              {canMarkRto && (
                <div className="mt-3 flex flex-col gap-2 rounded-xl border border-orange-500/25 bg-orange-500/5 p-2.5 sm:flex-row sm:items-center">
                  <select
                    value={rtoReasonInputs[order.id] ?? RTO_REASONS[0]}
                    onChange={(e) =>
                      setRtoReasonInputs((prev) => ({
                        ...prev,
                        [order.id]: e.target.value,
                      }))
                    }
                    className="flex-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-xs text-[var(--admin-text)] outline-none focus:border-orange-500"
                  >
                    {RTO_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => handleMarkRto(order)}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-500 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Mark RTO
                  </button>
                </div>
              )}

              {/* Step 1: Appeal Review & Auto Policy Tier Calculator */}
              {showAppealBox && (
                <div className="mt-3 space-y-2.5 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-sky-700 dark:text-sky-300">
                      Appeal Review · Suggested: {autoTier.label}
                    </span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      Eligible Refund: ₹
                      {eligibleRefundAmt.toLocaleString("en-IN")} ({selectedPct}
                      %)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-[var(--admin-muted)]">
                      Policy Tier:
                    </span>
                    {[100, 80, 60].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() =>
                          setRefundPctInputs((prev) => ({
                            ...prev,
                            [order.id]: pct,
                          }))
                        }
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                          selectedPct === pct
                            ? "border-sky-500 bg-sky-600 text-white"
                            : "border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)]"
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleAppealUnderProcess(order)}
                      className="cursor-pointer rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/25 disabled:opacity-50 dark:text-sky-300"
                    >
                      Under Process
                    </button>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleApproveAppealToRefund(order)}
                      className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Approve Appeal → Refund Queue
                    </button>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleNoRefundNeeded(order)}
                      className="cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--admin-muted)] hover:text-[var(--admin-text)] disabled:opacity-50"
                    >
                      No Refund
                    </button>
                  </div>
                </div>
              )}

              {/* Step 2: Approved Refund Action Box */}
              {showRefundBox && (
                <div className="mt-3 flex flex-col gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 sm:flex-row sm:items-center">
                  <span className="shrink-0 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Refund Due: ₹
                    {(order.refundAmount ?? eligibleRefundAmt).toLocaleString(
                      "en-IN"
                    )}{" "}
                    ({order.refundPercent ?? selectedPct}%)
                  </span>
                  <input
                    type="text"
                    placeholder="Enter Refund UTR / Ref ID"
                    value={refundUtrInputs[order.id] ?? ""}
                    onChange={(e) =>
                      setRefundUtrInputs((prev) => ({
                        ...prev,
                        [order.id]: e.target.value,
                      }))
                    }
                    className="flex-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-xs text-[var(--admin-text)] outline-none focus:border-amber-500"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleMarkRefunded(order)}
                      className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Mark Refunded
                    </button>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleNoRefundNeeded(order)}
                      className="cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--admin-muted)] hover:text-[var(--admin-text)] disabled:opacity-50"
                    >
                      No Refund
                    </button>
                  </div>
                </div>
              )}

              {Array.isArray(order.items) && order.items.length > 0 && (
                <div className="mt-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3 text-xs text-[var(--admin-text)]">
                  {order.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between gap-2 py-0.5">
                      <span className="min-w-0 truncate">
                        {it.name}
                        {it.variant ? ` (${it.variant})` : ""} ×{" "}
                        {it.quantity ?? it.qty ?? 1}
                      </span>
                      <span className="shrink-0 font-medium">
                        ₹
                        {(
                          it.price * (it.quantity ?? it.qty ?? 1)
                        ).toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex flex-1 items-center gap-2 sm:max-w-xs">
                  <Truck className="h-4 w-4 shrink-0 text-[var(--admin-muted)]" />
                  <input
                    type="text"
                    placeholder="Courier Tracking ID (e.g. DTDC12345)"
                    value={trackingInputs[order.id] ?? order.trackingId ?? ""}
                    onChange={(e) =>
                      setTrackingInputs((prev) => ({
                        ...prev,
                        [order.id]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-xs text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]"
                  />
                </div>
                <div className="flex flex-1 items-center gap-2 sm:max-w-[210px]">
                  <Calendar className="h-4 w-4 shrink-0 text-[var(--admin-muted)]" />
                  <input
                    type="text"
                    placeholder="Arriving By (e.g. 24 Dec 2026)"
                    value={
                      dateInputs[order.id] ?? order.expectedDeliveryDate ?? ""
                    }
                    onChange={(e) =>
                      setDateInputs((prev) => ({
                        ...prev,
                        [order.id]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-xs text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveDeliveryDetails(order.id)}
                  disabled={savingTracking === order.id}
                  className="w-full cursor-pointer rounded-lg bg-[var(--admin-accent)] px-3.5 py-1.5 text-xs font-bold text-[var(--admin-accent-text)] hover:opacity-90 disabled:opacity-50 sm:w-auto"
                >
                  {savingTracking === order.id ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          );
        })
      )}

      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-lg overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-3"
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="absolute right-3 top-3 cursor-pointer rounded-full bg-black/80 p-1.5 text-white hover:bg-red-600"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={previewImage}
              alt="Payment Screenshot"
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default OrdersManager;
