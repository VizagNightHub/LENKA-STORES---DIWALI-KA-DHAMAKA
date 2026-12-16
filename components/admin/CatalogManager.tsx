"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Box,
  Eye,
  EyeOff,
  FolderPlus,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ProductReviewsModal } from "@/components/product/ProductReviewsModal";
import { SUBCATEGORIES } from "@/data/subcategories";
import { db } from "@/lib/firebase";

const CLOUDINARY_CLOUD_NAME = "vn9omrij";
const CLOUDINARY_UPLOAD_PRESET = "lenka_3d_models";

interface VariantOption {
  label: string;
  stock: number;
}

interface LiveProduct {
  id: string;
  category: string;
  subcategory?: string | null;
  name: string;
  tagline: string;
  price: number;
  mrp: number;
  badge?: string;
  itemCount?: string;
  items?: string[];
  images: string[];
  model3dUrl?: string | null;
  variants?: VariantOption[];
  showOnShelf?: boolean;
}

interface CategoryItem {
  slug: string;
  label: string;
  href: string;
  active: boolean;
  icon?: string;
  isDefault?: boolean;
}

interface CategoryDocEntry {
  slug?: string;
  title?: string;
  href?: string;
  active?: boolean;
  icon?: string | null;
}

const DEFAULT_CATEGORIES: CategoryItem[] = [
  {
    slug: "diwali-ka-dhamaka",
    label: "Diwali Ka Dhamaka",
    href: "/diwali-ka-dhamaka",
    active: true,
    isDefault: true,
  },
  {
    slug: "fashion-wear",
    label: "Fashion Wear",
    href: "/fashion-wear",
    active: true,
    isDefault: true,
  },
  {
    slug: "electronics",
    label: "Electronics",
    href: "/electronics",
    active: true,
    isDefault: true,
  },
  {
    slug: "new-launch",
    label: "New Launch",
    href: "/new-launch",
    active: true,
    icon: "🤫",
    isDefault: true,
  },
];

const QUICK_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "Free Size"];
const QUICK_COLOURS = ["Black", "White", "Red", "Blue", "Gold", "Green"];

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 640;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas error"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.7));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getProductStock(p: LiveProduct): number {
  if (!Array.isArray(p.variants) || p.variants.length === 0) return 10;
  return p.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
}

