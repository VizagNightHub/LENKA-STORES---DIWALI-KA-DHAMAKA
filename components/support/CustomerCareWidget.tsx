"use client";

import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  Bot,
  Headphones,
  MessageCircle,
  Send,
  Star,
  UserCheck,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { auth, db } from "@/lib/firebase";

type IssueKey =
  | "PAYMENT"
  | "DELIVERY"
  | "REFUND"
  | "DAMAGED"
  | "BULK"
  | "OTHER";

interface ChatMessage {
  id: string;
  sender: "USER" | "BOT" | "ADMIN" | "NOTE";
  senderName?: string;
  text: string;
  createdAt?: unknown;
}

const ISSUE_OPTIONS: { key: IssueKey; label: string; botReply: string }[] = [
  {
    key: "PAYMENT",
    label: "Payment / UTR Help",
    botReply:
      "I can help with UPI payments! After paying via QR/UPI app, enter your 12-digit UTR & upload the screenshot. Orders stay PENDING_VERIFICATION until our team confirms bank credit. Already paid once? Please do NOT pay again—tap 'Talk to Team' below with your Order ID.",
  },
  {
    key: "DELIVERY",
    label: "Delivery & Tracking",
    botReply:
      "Fashion Wear, Electronics & New Launch ship Pan-India. Diwali Ka Dhamaka combos ship strictly within Andhra Pradesh & Telangana (18+). You can check live dispatch & tracking inside My Orders or Track Order. Need a live update? Tap 'Talk to Team'.",
  },
  {
    key: "REFUND",
    label: "Cancel / Refund",
    botReply:
      "You can request cancellation before delivery inside My Orders. Since orders are prepaid via UPI, approved refunds are sent back to your source UPI ID within 3–5 business days. Want our team to prioritize your refund? Tap 'Talk to Team'.",
  },
  {
    key: "DAMAGED",
    label: "Damaged / Wrong Item",
    botReply:
      "Please report any damaged or wrong item within 48 hours of delivery with a continuous, unedited unboxing video clearly showing the sealed shipping label. Tap 'Talk to Team' below so our desk can review your claim right away.",
  },
  {
    key: "BULK",
    label: "Bulk / Pre-Booking",
    botReply:
      "For apartment, family, corporate, or wholesale pre-bookings, share your city, state, and approximate quantity below and tap 'Talk to Team'—we'll respond with direct combo pricing.",
  },
  {
    key: "OTHER",
    label: "Other (Custom Message)",
    botReply:
      "No problem! Type your question or order details below and I'll send it directly to the LENKA STORES Support Team.",
  },
];

const SHOW_PATHS = ["/checkout", "/contact", "/about", "/track-order", "/account"];

