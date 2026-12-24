"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import {
  Image as ImageIcon,
  Maximize2,
  MessageSquare,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { auth, db } from "@/lib/firebase";

interface ChatMessage {
  id: string;
  sender: "user" | "gani" | "admin";
  text: string;
  imageUrl?: string | null;
  createdAt?: unknown;
}

const QUICK_OPTIONS = [
  {
    label: "Payment / UTR Help",
    userText: "I need help with my UPI payment or UTR verification.",
    ganiReply:
      "Share your **Order ID** (e.g. `LSAP482917`) and **12-digit UTR**, or upload your payment screenshot using the image button below. I'll help right away or alert our team!",
  },
  {
    label: "Delivery & Tracking",
    userText: "I want to check delivery & tracking for my order.",
    ganiReply:
      "Please send your **Order ID** or registered mobile number so we can check dispatch & AWB tracking status.",
  },
  {
    label: "Cancel / Refund",
    userText: "I need help with cancellation or refund.",
    ganiReply:
      "Refunds go back to your source UPI ID in **3–5 business days** after approval. Share your **Order ID** & reason here.",
  },
  {
    label: "Damaged / Wrong Item",
    userText: "I received a damaged or wrong item.",
    ganiReply:
      "Please upload a clear photo using the image icon below and share your **Order ID** (within 48 hours of delivery). I'll alert our team!",
  },
  {
    label: "Bulk / Pre-Booking",
    userText: "I want to ask about bulk festive pre-bookings.",
    ganiReply:
      "Great! Tell us your **City/Pincode** and **expected combo quantity**, and our team will reply right here.",
  },
  {
    label: "Other (Custom Message)",
    userText: "I have a question for LENKA STORES.",
    ganiReply:
      "Type your question below or upload a photo — I'll reply immediately, or tap **Team Alert** to talk with our support desk directly.",
  },
];

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxW = 720;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image load failed"));
    };
    img.src = url;
  });
}

