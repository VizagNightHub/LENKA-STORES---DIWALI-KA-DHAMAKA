"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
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
  Lock,
  MessageSquare,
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
const GANI_3D_MODEL_URL = "https://res.cloudinary.com/vn9omrij/raw/upload/.../gani.glb";
const Gani3DAvatar = dynamic(() => import("@/components/gani/Gani3DAvatar"), {
  ssr: false,
});

// Paste your converted Po (gani.glb) Cloudinary URL here once uploaded!
const GANI_3D_MODEL_URL = "";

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
    if (normalized.includes(GANI_CONFIG.bossAliases[i])) return true;
  }
  return false;
}

// Auto-detect Telugu script vs Tenglish/English — no manual switch button!
function detectSpeechLang(text: string): "en-IN" | "te-IN" {
  return /[\u0C00-\u0C7F]/.test(text) ? "te-IN" : "en-IN";
}

export function GaniAssistant({ context, onNavigateTab }: GaniAssistantProps) {
  const [showStage, setShowStage] = useState(true); // Opens automatically on login!
  const [showChat, setShowChat] = useState(false); // Optional chat board (voice is primary!)
  const [isBossVerified, setIsBossVerified] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [input, setInput] = useState("");
  const [reminders, setReminders] = useState<ReminderDoc[]>([]);
  const [lastSpokenLine, setLastSpokenLine] = useState(
    "Hey Mister! Nenu GANI. Mee name cheppandi Boss check kosam!"
  );
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Hey Mister! Nenu GANI — LENKA STORES AI Executive Officer. Security check kosam mee name cheppandi!",
    },
  ]);

  const stopListenRef = useRef<(() => void) | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const greetedRef = useRef(false);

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
      // ignore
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

  const say = (text: string) => {
    setLastSpokenLine(text);
    if (!voiceEnabled) return;
    setIsSpeaking(true);
    speakAsGani(text, {
      lang: detectSpeechLang(text),
      onEnd: () => setIsSpeaking(false),
    });
  };

  // Auto-greet out loud on dashboard entry (audio unlocks right after Get Started click)
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const timer = setTimeout(() => {
      say("Hey Mister! Nenu GANI. Mee name cheppandi!");
    }, 650);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, showChat]);

  const buildBriefingLine = (): string => {
    const pendingUtr = context?.pendingUtrCount ?? 0;
    const lowStock = context?.lowStockItems?.length ?? 0;
    const revenue = context?.collectedRevenue ?? 0;
    const remCount = reminders.length;
    return `Ha Boss! Welcome back ${GANI_CONFIG.bossName}! Today status: Revenue ₹${revenue}, Pending UTRs ${pendingUtr}, Low stock items ${lowStock}, Active reminders ${remCount}. Em cheymantaru Boss?`;
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isLoading) return;

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");

    // Boss Name Gate (Voice or Text)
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
          "Sorry, meeru maa Boss kaadhu! LENKA STORES access locked undhi.";
        setMessages((prev) => [...prev, { role: "assistant", content: deny }]);
        say(deny);
      }
      return;
    }

    // Call GANI 24/7 Cloud Brain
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
        "Sorry Boss, ipudu small issue undhi. Oka sari malli cheppandi.";

      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
      say(reply);

      if (data?.navigateTo && onNavigateTab) {
        onNavigateTab(String(data.navigateTo));
      }

      if (data?.reminderText) {
        addDoc(collection(db, "gani_reminders"), {
          text: String(data.reminderText),
          done: false,
          createdAt: Date.now(),
        }).catch(() => {});
      }
    } catch {
      const errReply =
        "Boss, connection drop ayyindhi. Internet check chesi malli try cheyandi.";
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
      setShowChat(true);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "Boss, ee browser lo mic support ledhu — Chrome / Edge use cheyandi. Ipudu chat lo type cheyochu.",
        },
      ]);
      return;
    }

    stopGaniVoice();
    setIsSpeaking(false);
    setIsListening(true);
    setShowStage(true);

    stopListenRef.current = startListeningOnce({
      lang: "en-IN",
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

  // Minimized Corner Pill
  if (!showStage) {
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
          {isListening ? (
            <MicOff className="w-4 h-4" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setShowStage(true)}
          className={`flex items-center gap-2 rounded-full px-4 py-2.5 border backdrop-blur-md shadow-[0_12px_35px_rgba(0,0,0,0.55)] transition-all hover:scale-[1.03] ${
            hasAlerts
              ? "bg-[#2E1A2E]/95 border-[#FFD54A]/70 text-[#F8F6FA]"
              : "bg-[#1A1322]/95 border-[#C084FC]/60 text-[#F8F6FA]"
          }`}
        >
          <span className="relative flex h-2.5 w-2.5">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                hasAlerts ? "bg-[#FFD54A]" : "bg-[#C084FC]"
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                hasAlerts ? "bg-[#FFD54A]" : "bg-[#C084FC]"
              }`}
            />
          </span>
          <span className="text-xs font-black tracking-wider">GANI</span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2.5 pointer-events-none">
      {/* Optional Chat Drawer (Opens when Boss clicks Chat button or double-taps 3D body) */}
      {showChat && (
        <div className="pointer-events-auto w-[92vw] sm:w-[370px] max-h-[52vh] flex flex-col rounded-2xl border border-[#472847] bg-[#131018]/95 backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden text-[#F8F6FA]">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#472847]/80 bg-[#23152A]">
            <span className="text-xs font-bold tracking-wide text-[#F3E8FF]">
              GANI Transcript (Optional Read / Type)
            </span>
            <button
              type="button"
              onClick={() => setShowChat(false)}
              className="p-1 rounded-lg hover:bg-white/10 text-[#D8CEE0]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 min-h-[160px] max-h-[34vh]">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-[#3B1254] border border-[#C084FC]/40 text-white rounded-br-sm"
                      : "bg-[#1D1626] border border-[#472847] text-[#E8E1EE] rounded-bl-sm"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="text-xs text-[#C084FC] flex items-center gap-1.5 px-1">
                <Sparkles className="w-3.5 h-3.5 animate-spin" />
                GANI thinking...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {isBossVerified && reminders.length > 0 && (
            <div className="mx-3 mb-1.5 px-2.5 py-1 rounded-lg bg-[#FFD54A]/10 border border-[#FFD54A]/35 flex items-center gap-1.5 text-[10px] text-[#FFD54A]">
              <Bell className="w-3 h-3 shrink-0" />
              <span className="truncate">{reminders[0].text}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-2 border-t border-[#472847]/80 bg-[#0F0C14] flex items-center gap-1.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isBossVerified
                  ? "Type to GANI (replies in voice too)..."
                  : "Boss name cheppandi (Lenka Vardhan Sai)..."
              }
              className="flex-1 bg-[#1A1423] border border-[#472847] focus:border-[#C084FC] outline-none rounded-xl px-3 py-2 text-xs text-[#F8F6FA] placeholder:text-[#C4B8CC]/50"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="h-9 w-9 shrink-0 rounded-xl flex items-center justify-center bg-[#2B0B3D] hover:bg-[#3B1254] border border-[#C084FC]/40 text-white disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating 360° Interactive 3D GANI Stage */}
      <div className="pointer-events-auto relative w-[250px] sm:w-[270px] rounded-3xl border border-[#472847]/90 bg-[#140F1C]/80 backdrop-blur-xl shadow-[0_24px_70px_rgba(0,0,0,0.65)] overflow-hidden text-[#F8F6FA]">
        {/* Top Mini Bar */}
        <div className="flex items-center justify-between px-3 pt-2.5 pb-1">
          <div className="flex items-center gap-1.5">
            {isBossVerified ? (
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-[#FFD54A]" />
            )}
            <span className="text-xs font-black tracking-wider">GANI 3D</span>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                if (voiceEnabled) stopGaniVoice();
                setVoiceEnabled((v) => !v);
              }}
              title="Voice On/Off"
              className="p-1.5 rounded-lg hover:bg-white/10 text-[#D8CEE0]"
            >
              {voiceEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 opacity-50" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowStage(false)}
              title="Hide to Pill"
              className="p-1.5 rounded-lg hover:bg-white/10 text-[#D8CEE0]"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 360° Touch/Spin 3D Viewport */}
        <div className="w-full h-[210px] sm:h-[230px]">
          <Gani3DAvatar
            modelUrl={GANI_3D_MODEL_URL || undefined}
            isSpeaking={isSpeaking}
            isListening={isListening}
            hasAlerts={hasAlerts}
            onTapBody={() => setShowChat((v) => !v)}
          />
        </div>

        {/* Live Subtitle Strip */}
        <div className="px-3 pb-2">
          <p className="text-[11px] leading-snug text-[#E8E1EE]/90 line-clamp-2 text-center">
            {isListening ? "Listening... cheppandi Boss!" : lastSpokenLine}
          </p>
        </div>

        {/* Voice-First Action Controls */}
        <div className="px-3 pb-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={toggleMic}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border transition-all ${
              isListening
                ? "bg-red-600 border-red-300 text-white animate-pulse"
                : "bg-[#2B0B3D] hover:bg-[#3B1254] border-[#C084FC]/50 text-white"
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-3.5 h-3.5" /> Stop
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" /> Talk to GANI
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowChat((v) => !v)}
            title="Open Optional Chat Board"
            className={`h-9 w-9 rounded-xl flex items-center justify-center border transition-colors ${
              showChat
                ? "bg-[#C084FC]/25 border-[#C084FC] text-white"
                : "bg-[#1D1626] border-[#472847] text-[#D8CEE0] hover:border-[#C084FC]"
            }`}
          >
            <MessageSquare className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
