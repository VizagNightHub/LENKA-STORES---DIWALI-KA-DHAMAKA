"use client";

import React, { useEffect, useMemo, useState } from "react";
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
  Calculator,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  Layers,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { adminDb } from "@/lib/firebase";

export type CatalogMode = "NORMAL" | "DROPSHIP" | "HYBRID";

interface DropshipCategory {
  name: string;
  slug: string;
  active: boolean;
}

interface StoreProduct {
  id: string;
  name?: string;
  title?: string;
  productType?: string;
  category?: string;
  price?: number;
  salePrice?: number;
  comparePrice?: number;
  description?: string;
  image?: string;
  images?: string[];
  active?: boolean;
  fulfillmentType?: "NORMAL" | "DROPSHIP" | string;
  supplierPlatform?: string;
  supplierUrl?: string;
  supplierCost?: number;
  backupPlatform?: string;
  backupUrl?: string;
  backupCost?: number;
  estimatedShipDays?: string;
  lastCheckedAt?: string;
  serialCode?: string;
  createdAt?: unknown;
}

const DEFAULT_DS_CATEGORIES: Record<string, DropshipCategory> = {
  "trending-gadgets": {
    name: "Trending Gadgets",
    slug: "trending-gadgets",
    active: true,
  },
  "home-kitchen": {
    name: "Home & Kitchen",
    slug: "home-kitchen",
    active: true,
  },
  "mobile-accessories": {
    name: "Mobile Accessories",
    slug: "mobile-accessories",
    active: true,
  },
};

const PLATFORM_PRESETS = [
  "Meesho",
  "GlowRoad",
  "IndiaMART",
  "Amazon",
  "Flipkart",
  "CJ Dropshipping",
  "Custom Supplier",
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function daysAgo(iso?: string): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor(ms / 86400000));
}

function csvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  return `"${String(val).replace(/"/g, '""')}"`;
}

