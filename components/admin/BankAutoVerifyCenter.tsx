"use client";

import {
  collection,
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
  Save,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/firebase";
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

const SITE_WEBHOOK_URL =
  "https://lenka-stores-diwali-ka-dhamaka.vercel.app/api/payments/bank-webhook";

export function BankAutoVerifyCenter({ orders }: { orders: OrderRecord[] }) {
  const [accountHolder, setAccountHolder] = useState("Lenka Ventures");
  const [bankName, setBankName] = useState("Axis Bank");
  const [accountLast4, setAccountLast4] = useState("");
  const [alertEmail, setAlertEmail] = useState("");
  const [bankAlertSender, setBankAlertSender] = useState("alerts@axisbank.com");
  const [upiId, setUpiId] = useState("8977627028@sbi");
  const [orderPrefix, setOrderPrefix] = useState("LS");
  const [autoConfirmEnabled, setAutoConfirmEnabled] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);
  const [credits, setCredits] = useState<BankCreditDoc[]>([]);

  useEffect(() => {
    const unsubCfg = onSnapshot(doc(db, "settings", "bank_verify"), (snap) => {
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
    });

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

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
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
      setSavedMsg("Bank & company email settings saved!");
    } catch {
      setSavedMsg("Failed to save settings. Please retry.");
    } finally {
      setSaving(false);
    }
  };

  const appsScriptCode = useMemo(() => {
    return `// Paste this inside Google Apps Script of: ${alertEmail || "YOUR_LENKA_VENTURES_GMAIL"}
// Add a Time-driven Trigger -> Every 1 minute -> scanBankAlerts()
const WEBHOOK_URL = "${SITE_WEBHOOK_URL}";
const WEBHOOK_SECRET = "PUT_SAME_BANK_WEBHOOK_SECRET_FROM_VERCEL";
const BANK_SENDER = "${bankAlertSender || "alerts@axisbank.com"}";

function scanBankAlerts() {
  const query = 'from:' + BANK_SENDER + ' is:unread newer_than:2d';
  const threads = GmailApp.search(query, 0, 20);
  threads.forEach(function (thread) {
    thread.getMessages().forEach(function (msg) {
      if (!msg.isUnread()) return;
      const body = msg.getPlainBody() || "";
      const amtMatch = body.match(/(?:INR|Rs\\.?|₹)\\s*([0-9,]+(?:\\.\\d{1,2})?)/i);
      const utrMatch = body.match(/(?:UTR|Ref(?:erence)?\\s*(?:No\\.?|ID)?)[^0-9]{0,12}(\\d{12})/i) || body.match(/\\b(\\d{12})\\b/);
      if (!amtMatch || !utrMatch) return;

      const amount = Number(amtMatch[1].replace(/,/g, ""));
      const utr = utrMatch[1];
      const payload = {
        utr: utr,
        amount: amount,
        bankName: "${bankName || "Axis Bank"}",
        note: body.slice(0, 300),
        rawSnippet: body.slice(0, 200),
        receivedAt: msg.getDate().toISOString()
      };

      const res = UrlFetchApp.fetch(WEBHOOK_URL, {
        method: "post",
        contentType: "application/json",
        headers: { "x-webhook-secret": WEBHOOK_SECRET },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });
      if (res.getResponseCode() === 200) msg.markRead();
    });
  });
}`;
  }, [alertEmail, bankAlertSender, bankName]);

  const copyScript = () => {
    navigator.clipboard.writeText(appsScriptCode);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  const approveMatchedOrder = async (credit: BankCreditDoc) => {
    if (!credit.matchedOrderId) return;
    await updateDoc(doc(db, "orders", credit.matchedOrderId), {
      status: "CONFIRMED",
      verificationStatus: "MANUAL_VERIFIED",
      verifiedBy: "ADMIN_PANEL",
    });
    await updateDoc(doc(db, "bank_credits", credit.id), {
      matchStatus: "MANUAL_VERIFIED",
    });
  };

  const exportCsv = () => {
    const header = [
      "UTR",
      "Last 6",
      "Amount",
      "Bank",
      "Order Ref",
      "Matched Order",
      "Status",
      "Score",
      "Received At",
    ];
    const rows = credits.map((c) => [
      c.utr || c.id,
      c.utrLast6 || "",
      c.amount ?? "",
      c.bankName || "",
      c.orderRef || "",
      c.matchedOrderId || "",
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
    a.download = `lenka-bank-credits-${new Date().toISOString().slice(0, 10)}.csv`;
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
                Bank Auto-Verify Setup (Ready for Axis Bank + Company Gmail)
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
              placeholder="e.g. 4821"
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
              placeholder="lenkaventures@gmail.com"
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
              placeholder="alerts@axisbank.com"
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
          <p className="text-xs font-semibold text-[var(--admin-success-text)]">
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
              Connect Company Gmail in 3 Minutes (Read-Only Script)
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
          <li>Add env var <code className="font-mono text-[var(--admin-text)]">BANK_WEBHOOK_SECRET</code> inside Vercel Project Settings.</li>
          <li>Open <strong>script.google.com</strong> inside your new company Gmail and paste the script below.</li>
          <li>Add a <strong>1-minute Time Trigger</strong> for <code className="font-mono text-[var(--admin-text)]">scanBankAlerts</code>. Done!</li>
        </ol>
        <pre className="max-h-56 overflow-auto rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3 font-mono text-[11px] text-[var(--admin-text)]">
          {appsScriptCode}
        </pre>
      </div>

      {/* Live Incoming Credits Ledger */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--admin-success-text)]" />
            <h4 className="text-sm font-bold text-[var(--admin-text)]">
              Incoming Bank Credits Ledger ({credits.length})
            </h4>
          </div>
          <button
            type="button"
            onClick={exportCsv}
            disabled={credits.length === 0}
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
                <th className="py-2 pr-3">Match Status</th>
                <th className="py-2 pr-3">Score</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-border)]">
              {credits.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-6 text-center text-xs text-[var(--admin-muted)]"
                  >
                    No bank alerts received yet. Once Axis Bank email alerts are connected, every credit appears here live!
                  </td>
                </tr>
              ) : (
                credits.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[var(--admin-text)]">
                      ••••••{c.utrLast6 || c.id.slice(-6)}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-[var(--admin-text)]">
                      ₹{Number(c.amount || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[var(--admin-muted)]">
                      {c.matchedOrderId || c.orderRef || "—"}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-0.5 text-[10px] font-bold text-[var(--admin-text)]">
                        {c.matchStatus || "UNMATCHED"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[var(--admin-muted)]">
                      {c.matchScore ?? 0}%
                    </td>
                    <td className="py-2.5">
                      {c.matchedOrderId &&
                      c.matchStatus !== "AUTO_VERIFIED" &&
                      c.matchStatus !== "MANUAL_VERIFIED" ? (
                        <button
                          type="button"
                          onClick={() => approveMatchedOrder(c)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--admin-accent)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--admin-accent-text)]"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Approve
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--admin-muted)]">—</span>
                      )}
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
