"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  MessageSquare,
  X,
  Send,
  Volume2,
  VolumeX,
  Move,
  Pause,
  GripHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import Gani3DAvatar, { type GaniAnimMode } from "./Gani3DAvatar";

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

const CHAT_STORAGE_KEY = "lenka_gani_chat_v2";
const VERIFIED_STORAGE_KEY = "lenka_gani_verified_v2";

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
  return `Welcome back Boss, Lenka Vardhan Sai. Here is your live briefing: Revenue is ${revenue.toLocaleString(
    "en-IN"
  )} rupees, total orders ${orders}, pending UTRs ${pending}, and out of stock products ${lowStock}. ${getNextFestivalLine()}. How can I help you today?`;
}

function cubicBezier(
  t: number,
  p0: number,
  p1: number,
  p2: number,
  p3: number
) {
  const u = 1 - t;
  return (
    u * u * u * p0 +
    3 * u * u * t * p1 +
    3 * u * t * t * p2 +
    t * t * t * p3
  );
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

async function speakText(
  text: string
): Promise<"elevenlabs" | "browser" | "none"> {
  if (typeof window === "undefined" || !text.trim()) return "none";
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
          audio.volume = 1;
          activeAudio = audio;
          const played = await new Promise<boolean>((resolve) => {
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
          if (played) return "elevenlabs";
        }
      } else if (res.status === 404 || res.status === 401 || res.status === 500) {
        elevenLabsOk = false;
      }
    } catch {
      elevenLabsOk = false;
    }
  }

  const ok = await speakWithBrowser(text);
  return ok ? "browser" : "none";
}

