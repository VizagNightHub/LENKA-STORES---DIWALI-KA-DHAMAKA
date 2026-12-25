"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Package,
  Save,
  Truck,
} from "lucide-react";
import { adminDb } from "@/lib/firebase";
import { OrderRecord } from "@/components/admin/OrdersManager";

interface ProductLookup {
  id: string;
  name?: string;
  fulfillmentType?: string;
  supplierPlatform?: string;
  supplierUrl?: string;
  supplierCost?: number;
  backupUrl?: string;
}

interface ExtendedOrderItem {
  id?: string;
  name?: string;
  title?: string;
  qty?: number;
  quantity?: number;
  price?: number;
  fulfillmentType?: string;
}

type ExtendedOrder = Omit<OrderRecord, "items"> & {
  sourceType?: string;
  customerName?: string;
  name?: string;
  address?: string;
  house?: string;
  street?: string;
  landmark?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  items?: ExtendedOrderItem[];
  dropshipStatus?: string;
  supplierOrderId?: string;
  supplierCostPaid?: number;
  awbNumber?: string;
  trackingId?: string;
};

const DS_STEPS = [
  "PENDING_SUPPLIER",
  "ORDERED_ON_SUPPLIER",
  "SHIPPED",
  "DELIVERED",
] as const;

function buildAddressText(o: ExtendedOrder): string {
  const name = o.customerName || o.name || "Customer";
  const line = [o.house, o.address, o.street, o.landmark]
    .filter(Boolean)
    .join(", ");
  const region = [o.city, o.district, o.state].filter(Boolean).join(", ");
  return [
    `Name: ${name}`,
    line ? `Address: ${line}` : "",
    region ? `City/State: ${region}` : "",
    o.pincode ? `Pincode: ${o.pincode}` : "",
    o.phone ? `Phone: ${o.phone}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function DropshippingOrders({ orders }: { orders: OrderRecord[] }) {
  const [productsMap, setProductsMap] = useState<Record<string, ProductLookup>>(
    {}
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        dropshipStatus: string;
        supplierOrderId: string;
        supplierCostPaid: string;
        awbNumber: string;
      }
    >
  >({});

  useEffect(() => {
    const unsub = onSnapshot(collection(adminDb, "products"), (snap) => {
      const map: Record<string, ProductLookup> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as Omit<ProductLookup, "id">;
        map[d.id] = { id: d.id, ...data };
      });
      setProductsMap(map);
    });
    return () => unsub();
  }, []);

  const enrichedOrders = useMemo(() => {
    return (orders as unknown as ExtendedOrder[])
      .map((o) => {
        const items: ExtendedOrderItem[] = Array.isArray(o.items)
          ? o.items
          : [];
        let hasDropship =
          (o.sourceType || "").toUpperCase() === "DROPSHIP" ||
          (o.sourceType || "").toUpperCase() === "MIXED";
        let hasNormal = (o.sourceType || "").toUpperCase() === "MIXED";
        const matchedSuppliers: ProductLookup[] = [];

        items.forEach((it) => {
          const prod = it.id ? productsMap[it.id] : undefined;
          const isDs =
            (it.fulfillmentType || prod?.fulfillmentType || "").toUpperCase() ===
            "DROPSHIP";
          if (isDs) {
            hasDropship = true;
            if (prod) matchedSuppliers.push(prod);
          } else {
            hasNormal = true;
          }
        });

        const estimatedCost =
          Number(o.supplierCostPaid) ||
          items.reduce((sum, it) => {
            const prod = it.id ? productsMap[it.id] : undefined;
            const qty = Number(it.qty ?? it.quantity ?? 1);
            return sum + Number(prod?.supplierCost ?? 0) * qty;
          }, 0);

        return {
          order: o,
          hasDropship,
          isMixed: hasDropship && hasNormal,
          suppliers: matchedSuppliers,
          estimatedCost,
        };
      })
      .filter((x) => x.hasDropship);
  }, [orders, productsMap]);

  const stats = useMemo(() => {
    const total = enrichedOrders.length;
    const pendingSupplier = enrichedOrders.filter(
      (x) =>
        !x.order.dropshipStatus ||
        x.order.dropshipStatus === "PENDING_SUPPLIER"
    ).length;
    const totalRevenue = enrichedOrders.reduce(
      (s, x) => s + Number(x.order.totalAmount || 0),
      0
    );
    const totalCost = enrichedOrders.reduce((s, x) => s + x.estimatedCost, 0);
    return {
      total,
      pendingSupplier,
      totalRevenue,
      totalCost,
      netProfit: totalRevenue - totalCost,
    };
  }, [enrichedOrders]);

  const getDraft = (o: ExtendedOrder, fallbackCost: number) => {
    return (
      drafts[o.id] || {
        dropshipStatus: o.dropshipStatus || "PENDING_SUPPLIER",
        supplierOrderId: o.supplierOrderId || "",
        supplierCostPaid: o.supplierCostPaid
          ? String(o.supplierCostPaid)
          : fallbackCost > 0
            ? String(fallbackCost)
            : "",
        awbNumber: o.awbNumber || o.trackingId || "",
      }
    );
  };

  const setField = (
    o: ExtendedOrder,
    fallbackCost: number,
    key: keyof (typeof drafts)[string],
    value: string
  ) => {
    const cur = getDraft(o, fallbackCost);
    setDrafts((prev) => ({
      ...prev,
      [o.id]: { ...cur, [key]: value },
    }));
  };

  const handleCopyAddress = (o: ExtendedOrder) => {
    navigator.clipboard.writeText(buildAddressText(o));
    setCopiedId(o.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSave = async (o: ExtendedOrder, fallbackCost: number) => {
    const d = getDraft(o, fallbackCost);
    setSavingId(o.id);
    try {
      await updateDoc(doc(adminDb, "orders", o.id), {
        dropshipStatus: d.dropshipStatus,
        supplierOrderId: d.supplierOrderId.trim(),
        supplierCostPaid: Number(d.supplierCostPaid) || 0,
        awbNumber: d.awbNumber.trim(),
        trackingId: d.awbNumber.trim(),
        updatedAt: serverTimestamp(),
      });
      setToast(`Saved supplier details for ${o.orderId || o.id}`);
      setTimeout(() => setToast(""), 2500);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5 text-[var(--admin-text)]">
      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--admin-success-text)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Profit Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
            Dropship Orders
          </p>
          <p className="mt-1 text-2xl font-bold">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-warning-text)]">
            To Place on Supplier
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--admin-warning-text)]">
            {stats.pendingSupplier}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
            Supplier Cost
          </p>
          <p className="mt-1 text-2xl font-bold">
            ₹{stats.totalCost.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-success-text)]">
            Net Dropship Profit
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--admin-success-text)]">
            ₹{stats.netProfit.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {/* Orders List */}
      {enrichedOrders.length === 0 ? (
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-10 text-center text-xs text-[var(--admin-muted)]">
          No dropshipping orders yet. When customers buy a product marked{" "}
          <strong>DROPSHIP</strong>, it appears here automatically with 1-click
          Copy Address &amp; Supplier Links!
        </div>
      ) : (
        <div className="space-y-4">
          {enrichedOrders.map(
            ({ order: o, isMixed, suppliers, estimatedCost }) => {
              const d = getDraft(o, estimatedCost);
              const paid = Number(o.totalAmount || 0);
              const cost = Number(d.supplierCostPaid || estimatedCost || 0);
              const profit = paid - cost;
              const firstSupplier = suppliers[0];
              return (
                <div
                  key={o.id}
                  className="space-y-3 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold">
                          {o.orderId || o.id}
                        </span>
                        {isMixed && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-400">
                            <AlertTriangle className="h-3 w-3" />
                            MIXED ORDER (2 Parcels)
                          </span>
                        )}
                        <span className="rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-0.5 text-[10px] font-bold">
                          {o.status || "PENDING"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--admin-muted)]">
                        {o.customerName || o.name || "Customer"} •{" "}
                        {o.phone || "No phone"} • Paid ₹
                        {paid.toLocaleString("en-IN")} •{" "}
                        <span className="font-bold text-[var(--admin-success-text)]">
                          Est. Profit ₹{profit.toLocaleString("en-IN")}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyAddress(o)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-xs font-semibold hover:opacity-85"
                      >
                        {copiedId === o.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === o.id ? "Address Copied!" : "Copy Address"}
                      </button>

                      {firstSupplier?.supplierUrl && (
                        <a
                          href={firstSupplier.supplierUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-3 py-1.5 text-xs font-bold text-[var(--admin-accent-text)]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Order on {firstSupplier.supplierPlatform || "Supplier"}
                        </a>
                      )}
                      {firstSupplier?.backupUrl && (
                        <a
                          href={firstSupplier.backupUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--admin-border)] px-3 py-1.5 text-xs font-semibold text-[var(--admin-muted)]"
                        >
                          Backup #2
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Items */}
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {(o.items || []).map((it, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1"
                      >
                        <Package className="h-3 w-3 opacity-70" />
                        {it.name || it.title} × {it.qty ?? it.quantity ?? 1}
                      </span>
                    ))}
                  </div>

                  {/* Supplier Fulfillment Fields */}
                  <div className="grid gap-2 border-t border-[var(--admin-border)] pt-3 sm:grid-cols-2 lg:grid-cols-5">
                    <select
                      value={d.dropshipStatus}
                      onChange={(e) =>
                        setField(
                          o,
                          estimatedCost,
                          "dropshipStatus",
                          e.target.value
                        )
                      }
                      className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
                    >
                      {DS_STEPS.map((st) => (
                        <option key={st} value={st}>
                          {st.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>

                    <input
                      value={d.supplierOrderId}
                      onChange={(e) =>
                        setField(
                          o,
                          estimatedCost,
                          "supplierOrderId",
                          e.target.value
                        )
                      }
                      placeholder="Supplier Order ID"
                      className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
                    />

                    <input
                      type="number"
                      value={d.supplierCostPaid}
                      onChange={(e) =>
                        setField(
                          o,
                          estimatedCost,
                          "supplierCostPaid",
                          e.target.value
                        )
                      }
                      placeholder="Cost Paid (₹)"
                      className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
                    />

                    <input
                      value={d.awbNumber}
                      onChange={(e) =>
                        setField(o, estimatedCost, "awbNumber", e.target.value)
                      }
                      placeholder="Courier AWB / Tracking"
                      className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
                    />

                    <button
                      type="button"
                      disabled={savingId === o.id}
                      onClick={() => handleSave(o, estimatedCost)}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-400 disabled:opacity-50"
                    >
                      {savingId === o.id ? (
                        <Truck className="h-3.5 w-3.5 animate-pulse" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      {savingId === o.id ? "Saving..." : "Save Update"}
                    </button>
                  </div>
                </div>
              );
            }
          )}
        </div>
      )}
    </div>
  );
}
