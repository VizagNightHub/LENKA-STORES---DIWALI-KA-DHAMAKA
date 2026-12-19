"use client";

import { Play, RefreshCw, Sparkles, Video, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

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
  replyVersion: number;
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

export function GaniVisualStage({
  open,
  onClose,
  status,
  caption,
  replyVersion,
  cards,
  onVideoStateChange,
}: GaniVisualStageProps) {
  const [motionCard, setMotionCard] = useState<{
    title: string;
    subtitle: string;
    url: string;
  } | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [retries, setRetries] = useState<Record<number, number>>({});
  const [visibleCount, setVisibleCount] = useState(1);

  const [avatarVideoUrl, setAvatarVideoUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoNote, setVideoNote] = useState<string | null>(null);
  const lastRequestedVersionRef = useRef<number>(-1);

  // Stagger product image requests so free image APIs don't rate-limit
  useEffect(() => {
    if (!open || cards.length === 0) return;
    setVisibleCount(1);
    const t1 = window.setTimeout(() => setVisibleCount(2), 1400);
    const t2 = window.setTimeout(() => setVisibleCount(3), 2800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, cards]);

  const generateAvatarVideo = async (textToSpeak: string) => {
    if (!textToSpeak.trim()) return;
    setVideoLoading(true);
    setVideoNote(null);
    setAvatarVideoUrl(null);
    try {
      const res = await fetch("/api/gani/avatar-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textToSpeak }),
      });
      const data = (await res.json()) as {
        videoUrl?: string | null;
        fallback?: boolean;
        reason?: string;
      };
      if (data?.videoUrl) {
        setAvatarVideoUrl(data.videoUrl);
      } else {
        setVideoNote(
          data?.reason === "missing_key"
            ? "Add DID_API_KEY in Vercel"
            : `Fallback active (${data?.reason || "busy"})`
        );
      }
    } catch {
      setVideoNote("Fallback active (network)");
    } finally {
      setVideoLoading(false);
    }
  };

  // Automatically generate real D-ID lip-sync video on every new reply
  useEffect(() => {
    if (!open || replyVersion <= 0) return;
    if (lastRequestedVersionRef.current === replyVersion) return;
    lastRequestedVersionRef.current = replyVersion;
    generateAvatarVideo(caption);
  }, [open, replyVersion, caption]);

  useEffect(() => {
    if (onVideoStateChange) {
      onVideoStateChange(Boolean(avatarVideoUrl));
    }
  }, [avatarVideoUrl, onVideoStateChange]);

  if (!open) return null;

  const statusLabel = videoLoading
    ? "Rendering lip-sync..."
    : avatarVideoUrl
      ? "GANI live · Real Video"
      : status === "speaking"
        ? "GANI live · Speaking"
        : status === "listening"
          ? "GANI live · Listening"
          : status === "thinking"
            ? "GANI live · Thinking"
            : "GANI live · Active";

  const isActive = status !== "idle" || videoLoading || Boolean(avatarVideoUrl);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (avatarVideoUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    setTilt({ x: -ny * 7, y: nx * 10 });
  };

  return (
    <>
      <div className="fixed top-[70px] left-4 right-4 z-40 mx-auto max-w-4xl lg:left-[284px] lg:right-[360px] overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] shadow-[0_20px_50px_rgba(15,23,42,0.22)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--admin-border)] bg-[var(--admin-surface)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#4285F4]" />
            <span className="text-xs font-bold tracking-tight text-[var(--admin-text)]">
              GANI Visual Stage
            </span>
            <span className="rounded-full border border-[#4285F4]/30 bg-[#4285F4]/10 px-2 py-0.5 text-[10px] font-semibold text-[#2563EB]">
              D-ID Lip-Sync + AI Visuals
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

        {/* Body */}
        <div className="grid gap-4 bg-[var(--admin-surface)] p-4 md:grid-cols-[225px_1fr]">
          {/* Presenter Slot */}
          <div className="flex flex-col items-center">
            <div
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setTilt({ x: 0, y: 0 })}
              className={`relative h-[245px] w-full overflow-hidden rounded-xl border bg-[#F8FAFC] transition-all duration-300 ${
                isActive
                  ? "border-[#4285F4] shadow-[0_0_24px_rgba(66,133,244,0.32)]"
                  : "border-[var(--admin-border)]"
              }`}
              style={{ perspective: "900px" }}
            >
              {avatarVideoUrl ? (
                <video
                  key={avatarVideoUrl}
                  src={avatarVideoUrl}
                  autoPlay
                  controls
                  playsInline
                  className="h-full w-full object-cover object-top"
                  onEnded={() => setAvatarVideoUrl(null)}
                />
              ) : (
                <img
                  src="/images/gani-presenter.png"
                  alt="GANI Executive Presenter"
                  className="h-full w-full object-cover object-top transition-transform duration-300 ease-out"
                  style={{
                    transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${
                      isActive ? 1.04 : 1.01
                    })`,
                  }}
                />
              )}

              {videoLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white">
                  <Sparkles className="h-5 w-5 animate-pulse text-[#60A5FA]" />
                  <span className="mt-1.5 text-[10px] font-semibold">
                    Generating real lip-sync...
                  </span>
                </div>
              )}
            </div>

            {/* Waveform */}
            <div className="mt-2 flex h-4 items-center justify-center gap-1">
              {[0.35, 0.7, 1, 0.6, 0.85, 0.45, 0.9, 0.55].map((h, i) => (
                <span
                  key={i}
                  className={`w-1 rounded-full bg-gradient-to-t from-[#4285F4] via-[#8B5CF6] to-[#06B6D4] transition-all ${
                    isActive ? "animate-bounce" : "opacity-45"
                  }`}
                  style={{
                    height: isActive
                      ? `${Math.max(5, Math.round(h * 15))}px`
                      : "4px",
                    animationDelay: `${i * 90}ms`,
                    animationDuration: "0.7s",
                  }}
                />
              ))}
            </div>

            <span className="mt-1 rounded-full border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--admin-text)]">
              {statusLabel}
            </span>

            <button
              type="button"
              disabled={videoLoading}
              onClick={() => generateAvatarVideo(caption)}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#4285F4] via-[#8B5CF6] to-[#06B6D4] px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
            >
              <Video className="h-3.5 w-3.5" />
              <span>
                {videoLoading
                  ? "Creating Video..."
                  : avatarVideoUrl
                    ? "Replay Real Video"
                    : "Talk in Real Video"}
              </span>
            </button>

            {videoNote && (
              <p className="mt-1 text-center text-[10px] font-medium text-[var(--admin-muted)]">
                {videoNote}
              </p>
            )}
          </div>

          {/* Right Slot: Caption + Staggered Product Visual Cards */}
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
                      className="group overflow-hidden rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] transition hover:border-[#4285F4]"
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
                            Generating visual...
                          </div>
                        )}
                        <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[9px] font-semibold text-white">
                          Motion ready
                        </span>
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
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--admin-border-strong)] bg-[var(--admin-surface-2)] px-4 py-6 text-center text-xs text-[var(--admin-muted)]">
                Ask GANI for seasonal product suggestions, campaign visuals, or ad ideas to generate live preview cards here.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Motion Reel Preview Modal */}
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
                className="h-full w-full scale-110 object-cover animate-[pulse_6s_ease-in-out_infinite]"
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
