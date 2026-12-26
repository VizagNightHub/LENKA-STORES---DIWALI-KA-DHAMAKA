"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Lock, Mic, MicOff, Send, Volume2, VolumeX } from "lucide-react";
import {
  GaniVoiceSphere,
  type VoiceState,
} from "@/components/gani/GaniVoiceSphere";

const VERIFIED_STORAGE_KEY = "lenka_gani_verified_v6";
const AUTH_CHANGE_EVENT = "lenka-gani-auth-change";
const FULL_NAME_MATCH = "lenka vardhan sai";
const MAX_ATTEMPTS = 3;
const COOLDOWN_SECONDS = 30;

export function clearGaniSecurityLock() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(VERIFIED_STORAGE_KEY);
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  } catch {
    // ignore
  }
}

function isSessionUnlocked(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const val = window.sessionStorage.getItem(VERIFIED_STORAGE_KEY);
    return val === "1" || val === "true";
  } catch {
    return false;
  }
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function normalizeName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface GaniSecurityGateProps {
  adminEmail?: string;
  children: React.ReactNode;
}

export function GaniSecurityGate({
  adminEmail,
  children,
}: GaniSecurityGateProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [checked, setChecked] = useState(false);
  const [input, setInput] = useState("");
  const [voiceState, setVoiceState] = useState<VoiceState>("standby");
  const [statusLine, setStatusLine] = useState(
    `${getGreeting()}. Executive security check active. Please state or type your full name to unlock LENKA STORES operations.`
  );
  const [muted, setMuted] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const [unlocking, setUnlocking] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [audioReady, setAudioReady] = useState(false);

  const audioLevelRef = useRef<number>(0);
  const frequencyDataRef = useRef<Uint8Array | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioRafRef = useRef<number>(0);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const fallbackWaveRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const mutedRef = useRef(false);
  const greetedRef = useRef(false);
  const preloadedGreetingUrlRef = useRef<string | null>(null);
  const greetingTextRef = useRef(
    `${getGreeting()}. Executive security check active. Please tell me your full name to unlock LENKA STORES.`
  );

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    const sync = () => {
      setUnlocked(isSessionUnlocked());
      setChecked(true);
    };
    sync();
    window.addEventListener(AUTH_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const stopWave = useCallback(() => {
    if (audioRafRef.current) {
      window.cancelAnimationFrame(audioRafRef.current);
      audioRafRef.current = 0;
    }
    if (fallbackWaveRef.current !== null) {
      window.clearInterval(fallbackWaveRef.current);
      fallbackWaveRef.current = null;
    }
    audioLevelRef.current = 0;
    frequencyDataRef.current = null;
  }, []);

  const stopSpeech = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    stopWave();
  }, [stopWave]);

  const stopMic = useCallback(() => {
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
    setIsMicOn(false);
  }, []);

  const startFallbackWave = useCallback(() => {
    if (fallbackWaveRef.current !== null) {
      window.clearInterval(fallbackWaveRef.current);
    }
    let phase = 0;
    fallbackWaveRef.current = window.setInterval(() => {
      phase += 0.28;
      const env =
        0.42 + 0.32 * Math.sin(phase) + 0.2 * Math.sin(phase * 2.3);
      audioLevelRef.current = Math.max(0.18, Math.min(env, 0.96));
    }, 45);
  }, []);

  const ensureAudioCtx = useCallback(() => {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playBlobUrl = useCallback(
    async (
      url: string,
      revokeAfter: boolean,
      onDone?: () => void
    ): Promise<"played" | "blocked" | "error"> => {
      stopSpeech();
      const audio = new Audio(url);
      audio.preload = "auto";
      (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      activeAudioRef.current = audio;

      const finish = () => {
        if (revokeAfter) URL.revokeObjectURL(url);
        if (activeAudioRef.current === audio) activeAudioRef.current = null;
        stopWave();
        setVoiceState("standby");
        onDone?.();
      };
      audio.onended = finish;
      audio.onerror = () => {
        finish();
      };

      let hooked = false;
      const ctx = ensureAudioCtx();
      if (ctx) {
        try {
          const src = ctx.createMediaElementSource(audio);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.8;
          src.connect(analyser);
          analyser.connect(ctx.destination);
          const data = new Uint8Array(analyser.frequencyBinCount);
          let smooth = 0;
          const tick = () => {
            analyser.getByteFrequencyData(data);
            let sum = 0;
            const count = Math.min(data.length, 64);
            for (let i = 0; i < count; i++) sum += data[i];
            const avg = sum / Math.max(count * 255, 1);
            smooth += (Math.min(avg * 2.4, 1) - smooth) * 0.28;
            audioLevelRef.current = Math.max(smooth, 0.08);
            frequencyDataRef.current = data;
            audioRafRef.current = window.requestAnimationFrame(tick);
          };
          audioRafRef.current = window.requestAnimationFrame(tick);
          hooked = true;
        } catch {
          hooked = false;
        }
      }

      if (!hooked) startFallbackWave();
      setVoiceState("speaking");

      try {
        await audio.play();
        setNeedsTapToPlay(false);
        return "played";
      } catch (err: any) {
        stopWave();
        setVoiceState("standby");
        if (activeAudioRef.current === audio) activeAudioRef.current = null;
        if (err?.name === "NotAllowedError") {
          setNeedsTapToPlay(true);
          return "blocked";
        }
        if (revokeAfter) URL.revokeObjectURL(url);
        return "error";
      }
    },
    [ensureAudioCtx, startFallbackWave, stopSpeech, stopWave]
  );

  const speakHd = useCallback(
    async (text: string, onDone?: () => void) => {
      if (mutedRef.current || !text.trim()) {
        onDone?.();
        return;
      }

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 12000);

      try {
        const res = await fetch("/api/gani/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal: controller.signal,
        });
        window.clearTimeout(timeout);

        if (res.ok && res.headers.get("content-type")?.includes("audio")) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const result = await playBlobUrl(url, true, onDone);
          if (result === "played") return;
        }
      } catch {
        window.clearTimeout(timeout);
      }

      stopWave();
      setVoiceState("standby");
      onDone?.();
    },
    [playBlobUrl, stopWave]
  );

  // Pre-fetch greeting audio immediately on mount so tap playback has 0ms delay
  useEffect(() => {
    if (!checked || unlocked || greetedRef.current) return;
    greetedRef.current = true;
    let cancelled = false;

    const preloadAndTryPlay = async () => {
      try {
        const res = await fetch("/api/gani/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: greetingTextRef.current }),
        });
        if (!res.ok || !res.headers.get("content-type")?.includes("audio")) {
          return;
        }
        const blob = await res.blob();
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        preloadedGreetingUrlRef.current = url;
        setAudioReady(true);

        if (!mutedRef.current) {
          const result = await playBlobUrl(url, false);
          if (result === "blocked") {
            setNeedsTapToPlay(true);
          }
        }
      } catch {
        // ignore preload failure gracefully
      }
    };

    preloadAndTryPlay();

    return () => {
      cancelled = true;
    };
  }, [checked, playBlobUrl, unlocked]);

  useEffect(() => {
    return () => {
      stopMic();
      stopSpeech();
      if (preloadedGreetingUrlRef.current) {
        URL.revokeObjectURL(preloadedGreetingUrlRef.current);
        preloadedGreetingUrlRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopMic, stopSpeech]);

  const handleActivateVoice = useCallback(async () => {
    ensureAudioCtx();
    setMuted(false);
    mutedRef.current = false;
    setNeedsTapToPlay(false);

    if (preloadedGreetingUrlRef.current) {
      await playBlobUrl(preloadedGreetingUrlRef.current, false);
    } else {
      await speakHd(greetingTextRef.current);
    }
  }, [ensureAudioCtx, playBlobUrl, speakHd]);

  const verifyName = useCallback(
    async (raw: string) => {
      if (cooldown > 0 || unlocking) return;
      ensureAudioCtx();
      const clean = normalizeName(raw);
      if (!clean) return;
      stopMic();
      setInput("");
      setNeedsTapToPlay(false);

      if (clean === FULL_NAME_MATCH) {
        setUnlocking(true);
        const welcome = `Welcome back, Boss Lenka Vardhan Sai. ${getGreeting()}. Now you have full access Boss.`;
        setStatusLine(welcome);

        const grantAccess = () => {
          try {
            window.sessionStorage.setItem(VERIFIED_STORAGE_KEY, "1");
            window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
          } catch {
            // ignore
          }
          setUnlocked(true);
          setUnlocking(false);
          setAttempts(0);
        };

        await speakHd(welcome, grantAccess);
        return;
      }

      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      setVoiceState("error");
      if (nextAttempts >= MAX_ATTEMPTS) {
        setCooldown(COOLDOWN_SECONDS);
        setAttempts(0);
        const msg = `Access denied. Too many failed attempts. Please wait ${COOLDOWN_SECONDS} seconds.`;
        setStatusLine(msg);
        speakHd(msg);
      } else {
        const left = MAX_ATTEMPTS - nextAttempts;
        const msg = `Access denied. Exact full name required. ${left} attempt${left === 1 ? "" : "s"} remaining.`;
        setStatusLine(msg);
        speakHd(msg);
      }
    },
    [attempts, cooldown, ensureAudioCtx, speakHd, stopMic, unlocking]
  );

  const toggleMic = useCallback(() => {
    if (cooldown > 0 || unlocking) return;
    ensureAudioCtx();
    setNeedsTapToPlay(false);
    if (isMicOn) {
      stopMic();
      setVoiceState("standby");
      return;
    }
    const SpeechRec =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceState("error");
      setStatusLine(
        "Voice input not supported in this browser. Type your full name below."
      );
      return;
    }
    stopSpeech();
    try {
      const rec = new SpeechRec();
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.continuous = false;

      rec.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        if (transcript.trim()) {
          setInput(transcript);
          verifyName(transcript);
        }
      };
      rec.onerror = () => {
        setIsMicOn(false);
        setVoiceState("error");
        setStatusLine(
          "Microphone blocked or error. Please type your full name below."
        );
      };
      rec.onend = () => {
        setIsMicOn(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setIsMicOn(true);
      setVoiceState("listening");
    } catch {
      setIsMicOn(false);
      setVoiceState("error");
      setStatusLine("Could not start microphone. Type your full name below.");
    }
  }, [cooldown, ensureAudioCtx, isMicOn, stopMic, stopSpeech, unlocking, verifyName]);

  if (!checked) return null;

  if (unlocked) {
    return (
      <>
        {children}
        <button
          type="button"
          onClick={() => {
            clearGaniSecurityLock();
            greetedRef.current = false;
            setNeedsTapToPlay(false);
            setStatusLine(
              `${getGreeting()}. Session locked. Please state or type your full name to unlock LENKA STORES operations.`
            );
          }}
          title="Lock Executive Console"
          className="fixed bottom-5 left-5 z-40 inline-flex items-center gap-1.5 rounded-full border border-[#FF8C1A]/40 bg-[#050507]/90 px-3 py-2 text-[11px] font-semibold tracking-wider text-[#FF8C1A] shadow-lg backdrop-blur hover:bg-[#FF8C1A]/15 transition"
        >
          <Lock className="h-3.5 w-3.5" />
          Lock
        </button>
      </>
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#050507] text-slate-100">
      <div
        className="pointer-events-none select-none opacity-15 blur-xl"
        aria-hidden="true"
      >
        {children}
      </div>

      <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#050507]/95 px-4 py-6 sm:py-8">
        <div className="w-full max-w-xl flex items-center justify-between">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#FF8C1A]/30 bg-[#FF8C1A]/10 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF8C1A]">
            <Lock className="h-3 w-3" />
            {unlocking ? "Access Granted" : "System Locked"}
          </span>

          <button
            type="button"
            onClick={() => {
              if (!muted) {
                stopSpeech();
                setMuted(true);
              } else {
                handleActivateVoice();
              }
            }}
            aria-label={muted ? "Unmute voice" : "Mute voice"}
            className="rounded-full border border-white/15 bg-white/5 p-2 text-slate-200 hover:border-[#FF8C1A]/50 hover:text-[#FF8C1A] transition"
          >
            {muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
        </div>

        <div className="w-full max-w-lg flex flex-col items-center text-center">
          {/* REAL JARVIS ORANGE WAVEFORM SPHERE (ZERO TOY UI, ZERO GREEN) */}
          <button
            type="button"
            onClick={handleActivateVoice}
            aria-label="Activate GANI voice"
            className="w-full max-w-[340px] cursor-pointer focus:outline-none"
          >
            <GaniVoiceSphere
              state={voiceState}
              audioLevelRef={audioLevelRef}
              frequencyDataRef={frequencyDataRef}
            />
          </button>

          {needsTapToPlay && (
            <button
              type="button"
              onClick={handleActivateVoice}
              className="mt-1 inline-flex items-center gap-2 rounded-full border border-[#FF8C1A]/60 bg-[#FF8C1A]/15 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FF8C1A] hover:bg-[#FF8C1A]/25 transition"
            >
              <Volume2 className="h-3.5 w-3.5" />
              {audioReady ? "Tap to Activate GANI Voice" : "Preparing Voice..."}
            </button>
          )}

          <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#FF8C1A]/90">
            GANI · Executive Security
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {unlocking ? "Full Access Unlocked" : "Identity Verification"}
          </h1>
          <p className="mt-3 max-w-md text-xs sm:text-sm leading-relaxed text-slate-300">
            {statusLine}
          </p>
          {adminEmail && (
            <p className="mt-2 text-[11px] text-slate-500">
              Session: {adminEmail}
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyName(input);
            }}
            className="mt-6 w-full flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] p-2 backdrop-blur focus-within:border-[#FF8C1A]/60"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={cooldown > 0 || unlocking}
              placeholder={
                cooldown > 0
                  ? `Locked for ${cooldown}s...`
                  : "Enter your full name..."
              }
              autoFocus
              className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              onClick={toggleMic}
              disabled={cooldown > 0 || unlocking}
              aria-label="Speak your full name"
              className={`shrink-0 rounded-xl p-2.5 border transition ${
                isMicOn
                  ? "border-[#FF8C1A] bg-[#FF8C1A]/20 text-[#FF8C1A]"
                  : "border-white/15 bg-white/5 text-slate-200 hover:border-[#FF8C1A]/50"
              } disabled:opacity-40`}
            >
              {isMicOn ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
            <button
              type="submit"
              disabled={cooldown > 0 || unlocking || !input.trim()}
              aria-label="Verify name"
              className="shrink-0 rounded-xl bg-[#FF8C1A] p-2.5 text-[#050507] hover:bg-[#ff9f3a] disabled:opacity-40 transition"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>

        <p className="text-[11px] tracking-wide text-slate-500">
          LENKA STORES · Protected Executive Console
        </p>
      </div>
    </div>
  );
}
