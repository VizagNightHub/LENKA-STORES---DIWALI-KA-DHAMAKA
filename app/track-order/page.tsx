"use client";

import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Package,
  Truck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CancellableOrder,
  CancelOrderModal,
} from "@/components/orders/CancelOrderModal";
import { DeliveryTruckAnimation } from "@/components/ui/DeliveryTruckAnimation";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { TruckTrackLoader } from "@/components/ui/TruckTrackLoader";
import { auth, db } from "@/lib/firebase";

interface TrackedOrder {
  id: string;
  orderId?: string;
  customerName?: string;
  phone?: string;
  city?: string;
  state?: string;
  totalAmount?: number;
  status?: string;
  trackingId?: string;
  expectedDeliveryDate?: string;
  cancelReason?: string;
  cancelComment?: string;
  items?: {
    id?: string;
    name: string;
    variant?: string;
    quantity?: number;
    qty?: number;
  }[];
}

const STEPS = [
  { id: "CONFIRMED", label: "Order Confirmed" },
  { id: "DISPATCHED", label: "Dispatched from Warehouse" },
  { id: "IN_TRANSIT", label: "Out for Delivery" },
  { id: "COMPLETED", label: "Delivery Completed" },
];

function getStepIndex(status?: string) {
  if (status === "COMPLETED" || status === "DELIVERED") return 3;
  if (status === "IN_TRANSIT" || status === "OUT_FOR_DELIVERY") return 2;
  if (status === "DISPATCHED") return 1;
  if (status === "CONFIRMED") return 0;
  return -1;
}

function getTruckCaption(status?: string) {
  if (status === "COMPLETED" || status === "DELIVERED") {
    return "Delivery Completed!";
  }
  if (status === "IN_TRANSIT" || status === "OUT_FOR_DELIVERY") {
    return "Out for Delivery — On the way to you!";
  }
  if (status === "DISPATCHED") {
    return "Dispatched from Warehouse";
  }
  if (status === "CONFIRMED") {
    return "Order Confirmed — Preparing Dispatch";
  }
  return "Payment Received — Verifying UTR";
}