export function GaniAssistant({
  onNavigateTab,
  onNavigate,
  storeSnapshot,
}: GaniAssistantProps) {
  const goTab = onNavigateTab || onNavigate;

  const [phase, setPhase] = useState<"intro" | "roam">("intro");
  const [modelReady, setModelReady] = useState(false);
  const [roamEnabled, setRoamEnabled] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [verified, setVerified] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [inputText, setInputText] = useState("");
  const [facingYaw, setFacingYaw] = useState(0);
  const [mouseLook, setMouseLook] = useState({ x: 0, y: 0 });
  const [bubble, setBubble] = useState(INITIAL_GREETING);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content: INITIAL_GREETING,
    },
  ]);

  const containerRef = useRef<HTMLDivElement>(null);
  const posRef = useRef({ x: 0, y: 0 });
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const initDoneRef = useRef(false);
  const autoGreetedRef = useRef(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const endChatRef = useRef<HTMLDivElement>(null);
  const hydratedRef = useRef(false);

  // Restore saved chat history & session verification so past chats never vanish
  useEffect(() => {
    try {
      const savedMsgs = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (savedMsgs) {
        const parsed = JSON.parse(savedMsgs) as ChatMsg[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          const lastAssistant = [...parsed]
            .reverse()
            .find((m) => m.role === "assistant");
          if (lastAssistant) setBubble(lastAssistant.content);
        }
      }
      const savedVerified = window.sessionStorage.getItem(VERIFIED_STORAGE_KEY);
      if (savedVerified === "true") {
        setVerified(true);
      }
    } catch {
      // Ignore storage errors
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  // Persist chat history whenever messages update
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

  const sayText = useCallback(
    async (text: string) => {
      setBubble(text);
      if (muted) return;
      setIsSpeaking(true);
      try {
        await speakText(text);
      } finally {
        setIsSpeaking(false);
      }
    },
    [muted]
  );

  // Auto-speak greeting on first open
  useEffect(() => {
    if (autoGreetedRef.current || muted) return;

    const tryAutoGreet = async () => {
      if (autoGreetedRef.current) return;
      autoGreetedRef.current = true;
      setIsSpeaking(true);
      try {
        const res = await speakText(INITIAL_GREETING);
        if (res === "none") {
          autoGreetedRef.current = false;
        }
      } finally {
        setIsSpeaking(false);
      }
    };

    tryAutoGreet();

    const unlockOnFirstTouch = () => {
      if (!autoGreetedRef.current) {
        tryAutoGreet();
      }
    };
    window.addEventListener("pointerdown", unlockOnFirstTouch, { once: true });
    window.addEventListener("keydown", unlockOnFirstTouch, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockOnFirstTouch);
      window.removeEventListener("keydown", unlockOnFirstTouch);
    };
  }, [muted]);

  // Cursor-tracking 3D look
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      setMouseLook({ x: nx, y: ny });
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  // Mouse Drag & Drop anywhere on screen
  const handleDragStart = (e: React.PointerEvent) => {
    e.stopPropagation();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (phase === "intro") {
      setPhase("roam");
    }
    setRoamEnabled(false);
    setIsDragging(true);
    posRef.current = { x: rect.left, y: rect.top };
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => {
      const charW = 315;
      const charH = 385;
      const nx = Math.max(
        8,
        Math.min(
          window.innerWidth - charW - 8,
          e.clientX - dragOffsetRef.current.x
        )
      );
      const ny = Math.max(
        8,
        Math.min(
          window.innerHeight - charH - 8,
          e.clientY - dragOffsetRef.current.y
        )
      );
      posRef.current = { x: nx, y: ny };
      if (containerRef.current) {
        containerRef.current.style.left = `${nx}px`;
        containerRef.current.style.top = `${ny}px`;
      }
    };
    const onUp = () => setIsDragging(false);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [isDragging]);

  const handleStandupReady = useCallback(() => {
    setModelReady(true);
  }, []);

  const finishStandup = useCallback(() => {
    setPhase((prev) => {
      if (prev === "roam") return prev;
      if (typeof window !== "undefined") {
        posRef.current = {
          x: Math.max(window.innerWidth - 680, 290),
          y: Math.max(window.innerHeight - 405, 90),
        };
      }
      return "roam";
    });
  }, []);

  useEffect(() => {
    if (phase !== "intro" || !modelReady) return;
    const timer = window.setTimeout(finishStandup, 6200);
    return () => window.clearTimeout(timer);
  }, [phase, modelReady, finishStandup]);

  // Free whole-screen organic curved roaming
  useEffect(() => {
    if (phase !== "roam" || !roamEnabled || isDragging) return;

    let rafId = 0;
    const winW = () => window.innerWidth;
    const winH = () => window.innerHeight;
    const leftSafe = () => (winW() >= 900 ? 270 : 16);
    const rightSafe = () => (chatOpen ? 360 : 18);
    const charW = 315;
    const charH = 385;

    const pickTarget = () => {
      const minX = leftSafe();
      const maxX = Math.max(minX + 60, winW() - charW - rightSafe());
      const minY = 58;
      const maxY = Math.max(minY + 60, winH() - charH - 18);
      return {
        x: minX + Math.random() * (maxX - minX),
        y: minY + Math.random() * (maxY - minY),
      };
    };

    if (!initDoneRef.current) {
      initDoneRef.current = true;
      posRef.current = {
        x: Math.max(leftSafe(), (winW() - charW) / 2),
        y: Math.max(66, (winH() - charH) / 2),
      };
    }

    let startX = posRef.current.x;
    let startY = posRef.current.y;
    let target = pickTarget();
    let ctrl1 = { x: startX, y: startY };
    let ctrl2 = { x: target.x, y: target.y };
    let segStart = performance.now();
    let segDuration = 4500 + Math.random() * 2600;
    let pauseUntil = 0;

    const buildCurve = () => {
      startX = posRef.current.x;
      startY = posRef.current.y;
      target = pickTarget();
      const dx = target.x - startX;
      const dy = target.y - startY;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const bend = (Math.random() > 0.5 ? 1 : -1) * Math.min(240, dist * 0.44);

      ctrl1 = {
        x: startX + dx * 0.32 + nx * bend,
        y: startY + dy * 0.32 + ny * bend,
      };
      ctrl2 = {
        x: startX + dx * 0.68 - nx * (bend * 0.55),
        y: startY + dy * 0.68 - ny * (bend * 0.55),
      };
      segStart = performance.now();
      segDuration = Math.max(3800, Math.min(7600, dist * 7.6));
    };

    buildCurve();

    const tick = (now: number) => {
      if (pauseUntil > now) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const rawT = Math.min(1, (now - segStart) / segDuration);
      const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      const x = cubicBezier(t, startX, ctrl1.x, ctrl2.x, target.x);
      const y = cubicBezier(t, startY, ctrl1.y, ctrl2.y, target.y);

      const moveDx = x - posRef.current.x;
      posRef.current = { x, y };

      if (containerRef.current) {
        const clampedX = Math.max(
          leftSafe(),
          Math.min(winW() - charW - rightSafe(), x)
        );
        const clampedY = Math.max(52, Math.min(winH() - charH - 12, y));
        containerRef.current.style.left = `${clampedX}px`;
        containerRef.current.style.top = `${clampedY}px`;
      }

      if (Math.abs(moveDx) > 0.1) {
        setFacingYaw(moveDx > 0 ? 0.36 : -0.36);
      }

      if (rawT >= 1) {
        setFacingYaw(0);
        pauseUntil = now + 2000 + Math.random() * 2400;
        buildCurve();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, roamEnabled, isDragging, chatOpen]);

  useEffect(() => {
    endChatRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatOpen]);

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
    setBubble(fresh[0].content);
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
      const nextUserMsg: ChatMsg = { role: "user", content: text };
      const updatedHistory = [...messages, nextUserMsg];
      setMessages(updatedHistory);

      // STRICT security gate — requires "vardhan" (never tricked by "lenka stores")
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
          await sayText(briefing);
        } else {
          const deny =
            "Access denied. Security check failed. Please say your full name, Boss.";
          setMessages((prev) => [...prev, { role: "assistant", content: deny }]);
          await sayText(deny);
        }
        return;
      }

      // Send ALL messages directly to the real live AI brain (no brittle nav hijacking!)
      setThinking(true);
      try {
        const res = await fetch("/api/gani/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: updatedHistory.slice(-12),
            storeSnapshot: storeSnapshot || {},
          }),
        });
        const data = (await res.json()) as {
          reply?: string;
          navigateTab?: string | null;
          navigateTo?: string | null;
        };
        const reply =
          data?.reply ||
          "Boss, I had a temporary server issue. Please try again in a moment.";
        const targetTab = data?.navigateTab || data?.navigateTo;
        if (targetTab && goTab) {
          goTab(String(targetTab));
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
      setBubble(
        "Boss, your browser does not support voice input. Please type in the chat panel."
      );
      setChatOpen(true);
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

  const animMode: GaniAnimMode =
    phase === "intro" ? "standup" : isSpeaking || thinking ? "talk" : "roam";

  const isIntro = phase === "intro";

  return (
    <>
      {/* GANI Floating & Draggable 3D Body */}
      <div
        ref={containerRef}
        className="fixed z-40 flex flex-col items-center pointer-events-none"
        style={
          isIntro
            ? {
                left: "50%",
                top: "50%",
                transform: "translate(-50%, -50%)",
                width: "min(500px, 56vw)",
                height: "min(620px, 64vh)",
                transition: isDragging
                  ? "none"
                  : "all 0.9s cubic-bezier(0.22, 1, 0.36, 1)",
              }
            : {
                width: "315px",
                height: "385px",
                left: `${posRef.current.x || 340}px`,
                top: `${posRef.current.y || 160}px`,
                transition: isDragging
                  ? "none"
                  : "width 0.75s cubic-bezier(0.22, 1, 0.36, 1), height 0.75s cubic-bezier(0.22, 1, 0.36, 1)",
              }
        }
      >
        {/* Draggable Speech Bubble */}
        <div
          onPointerDown={handleDragStart}
          title="Drag to move GANI anywhere"
          className="-mb-3 z-10 shrink-0 max-w-[270px] cursor-grab active:cursor-grabbing rounded-2xl border border-[#4285F4]/35 bg-[var(--admin-surface)]/95 px-3 py-1.5 text-center text-[11px] leading-snug text-[var(--admin-text)] shadow-[0_6px_24px_rgba(66,133,244,0.18)] backdrop-blur-md pointer-events-auto"
        >
          <span
            className={`mr-1 font-bold ${
              verified ? "text-[#2563EB]" : "text-[#D97706]"
            }`}
          >
            {verified ? "GANI" : "SECURITY"}:
          </span>
          {bubble.length > 105 ? `${bubble.slice(0, 102)}...` : bubble}
        </div>

        {/* 3D Viewport */}
        <div className="relative w-full flex-1 min-h-[250px] pointer-events-auto">
          <Gani3DAvatar
            mode={animMode}
            isSpeaking={isSpeaking || thinking}
            facingYaw={facingYaw}
            mouseLook={mouseLook}
            onStandupReady={handleStandupReady}
            onStandupComplete={finishStandup}
          />
        </div>

        {/* Control Pill with Drag Grip */}
        <div className="-mt-3 z-10 shrink-0 flex items-center gap-1.5 rounded-full border border-[#4285F4]/35 bg-[var(--admin-surface)]/95 px-2.5 py-1 shadow-[0_6px_20px_rgba(66,133,244,0.18)] pointer-events-auto">
          <div
            onPointerDown={handleDragStart}
            title="Drag GANI"
            className="cursor-grab active:cursor-grabbing p-1 text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
          >
            <GripHorizontal size={13} />
          </div>

          <button
            type="button"
            onClick={toggleMic}
            title="Voice Talk"
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              listening
                ? "bg-gradient-to-r from-[#4285F4] via-[#7C3AED] to-[#06B6D4] text-white"
                : "bg-[var(--admin-accent)] text-[var(--admin-accent-text)] hover:opacity-90"
            }`}
          >
            {listening ? <MicOff size={12} /> : <Mic size={12} />}
            {listening ? "Stop" : "Talk"}
          </button>

          <button
            type="button"
            onClick={() => setChatOpen((o) => !o)}
            title="Open Gemini Side Panel"
            className={`rounded-full p-1.5 transition ${
              chatOpen
                ? "bg-gradient-to-r from-[#4285F4] to-[#7C3AED] text-white"
                : "text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
            }`}
          >
            <MessageSquare size={13} />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!muted) stopSpeechNow();
              setMuted((m) => !m);
            }}
            title={muted ? "Unmute" : "Mute"}
            className="rounded-full p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
          >
            {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>

          {!isIntro && (
            <button
              type="button"
              onClick={() => setRoamEnabled((r) => !r)}
              title={roamEnabled ? "Stay Here" : "Free Roam"}
              className="rounded-full p-1.5 text-[var(--admin-muted)] hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
            >
              {roamEnabled ? <Pause size={13} /> : <Move size={13} />}
            </button>
          )}
        </div>
      </div>

      {/* Google Gemini-Style Full-Height Right Side Panel (~1/5 screen with glowing edge) */}
      {chatOpen && (
        <aside className="fixed top-0 right-0 bottom-0 z-50 flex h-screen w-[340px] max-w-[92vw] lg:w-[21vw] lg:min-w-[320px] lg:max-w-[400px] flex-col bg-[var(--admin-surface)] shadow-[-10px_0_40px_rgba(66,133,244,0.22)]">
          {/* Glowing Gemini Gradient Left Edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-[#4285F4] via-[#8B5CF6] to-[#06B6D4] shadow-[0_0_16px_rgba(66,133,244,0.8)]"
          />

          {/* Gemini Header */}
          <div className="flex items-center justify-between border-b border-[var(--admin-border)] bg-[var(--admin-surface)]/95 px-4 py-3.5 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-[#4285F4] via-[#8B5CF6] to-[#06B6D4] text-white shadow-[0_0_14px_rgba(66,133,244,0.55)]">
                <Sparkles size={15} />
              </div>
              <div className="leading-tight">
                <p className="text-sm font-bold tracking-tight text-[var(--admin-text)]">
                  GANI AI
                </p>
                <p className="text-[10.5px] text-[var(--admin-muted)]">
                  {verified ? "Live Internet + Store Ready" : "Security Check"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClearChat}
                title="Clear Chat History"
                className="rounded-lg p-1.5 text-[var(--admin-muted)] transition hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
              >
                <Trash2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                title="Close Panel"
                className="rounded-lg p-1.5 text-[var(--admin-muted)] transition hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Messages Stream */}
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

          {/* Glowing Gemini Pill Input */}
          <div className="border-t border-[var(--admin-border)] bg-[var(--admin-surface)] p-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleSend(inputText);
              }}
              className="group relative flex items-center gap-2 rounded-full border border-[#4285F4]/40 bg-[var(--admin-surface-2)] px-3.5 py-1.5 shadow-[0_0_16px_rgba(66,133,244,0.12)] transition focus-within:border-[#4285F4] focus-within:shadow-[0_0_22px_rgba(66,133,244,0.3)]"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  verified ? "Ask GANI anything..." : "Enter your name..."
                }
                className="flex-1 bg-transparent py-1.5 text-xs text-[var(--admin-text)] placeholder-[var(--admin-muted)] outline-none"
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
                title="Send message"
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