export function CustomerCareWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [chatId, setChatId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [needsHuman, setNeedsHuman] = useState(false);
  const [imageData, setImageData] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const hidden =
    pathname?.startsWith("/lenka-ops-d27") || pathname?.startsWith("/help");

  useEffect(() => {
    if (hidden) return;
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      const key = "lenka_support_chat_id";
      if (u?.uid) {
        const id = `user_${u.uid}`;
        setChatId(id);
        window.localStorage.setItem(key, id);
      } else {
        let guestId = window.localStorage.getItem(key);
        if (!guestId || guestId.startsWith("user_")) {
          guestId = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          window.localStorage.setItem(key, guestId);
        }
        setChatId(guestId);
      }
    });
    return () => unsub();
  }, [hidden]);

  useEffect(() => {
    if (hidden || !chatId) return;
    const q = query(
      collection(db, "support_chats", chatId, "messages"),
      orderBy("createdAt", "asc")
    );
    const unsub = onSnapshot(q, (snap) => {
      setMessages(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, "id">),
        }))
      );
    });
    return () => unsub();
  }, [hidden, chatId]);

  useEffect(() => {
    if (hidden || !chatId) return;
    const unsub = onSnapshot(doc(db, "support_chats", chatId), (snap) => {
      if (snap.exists()) setNeedsHuman(Boolean(snap.data().needsHuman));
    });
    return () => unsub();
  }, [hidden, chatId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  if (hidden) return null;

  async function ensureChat(lastMessage: string, topic?: string, escalate?: boolean) {
    if (!chatId) return;
    await setDoc(
      doc(db, "support_chats", chatId),
      {
        customerName: user?.displayName || "Website Customer",
        customerEmail: user?.email || "",
        customerPhoto: user?.photoURL || "",
        sourcePage: pathname || "/",
        status: "open",
        lastMessage,
        ...(topic ? { lastTopic: topic } : {}),
        updatedAt: serverTimestamp(),
        unreadAdmin: true,
        ...(escalate
          ? { needsHuman: true, alertPending: true, escalatedAt: serverTimestamp() }
          : {}),
      },
      { merge: true }
    );
  }

  async function handleQuickOption(opt: (typeof QUICK_OPTIONS)[number]) {
    if (!chatId || sending) return;
    setSending(true);
    try {
      await ensureChat(opt.userText, opt.label, false);
      await addDoc(collection(db, "support_chats", chatId, "messages"), {
        sender: "user",
        text: opt.userText,
        createdAt: serverTimestamp(),
      });
      await addDoc(collection(db, "support_chats", chatId, "messages"), {
        sender: "gani",
        text: opt.ganiReply,
        createdAt: serverTimestamp(),
      });
    } finally {
      setSending(false);
    }
  }

  async function handleEscalate() {
    if (!chatId || sending) return;
    setSending(true);
    try {
      await ensureChat("Customer requested live team chat", "Team Alert", true);
      await addDoc(collection(db, "support_chats", chatId, "messages"), {
        sender: "user",
        text: "Please connect me to the LENKA STORES team.",
        createdAt: serverTimestamp(),
      });
      await addDoc(collection(db, "support_chats", chatId, "messages"), {
        sender: "gani",
        text: "Done! I've alerted our **Support Desk in the Admin Panel**. Our team will reply right here shortly.",
        createdAt: serverTimestamp(),
      });
      setNeedsHuman(true);
    } finally {
      setSending(false);
    }
  }

  async function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const dataUrl = await compressImage(file);
    setImageData(dataUrl);
    e.target.value = "";
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!chatId || sending || (!trimmed && !imageData)) return;
    setSending(true);
    const userCount = messages.filter((m) => m.sender === "user").length + 1;
    const escalate = userCount >= 3 || Boolean(imageData);
    try {
      await ensureChat(trimmed || "Uploaded an image", undefined, escalate);
      await addDoc(collection(db, "support_chats", chatId, "messages"), {
        sender: "user",
        text: trimmed || "Uploaded an image",
        imageUrl: imageData || null,
        createdAt: serverTimestamp(),
      });
      setInput("");
      setImageData(null);

      if (!needsHuman) {
        const reply = imageData
          ? "Got your image! I've attached it and alerted our Admin team to check it. Please also type your **Order ID**."
          : escalate
          ? "I've shared your chat and alerted our **Admin Support Desk**. Our team will reply right here!"
          : "Thanks! Share your **Order ID** (e.g. `LSAP482917`) or tap **Team Alert** to connect directly with our team.";
        await addDoc(collection(db, "support_chats", chatId, "messages"), {
          sender: "gani",
          text: reply,
          createdAt: serverTimestamp(),
        });
        if (escalate) setNeedsHuman(true);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2E1A2E] to-[#3B1254] border border-amber-400/50 text-white px-4 py-3 shadow-2xl hover:scale-[1.03] transition text-sm font-semibold"
        >
          <MessageSquare className="w-4 h-4 text-amber-300" />
          Help &amp; Live Chat
        </button>
      ) : (
        <div className="w-[min(94vw,430px)] h-[min(82vh,610px)] rounded-3xl bg-[#1A101C] border border-[#472847] shadow-2xl flex flex-col overflow-hidden text-[#F8F6FA]">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3.5 bg-gradient-to-r from-[#2E1A2E] to-[#2B0B3D] border-b border-[#472847]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#3B1254] border border-amber-400/50 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-amber-300" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">LENKA Care · GANI Support</p>
                <p className="text-[11px] text-emerald-300 truncate">
                  {needsHuman ? "Team Alerted · Live Chat" : "In-Site Help & Live Team"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Link
                href="/help"
                title="Open Full Help Center"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-[#C4B8CC] hover:text-white hover:bg-white/10 transition"
              >
                <Maximize2 className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-[#C4B8CC] hover:text-white hover:bg-white/10 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <div className="rounded-2xl bg-[#2E1A2E] border border-[#472847] p-3.5">
              <p className="text-xs font-medium text-white">
                Hi{user?.displayName ? ` ${user.displayName}` : ""}! Tap a topic below for an
                instant reply:
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {QUICK_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    disabled={sending}
                    onClick={() => handleQuickOption(opt)}
                    className="text-[11px] font-medium px-2.5 py-1.5 rounded-lg bg-[#101316] border border-[#472847] text-[#F8F6FA] hover:border-amber-400/70 hover:bg-[#3B1254] transition disabled:opacity-50"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line border ${
                    m.sender === "user"
                      ? "bg-[#3B1254] border-[#663078] text-white"
                      : m.sender === "admin"
                      ? "bg-emerald-950/70 border-emerald-500/40 text-emerald-50"
                      : "bg-[#2E1A2E] border-[#472847] text-[#F8F6FA]"
                  }`}
                >
                  {m.imageUrl && (
                    <img
                      src={m.imageUrl}
                      alt="Uploaded"
                      className="rounded-lg max-h-40 w-auto mb-1.5 border border-white/15 object-contain"
                    />
                  )}
                  {m.text}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {/* Image preview */}
          {imageData && (
            <div className="px-3.5 py-2 border-t border-[#472847] bg-[#101316] flex items-center justify-between gap-2">
              <img
                src={imageData}
                alt="Preview"
                className="h-10 w-10 rounded-lg object-cover border border-[#472847]"
              />
              <button
                type="button"
                onClick={() => setImageData(null)}
                className="text-xs text-rose-300 inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={handleSend}
            className="p-3 border-t border-[#472847] bg-[#140C16] flex items-center gap-2"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePickImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Upload image"
              className="p-2 rounded-xl bg-[#2E1A2E] border border-[#472847] text-[#C4B8CC] hover:text-white"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your message or Order ID..."
              className="flex-1 rounded-xl bg-[#101316] border border-[#472847] px-3 py-2 text-xs text-white placeholder-[#9B8CA6] focus:outline-none focus:border-amber-400/70"
            />
            <button
              type="submit"
              disabled={sending || (!input.trim() && !imageData)}
              className="p-2 rounded-xl bg-amber-400 text-[#101316] hover:bg-amber-300 disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          {/* Clean In-Site Footer (NO WhatsApp link) */}
          <div className="px-4 py-2.5 bg-[#101316] border-t border-[#472847] flex items-center justify-between text-[11px] text-[#C4B8CC]">
            <Link
              href="/help"
              onClick={() => setOpen(false)}
              className="hover:text-white underline underline-offset-2"
            >
              Open Full Help Center →
            </Link>
            {!needsHuman ? (
              <button
                type="button"
                onClick={handleEscalate}
                className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-medium"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Team Alert
              </button>
            ) : (
              <span className="text-emerald-300 font-medium">Team Notified</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