export function DropshippingHub() {
  const [catalogMode, setCatalogMode] = useState<CatalogMode>("NORMAL");
  const [storePaused, setStorePaused] = useState(false);
  const [subTab, setSubTab] = useState<"catalog" | "sheet">("catalog");
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [categories, setCategories] =
    useState<Record<string, DropshipCategory>>(DEFAULT_DS_CATEGORIES);

  const [newCatName, setNewCatName] = useState("");
  const [saving, setSaving] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  // Filters & Selection
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [productType, setProductType] = useState("Physical");
  const [category, setCategory] = useState("trending-gadgets");
  const [sellingPrice, setSellingPrice] = useState("");
  const [comparePrice, setComparePrice] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [supplierPlatform, setSupplierPlatform] = useState("Meesho");
  const [supplierUrl, setSupplierUrl] = useState("");
  const [supplierCost, setSupplierCost] = useState("");
  const [backupPlatform, setBackupPlatform] = useState("");
  const [backupUrl, setBackupUrl] = useState("");
  const [backupCost, setBackupCost] = useState("");
  const [shipDays, setShipDays] = useState("5–8 Days");
  const [isActive, setIsActive] = useState(true);

  // Auto Price Calculator helper
  const [targetProfit, setTargetProfit] = useState("200");
  const [bufferCost, setBufferCost] = useState("50");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  useEffect(() => {
    const unsubControls = onSnapshot(
      doc(adminDb, "stats", "store_controls"),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as {
            catalogMode?: CatalogMode;
            storePaused?: boolean;
          };
          if (
            d.catalogMode === "NORMAL" ||
            d.catalogMode === "DROPSHIP" ||
            d.catalogMode === "HYBRID"
          ) {
            setCatalogMode(d.catalogMode);
          }
          setStorePaused(Boolean(d.storePaused));
        }
      }
    );

    const unsubCats = onSnapshot(
      doc(adminDb, "stats", "dropship_categories"),
      (snap) => {
        if (snap.exists()) {
          const items = snap.data()?.items as
            | Record<string, DropshipCategory>
            | undefined;
          if (items && Object.keys(items).length > 0) {
            setCategories(items);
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
      unsubControls();
      unsubCats();
      unsubProducts();
    };
  }, []);

  const normalProducts = useMemo(
    () =>
      products.filter(
        (p) => (p.fulfillmentType || "NORMAL").toUpperCase() !== "DROPSHIP"
      ),
    [products]
  );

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
        (p.supplierPlatform || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q) ||
        (p.productType || "").toLowerCase().includes(q);
      const matchPlatform =
        platformFilter === "ALL" ||
        (p.supplierPlatform || "Custom") === platformFilter;
      const matchCat =
        categoryFilter === "ALL" || (p.category || "") === categoryFilter;
      return matchSearch && matchPlatform && matchCat;
    });
  }, [dropshipProducts, search, platformFilter, categoryFilter]);

  const platformOptions = useMemo(() => {
    const set = new Set<string>(PLATFORM_PRESETS);
    dropshipProducts.forEach((p) => {
      if (p.supplierPlatform) set.add(p.supplierPlatform);
    });
    return Array.from(set);
  }, [dropshipProducts]);

  const lowMarginCount = useMemo(() => {
    return dropshipProducts.filter((p) => {
      const sell = Number(p.salePrice ?? p.price ?? 0);
      const cost = Number(p.supplierCost ?? 0);
      if (sell <= 0 || cost <= 0) return false;
      const profit = sell - cost;
      const margin = (profit / sell) * 100;
      return profit < 100 || margin < 15;
    }).length;
  }, [dropshipProducts]);

  const handleSetMode = async (mode: CatalogMode) => {
    setError("");
    try {
      await setDoc(
        doc(adminDb, "stats", "store_controls"),
        { catalogMode: mode, updatedAt: serverTimestamp() },
        { merge: true }
      );
      showToast(`Storefront switched to ${mode} MODE!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch mode.");
    }
  };

  const handleTogglePause = async () => {
    setError("");
    try {
      await setDoc(
        doc(adminDb, "stats", "store_controls"),
        { storePaused: !storePaused, updatedAt: serverTimestamp() },
        { merge: true }
      );
      showToast(
        !storePaused
          ? "Storefront orders paused (maintenance banner active)."
          : "Storefront orders resumed live!"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle pause.");
    }
  };

  const handleBulkGroupVisibility = async (
    group: "NORMAL" | "DROPSHIP",
    activeState: boolean
  ) => {
    const targets = group === "NORMAL" ? normalProducts : dropshipProducts;
    if (targets.length === 0) {
      showToast(`No ${group.toLowerCase()} products found.`);
      return;
    }
    setBulkBusy(true);
    setError("");
    try {
      const batch = writeBatch(adminDb);
      targets.forEach((p) => {
        batch.update(doc(adminDb, "products", p.id), { active: activeState });
      });
      await batch.commit();
      showToast(
        `${targets.length} ${group} products set to ${
          activeState ? "LIVE" : "HIDDEN"
        }.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk update failed.");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCatName.trim();
    if (!clean) return;
    const slug = slugify(clean);
    if (!slug) return;
    try {
      const next = {
        ...categories,
        [slug]: { name: clean, slug, active: true },
      };
      await setDoc(
        doc(adminDb, "stats", "dropship_categories"),
        { items: next, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setNewCatName("");
      setCategory(slug);
      showToast(`Category "${clean}" added.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add category.");
    }
  };

  const handleToggleCategory = async (slug: string) => {
    const cur = categories[slug];
    if (!cur) return;
    try {
      const next = {
        ...categories,
        [slug]: { ...cur, active: !cur.active },
      };
      await setDoc(
        doc(adminDb, "stats", "dropship_categories"),
        { items: next, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Category update failed.");
    }
  };

  const handleDeleteCategory = async (slug: string) => {
    const copy = { ...categories };
    delete copy[slug];
    try {
      await setDoc(
        doc(adminDb, "stats", "dropship_categories"),
        { items: copy, updatedAt: serverTimestamp() },
        { merge: true }
      );
      showToast("Category removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setProductType("Physical");
    setSellingPrice("");
    setComparePrice("");
    setDescription("");
    setImageUrl("");
    setSupplierPlatform("Meesho");
    setSupplierUrl("");
    setSupplierCost("");
    setBackupPlatform("");
    setBackupUrl("");
    setBackupCost("");
    setShipDays("5–8 Days");
    setIsActive(true);
  };

  const applySuggestedPrice = () => {
    const c = Number(supplierCost) || 0;
    const p = Number(targetProfit) || 0;
    const b = Number(bufferCost) || 0;
    if (c <= 0) return;
    const raw = c + p + b;
    const rounded = Math.ceil(raw / 50) * 50 - 1;
    setSellingPrice(String(Math.max(rounded, raw)));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sellingPrice) {
      setError("Product name & selling price are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const sell = Number(sellingPrice) || 0;
      const cost = Number(supplierCost) || 0;
      const payload = {
        name: name.trim(),
        title: name.trim(),
        productType: productType.trim() || "Physical",
        category,
        price: sell,
        salePrice: sell,
        comparePrice: Number(comparePrice) || 0,
        description: description.trim(),
        image: imageUrl.trim(),
        images: imageUrl.trim() ? [imageUrl.trim()] : [],
        active: isActive,
        fulfillmentType: "DROPSHIP",
        supplierPlatform: supplierPlatform.trim() || "Custom Supplier",
        supplierUrl: supplierUrl.trim(),
        supplierCost: cost,
        backupPlatform: backupPlatform.trim(),
        backupUrl: backupUrl.trim(),
        backupCost: Number(backupCost) || 0,
        estimatedShipDays: shipDays.trim() || "5–8 Days",
        lastCheckedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        await updateDoc(doc(adminDb, "products", editingId), payload);
        showToast("Dropship product updated!");
      } else {
        const serialCode = `DS${String(dropshipProducts.length + 1).padStart(
          2,
          "0"
        )}`;
        await addDoc(collection(adminDb, "products"), {
          ...payload,
          serialCode,
          createdAt: serverTimestamp(),
        });
        showToast("Dropship product launched!");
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
    setProductType(p.productType || "Physical");
    setCategory(p.category || "trending-gadgets");
    setSellingPrice(String(p.salePrice ?? p.price ?? ""));
    setComparePrice(p.comparePrice ? String(p.comparePrice) : "");
    setDescription(p.description || "");
    setImageUrl(p.image || p.images?.[0] || "");
    setSupplierPlatform(p.supplierPlatform || "Meesho");
    setSupplierUrl(p.supplierUrl || "");
    setSupplierCost(p.supplierCost ? String(p.supplierCost) : "");
    setBackupPlatform(p.backupPlatform || "");
    setBackupUrl(p.backupUrl || "");
    setBackupCost(p.backupCost ? String(p.backupCost) : "");
    setShipDays(p.estimatedShipDays || "5–8 Days");
    setIsActive(p.active !== false);
    setSubTab("catalog");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cloneProduct = async (p: StoreProduct) => {
    try {
      const serialCode = `DS${String(dropshipProducts.length + 1).padStart(
        2,
        "0"
      )}`;
      await addDoc(collection(adminDb, "products"), {
        name: `${p.name || p.title || "Item"} (Copy)`,
        title: `${p.name || p.title || "Item"} (Copy)`,
        productType: p.productType || "Physical",
        category: p.category || "trending-gadgets",
        price: Number(p.salePrice ?? p.price ?? 0),
        salePrice: Number(p.salePrice ?? p.price ?? 0),
        comparePrice: Number(p.comparePrice ?? 0),
        description: p.description || "",
        image: p.image || p.images?.[0] || "",
        images: p.image ? [p.image] : [],
        active: false,
        fulfillmentType: "DROPSHIP",
        supplierPlatform: p.supplierPlatform || "Meesho",
        supplierUrl: p.supplierUrl || "",
        supplierCost: Number(p.supplierCost ?? 0),
        backupPlatform: p.backupPlatform || "",
        backupUrl: p.backupUrl || "",
        backupCost: Number(p.backupCost ?? 0),
        estimatedShipDays: p.estimatedShipDays || "5–8 Days",
        serialCode,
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
      await updateDoc(doc(adminDb, "products", p.id), {
        active: p.active === false,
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
      showToast(`Stock & price marked verified for ${p.name || p.title}.`);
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
        else batch.update(ref, { active: action === "SHOW" });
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
    const headers = [
      "S.No",
      "Product Name",
      "Type",
      "Category",
      "Platform",
      "Supplier Cost (INR)",
      "Selling Price (INR)",
      "Net Profit (INR)",
      "Margin (%)",
      "Supplier URL",
      "Backup Platform",
      "Backup URL",
      "Status",
      "Last Checked",
    ];
    const rows = filteredDropship.map((p, i) => {
      const sell = Number(p.salePrice ?? p.price ?? 0);
      const cost = Number(p.supplierCost ?? 0);
      const profit = sell - cost;
      const margin = sell > 0 ? Math.round((profit / sell) * 100) : 0;
      return [
        p.serialCode || `DS${String(i + 1).padStart(2, "0")}`,
        p.name || p.title || "",
        p.productType || "Physical",
        p.category || "",
        p.supplierPlatform || "",
        cost,
        sell,
        profit,
        `${margin}%`,
        p.supplierUrl || "",
        p.backupPlatform || "",
        p.backupUrl || "",
        p.active === false ? "HIDDEN" : "LIVE",
        p.lastCheckedAt ? p.lastCheckedAt.slice(0, 10) : "Never",
      ]
        .map(csvCell)
        .join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lenka-dropship-sourcing-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Sourcing Sheet CSV exported!");
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const modeMeta: {
    id: CatalogMode;
    title: string;
    desc: string;
    count: number;
  }[] = [
    {
      id: "NORMAL",
      title: "Normal Mode",
      desc: "Only own-stock Products page items visible live.",
      count: normalProducts.filter((p) => p.active !== false).length,
    },
    {
      id: "DROPSHIP",
      title: "Dropship Mode",
      desc: "Only Dropshipping catalog items visible live.",
      count: dropshipProducts.filter((p) => p.active !== false).length,
    },
    {
      id: "HYBRID",
      title: "Hybrid Mode",
      desc: "Normal + Dropshipping both visible together.",
      count: products.filter((p) => p.active !== false).length,
    },
  ];

  return (
    <div className="space-y-6 text-[var(--admin-text)]">
      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--admin-success-text)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--admin-danger-text)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* 1. MASTER 3-MODE SWITCH & 1-CLICK KILL SWITCHES */}
      <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-amber-400" />
            <div>
              <h3 className="text-base font-bold">
                Storefront Catalog Mode &amp; Master Visibility
              </h3>
              <p className="text-xs text-[var(--admin-muted)]">
                Switch what shoppers see live across the entire website in 1 click.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleTogglePause}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
              storePaused
                ? "border-rose-500/50 bg-rose-500/15 text-rose-400"
                : "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
            }`}
          >
            {storePaused ? (
              <PlayCircle className="h-3.5 w-3.5" />
            ) : (
              <PauseCircle className="h-3.5 w-3.5" />
            )}
            {storePaused ? "Orders PAUSED (Click to Resume)" : "Store Accepting Orders"}
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {modeMeta.map((m) => {
            const active = catalogMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSetMode(m.id)}
                className={`cursor-pointer rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)] shadow-sm"
                    : "border-[var(--admin-border)] bg-[var(--admin-surface-2)] hover:border-[var(--admin-border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{m.title}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active
                        ? "bg-white/20"
                        : "border border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)]"
                    }`}
                  >
                    {m.count} LIVE
                  </span>
                </div>
                <p
                  className={`mt-1 text-xs ${
                    active ? "opacity-85" : "text-[var(--admin-muted)]"
                  }`}
                >
                  {m.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* 1-Click Group Kill-Switches */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--admin-border)] pt-3">
          <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
            1-Click Bulk:
          </span>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => handleBulkGroupVisibility("NORMAL", true)}
            className="cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-[11px] font-semibold hover:opacity-85 disabled:opacity-40"
          >
            Show All Normal ({normalProducts.length})
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => handleBulkGroupVisibility("NORMAL", false)}
            className="cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-[11px] font-semibold hover:opacity-85 disabled:opacity-40"
          >
            Hide All Normal
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => handleBulkGroupVisibility("DROPSHIP", true)}
            className="cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-[11px] font-semibold hover:opacity-85 disabled:opacity-40"
          >
            Show All Dropship ({dropshipProducts.length})
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => handleBulkGroupVisibility("DROPSHIP", false)}
            className="cursor-pointer rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-1.5 text-[11px] font-semibold hover:opacity-85 disabled:opacity-40"
          >
            Hide All Dropship
          </button>

          {lowMarginCount > 0 && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              {lowMarginCount} Low-Margin Alert
            </span>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab("catalog")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
            subTab === "catalog"
              ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
              : "border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)]"
          }`}
        >
          <Package className="h-3.5 w-3.5" />
          Catalog &amp; Categories ({dropshipProducts.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("sheet")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
            subTab === "sheet"
              ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-[var(--admin-accent-text)]"
              : "border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-muted)]"
          }`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Sourcing Sheet (Excel View)
        </button>
      </div>

      {subTab === "catalog" && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* LEFT: Custom Dropship Categories + Launch Product Form */}
          <div className="space-y-5 lg:col-span-5">
            {/* Custom Categories */}
            <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 space-y-3">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                <Layers className="h-3.5 w-3.5" />
                Dropship Custom Categories
              </p>
              <form onSubmit={handleAddCategory} className="flex gap-2">
                <input
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New category (e.g., Smart Lamps)"
                  className="flex-1 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none focus:border-[var(--admin-accent)]"
                />
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[var(--admin-accent)] px-3 py-2 text-xs font-bold text-[var(--admin-accent-text)]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </form>
              <div className="space-y-1.5">
                {Object.entries(categories).map(([slug, cat]) => (
                  <div
                    key={slug}
                    className="flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
                  >
                    <span className="font-semibold">{cat.name}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleCategory(slug)}
                        className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          cat.active
                            ? "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
                            : "border-[var(--admin-border)] text-[var(--admin-muted)]"
                        }`}
                      >
                        {cat.active ? "LIVE" : "HIDDEN"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(slug)}
                        className="cursor-pointer rounded p-1 text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Product Launch / Edit Form */}
            <form
              onSubmit={handleSaveProduct}
              className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold">
                  {editingId ? "Edit Dropship Product" : "Launch New Dropship Product"}
                </h4>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="cursor-pointer text-[11px] font-semibold text-[var(--admin-muted)] hover:underline"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Product Name *"
                className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none focus:border-[var(--admin-accent)]"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={productType}
                  onChange={(e) => setProductType(e.target.value)}
                  placeholder="Type (e.g., Gadget)"
                  className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
                >
                  {Object.entries(categories).map(([slug, cat]) => (
                    <option key={slug} value={slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Primary Supplier */}
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                  Primary Supplier (Where you buy)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={supplierPlatform}
                    onChange={(e) => setSupplierPlatform(e.target.value)}
                    className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-xs"
                  >
                    {PLATFORM_PRESETS.map((pl) => (
                      <option key={pl} value={pl}>
                        {pl}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0"
                    value={supplierCost}
                    onChange={(e) => setSupplierCost(e.target.value)}
                    placeholder="Platform Cost (₹)"
                    className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <input
                  value={supplierUrl}
                  onChange={(e) => setSupplierUrl(e.target.value)}
                  placeholder="Supplier Product URL (https://...)"
                  className="w-full rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-xs"
                />
              </div>

              {/* Auto Price Calculator */}
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 space-y-2">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  <Calculator className="h-3.5 w-3.5" />
                  Smart Selling Price Helper
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={targetProfit}
                    onChange={(e) => setTargetProfit(e.target.value)}
                    placeholder="Profit ₹"
                    className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2 py-1 text-xs"
                  />
                  <input
                    type="number"
                    value={bufferCost}
                    onChange={(e) => setBufferCost(e.target.value)}
                    placeholder="Buffer ₹"
                    className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={applySuggestedPrice}
                    className="cursor-pointer rounded-lg bg-amber-400 text-[#101316] text-[10px] font-bold"
                  >
                    Auto Fill Price
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="number"
                  min="1"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  placeholder="Our Selling Price (₹) *"
                  className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs font-semibold"
                />
                <input
                  type="number"
                  min="0"
                  value={comparePrice}
                  onChange={(e) => setComparePrice(e.target.value)}
                  placeholder="MRP / Strike Price (₹)"
                  className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
                />
              </div>

              {/* Backup Supplier */}
              <div className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] p-3 space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                  Backup Supplier #2 (Optional Out-of-Stock Safety)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={backupPlatform}
                    onChange={(e) => setBackupPlatform(e.target.value)}
                    placeholder="Backup Platform"
                    className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min="0"
                    value={backupCost}
                    onChange={(e) => setBackupCost(e.target.value)}
                    placeholder="Backup Cost (₹)"
                    className="rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <input
                  value={backupUrl}
                  onChange={(e) => setBackupUrl(e.target.value)}
                  placeholder="Backup Supplier URL"
                  className="w-full rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={shipDays}
                  onChange={(e) => setShipDays(e.target.value)}
                  placeholder="Est. Delivery (5–8 Days)"
                  className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
                />
                <input
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Product Image URL"
                  className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
                />
              </div>

              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Product description..."
                className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs outline-none"
              />

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>Live on website when Dropship/Hybrid mode is ON</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="w-full cursor-pointer rounded-xl bg-[var(--admin-accent)] py-2.5 text-xs font-bold text-[var(--admin-accent-text)] disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save Changes"
                    : "Launch Dropship Product"}
              </button>
            </form>
          </div>

          {/* RIGHT: Dropship Product Cards */}
          <div className="space-y-3 lg:col-span-7">
            {dropshipProducts.length === 0 ? (
              <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-10 text-center text-xs text-[var(--admin-muted)]">
                No dropshipping products launched yet. Add your first product on the left!
              </div>
            ) : (
              dropshipProducts.map((p, idx) => {
                const sell = Number(p.salePrice ?? p.price ?? 0);
                const cost = Number(p.supplierCost ?? 0);
                const profit = sell - cost;
                const margin = sell > 0 ? Math.round((profit / sell) * 100) : 0;
                const lowMargin = cost > 0 && (profit < 100 || margin < 15);
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
                      lowMargin
                        ? "border-rose-500/40 bg-rose-500/5"
                        : "border-[var(--admin-border)] bg-[var(--admin-surface)]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] flex items-center justify-center">
                        {p.image || p.images?.[0] ? (
                          <img
                            src={p.image || p.images?.[0]}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-5 w-5 text-[var(--admin-muted)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[var(--admin-surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-bold">
                            {p.serialCode || `DS${String(idx + 1).padStart(2, "0")}`}
                          </span>
                          <p className="truncate text-sm font-bold">
                            {p.name || p.title}
                          </p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--admin-muted)]">
                          {p.supplierPlatform || "Supplier"} • Cost ₹{cost} → Sell ₹
                          {sell} •{" "}
                          <span
                            className={
                              lowMargin
                                ? "font-bold text-rose-400"
                                : "font-bold text-[var(--admin-success-text)]"
                            }
                          >
                            Profit ₹{profit} ({margin}%)
                          </span>
                        </p>
                        <p className="text-[10px] text-[var(--admin-muted)]">
                          {p.category} • {p.estimatedShipDays || "5–8 Days"}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.supplierUrl && (
                        <a
                          href={p.supplierUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2.5 py-1.5 text-[10px] font-bold hover:opacity-80"
                        >
                          <ExternalLink className="h-3 w-3" /> Buy
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleProductActive(p)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${
                          p.active === false
                            ? "border-[var(--admin-border)] text-[var(--admin-muted)]"
                            : "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
                        }`}
                      >
                        {p.active === false ? (
                          <EyeOff className="h-3 w-3" />
                        ) : (
                          <Eye className="h-3 w-3" />
                        )}
                        {p.active === false ? "HIDDEN" : "LIVE"}
                      </button>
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
                        title="Clone as Draft"
                        onClick={() => cloneProduct(p)}
                        className="cursor-pointer rounded-lg border border-[var(--admin-border)] p-1.5 hover:bg-[var(--admin-surface-2)]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => deleteProduct(p.id)}
                        className="cursor-pointer rounded-lg border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {subTab === "sheet" && (
        <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-[var(--admin-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product, platform, category..."
                className="w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] pl-8 pr-3 py-2 text-xs outline-none"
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
              {Object.entries(categories).map(([slug, cat]) => (
                <option key={slug} value={slug}>
                  {cat.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={exportSourcingCsv}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 text-white px-4 py-2 text-xs font-bold hover:bg-emerald-400"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs">
              <span className="font-bold">{selectedIds.length} selected:</span>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkSelected("SHOW")}
                className="cursor-pointer rounded-lg border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--admin-success-text)]"
              >
                Unhide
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
                className="cursor-pointer rounded-lg border border-rose-500/40 px-2.5 py-1 text-[11px] font-bold text-rose-400"
              >
                Delete
              </button>
            </div>
          )}

          {/* Excel-Style Sourcing Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--admin-border)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--admin-border)] bg-[var(--admin-surface-2)] text-[10px] font-bold uppercase tracking-wider text-[var(--admin-muted)]">
                <tr>
                  <th className="p-2.5 w-8"></th>
                  <th className="p-2.5">S.No</th>
                  <th className="p-2.5">Product Name</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Category</th>
                  <th className="p-2.5">Platform</th>
                  <th className="p-2.5 text-right">Cost ₹</th>
                  <th className="p-2.5 text-right">Sell ₹</th>
                  <th className="p-2.5 text-right">Profit</th>
                  <th className="p-2.5">Checked</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--admin-border)]">
                {filteredDropship.length === 0 ? (
                  <tr>
                    <td
                      colSpan={12}
                      className="p-6 text-center text-[var(--admin-muted)]"
                    >
                      No dropship products match your filters.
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
                        className="hover:bg-[var(--admin-surface-2)]/60"
                      >
                        <td className="p-2.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(p.id)}
                            onChange={() => toggleSelect(p.id)}
                          />
                        </td>
                        <td className="p-2.5 font-mono font-bold">
                          {p.serialCode || `DS${String(idx + 1).padStart(2, "0")}`}
                        </td>
                        <td className="p-2.5 font-semibold max-w-[180px] truncate">
                          {p.name || p.title}
                        </td>
                        <td className="p-2.5 text-[var(--admin-muted)]">
                          {p.productType || "Physical"}
                        </td>
                        <td className="p-2.5 text-[var(--admin-muted)]">
                          {p.category}
                        </td>
                        <td className="p-2.5 font-medium">
                          {p.supplierPlatform || "—"}
                        </td>
                        <td className="p-2.5 text-right font-mono">₹{cost}</td>
                        <td className="p-2.5 text-right font-mono font-semibold">
                          ₹{sell}
                        </td>
                        <td
                          className={`p-2.5 text-right font-mono font-bold ${
                            lowMargin
                              ? "text-rose-400"
                              : "text-[var(--admin-success-text)]"
                          }`}
                        >
                          ₹{profit} ({margin}%)
                        </td>
                        <td className="p-2.5">
                          <button
                            type="button"
                            onClick={() => markCheckedToday(p)}
                            title="Click to mark price & stock checked today"
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              stale
                                ? "border-amber-400/50 bg-amber-500/15 text-amber-400"
                                : "border-[var(--admin-border)] text-[var(--admin-muted)]"
                            }`}
                          >
                            <RefreshCw className="h-2.5 w-2.5" />
                            {checkedDays === null ? "Check" : `${checkedDays}d ago`}
                          </button>
                        </td>
                        <td className="p-2.5">
                          <button
                            type="button"
                            onClick={() => toggleProductActive(p)}
                            className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              p.active === false
                                ? "border-[var(--admin-border)] text-[var(--admin-muted)]"
                                : "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-text)]"
                            }`}
                          >
                            {p.active === false ? "HIDDEN" : "LIVE"}
                          </button>
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap space-x-1">
                          {p.supplierUrl && (
                            <a
                              href={p.supplierUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-2 py-1 text-[10px] font-bold hover:opacity-80"
                            >
                              Supplier <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                          {p.backupUrl && (
                            <a
                              href={p.backupUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--admin-border)] px-2 py-1 text-[10px] font-semibold text-[var(--admin-muted)]"
                            >
                              #2
                            </a>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
