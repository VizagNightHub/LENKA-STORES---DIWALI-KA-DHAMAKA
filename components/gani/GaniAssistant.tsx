"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { GaniVisualStage, type VisualCardItem } from "./GaniVisualStage";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

export interface GaniAssistantProps {
  onNavigateTab?: (target: string) => void;
  onNavigate?: (section: string) => void;
  activeSection?: string;
  storeSnapshot?: Record<string, unknown>;
  [key: string]: unknown;
}

const CHAT_STORAGE_KEY = "lenka_gani_chat_v3";
const VERIFIED_STORAGE_KEY = "lenka_gani_verified_v3";

const INITIAL_GREETING =
  "Hey! I am GANI, your AI Executive Officer for LENKA STORES. Please tell me your name for the security check.";

const BOSS_ALIASES = [
  "lenka vardhan sai",
  "vardhan sai",
  "lenka vardhan",
  "vardhan",
];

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
  for (const f of festivals) {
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

let activeAudio: HTMLAudioElement | null = null;
let elevenLabsOk = true;

function stopSpeechNow() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function speakWithBrowser(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve(false);
      return;
    }
    const synth = window.speechSynthesis;
    const run = () => {
      try {
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const voices = synth.getVoices();
        const preferred =
          voices.find(
            (v) =>
              /en-in/i.test(v.lang) &&
              /male|ravi|prabhat|rishab|google/i.test(v.name)
          ) ||
          voices.find((v) => /en-in/i.test(v.lang)) ||
          voices.find((v) =>
            /male|david|mark|google uk english male/i.test(v.name)
          ) ||
          voices[0];
        if (preferred) utter.voice = preferred;
        utter.lang = preferred?.lang || "en-IN";
        utter.volume = 1;
        utter.rate = 0.98;
        utter.pitch = 0.92;
        utter.onend = () => resolve(true);
        utter.onerror = () => resolve(false);
        synth.speak(utter);
      } catch {
        resolve(false);
      }
    };
    if (synth.getVoices().length > 0) {
      run();
    } else {
      let done = false;
      synth.onvoiceschanged = () => {
        if (!done) {
          done = true;
          run();
        }
      };
      window.setTimeout(() => {
        if (!done) {
          done = true;
          run();
        }
      }, 250);
    }
  });
}

async function speakText(text: string): Promise<void> {
  if (typeof window === "undefined" || !text.trim()) return;
  stopSpeechNow();
  if (elevenLabsOk) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch("/api/gani/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 500) }),
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 200) {
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          activeAudio = audio;
          const ok = await new Promise<boolean>((resolve) => {
            audio.onended = () => {
              URL.revokeObjectURL(url);
              if (activeAudio === audio) activeAudio = null;
              resolve(true);
            };
            audio.onerror = () => {
              URL.revokeObjectURL(url);
              if (activeAudio === audio) activeAudio = null;
              resolve(false);
            };
            audio.play().catch(() => resolve(false));
          });
          if (ok) return;
        }
      } else if (res.status === 404 || res.status === 401 || res.status === 500) {
        elevenLabsOk = false;
      }
    } catch {
      elevenLabsOk = false;
    }
  }
  await speakWithBrowser(text);
}