export default function TrackOrderPage() {
  const [orderIdInput, setOrderIdInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [results, setResults] = useState<TrackedOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [loggedInPhone, setLoggedInPhone] = useState<string | null>(null);
  const [showManualSearch, setShowManualSearch] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<CancellableOrder | null>(null);

  useEffect(() => {
    let unsubByPhone: (() => void) | null = null;
    let unsubByUid: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (unsubByPhone) unsubByPhone();
      if (unsubByUid) unsubByUid();
      unsubByPhone = null;
      unsubByUid = null;

      if (u && u.email?.endsWith("@users.lenkastore.in")) {
        let phone = u.email.replace("@users.lenkastore.in", "");
        try {
          const cSnap = await getDoc(doc(db, "customers", u.uid));
          if (cSnap.exists() && cSnap.data().phone) {
            phone = cSnap.data().phone;
          }
        } catch {
          // Use email phone fallback
        }
        setLoggedInPhone(phone);
        setLoading(true);

        const merged = new Map<string, TrackedOrder>();
        const flush = () => {
          setResults(Array.from(merged.values()));
          setSearched(true);
          setLoading(false);
        };

        if (phone) {
          const oq = query(
            collection(db, "orders"),
            where("phone", "==", phone),
            limit(15)
          );
          unsubByPhone = onSnapshot(
            oq,
            (snap) => {
              snap.docs.forEach((d) =>
                merged.set(d.id, {
                  id: d.id,
                  ...(d.data() as Omit<TrackedOrder, "id">),
                })
              );
              flush();
            },
            () => setLoading(false)
          );
        }

        const uq = query(
          collection(db, "orders"),
          where("customerUid", "==", u.uid),
          limit(15)
        );
        unsubByUid = onSnapshot(
          uq,
          (snap) => {
            snap.docs.forEach((d) =>
              merged.set(d.id, {
                id: d.id,
                ...(d.data() as Omit<TrackedOrder, "id">),
              })
            );
            flush();
          },
          () => setLoading(false)
        );
      } else {
        setLoggedInPhone(null);
      }
    });

    return () => {
      unsubAuth();
      if (unsubByPhone) unsubByPhone();
      if (unsubByUid) unsubByUid();
    };
  }, []);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSearched(false);

    const cleanId = orderIdInput.trim().toUpperCase();
    const cleanPhone = phoneInput.replace(/\D/g, "").slice(-10);

    if (!cleanId && cleanPhone.length !== 10) {
      setError(
        "Enter either your Order ID (e.g. D27-123456) OR your 10-digit Mobile Number."
      );
      return;
    }

    setLoading(true);
    try {
      const found: TrackedOrder[] = [];

      if (cleanId) {
        const snap = await getDoc(doc(db, "orders", cleanId));
        if (snap.exists()) {
          const data = snap.data() as Omit<TrackedOrder, "id">;
          if (!cleanPhone || data.phone === cleanPhone) {
            found.push({ id: snap.id, ...data });
          }
        }
      } else if (cleanPhone.length === 10) {
        const q = query(
          collection(db, "orders"),
          where("phone", "==", cleanPhone),
          limit(10)
        );
        const snap = await getDocs(q);
        snap.docs.forEach((d) => {
          found.push({ id: d.id, ...(d.data() as Omit<TrackedOrder, "id">) });
        });
      }

      setResults(found);
      setSearched(true);
    } catch {
      setError("Could not look up order right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#101316] px-4 py-8 pb-24 text-[#F8F6FA] sm:px-8 md:pb-12">
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <LenkaLogo compact />
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#C4B8CC] hover:text-[#F8F6FA]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Lenka Stores
          </Link>
        </div>

        <h1 className="mt-6 text-3xl font-bold text-[#F8F6FA] sm:text-4xl">
          Track Your Order
        </h1>

        {loggedInPhone ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#472847] bg-[#2E1A2E] px-4 py-3 text-xs">
            <span className="text-[#C4B8CC]">
              Live orders for your account:{" "}
              <strong className="font-mono text-[#F8F6FA]">+91 {loggedInPhone}</strong>
            </span>
            <button
              type="button"
              onClick={() => setShowManualSearch((v) => !v)}
              className="cursor-pointer rounded-full border border-[#472847] bg-[#101316] px-3 py-1 font-bold text-[#F8F6FA] hover:border-[#C4B8CC]"
            >
              {showManualSearch ? "Hide Search" : "Track Another Order"}
            </button>
          </div>
        ) : (
          <p className="mt-2 text-sm text-[#C4B8CC]">
            Enter your Order ID or your 10-digit Mobile Number (any one is enough).
          </p>
        )}

        {(!loggedInPhone || showManualSearch) && (
          <form
            onSubmit={handleTrack}
            className="mt-5 space-y-4 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-md"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                placeholder="Order ID (e.g. D27-373826)"
                value={orderIdInput}
                onChange={(e) => setOrderIdInput(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 font-mono text-sm uppercase text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
              />
              <input
                type="tel"
                maxLength={10}
                placeholder="Or 10-Digit Mobile Number"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, ""))}
                className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 font-mono text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
              />
            </div>

            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="btn-shimmer inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-[#472847] bg-[#2B0B3D] py-2.5 text-sm font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] disabled:opacity-50"
            >
              <TruckTrackLoader compact />
              <span>{loading ? "Checking Order..." : "Track Order"}</span>
            </button>
          </form>
        )}

        {loading && (
          <div className="mt-6">
            <DeliveryTruckAnimation caption="Fetching your live order details..." />
          </div>
        )}

        {!loading && searched && results.length === 0 && (
          <div className="mt-6 rounded-2xl border border-[#472847] bg-[#2E1A2E] p-6 text-center text-sm text-[#C4B8CC] shadow-sm">
            {loggedInPhone
              ? "No orders found on your account yet."
              : "No matching order found. Double-check your Order ID or Mobile Number."}
          </div>
        )}

        <div className="mt-6 space-y-5">
          {results.map((order) => {
            const stepIdx = getStepIndex(order.status);
            const isCancelled = order.status === "CANCELLED";
            const canCancel =
              !isCancelled &&
              order.status !== "COMPLETED" &&
              order.status !== "DELIVERED";

            return (
              <div
                key={order.id}
                className="rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#472847] pb-4">
                  <div>
                    <p className="font-mono text-base font-bold text-[#F8F6FA]">
                      {order.orderId || order.id}
                    </p>
                    <p className="text-xs text-[#C4B8CC]">
                      {order.customerName} • {order.city}, {order.state}
                    </p>
                  </div>
                  <span className="rounded-full border border-[#472847] bg-[#2B0B3D] px-3 py-1 text-xs font-bold text-[#F8F6FA]">
                    ₹{Number(order.totalAmount || 0).toLocaleString("en-IN")}
                  </span>
                </div>

                {!isCancelled && (
                  <div className="mt-4">
                    <DeliveryTruckAnimation caption={getTruckCaption(order.status)} />
                  </div>
                )}

                {isCancelled ? (
                  <div className="mt-4 space-y-1 rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-300">
                    <p className="flex items-center gap-2 font-bold">
                      <XCircle className="h-4 w-4 shrink-0" />
                      Order Cancelled
                    </p>
                    {order.cancelReason && (
                      <p className="pl-6">Reason: {order.cancelReason}</p>
                    )}
                    {order.cancelComment && (
                      <p className="pl-6">Note: {order.cancelComment}</p>
                    )}
                  </div>
                ) : stepIdx === -1 ? (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#472847] bg-[#2B0B3D] p-3 text-xs font-semibold text-[#F8F6FA]">
                    <Package className="h-4 w-4 shrink-0" />
                    Payment received — waiting for team verification.
                  </div>
                ) : (
                  <div className="mt-5 space-y-3">
                    {STEPS.map((st, idx) => {
                      const done = idx <= stepIdx;
                      return (
                        <div key={st.id} className="flex items-center gap-3">
                          <CheckCircle2
                            className={`h-5 w-5 shrink-0 ${
                              done ? "text-emerald-400" : "text-[#472847]"
                            }`}
                          />
                          <span
                            className={`text-sm font-medium ${
                              done ? "text-[#F8F6FA]" : "text-[#C4B8CC]/45"
                            }`}
                          >
                            {st.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {(order.expectedDeliveryDate || order.trackingId) && (
                  <div className="mt-5 space-y-2 rounded-2xl border border-[#472847] bg-[#101316] p-4 text-xs">
                    {order.expectedDeliveryDate && (
                      <p className="flex items-center gap-2 text-[#F8F6FA]">
                        <Calendar className="h-4 w-4 text-[#C4B8CC]" />
                        <span>
                          Expected Delivery:{" "}
                          <strong>{order.expectedDeliveryDate}</strong>
                        </span>
                      </p>
                    )}
                    {order.trackingId && (
                      <p className="flex items-center gap-2 text-[#F8F6FA]">
                        <Truck className="h-4 w-4 text-[#C4B8CC]" />
                        <span>
                          Courier Tracking ID:{" "}
                          <strong className="font-mono">{order.trackingId}</strong>
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {Array.isArray(order.items) && order.items.length > 0 && (
                  <div className="mt-4 space-y-1 border-t border-[#472847] pt-3 text-xs text-[#C4B8CC]">
                    {order.items.map((it, i) => (
                      <p key={i}>
                        - {it.name}
                        {it.variant ? ` (${it.variant})` : ""} ×{" "}
                        {it.quantity ?? it.qty ?? 1}
                      </p>
                    ))}
                  </div>
                )}

                {canCancel && (
                  <div className="mt-4 flex justify-end border-t border-[#472847] pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        setCancelTarget({
                          id: order.id,
                          orderId: order.orderId,
                          totalAmount: order.totalAmount,
                          items: order.items,
                        })
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-500/40 bg-[#101316] px-4 py-1.5 text-xs font-bold text-rose-300 transition hover:bg-rose-600 hover:text-white"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Cancel Order
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {cancelTarget && (
        <CancelOrderModal
          order={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onCancelled={(docId, reason, comment) => {
            setResults((prev) =>
              prev.map((o) =>
                o.id === docId
                  ? {
                      ...o,
                      status: "CANCELLED",
                      cancelReason: reason,
                      cancelComment: comment,
                    }
                  : o
              )
            );
            setCancelTarget(null);
          }}
        />
      )}
    </main>
  );
}
