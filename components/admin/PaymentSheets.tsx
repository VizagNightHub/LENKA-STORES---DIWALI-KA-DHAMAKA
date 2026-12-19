"use client";

import React, { useMemo, useState } from "react";
import { Download, Search, AlertTriangle, CheckCircle2, Clock } from "lucide-react";

export interface PaymentOrderRow {
  id: string;
  orderId?: string;
  customerName?: string;
  phone?: string;
  totalAmount?: number;
  amount?: number;
  utr?: string;
  utrNumber?: string;
  paymentStatus?: string;
  status?: string;
  createdAt?: unknown;
  screenshotUrl?: string;
  paymentScreenshot?: string;
}

type SheetTab = "pending" | "confirmed" | "flagged" | "summary";

function getAmount(o: PaymentOrderRow): number {
  return Number(o.totalAmount ?? o.amount ?? 0) || 0;
}

function getUtr(o: PaymentOrderRow): string {
  return String(o.utr ?? o.utrNumber ?? "").trim();
}

function formatDate(raw: unknown): string {
  if (!raw) return "-";
  if (typeof raw === "number") return new Date(raw).toLocaleString("en-IN");
  if (typeof raw === "string") {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? raw : d.toLocaleString("en-IN");
  }
  const ts = raw as { seconds?: number; toDate?: () => Date };
  if (typeof ts?.toDate === "function") {
    return ts.toDate().toLocaleString("en-IN");
  }
  if (typeof ts?.seconds === "number") {
    return new Date(ts.seconds * 1000).toLocaleString("en-IN");
  }
  return "-";
}