export function CustomerCareWidget() {
  const pathname = usePathname() || "/";
  const isAdminRoute = pathname.startsWith("/lenka-ops-d27");
  const isTargetPage = useMemo(
    () => SHOW_PATHS.some((p) => pathname.startsWith(p)),
    [pathname]
  );

  const [open, setOpen] = useState(false);
  const [chatId, setChatId] = useState<string | null>(null);
  const [chatStatus, setChatStatus] = useState<string>("BOT");
  const [issueKey, setIssueKey] = useState<IssueKey | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [rating, setRating] = useState<number>(0);

  const [userUid, setUserUid] = useState<string | null>(null);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userPhone, setUserPhone] = useState("");
  const [userPhoto, setUserPhoto] = useState("");
  const [guestReady, setGuestReady] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("lenka_support_chat_id");
      if (saved) setChatId(saved);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!u) return;
      setUserUid(u.uid);
      setUserEmail(u.email || "");
      setUserName(u.displayName || "");
      setUserPhoto(u.photoURL || "");
      try {
        const snap = await getDoc(doc(db, "customers", u.uid));
        if (snap.exists()) {
          const d = snap.data();
          if (d.name) setUserName(d.name);
          if (d.phone) setUserPhone(d.phone);
          if (d.email) setUserEmail(d.email);
          if (d.photo) setUserPhoto(d.photo);
          setGuestReady(true);
        }
      } catch {
        // Ignore profile lookup errors
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!chatId || isAdminRoute) return;
    const unsubDoc = onSnapshot(doc(db, "support_chats", chatId), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setChatStatus(String(d.status || "OPEN"));
        if (d.issueType) setIssueKey(d.issueType as IssueKey);
        if (typeof d.rating === "number") setRating(d.rating);
      }
    });
    const unsubMsgs = onSnapshot(
      query(
        collection(db, "support_chats", chatId, "messages"),
        orderBy("createdAt", "asc")
      ),
      (snap) => {
        const visible = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatMessage, "id">),
          }))
          .filter((m) => m.sender !== "NOTE");
        setMessages(visible);
        setTimeout(
          () => bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
          80
        );
      }
    );
    return () => {
      unsubDoc();
      unsubMsgs();
    };
  }, [chatId, isAdminRoute]);

  if (isAdminRoute || !isTargetPage) return null;

  const ensureChatCreated = async (selectedIssue: IssueKey) => {
    if (chatId) return chatId;
    const newId = `SUP${Math.floor(100000 + Math.random() * 900000)}`;
    await setDoc(doc(db, "support_chats", newId), {
      ticketId: newId,
      status: "BOT",
      priority: selectedIssue === "PAYMENT" ? "HIGH" : "NORMAL",
      issueType: selectedIssue,
      customerUid: userUid || null,
      customerName: userName.trim() || "Guest Shopper",
      customerEmail: userEmail.trim() || null,
      customerPhone: userPhone.trim() || null,
      customerPhoto: userPhoto || null,
      pagePath: pathname,
      unreadForAdmin: false,
      ganiSummary: `User selected: ${selectedIssue}`,
      lastMessage: "Started support chat with GANI",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setChatId(newId);
    try {
      window.localStorage.setItem("lenka_support_chat_id", newId);
    } catch {
      // Ignore storage errors
    }
    return newId;
  };

  const handleSelectIssue = async (opt: (typeof ISSUE_OPTIONS)[number]) => {
    setIssueKey(opt.key);
    try {
      const id = await ensureChatCreated(opt.key);
      await updateDoc(doc(db, "support_chats", id), {
        issueType: opt.key,
        priority: opt.key === "PAYMENT" ? "HIGH" : "NORMAL",
        ganiSummary: `Topic: ${opt.label} (from ${pathname})`,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, "support_chats", id, "messages"), {
        sender: "USER",
        senderName: userName.trim() || "Customer",
        text: opt.label,
        createdAt: serverTimestamp(),
      });
      await addDoc(collection(db, "support_chats", id, "messages"), {
        sender: "BOT",
        senderName: "GANI Support",
        text: opt.botReply,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore write error gracefully
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    setDraft("");
    try {
      const id = await ensureChatCreated(issueKey || "OTHER");
      await addDoc(collection(db, "support_chats", id, "messages"), {
        sender: "USER",
        senderName: userName.trim() || "Customer",
        text: clean,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, "support_chats", id), {
        status: chatStatus === "RESOLVED" ? "OPEN" : "OPEN",
        unreadForAdmin: true,
        customerName: userName.trim() || "Guest Shopper",
        customerPhone: userPhone.trim() || null,
        customerEmail: userEmail.trim() || null,
        lastMessage: clean,
        ganiSummary: `${issueKey || "OTHER"} — ${clean.slice(0, 120)}`,
        updatedAt: serverTimestamp(),
      });
    } finally {
      setSending(false);
    }
  };

  const handleEscalateToTeam = async () => {
    if (!chatId) return;
    await updateDoc(doc(db, "support_chats", chatId), {
      status: "OPEN",
      unreadForAdmin: true,
      priority: issueKey === "PAYMENT" ? "HIGH" : "NORMAL",
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, "support_chats", chatId, "messages"), {
      sender: "BOT",
      senderName: "GANI Support",
      text: "Your chat has been raised to the LENKA STORES Support Team. A team member will reply right here shortly!",
      createdAt: serverTimestamp(),
    });
  };

  const handleRate = async (stars: number) => {
    if (!chatId) return;
    setRating(stars);
    await updateDoc(doc(db, "support_chats", chatId), {
      rating: stars,
      updatedAt: serverTimestamp(),
    });
  };

  const handleNewChat = () => {
    setChatId(null);
    setMessages([]);
    setIssueKey(null);
    setChatStatus("BOT");
    setRating(0);
    try {
      window.localStorage.removeItem("lenka_support_chat_id");
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-20 right-4 z-40 inline-flex cursor-pointer items-center gap-2 rounded-full border border-amber-400/40 bg-[#2B0B3D] px-4 py-3 text-xs font-bold text-[#F8F6FA] shadow-[0_10px_30px_rgba(0,0,0,0.45)] transition hover:scale-105 hover:bg-[#3B1254] sm:bottom-6 sm:right-6"
        >
          <Headphones className="h-4 w-4 text-amber-300" />
          <span>Help &amp; Live Chat</span>
        </button>
      )}

      {open && (
        <div className="fixed bottom-4 right-4 z-50 flex h-[540px] w-[calc(100vw-32px)] max-w-[380px] flex-col overflow-hidden rounded-3xl border-2 border-[#472847] bg-[#101316] text-[#F8F6FA] shadow-[0_20px_60px_rgba(0,0,0,0.65)] sm:bottom-6 sm:right-6">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#472847] bg-gradient-to-r from-[#2B0B3D] to-[#2E1A2E] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-400/40 bg-[#101316]">
                <Bot className="h-4 w-4 text-amber-300" />
              </div>
              <div className="leading-tight">
                <p className="text-xs font-bold text-[#F8F6FA]">
                  LENKA Care • GANI Support
                </p>
                <p className="text-[10px] text-emerald-300">
                  ● {chatStatus === "OPEN" ? "Connected to Team" : "Instant AI Help"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {chatId && (
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="rounded-lg px-2 py-1 text-[10px] font-semibold text-[#C4B8CC] hover:bg-white/10 hover:text-white"
                >
                  New
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-[#C4B8CC] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Guest Identity Mini Form (only if not signed in and no chat yet) */}
          {!userUid && !guestReady && !chatId && (
            <div className="border-b border-[#472847] bg-[#2E1A2E]/60 p-3 text-xs">
              <p className="mb-2 font-semibold text-[#F8F6FA]">
                Quick intro so our team can assist you:
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Your Name"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  className="rounded-lg border border-[#472847] bg-[#101316] px-2.5 py-1.5 text-xs text-[#F8F6FA] outline-none"
                />
                <input
                  placeholder="Phone (10 digits)"
                  maxLength={10}
                  value={userPhone}
                  onChange={(e) => setUserPhone(e.target.value.replace(/\D/g, ""))}
                  className="rounded-lg border border-[#472847] bg-[#101316] px-2.5 py-1.5 text-xs text-[#F8F6FA] outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setGuestReady(true)}
                className="mt-2 w-full rounded-lg bg-[#2B0B3D] py-1.5 text-[11px] font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
              >
                Continue to Chat
              </button>
            </div>
          )}

          {/* Messages Body */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            <div className="rounded-2xl border border-[#472847] bg-[#2E1A2E] p-3 text-[#C4B8CC]">
              <p className="font-bold text-[#F8F6FA]">
                Hi {userName || "there"}! How can we help today?
              </p>
              <p className="mt-1 text-[11px]">
                Pick a topic below for instant help from GANI, or escalate directly to our support team.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {ISSUE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSelectIssue(opt)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition ${
                      issueKey === opt.key
                        ? "border-amber-400 bg-amber-400/15 text-amber-200"
                        : "border-[#472847] bg-[#101316] text-[#F8F6FA] hover:border-[#C4B8CC]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === "USER" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.sender === "USER"
                      ? "bg-[#3B1254] text-[#F8F6FA]"
                      : m.sender === "ADMIN"
                        ? "border border-emerald-500/40 bg-emerald-500/15 text-[#F8F6FA]"
                        : "border border-[#472847] bg-[#2E1A2E] text-[#C4B8CC]"
                  }`}
                >
                  <p className="mb-0.5 text-[9.5px] font-bold uppercase tracking-wider opacity-75">
                    {m.sender === "USER"
                      ? "You"
                      : m.sender === "ADMIN"
                        ? m.senderName || "LENKA Team"
                        : "GANI Support"}
                  </p>
                  <p>{m.text}</p>
                </div>
              </div>
            ))}

            {chatId && chatStatus === "BOT" && (
              <button
                type="button"
                onClick={handleEscalateToTeam}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 py-2 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Talk to Live Support Team
              </button>
            )}

            {chatStatus === "RESOLVED" && (
              <div className="rounded-2xl border border-[#472847] bg-[#2E1A2E] p-3 text-center">
                <p className="text-[11px] font-bold text-emerald-300">
                  Ticket Resolved! Rate our support:
                </p>
                <div className="mt-2 flex justify-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleRate(s)}
                      className="cursor-pointer p-1"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          s <= rating
                            ? "fill-amber-400 text-amber-400"
                            : "text-[#C4B8CC]/40"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSendMessage}
            className="flex items-center gap-2 border-t border-[#472847] bg-[#2E1A2E]/70 p-3"
          >
            <input
              type="text"
              placeholder="Type your message or Order ID..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="flex-1 rounded-xl border border-[#472847] bg-[#101316] px-3 py-2 text-xs text-[#F8F6FA] placeholder-[#C4B8CC]/50 outline-none focus:border-amber-400/60"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-amber-400 text-[#101316] disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>

          <a
            href="https://wa.me/918977627028"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-1.5 border-t border-[#472847] bg-[#101316] py-1.5 text-[10px] font-semibold text-emerald-300 hover:underline"
          >
            <MessageCircle className="h-3 w-3" />
            Urgent? Message +91 89776 27028 on WhatsApp
          </a>
        </div>
      )}
    </>
  );
}
