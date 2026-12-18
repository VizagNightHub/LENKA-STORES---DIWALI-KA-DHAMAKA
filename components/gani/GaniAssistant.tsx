"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from "firebase/firestore";
import {
  Bell,
  Bot,
  Lock,
  Mic,
  MicOff,
  Minimize2,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { db } from "@/lib/firebase";
import { GANI_CONFIG, GaniDashboardContext } from "@/lib/gani/config";
import {
  isSpeechRecognitionSupported,
  speakAsGani,
  startListeningOnce,
  stopGaniVoice,
} from "@/lib/gani/voice";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

interface ReminderDoc {
  id: string;
  text: string;
  done?: boolean;
  createdAt?: number;
}

interface GaniAssistantProps {
  context?: GaniDashboardContext;
  onNavigateTab?: (tab: string) => void;
}

function isBossMatch(input: string): boolean {
  const normalized = input.toLowerCase().replace(/[^a-z\s]/g, " ").trim();
  if (!normalized) return false;
  for (let i = 0; i < GANI_CONFIG.bossAliases.length; i++) {
    const alias = GANI_CONFIG.bossAliases[i];
    if (normalized.includes(alias)) return true;
  }
  return false;
}

export function GaniAssistant({ context, onNavigateTab }: GaniAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isBossVerified, setIsBossVerified] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "te-IN">("en-IN");
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [input, setInput] = useState("");
  const [reminders, setReminders] = useState<ReminderDoc[]>([]);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Hey Mister! Nenu GANI — LENKA STORES AI Executive Officer. Security check kosam mee name cheppandi (type or mic).",
    },
  ]);

  const stopListenRef = useRef<(() => void) | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Track lastAdminSeenAt to reset the 3-hour inactivity timer
  useEffect(() => {
    try {
      setDoc(
        doc(db, "gani_state", "admin_activity"),
        {
          lastAdminSeenAtMs: Date.now(),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      ).catch(() => {});
    } catch {
      // ignore if offline
    }
  }, []);

  // Load live Boss reminders from Firestore
  useEffect(() => {
    try {
      const q = query(
        collection(db, "gani_reminders"),
        orderBy("createdAt", "desc")
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          const rows: ReminderDoc[] = [];
          snap.forEach((d) => {
            const data = d.data();
            if (!data?.done) {
              rows.push({
                id: d.id,
                text: String(data?.text || ""),
                done: Boolean(data?.done),
                createdAt: Number(data?.createdAt || 0),
              });
            }
          });
          setReminders(rows);
        },
        () => {}
      );
      return () => unsub();
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isOpen]);

  const say = (text: string) => {
    if (!voiceEnabled) return;
    setIsSpeaking(true);
    speakAsGani(text, {
      lang: voiceLang,
      onEnd: () => setIsSpeaking(false),
    });
  };

  const buildBriefingLine = (): string => {
    const pendingUtr = context?.pendingUtrCount ?? 0;
    const lowStock = context?.lowStockItems?.length ?? 0;
    const revenue = context?.collectedRevenue ?? 0;
    const remCount = reminders.length;
    return `Ha Boss! Welcome back ${GANI_CONFIG.bossName}. Live status: Revenue ₹${revenue}, Pending UTRs: ${pendingUtr}, Low Stock items: ${lowStock}, Active Reminders: ${remCount}. Em cheymantaru Boss?`;
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isLoading) return;

    const nextUserMsg: ChatMsg = { role: "user", content: text };
    setMessages((prev) => [...prev, nextUserMsg]);
    setInput("");

    // Step 1: Boss Verification Gate (Voice or Text)
    if (!isBossVerified) {
      if (isBossMatch(text)) {
        setIsBossVerified(true);
        const welcome = buildBriefingLine();
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: welcome },
        ]);
        say(welcome);
      } else {
        const deny =
          "Sorry, meeru maa Boss kaadhu. LENKA STORES access locked undhi. Please verify Boss name.";
        setMessages((prev) => [...prev, { role: "assistant", content: deny }]);
        say(deny);
      }
      return;
    }

    // Step 2: Authenticated Boss -> Call GANI 24/7 Cloud Brain
    setIsLoading(true);
    try {
      const mergedContext: GaniDashboardContext = {
        ...context,
        pendingReminders: reminders.map((r) => r.text),
      };

      const res = await fetch("/api/gani/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: messages.slice(-6),
          context: mergedContext,
        }),
      });

      const data = await res.json();
      const reply =
        data?.reply ||
        data?.error ||
        "Sorry Boss, ipudu connection issue undhi. Oka sari malli try cheyandi.";

      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
      say(reply);

      // Handle Navigation Command
      if (data?.navigateTo && onNavigateTab) {
        onNavigateTab(String(data.navigateTo));
      }

      // Save Reminder to Firestore
      if (data?.reminderText) {
        addDoc(collection(db, "gani_reminders"), {
          text: String(data.reminderText),
          done: false,
          createdAt: Date.now(),
        }).catch(() => {});
      }
    } catch {
      const errReply =
        "Boss, server reach avvaledhu. Internet check chesi malli try cheyandi.";
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: errReply },
      ]);
      say(errReply);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleMic = () => {
    if (isListening) {
      stopListenRef.current?.();
      setIsListening(false);
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "Boss, ee browser lo mic support ledhu (Chrome / Edge use cheyandi). Text lo type cheyandi — same power!",
        },
      ]);
      return;
    }

    stopGaniVoice();
    setIsSpeaking(false);
    setIsListening(true);
    setIsOpen(true);

    stopListenRef.current = startListeningOnce({
      lang: voiceLang,
      onResult: (transcript) => {
        setIsListening(false);
        sendMessage(transcript);
      },
      onError: () => setIsListening(false),
      onEnd: () => setIsListening(false),
    });
  };

  const hasAlerts =
    (context?.pendingUtrCount ?? 0) > 0 ||
    (context?.lowStockItems?.length ?? 0) > 0;

  // Smart Hide Pill (Minimized corner button)
  if (!isOpen) {
    return (
      <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2">
        <button
          type="button"
          onClick={toggleMic}
          title="Speak to GANI"
          className={`h-11 w-11 rounded-full flex items-center justify-center border shadow-xl transition-all ${
            isListening
              ? "bg-red-600 border-red-300 text-white animate-pulse"
              : "bg-[#1A1322]/95 border-[#472847] text-[#E9D5FF] hover:border-[#C084FC]"
          }`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className={`group flex items-center gap-2.5 rounded-full px-4 py-2.5 border backdrop-blur-md shadow-[0_12px_35px_rgba(0,0,0,0.55)] transition-all hover:scale-[1.03] ${
            hasAlerts
              ? "bg-[#2E1A2E]/95 border-[#FFD54A]/70 text-[#F8F6FA]"
              : "bg-[#1A1322]/95 border-[#C084FC]/60 text-[#F8F6FA]"
          }`}
        >
          <span className="relative flex h-3 w-3">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                hasAlerts ? "bg-[#FFD54A]" : "bg-[#C084FC]"
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-3 w-3 ${
                hasAlerts ? "bg-[#FFD54A]" : "bg-[#C084FC]"
              }`}
            />
          </span>
          <Bot className="w-4 h-4 text-[#E9D5FF]" />
          <span className="text-xs font-bold tracking-wider">GANI</span>
          {reminders.length > 0 && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#FFD54A] text-[#101316]">
              {reminders.length}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[92vw] sm:w-[390px] max-h-[78vh] flex flex-col rounded-2xl border border-[#472847] bg-[#131018]/95 backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden text-[#F8F6FA]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#472847]/80 bg-gradient-to-r from-[#2E1A2E] to-[#191221]">
        <div className="flex items-center gap-2.5">
          <div
            className={`h-9 w-9 rounded-xl flex items-center justify-center border ${
              isBossVerified
                ? "bg-[#C084FC]/20 border-[#C084FC]/60 text-[#E9D5FF]"
                : "bg-[#FFD54A]/15 border-[#FFD54A]/60 text-[#FFD54A]"
            } ${isSpeaking ? "animate-pulse" : ""}`}
          >
            {isBossVerified ? (
              <ShieldCheck className="w-5 h-5" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-black tracking-wide">GANI</span>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider ${
                  isBossVerified
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-[#FFD54A]/15 text-[#FFD54A] border border-[#FFD54A]/40"
                }`}
              >
                {isBossVerified ? "Boss Verified" : "Locked"}
              </span>
            </div>
            <p className="text-[10px] text-[#C4B8CC]">
              {isSpeaking
                ? "Speaking..."
                : isListening
                ? "Listening..."
                : "AI Executive • LENKA STORES"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setVoiceLang((l) => (l === "en-IN" ? "te-IN" : "en-IN"))
            }
            title="Switch Voice Language (EN / TE)"
            className="text-[10px] font-bold px-2 py-1 rounded-lg border border-[#472847] bg-[#1A1322] text-[#D8CEE0] hover:border-[#C084FC]"
          >
            {voiceLang === "en-IN" ? "EN" : "TE"}
          </button>
          <button
            type="button"
            onClick={() => {
              if (voiceEnabled) stopGaniVoice();
              setVoiceEnabled((v) => !v);
            }}
            title={voiceEnabled ? "Mute Voice" : "Unmute Voice"}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#D8CEE0]"
          >
            {voiceEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#C4B8CC]/60" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            title="Hide to Pill"
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#D8CEE0]"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              stopGaniVoice();
              setIsOpen(false);
            }}
            title="Close"
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#D8CEE0]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 min-h-[220px] max-h-[46vh]">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex ${
              m.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-[#3B1254] border border-[#C084FC]/40 text-[#F8F6FA] rounded-br-sm"
                  : "bg-[#1D1626] border border-[#472847] text-[#E8E1EE] rounded-bl-sm"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm px-3.5 py-2 text-xs bg-[#1D1626] border border-[#472847] text-[#C084FC] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 animate-spin" />
              GANI thinking...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Chips (After Boss Verified) */}
      {isBossVerified && (
        <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { label: "Briefing", q: "Today live status briefing cheppu" },
            { label: "Low Stock", q: "Low stock (<3) products list ivvu" },
            { label: "Festivals", q: "Next month festival & product ideas cheppu" },
            { label: "Orders", q: "Orders page ki veldam" },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => sendMessage(chip.q)}
              className="shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full border border-[#472847] bg-[#1D1626] text-[#D8CEE0] hover:border-[#C084FC] hover:text-white transition-colors"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {/* Reminders Strip */}
      {isBossVerified && reminders.length > 0 && (
        <div className="mx-3 mb-2 px-2.5 py-1.5 rounded-lg bg-[#FFD54A]/10 border border-[#FFD54A]/35 flex items-center gap-2 text-[10px] text-[#FFD54A]">
          <Bell className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            Reminder: {reminders[0].text}
            {reminders.length > 1 ? ` (+${reminders.length - 1} more)` : ""}
          </span>
        </div>
      )}

      {/* Input Row */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="p-2.5 border-t border-[#472847]/80 bg-[#0F0C14] flex items-center gap-2"
      >
        <button
          type="button"
          onClick={toggleMic}
          title={isListening ? "Stop Listening" : "Speak (Headphones / Mic)"}
          className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center border transition-all ${
            isListening
              ? "bg-red-600 border-red-300 text-white animate-pulse"
              : "bg-[#1D1626] border-[#472847] text-[#E9D5FF] hover:border-[#C084FC]"
          }`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isBossVerified
              ? "Ask GANI anything..."
              : "Enter Boss name (Lenka Vardhan Sai)..."
          }
          className="flex-1 bg-[#1A1423] border border-[#472847] focus:border-[#C084FC] outline-none rounded-xl px-3 py-2 text-xs text-[#F8F6FA] placeholder:text-[#C4B8CC]/50"
        />

        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center bg-[#2B0B3D] hover:bg-[#3B1254] border border-[#C084FC]/40 text-white disabled:opacity-40 transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
