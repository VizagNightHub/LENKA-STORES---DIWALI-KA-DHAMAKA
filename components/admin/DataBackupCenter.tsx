"use client";

import React, { useEffect, useRef, useState } from "react";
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
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  exportStyledExcel,
  type ExcelCellValue,
  type ExcelColumn,
} from "@/lib/exportStyledExcel";
import { db } from "@/lib/firebase";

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
  "settings",
  "stats",
  "gani_chats",
  "gani_memory",
  "gani_audits",
];

interface BackupPayload {
  meta: {
    app: string;
    version: string;
    createdAt: string;
    includeScreenshots: boolean;
    collectionCounts: Record<string, number>;
    totalDocs: number;
  };
  data: Record<string, Record<string, Record<string, unknown>>>;
}

interface BackupMetaRecord {
  lastBackupAt?: string;
  lastBackupFile?: string;
  lastTotalDocs?: number;
  lastSizeKb?: number;
  includeScreenshots?: boolean;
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
    // Pretty-format order items arrays cleanly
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
    const ts = val as { seconds?: number; toDate?: () => Date };
    if (typeof ts.toDate === "function") {
      return ts.toDate().toLocaleString("en-IN");
    }
    if (typeof ts.seconds === "number") {
      return new Date(ts.seconds * 1000).toLocaleString("en-IN");
    }
    const str = JSON.stringify(val);
    return str.length > 260 ? `${str.slice(0, 257)}...` : str;
  }
  return String(val);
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
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [backupMeta, setBackupMeta] = useState<BackupMetaRecord | null>(null);

  const [restorePreview, setRestorePreview] = useState<BackupPayload | null>(null);
  const [restoreMode, setRestoreMode] = useState<"merge" | "overwrite">("merge");
  const [restoring, setRestoring] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function loadMeta() {
    try {
      const snap = await getDoc(doc(db, "stats", "backup_meta"));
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

  async function handleFullJsonBackup() {
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("Reading Firestore collections...");
    try {
      const data: BackupPayload["data"] = {};
      const collectionCounts: Record<string, number> = {};
      let totalDocs = 0;

      for (const colName of BACKUP_COLLECTIONS) {
        try {
          const snap = await getDocs(collection(db, colName));
          data[colName] = {};
          snap.forEach((d) => {
            const raw = d.data() as Record<string, unknown>;
            data[colName][d.id] = includeScreenshots
              ? raw
              : (stripLargeImages(raw) as Record<string, unknown>);
          });
          collectionCounts[colName] = snap.size;
          totalDocs += snap.size;
        } catch {
          data[colName] = {};
          collectionCounts[colName] = 0;
        }
      }

      const dateTag = new Date().toISOString().slice(0, 10);
      const filename = `lenka-stores-backup-${dateTag}.json`;
      const payload: BackupPayload = {
        meta: {
          app: "LENKA STORES",
          version: "1.0",
          createdAt: new Date().toISOString(),
          includeScreenshots,
          collectionCounts,
          totalDocs,
        },
        data,
      };

      const jsonText = JSON.stringify(payload, null, 2);
      const sizeKb = Math.round(new Blob([jsonText]).size / 1024);
      triggerDownload(filename, jsonText, "application/json");

      const metaObj: BackupMetaRecord = {
        lastBackupAt: new Date().toISOString(),
        lastBackupFile: filename,
        lastTotalDocs: totalDocs,
        lastSizeKb: sizeKb,
        includeScreenshots,
      };
      await setDoc(
        doc(db, "stats", "backup_meta"),
        { ...metaObj, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setBackupMeta(metaObj);
      setStatusMsg(`Backup downloaded: ${filename} (${totalDocs} records, ~${sizeKb} KB).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Backup failed. Please check permissions."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCsvExport(colName: string) {
    setBusy(true);
    setErrorMsg("");
    setStatusMsg(`Generating formatted Excel for ${colName}...`);
    try {
      const snap = await getDocs(collection(db, colName));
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

      setStatusMsg(`Formatted Excel downloaded: lenka-${colName}-${dateTag}.xls (${docsList.length} rows).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Excel export failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePickRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg("");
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
      setErrorMsg(err instanceof Error ? err.message : "Could not read backup file.");
    } finally {
      e.target.value = "";
    }
  }

  async function handleRunRestore() {
    if (!restorePreview || restoring) return;
    setRestoring(true);
    setErrorMsg("");
    setStatusMsg("Restoring records to Firestore...");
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
          await setDoc(doc(db, colName, docId), cleanData, {
            merge: restoreMode === "merge",
          });
          restoredCount += 1;
        }
      }
      setStatusMsg(`Restore complete! ${restoredCount} records restored safely (${restoreMode}).`);
      setRestorePreview(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Restore failed midway.");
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
              Download 1-click JSON snapshots to restore your store anytime, plus formatted Excel
              sheets with borders &amp; auto-fit columns for accounting and offline packing.
            </p>
            {backupMeta?.lastBackupAt ? (
              <p className="text-xs mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Last backup: {new Date(backupMeta.lastBackupAt).toLocaleString()}
                </span>
                <span className="opacity-70">
                  · {backupMeta.lastTotalDocs ?? 0} records • ~{backupMeta.lastSizeKb ?? 0} KB
                </span>
              </p>
            ) : (
              <p className="text-xs mt-2 inline-flex items-center gap-1.5 text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                No backup recorded yet — download your first full snapshot below.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={loadMeta}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium hover:opacity-90 transition"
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
          It has been {daysSinceBackup} days since your last backup. Recommended: weekly backup
          (daily during Diwali peak sales).
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Export Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1-Click Full JSON Backup */}
        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{
            background: "var(--admin-card, #1A101C)",
            borderColor: "var(--admin-border, #472847)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-semibold">1-Click Full Backup (.JSON)</h3>
              <p className="text-xs opacity-70">
                Use this file to restore your entire website database if data is ever deleted.
              </p>
            </div>
          </div>

          <label
            className="flex items-start gap-2.5 text-xs cursor-pointer rounded-xl border p-3"
            style={{
              background: "var(--admin-surface, #101316)",
              borderColor: "var(--admin-border, #472847)",
            }}
          >
            <input
              type="checkbox"
              checked={includeScreenshots}
              onChange={(e) => setIncludeScreenshots(e.target.checked)}
              className="mt-0.5 accent-amber-400"
            />
            <span>
              <strong className="block">Include Payment Screenshots &amp; Chat Media</strong>
              <span className="opacity-70">
                Leave unchecked for fast lightweight weekly backups; check it for full archive
                copies.
              </span>
            </span>
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={handleFullJsonBackup}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 text-[#101316] font-semibold text-sm py-3 hover:bg-amber-300 transition disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Download Full Backup (.JSON)
          </button>

          <p className="text-[11px] opacity-65 flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            Store downloaded backup files inside a private Google Drive folder (never public links)
            and an offline copy on your laptop.
          </p>
        </div>

        {/* Formatted Excel Exports */}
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
              <h3 className="text-base font-semibold">Formatted Excel Exports (.XLS)</h3>
              <p className="text-xs opacity-70">
                Bordered, auto-fitted spreadsheets for offline packing, tax/GST audits, and daily payment checks.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                onClick={() => handleCsvExport(item.id)}
                className="inline-flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium hover:border-emerald-400/60 transition disabled:opacity-50"
                style={{
                  background: "var(--admin-surface, #101316)",
                  borderColor: "var(--admin-border, #472847)",
                }}
              >
                <span>{item.label}</span>
                <Download className="w-3.5 h-3.5 opacity-75" />
              </button>
            ))}
          </div>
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
                Upload a saved backup file to preview record counts before safely restoring.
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
                Preview Ready: {restorePreview.meta.totalDocs} total records
              </span>
              <span className="opacity-70">
                Created: {new Date(restorePreview.meta.createdAt).toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {Object.entries(restorePreview.meta.collectionCounts).map(([col, cnt]) => (
                <div
                  key={col}
                  className="rounded-lg border px-3 py-2 flex items-center justify-between"
                  style={{ borderColor: "var(--admin-border, #472847)" }}
                >
                  <span className="opacity-80 truncate">{col}</span>
                  <span className="font-semibold">{cnt}</span>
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
