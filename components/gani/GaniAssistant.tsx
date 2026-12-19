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

const INITIAL_GREETING =
  "Hey Mister! Nenu GANI. Security check kosam mee name cheppandi!";

const BOSS_ALIASES = [
  "lenka vardhan sai",
  "vardhan sai",
  "lenka vardhan",
  "vardhan",
  "lenka",
  "sai",
  "gani lenka",
];

function getNextFestivalLine(): string {
  const now = new Date();
  const festivals = [
    { name: "Bhogi / Sankranti", month: 0, day: 14 },
    { name: "Ugadi", month: 2, day: 19 },
    { name: "Raksha Bandhan", month: 7, day: 28 },
    { name: "Ganesh Chaturthi", month: 8, day: 14 },
    { name: "Diwali", month: 10, day: 8 },
    { name: "New Year", month: 0, day: 1 },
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
  return `${best.name} ki ${best.days} days unnay`;
}

function buildMorningBriefing(snapshot?: Record<string, unknown>): string {
  const revenue = Number(
    snapshot?.totalRevenue ?? snapshot?.collectedRevenue ?? 0
  );
  const pending = Number(snapshot?.pendingUtr ?? snapshot?.pendingOrders ?? 0);
  const orders = Number(snapshot?.totalOrders ?? snapshot?.ordersCount ?? 0);
  const lowStock = Number(snapshot?.lowStockCount ?? 0);
  return `Ha Boss! Welcome back Lenka Vardhan Sai! Today briefing: Revenue ₹${revenue}, Orders ${orders}, Pending UTRs ${pending}, Low stock ${lowStock}. ${getNextFestivalLine()}. Em cheymantaru Boss?`;
}

function detectLocalNavigation(text: string): string | null {
  const q = text.trim().toLowerCase();
  // Never hijack create/prepare/list/explain/plan requests!
  if (
    /\b(create|creatye|prepare|make|list|write|plan|suggest|idea|why|how|what|explain|report|pdf|excel|sheet|calculate)\b/.test(
      q
    )
  ) {
    return null;
  }
  const hasNavIntent =
    /^(go to|open|show|switch to|navigate to|vel|chupinchu)\b/.test(q) ||
    /^(orders?|products?|ads?|coupons?|customers?|feedback)(\s+page)?$/.test(q);
  if (!hasNavIntent) return null;

  if (/\b(ads?|banner|popup|promo)\b/.test(q)) return "ads";
  if (/\b(products?|catalog|stock|3d)\b/.test(q)) return "products";
  if (/\b(orders?|utr|dispatch|payment)\b/.test(q)) return "orders";
  if (/\b(coupons?|code|discount|offer)\b/.test(q)) return "coupons";
  if (/\b(customers?|user|account|member)\b/.test(q)) return "customers";
  if (/\b(feedback|review|rating)\b/.test(q)) return "feedback";
  return null;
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
              /en-in|te-in/i.test(v.lang) &&
              /male|ravi|prabhat|google/i.test(v.name)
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
        utter.pitch = 0.9;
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
      const timeout = window.setTimeout(() => controller.abort(), 2500);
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
      content:
        "Hey Mister! Nenu GANI — LENKA STORES AI Executive Officer. Security check kosam mee name cheppandi!",
    },
  ]);

  const containerRef = useRef<HTMLDivElement>(null);
  const posRef = useRef({ x: 0, y: 0 });
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const initDoneRef = useRef(false);
  const autoGreetedRef = useRef(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const endChatRef = useRef<HTMLDivElement>(null);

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

  // Auto-speak immediately on open (and on first click anywhere if browser blocks autoplay)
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
        Math.min(window.innerWidth - charW - 8, e.clientX - dragOffsetRef.current.x)
      );
      const ny = Math.max(
        8,
        Math.min(window.innerHeight - charH - 8, e.clientY - dragOffsetRef.current.y)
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
          x: Math.max(window.innerWidth - 360, 290),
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
    const leftSafe = () => (winW() >= 900 ? 260 : 16);
    const charW = 315;
    const charH = 385;

    const pickTarget = () => {
      const minX = leftSafe();
      const maxX = Math.max(minX + 60, winW() - charW - 18);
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
        const clampedX = Math.max(leftSafe(), Math.min(winW() - charW - 12, x));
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
  }, [phase, roamEnabled, isDragging]);

  useEffect(() => {
    endChatRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatOpen]);

  const handleSend = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || thinking) return;

      setInputText("");
      setMessages((prev) => [...prev, { role: "user", content: text }]);

      if (!verified) {
        const norm = text.toLowerCase();
        const ok = BOSS_ALIASES.some((alias) => norm.includes(alias));
        if (ok) {
          setVerified(true);
          const briefing = buildMorningBriefing(storeSnapshot);
          setMessages((prev) => [
            ...prev,
            { role: "assistant", content: briefing },
          ]);
          await sayText(briefing);
        } else {
          const deny =
            "Sorry, boss security match kaledhu. Mee correct name cheppandi!";
          setMessages((prev) => [...prev, { role: "assistant", content: deny }]);
          await sayText(deny);
        }
        return;
      }

      const navTarget = detectLocalNavigation(text);
      if (navTarget && goTab) {
        goTab(navTarget);
        const navReply = `Done Boss! ${navTarget.toUpperCase()} page open chesa. Inkemi cheymantaru?`;
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: navReply },
        ]);
        await sayText(navReply);
        return;
      }

      setThinking(true);
      try {
        const res = await fetch("/api/gani/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: messages.slice(-8),
            storeSnapshot: storeSnapshot || {},
          }),
        });
        const data = await res.json();
        const reply =
          data?.reply || "Boss, temporary server issue vachindhi. Try again!";
        if (data?.navigateTo && goTab) {
          goTab(String(data.navigateTo));
        }
        setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
        await sayText(reply);
      } catch {
        const errText = "Boss, network check chesi malli try cheyandi.";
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
      setBubble("Boss, browser mic support ledhu — chat box lo type cheyandi.");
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
      {/* GANI Floating & Draggable 3D Body — NEVER jumps when Chat opens */}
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
          className="-mb-3 z-10 shrink-0 max-w-[270px] cursor-grab active:cursor-grabbing rounded-xl border border-[#472847] bg-[#16101B]/95 px-3 py-1.5 text-center text-[11px] leading-snug text-[#F8F6FA] shadow-lg backdrop-blur-md pointer-events-auto"
        >
          <span className="mr-1 font-semibold text-[#FFD54A]">
            {verified ? "GANI" : "SECURITY"}:
          </span>
          {bubble.length > 105 ? `${bubble.slice(0, 102)}...` : bubble}
        </div>

        {/* 3D Viewport */}
        <div
          className={`relative w-full flex-1 min-h-[250px] pointer-events-auto ${
            isSpeaking ? "drop-shadow-[0_0_18px_rgba(192,132,252,0.45)]" : ""
          }`}
        >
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
        <div className="-mt-3 z-10 shrink-0 flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#1A1120]/95 px-2.5 py-1 shadow-lg pointer-events-auto">
          <div
            onPointerDown={handleDragStart}
            title="Drag GANI"
            className="cursor-grab active:cursor-grabbing p-1 text-[#C4B8CC] hover:text-[#FFD54A]"
          >
            <GripHorizontal size={13} />
          </div>

          <button
            type="button"
            onClick={toggleMic}
            title="Voice Talk"
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
              listening
                ? "bg-[#FFD54A] text-[#101316]"
                : "bg-[#2B0B3D] text-[#F8F6FA] hover:bg-[#3B1254]"
            }`}
          >
            {listening ? <MicOff size={12} /> : <Mic size={12} />}
            {listening ? "Stop" : "Talk"}
          </button>

          <button
            type="button"
            onClick={() => setChatOpen((o) => !o)}
            title="Open Chat Box (Left Side)"
            className={`rounded-full p-1.5 transition ${
              chatOpen
                ? "bg-[#3B1254] text-[#FFD54A]"
                : "text-[#D8CEE0] hover:bg-[#2E1A2E] hover:text-[#FFD54A]"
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
            className="rounded-full p-1.5 text-[#D8CEE0] hover:bg-[#2E1A2E] hover:text-[#FFD54A]"
          >
            {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>

          {!isIntro && (
            <button
              type="button"
              onClick={() => setRoamEnabled((r) => !r)}
              title={roamEnabled ? "Stay Here" : "Free Roam"}
              className="rounded-full p-1.5 text-[#D8CEE0] hover:bg-[#2E1A2E] hover:text-[#FFD54A]"
            >
              {roamEnabled ? <Pause size={13} /> : <Move size={13} />}
            </button>
          )}
        </div>
      </div>

      {/* Independent LEFT-SIDE Chat Drawer (never moves GANI body) */}
      {chatOpen && (
        <div className="fixed bottom-4 right-4 z-50 flex h-[430px] w-[330px] max-w-[90vw] flex-col overflow-hidden rounded-2xl border border-[#472847] bg-[#120E17]/95 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-[#472847] bg-[#1C1223] px-4 py-2.5">
            <span className="text-xs font-semibold tracking-wide text-[#FFD54A]">
              GANI Transcript & Live Chat
            </span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              className="rounded-md p-1 text-[#C4B8CC] hover:bg-[#2E1A2E] hover:text-white"
            >
              <X size={14} />
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#3B1254] text-[#F8F6FA]"
                      : "border border-[#472847] bg-[#1D1425] text-[#E6DFEC]"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="text-[11px] italic text-[#C084FC]">
                GANI thinking...
              </div>
            )}
            <div ref={endChatRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(inputText);
            }}
            className="flex items-center gap-2 border-t border-[#472847] bg-[#17101E] p-2.5"
          >
            <input
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask GANI anything (store or world)..."
              className="flex-1 rounded-xl border border-[#472847] bg-[#100C15] px-3 py-2 text-xs text-[#F8F6FA] placeholder-[#8E7D9B] outline-none focus:border-[#C084FC]"
            />
            <button
              type="submit"
              disabled={thinking || !inputText.trim()}
              className="rounded-xl bg-[#2B0B3D] p-2 text-[#FFD54A] transition hover:bg-[#3B1254] disabled:opacity-40"
            >
              <Send size={14} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

export default GaniAssistant;
