"use client";

import React, { useMemo, useState } from "react";
import {
  Download,
  Search,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  ScanLine,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { exportStyledExcel } from "@/lib/exportStyledExcel";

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
  cancelledBy?: string;
  refundStatus?: string;
  refundUtr?: string;
  rtoReason?: string;
  cancelReason?: string;
  createdAt?: unknown;
  screenshotUrl?: string;
  paymentScreenshot?: string;
  screenshot?: string;
}

interface AiCheckResult {
  status:
    | "MATCH"
    | "AMOUNT_MISMATCH"
    | "UTR_MISMATCH"
    | "DUPLICATE_UTR"
    | "UNREADABLE";
  extractedUtr: string;
  extractedAmount: number | null;
  paymentApp: string;
  note: string;
}

type SheetTab = "pending" | "confirmed" | "rto" | "flagged" | "summary";

function getAmount(o: PaymentOrderRow): number {
  return Number(o.totalAmount ?? o.amount ?? 0) || 0;
}

function getUtr(o: PaymentOrderRow): string {
  return String(o.utr ?? o.utrNumber ?? "").trim();
}

function getShotUrl(o: PaymentOrderRow): string {
  return String(
    o.screenshotUrl ?? o.paymentScreenshot ?? o.screenshot ?? ""
  ).trim();
}