export function GaniAssistant({
  onNavigateTab,
  onNavigate,
  storeSnapshot,
}: GaniAssistantProps) {
  const goTab = onNavigateTab || onNavigate;

  // Always open on dashboard load
  const [panelOpen, setPanelOpen] = useState(true);
  const [stageOpen, setStageOpen] = useState(true);
  const [replyVersion, setReplyVersion] = useState(0);
  const [verified, setVerified] = useState(false);
  const [muted, setMuted] = useState(false);
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [inputText, setInputText] = useState("");
  const [visualCards, setVisualCards] = useState<VisualCardItem[]>([]);
  const [caption, setCaption] = useState(INITIAL_GREETING);
  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: "assistant", content: INITIAL_GREETING },
  ]);

  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const endChatRef = useRef<HTMLDivElement>(null);
  const hydratedRef = useRef(false);
  const autoGreetedRef = useRef(false);

  useEffect(() => {
    try {
      const savedMsgs = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (savedMsgs) {
        const parsed = JSON.parse(savedMsgs) as ChatMsg[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          const last = [...parsed].reverse().find((m) => m.role === "assistant");
          if (last) setCaption(last.content);
        }
      }
      if (window.sessionStorage.getItem(VERIFIED_STORAGE_KEY) === "true") {
        setVerified(true);
      }
    } catch {
      // Ignore storage errors
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  // Auto-greet with voice + trigger real video greeting on first open
  useEffect(() => {
    if (autoGreetedRef.current || muted) return;
    const greet = () => {
      if (autoGreetedRef.current) return;
      autoGreetedRef.current = true;
      setSpeaking(true);
      setReplyVersion((v) => (v === 0 ? 1 : v));
      speakText(INITIAL_GREETING).finally(() => setSpeaking(false));
    };

    const timer = window.setTimeout(greet, 650);
    window.addEventListener("pointerdown", greet, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", greet);
    };
  }, [muted]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      window.localStorage.setItem(
        CHAT_STORAGE_KEY,
        JSON.stringify(messages.slice(-50))
      );
    } catch {
      // Ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    endChatRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, panelOpen]);

  const sayText = useCallback(
    async (text: string) => {
      setCaption(text);
      setReplyVersion((v) => v + 1);
      if (muted) return;
      setSpeaking(true);
      try {
        await speakText(text);
      } finally {
        setSpeaking(false);
      }
    },
    [muted]
  );

  const handleClearChat = () => {
    const fresh: ChatMsg[] = [
      {
        role: "assistant",
        content: verified
          ? "Chat cleared, Boss. What would you like to work on next?"
          : INITIAL_GREETING,
      },
    ];
    setMessages(fresh);
    setVisualCards([]);
    setCaption(fresh[0].content);
    setReplyVersion((v) => v + 1);
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore storage errors
    }
  };

  const handleSend = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || thinking) return;

      setInputText("");
      const updated = [...messages, { role: "user" as const, content: text }];
      setMessages(updated);

      if (!verified) {
        const norm = text.toLowerCase();
        const ok = BOSS_ALIASES.some((alias) => norm.includes(alias));
        if (ok) {
          setVerified(true);
          try {
            window.sessionStorage.setItem(VERIFIED_STORAGE_KEY, "true");
          } catch {
            // Ignore storage errors
          }
          const briefing = buildMorningBriefing(storeSnapshot);
          setMessages((prev) => [
            ...prev,
            { role: "assistant", content: briefing },
          ]);
          setStageOpen(true);
          await sayText(briefing);
        } else {
          const deny =
            "Access denied. Security check failed. Please say your full name, Boss.";
          setMessages((prev) => [...prev, { role: "assistant", content: deny }]);
          await sayText(deny);
        }
        return;
      }

      setThinking(true);
      try {
        const res = await fetch("/api/gani/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: updated.slice(-12),
            storeSnapshot: storeSnapshot || {},
          }),
        });
        const data = (await res.json()) as {
          reply?: string;
          navigateTab?: string | null;
          visualCards?: VisualCardItem[];
        };
        const reply =
          data?.reply ||
          "Boss, I had a temporary server issue. Please try again in a moment.";

        if (Array.isArray(data?.visualCards) && data.visualCards.length > 0) {
          setVisualCards(data.visualCards);
          setStageOpen(true);
        }
        if (data?.navigateTab && goTab) {
          goTab(String(data.navigateTab));
        }

        setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
        await sayText(reply);
      } catch {
        const errText =
          "Boss, please check your internet connection and try again.";
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: errText },
        ]);
        await sayText(errText);
      } finally {
        setThinking(false);
      }
    },
    [thinking, verified, messages, goTab, storeSnapshot, sayText]
  );

  const toggleMic = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setPanelOpen(true);
      setCaption("Browser mic support is unavailable. Please type in the panel.");
      return;
    }
    const rec = new SR();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const heard = e.results?.[0]?.[0]?.transcript || "";
      if (heard) handleSend(heard);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const stageStatus: "idle" | "listening" | "thinking" | "speaking" = speaking
    ? "speaking"
    : listening
      ? "listening"
      : thinking
        ? "thinking"
        : "idle";

  return (
    <>
      {!panelOpen && (
        <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStageOpen((v) => !v)}
            className="flex h-11 items-center gap-2 rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface)] px-3.5 text-xs font-semibold text-[var(--admin-text)] shadow-lg transition hover:border-[#4285F4]"
            title="Toggle GANI Visual Stage"
          >
            <Tv size={15} className="text-[#4285F4]" />
            <span>Stage</span>
          </button>

          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="flex h-12 items-center gap-2.5 rounded-full bg-gradient-to-r from-[#4285F4] via-[#8B5CF6] to-[#06B6D4] px-4 text-xs font-bold text-white shadow-[0_8px_28px_rgba(66,133,244,0.45)] transition hover:scale-[1.03]"
            title="Open GANI AI"
          >
            <Sparkles size={16} />
            <span>Ask GANI</span>
          </button>
        </div>
      )}

      <GaniVisualStage
        open={stageOpen}
        onClose={() => setStageOpen(false)}
        status={stageStatus}
        caption={caption}
        replyVersion={replyVersion}
        cards={visualCards}
        onVideoStateChange={(playing) => {
          if (playing) stopSpeechNow();
        }}
      />

      {panelOpen && (
        <aside className="fixed top-0 right-0 bottom-0 z-50 flex h-screen w-[340px] max-w-[92vw] lg:w-[21vw] lg:min-w-[320px] lg:max-w-[400px] flex-col bg-[var(--admin-surface)] shadow-[-10px_0_40px_rgba(66,133,244,0.22)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-[#4285F4] via-[#8B5CF6] to-[#06B6D4] shadow-[0_0_16px_rgba(66,133,244,0.8)]"
          />

          <div className="flex items-center justify-between border-b border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-[#4285F4] via-[#8B5CF6] to-[#06B6D4] text-white shadow-[0_0_14px_rgba(66,133,244,0.55)]">
                <Sparkles size={15} />
              </div>
              <div className="leading-tight">
                <p className="text-sm font-bold tracking-tight text-[var(--admin-text)]">
                  GANI AI
                </p>
                <p className="text-[10.5px] text-[var(--admin-muted)]">
                  {verified ? "Visual + Internet Ready" : "Security Check"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setStageOpen((v) => !v)}
                title="Toggle Full-Body Visual Stage"
                className={`rounded-lg p-1.5 transition ${
                  stageOpen
                    ? "bg-[#4285F4]/15 text-[#2563EB]"
                    : "text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
                }`}
              >
                <Tv size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!muted) stopSpeechNow();
                  setMuted((m) => !m);
                }}
                title={muted ? "Unmute" : "Mute"}
                className="rounded-lg p-1.5 text-[var(--admin-muted)] transition hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
              >
                {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
              <button
                type="button"
                onClick={handleClearChat}
                title="Clear Chat"
                className="rounded-lg p-1.5 text-[var(--admin-muted)] transition hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                title="Close Panel"
                className="rounded-lg p-1.5 text-[var(--admin-muted)] transition hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {m.role === "assistant" ? (
                  <div className="flex max-w-[92%] items-start gap-2">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#4285F4] to-[#8B5CF6] text-white">
                      <Sparkles size={10} />
                    </span>
                    <div className="rounded-2xl rounded-tl-sm border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[var(--admin-text)]">
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-gradient-to-r from-[#2563EB] to-[#6366F1] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-white shadow-sm">
                    {m.content}
                  </div>
                )}
              </div>
            ))}

            {thinking && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#2563EB]">
                <Sparkles size={13} className="animate-pulse" />
                <span>GANI is thinking...</span>
              </div>
            )}
            <div ref={endChatRef} />
          </div>

          <div className="border-t border-[var(--admin-border)] bg-[var(--admin-surface)] p-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleSend(inputText);
              }}
              className="flex items-center gap-1.5 rounded-full border border-[#4285F4]/40 bg-[var(--admin-surface-2)] px-3 py-1.5 shadow-[0_0_16px_rgba(66,133,244,0.12)] focus-within:border-[#4285F4] focus-within:shadow-[0_0_22px_rgba(66,133,244,0.3)]"
            >
              <button
                type="button"
                onClick={toggleMic}
                title="Voice Input"
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition ${
                  listening
                    ? "bg-[#2563EB] text-white"
                    : "text-[var(--admin-muted)] hover:bg-[var(--admin-surface)] hover:text-[var(--admin-text)]"
                }`}
              >
                {listening ? <MicOff size={13} /> : <Mic size={13} />}
              </button>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  verified ? "Ask GANI anything..." : "Enter your name..."
                }
                className="flex-1 bg-transparent py-1 text-xs text-[var(--admin-text)] placeholder-[var(--admin-muted)] outline-none"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleSend(inputText);
                }}
                disabled={thinking || !inputText.trim()}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#4285F4] via-[#8B5CF6] to-[#06B6D4] text-white shadow-sm transition hover:opacity-90 disabled:opacity-35"
                title="Send"
              >
                <Send size={13} />
              </button>
            </form>
            <p className="mt-1.5 text-center text-[10px] text-[var(--admin-muted)]">
              GANI AI · Lenka Stores Executive Assistant
            </p>
          </div>
        </aside>
      )}
    </>
  );
}

export default GaniAssistant;
