"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Mic,
  MicOff,
  ShieldCheck,
  Unlock,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

const SESSION_UNLOCK_KEY = "lenka_gani_exec_unlocked_v1";
const EXPECTED_NAME = "lenka vardhan sai";
const MAX_ATTEMPTS = 3;
const COOLDOWN_SECONDS = 30;

export function clearGaniSecurityLock() {
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

interface SpeechRecognitionResultLike {
  readonly [index: number]: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly results: {
    readonly [index: number]: SpeechRecognitionResultLike;
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

interface GaniSecurityGateProps {
  children: React.ReactNode;
  adminEmail?: string;
}

type GatePhase = "LOCKED" | "VERIFYING" | "DENIED" | "GRANTED";

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function normalizeName(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

function formatIstClock(): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    })
      .format(new Date())
      .toUpperCase();
  } catch {
    return "";
  }
}

export function GaniSecurityGate({
  children,
  adminEmail,
}: GaniSecurityGateProps) {
  const [hydrated, setHydrated] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [phase, setPhase] = useState<GatePhase>("LOCKED");
  const [nameInput, setNameInput] = useState("");
  const [ganiLine, setGaniLine] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [istClock, setIstClock] = useState("");
  const [shakeKey, setShakeKey] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const greetedRef = useRef(false);

  const speak = useCallback(
    (text: string) => {
      if (!voiceEnabled || typeof window === "undefined") return;
      if (!("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ||
          voices.find((v) => v.lang.toLowerCase().startsWith("en-gb")) ||
          voices.find((v) => v.lang.toLowerCase().startsWith("en"));
        if (preferred) utter.voice = preferred;
        utter.lang = "en-IN";
        utter.rate = 0.98;
        utter.pitch = 1;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [voiceEnabled]
  );

  // Hydrate session lock state immediately on client mount
  useEffect(() => {
    let isSessionUnlocked = false;
    try {
      isSessionUnlocked =
        window.sessionStorage.getItem(SESSION_UNLOCK_KEY) === "true";
    } catch {
      isSessionUnlocked = false;
    }
    setUnlocked(isSessionUnlocked);
    setHydrated(true);
    setIstClock(formatIstClock());

    const timer = window.setInterval(() => {
      setIstClock(formatIstClock());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Greet once when locked gate opens
  useEffect(() => {
    if (!hydrated || unlocked || greetedRef.current) return;
    greetedRef.current = true;
    const greetingText = `${getTimeGreeting()}. Executive security check active. Please state or type your full name to unlock LENKA STORES operations.`;
    setGaniLine(greetingText);
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
      speak(greetingText);
    }, 450);
    return () => window.clearTimeout(t);
  }, [hydrated, unlocked, speak]);

  // Lock background scrolling & block Escape while locked
  useEffect(() => {
    if (!hydrated || unlocked) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const blockEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", blockEscape, true);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", blockEscape, true);
    };
  }, [hydrated, unlocked]);

  // Cooldown countdown after repeated failed attempts
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop error
    }
    setIsListening(false);
  }, []);

  const verifyIdentity = useCallback(
    (candidate: string) => {
      if (cooldown > 0 || phase === "GRANTED") return;
      const cleaned = normalizeName(candidate);
      if (!cleaned) return;

      stopListening();
      setPhase("VERIFYING");

      window.setTimeout(() => {
        if (cleaned === EXPECTED_NAME) {
          setPhase("GRANTED");
          const welcome =
            "Welcome back, Lenka Vardhan Sai. Identity verified. Now you have full access, Boss.";
          setGaniLine(welcome);
          speak(welcome);

          try {
            window.sessionStorage.setItem(SESSION_UNLOCK_KEY, "true");
          } catch {
            // Ignore storage error
          }

          window.setTimeout(() => {
            setUnlocked(true);
          }, 2300);
        } else {
          const nextAttempts = attempts + 1;
          setAttempts(nextAttempts);
          setShakeKey((k) => k + 1);
          setPhase("DENIED");
          setNameInput("");

          if (nextAttempts >= MAX_ATTEMPTS) {
            setCooldown(COOLDOWN_SECONDS);
            setAttempts(0);
            const lockMsg = `Identity mismatch. Too many attempts. Console locked for ${COOLDOWN_SECONDS} seconds.`;
            setGaniLine(lockMsg);
            speak(lockMsg);
          } else {
            const left = MAX_ATTEMPTS - nextAttempts;
            const denyMsg = `Identity mismatch. Access denied. ${left} attempt${
              left === 1 ? "" : "s"
            } remaining.`;
            setGaniLine(denyMsg);
            speak(denyMsg);
          }

          window.setTimeout(() => {
            setPhase("LOCKED");
            inputRef.current?.focus();
          }, 900);
        }
      }, 380);
    },
    [attempts, cooldown, phase, speak, stopListening]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyIdentity(nameInput);
  };

  const handleToggleMic = () => {
    if (cooldown > 0 || phase === "GRANTED") return;
    if (isListening) {
      stopListening();
      return;
    }
    if (typeof window === "undefined") return;
    const win = window as WindowWithSpeech;
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setGaniLine(
        "Voice recognition is not supported in this browser. Please type your full name."
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => {
        setIsListening(true);
        setGaniLine("Listening... please say your full name clearly.");
      };
      rec.onend = () => setIsListening(false);
      rec.onerror = () => {
        setIsListening(false);
        setGaniLine("Could not catch that clearly. Please type your full name.");
      };
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || "";
        if (transcript.trim()) {
          setNameInput(transcript.trim());
          verifyIdentity(transcript.trim());
        }
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
      setGaniLine("Mic could not start. Please type your full name.");
    }
  };

  const handleManualLock = () => {
    clearGaniSecurityLock();
    greetedRef.current = false;
    setUnlocked(false);
    setPhase("LOCKED");
    setNameInput("");
    setAttempts(0);
    setCooldown(0);
  };

  // Prevent flashing unlocked dashboard before client hydration
  if (!hydrated) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#080A0D]">
        <div className="h-10 w-10 animate-pulse rounded-full bg-[#FF8C1A]/60 blur-sm" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full">
      {/* Real Admin Panel underneath — completely inert & blurred while locked */}
      <div
        aria-hidden={!unlocked}
        className={`transition-all duration-700 ${
          unlocked
            ? "filter-none opacity-100"
            : "pointer-events-none select-none blur-xl brightness-50"
        }`}
      >
        {children}
      </div>

      {/* Subtle Floating Lock Console Button (visible once unlocked) */}
      {unlocked && (
        <button
          type="button"
          onClick={handleManualLock}
          title="Lock Console behind GANI"
          className="fixed bottom-4 left-4 z-40 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-[#0C0F14]/90 px-3 py-1.5 text-[11px] font-semibold text-white/80 shadow-lg backdrop-blur-md transition hover:border-white/35 hover:text-white"
        >
          <Lock className="h-3 w-3" />
          Lock
        </button>
      )}

      {/* Full-Screen GANI Executive Security Gate */}
      <AnimatePresence>
        {!unlocked && (
          <motion.div
            key="gani-security-gate"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              scale: 1.06,
              filter: "blur(12px)",
              transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] },
            }}
            className="fixed inset-0 z-[9999] flex flex-col items-center justify-between overflow-hidden bg-[#080A0D]/90 px-4 py-6 text-[#F8F6FA] backdrop-blur-2xl sm:px-8"
          >
            {/* Subtle Ambient Grid */}
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(255,255,255,0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.25) 1px, transparent 1px)",
                backgroundSize: "44px 44px",
              }}
            />

            {/* Top Telemetry Bar */}
            <div className="relative z-10 flex w-full max-w-5xl items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] ${
                    phase === "GRANTED"
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-400"
                      : phase === "DENIED"
                      ? "border-rose-500/50 bg-rose-500/15 text-rose-400"
                      : "border-white/15 bg-white/5 text-white/80"
                  }`}
                >
                  {phase === "GRANTED" ? (
                    <>
                      <Unlock className="h-3 w-3" /> CLEARANCE: BOSS
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3" /> SYSTEM LOCKED
                    </>
                  )}
                </span>
                {adminEmail && (
                  <span className="hidden truncate text-[11px] font-medium text-white/45 sm:inline">
                    {adminEmail}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {istClock && (
                  <span className="hidden font-mono text-[11px] tracking-wider text-white/55 sm:inline">
                    {istClock} IST
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const next = !voiceEnabled;
                    setVoiceEnabled(next);
                    if (!next && typeof window !== "undefined") {
                      window.speechSynthesis?.cancel();
                      setIsSpeaking(false);
                    }
                  }}
                  title={voiceEnabled ? "Mute GANI Voice" : "Enable GANI Voice"}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/75 transition hover:border-white/30 hover:text-white"
                >
                  {voiceEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Center GANI Orb + Verification Card */}
            <motion.div
              key={shakeKey}
              initial={{ y: 12, opacity: 0 }}
              animate={
                phase === "DENIED"
                  ? { x: [0, -10, 10, -7, 7, 0], y: 0, opacity: 1 }
                  : { x: 0, y: 0, opacity: 1 }
              }
              transition={{ duration: phase === "DENIED" ? 0.42 : 0.45 }}
              className="relative z-10 flex w-full max-w-md flex-col items-center text-center"
            >
              {/* GANI 3D-Style Orange Orb (#FF8C1A strictly inside orb + waveform) */}
              <div className="relative mb-6 flex h-36 w-36 items-center justify-center">
                {/* Outer Pulse Ring */}
                <motion.div
                  animate={{
                    scale: phase === "GRANTED" ? [1, 1.45, 1.25] : [1, 1.14, 1],
                    opacity: phase === "GRANTED" ? [0.65, 0.25, 0.45] : [0.35, 0.12, 0.35],
                  }}
                  transition={{
                    duration: phase === "GRANTED" ? 1.1 : 2.8,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="absolute inset-0 rounded-full"
                  style={{
                    border: `1.5px solid ${
                      phase === "GRANTED"
                        ? "#10B981"
                        : phase === "DENIED"
                        ? "#F43F5E"
                        : "#FF8C1A"
                    }`,
                  }}
                />

                {/* Core Glowing Sphere */}
                <motion.div
                  animate={{
                    scale:
                      isSpeaking || isListening
                        ? [1, 1.07, 0.97, 1.05, 1]
                        : [1, 1.03, 1],
                  }}
                  transition={{
                    duration: isSpeaking || isListening ? 1.1 : 3.2,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="relative flex h-24 w-24 items-center justify-center rounded-full shadow-2xl"
                  style={{
                    background:
                      phase === "GRANTED"
                        ? "radial-gradient(circle at 32% 28%, #6EE7B7 0%, #10B981 48%, #064E3B 100%)"
                        : phase === "DENIED"
                        ? "radial-gradient(circle at 32% 28%, #FDA4AF 0%, #F43F5E 48%, #881337 100%)"
                        : "radial-gradient(circle at 32% 28%, #FFD29D 0%, #FF8C1A 48%, #6B2A00 100%)",
                    boxShadow:
                      phase === "GRANTED"
                        ? "0 0 42px rgba(16,185,129,0.55)"
                        : phase === "DENIED"
                        ? "0 0 42px rgba(244,63,94,0.5)"
                        : "0 0 42px rgba(255,140,26,0.48)",
                  }}
                >
                  {/* Waveform Bars Inside Orb */}
                  {phase === "GRANTED" ? (
                    <ShieldCheck className="h-9 w-9 text-white drop-shadow" />
                  ) : (
                    <div className="flex items-center gap-1">
                      {[14, 24, 32, 22, 16].map((h, i) => (
                        <motion.span
                          key={i}
                          animate={{
                            height:
                              isSpeaking || isListening || phase === "VERIFYING"
                                ? [h * 0.4, h, h * 0.55, h * 0.9, h * 0.4]
                                : [h * 0.35, h * 0.5, h * 0.35],
                          }}
                          transition={{
                            duration: isSpeaking || isListening ? 0.65 : 2.1,
                            repeat: Infinity,
                            delay: i * 0.08,
                            ease: "easeInOut",
                          }}
                          className="w-1.5 rounded-full bg-white/95"
                        />
                      ))}
                    </div>
                  )}
                </motion.div>
              </div>

              <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-white/50">
                GANI · Executive Security
              </p>

              <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {phase === "GRANTED"
                  ? "Access Granted, Boss"
                  : "Identity Verification"}
              </h1>

              <p className="mt-3 min-h-[44px] text-sm leading-relaxed text-white/75">
                {ganiLine}
              </p>

              {/* Verification Form */}
              {phase !== "GRANTED" ? (
                <form
                  onSubmit={handleSubmit}
                  className="mt-6 w-full space-y-3"
                >
                  <div className="relative flex items-center">
                    <input
                      ref={inputRef}
                      type="text"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      disabled={cooldown > 0 || phase === "VERIFYING"}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder={
                        cooldown > 0
                          ? `Locked · Retry in ${cooldown}s`
                          : "Enter your full name..."
                      }
                      className="w-full rounded-2xl border border-white/15 bg-white/[0.06] py-3.5 pl-4 pr-24 text-sm font-medium text-white placeholder-white/35 outline-none backdrop-blur-md transition focus:border-white/45 focus:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-50"
                    />

                    <div className="absolute right-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={cooldown > 0 || phase === "VERIFYING"}
                        onClick={handleToggleMic}
                        title={
                          isListening
                            ? "Stop listening"
                            : "Speak your full name"
                        }
                        className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          isListening
                            ? "border-rose-500/60 bg-rose-500/20 text-rose-300"
                            : "border-white/15 bg-white/10 text-white/80 hover:border-white/35 hover:text-white"
                        }`}
                      >
                        {isListening ? (
                          <MicOff className="h-4 w-4" />
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                      </button>

                      <button
                        type="submit"
                        disabled={
                          cooldown > 0 ||
                          phase === "VERIFYING" ||
                          !nameInput.trim()
                        }
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-white text-[#080A0D] transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-35"
                        title="Verify Identity"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {cooldown > 0 && (
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-[11px] font-semibold text-rose-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Security cooldown: {cooldown}s remaining
                    </div>
                  )}
                </form>
              ) : (
                <motion.div
                  initial={{ scale: 0.92, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/45 bg-emerald-500/15 px-5 py-2 text-xs font-bold uppercase tracking-wider text-emerald-300"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Unlocking LENKA STORES Operations...
                </motion.div>
              )}
            </motion.div>

            {/* Bottom Note */}
            <div className="relative z-10 text-center text-[11px] text-white/35">
              LENKA STORES · Protected Executive Console
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
