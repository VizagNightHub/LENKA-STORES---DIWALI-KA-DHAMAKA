"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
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
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Image as ImageIcon,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Video,
} from "lucide-react";
import { auth, db } from "@/lib/firebase";
import { LenkaLogo } from "@/components/ui/LenkaLogo";

interface ChatMessage {
  id: string;
  sender: "user" | "gani" | "admin";
  text: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  mediaName?: string | null;
  createdAt?: unknown;
}

interface QuickTopic {
  id: string;
  label: string;
  userPrompt: string;
  ganiReply: string;
  followUp?: string[];
}

const QUICK_TOPICS: QuickTopic[] = [
  {
    id: "payment",
    label: "Payment / UTR Help",
    userPrompt: "I need help with my UPI payment or UTR verification.",
    ganiReply:
      "No worries! I can help check your payment right away.\n\n1. Please share your Order ID (example: LSAP482917) and 12-digit UTR number.\n2. If you already paid, tap the Image button below and upload your payment screenshot.\n\nOnce you send it, I'll check the steps or alert our Admin team for instant manual verification.",
    followUp: [
      "Connect to Team Now",
      "Where is my 12-digit UTR?",
      "Payment deducted, order pending",
    ],
  },
  {
    id: "delivery",
    label: "Delivery & Tracking",
    userPrompt: "I want to know my order delivery status and tracking.",
    ganiReply:
      "Happy to help track your order!\n\n1. Share your Order ID or registered mobile number.\n2. Standard dispatch happens after payment confirmation with a live AWB tracking number.\n\nDo you have your Order ID handy?",
    followUp: [
      "Connect to Team Now",
      "Change Delivery Address",
      "Track Order Page Info",
    ],
  },
  {
    id: "refund",
    label: "Cancel / Refund",
    userPrompt: "I want to cancel my order or check refund status.",
    ganiReply:
      "Got it — refunds go back to your original UPI ID within 3–5 business days after approval.\n\nPlease tell me:\n1. Your Order ID\n2. Reason for cancellation or refund\n\nI can pass this straight to our team for quick review.",
    followUp: ["Connect to Team Now", "Refund Timeline?", "Payment / UTR Help"],
  },
  {
    id: "damaged",
    label: "Damaged / Wrong Item",
    userPrompt: "I received a damaged or wrong item in my order.",
    ganiReply:
      "Sorry about that! To process a claim quickly (within 48 hours of delivery):\n\n1. Share your Order ID\n2. Tap the Image / Video button below to upload clear photos or a short unboxing clip.\n\nI'll flag this directly for our support team so they reply here shortly.",
    followUp: ["Connect to Team Now", "What proof is needed?", "Refund Timeline?"],
  },
  {
    id: "bulk",
    label: "Bulk / Pre-Booking",
    userPrompt: "I want to enquire about bulk or festive combo pre-bookings.",
    ganiReply:
      "Awesome! We support apartment, family, corporate, and wholesale festive combo bookings across AP, Telangana & Pan-India.\n\nPlease share:\n1. Your City / Pincode\n2. Approximate budget or combo quantity\n3. Required delivery date\n\nOur team will respond right in this chat with custom pricing.",
    followUp: [
      "Connect to Team Now",
      "Minimum Bulk Order?",
      "Delivery & Tracking",
    ],
  },
  {
    id: "other",
    label: "Other (Custom Message)",
    userPrompt: "I have another question and need help.",
    ganiReply:
      "Sure! Type your question in the box below (or upload a photo if it helps explain). I'll reply immediately, and you can tap Connect to Team anytime to chat live with our support team right here.",
    followUp: ["Connect to Team Now"],
  },
];

