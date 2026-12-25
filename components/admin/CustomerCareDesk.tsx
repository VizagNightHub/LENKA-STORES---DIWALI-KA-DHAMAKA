"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  History,
  Lock,
  MapPin,
  Package,
  Send,
  Star,
  Trash2,
  Truck,
  User,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "@/lib/firebase";
import { OrderRecord } from "@/components/admin/OrdersManager";

interface SupportTicket {
  id: string;
  ticketId?: string;
  status?: "BOT" | "OPEN" | "RESOLVED" | string;
  priority?: "HIGH" | "NORMAL" | string;
  issueType?: string;
  lastTopic?: string;
  customerUid?: string | null;
  customerName?: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  customerPhoto?: string | null;
  pagePath?: string;
  sourcePage?: string;
  unreadForAdmin?: boolean;
  unreadAdmin?: boolean;
  needsHuman?: boolean;
  alertPending?: boolean;
  ganiSummary?: string;
  lastMessage?: string;
  rating?: number;
  updatedAt?: unknown;
}

interface SupportMsg {
  id: string;
  sender: string;
  senderName?: string;
  text: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  mediaName?: string | null;
  createdAt?: unknown;
}

type ExtendedOrder = OrderRecord & {
  customerUid?: string;
  email?: string;
  customerEmail?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  landmark?: string;
  items?: { name?: string; title?: string; qty?: number; quantity?: number }[];
  products?: { name?: string; title?: string; qty?: number }[];
  verificationStatus?: string;
  paymentStatus?: string;
  utrLast6?: string;
  deliveryPartner?: string;
  awbNumber?: string;
  trackingId?: string;
};

const CANNED_REPLIES = [
  {
    label: "UTR Check",
    text: "Hi! We are checking your 12-digit UTR with our bank statement right now. Please don't pay again—we'll confirm your order shortly!",
  },
  {
    label: "Unboxing Video",
    text: "Please share your Order ID and an unedited unboxing video clearly showing the shipping label so we can resolve your claim right away.",
  },
  {
    label: "Refund ETA",
    text: "Your refund request has been noted. Verified prepaid refunds are transferred back to your source UPI ID within 3–5 business days.",
  },
  {
    label: "Dispatched",
    text: "Your order has been packed & dispatched! You can check your latest tracking ID directly inside My Orders / Track Order.",
  },
];

function normalizeSender(sender: string): "USER" | "BOT" | "ADMIN" | "NOTE" {
  const s = (sender || "").toUpperCase();
  if (s === "NOTE") return "NOTE";
  if (s === "ADMIN" || s === "TEAM") return "ADMIN";
  if (s === "BOT" || s === "GANI") return "BOT";
  return "USER";
}

function normalizeStatus(status?: string): "OPEN" | "BOT" | "RESOLVED" {
  const s = (status || "OPEN").toUpperCase();
  if (s === "RESOLVED" || s === "CLOSED") return "RESOLVED";
  if (s === "BOT") return "BOT";
  return "OPEN";
}

function extractUidFromChatId(id: string): string | null {
  if (id.startsWith("user_")) return id.slice(5);
  return null;
}

function getOrderAddress(o: ExtendedOrder): string {
  const parts = [o.address, o.landmark, o.city, o.district, o.state, o.pincode]
    .map((p) => (p ? String(p).trim() : ""))
    .filter(Boolean);
  return parts.join(", ");
}

function getOrderFirstItem(o: ExtendedOrder): string {
  const list = o.items || o.products || [];
  if (!Array.isArray(list) || list.length === 0) return "Order items";
  const first = list[0];
  const name = first?.name || first?.title || "Item";
  return list.length > 1 ? `${name} (+${list.length - 1} more)` : name;
}