function isRtoOrCancelled(o: PaymentOrderRow): boolean {
  const st = String(o.status || "").toLowerCase();
  const pst = String(o.paymentStatus || "").toLowerCase();
  return (
    st.includes("cancel") ||
    st.includes("rto") ||
    st.includes("return") ||
    pst.includes("cancel") ||
    pst.includes("rto") ||
    pst.includes("refund")
  );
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

export function PaymentSheets({ orders = [] }: { orders?: PaymentOrderRow[] }) {
  const [sheet, setSheet] = useState<SheetTab>("pending");
  const [search, setSearch] = useState("");
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<Record<string, AiCheckResult>>({});

  const {
    pending,
    confirmed,
    rto,
    flagged,
    duplicateUtrs,
    totalConfirmed,
    totalPending,
    totalRto,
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
    const rtoList: PaymentOrderRow[] = [];
    const flag: PaymentOrderRow[] = [];
    let sumConf = 0;
    let sumPend = 0;
    let sumRto = 0;

    for (const o of orders) {
      const u = getUtr(o).toUpperCase();
      const st = String(o.paymentStatus || o.status || "").toLowerCase();
      const isDupe = u && dupes.has(u);
      const isRtoCancel = isRtoOrCancelled(o);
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
        st.includes("pack") ||
        st.includes("transit") ||
        st.includes("ship") ||
        st.includes("complet");

      if (isRtoCancel) {
        rtoList.push(o);
        sumRto += getAmount(o);
      } else if (isFlag) {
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
      rto: rtoList,
      flagged: flag,
      duplicateUtrs: dupes,
      totalConfirmed: sumConf,
      totalPending: sumPend,
      totalRto: sumRto,
    };
  }, [orders]);

  const activeRows = useMemo(() => {
    const base =
      sheet === "pending"
        ? pending
        : sheet === "confirmed"
          ? confirmed
          : sheet === "rto"
            ? rto
            : flagged;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((o) => {
      const blob = `${o.orderId || o.id} ${o.customerName || ""} ${
        o.phone || ""
      } ${getUtr(o)} ${o.refundStatus || ""} ${o.refundUtr || ""}`.toLowerCase();
      return blob.includes(q);
    });
  }, [sheet, pending, confirmed, rto, flagged, search]);

  const handleAiVerify = async (o: PaymentOrderRow) => {
    const shotUrl = getShotUrl(o);
    if (!shotUrl || verifyingId) return;

    setVerifyingId(o.id);
    try {
      const otherUtrs = orders
        .filter((x) => x.id !== o.id)
        .map((x) => getUtr(x))
        .filter(Boolean);

      const res = await fetch("/api/gani/verify-utr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          screenshotUrl: shotUrl,
          expectedAmount: getAmount(o),
          submittedUtr: getUtr(o),
          existingUtrs: otherUtrs,
        }),
      });
      const data = await res.json();
      if (data?.status) {
        setAiResults((prev) => ({ ...prev, [o.id]: data as AiCheckResult }));
      }
    } catch {
      setAiResults((prev) => ({
        ...prev,
        [o.id]: {
          status: "UNREADABLE",
          extractedUtr: "",
          extractedAmount: null,
          paymentApp: "Unknown",
          note: "Network issue — try again.",
        },
      }));
    } finally {
      setVerifyingId(null);
    }
  };

  const handleExport = () => {
    const source = sheet === "summary" ? orders : activeRows;
    const totalSum = source.reduce((sum, o) => sum + getAmount(o), 0);
    const stamp = new Date().toLocaleString("en-IN");

    const rows = source.map((o) => {
      const u = getUtr(o).toUpperCase();
      const ai = aiResults[o.id];
      return [
        String(o.orderId || o.id),
        String(o.customerName || "-"),
        String(o.phone || "-"),
        getAmount(o),
        getUtr(o) || "-",
        String(o.paymentStatus || o.status || "Pending"),
        String(o.cancelledBy || "-"),
        String(o.refundStatus || (isRtoOrCancelled(o) ? "REFUND_PENDING" : "-")),
        String(o.refundUtr || "-"),
        formatDate(o.createdAt),
        u && duplicateUtrs.has(u) ? "DUPLICATE UTR" : "OK",
        ai ? `${ai.status} (${ai.paymentApp})` : "-",
      ];
    });

    exportStyledExcel({
      filename: `lenka-payments-${sheet}`,
      sheetName: `Payments ${sheet.toUpperCase()}`,
      title: `LENKA STORES — Payment Verification Sheet (${sheet.toUpperCase()})`,
      subtitle: `Generated: ${stamp} IST  |  Records: ${source.length}  |  Duplicate UTR Alerts: ${duplicateUtrs.size}`,
      columns: [
        { header: "Order ID", align: "left", minWidth: 96, maxWidth: 140 },
        { header: "Customer", align: "left", minWidth: 120, maxWidth: 190 },
        { header: "Phone", align: "center", minWidth: 95, maxWidth: 125 },
        {
          header: "Amount (INR)",
          align: "right",
          type: "currency",
          minWidth: 96,
          maxWidth: 130,
        },
        { header: "UTR", align: "center", minWidth: 118, maxWidth: 165 },
        { header: "Status", align: "center", minWidth: 115, maxWidth: 160 },
        { header: "Cancelled By", align: "center", minWidth: 92, maxWidth: 130 },
        { header: "Refund Status", align: "center", minWidth: 110, maxWidth: 155 },
        { header: "Refund UTR", align: "center", minWidth: 110, maxWidth: 155 },
        { header: "Date (IST)", align: "center", minWidth: 132, maxWidth: 165 },
        { header: "Duplicate Flag", align: "center", minWidth: 98, maxWidth: 130 },
        { header: "AI Check", align: "center", minWidth: 120, maxWidth: 190 },
      ],
      rows,
      statusColumnIndexes: [5, 7, 10, 11],
      summaryRow: [
        "TOTAL",
        `${source.length} Orders`,
        "",
        totalSum,
        "",
        "",
        "",
        "",
        "",
        "",
        duplicateUtrs.size > 0 ? `${duplicateUtrs.size} Dupes` : "Clean",
        "",
      ],
    });
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-5 text-[#111111] shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#111111]">
            Payment Verification Sheets
          </h2>
          <p className="text-xs text-[#71717A]">
            Excel-style ledger with duplicate UTR detection, RTO separation &amp; AI screenshot verification
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#27272A]"
        >
          <Download size={14} />
          Export Excel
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
              id: "rto",
              label: `RTO Payments (${rto.length})`,
              icon: RotateCcw,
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
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? tab.id === "rto"
                    ? "border-[#D97706] bg-[#FFFBEB] text-[#B45309]"
                    : "border-[#111111] bg-[#F4F4F5] text-[#111111]"
                  : tab.id === "rto" && rto.length > 0
                    ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]"
                    : "border-[#D4D4D8] bg-[#FFFFFF] text-[#52525B] hover:bg-[#F4F4F5]"
              }`}
            >
              <Icon size={13} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Compact Separate RTO Payments Box */}
      {sheet !== "summary" && rto.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-4 py-2.5 text-xs text-[#9A3412]">
          <div className="flex items-center gap-2 font-semibold">
            <RotateCcw size={14} className="shrink-0 text-[#EA580C]" />
            <span>
              RTO / Cancelled Paid Orders ({rto.length}) · ₹
              {totalRto.toLocaleString("en-IN")} — separated from Pending &amp;
              Confirmed revenue.
            </span>
          </div>
          {sheet !== "rto" && (
            <button
              type="button"
              onClick={() => setSheet("rto")}
              className="cursor-pointer rounded-lg border border-[#EA580C] bg-white px-2.5 py-1 text-[11px] font-bold text-[#C2410C] hover:bg-[#FFEDD5]"
            >
              View RTO Payments
            </button>
          )}
        </div>
      )}

      {sheet === "summary" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#1F2937]/50 bg-[#F4F4F5] p-4">
            <p className="text-[11px] font-medium text-[#71717A]">
              Confirmed Revenue
            </p>
            <p className="mt-1 text-xl font-bold text-[#16A34A]">
              ₹{totalConfirmed.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-xl border border-[#1F2937]/50 bg-[#F4F4F5] p-4">
            <p className="text-[11px] font-medium text-[#71717A]">
              Pending Verification
            </p>
            <p className="mt-1 text-xl font-bold text-[#D97706]">
              ₹{totalPending.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-4">
            <p className="text-[11px] font-medium text-[#9A3412]">
              RTO / Cancelled ({rto.length})
            </p>
            <p className="mt-1 text-xl font-bold text-[#EA580C]">
              ₹{totalRto.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-xl border border-[#1F2937]/50 bg-[#F4F4F5] p-4">
            <p className="text-[11px] font-medium text-[#71717A]">
              Duplicate UTR Alerts
            </p>
            <p className="mt-1 text-xl font-bold text-[#DC2626]">
              {duplicateUtrs.size}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 rounded-lg border border-[#1F2937]/50 bg-[#F4F4F5] px-3 py-2">
            <Search size={14} className="text-[#71717A]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Order ID, Customer, Phone, or UTR..."
              className="w-full bg-transparent text-xs text-[#111111] placeholder-[#9CA3AF] outline-none"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#1F2937]/50">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F4F5] text-[#52525B]">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Order ID</th>
                  <th className="px-3.5 py-2.5 font-semibold">Customer</th>
                  <th className="px-3.5 py-2.5 font-semibold">Amount</th>
                  <th className="px-3.5 py-2.5 font-semibold">UTR</th>
                  <th className="px-3.5 py-2.5 font-semibold">Status</th>
                  <th className="px-3.5 py-2.5 font-semibold">
                    {sheet === "rto" ? "Refund / Note" : "AI Check"}
                  </th>
                  <th className="px-3.5 py-2.5 font-semibold">Date (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] bg-white">
                {activeRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3.5 py-8 text-center text-[#71717A]"
                    >
                      No records in this sheet right now.
                    </td>
                  </tr>
                ) : (
                  activeRows.map((o) => {
                    const u = getUtr(o).toUpperCase();
                    const isDupe = u && duplicateUtrs.has(u);
                    const st = String(o.paymentStatus || o.status || "Pending");
                    const isRtoRow = isRtoOrCancelled(o);
                    const isConf =
                      !isRtoRow &&
                      /confirm|paid|deliver|dispatch|pack|transit|ship|complet/i.test(
                        st
                      );
                    const shotUrl = getShotUrl(o);
                    const ai = aiResults[o.id];

                    return (
                      <tr key={o.id} className="hover:bg-[#F4F4F5]">
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-[#111111]">
                          {o.orderId || o.id}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-medium text-[#111111]">
                            {o.customerName || "-"}
                          </div>
                          <div className="text-[11px] text-[#71717A]">
                            {o.phone || ""}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-[#111111]">
                          ₹{getAmount(o).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[#52525B]">
                          {getUtr(o) || "-"}
                          {isDupe && (
                            <span className="ml-1.5 rounded bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-semibold text-[#DC2626]">
                              DUPE
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isRtoRow
                                ? "bg-[#FFEDD5] text-[#C2410C]"
                                : isDupe
                                  ? "bg-[#FEE2E2] text-[#DC2626]"
                                  : isConf
                                    ? "bg-[#DCFCE7] text-[#16A34A]"
                                    : "bg-[#FEF3C7] text-[#D97706]"
                            }`}
                          >
                            {st}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          {sheet === "rto" ? (
                            <div className="space-y-0.5">
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  o.refundStatus === "REFUNDED"
                                    ? "bg-[#DCFCE7] text-[#16A34A]"
                                    : o.refundStatus === "NO_REFUND_NEEDED"
                                      ? "bg-[#E5E7EB] text-[#52525B]"
                                      : "bg-[#FEF3C7] text-[#B45309]"
                                }`}
                              >
                                {o.refundStatus || "APPEAL_REVIEW"}
                              </span>
                              <div className="text-[10px] text-[#71717A]">
                                {o.cancelledBy ? `By: ${o.cancelledBy}` : ""}
                                {o.refundUtr ? ` · UTR: ${o.refundUtr}` : ""}
                              </div>
                            </div>
                          ) : ai ? (
                            <div title={ai.note} className="space-y-0.5">
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  ai.status === "MATCH"
                                    ? "bg-[#DCFCE7] text-[#16A34A]"
                                    : "bg-[#FEE2E2] text-[#DC2626]"
                                }`}
                              >
                                {ai.status}
                              </span>
                              {ai.extractedAmount !== null && (
                                <div className="text-[10px] text-[#71717A]">
                                  ₹{ai.extractedAmount} · {ai.paymentApp}
                                </div>
                              )}
                            </div>
                          ) : shotUrl ? (
                            <button
                              type="button"
                              disabled={verifyingId === o.id}
                              onClick={() => handleAiVerify(o)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#111111] bg-[#F4F4F5] px-2.5 py-1 text-[10px] font-semibold text-[#111111] transition hover:bg-[#DBEAFE] disabled:opacity-50"
                            >
                              {verifyingId === o.id ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <ScanLine size={11} />
                              )}
                              AI Verify
                            </button>
                          ) : (
                            <span className="text-[10px] text-[#9CA3AF]">
                              No image
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-[11px] text-[#71717A]">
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
