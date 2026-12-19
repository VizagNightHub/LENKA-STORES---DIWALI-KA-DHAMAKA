"use client";

import React, { useMemo, useState } from "react";
import {
  Download,
  Search,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
} from "lucide-react";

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

  const {
    pending,
    confirmed,
    flagged,
    duplicateUtrs,
    totalConfirmed,
    totalPending,
  } = useMemo(() => {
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
    <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 text-[#111827] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#111827]">
            Payment Verification Sheets
          </h2>
          <p className="text-xs text-[#6B7280]">
            Clean Excel-style ledger with automatic duplicate UTR detection
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1D4ED8]"
        >
          <Download size={14} />
          Export CSV
        </button>
      </div>

      {/* Sheet Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] pb-3">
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
            { id: "summary", label: "Daily Summary", icon: FileSpreadsheet },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = sheet === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSheet(tab.id)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                  : "border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6]"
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
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <p className="text-[11px] font-medium text-[#6B7280]">
              Confirmed Revenue
            </p>
            <p className="mt-1 text-xl font-bold text-[#16A34A]">
              ₹{totalConfirmed.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <p className="text-[11px] font-medium text-[#6B7280]">
              Pending Verification
            </p>
            <p className="mt-1 text-xl font-bold text-[#D97706]">
              ₹{totalPending.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <p className="text-[11px] font-medium text-[#6B7280]">
              Duplicate UTR Alerts
            </p>
            <p className="mt-1 text-xl font-bold text-[#DC2626]">
              {duplicateUtrs.size}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <p className="text-[11px] font-medium text-[#6B7280]">
              Total Tracked Orders
            </p>
            <p className="mt-1 text-xl font-bold text-[#2563EB]">
              {orders.length}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2">
            <Search size={14} className="text-[#9CA3AF]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Order ID, Customer, Phone, or UTR..."
              className="w-full bg-transparent text-xs text-[#111827] placeholder-[#9CA3AF] outline-none"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F9FAFB] text-[#6B7280]">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Order ID</th>
                  <th className="px-3.5 py-2.5 font-medium">Customer</th>
                  <th className="px-3.5 py-2.5 font-medium">Amount</th>
                  <th className="px-3.5 py-2.5 font-medium">UTR</th>
                  <th className="px-3.5 py-2.5 font-medium">Status</th>
                  <th className="px-3.5 py-2.5 font-medium">Date (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] bg-white">
                {activeRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3.5 py-8 text-center text-[#6B7280]"
                    >
                      No records in this sheet right now.
                    </td>
                  </tr>
                ) : (
                  activeRows.map((o) => {
                    const u = getUtr(o).toUpperCase();
                    const isDupe = u && duplicateUtrs.has(u);
                    const st = String(o.paymentStatus || o.status || "Pending");
                    const isConf = /confirm|paid|deliver|dispatch|pack/i.test(st);
                    return (
                      <tr key={o.id} className="hover:bg-[#F9FAFB]">
                        <td className="px-3.5 py-2.5 font-mono font-medium text-[#111827]">
                          {o.orderId || o.id}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-medium text-[#111827]">
                            {o.customerName || "-"}
                          </div>
                          <div className="text-[11px] text-[#6B7280]">
                            {o.phone || ""}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-[#111827]">
                          ₹{getAmount(o).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[#374151]">
                          {getUtr(o) || "-"}
                          {isDupe && (
                            <span className="ml-1.5 rounded bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-medium text-[#DC2626]">
                              DUPE
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isDupe
                                ? "bg-[#FEE2E2] text-[#DC2626]"
                                : isConf
                                  ? "bg-[#DCFCE7] text-[#16A34A]"
                                  : "bg-[#FEF3C7] text-[#D97706]"
                            }`}
                          >
                            {st}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-[11px] text-[#6B7280]">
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