const FOLLOWUP_REPLIES: Record<string, string> = {
  "Where is my 12-digit UTR?":
    "Open GPay / PhonePe / Paytm → tap your completed payment → look for UTR / UPI Ref No. (a 12-digit number like 432198765432). Paste that along with your Order ID here!",
  "Payment deducted, order pending":
    "Sometimes UPI verification takes a few minutes. Upload your payment screenshot below and type your Order ID — I'll alert our team in Admin Panel right away to verify it.",
  "Change Delivery Address":
    "Address changes are only possible before dispatch. Share your Order ID + new address + pincode right here and tap Connect to Team so our team locks it before packing.",
  "Track Order Page Info":
    "You can also check live status anytime from the Track Order page using your Order ID (LSAP... / LSTS...). Need live help? Tap Connect to Team.",
  "Refund Timeline?":
    "Once approved by our team, refunds are sent back to the same source UPI ID within 3–5 business days.",
  "What proof is needed?":
    "Clear photos of the outer box/label + item, and a continuous unboxing video (reported within 48 hours of delivery).",
  "Minimum Bulk Order?":
    "Bulk combo discounts usually start on multi-pack orders for apartments, families, or events. Share your city and quantity and our team will reply here!",
};

const FAQ_ITEMS = [
  {
    category: "Payments",
    q: "How do I confirm my prepaid UPI payment?",
    a: "After paying on the checkout page, enter your 12-digit UTR/UPI Ref number and upload a screenshot. Our system & team verify it against the bank alert and update your order status live.",
  },
  {
    category: "Payments",
    q: "What if I entered 1 or 2 wrong digits in my UTR?",
    a: "Don't worry! Our checkout saves your Order ID, amount, time, and screenshot separately so our team can match it even with a small typo. Just send your Order ID and screenshot in the Live Chat here.",
  },
  {
    category: "Delivery",
    q: "How long does dispatch & delivery take?",
    a: "Orders are packed with a shipping label and handed over to our delivery partner after payment confirmation. You receive an AWB tracking ID in your order tracking view.",
  },
  {
    category: "Returns & Refunds",
    q: "What is the claim window for damaged or wrong items?",
    a: "Report within 48 hours of delivery right here in Live Chat with clear photos or an unboxing video. Approved refunds reach your original UPI ID in 3–5 business days.",
  },
  {
    category: "Support",
    q: "Where does my chat go when I ask for the team?",
    a: "It goes directly to our official LENKA STORES Support Desk inside our operations panel — no personal WhatsApp required. You can send text, screenshots, and track replies right here.",
  },
];

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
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
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read image"));
    };
    img.src = objectUrl;
  });
}

function getOrCreateGuestChatId(): string {
  if (typeof window === "undefined") return "";
  const key = "lenka_support_chat_id";
  let guestId = window.localStorage.getItem(key);
  if (!guestId || guestId.startsWith("user_")) {
    guestId = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    window.localStorage.setItem(key, guestId);
  }
  return guestId;
}

