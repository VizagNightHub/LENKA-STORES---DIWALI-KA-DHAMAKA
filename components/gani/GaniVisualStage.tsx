"use client";

import { Play, Sparkles, X } from "lucide-react";
import React, { useState } from "react";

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
  cards: VisualCardItem[];
}

function imageUrlForPrompt(prompt: string, index: number): string {
  const clean = encodeURIComponent(prompt.trim() || "modern minimalist product");
  return `https://image.pollinations.ai/prompt/${clean}?width=640&height=480&nologo=true&seed=${
    101 + index * 37
  }`;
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

  if (!open) return null;

  const statusLabel =
    status === "speaking"
      ? "GANI live · Speaking"
      : status === "listening"
        ? "GANI live · Listening"
        : status === "thinking"
          ? "GANI live · Thinking"
          : "GANI live · Active";

  const isActive = status !== "idle";

  return (
    <>
      <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-4xl lg:left-[284px] lg:right-[360px] rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)]/98 shadow-[0_18px_50px_rgba(15,23,42,0.18)] backdrop-blur-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--admin-border)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#4285F4]" />
            <span className="text-xs font-bold tracking-tight text-[var(--admin-text)]">
              GANI Visual Stage
            </span>
            <span className="rounded-full border border-[#4285F4]/30 bg-[#4285F4]/10 px-2 py-0.5 text-[10px] font-semibold text-[#2563EB]">
              AI Visual Engine
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--admin-muted)] transition hover:bg-[var(--admin-surface-2)] hover:text-[var(--admin-text)]"
            aria-label="Hide Visual Stage"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body: Full-Body Presenter + Visual Cards */}
        <div className="grid gap-4 p-4 md:grid-cols-[200px_1fr]">
          {/* Full-Body GANI Presenter Slot */}
          <div className="flex flex-col items-center">
            <div
              className={`relative h-[240px] w-full overflow-hidden rounded-xl border bg-[#F8FAFC] transition-all duration-500 ${
                isActive
                  ? "border-[#4285F4] shadow-[0_0_24px_rgba(66,133,244,0.3)]"
                  : "border-[var(--admin-border)]"
              }`}
            >
              <img
                src="/images/gani-presenter.png"
                alt="GANI Executive Presenter"
                className={`h-full w-full object-cover object-top transition-transform duration-1000 ${
                  isActive ? "scale-[1.03]" : "scale-100 animate-pulse"
                }`}
                style={{
                  animationDuration: isActive ? "1.8s" : "5s",
                }}
              />
            </div>

            {/* Live Waveform */}
            <div className="mt-2.5 flex h-5 items-center justify-center gap-1">
              {[0.35, 0.7, 1, 0.6, 0.85, 0.45, 0.9, 0.55].map((h, i) => (
                <span
                  key={i}
                  className={`w-1 rounded-full bg-gradient-to-t from-[#4285F4] via-[#8B5CF6] to-[#06B6D4] transition-all ${
                    isActive ? "animate-bounce" : "opacity-50"
                  }`}
                  style={{
                    height: isActive ? `${Math.max(6, Math.round(h * 18))}px` : "5px",
                    animationDelay: `${i * 90}ms`,
                    animationDuration: "0.7s",
                  }}
                />
              ))}
            </div>

            <span className="mt-1 rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--admin-text)]">
              {statusLabel}
            </span>
          </div>

          {/* Right Slot: Caption + Generated Product Visual Cards */}
          <div className="flex flex-col justify-between gap-3">
            <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--admin-text)]">
              {caption.length > 220 ? `${caption.slice(0, 217)}...` : caption}
            </div>

            {cards.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-3">
                {cards.map((card, i) => {
                  const url = imageUrlForPrompt(card.prompt, i);
                  return (
                    <div
                      key={`${card.title}-${i}`}
                      className="group overflow-hidden rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] transition hover:border-[#4285F4]"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--admin-surface-2)]">
                        <img
                          src={url}
                          alt={card.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                        <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[9px] font-semibold text-white">
                          Motion ready
                        </span>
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
                          className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-1 text-[10px] font-semibold text-[var(--admin-text)] transition hover:border-[#4285F4] hover:text-[#2563EB]"
                        >
                          <Play className="h-3 w-3" />
                          <span>Motion Preview</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--admin-border-strong)] bg-[var(--admin-surface-2)]/50 px-4 py-6 text-center text-xs text-[var(--admin-muted)]">
                Ask GANI for seasonal product suggestions, campaign visuals, or ad ideas to generate live preview cards here.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Motion Reel Preview Modal (Instant Animated Product Reel) */}
      {motionCard && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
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
                className="h-full w-full object-cover animate-[pulse_6s_ease-in-out_infinite] scale-110 transition-transform duration-[4000ms]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#60A5FA]">
                  LENKA STORES · Motion Reel Preview
                </p>
                <p className="text-lg font-bold">{motionCard.title}</p>
                <p className="text-xs text-white/80">{motionCard.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setMotionCard(null)}
                className="absolute right-3 top-3 rounded-full bg-black/60 p-1.5 text-white hover:bg-black"
                aria-label="Close motion preview"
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