export function CustomerCareDesk({
  orders,
  adminEmail,
}: {
  orders: OrderRecord[];
  adminEmail?: string | null;
}) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMsg[]>([]);
  const [filter, setFilter] = useState<"ALL" | "OPEN" | "BOT" | "RESOLVED">("ALL");
  const [draft, setDraft] = useState("");
  const [noteMode, setNoteMode] = useState(false);
  const [sending, setSending] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, "support_chats"), orderBy("updatedAt", "desc")),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SupportTicket, "id">),
        }));
        setTickets(list);
        if (!selectedId && list.length > 0) setSelectedId(list[0].id);
      },
      () => setTickets([])
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    const unsub = onSnapshot(
      query(
        collection(db, "support_chats", selectedId, "messages"),
        orderBy("createdAt", "asc")
      ),
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportMsg, "id">),
          }))
        );
        setTimeout(
          () => bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
          60
        );
      }
    );
    updateDoc(doc(db, "support_chats", selectedId), {
      unreadForAdmin: false,
      unreadAdmin: false,
      alertPending: false,
    }).catch(() => undefined);
    return () => unsub();
  }, [selectedId]);

  const filteredTickets = useMemo(() => {
    if (filter === "ALL") return tickets;
    return tickets.filter((t) => normalizeStatus(t.status) === filter);
  }, [tickets, filter]);

  const activeTicket = useMemo(
    () => tickets.find((t) => t.id === selectedId) || null,
    [tickets, selectedId]
  );

  const customerOrders = useMemo(() => {
    if (!activeTicket) return [] as ExtendedOrder[];
    const targetUid =
      activeTicket.customerUid || extractUidFromChatId(activeTicket.id);
    const targetEmail = (activeTicket.customerEmail || "").trim().toLowerCase();
    const targetPhone = (activeTicket.customerPhone || "").replace(/\D/g, "");

    return (orders as ExtendedOrder[]).filter((o) => {
      const uidMatch = targetUid && o.customerUid === targetUid;
      const ordEmail = (o.email || o.customerEmail || "").trim().toLowerCase();
      const emailMatch = targetEmail && ordEmail && ordEmail === targetEmail;
      const ordPhone = (o.phone || "").replace(/\D/g, "");
      const phoneMatch =
        targetPhone && ordPhone && ordPhone.slice(-10) === targetPhone.slice(-10);
      return Boolean(uidMatch || emailMatch || phoneMatch);
    });
  }, [activeTicket, orders]);

  const activeOrders = useMemo(
    () =>
      customerOrders.filter((o) => {
        const st = (o.status || "PENDING_VERIFICATION").toUpperCase();
        return (
          st === "PENDING_VERIFICATION" ||
          st === "CONFIRMED" ||
          st === "DISPATCHED" ||
          st === "IN_TRANSIT"
        );
      }),
    [customerOrders]
  );

  const deliveredOrders = useMemo(
    () =>
      customerOrders.filter((o) => {
        const st = (o.status || "").toUpperCase();
        return st === "COMPLETED" || st === "DELIVERED";
      }),
    [customerOrders]
  );

  const refundOrCancelOrders = useMemo(
    () =>
      customerOrders.filter((o) => {
        const st = (o.status || "").toUpperCase();
        return (
          st.includes("REFUND") ||
          st.includes("CANCEL") ||
          st.includes("RETURN")
        );
      }),
    [customerOrders]
  );

  const customerTopicsHistory = useMemo(() => {
    if (!activeTicket) return [];
    const targetEmail = (activeTicket.customerEmail || "").trim().toLowerCase();
    const targetPhone = (activeTicket.customerPhone || "").replace(/\D/g, "");
    return tickets.filter((t) => {
      if (t.id === activeTicket.id) return true;
      const eMatch =
        targetEmail && (t.customerEmail || "").trim().toLowerCase() === targetEmail;
      const pMatch =
        targetPhone &&
        (t.customerPhone || "").replace(/\D/g, "") === targetPhone;
      return Boolean(eMatch || pMatch);
    });
  }, [activeTicket, tickets]);

  const lastOrder = customerOrders[0] || null;
  const lastDelivered = deliveredOrders[0] || null;
  const savedAddress = lastOrder ? getOrderAddress(lastOrder) : "";

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim() || sending) return;
    setSending(true);
    const text = draft.trim();
    setDraft("");
    try {
      await addDoc(collection(db, "support_chats", selectedId, "messages"), {
        sender: noteMode ? "NOTE" : "admin",
        senderName: adminEmail ? adminEmail.split("@")[0] : "LENKA Team",
        text,
        createdAt: serverTimestamp(),
      });
      if (!noteMode) {
        await updateDoc(doc(db, "support_chats", selectedId), {
          status: "OPEN",
          lastMessage: text,
          unreadForAdmin: false,
          unreadAdmin: false,
          alertPending: false,
          updatedAt: serverTimestamp(),
        });
      }
    } finally {
      setSending(false);
    }
  };

  const markResolved = async () => {
    if (!selectedId) return;
    await updateDoc(doc(db, "support_chats", selectedId), {
      status: "RESOLVED",
      unreadForAdmin: false,
      unreadAdmin: false,
      alertPending: false,
      needsHuman: false,
      updatedAt: serverTimestamp(),
    });
  };

  const deleteTicket = async (ticketId: string, label: string) => {
    if (
      !window.confirm(
        `Delete support chat "${label}" and all messages inside it permanently?`
      )
    ) {
      return;
    }
    try {
      const msgSnap = await getDocs(
        collection(db, "support_chats", ticketId, "messages")
      );
      await Promise.all(msgSnap.docs.map((m) => deleteDoc(m.ref)));
      await deleteDoc(doc(db, "support_chats", ticketId));
      if (selectedId === ticketId) {
        setSelectedId(null);
      }
    } catch {
      // Ignore error
    }
  };

  const deleteMessage = async (msgId: string) => {
    if (!selectedId) return;
    if (!window.confirm("Delete this message from chat?")) return;
    try {
      await deleteDoc(doc(db, "support_chats", selectedId, "messages", msgId));
    } catch {
      // Ignore error
    }
  };

  return (
    <>
      <div className="grid min-h-[660px] gap-4 lg:grid-cols-12">
        {/* LEFT: WhatsApp-style Ticket Queue */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] lg:col-span-3">
          <div className="border-b border-[var(--admin-border)] p-3">
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", "OPEN", "BOT", "RESOLVED"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                    filter === f
                      ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                      : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 divide-y divide-[var(--admin-border)] overflow-y-auto">
            {filteredTickets.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--admin-muted)]">
                No support chats yet. Chats from the Help Center appear here live!
              </p>
            ) : (
              filteredTickets.map((t) => {
                const isSelected = t.id === selectedId;
                const hasUnread = Boolean(
                  t.unreadForAdmin || t.unreadAdmin || t.alertPending
                );
                return (
                  <div
                    key={t.id}
                    className={`flex items-start gap-2 p-3 transition ${
                      isSelected
                        ? "bg-[var(--admin-surface-2)]"
                        : "hover:bg-[var(--admin-surface-2)]/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className="flex flex-1 min-w-0 cursor-pointer items-start gap-2.5 text-left"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)]">
                        {t.customerPhoto ? (
                          <img
                            src={t.customerPhoto}
                            alt={t.customerName || "User"}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-4 w-4 text-[var(--admin-muted)]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="truncate text-xs font-bold text-[var(--admin-text)]">
                            {t.customerName || "Guest Shopper"}
                          </p>
                          {hasUnread && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--admin-muted)]">
                          {t.lastMessage || "No messages"}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          {t.needsHuman && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-400 border border-rose-500/40">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              LIVE ALERT
                            </span>
                          )}
                          <span className="rounded border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--admin-warning-text)]">
                            {t.issueType || t.lastTopic || "GENERAL"}
                          </span>
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        deleteTicket(t.id, t.customerName || "Guest Shopper")
                      }
                      title="Delete chat"
                      className="shrink-0 cursor-pointer rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* CENTER: Live Conversation Thread */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] lg:col-span-5">
          {!activeTicket ? (
            <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--admin-muted)]">
              Select a customer chat from the left queue.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-border)] px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[var(--admin-text)]">
                    {activeTicket.customerName || "Guest Shopper"}
                  </p>
                  <p className="truncate text-[11px] text-[var(--admin-muted)]">
                    {normalizeStatus(activeTicket.status)} •{" "}
                    {activeTicket.sourcePage || activeTicket.pagePath || "/help"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={markResolved}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-3 py-1.5 text-xs font-bold text-[var(--admin-success-text)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Resolved
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      deleteTicket(
                        activeTicket.id,
                        activeTicket.customerName || "Guest Shopper"
                      )
                    }
                    title="Delete entire chat"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto bg-[var(--admin-surface-2)]/40 p-4 text-xs">
                {messages.map((m) => {
                  const role = normalizeSender(m.sender);
                  const isRight = role === "ADMIN" || role === "NOTE";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isRight ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                          role === "NOTE"
                            ? "border border-amber-400/50 bg-amber-500/15 text-[var(--admin-text)]"
                            : role === "ADMIN"
                              ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                              : role === "BOT"
                                ? "border border-purple-500/40 bg-purple-500/10 text-[var(--admin-text)]"
                                : "border border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-text)]"
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-3">
                          <p className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider opacity-75">
                            {role === "NOTE" && <Lock className="h-2.5 w-2.5" />}
                            {role === "NOTE"
                              ? "Internal Team Note (Hidden)"
                              : role === "ADMIN"
                                ? m.senderName || "LENKA Team"
                                : role === "BOT"
                                  ? "GANI Assistant"
                                  : activeTicket.customerName || "Customer"}
                          </p>
                          <button
                            type="button"
                            onClick={() => deleteMessage(m.id)}
                            title="Delete message"
                            className="cursor-pointer opacity-60 hover:opacity-100 text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>

                        {m.imageUrl && (
                          <button
                            type="button"
                            onClick={() => setZoomImage(m.imageUrl || null)}
                            className="mb-2 block overflow-hidden rounded-xl border border-[var(--admin-border)] bg-black/20 cursor-zoom-in"
                          >
                            <img
                              src={m.imageUrl}
                              alt={m.mediaName || "Customer upload"}
                              className="max-h-56 w-auto object-contain"
                            />
                          </button>
                        )}

                        {m.videoUrl && (
                          <video
                            src={m.videoUrl}
                            controls
                            className="mb-2 max-h-56 w-full rounded-xl border border-[var(--admin-border)] bg-black"
                          />
                        )}

                        <p className="whitespace-pre-line">{m.text}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <div className="flex flex-wrap gap-1.5 border-t border-[var(--admin-border)] px-3 py-2">
                {CANNED_REPLIES.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => setDraft(r.text)}
                    className="cursor-pointer rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[10px] font-semibold text-[var(--admin-text)] hover:opacity-80"
                  >
                    /{r.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={sendReply}
                className="flex flex-col gap-2 border-t border-[var(--admin-border)] p-3"
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNoteMode((n) => !n)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-bold ${
                      noteMode
                        ? "border-amber-400 bg-amber-500/20 text-amber-300"
                        : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]"
                    }`}
                  >
                    <Lock className="h-3 w-3" />
                    {noteMode ? "Private Note ON" : "Reply to User"}
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      noteMode
                        ? "Write internal team note (customer cannot see)..."
                        : "Type reply to customer..."
                    }
                    className="flex-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs text-[var(--admin-text)] outline-none focus:border-[var(--admin-accent)]"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sending}
                    className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-[var(--admin-accent)] px-4 text-xs font-bold text-[var(--admin-accent-text)] disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        {/* RIGHT: Upgraded Full Customer CRM Context Panel */}
        <div className="flex flex-col gap-3 overflow-y-auto rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 lg:col-span-4 max-h-[760px]">
          {!activeTicket ? (
            <p className="text-xs text-[var(--admin-muted)]">
              Customer profile, last activity &amp; order history will load here.
            </p>
          ) : (
            <>
              {/* Profile Header */}
              <div className="flex items-center gap-3 border-b border-[var(--admin-border)] pb-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)]">
                  {activeTicket.customerPhoto ? (
                    <img
                      src={activeTicket.customerPhoto}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-5 w-5 text-[var(--admin-muted)]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[var(--admin-text)]">
                    {activeTicket.customerName || "Guest Shopper"}
                  </p>
                  <p className="truncate text-[11px] text-[var(--admin-muted)]">
                    {activeTicket.customerEmail || "No email"}
                  </p>
                </div>
                {typeof activeTicket.rating === "number" && activeTicket.rating > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-400">
                    <Star className="h-3 w-3 fill-amber-400" />
                    {activeTicket.rating}/5
                  </span>
                )}
              </div>

              {/* Last Activity Snapshot */}
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3 space-y-2 text-[11px]">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                  <CreditCard className="h-3.5 w-3.5" />
                  Last Activity Snapshot
                </p>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--admin-muted)]">Last Payment</span>
                  <span className="font-semibold text-[var(--admin-text)] text-right">
                    {lastOrder
                      ? `₹${Number(lastOrder.totalAmount || 0).toLocaleString("en-IN")} (${lastOrder.verificationStatus || lastOrder.status || "PENDING"})`
                      : "No orders yet"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--admin-muted)]">Last Product</span>
                  <span className="truncate max-w-[160px] font-medium text-[var(--admin-text)]">
                    {lastOrder ? getOrderFirstItem(lastOrder) : "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--admin-muted)]">Last Delivered</span>
                  <span className="font-medium text-[var(--admin-success-text)]">
                    {lastDelivered
                      ? lastDelivered.orderId || lastDelivered.id
                      : "None yet"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--admin-muted)]">Refunds / Cancels</span>
                  <span className="font-semibold text-[var(--admin-warning-text)]">
                    {refundOrCancelOrders.length}
                  </span>
                </div>
              </div>

              {/* Delivery Details */}
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3 text-[11px] space-y-1">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                  <MapPin className="h-3.5 w-3.5" />
                  Saved Delivery Details
                </p>
                <p className="text-[var(--admin-text)]">
                  Phone:{" "}
                  <span className="font-mono font-semibold">
                    {activeTicket.customerPhone || lastOrder?.phone || "—"}
                  </span>
                </p>
                <p className="text-[var(--admin-muted)] leading-relaxed">
                  {savedAddress || "No saved delivery address linked yet."}
                </p>
              </div>

              {/* Active / In-Transit Orders */}
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                  <Truck className="h-3.5 w-3.5" />
                  Active / In-Transit Orders ({activeOrders.length})
                </p>
                {activeOrders.length === 0 ? (
                  <p className="text-[11px] text-[var(--admin-muted)]">
                    No active orders in progress.
                  </p>
                ) : (
                  activeOrders.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] p-2.5 text-[11px]"
                    >
                      <div className="flex justify-between font-mono font-bold text-[var(--admin-text)]">
                        <span>{o.orderId || o.id}</span>
                        <span>₹{Number(o.totalAmount || 0).toLocaleString("en-IN")}</span>
                      </div>
                      <p className="mt-0.5 text-[var(--admin-text)] truncate">
                        {getOrderFirstItem(o)}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[var(--admin-warning-text)] font-semibold">
                        {o.status || "PENDING"}{" "}
                        {o.utr
                          ? `• UTR ••${o.utr.slice(-6)}`
                          : o.utrLast6
                            ? `• UTR ••${o.utrLast6}`
                            : ""}
                        {o.awbNumber || o.trackingId
                          ? ` • AWB: ${o.awbNumber || o.trackingId}`
                          : ""}
                      </p>
                    </div>
                  ))
                )}
              </div>

              {/* Past Delivered Orders */}
              <div className="space-y-2 border-t border-[var(--admin-border)] pt-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                  <Package className="h-3.5 w-3.5" />
                  Delivered / Past Orders ({deliveredOrders.length})
                </p>
                {deliveredOrders.length === 0 ? (
                  <p className="text-[11px] text-[var(--admin-muted)]">
                    No delivered orders yet.
                  </p>
                ) : (
                  deliveredOrders.slice(0, 5).map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-2.5 text-[11px]"
                    >
                      <div className="flex justify-between font-mono font-bold text-[var(--admin-text)]">
                        <span>{o.orderId || o.id}</span>
                        <span>₹{Number(o.totalAmount || 0).toLocaleString("en-IN")}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[var(--admin-muted)]">
                        {getOrderFirstItem(o)} • {o.status}
                      </p>
                    </div>
                  ))
                )}
              </div>

              {/* Raised Topics History */}
              <div className="space-y-2 border-t border-[var(--admin-border)] pt-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                  <History className="h-3.5 w-3.5" />
                  Raised Topics History ({customerTopicsHistory.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {customerTopicsHistory.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className="cursor-pointer rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[10px] font-medium text-[var(--admin-text)] hover:border-[var(--admin-accent)]"
                    >
                      {t.issueType || t.lastTopic || "General"} (
                      {normalizeStatus(t.status)})
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Image Zoom Modal */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setZoomImage(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImage(null)}
            className="absolute right-5 top-5 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={zoomImage}
            alt="Zoomed customer upload"
            className="max-h-[90vh] max-w-[92vw] rounded-2xl border border-white/20 object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
