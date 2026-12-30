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
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { Check, Megaphone, Pencil, Share2, Trash2, Upload, X } from "lucide-react";
import { useEffect, useState } from "react";
import { adminDb, db } from "@/lib/firebase";

const DEFAULT_SOCIAL_LINKS = {
  instagramUrl: "https://www.instagram.com/the_lenka_8116",
  instagramHandle: "@the_lenka_8116",
  youtubeUrl: "https://www.youtube.com/channel/UC0sC5Fil2UV9W24JKoafzpg",
  facebookUrl: "https://www.facebook.com",
};

export type AdFormat =
  | "HERO_BANNER"
  | "BANNER"
  | "TICKER"
  | "COUNTDOWN"
  | "POPUP"
  | "VIDEO";

export interface LiveAd {
  id: string;
  format?: AdFormat;
  title: string;
  subtitle?: string;
  couponCode?: string | null;
  href?: string | null;
  image?: string | null;
  videoUrl?: string | null;
  endsAt?: string | null;
  active?: boolean;
}

const AD_FORMATS: { id: AdFormat; label: string }[] = [
  { id: "HERO_BANNER", label: "Main Banner (P2)" },
  { id: "BANNER", label: "Promo Slider" },
  { id: "TICKER", label: "Top Ticker" },
  { id: "COUNTDOWN", label: "Flash Countdown" },
  { id: "POPUP", label: "Welcome Popup" },
  { id: "VIDEO", label: "Video / Reel" },
];

function compressAdPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1000;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas error"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const AdsManager = () => {
  const [ads, setAds] = useState<LiveAd[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [format, setFormat] = useState<AdFormat>("HERO_BANNER");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [href, setHref] = useState("");
  const [image, setImage] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [saving, setSaving] = useState(false);

  const [instagramUrl, setInstagramUrl] = useState(DEFAULT_SOCIAL_LINKS.instagramUrl);
  const [instagramHandle, setInstagramHandle] = useState(DEFAULT_SOCIAL_LINKS.instagramHandle);
  const [youtubeUrl, setYoutubeUrl] = useState(DEFAULT_SOCIAL_LINKS.youtubeUrl);
  const [facebookUrl, setFacebookUrl] = useState(DEFAULT_SOCIAL_LINKS.facebookUrl);
  const [socialSaving, setSocialSaving] = useState(false);
  const [socialStatus, setSocialStatus] = useState<"idle" | "saved" | "error">("idle");

  useEffect(() => {
    const q = query(collection(db, "ads"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      setAds(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveAd, "id">),
        }))
      );
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsubSocial = onSnapshot(
      doc(adminDb, "stats", "social_links"),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Partial<typeof DEFAULT_SOCIAL_LINKS>;
        if (typeof data.instagramUrl === "string") setInstagramUrl(data.instagramUrl);
        if (typeof data.instagramHandle === "string") setInstagramHandle(data.instagramHandle);
        if (typeof data.youtubeUrl === "string") setYoutubeUrl(data.youtubeUrl);
        if (typeof data.facebookUrl === "string") setFacebookUrl(data.facebookUrl);
      },
      () => {
        // Ignore read error
      }
    );
    return () => unsubSocial();
  }, []);

  const handleSaveSocialLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSocialSaving(true);
    setSocialStatus("idle");
    const rawHandle = instagramHandle.trim();
    const formattedHandle = rawHandle
      ? rawHandle.startsWith("@")
        ? rawHandle
        : `@${rawHandle}`
      : DEFAULT_SOCIAL_LINKS.instagramHandle;

    try {
      await setDoc(
        doc(adminDb, "stats", "social_links"),
        {
          instagramUrl: instagramUrl.trim() || DEFAULT_SOCIAL_LINKS.instagramUrl,
          instagramHandle: formattedHandle,
          youtubeUrl: youtubeUrl.trim() || DEFAULT_SOCIAL_LINKS.youtubeUrl,
          facebookUrl: facebookUrl.trim() || DEFAULT_SOCIAL_LINKS.facebookUrl,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setInstagramHandle(formattedHandle);
      setSocialStatus("saved");
      setTimeout(() => setSocialStatus("idle"), 3000);
    } catch {
      setSocialStatus("error");
    } finally {
      setSocialSaving(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setFormat("HERO_BANNER");
    setTitle("");
    setSubtitle("");
    setCouponCode("");
    setHref("");
    setImage("");
    setVideoUrl("");
    setEndsAt("");
  };

  const startEdit = (ad: LiveAd) => {
    setEditingId(ad.id);
    setFormat(ad.format || "BANNER");
    setTitle(ad.title || "");
    setSubtitle(ad.subtitle || "");
    setCouponCode(ad.couponCode || "");
    setHref(ad.href || "");
    setImage(ad.image || "");
    setVideoUrl(ad.videoUrl || "");
    setEndsAt(ad.endsAt || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressAdPhoto(file);
    setImage(compressed);
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !image) return;
    setSaving(true);
    const payload = {
      format,
      title: title.trim(),
      subtitle: subtitle.trim(),
      couponCode: couponCode.trim().toUpperCase() || null,
      href: href.trim() || null,
      image: image || null,
      videoUrl: format === "VIDEO" ? videoUrl.trim() || "/hero.mp4.mp4" : null,
      endsAt: format === "COUNTDOWN" ? endsAt || null : null,
    };

    try {
      if (editingId) {
        await updateDoc(doc(db, "ads", editingId), payload);
      } else {
        await addDoc(collection(db, "ads"), {
          ...payload,
          active: true,
          createdAt: serverTimestamp(),
        });
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const toggleAdActive = async (ad: LiveAd) => {
    const currentlyActive = ad.active !== false;
    await updateDoc(doc(db, "ads", ad.id), { active: !currentlyActive });
  };

  const handleDeleteAd = async (id: string) => {
    await deleteDoc(doc(db, "ads", id));
  };

  return (
    <div className="mt-6 space-y-6">
      <form
        onSubmit={handleSaveSocialLinks}
        className="rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(17,17,17,0.04)] p-5"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#111111]">
              <Share2 className="h-4 w-4 text-[#111111]" />
              Social Media Links
            </h2>
            <p className="mt-0.5 text-xs text-[#52525B]">
              Updates the live storefront footer immediately (no refresh needed).
            </p>
          </div>
          {socialStatus === "saved" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#15803D]">
              <Check className="h-3.5 w-3.5" /> Synced Live
            </span>
          )}
          {socialStatus === "error" && (
            <span className="rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-1 text-xs font-semibold text-[#B91C1C]">
              Could not save. Please check admin session.
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#52525B]">
              Instagram URL
            </label>
            <input
              type="url"
              value={instagramUrl}
              onChange={(e) => setInstagramUrl(e.target.value)}
              placeholder="https://www.instagram.com/..."
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#52525B]">
              Instagram Handle
            </label>
            <input
              type="text"
              value={instagramHandle}
              onChange={(e) => setInstagramHandle(e.target.value)}
              placeholder="@the_lenka_8116"
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#52525B]">
              YouTube URL
            </label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/..."
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#52525B]">
              Facebook URL
            </label>
            <input
              type="url"
              value={facebookUrl}
              onChange={(e) => setFacebookUrl(e.target.value)}
              placeholder="https://www.facebook.com/..."
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2.5 text-xs text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={socialSaving}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-bold text-[#FFFFFF] transition hover:bg-[#27272A] disabled:opacity-50"
          >
            {socialSaving ? "Saving..." : "Save & Sync Live"}
          </button>
        </div>
      </form>

      <div className="grid gap-8 lg:grid-cols-12">
      <form
        onSubmit={handleSaveAd}
        className="space-y-4 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(17,17,17,0.04)] p-6 lg:col-span-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-[#111111]">
            <Megaphone className="h-5 w-5 text-[#111111]" />
            {editingId ? "Edit Website Ad" : "Create Website Ad"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#DC2626] hover:underline"
            >
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
          )}
        </div>

        <div>
          <p className="mb-1.5 text-xs text-[#52525B]">Select Ad Format</p>
          <div className="flex flex-wrap gap-1.5">
            {AD_FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormat(f.id)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  format === f.id
                    ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                    : "border-[#D4D4D8] bg-[#FFFFFF] text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#111111]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <input
          type="text"
          placeholder="Ad Headline (e.g. MEGA DIWALI SALE)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-3 text-sm text-[#111111] outline-none focus:border-[#111111]"
        />

        <input
          type="text"
          placeholder="Description / Offer Details"
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
          className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-3 text-sm text-[#111111] outline-none focus:border-[#111111]"
        />

        <input
          type="text"
          placeholder="Coupon Code to Copy (Optional, e.g. NEW2027)"
          value={couponCode}
          onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
          className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-3 font-mono text-sm uppercase text-[#111111] outline-none focus:border-[#111111]"
        />

        {format === "COUNTDOWN" && (
          <div>
            <label className="mb-1 block text-xs text-[#52525B]">
              Sale Ends At (Date &amp; Time)
            </label>
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              required
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>
        )}

        {format === "VIDEO" && (
          <input
            type="text"
            placeholder="Video URL (e.g. /hero.mp4.mp4 or direct .mp4 link)"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-3 text-sm text-[#111111] outline-none focus:border-[#111111]"
          />
        )}

        <select
          value={href}
          onChange={(e) => setHref(e.target.value)}
          className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-4 py-3 text-sm text-[#111111] outline-none focus:border-[#111111]"
        >
          <option value="" className="bg-[#FFFFFF] text-[#111111]">
            No Link (Display Banner Only — Optional)
          </option>
          <option value="/diwali-ka-dhamaka" className="bg-[#FFFFFF] text-[#111111]">
            Link to: Diwali Ka Dhamaka
          </option>
          <option value="/fashion-wear" className="bg-[#FFFFFF] text-[#111111]">
            Link to: Fashion Wear
          </option>
          <option value="/electronics" className="bg-[#FFFFFF] text-[#111111]">
            Link to: Electronics
          </option>
          <option value="/new-launch" className="bg-[#FFFFFF] text-[#111111]">
            Link to: New Launch
          </option>
        </select>

        {format !== "TICKER" && (
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D4D4D8] bg-[#F4F4F5] px-4 py-3 text-xs text-[#52525B] hover:border-[#111111]">
            <Upload className="h-4 w-4 text-[#111111]" />
            <span>{image ? "Banner Image Selected ✓" : "Upload Banner Image"}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
          </label>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full cursor-pointer rounded-xl bg-[#111111] py-3 text-sm font-bold text-[#FFFFFF] hover:bg-[#27272A] disabled:opacity-50"
        >
          {saving ? "Saving..." : editingId ? "Update Ad" : "Publish Ad"}
        </button>
      </form>

      <div className="space-y-3 lg:col-span-7">
        <h2 className="text-lg font-semibold text-[#111111]">
          All Website Ads ({ads.length})
        </h2>
        {ads.map((ad) => {
          const isActive = ad.active !== false;
          return (
            <div
              key={ad.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(17,17,17,0.04)] p-4"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {ad.image && (
                  <img
                    src={ad.image}
                    alt={ad.title || "Ad"}
                    className="h-12 w-16 shrink-0 rounded-lg object-cover"
                  />
                )}
                <div className="min-w-0">
                  <span className="inline-block rounded-full border border-[#D4D4D8] bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-bold uppercase text-[#111111]">
                    {ad.format || "BANNER"}
                  </span>
                  <p className="mt-1 truncate text-sm font-bold text-[#111111]">
                    {ad.title || "Image Banner"}
                  </p>
                  {ad.subtitle && (
                    <p className="truncate text-xs text-[#52525B]">{ad.subtitle}</p>
                  )}
                  <p className="text-xs text-[#71717A]">
                    {ad.href ? ad.href : "No link (Display only)"}
                    {ad.couponCode ? ` • Code: ${ad.couponCode}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleAdActive(ad)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold ${
                    isActive
                      ? "border border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
                      : "border border-[#E5E5E7] bg-[#F4F4F5] text-[#52525B]"
                  }`}
                >
                  {isActive ? "Active ✓" : "Inactive"}
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(ad)}
                  title="Edit Ad"
                  className="cursor-pointer rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] p-2 text-[#111111] hover:bg-[#F4F4F5]"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteAd(ad.id)}
                  className="cursor-pointer rounded-lg border border-red-500/20 bg-red-500/10 p-2 text-[#DC2626] hover:bg-red-500/20"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
};

export default AdsManager;