export default function HelpCenterPage() {
  const [user, setUser] = useState<User | null>(null);
  const [chatId, setChatId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");
  const [userMsgCount, setUserMsgCount] = useState(0);
  const [needsHuman, setNeedsHuman] = useState(false);
  const [activeFollowUps, setActiveFollowUps] = useState<string[]>([]);
  const [faqSearch, setFaqSearch] = useState("");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [selectedMedia, setSelectedMedia] = useState<{
    type: "image" | "video";
    dataUrl: string;
    name: string;
  } | null>(null);
  const [mediaError, setMediaError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setChatId(getOrCreateGuestChatId());
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u?.uid) {
        const id = `user_${u.uid}`;
        setChatId(id);
        if (typeof window !== "undefined") {
          window.localStorage.setItem("lenka_support_chat_id", id);
        }
      } else {
        setChatId(getOrCreateGuestChatId());
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!chatId) return;
    const msgsRef = collection(db, "support_chats", chatId, "messages");
    const q = query(msgsRef, orderBy("createdAt", "asc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChatMessage[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, "id">),
        }));
        setMessages(list);
        setUserMsgCount(list.filter((m) => m.sender === "user").length);
      },
      (err) => {
        setChatError(`Chat sync blocked: ${err.message}`);
      }
    );
    return () => unsub();
  }, [chatId]);

  useEffect(() => {
    if (!chatId) return;
    const unsub = onSnapshot(
      doc(db, "support_chats", chatId),
      (snap) => {
        if (snap.exists()) {
          setNeedsHuman(Boolean(snap.data().needsHuman));
        }
      },
      (err) => {
        setChatError(`Firestore rule error: ${err.message}`);
      }
    );
    return () => unsub();
  }, [chatId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  function getActiveChatId(): string {
    if (chatId) return chatId;
    const fallback = getOrCreateGuestChatId();
    setChatId(fallback);
    return fallback;
  }

  async function ensureChatDoc(
    activeId: string,
    lastText: string,
    topicLabel?: string,
    escalate?: boolean
  ) {
    await setDoc(
      doc(db, "support_chats", activeId),
      {
        customerName: user?.displayName || "Website Customer",
        customerEmail: user?.email || "",
        customerPhoto: user?.photoURL || "",
        sourcePage: "/help",
        status: "open",
        lastMessage: lastText,
        lastTopic: topicLabel || "General Help",
        updatedAt: serverTimestamp(),
        unreadAdmin: true,
        ...(escalate
          ? {
              needsHuman: true,
              alertPending: true,
              escalatedAt: serverTimestamp(),
            }
          : {}),
      },
      { merge: true }
    );
  }

  async function sendGaniReply(activeId: string, text: string) {
    await addDoc(collection(db, "support_chats", activeId, "messages"), {
      sender: "gani",
      text,
      createdAt: serverTimestamp(),
    });
  }

  function formatFirebaseError(err: unknown): string {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes("permission")) {
      return "Firestore Rules blocked 'support_chats'. Publish allow read, write for support_chats & messages in Firebase Console → Firestore → Rules.";
    }
    return `Could not send message: ${msg}`;
  }

  async function handleQuickTopic(topic: QuickTopic) {
    if (sending) return;
    const activeId = getActiveChatId();
    if (!activeId) return;
    setSending(true);
    setChatError("");
    try {
      await ensureChatDoc(activeId, topic.userPrompt, topic.label, false);
      await addDoc(collection(db, "support_chats", activeId, "messages"), {
        sender: "user",
        text: topic.userPrompt,
        createdAt: serverTimestamp(),
      });
      await sendGaniReply(activeId, topic.ganiReply);
      setActiveFollowUps(topic.followUp || []);
    } catch (err) {
      setChatError(formatFirebaseError(err));
    } finally {
      setSending(false);
    }
  }

  async function handleFollowUp(label: string) {
    if (label === "Connect to Team Now") {
      await handleEscalateToAdmin();
      return;
    }
    const matchingTopic = QUICK_TOPICS.find((t) => t.label === label);
    if (matchingTopic) {
      await handleQuickTopic(matchingTopic);
      return;
    }
    const reply = FOLLOWUP_REPLIES[label];
    if (sending) return;
    const activeId = getActiveChatId();
    if (!activeId) return;
    setSending(true);
    setChatError("");
    try {
      await ensureChatDoc(activeId, label, label, false);
      await addDoc(collection(db, "support_chats", activeId, "messages"), {
        sender: "user",
        text: label,
        createdAt: serverTimestamp(),
      });
      if (reply) await sendGaniReply(activeId, reply);
    } catch (err) {
      setChatError(formatFirebaseError(err));
    } finally {
      setSending(false);
    }
  }

  async function handleEscalateToAdmin() {
    if (sending) return;
    const activeId = getActiveChatId();
    if (!activeId) return;
    setSending(true);
    setChatError("");
    try {
      await ensureChatDoc(
        activeId,
        "Customer requested live support team",
        "Escalated to Team",
        true
      );
      await addDoc(collection(db, "support_chats", activeId, "messages"), {
        sender: "user",
        text: "Please connect me to the LENKA STORES support team.",
        createdAt: serverTimestamp(),
      });
      await sendGaniReply(
        activeId,
        "Done! I've raised a live alert in our Admin Support Desk. Our team can see your chat history and any uploaded screenshots — they will reply right here shortly."
      );
      setNeedsHuman(true);
      setActiveFollowUps([]);
    } catch (err) {
      setChatError(formatFirebaseError(err));
    } finally {
      setSending(false);
    }
  }

  async function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    setMediaError("");
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMediaError("Please pick a valid image file (JPG/PNG/WEBP).");
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setSelectedMedia({ type: "image", dataUrl, name: file.name });
    } catch {
      setMediaError("Could not process that image. Please try another photo.");
    } finally {
      e.target.value = "";
    }
  }

  async function handlePickVideo(e: React.ChangeEvent<HTMLInputElement>) {
    setMediaError("");
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setMediaError("Please select a valid video file (MP4/MOV/WEBM).");
      return;
    }
    if (file.size > 550 * 1024) {
      setMediaError(
        "This video is over 550 KB. Please upload a short compressed clip, or share screenshots now and mention you have the full unboxing video."
      );
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedMedia({
        type: "video",
        dataUrl: String(reader.result || ""),
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function buildSmartGaniResponse(
    msgText: string,
    hasImage: boolean,
    hasVideo: boolean,
    countAfter: number
  ) {
    const lower = msgText.toLowerCase();
    if (hasImage) {
      return "Thanks! I've received your photo/screenshot and attached it to your support ticket so our team can inspect it directly in the Admin Panel.\n\nIf it's a payment screenshot, please also type your Order ID (example: LSAP482917). I've notified the desk for a quick review!";
    }
    if (hasVideo) {
      return "Thanks! Your video clip is attached to this chat for our team to review. Please mention your Order ID and issue summary so they can resolve it faster.";
    }
    if (lower.includes("utr") || lower.includes("paid") || lower.includes("payment")) {
      return "Got your payment message! Share your Order ID + 12-digit UTR (and upload a screenshot using the Image icon) — I'll pass it straight to our verification team.";
    }
    if (lower.includes("deliver") || lower.includes("track") || lower.includes("where")) {
      return "Please share your Order ID (e.g. LSAP482917) so our team can check live packing & AWB courier status for you.";
    }
    if (lower.includes("refund") || lower.includes("cancel")) {
      return "Refunds go back to the original UPI ID within 3–5 business days after approval. Share your Order ID and reason, and tap Connect to Team so we can process it.";
    }
    if (countAfter >= 3) {
      return "I've noted all your details and alerted our live support team in the Admin Panel. A team member will reply to you right here in this chat shortly!";
    }
    return "Thanks for reaching out! To help you faster, please share your Order ID (if this is about an order) or tap Connect to Team below to alert our support team immediately.";
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (sending || (!trimmed && !selectedMedia)) return;
    const activeId = getActiveChatId();
    if (!activeId) return;

    setSending(true);
    setChatError("");
    setMediaError("");
    const nextCount = userMsgCount + 1;
    const autoEscalate = nextCount >= 3 || Boolean(selectedMedia);
    const summaryText =
      trimmed ||
      (selectedMedia?.type === "image"
        ? `Uploaded image: ${selectedMedia.name}`
        : `Uploaded video: ${selectedMedia?.name || "video"}`);

    try {
      await ensureChatDoc(activeId, summaryText, undefined, autoEscalate);
      await addDoc(collection(db, "support_chats", activeId, "messages"), {
        sender: "user",
        text:
          trimmed ||
          (selectedMedia?.type === "image" ? "Sent an image" : "Sent a video"),
        imageUrl: selectedMedia?.type === "image" ? selectedMedia.dataUrl : null,
        videoUrl: selectedMedia?.type === "video" ? selectedMedia.dataUrl : null,
        mediaName: selectedMedia?.name || null,
        createdAt: serverTimestamp(),
      });

      const hadImage = selectedMedia?.type === "image";
      const hadVideo = selectedMedia?.type === "video";
      setInput("");
      setSelectedMedia(null);

      if (!needsHuman) {
        const reply = buildSmartGaniResponse(
          trimmed,
          hadImage,
          hadVideo,
          nextCount
        );
        await sendGaniReply(activeId, reply);
        if (autoEscalate) setNeedsHuman(true);
      }
    } catch (err) {
      setChatError(formatFirebaseError(err));
    } finally {
      setSending(false);
    }
  }

  const filteredFaqs = FAQ_ITEMS.filter(
    (f) =>
      f.q.toLowerCase().includes(faqSearch.toLowerCase()) ||
      f.a.toLowerCase().includes(faqSearch.toLowerCase()) ||
      f.category.toLowerCase().includes(faqSearch.toLowerCase())
  );

  return (
    <main className="min-h-screen bg-[#101316] text-[#F8F6FA] pb-28 md:pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#2E1A2E]/80 border border-[#472847] px-5 py-3 mb-8">
          <div className="flex items-center gap-4">
            <LenkaLogo />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-[#C4B8CC] hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Store
            </Link>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2B0B3D] border border-[#472847] px-3 py-1 text-xs text-[#C4B8CC]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Official In-Site Support Desk
          </span>
        </div>

        {/* Hero Heading */}
        <div className="mb-8">
          <p className="text-xs uppercase tracking-[0.2em] text-[#C4B8CC] mb-2">
            LENKA STORES Help Center
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            How can we help you today?
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#C4B8CC] max-w-2xl">
            Get instant answers from{" "}
            <span className="text-white font-semibold">GANI</span>, upload payment
            screenshots or order photos, and chat directly with our support team
            right on this page.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Support Chat */}
          <section className="lg:col-span-7 xl:col-span-8 rounded-3xl bg-[#1A101C] border border-[#472847] overflow-hidden shadow-2xl flex flex-col min-h-[620px] max-h-[780px]">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-gradient-to-r from-[#2E1A2E] to-[#2B0B3D] border-b border-[#472847]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#3B1254] border border-amber-400/50 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-semibold leading-tight">
                    LENKA Care · GANI &amp; Live Team Support
                  </h2>
                  <p className="text-xs text-emerald-300 flex items-center gap-1.5 mt-0.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                    {needsHuman
                      ? "Live Team Alerted — Waiting for agent reply"
                      : "GANI Instant Help Active · Team Available"}
                  </p>
                </div>
              </div>

              {!needsHuman ? (
                <button
                  type="button"
                  onClick={handleEscalateToAdmin}
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 hover:bg-amber-500/25 transition"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Connect to Team
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Admin Notified
                </span>
              )}
            </div>

            {chatError && (
              <div className="mx-5 mt-4 rounded-xl border border-rose-500/50 bg-rose-950/60 px-4 py-2.5 text-xs text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                <span>{chatError}</span>
              </div>
            )}

            {/* Messages Thread */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
              <div className="rounded-2xl bg-[#2E1A2E]/85 border border-[#472847] p-4 max-w-[92%]">
                <p className="text-sm font-medium text-white">
                  Hi{user?.displayName ? ` ${user.displayName}` : ""}! Pick a topic
                  below to start — clicking any button adds it to the chat and gets
                  an instant reply from GANI:
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {QUICK_TOPICS.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => handleQuickTopic(topic)}
                      disabled={sending}
                      className="text-xs font-medium px-3.5 py-2 rounded-xl bg-[#101316] border border-[#472847] text-[#F8F6FA] hover:border-amber-400/70 hover:bg-[#3B1254] active:scale-[0.98] transition disabled:opacity-50"
                    >
                      {topic.label}
                    </button>
                  ))}
                </div>
              </div>

              {messages.map((m) => {
                const isUser = m.sender === "user";
                const isAdmin = m.sender === "admin";
                return (
                  <div
                    key={m.id}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-line leading-relaxed border ${
                        isUser
                          ? "bg-[#3B1254] border-[#663078] text-white"
                          : isAdmin
                            ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-50"
                            : "bg-[#2E1A2E] border-[#472847] text-[#F8F6FA]"
                      }`}
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-75 mb-1">
                        {isUser
                          ? user?.displayName || "You"
                          : isAdmin
                            ? "LENKA Support Team"
                            : "GANI Assistant"}
                      </p>

                      {m.imageUrl && (
                        <img
                          src={m.imageUrl}
                          alt={m.mediaName || "Uploaded photo"}
                          className="rounded-xl max-h-64 w-auto mb-2 border border-white/15 object-contain bg-black/30"
                        />
                      )}

                      {m.videoUrl && (
                        <video
                          src={m.videoUrl}
                          controls
                          className="rounded-xl max-h-64 w-full mb-2 border border-white/15 bg-black"
                        />
                      )}

                      <span>{m.text}</span>
                    </div>
                  </div>
                );
              })}

              {activeFollowUps.length > 0 && !needsHuman && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {activeFollowUps.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleFollowUp(chip)}
                      disabled={sending}
                      className={`text-xs px-3 py-1.5 rounded-full border transition ${
                        chip === "Connect to Team Now"
                          ? "bg-amber-500/15 border-amber-400/50 text-amber-200 hover:bg-amber-500/25"
                          : "bg-[#2B0B3D] border-[#472847] text-[#C4B8CC] hover:text-white hover:border-[#7B4392]"
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {(selectedMedia || mediaError) && (
              <div className="px-5 py-2.5 bg-[#101316]/90 border-t border-[#472847] flex flex-wrap items-center justify-between gap-3">
                {mediaError ? (
                  <p className="text-xs text-rose-300 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {mediaError}
                  </p>
                ) : selectedMedia ? (
                  <div className="flex items-center gap-3">
                    {selectedMedia.type === "image" ? (
                      <img
                        src={selectedMedia.dataUrl}
                        alt="preview"
                        className="w-12 h-12 rounded-lg object-cover border border-[#472847]"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-[#2E1A2E] border border-[#472847] flex items-center justify-center">
                        <Video className="w-5 h-5 text-amber-300" />
                      </div>
                    )}
                    <div className="text-xs">
                      <p className="text-white font-medium truncate max-w-[220px]">
                        {selectedMedia.name}
                      </p>
                      <p className="text-[#C4B8CC]">
                        Ready to send with your message
                      </p>
                    </div>
                  </div>
                ) : null}

                {selectedMedia && (
                  <button
                    type="button"
                    onClick={() => setSelectedMedia(null)}
                    className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-4 bg-[#140C16] border-t border-[#472847] flex items-center gap-2.5"
            >
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handlePickImage}
                className="hidden"
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                onChange={handlePickVideo}
                className="hidden"
              />

              <button
                type="button"
                title="Upload screenshot or photo"
                onClick={() => imageInputRef.current?.click()}
                className="p-2.5 rounded-xl bg-[#2E1A2E] border border-[#472847] text-[#C4B8CC] hover:text-white hover:border-amber-400/50 transition"
              >
                <ImageIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                title="Upload short video clip"
                onClick={() => videoInputRef.current?.click()}
                className="p-2.5 rounded-xl bg-[#2E1A2E] border border-[#472847] text-[#C4B8CC] hover:text-white hover:border-amber-400/50 transition"
              >
                <Video className="w-4 h-4" />
              </button>

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type your message, Order ID, or 12-digit UTR..."
                className="flex-1 rounded-xl bg-[#101316] border border-[#472847] px-4 py-2.5 text-sm text-white placeholder-[#9B8CA6] focus:outline-none focus:border-amber-400/70"
              />

              <button
                type="submit"
                disabled={sending || (!input.trim() && !selectedMedia)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 text-[#101316] font-semibold px-4 py-2.5 text-sm hover:bg-amber-300 transition disabled:opacity-45"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </section>

          {/* FAQs */}
          <aside className="lg:col-span-5 xl:col-span-4 space-y-5">
            <div className="rounded-3xl bg-[#2E1A2E]/65 border border-[#472847] p-5">
              <div className="flex items-center gap-2 mb-3">
                <MessageSquare className="w-4 h-4 text-amber-300" />
                <h3 className="text-base font-semibold">Quick Answers (FAQs)</h3>
              </div>

              <div className="relative mb-4">
                <Search className="w-4 h-4 text-[#C4B8CC] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={faqSearch}
                  onChange={(e) => setFaqSearch(e.target.value)}
                  placeholder="Search UTR, refund, delivery..."
                  className="w-full rounded-xl bg-[#101316] border border-[#472847] pl-9 pr-3 py-2 text-sm text-white placeholder-[#9B8CA6] focus:outline-none focus:border-amber-400/70"
                />
              </div>

              <div className="space-y-2.5">
                {filteredFaqs.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div
                      key={item.q}
                      className="rounded-2xl bg-[#101316]/80 border border-[#472847] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full flex items-center justify-between gap-2 text-left px-4 py-3 text-sm font-medium text-white"
                      >
                        <span>{item.q}</span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 shrink-0 text-[#C4B8CC]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0 text-[#C4B8CC]" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="px-4 pb-3 text-xs leading-relaxed text-[#C4B8CC] border-t border-[#472847]/60 pt-2.5">
                          <span className="inline-block text-[10px] uppercase tracking-wider text-amber-300 mb-1">
                            {item.category}
                          </span>
                          <p>{item.a}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
                {filteredFaqs.length === 0 && (
                  <p className="text-xs text-[#C4B8CC] text-center py-4">
                    No matching FAQ. Ask GANI directly in the Live Chat!
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-[#2B0B3D]/60 border border-[#472847] p-5 space-y-3 text-xs text-[#C4B8CC]">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-300" />
                Support &amp; Grievance Redressal
              </h3>
              <p>
                All messages &amp; uploaded screenshots land straight in our
                private Support Desk panel — no external app redirect needed.
              </p>
              <div className="space-y-1.5 border-t border-[#472847] pt-3">
                <p>
                  <strong className="text-white">Store:</strong> LENKA STORES
                  (operated by LENKA VENTURES)
                </p>
                <p>
                  <strong className="text-white">Proprietor:</strong> Lenka
                  Vardhan Sai
                </p>
                <p>
                  <strong className="text-white">Operating Base:</strong>{" "}
                  Visakhapatnam, Andhra Pradesh &amp; Hyderabad, Telangana, India
                </p>
                <p>
                  <strong className="text-white">Customer-Care Phone:</strong>{" "}
                  <a href="tel:+918977627028" className="text-white hover:underline">
                    +91 8977627028
                  </a>
                </p>
                <p>
                  <strong className="text-white">Customer-Care Email:</strong>{" "}
                  <a
                    href="mailto:lenkaventures26@gmail.com"
                    className="text-white break-all hover:underline"
                  >
                    lenkaventures26@gmail.com
                  </a>
                </p>
              </div>
              <div className="space-y-1.5 border-t border-[#472847] pt-3">
                <p className="font-semibold text-amber-300 uppercase tracking-wider text-[10px]">
                  Grievance Officer
                </p>
                <p>
                  <strong className="text-white">Name:</strong> Lenka Vardhan Sai
                  (Founder &amp; Grievance Officer)
                </p>
                <p>
                  <strong className="text-white">Email:</strong>{" "}
                  <a
                    href="mailto:lenkaventures26@gmail.com"
                    className="text-white break-all hover:underline"
                  >
                    lenkaventures26@gmail.com
                  </a>
                </p>
                <p>
                  <strong className="text-white">Phone:</strong>{" "}
                  <a href="tel:+918977627028" className="text-white hover:underline">
                    +91 8977627028
                  </a>
                </p>
                <p className="pt-0.5 leading-relaxed">
                  Complaints acknowledged within 48 hours and resolved within 1
                  month (under the Consumer Protection (E-Commerce) Rules, 2020).
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  href="/track-order"
                  className="text-center rounded-xl bg-[#101316] border border-[#472847] py-2 text-white hover:border-amber-400/60 transition"
                >
                  Track Order
                </Link>
                <Link
                  href="/terms"
                  className="text-center rounded-xl bg-[#101316] border border-[#472847] py-2 text-white hover:border-amber-400/60 transition"
                >
                  Terms &amp; Refunds
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
