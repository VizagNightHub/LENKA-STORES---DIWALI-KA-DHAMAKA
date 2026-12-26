"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Brain,
  ChevronRight,
  Download,
  Loader2,
  Mail,
  Maximize2,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  Presentation,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { adminDb as db } from "@/lib/firebase";
import { GaniVoiceSphere, type VoiceState } from "./GaniVoiceSphere";

export interface VisualCardItem {
  title: string;
  subtitle: string;
  prompt: string;
}

export interface EmailActionPayload {
  event?:
    | "CONFIRMED"
    | "READY_TO_DISPATCH"
    | "IN_TRANSIT"
    | "DELIVERED"
    | "APPEAL_UNDER_PROCESS"
    | "REFUND_PENDING"
    | "REFUNDED"
    | "CUSTOM_REPLY";
  to: string;
  customerName?: string;
  orderId?: string;
  subject?: string;
  message: string;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  visuals?: VisualCardItem[];
}

interface MemoryItem {
  id: string;
  text: string;
  createdAt?: unknown;
}

export interface GaniAssistantProps {
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onNavigateTab?: (target: string) => void;
  onNavigate?: (section: string) => void;
  activeSection?: string;
  storeSnapshot?: Record<string, unknown>;
  [key: string]: unknown;
}

const CHAT_STORAGE_KEY = "lenka_gani_chat_v7";
const VERIFIED_STORAGE_KEY = "lenka_gani_verified_v6";
const AUTH_CHANGE_EVENT = "lenka-gani-auth-change";

const INITIAL_GREETING =
  "Hey! I am GANI, your AI Executive Officer for LENKA STORES. Please tell me your name for the security check.";

const BOSS_ALIASES = [
  "lenka vardhan sai",
  "vardhan sai",
  "lenka vardhan",
  "vardhan",
];

const QUICK_CHIPS = [
  "Today Summary",
  "Pending UTRs",
  "Low Stock List",
  "Live Site Health",
  "Top Seasonal Products",
];

const DESTRUCTIVE_PATTERN =
  /\b(delete|remove|wipe|erase|reset all|clear all|cancel all|drop)\b/i;

const EMAIL_CONFIRM_PATTERN =
  /^\s*(ok\s+send(\s+it)?|yes\s+send(\s+it)?|send(\s+it|\s+now|\s+mail|\s+email)?|confirm(\s+and\s+send)?|pampu|yes|yep|yeah|ok|okay)\s*[.!]*\s*$/i;

const PRESENTATION_TRIGGER =
  /\b(presentation|pragentation|present|project|slides?|report|show.*image|product.*image|screen.*play|play.*screen)\b/i;

function isGaniSessionVerified(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const val = window.sessionStorage.getItem(VERIFIED_STORAGE_KEY);
    return val === "1" || val === "true";
  } catch {
    return false;
  }
}

function cleanTextForSpeech(raw: string): string {
  return String(raw || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*[-*•+]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/[*_~|#]+/g, "")
    .replace(/(?:₹|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/gi, "$1 rupees")
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, ", ")
    .replace(/[:;]+/g, ", ")
    .replace(/\s{2,}/g, " ")
    .replace(/,\s*\./g, ".")
    .trim();
}

function renderInlineBold(line: string, keyPrefix: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${i}`} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return (
      <React.Fragment key={`${keyPrefix}-${i}`}>
        {part.replace(/[*_`#]/g, "")}
      </React.Fragment>
    );
  });
}

function renderCleanMessage(content: string) {
  const lines = String(content || "").split("\n");
  return lines.map((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      return <div key={`sp-${idx}`} className="h-1.5" />;
    }
    const cleanHeading = trimmed.replace(/^#{1,6}\s+/, "");
    if (/^#{1,6}\s+/.test(trimmed)) {
      return (
        <div key={`hd-${idx}`} className="font-bold mt-1">
          {renderInlineBold(cleanHeading, `hd-${idx}`)}
        </div>
      );
    }
    if (/^[-*•]\s+/.test(trimmed)) {
      return (
        <div key={`li-${idx}`} className="flex gap-1.5 items-start">
          <span className="shrink-0 opacity-70">•</span>
          <span>
            {renderInlineBold(trimmed.replace(/^[-*•]\s+/, ""), `li-${idx}`)}
          </span>
        </div>
      );
    }
    return (
      <div key={`p-${idx}`}>{renderInlineBold(rawLine, `p-${idx}`)}</div>
    );
  });
}

function detectSmartAnswerMode(queryText: string): "short" | "deep" {
  const q = queryText.toLowerCase();
  const deepPattern =
    /\b(explain|detail|details|full|report|plan|strategy|compare|analysis|analyze|why|how to|step by step|steps|list all|breakdown|summary|present|presentation|idea|ideas|roadmap)\b/i;
  if (deepPattern.test(q) || q.split(/\s+/).length >= 12) {
    return "deep";
  }
  return "short";
}

function getNextFestivalLine(): string {
  const now = new Date();
  const festivals = [
    { name: "New Year", month: 0, day: 1 },
    { name: "Sankranti", month: 0, day: 14 },
    { name: "Ugadi", month: 2, day: 19 },
    { name: "Raksha Bandhan", month: 7, day: 28 },
    { name: "Ganesh Chaturthi", month: 8, day: 14 },
    { name: "Diwali", month: 10, day: 8 },
  ];
  let best = { name: "Sankranti", days: 30 };
  let minDiff = 9999;
  for (let i = 0; i < festivals.length; i++) {
    const f = festivals[i];
    let target = new Date(now.getFullYear(), f.month, f.day);
    if (target.getTime() < now.getTime()) {
      target = new Date(now.getFullYear() + 1, f.month, f.day);
    }
    const diff = Math.ceil((target.getTime() - now.getTime()) / 86400000);
    if (diff < minDiff) {
      minDiff = diff;
      best = { name: f.name, days: diff };
    }
  }
  return `${best.name} is ${best.days} days away`;
}

function buildMorningBriefing(snapshot?: Record<string, unknown>): string {
  const revenue = Number(
    snapshot?.totalRevenue ?? snapshot?.collectedRevenue ?? 0
  );
  const pending = Number(snapshot?.pendingUtr ?? snapshot?.pendingOrders ?? 0);
  const orders = Number(snapshot?.totalOrders ?? snapshot?.ordersCount ?? 0);
  const lowStock = Number(snapshot?.lowStockCount ?? 0);
  return `Welcome back Boss, Lenka Vardhan Sai. Revenue is ${revenue.toLocaleString(
    "en-IN"
  )} rupees, total orders ${orders}, pending UTRs ${pending}, and out of stock products ${lowStock}. ${getNextFestivalLine()}. How can I help you today?`;
}

