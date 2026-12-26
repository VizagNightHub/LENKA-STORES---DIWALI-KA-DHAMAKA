"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
} from "firebase/firestore";
import {
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { adminDb as db } from "@/lib/firebase";

export interface MailOrderLike {
  id: string;
  orderId?: string;
  customerName?: string;
  customerEmail?: string;
  email?: string;
  phone?: string;
  totalAmount?: number;
  amount?: number;
  refundAmount?: number;
  refundUtr?: string;
  refundStatus?: string;
  status?: string;
  trackingId?: string;
  expectedDeliveryDate?: string;
}

interface MailThreadDoc {
  id: string;
  threadId?: string;
  orderId?: string | null;
  customerEmail?: string;
  customerName?: string;
  subject?: string;
  lastEvent?: string;
  lastMessage?: string;
  lastSender?: "ADMIN" | "CUSTOMER" | string;
  lastAt?: unknown;
  updatedAt?: unknown;
  createdAt?: unknown;
  unread?: boolean;
}

interface MailMessageDoc {
  id: string;
  direction?: "INBOUND" | "OUTBOUND" | string;
  event?: string;
  sender?: string;
  senderName?: string;
  to?: string;
  subject?: string;
  body?: string;
  createdAt?: unknown;
}

type FilterTab = "ALL" | "UNREAD" | "SENT" | "RTO" | "ORDERS";
type TemplateEvent =
  | "CONFIRMED"
  | "READY_TO_DISPATCH"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "APPEAL_UNDER_PROCESS"
  | "REFUND_PENDING"
  | "REFUNDED"
  | "CUSTOM_REPLY";

const TEMPLATE_LABELS: Record<TemplateEvent, string> = {
  CONFIRMED: "Order Confirmed",
  READY_TO_DISPATCH: "Ready to Dispatch",
  IN_TRANSIT: "On the Way + Delivery Reminder",
  DELIVERED: "Order Delivered",
  APPEAL_UNDER_PROCESS: "RTO Appeal Under Process",
  REFUND_PENDING: "Appeal Approved (3 Working Days)",
  REFUNDED: "Refund Processed (With UTR)",
  CUSTOM_REPLY: "Custom Email",
};

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const t = new Date(val).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val === "object" && val !== null) {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === "function") return obj.toMillis();
    if (typeof obj.seconds === "number") return obj.seconds * 1000;
  }
  return 0;
}

