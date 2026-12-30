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
  ArrowRight,
  BarChart3,
  BookOpen,
  Box,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FolderPlus,
  ImagePlus,
  Layers,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProductReviewsModal } from "@/components/product/ProductReviewsModal";
import {
  MASTER_CATEGORIES,
  findMainCategory,
  getSubcategoriesFor,
  slugifyCategory,
} from "@/data/masterCategories";
import { SUBCATEGORIES } from "@/data/subcategories";
import { adminDb } from "@/lib/firebase";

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
  brand?: string;
  sku?: string;
  price: number;
  mrp: number;
  gstPercent?: number;
  badge?: string;
  itemCount?: string;
  items?: string[];
  highlights?: string[];
  inTheBox?: string;
  weight?: string;
  dimensions?: string;
  warranty?: string;
  returnPolicy?: string;
  codAvailable?: boolean;
  freeShipping?: boolean;
  featured?: boolean;
  newArrival?: boolean;
  images: string[];
  model3dUrl?: string | null;
  variants?: VariantOption[];
  showOnShelf?: boolean;
  active?: boolean;
  fulfillmentType?: string;
}

interface OrderItemSummary {
  id?: string;
  name?: string;
  quantity?: number;
  qty?: number;
}

interface OrderSummaryDoc {
  status?: string;
  items?: OrderItemSummary[];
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
const RETURN_OPTIONS = [
  "7-Day Replacement",
  "7-Day Easy Return",
  "3-Day Damaged Only",
  "No Returns",
];
const GST_OPTIONS = [0, 5, 12, 18, 28];

async function uploadImageToCloudinary(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
    { method: "POST", body: formData }
  );
  const data = (await res.json()) as {
    secure_url?: string;
    error?: { message?: string };
  };
  if (res.ok && data.secure_url) {
    return data.secure_url;
  }
  throw new Error(data.error?.message || "Cloudinary image upload failed.");
}

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 720;
        const scale = Math.min(1, maxW / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas error"));
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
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

function downloadStockCsv(filename: string, rows: string[][]) {
  const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const CatalogManager = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [products, setProducts] = useState<LiveProduct[]>([]);
  const [ordersData, setOrdersData] = useState<OrderSummaryDoc[]>([]);
  const [categoryDocs, setCategoryDocs] = useState<
    Record<string, CategoryDocEntry>
  >({});
  const [newCatTitle, setNewCatTitle] = useState("");
  const [newCatIcon, setNewCatIcon] = useState("");
  const [catSaving, setCatSaving] = useState(false);
  const [loadingMaster, setLoadingMaster] = useState(false);
  const [catError, setCatError] = useState("");
  const [toast, setToast] = useState("");

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState("diwali-ka-dhamaka");
  const [customCategoryName, setCustomCategoryName] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [brand, setBrand] = useState("LENKA STORES");
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState("");
  const [mrp, setMrp] = useState("");
  const [gstPercent, setGstPercent] = useState("0");
  const [badge, setBadge] = useState("");
  const [itemCount, setItemCount] = useState("");
  const [itemsText, setItemsText] = useState("");
  const [highlightsText, setHighlightsText] = useState("");
  const [inTheBox, setInTheBox] = useState("");
  const [weight, setWeight] = useState("");
  const [dimensions, setDimensions] = useState("");
  const [warranty, setWarranty] = useState("No Warranty");
  const [returnPolicy, setReturnPolicy] = useState("7-Day Replacement");
  const [codAvailable, setCodAvailable] = useState(false);
  const [freeShipping, setFreeShipping] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [newArrival, setNewArrival] = useState(true);
  const [isActive, setIsActive] = useState(true);

  const [images, setImages] = useState<string[]>([]);
  const [uploadingImgs, setUploadingImgs] = useState(false);
  const [urlToAdd, setUrlToAdd] = useState("");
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
  const [listSearch, setListSearch] = useState("");
  const [graphFilter, setGraphFilter] = useState<string>("all");
  const [fullSheetOpen, setFullSheetOpen] = useState(false);
  const [sheetSearch, setSheetSearch] = useState("");
  const [sheetLowOnly, setSheetLowOnly] = useState(false);
  const [reviewProduct, setReviewProduct] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  useEffect(() => {
    const q1 = query(
      collection(adminDb, "products"),
      orderBy("createdAt", "desc")
    );
    const unsub1 = onSnapshot(q1, (snap) => {
      const normalOnly = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveProduct, "id">),
        }))
        .filter(
          (p) =>
            String(p.fulfillmentType || "NORMAL").toUpperCase() !== "DROPSHIP"
        );
      setProducts(normalOnly);
    });

    const unsub2 = onSnapshot(
      doc(adminDb, "stats", "categories"),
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

    const unsub3 = onSnapshot(
      collection(adminDb, "orders"),
      (snap) => {
        setOrdersData(snap.docs.map((d) => d.data() as OrderSummaryDoc));
      },
      () => {
        // Ignore listener error
      }
    );

    return () => {
      unsub1();
      unsub2();
      unsub3();
    };
  }, []);

  const managedCategories: CategoryItem[] = useMemo(() => {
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
  }, [categoryDocs]);

  const formCategoryOptions = useMemo(() => {
    const map = new Map<string, { slug: string; label: string; hidden?: boolean }>();
    for (const c of managedCategories) {
      map.set(c.slug, {
        slug: c.slug,
        label: c.icon ? `${c.icon} ${c.label}` : c.label,
        hidden: !c.active,
      });
    }
    for (const m of MASTER_CATEGORIES) {
      if (!map.has(m.slug)) {
        map.set(m.slug, {
          slug: m.slug,
          label: `${m.icon} ${m.name}`,
          hidden: false,
        });
      }
    }
    return Array.from(map.values());
  }, [managedCategories]);

  const allCategorySlugs = useMemo(
    () =>
      Array.from(
        new Set([
          ...managedCategories.map((c) => c.slug),
          ...products.map((p) => p.category).filter(Boolean),
        ])
      ),
    [managedCategories, products]
  );

  const getCategoryLabel = (slug: string) =>
    managedCategories.find((c) => c.slug === slug)?.label ||
    findMainCategory(slug)?.name ||
    slug.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());

  const clearCatCache = () => {
    try {
      sessionStorage.removeItem("lenka_categories_config");
    } catch {
      // Ignore storage error
    }
  };

  const handleLoadMasterCategories = async () => {
    setCatError("");
    setLoadingMaster(true);
    try {
      const itemsToMerge: Record<string, CategoryDocEntry> = {};
      MASTER_CATEGORIES.forEach((cat) => {
        if (!categoryDocs[cat.slug]) {
          itemsToMerge[cat.slug] = {
            slug: cat.slug,
            title: cat.name,
            href: `/shop?cat=${cat.slug}`,
            icon: cat.icon,
            active: true,
          };
        }
      });
      if (Object.keys(itemsToMerge).length > 0) {
        await setDoc(
          doc(adminDb, "stats", "categories"),
          { items: itemsToMerge, updatedAt: serverTimestamp() },
          { merge: true }
        );
        clearCatCache();
      }
      flash("All 12 Master E-Commerce Categories loaded!");
    } catch (err) {
      setCatError(
        err instanceof Error
          ? `Could not load master categories: ${err.message}`
          : "Could not load master categories."
      );
    } finally {
      setLoadingMaster(false);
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
        doc(adminDb, "stats", "categories"),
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
      flash(`${cat.label} is now ${nextActive ? "ON (Visible)" : "OFF (Hidden)"}`);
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
    const slug = slugifyCategory(title) || "custom-category";

    setCatSaving(true);
    try {
      await setDoc(
        doc(adminDb, "stats", "categories"),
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
      flash(`Category "${title}" added!`);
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
      await updateDoc(doc(adminDb, "stats", "categories"), {
        [`items.${slug}`]: deleteField(),
      });
      clearCatCache();
      flash("Custom category deleted.");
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
    setBrand("LENKA STORES");
    setSku("");
    setPrice("");
    setMrp("");
    setGstPercent("0");
    setBadge("");
    setItemCount("");
    setItemsText("");
    setHighlightsText("");
    setInTheBox("");
    setWeight("");
    setDimensions("");
    setWarranty("No Warranty");
    setReturnPolicy("7-Day Replacement");
    setCodAvailable(false);
    setFreeShipping(true);
    setFeatured(false);
    setNewArrival(true);
    setIsActive(true);
    setImages([]);
    setUrlToAdd("");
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
    const isKnown = formCategoryOptions.some((c) => c.slug === p.category);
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
    setBrand(p.brand || "LENKA STORES");
    setSku(p.sku || "");
    setPrice(String(p.price || ""));
    setMrp(String(p.mrp || ""));
    setGstPercent(String(p.gstPercent ?? 0));
    setBadge(p.badge || "");
    setItemCount(p.itemCount || "");
    setItemsText(Array.isArray(p.items) ? p.items.join("\n") : "");
    setHighlightsText(Array.isArray(p.highlights) ? p.highlights.join("\n") : "");
    setInTheBox(p.inTheBox || "");
    setWeight(p.weight || "");
    setDimensions(p.dimensions || "");
    setWarranty(p.warranty || "No Warranty");
    setReturnPolicy(p.returnPolicy || "7-Day Replacement");
    setCodAvailable(Boolean(p.codAvailable));
    setFreeShipping(p.freeShipping !== false);
    setFeatured(Boolean(p.featured));
    setNewArrival(Boolean(p.newArrival));
    setIsActive(p.active !== false);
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
    await updateDoc(doc(adminDb, "products", p.id), {
      showOnShelf: !p.showOnShelf,
    });
  };

  const toggleProductActive = async (p: LiveProduct) => {
    const next = p.active === false;
    await updateDoc(doc(adminDb, "products", p.id), {
      active: next,
      hidden: !next,
    });
  };

  const handleDeleteProduct = async (id: string) => {
    await setDoc(
      doc(adminDb, "stats", "catalog"),
      { initialized: true },
      { merge: true }
    );
    await deleteDoc(doc(adminDb, "products", id));
    flash("Product deleted.");
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingImgs(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        try {
          const url = await uploadImageToCloudinary(file);
          uploadedUrls.push(url);
        } catch {
          const dataUrl = await compressPhoto(file);
          uploadedUrls.push(dataUrl);
        }
      }
      setImages((prev) => [...prev, ...uploadedUrls]);
      flash(`${uploadedUrls.length} photo(s) uploaded!`);
    } finally {
      setUploadingImgs(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAddImageUrl = () => {
    const clean = urlToAdd.trim();
    if (!clean) return;
    setImages((prev) => [...prev, clean]);
    setUrlToAdd("");
  };

  const setAsMainImage = (idx: number) => {
    setImages((prev) => {
      const copy = [...prev];
      const [chosen] = copy.splice(idx, 1);
      return [chosen, ...copy];
    });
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
          flash("3D model uploaded!");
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
    if (!name.trim() || !price || modelUploading || uploadingImgs) return;

    const finalCategory =
      category === "__custom__"
        ? slugifyCategory(customCategoryName) || "custom"
        : category;

    setSaving(true);
    const parsedItems = itemsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedHighlights = highlightsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      category: finalCategory,
      subcategory: subcategory || null,
      name: name.trim(),
      tagline: tagline.trim(),
      brand: brand.trim() || "LENKA STORES",
      sku: sku.trim() || null,
      price: Number(price),
      mrp: Number(mrp) || Number(price),
      gstPercent: Number(gstPercent) || 0,
      badge: badge.trim() || null,
      itemCount: itemCount.trim() || null,
      items: parsedItems.length > 0 ? parsedItems : null,
      highlights: parsedHighlights.length > 0 ? parsedHighlights : null,
      inTheBox: inTheBox.trim() || null,
      weight: weight.trim() || null,
      dimensions: dimensions.trim() || null,
      warranty: warranty.trim() || null,
      returnPolicy,
      codAvailable,
      freeShipping,
      featured,
      newArrival,
      active: isActive,
      hidden: !isActive,
      fulfillmentType: "NORMAL",
      variants: variants.length > 0 ? variants : [],
      images: images.length > 0 ? images : ["/images/new-launch.png"],
      model3dUrl: model3dUrl.trim() || null,
      showOnShelf,
    };

    try {
      if (editingId) {
        await updateDoc(doc(adminDb, "products", editingId), payload);
        flash("Product updated!");
      } else {
        await addDoc(collection(adminDb, "products"), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        flash("Product published live!");
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const masterSubOptions = getSubcategoriesFor(category);
  const legacySubOptions = SUBCATEGORIES[category] || [];
  const subOptions =
    masterSubOptions.length > 0
      ? masterSubOptions.map((s) => ({ slug: s.slug, label: s.name }))
      : legacySubOptions;

  const formPrice = Number(price) || 0;
  const formMrp = Number(mrp) || 0;
  const formDiscount =
    formMrp > formPrice && formPrice > 0
      ? Math.round(((formMrp - formPrice) / formMrp) * 100)
      : 0;

  // Compute live per-product stock & order stats
  const stockMetrics = useMemo(() => {
    const placedById = new Map<string, number>();
    const placedByName = new Map<string, number>();
    const deliveredById = new Map<string, number>();
    const deliveredByName = new Map<string, number>();

    for (const o of ordersData) {
      const st = String(o.status || "").toUpperCase();
      if (st === "CANCELLED" || st === "RTO") continue;
      if (!Array.isArray(o.items)) continue;
      const isDeliv = st === "COMPLETED" || st === "DELIVERED";

      for (const it of o.items) {
        const q = Number(it.quantity ?? it.qty ?? 1) || 0;
        if (q <= 0) continue;
        if (it.id) {
          placedById.set(it.id, (placedById.get(it.id) || 0) + q);
          if (isDeliv) {
            deliveredById.set(it.id, (deliveredById.get(it.id) || 0) + q);
          }
        }
        const nKey = String(it.name || "").trim().toLowerCase();
        if (nKey) {
          placedByName.set(nKey, (placedByName.get(nKey) || 0) + q);
          if (isDeliv) {
            deliveredByName.set(nKey, (deliveredByName.get(nKey) || 0) + q);
          }
        }
      }
    }

    return products.map((p) => {
      const left = getProductStock(p);
      const nKey = p.name.trim().toLowerCase();
      const placed = placedById.get(p.id) ?? placedByName.get(nKey) ?? 0;
      const delivered =
        deliveredById.get(p.id) ?? deliveredByName.get(nKey) ?? 0;
      const totalStock = left + placed;
      const hasLowVariant =
        Array.isArray(p.variants) && p.variants.some((v) => Number(v.stock) < 3);
      const isLow = left < 3 || hasLowVariant;
      return {
        product: p,
        left,
        placed,
        delivered,
        totalStock,
        isLow,
      };
    });
  }, [products, ordersData]);

  const filteredStockRows = useMemo(() => {
    const base =
      graphFilter === "all"
        ? stockMetrics
        : stockMetrics.filter((r) => r.product.category === graphFilter);
    return [...base].sort((a, b) => {
      if (a.isLow !== b.isLow) return a.isLow ? -1 : 1;
      return a.left - b.left;
    });
  }, [stockMetrics, graphFilter]);

  const totalGraphUnits = filteredStockRows.reduce(
    (sum, r) => sum + r.left,
    0
  );
  const lowStockCount = filteredStockRows.filter((r) => r.isLow).length;
  const previewStockRows = filteredStockRows.slice(0, 8);

  const fullSheetRows = useMemo(() => {
    const q = sheetSearch.trim().toLowerCase();
    return filteredStockRows.filter((r) => {
      if (sheetLowOnly && !r.isLow) return false;
      if (!q) return true;
      return (
        r.product.name.toLowerCase().includes(q) ||
        getCategoryLabel(r.product.category).toLowerCase().includes(q) ||
        (r.product.sku || "").toLowerCase().includes(q)
      );
    });
  }, [filteredStockRows, sheetSearch, sheetLowOnly]);

  const exportStockCsv = () => {
    const header = [
      "S.No",
      "Category",
      "Product Name",
      "SKU",
      "Price (INR)",
      "Total Stock",
      "Orders Placed",
      "Delivered",
      "Left",
      "Status",
    ];
    const rows = fullSheetRows.map((r, i) => [
      String(i + 1),
      getCategoryLabel(r.product.category),
      r.product.name,
      r.product.sku || "",
      String(Number(r.product.price || 0)),
      String(r.totalStock),
      String(r.placed),
      String(r.delivered),
      String(r.left),
      r.left === 0 ? "OUT OF STOCK" : r.isLow ? "LOW STOCK" : "HEALTHY",
    ]);
    downloadStockCsv(
      `lenka-stock-sheet-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...rows]
    );
  };

  const visibleProducts = products.filter((p) => {
    const matchCat = listFilter === "all" || p.category === listFilter;
    const q = listSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.sku || "").toLowerCase().includes(q) ||
      (p.category || "").toLowerCase().includes(q) ||
      (p.subcategory || "").toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const inputCls =
    "w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2.5 text-xs text-[var(--admin-text)] outline-none transition focus:border-[var(--admin-accent)]";
  const labelCls =
    "mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]";

  return (
    <div className="space-y-6 text-[var(--admin-text)]">
      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-500">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* 1. Storefront Categories Visibility (ON/OFF) & Add New Category */}
      <div className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <FolderPlus className="h-4 w-4 text-[var(--admin-accent)]" />
              Storefront Categories (Show / Hide &amp; Master Tree)
            </h2>
            <p className="text-[11px] text-[var(--admin-muted)]">
              Turn any category OFF to hide it, or load all 12 Flipkart/Amazon-style departments in one click.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingMaster}
            onClick={handleLoadMasterCategories}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-500 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Layers className="h-3.5 w-3.5" />
            {loadingMaster ? "Loading..." : "Load All 12 Master Categories"}
          </button>
        </div>

        {catError && (
          <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-500">
            {catError}
          </p>
        )}

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {managedCategories.map((cat) => (
            <div
              key={cat.slug}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition ${
                cat.active
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "border-rose-500/35 bg-rose-500/10 opacity-85"
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-bold">
                  {cat.icon ? `${cat.icon} ` : ""}
                  {cat.label}
                </p>
                <p className="truncate text-[10px] text-[var(--admin-muted)]">
                  /{cat.slug}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleCategory(cat)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                    cat.active
                      ? "bg-emerald-500 text-white"
                      : "bg-rose-500 text-white"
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
                    className="cursor-pointer rounded-lg border border-rose-500/30 p-1 text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddCategory}
          className="flex flex-wrap items-center gap-2 border-t border-[var(--admin-border)] pt-3"
        >
          <input
            type="text"
            placeholder="New Category Name (e.g. Gift Hampers)"
            value={newCatTitle}
            onChange={(e) => setNewCatTitle(e.target.value)}
            required
            className={`${inputCls} min-w-[200px] flex-1`}
          />
          <input
            type="text"
            placeholder="Emoji (optional e.g. 🎁)"
            value={newCatIcon}
            onChange={(e) => setNewCatIcon(e.target.value)}
            className={`${inputCls} w-44`}
          />
          <button
            type="submit"
            disabled={catSaving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-4 py-2.5 text-xs font-bold text-[var(--admin-accent-text)] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {catSaving ? "Adding..." : "Add Category"}
          </button>
        </form>
      </div>

      {/* 2. Digital Stock Monitor (Excel-Style Table, Top 8 Preview + Full Sheet) */}
      <div className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <BarChart3 className="h-4 w-4 text-[var(--admin-accent)]" />
              Digital Stock Monitor
            </h2>
            <p className="text-[11px] text-[var(--admin-muted)]">
              Live Excel-style stock sheet. Red rows need restock (&lt; 3 units).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGraphFilter("all")}
              className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition ${
                graphFilter === "all"
                  ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                  : "border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]"
              }`}
            >
              All
            </button>
            {allCategorySlugs.map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => setGraphFilter(slug)}
                className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  graphFilter === slug
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                    : "border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]"
                }`}
              >
                {getCategoryLabel(slug)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3.5">
            <p className={labelCls}>Products</p>
            <p className="font-mono text-2xl font-bold">
              {String(filteredStockRows.length).padStart(2, "0")}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">
              Total Stock Units
            </p>
            <p className="font-mono text-2xl font-bold text-emerald-500">
              {String(totalGraphUnits).padStart(3, "0")}
            </p>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-500">
              Need Purchase (&lt; 3)
            </p>
            <p className="font-mono text-2xl font-bold text-rose-500">
              {String(lowStockCount).padStart(2, "0")}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[var(--admin-border)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[10.5px] uppercase tracking-wider text-[var(--admin-muted)]">
                <th className="px-3 py-2.5 font-bold">S.No</th>
                <th className="px-3 py-2.5 font-bold">Category</th>
                <th className="px-3 py-2.5 font-bold">Product Name</th>
                <th className="px-3 py-2.5 font-bold">Price</th>
                <th className="px-3 py-2.5 font-bold text-center">Stock</th>
                <th className="px-3 py-2.5 font-bold text-center">Orders Placed</th>
                <th className="px-3 py-2.5 font-bold text-center">Delivered</th>
                <th className="px-3 py-2.5 font-bold text-center">Left</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-border)]">
              {previewStockRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-3 py-6 text-center text-xs text-[var(--admin-muted)]"
                  >
                    No products found in this category.
                  </td>
                </tr>
              ) : (
                previewStockRows.map((row, idx) => (
                  <tr
                    key={row.product.id}
                    className={
                      row.isLow
                        ? "border-l-4 border-l-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                        : "hover:bg-[var(--admin-surface-2)]/60"
                    }
                  >
                    <td className="px-3 py-2.5 font-mono font-bold">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-[11px] opacity-85">
                      {getCategoryLabel(row.product.category)}
                    </td>
                    <td className="px-3 py-2.5 font-semibold">
                      <div className="flex items-center gap-2">
                        <span className="max-w-[210px] truncate">
                          {row.product.name}
                        </span>
                        {row.isLow && (
                          <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[9px] font-bold uppercase text-white">
                            {row.left === 0 ? "OUT" : "LOW"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold">
                      ₹{Number(row.product.price || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono">
                      {row.totalStock}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono">
                      {row.placed}
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono text-emerald-600 dark:text-emerald-400">
                      {row.delivered}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-center font-mono font-bold ${
                        row.isLow
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-[var(--admin-text)]"
                      }`}
                    >
                      {row.left}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-[var(--admin-muted)]">
            Showing top {previewStockRows.length} of {filteredStockRows.length}{" "}
            product(s) (low-stock items shown first).
          </p>
          <button
            type="button"
            onClick={() => setFullSheetOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-4 py-2 text-xs font-bold text-[var(--admin-accent-text)] transition hover:opacity-90"
          >
            View Full Stock Sheet ({filteredStockRows.length})
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 3. Full-Width Clean A-to-Z Add / Edit Product Form */}
      <form
        onSubmit={handleSaveProduct}
        className="space-y-5 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-border)] pb-3">
          <div>
            <h2 className="text-base font-bold">
              {editingId ? "Edit Product" : "Add New Product (Own Stock & 3D)"}
            </h2>
            <p className="text-[11px] text-[var(--admin-muted)]">
              Clean A-to-Z listing with unlimited photos, cascading Main → Subcategory, 3D model (.glb), variants &amp; shelf controls.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-500/30 px-3 py-1.5 text-xs font-bold text-rose-500"
            >
              <X className="h-3.5 w-3.5" /> Cancel Edit
            </button>
          )}
        </div>

        {/* Unlimited Multi-Image Uploader */}
        <div className="space-y-2.5">
          <label className={labelCls}>
            Product Photos ({images.length}) — Unlimited · First image is Cover / Shelf Photo
          </label>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={uploadingImgs}
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--admin-border-strong)] bg-[var(--admin-surface-2)] px-4 py-3.5 text-xs font-bold transition hover:border-[var(--admin-accent)] disabled:opacity-50"
            >
              {uploadingImgs ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4 text-[var(--admin-accent)]" />
              )}
              {uploadingImgs
                ? "Uploading Photos..."
                : "Upload Photos from Device (No Limit)"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageUpload}
              className="hidden"
            />
            <div className="flex gap-2">
              <input
                value={urlToAdd}
                onChange={(e) => setUrlToAdd(e.target.value)}
                placeholder="Or paste Image URL (https://...)"
                className={inputCls}
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 text-xs font-bold"
              >
                <ImagePlus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          {images.length > 0 && (
            <div className="flex flex-wrap gap-2.5 pt-1">
              {images.map((src, idx) => (
                <div
                  key={idx}
                  className={`group relative h-20 w-20 overflow-hidden rounded-xl border-2 bg-[var(--admin-surface-2)] p-0.5 ${
                    idx === 0
                      ? "border-emerald-500"
                      : "border-[var(--admin-border)]"
                  }`}
                >
                  <img
                    src={src}
                    alt=""
                    className="h-full w-full rounded-lg object-contain"
                  />
                  {idx === 0 ? (
                    <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-emerald-500 px-1.5 py-0.5 text-[8px] font-bold text-white">
                      <Star className="h-2.5 w-2.5 fill-current" /> MAIN
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAsMainImage(idx)}
                      className="absolute bottom-1 left-1 cursor-pointer rounded bg-black/70 px-1.5 py-0.5 text-[8px] font-bold text-white opacity-0 transition group-hover:opacity-100"
                    >
                      Set Main
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setImages((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute right-1 top-1 cursor-pointer rounded-full bg-rose-500 p-0.5 text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cascading Main Category -> Subcategory, Brand, SKU */}
        <div className="grid gap-3 border-t border-[var(--admin-border)] pt-4 sm:grid-cols-4">
          <div>
            <label className={labelCls}>Main Category</label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setSubcategory("");
              }}
              className={inputCls}
            >
              {formCategoryOptions.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label} {c.hidden ? "(Hidden)" : ""}
                </option>
              ))}
              <option value="__custom__">+ Custom Category...</option>
            </select>
          </div>
          {category === "__custom__" ? (
            <div>
              <label className={labelCls}>Custom Category Name</label>
              <input
                required
                value={customCategoryName}
                onChange={(e) => setCustomCategoryName(e.target.value)}
                placeholder="e.g. Home Decor"
                className={inputCls}
              />
            </div>
          ) : subOptions.length > 0 ? (
            <div>
              <label className={labelCls}>Subcategory</label>
              <select
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className={inputCls}
              >
                <option value="">General / All</option>
                {subOptions.map((sub) => (
                  <option key={sub.slug} value={sub.slug}>
                    {sub.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className={labelCls}>Subcategory</label>
              <input
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                placeholder="Optional subcategory"
                className={inputCls}
              />
            </div>
          )}
          <div>
            <label className={labelCls}>Brand</label>
            <input
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>SKU Code</label>
            <input
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="Optional (e.g. LS-101)"
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Product / Combo Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Premium Wireless Earbuds"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Short Tagline / Description</label>
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g. Deep Bass · 24H Battery"
              className={inputCls}
            />
          </div>
        </div>

        {/* Pricing, GST, Badge, Count */}
        <div className="grid gap-3 sm:grid-cols-5">
          <div>
            <label className={labelCls}>Selling Price (₹) *</label>
            <input
              required
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className={`${inputCls} font-bold`}
            />
          </div>
          <div>
            <label className={labelCls}>MRP (₹)</label>
            <input
              type="number"
              value={mrp}
              onChange={(e) => setMrp(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>GST Slab (%)</label>
            <select
              value={gstPercent}
              onChange={(e) => setGstPercent(e.target.value)}
              className={inputCls}
            >
              {GST_OPTIONS.map((g) => (
                <option key={g} value={String(g)}>
                  {g}% GST
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Badge</label>
            <input
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="POPULAR / NEW"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Count / Pack Info</label>
            <input
              value={itemCount}
              onChange={(e) => setItemCount(e.target.value)}
              placeholder="e.g. 36 Items"
              className={inputCls}
            />
          </div>
        </div>

        {formDiscount > 0 && (
          <p className="inline-block rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-500">
            Customer sees {formDiscount}% OFF (₹{formMrp} → ₹{formPrice})
          </p>
        )}

        {/* Shipping & Policies */}
        <div className="grid gap-3 border-t border-[var(--admin-border)] pt-4 sm:grid-cols-4">
          <div>
            <label className={labelCls}>Weight</label>
            <input
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="e.g. 400g"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Dimensions</label>
            <input
              value={dimensions}
              onChange={(e) => setDimensions(e.target.value)}
              placeholder="15 × 10 × 6 cm"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Warranty</label>
            <input
              value={warranty}
              onChange={(e) => setWarranty(e.target.value)}
              placeholder="6 Months / 1 Year"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Return Policy</label>
            <select
              value={returnPolicy}
              onChange={(e) => setReturnPolicy(e.target.value)}
              className={inputCls}
            >
              {RETURN_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Variants (Quick Sizes + Quick Colours + Custom Stock) */}
        <div className="space-y-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-4">
          <p className="text-xs font-bold">
            Sizes, Colours &amp; Stock Quantity
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className={labelCls}>Quick Sizes</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SIZES.map((sz) => {
                  const active = variants.some((v) => v.label === sz);
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => toggleVariantOption(sz)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                        active
                          ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                          : "border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)]"
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className={labelCls}>Quick Colours</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_COLOURS.map((col) => {
                  const active = variants.some((v) => v.label === col);
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => toggleVariantOption(col)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                        active
                          ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                          : "border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)]"
                      }`}
                    >
                      {col}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Custom (e.g. Black - L or 128GB)"
              value={customVariantLabel}
              onChange={(e) => setCustomVariantLabel(e.target.value)}
              className={inputCls}
            />
            <input
              type="number"
              min={0}
              placeholder="Qty"
              value={customVariantStock}
              onChange={(e) => setCustomVariantStock(e.target.value)}
              className={`${inputCls} w-24`}
            />
            <button
              type="button"
              onClick={addCustomVariant}
              className="shrink-0 cursor-pointer rounded-xl bg-[var(--admin-accent)] px-4 text-xs font-bold text-[var(--admin-accent-text)]"
            >
              + Add
            </button>
          </div>

          {variants.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {variants.map((v) => (
                <div
                  key={v.label}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-3 py-1.5"
                >
                  <span className="text-xs font-bold">{v.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-[var(--admin-muted)]">
                      Qty:
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={v.stock}
                      onChange={(e) =>
                        updateVariantStock(v.label, e.target.value)
                      }
                      className="w-14 rounded border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-0.5 text-xs outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => toggleVariantOption(v.label)}
                      className="cursor-pointer text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Highlights, Combo Contents & In The Box */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Key Highlights (1 per line)</label>
            <textarea
              rows={3}
              value={highlightsText}
              onChange={(e) => setHighlightsText(e.target.value)}
              placeholder={"100% Original Quality\nFast Charging"}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              Combo Contents (1 item per line — optional)
            </label>
            <textarea
              rows={3}
              value={itemsText}
              onChange={(e) => setItemsText(e.target.value)}
              placeholder="List items inside combo pack..."
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>In The Box</label>
          <input
            value={inTheBox}
            onChange={(e) => setInTheBox(e.target.value)}
            placeholder="e.g. 1× Earbuds, 1× Charging Case, 1× Cable"
            className={inputCls}
          />
        </div>

        {/* 3D Model (.glb / .gltf / .fbx / .obj) Upload via Cloudinary */}
        <div className="space-y-2.5 rounded-xl border border-[#E5E5E7] bg-[#F4F4F5] p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#111111]">
              <Box className="h-4 w-4" />
              3D Model File (.glb / .gltf / .fbx / .obj — Optional)
            </p>
            {model3dUrl && (
              <button
                type="button"
                onClick={() => setModel3dUrl("")}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-rose-500 hover:underline"
              >
                <X className="h-3 w-3" /> Remove
              </button>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D4D4D8] bg-[#FFFFFF] px-4 py-2.5 text-xs font-bold text-[#111111] hover:border-[#111111]">
              <Upload className="h-4 w-4 text-[#111111]" />
              <span>
                {modelUploading
                  ? `Uploading 3D Model... ${modelUploadPct}%`
                  : model3dUrl
                  ? "Replace 3D Model (.glb)"
                  : "Upload 3D Model (.glb, .fbx, .obj)"}
              </span>
              <input
                type="file"
                accept=".glb,.gltf,.fbx,.obj"
                onChange={handleModelUpload}
                disabled={modelUploading}
                className="hidden"
              />
            </label>
            <input
              type="text"
              placeholder="3D Model URL (auto-filled after upload)"
              value={model3dUrl}
              onChange={(e) => setModel3dUrl(e.target.value)}
              className={inputCls}
            />
          </div>

          {modelUploading && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--admin-surface)]">
              <div
                className="h-full rounded-full bg-[#111111] transition-all"
                style={{ width: `${modelUploadPct}%` }}
              />
            </div>
          )}
          {modelUploadError && (
            <p className="text-[11px] font-semibold text-rose-500">
              {modelUploadError}
            </p>
          )}
        </div>

        {/* Toggles & Publish */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--admin-border)] pt-4">
          <div className="flex flex-wrap gap-4 text-xs font-semibold">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showOnShelf}
                onChange={(e) => setShowOnShelf(e.target.checked)}
              />
              <BookOpen className="h-3.5 w-3.5 text-emerald-500" />
              Show on New Launch Shelf
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              Live on Website
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={freeShipping}
                onChange={(e) => setFreeShipping(e.target.checked)}
              />
              Free Shipping
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={codAvailable}
                onChange={(e) => setCodAvailable(e.target.checked)}
              />
              COD Available
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
              />
              Featured
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={newArrival}
                onChange={(e) => setNewArrival(e.target.checked)}
              />
              New Arrival
            </label>
          </div>

          <button
            type="submit"
            disabled={saving || modelUploading || uploadingImgs}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--admin-accent)] px-6 py-3 text-xs font-bold text-[var(--admin-accent-text)] hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {saving
              ? "Saving..."
              : uploadingImgs
              ? "Uploading Photos..."
              : modelUploading
              ? `Uploading 3D (${modelUploadPct}%)...`
              : editingId
              ? "Update Product"
              : "Publish Product Live"}
          </button>
        </div>
      </form>

      {/* 4. FULL-WIDTH PRODUCTS LIST BELOW */}
      <div className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold">
            Own-Stock Products ({visibleProducts.length})
          </h3>
          <div className="relative min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Search products..."
              className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] py-2 pl-8 pr-3 text-xs outline-none"
            />
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setListFilter("all")}
            className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              listFilter === "all"
                ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                : "border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]"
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
                className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  listFilter === slug
                    ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                    : "border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]"
                }`}
              >
                {getCategoryLabel(slug)} ({count})
              </button>
            );
          })}
        </div>

        {visibleProducts.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--admin-muted)]">
            <Package className="mx-auto mb-2 h-6 w-6 opacity-40" />
            No products in this category yet.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visibleProducts.map((p) => {
              const hasLowStock =
                Array.isArray(p.variants) && p.variants.some((v) => v.stock < 3);
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={p.images?.[0] || "/images/new-launch.png"}
                      alt={p.name}
                      className="h-14 w-14 shrink-0 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] object-contain p-0.5"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-accent)]">
                          {getCategoryLabel(p.category)}
                          {p.subcategory ? ` → ${p.subcategory}` : ""}
                        </span>
                        {p.showOnShelf && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold text-emerald-500">
                            New Launch
                          </span>
                        )}
                        {p.model3dUrl && (
                          <span className="rounded-full border border-[#D4D4D8] bg-[#F4F4F5] px-2 py-0.5 text-[9px] font-bold text-[#111111]">
                            3D Model
                          </span>
                        )}
                        {hasLowStock && (
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[9px] font-bold text-rose-500">
                            Low Stock
                          </span>
                        )}
                      </div>
                      <p className="truncate text-sm font-bold">{p.name}</p>
                      <p className="text-[11px] text-[var(--admin-muted)]">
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

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleProductActive(p)}
                      title={p.active === false ? "Show Live" : "Hide Product"}
                      className={`cursor-pointer rounded-lg border p-1.5 ${
                        p.active === false
                          ? "border-rose-500/35 bg-rose-500/10 text-rose-500"
                          : "border-emerald-500/35 bg-emerald-500/10 text-emerald-500"
                      }`}
                    >
                      {p.active === false ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleShowOnShelf(p)}
                      title={
                        p.showOnShelf
                          ? "Remove from New Launch Shelf"
                          : "Show on New Launch Shelf"
                      }
                      className={`cursor-pointer rounded-lg border p-1.5 ${
                        p.showOnShelf
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-500"
                          : "border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)]"
                      }`}
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReviewProduct({ id: p.id, name: p.name })
                      }
                      title="Reviews"
                      className="cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] p-1.5 text-sky-500"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      title="Edit"
                      className="cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] p-1.5"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p.id)}
                      title="Delete"
                      className="cursor-pointer rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dedicated Full Stock Sheet Modal */}
      {fullSheetOpen && (
        <div
          onClick={() => setFullSheetOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-border)] p-4 sm:p-5">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <BarChart3 className="h-4 w-4 text-[var(--admin-accent)]" />
                  Full Digital Stock Sheet ({fullSheetRows.length} Products)
                </h3>
                <p className="text-[11px] text-[var(--admin-muted)]">
                  Complete live inventory ledger. Red rows highlight items below 3 units.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exportStockCsv}
                  disabled={fullSheetRows.length === 0}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-3.5 py-2 text-xs font-bold text-[var(--admin-accent-text)] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" /> Export Excel / CSV
                </button>
                <button
                  type="button"
                  onClick={() => setFullSheetOpen(false)}
                  className="cursor-pointer rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-2 text-[var(--admin-text)] hover:border-rose-500/40 hover:text-rose-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-3 border-b border-[var(--admin-border)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
                  <input
                    value={sheetSearch}
                    onChange={(e) => setSheetSearch(e.target.value)}
                    placeholder="Search product name, category, or SKU..."
                    className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] py-2 pl-8 pr-3 text-xs outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSheetLowOnly((v) => !v)}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    sheetLowOnly
                      ? "border-rose-500 bg-rose-600 text-white"
                      : "border-rose-500/35 bg-rose-500/10 text-rose-500"
                  }`}
                >
                  Low Stock Only ({lowStockCount})
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setGraphFilter("all")}
                  className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    graphFilter === "all"
                      ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                      : "border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]"
                  }`}
                >
                  All
                </button>
                {allCategorySlugs.map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setGraphFilter(slug)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition ${
                      graphFilter === slug
                        ? "bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
                        : "border border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-muted)]"
                    }`}
                  >
                    {getCategoryLabel(slug)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-[var(--admin-surface-2)] text-[10.5px] uppercase tracking-wider text-[var(--admin-muted)]">
                  <tr className="border-b border-[var(--admin-border)]">
                    <th className="px-3 py-2.5 font-bold">S.No</th>
                    <th className="px-3 py-2.5 font-bold">Category</th>
                    <th className="px-3 py-2.5 font-bold">Product Name</th>
                    <th className="px-3 py-2.5 font-bold">Price</th>
                    <th className="px-3 py-2.5 font-bold text-center">Stock</th>
                    <th className="px-3 py-2.5 font-bold text-center">Orders Placed</th>
                    <th className="px-3 py-2.5 font-bold text-center">Delivered</th>
                    <th className="px-3 py-2.5 font-bold text-center">Left</th>
                    <th className="px-3 py-2.5 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--admin-border)]">
                  {fullSheetRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-3 py-8 text-center text-xs text-[var(--admin-muted)]"
                      >
                        No matching products found.
                      </td>
                    </tr>
                  ) : (
                    fullSheetRows.map((row, idx) => (
                      <tr
                        key={row.product.id}
                        className={
                          row.isLow
                            ? "border-l-4 border-l-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                            : "hover:bg-[var(--admin-surface-2)]/60"
                        }
                      >
                        <td className="px-3 py-2.5 font-mono font-bold">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-[11px] opacity-85">
                          {getCategoryLabel(row.product.category)}
                        </td>
                        <td className="px-3 py-2.5 font-semibold">
                          {row.product.name}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold">
                          ₹
                          {Number(row.product.price || 0).toLocaleString(
                            "en-IN"
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono">
                          {row.totalStock}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono">
                          {row.placed}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono text-emerald-600 dark:text-emerald-400">
                          {row.delivered}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-bold">
                          {row.left}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              row.left === 0
                                ? "bg-rose-600 text-white"
                                : row.isLow
                                ? "bg-rose-500/20 text-rose-600 dark:text-rose-300"
                                : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {row.left === 0
                              ? "OUT OF STOCK"
                              : row.isLow
                              ? "LOW STOCK"
                              : "OK"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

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