function extractFallbackVisuals(aiText: string): VisualCardItem[] {
  const text = (aiText || "").toLowerCase();
  const candidates: Array<{ match: RegExp; item: VisualCardItem }> = [
    {
      match: /\b(desk mat|mouse pad|leather mat|desk mats)\b/i,
      item: {
        title: "Custom Leather Desk Mat",
        subtitle: "Minimal capital · IT & student favorite",
        prompt: "aesthetic leather desk mat workspace",
      },
    },
    {
      match: /\b(popsocket|pop socket|popsockets|phone grip)\b/i,
      item: {
        title: "Custom Mobile PopSocket",
        subtitle: "High margin · Low investment",
        prompt: "custom printed mobile phone popsocket grip",
      },
    },
    {
      match: /\b(cable organizer|silicone cable|cord holder)\b/i,
      item: {
        title: "Silicone Cable Organizer",
        subtitle: "Daily utility · Youth favorite",
        prompt: "silicone desk cable organizer holder",
      },
    },
    {
      match: /\b(led lamp|sunset lamp|ambient lamp)\b/i,
      item: {
        title: "Ambient LED Lamp",
        subtitle: "Trending gift & room decor",
        prompt: "modern sunset ambient LED lamp",
      },
    },
    {
      match: /\b(thermal flask|water bottle|insulated flask)\b/i,
      item: {
        title: "Insulated Thermal Flask",
        subtitle: "All-season bestseller",
        prompt: "matte insulated stainless steel water bottle",
      },
    },
    {
      match: /\b(hoodie|winter wear|jacket)\b/i,
      item: {
        title: "Oversized Hoodie",
        subtitle: "Seasonal apparel demand",
        prompt: "minimalist oversized cotton hoodie",
      },
    },
    {
      match: /\b(mini fan|portable fan|usb fan)\b/i,
      item: {
        title: "Mini Portable Fan",
        subtitle: "Summer impulse bestseller",
        prompt: "rechargeable mini handheld portable USB fan",
      },
    },
    {
      match: /\b(smart watch|smartwatch)\b/i,
      item: {
        title: "Smart Watch",
        subtitle: "High demand gadget",
        prompt: "modern minimalist smartwatch product",
      },
    },
    {
      match: /\b(earbuds|earphones|tws)\b/i,
      item: {
        title: "Wireless Earbuds",
        subtitle: "Fast moving audio accessory",
        prompt: "wireless bluetooth earbuds charging case",
      },
    },
  ];

  const found: VisualCardItem[] = [];
  for (let i = 0; i < candidates.length; i++) {
    if (candidates[i].match.test(text)) {
      found.push(candidates[i].item);
    }
    if (found.length >= 3) break;
  }

  return found;
}

function parseAssistantPayload(raw: string): {
  cleanText: string;
  visuals: VisualCardItem[];
  navigateTab: string | null;
  memoryFacts: string[];
  sendEmail: EmailActionPayload | null;
} {
  let text = raw || "";
  let visuals: VisualCardItem[] = [];
  let navigateTab: string | null = null;
  const memoryFacts: string[] = [];
  let sendEmail: EmailActionPayload | null = null;

  const navMatch = text.match(/\[NAVIGATE:([a-zA-Z0-9_-]+)\]/i);
  if (navMatch?.[1]) {
    navigateTab = navMatch[1].toLowerCase();
    text = text.replace(navMatch[0], "");
  }

  const memRegex = /\[MEMORY:([^\]]+)\]/gi;
  let memMatch: RegExpExecArray | null;
  while ((memMatch = memRegex.exec(text)) !== null) {
    const fact = (memMatch[1] || "").trim();
    if (fact) memoryFacts.push(fact);
  }
  text = text.replace(/\[MEMORY:[^\]]+\]/gi, "");

  const emailMatch = text.match(/\[SEND_EMAIL:\s*(\{[\s\S]*?\})\s*\]/i);
  if (emailMatch?.[1]) {
    try {
      const parsed = JSON.parse(emailMatch[1]) as EmailActionPayload;
      if (parsed && typeof parsed.to === "string" && parsed.to.includes("@")) {
        sendEmail = parsed;
      }
    } catch {
      sendEmail = null;
    }
    text = text.replace(emailMatch[0], "");
  }

  const visMatch = text.match(/\[VISUALS:\s*(\[[\s\S]*?\])\s*\]/i);
  if (visMatch?.[1]) {
    try {
      const parsed = JSON.parse(visMatch[1]);
      if (Array.isArray(parsed)) {
        visuals = parsed.slice(0, 4).map((item) => ({
          title: String(item?.title || "Product").slice(0, 48),
          subtitle: String(item?.subtitle || "").slice(0, 64),
          prompt: String(item?.prompt || item?.title || "product photo"),
        }));
      }
    } catch {
      // ignore malformed JSON
    }
    text = text.replace(visMatch[0], "");
  }

  const cleanText = text.replace(/\n{3,}/g, "\n\n").trim();

  if (visuals.length === 0) {
    visuals = extractFallbackVisuals(cleanText);
  }

  return { cleanText, visuals, navigateTab, memoryFacts, sendEmail };
}

function buildImageUrl(card: VisualCardItem, idx: number): string {
  const q = new URLSearchParams({
    prompt: card.prompt || card.title,
    title: card.title,
    seed: String(300 + idx * 41),
  });
  return `/api/gani/image?${q.toString()}`;
}

