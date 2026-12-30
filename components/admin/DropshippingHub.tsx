"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import {
  AlertTriangle,
  BookOpen,
  Box,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderPlus,
  ImagePlus,
  Layers,
  Package,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  MASTER_CATEGORIES,
  findMainCategory,
  getSubcategoriesFor,
  slugifyCategory,
} from "@/data/masterCategories";
import { exportStyledExcel } from "@/lib/exportStyledExcel";
import { adminDb } from "@/lib/firebase";

const CLOUDINARY_CLOUD_NAME = "vn9omrij";
const CLOUDINARY_UPLOAD_PRESET = "lenka_3d_models";

interface DropshipCategory {
  name: string;
  slug: string;
  active: boolean;
  icon?: string | null;
}

interface ProductVariant {
  label: string;
  size?: string;
  price?: number;
  mrp?: number;
  stock: number;
  color?: string;
  image?: string;
}

interface StoreProduct {
  id: string;
  name?: string;
  title?: string;
  subtitle?: string;
  brand?: string;
  sku?: string;
  productType?: string;
  category?: string;
  subcategory?: string;
  price?: number;
  salePrice?: number;
  comparePrice?: number;
  gstPercent?: number;
  stock?: number;
  stockStatus?: string;
  weight?: string;
  dimensions?: string;
  warranty?: string;
  returnPolicy?: string;
  codAvailable?: boolean;
  freeShipping?: boolean;
  featured?: boolean;
  newArrival?: boolean;
  showOnShelf?: boolean;
  model3dUrl?: string | null;
  highlights?: string[];
  inTheBox?: string;
  variants?: ProductVariant[];
  description?: string;
  image?: string;
  images?: string[];
  active?: boolean;
  fulfillmentType?: "NORMAL" | "DROPSHIP" | string;
  supplierPlatform?: string;
  supplierUrl?: string;
  supplierCost?: number;
  estimatedShipDays?: string;
  lastCheckedAt?: string;
  serialCode?: string;
  createdAt?: unknown;
}

const DEFAULT_DS_CATEGORIES: Record<string, DropshipCategory> =
  MASTER_CATEGORIES.reduce<Record<string, DropshipCategory>>((acc, cat) => {
    acc[cat.slug] = {
      name: cat.name,
      slug: cat.slug,
      active: true,
      icon: cat.icon,
    };
    return acc;
  }, {});

const PLATFORM_SUGGESTIONS = [
  "Meesho",
  "GlowRoad",
  "IndiaMART",
  "Amazon",
  "Flipkart",
  "CJ Dropshipping",
  "DeoDap",
  "Kakiso",
  "JvecomB2B",
  "Bhunel.com",
  "UniqueBazar",
  "ResellSetu",
  "Local Wholesale",
];

const ADD_PLATFORM_OPTION_VALUE = "__ADD_NEW_PLATFORM__";

function mergePlatforms(...lists: (readonly string[])[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const list of lists) {
    for (const raw of list) {
      const clean = raw.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    }
  }
  return result;
}

const COLOR_SUGGESTIONS = [
  "Black",
  "White",
  "Red",
  "Blue",
  "Navy",
  "Green",
  "Grey",
  "Brown",
  "Beige",
  "Yellow",
  "Pink",
  "Maroon",
  "Purple",
  "Gold",
  "Silver",
];

const CLOTHING_SIZE_PRESETS = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "Free Size"];
const SHOE_SIZE_PRESETS = ["5", "6", "7", "8", "9", "10", "11"];

const PRODUCT_TYPES = [
  "Physical",
  "Gadget",
  "Fashion",
  "Accessory",
  "Home & Living",
  "Combo / Bundle",
];

const RETURN_OPTIONS = [
  "7-Day Replacement",
  "7-Day Easy Return",
  "3-Day Damaged Only",
  "No Returns",
];

const GST_OPTIONS = [0, 5, 12, 18, 28];

function daysAgo(iso?: string): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor(ms / 86400000));
}

function getVariantColor(v: ProductVariant): string {
  return (v.color || "").trim();
}

function getVariantSize(v: ProductVariant): string {
  if (v.size && v.size.trim()) return v.size.trim();
  const raw = (v.label || "").trim();
  const color = getVariantColor(v);
  if (color && raw.includes("/")) {
    const parts = raw
      .split("/")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      if (parts[0].toLowerCase() === color.toLowerCase()) {
        return parts.slice(1).join(" / ");
      }
      if (parts[parts.length - 1].toLowerCase() === color.toLowerCase()) {
        return parts.slice(0, -1).join(" / ");
      }
    }
  }
  return raw;
}

function sanitizeVariant(v: ProductVariant): ProductVariant {
  const clean: ProductVariant = {
    label: String(v.label || v.size || "").trim(),
    stock: Number(v.stock) || 0,
  };
  if (v.size && v.size.trim()) {
    clean.size = v.size.trim();
  }
  if (v.price !== undefined && Number(v.price) > 0) {
    clean.price = Number(v.price);
  }
  if (v.mrp !== undefined && Number(v.mrp) > 0) {
    clean.mrp = Number(v.mrp);
  }
  if (v.color && v.color.trim()) {
    clean.color = v.color.trim();
  }
  if (v.image && v.image.trim()) {
    clean.image = v.image.trim();
  }
  return clean;
}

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

