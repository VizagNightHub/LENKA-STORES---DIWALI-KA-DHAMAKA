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

  useEffect(() => {
    if (autoGreetedRef.current || muted) return;
    const greet = () => {
      if (autoGreetedRef.current) return;
      autoGreetedRef.current = true;
      setSpeaking(true);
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

        setMessages((