export function GaniAssistant({
  isOpen,
  onOpenChange,
  onNavigateTab,
  onNavigate,
  activeSection,
  storeSnapshot,
}: GaniAssistantProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const panelOpen = typeof isOpen === "boolean" ? isOpen : internalOpen;
  const setPanelOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === "function" ? next(panelOpen) : next;
      setInternalOpen(resolved);
      if (onOpenChange) onOpenChange(resolved);
    },
    [onOpenChange, panelOpen]
  );

  const [voiceOverlayOpen, setVoiceOverlayOpen] = useState(false);
  const [memoryDrawerOpen, setMemoryDrawerOpen] = useState(false);
  const [handsFree, setHandsFree] = useState(false);

  const [voiceState, setVoiceState] = useState<VoiceState>("standby");
  const [voiceSource, setVoiceSource] = useState<"hd" | "web">("hd");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [liveUserCaption, setLiveUserCaption] = useState("");
  const [liveBotCaption, setLiveBotCaption] = useState(INITIAL_GREETING);

  const [preparingReport, setPreparingReport] = useState(false);
  const [deckSlides, setDeckSlides] = useState<VisualCardItem[] | null>(null);
  const [deckTitle, setDeckTitle] = useState("GANI Product Report");
  const [deckNotes, setDeckNotes] = useState("");
  const [slideIndex, setSlideIndex] = useState(0);
  const [deckAutoPlay, setDeckAutoPlay] = useState(true);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: "assistant", content: INITIAL_GREETING },
  ]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [newMemoryInput, setNewMemoryInput] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<EmailActionPayload | null>(
    null
  );
  const [sendingEmail, setSendingEmail] = useState(false);
  const [lastRetryText, setLastRetryText] = useState<string | null>(null);

  const audioLevelRef = useRef<number>(0);
  const frequencyDataRef = useRef<Uint8Array | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioRafRef = useRef<number>(0);
  const activeAudioElRef = useRef<HTMLAudioElement | null>(null);
  const synthWaveTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const mutedRef = useRef<boolean>(false);
  const handsFreeRef = useRef<boolean>(false);
  const loadingRef = useRef<boolean>(false);
  const speakingRef = useRef<boolean>(false);
  const restartTimerRef = useRef<number | null>(null);
  const startListeningLoopRef = useRef<() => void>(() => {});
  const firestoreChatsLoadedRef = useRef<boolean>(false);
  const greetedRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);

  // Separate Firestore Memory Vault (NEVER wiped on Clear Chat)
  useEffect(() => {
    const q = query(
      collection(db, "gani_memory"),
      orderBy("createdAt", "desc"),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: MemoryItem[] = snap.docs
          .map((d) => ({
            id: d.id,
            text: String(d.data()?.text || "").trim(),
            createdAt: d.data()?.createdAt,
          }))
          .filter((m) => m.text.length > 0);
        setMemories(list);
      },
      () => {
        // Ignore permission errors gracefully
      }
    );
    return () => unsub();
  }, []);

  // Sync shared verification state with GaniSecurityGate (never re-ask after login unlock)
  useEffect(() => {
    const syncVerified = () => {
      setVerified(isGaniSessionVerified());
    };

    syncVerified();
    window.addEventListener(AUTH_CHANGE_EVENT, syncVerified);
    window.addEventListener("storage", syncVerified);

    try {
      const savedChat = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (savedChat) {
        const parsed = JSON.parse(savedChat) as ChatMsg[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          const lastBot = parsed[parsed.length - 1];
          if (lastBot?.role === "assistant") setLiveBotCaption(lastBot.content);
        }
      }
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncVerified);
      window.removeEventListener("storage", syncVerified);
    };
  }, []);

  // Load recent chat history from Firestore `gani_chats` once
  useEffect(() => {
    if (firestoreChatsLoadedRef.current) return;
    firestoreChatsLoadedRef.current = true;
    const loadChats = async () => {
      try {
        const q = query(
          collection(db, "gani_chats"),
          orderBy("createdAt", "asc"),
          limit(40)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const loaded: ChatMsg[] = snap.docs
            .map((d) => {
              const data = d.data() as {
                role?: string;
                content?: string;
                visuals?: VisualCardItem[];
              };
              return {
                role:
                  data.role === "user"
                    ? ("user" as const)
                    : ("assistant" as const),
                content: String(data.content || ""),
                visuals: Array.isArray(data.visuals) ? data.visuals : undefined,
              };
            })
            .filter((m) => m.content.trim().length > 0);
          if (loaded.length > 0) {
            setMessages(loaded);
            const lastBot = loaded[loaded.length - 1];
            if (lastBot?.role === "assistant") {
              setLiveBotCaption(lastBot.content);
            }
          }
        }
      } catch {
        // Fallback silently to localStorage cache
      }
    };
    loadChats();
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CHAT_STORAGE_KEY,
        JSON.stringify(messages.slice(-40))
      );
    } catch {
      // ignore
    }
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!deckSlides || deckSlides.length <= 1 || !deckAutoPlay) return;
    const id = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % deckSlides.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [deckSlides, deckAutoPlay]);

  const persistChatMessage = useCallback(async (msg: ChatMsg) => {
    try {
      await addDoc(collection(db, "gani_chats"), {
        role: msg.role,
        content: msg.content,
        visuals: msg.visuals || [],
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore offline/rules errors
    }
  }, []);

  const saveMemoryFact = useCallback(async (fact: string) => {
    const clean = fact.trim();
    if (!clean) return;
    try {
      await addDoc(collection(db, "gani_memory"), {
        text: clean,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore offline/rules errors
    }
  }, []);

  const deleteMemoryFact = useCallback(async (id: string) => {
    try {
      await deleteDoc(doc(db, "gani_memory", id));
    } catch {
      // Ignore errors
    }
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (audioRafRef.current) {
      window.cancelAnimationFrame(audioRafRef.current);
      audioRafRef.current = 0;
    }
    if (synthWaveTimerRef.current !== null) {
      window.clearInterval(synthWaveTimerRef.current);
      synthWaveTimerRef.current = null;
    }
    audioLevelRef.current = 0;
    frequencyDataRef.current = null;
  }, []);

  const stopRecognitionOnly = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
    } catch {
      // ignore
    }
  }, []);

  const stopMicrophone = useCallback(
    (keepStreamForHandsFree = false) => {
      stopRecognitionOnly();
      if (!keepStreamForHandsFree && micStreamRef.current) {
        const tracks = micStreamRef.current.getTracks();
        for (let i = 0; i < tracks.length; i++) tracks[i].stop();
        micStreamRef.current = null;
      }
      if (!keepStreamForHandsFree) {
        setIsMicOn(false);
        stopAudioMeter();
      }
    },
    [stopAudioMeter, stopRecognitionOnly]
  );

  const stopSpeech = useCallback(() => {
    speakingRef.current = false;
    if (activeAudioElRef.current) {
      activeAudioElRef.current.pause();
      activeAudioElRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    stopAudioMeter();
  }, [stopAudioMeter]);

  const ensureAudioContext = useCallback(() => {
    const AudioCtx =
      window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const startAnalyserLoop = useCallback((analyser: AnalyserNode) => {
    const data = new Uint8Array(analyser.frequencyBinCount);
    let smooth = 0;
    const tick = () => {
      analyser.getByteFrequencyData(data);
      let sum = 0;
      const sampleCount = Math.min(data.length, 64);
      for (let i = 0; i < sampleCount; i++) sum += data[i];
      const avg = sum / Math.max(sampleCount * 255, 1);
      smooth += (Math.min(avg * 2.2, 1) - smooth) * 0.25;
      audioLevelRef.current = smooth;
      frequencyDataRef.current = data;
      audioRafRef.current = window.requestAnimationFrame(tick);
    };
    audioRafRef.current = window.requestAnimationFrame(tick);
  }, []);

  const startFallbackWave = useCallback(() => {
    if (synthWaveTimerRef.current !== null) {
      window.clearInterval(synthWaveTimerRef.current);
    }
    let phase = 0;
    synthWaveTimerRef.current = window.setInterval(() => {
      phase += 0.28;
      const env =
        0.38 + 0.32 * Math.sin(phase) + 0.18 * Math.sin(phase * 2.3);
      audioLevelRef.current = Math.max(0.15, Math.min(env, 0.95));
    }, 50);
  }, []);

  const resumeHandsFreeIfNeeded = useCallback(() => {
    if (handsFreeRef.current && !loadingRef.current && !speakingRef.current) {
      restartTimerRef.current = window.setTimeout(() => {
        if (
          handsFreeRef.current &&
          !loadingRef.current &&
          !speakingRef.current
        ) {
          startListeningLoopRef.current();
        }
      }, 600);
    }
  }, []);

  const speakText = useCallback(
    async (text: string) => {
      const spokenText = cleanTextForSpeech(text);
      if (mutedRef.current || !spokenText) {
        resumeHandsFreeIfNeeded();
        return;
      }
      stopRecognitionOnly();
      stopSpeech();
      speakingRef.current = true;
      setVoiceState("speaking");

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 12000);

      try {
        const res = await fetch("/api/gani/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: spokenText }),
          signal: controller.signal,
        });
        window.clearTimeout(timeout);

        if (res.ok && res.headers.get("content-type")?.includes("audio")) {
          setVoiceSource("hd");
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audio.preload = "auto";
          (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline =
            true;
          activeAudioElRef.current = audio;

          const finishPlayback = () => {
            URL.revokeObjectURL(url);
            if (activeAudioElRef.current === audio) {
              activeAudioElRef.current = null;
            }
            speakingRef.current = false;
            stopAudioMeter();
            setVoiceState("standby");
            resumeHandsFreeIfNeeded();
          };

          audio.onended = finishPlayback;
          audio.onerror = finishPlayback;

          let hookedAnalyser = false;
          const ctx = ensureAudioContext();
          if (ctx) {
            try {
              const src = ctx.createMediaElementSource(audio);
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 128;
              analyser.smoothingTimeConstant = 0.8;
              src.connect(analyser);
              analyser.connect(ctx.destination);
              analyserRef.current = analyser;
              startAnalyserLoop(analyser);
              hookedAnalyser = true;
            } catch {
              hookedAnalyser = false;
            }
          }

          if (!hookedAnalyser) {
            startFallbackWave();
          }

          await audio.play();
          return;
        }
      } catch {
        window.clearTimeout(timeout);
        // fallback for this utterance only
      }

      setVoiceSource("web");
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        speakingRef.current = false;
        setVoiceState("standby");
        resumeHandsFreeIfNeeded();
        return;
      }

      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(spokenText);
        const voices = synth.getVoices();
        const isNotFemale = (name: string) =>
          !/female|zira|susan|heera|neerja|veena|kalpana|priya|aditi|raveena|samantha|victoria|karen|tessa|fiona/i.test(
            name
          );
        const preferred =
          voices.find(
            (v) =>
              /en-in/i.test(v.lang) &&
              /male|ravi|prabhat|rishab|google/i.test(v.name) &&
              isNotFemale(v.name)
          ) ||
          voices.find(
            (v) =>
              /male|david|mark|daniel|george|google uk english male/i.test(
                v.name
              ) && isNotFemale(v.name)
          ) ||
          voices.find((v) => /en-in/i.test(v.lang) && isNotFemale(v.name)) ||
          voices.find((v) => /en/i.test(v.lang) && isNotFemale(v.name)) ||
          voices[0];

        if (preferred) utter.voice = preferred;
        utter.lang = preferred?.lang || "en-IN";
        utter.rate = 1.0;
        utter.pitch = 0.94;

        utter.onstart = () => {
          setVoiceState("speaking");
          startFallbackWave();
        };
        utter.onend = () => {
          speakingRef.current = false;
          stopAudioMeter();
          setVoiceState("standby");
          resumeHandsFreeIfNeeded();
        };
        utter.onerror = () => {
          speakingRef.current = false;
          stopAudioMeter();
          setVoiceState("standby");
          resumeHandsFreeIfNeeded();
        };

        synth.speak(utter);
      } catch {
        speakingRef.current = false;
        stopAudioMeter();
        setVoiceState("standby");
        resumeHandsFreeIfNeeded();
      }
    },
    [
      ensureAudioContext,
      resumeHandsFreeIfNeeded,
      startAnalyserLoop,
      startFallbackWave,
      stopAudioMeter,
      stopRecognitionOnly,
      stopSpeech,
    ]
  );

  // REAL Email Dispatch via /api/orders/notify (ZERO fake replies!)
  const dispatchRealEmail = useCallback(
    async (payload: EmailActionPayload) => {
      setSendingEmail(true);
      try {
        const res = await fetch("/api/orders/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: payload.event || "CUSTOM_REPLY",
            to: payload.to,
            customerName: payload.customerName || "Customer",
            orderId: payload.orderId || undefined,
            customSubject: payload.subject || "Update from LENKA STORES",
            customMessage: payload.message || "",
          }),
        });
        const json = await res.json();
        setPendingEmail(null);

        if (res.ok && json.ok) {
          const confirmMsg = `Email really sent from lenkaventures26@gmail.com to ${payload.to}. Subject: ${json.subject || payload.subject || "Update"}. Expected inbox arrival is about 5 to 15 seconds. You can view it anytime in Mail Center.`;
          const botMsg: ChatMsg = { role: "assistant", content: confirmMsg };
          setMessages((prev) => [...prev, botMsg]);
          persistChatMessage(botMsg);
          setLiveBotCaption(confirmMsg);
          await speakText(confirmMsg);
        } else {
          const errDetail =
            json.error || json.reason || `HTTP ${res.status} error`;
          const failMsg = `Email could NOT be sent to ${payload.to}. Reason: ${errDetail}. Please check MAIL_SCRIPT_URL and MAIL_WEBHOOK_SECRET in Vercel.`;
          const botMsg: ChatMsg = { role: "assistant", content: failMsg };
          setMessages((prev) => [...prev, botMsg]);
          persistChatMessage(botMsg);
          setLiveBotCaption(failMsg);
          setErrorMsg(failMsg);
          setVoiceState("error");
        }
      } catch (err) {
        setPendingEmail(null);
        const failMsg = `Network error while sending email to ${payload.to}: ${
          err instanceof Error ? err.message : "Unknown error"
        }`;
        const botMsg: ChatMsg = { role: "assistant", content: failMsg };
        setMessages((prev) => [...prev, botMsg]);
        persistChatMessage(botMsg);
        setLiveBotCaption(failMsg);
        setErrorMsg(failMsg);
        setVoiceState("error");
      } finally {
        setSendingEmail(false);
      }
    },
    [persistChatMessage, speakText]
  );

  // Auto-speak exact greeting (Security Check when locked, Briefing when verified)
  useEffect(() => {
    if (!panelOpen || greetedRef.current || mutedRef.current) return;
    greetedRef.current = true;
    const isNowVerified = verified || isGaniSessionVerified();
    const line = isNowVerified
      ? buildMorningBriefing(storeSnapshot)
      : INITIAL_GREETING;
    setLiveBotCaption(line);
    speakText(line);
  }, [panelOpen, speakText, storeSnapshot, verified]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deckSlides) {
          setDeckSlides(null);
          return;
        }
        if (memoryDrawerOpen) {
          setMemoryDrawerOpen(false);
          return;
        }
        if (voiceOverlayOpen) {
          setHandsFree(false);
          stopMicrophone(false);
          stopSpeech();
          setVoiceOverlayOpen(false);
          setVoiceState("standby");
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "g") {
        e.preventDefault();
        setPanelOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    deckSlides,
    memoryDrawerOpen,
    setPanelOpen,
    voiceOverlayOpen,
    stopMicrophone,
    stopSpeech,
  ]);

  useEffect(() => {
    return () => {
      handsFreeRef.current = false;
      stopMicrophone(false);
      stopSpeech();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopMicrophone, stopSpeech]);

  const openPresentation = (
    slides: VisualCardItem[],
    notes: string,
    title = "LENKA STORES · Product Presentation"
  ) => {
    if (!slides || slides.length === 0) return;
    setDeckTitle(title);
    setDeckNotes(notes);
    setDeckSlides(slides);
    setSlideIndex(0);
    setDeckAutoPlay(true);
  };

  const processMessage = useCallback(
    async (rawText: string, skipConfirm = false) => {
      const text = rawText.trim();
      if (!text || loading || sendingEmail) return;

      const isCurrentlyVerified = verified || isGaniSessionVerified();

      // If Boss says "ok send it" while a real drafted email is waiting, send it directly!
      if (isCurrentlyVerified && pendingEmail && EMAIL_CONFIRM_PATTERN.test(text)) {
        const userMsg: ChatMsg = { role: "user", content: text };
        setMessages((prev) => [...prev, userMsg]);
        persistChatMessage(userMsg);
        setInput("");
        await dispatchRealEmail(pendingEmail);
        return;
      }

      if (isCurrentlyVerified && !skipConfirm && DESTRUCTIVE_PATTERN.test(text)) {
        setPendingConfirm(text);
        setVoiceState("standby");
        return;
      }

      const wantsPresentation = PRESENTATION_TRIGGER.test(text);

      setErrorMsg(null);
      setLastRetryText(text);
      setLiveUserCaption(text);
      setInput("");

      const userMsg: ChatMsg = { role: "user", content: text };
      setMessages((prev) => [...prev, userMsg]);
      persistChatMessage(userMsg);

      if (!isCurrentlyVerified) {
        const lower = text.toLowerCase();
        const isBoss = BOSS_ALIASES.some((alias) => lower.includes(alias));
        if (isBoss) {
          setVerified(true);
          try {
            window.sessionStorage.setItem(VERIFIED_STORAGE_KEY, "1");
            window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
          } catch {
            // ignore
          }
          const briefing = buildMorningBriefing(storeSnapshot);
          const botMsg: ChatMsg = { role: "assistant", content: briefing };
          setMessages((prev) => [...prev, botMsg]);
          persistChatMessage(botMsg);
          setLiveBotCaption(briefing);
          speakText(briefing);
        } else {
          const denied =
            "Access denied. Security check failed. Please state your full name, Boss.";
          const botMsg: ChatMsg = { role: "assistant", content: denied };
          setMessages((prev) => [...prev, botMsg]);
          persistChatMessage(botMsg);
          setLiveBotCaption(denied);
          setVoiceState("error");
          setErrorMsg("Security check failed. Say your full name.");
          speakText(denied);
        }
        return;
      }

      setLoading(true);
      setVoiceState("thinking");
      if (wantsPresentation) setPreparingReport(true);

      try {
        const res = await fetch("/api/gani/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            answerMode: detectSmartAnswerMode(text),
            history: messages.slice(-10).map((m) => ({
              role: m.role,
              content: m.content,
            })),
            memoriesList: memories.map((m) => m.text).slice(0, 40),
            activeSection,
            storeSnapshot,
          }),
        });

        if (!res.ok) throw new Error(`Server returned ${res.status}`);

        const data = (await res.json()) as {
          reply?: string;
          text?: string;
          message?: string;
          error?: string;
          visualCards?: VisualCardItem[];
          navigateTab?: string | null;
          sendEmail?: EmailActionPayload | null;
        };

        const rawReply =
          data.reply || data.text || data.message || data.error || "";
        if (!rawReply) throw new Error("Empty response from GANI");

        const parsed = parseAssistantPayload(rawReply);
        const cleanText = parsed.cleanText;
        const visuals =
          Array.isArray(data.visualCards) && data.visualCards.length > 0
            ? data.visualCards
            : parsed.visuals;
        const navigateTab = data.navigateTab || parsed.navigateTab;
        const emailAction = data.sendEmail || parsed.sendEmail;

        if (parsed.memoryFacts.length > 0) {
          for (let i = 0; i < parsed.memoryFacts.length; i++) {
            saveMemoryFact(parsed.memoryFacts[i]);
          }
        }

        const botMsg: ChatMsg = {
          role: "assistant",
          content: cleanText,
          visuals,
        };
        setMessages((prev) => [...prev, botMsg]);
        persistChatMessage(botMsg);
        setLiveBotCaption(cleanText);

        if (emailAction && emailAction.to) {
          if (EMAIL_CONFIRM_PATTERN.test(text)) {
            setLoading(false);
            setPreparingReport(false);
            await dispatchRealEmail(emailAction);
            return;
          } else {
            setPendingEmail(emailAction);
          }
        }

        if (wantsPresentation && visuals.length > 0) {
          openPresentation(visuals, cleanText);
        }

        if (navigateTab) {
          if (onNavigateTab) onNavigateTab(navigateTab);
          else if (onNavigate) onNavigate(navigateTab);
        }

        setLoading(false);
        setPreparingReport(false);
        await speakText(cleanText);
      } catch (err: any) {
        setLoading(false);
        setPreparingReport(false);
        const msg = err?.message || "Connection failed. Please retry.";
        setErrorMsg(msg);
        setVoiceState("error");
        resumeHandsFreeIfNeeded();
      }
    },
    [
      activeSection,
      dispatchRealEmail,
      loading,
      memories,
      messages,
      onNavigate,
      onNavigateTab,
      pendingEmail,
      persistChatMessage,
      resumeHandsFreeIfNeeded,
      saveMemoryFact,
      sendingEmail,
      speakText,
      storeSnapshot,
      verified,
    ]
  );

  // Non-stop Alexa-style continuous recognition
  const startRecognitionLoop = useCallback(async () => {
    if (speakingRef.current || loadingRef.current) return;
    stopRecognitionOnly();
    setErrorMsg(null);

    try {
      const SpeechRec =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;

      if (!SpeechRec) {
        setVoiceState("error");
        setErrorMsg("Speech-to-text unsupported in this browser. Type below.");
        return;
      }

      const rec = new SpeechRec();
      rec.lang = "en-IN";
      rec.interimResults = true;
      rec.continuous = true;

      let bufferedText = "";

      const flushBuffer = () => {
        const toSend = bufferedText.trim();
        bufferedText = "";
        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        if (toSend && !speakingRef.current && !loadingRef.current) {
          stopRecognitionOnly();
          processMessage(toSend);
        }
      };

      rec.onresult = (event: any) => {
        if (speakingRef.current || loadingRef.current) return;
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            bufferedText += " " + piece;
          } else {
            interim += piece;
          }
        }
        const preview = (bufferedText + " " + interim).trim();
        setLiveUserCaption(preview);

        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
        }
        silenceTimerRef.current = window.setTimeout(flushBuffer, 1500);
      };

      rec.onerror = (evt: any) => {
        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        if (evt?.error === "no-speech" && handsFreeRef.current) {
          return;
        }
        if (!handsFreeRef.current) {
          stopMicrophone(false);
          setVoiceState("error");
          setErrorMsg("Microphone error or blocked. Type below.");
        }
      };

      rec.onend = () => {
        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        if (
          handsFreeRef.current &&
          !speakingRef.current &&
          !loadingRef.current
        ) {
          resumeHandsFreeIfNeeded();
        } else if (!handsFreeRef.current) {
          setIsMicOn(false);
          setVoiceState("standby");
        }
      };

      recognitionRef.current = rec;
      rec.start();
      setIsMicOn(true);
      setVoiceState("listening");
    } catch {
      setHandsFree(false);
      stopMicrophone(false);
      setVoiceState("error");
      setErrorMsg("Mic blocked or unavailable. Use text input below.");
    }
  }, [
    processMessage,
    resumeHandsFreeIfNeeded,
    stopMicrophone,
    stopRecognitionOnly,
  ]);

  useEffect(() => {
    startListeningLoopRef.current = () => {
      startRecognitionLoop();
    };
  }, [startRecognitionLoop]);

  const toggleMic = useCallback(async () => {
    if (isMicOn && !handsFree) {
      stopMicrophone(false);
      setVoiceState("standby");
      return;
    }
    if (handsFree) {
      setHandsFree(false);
      stopMicrophone(false);
      setVoiceState("standby");
      return;
    }
    stopSpeech();
    await startRecognitionLoop();
  }, [handsFree, isMicOn, startRecognitionLoop, stopMicrophone, stopSpeech]);

  const toggleHandsFree = useCallback(async () => {
    if (handsFree) {
      setHandsFree(false);
      stopMicrophone(false);
      setVoiceState("standby");
      return;
    }
    setHandsFree(true);
    stopSpeech();
    await startRecognitionLoop();
  }, [handsFree, startRecognitionLoop, stopMicrophone, stopSpeech]);

  // Clear Chat ONLY deletes `gani_chats` — `gani_memory` & verified session stay 100% intact!
  const clearChat = async () => {
    stopSpeech();
    const isNowVerified = verified || isGaniSessionVerified();
    const resetText = isNowVerified
      ? "Chat cleared. Your Memory Vault is safe. How can I help you, Boss?"
      : INITIAL_GREETING;
    setMessages([{ role: "assistant", content: resetText }]);
    setLiveBotCaption(resetText);
    setLiveUserCaption("");
    setErrorMsg(null);
    setPendingEmail(null);
    setPreparingReport(false);
    setVoiceState("standby");
    try {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
    try {
      const snap = await getDocs(collection(db, "gani_chats"));
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch {
      // ignore
    }
  };

  const exportChatMarkdown = () => {
    const lines = [
      `# GANI Conversation Export`,
      `Date: ${new Date().toLocaleString("en-IN")}`,
      ``,
    ];
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      lines.push(
        `### ${m.role === "user" ? "Boss" : "GANI"}\n${m.content}\n`
      );
    }
    const blob = new Blob([lines.join("\n")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gani-chat-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusText = sendingEmail
    ? "Sending email via lenkaventures26@gmail.com..."
    : preparingReport
      ? "Preparing presentation..."
      : handsFree && voiceState === "listening"
        ? "Hands-Free · Listening..."
        : voiceState === "listening"
          ? "Listening..."
          : voiceState === "thinking"
            ? "Thinking..."
            : voiceState === "speaking"
              ? "Speaking..."
              : voiceState === "error"
                ? errorMsg || "Something went wrong."
                : handsFree
                  ? "Hands-Free Ready"
                  : "Standby";

  const statusDotColor =
    voiceState === "listening"
      ? "bg-[#FFD166]"
      : voiceState === "thinking"
        ? "bg-[#AA6EFF]"
        : voiceState === "speaking"
          ? "bg-[#FF9F1C]"
          : voiceState === "error"
            ? "bg-[#FF4D4F]"
            : "bg-[#FF8C1A]";

  return (
    <>
      {/* Bottom-Right Floating Pill/Orb (Never overlaps admin cards!) */}
      {!panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          title="Open GANI (Ctrl+G)"
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5 rounded-full border border-[var(--admin-border-strong)] bg-[var(--admin-surface)] px-4 py-2.5 text-xs font-bold text-[var(--admin-text)] shadow-xl transition hover:scale-[1.03]"
        >
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF8C1A] opacity-60" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-[#FF8C1A]" />
          </span>
          <span className="tracking-wider">GANI</span>
        </button>
      )}

      {/* Main Slide Panel — Clean Normal Website/Admin Slate Theme */}
      <aside
        className={`fixed top-0 right-0 z-40 h-screen w-full sm:w-[440px] lg:w-[480px] flex flex-col border-l border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-text)] shadow-2xl transition-transform duration-300 ease-out ${
          panelOpen ? "translate-x-0" : "translate-x-full pointer-events-none"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--admin-border)] bg-[var(--admin-surface)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`h-2.5 w-2.5 rounded-full ${statusDotColor} shrink-0`}
            />
            <div className="truncate">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold tracking-[0.14em] text-[var(--admin-text)]">
                  GANI
                </span>
                <span className="rounded-md px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]">
                  {voiceSource === "hd" ? "HD Voice" : "Web Voice"}
                </span>
              </div>
              <div className="text-[11px] text-[var(--admin-muted)] truncate">
                {verified
                  ? "Boss Verified · Lenka Vardhan Sai"
                  : "Security Check Required"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMemoryDrawerOpen((prev) => !prev)}
              title="Memory Vault (Separate from Chat)"
              className={`relative rounded-lg p-1.5 transition ${
                memoryDrawerOpen
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                  : "text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
              }`}
            >
              <Brain className="h-4 w-4" />
              {memories.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[var(--admin-accent)] px-1 text-[8px] font-bold text-[var(--admin-accent-text)]">
                  {memories.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={exportChatMarkdown}
              title="Export Chat (Markdown)"
              className="rounded-lg p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)] transition"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setVoiceOverlayOpen(true)}
              title="Full-Screen Voice Mode"
              className="rounded-lg p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)] transition"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (!muted) stopSpeech();
                setMuted((m) => !m);
              }}
              title={muted ? "Unmute" : "Mute"}
              className="rounded-lg p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)] transition"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-500" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={clearChat}
              title="Clear Chat Only (Memories Stay Safe)"
              className="rounded-lg p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-rose-500 transition"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              title="Minimize to Corner Orb (Ctrl+G)"
              className="rounded-lg p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)] transition"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Fixed Top TV Display Screen — ORANGE ONLY inside sphere + waveform */}
        <div className="relative shrink-0 bg-[var(--admin-surface)] border-b border-[var(--admin-border)] px-3 pt-3 pb-2.5">
          <div className="relative rounded-2xl border border-[var(--admin-border-strong)] bg-[#050507] overflow-hidden">
            <GaniVoiceSphere
              state={voiceState}
              audioLevelRef={audioLevelRef}
              frequencyDataRef={frequencyDataRef}
              compact
            />
            <div className="flex items-center justify-between px-4 pb-2.5 pt-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-slate-300 truncate max-w-[68%]">
                {(preparingReport || sendingEmail) && (
                  <Loader2 className="h-3 w-3 animate-spin text-[#FF8C1A]" />
                )}
                {statusText}
              </span>
              {voiceState === "error" && lastRetryText && (
                <button
                  type="button"
                  onClick={() => processMessage(lastRetryText)}
                  className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2.5 py-0.5 text-rose-300 hover:bg-rose-500/30"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleHandsFree}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                handsFree
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
              }`}
            >
              <Radio className="h-3 w-3" />
              {handsFree ? "Hands-Free ON" : "Hands-Free OFF"}
            </button>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => processMessage(chip)}
                className="shrink-0 rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--admin-text)] hover:border-[var(--admin-border-strong)] hover:opacity-90 transition"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Memory Vault Drawer */}
        {memoryDrawerOpen && (
          <div className="mx-3 mt-2.5 rounded-xl border border-[var(--admin-border-strong)] bg-[var(--admin-surface-2)] p-3 space-y-2.5 max-h-[220px] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--admin-text)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--admin-muted)]" />
                Permanent Memory Vault ({memories.length})
              </div>
              <button
                type="button"
                onClick={() => setMemoryDrawerOpen(false)}
                className="text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-[10px] text-[var(--admin-muted)]">
              Clearing chat does NOT delete these facts.
            </p>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newMemoryInput}
                onChange={(e) => setNewMemoryInput(e.target.value)}
                placeholder="Add permanent rule or fact..."
                className="flex-1 min-w-0 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-[11px] text-[var(--admin-text)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newMemoryInput.trim()) return;
                  saveMemoryFact(newMemoryInput.trim());
                  setNewMemoryInput("");
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--admin-accent)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--admin-accent-text)]"
              >
                <Plus className="h-3 w-3" />
                Save
              </button>
            </div>
            <div className="space-y-1.5">
              {memories.length === 0 ? (
                <p className="text-[11px] text-[var(--admin-muted)] italic">
                  No saved facts yet.
                </p>
              ) : (
                memories.map((mem) => (
                  <div
                    key={mem.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="text-[var(--admin-text)] leading-snug">
                      {mem.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteMemoryFact(mem.id)}
                      className="shrink-0 text-[var(--admin-muted)] hover:text-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {preparingReport && (
          <div className="mx-3 mt-2.5 flex items-center gap-2.5 rounded-xl border border-[var(--admin-border-strong)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs text-[var(--admin-text)]">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            <span>Preparing presentation with live product visuals...</span>
          </div>
        )}

        {/* REAL EMAIL CONFIRMATION CARD */}
        {pendingEmail && (
          <div className="mx-3 mt-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-[var(--admin-text)] space-y-2">
            <div className="flex items-start gap-2">
              <Mail className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
              <div className="flex-1 min-w-0 space-y-1">
                <p className="font-bold text-emerald-600 dark:text-emerald-400">
                  Ready to Send via lenkaventures26@gmail.com
                </p>
                <p className="text-[11px] truncate">
                  <strong>To:</strong> {pendingEmail.to}
                </p>
                <p className="text-[11px] truncate">
                  <strong>Subject:</strong>{" "}
                  {pendingEmail.subject || "Update from LENKA STORES"}
                </p>
                <p className="text-[10.5px] text-[var(--admin-muted)]">
                  Inbox arrival: ~5–15 seconds • Saved in Mail Center
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={sendingEmail}
                    onClick={() => dispatchRealEmail(pendingEmail)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {sendingEmail ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Send className="h-3 w-3" />
                    )}
                    Confirm &amp; Send
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingEmail(null)}
                    className="cursor-pointer rounded-md border border-[var(--admin-border)] px-3 py-1.5 text-[11px] text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {pendingConfirm && (
          <div className="mx-3 mt-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-[var(--admin-text)]">
            <div className="flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold">Confirm action?</p>
                <p className="text-[11px] text-[var(--admin-muted)] truncate mt-0.5">
                  &ldquo;{pendingConfirm}&rdquo;
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const cmd = pendingConfirm;
                      setPendingConfirm(null);
                      processMessage(cmd, true);
                    }}
                    className="rounded-md bg-[var(--admin-accent)] px-3 py-1 text-[11px] font-semibold text-[var(--admin-accent-text)]"
                  >
                    Yes, proceed
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className="rounded-md border border-[var(--admin-border)] px-3 py-1 text-[11px] text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Chat Feed — Clean Formatted Text */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5 bg-[var(--admin-surface)]">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  m.role === "user"
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)] font-medium whitespace-pre-wrap"
                    : "bg-[var(--admin-surface-2)] border border-[var(--admin-border)] text-[var(--admin-text)] space-y-0.5"
                }`}
              >
                {m.role === "assistant"
                  ? renderCleanMessage(m.content)
                  : m.content}
              </div>

              {m.visuals && m.visuals.length > 0 && (
                <div className="mt-2.5 w-full space-y-2">
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {m.visuals.map((card, cIdx) => (
                      <div
                        key={`${idx}-${cIdx}`}
                        onClick={() =>
                          openPresentation(m.visuals || [], m.content)
                        }
                        className="w-[175px] shrink-0 cursor-pointer overflow-hidden rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] hover:border-[var(--admin-border-strong)] transition"
                      >
                        <div className="aspect-square w-full bg-[var(--admin-surface)] overflow-hidden">
                          <img
                            src={buildImageUrl(card, cIdx)}
                            alt={card.title}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="p-2.5">
                          <div className="text-xs font-semibold text-[var(--admin-text)] truncate">
                            {card.title}
                          </div>
                          {card.subtitle && (
                            <div className="text-[11px] text-[var(--admin-muted)] truncate mt-0.5">
                              {card.subtitle}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => openPresentation(m.visuals || [], m.content)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-[11px] font-semibold text-[var(--admin-text)] hover:border-[var(--admin-border-strong)] transition"
                  >
                    <Presentation className="h-3.5 w-3.5" />
                    Play Full-Screen Presentation
                  </button>
                </div>
              )}
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            processMessage(input);
          }}
          className="shrink-0 border-t border-[var(--admin-border)] bg-[var(--admin-surface)] p-3 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleMic}
            title={isMicOn ? "Stop Mic" : "Start Mic"}
            className={`shrink-0 rounded-xl p-2.5 border transition ${
              isMicOn
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
            }`}
          >
            {isMicOn ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              verified
                ? "Ask GANI anything (store or world)..."
                : "Enter full name to verify..."
            }
            className="flex-1 min-w-0 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3.5 py-2.5 text-xs text-[var(--admin-text)] placeholder:text-[var(--admin-muted)] focus:border-[var(--admin-border-strong)] focus:outline-none"
          />

          <button
            type="submit"
            disabled={loading || sendingEmail || !input.trim()}
            className="shrink-0 rounded-xl bg-[var(--admin-accent)] p-2.5 text-[var(--admin-accent-text)] disabled:opacity-40 hover:opacity-90 transition"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </aside>

      {/* Full-Screen Voice Overlay */}
      {voiceOverlayOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="GANI Voice Interface"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#050507] text-slate-100 px-4 py-6 sm:py-8"
        >
          <div className="w-full max-w-4xl flex items-center justify-between">
            <div className="text-sm sm:text-base font-semibold tracking-[0.22em] text-slate-200 uppercase">
              GANI · Lenka Stores
            </div>
            <button
              type="button"
              onClick={() => {
                setHandsFree(false);
                stopMicrophone(false);
                stopSpeech();
                setVoiceOverlayOpen(false);
                setVoiceState("standby");
              }}
              className="rounded-full border border-slate-700 bg-slate-900 p-2.5 text-slate-200 hover:border-slate-500 transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 w-full flex flex-col items-center justify-center min-h-0">
            <GaniVoiceSphere
              state={voiceState}
              audioLevelRef={audioLevelRef}
              frequencyDataRef={frequencyDataRef}
            />
            <div className="mt-4 w-full max-w-xl text-center space-y-2 px-2">
              {liveUserCaption && (
                <p className="text-xs sm:text-sm text-amber-300 truncate">
                  You: {liveUserCaption}
                </p>
              )}
              <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed">
                {cleanTextForSpeech(liveBotCaption)}
              </p>
            </div>
          </div>

          <div className="w-full max-w-xl flex flex-col items-center gap-3">
            <div className="flex items-center gap-3">
              <span className={`h-2 w-2 rounded-full ${statusDotColor}`} />
              <span className="text-xs uppercase tracking-[0.18em] text-slate-300">
                {statusText}
              </span>
            </div>

            <div className="flex items-center gap-3 w-full">
              <button
                type="button"
                onClick={toggleHandsFree}
                className={`shrink-0 rounded-full p-3.5 transition ${
                  handsFree || isMicOn
                    ? "bg-emerald-500 text-slate-950"
                    : "border border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500"
                }`}
              >
                {handsFree || isMicOn ? (
                  <MicOff className="h-5 w-5" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  processMessage(input);
                }}
                className="flex-1 flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type if mic is blocked..."
                  className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || sendingEmail || !input.trim()}
                  className="rounded-full bg-slate-100 p-2 text-slate-950 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  if (!muted) stopSpeech();
                  setMuted((m) => !m);
                }}
                className="shrink-0 rounded-full border border-slate-700 bg-slate-900 p-3.5 text-slate-200 hover:border-slate-500 transition"
              >
                {muted ? (
                  <VolumeX className="h-5 w-5 text-rose-400" />
                ) : (
                  <Volume2 className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Presentation Deck Modal */}
      {deckSlides && deckSlides.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 backdrop-blur-sm p-4 sm:p-8"
        >
          <div className="w-full max-w-4xl rounded-3xl border border-slate-700 bg-[#0d1015] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#090b0f]">
              <div className="flex items-center gap-2.5">
                <Presentation className="h-5 w-5 text-slate-200" />
                <div>
                  <div className="text-sm font-bold tracking-wider text-slate-100">
                    {deckTitle}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Slide {slideIndex + 1} of {deckSlides.length}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeckAutoPlay((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:border-slate-500"
                >
                  {deckAutoPlay ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" /> Auto-Play
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDeckSlides(null)}
                  className="rounded-full border border-slate-700 p-2 text-slate-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 items-center">
              <div className="aspect-square w-full max-w-[360px] mx-auto rounded-2xl border border-slate-800 bg-[#050608] overflow-hidden">
                <img
                  src={buildImageUrl(deckSlides[slideIndex], slideIndex)}
                  alt={deckSlides[slideIndex].title}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="space-y-4">
                <span className="inline-block rounded-full bg-slate-800 border border-slate-700 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-slate-200">
                  Featured Concept #{slideIndex + 1}
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-white leading-tight">
                  {deckSlides[slideIndex].title}
                </h2>
                <p className="text-sm text-slate-300 font-medium">
                  {deckSlides[slideIndex].subtitle}
                </p>
                {deckNotes && (
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-5 border-l-2 border-slate-600 pl-3">
                    {cleanTextForSpeech(deckNotes)}
                  </p>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex(
                        (prev) =>
                          (prev - 1 + deckSlides.length) % deckSlides.length
                      )
                    }
                    className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex((prev) => (prev + 1) % deckSlides.length)
                    }
                    className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-white"
                  >
                    Next Slide
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