function compressImageToDataUrl(
  file: File,
  maxSize = 780,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not available."));
          return;
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function DropshippingHub() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [categories, setCategories] = useState<Record<string, DropshipCategory>>(
    DEFAULT_DS_CATEGORIES
  );

  const [newCatName, setNewCatName] = useState("");
  const [newCatIcon, setNewCatIcon] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingImgs, setUploadingImgs] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [loadingMaster, setLoadingMaster] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  // Sheet Filters & Selection
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // A-to-Z Product Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [brand, setBrand] = useState("LENKA STORES");
  const [sku, setSku] = useState("");
  const [productType, setProductType] = useState("Physical");
  const [category, setCategory] = useState("fashion");
  const [subcategory, setSubcategory] = useState("t-shirts");

  // Multi-Image Gallery State (Unlimited via Cloudinary)
  const [images, setImages] = useState<string[]>([]);
  const [urlToAdd, setUrlToAdd] = useState("");

  // 3D Model State (Cloudinary)
  const [model3dUrl, setModel3dUrl] = useState("");
  const [modelUploading, setModelUploading] = useState(false);
  const [modelUploadPct, setModelUploadPct] = useState(0);
  const [modelUploadError, setModelUploadError] = useState("");
  const [showOnShelf, setShowOnShelf] = useState(false);

  // Private Sourcing & Pricing State
  const [supplierPlatform, setSupplierPlatform] = useState("");
  const [customPlatforms, setCustomPlatforms] = useState<string[]>([]);
  const [showAddPlatform, setShowAddPlatform] = useState(false);
  const [newPlatformName, setNewPlatformName] = useState("");
  const [savingPlatform, setSavingPlatform] = useState(false);
  const [supplierUrl, setSupplierUrl] = useState("");
  const [supplierCost, setSupplierCost] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [comparePrice, setComparePrice] = useState("");
  const [gstPercent, setGstPercent] = useState("0");

  // Inventory & Shipping State
  const [stockQty, setStockQty] = useState("25");
  const [stockStatus, setStockStatus] = useState("IN_STOCK");
  const [weight, setWeight] = useState("");
  const [dimensions, setDimensions] = useState("");
  const [shipDays, setShipDays] = useState("5–8 Days");
  const [warranty, setWarranty] = useState("No Warranty");
  const [returnPolicy, setReturnPolicy] = useState("7-Day Replacement");
  const [codAvailable, setCodAvailable] = useState(false);
  const [freeShipping, setFreeShipping] = useState(true);

  // Big-Company Color × Size Matrix Variant Builder State
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [varColor, setVarColor] = useState("");
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [customSizesText, setCustomSizesText] = useState("");
  const [varPrice, setVarPrice] = useState("");
  const [varMrp, setVarMrp] = useState("");
  const [varStock, setVarStock] = useState("10");
  const [varImage, setVarImage] = useState("");

  // Content & Badges
  const [highlightsText, setHighlightsText] = useState("");
  const [inTheBox, setInTheBox] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [newArrival, setNewArrival] = useState(true);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  useEffect(() => {
    const unsubCats = onSnapshot(
      doc(adminDb, "stats", "dropship_categories"),
      (snap) => {
        if (snap.exists()) {
          const items = snap.data()?.items as
            | Record<string, DropshipCategory>
            | undefined;
          if (items && typeof items === "object") {
            setCategories(items);
          }
        }
      }
    );

    const unsubPlatforms = onSnapshot(
      doc(adminDb, "settings", "dropship_platforms"),
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data()?.platforms;
          if (Array.isArray(raw)) {
            setCustomPlatforms(
              mergePlatforms(
                raw.filter((item): item is string => typeof item === "string")
              )
            );
          }
        }
      }
    );

    const unsubProducts = onSnapshot(
      collection(adminDb, "products"),
      (snap) => {
        const list: StoreProduct[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StoreProduct, "id">),
        }));
        setProducts(list);
      }
    );

    return () => {
      unsubCats();
      unsubPlatforms();
      unsubProducts();
    };
  }, []);

  const availableSubcategories = useMemo(
    () => getSubcategoriesFor(category),
    [category]
  );

  const handleMainCategoryChange = (nextSlug: string) => {
    setCategory(nextSlug);
    const subs = getSubcategoriesFor(nextSlug);
    setSubcategory(subs.length > 0 ? subs[0].slug : "");
  };

  const dropshipProducts = useMemo(
    () =>
      products.filter(
        (p) => (p.fulfillmentType || "").toUpperCase() === "DROPSHIP"
      ),
    [products]
  );

  const filteredDropship = useMemo(() => {
    return dropshipProducts.filter((p) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        (p.name || p.title || "").toLowerCase().includes(q) ||
        (p.sku || "").toLowerCase().includes(q) ||
        (p.supplierPlatform || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q) ||
        (p.subcategory || "").toLowerCase().includes(q) ||
        (p.productType || "").toLowerCase().includes(q) ||
        (p.serialCode || "").toLowerCase().includes(q);
      const matchPlatform =
        platformFilter === "ALL" ||
        (p.supplierPlatform || "Manual") === platformFilter;
      const matchCat =
        categoryFilter === "ALL" || (p.category || "") === categoryFilter;
      return matchSearch && matchPlatform && matchCat;
    });
  }, [dropshipProducts, search, platformFilter, categoryFilter]);

  const platformOptions = useMemo(() => {
    const fromProducts = dropshipProducts
      .map((p) => p.supplierPlatform || "")
      .filter(Boolean);
    return mergePlatforms(
      PLATFORM_SUGGESTIONS,
      customPlatforms,
      fromProducts,
      supplierPlatform ? [supplierPlatform] : []
    );
  }, [customPlatforms, dropshipProducts, supplierPlatform]);

  const selectPlatformValue = useMemo(() => {
    const trimmed = supplierPlatform.trim();
    if (!trimmed) return "";
    const match = platformOptions.find(
      (pl) => pl.toLowerCase() === trimmed.toLowerCase()
    );
    return match || trimmed;
  }, [supplierPlatform, platformOptions]);

  // Group variants by Colour so admin edits cleanly (Black -> S, M, L, XL)
  const variantGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        displayName: string;
        isNoColor: boolean;
        image?: string;
        items: { variant: ProductVariant; index: number }[];
      }
    >();

    variants.forEach((variant, index) => {
      const col = getVariantColor(variant);
      const key = col ? col.toLowerCase() : "__standard__";
      const existing = map.get(key);
      if (existing) {
        existing.items.push({ variant, index });
        if (!existing.image && variant.image) existing.image = variant.image;
      } else {
        map.set(key, {
          key,
          displayName: col || "Standard / General",
          isNoColor: !col,
          image: variant.image,
          items: [{ variant, index }],
        });
      }
    });

    return Array.from(map.values());
  }, [variants]);

  const summary = useMemo(() => {
    const live = dropshipProducts.filter((p) => p.active !== false).length;
    const lowMargin = dropshipProducts.filter((p) => {
      const sell = Number(p.salePrice ?? p.price ?? 0);
      const cost = Number(p.supplierCost ?? 0);
      if (sell <= 0 || cost <= 0) return false;
      const profit = sell - cost;
      const margin = (profit / sell) * 100;
      return profit < 100 || margin < 15;
    }).length;
    const avgProfit =
      dropshipProducts.length > 0
        ? Math.round(
            dropshipProducts.reduce((s, p) => {
              const sell = Number(p.salePrice ?? p.price ?? 0);
              const cost = Number(p.supplierCost ?? 0);
              return s + (sell - cost);
            }, 0) / dropshipProducts.length
          )
        : 0;
    return { total: dropshipProducts.length, live, lowMargin, avgProfit };
  }, [dropshipProducts]);

  const formCost = Number(supplierCost) || 0;
  const formSell = Number(sellingPrice) || 0;
  const formMrp = Number(comparePrice) || 0;
  const formProfit = formSell - formCost;
  const formMargin = formSell > 0 ? Math.round((formProfit / formSell) * 100) : 0;
  const formDiscount =
    formMrp > formSell && formSell > 0
      ? Math.round(((formMrp - formSell) / formMrp) * 100)
      : 0;

  const approxInlineImagesKb = Math.round(
    images.reduce(
      (sum, img) => sum + (img.startsWith("data:") ? img.length * 0.75 : 0),
      0
    ) / 1024
  );

  const handleFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingImgs(true);
    setError("");
    try {
      const uploadedUrls: string[] = [];
      let fallbackCount = 0;

      for (const file of files) {
        try {
          const url = await uploadImageToCloudinary(file);
          uploadedUrls.push(url);
        } catch {
          const dataUrl = await compressImageToDataUrl(file, 780, 0.72);
          uploadedUrls.push(dataUrl);
          fallbackCount++;
        }
      }

      setImages((prev) => [...prev, ...uploadedUrls]);
      if (fallbackCount > 0) {
        showToast(
          `${uploadedUrls.length} image(s) added (${fallbackCount} saved inline — keep under 850 KB).`
        );
      } else {
        showToast(`${uploadedUrls.length} image(s) uploaded to cloud!`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingImgs(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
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
        "3D file must be under 10 MB (Cloudinary free limit)."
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
          showToast("3D model uploaded!");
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

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const togglePresetSize = (size: string) => {
    setSelectedSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  // Pending sizes count (selected preset chips + comma-separated custom sizes)
  const pendingSizes = useMemo(() => {
    const customList = customSizesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const s of [...selectedSizes, ...customList]) {
      const k = s.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        merged.push(s);
      }
    }
    return merged;
  }, [selectedSizes, customSizesText]);

  const handleGenerateMatrixVariants = () => {
    if (pendingSizes.length === 0) {
      setError("Pick at least one size chip or type custom sizes (e.g. S, M, L).");
      return;
    }
    setError("");
    const colorClean = varColor.trim();
    const batchPrice = varPrice.trim() ? Number(varPrice) : undefined;
    const batchMrp = varMrp.trim() ? Number(varMrp) : undefined;
    const batchStock = Number(varStock) || 0;
    const batchImg = varImage.trim() || undefined;

    setVariants((prev) => {
      const existingKeys = new Set(
        prev.map(
          (v) =>
            `${getVariantColor(v).toLowerCase()}::${getVariantSize(v).toLowerCase()}`
        )
      );
      const nextToAdd: ProductVariant[] = [];
      let skipped = 0;
      for (const s of pendingSizes) {
        const pairKey = `${colorClean.toLowerCase()}::${s.toLowerCase()}`;
        if (existingKeys.has(pairKey)) {
          skipped++;
          continue;
        }
        existingKeys.add(pairKey);
        nextToAdd.push(
          sanitizeVariant({
            label: s,
            size: s,
            color: colorClean || undefined,
            price: batchPrice,
            mrp: batchMrp,
            stock: batchStock,
            image: batchImg,
          })
        );
      }
      if (nextToAdd.length > 0) {
        showToast(
          `Added ${nextToAdd.length} variant(s)${
            colorClean ? ` for ${colorClean}` : ""
          }${skipped > 0 ? ` (${skipped} duplicate skipped)` : ""}!`
        );
      } else {
        showToast("All selected Colour + Size combos already exist.");
      }
      return [...prev, ...nextToAdd];
    });

    setSelectedSizes([]);
    setCustomSizesText("");
  };

  const updateVariantField = (
    idx: number,
    patch: Partial<ProductVariant>
  ) => {
    setVariants((prev) =>
      prev.map((v, i) => (i === idx ? sanitizeVariant({ ...v, ...patch }) : v))
    );
  };

  const updateColorGroupPhoto = (groupKey: string, newImage: string) => {
    setVariants((prev) =>
      prev.map((v) => {
        const col = getVariantColor(v);
        const key = col ? col.toLowerCase() : "__standard__";
        if (key !== groupKey) return v;
        return sanitizeVariant({ ...v, image: newImage || undefined });
      })
    );
  };

  const applyPriceToGroup = (groupKey: string, priceVal: number) => {
    if (!priceVal || priceVal <= 0) return;
    setVariants((prev) =>
      prev.map((v) => {
        const col = getVariantColor(v);
        const key = col ? col.toLowerCase() : "__standard__";
        if (key !== groupKey) return v;
        return sanitizeVariant({ ...v, price: priceVal });
      })
    );
    showToast(`Applied ₹${priceVal} to all sizes in this colour!`);
  };

  const removeColorGroup = (groupKey: string) => {
    setVariants((prev) =>
      prev.filter((v) => {
        const col = getVariantColor(v);
        const key = col ? col.toLowerCase() : "__standard__";
        return key !== groupKey;
      })
    );
  };

  const removeVariant = (idx: number) => {
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleLoadMasterCategories = async () => {
    setLoadingMaster(true);
    setError("");
    try {
      const merged: Record<string, DropshipCategory> = { ...categories };
      MASTER_CATEGORIES.forEach((cat) => {
        if (!merged[cat.slug]) {
          merged[cat.slug] = {
            name: cat.name,
            slug: cat.slug,
            active: true,
            icon: cat.icon,
          };
        }
      });
      await setDoc(doc(adminDb, "stats", "dropship_categories"), {
        items: merged,
        updatedAt: serverTimestamp(),
      });
      setCategories(merged);
      showToast("All 12 Master E-Commerce Categories loaded!");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load master categories."
      );
    } finally {
      setLoadingMaster(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCatName.trim();
    if (!clean) return;
    const slug = slugifyCategory(clean);
    if (!slug) return;
    try {
      const next: Record<string, DropshipCategory> = {
        ...categories,
        [slug]: {
          name: clean,
          slug,
          active: true,
          icon: newCatIcon.trim() || null,
        },
      };
      await setDoc(doc(adminDb, "stats", "dropship_categories"), {
        items: next,
        updatedAt: serverTimestamp(),
      });
      setCategories(next);
      setNewCatName("");
      setNewCatIcon("");
      handleMainCategoryChange(slug);
      showToast(`Category "${clean}" added.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add category.");
    }
  };

  const handleToggleCategory = async (slug: string) => {
    const cur = categories[slug];
    if (!cur) return;
    const nextActive = !cur.active;
    try {
      const next: Record<string, DropshipCategory> = {
        ...categories,
        [slug]: { ...cur, active: nextActive },
      };
      await setDoc(doc(adminDb, "stats", "dropship_categories"), {
        items: next,
        updatedAt: serverTimestamp(),
      });
      setCategories(next);
      showToast(
        `${cur.name} is now ${nextActive ? "ON (Live)" : "OFF (Hidden)"}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Category update failed.");
    }
  };

  const handleDeleteCategory = async (slug: string) => {
    const copy: Record<string, DropshipCategory> = { ...categories };
    delete copy[slug];
    try {
      await setDoc(doc(adminDb, "stats", "dropship_categories"), {
        items: copy,
        updatedAt: serverTimestamp(),
      });
      setCategories(copy);
      if (category === slug) {
        const remaining = Object.keys(copy);
        if (remaining.length > 0) {
          handleMainCategoryChange(remaining[0]);
        }
      }
      if (categoryFilter === slug) {
        setCategoryFilter("ALL");
      }
      showToast("Category permanently deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleSaveCustomPlatform = async () => {
    const clean = newPlatformName.trim();
    if (!clean) {
      setError("Enter a platform name (e.g. Baapstore, Shop101).");
      return;
    }
    const existing = mergePlatforms(PLATFORM_SUGGESTIONS, customPlatforms).find(
      (pl) => pl.toLowerCase() === clean.toLowerCase()
    );
    if (existing) {
      setSupplierPlatform(existing);
      setNewPlatformName("");
      setShowAddPlatform(false);
      setError("");
      showToast(`"${existing}" is already in the list and selected.`);
      return;
    }
    setSavingPlatform(true);
    setError("");
    try {
      const nextCustom = mergePlatforms(customPlatforms, [clean]);
      await setDoc(
        doc(adminDb, "settings", "dropship_platforms"),
        {
          platforms: nextCustom,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setCustomPlatforms(nextCustom);
      setSupplierPlatform(clean);
      setNewPlatformName("");
      setShowAddPlatform(false);
      showToast(`Platform "${clean}" saved & selected!`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save custom platform."
      );
    } finally {
      setSavingPlatform(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setSubtitle("");
    setBrand("LENKA STORES");
    setSku("");
    setProductType("Physical");
    setImages([]);
    setUrlToAdd("");
    setModel3dUrl("");
    setModelUploading(false);
    setModelUploadPct(0);
    setModelUploadError("");
    setShowOnShelf(false);
    setSupplierPlatform("");
    setShowAddPlatform(false);
    setNewPlatformName("");
    setSupplierUrl("");
    setSupplierCost("");
    setSellingPrice("");
    setComparePrice("");
    setGstPercent("0");
    setStockQty("25");
    setStockStatus("IN_STOCK");
    setWeight("");
    setDimensions("");
    setShipDays("5–8 Days");
    setWarranty("No Warranty");
    setReturnPolicy("7-Day Replacement");
    setCodAvailable(false);
    setFreeShipping(true);
    setVariants([]);
    setVarColor("");
    setSelectedSizes([]);
    setCustomSizesText("");
    setVarPrice("");
    setVarMrp("");
    setVarStock("10");
    setVarImage("");
    setHighlightsText("");
    setInTheBox("");
    setDescription("");
    setIsActive(true);
    setFeatured(false);
    setNewArrival(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sellingPrice || modelUploading) {
      setError("Product name & selling price are required.");
      return;
    }
    if (approxInlineImagesKb > 850) {
      setError(
        `Inline images size is too large (~${approxInlineImagesKb} KB). Remove old inline photos and re-upload so they store on Cloudinary with no size limit.`
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      const sell = Number(sellingPrice) || 0;
      const cost = Number(supplierCost) || 0;
      const highlights = highlightsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const nextCode = `DS${String(dropshipProducts.length + 1).padStart(
        2,
        "0"
      )}`;
      const cleanVariants = variants
        .filter((v) => (v.label || v.size || "").trim())
        .map(sanitizeVariant);

      const payload = {
        name: name.trim(),
        title: name.trim(),
        subtitle: subtitle.trim(),
        brand: brand.trim() || "LENKA STORES",
        sku: sku.trim() || `LS-${nextCode}`,
        productType: productType.trim() || "Physical",
        category,
        subcategory: subcategory.trim(),
        price: sell,
        salePrice: sell,
        mrp: Number(comparePrice) || sell,
        comparePrice: Number(comparePrice) || 0,
        gstPercent: Number(gstPercent) || 0,
        stock: Number(stockQty) || 0,
        stockStatus,
        weight: weight.trim(),
        dimensions: dimensions.trim(),
        warranty: warranty.trim(),
        returnPolicy,
        codAvailable,
        freeShipping,
        featured,
        newArrival,
        showOnShelf,
        model3dUrl: model3dUrl.trim() || null,
        highlights,
        inTheBox: inTheBox.trim(),
        variants: cleanVariants,
        description: description.trim(),
        image: images[0] || "",
        images,
        active: isActive,
        hidden: !isActive,
        fulfillmentType: "DROPSHIP",
        supplierPlatform: supplierPlatform.trim() || "Manual",
        supplierUrl: supplierUrl.trim(),
        supplierCost: cost,
        estimatedShipDays: shipDays.trim() || "5–8 Days",
        lastCheckedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        await updateDoc(doc(adminDb, "products", editingId), payload);
        showToast("Product updated!");
      } else {
        await addDoc(collection(adminDb, "products"), {
          ...payload,
          serialCode: nextCode,
          createdAt: serverTimestamp(),
        });
        showToast("Product launched & added to Sourcing Sheet!");
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save product.");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (p: StoreProduct) => {
    setEditingId(p.id);
    setName(p.name || p.title || "");
    setSubtitle(p.subtitle || "");
    setBrand(p.brand || "LENKA STORES");
    setSku(p.sku || "");
    setProductType(p.productType || "Physical");

    const rawCat = p.category || "fashion";
    const matchedMain = findMainCategory(rawCat);
    const resolvedMain = categories[rawCat]
      ? rawCat
      : matchedMain?.slug || rawCat;
    setCategory(resolvedMain);
    if (p.subcategory) {
      setSubcategory(p.subcategory);
    } else {
      const subs = getSubcategoriesFor(resolvedMain);
      setSubcategory(subs[0]?.slug || "");
    }

    setImages(
      Array.isArray(p.images) && p.images.length > 0
        ? p.images
        : p.image
        ? [p.image]
        : []
    );
    setModel3dUrl(p.model3dUrl || "");
    setModelUploadError("");
    setShowOnShelf(Boolean(p.showOnShelf));
    setSupplierPlatform(p.supplierPlatform || "");
    setSupplierUrl(p.supplierUrl || "");
    setSupplierCost(p.supplierCost ? String(p.supplierCost) : "");
    setSellingPrice(String(p.salePrice ?? p.price ?? ""));
    setComparePrice(p.comparePrice ? String(p.comparePrice) : "");
    setGstPercent(String(p.gstPercent ?? 0));
    setStockQty(String(p.stock ?? 25));
    setStockStatus(p.stockStatus || "IN_STOCK");
    setWeight(p.weight || "");
    setDimensions(p.dimensions || "");
    setShipDays(p.estimatedShipDays || "5–8 Days");
    setWarranty(p.warranty || "No Warranty");
    setReturnPolicy(p.returnPolicy || "7-Day Replacement");
    setCodAvailable(Boolean(p.codAvailable));
    setFreeShipping(p.freeShipping !== false);
    setVariants(Array.isArray(p.variants) ? p.variants.map(sanitizeVariant) : []);
    setVarColor("");
    setSelectedSizes([]);
    setCustomSizesText("");
    setVarImage("");
    setHighlightsText(Array.isArray(p.highlights) ? p.highlights.join("\n") : "");
    setInTheBox(p.inTheBox || "");
    setDescription(p.description || "");
    setIsActive(p.active !== false);
    setFeatured(Boolean(p.featured));
    setNewArrival(Boolean(p.newArrival));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cloneProduct = async (p: StoreProduct) => {
    try {
      const serialCode = `DS${String(dropshipProducts.length + 1).padStart(
        2,
        "0"
      )}`;
      const rest: Record<string, unknown> = { ...p };
      delete rest.id;
      await addDoc(collection(adminDb, "products"), {
        ...rest,
        name: `${p.name || p.title || "Item"} (Copy)`,
        title: `${p.name || p.title || "Item"} (Copy)`,
        sku: `LS-${serialCode}`,
        serialCode,
        active: false,
        hidden: true,
        fulfillmentType: "DROPSHIP",
        lastCheckedAt: new Date().toISOString(),
        createdAt: serverTimestamp(),
      });
      showToast("Cloned as hidden draft!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clone failed.");
    }
  };

  const toggleProductActive = async (p: StoreProduct) => {
    try {
      const next = p.active === false;
      await updateDoc(doc(adminDb, "products", p.id), {
        active: next,
        hidden: !next,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Toggle failed.");
    }
  };

  const markCheckedToday = async (p: StoreProduct) => {
    try {
      await updateDoc(doc(adminDb, "products", p.id), {
        lastCheckedAt: new Date().toISOString(),
      });
      showToast(`Verified price & stock for ${p.name || p.title}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await deleteDoc(doc(adminDb, "products", id));
      showToast("Product deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleBulkSelected = async (action: "HIDE" | "SHOW" | "DELETE") => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const batch = writeBatch(adminDb);
      selectedIds.forEach((id) => {
        const ref = doc(adminDb, "products", id);
        if (action === "DELETE") batch.delete(ref);
        else
          batch.update(ref, {
            active: action === "SHOW",
            hidden: action !== "SHOW",
          });
      });
      await batch.commit();
      setSelectedIds([]);
      showToast(`${selectedIds.length} products updated (${action}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk action failed.");
    } finally {
      setBulkBusy(false);
    }
  };

  const exportSourcingCsv = () => {
    let totalCost = 0;
    let totalSell = 0;
    let totalProfit = 0;
    let totalStock = 0;

    const rows = filteredDropship.map((p, i) => {
      const sell = Number(p.salePrice ?? p.price ?? 0);
      const cost = Number(p.supplierCost ?? 0);
      const mrp = Number(p.comparePrice ?? 0);
      const profit = sell - cost;
      const margin = sell > 0 ? Math.round((profit / sell) * 100) : 0;
      const stock = Number(p.stock ?? 0);

      totalCost += cost;
      totalSell += sell;
      totalProfit += profit;
      totalStock += stock;

      return [
        p.serialCode || `DS${String(i + 1).padStart(2, "0")}`,
        p.sku || "-",
        p.name || p.title || "-",
        p.productType || "Physical",
        categories[p.category || ""]?.name || p.category || "-",
        p.subcategory || "-",
        p.supplierPlatform || "Manual",
        cost,
        sell,
        mrp,
        Number(p.gstPercent ?? 0),
        profit,
        `${margin}%`,
        stock,
        p.supplierUrl || "-",
        p.active === false ? "HIDDEN" : "LIVE",
        p.lastCheckedAt ? p.lastCheckedAt.slice(0, 10) : "Never",
      ];
    });

    exportStyledExcel({
      filename: `lenka-sourcing-sheet-${new Date().toISOString().slice(0, 10)}`,
      sheetName: "Dropship Sourcing",
      title: "LENKA STORES — Dropshipping Sourcing Sheet (Private)",
      subtitle: `Generated: ${new Date().toLocaleString("en-IN")} IST  |  Products: ${filteredDropship.length}  |  Live: ${summary.live}  |  Avg Profit: ₹${summary.avgProfit}`,
      columns: [
        { header: "S.No", align: "center", minWidth: 56, maxWidth: 80 },
        { header: "SKU", align: "center", minWidth: 82, maxWidth: 115 },
        { header: "Product Name", align: "left", minWidth: 170, maxWidth: 260 },
        { header: "Type", align: "center", minWidth: 82, maxWidth: 115 },
        { header: "Main Category", align: "left", minWidth: 115, maxWidth: 165 },
        { header: "Subcategory", align: "left", minWidth: 100, maxWidth: 150 },
        {
          header: "Platform (Order From)",
          align: "center",
          minWidth: 115,
          maxWidth: 155,
        },
        {
          header: "Platform Price (INR)",
          align: "right",
          type: "currency",
          minWidth: 105,
          maxWidth: 135,
        },
        {
          header: "Our Selling Price (INR)",
          align: "right",
          type: "currency",
          minWidth: 115,
          maxWidth: 140,
        },
        {
          header: "MRP (INR)",
          align: "right",
          type: "currency",
          minWidth: 88,
          maxWidth: 115,
        },
        {
          header: "GST (%)",
          align: "center",
          type: "number",
          minWidth: 66,
          maxWidth: 85,
        },
        {
          header: "Net Profit (INR)",
          align: "right",
          type: "currency",
          minWidth: 98,
          maxWidth: 128,
        },
        { header: "Margin (%)", align: "center", minWidth: 78, maxWidth: 98 },
        {
          header: "Stock",
          align: "right",
          type: "number",
          minWidth: 65,
          maxWidth: 85,
        },
        { header: "Product Link", align: "left", minWidth: 150, maxWidth: 250 },
        { header: "Status", align: "center", minWidth: 78, maxWidth: 105 },
        { header: "Last Checked", align: "center", minWidth: 92, maxWidth: 120 },
      ],
      rows,
      statusColumnIndexes: [15],
      summaryRow: [
        "TOTAL",
        "",
        `${filteredDropship.length} Products`,
        "",
        "",
        "",
        "",
        totalCost,
        totalSell,
        "",
        "",
        totalProfit,
        totalSell > 0 ? `${Math.round((totalProfit / totalSell) * 100)}%` : "0%",
        `${totalStock}`,
        "",
        `${summary.live} Live`,
        "",
      ],
    });
    showToast("Styled Excel Sourcing Sheet downloaded!");
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredDropship.length) setSelectedIds([]);
    else setSelectedIds(filteredDropship.map((p) => p.id));
  };

  const inputCls =
    "w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2.5 text-xs outline-none transition focus:border-[var(--admin-accent)]";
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
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-500">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* 1. TOP HORIZONTAL CATEGORIES BAR */}
      <div className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <FolderPlus className="h-4 w-4 text-[var(--admin-accent)]" />
              E-Commerce Categories (Show / Hide, Delete &amp; Master Tree)
            </h2>
            <p className="text-[11px] text-[var(--admin-muted)]">
              Turn any category OFF to hide it, Delete permanently, or load all 12 Flipkart/Amazon-style departments in one click.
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

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(categories).map(([slug, cat]) => (
            <div
              key={slug}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition ${
                cat.active
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "border-rose-500/35 bg-rose-500/10 opacity-85"
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-bold">
                  {cat.icon ? `${cat.icon} ` : ""}
                  {cat.name}
                </p>
                <p className="truncate text-[10px] text-[var(--admin-muted)]">
                  /{slug}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleCategory(slug)}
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
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(slug)}
                  title="Delete category permanently"
                  className="cursor-pointer rounded-lg border border-rose-500/30 p-1 text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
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
            placeholder="Custom Category Name (e.g. Smart Lamps)"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            required
            className={`${inputCls} min-w-[200px] flex-1`}
          />
          <input
            type="text"
            placeholder="Emoji (optional e.g. 💡)"
            value={newCatIcon}
            onChange={(e) => setNewCatIcon(e.target.value)}
            className={`${inputCls} w-44`}
          />
          <button
            type="submit"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-4 py-2.5 text-xs font-bold text-[var(--admin-accent-text)]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Custom
          </button>
        </form>
      </div>

      {/* 2. Top KPI Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className={labelCls}>Catalog Items</p>
          <p className="mt-1 text-2xl font-bold">{summary.total}</p>
        </div>
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">
            Live on Website
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-500">
            {summary.live}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4">
          <p className={labelCls}>Avg. Profit / Item</p>
          <p className="mt-1 text-2xl font-bold">₹{summary.avgProfit}</p>
        </div>
        <div
          className={`rounded-2xl border p-4 ${
            summary.lowMargin > 0
              ? "border-amber-400/50 bg-amber-500/10"
              : "border-[var(--admin-border)] bg-[var(--admin-surface)]"
          }`}
        >
          <p className={labelCls}>Low-Margin Alerts</p>
          <p
            className={`mt-1 text-2xl font-bold ${
              summary.lowMargin > 0 ? "text-amber-500" : ""
            }`}
          >
            {summary.lowMargin}
          </p>
        </div>
      </div>

      {/* 3. Full-Width A-to-Z Product Upload Form */}
      <form
        onSubmit={handleSaveProduct}
        className="space-y-5 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--admin-border)] pb-3">
          <div>
            <h3 className="text-base font-bold">
              {editingId ? "Edit Product Listing" : "Add New Catalog Product"}
            </h3>
            <p className="text-[11px] text-[var(--admin-muted)]">
              Complete A-to-Z listing with unlimited image upload, cascading Main → Subcategory, bulk Colour × Size variant matrix, 3D model (.glb) &amp; private sourcing note. Customers only see{" "}
              <strong>LENKA STORES</strong>.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="cursor-pointer rounded-lg border border-rose-500/30 px-3 py-1.5 text-xs font-bold text-rose-500"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {/* Unlimited Multi-Image Uploader */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className={labelCls}>
              Product Images ({images.length}) — Unlimited · First image is Cover / Shelf Photo
            </label>
            {approxInlineImagesKb > 0 && (
              <span
                className={`text-[10px] font-bold ${
                  approxInlineImagesKb > 700
                    ? "text-rose-500"
                    : "text-[var(--admin-muted)]"
                }`}
              >
                Inline: {approxInlineImagesKb} KB / 850 KB
              </span>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={uploadingImgs}
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--admin-border-strong)] bg-[var(--admin-surface-2)] px-4 py-4 text-xs font-bold transition hover:border-[var(--admin-accent)] disabled:opacity-45"
            >
              {uploadingImgs ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4 text-[var(--admin-accent)]" />
              )}
              {uploadingImgs
                ? "Uploading Images..."
                : "Upload Images from Device (No Limit)"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFilesSelected}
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
                    onClick={() => removeImage(idx)}
                    className="absolute right-1 top-1 cursor-pointer rounded-full bg-rose-500 p-0.5 text-white shadow"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Basic Info */}
        <div className="grid gap-3 border-t border-[var(--admin-border)] pt-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Product Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Men's Stylish Casual Shoes"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Short Subtitle / Tagline</label>
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="e.g. Lightweight · Daily Wear"
              className={inputCls}
            />
          </div>
        </div>

        {/* Cascading Main Category -> Subcategory */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className={labelCls}>Main Category *</label>
            <select
              value={category}
              onChange={(e) => handleMainCategoryChange(e.target.value)}
              className={inputCls}
            >
              {MASTER_CATEGORIES.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.icon} {cat.name}
                </option>
              ))}
              {Object.entries(categories)
                .filter(
                  ([slug]) => !MASTER_CATEGORIES.some((m) => m.slug === slug)
                )
                .map(([slug, cat]) => (
                  <option key={slug} value={slug}>
                    {cat.icon ? `${cat.icon} ` : ""}
                    {cat.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Subcategory</label>
            {availableSubcategories.length > 0 ? (
              <select
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className={inputCls}
              >
                <option value="">General / All</option>
                {availableSubcategories.map((sub) => (
                  <option key={sub.slug} value={sub.slug}>
                    {sub.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                placeholder="Optional subcategory"
                className={inputCls}
              />
            )}
          </div>
          <div>
            <label className={labelCls}>Product Type</label>
            <select
              value={productType}
              onChange={(e) => setProductType(e.target.value)}
              className={inputCls}
            >
              {PRODUCT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Brand (Customer Sees)</label>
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
              placeholder="Auto (LS-DS01)"
              className={inputCls}
            />
          </div>
        </div>

        {/* Private Sourcing & Pricing */}
        <div className="space-y-3 border-t border-[var(--admin-border)] pt-4">
          <p className="text-xs font-bold">
            Pricing &amp; Private Sourcing (Admin Only)
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Platform (Order From)</label>
              <div className="flex items-center gap-2">
                <select
                  value={selectPlatformValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === ADD_PLATFORM_OPTION_VALUE) {
                      setShowAddPlatform(true);
                      return;
                    }
                    setSupplierPlatform(val);
                  }}
                  className="w-full rounded-xl border border-[#472847] bg-[#1A0E1D] px-3 py-2.5 text-xs text-[#F8F6FA] outline-none transition focus:border-[var(--admin-accent)]"
                  style={{ colorScheme: "dark" }}
                >
                  <option value="" className="bg-[#1A0E1D] text-[#C4B8CC]">
                    Select platform...
                  </option>
                  {platformOptions.map((pl) => (
                    <option
                      key={pl}
                      value={pl}
                      className="bg-[#1A0E1D] text-[#F8F6FA]"
                    >
                      {pl}
                    </option>
                  ))}
                  <option
                    value={ADD_PLATFORM_OPTION_VALUE}
                    className="bg-[#2B0B3D] font-semibold text-[#F8F6FA]"
                  >
                    + Add New Platform...
                  </option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddPlatform((prev) => !prev);
                    if (showAddPlatform) setNewPlatformName("");
                  }}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[#472847] bg-[#1A0E1D] px-3 py-2.5 text-xs font-bold text-[#F8F6FA] transition hover:border-[var(--admin-accent)]"
                  title="Add a new sourcing platform"
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--admin-accent)]" />
                  <span className="whitespace-nowrap">Add Platform</span>
                </button>
              </div>
              {showAddPlatform && (
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-[#472847] bg-[#1A0E1D]/80 p-2">
                  <input
                    type="text"
                    autoFocus
                    value={newPlatformName}
                    onChange={(e) => setNewPlatformName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSaveCustomPlatform();
                      } else if (e.key === "Escape") {
                        setShowAddPlatform(false);
                        setNewPlatformName("");
                      }
                    }}
                    placeholder="e.g. Baapstore, Shop101"
                    className="w-full rounded-lg border border-[#472847] bg-[#101316] px-2.5 py-1.5 text-xs text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[var(--admin-accent)]"
                  />
                  <button
                    type="button"
                    disabled={savingPlatform || !newPlatformName.trim()}
                    onClick={() => void handleSaveCustomPlatform()}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[var(--admin-accent)] px-3 py-1.5 text-xs font-bold text-[var(--admin-accent-text)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {savingPlatform ? "Saving..." : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddPlatform(false);
                      setNewPlatformName("");
                    }}
                    className="cursor-pointer rounded-lg border border-[#472847] p-1.5 text-[#C4B8CC] transition hover:text-[#F8F6FA]"
                    title="Cancel"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className={labelCls}>Platform Product Link (Private)</label>
              <input
                value={supplierUrl}
                onChange={(e) => setSupplierUrl(e.target.value)}
                placeholder="https://..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className={labelCls}>Platform Price (₹)</label>
              <input
                type="number"
                min="0"
                value={supplierCost}
                onChange={(e) => setSupplierCost(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Base Selling Price (₹) *</label>
              <input
                required
                type="number"
                min="1"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className={`${inputCls} font-bold`}
              />
            </div>
            <div>
              <label className={labelCls}>Base MRP / Strike Price (₹)</label>
              <input
                type="number"
                min="0"
                value={comparePrice}
                onChange={(e) => setComparePrice(e.target.value)}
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
          </div>

          {(formSell > 0 || formCost > 0) && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                formCost > 0 && (formProfit < 100 || formMargin < 15)
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
              }`}
            >
              <span>
                Buy ₹{formCost} → Sell ₹{formSell}
                {formDiscount > 0 && ` · Customer sees ${formDiscount}% OFF`}
              </span>
              <span>
                Profit: ₹{formProfit} ({formMargin}%)
              </span>
            </div>
          )}
        </div>

        {/* Inventory & Policy */}
        <div className="grid gap-3 border-t border-[var(--admin-border)] pt-4 sm:grid-cols-4">
          <div>
            <label className={labelCls}>Stock Status</label>
            <select
              value={stockStatus}
              onChange={(e) => setStockStatus(e.target.value)}
              className={inputCls}
            >
              <option value="IN_STOCK">In Stock</option>
              <option value="LOW_STOCK">Low Stock</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
              <option value="PRE_ORDER">Pre-Order</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Stock Qty</label>
            <input
              type="number"
              min="0"
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Est. Delivery</label>
            <input
              value={shipDays}
              onChange={(e) => setShipDays(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Weight</label>
            <input
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="e.g. 350g"
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Dimensions (Optional)</label>
            <input
              value={dimensions}
              onChange={(e) => setDimensions(e.target.value)}
              placeholder="15 × 10 × 8 cm"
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
          <div>
            <label className={labelCls}>Warranty</label>
            <input
              value={warranty}
              onChange={(e) => setWarranty(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        {/* BIG-COMPANY COLOR × SIZE MATRIX VARIANT BUILDER */}
        <div className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)]/50 p-4 sm:p-5">
          <div>
            <p className="text-sm font-bold">
              Variants — Bulk Colour × Size Matrix (Pro Builder)
            </p>
            <p className="text-[11px] text-[var(--admin-muted)]">
              Pick a <strong>Colour</strong> once, link its <strong>Photo</strong> once, select multiple <strong>Sizes</strong> below, and generate all combinations in one click. Fine-tune any individual Price/MRP/Stock inside the grouped cards below.
            </p>
          </div>

          {/* Step 1: Colour + Price + MRP + Stock */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={labelCls}>1. Colour (Optional)</label>
              <input
                list="color-presets"
                value={varColor}
                onChange={(e) => setVarColor(e.target.value)}
                placeholder="e.g. Black, Maroon, Purple"
                className={inputCls}
              />
              <datalist id="color-presets">
                {COLOR_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className={labelCls}>Default Price (₹)</label>
              <input
                type="number"
                min="0"
                value={varPrice}
                onChange={(e) => setVarPrice(e.target.value)}
                placeholder={sellingPrice ? `Base ₹${sellingPrice}` : "e.g. 999"}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Default MRP (₹ Opt)</label>
              <input
                type="number"
                min="0"
                value={varMrp}
                onChange={(e) => setVarMrp(e.target.value)}
                placeholder={comparePrice ? `Base ₹${comparePrice}` : "e.g. 1499"}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Default Stock Qty</label>
              <input
                type="number"
                min="0"
                value={varStock}
                onChange={(e) => setVarStock(e.target.value)}
                placeholder="10"
                className={inputCls}
              />
            </div>
          </div>

          {/* One-Click Colour Photo Picker */}
          {images.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                Link Photo for {varColor.trim() || "this batch"}:
              </span>
              {images.map((img, i) => {
                const selected = varImage === img;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setVarImage(selected ? "" : img)}
                    className={`h-11 w-11 cursor-pointer overflow-hidden rounded-xl border-2 bg-[var(--admin-surface)] p-0.5 transition ${
                      selected
                        ? "border-emerald-500 ring-2 ring-emerald-500/40"
                        : "border-[var(--admin-border)] opacity-75 hover:opacity-100"
                    }`}
                    title={selected ? "Unlink photo" : `Use photo #${i + 1}`}
                  >
                    <img
                      src={img}
                      alt=""
                      className="h-full w-full rounded-lg object-contain"
                    />
                  </button>
                );
              })}
              {varImage && (
                <span className="text-[10px] font-bold text-emerald-500">
                  ✓ Photo linked
                </span>
              )}
            </div>
          )}

          {/* Step 2: Multi-Select Sizes (Clothing + Footwear + Custom Comma-Separated) */}
          <div className="space-y-2.5 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={labelCls}>
                2. Select Multiple Sizes (Click chips to toggle)
              </span>
              {pendingSizes.length > 0 && (
                <span className="text-[10px] font-bold text-emerald-500">
                  {pendingSizes.length} selected: {pendingSizes.join(", ")}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] font-semibold text-[var(--admin-muted)]">
                Clothing:
              </span>
              {CLOTHING_SIZE_PRESETS.map((sz) => {
                const active = selectedSizes.includes(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => togglePresetSize(sz)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                      active
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)] hover:border-[var(--admin-accent)]"
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] font-semibold text-[var(--admin-muted)]">
                Footwear:
              </span>
              {SHOE_SIZE_PRESETS.map((sz) => {
                const active = selectedSizes.includes(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => togglePresetSize(sz)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                      active
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[var(--admin-text)] hover:border-[var(--admin-accent)]"
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
              <input
                value={customSizesText}
                onChange={(e) => setCustomSizesText(e.target.value)}
                placeholder="Custom sizes (comma-separated, e.g. 28, 30, 32 or 128GB, 256GB)"
                className={`${inputCls} flex-1`}
              />
              <button
                type="button"
                onClick={handleGenerateMatrixVariants}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--admin-accent)] px-5 py-2.5 text-xs font-bold text-[var(--admin-accent-text)] transition hover:opacity-90"
              >
                <Plus className="h-4 w-4" />
                {pendingSizes.length > 0
                  ? `Generate ${pendingSizes.length} ${
                      varColor.trim() ? `${varColor.trim()} ` : ""
                    }Variant${pendingSizes.length > 1 ? "s" : ""}`
                  : "Generate Variants"}
              </button>
            </div>
          </div>

          {/* Step 3: Clean Grouped-by-Colour Cards */}
          {variantGroups.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                  Saved Matrix: {variantGroups.length} Colour Group(s) ·{" "}
                  {variants.length} Total Variant(s)
                </p>
              </div>

              <div className="grid gap-3">
                {variantGroups.map((group) => {
                  const firstPrice = group.items.find(
                    (it) => Number(it.variant.price) > 0
                  )?.variant.price;
                  return (
                    <div
                      key={group.key}
                      className="overflow-hidden rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)]"
                    >
                      {/* Colour Group Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--admin-border)] bg-[var(--admin-surface-2)]/70 px-3.5 py-2.5">
                        <div className="flex items-center gap-2.5">
                          {group.image ? (
                            <img
                              src={group.image}
                              alt={group.displayName}
                              className="h-10 w-10 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] object-contain p-0.5"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-dashed border-[var(--admin-border)] text-[9px] text-[var(--admin-muted)]">
                              No img
                            </div>
                          )}
                          <div>
                            <p className="text-xs font-bold">
                              {group.displayName}
                            </p>
                            <p className="text-[10px] text-[var(--admin-muted)]">
                              {group.items.length} size
                              {group.items.length > 1 ? "s" : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {images.length > 0 && (
                            <div className="flex items-center gap-1">
                              {images.map((img, imgIdx) => (
                                <button
                                  key={imgIdx}
                                  type="button"
                                  onClick={() =>
                                    updateColorGroupPhoto(
                                      group.key,
                                      group.image === img ? "" : img
                                    )
                                  }
                                  className={`h-7 w-7 cursor-pointer overflow-hidden rounded-md border bg-[var(--admin-surface)] ${
                                    group.image === img
                                      ? "border-emerald-500 ring-1 ring-emerald-500"
                                      : "border-[var(--admin-border)] opacity-60 hover:opacity-100"
                                  }`}
                                  title="Set photo for ALL sizes in this colour"
                                >
                                  <img
                                    src={img}
                                    alt=""
                                    className="h-full w-full object-contain"
                                  />
                                </button>
                              ))}
                            </div>
                          )}

                          {group.items.length > 1 &&
                            Number(firstPrice) > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  applyPriceToGroup(
                                    group.key,
                                    Number(firstPrice)
                                  )
                                }
                                className="cursor-pointer rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-500 hover:bg-emerald-500/20"
                              >
                                Copy ₹{firstPrice} to all
                              </button>
                            )}

                          <button
                            type="button"
                            onClick={() => removeColorGroup(group.key)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1 text-[10px] font-bold text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3 w-3" /> Delete Colour
                          </button>
                        </div>
                      </div>

                      {/* Clean Size Rows Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[460px] text-left text-xs">
                          <thead className="border-b border-[var(--admin-border)] text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                            <tr>
                              <th className="px-3.5 py-2">Size / Option</th>
                              <th className="px-3 py-2">Price (₹)</th>
                              <th className="px-3 py-2">MRP (₹ Opt)</th>
                              <th className="px-3 py-2">Stock Qty</th>
                              <th className="w-12 px-3 py-2 text-right">Del</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--admin-border)]/70">
                            {group.items.map(({ variant: v, index: idx }) => (
                              <tr key={idx}>
                                <td className="px-3.5 py-2 font-bold">
                                  {getVariantSize(v)}
                                </td>
                                <td className="px-3 py-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    value={v.price ?? ""}
                                    onChange={(e) =>
                                      updateVariantField(idx, {
                                        price: e.target.value
                                          ? Number(e.target.value)
                                          : undefined,
                                      })
                                    }
                                    placeholder={sellingPrice || "Base"}
                                    className="w-28 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1.5 text-xs font-bold text-emerald-500 outline-none focus:border-[var(--admin-accent)]"
                                  />
                                </td>
                                <td className="px-3 py-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    value={v.mrp ?? ""}
                                    onChange={(e) =>
                                      updateVariantField(idx, {
                                        mrp: e.target.value
                                          ? Number(e.target.value)
                                          : undefined,
                                      })
                                    }
                                    placeholder={comparePrice || "Base"}
                                    className="w-28 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--admin-accent)]"
                                  />
                                </td>
                                <td className="px-3 py-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    value={v.stock}
                                    onChange={(e) =>
                                      updateVariantField(idx, {
                                        stock: Number(e.target.value) || 0,
                                      })
                                    }
                                    placeholder="0"
                                    className="w-24 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-[var(--admin-accent)]"
                                  />
                                </td>
                                <td className="px-3 py-1.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => removeVariant(idx)}
                                    className="cursor-pointer rounded-md p-1.5 text-rose-500 hover:bg-rose-500/10"
                                    title="Remove size"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Highlights, Description & Box Contents */}
        <div className="grid gap-3 border-t border-[var(--admin-border)] pt-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Key Highlights (1 per line)</label>
            <textarea
              rows={3}
              value={highlightsText}
              onChange={(e) => setHighlightsText(e.target.value)}
              placeholder={"100% Premium Quality\nFast Charging USB-C"}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Full Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write a clear description customers will love..."
              className={inputCls}
            />
          </div>
        </div>
        <div>
          <label className={labelCls}>In The Box</label>
          <input
            value={inTheBox}
            onChange={(e) => setInTheBox(e.target.value)}
            placeholder="e.g. 1× Pair of Shoes"
            className={inputCls}
          />
        </div>

        {/* 3D MODEL UPLOAD (.glb / .gltf / .fbx / .obj) via Cloudinary */}
        <div className="space-y-2.5 rounded-xl border border-purple-500/35 bg-purple-500/10 p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-bold text-purple-500">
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
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-purple-500/45 bg-[var(--admin-surface)] px-4 py-2.5 text-xs font-bold hover:border-purple-500">
              <Upload className="h-4 w-4 text-purple-500" />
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
                className="h-full rounded-full bg-purple-500 transition-all"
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

        {/* Submit Footer */}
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
              COD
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
              ? "Uploading Images..."
              : modelUploading
              ? `Uploading 3D (${modelUploadPct}%)...`
              : editingId
              ? "Save Product Changes"
              : "Launch Product & Save to Sheet"}
          </button>
        </div>
      </form>

      {/* 4. ALWAYS-VISIBLE EXCEL-STYLE SOURCING SHEET */}
      <div className="space-y-4 rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-emerald-500" />
            <div>
              <h3 className="text-sm font-bold">
                Private Sourcing Sheet (Excel View — Admin Only)
              </h3>
              <p className="text-[11px] text-[var(--admin-muted)]">
                Check platform, cost, and open link directly whenever an order arrives.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={exportSourcingCsv}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-400"
          >
            <Download className="h-3.5 w-3.5" />
            Download Excel
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--admin-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search S.No, SKU, product, platform, category, subcategory..."
              className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] py-2 pl-8 pr-3 text-xs outline-none"
            />
          </div>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
          >
            <option value="ALL">All Platforms</option>
            {platformOptions.map((pl) => (
              <option key={pl} value={pl}>
                {pl}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
          >
            <option value="ALL">All Categories</option>
            {MASTER_CATEGORIES.map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {cat.name}
              </option>
            ))}
            {Object.entries(categories)
              .filter(([slug]) => !MASTER_CATEGORIES.some((m) => m.slug === slug))
              .map(([slug, cat]) => (
                <option key={slug} value={slug}>
                  {cat.name}
                </option>
              ))}
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs">
            <span className="font-bold">{selectedIds.length} selected:</span>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkSelected("SHOW")}
              className="cursor-pointer rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-500"
            >
              Show Live
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkSelected("HIDE")}
              className="cursor-pointer rounded-lg border border-[var(--admin-border)] px-2.5 py-1 text-[11px] font-bold"
            >
              Hide
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkSelected("DELETE")}
              className="cursor-pointer rounded-lg border border-rose-500/40 px-2.5 py-1 text-[11px] font-bold text-rose-500"
            >
              Delete
            </button>
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-[var(--admin-border)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
              <tr>
                <th className="w-9 border-r border-[var(--admin-border)] p-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={
                      filteredDropship.length > 0 &&
                      selectedIds.length === filteredDropship.length
                    }
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  S.No
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Product Name
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Type
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Category / Sub
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Platform
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5 text-right">
                  Platform ₹
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5 text-right">
                  Our Price ₹
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5 text-right">
                  Profit
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Checked
                </th>
                <th className="border-r border-[var(--admin-border)] p-2.5">
                  Status
                </th>
                <th className="p-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--admin-border)]">
              {filteredDropship.length === 0 ? (
                <tr>
                  <td
                    colSpan={12}
                    className="p-8 text-center text-[var(--admin-muted)]"
                  >
                    <Package className="mx-auto mb-2 h-6 w-6 opacity-40" />
                    No products in your Sourcing Sheet yet. Add one above!
                  </td>
                </tr>
              ) : (
                filteredDropship.map((p, idx) => {
                  const sell = Number(p.salePrice ?? p.price ?? 0);
                  const cost = Number(p.supplierCost ?? 0);
                  const profit = sell - cost;
                  const margin = sell > 0 ? Math.round((profit / sell) * 100) : 0;
                  const checkedDays = daysAgo(p.lastCheckedAt);
                  const stale = checkedDays === null || checkedDays >= 7;
                  const lowMargin = cost > 0 && (profit < 100 || margin < 15);
                  return (
                    <tr
                      key={p.id}
                      className="transition hover:bg-[var(--admin-surface-2)]/60"
                    >
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleSelect(p.id)}
                        />
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 font-mono font-bold">
                        {p.serialCode || `DS${String(idx + 1).padStart(2, "0")}`}
                      </td>
                      <td className="max-w-[240px] truncate border-r border-[var(--admin-border)] p-2.5 font-semibold">
                        <div className="flex items-center gap-2">
                          {(p.image || p.images?.[0]) && (
                            <img
                              src={p.image || p.images?.[0]}
                              alt=""
                              className="h-8 w-8 shrink-0 rounded-md border border-[var(--admin-border)] object-contain"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="truncate">{p.name || p.title}</p>
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {p.sku && (
                                <span className="font-mono text-[9px] text-[var(--admin-muted)]">
                                  {p.sku}
                                </span>
                              )}
                              {p.showOnShelf && (
                                <span className="rounded bg-emerald-500/15 px-1 text-[8px] font-bold text-emerald-500">
                                  New Launch
                                </span>
                              )}
                              {p.model3dUrl && (
                                <span className="rounded bg-purple-500/15 px-1 text-[8px] font-bold text-purple-500">
                                  3D Model
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-[var(--admin-muted)]">
                        {p.productType || "Physical"}
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-[var(--admin-muted)]">
                        <div>
                          <p className="font-medium text-[var(--admin-text)]">
                            {categories[p.category || ""]?.name ||
                              findMainCategory(p.category)?.name ||
                              p.category}
                          </p>
                          {p.subcategory && (
                            <p className="text-[10px] text-[var(--admin-muted)]">
                              → {p.subcategory}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 font-semibold">
                        <div className="flex items-center gap-1.5">
                          <span>{p.supplierPlatform || "Manual"}</span>
                          {p.supplierUrl && (
                            <a
                              href={p.supplierUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 rounded bg-[var(--admin-accent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--admin-accent-text)]"
                            >
                              Open <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-right font-mono">
                        ₹{cost}
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5 text-right font-mono font-bold">
                        ₹{sell}
                      </td>
                      <td
                        className={`border-r border-[var(--admin-border)] p-2.5 text-right font-mono font-bold ${
                          lowMargin ? "text-rose-500" : "text-emerald-500"
                        }`}
                      >
                        ₹{profit} ({margin}%)
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5">
                        <button
                          type="button"
                          onClick={() => markCheckedToday(p)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            stale
                              ? "border-amber-400/50 bg-amber-500/15 text-amber-500"
                              : "border-[var(--admin-border)] text-[var(--admin-muted)]"
                          }`}
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          {checkedDays === null
                            ? "Check"
                            : `${checkedDays}d ago`}
                        </button>
                      </td>
                      <td className="border-r border-[var(--admin-border)] p-2.5">
                        <button
                          type="button"
                          onClick={() => toggleProductActive(p)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            p.active === false
                              ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                              : "border-emerald-500/40 bg-emerald-500/15 text-emerald-500"
                          }`}
                        >
                          {p.active === false ? (
                            <EyeOff className="h-2.5 w-2.5" />
                          ) : (
                            <Eye className="h-2.5 w-2.5" />
                          )}
                          {p.active === false ? "HIDDEN" : "LIVE"}
                        </button>
                      </td>
                      <td className="whitespace-nowrap p-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Edit"
                            onClick={() => startEdit(p)}
                            className="cursor-pointer rounded-lg border border-[var(--admin-border)] p-1.5 hover:bg-[var(--admin-surface-2)]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Clone as draft"
                            onClick={() => cloneProduct(p)}
                            className="cursor-pointer rounded-lg border border-[var(--admin-border)] p-1.5 hover:bg-[var(--admin-surface-2)]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete"
                            onClick={() => deleteProduct(p.id)}
                            className="cursor-pointer rounded-lg border border-rose-500/30 p-1.5 text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