function downloadCsv(filename: string, rows: string[][]) {
  const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function PaymentSheets({ orders = [] }: { orders?: PaymentOrderRow[] }) {
  const [sheet, setSheet] = useState<SheetTab>("pending");
  const [search, setSearch] = useState("");

  const { pending, confirmed, flagged, duplicateUtrs, totalConfirmed, totalPending } =
    useMemo(() => {
      const counts = new Map<string, number>();
      for (const o of orders) {
        const u = getUtr(o).toUpperCase();
        if (u) counts.set(u, (counts.get(u) || 0) + 1);
      }
      const dupes = new Set<string>();
      counts.forEach((c, u) => {
        if (c > 1) dupes.add(u);
      });

      const pend: PaymentOrderRow[] = [];
      const conf: PaymentOrderRow[] = [];
      const flag: PaymentOrderRow[] = [];
      let sumConf = 0;
      let sumPend = 0;

      for (const o of orders) {
        const u = getUtr(o).toUpperCase();
        const st = String(o.paymentStatus || o.status || "").toLowerCase();
        const isDupe = u && dupes.has(u);
        const isFlag =
          isDupe ||
          st.includes("flag") ||
          st.includes("mismatch") ||
          st.includes("reject");
        const isConfirmed =
          st.includes("confirm") ||
          st.includes("paid") ||
          st.includes("deliver") ||
          st.includes("dispatch") ||
          st.includes("pack");

        if (isFlag) {
          flag.push(o);
        } else if (isConfirmed) {
          conf.push(o);
          sumConf += getAmount(o);
        } else {
          pend.push(o);
          sumPend += getAmount(o);
        }
      }

      return {
        pending: pend,
        confirmed: conf,
        flagged: flag,
        duplicateUtrs: dupes,
        totalConfirmed: sumConf,
        totalPending: sumPend,
      };
    }, [orders]);

  const activeRows = useMemo(() => {
    const base =
      sheet === "pending"
        ? pending
        : sheet === "confirmed"
          ? confirmed
          : flagged;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((o) => {
      const blob = `${o.orderId || o.id} ${o.customerName || ""} ${
        o.phone || ""
      } ${getUtr(o)}`.toLowerCase();
      return blob.includes(q);
    });
  }, [sheet, pending, confirmed, flagged, search]);

  const handleExport = () => {
    const headers = [
      "Order ID",
      "Customer",
      "Phone",
      "Amount (INR)",
      "UTR",
      "Status",
      "Date (IST)",
      "Duplicate Flag",
    ];
    const source = sheet === "summary" ? orders : activeRows;
    const rows = source.map((o) => {
      const u = getUtr(o).toUpperCase();
      return [
        String(o.orderId || o.id),
        String(o.customerName || "-"),
        String(o.phone || "-"),
        String(getAmount(o)),
        getUtr(o) || "-",
        String(o.paymentStatus || o.status || "Pending"),
        formatDate(o.createdAt),
        u && duplicateUtrs.has(u) ? "DUPLICATE UTR" : "OK",
      ];
    });
    downloadCsv(`lenka-payments-${sheet}.csv`, [headers, ...rows]);
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#472847] bg-[#140F1A] p-4 text-[#F8F6FA]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#FFD54A]">
            Payment Verification Sheets
          </h2>
          <p className="text-xs text-[#C4B8CC]">
            Live Excel-style tracker with automatic duplicate UTR detection
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="flex items-center gap-1.5 rounded-xl bg-[#2B0B3D] px-3.5 py-2 text-xs font-medium text-[#FFD54A] transition hover:bg-[#3B1254]"
        >
          <Download size={14} />
          Export Excel (.csv)
        </button>
      </div>

      {/* Sheet Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "pending", label: `Pending (${pending.length})`, icon: Clock },
            {
              id: "confirmed",
              label: `Confirmed (${confirmed.length})`,
              icon: CheckCircle2,
            },
            {
              id: "flagged",
              label: `Flagged (${flagged.length})`,
              icon: AlertTriangle,
            },
            { id: "summary", label: "Daily Summary", icon: Download },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = sheet === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSheet(tab.id)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-[#FFD54A] bg-[#2E1A2E] text-[#FFD54A]"
                  : "border-[#472847] bg-[#1B1324] text-[#D8CEE0] hover:border-[#C084FC]"
              }`}
            >
              <Icon size={13} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {sheet === "summary" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#472847] bg-[#1B1324] p-3">
            <p className="text-[11px] text-[#C4B8CC]">Confirmed Revenue</p>
            <p className="mt-1 text-xl font-bold text-[#4ADE80]">
              ₹{totalConfirmed.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-xl border border-[#472847] bg-[#1B1324] p-3">
            <p className="text-[11px] text-[#C4B8CC]">Pending Verification</p>
            <p className="mt-1 text-xl font-bold text-[#FFD54A]">
              ₹{totalPending.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-xl border border-[#472847] bg-[#1B1324] p-3">
            <p className="text-[11px] text-[#C4B8CC]">Duplicate UTR Alerts</p>
            <p className="mt-1 text-xl font-bold text-[#F87171]">
              {duplicateUtrs.size}
            </p>
          </div>
          <div className="rounded-xl border border-[#472847] bg-[#1B1324] p-3">
            <p className="text-[11px] text-[#C4B8CC]">Total Tracked Orders</p>
            <p className="mt-1 text-xl font-bold text-[#C084FC]">
              {orders.length}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 rounded-xl border border-[#472847] bg-[#100C15] px-3 py-2">
            <Search size={14} className="text-[#9F8EAF]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Order ID, Customer, Phone, or UTR..."
              className="w-full bg-transparent text-xs text-[#F8F6FA] placeholder-[#8E7D9B] outline-none"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#472847]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1E1428] text-[#D8CEE0]">
                <tr>
                  <th className="px-3 py-2.5">Order ID</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Amount</th>
                  <th className="px-3 py-2.5">UTR</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Date (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2E1A2E]">
                {activeRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-6 text-center text-[#9F8EAF]"
                    >
                      No records in this sheet right now.
                    </td>
                  </tr>
                ) : (
                  activeRows.map((o) => {
                    const u = getUtr(o).toUpperCase();
                    const isDupe = u && duplicateUtrs.has(u);
                    return (
                      <tr key={o.id} className="hover:bg-[#1C1225]">
                        <td className="px-3 py-2 font-mono text-[#FFD54A]">
                          {o.orderId || o.id}
                        </td>
                        <td className="px-3 py-2">
                          <div>{o.customerName || "-"}</div>
                          <div className="text-[10px] text-[#9F8EAF]">
                            {o.phone || ""}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          ₹{getAmount(o).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {getUtr(o) || "-"}
                          {isDupe && (
                            <span className="ml-1.5 rounded bg-[#7F1D1D] px-1.5 py-0.5 text-[9px] text-[#FCA5A5]">
                              DUPE
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {o.paymentStatus || o.status || "Pending"}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[#C4B8CC]">
                          {formatDate(o.createdAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default PaymentSheets;
