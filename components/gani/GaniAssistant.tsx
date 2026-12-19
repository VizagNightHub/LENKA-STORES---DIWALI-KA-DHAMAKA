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

const Gani3DAvatar = dynamic(() => import("@/components/gani/Gani3DAvatar"), {
  ssr: false,
});

const GANI_3D_MODEL_URL = "/gani.glb";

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

function detectSpeechLang(text: string): "en-IN" | "te-IN" {
  return /[\u0C00-\u0C7F]/.test(text) ? "te-IN" : "en-IN";
}

function detectLocalNavigation(text: string): string | null {
  const low = text.toLowerCase();
  const wantsNav =
    low.includes("open") ||
    low.includes("go to") ||
    low.includes("check") ||
    low.includes("veldam") ||
    low.includes("vellu") ||
    low.includes("chupinchu") ||
    low.includes("show") ||
    low.includes("page");
  if (!wantsNav) return null;
  if (low.includes("ad") && !low.includes("upload") && !low.includes("add")) return "ads";
  if (low.includes("order")) return "orders";
  if (low.includes("product") || low.includes("catalog") || low.includes("stock")) return "products";
  if (low.includes("coupon") || low.includes("offer") || low.includes("charge")) return "coupons";
  if (low.includes("customer") || low.includes("user")) return "customers";
  if (low.includes("feedback") || low.includes("review")) return "feedback";
  return null;
}

export function GaniAssistant({ context, onNavigateTab }: GaniAssistantProps) {
  const [showStage, setShowStage] = useState(true);
  const [showChat, setShowChat] = useState(false);
  const [isBossVerified, setIsBossVerified] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [input, setInput] = useState("");
  const [reminders, setReminders] = useState<ReminderDoc[]>([]);
  const [entered, setEntered] = useState(false);
  const [glidingLeft, setGlidingLeft] = useState(false);
  const [lastSpokenLine, setLastSpokenLine] = useState(
    "Hey Mister! Nenu GANI. Mee name cheppandi!"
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

  // Smooth executive entry from right edge
  useEffect(() => {
    const enterTimer = setTimeout(() => setEntered(true), 120);
    return () => clearTimeout(enterTimer);
  }, []);

  // Reset 3-hour inactivity tracker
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

  // Live reminders listener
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

  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const timer = setTimeout(() => {
      say("Hey Mister! Nenu GANI. Mee name cheppandi!");
    }, 750);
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
    return `Ha Boss! Welcome back ${GANI_CONFIG.bossName}! Revenue ₹${revenue}, Pending UTRs ${pendingUtr}, Low stock ${lowStock}, Reminders ${remCount}. Em cheymantaru Boss?`;
  };

  const navigateWithGlide = (tab: string) => {
    if (!onNavigateTab) return;
    setGlidingLeft(true);
    onNavigateTab(tab);
    setTimeout(() => setGlidingLeft(false), 1800);
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isLoading) return;

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");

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

    const localTab = detectLocalNavigation(text);
    if (localTab) {
      navigateWithGlide(localTab);
      const navReply = `Done Boss! ${localTab.toUpperCase()} page open chesa. Inkemi cheymantaru?`;
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: navReply },
      ]);
      say(navReply);
      return;
    }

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

      if (data?.navigateTo) {
        navigateWithGlide(String(data.navigateTo));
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
            "Boss, ee browser lo mic support ledhu — Chrome / Edge use cheyandi.",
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
    <>
      {/* Optional Chat Drawer (Neatly beside GANI, never collides!) */}
      {showChat && (
        <div className="fixed bottom-4 right-[270px] z-[60] hidden sm:flex w-[360px] max-h-[58vh] flex-col rounded-2xl border border-[#472847] bg-[#131018]/95 backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.7)] overflow-hidden text-[#F8F6FA]">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#472847]/80 bg-[#23152A]">
            <span className="text-xs font-bold tracking-wide text-[#F3E8FF]">
              GANI Transcript &amp; Live Chat
            </span>
            <button
              type="button"
              onClick={() => setShowChat(false)}
              className="p-1 rounded-lg hover:bg-white/10 text-[#D8CEE0]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 min-h-[180px] max-h-[38vh]">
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
                  ? "Ask GANI anything..."
                  : "Boss name (Lenka Vardhan Sai)..."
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

      {/* Executive Anchored Full-Body 3D GANI (Fixed height, NEVER shrinks or overlaps!) */}
      <div
        className="fixed bottom-3 z-50 flex flex-col items-center pointer-events-none transition-transform duration-[1100ms] ease-out"
        style={{
          right: "16px",
          transform: !entered
            ? "translateX(360px)"
            : glidingLeft
            ? "translateX(-110px)"
            : "translateX(0px)",
        }}
      >
        {/* Clean Separated Speech Bubble (Above head, NEVER overlaps Po!) */}
        {!showChat && (
          <div className="pointer-events-auto shrink-0 w-[235px] mb-2 px-3 py-2 rounded-2xl border border-[#C084FC]/45 bg-[#150E1E]/90 backdrop-blur-lg shadow-[0_12px_32px_rgba(0,0,0,0.5)] text-[11px] leading-snug text-[#F3E8FF] text-center">
            <div className="flex items-center justify-center gap-1 mb-0.5 text-[9px] font-bold uppercase tracking-wider text-[#FFD54A]">
              {isBossVerified ? (
                <>
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-300">GANI • Boss Verified</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" />
                  <span>GANI • Security Check</span>
                </>
              )}
            </div>
            <p className="line-clamp-3">
              {isListening ? "Listening... cheppandi Boss!" : lastSpokenLine}
            </p>
          </div>
        )}

        {/* Fixed-Size Borderless 3D Body (Never shrinks!) */}
        <div className="pointer-events-auto shrink-0 relative w-[240px] h-[270px]">
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-36 h-10 rounded-full blur-2xl opacity-60 transition-colors ${
              isListening
                ? "bg-sky-400"
                : isSpeaking
                ? "bg-fuchsia-400"
                : isBossVerified
                ? "bg-purple-500"
                : "bg-amber-400"
            }`}
          />
          <Gani3DAvatar
            modelUrl={GANI_3D_MODEL_URL}
            isSpeaking={isSpeaking}
            isListening={isListening}
            isBossVerified={isBossVerified}
            onTapBody={() => setShowChat((v) => !v)}
          />
        </div>

        {/* Slim Executive Control Pill */}
        <div className="pointer-events-auto shrink-0 -mt-2 flex items-center gap-1 px-2 py-1 rounded-full border border-[#472847]/90 bg-[#140F1C]/92 backdrop-blur-xl shadow-[0_12px_35px_rgba(0,0,0,0.6)]">
          <button
            type="button"
            onClick={toggleMic}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
              isListening
                ? "bg-red-600 text-white animate-pulse"
                : "bg-[#2B0B3D] hover:bg-[#3B1254] text-[#F8F6FA] border border-[#C084FC]/45"
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-3.5 h-3.5" /> Stop
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" /> Talk
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowChat((v) => !v)}
            title="Open Chat Board"
            className={`p-1.5 rounded-full transition-colors ${
              showChat
                ? "bg-[#C084FC]/30 text-white"
                : "text-[#D8CEE0] hover:bg-white/10"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (voiceEnabled) stopGaniVoice();
              setVoiceEnabled((v) => !v);
            }}
            title="Voice On/Off"
            className="p-1.5 rounded-full text-[#D8CEE0] hover:bg-white/10"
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
            className="p-1.5 rounded-full text-[#D8CEE0] hover:bg-white/10"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </>
  );
}
