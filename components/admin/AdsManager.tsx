"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Calendar,
  Check,
  Copy,
  EyeOff,
  Globe,
  Link2,
  Loader2,
  Megaphone,
  Package,
  Pause,
  Pencil,
  Play,
  Search,
  Share2,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AdLivePreview } from "@/components/admin/AdLivePreview";
import { CATEGORIES } from "@/data/categories";
import {
  AD_FORMATS,
  AdFormat,
  AdScheduleStatus,
  AdTargetMode,
  AdTargetType,
  calcCtr,
  formatShortSchedule,
  getAdFormatMeta,
  getAdScheduleStatus,
  invalidateAdsCache,
  LiveAd,
  QUICK_TEMPLATES,
  sortAdsByPriority,
  toDatetimeLocalValue,
  uploadAdImage,
  uploadAdVideo,
} from "@/lib/ads";
import { adminDb } from "@/lib/firebase";

const DEFAULT_SOCIAL_LINKS = {
  instagramUrl: "https://www.instagram.com/the_lenka_8116",
  instagramHandle: "@the_lenka_8116",
  youtubeUrl: "https://www.youtube.com/channel/UC0sC5Fil2UV9W24JKoafzpg",
  facebookUrl: "https://www.facebook.com",
};

interface AdminProductOption {
  id: string;
  name: string;
  price: number;
  mrp: number;
  image?: string;
  category: string;
  fulfillmentType: "NORMAL" | "DROPSHIP";
  active: boolean;
}

interface AdminCategoryOption {
  slug: string;
  title: string;
  group: "NORMAL" | "DROPSHIP";
  active: boolean;
}

type FilterTab =
  | "ALL"
  | "LIVE"
  | "SCHEDULED"
  | "PAUSED"
  | "EXPIRED"
  | "DROPSHIP"
  | "NORMAL";

const STATUS_BADGE_MAP: Record<
  AdScheduleStatus,
  { label: string; className: string }
> = {
  live: {
    label: "Live",
    className: "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]",
  },
  scheduled: {
    label: "Scheduled",
    className: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
  },
  paused: {
    label: "Paused",
    className: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
  },
  expired: {
    label: "Expired",
    className: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
  },
};