function formatTime(val?: unknown): string {
  const ms = toMs(val);
  if (!ms) return "-";
  return new Date(ms).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getOrderEmail(o: MailOrderLike): string {
  return String(o.customerEmail || o.email || "").trim().toLowerCase();
}

function getOrderAmount(o: MailOrderLike): number {
  return Number(o.totalAmount ?? o.amount ?? 0) || 0;
}

function isSentThread(t: MailThreadDoc): boolean {
  if (String(t.lastSender || "").toUpperCase() === "ADMIN") return true;
  const ev = String(t.lastEvent || "").toUpperCase();
  return Boolean(ev && ev !== "CUSTOMER_REPLY" && ev !== "INBOUND");
}

export function MailCenter({ orders = [] }: { orders?: MailOrderLike[] }) {
  const [threads, setThreads] = useState<MailThreadDoc[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MailMessageDoc[]>([]);
  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);
  const [listenerError, setListenerError] = useState<string | null>(null);

  // Compose modal state
  const [showCompose, setShowCompose] = useState(false);
  const [composeTo, setComposeTo] = useState("");
  const [composeName, setComposeName] = useState("");
  const [composeOrderId, setComposeOrderId] = useState("");
  const [composeEvent, setComposeEvent] = useState<TemplateEvent>("CUSTOM_REPLY");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");

  // RTO Bulk Preview & Confirm modal state
  const [showRtoBatch, setShowRtoBatch] = useState(false);
  const [batchSending, setBatchSending] = useState(false);
  const [batchResult, setBatchResult] = useState<{
    sent: number;
    failed: number;
  } | null>(null);

  useEffect(() => {
    const q = query(collection(db, "mail_threads"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setListenerError(null);
        const list: MailThreadDoc[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MailThreadDoc, "id">),
          }))
          .sort(
            (a, b) =>
              toMs(b.lastAt ?? b.updatedAt ?? b.createdAt) -
              toMs(a.lastAt ?? a.updatedAt ?? a.createdAt)
          );
        setThreads(list);
      },
      (err) => {
        console.error("mail_threads listener error:", err);
        setListenerError(
          err?.message || "Permission denied reading mail_threads from Firestore."
        );
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    const q = query(collection(db, "mail_threads", selectedId, "messages"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MailMessageDoc, "id">),
          }))
          .sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt));
        setMessages(list);
      },
      (err) => {
        console.error("mail messages listener error:", err);
        showMsg(
          err?.message || "Failed to load thread messages.",
          "error"
        );
      }
    );
    return () => unsub();
  }, [selectedId]);

  const unreadCount = useMemo(
    () => threads.filter((t) => t.unread).length,
    [threads]
  );

  const sentCount = useMemo(
    () => threads.filter((t) => isSentThread(t)).length,
    [threads]
  );

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      if (filter === "UNREAD") return !!t.unread;
      if (filter === "SENT") return isSentThread(t);
      if (filter === "RTO") {
        const hay = `${t.lastEvent || ""} ${t.subject || ""}`.toUpperCase();
        return (
          hay.includes("RTO") ||
          hay.includes("APPEAL") ||
          hay.includes("REFUND")
        );
      }
      if (filter === "ORDERS") {
        const hay = `${t.lastEvent || ""} ${t.subject || ""}`.toUpperCase();
        return (
          hay.includes("CONFIRMED") ||
          hay.includes("DISPATCH") ||
          hay.includes("TRANSIT") ||
          hay.includes("DELIVERED") ||
          hay.includes("ORDER")
        );
      }
      return true;
    });
  }, [threads, filter]);

  const selectedThread = useMemo(
    () => threads.find((t) => t.id === selectedId) || null,
    [threads, selectedId]
  );

  // Build RTO Batch Summary for Preview -> Boss Confirmation
  const rtoBatch = useMemo(() => {
    const groups = {
      APPEAL_UNDER_PROCESS: [] as MailOrderLike[],
      REFUND_PENDING: [] as MailOrderLike[],
      REFUNDED: [] as MailOrderLike[],
    };
    const missingEmail: MailOrderLike[] = [];

    for (const o of orders) {
      const rs = String(o.refundStatus || "").toUpperCase();
      const st = String(o.status || "").toUpperCase();
      const isRtoOrCancel =
        st.includes("RTO") ||
        st.includes("CANCEL") ||
        rs.includes("APPEAL") ||
        rs.includes("REFUND");
      if (!isRtoOrCancel) continue;

      let bucket: keyof typeof groups | null = null;
      if (rs === "APPEAL_UNDER_PROCESS" || rs === "APPEAL_REVIEW") {
        bucket = "APPEAL_UNDER_PROCESS";
      } else if (rs === "REFUND_PENDING") {
        bucket = "REFUND_PENDING";
      } else if (rs === "REFUNDED") {
        bucket = "REFUNDED";
      }

      if (!bucket) continue;
      if (!getOrderEmail(o)) {
        missingEmail.push(o);
      } else {
        groups[bucket].push(o);
      }
    }

    const totalSendable =
      groups.APPEAL_UNDER_PROCESS.length +
      groups.REFUND_PENDING.length +
      groups.REFUNDED.length;

    return { groups, missingEmail, totalSendable };
  }, [orders]);

  function showMsg(text: string, type: "success" | "error" = "success") {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4500);
  }

  async function handleSelectThread(t: MailThreadDoc) {
    setSelectedId(t.id);
    if (t.unread) {
      try {
        await updateDoc(doc(db, "mail_threads", t.id), { unread: false });
      } catch (_) {}
    }
  }

  async function handleDeleteThread(t: MailThreadDoc) {
    const label = t.orderId
      ? `${t.subject || "Thread"} (${t.orderId})`
      : t.subject || t.customerEmail || "this email thread";
    const ok = window.confirm(
      `Delete "${label}" and all messages inside it from Mail Center?\n\n(Note: This only removes it from the Admin Panel, not your Gmail account.)`
    );
    if (!ok) return;

    setDeletingId(t.id);
    try {
      const msgSnap = await getDocs(
        collection(db, "mail_threads", t.id, "messages")
      );
      await Promise.all(msgSnap.docs.map((m) => deleteDoc(m.ref)));
      await deleteDoc(doc(db, "mail_threads", t.id));
      if (selectedId === t.id) {
        setSelectedId(null);
      }
      showMsg("Email thread deleted from Mail Center.");
    } catch (err) {
      showMsg(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDeleteMessage(msgId: string) {
    if (!selectedId) return;
    const ok = window.confirm("Delete this single message from Mail Center?");
    if (!ok) return;
    try {
      await deleteDoc(doc(db, "mail_threads", selectedId, "messages", msgId));
      showMsg("Message deleted.");
    } catch (err) {
      showMsg(err instanceof Error ? err.message : "Delete failed", "error");
    }
  }

  async function handleSendReply() {
    if (!selectedThread || !selectedThread.customerEmail || !replyText.trim()) {
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/orders/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: "CUSTOM_REPLY",
          to: selectedThread.customerEmail,
          customerName: selectedThread.customerName || "Customer",
          orderId: selectedThread.orderId || undefined,
          customSubject: selectedThread.subject?.startsWith("Re:")
            ? selectedThread.subject
            : `Re: ${selectedThread.subject || "LENKA STORES Update"}`,
          customMessage: replyText.trim(),
          threadId: selectedThread.threadId || selectedThread.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showMsg(json.error || json.reason || "Failed to send reply", "error");
      } else {
        setReplyText("");
        showMsg(
          "Reply sent via lenkaventures26@gmail.com (arrives in ~5–15 seconds)."
        );
      }
    } catch (err) {
      showMsg(err instanceof Error ? err.message : "Network error", "error");
    } finally {
      setSending(false);
    }
  }

  async function handleComposeSend() {
    if (!composeTo.trim() || !composeTo.includes("@")) {
      showMsg("Enter a valid recipient email address.", "error");
      return;
    }
    if (composeEvent === "CUSTOM_REPLY" && !composeBody.trim()) {
      showMsg("Message body cannot be empty.", "error");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/orders/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: composeEvent,
          to: composeTo.trim(),
          customerName: composeName.trim() || "Customer",
          orderId: composeOrderId.trim() || undefined,
          customSubject: composeSubject.trim() || undefined,
          customMessage: composeBody.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showMsg(json.error || json.reason || "Send failed", "error");
      } else {
        setShowCompose(false);
        setComposeTo("");
        setComposeName("");
        setComposeOrderId("");
        setComposeSubject("");
        setComposeBody("");
        setFilter("SENT");
        showMsg(
          "Email sent via lenkaventures26@gmail.com (arrives in ~5–15 seconds)."
        );
      }
    } catch (err) {
      showMsg(err instanceof Error ? err.message : "Send error", "error");
    } finally {
      setSending(false);
    }
  }

  async function handleConfirmRtoBatchSend() {
    setBatchSending(true);
    setBatchResult(null);
    let sent = 0;
    let failed = 0;

    const tasks: Array<{ order: MailOrderLike; event: TemplateEvent }> = [
      ...rtoBatch.groups.APPEAL_UNDER_PROCESS.map((order) => ({
        order,
        event: "APPEAL_UNDER_PROCESS" as TemplateEvent,
      })),
      ...rtoBatch.groups.REFUND_PENDING.map((order) => ({
        order,
        event: "REFUND_PENDING" as TemplateEvent,
      })),
      ...rtoBatch.groups.REFUNDED.map((order) => ({
        order,
        event: "REFUNDED" as TemplateEvent,
      })),
    ];

    for (const item of tasks) {
      try {
        const res = await fetch("/api/orders/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: item.event,
            to: getOrderEmail(item.order),
            customerName: item.order.customerName || "Customer",
            orderId: item.order.orderId || item.order.id,
            amount: getOrderAmount(item.order),
            refundAmount: item.order.refundAmount ?? getOrderAmount(item.order),
            refundUtr: item.order.refundUtr || undefined,
          }),
        });
        const json = await res.json();
        if (res.ok && json.ok) sent++;
        else failed++;
      } catch {
        failed++;
      }
    }

    setBatchResult({ sent, failed });
    setBatchSending(false);
    showMsg(
      `RTO batch done: ${sent} sent, ${failed} failed.`,
      failed > 0 && sent === 0 ? "error" : "success"
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
        style={{
          background: "var(--admin-surface)",
          borderColor: "var(--admin-border)",
        }}
      >
        <div>
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5" style={{ color: "#FF8C1A" }} />
            <h2
              className="text-lg font-bold"
              style={{ color: "var(--admin-text)" }}
            >
              Mail Center
            </h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-red-500 text-white">
                {unreadCount} New
              </span>
            )}
          </div>
          <p
            className="text-xs mt-0.5"
            style={{ color: "var(--admin-muted)" }}
          >
            Two-way sync with <strong>lenkaventures26@gmail.com</strong> — replies
            appear live here &amp; GANI can explain them. Delivery ETA: ~5–15 seconds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setBatchResult(null);
              setShowRtoBatch(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
            style={{
              background: "rgba(255,140,26,0.12)",
              borderColor: "rgba(255,140,26,0.4)",
              color: "#FF8C1A",
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Prepare RTO Batch Mail ({rtoBatch.totalSendable})
          </button>
          <button
            onClick={() => setShowCompose(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: "#472847" }}
          >
            <Plus className="w-3.5 h-3.5" />
            Compose Mail
          </button>
        </div>
      </div>

      {/* Visible Firestore Read Error Banner */}
      {listenerError && (
        <div className="rounded-xl px-4 py-3 text-xs font-semibold border border-rose-500/40 bg-rose-500/10 text-rose-400 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Mail Sync Error:</strong> {listenerError}
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold border flex items-center gap-2 ${
            toast.type === "error"
              ? "border-rose-500/40 bg-rose-500/10 text-rose-400"
              : "border-emerald-500/35 bg-emerald-500/10 text-emerald-400"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          {toast.text}
        </div>
      )}

      {/* Main 2-Pane Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Thread List */}
        <div
          className="lg:col-span-5 rounded-2xl border overflow-hidden flex flex-col max-h-[640px]"
          style={{
            background: "var(--admin-surface)",
            borderColor: "var(--admin-border)",
          }}
        >
          <div
            className="p-3 border-b flex flex-wrap gap-1.5"
            style={{ borderColor: "var(--admin-border)" }}
          >
            {(
              [
                ["ALL", `All (${threads.length})`],
                ["UNREAD", `Unread (${unreadCount})`],
                ["SENT", `Sent Mails (${sentCount})`],
                ["RTO", "RTO / Refund"],
                ["ORDERS", "Orders"],
              ] as [FilterTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border"
                style={{
                  background:
                    filter === key ? "#472847" : "var(--admin-surface-2)",
                  color: filter === key ? "#ffffff" : "var(--admin-text)",
                  borderColor:
                    filter === key ? "#472847" : "var(--admin-border)",
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className="overflow-y-auto flex-1 divide-y"
            style={{ borderColor: "var(--admin-border)" }}
          >
            {filteredThreads.length === 0 ? (
              <div
                className="p-8 text-center text-xs"
                style={{ color: "var(--admin-muted)" }}
              >
                <Inbox className="w-8 h-8 mx-auto mb-2 opacity-40" />
                No emails in this tab yet.
              </div>
            ) : (
              filteredThreads.map((t) => {
                const active = selectedId === t.id;
                return (
                  <div
                    key={t.id}
                    className="flex items-start justify-between gap-2 p-3.5 transition-colors"
                    style={{
                      background: active
                        ? "rgba(71,40,71,0.18)"
                        : t.unread
                        ? "rgba(239,68,68,0.06)"
                        : "transparent",
                    }}
                  >
                    <button
                      onClick={() => handleSelectThread(t)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {t.unread ? (
                            <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                          ) : (
                            <MailOpen
                              className="w-3.5 h-3.5 shrink-0 opacity-50"
                              style={{ color: "var(--admin-muted)" }}
                            />
                          )}
                          <span
                            className="text-xs font-bold truncate"
                            style={{ color: "var(--admin-text)" }}
                          >
                            {t.customerName || t.customerEmail || "Customer"}
                          </span>
                        </div>
                        <span
                          className="text-[10px] shrink-0"
                          style={{ color: "var(--admin-muted)" }}
                        >
                          {formatTime(t.lastAt ?? t.updatedAt ?? t.createdAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {t.orderId && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/15 text-purple-400">
                            {t.orderId}
                          </span>
                        )}
                        {t.lastSender === "CUSTOMER" && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-400">
                            Reply
                          </span>
                        )}
                        {t.lastSender === "ADMIN" && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400">
                            Sent
                          </span>
                        )}
                        <span
                          className="text-xs font-semibold truncate"
                          style={{ color: "var(--admin-text)" }}
                        >
                          {t.subject || "(No subject)"}
                        </span>
                      </div>

                      <p
                        className="text-[11px] truncate mt-1"
                        style={{ color: "var(--admin-muted)" }}
                      >
                        {t.lastMessage || ""}
                      </p>
                    </button>

                    <button
                      onClick={() => handleDeleteThread(t)}
                      disabled={deletingId === t.id}
                      title="Delete thread"
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {deletingId === t.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Conversation View */}
        <div
          className="lg:col-span-7 rounded-2xl border flex flex-col max-h-[640px]"
          style={{
            background: "var(--admin-surface)",
            borderColor: "var(--admin-border)",
          }}
        >
          {!selectedThread ? (
            <div
              className="flex-1 flex flex-col items-center justify-center p-10 text-center text-xs"
              style={{ color: "var(--admin-muted)" }}
            >
              <Mail className="w-10 h-10 mb-2 opacity-30" />
              Select any email thread to read full conversation &amp; reply directly
              from <strong>lenkaventures26@gmail.com</strong>.
            </div>
          ) : (
            <>
              <div
                className="p-4 border-b flex items-center justify-between gap-2"
                style={{ borderColor: "var(--admin-border)" }}
              >
                <div className="min-w-0">
                  <h3
                    className="text-sm font-bold truncate"
                    style={{ color: "var(--admin-text)" }}
                  >
                    {selectedThread.subject || "(No subject)"}
                  </h3>
                  <p
                    className="text-xs mt-0.5 truncate"
                    style={{ color: "var(--admin-muted)" }}
                  >
                    {selectedThread.customerName || "Customer"} •{" "}
                    {selectedThread.customerEmail}
                    {selectedThread.orderId
                      ? ` • Order ${selectedThread.orderId}`
                      : ""}
                  </p>
                </div>
                <button
                  onClick={() => handleDeleteThread(selectedThread)}
                  disabled={deletingId === selectedThread.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Thread
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((m) => {
                  const isInbound = m.direction === "INBOUND";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${
                        isInbound ? "justify-start" : "justify-end"
                      }`}
                    >
                      <div
                        className="group max-w-[85%] rounded-2xl px-3.5 py-2.5 border text-xs leading-relaxed whitespace-pre-wrap"
                        style={{
                          background: isInbound
                            ? "var(--admin-surface-2)"
                            : "rgba(71,40,71,0.22)",
                          borderColor: isInbound
                            ? "var(--admin-border)"
                            : "rgba(71,40,71,0.5)",
                          color: "var(--admin-text)",
                        }}
                      >
                        <div
                          className="flex items-center justify-between gap-3 text-[10px] font-semibold mb-1 opacity-75"
                          style={{ color: "var(--admin-muted)" }}
                        >
                          <span>
                            {isInbound
                              ? m.senderName || m.sender || "Customer"
                              : "Sent via lenkaventures26@gmail.com"}{" "}
                            • {formatTime(m.createdAt)}
                          </span>
                          <button
                            onClick={() => handleDeleteMessage(m.id)}
                            title="Delete message"
                            className="text-rose-400 opacity-60 hover:opacity-100 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        {m.body}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                className="p-3 border-t space-y-2"
                style={{ borderColor: "var(--admin-border)" }}
              >
                <textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  rows={3}
                  placeholder="Write reply — goes in the same Gmail thread from lenkaventures26@gmail.com (~5–15 sec delivery)..."
                  className="w-full rounded-xl border p-2.5 text-xs outline-none resize-none"
                  style={{
                    background: "var(--admin-surface-2)",
                    borderColor: "var(--admin-border)",
                    color: "var(--admin-text)",
                  }}
                />
                <div className="flex justify-end">
                  <button
                    onClick={handleSendReply}
                    disabled={sending || !replyText.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    style={{ background: "#472847" }}
                  >
                    {sending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Send Reply
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Compose Modal */}
      {showCompose && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div
            className="w-full max-w-lg rounded-2xl border p-5 space-y-3"
            style={{
              background: "var(--admin-surface)",
              borderColor: "var(--admin-border)",
            }}
          >
            <div className="flex items-center justify-between">
              <h3
                className="text-sm font-bold"
                style={{ color: "var(--admin-text)" }}
              >
                Compose Email (from lenkaventures26@gmail.com)
              </h3>
              <button
                onClick={() => setShowCompose(false)}
                className="p-1 cursor-pointer"
                style={{ color: "var(--admin-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="email"
                placeholder="Customer Email *"
                value={composeTo}
                onChange={(e) => setComposeTo(e.target.value)}
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  background: "var(--admin-surface-2)",
                  borderColor: "var(--admin-border)",
                  color: "var(--admin-text)",
                }}
              />
              <input
                type="text"
                placeholder="Customer Name"
                value={composeName}
                onChange={(e) => setComposeName(e.target.value)}
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  background: "var(--admin-surface-2)",
                  borderColor: "var(--admin-border)",
                  color: "var(--admin-text)",
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Order ID (e.g. LS-2026-123456)"
                value={composeOrderId}
                onChange={(e) => setComposeOrderId(e.target.value)}
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  background: "var(--admin-surface-2)",
                  borderColor: "var(--admin-border)",
                  color: "var(--admin-text)",
                }}
              />
              <select
                value={composeEvent}
                onChange={(e) =>
                  setComposeEvent(e.target.value as TemplateEvent)
                }
                className="rounded-xl border px-3 py-2 text-xs outline-none"
                style={{
                  background: "var(--admin-surface-2)",
                  borderColor: "var(--admin-border)",
                  color: "var(--admin-text)",
                }}
              >
                {(Object.keys(TEMPLATE_LABELS) as TemplateEvent[]).map((k) => (
                  <option key={k} value={k}>
                    {TEMPLATE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            {composeEvent === "CUSTOM_REPLY" && (
              <>
                <input
                  type="text"
                  placeholder="Subject"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    background: "var(--admin-surface-2)",
                    borderColor: "var(--admin-border)",
                    color: "var(--admin-text)",
                  }}
                />
                <textarea
                  rows={5}
                  placeholder="Write your email message..."
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  className="w-full rounded-xl border p-3 text-xs outline-none resize-none"
                  style={{
                    background: "var(--admin-surface-2)",
                    borderColor: "var(--admin-border)",
                    color: "var(--admin-text)",
                  }}
                />
              </>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setShowCompose(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                style={{
                  borderColor: "var(--admin-border)",
                  color: "var(--admin-text)",
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleComposeSend}
                disabled={sending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                style={{ background: "#472847" }}
              >
                {sending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Send Email
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RTO Bulk Preview & Boss Confirmation Modal */}
      {showRtoBatch && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div
            className="w-full max-w-xl rounded-2xl border p-5 space-y-4 max-h-[85vh] overflow-y-auto"
            style={{
              background: "var(--admin-surface)",
              borderColor: "var(--admin-border)",
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" style={{ color: "#FF8C1A" }} />
                <h3
                  className="text-sm font-bold"
                  style={{ color: "var(--admin-text)" }}
                >
                  RTO Batch Mail Preview — Boss Confirmation Required
                </h3>
              </div>
              <button
                onClick={() => setShowRtoBatch(false)}
                className="p-1 cursor-pointer"
                style={{ color: "var(--admin-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div
                className="rounded-xl border p-3"
                style={{
                  background: "var(--admin-surface-2)",
                  borderColor: "var(--admin-border)",
                }}
              >
                <div style={{ color: "var(--admin-muted)" }}>
                  Appeal Under Process
                </div>
                <div
                  className="text-lg font-bold mt-0.5"
                  style={{ color: "var(--admin-text)" }}
                >
                  {rtoBatch.groups.APPEAL_UNDER_PROCESS.length}
                </div>
              </div>
              <div
                className="rounded-xl border p-3"
                style={{
                  background: "var(--admin-surface-2)",
                  borderColor: "var(--admin-border)",
                }}
              >
                <div style={{ color: "var(--admin-muted)" }}>
                  Approved (3 Working Days)
                </div>
                <div className="text-lg font-bold mt-0.5 text-amber-400">
                  {rtoBatch.groups.REFUND_PENDING.length}
                </div>
              </div>
              <div
                className="rounded-xl border p-3"
                style={{
                  background: "var(--admin-surface-2)",
                  borderColor: "var(--admin-border)",
                }}
              >
                <div style={{ color: "var(--admin-muted)" }}>
                  Refunded (With UTR)
                </div>
                <div className="text-lg font-bold mt-0.5 text-emerald-400">
                  {rtoBatch.groups.REFUNDED.length}
                </div>
              </div>
            </div>

            {rtoBatch.missingEmail.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>{rtoBatch.missingEmail.length} RTO orders</strong> are
                  missing an email ID and will be skipped (inform by phone/call).
                </div>
              </div>
            )}

            <div
              className="text-xs rounded-xl border p-3 space-y-1.5"
              style={{
                background: "var(--admin-surface-2)",
                borderColor: "var(--admin-border)",
                color: "var(--admin-muted)",
              }}
            >
              <div>
                • <strong>Appeal Under Process:</strong> Confirms review and 3
                working days credit timeline upon approval.
              </div>
              <div>
                • <strong>Approved (REFUND_PENDING):</strong> Exact refund amount
                &amp; <strong>3 working days</strong> credit timeline.
              </div>
              <div>
                • <strong>Refunded:</strong> Transfer confirmed with exact amount,{" "}
                <strong>Refund UTR</strong> &amp; original UPI/bank details.
              </div>
            </div>

            {batchResult && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-400">
                Completed: {batchResult.sent} sent, {batchResult.failed} failed.
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowRtoBatch(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                style={{
                  borderColor: "var(--admin-border)",
                  color: "var(--admin-text)",
                }}
              >
                Close
              </button>
              <button
                onClick={handleConfirmRtoBatchSend}
                disabled={batchSending || rtoBatch.totalSendable === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                style={{ background: "#FF8C1A" }}
              >
                {batchSending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Confirm &amp; Send ({rtoBatch.totalSendable})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
