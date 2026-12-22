"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Mic,
  MicOff,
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

const CHAT_STORAGE_KEY = "lenka_gani_chat_v4";
const VERIFIED_STORAGE_KEY = "lenka_gani_verified_v4";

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
];

const DESTRUCTIVE_PATTERN =
  /\b(delete|remove|wipe|erase|reset all|clear all|cancel all|drop)\b/i;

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

function parseAssistantPayload(raw: string): {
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

  const visMatch = text.match(/\[VISUALS:(\[[\s\S]*?\])\]/i);
  if (visMatch?.[1]) {
    try {
      const parsed = JSON.parse(visMatch[1]);
      if (Array.isArray(parsed)) {
        visuals = parsed.slice(0, 3).map((item) => ({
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

  return {
    cleanText: text.replace(/\n{3,}/g, "\n\n").trim(),
    visuals,
    navigateTab,
  };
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [liveUserCaption, setLiveUserCaption] = useState("");
  const [liveBotCaption, setLiveBotCaption] = useState(INITIAL_GREETING);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: "assistant", content: INITIAL_GREETING },
  ]);
  const [pendingConfirm, setPendingConfirm] = useState<string | null>(null);
  const [lastRetryText, setLastRetryText] = useState<string | null>(null);

  // Shared audio refs for 60fps Three.js sphere (no React rerenders per frame)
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
  const elevenLabsOkRef = useRef<boolean>(true);
  const greetedRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Restore saved chat & session verification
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
          if (lastBot?.role === "assistant") {
            setLiveBotCaption(lastBot.content);
          }
        }
      }
    } catch {
      // ignore storage errors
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

  // Stop audio metering loop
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

  // Stop microphone strictly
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
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].stop();
      }
      micStreamRef.current = null;
    }
    setIsMicOn(false);
    stopAudioMeter();
  }, [stopAudioMeter]);

  // Stop bot speech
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

  // Ensure AudioContext exists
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

  // Speak via server TTS (real AnalyserNode) or browser speechSynthesis (simulated smooth wave)
  const speakText = useCallback(
    async (text: string) => {
      if (mutedRef.current || !text.trim()) return;
      stopSpeech();
      setVoiceState("speaking");

      if (elevenLabsOkRef.current) {
        try {
          const controller = new AbortController();
          const timeout = window.setTimeout(() => controller.abort(), 5000);
          const res = await fetch("/api/gani/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text }),
            signal: controller.signal,
          });
          window.clearTimeout(timeout);

          if (res.ok && res.headers.get("content-type")?.includes("audio")) {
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
                // fallback simulation if CORS/graph error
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
          elevenLabsOkRef.current = false;
        } catch {
          elevenLabsOkRef.current = false;
        }
      }

      // Fallback: browser speechSynthesis with smooth simulated wave between onstart & onend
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
        utter.rate = 0.98;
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

  // One-time greeting on load (non-blocking)
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    const t = window.setTimeout(() => {
      if (!mutedRef.current) {
        // browsers may require user gesture; safe silent catch
        speakText(INITIAL_GREETING).catch(() => {});
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [speakText]);

  // Keyboard shortcuts: Esc closes voice overlay; Ctrl+G toggles side panel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && voiceOverlayOpen) {
        stopMicrophone();
        stopSpeech();
        setVoiceOverlayOpen(false);
        setVoiceState("standby");
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "g") {
        e.preventDefault();
        setPanelOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [voiceOverlayOpen, stopMicrophone, stopSpeech]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      stopMicrophone();
      stopSpeech();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopMicrophone, stopSpeech]);

  // Handle message send
  const processMessage = useCallback(
    async (rawText: string, skipConfirm = false) => {
      const text = rawText.trim();
      if (!text || loading) return;

      // Require confirmation before destructive/mutating commands
      if (verified && !skipConfirm && DESTRUCTIVE_PATTERN.test(text)) {
        setPendingConfirm(text);
        setVoiceState("standby");
        return;
      }

      setErrorMsg(null);
      setLastRetryText(text);
      setLiveUserCaption(text);
      setInput("");
      setMessages((prev) => [...prev, { role: "user", content: text }]);

      // Security gate check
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

      try {
        const res = await fetch("/api/gani/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: messages.slice(-8).map((m) => ({
              role: m.role,
              content: m.content,
            })),
            activeSection,
            storeSnapshot,
          }),
        });

        if (!res.ok) {
          throw new Error(`Server returned ${res.status}`);
        }

        const data = (await res.json()) as {
          reply?: string;
          text?: string;
          message?: string;
          error?: string;
        };

        const rawReply =
          data.reply || data.text || data.message || data.error || "";
        if (!rawReply) {
          throw new Error("Empty response from GANI");
        }

        const { cleanText, visuals, navigateTab } =
          parseAssistantPayload(rawReply);

        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: cleanText, visuals },
        ]);
        setLiveBotCaption(cleanText);

        if (navigateTab) {
          if (onNavigateTab) onNavigateTab(navigateTab);
          else if (onNavigate) onNavigate(navigateTab);
        }

        setLoading(false);
        await speakText(cleanText);
      } catch (err: any) {
        setLoading(false);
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

  // Start / Stop live microphone + AnalyserNode + SpeechRecognition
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
        setErrorMsg(
          "Live speech-to-text is unsupported in this browser. Type below."
        );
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
          if (event.results[i].isFinal) {
            finalTranscript += piece;
          } else {
            interim += piece;
          }
        }
        setLiveUserCaption((finalTranscript + interim).trim());
      };

      rec.onerror = () => {
        stopMicrophone();
        setVoiceState("error");
        setErrorMsg("Microphone error or permission blocked. Type below.");
      };

      rec.onend = () => {
        const captured = finalTranscript.trim();
        stopMicrophone();
        if (captured) {
          processMessage(captured);
        } else {
          setVoiceState("standby");
        }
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
    setVoiceState("standby");
    try {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const closeOverlay = () => {
    stopMicrophone();
    stopSpeech();
    setVoiceOverlayOpen(false);
    setVoiceState("standby");
  };

  const statusText =
    voiceState === "listening"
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
      ? "bg-[#00C8FF]"
      : voiceState === "thinking"
        ? "bg-[#AA6EFF]"
        : voiceState === "speaking"
          ? "bg-[#00FFBE]"
          : voiceState === "error"
            ? "bg-[#FF4D4F]"
            : "bg-[#00C8FF]/80";

  return (
    <>
      {/* Slide Open/Close Handle when Panel is Closed */}
      {!panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          title="Open GANI (Ctrl+G)"
          className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-center gap-1.5 rounded-l-2xl border border-r-0 border-[#00C8FF]/40 bg-[#030812] px-3 py-3 text-xs font-semibold text-[#00C8FF] shadow-[0_8px_30px_rgba(0,200,255,0.22)] hover:bg-[#071224] transition-all"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline tracking-wide">GANI</span>
        </button>
      )}

      {/* Unified Right-Side Slide Panel with Fixed Top TV Display */}
      <aside
        className={`fixed top-0 right-0 z-40 h-screen w-full sm:w-[340px] flex flex-col border-l border-[#00C8FF]/25 bg-[#070D19] text-slate-100 shadow-[-12px_0_40px_rgba(0,0,0,0.45)] transition-transform duration-300 ease-out ${
          panelOpen ? "translate-x-0" : "translate-x-full pointer-events-none"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800/80 bg-[#030812]">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`h-2 w-2 rounded-full ${statusDotColor} shrink-0`} />
            <div className="truncate">
              <div className="text-xs font-semibold tracking-wider text-slate-100">
                GANI CORE
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {verified ? "Boss Verified" : "Security Check Required"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setVoiceOverlayOpen(true)}
              title="Full-Screen Voice Mode"
              className="rounded-lg p-1.5 text-slate-400 hover:text-[#00C8FF] hover:bg-slate-800/70 transition"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (!muted) stopSpeech();
                setMuted((m) => !m);
              }}
              title={muted ? "Unmute" : "Mute"}
              className="rounded-lg p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition"
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={clearChat}
              title="Clear chat"
              className="rounded-lg p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800/70 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              title="Collapse Panel (Ctrl+G)"
              className="rounded-lg p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Fixed Top TV Display Screen (Three.js Sphere + 64-bar Waveform) */}
        <div className="relative shrink-0 bg-[#030812] border-b border-slate-800/90 px-2 pt-2 pb-2">
          <div className="relative rounded-xl border border-[#00C8FF]/20 bg-[#030812] overflow-hidden shadow-inner">
            <GaniVoiceSphere
              state={voiceState}
              audioLevelRef={audioLevelRef}
              frequencyDataRef={frequencyDataRef}
              compact
            />
            <div className="flex items-center justify-between px-3 pb-2 pt-0.5 text-[10px]">
              <span className="text-slate-400 truncate max-w-[70%]">
                {statusText}
              </span>
              {voiceState === "error" && lastRetryText && (
                <button
                  type="button"
                  onClick={() => processMessage(lastRetryText)}
                  className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 text-rose-300 hover:bg-rose-500/30"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Retry
                </button>
              )}
            </div>
          </div>

          {/* Quick Action Chips */}
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => processMessage(chip)}
                className="shrink-0 rounded-full border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[10px] font-medium text-slate-300 hover:border-[#00C8FF]/60 hover:text-[#00C8FF] transition"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Confirmation Guard Banner */}
        {pendingConfirm && (
          <div className="mx-3 mt-2 rounded-xl border border-amber-500/40 bg-amber-950/40 p-2.5 text-xs text-amber-100">
            <div className="flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="font-medium">Confirm action?</p>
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
                    className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Yes, proceed
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className="rounded-md border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Chat Stream + Inline Product Image Carousel */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${
                m.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-[#00C8FF] text-[#030812] font-medium"
                    : "bg-slate-900 border border-slate-800 text-slate-200"
                }`}
              >
                {m.content}
              </div>

              {m.visuals && m.visuals.length > 0 && (
                <div className="mt-2 flex w-full gap-2 overflow-x-auto pb-1">
                  {m.visuals.map((card, cIdx) => (
                    <div
                      key={`${idx}-${cIdx}`}
                      className="w-[148px] shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-900"
                    >
                      <div className="aspect-square w-full bg-slate-950 overflow-hidden">
                        <img
                          src={buildImageUrl(card, cIdx)}
                          alt={card.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      </div>
                      <div className="p-2">
                        <div className="text-[11px] font-semibold text-slate-100 truncate">
                          {card.title}
                        </div>
                        {card.subtitle && (
                          <div className="text-[10px] text-slate-400 truncate">
                            {card.subtitle}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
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
          className="shrink-0 border-t border-slate-800/90 bg-[#030812] p-2.5 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleMic}
            title={isMicOn ? "Stop Mic" : "Start Mic"}
            className={`shrink-0 rounded-xl p-2 transition ${
              isMicOn
                ? "bg-[#00C8FF] text-[#030812]"
                : "bg-slate-800 text-slate-300 hover:text-[#00C8FF]"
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
              verified ? "Ask GANI anything..." : "Enter full name to verify..."
            }
            className="flex-1 min-w-0 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#00C8FF]/60 focus:outline-none"
          />

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="shrink-0 rounded-xl bg-[#00C8FF] p-2 text-[#030812] disabled:opacity-40 hover:bg-[#33d3ff] transition"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </aside>

      {/* Full-Screen Voice Overlay (#030812, Esc to close) */}
      {voiceOverlayOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="GANI Voice Interface"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#030812] text-slate-100 px-4 py-6 sm:py-8"
        >
          {/* Top Title & Close */}
          <div className="w-full max-w-4xl flex items-center justify-between">
            <div className="text-sm sm:text-base font-medium tracking-[0.22em] text-slate-200 uppercase">
              GANI · Lenka Stores
            </div>
            <button
              type="button"
              onClick={closeOverlay}
              title="Close (Esc)"
              className="rounded-full border border-slate-800 bg-slate-900/70 p-2.5 text-slate-300 hover:border-slate-600 hover:text-white transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Center 3D Fibonacci Sphere + Dual HUD Rings + 64-bar Waveform */}
          <div className="flex-1 w-full flex flex-col items-center justify-center min-h-0">
            <GaniVoiceSphere
              state={voiceState}
              audioLevelRef={audioLevelRef}
              frequencyDataRef={frequencyDataRef}
            />

            {/* Live Captions */}
            <div className="mt-4 w-full max-w-xl text-center space-y-2 px-2">
              {liveUserCaption && (
                <p className="text-xs sm:text-sm text-[#00C8FF]/90 truncate">
                  You: {liveUserCaption}
                </p>
              )}
              <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed">
                {liveBotCaption}
              </p>
            </div>
          </div>

          {/* Bottom Controls + Status Label + Text Fallback */}
          <div className="w-full max-w-xl flex flex-col items-center gap-3">
            <div className="flex items-center gap-3">
              <span className={`h-2 w-2 rounded-full ${statusDotColor}`} />
              <span className="text-xs uppercase tracking-[0.18em] text-slate-400">
                {statusText}
              </span>
              {voiceState === "error" && lastRetryText && (
                <button
                  type="button"
                  onClick={() => processMessage(lastRetryText)}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-3 py-1 text-xs text-rose-300 hover:bg-rose-500/30"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 w-full">
              <button
                type="button"
                onClick={toggleMic}
                title={isMicOn ? "Stop Microphone" : "Start Microphone"}
                className={`shrink-0 rounded-full p-3.5 transition ${
                  isMicOn
                    ? "bg-[#00C8FF] text-[#030812] shadow-[0_0_24px_rgba(0,200,255,0.45)]"
                    : "border border-slate-700 bg-slate-900 text-slate-200 hover:border-[#00C8FF]"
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
                className="flex-1 flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5"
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
                  className="rounded-full bg-[#00C8FF] p-2 text-[#030812] disabled:opacity-40"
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
                title={muted ? "Unmute" : "Mute"}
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
    </>
  );
}
