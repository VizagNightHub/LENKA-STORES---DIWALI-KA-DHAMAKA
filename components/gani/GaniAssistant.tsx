"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { GaniVoiceSphere, type VoiceState } from "./GaniVoiceSphere";

export interface VisualCardItem {
  title: string;
  subtitle: string;
  prompt: string;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  visuals?: VisualCardItem[];
}

export interface GaniAssistantProps {
  onNavigateTab?: (target: string) => void;
  onNavigate?: (section: string) => void;
  activeSection?: string;
  storeSnapshot?: Record<string, unknown>;
  [key: string]: unknown;
}

const CHAT_STORAGE_KEY = "lenka_gani_chat_v5";
const VERIFIED_STORAGE_KEY = "lenka_gani_verified_v5";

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
  "Top Seasonal Products",
  "Play Product Presentation",
];

const DESTRUCTIVE_PATTERN =
  /\b(delete|remove|wipe|erase|reset all|clear all|cancel all|drop)\b/i;

const PRESENTATION_TRIGGER =
  /\b(presentation|pragentation|present|project|slides?|report|show.*image|product.*image|screen.*play|play.*screen)\b/i;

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

function extractFallbackVisuals(
  aiText: string,
  userPrompt: string
): VisualCardItem[] {
  const text = `${aiText} ${userPrompt}`.toLowerCase();
  const candidates: Array<{ match: RegExp; item: VisualCardItem }> = [
    {
      match: /popsocket|pop socket|phone grip/i,
      item: {
        title: "Custom Mobile PopSocket",
        subtitle: "High margin · Low investment",
        prompt: "custom printed mobile phone popsocket grip product",
      },
    },
    {
      match: /cable organizer|silicone cable|cord holder/i,
      item: {
        title: "Silicone Cable Organizer",
        subtitle: "Daily utility · Youth favorite",
        prompt: "silicone desk cable organizer holder product",
      },
    },
    {
      match: /led|lamp|sunset|ambient/i,
      item: {
        title: "Ambient LED Lamp",
        subtitle: "Trending gift & room decor",
        prompt: "modern sunset ambient LED lamp product",
      },
    },
    {
      match: /flask|bottle|thermal/i,
      item: {
        title: "Insulated Thermal Flask",
        subtitle: "All-season bestseller",
        prompt: "matte insulated stainless steel water bottle flask",
      },
    },
    {
      match: /hoodie|winter|jacket/i,
      item: {
        title: "Oversized Hoodie",
        subtitle: "Seasonal apparel demand",
        prompt: "minimalist oversized cotton hoodie apparel",
      },
    },
    {
      match: /sunglass|uv|fan/i,
      item: {
        title: "Mini Portable Fan",
        subtitle: "Summer impulse bestseller",
        prompt: "rechargeable mini handheld portable USB fan",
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

  if (found.length === 0 && PRESENTATION_TRIGGER.test(userPrompt)) {
    return [
      {
        title: "Custom Mobile PopSocket",
        subtitle: "Low cost · High margin starter",
        prompt: "custom printed mobile phone popsocket",
      },
      {
        title: "Silicone Cable Organizer",
        subtitle: "Fast moving tech accessory",
        prompt: "silicone cable organizer desk holder",
      },
      {
        title: "Insulated Thermal Flask",
        subtitle: "Premium repeat-order product",
        prompt: "stainless steel thermal water bottle",
      },
    ];
  }

  return found;
}

function parseAssistantPayload(
  raw: string,
  userPrompt: string
): {
  cleanText: string;
  visuals: VisualCardItem[];
  navigateTab: string | null;
} {
  let text = raw || "";
  let visuals: VisualCardItem[] = [];
  let navigateTab: string | null = null;

  const navMatch = text.match(/\[NAVIGATE:([a-zA-Z0-9_-]+)\]/i);
  if (navMatch?.[1]) {
    navigateTab = navMatch[1].toLowerCase();
    text = text.replace(navMatch[0], "");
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

  if (
    visuals.length === 0 &&
    (PRESENTATION_TRIGGER.test(userPrompt) ||
      /visual card|presentation|slide|on your screen/i.test(cleanText))
  ) {
    visuals = extractFallbackVisuals(cleanText, userPrompt);
  }

  return { cleanText, visuals, navigateTab };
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
  onNavigateTab,
  onNavigate,
  activeSection,
  storeSnapshot,
}: GaniAssistantProps) {
  const [panelOpen, setPanelOpen] = useState(true);
  const [voiceOverlayOpen, setVoiceOverlayOpen] = useState(false);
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
  const [pendingConfirm, setPendingConfirm] = useState<string | null>(null);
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
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const mutedRef = useRef<boolean>(false);
  const greetedRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Auto-advance presentation slides when playing
  useEffect(() => {
    if (!deckSlides || deckSlides.length <= 1 || !deckAutoPlay) return;
    const id = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % deckSlides.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [deckSlides, deckAutoPlay]);

  useEffect(() => {
    try {
      const savedVerified = window.sessionStorage.getItem(VERIFIED_STORAGE_KEY);
      if (savedVerified === "1") setVerified(true);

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

  const stopMicrophone = useCallback(() => {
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
    if (micStreamRef.current) {
      const tracks = micStreamRef.current.getTracks();
      for (let i = 0; i < tracks.length; i++) tracks[i].stop();
      micStreamRef.current = null;
    }
    setIsMicOn(false);
    stopAudioMeter();
  }, [stopAudioMeter]);

  const stopSpeech = useCallback(() => {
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

  // Speak using ElevenLabs HD voice first (never permanently disabled on 1 timeout)
  const speakText = useCallback(
    async (text: string) => {
      if (mutedRef.current || !text.trim()) return;
      stopSpeech();
      setVoiceState("speaking");

      try {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 12000);
        const res = await fetch("/api/gani/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal: controller.signal,
        });
        window.clearTimeout(timeout);

        if (res.ok && res.headers.get("content-type")?.includes("audio")) {
          setVoiceSource("hd");
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          activeAudioElRef.current = audio;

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
            } catch {
              // ignore analyser hookup error
            }
          }

          audio.onended = () => {
            URL.revokeObjectURL(url);
            activeAudioElRef.current = null;
            stopAudioMeter();
            setVoiceState("standby");
          };
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            activeAudioElRef.current = null;
            stopAudioMeter();
            setVoiceState("standby");
          };
          await audio.play();
          return;
        }
      } catch {
        // fall through to browser voice only for this utterance
      }

      setVoiceSource("web");
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceState("standby");
        return;
      }

      try {
        const synth = window.speechSynthesis;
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
        utter.rate = 1.0;
        utter.pitch = 0.94;

        utter.onstart = () => {
          setVoiceState("speaking");
          let phase = 0;
          synthWaveTimerRef.current = window.setInterval(() => {
            phase += 0.28;
            const env =
              0.38 +
              0.32 * Math.sin(phase) +
              0.18 * Math.sin(phase * 2.3);
            audioLevelRef.current = Math.max(0.15, Math.min(env, 0.95));
          }, 50);
        };
        utter.onend = () => {
          stopAudioMeter();
          setVoiceState("standby");
        };
        utter.onerror = () => {
          stopAudioMeter();
          setVoiceState("standby");
        };

        synth.speak(utter);
      } catch {
        stopAudioMeter();
        setVoiceState("standby");
      }
    },
    [ensureAudioContext, startAnalyserLoop, stopAudioMeter, stopSpeech]
  );

  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = window.setTimeout(() => {
      if (!mutedRef.current) {
        speakText(INITIAL_GREETING).catch(() => {});
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [speakText]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deckSlides) {
          setDeckSlides(null);
          return;
        }
        if (voiceOverlayOpen) {
          stopMicrophone();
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
  }, [deckSlides, voiceOverlayOpen, stopMicrophone, stopSpeech]);

  useEffect(() => {
    return () => {
      stopMicrophone();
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
      if (!text || loading) return;

      if (verified && !skipConfirm && DESTRUCTIVE_PATTERN.test(text)) {
        setPendingConfirm(text);
        setVoiceState("standby");
        return;
      }

      const wantsPresentation = PRESENTATION_TRIGGER.test(text);

      setErrorMsg(null);
      setLastRetryText(text);
      setLiveUserCaption(text);
      setInput("");
      setMessages((prev) => [...prev, { role: "user", content: text }]);

      if (!verified) {
        const lower = text.toLowerCase();
        const isBoss = BOSS_ALIASES.some((alias) => lower.includes(alias));
        if (isBoss) {
          setVerified(true);
          try {
            window.sessionStorage.setItem(VERIFIED_STORAGE_KEY, "1");
          } catch {
            // ignore
          }
          const briefing = buildMorningBriefing(storeSnapshot);
          setMessages((prev) => [
            ...prev,
            { role: "assistant", content: briefing },
          ]);
          setLiveBotCaption(briefing);
          speakText(briefing);
        } else {
          const denied =
            "Access denied. Security check failed. Please state your full name, Boss.";
          setMessages((prev) => [
            ...prev,
            { role: "assistant", content: denied },
          ]);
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
            message: `${text}\n[SYSTEM NOTE: Reply strictly in crisp, executive Indian English only (zero Telugu words). Always include [VISUALS:[{"title":"...","subtitle":"...","prompt":"..."}]] JSON when suggesting products, reports, or presentations.]`,
            history: messages.slice(-8).map((m) => ({
              role: m.role,
              content: m.content,
            })),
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
        };

        const rawReply =
          data.reply || data.text || data.message || data.error || "";
        if (!rawReply) throw new Error("Empty response from GANI");

        const { cleanText, visuals, navigateTab } = parseAssistantPayload(
          rawReply,
          text
        );

        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: cleanText, visuals },
        ]);
        setLiveBotCaption(cleanText);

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
      }
    },
    [
      activeSection,
      loading,
      messages,
      onNavigate,
      onNavigateTab,
      speakText,
      storeSnapshot,
      verified,
    ]
  );

  const toggleMic = useCallback(async () => {
    if (isMicOn) {
      stopMicrophone();
      setVoiceState("standby");
      return;
    }

    setErrorMsg(null);
    stopSpeech();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const ctx = ensureAudioContext();
      if (ctx) {
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.82;
        source.connect(analyser);
        analyserRef.current = analyser;
        startAnalyserLoop(analyser);
      }

      const SpeechRec =
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition;

      if (!SpeechRec) {
        setIsMicOn(true);
        setVoiceState("listening");
        setErrorMsg("Speech-to-text unsupported in this browser. Type below.");
        return;
      }

      const rec = new SpeechRec();
      rec.lang = "en-IN";
      rec.interimResults = true;
      rec.continuous = false;

      let finalTranscript = "";
      rec.onresult = (event: any) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalTranscript += piece;
          else interim += piece;
        }
        setLiveUserCaption((finalTranscript + interim).trim());
      };

      rec.onerror = () => {
        stopMicrophone();
        setVoiceState("error");
        setErrorMsg("Microphone error or blocked. Type below.");
      };

      rec.onend = () => {
        const captured = finalTranscript.trim();
        stopMicrophone();
        if (captured) processMessage(captured);
        else setVoiceState("standby");
      };

      recognitionRef.current = rec;
      rec.start();
      setIsMicOn(true);
      setVoiceState("listening");
    } catch {
      stopMicrophone();
      setVoiceState("error");
      setErrorMsg("Mic blocked or unavailable. Use text input below.");
    }
  }, [
    ensureAudioContext,
    isMicOn,
    processMessage,
    startAnalyserLoop,
    stopMicrophone,
    stopSpeech,
  ]);

  const clearChat = () => {
    stopSpeech();
    setMessages([{ role: "assistant", content: INITIAL_GREETING }]);
    setLiveBotCaption(INITIAL_GREETING);
    setLiveUserCaption("");
    setErrorMsg(null);
    setPreparingReport(false);
    setVoiceState("standby");
    try {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const statusText = preparingReport
    ? "Preparing project screen report..."
    : voiceState === "listening"
      ? "Listening..."
      : voiceState === "thinking"
        ? "Thinking..."
        : voiceState === "speaking"
          ? "Speaking..."
          : voiceState === "error"
            ? errorMsg || "Something went wrong."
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
      {/* Slide Open Handle */}
      {!panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          title="Open GANI (Ctrl+G)"
          className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-center gap-1.5 rounded-l-2xl border border-r-0 border-[#FF8C1A]/50 bg-[#080604] px-3.5 py-3.5 text-xs font-semibold text-[#FF8C1A] shadow-[0_8px_30px_rgba(255,140,26,0.28)] hover:bg-[#140d07] transition-all"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline tracking-wider">GANI</span>
        </button>
      )}

      {/* Spacious Right-Side Slide Panel (Near Double Size) */}
      <aside
        className={`fixed top-0 right-0 z-40 h-screen w-full sm:w-[440px] lg:w-[490px] flex flex-col border-l border-[#FF8C1A]/30 bg-[#090706] text-slate-100 shadow-[-16px_0_48px_rgba(0,0,0,0.55)] transition-transform duration-300 ease-out ${
          panelOpen ? "translate-x-0" : "translate-x-full pointer-events-none"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/15 bg-[#030305]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`h-2.5 w-2.5 rounded-full ${statusDotColor} shrink-0`} />
            <div className="truncate">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold tracking-[0.16em] text-amber-50">
                  J.A.R.V.I.S · GANI
                </span>
                <span className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {voiceSource === "hd" ? "HD Voice" : "Web Voice"}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {verified ? "Boss Verified · Lenka Vardhan Sai" : "Security Check Required"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setVoiceOverlayOpen(true)}
              title="Full-Screen Voice Mode"
              className="rounded-lg p-1.5 text-slate-400 hover:text-[#FF8C1A] hover:bg-amber-500/10 transition"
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
              className="rounded-lg p-1.5 text-slate-400 hover:text-amber-100 hover:bg-amber-500/10 transition"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={clearChat}
              title="Clear chat"
              className="rounded-lg p-1.5 text-slate-400 hover:text-rose-400 hover:bg-amber-500/10 transition"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              title="Collapse Panel (Ctrl+G)"
              className="rounded-lg p-1.5 text-slate-400 hover:text-amber-100 hover:bg-amber-500/10 transition"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Fixed Top TV Display Screen (Large J.A.R.V.I.S. Orange Sphere) */}
        <div className="relative shrink-0 bg-[#050404] border-b border-amber-500/20 px-3 pt-3 pb-2.5">
          <div className="relative rounded-2xl border border-[#FF8C1A]/25 bg-[#030306] overflow-hidden shadow-[inset_0_0_40px_rgba(255,140,26,0.08)]">
            <GaniVoiceSphere
              state={voiceState}
              audioLevelRef={audioLevelRef}
              frequencyDataRef={frequencyDataRef}
              compact
            />
            <div className="flex items-center justify-between px-4 pb-2.5 pt-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-amber-200/80 truncate max-w-[72%]">
                {preparingReport && (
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

          {/* Quick Action Chips */}
          <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => processMessage(chip)}
                className="shrink-0 rounded-full border border-amber-500/25 bg-[#120d09] px-3 py-1.5 text-[11px] font-medium text-amber-100/85 hover:border-[#FF8C1A] hover:text-[#FF8C1A] transition"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Preparing Report Banner */}
        {preparingReport && (
          <div className="mx-3 mt-2.5 flex items-center gap-2.5 rounded-xl border border-[#FF8C1A]/40 bg-amber-950/35 px-3 py-2 text-xs text-amber-100">
            <Loader2 className="h-4 w-4 animate-spin text-[#FF8C1A] shrink-0" />
            <span>Preparing project screen report with live product visuals...</span>
          </div>
        )}

        {/* Confirmation Guard */}
        {pendingConfirm && (
          <div className="mx-3 mt-2.5 rounded-xl border border-amber-500/50 bg-amber-950/50 p-3 text-xs text-amber-100">
            <div className="flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold">Confirm action?</p>
                <p className="text-[11px] text-amber-200/80 truncate mt-0.5">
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
                    className="rounded-md bg-[#FF8C1A] px-3 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Yes, proceed
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className="rounded-md border border-slate-700 px-3 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Chat Stream + Inline Visual Cards + Play Presentation Button */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-[#FF8C1A] text-[#0b0704] font-semibold"
                    : "bg-[#120e0b] border border-amber-500/15 text-slate-100"
                }`}
              >
                {m.content}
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
                        className="w-[175px] shrink-0 cursor-pointer overflow-hidden rounded-xl border border-amber-500/25 bg-[#120e0b] hover:border-[#FF8C1A] transition"
                      >
                        <div className="aspect-square w-full bg-[#050404] overflow-hidden">
                          <img
                            src={buildImageUrl(card, cIdx)}
                            alt={card.title}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="p-2.5">
                          <div className="text-xs font-semibold text-amber-50 truncate">
                            {card.title}
                          </div>
                          {card.subtitle && (
                            <div className="text-[11px] text-amber-200/60 truncate mt-0.5">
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#FF8C1A]/50 bg-[#FF8C1A]/15 px-3 py-1.5 text-[11px] font-semibold text-[#FFB84D] hover:bg-[#FF8C1A]/25 transition"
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

        {/* Bottom Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            processMessage(input);
          }}
          className="shrink-0 border-t border-amber-500/20 bg-[#050404] p-3 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleMic}
            title={isMicOn ? "Stop Mic" : "Start Mic"}
            className={`shrink-0 rounded-xl p-2.5 transition ${
              isMicOn
                ? "bg-[#FF8C1A] text-[#0b0704]"
                : "bg-[#17120d] text-amber-200/80 hover:text-[#FF8C1A]"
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
                ? "Ask GANI anything..."
                : "Enter full name to verify..."
            }
            className="flex-1 min-w-0 rounded-xl border border-amber-500/20 bg-[#120e0b] px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#FF8C1A]/70 focus:outline-none"
          />

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="shrink-0 rounded-xl bg-[#FF8C1A] p-2.5 text-[#0b0704] disabled:opacity-40 hover:bg-amber-400 transition"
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
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#030306] text-slate-100 px-4 py-6 sm:py-8"
        >
          <div className="w-full max-w-4xl flex items-center justify-between">
            <div className="text-sm sm:text-base font-semibold tracking-[0.24em] text-[#FF8C1A] uppercase">
              J.A.R.V.I.S · Lenka Stores
            </div>
            <button
              type="button"
              onClick={() => {
                stopMicrophone();
                stopSpeech();
                setVoiceOverlayOpen(false);
                setVoiceState("standby");
              }}
              className="rounded-full border border-amber-500/30 bg-[#120e0b] p-2.5 text-amber-200 hover:border-[#FF8C1A] transition"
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
                <p className="text-xs sm:text-sm text-[#FFD166] truncate">
                  You: {liveUserCaption}
                </p>
              )}
              <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed">
                {liveBotCaption}
              </p>
            </div>
          </div>

          <div className="w-full max-w-xl flex flex-col items-center gap-3">
            <div className="flex items-center gap-3">
              <span className={`h-2 w-2 rounded-full ${statusDotColor}`} />
              <span className="text-xs uppercase tracking-[0.18em] text-amber-200/75">
                {statusText}
              </span>
            </div>

            <div className="flex items-center gap-3 w-full">
              <button
                type="button"
                onClick={toggleMic}
                className={`shrink-0 rounded-full p-3.5 transition ${
                  isMicOn
                    ? "bg-[#FF8C1A] text-[#0b0704] shadow-[0_0_24px_rgba(255,140,26,0.5)]"
                    : "border border-amber-500/30 bg-[#120e0b] text-amber-100 hover:border-[#FF8C1A]"
                }`}
              >
                {isMicOn ? (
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
                className="flex-1 flex items-center gap-2 rounded-full border border-amber-500/25 bg-[#120e0b] px-3 py-1.5"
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
                  disabled={loading || !input.trim()}
                  className="rounded-full bg-[#FF8C1A] p-2 text-[#0b0704] disabled:opacity-40"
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
                className="shrink-0 rounded-full border border-amber-500/30 bg-[#120e0b] p-3.5 text-amber-100 hover:border-[#FF8C1A] transition"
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

      {/* Full-Screen Product Presentation Deck Modal */}
      {deckSlides && deckSlides.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#030306]/95 backdrop-blur-sm p-4 sm:p-8"
        >
          <div className="w-full max-w-4xl rounded-3xl border border-[#FF8C1A]/35 bg-[#0b0907] shadow-[0_30px_90px_rgba(255,140,26,0.18)] overflow-hidden">
            {/* Deck Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-amber-500/20 bg-[#050404]">
              <div className="flex items-center gap-2.5">
                <Presentation className="h-5 w-5 text-[#FF8C1A]" />
                <div>
                  <div className="text-sm font-bold tracking-wider text-amber-50">
                    {deckTitle}
                  </div>
                  <div className="text-[11px] text-amber-200/60">
                    Slide {slideIndex + 1} of {deckSlides.length}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeckAutoPlay((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 px-3 py-1.5 text-xs text-amber-200 hover:border-[#FF8C1A]"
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

            {/* Active Slide */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 items-center">
              <div className="aspect-square w-full max-w-[360px] mx-auto rounded-2xl border border-amber-500/25 bg-[#050404] overflow-hidden">
                <img
                  src={buildImageUrl(deckSlides[slideIndex], slideIndex)}
                  alt={deckSlides[slideIndex].title}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="space-y-4">
                <span className="inline-block rounded-full bg-[#FF8C1A]/15 border border-[#FF8C1A]/40 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#FF8C1A]">
                  Featured Concept #{slideIndex + 1}
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-amber-50 leading-tight">
                  {deckSlides[slideIndex].title}
                </h2>
                <p className="text-sm text-amber-200/80 font-medium">
                  {deckSlides[slideIndex].subtitle}
                </p>
                {deckNotes && (
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-5 border-l-2 border-[#FF8C1A]/50 pl-3">
                    {deckNotes}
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
                    className="rounded-xl border border-amber-500/30 bg-[#120e0b] px-4 py-2 text-xs font-medium text-amber-100 hover:border-[#FF8C1A]"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex((prev) => (prev + 1) % deckSlides.length)
                    }
                    className="rounded-xl bg-[#FF8C1A] px-4 py-2 text-xs font-semibold text-[#0b0704] hover:bg-amber-400"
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