export const CatalogManager = () => {
  const [products, setProducts] = useState<LiveProduct[]>([]);
  const [categoryDocs, setCategoryDocs] = useState<
    Record<string, CategoryDocEntry>
  >({});
  const [newCatTitle, setNewCatTitle] = useState("");
  const [newCatIcon, setNewCatIcon] = useState("");
  const [catSaving, setCatSaving] = useState(false);
  const [catError, setCatError] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState("diwali-ka-dhamaka");
  const [customCategoryName, setCustomCategoryName] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [price, setPrice] = useState("");
  const [mrp, setMrp] = useState("");
  const [badge, setBadge] = useState("");
  const [itemCount, setItemCount] = useState("");
  const [itemsText, setItemsText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [model3dUrl, setModel3dUrl] = useState("");
  const [modelUploading, setModelUploading] = useState(false);
  const [modelUploadPct, setModelUploadPct] = useState(0);
  const [modelUploadError, setModelUploadError] = useState("");
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [showOnShelf, setShowOnShelf] = useState(false);
  const [customVariantLabel, setCustomVariantLabel] = useState("");
  const [customVariantStock, setCustomVariantStock] = useState("10");
  const [saving, setSaving] = useState(false);

  const [listFilter, setListFilter] = useState<string>("all");
  const [graphFilter, setGraphFilter] = useState<string>("all");
  const [reviewProduct, setReviewProduct] = useState<{
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    const q1 = query(collection(db, "products"), orderBy("createdAt", "desc"));
    const unsub1 = onSnapshot(q1, (snap) => {
      setProducts(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveProduct, "id">),
        }))
      );
    });

    const unsub2 = onSnapshot(
      doc(db, "stats", "categories"),
      (snap) => {
        if (snap.exists()) {
          const items = (snap.data()?.items || {}) as Record<
            string,
            CategoryDocEntry
          >;
          setCategoryDocs(items);
        }
      },
      () => {
        // Ignore listener error
      }
    );

    return () => {
      unsub1();
      unsub2();
    };
  }, []);

  const managedCategories: CategoryItem[] = (() => {
    const map = new Map<string, CategoryItem>();
    for (const def of DEFAULT_CATEGORIES) {
      const override = categoryDocs[def.slug];
      map.set(def.slug, {
        ...def,
        label: override?.title || def.label,
        active: override?.active !== false,
        icon: override?.icon ?? def.icon,
      });
    }
    for (const [slug, docData] of Object.entries(categoryDocs)) {
      if (!map.has(slug)) {
        map.set(slug, {
          slug,
          label:
            docData.title ||
            slug.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
          href: docData.href || `/shop?cat=${slug}`,
          active: docData.active !== false,
          icon: docData.icon || undefined,
          isDefault: false,
        });
      }
    }
    return Array.from(map.values());
  })();

  const allCategorySlugs = Array.from(
    new Set([
      ...managedCategories.map((c) => c.slug),
      ...products.map((p) => p.category).filter(Boolean),
    ])
  );

  const getCategoryLabel = (slug: string) =>
    managedCategories.find((c) => c.slug === slug)?.label ||
    slug.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());

  const clearCatCache = () => {
    try {
      sessionStorage.removeItem("lenka_categories_config");
    } catch {
      // Ignore storage error
    }
  };

  const handleToggleCategory = async (cat: CategoryItem) => {
    setCatError("");
    const nextActive = !cat.active;

    setCategoryDocs((prev) => ({
      ...prev,
      [cat.slug]: {
        slug: cat.slug,
        title: cat.label,
        href: cat.href,
        icon: cat.icon || null,
        active: nextActive,
      },
    }));

    try {
      await setDoc(
        doc(db, "stats", "categories"),
        {
          items: {
            [cat.slug]: {
              slug: cat.slug,
              title: cat.label,
              href: cat.href,
              icon: cat.icon || null,
              active: nextActive,
            },
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      clearCatCache();
    } catch (err) {
      setCatError(
        err instanceof Error
          ? `Could not save category toggle: ${err.message}`
          : "Could not save category toggle."
      );
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatError("");
    const title = newCatTitle.trim();
    if (!title) return;
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "custom-category";

    setCatSaving(true);
    try {
      await setDoc(
        doc(db, "stats", "categories"),
        {
          items: {
            [slug]: {
              slug,
              title,
              href: `/shop?cat=${slug}`,
              icon: newCatIcon.trim() || null,
              active: true,
            },
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      clearCatCache();
      setNewCatTitle("");
      setNewCatIcon("");
    } catch (err) {
      setCatError(
        err instanceof Error
          ? `Could not add category: ${err.message}`
          : "Could not add category."
      );
    } finally {
      setCatSaving(false);
    }
  };

  const handleDeleteCustomCategory = async (slug: string) => {
    setCatError("");
    try {
      await updateDoc(doc(db, "stats", "categories"), {
        [`items.${slug}`]: deleteField(),
      });
      clearCatCache();
    } catch (err) {
      setCatError(
        err instanceof Error
          ? `Could not delete category: ${err.message}`
          : "Could not delete category."
      );
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setCategory("diwali-ka-dhamaka");
    setCustomCategoryName("");
    setSubcategory("");
    setName("");
    setTagline("");
    setPrice("");
    setMrp("");
    setBadge("");
    setItemCount("");
    setItemsText("");
    setImages([]);
    setModel3dUrl("");
    setModelUploading(false);
    setModelUploadPct(0);
    setModelUploadError("");
    setVariants([]);
    setShowOnShelf(false);
    setCustomVariantLabel("");
    setCustomVariantStock("10");
  };

  const startEdit = (p: LiveProduct) => {
    setEditingId(p.id);
    const isKnown = managedCategories.some((c) => c.slug === p.category);
    if (isKnown) {
      setCategory(p.category);
      setCustomCategoryName("");
    } else {
      setCategory("__custom__");
      setCustomCategoryName(p.category || "");
    }
    setSubcategory(p.subcategory || "");
    setName(p.name || "");
    setTagline(p.tagline || "");
    setPrice(String(p.price || ""));
    setMrp(String(p.mrp || ""));
    setBadge(p.badge || "");
    setItemCount(p.itemCount || "");
    setItemsText(Array.isArray(p.items) ? p.items.join("\n") : "");
    setImages(Array.isArray(p.images) ? p.images : []);
    setModel3dUrl(p.model3dUrl || "");
    setModelUploadError("");
    setVariants(Array.isArray(p.variants) ? p.variants : []);
    setShowOnShelf(Boolean(p.showOnShelf));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleVariantOption = (label: string) => {
    setVariants((prev) => {
      const exists = prev.some(
        (v) => v.label.toLowerCase() === label.toLowerCase()
      );
      if (exists) {
        return prev.filter(
          (v) => v.label.toLowerCase() !== label.toLowerCase()
        );
      }
      return [...prev, { label, stock: 10 }];
    });
  };

  const updateVariantStock = (label: string, stockValue: string) => {
    const parsed = Math.max(0, Number(stockValue) || 0);
    setVariants((prev) =>
      prev.map((v) => (v.label === label ? { ...v, stock: parsed } : v))
    );
  };

  const addCustomVariant = () => {
    const clean = customVariantLabel.trim();
    if (!clean) return;
    const stockNum = Math.max(0, Number(customVariantStock) || 0);
    setVariants((prev) => {
      const exists = prev.some(
        (v) => v.label.toLowerCase() === clean.toLowerCase()
      );
      if (exists) {
        return prev.map((v) =>
          v.label.toLowerCase() === clean.toLowerCase()
            ? { ...v, stock: stockNum }
            : v
        );
      }
      return [...prev, { label: clean, stock: stockNum }];
    });
    setCustomVariantLabel("");
    setCustomVariantStock("10");
  };

  const toggleShowOnShelf = async (p: LiveProduct) => {
    await updateDoc(doc(db, "products", p.id), {
      showOnShelf: !p.showOnShelf,
    });
  };

  const handleDeleteProduct = async (id: string) => {
    await setDoc(
      doc(db, "stats", "catalog"),
      { initialized: true },
      { merge: true }
    );
    await deleteDoc(doc(db, "products", id));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const compressed = await Promise.all(files.slice(0, 4).map(compressPhoto));
    setImages((prev) => [...prev, ...compressed].slice(0, 4));
  };

  const handleModelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setModelUploadError("");

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["glb", "gltf", "fbx", "obj"].includes(ext)) {
      setModelUploadError("Please upload a .glb, .gltf, .fbx, or .obj file.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setModelUploadError(
        "3D file must be under 10 MB (Cloudinary free limit). Compress .glb at gltf.report or paste a /models/... URL."
      );
      return;
    }

    setModelUploading(true);
    setModelUploadPct(0);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/raw/upload`
    );

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setModelUploadPct(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      setModelUploading(false);
      try {
        const res = JSON.parse(xhr.responseText) as {
          secure_url?: string;
          error?: { message?: string };
        };
        if (xhr.status >= 200 && xhr.status < 300 && res.secure_url) {
          setModel3dUrl(res.secure_url);
        } else {
          setModelUploadError(
            res.error?.message || "Cloudinary upload failed. Try again."
          );
        }
      } catch {
        setModelUploadError("Invalid response from Cloudinary.");
      }
    };

    xhr.onerror = () => {
      setModelUploading(false);
      setModelUploadError("Network error while uploading 3D model.");
    };

    xhr.send(formData);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !price || modelUploading) return;

    const finalCategory =
      category === "__custom__"
        ? customCategoryName
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "custom"
        : category;

    setSaving(true);
    const parsedItems = itemsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      category: finalCategory,
      subcategory: subcategory || null,
      name: name.trim(),
      tagline: tagline.trim(),
      price: Number(price),
      mrp: Number(mrp) || Number(price),
      badge: badge.trim() || null,
      itemCount: itemCount.trim() || null,
      items: parsedItems.length > 0 ? parsedItems : null,
      variants: variants.length > 0 ? variants : [],
      images: images.length > 0 ? images : ["/images/new-launch.png"],
      model3dUrl: model3dUrl.trim() || null,
      showOnShelf,
    };

    try {
      if (editingId) {
        await updateDoc(doc(db, "products", editingId), payload);
      } else {
        await addDoc(collection(db, "products"), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const subOptions = SUBCATEGORIES[category] || [];

  const graphProducts =
    graphFilter === "all"
      ? products
      : products.filter((p) => p.category === graphFilter);
  const totalGraphUnits = graphProducts.reduce(
    (sum, p) => sum + getProductStock(p),
    0
  );

  const restockAlerts: {
    productName: string;
    category: string;
    variant: string;
    stock: number;
  }[] = [];
  graphProducts.forEach((p) => {
    if (Array.isArray(p.variants)) {
      p.variants.forEach((v) => {
        if (v.stock < 3) {
          restockAlerts.push({
            productName: p.name,
            category: p.category,
            variant: v.label,
            stock: v.stock,
          });
        }
      });
    }
  });
  restockAlerts.sort((a, b) => a.stock - b.stock);

  const graphBars =
    graphFilter === "all"
      ? allCategorySlugs.map((slug) => {
          const prods = products.filter((p) => p.category === slug);
          return {
            key: slug,
            label: getCategoryLabel(slug),
            units: prods.reduce((s, p) => s + getProductStock(p), 0),
          };
        })
      : graphProducts.map((p) => ({
          key: p.id,
          label: p.name,
          units: getProductStock(p),
        }));

  const maxBarUnits = Math.max(1, ...graphBars.map((b) => b.units));

  const visibleProducts =
    listFilter === "all"
      ? products
      : products.filter((p) => p.category === listFilter);

  return (
    <div className="mt-6 space-y-8">
      {/* Storefront Categories Visibility (ON/OFF) & Add New Category */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <FolderPlus className="h-5 w-5 text-[#FFD54A]" />
              Storefront Categories (Show / Hide &amp; Add New)
            </h2>
            <p className="text-xs text-zinc-400">
              Turn any category OFF to hide it from the main website &amp; Shop page. Turn ON to show it again.
            </p>
          </div>
        </div>

        {catError && (
          <p className="mt-3 rounded-xl border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-300">
            {catError}
          </p>
        )}

        {/* Category ON/OFF Grid */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {managedCategories.map((cat) => (
            <div
              key={cat.slug}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition ${
                cat.active
                  ? "border-emerald-500/30 bg-emerald-950/20"
                  : "border-red-500/30 bg-red-950/20 opacity-80"
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">
                  {cat.icon ? `${cat.icon} ` : ""}
                  {cat.label}
                </p>
                <p className="truncate text-[10px] text-zinc-400">/{cat.slug}</p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleCategory(cat)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                    cat.active
                      ? "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                      : "bg-red-500/20 text-red-300 hover:bg-red-500/30"
                  }`}
                >
                  {cat.active ? (
                    <>
                      <Eye className="h-3 w-3" /> ON
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3 w-3" /> OFF
                    </>
                  )}
                </button>

                {!cat.isDefault && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomCategory(cat.slug)}
                    title="Delete custom category"
                    className="cursor-pointer rounded-lg border border-red-500/20 bg-red-500/10 p-1 text-red-400 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Add New Category Bar */}
        <form
          onSubmit={handleAddCategory}
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4"
        >
          <input
            type="text"
            placeholder="New Category Name (e.g. Gift Hampers)"
            value={newCatTitle}
            onChange={(e) => setNewCatTitle(e.target.value)}
            required
            className="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 text-xs text-white outline-none focus:border-[#FFD54A]"
          />
          <input
            type="text"
            placeholder="Emoji / Symbol (optional e.g. 🎁)"
            value={newCatIcon}
            onChange={(e) => setNewCatIcon(e.target.value)}
            className="w-44 rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 text-xs text-white outline-none focus:border-[#FFD54A]"
          />
          <button
            type="submit"
            disabled={catSaving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#FFD54A] px-4 py-2 text-xs font-bold text-black hover:bg-[#ffdf70] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {catSaving ? "Adding..." : "Add Category"}
          </button>
        </form>
      </div>

      {/* Digital Display + Interactive Stock Graph + Restock Advisor */}
      <div className="rounded-2xl border border-white/10 bg-zinc-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <BarChart3 className="h-5 w-5 text-[#FFD54A]" />
              Digital Stock Monitor &amp; Purchase Advisor
            </h2>
            <p className="text-xs text-zinc-400">
              Select a category to inspect live digital counts and what to purchase next.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGraphFilter("all")}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                graphFilter === "all"
                  ? "bg-[#FFD54A] text-black"
                  : "border border-white/10 bg-black/40 text-zinc-300 hover:border-white/30"
              }`}
            >
              All
            </button>
            {allCategorySlugs.map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => setGraphFilter(slug)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                  graphFilter === slug
                    ? "bg-[#FFD54A] text-black"
                    : "border border-white/10 bg-black/40 text-zinc-300 hover:border-white/30"
                }`}
              >
                {getCategoryLabel(slug)}
              </button>
            ))}
          </div>
        </div>

        {/* Digital Counters */}
        <div className="mt-4 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-white/10 bg-black p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              Products
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-white">
              {String(graphProducts.length).padStart(2, "0")}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-black p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              Total Stock Units
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-400">
              {String(totalGraphUnits).padStart(3, "0")}
            </p>
          </div>
          <div className="rounded-xl border border-red-500/20 bg-black p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              Need Purchase (&lt; 3)
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-red-400">
              {String(restockAlerts.length).padStart(2, "0")}
            </p>
          </div>
        </div>

        {/* Visual Bar Graph */}
        <div className="mt-5 space-y-2.5">
          {graphBars.map((bar) => {
            const pct = Math.round((bar.units / maxBarUnits) * 100);
            return (
              <div key={bar.key} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="truncate font-medium text-zinc-200">
                    {bar.label}
                  </span>
                  <span className="font-mono font-bold text-[#FFD54A]">
                    {bar.units} units
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/60">
                  <div
                    className="h-full rounded-full bg-[#FFD54A] transition-all duration-500"
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Smart Purchase Advisor */}
        <div className="mt-5 rounded-xl border border-[#FFD54A]/25 bg-black/50 p-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFD54A]">
            <AlertTriangle className="h-4 w-4" />
            Next Purchase Advisor
          </p>
          {restockAlerts.length === 0 ? (
            <p className="mt-1.5 text-xs text-emerald-400">
              All sizes and colours in this view have healthy stock (3+ units).
            </p>
          ) : (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {restockAlerts.slice(0, 6).map((r, i) => (
                <div
                  key={`${r.productName}-${r.variant}-${i}`}
                  className="flex items-center justify-between rounded-lg border border-red-500/20 bg-red-950/20 px-3 py-2 text-xs"
                >
                  <span className="truncate font-semibold text-white">
                    {r.productName} ({r.variant})
                  </span>
                  <span className="ml-2 shrink-0 font-mono font-bold text-red-400">
                    {r.stock === 0 ? "BUY NOW (0)" : `${r.stock} left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Form + Category Slider Product List */}
      <div className="grid gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSaveProduct}
          className="space-y-4 rounded-2xl border border-white/10 bg-zinc-900/80 p-6 lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              {editingId ? "Edit Product" : "Add New Product"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex cursor-pointer items-center gap-1 text-xs text-red-400 hover:underline"
              >
                <X className="h-3.5 w-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setSubcategory("");
            }}
            className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
          >
            {managedCategories.map((c) => (
              <option key={c.slug} value={c.slug} className="bg-zinc-900">
                {c.label} {!c.active ? "(Hidden)" : ""}
              </option>
            ))}
            <option value="__custom__" className="bg-zinc-900">
              + Custom Category...
            </option>
          </select>

          {category === "__custom__" && (
            <input
              type="text"
              placeholder="Enter Custom Category Name (e.g. Home Decor)"
              value={customCategoryName}
              onChange={(e) => setCustomCategoryName(e.target.value)}
              required
              className="w-full rounded-xl border border-[#FFD54A]/40 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
            />
          )}

          {subOptions.length > 0 && (
            <select
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
              className="w-full rounded-xl border border-[#FFD54A]/30 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
            >
              <option value="" className="bg-zinc-900">
                Select Subcategory (e.g. {subOptions[0]?.label})
              </option>
              {subOptions.map((sub) => (
                <option key={sub.slug} value={sub.slug} className="bg-zinc-900">
                  {sub.label}
                </option>
              ))}
            </select>
          )}

          <input
            type="text"
            placeholder="Product / Combo Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
          />

          <input
            type="text"
            placeholder="Short Tagline / Description"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
          />

          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              placeholder="Price (₹)"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
              className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
            />
            <input
              type="number"
              placeholder="MRP (₹)"
              value={mrp}
              onChange={(e) => setMrp(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Badge (e.g. POPULAR)"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
            />
            <input
              type="text"
              placeholder="Count (e.g. 36 Items)"
              value={itemCount}
              onChange={(e) => setItemCount(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-black/40 p-3.5">
            <p className="text-xs font-semibold text-[#FFD54A]">
              Sizes, Colours &amp; Stock Quantity
            </p>

            <div>
              <p className="mb-1.5 text-[11px] text-zinc-400">Quick Sizes</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SIZES.map((sz) => {
                  const active = variants.some((v) => v.label === sz);
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => toggleVariantOption(sz)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? "border-[#FFD54A] bg-[#FFD54A] text-black"
                          : "border-white/15 bg-zinc-900 text-zinc-300 hover:border-white/30"
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] text-zinc-400">Quick Colours</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_COLOURS.map((col) => {
                  const active = variants.some((v) => v.label === col);
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => toggleVariantOption(col)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? "border-[#FFD54A] bg-[#FFD54A] text-black"
                          : "border-white/15 bg-zinc-900 text-zinc-300 hover:border-white/30"
                      }`}
                    >
                      {col}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Custom (e.g. Black - L or 128GB)"
                value={customVariantLabel}
                onChange={(e) => setCustomVariantLabel(e.target.value)}
                className="flex-1 rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 text-xs text-white outline-none focus:border-[#FFD54A]"
              />
              <input
                type="number"
                min={0}
                placeholder="Qty"
                value={customVariantStock}
                onChange={(e) => setCustomVariantStock(e.target.value)}
                className="w-16 rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#FFD54A]"
              />
              <button
                type="button"
                onClick={addCustomVariant}
                className="cursor-pointer rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                + Add
              </button>
            </div>

            {variants.length > 0 && (
              <div className="space-y-2 pt-1">
                {variants.map((v) => (
                  <div
                    key={v.label}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-zinc-900/80 px-3 py-1.5"
                  >
                    <span className="text-xs font-semibold text-white">
                      {v.label}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-zinc-400">Stock:</span>
                      <input
                        type="number"
                        min={0}
                        value={v.stock}
                        onChange={(e) =>
                          updateVariantStock(v.label, e.target.value)
                        }
                        className="w-16 rounded border border-white/15 bg-black/60 px-2 py-1 text-xs text-white outline-none focus:border-[#FFD54A]"
                      />
                      <button
                        type="button"
                        onClick={() => toggleVariantOption(v.label)}
                        className="cursor-pointer text-red-400 hover:text-red-300"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <textarea
            rows={3}
            placeholder="Combo Contents (one item per line — optional)"
            value={itemsText}
            onChange={(e) => setItemsText(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-sm text-white outline-none focus:border-[#FFD54A]"
          />

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-black/30 px-4 py-3 text-xs text-zinc-300 hover:border-[#FFD54A]">
            <Upload className="h-4 w-4 text-[#FFD54A]" />
            <span>Upload 1–4 Photos for 3D Book &amp; Viewer ({images.length}/4)</span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageUpload}
              className="hidden"
            />
          </label>

          {images.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {images.map((src, idx) => (
                <div key={idx} className="relative h-14 w-14">
                  <img
                    src={src}
                    alt={`Preview ${idx + 1}`}
                    className="h-full w-full rounded-lg object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setImages((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute -right-1.5 -top-1.5 cursor-pointer rounded-full bg-red-600 p-0.5 text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 3D Model (.glb / .gltf / .fbx / .obj) Upload via Cloudinary */}
          <div className="space-y-2 rounded-xl border border-purple-500/30 bg-black/40 p-3.5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-purple-300">
                <Box className="h-4 w-4" />
                3D Model (.glb / .fbx / .obj — Optional)
              </p>
              {model3dUrl && (
                <button
                  type="button"
                  onClick={() => setModel3dUrl("")}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-red-400 hover:underline"
                >
                  <X className="h-3 w-3" /> Remove
                </button>
              )}
            </div>

            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-purple-400/35 bg-black/40 px-4 py-2.5 text-xs text-zinc-200 hover:border-purple-400">
              <Upload className="h-4 w-4 text-purple-300" />
              <span>
                {modelUploading
                  ? `Uploading 3D Model... ${modelUploadPct}%`
                  : model3dUrl
                  ? "Replace 3D Model File (.glb)"
                  : "Upload 3D Model File (.glb, .fbx, .obj)"}
              </span>
              <input
                type="file"
                accept=".glb,.gltf,.fbx,.obj"
                onChange={handleModelUpload}
                disabled={modelUploading}
                className="hidden"
              />
            </label>

            {modelUploading && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-purple-400 transition-all"
                  style={{ width: `${modelUploadPct}%` }}
                />
              </div>
            )}

            {modelUploadError && (
              <p className="text-[11px] text-red-400">{modelUploadError}</p>
            )}

            <input
              type="text"
              placeholder="3D Model URL (auto-filled after upload or paste /models/...)"
              value={model3dUrl}
              onChange={(e) => setModel3dUrl(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-zinc-900/90 px-3 py-1.5 text-xs text-white outline-none focus:border-purple-400"
            />
          </div>

          {/* 3D Bookshelf Toggle */}
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#FFD54A]/30 bg-black/40 px-4 py-3 text-xs font-semibold text-white">
            <span className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#FFD54A]" />
              Show as Book on Homepage 3D Shelf
            </span>
            <input
              type="checkbox"
              checked={showOnShelf}
              onChange={(e) => setShowOnShelf(e.target.checked)}
              className="h-4 w-4 accent-[#FFD54A]"
            />
          </label>

          <button
            type="submit"
            disabled={saving || modelUploading}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FFD54A] py-3 text-sm font-bold text-black hover:bg-[#ffdf70] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {saving
              ? "Saving..."
              : modelUploading
              ? `Uploading 3D (${modelUploadPct}%)...`
              : editingId
              ? "Update Product"
              : "Publish Product Live"}
          </button>
        </form>

        <div className="space-y-3 lg:col-span-7">
          <div className="flex gap-2 overflow-x-auto pb-2">
            <button
              type="button"
              onClick={() => setListFilter("all")}
              className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                listFilter === "all"
                  ? "bg-[#FFD54A] text-black"
                  : "border border-white/15 bg-zinc-900 text-zinc-300 hover:border-white/30"
              }`}
            >
              All Products ({products.length})
            </button>
            {allCategorySlugs.map((slug) => {
              const count = products.filter((p) => p.category === slug).length;
              return (
                <button
                  key={slug}
                  type="button"
                  onClick={() => setListFilter(slug)}
                  className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    listFilter === slug
                      ? "bg-[#FFD54A] text-black"
                      : "border border-white/15 bg-zinc-900 text-zinc-300 hover:border-white/30"
                  }`}
                >
                  {getCategoryLabel(slug)} ({count})
                </button>
              );
            })}
          </div>

          {visibleProducts.map((p) => {
            const hasLowStock =
              Array.isArray(p.variants) && p.variants.some((v) => v.stock < 3);

            return (
              <div
                key={p.id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-zinc-900/70 p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={p.images?.[0] || "/images/new-launch.png"}
                    alt={p.name}
                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#FFD54A]">
                        {p.category}
                        {p.subcategory ? ` • ${p.subcategory}` : ""}
                      </p>
                      {p.showOnShelf && (
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          3D Shelf
                        </span>
                      )}
                      {p.model3dUrl && (
                        <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                          3D Model
                        </span>
                      )}
                      {hasLowStock && (
                        <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-300">
                          Low Stock
                        </span>
                      )}
                    </div>
                    <p className="truncate text-sm font-bold text-white">
                      {p.name}
                    </p>
                    <p className="text-xs text-zinc-400">
                      ₹{Number(p.price).toLocaleString("en-IN")} •{" "}
                      {p.images?.length || 1} photo(s)
                      {Array.isArray(p.variants) && p.variants.length > 0
                        ? ` • ${p.variants
                            .map((v) => `${v.label}:${v.stock}`)
                            .join(", ")}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleShowOnShelf(p)}
                    title={
                      p.showOnShelf
                        ? "Remove from Homepage 3D Shelf"
                        : "Show as Book on Homepage 3D Shelf"
                    }
                    className={`cursor-pointer rounded-lg border p-2 transition ${
                      p.showOnShelf
                        ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                        : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                    }`}
                  >
                    <BookOpen className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewProduct({ id: p.id, name: p.name })}
                    title="View & Manage Reviews"
                    className="cursor-pointer rounded-lg border border-white/10 bg-white/5 p-2 text-sky-400 hover:bg-white/10"
                  >
                    <MessageSquare className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="cursor-pointer rounded-lg border border-white/10 bg-white/5 p-2 text-[#FFD54A] hover:bg-white/10"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p.id)}
                    className="cursor-pointer rounded-lg border border-red-500/20 bg-red-500/10 p-2 text-red-400 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {reviewProduct && (
        <ProductReviewsModal
          productId={reviewProduct.id}
          productName={reviewProduct.name}
          isAdmin
          onClose={() => setReviewProduct(null)}
        />
      )}
    </div>
  );
};

export default CatalogManager;
