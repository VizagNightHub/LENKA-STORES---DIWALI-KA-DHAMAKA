"use client";

import { deleteDoc, doc, getDoc, updateDoc } from "firebase/firestore";
import {
  Calendar,
  CheckCircle2,
  MessageCircle,
  Printer,
  Trash2,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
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
  trackingId?: string;
  expectedDeliveryDate?: string;
  cancelReason?: string;
  cancelComment?: string;
  cancelledBy?: string;
}

type OrderFilter = "PROCESSING" | "COMPLETED" | "CANCELLED" | "ALL";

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
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>(
    {}
  );
  const [dateInputs, setDateInputs] = useState<Record<string, string>>({});
  const [savingTracking, setSavingTracking] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  useEffect(() => {
    setTrackingInputs((prev) => {
      const next = { ...prev };
      orders.forEach((o) => {
        if (next[o.id] === undefined && o.trackingId)
          next[o.id] = o.trackingId;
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
  }, [orders]);

  const handleStatusChange = async (order: OrderRecord, newStatus: string) => {
    const wasCancelled = order.status === "CANCELLED";
    const willBeCancelled = newStatus === "CANCELLED";
    if (!wasCancelled && willBeCancelled) {
      await adjustOrderStock(order.items, 1);
    } else if (wasCancelled && !willBeCancelled) {
      await adjustOrderStock(order.items, -1);
    }
    await updateDoc(doc(db, "orders", order.id), { status: newStatus });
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
    } finally {
      setSavingTracking(null);
    }
  };

  const handleDeleteOrder = async (order: OrderRecord) => {
    if (!confirm(`Delete order ${order.orderId || order.id}?`)) return;
    if (order.status !== "CANCELLED") {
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
  };

  const processingOrders = orders.filter(
    (o) => o.status !== "COMPLETED" && o.status !== "CANCELLED"
  );
  const completedOrders = orders.filter((o) => o.status === "COMPLETED");
  const cancelledOrders = orders.filter((o) => o.status === "CANCELLED");

  const visibleOrders =
    orderFilter === "PROCESSING"
      ? processingOrders
      : orderFilter === "COMPLETED"
        ? completedOrders
        : orderFilter === "CANCELLED"
          ? cancelledOrders
          : orders;

  const statusBadgeClass = (s?: string) => {
    if (s === "COMPLETED")
      return "border border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300";
    if (s === "CONFIRMED")
      return "border border-sky-500/30 bg-sky-500/15 text-sky-600 dark:text-sky-300";
    if (s === "DISPATCHED" || s === "IN_TRANSIT")
      return "border border-purple-500/30 bg-purple-500/15 text-purple-600 dark:text-purple-300";
    if (s === "CANCELLED")
      return "border border-red-500/30 bg-red-500/15 text-red-600 dark:text-red-300";
    return "border border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-300";
  };

  return (
    <div className="mt-4 space-y-4 sm:mt-6 sm:space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "PROCESSING", label: `Processing (${processingOrders.length})` },
          { id: "COMPLETED", label: `Completed (${completedOrders.length})` },
          { id: "CANCELLED", label: `Cancelled (${cancelledOrders.length})` },
          { id: "ALL", label: `All Orders (${orders.length})` },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setOrderFilter(f.id as OrderFilter)}
            className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition sm:px-3.5 ${
              orderFilter === f.id
                ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                : "border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)] hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {visibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-6 text-center text-sm text-[var(--admin-muted)] sm:p-8">
          No orders in this list right now.
        </div>
      ) : (
        visibleOrders.map((order) => (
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
                  {order.status === "CANCELLED" &&
                    order.cancelledBy === "CUSTOMER" && (
                      <span className="rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-300">
                        Cancelled by Customer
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
                  • Total:{" "}
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    ₹{Number(order.totalAmount || 0).toLocaleString("en-IN")}
                  </span>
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
                      `Hi ${order.customerName || ""}, your LENKA STORES order ${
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
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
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

            {order.status === "CANCELLED" &&
              (order.cancelReason || order.cancelComment) && (
                <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-200">
                  {order.cancelReason && (
                    <p>
                      <strong>Cancellation Reason:</strong> {order.cancelReason}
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
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleStatusChange(order, st.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    order.status === st.id
                      ? st.id === "CANCELLED"
                        ? "border-red-500 bg-red-500/15 text-red-600 dark:text-red-300"
                        : "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                      : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)] hover:border-[var(--admin-border-strong)] hover:text-[var(--admin-text)]"
                  }`}
                >
                  {st.id === "COMPLETED" && (
                    <CheckCircle2 className="mr-1 inline h-3 w-3" />
                  )}
                  {st.id === "CANCELLED" && (
                    <XCircle className="mr-1 inline h-3 w-3" />
                  )}
                  {st.label}
                </button>
              ))}
            </div>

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
        ))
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
