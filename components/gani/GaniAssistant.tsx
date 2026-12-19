"use client";

import { Download, Play, RefreshCw, Sparkles, X } from "lucide-react";
import React, { useEffect, useState } from "react";

export interface VisualCardItem {
  title: string;
  subtitle: string;
  prompt: string;
}

interface GaniVisualStageProps {
  open: boolean;
  onClose: () => void;
  status: "idle" | "listening" | "thinking" | "speaking";
  caption: string;
  replyVersion?: number;
  cards: VisualCardItem[];
  onVideoStateChange?: (playing: boolean) => void;
}

function buildImageSrc(
  card: VisualCardItem,
  index: number,
  retry: number
): string {
  const params = new URLSearchParams({
    prompt: card.prompt.trim() || card.title,
    title: card.title,
    seed: String(200 + index * 53 + retry * 19),
  });
  return `/api/gani/image?${params.toString()}`;
}

function exportCaptionAsPng(caption: string, cards: VisualCardItem[]) {
  const width = 1080;
  const lines: string[] = [];
  const rawParagraphs = caption.split(/\n+/).filter(Boolean);
  for (const para of rawParagraphs) {
    const words = para.split(" ");
    let current = "";
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (test.length > 62) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }

  const cardBlockH = cards.length > 0 ? 180 : 0;
  const height = Math.max(640, 290 + lines.length * 36 + cardBlockH);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Clean Slate Executive Background
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(0, 0, width, height);

  // Top Brand Accent Bar
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, "#4285F4");
  grad.addColorStop(0.5, "#8B5CF6");
  grad.addColorStop(1, "#06B6D4");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 10);

  // Header
  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 36px Arial, sans-serif";
  ctx.fillText("LENKA STORES · GANI BRIEF", 64, 82);

  ctx.fillStyle = "#64748B";
  ctx.font = "20px Arial, sans-serif";
  ctx.fillText(
    `Generated on ${new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })}`,
    64,
    118
  );

  // Main Card
  const cardTop = 152;
  const cardH = height - 230;
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, cardTop, width - 112, cardH, 20);
  ctx.fill();
  ctx.stroke();

  // Text lines
  ctx.fillStyle = "#1E293B";
  ctx.font = "24px Arial, sans-serif";
  let y = cardTop + 60;
  for (const line of lines) {
    ctx.fillText(line, 92, y);
    y += 36;
  }

  // Highlighted Product Suggestions
  if (cards.length > 0) {
    y += 28;
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 20px Arial, sans-serif";
    ctx.fillText("FEATURED HIGHLIGHTS", 92, y);
    y += 24;

    const colW = (width - 184 - 32) / 3;
    cards.slice(0, 3).forEach((c, idx) => {
      const bx = 92 + idx * (colW + 16);
      ctx.fillStyle = "#F1F5F9";
      ctx.beginPath();
      ctx.roundRect(bx, y, colW, 100, 14);
      ctx.fill();

      ctx.fillStyle = "#0F172A";
      ctx.font = "bold 18px Arial, sans-serif";
      ctx.fillText(c.title.slice(0, 22), bx + 16, y + 40);

      ctx.fillStyle = "#64748B";
      ctx.font = "15px Arial, sans-serif";
      ctx.fillText(c.subtitle.slice(0, 28), bx + 16, y + 70);
    });
  }

  // Footer
  ctx.fillStyle = "#64748B";
  ctx.font = "18px Arial, sans-serif";
  ctx.fillText("LENKA VENTURES · Private Ops Intelligence", 64, height - 34);

  const link = document.createElement("a");
  link.download = `lenka-gani-brief-${Date.now()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function GaniVisualStage({
  open,
  onClose,
  status,
  caption,
  cards,
}: GaniVisualStageProps) {
  const [motionCard, setMotionCard] = useState<{
    title: string;
    subtitle: string;
    url: string;
  } | null>(null);
  const [retries, setRetries] = useState<Record<number, number>>({});
  const [visibleCount, setVisibleCount] = useState(1);

  // Stagger image requests gently so free image API stays fast & clean
  useEffect(() => {
    if (!open || cards.length === 0) return;
    setVisibleCount(1);
    const t1 = window.setTimeout(() => setVisibleCount(2), 700);
    const t2 = window.setTimeout(() => setVisibleCount(3), 1400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, cards]);

  if (!open) return null;

  const isSpeaking = status === "speaking";
  const isThinking = status === "thinking";
  const isListening = status === "listening";
  const isActive = status !== "idle";

  const statusText = isSpeaking
    ? "JARVIS CORE · SPEAKING"
    : isListening
      ? "JARVIS CORE · LISTENING"
      : isThinking
        ? "JARVIS CORE · ANALYZING"
        : "JARVIS CORE · STANDBY";

  const ringColor = isListening
    ? "border-emerald-400"
    : isThinking
      ? "border-violet-400"
      : "border-cyan-400";

  const coreGlow = isSpeaking
    ? "shadow-[0_0_45px_rgba(34,211,238,0.65)]"
    : isListening
      ? "shadow-[0_0_40px_rgba(52,211,153,0.6)]"
      : isThinking
        ? "shadow-[0_0_40px_rgba(139,92,246,0.6)]"
        : "shadow-[0_0_24px_rgba(56,189,248,0.3)]";

  return (
    <>
      <div className="fixed top-[70px] left-4 right-4 z-40 mx-auto max-w-4xl lg:left-[284px] lg:right-[360px] overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] shadow-[0_20px_50px_rgba(15,23,42,0.2)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#06B6D4]" />
            <span className="text-xs font-bold tracking-tight text-[var(--admin-text)]">
              GANI Command Screen
            </span>
            <span className="rounded-full border border-[#06B6D4]/30 bg-[#06B6D4]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0891B2]">
              J.A.R.V.I.S. Live Wave
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => exportCaptionAsPng(caption, cards)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--admin-text)] transition hover:border-[#06B6D4]"
              title="Download this reply/list as a clean branded PNG image"
            >
              <Download className="h-3 w-3" />
              <span>Save as Image</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-[var(--admin-muted)] transition hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
              aria-label="Hide Command Screen"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid gap-4 bg-[var(--admin-surface)] p-4 md:grid-cols-[215px_1fr]">
          {/* J.A.R.V.I.S. Holographic Voice Core */}
          <div className="flex flex-col items-center justify-center rounded-xl bg-[#070B14] px-3 py-5 border border-[#1E293B]">
            <div className="relative flex h-36 w-36 items-center justify-center">
              {/* Outer Rotating Arc */}
              <div
                className={`absolute inset-0 rounded-full border-2 border-dashed ${ringColor} opacity-60 animate-spin`}
                style={{
                  animationDuration: isThinking ? "3s" : isSpeaking ? "5s" : "14s",
                }}
              />
              {/* Counter Rotating Ring */}
              <div
                className={`absolute inset-3 rounded-full border border-cyan-400/50 animate-spin`}
                style={{
                  animationDirection: "reverse",
                  animationDuration: isSpeaking ? "3.5s" : "10s",
                }}
              />
              {/* Middle Pulse Halo */}
              <div
                className={`absolute inset-6 rounded-full border border-blue-400/40 ${
                  isActive ? "animate-ping" : ""
                }`}
                style={{ animationDuration: "1.8s" }}
              />
              {/* Inner Core */}
              <div
                className={`relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-tr from-[#0EA5E9] via-[#6366F1] to-[#22D3EE] transition-transform duration-300 ${coreGlow} ${
                  isSpeaking ? "scale-110" : isActive ? "scale-105" : "scale-100"
                }`}
              >
                {/* Voice-Synced Equalizer Inside Core */}
                <div className="flex h-8 items-center gap-[3px]">
                  {[0.4, 0.85, 1, 0.7, 0.95, 0.55, 0.8].map((h, i) => (
                    <span
                      key={i}
                      className={`w-[3px] rounded-full bg-white transition-all ${
                        isActive ? "animate-bounce" : "opacity-70"
                      }`}
                      style={{
                        height: isSpeaking
                          ? `${Math.max(8, Math.round(h * 28))}px`
                          : isListening || isThinking
                            ? `${Math.max(6, Math.round(h * 18))}px`
                            : "6px",
                        animationDelay: `${i * 80}ms`,
                        animationDuration: isSpeaking ? "0.45s" : "0.85s",
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <p className="mt-4 text-center text-[10px] font-bold tracking-[0.18em] text-cyan-300">
              {statusText}
            </p>
            <p className="mt-1 text-center text-[10px] text-slate-400">
              LENKA STORES · AI CORE
            </p>
          </div>

          {/* Right Slot: Live Caption + Fast Visual Cards */}
          <div className="flex flex-col justify-between gap-3">
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--admin-text)]">
              {caption.length > 260 ? `${caption.slice(0, 257)}...` : caption}
            </div>

            {cards.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-3">
                {cards.map((card, i) => {
                  const retryNum = retries[i] || 0;
                  const readyToLoad = i < visibleCount;
                  const url = buildImageSrc(card, i, retryNum);

                  return (
                    <div
                      key={`${card.title}-${i}`}
                      className="group overflow-hidden rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] transition hover:border-[#06B6D4]"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--admin-surface-2)]">
                        {readyToLoad ? (
                          <img
                            src={url}
                            alt={card.title}
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] font-medium text-[var(--admin-muted)] animate-pulse">
                            Loading visual...
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setRetries((prev) => ({
                              ...prev,
                              [i]: (prev[i] || 0) + 1,
                            }))
                          }
                          title="Regenerate image"
                          className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white opacity-85 transition hover:bg-black hover:opacity-100"
                        >
                          <RefreshCw className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="p-2.5">
                        <p className="truncate text-xs font-bold text-[var(--admin-text)]">
                          {card.title}
                        </p>
                        <p className="truncate text-[10.5px] text-[var(--admin-muted)]">
                          {card.subtitle}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setMotionCard({
                              title: card.title,
                              subtitle: card.subtitle,
                              url,
                            })
                          }
                          className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-1 text-[10px] font-semibold text-[var(--admin-text)] transition hover:border-[#06B6D4] hover:text-[#0891B2]"
                        >
                          <Play className="h-3 w-3" />
                          <span>Preview</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--admin-border-strong)] bg-[var(--admin-surface-2)] px-4 py-6 text-center text-xs text-[var(--admin-muted)]">
                Ask GANI for any product ideas, stock list, or campaign brief — visuals appear here and you can export any reply as a branded PNG image.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Motion Preview Modal */}
      {motionCard && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setMotionCard(null)}
        >
          <div
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-white/20 bg-[#0B0D11] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden">
              <img
                src={motionCard.url}
                alt={motionCard.title}
                className="h-full w-full scale-105 object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-400">
                  LENKA STORES · Visual Preview
                </p>
                <p className="text-lg font-bold">{motionCard.title}</p>
                <p className="text-xs text-white/80">{motionCard.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setMotionCard(null)}
                className="absolute right-3 top-3 rounded-full bg-black/60 p-1.5 text-white hover:bg-black"
                aria-label="Close preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
