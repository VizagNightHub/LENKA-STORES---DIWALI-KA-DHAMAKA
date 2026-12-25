"use client";

import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  CheckCircle2,
  Copy,
  Download,
  Landmark,
  Mail,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { adminDb as db } from "@/lib/firebase";
import { OrderRecord } from "@/components/admin/OrdersManager";

interface BankCreditDoc {
  id: string;
  utr?: string;
  utrLast6?: string;
  amount?: number;
  bankName?: string;
  orderRef?: string | null;
  matchedOrderId?: string | null;
  matchStatus?: string;
  matchScore?: number;
  receivedAt?: string;
}

type CreditTab = "active" | "rto";

const SITE_WEBHOOK_URL =
  "https://lenka-stores-diwali-ka-dhamaka.vercel.app/api/payments/bank-webhook";

function isOrderRtoOrCancelled(order?: OrderRecord): boolean {
  if (!order) return false;
  const st = String(order.status || "").toUpperCase();
  return st === "CANCELLED" || st === "RTO" || st.includes("RETURN");
}

export function BankAutoVerifyCenter({ orders }: { orders: OrderRecord[] }) {
  const [accountHolder, setAccountHolder] = useState("Lenka Ventures");
  const [bankName, setBankName] = useState("slice Bank");
  const [accountLast4, setAccountLast4] = useState("5315");
  const [alertEmail, setAlertEmail] = useState("lenkaventures26@gmail.com");
  const [bankAlertSender, setBankAlertSender] = useState("alerts@slice.bank.in");
  const [upiId, setUpiId] = useState("lenkastores@slc");
  const [orderPrefix, setOrderPrefix] = useState("LS");
  const [autoConfirmEnabled, setAutoConfirmEnabled] = useState(true);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [isError, setIsError] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [credits, setCredits] = useState<BankCreditDoc[]>([]);
  const [creditTab, setCreditTab] = useState<CreditTab>("active");

  useEffect(() => {
    const unsubCfg = onSnapshot(
      doc(db, "settings", "bank_verify"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          if (d.accountHolder) setAccountHolder(String(d.accountHolder));
          if (d.bankName) setBankName(String(d.bankName));
          if (d.accountLast4) setAccountLast4(String(d.accountLast4));
          if (d.alertEmail) setAlertEmail(String(d.alertEmail));
          if (d.bankAlertSender) setBankAlertSender(String(d.bankAlertSender));
          if (d.upiId) setUpiId(String(d.upiId));
          if (d.orderPrefix) setOrderPrefix(String(d.orderPrefix));
          setAutoConfirmEnabled(Boolean(d.autoConfirmEnabled));
        }
      },
      () => {
        // Ignore listener error
      }
    );

    const unsubCredits = onSnapshot(
      query(collection(db, "bank_credits"), orderBy("createdAt", "desc")),
      (snap) => {
        setCredits(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<BankCreditDoc, "id">),
          }))
        );
      },
      () => setCredits([])
    );

    return () => {
      unsubCfg();
      unsubCredits();
    };
  }, []);

  const { activeCredits, rtoCredits, activeTotal, rtoTotal } = useMemo(() => {
    const orderById = new Map<string, OrderRecord>();
    const orderByUtr = new Map<string, OrderRecord>();

    for (const o of orders) {
      if (o.id) orderById.set(o.id, o);
      if (o.orderId) orderById.set(o.orderId, o);
      if (o.utr) orderByUtr.set(String(o.utr).trim(), o);
    }

    const active: { credit: BankCreditDoc; order?: OrderRecord }[] = [];
    const rto: { credit: BankCreditDoc; order?: OrderRecord }[] = [];
    let aTotal = 0;
    let rTotal = 0;

    for (const c of credits) {
      const matched =
        (c.matchedOrderId ? orderById.get(c.matchedOrderId) : undefined) ||
        (c.utr ? orderByUtr.get(String(c.utr).trim()) : undefined) ||
        orderByUtr.get(c.id.trim());

      const amt = Number(c.amount || 0);
      if (isOrderRtoOrCancelled(matched)) {
        rto.push({ credit: c, order: matched });
        rTotal += amt;
      } else {
        active.push({ credit: c, order: matched });
        aTotal += amt;
      }
    }

    return {
      activeCredits: active,
      rtoCredits: rto,
      activeTotal: aTotal,
      rtoTotal: rTotal,
    };
  }, [credits, orders]);

  const visibleList = creditTab === "active" ? activeCredits : rtoCredits;

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    setIsError(false);
    try {
      await setDoc(
        doc(db, "settings", "bank_verify"),
        {
          accountHolder: accountHolder.trim(),
          bankName: bankName.trim(),
          accountLast4: accountLast4.replace(/\D/g, "").slice(0, 4),
          alertEmail: alertEmail.trim(),
          bankAlertSender: bankAlertSender.trim(),
          upiId: upiId.trim(),
          orderPrefix: orderPrefix.trim().toUpperCase() || "LS",
          autoConfirmEnabled,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setSavedMsg("Bank & alert email settings saved!");
    } catch {
      setIsError(true);
      setSavedMsg("Failed to save settings. Please retry.");
    } finally {
      setSaving(false);
    }
  };

  const appsScriptCode = useMemo(() => {
    const safeBank = bankName.trim() || "slice Bank";
    const safeMail = alertEmail.trim() || "lenkaventures26@gmail.com";
    return `// Paste inside Google Apps Script of: ${safeMail}
// 1) Replace PUT_YOUR_VERCEL_SECRET with exact BANK_WEBHOOK_SECRET from Vercel
// 2) Run testWebhookHealth() once -> check "configured": true
// 3) Add Trigger: checkSlicePayments -> Time-driven -> Minutes timer -> Every minute

const WEBHOOK_URL = "${SITE_WEBHOOK_URL}";
const WEBHOOK_SECRET = "PUT_YOUR_VERCEL_SECRET";
const SEARCH_QUERY = 'is:unread "You have received" "via UPI" "RRN" "slice"';

function stripHtml(html) {
  return String(html || "")
    .replace(/<style[\\s\\S]*?<\\/style>/gi, " ")
    .replace(/<script[\\s\\S]*?<\\/script>/gi, " ")
    .replace(/<br\\s*\\/?>/gi, "\\n")
    .replace(/<\\/(p|div|tr|td|li|h\\d)>/gi, "\\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#8377;|&rupee;/gi, "₹")
    .replace(/\\s+\\n/g, "\\n")
    .replace(/[ \\t]{2,}/g, " ")
    .trim();
}

function parseSliceEmail(text) {
  const amtMatch = text.match(
    /You have received\\s*(?:₹|INR|Rs\\.?)\\s*([\\d,]+(?:\\.\\d{1,2})?)\\s*via\\s*UPI/i
  );
  const rrnMatch = text.match(/\\bRRN\\b[\\s:]*(\\d{12})\\b/i);
  const fromMatch = text.match(/\\bFrom\\b[\\s:]+([^\\r\\n]+)/i);
  const dateMatch = text.match(/Transaction date[\\s:]+([^\\r\\n]+)/i);

  if (!amtMatch || !rrnMatch) return null;

  const amount = Number(amtMatch[1].replace(/,/g, ""));
  const utr = rrnMatch[1].replace(/\\D/g, "");
  if (!(amount > 0) || utr.length !== 12) return null;

  return {
    amount: amount,
    utr: utr,
    senderName: fromMatch ? fromMatch[1].trim() : "",
    txnDate: dateMatch ? dateMatch[1].trim() : "",
  };
}

function checkSlicePayments() {
  if (!WEBHOOK_SECRET || WEBHOOK_SECRET === "PUT_YOUR_VERCEL_SECRET") {
    Logger.log("ERROR: Set WEBHOOK_SECRET first.");
    return;
  }

  const threads = GmailApp.search(SEARCH_QUERY, 0, 20);
  if (!threads.length) {
    Logger.log("No new unread slice credit emails.");
    return;
  }

  for (let i = 0; i < threads.length; i++) {
    const messages = threads[i].getMessages();
    for (let j = 0; j < messages.length; j++) {
      const msg = messages[j];
      if (!msg.isUnread()) continue;

      const rawText = msg.getPlainBody() || stripHtml(msg.getBody());
      const parsed = parseSliceEmail(rawText);
      if (!parsed) {
        Logger.log("Skipped non-matching email: " + msg.getSubject());
        continue;
      }

      const payload = {
        utr: parsed.utr,
        amount: parsed.amount,
        orderRef: parsed.senderName + " " + msg.getSubject(),
        note: parsed.senderName + (parsed.txnDate ? " | " + parsed.txnDate : ""),
        bankName: "${safeBank}",
        receivedAt: msg.getDate().toISOString(),
        rawSnippet: rawText.slice(0, 220),
      };

      try {
        const res = UrlFetchApp.fetch(WEBHOOK_URL, {
          method: "post",
          contentType: "application/json",
          headers: { "x-webhook-secret": WEBHOOK_SECRET },
          payload: JSON.stringify(payload),
          muteHttpExceptions: true,
        });
        const code = res.getResponseCode();
        Logger.log("UTR " + parsed.utr + " | HTTP " + code + " | " + res.getContentText());
        if (code === 200) msg.markRead();
      } catch (err) {
        Logger.log("Fetch error for UTR " + parsed.utr + ": " + err);
      }
    }
  }
}

function testWebhookHealth() {
  const res = UrlFetchApp.fetch(WEBHOOK_URL, { muteHttpExceptions: true });
  Logger.log("Health HTTP " + res.getResponseCode() + " | " + res.getContentText());
}`;
  }, [alertEmail, bankName]);

  const copyScript = () => {
    navigator.clipboard.writeText(appsScriptCode);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  const approveMatchedOrder = async (
    credit: BankCreditDoc,
    order?: OrderRecord
  ) => {
    if (!credit.matchedOrderId || isOrderRtoOrCancelled(order)) return;
    await updateDoc(doc(db, "orders", credit.matchedOrderId), {
      status: "CONFIRMED",
      verificationStatus: "MANUAL_VERIFIED",
      verifiedBy: "ADMIN_PANEL",
    });
    await updateDoc(doc(db, "bank_credits", credit.id), {
      matchStatus: "MANUAL_VERIFIED",
    });
  };

  const deleteCreditEntry = async (credit: BankCreditDoc) => {
    const label = credit.utr || credit.id;
    const amt = Number(credit.amount || 0).toLocaleString("en-IN");
    if (
      !window.confirm(
        `Delete bank credit entry (UTR: ${label}, ₹${amt}) from ledger?`
      )
    ) {
      return;
    }
    try {
      await deleteDoc(doc(db, "bank_credits", credit.id));
    } catch {
      setIsError(true);
      setSavedMsg("Failed to delete bank credit entry.");
    }
  };

  const exportCsv = () => {
    const header = [
      "UTR",
      "Last 6",
      "Amount",
      "Bank",
      "Order Ref",
      "Matched Order",
      "Order Status",
      "Refund Status",
      "Match Status",
      "Score",
      "Received At",
    ];
    const rows = visibleList.map(({ credit: c, order }) => [
      c.utr || c.id,
      c.utrLast6 || "",
      c.amount ?? "",
      c.bankName || "",
      c.orderRef || "",
      c.matchedOrderId || order?.orderId || "",
      order?.status || "",
      order?.refundStatus || "",
      c.matchStatus || "",
      c.matchScore ?? "",
      c.receivedAt || "",
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lenka-bank-credits-${creditTab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pendingOrdersCount = orders.filter(
    (o) => !o.status || o.status === "PENDING_VERIFICATION"
  ).length;

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)]">
              <Landmark className="h-5 w-5 text-[var(--admin-text)]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--admin-text)]">
                Bank Auto-Verify Setup (slice Bank + Dedicated Gmail)
              </h3>
              <p className="text-xs text-[var(--admin-muted)]">
                Never enter bank passwords or OTPs here. Connect read-only credit email alerts safely via Google Apps Script.
              </p>
            </div>
          </div>
          <span className="rounded-full border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] px-3 py-1 text-[11px] font-bold text-[var(--admin-warning-text)]">
            {pendingOrdersCount} Pending Orders
          </span>
        </div>
      </div>

      {/* Config Form */}
      <form
        onSubmit={saveSettings}
        className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--admin-muted)]">
              Business Account Holder Name
            </span>
            <input
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-[var(--admin-text)] outline-none"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--admin-muted)]">Bank Name</span>
            <input
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-[var(--admin-text)] outline-none"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--admin-muted)]">
              Account Last 4 Digits (Masked)
            </span>
            <input
              maxLength={4}
              placeholder="e.g. 5315"
              value={accountLast4}
              onChange={(e) => setAccountLast4(e.target.value.replace(/\D/g, ""))}
              className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 font-mono text-[var(--admin-text)] outline-none"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--admin-muted)]">
              Company Alert Gmail (For Alerts)
            </span>
            <input
              type="email"
              placeholder="lenkaventures26@gmail.com"
              value={alertEmail}
              onChange={(e) => setAlertEmail(e.target.value)}
              className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-[var(--admin-text)] outline-none"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--admin-muted)]">
              Bank Alert Sender Email
            </span>
            <input
              placeholder="alerts@slice.bank.in"
              value={bankAlertSender}
              onChange={(e) => setBankAlertSender(e.target.value)}
              className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-[var(--admin-text)] outline-none"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--admin-muted)]">
              UPI ID &amp; Store Prefix
            </span>
            <div className="flex gap-2">
              <input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="flex-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 font-mono text-[var(--admin-text)] outline-none"
              />
              <input
                maxLength={4}
                value={orderPrefix}
                onChange={(e) => setOrderPrefix(e.target.value.toUpperCase())}
                className="w-16 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-2 text-center font-mono font-bold text-[var(--admin-text)] outline-none"
              />
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--admin-border)] pt-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--admin-text)]">
            <input
              type="checkbox"
              checked={autoConfirmEnabled}
              onChange={(e) => setAutoConfirmEnabled(e.target.checked)}
              className="h-4 w-4 accent-[var(--admin-accent)]"
            />
            <span>Auto-confirm 100% EXACT matches (UTR + Amount + Bank Alert)</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-4 py-2 text-xs font-bold text-[var(--admin-accent-text)]"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save Bank Config"}
          </button>
        </div>

        {savedMsg && (
          <p
            className={`text-xs font-semibold ${
              isError ? "text-red-500" : "text-[var(--admin-success-text)]"
            }`}
          >
            {savedMsg}
          </p>
        )}
      </form>

      {/* Google Apps Script Ready Box */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[var(--admin-muted)]" />
            <h4 className="text-sm font-bold text-[var(--admin-text)]">
              Connect slice Alert Gmail in 3 Minutes (Read-Only Script)
            </h4>
          </div>
          <button
            type="button"
            onClick={copyScript}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--admin-text)]"
          >
            <Copy className="h-3.5 w-3.5" />
            {copiedScript ? "Copied!" : "Copy Apps Script"}
          </button>
        </div>
        <ol className="mb-3 list-decimal space-y-1 pl-5 text-xs text-[var(--admin-muted)]">
          <li>Add env var <code className="font-mono text-[var(--admin-text)]">BANK_WEBHOOK_SECRET</code> inside Vercel Project Settings &amp; Redeploy.</li>
          <li>Click <strong>Copy Apps Script</strong> above and paste it inside <strong>script.google.com</strong> logged into <code className="font-mono text-[var(--admin-text)]">{alertEmail || "lenkaventures26@gmail.com"}</code>.</li>
          <li>Set <code className="font-mono text-[var(--admin-text)]">WEBHOOK_SECRET</code>, run <code className="font-mono text-[var(--admin-text)]">testWebhookHealth</code>, and add a <strong>1-minute Time Trigger</strong> for <code className="font-mono text-[var(--admin-text)]">checkSlicePayments</code>.</li>
        </ol>
        <pre className="max-h-64 overflow-auto rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3 font-mono text-[11px] text-[var(--admin-text)]">
          {appsScriptCode}
        </pre>
      </div>

      {/* Live Incoming Credits Ledger (Split: Successful vs RTO Payments) */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCreditTab("active")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                creditTab === "active"
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                  : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Incoming Bank Credits ({activeCredits.length}) · ₹
              {activeTotal.toLocaleString("en-IN")}
            </button>

            <button
              type="button"
              onClick={() => setCreditTab("rto")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                creditTab === "rto"
                  ? "border-orange-500/50 bg-orange-500/15 text-orange-600 dark:text-orange-300"
                  : rtoCredits.length > 0
                    ? "border-orange-500/35 bg-orange-500/10 text-orange-600 dark:text-orange-300"
                    : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              RTO Payments ({rtoCredits.length}) · ₹
              {rtoTotal.toLocaleString("en-IN")}
            </button>
          </div>

          <button
            type="button"
            onClick={exportCsv}
            disabled={visibleList.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--admin-text)] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel / CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--admin-border)] text-[10.5px] uppercase tracking-wider text-[var(--admin-muted)]">
                <th className="py-2 pr-3">UTR (Last 6)</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Matched Order</th>
                <th className="py-2 pr-3">
                  {creditTab === "rto" ? "Cancel / Refund Status" : "Match Status"}
                </th>
                <th className="py-2 pr-3">Score</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-border)]">
              {visibleList.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-6 text-center text-xs text-[var(--admin-muted)]"
                  >
                    {creditTab === "rto"
                      ? "No RTO or cancelled order credits right now."
                      : "No successful bank alerts received yet. Once slice Bank email alerts are connected, every credit appears here live!"}
                  </td>
                </tr>
              ) : (
                visibleList.map(({ credit: c, order }) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[var(--admin-text)]">
                      ••••••{c.utrLast6 || c.id.slice(-6)}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-[var(--admin-text)]">
                      ₹{Number(c.amount || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[var(--admin-muted)]">
                      {c.matchedOrderId || order?.orderId || c.orderRef || "—"}
                    </td>
                    <td className="py-2.5 pr-3">
                      {creditTab === "rto" ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-orange-500/40 bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-600 dark:text-orange-300">
                            {order?.status || "CANCELLED"}
                          </span>
                          <span className="rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--admin-muted)]">
                            {order?.refundStatus || "APPEAL_REVIEW"}
                          </span>
                        </div>
                      ) : (
                        <span className="rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-text)]">
                          {c.matchStatus || "UNMATCHED"}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[var(--admin-muted)]">
                      {c.matchScore ?? 0}%
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-1.5">
                        {creditTab === "active" &&
                          c.matchedOrderId &&
                          c.matchStatus !== "AUTO_VERIFIED" &&
                          c.matchStatus !== "MANUAL_VERIFIED" && (
                            <button
                              type="button"
                              onClick={() => approveMatchedOrder(c, order)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--admin-accent)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--admin-accent-text)]"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Approve
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => deleteCreditEntry(c)}
                          title="Delete credit entry"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/10 px-2 py-1 text-[10.5px] font-bold text-red-500 hover:bg-red-500/20"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