export const AdsManager = () => {
  // Social links sync state (preserved intact)
  const [instagramUrl, setInstagramUrl] = useState(
    DEFAULT_SOCIAL_LINKS.instagramUrl
  );
  const [instagramHandle, setInstagramHandle] = useState(
    DEFAULT_SOCIAL_LINKS.instagramHandle
  );
  const [youtubeUrl, setYoutubeUrl] = useState(DEFAULT_SOCIAL_LINKS.youtubeUrl);
  const [facebookUrl, setFacebookUrl] = useState(
    DEFAULT_SOCIAL_LINKS.facebookUrl
  );
  const [socialSaving, setSocialSaving] = useState(false);
  const [socialStatus, setSocialStatus] = useState<"idle" | "saved" | "error">(
    "idle"
  );

  // Live data from adminDb
  const [ads, setAds] = useState<LiveAd[]>([]);
  const [products, setProducts] = useState<AdminProductOption[]>([]);
  const [normalCatsRaw, setNormalCatsRaw] = useState<
    Record<string, { slug?: string; title?: string; name?: string; active?: boolean }>
  >({});
  const [dropshipCatsRaw, setDropshipCatsRaw] = useState<
    Record<string, { slug?: string; title?: string; name?: string; active?: boolean }>
  >({});
  const [nowMs, setNowMs] = useState<number>(0);

  // Builder form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [format, setFormat] = useState<AdFormat>("HERO_BANNER");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [badge, setBadge] = useState("");
  const [ctaLabel, setCtaLabel] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [targetType, setTargetType] = useState<AdTargetType>("STORE_PAGE");
  const [targetProductId, setTargetProductId] = useState<string>("");
  const [targetCategorySlug, setTargetCategorySlug] = useState<string>("");
  const [href, setHref] = useState("/shop");
  const [targetMode, setTargetMode] = useState<AdTargetMode>("ALL");
  const [image, setImage] = useState("");
  const [mobileImage, setMobileImage] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [priority, setPriority] = useState<number>(10);

  // Smart target search
  const [productQuery, setProductQuery] = useState("");
  const [categoryQuery, setCategoryQuery] = useState("");

  // UX feedback
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingMobileImage, setUploadingMobileImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "err" } | null>(
    null
  );
  const [filterTab, setFilterTab] = useState<FilterTab>("ALL");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const showToast = (msg: string, kind: "ok" | "err" = "ok") => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // All reads strictly via adminDb
  useEffect(() => {
    const unsubAds = onSnapshot(
      query(collection(adminDb, "ads")),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveAd, "id">),
        }));
        setAds(sortAdsByPriority(list));
      },
      () => {
        showToast("Could not load ads from Firestore.", "err");
      }
    );

    const unsubProducts = onSnapshot(
      collection(adminDb, "products"),
      (snap) => {
        const list: AdminProductOption[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const imgs = Array.isArray(data.images)
            ? (data.images as string[])
            : [];
          const imageUrl =
            imgs[0] || (typeof data.image === "string" ? data.image : undefined);
          return {
            id: d.id,
            name: String(data.name || data.title || "Untitled Product"),
            price: Number(data.salePrice ?? data.price ?? 0),
            mrp: Number(data.comparePrice ?? data.mrp ?? 0),
            image: imageUrl,
            category: String(data.category || ""),
            fulfillmentType:
              String(data.fulfillmentType || "NORMAL").toUpperCase() ===
              "DROPSHIP"
                ? "DROPSHIP"
                : "NORMAL",
            active: data.active !== false && data.hidden !== true,
          };
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        setProducts(list);
      },
      () => {
        // Ignore read error
      }
    );

    const unsubNormalCats = onSnapshot(
      doc(adminDb, "stats", "categories"),
      (snap) => {
        if (!snap.exists()) return;
        setNormalCatsRaw((snap.data()?.items || {}) as typeof normalCatsRaw);
      },
      () => {}
    );

    const unsubDropshipCats = onSnapshot(
      doc(adminDb, "stats", "dropship_categories"),
      (snap) => {
        if (!snap.exists()) return;
        setDropshipCatsRaw((snap.data()?.items || {}) as typeof dropshipCatsRaw);
      },
      () => {}
    );

    const unsubSocial = onSnapshot(
      doc(adminDb, "stats", "social_links"),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Partial<typeof DEFAULT_SOCIAL_LINKS>;
        if (typeof data.instagramUrl === "string")
          setInstagramUrl(data.instagramUrl);
        if (typeof data.instagramHandle === "string")
          setInstagramHandle(data.instagramHandle);
        if (typeof data.youtubeUrl === "string") setYoutubeUrl(data.youtubeUrl);
        if (typeof data.facebookUrl === "string")
          setFacebookUrl(data.facebookUrl);
      },
      () => {}
    );

    return () => {
      unsubAds();
      unsubProducts();
      unsubNormalCats();
      unsubDropshipCats();
      unsubSocial();
    };
  }, []);

  // Build live dynamic categories list (zero hardcoded dead links)
  const categoryOptions = useMemo<AdminCategoryOption[]>(() => {
    const map = new Map<string, AdminCategoryOption>();

    for (const c of CATEGORIES) {
      const slug = c.href.replace(/^\//, "");
      const override = normalCatsRaw[slug];
      if (override && override.active === false) {
        map.set(slug, {
          slug,
          title: override.title || override.name || c.title,
          group: "NORMAL",
          active: false,
        });
      } else {
        map.set(slug, {
          slug,
          title: override?.title || override?.name || c.title,
          group: "NORMAL",
          active: true,
        });
      }
    }

    Object.entries(normalCatsRaw).forEach(([key, row]) => {
      const slug = String(row.slug || key).replace(/^\//, "");
      if (!slug) return;
      map.set(slug, {
        slug,
        title: row.title || row.name || map.get(slug)?.title || slug,
        group: "NORMAL",
        active: row.active !== false,
      });
    });

    Object.entries(dropshipCatsRaw).forEach(([key, row]) => {
      const slug = String(row.slug || key).replace(/^\//, "");
      if (!slug) return;
      map.set(`ds:${slug}`, {
        slug,
        title: row.title || row.name || slug,
        group: "DROPSHIP",
        active: row.active !== false,
      });
    });

    // Include any categories present on live products that aren't in config yet
    products.forEach((p) => {
      const slug = p.category.trim();
      if (!slug) return;
      const key = p.fulfillmentType === "DROPSHIP" ? `ds:${slug}` : slug;
      if (!map.has(key) && !map.has(slug)) {
        map.set(key, {
          slug,
          title: slug
            .replace(/-/g, " ")
            .replace(/\b\w/g, (ch) => ch.toUpperCase()),
          group: p.fulfillmentType,
          active: p.active,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) =>
      a.title.localeCompare(b.title)
    );
  }, [normalCatsRaw, dropshipCatsRaw, products]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const list = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.id.toLowerCase().includes(q)
        )
      : products;
    return list.slice(0, 24);
  }, [products, productQuery]);

  const filteredCategories = useMemo(() => {
    const q = categoryQuery.trim().toLowerCase();
    return q
      ? categoryOptions.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.slug.toLowerCase().includes(q)
        )
      : categoryOptions;
  }, [categoryOptions, categoryQuery]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === targetProductId) || null,
    [products, targetProductId]
  );

  const effectivePreviewHref = useMemo(() => {
    if (targetType === "NONE") return null;
    if (targetType === "PRODUCT") {
      return targetProductId ? `/product/${targetProductId}` : null;
    }
    if (targetType === "CATEGORY") {
      return targetCategorySlug
        ? `/shop?cat=${encodeURIComponent(targetCategorySlug)}`
        : null;
    }
    return href.trim() || null;
  }, [targetType, targetProductId, targetCategorySlug, href]);

  const formatMeta = getAdFormatMeta(format);

  // Social Media Links handler (preserved intact)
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
    setBadge("");
    setCtaLabel("");
    setCouponCode("");
    setTargetType("STORE_PAGE");
    setTargetProductId("");
    setTargetCategorySlug("");
    setHref("/shop");
    setTargetMode("ALL");
    setImage("");
    setMobileImage("");
    setVideoUrl("");
    setStartsAt("");
    setExpiresAt("");
    setEndsAt("");
    setPriority(10);
  };

  const applyTemplate = (templateId: string) => {
    const tpl = QUICK_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setEditingId(null);
    setFormat(tpl.format);
    setBadge(tpl.badge);
    setTitle(tpl.title);
    setSubtitle(tpl.subtitle);
    setCtaLabel(tpl.ctaLabel);
    setCouponCode(tpl.couponCode);
    setPriority(tpl.priority);
    if (!targetType || targetType === "NONE") {
      setTargetType("STORE_PAGE");
      setHref("/shop");
    }
    if (tpl.hoursFromNow) {
      const endIso = new Date(
        Date.now() + tpl.hoursFromNow * 3_600_000
      ).toISOString();
      setEndsAt(toDatetimeLocalValue(endIso));
      setExpiresAt(toDatetimeLocalValue(endIso));
    } else {
      setEndsAt("");
    }
    showToast(`Template "${tpl.label}" loaded — customize & publish!`);
  };

  const startEdit = (ad: LiveAd) => {
    setEditingId(ad.id);
    setFormat(ad.format || "BANNER");
    setTitle(ad.title || "");
    setSubtitle(ad.subtitle || "");
    setBadge(ad.badge || "");
    setCtaLabel(ad.ctaLabel || "");
    setCouponCode(ad.couponCode || "");
    setTargetMode((ad.targetMode || "ALL") as AdTargetMode);
    setImage(ad.image || "");
    setMobileImage(ad.mobileImage || "");
    setVideoUrl(ad.videoUrl || "");
    setStartsAt(toDatetimeLocalValue(ad.startsAt));
    setExpiresAt(toDatetimeLocalValue(ad.expiresAt));
    setEndsAt(toDatetimeLocalValue(ad.endsAt));
    setPriority(Number.isFinite(Number(ad.priority)) ? Number(ad.priority) : 0);

    // Determine target picker tab cleanly
    if (ad.targetType) {
      setTargetType(ad.targetType);
      setTargetProductId(ad.targetProductId || "");
      setTargetCategorySlug(ad.targetCategorySlug || "");
      setHref(ad.href || "");
    } else if (!ad.href) {
      setTargetType("NONE");
      setTargetProductId("");
      setTargetCategorySlug("");
      setHref("");
    } else if (ad.href.startsWith("/product/")) {
      setTargetType("PRODUCT");
      setTargetProductId(ad.href.replace("/product/", "").split("?")[0]);
      setTargetCategorySlug("");
      setHref(ad.href);
    } else if (ad.href.startsWith("/shop?cat=")) {
      const slug = decodeURIComponent(ad.href.split("cat=")[1]?.split("&")[0] || "");
      setTargetType("CATEGORY");
      setTargetCategorySlug(slug);
      setTargetProductId("");
      setHref(ad.href);
    } else {
      setTargetType("CUSTOM_URL");
      setTargetProductId("");
      setTargetCategorySlug("");
      setHref(ad.href);
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleImageFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    slot: "desktop" | "mobile"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (slot === "desktop") setUploadingImage(true);
    else setUploadingMobileImage(true);

    try {
      const res = await uploadAdImage(file);
      if (slot === "desktop") setImage(res.url);
      else setMobileImage(res.url);
      showToast(
        res.via === "cloudinary"
          ? `${slot === "mobile" ? "Mobile banner" : "Banner"} uploaded to Cloudinary!`
          : `${slot === "mobile" ? "Mobile banner" : "Banner"} compressed & attached inline.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Image upload failed.",
        "err"
      );
    } finally {
      if (slot === "desktop") setUploadingImage(false);
      else setUploadingMobileImage(false);
    }
  };

  const handleVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingVideo(true);
    try {
      const url = await uploadAdVideo(file);
      setVideoUrl(url);
      showToast("Video uploaded to Cloudinary!");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Video upload failed.",
        "err"
      );
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !image.trim() && !targetProductId) {
      showToast("Add a headline, image, or pick a spotlight product.", "err");
      return;
    }
    if (format === "COUNTDOWN" && !endsAt) {
      showToast("Please pick a Flash Sale end date & time.", "err");
      return;
    }
    setSaving(true);

    const resolvedHref =
      targetType === "NONE"
        ? null
        : targetType === "PRODUCT"
        ? targetProductId
          ? `/product/${targetProductId}`
          : null
        : targetType === "CATEGORY"
        ? targetCategorySlug
          ? `/shop?cat=${encodeURIComponent(targetCategorySlug)}`
          : null
        : href.trim() || null;

    const payload = {
      format,
      title:
        title.trim() ||
        (format === "SPOTLIGHT" && selectedProduct ? selectedProduct.name : ""),
      subtitle: subtitle.trim(),
      badge: badge.trim() || null,
      ctaLabel: ctaLabel.trim() || null,
      couponCode: couponCode.trim().toUpperCase() || null,
      targetType,
      targetProductId: targetType === "PRODUCT" ? targetProductId || null : null,
      targetCategorySlug:
        targetType === "CATEGORY" ? targetCategorySlug || null : null,
      href: resolvedHref,
      targetMode,
      image: image.trim() || null,
      mobileImage: mobileImage.trim() || null,
      videoUrl:
        format === "VIDEO" ? videoUrl.trim() || "/hero.mp4.mp4" : null,
      startsAt: startsAt || null,
      expiresAt: expiresAt || null,
      endsAt: format === "COUNTDOWN" ? endsAt || null : null,
      priority: Number.isFinite(Number(priority)) ? Number(priority) : 0,
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingId) {
        await updateDoc(doc(adminDb, "ads", editingId), payload);
        showToast("Campaign updated live!");
      } else {
        await addDoc(collection(adminDb, "ads"), {
          ...payload,
          active: true,
          views: 0,
          clicks: 0,
          createdAt: serverTimestamp(),
        });
        showToast("Campaign published!");
      }
      invalidateAdsCache();
      resetForm();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save campaign.",
        "err"
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleAdActive = async (ad: LiveAd) => {
    const currentlyActive = ad.active !== false;
    try {
      await updateDoc(doc(adminDb, "ads", ad.id), {
        active: !currentlyActive,
        updatedAt: serverTimestamp(),
      });
      invalidateAdsCache();
      showToast(!currentlyActive ? "Campaign set Live." : "Campaign paused.");
    } catch {
      showToast("Failed to update status.", "err");
    }
  };

  const duplicateAd = async (ad: LiveAd) => {
    try {
      const { id: _id, createdAt: _c, updatedAt: _u, views: _v, clicks: _k, ...rest } = ad;
      await addDoc(collection(adminDb, "ads"), {
        ...rest,
        title: `${ad.title || "Campaign"} (Copy)`,
        active: false,
        views: 0,
        clicks: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      invalidateAdsCache();
      showToast("Duplicated as Paused — edit and go live when ready.");
    } catch {
      showToast("Could not duplicate campaign.", "err");
    }
  };

  const nudgePriority = async (ad: LiveAd, delta: number) => {
    const current = Number.isFinite(Number(ad.priority)) ? Number(ad.priority) : 0;
    const next = Math.max(0, current + delta);
    try {
      await updateDoc(doc(adminDb, "ads", ad.id), {
        priority: next,
        updatedAt: serverTimestamp(),
      });
      invalidateAdsCache();
    } catch {
      showToast("Could not update priority.", "err");
    }
  };

  const handleDeleteAd = async (id: string) => {
    try {
      await deleteDoc(doc(adminDb, "ads", id));
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      invalidateAdsCache();
      showToast("Campaign deleted.");
    } catch {
      showToast("Could not delete campaign.", "err");
    }
  };

  // Compute statuses & analytics totals
  const adsWithStatus = useMemo(
    () =>
      ads.map((ad) => {
        const status: AdScheduleStatus =
          nowMs === 0
            ? ad.active === false
              ? "paused"
              : "live"
            : getAdScheduleStatus(ad, nowMs);
        return { ad, status };
      }),
    [ads, nowMs]
  );

  const counts = useMemo(() => {
    const c = {
      ALL: adsWithStatus.length,
      LIVE: 0,
      SCHEDULED: 0,
      PAUSED: 0,
      EXPIRED: 0,
      DROPSHIP: 0,
      NORMAL: 0,
      totalViews: 0,
      totalClicks: 0,
    };
    adsWithStatus.forEach(({ ad, status }) => {
      if (status === "live") c.LIVE++;
      if (status === "scheduled") c.SCHEDULED++;
      if (status === "paused") c.PAUSED++;
      if (status === "expired") c.EXPIRED++;
      const m = String(ad.targetMode || "ALL").toUpperCase();
      if (m === "DROPSHIP") c.DROPSHIP++;
      if (m === "NORMAL") c.NORMAL++;
      c.totalViews += Number(ad.views || 0);
      c.totalClicks += Number(ad.clicks || 0);
    });
    return c;
  }, [adsWithStatus]);

  const filteredAds = useMemo(() => {
    return adsWithStatus.filter(({ ad, status }) => {
      if (filterTab === "ALL") return true;
      if (filterTab === "LIVE") return status === "live";
      if (filterTab === "SCHEDULED") return status === "scheduled";
      if (filterTab === "PAUSED") return status === "paused";
      if (filterTab === "EXPIRED") return status === "expired";
      if (filterTab === "DROPSHIP")
        return String(ad.targetMode || "ALL").toUpperCase() === "DROPSHIP";
      if (filterTab === "NORMAL")
        return String(ad.targetMode || "ALL").toUpperCase() === "NORMAL";
      return true;
    });
  }, [adsWithStatus, filterTab]);

  return (
    <div className="mt-4 space-y-6 text-[#111111]">
      {/* Toast notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-lg ${
            toast.kind === "ok"
              ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
              : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
          }`}
        >
          {toast.kind === "ok" ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <X className="h-3.5 w-3.5" />
          )}
          {toast.msg}
        </div>
      )}

      {/* Preserved Social Media Links Sync Card */}
      <form
        onSubmit={handleSaveSocialLinks}
        className="rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)]"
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
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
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
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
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
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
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
              className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={socialSaving}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#111111] px-5 py-2 text-xs font-bold text-[#FFFFFF] transition hover:bg-[#27272A] disabled:opacity-50"
          >
            {socialSaving ? "Saving..." : "Save & Sync Live"}
          </button>
        </div>
      </form>

      {/* Lightweight Analytics Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
          <p className="text-[11px] font-medium text-[#52525B]">
            Total Campaigns
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#111111]">
            {counts.ALL}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#15803D]">
            {counts.LIVE} live now
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
          <p className="text-[11px] font-medium text-[#52525B]">Total Views</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#111111]">
            {counts.totalViews.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-[11px] text-[#71717A]">
            Unique session views
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
          <p className="text-[11px] font-medium text-[#52525B]">Total Clicks</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#111111]">
            {counts.totalClicks.toLocaleString("en-IN")}
          </p>
          <p className="mt-0.5 text-[11px] text-[#71717A]">
            CTA &amp; card clicks
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
          <p className="text-[11px] font-medium text-[#52525B]">Average CTR</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#111111]">
            {calcCtr(counts.totalViews, counts.totalClicks)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#71717A]">
            Clicks ÷ Views
          </p>
        </div>
      </div>

      {/* 1-Click Quick Templates */}
      <div className="rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(17,17,17,0.04)]">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#111111]">
            <Sparkles className="h-3.5 w-3.5" />
            1-Click Quick Templates
          </p>
          <span className="text-[11px] text-[#71717A]">
            Pre-fills format, headline, badge, coupon &amp; CTA
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {QUICK_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl.id)}
              className="cursor-pointer rounded-xl border border-[#E5E5E7] bg-[#F7F7F8] p-3 text-left transition hover:border-[#111111] hover:bg-[#FFFFFF]"
            >
              <p className="text-xs font-bold text-[#111111]">{tpl.label}</p>
              <p className="mt-0.5 text-[10px] font-medium text-[#52525B]">
                {getAdFormatMeta(tpl.format).shortLabel} • {tpl.couponCode}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Builder + Live Preview Side-by-Side */}
      <div className="grid items-start gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleSaveAd}
          className="space-y-5 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(17,17,17,0.04)] sm:p-6 xl:col-span-7"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#111111]">
                <Megaphone className="h-5 w-5 text-[#111111]" />
                {editingId ? "Edit Campaign" : "Create Campaign"}
              </h2>
              <p className="text-xs text-[#52525B]">
                Changes sync instantly to the live storefront via Firestore.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#B91C1C]"
              >
                <X className="h-3.5 w-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          {/* 1. 10 Ad Format Selector */}
          <div>
            <p className="mb-2 text-xs font-bold text-[#111111]">
              1. Ad Format (10 Formats)
            </p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
              {AD_FORMATS.map((f) => {
                const active = format === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setFormat(f.id);
                      if (f.id === "SPOTLIGHT") {
                        setTargetType("PRODUCT");
                      }
                    }}
                    title={f.description}
                    className={`cursor-pointer rounded-xl border px-2.5 py-2 text-left transition ${
                      active
                        ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                        : "border-[#E5E5E7] bg-[#F7F7F8] text-[#111111] hover:border-[#111111]/40"
                    }`}
                  >
                    <p className="truncate text-[11px] font-bold">
                      {f.shortLabel}
                    </p>
                    <p
                      className={`truncate text-[9px] ${
                        active ? "text-[#FFFFFF]/75" : "text-[#71717A]"
                      }`}
                    >
                      {f.placement}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Copy & Offer Details */}
          <div className="space-y-3 border-t border-[#E5E5E7] pt-4">
            <p className="text-xs font-bold text-[#111111]">
              2. Headline, Offer &amp; Coupon
            </p>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-[#52525B]">
                  Headline
                </label>
                <input
                  type="text"
                  placeholder="e.g. New Year Mega Launch — Flat 20% Off"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3.5 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#52525B]">
                  Badge Tag
                </label>
                <input
                  type="text"
                  placeholder="e.g. HOT DEAL"
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3.5 py-2.5 text-sm uppercase text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#52525B]">
                Description / Offer Details
              </label>
              <input
                type="text"
                placeholder="e.g. Extra savings on orders above ₹999. Dispatching now!"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3.5 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#52525B]">
                  Coupon Code (1-click copy)
                </label>
                <input
                  type="text"
                  placeholder="Optional e.g. NEW2027"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3.5 py-2.5 font-mono text-sm uppercase text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#52525B]">
                  Button Label (CTA)
                </label>
                <input
                  type="text"
                  placeholder={formatMeta.defaultCta}
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3.5 py-2.5 text-sm text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
            </div>
          </div>

          {/* 3. Smart Live Target Picker */}
          <div className="space-y-3 border-t border-[#E5E5E7] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#111111]">
                3. Smart Target Picker{" "}
                {format === "SPOTLIGHT" && (
                  <span className="ml-1 rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-semibold text-[#FFFFFF]">
                    Required for Spotlight
                  </span>
                )}
              </p>
              {effectivePreviewHref && (
                <span className="truncate font-mono text-[10px] text-[#52525B]">
                  → {effectivePreviewHref}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "PRODUCT", label: "Specific Product", icon: Package },
                  { id: "CATEGORY", label: "Live Category", icon: Tag },
                  { id: "STORE_PAGE", label: "Store Page / URL", icon: Link2 },
                  { id: "NONE", label: "Display Only", icon: EyeOff },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active =
                  targetType === id ||
                  (id === "STORE_PAGE" && targetType === "CUSTOM_URL");
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTargetType(id);
                      if (id === "STORE_PAGE" && !href) setHref("/shop");
                      if (id === "NONE") setHref("");
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                        : "border-[#D4D4D8] bg-[#FFFFFF] text-[#52525B] hover:border-[#111111] hover:text-[#111111]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>

            {targetType === "PRODUCT" && (
              <div className="space-y-2 rounded-xl border border-[#E5E5E7] bg-[#F7F7F8] p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
                  <input
                    type="text"
                    value={productQuery}
                    onChange={(e) => setProductQuery(e.target.value)}
                    placeholder="Search live products by name or category..."
                    className="w-full rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] py-2 pl-8 pr-3 text-xs text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>

                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {filteredProducts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#71717A]">
                      No products matched your search.
                    </p>
                  ) : (
                    filteredProducts.map((p) => {
                      const selected = targetProductId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setTargetProductId(p.id);
                            setHref(`/product/${p.id}`);
                            if (format === "SPOTLIGHT" && !title.trim()) {
                              setTitle(p.name);
                            }
                          }}
                          className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg border p-2 text-left transition ${
                            selected
                              ? "border-[#111111] bg-[#FFFFFF] ring-1 ring-[#111111]"
                              : "border-[#E5E5E7] bg-[#FFFFFF] hover:border-[#111111]/40"
                          }`}
                        >
                          <img
                            src={p.image || "/images/new-launch.png"}
                            alt={p.name}
                            className="h-9 w-9 shrink-0 rounded-md border border-[#E5E5E7] object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-[#111111]">
                              {p.name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-bold tabular-nums text-[#111111]">
                                ₹{p.price.toLocaleString("en-IN")}
                              </span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                  p.fulfillmentType === "DROPSHIP"
                                    ? "border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                                    : "border border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
                                }`}
                              >
                                {p.fulfillmentType === "DROPSHIP"
                                  ? "Dropship"
                                  : "Normal"}
                              </span>
                              {!p.active && (
                                <span className="rounded-full bg-[#F4F4F5] px-1.5 py-0.5 text-[9px] font-semibold text-[#71717A]">
                                  Hidden
                                </span>
                              )}
                            </div>
                          </div>
                          {selected && (
                            <Check className="h-4 w-4 shrink-0 text-[#111111]" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {targetType === "CATEGORY" && (
              <div className="space-y-2 rounded-xl border border-[#E5E5E7] bg-[#F7F7F8] p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
                  <input
                    type="text"
                    value={categoryQuery}
                    onChange={(e) => setCategoryQuery(e.target.value)}
                    placeholder="Search live categories..."
                    className="w-full rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] py-2 pl-8 pr-3 text-xs text-[#111111] outline-none focus:border-[#111111]"
                  />
                </div>
                <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
                  {filteredCategories.map((c) => {
                    const selected = targetCategorySlug === c.slug;
                    return (
                      <button
                        key={`${c.group}-${c.slug}`}
                        type="button"
                        onClick={() => {
                          setTargetCategorySlug(c.slug);
                          setHref(`/shop?cat=${encodeURIComponent(c.slug)}`);
                        }}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                          selected
                            ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                            : "border-[#D4D4D8] bg-[#FFFFFF] text-[#111111] hover:border-[#111111]"
                        }`}
                      >
                        <span>{c.title}</span>
                        <span
                          className={`text-[9px] uppercase ${
                            selected
                              ? "text-[#FFFFFF]/70"
                              : c.group === "DROPSHIP"
                              ? "text-[#B45309]"
                              : "text-[#15803D]"
                          }`}
                        >
                          {c.group === "DROPSHIP" ? "DS" : "N"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(targetType === "STORE_PAGE" || targetType === "CUSTOM_URL") && (
              <div className="space-y-2 rounded-xl border border-[#E5E5E7] bg-[#F7F7F8] p-3">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "All Products (/shop)", url: "/shop" },
                    { label: "Track Order", url: "/track-order" },
                    { label: "Account", url: "/account" },
                    { label: "Contact", url: "/contact" },
                  ].map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => {
                        setTargetType("STORE_PAGE");
                        setHref(preset.url);
                      }}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                        href === preset.url
                          ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                          : "border-[#D4D4D8] bg-[#FFFFFF] text-[#52525B] hover:text-[#111111]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Custom path or URL (e.g. /shop?cat=fashion or https://...)"
                  value={href}
                  onChange={(e) => {
                    setTargetType("CUSTOM_URL");
                    setHref(e.target.value);
                  }}
                  className="w-full rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
            )}
          </div>

          {/* 4. Mode Targeting (Strictly Admin-Only) */}
          <div className="space-y-2 border-t border-[#E5E5E7] pt-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#111111]">
              <Globe className="h-3.5 w-3.5" />
              4. Catalog Mode Targeting
              <span className="text-[10px] font-normal text-[#71717A]">
                (Internal only — never shown to shoppers)
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "ALL", label: "All Modes" },
                  { id: "DROPSHIP", label: "Dropship Only" },
                  { id: "NORMAL", label: "Normal Only" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTargetMode(m.id)}
                  className={`cursor-pointer rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                    targetMode === m.id
                      ? m.id === "DROPSHIP"
                        ? "border-[#D97706] bg-[#FFFBEB] text-[#B45309]"
                        : m.id === "NORMAL"
                        ? "border-[#16A34A] bg-[#ECFDF5] text-[#15803D]"
                        : "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                      : "border-[#D4D4D8] bg-[#FFFFFF] text-[#52525B] hover:border-[#111111]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* 5. Easy Media Upload (Cloudinary + Paste URL + Mobile Slot + Video) */}
          {(formatMeta.supportsImage || formatMeta.supportsVideo) && (
            <div className="space-y-3 border-t border-[#E5E5E7] pt-4">
              <p className="text-xs font-bold text-[#111111]">
                5. Media Upload (Cloudinary / Direct URL)
              </p>

              {formatMeta.supportsImage && (
                <div className="space-y-2 rounded-xl border border-[#E5E5E7] bg-[#F7F7F8] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#111111]">
                      {format === "VIDEO"
                        ? "Video Poster Image (Optional)"
                        : format === "SPOTLIGHT"
                        ? "Custom Override Image (Optional)"
                        : "Desktop / Primary Banner Image"}
                    </span>
                    {image && (
                      <button
                        type="button"
                        onClick={() => setImage("")}
                        className="cursor-pointer text-[11px] font-semibold text-[#B91C1C] hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#111111] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#111111] transition hover:bg-[#F4F4F5]">
                      {uploadingImage ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {uploadingImage ? "Uploading..." : "Upload Image"}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingImage}
                        onChange={(e) => handleImageFile(e, "desktop")}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      placeholder="Or paste image URL (https://...)"
                      value={image}
                      onChange={(e) => setImage(e.target.value)}
                      className="min-w-[180px] flex-1 rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>
              )}

              {formatMeta.supportsMobileImage && (
                <div className="space-y-2 rounded-xl border border-[#E5E5E7] bg-[#F7F7F8] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#111111]">
                      Mobile Banner Image (Optional — shown under 640px)
                    </span>
                    {mobileImage && (
                      <button
                        type="button"
                        onClick={() => setMobileImage("")}
                        className="cursor-pointer text-[11px] font-semibold text-[#B91C1C] hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#111111] transition hover:border-[#111111]">
                      {uploadingMobileImage ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {uploadingMobileImage ? "Uploading..." : "Upload Mobile"}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingMobileImage}
                        onChange={(e) => handleImageFile(e, "mobile")}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      placeholder="Or paste mobile image URL"
                      value={mobileImage}
                      onChange={(e) => setMobileImage(e.target.value)}
                      className="min-w-[180px] flex-1 rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>
              )}

              {formatMeta.supportsVideo && (
                <div className="space-y-2 rounded-xl border border-[#E5E5E7] bg-[#F7F7F8] p-3">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#111111]">
                    <Video className="h-3.5 w-3.5" />
                    Video / Reel File (.mp4 / .webm)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#111111] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#111111] transition hover:bg-[#F4F4F5]">
                      {uploadingVideo ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {uploadingVideo ? "Uploading..." : "Upload Video"}
                      <input
                        type="file"
                        accept="video/*"
                        disabled={uploadingVideo}
                        onChange={handleVideoFile}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      placeholder="Video URL (e.g. /hero.mp4.mp4 or Cloudinary .mp4)"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      className="min-w-[180px] flex-1 rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. Scheduling & Priority */}
          <div className="space-y-3 border-t border-[#E5E5E7] pt-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#111111]">
              <Calendar className="h-3.5 w-3.5" />
              6. Schedule Window &amp; Priority
            </p>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#52525B]">
                  Start Date (Auto-Active)
                </label>
                <input
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#52525B]">
                  End Date (Auto-Expire)
                </label>
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#52525B]">
                  Priority (Higher = First)
                </label>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value || 0))}
                  className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2 text-xs font-bold tabular-nums text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            {formatMeta.supportsCountdown && (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#111111]">
                  Countdown Timer Target (Required for Flash Countdown)
                </label>
                <input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#D4D4D8] bg-[#F4F4F5] px-3 py-2 text-xs text-[#111111] outline-none focus:border-[#111111]"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={
                saving || uploadingImage || uploadingMobileImage || uploadingVideo
              }
              className="flex-1 cursor-pointer rounded-xl bg-[#111111] py-3 text-sm font-bold text-[#FFFFFF] transition hover:bg-[#27272A] disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : editingId
                ? "Update Campaign"
                : "Publish Campaign"}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="cursor-pointer rounded-xl border border-[#D4D4D8] bg-[#FFFFFF] px-4 py-3 text-xs font-semibold text-[#52525B] hover:border-[#111111] hover:text-[#111111]"
            >
              Reset
            </button>
          </div>
        </form>

        {/* Live Storefront Preview Column */}
        <div className="xl:sticky xl:top-6 xl:col-span-5">
          <AdLivePreview
            format={format}
            title={title}
            subtitle={subtitle}
            badge={badge}
            ctaLabel={ctaLabel}
            couponCode={couponCode}
            href={effectivePreviewHref}
            image={image}
            mobileImage={mobileImage}
            videoUrl={videoUrl}
            endsAt={endsAt}
            selectedProduct={selectedProduct}
          />
        </div>
      </div>

      {/* All Campaigns List with Filters, Status Badges, Analytics & Full Controls */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#111111]">
            All Campaigns ({filteredAds.length})
          </h2>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "ALL", label: "All", count: counts.ALL },
                { id: "LIVE", label: "Live", count: counts.LIVE },
                { id: "SCHEDULED", label: "Scheduled", count: counts.SCHEDULED },
                { id: "PAUSED", label: "Paused", count: counts.PAUSED },
                { id: "EXPIRED", label: "Expired", count: counts.EXPIRED },
                { id: "DROPSHIP", label: "Dropship", count: counts.DROPSHIP },
                { id: "NORMAL", label: "Normal", count: counts.NORMAL },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold tabular-nums transition ${
                  filterTab === tab.id
                    ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                    : "border-[#E5E5E7] bg-[#FFFFFF] text-[#52525B] hover:border-[#111111] hover:text-[#111111]"
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
        </div>

        {filteredAds.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-10 text-center text-sm text-[#52525B]">
            No campaigns found in this filter. Create one above or click a Quick Template!
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAds.map(({ ad, status }) => {
              const badgeStyle = STATUS_BADGE_MAP[status];
              const isPaused = ad.active === false;
              const mode = String(ad.targetMode || "ALL").toUpperCase();
              const fmt = getAdFormatMeta(ad.format);
              const views = Number(ad.views || 0);
              const clicks = Number(ad.clicks || 0);

              return (
                <div
                  key={ad.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E5E7] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(17,17,17,0.04)] lg:flex-row lg:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {ad.image ? (
                      <img
                        src={ad.image}
                        alt={ad.title || "Ad"}
                        className="h-14 w-20 shrink-0 rounded-xl border border-[#E5E5E7] object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-xl border border-[#E5E5E7] bg-[#F4F4F5] text-[#52525B]">
                        {ad.format === "VIDEO" ? (
                          <Video className="h-5 w-5" />
                        ) : (
                          <Megaphone className="h-5 w-5" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeStyle.className}`}
                        >
                          {badgeStyle.label}
                        </span>
                        <span className="rounded-full border border-[#D4D4D8] bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-bold uppercase text-[#111111]">
                          {fmt.shortLabel}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            mode === "DROPSHIP"
                              ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                              : mode === "NORMAL"
                              ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
                              : "border-[#E5E5E7] bg-[#FFFFFF] text-[#52525B]"
                          }`}
                        >
                          {mode === "DROPSHIP"
                            ? "Dropship Only"
                            : mode === "NORMAL"
                            ? "Normal Only"
                            : "All Modes"}
                        </span>
                        <span className="rounded-full bg-[#F4F4F5] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#52525B]">
                          P{Number(ad.priority || 0)}
                        </span>
                      </div>

                      <p className="mt-1.5 truncate text-sm font-bold text-[#111111]">
                        {ad.title || "Untitled Campaign"}
                      </p>
                      {ad.subtitle && (
                        <p className="truncate text-xs text-[#52525B]">
                          {ad.subtitle}
                        </p>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#71717A]">
                        <span>
                          Target:{" "}
                          <span className="font-medium text-[#111111]">
                            {ad.href || "Display only"}
                          </span>
                        </span>
                        {ad.couponCode && (
                          <span className="font-mono font-semibold text-[#111111]">
                            Code: {ad.couponCode}
                          </span>
                        )}
                        {(ad.startsAt || ad.expiresAt || ad.endsAt) && (
                          <span>
                            {ad.startsAt
                              ? `From ${formatShortSchedule(ad.startsAt)}`
                              : ""}
                            {ad.startsAt && (ad.expiresAt || ad.endsAt)
                              ? " • "
                              : ""}
                            {ad.expiresAt
                              ? `Ends ${formatShortSchedule(ad.expiresAt)}`
                              : ad.endsAt
                              ? `Timer ${formatShortSchedule(ad.endsAt)}`
                              : ""}
                          </span>
                        )}
                      </div>

                      {/* Lightweight Analytics Strip */}
                      <div className="mt-2 inline-flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E5E7] bg-[#F7F7F8] px-2.5 py-1 text-[11px] tabular-nums text-[#52525B]">
                        <span className="inline-flex items-center gap-1">
                          <BarChart3 className="h-3 w-3 text-[#111111]" />
                          <strong className="text-[#111111]">
                            {views.toLocaleString("en-IN")}
                          </strong>{" "}
                          views
                        </span>
                        <span>
                          <strong className="text-[#111111]">
                            {clicks.toLocaleString("en-IN")}
                          </strong>{" "}
                          clicks
                        </span>
                        <span>
                          CTR{" "}
                          <strong className="text-[#111111]">
                            {calcCtr(views, clicks)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Full Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 lg:shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleAdActive(ad)}
                      title={isPaused ? "Set Live" : "Pause Campaign"}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        isPaused
                          ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D] hover:bg-[#D1FAE5]"
                          : "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]"
                      }`}
                    >
                      {isPaused ? (
                        <>
                          <Play className="h-3.5 w-3.5" /> Go Live
                        </>
                      ) : (
                        <>
                          <Pause className="h-3.5 w-3.5" /> Pause
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => nudgePriority(ad, 1)}
                      title="Increase Priority"
                      className="cursor-pointer rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] p-1.5 text-[#111111] hover:bg-[#F4F4F5]"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgePriority(ad, -1)}
                      title="Decrease Priority"
                      className="cursor-pointer rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] p-1.5 text-[#111111] hover:bg-[#F4F4F5]"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => startEdit(ad)}
                      title="Edit Campaign"
                      className="cursor-pointer rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] p-1.5 text-[#111111] hover:bg-[#F4F4F5]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateAd(ad)}
                      title="Duplicate Campaign"
                      className="cursor-pointer rounded-lg border border-[#D4D4D8] bg-[#FFFFFF] p-1.5 text-[#111111] hover:bg-[#F4F4F5]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>

                    {confirmDeleteId === ad.id ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteAd(ad.id)}
                        className="cursor-pointer rounded-lg border border-[#B91C1C] bg-[#B91C1C] px-2.5 py-1.5 text-[11px] font-bold text-[#FFFFFF]"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(ad.id);
                          setTimeout(() => {
                            setConfirmDeleteId((cur) =>
                              cur === ad.id ? null : cur
                            );
                          }, 4000);
                        }}
                        title="Delete Campaign"
                        className="cursor-pointer rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdsManager;
