"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import {
  ArrowLeft,
  CheckCircle2,
  Star,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { db } from "@/lib/firebase";

export interface ProductReview {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  photos?: string[];
  videoUrl?: string | null;
  variantLabel?: string | null;
  verified?: boolean;
  createdAt?: { seconds?: number; toMillis?: () => number } | number | null;
}

interface ProductReviewsModalProps {
  productId: string;
  productName: string;
  isAdmin?: boolean;
  initialMode?: "browse" | "write";
  onClose: () => void;
}

type ReviewTab = "all" | "photos" | "top" | "latest";

function compressReviewPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 540;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas error"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.65));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getReviewTimestampMs(createdAt: ProductReview["createdAt"]): number {
  if (!createdAt) return 0;
  if (typeof createdAt === "number") return createdAt;
  if (typeof createdAt.toMillis === "function") return createdAt.toMillis();
  if (typeof createdAt.seconds === "number") return createdAt.seconds * 1000;
  return 0;
}

function formatRelativeDate(createdAt: ProductReview["createdAt"]): string {
  const ms = getReviewTimestampMs(createdAt);
  if (!ms) return "Recently";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return "1 day ago";
  if (diffDays < 30) return `${diffDays} days ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths === 1) return "1 month ago";
  if (diffMonths < 12) return `${diffMonths} months ago`;
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function isSafeExternalUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const ProductReviewsModal = ({
  productId,
  productName,
  isAdmin = false,
  initialMode = "browse",
  onClose,
}: ProductReviewsModalProps) => {
  const [mode, setMode] = useState<"browse" | "write">(initialMode);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [activeTab, setActiveTab] = useState<ReviewTab>("all");
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  const [authorName, setAuthorName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [variantLabel, setVariantLabel] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, "products", productId, "reviews"),
      orderBy("createdAt", "desc")
    );
    const unsub = onSnapshot(q, (snap) => {
      setReviews(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductReview, "id">),
        }))
      );
    });
    return () => unsub();
  }, [productId]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const compressed = await Promise.all(files.map(compressReviewPhoto));
      setPhotos((prev) => [...prev, ...compressed].slice(0, 6));
    } catch {
      setSubmitError("Could not process photo. Please try a smaller image.");
    }
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorName.trim() || !comment.trim()) return;
    const cleanVideo = videoUrl.trim();
    if (cleanVideo && !isSafeExternalUrl(cleanVideo)) {
      setSubmitError("Please enter a valid https:// video link.");
      return;
    }

    setSaving(true);
    setSubmitError(null);
    try {
      await addDoc(collection(db, "products", productId, "reviews"), {
        authorName: authorName.trim(),
        rating,
        comment: comment.trim(),
        variantLabel: variantLabel.trim() || null,
        photos,
        videoUrl: cleanVideo || null,
        createdAt: serverTimestamp(),
      });
      setAuthorName("");
      setRating(5);
      setComment("");
      setVariantLabel("");
      setPhotos([]);
      setVideoUrl("");
      setMode("browse");
    } catch {
      setSubmitError("Failed to post review. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    await deleteDoc(doc(db, "products", productId, "reviews", reviewId));
  };

  const stats = useMemo(() => {
    const total = reviews.length;
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;
    const allPhotos: string[] = [];

    for (const r of reviews) {
      const st = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
      counts[st] += 1;
      sum += st;
      if (Array.isArray(r.photos)) {
        for (const p of r.photos) {
          if (p) allPhotos.push(p);
        }
      }
    }

    const avg = total > 0 ? (sum / total).toFixed(1) : null;
    return { total, counts, avg, allPhotos };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    let list = [...reviews];

    if (starFilter !== null) {
      list = list.filter((r) => Math.round(r.rating || 5) === starFilter);
    }

    if (activeTab === "photos") {
      list = list.filter((r) => Array.isArray(r.photos) && r.photos.length > 0);
    } else if (activeTab === "top") {
      list.sort((a, b) => (b.rating || 5) - (a.rating || 5));
    } else if (activeTab === "latest") {
      list.sort(
        (a, b) =>
          getReviewTimestampMs(b.createdAt) - getReviewTimestampMs(a.createdAt)
      );
    }

    return list;
  }, [activeTab, reviews, starFilter]);

  const tabs: Array<{ key: ReviewTab; label: string }> = [
    { key: "all", label: "All" },
    { key: "photos", label: "Photos" },
    { key: "top", label: "Top Rated" },
    { key: "latest", label: "Latest" },
  ];

  const previewPhotos = stats.allPhotos.slice(0, 4);
  const extraPhotoCount = Math.max(0, stats.allPhotos.length - 4);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          mode === "write" ? "max-w-lg" : "max-w-2xl"
        } max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-3xl border border-[#472847] bg-[#241624] p-5 sm:p-7 text-[#F8F6FA] shadow-2xl`}
      >
        {/* FOCUSED WRITE-REVIEW MODE (Zero duplicate bars/list!) */}
        {mode === "write" ? (
          <div>
            <div className="flex items-start justify-between gap-3 border-b border-[#472847]/70 pb-4">
              <div className="min-w-0">
                <h2 className="text-xl font-medium tracking-tight text-[#F8F6FA]">
                  Write a Review
                </h2>
                <p className="mt-0.5 truncate text-xs text-[#C4B8CC]">
                  {productName}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close review form"
                className="shrink-0 cursor-pointer rounded-full border border-[#472847] p-2 text-[#C4B8CC] transition hover:border-[#F8F6FA]/40 hover:text-[#F8F6FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-medium uppercase tracking-wider text-[#C4B8CC]">
                    Your Rating
                  </label>
                  <span className="text-xs font-semibold text-[#F5B731]">
                    {rating} / 5
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="cursor-pointer p-0.5 transition hover:scale-110"
                    >
                      <Star
                        className={`h-7 w-7 transition ${
                          star <= rating
                            ? "fill-[#F5B731] text-[#F5B731]"
                            : "text-[#472847]"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Your Name *"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  required
                  className="w-full min-w-0 rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/50 outline-none focus:border-[#C4B8CC]/60"
                />
                <input
                  type="text"
                  placeholder="Variant Purchased (Optional)"
                  value={variantLabel}
                  onChange={(e) => setVariantLabel(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/50 outline-none focus:border-[#C4B8CC]/60"
                />
              </div>

              <textarea
                rows={4}
                placeholder="Share your honest experience with this product... *"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                required
                className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/50 outline-none focus:border-[#C4B8CC]/60"
              />

              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#472847] bg-[#101316] px-3 py-2.5 text-xs text-[#C4B8CC] transition hover:border-[#C4B8CC]/60 hover:text-[#F8F6FA]">
                  <Upload className="h-3.5 w-3.5 text-[#F5B731]" />
                  <span>Add Photos ({photos.length}/6)</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>

                <div className="relative">
                  <Video className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#C4B8CC]/70" />
                  <input
                    type="text"
                    placeholder="Video Link (Optional)"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    className="w-full rounded-xl border border-[#472847] bg-[#101316] py-2.5 pl-9 pr-3 text-xs text-[#F8F6FA] placeholder:text-[#C4B8CC]/50 outline-none focus:border-[#C4B8CC]/60"
                  />
                </div>
              </div>

              {photos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {photos.map((src, idx) => (
                    <div key={idx} className="relative">
                      <img
                        src={src}
                        alt="Review upload"
                        className="h-14 w-14 rounded-lg border border-[#472847] object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPhotos((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove photo"
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#101316] text-[#F8F6FA] hover:bg-red-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {submitError && (
                <p className="text-xs text-rose-400">{submitError}</p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
                {reviews.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMode("browse")}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#472847] bg-transparent px-4 py-2.5 text-xs font-medium text-[#C4B8CC] transition hover:text-[#F8F6FA]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Read Reviews ({reviews.length})
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 cursor-pointer rounded-xl bg-[#3B1254] py-2.5 text-sm font-medium text-[#F8F6FA] transition hover:bg-[#4d1a6d] disabled:opacity-50"
                >
                  {saving ? "Posting Review..." : "Post Review"}
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* BROWSE ALL REVIEWS MODE */
          <div>
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-medium tracking-tight text-[#F8F6FA]">
                  All Reviews ({stats.total})
                </h2>
                <p className="mt-0.5 truncate text-xs text-[#C4B8CC]">
                  {productName}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMode("write")}
                  className="cursor-pointer rounded-lg border border-[#472847] bg-transparent px-3.5 py-2 text-xs font-medium text-[#F8F6FA] transition hover:border-[#C4B8CC]/60 hover:bg-[#3B1254]/40"
                >
                  Write a Review
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close reviews"
                  className="cursor-pointer rounded-full border border-[#472847] p-2 text-[#C4B8CC] transition hover:border-[#F8F6FA]/40 hover:text-[#F8F6FA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Rating Summary */}
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
              <div className="flex flex-col items-start">
                <div className="text-5xl font-light leading-none tracking-tight text-[#F8F6FA]">
                  {stats.avg ?? "—"}
                </div>
                <div className="mt-2.5 flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((st) => {
                    const filled =
                      stats.avg !== null && st <= Math.round(Number(stats.avg));
                    return (
                      <Star
                        key={st}
                        className={`h-4 w-4 ${
                          filled
                            ? "fill-[#F5B731] text-[#F5B731]"
                            : "text-[#472847]"
                        }`}
                      />
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-[#C4B8CC]">
                  {stats.total === 0
                    ? "No reviews yet"
                    : `Based on ${stats.total} ${stats.total === 1 ? "review" : "reviews"}`}
                </p>
              </div>

              <div className="space-y-2">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = stats.counts[star] || 0;
                  const pct =
                    stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                  const isSelected = starFilter === star;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() =>
                        setStarFilter((prev) => (prev === star ? null : star))
                      }
                      className={`group flex w-full cursor-pointer items-center gap-3 text-xs transition ${
                        isSelected ? "opacity-100" : "opacity-85 hover:opacity-100"
                      }`}
                    >
                      <span className="flex w-7 shrink-0 items-center justify-end gap-0.5 text-[#C4B8CC] group-hover:text-[#F8F6FA]">
                        {star}
                        <Star className="h-3 w-3 fill-[#C4B8CC] text-[#C4B8CC]" />
                      </span>
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#472847]/70">
                        <div
                          className="h-full rounded-full bg-[#F5B731] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-9 shrink-0 text-right tabular-nums text-[#C4B8CC]">
                        {pct}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Minimal Underline Filter Tabs */}
            <div className="mt-7 flex items-center gap-6 overflow-x-auto border-b border-[#472847]/70">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`shrink-0 cursor-pointer pb-3 text-xs sm:text-sm font-medium transition border-b-2 -mb-px ${
                      isActive
                        ? "border-[#F8F6FA] text-[#F8F6FA]"
                        : "border-transparent text-[#C4B8CC] hover:text-[#F8F6FA]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
              {starFilter !== null && (
                <button
                  type="button"
                  onClick={() => setStarFilter(null)}
                  className="ml-auto shrink-0 cursor-pointer pb-3 text-xs text-[#F5B731] hover:underline"
                >
                  Clear {starFilter}★
                </button>
              )}
            </div>

            {/* Customer Photos Strip */}
            {previewPhotos.length > 0 && (
              <div className="mt-5 grid grid-cols-4 gap-2.5">
                {previewPhotos.map((src, idx) => {
                  const showOverlay = idx === 3 && extraPhotoCount > 0;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (showOverlay) setActiveTab("photos");
                        else setLightboxPhoto(src);
                      }}
                      className="relative aspect-square w-full cursor-pointer overflow-hidden rounded-xl border border-[#472847]/70 bg-[#101316]"
                    >
                      <img
                        src={src}
                        alt="Customer review photo"
                        className="h-full w-full object-cover transition hover:scale-105"
                      />
                      {showOverlay && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm font-medium text-[#F8F6FA]">
                          +{extraPhotoCount}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Classic Hairline Review List */}
            <div className="mt-5 divide-y divide-[#472847]/60">
              {filteredReviews.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#C4B8CC]">
                  No matching reviews yet. Be the first to share your experience.
                </div>
              ) : (
                filteredReviews.map((r) => (
                  <article key={r.id} className="py-5 first:pt-2 last:pb-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                        <span className="text-sm font-semibold text-[#F8F6FA]">
                          {r.authorName || "Verified Customer"}
                        </span>
                        {r.verified !== false && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#10B981]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verified
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="text-[11px] text-[#C4B8CC]/80">
                          {formatRelativeDate(r.createdAt)}
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteReview(r.id)}
                            aria-label="Delete review"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] text-rose-400 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((st) => (
                          <Star
                            key={st}
                            className={`h-3.5 w-3.5 ${
                              st <= (r.rating || 5)
                                ? "fill-[#F5B731] text-[#F5B731]"
                                : "text-[#472847]"
                            }`}
                          />
                        ))}
                      </div>
                      {r.variantLabel && (
                        <span className="text-xs text-[#C4B8CC]/80">
                          {r.variantLabel}
                        </span>
                      )}
                    </div>

                    <p className="mt-2.5 break-words text-sm leading-relaxed text-[#F8F6FA]/90">
                      {r.comment}
                    </p>

                    {Array.isArray(r.photos) && r.photos.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {r.photos.map((src, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setLightboxPhoto(src)}
                            className="h-16 w-16 cursor-pointer overflow-hidden rounded-lg border border-[#472847] bg-[#101316]"
                          >
                            <img
                              src={src}
                              alt="Customer photo"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {r.videoUrl && isSafeExternalUrl(r.videoUrl) && (
                      <a
                        href={r.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#F5B731] hover:underline"
                      >
                        <Video className="h-3.5 w-3.5" />
                        Watch Video
                      </a>
                    )}
                  </article>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Photo Lightbox */}
      {lightboxPhoto && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setLightboxPhoto(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Close photo"
            className="absolute right-4 top-4 cursor-pointer rounded-full border border-white/20 bg-black/60 p-2 text-white hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxPhoto}
            alt="Full customer review photo"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-2xl border border-[#472847] object-contain"
          />
        </div>
      )}
    </div>
  );
};

export default ProductReviewsModal;
