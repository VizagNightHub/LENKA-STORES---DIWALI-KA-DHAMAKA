"use client";

import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import {
  CheckCircle2,
  Lock,
  MessageCircle,
  Send,
  Star,
  User,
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
  customerUid?: string | null;
  customerName?: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  customerPhoto?: string | null;
  pagePath?: string;
  unreadForAdmin?: boolean;
  ganiSummary?: string;
  lastMessage?: string;
  rating?: number;
  updatedAt?: unknown;
}

interface SupportMsg {
  id: string;
  sender: "USER" | "BOT" | "ADMIN" | "NOTE";
  senderName?: string;
  text: string;
  createdAt?: unknown;
}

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
    }).catch(() => undefined);
    return () => unsub();
  }, [selectedId]);

  const filteredTickets = useMemo(() => {
    if (filter === "ALL") return tickets;
    return tickets.filter((t) => (t.status || "OPEN") === filter);
  }, [tickets, filter]);

  const activeTicket = useMemo(
    () => tickets.find((t) => t.id === selectedId) || null,
    [tickets, selectedId]
  );

  const customerOrders = useMemo(() => {
    if (!activeTicket) return [];
    return orders
      .filter((o) => {
        const ord = o as OrderRecord & { customerUid?: string };
        const uidMatch =
          activeTicket.customerUid && ord.customerUid === activeTicket.customerUid;
        const phoneMatch =
          activeTicket.customerPhone &&
          o.phone &&
          o.phone.replace(/\D/g, "") === activeTicket.customerPhone.replace(/\D/g, "");
        return Boolean(uidMatch || phoneMatch);
      })
      .slice(0, 6);
  }, [activeTicket, orders]);

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim() || sending) return;
    setSending(true);
    const text = draft.trim();
    setDraft("");
    try {
      await addDoc(collection(db, "support_chats", selectedId, "messages"), {
        sender: noteMode ? "NOTE" : "ADMIN",
        senderName: adminEmail ? adminEmail.split("@")[0] : "LENKA Team",
        text,
        createdAt: serverTimestamp(),
      });
      if (!noteMode) {
        await updateDoc(doc(db, "support_chats", selectedId), {
          status: "OPEN",
          lastMessage: text,
          unreadForAdmin: false,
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
      updatedAt: serverTimestamp(),
    });
  };

  return (
    <div className="grid min-h-[640px] gap-4 lg:grid-cols-12">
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
              No support chats yet. Chats from Checkout, Contact &amp; About appear here live!
            </p>
          ) : (
            filteredTickets.map((t) => {
              const isSelected = t.id === selectedId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`flex w-full cursor-pointer items-start gap-2.5 p-3 text-left transition ${
                    isSelected
                      ? "bg-[var(--admin-surface-2)]"
                      : "hover:bg-[var(--admin-surface-2)]/60"
                  }`}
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
                      {t.unreadForAdmin && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--admin-muted)]">
                      {t.lastMessage || "No messages"}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <span className="rounded bg-[var(--admin-surface)] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--admin-muted)] border border-[var(--admin-border)]">
                        {t.ticketId || t.id}
                      </span>
                      <span className="rounded border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--admin-warning-text)]">
                        {t.issueType || "OTHER"}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* CENTER: Live Conversation Thread */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] lg:col-span-6">
        {!activeTicket ? (
          <div className="flex flex-1 items-center justify-center p-8 text-xs text-[var(--admin-muted)]">
            Select a customer chat from the left queue.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-border)] px-4 py-3">
              <div>
                <p className="text-sm font-bold text-[var(--admin-text)]">
                  {activeTicket.customerName || "Guest Shopper"}
                </p>
                <p className="text-[11px] text-[var(--admin-muted)]">
                  {activeTicket.ticketId || activeTicket.id} • {activeTicket.status} •{" "}
                  {activeTicket.pagePath || "/"}
                </p>
              </div>
              <button
                type="button"
                onClick={markResolved}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-3 py-1.5 text-xs font-bold text-[var(--admin-success-text)]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mark Resolved
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto bg-[var(--admin-surface-2)]/40 p-4 text-xs">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${
                    m.sender === "ADMIN" || m.sender === "NOTE"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                      m.sender === "NOTE"
                        ? "border border-amber-400/50 bg-amber-500/15 text-[var(--admin-text)]"
                        : m.sender === "ADMIN"
                          ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                          : "border border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-text)]"
                    }`}
                  >
                    <p className="mb-0.5 flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider opacity-75">
                      {m.sender === "NOTE" && <Lock className="h-2.5 w-2.5" />}
                      {m.sender === "NOTE"
                        ? "Internal Team Note (Hidden)"
                        : m.sender === "ADMIN"
                          ? m.senderName || "Team"
                          : m.sender === "BOT"
                            ? "GANI Bot"
                            : "Customer"}
                    </p>
                    <p>{m.text}</p>
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Canned Quick Replies */}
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

            {/* Composer */}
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

      {/* RIGHT: Customer CRM Context Panel */}
      <div className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 lg:col-span-3">
        {!activeTicket ? (
          <p className="text-xs text-[var(--admin-muted)]">
            Customer profile &amp; order history will load here.
          </p>
        ) : (
          <>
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
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[var(--admin-text)]">
                  {activeTicket.customerName || "Guest Shopper"}
                </p>
                <p className="truncate text-[11px] text-[var(--admin-muted)]">
                  {activeTicket.customerEmail || "No email"}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--admin-muted)]">Phone</span>
                <span className="font-mono font-semibold text-[var(--admin-text)]">
                  {activeTicket.customerPhone || "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--admin-muted)]">Priority</span>
                <span className="font-bold text-[var(--admin-warning-text)]">
                  {activeTicket.priority || "NORMAL"}
                </span>
              </div>
              {typeof activeTicket.rating === "number" && activeTicket.rating > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-[var(--admin-muted)]">Rating</span>
                  <span className="inline-flex items-center gap-1 font-bold text-amber-400">
                    <Star className="h-3.5 w-3.5 fill-amber-400" />
                    {activeTicket.rating}/5
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3 text-[11px]">
              <p className="font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                GANI Issue Summary
              </p>
              <p className="mt-1 text-[var(--admin-text)]">
                {activeTicket.ganiSummary || "Customer opened live chat."}
              </p>
            </div>

            {activeTicket.customerPhone && (
              <a
                href={`https://wa.me/91${activeTicket.customerPhone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] py-2 text-xs font-bold text-[var(--admin-success-text)]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Open in WhatsApp
              </a>
            )}

            <div className="border-t border-[var(--admin-border)] pt-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                Customer Orders ({customerOrders.length})
              </p>
              <div className="space-y-2">
                {customerOrders.length === 0 ? (
                  <p className="text-[11px] text-[var(--admin-muted)]">
                    No linked orders found yet.
                  </p>
                ) : (
                  customerOrders.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-2.5 text-[11px]"
                    >
                      <div className="flex justify-between font-mono font-bold text-[var(--admin-text)]">
                        <span>{o.orderId || o.id}</span>
                        <span>₹{Number(o.totalAmount || 0).toLocaleString("en-IN")}</span>
                      </div>
                      <p className="mt-0.5 text-[var(--admin-muted)]">
                        {o.status || "PENDING"} {o.utr ? `• UTR ••${o.utr.slice(-4)}` : ""}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
